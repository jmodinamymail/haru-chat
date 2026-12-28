(() => {
  'use strict';
  const $ = id => document.getElementById(id);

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

  const EMOJI_GROUPS = {
    Top: [
      ['❤️', 'heart love'], ['🥹', 'touched happy tears'], ['😂', 'laugh lol'], ['🔥', 'fire lit'],
      ['🫶', 'heart hands'], ['😭', 'crying sob'], ['✨', 'sparkles magic'], ['👍', 'thumbs up ok'],
      ['😢', 'sad tear'], ['😍', 'heart eyes love'], ['🎉', 'party celebrate'], ['🫡', 'salute respect'],
      ['💀', 'skull dead funny'], ['🤭', 'giggle shy'], ['🙏', 'please thanks'], ['💯', 'hundred perfect'],
      ['😮', 'wow surprised'], ['🥰', 'smiling hearts'], ['🤩', 'star struck'], ['😎', 'cool sunglasses'],
      ['🥺', 'pleading puppy'], ['😤', 'hmph proud'], ['🤝', 'handshake deal'], ['👏', 'clap applause']
    ],
    Faces: [
      ['😀', 'grin smile'], ['😄', 'happy smile'], ['😁', 'beam grin'], ['😆', 'laugh xd'],
      ['😅', 'sweat smile'], ['🤣', 'rofl laugh'], ['😊', 'blush warm'], ['😇', 'angel innocent'],
      ['😉', 'wink'], ['😌', 'relieved calm'], ['😘', 'kiss blow'], ['😜', 'silly tongue'],
      ['😏', 'smirk'], ['😔', 'pensive sad'], ['😳', 'flushed embarrassed'], ['😴', 'sleepy zzz'],
      ['🫣', 'peeking shy'], ['🫠', 'melting'], ['🥳', 'party celebrate'], ['🤯', 'mind blown'],
      ['😬', 'grimace awkward'], ['🤨', 'raised eyebrow sus'], ['😴', 'tired sleep'], ['😡', 'angry mad']
    ],
    Vibes: [
      ['❤️', 'red heart'], ['❤️‍🔥', 'heart on fire'], ['💙', 'blue heart'], ['💜', 'purple heart'],
      ['🤍', 'white heart'], ['🖤', 'black heart'], ['💕', 'two hearts'], ['💖', 'sparkling heart'],
      ['💋', 'kiss'], ['🌷', 'tulip flower'], ['🌸', 'sakura blossom'], ['🌹', 'rose'],
      ['🌙', 'moon night'], ['⭐', 'star'], ['🌟', 'glowing star'], ['☀️', 'sun'],
      ['⚡', 'lightning bolt'], ['🌈', 'rainbow'], ['🌊', 'wave ocean'], ['🦋', 'butterfly']
    ],
    Hands: [
      ['🫶', 'heart hands'], ['👍', 'thumbs up'], ['👎', 'thumbs down'], ['👋', 'wave hello'],
      ['🙏', 'pray thanks'], ['👏', 'clap'], ['🤝', 'handshake'], ['✌️', 'peace victory'],
      ['🤞', 'fingers crossed'], ['🤟', 'love you hand'], ['🤙', 'call me shaka'], ['👌', 'ok perfect'],
      ['🤌', 'pinched fingers'], ['💪', 'strong muscle'], ['👀', 'eyes look'], ['🫂', 'hug embrace']
    ],
    Gaming: [
      ['🎮', 'controller game'], ['🕹️', 'joystick arcade'], ['🏆', 'trophy win'], ['🥇', 'first gold'],
      ['🎯', 'target bullseye'], ['🎲', 'dice roll'], ['🎧', 'headphones audio'], ['🎵', 'music note'],
      ['🎬', 'movie clapper'], ['📸', 'camera photo'], ['🚀', 'rocket launch'], ['⚔️', 'swords battle'],
      ['🛡️', 'shield defense'], ['💎', 'diamond gem'], ['👑', 'crown king'], ['🔮', 'crystal ball']
    ],
    Treats: [
      ['☕', 'coffee cafe'], ['🍵', 'matcha tea'], ['🧋', 'boba bubble tea'], ['🍓', 'strawberry'],
      ['🍒', 'cherries'], ['🍑', 'peach'], ['🍰', 'cake'], ['🍪', 'cookie'],
      ['🍕', 'pizza'], ['🍔', 'burger'], ['🍜', 'ramen noodles'], ['🍣', 'sushi'],
      ['🐱', 'cat kitty'], ['🐶', 'dog puppy'], ['🐰', 'bunny rabbit'], ['🧸', 'teddy bear']
    ]
  };

  function allEmojis() {
    const seen = new Set();
    const out = [];
    for (const items of Object.values(EMOJI_GROUPS)) {
      for (const [em, kw] of items) {
        if (seen.has(em)) continue;
        seen.add(em);
        out.push([em, kw]);
      }
    }
    return out;
  }

  // ===== 1. HARU-DISTINCT REACTION LOADOUT STUDIO (Works on Web & Android!) =====
  let rxStudioDlg = null;
  function openReactionLoadoutStudio(onSaved) {
    if (!window.__hjReactionBar) return;
    if (!rxStudioDlg) {
      rxStudioDlg = document.createElement('dialog');
      rxStudioDlg.id = 'haruRxStudio';
      rxStudioDlg.className = 'haru-dialog haru-rx-studio-dlg';
      rxStudioDlg.setAttribute('aria-labelledby', 'haruRxStudioTitle');
      rxStudioDlg.innerHTML = `
        <div class="haru-dlg-head">
          <div class="haru-dlg-title">
            <span class="haru-dlg-badge" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="7" height="7" rx="2"/><rect x="13.5" y="4.5" width="7" height="7" rx="2"/><rect x="3.5" y="14" width="7" height="6.5" rx="2"/><path d="M17 14.2v6M14 17.2h6"/></svg></span>
            <div><h2 id="haruRxStudioTitle">Reaction loadout</h2><p class="haru-dlg-sub">Tap a slot, then pick any emoji</p></div>
          </div>
          <button type="button" class="haru-icon-btn" data-rx-close aria-label="Close"><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
        </div>
        <div class="haru-dlg-body haru-rx-studio-body">
          <div class="haru-rx-live-stage" aria-label="Live reaction tray preview">
            <span class="haru-rx-live-tag">TRAY PREVIEW</span>
            <div id="haruRxLiveTray" class="haru-rx-live-tray"></div>
            <div class="haru-rx-live-bubble">That looks clean!</div>
          </div>
          <div class="haru-rx-slot-head">
            <span id="haruRxSlotHint" class="haru-rx-slot-hint">Editing Slot 01 · pick an emoji below</span>
            <button type="button" id="haruRxResetBtn" class="haru-mini-btn is-cancel">Reset</button>
          </div>
          <div id="haruRxSlots" class="haru-rx-deck-slots" role="listbox" aria-label="Reaction slots"></div>
          <div class="haru-rx-browser-bar">
            <div class="haru-modal-search haru-rx-search">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
              <input id="haruRxSearch" type="search" placeholder="Search emojis (e.g. fire, heart, game)…" aria-label="Search emojis" autocomplete="off">
            </div>
            <div id="haruRxCats" class="haru-rx-cats" role="tablist" aria-label="Emoji categories"></div>
          </div>
          <div id="haruRxCatalog" class="haru-rx-catalog"></div>
          <p id="haruRxStudioStatus" class="haru-hint" role="status"></p>
          <div class="haru-dlg-actions">
            <button type="button" class="haru-btn-cancel" data-rx-close>Cancel</button>
            <button type="button" id="haruRxSaveBtn" class="haru-btn-primary">Save loadout</button>
          </div>
        </div>`;
      rxStudioDlg.addEventListener('click', e => { if (e.target === rxStudioDlg) rxStudioDlg.close(); });
      rxStudioDlg.querySelectorAll('[data-rx-close]').forEach(b => { b.onclick = () => rxStudioDlg.close(); });
      document.body.append(rxStudioDlg);
    }

    const bar = window.__hjReactionBar;
    let draft = bar.get().slice(0, 6);
    while (draft.length < 6) draft.push(bar.defaults[draft.length] || '✨');
    let selectedSlot = 0;
    let activeCat = 'All';
    const slotsEl = $('haruRxSlots');
    const liveTrayEl = $('haruRxLiveTray');
    const hintEl = $('haruRxSlotHint');
    const catsEl = $('haruRxCats');
    const catGridEl = $('haruRxCatalog');
    const searchEl = $('haruRxSearch');
    const resetBtn = $('haruRxResetBtn');
    const saveBtn = $('haruRxSaveBtn');
    const statusEl = $('haruRxStudioStatus');

    searchEl.value = '';
    statusEl.textContent = '';

    const renderSlots = (popIdx = -1) => {
      slotsEl.replaceChildren();
      liveTrayEl.replaceChildren();
      draft.forEach((em, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'haru-rx-keycard' + (idx === popIdx ? ' is-pop' : '');
        card.setAttribute('role', 'option');
        card.setAttribute('aria-selected', String(idx === selectedSlot));
        card.setAttribute('aria-label', 'Slot ' + (idx + 1) + ': ' + em);
        const num = document.createElement('span');
        num.className = 'haru-rx-keynum';
        num.textContent = '0' + (idx + 1);
        const glyph = document.createElement('span');
        glyph.className = 'haru-rx-keyem';
        glyph.textContent = em;
        card.append(num, glyph);
        card.onclick = () => {
          selectedSlot = idx;
          renderSlots();
          renderCatalog();
        };
        slotsEl.append(card);

        const mini = document.createElement('span');
        mini.className = 'haru-rx-live-em' + (idx === selectedSlot ? ' is-focus' : '');
        mini.textContent = em;
        liveTrayEl.append(mini);
      });
      hintEl.textContent = 'Slot 0' + (selectedSlot + 1) + ' active (' + draft[selectedSlot] + ') · tap an emoji to replace';
      const isDefault = JSON.stringify(draft) === JSON.stringify(bar.defaults);
      resetBtn.disabled = isDefault;
      const isUnchanged = JSON.stringify(draft) === JSON.stringify(bar.get());
      saveBtn.disabled = isUnchanged;
    };

    const renderCats = () => {
      const names = ['All', ...Object.keys(EMOJI_GROUPS)];
      catsEl.replaceChildren();
      for (const name of names) {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', String(name === activeCat));
        b.textContent = name;
        b.onclick = () => {
          activeCat = name;
          renderCats();
          renderCatalog();
        };
        catsEl.append(b);
      }
    };

    const renderCatalog = () => {
      const q = (searchEl.value || '').trim().toLowerCase();
      const pool = activeCat === 'All' ? allEmojis() : (EMOJI_GROUPS[activeCat] || []);
      const filtered = q ? pool.filter(([em, kw]) => em.includes(q) || kw.toLowerCase().includes(q)) : pool;
      catGridEl.replaceChildren();
      if (!filtered.length) {
        const p = document.createElement('p');
        p.className = 'haru-hint';
        p.style.gridColumn = '1 / -1';
        p.textContent = 'No emojis match "' + searchEl.value.trim() + '".';
        catGridEl.append(p);
        return;
      }
      const frag = document.createDocumentFragment();
      for (const [em] of filtered) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'haru-rx-pick-btn';
        b.textContent = em;
        const inIdx = draft.indexOf(em);
        if (inIdx >= 0) {
          b.dataset.inBar = 'true';
          b.dataset.slotTag = '0' + (inIdx + 1);
        }
        b.setAttribute('aria-label', 'Use ' + em + ' in slot ' + (selectedSlot + 1));
        b.onclick = () => {
          const existingIdx = draft.indexOf(em);
          if (existingIdx >= 0 && existingIdx !== selectedSlot) {
            const prev = draft[selectedSlot];
            draft[selectedSlot] = em;
            draft[existingIdx] = prev;
            statusEl.textContent = 'Swapped Slot 0' + (selectedSlot + 1) + ' and Slot 0' + (existingIdx + 1) + '.';
          } else {
            draft[selectedSlot] = em;
            statusEl.textContent = 'Assigned ' + em + ' to Slot 0' + (selectedSlot + 1) + '.';
          }
          const popped = selectedSlot;
          selectedSlot = (selectedSlot + 1) % 6;
          renderSlots(popped);
          renderCatalog();
        };
        frag.append(b);
      }
      catGridEl.append(frag);
    };

    searchEl.oninput = renderCatalog;
    resetBtn.onclick = () => {
      draft = bar.defaults.slice(0, 6);
      selectedSlot = 0;
      statusEl.textContent = 'Restored default 6 reactions.';
      renderSlots(0);
      renderCatalog();
    };
    saveBtn.onclick = () => {
      bar.set(draft.slice(0, 6));
      rxStudioDlg.close();
      onSaved?.();
    };

    renderCats();
    renderSlots();
    renderCatalog();
    if (!rxStudioDlg.open) rxStudioDlg.showModal();
  }
  window.__haruOpenReactionStudio = openReactionLoadoutStudio;

  // ===== 2. REVAMPED QUICK EMOJI STUDIO (Interactive Tap · Hold · Max Stage) =====
  let quickStudioDlg = null;
  function openQuickEmojiStudio(onSaved) {
    if (!window.__hjQuickEmoji) return;
    if (!quickStudioDlg) {
      quickStudioDlg = document.createElement('dialog');
      quickStudioDlg.id = 'haruQuickStudio';
      quickStudioDlg.className = 'haru-dialog haru-quick-studio-dlg';
      quickStudioDlg.setAttribute('aria-labelledby', 'haruQuickStudioTitle');
      quickStudioDlg.innerHTML = `
        <div class="haru-dlg-head">
          <div class="haru-dlg-title">
            <span class="haru-dlg-badge" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 21C9.7 19.6 2 14.5 2 8.6a5.45 5.45 0 0 1 10-3.1 5.45 5.45 0 0 1 10 3.1c0 5.9-7.7 11-10 12.4Z"/></svg></span>
            <div><h2 id="haruQuickStudioTitle">Quick emoji</h2><p class="haru-dlg-sub">Tap to send instantly, hold to grow bigger</p></div>
          </div>
          <button type="button" class="haru-icon-btn" data-qe-close aria-label="Close"><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
        </div>
        <div class="haru-dlg-body">
          <div class="haru-qe-stage" aria-label="Hold to grow scale preview">
            <button type="button" class="haru-qe-tier" data-tier="1"><span class="haru-qe-em">❤️</span><small>Tap</small></button>
            <button type="button" class="haru-qe-tier" data-tier="2"><span class="haru-qe-em">❤️</span><small>Hold</small></button>
            <button type="button" class="haru-qe-tier" data-tier="3"><span class="haru-qe-em">❤️</span><small>Max</small></button>
          </div>
          <div class="haru-rx-browser-bar">
            <div class="haru-modal-search haru-rx-search">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
              <input id="haruQeSearch" type="search" placeholder="Search quick emojis…" aria-label="Search quick emojis" autocomplete="off">
            </div>
            <div id="haruQeCats" class="haru-rx-cats" role="tablist" aria-label="Quick emoji categories"></div>
          </div>
          <div id="haruQeCatalog" class="haru-rx-catalog"></div>
          <p id="haruQeStatus" class="haru-hint" role="status"></p>
          <div class="haru-dlg-actions">
            <button type="button" id="haruQeReset" class="haru-btn-cancel">Reset</button>
            <button type="button" id="haruQeSave" class="haru-btn-primary">Save quick emoji</button>
          </div>
        </div>`;
      quickStudioDlg.addEventListener('click', e => { if (e.target === quickStudioDlg) quickStudioDlg.close(); });
      quickStudioDlg.querySelectorAll('[data-qe-close]').forEach(b => { b.onclick = () => quickStudioDlg.close(); });
      document.body.append(quickStudioDlg);
    }

    let draft = window.__hjQuickEmoji.get() || '❤️';
    let activeCat = 'All';
    let saving = false;
    const tiers = [...quickStudioDlg.querySelectorAll('.haru-qe-tier')];
    const searchEl = $('haruQeSearch');
    const catsEl = $('haruQeCats');
    const catGridEl = $('haruQeCatalog');
    const statusEl = $('haruQeStatus');
    const resetBtn = $('haruQeReset');
    const saveBtn = $('haruQeSave');
    searchEl.value = '';
    statusEl.textContent = '';

    const popTiers = target => {
      const list = target ? [target] : tiers;
      for (const t of list) {
        t.classList.remove('is-pop');
        void t.offsetWidth;
        t.classList.add('is-pop');
      }
    };
    tiers.forEach(t => { t.onclick = () => popTiers(t); });

    const syncStage = (animate = false) => {
      for (const t of tiers) t.querySelector('.haru-qe-em').textContent = draft;
      if (animate) popTiers();
      resetBtn.disabled = saving || draft === '❤️';
      saveBtn.disabled = saving || draft === (window.__hjQuickEmoji.get() || '❤️');
      saveBtn.textContent = saving ? 'Saving…' : 'Save quick emoji';
    };

    const renderCats = () => {
      const names = ['All', ...Object.keys(EMOJI_GROUPS)];
      catsEl.replaceChildren();
      for (const name of names) {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', String(name === activeCat));
        b.textContent = name;
        b.onclick = () => { activeCat = name; renderCats(); renderGrid(); };
        catsEl.append(b);
      }
    };

    const renderGrid = () => {
      const q = (searchEl.value || '').trim().toLowerCase();
      const pool = activeCat === 'All' ? allEmojis() : (EMOJI_GROUPS[activeCat] || []);
      const filtered = q ? pool.filter(([em, kw]) => em.includes(q) || kw.toLowerCase().includes(q)) : pool;
      catGridEl.replaceChildren();
      if (!filtered.length) {
        const p = document.createElement('p');
        p.className = 'haru-hint';
        p.style.gridColumn = '1 / -1';
        p.textContent = 'No matching emojis.';
        catGridEl.append(p);
        return;
      }
      const frag = document.createDocumentFragment();
      for (const [em] of filtered) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'haru-rx-pick-btn';
        b.textContent = em;
        b.setAttribute('aria-pressed', String(em === draft));
        b.onclick = () => {
          if (saving) return;
          const changed = draft !== em;
          draft = em;
          statusEl.textContent = '';
          syncStage(changed);
          renderGrid();
        };
        frag.append(b);
      }
      catGridEl.append(frag);
    };

    searchEl.oninput = renderGrid;
    resetBtn.onclick = () => {
      if (saving || draft === '❤️') return;
      draft = '❤️';
      syncStage(true);
      renderGrid();
    };
    saveBtn.onclick = async () => {
      if (saving || saveBtn.disabled) return;
      saving = true;
      syncStage(false);
      statusEl.textContent = 'Saving…';
      try {
        await window.__hjQuickEmoji.set(draft);
        quickStudioDlg.close();
        onSaved?.();
      } catch (ex) {
        statusEl.textContent = ex.message || 'Could not save quick emoji.';
      } finally {
        saving = false;
        if (quickStudioDlg.open) syncStage(false);
      }
    };

    renderCats();
    syncStage(false);
    renderGrid();
    if (!quickStudioDlg.open) quickStudioDlg.showModal();
  }
  window.__haruOpenQuickEmojiStudio = openQuickEmojiStudio;

  // ===== 3. WEB NATIVE-GRADE FLOATING REACTION SYSTEM (!window.HJApp ONLY) =====
  if (window.HJApp || window.__haruWebRxInit) return;
  window.__haruWebRxInit = true;
  window.__hjLiveMessageMeta = true;
  document.body.classList.add('haru-web-rx');

  const messagesEl = $('messages');
  if (!messagesEl) return;

  function parseMsgState(article) {
    if (!article?._state) return null;
    try { return JSON.parse(article._state)?.[0] || null; } catch { return null; }
  }

  function displayNameFor(uname) {
    const room = window.__haruGetRoomState?.()?.latest;
    return room?.nicknames?.[uname] || uname || 'Member';
  }

  function avatarUrlFor(uname) {
    const room = window.__haruGetRoomState?.()?.latest;
    const rev = room?.profiles?.[uname];
    return /^[a-f0-9]{32}$/.test(rev || '') ? '/api/haru/profile/' + encodeURIComponent(uname) + '?v=' + rev : '';
  }

  // Floating Reaction + Action Sheet Dialog
  const rxDialog = document.createElement('dialog');
  rxDialog.id = 'haruWebRxDialog';
  rxDialog.className = 'haru-web-rx-dlg';
  rxDialog.setAttribute('aria-label', 'Message actions and reactions');
  const rxStack = document.createElement('div');
  rxStack.className = 'haru-rx-stack';
  const rxTray = document.createElement('div');
  rxTray.className = 'haru-rx-tray';
  const rxPreview = document.createElement('div');
  rxPreview.className = 'haru-rx-preview';
  const rxActions = document.createElement('div');
  rxActions.className = 'haru-rx-actions';
  rxStack.append(rxTray, rxPreview, rxActions);
  rxDialog.append(rxStack);
  document.body.append(rxDialog);

  let liftedArticle = null;
  function closeRxDialog() {
    if (liftedArticle) {
      liftedArticle.classList.remove('is-rx-lifted');
      liftedArticle = null;
    }
    if (rxDialog.open) rxDialog.close();
  }
  rxDialog.addEventListener('click', e => { if (e.target === rxDialog) closeRxDialog(); });
  rxDialog.addEventListener('close', () => {
    if (liftedArticle) {
      liftedArticle.classList.remove('is-rx-lifted');
      liftedArticle = null;
    }
  });

  // Reactor Breakdown Dialog
  let reactorsDlg = null;
  function openReactorsModal(article) {
    const msg = parseMsgState(article);
    const rxMap = msg?.reactions || {};
    const entries = Object.entries(rxMap).filter(([, em]) => Boolean(em));
    if (!entries.length) return;
    if (!reactorsDlg) {
      reactorsDlg = document.createElement('dialog');
      reactorsDlg.id = 'haruWebReactorsDlg';
      reactorsDlg.className = 'haru-dialog haru-reactors-dlg';
      reactorsDlg.setAttribute('aria-labelledby', 'haruReactorsTitle');
      reactorsDlg.innerHTML = `
        <div class="haru-dlg-head">
          <div class="haru-dlg-title">
            <span class="haru-dlg-badge" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.2c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2M9.2 9.8h.01M14.8 9.8h.01"/></svg></span>
            <div><h2 id="haruReactorsTitle">Reactions</h2><p id="haruReactorsSub" class="haru-dlg-sub">People who reacted</p></div>
          </div>
          <button type="button" class="haru-icon-btn" data-close-rx-people aria-label="Close"><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
        </div>
        <div id="haruReactorsList" class="haru-pick-list"></div>`;
      reactorsDlg.addEventListener('click', e => { if (e.target === reactorsDlg) reactorsDlg.close(); });
      reactorsDlg.querySelector('[data-close-rx-people]').onclick = () => reactorsDlg.close();
      document.body.append(reactorsDlg);
    }
    const meUser = window.__haruMe?.username || '';
    $('haruReactorsSub').textContent = entries.length + (entries.length === 1 ? ' reaction' : ' reactions');
    const list = $('haruReactorsList');
    list.replaceChildren();
    for (const [uname, emoji] of entries) {
      const isMe = uname === meUser;
      const row = document.createElement(isMe ? 'button' : 'div');
      if (isMe) row.type = 'button';
      row.className = 'haru-pick-row haru-reactor-row';
      const left = document.createElement('span');
      left.className = 'haru-pick-left';
      const av = document.createElement('span');
      av.className = 'haru-me-avatar';
      const dName = displayNameFor(uname);
      av.textContent = dName.charAt(0).toUpperCase();
      const src = avatarUrlFor(uname);
      if (src) {
        const im = document.createElement('img');
        im.src = src; im.alt = '';
        im.onerror = () => im.remove();
        av.append(im);
      }
      const copy = document.createElement('span');
      copy.className = 'haru-pick-copy';
      const st = document.createElement('strong');
      st.textContent = dName + (isMe ? ' (You)' : '');
      const sm = document.createElement('small');
      sm.textContent = isMe ? 'Click to remove your reaction' : '@' + uname;
      copy.append(st, sm);
      left.append(av, copy);
      const emEl = document.createElement('span');
      emEl.className = 'haru-reactor-em';
      emEl.textContent = emoji;
      row.append(left, emEl);
      if (isMe) {
        row.onclick = () => {
          window.__hjReactionBar?.react?.(msg.id, emoji);
          reactorsDlg.close();
        };
      }
      list.append(row);
    }
    if (!reactorsDlg.open) reactorsDlg.showModal();
  }

  const ACTION_ICONS = {
    Reply: 'M9 17 4 12l5-5M4 12h10.5a5.5 5.5 0 0 1 5.5 5.5V19',
    Copy: 'M9 9h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM5 15H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h9a1 1 0 0 1 1 1v1',
    Pin: 'M8 3h8m-7 0v6l-4 4v2h14v-2l-4-4V3m-3 12v6',
    Unpin: 'M8 3h8m-7 0v6l-4 4v2h14v-2l-4-4V3m-3 12v6',
    Edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
    Delete: 'M4 7h16M9 7V4.5h6V7M9.5 11v6M14.5 11v6M6.5 7l1 12.5A1.5 1.5 0 0 0 9 21h6a1.5 1.5 0 0 0 1.5-1.5L17.5 7'
  };

  function openReactionMenu(article) {
    if (!article || article.classList.contains('chat-system-entry')) return;
    const menu = article.querySelector(':scope > details');
    if (!menu) return;
    const msg = parseMsgState(article);
    const isMine = article.classList.contains('mine');

    rxStack.classList.toggle('is-mine', isMine);
    rxTray.replaceChildren();
    const rxButtons = [...menu.querySelectorAll('button[data-reaction]')];
    rxButtons.forEach((srcBtn, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'haru-rx-emoji-btn';
      b.style.animationDelay = (idx * 16) + 'ms';
      b.setAttribute('aria-pressed', srcBtn.getAttribute('aria-pressed') || 'false');
      b.setAttribute('aria-label', srcBtn.getAttribute('aria-label') || srcBtn.dataset.reaction);
      const sp = document.createElement('span');
      sp.textContent = srcBtn.dataset.reaction;
      b.append(sp);
      b.onclick = () => {
        closeRxDialog();
        srcBtn.click();
      };
      rxTray.append(b);
    });

    const sep = document.createElement('span');
    sep.className = 'haru-rx-sep';
    sep.setAttribute('aria-hidden', 'true');
    const customBtn = document.createElement('button');
    customBtn.type = 'button';
    customBtn.className = 'haru-rx-plus-btn';
    customBtn.setAttribute('aria-label', 'Customize reactions');
    customBtn.title = 'Customize reactions';
    customBtn.append(makeSvg('M12 5v14M5 12h14'));
    customBtn.onclick = () => {
      closeRxDialog();
      openReactionLoadoutStudio(() => openReactionMenu(article));
    };
    rxTray.append(sep, customBtn);

    // Compact preview snippet
    const textPreview = (msg?.text || '').trim();
    const hasPhoto = Boolean(msg?.photos?.length || msg?.file?.type?.startsWith('image/'));
    const hasVoice = Boolean(msg?.file?.type?.startsWith('audio/'));
    const labelText = textPreview
      ? (textPreview.length > 140 ? textPreview.slice(0, 140) + '…' : textPreview)
      : hasPhoto ? 'Shared photo'
      : hasVoice ? 'Voice note'
      : msg?.file?.name ? msg.file.name
      : msg?.call ? 'Call summary' : 'Message';
    rxPreview.textContent = labelText;
    rxPreview.classList.toggle('is-mine', isMine);

    // Action deck (Reply, Copy, Pin/Unpin, Edit, Delete)
    rxActions.replaceChildren();
    const actButtons = [...menu.querySelectorAll('button:not([data-reaction])')];
    for (const srcBtn of actButtons) {
      const label = (srcBtn.textContent || '').trim();
      if (!label) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'haru-rx-act-btn' + (label === 'Delete' ? ' is-tone-delete' : '');
      const icoD = ACTION_ICONS[label] || 'M12 5v14M5 12h14';
      b.append(makeSvg(icoD), Object.assign(document.createElement('span'), { textContent: label }));
      b.onclick = () => {
        closeRxDialog();
        srcBtn.click();
      };
      rxActions.append(b);
    }

    // Position stack cleanly relative to message bubble
    const rect = article.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const stackW = Math.min(342, vw - 24);
    let left = isMine ? (rect.right - stackW) : rect.left;
    left = Math.max(12, Math.min(vw - stackW - 12, left));
    const estH = 220;
    let top = rect.top - 58;
    if (top + estH > vh - 16) top = Math.max(16, vh - estH - 16);
    if (top < 16) top = 16;

    rxStack.style.width = stackW + 'px';
    rxStack.style.left = Math.round(left) + 'px';
    rxStack.style.top = Math.round(top) + 'px';

    liftedArticle = article;
    article.classList.add('is-rx-lifted');
    if (!rxDialog.open) rxDialog.showModal();
  }

  function decorateArticle(article) {
    if (!article || article.tagName !== 'ARTICLE') return;
    if (article.classList.contains('chat-system-entry') || article.classList.contains('pending-message')) return;
    const menu = article.querySelector(':scope > details');
    if (!menu) return;
    const msg = parseMsgState(article);
    const isMine = article.classList.contains('mine');

    // 1. Reaction floating badge
    const rxMap = msg?.reactions || {};
    const rxValues = Object.values(rxMap).filter(Boolean);
    let badge = article.querySelector(':scope > .haru-rx-badge');
    if (rxValues.length) {
      const unique = [...new Set(rxValues)];
      if (!badge) {
        badge = document.createElement('button');
        badge.type = 'button';
        badge.className = 'haru-rx-badge';
        badge.onclick = e => {
          e.stopPropagation();
          openReactorsModal(article);
        };
        article.append(badge);
      }
      const txt = unique.join('') + (rxValues.length > 1 ? ' ' + rxValues.length : '');
      if (badge.textContent !== txt) badge.textContent = txt;
      badge.setAttribute('aria-label', rxValues.length + ' reactions, click to inspect');
      article.classList.add('has-rx-badge');
    } else if (badge) {
      badge.remove();
      article.classList.remove('has-rx-badge');
    }

    // 2. Subtle hover action pill (React + Reply + More) with sticky hover grace window
    if (!article.querySelector(':scope > .haru-msg-hover-bar')) {
      const bar = document.createElement('div');
      bar.className = 'haru-msg-hover-bar' + (isMine ? ' is-mine' : '');
      const reactBtn = document.createElement('button');
      reactBtn.type = 'button';
      reactBtn.setAttribute('aria-label', 'React');
      reactBtn.title = 'React';
      reactBtn.append(makeSvg('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.5 14c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2M9.2 9.8h.01M14.8 9.8h.01'));
      reactBtn.onclick = e => { e.stopPropagation(); openReactionMenu(article); };

      const replyBtn = document.createElement('button');
      replyBtn.type = 'button';
      replyBtn.setAttribute('aria-label', 'Reply');
      replyBtn.title = 'Reply';
      replyBtn.append(makeSvg('M9 17 4 12l5-5M4 12h10.5a5.5 5.5 0 0 1 5.5 5.5V19'));
      replyBtn.onclick = e => {
        e.stopPropagation();
        const r = [...menu.querySelectorAll('button')].find(b => b.textContent.trim() === 'Reply');
        r?.click();
      };

      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.setAttribute('aria-label', 'Message actions');
      moreBtn.title = 'More actions';
      moreBtn.append(makeSvg('M5 12h.01M12 12h.01M19 12h.01'));
      moreBtn.onclick = e => { e.stopPropagation(); openReactionMenu(article); };

      bar.append(reactBtn, replyBtn, moreBtn);
      article.append(bar);
    }

    // 3. Read / Delivered / Sent micro-receipt (latest outgoing message)
    let rcpt = article.querySelector(':scope > .haru-msg-receipt');
    if (isMine && msg && !msg.deleted) {
      const statusTxt = msg.read ? 'Read' : msg.delivered ? 'Delivered' : 'Sent';
      if (!rcpt) {
        rcpt = document.createElement('span');
        rcpt.className = 'haru-msg-receipt';
        article.append(rcpt);
      }
      rcpt.textContent = statusTxt;
      rcpt.dataset.status = statusTxt.toLowerCase();
    } else if (rcpt) {
      rcpt.remove();
    }

    // 4. Bind sticky-hover, contextmenu, double-click, touch long-press once
    if (!article.dataset.haruRxBound) {
      article.dataset.haruRxBound = '1';
      let hoverTimer = null;
      const keepHover = () => {
        clearTimeout(hoverTimer);
        hoverTimer = null;
        if (!article.classList.contains('is-hover-sticky')) {
          for (const prev of messagesEl.querySelectorAll('article.is-hover-sticky')) {
            if (prev !== article) prev.classList.remove('is-hover-sticky');
          }
          article.classList.add('is-hover-sticky');
        }
      };
      const scheduleDropHover = () => {
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => {
          article.classList.remove('is-hover-sticky');
          hoverTimer = null;
        }, 420);
      };
      article.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') keepHover(); });
      article.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') scheduleDropHover(); });
      const hoverBar = article.querySelector(':scope > .haru-msg-hover-bar');
      if (hoverBar) {
        hoverBar.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') keepHover(); });
        hoverBar.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') scheduleDropHover(); });
      }
      article.addEventListener('contextmenu', e => {
        if (e.target.closest('a, input, textarea')) return;
        e.preventDefault();
        openReactionMenu(article);
      });
      article.addEventListener('dblclick', e => {
        if (e.target.closest('button, a, img, audio, video')) return;
        window.__hjDoubleTapReact?.(article);
      });
      let pressTimer = null, startX = 0, startY = 0;
      article.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'touch' || e.target.closest('button, a')) return;
        startX = e.clientX; startY = e.clientY;
        clearTimeout(pressTimer);
        pressTimer = setTimeout(() => {
          pressTimer = null;
          openReactionMenu(article);
        }, 430);
      }, { passive: true });
      const cancelPress = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
      article.addEventListener('pointermove', e => {
        if (pressTimer && Math.hypot(e.clientX - startX, e.clientY - startY) > 14) cancelPress();
      }, { passive: true });
      article.addEventListener('pointerup', cancelPress, { passive: true });
      article.addEventListener('pointercancel', cancelPress, { passive: true });
    }
  }

  function refreshAllReceiptsAndBadges() {
    const articles = [...messagesEl.querySelectorAll('article[data-id]')];
    let lastMine = null;
    for (const a of articles) {
      decorateArticle(a);
      if (a.classList.contains('mine') && !a.classList.contains('chat-system-entry') && !a.classList.contains('pending-message')) {
        lastMine = a;
      }
    }
    for (const a of articles) {
      const r = a.querySelector(':scope > .haru-msg-receipt');
      if (r) r.hidden = a !== lastMine;
    }
  }

  new MutationObserver(() => refreshAllReceiptsAndBadges()).observe(messagesEl, { childList: true, subtree: false });
  messagesEl.addEventListener('hj:message-meta', e => {
    const art = e.target?.closest?.('article');
    if (art) decorateArticle(art);
    refreshAllReceiptsAndBadges();
  });
  document.addEventListener('haru:room-feed', () => requestAnimationFrame(refreshAllReceiptsAndBadges));
  refreshAllReceiptsAndBadges();
})();
