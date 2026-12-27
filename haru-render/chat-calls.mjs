import { randomBytes } from 'node:crypto';

const idPattern = /^[a-f0-9]{32}$/;
const ringTime = 40000, connectionTime = 45000, heartbeatTime = 180000;

export function createCalls({ fail, payload, identities, iceServers, onFinish, onRingState, getMembers }) {
  const epoch = randomBytes(12).toString('hex');
  const listeners = new Set();
  let active, ended, version = 0, timer;
  const lastInvite = new Map();

  function signal() {
    version++;
    for (const done of listeners) done();
  }

  function finish(reason) {
    if (!active) return;
    const completed = active;
    const at = Date.now();
    ended = { id: completed.id, reason, at };
    active = null;
    clearTimeout(timer);
    signal();
    if (completed.phase === 'ringing') onRingState(completed);
    const elapsed = completed.connectedAt ? Math.floor((at - completed.connectedAt) / 1000) : null;
    const outcome = elapsed !== null ? 'completed' : reason === 'declined' ? 'declined' :
      completed.phase === 'ringing' ? 'missed' : 'failed';
    void onFinish({
      id: completed.id,
      from: completed.from,
      outcome,
      seconds: elapsed,
      video: !!completed.video,
      cancelled: completed.phase === 'ringing' && reason === 'ended'
    }).catch(error => {
      console.warn('Call summary could not be saved.', error.message);
    });
  }

  function expiration() {
    if (!active) return;
    if (active.phase !== 'connected') return active.until;
    const fromSeen = active.seen[active.from] || 0;
    const toSeen = active.seen[active.to] || 0;
    return Math.min(fromSeen, toSeen) + heartbeatTime;
  }

  function expire() {
    if (active && Date.now() >= expiration()) finish(active.phase === 'ringing' ? 'missed' : 'disconnected');
  }

  function trackTimeout() {
    clearTimeout(timer);
    if (active) {
      timer = setTimeout(() => { expire(); if (active) trackTimeout(); }, Math.max(1, expiration() - Date.now())).unref();
    }
  }

  function touch(u, client) {
    if (active && active.clients[u] === client && active.phase === 'connected') {
      active.seen[u] = Date.now();
      trackTimeout();
    }
  }

  async function wait(res) {
    if (listeners.size >= 32) fail(429, 'Too many open call screens.');
    await new Promise(resolve => {
      const done = () => { clearTimeout(timeout); res.off('close', done); listeners.delete(done); resolve(); };
      const timeout = setTimeout(done, 10000);
      listeners.add(done);
      res.once('close', done);
      if (res.destroyed) done();
    });
  }

  function isInvited(call, u) {
    if (!call) return false;
    if (call.to) return call.to === u;
    return Array.isArray(call.invited) && call.invited.includes(u) && !call.declinedBy?.includes(u);
  }

  function isParticipant(call, u) {
    if (!call) return false;
    return call.from === u || call.to === u || (call.phase === 'ringing' && isInvited(call, u));
  }

  const handler = async function calls({ req, res, path, params, u, json, recheckSession }) {
    expire();
    if (req.method === 'GET' && path === 'call/config') return json(200, { iceServers });
    if (req.method === 'GET' && path === 'call/feed') {
      const client = params.get('client');
      const after = params.get('epoch') === epoch ? Number(params.get('after')) : -1;
      touch(u, client);
      if (after === version && params.get('wait') === '1') {
        await wait(res);
        if (res.destroyed) return;
        await recheckSession();
        touch(u, client);
      }
      expire();
      const call = active && isParticipant(active, u) ? active : null;
      const observedVersion = version;
      const summary = call ? {
        id: call.id,
        from: call.from,
        to: call.to || (call.invited.includes(u) ? u : call.invited[0] || ''),
        invited: call.invited,
        phase: call.phase,
        until: call.until,
        owned: call.clients[u] === client && Boolean(client),
        renegotiate: Boolean(call.from && call.to && call.renegotiate?.[call.from] && call.renegotiate?.[call.to]),
        restartAt: call.restartAt || 0
      } : null;
      const terminal = ended;
      const signals = call && params.get('alerts') !== '1'
        ? call.signals.filter(item => item.from !== u && item.v > after && (call.clients[u] === client || (call.phase === 'ringing' && isInvited(call, u))))
        : [];
      const details = call && params.get('alerts') !== '1' ? await identities(u) : null;
      if (summary) summary.serverNow = Date.now();
      return json(200, { user: u, epoch, version: observedVersion, ended: terminal, signals, call: summary ? { ...summary, ...details } : null });
    }
    if (req.method !== 'POST') fail(405, 'Call action unavailable.');
    const data = await payload(req, 25000);
    expire();
    if (!idPattern.test(data.id || '') || !idPattern.test(data.client || '')) fail(400, 'Invalid call.');

    if (path === 'call/start') {
      if (active?.id === data.id && active.clients[u] === data.client) return json(200, { id: data.id });
      if (active) fail(409, 'A call is already in progress in this chat.');
      const members = (await getMembers?.()) || [];
      const others = members.filter(m => m !== u);
      const requested = typeof data.target === 'string' && others.includes(data.target) ? [data.target] : others;
      if (!requested.length) fail(400, 'No one else is in this conversation to call.');
      const now = Date.now();
      if (now - (lastInvite.get(u) || 0) < 8000) fail(429, 'Wait a few seconds before calling again.');
      lastInvite.set(u, now);
      active = {
        id: data.id,
        from: u,
        to: requested.length === 1 ? requested[0] : '',
        invited: requested,
        declinedBy: [],
        clients: { [u]: data.client },
        renegotiate: { [u]: data.renegotiate === true },
        signals: [],
        signalCount: 0,
        phase: 'ringing',
        until: now + ringTime,
        seen: {}
      };
      signal();
      trackTimeout();
      const invitedCall = active;
      onRingState(invitedCall, () => active === invitedCall && invitedCall.phase === 'ringing');
      return json(200, { id: data.id });
    }

    if (active?.id !== data.id) {
      if (path === 'call/end' || path === 'call/decline') return json(200, {});
      fail(409, 'This call has ended.');
    }

    if (path === 'call/decline') {
      if (!isInvited(active, u) || active.phase !== 'ringing') fail(409, 'This call can no longer be declined.');
      if (!active.declinedBy.includes(u)) active.declinedBy.push(u);
      const remaining = active.invited.filter(m => !active.declinedBy.includes(m));
      if (remaining.length === 0) {
        finish('declined');
      } else {
        signal();
      }
      return json(200, {});
    }

    if (path === 'call/answer') {
      if (!isInvited(active, u) || active.phase !== 'ringing') fail(409, 'This call has already been answered or ended.');
      onRingState(active);
      active.to = u;
      active.clients[u] = data.client;
      active.renegotiate[u] = data.renegotiate === true;
      active.phase = 'connecting';
      active.until = Date.now() + connectionTime;
      signal();
      trackTimeout();
      return json(200, {});
    }

    if (active.clients[u] !== data.client) fail(403, 'This device is not in the call.');
    touch(u, data.client);
    if (path === 'call/end') { finish('ended'); return json(200, {}); }
    if (path === 'call/video') {
      if (active.phase !== 'connected') fail(409, 'The call is still connecting.');
      active.video = true;
      return json(200, {});
    }
    if (path === 'call/connected') {
      if (active.phase !== 'connected') fail(409, 'The call is still connecting.');
      active.connectedAt ??= Date.now();
      return json(200, {});
    }
    if (path === 'call/reconnect') {
      if (active.phase !== 'connected') fail(409, 'The call is still connecting.');
      const now = Date.now();
      if (now - (active.restartAt || 0) >= 4000) {
        active.restartAt = now;
        signal();
      }
      return json(200, {});
    }
    if (path !== 'call/signal') fail(404, 'Call action unavailable.');

    const { kind, value } = data;
    const canRenegotiate = active.phase === 'connected' && Boolean(active.renegotiate?.[active.from] && active.renegotiate?.[active.to]);
    if (canRenegotiate && value?.type === kind && typeof value.sdp === 'string') {
      if (kind === 'offer' && u === active.from && active.lastRestartOffer === value.sdp) return json(200, {});
      if (kind === 'answer' && u === active.to && active.lastRestartAnswer === value.sdp) return json(200, {});
    }
    if ((active.signalCount || 0) >= 512) fail(429, 'Too many connection updates.');
    if (kind === 'offer' || kind === 'answer') {
      const validSdp = value?.type === kind && typeof value.sdp === 'string' && value.sdp.length <= 16000;
      if (!validSdp) fail(400, 'Invalid call description.');
      if (active.phase !== 'connected') {
        const allowed = kind === 'offer' ? u === active.from : u === active.to && active.phase === 'connecting';
        if (!allowed || active.signals.some(item => item.kind === kind)) fail(400, 'Invalid call description.');
        if (kind === 'answer') {
          active.phase = 'connected';
          const now = Date.now();
          active.seen = { [active.from]: now, [active.to]: now };
          trackTimeout();
        }
      } else {
        const now = Date.now();
        if (!canRenegotiate) fail(400, 'Invalid call description.');
        if (kind === 'offer') {
          if (u !== active.from || now - (active.lastOfferAt || 0) < 3000) fail(400, 'Invalid call description.');
          active.lastOfferAt = now;
          active.pendingRestart = true;
          active.restartAt = 0;
          active.lastRestartOffer = value.sdp;
          active.lastRestartAnswer = undefined;
        } else {
          if (u !== active.to || !active.pendingRestart) fail(400, 'Invalid call description.');
          active.pendingRestart = false;
          active.lastRestartAnswer = value.sdp;
        }
      }
    } else if (kind === 'ice') {
      if (typeof value?.candidate !== 'string' || value.candidate.length > 1800 || JSON.stringify(value).length > 2200) {
        fail(400, 'Invalid call connection update.');
      }
    } else fail(400, 'Invalid call connection update.');

    active.signalCount = (active.signalCount || 0) + 1;
    active.signals.push({ v: version + 1, from: u, kind, value });
    if (active.signals.length > 128) active.signals.splice(0, active.signals.length - 128);
    signal();
    return json(200, {});
  };

  handler.getRingingFor = u => {
    expire();
    if (active && active.phase === 'ringing' && isInvited(active, u)) {
      return { id: active.id, from: active.from, until: active.until };
    }
    return null;
  };

  return handler;
}
