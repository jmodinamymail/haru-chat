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
  let convTab = 'all';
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

  async function apiJson(path, body, timeoutMs = 20000) {
    const res = await fetch('/api/haru/' + path, {
      cache: 'no-store',
      signal: AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined,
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
    const activeCallConv = window.__haruActiveCallConv?.() || '';
    const list = conversations.filter(c => {
      if (convTab === 'dm' && c.type !== 'dm') return false;
      if (convTab === 'group' && c.type !== 'group') return false;
      if (convTab === 'unread' && !((Number(c.unread) || 0) > 0 && c.id !== activeConvId)) return false;
      if (!needle) return true;
      return (c.title || '').toLowerCase().includes(needle) || (c.lastMessagePreview || '').toLowerCase().includes(needle);
    });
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
      const box = document.createElement('div');
      box.className = 'haru-conv-empty';
      const p = document.createElement('p');
      p.className = 'haru-hint';
      p.textContent = convTab === 'unread'
        ? 'You’re all caught up.'
        : conversations.length
          ? 'No matching conversations.'
          : 'No conversations yet. Add a friend by UID or tap New to start.';
      box.append(p);
      convListEl.append(box);
      return;
    }

    for (const conv of list) {
      const isPreview = Boolean(conv.isPreview || conv.type === 'preview');
      const hasUnread = (Number(conv.unread) || 0) > 0 && conv.id !== activeConvId;
      const inCall = Boolean(activeCallConv && activeCallConv === conv.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'haru-conv-item'
        + (conv.id === activeConvId ? ' is-active' : '')
        + (hasUnread ? ' has-unread' : '');
      btn.setAttribute('role', 'listitem');

      const av = document.createElement('span');
      av.className = 'haru-conv-av' + (isPreview ? ' is-preview' : conv.type === 'group' ? ' is-group' : '');
      if (conv.type === 'group') {
        av.append(makeSvg('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a3.5 3.5 0 0 1 0 6.74'));
      } else {
        av.textContent = (conv.title || 'H').charAt(0).toUpperCase();
      }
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
      } else if (conv.type === 'group') {
        const tag = document.createElement('span');
        tag.className = 'haru-tag-pill is-group';
        tag.textContent = String((conv.members || []).length);
        titleWrap.append(tag);
      }
      const time = document.createElement('time');
      time.textContent = fmtShortTime(conv.lastMessageAt || conv.createdAt);
      top.append(titleWrap, time);

      const bot = document.createElement('span');
      bot.className = 'haru-conv-bottom';
      const prev = document.createElement('span');
      prev.textContent = conv.lastMessagePreview || (isPreview ? 'UI Preview · Simulate messages' : conv.type === 'group' ? ((conv.members || []).length + ' members') : 'Start chatting…');
      bot.append(prev);

      if (inCall) {
        const livePill = document.createElement('span');
        livePill.className = 'haru-ring-pill';
        livePill.append(makeSvg('M4 10v4h3.5l4.5 4V6L7.5 10H4Zm12.5-1.5a5 5 0 0 1 0 7'), document.createTextNode(conv.type === 'group' ? ('Voice · ' + (conv.voice?.count || 1)) : 'In call'));
        bot.append(livePill);
      } else if (conv.voice?.count > 0) {
        const voicePill = document.createElement('span');
        voicePill.className = 'haru-ring-pill';
        voicePill.append(makeSvg('M4 10v4h3.5l4.5 4V6L7.5 10H4Zm12.5-1.5a5 5 0 0 1 0 7'), document.createTextNode(String(conv.voice.count) + ' in voice'));
        bot.append(voicePill);
      } else if (conv.ringing) {
        const ring = document.createElement('span');
        ring.className = 'haru-ring-pill';
        ring.textContent = 'Ringing';
        bot.append(ring);
      } else if (hasUnread) {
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
    window.__hjCallNative?.('appReady').catch(() => {});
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
    window.__haruFinishOpening?.();
    window.__hjCallNative?.('appReady').catch(() => {});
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

  try {
    const savedRemember = localStorage.getItem('haru-stay-signed-in');
    if (savedRemember === '0') {
      if ($('haruLoginRemember')) $('haruLoginRemember').checked = false;
      if ($('haruRegRemember')) $('haruRegRemember').checked = false;
    }
  } catch {}

  $('haruLoginForm').onsubmit = async e => {
    e.preventDefault();
    const err = $('haruLoginErr');
    err.hidden = true;
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    const remember = $('haruLoginRemember') ? $('haruLoginRemember').checked : true;
    try { localStorage.setItem('haru-stay-signed-in', remember ? '1' : '0'); } catch {}
    try {
      const session = await apiJson('auth/login', {
        username: $('haruLoginUser').value.trim(),
        password: $('haruLoginPass').value,
        remember
      });
      $('haruLoginPass').value = '';
      window.__hjCallNative?.('flushCookies').catch(() => {});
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
    const remember = $('haruRegRemember') ? $('haruRegRemember').checked : true;
    try { localStorage.setItem('haru-stay-signed-in', remember ? '1' : '0'); } catch {}
    try {
      const session = await apiJson('auth/register', {
        inviteCode: $('haruRegCode').value.trim(),
        username: $('haruRegUser').value.trim(),
        displayName: $('haruRegName').value.trim(),
        password: $('haruRegPass').value,
        remember
      });
      $('haruRegPass').value = '';
      window.__hjCallNative?.('flushCookies').catch(() => {});
      enterSignedIn(session);
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    } finally { btn.disabled = false; }
  };

  $('haruLogoutBtn').onclick = async () => {
    try { await window.__haruEndActiveCall?.(); } catch {}
    try { await apiJson('auth/logout', {}); } catch {}
    window.__hjCallNative?.('flushCookies').catch(() => {});
    showAuth();
  };

  // Close buttons + backdrop dismiss on all Haru dialogs
  for (const closeBtn of document.querySelectorAll('[data-close-dialog]')) {
    closeBtn.onclick = () => closeBtn.closest('dialog')?.close();
  }
  for (const dlg of document.querySelectorAll('dialog.haru-dialog')) {
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  }
  const convTabsEl = $('haruConvTabs');
  if (convTabsEl) {
    convTabsEl.addEventListener('click', e => {
      const btn = e.target.closest('button[data-conv-tab]');
      if (!btn) return;
      convTab = btn.dataset.convTab || 'all';
      for (const tab of convTabsEl.querySelectorAll('button[data-conv-tab]')) {
        tab.setAttribute('aria-selected', String(tab === btn));
      }
      renderConversations();
    });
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
  const openSettingsAction = () => {
    setDrawerOpen(false);
    if (window.__hjOpenChatSettings) window.__hjOpenChatSettings();
    else openWebOptions();
  };
  $('haruProfileBtn').onclick = openSettingsAction;
  if ($('haruSideSettingsBtn')) $('haruSideSettingsBtn').onclick = openSettingsAction;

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
      txt.className = 'haru-pick-copy';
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
      txt.className = 'haru-pick-copy';
      const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
      const sm = document.createElement('small'); sm.textContent = 'Pending · @' + u.username + (u.uid ? ' · UID ' + formatUid(u.uid) : '');
      txt.append(st, sm);
      left.append(buildUserAvatar(u), txt);
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button'; cancelBtn.className = 'haru-mini-btn is-cancel'; cancelBtn.textContent = 'Cancel';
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
        txt.className = 'haru-pick-copy';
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
  function renderDmUserList() {
    const friends = friendsState.friends || [];
    const needle = ($('haruDmFilterInput')?.value || '').trim().toLowerCase();
    const filtered = friends.filter(u => !needle
      || (u.displayName || '').toLowerCase().includes(needle)
      || (u.username || '').toLowerCase().includes(needle)
      || String(u.uid || '').includes(needle.replace(/\s+/g, '')));
    const dmList = $('haruDmUserList');
    dmList.replaceChildren();
    if (!friends.length) {
      const box = document.createElement('div');
      box.className = 'haru-empty-inline';
      const p = document.createElement('p');
      p.className = 'haru-hint';
      p.textContent = 'Add friends using their 8-digit UID first to start a private chat.';
      box.append(p);
      dmList.append(box);
      return;
    }
    if (!filtered.length) {
      const p = document.createElement('p');
      p.className = 'haru-hint';
      p.textContent = 'No matching friends.';
      dmList.append(p);
      return;
    }
    for (const u of filtered) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'haru-pick-row';
      const left = document.createElement('span');
      left.className = 'haru-pick-left';
      const txt = document.createElement('span');
      txt.className = 'haru-pick-copy';
      const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
      const sm = document.createElement('small'); sm.textContent = '@' + u.username + (u.uid ? ' · UID ' + formatUid(u.uid) : '');
      txt.append(st, sm);
      left.append(buildUserAvatar(u), txt);
      const go = document.createElement('span');
      go.className = 'haru-mini-btn is-primary';
      go.textContent = 'Chat';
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
  if ($('haruDmFilterInput')) $('haruDmFilterInput').oninput = renderDmUserList;

  async function openNewChatModal(mode = 'dm') {
    setDrawerOpen(false);
    await refreshFriends();
    const friends = friendsState.friends || [];
    if ($('haruDmFilterInput')) $('haruDmFilterInput').value = '';
    renderDmUserList();

    const grpList = $('haruGroupUserList');
    const selCountEl = $('haruGroupSelCount');
    const updateSelCount = () => {
      const n = grpList.querySelectorAll('input:checked').length;
      if (selCountEl) selCountEl.textContent = n + ' selected';
    };
    grpList.replaceChildren();
    if (!friends.length) {
      const box = document.createElement('div');
      box.className = 'haru-empty-inline';
      const p = document.createElement('p');
      p.className = 'haru-hint';
      p.textContent = 'Add at least one friend by UID to create a group chat.';
      box.append(p);
      grpList.append(box);
    } else {
      for (const u of friends) {
        const label = document.createElement('label');
        label.className = 'haru-pick-row haru-check-row';
        const left = document.createElement('span');
        left.className = 'haru-pick-left';
        const txt = document.createElement('span');
        txt.className = 'haru-pick-copy';
        const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
        const sm = document.createElement('small'); sm.textContent = '@' + u.username + (u.uid ? ' · UID ' + formatUid(u.uid) : '');
        txt.append(st, sm);
        left.append(buildUserAvatar(u), txt);
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = u.username;
        cb.className = 'haru-check-input';
        const mark = document.createElement('span');
        mark.className = 'haru-check-mark';
        mark.setAttribute('aria-hidden', 'true');
        mark.append(makeSvg('m5 12 4.5 4.5L19 7'));
        cb.onchange = () => {
          label.classList.toggle('is-selected', cb.checked);
          updateSelCount();
        };
        label.append(left, cb, mark);
        grpList.append(label);
      }
    }
    updateSelCount();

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
      txt.className = 'haru-pick-copy';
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
      const txt = document.createElement('span'); txt.className = 'haru-pick-copy'; txt.append(st, sm);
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
      if ($('haruInviteCount')) $('haruInviteCount').textContent = String(invites.length);
      listEl.replaceChildren();
      if (!invites.length) {
        const box = document.createElement('div');
        box.className = 'haru-empty-inline';
        const p = document.createElement('p');
        p.className = 'haru-hint';
        p.textContent = 'No invite codes yet. Generate a pass above to invite friends.';
        box.append(p);
        listEl.append(box);
        return;
      }
      for (const inv of invites) {
        const expired = Boolean(inv.expiresAt && Date.now() > inv.expiresAt);
        const exhausted = inv.uses >= inv.maxUses;
        const spent = inv.revoked || exhausted || expired;
        const badgeText = inv.revoked ? 'Revoked' : expired ? 'Expired' : exhausted ? 'Used' : 'Active';
        const card = document.createElement('div');
        card.className = 'haru-invite-card' + (spent ? ' is-spent' : '');
        const left = document.createElement('div');
        left.className = 'haru-invite-copy';
        const topLine = document.createElement('div');
        topLine.className = 'haru-invite-top';
        const code = document.createElement('code'); code.textContent = inv.code;
        const pill = document.createElement('span');
        pill.className = 'haru-invite-status-pill' + (spent ? ' is-muted' : ' is-active');
        pill.textContent = badgeText;
        topLine.append(code, pill);
        const meta = document.createElement('small');
        const usedNames = (inv.usedBy || []).map(x => '@' + x.username).join(', ');
        meta.textContent = [
          inv.note || '',
          `${inv.uses}/${inv.maxUses} used`,
          usedNames ? 'by ' + usedNames : ''
        ].filter(Boolean).join(' · ');
        left.append(topLine, meta);
        const acts = document.createElement('div');
        acts.className = 'haru-invite-actions';
        if (!spent) {
          const copyBtn = document.createElement('button');
          copyBtn.type = 'button'; copyBtn.className = 'haru-mini-btn is-primary'; copyBtn.textContent = 'Copy';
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

  function styleWebOptRow(btn, label, subtitle, iconD, tone = '') {
    if (!btn) return null;
    btn.classList.add('haru-opt-row');
    const ico = document.createElement('span');
    ico.className = 'haru-opt-ico' + (tone ? ' ' + tone : '');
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
      webOptRefs.pickPhotoBtn.lastElementChild.textContent = 'Update';
    } else {
      webOptRefs.avImg.hidden = true;
      webOptRefs.avImg.removeAttribute('src');
      webOptRefs.remPhotoBtn.hidden = true;
      webOptRefs.pickPhotoBtn.lastElementChild.textContent = 'Photo / GIF';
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
    if (webOptRefs.chatNav) webOptRefs.chatNav.hidden = !hasRoom;
    if (webOptRefs.mediaNav) webOptRefs.mediaNav.hidden = !hasRoom;
    const isAdmin = me.role === 'admin';
    if (webOptRefs.adminNav) webOptRefs.adminNav.hidden = !isAdmin;
    if (webOptRefs.adminRailLabel) webOptRefs.adminRailLabel.hidden = !isAdmin;
    if (isAdmin && webOptRefs.previewVal) {
      webOptRefs.previewVal.textContent = existingPreview() ? 'Active (1/1)' : 'Create';
    }
    if (webOptRefs.ensureValidTab) webOptRefs.ensureValidTab();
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
          <div id="haruWebPhotosGrid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:7px;max-height:360px;overflow-y:auto"></div>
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
      const gallery = [];
      for (const g of groups) {
        for (let i = 0; i < (g.count || 1); i++) {
          const url = '/api/haru/c/' + encodeURIComponent(activeConvId) + '/file/' + g.id + (i ? '/' + i : '');
          const idx = gallery.length;
          gallery.push({ url, name: 'Shared photo ' + (idx + 1), meta: 'Shared in conversation' });
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.setAttribute('aria-label', 'Open shared photo ' + (idx + 1));
          btn.style.cssText = 'display:block;width:100%;aspect-ratio:1;padding:0;margin:0;border-radius:13px;overflow:hidden;border:1px solid color-mix(in srgb,var(--haru-accent) 20%,var(--edge));background:var(--haru-input-bg)';
          const im = document.createElement('img');
          im.src = url;
          im.alt = 'Shared photo';
          im.loading = 'lazy';
          im.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
          btn.onclick = () => { dlg.close(); window.__hjShowWebDraftPhotos?.(gallery, idx); };
          btn.append(im);
          grid.append(btn);
        }
      }
      const count = gallery.length;
      st.textContent = count ? (count + (count === 1 ? ' photo in this chat' : ' photos in this chat')) : 'No photos shared in this chat yet.';
    } catch { st.textContent = 'Could not load shared photos.'; }
  }

  function initWebCommandBar() {
    if (window.HJApp) return;
    const main = $('haruChatMain');
    const hdr = main?.querySelector(':scope > header');
    const partnerBar = main?.querySelector(':scope > .partner');
    if (!hdr || !partnerBar || partnerBar.dataset.haruUnified === '1') return;
    partnerBar.dataset.haruUnified = '1';
    const drawerBtn = $('haruOpenDrawerBtn');
    const settingsBtn = $('settings');
    if (drawerBtn) partnerBar.prepend(drawerBtn);
    const tools = document.createElement('div');
    tools.className = 'haru-hud-tools';
    tools.setAttribute('role', 'group');
    tools.setAttribute('aria-label', 'Conversation actions');
    for (const id of ['call', 'haruGroupInfoBtn', 'chatSearch']) {
      const node = $(id);
      if (node) tools.append(node);
    }
    if (settingsBtn) {
      settingsBtn.classList.add('haru-hud-icon');
      settingsBtn.setAttribute('aria-label', 'Settings');
      settingsBtn.title = 'Settings';
      settingsBtn.replaceChildren(makeSvg('M10 3h4l.6 2.4 1.5.9 2.4-.7 2 3.5-1.8 1.7v1.8l1.8 1.7-2 3.5-2.4-.7-1.5.9-.6 2.4h-4L9.4 18l-1.5-.9-2.4.7-2-3.5 1.8-1.7v-1.8L3.5 9.1l2-3.5 2.4.7 1.5-.9zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'));
      tools.append(settingsBtn);
    }
    partnerBar.append(tools);
    hdr.classList.add('is-merged');
  }

  function initWebSettingsUI() {
    if (window.HJApp || webSettingsReady) return;
    webSettingsReady = true;
    window.__haruWebSettings = true;
    initWebCommandBar();

    const opt = $('options');
    if (!opt) return;
    const h2 = opt.querySelector('h2');
    const closeForm = opt.querySelector('form[method=dialog]');
    const closeBtn = closeForm?.querySelector('button');
    const devP = $('device');
    if (devP) devP.hidden = true;

    const head = document.createElement('div');
    head.className = 'haru-opt-head';
    if (h2) { h2.textContent = 'My Account'; head.append(h2); }
    if (closeBtn) {
      closeBtn.className = 'haru-icon-btn';
      closeBtn.setAttribute('aria-label', 'Close settings');
      closeBtn.replaceChildren(makeSvg('m7 7 10 10M17 7 7 17'));
    }
    if (closeForm) head.append(closeForm);

    // Discord-inspired Profile Cover Banner Card
    const prof = document.createElement('section');
    prof.className = 'haru-opt-profile';
    const banner = document.createElement('div');
    banner.className = 'haru-prof-banner';
    const profInner = document.createElement('div');
    profInner.className = 'haru-prof-inner';
    const headerRow = document.createElement('div');
    headerRow.className = 'haru-prof-header-row';
    const av = document.createElement('span');
    av.className = 'haru-me-avatar haru-prof-av-ring';
    const avInit = document.createElement('span'); avInit.textContent = 'H';
    const avImg = document.createElement('img'); avImg.alt = ''; avImg.hidden = true;
    const avOnline = document.createElement('span'); avOnline.className = 'haru-me-online';
    av.append(avInit, avImg, avOnline);

    const photoActions = document.createElement('div');
    photoActions.className = 'haru-prof-actions';
    const pickPhotoBtn = document.createElement('button');
    pickPhotoBtn.type = 'button'; pickPhotoBtn.className = 'haru-cam-btn';
    pickPhotoBtn.append(makeSvg('M3 9a2.5 2.5 0 0 1 2.5-2.5H8l1.2-2h5.6l1.2 2h2.5A2.5 2.5 0 0 1 21 9v8.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5Zm12.2 3.8a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0Z'), Object.assign(document.createElement('span'), { textContent: 'Photo / GIF' }));
    const remPhotoBtn = document.createElement('button');
    remPhotoBtn.type = 'button'; remPhotoBtn.className = 'haru-trash-btn'; remPhotoBtn.hidden = true;
    remPhotoBtn.setAttribute('aria-label', 'Remove profile photo'); remPhotoBtn.title = 'Remove photo';
    remPhotoBtn.append(makeSvg('M4 7h16M9 7V4.5h6V7M9.5 11v6M14.5 11v6M6.5 7l1 12.5A1.5 1.5 0 0 0 9 21h6a1.5 1.5 0 0 0 1.5-1.5L17.5 7'));
    const photoInput = document.createElement('input');
    photoInput.type = 'file'; photoInput.accept = 'image/gif,image/jpeg,image/png,image/webp'; photoInput.hidden = true;
    photoActions.append(pickPhotoBtn, remPhotoBtn, photoInput);
    headerRow.append(av, photoActions);

    const pCopy = document.createElement('div');
    pCopy.style.cssText = 'min-width:0';
    const pName = document.createElement('strong');
    pName.style.cssText = 'display:block;font-size:1.12rem;font-weight:750;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    const pSub = document.createElement('small');
    pSub.style.cssText = 'display:block;font-size:.8rem;color:var(--haru-muted);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    const photoStatus = document.createElement('small');
    photoStatus.className = 'haru-prof-status';
    pCopy.append(pName, pSub, photoStatus);

    const uidStrip = document.createElement('div');
    uidStrip.className = 'haru-uid-banner';
    uidStrip.style.padding = '9px 12px';
    const uidLeft = document.createElement('div');
    uidLeft.className = 'haru-uid-copy';
    const uidLbl = document.createElement('small'); uidLbl.textContent = 'Your Haru UID';
    const uidCode = document.createElement('code'); uidCode.style.fontSize = '1.02rem'; uidCode.textContent = '--------';
    uidLeft.append(uidLbl, uidCode);
    const uidCopy = document.createElement('button');
    uidCopy.type = 'button'; uidCopy.className = 'haru-mini-btn is-primary'; uidCopy.textContent = 'Copy UID';
    uidCopy.onclick = () => copyText(me?.uid || '', uidCopy);
    uidStrip.append(uidLeft, uidCopy);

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
            const ctx = c.getContext('2d'); ctx.fillStyle = '#eef0f6'; ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, c.width, c.height);
            payload = { jpeg: c.toDataURL('image/jpeg', 0.86).split(',')[1] };
          } finally { URL.revokeObjectURL(src); }
        }
        const r = await apiJson('profile', payload);
        profiles[me.username] = r.revision;
        photoStatus.textContent = isGif ? 'GIF avatar updated' : 'Avatar updated';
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
        photoStatus.textContent = 'Avatar removed';
        updateMeBar();
        syncWebSettingsAvatar();
        await window.__haruRefreshRoom?.();
      } catch (ex) { photoStatus.textContent = ex.message; }
      finally { pickPhotoBtn.disabled = remPhotoBtn.disabled = false; }
    };

    profInner.append(headerRow, pCopy, uidStrip);
    prof.append(banner, profInner);

    function makeGroup(label) {
      const sec = document.createElement('section'); sec.className = 'haru-opt-group';
      const hd = document.createElement('h3'); hd.textContent = label;
      const card = document.createElement('div'); card.className = 'haru-opt-card';
      sec.append(hd, card);
      return { sec, card };
    }

    const acctGroup = makeGroup('Profile & social');
    const chatGroup = makeGroup('Room controls');
    const mediaGroup = makeGroup('Saved & shared');
    const adminGroup = makeGroup('Workspace tools');

    styleWebOptRow($('openProfileEdit'), 'Edit profile & password', 'Display name, bio & account security', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 20a8 8 0 0 1 16 0', 'is-rose');
    const friendsVal = styleWebOptRow($('openFriendsFromSettings'), 'Friends & UID', 'Add friends by UID & manage requests', 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19 8v6M16 11h6', 'is-emerald');
    acctGroup.card.append($('openProfileEdit'), $('openFriendsFromSettings'));

    styleWebOptRow($('openNicknames'), 'Nicknames', 'Custom display names in this chat', 'M4 5h16v11h-6l-5 4v-4H4zM8 9h8m-8 3h5');
    const quickEmojiBtn = document.createElement('button');
    quickEmojiBtn.type = 'button';
    const quickEmojiVal = styleWebOptRow(quickEmojiBtn, 'Quick emoji', 'Tap to send · Hold to make bigger', 'M12 21C9.7 19.6 2 14.5 2 8.6a5.45 5.45 0 0 1 10-3.1 5.45 5.45 0 0 1 10 3.1c0 5.9-7.7 11-10 12.4Z', 'is-amber');
    quickEmojiBtn.onclick = () => { opt.close(); openWebQuickEmojiPicker(); };
    styleWebOptRow($('openSearch'), 'Search messages', 'Find texts, links, photos & files', 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13Zm4.6 11.1L20 20');
    styleWebOptRow($('openGroupFromSettings'), 'Group info & members', 'Rename group or manage members', 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a3.5 3.5 0 0 1 0 6.74', 'is-emerald');
    chatGroup.card.append($('openNicknames'), quickEmojiBtn, $('openSearch'), $('openGroupFromSettings'));

    const pinsVal = styleWebOptRow($('openPins'), 'Pinned messages', 'Jump to bookmarked messages', 'M8 3h8m-7 0v6l-4 4v2h14v-2l-4-4V3m-3 12v6', 'is-amber');
    const sharedPhotosBtn = document.createElement('button');
    sharedPhotosBtn.type = 'button';
    styleWebOptRow(sharedPhotosBtn, 'Shared photos', 'Browse images from this conversation', 'M7 3h12a2 2 0 0 1 2 2v12H7zM7 14l5-5 4 4 2-2 3 3M16 7h.2M3 7v12a2 2 0 0 0 2 2h12');
    sharedPhotosBtn.onclick = () => { opt.close(); void openWebSharedPhotos(); };
    mediaGroup.card.append($('openPins'), sharedPhotosBtn);

    const previewVal = styleWebOptRow($('openPreviewFromSettings'), 'UI Preview chat', 'Admin sandbox (1 max) to test themes & layout', 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Zm10 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z');
    styleWebOptRow($('openInvitesFromSettings'), 'Invite codes', 'Generate or revoke sign-up invite passes', 'M15 7a4 4 0 1 0-3.8 5.2L5 18.4V21h2.6l1.7-1.7v-2h2l1.6-1.6A4 4 0 0 0 15 7Z', 'is-amber');
    adminGroup.card.append($('openPreviewFromSettings'), $('openInvitesFromSettings'));

    // Categorized Two-Pane Settings Layout
    const rail = document.createElement('nav');
    rail.className = 'haru-set-rail';
    rail.setAttribute('aria-label', 'Settings categories');
    const makeRailLbl = t => { const d = document.createElement('div'); d.className = 'haru-set-rail-label'; d.textContent = t; return d; };
    const makeNav = (id, label, iconD) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'haru-set-nav'; b.dataset.setTab = id;
      b.setAttribute('aria-selected', 'false');
      b.append(makeSvg(iconD), document.createTextNode(label));
      return b;
    };
    const acctNav = makeNav('account', 'My Account', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 20a8 8 0 0 1 16 0');
    const chatNav = makeNav('chat', 'This Chat', 'M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.4 0-2.7-.3-3.9-.9L4 20.5l1.4-4.4A8.4 8.4 0 0 1 4 11.5a8.5 8.5 0 1 1 17 0Z');
    const mediaNav = makeNav('media', 'Media & Pins', 'M7 3h12a2 2 0 0 1 2 2v12H7zM7 14l5-5 4 4 2-2 3 3M3 7v12a2 2 0 0 0 2 2h12');
    const adminRailLabel = makeRailLbl('Workspace');
    const adminNav = makeNav('admin', 'Admin Tools', 'M15 7a4 4 0 1 0-3.8 5.2L5 18.4V21h2.6l1.7-1.7v-2h2l1.6-1.6A4 4 0 0 0 15 7Z');
    rail.append(makeRailLbl('User Settings'), acctNav, makeRailLbl('Chat Settings'), chatNav, mediaNav, adminRailLabel, adminNav);

    const mainCol = document.createElement('div');
    mainCol.className = 'haru-set-main';
    const panes = {
      account: { title: 'My Account', nav: acctNav, el: document.createElement('div') },
      chat: { title: 'This Chat', nav: chatNav, el: document.createElement('div') },
      media: { title: 'Media & Pins', nav: mediaNav, el: document.createElement('div') },
      admin: { title: 'Admin Tools', nav: adminNav, el: document.createElement('div') }
    };
    for (const p of Object.values(panes)) p.el.className = 'haru-set-pane';
    panes.account.el.append(prof, acctGroup.sec);
    panes.chat.el.append(chatGroup.sec);
    panes.media.el.append(mediaGroup.sec);
    panes.admin.el.append(adminGroup.sec);

    let activeSettingsTab = 'account';
    const switchSettingsTab = key => {
      const target = panes[key] && !panes[key].nav.hidden ? key : 'account';
      activeSettingsTab = target;
      if (h2) h2.textContent = panes[target].title;
      for (const [k, p] of Object.entries(panes)) {
        p.nav.setAttribute('aria-selected', String(k === target));
        p.el.hidden = k !== target;
      }
    };
    for (const [k, p] of Object.entries(panes)) {
      p.nav.onclick = () => switchSettingsTab(k);
    }
    switchSettingsTab('account');

    mainCol.append(head, panes.account.el, panes.chat.el, panes.media.el, panes.admin.el, devP, $('native'));
    opt.replaceChildren(rail, mainCol);

    webOptRefs = {
      avInit, avImg, pickPhotoBtn, remPhotoBtn,
      name: pName, sub: pSub, uidCode,
      friendsVal, quickEmojiVal, pinsVal, previewVal,
      chatNav, mediaNav, adminNav, adminRailLabel,
      ensureValidTab: () => switchSettingsTab(activeSettingsTab)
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

  let webComposeDeckReady = false;
  function initWebComposeDeck() {
    if (window.HJApp || webComposeDeckReady) return;
    const compose = $('compose');
    const text = $('text');
    const fileInput = $('file');
    const voice = $('voice');
    const send = $('send');
    if (!compose || !text || !fileInput || !send) return;
    webComposeDeckReady = true;

    const oldLabel = fileInput.closest('label.attach');
    compose.querySelectorAll('.attach').forEach(node => {
      if (node !== oldLabel) node.remove();
    });

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'attach haru-web-attach';
    toggle.setAttribute('aria-label', 'Attachments');
    toggle.setAttribute('aria-expanded', 'false');
    const plusSvg = makeSvg('M5 12h14M12 5v14');
    const closeSvg = makeSvg('m7 7 10 10M17 7 7 17');
    closeSvg.style.position = 'absolute';
    toggle.append(plusSvg, closeSvg);
    if (oldLabel) {
      oldLabel.before(toggle, fileInput);
      oldLabel.remove();
    } else {
      compose.prepend(toggle);
    }
    fileInput.hidden = true;

    const photoInput = document.createElement('input');
    photoInput.type = 'file';
    photoInput.accept = 'image/png,image/jpeg,image/gif,image/webp';
    photoInput.multiple = true;
    photoInput.hidden = true;

    const camFileInput = document.createElement('input');
    camFileInput.type = 'file';
    camFileInput.accept = 'image/jpeg,image/png';
    camFileInput.setAttribute('capture', 'environment');
    camFileInput.hidden = true;

    const deck = document.createElement('div');
    deck.className = 'haru-attach-deck';
    deck.setAttribute('role', 'region');
    deck.setAttribute('aria-label', 'Attach media or files');
    deck.hidden = true;

    function makeDeckCard(cls, title, sub, svgMarkup, onClick, heroTag = '') {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'haru-attach-card ' + cls;
      const ico = document.createElement('span');
      ico.className = 'haru-attach-ico';
      ico.innerHTML = svgMarkup;
      const cp = document.createElement('span');
      cp.className = 'haru-attach-copy';
      const st = document.createElement('strong');
      st.textContent = title;
      const sm = document.createElement('small');
      sm.textContent = sub;
      cp.append(st, sm);
      if (heroTag) {
        const hd = document.createElement('span');
        hd.className = 'haru-attach-head';
        const tag = document.createElement('span');
        tag.className = 'haru-attach-tag';
        tag.textContent = heroTag;
        hd.append(ico, tag);
        card.append(hd, cp);
      } else {
        card.append(ico, cp, makeSvg('m9 6 6 6-6 6', 'haru-attach-chev'));
      }
      card.onclick = onClick;
      return card;
    }

    const setDeckOpen = open => {
      deck.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      plusSvg.style.opacity = open ? '0' : '1';
      closeSvg.style.opacity = open ? '1' : '0';
    };
    setDeckOpen(false);
    toggle.onclick = () => setDeckOpen(deck.hidden);

    async function openCameraModal() {
      setDeckOpen(false);
      if (!navigator.mediaDevices?.getUserMedia) {
        camFileInput.click();
        return;
      }
      let dlg = $('haruWebCamDlg');
      if (!dlg) {
        dlg = document.createElement('dialog');
        dlg.id = 'haruWebCamDlg';
        dlg.className = 'haru-dialog';
        dlg.innerHTML = `
          <div class="haru-dlg-head">
            <h2>Camera</h2>
            <button type="button" class="haru-icon-btn" aria-label="Close"><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
          </div>
          <div class="haru-dlg-body">
            <div style="position:relative;border-radius:16px;overflow:hidden;background:#0e1016;aspect-ratio:4/3;display:grid;place-items:center">
              <video id="haruCamVideo" autoplay playsinline muted style="width:100%;height:100%;object-fit:cover"></video>
              <p id="haruCamStatus" class="haru-hint" style="position:absolute;color:#eef2ff;padding:12px;text-align:center"></p>
            </div>
            <div class="haru-dlg-actions">
              <button type="button" id="haruCamPickBtn" class="haru-btn-secondary">Upload photo</button>
              <button type="button" id="haruCamSnapBtn" class="haru-btn-primary">Capture</button>
            </div>
          </div>`;
        document.body.append(dlg);
      }
      const vid = $('haruCamVideo');
      const st = $('haruCamStatus');
      const snapBtn = $('haruCamSnapBtn');
      const pickBtn = $('haruCamPickBtn');
      let stream = null;
      const stopCam = () => {
        if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
        vid.srcObject = null;
      };
      dlg.onclose = stopCam;
      dlg.querySelector('.haru-icon-btn').onclick = () => dlg.close();
      pickBtn.onclick = () => { dlg.close(); camFileInput.click(); };
      st.textContent = 'Starting camera…';
      snapBtn.disabled = true;
      dlg.showModal();
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (!dlg.open) { stopCam(); return; }
        vid.srcObject = stream;
        st.textContent = '';
        snapBtn.disabled = false;
      } catch {
        st.textContent = 'Camera unavailable — use Upload photo below.';
      }
      snapBtn.onclick = async () => {
        if (!vid.videoWidth || !vid.videoHeight) return;
        const c = document.createElement('canvas');
        c.width = vid.videoWidth; c.height = vid.videoHeight;
        c.getContext('2d').drawImage(vid, 0, 0);
        const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
        if (blob) {
          const snapFile = new File([blob], 'camera-' + Date.now() + '.jpg', { type: 'image/jpeg' });
          window.__hjWebDraftHooks?.attachFiles([snapFile], true);
        }
        dlg.close();
      };
    }

    const photosSvg = '<svg viewBox="0 0 28 28" aria-hidden="true"><rect x="6.5" y="3.5" width="17" height="17" rx="4.5" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2.5"/><rect x="3.5" y="7" width="17.5" height="17.5" rx="4.8" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.85"/><path d="M4.6 20.4l4.5-4.6a1.7 1.7 0 0 1 2.4 0l2.4 2.4 1.6-1.6a1.5 1.5 0 0 1 2.1 0l2.8 2.9" stroke="currentColor" stroke-width="1.85" fill="none"/><circle cx="15.3" cy="12" r="1.7" fill="currentColor" stroke="none"/></svg>';
    const cameraSvg = '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M3.5 9V6.5a3 3 0 0 1 3-3H9M19 3.5h2.5a3 3 0 0 1 3 3V9M24.5 19v2.5a3 3 0 0 1-3 3H19M9 24.5H6.5a3 3 0 0 1-3-3V19" stroke="currentColor" stroke-width="1.9" fill="none"/><circle cx="14" cy="14" r="6.2" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.85"/><circle cx="14" cy="14" r="2.6" fill="currentColor" stroke="none"/><circle cx="19.8" cy="8.2" r="1.2" fill="currentColor" stroke="none"/></svg>';
    const filesSvg = '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M7.5 8.5V5.2a1.7 1.7 0 0 1 1.7-1.7h7.3L20.5 7.5v1" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 10.5a2.8 2.8 0 0 1 2.8-2.8h4.2l2 2.2h9.2a2.8 2.8 0 0 1 2.8 2.8v8.5a3 3 0 0 1-3 3h-15a3 3 0 0 1-3-3v-10.7Z" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="1.85"/><path d="M9.5 16h9M9.5 19.6h5.5" stroke="currentColor" stroke-width="1.8" fill="none"/></svg>';
    deck.append(
      makeDeckCard('is-photos', 'Photos', 'Images & GIFs', photosSvg, () => {
        setDeckOpen(false);
        photoInput.click();
      }, 'Gallery'),
      makeDeckCard('is-cam', 'Camera', 'Quick snap', cameraSvg, openCameraModal),
      makeDeckCard('is-files', 'Browse files', 'PDF, docs & audio', filesSvg, () => {
        setDeckOpen(false);
        fileInput.click();
      })
    );
    compose.append(deck, photoInput, camFileInput);

    for (const inp of [photoInput, camFileInput]) {
      inp.onchange = () => {
        const picked = Array.from(inp.files || []);
        inp.value = '';
        if (picked.length) window.__hjWebDraftHooks?.attachFiles(picked, true);
      };
    }

    if (voice) {
      voice.setAttribute('aria-label', 'Voice note');
      voice.title = 'Record voice note';
      voice.replaceChildren(makeSvg('M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Zm6 8a6 6 0 0 1-12 0M12 17v4M8 21h8'));
    }

    const syncWebSend = () => {
      const hooks = window.__hjWebDraftHooks;
      const isEditing = Boolean(hooks?.isEditing?.() || compose.hasAttribute('data-editing'));
      const hasDraft = Boolean(hooks?.hasReply?.() || hooks?.fileCount?.());
      const empty = !text.value.trim() && !isEditing && !hasDraft;
      if (empty) {
        const em = window.__hjQuickEmoji?.get?.() || '❤️';
        send.dataset.quickHeart = 'true';
        send.dataset.quickEmoji = 'true';
        send.textContent = em;
        send.setAttribute('aria-label', 'Send quick ' + em);
        send.title = 'Tap to send · Hold to grow';
      } else {
        delete send.dataset.quickHeart;
        delete send.dataset.quickEmoji;
        delete send.dataset.heartSize;
        send.style.transform = '';
        send.replaceChildren(makeSvg('M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z'));
        send.setAttribute('aria-label', isEditing ? 'Save edit' : 'Send message');
        send.title = isEditing ? 'Save edit' : 'Send';
      }
    };

    let holdTimer1, holdTimer2;
    const clearHold = () => {
      clearTimeout(holdTimer1);
      clearTimeout(holdTimer2);
      send.style.transform = '';
    };
    send.addEventListener('pointerdown', () => {
      if (send.dataset.quickHeart !== 'true') return;
      send.dataset.heartSize = '1';
      holdTimer1 = setTimeout(() => { send.dataset.heartSize = '2'; send.style.transform = 'scale(1.18)'; }, 210);
      holdTimer2 = setTimeout(() => { send.dataset.heartSize = '3'; send.style.transform = 'scale(1.36)'; }, 520);
    });
    send.addEventListener('pointerup', clearHold);
    send.addEventListener('pointercancel', clearHold);
    send.addEventListener('pointerleave', clearHold);

    text.addEventListener('input', syncWebSend);
    document.addEventListener('hj:chat-draft', syncWebSend);
    document.addEventListener('hj:quick-emoji', syncWebSend);
    compose.addEventListener('submit', () => setTimeout(syncWebSend, 20));
    syncWebSend();
  }

  if (!window.HJApp) {
    initWebSettingsUI();
    initWebComposeDeck();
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
