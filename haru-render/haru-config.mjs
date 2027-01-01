import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';

const fields = [
  'SUPABASE_URL',
  'SUPABASE_SECRET_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_BUCKET',
  'HARU_DATA_DIR',
  'HARU_ADMIN_USERNAME',
  'HARU_ADMIN_PASSWORD',
  'HARU_SESSION_SECRET',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_CLIENT_EMAIL',
  'FIREBASE_PRIVATE_KEY',
  'FIREBASE_ANDROID_API_KEY',
  'FIREBASE_ANDROID_APP_ID',
  'FIREBASE_MESSAGING_SENDER_ID',
  'ICE_SERVERS_JSON',
  'CHAT_ICE_SERVERS_JSON',
  'CLOUDFLARE_TURN_TOKEN_ID',
  'CLOUDFLARE_TURN_API_TOKEN',
  'METERED_TURN_URL'
];

const clean = value => typeof value === 'string'
  ? value.trim().replace(/^(["'])([\s\S]*)\1$/, '$2').trim()
  : '';

export function readHaruEnvironment({
  env = process.env,
  files = [
    '/etc/secrets/haru.private.env',
    fileURLToPath(new URL('./haru.private.env', import.meta.url))
  ],
  read = readFileSync
} = {}) {
  if (env.HARU_LOCAL_DEVELOPMENT === '1') {
    return {
      HARU_LOCAL_DEVELOPMENT: '1',
      HARU_SEED_FIXTURES: clean(env.HARU_SEED_FIXTURES),
      HARU_DATA_DIR: clean(env.HARU_DATA_DIR),
      HARU_ADMIN_USERNAME: clean(env.HARU_ADMIN_USERNAME) || 'admin',
      HARU_ADMIN_PASSWORD: clean(env.HARU_ADMIN_PASSWORD) || 'local-admin-only',
      HARU_SESSION_SECRET: clean(env.HARU_SESSION_SECRET) || 'local-haru-dev-session-secret-only',
      SUPABASE_BUCKET: 'haru-storage'
    };
  }
  const resolved = { ...env };
  for (const field of fields) resolved[field] = clean(resolved[field]);
  for (const filename of files) {
    let values;
    try { values = parseEnv(read(filename, 'utf8')); }
    catch { continue; }
    for (const field of fields) {
      if (!resolved[field]) resolved[field] = clean(values[field]);
    }
  }
  if (!resolved.SUPABASE_BUCKET) resolved.SUPABASE_BUCKET = 'haru-storage';
  return resolved;
}

export function storageOrigin(value) {
  try {
    const url = new URL(clean(value));
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    if (url.hostname.endsWith('.storage.supabase.co')) {
      url.hostname = url.hostname.replace(/\.storage\.supabase\.co$/, '.supabase.co');
    }
    if (!['/', '/storage/v1', '/storage/v1/', '/storage/v1/s3', '/storage/v1/s3/'].includes(url.pathname) || url.search || url.hash) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}
