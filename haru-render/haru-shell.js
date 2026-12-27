(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const appEl = $('haruApp');
  const authEl = $('haruAuth');
  const emptyEl = $('haruEmpty');
  const chatMainEl = $('haruChatMain');
  const drawerBackdrop = $('haruDrawerBackdrop');
  const convListEl = $('haruConvList');
  const convFilterEl = $('haruConvFilter');
  const totalUnreadEl = $('haruTotalUnread');
  const previewBarEl = $('haruPreviewBar');

  let me = null;
  let users = [];
  let conversations = [];
  let friendsState = { friends: [], incoming: [], outgoing: [] };
  let profiles = {};
  let activeConvId = '';
  let globalStream = null;
  let refreshTimer = null;
  let previewTypingTimer = null;
  let sampleReplyIdx = 0;

  const sampleReplies = [
    'Hey! Testing the new navy blue layout — contrast looks super crisp.',
    'Can you check how replies, reactions, and timestamps feel on this theme?',
    'Just sent this from the preview user! Try long-pressing or swiping to reply.',
    'Dark mode and custom wallpapers adapt automatically too.'
  ];

  async function apiJson(path, body) {
    const res = await fetch('/api/haru/' + path, {
      cache: 'no-store',
      ...(body !== undefined ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      } : {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed.');
    return data;
  }

  async function roomPost(route, body) {
    if (!activeConvId) throw new Error('Select a conversation first.');
    const res = await fetch('/api/haru/c/' + encodeURIComponent(activeConvId) + '/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Action failed.');
    return data;
  }

  function avatarUrl(username) {
    const rev = profiles?.[username];
    return /^[a-f0-9]{32}$/.test(rev || '') ? '/api/haru/profile/' + encodeURIComponent(username) + '?v=' + rev : '';
  }

  function formatUid(uid) {
    const clean = String(uid || '').replace(/[^0-9]/g, '');
    if (clean.length === 8) return clean.slice(0, 4) + ' ' + clean.slice(4);
    return clean || '--------';
  }

  async function copyText(text, btn, fallbackStatus) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (btn) {
        const prev = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = prev; }, 1400);
      }
    } catch {
      if (fallbackStatus) fallbackStatus.textContent = 'Copy: ' + text;
    }
  }

  function fmtShortTime(ts) {
    if (!ts) return '';
    const d = new Date(ts), now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }

  function setDrawerOpen(open) {
    appEl?.classList.toggle('is-drawer-open', open);
    if (drawerBackdrop) drawerBackdrop.hidden = !open;
  }

  function existingPreview() {
    return conversations.find(c => c.isPreview || c.type === 'preview') || null;
  }

  function activeConv() {
    return conversations.find(c => c.id === activeConvId) || null;
  }

  function publishMeState() {
    window.__haruMe = me ? { ...me } : null;
    window.__haruFriendsState = friendsState;
    document.dispatchEvent(new CustomEvent('haru:me-updated', { detail: { me: window.__haruMe, friendsState } }));
  }

  function updateFriendBadges() {
    const pending = (friendsState.incoming || []).length;
    const dot = $('haruFriendsBadge');
    if (dot) {
      dot.hidden = pending <= 0;
      dot.textContent = pending > 9 ? '9+' : String(pending);
    }
    const qBadge = $('haruQuickFriendsCount');
    if (qBadge) {
      qBadge.hidden = pending <= 0;
      qBadge.textContent = pending > 9 ? '9+' : String(pending);
    }
    updateWebSettingsValues();
  }

  function updateMeBar() {
    if (!me) return;
    $('haruMeName').textContent = me.displayName || me.username;
    $('haruMeHandle').textContent = (me.uid ? 'UID ' + formatUid(me.uid) : '@' + me.username) + (me.role === 'admin' ? ' · Admin' : '');
    $('haruMeLabel').textContent = me.role === 'admin' ? 'Admin workspace' : 'Private chat';
    $('haruMeInit').textContent = (me.displayName || me.username || 'H').charAt(0).toUpperCase();
    const img = $('haruMeImg');
    const url = avatarUrl(me.username);
    if (url) {
      img.src = url;
      img.onload = () => { img.hidden = false; };
      img.onerror = () => { img.hidden = true; };
    } else {
      img.hidden = true;
      img.removeAttribute('src');
    }
    const isAdmin = me.role === 'admin';
    $('haruInvitesBtn').hidden = !isAdmin;
    $('openInvitesFromSettings').hidden = !isAdmin;
    $('openPreviewFromSettings').hidden = !isAdmin;
    if ($('haruQuickPreview')) $('haruQuickPreview').hidden = !isAdmin;
    if ($('haruNewPreviewTab')) $('haruNewPreviewTab').hidden = !isAdmin;
    if ($('haruEmptyInvitesBtn')) $('haruEmptyInvitesBtn').hidden = !isAdmin;
    if ($('haruEmptyPreview')) $('haruEmptyPreview').hidden = !isAdmin;
    if ($('haruMyUidCode')) $('haruMyUidCode').textContent = formatUid(me.uid);
    if ($('haruProfUidCode')) $('haruProfUidCode').textContent = formatUid(me.uid);
    publishMeState();
    updateWebSettingsValues();
  }

  function renderConversations() {
    const needle = (convFilterEl?.value || '').trim().toLowerCase();
    const list = conversations.filter(c => !needle || (c.title || '').toLowerCase().includes(needle) || (c.lastMessagePreview || '').toLowerCase().includes(needle));
    convListEl.replaceChildren();
    if ($('haruConvCount')) $('haruConvCount').textContent = String(list.length);

    let totalUnread = 0;
    for (const c of conversations) {
      if (c.id !== activeConvId) totalUnread += Number(c.unread) || 0;
    }
    if (totalUnreadEl) {
      totalUnreadEl.hidden = totalUnread <= 0;
      totalUnreadEl.textContent = totalUnread > 99 ? '99+' : String(totalUnread);
    }

    if (!list.length) {
      const p = document.createElement('p');
      p.className = 'haru-hint';
      p.style.padding = '16px 10px';
      p.textContent = conversations.length ? 'No matching chats.' : 'No chats yet. Add a friend by UID or tap + to start.';
      convListEl.append(p);
      return;
    }

    for (const conv of list) {
      const isPreview = Boolean(conv.isPreview || conv.type === 'preview');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'haru-conv-item' + (conv.id === activeConvId ? ' is-active' : '');
      btn.setAttribute('role', 'listitem');

      const av = document.createElement('span');
      av.className = 'haru-conv-av' + (isPreview ? ' is-preview' : conv.type === 'group' ? ' is-group' : '');
      av.textContent = (conv.title || 'H').charAt(0).toUpperCase();
      if (conv.type === 'dm' && conv.peer) {
        const src = avatarUrl(conv.peer);
        if (src) {
          const im = document.createElement('img');
          im.src = src;
          im.alt = '';
          im.onerror = () => im.remove();
          av.append(im);
        }
      }
      if (conv.online) {
        const dot = document.createElement('span');
        dot.className = 'haru-online-ring';
        dot.setAttribute('aria-hidden', 'true');
        av.append(dot);
      }

      const copy = document.createElement('span');
      copy.className = 'haru-conv-copy';
      const top = document.createElement('span');
      top.className = 'haru-conv-top';
      const titleWrap = document.createElement('span');
      titleWrap.className = 'haru-conv-title-wrap';
      const title = document.createElement('strong');
      title.textContent = conv.title || (conv.type === 'group' ? 'Group Chat' : 'Direct Message');
      titleWrap.append(title);
      if (isPreview) {
        const tag = document.createElement('span');
        tag.className = 'haru-tag-pill';
        tag.textContent = 'Preview';
        titleWrap.append(tag);
      }
      const time = document.createElement('time');
      time.textContent = fmtShortTime(conv.lastMessageAt || conv.createdAt);
      top.append(titleWrap, time);

      const bot = document.createElement('span');
      bot.className = 'haru-conv-bottom';
      const prev = document.createElement('span');
      prev.textContent = conv.lastMessagePreview || (isPreview ? 'UI Preview · Simulate messages' : conv.type === 'group' ? (conv.members.length + ' members') : 'Start chatting…');
      bot.append(prev);

      if (conv.ringing) {
        const ring = document.createElement('span');
        ring.className = 'haru-ring-pill';
        ring.textContent = 'Call';
        bot.append(ring);
      } else if (conv.unread > 0 && conv.id !== activeConvId) {
        const badge = document.createElement('span');
        badge.className = 'haru-badge';
        badge.textContent = conv.unread > 99 ? '99+' : String(conv.unread);
        bot.append(badge);
      }

      copy.append(top, bot);
      btn.append(av, copy);
      btn.onclick = () => selectConversation(conv.id);
      convListEl.append(btn);
    }
  }

  function setPreviewSender(asBot) {
    const conv = activeConv();
    const allow = Boolean(asBot && me?.role === 'admin' && (conv?.isPreview || conv?.type === 'preview'));
    window.__haruPreviewAsBot = allow;
    $('haruPreviewAsMe')?.setAttribute('aria-pressed', String(!allow));
    $('haruPreviewAsBot')?.setAttribute('aria-pressed', String(allow));
    const textInput = $('text');
    if (textInput) {
      const botName = conv?.title || 'Haru Preview';
      textInput.placeholder = allow ? ('Message as ' + botName + '…') : 'Write a message…';
    }
  }

  function syncRoomHeaderButtons() {
    const conv = activeConv();
    const isGroup = conv?.type === 'group';
    const isPreview = Boolean((conv?.isPreview || conv?.type === 'preview') && me?.role === 'admin');
    $('haruGroupInfoBtn').hidden = !isGroup;
    $('openGroupFromSettings').hidden = !isGroup;
    if (previewBarEl) {
      previewBarEl.hidden = !isPreview;
      if (isPreview) {
        $('haruPreviewAsBot').textContent = conv.title || 'Haru Preview';
        setPreviewSender(Boolean(window.__haruPreviewAsBot));
      } else {
        setPreviewSender(false);
      }
    }
    const callBtn = $('call');
    if (callBtn && isPreview) callBtn.hidden = true;
    updateWebSettingsValues();
  }

  function selectConversation(convId) {
    setDrawerOpen(false);
    setPreviewSender(false);
    if (!convId) {
      activeConvId = '';
      chatMainEl.hidden = true;
      emptyEl.hidden = false;
      window.__haruStopRoom?.();
      window.__haruFinishOpening?.();
      renderConversations();
      syncRoomHeaderButtons();
      return;
    }
    const target = conversations.find(c => c.id === convId);
    if (!target) return;
    activeConvId = convId;
    target.unread = 0;
    chatMainEl.hidden = false;
    emptyEl.hidden = true;
    try { localStorage.setItem('haru-last-conv', convId); } catch {}
    const url = new URL(location.href);
    url.searchParams.set('c', convId);
    history.replaceState(null, '', url.pathname + url.search);
    renderConversations();
    syncRoomHeaderButtons();
    window.__haruStartRoom?.(convId);
  }

  async function refreshFriends() {
    if (!me) return;
    try {
      const data = await apiJson('friends');
      friendsState = {
        friends: data.friends || [],
        incoming: data.incoming || [],
        outgoing: data.outgoing || []
      };
      if (data.profiles) profiles = { ...profiles, ...data.profiles };
      updateFriendBadges();
      publishMeState();
      if ($('haruFriends')?.open) renderFriendsModal();
    } catch {}
  }

  async function refreshConversations() {
    if (!me) return;
    try {
      const data = await apiJson('conversations');
      conversations = data.conversations || [];
      profiles = { ...profiles, ...(data.profiles || {}) };
      updateMeBar();
      if (activeConvId && !conversations.some(c => c.id === activeConvId)) {
        selectConversation(conversations[0]?.id || '');
      } else {
        renderConversations();
        syncRoomHeaderButtons();
      }
    } catch {}
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refreshConversations, 250);
  }

  function connectGlobalEvents() {
    if (globalStream) { globalStream.close(); globalStream = null; }
    if (!me || !window.EventSource) return;
    const es = new EventSource('/api/haru/events');
    globalStream = es;
    es.onmessage = event => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === 'profile' && payload.username) {
          profiles[payload.username] = payload.revision || null;
          updateMeBar();
          renderConversations();
          syncWebSettingsAvatar();
        } else if (payload.type === 'friends') {
          void refreshFriends();
          scheduleRefresh();
        } else if (payload.type === 'directory') {
          apiJson('users').then(d => { users = d.users || users; profiles = { ...profiles, ...(d.profiles || {}) }; }).catch(() => {});
          void refreshFriends();
          scheduleRefresh();
        } else {
          scheduleRefresh();
        }
      } catch {}
    };
    es.onerror = () => {
      es.close();
      if (globalStream === es) globalStream = null;
      setTimeout(() => { if (me && !globalStream) connectGlobalEvents(); }, 4000);
    };
  }

  function showAuth() {
    me = null;
    friendsState = { friends: [], incoming: [], outgoing: [] };
    if (globalStream) { globalStream.close(); globalStream = null; }
    window.__haruStopRoom?.();
    window.__haruFinishOpening?.();
    publishMeState();
    authEl.hidden = false;
    appEl.hidden = true;
  }

  function enterSignedIn(session) {
    me = session.user;
    users = session.users || [];
    conversations = session.conversations || [];
    friendsState = session.friendsState || { friends: [], incoming: [], outgoing: [] };
    profiles = session.profiles || {};
    authEl.hidden = true;
    appEl.hidden = false;
    updateMeBar();
    updateFriendBadges();
    connectGlobalEvents();

    const params = new URLSearchParams(location.search);
    const requested = params.get('c') || (() => { try { return localStorage.getItem('haru-last-conv') || ''; } catch { return ''; } })();
    const initial = conversations.find(c => c.id === requested)?.id || conversations[0]?.id || '';
    selectConversation(initial);
  }

  window.__haruOnUnauthorized = showAuth;

  // Auth tabs & forms
  function switchAuthTab(mode) {
    const isLogin = mode === 'login';
    $('haruTabLogin').setAttribute('aria-selected', String(isLogin));
    $('haruTabRegister').setAttribute('aria-selected', String(!isLogin));
    $('haruLoginForm').hidden = !isLogin;
    $('haruRegisterForm').hidden = isLogin;
    $('haruLoginErr').hidden = true;
    $('haruRegErr').hidden = true;
  }
  $('haruTabLogin').onclick = () => switchAuthTab('login');
  $('haruTabRegister').onclick = () => switchAuthTab('register');

  $('haruLoginForm').onsubmit = async e => {
    e.preventDefault();
    const err = $('haruLoginErr');
    err.hidden = true;
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const session = await apiJson('auth/login', {
        username: $('haruLoginUser').value.trim(),
        password: $('haruLoginPass').value
      });
      $('haruLoginPass').value = '';
      enterSignedIn(session);
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    } finally { btn.disabled = false; }
  };

  $('haruRegisterForm').onsubmit = async e => {
    e.preventDefault();
    const err = $('haruRegErr');
    err.hidden = true;
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const session = await apiJson('auth/register', {
        inviteCode: $('haruRegCode').value.trim(),
        username: $('haruRegUser').value.trim(),
        displayName: $('haruRegName').value.trim(),
        password: $('haruRegPass').value
      });
      $('haruRegPass').value = '';
      enterSignedIn(session);
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    } finally { btn.disabled = false; }
  };

  $('haruLogoutBtn').onclick = async () => {
    try { await apiJson('auth/logout', {}); } catch {}
    showAuth();
  };

  // Close buttons on all Haru dialogs
  for (const closeBtn of document.querySelectorAll('[data-close-dialog]')) {
    closeBtn.onclick = () => closeBtn.closest('dialog')?.close();
  }

  // Drawer & filter bindings
  $('haruOpenDrawerBtn').onclick = () => setDrawerOpen(true);
  if ($('haruEmptyDrawerBtn')) $('haruEmptyDrawerBtn').onclick = () => setDrawerOpen(true);
  if ($('haruEmptyInvitesBtn')) $('haruEmptyInvitesBtn').onclick = loadInvitesModal;
  if ($('haruEmptyFriendsBtn')) $('haruEmptyFriendsBtn').onclick = openFriendsModal;
  if ($('haruEmptyFriendsPrimary')) $('haruEmptyFriendsPrimary').onclick = openFriendsModal;
  if ($('haruEmptyPreview')) $('haruEmptyPreview').onclick = openOrCreatePreview;
  $('haruCloseDrawerBtn').onclick = () => setDrawerOpen(false);
  drawerBackdrop.onclick = () => setDrawerOpen(false);
  convFilterEl.oninput = renderConversations;
  $('haruProfileBtn').onclick = () => {
    setDrawerOpen(false);
    if (window.__hjOpenChatSettings) window.__hjOpenChatSettings();
    else openWebOptions();
  };

  // Helper to build a user avatar chip
  function buildUserAvatar(u) {
    const av = document.createElement('span');
    av.className = 'haru-me-avatar';
    av.textContent = (u.displayName || u.username || 'H').charAt(0).toUpperCase();
    const src = avatarUrl(u.username);
    if (src) {
      const im = document.createElement('img');
      im.src = src;
      im.alt = '';
      im.onerror = () => im.remove();
      av.append(im);
    }
    return av;
  }

  // ===== FRIENDS & UID MODAL =====
  function renderFriendsModal() {
    $('haruMyUidCode').textContent = formatUid(me?.uid);
    const incoming = friendsState.incoming || [];
    const outgoing = friendsState.outgoing || [];
    const friends = friendsState.friends || [];

    $('haruIncomingWrap').hidden = !incoming.length;
    const inList = $('haruIncomingList');
    inList.replaceChildren();
    for (const req of incoming) {
      const u = req.user || { username: req.from, displayName: req.from, uid: '' };
      const row = document.createElement('div');
      row.className = 'haru-pick-row';
      row.style.cursor = 'default';
      const left = document.createElement('span');
      left.className = 'haru-pick-left';
      const txt = document.createElement('span');
      const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
      const sm = document.createElement('small'); sm.textContent = '@' + u.username + (u.uid ? ' · UID ' + formatUid(u.uid) : '');
      txt.append(st, sm);
      left.append(buildUserAvatar(u), txt);
      const acts = document.createElement('div');
      acts.className = 'haru-invite-actions';
      const acc = document.createElement('button');
      acc.type = 'button'; acc.className = 'haru-mini-btn is-primary'; acc.textContent = 'Accept';
      acc.onclick = async () => {
        acc.disabled = true;
        try {
          await apiJson('friends/respond', { from: req.from, accept: true });
          $('haruFriendsStatus').textContent = 'You are now friends with ' + (u.displayName || u.username) + '!';
          await refreshFriends();
        } catch (ex) { $('haruFriendsStatus').textContent = ex.message; }
      };
      const dec = document.createElement('button');
      dec.type = 'button'; dec.className = 'haru-mini-btn is-danger'; dec.textContent = 'Decline';
      dec.onclick = async () => {
        dec.disabled = true;
        try {
          await apiJson('friends/respond', { from: req.from, accept: false });
          await refreshFriends();
        } catch (ex) { $('haruFriendsStatus').textContent = ex.message; }
      };
      acts.append(acc, dec);
      row.append(left, acts);
      inList.append(row);
    }

    $('haruOutgoingWrap').hidden = !outgoing.length;
    const outList = $('haruOutgoingList');
    outList.replaceChildren();
    for (const req of outgoing) {
      const u = req.user || { username: req.to, displayName: req.to, uid: '' };
      const row = document.createElement('div');
      row.className = 'haru-pick-row';
      row.style.cursor = 'default';
      const left = document.createElement('span');
      left.className = 'haru-pick-left';
      const txt = document.createElement('span');
      const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
      const sm = document.createElement('small'); sm.textContent = 'Pending · @' + u.username + (u.uid ? ' · UID ' + formatUid(u.uid) : '');
      txt.append(st, sm);
      left.append(buildUserAvatar(u), txt);
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button'; cancelBtn.className = 'haru-mini-btn'; cancelBtn.textContent = 'Cancel';
      cancelBtn.onclick = async () => {
        cancelBtn.disabled = true;
        try {
          await apiJson('friends/cancel', { to: req.to });
          await refreshFriends();
        } catch (ex) { $('haruFriendsStatus').textContent = ex.message; }
      };
      row.append(left, cancelBtn);
      outList.append(row);
    }

    const fList = $('haruFriendsList');
    fList.replaceChildren();
    if (!friends.length) {
      const p = document.createElement('p');
      p.className = 'haru-hint';
      p.textContent = 'No friends yet. Share your UID above or enter a friend’s 8-digit UID to connect.';
      fList.append(p);
    } else {
      for (const u of friends) {
        const row = document.createElement('div');
        row.className = 'haru-pick-row';
        row.style.cursor = 'default';
        const left = document.createElement('span');
        left.className = 'haru-pick-left';
        const txt = document.createElement('span');
        const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
        const sm = document.createElement('small'); sm.textContent = '@' + u.username + (u.uid ? ' · UID ' + formatUid(u.uid) : '');
        txt.append(st, sm);
        left.append(buildUserAvatar(u), txt);
        const acts = document.createElement('div');
        acts.className = 'haru-invite-actions';
        const msgBtn = document.createElement('button');
        msgBtn.type = 'button'; msgBtn.className = 'haru-mini-btn is-primary'; msgBtn.textContent = 'Chat';
        msgBtn.onclick = async () => {
          msgBtn.disabled = true;
          try {
            const res = await apiJson('conversations/dm', { target: u.username });
            await refreshConversations();
            $('haruFriends').close();
            selectConversation(res.conversation.id);
          } catch (ex) { $('haruFriendsStatus').textContent = ex.message; }
          finally { msgBtn.disabled = false; }
        };
        const remBtn = document.createElement('button');
        remBtn.type = 'button'; remBtn.className = 'haru-mini-btn is-danger'; remBtn.textContent = 'Remove';
        remBtn.onclick = async () => {
          if (!confirm('Remove ' + (u.displayName || u.username) + ' from your friends?')) return;
          remBtn.disabled = true;
          try {
            await apiJson('friends/remove', { target: u.username });
            await refreshFriends();
          } catch (ex) { $('haruFriendsStatus').textContent = ex.message; }
        };
        acts.append(msgBtn, remBtn);
        row.append(left, acts);
        fList.append(row);
      }
    }
  }

  async function openFriendsModal() {
    setDrawerOpen(false);
    $('options')?.open && $('options').close();
    $('haruNewChat')?.open && $('haruNewChat').close();
    $('haruFriendsStatus').textContent = '';
    $('haruAddFriendInput').value = '';
    renderFriendsModal();
    if (!$('haruFriends').open) $('haruFriends').showModal();
    await refreshFriends();
  }

  $('haruFriendsBtn').onclick = openFriendsModal;
  $('haruQuickFriends').onclick = openFriendsModal;
  $('openFriendsFromSettings').onclick = openFriendsModal;
  $('haruDmOpenFriendsBtn').onclick = openFriendsModal;
  $('haruCopyUidBtn').onclick = () => copyText(me?.uid || '', $('haruCopyUidBtn'), $('haruFriendsStatus'));

  $('haruAddFriendForm').onsubmit = async e => {
    e.preventDefault();
    const raw = $('haruAddFriendInput').value.trim();
    if (!raw) return;
    const status = $('haruFriendsStatus');
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    status.textContent = 'Sending request…';
    try {
      const cleanDigits = raw.replace(/\s+/g, '');
      const payload = /^\d{6,12}$/.test(cleanDigits) ? { uid: cleanDigits } : { target: raw.replace(/^@/, '') };
      const res = await apiJson('friends/request', payload);
      $('haruAddFriendInput').value = '';
      const targetUser = res.friend || res.request?.user;
      status.textContent = res.accepted
        ? ('You and ' + (targetUser?.displayName || targetUser?.username || 'your friend') + ' are now friends!')
        : ('Friend request sent to ' + (targetUser?.displayName || targetUser?.username || raw) + '.');
      await refreshFriends();
    } catch (ex) {
      status.textContent = ex.message;
    } finally { btn.disabled = false; }
  };

  // ===== PROFILE & ACCOUNT EDIT MODAL =====
  function openProfileEditModal() {
    if (!me) return;
    setDrawerOpen(false);
    $('options')?.open && $('options').close();
    $('haruProfUidCode').textContent = formatUid(me.uid);
    $('haruProfName').value = me.displayName || '';
    $('haruProfBio').value = me.bio || '';
    $('haruProfCurPass').value = '';
    $('haruProfNewPass').value = '';
    $('haruProfStatus').textContent = '';
    if (!$('haruProfileEdit').open) $('haruProfileEdit').showModal();
  }

  $('openProfileEdit').onclick = openProfileEditModal;
  $('haruProfCopyUidBtn').onclick = () => copyText(me?.uid || '', $('haruProfCopyUidBtn'), $('haruProfStatus'));

  $('haruProfileForm').onsubmit = async e => {
    e.preventDefault();
    const status = $('haruProfStatus');
    const btn = e.target.querySelector('button[type=submit]');
    const displayName = $('haruProfName').value.trim();
    const bio = $('haruProfBio').value.trim();
    const currentPassword = $('haruProfCurPass').value;
    const newPassword = $('haruProfNewPass').value;
    if (newPassword && !currentPassword) {
      status.textContent = 'Enter your current password to set a new password.';
      return;
    }
    btn.disabled = true;
    status.textContent = 'Saving…';
    try {
      const res = await apiJson('account', {
        displayName,
        bio,
        ...(newPassword ? { currentPassword, newPassword } : {})
      });
      if (res.user) me = res.user;
      updateMeBar();
      $('haruProfCurPass').value = '';
      $('haruProfNewPass').value = '';
      status.textContent = newPassword ? 'Profile and password updated.' : 'Profile updated.';
      await refreshConversations();
      await window.__haruRefreshRoom?.();
    } catch (ex) {
      status.textContent = ex.message;
    } finally { btn.disabled = false; }
  };

  // ===== ADMIN 1-MAX UI PREVIEW CHAT =====
  async function openOrCreatePreview() {
    if (me?.role !== 'admin') return;
    setDrawerOpen(false);
    $('options')?.open && $('options').close();
    const existing = existingPreview();
    if (existing) {
      selectConversation(existing.id);
      return;
    }
    openNewChatModal('preview');
  }

  if ($('haruQuickPreview')) $('haruQuickPreview').onclick = openOrCreatePreview;
  if ($('openPreviewFromSettings')) $('openPreviewFromSettings').onclick = openOrCreatePreview;

  $('haruPreviewAsMe').onclick = () => setPreviewSender(false);
  $('haruPreviewAsBot').onclick = () => setPreviewSender(true);

  $('haruPreviewTypingBtn').onclick = async () => {
    try {
      await roomPost('preview-typing', { typing: true });
      clearTimeout(previewTypingTimer);
      previewTypingTimer = setTimeout(() => {
        roomPost('preview-typing', { typing: false }).catch(() => {});
      }, 3600);
    } catch (ex) { alert(ex.message); }
  };

  $('haruPreviewSeenBtn').onclick = async () => {
    try {
      await roomPost('preview-read', { through: Date.now() });
      await window.__haruRefreshRoom?.();
    } catch (ex) { alert(ex.message); }
  };

  $('haruPreviewSampleBtn').onclick = async () => {
    const btn = $('haruPreviewSampleBtn');
    btn.disabled = true;
    try {
      const text = sampleReplies[sampleReplyIdx++ % sampleReplies.length];
      const nonce = crypto.randomUUID().replaceAll('-', '');
      await roomPost('preview-send', { nonce, text });
      await window.__haruRefreshRoom?.();
    } catch (ex) { alert(ex.message); }
    finally { btn.disabled = false; }
  };

  $('haruPreviewReactBtn').onclick = async () => {
    const articles = [...document.querySelectorAll('#messages article[data-id]:not(.chat-system-entry)')];
    const last = articles.at(-1);
    if (!last?.dataset.id) return;
    try {
      await roomPost('preview-react', { id: last.dataset.id, emoji: '❤️' });
      await window.__haruRefreshRoom?.();
    } catch (ex) { alert(ex.message); }
  };

  $('haruPreviewRenameBtn').onclick = async () => {
    const conv = activeConv();
    if (!conv) return;
    const next = prompt('Preview partner name:', conv.title || 'Haru Preview');
    if (!next || !next.trim()) return;
    try {
      await apiJson('conversations/preview/rename', { convId: conv.id, partnerName: next.trim() });
      await refreshConversations();
      await window.__haruRefreshRoom?.();
    } catch (ex) { alert(ex.message); }
  };

  $('haruPreviewDeleteBtn').onclick = async () => {
    const conv = activeConv();
    if (!conv || !confirm('Delete this UI preview conversation? You can create a new one anytime.')) return;
    try {
      await apiJson('conversations/preview/delete', { convId: conv.id });
      await refreshConversations();
    } catch (ex) { alert(ex.message); }
  };

  // ===== NEW CHAT / GROUP / PREVIEW MODAL =====
  async function openNewChatModal(mode = 'dm') {
    setDrawerOpen(false);
    await refreshFriends();
    const friends = friendsState.friends || [];

    const dmList = $('haruDmUserList');
    dmList.replaceChildren();
    if (!friends.length) {
      const p = document.createElement('p');
      p.className = 'haru-hint';
      p.textContent = 'Add friends using their 8-digit UID first to start a direct message.';
      dmList.append(p);
    } else {
      for (const u of friends) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'haru-pick-row';
        const left = document.createElement('span');
        left.className = 'haru-pick-left';
        const txt = document.createElement('span');
        const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
        const sm = document.createElement('small'); sm.textContent = '@' + u.username + (u.uid ? ' · UID ' + formatUid(u.uid) : '');
        txt.append(st, sm);
        left.append(buildUserAvatar(u), txt);
        const go = document.createElement('span');
        go.className = 'haru-mini-btn is-primary';
        go.textContent = 'Message';
        row.append(left, go);
        row.onclick = async () => {
          row.disabled = true;
          try {
            const res = await apiJson('conversations/dm', { target: u.username });
            await refreshConversations();
            $('haruNewChat').close();
            selectConversation(res.conversation.id);
          } catch (ex) { alert(ex.message); }
          finally { row.disabled = false; }
        };
        dmList.append(row);
      }
    }

    const grpList = $('haruGroupUserList');
    grpList.replaceChildren();
    if (!friends.length) {
      const p = document.createElement('p');
      p.className = 'haru-hint';
      p.textContent = 'You need at least one friend to create a group chat.';
      grpList.append(p);
    } else {
      for (const u of friends) {
        const label = document.createElement('label');
        label.className = 'haru-pick-row';
        const left = document.createElement('span');
        left.className = 'haru-pick-left';
        const txt = document.createElement('span');
        const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
        const sm = document.createElement('small'); sm.textContent = '@' + u.username + (u.uid ? ' · UID ' + formatUid(u.uid) : '');
        txt.append(st, sm);
        left.append(buildUserAvatar(u), txt);
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = u.username;
        label.append(left, cb);
        grpList.append(label);
      }
    }

    // Preview tab state (admin only)
    const isAdmin = me?.role === 'admin';
    $('haruNewPreviewTab').hidden = !isAdmin;
    const prevConv = existingPreview();
    $('haruCreatePreviewForm').hidden = Boolean(prevConv);
    $('haruPreviewExistsBox').hidden = !prevConv;
    $('haruPreviewErr').hidden = true;
    if (prevConv) {
      $('haruPreviewExistsNote').textContent = 'Active preview chat: "' + (prevConv.title || 'Haru Preview') + '" (1/1 max).';
    }

    const switchTab = m => {
      const next = (m === 'preview' && !isAdmin) ? 'dm' : m;
      $('haruNewDmTab').setAttribute('aria-selected', String(next === 'dm'));
      $('haruNewGroupTab').setAttribute('aria-selected', String(next === 'group'));
      $('haruNewPreviewTab').setAttribute('aria-selected', String(next === 'preview'));
      $('haruNewDmPane').hidden = next !== 'dm';
      $('haruNewGroupPane').hidden = next !== 'group';
      $('haruNewPreviewPane').hidden = next !== 'preview';
      $('haruGroupErr').hidden = true;
      $('haruPreviewErr').hidden = true;
    };
    $('haruNewDmTab').onclick = () => switchTab('dm');
    $('haruNewGroupTab').onclick = () => switchTab('group');
    $('haruNewPreviewTab').onclick = () => switchTab('preview');
    switchTab(mode);
    $('haruGroupNameInput').value = '';
    $('haruNewChat').showModal();
  }

  $('haruNewChatBtn').onclick = () => openNewChatModal('dm');
  $('haruQuickNewChat').onclick = () => openNewChatModal('dm');
  $('haruEmptyNewDm').onclick = () => openNewChatModal('dm');
  $('haruEmptyNewGroup').onclick = () => openNewChatModal('group');

  $('haruCreatePreviewForm').onsubmit = async e => {
    e.preventDefault();
    const err = $('haruPreviewErr');
    err.hidden = true;
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const res = await apiJson('conversations/preview', { partnerName: $('haruPreviewNameInput').value.trim() || 'Haru Preview' });
      await refreshConversations();
      $('haruNewChat').close();
      selectConversation(res.conversation.id);
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    } finally { btn.disabled = false; }
  };

  $('haruOpenExistingPreviewBtn').onclick = () => {
    const p = existingPreview();
    $('haruNewChat').close();
    if (p) selectConversation(p.id);
  };

  $('haruDeleteExistingPreviewBtn').onclick = async () => {
    const p = existingPreview();
    if (!p || !confirm('Delete your current UI preview conversation?')) return;
    await apiJson('conversations/preview/delete', { convId: p.id });
    await refreshConversations();
    openNewChatModal('preview');
  };

  $('haruNewGroupPane').onsubmit = async e => {
    e.preventDefault();
    const err = $('haruGroupErr');
    err.hidden = true;
    const members = [...$('haruGroupUserList').querySelectorAll('input:checked')].map(i => i.value);
    const name = $('haruGroupNameInput').value.trim();
    if (!name || !members.length) {
      err.textContent = 'Enter a group name and select at least one friend.';
      err.hidden = false;
      return;
    }
    try {
      const res = await apiJson('conversations/group', { name, members });
      await refreshConversations();
      $('haruNewChat').close();
      selectConversation(res.conversation.id);
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    }
  };

  // Group Info Dialog
  async function openGroupInfoModal() {
    const conv = activeConv();
    if (!conv || conv.type !== 'group') return;
    $('options')?.open && $('options').close();
    await refreshFriends();
    try {
      const data = await apiJson('users');
      users = data.users || users;
    } catch {}
    $('haruGroupRenameInput').value = conv.name || '';
    $('haruGroupInfoStatus').textContent = '';

    const memList = $('haruGroupMembersList');
    memList.replaceChildren();
    for (const uname of conv.members) {
      const info = users.find(u => u.username === uname) || { username: uname, displayName: uname };
      const row = document.createElement('div');
      row.className = 'haru-pick-row';
      row.style.cursor = 'default';
      const left = document.createElement('span');
      left.className = 'haru-pick-left';
      const txt = document.createElement('span');
      const st = document.createElement('strong');
      st.textContent = (info.displayName || uname) + (uname === me.username ? ' (You)' : '');
      const sm = document.createElement('small');
      sm.textContent = '@' + uname + (uname === conv.createdBy ? ' · Creator' : '');
      txt.append(st, sm);
      left.append(buildUserAvatar(info), txt);
      row.append(left);
      if (uname !== conv.createdBy && uname !== me.username) {
        const rem = document.createElement('button');
        rem.type = 'button';
        rem.className = 'haru-mini-btn is-danger';
        rem.textContent = 'Remove';
        rem.onclick = async () => {
          await apiJson('conversations/update', { convId: conv.id, removeMember: uname });
          await refreshConversations();
          openGroupInfoModal();
        };
        row.append(rem);
      }
      memList.append(row);
    }

    const candidates = (friendsState.friends || []).filter(u => !conv.members.includes(u.username));
    const addWrap = $('haruGroupAddWrap');
    const addList = $('haruGroupAddList');
    addWrap.hidden = !candidates.length;
    addList.replaceChildren();
    for (const u of candidates) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'haru-pick-row';
      const left = document.createElement('span');
      left.className = 'haru-pick-left';
      const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
      const sm = document.createElement('small'); sm.textContent = '@' + u.username + (u.uid ? ' · UID ' + formatUid(u.uid) : '');
      const txt = document.createElement('span'); txt.append(st, sm);
      left.append(buildUserAvatar(u), txt);
      const addBtn = document.createElement('span');
      addBtn.className = 'haru-mini-btn is-primary';
      addBtn.textContent = '+ Add';
      row.append(left, addBtn);
      row.onclick = async () => {
        await apiJson('conversations/update', { convId: conv.id, addMembers: [u.username] });
        await refreshConversations();
        openGroupInfoModal();
      };
      addList.append(row);
    }

    if (!$('haruGroupInfo').open) $('haruGroupInfo').showModal();
  }

  $('haruGroupInfoBtn').onclick = openGroupInfoModal;
  $('openGroupFromSettings').onclick = openGroupInfoModal;

  $('haruGroupRenameForm').onsubmit = async e => {
    e.preventDefault();
    const conv = activeConv();
    if (!conv) return;
    try {
      await apiJson('conversations/update', { convId: conv.id, name: $('haruGroupRenameInput').value.trim() });
      $('haruGroupInfoStatus').textContent = 'Group name updated.';
      await refreshConversations();
      await window.__haruRefreshRoom?.();
    } catch (ex) { $('haruGroupInfoStatus').textContent = ex.message; }
  };

  $('haruGroupLeaveBtn').onclick = async () => {
    const conv = activeConv();
    if (!conv || !confirm('Leave this group chat?')) return;
    await apiJson('conversations/update', { convId: conv.id, leave: true });
    $('haruGroupInfo').close();
    await refreshConversations();
  };

  // Admin Invite Codes Dialog
  async function loadInvitesModal() {
    $('options')?.open && $('options').close();
    const status = $('haruInviteStatus');
    const listEl = $('haruInviteList');
    status.textContent = 'Loading…';
    if (!$('haruInvites').open) $('haruInvites').showModal();
    try {
      const { invites } = await apiJson('invites');
      status.textContent = '';
      listEl.replaceChildren();
      if (!invites.length) {
        const p = document.createElement('p');
        p.className = 'haru-hint';
        p.textContent = 'No invite codes yet. Generate one above to invite friends.';
        listEl.append(p);
        return;
      }
      for (const inv of invites) {
        const spent = inv.revoked || (inv.uses >= inv.maxUses) || (inv.expiresAt && Date.now() > inv.expiresAt);
        const card = document.createElement('div');
        card.className = 'haru-invite-card' + (spent ? ' is-spent' : '');
        const left = document.createElement('div');
        const code = document.createElement('code'); code.textContent = inv.code;
        const meta = document.createElement('small');
        const usedNames = (inv.usedBy || []).map(x => '@' + x.username).join(', ');
        meta.textContent = [
          inv.note || '',
          `${inv.uses}/${inv.maxUses} used`,
          inv.revoked ? 'Revoked' : (inv.expiresAt && Date.now() > inv.expiresAt ? 'Expired' : ''),
          usedNames ? 'Used by ' + usedNames : ''
        ].filter(Boolean).join(' · ');
        left.append(code, meta);
        const acts = document.createElement('div');
        acts.className = 'haru-invite-actions';
        if (!spent) {
          const copyBtn = document.createElement('button');
          copyBtn.type = 'button'; copyBtn.className = 'haru-mini-btn'; copyBtn.textContent = 'Copy';
          copyBtn.onclick = () => copyText(inv.code, copyBtn, status);
          const revBtn = document.createElement('button');
          revBtn.type = 'button'; revBtn.className = 'haru-mini-btn is-danger'; revBtn.textContent = 'Revoke';
          revBtn.onclick = async () => {
            await apiJson('invites/revoke', { code: inv.code });
            loadInvitesModal();
          };
          acts.append(copyBtn, revBtn);
        }
        card.append(left, acts);
        listEl.append(card);
      }
    } catch (ex) { status.textContent = ex.message; }
  }

  $('haruInvitesBtn').onclick = loadInvitesModal;
  $('openInvitesFromSettings').onclick = loadInvitesModal;

  $('haruInviteCreateForm').onsubmit = async e => {
    e.preventDefault();
    const status = $('haruInviteStatus');
    try {
      const { invite } = await apiJson('invites', {
        note: $('haruInviteNote').value.trim(),
        maxUses: Number($('haruInviteUses').value) || 1,
        expiresInDays: Number($('haruInviteDays').value) || 0
      });
      $('haruInviteNote').value = '';
      try { await navigator.clipboard.writeText(invite.code); status.textContent = 'Created & copied ' + invite.code; }
      catch { status.textContent = 'Created ' + invite.code; }
      await loadInvitesModal();
    } catch (ex) { status.textContent = ex.message; }
  };

  // Nicknames Dialog (dynamic for all members of the active DM, Group, or Preview)
  $('openNicknames').onclick = () => {
    $('options')?.open && $('options').close();
    const state = window.__haruGetRoomState?.();
    const members = state?.latest?.members || activeConv()?.members || [];
    const currentNames = state?.latest?.nicknames || {};
    const list = $('haruNicknamesList');
    list.replaceChildren();
    $('haruNicknamesStatus').textContent = '';
    for (const m of members) {
      const info = users.find(u => u.username === m);
      const label = m === 'preview_bot' ? (activeConv()?.title || 'Haru Preview') : (info?.displayName || m);
      const wrap = document.createElement('label');
      wrap.className = 'haru-field';
      const sp = document.createElement('span');
      sp.textContent = m === 'preview_bot' ? (label + ' (Preview)') : (label + ' (@' + m + ')');
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.maxLength = 32;
      inp.dataset.member = m;
      inp.value = currentNames[m] || '';
      inp.placeholder = label;
      wrap.append(sp, inp);
      list.append(wrap);
    }
    $('haruNicknames').showModal();
  };

  $('haruNicknamesForm').onsubmit = async e => {
    e.preventDefault();
    if (!activeConvId) return;
    const patch = {};
    for (const inp of $('haruNicknamesList').querySelectorAll('input[data-member]')) {
      patch[inp.dataset.member] = inp.value.trim();
    }
    const status = $('haruNicknamesStatus');
    status.textContent = 'Saving…';
    try {
      await roomPost('nicknames', patch);
      $('haruNicknames').close();
      await window.__haruRefreshRoom?.();
    } catch (ex) { status.textContent = ex.message; }
  };

  // ===== WEB H&J-CLONED FULL-SCREEN LIQUID-GLASS SETTINGS (#options when !window.HJApp) =====
  let webSettingsReady = false;
  let webOptRefs = null;

  function makeSvg(pathD, cls) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    if (cls) svg.setAttribute('class', cls);
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', pathD);
    svg.append(p);
    return svg;
  }

  function styleWebOptRow(btn, label, subtitle, iconD) {
    btn.classList.add('haru-opt-row');
    const ico = document.createElement('span');
    ico.className = 'haru-opt-ico';
    ico.append(makeSvg(iconD));
    const copy = document.createElement('span');
    copy.className = 'haru-opt-copy';
    const main = document.createElement('span');
    main.textContent = label;
    copy.append(main);
    if (subtitle) {
      const sm = document.createElement('small');
      sm.textContent = subtitle;
      copy.append(sm);
    }
    const end = document.createElement('span');
    end.style.cssText = 'display:inline-flex;align-items:center;gap:6px';
    const val = document.createElement('span');
    val.style.cssText = 'font-size:.78rem;font-weight:620;color:var(--haru-muted)';
    end.append(val, makeSvg('m9 5 7 7-7 7', 'haru-opt-chev'));
    btn.replaceChildren(ico, copy, end);
    return val;
  }

  function syncWebSettingsAvatar() {
    if (!webOptRefs || !me) return;
    webOptRefs.avInit.textContent = (me.displayName || me.username || 'H').charAt(0).toUpperCase();
    const url = avatarUrl(me.username);
    if (url) {
      webOptRefs.avImg.src = url;
      webOptRefs.avImg.onload = () => { webOptRefs.avImg.hidden = false; };
      webOptRefs.avImg.onerror = () => { webOptRefs.avImg.hidden = true; };
      webOptRefs.remPhotoBtn.hidden = false;
      webOptRefs.pickPhotoBtn.textContent = 'Change photo / GIF';
    } else {
      webOptRefs.avImg.hidden = true;
      webOptRefs.avImg.removeAttribute('src');
      webOptRefs.remPhotoBtn.hidden = true;
      webOptRefs.pickPhotoBtn.textContent = 'Add photo / GIF';
    }
  }

  function updateWebSettingsValues() {
    if (!webOptRefs || !me) return;
    webOptRefs.name.textContent = me.displayName || me.username;
    webOptRefs.sub.textContent = '@' + me.username + (me.bio ? ' · ' + me.bio : '');
    webOptRefs.uidCode.textContent = formatUid(me.uid);
    syncWebSettingsAvatar();
    const pending = (friendsState.incoming || []).length;
    const fCount = (friendsState.friends || []).length;
    webOptRefs.friendsVal.textContent = pending ? (pending + ' pending') : String(fCount);
    webOptRefs.quickEmojiVal.textContent = window.__hjQuickEmoji?.get?.() || '❤️';
    const state = window.__haruGetRoomState?.()?.latest;
    webOptRefs.pinsVal.textContent = String(state?.pinnedIds?.length || 0);
    const hasRoom = Boolean(activeConvId);
    webOptRefs.sharedGroup.hidden = !hasRoom;
    const isAdmin = me.role === 'admin';
    webOptRefs.adminGroup.hidden = !isAdmin;
    if (isAdmin) {
      webOptRefs.previewVal.textContent = existingPreview() ? 'Active (1/1)' : 'Create';
    }
  }

  function openWebQuickEmojiPicker() {
    let dlg = $('haruWebQuickEmojiDlg');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'haruWebQuickEmojiDlg';
      dlg.className = 'haru-dialog';
      dlg.innerHTML = `
        <div class="haru-dlg-head">
          <h2>Quick emoji</h2>
          <button type="button" class="haru-icon-btn" aria-label="Close"><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
        </div>
        <div class="haru-dlg-body">
          <p class="haru-hint">Tap to send instantly · Hold to grow bigger in chat.</p>
          <div id="haruWebQuickGrid" style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px"></div>
          <p id="haruWebQuickStatus" class="haru-hint" role="status"></p>
        </div>`;
      dlg.querySelector('.haru-icon-btn').onclick = () => dlg.close();
      document.body.append(dlg);
    }
    const choices = ['❤️', '🫶', '🥹', '😂', '🔥', '✨', '👍', '🥳', '💙', '🌙', '☕', '🎉', '🫡', '😍', '🙏', '💯', '🦋', '🌸'];
    const grid = $('haruWebQuickGrid');
    const st = $('haruWebQuickStatus');
    st.textContent = '';
    const current = window.__hjQuickEmoji?.get?.() || '❤️';
    grid.replaceChildren();
    for (const em of choices) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = em;
      b.className = 'haru-mini-btn' + (em === current ? ' is-primary' : '');
      b.style.cssText = 'font-size:1.35rem;height:44px;padding:0;display:grid;place-items:center';
      b.onclick = async () => {
        st.textContent = 'Saving…';
        try {
          await window.__hjQuickEmoji?.set(em);
          updateWebSettingsValues();
          dlg.close();
        } catch (ex) { st.textContent = ex.message; }
      };
      grid.append(b);
    }
    dlg.showModal();
  }

  async function openWebSharedPhotos() {
    let dlg = $('haruWebPhotosDlg');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'haruWebPhotosDlg';
      dlg.className = 'haru-dialog';
      dlg.innerHTML = `
        <div class="haru-dlg-head">
          <h2>Shared photos</h2>
          <button type="button" class="haru-icon-btn" aria-label="Close"><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
        </div>
        <div class="haru-dlg-body">
          <p id="haruWebPhotosStatus" class="haru-hint" role="status"></p>
          <div id="haruWebPhotosGrid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;max-height:360px;overflow-y:auto"></div>
        </div>`;
      dlg.querySelector('.haru-icon-btn').onclick = () => dlg.close();
      document.body.append(dlg);
    }
    const grid = $('haruWebPhotosGrid');
    const st = $('haruWebPhotosStatus');
    grid.replaceChildren();
    st.textContent = 'Loading shared photos…';
    dlg.showModal();
    try {
      const res = await fetch('/api/haru/c/' + encodeURIComponent(activeConvId) + '/photos', { cache: 'no-store' });
      const data = await res.json();
      const groups = data.groups || [];
      let count = 0;
      for (const g of groups) {
        for (let i = 0; i < (g.count || 1); i++) {
          count++;
          const url = '/api/haru/c/' + encodeURIComponent(activeConvId) + '/file/' + g.id + (i ? '/' + i : '');
          const a = document.createElement('a');
          a.href = url;
          a.target = '_blank';
          a.style.cssText = 'display:block;aspect-ratio:1;border-radius:12px;overflow:hidden;border:1px solid var(--edge);background:var(--haru-input-bg)';
          const im = document.createElement('img');
          im.src = url;
          im.alt = 'Shared photo';
          im.loading = 'lazy';
          im.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
          a.append(im);
          grid.append(a);
        }
      }
      st.textContent = count ? (count + (count === 1 ? ' photo in this chat' : ' photos in this chat')) : 'No photos shared in this chat yet.';
    } catch { st.textContent = 'Could not load shared photos.'; }
  }

  function initWebSettingsUI() {
    if (window.HJApp || webSettingsReady) return;
    webSettingsReady = true;
    window.__haruWebSettings = true;

    const opt = $('options');
    if (!opt) return;
    const h2 = opt.querySelector('h2');
    const closeForm = opt.querySelector('form[method=dialog]');
    const closeBtn = closeForm?.querySelector('button');
    const devP = $('device');
    if (devP) devP.hidden = true;

    const head = document.createElement('div');
    head.className = 'haru-opt-head';
    if (closeBtn) {
      closeBtn.className = 'haru-icon-btn';
      closeBtn.setAttribute('aria-label', 'Close settings');
      closeBtn.replaceChildren(makeSvg('m15 5-7 7 7 7'));
    }
    if (closeForm) head.append(closeForm);
    if (h2) { h2.textContent = 'Chat settings'; head.append(h2); }

    // Profile Hero Card (exact H&J profile card + UID & Edit Profile)
    const prof = document.createElement('section');
    prof.className = 'haru-opt-profile';
    const profTop = document.createElement('div');
    profTop.style.cssText = 'display:flex;align-items:center;gap:12px';
    const av = document.createElement('span');
    av.className = 'haru-me-avatar';
    av.style.cssText = 'width:54px;height:54px;font-size:1.25rem';
    const avInit = document.createElement('span'); avInit.textContent = 'H';
    const avImg = document.createElement('img'); avImg.alt = ''; avImg.hidden = true;
    av.append(avInit, avImg);
    const pCopy = document.createElement('div');
    pCopy.style.cssText = 'flex:1;min-width:0';
    const pName = document.createElement('strong');
    pName.style.cssText = 'display:block;font-size:1.08rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    const pSub = document.createElement('small');
    pSub.style.cssText = 'display:block;font-size:.78rem;color:var(--haru-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    pCopy.append(pName, pSub);
    profTop.append(av, pCopy);

    const uidStrip = document.createElement('div');
    uidStrip.className = 'haru-uid-banner';
    uidStrip.style.padding = '8px 11px';
    const uidLeft = document.createElement('div');
    const uidLbl = document.createElement('small'); uidLbl.textContent = 'Your UID';
    const uidCode = document.createElement('code'); uidCode.style.fontSize = '1rem'; uidCode.textContent = '--------';
    uidLeft.append(uidLbl, uidCode);
    const uidCopy = document.createElement('button');
    uidCopy.type = 'button'; uidCopy.className = 'haru-mini-btn is-primary'; uidCopy.textContent = 'Copy UID';
    uidCopy.onclick = () => copyText(me?.uid || '', uidCopy);
    uidStrip.append(uidLeft, uidCopy);

    const photoActions = document.createElement('div');
    photoActions.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px';
    const pickPhotoBtn = document.createElement('button');
    pickPhotoBtn.type = 'button'; pickPhotoBtn.className = 'haru-mini-btn'; pickPhotoBtn.textContent = 'Add photo / GIF';
    const remPhotoBtn = document.createElement('button');
    remPhotoBtn.type = 'button'; remPhotoBtn.className = 'haru-mini-btn is-danger'; remPhotoBtn.textContent = 'Remove photo'; remPhotoBtn.hidden = true;
    const photoStatus = document.createElement('small');
    photoStatus.style.cssText = 'width:100%;font-size:.75rem;color:var(--haru-muted)';
    const photoInput = document.createElement('input');
    photoInput.type = 'file'; photoInput.accept = 'image/gif,image/jpeg,image/png,image/webp'; photoInput.hidden = true;
    photoActions.append(pickPhotoBtn, remPhotoBtn, photoInput, photoStatus);

    pickPhotoBtn.onclick = () => photoInput.click();
    photoInput.onchange = async () => {
      const file = photoInput.files[0]; photoInput.value = '';
      if (!file) return;
      pickPhotoBtn.disabled = remPhotoBtn.disabled = true;
      photoStatus.textContent = 'Saving…';
      try {
        let payload;
        const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name || '');
        if (isGif) {
          if (file.size > Math.floor(2.8 * 1024 * 1024)) throw new Error('Choose a GIF up to 2.8 MB.');
          const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(new Error('Could not read GIF.')); r.readAsDataURL(file); });
          payload = { data: b64, type: 'image/gif' };
        } else {
          const src = URL.createObjectURL(file);
          try {
            const im = new Image(); im.src = src; await im.decode();
            const side = Math.min(im.naturalWidth, im.naturalHeight);
            const c = document.createElement('canvas'); c.width = c.height = Math.min(side, 320);
            const ctx = c.getContext('2d'); ctx.fillStyle = '#edf2fa'; ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, c.width, c.height);
            payload = { jpeg: c.toDataURL('image/jpeg', 0.86).split(',')[1] };
          } finally { URL.revokeObjectURL(src); }
        }
        const r = await apiJson('profile', payload);
        profiles[me.username] = r.revision;
        photoStatus.textContent = isGif ? 'Animated GIF profile updated.' : 'Profile photo updated.';
        updateMeBar();
        syncWebSettingsAvatar();
        await window.__haruRefreshRoom?.();
      } catch (ex) { photoStatus.textContent = ex.message; }
      finally { pickPhotoBtn.disabled = remPhotoBtn.disabled = false; }
    };
    remPhotoBtn.onclick = async () => {
      pickPhotoBtn.disabled = remPhotoBtn.disabled = true;
      photoStatus.textContent = 'Removing…';
      try {
        await apiJson('profile', { remove: true });
        profiles[me.username] = null;
        photoStatus.textContent = 'Profile photo removed.';
        updateMeBar();
        syncWebSettingsAvatar();
        await window.__haruRefreshRoom?.();
      } catch (ex) { photoStatus.textContent = ex.message; }
      finally { pickPhotoBtn.disabled = remPhotoBtn.disabled = false; }
    };

    prof.append(profTop, uidStrip, photoActions);

    function makeGroup(label) {
      const sec = document.createElement('section'); sec.className = 'haru-opt-group';
      const hd = document.createElement('h3'); hd.textContent = label;
      const card = document.createElement('div'); card.className = 'haru-opt-card';
      sec.append(hd, card);
      return { sec, card };
    }

    const acctGroup = makeGroup('Account & friends');
    const sharedGroup = makeGroup('Shared conversation');
    const adminGroup = makeGroup('Admin tools');

    styleWebOptRow($('openProfileEdit'), 'Edit profile & account', 'Display name, bio & password', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 20a8 8 0 0 1 16 0');
    const friendsVal = styleWebOptRow($('openFriendsFromSettings'), 'Friends & UID', 'Add friends by UID & manage requests', 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19 8v6M16 11h6');
    acctGroup.card.append($('openProfileEdit'), $('openFriendsFromSettings'));

    styleWebOptRow($('openPlanner'), 'Calendar & Planner', 'Events, date plans, countdowns & to-dos', 'M5 5h14a2 2 0 0 1 2 2v13H3V7a2 2 0 0 1 2-2zm-2 5h18M8 3v4m8-4v4');
    styleWebOptRow($('openNicknames'), 'Nicknames', 'Custom display names in this chat', 'M4 5h16v11h-6l-5 4v-4H4zM8 9h8m-8 3h5');

    const quickEmojiBtn = document.createElement('button');
    quickEmojiBtn.type = 'button';
    const quickEmojiVal = styleWebOptRow(quickEmojiBtn, 'Quick emoji', 'Tap to send · Hold to make bigger', 'M12 21C9.7 19.6 2 14.5 2 8.6a5.45 5.45 0 0 1 10-3.1 5.45 5.45 0 0 1 10 3.1c0 5.9-7.7 11-10 12.4Z');
    quickEmojiBtn.onclick = () => { opt.close(); openWebQuickEmojiPicker(); };

    styleWebOptRow($('openSearch'), 'Search messages', 'Find texts, links, photos & files', 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13Zm4.6 11.1L20 20');
    const pinsVal = styleWebOptRow($('openPins'), 'Pinned messages', '', 'M8 3h8m-7 0v6l-4 4v2h14v-2l-4-4V3m-3 12v6');

    const sharedPhotosBtn = document.createElement('button');
    sharedPhotosBtn.type = 'button';
    styleWebOptRow(sharedPhotosBtn, 'Shared photos', 'Browse images from this conversation', 'M7 3h12a2 2 0 0 1 2 2v12H7zM7 14l5-5 4 4 2-2 3 3M16 7h.2M3 7v12a2 2 0 0 0 2 2h12');
    sharedPhotosBtn.onclick = () => { opt.close(); void openWebSharedPhotos(); };

    styleWebOptRow($('openGroupFromSettings'), 'Group info & members', 'Rename group or manage members', 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a3.5 3.5 0 0 1 0 6.74');

    sharedGroup.card.append(
      $('openPlanner'),
      $('openNicknames'),
      quickEmojiBtn,
      $('openSearch'),
      $('openPins'),
      sharedPhotosBtn,
      $('openGroupFromSettings')
    );

    const previewVal = styleWebOptRow($('openPreviewFromSettings'), 'UI Preview chat', 'Admin sandbox (1 max) to test themes & layout', 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Zm10 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z');
    styleWebOptRow($('openInvitesFromSettings'), 'Invite codes', 'Generate or revoke sign-up invite codes', 'M15 7a4 4 0 1 0-3.8 5.2L5 18.4V21h2.6l1.7-1.7v-2h2l1.6-1.6A4 4 0 0 0 15 7Z');
    adminGroup.card.append($('openPreviewFromSettings'), $('openInvitesFromSettings'));

    opt.replaceChildren(head, prof, acctGroup.sec, sharedGroup.sec, adminGroup.sec, devP, $('native'));

    webOptRefs = {
      avInit, avImg, pickPhotoBtn, remPhotoBtn,
      name: pName, sub: pSub, uidCode,
      friendsVal, quickEmojiVal, pinsVal, previewVal,
      sharedGroup: sharedGroup.sec, adminGroup: adminGroup.sec
    };

    document.addEventListener('hj:quick-emoji', updateWebSettingsValues);
    document.addEventListener('hj:pins', updateWebSettingsValues);
    opt.addEventListener('click', e => { if (e.target === opt) opt.close(); });
  }

  function openWebOptions() {
    initWebSettingsUI();
    updateWebSettingsValues();
    $('options').showModal();
  }

  if (!window.HJApp) {
    initWebSettingsUI();
    $('settings').onclick = openWebOptions;
  }

  // Sync sidebar when active room updates
  document.addEventListener('haru:room-feed', event => {
    const feed = event.detail;
    const conv = activeConv();
    if (conv && feed) {
      conv.unread = feed.unread || 0;
      if (feed.profiles) { profiles = { ...profiles, ...feed.profiles }; updateMeBar(); }
      renderConversations();
      updateWebSettingsValues();
    }
  });

  // Boot Haru
  (async () => {
    try {
      const session = await apiJson('session');
      if (session.signedIn) enterSignedIn(session);
      else showAuth();
    } catch {
      showAuth();
    }
  })();
})();
