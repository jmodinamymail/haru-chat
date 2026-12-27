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

  let me = null;
  let users = [];
  let conversations = [];
  let profiles = {};
  let activeConvId = '';
  let globalStream = null;
  let refreshTimer = null;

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

  function avatarUrl(username) {
    const rev = profiles?.[username];
    return /^[a-f0-9]{32}$/.test(rev || '') ? '/api/haru/profile/' + encodeURIComponent(username) + '?v=' + rev : '';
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

  function updateMeBar() {
    if (!me) return;
    $('haruMeName').textContent = me.displayName || me.username;
    $('haruMeHandle').textContent = '@' + me.username + (me.role === 'admin' ? ' · Admin' : '');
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
    if ($('haruEmptyInvitesBtn')) $('haruEmptyInvitesBtn').hidden = !isAdmin;
  }

  function renderConversations() {
    const needle = (convFilterEl?.value || '').trim().toLowerCase();
    const list = conversations.filter(c => !needle || (c.title || '').toLowerCase().includes(needle) || (c.lastMessagePreview || '').toLowerCase().includes(needle));
    convListEl.replaceChildren();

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
      p.textContent = conversations.length ? 'No matching chats.' : 'No chats yet. Tap + to start one.';
      convListEl.append(p);
      return;
    }

    for (const conv of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'haru-conv-item' + (conv.id === activeConvId ? ' is-active' : '');
      btn.setAttribute('role', 'listitem');

      const av = document.createElement('span');
      av.className = 'haru-conv-av' + (conv.type === 'group' ? ' is-group' : '');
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
      const title = document.createElement('strong');
      title.textContent = conv.title || (conv.type === 'group' ? 'Group Chat' : 'Direct Message');
      const time = document.createElement('time');
      time.textContent = fmtShortTime(conv.lastMessageAt || conv.createdAt);
      top.append(title, time);

      const bot = document.createElement('span');
      bot.className = 'haru-conv-bottom';
      const prev = document.createElement('span');
      prev.textContent = conv.lastMessagePreview || (conv.type === 'group' ? (conv.members.length + ' members') : 'Start chatting…');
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

  function activeConv() {
    return conversations.find(c => c.id === activeConvId) || null;
  }

  function syncRoomHeaderButtons() {
    const conv = activeConv();
    const isGroup = conv?.type === 'group';
    $('haruGroupInfoBtn').hidden = !isGroup;
    $('openGroupFromSettings').hidden = !isGroup;
  }

  function selectConversation(convId) {
    setDrawerOpen(false);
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
        } else if (payload.type === 'directory') {
          apiJson('users').then(d => { users = d.users || users; profiles = { ...profiles, ...(d.profiles || {}) }; }).catch(() => {});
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
    if (globalStream) { globalStream.close(); globalStream = null; }
    window.__haruStopRoom?.();
    window.__haruFinishOpening?.();
    authEl.hidden = false;
    appEl.hidden = true;
  }

  function enterSignedIn(session) {
    me = session.user;
    users = session.users || [];
    conversations = session.conversations || [];
    profiles = session.profiles || {};
    authEl.hidden = true;
    appEl.hidden = false;
    updateMeBar();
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
  $('haruCloseDrawerBtn').onclick = () => setDrawerOpen(false);
  drawerBackdrop.onclick = () => setDrawerOpen(false);
  convFilterEl.oninput = renderConversations;
  $('haruProfileBtn').onclick = () => {
    setDrawerOpen(false);
    $('options').showModal();
  };

  // New Chat / Group Dialog
  async function openNewChatModal(mode = 'dm') {
    try {
      const data = await apiJson('users');
      users = data.users || users;
      profiles = { ...profiles, ...(data.profiles || {}) };
    } catch {}
    const others = users.filter(u => u.username !== me?.username);

    const dmList = $('haruDmUserList');
    dmList.replaceChildren();
    if (!others.length) {
      const p = document.createElement('p');
      p.className = 'haru-hint';
      p.textContent = me?.role === 'admin'
        ? 'No other accounts yet. Generate an invite code so friends can join!'
        : 'No other accounts have joined yet.';
      dmList.append(p);
    } else {
      for (const u of others) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'haru-pick-row';
        const left = document.createElement('span');
        left.className = 'haru-pick-left';
        const av = document.createElement('span');
        av.className = 'haru-me-avatar';
        av.textContent = (u.displayName || u.username).charAt(0).toUpperCase();
        const txt = document.createElement('span');
        const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
        const sm = document.createElement('small'); sm.textContent = '@' + u.username;
        txt.append(st, sm);
        left.append(av, txt);
        const go = document.createElement('span');
        go.className = 'haru-mini-btn';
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
    for (const u of others) {
      const label = document.createElement('label');
      label.className = 'haru-pick-row';
      const left = document.createElement('span');
      left.className = 'haru-pick-left';
      const av = document.createElement('span');
      av.className = 'haru-me-avatar';
      av.textContent = (u.displayName || u.username).charAt(0).toUpperCase();
      const txt = document.createElement('span');
      const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
      const sm = document.createElement('small'); sm.textContent = '@' + u.username;
      txt.append(st, sm);
      left.append(av, txt);
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = u.username;
      label.append(left, cb);
      grpList.append(label);
    }

    const switchTab = m => {
      const isDm = m === 'dm';
      $('haruNewDmTab').setAttribute('aria-selected', String(isDm));
      $('haruNewGroupTab').setAttribute('aria-selected', String(!isDm));
      $('haruNewDmPane').hidden = !isDm;
      $('haruNewGroupPane').hidden = isDm;
      $('haruGroupErr').hidden = true;
    };
    $('haruNewDmTab').onclick = () => switchTab('dm');
    $('haruNewGroupTab').onclick = () => switchTab('group');
    switchTab(mode);
    $('haruGroupNameInput').value = '';
    $('haruNewChat').showModal();
  }

  $('haruNewChatBtn').onclick = () => openNewChatModal('dm');
  $('haruEmptyNewDm').onclick = () => openNewChatModal('dm');
  $('haruEmptyNewGroup').onclick = () => openNewChatModal('group');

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
    try {
      const data = await apiJson('users');
      users = data.users || users;
    } catch {}
    $('haruGroupRenameInput').value = conv.name || '';
    $('haruGroupInfoStatus').textContent = '';

    const memList = $('haruGroupMembersList');
    memList.replaceChildren();
    for (const uname of conv.members) {
      const info = users.find(u => u.username === uname);
      const row = document.createElement('div');
      row.className = 'haru-pick-row';
      row.style.cursor = 'default';
      const left = document.createElement('span');
      left.className = 'haru-pick-left';
      const av = document.createElement('span');
      av.className = 'haru-me-avatar';
      av.textContent = (info?.displayName || uname).charAt(0).toUpperCase();
      const txt = document.createElement('span');
      const st = document.createElement('strong');
      st.textContent = (info?.displayName || uname) + (uname === me.username ? ' (You)' : '');
      const sm = document.createElement('small');
      sm.textContent = '@' + uname + (uname === conv.createdBy ? ' · Creator' : '');
      txt.append(st, sm);
      left.append(av, txt);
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

    const candidates = users.filter(u => !conv.members.includes(u.username));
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
      const sm = document.createElement('small'); sm.textContent = '@' + u.username;
      const txt = document.createElement('span'); txt.append(st, sm);
      left.append(txt);
      const addBtn = document.createElement('span');
      addBtn.className = 'haru-mini-btn';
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
          copyBtn.onclick = async () => {
            try { await navigator.clipboard.writeText(inv.code); copyBtn.textContent = 'Copied!'; setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1500); }
            catch { status.textContent = 'Code: ' + inv.code; }
          };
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

  // Nicknames Dialog (dynamic for all members of the active DM or Group)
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
      const wrap = document.createElement('label');
      wrap.className = 'haru-field';
      const sp = document.createElement('span');
      sp.textContent = (info?.displayName || m) + ' (@' + m + ')';
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.maxLength = 32;
      inp.dataset.member = m;
      inp.value = currentNames[m] || '';
      inp.placeholder = info?.displayName || m;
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
      const res = await fetch('/api/haru/c/' + encodeURIComponent(activeConvId) + '/nicknames', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not save nicknames.');
      $('haruNicknames').close();
      await window.__haruRefreshRoom?.();
    } catch (ex) { status.textContent = ex.message; }
  };

  // Sync sidebar when active room updates
  document.addEventListener('haru:room-feed', event => {
    const feed = event.detail;
    const conv = activeConv();
    if (conv && feed) {
      conv.unread = feed.unread || 0;
      if (feed.profiles) { profiles = { ...profiles, ...feed.profiles }; updateMeBar(); }
      renderConversations();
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
