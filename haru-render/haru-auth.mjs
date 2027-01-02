import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fail } from './haru-store.mjs';

const derive = promisify(scrypt);
const ACCOUNTS_KEY = 'system/accounts.json';
const INVITES_KEY = 'system/invites.json';
const CONVS_KEY = 'system/conversations.json';
const FRIENDS_KEY = 'system/friends.json';
const BONDS_KEY = 'system/bonds.json';
const PREVIEW_BOT = 'preview_bot';
const SESSION_COOKIE = 'haru_session';
const SESSION_LIFE = 90 * 24 * 60 * 60 * 1000;
const SESSION_TEMP_LIFE = 12 * 60 * 60 * 1000;
const SESSION_REFRESH_WINDOW = 60 * 24 * 60 * 60 * 1000;

const digest = value => createHash('sha256').update(value).digest('hex');
const jsonBytes = value => Buffer.from(JSON.stringify(value));
const sessionKey = token => 'sessions/' + digest(token) + '.json';

export function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
}

export function normalizeUid(raw) {
  return String(raw || '').replace(/[^0-9]/g, '').slice(0, 12);
}

function generateUid(usedSet) {
  for (let i = 0; i < 64; i++) {
    const n = 10000000 + (randomBytes(4).readUInt32BE(0) % 90000000);
    const uid = String(n);
    if (!usedSet.has(uid)) {
      usedSet.add(uid);
      return uid;
    }
  }
  return String(10000000 + (Date.now() % 90000000));
}

export function validConvId(id) {
  return typeof id === 'string' && /^[a-z0-9_-]{8,40}$/.test(id);
}

const VALID_CARD_THEMES = new Set(['indigo', 'midnight', 'aurora', 'forest', 'dusk', 'sunset', 'rosewood', 'obsidian']);
const VALID_AVATAR_FRAMES = new Set(['none', 'halo', 'slate', 'frost', 'amber', 'prism']);
const VALID_CARD_STYLES = new Set(['matte', 'tinted', 'glass', 'framed']);
const VALID_BANNER_POS = new Set(['top', 'center', 'bottom']);
const VALID_STATUS_KINDS = new Set(['none', 'playing', 'listening', 'chilling', 'focus', 'away']);
const VALID_UI_PALETTES = new Set(['indigo', 'frost', 'matcha', 'dusk', 'ember', 'obsidian']);
const VALID_BOND_TIERS = new Set(['partner', 'best_friends', 'close_friends']);

function sanitizeProfileTags(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.replace(/[\r\n\t]+/g, ' ').replace(/^#+/, '').trim().normalize('NFC').slice(0, 18);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 4) break;
  }
  return out;
}

export function getAccountRestriction(u, now = Date.now()) {
  const d = u?.disabled;
  if (!d || typeof d !== 'object') return null;
  if (d.mode === 'permanent') return d;
  if (d.mode === 'temporary' && Number(d.until) > now) return d;
  return null;
}

export function formatRestrictionMessage(d) {
  if (!d) return '';
  const reason = d.reason ? ` Reason: ${d.reason}` : '';
  if (d.mode === 'permanent') return `This account has been banned by an admin.${reason}`;
  const untilStr = new Date(d.until).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return `This account is temporarily disabled until ${untilStr}.${reason}`;
}

export function getChatMute(u, now = Date.now()) {
  const m = u?.chatMuted;
  if (!m || typeof m !== 'object') return null;
  if (m.mode === 'permanent') return m;
  if (m.mode === 'temporary' && Number(m.until) > now) return m;
  return null;
}

export function formatChatMuteMessage(m) {
  if (!m) return '';
  const reason = m.reason ? ` Reason: ${m.reason}` : '';
  if (m.mode === 'permanent') return `You are muted by an admin and cannot send messages.${reason}`;
  const untilStr = new Date(m.until).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return `You are muted by an admin until ${untilStr} and cannot send messages.${reason}`;
}

export const VALID_DM_AUDIO_KBPS = new Set([128, 256, 384]);

export function resolveDmAudioKbps(u) {
  if (!u) return 128;
  if ((u.role || 'member') === 'admin') return 384;
  const raw = Number(u.dmAudioKbps);
  if (raw === 384) return 384;
  if (raw === 256 || u.hdVoice256 === true) return 256;
  return 128;
}

export function publicUser(u, { includeModeration = false } = {}) {
  if (!u) return null;
  const activeRestr = getAccountRestriction(u);
  const activeMute = getChatMute(u);
  const role = u.role || 'member';
  const dmMaxAudioKbps = resolveDmAudioKbps(u);
  const hdVoice256 = dmMaxAudioKbps >= 256;
  const hdVoice384 = dmMaxAudioKbps >= 384;
  const hdScreen1440 = role === 'admin' || u.hdScreen1440 === true;
  const out = {
    username: u.username,
    uid: u.uid || '',
    displayName: u.displayName || u.username,
    role,
    bio: u.bio || '',
    tagline: u.tagline || '',
    pronouns: u.pronouns || '',
    cardTheme: VALID_CARD_THEMES.has(u.cardTheme) ? u.cardTheme : 'indigo',
    avatarFrame: VALID_AVATAR_FRAMES.has(u.avatarFrame) ? u.avatarFrame : 'none',
    cardStyle: VALID_CARD_STYLES.has(u.cardStyle) ? u.cardStyle : 'matte',
    bannerPos: VALID_BANNER_POS.has(u.bannerPos) ? u.bannerPos : 'center',
    statusKind: VALID_STATUS_KINDS.has(u.statusKind) ? u.statusKind : 'none',
    statusText: u.statusText || '',
    profileTags: sanitizeProfileTags(u.profileTags),
    themeMode: u.themeMode === 'fixed' ? 'fixed' : 'per_chat',
    fixedTheme: VALID_UI_PALETTES.has(u.fixedTheme) ? u.fixedTheme : 'indigo',
    hdVoice256,
    hdVoice384,
    dmMaxAudioKbps,
    hdScreen1440,
    maxScreenHeight: hdScreen1440 ? 1440 : 720,
    createdAt: u.createdAt || 0,
    chatMuted: Boolean(activeMute),
    chatMute: activeMute ? {
      mode: activeMute.mode,
      until: activeMute.until || 0,
      reason: activeMute.reason || '',
      by: activeMute.by || '',
      at: activeMute.at || 0
    } : null,
    accountStatus: activeRestr
      ? (activeRestr.mode === 'permanent' ? 'banned' : 'disabled')
      : activeMute ? 'muted' : 'active'
  };
  if (includeModeration) {
    out.dmAudioTier = dmMaxAudioKbps;
    out.hdVoiceGranted = role !== 'admin' && dmMaxAudioKbps >= 256;
    out.hdVoice384Granted = role !== 'admin' && dmMaxAudioKbps >= 384;
    out.hdScreenGranted = u.hdScreen1440 === true;
    out.disabled = activeRestr ? {
      mode: activeRestr.mode,
      until: activeRestr.until || 0,
      reason: activeRestr.reason || '',
      by: activeRestr.by || '',
      at: activeRestr.at || 0
    } : null;
  }
  return out;
}

