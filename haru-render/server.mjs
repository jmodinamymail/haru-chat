import http from 'node:http';
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHaruApp } from './haru-server.mjs';
import { readHaruEnvironment } from './haru-config.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const { version: releaseVersion } = JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8'));

const publicFiles = new Map();
for (const name of [
  'chat.css',
  'haru-shell.css',
  'refinement.css',
  'chat-calls.css',
  'chat-audio.js',
  'chat-call-media.js',
  'chat-calls.js',
  'chat.js',
  'haru-web-ui.js',
  'haru-shell.js',
  'media/calls/haru_chime.wav',
  'media/calls/haru_pulse.wav',
  'media/calls/ringback.wav',
  'media/calls/ringback.ogg',
  'media/calls/landline.ogg',
  'media/calls/glass_bells.mp3',
  'media/calls/socotel.ogg'
]) {
  publicFiles.set('/' + name, name);
}
publicFiles.set('/', 'chat.html');
publicFiles.set('/chat', 'chat.html');
publicFiles.set('/chat/', 'chat.html');
publicFiles.set('/.well-known/assetlinks.json', 'android-assetlinks.json');

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
};

const chatCsp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' blob:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'"
].join('; ');

const defaultStunServers = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' }
];

export function createIceResolver(env = {}, fetchImpl = fetch) {
  let staticServers = null;
  try {
    const configured = env.CHAT_ICE_SERVERS_JSON || env.ICE_SERVERS_JSON;
    if (configured) {
      const parsed = JSON.parse(configured);
      if (Array.isArray(parsed) && parsed.length) staticServers = parsed;
    }
  } catch {}

  let cached = null; // { expiresAt, servers }
  let inflight = null;

  function normalizeIceList(list) {
    const out = [];
    const seenStun = new Set();
    for (const entry of list) {
      if (!entry || !entry.urls) continue;
      const urls = (Array.isArray(entry.urls) ? entry.urls : [entry.urls])
        .filter(u => typeof u === 'string' && u.trim())
        .map(u => u.trim());
      if (!urls.length) continue;
      const isTurn = urls.some(u => /^turns?:/i.test(u));
      if (isTurn) {
        out.push({ ...entry, urls: urls.length === 1 ? urls[0] : urls });
      } else {
        const fresh = urls.filter(u => !seenStun.has(u));
        for (const u of fresh) seenStun.add(u);
        if (fresh.length) out.push({ urls: fresh.length === 1 ? fresh[0] : fresh });
      }
    }
    return out.length ? out : defaultStunServers;
  }

  async function fetchDynamic() {
    const cfId = env.CLOUDFLARE_TURN_TOKEN_ID;
    const cfToken = env.CLOUDFLARE_TURN_API_TOKEN;
    if (cfId && cfToken) {
      const res = await fetchImpl(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfId)}/credentials/generate-ice-servers`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ ttl: 43200 }),
        signal: AbortSignal.timeout(6000)
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data?.iceServers) ? data.iceServers : (data?.iceServers ? [data.iceServers] : []);
        if (list.length) return normalizeIceList([defaultStunServers[0], ...list]);
      }
    }
    const meteredUrl = env.METERED_TURN_URL;
    if (meteredUrl && /^https:\/\//i.test(meteredUrl)) {
      const res = await fetchImpl(meteredUrl, { signal: AbortSignal.timeout(6000) });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : (Array.isArray(data?.iceServers) ? data.iceServers : []);
        if (list.length) return normalizeIceList([...defaultStunServers, ...list]);
      }
    }
    return null;
  }

  return async function resolveIceServers() {
    const hasDynamic = Boolean((env.CLOUDFLARE_TURN_TOKEN_ID && env.CLOUDFLARE_TURN_API_TOKEN) || env.METERED_TURN_URL);
    if (!hasDynamic) return staticServers ? normalizeIceList(staticServers) : defaultStunServers;
    const now = Date.now();
    if (cached && now < cached.expiresAt) return cached.servers;
    if (!inflight) {
      inflight = fetchDynamic()
        .then(servers => {
          if (servers?.length) {
            cached = { servers, expiresAt: Date.now() + 5 * 60 * 1000 };
            return servers;
          }
          return cached?.servers || (staticServers ? normalizeIceList(staticServers) : defaultStunServers);
        })
        .catch(() => cached?.servers || (staticServers ? normalizeIceList(staticServers) : defaultStunServers))
        .finally(() => { inflight = null; });
    }
    return inflight;
  };
}

export function createHaruServer({ env = readHaruEnvironment(), request = fetch, transport } = {}) {
  const resolveIceServers = createIceResolver(env, request);
  const app = createHaruApp({ env, request, transport, resolveIceServers });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const json = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');

    try {
      if (url.pathname === '/healthz') return json(200, { ok: true, app: 'haru', build: releaseVersion });
      if (url.pathname === '/api/time') return json(200, { now: Date.now() });
      if (url.pathname === '/api/config') {
        const turnConfigured = Boolean(
          (env.CLOUDFLARE_TURN_TOKEN_ID && env.CLOUDFLARE_TURN_API_TOKEN)
          || env.METERED_TURN_URL
          || env.CHAT_ICE_SERVERS_JSON
          || env.ICE_SERVERS_JSON
        );
        return json(200, { iceServers: defaultStunServers, turnConfigured });
      }
      if (url.pathname.startsWith('/api/haru/') && await app.handleRequest(req, res)) return;

      const mapped = publicFiles.get(url.pathname);
      if (mapped && (req.method === 'GET' || req.method === 'HEAD')) {
        const full = path.join(root, mapped);
        const info = await stat(full);
        const ext = path.extname(full).toLowerCase();
        const headers = {
          'Content-Type': mimeTypes[ext] || 'application/octet-stream',
          'Content-Length': info.size,
          'Cache-Control': (ext === '.html' || env.HARU_LOCAL_DEVELOPMENT === '1') ? 'no-cache, no-store' : 'public, max-age=300'
        };
        if (ext === '.html') headers['Content-Security-Policy'] = chatCsp;
        res.writeHead(200, headers);
        if (req.method === 'HEAD') { res.end(); return; }
        const stream = createReadStream(full);
        res.once('close', () => stream.destroy());
        stream.once('error', () => res.destroy());
        stream.pipe(res);
        return;
      }

      json(404, { error: 'Not found.' });
    } catch (err) {
      if (!res.headersSent) json(500, { error: err?.message || 'Server error.' });
      else if (!res.destroyed) res.end();
    }
  });

  server.haruApp = app;
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  const server = createHaruServer();
  server.listen(port, host, () => {
    console.log(`Haru server v${releaseVersion} listening on http://${host}:${port}`);
  });
}
