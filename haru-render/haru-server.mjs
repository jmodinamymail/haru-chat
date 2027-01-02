import { randomBytes } from 'node:crypto';
import { readHaruEnvironment } from './haru-config.mjs';
import { createStore, scopeStore, fail, HaruError } from './haru-store.mjs';
import { createHaruDirectory, publicUser, getAccountRestriction, getChatMute, formatChatMuteMessage, validConvId } from './haru-auth.mjs';
import { createChatRoom } from './chat-server.mjs';
import { pushClient, publicFirebase } from './chat-push.mjs';

const profileGifLimit = Math.floor(2.8 * 1024 * 1024);
const profilePayloadLimit = 4 * 1024 * 1024;
const validId = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
const jsonBytes = v => Buffer.from(JSON.stringify(v));

async function readBody(req, limit) {
  if (Number(req.headers['content-length']) > limit) fail(413, 'Request exceeds the size limit.');
  const chunks = [];
  let length = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > limit) { req.resume(); fail(413, 'Request exceeds the size limit.'); }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

async function readJson(req, limit = 32000) {
  try {
    const value = JSON.parse((await readBody(req, limit)).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error();
    return value;
  } catch (e) {
    if (e.status) throw e;
    fail(400, 'Invalid JSON body.');
  }
}

export function createHaruApp({ env = readHaruEnvironment(), request = fetch, transport, resolveIceServers } = {}) {
  const store = createStore(env, request);
  const push = transport || pushClient(env, request);
  const rooms = new Map();
  const globalWatchers = new Map(); // Map<username, Set<res>>
  const profileCache = new Map();
  const groupAvatarCache = new Map();
  const bannerCache = new Map();
  const deviceCache = new Map();

  function emitGlobal(usernames, event) {
    const line = 'data: ' + JSON.stringify({ ...event, now: Date.now() }) + '\n\n';
    const targets = usernames === '*' ? [...globalWatchers.keys()] : [...new Set(usernames)];
    for (const u of targets) {
      const set = globalWatchers.get(u);
      if (!set) continue;
      for (const res of set) {
        try { res.write(line); } catch {}
      }
    }
  }

  const directory = createHaruDirectory({
    store,
    env,
    onEvent: evt => {
      if (evt.members) emitGlobal(evt.members, evt);
      else emitGlobal('*', evt);
    }
  });

  // Global user profiles (JPEG or animated GIF, shared across all DMs & Groups)
  const profileKey = u => 'users/' + u + '/profile.json';
  const userProfiles = {
    load(u) {
      if (!profileCache.has(u)) {
        const pending = store.json(profileKey(u)).catch(err => {
          if (profileCache.get(u) === pending) profileCache.delete(u);
          throw err;
        });
        profileCache.set(u, pending);
      }
      return profileCache.get(u);
    },
    async serve(u, version, res) {
      const profile = await this.load(u);
      const encoded = profile?.data || profile?.jpeg;
      if (!encoded || (version && profile.revision !== version)) fail(404, 'Profile picture unavailable.');
      const photo = Buffer.from(encoded, 'base64');
      const contentType = profile.type === 'image/gif' ? 'image/gif' : 'image/jpeg';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': photo.length,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'"
      });
      res.end(photo);
    },
    async save(u, p) {
      if (p.remove === true) {
        await store.remove([profileKey(u)]);
        profileCache.set(u, Promise.resolve(null));
        for (const room of rooms.values()) room.notifyProfileChange();
        emitGlobal('*', { type: 'profile', username: u, revision: null });
        return { revision: null };
      }
      const wantsGif = p.type === 'image/gif' || typeof p.gif === 'string';
      if (wantsGif) {
        const rawGif = typeof p.gif === 'string' ? p.gif : p.data;
        if (typeof rawGif !== 'string' || !rawGif.length || rawGif.length > Math.ceil(profileGifLimit * 4 / 3) + 16 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(rawGif)) {
          fail(415, 'Choose a valid GIF up to 2.8 MB.');
        }
        const photo = Buffer.from(rawGif, 'base64');
        if (photo.length < 14 || photo.length > profileGifLimit || !['GIF89a', 'GIF87a'].includes(photo.toString('ascii', 0, 6))) {
          fail(415, 'This file is not a valid GIF profile photo.');
        }
        const revision = randomBytes(16).toString('hex');
        const profile = { revision, type: 'image/gif', data: photo.toString('base64') };
        await store.save(profileKey(u), jsonBytes(profile));
        profileCache.set(u, Promise.resolve(profile));
        for (const room of rooms.values()) room.notifyProfileChange();
        emitGlobal('*', { type: 'profile', username: u, revision });
        return { revision, type: 'image/gif' };
      }
      const rawJpeg = typeof p.jpeg === 'string' ? p.jpeg : (p.type === 'image/jpeg' ? p.data : null);
      if (typeof rawJpeg !== 'string' || rawJpeg.length > 192000 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(rawJpeg)) {
        fail(415, 'Choose a supported profile photo.');
      }
      const photo = Buffer.from(rawJpeg, 'base64');
      if (photo.length < 4 || photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff || photo.at(-2) !== 0xff || photo.at(-1) !== 0xd9) {
        fail(415, 'Choose a supported profile photo.');
      }
      const revision = randomBytes(16).toString('hex');
      const profile = { revision, jpeg: photo.toString('base64') };
      await store.save(profileKey(u), jsonBytes(profile));
      profileCache.set(u, Promise.resolve(profile));
      for (const room of rooms.values()) room.notifyProfileChange();
      emitGlobal('*', { type: 'profile', username: u, revision });
      return { revision, type: 'image/jpeg' };
    }
  };

  // Global user profile cover banners (JPEG, shown on profile cards & studio)
  const groupAvatarKey = cid => 'rooms/' + cid + '/avatar.json';
  const groupAvatars = {
    load(cid) {
      if (!groupAvatarCache.has(cid)) {
        const pending = store.json(groupAvatarKey(cid)).catch(err => {
          if (groupAvatarCache.get(cid) === pending) groupAvatarCache.delete(cid);
          throw err;
        });
        groupAvatarCache.set(cid, pending);
      }
      return groupAvatarCache.get(cid);
    },
    async serve(cid, version, res) {
      const pic = await this.load(cid);
      const encoded = pic?.data || pic?.jpeg;
      if (!encoded || (version && pic.revision !== version)) fail(404, 'Group photo unavailable.');
      const photo = Buffer.from(encoded, 'base64');
      const contentType = pic.type === 'image/gif' ? 'image/gif' : 'image/jpeg';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': photo.length,
        'Cache-Control': version ? 'private, max-age=31536000, immutable' : 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'"
      });
      res.end(photo);
    },
    async save(cid, actor, p) {
      if (p.remove === true) {
        await store.remove([groupAvatarKey(cid)]);
        groupAvatarCache.set(cid, Promise.resolve(null));
        await directory.setGroupAvatar(cid, actor, null);
        rooms.get(cid)?.notifyProfileChange?.();
        return { revision: null };
      }
      const wantsGif = p.type === 'image/gif' || typeof p.gif === 'string';
      if (wantsGif) {
        const rawGif = typeof p.gif === 'string' ? p.gif : p.data;
        if (typeof rawGif !== 'string' || !rawGif.length || rawGif.length > Math.ceil(profileGifLimit * 4 / 3) + 16 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(rawGif)) {
          fail(415, 'Choose a valid GIF up to 2.8 MB.');
        }
        const photo = Buffer.from(rawGif, 'base64');
        if (photo.length < 14 || photo.length > profileGifLimit || !['GIF89a', 'GIF87a'].includes(photo.toString('ascii', 0, 6))) {
          fail(415, 'This file is not a valid GIF group photo.');
        }
        const revision = randomBytes(16).toString('hex');
        const record = { revision, type: 'image/gif', data: photo.toString('base64') };
        await store.save(groupAvatarKey(cid), jsonBytes(record));
        groupAvatarCache.set(cid, Promise.resolve(record));
        await directory.setGroupAvatar(cid, actor, revision);
        rooms.get(cid)?.notifyProfileChange?.();
        return { revision, type: 'image/gif' };
      }
      const rawJpeg = typeof p.jpeg === 'string' ? p.jpeg : (p.type === 'image/jpeg' ? p.data : null);
      if (typeof rawJpeg !== 'string' || rawJpeg.length > 260000 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(rawJpeg)) {
        fail(415, 'Choose a supported group photo.');
      }
      const photo = Buffer.from(rawJpeg, 'base64');
      if (photo.length < 4 || photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff || photo.at(-2) !== 0xff || photo.at(-1) !== 0xd9) {
        fail(415, 'Choose a supported group photo.');
      }
      const revision = randomBytes(16).toString('hex');
      const record = { revision, jpeg: photo.toString('base64') };
      await store.save(groupAvatarKey(cid), jsonBytes(record));
      groupAvatarCache.set(cid, Promise.resolve(record));
      await directory.setGroupAvatar(cid, actor, revision);
      rooms.get(cid)?.notifyProfileChange?.();
      return { revision, type: 'image/jpeg' };
    }
  };

  const bannerKey = u => 'users/' + u + '/banner.json';
  const userBanners = {
    load(u) {
      if (!bannerCache.has(u)) {
        const pending = store.json(bannerKey(u)).catch(err => {
          if (bannerCache.get(u) === pending) bannerCache.delete(u);
          throw err;
        });
        bannerCache.set(u, pending);
      }
      return bannerCache.get(u);
    },
    async serve(u, version, res) {
      const banner = await this.load(u);
      const encoded = banner?.jpeg;
      if (!encoded || (version && banner.revision !== version)) fail(404, 'Profile cover unavailable.');
      const photo = Buffer.from(encoded, 'base64');
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': photo.length,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'"
      });
      res.end(photo);
    },
    async save(u, p) {
      if (p.remove === true) {
        await store.remove([bannerKey(u)]);
        bannerCache.set(u, Promise.resolve(null));
        emitGlobal('*', { type: 'banner', username: u, revision: null });
        return { revision: null };
      }
      const rawJpeg = typeof p.jpeg === 'string' ? p.jpeg : null;
      if (!rawJpeg || rawJpeg.length > 680000 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(rawJpeg)) {
        fail(415, 'Choose a supported cover image.');
      }
      const photo = Buffer.from(rawJpeg, 'base64');
      if (photo.length < 4 || photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff || photo.at(-2) !== 0xff || photo.at(-1) !== 0xd9) {
        fail(415, 'Choose a supported cover image.');
      }
      const revision = randomBytes(16).toString('hex');
      const record = { revision, jpeg: photo.toString('base64') };
      await store.save(bannerKey(u), jsonBytes(record));
      bannerCache.set(u, Promise.resolve(record));
      emitGlobal('*', { type: 'banner', username: u, revision });
      return { revision };
    }
  };

  // Global user FCM devices (shared across all DMs & Groups)
  const deviceKey = u => 'users/' + u + '/device.json';
  const userDevices = {
    async read(u) {
      const now = Date.now();
      let cached = deviceCache.get(u);
      if (!cached || cached.until <= now) {
        cached = { until: now + 30000, record: store.json(deviceKey(u)) };
        deviceCache.set(u, cached);
      }
      try {
        const d = await cached.record;
        if (!d?.token) return null;
        const session = await directory.readSessionByKey(d.session);
        if (deviceCache.get(u) !== cached) return this.read(u);
        return session?.user === u && session.expires > Date.now() ? d : null;
      } catch (err) {
        if (deviceCache.get(u) === cached) deviceCache.delete(u);
        throw err;
      }
    },
    async removeUnregistered(u, token) {
      const current = await store.json(deviceKey(u));
      if (current?.token === token && token) {
        await store.remove([deviceKey(u)]);
        deviceCache.delete(u);
      }
    },
    async register(u, key, p) {
      if (typeof p.token !== 'string' || p.token.length < 20 || p.token.length > 4096 || !validId(p.install)) {
        fail(400, 'Invalid device registration.');
      }
      const existing = await store.json(deviceKey(u));
      const safe = {};
      for (const k of ['notifications', 'priority', 'calls', 'dnd', 'fullScreen', 'backgroundRestricted', 'preview', 'chatBypass']) {
        safe[k] = p.readiness?.[k] === true;
      }
      const binding = existing?.install === p.install && existing?.session === key ? existing.binding : randomBytes(16).toString('hex');
      const device = { user: u, token: p.token, install: p.install, binding, session: key, readiness: safe, updated: Date.now() };
      await store.save(deviceKey(u), jsonBytes(device));
      deviceCache.set(u, { until: Date.now() + 30000, record: Promise.resolve(device) });
      return { binding, user: u };
    }
  };

  async function getUsersMap() {
    const list = await directory.listUsers();
    return new Map(list.map(u => [u.username, u]));
  }

  function getRoom(convId) {
    let room = rooms.get(convId);
    if (!room) {
      room = createChatRoom({
        convId,
        store: scopeStore(store, 'rooms/' + convId),
        env,
        body: readBody,
        fail,
        transport: push,
        resolveIceServers,
        getConversation: () => directory.getConversation(convId),
        getUsersMap,
        userProfiles,
        userDevices,
        isConversationMuted: (username, cid) => directory.isConversationMuted(username, cid),
        checkChatMute: async username => {
          const acct = await directory.getUser(username);
          const mute = getChatMute(acct);
          if (mute) fail(403, formatChatMuteMessage(mute));
        },
        onRead: username => {
          emitGlobal([username], { type: 'read', convId });
        },
        onRing: info => {
          if (!info?.targets?.length) return;
          emitGlobal(info.targets, {
            type: info.ringing ? 'incoming-call' : 'incoming-call-end',
            convId: info.convId,
            call: {
              id: info.callId,
              from: info.from,
              to: info.to,
              name: info.name || info.from,
              avatar: info.avatar || '',
              until: info.until,
              serverNow: Date.now()
            }
          });
        },
        onActivity: async activity => {
          if (!activity?.touchOnly) await directory.touchConversation(convId, activity).catch(() => {});
          const conv = await directory.getConversation(convId).catch(() => null);
          if (conv?.members) {
            emitGlobal(conv.members, activity?.touchOnly
              ? { type: 'voice', convId }
              : { type: 'activity', convId, preview: activity.preview, at: activity.at, from: activity.from });
          }
        }
      });
      rooms.set(convId, room);
    }
    return room;
  }

  async function enrichedConversations(username) {
    const [list, bondsState, mutedList, allUsers] = await Promise.all([
      directory.listConversationsFor(username),
      directory.getBondsState(username).catch(() => ({ bonds: [], incoming: [], outgoing: [] })),
      directory.getMutedConversations(username).catch(() => []),
      directory.listUsers().catch(() => [])
    ]);
    const bondMap = new Map((bondsState.bonds || []).map(b => [b.username, b.tier]));
    const mutedSet = new Set(mutedList || []);
    const userByName = new Map(allUsers.map(u => [u.username, u]));
    const profilesObj = {};
    const allMembers = [...new Set(list.flatMap(c => c.members))];
    await Promise.all(allMembers.map(async m => {
      profilesObj[m] = (await userProfiles.load(m).catch(() => null))?.revision || null;
    }));
    const enriched = await Promise.all(list.map(async c => {
      const room = getRoom(c.id);
      const [unreadInfo, online] = await Promise.all([
        room.getUnreadSummaryFor(username).catch(() => ({ unread: 0, hasMentionUnread: false })),
        c.type === 'preview' ? true : room.getOnlineFor(username).catch(() => false)
      ]);
      const ringing = room.getRingingFor(username);
      const voice = room.getVoiceSummary();
      const bondTier = c.type === 'dm' && c.peer ? (bondMap.get(c.peer) || '') : '';
      const peerIsAdmin = c.type === 'dm' && c.peer ? (userByName.get(c.peer)?.role === 'admin') : false;
      const canMute = c.type === 'group' || (c.type === 'dm' && !peerIsAdmin);
      const muted = canMute && mutedSet.has(c.id);
      return {
        ...c,
        unread: unreadInfo.unread || 0,
        hasMentionUnread: Boolean(unreadInfo.hasMentionUnread),
        online,
        ringing,
        voice,
        bondTier,
        peerIsAdmin,
        canMute,
        muted
      };
    }));
    return { conversations: enriched, profiles: profilesObj };
  }

  function checkOrigin(req) {
    const origin = req.headers.origin;
    if (!origin) return;
    try {
      if (new URL(origin).host !== req.headers.host) fail(403, 'Cross-origin request rejected.');
    } catch { fail(403, 'Invalid origin.'); }
  }

  async function handleRequest(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const route = url.pathname;
    if (!route.startsWith('/api/haru/')) return false;

    const json = (status, data, extraHeaders = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders });
      res.end(JSON.stringify(data));
    };

    try {
      await store.ready();
      await directory.ensureSeeded();
      if (req.method !== 'GET' && req.method !== 'HEAD') checkOrigin(req);

      const sub = route.slice('/api/haru/'.length);

      // Auth routes (unauthenticated)
      if (req.method === 'POST' && sub === 'auth/login') {
        const data = await readJson(req, 8000);
        const user = await directory.login(data);
        const remember = data.remember !== false;
        const session = await directory.createSession(user, req, { remember });
        const [{ conversations, profiles }, users, friendsState, bondsState] = await Promise.all([
          enrichedConversations(user.username),
          directory.listUsers(),
          directory.getFriendsState(user.username),
          directory.getBondsState(user.username)
        ]);
        const myBanner = await userBanners.load(user.username).catch(() => null);
        const banners = { [user.username]: myBanner?.revision || null };
        json(200, { signedIn: true, remember, user: publicUser(user), users, conversations, profiles, banners, friendsState, bondsState }, { 'Set-Cookie': session.cookie });
        return true;
      }
      if (req.method === 'POST' && sub === 'auth/register') {
        const data = await readJson(req, 8000);
        const user = await directory.register(data);
        const remember = data.remember !== false;
        const session = await directory.createSession(user, req, { remember });
        const [{ conversations, profiles }, users, friendsState, bondsState] = await Promise.all([
          enrichedConversations(user.username),
          directory.listUsers(),
          directory.getFriendsState(user.username),
          directory.getBondsState(user.username)
        ]);
        json(201, { signedIn: true, remember, user: publicUser(user), users, conversations, profiles, banners: {}, friendsState, bondsState }, { 'Set-Cookie': session.cookie });
        return true;
      }
      if (req.method === 'POST' && sub === 'auth/logout') {
        const clearCookie = await directory.destroySession(req);
        json(200, { ok: true }, { 'Set-Cookie': clearCookie });
        return true;
      }

      // Session check
      const session = await directory.getSession(req);
      if (req.method === 'GET' && sub === 'session') {
        if (!session) { json(200, { signedIn: false }); return true; }
        const [{ conversations, profiles }, users, friendsState, bondsState] = await Promise.all([
          enrichedConversations(session.user.username),
          directory.listUsers(),
          directory.getFriendsState(session.user.username),
          directory.getBondsState(session.user.username)
        ]);
        const myProfile = await userProfiles.load(session.user.username).catch(() => null);
        const myBanner = await userBanners.load(session.user.username).catch(() => null);
        profiles[session.user.username] = myProfile?.revision || null;
        const banners = { [session.user.username]: myBanner?.revision || null };
        for (const f of friendsState.friends) {
          if (profiles[f.username] === undefined) {
            profiles[f.username] = (await userProfiles.load(f.username).catch(() => null))?.revision || null;
          }
        }
        json(200, { signedIn: true, remember: session.record?.remember !== false, user: publicUser(session.user), users, conversations, profiles, banners, friendsState, bondsState });
        return true;
      }

      if (!session) fail(401, 'Sign in to Haru.');
      const u = session.user.username;
      const recheckSession = async () => {
        const [fresh, acct] = await Promise.all([
          directory.readSessionByKey(session.key),
          directory.getUser(u)
        ]);
        if (!fresh || fresh.user !== u || !acct || getAccountRestriction(acct)) fail(401, 'Session expired.');
      };

      // Authenticated global routes
      if (req.method === 'GET' && sub === 'config') {
        json(200, publicFirebase(env));
        return true;
      }
      if (req.method === 'GET' && sub === 'users') {
        const users = await directory.listUsers();
        const profiles = {};
        await Promise.all(users.map(async user => {
          profiles[user.username] = (await userProfiles.load(user.username).catch(() => null))?.revision || null;
        }));
        json(200, { users, profiles });
        return true;
      }
      if (req.method === 'GET' && sub.startsWith('users/')) {
        const target = decodeURIComponent(sub.slice('users/'.length)).trim().toLowerCase();
        if (!target) fail(400, 'Invalid user.');
        if (target === 'preview_bot') {
          const convs = await directory.listConversationsFor(u);
          const prev = convs.find(c => c.type === 'preview' || c.isPreview);
          json(200, {
            user: {
              username: 'preview_bot',
              displayName: prev?.title || 'Haru Preview',
              uid: '00000000',
              bio: 'Simulated preview contact for testing chat layouts, bubbles, and themes.',
              role: 'preview',
              createdAt: prev?.createdAt || Date.now(),
              profileRev: null
            },
            relationship: 'preview',
            dmConvId: prev?.id || '',
            online: true,
            sharedGroups: []
          });
          return true;
        }
        const allUsers = await directory.listUsers({ includeModeration: session.user.role === 'admin' });
        const found = allUsers.find(x => x.username === target);
        if (!found) fail(404, 'User not found.');
        const [prof, banner, friendsState, targetFriendsState, targetBondsState, myConvs, bondRel] = await Promise.all([
          userProfiles.load(target).catch(() => null),
          userBanners.load(target).catch(() => null),
          directory.getFriendsState(u),
          directory.getFriendsState(target),
          directory.getBondsState(target),
          directory.listConversationsFor(u),
          directory.getBondRelation(u, target)
        ]);
        const isSelf = target === u;
        const isFriend = friendsState.friends.some(f => f.username === target);
        const incoming = friendsState.incoming.some(r => r.from === target);
        const outgoing = friendsState.outgoing.some(r => r.to === target);
        const relationship = isSelf ? 'self' : isFriend ? 'friend' : incoming ? 'incoming' : outgoing ? 'outgoing' : 'none';
        const dm = myConvs.find(c => c.type === 'dm' && c.members.includes(target));
        const sharedGroups = myConvs
          .filter(c => c.type === 'group' && c.members.includes(target))
          .map(c => ({ id: c.id, name: c.name || c.title || 'Group Chat', members: (c.members || []).length, avatarRev: c.avatarRev || null }));
        const tierOrder = { partner: 0, best_friends: 1, close_friends: 2 };
        const rawTargetBonds = [...(targetBondsState?.bonds || [])].sort((a, b) => {
          const d = (tierOrder[a.tier] ?? 9) - (tierOrder[b.tier] ?? 9);
          if (d !== 0) return d;
          const na = a.user?.displayName || a.displayName || a.username;
          const nb = b.user?.displayName || b.displayName || b.username;
          return na.localeCompare(nb);
        });
        const myFriendSet = new Set((friendsState.friends || []).map(f => f.username));
        const rawMutualFriends = isSelf
          ? []
          : (targetFriendsState?.friends || []).filter(f => f.username !== u && f.username !== target && myFriendSet.has(f.username));
        const extraNames = [...new Set([
          ...rawTargetBonds.map(b => b.username),
          ...rawMutualFriends.map(f => f.username)
        ])];
        const extraRevs = {};
        await Promise.all(extraNames.map(async name => {
          extraRevs[name] = (await userProfiles.load(name).catch(() => null))?.revision || null;
        }));
        const targetBonds = rawTargetBonds.map(b => ({
          username: b.username,
          displayName: b.user?.displayName || b.displayName || b.username,
          tier: b.tier,
          since: b.since || 0,
          profileRev: extraRevs[b.username] || null
        }));
        const mutualFriends = rawMutualFriends.map(f => ({
          username: f.username,
          displayName: f.displayName || f.username,
          profileRev: extraRevs[f.username] || null
        }));
        let online = isSelf;
        if (!isSelf) {
          const checkConvs = [dm, ...myConvs.filter(c => c.type === 'group' && c.members.includes(target))].filter(Boolean);
          for (const c of checkConvs) {
            if (await getRoom(c.id).getOnlineFor(u).catch(() => false)) {
              online = true;
              break;
            }
          }
        }
        json(200, {
          user: { ...found, profileRev: prof?.revision || null, bannerRev: banner?.revision || null },
          relationship,
          bond: bondRel.bond,
          bondRequest: bondRel.bondRequest,
          targetBonds,
          mutualFriends,
          mutualFriendsCount: mutualFriends.length,
          friendsCount: (targetFriendsState?.friends || []).length,
          dmConvId: dm?.id || '',
          online,
          sharedGroups
        });
        return true;
      }
      if (req.method === 'POST' && sub === 'account') {
        const data = await readJson(req, 8000);
        const updated = await directory.updateAccount(u, data);
        json(200, { user: publicUser(updated) });
        return true;
      }
      if (req.method === 'GET' && sub.startsWith('profile/')) {
        const target = decodeURIComponent(sub.slice('profile/'.length));
        await userProfiles.serve(target, url.searchParams.get('v'), res);
        return true;
      }
      if (req.method === 'POST' && sub === 'profile') {
        const data = await readJson(req, profilePayloadLimit);
        json(200, await userProfiles.save(u, data));
        return true;
      }
      if (req.method === 'GET' && sub.startsWith('banner/')) {
        const target = decodeURIComponent(sub.slice('banner/'.length));
        await userBanners.serve(target, url.searchParams.get('v'), res);
        return true;
      }
      if (req.method === 'POST' && sub === 'banner') {
        const data = await readJson(req, 900000);
        json(200, await userBanners.save(u, data));
        return true;
      }
      if (req.method === 'POST' && sub === 'device') {
        const data = await readJson(req, 16000);
        json(200, await userDevices.register(u, session.key, data));
        return true;
      }

      // Admin user moderation (ban / temporarily disable / restore), DM 256 kbps voice & 1440p screen share grants
      if (sub === 'admin/users' || sub === 'admin/users/moderate' || sub === 'admin/users/voice-bitrate' || sub === 'admin/users/screen-quality') {
        if (session.user.role !== 'admin') fail(403, 'Only workspace admins can manage accounts.');
        if (req.method === 'GET' && sub === 'admin/users') {
          const users = await directory.listUsers({ includeModeration: true });
          const profiles = {};
          const banners = {};
          await Promise.all(users.map(async usr => {
            const [p, b] = await Promise.all([
              userProfiles.load(usr.username).catch(() => null),
              userBanners.load(usr.username).catch(() => null)
            ]);
            profiles[usr.username] = p?.revision || null;
            banners[usr.username] = b?.revision || null;
          }));
          json(200, { users, profiles, banners });
          return true;
        }
        if (req.method === 'POST' && sub === 'admin/users/moderate') {
          const data = await readJson(req, 8000);
          const updated = await directory.moderateUser(u, data);
          json(200, { user: updated });
          return true;
        }
        if (req.method === 'POST' && sub === 'admin/users/voice-bitrate') {
          const data = await readJson(req, 4000);
          const updated = await directory.setUserHdVoice(u, {
            target: data.target,
            ...(data.bitrate !== undefined ? { bitrate: data.bitrate } : {}),
            enabled: data.enabled === true
          });
          json(200, { user: updated });
          return true;
        }
        if (req.method === 'POST' && sub === 'admin/users/screen-quality') {
          const data = await readJson(req, 4000);
          const updated = await directory.setUserHdScreen(u, {
            target: data.target,
            enabled: data.enabled === true
          });
          json(200, { user: updated });
          return true;
        }
      }

      // Invite code management (admin only)
      if (sub === 'invites' || sub === 'invites/revoke') {
        if (session.user.role !== 'admin') fail(403, 'Only workspace admins can manage invite codes.');
        if (req.method === 'GET' && sub === 'invites') {
          json(200, { invites: await directory.listInvites() });
          return true;
        }
        if (req.method === 'POST' && sub === 'invites') {
          const data = await readJson(req, 8000);
          const invite = await directory.createInvite({
            createdBy: u,
            maxUses: data.maxUses,
            expiresInDays: data.expiresInDays,
            note: data.note
          });
          json(201, { invite });
          return true;
        }
        if (req.method === 'POST' && sub === 'invites/revoke') {
          const data = await readJson(req, 4000);
          json(200, await directory.revokeInvite(data.code));
          return true;
        }
      }

      // Friends & UID routes
      if (req.method === 'GET' && sub === 'friends') {
        const [friendsState, bondsState] = await Promise.all([
          directory.getFriendsState(u),
          directory.getBondsState(u)
        ]);
        const profiles = {};
        const names = [
          ...friendsState.friends.map(x => x.username),
          ...friendsState.incoming.map(x => x.from),
          ...friendsState.outgoing.map(x => x.to),
          ...bondsState.bonds.map(x => x.username),
          ...bondsState.incoming.map(x => x.from),
          ...bondsState.outgoing.map(x => x.to)
        ];
        await Promise.all([...new Set(names)].map(async m => {
          profiles[m] = (await userProfiles.load(m).catch(() => null))?.revision || null;
        }));
        json(200, { ...friendsState, bondsState, profiles });
        return true;
      }
      if (req.method === 'POST' && sub === 'friends/request') {
        const data = await readJson(req, 4000);
        json(200, await directory.sendFriendRequest(u, data));
        return true;
      }
      if (req.method === 'POST' && sub === 'friends/respond') {
        const data = await readJson(req, 4000);
        json(200, await directory.respondFriendRequest(u, data));
        return true;
      }
      if (req.method === 'POST' && sub === 'friends/cancel') {
        const data = await readJson(req, 4000);
        json(200, await directory.cancelFriendRequest(u, data));
        return true;
      }
      if (req.method === 'POST' && sub === 'friends/remove') {
        const data = await readJson(req, 4000);
        json(200, await directory.removeFriend(u, data));
        return true;
      }

      // Mutual Connection Bonds (Partner, Best Friends, Close Friends)
      if (req.method === 'GET' && sub === 'bonds') {
        json(200, await directory.getBondsState(u));
        return true;
      }
      if (req.method === 'POST' && sub === 'bonds/request') {
        const data = await readJson(req, 4000);
        json(200, await directory.requestBond(u, data));
        return true;
      }
      if (req.method === 'POST' && sub === 'bonds/respond') {
        const data = await readJson(req, 4000);
        json(200, await directory.respondBondRequest(u, data));
        return true;
      }
      if (req.method === 'POST' && sub === 'bonds/cancel') {
        const data = await readJson(req, 4000);
        json(200, await directory.cancelBondRequest(u, data));
        return true;
      }
      if (req.method === 'POST' && sub === 'bonds/remove') {
        const data = await readJson(req, 4000);
        json(200, await directory.removeBond(u, data));
        return true;
      }

      // Conversations directory
      if (req.method === 'GET' && sub === 'conversations') {
        json(200, await enrichedConversations(u));
        return true;
      }
      if (req.method === 'POST' && sub === 'conversations/preview') {
        if (session.user.role !== 'admin') fail(403, 'Only workspace admins can create a UI preview chat.');
        const data = await readJson(req, 4000);
        const conv = await directory.createPreviewConversation(u, data);
        json(201, { conversation: conv });
        return true;
      }
      if (req.method === 'POST' && sub === 'conversations/preview/rename') {
        if (session.user.role !== 'admin') fail(403, 'Only workspace admins can edit a preview chat.');
        const data = await readJson(req, 4000);
        const conv = await directory.renamePreviewConversation(u, data);
        json(200, { conversation: conv });
        return true;
      }
      if (req.method === 'POST' && sub === 'conversations/preview/delete') {
        if (session.user.role !== 'admin') fail(403, 'Only workspace admins can delete a preview chat.');
        const data = await readJson(req, 4000);
        const resDel = await directory.deletePreviewConversation(u, data);
        if (resDel.convId) rooms.delete(resDel.convId);
        json(200, resDel);
        return true;
      }
      if (req.method === 'POST' && sub === 'conversations/dm') {
        const data = await readJson(req, 4000);
        const conv = await directory.createOrGetDm(u, data.target);
        json(200, { conversation: conv });
        return true;
      }
      if (req.method === 'POST' && sub === 'conversations/group') {
        const data = await readJson(req, 8000);
        const conv = await directory.createGroup(u, data);
        json(201, { conversation: conv });
        return true;
      }
      if (req.method === 'POST' && sub === 'conversations/update') {
        const data = await readJson(req, 8000);
        const conv = await directory.updateGroup(data.convId, u, data);
        json(200, { conversation: conv });
        return true;
      }
      if (req.method === 'GET' && sub.startsWith('group-avatar/')) {
        const cid = decodeURIComponent(sub.slice('group-avatar/'.length));
        if (!validConvId(cid)) fail(400, 'Invalid conversation.');
        const conv = await directory.getConversation(cid);
        if (!conv || conv.type !== 'group' || !conv.members.includes(u)) fail(404, 'Group photo unavailable.');
        await groupAvatars.serve(cid, url.searchParams.get('v'), res);
        return true;
      }
      if (req.method === 'POST' && sub === 'conversations/group-avatar') {
        const data = await readJson(req, profilePayloadLimit);
        const cid = String(data.convId || '').trim();
        if (!validConvId(cid)) fail(400, 'Invalid conversation.');
        const conv = await directory.getConversation(cid);
        if (!conv || conv.type !== 'group' || !conv.members.includes(u)) fail(404, 'Group conversation not found.');
        json(200, await groupAvatars.save(cid, u, data));
        return true;
      }
      if (req.method === 'POST' && sub === 'conversations/mute') {
        const data = await readJson(req, 4000);
        json(200, await directory.setConversationMute(u, data));
        return true;
      }

      // Global SSE for sidebar live updates & cross-room incoming call alerts
      if (req.method === 'GET' && sub === 'events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'private, no-store, no-transform',
          'X-Accel-Buffering': 'no'
        });
        res.flushHeaders();
        let set = globalWatchers.get(u);
        if (!set) { set = new Set(); globalWatchers.set(u, set); }
        set.add(res);
        res.write(': connected\n\n');
        // Immediately notify newly connected stream if any room currently has an active incoming call for this user
        void (async () => {
          const list = await directory.listConversationsFor(u).catch(() => []);
          const allUsers = list.length ? await getUsersMap().catch(() => new Map()) : new Map();
          for (const c of list) {
            if (res.destroyed) break;
            const ring = getRoom(c.id).getRingingFor(u);
            if (!ring || ring.until <= Date.now()) continue;
            const prof = await userProfiles.load(ring.from).catch(() => null);
            const callerName = allUsers.get(ring.from)?.displayName || ring.from;
            const evt = {
              type: 'incoming-call',
              convId: c.id,
              call: {
                id: ring.id,
                from: ring.from,
                to: u,
                name: callerName,
                avatar: prof?.revision || '',
                until: ring.until,
                serverNow: Date.now()
              }
            };
            try { res.write('data: ' + JSON.stringify(evt) + '\n\n'); } catch {}
            break;
          }
        })();
        const heartbeat = setInterval(() => {
          if (res.destroyed) { clearInterval(heartbeat); return; }
          try { res.write('data: {"type":"ping"}\n\n'); } catch {}
        }, 20000);
        heartbeat.unref();
        req.on('close', () => {
          clearInterval(heartbeat);
          set.delete(res);
          if (set.size === 0) globalWatchers.delete(u);
        });
        return true;
      }

      // Per-conversation room routes: /api/haru/c/:convId/<chat-path>
      const roomMatch = /^c\/([a-z0-9_-]{8,40})\/(.+)$/.exec(sub);
      if (roomMatch) {
        const [, convId, chatPath] = roomMatch;
        if (!validConvId(convId)) fail(400, 'Invalid conversation.');
        const conv = await directory.getConversation(convId);
        if (!conv || !conv.members.includes(u)) fail(404, 'Conversation not found.');
        await getRoom(convId)({ req, res, path: chatPath, user: u, key: session.key, json, recheckSession });
        return true;
      }

      fail(404, 'Endpoint not found.');
    } catch (error) {
      if (res.headersSent) { if (!res.destroyed) res.end(); return true; }
      const status = error instanceof HaruError || error?.status ? (error.status || 500) : 500;
      const message = status < 500 ? error.message : (error?.message || 'Internal server error.');
      json(status, { error: message, ...(error?.code ? { code: error.code } : {}) });
      return true;
    }
  }

  return {
    handleRequest,
    directory,
    store,
    getRoom
  };
}
