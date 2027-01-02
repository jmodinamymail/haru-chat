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
  let bondsState = { bonds: [], incoming: [], outgoing: [] };
  let profiles = {};
  let banners = {};
  let activeConvId = '';
  let convTab = 'all';
  let webOptRefs = null;

  // ===== UNIFIED APPEARANCE & PRIORITY DARK MODE ENGINE (Web + Android) =====
  const APPEARANCE_KEY = 'haru-appearance';
  const darkMql = window.matchMedia?.('(prefers-color-scheme:dark)');
  const validAppearance = v => (v === 'dark' || v === 'light' || v === 'auto') ? v : 'auto';
  let currentAppearance = (() => {
    const nativeMode = typeof window.__haruNativeAppearance === 'string' ? window.__haruNativeAppearance : '';
    if (nativeMode === 'dark' || nativeMode === 'light' || nativeMode === 'auto') return nativeMode;
    try { return validAppearance(localStorage.getItem(APPEARANCE_KEY)); } catch { return 'auto'; }
  })();

  function computeDarkState(mode) {
    if (mode === 'dark') return { isDark: true, isPriorityDark: false };
    if (mode === 'light') return { isDark: false, isPriorityDark: false };
    return { isDark: Boolean(darkMql?.matches), isPriorityDark: false };
  }

  function syncAppearanceButtons() {
    const { isDark } = computeDarkState(currentAppearance);
    const isExplicitDark = currentAppearance === 'dark';
    const sideBtn = $('haruDarkToggleBtn');
    if (sideBtn) {
      sideBtn.setAttribute('aria-pressed', String(isDark));
      sideBtn.classList.toggle('is-dark-on', isDark);
      sideBtn.title = isDark ? 'Dark mode ON (click for Light)' : 'Enable dark mode';
      sideBtn.innerHTML = isDark
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.3M12 19.2v2.3M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.3M19.2 12h2.3M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 14.6A8.5 8.5 0 0 1 9.4 3.6a8.5 8.5 0 1 0 11 11Z"/></svg>';
    }
    const authThemeBtn = $('haruAuthThemeBtn');
    if (authThemeBtn) {
      authThemeBtn.setAttribute('aria-pressed', String(isDark));
      authThemeBtn.innerHTML = isDark
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.3M12 19.2v2.3M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.3M19.2 12h2.3M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg><span>Light mode</span>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.4 14.6A8.5 8.5 0 0 1 9.4 3.6a8.5 8.5 0 1 0 11 11Z"/></svg><span>Dark mode</span>';
    }
    if (webOptRefs) {
      if (webOptRefs.appAutoBtn) webOptRefs.appAutoBtn.setAttribute('aria-pressed', String(currentAppearance === 'auto'));
      if (webOptRefs.appLightBtn) webOptRefs.appLightBtn.setAttribute('aria-pressed', String(currentAppearance === 'light'));
      if (webOptRefs.appDarkBtn) webOptRefs.appDarkBtn.setAttribute('aria-pressed', String(isExplicitDark));
      if (webOptRefs.appSub) {
        webOptRefs.appSub.textContent = isExplicitDark
          ? 'Dark mode active with dark-adapted room themes'
          : currentAppearance === 'light'
            ? 'Always light mode with room theme adaptation'
            : (isDark ? 'Following system dark mode with room themes' : 'Following system light mode with room themes');
      }
      if (webOptRefs.appBadge) {
        webOptRefs.appBadge.textContent = isExplicitDark ? 'Dark' : currentAppearance === 'light' ? 'Light' : 'Auto';
      }
    }
  }

  function applyAppearance(nextMode, syncNative = true) {
    currentAppearance = validAppearance(nextMode);
    const { isDark } = computeDarkState(currentAppearance);
    const root = document.documentElement;
    root.classList.add('haru-appearance-switching');
    root.dataset.haruAppearance = currentAppearance;
    root.dataset.haruDark = isDark ? 'true' : 'false';
    root.dataset.haruDarkPriority = 'false';
    root.style.colorScheme = isDark ? 'dark' : 'light';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#17171b' : '#f8f8fa');
    try { localStorage.setItem(APPEARANCE_KEY, currentAppearance); } catch {}
    if (syncNative && window.__hjCallNative) {
      void window.__hjCallNative('chatAppearance', { mode: currentAppearance }).catch(() => {});
    }
    syncAppearanceButtons();
    document.dispatchEvent(new CustomEvent('haru:appearance-changed', {
      detail: { mode: currentAppearance, isDark, isPriorityDark: false }
    }));
    void root.offsetWidth;
    requestAnimationFrame(() => root.classList.remove('haru-appearance-switching'));
  }

  window.__haruAppearance = {
    get: () => currentAppearance,
    isDark: () => computeDarkState(currentAppearance).isDark,
    isPriorityDark: () => false,
    set: mode => applyAppearance(mode, true),
    toggleDark: () => {
      if (computeDarkState(currentAppearance).isDark) {
        applyAppearance('light', true);
      } else {
        applyAppearance('dark', true);
      }
    }
  };
  applyAppearance(currentAppearance, false);
  darkMql?.addEventListener?.('change', () => {
    if (currentAppearance === 'auto') applyAppearance('auto', false);
  });

  const BOND_META = {
    partner: {
      label: 'Partner',
      short: 'Partner',
      icon: 'M8.2 15.5a3.5 3.5 0 0 1 0-7c2.4 0 3.8 3.5 3.8 3.5s1.4 3.5 3.8 3.5a3.5 3.5 0 0 0 0-7c-2.4 0-3.8 3.5-3.8 3.5s-1.4 3.5-3.8 3.5Z'
    },
    best_friends: {
      label: 'Best Friends',
      short: 'Bestie',
      icon: 'M12 3.5 14.3 9.7 20.5 12 14.3 14.3 12 20.5 9.7 14.3 3.5 12 9.7 9.7Z'
    },
    close_friends: {
      label: 'Close Friends',
      short: 'Close',
      icon: 'M9.5 7.5H7.2a4.5 4.5 0 0 0 0 9h2.3M14.5 7.5h2.3a4.5 4.5 0 0 1 0 9h-2.3M8.8 12h6.4'
    }
  };

  function makeBondCrest(tier, compact = false) {
    const meta = BOND_META[tier];
    if (!meta) return null;
    const pill = document.createElement('span');
    pill.className = 'haru-bond-crest' + (compact ? ' is-compact' : '');
    pill.dataset.tier = tier;
    pill.title = meta.label;
    pill.append(makeSvg(meta.icon));
    if (!compact) {
      const sp = document.createElement('span');
      sp.textContent = meta.label;
      pill.append(sp);
    }
    return pill;
  }
  let globalStream = null;
  let refreshTimer = null;
  let previewTypingTimer = null;
  let sampleReplyIdx = 0;

  const sampleReplies = [
    'Hey! Testing the new theme palette, contrast looks super crisp.',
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
  window.__haruAvatarUrl = avatarUrl;

  function groupAvatarUrl(convOrId, explicitRev) {
    const conv = typeof convOrId === 'string' ? conversations.find(c => c.id === convOrId) : convOrId;
    const id = typeof convOrId === 'string' ? convOrId : conv?.id;
    const rev = explicitRev !== undefined ? explicitRev : conv?.avatarRev;
    return id && /^[a-f0-9]{32}$/.test(rev || '')
      ? '/api/haru/group-avatar/' + encodeURIComponent(id) + '?v=' + rev
      : '';
  }
  window.__haruGroupAvatarUrl = groupAvatarUrl;

  function bannerUrl(username) {
    const rev = banners?.[username];
    return /^[a-f0-9]{32}$/.test(rev || '') ? '/api/haru/banner/' + encodeURIComponent(username) + '?v=' + rev : '';
  }

  function moveSlideIndicator(rail, indicator, activeBtn) {
    if (!rail || !indicator) return;
    if (!activeBtn || activeBtn.hidden || !rail.offsetWidth) {
      indicator.style.opacity = '0';
      return;
    }
    indicator.style.opacity = '1';
    indicator.style.width = activeBtn.offsetWidth + 'px';
    indicator.style.transform = 'translateX(' + activeBtn.offsetLeft + 'px)';
  }

  function syncConvTabIndicator() {
    const rail = $('haruConvTabs');
    const ind = rail?.querySelector('.haru-conv-indicator');
    const active = rail?.querySelector('button[aria-selected="true"]');
    moveSlideIndicator(rail, ind, active);
  }
  if (typeof ResizeObserver === 'function') {
    const convRailObs = new ResizeObserver(() => syncConvTabIndicator());
    const initRail = $('haruConvTabs');
    if (initRail) convRailObs.observe(initRail);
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
        const label = btn.querySelector('[data-copy-label]') || btn;
        const prev = label.textContent;
        btn.dataset.copied = 'true';
        label.textContent = 'Copied';
        setTimeout(() => {
          delete btn.dataset.copied;
          label.textContent = prev;
        }, 1400);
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
    if (open) requestAnimationFrame(syncConvTabIndicator);
  }

  // Smart intent-verified swipe-left on empty chat canvas space -> open Conversations drawer
  // Zero prompts: verifies pure empty space + strict horizontal dominance + travel OR flick velocity
  (() => {
    const stageEl = document.querySelector('.haru-stage');
    const sidebarEl = $('haruSidebar');
    if (!stageEl) return;
    const hint = document.createElement('div');
    hint.className = 'haru-swipe-conv-hint';
    hint.setAttribute('aria-hidden', 'true');
    hint.hidden = true;
    hint.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h11"/></svg><span>Chats</span>';
    document.body.append(hint);

    const canSwipeToConversations = () => {
      if (!me || document.documentElement.dataset.hjChatBubble === 'true') return false;
      if (!window.matchMedia('(max-width: 820px)').matches) return false;
      if (appEl?.classList.contains('is-drawer-open')) return false;
      if (document.querySelector('dialog[open]')) return false;
      return true;
    };

    const isPureEmptyCanvas = target => {
      if (!target) return false;
      if (target.closest('article,.pending-message,.chat-reply-group,.chat-reply-card,.haru-rx-badge,.hj-reaction-badge,.haru-msg-seen-btn,.chat-voice-note,button,a,input,textarea,select,video,audio,img,details,summary,[contenteditable="true"],#compose,.partner,#call-strip,#voice-lounge,#haruPreviewBar')) {
        return false;
      }
      return Boolean(target.closest('#history,#haruEmpty'));
    };

    const activePane = () => (!emptyEl.hidden ? emptyEl : chatMainEl);
    let swipe = null;

    function resetVisual(animated = true) {
      const pane = activePane();
      stageEl.classList.remove('is-swipe-dragging');
      if (animated) {
        stageEl.classList.add('is-swipe-spring');
        setTimeout(() => stageEl.classList.remove('is-swipe-spring'), 240);
      }
      if (pane) pane.style.transform = '';
      hint.classList.remove('is-armed');
      hint.style.opacity = '0';
      hint.style.transform = 'translate3d(28px,-50%,0) scale(.84)';
      setTimeout(() => { if (!swipe) hint.hidden = true; }, 160);
    }

    stageEl.addEventListener('touchstart', e => {
      if (!e.touches || e.touches.length !== 1 || !canSwipeToConversations()) { swipe = null; return; }
      const t = e.touches[0];
      // Exclude system edge-back gesture zones (left/right 22px)
      if (t.clientX < 22 || t.clientX > window.innerWidth - 22) return;
      if (!isPureEmptyCanvas(e.target)) return;
      const now = performance.now();
      swipe = {
        id: t.identifier,
        startX: t.clientX,
        startY: t.clientY,
        lastX: t.clientX,
        lastY: t.clientY,
        startAt: now,
        samples: [{ x: t.clientX, t: now }],
        locked: false,
        aborted: false,
        armed: false
      };
    }, { passive: true });

    stageEl.addEventListener('touchmove', e => {
      if (!swipe || swipe.aborted) return;
      if (e.touches.length !== 1) { swipe = null; resetVisual(true); return; }
      const t = [...e.touches].find(x => x.identifier === swipe.id);
      if (!t) return;
      const dx = t.clientX - swipe.startX;
      const dy = t.clientY - swipe.startY;
      const absX = Math.abs(dx), absY = Math.abs(dy);
      const now = performance.now();
      swipe.lastX = t.clientX;
      swipe.lastY = t.clientY;
      swipe.samples.push({ x: t.clientX, t: now });
      while (swipe.samples.length > 6 && now - swipe.samples[0].t > 95) swipe.samples.shift();

      if (!swipe.locked) {
        if (Math.hypot(dx, dy) < 18) return;
        // Require deliberate left swipe with strong horizontal dominance (~28 deg cone)
        if (dx >= 0 || absY >= 14 && absX < absY * 1.9 || absX < absY * 1.9) {
          swipe.aborted = true;
          return;
        }
        swipe.locked = true;
        stageEl.classList.remove('is-swipe-spring');
        stageEl.classList.add('is-swipe-dragging');
        hint.hidden = false;
        const clampedY = Math.max(96, Math.min(window.innerHeight - 110, swipe.startY));
        hint.style.top = Math.round(clampedY) + 'px';
      }

      // Abort if user starts drifting vertically after locking
      if (absY > 78) {
        swipe.aborted = true;
        resetVisual(true);
        return;
      }

      if (e.cancelable) e.preventDefault();
      const travel = Math.max(0, -dx);
      const commitDist = Math.min(126, Math.max(88, window.innerWidth * 0.27));
      const progress = Math.min(1, travel / commitDist);
      const dampShift = travel <= 40 ? travel * 0.34 : 13.6 + (travel - 40) * 0.14;
      const pane = activePane();
      if (pane) pane.style.transform = `translate3d(${-Math.min(28, dampShift).toFixed(1)}px,0,0)`;
      hint.style.opacity = String(Math.min(1, progress * 1.25).toFixed(3));
      const slideX = Math.max(0, 26 * (1 - progress));
      const sc = 0.86 + 0.14 * progress;
      hint.style.transform = `translate3d(${slideX.toFixed(1)}px,-50%,0) scale(${sc.toFixed(3)})`;
      const nowArmed = travel >= commitDist;
      if (nowArmed !== swipe.armed) {
        swipe.armed = nowArmed;
        hint.classList.toggle('is-armed', nowArmed);
        if (nowArmed) { try { navigator.vibrate?.(10); } catch {} }
      }
    }, { passive: false });

    function finishEmptySwipe(e, cancelled = false) {
      if (!swipe) return;
      const cur = swipe;
      swipe = null;
      if (cancelled || cur.aborted || !cur.locked) {
        if (cur.locked) resetVisual(true);
        return;
      }
      const dx = cur.lastX - cur.startX;
      const dy = cur.lastY - cur.startY;
      const travel = Math.max(0, -dx);
      const absY = Math.abs(dy);
      const now = performance.now();
      const elapsed = Math.max(1, now - cur.startAt);
      const oldest = cur.samples[0] || { x: cur.startX, t: cur.startAt };
      const dt = Math.max(12, now - oldest.t);
      const vxLeft = (oldest.x - cur.lastX) / dt; // positive when moving left
      const commitDist = Math.min(126, Math.max(88, window.innerWidth * 0.27));
      const deliberatePull = travel >= commitDist && travel >= absY * 1.65 && vxLeft >= -0.05;
      const crispFlick = travel >= 64 && vxLeft >= 0.52 && travel >= absY * 2.15 && elapsed <= 340;
      resetVisual(true);
      if (absY < 76 && (deliberatePull || crispFlick)) {
        setDrawerOpen(true);
      }
    }
    stageEl.addEventListener('touchend', e => finishEmptySwipe(e, false), { passive: true });
    stageEl.addEventListener('touchcancel', e => finishEmptySwipe(e, true), { passive: true });

    // Symmetric swipe-left on open drawer/backdrop to close conversations list smoothly
    let drawerSwipe = null;
    const onDrawerStart = e => {
      if (!e.touches || e.touches.length !== 1 || !appEl?.classList.contains('is-drawer-open')) return;
      if (!window.matchMedia('(max-width: 820px)').matches) return;
      if (e.target.closest('input,textarea')) return;
      drawerSwipe = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now(), locked: false, aborted: false };
    };
    const onDrawerMove = e => {
      if (!drawerSwipe || drawerSwipe.aborted || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - drawerSwipe.x;
      const dy = e.touches[0].clientY - drawerSwipe.y;
      if (!drawerSwipe.locked) {
        if (Math.hypot(dx, dy) < 18) return;
        if (dx >= 0 || Math.abs(dx) < Math.abs(dy) * 1.7) { drawerSwipe.aborted = true; return; }
        drawerSwipe.locked = true;
      }
      drawerSwipe.lastX = e.touches[0].clientX;
      drawerSwipe.lastY = e.touches[0].clientY;
    };
    const onDrawerEnd = () => {
      if (!drawerSwipe) return;
      const cur = drawerSwipe;
      drawerSwipe = null;
      if (cur.aborted || !cur.locked || typeof cur.lastX !== 'number') return;
      const travel = cur.x - cur.lastX;
      if (travel >= 68) setDrawerOpen(false);
    };
    sidebarEl?.addEventListener('touchstart', onDrawerStart, { passive: true });
    sidebarEl?.addEventListener('touchmove', onDrawerMove, { passive: true });
    sidebarEl?.addEventListener('touchend', onDrawerEnd, { passive: true });
    sidebarEl?.addEventListener('touchcancel', () => { drawerSwipe = null; }, { passive: true });
  })();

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
    const pending = (friendsState.incoming || []).length + (bondsState.incoming || []).length;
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
    const isAdmin = me.role === 'admin';
    $('haruMeLabel').textContent = 'Admin';
    $('haruMeLabel').hidden = !isAdmin;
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
    $('haruInvitesBtn').hidden = !isAdmin;
    $('openInvitesFromSettings').hidden = !isAdmin;
    $('openPreviewFromSettings').hidden = !isAdmin;
    if ($('openAdminUsersFromSettings')) $('openAdminUsersFromSettings').hidden = !isAdmin;
    if ($('openAdminMediaFromSettings')) $('openAdminMediaFromSettings').hidden = !isAdmin;
    if ($('haruQuickPreview')) $('haruQuickPreview').hidden = !isAdmin;
    if ($('haruNewPreviewTab')) $('haruNewPreviewTab').hidden = !isAdmin;
    if ($('haruEmptyInvitesBtn')) $('haruEmptyInvitesBtn').hidden = !isAdmin;
    if ($('haruEmptyPreview')) $('haruEmptyPreview').hidden = !isAdmin;
    if ($('haruMyUidCode')) $('haruMyUidCode').textContent = formatUid(me.uid);
    if ($('haruProfUidCode')) $('haruProfUidCode').textContent = formatUid(me.uid);
    publishMeState();
    syncGlobalChatMuteUI();
    updateWebSettingsValues();
  }

  function syncGlobalChatMuteUI() {
    const muted = Boolean(me?.chatMuted);
    const compose = $('compose');
    const bar = $('haruMutedBar');
    if (compose) compose.hidden = muted;
    if (bar) {
      bar.hidden = !muted;
      if (muted) {
        const cm = me?.chatMute || {};
        const untilTxt = cm.mode === 'temporary' && cm.until
          ? (' until ' + new Date(cm.until).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))
          : '';
        if ($('haruMutedBarTitle')) $('haruMutedBarTitle').textContent = 'Chat muted' + (cm.mode === 'temporary' ? ' (temporary)' : '') + ' · Read-only';
        if ($('haruMutedBarSub')) {
          const reasonPart = cm.reason ? (' · Reason: ' + cm.reason) : '';
          $('haruMutedBarSub').textContent = 'You can browse and read chats, but sending messages is paused' + untilTxt + '.' + reasonPart;
        }
      }
    }
    document.documentElement.toggleAttribute('data-haru-chat-muted', muted);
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
    let dmCount = 0;
    let groupCount = 0;
    let unreadConvs = 0;
    for (const c of conversations) {
      if (c.type === 'dm') dmCount++;
      else if (c.type === 'group') groupCount++;
      if (c.id !== activeConvId && (Number(c.unread) || 0) > 0) {
        totalUnread += Number(c.unread) || 0;
        unreadConvs++;
      }
    }
    const tabCounts = { all: conversations.length, dm: dmCount, group: groupCount, unread: unreadConvs };
    for (const [k, count] of Object.entries(tabCounts)) {
      const badge = document.querySelector('#haruConvTabs [data-tab-cnt="' + k + '"]');
      if (badge) {
        badge.hidden = count <= 0;
        badge.textContent = count > 99 ? '99+' : String(count);
      }
    }
    requestAnimationFrame(syncConvTabIndicator);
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
      const hasMention = Boolean(conv.hasMentionUnread) && conv.id !== activeConvId;
      const isMuted = Boolean(conv.muted);
      const inCall = Boolean(activeCallConv && activeCallConv === conv.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'haru-conv-item'
        + (conv.id === activeConvId ? ' is-active' : '')
        + (hasUnread ? ' has-unread' : '')
        + (isMuted ? ' is-muted' : '');
      btn.setAttribute('role', 'listitem');

      const av = document.createElement('span');
      av.className = 'haru-conv-av' + (isPreview ? ' is-preview' : conv.type === 'group' ? ' is-group' : '');
      if (conv.type === 'group') {
        av.append(makeSvg('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a3.5 3.5 0 0 1 0 6.74'));
        const gSrc = groupAvatarUrl(conv);
        if (gSrc) {
          const im = document.createElement('img');
          im.src = gSrc;
          im.alt = '';
          im.onerror = () => im.remove();
          av.append(im);
        }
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
      } else if (conv.bondTier) {
        const crest = makeBondCrest(conv.bondTier, true);
        if (crest) titleWrap.append(crest);
      }
      if (isMuted) {
        const muteIcon = document.createElement('span');
        muteIcon.className = 'haru-mute-ico';
        muteIcon.title = 'Muted (mentions & admins still notify)';
        muteIcon.setAttribute('aria-label', 'Muted');
        muteIcon.append(makeSvg('M13.73 21a2 2 0 0 1-3.46 0M18.63 13A17.9 17.9 0 0 1 18 8M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14M18 8a6 6 0 0 0-9.33-5M2 2l20 20'));
        titleWrap.append(muteIcon);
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
      } else if (hasMention) {
        const badge = document.createElement('span');
        badge.className = 'haru-badge is-mention';
        badge.title = 'You were mentioned';
        badge.textContent = conv.unread > 1 ? ('@ · ' + (conv.unread > 99 ? '99+' : conv.unread)) : '@';
        bot.append(badge);
      } else if (hasUnread) {
        const badge = document.createElement('span');
        badge.className = 'haru-badge' + (isMuted ? ' is-muted' : '');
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
    const isDm = conv?.type === 'dm';
    $('haruGroupInfoBtn').hidden = !isGroup;
    $('openGroupFromSettings').hidden = !isGroup;
    if ($('openChatmateProfile')) {
      $('openChatmateProfile').hidden = !conv;
    }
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
    document.dispatchEvent(new CustomEvent('haru:active-conv', { detail: { conv: conv || null } }));
    updateWebSettingsValues();
  }

  window.__haruGetActiveConv = activeConv;
  window.__haruSelectConv = id => selectConversation(id);

  async function toggleConversationMute(convId, nextMuted) {
    const cid = convId || activeConvId;
    if (!cid) throw new Error('Select a conversation first.');
    const conv = conversations.find(c => c.id === cid);
    if (conv && conv.canMute === false) {
      throw new Error(conv.peerIsAdmin ? 'Admin accounts cannot be muted.' : 'This conversation cannot be muted.');
    }
    const want = typeof nextMuted === 'boolean' ? nextMuted : !Boolean(conv?.muted);
    const res = await apiJson('conversations/mute', { convId: cid, muted: want });
    if (conv) conv.muted = Boolean(res.muted);
    renderConversations();
    updateWebSettingsValues();
    syncGroupMuteButton();
    document.dispatchEvent(new CustomEvent('haru:active-conv', { detail: { conv: activeConv() || null } }));
    return res;
  }
  window.__haruToggleMute = toggleConversationMute;

  function syncGroupMuteButton() {
    const btn = $('haruGiActMute');
    const lbl = $('haruGiActMuteLbl');
    if (!btn) return;
    const conv = activeConv();
    const isMuted = Boolean(conv?.muted);
    btn.setAttribute('aria-pressed', String(isMuted));
    btn.classList.toggle('is-muted', isMuted);
    if (lbl) lbl.textContent = isMuted ? 'Muted' : 'Mute';
    const ico = btn.querySelector('.haru-gi-tool-ico, .haru-gi-act-ico');
    if (ico) {
      ico.replaceChildren(makeSvg(isMuted
        ? 'M13.73 21a2 2 0 0 1-3.46 0M18.63 13A17.9 17.9 0 0 1 18 8M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14M18 8a6 6 0 0 0-9.33-5M2 2l20 20'
        : 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4'));
    }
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
    const roomState = window.__haruGetRoomState?.();
    if (convId === activeConvId && roomState?.convId === convId && roomState?.live) {
      target.unread = 0;
      target.hasMentionUnread = false;
      chatMainEl.hidden = false;
      emptyEl.hidden = true;
      renderConversations();
      syncRoomHeaderButtons();
      void window.__haruRefreshRoom?.();
      return;
    }
    activeConvId = convId;
    target.unread = 0;
    target.hasMentionUnread = false;
    chatMainEl.hidden = false;
    emptyEl.hidden = true;
    const msgsEl = $('messages');
    if (msgsEl) {
      msgsEl.classList.remove('haru-room-fade');
      void msgsEl.offsetWidth;
      msgsEl.classList.add('haru-room-fade');
    }
    try { localStorage.setItem('haru-last-conv', convId); } catch {}
    const url = new URL(location.href);
    url.searchParams.set('c', convId);
    history.replaceState(null, '', url.pathname + url.search);
    renderConversations();
    syncRoomHeaderButtons();
    window.__haruStartRoom?.(convId, {
      title: target.title,
      type: target.type,
      online: target.online,
      members: target.members
    });
  }

  window.__haruOpenDeepLink = async opts => {
    if (!me) return false;
    const { convId, message, call, answer, settings, voice } = opts || {};
    window.__haruFinishOpening?.();
    if (convId) {
      if (!conversations.some(c => c.id === convId)) {
        await refreshConversations();
      }
      if (conversations.some(c => c.id === convId)) {
        selectConversation(convId);
      }
    }
    if (message) setTimeout(() => window.__hjFindMessage?.(message), 120);
    if (call) setTimeout(() => window.__hjShowIncomingCall?.(call, Boolean(answer)), 120);
    if (settings === 'profile') setTimeout(() => openSettingsAction(), 80);
    if (voice) setTimeout(() => window.__hjStartVoiceCall?.(), 120);
    return true;
  };

  let globalHiddenAt = 0;
  document.addEventListener('haru:pageshow', () => {
    if (!me) return;
    void refreshConversations();
    void refreshFriends();
    connectGlobalEvents();
  });

  document.addEventListener('haru:resume-connection', () => {
    if (!me) return;
    window.__haruFinishOpening?.();
    void refreshConversations();
    void refreshFriends();
    const stale = !globalStream || globalStream.readyState === 2
      || (lastGlobalEventAt && Date.now() - lastGlobalEventAt > 28000)
      || (globalHiddenAt && Date.now() - globalHiddenAt > 8000);
    globalHiddenAt = 0;
    if (stale) connectGlobalEvents();
  });

  document.addEventListener('haru:voice-changed', () => {
    if (me) void refreshConversations();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      globalHiddenAt = Date.now();
      return;
    }
    if (me) {
      void refreshFriends();
      scheduleRefresh();
      if (!globalStream || globalStream.readyState === 2 || (globalHiddenAt && Date.now() - globalHiddenAt > 8000)) {
        connectGlobalEvents();
      }
      globalHiddenAt = 0;
    }
  });

  // Prevent accidental mobile text-selection popups outside inputs/textareas.
  const canSelectTarget = target => Boolean(target?.closest?.('input,textarea,[contenteditable="true"]'));
  document.addEventListener('selectstart', event => {
    if (!canSelectTarget(event.target)) event.preventDefault();
  }, true);
  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection?.();
    if (!sel || sel.isCollapsed) return;
    const toEl = n => (n?.nodeType === Node.TEXT_NODE ? n.parentElement : n);
    if (!canSelectTarget(toEl(sel.anchorNode)) && !canSelectTarget(toEl(sel.focusNode))) {
      sel.removeAllRanges();
    }
  });

  let currentProfileUsername = '';

  async function refreshFriends() {
    if (!me) return;
    try {
      const data = await apiJson('friends');
      friendsState = {
        friends: data.friends || [],
        incoming: data.incoming || [],
        outgoing: data.outgoing || []
      };
      if (data.bondsState) {
        bondsState = {
          bonds: data.bondsState.bonds || [],
          incoming: data.bondsState.incoming || [],
          outgoing: data.bondsState.outgoing || []
        };
      }
      if (data.profiles) profiles = { ...profiles, ...data.profiles };
      updateFriendBadges();
      publishMeState();
      if ($('haruFriends')?.open) renderFriendsModal();
      if ($('haruUserProfile')?.open && currentProfileUsername) {
        void openUserProfile(currentProfileUsername, { silent: true });
      }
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
        syncGroupMuteButton();
      }
      const ringingConv = conversations.find(c => c.ringing && c.ringing.id && c.ringing.until > Date.now());
      if (ringingConv) {
        document.dispatchEvent(new CustomEvent('haru:incoming-call', {
          detail: {
            type: 'incoming-call',
            convId: ringingConv.id,
            call: {
              id: ringingConv.ringing.id,
              from: ringingConv.ringing.from,
              to: me.username,
              name: ringingConv.title || ringingConv.ringing.from,
              avatar: profiles[ringingConv.ringing.from] || '',
              until: ringingConv.ringing.until,
              serverNow: Date.now()
            }
          }
        }));
      }
    } catch {}
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refreshConversations, 220);
  }

  let globalStreamConnectedOnce = false;
  let globalStreamWatchdog = 0;
  let globalStreamReconnectTimer = 0;
  let lastGlobalEventAt = 0;
  function closeGlobalStream() {
    clearTimeout(globalStreamWatchdog); globalStreamWatchdog = 0;
    clearTimeout(globalStreamReconnectTimer); globalStreamReconnectTimer = 0;
    if (globalStream) { globalStream.close(); globalStream = null; }
  }
  function connectGlobalEvents() {
    closeGlobalStream();
    if (!me || !window.EventSource) return;
    const es = new EventSource('/api/haru/events');
    globalStream = es;
    const armWatchdog = () => {
      clearTimeout(globalStreamWatchdog);
      globalStreamWatchdog = setTimeout(() => {
        if (globalStream !== es || !me) return;
        if (document.hidden) { armWatchdog(); return; }
        connectGlobalEvents();
      }, 45000);
    };
    armWatchdog();
    es.onopen = () => {
      lastGlobalEventAt = Date.now();
      armWatchdog();
      if (globalStreamConnectedOnce) {
        void refreshFriends();
        scheduleRefresh();
      }
      globalStreamConnectedOnce = true;
    };
    es.onmessage = event => {
      lastGlobalEventAt = Date.now();
      armWatchdog();
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === 'ping') return;
        if (payload.type === 'account-restricted') {
          showAuth(payload.message || 'Your account has been restricted by an admin.');
          return;
        }
        if (payload.type === 'account-mute') {
          if (me) {
            me = {
              ...me,
              chatMuted: Boolean(payload.chatMuted),
              chatMute: payload.chatMute || null,
              accountStatus: payload.chatMuted ? 'muted' : 'active'
            };
            publishMeState();
            syncGlobalChatMuteUI();
          }
          return;
        }
        if (payload.type === 'profile' && payload.username) {
          profiles[payload.username] = payload.revision || null;
          updateMeBar();
          renderConversations();
          syncWebSettingsAvatar();
        } else if (payload.type === 'group-avatar' && payload.convId) {
          const targetConv = conversations.find(c => c.id === payload.convId);
          if (targetConv) targetConv.avatarRev = payload.revision || null;
          renderConversations();
          updateWebSettingsValues();
          document.dispatchEvent(new CustomEvent('haru:group-avatar', {
            detail: { convId: payload.convId, revision: payload.revision || null }
          }));
          if (payload.convId === activeConvId) {
            if ($('haruGroupInfo')?.open && targetConv) syncGroupPhotoPreviews(targetConv);
            void window.__haruRefreshRoom?.();
          }
        } else if (payload.type === 'banner' && payload.username) {
          banners[payload.username] = payload.revision || null;
          if (me && payload.username === me.username) syncProfileEditPreview();
        } else if (payload.type === 'friends' || payload.type === 'bonds') {
          void refreshFriends();
          scheduleRefresh();
        } else if (payload.type === 'incoming-call' && payload.convId && payload.call) {
          document.dispatchEvent(new CustomEvent('haru:incoming-call', {
            detail: { type: 'incoming-call', convId: payload.convId, call: payload.call }
          }));
          scheduleRefresh();
        } else if (payload.type === 'incoming-call-end' && payload.convId && payload.call?.id) {
          document.dispatchEvent(new CustomEvent('haru:incoming-call', {
            detail: { type: 'incoming-call-end', convId: payload.convId, callId: payload.call.id }
          }));
          scheduleRefresh();
        } else if (payload.type === 'mutes' || payload.type === 'read') {
          scheduleRefresh();
        } else if (payload.type === 'voice-tier') {
          if (me && payload.username === me.username) {
            const kbps = me.role === 'admin'
              ? 384
              : (Number(payload.dmMaxAudioKbps) === 384 ? 384 : (Number(payload.dmMaxAudioKbps) === 256 || payload.hdVoice256 === true ? 256 : 128));
            me = { ...me, dmMaxAudioKbps: kbps, hdVoice256: kbps >= 256, hdVoice384: kbps >= 384 };
            publishMeState();
          }
          document.dispatchEvent(new Event('haru:voice-tier'));
        } else if (payload.type === 'screen-tier') {
          if (me && payload.username === me.username) {
            const hdScreen = payload.hdScreen1440 === true || me.role === 'admin';
            me = { ...me, hdScreen1440: hdScreen, maxScreenHeight: hdScreen ? 1440 : 720 };
            publishMeState();
            window.__haruScreenQuality?.setServerPolicy?.({ hdScreen1440: hdScreen, maxHeight: hdScreen ? 1440 : 720 });
          }
          document.dispatchEvent(new Event('haru:screen-tier'));
        } else if (payload.type === 'directory') {
          apiJson('users').then(d => {
            users = d.users || users;
            profiles = { ...profiles, ...(d.profiles || {}) };
            if (me) {
              const freshMe = users.find(x => x.username === me.username);
              let changedVoice = false;
              let changedScreen = false;
              if (freshMe && (freshMe.dmMaxAudioKbps !== me.dmMaxAudioKbps || freshMe.hdVoice256 !== me.hdVoice256)) {
                me = {
                  ...me,
                  hdVoice256: freshMe.hdVoice256,
                  hdVoice384: freshMe.hdVoice384,
                  dmMaxAudioKbps: freshMe.dmMaxAudioKbps
                };
                changedVoice = true;
              }
              if (freshMe && freshMe.hdScreen1440 !== me.hdScreen1440) {
                me = { ...me, hdScreen1440: freshMe.hdScreen1440, maxScreenHeight: freshMe.maxScreenHeight };
                window.__haruScreenQuality?.setServerPolicy?.({ hdScreen1440: freshMe.hdScreen1440, maxHeight: freshMe.maxScreenHeight });
                changedScreen = true;
              }
              if (changedVoice || changedScreen) publishMeState();
              if (changedVoice) document.dispatchEvent(new Event('haru:voice-tier'));
              if (changedScreen) document.dispatchEvent(new Event('haru:screen-tier'));
            }
          }).catch(() => {});
          void refreshFriends();
          scheduleRefresh();
        } else {
          scheduleRefresh();
        }
      } catch {}
    };
    es.onerror = () => {
      if (globalStream === es) closeGlobalStream();
      else es.close();
      globalStreamReconnectTimer = setTimeout(() => {
        globalStreamReconnectTimer = 0;
        if (me && !globalStream) connectGlobalEvents();
      }, 2800);
    };
  }

  function showAuth(notice = '') {
    me = null;
    friendsState = { friends: [], incoming: [], outgoing: [] };
    bondsState = { bonds: [], incoming: [], outgoing: [] };
    closeGlobalStream();
    window.__haruStopRoom?.();
    window.__haruAppReady = true;
    window.__haruFinishOpening?.();
    document.dispatchEvent(new Event('haru:app-ready'));
    window.__hjCallNative?.('appReady').catch(() => {});
    if (window.__hjCallNative && currentAppearance !== 'auto' && window.__haruNativeAppearance === 'auto') {
      void window.__hjCallNative('chatAppearance', { mode: currentAppearance }).catch(() => {});
    }
    publishMeState();
    for (const openDlg of document.querySelectorAll('dialog[open]')) {
      try { openDlg.close(); } catch {}
    }
    authEl.hidden = false;
    appEl.hidden = true;
    document.title = 'Haru';
    if (notice && $('haruLoginErr')) {
      switchAuthTab('login');
      $('haruLoginErr').textContent = notice;
      $('haruLoginErr').hidden = false;
    }
  }

  function enterSignedIn(session) {
    me = session.user;
    users = session.users || [];
    conversations = session.conversations || [];
    friendsState = session.friendsState || { friends: [], incoming: [], outgoing: [] };
    bondsState = session.bondsState || { bonds: [], incoming: [], outgoing: [] };
    profiles = session.profiles || {};
    banners = session.banners || {};
    authEl.hidden = true;
    appEl.hidden = false;
    window.__haruAppReady = true;
    window.__haruFinishOpening?.();
    document.dispatchEvent(new Event('haru:app-ready'));
    window.__hjCallNative?.('appReady').catch(() => {});
    try { hydrateThemePreference(me); } catch {}
    if (window.__hjCallNative && currentAppearance !== 'auto' && window.__haruNativeAppearance === 'auto') {
      void window.__hjCallNative('chatAppearance', { mode: currentAppearance }).catch(() => {});
    }
    updateMeBar();
    updateFriendBadges();
    connectGlobalEvents();
    requestAnimationFrame(syncConvTabIndicator);

    const params = new URLSearchParams(location.search);
    const requested = params.get('c') || (() => { try { return localStorage.getItem('haru-last-conv') || ''; } catch { return ''; } })();
    const initial = conversations.find(c => c.id === requested)?.id || conversations[0]?.id || '';
    if (!initial && $('presence')) $('presence').textContent = '';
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
    if ($('haruAuthKicker')) $('haruAuthKicker').textContent = isLogin ? 'ACCOUNT ACCESS' : 'INVITE REGISTRATION';
    if ($('haruAuthTitle')) $('haruAuthTitle').textContent = isLogin ? 'Welcome back' : 'Create your account';
    if ($('haruAuthSub')) {
      $('haruAuthSub').textContent = isLogin
        ? 'Sign in to rejoin your rooms and voice lounges.'
        : 'Use an invite pass from an admin to join Haru.';
    }
  }
  $('haruTabLogin').onclick = () => switchAuthTab('login');
  $('haruTabRegister').onclick = () => switchAuthTab('register');
  if ($('haruGoRegisterLink')) $('haruGoRegisterLink').onclick = () => switchAuthTab('register');
  if ($('haruGoLoginLink')) $('haruGoLoginLink').onclick = () => switchAuthTab('login');
  if ($('haruAuthThemeBtn')) {
    $('haruAuthThemeBtn').onclick = () => {
      const next = computeDarkState(currentAppearance).isDark ? 'light' : 'dark';
      window.__haruAppearance?.set?.(next);
    };
  }
  for (const toggleBtn of document.querySelectorAll('.haru-pass-toggle[data-pass-for]')) {
    toggleBtn.onclick = () => {
      const inp = $(toggleBtn.dataset.passFor);
      if (!inp) return;
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      toggleBtn.setAttribute('aria-pressed', String(show));
      toggleBtn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      toggleBtn.innerHTML = show
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2.5 2.5 0 0 0 2.8 2.8M9.9 5.2A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a16.8 16.8 0 0 1-3.3 4.1M6.3 6.3A16.5 16.5 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 4.3-.9"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.6"/></svg>';
    };
  }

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
      requestAnimationFrame(syncConvTabIndicator);
      renderConversations();
    });
    window.addEventListener('resize', () => requestAnimationFrame(syncConvTabIndicator));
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
  if ($('haruDarkToggleBtn')) {
    $('haruDarkToggleBtn').onclick = () => window.__haruAppearance?.toggleDark?.();
    syncAppearanceButtons();
  }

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

  // ===== REVAMPED FRIENDS & UID SOCIAL HUB =====
  let activeSocialTab = 'friends';
  function switchSocialTab(tab) {
    const next = ['friends', 'requests', 'add'].includes(tab) ? tab : 'friends';
    activeSocialTab = next;
    for (const btn of document.querySelectorAll('#haruSocialTabs button[data-social-tab]')) {
      btn.setAttribute('aria-selected', String(btn.dataset.socialTab === next));
    }
    if ($('haruSocialPaneFriends')) $('haruSocialPaneFriends').hidden = next !== 'friends';
    if ($('haruSocialPaneRequests')) $('haruSocialPaneRequests').hidden = next !== 'requests';
    if ($('haruSocialPaneAdd')) $('haruSocialPaneAdd').hidden = next !== 'add';
    if (next === 'add') setTimeout(() => $('haruAddFriendInput')?.focus(), 40);
  }
  $('haruSocialTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-social-tab]');
    if (btn) switchSocialTab(btn.dataset.socialTab);
  });
  $('haruFriendsFilter')?.addEventListener('input', () => renderFriendsModal());
  $('haruAddFriendInput')?.addEventListener('input', () => {
    const badge = $('haruAddInputKind');
    if (!badge) return;
    const raw = ($('haruAddFriendInput').value || '').trim();
    if (!raw) { badge.hidden = true; return; }
    const digits = raw.replace(/\s+/g, '');
    badge.hidden = false;
    badge.textContent = /^\d{4,12}$/.test(digits) ? 'UID' : '@handle';
  });
  if ($('haruShareUidBtn')) {
    $('haruShareUidBtn').onclick = async () => {
      const uidStr = formatUid(me?.uid);
      const handleStr = me?.username ? (' (@' + me.username + ')') : '';
      const shareText = 'Add me on Haru · UID ' + uidStr + handleStr;
      if (navigator.share) {
        try {
          await navigator.share({ title: 'My Haru UID', text: shareText });
          return;
        } catch (ex) {
          if (ex?.name === 'AbortError') return;
        }
      }
      copyText(shareText, $('haruShareUidBtn'), $('haruFriendsStatus'));
    };
  }

  function renderFriendsModal() {
    $('haruMyUidCode').textContent = formatUid(me?.uid);
    if ($('haruIdCardName')) $('haruIdCardName').textContent = me?.displayName || me?.username || 'You';
    if ($('haruIdCardHandle')) $('haruIdCardHandle').textContent = me?.username ? ('@' + me.username) : '';
    const idAv = $('haruIdCardAvatar');
    if (idAv && me) {
      const built = buildUserAvatar(me);
      idAv.replaceChildren(...built.childNodes);
    }
    const incoming = friendsState.incoming || [];
    const outgoing = friendsState.outgoing || [];
    const friends = friendsState.friends || [];
    const bondInc = bondsState.incoming || [];
    const bondOut = bondsState.outgoing || [];
    const bondByUser = new Map((bondsState.bonds || []).map(b => [b.username, b]));

    const totalPending = incoming.length + bondInc.length + outgoing.length + bondOut.length;
    const totalIncoming = incoming.length + bondInc.length;
    if ($('haruSocialFriendsCount')) $('haruSocialFriendsCount').textContent = String(friends.length);
    if ($('haruSocialReqCount')) {
      $('haruSocialReqCount').hidden = totalPending === 0;
      $('haruSocialReqCount').textContent = String(totalIncoming || totalPending);
      $('haruSocialReqCount').classList.toggle('is-alert', totalIncoming > 0);
    }
    if ($('haruRequestsEmpty')) $('haruRequestsEmpty').hidden = totalPending > 0;
    if ($('haruFriendsFilterWrap')) $('haruFriendsFilterWrap').hidden = friends.length < 2;

    if ($('haruBondIncomingWrap')) {
      $('haruBondIncomingWrap').hidden = !bondInc.length;
      const bInList = $('haruBondIncomingList');
      bInList.replaceChildren();
      for (const req of bondInc) {
        const u = req.user || { username: req.from, displayName: req.from };
        const meta = BOND_META[req.tier] || BOND_META.close_friends;
        const card = document.createElement('div');
        card.className = 'haru-bond-invite-card';
        card.dataset.tier = req.tier;
        const top = document.createElement('div');
        top.className = 'haru-bond-invite-top';
        const left = document.createElement('button');
        left.type = 'button';
        left.className = 'haru-pick-left haru-pick-trigger';
        left.onclick = () => openUserProfile(u.username);
        const copy = document.createElement('span');
        copy.className = 'haru-pick-copy';
        const st = document.createElement('strong');
        st.textContent = (u.displayName || u.username) + ' invited you';
        const sm = document.createElement('small');
        sm.textContent = 'Sent a connection invitation';
        copy.append(st, sm);
        left.append(buildUserAvatar(u), copy);
        const crest = makeBondCrest(req.tier, false);
        top.append(left, crest);
        card.append(top);
        if (req.note) {
          const quote = document.createElement('p');
          quote.className = 'haru-bond-quote';
          quote.textContent = '“' + req.note + '”';
          card.append(quote);
        }
        const acts = document.createElement('div');
        acts.className = 'haru-bond-invite-acts';
        const acc = document.createElement('button');
        acc.type = 'button'; acc.className = 'haru-mini-btn is-primary'; acc.textContent = 'Accept ' + meta.label;
        acc.onclick = async () => {
          acc.disabled = true;
          try {
            await apiJson('bonds/respond', { from: req.from, accept: true });
            $('haruFriendsStatus').textContent = 'You and ' + (u.displayName || u.username) + ' are now linked as ' + meta.label + '!';
            await refreshFriends();
            await refreshConversations();
          } catch (ex) { $('haruFriendsStatus').textContent = ex.message; acc.disabled = false; }
        };
        const dec = document.createElement('button');
        dec.type = 'button'; dec.className = 'haru-mini-btn is-cancel'; dec.textContent = 'Decline';
        dec.onclick = async () => {
          dec.disabled = true;
          try {
            await apiJson('bonds/respond', { from: req.from, accept: false });
            await refreshFriends();
          } catch (ex) { $('haruFriendsStatus').textContent = ex.message; dec.disabled = false; }
        };
        acts.append(dec, acc);
        card.append(acts);
        bInList.append(card);
      }
    }

    if ($('haruBondOutgoingWrap')) {
      $('haruBondOutgoingWrap').hidden = !bondOut.length;
      const bOutList = $('haruBondOutgoingList');
      bOutList.replaceChildren();
      for (const req of bondOut) {
        const u = req.user || { username: req.to, displayName: req.to };
        const meta = BOND_META[req.tier] || BOND_META.close_friends;
        const row = document.createElement('div');
        row.className = 'haru-pick-row';
        row.style.cursor = 'default';
        const left = document.createElement('button');
        left.type = 'button';
        left.className = 'haru-pick-left haru-pick-trigger';
        left.onclick = () => openUserProfile(u.username);
        const copy = document.createElement('span');
        copy.className = 'haru-pick-copy';
        const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
        const sm = document.createElement('small'); sm.textContent = 'Awaiting approval · ' + meta.label;
        copy.append(st, sm);
        left.append(buildUserAvatar(u), copy);
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button'; cancelBtn.className = 'haru-mini-btn is-cancel'; cancelBtn.textContent = 'Cancel';
        cancelBtn.onclick = async () => {
          cancelBtn.disabled = true;
          try {
            await apiJson('bonds/cancel', { to: req.to });
            await refreshFriends();
          } catch (ex) {
            await refreshFriends();
            await refreshConversations();
            $('haruFriendsStatus').textContent = /not found/i.test(ex.message) ? 'Request already resolved.' : ex.message;
          }
        };
        row.append(left, cancelBtn);
        bOutList.append(row);
      }
    }

    $('haruIncomingWrap').hidden = !incoming.length;
    const inList = $('haruIncomingList');
    inList.replaceChildren();
    for (const req of incoming) {
      const u = req.user || { username: req.from, displayName: req.from, uid: '' };
      const row = document.createElement('div');
      row.className = 'haru-pick-row';
      row.style.cursor = 'default';
      const left = document.createElement('button');
      left.type = 'button';
      left.className = 'haru-pick-left haru-pick-trigger';
      left.setAttribute('aria-label', 'View profile of ' + (u.displayName || u.username));
      left.onclick = () => openUserProfile(u.username);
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
      const left = document.createElement('button');
      left.type = 'button';
      left.className = 'haru-pick-left haru-pick-trigger';
      left.setAttribute('aria-label', 'View profile of ' + (u.displayName || u.username));
      left.onclick = () => openUserProfile(u.username);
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
    const needle = ($('haruFriendsFilter')?.value || '').trim().toLowerCase();
    const visibleFriends = needle
      ? friends.filter(u =>
          (u.displayName || '').toLowerCase().includes(needle)
          || (u.username || '').toLowerCase().includes(needle)
          || String(u.uid || '').includes(needle.replace(/\s+/g, '')))
      : friends;

    if (!friends.length) {
      const box = document.createElement('div');
      box.className = 'haru-social-empty';
      const st = document.createElement('strong');
      st.textContent = 'No friends connected yet';
      const p = document.createElement('p');
      p.textContent = 'Share your Haru UID above or add a friend using their 8-digit UID.';
      const cta = document.createElement('button');
      cta.type = 'button';
      cta.className = 'haru-btn-primary';
      cta.textContent = 'Add a friend';
      cta.onclick = () => switchSocialTab('add');
      box.append(st, p, cta);
      fList.append(box);
    } else if (!visibleFriends.length) {
      const box = document.createElement('div');
      box.className = 'haru-social-empty';
      const st = document.createElement('strong');
      st.textContent = 'No matching friends';
      const p = document.createElement('p');
      p.textContent = 'Try searching by display name, @username, or UID digits.';
      box.append(st, p);
      fList.append(box);
    } else {
      for (const u of visibleFriends) {
        const row = document.createElement('div');
        row.className = 'haru-pick-row haru-friend-card';
        row.style.cursor = 'default';
        const left = document.createElement('button');
        left.type = 'button';
        left.className = 'haru-pick-left haru-pick-trigger';
        left.setAttribute('aria-label', 'View profile of ' + (u.displayName || u.username));
        left.onclick = () => openUserProfile(u.username);
        const txt = document.createElement('span');
        txt.className = 'haru-pick-copy';
        const topLine = document.createElement('span');
        topLine.className = 'haru-gi-mem-name';
        const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
        topLine.append(st);
        const activeBond = bondByUser.get(u.username);
        if (activeBond) {
          const cr = makeBondCrest(activeBond.tier, false);
          if (cr) topLine.append(cr);
        }
        const sm = document.createElement('small'); sm.textContent = '@' + u.username + (u.uid ? ' · ' + formatUid(u.uid) : '');
        txt.append(topLine, sm);
        left.append(buildUserAvatar(u), txt);
        const acts = document.createElement('div');
        acts.className = 'haru-friend-acts';
        const msgBtn = document.createElement('button');
        msgBtn.type = 'button'; msgBtn.className = 'haru-fr-chat-btn';
        msgBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"/></svg><span>Chat</span>';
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
        const bondBtn = document.createElement('button');
        bondBtn.type = 'button'; bondBtn.className = 'haru-friend-ico-btn' + (activeBond ? ' is-bonded' : '');
        bondBtn.title = activeBond ? 'Manage connection' : 'Set connection (Partner, Best Friends, Close Friends)';
        bondBtn.setAttribute('aria-label', activeBond ? 'Manage connection' : 'Link connection');
        bondBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.8 5.1M14 11a5 5 0 0 0-7.07 0L4.81 13.12a5 5 0 0 0 7.07 7.07l1.31-1.31"/></svg>';
        bondBtn.onclick = () => openBondDialog(u);
        const remBtn = document.createElement('button');
        remBtn.type = 'button'; remBtn.className = 'haru-friend-ico-btn is-danger';
        remBtn.title = 'Remove friend';
        remBtn.setAttribute('aria-label', 'Remove ' + (u.displayName || u.username));
        remBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M17 11h5"/></svg>';
        remBtn.onclick = async () => {
          if (!confirm('Remove ' + (u.displayName || u.username) + ' from your friends?')) return;
          remBtn.disabled = true;
          try {
            await apiJson('friends/remove', { target: u.username });
            await refreshFriends();
          } catch (ex) { $('haruFriendsStatus').textContent = ex.message; }
        };
        acts.append(msgBtn, bondBtn, remBtn);
        row.append(left, acts);
        fList.append(row);
      }
    }
  }

  async function openFriendsModal(initialTab) {
    setDrawerOpen(false);
    $('options')?.open && $('options').close();
    $('haruNewChat')?.open && $('haruNewChat').close();
    $('haruFriendsStatus').textContent = '';
    $('haruAddFriendInput').value = '';
    if ($('haruAddInputKind')) $('haruAddInputKind').hidden = true;
    if ($('haruFriendsFilter')) $('haruFriendsFilter').value = '';
    const hasIncoming = (friendsState.incoming?.length || 0) + (bondsState.incoming?.length || 0) > 0;
    const targetTab = typeof initialTab === 'string' ? initialTab : (hasIncoming ? 'requests' : 'friends');
    switchSocialTab(targetTab);
    renderFriendsModal();
    if (!$('haruFriends').open) {
      $('haruFriends').showModal();
      $('haruFriendsTitle')?.focus({ preventScroll: true });
    }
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

  // ===== SHARED PROFILE PHOTO UPLOADER =====
  async function uploadProfilePhotoFile(file) {
    let payload;
    const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name || '');
    if (isGif) {
      if (file.size > Math.floor(2.8 * 1024 * 1024)) throw new Error('Choose a GIF up to 2.8 MB.');
      const b64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(',')[1]);
        r.onerror = () => rej(new Error('Could not read GIF.'));
        r.readAsDataURL(file);
      });
      payload = { data: b64, type: 'image/gif' };
    } else {
      const src = URL.createObjectURL(file);
      try {
        const im = new Image(); im.src = src; await im.decode();
        const side = Math.min(im.naturalWidth, im.naturalHeight);
        if (!side) throw new Error('Choose a readable image.');
        const c = document.createElement('canvas'); c.width = c.height = Math.min(side, 320);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#eef0f6'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, c.width, c.height);
        payload = { jpeg: c.toDataURL('image/jpeg', 0.86).split(',')[1] };
      } finally { URL.revokeObjectURL(src); }
    }
    const r = await apiJson('profile', payload);
    profiles[me.username] = r.revision;
    updateMeBar();
    syncWebSettingsAvatar();
    syncProfileEditPreview();
    document.dispatchEvent(new CustomEvent('hj:chat-profiles', { detail: { user: me.username, profiles: { ...profiles } } }));
    await window.__haruRefreshRoom?.();
    return isGif;
  }

  async function removeOwnProfilePhoto() {
    await apiJson('profile', { remove: true });
    profiles[me.username] = null;
    updateMeBar();
    syncWebSettingsAvatar();
    syncProfileEditPreview();
    document.dispatchEvent(new CustomEvent('hj:chat-profiles', { detail: { user: me.username, profiles: { ...profiles } } }));
    await window.__haruRefreshRoom?.();
  }

  async function uploadProfileBannerFile(file) {
    if (!file) throw new Error('Choose an image.');
    const src = URL.createObjectURL(file);
    let jpeg;
    try {
      const im = new Image(); im.src = src; await im.decode();
      if (!im.naturalWidth || !im.naturalHeight) throw new Error('Choose a readable image.');
      const targetW = 760, targetH = 260;
      const targetRatio = targetW / targetH;
      const srcRatio = im.naturalWidth / im.naturalHeight;
      let sx = 0, sy = 0, sw = im.naturalWidth, sh = im.naturalHeight;
      if (srcRatio > targetRatio) {
        sw = im.naturalHeight * targetRatio;
        sx = (im.naturalWidth - sw) / 2;
      } else {
        sh = im.naturalWidth / targetRatio;
        sy = (im.naturalHeight - sh) / 2;
      }
      const c = document.createElement('canvas'); c.width = targetW; c.height = targetH;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#141a32'; ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(im, sx, sy, sw, sh, 0, 0, targetW, targetH);
      jpeg = c.toDataURL('image/jpeg', 0.84).split(',')[1];
    } finally { URL.revokeObjectURL(src); }
    const r = await apiJson('banner', { jpeg });
    banners[me.username] = r.revision;
    syncProfileEditPreview();
    return r.revision;
  }

  async function removeOwnProfileBanner() {
    await apiJson('banner', { remove: true });
    banners[me.username] = null;
    syncProfileEditPreview();
  }

  const VALID_COVER_THEMES = ['indigo', 'midnight', 'aurora', 'forest', 'dusk', 'sunset', 'rosewood', 'obsidian'];
  const VALID_AVATAR_FRAMES = ['none', 'halo', 'slate', 'frost', 'amber', 'prism'];
  const VALID_CARD_STYLES = ['matte', 'tinted', 'glass', 'framed'];
  const VALID_BANNER_POS = ['top', 'center', 'bottom'];
  const ACTIVITY_META = {
    playing: { label: 'Playing', svg: '<rect x="3" y="7" width="18" height="10" rx="4.5"/><path d="M7.5 10v4M5.5 12h4"/><circle cx="15.5" cy="11" r=".85" fill="currentColor" stroke="none"/><circle cx="17.8" cy="13" r=".85" fill="currentColor" stroke="none"/>' },
    listening: { label: 'Listening', svg: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3.5" y="13.5" width="3.5" height="6" rx="1.6"/><rect x="17" y="13.5" width="3.5" height="6" rx="1.6"/>' },
    chilling: { label: 'Chilling', svg: '<path d="M19.5 14.5A7.5 7.5 0 1 1 9.5 4.5a6 6 0 0 0 10 10Z"/>' },
    focus: { label: 'Focus', svg: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/>' },
    away: { label: 'Away', svg: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>' },
    note: { label: 'Status', svg: '<path d="M5 6.5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9.5L5 21v-3.5H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z"/>' }
  };

  function renderActivityBar(el, kind, text) {
    if (!el) return;
    const cleanKind = ACTIVITY_META[kind] ? kind : 'none';
    const cleanText = String(text || '').trim();
    if (cleanKind === 'none' && !cleanText) {
      el.hidden = true;
      el.replaceChildren();
      return;
    }
    const meta = cleanKind !== 'none' ? ACTIVITY_META[cleanKind] : ACTIVITY_META.note;
    el.dataset.kind = cleanKind === 'none' ? 'note' : cleanKind;
    el.replaceChildren();
    const ico = document.createElement('span');
    ico.className = 'haru-act-ico';
    ico.setAttribute('aria-hidden', 'true');
    ico.innerHTML = `<svg viewBox="0 0 24 24">${meta.svg}</svg>`;
    const copy = document.createElement('span');
    copy.className = 'haru-act-copy';
    if (cleanKind !== 'none') {
      const verb = document.createElement('strong');
      verb.textContent = meta.label;
      copy.append(verb);
    }
    if (cleanText) {
      if (cleanKind !== 'none') {
        const dot = document.createElement('span');
        dot.className = 'haru-act-sep';
        dot.textContent = '·';
        copy.append(dot);
      }
      const txt = document.createElement('span');
      txt.className = 'haru-act-text';
      txt.textContent = cleanText;
      copy.append(txt);
    }
    el.append(ico, copy);
    el.hidden = false;
  }

  function renderProfileTagList(el, tags) {
    if (!el) return;
    const list = Array.isArray(tags) ? tags.filter(Boolean).slice(0, 4) : [];
    el.replaceChildren();
    if (!list.length) {
      el.hidden = true;
      return;
    }
    for (const tag of list) {
      const chip = document.createElement('span');
      chip.className = 'haru-tag-chip';
      chip.textContent = tag;
      el.append(chip);
    }
    el.hidden = false;
  }

  function applyProfileCover(coverEl, imgEl, cardTheme, username, explicitRev, bannerPos) {
    if (!coverEl) return;
    const theme = VALID_COVER_THEMES.includes(cardTheme) ? cardTheme : 'indigo';
    coverEl.dataset.cardTheme = theme;
    coverEl.dataset.bannerPos = VALID_BANNER_POS.includes(bannerPos) ? bannerPos : 'center';
    if (explicitRev !== undefined && username) {
      banners[username] = explicitRev || null;
    }
    const url = username ? bannerUrl(username) : '';
    if (imgEl) {
      if (url) {
        if (imgEl.getAttribute('src') !== url) {
          imgEl.src = url;
          imgEl.onload = () => { imgEl.hidden = false; coverEl.classList.add('has-custom-cover'); };
          imgEl.onerror = () => { imgEl.hidden = true; coverEl.classList.remove('has-custom-cover'); };
        } else if (imgEl.complete && imgEl.naturalWidth) {
          imgEl.hidden = false;
          coverEl.classList.add('has-custom-cover');
        }
      } else {
        imgEl.hidden = true;
        imgEl.removeAttribute('src');
        coverEl.classList.remove('has-custom-cover');
      }
    }
  }

  function fmtMemberSince(ts) {
    if (!ts) return '—';
    try {
      return new Date(ts).toLocaleDateString([], { month: 'short', year: 'numeric' });
    } catch { return '—'; }
  }

  // ===== PROFILE & ACCOUNT STUDIO MODAL =====
  let draftCardTheme = 'indigo';
  let draftAvatarFrame = 'none';
  let draftCardStyle = 'matte';
  let draftBannerPos = 'center';
  let draftStatusKind = 'none';
  let draftProfileTags = [];

  function switchProfileEditTab(tab) {
    const mode = tab === 'style' ? 'style' : tab === 'security' ? 'security' : 'identity';
    $('haruProfTabIdentity')?.setAttribute('aria-selected', String(mode === 'identity'));
    $('haruProfTabStyle')?.setAttribute('aria-selected', String(mode === 'style'));
    $('haruProfTabSecurity')?.setAttribute('aria-selected', String(mode === 'security'));
    if ($('haruProfLiveCard')) $('haruProfLiveCard').hidden = mode === 'security';
    if ($('haruProfPaneIdentity')) $('haruProfPaneIdentity').hidden = mode !== 'identity';
    if ($('haruProfPaneStyle')) $('haruProfPaneStyle').hidden = mode !== 'style';
    if ($('haruProfPaneSecurity')) $('haruProfPaneSecurity').hidden = mode !== 'security';
  }
  if ($('haruProfTabIdentity')) $('haruProfTabIdentity').onclick = () => switchProfileEditTab('identity');
  if ($('haruProfTabStyle')) $('haruProfTabStyle').onclick = () => switchProfileEditTab('style');
  if ($('haruProfTabSecurity')) $('haruProfTabSecurity').onclick = () => switchProfileEditTab('security');

  function renderDraftTagsEditor() {
    const box = $('haruProfTagsActive');
    if (box) {
      box.replaceChildren();
      box.hidden = draftProfileTags.length === 0;
      for (const tag of draftProfileTags) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'haru-tag-edit-chip';
        btn.setAttribute('aria-label', 'Remove tag ' + tag);
        const label = document.createElement('span');
        label.textContent = tag;
        const x = document.createElement('span');
        x.className = 'haru-tag-x';
        x.setAttribute('aria-hidden', 'true');
        x.textContent = '×';
        btn.append(label, x);
        btn.onclick = () => {
          draftProfileTags = draftProfileTags.filter(t => t !== tag);
          syncProfileEditPreview();
        };
        box.append(btn);
      }
    }
    if ($('haruProfTagsCount')) $('haruProfTagsCount').textContent = draftProfileTags.length + '/4';
    const presets = $('haruProfTagPresets');
    if (presets) {
      const lower = new Set(draftProfileTags.map(t => t.toLowerCase()));
      for (const b of presets.querySelectorAll('button[data-tag-preset]')) {
        const active = lower.has((b.dataset.tagPreset || '').toLowerCase());
        b.setAttribute('aria-pressed', String(active));
        b.disabled = !active && draftProfileTags.length >= 4;
      }
    }
    const inp = $('haruProfTagInput');
    const addBtn = $('haruProfTagAddBtn');
    if (inp) inp.disabled = draftProfileTags.length >= 4;
    if (addBtn) addBtn.disabled = draftProfileTags.length >= 4;
  }

  function addDraftTag(raw) {
    const clean = String(raw || '').replace(/[\r\n\t]+/g, ' ').replace(/^#+/, '').trim().slice(0, 18);
    if (!clean) return;
    if (draftProfileTags.some(t => t.toLowerCase() === clean.toLowerCase())) return;
    if (draftProfileTags.length >= 4) return;
    draftProfileTags = [...draftProfileTags, clean];
    syncProfileEditPreview();
  }

  function syncProfileEditPreview() {
    if (!me) return;
    const rawName = $('haruProfName')?.value ?? (me.displayName || '');
    const rawPronouns = $('haruProfPronouns')?.value ?? (me.pronouns || '');
    const rawTagline = $('haruProfTagline')?.value ?? (me.tagline || '');
    const rawBio = $('haruProfBio')?.value ?? (me.bio || '');
    const rawStatus = $('haruProfStatusText')?.value ?? (me.statusText || '');
    const showName = rawName.trim() || me.username || 'User';

    if ($('haruProfLiveCard')) {
      $('haruProfLiveCard').dataset.cardStyle = draftCardStyle;
      $('haruProfLiveCard').dataset.cardTheme = draftCardTheme;
    }
    if ($('haruProfPrevAv')) $('haruProfPrevAv').dataset.avatarFrame = draftAvatarFrame;
    if ($('haruProfPrevName')) $('haruProfPrevName').textContent = showName;
    if ($('haruProfPrevHandle')) $('haruProfPrevHandle').textContent = '@' + me.username;
    if ($('haruProfPrevInit')) $('haruProfPrevInit').textContent = showName.charAt(0).toUpperCase();

    const proEl = $('haruProfPrevPronouns');
    if (proEl) {
      const cleanPro = rawPronouns.trim();
      proEl.textContent = cleanPro;
      proEl.hidden = !cleanPro;
    }
    const tagEl = $('haruProfPrevTagline');
    if (tagEl) {
      const cleanTag = rawTagline.trim();
      tagEl.textContent = cleanTag;
      tagEl.hidden = !cleanTag;
    }
    renderActivityBar($('haruProfPrevActivity'), draftStatusKind, rawStatus);
    if ($('haruProfPrevBio')) {
      const bioTxt = rawBio.trim();
      $('haruProfPrevBio').textContent = bioTxt || 'Add a short bio so friends know what you’re up to.';
      $('haruProfPrevBio').classList.toggle('is-placeholder', !bioTxt);
    }
    renderProfileTagList($('haruProfPrevTags'), draftProfileTags);
    renderDraftTagsEditor();

    if ($('haruProfNameCount')) $('haruProfNameCount').textContent = rawName.length + '/40';
    if ($('haruProfPronounsCount')) $('haruProfPronounsCount').textContent = rawPronouns.length + '/24';
    if ($('haruProfTaglineCount')) $('haruProfTaglineCount').textContent = rawTagline.length + '/28';
    if ($('haruProfBioCount')) $('haruProfBioCount').textContent = rawBio.length + '/160';
    if ($('haruProfStatusCount')) $('haruProfStatusCount').textContent = rawStatus.length + '/48';

    applyProfileCover($('haruProfPrevCover'), $('haruProfPrevCoverImg'), draftCardTheme, me.username, undefined, draftBannerPos);
    const hasCustomCover = Boolean(bannerUrl(me.username));
    if ($('haruProfCoverRemBtn')) $('haruProfCoverRemBtn').hidden = !hasCustomCover;
    if ($('haruProfBannerPosWrap')) $('haruProfBannerPosWrap').hidden = !hasCustomCover;
    if ($('haruProfCoverBtn')) $('haruProfCoverBtn').textContent = hasCustomCover ? 'Change cover' : 'Custom photo';

    for (const sw of ($('haruProfCoverSwatches')?.querySelectorAll('button[data-cover-theme]') || [])) {
      sw.setAttribute('aria-pressed', String(sw.dataset.coverTheme === draftCardTheme));
    }
    for (const bp of ($('haruProfBannerPos')?.querySelectorAll('button[data-banner-pos]') || [])) {
      bp.setAttribute('aria-pressed', String(bp.dataset.bannerPos === draftBannerPos));
    }
    for (const fr of ($('haruProfFrameSwatches')?.querySelectorAll('button[data-avatar-frame]') || [])) {
      fr.setAttribute('aria-pressed', String(fr.dataset.avatarFrame === draftAvatarFrame));
    }
    for (const cs of ($('haruProfStyleGrid')?.querySelectorAll('button[data-card-style]') || [])) {
      cs.setAttribute('aria-pressed', String(cs.dataset.cardStyle === draftCardStyle));
    }
    for (const sk of ($('haruProfStatusKinds')?.querySelectorAll('button[data-status-kind]') || [])) {
      sk.setAttribute('aria-pressed', String(sk.dataset.statusKind === draftStatusKind));
    }
    for (const pc of ($('haruProfPronounsChips')?.querySelectorAll('button[data-pronoun]') || [])) {
      pc.setAttribute('aria-pressed', String(rawPronouns.trim().toLowerCase() === pc.dataset.pronoun));
    }

    const img = $('haruProfPrevImg');
    const url = avatarUrl(me.username);
    if (img) {
      if (url) {
        if (img.getAttribute('src') !== url) {
          img.src = url;
          img.onload = () => { img.hidden = false; };
          img.onerror = () => { img.hidden = true; };
        } else if (img.complete && img.naturalWidth) {
          img.hidden = false;
        }
      } else {
        img.hidden = true;
        img.removeAttribute('src');
      }
    }
    if ($('haruProfPhotoRemBtn')) $('haruProfPhotoRemBtn').hidden = !url;
    if ($('haruProfPhotoBtn')) $('haruProfPhotoBtn').textContent = url ? 'Change Photo / GIF' : 'Photo / GIF';
  }

  function openProfileEditModal(initialTab = 'identity') {
    if (!me) return;
    setDrawerOpen(false);
    $('options')?.open && $('options').close();
    $('haruUserProfile')?.open && $('haruUserProfile').close();
    draftCardTheme = VALID_COVER_THEMES.includes(me.cardTheme) ? me.cardTheme : 'indigo';
    draftAvatarFrame = VALID_AVATAR_FRAMES.includes(me.avatarFrame) ? me.avatarFrame : 'none';
    draftCardStyle = VALID_CARD_STYLES.includes(me.cardStyle) ? me.cardStyle : 'matte';
    draftBannerPos = VALID_BANNER_POS.includes(me.bannerPos) ? me.bannerPos : 'center';
    draftStatusKind = ACTIVITY_META[me.statusKind] ? me.statusKind : 'none';
    draftProfileTags = Array.isArray(me.profileTags) ? [...me.profileTags].slice(0, 4) : [];

    $('haruProfUidCode').textContent = formatUid(me.uid);
    $('haruProfName').value = me.displayName || '';
    if ($('haruProfPronouns')) $('haruProfPronouns').value = me.pronouns || '';
    if ($('haruProfTagline')) $('haruProfTagline').value = me.tagline || '';
    $('haruProfBio').value = me.bio || '';
    if ($('haruProfStatusText')) $('haruProfStatusText').value = me.statusText || '';
    if ($('haruProfTagInput')) $('haruProfTagInput').value = '';
    $('haruProfCurPass').value = '';
    $('haruProfNewPass').value = '';
    if ($('haruProfConfirmPass')) $('haruProfConfirmPass').value = '';
    if ($('haruProfMetaHandle')) $('haruProfMetaHandle').textContent = '@' + me.username;
    if ($('haruProfMetaRole')) $('haruProfMetaRole').textContent = me.role === 'admin' ? 'Admin' : 'Member';
    if ($('haruProfMetaJoined')) $('haruProfMetaJoined').textContent = fmtMemberSince(me.createdAt);
    $('haruProfStatus').textContent = '';
    switchProfileEditTab(initialTab);
    syncProfileEditPreview();
    if (!$('haruProfileEdit').open) $('haruProfileEdit').showModal();
  }
  window.__haruOpenProfileEdit = openProfileEditModal;

  $('openProfileEdit').onclick = () => openProfileEditModal('identity');
  $('haruProfCopyUidBtn').onclick = () => copyText(me?.uid || '', $('haruProfCopyUidBtn'), $('haruProfStatus'));
  $('haruProfName')?.addEventListener('input', syncProfileEditPreview);
  $('haruProfPronouns')?.addEventListener('input', syncProfileEditPreview);
  $('haruProfTagline')?.addEventListener('input', syncProfileEditPreview);
  $('haruProfBio')?.addEventListener('input', syncProfileEditPreview);
  $('haruProfStatusText')?.addEventListener('input', syncProfileEditPreview);

  $('haruProfPronounsChips')?.addEventListener('click', e => {
    const chip = e.target.closest('button[data-pronoun]');
    if (!chip || !$('haruProfPronouns')) return;
    const next = $('haruProfPronouns').value.trim().toLowerCase() === chip.dataset.pronoun ? '' : chip.dataset.pronoun;
    $('haruProfPronouns').value = next;
    syncProfileEditPreview();
  });
  $('haruProfCoverSwatches')?.addEventListener('click', e => {
    const sw = e.target.closest('button[data-cover-theme]');
    if (!sw) return;
    draftCardTheme = sw.dataset.coverTheme || 'indigo';
    syncProfileEditPreview();
  });
  $('haruProfBannerPos')?.addEventListener('click', e => {
    const bp = e.target.closest('button[data-banner-pos]');
    if (!bp) return;
    draftBannerPos = bp.dataset.bannerPos || 'center';
    syncProfileEditPreview();
  });
  $('haruProfFrameSwatches')?.addEventListener('click', e => {
    const fr = e.target.closest('button[data-avatar-frame]');
    if (!fr) return;
    draftAvatarFrame = fr.dataset.avatarFrame || 'none';
    syncProfileEditPreview();
  });
  $('haruProfStyleGrid')?.addEventListener('click', e => {
    const cs = e.target.closest('button[data-card-style]');
    if (!cs) return;
    draftCardStyle = cs.dataset.cardStyle || 'matte';
    syncProfileEditPreview();
  });
  $('haruProfStatusKinds')?.addEventListener('click', e => {
    const sk = e.target.closest('button[data-status-kind]');
    if (!sk) return;
    draftStatusKind = sk.dataset.statusKind || 'none';
    syncProfileEditPreview();
  });
  $('haruProfTagPresets')?.addEventListener('click', e => {
    const chip = e.target.closest('button[data-tag-preset]');
    if (!chip) return;
    const preset = chip.dataset.tagPreset || '';
    const exists = draftProfileTags.some(t => t.toLowerCase() === preset.toLowerCase());
    if (exists) {
      draftProfileTags = draftProfileTags.filter(t => t.toLowerCase() !== preset.toLowerCase());
      syncProfileEditPreview();
    } else {
      addDraftTag(preset);
    }
  });
  if ($('haruProfTagAddBtn')) {
    $('haruProfTagAddBtn').onclick = () => {
      const inp = $('haruProfTagInput');
      if (!inp) return;
      addDraftTag(inp.value);
      inp.value = '';
    };
  }
  $('haruProfTagInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addDraftTag(e.target.value);
      e.target.value = '';
    }
  });
  if ($('haruProfCoverBtn') && $('haruProfCoverFile')) {
    $('haruProfCoverBtn').onclick = () => $('haruProfCoverFile').click();
    $('haruProfCoverFile').onchange = async () => {
      const file = $('haruProfCoverFile').files[0];
      $('haruProfCoverFile').value = '';
      if (!file) return;
      const status = $('haruProfStatus');
      $('haruProfCoverBtn').disabled = true;
      if ($('haruProfCoverRemBtn')) $('haruProfCoverRemBtn').disabled = true;
      status.textContent = 'Uploading card cover…';
      try {
        await uploadProfileBannerFile(file);
        status.textContent = 'Custom card cover updated.';
      } catch (ex) { status.textContent = ex.message; }
      finally {
        $('haruProfCoverBtn').disabled = false;
        if ($('haruProfCoverRemBtn')) $('haruProfCoverRemBtn').disabled = false;
      }
    };
  }
  if ($('haruProfCoverRemBtn')) {
    $('haruProfCoverRemBtn').onclick = async () => {
      const status = $('haruProfStatus');
      $('haruProfCoverBtn').disabled = true;
      $('haruProfCoverRemBtn').disabled = true;
      status.textContent = 'Removing custom cover…';
      try {
        await removeOwnProfileBanner();
        status.textContent = 'Switched back to gradient cover.';
      } catch (ex) { status.textContent = ex.message; }
      finally {
        $('haruProfCoverBtn').disabled = false;
        $('haruProfCoverRemBtn').disabled = false;
      }
    };
  }
  if ($('haruProfPhotoBtn') && $('haruProfPhotoFile')) {
    $('haruProfPhotoBtn').onclick = () => $('haruProfPhotoFile').click();
    $('haruProfPhotoFile').onchange = async () => {
      const file = $('haruProfPhotoFile').files[0];
      $('haruProfPhotoFile').value = '';
      if (!file) return;
      const status = $('haruProfStatus');
      $('haruProfPhotoBtn').disabled = true;
      if ($('haruProfPhotoRemBtn')) $('haruProfPhotoRemBtn').disabled = true;
      status.textContent = 'Uploading avatar…';
      try {
        const isGif = await uploadProfilePhotoFile(file);
        status.textContent = isGif ? 'Animated GIF avatar updated.' : 'Profile photo updated.';
      } catch (ex) {
        status.textContent = ex.message;
      } finally {
        $('haruProfPhotoBtn').disabled = false;
        if ($('haruProfPhotoRemBtn')) $('haruProfPhotoRemBtn').disabled = false;
      }
    };
  }
  if ($('haruProfPhotoRemBtn')) {
    $('haruProfPhotoRemBtn').onclick = async () => {
      const status = $('haruProfStatus');
      $('haruProfPhotoBtn').disabled = true;
      $('haruProfPhotoRemBtn').disabled = true;
      status.textContent = 'Removing avatar…';
      try {
        await removeOwnProfilePhoto();
        status.textContent = 'Profile photo removed.';
      } catch (ex) {
        status.textContent = ex.message;
      } finally {
        $('haruProfPhotoBtn').disabled = false;
        $('haruProfPhotoRemBtn').disabled = false;
      }
    };
  }

  $('haruProfileForm').onsubmit = async e => {
    e.preventDefault();
    const status = $('haruProfStatus');
    const btn = e.target.querySelector('button[type=submit]');
    const displayName = $('haruProfName').value.trim();
    const pronouns = ($('haruProfPronouns')?.value || '').trim();
    const tagline = ($('haruProfTagline')?.value || '').trim();
    const bio = $('haruProfBio').value.trim();
    const statusText = ($('haruProfStatusText')?.value || '').trim();
    const currentPassword = $('haruProfCurPass').value;
    const newPassword = $('haruProfNewPass').value;
    const confirmPassword = $('haruProfConfirmPass')?.value || '';
    if (newPassword && !currentPassword) {
      switchProfileEditTab('security');
      status.textContent = 'Enter your current password to set a new password.';
      return;
    }
    if (newPassword && confirmPassword !== newPassword) {
      switchProfileEditTab('security');
      status.textContent = 'New password and confirmation do not match.';
      return;
    }
    btn.disabled = true;
    status.textContent = 'Saving…';
    try {
      const res = await apiJson('account', {
        displayName,
        pronouns,
        tagline,
        cardTheme: draftCardTheme,
        avatarFrame: draftAvatarFrame,
        cardStyle: draftCardStyle,
        bannerPos: draftBannerPos,
        statusKind: draftStatusKind,
        statusText,
        profileTags: draftProfileTags,
        bio,
        ...(newPassword ? { currentPassword, newPassword } : {})
      });
      if (res.user) me = res.user;
      updateMeBar();
      syncProfileEditPreview();
      $('haruProfCurPass').value = '';
      $('haruProfNewPass').value = '';
      if ($('haruProfConfirmPass')) $('haruProfConfirmPass').value = '';
      status.textContent = newPassword ? 'Profile and password updated.' : 'Profile updated.';
      await refreshConversations();
      await window.__haruRefreshRoom?.();
    } catch (ex) {
      status.textContent = ex.message;
    } finally { btn.disabled = false; }
  };

  // ===== USER PROFILE VIEWER MODAL =====
  let profileViewToken = 0;
  function reconcileLocalBond(targetUname, bond, bondReq) {
    if (!targetUname) return;
    bondsState.bonds = (bondsState.bonds || []).filter(b => b.username !== targetUname);
    if (bond?.tier) {
      bondsState.bonds.push({ username: targetUname, tier: bond.tier, since: bond.since || Date.now() });
    }
    bondsState.incoming = (bondsState.incoming || []).filter(r => r.from !== targetUname);
    bondsState.outgoing = (bondsState.outgoing || []).filter(r => r.to !== targetUname);
    if (bondReq?.direction === 'incoming') {
      bondsState.incoming.push({ id: bondReq.id, from: targetUname, tier: bondReq.tier, note: bondReq.note || '', at: bondReq.at || Date.now() });
    } else if (bondReq?.direction === 'outgoing') {
      bondsState.outgoing.push({ id: bondReq.id, to: targetUname, tier: bondReq.tier, note: bondReq.note || '', at: bondReq.at || Date.now() });
    }
    updateFriendBadges();
    if ($('haruFriends')?.open) renderFriendsModal();
  }

  async function openUserProfile(username, opts = {}) {
    const target = String(username || '').trim();
    if (!target || !me) return;
    const dlg = $('haruUserProfile');
    if (!dlg) return;
    currentProfileUsername = target;
    const token = ++profileViewToken;
    if (!opts.silent) {
      $('options')?.open && $('options').close();
    }

    const cached = users.find(u => u.username === target)
      || (target === me.username ? me : null)
      || (friendsState.friends || []).find(u => u.username === target);
    const fallbackName = target === 'preview_bot'
      ? (existingPreview()?.title || 'Haru Preview')
      : (cached?.displayName || target);

    const setAvatar = (uname, rev) => {
      const img = $('haruUpImg');
      if (rev && /^[a-f0-9]{32}$/.test(rev)) profiles[uname] = rev;
      const src = avatarUrl(uname);
      if (src) {
        img.src = src;
        img.onload = () => { img.hidden = false; };
        img.onerror = () => { img.hidden = true; };
      } else {
        img.hidden = true;
        img.removeAttribute('src');
      }
    };

    if (!opts.silent) {
      const cTheme = VALID_COVER_THEMES.includes(cached?.cardTheme) ? cached.cardTheme : 'indigo';
      const cStyle = VALID_CARD_STYLES.includes(cached?.cardStyle) ? cached.cardStyle : 'matte';
      const cFrame = VALID_AVATAR_FRAMES.includes(cached?.avatarFrame) ? cached.avatarFrame : 'none';
      dlg.dataset.cardStyle = cStyle;
      dlg.dataset.cardTheme = cTheme;
      if ($('haruUpAvatar')) $('haruUpAvatar').dataset.avatarFrame = cFrame;
      $('haruUpName').textContent = fallbackName;
      $('haruUpHandle').textContent = '@' + target;
      $('haruUpInit').textContent = fallbackName.charAt(0).toUpperCase();
      if ($('haruUpPronouns')) {
        const p = (cached?.pronouns || '').trim();
        $('haruUpPronouns').textContent = p;
        $('haruUpPronouns').hidden = !p;
      }
      if ($('haruUpTagline')) {
        $('haruUpTagline').textContent = cached?.tagline || '';
        $('haruUpTagline').hidden = !(cached?.tagline);
      }
      renderActivityBar($('haruUpActivity'), cached?.statusKind, cached?.statusText);
      renderProfileTagList($('haruUpTags'), cached?.profileTags);
      if ($('haruUpRestrictBadge')) $('haruUpRestrictBadge').hidden = true;
      if ($('haruUpBondBanner')) {
        $('haruUpBondBanner').hidden = true;
        $('haruUpBondBanner').replaceChildren();
      }
      if ($('haruUpBondBtn')) $('haruUpBondBtn').hidden = true;
      applyProfileCover($('haruUpBanner'), $('haruUpCoverImg'), cTheme, target, undefined, cached?.bannerPos);
      $('haruUpBio').textContent = cached?.bio || 'Loading profile…';
      $('haruUpBio').classList.toggle('is-placeholder', !cached?.bio);
      $('haruUpJoined').textContent = fmtMemberSince(cached?.createdAt);
      $('haruUpRel').textContent = target === me.username ? 'You' : '…';
      $('haruUpRolePill').hidden = true;
      $('haruUpOnlineDot').hidden = true;
      $('haruUpPresenceBadge').textContent = '…';
      $('haruUpPresenceBadge').classList.remove('is-online');
      $('haruUpGroupsWrap').hidden = true;
      $('haruUpGroups').replaceChildren();
      if ($('haruUpConnectionsWrap')) $('haruUpConnectionsWrap').hidden = true;
      if ($('haruUpConnections')) $('haruUpConnections').replaceChildren();
      if ($('haruUpMutualFriendsWrap')) $('haruUpMutualFriendsWrap').hidden = true;
      if ($('haruUpMutualFriends')) $('haruUpMutualFriends').replaceChildren();
      if ($('haruUpMutualStack')) $('haruUpMutualStack').replaceChildren();
      if ($('haruUpMutualMoreBtn')) $('haruUpMutualMoreBtn').hidden = true;
      $('haruUpStatus').textContent = '';
      $('haruUpActions').replaceChildren();
      setAvatar(target, profiles[target]);

      if (cached?.uid) {
        $('haruUpUidBtn').hidden = false;
        $('haruUpUidText').textContent = 'UID ' + formatUid(cached.uid);
        $('haruUpUidBtn').onclick = () => copyText(cached.uid, $('haruUpUidText'), $('haruUpStatus'));
      } else {
        $('haruUpUidBtn').hidden = true;
      }

      if (!dlg.open) dlg.showModal();
    }

    try {
      const data = await apiJson('users/' + encodeURIComponent(target));
      if (token !== profileViewToken) return;
      const u = data.user || { username: target, displayName: fallbackName };
      const rel = data.relationship || 'none';
      const isOnline = Boolean(data.online);

      const uTheme = VALID_COVER_THEMES.includes(u.cardTheme) ? u.cardTheme : 'indigo';
      const uStyle = VALID_CARD_STYLES.includes(u.cardStyle) ? u.cardStyle : 'matte';
      const uFrame = VALID_AVATAR_FRAMES.includes(u.avatarFrame) ? u.avatarFrame : 'none';
      dlg.dataset.cardStyle = uStyle;
      dlg.dataset.cardTheme = uTheme;
      if ($('haruUpAvatar')) $('haruUpAvatar').dataset.avatarFrame = uFrame;
      $('haruUpName').textContent = u.displayName || u.username;
      $('haruUpHandle').textContent = '@' + u.username;
      $('haruUpInit').textContent = (u.displayName || u.username || 'H').charAt(0).toUpperCase();
      setAvatar(u.username, u.profileRev);
      applyProfileCover($('haruUpBanner'), $('haruUpCoverImg'), uTheme, u.username, u.bannerRev, u.bannerPos);
      if ($('haruUpPronouns')) {
        const cleanPro = (u.pronouns || '').trim();
        $('haruUpPronouns').textContent = cleanPro;
        $('haruUpPronouns').hidden = !cleanPro;
      }
      if ($('haruUpTagline')) {
        const cleanTag = (u.tagline || '').trim();
        $('haruUpTagline').textContent = cleanTag;
        $('haruUpTagline').hidden = !cleanTag;
      }
      renderActivityBar($('haruUpActivity'), u.statusKind, u.statusText);
      renderProfileTagList($('haruUpTags'), u.profileTags);
      if ($('haruUpRestrictBadge')) {
        const st = u.accountStatus || 'active';
        if (st === 'banned') {
          $('haruUpRestrictBadge').textContent = 'Banned';
          $('haruUpRestrictBadge').hidden = false;
        } else if (st === 'disabled') {
          $('haruUpRestrictBadge').textContent = 'Disabled';
          $('haruUpRestrictBadge').hidden = false;
        } else if (st === 'muted') {
          $('haruUpRestrictBadge').textContent = 'Chat muted';
          $('haruUpRestrictBadge').hidden = false;
        } else {
          $('haruUpRestrictBadge').hidden = true;
        }
      }

      const bioText = (u.bio || '').trim();
      $('haruUpBio').textContent = bioText || 'No bio added yet.';
      $('haruUpBio').classList.toggle('is-placeholder', !bioText);

      if (u.role === 'admin' || u.role === 'preview') {
        $('haruUpRolePill').textContent = u.role === 'admin' ? 'Admin' : 'Preview';
        $('haruUpRolePill').hidden = false;
      } else {
        $('haruUpRolePill').hidden = true;
      }

      $('haruUpOnlineDot').hidden = !isOnline;
      $('haruUpPresenceBadge').textContent = u.role === 'preview' ? 'Sandbox' : isOnline ? 'Online' : 'Offline';
      $('haruUpPresenceBadge').classList.toggle('is-online', isOnline);

      if (u.uid) {
        $('haruUpUidBtn').hidden = false;
        $('haruUpUidText').textContent = 'UID ' + formatUid(u.uid);
        $('haruUpUidBtn').onclick = () => copyText(u.uid, $('haruUpUidText'), $('haruUpStatus'));
      } else {
        $('haruUpUidBtn').hidden = true;
      }

      $('haruUpJoined').textContent = u.role === 'preview' ? 'Admin sandbox' : fmtMemberSince(u.createdAt);
      const bond = data.bond || null;
      const bondReq = data.bondRequest || null;
      reconcileLocalBond(u.username, bond, bondReq);
      const relMap = {
        self: 'Your profile',
        friend: 'Friends',
        incoming: 'Requested you',
        outgoing: 'Request sent',
        preview: 'UI Preview',
        none: 'Not friends yet'
      };
      const relEl = $('haruUpRel');
      relEl.replaceChildren();
      if (bond && BOND_META[bond.tier]) {
        const cr = makeBondCrest(bond.tier, false);
        if (cr) relEl.append(cr);
      } else {
        relEl.textContent = relMap[rel] || 'Member';
      }

      const bondBtn = $('haruUpBondBtn');
      if (bondBtn) {
        if (rel === 'friend' && u.username !== me.username) {
          bondBtn.hidden = false;
          bondBtn.textContent = bondReq?.direction === 'incoming'
            ? 'Respond'
            : bond ? 'Manage' : 'Set bond';
          bondBtn.onclick = () => openBondDialog(u, { bond, bondRequest: bondReq });
        } else {
          bondBtn.hidden = true;
        }
      }

      const bondBanner = $('haruUpBondBanner');
      if (bondBanner) {
        bondBanner.replaceChildren();
        if (bondReq && bondReq.direction === 'incoming' && BOND_META[bondReq.tier]) {
          const meta = BOND_META[bondReq.tier];
          bondBanner.dataset.tier = bondReq.tier;
          bondBanner.hidden = false;
          const head = document.createElement('div');
          head.className = 'haru-up-bond-head';
          head.append(makeBondCrest(bondReq.tier, false));
          const txt = document.createElement('span');
          txt.textContent = (u.displayName || u.username) + ' invited you to link as ' + meta.label;
          head.append(txt);
          bondBanner.append(head);
          if (bondReq.note) {
            const q = document.createElement('p');
            q.className = 'haru-bond-quote';
            q.textContent = '“' + bondReq.note + '”';
            bondBanner.append(q);
          }
          const bActs = document.createElement('div');
          bActs.className = 'haru-up-bond-acts';
          const decB = document.createElement('button');
          decB.type = 'button'; decB.className = 'haru-mini-btn is-cancel'; decB.textContent = 'Decline';
          decB.onclick = async () => {
            decB.disabled = true;
            try {
              await apiJson('bonds/respond', { from: u.username, accept: false });
              await refreshFriends();
              void openUserProfile(u.username);
            } catch (ex) { $('haruUpStatus').textContent = ex.message; decB.disabled = false; }
          };
          const accB = document.createElement('button');
          accB.type = 'button'; accB.className = 'haru-mini-btn is-primary'; accB.textContent = 'Accept ' + meta.label;
          accB.onclick = async () => {
            accB.disabled = true;
            try {
              await apiJson('bonds/respond', { from: u.username, accept: true });
              await refreshFriends();
              await refreshConversations();
              void openUserProfile(u.username);
            } catch (ex) { $('haruUpStatus').textContent = ex.message; accB.disabled = false; }
          };
          bActs.append(decB, accB);
          bondBanner.append(bActs);
        } else if (bondReq && bondReq.direction === 'outgoing' && BOND_META[bondReq.tier]) {
          const meta = BOND_META[bondReq.tier];
          bondBanner.dataset.tier = bondReq.tier;
          bondBanner.hidden = false;
          const head = document.createElement('div');
          head.className = 'haru-up-bond-head';
          const txt = document.createElement('span');
          txt.textContent = 'Pending ' + meta.label + ' request, awaiting their consent.';
          const canB = document.createElement('button');
          canB.type = 'button'; canB.className = 'haru-mini-btn is-cancel'; canB.textContent = 'Cancel';
          canB.onclick = async () => {
            canB.disabled = true;
            try {
              await apiJson('bonds/cancel', { to: u.username });
              await refreshFriends();
              void openUserProfile(u.username);
            } catch (ex) {
              await refreshFriends();
              await refreshConversations();
              void openUserProfile(u.username);
              $('haruUpStatus').textContent = /not found/i.test(ex.message) ? 'Request already updated.' : ex.message;
            }
          };
          head.append(txt, canB);
          bondBanner.append(head);
        } else {
          bondBanner.hidden = true;
        }
      }

      // Viewed user's accepted Connections (Bonds)
      const tBonds = Array.isArray(data.targetBonds) ? data.targetBonds : [];
      const connWrap = $('haruUpConnectionsWrap');
      const connList = $('haruUpConnections');
      if (connWrap && connList) {
        connList.replaceChildren();
        connWrap.hidden = !tBonds.length;
        if ($('haruUpConnectionsCount')) $('haruUpConnectionsCount').textContent = String(tBonds.length);
        for (const b of tBonds) {
          const meta = BOND_META[b.tier];
          if (!meta) continue;
          if (b.profileRev && /^[a-f0-9]{32}$/.test(b.profileRev)) profiles[b.username] = b.profileRev;
          const rowBtn = document.createElement('button');
          rowBtn.type = 'button';
          rowBtn.className = 'haru-up-conn-row';
          rowBtn.onclick = () => openUserProfile(b.username);

          const av = document.createElement('span');
          av.className = 'haru-up-mini-av';
          av.textContent = (b.displayName || b.username || 'H').charAt(0).toUpperCase();
          const bSrc = avatarUrl(b.username);
          if (bSrc) {
            const im = document.createElement('img');
            im.src = bSrc;
            im.alt = '';
            im.onerror = () => im.remove();
            av.append(im);
          }

          const copy = document.createElement('span');
          copy.className = 'haru-up-conn-copy';
          const nm = document.createElement('strong');
          nm.textContent = b.username === me.username ? ((b.displayName || b.username) + ' (You)') : (b.displayName || b.username);
          const hd = document.createElement('small');
          hd.textContent = '@' + b.username;
          copy.append(nm, hd);

          const tierTag = document.createElement('span');
          tierTag.className = 'haru-up-tier-tag';
          tierTag.dataset.tier = b.tier;
          tierTag.append(makeSvg(meta.icon));
          const tLbl = document.createElement('span');
          tLbl.textContent = meta.label;
          tierTag.append(tLbl);

          const chev = makeSvg('m9 6 6 6-6 6', 'haru-up-row-chev');
          rowBtn.append(av, copy, tierTag, chev);
          connList.append(rowBtn);
        }
      }

      // Mutual Friends (when viewing another user)
      const mutuals = rel === 'self' ? [] : (Array.isArray(data.mutualFriends) ? data.mutualFriends : []);
      const mutWrap = $('haruUpMutualFriendsWrap');
      const mutGrid = $('haruUpMutualFriends');
      const mutStack = $('haruUpMutualStack');
      const mutMore = $('haruUpMutualMoreBtn');
      if (mutWrap && mutGrid) {
        mutGrid.replaceChildren();
        if (mutStack) mutStack.replaceChildren();
        mutWrap.hidden = !mutuals.length;
        if ($('haruUpMutualCount')) $('haruUpMutualCount').textContent = String(data.mutualFriendsCount || mutuals.length);
        if (mutStack && mutuals.length) {
          for (const mf of mutuals.slice(0, 4)) {
            if (mf.profileRev && /^[a-f0-9]{32}$/.test(mf.profileRev)) profiles[mf.username] = mf.profileRev;
            const sAv = document.createElement('span');
            sAv.className = 'haru-up-mini-stack-av';
            sAv.textContent = (mf.displayName || mf.username || 'H').charAt(0).toUpperCase();
            const mSrc = avatarUrl(mf.username);
            if (mSrc) {
              const im = document.createElement('img');
              im.src = mSrc;
              im.alt = '';
              im.onerror = () => im.remove();
              sAv.append(im);
            }
            mutStack.append(sAv);
          }
        }
        let showAllMutuals = false;
        const renderMutualGrid = () => {
          mutGrid.replaceChildren();
          const cap = showAllMutuals ? mutuals.length : Math.min(6, mutuals.length);
          for (const mf of mutuals.slice(0, cap)) {
            if (mf.profileRev && /^[a-f0-9]{32}$/.test(mf.profileRev)) profiles[mf.username] = mf.profileRev;
            const pill = document.createElement('button');
            pill.type = 'button';
            pill.className = 'haru-up-mutual-pill';
            pill.title = (mf.displayName || mf.username) + ' (@' + mf.username + ')';
            pill.onclick = () => openUserProfile(mf.username);
            const av = document.createElement('span');
            av.className = 'haru-up-mutual-av';
            av.textContent = (mf.displayName || mf.username || 'H').charAt(0).toUpperCase();
            const mSrc = avatarUrl(mf.username);
            if (mSrc) {
              const im = document.createElement('img');
              im.src = mSrc;
              im.alt = '';
              im.onerror = () => im.remove();
              av.append(im);
            }
            const nm = document.createElement('span');
            nm.className = 'haru-up-mutual-name';
            nm.textContent = mf.displayName || mf.username;
            pill.append(av, nm);
            mutGrid.append(pill);
          }
          if (mutMore) {
            const remaining = mutuals.length - 6;
            if (remaining > 0) {
              mutMore.hidden = false;
              mutMore.textContent = showAllMutuals ? 'Show fewer' : ('Show ' + remaining + ' more mutual friend' + (remaining === 1 ? '' : 's'));
              mutMore.onclick = () => { showAllMutuals = !showAllMutuals; renderMutualGrid(); };
            } else {
              mutMore.hidden = true;
            }
          }
        };
        if (mutuals.length) renderMutualGrid();
      }

      const shared = data.sharedGroups || [];
      $('haruUpGroupsWrap').hidden = !shared.length;
      const grpBox = $('haruUpGroups');
      grpBox.replaceChildren();
      for (const g of shared) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'haru-up-group-chip';
        const gUrl = g.avatarRev ? groupAvatarUrl(g.id, g.avatarRev) : '';
        if (gUrl) {
          const thumb = document.createElement('img');
          thumb.className = 'haru-up-group-thumb';
          thumb.src = gUrl;
          thumb.alt = '';
          thumb.onerror = () => thumb.remove();
          chip.append(thumb);
        }
        const cnt = Number(g.members ?? g.memberCount ?? 0);
        const lbl = document.createElement('span');
        lbl.textContent = cnt ? (g.name + ' · ' + cnt) : g.name;
        chip.append(lbl);
        chip.onclick = () => {
          dlg.close();
          selectConversation(g.id);
        };
        grpBox.append(chip);
      }

      const acts = $('haruUpActions');
      acts.replaceChildren();
      const mkBtn = (text, cls, iconD, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = cls;
        if (iconD) b.append(makeSvg(iconD));
        const sp = document.createElement('span');
        sp.textContent = text;
        b.append(sp);
        b.onclick = onClick;
        return b;
      };

      if (rel === 'self') {
        acts.append(mkBtn('Edit profile', 'haru-btn-primary', 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z', () => {
          dlg.close();
          openProfileEditModal('identity');
        }));
      } else if (rel === 'preview') {
        acts.append(mkBtn('Open preview chat', 'haru-btn-primary', 'M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.4 0-2.7-.3-3.9-.9L4 20.5l1.4-4.4A8.4 8.4 0 0 1 4 11.5a8.5 8.5 0 1 1 17 0Z', () => {
          dlg.close();
          if (data.dmConvId) selectConversation(data.dmConvId);
        }));
      } else {
        if (rel === 'friend' || data.dmConvId) {
          acts.append(mkBtn('Message', 'haru-btn-primary', 'M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.4 0-2.7-.3-3.9-.9L4 20.5l1.4-4.4A8.4 8.4 0 0 1 4 11.5a8.5 8.5 0 1 1 17 0Z', async () => {
            try {
              let cid = data.dmConvId;
              if (!cid) {
                const res = await apiJson('conversations/dm', { target: u.username });
                cid = res.conversation.id;
                await refreshConversations();
              }
              dlg.close();
              $('haruFriends')?.open && $('haruFriends').close();
              $('haruGroupInfo')?.open && $('haruGroupInfo').close();
              selectConversation(cid);
            } catch (ex) { $('haruUpStatus').textContent = ex.message; }
          }));
          acts.append(mkBtn('Call', 'haru-btn-secondary', 'M5 3h4l2 5-3 2a13 13 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2Z', async () => {
            try {
              let cid = data.dmConvId;
              if (!cid) {
                const res = await apiJson('conversations/dm', { target: u.username });
                cid = res.conversation.id;
                await refreshConversations();
              }
              dlg.close();
              $('haruFriends')?.open && $('haruFriends').close();
              $('haruGroupInfo')?.open && $('haruGroupInfo').close();
              selectConversation(cid);
              setTimeout(() => window.__hjStartVoiceCall?.(), 260);
            } catch (ex) { $('haruUpStatus').textContent = ex.message; }
          }));
        }
        if (rel === 'none') {
          acts.append(mkBtn('Add friend', 'haru-btn-primary', 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19 8v6M16 11h6', async () => {
            try {
              $('haruUpStatus').textContent = 'Sending request…';
              await apiJson('friends/request', { target: u.username });
              await refreshFriends();
              void openUserProfile(u.username);
            } catch (ex) { $('haruUpStatus').textContent = ex.message; }
          }));
        } else if (rel === 'incoming') {
          acts.append(mkBtn('Accept request', 'haru-btn-primary', 'm5 12 4.5 4.5L19 7', async () => {
            try {
              await apiJson('friends/respond', { from: u.username, accept: true });
              await refreshFriends();
              void openUserProfile(u.username);
            } catch (ex) { $('haruUpStatus').textContent = ex.message; }
          }));
          acts.append(mkBtn('Decline', 'haru-btn-cancel', 'm7 7 10 10M17 7 7 17', async () => {
            try {
              await apiJson('friends/respond', { from: u.username, accept: false });
              await refreshFriends();
              void openUserProfile(u.username);
            } catch (ex) { $('haruUpStatus').textContent = ex.message; }
          }));
        } else if (rel === 'outgoing') {
          acts.append(mkBtn('Cancel request', 'haru-btn-cancel', 'm7 7 10 10M17 7 7 17', async () => {
            try {
              await apiJson('friends/cancel', { to: u.username });
              await refreshFriends();
              void openUserProfile(u.username);
            } catch (ex) { $('haruUpStatus').textContent = ex.message; }
          }));
        } else if (rel === 'friend') {
          if (data.dmConvId) {
            const dmConv = conversations.find(c => c.id === data.dmConvId);
            const peerIsAdmin = u.role === 'admin' || Boolean(dmConv?.peerIsAdmin);
            const isMuted = !peerIsAdmin && Boolean(dmConv?.muted);
            const muteBtn = mkBtn(
              peerIsAdmin ? 'Admin · Alerts on' : isMuted ? 'Unmute chat' : 'Mute chat',
              'haru-btn-secondary' + (isMuted ? ' is-muted-active' : ''),
              isMuted
                ? 'M13.73 21a2 2 0 0 1-3.46 0M18.63 13A17.9 17.9 0 0 1 18 8M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14M18 8a6 6 0 0 0-9.33-5M2 2l20 20'
                : 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
              async () => {
                if (peerIsAdmin) return;
                muteBtn.disabled = true;
                try {
                  await toggleConversationMute(data.dmConvId, !isMuted);
                  $('haruUpStatus').textContent = !isMuted ? 'Chat muted.' : 'Chat alerts restored.';
                  void openUserProfile(u.username, { silent: true });
                } catch (ex) {
                  $('haruUpStatus').textContent = ex.message;
                  muteBtn.disabled = false;
                }
              }
            );
            if (peerIsAdmin) {
              muteBtn.disabled = true;
              muteBtn.title = 'Admin accounts cannot be muted';
            }
            acts.append(muteBtn);
          }
          acts.append(mkBtn('Remove', 'haru-btn-danger', 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM16 11h6', async () => {
            if (!confirm('Remove ' + (u.displayName || u.username) + ' from your friends?')) return;
            try {
              await apiJson('friends/remove', { target: u.username });
              await refreshFriends();
              void openUserProfile(u.username);
            } catch (ex) { $('haruUpStatus').textContent = ex.message; }
          }));
        }
        if (me.role === 'admin' && u.role !== 'admin' && u.role !== 'preview' && u.username !== me.username) {
          acts.append(mkBtn(u.accountStatus && u.accountStatus !== 'active' ? 'Moderation' : 'Moderate', 'haru-btn-secondary', 'M12 3 19 6v6c0 5-3.4 8-7 9-3.6-1-7-4-7-9V6l7-3Z', () => {
            dlg.close();
            void openAdminUsersModal(u.username);
          }));
        }
      }
    } catch (ex) {
      if (token === profileViewToken) $('haruUpStatus').textContent = ex.message || 'Could not load profile.';
    }
  }
  window.__haruOpenUserProfile = openUserProfile;
  window.__haruLookupUser = username => {
    const target = String(username || '').trim();
    if (!target) return null;
    const room = window.__haruGetRoomState?.();
    const feed = room?.latest;
    const cached = users.find(u => u.username === target)
      || (me && target === me.username ? me : null)
      || (friendsState.friends || []).find(u => u.username === target)
      || null;
    const nick = feed?.nicknames?.[target] || '';
    const displayName = target === 'preview_bot'
      ? (existingPreview()?.title || 'Haru Preview')
      : (nick || cached?.displayName || target);
    const onlineSet = Array.isArray(feed?.onlineMembers) ? feed.onlineMembers : [];
    const online = feed?.convType === 'group'
      ? onlineSet.includes(target)
      : (target === feed?.peer ? Boolean(feed?.online) : Boolean(cached?.online));
    const isSelf = Boolean(me && target === me.username);
    const isPreview = target === 'preview_bot';
    const conv = activeConv();
    const canMessage = Boolean(!isSelf && !isPreview && conv?.type === 'group');
    let av = avatarUrl(target);
    if (!av && feed?.profiles?.[target] && /^[a-f0-9]{32}$/.test(feed.profiles[target])) {
      av = '/api/haru/profile/' + encodeURIComponent(target) + '?v=' + feed.profiles[target];
    }
    return {
      username: target,
      displayName,
      avatarUrl: av,
      tagline: cached?.tagline || '',
      role: cached?.role || '',
      online,
      isSelf,
      canMessage
    };
  };
  window.__haruStartDmWith = async username => {
    const target = String(username || '').trim();
    if (!target || !me || target === me.username || target === 'preview_bot') return;
    try {
      const res = await apiJson('conversations/dm', { target });
      await refreshConversations();
      if (res?.conversation?.id) selectConversation(res.conversation.id);
    } catch {}
  };

  if ($('openChatmateProfile')) {
    $('openChatmateProfile').onclick = () => {
      const conv = activeConv();
      if (!conv) return;
      if (conv.type === 'group') { openGroupInfoModal(); return; }
      const target = conv.type === 'preview' ? 'preview_bot' : (conv.peer || '');
      if (target) openUserProfile(target);
    };
  }

  // ===== CONNECTION BOND STUDIO (Partner · Best Friends · Close Friends with Mutual Consent) =====
  let bondTarget = null;
  let bondSelectedTier = 'partner';

  function setBondStageAvatar(initEl, imgEl, nameEl, userObj) {
    const label = userObj?.displayName || userObj?.username || 'User';
    if (initEl) initEl.textContent = label.charAt(0).toUpperCase();
    if (nameEl) nameEl.textContent = label;
    const src = userObj?.username ? avatarUrl(userObj.username) : '';
    if (imgEl) {
      if (src) {
        imgEl.src = src;
        imgEl.onload = () => { imgEl.hidden = false; };
        imgEl.onerror = () => { imgEl.hidden = true; };
      } else {
        imgEl.hidden = true;
        imgEl.removeAttribute('src');
      }
    }
  }

  function paintBondTierStage(tier, activeBond) {
    const t = BOND_META[tier] ? tier : 'partner';
    bondSelectedTier = t;
    const meta = BOND_META[t];
    const stage = $('haruBondStage');
    if (stage) stage.dataset.tier = t;
    const orb = $('haruBondCrestOrb');
    if (orb) orb.replaceChildren(makeSvg(meta.icon));
    for (const card of document.querySelectorAll('#haruBondTiers button[data-bond-tier]')) {
      card.setAttribute('aria-pressed', String(card.dataset.bondTier === t));
    }
    const sendBtn = $('haruBondSendBtn');
    if (sendBtn) {
      const alreadySame = activeBond && activeBond.tier === t;
      sendBtn.disabled = Boolean(alreadySame);
      sendBtn.textContent = alreadySame
        ? ('Already ' + meta.label)
        : ('Request ' + meta.label);
    }
    const hint = $('haruBondConsentHint');
    if (hint) {
      hint.textContent = t === 'partner'
        ? 'Requires mutual consent. Each person can hold one Partner bond at a time.'
        : 'Sends a consent request first. Nothing activates until they accept.';
    }
  }

  function openBondDialog(targetUser, hint = null) {
    if (!targetUser || !me) return;
    const dlg = $('haruBondDialog');
    if (!dlg) return;
    bondTarget = targetUser;
    const uname = targetUser.username;
    const peerName = targetUser.displayName || uname;

    const hasHintReq = Boolean(hint && Object.prototype.hasOwnProperty.call(hint, 'bondRequest'));
    const activeBond = hint && Object.prototype.hasOwnProperty.call(hint, 'bond')
      ? hint.bond
      : ((bondsState.bonds || []).find(b => b.username === uname) || null);
    const incomingReq = hasHintReq
      ? (hint.bondRequest?.direction === 'incoming' ? hint.bondRequest : null)
      : ((bondsState.incoming || []).find(r => r.from === uname) || null);
    const outgoingReq = hasHintReq
      ? (hint.bondRequest?.direction === 'outgoing' ? hint.bondRequest : null)
      : ((bondsState.outgoing || []).find(r => r.to === uname) || null);

    setBondStageAvatar($('haruBondMeInit'), $('haruBondMeImg'), $('haruBondMeName'), me);
    setBondStageAvatar($('haruBondPeerInit'), $('haruBondPeerImg'), $('haruBondPeerName'), targetUser);
    $('haruBondStatus').textContent = '';
    if ($('haruBondNoteInput')) $('haruBondNoteInput').value = '';

    const consentBox = $('haruBondConsentBox');
    const selectBox = $('haruBondSelectBox');
    const curStrip = $('haruBondCurrentStrip');

    if (incomingReq && BOND_META[incomingReq.tier]) {
      const imeta = BOND_META[incomingReq.tier];
      if (consentBox) consentBox.hidden = false;
      if (selectBox) selectBox.hidden = true;
      $('haruBondTitle').textContent = peerName + ' invited you';
      $('haruBondSubtitle').textContent = 'Approve to show ' + imeta.label + ' on both profiles and chat.';
      $('haruBondConsentCrest').replaceChildren(makeSvg(imeta.icon));
      $('haruBondConsentTitle').textContent = imeta.label + ' request';
      $('haruBondConsentMeta').textContent = 'From ' + peerName + ' (@' + uname + ') · Mutual consent required';
      const noteEl = $('haruBondConsentNote');
      if (incomingReq.note) {
        noteEl.textContent = '“' + incomingReq.note + '”';
        noteEl.hidden = false;
      } else {
        noteEl.hidden = true;
      }
      paintBondTierStage(incomingReq.tier, activeBond);
    } else {
      if (consentBox) consentBox.hidden = true;
      if (selectBox) selectBox.hidden = false;
      if (activeBond && BOND_META[activeBond.tier]) {
        $('haruBondTitle').textContent = 'Manage connection';
        $('haruBondSubtitle').textContent = 'Switch tiers with mutual approval or remove anytime.';
        if (curStrip) {
          curStrip.hidden = false;
          $('haruBondCurrentLabel').replaceChildren(makeBondCrest(activeBond.tier, false));
        }
        paintBondTierStage(activeBond.tier, activeBond);
      } else {
        $('haruBondTitle').textContent = 'Connect with ' + peerName;
        $('haruBondSubtitle').textContent = 'Pick a connection tier. Activates once they approve.';
        if (curStrip) curStrip.hidden = true;
        paintBondTierStage(outgoingReq?.tier || 'partner', null);
      }
      if (outgoingReq && BOND_META[outgoingReq.tier]) {
        $('haruBondStatus').textContent = 'Pending ' + BOND_META[outgoingReq.tier].label + ' request, awaiting their approval.';
      }
    }

    if (!dlg.open) dlg.showModal();
  }

  $('haruBondTiers')?.addEventListener('click', e => {
    const card = e.target.closest('button[data-bond-tier]');
    if (!card || !bondTarget) return;
    const activeBond = (bondsState.bonds || []).find(b => b.username === bondTarget.username) || null;
    paintBondTierStage(card.dataset.bondTier, activeBond);
  });

  if ($('haruBondSendBtn')) {
    $('haruBondSendBtn').onclick = async () => {
      if (!bondTarget) return;
      const btn = $('haruBondSendBtn');
      const status = $('haruBondStatus');
      btn.disabled = true;
      status.textContent = 'Sending request…';
      try {
        const note = ($('haruBondNoteInput')?.value || '').trim();
        const res = await apiJson('bonds/request', { target: bondTarget.username, tier: bondSelectedTier, note });
        await refreshFriends();
        await refreshConversations();
        const meta = BOND_META[bondSelectedTier] || BOND_META.close_friends;
        status.textContent = res.accepted
          ? ('Mutual match! You and ' + (bondTarget.displayName || bondTarget.username) + ' are now ' + meta.label + '.')
          : ('Sent ' + meta.label + ' request to ' + (bondTarget.displayName || bondTarget.username) + '. Waiting for consent.');
        if ($('haruUserProfile')?.open) void openUserProfile(bondTarget.username);
        setTimeout(() => { if ($('haruBondDialog')?.open) $('haruBondDialog').close(); }, 950);
      } catch (ex) {
        status.textContent = ex.message;
        btn.disabled = false;
      }
    };
  }

  if ($('haruBondAcceptBtn')) {
    $('haruBondAcceptBtn').onclick = async () => {
      if (!bondTarget) return;
      const btn = $('haruBondAcceptBtn');
      const status = $('haruBondStatus');
      btn.disabled = true;
      status.textContent = 'Activating connection…';
      try {
        await apiJson('bonds/respond', { from: bondTarget.username, accept: true });
        await refreshFriends();
        await refreshConversations();
        if ($('haruUserProfile')?.open) void openUserProfile(bondTarget.username);
        $('haruBondDialog')?.close();
      } catch (ex) {
        status.textContent = ex.message;
      } finally { btn.disabled = false; }
    };
  }

  if ($('haruBondDeclineBtn')) {
    $('haruBondDeclineBtn').onclick = async () => {
      if (!bondTarget) return;
      const btn = $('haruBondDeclineBtn');
      const status = $('haruBondStatus');
      btn.disabled = true;
      try {
        await apiJson('bonds/respond', { from: bondTarget.username, accept: false });
        await refreshFriends();
        if ($('haruUserProfile')?.open) void openUserProfile(bondTarget.username);
        $('haruBondDialog')?.close();
      } catch (ex) {
        status.textContent = ex.message;
      } finally { btn.disabled = false; }
    };
  }

  if ($('haruBondRemoveBtn')) {
    $('haruBondRemoveBtn').onclick = async () => {
      if (!bondTarget) return;
      if (!confirm('Remove your connection tier with ' + (bondTarget.displayName || bondTarget.username) + '? You will remain friends.')) return;
      const btn = $('haruBondRemoveBtn');
      const status = $('haruBondStatus');
      btn.disabled = true;
      try {
        await apiJson('bonds/remove', { target: bondTarget.username });
        await refreshFriends();
        await refreshConversations();
        if ($('haruUserProfile')?.open) void openUserProfile(bondTarget.username);
        $('haruBondDialog')?.close();
      } catch (ex) {
        status.textContent = ex.message;
      } finally { btn.disabled = false; }
    };
  }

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

  // ===== REVAMPED GROUP INFO HUB =====
  let activeGiTab = 'members';
  function syncGiTabIndicator() {
    const rail = $('haruGiTabs');
    const ind = rail?.querySelector('.haru-gi-indicator');
    const active = rail?.querySelector('button[aria-selected="true"]');
    moveSlideIndicator(rail, ind, active);
  }
  function switchGiTab(tab) {
    const next = ['members', 'add', 'manage'].includes(tab) ? tab : 'members';
    activeGiTab = next;
    const rail = $('haruGiTabs');
    if (rail) {
      for (const b of rail.querySelectorAll('button[data-gi-tab]')) {
        b.setAttribute('aria-selected', String(b.dataset.giTab === next));
      }
    }
    if ($('haruGiPaneMembers')) $('haruGiPaneMembers').hidden = next !== 'members';
    if ($('haruGiPaneAdd')) $('haruGiPaneAdd').hidden = next !== 'add';
    if ($('haruGiPaneManage')) $('haruGiPaneManage').hidden = next !== 'manage';
    requestAnimationFrame(syncGiTabIndicator);
  }
  $('haruGiTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-gi-tab]');
    if (btn) switchGiTab(btn.dataset.giTab);
  });
  window.addEventListener('resize', () => {
    if ($('haruGroupInfo')?.open) requestAnimationFrame(syncGiTabIndicator);
  });

  function renderGroupMembersList(conv) {
    const memList = $('haruGroupMembersList');
    if (!memList || !conv) return;
    const needle = ($('haruGiMemberFilter')?.value || '').trim().toLowerCase();
    memList.replaceChildren();
    const roomFeed = window.__haruGetRoomState?.()?.latest;
    const onlineSet = new Set(Array.isArray(roomFeed?.onlineMembers) ? roomFeed.onlineMembers : []);
    const filtered = (conv.members || []).filter(uname => {
      if (!needle) return true;
      const info = users.find(u => u.username === uname);
      return uname.toLowerCase().includes(needle) || (info?.displayName || '').toLowerCase().includes(needle);
    });
    if (!filtered.length) {
      const p = document.createElement('div');
      p.className = 'haru-gi-empty';
      p.textContent = 'No matching members.';
      memList.append(p);
      return;
    }
    const sorted = [...filtered].sort((a, b) => {
      const rank = u => u === conv.createdBy ? 0 : (u === me.username ? 1 : (onlineSet.has(u) ? 2 : 3));
      const d = rank(a) - rank(b);
      if (d !== 0) return d;
      const na = users.find(x => x.username === a)?.displayName || a;
      const nb = users.find(x => x.username === b)?.displayName || b;
      return na.localeCompare(nb);
    });
    for (const uname of sorted) {
      const info = users.find(u => u.username === uname) || { username: uname, displayName: uname };
      const isOnline = onlineSet.has(uname);
      const row = document.createElement('div');
      row.className = 'haru-gi-mem-row';
      const left = document.createElement('button');
      left.type = 'button';
      left.className = 'haru-gi-mem-btn';
      left.setAttribute('aria-label', 'View profile of ' + (info.displayName || uname));
      left.onclick = () => openUserProfile(uname);
      const avWrap = document.createElement('span');
      avWrap.className = 'haru-gi-mem-av';
      avWrap.append(buildUserAvatar(info));
      if (isOnline) {
        const dot = document.createElement('span');
        dot.className = 'haru-gi-mem-dot';
        dot.setAttribute('aria-hidden', 'true');
        avWrap.append(dot);
      }
      const txt = document.createElement('span');
      txt.className = 'haru-gi-mem-copy';
      const topLine = document.createElement('span');
      topLine.className = 'haru-gi-mem-name';
      const st = document.createElement('strong');
      st.textContent = info.displayName || uname;
      topLine.append(st);
      if (uname === conv.createdBy) {
        const badge = document.createElement('span');
        badge.className = 'haru-gi-role-pill is-host';
        badge.textContent = 'Host';
        topLine.append(badge);
      } else if (uname === me.username) {
        const badge = document.createElement('span');
        badge.className = 'haru-gi-role-pill';
        badge.textContent = 'You';
        topLine.append(badge);
      }
      const sm = document.createElement('small');
      sm.textContent = '@' + uname + (info.tagline ? ' · ' + info.tagline : (isOnline ? ' · Online' : ''));
      txt.append(topLine, sm);
      left.append(avWrap, txt);
      row.append(left);
      if (uname !== conv.createdBy && uname !== me.username) {
        const rem = document.createElement('button');
        rem.type = 'button';
        rem.className = 'haru-gi-rem-btn';
        rem.title = 'Remove ' + (info.displayName || uname);
        rem.setAttribute('aria-label', 'Remove ' + (info.displayName || uname) + ' from group');
        rem.append(makeSvg('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM16 11h6'));
        rem.onclick = async () => {
          rem.disabled = true;
          await apiJson('conversations/update', { convId: conv.id, removeMember: uname });
          await refreshConversations();
          openGroupInfoModal(activeGiTab);
        };
        row.append(rem);
      } else {
        const chev = document.createElement('span');
        chev.className = 'haru-gi-mem-chev';
        chev.setAttribute('aria-hidden', 'true');
        chev.append(makeSvg('m9 6 6 6-6 6'));
        row.append(chev);
      }
      memList.append(row);
    }
  }
  $('haruGiMemberFilter')?.addEventListener('input', () => {
    const conv = activeConv();
    if (conv?.type === 'group') renderGroupMembersList(conv);
  });

  async function openGroupInfoModal(initialTab = 'members') {
    const conv = activeConv();
    if (!conv || conv.type !== 'group') return;
    $('options')?.open && $('options').close();
    await refreshFriends();
    try {
      const data = await apiJson('users');
      users = data.users || users;
    } catch {}
    const freshConv = activeConv() || conv;
    const memberCount = (freshConv.members || []).length;
    $('haruGroupInfoTitle').textContent = freshConv.name || freshConv.title || 'Group Chat';
    if ($('haruGiCountPill')) $('haruGiCountPill').textContent = memberCount + (memberCount === 1 ? ' member' : ' members');
    if ($('haruGiTabMemCount')) $('haruGiTabMemCount').textContent = String(memberCount);
    const vState = window.__haruVoiceState?.();
    const inThisVoice = Boolean(vState?.joined && vState?.convId === freshConv.id);
    if ($('haruGiActVoiceLbl')) $('haruGiActVoiceLbl').textContent = inThisVoice ? 'Open voice room' : 'Join voice room';
    if ($('haruGiActVoiceSub')) $('haruGiActVoiceSub').textContent = inThisVoice ? 'Connected · Return to active room' : 'Drop-in group audio · 128 kbps';
    if ($('haruGiActVoiceTag')) $('haruGiActVoiceTag').textContent = inThisVoice ? 'Open' : 'Join';
    $('haruGiActVoice')?.classList.toggle('is-active', inThisVoice);
    if ($('haruGiSub')) {
      const host = users.find(u => u.username === freshConv.createdBy);
      const hostLabel = host?.displayName || ('@' + (freshConv.createdBy || 'member'));
      $('haruGiSub').textContent = 'Hosted by ' + hostLabel + (freshConv.createdAt ? ' · Created ' + fmtMemberSince(freshConv.createdAt) : '');
    }
    const stackEl = $('haruGiStack');
    if (stackEl) {
      stackEl.replaceChildren();
      const shown = (freshConv.members || []).slice(0, 5);
      for (const uname of shown) {
        const info = users.find(u => u.username === uname) || { username: uname, displayName: uname };
        const av = buildUserAvatar(info);
        av.className = 'haru-gi-stack-av';
        stackEl.append(av);
      }
      if (memberCount > shown.length) {
        const more = document.createElement('span');
        more.className = 'haru-gi-stack-av is-more';
        more.textContent = '+' + (memberCount - shown.length);
        stackEl.append(more);
      }
    }
    syncGroupPhotoPreviews(freshConv);
    $('haruGroupRenameInput').value = freshConv.name || '';
    if ($('haruGiMemberFilter')) $('haruGiMemberFilter').value = '';
    $('haruGroupInfoStatus').textContent = '';

    renderGroupMembersList(freshConv);

    const candidates = (friendsState.friends || []).filter(u => !freshConv.members.includes(u.username));
    const addList = $('haruGroupAddList');
    addList.replaceChildren();
    if (!candidates.length) {
      const box = document.createElement('div');
      box.className = 'haru-gi-empty';
      box.textContent = (friendsState.friends || []).length
        ? 'All of your friends are already in this group.'
        : 'Add friends by UID first to invite them here.';
      addList.append(box);
    } else {
      for (const u of candidates) {
        const row = document.createElement('div');
        row.className = 'haru-gi-mem-row';
        const left = document.createElement('button');
        left.type = 'button';
        left.className = 'haru-gi-mem-btn';
        left.onclick = () => openUserProfile(u.username);
        const st = document.createElement('strong'); st.textContent = u.displayName || u.username;
        const sm = document.createElement('small'); sm.textContent = '@' + u.username + (u.uid ? ' · ' + formatUid(u.uid) : '');
        const txt = document.createElement('span'); txt.className = 'haru-gi-mem-copy'; txt.append(st, sm);
        left.append(buildUserAvatar(u), txt);
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'haru-gi-add-btn';
        addBtn.textContent = 'Add';
        addBtn.onclick = async () => {
          addBtn.disabled = true;
          await apiJson('conversations/update', { convId: freshConv.id, addMembers: [u.username] });
          await refreshConversations();
          openGroupInfoModal('add');
        };
        row.append(left, addBtn);
        addList.append(row);
      }
    }

    switchGiTab(initialTab);
    syncGroupMuteButton();
    if (!$('haruGroupInfo').open) $('haruGroupInfo').showModal();
    requestAnimationFrame(syncGiTabIndicator);
    setTimeout(syncGiTabIndicator, 60);
  }

  $('haruGroupInfoBtn').onclick = () => openGroupInfoModal('members');
  $('openGroupFromSettings').onclick = () => openGroupInfoModal('members');
  if ($('haruGiActMute')) {
    $('haruGiActMute').onclick = async () => {
      const conv = activeConv();
      if (!conv) return;
      const btn = $('haruGiActMute');
      btn.disabled = true;
      try {
        const res = await toggleConversationMute(conv.id, !conv.muted);
        $('haruGroupInfoStatus').textContent = res.muted
          ? 'Group muted. @mentions and admin messages still notify.'
          : 'Group notifications unmuted.';
      } catch (ex) {
        $('haruGroupInfoStatus').textContent = ex.message;
      } finally {
        btn.disabled = false;
      }
    };
  }
  if ($('haruGiQuickRename')) {
    $('haruGiQuickRename').onclick = () => {
      switchGiTab('manage');
      setTimeout(() => $('haruGroupRenameInput')?.focus(), 60);
    };
  }
  if ($('haruGiActVoice')) {
    $('haruGiActVoice').onclick = () => {
      $('haruGroupInfo').close();
      window.__hjStartVoiceCall?.();
    };
  }
  if ($('haruGiActPhotos')) {
    $('haruGiActPhotos').onclick = () => {
      $('haruGroupInfo').close();
      const nativePhotos = $('hj-open-shared-photos');
      if (nativePhotos) nativePhotos.click();
      else void openWebSharedPhotos();
    };
  }
  if ($('haruGiActSearch')) {
    $('haruGiActSearch').onclick = () => {
      $('haruGroupInfo').close();
      $('chatSearch')?.click();
    };
  }
  if ($('haruGiActNicks')) {
    $('haruGiActNicks').onclick = () => {
      $('haruGroupInfo').close();
      $('openNicknames')?.click();
    };
  }

  function syncGroupPhotoPreviews(conv) {
    if (!conv) return;
    const ch = (conv.name || conv.title || 'G').charAt(0).toUpperCase();
    const url = groupAvatarUrl(conv);
    if ($('haruGiAvatarInit')) $('haruGiAvatarInit').textContent = ch;
    if ($('haruGroupPhotoInit')) $('haruGroupPhotoInit').textContent = ch;
    const applyImg = img => {
      if (!img) return;
      if (url) {
        if (img.getAttribute('src') !== url) {
          img.hidden = true;
          img.src = url;
          img.onload = () => { img.hidden = false; };
          img.onerror = () => { img.hidden = true; };
        } else if (img.complete && img.naturalWidth) {
          img.hidden = false;
        }
      } else {
        img.hidden = true;
        img.removeAttribute('src');
      }
    };
    applyImg($('haruGiAvatarImg'));
    applyImg($('haruGroupPhotoPrevImg'));
    if ($('haruGroupPhotoPickBtn')) $('haruGroupPhotoPickBtn').textContent = url ? 'Change photo' : 'Choose photo';
    if ($('haruGroupPhotoRemBtn')) $('haruGroupPhotoRemBtn').hidden = !url;
  }

  async function uploadGroupPhotoFile(convId, file) {
    let payload;
    const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name || '');
    if (isGif) {
      if (file.size > Math.floor(2.8 * 1024 * 1024)) throw new Error('Choose a GIF up to 2.8 MB.');
      const b64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(',')[1]);
        r.onerror = () => rej(new Error('Could not read GIF.'));
        r.readAsDataURL(file);
      });
      payload = { convId, data: b64, type: 'image/gif' };
    } else {
      if (file.size > 20 * 1024 * 1024) throw new Error('Choose an image up to 20 MB.');
      const src = URL.createObjectURL(file);
      try {
        const im = new Image(); im.src = src; await im.decode();
        const side = Math.min(im.naturalWidth, im.naturalHeight);
        if (!side) throw new Error('Choose a readable image.');
        const c = document.createElement('canvas'); c.width = c.height = Math.min(side, 384);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#181c26'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, c.width, c.height);
        payload = { convId, jpeg: c.toDataURL('image/jpeg', 0.86).split(',')[1] };
      } finally { URL.revokeObjectURL(src); }
    }
    const r = await apiJson('conversations/group-avatar', payload, 25000);
    const conv = conversations.find(c => c.id === convId);
    if (conv) conv.avatarRev = r.revision || null;
    syncGroupPhotoPreviews(conv);
    renderConversations();
    updateWebSettingsValues();
    document.dispatchEvent(new CustomEvent('haru:group-avatar', { detail: { convId, revision: r.revision || null } }));
    await window.__haruRefreshRoom?.();
    return isGif;
  }

  async function removeGroupPhoto(convId) {
    await apiJson('conversations/group-avatar', { convId, remove: true });
    const conv = conversations.find(c => c.id === convId);
    if (conv) conv.avatarRev = null;
    syncGroupPhotoPreviews(conv);
    renderConversations();
    updateWebSettingsValues();
    document.dispatchEvent(new CustomEvent('haru:group-avatar', { detail: { convId, revision: null } }));
    await window.__haruRefreshRoom?.();
  }

  let groupPhotoBusy = false;
  const triggerGroupPhotoPick = () => {
    if (groupPhotoBusy) return;
    $('haruGroupPhotoInput')?.click();
  };
  if ($('haruGiAvatarBtn')) $('haruGiAvatarBtn').onclick = triggerGroupPhotoPick;
  if ($('haruGroupPhotoPickBtn')) $('haruGroupPhotoPickBtn').onclick = triggerGroupPhotoPick;
  if ($('haruGroupPhotoInput')) {
    $('haruGroupPhotoInput').onchange = async () => {
      const file = $('haruGroupPhotoInput').files[0];
      $('haruGroupPhotoInput').value = '';
      const conv = activeConv();
      if (!file || !conv || conv.type !== 'group' || groupPhotoBusy) return;
      groupPhotoBusy = true;
      if ($('haruGroupPhotoPickBtn')) $('haruGroupPhotoPickBtn').disabled = true;
      if ($('haruGroupPhotoRemBtn')) $('haruGroupPhotoRemBtn').disabled = true;
      $('haruGroupInfoStatus').textContent = 'Updating group photo…';
      try {
        const isGif = await uploadGroupPhotoFile(conv.id, file);
        $('haruGroupInfoStatus').textContent = isGif ? 'Animated GIF group photo updated.' : 'Group photo updated.';
      } catch (ex) {
        $('haruGroupInfoStatus').textContent = ex.message || 'Could not update group photo.';
      } finally {
        groupPhotoBusy = false;
        if ($('haruGroupPhotoPickBtn')) $('haruGroupPhotoPickBtn').disabled = false;
        if ($('haruGroupPhotoRemBtn')) $('haruGroupPhotoRemBtn').disabled = false;
      }
    };
  }
  if ($('haruGroupPhotoRemBtn')) {
    $('haruGroupPhotoRemBtn').onclick = async () => {
      const conv = activeConv();
      if (!conv || conv.type !== 'group' || groupPhotoBusy) return;
      groupPhotoBusy = true;
      if ($('haruGroupPhotoPickBtn')) $('haruGroupPhotoPickBtn').disabled = true;
      if ($('haruGroupPhotoRemBtn')) $('haruGroupPhotoRemBtn').disabled = true;
      $('haruGroupInfoStatus').textContent = 'Removing group photo…';
      try {
        await removeGroupPhoto(conv.id);
        $('haruGroupInfoStatus').textContent = 'Group photo removed.';
      } catch (ex) {
        $('haruGroupInfoStatus').textContent = ex.message || 'Could not remove group photo.';
      } finally {
        groupPhotoBusy = false;
        if ($('haruGroupPhotoPickBtn')) $('haruGroupPhotoPickBtn').disabled = false;
        if ($('haruGroupPhotoRemBtn')) $('haruGroupPhotoRemBtn').disabled = false;
      }
    };
  }

  $('haruGroupRenameForm').onsubmit = async e => {
    e.preventDefault();
    const conv = activeConv();
    if (!conv) return;
    try {
      const nextName = $('haruGroupRenameInput').value.trim();
      await apiJson('conversations/update', { convId: conv.id, name: nextName });
      $('haruGroupInfoTitle').textContent = nextName || conv.title;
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

  // ===== ADMIN ACCOUNT MODERATION CONSOLE =====
  let adminUsersCache = [];
  let adminUserFilter = 'all';
  let adminModTarget = null;
  let adminModSeverity = 'cooldown';
  let adminModAction = 'disable';
  let adminModHours = 24;

  function formatRemainingTime(until) {
    const ms = Math.max(0, Number(until) - Date.now());
    const mins = Math.ceil(ms / 60000);
    if (mins < 60) return mins + 'm left';
    const hrs = Math.ceil(ms / 3600000);
    if (hrs < 48) return hrs + 'h left';
    return Math.ceil(hrs / 24) + 'd left';
  }

  function formatHoursLabel(h) {
    if (h === 1) return '1 hour';
    if (h < 48) return h + ' hours';
    const days = Math.round(h / 24);
    return days + (days === 1 ? ' day' : ' days');
  }

  function syncAdminModPreview() {
    const prev = $('haruAdminModPreview');
    if (!prev) return;
    const reason = ($('haruAdminModReason')?.value || '').trim();
    const suffix = reason ? (' Reason: "' + reason + '".') : '';
    const head = $('haruAdminModPreviewHead');
    const lbl = $('haruAdminModReasonLbl');
    if (adminModAction === 'mute') {
      if (head) head.textContent = 'Read-only chat bar preview';
      if (lbl) lbl.textContent = 'Mute reason shown in chat';
      prev.textContent = adminModHours > 0
        ? ('Read-only chat mute for ' + formatHoursLabel(adminModHours) + '. User stays signed in and can browse, but cannot send messages or react.' + suffix)
        : ('Indefinite read-only chat mute. User stays signed in and can browse, but cannot send messages or react until unmuted.' + suffix);
    } else if (adminModAction === 'ban') {
      if (head) head.textContent = 'Sign-in screen preview';
      if (lbl) lbl.textContent = 'Reason shown on sign-in';
      prev.textContent = 'This account has been permanently banned by an administrator.' + suffix;
    } else {
      if (head) head.textContent = 'Sign-in screen preview';
      if (lbl) lbl.textContent = 'Reason shown on sign-in';
      prev.textContent = 'This account is temporarily disabled for ' + formatHoursLabel(adminModHours) + '.' + suffix;
    }
    for (const chip of document.querySelectorAll('#haruAdminModTemplates button[data-reason]')) {
      chip.setAttribute('aria-pressed', String(reason === chip.dataset.reason));
    }
  }

  function syncAdminModDrawer() {
    const drawer = $('haruAdminModDrawer');
    const dirWrap = $('haruAdminDirectoryWrap');
    if (!drawer) return;
    if (!adminModTarget) {
      drawer.hidden = true;
      if (dirWrap) dirWrap.hidden = false;
      return;
    }
    drawer.hidden = false;
    if (dirWrap) dirWrap.hidden = true;
    const avEl = $('haruAdminModAv');
    if (avEl) {
      const rebuilt = buildUserAvatar(adminModTarget);
      avEl.replaceChildren(...rebuilt.childNodes);
    }
    $('haruAdminModTarget').textContent = adminModTarget.displayName || adminModTarget.username;
    const isRestricted = adminModTarget.accountStatus === 'banned' || adminModTarget.accountStatus === 'disabled';
    const isMuted = Boolean(adminModTarget.chatMuted);
    const statusLabel = isRestricted
      ? ('Currently ' + adminModTarget.accountStatus)
      : isMuted ? 'Currently muted (read-only)' : 'Active';
    $('haruAdminModSub').textContent = '@' + adminModTarget.username
      + (adminModTarget.uid ? ' · UID ' + formatUid(adminModTarget.uid) : '')
      + ' · ' + statusLabel;
    if ($('haruAdminModRestoreBtn')) {
      $('haruAdminModRestoreBtn').hidden = !(isRestricted || isMuted);
      $('haruAdminModRestoreBtn').textContent = (!isRestricted && isMuted) ? 'Unmute chat' : 'Restore access';
    }

    for (const card of document.querySelectorAll('#haruAdminModSeverity button[data-sev]')) {
      card.setAttribute('aria-pressed', String(card.dataset.sev === adminModSeverity));
    }
    const presetsEl = $('haruAdminModPresets');
    if (presetsEl) {
      presetsEl.hidden = adminModSeverity === 'ban';
      const allowed = adminModSeverity === 'mute'
        ? [1, 6, 24, 168, 0]
        : adminModSeverity === 'suspend' ? [168, 720] : [1, 6, 24];
      for (const btn of presetsEl.querySelectorAll('button[data-mod-action]')) {
        const hrs = Number(btn.dataset.modHours || 0);
        const isMuteIndef = btn.dataset.modAction === 'mute' && hrs === 0;
        const show = isMuteIndef ? adminModSeverity === 'mute' : allowed.includes(hrs);
        btn.hidden = !show;
        const pressed = adminModSeverity === 'mute'
          ? (adminModAction === 'mute' && hrs === adminModHours && (hrs !== 0 || isMuteIndef))
          : (adminModAction === 'disable' && !isMuteIndef && hrs === adminModHours);
        btn.setAttribute('aria-pressed', String(pressed));
      }
    }
    if ($('haruAdminModApplyBtn')) {
      $('haruAdminModApplyBtn').textContent = adminModAction === 'ban'
        ? 'Ban permanently'
        : adminModAction === 'mute'
          ? (adminModHours > 0 ? ('Mute chat for ' + formatHoursLabel(adminModHours)) : 'Mute chat indefinitely')
          : (adminModSeverity === 'suspend' ? ('Suspend for ' + formatHoursLabel(adminModHours)) : ('Disable for ' + formatHoursLabel(adminModHours)));
    }
    syncAdminModPreview();
  }

  function renderAdminUsersList() {
    const listEl = $('haruAdminUserList');
    if (!listEl) return;
    const totalCount = adminUsersCache.length;
    const restrCount = adminUsersCache.filter(u => u.accountStatus === 'banned' || u.accountStatus === 'disabled').length;
    const mutedCount = adminUsersCache.filter(u => u.accountStatus === 'muted' || (u.chatMuted && u.accountStatus !== 'banned' && u.accountStatus !== 'disabled')).length;
    const activeCount = Math.max(0, totalCount - restrCount - mutedCount);
    if ($('haruModKpiTotal')) $('haruModKpiTotal').textContent = String(totalCount);
    if ($('haruModKpiActive')) $('haruModKpiActive').textContent = String(activeCount);
    if ($('haruModKpiMuted')) $('haruModKpiMuted').textContent = String(mutedCount);
    if ($('haruModKpiRestr')) $('haruModKpiRestr').textContent = String(restrCount);

    const needle = ($('haruAdminUserSearch')?.value || '').trim().toLowerCase();
    const filtered = adminUsersCache.filter(u => {
      const isRestr = u.accountStatus === 'banned' || u.accountStatus === 'disabled';
      const isMuted = !isRestr && Boolean(u.chatMuted);
      if (adminUserFilter === 'active' && (isRestr || isMuted)) return false;
      if (adminUserFilter === 'muted' && !isMuted) return false;
      if (adminUserFilter === 'restricted' && !isRestr) return false;
      if (!needle) return true;
      return (u.displayName || '').toLowerCase().includes(needle)
        || (u.username || '').toLowerCase().includes(needle)
        || String(u.uid || '').includes(needle.replace(/\s+/g, ''));
    });
    if ($('haruAdminUserCount')) $('haruAdminUserCount').textContent = String(filtered.length);
    listEl.replaceChildren();
    if (!filtered.length) {
      const box = document.createElement('div');
      box.className = 'haru-empty-inline';
      const p = document.createElement('p');
      p.className = 'haru-hint';
      p.textContent = adminUserFilter === 'muted'
        ? 'No muted accounts.'
        : adminUserFilter === 'restricted' ? 'No banned or disabled accounts.' : 'No matching accounts.';
      box.append(p);
      listEl.append(box);
      return;
    }
    for (const u of filtered) {
      const isRestr = u.accountStatus === 'banned' || u.accountStatus === 'disabled';
      const isMuted = !isRestr && Boolean(u.chatMuted);
      const row = document.createElement('div');
      row.className = 'haru-pick-row haru-admin-user-row' + (isRestr ? ' is-restricted' : isMuted ? ' is-muted-acct' : '');
      row.style.cursor = 'default';
      const left = document.createElement('button');
      left.type = 'button';
      left.className = 'haru-pick-left haru-pick-trigger';
      left.onclick = () => openUserProfile(u.username);
      const txt = document.createElement('span');
      txt.className = 'haru-pick-copy';
      const topLine = document.createElement('span');
      topLine.className = 'haru-gi-mem-name';
      const st = document.createElement('strong');
      st.textContent = u.displayName || u.username;
      topLine.append(st);
      const pill = document.createElement('span');
      if (u.role === 'admin') {
        pill.className = 'haru-tag-pill is-group';
        pill.textContent = 'Admin';
      } else if (u.accountStatus === 'banned') {
        pill.className = 'haru-mod-badge is-banned';
        pill.textContent = 'Banned';
      } else if (u.accountStatus === 'disabled') {
        pill.className = 'haru-mod-badge is-disabled';
        pill.textContent = u.disabled?.until ? ('Disabled · ' + formatRemainingTime(u.disabled.until)) : 'Disabled';
      } else if (isMuted) {
        pill.className = 'haru-mod-badge is-muted';
        pill.textContent = u.chatMute?.until ? ('Muted · ' + formatRemainingTime(u.chatMute.until)) : 'Muted';
      } else {
        pill.className = 'haru-mod-badge is-active';
        pill.textContent = 'Active';
      }
      topLine.append(pill);
      const sm = document.createElement('small');
      const note = u.disabled?.reason || u.chatMute?.reason || '';
      sm.textContent = '@' + u.username
        + (u.uid ? ' · UID ' + formatUid(u.uid) : '')
        + (note ? (' · ' + note) : '');
      txt.append(topLine, sm);
      left.append(buildUserAvatar(u), txt);
      row.append(left);
      if (u.role !== 'admin' && u.username !== me?.username) {
        const acts = document.createElement('div');
        acts.className = 'haru-invite-actions haru-mod-row-acts';
        if (isRestr || isMuted) {
          const resBtn = document.createElement('button');
          resBtn.type = 'button';
          resBtn.className = 'haru-mini-btn is-primary';
          resBtn.textContent = isMuted ? 'Unmute' : 'Restore';
          resBtn.onclick = async () => {
            resBtn.disabled = true;
            try {
              await apiJson('admin/users/moderate', { target: u.username, action: isMuted ? 'unmute' : 'restore' });
              $('haruAdminUserStatus').textContent = (isMuted ? 'Unmuted @' : 'Restored @') + u.username + '.';
              await refreshAdminUsers();
            } catch (ex) { $('haruAdminUserStatus').textContent = ex.message; }
          };
          acts.append(resBtn);
        }
        const modBtn = document.createElement('button');
        modBtn.type = 'button';
        modBtn.className = 'haru-mini-btn' + ((!isRestr && !isMuted) ? ' is-danger' : '');
        modBtn.textContent = (!isRestr && !isMuted) ? 'Moderate' : 'Edit';
        modBtn.onclick = () => {
          adminModTarget = u;
          if (u.accountStatus === 'banned') {
            adminModSeverity = 'ban';
            adminModAction = 'ban';
            adminModHours = 0;
          } else if (isMuted) {
            adminModSeverity = 'mute';
            adminModAction = 'mute';
            adminModHours = u.chatMute?.mode === 'permanent' ? 0 : 24;
          } else {
            adminModSeverity = 'cooldown';
            adminModAction = 'disable';
            adminModHours = 24;
          }
          if ($('haruAdminModReason')) $('haruAdminModReason').value = u.disabled?.reason || u.chatMute?.reason || '';
          syncAdminModDrawer();
        };
        acts.append(modBtn);
        row.append(acts);
      }
      listEl.append(row);
    }
  }

  async function refreshAdminUsers(preselect = '') {
    const status = $('haruAdminUserStatus');
    try {
      const data = await apiJson('admin/users');
      adminUsersCache = data.users || [];
      if (data.profiles) profiles = { ...profiles, ...data.profiles };
      if (data.banners) banners = { ...banners, ...data.banners };
      if (preselect) {
        const found = adminUsersCache.find(u => u.username === preselect && u.role !== 'admin');
        if (found) {
          adminModTarget = found;
          adminModSeverity = found.accountStatus === 'banned' ? 'ban' : 'cooldown';
          adminModAction = found.accountStatus === 'banned' ? 'ban' : 'disable';
          adminModHours = adminModAction === 'ban' ? 0 : 24;
          if ($('haruAdminModReason')) $('haruAdminModReason').value = found.disabled?.reason || '';
        }
      } else if (adminModTarget) {
        adminModTarget = adminUsersCache.find(u => u.username === adminModTarget.username) || null;
      }
      syncAdminModDrawer();
      renderAdminUsersList();
    } catch (ex) {
      if (status) status.textContent = ex.message;
    }
  }

  async function openAdminUsersModal(preselectUsername = '') {
    if (me?.role !== 'admin') return;
    $('options')?.open && $('options').close();
    adminModTarget = null;
    adminUserFilter = 'all';
    if ($('haruAdminUserSearch')) $('haruAdminUserSearch').value = '';
    if ($('haruAdminUserStatus')) $('haruAdminUserStatus').textContent = 'Loading accounts…';
    for (const tab of document.querySelectorAll('#haruAdminUserTabs button[data-au-tab]')) {
      tab.setAttribute('aria-selected', String(tab.dataset.auTab === 'all'));
    }
    syncAdminModDrawer();
    if (!$('haruAdminUsers').open) $('haruAdminUsers').showModal();
    await refreshAdminUsers(preselectUsername);
    if ($('haruAdminUserStatus')?.textContent === 'Loading accounts…') {
      $('haruAdminUserStatus').textContent = '';
    }
  }

  if ($('openAdminUsersFromSettings')) $('openAdminUsersFromSettings').onclick = () => openAdminUsersModal();
  $('haruAdminUserSearch')?.addEventListener('input', renderAdminUsersList);
  $('haruAdminUserTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-au-tab]');
    if (!btn) return;
    adminUserFilter = btn.dataset.auTab || 'all';
    for (const t of document.querySelectorAll('#haruAdminUserTabs button[data-au-tab]')) {
      t.setAttribute('aria-selected', String(t === btn));
    }
    renderAdminUsersList();
  });
  $('haruAdminModSeverity')?.addEventListener('click', e => {
    const card = e.target.closest('button[data-sev]');
    if (!card) return;
    adminModSeverity = card.dataset.sev || 'cooldown';
    if (adminModSeverity === 'ban') {
      adminModAction = 'ban';
      adminModHours = 0;
    } else if (adminModSeverity === 'mute') {
      adminModAction = 'mute';
      adminModHours = [1, 6, 24, 168, 0].includes(adminModHours) ? adminModHours : 24;
    } else if (adminModSeverity === 'suspend') {
      adminModAction = 'disable';
      adminModHours = [168, 720].includes(adminModHours) ? adminModHours : 168;
    } else {
      adminModAction = 'disable';
      adminModHours = [1, 6, 24].includes(adminModHours) ? adminModHours : 24;
    }
    syncAdminModDrawer();
  });
  $('haruAdminModPresets')?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-mod-action]');
    if (!btn) return;
    adminModAction = adminModSeverity === 'mute' ? 'mute' : (btn.dataset.modAction || 'disable');
    adminModHours = Number(btn.dataset.modHours || 0);
    syncAdminModDrawer();
  });
  $('haruAdminModTemplates')?.addEventListener('click', e => {
    const chip = e.target.closest('button[data-reason]');
    if (!chip || !$('haruAdminModReason')) return;
    const cur = $('haruAdminModReason').value.trim();
    $('haruAdminModReason').value = cur === chip.dataset.reason ? '' : chip.dataset.reason;
    syncAdminModPreview();
  });
  $('haruAdminModReason')?.addEventListener('input', syncAdminModPreview);
  if ($('haruAdminModCancel')) {
    $('haruAdminModCancel').onclick = () => {
      adminModTarget = null;
      syncAdminModDrawer();
    };
  }
  if ($('haruAdminModApplyBtn')) {
    $('haruAdminModApplyBtn').onclick = async () => {
      if (!adminModTarget) return;
      const btn = $('haruAdminModApplyBtn');
      const status = $('haruAdminUserStatus');
      btn.disabled = true;
      status.textContent = 'Applying restriction…';
      try {
        await apiJson('admin/users/moderate', {
          target: adminModTarget.username,
          action: adminModAction,
          durationHours: (adminModAction === 'disable' || adminModAction === 'mute') ? adminModHours : 0,
          reason: ($('haruAdminModReason')?.value || '').trim()
        });
        status.textContent = adminModAction === 'ban'
          ? ('Banned @' + adminModTarget.username + ' and revoked active sessions.')
          : adminModAction === 'mute'
            ? ('Muted @' + adminModTarget.username + ' (read-only' + (adminModHours > 0 ? ' for ' + formatHoursLabel(adminModHours) : ', indefinite') + ').')
            : ('Disabled @' + adminModTarget.username + ' for ' + adminModHours + 'h and revoked active sessions.');
        adminModTarget = null;
        await refreshAdminUsers();
      } catch (ex) {
        status.textContent = ex.message;
      } finally { btn.disabled = false; }
    };
  }
  if ($('haruAdminModRestoreBtn')) {
    $('haruAdminModRestoreBtn').onclick = async () => {
      if (!adminModTarget) return;
      const btn = $('haruAdminModRestoreBtn');
      const status = $('haruAdminUserStatus');
      btn.disabled = true;
      status.textContent = 'Restoring account…';
      try {
        await apiJson('admin/users/moderate', { target: adminModTarget.username, action: 'restore' });
        status.textContent = 'Restored @' + adminModTarget.username + '.';
        adminModTarget = null;
        await refreshAdminUsers();
      } catch (ex) {
        status.textContent = ex.message;
      } finally { btn.disabled = false; }
    };
  }

  // ===== ADMIN UNIFIED MEDIA PERMISSIONS (DM 256k Voice + 1440p Screen Share) =====
  let adminMediaUsersCache = [];
  let adminMediaFilter = 'all';

  function resolveUserDmKbps(u) {
    if (!u) return 128;
    if (u.role === 'admin') return 384;
    const raw = Number(u.dmMaxAudioKbps ?? u.dmAudioTier ?? u.dmAudioKbps);
    if (raw === 384 || u.hdVoice384 === true) return 384;
    if (raw === 256 || u.hdVoice256 === true) return 256;
    return 128;
  }

  function renderAdminMediaList() {
    const listEl = $('haruAdminMediaList');
    if (!listEl) return;
    const totalCount = adminMediaUsersCache.length;
    const count384 = adminMediaUsersCache.filter(u => resolveUserDmKbps(u) === 384).length;
    const count256 = adminMediaUsersCache.filter(u => resolveUserDmKbps(u) === 256).length;
    const screenCount = adminMediaUsersCache.filter(u => u.role === 'admin' || u.hdScreen1440 === true).length;
    if ($('haruAmKpiVoice')) {
      const parts = [];
      if (count384) parts.push(count384 + ' · 384k');
      if (count256) parts.push(count256 + ' · 256k');
      $('haruAmKpiVoice').textContent = parts.length ? parts.join(' / ') : ('0 of ' + totalCount);
    }
    if ($('haruAmKpiScreen')) $('haruAmKpiScreen').textContent = screenCount + ' of ' + totalCount;
    if (webOptRefs?.adminMediaVal) {
      webOptRefs.adminMediaVal.textContent = '384k · 1440p';
    }

    const needle = ($('haruAdminMediaSearch')?.value || '').trim().toLowerCase();
    const filtered = adminMediaUsersCache.filter(u => {
      const kbps = resolveUserDmKbps(u);
      const hasScreen = u.role === 'admin' || u.hdScreen1440 === true;
      if (adminMediaFilter === 'voice384' && kbps !== 384) return false;
      if (adminMediaFilter === 'voice256' && kbps !== 256) return false;
      if (adminMediaFilter === 'screen' && !hasScreen) return false;
      if (adminMediaFilter === 'std' && (kbps > 128 || hasScreen)) return false;
      if (!needle) return true;
      return (u.displayName || '').toLowerCase().includes(needle)
        || (u.username || '').toLowerCase().includes(needle)
        || String(u.uid || '').includes(needle.replace(/\s+/g, ''));
    });
    if ($('haruAdminMediaCount')) $('haruAdminMediaCount').textContent = String(filtered.length);
    listEl.replaceChildren();
    if (!filtered.length) {
      const box = document.createElement('div');
      box.className = 'haru-mp-empty';
      box.textContent = adminMediaFilter === 'voice384'
        ? 'No accounts are set to 384 kbps Studio DM audio.'
        : adminMediaFilter === 'voice256'
          ? 'No accounts are set to 256 kbps HD DM audio.'
          : adminMediaFilter === 'screen'
            ? 'No accounts have 1440p screen sharing enabled.'
            : 'No matching accounts.';
      listEl.append(box);
      return;
    }

    const sorted = [...filtered].sort((a, b) => {
      const rank = usr => {
        if (usr.role === 'admin') return 0;
        const k = resolveUserDmKbps(usr);
        if (k === 384) return 1;
        if (k === 256) return 2;
        return usr.hdScreen1440 ? 3 : 4;
      };
      const d = rank(a) - rank(b);
      if (d !== 0) return d;
      return (a.displayName || a.username).localeCompare(b.displayName || b.username);
    });

    function buildAudioTierCell(currentKbps, isAdminRow, onSelect) {
      const cell = document.createElement('div');
      cell.className = 'haru-mp-cell is-audio';
      const cap = document.createElement('span');
      cap.className = 'haru-mp-cell-lbl';
      cap.textContent = 'DM audio';
      if (isAdminRow) {
        const lock = document.createElement('span');
        lock.className = 'haru-mp-default is-studio';
        lock.textContent = '384k · Default';
        lock.title = 'Admin accounts always receive 384 kbps Studio DM audio';
        cell.append(cap, lock);
        return cell;
      }
      const rail = document.createElement('div');
      rail.className = 'haru-mp-tier-rail';
      rail.setAttribute('role', 'radiogroup');
      rail.setAttribute('aria-label', 'DM voice bitrate');
      for (const tier of [
        { kbps: 128, label: '128k', title: 'Standard 128 kbps DM audio' },
        { kbps: 256, label: '256k', title: 'HD 256 kbps DM audio' },
        { kbps: 384, label: '384k', title: 'Studio 384 kbps DM audio' }
      ]) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'haru-mp-tier-btn';
        btn.dataset.tier = String(tier.kbps);
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', String(currentKbps === tier.kbps));
        btn.title = tier.title;
        btn.textContent = tier.label;
        btn.onclick = () => {
          if (currentKbps === tier.kbps) return;
          onSelect(tier.kbps, rail);
        };
        rail.append(btn);
      }
      cell.append(cap, rail);
      return cell;
    }

    function buildScreenCell(label, enabled, isAdminRow, onToggle) {
      const cell = document.createElement('div');
      cell.className = 'haru-mp-cell is-screen';
      const cap = document.createElement('span');
      cap.className = 'haru-mp-cell-lbl';
      cap.textContent = label;
      if (isAdminRow) {
        const lock = document.createElement('span');
        lock.className = 'haru-mp-default';
        lock.textContent = 'Default';
        lock.title = 'Included by default for admin accounts';
        cell.append(cap, lock);
        return cell;
      }
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'haru-mp-switch';
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-checked', String(Boolean(enabled)));
      sw.setAttribute('aria-label', label);
      sw.innerHTML = '<span class="haru-mp-thumb" aria-hidden="true"></span>';
      sw.onclick = () => onToggle(sw);
      cell.append(cap, sw);
      return cell;
    }

    for (const u of sorted) {
      const isAdminRow = u.role === 'admin';
      const userKbps = resolveUserDmKbps(u);
      const hasScreen = isAdminRow || u.hdScreen1440 === true;
      const row = document.createElement('div');
      row.className = 'haru-mp-row';

      const who = document.createElement('button');
      who.type = 'button';
      who.className = 'haru-mp-who';
      who.onclick = () => openUserProfile(u.username);
      const copy = document.createElement('span');
      copy.className = 'haru-mp-copy';
      const top = document.createElement('span');
      top.className = 'haru-mp-name-line';
      const nm = document.createElement('strong');
      nm.textContent = u.displayName || u.username;
      top.append(nm);
      if (isAdminRow) {
        const tag = document.createElement('span');
        tag.className = 'haru-mp-role';
        tag.textContent = 'Admin';
        top.append(tag);
      }
      const sub = document.createElement('small');
      sub.textContent = '@' + u.username + (u.uid ? ' · ' + formatUid(u.uid) : '');
      copy.append(top, sub);
      who.append(buildUserAvatar(u), copy);

      const controls = document.createElement('div');
      controls.className = 'haru-mp-switches';

      const voiceCell = buildAudioTierCell(userKbps, isAdminRow, async (nextKbps, rail) => {
        const btns = [...rail.querySelectorAll('button')];
        for (const b of btns) b.disabled = true;
        rail.classList.add('is-busy');
        const status = $('haruAdminMediaStatus');
        const tierName = nextKbps === 384 ? '384 kbps Studio' : (nextKbps === 256 ? '256 kbps HD' : '128 kbps Standard');
        if (status) status.textContent = 'Updating DM audio to ' + tierName + ' for @' + u.username + '…';
        try {
          const res = await apiJson('admin/users/voice-bitrate', { target: u.username, bitrate: nextKbps });
          const updated = res.user;
          if (updated) {
            adminMediaUsersCache = adminMediaUsersCache.map(x => x.username === updated.username ? { ...x, ...updated } : x);
            users = users.map(x => x.username === updated.username ? { ...x, ...updated } : x);
          }
          if (status) status.textContent = 'DM audio set to ' + tierName + ' for @' + u.username + '.';
          renderAdminMediaList();
        } catch (ex) {
          if (status) status.textContent = ex.message;
          rail.classList.remove('is-busy');
          for (const b of btns) b.disabled = false;
        }
      });

      const screenCell = buildScreenCell('1440p screen share', hasScreen, isAdminRow, async sw => {
        const nextEnabled = !hasScreen;
        sw.disabled = true;
        const status = $('haruAdminMediaStatus');
        if (status) status.textContent = (nextEnabled ? 'Unlocking' : 'Removing') + ' 1440p screen share for @' + u.username + '…';
        try {
          const res = await apiJson('admin/users/screen-quality', { target: u.username, enabled: nextEnabled });
          const updated = res.user;
          if (updated) {
            adminMediaUsersCache = adminMediaUsersCache.map(x => x.username === updated.username ? { ...x, ...updated } : x);
            users = users.map(x => x.username === updated.username ? { ...x, ...updated } : x);
          }
          if (status) {
            status.textContent = nextEnabled
              ? ('1440p screen sharing unlocked for @' + u.username + '.')
              : ('Screen sharing capped at 720p for @' + u.username + '.');
          }
          renderAdminMediaList();
        } catch (ex) {
          if (status) status.textContent = ex.message;
          sw.disabled = false;
        }
      });

      controls.append(voiceCell, screenCell);
      row.append(who, controls);
      listEl.append(row);
    }
  }

  async function refreshAdminMedia() {
    const status = $('haruAdminMediaStatus');
    try {
      const data = await apiJson('admin/users');
      adminMediaUsersCache = data.users || [];
      if (data.profiles) profiles = { ...profiles, ...data.profiles };
      if (data.banners) banners = { ...banners, ...data.banners };
      renderAdminMediaList();
    } catch (ex) {
      if (status) status.textContent = ex.message;
    }
  }

  async function openAdminMediaModal() {
    if (me?.role !== 'admin') return;
    $('options')?.open && $('options').close();
    adminMediaFilter = 'all';
    if ($('haruAdminMediaSearch')) $('haruAdminMediaSearch').value = '';
    if ($('haruAdminMediaStatus')) $('haruAdminMediaStatus').textContent = 'Loading accounts…';
    for (const tab of document.querySelectorAll('#haruAdminMediaTabs button[data-am-tab]')) {
      tab.setAttribute('aria-selected', String(tab.dataset.amTab === 'all'));
    }
    if (!$('haruAdminMedia').open) $('haruAdminMedia').showModal();
    await refreshAdminMedia();
    if ($('haruAdminMediaStatus')?.textContent === 'Loading accounts…') {
      $('haruAdminMediaStatus').textContent = '';
    }
  }

  if ($('openAdminMediaFromSettings')) $('openAdminMediaFromSettings').onclick = () => openAdminMediaModal();
  $('haruAdminMediaSearch')?.addEventListener('input', renderAdminMediaList);
  $('haruAdminMediaTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-am-tab]');
    if (!btn) return;
    adminMediaFilter = btn.dataset.amTab || 'all';
    for (const t of document.querySelectorAll('#haruAdminMediaTabs button[data-am-tab]')) {
      t.setAttribute('aria-selected', String(t === btn));
    }
    renderAdminMediaList();
  });

  // ===== REVAMPED ADMIN INVITE PASSES ISSUER =====
  let invitesCache = [];
  let inviteFilter = 'active';
  let inviteMode = 'passes';
  let latestIssuedInvite = null;

  function switchInviteMode(mode) {
    inviteMode = mode === 'issue' ? 'issue' : 'passes';
    for (const t of document.querySelectorAll('#haruInviteModeTabs button[data-inv-mode]')) {
      t.setAttribute('aria-selected', String(t.dataset.invMode === inviteMode));
    }
    if ($('haruInvPanePasses')) $('haruInvPanePasses').hidden = inviteMode !== 'passes';
    if ($('haruInvPaneIssue')) $('haruInvPaneIssue').hidden = inviteMode !== 'issue';
  }
  $('haruInviteModeTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-inv-mode]');
    if (btn) switchInviteMode(btn.dataset.invMode);
  });
  $('haruInviteSearch')?.addEventListener('input', () => renderInvitesList());

  function formatInviteExpiry(inv) {
    if (!inv.expiresAt) return 'No expiry';
    const rem = inv.expiresAt - Date.now();
    if (rem <= 0) return 'Expired';
    const hrs = Math.ceil(rem / 3600000);
    if (hrs < 48) return 'Expires in ' + hrs + 'h';
    return 'Expires in ' + Math.ceil(hrs / 24) + 'd';
  }

  function buildInviteShareMessage(inv) {
    const origin = location.origin || 'https://haru-chat.onrender.com';
    return 'You’re invited to join Haru. Open ' + origin + ' and register with invite code: ' + inv.code;
  }

  function syncInvitePresetSummaries() {
    const usesVal = Math.max(1, Math.min(50, Number($('haruInviteUses')?.value) || 1));
    const daysVal = Math.max(0, Math.min(365, Number($('haruInviteDays')?.value) || 0));
    if ($('haruInvUsesSummary')) {
      $('haruInvUsesSummary').textContent = usesVal === 1 ? '1 person' : (usesVal + ' people');
    }
    if ($('haruInvDaysSummary')) {
      $('haruInvDaysSummary').textContent = daysVal === 0 ? 'Never expires' : (daysVal === 1 ? '24 hours' : (daysVal + ' days'));
    }
  }

  $('haruInvUsesChips')?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-inv-uses]');
    if (!btn) return;
    const val = btn.dataset.invUses;
    for (const c of $('haruInvUsesChips').querySelectorAll('button[data-inv-uses]')) {
      c.setAttribute('aria-pressed', String(c === btn));
    }
    const inp = $('haruInviteUses');
    if (val === 'custom') {
      if (inp) { inp.hidden = false; inp.focus(); inp.select(); }
    } else if (inp) {
      inp.hidden = true;
      inp.value = val;
    }
    syncInvitePresetSummaries();
  });
  $('haruInviteUses')?.addEventListener('input', syncInvitePresetSummaries);

  $('haruInvDaysChips')?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-inv-days]');
    if (!btn) return;
    for (const c of $('haruInvDaysChips').querySelectorAll('button[data-inv-days]')) {
      c.setAttribute('aria-pressed', String(c === btn));
    }
    if ($('haruInviteDays')) $('haruInviteDays').value = btn.dataset.invDays;
    syncInvitePresetSummaries();
  });

  $('haruInviteFilters')?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-inv-filter]');
    if (!btn) return;
    inviteFilter = btn.dataset.invFilter || 'active';
    for (const t of $('haruInviteFilters').querySelectorAll('button[data-inv-filter]')) {
      t.setAttribute('aria-selected', String(t === btn));
    }
    renderInvitesList();
  });

  function renderInviteSpotlight() {
    const spot = $('haruInviteSpotlight');
    if (!spot) return;
    if (!latestIssuedInvite) { spot.hidden = true; return; }
    spot.hidden = false;
    $('haruInviteSpotCode').textContent = latestIssuedInvite.code;
    const maxU = latestIssuedInvite.maxUses || 1;
    $('haruInviteSpotMeta').textContent = (maxU === 1 ? '1 use' : (maxU + ' uses')) + ' · ' + formatInviteExpiry(latestIssuedInvite);
    $('haruInviteSpotCopy').onclick = () => copyText(latestIssuedInvite.code, $('haruInviteSpotCopy'), $('haruInviteStatus'));
    $('haruInviteSpotCopyMsg').onclick = () => copyText(buildInviteShareMessage(latestIssuedInvite), $('haruInviteSpotCopyMsg'), $('haruInviteStatus'));
  }

  function renderInvitesList() {
    const listEl = $('haruInviteList');
    const status = $('haruInviteStatus');
    if (!listEl) return;
    const now = Date.now();
    let activeCount = 0, claimedTotal = 0, seatsOpen = 0;
    const decorated = invitesCache.map(inv => {
      const expired = Boolean(inv.expiresAt && now > inv.expiresAt);
      const exhausted = inv.uses >= inv.maxUses;
      const spent = Boolean(inv.revoked || exhausted || expired);
      claimedTotal += inv.uses || 0;
      if (!spent) {
        activeCount++;
        seatsOpen += Math.max(0, (inv.maxUses || 1) - (inv.uses || 0));
      }
      return { inv, expired, exhausted, spent };
    });

    if ($('haruInvKpiActive')) $('haruInvKpiActive').textContent = String(activeCount);
    if ($('haruInvKpiClaimed')) $('haruInvKpiClaimed').textContent = String(claimedTotal);
    if ($('haruInvKpiOpen')) $('haruInvKpiOpen').textContent = String(seatsOpen);

    const needle = ($('haruInviteSearch')?.value || '').trim().toLowerCase();
    const visible = decorated.filter(d => {
      if (inviteFilter === 'active' && d.spent) return false;
      if (inviteFilter === 'spent' && !d.spent) return false;
      if (!needle) return true;
      const usedNames = (d.inv.usedBy || []).map(x => x.username || '').join(' ').toLowerCase();
      return (d.inv.code || '').toLowerCase().includes(needle)
        || (d.inv.note || '').toLowerCase().includes(needle)
        || usedNames.includes(needle);
    });
    if ($('haruInviteCount')) $('haruInviteCount').textContent = String(invitesCache.length);

    listEl.replaceChildren();
    if (!visible.length) {
      const box = document.createElement('div');
      box.className = 'haru-inv-empty';
      const st = document.createElement('strong');
      st.textContent = needle
        ? 'No matching passes'
        : inviteFilter === 'active'
          ? 'No active invite passes'
          : inviteFilter === 'spent'
            ? 'No past invite passes'
            : 'No invite passes yet';
      const p = document.createElement('p');
      p.textContent = needle
        ? 'Try a different code, label, or handle.'
        : inviteFilter === 'active'
          ? 'Switch to “+ Issue pass” to create a new sign-up code.'
          : 'Issued passes appear here with claim progress.';
      box.append(st, p);
      if (!needle && inviteFilter === 'active') {
        const cta = document.createElement('button');
        cta.type = 'button';
        cta.className = 'haru-mini-btn is-primary';
        cta.textContent = 'Issue a pass';
        cta.onclick = () => switchInviteMode('issue');
        box.append(cta);
      }
      listEl.append(box);
      return;
    }

    for (const { inv, expired, exhausted, spent } of visible) {
      const badgeText = inv.revoked ? 'Revoked' : expired ? 'Expired' : exhausted ? 'Claimed' : 'Active';
      const row = document.createElement('div');
      row.className = 'haru-inv-row' + (spent ? ' is-spent' : '');

      const top = document.createElement('div');
      top.className = 'haru-inv-row-top';
      const codeWrap = document.createElement('div');
      codeWrap.className = 'haru-inv-code-wrap';
      const code = document.createElement('code');
      code.textContent = inv.code;
      const pill = document.createElement('span');
      pill.className = 'haru-invite-status-pill' + (spent ? ' is-muted' : ' is-active');
      pill.textContent = badgeText;
      codeWrap.append(code, pill);
      top.append(codeWrap);

      if (!spent) {
        const acts = document.createElement('div');
        acts.className = 'haru-inv-row-acts';
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button'; copyBtn.className = 'haru-inv-act-btn is-copy';
        copyBtn.title = 'Copy code';
        copyBtn.textContent = 'Copy';
        copyBtn.onclick = () => copyText(inv.code, copyBtn, status);
        const msgBtn = document.createElement('button');
        msgBtn.type = 'button'; msgBtn.className = 'haru-inv-ico-btn';
        msgBtn.title = 'Copy invite message';
        msgBtn.setAttribute('aria-label', 'Copy invite message');
        msgBtn.append(makeSvg('M21 12a8.5 8.5 0 0 1-12.5 7.5L3 21l1.5-5.5A8.5 8.5 0 1 1 21 12Z'));
        msgBtn.onclick = () => copyText(buildInviteShareMessage(inv), msgBtn, status);
        const revBtn = document.createElement('button');
        revBtn.type = 'button'; revBtn.className = 'haru-inv-ico-btn is-revoke';
        revBtn.title = 'Revoke pass';
        revBtn.setAttribute('aria-label', 'Revoke pass ' + inv.code);
        revBtn.append(makeSvg('M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14'));
        revBtn.onclick = async () => {
          revBtn.disabled = true;
          try {
            await apiJson('invites/revoke', { code: inv.code });
            if (latestIssuedInvite?.code === inv.code) latestIssuedInvite = null;
            await loadInvitesModal(false);
          } catch (ex) { status.textContent = ex.message; revBtn.disabled = false; }
        };
        acts.append(copyBtn, msgBtn, revBtn);
        top.append(acts);
      }

      const pct = Math.min(100, Math.round(((inv.uses || 0) / Math.max(1, inv.maxUses || 1)) * 100));
      const bar = document.createElement('div');
      bar.className = 'haru-inv-bar';
      const fill = document.createElement('span');
      fill.style.width = pct + '%';
      bar.append(fill);

      const foot = document.createElement('div');
      foot.className = 'haru-inv-ticket-meta';
      const leftMeta = document.createElement('span');
      leftMeta.className = 'haru-inv-meta-note';
      leftMeta.textContent = [
        inv.note || 'General pass',
        `${inv.uses || 0}/${inv.maxUses || 1} used`
      ].join(' · ');
      const rightMeta = document.createElement('span');
      rightMeta.className = 'haru-inv-meta-exp';
      rightMeta.textContent = spent ? badgeText : formatInviteExpiry(inv);
      foot.append(leftMeta, rightMeta);

      row.append(top, bar, foot);

      if (inv.usedBy?.length) {
        const claimed = document.createElement('div');
        claimed.className = 'haru-inv-claimed-row';
        for (const u of inv.usedBy) {
          const ch = document.createElement('span');
          ch.className = 'haru-inv-claim-chip';
          ch.textContent = '@' + u.username;
          claimed.append(ch);
        }
        row.append(claimed);
      }
      listEl.append(row);
    }
  }

  async function loadInvitesModal(autoPickMode = true) {
    $('options')?.open && $('options').close();
    const status = $('haruInviteStatus');
    status.textContent = 'Loading…';
    if ($('haruInviteSearch') && autoPickMode) $('haruInviteSearch').value = '';
    syncInvitePresetSummaries();
    renderInviteSpotlight();
    if (!$('haruInvites').open) $('haruInvites').showModal();
    try {
      const { invites } = await apiJson('invites');
      invitesCache = invites || [];
      status.textContent = '';
      if (autoPickMode) {
        switchInviteMode(invitesCache.length ? 'passes' : 'issue');
      }
      renderInviteSpotlight();
      renderInvitesList();
    } catch (ex) { status.textContent = ex.message; }
  }

  $('haruInvitesBtn').onclick = () => loadInvitesModal(true);
  $('openInvitesFromSettings').onclick = () => loadInvitesModal(true);

  $('haruInviteCreateForm').onsubmit = async e => {
    e.preventDefault();
    const status = $('haruInviteStatus');
    const submitBtn = e.target.querySelector('button[type=submit]');
    if (submitBtn) submitBtn.disabled = true;
    try {
      const { invite } = await apiJson('invites', {
        note: $('haruInviteNote').value.trim(),
        maxUses: Number($('haruInviteUses').value) || 1,
        expiresInDays: Number($('haruInviteDays').value) || 0
      });
      latestIssuedInvite = invite;
      $('haruInviteNote').value = '';
      inviteFilter = 'active';
      for (const t of $('haruInviteFilters')?.querySelectorAll('button[data-inv-filter]') || []) {
        t.setAttribute('aria-selected', String(t.dataset.invFilter === 'active'));
      }
      try { await navigator.clipboard.writeText(invite.code); status.textContent = 'Pass created and code copied.'; }
      catch { status.textContent = 'Invite pass created.'; }
      await loadInvitesModal();
    } catch (ex) { status.textContent = ex.message; }
    finally { if (submitBtn) submitBtn.disabled = false; }
  };

  // Nicknames Dialog (dynamic for all members of the active DM, Group, or Preview)
  $('openNicknames').onclick = () => {
    $('options')?.open && $('options').close();
    const state = window.__haruGetRoomState?.();
    const members = state?.latest?.members || activeConv()?.members || [];
    const customNames = state?.latest?.customNicknames || {};
    const list = $('haruNicknamesList');
    list.replaceChildren();
    $('haruNicknamesStatus').textContent = '';
    for (const m of members) {
      const info = users.find(u => u.username === m);
      const label = m === 'preview_bot' ? (activeConv()?.title || 'Haru Preview') : (info?.displayName || m);
      const initial = typeof customNames[m] === 'string' && customNames[m].trim() !== label ? customNames[m].trim() : '';
      const wrap = document.createElement('label');
      wrap.className = 'haru-field';
      const sp = document.createElement('span');
      sp.textContent = m === 'preview_bot' ? (label + ' (Preview)') : (label + ' (@' + m + ')');
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.maxLength = 32;
      inp.dataset.member = m;
      inp.dataset.initial = initial;
      inp.dataset.defaultLabel = label;
      inp.value = initial;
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
      const raw = inp.value.trim();
      const def = inp.dataset.defaultLabel || '';
      const nextVal = raw === def ? '' : raw;
      const initVal = inp.dataset.initial || '';
      if (nextVal !== initVal) {
        patch[inp.dataset.member] = nextVal;
      }
    }
    if (!Object.keys(patch).length) {
      $('haruNicknames').close();
      return;
    }
    const status = $('haruNicknamesStatus');
    status.textContent = 'Saving…';
    try {
      await roomPost('nicknames', patch);
      $('haruNicknames').close();
      await window.__haruRefreshRoom?.();
    } catch (ex) { status.textContent = ex.message; }
  };

  // ===== UNIFIED WEB ROOM PALETTE ENGINE (!window.HJApp) =====
  // Minimalistic Gaming × Casual Matte Palettes (High-Contrast Verified in Light & Dark)
  const WEB_PALETTES = {
    indigo: {
      name: 'Haru Blue', vibe: 'Signature matte', swatch: ['#2356c4', '#eceef4', '#111114'],
      light: {
        base: '#f2f3f7', shade: '#e8ebf2', glass: '#ffffff', rim: '#ffffffeb', outline: 'rgba(17,17,20,.10)',
        action: '#111114', actionInk: '#ffffff', accent: '#255cd1', accentInk: '#ffffff', accentSoft: 'rgba(37,92,209,.10)',
        outgoingBg: '#255cd1', outgoingInk: '#f8faff', outgoingBorder: 'rgba(15,23,42,.06)',
        incomingBg: '#ffffff', incomingInk: '#14171f', incomingBorder: '#dadde6'
      },
      dark: {
        base: '#111114', shade: '#17171b', glass: '#1c1c21', rim: 'rgba(255,255,255,.08)', outline: 'rgba(255,255,255,.10)',
        action: '#f2f2f5', actionInk: '#111114', accent: '#3b82ff', accentInk: '#ffffff', accentSoft: 'rgba(59,130,255,.14)',
        outgoingBg: '#2356c4', outgoingInk: '#f5f8ff', outgoingBorder: 'rgba(255,255,255,.075)',
        incomingBg: '#1d1f27', incomingInk: '#eceff6', incomingBorder: 'rgba(255,255,255,.065)'
      }
    },
    frost: {
      name: 'Arctic Cyan', vibe: 'Cryo minimal', swatch: ['#156982', '#e4f6fa', '#0b1418'],
      light: {
        base: '#eef4f6', shade: '#e2ecef', glass: '#fcfefe', rim: '#ffffffeb', outline: 'rgba(21,105,130,.14)',
        action: '#0f2026', actionInk: '#ffffff', accent: '#156982', accentInk: '#ffffff', accentSoft: 'rgba(21,105,130,.10)',
        outgoingBg: '#156982', outgoingInk: '#f6fcfe', outgoingBorder: 'rgba(15,23,42,.06)',
        incomingBg: '#ffffff', incomingInk: '#102128', incomingBorder: 'rgba(21,105,130,.16)'
      },
      dark: {
        base: '#0d1419', shade: '#121c23', glass: '#16222b', rim: 'rgba(255,255,255,.09)', outline: 'rgba(125,211,252,.14)',
        action: '#eaf6fa', actionInk: '#0b1114', accent: '#4ea8c7', accentInk: '#07141a', accentSoft: 'rgba(78,168,199,.15)',
        outgoingBg: '#166178', outgoingInk: '#f2fbfe', outgoingBorder: 'rgba(255,255,255,.08)',
        incomingBg: '#18242d', incomingInk: '#eaf5f9', incomingBorder: 'rgba(255,255,255,.075)'
      }
    },
    matcha: {
      name: 'Tactical Olive', vibe: 'Matte forest', swatch: ['#1c6b46', '#e8f5ec', '#0d1510'],
      light: {
        base: '#f0f4f1', shade: '#e4ece6', glass: '#fcfefd', rim: '#ffffffe8', outline: 'rgba(28,107,70,.14)',
        action: '#122117', actionInk: '#ffffff', accent: '#1c6b46', accentInk: '#ffffff', accentSoft: 'rgba(28,107,70,.10)',
        outgoingBg: '#1c6b46', outgoingInk: '#f6fcf8', outgoingBorder: 'rgba(15,23,42,.06)',
        incomingBg: '#ffffff', incomingInk: '#132218', incomingBorder: 'rgba(28,107,70,.16)'
      },
      dark: {
        base: '#0e1511', shade: '#131e17', glass: '#18251d', rim: 'rgba(255,255,255,.09)', outline: 'rgba(134,239,172,.14)',
        action: '#ecf6ef', actionInk: '#0c120e', accent: '#48a878', accentInk: '#07180f', accentSoft: 'rgba(72,168,120,.15)',
        outgoingBg: '#1a6140', outgoingInk: '#f2fcf6', outgoingBorder: 'rgba(255,255,255,.08)',
        incomingBg: '#19261e', incomingInk: '#ebf5ee', incomingBorder: 'rgba(255,255,255,.075)'
      }
    },
    dusk: {
      name: 'Cyber Plum', vibe: 'Night arcade', swatch: ['#6438b8', '#f3eafd', '#140f1c'],
      light: {
        base: '#f3f1f6', shade: '#e9e4f1', glass: '#fdfcff', rim: '#ffffffe8', outline: 'rgba(100,56,184,.14)',
        action: '#1d1429', actionInk: '#ffffff', accent: '#6438b8', accentInk: '#ffffff', accentSoft: 'rgba(100,56,184,.10)',
        outgoingBg: '#6438b8', outgoingInk: '#faf7ff', outgoingBorder: 'rgba(15,23,42,.06)',
        incomingBg: '#ffffff', incomingInk: '#1f152c', incomingBorder: 'rgba(100,56,184,.16)'
      },
      dark: {
        base: '#12101a', shade: '#181524', glass: '#1e1a2c', rim: 'rgba(255,255,255,.09)', outline: 'rgba(196,181,253,.14)',
        action: '#f2eefb', actionInk: '#100d15', accent: '#9b7ce8', accentInk: '#140c24', accentSoft: 'rgba(155,124,232,.15)',
        outgoingBg: '#5a36a3', outgoingInk: '#f7f4ff', outgoingBorder: 'rgba(255,255,255,.08)',
        incomingBg: '#221d31', incomingInk: '#f1edfa', incomingBorder: 'rgba(255,255,255,.075)'
      }
    },
    ember: {
      name: 'Signal Ember', vibe: 'Amber HUD', swatch: ['#a84118', '#fdf0e8', '#17100c'],
      light: {
        base: '#f5f2ef', shade: '#ece5df', glass: '#fffdfb', rim: '#ffffffe8', outline: 'rgba(168,65,24,.14)',
        action: '#26170f', actionInk: '#ffffff', accent: '#a84118', accentInk: '#ffffff', accentSoft: 'rgba(168,65,24,.10)',
        outgoingBg: '#a84118', outgoingInk: '#fffaf7', outgoingBorder: 'rgba(15,23,42,.06)',
        incomingBg: '#ffffff', incomingInk: '#261710', incomingBorder: 'rgba(168,65,24,.16)'
      },
      dark: {
        base: '#16110e', shade: '#1f1814', glass: '#251c17', rim: 'rgba(255,255,255,.09)', outline: 'rgba(251,146,60,.14)',
        action: '#f8f1ec', actionInk: '#130e0b', accent: '#d97a45', accentInk: '#1c0d05', accentSoft: 'rgba(217,122,69,.15)',
        outgoingBg: '#993e18', outgoingInk: '#fff8f4', outgoingBorder: 'rgba(255,255,255,.08)',
        incomingBg: '#271e19', incomingInk: '#f7f0eb', incomingBorder: 'rgba(255,255,255,.075)'
      }
    },
    obsidian: {
      name: 'Stealth Carbon', vibe: 'Pure monochrome', swatch: ['#2f3542', '#eceef1', '#0d0f12'],
      light: {
        base: '#f0f1f3', shade: '#e4e6ea', glass: '#ffffff', rim: '#ffffffea', outline: 'rgba(24,27,34,.13)',
        action: '#12151a', actionInk: '#ffffff', accent: '#242934', accentInk: '#ffffff', accentSoft: 'rgba(36,41,52,.09)',
        outgoingBg: '#282d38', outgoingInk: '#f8f9fb', outgoingBorder: 'rgba(15,23,42,.08)',
        incomingBg: '#ffffff', incomingInk: '#14171d', incomingBorder: '#d4d8e0'
      },
      dark: {
        base: '#0e1014', shade: '#14171d', glass: '#1a1d24', rim: 'rgba(255,255,255,.09)', outline: 'rgba(255,255,255,.12)',
        action: '#f0f2f5', actionInk: '#0e1014', accent: '#cbd2de', accentInk: '#0e1014', accentSoft: 'rgba(203,210,222,.12)',
        outgoingBg: '#303644', outgoingInk: '#f6f8fb', outgoingBorder: 'rgba(255,255,255,.09)',
        incomingBg: '#1c2028', incomingInk: '#eef1f6', incomingBorder: 'rgba(255,255,255,.075)'
      }
    }
  };
  let userThemeMode = 'per_chat';
  let userFixedTheme = 'indigo';
  let lastRoomThemeId = 'indigo';
  let lastRoomWallpaper = null;
  let webActiveThemeId = 'indigo';
  let webActiveWallpaper = null;

  function broadcastThemePref() {
    window.__haruThemePref = {
      mode: userThemeMode,
      fixedTheme: userFixedTheme,
      set: saveThemePreference
    };
    document.dispatchEvent(new CustomEvent('haru:theme-pref', {
      detail: { mode: userThemeMode, fixedTheme: userFixedTheme }
    }));
  }

  function hydrateThemePreference(userObj) {
    let m = userObj?.themeMode;
    let ft = userObj?.fixedTheme;
    if (m !== 'fixed' && m !== 'per_chat') {
      try { m = localStorage.getItem('haru-theme-mode') || 'per_chat'; } catch { m = 'per_chat'; }
    }
    if (!WEB_PALETTES[ft]) {
      try { ft = localStorage.getItem('haru-fixed-theme') || 'indigo'; } catch { ft = 'indigo'; }
    }
    userThemeMode = m === 'fixed' ? 'fixed' : 'per_chat';
    userFixedTheme = WEB_PALETTES[ft] ? ft : 'indigo';
    try {
      localStorage.setItem('haru-theme-mode', userThemeMode);
      localStorage.setItem('haru-fixed-theme', userFixedTheme);
    } catch {}
    broadcastThemePref();
    applyWebRoomTheme(lastRoomThemeId, lastRoomWallpaper);
  }

  async function saveThemePreference(patch = {}) {
    if (patch.themeMode === 'fixed' || patch.themeMode === 'per_chat') {
      userThemeMode = patch.themeMode;
    }
    if (patch.fixedTheme && WEB_PALETTES[patch.fixedTheme]) {
      userFixedTheme = patch.fixedTheme;
    }
    try {
      localStorage.setItem('haru-theme-mode', userThemeMode);
      localStorage.setItem('haru-fixed-theme', userFixedTheme);
    } catch {}
    if (me) {
      me.themeMode = userThemeMode;
      me.fixedTheme = userFixedTheme;
    }
    broadcastThemePref();
    applyWebRoomTheme(lastRoomThemeId, lastRoomWallpaper);
    if (me) {
      try {
        const res = await apiJson('account', { themeMode: userThemeMode, fixedTheme: userFixedTheme });
        if (res.user) me = res.user;
      } catch {}
    }
    updateWebSettingsValues();
  }

  function applyWebRoomTheme(themeId, wallpaperRev) {
    lastRoomThemeId = WEB_PALETTES[themeId] ? themeId : 'indigo';
    lastRoomWallpaper = wallpaperRev || null;
    if (window.HJApp) return;
    const isFixed = userThemeMode === 'fixed';
    const id = isFixed
      ? (WEB_PALETTES[userFixedTheme] ? userFixedTheme : 'indigo')
      : lastRoomThemeId;
    const effWallpaper = isFixed ? null : lastRoomWallpaper;
    webActiveThemeId = id;
    webActiveWallpaper = effWallpaper;
    const isDark = window.__haruAppearance ? window.__haruAppearance.isDark() : Boolean(window.matchMedia?.('(prefers-color-scheme:dark)')?.matches);
    const root = document.documentElement;
    const pal = WEB_PALETTES[id] || WEB_PALETTES.indigo;
    const t = isDark ? pal.dark : pal.light;
    const vars = {
      '--hj-theme-base': t.base,
      '--hj-theme-shade': t.shade,
      '--hj-theme-glass': t.glass,
      '--hj-theme-rim': t.rim,
      '--hj-theme-outline': t.outline,
      '--hj-theme-action': t.action,
      '--hj-theme-action-ink': t.actionInk,
      '--hj-theme-accent': t.accent,
      '--hj-theme-accent-ink': t.accentInk,
      '--hj-theme-accent-soft': t.accentSoft,
      '--hj-theme-outgoing-bg': t.outgoingBg,
      '--hj-theme-outgoing-ink': t.outgoingInk,
      '--hj-theme-outgoing-border': t.outgoingBorder,
      '--hj-theme-incoming-bg': t.incomingBg,
      '--hj-theme-incoming-ink': t.incomingInk,
      '--hj-theme-incoming-border': t.incomingBorder,
      '--haru-accent': t.accent,
      '--haru-accent-text': t.accent,
      '--haru-on-accent': t.accentInk,
      '--haru-accent-soft': t.accentSoft,
      '--haru-preview': t.accent,
      '--chat-out-bg': t.outgoingBg,
      '--chat-out-ink': t.outgoingInk,
      '--chat-out-border': t.outgoingBorder,
      '--chat-in-bg': t.incomingBg,
      '--chat-in-ink': t.incomingInk,
      '--chat-in-border': t.incomingBorder
    };
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    root.classList.toggle('hj-themed-chat', id !== 'indigo' || Boolean(effWallpaper));
    const main = $('haruChatMain');
    if (main) {
      if (/^[a-f0-9]{32}$/.test(effWallpaper || '') && activeConvId) {
        const wUrl = '/api/haru/c/' + encodeURIComponent(activeConvId) + '/wallpaper?v=' + effWallpaper;
        root.style.setProperty('--hj-wallpaper', 'url("' + wUrl + '")');
        main.classList.add('hj-custom-wallpaper');
      } else {
        root.style.removeProperty('--hj-wallpaper');
        main.classList.remove('hj-custom-wallpaper');
      }
    }
    updateWebSettingsValues();
  }

  if (!window.HJApp) {
    document.addEventListener('hj:chat-wallpaper', e => {
      const d = e.detail || {};
      applyWebRoomTheme(d.theme || 'indigo', d.wallpaper || null);
    });
    document.addEventListener('haru:appearance-changed', () => {
      applyWebRoomTheme(lastRoomThemeId, lastRoomWallpaper);
    });
  }

  function openWebThemeModal() {
    let dlg = $('haruWebThemeDlg');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'haruWebThemeDlg';
      dlg.className = 'haru-dialog haru-theme-dlg';
      dlg.innerHTML = `
        <div class="haru-dlg-head">
          <div class="haru-dlg-title">
            <span class="haru-dlg-badge" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 4.5h6.5a1.5 1.5 0 0 1 1.5 1.5v12.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 5 4.5ZM13 7.5l4.8-1.4a1.4 1.4 0 0 1 1.7 1l2 7a1.4 1.4 0 0 1-1 1.7L13 18M8.25 16.5h.01"/></svg></span>
            <div><h2>Theme studio</h2><p id="haruWebThemeSub" class="haru-dlg-sub">Per-chat palette &amp; wallpaper</p></div>
          </div>
          <button type="button" class="haru-icon-btn" aria-label="Close"><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
        </div>
        <div class="haru-dlg-body">
          <div class="haru-theme-dark-banner">
            <div>
              <strong>Dark mode</strong>
              <small id="haruWebDarkBannerSub">Adapts room palettes &amp; wallpapers for crisp dark contrast</small>
            </div>
            <button type="button" id="haruWebDarkBannerBtn" class="haru-mini-btn">Enable</button>
          </div>
          <div class="haru-theme-scope-bar">
            <div class="haru-theme-scope-seg" role="tablist" aria-label="Theme scope">
              <button type="button" id="haruScopePerChat" role="tab" aria-selected="true">Per-chat theme</button>
              <button type="button" id="haruScopeFixed" role="tab" aria-selected="false">Fixed UI theme</button>
            </div>
            <p id="haruScopeExplain" class="haru-theme-scope-hint">Each conversation keeps its own shared palette and wallpaper.</p>
          </div>
          <div id="haruWebThemePreview" class="haru-theme-stage" aria-label="Live theme preview">
            <div class="haru-ts-head">
              <span class="haru-ts-av">H</span>
              <span class="haru-ts-title">Haru Chat</span>
              <span id="haruWebThemeBadge" class="haru-ts-pill">Matte Graphite</span>
            </div>
            <div class="haru-ts-msgs">
              <span class="haru-ts-bubble is-in">Contrast stays sharp across every panel</span>
              <div class="haru-ts-out-wrap">
                <span class="haru-ts-bubble is-out">Switching themes feels instant</span>
                <span class="haru-ts-rx" aria-hidden="true">❤️ 2</span>
              </div>
            </div>
            <div class="haru-ts-bar" aria-hidden="true">
              <span class="haru-ts-plus">+</span>
              <span class="haru-ts-input">Write a message…</span>
              <span class="haru-ts-send"><svg viewBox="0 0 24 24"><path d="M5 12h14m-5-5 5 5-5 5"/></svg></span>
            </div>
          </div>
          <div class="haru-subhead-row">
            <h3 id="haruWebPaletteTitle" class="haru-subhead">Room palettes</h3>
            <span id="haruWebModePill" class="haru-count-chip">Shared</span>
          </div>
          <div id="haruWebPaletteGrid" class="haru-palette-art-grid"></div>
          <div id="haruWebWallSection" class="haru-wall-section">
            <h3 class="haru-subhead">Shared room wallpaper</h3>
            <div class="haru-dlg-actions">
              <button type="button" id="haruWebWallRemove" class="haru-btn-cancel" hidden>Remove photo</button>
              <button type="button" id="haruWebWallPick" class="haru-btn-primary">Choose wallpaper</button>
              <input type="file" id="haruWebWallFile" accept="image/jpeg,image/png,image/webp" hidden>
            </div>
          </div>
          <p id="haruWebFixedWallNote" class="haru-hint" hidden>Fixed UI theme locks one clean palette across all rooms and hides per-room wallpapers.</p>
          <p id="haruWebThemeStatus" class="haru-hint" role="status"></p>
        </div>`;
      dlg.querySelector('.haru-icon-btn').onclick = () => dlg.close();
      dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
      document.body.append(dlg);
    }

    const grid = $('haruWebPaletteGrid');
    const st = $('haruWebThemeStatus');
    const prev = $('haruWebThemePreview');
    const badge = $('haruWebThemeBadge');
    const remBtn = $('haruWebWallRemove');
    const pickBtn = $('haruWebWallPick');
    const fileInp = $('haruWebWallFile');
    const scopePer = $('haruScopePerChat');
    const scopeFix = $('haruScopeFixed');
    const scopeExplain = $('haruScopeExplain');
    const palTitle = $('haruWebPaletteTitle');
    const modePill = $('haruWebModePill');
    const wallSec = $('haruWebWallSection');
    const fixedNote = $('haruWebFixedWallNote');
    const subEl = $('haruWebThemeSub');
    const darkBannerBtn = $('haruWebDarkBannerBtn');
    const darkBannerSub = $('haruWebDarkBannerSub');
    st.textContent = '';

    const paintState = () => {
      const isFixed = userThemeMode === 'fixed';
      const isDark = window.__haruAppearance ? window.__haruAppearance.isDark() : Boolean(window.matchMedia?.('(prefers-color-scheme:dark)')?.matches);
      const activeId = isFixed ? userFixedTheme : lastRoomThemeId;
      const pal = WEB_PALETTES[activeId] || WEB_PALETTES.indigo;
      const tokens = isDark ? pal.dark : pal.light;

      if (darkBannerBtn && darkBannerSub) {
        darkBannerBtn.textContent = isDark ? 'On · Switch to light' : 'Enable dark';
        darkBannerBtn.classList.toggle('is-primary', isDark);
        darkBannerSub.textContent = isDark
          ? 'Active: room palettes & wallpapers use dark-adapted contrast.'
          : 'Switch to dark mode while keeping your room themes.';
        darkBannerBtn.onclick = () => {
          window.__haruAppearance?.toggleDark?.();
          paintState();
        };
      }

      scopePer.setAttribute('aria-selected', String(!isFixed));
      scopeFix.setAttribute('aria-selected', String(isFixed));
      scopeExplain.textContent = isFixed
        ? 'Locks your chosen palette globally across every conversation and panel.'
        : 'Each conversation keeps its own shared palette and wallpaper.';
      subEl.textContent = isFixed ? 'Fixed global UI palette' : 'Shared room palette & wallpaper';
      palTitle.textContent = isFixed ? 'Global UI palettes' : 'Shared room palettes';
      modePill.textContent = isFixed ? 'All chats' : 'This room';
      wallSec.hidden = isFixed || !activeConvId;
      fixedNote.hidden = !isFixed;

      badge.textContent = (!isFixed && webActiveWallpaper)
        ? (pal.name + ' · Photo')
        : (isFixed ? (pal.name + ' · Fixed') : pal.name);
      remBtn.hidden = !lastRoomWallpaper;
      prev.classList.toggle('has-wall', Boolean(!isFixed && webActiveWallpaper && activeConvId));
      prev.style.setProperty('--ts-base', tokens.base);
      prev.style.setProperty('--ts-glass', tokens.glass);
      prev.style.setProperty('--ts-in-bg', tokens.incomingBg);
      prev.style.setProperty('--ts-in-ink', tokens.incomingInk);
      prev.style.setProperty('--ts-in-bd', tokens.incomingBorder);
      prev.style.setProperty('--ts-out-bg', tokens.outgoingBg);
      prev.style.setProperty('--ts-out-ink', tokens.outgoingInk);
      prev.style.setProperty('--ts-out-bd', tokens.outgoingBorder);
      prev.style.setProperty('--ts-accent', tokens.accent);
      prev.style.setProperty('--ts-accent-ink', tokens.accentInk);
      prev.style.setProperty('--ts-accent-soft', tokens.accentSoft);
      prev.style.setProperty('--ts-outline', tokens.outline);

      grid.replaceChildren();
      for (const [id, item] of Object.entries(WEB_PALETTES)) {
        const pt = isDark ? item.dark : item.light;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'haru-palette-art';
        card.setAttribute('aria-pressed', String(id === activeId));
        card.style.setProperty('--pa-base', pt.base);
        card.style.setProperty('--pa-shade', pt.shade);
        card.style.setProperty('--pa-in', pt.incomingBg);
        card.style.setProperty('--pa-in-bd', pt.incomingBorder);
        card.style.setProperty('--pa-out', pt.outgoingBg);
        card.style.setProperty('--pa-out-bd', pt.outgoingBorder);
        card.style.setProperty('--pa-accent', pt.accent);
        card.style.setProperty('--pa-accent-ink', pt.accentInk);
        card.style.setProperty('--pa-outline', pt.outline);

        const canvas = document.createElement('span');
        canvas.className = 'haru-pa-canvas';
        canvas.setAttribute('aria-hidden', 'true');
        canvas.innerHTML = '<span class="haru-pa-bar"><i></i><i></i></span><span class="haru-pa-row"><em class="is-in"></em><em class="is-out"></em></span>';

        const meta = document.createElement('span');
        meta.className = 'haru-pa-meta';
        const copy = document.createElement('span');
        copy.className = 'haru-pa-copy';
        const lbl = document.createElement('strong');
        lbl.textContent = item.name;
        const vb = document.createElement('small');
        vb.textContent = item.vibe || '';
        copy.append(lbl, vb);
        const chk = document.createElement('span');
        chk.className = 'haru-palette-check';
        chk.append(makeSvg('m5 12 4.5 4.5L19 7'));
        meta.append(copy, chk);

        card.append(canvas, meta);
        card.onclick = async () => {
          if (userThemeMode === 'fixed') {
            st.textContent = 'Locked global theme to ' + item.name + '.';
            await saveThemePreference({ themeMode: 'fixed', fixedTheme: id });
            paintState();
            return;
          }
          if (!activeConvId) {
            st.textContent = 'Select a conversation or switch to Fixed UI theme.';
            return;
          }
          st.textContent = 'Applying ' + item.name + '…';
          try {
            const res = await roomPost('theme', { theme: id });
            applyWebRoomTheme(res.theme || id, lastRoomWallpaper);
            st.textContent = 'Shared room palette set to ' + item.name + '.';
            paintState();
            await window.__haruRefreshRoom?.();
          } catch (ex) { st.textContent = ex.message; }
        };
        grid.append(card);
      }
    };

    scopePer.onclick = async () => {
      if (userThemeMode === 'per_chat') return;
      await saveThemePreference({ themeMode: 'per_chat' });
      st.textContent = 'Switched to per-chat themes.';
      paintState();
    };
    scopeFix.onclick = async () => {
      if (userThemeMode === 'fixed') return;
      const seed = WEB_PALETTES[userFixedTheme] ? userFixedTheme : lastRoomThemeId;
      await saveThemePreference({ themeMode: 'fixed', fixedTheme: seed });
      st.textContent = 'Fixed UI theme enabled across all chats.';
      paintState();
    };

    pickBtn.onclick = () => fileInp.click();
    fileInp.onchange = async () => {
      const file = fileInp.files[0]; fileInp.value = '';
      if (!file || !activeConvId) return;
      pickBtn.disabled = remBtn.disabled = true;
      st.textContent = 'Uploading wallpaper…';
      try {
        const src = URL.createObjectURL(file);
        let jpeg;
        try {
          const im = new Image(); im.src = src; await im.decode();
          const scale = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(im.naturalWidth * scale));
          c.height = Math.max(1, Math.round(im.naturalHeight * scale));
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          jpeg = c.toDataURL('image/jpeg', 0.82).split(',')[1];
        } finally { URL.revokeObjectURL(src); }
        const res = await roomPost('wallpaper', { jpeg });
        applyWebRoomTheme(lastRoomThemeId, res.revision || null);
        st.textContent = 'Shared wallpaper updated.';
        paintState();
        await window.__haruRefreshRoom?.();
      } catch (ex) { st.textContent = ex.message; }
      finally { pickBtn.disabled = remBtn.disabled = false; }
    };
    remBtn.onclick = async () => {
      if (!activeConvId) return;
      pickBtn.disabled = remBtn.disabled = true;
      st.textContent = 'Removing wallpaper…';
      try {
        await roomPost('wallpaper', { remove: true });
        applyWebRoomTheme(lastRoomThemeId, null);
        st.textContent = 'Wallpaper removed.';
        paintState();
        await window.__haruRefreshRoom?.();
      } catch (ex) { st.textContent = ex.message; }
      finally { pickBtn.disabled = remBtn.disabled = false; }
    };

    paintState();
    dlg.showModal();
  }

  // ===== WEB H&J-CLONED FULL-SCREEN LIQUID-GLASS SETTINGS (#options when !window.HJApp) =====
  let webSettingsReady = false;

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
    const ch = (me.displayName || me.username || 'H').charAt(0).toUpperCase();
    webOptRefs.avInit.textContent = ch;
    if (webOptRefs.railInit) webOptRefs.railInit.textContent = ch;
    const url = avatarUrl(me.username);
    if (url) {
      webOptRefs.avImg.src = url;
      webOptRefs.avImg.onload = () => { webOptRefs.avImg.hidden = false; };
      webOptRefs.avImg.onerror = () => { webOptRefs.avImg.hidden = true; };
      if (webOptRefs.railImg) {
        webOptRefs.railImg.src = url;
        webOptRefs.railImg.onload = () => { webOptRefs.railImg.hidden = false; };
        webOptRefs.railImg.onerror = () => { webOptRefs.railImg.hidden = true; };
      }
      webOptRefs.remPhotoBtn.hidden = false;
      webOptRefs.pickPhotoBtn.lastElementChild.textContent = 'Change';
    } else {
      webOptRefs.avImg.hidden = true;
      webOptRefs.avImg.removeAttribute('src');
      if (webOptRefs.railImg) {
        webOptRefs.railImg.hidden = true;
        webOptRefs.railImg.removeAttribute('src');
      }
      webOptRefs.remPhotoBtn.hidden = true;
      webOptRefs.pickPhotoBtn.lastElementChild.textContent = 'Photo / GIF';
    }
  }

  function updateWebSettingsValues() {
    if (!webOptRefs || !me) return;
    const displayName = me.displayName || me.username;
    webOptRefs.name.textContent = displayName;
    webOptRefs.sub.textContent = '@' + me.username;
    if (webOptRefs.profTagline) {
      const tl = (me.tagline || '').trim();
      webOptRefs.profTagline.textContent = tl;
      webOptRefs.profTagline.hidden = !tl;
    }
    if (webOptRefs.profBio) {
      const bio = (me.bio || '').trim();
      webOptRefs.profBio.textContent = bio || 'No bio yet. Open Profile Studio to add a bio, tagline, or cover banner.';
      webOptRefs.profBio.classList.toggle('is-placeholder', !bio);
    }
    if (webOptRefs.profCover && webOptRefs.profCoverImg) {
      applyProfileCover(webOptRefs.profCover, webOptRefs.profCoverImg, me.cardTheme || 'indigo', me.username);
    }
    if (webOptRefs.railName) webOptRefs.railName.textContent = displayName;
    if (webOptRefs.railHandle) webOptRefs.railHandle.textContent = '@' + me.username;
    if (webOptRefs.infoNameVal) webOptRefs.infoNameVal.textContent = displayName;
    if (webOptRefs.infoHandleVal) webOptRefs.infoHandleVal.textContent = '@' + me.username;
    if (webOptRefs.infoBioVal) webOptRefs.infoBioVal.textContent = (me.bio || '').trim() || 'Add bio, cover & tagline';
    webOptRefs.uidCode.textContent = formatUid(me.uid);
    syncWebSettingsAvatar();

    const pending = (friendsState.incoming || []).length + (bondsState.incoming || []).length;
    const fCount = (friendsState.friends || []).length;
    webOptRefs.friendsVal.textContent = pending ? (pending + ' pending') : (fCount + (fCount === 1 ? ' friend' : ' friends'));
    webOptRefs.quickEmojiVal.textContent = window.__hjQuickEmoji?.get?.() || '❤️';
    if (webOptRefs.rxLoadoutVal) {
      const list = window.__hjReactionBar?.get?.() || ['❤️', '🥹', '😂', '😮', '😢', '👍'];
      webOptRefs.rxLoadoutVal.textContent = list.slice(0, 4).join(' ');
    }
    const state = window.__haruGetRoomState?.()?.latest;
    const pinCount = state?.pinnedIds?.length || 0;
    webOptRefs.pinsVal.textContent = pinCount ? (pinCount + ' saved') : 'None';

    const conv = activeConv();
    const hasRoom = Boolean(activeConvId && conv);
    if (webOptRefs.roomNav) webOptRefs.roomNav.hidden = !hasRoom;
    if (webOptRefs.spotCard) {
      webOptRefs.spotCard.hidden = !hasRoom;
      if (hasRoom) {
        const isGroup = conv.type === 'group';
        const isPreview = Boolean(conv.isPreview || conv.type === 'preview');
        const targetTitle = conv.title || (isGroup ? 'Group Chat' : 'Direct Message');
        webOptRefs.spotName.textContent = targetTitle;
        webOptRefs.spotMeta.textContent = isGroup
          ? ((conv.members || []).length + ' members · Group room')
          : isPreview
            ? 'Admin UI preview sandbox'
            : (conv.peer ? '@' + conv.peer + (conv.online ? ' · Online' : '') : 'Direct conversation');
        webOptRefs.spotInit.textContent = targetTitle.charAt(0).toUpperCase();
        webOptRefs.spotAv.classList.toggle('is-group', isGroup);
        const peerSrc = isGroup
          ? groupAvatarUrl(conv)
          : ((!isPreview && conv.peer) ? avatarUrl(conv.peer) : '');
        if (peerSrc) {
          webOptRefs.spotImg.src = peerSrc;
          webOptRefs.spotImg.onload = () => { webOptRefs.spotImg.hidden = false; };
          webOptRefs.spotImg.onerror = () => { webOptRefs.spotImg.hidden = true; };
        } else {
          webOptRefs.spotImg.hidden = true;
          webOptRefs.spotImg.removeAttribute('src');
        }
        webOptRefs.spotBtnLabel.textContent = isGroup ? 'Group info' : 'View profile';
        webOptRefs.spotCard.dataset.kind = isGroup ? 'group' : (isPreview ? 'preview' : 'dm');
      }
    }

    if (webOptRefs.muteRow) {
      const isPreview = Boolean(conv?.isPreview || conv?.type === 'preview');
      webOptRefs.muteRow.hidden = !hasRoom || isPreview;
      if (hasRoom && !isPreview) {
        const canMute = conv.canMute !== false;
        const isMuted = canMute && Boolean(conv.muted);
        webOptRefs.muteRow.disabled = !canMute;
        webOptRefs.muteRow.classList.toggle('is-muted-active', isMuted);
        webOptRefs.muteTitle.textContent = !canMute
          ? 'Notifications always on'
          : isMuted ? 'Unmute conversation' : 'Mute conversation';
        webOptRefs.muteSub.textContent = !canMute
          ? 'Admin accounts are immune to muting'
          : conv.type === 'group'
            ? (isMuted ? 'Muted · @mentions and admin messages still notify' : 'Silence routine alerts (@mentions & admins bypass)')
            : (isMuted ? 'Muted · tap to restore message alerts' : 'Silence alerts for this chat');
        webOptRefs.muteVal.textContent = !canMute ? 'Admin' : isMuted ? 'Muted' : 'Active';
        webOptRefs.muteIco.replaceChildren(makeSvg(isMuted
          ? 'M13.73 21a2 2 0 0 1-3.46 0M18.63 13A17.9 17.9 0 0 1 18 8M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14M18 8a6 6 0 0 0-9.33-5M2 2l20 20'
          : 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4'));
      }
    }

    const customNicks = state?.customNicknames || {};
    const firstNick = Object.values(customNicks).find(v => typeof v === 'string' && v.trim());
    if (webOptRefs.nickVal) webOptRefs.nickVal.textContent = firstNick || 'Default';
    if (webOptRefs.themeVal) {
      const pal = WEB_PALETTES[webActiveThemeId] || WEB_PALETTES.indigo;
      webOptRefs.themeVal.textContent = userThemeMode === 'fixed'
        ? 'Fixed'
        : (webActiveWallpaper ? 'Photo' : pal.name.split(' ').pop());
    }
    syncAppearanceButtons();
    if (webOptRefs.scopePerBtn && webOptRefs.scopeFixBtn) {
      webOptRefs.scopePerBtn.setAttribute('aria-pressed', String(userThemeMode !== 'fixed'));
      webOptRefs.scopeFixBtn.setAttribute('aria-pressed', String(userThemeMode === 'fixed'));
    }
    if (webOptRefs.scopeSub) {
      const fPal = WEB_PALETTES[userFixedTheme] || WEB_PALETTES.indigo;
      webOptRefs.scopeSub.textContent = userThemeMode === 'fixed'
        ? ('Locked to ' + fPal.name + ' across all rooms')
        : 'Each room uses its own shared palette & wallpaper';
    }
    if (webOptRefs.renderInlinePalettes) webOptRefs.renderInlinePalettes();

    const isAdmin = me.role === 'admin';
    if (webOptRefs.adminNav) webOptRefs.adminNav.hidden = !isAdmin;
    if (isAdmin && webOptRefs.previewVal) {
      webOptRefs.previewVal.textContent = existingPreview() ? 'Active (1/1)' : 'Create';
    }
    if (webOptRefs.ensureValidTab) webOptRefs.ensureValidTab();
  }

  function openWebQuickEmojiPicker() {
    if (window.__haruOpenQuickEmojiStudio) {
      window.__haruOpenQuickEmojiStudio(updateWebSettingsValues);
      return;
    }
  }

  async function openWebSharedPhotos() {
    let dlg = $('haruWebPhotosDlg');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'haruWebPhotosDlg';
      dlg.className = 'haru-dialog haru-gallery-dlg';
      dlg.innerHTML = `
        <div class="haru-dlg-head">
          <div class="haru-dlg-title">
            <span class="haru-dlg-badge is-accent" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="m4.5 16 4.2-4.2 3.2 3.2 2.4-2.4 5.2 4.4"/><circle cx="15.5" cy="9" r="1.2" fill="currentColor" stroke="none"/></svg></span>
            <div>
              <h2 id="haruWebPhotosTitle" tabindex="-1">Shared photos</h2>
              <p id="haruWebPhotosSub" class="haru-dlg-sub">Media shared in this conversation</p>
            </div>
          </div>
          <div class="haru-gal-head-end">
            <span id="haruWebPhotosBadge" class="haru-count-chip" hidden>0</span>
            <button type="button" class="haru-icon-btn is-tonal" aria-label="Close"><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
          </div>
        </div>
        <div class="haru-dlg-body haru-gal-body">
          <p id="haruWebPhotosStatus" class="haru-hint haru-gal-status" role="status"></p>
          <div id="haruWebPhotosSections" class="haru-gal-sections"></div>
          <div id="haruWebPhotosEmpty" class="haru-gal-empty" hidden>
            <span class="haru-gal-empty-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="m4.5 16 4.2-4.2 3.2 3.2 2.4-2.4 5.2 4.4"/><circle cx="15.5" cy="9" r="1.2" fill="currentColor" stroke="none"/></svg></span>
            <strong>No photos yet</strong>
            <p>Photos and GIFs shared in this conversation will appear here.</p>
          </div>
          <button type="button" id="haruWebPhotosMore" class="haru-btn-secondary haru-gal-more" hidden>Load older photos</button>
        </div>`;
      dlg.querySelector('.haru-icon-btn').onclick = () => dlg.close();
      dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
      document.body.append(dlg);
    }
    const sectionsEl = $('haruWebPhotosSections');
    const st = $('haruWebPhotosStatus');
    const badge = $('haruWebPhotosBadge');
    const emptyBox = $('haruWebPhotosEmpty');
    const moreBtn = $('haruWebPhotosMore');
    const subEl = $('haruWebPhotosSub');
    const conv = activeConv();
    if (subEl) subEl.textContent = conv?.title ? ('Media in ' + conv.title) : 'Media shared in this conversation';

    sectionsEl.replaceChildren();
    emptyBox.hidden = true;
    moreBtn.hidden = true;
    if (badge) badge.hidden = true;
    st.textContent = 'Loading shared photos…';
    dlg.showModal();
    $('haruWebPhotosTitle')?.focus({ preventScroll: true });

    const gallery = [];
    const sectionGrids = new Map();
    let nextBefore = null;
    let loadingPage = false;

    const bucketLabel = ts => {
      if (!ts) return 'Shared media';
      const d = new Date(ts), now = new Date();
      if (d.toDateString() === now.toDateString()) return 'Today';
      const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      if (d.toDateString() === yest.toDateString()) return 'Yesterday';
      return d.toLocaleDateString([], { month: 'long', year: 'numeric' });
    };
    const formatPhotoTime = ts => {
      if (!ts) return '';
      return new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    };
    const senderDisplay = uname => {
      if (!uname) return 'Photo';
      const u = users.find(x => x.username === uname);
      return u?.displayName || uname;
    };
    const ensureBucket = label => {
      if (sectionGrids.has(label)) return sectionGrids.get(label);
      const sec = document.createElement('section');
      sec.className = 'haru-gal-section';
      const head = document.createElement('div');
      head.className = 'haru-gal-sec-head';
      const h3 = document.createElement('h3');
      h3.textContent = label;
      const cnt = document.createElement('span');
      cnt.className = 'haru-gal-sec-cnt';
      cnt.textContent = '0';
      head.append(h3, cnt);
      const grid = document.createElement('div');
      grid.className = 'haru-gal-grid';
      sec.append(head, grid);
      sectionsEl.append(sec);
      const ref = { grid, cnt, count: 0 };
      sectionGrids.set(label, ref);
      return ref;
    };

    const loadPage = async () => {
      if (loadingPage || !activeConvId) return;
      loadingPage = true;
      moreBtn.disabled = true;
      moreBtn.textContent = 'Loading…';
      try {
        const q = nextBefore ? ('?before=' + encodeURIComponent(nextBefore)) : '';
        const res = await fetch('/api/haru/c/' + encodeURIComponent(activeConvId) + '/photos' + q, { cache: 'no-store' });
        const data = await res.json();
        const groups = data.groups || [];
        nextBefore = data.before || null;
        for (const g of groups) {
          const bLabel = bucketLabel(g.at);
          const bucket = ensureBucket(bLabel);
          const sName = senderDisplay(g.from);
          const sAv = avatarUrl(g.from);
          const tStr = formatPhotoTime(g.at);
          for (let i = 0; i < (g.count || 1); i++) {
            const url = '/api/haru/c/' + encodeURIComponent(activeConvId) + '/file/' + g.id + (i ? '/' + i : '');
            const idx = gallery.length;
            gallery.push({
              url,
              name: 'haru-photo-' + (idx + 1),
              sender: sName,
              senderAvatar: sAv,
              time: tStr,
              meta: sName + (tStr ? ' · ' + tStr : ''),
              at: g.at || 0
            });
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = 'haru-gal-tile is-loading';
            tile.setAttribute('aria-label', 'Open photo from ' + sName + (tStr ? ' · ' + tStr : ''));
            const im = document.createElement('img');
            im.alt = '';
            im.loading = 'lazy';
            im.decoding = 'async';
            im.onload = () => { tile.classList.remove('is-loading'); im.classList.add('is-loaded'); };
            im.onerror = () => { tile.classList.remove('is-loading'); tile.classList.add('is-error'); };
            im.src = url;
            if (im.complete && im.naturalWidth) { tile.classList.remove('is-loading'); im.classList.add('is-loaded'); }
            const cap = document.createElement('span');
            cap.className = 'haru-gal-cap';
            cap.textContent = sName;
            tile.onclick = () => {
              (window.__hjShowWebGallery || window.__hjShowWebDraftPhotos)?.(gallery.slice(), idx);
            };
            tile.append(im, cap);
            bucket.grid.append(tile);
            bucket.count++;
            bucket.cnt.textContent = String(bucket.count);
          }
        }
        const total = gallery.length;
        if (badge) { badge.textContent = String(total); badge.hidden = total === 0; }
        emptyBox.hidden = total > 0;
        st.textContent = total ? '' : '';
        moreBtn.hidden = !nextBefore;
      } catch {
        st.textContent = 'Could not load shared photos.';
      } finally {
        loadingPage = false;
        moreBtn.disabled = false;
        moreBtn.textContent = 'Load older photos';
      }
    };
    moreBtn.onclick = () => void loadPage();
    await loadPage();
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
    const personBox = partnerBar.querySelector(':scope > div:not(.haru-hud-tools):not(.hj-chat-tools):not(.hj-bubble-actions)');
    if (personBox && !personBox.dataset.profileBound) {
      personBox.dataset.profileBound = '1';
      personBox.classList.add('haru-partner-trigger');
      personBox.setAttribute('role', 'button');
      personBox.setAttribute('tabindex', '0');
      personBox.title = 'View profile';
      const triggerProfile = () => {
        const conv = activeConv();
        if (!conv) return;
        if (conv.type === 'group') openGroupInfoModal();
        else if (conv.type === 'preview') openUserProfile('preview_bot');
        else if (conv.peer) openUserProfile(conv.peer);
      };
      personBox.onclick = triggerProfile;
      personBox.onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); triggerProfile(); }
      };
    }
  }

  function styleWebBentoTile(btn, label, subtitle, iconD, tone = '') {
    if (!btn) return null;
    btn.className = 'haru-bento-tile' + (tone ? ' ' + tone : '');
    const top = document.createElement('span');
    top.className = 'haru-bento-top';
    const ico = document.createElement('span');
    ico.className = 'haru-bento-ico';
    ico.append(makeSvg(iconD));
    const badge = document.createElement('span');
    badge.className = 'haru-bento-badge';
    top.append(ico, badge);
    const copy = document.createElement('span');
    copy.className = 'haru-bento-copy';
    const main = document.createElement('strong');
    main.textContent = label;
    const sub = document.createElement('small');
    sub.textContent = subtitle;
    copy.append(main, sub);
    btn.replaceChildren(top, copy);
    return badge;
  }

  function initWebSettingsUI() {
    if (window.HJApp || webSettingsReady) return;
    webSettingsReady = true;
    window.__haruWebSettings = true;
    initWebCommandBar();

    const opt = $('options');
    if (!opt) return;
    opt.classList.add('haru-bento-settings');
    const h2 = opt.querySelector('h2');
    const closeForm = opt.querySelector('form[method=dialog]');
    const closeBtn = closeForm?.querySelector('button');
    const devP = $('device');
    if (devP) devP.hidden = true;

    // Left Rail (Desktop 2-pane) / Compact Top Deck (Mobile)
    const topDeck = document.createElement('div');
    topDeck.className = 'haru-deck-top';
    const head = document.createElement('div');
    head.className = 'haru-opt-head';
    if (h2) { h2.textContent = 'Settings'; head.append(h2); }
    if (closeBtn) {
      closeBtn.className = 'haru-icon-btn haru-deck-close';
      closeBtn.setAttribute('aria-label', 'Close settings');
      closeBtn.replaceChildren(makeSvg('m7 7 10 10M17 7 7 17'));
    }
    if (closeForm) head.append(closeForm);

    // Desktop Left-Rail Identity Strip
    const railMe = document.createElement('button');
    railMe.type = 'button';
    railMe.className = 'haru-rail-me';
    const railAv = document.createElement('span');
    railAv.className = 'haru-rail-av';
    const railInit = document.createElement('span'); railInit.textContent = 'H';
    const railImg = document.createElement('img'); railImg.alt = ''; railImg.hidden = true;
    railAv.append(railInit, railImg);
    const railCopy = document.createElement('span');
    railCopy.className = 'haru-rail-copy';
    const railName = document.createElement('strong'); railName.textContent = 'Profile';
    const railHandle = document.createElement('small'); railHandle.textContent = '@haru';
    railCopy.append(railName, railHandle);
    railMe.append(railAv, railCopy);

    const seg = document.createElement('nav');
    seg.className = 'haru-deck-seg';
    seg.setAttribute('role', 'tablist');
    seg.setAttribute('aria-label', 'Settings workspace');
    const segIndicator = document.createElement('span');
    segIndicator.className = 'haru-seg-indicator';
    segIndicator.setAttribute('aria-hidden', 'true');
    const mkTab = (id, label, iconD) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'haru-deck-tab'; b.dataset.setTab = id;
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', 'false');
      b.append(makeSvg(iconD), Object.assign(document.createElement('span'), { textContent: label }));
      return b;
    };
    const roomNav = mkTab('room', 'This Chat', 'M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v7.5A2.5 2.5 0 0 1 17 16.5H9.2L5 19.6a.5.5 0 0 1-.8-.4V6.5ZM8.5 9.2h7M8.5 12.6h4.5');
    const acctNav = mkTab('account', 'Profile', 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5.2 19.5c.8-3.1 3.4-4.8 6.8-4.8s6 1.7 6.8 4.8');
    const appearNav = mkTab('appearance', 'Appearance', 'M12 3.8 20 8.2l-8 4.4-8-4.4 8-4.4ZM4 12.2l8 4.4 8-4.4M4 16.2l8 4.4 8-4.4');
    const adminNav = mkTab('admin', 'Admin', 'M12 3.2 19 6.8v5.8c0 4.5-3 7.3-7 8.4-4-1.1-7-3.9-7-8.4V6.8L12 3.2ZM9.2 12l2 2 3.8-4');
    seg.append(segIndicator, roomNav, acctNav, appearNav, adminNav);
    topDeck.append(head, railMe, seg);

    // ===== ROOM PANE (Spotlight Card + 2x2 Matte Grid + Room Tools) =====
    const roomPane = document.createElement('div');
    roomPane.className = 'haru-deck-pane';

    const spotCard = document.createElement('section');
    spotCard.className = 'haru-spot-card';
    const spotAv = document.createElement('span');
    spotAv.className = 'haru-spot-av';
    const spotInit = document.createElement('span'); spotInit.textContent = 'H';
    const spotImg = document.createElement('img'); spotImg.alt = ''; spotImg.hidden = true;
    spotAv.append(spotInit, spotImg);
    const spotCopy = document.createElement('div');
    spotCopy.className = 'haru-spot-copy';
    const spotName = document.createElement('strong'); spotName.textContent = 'Conversation';
    const spotMeta = document.createElement('small'); spotMeta.textContent = 'Inspect room details';
    spotCopy.append(spotName, spotMeta);
    const spotBtn = $('openChatmateProfile') || document.createElement('button');
    spotBtn.type = 'button';
    spotBtn.hidden = false;
    spotBtn.className = 'haru-spot-btn';
    const spotBtnLabel = document.createElement('span');
    spotBtnLabel.textContent = 'View profile';
    spotBtn.replaceChildren(spotBtnLabel, makeSvg('m9 5 7 7-7 7'));
    spotBtn.onclick = () => {
      const conv = activeConv();
      if (!conv) return;
      opt.close();
      if (conv.type === 'group') openGroupInfoModal();
      else if (conv.type === 'preview') openUserProfile('preview_bot');
      else if (conv.peer) openUserProfile(conv.peer);
    };
    spotCard.append(spotAv, spotCopy, spotBtn);

    const bentoGrid = document.createElement('div');
    bentoGrid.className = 'haru-bento-grid';
    const themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    const themeVal = styleWebBentoTile(themeBtn, 'Chat theme', 'Palettes & wallpaper', 'M5 4.5h6.5A1.5 1.5 0 0 1 13 6v12.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 5 4.5ZM13 7.5l4.8-1.4a1.4 1.4 0 0 1 1.7 1l2 7a1.4 1.4 0 0 1-1 1.7L13 18M8.25 16.5h.01');
    themeBtn.onclick = () => { opt.close(); openWebThemeModal(); };

    const sharedPhotosBtn = document.createElement('button');
    sharedPhotosBtn.type = 'button';
    styleWebBentoTile(sharedPhotosBtn, 'Shared photos', 'Gallery & media', 'M4.5 5.5h15A1.5 1.5 0 0 1 21 7v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17V7a1.5 1.5 0 0 1 1.5-1.5ZM3.5 15.8l4.4-4.2a1.2 1.2 0 0 1 1.7 0l3 2.9 2.2-2.1a1.2 1.2 0 0 1 1.7 0l4 3.4M15.5 9.5a1 1 0 1 0 0-.01', 'is-subtle');
    sharedPhotosBtn.onclick = () => { opt.close(); void openWebSharedPhotos(); };

    const quickEmojiBtn = document.createElement('button');
    quickEmojiBtn.type = 'button';
    const quickEmojiVal = styleWebBentoTile(quickEmojiBtn, 'Quick emoji', 'Tap or hold to grow', 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM9.2 10.2h.01M14.8 10.2h.01M8.8 14a4 4 0 0 0 6.4 0');
    quickEmojiVal.classList.add('is-emoji');
    quickEmojiBtn.onclick = () => { opt.close(); openWebQuickEmojiPicker(); };

    const nickVal = styleWebBentoTile($('openNicknames'), 'Nicknames', 'Room display names', 'M4.5 19.5h15M5.5 15.5l1-3.8 8.7-8.7a1.6 1.6 0 0 1 2.3 0l1 1a1.6 1.6 0 0 1 0 2.3l-8.7 8.7-4.3.5Z', 'is-subtle');
    bentoGrid.append(themeBtn, sharedPhotosBtn, quickEmojiBtn, $('openNicknames'));

    const roomListLbl = document.createElement('span');
    roomListLbl.className = 'haru-set-sec-label';
    roomListLbl.textContent = 'Room controls';

    const roomList = document.createElement('div');
    roomList.className = 'haru-opt-card';
    const muteRow = document.createElement('button');
    muteRow.type = 'button';
    muteRow.id = 'haruWebMuteRow';
    const muteVal = styleWebOptRow(muteRow, 'Mute conversation', 'Silence alerts for this chat', 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4');
    const muteIco = muteRow.querySelector('.haru-opt-ico');
    const muteTitle = muteRow.querySelector('.haru-opt-copy > span');
    const muteSub = muteRow.querySelector('.haru-opt-copy > small');
    muteRow.onclick = async () => {
      const conv = activeConv();
      if (!conv || conv.canMute === false) return;
      muteRow.disabled = true;
      try {
        await toggleConversationMute(conv.id, !conv.muted);
      } catch (ex) {
        alert(ex.message);
      } finally {
        updateWebSettingsValues();
      }
    };
    const rxLoadoutBtn = document.createElement('button');
    rxLoadoutBtn.type = 'button';
    const rxLoadoutVal = styleWebOptRow(rxLoadoutBtn, 'Reaction loadout', 'Customize your 6 quick-react slots', 'M4.5 8.5h15a3 3 0 0 1 0 6h-15a3 3 0 0 1 0-6ZM9 11.5h.01M12 11.5h.01M15 11.5h.01M12 17.2v3.3M10.35 18.85h3.3');
    rxLoadoutBtn.onclick = () => { opt.close(); window.__haruOpenReactionStudio?.(updateWebSettingsValues); };
    styleWebOptRow($('openSearch'), 'Search messages', 'Filter by text, photos, voice, links & files', 'M10.8 17.2a6.4 6.4 0 1 0 0-12.8 6.4 6.4 0 0 0 0 12.8ZM15.5 15.5 20 20');
    const pinsVal = styleWebOptRow($('openPins'), 'Pinned messages', 'Saved bookmarks in this chat', 'M6.5 4.5h11a1 1 0 0 1 1 1v14.8l-6.5-3.8-6.5 3.8V5.5a1 1 0 0 1 1-1Z');
    styleWebOptRow($('openGroupFromSettings'), 'Group info & members', 'Rename group, add or manage members', 'M15.5 20v-1.8a3.7 3.7 0 0 0-3.7-3.7H7.2a3.7 3.7 0 0 0-3.7 3.7V20M9.5 10.6a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6ZM20.5 20v-1.6a3.3 3.3 0 0 0-2.5-3.2M15.5 4.3a3.2 3.2 0 0 1 0 6.2');
    roomList.append(muteRow, rxLoadoutBtn, $('openSearch'), $('openPins'), $('openGroupFromSettings'));

    roomPane.append(spotCard, bentoGrid, roomListLbl, roomList);

    // ===== PROFILE PANE (Spacious Live Profile Showcase Hero + Account Details) =====
    const acctPane = document.createElement('div');
    acctPane.className = 'haru-deck-pane';

    const prof = document.createElement('section');
    prof.className = 'haru-opt-profile is-hero';

    const profCover = document.createElement('div');
    profCover.className = 'haru-prof-hero-cover haru-cover-bg';
    profCover.dataset.cardTheme = 'indigo';
    const profCoverImg = document.createElement('img');
    profCoverImg.className = 'haru-cover-img';
    profCoverImg.alt = '';
    profCoverImg.hidden = true;
    const profScrim = document.createElement('span');
    profScrim.className = 'haru-cover-scrim';
    profScrim.setAttribute('aria-hidden', 'true');
    const profCustomizeBtn = document.createElement('button');
    profCustomizeBtn.type = 'button';
    profCustomizeBtn.className = 'haru-prof-cover-edit';
    profCustomizeBtn.append(makeSvg('M4.5 19.5h15M5.5 15.5l1-3.8 8.7-8.7a1.6 1.6 0 0 1 2.3 0l1 1a1.6 1.6 0 0 1 0 2.3l-8.7 8.7-4.3.5Z'), Object.assign(document.createElement('span'), { textContent: 'Edit profile' }));
    profCustomizeBtn.onclick = () => { $('openProfileEdit')?.click(); };
    profCover.append(profCoverImg, profScrim, profCustomizeBtn);

    const profHeroBody = document.createElement('div');
    profHeroBody.className = 'haru-prof-hero-body';

    const profTop = document.createElement('div');
    profTop.className = 'haru-prof-hero-top';
    const av = document.createElement('span');
    av.className = 'haru-me-avatar haru-prof-av-ring is-xl';
    const avInit = document.createElement('span'); avInit.textContent = 'H';
    const avImg = document.createElement('img'); avImg.alt = ''; avImg.hidden = true;
    const avOnline = document.createElement('span'); avOnline.className = 'haru-me-online';
    av.append(avInit, avImg, avOnline);

    const photoActions = document.createElement('div');
    photoActions.className = 'haru-prof-actions';
    const pickPhotoBtn = document.createElement('button');
    pickPhotoBtn.type = 'button'; pickPhotoBtn.className = 'haru-cam-btn';
    pickPhotoBtn.append(makeSvg('M3.5 9a2.2 2.2 0 0 1 2.2-2.2H8l1.2-2h5.6l1.2 2h2.3A2.2 2.2 0 0 1 20.5 9v8.3a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2V9Zm11.7 4a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 0 1 6.4 0Z'), Object.assign(document.createElement('span'), { textContent: 'Photo / GIF' }));
    const remPhotoBtn = document.createElement('button');
    remPhotoBtn.type = 'button'; remPhotoBtn.className = 'haru-trash-btn'; remPhotoBtn.hidden = true;
    remPhotoBtn.setAttribute('aria-label', 'Remove profile photo'); remPhotoBtn.title = 'Remove photo';
    remPhotoBtn.append(makeSvg('M4.5 7h15M9 7V4.8h6V7M9.5 11v5.8M14.5 11v5.8M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7'));
    const photoInput = document.createElement('input');
    photoInput.type = 'file'; photoInput.accept = 'image/gif,image/jpeg,image/png,image/webp'; photoInput.hidden = true;
    photoActions.append(pickPhotoBtn, remPhotoBtn, photoInput);
    profTop.append(av, photoActions);

    const pCopy = document.createElement('div');
    pCopy.className = 'haru-prof-hero-identity';
    const pNameRow = document.createElement('div');
    pNameRow.className = 'haru-prof-hero-namerow';
    const pName = document.createElement('strong');
    const profTagline = document.createElement('span');
    profTagline.className = 'haru-tagline-pill';
    profTagline.hidden = true;
    pNameRow.append(pName, profTagline);
    const pSub = document.createElement('small');
    const photoStatus = document.createElement('small');
    photoStatus.className = 'haru-prof-status';
    const profBio = document.createElement('p');
    profBio.className = 'haru-prof-hero-bio';
    pCopy.append(pNameRow, pSub, photoStatus, profBio);
    profHeroBody.append(profTop, pCopy);

    pickPhotoBtn.onclick = () => photoInput.click();
    photoInput.onchange = async () => {
      const file = photoInput.files[0]; photoInput.value = '';
      if (!file) return;
      pickPhotoBtn.disabled = remPhotoBtn.disabled = true;
      photoStatus.textContent = 'Saving…';
      try {
        const isGif = await uploadProfilePhotoFile(file);
        photoStatus.textContent = isGif ? 'GIF avatar updated' : 'Avatar updated';
      } catch (ex) { photoStatus.textContent = ex.message; }
      finally { pickPhotoBtn.disabled = remPhotoBtn.disabled = false; }
    };
    remPhotoBtn.onclick = async () => {
      pickPhotoBtn.disabled = remPhotoBtn.disabled = true;
      photoStatus.textContent = 'Removing…';
      try {
        await removeOwnProfilePhoto();
        photoStatus.textContent = 'Avatar removed';
      } catch (ex) { photoStatus.textContent = ex.message; }
      finally { pickPhotoBtn.disabled = remPhotoBtn.disabled = false; }
    };
    prof.append(profCover, profHeroBody);

    // Clean Hairline Account Details Card
    const acctInfoLbl = document.createElement('span');
    acctInfoLbl.className = 'haru-set-sec-label';
    acctInfoLbl.textContent = 'Account details';

    const acctInfoCard = document.createElement('section');
    acctInfoCard.className = 'haru-info-table';
    const mkInfoRow = (label, valEl, actionBtn) => {
      const row = document.createElement('div');
      row.className = 'haru-info-row';
      const lbl = document.createElement('span');
      lbl.className = 'haru-info-key';
      lbl.textContent = label;
      const right = document.createElement('div');
      right.className = 'haru-info-right';
      right.append(valEl, actionBtn);
      row.append(lbl, right);
      return row;
    };

    const infoNameVal = document.createElement('span');
    infoNameVal.className = 'haru-info-val';
    const editNameBtn = document.createElement('button');
    editNameBtn.type = 'button'; editNameBtn.className = 'haru-matte-btn'; editNameBtn.textContent = 'Edit';
    editNameBtn.onclick = () => { $('openProfileEdit')?.click(); };

    const infoHandleVal = document.createElement('span');
    infoHandleVal.className = 'haru-info-val is-muted';
    const editHandleBtn = document.createElement('button');
    editHandleBtn.type = 'button'; editHandleBtn.className = 'haru-matte-btn'; editHandleBtn.textContent = 'Edit';
    editHandleBtn.onclick = () => { $('openProfileEdit')?.click(); };

    const uidCode = document.createElement('code');
    uidCode.className = 'haru-info-val is-code';
    uidCode.textContent = '--------';
    const uidCopy = document.createElement('button');
    uidCopy.type = 'button'; uidCopy.className = 'haru-matte-btn'; uidCopy.textContent = 'Copy';
    uidCopy.onclick = () => copyText(me?.uid || '', uidCopy);

    const infoBioVal = document.createElement('span');
    infoBioVal.className = 'haru-info-val is-muted';
    const editProfileBtn = $('openProfileEdit');
    editProfileBtn.className = 'haru-matte-btn';
    editProfileBtn.textContent = 'Customize';

    const friendsRowBtn = $('openFriendsFromSettings');
    const friendsListCard = document.createElement('div');
    friendsListCard.className = 'haru-opt-card';
    const friendsVal = styleWebOptRow(friendsRowBtn, 'Friends & connections', 'Add via UID, requests & connection tiers', 'M14.5 20v-1.8a3.7 3.7 0 0 0-3.7-3.7H6.2a3.7 3.7 0 0 0-3.7 3.7V20M8.5 10.6a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6ZM18.5 8.5v5M16 11h5');
    friendsListCard.append(friendsRowBtn);

    acctInfoCard.append(
      mkInfoRow('Display name', infoNameVal, editNameBtn),
      mkInfoRow('Username', infoHandleVal, editHandleBtn),
      mkInfoRow('Haru UID', uidCode, uidCopy),
      mkInfoRow('Bio & security', infoBioVal, editProfileBtn)
    );

    acctPane.append(prof, acctInfoLbl, acctInfoCard, friendsListCard);

    // ===== APPEARANCE PANE (Priority Dark Mode + Global/Room Scope + Inline Palette Picker) =====
    const appearPane = document.createElement('div');
    appearPane.className = 'haru-deck-pane';

    const appCard = document.createElement('section');
    appCard.className = 'haru-scope-card';
    const appTop = document.createElement('div');
    appTop.className = 'haru-scope-card-head';
    const appCopy = document.createElement('div');
    const appTitle = document.createElement('strong');
    appTitle.textContent = 'Color Mode';
    const appSub = document.createElement('small');
    appSub.textContent = 'Adapts room palettes & wallpapers for dark or light mode';
    appCopy.append(appTitle, appSub);
    const appBadge = document.createElement('span');
    appBadge.className = 'haru-dark-pill-chip';
    appBadge.textContent = 'Auto';
    appTop.append(appCopy, appBadge);
    const appSeg = document.createElement('div');
    appSeg.className = 'haru-appearance-seg';
    appSeg.setAttribute('role', 'group');
    appSeg.setAttribute('aria-label', 'Color appearance');
    const mkAppBtn = (mode, label, iconD) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.appearanceMode = mode;
      b.setAttribute('aria-pressed', 'false');
      b.append(makeSvg(iconD), Object.assign(document.createElement('span'), { textContent: label }));
      b.onclick = () => window.__haruAppearance?.set?.(mode);
      return b;
    };
    const appAutoBtn = mkAppBtn('auto', 'Auto', 'M12 3.5a8.5 8.5 0 1 0 0 17V3.5Z');
    const appLightBtn = mkAppBtn('light', 'Light', 'M12 4.2v2M12 17.8v2M6.5 6.5l1.4 1.4M16.1 16.1l1.4 1.4M4.2 12h2M17.8 12h2M6.5 17.5l1.4-1.4M16.1 7.9l1.4-1.4M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z');
    const appDarkBtn = mkAppBtn('dark', 'Dark', 'M20.4 14.6A8.5 8.5 0 0 1 9.4 3.6a8.5 8.5 0 1 0 11 11Z');
    appSeg.append(appAutoBtn, appLightBtn, appDarkBtn);
    appCard.append(appTop, appSeg);

    const scopeCard = document.createElement('section');
    scopeCard.className = 'haru-scope-card';
    const scopeTop = document.createElement('div');
    scopeTop.className = 'haru-scope-card-head';
    const scopeCopy = document.createElement('div');
    const scopeTitle = document.createElement('strong');
    scopeTitle.textContent = 'Chat Theme & Palette';
    const scopeSub = document.createElement('small');
    scopeSub.textContent = 'Each room uses its own shared palette & wallpaper';
    scopeCopy.append(scopeTitle, scopeSub);
    const scopePickBtn = document.createElement('button');
    scopePickBtn.type = 'button';
    scopePickBtn.className = 'haru-matte-btn';
    scopePickBtn.textContent = 'Theme studio';
    scopePickBtn.onclick = () => { opt.close(); openWebThemeModal(); };
    scopeTop.append(scopeCopy, scopePickBtn);
    const scopePills = document.createElement('div');
    scopePills.className = 'haru-scope-pills';
    const scopePerBtn = document.createElement('button');
    scopePerBtn.type = 'button'; scopePerBtn.textContent = 'Per-chat theme'; scopePerBtn.setAttribute('aria-pressed', 'true');
    scopePerBtn.onclick = () => saveThemePreference({ themeMode: 'per_chat' });
    const scopeFixBtn = document.createElement('button');
    scopeFixBtn.type = 'button'; scopeFixBtn.textContent = 'Fixed UI theme'; scopeFixBtn.setAttribute('aria-pressed', 'false');
    scopeFixBtn.onclick = () => saveThemePreference({ themeMode: 'fixed', fixedTheme: userFixedTheme || lastRoomThemeId });
    scopePills.append(scopePerBtn, scopeFixBtn);

    const inlinePalGrid = document.createElement('div');
    inlinePalGrid.className = 'haru-palette-art-grid is-inline';
    const inlinePalNote = document.createElement('p');
    inlinePalNote.className = 'haru-theme-scope-hint';
    const renderInlinePalettes = () => {
      const isFixed = userThemeMode === 'fixed';
      const isDark = window.__haruAppearance ? window.__haruAppearance.isDark() : Boolean(window.matchMedia?.('(prefers-color-scheme:dark)')?.matches);
      const activeId = isFixed ? userFixedTheme : lastRoomThemeId;
      inlinePalNote.textContent = isFixed
        ? 'Select a palette to apply globally across all chats.'
        : 'Select a palette for the current conversation, or open Theme studio for wallpapers.';
      inlinePalGrid.replaceChildren();
      for (const [id, item] of Object.entries(WEB_PALETTES)) {
        const pt = isDark ? item.dark : item.light;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'haru-palette-art';
        card.setAttribute('aria-pressed', String(id === activeId));
        card.style.setProperty('--pa-base', pt.base);
        card.style.setProperty('--pa-shade', pt.shade);
        card.style.setProperty('--pa-in', pt.incomingBg);
        card.style.setProperty('--pa-in-bd', pt.incomingBorder);
        card.style.setProperty('--pa-out', pt.outgoingBg);
        card.style.setProperty('--pa-out-bd', pt.outgoingBorder);
        card.style.setProperty('--pa-accent', pt.accent);
        card.style.setProperty('--pa-accent-ink', pt.accentInk);
        card.style.setProperty('--pa-outline', pt.outline);
        const canvas = document.createElement('span');
        canvas.className = 'haru-pa-canvas';
        canvas.setAttribute('aria-hidden', 'true');
        canvas.innerHTML = '<span class="haru-pa-bar"><i></i><i></i></span><span class="haru-pa-row"><em class="is-in"></em><em class="is-out"></em></span>';
        const meta = document.createElement('span');
        meta.className = 'haru-pa-meta';
        const copy = document.createElement('span');
        copy.className = 'haru-pa-copy';
        const lbl = document.createElement('strong'); lbl.textContent = item.name;
        const vb = document.createElement('small'); vb.textContent = item.vibe || '';
        copy.append(lbl, vb);
        const chk = document.createElement('span');
        chk.className = 'haru-palette-check';
        chk.append(makeSvg('m5 12 4.5 4.5L19 7'));
        meta.append(copy, chk);
        card.append(canvas, meta);
        card.onclick = async () => {
          if (userThemeMode === 'fixed') {
            await saveThemePreference({ themeMode: 'fixed', fixedTheme: id });
            return;
          }
          if (!activeConvId) {
            await saveThemePreference({ themeMode: 'fixed', fixedTheme: id });
            return;
          }
          try {
            const res = await roomPost('theme', { theme: id });
            applyWebRoomTheme(res.theme || id, lastRoomWallpaper);
            await window.__haruRefreshRoom?.();
          } catch {}
        };
        inlinePalGrid.append(card);
      }
    };
    scopeCard.append(scopeTop, scopePills, inlinePalNote, inlinePalGrid);

    const callSoundCard = document.createElement('div');
    callSoundCard.className = 'haru-opt-card';
    const callRingRow = document.createElement('button');
    callRingRow.type = 'button';
    callRingRow.id = 'haruWebCallRingtoneBtn';
    const callRingVal = styleWebOptRow(callRingRow, 'Call ringtone', 'Sound played when someone calls you', 'M9 17V6l11-2v11M9 10l11-2M9 17a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0Zm11-2a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0Z');
    const syncWebRingtoneLabel = () => {
      if (callRingVal) callRingVal.textContent = window.__haruSelectedRingtone?.() || 'Haru Chime';
    };
    syncWebRingtoneLabel();
    document.addEventListener('haru:ringtone-changed', syncWebRingtoneLabel);
    callRingRow.onclick = () => {
      opt.close();
      void window.__hjOpenCallSettings?.();
    };
    callSoundCard.append(callRingRow);

    appearPane.append(appCard, callSoundCard, scopeCard);

    // ===== ADMIN PANE =====
    const adminPane = document.createElement('div');
    adminPane.className = 'haru-deck-pane';
    const adminModCard = document.createElement('div');
    adminModCard.className = 'haru-opt-card';
    const adminUsersVal = styleWebOptRow($('openAdminUsersFromSettings'), 'Manage accounts', 'Ban, temporarily disable, or restore access', 'M12 3.2 19 6.8v5.8c0 4.5-3 7.3-7 8.4-4-1.1-7-3.9-7-8.4V6.8L12 3.2ZM9.2 12l2 2 3.8-4');
    if (adminUsersVal) adminUsersVal.textContent = 'Moderation';
    const adminMediaVal = styleWebOptRow($('openAdminMediaFromSettings'), 'Media permissions', 'DM 256k / 384k audio & 1440p screen share', 'M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M11 16v4');
    if (adminMediaVal) adminMediaVal.textContent = '384k · 1440p';
    adminModCard.append($('openAdminUsersFromSettings'), $('openAdminMediaFromSettings'));

    const adminGrid = document.createElement('div');
    adminGrid.className = 'haru-bento-grid';
    const previewVal = styleWebBentoTile($('openPreviewFromSettings'), 'UI Preview', '1-max theme sandbox', 'M3.5 5h17A1.5 1.5 0 0 1 22 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 15.5v-9A1.5 1.5 0 0 1 3.5 5ZM8.5 20h7M10.5 8.6 14.5 11l-4 2.4V8.6Z');
    const inviteBadge = styleWebBentoTile($('openInvitesFromSettings'), 'Invite codes', 'Generate sign-up passes', 'M19.7 8.5a4.2 4.2 0 1 1-8.4 0 4.2 4.2 0 0 1 8.4 0ZM12.5 11.5 5 19M7 17l2 2M9.5 14.5l1.8 1.8', 'is-subtle');
    inviteBadge.textContent = 'Passes';
    adminGrid.append($('openPreviewFromSettings'), $('openInvitesFromSettings'));
    adminPane.append(adminModCard, adminGrid);

    // Right Workspace Shell (Desktop Pane Header + Scrollable Content)
    const rightCol = document.createElement('div');
    rightCol.className = 'haru-deck-main';
    const paneBar = document.createElement('div');
    paneBar.className = 'haru-pane-bar';
    const paneBarTitle = document.createElement('h3');
    paneBarTitle.textContent = 'This Chat';
    const paneCloseBtn = document.createElement('button');
    paneCloseBtn.type = 'button';
    paneCloseBtn.className = 'haru-icon-btn';
    paneCloseBtn.setAttribute('aria-label', 'Close settings');
    paneCloseBtn.replaceChildren(makeSvg('m7 7 10 10M17 7 7 17'));
    paneCloseBtn.onclick = () => opt.close();
    paneBar.append(paneBarTitle, paneCloseBtn);

    const bodyCol = document.createElement('div');
    bodyCol.className = 'haru-deck-body';
    const panes = {
      room: { nav: roomNav, el: roomPane, title: 'This Chat' },
      account: { nav: acctNav, el: acctPane, title: 'Profile' },
      appearance: { nav: appearNav, el: appearPane, title: 'Appearance' },
      admin: { nav: adminNav, el: adminPane, title: 'Admin' }
    };

    let activeSettingsTab = 'room';
    const syncSegIndicator = () => {
      if (window.innerWidth >= 740) {
        segIndicator.style.opacity = '0';
        return;
      }
      moveSlideIndicator(seg, segIndicator, panes[activeSettingsTab]?.nav);
    };
    const switchSettingsTab = key => {
      const target = panes[key] && !panes[key].nav.hidden ? key : (!roomNav.hidden ? 'room' : 'account');
      activeSettingsTab = target;
      paneBarTitle.textContent = panes[target]?.title || 'Settings';
      for (const [k, p] of Object.entries(panes)) {
        p.nav.setAttribute('aria-selected', String(k === target));
        p.el.hidden = k !== target;
      }
      requestAnimationFrame(syncSegIndicator);
    };
    for (const [k, p] of Object.entries(panes)) {
      p.nav.onclick = () => switchSettingsTab(k);
    }
    railMe.onclick = () => switchSettingsTab('account');
    window.addEventListener('resize', () => { if (opt.open) requestAnimationFrame(syncSegIndicator); });
    switchSettingsTab('room');

    bodyCol.append(roomPane, acctPane, appearPane, adminPane, devP, $('native'));
    rightCol.append(paneBar, bodyCol);
    opt.replaceChildren(topDeck, rightCol);

    webOptRefs = {
      avInit, avImg, railInit, railImg, railName, railHandle,
      profCover, profCoverImg, profTagline, profBio,
      pickPhotoBtn, remPhotoBtn,
      name: pName, sub: pSub, uidCode, infoNameVal, infoHandleVal, infoBioVal,
      friendsVal, quickEmojiVal, rxLoadoutVal, pinsVal, nickVal, previewVal, themeVal, adminMediaVal,
      muteRow, muteVal, muteIco, muteTitle, muteSub,
      appAutoBtn, appLightBtn, appDarkBtn, appSub, appBadge,
      scopePerBtn, scopeFixBtn, scopeSub, renderInlinePalettes,
      spotCard, spotAv, spotInit, spotImg, spotName, spotMeta, spotBtnLabel,
      roomNav, acctNav, appearNav, adminNav,
      ensureValidTab: () => switchSettingsTab(activeSettingsTab),
      syncSegIndicator
    };

    document.addEventListener('hj:quick-emoji', updateWebSettingsValues);
    document.addEventListener('hj:reaction-bar', updateWebSettingsValues);
    document.addEventListener('hj:pins', updateWebSettingsValues);
    opt.addEventListener('click', e => { if (e.target === opt) opt.close(); });
  }

  function openWebOptions() {
    initWebSettingsUI();
    updateWebSettingsValues();
    $('options').showModal();
    requestAnimationFrame(() => webOptRefs?.syncSegIndicator?.());
    setTimeout(() => webOptRefs?.syncSegIndicator?.(), 60);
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

    function makeDeckCard(cls, title, sub, svgMarkup, onClick, isHero = false) {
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
      if (isHero) {
        card.append(ico, cp);
      } else {
        card.append(ico, cp, makeSvg('m9 6 6 6-6 6', 'haru-attach-chev'));
      }
      card.onclick = onClick;
      return card;
    }

    const setDeckOpen = open => {
      if (open && typeof setEmojiOpen === 'function') setEmojiOpen(false);
      deck.hidden = !open;
      compose.classList.toggle('has-deck-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      plusSvg.style.opacity = open ? '0' : '1';
      closeSvg.style.opacity = open ? '1' : '0';
    };
    setDeckOpen(false);
    toggle.onclick = () => setDeckOpen(deck.hidden);

    // Floating matte Web Emoji Picker (parity with Android composer)
    const emojiBtn = document.createElement('button');
    emojiBtn.type = 'button';
    emojiBtn.className = 'haru-web-emoji-btn';
    emojiBtn.setAttribute('aria-label', 'Insert emoji');
    emojiBtn.setAttribute('aria-expanded', 'false');
    emojiBtn.setAttribute('aria-haspopup', 'dialog');
    emojiBtn.title = 'Emoji';
    emojiBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2"/><path d="M8.8 10.1v.55m6.4-.55v.55M8.5 14.1a4.3 4.3 0 0 0 7 0"/></svg>';

    const sep = document.createElement('span');
    sep.className = 'haru-compose-sep';
    sep.setAttribute('aria-hidden', 'true');

    if (voice) {
      voice.before(emojiBtn);
      voice.after(sep);
    } else {
      send.before(emojiBtn, sep);
    }

    const emojiPop = document.createElement('section');
    emojiPop.id = 'haruWebEmojiPop';
    emojiPop.className = 'haru-web-emoji-pop';
    emojiPop.setAttribute('role', 'dialog');
    emojiPop.setAttribute('aria-label', 'Pick an emoji');
    emojiPop.hidden = true;
    emojiPop.innerHTML = `
      <div class="haru-ep-top">
        <div class="haru-ep-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.2"/><path d="m15.6 15.6 4.4 4.4"/></svg>
          <input type="search" placeholder="Search emojis…" aria-label="Search emojis" autocomplete="off">
        </div>
      </div>
      <div class="haru-ep-tabs" role="tablist" aria-label="Emoji categories"></div>
      <div class="haru-ep-grid" role="listbox" aria-label="Emojis"></div>`;
    compose.append(emojiPop);

    const epSearch = emojiPop.querySelector('.haru-ep-search input');
    const epTabs = emojiPop.querySelector('.haru-ep-tabs');
    const epGrid = emojiPop.querySelector('.haru-ep-grid');
    let epRecent = [];
    try {
      const saved = JSON.parse(localStorage.getItem('hj-emoji-v1') || 'null');
      if (Array.isArray(saved?.recent)) {
        epRecent = saved.recent.filter(s => typeof s === 'string' && s.length <= 32).slice(0, 24);
      }
    } catch {}
    const saveEpRecent = em => {
      epRecent = [em, ...epRecent.filter(x => x !== em)].slice(0, 24);
      try {
        const cur = JSON.parse(localStorage.getItem('hj-emoji-v1') || '{}') || {};
        localStorage.setItem('hj-emoji-v1', JSON.stringify({ ...cur, recent: epRecent }));
      } catch {}
    };
    const fallbackEmojiGroups = {
      Top: [['❤️', 'heart love'], ['😂', 'laugh lol'], ['🔥', 'fire'], ['🥹', 'happy tears'], ['🫶', 'heart hands'], ['😭', 'cry'], ['✨', 'sparkles'], ['👍', 'thumbs up'], ['😍', 'love'], ['🎉', 'party'], ['🫡', 'salute'], ['💀', 'skull'], ['🙏', 'thanks'], ['💯', '100'], ['😎', 'cool'], ['🥺', 'pleading']],
      Faces: [['😀', 'smile'], ['😄', 'happy'], ['😁', 'grin'], ['😆', 'laugh'], ['😅', 'sweat'], ['🤣', 'rofl'], ['😊', 'blush'], ['😉', 'wink'], ['😌', 'calm'], ['😘', 'kiss'], ['😏', 'smirk'], ['😔', 'sad'], ['😳', 'flushed'], ['😴', 'sleepy'], ['🫣', 'peek'], ['🥳', 'party']],
      Vibes: [['❤️', 'heart'], ['💙', 'blue heart'], ['🤍', 'white heart'], ['🖤', 'black heart'], ['💕', 'hearts'], ['💖', 'sparkle heart'], ['🌙', 'moon'], ['⭐', 'star'], ['⚡', 'bolt'], ['🌈', 'rainbow'], ['🌊', 'wave'], ['🌸', 'flower']],
      Hands: [['🫶', 'heart hands'], ['👍', 'ok'], ['👎', 'no'], ['👋', 'wave'], ['🙏', 'pray'], ['👏', 'clap'], ['🤝', 'deal'], ['✌️', 'peace'], ['🤞', 'luck'], ['🤙', 'shaka'], ['💪', 'strong'], ['👀', 'eyes']],
      Gaming: [['🎮', 'game'], ['🕹️', 'arcade'], ['🏆', 'trophy'], ['🥇', 'first'], ['🎯', 'target'], ['🎲', 'dice'], ['🎧', 'audio'], ['🎵', 'music'], ['🚀', 'rocket'], ['⚔️', 'battle'], ['🛡️', 'shield'], ['💎', 'gem']]
    };
    const getEmojiGroups = () => window.__haruEmojiGroups || fallbackEmojiGroups;
    let activeEpCat = 'Top';

    const insertEmojiAtCaret = em => {
      if (text.disabled || text.readOnly) return;
      const from = typeof text.selectionStart === 'number' ? text.selectionStart : text.value.length;
      const to = typeof text.selectionEnd === 'number' ? text.selectionEnd : text.value.length;
      if (text.value.length - (to - from) + em.length > text.maxLength) return;
      text.setRangeText(em, from, to, 'end');
      text.dispatchEvent(new Event('input', { bubbles: true }));
      saveEpRecent(em);
      text.focus();
    };

    const renderEmojiPop = () => {
      const groups = getEmojiGroups();
      const q = (epSearch.value || '').trim().toLowerCase();
      const catNames = [...(epRecent.length ? ['Recent'] : []), ...Object.keys(groups)];
      if (!catNames.includes(activeEpCat)) activeEpCat = catNames[0] || 'Top';

      const tabFrag = document.createDocumentFragment();
      for (const name of catNames) {
        const tb = document.createElement('button');
        tb.type = 'button';
        tb.setAttribute('role', 'tab');
        tb.setAttribute('aria-selected', String(!q && activeEpCat === name));
        tb.textContent = name;
        tb.onclick = () => {
          epSearch.value = '';
          activeEpCat = name;
          renderEmojiPop();
        };
        tabFrag.append(tb);
      }
      epTabs.replaceChildren(tabFrag);

      let items = [];
      if (q) {
        const seen = new Set();
        for (const list of Object.values(groups)) {
          for (const [em, kw] of list) {
            if (seen.has(em)) continue;
            if (em.includes(q) || kw.toLowerCase().includes(q)) {
              seen.add(em);
              items.push([em, kw]);
            }
          }
        }
      } else if (activeEpCat === 'Recent') {
        items = epRecent.map(em => [em, em]);
      } else {
        items = groups[activeEpCat] || [];
      }

      const gridFrag = document.createDocumentFragment();
      if (!items.length) {
        const empty = document.createElement('p');
        empty.className = 'haru-ep-empty';
        empty.textContent = 'No matching emojis';
        gridFrag.append(empty);
      } else {
        for (const [em, kw] of items) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'haru-ep-item';
          btn.textContent = em;
          btn.title = kw;
          btn.setAttribute('aria-label', kw);
          btn.onclick = () => insertEmojiAtCaret(em);
          gridFrag.append(btn);
        }
      }
      epGrid.replaceChildren(gridFrag);
      epGrid.scrollTop = 0;
    };

    function setEmojiOpen(open) {
      if (open && !deck.hidden) setDeckOpen(false);
      emojiPop.hidden = !open;
      compose.classList.toggle('has-emoji-open', open);
      emojiBtn.setAttribute('aria-expanded', String(open));
      if (open) {
        epSearch.value = '';
        activeEpCat = epRecent.length ? 'Recent' : 'Top';
        renderEmojiPop();
      }
    }
    emojiBtn.onclick = () => setEmojiOpen(emojiPop.hidden);
    epSearch.addEventListener('input', renderEmojiPop);
    document.addEventListener('pointerdown', e => {
      if (!emojiPop.hidden && !emojiPop.contains(e.target) && !emojiBtn.contains(e.target)) {
        setEmojiOpen(false);
      }
    }, true);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !emojiPop.hidden) {
        e.preventDefault();
        setEmojiOpen(false);
        text.focus();
      }
    });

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
        st.textContent = 'Camera unavailable, use Upload photo below.';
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

    const photosSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" opacity=".32" d="M7.8 3.2h10.4A2.8 2.8 0 0 1 21 6v9.8a2.8 2.8 0 0 1-2.8 2.8h-.7V8.4A3.4 3.4 0 0 0 14.1 5H5.2A2.8 2.8 0 0 1 7.8 3.2Z"/><path fill="currentColor" fill-rule="evenodd" d="M5.6 6.8h10.2A2.6 2.6 0 0 1 18.4 9.4v9A2.6 2.6 0 0 1 15.8 21H5.6A2.6 2.6 0 0 1 3 18.4v-9a2.6 2.6 0 0 1 2.6-2.6Zm7.7 4.9a1.45 1.45 0 1 0 0-2.9 1.45 1.45 0 0 0 0 2.9ZM4.8 18.1c0 .5.4.9.9.9h10c.5 0 .9-.4.9-.9v-.8l-3.1-3.1a1.1 1.1 0 0 0-1.56 0l-1.44 1.44-1.95-1.95a1.1 1.1 0 0 0-1.56 0L4.8 15.9v2.2Z"/></svg>';
    const cameraSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M8.8 4.4A2 2 0 0 1 10.6 3.3h2.8a2 2 0 0 1 1.8 1.1l.7 1.4h2.5A3 3 0 0 1 21.4 8.8v8.4a3 3 0 0 1-3 3H5.6a3 3 0 0 1-3-3V8.8a3 3 0 0 1 3-3h2.5l.7-1.4ZM12 8.7a4.3 4.3 0 1 0 0 8.6 4.3 4.3 0 0 0 0-8.6Zm5.5.8a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"/><circle cx="12" cy="13" r="2.1" fill="currentColor"/></svg>';
    const filesSvg = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" opacity=".36" d="M5.4 4.2h4.2c.7 0 1.35.33 1.76.88l1.04 1.42h6.2A2.6 2.6 0 0 1 21.2 9.1v1.4H2.8V6.8a2.6 2.6 0 0 1 2.6-2.6Z"/><path fill="currentColor" fill-rule="evenodd" d="M2.8 9.6a2.4 2.4 0 0 1 2.4-2.4h13.6a2.4 2.4 0 0 1 2.4 2.4v7.6a3 3 0 0 1-3 3H5.8a3 3 0 0 1-3-3V9.6Zm5.5 3.2a.85.85 0 0 0 0 1.7h7.4a.85.85 0 0 0 0-1.7H8.3Zm0 3.2a.85.85 0 0 0 0 1.7h4.6a.85.85 0 0 0 0-1.7H8.3Z"/></svg>';
    deck.append(
      makeDeckCard('is-photos', 'Photos', 'Images & GIFs', photosSvg, () => {
        setDeckOpen(false);
        photoInput.click();
      }, true),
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

    const growOrb = document.createElement('span');
    growOrb.className = 'haru-web-growing-orb';
    growOrb.setAttribute('aria-hidden', 'true');
    growOrb.hidden = true;
    growOrb.innerHTML = '<i class="haru-orb-ring"></i><i class="haru-orb-ring is-outer"></i><span class="haru-orb-em">❤️</span>';
    compose.append(growOrb);
    const growOrbEm = growOrb.querySelector('.haru-orb-em');

    const autoGrowText = () => {
      if (!text.value) {
        text.style.height = '36px';
        compose.classList.remove('is-multiline');
        return;
      }
      text.style.height = 'auto';
      const next = Math.min(126, Math.max(36, text.scrollHeight));
      text.style.height = next + 'px';
      compose.classList.toggle('is-multiline', next > 42);
    };

    const syncWebSend = () => {
      const hooks = window.__hjWebDraftHooks;
      const isEditing = Boolean(hooks?.isEditing?.() || compose.hasAttribute('data-editing'));
      const hasDraft = Boolean(hooks?.hasReply?.() || hooks?.fileCount?.());
      const empty = !text.value.trim() && !isEditing && !hasDraft;
      compose.classList.toggle('has-text', !empty);
      sep.hidden = !empty || isEditing;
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
        growOrb.hidden = true;
        send.replaceChildren(makeSvg('M21.5 2.5 10.5 13.5M21.5 2.5l-6.8 19-3.9-8.5-8.5-3.9 19.2-6.6Z'));
        send.setAttribute('aria-label', isEditing ? 'Save edit' : 'Send message');
        send.title = isEditing ? 'Save edit' : 'Send';
      }
      autoGrowText();
    };

    let holdTimer1, holdTimer2;
    const clearHold = () => {
      clearTimeout(holdTimer1);
      clearTimeout(holdTimer2);
      send.style.transform = '';
      growOrb.hidden = true;
      delete growOrb.dataset.stage;
    };
    send.addEventListener('pointerdown', () => {
      if (send.dataset.quickHeart !== 'true') return;
      const em = window.__hjQuickEmoji?.get?.() || '❤️';
      send.dataset.heartSize = '1';
      if (growOrbEm) growOrbEm.textContent = em;
      holdTimer1 = setTimeout(() => {
        send.dataset.heartSize = '2';
        send.style.transform = 'scale(1.18)';
        growOrb.hidden = false;
        growOrb.dataset.stage = '2';
      }, 210);
      holdTimer2 = setTimeout(() => {
        send.dataset.heartSize = '3';
        send.style.transform = 'scale(1.32)';
        growOrb.hidden = false;
        growOrb.dataset.stage = '3';
      }, 520);
    });
    send.addEventListener('pointerup', clearHold);
    send.addEventListener('pointercancel', clearHold);
    send.addEventListener('pointerleave', clearHold);

    text.addEventListener('input', syncWebSend);
    text.addEventListener('focus', () => {
      compose.classList.add('is-focused');
      if (!deck.hidden) setDeckOpen(false);
    });
    text.addEventListener('blur', () => compose.classList.remove('is-focused'));
    document.addEventListener('hj:chat-draft', syncWebSend);
    document.addEventListener('hj:quick-emoji', syncWebSend);
    compose.addEventListener('submit', () => {
      if (!emojiPop.hidden) setEmojiOpen(false);
      if (!deck.hidden) setDeckOpen(false);
      setTimeout(() => {
        text.style.height = '36px';
        compose.classList.remove('is-multiline');
        syncWebSend();
      }, 20);
    });
    syncWebSend();
  }

  if (!window.HJApp) {
    initWebSettingsUI();
    initWebComposeDeck();
    $('settings').onclick = openWebOptions;
  }
  hydrateThemePreference(null);

  // Sync sidebar when active room updates
  document.addEventListener('haru:room-feed', event => {
    const feed = event.detail;
    const conv = activeConv();
    if (conv && feed) {
      if (typeof feed.unread === 'number') {
        conv.unread = feed.unread;
        if (feed.unread === 0) conv.hasMentionUnread = false;
      }
      if (feed.profiles) { profiles = { ...profiles, ...feed.profiles }; updateMeBar(); }
      if (!window.HJApp && ('theme' in feed || 'wallpaper' in feed)) {
        applyWebRoomTheme(feed.theme || 'indigo', feed.wallpaper || null);
      }
      renderConversations();
      updateWebSettingsValues();
    }
  });

  // Boot Haru (resilient cold-start & offline retry; actively aborts dead sockets on resume/retry)
  if (window.HJApp || /HaruAndroid/i.test(navigator.userAgent || '')) {
    document.documentElement.dataset.haruAndroid = 'true';
    const op = $('chatOpening');
    if (op) op.hidden = true;
  }
  let bootDone = false;
  let wakeBoot = null;
  let bootFetchCtrl = null;
  const pauseBoot = ms => new Promise(done => {
    const t = setTimeout(() => { wakeBoot = null; done(); }, ms);
    wakeBoot = () => { clearTimeout(t); wakeBoot = null; done(); };
  });
  const nudgeBoot = () => {
    if (bootDone) {
      window.__haruAppReady = true;
      window.__haruFinishOpening?.();
      document.dispatchEvent(new Event('haru:app-ready'));
      window.__hjCallNative?.('appReady').catch(() => {});
      return;
    }
    try { bootFetchCtrl?.abort(); } catch {}
    wakeBoot?.();
  };
  window.__haruRetryBoot = nudgeBoot;
  document.addEventListener('haru:retry-boot', nudgeBoot);
  document.addEventListener('haru:resume-connection', () => { if (!bootDone) nudgeBoot(); });
  window.addEventListener('online', nudgeBoot);
  window.addEventListener('pageshow', () => { if (!bootDone) nudgeBoot(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !bootDone) nudgeBoot(); });

  (async () => {
    let attempt = 0;
    while (!bootDone) {
      attempt++;
      const ctrl = new AbortController();
      bootFetchCtrl = ctrl;
      const timer = setTimeout(() => { try { ctrl.abort(); } catch {} }, attempt === 1 ? 6500 : 9000);
      try {
        const res = await fetch('/api/haru/session?_=' + Date.now(), {
          cache: 'no-store',
          signal: ctrl.signal
        });
        if (res.status === 401 || res.status === 403) {
          bootDone = true;
          showAuth();
          return;
        }
        const session = await res.json().catch(() => null);
        if (res.ok && session && typeof session === 'object') {
          bootDone = true;
          if (session.signedIn) enterSignedIn(session);
          else showAuth();
          return;
        }
      } catch {}
      finally {
        clearTimeout(timer);
        if (bootFetchCtrl === ctrl) bootFetchCtrl = null;
      }
      if (bootDone) return;
      const lbl = $('chatOpeningLabel');
      const retryBtn = $('chatOpeningRetry');
      if (lbl) lbl.textContent = navigator.onLine ? (attempt >= 2 ? 'Waking Haru server…' : 'Connecting…') : 'You’re offline · retrying…';
      if (retryBtn && attempt >= 2) retryBtn.hidden = false;
      await pauseBoot(Math.min(4000, 900 * attempt));
    }
  })();
})();
