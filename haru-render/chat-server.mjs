import { createHash, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { publicFirebase } from './chat-push.mjs';
import { createCalls } from './chat-calls.mjs';

const hash = s => createHash('sha256').update(s).digest('hex');
const validId = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
const jsonData = v => Buffer.from(JSON.stringify(v));
const msgKey = id => 'messages/' + id + '.json';
const wallpaperKey = 'chat/wallpaper.json';
const themeKey = 'chat/theme.json';
const quickEmojiKey = 'chat/quick-emoji.json';
const nicknameKey = 'chat/nicknames.json';
const validRoomThemes = new Set(['indigo', 'frost', 'matcha', 'dusk', 'ember', 'obsidian']);
const wallpaperLimit = 900000;
const profilePayloadLimit = 4 * 1024 * 1024;
const searchFilters = new Set(['all', 'media', 'voice', 'links', 'files']);
const searchLinkPattern = /\b(?:(?:https?:\/\/|www\.)[^\s<>"\u0000-\u001f]+|(?:[a-z0-9][a-z0-9-]{0,62}\.)+(?:com|org|net|edu|gov|io|co|ph|me|app|dev|gg|be|tv|link|info|tech|xyz|uk|ca|au|jp|de)\b(?:[/?#][^\s<>"\u0000-\u001f]*)?)/i;
const defaultQuickEmoji = '❤️';
const graphemeSegmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });

function isSingleEmoji(value) {
  if (typeof value !== 'string') return false;
  if (!value || value !== value.trim() || value.length > 24 || /[\p{Cc}\p{Zl}\p{Zp}\s]/u.test(value)) return false;
  if ([...graphemeSegmenter.segment(value)].length !== 1) return false;
  return /\p{Extended_Pictographic}/u.test(value) || /^[\u{1F1E6}-\u{1F1FF}]{2}$/u.test(value) || /^[0-9#*]\uFE0F?\u20E3$/u.test(value);
}

const fileTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'audio/webm', 'audio/mp4', 'audio/ogg', 'application/pdf', 'text/plain']);
const maxAttachment = 6 * 1024 * 1024, maxAttachments = 12, maxPhotoTotal = 24 * 1024 * 1024;
const attachmentKey = (id, index) => 'chatfiles/' + id + (index ? '-' + index : '');

function notificationPreview(message) {
  const text = (message.text || '').trim();
  const fallback = message.photos?.length ? message.photos.length + ' photos' :
    message.file?.type === 'image/gif' ? 'GIF' :
    message.file?.type?.startsWith('image/') ? 'Photo' :
    message.file?.type?.startsWith('audio/') ? 'Voice message' :
    message.file ? 'Attachment' : '';
  return (text || fallback).slice(0, 140);
}

function isRowReadBy(row, u) {
  if (!row || row.from === u || row.deleted || row.system) return true;
  if (Array.isArray(row.readBy)) {
    if (row.readBy.includes(u)) return true;
    // Legacy system notices were stored with { readBy: [], read: true }
    if (row.read === true && row.readBy.length === 0) return true;
    return false;
  }
  return row.read === true;
}

function extractMentions(text, members, sender) {
  if (typeof text !== 'string' || !text.includes('@') || !Array.isArray(members) || !members.length) return [];
  const memberSet = new Set(members.filter(m => m && m !== sender).map(m => String(m).toLowerCase()));
  const found = new Set();
  for (const match of text.matchAll(/(^|[^\w.@])@([a-z0-9._-]{2,24})\b/gi)) {
    const handle = match[2].toLowerCase();
    if (handle === 'everyone' || handle === 'all') {
      found.add('everyone');
    } else if (memberSet.has(handle)) {
      found.add(handle);
    }
  }
  return [...found];
}

