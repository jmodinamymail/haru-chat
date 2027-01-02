import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { createHaruServer } from './server.mjs';

const hexId = () => randomBytes(16).toString('hex');

async function startFixture() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'haru-test-'));
  const sentPushes = [];
  const fakeTransport = {
    configured: true,
    async send(device, data) {
      sentPushes.push({ to: device.user, data });
      return 'accepted';
    }
  };
  const server = createHaruServer({
    env: {
      HARU_DATA_DIR: dir,
      HARU_ADMIN_USERNAME: 'admin',
      HARU_ADMIN_PASSWORD: 'test-admin-password',
      HARU_SESSION_SECRET: 'test-session-secret-0123456789'
    },
    transport: fakeTransport
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  function client(cookie = '') {
    let jar = cookie;
    return {
      get cookie() { return jar; },
      async req(urlPath, body) {
        const res = await fetch(base + urlPath, {
          method: body !== undefined ? 'POST' : 'GET',
          headers: {
            ...(jar ? { Cookie: jar } : {}),
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {})
          },
          body: body !== undefined ? JSON.stringify(body) : undefined
        });
        const setCookie = res.headers.get('set-cookie');
        if (setCookie) jar = setCookie.split(';')[0];
        const text = await res.text();
        let data;
        try { data = JSON.parse(text); } catch { data = text; }
        return { status: res.status, data, headers: res.headers };
      }
    };
  }

  return {
    base,
    sentPushes,
    client,
    async close() {
      await new Promise(resolve => server.close(resolve));
      await new Promise(resolve => setTimeout(resolve, 40));
      await rm(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 80 });
    }
  };
}

