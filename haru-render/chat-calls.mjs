import { randomBytes } from 'node:crypto';

const idPattern = /^[a-f0-9]{32}$/;
const ringTime = 40000, connectionTime = 45000, heartbeatTime = 600000, voiceHeartbeatTime = 90000;

export function createCalls({ fail, payload, identities, iceServers, onFinish, onRingState, onVoiceChange, getMembers, getConvType }) {
  const epoch = randomBytes(12).toString('hex');
  const listeners = new Set();
  let active, ended, version = 0, timer;
  let voiceRoom = null, voiceTimer;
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
    expireVoice();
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

  // ===== DISCORD-STYLE JOINABLE GROUP VOICE ROOM (Non-ringing drop-in lounge) =====
  function closeVoiceRoom(lastUser) {
    if (!voiceRoom) return;
    const finished = voiceRoom;
    voiceRoom = null;
    clearTimeout(voiceTimer);
    signal();
    onVoiceChange?.();
    if (finished.connectedAt) {
      const elapsed = Math.max(1, Math.floor((Date.now() - finished.connectedAt) / 1000));
      if (elapsed >= 2) {
        void onFinish({
          id: finished.id,
          from: finished.starter || lastUser || 'group',
          outcome: 'completed',
          seconds: elapsed,
          video: Boolean(finished.hadVideo),
          groupVoice: true,
          participants: finished.peakParticipants || 2
        }).catch(error => {
          console.warn('Group voice summary could not be saved.', error.message);
        });
      }
    }
  }

  function trackVoiceTimeout() {
    clearTimeout(voiceTimer);
    if (!voiceRoom || !voiceRoom.participants.size) return;
    let oldest = Infinity;
    for (const p of voiceRoom.participants.values()) {
      if (p.seenAt < oldest) oldest = p.seenAt;
    }
    const waitMs = Math.max(1000, oldest + voiceHeartbeatTime - Date.now());
    voiceTimer = setTimeout(() => { expireVoice(); trackVoiceTimeout(); }, waitMs).unref();
  }

  function expireVoice() {
    if (!voiceRoom) return;
    const now = Date.now();
    let changed = false;
    let lastRemoved = '';
    for (const [uname, p] of [...voiceRoom.participants.entries()]) {
      if (now - p.seenAt >= voiceHeartbeatTime) {
        voiceRoom.participants.delete(uname);
        voiceRoom.signals = voiceRoom.signals.filter(s => s.from !== uname && s.to !== uname);
        lastRemoved = uname;
        changed = true;
      }
    }
    if (!voiceRoom.participants.size) {
      closeVoiceRoom(lastRemoved);
      return;
    }
    if (changed) {
      signal();
      onVoiceChange?.();
    }
  }

  function touchVoice(u, client) {
    if (!voiceRoom || !client) return;
    const p = voiceRoom.participants.get(u);
    if (p && p.client === client) {
      p.seenAt = Date.now();
      trackVoiceTimeout();
    }
  }

  function voiceRoomView(u, client, after, includeSignals, details) {
    if (!voiceRoom || !voiceRoom.participants.size) return null;
    const meP = voiceRoom.participants.get(u);
    const joined = Boolean(meP && client && meP.client === client);
    const participants = [...voiceRoom.participants.values()]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map(p => ({
        user: p.user,
        muted: Boolean(p.muted),
        video: Boolean(p.video),
        sharing: Boolean(p.sharing),
        joinedAt: p.joinedAt
      }));
    const signals = includeSignals && joined
      ? voiceRoom.signals.filter(item => item.to === u && item.v > after)
      : [];
    return {
      id: voiceRoom.id,
      startedAt: voiceRoom.startedAt,
      joined,
      participants,
      signals,
      ...(details || {})
    };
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
      touchVoice(u, client);
      // Auto-prune an orphaned ghost voice entry for this user from a closed/reloaded tab or app session.
      if (voiceRoom && client) {
        const ghost = voiceRoom.participants.get(u);
        if (ghost && ghost.client !== client && Date.now() - ghost.seenAt >= 25000) {
          voiceRoom.participants.delete(u);
          voiceRoom.signals = voiceRoom.signals.filter(s => s.from !== u && s.to !== u);
          if (!voiceRoom.participants.size) closeVoiceRoom(u);
          else { signal(); trackVoiceTimeout(); onVoiceChange?.(); }
        }
      }
      if (after === version && params.get('wait') === '1') {
        await wait(res);
        if (res.destroyed) return;
        await recheckSession();
        touch(u, client);
        touchVoice(u, client);
      }
      expire();
      const call = active && isParticipant(active, u) ? active : null;
      const observedVersion = version;
      const alertsOnly = params.get('alerts') === '1';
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
      const signals = call && !alertsOnly
        ? call.signals.filter(item => item.from !== u && item.v > after && (call.clients[u] === client || (call.phase === 'ringing' && isInvited(call, u))))
        : [];
      const needsDetails = !alertsOnly && (call || (voiceRoom && voiceRoom.participants.size));
      const details = needsDetails ? await identities(u) : null;
      if (summary) summary.serverNow = Date.now();
      const voice = voiceRoomView(u, client, after, !alertsOnly, details);
      return json(200, {
        user: u,
        epoch,
        version: observedVersion,
        ended: terminal,
        signals,
        call: summary ? { ...summary, ...details } : null,
        voiceRoom: voice
      });
    }
    if (req.method !== 'POST') fail(405, 'Call action unavailable.');
    const data = await payload(req, 42000);
    expire();

    // Group Voice Room actions (non-ringing drop-in)
    if (path.startsWith('call/voice/')) {
      const convType = (await getConvType?.()) || 'dm';
      if (convType !== 'group') fail(400, 'Voice rooms are available in group chats.');
      if (!idPattern.test(data.client || '')) fail(400, 'Invalid voice client.');

      if (path === 'call/voice/join') {
        const now = Date.now();
        if (!voiceRoom) {
          voiceRoom = {
            id: randomBytes(16).toString('hex'),
            starter: u,
            startedAt: now,
            connectedAt: null,
            peakParticipants: 0,
            participants: new Map(),
            signals: []
          };
        }
        const prev = voiceRoom.participants.get(u);
        if (prev && prev.client !== data.client) {
          voiceRoom.signals = voiceRoom.signals.filter(s => s.from !== u && s.to !== u);
        }
        voiceRoom.participants.set(u, {
          user: u,
          client: data.client,
          muted: Boolean(data.muted),
          video: Boolean(data.video),
          sharing: Boolean(data.sharing),
          joinedAt: prev?.joinedAt || now,
          seenAt: now
        });
        if (data.video || data.sharing) voiceRoom.hadVideo = true;
        voiceRoom.peakParticipants = Math.max(voiceRoom.peakParticipants, voiceRoom.participants.size);
        if (voiceRoom.participants.size >= 2 && !voiceRoom.connectedAt) voiceRoom.connectedAt = now;
        signal();
        trackVoiceTimeout();
        onVoiceChange?.();
        const details = await identities(u);
        return json(200, { voiceRoom: voiceRoomView(u, data.client, -1, false, details) });
      }

      if (path === 'call/voice/leave') {
        if (!voiceRoom) return json(200, { ok: true });
        const p = voiceRoom.participants.get(u);
        if (p && (!data.client || p.client === data.client)) {
          voiceRoom.participants.delete(u);
          voiceRoom.signals = voiceRoom.signals.filter(s => s.from !== u && s.to !== u);
          if (!voiceRoom.participants.size) {
            closeVoiceRoom(u);
          } else {
            signal();
            trackVoiceTimeout();
            onVoiceChange?.();
          }
        }
        return json(200, { ok: true });
      }

      if (path === 'call/voice/heartbeat') {
        if (!voiceRoom) return json(200, { active: false });
        const p = voiceRoom.participants.get(u);
        if (!p || p.client !== data.client) return json(200, { active: false });
        p.seenAt = Date.now();
        trackVoiceTimeout();
        return json(200, { active: true });
      }

      if (path === 'call/voice/state') {
        if (!voiceRoom) fail(409, 'Voice room is not active.');
        const p = voiceRoom.participants.get(u);
        if (!p || p.client !== data.client) fail(403, 'You are not in this voice room.');
        if (typeof data.muted === 'boolean') p.muted = data.muted;
        if (typeof data.video === 'boolean') p.video = data.video;
        if (typeof data.sharing === 'boolean') p.sharing = data.sharing;
        if (p.video || p.sharing) voiceRoom.hadVideo = true;
        p.seenAt = Date.now();
        signal();
        trackVoiceTimeout();
        return json(200, { ok: true });
      }

      if (path === 'call/voice/signal') {
        if (!voiceRoom || !idPattern.test(data.id || '') || voiceRoom.id !== data.id) fail(409, 'Voice room has ended.');
        const p = voiceRoom.participants.get(u);
        if (!p || p.client !== data.client) fail(403, 'This device is not in the voice room.');
        const target = typeof data.to === 'string' ? data.to : '';
        if (!target || target === u || !voiceRoom.participants.has(target)) fail(404, 'Participant is not in the voice room.');
        p.seenAt = Date.now();
        const { kind, value } = data;
        if (kind === 'offer' || kind === 'answer') {
          if (value?.type !== kind || typeof value.sdp !== 'string' || value.sdp.length > 32000) {
            fail(400, 'Invalid voice description.');
          }
        } else if (kind === 'ice') {
          if (typeof value?.candidate !== 'string' || value.candidate.length > 1800 || JSON.stringify(value).length > 2200) {
            fail(400, 'Invalid voice connection update.');
          }
        } else fail(400, 'Invalid voice signal.');
        voiceRoom.signals.push({ v: version + 1, from: u, to: target, kind, value });
        if (voiceRoom.signals.length > 512) voiceRoom.signals.splice(0, voiceRoom.signals.length - 512);
        signal();
        trackVoiceTimeout();
        return json(200, { ok: true });
      }

      fail(404, 'Voice room action unavailable.');
    }

    if (!idPattern.test(data.id || '') || !idPattern.test(data.client || '')) fail(400, 'Invalid call.');

    if (path === 'call/start') {
      const convType = (await getConvType?.()) || 'dm';
      if (convType === 'group') fail(400, 'Group chats use joinable voice rooms instead of ringing calls.');
      if (active?.id === data.id && active.clients[u] === data.client) return json(200, { id: data.id });
      const now = Date.now();
      if (active) {
        const mineInCall = active.from === u || active.to === u;
        const myLastSeen = active.seen?.[u] || 0;
        const otherUser = active.from === u ? active.to : active.from;
        const otherLastSeen = otherUser ? (active.seen?.[otherUser] || 0) : 0;
        const staleOwnRing = active.phase === 'ringing' && active.from === u && active.clients[u] !== data.client;
        const staleOwnConnected = mineInCall && active.phase === 'connected' && (active.clients[u] === data.client || now - myLastSeen >= 20000);
        const staleBothConnected = active.phase === 'connected' && (now - Math.max(myLastSeen, otherLastSeen) >= 60000);
        if (staleOwnRing || staleOwnConnected || staleBothConnected) {
          finish('ended');
        }
      }
      if (active) fail(409, 'A call is already in progress in this chat.');
      const members = (await getMembers?.()) || [];
      const others = members.filter(m => m !== u);
      const requested = typeof data.target === 'string' && others.includes(data.target) ? [data.target] : others;
      if (!requested.length) fail(400, 'No one else is in this conversation to call.');
      if (now - (lastInvite.get(u) || 0) < 5000) fail(429, 'Wait a few seconds before calling again.');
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
    if (path === 'call/heartbeat') return json(200, {});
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

  handler.getVoiceSummary = () => {
    expireVoice();
    if (!voiceRoom || !voiceRoom.participants.size) return null;
    return {
      id: voiceRoom.id,
      count: voiceRoom.participants.size,
      users: [...voiceRoom.participants.keys()],
      startedAt: voiceRoom.startedAt
    };
  };

  return handler;
}