export function createChatRoom({
  convId,
  store,
  env,
  body,
  fail,
  transport,
  resolveIceServers,
  getConversation,
  getUsersMap,
  userProfiles,
  userDevices,
  isConversationMuted,
  checkChatMute,
  onRead,
  onActivity,
  onRing
}) {
  let writes = Promise.resolve(), version = 0;
  let epoch = randomBytes(12).toString('hex');
  const changeWindow = 128;
  const messageChanges = [];
  let lastSettingsChange = 0;
  let presenceSignal;
  const watchers = new Set(), presence = new Map(), limits = new Map();
  let nicknames, quickEmojiRecord;

  async function roomMeta() {
    const conv = await getConversation();
    const members = Array.isArray(conv?.members) ? conv.members : [];
    return { conv, members };
  }

  async function roomMembers() {
    return (await roomMeta()).members;
  }

  async function roomTitleFor(u) {
    const [{ conv, members }, usersMap] = await Promise.all([roomMeta(), getUsersMap()]);
    if (!conv) return 'Haru';
    if (conv.type === 'group') return conv.name || 'Group Chat';
    if (conv.type === 'preview') return conv.name || 'Haru Preview';
    const other = members.find(m => m !== u) || members[0] || '';
    const info = usersMap.get(other);
    return info?.displayName || other || 'Direct Message';
  }

  function loadNicknames() {
    nicknames ??= store.json(nicknameKey).then(value => value || {}).catch(error => { nicknames = undefined; throw error; });
    return nicknames;
  }

  async function effectiveNicknames() {
    const [custom, usersMap, { conv, members }] = await Promise.all([loadNicknames(), getUsersMap(), roomMeta()]);
    const merged = {};
    for (const m of members) {
      const display = (conv?.type === 'preview' && m === 'preview_bot')
        ? (conv.name || 'Haru Preview')
        : usersMap.get(m)?.displayName;
      if (custom[m]) merged[m] = custom[m];
      else if (display && display !== m) merged[m] = display;
    }
    return merged;
  }

  function loadQuickEmoji() {
    quickEmojiRecord ??= store.json(quickEmojiKey)
      .then(value => isSingleEmoji(value?.emoji) ? value.emoji : defaultQuickEmoji)
      .catch(() => { quickEmojiRecord = undefined; return defaultQuickEmoji; });
    return quickEmojiRecord;
  }

  let fallbackIceServers = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ];
  try {
    const configured = env.CHAT_ICE_SERVERS_JSON || env.ICE_SERVERS_JSON;
    if (configured) {
      const parsed = JSON.parse(configured);
      if (Array.isArray(parsed) && parsed.length) fallbackIceServers = parsed;
    }
  } catch {}
  const getIceServers = typeof resolveIceServers === 'function'
    ? resolveIceServers
    : async () => fallbackIceServers;

  async function callMetadata(pending, fallback) {
    let timer;
    try {
      return await Promise.race([
        pending.catch(() => fallback),
        new Promise(resolve => { timer = setTimeout(() => resolve(fallback), 650); timer.unref(); })
      ]);
    } finally { clearTimeout(timer); }
  }

  async function profileRevisions() {
    const members = await roomMembers();
    const loaded = await Promise.all(members.map(async m => [m, (await userProfiles.load(m).catch(() => null))?.revision || null]));
    return Object.fromEntries(loaded);
  }

  const calls = createCalls({
    fail,
    payload,
    iceServers: fallbackIceServers,
    getIceServers,
    getMembers: roomMembers,
    getConvType: async () => (await roomMeta()).conv?.type || 'dm',
    isAdmin: async u => {
      const umap = await getUsersMap().catch(() => new Map());
      return umap.get(u)?.role === 'admin';
    },
    getAudioPolicy: async (u, ctx = {}) => {
      const { conv, members } = await roomMeta();
      const convType = conv?.type || 'dm';
      const umap = await getUsersMap().catch(() => new Map());
      const has1440 = uname => {
        const acct = umap.get(uname);
        return Boolean(acct && (acct.role === 'admin' || acct.hdScreen1440 === true));
      };
      const my1440 = has1440(u);
      const any1440 = my1440 || (members || []).some(has1440);
      if (convType === 'group') {
        const boosted = Boolean(ctx?.voiceBoost256);
        return {
          scope: 'group',
          sendMaxKbps: boosted ? 256 : 128,
          recvMaxKbps: boosted ? 256 : 128,
          hdVoice256: boosted,
          hdVoice384: false,
          ...(boosted ? { groupBoost256: true } : {}),
          screenAudioSendMaxKbps: my1440 ? 256 : 128,
          screenAudioRecvMaxKbps: any1440 ? 256 : 128,
          hdScreenAudio256: my1440
        };
      }
      const dmKbpsOf = uname => {
        const acct = umap.get(uname);
        if (!acct) return 128;
        if (acct.role === 'admin') return 384;
        const raw = Number(acct.dmAudioKbps ?? acct.dmMaxAudioKbps);
        if (raw === 384) return 384;
        if (raw === 256 || acct.hdVoice256 === true) return 256;
        return 128;
      };
      const myKbps = dmKbpsOf(u);
      const recvKbps = Math.max(myKbps, ...(members || []).map(dmKbpsOf));
      return {
        scope: 'dm',
        sendMaxKbps: myKbps,
        recvMaxKbps: recvKbps,
        hdVoice256: myKbps >= 256,
        hdVoice384: myKbps >= 384,
        screenAudioSendMaxKbps: my1440 ? 256 : 128,
        screenAudioRecvMaxKbps: any1440 ? 256 : 128,
        hdScreenAudio256: my1440
      };
    },
    getScreenPolicy: async u => {
      const umap = await getUsersMap().catch(() => new Map());
      const acct = umap.get(u);
      const hdScreen1440 = Boolean(acct && (acct.role === 'admin' || acct.hdScreen1440 === true));
      return {
        hdScreen1440,
        minHeight: 144,
        maxHeight: hdScreen1440 ? 1440 : 720,
        screenAudioMaxKbps: hdScreen1440 ? 256 : 128,
        allowedHeights: hdScreen1440
          ? [144, 240, 360, 480, 720, 1080, 1440]
          : [144, 240, 360, 480, 720]
      };
    },
    onFinish: recordCall,
    onRingState: sendCallAlert,
    onVoiceChange: () => {
      void roomMeta().then(({ members }) => {
        if (members.length) onActivity?.({ touchOnly: true });
      }).catch(() => {});
    },
    identities: async () => {
      const [profiles, names] = await Promise.all([
        callMetadata(profileRevisions(), {}),
        callMetadata(effectiveNicknames(), {})
      ]);
      return { profiles, nicknames: names };
    }
  });

  let wallpaperRecord, themeRecord;
  function loadWallpaper() {
    wallpaperRecord ??= store.json(wallpaperKey).catch(error => {
      wallpaperRecord = undefined;
      throw error;
    });
    return wallpaperRecord;
  }
  function loadRoomTheme() {
    themeRecord ??= store.json(themeKey)
      .then(v => (typeof v?.theme === 'string' && validRoomThemes.has(v.theme)) ? v.theme : '')
      .catch(() => { themeRecord = undefined; return ''; });
    return themeRecord;
  }

  const recentMessages = new Map();
  const searchIndex = new Map();

  function indexForSearch(message) {
    if (!message?.id) return;
    if (message.deleted || message.system) { searchIndex.delete(message.id); return; }
    const cleanText = (message.text || '').trim();
    searchIndex.delete(message.id);
    const files = message.photos || (message.file ? [message.file] : []);
    const isMedia = files.some(file => file?.type?.startsWith('image/'));
    const isVoice = files.some(file => file?.type?.startsWith('audio/'));
    const isFile = files.some(file => file?.type && !file.type.startsWith('image/') && !file.type.startsWith('audio/'));
    const hasLink = Boolean(cleanText && searchLinkPattern.test(cleanText));
    const kind = isMedia ? 'media' : isVoice ? 'voice' : isFile ? 'file' : hasLink ? 'link' : 'text';
    const fallbackPreview = files.length > 1 ? files.length + ' photos' :
      files[0]?.type === 'image/gif' ? 'GIF' :
      files[0]?.type?.startsWith('image/') ? 'Photo' :
      files[0]?.type?.startsWith('audio/') ? 'Voice message' :
      files[0]?.name || 'Attachment';
    searchIndex.set(message.id, {
      from: message.from,
      at: message.at,
      text: cleanText,
      lowerText: cleanText.toLowerCase(),
      filenames: files.map(file => file.name).filter(Boolean).map(name => ({ name, lower: name.toLowerCase() })),
      photo: isMedia,
      isMedia,
      isVoice,
      isFile,
      hasLink,
      kind,
      fallbackPreview
    });
    if (searchIndex.size > 4000) searchIndex.delete(searchIndex.keys().next().value);
  }

  function cacheMessage(id, pending) {
    recentMessages.delete(id);
    recentMessages.set(id, pending);
    if (recentMessages.size > 400) recentMessages.delete(recentMessages.keys().next().value);
  }

  async function readMessage(id, state) {
    const index = state || await loadState();
    if (index.recent?.[id]) { indexForSearch(index.recent[id]); return index.recent[id]; }
    const cached = recentMessages.get(id);
    if (cached) return cached;
    const pending = store.json(msgKey(id)).then(message => {
      if (!message && recentMessages.get(id) === pending) recentMessages.delete(id);
      else if (message) indexForSearch(message);
      return message;
    }, error => {
      if (recentMessages.get(id) === pending) recentMessages.delete(id);
      throw error;
    });
    cacheMessage(id, pending);
    return pending;
  }

  async function saveMessage(state, message) {
    indexForSearch(message);
    if (state.recent?.[message.id]) {
      state.recent[message.id] = message;
      return true;
    }
    await store.save(msgKey(message.id), jsonData(message));
    cacheMessage(message.id, Promise.resolve(message));
    return false;
  }

  function signal(changedIds = [], settingsChanged = changedIds.length === 0) {
    clearTimeout(presenceSignal);
    presenceSignal = undefined;
    version++;
    if (settingsChanged) lastSettingsChange = version;
    messageChanges[version % changeWindow] = changedIds;
    for (const done of [...watchers]) done();
  }

  function serialize(fn) {
    const job = writes.then(fn);
    writes = job.catch(() => {});
    return job;
  }

  async function waitForChange(res) {
    if (watchers.size >= 48) fail(429, 'Too many open conversations.');
    await new Promise(resolve => {
      const finish = () => { clearTimeout(timer); watchers.delete(finish); res.off('close', finish); resolve(); };
      const timer = setTimeout(finish, 15000);
      watchers.add(finish);
      res.once('close', finish);
      if (res.destroyed) finish();
    });
  }

  function rate(key, n, ms) {
    const now = Date.now();
    let row = limits.get(key);
    if (!row || row.until <= now) limits.set(key, row = { count: 0, until: now + ms });
    if (++row.count > n) fail(429, 'Please wait a moment before trying again.');
  }

  async function payload(req, max = 12000) {
    try {
      const value = JSON.parse((await body(req, max)).toString());
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error();
      return value;
    } catch (e) {
      if (e.status) throw e;
      fail(400, 'Invalid request.');
    }
  }

  // Push jobs draining (multi-recipient)
  const jobKey = 'chat/push-jobs.json';
  let draining = false, scheduled = false, drainRequested = false, recoveryStarted = false;
  let persistedJobs;
  const completedPush = new Set();
  let pushCleanup;

  function schedulePushCleanup() {
    if (pushCleanup) return;
    pushCleanup = setTimeout(() => {
      pushCleanup = undefined;
      serialize(async () => {
        if (completedPush.size) await writeState(await editState());
      }).catch(schedulePushCleanup);
    }, 850).unref();
  }

  function jobs() {
    persistedJobs ??= store.json(jobKey).then(all => all || []).catch(error => { persistedJobs = undefined; throw error; });
    return persistedJobs;
  }

  async function saveJobs(all) {
    try { await store.save(jobKey, jsonData(all)); }
    catch (error) { persistedJobs = undefined; throw error; }
    persistedJobs = Promise.resolve(all);
  }

  function schedule() {
    if (draining) { drainRequested = true; return; }
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => { scheduled = false; drain().catch(() => {}); }, 0).unref();
  }

  async function dispatch(d, data, deadline) {
    let outcome = await transport.send(d, data, deadline);
    if (outcome === 'failed' && Date.now() + 3000 < deadline) outcome = await transport.send(d, data, deadline);
    if (outcome === 'unregistered') await userDevices.removeUnregistered(d.user, d.token);
    return outcome;
  }

  async function drain() {
    if (draining) return;
    draining = true;
    let retry = false;
    try {
      for (;;) {
        const [legacy, index] = await Promise.all([jobs(), loadState()]);
        const fromIndex = !legacy.length;
        const job = legacy[0] || index.pendingPush?.find(item => !completedPush.has(item.id));
        if (!job) break;
        const members = await roomMembers();
        const recipients = job.to ? [job.to] : members.filter(m => m !== job.from);
        let anyRetry = false;
        if (job.deadline > Date.now()) {
          const [profile, names, convInfo, usersMap] = await Promise.all([
            userProfiles.load(job.from).catch(() => null),
            effectiveNicknames().catch(() => ({})),
            roomMeta(),
            getUsersMap().catch(() => new Map())
          ]);
          const senderIsAdmin = usersMap.get(job.from)?.role === 'admin';
          for (const to of recipients) {
            const d = await userDevices.read(to).catch(() => null);
            if (!d?.readiness?.notifications) continue;
            const muted = typeof isConversationMuted === 'function'
              ? await isConversationMuted(to, convId).catch(() => false)
              : false;
            let data = { kind: job.kind, id: job.id, sender: job.from, convId, convName: convInfo.conv?.type === 'group' ? (convInfo.conv.name || '') : '' };
            if (job.kind === 'pin') {
              if (muted && !senderIsAdmin) continue;
              const message = await readMessage(job.messageId, index);
              if (!message || message.deleted || !index.pinnedIds?.includes(job.messageId)) data = null;
              else Object.assign(data, { messageId: message.id, name: names[job.from] || job.from, preview: d.readiness.preview ? notificationPreview(message) : '' });
            } else if (job.kind === 'reaction') {
              if (muted && !senderIsAdmin) continue;
              const message = await readMessage(job.messageId, index);
              if (!message || message.deleted || message.from !== to || message.reactions[job.from] !== job.emoji) data = null;
              else Object.assign(data, { messageId: message.id, emoji: job.emoji, name: names[job.from] || job.from, preview: d.readiness.preview ? notificationPreview(message) : '' });
            } else if (job.kind === 'chat') {
              const message = await readMessage(job.id, index);
              if (!message || message.deleted || isRowReadBy(index.ids.find(r => r.id === job.id), to)) data = null;
              else {
                const mentions = Array.isArray(message.mentions) ? message.mentions : [];
                const isMentioned = convInfo.conv?.type === 'group' && (mentions.includes(to) || mentions.includes('everyone'));
                // Muted rooms stay silent EXCEPT when sender is an admin (admin immunity) or user is @mentioned!
                if (muted && !senderIsAdmin && !isMentioned) continue;
                const unread = index.ids.filter(x => x.from !== to && !x.system && !isRowReadBy(x, to) && !x.deleted);
                const rows = await Promise.all(unread.slice(-7).map(row => d.readiness.preview ? readMessage(row.id, index) : { at: row.at }));
                const messages = rows.filter(row => row && !row.deleted).map(row => [row.at, d.readiness.preview ? notificationPreview(row) : '']);
                while (messages.length > 1 && Buffer.byteLength(JSON.stringify(messages)) > 2400) messages.shift();
                const basePreview = d.readiness.preview ? notificationPreview(message) : '';
                Object.assign(data, {
                  preview: isMentioned ? (basePreview ? ('Mentioned you: ' + basePreview).slice(0, 140) : 'Mentioned you in chat') : basePreview,
                  ...(isMentioned ? { mention: '1' } : {}),
                  avatar: profile?.revision || '',
                  name: names[job.from] || job.from,
                  messageAt: String(message.at),
                  unread: String(unread.length),
                  messages: JSON.stringify(messages)
                });
              }
            }
            if (data) {
              const outcome = await dispatch(d, data, job.deadline);
              if (outcome === 'failed' && (job.attempt || 0) < 2 && job.deadline > Date.now() + 4000) anyRetry = true;
            }
          }
        }
        retry = anyRetry;
        if (fromIndex && !retry) {
          completedPush.add(job.id);
          schedulePushCleanup();
          continue;
        }
        await serialize(async () => {
          const state = fromIndex ? await editState() : null;
          const all = fromIndex ? state.pendingPush : structuredClone(await jobs());
          const active = fromIndex ? all?.find(item => item.id === job.id) : all[0];
          if (active?.id !== job.id) return;
          if (retry) active.attempt = (active.attempt || 0) + 1;
          else all.splice(all.indexOf(active), 1);
          if (fromIndex) await writeState(state);
          else await saveJobs(all);
        });
        if (retry) break;
      }
    } catch { retry = true; }
    finally {
      const requested = drainRequested;
      drainRequested = false;
      draining = false;
      if (retry) setTimeout(schedule, 3000).unref();
      else if (requested) schedule();
    }
  }

  function sendCallAlert(call, stillRinging) {
    const targets = call.to ? [call.to] : (Array.isArray(call.invited) ? call.invited : []);
    if (!targets.length) return;
    void (async () => {
      const [profile, names] = stillRinging ? await Promise.all([
        callMetadata(userProfiles.load(call.from), null),
        callMetadata(effectiveNicknames(), {})
      ]) : [null, {}];
      if (stillRinging && !stillRinging()) return;
      const callerName = stillRinging ? (names[call.from] || call.from) : '';
      const callerAvatar = stillRinging ? (profile?.revision || '') : '';
      try {
        onRing?.({
          convId,
          callId: call.id,
          from: call.from,
          to: call.to || '',
          targets,
          name: callerName,
          avatar: callerAvatar,
          until: call.until,
          ringing: Boolean(stillRinging)
        });
      } catch {}
      if (!transport.configured || call.until <= Date.now()) return;
      for (const target of targets) {
        const device = await userDevices.read(target).catch(() => null);
        if (!device?.readiness?.calls) continue;
        const data = { id: call.id, sender: call.from, convId, kind: stillRinging ? 'call' : 'call-end' };
        if (stillRinging) {
          data.name = callerName;
          data.avatar = callerAvatar;
        }
        await dispatch(device, data, call.until);
      }
    })().catch(error => console.warn('Call alert could not be sent.', error.message));
  }

  // Durable index & archival
  let committedIndex, indexSnapshot;
  const archived = new Map();
  const pruning = new Set();
  let archiving = false;
  let presenceSave;
  let lastInteractiveWrite = 0;

  function presenceNeedsSave(state) {
    return Array.from(presence).some(([user, entry]) => entry.at - (state.last[user] || 0) > 60000);
  }

  function savePresenceLater() {
    if (presenceSave) return;
    presenceSave = setTimeout(() => {
      presenceSave = undefined;
      serialize(async () => {
        const state = await loadState();
        if (!presenceNeedsSave(state)) return;
        if (Date.now() - lastInteractiveWrite < 1500) { savePresenceLater(); return; }
        await writeState(structuredClone(state));
      }).catch(() => {});
    }, 1500).unref();
  }

  function loadState() {
    committedIndex ??= store.json('chat/index.json').then(s => {
      indexSnapshot = s || { ids: [], seen: {}, last: {} };
      return indexSnapshot;
    }).catch(error => { committedIndex = undefined; throw error; });
    return committedIndex;
  }

  const editState = async () => structuredClone(await loadState());

  function pruneArchived(state) {
    const removed = [];
    for (const [id, message] of archived) {
      if (state.recent?.[id] && JSON.stringify(state.recent[id]) === message) {
        removed.push(state.recent[id]);
        pruning.add(id);
        delete state.recent[id];
      }
    }
    return removed;
  }

  async function archiveRecent() {
    if (archiving) return;
    archiving = true;
    try {
      const records = Object.keys((await loadState()).recent || {});
      if (records.length < 32) return;
      const batch = records.slice(0, 16);
      for (let start = 0; start < batch.length; start += 4) {
        await Promise.allSettled(batch.slice(start, start + 4).map(async id => {
          const message = indexSnapshot?.recent?.[id];
          if (!message || pruning.has(id)) return;
          const data = JSON.stringify(message);
          if (archived.get(id) === data) return;
          archived.delete(id);
          await store.save(msgKey(id), Buffer.from(data));
          archived.set(id, data);
        }));
      }
    } finally { archiving = false; }
  }

  const photoCounts = new Map();
  async function writeState(s) {
    if (photoCounts.size) {
      for (const row of s.ids) if (row.photoCount == null && photoCounts.has(row.id)) row.photoCount = photoCounts.get(row.id);
    }
    if (s.pendingPush?.length && completedPush.size) {
      s.pendingPush = s.pendingPush.filter(job => !completedPush.has(job.id));
    }
    for (const [user, entry] of presence) {
      if (entry.at - (s.last[user] || 0) > 60000) s.last[user] = entry.at;
    }
    const removed = pruneArchived(s);
    try { await store.save('chat/index.json', jsonData(s)); }
    catch (error) {
      committedIndex = undefined;
      indexSnapshot = undefined;
      epoch = randomBytes(12).toString('hex');
      signal();
      schedule();
      throw error;
    } finally { for (const message of removed) pruning.delete(message.id); }
    indexSnapshot = s;
    committedIndex = Promise.resolve(s);
    if (photoCounts.size) for (const row of s.ids) if (row.photoCount != null) photoCounts.delete(row.id);
    if (completedPush.size) {
      const pending = new Set(s.pendingPush?.map(job => job.id));
      for (const id of completedPush) if (!pending.has(id)) completedPush.delete(id);
    }
    for (const message of removed) {
      cacheMessage(message.id, Promise.resolve(message));
      archived.delete(message.id);
    }
    if (Object.keys(s.recent || {}).length >= 32 && !archiving) setImmediate(() => archiveRecent().catch(() => {})).unref();
  }

  function stamp(u) {
    const s = presence.get(u);
    return Boolean(s?.viewing && Date.now() - s.at < 35000);
  }

  async function conversationStatus(u, s) {
    const { conv, members } = await roomMeta();
    const isPreview = conv?.type === 'preview';
    const others = members.filter(m => m !== u);
    const peer = (conv?.type === 'dm' || isPreview) ? (others[0] || '') : '';
    const onlineMembers = isPreview ? ['preview_bot'] : others.filter(m => stamp(m));
    const typingMembers = others.filter(m => Date.now() - (presence.get(m)?.typing || 0) < 4500);
    const lastSeen = isPreview
      ? Date.now()
      : peer
        ? (presence.get(peer)?.at || s.last[peer] || null)
        : others.reduce((best, m) => Math.max(best, presence.get(m)?.at || s.last[m] || 0), 0) || null;
    const convTitle = await roomTitleFor(u);
    return {
      convId,
      convType: conv?.type || 'dm',
      isPreview,
      convTitle,
      convAvatarRev: conv?.avatarRev || null,
      members,
      user: u,
      peer,
      serverTime: Date.now(),
      online: onlineMembers.length > 0,
      onlineMembers,
      typing: typingMembers.length > 0,
      typingMembers,
      lastSeen,
      latestMessageAt: s.ids.at(-1)?.at || 0,
      pinnedIds: s.pinnedIds || [],
      lastPin: s.lastPin,
      unread: s.ids.filter(m => m.from !== u && !m.deleted && !m.system && !isRowReadBy(m, u)).length
    };
  }

  async function summary(u, s) {
    const [status, photos] = await Promise.all([conversationStatus(u, s), profileRevisions()]);
    const peerDevice = status.peer ? await userDevices.read(status.peer).catch(() => null) : null;
    return {
      ...status,
      profiles: photos,
      readiness: peerDevice ? { ...peerDevice.readiness, updated: peerDevice.updated } : null,
      pushConfigured: transport.configured
    };
  }

  async function details(u, s, observedEpoch, observedVersion) {
    const [info, wallpaper, roomTheme, names, customNames, quickEmoji, usersMap] = await Promise.all([
      summary(u, s),
      loadWallpaper().catch(() => undefined),
      loadRoomTheme().catch(() => ''),
      effectiveNicknames(),
      loadNicknames().catch(() => ({})),
      loadQuickEmoji(),
      getUsersMap().catch(() => new Map())
    ]);
    const memberRoles = {};
    for (const m of info.members || []) {
      const role = usersMap.get(m)?.role;
      if (role) memberRoles[m] = role;
    }
    return {
      ...info,
      epoch: observedEpoch,
      version: observedVersion,
      wallpaper: wallpaper === undefined ? undefined : wallpaper?.revision || null,
      theme: roomTheme || '',
      nicknames: names,
      customNicknames: customNames || {},
      memberRoles,
      quickEmoji
    };
  }

  function parseAttachment(f) {
    if (!fileTypes.has(f?.type) || typeof f.data !== 'string' || !f.data.length || f.data.length > 8 * 1024 * 1024 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(f.data)) {
      fail(415, 'Choose an image, audio clip, PDF or text file up to 6 MB.');
    }
    const bytes = Buffer.from(f.data, 'base64');
    if (!bytes.length || bytes.length > maxAttachment) fail(413, 'Attachment exceeds 6 MB.');
    if (f.type === 'image/gif' && (bytes.length < 14 || !['GIF89a', 'GIF87a'].includes(bytes.toString('ascii', 0, 6)))) {
      fail(415, 'This file is not a valid GIF image.');
    }
    const meta = { type: f.type, size: bytes.length, name: String(f.name || 'Attachment').replace(/[\x00-\x1f]/g, '').slice(0, 120) };
    if (f.type.startsWith('audio/')) {
      if (Number.isInteger(f.durationMs) && f.durationMs > 0 && f.durationMs <= 91000) meta.durationMs = f.durationMs;
      if (Array.isArray(f.waveform) && f.waveform.length >= 2 && f.waveform.length <= 24 &&
        f.waveform.every(value => Number.isInteger(value) && value >= 3 && value <= 20)) meta.waveform = f.waveform;
    }
    return { meta, bytes };
  }

  const sends = new Map();
  function sendMessage(u, p) {
    if (!validId(p.nonce)) fail(400, 'Invalid message identifier.');
    const id = hash(u + '|' + p.nonce).slice(0, 32);
    const pending = sends.get(id);
    if (pending) return pending;
    const job = stageMessage(u, p, id).finally(() => sends.delete(id));
    sends.set(id, job);
    return job;
  }

  async function stageMessage(u, p, id) {
    const existing = await loadState();
    if (existing.ids.some(x => x.id === id)) return { id, message: await readMessage(id) };
    rate(u + 'send', 45, 60000);
    const text = typeof p.text === 'string' ? p.text.trim() : '';
    if (text.length > 5000 || (!text && !p.file && !p.files)) fail(400, 'Write a message or attach a file.');
    if (p.reply && (!validId(p.reply) || !existing.ids.some(x => x.id === p.reply && !x.deleted))) fail(400, 'That reply is unavailable.');
    if (p.files && (!Array.isArray(p.files) || p.files.length < 2 || p.files.length > maxAttachments || p.file)) {
      fail(400, 'Select up to 12 photos per message.');
    }
    const attachments = p.files ? p.files.map(parseAttachment) : p.file ? [parseAttachment(p.file)] : [];
    if (p.files && attachments.some(({ meta }) => !meta.type.startsWith('image/'))) fail(415, 'Only photos can be grouped.');
    if (attachments.reduce((total, { meta }) => total + meta.size, 0) > maxPhotoTotal) fail(413, 'Photos exceed 24 MB combined.');
    for (let i = 0; i < attachments.length; i += 4) {
      const writesBatch = await Promise.allSettled(attachments.slice(i, i + 4).map(({ meta, bytes }, offset) => store.put(attachmentKey(id, i + offset), bytes, meta.type)));
      const failed = writesBatch.find(result => result.status === 'rejected');
      if (failed) throw failed.reason;
    }
    return serialize(() => publishMessage(u, p.reply, id, text, attachments, p.heartSize));
  }

  async function publishMessage(u, reply, id, text, attachments, heartSize) {
    const s = await editState();
    if (s.ids.some(row => row.id === id)) return { id, message: await readMessage(id, s) };
    const message = await appendMessage(s, u, reply, id, text, attachments, null, heartSize);
    await commitMessages(s, [id], { preview: notificationPreview(message), at: message.at, from: u });
    return { id, message };
  }

  async function appendMessage(s, u, reply, id, text, attachments, call, heartSize, system, plannerData) {
    if (reply && !s.ids.some(row => row.id === reply && !row.deleted)) fail(400, 'That reply is unavailable.');
    const file = attachments[0]?.meta || null;
    const at = Math.max(Date.now(), (s.ids.at(-1)?.at || 0) + 1);
    const m = { id, from: u, at, text, file, reply: reply || null, reactions: {}, delivered: null, read: null, readBy: {} };
    if (isSingleEmoji(text) && !attachments.length && !reply && !system && !plannerData && [2, 3].includes(heartSize)) m.heartSize = heartSize;
    if (attachments.length > 1) m.photos = attachments.map(({ meta }) => meta);
    if (reply) {
      const original = await readMessage(reply, s);
      if (original && !original.deleted) {
        m.replyPreview = {
          from: original.from,
          text: original.text.slice(0, 120),
          photo: original.file?.type?.startsWith('image/') === true,
          attachment: original.file?.name,
          call: original.call?.outcome
        };
      }
    }
    if (call) m.call = call;
    if (system) m.system = system;
    if (plannerData) m.planner = plannerData;
    const { conv: currentConv, members: currentMembers } = await roomMeta();
    const mentions = (!system && !call && currentConv?.type === 'group')
      ? extractMentions(text, currentMembers, u)
      : [];
    if (mentions.length) m.mentions = mentions;
    const unarchived = Object.entries(s.recent || {}).filter(([mid, message]) => !archived.has(mid) || archived.get(mid) !== JSON.stringify(message));
    if (unarchived.length >= 64) {
      setImmediate(() => archiveRecent().catch(() => {})).unref();
      fail(503, 'Chat storage is busy. Retry in a moment.');
    }
    (s.recent ??= {})[id] = m;
    if (!system) indexForSearch(m);
    if (transport.configured && !call && !system && currentConv?.type !== 'preview') {
      (s.pendingPush ??= []).push({ id, kind: 'chat', from: u, deadline: Date.now() + 300000 });
    }
    s.ids.push({
      id,
      from: u,
      at: m.at,
      readBy: system ? [] : [u],
      ...(system ? { system: true, read: true } : {}),
      ...(mentions.length ? { mentions } : {}),
      photoCount: file?.type?.startsWith('image/') ? attachments.length : 0
    });
    return m;
  }

  async function commitMessages(s, ids, activity) {
    lastInteractiveWrite = Date.now();
    await writeState(s);
    signal(ids);
    if (activity) void onActivity?.(activity);
    if (transport.configured) schedule();
  }

  async function recordCall({ id, from, outcome, seconds, video, cancelled }) {
    const messageId = hash('voice-call|' + id).slice(0, 32);
    await serialize(async () => {
      const s = await editState();
      if (s.ids.some(row => row.id === messageId)) return;
      const kind = video ? 'Video call' : 'Voice call';
      const label = outcome === 'completed' ? kind :
        outcome === 'missed' ? 'Missed ' + kind.toLowerCase() :
        outcome === 'declined' ? kind + ' declined' : kind + ' could not connect';
      const duration = seconds === null ? '' : seconds >= 60 ? ' · ' + Math.floor(seconds / 60) + 'm ' + seconds % 60 + 's' : ' · ' + seconds + 's';
      const m = await appendMessage(s, from, null, messageId, label + duration, [], {
        outcome, seconds, ...(video ? { video } : {}), ...(cancelled ? { cancelled } : {})
      });
      await commitMessages(s, [messageId], { preview: label + duration, at: m.at, from });
    });
  }

  async function sendTextBatch(u, entries) {
    if (!Array.isArray(entries) || entries.length < 2 || entries.length > 6) fail(400, 'Invalid message batch.');
    return serialize(async () => {
      const s = await editState(), results = [], ids = [];
      let lastMsg = null;
      for (const entry of entries) {
        let message;
        const nonce = entry?.nonce;
        try {
          if (!validId(nonce)) fail(400, 'Invalid message identifier.');
          const id = hash(u + '|' + nonce).slice(0, 32);
          if (s.ids.some(row => row.id === id)) {
            message = await readMessage(id, s);
          } else {
            rate(u + 'send', 45, 60000);
            const text = typeof entry.text === 'string' ? entry.text.trim() : '';
            if (!text || text.length > 5000) fail(400, 'Write a message or attach a file.');
            message = await appendMessage(s, u, entry.reply, id, text, [], null, entry.heartSize);
            ids.push(id);
            lastMsg = message;
          }
        } catch (error) {
          if (!error.status) throw error;
          results.push({ nonce, error: error.message });
          break;
        }
        results.push({ nonce, message });
      }
      if (ids.length) await commitMessages(s, ids, lastMsg ? { preview: notificationPreview(lastMsg), at: lastMsg.at, from: u } : null);
      return { results };
    });
  }

  async function conversationFeed(u, { before, since, clientEpoch, liveUpdate, separateDetails, detailsRequested }) {
    const observedVersion = version, observedEpoch = epoch;
    const delta = !before && clientEpoch === observedEpoch && Number.isSafeInteger(since)
      && since >= Math.max(0, observedVersion - changeWindow) && since <= observedVersion;
    const changes = new Set();
    if (delta) {
      for (let revision = since + 1; revision <= observedVersion; revision++) {
        for (const id of messageChanges[revision % changeWindow] || []) changes.add(id);
      }
    }
    const s = await loadState();
    const index = before ? s.ids.findIndex(m => m.id === before) : s.ids.length;
    if (index < 0) fail(400, 'Unknown page.');
    const ids = delta ? [...changes] : s.ids.slice(Math.max(0, index - 40), index).map(row => row.id);
    const messages = Promise.all(ids.map(id => readMessage(id, s)));
    if (separateDetails || (liveUpdate && delta && since < observedVersion && since >= lastSettingsChange && !detailsRequested)) {
      const status = await conversationStatus(u, s);
      return {
        ...status,
        epoch: observedEpoch,
        version: observedVersion,
        partial: delta,
        messages: visibleMessages(await messages, s),
        more: index > 40,
        liveFeed: true,
        streamFeed: true,
        batchSend: true,
        detailsPending: separateDetails && (!delta || since < lastSettingsChange || detailsRequested)
      };
    }
    const [info, records] = await Promise.all([details(u, s, observedEpoch, observedVersion), messages]);
    return { ...info, liveFeed: true, streamFeed: true, batchSend: true, messages: visibleMessages(records, s), more: index > 40 };
  }

  function visibleMessages(messages, state) {
    const deleted = new Set(state.ids.filter(row => row.deleted).map(row => row.id));
    return messages.filter(Boolean).map(message => message.reply && deleted.has(message.reply)
      ? { ...message, replyPreview: { deleted: true } }
      : message);
  }

  const handler = async function chat({ req, res, path, user: u, key, json, recheckSession }) {
    const method = req.method, params = new URL(req.url, 'https://local').searchParams;
    if (path.startsWith('call/')) return calls({ req, res, path, params, u, json, recheckSession });
    if (method === 'GET' && path === 'badge') {
      const s = await loadState();
      return json(200, { unread: s.ids.filter(m => m.from !== u && !isRowReadBy(m, u) && !m.deleted).length });
    }
    if (method === 'GET' && path === 'config') return json(200, publicFirebase(env));
    if (method === 'GET' && path === 'photos') {
      const state = await loadState(), before = params.get('before');
      let cursor = before ? state.ids.findIndex(row => row.id === before) : state.ids.length;
      if (cursor < 0) fail(400, 'Invalid photo cursor.');
      const groups = [];
      let coldReads = 0;
      const maxColdReads = 48;
      while (cursor > 0 && groups.length < 24) {
        const peek = state.ids[cursor - 1];
        if (peek.deleted) { cursor--; continue; }
        if (peek.photoCount != null) {
          cursor--;
          if (peek.photoCount > 0) groups.push({ id: peek.id, from: peek.from, at: peek.at, count: peek.photoCount });
          continue;
        }
        const recent = state.recent?.[peek.id];
        if (recent) {
          cursor--;
          const count = !recent.deleted && recent.file?.type?.startsWith('image/') ? recent.photos?.length || 1 : 0;
          photoCounts.set(peek.id, count);
          if (count > 0) groups.push({ id: peek.id, from: peek.from, at: peek.at, count });
          continue;
        }
        if (photoCounts.has(peek.id)) {
          cursor--;
          const count = photoCounts.get(peek.id);
          if (count > 0) groups.push({ id: peek.id, from: peek.from, at: peek.at, count });
          continue;
        }
        if (coldReads >= maxColdReads) break;
        const batch = [], toFetch = [];
        let probe = cursor;
        while (probe > 0 && toFetch.length < 24 && coldReads + toFetch.length < maxColdReads && batch.length < 48) {
          const row = state.ids[--probe];
          batch.push(row);
          if (!row.deleted && row.photoCount == null && !state.recent?.[row.id] && !photoCounts.has(row.id)) toFetch.push(row.id);
        }
        coldReads += toFetch.length;
        const fetched = await Promise.all(toFetch.map(id => readMessage(id, state).catch(() => null)));
        fetched.forEach((m, idx) => {
          const count = m && !m.deleted && m.file?.type?.startsWith('image/') ? m.photos?.length || 1 : 0;
          photoCounts.set(toFetch[idx], count);
        });
        for (const row of batch) {
          cursor--;
          if (row.deleted) continue;
          const count = row.photoCount ?? photoCounts.get(row.id) ?? 0;
          if (count > 0) {
            groups.push({ id: row.id, from: row.from, at: row.at, count });
            if (groups.length >= 24) break;
          }
        }
      }
      return json(200, { groups, before: cursor ? state.ids[cursor].id : null });
    }
    if (method === 'GET' && path === 'pins') {
      const observedVersion = version, observedEpoch = epoch;
      const state = await loadState(), pins = [];
      const ids = state.pinnedIds || [];
      for (let start = 0; start < ids.length; start += 8) {
        const records = await Promise.all(ids.slice(start, start + 8).map(id => readMessage(id, state)));
        for (const message of records) {
          if (!message || message.deleted) continue;
          pins.push({ id: message.id, from: message.from, at: message.at, preview: notificationPreview(message), photo: Boolean(message.file?.type?.startsWith('image/')) });
        }
      }
      return json(200, { pins, epoch: observedEpoch, version: observedVersion });
    }
    if (method === 'GET' && path === 'jump-date') {
      rate(u + 'search', 45, 60000);
      const state = await loadState();
      const active = state.ids.filter(row => !row.deleted);
      const firstAt = active[0]?.at || null, lastAt = active.at(-1)?.at || null;
      if (params.get('bounds') === '1') return json(200, { firstAt, lastAt, count: active.length });
      const start = Number(params.get('start')), end = Number(params.get('end'));
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end <= start || end - start > 48 * 3600000) {
        fail(400, 'Choose a valid date to jump to.');
      }
      if (!active.length) return json(200, { id: null, at: null, exact: false, firstAt: null, lastAt: null });
      let target = active.find(row => row.at >= start && row.at < end);
      const exact = Boolean(target);
      if (!target) target = active.find(row => row.at >= start) || active.at(-1);
      return json(200, { id: target.id, at: target.at, exact, firstAt, lastAt });
    }
    if (method === 'GET' && path === 'search') {
      rate(u + 'search', 45, 60000);
      const filter = (params.get('filter') || 'all').toLowerCase();
      if (!searchFilters.has(filter)) fail(400, 'Invalid search filter.');
      const raw = (params.get('q') || '').trim();
      if ((filter === 'all' && !raw) || raw.length > 120) fail(400, 'Enter a search term up to 120 characters.');
      const needle = raw.toLowerCase();
      const state = await loadState(), before = params.get('before');
      let cursor = before ? state.ids.findIndex(row => row.id === before) : state.ids.length;
      if (cursor < 0) fail(400, 'Invalid search cursor.');
      const results = [];
      let coldReads = 0;
      const maxColdReads = 48;
      const matchesFilter = entry => {
        if (filter === 'all') return true;
        if (filter === 'media') return entry.isMedia;
        if (filter === 'voice') return entry.isVoice;
        if (filter === 'links') return entry.hasLink;
        if (filter === 'files') return entry.isFile;
        return false;
      };
      const pushIfMatch = (id, entry) => {
        if (!entry || !matchesFilter(entry)) return;
        if (!needle) {
          results.push({ id, from: entry.from, at: entry.at, preview: (entry.text || entry.fallbackPreview || 'Attachment').slice(0, 140), photo: entry.photo, kind: entry.kind });
          return;
        }
        const textMatches = entry.lowerText.includes(needle);
        const filename = entry.filenames.find(file => file.lower.includes(needle));
        if (textMatches || filename) {
          results.push({ id, from: entry.from, at: entry.at, preview: (textMatches ? entry.text : filename.name).slice(0, 140), photo: entry.photo, kind: entry.kind });
        }
      };
      while (cursor > 0 && results.length < 30) {
        const peek = state.ids[cursor - 1];
        if (peek.deleted) { cursor--; continue; }
        const recent = state.recent?.[peek.id];
        if (recent) { cursor--; indexForSearch(recent); pushIfMatch(peek.id, searchIndex.get(peek.id)); continue; }
        const indexed = searchIndex.get(peek.id);
        if (indexed) { cursor--; pushIfMatch(peek.id, indexed); continue; }
        if (coldReads >= maxColdReads) break;
        const batch = [], toFetch = [];
        let probe = cursor;
        while (probe > 0 && toFetch.length < 16 && coldReads + toFetch.length < maxColdReads && batch.length < 32) {
          const row = state.ids[--probe];
          batch.push(row);
          if (!row.deleted && !state.recent?.[row.id] && !searchIndex.has(row.id)) toFetch.push(row.id);
        }
        coldReads += toFetch.length;
        const fetched = await Promise.all(toFetch.map(id => readMessage(id, state)));
        for (const message of fetched) if (message && !message.deleted) indexForSearch(message);
        for (const row of batch) {
          cursor--;
          if (row.deleted) continue;
          const rec = state.recent?.[row.id];
          if (rec) indexForSearch(rec);
          pushIfMatch(row.id, searchIndex.get(row.id));
          if (results.length >= 30) break;
        }
      }
      return json(200, { results, before: cursor ? state.ids[cursor].id : null });
    }
    if (method === 'GET' && path === 'details') {
      const observedEpoch = epoch, observedVersion = version;
      return json(200, await details(u, await loadState(), observedEpoch, observedVersion));
    }
    if (method === 'GET' && path === 'profiles') {
      const [{ conv, members }, profiles, names, customNames, quickEmoji, roomTheme] = await Promise.all([
        roomMeta(), profileRevisions(), effectiveNicknames(), loadNicknames().catch(() => ({})), loadQuickEmoji(), loadRoomTheme().catch(() => '')
      ]);
      const peer = (conv?.type === 'dm' || conv?.type === 'preview') ? (members.find(m => m !== u) || '') : '';
      return json(200, { user: u, peer, members, profiles, nicknames: names, customNicknames: customNames || {}, quickEmoji, theme: roomTheme || '' });
    }
    if (method === 'GET' && path === 'wallpaper') {
      const wallpaper = await loadWallpaper();
      if (!wallpaper?.jpeg || wallpaper.revision !== params.get('v')) fail(404, 'Chat background unavailable.');
      const photo = Buffer.from(wallpaper.jpeg, 'base64');
      res.writeHead(200, {
        'Content-Type': 'image/jpeg', 'Content-Length': photo.length,
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'"
      });
      res.end(photo);
      return;
    }
    if (method === 'GET' && path.startsWith('profile/')) {
      const account = decodeURIComponent(path.slice('profile/'.length));
      const members = await roomMembers();
      if (!members.includes(account)) fail(404, 'Profile picture unavailable.');
      return userProfiles.serve(account, params.get('v'), res);
    }
    if (method === 'GET' && (path === 'feed' || path === 'stream')) {
      if (!recoveryStarted) { recoveryStarted = true; schedule(); }
      const options = {
        before: params.get('before'),
        since: params.has('since') ? Number(params.get('since')) : NaN,
        clientEpoch: params.get('epoch'),
        separateDetails: params.get('fast') === '1',
        detailsRequested: params.has('details')
      };
      if (path === 'stream') {
        if (watchers.size >= 48) fail(429, 'Too many open conversations.');
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'private, no-store, no-transform',
          'X-Accel-Buffering': 'no'
        });
        res.flushHeaders();
        options.before = null;
        options.separateDetails = true;
        let lastDetailsRequest = Date.now();
        while (!res.destroyed) {
          const feed = await conversationFeed(u, options);
          if (res.destroyed) break;
          if (!res.write('data: ' + JSON.stringify(feed) + '\n\n')) { res.end(); break; }
          options.since = feed.version;
          options.clientEpoch = feed.epoch;
          if (feed.detailsPending) lastDetailsRequest = Date.now();
          if (epoch === options.clientEpoch && version === options.since) await waitForChange(res);
          if (res.destroyed) break;
          await recheckSession();
          options.detailsRequested = Date.now() - lastDetailsRequest >= 30000;
        }
        return;
      }
      options.liveUpdate = !options.before && params.get('wait') === '1';
      if (options.liveUpdate && options.clientEpoch === epoch && options.since === version) {
        await waitForChange(res);
        if (res.destroyed) return;
        await recheckSession();
      }
      return json(200, await conversationFeed(u, options));
    }
    if (method === 'GET' && path === 'wait') {
      if (Number(params.get('v')) === version && (!params.has('epoch') || params.get('epoch') === epoch)) {
        await waitForChange(res);
      }
      if (!res.destroyed) return json(200, { version });
      return;
    }
    if (method === 'GET' && path.startsWith('file/')) {
      const match = /^file\/([a-f0-9]{32})(?:\/(\d{1,2}))?$/.exec(path);
      if (!match) fail(404, 'Attachment unavailable.');
      const [, id, slot] = match, index = Number(slot || 0);
      const state = await loadState();
      if (!state.ids.some(row => row.id === id && !row.deleted)) fail(404, 'Attachment unavailable.');
      const m = await readMessage(id, state), file = m?.photos?.[index] || (index === 0 ? m?.file : null);
      if (!file || m.deleted) fail(404, 'Attachment unavailable.');
      const stream = await store.media(attachmentKey(id, index));
      const inline = /^(image|audio)\//.test(file.type);
      res.writeHead(200, {
        'Content-Type': file.type,
        'Content-Length': file.size,
        'Cache-Control': 'private, max-age=604800, immutable',
        'Content-Disposition': (inline ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(file.name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16)),
        'Content-Security-Policy': "sandbox; default-src 'none'"
      });
      await pipeline(stream, res);
      return;
    }
    if (path === 'planner' || path.startsWith('planner/')) fail(404, 'Not found.');
    if (method !== 'POST') fail(405, 'Action unavailable.');
    const p = await payload(req, (path === 'send' || path === 'preview-send') ? 33 * 1024 * 1024 : path === 'send-batch' ? 192000 : path === 'profile' ? profilePayloadLimit : path === 'wallpaper' ? wallpaperLimit + 100 : 16000);
    if (path === 'send') {
      await checkChatMute?.(u);
      return json(200, await sendMessage(u, p));
    }
    if (path === 'preview-send') {
      const { conv } = await roomMeta();
      if (!conv || conv.type !== 'preview' || conv.createdBy !== u) fail(403, 'Preview simulation is only available in your preview chat.');
      return json(200, await sendMessage('preview_bot', p));
    }
    if (path === 'preview-typing') {
      const { conv } = await roomMeta();
      if (!conv || conv.type !== 'preview' || conv.createdBy !== u) fail(403, 'Preview simulation is only available in your preview chat.');
      const now = Date.now();
      presence.set('preview_bot', { at: now, viewing: true, typing: p.typing === false ? 0 : now });
      signal([], false);
      return json(200, { typing: p.typing !== false });
    }
    if (path === 'preview-read') {
      const { conv } = await roomMeta();
      if (!conv || conv.type !== 'preview' || conv.createdBy !== u) fail(403, 'Preview simulation is only available in your preview chat.');
      const through = Number(p.through) || Date.now();
      await serialize(async () => {
        const s = await editState();
        const changed = [];
        for (const row of s.ids) {
          if (row.from !== 'preview_bot' && !row.deleted && row.at <= through && !isRowReadBy(row, 'preview_bot')) {
            row.readBy = Array.isArray(row.readBy) ? [...new Set([...row.readBy, 'preview_bot'])] : [row.from, 'preview_bot'];
            row.read = true;
            if (s.recent?.[row.id]) s.recent[row.id].read = true;
            changed.push(row.id);
          }
        }
        if (changed.length) {
          await writeState(s);
          signal(changed);
        }
      });
      return json(200, { ok: true });
    }
    if (path === 'preview-react') {
      const { conv } = await roomMeta();
      if (!conv || conv.type !== 'preview' || conv.createdBy !== u) fail(403, 'Preview simulation is only available in your preview chat.');
      if (!validId(p.id)) fail(400, 'Invalid message.');
      const emoji = typeof p.emoji === 'string' && isSingleEmoji(p.emoji) ? p.emoji : '';
      await serialize(async () => {
        const s = await editState();
        const m = await readMessage(p.id, s);
        if (!m || m.deleted) fail(404, 'Message not found.');
        m.reactions ??= {};
        if (!emoji || m.reactions.preview_bot === emoji) delete m.reactions.preview_bot;
        else m.reactions.preview_bot = emoji;
        (s.recent ??= {})[m.id] = m;
        archived.delete(m.id);
        cacheMessage(m.id, Promise.resolve(m));
        await writeState(s);
        signal([m.id]);
      });
      return json(200, { ok: true });
    }
    if (path === 'send-batch') {
      await checkChatMute?.(u);
      return json(200, await sendTextBatch(u, p.entries));
    }
    if (path === 'pulse') {
      const prev = presence.get(u) || {}, now = Date.now();
      let allowTyping = Boolean(p.typing);
      if (allowTyping && checkChatMute) {
        try { await checkChatMute(u); } catch { allowTyping = false; }
      }
      const changed = stamp(u) !== Boolean(p.viewing) || allowTyping !== (now - (prev.typing || 0) < 4500);
      presence.set(u, { at: now, viewing: p.viewing === true, typing: allowTyping ? now : 0 });
      if (!indexSnapshot || presenceNeedsSave(indexSnapshot)) savePresenceLater();
      if (changed && !presenceSignal) presenceSignal = setTimeout(() => signal([], false), 125).unref();
      return json(200, {});
    }
    if (path === 'profile') {
      rate(u + 'profile', 12, 60000);
      const resData = await userProfiles.save(u, p);
      signal([], true);
      return json(200, resData);
    }
    if (path === 'device') {
      const resData = await userDevices.register(u, key, p);
      signal([], true);
      return json(200, resData);
    }
    if (path === 'test-chat') {
      const members = await roomMembers();
      const targets = members.filter(m => m !== u);
      const device = targets.length ? await userDevices.read(targets[0]).catch(() => null) : null;
      if (!transport.configured || !device) fail(409, 'No connected Android device found for this conversation.');
      if (!device.readiness.notifications) fail(403, 'Notifications are not enabled on that device.');
      rate(u + 'test', 2, 60000);
      const status = await dispatch(device, { kind: 'test', id: randomBytes(16).toString('hex'), sender: u, convId }, Date.now() + 45000);
      return json(200, { status });
    }

    const result = await serialize(async () => {
      if (path === 'nicknames') {
        rate(u + 'nicknames', 20, 60000);
        const [{ conv, members }, usersMap, prevNames] = await Promise.all([roomMeta(), getUsersMap(), loadNicknames()]);
        const changes = Object.entries(p);
        if (!changes.length || changes.some(([account, name]) => !members.includes(account) || typeof name !== 'string' || name.length > 32 || /[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(name))) {
          fail(400, 'Use a nickname up to 32 characters.');
        }
        const names = { ...prevNames };
        const notices = [];
        for (const [account, value] of changes) {
          const defaultLabel = (conv?.type === 'preview' && account === 'preview_bot')
            ? (conv.name || 'Haru Preview')
            : (usersMap.get(account)?.displayName || account);
          const raw = value.trim().normalize('NFC');
          const prevCustom = prevNames[account] || '';
          const prevEffective = prevCustom || defaultLabel;
          // If client submitted an unchanged default displayName (or cleared to default), treat as empty custom nickname.
          const nextCustom = (!raw || raw === defaultLabel) ? '' : raw;
          const nextEffective = nextCustom || defaultLabel;
          if (nextCustom) names[account] = nextCustom; else delete names[account];
          if (prevCustom !== nextCustom && prevEffective !== nextEffective) {
            notices.push({ account, name: nextCustom });
          }
        }
        await store.save(nicknameKey, jsonData(names));
        nicknames = Promise.resolve(names);
        const noticeIds = [];
        if (notices.length) {
          const s = await editState();
          const actorLabel = names[u] || usersMap.get(u)?.displayName || u;
          for (const { account, name } of notices) {
            const noticeId = randomBytes(16).toString('hex');
            const self = account === u;
            const targetLabel = (conv?.type === 'preview' && account === 'preview_bot')
              ? (conv.name || 'Haru Preview')
              : (usersMap.get(account)?.displayName || account);
            const text = name
              ? (self ? `${actorLabel} set their nickname to ${name}` : `${actorLabel} set ${targetLabel}’s nickname to ${name}`)
              : (self ? `${actorLabel} cleared their nickname` : `${actorLabel} cleared ${targetLabel}’s nickname`);
            await appendMessage(s, u, null, noticeId, text, [], null, undefined, { kind: 'nickname', target: account, value: name });
            noticeIds.push(noticeId);
          }
          await writeState(s);
        }
        signal(noticeIds, true);
        return { nicknames: await effectiveNicknames(), customNicknames: names, version, epoch };
      }
      if (path === 'theme') {
        rate(u + 'theme', 20, 60000);
        const nextTheme = (p.remove === true || !p.theme) ? '' : String(p.theme).trim().toLowerCase();
        if (nextTheme && !validRoomThemes.has(nextTheme)) fail(400, 'Choose a valid theme palette.');
        if (!nextTheme) {
          await store.remove([themeKey]);
        } else {
          await store.save(themeKey, jsonData({ theme: nextTheme }));
        }
        themeRecord = Promise.resolve(nextTheme);
        signal([], true);
        return { theme: nextTheme, epoch, version };
      }
      if (path === 'quick-emoji') {
        rate(u + 'quick-emoji', 20, 60000);
        const emoji = p.reset === true ? defaultQuickEmoji : p.emoji;
        if (!isSingleEmoji(emoji)) fail(400, 'Choose a single emoji.');
        await store.save(quickEmojiKey, jsonData({ emoji }));
        quickEmojiRecord = Promise.resolve(emoji);
        signal([], true);
        return { quickEmoji: emoji, version, epoch };
      }
      if (path === 'wallpaper') {
        rate(u + 'wallpaper', 12, 60000);
        if (p.remove === true) {
          await store.remove([wallpaperKey]);
          wallpaperRecord = Promise.resolve(null);
          signal();
          return { wallpaper: null, epoch, version };
        }
        if (typeof p.jpeg !== 'string' || p.jpeg.length > wallpaperLimit || !/^[a-zA-Z0-9+/]+={0,2}$/.test(p.jpeg)) {
          fail(415, 'Choose a supported background photo.');
        }
        const photo = Buffer.from(p.jpeg, 'base64');
        if (photo.length < 4 || photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff || photo.at(-2) !== 0xff || photo.at(-1) !== 0xd9) {
          fail(415, 'Choose a supported background photo.');
        }
        const revision = randomBytes(16).toString('hex');
        const record = { revision, jpeg: photo.toString('base64') };
        await store.save(wallpaperKey, jsonData(record));
        wallpaperRecord = Promise.resolve(record);
        signal();
        return { wallpaper: revision, epoch, version };
      }
      if (path === 'receipt') {
        const ids = Array.isArray(p.ids) ? p.ids : [];
        const hasUpTo = p.read === true && typeof p.upTo === 'number' && Number.isFinite(p.upTo) && p.upTo > 0;
        if ((!ids.length && !hasUpTo) || ids.length > 80 || !ids.every(validId)) fail(400, 'Invalid receipt.');
        const s = await editState(), changedIds = [];
        const requested = new Set(ids);
        let indexChanged = false;
        const detailRows = [];
        for (const row of s.ids) {
          if (row.from === u || row.deleted || row.system) continue;
          const byId = requested.has(row.id);
          const byUpTo = hasUpTo && row.at <= p.upTo && !isRowReadBy(row, u);
          if (!byId && !byUpTo) continue;
          if (byId || s.recent?.[row.id]) {
            detailRows.push(row);
          } else if (byUpTo) {
            // Fast index catch-up for older off-screen messages so unread counts clear reliably.
            row.readBy = Array.isArray(row.readBy) ? row.readBy : [row.from];
            if (!row.readBy.includes(u)) { row.readBy.push(u); indexChanged = true; }
            if (!row.read) { row.read = true; indexChanged = true; }
          }
        }
        // Also acknowledge up to the 24 most recent catch-up rows in full message storage for read receipts
        if (hasUpTo) {
          const extra = s.ids
            .filter(row => row.from !== u && !row.deleted && !row.system && row.at <= p.upTo && !detailRows.includes(row) && !isRowReadBy(row, u))
            .slice(-24);
          detailRows.push(...extra);
        }
        async function acknowledge(row) {
          const message = await readMessage(row.id, s);
          if (!message || message.deleted) return;
          if (message.system) {
            if (!row.system) { row.system = true; row.read = true; indexChanged = true; }
            return;
          }
          const readBy = { ...(message.readBy || {}) };
          const alreadyReadByU = Boolean(readBy[u]);
          if (!message.delivered || (p.read && !alreadyReadByU)) {
            const now = Date.now();
            if (p.read) readBy[u] = now;
            const nextRead = p.read ? (message.read || now) : message.read;
            if (await saveMessage(s, { ...message, delivered: message.delivered || now, read: nextRead, readBy })) indexChanged = true;
            changedIds.push(row.id);
          }
          if (p.read || alreadyReadByU) {
            row.readBy = Array.isArray(row.readBy) ? row.readBy : (row.read ? [u] : [row.from]);
            if (!row.readBy.includes(u)) { row.readBy.push(u); indexChanged = true; }
            if (!row.read) { row.read = true; indexChanged = true; }
          }
        }
        try {
          for (let start = 0; start < detailRows.length; start += 6) {
            const batch = await Promise.allSettled(detailRows.slice(start, start + 6).map(acknowledge));
            const failed = batch.find(result => result.status === 'rejected');
            if (failed) throw failed.reason;
          }
        } finally {
          try { if (indexChanged) await writeState(s); }
          finally { if (changedIds.length || indexChanged) signal(changedIds); }
        }
        if (p.read && (changedIds.length || indexChanged)) {
          try { onRead?.(u); } catch {}
        }
        const { unread, latestMessageAt } = await conversationStatus(u, s);
        return { unread, latestMessageAt };
      }
      if (path === 'pin') {
        if (!validId(p.id) || typeof p.pinned !== 'boolean') fail(400, 'Invalid pin.');
        const state = await editState();
        if (!state.ids.some(row => row.id === p.id && !row.deleted)) fail(404, 'Message unavailable.');
        const pins = state.pinnedIds ??= [];
        if (pins.includes(p.id) !== p.pinned) {
          state.pendingPush = (state.pendingPush || []).filter(job => job.kind !== 'pin' || job.messageId !== p.id);
          if (p.pinned) {
            pins.unshift(p.id);
            state.lastPin = { id: randomBytes(16).toString('hex'), from: u, messageId: p.id, at: Date.now() };
            if (transport.configured) state.pendingPush.push({ ...state.lastPin, kind: 'pin', deadline: Date.now() + 120000 });
          } else {
            pins.splice(pins.indexOf(p.id), 1);
            if (state.lastPin?.messageId === p.id) delete state.lastPin;
          }
          await writeState(state);
          signal([], false);
          if (transport.configured) schedule();
        }
        return { pinnedIds: pins, lastPin: state.lastPin, epoch, version };
      }
      if (path === 'react' || path === 'delete' || path === 'edit') {
        if (!validId(p.id)) fail(400, 'Invalid message.');
        const s = await editState(), row = s.ids.find(x => x.id === p.id && !x.deleted);
        const m = row && await readMessage(p.id, s);
        if (!m || m.deleted) fail(404, 'Message unavailable.');
        if (m.system) fail(400, 'This notice cannot be modified.');
        if (path === 'edit') {
          await checkChatMute?.(u);
          if (m.from !== u) fail(403, 'You can only edit your own messages.');
          if (m.call || !m.text.trim()) fail(400, 'This message cannot be edited.');
          const text = typeof p.text === 'string' ? p.text.trim() : '';
          if (!text || text.length > 5000) fail(400, 'Enter a message up to 5,000 characters.');
          if (text !== m.text) {
            if (p.original !== m.text) fail(409, 'This message changed. Cancel and reopen it to edit the latest version.');
            const { conv: editConv, members: editMembers } = await roomMeta();
            const mentions = editConv?.type === 'group' ? extractMentions(text, editMembers, u) : [];
            const edited = { ...m, text, editedAt: Date.now(), originalText: m.originalText ?? m.text };
            if (mentions.length) { edited.mentions = mentions; row.mentions = mentions; }
            else { delete edited.mentions; delete row.mentions; }
            if (m.editedAt && !m.originalText) edited.originalWasEdited = true;
            delete edited.heartSize;
            if (await saveMessage(s, edited)) await writeState(s);
            signal([m.id]);
          }
          return {};
        }
        if (path === 'react') {
          await checkChatMute?.(u);
          if (p.emoji && !isSingleEmoji(p.emoji)) fail(400, 'Unsupported reaction.');
          const emoji = p.emoji || '';
          if ((m.reactions[u] || '') !== emoji) {
            lastInteractiveWrite = Date.now();
            const nextReactions = { ...m.reactions };
            if (emoji) nextReactions[u] = emoji; else delete nextReactions[u];
            const updated = { ...m, reactions: nextReactions };
            if (transport.configured && m.from !== u) {
              (s.recent ??= {})[m.id] = updated;
              s.pendingPush = (s.pendingPush || []).filter(job => job.kind !== 'reaction' || job.messageId !== m.id || job.from !== u);
              if (emoji) {
                s.pendingPush.push({
                  kind: 'reaction', id: randomBytes(16).toString('hex'),
                  from: u, to: m.from, messageId: m.id, emoji, deadline: Date.now() + 120000
                });
              }
              await commitMessages(s, [m.id]);
            } else {
              if (await saveMessage(s, updated)) await writeState(s);
              signal([m.id]);
            }
          }
          return { emoji, epoch, version };
        }
        if (m.from !== u) fail(403, 'Only the sender can delete this message.');
        row.deleted = true;
        if (s.lastPin?.messageId === m.id) delete s.lastPin;
        if (s.pinnedIds) s.pinnedIds = s.pinnedIds.filter(id => id !== m.id);
        if (s.pendingPush) s.pendingPush = s.pendingPush.filter(job => job.messageId !== m.id);
        await saveMessage(s, {
          ...m, deleted: true, text: '', file: null, photos: undefined, call: undefined, planner: undefined, replyPreview: undefined,
          originalText: undefined, originalWasEdited: undefined, heartSize: undefined, reactions: {}
        });
        try { await writeState(s); }
        finally { signal([m.id]); }
        if (m.file) await store.remove(Array.from({ length: m.photos?.length || 1 }, (_, index) => attachmentKey(m.id, index)));
        return {};
      }
      fail(404, 'Chat action unavailable.');
    });
    json(200, result);
  };

  handler.getUnreadFor = async u => {
    const s = await loadState();
    return s.ids.filter(m => m.from !== u && !m.deleted && !m.system && !isRowReadBy(m, u)).length;
  };
  handler.getUnreadSummaryFor = async u => {
    const s = await loadState();
    let unread = 0;
    let hasMentionUnread = false;
    for (const m of s.ids) {
      if (m.from === u || m.deleted || m.system || isRowReadBy(m, u)) continue;
      unread++;
      if (!hasMentionUnread && Array.isArray(m.mentions) && (m.mentions.includes(u) || m.mentions.includes('everyone'))) {
        hasMentionUnread = true;
      }
    }
    return { unread, hasMentionUnread };
  };
  handler.getOnlineFor = async u => {
    const members = await roomMembers();
    return members.some(m => m !== u && stamp(m));
  };
  handler.getRingingFor = u => calls.getRingingFor(u);
  handler.getVoiceSummary = () => calls.getVoiceSummary?.() || null;
  handler.notifyProfileChange = () => signal([], true);

  return handler;
}
