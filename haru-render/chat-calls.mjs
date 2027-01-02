import { randomBytes } from 'node:crypto';

const idPattern = /^[a-f0-9]{32}$/;
const ringTime = 40000, connectionTime = 45000, heartbeatTime = 1200000, voiceHeartbeatTime = 420000;
const ghostVoicePruneMs = 120000;
const maxCallSignals = 4096;

export function createCalls({ fail, payload, identities, iceServers, getIceServers, getAudioPolicy, getScreenPolicy, isAdmin, onFinish, onRingState, onVoiceChange, getMembers, getConvType }) {
  const epoch = randomBytes(12).toString('hex');
  const listeners = new Set();
  let active, ended, version = 0, signalSeq = 0, timer;
  let voiceRoom = null, voiceTimer;
  const lastInvite = new Map();
  const detailsCache = new Map(); // Map<user, { at, value }>

  function signal() {
    version++;
    for (const listener of [...listeners]) listener.done();
  }

  function wakeUser(targetUser) {
    for (const listener of [...listeners]) {
      if (!targetUser || listener.user === targetUser) listener.done();
    }
  }

  function signalUser(targetUser) {
    version++;
    wakeUser(targetUser);
  }

  async function cachedIdentities(u, forceFresh = false) {
    const now = Date.now();
    const cached = detailsCache.get(u);
    if (!forceFresh && cached && now - cached.at < 4000) return cached.value;
    const value = await identities(u);
    detailsCache.set(u, { at: Date.now(), value });
    if (detailsCache.size > 64) {
      for (const [k, v] of detailsCache.entries()) {
        if (now - v.at > 15000) detailsCache.delete(k);
      }
    }
    return value;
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
    if (!active || !client || active.phase !== 'connected') return;
    if (active.resumed && !active.clients[u] && (u === active.from || u === active.to)) {
      active.clients[u] = client;
      active.renegotiate[u] = true;
    }
    if (active.clients[u] === client) {
      active.seen[u] = Date.now();
      trackTimeout();
    }
  }

  // ===== JOINABLE GROUP VOICE ROOM (Non-ringing drop-in lounge) =====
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

  function hasUnreadVoiceSignals(u, client, voiceAfter) {
    if (!voiceRoom || !client) return false;
    const meP = voiceRoom.participants.get(u);
    if (!meP || meP.client !== client) return false;
    return voiceRoom.signals.some(item =>
      item.to === u
      && (!item.toSession || item.toSession === meP.session)
      && item.v > voiceAfter
    );
  }

  function trimVoiceSignals() {
    if (!voiceRoom || voiceRoom.signals.length <= 4096) return;
    // Evict oldest ICE candidates first; never drop the latest offer/answer/restart per pair.
    let overflow = voiceRoom.signals.length - 4096;
    const next = [];
    for (const item of voiceRoom.signals) {
      if (overflow > 0 && item.kind === 'ice') {
        overflow--;
        continue;
      }
      next.push(item);
    }
    if (next.length > 4096) next.splice(0, next.length - 4096);
    voiceRoom.signals = next;
  }

  function voiceRoomView(u, client, voiceAfter, includeSignals, details) {
    if (!voiceRoom || !voiceRoom.participants.size) return null;
    const meP = voiceRoom.participants.get(u);
    const joined = Boolean(meP && client && meP.client === client);
    const participants = [...voiceRoom.participants.values()]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map(p => ({
        user: p.user,
        session: p.session || '',
        muted: Boolean(p.muted),
        video: Boolean(p.video),
        sharing: Boolean(p.sharing),
        joinedAt: p.joinedAt
      }));
    const signals = includeSignals && joined
      ? voiceRoom.signals.filter(item =>
        item.to === u
        && (!item.toSession || item.toSession === meP.session)
        && item.v > voiceAfter
      )
      : [];
    return {
      id: voiceRoom.id,
      startedAt: voiceRoom.startedAt,
      joined,
      selfSession: joined ? (meP.session || '') : '',
      boost256: Boolean(voiceRoom.boost256),
      boostBy: voiceRoom.boost256 ? (voiceRoom.boostBy || '') : '',
      voiceMaxKbps: voiceRoom.boost256 ? 256 : 128,
      signalSeq,
      participants,
      signals,
      ...(details || {})
    };
  }

  async function wait(res, u) {
    if (listeners.size >= 160) fail(429, 'Too many open call screens.');
    await new Promise(resolve => {
      const listener = { user: u, done: null };
      const done = () => { clearTimeout(timeout); res.off('close', done); listeners.delete(listener); resolve(); };
      listener.done = done;
      const timeout = setTimeout(done, 10000);
      listeners.add(listener);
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
    if (req.method === 'GET' && path === 'call/config') {
      const [servers, audioPolicy, screenPolicy] = await Promise.all([
        typeof getIceServers === 'function' ? getIceServers() : iceServers,
        typeof getAudioPolicy === 'function' ? getAudioPolicy(u, { voiceBoost256: Boolean(voiceRoom?.boost256) }) : null,
        typeof getScreenPolicy === 'function' ? getScreenPolicy(u) : null
      ]);
      return json(200, {
        iceServers: servers,
        ...(audioPolicy ? { audioPolicy } : {}),
        ...(screenPolicy ? { screenPolicy } : {})
      });
    }
    if (req.method === 'GET' && path === 'call/feed') {
      const client = params.get('client');
      const sameEpoch = params.get('epoch') === epoch;
      const after = sameEpoch ? Number(params.get('after')) : -1;
      const rawVoiceAfter = params.get('voiceAfter');
      const voiceAfter = sameEpoch && rawVoiceAfter !== null && rawVoiceAfter !== '' && Number.isFinite(Number(rawVoiceAfter))
        ? Number(rawVoiceAfter)
        : after;
      touch(u, client);
      touchVoice(u, client);
      // Auto-prune an orphaned ghost voice entry for this user from a closed/reloaded tab or app session.
      if (voiceRoom && client) {
        const ghost = voiceRoom.participants.get(u);
        if (ghost && ghost.client !== client && Date.now() - ghost.seenAt >= ghostVoicePruneMs) {
          voiceRoom.participants.delete(u);
          voiceRoom.signals = voiceRoom.signals.filter(s => s.from !== u && s.to !== u);
          if (!voiceRoom.participants.size) closeVoiceRoom(u);
          else { signal(); trackVoiceTimeout(); onVoiceChange?.(); }
        }
      }
      if (after === version && params.get('wait') === '1' && !hasUnreadVoiceSignals(u, client, voiceAfter)) {
        await wait(res, u);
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
      const details = needsDetails ? await cachedIdentities(u) : null;
      if (summary) summary.serverNow = Date.now();
      const voice = voiceRoomView(u, client, voiceAfter, !alertsOnly, details);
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
    const data = await payload(req, 64000);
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
            boost256: false,
            boostBy: '',
            boostAt: 0,
            participants: new Map(),
            signals: []
          };
        }
        const prev = voiceRoom.participants.get(u);
        const sessionChanged = !prev || prev.client !== data.client;
        if (prev && prev.client !== data.client) {
          voiceRoom.signals = voiceRoom.signals.filter(s => s.from !== u && s.to !== u);
        }
        const session = sessionChanged ? randomBytes(6).toString('hex') : (prev.session || randomBytes(6).toString('hex'));
        voiceRoom.participants.set(u, {
          user: u,
          client: data.client,
          session,
          muted: Boolean(data.muted),
          video: Boolean(data.video),
          sharing: Boolean(data.sharing),
          joinedAt: prev?.joinedAt || now,
          seenAt: now
        });
        if (data.video || data.sharing) voiceRoom.hadVideo = true;
        voiceRoom.peakParticipants = Math.max(voiceRoom.peakParticipants, voiceRoom.participants.size);
        if (voiceRoom.participants.size >= 2 && !voiceRoom.connectedAt) voiceRoom.connectedAt = now;
        detailsCache.clear();
        signal();
        trackVoiceTimeout();
        onVoiceChange?.();
        const details = await cachedIdentities(u, true);
        return json(200, {
          epoch,
          version,
          signalSeq,
          voiceRoom: voiceRoomView(u, data.client, -1, true, details)
        });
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
        return json(200, { active: true, id: voiceRoom.id });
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

      if (path === 'call/voice/boost') {
        if (!voiceRoom || !voiceRoom.participants.size) fail(409, 'Voice room is not active.');
        const allowedAdmin = typeof isAdmin === 'function' ? Boolean(await isAdmin(u)) : false;
        if (!allowedAdmin) fail(403, 'Only admins can boost voice room audio.');
        const p = voiceRoom.participants.get(u);
        if (!p || p.client !== data.client) fail(403, 'Join this voice room first to boost its audio.');
        const nextBoost = data.enabled === true;
        voiceRoom.boost256 = nextBoost;
        voiceRoom.boostBy = nextBoost ? u : '';
        voiceRoom.boostAt = nextBoost ? Date.now() : 0;
        p.seenAt = Date.now();
        signal();
        trackVoiceTimeout();
        onVoiceChange?.();
        const details = await cachedIdentities(u);
        return json(200, {
          ok: true,
          boost256: nextBoost,
          voiceMaxKbps: nextBoost ? 256 : 128,
          voiceRoom: voiceRoomView(u, data.client, -1, false, details)
        });
      }

      if (path === 'call/voice/signal') {
        if (!voiceRoom || !idPattern.test(data.id || '') || voiceRoom.id !== data.id) fail(409, 'Voice room has ended.');
        const p = voiceRoom.participants.get(u);
        if (!p || p.client !== data.client) fail(403, 'This device is not in the voice room.');
        const target = typeof data.to === 'string' ? data.to : '';
        const targetP = target && target !== u ? voiceRoom.participants.get(target) : null;
        if (!targetP) fail(404, 'Participant is not in the voice room.');
        if (typeof data.toSession === 'string' && data.toSession && targetP.session && data.toSession !== targetP.session) {
          fail(409, 'Participant reconnected with a new session.');
        }
        p.seenAt = Date.now();
        const { kind, value } = data;
        const fromSession = p.session || '';
        const toSession = targetP.session || '';
        const pcGen = Number.isInteger(data.pcGen) && data.pcGen >= 0 && data.pcGen <= 100000 ? data.pcGen : undefined;
        const meta = pcGen !== undefined ? { pcGen } : {};
        if (kind === 'offer' || kind === 'answer') {
          if (value?.type !== kind || typeof value.sdp !== 'string' || value.sdp.length > 48000) {
            fail(400, 'Invalid voice description.');
          }
          // Replace older superseded offer/answer for the same directed pair so stale descriptions never pile up.
          voiceRoom.signals = voiceRoom.signals.filter(s => !(s.from === u && s.to === target && s.kind === kind));
          voiceRoom.signals.push({ v: ++signalSeq, from: u, to: target, fromSession, toSession, ...meta, kind, value });
        } else if (kind === 'ice') {
          if (typeof value?.candidate !== 'string' || value.candidate.length > 1800 || JSON.stringify(value).length > 2200) {
            fail(400, 'Invalid voice connection update.');
          }
          voiceRoom.signals.push({ v: ++signalSeq, from: u, to: target, fromSession, toSession, ...meta, kind: 'ice', value });
        } else if (kind === 'ice-batch') {
          if (!Array.isArray(value) || value.length === 0 || value.length > 48) {
            fail(400, 'Invalid voice ICE batch.');
          }
          const valid = [];
          for (const item of value) {
            if (typeof item?.candidate !== 'string' || item.candidate.length > 1800 || JSON.stringify(item).length > 2200) {
              fail(400, 'Invalid voice connection update.');
            }
            valid.push(item);
          }
          for (const item of valid) {
            voiceRoom.signals.push({ v: ++signalSeq, from: u, to: target, fromSession, toSession, ...meta, kind: 'ice', value: item });
          }
        } else if (kind === 'restart' || kind === 'reset') {
          if (kind === 'reset') {
            // Clear stale pairwise descriptions/ICE so the rebuilt RTCPeerConnection starts completely clean.
            voiceRoom.signals = voiceRoom.signals.filter(s => !(
              (s.from === u && s.to === target) || (s.from === target && s.to === u)
            ));
          } else {
            voiceRoom.signals = voiceRoom.signals.filter(s => !(s.from === u && s.to === target && s.kind === 'restart'));
          }
          voiceRoom.signals.push({ v: ++signalSeq, from: u, to: target, fromSession, toSession, ...meta, kind, value: { at: Date.now() } });
        } else fail(400, 'Invalid voice signal.');
        trimVoiceSignals();
        wakeUser(target);
        trackVoiceTimeout();
        return json(200, { ok: true, v: signalSeq });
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

    if (path === 'call/resume') {
      const convType = (await getConvType?.()) || 'dm';
      if (convType === 'group') fail(400, 'Group chats use joinable voice rooms.');
      if (ended?.id === data.id && (ended.reason === 'ended' || ended.reason === 'declined')) {
        fail(409, 'This call has ended.');
      }
      const now = Date.now();
      if (active) {
        if (active.id !== data.id) fail(409, 'Another call is in progress in this chat.');
        if (u !== active.from && u !== active.to) fail(403, 'You are not in this call.');
        active.clients[u] = data.client;
        active.renegotiate[u] = true;
        active.seen[u] = now;
        if (active.phase !== 'connected') active.phase = 'connected';
        active.connectedAt ??= (typeof data.startedAt === 'number' && data.startedAt > 0 && data.startedAt <= now) ? data.startedAt : now;
        trackTimeout();
        signal();
        return json(200, { resumed: true, id: active.id });
      }
      const members = (await getMembers?.()) || [];
      const from = typeof data.from === 'string' && members.includes(data.from) ? data.from : '';
      const to = typeof data.to === 'string' && members.includes(data.to) && data.to !== from ? data.to : '';
      if (!from || !to || (u !== from && u !== to)) fail(400, 'Cannot resume call for these participants.');
      if (ended?.id === data.id && ended.reason === 'disconnected') ended = null;
      const startedAt = typeof data.startedAt === 'number' && data.startedAt > now - 24 * 60 * 60 * 1000 && data.startedAt <= now
        ? data.startedAt
        : now;
      active = {
        id: data.id,
        from,
        to,
        invited: [to],
        declinedBy: [],
        clients: { [u]: data.client },
        renegotiate: { [from]: true, [to]: true },
        signals: [],
        signalCount: 0,
        phase: 'connected',
        until: now + heartbeatTime,
        connectedAt: startedAt,
        seen: { [from]: now, [to]: now },
        resumed: true
      };
      signal();
      trackTimeout();
      return json(200, { resumed: true, id: active.id });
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

    if (active.resumed && !active.clients[u] && (u === active.from || u === active.to)) {
      active.clients[u] = data.client;
      active.renegotiate[u] = true;
    }
    if (active.clients[u] !== data.client) fail(403, 'This device is not in the call.');
    touch(u, data.client);
    if (path === 'call/heartbeat') return json(200, { ok: true, restartAt: active.restartAt || 0 });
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
      if (now - (active.restartAt || 0) >= 2500) {
        active.restartAt = now;
        signal();
      }
      return json(200, { restartAt: active.restartAt });
    }
    if (path === 'call/signal') {
      const { kind, value } = data;
      const canRenegotiate = active.phase === 'connected' && Boolean(active.renegotiate?.[active.from] && active.renegotiate?.[active.to]);
      if (canRenegotiate && value?.type === kind && typeof value.sdp === 'string') {
        if (kind === 'offer' && u === active.restartOfferer && active.lastRestartOffer === value.sdp) return json(200, {});
        if (kind === 'answer' && u !== active.restartOfferer && active.lastRestartAnswer === value.sdp) return json(200, {});
      }
      if ((active.signalCount || 0) >= maxCallSignals) fail(429, 'Too many connection updates.');
      if (kind === 'offer' || kind === 'answer') {
        const validSdp = value?.type === kind && typeof value.sdp === 'string' && value.sdp.length <= 48000;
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
            // Original caller can always drive ICE restart; callee can also initiate fallback offer if caller hasn't responded.
            const isCaller = u === active.from;
            const calleeFallback = u === active.to && (!active.pendingRestart || now - (active.lastOfferAt || 0) >= 6000);
            if ((!isCaller && !calleeFallback) || now - (active.lastOfferAt || 0) < 1500) {
              fail(400, 'Invalid call description.');
            }
            active.lastOfferAt = now;
            active.pendingRestart = true;
            active.restartOfferer = u;
            active.restartAt = 0;
            active.lastRestartOffer = value.sdp;
            active.lastRestartAnswer = undefined;
            // Drop superseded previous offers/answers from the same sender so signal queue stays crisp.
            active.signals = active.signals.filter(s => !(s.from === u && s.kind === 'offer'));
          } else {
            const expectedAnswerer = active.restartOfferer ? (active.restartOfferer === active.from ? active.to : active.from) : active.to;
            if (u !== expectedAnswerer || !active.pendingRestart) fail(400, 'Invalid call description.');
            active.pendingRestart = false;
            active.lastRestartAnswer = value.sdp;
            active.signals = active.signals.filter(s => !(s.from === u && s.kind === 'answer'));
          }
        }
      } else if (kind === 'ice') {
        if (typeof value?.candidate !== 'string' || value.candidate.length > 1800 || JSON.stringify(value).length > 2200) {
          fail(400, 'Invalid call connection update.');
        }
      } else fail(400, 'Invalid call connection update.');

      active.signalCount = (active.signalCount || 0) + 1;
      active.signals.push({ v: version + 1, from: u, kind, value });
      if (active.signals.length > 192) {
        // Evict oldest ICE candidates first; never drop latest offer/answer.
        let overflow = active.signals.length - 192;
        const compacted = [];
        for (const s of active.signals) {
          if (overflow > 0 && s.kind === 'ice') { overflow--; continue; }
          compacted.push(s);
        }
        if (compacted.length > 192) compacted.splice(0, compacted.length - 192);
        active.signals = compacted;
      }
      signal();
      return json(200, {});
    }
    fail(404, 'Call action unavailable.');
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