test('Haru end-to-end: auth, invite codes, DMs, Group Chats, Chat, Group Voice Rooms, Calls, and no planner/wake-up', async () => {
  const fx = await startFixture();
  try {
    const anon = fx.client();
    const health = await anon.req('/healthz');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);
    assert.equal(health.data.app, 'haru');

    const unauth = await anon.req('/api/haru/conversations');
    assert.equal(unauth.status, 401);

    // Admin login & UID check
    const admin = fx.client();
    const loginRes = await admin.req('/api/haru/auth/login', { username: 'admin', password: 'test-admin-password' });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.role, 'admin');
    assert.match(loginRes.data.user.uid, /^\d{8}$/);

    // Invite code creation & validation
    const badReg = await fx.client().req('/api/haru/auth/register', {
      inviteCode: 'HARU-FAKE-0000', username: 'intruder', displayName: 'Intruder', password: 'password123'
    });
    assert.equal(badReg.status, 403);

    const inv1 = await admin.req('/api/haru/invites', { maxUses: 1, expiresInDays: 7, note: 'For Alex' });
    assert.equal(inv1.status, 201);
    const code1 = inv1.data.invite.code;
    assert.match(code1, /^HARU-[A-F0-9]{4}-[A-F0-9]{4}$/);

    // Alex registers with invite code & receives unique 8-digit UID
    const alex = fx.client();
    const regAlex = await alex.req('/api/haru/auth/register', {
      inviteCode: code1, username: 'alex', displayName: 'Alex Rivera', password: 'alex-password'
    });
    assert.equal(regAlex.status, 201);
    assert.equal(regAlex.data.user.username, 'alex');
    assert.match(regAlex.data.user.uid, /^\d{8}$/);
    assert.notEqual(regAlex.data.user.uid, loginRes.data.user.uid);

    // Exhausted invite code is rejected
    const reused = await fx.client().req('/api/haru/auth/register', {
      inviteCode: code1, username: 'sam', displayName: 'Sam', password: 'sam-password'
    });
    assert.equal(reused.status, 403);

    // Non-admin cannot create invite codes
    const forbiddenInv = await alex.req('/api/haru/invites', { maxUses: 5 });
    assert.equal(forbiddenInv.status, 403);

    // Revoked invite code is rejected
    const invRev = await admin.req('/api/haru/invites', { maxUses: 2 });
    await admin.req('/api/haru/invites/revoke', { code: invRev.data.invite.code });
    const revAttempt = await fx.client().req('/api/haru/auth/register', {
      inviteCode: invRev.data.invite.code, username: 'sam', displayName: 'Sam', password: 'sam-password'
    });
    assert.equal(revAttempt.status, 403);

    // Valid invite for Sam & Jordan
    const inv2 = await admin.req('/api/haru/invites', { maxUses: 2 });
    const sam = fx.client();
    const regSam = await sam.req('/api/haru/auth/register', {
      inviteCode: inv2.data.invite.code, username: 'sam', displayName: 'Sam Chen', password: 'sam-password'
    });
    assert.equal(regSam.status, 201);
    const jordan = fx.client();
    await jordan.req('/api/haru/auth/register', {
      inviteCode: inv2.data.invite.code, username: 'jordan', displayName: 'Jordan', password: 'jordan-password'
    });

    // DM before becoming friends is blocked (403)
    const blockedDm = await admin.req('/api/haru/conversations/dm', { target: 'alex' });
    assert.equal(blockedDm.status, 403);

    // Add friends by 8-digit UID (admin -> alex, admin -> sam) & accept
    const freqAlex = await admin.req('/api/haru/friends/request', { uid: regAlex.data.user.uid });
    assert.equal(freqAlex.status, 200);
    assert.equal(freqAlex.data.sent, true);
    const alexFriendsBefore = await alex.req('/api/haru/friends');
    assert.equal(alexFriendsBefore.data.incoming.length, 1);
    const accAlex = await alex.req('/api/haru/friends/respond', {
      from: 'admin',
      accept: true
    });
    assert.equal(accAlex.status, 200);
    assert.equal(accAlex.data.accepted, true);

    // Add sam by UID and accept
    const freqSam = await admin.req('/api/haru/friends/request', { uid: regSam.data.user.uid });
    assert.equal(freqSam.status, 200);
    assert.equal(freqSam.data.sent, true);
    await sam.req('/api/haru/friends/respond', {
      from: 'admin',
      accept: true
    });

    // Profile & account settings update (displayName + bio + password change)
    const profEdit = await alex.req('/api/haru/account', {
      displayName: 'Alex R.',
      bio: 'Navy blue mode',
      currentPassword: 'alex-password',
      newPassword: 'alex-password-2'
    });
    assert.equal(profEdit.status, 200);
    assert.equal(profEdit.data.user.displayName, 'Alex R.');
    assert.equal(profEdit.data.user.bio, 'Navy blue mode');
    const alexRelogin = await fx.client().req('/api/haru/auth/login', { username: 'alex', password: 'alex-password-2' });
    assert.equal(alexRelogin.status, 200);

    // 1-on-1 DM creation & deduplication (now succeeds as friends!)
    const dm1 = await admin.req('/api/haru/conversations/dm', { target: 'alex' });
    assert.equal(dm1.status, 200);
    const dm2 = await alex.req('/api/haru/conversations/dm', { target: 'admin' });
    assert.equal(dm2.data.conversation.id, dm1.data.conversation.id);
    const dmId = dm1.data.conversation.id;

    // Non-member (sam) cannot read admin<->alex DM
    const dmLeak = await sam.req(`/api/haru/c/${dmId}/feed`);
    assert.equal(dmLeak.status, 404);

    // Group Chat creation (admin, alex, sam)
    const grp = await admin.req('/api/haru/conversations/group', { name: 'Weekend Crew', members: ['alex', 'sam'] });
    assert.equal(grp.status, 201);
    const grpId = grp.data.conversation.id;
    assert.deepEqual(grp.data.conversation.members.sort(), ['admin', 'alex', 'sam']);

    // Non-member (jordan) cannot read group chat
    assert.equal((await jordan.req(`/api/haru/c/${grpId}/feed`)).status, 404);

    // Send message in Group Chat & check multi-member unread + reactions + edit + pin + search
    const sent = await admin.req(`/api/haru/c/${grpId}/send`, { nonce: hexId(), text: 'Hey crew check https://example.com tonight!' });
    assert.equal(sent.status, 200);
    const msgId = sent.data.id;

    // Both alex and sam see 1 unread; alex reading clears alex's unread without clearing sam's!
    assert.equal((await alex.req(`/api/haru/c/${grpId}/badge`)).data.unread, 1);
    assert.equal((await sam.req(`/api/haru/c/${grpId}/badge`)).data.unread, 1);
    await alex.req(`/api/haru/c/${grpId}/receipt`, { ids: [msgId], read: true });
    assert.equal((await alex.req(`/api/haru/c/${grpId}/badge`)).data.unread, 0);
    assert.equal((await sam.req(`/api/haru/c/${grpId}/badge`)).data.unread, 1);

    // Multi-user reactions & pins & search
    assert.equal((await alex.req(`/api/haru/c/${grpId}/react`, { id: msgId, emoji: '🔥' })).status, 200);
    assert.equal((await sam.req(`/api/haru/c/${grpId}/react`, { id: msgId, emoji: '❤️' })).status, 200);
    assert.equal((await alex.req(`/api/haru/c/${grpId}/pin`, { id: msgId, pinned: true })).status, 200);
    const searchRes = await sam.req(`/api/haru/c/${grpId}/search?filter=links`);
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.data.results.length, 1);
    assert.equal(searchRes.data.results[0].id, msgId);

    // Wake-up endpoints are completely stripped (404)
    const wakeRes = await admin.req(`/api/haru/c/${dmId}/wake`, { nonce: hexId(), sentAt: Date.now() });
    assert.equal(wakeRes.status, 404);

    // Global animated GIF profile picture shared across rooms
    const gifHeader = Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00\x3b', 'binary').toString('base64');
    const profRes = await alex.req('/api/haru/profile', { type: 'image/gif', data: gifHeader });
    assert.equal(profRes.status, 200);
    assert.equal(profRes.data.type, 'image/gif');
    const dmProf = await admin.req(`/api/haru/c/${dmId}/profiles`);
    assert.equal(dmProf.data.profiles.alex, profRes.data.revision);
    const grpProf = await sam.req(`/api/haru/c/${grpId}/profiles`);
    assert.equal(grpProf.data.profiles.alex, profRes.data.revision);

    // Calendar & Planner endpoints are completely removed (404)
    assert.equal((await admin.req(`/api/haru/c/${grpId}/planner`)).status, 404);
    assert.equal((await admin.req(`/api/haru/c/${grpId}/planner/event`, { title: 'Nope', startDate: '2026-12-30' })).status, 404);

    // 1-on-1 DM Ringing Voice Call (admin rings alex, alex answers, signal, heartbeat, end)
    const dmCallId = hexId(), dmAdminClient = hexId(), dmAlexClient = hexId();
    assert.equal((await admin.req(`/api/haru/c/${dmId}/call/start`, { id: dmCallId, client: dmAdminClient, renegotiate: true })).status, 200);
    assert.equal((await alex.req(`/api/haru/c/${dmId}/call/answer`, { id: dmCallId, client: dmAlexClient, renegotiate: true })).status, 200);
    assert.equal((await admin.req(`/api/haru/c/${dmId}/call/signal`, { id: dmCallId, client: dmAdminClient, kind: 'offer', value: { type: 'offer', sdp: 'v=0\r\n' } })).status, 200);
    assert.equal((await alex.req(`/api/haru/c/${dmId}/call/signal`, { id: dmCallId, client: dmAlexClient, kind: 'answer', value: { type: 'answer', sdp: 'v=0\r\n' } })).status, 200);
    assert.equal((await alex.req(`/api/haru/c/${dmId}/call/connected`, { id: dmCallId, client: dmAlexClient })).status, 200);
    assert.equal((await admin.req(`/api/haru/c/${dmId}/call/heartbeat`, { id: dmCallId, client: dmAdminClient })).status, 200);
    assert.equal((await alex.req(`/api/haru/c/${dmId}/call/heartbeat`, { id: dmCallId, client: dmAlexClient })).status, 200);
    assert.equal((await admin.req(`/api/haru/c/${dmId}/call/end`, { id: dmCallId, client: dmAdminClient })).status, 200);

    // Group Chat uses joinable Voice Room (NOT ringing!)
    const grpAdminClient = hexId(), grpSamClient = hexId(), grpAlexClient = hexId();
    // Old ring-style call/start is rejected on group chats
    assert.equal((await admin.req(`/api/haru/c/${grpId}/call/start`, { id: hexId(), client: grpAdminClient })).status, 400);

    // Admin joins alone and waits for others (no ringing!)
    const join1 = await admin.req(`/api/haru/c/${grpId}/call/voice/join`, { client: grpAdminClient, muted: false });
    assert.equal(join1.status, 200);
    const voiceRoomId = join1.data.voiceRoom.id;
    assert.equal(join1.data.voiceRoom.participants.length, 1);
    assert.equal(join1.data.voiceRoom.joined, true);

    // Sam sees active voice lounge in group conversations list & feed without ringing
    const samConvs = await sam.req('/api/haru/conversations');
    const samGrp = samConvs.data.conversations.find(c => c.id === grpId);
    assert.equal(samGrp.ringing, null);
    assert.equal(samGrp.voice?.count, 1);

    // Sam and Alex drop in to join Admin; targeted pairwise WebRTC signaling works
    const join2 = await sam.req(`/api/haru/c/${grpId}/call/voice/join`, { client: grpSamClient, muted: false });
    assert.equal(join2.status, 200);
    assert.equal(join2.data.voiceRoom.participants.length, 2);
    const join3 = await alex.req(`/api/haru/c/${grpId}/call/voice/join`, { client: grpAlexClient, muted: true });
    assert.equal(join3.status, 200);
    assert.equal(join3.data.voiceRoom.participants.length, 3);
    assert.equal((await admin.req(`/api/haru/c/${grpId}/call/voice/signal`, { id: voiceRoomId, client: grpAdminClient, to: 'sam', kind: 'offer', value: { type: 'offer', sdp: 'v=0\r\n' } })).status, 200);
    assert.equal((await sam.req(`/api/haru/c/${grpId}/call/voice/signal`, { id: voiceRoomId, client: grpSamClient, to: 'admin', kind: 'answer', value: { type: 'answer', sdp: 'v=0\r\n' } })).status, 200);
    assert.equal((await admin.req(`/api/haru/c/${grpId}/call/voice/heartbeat`, { client: grpAdminClient })).status, 200);
    assert.equal((await admin.req(`/api/haru/c/${grpId}/call/voice/state`, { client: grpAdminClient, muted: true })).status, 200);

    // Sam leaves -> room stays open for Admin & Alex!
    assert.equal((await sam.req(`/api/haru/c/${grpId}/call/voice/leave`, { client: grpSamClient })).status, 200);
    const midFeed = await admin.req(`/api/haru/c/${grpId}/call/feed?client=${grpAdminClient}`);
    assert.equal(midFeed.data.voiceRoom.participants.length, 2);

    // Everyone leaves -> room closes cleanly
    assert.equal((await alex.req(`/api/haru/c/${grpId}/call/voice/leave`, { client: grpAlexClient })).status, 200);
    assert.equal((await admin.req(`/api/haru/c/${grpId}/call/voice/leave`, { client: grpAdminClient })).status, 200);
    const afterLeave = await sam.req(`/api/haru/c/${grpId}/call/feed?client=${grpSamClient}`);
    assert.equal(afterLeave.data.voiceRoom, null);

    // Wait briefly for DM call summary commit and verify it's in the DM feed
    await new Promise(r => setTimeout(r, 80));
    const dmFeed = await alex.req(`/api/haru/c/${dmId}/feed`);
    assert.ok(dmFeed.data.messages.some(m => m.call?.outcome === 'completed'));

    // Admin 1-max Imaginary UI Preview Conversation & simulated partner controls
    const nonAdminPrev = await alex.req('/api/haru/conversations/preview', { partnerName: 'Sneaky' });
    assert.equal(nonAdminPrev.status, 403);

    const prevCreate = await admin.req('/api/haru/conversations/preview', { partnerName: 'UI Muse' });
    assert.equal(prevCreate.status, 201);
    const prevId = prevCreate.data.conversation.id;
    assert.equal(prevCreate.data.conversation.type, 'preview');

    // Enforces 1 max preview conversation per admin
    const secondPrev = await admin.req('/api/haru/conversations/preview', { partnerName: 'Second' });
    assert.equal(secondPrev.status, 409);

    // Admin sends message, simulates typing, simulated partner reply, seen receipt, and reaction
    const adminMsg = await admin.req(`/api/haru/c/${prevId}/send`, { nonce: hexId(), text: 'Testing outgoing bubble' });
    assert.equal(adminMsg.status, 200);
    assert.equal((await admin.req(`/api/haru/c/${prevId}/preview-typing`, { typing: true })).status, 200);
    const botReply = await admin.req(`/api/haru/c/${prevId}/preview-send`, { nonce: hexId(), text: 'Simulated incoming bubble!' });
    assert.equal(botReply.status, 200);
    assert.equal(botReply.data.message.from, 'preview_bot');
    assert.equal((await admin.req(`/api/haru/c/${prevId}/preview-read`, { through: Date.now() })).status, 200);
    assert.equal((await admin.req(`/api/haru/c/${prevId}/preview-react`, { id: adminMsg.data.id, emoji: '❤️' })).status, 200);
    assert.equal((await admin.req('/api/haru/conversations/preview/rename', { convId: prevId, partnerName: 'Navy Muse' })).status, 200);

    const prevFeed = await admin.req(`/api/haru/c/${prevId}/feed`);
    assert.equal(prevFeed.status, 200);
    assert.equal(prevFeed.data.isPreview, true);
    assert.equal(prevFeed.data.convTitle, 'Navy Muse');
    assert.ok(prevFeed.data.messages.some(m => m.from === 'preview_bot' && m.text === 'Simulated incoming bubble!'));
    const reactedAdmin = prevFeed.data.messages.find(m => m.id === adminMsg.data.id);
    assert.equal(reactedAdmin.reactions?.preview_bot, '❤️');
    assert.equal(reactedAdmin.read, true);

    // Delete preview conversation -> admin can create a fresh one again
    assert.equal((await admin.req('/api/haru/conversations/preview/delete', { convId: prevId })).status, 200);
    const prevRecreate = await admin.req('/api/haru/conversations/preview', { partnerName: 'Fresh Preview' });
    assert.equal(prevRecreate.status, 201);
  } finally {
    await fx.close();
  }
});

