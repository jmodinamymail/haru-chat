import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fail } from './haru-store.mjs';

const derive = promisify(scrypt);
const ACCOUNTS_KEY = 'system/accounts.json';
const INVITES_KEY = 'system/invites.json';
const CONVS_KEY = 'system/conversations.json';
const SESSION_COOKIE = 'haru_session';
const SESSION_LIFE = 30 * 24 * 60 * 60 * 1000;

const digest = value => createHash('sha256').update(value).digest('hex');
const jsonBytes = value => Buffer.from(JSON.stringify(value));
const sessionKey = token => 'sessions/' + digest(token) + '.json';

export function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
}

export function validConvId(id) {
  return typeof id === 'string' && /^[a-z0-9_-]{8,40}$/.test(id);
}

export function publicUser(u) {
  if (!u) return null;
  return {
    username: u.username,
    displayName: u.displayName || u.username,
    role: u.role || 'member',
    bio: u.bio || '',
    createdAt: u.createdAt || 0
  };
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

  let accountsCache, invitesCache, convsCache;
  let seeded = false;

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
      const { salt, hash } = await hashPassword(adminPassword);
      users.push({
        username: adminUsername,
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
    return { user, key, token, record };
  }

  async function createSession(user, req) {
    const token = randomBytes(32).toString('hex');
    const key = sessionKey(token);
    const record = { user: user.username, created: Date.now(), expires: Date.now() + SESSION_LIFE };
    await store.save(key, jsonBytes(record));
    sessions.set(key, { record, until: Date.now() + 30000 });
    const secure = req?.headers?.['x-forwarded-proto'] === 'https';
    const cookie = [
      `${SESSION_COOKIE}=${token}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${Math.floor(SESSION_LIFE / 1000)}`,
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
    return user;
  }

  async function register({ inviteCode, username, displayName, password }) {
    await ensureSeeded();
    const code = String(inviteCode || '').trim().toUpperCase();
    const norm = normalizeUsername(username);
    const cleanDisplay = String(displayName || '').trim().normalize('NFC').slice(0, 32) || norm;
    const rawPass = String(password || '');

    if (!code) fail(400, 'An invite code is required to sign up.');
    if (norm.length < 2 || norm.length > 24) fail(400, 'Username must be 2–24 letters, numbers, dots, or underscores.');
    if (['both', 'everyone', 'all', 'system', 'haru'].includes(norm)) fail(400, 'That username is reserved.');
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
      createdUser = {
        username: norm,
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

  async function updateAccount(username, { displayName, bio }) {
    let updated;
    await serialize(async () => {
      const users = structuredClone(await loadAccounts());
      const target = users.find(u => u.username === username);
      if (!target) fail(404, 'Account not found.');
      if (typeof displayName === 'string' && displayName.trim()) {
        target.displayName = displayName.trim().normalize('NFC').slice(0, 32);
      }
      if (typeof bio === 'string') {
        target.bio = bio.trim().normalize('NFC').slice(0, 140);
      }
      updated = target;
      await saveAccounts(users);
    });
    onEvent?.({ type: 'directory' });
    return updated;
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
        const memberDetails = c.members.map(m => userMap.get(m) || { username: m, displayName: m, role: 'member' });
        const other = c.type === 'dm' ? memberDetails.find(m => m.username !== username) || memberDetails[0] : null;
        return {
          ...c,
          title: c.type === 'dm' ? (other?.displayName || other?.username || 'Direct Message') : (c.name || 'Group Chat'),
          peer: c.type === 'dm' ? (other?.username || '') : '',
          memberDetails
        };
      });
  }

  async function createOrGetDm(username, targetUsername) {
    const target = normalizeUsername(targetUsername);
    if (!target || target === username) fail(400, 'Choose another user to message.');
    const users = await loadAccounts();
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
    const users = await loadAccounts();
    const validSet = new Set(users.map(u => u.username));
    const list = [...new Set([creatorUsername, ...(Array.isArray(members) ? members.map(normalizeUsername) : [])])]
      .filter(u => validSet.has(u));
    if (list.length < 2) fail(400, 'Choose at least one other member.');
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

  return {
    ensureSeeded,
    listUsers: async () => { await ensureSeeded(); return (await loadAccounts()).map(publicUser); },
    getUser: async username => { await ensureSeeded(); return (await loadAccounts()).find(u => u.username === username) || null; },
    getSession,
    readSessionByKey,
    createSession,
    destroySession,
    login,
    register,
    updateAccount,
    listInvites,
    createInvite,
    revokeInvite,
    getConversation,
    listConversationsFor,
    createOrGetDm,
    createGroup,
    updateGroup,
    touchConversation
  };
}
