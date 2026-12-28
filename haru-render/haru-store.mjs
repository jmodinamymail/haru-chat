import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { storageOrigin } from './haru-config.mjs';

const projectDir = path.dirname(fileURLToPath(import.meta.url));
const prefix = 'haru-v1';
const notReady = 'Haru needs a private storage connection before it can save data.';
const offline = 'Haru storage is unavailable. Please try again.';

export class HaruError extends Error {
  constructor(status, message, code = 'unavailable') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const fail = (status, message, code) => { throw new HaruError(status, message, code); };
const notFound = () => fail(404, 'Not found.');

const isWithin = (root, destination) => {
  const rel = path.relative(root, destination);
  return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
};

function assertSafeKey(key) {
  const clean = String(key || '').replace(/^\/+/, '').replace(/\\/g, '/');
  if (!clean || clean.includes('..') || clean.startsWith('/')) fail(400, 'Invalid storage key.');
  return clean;
}

export function createDiskStore(directory, render = false) {
  const root = path.resolve(directory);
  let prepared;

  async function prepare() {
    if (!path.isAbsolute(directory) || isWithin(projectDir, root)) fail(503, notReady);
    let mountPoints;
    const requireMount = target => {
      if (mountPoints && !mountPoints.some(mount => isWithin(mount, target))) {
        fail(503, 'Connect a Render persistent disk or Supabase Storage for Haru.');
      }
    };
    if (render) {
      const mounts = await fs.readFile('/proc/self/mountinfo', 'utf8');
      mountPoints = mounts.split('\n').flatMap(line => {
        const [details, rest] = line.split(' - ');
        if (!rest) return [];
        const mount = details.split(' ')[4]?.replace(/\\040/g, ' ');
        const kind = rest.split(' ')[0];
        return mount && mount !== '/' && !['tmpfs', 'ramfs', 'overlay', 'proc', 'sysfs', 'devpts'].includes(kind) ? [mount] : [];
      });
      requireMount(root);
    }
    await fs.mkdir(root, { recursive: true, mode: 0o700 });
    const actualRoot = await fs.realpath(root);
    if (isWithin(projectDir, actualRoot)) fail(503, notReady);
    requireMount(actualRoot);
    for (const sub of ['system', 'sessions', 'users', 'rooms']) {
      const folder = path.join(root, prefix, sub);
      await fs.mkdir(folder, { recursive: true, mode: 0o700 });
    }
  }

  const file = key => path.join(root, prefix, assertSafeKey(key));
  const payload = entry => path.join(entry, 'payload');

  async function dataPath(key) {
    const entry = file(key);
    const info = await fs.lstat(entry);
    return info.isDirectory() ? payload(entry) : entry;
  }

  async function publishDirectory(staging, destination) {
    const pending = await fs.mkdtemp(destination + '.pending-dir-');
    let published = false;
    try {
      await fs.rename(staging, payload(pending));
      try {
        await fs.rename(pending, destination);
        published = true;
        return true;
      } catch (error) {
        if (!['EEXIST', 'ENOTEMPTY', 'ENOTDIR', 'EISDIR', 'EPERM', 'EACCES'].includes(error.code)) throw error;
        const existing = await fs.lstat(destination).catch(e => { if (e.code !== 'ENOENT') throw e; });
        if (existing) return false;
        throw error;
      }
    } finally {
      if (!published) {
        await fs.rm(payload(pending), { force: true });
        await fs.rmdir(pending);
      }
    }
  }

  async function removeEntry(key) {
    const entry = file(key);
    const removed = entry + '.removing-' + randomUUID();
    try { await fs.rename(entry, removed); }
    catch (error) { if (error.code === 'ENOENT') return; throw error; }
    if ((await fs.lstat(removed)).isDirectory()) {
      await fs.unlink(payload(removed));
      await fs.rmdir(removed);
    } else {
      await fs.unlink(removed);
    }
  }

  return {
    mode: 'disk',
    async ready() {
      if (!prepared) prepared = prepare().catch(error => { prepared = null; throw error; });
      await prepared;
    },
    async save(key, data) {
      const target = await dataPath(key).catch(error => {
        if (error.code === 'ENOENT') return file(key);
        throw error;
      });
      await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
      const temp = target + '.pending-' + randomUUID();
      try { await fs.writeFile(temp, data, { mode: 0o600 }); await fs.rename(temp, target); }
      finally { await fs.rm(temp, { force: true }); }
    },
    async put(key, data) {
      const destination = file(key);
      await fs.mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
      const staging = destination + '.pending-' + randomUUID();
      try {
        await fs.writeFile(staging, data, { flag: 'wx', mode: 0o600, flush: true });
        try { await fs.link(staging, destination); return true; }
        catch (error) {
          if (error.code === 'EEXIST') return false;
          if (!['EPERM', 'EACCES', 'ENOSYS', 'ENOTSUP', 'EOPNOTSUPP'].includes(error.code)) throw error;
          return await publishDirectory(staging, destination);
        }
      } finally { await fs.rm(staging, { force: true }); }
    },
    async json(key) {
      try { return JSON.parse(await fs.readFile(await dataPath(key), 'utf8')); }
      catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    },
    async media(key) {
      let handle;
      try { handle = await fs.open(await dataPath(key), 'r'); }
      catch (error) { if (error.code === 'ENOENT') notFound(); throw error; }
      return handle.createReadStream();
    },
    async names(folder) {
      try { return (await fs.readdir(file(folder))).filter(name => name.endsWith('.json')); }
      catch (error) { if (error.code === 'ENOENT') return []; throw error; }
    },
    async remove(keys) { for (const key of keys) await removeEntry(key); }
  };
}

export function createCloudStore(env, request = fetch) {
  const origin = storageOrigin(env.SUPABASE_URL);
  const bucket = (env.SUPABASE_BUCKET || 'haru-storage').trim();
  const secret = (env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!origin || !/^[\w.-]{1,100}$/.test(bucket) || !secret || secret.startsWith('sb_publishable_')) return null;

  // New Supabase sb_secret_ keys authenticate via apikey header only; legacy JWT service_role keys use Bearer.
  const auth = { apikey: secret };
  if (!secret.startsWith('sb_secret_')) auth.Authorization = 'Bearer ' + secret;

  const encodedBucket = encodeURIComponent(bucket);
  const object = key => encodedBucket + '/' + prefix + '/' + assertSafeKey(key).split('/').map(encodeURIComponent).join('/');

  async function call(endpoint, options = {}) {
    try {
      return await request(origin + '/storage/v1/' + endpoint, {
        ...options,
        headers: { ...auth, ...options.headers },
        redirect: 'error',
        signal: AbortSignal.timeout(35000)
      });
    } catch { fail(503, offline); }
  }

  async function storageProblem(response) {
    let data = {};
    try { data = await response.json(); } catch {}
    const code = String(data.code || data.error || '').toLowerCase();
    const status = Number(data.statusCode || response.status);
    if (status === 404 || ['nosuchkey', 'not_found', 'not found'].includes(code)) return 'missing';
    if (status === 409 || ['duplicate', 'keyalreadyexists', 'resourcealreadyexists'].includes(code)) return 'exists';
    if (status === 413 || code === 'entitytoolarge') fail(413, 'This file exceeds the storage bucket limit.');
    fail(503, offline);
  }

  let checked = 0;
  let checking;

  return {
    mode: 'supabase',
    async ready(refresh = false) {
      if (!refresh && Date.now() - checked < 30000) return;
      if (!checking) checking = (async () => {
        const response = await call('bucket/' + encodedBucket);
        if (!response.ok) {
          let details = {}; try { details = await response.json(); } catch {}
          const status = Number(details.statusCode || response.status);
          if ([401, 403].includes(status)) fail(503, 'Supabase storage key rejected. Check SUPABASE_SECRET_KEY in Render.', 'credentials_rejected');
          if (status === 404 || /not.?found/i.test(String(details.error || details.code || details.message || ''))) {
            fail(503, 'Storage bucket not found. Create private bucket "' + bucket + '" in Supabase Storage.', 'bucket_missing');
          }
          fail(503, offline);
        }
        if ((await response.json()).public !== false) fail(503, 'Haru requires a private storage bucket.', 'bucket_public');
        checked = Date.now();
      })().catch(error => { checked = 0; throw error; }).finally(() => { checking = null; });
      await checking;
    },
    async save(key, data, type = 'application/json') {
      const response = await call('object/' + object(key), {
        method: 'POST',
        headers: { 'Content-Type': type, 'x-upsert': 'true' },
        body: data
      });
      if (!response.ok) fail(503, offline);
      await response.body?.cancel();
    },
    async put(key, data, type = 'application/json') {
      const response = await call('object/' + object(key), {
        method: 'POST',
        headers: { 'Content-Type': type, 'x-upsert': 'false', 'cache-control': 'max-age=0' },
        body: data
      });
      if (response.ok) { await response.body?.cancel(); return true; }
      if (await storageProblem(response) === 'exists') return false;
      fail(503, offline);
    },
    async json(key) {
      const response = await call('object/authenticated/' + object(key));
      if (response.ok) return response.json();
      if (await storageProblem(response) === 'missing') return null;
      fail(503, offline);
    },
    async media(key) {
      const response = await call('object/authenticated/' + object(key));
      if (response.ok && response.body) return response.body;
      if (await storageProblem(response) === 'missing') notFound();
      fail(503, offline);
    },
    async names(folder) {
      const prefixPath = prefix + '/' + assertSafeKey(folder);
      const response = await call('object/list/' + encodedBucket, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefix: prefixPath, limit: 1000, offset: 0 })
      });
      if (!response.ok) return [];
      const rows = await response.json().catch(() => []);
      return Array.isArray(rows) ? rows.map(r => r?.name).filter(n => typeof n === 'string' && n.endsWith('.json')) : [];
    },
    async remove(keys) {
      const list = keys.map(k => prefix + '/' + assertSafeKey(k));
      if (!list.length) return;
      const response = await call('object/' + encodedBucket, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefixes: list })
      });
      await response.body?.cancel().catch(() => {});
    }
  };
}

export function createStore(env, request = fetch) {
  if (env.HARU_DATA_DIR) return createDiskStore(env.HARU_DATA_DIR, Boolean(env.RENDER));
  const cloud = createCloudStore(env, request);
  if (cloud) return cloud;
  fail(503, notReady);
}

export function scopeStore(store, scopePrefix) {
  const cleanScope = assertSafeKey(scopePrefix).replace(/\/+$/, '');
  const mapKey = key => `${cleanScope}/${assertSafeKey(key)}`;
  return {
    mode: store.mode,
    ready: refresh => store.ready(refresh),
    save: (key, data, type) => store.save(mapKey(key), data, type),
    put: (key, data, type) => store.put(mapKey(key), data, type),
    json: key => store.json(mapKey(key)),
    media: key => store.media(mapKey(key)),
    names: folder => store.names(mapKey(folder)),
    remove: keys => store.remove(keys.map(mapKey))
  };
}