test('Multi-peer group voice room: 8-user mesh signaling, ICE batching, voiceAfter cursor, session reconnect & restart', async () => {
  const fx = await startFixture();
  try {
    const admin = fx.client();
    assert.equal((await admin.req('/api/haru/auth/login', { username: 'admin', password: 'test-admin-password' })).status, 200);

    // Create 7 more members -> 8 total users (28 pairwise mesh links!)
    const inv = await admin.req('/api/haru/invites', { maxUses: 8 });
    const names = ['dana', 'ian', 'jambo', 'kai', 'lena', 'miko', 'yoraux'];
    const clients = { admin };
    for (const u of names) {
      const c = fx.client();
      const reg = await c.req('/api/haru/auth/register', {
        inviteCode: inv.data.invite.code,
        username: u,
        displayName: u,
        password: u + '-password'
      });
      assert.equal(reg.status, 201);
      // Become friends with admin so admin can add everyone to the group
      assert.equal((await admin.req('/api/haru/friends/request', { uid: reg.data.user.uid })).status, 200);
      assert.equal((await c.req('/api/haru/friends/respond', { from: 'admin', accept: true })).status, 200);
      clients[u] = c;
    }

    const grp = await admin.req('/api/haru/conversations/group', { name: 'Squad Eight', members: names });
    assert.equal(grp.status, 201);
    const grpId = grp.data.conversation.id;

    // Verify default ICE config provides multiple resilient STUN endpoints
    const cfg = await admin.req(`/api/haru/c/${grpId}/call/config`);
    assert.equal(cfg.status, 200);
    assert.ok(Array.isArray(cfg.data.iceServers) && cfg.data.iceServers.length >= 2);

    const allUsers = ['admin', ...names];
    const clientIds = Object.fromEntries(allUsers.map(u => [u, hexId()]));
    const sessions = {};
    let roomId = '';
    let roomEpoch = '';

    // 7 users join first
    for (const u of ['admin', 'dana', 'jambo', 'kai', 'lena', 'miko', 'yoraux']) {
      const j = await clients[u].req(`/api/haru/c/${grpId}/call/voice/join`, { client: clientIds[u], muted: false });
      assert.equal(j.status, 200);
      roomId = j.data.voiceRoom.id;
      roomEpoch = j.data.epoch;
      sessions[u] = j.data.voiceRoom.selfSession;
      assert.ok(sessions[u] && sessions[u].length >= 8);
    }

    // 8th user (ian) joins; existing users immediately send offers + batched ICE BEFORE ian polls!
    const ianJoin = await clients.ian.req(`/api/haru/c/${grpId}/call/voice/join`, { client: clientIds.ian, muted: false });
    assert.equal(ianJoin.status, 200);
    assert.equal(ianJoin.data.voiceRoom.participants.length, 8);
    sessions.ian = ianJoin.data.voiceRoom.selfSession;

    // All 7 other peers exchange offers/answers + 10-candidate ice-batch across the 8-user mesh!
    const offerersToIan = ['admin', 'dana'];
    for (const offerer of offerersToIan) {
      const off = await clients[offerer].req(`/api/haru/c/${grpId}/call/voice/signal`, {
        id: roomId, client: clientIds[offerer], to: 'ian', toSession: sessions.ian,
        kind: 'offer', value: { type: 'offer', sdp: 'v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\n' }
      });
      assert.equal(off.status, 200);
      const batch = Array.from({ length: 10 }, (_, idx) => ({ candidate: `candidate:${idx} 1 udp 2122260223 192.168.1.${idx + 2} 5000${idx} typ host`, sdpMid: '0', sdpMLineIndex: 0 }));
      const iceRes = await clients[offerer].req(`/api/haru/c/${grpId}/call/voice/signal`, {
        id: roomId, client: clientIds[offerer], to: 'ian', toSession: sessions.ian,
        kind: 'ice-batch', value: batch
      });
      assert.equal(iceRes.status, 200);
    }
    // Ian sends offers + ice-batch to all 5 lexicographically-greater peers (jambo, kai, lena, miko, yoraux)
    for (const target of ['jambo', 'kai', 'lena', 'miko', 'yoraux']) {
      assert.equal((await clients.ian.req(`/api/haru/c/${grpId}/call/voice/signal`, {
        id: roomId, client: clientIds.ian, to: target, toSession: sessions[target],
        kind: 'offer', value: { type: 'offer', sdp: 'v=0\r\no=- 2 2 IN IP4 127.0.0.1\r\n' }
      })).status, 200);
      const batch = Array.from({ length: 8 }, (_, idx) => ({ candidate: `candidate:${idx} 1 udp 2122260223 10.0.0.${idx + 2} 5100${idx} typ host`, sdpMid: '0', sdpMLineIndex: 0 }));
      assert.equal((await clients.ian.req(`/api/haru/c/${grpId}/call/voice/signal`, {
        id: roomId, client: clientIds.ian, to: target, toSession: sessions[target],
        kind: 'ice-batch', value: batch
      })).status, 200);
    }

    // Even if ian's outer `after` was already at latest version, `voiceAfter=-1` delivers EVERY offer + ALL 20 batched ICE candidates with strictly increasing `v`!
    const ianFeed = await clients.ian.req(`/api/haru/c/${grpId}/call/feed?client=${clientIds.ian}&epoch=${roomEpoch}&after=999999&voiceAfter=-1&wait=1`);
    assert.equal(ianFeed.status, 200);
    const ianSignals = ianFeed.data.voiceRoom.signals;
    assert.equal(ianSignals.filter(s => s.kind === 'offer').length, 2);
    assert.equal(ianSignals.filter(s => s.kind === 'ice').length, 20);
    for (let i = 1; i < ianSignals.length; i++) {
      assert.ok(ianSignals[i].v > ianSignals[i - 1].v, 'Signal versions must strictly increase');
    }

    // Verify all 5 targets received ian's offer + all 8 ICE candidates
    for (const target of ['jambo', 'kai', 'lena', 'miko', 'yoraux']) {
      const tf = await clients[target].req(`/api/haru/c/${grpId}/call/feed?client=${clientIds[target]}&epoch=${roomEpoch}&after=-1&voiceAfter=-1`);
      assert.equal(tf.status, 200);
      assert.equal(tf.data.voiceRoom.signals.filter(s => s.from === 'ian' && s.kind === 'offer').length, 1);
      assert.equal(tf.data.voiceRoom.signals.filter(s => s.from === 'ian' && s.kind === 'ice').length, 8);
    }

    // Restart signal from ian (polite) to dana (impolite) succeeds and is delivered to dana
    const restartRes = await clients.ian.req(`/api/haru/c/${grpId}/call/voice/signal`, {
      id: roomId, client: clientIds.ian, to: 'dana', toSession: sessions.dana, kind: 'restart', value: {}
    });
    assert.equal(restartRes.status, 200);
    const danaFeed = await clients.dana.req(`/api/haru/c/${grpId}/call/feed?client=${clientIds.dana}&epoch=${roomEpoch}&after=-1&voiceAfter=-1`);
    assert.ok(danaFeed.data.voiceRoom.signals.some(s => s.from === 'ian' && s.kind === 'restart'));

    // Bilateral reset signal with pcGen clears stale pairwise signals and delivers reset cleanly
    const resetRes = await clients.ian.req(`/api/haru/c/${grpId}/call/voice/signal`, {
      id: roomId, client: clientIds.ian, to: 'dana', toSession: sessions.dana, pcGen: 2, kind: 'reset', value: { at: Date.now() }
    });
    assert.equal(resetRes.status, 200);
    const danaAfterReset = await clients.dana.req(`/api/haru/c/${grpId}/call/feed?client=${clientIds.dana}&epoch=${roomEpoch}&after=-1&voiceAfter=-1`);
    const danaResetSig = danaAfterReset.data.voiceRoom.signals.find(s => s.from === 'ian' && s.kind === 'reset');
    assert.ok(danaResetSig, 'dana should receive reset signal');
    assert.equal(danaResetSig.pcGen, 2);
    assert.equal(danaAfterReset.data.voiceRoom.signals.filter(s => s.from === 'ian' && s.kind === 'restart').length, 0, 'stale pairwise signals must be purged on reset');

    // Reconnect scenario: ian refreshes tab (brand new client ID) -> new session token, stale toSession rejected with 409!
    const oldIanSession = sessions.ian;
    clientIds.ian = hexId();
    const ianRejoin = await clients.ian.req(`/api/haru/c/${grpId}/call/voice/join`, { client: clientIds.ian, muted: false });
    assert.equal(ianRejoin.status, 200);
    assert.notEqual(ianRejoin.data.voiceRoom.selfSession, oldIanSession);
    const staleSend = await clients.dana.req(`/api/haru/c/${grpId}/call/voice/signal`, {
      id: roomId, client: clientIds.dana, to: 'ian', toSession: oldIanSession,
      kind: 'offer', value: { type: 'offer', sdp: 'v=0\r\n' }
    });
    assert.equal(staleSend.status, 409);

    // Clean up all 8 participants
    for (const u of allUsers) {
      assert.equal((await clients[u].req(`/api/haru/c/${grpId}/call/voice/leave`, { client: clientIds[u] })).status, 200);
    }
    const closed = await admin.req(`/api/haru/c/${grpId}/call/feed?client=${clientIds.admin}`);
    assert.equal(closed.data.voiceRoom, null);
  } finally {
    await fx.close();
  }
});