async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  const hash = (await derive(String(password), salt, 32)).toString('hex');
  return { salt, hash };
}

async function verifyPassword(password, salt, expectedHash) {
  try {
    const derived = await derive(String(password), String(salt), 32);
    const expected = Buffer.from(String(expectedHash), 'hex');
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function createHaruDirectory({ store, env, onEvent }) {
  let writes = Promise.resolve();
  const serialize = fn => {
    const job = writes.then(fn);
    writes = job.catch(() => {});
    return job;
  };

  let accountsCache, invitesCache, convsCache, friendsCache, bondsCache;
  let seeded = false;

  async function loadBonds() {
    bondsCache ??= store.json(BONDS_KEY).then(d => ({
      bonds: Array.isArray(d?.bonds) ? d.bonds : [],
      requests: Array.isArray(d?.requests) ? d.requests : []
    })).catch(e => { bondsCache = undefined; throw e; });
    return bondsCache;
  }
  async function saveBonds(data) {
    const clean = { version: 1, bonds: data.bonds || [], requests: data.requests || [] };
    await store.save(BONDS_KEY, jsonBytes(clean));
    bondsCache = Promise.resolve(clean);
  }
  const samePair = (p, a, b) => {
    const [x, y] = pairKey(a, b);
    return Array.isArray(p) && p[0] === x && p[1] === y;
  };

  async function loadFriends() {
    friendsCache ??= store.json(FRIENDS_KEY).then(d => ({
      pairs: Array.isArray(d?.pairs) ? d.pairs : [],
      requests: Array.isArray(d?.requests) ? d.requests : []
    })).catch(e => { friendsCache = undefined; throw e; });
    return friendsCache;
  }
  async function saveFriends(data) {
    const clean = { version: 1, pairs: data.pairs || [], requests: data.requests || [] };
    await store.save(FRIENDS_KEY, jsonBytes(clean));
    friendsCache = Promise.resolve(clean);
  }
  const pairKey = (a, b) => a < b ? [a, b] : [b, a];
  const hasPair = (pairs, a, b) => {
    const [x, y] = pairKey(a, b);
    return pairs.some(p => Array.isArray(p) && p[0] === x && p[1] === y);
  };

  async function loadAccounts() {
    accountsCache ??= store.json(ACCOUNTS_KEY).then(d => Array.isArray(d?.users) ? d.users : []).catch(e => { accountsCache = undefined; throw e; });
    return accountsCache;
  }
  async function saveAccounts(users) {
    await store.save(ACCOUNTS_KEY, jsonBytes({ version: 1, users }));
    accountsCache = Promise.resolve(users);
  }

  async function loadInvites() {
    invitesCache ??= store.json(INVITES_KEY).then(d => Array.isArray(d?.invites) ? d.invites : []).catch(e => { invitesCache = undefined; throw e; });
    return invitesCache;
  }
  async function saveInvites(invites) {
    await store.save(INVITES_KEY, jsonBytes({ version: 1, invites }));
    invitesCache = Promise.resolve(invites);
  }

  async function loadConversations() {
    convsCache ??= store.json(CONVS_KEY).then(d => Array.isArray(d?.conversations) ? d.conversations : []).catch(e => { convsCache = undefined; throw e; });
    return convsCache;
  }
  async function saveConversations(conversations) {
    await store.save(CONVS_KEY, jsonBytes({ version: 1, conversations }));
    convsCache = Promise.resolve(conversations);
  }

  async function ensureSeeded() {
    if (seeded) return;
    await serialize(async () => {
      if (seeded) return;
      await store.ready();
      const existing = await loadAccounts();
      if (existing.length > 0) {
        // Backfill 8-digit UIDs for any pre-existing accounts
        const used = new Set(existing.map(u => u.uid).filter(Boolean));
        let mutated = false;
        const next = structuredClone(existing);
        for (const u of next) {
          if (!u.uid) { u.uid = generateUid(used); mutated = true; }
        }
        if (mutated) await saveAccounts(next);
        seeded = true;
        return;
      }
      const adminUsername = normalizeUsername(env.HARU_ADMIN_USERNAME || 'admin') || 'admin';
      const adminPassword = env.HARU_ADMIN_PASSWORD || '';
      if (!adminPassword) {
        seeded = true;
        return;
      }
      const users = [];
      const usedUids = new Set();
      const { salt, hash } = await hashPassword(adminPassword);
      users.push({
        username: adminUsername,
        uid: generateUid(usedUids),
        displayName: adminUsername.charAt(0).toUpperCase() + adminUsername.slice(1),
        role: 'admin',
        salt,
        hash,
        bio: '',
        createdAt: Date.now()
      });
      // Optional local dev fixtures for instant multi-user testing
      if (env.HARU_LOCAL_DEVELOPMENT === '1' && env.HARU_SEED_FIXTURES === '1') {
        for (const [uname, dname, pwd] of [
          ['alex', 'Alex', 'local-alex-only'],
          ['sam', 'Sam', 'local-sam-only']
        ]) {
          const creds = await hashPassword(pwd);
          users.push({
            username: uname,
            uid: generateUid(usedUids),
            displayName: dname,
            role: 'member',
            salt: creds.salt,
            hash: creds.hash,
            bio: '',
            createdAt: Date.now()
          });
        }
      }
      await saveAccounts(users);

      if (env.HARU_LOCAL_DEVELOPMENT === '1' && env.HARU_SEED_FIXTURES === '1') {
        const now = Date.now();
        await saveFriends({
          pairs: [pairKey(adminUsername, 'alex'), pairKey(adminUsername, 'sam'), pairKey('alex', 'sam')],
          requests: []
        });
        await saveConversations([
          {
            id: 'dm_' + randomBytes(8).toString('hex'),
            type: 'dm',
            name: '',
            members: [adminUsername, 'alex'],
            createdBy: adminUsername,
            createdAt: now,
            lastMessageAt: now,
            lastMessagePreview: ''
          },
          {
            id: 'grp_' + randomBytes(8).toString('hex'),
            type: 'group',
            name: 'Weekend Crew',
            members: [adminUsername, 'alex', 'sam'],
            createdBy: adminUsername,
            createdAt: now - 1000,
            lastMessageAt: now - 1000,
            lastMessagePreview: 'Group created'
          }
        ]);
      }
      seeded = true;
    });
  }

  // Session store (durable JSON per session token, compatible with FCM device session checks)
  const sessions = new Map();

  function parseCookie(req) {
    const header = String(req.headers.cookie || '');
    for (const part of header.split(';')) {
      const idx = part.indexOf('=');
      if (idx < 0) continue;
      if (part.slice(0, idx).trim() === SESSION_COOKIE) {
        try { return decodeURIComponent(part.slice(idx + 1).trim()); }
        catch { return ''; }
      }
    }
    return '';
  }

  async function readSessionByKey(key) {
    if (!key) return null;
    const cached = sessions.get(key);
    if (cached && cached.until > Date.now()) return cached.record;
    const record = await store.json(key);
    if (record && record.expires > Date.now()) {
      sessions.set(key, { record, until: Date.now() + 30000 });
      return record;
    }
    sessions.delete(key);
    return null;
  }

  async function getSession(req) {
    const token = parseCookie(req);
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
    const key = sessionKey(token);
    const record = await readSessionByKey(key);
    if (!record) return null;
    const users = await loadAccounts();
    const user = users.find(u => u.username === record.user);
    if (!user) return null;
    if (getAccountRestriction(user)) return null;
    // Slide persistent "Stay signed in" sessions forward automatically when active
    if (record.remember !== false && record.expires - Date.now() < SESSION_REFRESH_WINDOW) {
      const refreshed = { ...record, remember: true, expires: Date.now() + SESSION_LIFE };
      sessions.set(key, { record: refreshed, until: Date.now() + 30000 });
      store.save(key, jsonBytes(refreshed)).catch(() => {});
      return { user, key, token, record: refreshed };
    }
    return { user, key, token, record };
  }

  async function createSession(user, req, options = {}) {
    const remember = options.remember !== false;
    const ttl = remember ? SESSION_LIFE : SESSION_TEMP_LIFE;
    const token = randomBytes(32).toString('hex');
    const key = sessionKey(token);
    const record = { user: user.username, remember, created: Date.now(), expires: Date.now() + ttl };
    await store.save(key, jsonBytes(record));
    sessions.set(key, { record, until: Date.now() + 30000 });
    const secure = req?.headers?.['x-forwarded-proto'] === 'https';
    const cookie = [
      `${SESSION_COOKIE}=${token}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      ...(remember ? [`Max-Age=${Math.floor(ttl / 1000)}`] : []),
      ...(secure ? ['Secure'] : [])
    ].join('; ');
    return { token, key, cookie, record };
  }

  async function destroySession(req) {
    const token = parseCookie(req);
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      const key = sessionKey(token);
      sessions.delete(key);
      await store.remove([key]).catch(() => {});
    }
    return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
  }

  // Auth operations
  async function login({ username, password }) {
    await ensureSeeded();
    const norm = normalizeUsername(username);
    if (!norm || typeof password !== 'string' || !password) fail(401, 'Invalid username or password.');
    const users = await loadAccounts();
    const user = users.find(u => u.username === norm);
    if (!user || !(await verifyPassword(password, user.salt, user.hash))) {
      fail(401, 'Invalid username or password.');
    }
    const restr = getAccountRestriction(user);
    if (restr) fail(403, formatRestrictionMessage(restr), 'account_disabled');
    return user;
  }

  async function register({ inviteCode, username, displayName, password }) {
    await ensureSeeded();
    const code = String(inviteCode || '').trim().toUpperCase();
    const norm = normalizeUsername(username);
    const cleanDisplay = String(displayName || '').trim().normalize('NFC').slice(0, 40) || norm;
    const rawPass = String(password || '');

    if (!code) fail(400, 'An invite code is required to sign up.');
    if (norm.length < 2 || norm.length > 24) fail(400, 'Username must be 2–24 letters, numbers, dots, or underscores.');
    if (['both', 'everyone', 'all', 'system', 'haru', 'preview_bot'].includes(norm)) fail(400, 'That username is reserved.');
    if (rawPass.length < 6 || rawPass.length > 128) fail(400, 'Password must be at least 6 characters.');

    let createdUser;
    await serialize(async () => {
      const invites = structuredClone(await loadInvites());
      const invite = invites.find(i => i.code === code);
      if (!invite || invite.revoked) fail(403, 'Invalid or revoked invite code.');
      if (invite.expiresAt && Date.now() > invite.expiresAt) fail(403, 'This invite code has expired.');
      if ((invite.uses || 0) >= (invite.maxUses || 1)) fail(403, 'This invite code has reached its usage limit.');

      const users = structuredClone(await loadAccounts());
      if (users.some(u => u.username === norm)) fail(409, 'That username is already taken.');

      const { salt, hash } = await hashPassword(rawPass);
      const usedUids = new Set(users.map(u => u.uid).filter(Boolean));
      createdUser = {
        username: norm,
        uid: generateUid(usedUids),
        displayName: cleanDisplay,
        role: users.length === 0 ? 'admin' : 'member',
        salt,
        hash,
        bio: '',
        createdAt: Date.now()
      };
      users.push(createdUser);
      invite.uses = (invite.uses || 0) + 1;
      invite.usedBy = Array.isArray(invite.usedBy) ? invite.usedBy : [];
      invite.usedBy.push({ username: norm, displayName: cleanDisplay, at: Date.now() });

      await saveAccounts(users);
      await saveInvites(invites);
    });

    onEvent?.({ type: 'directory' });
    return createdUser;
  }

  async function updateAccount(username, {
    displayName, bio, tagline, pronouns, cardTheme, avatarFrame, cardStyle, bannerPos,
    statusKind, statusText, profileTags, themeMode, fixedTheme, currentPassword, newPassword
  }) {
    let updated;
    await serialize(async () => {
      const users = structuredClone(await loadAccounts());
      const target = users.find(u => u.username === username);
      if (!target) fail(404, 'Account not found.');
      if (typeof displayName === 'string' && displayName.trim()) {
        target.displayName = displayName.trim().normalize('NFC').slice(0, 40);
      }
      if (typeof bio === 'string') {
        target.bio = bio.trim().normalize('NFC').slice(0, 160);
      }
      if (typeof tagline === 'string') {
        target.tagline = tagline.trim().normalize('NFC').slice(0, 28);
      }
      if (typeof pronouns === 'string') {
        target.pronouns = pronouns.replace(/[\r\n\t]+/g, ' ').trim().normalize('NFC').slice(0, 24);
      }
      if (typeof cardTheme === 'string' && VALID_CARD_THEMES.has(cardTheme)) {
        target.cardTheme = cardTheme;
      }
      if (typeof avatarFrame === 'string' && VALID_AVATAR_FRAMES.has(avatarFrame)) {
        target.avatarFrame = avatarFrame;
      }
      if (typeof cardStyle === 'string' && VALID_CARD_STYLES.has(cardStyle)) {
        target.cardStyle = cardStyle;
      }
      if (typeof bannerPos === 'string' && VALID_BANNER_POS.has(bannerPos)) {
        target.bannerPos = bannerPos;
      }
      if (typeof statusKind === 'string' && VALID_STATUS_KINDS.has(statusKind)) {
        target.statusKind = statusKind;
      }
      if (typeof statusText === 'string') {
        target.statusText = statusText.replace(/[\r\n\t]+/g, ' ').trim().normalize('NFC').slice(0, 48);
      }
      if (Array.isArray(profileTags)) {
        target.profileTags = sanitizeProfileTags(profileTags);
      }
      if (themeMode === 'fixed' || themeMode === 'per_chat') {
        target.themeMode = themeMode;
      }
      if (typeof fixedTheme === 'string' && VALID_UI_PALETTES.has(fixedTheme)) {
        target.fixedTheme = fixedTheme;
      }
      if (typeof newPassword === 'string' && newPassword.length > 0) {
        if (typeof currentPassword !== 'string' || !(await verifyPassword(currentPassword, target.salt, target.hash))) {
          fail(403, 'Current password is incorrect.');
        }
        if (newPassword.length < 6 || newPassword.length > 128) {
          fail(400, 'New password must be at least 6 characters.');
        }
        const creds = await hashPassword(newPassword);
        target.salt = creds.salt;
        target.hash = creds.hash;
      }
      updated = target;
      await saveAccounts(users);
    });
    onEvent?.({ type: 'directory' });
    return updated;
  }

  async function revokeAllSessionsFor(username) {
    const target = normalizeUsername(username);
    if (!target) return;
    for (const [k, entry] of [...sessions.entries()]) {
      if (entry?.record?.user === target) sessions.delete(k);
    }
    try {
      const files = await store.names('sessions');
      const toRemove = [];
      for (const name of files) {
        const key = 'sessions/' + name;
        const rec = await store.json(key).catch(() => null);
        if (rec?.user === target) {
          sessions.delete(key);
          toRemove.push(key);
        }
      }
      if (toRemove.length) await store.remove(toRemove).catch(() => {});
    } catch {}
  }

  async function moderateUser(adminUsername, { target, action, durationHours, reason }) {
    await ensureSeeded();
    const targetName = normalizeUsername(target);
    if (!targetName) fail(400, 'Select a valid user.');
    if (targetName === adminUsername) fail(400, 'You cannot restrict your own admin account.');
    if (!['ban', 'disable', 'mute', 'unmute', 'restore'].includes(action)) fail(400, 'Choose mute, unmute, ban, disable, or restore.');
    const cleanReason = String(reason || '').trim().normalize('NFC').slice(0, 140);
    let updatedUser;
    await serialize(async () => {
      const users = structuredClone(await loadAccounts());
      const found = users.find(u => u.username === targetName);
      if (!found) fail(404, 'User not found.');
      if (found.role === 'admin') fail(403, 'Admin accounts cannot be restricted here.');
      const now = Date.now();
      if (action === 'restore') {
        delete found.disabled;
        delete found.chatMuted;
      } else if (action === 'unmute') {
        delete found.chatMuted;
      } else if (action === 'mute') {
        const hrs = Number(durationHours);
        if (hrs > 0) {
          const clamped = Math.max(0.25, Math.min(24 * 90, hrs));
          found.chatMuted = { mode: 'temporary', until: now + Math.round(clamped * 3600000), reason: cleanReason, by: adminUsername, at: now };
        } else {
          found.chatMuted = { mode: 'permanent', until: 0, reason: cleanReason, by: adminUsername, at: now };
        }
      } else if (action === 'ban') {
        found.disabled = { mode: 'permanent', until: 0, reason: cleanReason, by: adminUsername, at: now };
      } else {
        const hrs = Math.max(0.25, Math.min(24 * 90, Number(durationHours) || 24));
        found.disabled = { mode: 'temporary', until: now + Math.round(hrs * 3600000), reason: cleanReason, by: adminUsername, at: now };
      }
      updatedUser = found;
      await saveAccounts(users);
    });
    if (action === 'ban' || action === 'disable') {
      await revokeAllSessionsFor(targetName);
      onEvent?.({
        type: 'account-restricted',
        members: [targetName],
        message: formatRestrictionMessage(updatedUser.disabled)
      });
    } else if (action === 'mute' || action === 'unmute' || action === 'restore') {
      const activeMute = getChatMute(updatedUser);
      onEvent?.({
        type: 'account-mute',
        members: [targetName],
        chatMuted: Boolean(activeMute),
        chatMute: activeMute ? {
          mode: activeMute.mode,
          until: activeMute.until || 0,
          reason: activeMute.reason || '',
          by: activeMute.by || '',
          at: activeMute.at || 0
        } : null,
        message: activeMute ? formatChatMuteMessage(activeMute) : ''
      });
    }
    onEvent?.({ type: 'directory' });
    return publicUser(updatedUser, { includeModeration: true });
  }

  async function setUserHdVoice(adminUsername, { target, bitrate, enabled }) {
    await ensureSeeded();
    const targetName = normalizeUsername(target);
    if (!targetName) fail(400, 'Select a valid user.');
    let nextKbps;
    if (bitrate !== undefined && bitrate !== null && bitrate !== '') {
      const parsed = Number(bitrate);
      if (!VALID_DM_AUDIO_KBPS.has(parsed)) fail(400, 'Choose 128, 256, or 384 kbps for DM audio.');
      nextKbps = parsed;
    } else {
      nextKbps = enabled === true ? 256 : 128;
    }
    let updatedUser;
    await serialize(async () => {
      const users = structuredClone(await loadAccounts());
      const found = users.find(u => u.username === targetName);
      if (!found) fail(404, 'User not found.');
      if (found.role === 'admin') {
        if (nextKbps < 384) fail(403, 'Admin accounts always have 384 kbps DM calls enabled by default.');
        updatedUser = found;
        return;
      }
      if (nextKbps >= 256) {
        found.dmAudioKbps = nextKbps;
        found.hdVoice256 = true;
        found.hdVoiceBy = adminUsername;
        found.hdVoiceAt = Date.now();
      } else {
        delete found.dmAudioKbps;
        delete found.hdVoice256;
        delete found.hdVoiceBy;
        delete found.hdVoiceAt;
      }
      updatedUser = found;
      await saveAccounts(users);
    });
    const finalKbps = resolveDmAudioKbps(updatedUser);
    onEvent?.({ type: 'directory' });
    onEvent?.({
      type: 'voice-tier',
      members: [targetName],
      username: targetName,
      dmMaxAudioKbps: finalKbps,
      hdVoice256: finalKbps >= 256,
      hdVoice384: finalKbps >= 384
    });
    return publicUser(updatedUser, { includeModeration: true });
  }

  async function setUserHdScreen(adminUsername, { target, enabled }) {
    await ensureSeeded();
    const targetName = normalizeUsername(target);
    if (!targetName) fail(400, 'Select a valid user.');
    const allow = enabled === true;
    let updatedUser;
    await serialize(async () => {
      const users = structuredClone(await loadAccounts());
      const found = users.find(u => u.username === targetName);
      if (!found) fail(404, 'User not found.');
      if (found.role === 'admin') {
        if (!allow) fail(403, 'Admin accounts always have up to 1440p screen sharing enabled by default.');
        updatedUser = found;
        return;
      }
      if (allow) {
        found.hdScreen1440 = true;
        found.hdScreenBy = adminUsername;
        found.hdScreenAt = Date.now();
      } else {
        delete found.hdScreen1440;
        delete found.hdScreenBy;
        delete found.hdScreenAt;
      }
      updatedUser = found;
      await saveAccounts(users);
    });
    onEvent?.({ type: 'directory' });
    onEvent?.({ type: 'screen-tier', members: [targetName], username: targetName, hdScreen1440: allow });
    return publicUser(updatedUser, { includeModeration: true });
  }

  // Friends & UID directory
  async function getFriendsState(username) {
    await ensureSeeded();
    const [data, users] = await Promise.all([loadFriends(), loadAccounts()]);
    const userMap = new Map(users.map(u => [u.username, publicUser(u)]));
    const me = userMap.get(username);
    const friendNames = new Set();
    for (const pair of data.pairs) {
      if (!Array.isArray(pair) || pair.length !== 2) continue;
      if (pair[0] === username) friendNames.add(pair[1]);
      else if (pair[1] === username) friendNames.add(pair[0]);
    }
    const friends = [...friendNames].map(u => userMap.get(u)).filter(Boolean);
    const incoming = data.requests
      .filter(r => r.to === username && userMap.has(r.from))
      .map(r => ({ id: r.id, from: r.from, user: userMap.get(r.from), at: r.at }));
    const outgoing = data.requests
      .filter(r => r.from === username && userMap.has(r.to))
      .map(r => ({ id: r.id, to: r.to, user: userMap.get(r.to), at: r.at }));
    return { uid: me?.uid || '', friends, incoming, outgoing };
  }

  async function sendFriendRequest(fromUsername, { uid, target }) {
    await ensureSeeded();
    const cleanUid = normalizeUid(uid);
    const cleanTarget = normalizeUsername(target);
    if (!cleanUid && !cleanTarget) fail(400, 'Enter a friend’s UID.');
    const users = await loadAccounts();
    const match = cleanUid
      ? users.find(u => u.uid === cleanUid)
      : users.find(u => u.username === cleanTarget);
    if (!match) fail(404, cleanUid ? 'No Haru account found with that UID.' : 'User not found.');
    if (match.username === fromUsername) fail(400, 'You cannot add yourself.');

    let result;
    await serialize(async () => {
      const data = structuredClone(await loadFriends());
      if (hasPair(data.pairs, fromUsername, match.username)) {
        fail(409, 'You’re already friends with ' + (match.displayName || match.username) + '.');
      }
      const reverseIdx = data.requests.findIndex(r => r.from === match.username && r.to === fromUsername);
      if (reverseIdx >= 0) {
        data.requests.splice(reverseIdx, 1);
        data.pairs.push(pairKey(fromUsername, match.username));
        await saveFriends(data);
        result = { accepted: true, friend: publicUser(match) };
        return;
      }
      if (data.requests.some(r => r.from === fromUsername && r.to === match.username)) {
        fail(409, 'Friend request already sent.');
      }
      const req = { id: randomBytes(8).toString('hex'), from: fromUsername, to: match.username, at: Date.now() };
      data.requests.unshift(req);
      await saveFriends(data);
      result = { sent: true, request: { ...req, user: publicUser(match) } };
    });
    onEvent?.({ type: 'friends', members: [fromUsername, match.username] });
    return result;
  }

  async function respondFriendRequest(username, { from, accept }) {
    const sender = normalizeUsername(from);
    if (!sender) fail(400, 'Invalid friend request.');
    let matched = false;
    await serialize(async () => {
      const data = structuredClone(await loadFriends());
      const idx = data.requests.findIndex(r => r.from === sender && r.to === username);
      if (idx < 0) fail(404, 'Friend request not found.');
      data.requests.splice(idx, 1);
      if (accept === true && !hasPair(data.pairs, username, sender)) {
        data.pairs.push(pairKey(username, sender));
      }
      matched = true;
      await saveFriends(data);
    });
    if (matched) onEvent?.({ type: 'friends', members: [username, sender] });
    return { ok: true, accepted: accept === true };
  }

  async function cancelFriendRequest(username, { to }) {
    const target = normalizeUsername(to);
    if (!target) fail(400, 'Invalid target.');
    await serialize(async () => {
      const data = structuredClone(await loadFriends());
      const idx = data.requests.findIndex(r => r.from === username && r.to === target);
      if (idx < 0) fail(404, 'Pending request not found.');
      data.requests.splice(idx, 1);
      await saveFriends(data);
    });
    onEvent?.({ type: 'friends', members: [username, target] });
    return { ok: true };
  }

  async function removeFriend(username, { target }) {
    const other = normalizeUsername(target);
    if (!other) fail(400, 'Invalid friend.');
    await serialize(async () => {
      const [data, bData] = await Promise.all([loadFriends(), loadBonds()]);
      const nextFriends = structuredClone(data);
      const [x, y] = pairKey(username, other);
      const before = nextFriends.pairs.length;
      nextFriends.pairs = nextFriends.pairs.filter(p => !(Array.isArray(p) && p[0] === x && p[1] === y));
      if (nextFriends.pairs.length === before) fail(404, 'Friend not found.');
      await saveFriends(nextFriends);
      const nextBonds = structuredClone(bData);
      const bBefore = nextBonds.bonds.length + nextBonds.requests.length;
      nextBonds.bonds = nextBonds.bonds.filter(b => !samePair(b.pair, username, other));
      nextBonds.requests = nextBonds.requests.filter(r => !samePair([r.from, r.to], username, other));
      if (nextBonds.bonds.length + nextBonds.requests.length !== bBefore) {
        await saveBonds(nextBonds);
      }
    });
    onEvent?.({ type: 'friends', members: [username, other] });
    onEvent?.({ type: 'bonds', members: [username, other] });
    return { ok: true };
  }

  // Mutual Connection Bonds (Partner, Best Friends, Close Friends) with explicit consent
  async function getBondsState(username) {
    await ensureSeeded();
    const [data, users] = await Promise.all([loadBonds(), loadAccounts()]);
    const userMap = new Map(users.map(u => [u.username, publicUser(u)]));
    const bonds = [];
    const activeTierByUser = new Map();
    for (const b of data.bonds) {
      if (!Array.isArray(b.pair) || b.pair.length !== 2) continue;
      const otherName = b.pair[0] === username ? b.pair[1] : b.pair[1] === username ? b.pair[0] : '';
      if (!otherName || !userMap.has(otherName)) continue;
      activeTierByUser.set(otherName, b.tier);
      bonds.push({
        username: otherName,
        user: userMap.get(otherName),
        tier: b.tier,
        since: b.since || 0
      });
    }
    const incoming = data.requests
      .filter(r => r.to === username && userMap.has(r.from) && activeTierByUser.get(r.from) !== r.tier)
      .map(r => ({ id: r.id, from: r.from, user: userMap.get(r.from), tier: r.tier, note: r.note || '', at: r.at }));
    const outgoing = data.requests
      .filter(r => r.from === username && userMap.has(r.to) && activeTierByUser.get(r.to) !== r.tier)
      .map(r => ({ id: r.id, to: r.to, user: userMap.get(r.to), tier: r.tier, note: r.note || '', at: r.at }));
    return { bonds, incoming, outgoing };
  }

  async function getBondRelation(username, targetUsername) {
    await ensureSeeded();
    const target = normalizeUsername(targetUsername);
    if (!target || target === username) return { bond: null, bondRequest: null };
    const data = await loadBonds();
    const active = data.bonds.find(b => samePair(b.pair, username, target));
    const inc = data.requests.find(r => r.from === target && r.to === username && (!active || active.tier !== r.tier));
    const out = data.requests.find(r => r.from === username && r.to === target && (!active || active.tier !== r.tier));
    const bond = active ? { tier: active.tier, since: active.since || 0 } : null;
    const bondRequest = inc
      ? { id: inc.id, direction: 'incoming', from: inc.from, tier: inc.tier, note: inc.note || '', at: inc.at }
      : out
        ? { id: out.id, direction: 'outgoing', to: out.to, tier: out.tier, note: out.note || '', at: out.at }
        : null;
    return { bond, bondRequest };
  }

  async function requestBond(fromUsername, { target, tier, note = '' }) {
    await ensureSeeded();
    const other = normalizeUsername(target);
    const cleanTier = String(tier || '').trim().toLowerCase();
    const cleanNote = String(note || '').trim().normalize('NFC').slice(0, 120);
    if (!other || other === fromUsername) fail(400, 'Choose a friend to connect with.');
    if (!VALID_BOND_TIERS.has(cleanTier)) fail(400, 'Choose Partner, Best Friends, or Close Friends.');
    const [users, friendsData] = await Promise.all([loadAccounts(), loadFriends()]);
    const match = users.find(u => u.username === other);
    if (!match) fail(404, 'User not found.');
    if (!hasPair(friendsData.pairs, fromUsername, other)) {
      fail(403, 'You need to be friends before setting a connection type.');
    }
    let result;
    await serialize(async () => {
      const data = structuredClone(await loadBonds());
      const existing = data.bonds.find(b => samePair(b.pair, fromUsername, other));
      if (existing && existing.tier === cleanTier) {
        fail(409, 'You already share this connection type.');
      }
      if (cleanTier === 'partner') {
        const myOtherPartner = data.bonds.find(b => b.tier === 'partner' && b.pair.includes(fromUsername) && !samePair(b.pair, fromUsername, other));
        if (myOtherPartner) fail(409, 'You already have an active Partner bond. Remove it first to set a new Partner.');
        const theirOtherPartner = data.bonds.find(b => b.tier === 'partner' && b.pair.includes(other) && !samePair(b.pair, fromUsername, other));
        if (theirOtherPartner) fail(409, (match.displayName || other) + ' already has an active Partner bond.');
      }
      const reverseIdx = data.requests.findIndex(r => r.from === other && r.to === fromUsername && r.tier === cleanTier);
      if (reverseIdx >= 0) {
        data.requests.splice(reverseIdx, 1);
        data.requests = data.requests.filter(r => !samePair([r.from, r.to], fromUsername, other));
        const now = Date.now();
        if (existing) { existing.tier = cleanTier; existing.since = now; existing.updatedBy = fromUsername; }
        else data.bonds.push({ pair: pairKey(fromUsername, other), tier: cleanTier, since: now, updatedBy: fromUsername });
        await saveBonds(data);
        result = { accepted: true, bond: { tier: cleanTier, since: now } };
        return;
      }
      data.requests = data.requests.filter(r => !(r.from === fromUsername && r.to === other));
      const req = {
        id: randomBytes(8).toString('hex'),
        from: fromUsername,
        to: other,
        tier: cleanTier,
        note: cleanNote,
        at: Date.now()
      };
      data.requests.unshift(req);
      await saveBonds(data);
      result = { sent: true, request: { ...req, user: publicUser(match) } };
    });
    onEvent?.({ type: 'bonds', members: [fromUsername, other] });
    return result;
  }

  async function respondBondRequest(username, { from, accept }) {
    await ensureSeeded();
    const sender = normalizeUsername(from);
    if (!sender) fail(400, 'Invalid connection request.');
    let appliedTier = '';
    await serialize(async () => {
      const data = structuredClone(await loadBonds());
      const idx = data.requests.findIndex(r => r.from === sender && r.to === username);
      if (idx < 0) fail(404, 'Connection request not found.');
      const req = data.requests[idx];
      if (accept === true) {
        if (req.tier === 'partner') {
          const myOther = data.bonds.find(b => b.tier === 'partner' && b.pair.includes(username) && !samePair(b.pair, username, sender));
          if (myOther) fail(409, 'Remove your current Partner bond first before accepting another.');
          const theirOther = data.bonds.find(b => b.tier === 'partner' && b.pair.includes(sender) && !samePair(b.pair, username, sender));
          if (theirOther) fail(409, 'This person already has another Partner bond.');
        }
        data.requests = data.requests.filter(r => !samePair([r.from, r.to], username, sender));
        const existing = data.bonds.find(b => samePair(b.pair, username, sender));
        const now = Date.now();
        if (existing) { existing.tier = req.tier; existing.since = now; existing.updatedBy = username; }
        else data.bonds.push({ pair: pairKey(username, sender), tier: req.tier, since: now, updatedBy: username });
        appliedTier = req.tier;
      } else {
        data.requests.splice(idx, 1);
      }
      await saveBonds(data);
    });
    onEvent?.({ type: 'bonds', members: [username, sender] });
    return { ok: true, accepted: accept === true, tier: appliedTier };
  }

  async function cancelBondRequest(username, { to }) {
    const other = normalizeUsername(to);
    if (!other) fail(400, 'Invalid target.');
    await serialize(async () => {
      const data = structuredClone(await loadBonds());
      const idx = data.requests.findIndex(r => r.from === username && r.to === other);
      if (idx < 0) fail(404, 'Pending connection request not found.');
      data.requests.splice(idx, 1);
      await saveBonds(data);
    });
    onEvent?.({ type: 'bonds', members: [username, other] });
    return { ok: true };
  }

  async function removeBond(username, { target }) {
    const other = normalizeUsername(target);
    if (!other) fail(400, 'Invalid target.');
    await serialize(async () => {
      const data = structuredClone(await loadBonds());
      const before = data.bonds.length;
      data.bonds = data.bonds.filter(b => !samePair(b.pair, username, other));
      data.requests = data.requests.filter(r => !samePair([r.from, r.to], username, other));
      if (data.bonds.length === before) fail(404, 'Connection bond not found.');
      await saveBonds(data);
    });
    onEvent?.({ type: 'bonds', members: [username, other] });
    return { ok: true };
  }

  // Invites (admin only)
  async function listInvites() {
    await ensureSeeded();
    return await loadInvites();
  }

  async function createInvite({ createdBy, maxUses = 1, expiresInDays = 14, note = '' }) {
    const code = 'HARU-' + randomBytes(2).toString('hex').toUpperCase() + '-' + randomBytes(2).toString('hex').toUpperCase();
    const now = Date.now();
    const invite = {
      code,
      createdBy,
      createdAt: now,
      maxUses: Math.max(1, Math.min(50, Math.floor(Number(maxUses) || 1))),
      uses: 0,
      usedBy: [],
      expiresAt: expiresInDays > 0 ? now + Math.min(365, Number(expiresInDays)) * 86400000 : 0,
      revoked: false,
      note: String(note || '').trim().slice(0, 80)
    };
    await serialize(async () => {
      const invites = structuredClone(await loadInvites());
      invites.unshift(invite);
      await saveInvites(invites.slice(0, 200));
    });
    return invite;
  }

  async function revokeInvite(code) {
    const clean = String(code || '').trim().toUpperCase();
    let found = false;
    await serialize(async () => {
      const invites = structuredClone(await loadInvites());
      const target = invites.find(i => i.code === clean);
      if (target) {
        target.revoked = true;
        found = true;
        await saveInvites(invites);
      }
    });
    if (!found) fail(404, 'Invite code not found.');
    return { revoked: true, code: clean };
  }

  // Conversations (DMs + Group Chats)
  async function getConversation(convId) {
    if (!validConvId(convId)) return null;
    const all = await loadConversations();
    return all.find(c => c.id === convId) || null;
  }

  async function listConversationsFor(username) {
    await ensureSeeded();
    const [all, users] = await Promise.all([loadConversations(), loadAccounts()]);
    const userMap = new Map(users.map(u => [u.username, publicUser(u)]));
    return all
      .filter(c => Array.isArray(c.members) && c.members.includes(username))
      .sort((a, b) => (b.lastMessageAt || b.createdAt || 0) - (a.lastMessageAt || a.createdAt || 0))
      .map(c => {
        if (c.type === 'preview') {
          const botName = c.name || 'Haru Preview';
          return {
            ...c,
            isPreview: true,
            title: botName,
            peer: PREVIEW_BOT,
            memberDetails: [
              userMap.get(username) || { username, displayName: username, role: 'admin', uid: '' },
              { username: PREVIEW_BOT, displayName: botName, role: 'preview', uid: '00000000' }
            ]
          };
        }
        const memberDetails = c.members.map(m => userMap.get(m) || { username: m, displayName: m, role: 'member', uid: '' });
        const other = c.type === 'dm' ? memberDetails.find(m => m.username !== username) || memberDetails[0] : null;
        return {
          ...c,
          title: c.type === 'dm' ? (other?.displayName || other?.username || 'Direct Message') : (c.name || 'Group Chat'),
          peer: c.type === 'dm' ? (other?.username || '') : '',
          memberDetails
        };
      });
  }

  async function createPreviewConversation(adminUsername, { partnerName } = {}) {
    await ensureSeeded();
    const cleanName = String(partnerName || '').trim().normalize('NFC').slice(0, 32) || 'Haru Preview';
    let conv;
    await serialize(async () => {
      const all = structuredClone(await loadConversations());
      const existing = all.find(c => c.type === 'preview' && c.createdBy === adminUsername);
      if (existing) fail(409, 'You already have a preview conversation (max 1). Open or delete it first.');
      const now = Date.now();
      conv = {
        id: 'prv_' + randomBytes(8).toString('hex'),
        type: 'preview',
        preview: true,
        name: cleanName,
        previewPersona: PREVIEW_BOT,
        members: [adminUsername, PREVIEW_BOT],
        createdBy: adminUsername,
        createdAt: now,
        lastMessageAt: now,
        lastMessagePreview: 'UI Preview · Simulate messages'
      };
      all.unshift(conv);
      await saveConversations(all);
    });
    onEvent?.({ type: 'conversation', convId: conv.id, members: [adminUsername] });
    return conv;
  }

  async function renamePreviewConversation(adminUsername, { convId, partnerName }) {
    const cleanName = String(partnerName || '').trim().normalize('NFC').slice(0, 32);
    if (!cleanName) fail(400, 'Enter a name for the preview user.');
    let conv;
    await serialize(async () => {
      const all = structuredClone(await loadConversations());
      const target = all.find(c => c.id === convId && c.type === 'preview' && c.createdBy === adminUsername);
      if (!target) fail(404, 'Preview conversation not found.');
      target.name = cleanName;
      conv = target;
      await saveConversations(all);
    });
    onEvent?.({ type: 'conversation', convId, members: [adminUsername] });
    return conv;
  }

  async function deletePreviewConversation(adminUsername, { convId }) {
    let removedId = '';
    await serialize(async () => {
      const all = structuredClone(await loadConversations());
      const idx = all.findIndex(c => c.type === 'preview' && c.createdBy === adminUsername && (!convId || c.id === convId));
      if (idx < 0) fail(404, 'Preview conversation not found.');
      removedId = all[idx].id;
      all.splice(idx, 1);
      await saveConversations(all);
    });
    onEvent?.({ type: 'conversation', convId: removedId, members: [adminUsername] });
    return { deleted: true, convId: removedId };
  }

  async function createOrGetDm(username, targetUsername) {
    const target = normalizeUsername(targetUsername);
    if (!target || target === username) fail(400, 'Choose another user to message.');
    const [users, friendsData] = await Promise.all([loadAccounts(), loadFriends()]);
    if (!users.some(u => u.username === target)) fail(404, 'User not found.');

    let conv;
    await serialize(async () => {
      const all = structuredClone(await loadConversations());
      const existing = all.find(c =>
        c.type === 'dm' &&
        c.members.length === 2 &&
        c.members.includes(username) &&
        c.members.includes(target)
      );
      if (existing) { conv = existing; return; }
      if (!hasPair(friendsData.pairs, username, target)) {
        fail(403, 'Add this person as a friend using their UID before messaging.');
      }
      const now = Date.now();
      conv = {
        id: 'dm_' + randomBytes(8).toString('hex'),
        type: 'dm',
        name: '',
        members: [username, target],
        createdBy: username,
        createdAt: now,
        lastMessageAt: now,
        lastMessagePreview: ''
      };
      all.unshift(conv);
      await saveConversations(all);
    });
    onEvent?.({ type: 'conversation', convId: conv.id, members: conv.members });
    return conv;
  }

  async function createGroup(creatorUsername, { name, members }) {
    const cleanName = String(name || '').trim().normalize('NFC').slice(0, 60);
    if (!cleanName) fail(400, 'Enter a group name.');
    const [users, friendsData] = await Promise.all([loadAccounts(), loadFriends()]);
    const validSet = new Set(users.map(u => u.username));
    const invited = [...new Set((Array.isArray(members) ? members.map(normalizeUsername) : []))]
      .filter(u => u && u !== creatorUsername && validSet.has(u));
    if (invited.some(u => !hasPair(friendsData.pairs, creatorUsername, u))) {
      fail(403, 'Add friends by UID first to include them in a group.');
    }
    const list = [creatorUsername, ...invited];
    if (list.length < 2) fail(400, 'Choose at least one friend.');
    if (list.length > 30) fail(400, 'Groups support up to 30 members.');

    let conv;
    await serialize(async () => {
      const all = structuredClone(await loadConversations());
      const now = Date.now();
      conv = {
        id: 'grp_' + randomBytes(8).toString('hex'),
        type: 'group',
        name: cleanName,
        members: list,
        createdBy: creatorUsername,
        createdAt: now,
        lastMessageAt: now,
        lastMessagePreview: 'Group created'
      };
      all.unshift(conv);
      await saveConversations(all);
    });
    onEvent?.({ type: 'conversation', convId: conv.id, members: conv.members });
    return conv;
  }

  async function updateGroup(convId, actorUsername, { name, addMembers, removeMember, leave }) {
    let conv, affected = [];
    await serialize(async () => {
      const all = structuredClone(await loadConversations());
      const target = all.find(c => c.id === convId);
      if (!target || target.type !== 'group' || !target.members.includes(actorUsername)) {
        fail(404, 'Group conversation not found.');
      }
      affected = [...target.members];
      if (leave === true) {
        target.members = target.members.filter(m => m !== actorUsername);
      } else {
        if (typeof name === 'string' && name.trim()) {
          target.name = name.trim().normalize('NFC').slice(0, 60);
        }
        if (Array.isArray(addMembers) && addMembers.length) {
          const users = await loadAccounts();
          const validSet = new Set(users.map(u => u.username));
          for (const raw of addMembers) {
            const u = normalizeUsername(raw);
            if (validSet.has(u) && !target.members.includes(u) && target.members.length < 30) {
              target.members.push(u);
              affected.push(u);
            }
          }
        }
        if (typeof removeMember === 'string' && removeMember) {
          const rem = normalizeUsername(removeMember);
          if (rem !== target.createdBy && target.members.includes(rem)) {
            target.members = target.members.filter(m => m !== rem);
          }
        }
      }
      if (target.members.length === 0) {
        all.splice(all.indexOf(target), 1);
      }
      conv = target;
      await saveConversations(all);
    });
    onEvent?.({ type: 'conversation', convId, members: [...new Set(affected)] });
    return conv;
  }

  async function setGroupAvatar(convId, actorUsername, revision) {
    let conv;
    await serialize(async () => {
      const all = structuredClone(await loadConversations());
      const target = all.find(c => c.id === convId);
      if (!target || target.type !== 'group' || !target.members.includes(actorUsername)) {
        fail(404, 'Group conversation not found.');
      }
      if (revision) target.avatarRev = revision;
      else delete target.avatarRev;
      conv = target;
      await saveConversations(all);
    });
    onEvent?.({ type: 'group-avatar', convId, revision: revision || null, members: conv.members });
    onEvent?.({ type: 'conversation', convId, members: conv.members });
    return conv;
  }

  async function touchConversation(convId, { preview, at }) {
    await serialize(async () => {
      const all = structuredClone(await loadConversations());
      const target = all.find(c => c.id === convId);
      if (!target) return;
      target.lastMessageAt = Math.max(target.lastMessageAt || 0, at || Date.now());
      if (typeof preview === 'string') target.lastMessagePreview = preview.slice(0, 100);
      await saveConversations(all);
    });
  }

  // Per-user conversation mute list (Admin accounts are strictly immune to muting)
  async function getMutedConversations(username) {
    await ensureSeeded();
    const users = await loadAccounts();
    const me = users.find(u => u.username === username);
    return Array.isArray(me?.mutedConvs) ? me.mutedConvs.filter(validConvId) : [];
  }

  async function isConversationMuted(username, convId) {
    if (!validConvId(convId)) return false;
    await ensureSeeded();
    const [users, allConvs] = await Promise.all([loadAccounts(), loadConversations()]);
    const me = users.find(u => u.username === username);
    if (!me || !Array.isArray(me.mutedConvs) || !me.mutedConvs.includes(convId)) return false;
    const conv = allConvs.find(c => c.id === convId);
    if (!conv || !conv.members.includes(username)) return false;
    // Dynamic admin immunity: DM with an admin account can never be muted.
    if (conv.type === 'dm') {
      const peerName = conv.members.find(m => m !== username);
      const peerUser = users.find(u => u.username === peerName);
      if (peerUser?.role === 'admin') return false;
    }
    return true;
  }

  async function setConversationMute(username, { convId, muted }) {
    if (!validConvId(convId)) fail(400, 'Invalid conversation.');
    const wantMuted = muted === true;
    await ensureSeeded();
    let nextMuted = [];
    await serialize(async () => {
      const [usersRaw, allConvs] = await Promise.all([loadAccounts(), loadConversations()]);
      const conv = allConvs.find(c => c.id === convId);
      if (!conv || !Array.isArray(conv.members) || !conv.members.includes(username)) {
        fail(404, 'Conversation not found.');
      }
      if (conv.type === 'preview') fail(400, 'Preview chats cannot be muted.');
      if (wantMuted && conv.type === 'dm') {
        const peerName = conv.members.find(m => m !== username);
        const peerUser = usersRaw.find(u => u.username === peerName);
        if (peerUser?.role === 'admin') {
          fail(403, 'Admin accounts cannot be muted.');
        }
      }
      const users = structuredClone(usersRaw);
      const target = users.find(u => u.username === username);
      if (!target) fail(404, 'Account not found.');
      const cur = new Set(Array.isArray(target.mutedConvs) ? target.mutedConvs.filter(validConvId) : []);
      if (wantMuted) cur.add(convId);
      else cur.delete(convId);
      target.mutedConvs = [...cur];
      nextMuted = target.mutedConvs;
      await saveAccounts(users);
    });
    onEvent?.({ type: 'mutes', convId, muted: wantMuted, members: [username] });
    return { ok: true, convId, muted: wantMuted, mutedConvs: nextMuted };
  }

  return {
    ensureSeeded,
    listUsers: async opts => { await ensureSeeded(); return (await loadAccounts()).map(u => publicUser(u, opts)); },
    getUser: async username => { await ensureSeeded(); return (await loadAccounts()).find(u => u.username === username) || null; },
    getSession,
    readSessionByKey,
    createSession,
    destroySession,
    login,
    register,
    updateAccount,
    moderateUser,
    setUserHdVoice,
    setUserHdScreen,
    listInvites,
    createInvite,
    revokeInvite,
    getFriendsState,
    sendFriendRequest,
    respondFriendRequest,
    cancelFriendRequest,
    removeFriend,
    getBondsState,
    getBondRelation,
    requestBond,
    respondBondRequest,
    cancelBondRequest,
    removeBond,
    getConversation,
    listConversationsFor,
    createPreviewConversation,
    renamePreviewConversation,
    deletePreviewConversation,
    createOrGetDm,
    createGroup,
    updateGroup,
    setGroupAvatar,
    touchConversation,
    getMutedConversations,
    isConversationMuted,
    setConversationMute
  };
}
