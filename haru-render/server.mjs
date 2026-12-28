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
  '.mp3': 'audio/mpeg'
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

export function createHaruServer({ env = readHaruEnvironment(), request = fetch, transport } = {}) {
  const app = createHaruApp({ env, request, transport });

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
        let iceServers = [
          { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
          { urls: 'stun:stun.cloudflare.com:3478' }
        ];
        try { if (env.ICE_SERVERS_JSON) iceServers = JSON.parse(env.ICE_SERVERS_JSON); } catch {}
        return json(200, { iceServers });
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