test('Dynamic Cloudflare TURN resolver caches fresh credentials and falls back safely to STUN', async () => {
  const { createIceResolver } = await import('./server.mjs');
  let fetchCalls = 0;
  const fakeFetch = async (url, init) => {
    fetchCalls++;
    assert.match(String(url), /rtc\.live\.cloudflare\.com\/v1\/turn\/keys\/cf-key-123\/credentials\/generate-ice-servers$/);
    assert.equal(init.headers.Authorization, 'Bearer cf-secret-token');
    return new Response(JSON.stringify({
      iceServers: { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:5349?transport=tcp'], username: 'u1', credential: 'p1' }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const resolve = createIceResolver({
    ICE_SERVERS_JSON: JSON.stringify([{ urls: 'turn:stale.example.com:3478', username: 'old', credential: 'old' }]),
    CLOUDFLARE_TURN_TOKEN_ID: 'cf-key-123',
    CLOUDFLARE_TURN_API_TOKEN: 'cf-secret-token'
  }, fakeFetch);
  const first = await resolve();
  const second = await resolve();
  assert.equal(fetchCalls, 1, 'TURN credentials must be cached across simultaneous joins');
  assert.ok(first.some(s => String(s.urls).includes('turn.cloudflare.com')), 'Dynamic Cloudflare TURN should take priority over static JSON');
  assert.deepEqual(first, second);
});

test('Voice bitrate policy: 128 kbps group rooms & admin-controlled 256/384 kbps DM grants/revokes', async () => {
  const fx = await startFixture();
  try {
    const admin = fx.client();
    const adminLogin = await admin.req('/api/haru/auth/login', { username: 'admin', password: 'test-admin-password' });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.data.user.hdVoice256, true);
    assert.equal(adminLogin.data.user.hdVoice384, true);
    assert.equal(adminLogin.data.user.dmMaxAudioKbps, 384);

    const inv = await admin.req('/api/haru/invites', { maxUses: 4 });
    const code = inv.data.invite.code;
    const alex = fx.client();
    const sam = fx.client();
    const regAlex = await alex.req('/api/haru/auth/register', { inviteCode: code, username: 'alex', displayName: 'Alex', password: 'alex-password' });
    const regSam = await sam.req('/api/haru/auth/register', { inviteCode: code, username: 'sam', displayName: 'Sam', password: 'sam-password' });
    assert.equal(regAlex.status, 201);
    assert.equal(regSam.status, 201);
    assert.equal(regAlex.data.user.hdVoice256, false);
    assert.equal(regAlex.data.user.hdVoice384, false);
    assert.equal(regAlex.data.user.dmMaxAudioKbps, 128);

    // Connect friendships
    for (const [a, b, aName, bUid] of [
      [admin, alex, 'admin', regAlex.data.user.uid],
      [admin, sam, 'admin', regSam.data.user.uid],
      [alex, sam, 'alex', regSam.data.user.uid]
    ]) {
      assert.equal((await a.req('/api/haru/friends/request', { uid: bUid })).status, 200);
      assert.equal((await b.req('/api/haru/friends/respond', { from: aName, accept: true })).status, 200);
    }

    const dmAdminAlex = (await admin.req('/api/haru/conversations/dm', { target: 'alex' })).data.conversation.id;
    const dmAlexSam = (await alex.req('/api/haru/conversations/dm', { target: 'sam' })).data.conversation.id;
    const grpId = (await admin.req('/api/haru/conversations/group', { name: 'Bitrate Squad', members: ['alex', 'sam'] })).data.conversation.id;

    // 1. Group voice room voice is 128 kbps for everyone; admin's 1440p tier grants 256 kbps screen-share audio
    const grpAdminCfg = await admin.req(`/api/haru/c/${grpId}/call/config`);
    assert.equal(grpAdminCfg.status, 200);
    assert.deepEqual(grpAdminCfg.data.audioPolicy, {
      scope: 'group', sendMaxKbps: 128, recvMaxKbps: 128, hdVoice256: false, hdVoice384: false,
      screenAudioSendMaxKbps: 256, screenAudioRecvMaxKbps: 256, hdScreenAudio256: true
    });

    // 2. DM: admin has 384 kbps by default; non-granted peer sends 128 kbps and receives up to 384 kbps so admin isn't throttled
    const dmAdminCfg = await admin.req(`/api/haru/c/${dmAdminAlex}/call/config`);
    assert.deepEqual(dmAdminCfg.data.audioPolicy, {
      scope: 'dm', sendMaxKbps: 384, recvMaxKbps: 384, hdVoice256: true, hdVoice384: true,
      screenAudioSendMaxKbps: 256, screenAudioRecvMaxKbps: 256, hdScreenAudio256: true
    });
    const dmAlexWithAdminCfg = await alex.req(`/api/haru/c/${dmAdminAlex}/call/config`);
    assert.deepEqual(dmAlexWithAdminCfg.data.audioPolicy, {
      scope: 'dm', sendMaxKbps: 128, recvMaxKbps: 384, hdVoice256: false, hdVoice384: false,
      screenAudioSendMaxKbps: 128, screenAudioRecvMaxKbps: 256, hdScreenAudio256: false
    });

    // 3. DM between two standard members stays 128 kbps both ways
    const dmAlexSamBefore = await alex.req(`/api/haru/c/${dmAlexSam}/call/config`);
    assert.deepEqual(dmAlexSamBefore.data.audioPolicy, {
      scope: 'dm', sendMaxKbps: 128, recvMaxKbps: 128, hdVoice256: false, hdVoice384: false,
      screenAudioSendMaxKbps: 128, screenAudioRecvMaxKbps: 128, hdScreenAudio256: false
    });

    // 4. Non-admin cannot grant/revoke; admin cannot downgrade own default; invalid bitrates rejected
    assert.equal((await alex.req('/api/haru/admin/users/voice-bitrate', { target: 'sam', bitrate: 256 })).status, 403);
    assert.equal((await admin.req('/api/haru/admin/users/voice-bitrate', { target: 'admin', bitrate: 256 })).status, 403);
    assert.equal((await admin.req('/api/haru/admin/users/voice-bitrate', { target: 'admin', enabled: false })).status, 403);
    assert.equal((await admin.req('/api/haru/admin/users/voice-bitrate', { target: 'alex', bitrate: 512 })).status, 400);

    // 5. Admin grants 256 kbps to alex -> DM unlocks 256 kbps for alex, Group voice stays 128 kbps!
    const grant256 = await admin.req('/api/haru/admin/users/voice-bitrate', { target: 'alex', bitrate: 256 });
    assert.equal(grant256.status, 200);
    assert.equal(grant256.data.user.hdVoice256, true);
    assert.equal(grant256.data.user.hdVoice384, false);
    assert.equal(grant256.data.user.dmMaxAudioKbps, 256);

    const dmAlexSam256 = await alex.req(`/api/haru/c/${dmAlexSam}/call/config`);
    assert.deepEqual(dmAlexSam256.data.audioPolicy, {
      scope: 'dm', sendMaxKbps: 256, recvMaxKbps: 256, hdVoice256: true, hdVoice384: false,
      screenAudioSendMaxKbps: 128, screenAudioRecvMaxKbps: 128, hdScreenAudio256: false
    });
    const dmSamWith256Alex = await sam.req(`/api/haru/c/${dmAlexSam}/call/config`);
    assert.deepEqual(dmSamWith256Alex.data.audioPolicy, {
      scope: 'dm', sendMaxKbps: 128, recvMaxKbps: 256, hdVoice256: false, hdVoice384: false,
      screenAudioSendMaxKbps: 128, screenAudioRecvMaxKbps: 128, hdScreenAudio256: false
    });
    const grpAlexGranted = await alex.req(`/api/haru/c/${grpId}/call/config`);
    assert.deepEqual(grpAlexGranted.data.audioPolicy, {
      scope: 'group', sendMaxKbps: 128, recvMaxKbps: 128, hdVoice256: false, hdVoice384: false,
      screenAudioSendMaxKbps: 128, screenAudioRecvMaxKbps: 256, hdScreenAudio256: false
    });

    // 6. Admin upgrades alex to 384 kbps Studio -> DM unlocks 384 kbps send/recv; sam receives 384 kbps; group stays 128 kbps!
    const grant384 = await admin.req('/api/haru/admin/users/voice-bitrate', { target: 'alex', bitrate: 384 });
    assert.equal(grant384.status, 200);
    assert.equal(grant384.data.user.hdVoice256, true);
    assert.equal(grant384.data.user.hdVoice384, true);
    assert.equal(grant384.data.user.dmMaxAudioKbps, 384);

    const dmAlexSam384 = await alex.req(`/api/haru/c/${dmAlexSam}/call/config`);
    assert.deepEqual(dmAlexSam384.data.audioPolicy, {
      scope: 'dm', sendMaxKbps: 384, recvMaxKbps: 384, hdVoice256: true, hdVoice384: true,
      screenAudioSendMaxKbps: 128, screenAudioRecvMaxKbps: 128, hdScreenAudio256: false
    });
    const dmSamWith384Alex = await sam.req(`/api/haru/c/${dmAlexSam}/call/config`);
    assert.deepEqual(dmSamWith384Alex.data.audioPolicy, {
      scope: 'dm', sendMaxKbps: 128, recvMaxKbps: 384, hdVoice256: false, hdVoice384: false,
      screenAudioSendMaxKbps: 128, screenAudioRecvMaxKbps: 128, hdScreenAudio256: false
    });
    const grpAlex384 = await alex.req(`/api/haru/c/${grpId}/call/config`);
    assert.equal(grpAlex384.data.audioPolicy.sendMaxKbps, 128);
    assert.equal(grpAlex384.data.audioPolicy.hdVoice384, false);

    // 7. Admin resets alex back to 128 kbps -> immediately drops back to 128 kbps in DMs
    const revokeRes = await admin.req('/api/haru/admin/users/voice-bitrate', { target: 'alex', bitrate: 128 });
    assert.equal(revokeRes.status, 200);
    assert.equal(revokeRes.data.user.hdVoice256, false);
    assert.equal(revokeRes.data.user.hdVoice384, false);
    assert.equal(revokeRes.data.user.dmMaxAudioKbps, 128);

    const dmAlexSamRevoked = await alex.req(`/api/haru/c/${dmAlexSam}/call/config`);
    assert.deepEqual(dmAlexSamRevoked.data.audioPolicy, {
      scope: 'dm', sendMaxKbps: 128, recvMaxKbps: 128, hdVoice256: false, hdVoice384: false,
      screenAudioSendMaxKbps: 128, screenAudioRecvMaxKbps: 128, hdScreenAudio256: false
    });
  } finally {
    await fx.close();
  }
});

test('Incoming call ringing: universal WAV tones and cross-room global SSE incoming-call + end alerts', async () => {
  const fx = await startFixture();
  try {
    // 1. Verify studio WAV ringtones and ringback are served with audio/wav MIME type
    for (const file of ['haru_chime.wav', 'haru_pulse.wav', 'ringback.wav']) {
      const r = await fetch(fx.base + '/media/calls/' + file);
      assert.equal(r.status, 200, `${file} must return 200`);
      assert.ok((r.headers.get('content-type') || '').includes('audio/wav'), `${file} must be audio/wav`);
      const buf = new Uint8Array(await r.arrayBuffer());
      assert.equal(String.fromCharCode(buf[0], buf[1], buf[2], buf[3]), 'RIFF', `${file} must be a valid RIFF WAV`);
    }

    // 2. Set up two users (admin + alex) and a DM
    const admin = fx.client();
    assert.equal((await admin.req('/api/haru/auth/login', { username: 'admin', password: 'test-admin-password' })).status, 200);
    const inv = await admin.req('/api/haru/invites', { maxUses: 2 });
    const alex = fx.client();
    const regAlex = await alex.req('/api/haru/auth/register', {
      inviteCode: inv.data.invite.code,
      username: 'alex',
      displayName: 'Alex',
      password: 'alex-password'
    });
    assert.equal(regAlex.status, 201);
    assert.equal((await admin.req('/api/haru/friends/request', { uid: regAlex.data.user.uid })).status, 200);
    assert.equal((await alex.req('/api/haru/friends/respond', { from: 'admin', accept: true })).status, 200);
    const dmId = (await admin.req('/api/haru/conversations/dm', { target: 'alex' })).data.conversation.id;

    // 3. Alex connects to global SSE (/api/haru/events) without opening the DM room feed
    const sseAbort = new AbortController();
    const events = [];
    const sseRes = await fetch(fx.base + '/api/haru/events', {
      headers: { Cookie: alex.cookie },
      signal: sseAbort.signal
    });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    let sseBuf = '';
    const pump = (async () => {
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          sseBuf += decoder.decode(value, { stream: true });
          const frames = sseBuf.split('\n\n');
          sseBuf = frames.pop() || '';
          for (const frame of frames) {
            const line = frame.split('\n').find(l => l.startsWith('data: '));
            if (line) {
              try { events.push(JSON.parse(line.slice(6))); } catch {}
            }
          }
        }
      } catch {}
    })();

    // Give SSE registration a brief moment
    await new Promise(r => setTimeout(r, 80));

    // 4. Admin starts a 1-on-1 call -> Alex MUST immediately receive incoming-call over global SSE
    const callId = hexId();
    const callerClient = hexId();
    const startRes = await admin.req(`/api/haru/c/${dmId}/call/start`, { id: callId, client: callerClient, renegotiate: true });
    assert.equal(startRes.status, 200);

    const waitForEvent = async (pred, timeoutMs = 2000) => {
      const endAt = Date.now() + timeoutMs;
      while (Date.now() < endAt) {
        const hit = events.find(pred);
        if (hit) return hit;
        await new Promise(r => setTimeout(r, 25));
      }
      return null;
    };

    const ringEvt = await waitForEvent(e => e.type === 'incoming-call' && e.call?.id === callId);
    assert.ok(ringEvt, 'Expected incoming-call event on global SSE stream');
    assert.equal(ringEvt.convId, dmId);
    assert.equal(ringEvt.call.from, 'admin');
    assert.equal(ringEvt.call.to, 'alex');
    assert.ok(ringEvt.call.until > ringEvt.call.serverNow);

    // 5. Admin cancels the call -> Alex MUST receive incoming-call-end so ringing stops immediately
    assert.equal((await admin.req(`/api/haru/c/${dmId}/call/end`, { id: callId, client: callerClient })).status, 200);
    const endEvt = await waitForEvent(e => e.type === 'incoming-call-end' && e.call?.id === callId);
    assert.ok(endEvt, 'Expected incoming-call-end event on global SSE stream');
    assert.equal(endEvt.convId, dmId);

    sseAbort.abort();
    await pump;
  } finally {
    await fx.close();
  }
});

