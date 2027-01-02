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
      ['😬', 'grimace awkward'], ['🤨', 'raised eyebrow sus'], ['🥱', 'yawn tired'], ['😡', 'angry mad']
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
  window.__haruEmojiGroups = EMOJI_GROUPS;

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
            <span class="haru-dlg-badge" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4.5 8.5h15a3 3 0 0 1 0 6h-15a3 3 0 0 1 0-6ZM9 11.5h.01M12 11.5h.01M15 11.5h.01M12 17.2v3.3M10.35 18.85h3.3"/></svg></span>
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
            <span class="haru-dlg-badge" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M9.2 10.2h.01M14.8 10.2h.01M8.8 14a4 4 0 0 0 6.4 0"/></svg></span>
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

  // ===== 3. SHARED INSPECTOR MODALS (REACTIONS & GROUP SEEN-BY — WEB + ANDROID) =====
  function parseMsgState(article) {
    if (!article?._state) return null;
    try { return JSON.parse(article._state)?.[0] || null; } catch { return null; }
  }

  function displayNameFor(uname) {
    const room = window.__haruGetRoomState?.()?.latest;
    const conv = window.__haruGetActiveConv?.();
    if (room?.nicknames?.[uname]) return room.nicknames[uname];
    if (typeof window.displayName === 'function') {
      try {
        const d = window.displayName(uname);
        if (d) return d;
      } catch {}
    }
    const found = (conv?.memberDetails || []).find(m => m.username === uname);
    return found?.displayName || uname || 'Member';
  }

  function avatarUrlFor(uname) {
    const room = window.__haruGetRoomState?.()?.latest;
    const rev = room?.profiles?.[uname];
    return /^[a-f0-9]{32}$/.test(rev || '') ? '/api/haru/profile/' + encodeURIComponent(uname) + '?v=' + rev : '';
  }

  function isGroupConv() {
    const conv = window.__haruGetActiveConv?.();
    if (conv?.type) return conv.type === 'group';
    const room = window.__haruGetRoomState?.()?.latest;
    return room?.convType === 'group';
  }

  function getGroupReaders(msg) {
    if (!msg || !msg.readBy || typeof msg.readBy !== 'object') return [];
    const list = [];
    for (const [uname, ts] of Object.entries(msg.readBy)) {
      if (!uname || uname === msg.from || !ts) continue;
      const at = Number(ts) || 0;
      list.push({
        username: uname,
        name: displayNameFor(uname),
        avatar: avatarUrlFor(uname),
        at
      });
    }
    list.sort((a, b) => (b.at - a.at) || a.name.localeCompare(b.name));
    return list;
  }

  function formatSeenTime(ts) {
    if (!ts) return 'Seen';
    const d = new Date(ts);
    if (!Number.isFinite(d.getTime())) return 'Seen';
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (sameDay) return 'Today · ' + timeStr;
    const dayStr = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return dayStr + ' · ' + timeStr;
  }

  function formatSeenParts(ts) {
    if (!ts) return { time: 'Read', day: '' };
    const d = new Date(ts);
    if (!Number.isFinite(d.getTime())) return { time: 'Read', day: '' };
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const day = sameDay
      ? 'Today'
      : d.toDateString() === yest.toDateString()
        ? 'Yesterday'
        : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return { time, day };
  }

  function formatMsgStamp(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    if (!Number.isFinite(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function buildQuotedMessageCard(msg) {
    const card = document.createElement('div');
    card.className = 'haru-insp-quote';
    const sender = msg?.from || '';
    const senderName = sender ? displayNameFor(sender) : 'Message';
    const meta = document.createElement('div');
    meta.className = 'haru-insp-quote-meta';
    const miniAv = document.createElement('span');
    miniAv.className = 'haru-insp-quote-av';
    miniAv.textContent = senderName.charAt(0).toUpperCase();
    const avSrc = sender ? avatarUrlFor(sender) : '';
    if (avSrc) {
      const im = document.createElement('img');
      im.src = avSrc; im.alt = '';
      im.onerror = () => im.remove();
      miniAv.append(im);
    }
    const who = document.createElement('strong');
    who.textContent = senderName;
    meta.append(miniAv, who);
    const stamp = formatMsgStamp(msg?.at);
    if (stamp) {
      const tm = document.createElement('span');
      tm.className = 'haru-insp-quote-time';
      tm.textContent = stamp;
      meta.append(tm);
    }
    const body = document.createElement('p');
    body.className = 'haru-insp-quote-text';
    body.textContent = msgPreviewSnippet(msg);
    card.append(meta, body);
    return card;
  }

  function getMessageReaders(msg) {
    const groupReaders = getGroupReaders(msg);
    if (groupReaders.length) return groupReaders;
    const conv = window.__haruGetActiveConv?.();
    if (!isGroupConv() && msg?.read && conv?.peer && conv.peer !== msg.from) {
      return [{
        username: conv.peer,
        name: displayNameFor(conv.peer),
        avatar: avatarUrlFor(conv.peer),
        at: Number(msg.readAt || msg.at || 0)
      }];
    }
    return [];
  }

  function formatSeenSummary(readers) {
    if (!readers || !readers.length) return '';
    const first = readers[0].name;
    if (readers.length === 1) return 'Seen by ' + first;
    const second = readers[1].name;
    if (readers.length === 2 && (first.length + second.length) <= 24) {
      return 'Seen by ' + first + ', ' + second;
    }
    if (readers.length > 2 && (first.length + second.length) <= 20) {
      return 'Seen by ' + first + ', ' + second + ' +' + (readers.length - 2);
    }
    return 'Seen by ' + first + ' +' + (readers.length - 1);
  }

  function buildInspectorAvatar(uname, dName, src) {
    const av = document.createElement('span');
    av.className = 'haru-insp-av';
    av.textContent = (dName || uname || '?').charAt(0).toUpperCase();
    if (src) {
      const im = document.createElement('img');
      im.src = src; im.alt = '';
      im.onerror = () => im.remove();
      av.append(im);
    }
    return av;
  }

  function msgPreviewSnippet(msg) {
    const textPreview = (msg?.text || '').replace(/\[HJ-ALARM [a-f0-9]{32} \d{13}\][ \t]*/g, '').trim();
    const hasPhoto = Boolean(msg?.photos?.length || msg?.file?.type?.startsWith('image/'));
    const hasVoice = Boolean(msg?.file?.type?.startsWith('audio/'));
    return textPreview
      ? (textPreview.length > 120 ? textPreview.slice(0, 120) + '…' : textPreview)
      : hasPhoto ? (msg?.photos?.length > 1 ? msg.photos.length + ' photos' : 'Shared photo')
      : hasVoice ? 'Voice message'
      : msg?.file?.name ? msg.file.name
      : msg?.call ? 'Call summary' : 'Message';
  }

  // Completely Revamped Reactions Sheet (Works on Web & Android)
  let reactorsDlg = null;
  let reactorsFilter = 'all';
  let reactorsArticle = null;

  function resolveLiveArticle(art) {
    if (!art) return null;
    if (art.isConnected) return art;
    const id = art.dataset?.id;
    if (!id) return null;
    return document.querySelector('#messages article[data-id="' + CSS.escape(id) + '"]');
  }

  function renderReactorsList() {
    if (!reactorsDlg || !reactorsArticle) return;
    reactorsArticle = resolveLiveArticle(reactorsArticle) || reactorsArticle;
    const msg = parseMsgState(reactorsArticle);
    const rxMap = msg?.reactions || {};
    const entries = Object.entries(rxMap).filter(([, em]) => Boolean(em));
    const tabsEl = $('haruReactorsTabs');
    const listEl = $('haruReactorsList');
    const countPill = $('haruReactorsCount');
    const quoteSlot = $('haruReactorsQuote');
    const quickBarEl = $('haruReactorsQuick');
    if (!entries.length) {
      if (reactorsDlg.open) reactorsDlg.close();
      return;
    }

    const counts = new Map();
    for (const [, em] of entries) counts.set(em, (counts.get(em) || 0) + 1);
    const sortedCounts = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    if (reactorsFilter !== 'all' && !counts.has(reactorsFilter)) reactorsFilter = 'all';
    if (countPill) countPill.textContent = String(entries.length);
    if (quoteSlot) quoteSlot.replaceChildren(buildQuotedMessageCard(msg));

    if (tabsEl) {
      tabsEl.replaceChildren();
      const makeTab = (key, label, count, isEmoji) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'haru-insp-tab' + (isEmoji ? ' is-emoji-tab' : '');
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', String(reactorsFilter === key));
        const sp = document.createElement('span');
        sp.className = 'haru-insp-tab-lbl';
        sp.textContent = label;
        const ct = document.createElement('em');
        ct.textContent = String(count);
        b.append(sp, ct);
        b.onclick = () => { reactorsFilter = key; renderReactorsList(); };
        return b;
      };
      tabsEl.append(makeTab('all', 'All', entries.length, false));
      for (const [em, ct] of sortedCounts) {
        tabsEl.append(makeTab(em, em, ct, true));
      }
    }

    const meUser = window.__haruMe?.username || (typeof window.user === 'string' ? window.user : '');
    const myEmoji = meUser ? (rxMap[meUser] || '') : '';
    const shown = reactorsFilter === 'all' ? entries : entries.filter(([, em]) => em === reactorsFilter);
    shown.sort(([a], [b]) => (a === meUser ? -1 : b === meUser ? 1 : displayNameFor(a).localeCompare(displayNameFor(b))));

    listEl.replaceChildren();
    for (const [uname, emoji] of shown) {
      const isMe = uname === meUser;
      const canInspectProfile = !isMe && typeof window.__haruOpenUserProfile === 'function' && uname !== 'preview_bot';
      const row = document.createElement('div');
      row.className = 'haru-insp-row' + (isMe ? ' is-self' : '');

      const lead = document.createElement(canInspectProfile ? 'button' : 'div');
      if (canInspectProfile) {
        lead.type = 'button';
        lead.setAttribute('aria-label', 'View profile of ' + displayNameFor(uname));
        lead.onclick = () => {
          reactorsDlg.close();
          window.__haruOpenUserProfile?.(uname);
        };
      }
      lead.className = 'haru-insp-lead' + (canInspectProfile ? ' is-clickable' : '');

      const dName = displayNameFor(uname);
      const av = buildInspectorAvatar(uname, dName, avatarUrlFor(uname));
      const copy = document.createElement('span');
      copy.className = 'haru-insp-copy';
      const titleLine = document.createElement('span');
      titleLine.className = 'haru-insp-name-line';
      const st = document.createElement('strong');
      st.textContent = dName;
      titleLine.append(st);
      if (isMe) {
        const tag = document.createElement('span');
        tag.className = 'haru-insp-you';
        tag.textContent = 'You';
        titleLine.append(tag);
      }
      const sm = document.createElement('small');
      sm.textContent = '@' + uname;
      copy.append(titleLine, sm);
      lead.append(av, copy);

      const right = document.createElement('span');
      right.className = 'haru-insp-right';
      if (isMe) {
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'haru-insp-rm-btn';
        rmBtn.setAttribute('aria-label', 'Remove your reaction');
        rmBtn.title = 'Remove reaction';
        rmBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg><span>Remove</span>';
        rmBtn.onclick = e => {
          e.stopPropagation();
          window.__hjReactionBar?.react?.(msg.id, emoji);
          if (entries.length <= 1) reactorsDlg.close();
          else setTimeout(renderReactorsList, 180);
        };
        right.append(rmBtn);
      }
      const emTile = document.createElement('span');
      emTile.className = 'haru-reactor-tile' + (isMe ? ' is-self' : '');
      emTile.textContent = emoji;
      right.append(emTile);

      row.append(lead, right);
      listEl.append(row);
    }

    if (quickBarEl && msg?.id) {
      const loadout = (window.__hjReactionBar?.get?.() || ['❤️', '🥹', '😂', '😮', '😢', '👍']).slice(0, 6);
      quickBarEl.replaceChildren();
      for (const em of loadout) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'haru-insp-qbtn';
        b.setAttribute('aria-pressed', String(myEmoji === em));
        b.setAttribute('aria-label', myEmoji === em ? ('Remove ' + em) : ('React with ' + em));
        b.textContent = em;
        b.onclick = () => {
          window.__hjReactionBar?.react?.(msg.id, em);
          setTimeout(renderReactorsList, 180);
        };
        quickBarEl.append(b);
      }
    }
  }

  function openReactorsModal(article, initialEmoji = 'all') {
    const msg = parseMsgState(article);
    const rxMap = msg?.reactions || {};
    const entries = Object.entries(rxMap).filter(([, em]) => Boolean(em));
    if (!entries.length) return;
    reactorsArticle = article;
    reactorsFilter = initialEmoji || 'all';
    if (!reactorsDlg) {
      reactorsDlg = document.createElement('dialog');
      reactorsDlg.id = 'haruWebReactorsDlg';
      reactorsDlg.className = 'haru-dialog haru-insp-dlg haru-sheet-dlg';
      reactorsDlg.setAttribute('aria-labelledby', 'haruReactorsTitle');
      reactorsDlg.innerHTML = `
        <span class="haru-sheet-grab" aria-hidden="true"></span>
        <div class="haru-insp-head">
          <div class="haru-insp-head-title">
            <h2 id="haruReactorsTitle">Reactions</h2>
            <span id="haruReactorsCount" class="haru-insp-metric">0</span>
          </div>
          <button type="button" class="haru-icon-btn is-tonal" data-close-rx-people aria-label="Close"><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
        </div>
        <div class="haru-insp-body">
          <div id="haruReactorsQuote"></div>
          <div id="haruReactorsTabs" class="haru-insp-tabs" role="tablist" aria-label="Filter reactions"></div>
          <div id="haruReactorsList" class="haru-insp-list is-grouped"></div>
        </div>
        <div class="haru-insp-quickfoot">
          <span class="haru-insp-quick-lbl">Your reaction</span>
          <div id="haruReactorsQuick" class="haru-insp-quick-bar" role="group" aria-label="Switch your reaction"></div>
        </div>`;
      reactorsDlg.addEventListener('click', e => { if (e.target === reactorsDlg) reactorsDlg.close(); });
      reactorsDlg.querySelector('[data-close-rx-people]').onclick = () => reactorsDlg.close();
      document.body.append(reactorsDlg);
    }
    renderReactorsList();
    if (!reactorsDlg.open) reactorsDlg.showModal();
  }
  window.__haruOpenReactorsModal = openReactorsModal;

  // Completely Revamped Seen-By Activity Sheet (Works on Web & Android, Group & DM)
  let seenByDlg = null;
  let seenByArticle = null;
  let seenByFilter = 'all';

  function renderSeenBySheet() {
    if (!seenByDlg || !seenByArticle) return;
    seenByArticle = resolveLiveArticle(seenByArticle) || seenByArticle;
    const msg = parseMsgState(seenByArticle);
    if (!msg) return;

    const readers = getMessageReaders(msg);
    const room = window.__haruGetRoomState?.()?.latest;
    const conv = window.__haruGetActiveConv?.();
    const rawMembers = isGroupConv()
      ? (room?.members || conv?.members || [])
      : (conv?.peer ? [conv.peer] : []);
    const allMembers = [...new Set(rawMembers)].filter(u => u && u !== msg.from);
    const seenSet = new Set(readers.map(r => r.username));
    const unseen = allMembers.filter(u => !seenSet.has(u));
    const totalPeers = Math.max(allMembers.length, readers.length);
    const pct = totalPeers ? Math.min(100, Math.round((readers.length / totalPeers) * 100)) : 0;

    if (seenByFilter === 'seen' && !readers.length) seenByFilter = 'all';
    if (seenByFilter === 'waiting' && !unseen.length) seenByFilter = 'all';

    const ratioEl = $('haruSeenByRatio');
    if (ratioEl) ratioEl.textContent = totalPeers ? (readers.length + ' / ' + totalPeers) : String(readers.length);

    const heroEl = $('haruSeenHero');
    if (heroEl) {
      heroEl.replaceChildren();
      const top = document.createElement('div');
      top.className = 'haru-seen-hero-top';

      const stackWrap = document.createElement('div');
      stackWrap.className = 'haru-seen-hero-left';
      if (readers.length) {
        const stack = document.createElement('span');
        stack.className = 'haru-seen-hero-stack';
        stack.setAttribute('aria-hidden', 'true');
        for (const r of readers.slice(0, 5)) {
          const chip = document.createElement('span');
          chip.className = 'haru-seen-hero-av';
          chip.textContent = (r.name || '?').charAt(0).toUpperCase();
          if (r.avatar) {
            const im = document.createElement('img');
            im.src = r.avatar; im.alt = '';
            im.onerror = () => im.remove();
            chip.append(im);
          }
          stack.append(chip);
        }
        if (readers.length > 5) {
          const more = document.createElement('span');
          more.className = 'haru-seen-hero-av is-more';
          more.textContent = '+' + (readers.length - 5);
          stack.append(more);
        }
        stackWrap.append(stack);
      }
      const copy = document.createElement('div');
      copy.className = 'haru-seen-hero-copy';
      const title = document.createElement('strong');
      title.textContent = !readers.length
        ? 'Waiting to be read'
        : totalPeers > 0 && readers.length >= totalPeers
          ? (totalPeers === 1 ? 'Read by ' + readers[0].name : 'Seen by everyone')
          : ('Seen by ' + readers.length + ' of ' + totalPeers);
      const sub = document.createElement('small');
      sub.textContent = !unseen.length && readers.length
        ? 'All recipients have viewed this message'
        : unseen.length === 1
          ? '1 member hasn’t opened it yet'
          : unseen.length > 1
            ? (unseen.length + ' members haven’t opened it yet')
            : 'Delivered to conversation';
      copy.append(title, sub);
      stackWrap.append(copy);

      const pctPill = document.createElement('span');
      pctPill.className = 'haru-seen-pct' + (pct === 100 ? ' is-full' : '');
      pctPill.textContent = pct + '%';
      top.append(stackWrap, pctPill);

      const bar = document.createElement('div');
      bar.className = 'haru-seen-progress';
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(pct));
      const fill = document.createElement('span');
      fill.className = 'haru-seen-progress-fill';
      fill.style.width = pct + '%';
      bar.append(fill);

      heroEl.append(top, bar);
    }

    const quoteSlot = $('haruSeenByQuote');
    if (quoteSlot) quoteSlot.replaceChildren(buildQuotedMessageCard(msg));

    const segEl = $('haruSeenSeg');
    if (segEl) {
      const showSeg = readers.length > 0 && unseen.length > 0;
      segEl.hidden = !showSeg;
      if (showSeg) {
        segEl.replaceChildren();
        const mkSeg = (key, label, count) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'haru-seen-seg-btn';
          b.setAttribute('role', 'tab');
          b.setAttribute('aria-selected', String(seenByFilter === key));
          const lbl = document.createElement('span');
          lbl.textContent = label;
          const cnt = document.createElement('em');
          cnt.textContent = String(count);
          b.append(lbl, cnt);
          b.onclick = () => { seenByFilter = key; renderSeenBySheet(); };
          return b;
        };
        segEl.append(
          mkSeg('all', 'All', readers.length + unseen.length),
          mkSeg('seen', 'Seen', readers.length),
          mkSeg('waiting', 'Waiting', unseen.length)
        );
      }
    }

    const meUser = window.__haruMe?.username || '';
    const contentEl = $('haruSeenSections');
    contentEl.replaceChildren();

    const makeMemberRow = (uObj, isRead) => {
      const canInspect = uObj.username !== meUser && typeof window.__haruOpenUserProfile === 'function' && uObj.username !== 'preview_bot';
      const row = document.createElement('div');
      row.className = 'haru-insp-row' + (isRead ? ' is-read' : ' is-unseen');

      const lead = document.createElement(canInspect ? 'button' : 'div');
      if (canInspect) {
        lead.type = 'button';
        lead.setAttribute('aria-label', 'View profile of ' + uObj.name);
        lead.onclick = () => {
          seenByDlg.close();
          window.__haruOpenUserProfile?.(uObj.username);
        };
      }
      lead.className = 'haru-insp-lead' + (canInspect ? ' is-clickable' : '');

      const avWrap = document.createElement('span');
      avWrap.className = 'haru-insp-av-wrap';
      avWrap.append(buildInspectorAvatar(uObj.username, uObj.name, uObj.avatar));
      if (isRead) {
        const chk = document.createElement('span');
        chk.className = 'haru-insp-av-check';
        chk.setAttribute('aria-hidden', 'true');
        chk.innerHTML = '<svg viewBox="0 0 16 16"><path d="M3.2 8.4 6.2 11.4 12.8 4.8"/></svg>';
        avWrap.append(chk);
      }

      const copy = document.createElement('span');
      copy.className = 'haru-insp-copy';
      const st = document.createElement('strong');
      st.textContent = uObj.name;
      const sm = document.createElement('small');
      sm.textContent = '@' + uObj.username;
      copy.append(st, sm);
      lead.append(avWrap, copy);

      const right = document.createElement('span');
      right.className = 'haru-seen-meta-col' + (isRead ? '' : ' is-waiting');
      if (isRead) {
        const parts = formatSeenParts(uObj.at);
        const topLine = document.createElement('span');
        topLine.className = 'haru-seen-time-main';
        topLine.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2.5 12.5 4.2 4.2L15 8.4"/><path d="m9.5 12.5 4.2 4.2L22 8.4"/></svg>';
        const tSpan = document.createElement('span');
        tSpan.textContent = parts.time;
        topLine.append(tSpan);
        right.append(topLine);
        if (parts.day) {
          const dayEl = document.createElement('small');
          dayEl.className = 'haru-seen-time-day';
          dayEl.textContent = parts.day;
          right.append(dayEl);
        }
      } else {
        const pill = document.createElement('span');
        pill.className = 'haru-seen-wait-pill';
        pill.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg><span>Delivered</span>';
        right.append(pill);
      }

      row.append(lead, right);
      return row;
    };

    const showRead = seenByFilter === 'all' || seenByFilter === 'seen';
    const showWaiting = seenByFilter === 'all' || seenByFilter === 'waiting';

    if (showRead) {
      const sec = document.createElement('section');
      sec.className = 'haru-seen-group';
      if (seenByFilter === 'all' && unseen.length) {
        const hd = document.createElement('div');
        hd.className = 'haru-seen-sec-head';
        hd.innerHTML = '<span>Read</span><span class="haru-count-chip">' + readers.length + '</span>';
        sec.append(hd);
      }
      const list = document.createElement('div');
      list.className = 'haru-insp-list is-grouped';
      if (!readers.length) {
        const empty = document.createElement('div');
        empty.className = 'haru-insp-empty';
        empty.textContent = 'No one has read this message yet.';
        list.append(empty);
      } else {
        for (const r of readers) list.append(makeMemberRow(r, true));
      }
      sec.append(list);
      contentEl.append(sec);
    }

    if (showWaiting && unseen.length) {
      const sec = document.createElement('section');
      sec.className = 'haru-seen-group';
      if (seenByFilter === 'all') {
        const hd = document.createElement('div');
        hd.className = 'haru-seen-sec-head';
        hd.innerHTML = '<span>Waiting</span><span class="haru-count-chip">' + unseen.length + '</span>';
        sec.append(hd);
      }
      const list = document.createElement('div');
      list.className = 'haru-insp-list is-grouped';
      for (const uname of unseen) {
        list.append(makeMemberRow({ username: uname, name: displayNameFor(uname), avatar: avatarUrlFor(uname), at: 0 }, false));
      }
      sec.append(list);
      contentEl.append(sec);
    }
  }

  function openSeenByModal(article) {
    const msg = parseMsgState(article);
    if (!msg) return;
    seenByArticle = article;
    seenByFilter = 'all';

    if (!seenByDlg) {
      seenByDlg = document.createElement('dialog');
      seenByDlg.id = 'haruSeenByDlg';
      seenByDlg.className = 'haru-dialog haru-insp-dlg haru-sheet-dlg';
      seenByDlg.setAttribute('aria-labelledby', 'haruSeenByTitle');
      seenByDlg.innerHTML = `
        <span class="haru-sheet-grab" aria-hidden="true"></span>
        <div class="haru-insp-head">
          <div class="haru-insp-head-title">
            <h2 id="haruSeenByTitle">Seen by</h2>
            <span id="haruSeenByRatio" class="haru-insp-metric">0 / 0</span>
          </div>
          <button type="button" class="haru-icon-btn is-tonal" data-close-seen aria-label="Close"><svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17"/></svg></button>
        </div>
        <div class="haru-insp-body">
          <div id="haruSeenHero" class="haru-seen-hero"></div>
          <div id="haruSeenByQuote"></div>
          <div id="haruSeenSeg" class="haru-seen-seg" role="tablist" aria-label="Filter read status" hidden></div>
          <div id="haruSeenSections" class="haru-seen-sections"></div>
        </div>`;
      seenByDlg.addEventListener('click', e => { if (e.target === seenByDlg) seenByDlg.close(); });
      seenByDlg.querySelector('[data-close-seen]').onclick = () => seenByDlg.close();
      document.body.append(seenByDlg);
    }

    renderSeenBySheet();
    if (!seenByDlg.open) seenByDlg.showModal();
  }
  window.__haruOpenSeenByModal = openSeenByModal;
  window.__haruGetGroupReaders = getGroupReaders;
  window.__haruFormatSeenSummary = formatSeenSummary;

  // ===== 3.5 CHAT PROFILE PEEK POPOVER (Tap chat avatar or sender name — Web & Android!) =====
  (() => {
    const msgBox = $('messages');
    const histBox = $('history');
    if (!msgBox) return;
    let peekEl = null;
    let currentAnchor = null;
    let currentUser = '';

    function closePeek() {
      if (!peekEl || peekEl.hidden) return;
      peekEl.hidden = true;
      peekEl.classList.remove('is-open');
      currentAnchor = null;
      currentUser = '';
    }

    function ensurePeek() {
      if (peekEl) return peekEl;
      peekEl = document.createElement('div');
      peekEl.id = 'haruChatProfilePeek';
      peekEl.className = 'haru-profile-peek';
      peekEl.setAttribute('role', 'dialog');
      peekEl.setAttribute('aria-label', 'Member preview');
      peekEl.hidden = true;
      peekEl.innerHTML = `
        <div class="haru-peek-head">
          <span class="haru-peek-av" aria-hidden="true">
            <span class="haru-peek-init"></span>
            <img class="haru-peek-img" alt="" hidden>
          </span>
          <div class="haru-peek-copy">
            <div class="haru-peek-name-row">
              <strong class="haru-peek-name"></strong>
              <span class="haru-peek-pill" hidden></span>
            </div>
            <small class="haru-peek-handle"></small>
            <p class="haru-peek-meta" hidden></p>
          </div>
        </div>
        <div class="haru-peek-acts">
          <button type="button" class="haru-peek-btn is-primary" data-peek-action="profile">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>
            <span>View profile</span>
          </button>
          <button type="button" class="haru-peek-btn" data-peek-action="dm" hidden>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8.5 8.5 0 0 1-12.5 7.5L3 21l1.5-5.5A8.5 8.5 0 1 1 21 12Z"/></svg>
            <span>Message</span>
          </button>
        </div>`;
      peekEl.querySelector('[data-peek-action="profile"]').onclick = () => {
        const uname = currentUser;
        closePeek();
        if (uname) void window.__haruOpenUserProfile?.(uname);
      };
      peekEl.querySelector('[data-peek-action="dm"]').onclick = () => {
        const uname = currentUser;
        closePeek();
        if (uname) void window.__haruStartDmWith?.(uname);
      };
      document.body.append(peekEl);
      return peekEl;
    }

    function openPeek(username, anchorEl) {
      const uname = String(username || '').trim();
      if (!uname || !anchorEl) return;
      if (peekEl && !peekEl.hidden && currentUser === uname && currentAnchor === anchorEl) {
        closePeek();
        return;
      }
      const el = ensurePeek();
      currentUser = uname;
      currentAnchor = anchorEl;
      const info = window.__haruLookupUser?.(uname) || {
        username: uname,
        displayName: uname,
        avatarUrl: '',
        tagline: '',
        role: '',
        online: false,
        isSelf: false,
        canMessage: false
      };
      const nameEl = el.querySelector('.haru-peek-name');
      const pillEl = el.querySelector('.haru-peek-pill');
      const handleEl = el.querySelector('.haru-peek-handle');
      const metaEl = el.querySelector('.haru-peek-meta');
      const initEl = el.querySelector('.haru-peek-init');
      const imgEl = el.querySelector('.haru-peek-img');
      const dmBtn = el.querySelector('[data-peek-action="dm"]');

      nameEl.textContent = info.displayName || uname;
      handleEl.textContent = '@' + uname;
      initEl.textContent = (info.displayName || uname).charAt(0).toUpperCase();
      if (info.isSelf) {
        pillEl.textContent = 'You';
        pillEl.hidden = false;
      } else if (info.role === 'admin') {
        pillEl.textContent = 'Admin';
        pillEl.hidden = false;
      } else {
        pillEl.hidden = true;
      }
      const metaText = info.tagline || (info.online ? 'Online now' : '');
      metaEl.textContent = metaText;
      metaEl.hidden = !metaText;
      metaEl.classList.toggle('is-online', !info.tagline && Boolean(info.online));

      if (info.avatarUrl) {
        imgEl.hidden = true;
        imgEl.onload = () => { imgEl.hidden = false; };
        imgEl.onerror = () => { imgEl.hidden = true; };
        imgEl.src = info.avatarUrl;
      } else {
        imgEl.hidden = true;
        imgEl.removeAttribute('src');
      }
      dmBtn.hidden = !info.canMessage;

      el.hidden = false;
      el.classList.remove('is-open');
      // Position anchored beside/above the tapped avatar or name, clamped safely to viewport
      const rect = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pw = Math.min(256, vw - 24);
      el.style.width = pw + 'px';
      const ph = el.offsetHeight || 128;
      let left = rect.left;
      if (rect.left > vw * 0.55) left = rect.right - pw;
      left = Math.max(12, Math.min(vw - pw - 12, left));
      let top = rect.top - ph - 10;
      if (top < 12) top = Math.min(vh - ph - 12, rect.bottom + 8);
      top = Math.max(12, top);
      el.style.left = Math.round(left) + 'px';
      el.style.top = Math.round(top) + 'px';
      void el.offsetWidth;
      el.classList.add('is-open');
    }

    function triggerFromEvent(e) {
      const target = e.target?.closest?.('[data-profile-user]');
      if (!target || !msgBox.contains(target)) return false;
      const uname = target.dataset.profileUser;
      if (!uname) return false;
      e.preventDefault();
      e.stopPropagation();
      openPeek(uname, target);
      return true;
    }

    msgBox.addEventListener('click', e => { triggerFromEvent(e); }, true);
    msgBox.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      triggerFromEvent(e);
    });
    document.addEventListener('pointerdown', e => {
      if (!peekEl || peekEl.hidden) return;
      if (peekEl.contains(e.target) || e.target?.closest?.('[data-profile-user]')) return;
      closePeek();
    }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closePeek(); });
    histBox?.addEventListener('scroll', closePeek, { passive: true });
    window.addEventListener('resize', closePeek);
    document.addEventListener('haru:conversation-changed', closePeek);
    window.__haruCloseProfilePeek = closePeek;
  })();

  // ===== 4. WEB NATIVE-GRADE FLOATING REACTION SYSTEM (!window.HJApp ONLY) =====
  if (window.HJApp || window.__haruWebRxInit) return;
  window.__haruWebRxInit = true;
  window.__hjLiveMessageMeta = true;
  document.body.classList.add('haru-web-rx');

  const messagesEl = $('messages');
  if (!messagesEl) return;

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

  const ACTION_ICONS = {
    Reply: 'M9 17 4 12l5-5M4 12h10.5a5.5 5.5 0 0 1 5.5 5.5V19',
    Copy: 'M9 9h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM5 15H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h9a1 1 0 0 1 1 1v1',
    Pin: 'M8 3h8m-7 0v6l-4 4v2h14v-2l-4-4V3m-3 12v6',
    Unpin: 'M8 3h8m-7 0v6l-4 4v2h14v-2l-4-4V3m-3 12v6',
    Edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
    Delete: 'M4 7h16M9 7V4.5h6V7M9.5 11v6M14.5 11v6M6.5 7l1 12.5A1.5 1.5 0 0 0 9 21h6a1.5 1.5 0 0 0 1.5-1.5L17.5 7',
    SeenBy: 'M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z'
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
    rxPreview.textContent = msgPreviewSnippet(msg);
    rxPreview.classList.toggle('is-mine', isMine);

    // Action deck (Reply, Copy, Pin/Unpin, Seen by [group], Edit, Delete)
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
    if (msg && !msg.deleted) {
      const readers = getMessageReaders(msg);
      if (readers.length || isMine) {
        const seenAct = document.createElement('button');
        seenAct.type = 'button';
        seenAct.className = 'haru-rx-act-btn';
        seenAct.append(
          makeSvg(ACTION_ICONS.SeenBy),
          Object.assign(document.createElement('span'), { textContent: isGroupConv() ? ('Seen (' + readers.length + ')') : (readers.length ? 'Seen' : 'Receipts') })
        );
        seenAct.onclick = () => {
          closeRxDialog();
          openSeenByModal(article);
        };
        rxActions.append(seenAct);
      }
    }

    // Position stack cleanly relative to message bubble
    const rect = article.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const stackW = Math.min(346, vw - 24);
    let left = isMine ? (rect.right - stackW) : rect.left;
    left = Math.max(12, Math.min(vw - stackW - 12, left));
    const estH = 235;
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

  function renderGroupedRxBadge(article, rxMap) {
    const entries = Object.entries(rxMap || {}).filter(([, em]) => Boolean(em));
    let badge = article.querySelector(':scope > .haru-rx-badge');
    if (!entries.length) {
      if (badge) badge.remove();
      article.classList.remove('has-rx-badge');
      return;
    }
    const meUser = window.__haruMe?.username || '';
    const counts = new Map();
    for (const [u, em] of entries) {
      const cur = counts.get(em) || { count: 0, mine: false };
      cur.count += 1;
      if (u === meUser) cur.mine = true;
      counts.set(em, cur);
    }
    const sig = [...counts.entries()].map(([em, info]) => em + ':' + info.count + (info.mine ? '*' : '')).join('|');
    if (!badge) {
      badge = document.createElement('div');
      badge.className = 'haru-rx-badge';
      badge.setAttribute('role', 'group');
      article.append(badge);
    }
    if (badge.dataset.rxSig !== sig) {
      badge.dataset.rxSig = sig;
      badge.replaceChildren();
      for (const [em, info] of counts.entries()) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'haru-rx-chip' + (info.mine ? ' is-mine' : '');
        chip.setAttribute('aria-label', info.count + ' reacted with ' + em + ', click to inspect');
        const eSpan = document.createElement('span');
        eSpan.textContent = em;
        chip.append(eSpan);
        if (info.count > 1) {
          const cSpan = document.createElement('em');
          cSpan.textContent = String(info.count);
          chip.append(cSpan);
        }
        chip.onclick = e => {
          e.stopPropagation();
          openReactorsModal(article, counts.size > 1 ? em : 'all');
        };
        badge.append(chip);
      }
    }
    article.classList.add('has-rx-badge');
  }

  function decorateArticle(article) {
    if (!article || article.tagName !== 'ARTICLE') return;
    if (article.classList.contains('chat-system-entry') || article.classList.contains('pending-message')) return;
    const menu = article.querySelector(':scope > details');
    if (!menu) return;
    const msg = parseMsgState(article);
    const isMine = article.classList.contains('mine');

    // 1. Revamped grouped reaction pill chips
    renderGroupedRxBadge(article, msg?.reactions);

    // 2. Revamped hover action pill (Quick 3 emojis on wide desktop + React + Reply + More)
    const quickBar = (window.__hjReactionBar?.get?.() || ['❤️', '😂', '👍']).slice(0, 3);
    const quickSig = quickBar.join(',');
    let bar = article.querySelector(':scope > .haru-msg-hover-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'haru-msg-hover-bar' + (isMine ? ' is-mine' : '');
      const quickWrap = document.createElement('span');
      quickWrap.className = 'haru-hover-quick';
      const sep = document.createElement('span');
      sep.className = 'haru-hover-sep';
      sep.setAttribute('aria-hidden', 'true');

      const reactBtn = document.createElement('button');
      reactBtn.type = 'button';
      reactBtn.setAttribute('aria-label', 'More reactions');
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

      bar.append(quickWrap, sep, reactBtn, replyBtn, moreBtn);
      article.append(bar);
    }
    const qWrap = bar.querySelector('.haru-hover-quick');
    if (qWrap && qWrap.dataset.qSig !== quickSig) {
      qWrap.dataset.qSig = quickSig;
      qWrap.replaceChildren();
      for (const em of quickBar) {
        const qb = document.createElement('button');
        qb.type = 'button';
        qb.className = 'haru-hover-em';
        qb.textContent = em;
        qb.title = 'React ' + em;
        qb.setAttribute('aria-label', 'React with ' + em);
        qb.onclick = e => {
          e.stopPropagation();
          const m = parseMsgState(article);
          if (m?.id && window.__hjReactionBar?.react) window.__hjReactionBar.react(m.id, em);
          else menu.querySelector('button[data-reaction="' + CSS.escape(em) + '"]')?.click();
        };
        qWrap.append(qb);
      }
    }

    // 3. DM Read / Delivered / Sent micro-receipt (tappable to inspect receipt; group seen-by handled below)
    let rcpt = article.querySelector(':scope > .haru-msg-receipt');
    if (isMine && msg && !msg.deleted) {
      const statusTxt = msg.read ? 'Seen' : msg.delivered ? 'Delivered' : 'Sent';
      if (!rcpt) {
        rcpt = document.createElement('button');
        rcpt.type = 'button';
        rcpt.className = 'haru-msg-receipt';
        rcpt.setAttribute('aria-haspopup', 'dialog');
        rcpt.onclick = e => {
          e.stopPropagation();
          openSeenByModal(article);
        };
        article.append(rcpt);
      }
      rcpt.textContent = statusTxt;
      rcpt.dataset.status = statusTxt.toLowerCase();
      rcpt.title = statusTxt + ' · Click to view read details';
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
        }, 440);
      };
      article.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') keepHover(); });
      article.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') scheduleDropHover(); });
      const hoverBar = article.querySelector(':scope > .haru-msg-hover-bar');
      if (hoverBar) {
        hoverBar.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') keepHover(); });
        hoverBar.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') scheduleDropHover(); });
      }
      article.addEventListener('contextmenu', e => {
        if (e.target.closest('a, input, textarea, [data-profile-user]')) return;
        e.preventDefault();
        openReactionMenu(article);
      });
      article.addEventListener('dblclick', e => {
        if (e.target.closest('button, a, img, audio, video, [data-profile-user]')) return;
        window.__hjDoubleTapReact?.(article);
      });
      let pressTimer = null, startX = 0, startY = 0;
      article.addEventListener('pointerdown', e => {
        if (e.pointerType !== 'touch' || e.target.closest('button, a, [data-profile-user]')) return;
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

  function renderSeenByTrigger(article, readers) {
    let btn = article.querySelector(':scope > .haru-msg-seen-btn');
    if (!readers || !readers.length) {
      if (btn) btn.remove();
      article.classList.remove('has-seen-by');
      return;
    }
    const sig = readers.map(r => r.username + ':' + r.name + ':' + (r.avatar ? '1' : '0')).join('|');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'haru-msg-seen-btn';
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.onclick = e => {
        e.stopPropagation();
        openSeenByModal(article);
      };
      article.append(btn);
    }
    if (btn.dataset.seenSig !== sig) {
      btn.dataset.seenSig = sig;
      btn.replaceChildren();
      const stack = document.createElement('span');
      stack.className = 'haru-seen-avatars';
      stack.setAttribute('aria-hidden', 'true');
      for (const r of readers.slice(0, 3)) {
        const av = document.createElement('span');
        av.className = 'haru-seen-mini-av';
        av.textContent = (r.name || '?').charAt(0).toUpperCase();
        if (r.avatar) {
          const im = document.createElement('img');
          im.src = r.avatar; im.alt = '';
          im.onerror = () => im.remove();
          av.append(im);
        }
        stack.append(av);
      }
      const txt = document.createElement('span');
      txt.className = 'haru-seen-label';
      txt.textContent = formatSeenSummary(readers);
      btn.append(stack, txt);
      btn.setAttribute('aria-label', txt.textContent + '. Click to view details');
    }
    article.classList.add('has-seen-by');
  }

  function refreshAllReceiptsAndBadges() {
    const articles = [...messagesEl.querySelectorAll('article[data-id]')];
    const groupMode = isGroupConv();
    let lastMine = null;
    for (const a of articles) {
      decorateArticle(a);
      if (a.classList.contains('mine') && !a.classList.contains('chat-system-entry') && !a.classList.contains('pending-message')) {
        lastMine = a;
      }
    }
    if (groupMode) {
      // Compute latest read frontier per member so every reader appears once on the furthest message they've seen
      const meUser = window.__haruMe?.username || '';
      const latestIndexByReader = new Map();
      const readersByIndex = new Map();
      articles.forEach((a, idx) => {
        if (a.classList.contains('chat-system-entry') || a.classList.contains('pending-message')) return;
        const msg = parseMsgState(a);
        if (!msg || msg.deleted) return;
        const readers = getGroupReaders(msg).filter(r => r.username !== meUser);
        if (!readers.length) return;
        readersByIndex.set(idx, readers);
        for (const r of readers) {
          latestIndexByReader.set(r.username, idx);
        }
      });
      articles.forEach((a, idx) => {
        const allForMsg = readersByIndex.get(idx) || [];
        const frontierReaders = allForMsg.filter(r => latestIndexByReader.get(r.username) === idx);
        renderSeenByTrigger(a, frontierReaders);
        const rcpt = a.querySelector(':scope > .haru-msg-receipt');
        if (rcpt) {
          // Only show Delivered/Sent on the latest outgoing message if nobody has seen it yet
          rcpt.hidden = (a !== lastMine) || frontierReaders.length > 0;
        }
      });
    } else {
      for (const a of articles) {
        renderSeenByTrigger(a, null);
        const r = a.querySelector(':scope > .haru-msg-receipt');
        if (r) r.hidden = a !== lastMine;
      }
    }
    if (reactorsDlg?.open) renderReactorsList();
    if (seenByDlg?.open) renderSeenBySheet();
  }

  new MutationObserver(() => refreshAllReceiptsAndBadges()).observe(messagesEl, { childList: true, subtree: false });
  messagesEl.addEventListener('hj:message-meta', e => {
    const art = e.target?.closest?.('article');
    if (art) decorateArticle(art);
    refreshAllReceiptsAndBadges();
  });
  document.addEventListener('haru:room-feed', () => requestAnimationFrame(refreshAllReceiptsAndBadges));
  document.addEventListener('hj:reaction-bar', () => requestAnimationFrame(refreshAllReceiptsAndBadges));
  refreshAllReceiptsAndBadges();
})();
