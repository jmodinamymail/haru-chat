import { createSign } from 'node:crypto';

export function publicFirebase(env) {
  return {
    projectId: env.FIREBASE_PROJECT_ID || '',
    appId: env.FIREBASE_ANDROID_APP_ID || '',
    apiKey: env.FIREBASE_ANDROID_API_KEY || '',
    senderId: env.FIREBASE_MESSAGING_SENDER_ID || env.FIREBASE_SENDER_ID || ''
  };
}

// FCM HTTP v1. Only the Android SDK configuration is returned to clients.
export function pushClient(env, request = fetch) {
  let token, expires = 0;
  const project = env.FIREBASE_PROJECT_ID;
  const configured = Boolean(project && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY);

  async function authorize() {
    if (token && Date.now() < expires) return token;
    const now = Math.floor(Date.now() / 1000);
    const encode = x => Buffer.from(JSON.stringify(x)).toString('base64url');
    const endpoint = 'https://oauth2.googleapis.com/token';
    const claim = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode({
      iss: env.FIREBASE_CLIENT_EMAIL,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: endpoint,
      iat: now,
      exp: now + 3500
    });
    const signature = createSign('RSA-SHA256').update(claim).sign(env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'), 'base64url');
    const response = await request(endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: claim + '.' + signature })
    });
    if (!response.ok) throw Error('Firebase authorization unavailable');
    const data = await response.json();
    if (!data.access_token) throw Error('Firebase authorization unavailable');
    expires = Date.now() + (Math.min(data.expires_in, 3500) - 60) * 1000;
    return token = data.access_token;
  }

  return {
    configured,
    async send(device, data, deadline) {
      if (!configured) return 'unconfigured';
      try {
        const auth = await authorize();
        const ttl = Math.floor((deadline - Date.now()) / 1000);
        if (ttl < 1) return 'expired';
        const r = await request('https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(project) + '/messages:send', {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(9000),
          headers: { Authorization: 'Bearer ' + auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: {
              token: device.token,
              data: { ...data, binding: device.binding, user: device.user, expires: String(deadline) },
              android: { priority: 'high', ttl: ttl + 's' }
            }
          })
        });
        if (r.ok) return 'accepted';
        if (r.status === 401) expires = 0;
        const error = await r.json().catch(() => ({}));
        return error.error?.details?.some(d => d.errorCode === 'UNREGISTERED') ? 'unregistered' : 'failed';
      } catch {
        return 'failed';
      }
    }
  };
}