test('Screen share quality policy: 144p-720p default for normal users, 144p-1440p default for admin & admin grants/revokes', async () => {
  const fx = await startFixture();
  try {
    const admin = fx.client();
    const adminLogin = await admin.req('/api/haru/auth/login', { username: 'admin', password: 'test-admin-password' });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.data.user.hdScreen1440, true);
    assert.equal(adminLogin.data.user.maxScreenHeight, 1440);

    const inv = await admin.req('/api/haru/invites', { maxUses: 4 });
    const code = inv.data.invite.code;
    const alex = fx.client();
    const sam = fx.client();
    const regAlex = await alex.req('/api/haru/auth/register', { inviteCode: code, username: 'alex', displayName: 'Alex', password: 'alex-password' });
    const regSam = await sam.req('/api/haru/auth/register', { inviteCode: code, username: 'sam', displayName: 'Sam', password: 'sam-password' });
    assert.equal(regAlex.status, 201);
    assert.equal(regSam.status, 201);
    assert.equal(regAlex.data.user.hdScreen1440, false);
    assert.equal(regAlex.data.user.maxScreenHeight, 720);

    assert.equal((await admin.req('/api/haru/friends/request', { uid: regAlex.data.user.uid })).status, 200);
    assert.equal((await alex.req('/api/haru/friends/respond', { from: 'admin', accept: true })).status, 200);
    assert.equal((await admin.req('/api/haru/friends/request', { uid: regSam.data.user.uid })).status, 200);
    assert.equal((await sam.req('/api/haru/friends/respond', { from: 'admin', accept: true })).status, 200);
    const grpId = (await admin.req('/api/haru/conversations/group', { name: 'Screen Squad', members: ['alex', 'sam'] })).data.conversation.id;
    const dmId = (await admin.req('/api/haru/conversations/dm', { target: 'alex' })).data.conversation.id;

    // 1. Admin gets 144p-1440p + 256 kbps screen audio by default in both DM & Group
    for (const cid of [dmId, grpId]) {
      const cfg = await admin.req(`/api/haru/c/${cid}/call/config`);
      assert.equal(cfg.status, 200);
      assert.deepEqual(cfg.data.screenPolicy, {
        hdScreen1440: true,
        minHeight: 144,
        maxHeight: 1440,
        screenAudioMaxKbps: 256,
        allowedHeights: [144, 240, 360, 480, 720, 1080, 1440]
      });
      assert.equal(cfg.data.audioPolicy.screenAudioSendMaxKbps, 256);
      assert.equal(cfg.data.audioPolicy.screenAudioRecvMaxKbps, 256);
      assert.equal(cfg.data.audioPolicy.hdScreenAudio256, true);
    }

    // 2. Normal user starts capped at 144p-720p (128 kbps screen audio send; 256 kbps recv since admin is in room)
    const alexBefore = await alex.req(`/api/haru/c/${grpId}/call/config`);
    assert.deepEqual(alexBefore.data.screenPolicy, {
      hdScreen1440: false,
      minHeight: 144,
      maxHeight: 720,
      screenAudioMaxKbps: 128,
      allowedHeights: [144, 240, 360, 480, 720]
    });
    assert.equal(alexBefore.data.audioPolicy.sendMaxKbps, 128);
    assert.equal(alexBefore.data.audioPolicy.screenAudioSendMaxKbps, 128);
    assert.equal(alexBefore.data.audioPolicy.screenAudioRecvMaxKbps, 256);
    assert.equal(alexBefore.data.audioPolicy.hdScreenAudio256, false);

    // 3. Non-admin cannot grant; admin cannot revoke own default
    assert.equal((await alex.req('/api/haru/admin/users/screen-quality', { target: 'sam', enabled: true })).status, 403);
    assert.equal((await admin.req('/api/haru/admin/users/screen-quality', { target: 'admin', enabled: false })).status, 403);

    // 4. Admin grants 1440p to alex -> immediately unlocks [144..1440] + 256 kbps screen audio across DM & group
    const grantRes = await admin.req('/api/haru/admin/users/screen-quality', { target: 'alex', enabled: true });
    assert.equal(grantRes.status, 200);
    assert.equal(grantRes.data.user.hdScreen1440, true);
    assert.equal(grantRes.data.user.maxScreenHeight, 1440);

    const alexGranted = await alex.req(`/api/haru/c/${grpId}/call/config`);
    assert.deepEqual(alexGranted.data.screenPolicy, {
      hdScreen1440: true,
      minHeight: 144,
      maxHeight: 1440,
      screenAudioMaxKbps: 256,
      allowedHeights: [144, 240, 360, 480, 720, 1080, 1440]
    });
    assert.equal(alexGranted.data.audioPolicy.sendMaxKbps, 128);
    assert.equal(alexGranted.data.audioPolicy.screenAudioSendMaxKbps, 256);
    assert.equal(alexGranted.data.audioPolicy.hdScreenAudio256, true);

    // 5. Sam stays at 720p & 128k screen audio send
    const samCfg = await sam.req(`/api/haru/c/${grpId}/call/config`);
    assert.equal(samCfg.data.screenPolicy.maxHeight, 720);
    assert.equal(samCfg.data.screenPolicy.screenAudioMaxKbps, 128);
    assert.equal(samCfg.data.audioPolicy.screenAudioSendMaxKbps, 128);

    // 6. Admin revokes 1440p from alex -> drops back to 144p-720p & 128k screen audio
    const revokeRes = await admin.req('/api/haru/admin/users/screen-quality', { target: 'alex', enabled: false });
    assert.equal(revokeRes.status, 200);
    assert.equal(revokeRes.data.user.hdScreen1440, false);
    assert.equal(revokeRes.data.user.maxScreenHeight, 720);

    const alexRevoked = await alex.req(`/api/haru/c/${dmId}/call/config`);
    assert.deepEqual(alexRevoked.data.screenPolicy, {
      hdScreen1440: false,
      minHeight: 144,
      maxHeight: 720,
      screenAudioMaxKbps: 128,
      allowedHeights: [144, 240, 360, 480, 720]
    });
    assert.equal(alexRevoked.data.audioPolicy.screenAudioSendMaxKbps, 128);
    assert.equal(alexRevoked.data.audioPolicy.hdScreenAudio256, false);
  } finally {
    await fx.close();
  }
});

