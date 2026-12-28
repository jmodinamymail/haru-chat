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
      await rm(dir, { recursive: true, force: true });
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

    // Group Chat uses Discord-style joinable Voice Room (NOT ringing!)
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