test('Admin read-only chat mute blocks sending, editing, and reacting while keeping app browsing live', async () => {
  const fx = await startFixture();
  try {
    const admin = fx.client();
    const alex = fx.client();
    await admin.req('/api/haru/auth/login', { username: 'admin', password: 'test-admin-password' });
    const inv = await admin.req('/api/haru/invites', { maxUses: 2 });
    const regAlex = await alex.req('/api/haru/auth/register', {
      inviteCode: inv.data.invite.code,
      username: 'alex',
      displayName: 'Alex',
      password: 'alex-password'
    });
    assert.equal(regAlex.status, 201);
    await admin.req('/api/haru/friends/request', { uid: regAlex.data.user.uid });
    await alex.req('/api/haru/friends/respond', { from: 'admin', accept: true });
    const dmId = (await admin.req('/api/haru/conversations/dm', { target: 'alex' })).data.conversation.id;

    // Alex sends a message before mute
    const first = await alex.req(`/api/haru/c/${dmId}/send`, { text: 'Hello before mute', nonce: hexId() });
    assert.equal(first.status, 200);
    const msgId = first.data.message.id;

    // Non-admin cannot mute
    assert.equal((await alex.req('/api/haru/admin/users/moderate', { target: 'admin', action: 'mute' })).status, 403);

    // Admin mutes Alex temporarily (read-only)
    const muteRes = await admin.req('/api/haru/admin/users/moderate', {
      target: 'alex',
      action: 'mute',
      durationHours: 6,
      reason: 'Cooldown'
    });
    assert.equal(muteRes.status, 200);
    assert.equal(muteRes.data.user.chatMuted, true);
    assert.equal(muteRes.data.user.accountStatus, 'muted');

    // Alex stays signed in and can still read session, conversations, and chat feed!
    const sess = await alex.req('/api/haru/session');
    assert.equal(sess.status, 200);
    assert.equal(sess.data.signedIn, true);
    assert.equal(sess.data.user.chatMuted, true);
    const convs = await alex.req('/api/haru/conversations');
    assert.equal(convs.status, 200);
    const feed = await alex.req(`/api/haru/c/${dmId}/feed`);
    assert.equal(feed.status, 200);

    // Alex is blocked from sending, editing, and reacting
    const blockedSend = await alex.req(`/api/haru/c/${dmId}/send`, { text: 'Should be blocked', nonce: hexId() });
    assert.equal(blockedSend.status, 403);
    assert.match(blockedSend.data.error, /muted/i);

    const blockedEdit = await alex.req(`/api/haru/c/${dmId}/edit`, { id: msgId, text: 'Edited while muted' });
    assert.equal(blockedEdit.status, 403);

    const blockedReact = await alex.req(`/api/haru/c/${dmId}/react`, { id: msgId, emoji: '👍' });
    assert.equal(blockedReact.status, 403);

    // Admin unmutes Alex -> Alex can chat again immediately
    const unmuteRes = await admin.req('/api/haru/admin/users/moderate', { target: 'alex', action: 'unmute' });
    assert.equal(unmuteRes.status, 200);
    assert.equal(unmuteRes.data.user.chatMuted, false);
    assert.equal(unmuteRes.data.user.accountStatus, 'active');

    const afterSend = await alex.req(`/api/haru/c/${dmId}/send`, { text: 'Back online!', nonce: hexId() });
    assert.equal(afterSend.status, 200);
  } finally {
    await fx.close();
  }
});

test('Group photo upload, member access, non-member isolation, and removal', async () => {
  const fx = await startFixture();
  try {
    const admin = fx.client();
    const alex = fx.client();
    const outsider = fx.client();
    await admin.req('/api/haru/auth/login', { username: 'admin', password: 'test-admin-password' });
    const inv = await admin.req('/api/haru/invites', { maxUses: 3 });
    const regAlex = await alex.req('/api/haru/auth/register', {
      inviteCode: inv.data.invite.code,
      username: 'alex',
      displayName: 'Alex',
      password: 'alex-password'
    });
    const regOut = await outsider.req('/api/haru/auth/register', {
      inviteCode: inv.data.invite.code,
      username: 'outsider',
      displayName: 'Outsider',
      password: 'out-password'
    });
    await admin.req('/api/haru/friends/request', { uid: regAlex.data.user.uid });
    await alex.req('/api/haru/friends/respond', { from: 'admin', accept: true });
    const grpId = (await admin.req('/api/haru/conversations/group', { name: 'Photo Crew', members: ['alex'] })).data.conversation.id;

    // Minimal valid 1x1 JPEG bytes
    const tinyJpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
      0x00, 0x01, 0x00, 0x00, 0xff, 0xd9
    ]).toString('base64');

    // Outsider cannot upload
    assert.equal((await outsider.req('/api/haru/conversations/group-avatar', { convId: grpId, jpeg: tinyJpeg })).status, 404);

    // Member uploads group photo
    const up = await alex.req('/api/haru/conversations/group-avatar', { convId: grpId, jpeg: tinyJpeg });
    assert.equal(up.status, 200);
    assert.match(up.data.revision, /^[a-f0-9]{32}$/);

    // Appears in conversations list and room feed
    const convs = await admin.req('/api/haru/conversations');
    const grp = convs.data.conversations.find(c => c.id === grpId);
    assert.equal(grp.avatarRev, up.data.revision);
    const feed = await admin.req(`/api/haru/c/${grpId}/feed`);
    assert.equal(feed.data.convAvatarRev, up.data.revision);

    // Member can fetch image bytes; outsider gets 404
    const getOk = await fetch(fx.base + `/api/haru/group-avatar/${grpId}?v=${up.data.revision}`, {
      headers: { Cookie: admin.cookie }
    });
    assert.equal(getOk.status, 200);
    assert.equal(getOk.headers.get('content-type'), 'image/jpeg');

    const getDenied = await fetch(fx.base + `/api/haru/group-avatar/${grpId}?v=${up.data.revision}`, {
      headers: { Cookie: outsider.cookie }
    });
    assert.equal(getDenied.status, 404);

    // Remove group photo
    const rm = await admin.req('/api/haru/conversations/group-avatar', { convId: grpId, remove: true });
    assert.equal(rm.status, 200);
    assert.equal(rm.data.revision, null);
  } finally {
    await fx.close();
  }
});

test('User profile endpoint exposes accepted bonds (targetBonds) and mutualFriends', async () => {
  const fx = await startFixture();
  try {
    const admin = fx.client();
    const alex = fx.client();
    const sam = fx.client();
    const dana = fx.client();
    await admin.req('/api/haru/auth/login', { username: 'admin', password: 'test-admin-password' });
    const inv = await admin.req('/api/haru/invites', { maxUses: 5 });
    const rAlex = await alex.req('/api/haru/auth/register', { inviteCode: inv.data.invite.code, username: 'alex', displayName: 'Alex', password: 'alex-password' });
    const rSam = await sam.req('/api/haru/auth/register', { inviteCode: inv.data.invite.code, username: 'sam', displayName: 'Sam', password: 'sam-password' });
    const rDana = await dana.req('/api/haru/auth/register', { inviteCode: inv.data.invite.code, username: 'dana', displayName: 'Dana', password: 'dana-password' });

    // Friendships: admin<->alex, admin<->sam, alex<->sam (mutual!), alex<->dana (not mutual with admin)
    const link = async (a, b, bUid) => {
      await a.req('/api/haru/friends/request', { uid: bUid });
      await b.req('/api/haru/friends/respond', { from: a === admin ? 'admin' : a === alex ? 'alex' : 'sam', accept: true });
    };
    await link(admin, alex, rAlex.data.user.uid);
    await link(admin, sam, rSam.data.user.uid);
    await link(alex, sam, rSam.data.user.uid);
    await link(alex, dana, rDana.data.user.uid);

    // Alex & Dana establish a Partner bond; Alex & Sam establish a Best Friends bond
    assert.equal((await alex.req('/api/haru/bonds/request', { target: 'dana', tier: 'partner' })).status, 200);
    assert.equal((await dana.req('/api/haru/bonds/respond', { from: 'alex', accept: true })).status, 200);
    assert.equal((await alex.req('/api/haru/bonds/request', { target: 'sam', tier: 'best_friends' })).status, 200);
    assert.equal((await sam.req('/api/haru/bonds/respond', { from: 'alex', accept: true })).status, 200);

    // Admin views Alex's profile
    const prof = await admin.req('/api/haru/users/alex');
    assert.equal(prof.status, 200);
    assert.equal(prof.data.targetBonds.length, 2);
    assert.equal(prof.data.targetBonds[0].username, 'dana');
    assert.equal(prof.data.targetBonds[0].tier, 'partner');
    assert.equal(prof.data.targetBonds[1].username, 'sam');
    assert.equal(prof.data.targetBonds[1].tier, 'best_friends');

    assert.equal(prof.data.mutualFriendsCount, 1);
    assert.equal(prof.data.mutualFriends.length, 1);
    assert.equal(prof.data.mutualFriends[0].username, 'sam');
  } finally {
    await fx.close();
  }
});

test('DM long-call resilience: >600 ICE signals, callee fallback restart, call/resume across restart, and explicit end block', async () => {
  const fx = await startFixture();
  try {
    const admin = fx.client();
    const alex = fx.client();
    assert.equal((await admin.req('/api/haru/auth/login', { username: 'admin', password: 'test-admin-password' })).status, 200);
    const inv = await admin.req('/api/haru/invites', { maxUses: 2 });
    const regAlex = await alex.req('/api/haru/auth/register', {
      inviteCode: inv.data.invite.code,
      username: 'alex',
      displayName: 'Alex',
      password: 'alex-password'
    });
    assert.equal(regAlex.status, 201);
    await admin.req('/api/haru/friends/request', { uid: regAlex.data.user.uid });
    await alex.req('/api/haru/friends/respond', { from: 'admin', accept: true });
    const dmId = (await admin.req('/api/haru/conversations/dm', { target: 'alex' })).data.conversation.id;

    // 1. Start, answer, connect a DM call
    const callId = hexId();
    const cAdmin = hexId();
    const cAlex = hexId();
    assert.equal((await admin.req(`/api/haru/c/${dmId}/call/start`, { id: callId, client: cAdmin, renegotiate: true })).status, 200);
    assert.equal((await admin.req(`/api/haru/c/${dmId}/call/signal`, { id: callId, client: cAdmin, kind: 'offer', value: { type: 'offer', sdp: 'v=0\r\ns=initial-offer\r\n' } })).status, 200);
    assert.equal((await alex.req(`/api/haru/c/${dmId}/call/answer`, { id: callId, client: cAlex, renegotiate: true })).status, 200);
    assert.equal((await alex.req(`/api/haru/c/${dmId}/call/signal`, { id: callId, client: cAlex, kind: 'answer', value: { type: 'answer', sdp: 'v=0\r\ns=initial-answer\r\n' } })).status, 200);
    assert.equal((await admin.req(`/api/haru/c/${dmId}/call/connected`, { id: callId, client: cAdmin })).status, 200);

    // 2. High-volume signaling (> 600 ICE candidates) must NOT hit 429 on multi-hour calls
    for (let i = 0; i < 610; i++) {
      const sender = i % 2 === 0 ? admin : alex;
      const cli = i % 2 === 0 ? cAdmin : cAlex;
      const iceRes = await sender.req(`/api/haru/c/${dmId}/call/signal`, {
        id: callId,
        client: cli,
        kind: 'ice',
        value: { candidate: `candidate:${i} 1 udp 2122260223 192.0.2.1 ${40000 + i} typ host`, sdpMid: '0', sdpMLineIndex: 0 }
      });
      assert.equal(iceRes.status, 200, `ICE candidate #${i} should succeed without 429`);
    }

    // 3. Callee (alex) fallback ICE restart offer + caller (admin) answer must succeed
    const calleeOffer = await alex.req(`/api/haru/c/${dmId}/call/signal`, {
      id: callId,
      client: cAlex,
      kind: 'offer',
      value: { type: 'offer', sdp: 'v=0\r\ns=callee-fallback-restart\r\n' }
    });
    assert.equal(calleeOffer.status, 200, 'Callee fallback ICE restart offer must be accepted');
    const adminFeed = await admin.req(`/api/haru/c/${dmId}/call/feed?client=${cAdmin}`);
    assert.ok(adminFeed.data.signals.some(s => s.kind === 'offer' && s.from === 'alex'), 'Caller must receive callee fallback offer');
    const callerAnswer = await admin.req(`/api/haru/c/${dmId}/call/signal`, {
      id: callId,
      client: cAdmin,
      kind: 'answer',
      value: { type: 'answer', sdp: 'v=0\r\ns=caller-fallback-answer\r\n' }
    });
    assert.equal(callerAnswer.status, 200, 'Caller answer to callee fallback offer must be accepted');

    // End the first call explicitly so we can test fresh-server call/resume cleanly
    assert.equal((await admin.req(`/api/haru/c/${dmId}/call/end`, { id: callId, client: cAdmin })).status, 200);
    // Explicit hangup must NOT be resumable!
    const deniedResume = await alex.req(`/api/haru/c/${dmId}/call/resume`, {
      id: callId,
      client: cAlex,
      from: 'admin',
      to: 'alex',
      startedAt: Date.now() - 60000,
      renegotiate: true
    });
    assert.equal(deniedResume.status, 409, 'Explicitly ended call must refuse call/resume');

    // 4. Simulate Render server restart mid-call (brand-new callId unknown to server memory): call/resume rehydrates & auto-binds peer!
    const survivedId = hexId();
    const resumeRes = await admin.req(`/api/haru/c/${dmId}/call/resume`, {
      id: survivedId,
      client: cAdmin,
      from: 'admin',
      to: 'alex',
      startedAt: Date.now() - 45 * 60 * 1000,
      renegotiate: true
    });
    assert.equal(resumeRes.status, 200);
    assert.equal(resumeRes.data.resumed, true);

    // Alex polls with their client -> auto-binds to resumed call cleanly!
    const alexFeed = await alex.req(`/api/haru/c/${dmId}/call/feed?client=${cAlex}`);
    assert.equal(alexFeed.status, 200);
    assert.equal(alexFeed.data.call.id, survivedId);
    assert.equal(alexFeed.data.call.owned, true);
    assert.equal(alexFeed.data.call.renegotiate, true);

    // Alex triggers reconnect -> admin heartbeat reports restartAt
    const recRes = await alex.req(`/api/haru/c/${dmId}/call/reconnect`, { id: survivedId, client: cAlex });
    assert.equal(recRes.status, 200);
    assert.ok(recRes.data.restartAt > 0);
    const hbRes = await admin.req(`/api/haru/c/${dmId}/call/heartbeat`, { id: survivedId, client: cAdmin });
    assert.equal(hbRes.status, 200);
    assert.equal(hbRes.data.ok, true);
    assert.equal(hbRes.data.restartAt, recRes.data.restartAt);

    // Clean hangup after resume
    assert.equal((await admin.req(`/api/haru/c/${dmId}/call/end`, { id: survivedId, client: cAdmin })).status, 200);
  } finally {
    await fx.close();
  }
});

test('Group voice resilience: multi-tab poll does not falsely ghost-prune active voice member', async () => {
  const fx = await startFixture();
  try {
    const admin = fx.client();
    const alex = fx.client();
    await admin.req('/api/haru/auth/login', { username: 'admin', password: 'test-admin-password' });
    const inv = await admin.req('/api/haru/invites', { maxUses: 2 });
    const regAlex = await alex.req('/api/haru/auth/register', {
      inviteCode: inv.data.invite.code,
      username: 'alex',
      displayName: 'Alex',
      password: 'alex-password'
    });
    await admin.req('/api/haru/friends/request', { uid: regAlex.data.user.uid });
    await alex.req('/api/haru/friends/respond', { from: 'admin', accept: true });
    const grpId = (await admin.req('/api/haru/conversations/group', { name: 'Resilient Lounge', members: ['alex'] })).data.conversation.id;

    const phoneClient = hexId();
    const desktopTabClient = hexId();
    const joined = await admin.req(`/api/haru/c/${grpId}/call/voice/join`, { client: phoneClient, muted: false });
    assert.equal(joined.status, 200);
    assert.equal(joined.data.voiceRoom.joined, true);
    const roomId = joined.data.voiceRoom.id;

    // Second browser tab polls call/feed -> must NOT prune phoneClient from active room!
    const tabFeed = await admin.req(`/api/haru/c/${grpId}/call/feed?client=${desktopTabClient}`);
    assert.equal(tabFeed.status, 200);
    assert.equal(tabFeed.data.voiceRoom.participants.length, 1);
    assert.equal(tabFeed.data.voiceRoom.participants[0].user, 'admin');

    // Phone heartbeat stays active with matching room ID
    const hb = await admin.req(`/api/haru/c/${grpId}/call/voice/heartbeat`, { client: phoneClient });
    assert.equal(hb.status, 200);
    assert.equal(hb.data.active, true);
    assert.equal(hb.data.id, roomId);

    assert.equal((await admin.req(`/api/haru/c/${grpId}/call/voice/leave`, { client: phoneClient })).status, 200);
  } finally {
    await fx.close();
  }
});

test('Group Voice temporary 256 kbps admin boost: gated to in-room admin, updates members, resets on session close', async () => {
  const fx = await startFixture();
  try {
    const admin = fx.client();
    const alex = fx.client();
    await admin.req('/api/haru/auth/login', { username: 'admin', password: 'test-admin-password' });
    const inv = await admin.req('/api/haru/invites', { maxUses: 2 });
    const regAlex = await alex.req('/api/haru/auth/register', {
      inviteCode: inv.data.invite.code,
      username: 'alex',
      displayName: 'Alex',
      password: 'alex-password'
    });
    assert.equal(regAlex.status, 201);
    await admin.req('/api/haru/friends/request', { uid: regAlex.data.user.uid });
    await alex.req('/api/haru/friends/respond', { from: 'admin', accept: true });
    const grpId = (await admin.req('/api/haru/conversations/group', { name: 'Studio VC', members: ['alex'] })).data.conversation.id;

    const cAdmin = hexId();
    const cAlex = hexId();

    // 1. Alex joins room first; non-admin cannot boost; admin outside room cannot boost
    const alexJoin = await alex.req(`/api/haru/c/${grpId}/call/voice/join`, { client: cAlex, muted: false });
    assert.equal(alexJoin.status, 200);
    assert.equal(alexJoin.data.voiceRoom.boost256, false);
    assert.equal(alexJoin.data.voiceRoom.voiceMaxKbps, 128);

    const nonAdminBoost = await alex.req(`/api/haru/c/${grpId}/call/voice/boost`, { client: cAlex, enabled: true });
    assert.equal(nonAdminBoost.status, 403);

    const outsideAdminBoost = await admin.req(`/api/haru/c/${grpId}/call/voice/boost`, { client: cAdmin, enabled: true });
    assert.equal(outsideAdminBoost.status, 403);

    // 2. Admin joins room -> enables temporary 256k boost -> both admin & member get 256 kbps in config
    const adminJoin = await admin.req(`/api/haru/c/${grpId}/call/voice/join`, { client: cAdmin, muted: false });
    assert.equal(adminJoin.status, 200);

    const boostOn = await admin.req(`/api/haru/c/${grpId}/call/voice/boost`, { client: cAdmin, enabled: true });
    assert.equal(boostOn.status, 200);
    assert.equal(boostOn.data.voiceRoom.boost256, true);
    assert.equal(boostOn.data.voiceRoom.boostBy, 'admin');
    assert.equal(boostOn.data.voiceRoom.voiceMaxKbps, 256);

    const alexBoostCfg = await alex.req(`/api/haru/c/${grpId}/call/config`);
    assert.equal(alexBoostCfg.status, 200);
    assert.equal(alexBoostCfg.data.audioPolicy.sendMaxKbps, 256);
    assert.equal(alexBoostCfg.data.audioPolicy.recvMaxKbps, 256);
    assert.equal(alexBoostCfg.data.audioPolicy.groupBoost256, true);

    const alexFeed = await alex.req(`/api/haru/c/${grpId}/call/feed?client=${cAlex}`);
    assert.equal(alexFeed.data.voiceRoom.boost256, true);

    // 3. Admin toggles boost off -> reverts immediately to 128 kbps
    const boostOff = await admin.req(`/api/haru/c/${grpId}/call/voice/boost`, { client: cAdmin, enabled: false });
    assert.equal(boostOff.status, 200);
    assert.equal(boostOff.data.voiceRoom.boost256, false);
    const alexRevertCfg = await alex.req(`/api/haru/c/${grpId}/call/config`);
    assert.equal(alexRevertCfg.data.audioPolicy.sendMaxKbps, 128);
    assert.equal(Boolean(alexRevertCfg.data.audioPolicy.groupBoost256), false);

    // 4. Re-enable boost, then everyone leaves -> next VC session starts fresh at 128 kbps (not permanent!)
    assert.equal((await admin.req(`/api/haru/c/${grpId}/call/voice/boost`, { client: cAdmin, enabled: true })).status, 200);
    assert.equal((await admin.req(`/api/haru/c/${grpId}/call/voice/leave`, { client: cAdmin })).status, 200);
    assert.equal((await alex.req(`/api/haru/c/${grpId}/call/voice/leave`, { client: cAlex })).status, 200);

    const freshJoin = await alex.req(`/api/haru/c/${grpId}/call/voice/join`, { client: hexId(), muted: false });
    assert.equal(freshJoin.status, 200);
    assert.equal(freshJoin.data.voiceRoom.boost256, false);
    assert.equal(freshJoin.data.voiceRoom.voiceMaxKbps, 128);
    const freshCfg = await alex.req(`/api/haru/c/${grpId}/call/config`);
    assert.equal(freshCfg.data.audioPolicy.sendMaxKbps, 128);
    assert.equal(Boolean(freshCfg.data.audioPolicy.groupBoost256), false);
  } finally {
    await fx.close();
  }
});

test('Extended profile customization fields sanitize, persist, and expose on profile viewer endpoint', async () => {
  const fx = await startFixture();
  try {
    const admin = fx.client();
    const alex = fx.client();
    await admin.req('/api/haru/auth/login', { username: 'admin', password: 'test-admin-password' });
    const inv = await admin.req('/api/haru/invites', { maxUses: 2 });
    const regAlex = await alex.req('/api/haru/auth/register', {
      inviteCode: inv.data.invite.code,
      username: 'alex',
      displayName: 'Alex',
      password: 'alex-password'
    });
    assert.equal(regAlex.status, 201);

    // Save all new customization fields including duplicate/extra tags
    const upd = await alex.req('/api/haru/account', {
      displayName: 'Alex Reyes',
      pronouns: 'they/them',
      tagline: 'Late Night Queue',
      cardTheme: 'midnight',
      avatarFrame: 'prism',
      cardStyle: 'framed',
      bannerPos: 'top',
      statusKind: 'playing',
      statusText: 'Valorant Ranked',
      profileTags: ['#FPS', 'Co-op', 'fps', 'Late Night', 'Music', 'ExtraTagIgnored'],
      bio: 'Always down for co-op.'
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.data.user.pronouns, 'they/them');
    assert.equal(upd.data.user.cardTheme, 'midnight');
    assert.equal(upd.data.user.avatarFrame, 'prism');
    assert.equal(upd.data.user.cardStyle, 'framed');
    assert.equal(upd.data.user.bannerPos, 'top');
    assert.equal(upd.data.user.statusKind, 'playing');
    assert.equal(upd.data.user.statusText, 'Valorant Ranked');
    assert.deepEqual(upd.data.user.profileTags, ['FPS', 'Co-op', 'Late Night', 'Music']);

    // Invalid enum values are safely ignored without clobbering saved values
    const badUpd = await alex.req('/api/haru/account', {
      cardTheme: 'neon_slop',
      avatarFrame: 'rainbow_blink',
      cardStyle: 'chrome_3d',
      bannerPos: 'diagonal',
      statusKind: 'flying'
    });
    assert.equal(badUpd.status, 200);
    assert.equal(badUpd.data.user.cardTheme, 'midnight');
    assert.equal(badUpd.data.user.avatarFrame, 'prism');
    assert.equal(badUpd.data.user.cardStyle, 'framed');
    assert.equal(badUpd.data.user.bannerPos, 'top');
    assert.equal(badUpd.data.user.statusKind, 'playing');

    // Exposed cleanly on /api/haru/users/alex for other users
    const view = await admin.req('/api/haru/users/alex');
    assert.equal(view.status, 200);
    assert.equal(view.data.user.pronouns, 'they/them');
    assert.equal(view.data.user.avatarFrame, 'prism');
    assert.equal(view.data.user.cardStyle, 'framed');
    assert.equal(view.data.user.bannerPos, 'top');
    assert.equal(view.data.user.statusKind, 'playing');
    assert.equal(view.data.user.statusText, 'Valorant Ranked');
    assert.deepEqual(view.data.user.profileTags, ['FPS', 'Co-op', 'Late Night', 'Music']);
  } finally {
    await fx.close();
  }
});
