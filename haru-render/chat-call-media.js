 // Shared screen-share quality tier & audio controller (144p-720p standard; 144p-1440p for admin & admin-granted users).
(() => {
 const PRESETS = [
  { height: 144,  width: 256,  label: '144p',  tag: 'Ultra-low', maxBitrate: 300000,  fps: 15, hdOnly: false },
  { height: 240,  width: 426,  label: '240p',  tag: 'Low data',  maxBitrate: 550000,  fps: 20, hdOnly: false },
  { height: 360,  width: 640,  label: '360p',  tag: 'Compact',   maxBitrate: 1000000, fps: 24, hdOnly: false },
  { height: 480,  width: 854,  label: '480p',  tag: 'SD',        maxBitrate: 1600000, fps: 30, hdOnly: false },
  { height: 720,  width: 1280, label: '720p',  tag: 'HD',        maxBitrate: 3200000, fps: 30, hdOnly: false },
  { height: 1080, width: 1920, label: '1080p', tag: 'Full HD',   maxBitrate: 6200000, fps: 60, hdOnly: true  },
  { height: 1440, width: 2560, label: '1440p', tag: 'Quad HD',   maxBitrate: 9500000, fps: 60, hdOnly: true  }
 ];
 const STORAGE_KEY = 'haru-screen-share-height';
 const STORAGE_AUDIO_KEY = 'haru-screen-share-audio';
 let serverPolicy = null;
 let selectedHeight = 720;
 let shareAudio = true;
 try {
  const saved = Number(localStorage.getItem(STORAGE_KEY));
  if (PRESETS.some(p => p.height === saved)) selectedHeight = saved;
  const savedAudio = localStorage.getItem(STORAGE_AUDIO_KEY);
  if (savedAudio === '0' || savedAudio === 'false') shareAudio = false;
 } catch {}

 function canShareAudio() {
  if (window.__hjNativeScreenShare) return window.__hjNativeScreenAudio === true;
  return Boolean(navigator.mediaDevices?.getDisplayMedia);
 }
 function getShareAudio() {
  return canShareAudio() && shareAudio;
 }
 function setShareAudio(enabled) {
  shareAudio = Boolean(enabled);
  try { localStorage.setItem(STORAGE_AUDIO_KEY, shareAudio ? '1' : '0'); } catch {}
  document.dispatchEvent(new CustomEvent('haru:screen-audio-changed', {
   detail: { enabled: getShareAudio() }
  }));
  return getShareAudio();
 }
 function buildAudioConstraints() {
  if (!getShareAudio()) return false;
  return {
   echoCancellation: false,
   noiseSuppression: false,
   autoGainControl: false,
   suppressLocalAudioPlayback: false,
   channelCount: { ideal: 2 },
   sampleRate: { ideal: 48000 }
  };
 }

 function canHd1440() {
  const me = window.__haruMe;
  if (me?.role === 'admin' || me?.hdScreen1440 === true) return true;
  if (serverPolicy && typeof serverPolicy.hdScreen1440 === 'boolean') return serverPolicy.hdScreen1440;
  return false;
 }
 function maxHeight() {
  return canHd1440() ? 1440 : 720;
 }
 function clampHeight(raw) {
  const cap = maxHeight();
  const num = Number(raw);
  const allowed = PRESETS.filter(p => p.height <= cap);
  const exact = allowed.find(p => p.height === num);
  if (exact) return exact.height;
  return allowed[allowed.length - 1]?.height || 720;
 }
 function getHeight() {
  const clamped = clampHeight(selectedHeight);
  if (clamped !== selectedHeight) selectedHeight = clamped;
  return clamped;
 }
 function getPreset(raw) {
  const h = clampHeight(raw ?? getHeight());
  return PRESETS.find(p => p.height === h) || PRESETS[4];
 }
 function setHeight(raw) {
  const next = clampHeight(raw);
  selectedHeight = next;
  try { localStorage.setItem(STORAGE_KEY, String(next)); } catch {}
  document.dispatchEvent(new CustomEvent('haru:screen-quality-changed', {
   detail: { height: next, maxHeight: maxHeight(), preset: getPreset(next) }
  }));
  return next;
 }
 function setServerPolicy(p) {
  if (!p || typeof p !== 'object') return;
  serverPolicy = {
   hdScreen1440: Boolean(p.hdScreen1440),
   maxHeight: p.hdScreen1440 ? 1440 : 720
  };
  const before = selectedHeight;
  const clamped = clampHeight(selectedHeight);
  if (clamped !== before) {
   selectedHeight = clamped;
   try { localStorage.setItem(STORAGE_KEY, String(clamped)); } catch {}
  }
  document.dispatchEvent(new CustomEvent('haru:screen-quality-changed', {
   detail: { height: clamped, maxHeight: maxHeight(), preset: getPreset(clamped), policyChanged: true }
  }));
 }
 function buildConstraints(raw) {
  const p = getPreset(raw);
  return {
   width: { ideal: p.width, max: p.width },
   height: { ideal: p.height, max: p.height },
   frameRate: { ideal: p.fps, max: p.fps },
   cursor: 'always'
  };
 }
 async function applyLiveTrack(track, raw) {
  if (!track || typeof track.applyConstraints !== 'function') return null;
  const p = getPreset(raw);
  try {
   await track.applyConstraints({
    width: { ideal: p.width, max: p.width },
    height: { ideal: p.height, max: p.height },
    frameRate: { ideal: p.fps, max: p.fps }
   });
  } catch {
   try {
    await track.applyConstraints({ height: { ideal: p.height, max: p.height } });
   } catch {}
  }
  try { return track.getSettings?.() || null; } catch { return null; }
 }
 function formatBitrate(bps) {
  const n = Number(bps) || 0;
  if (n >= 1000000) {
   const mb = n / 1000000;
   return (Number.isInteger(mb) ? mb.toFixed(0) : mb.toFixed(1)) + ' Mbps';
  }
  return Math.round(n / 1000) + ' kbps';
 }
 function createPopover({ host, isSharing, hasLiveAudio, isLiveAudioMuted, onStart, onChangeLive, onToggleAudio, onStop }) {
  const pop = document.createElement('div');
  pop.className = 'haru-sq-pop';
  pop.setAttribute('role', 'region');
  pop.setAttribute('aria-label', 'Stream settings');
  pop.hidden = true;
  pop.innerHTML = `
   <div class="haru-sq-head">
    <div class="haru-sq-title">
     <span class="haru-sq-ico" aria-hidden="true">
      <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="13" rx="2.5"/><path d="M8 20h8M12 17v3"/></svg>
     </span>
     <div class="haru-sq-title-copy">
      <strong>Stream settings</strong>
      <span class="haru-sq-cap">Up to 720p</span>
     </div>
    </div>
    <button type="button" class="haru-sq-close" aria-label="Close stream settings">
     <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>
    </button>
   </div>
   <div class="haru-sq-specs" aria-live="polite">
    <div class="haru-sq-spec">
     <small>Resolution</small>
     <strong data-sq-spec="res">1280 × 720</strong>
    </div>
    <span class="haru-sq-spec-sep" aria-hidden="true"></span>
    <div class="haru-sq-spec">
     <small>Frame rate</small>
     <strong data-sq-spec="fps">30 fps</strong>
    </div>
    <span class="haru-sq-spec-sep" aria-hidden="true"></span>
    <div class="haru-sq-spec">
     <small>Target rate</small>
     <strong data-sq-spec="rate">3.2 Mbps</strong>
    </div>
   </div>
   <div class="haru-sq-section">
    <div class="haru-sq-sec-head">
     <span>Standard</span>
     <small>144p – 720p</small>
    </div>
    <div class="haru-sq-rail" role="radiogroup" aria-label="Standard resolutions"></div>
   </div>
   <div class="haru-sq-section">
    <div class="haru-sq-sec-head">
     <span>High definition</span>
     <small class="haru-sq-hd-tag">Admin grant</small>
    </div>
    <div class="haru-sq-hd-grid" role="radiogroup" aria-label="High definition resolutions"></div>
   </div>
   <button type="button" class="haru-sq-audio-row" role="switch" aria-checked="true">
    <span class="haru-sq-audio-ico" aria-hidden="true">
     <svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14"/></svg>
    </span>
    <span class="haru-sq-audio-copy">
     <strong>Share audio</strong>
     <small class="haru-sq-audio-sub">Include tab or system sound</small>
    </span>
    <span class="haru-sq-switch" aria-hidden="true"></span>
   </button>
   <p class="haru-sq-note"></p>
   <div class="haru-sq-foot">
    <button type="button" class="haru-sq-stop" hidden>Stop sharing</button>
    <button type="button" class="haru-sq-go">
     <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2.5"/><path d="M12 13V8m0 0-2.5 2.5M12 8l2.5 2.5M8 20h8"/></svg>
     <span class="haru-sq-go-lbl">Start sharing</span>
    </button>
   </div>`;
  host.append(pop);
  const capEl = pop.querySelector('.haru-sq-cap');
  const specRes = pop.querySelector('[data-sq-spec="res"]');
  const specFps = pop.querySelector('[data-sq-spec="fps"]');
  const specRate = pop.querySelector('[data-sq-spec="rate"]');
  const railEl = pop.querySelector('.haru-sq-rail');
  const hdGridEl = pop.querySelector('.haru-sq-hd-grid');
  const hdTagEl = pop.querySelector('.haru-sq-hd-tag');
  const audioRow = pop.querySelector('.haru-sq-audio-row');
  const audioSub = pop.querySelector('.haru-sq-audio-sub');
  const noteEl = pop.querySelector('.haru-sq-note');
  const goBtn = pop.querySelector('.haru-sq-go');
  const goLbl = pop.querySelector('.haru-sq-go-lbl');
  const stopBtn = pop.querySelector('.haru-sq-stop');
  pop.querySelector('.haru-sq-close').onclick = () => { pop.hidden = true; };

  function render() {
   const hd = canHd1440();
   const cur = getHeight();
   const curPreset = getPreset(cur);
   const sharing = Boolean(isSharing());
   const audioCapable = canShareAudio();
   const liveHasAud = Boolean(sharing && hasLiveAudio?.());
   const liveAudMuted = Boolean(isLiveAudioMuted?.());
   capEl.textContent = sharing ? ('Live · ' + curPreset.label) : (hd ? 'Up to 1440p' : 'Up to 720p');
   capEl.classList.toggle('is-hd', hd);
   capEl.classList.toggle('is-live', sharing);
   if (specRes) specRes.textContent = curPreset.width + ' × ' + curPreset.height;
   if (specFps) specFps.textContent = curPreset.fps + ' fps';
   if (specRate) specRate.textContent = formatBitrate(curPreset.maxBitrate);
   if (hdTagEl) {
    hdTagEl.textContent = hd ? 'Unlocked' : 'Admin grant';
    hdTagEl.classList.toggle('is-unlocked', hd);
   }

   railEl.replaceChildren();
   hdGridEl.replaceChildren();
   for (const p of PRESETS) {
    const locked = Boolean(p.hdOnly && !hd);
    const active = p.height === cur;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(active));
    btn.disabled = locked;
    if (!p.hdOnly) {
     btn.className = 'haru-sq-pill';
     btn.innerHTML = `<span class="haru-sq-pill-res">${p.label}</span><small>${p.fps}fps</small>`;
     railEl.append(btn);
    } else {
     btn.className = 'haru-sq-hd-card' + (locked ? ' is-locked' : '');
     const statusIco = locked
      ? '<svg class="haru-sq-hd-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
      : (active
        ? '<svg class="haru-sq-hd-ico is-check" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.2 4.2L19 7"/></svg>'
        : '<span class="haru-sq-hd-dot" aria-hidden="true"></span>');
     btn.innerHTML = `<span class="haru-sq-hd-top"><strong>${p.label}</strong>${statusIco}</span><small>${p.tag} · ${p.fps} fps</small>`;
     hdGridEl.append(btn);
    }
    btn.onclick = () => {
     if (locked) return;
     setHeight(p.height);
     render();
     if (isSharing()) {
      onChangeLive?.(p.height);
     }
    };
   }
   if (audioRow) {
    const checked = sharing ? (liveHasAud && !liveAudMuted) : getShareAudio();
    const disabled = !audioCapable || (sharing && !liveHasAud);
    audioRow.disabled = disabled;
    audioRow.classList.toggle('is-disabled', disabled);
    audioRow.setAttribute('aria-checked', String(Boolean(checked)));
    if (audioSub) {
     const rateTxt = hd ? '256 kbps stereo' : '128 kbps';
     const isNative = Boolean(window.__hjNativeScreenShare);
     audioSub.textContent = !audioCapable
      ? (isNative ? 'Update Haru app (Android 10+) to share device audio' : 'Desktop browsers only · Android 10+ app supported')
      : sharing
       ? (liveHasAud
         ? (liveAudMuted
           ? (isNative ? 'Phone audio muted · tap to unmute' : 'Screen audio muted · tap to unmute')
           : ((isNative ? 'Sharing phone audio · ' : 'Sharing screen audio · ') + rateTxt))
         : (isNative ? 'No phone audio · re-share with Share audio on' : 'No audio track selected · re-share with audio'))
       : (checked
         ? ((isNative ? 'Include phone media & game sound · ' : 'Include tab or system sound · ') + rateTxt)
         : 'Video only · screen audio off');
    }
   }
   noteEl.textContent = sharing
    ? 'Switching resolution updates your active stream immediately.'
    : (hd ? '' : 'Ask an admin to unlock 1080p & 1440p streaming.');
   noteEl.hidden = !noteEl.textContent;
   stopBtn.hidden = !sharing;
   goBtn.hidden = sharing;
   if (goLbl) {
    goLbl.textContent = 'Start sharing · ' + curPreset.label + (getShareAudio() ? ' + Audio' : '');
   }
  }

  if (audioRow) {
   audioRow.onclick = () => {
    if (audioRow.disabled) return;
    if (isSharing()) {
     const nextOn = Boolean(isLiveAudioMuted?.());
     onToggleAudio?.(nextOn);
     render();
    } else {
     setShareAudio(!getShareAudio());
     render();
    }
   };
  }
  goBtn.onclick = () => {
   pop.hidden = true;
   onStart?.(getHeight(), getShareAudio());
  };
  stopBtn.onclick = () => {
   pop.hidden = true;
   onStop?.();
  };
  document.addEventListener('haru:screen-quality-changed', () => { if (!pop.hidden) render(); });
  document.addEventListener('haru:screen-audio-changed', () => { if (!pop.hidden) render(); });
  document.addEventListener('haru:me-updated', () => { if (!pop.hidden) render(); });
  document.addEventListener('haru:screen-tier', () => { if (!pop.hidden) render(); });

  return {
   el: pop,
   render,
   refresh: render,
   isOpen: () => !pop.hidden,
   open() { render(); pop.hidden = false; },
   close() { pop.hidden = true; },
   toggle() { if (pop.hidden) { render(); pop.hidden = false; } else pop.hidden = true; }
  };
 }

 window.__haruScreenQuality = {
  presets: () => PRESETS.map(p => ({ ...p, locked: Boolean(p.hdOnly && !canHd1440()) })),
  canHd1440,
  maxHeight,
  clampHeight,
  get: getHeight,
  getHeight,
  preset: getPreset,
  getPreset,
  set: setHeight,
  setHeight,
  canShareAudio,
  getShareAudio,
  setShareAudio,
  maxScreenAudioKbps: () => (canHd1440() ? 256 : 128),
  audioConstraints: buildAudioConstraints,
  setServerPolicy,
  constraints: buildConstraints,
  applyLiveTrack,
  createPopover
 };

 // Shared Web Audio Mixer: blends microphone + screen-share audio into one WebRTC track
 // without dropping mic mute/PTT control or renegotiating peers.
 function createAudioMixer() {
  let ctx = null, dest = null, micSrc = null, micGain = null, screenSrc = null, screenGain = null;
  let rawMicTrack = null, screenTrack = null, micMuted = false, screenMuted = false;

  function ensureCtx() {
   const Ctx = window.AudioContext || window.webkitAudioContext;
   if (!Ctx) return null;
   if (!ctx) ctx = new Ctx({ latencyHint: 'interactive' });
   if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
   if (!dest) {
    dest = ctx.createMediaStreamDestination();
    try {
     dest.channelCount = 2;
     dest.channelCountMode = 'explicit';
     dest.channelInterpretation = 'speakers';
    } catch {}
   }
   return ctx;
  }
  function disconnectMic() {
   try { micSrc?.disconnect(); } catch {}
   try { micGain?.disconnect(); } catch {}
   micSrc = null; micGain = null;
  }
  function disconnectScreen() {
   try { screenSrc?.disconnect(); } catch {}
   try { screenGain?.disconnect(); } catch {}
   screenSrc = null; screenGain = null;
  }
  function wireMic(track) {
   disconnectMic();
   rawMicTrack = track || null;
   if (!ctx || !dest || !rawMicTrack || rawMicTrack.readyState !== 'live') return;
   rawMicTrack.enabled = true;
   micSrc = ctx.createMediaStreamSource(new MediaStream([rawMicTrack]));
   micGain = ctx.createGain();
   micGain.gain.value = micMuted ? 0 : 1;
   micSrc.connect(micGain).connect(dest);
  }
  function attach(micTrack, scrAudioTrack, opts = {}) {
   detach(false);
   rawMicTrack = micTrack || null;
   micMuted = Boolean(opts.micMuted);
   screenMuted = Boolean(opts.screenMuted);
   if (!scrAudioTrack || scrAudioTrack.readyState !== 'live') {
    screenTrack = null;
    return { track: rawMicTrack, mixed: false };
   }
   const ac = ensureCtx();
   if (!ac || !dest) {
    screenTrack = null;
    return { track: rawMicTrack, mixed: false };
   }
   screenTrack = scrAudioTrack;
   if (rawMicTrack && rawMicTrack.readyState === 'live') wireMic(rawMicTrack);
   screenSrc = ac.createMediaStreamSource(new MediaStream([screenTrack]));
   screenGain = ac.createGain();
   screenGain.gain.value = screenMuted ? 0 : 0.92;
   screenSrc.connect(screenGain).connect(dest);
   const outTrack = dest.stream.getAudioTracks()[0] || null;
   if (outTrack) { try { if ('contentHint' in outTrack) outTrack.contentHint = 'music'; } catch {} }
   return { track: outTrack || rawMicTrack, mixed: Boolean(outTrack) };
  }
  function setMicMuted(muted) {
   micMuted = Boolean(muted);
   if (micGain && ctx) {
    try { micGain.gain.setTargetAtTime(micMuted ? 0 : 1, ctx.currentTime, 0.012); }
    catch { micGain.gain.value = micMuted ? 0 : 1; }
   }
  }
  function setScreenMuted(muted) {
   screenMuted = Boolean(muted);
   if (screenGain && ctx) {
    try { screenGain.gain.setTargetAtTime(screenMuted ? 0 : 0.92, ctx.currentTime, 0.015); }
    catch { screenGain.gain.value = screenMuted ? 0 : 0.92; }
   }
  }
  function replaceMic(nextMicTrack, mutedNow) {
   if (typeof mutedNow === 'boolean') micMuted = mutedNow;
   if (!isActive()) { rawMicTrack = nextMicTrack || null; return null; }
   wireMic(nextMicTrack);
   return dest?.stream?.getAudioTracks?.()[0] || null;
  }
  function isActive() {
   return Boolean(ctx && dest && screenTrack && screenTrack.readyState === 'live');
  }
  function track() {
   return isActive() ? (dest?.stream?.getAudioTracks?.()[0] || null) : null;
  }
  function detach(stopScreen = false) {
   const prevMic = rawMicTrack;
   const prevScreen = screenTrack;
   disconnectMic();
   disconnectScreen();
   screenTrack = null;
   if (stopScreen && prevScreen) { try { prevScreen.stop(); } catch {} }
   if (ctx) { try { void ctx.close().catch(() => {}); } catch {} ctx = null; }
   dest = null;
   return prevMic;
  }
  return {
   attach,
   setMicMuted,
   setScreenMuted,
   replaceMic,
   isActive,
   isScreenMuted: () => screenMuted,
   track,
   detach
  };
 }
 window.__haruAudioMixer = { create: createAudioMixer };

 // Native Android MediaProjection PCM16 -> live Web Audio MediaStreamTrack bridge (stereo 48 kHz)
 function createNativePcmSource() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  let ctx = null, dest = null, gain = null, keepAlive = null, nextTime = 0, closed = false;
  try {
   ctx = new Ctx({ sampleRate: 48000, latencyHint: 'interactive' });
   if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
   dest = ctx.createMediaStreamDestination();
   try {
    dest.channelCount = 2;
    dest.channelCountMode = 'explicit';
    dest.channelInterpretation = 'speakers';
   } catch {}
   gain = ctx.createGain();
   gain.gain.value = 1;
   gain.connect(dest);
   if (typeof ctx.createConstantSource === 'function') {
    keepAlive = ctx.createConstantSource();
    keepAlive.offset.value = 0;
    keepAlive.connect(dest);
    keepAlive.start();
   }
  } catch {
   try { ctx?.close?.(); } catch {}
   return null;
  }
  const track = dest.stream.getAudioTracks()[0] || null;
  if (!track) {
   try { ctx.close(); } catch {}
   return null;
  }
  try { if ('contentHint' in track) track.contentHint = 'music'; } catch {}
  function pushPcm16(base64, sampleRate = 48000, channels = 2) {
   if (closed || !ctx || !gain || !base64) return;
   if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
   try {
    const bin = atob(base64);
    const ch = channels === 1 ? 1 : 2;
    const bytesPerFrame = ch * 2;
    const frames = Math.floor(bin.length / bytesPerFrame);
    if (frames <= 0) return;
    const bytes = new Uint8Array(frames * bytesPerFrame);
    for (let i = 0; i < bytes.length; i++) bytes[i] = bin.charCodeAt(i);
    const view = new DataView(bytes.buffer);
    const buf = ctx.createBuffer(ch, frames, sampleRate || 48000);
    if (ch === 2) {
     const left = buf.getChannelData(0);
     const right = buf.getChannelData(1);
     for (let i = 0; i < frames; i++) {
      left[i] = view.getInt16(i * 4, true) / 32768;
      right[i] = view.getInt16(i * 4 + 2, true) / 32768;
     }
    } else {
     const mono = buf.getChannelData(0);
     for (let i = 0; i < frames; i++) {
      mono[i] = view.getInt16(i * 2, true) / 32768;
     }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(gain);
    const now = ctx.currentTime;
    if (!nextTime || nextTime < now + 0.012 || nextTime > now + 0.35) {
     nextTime = now + 0.045;
    }
    src.start(nextTime);
    nextTime += buf.duration;
   } catch {}
  }
  function stop() {
   if (closed) return;
   closed = true;
   try { keepAlive?.stop?.(); } catch {}
   try { keepAlive?.disconnect?.(); } catch {}
   try { gain?.disconnect?.(); } catch {}
   try { track.stop(); } catch {}
   try { void ctx?.close?.().catch(() => {}); } catch {}
   ctx = null; dest = null; gain = null; keepAlive = null;
  }
  return { track, pushPcm16, stop };
 }
 window.__haruNativePcmSource = { create: createNativePcmSource };

 // YouTube / Cinema-grade True Fullscreen Player Controller (shared by 1-on-1 DM & Group Voice stages)
 const ICON_FS_ENTER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
 const ICON_FS_EXIT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
 const ICON_VOL_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14"/></svg>';
 const ICON_VOL_LOW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>';
 const ICON_VOL_MUTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6m0-6 6 6"/></svg>';
 const ICON_FIT_CONTAIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h3v6H7zM14 9h3v6h-3z" opacity=".45"/></svg>';
 const ICON_FIT_COVER = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 9.5 6 12l2 2.5M16 9.5l2 2.5-2 2.5"/></svg>';
 const ICON_PIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="14" rx="2.2"/><rect x="12" y="10.5" width="7.2" height="5.2" rx="1.2" fill="currentColor" stroke="none"/></svg>';

 function getFullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
 }

 function attachCinemaPlayer({
  container,
  video,
  extraToggleBtn = null,
  getTitle = () => '',
  getIsSharing = () => false,
  getCanVolume = () => false,
  getVolume = () => 100,
  getMuted = () => false,
  onVolume = null,
  onToggleMute = null
 }) {
  if (!container) return null;
  let bar = container.querySelector('.haru-player-bar');
  if (!bar) {
   bar = document.createElement('div');
   bar.className = 'haru-player-bar';
   bar.setAttribute('role', 'toolbar');
   bar.setAttribute('aria-label', 'Stream player controls');
   bar.innerHTML = `
    <div class="haru-player-left">
     <span class="haru-player-live">LIVE</span>
     <span class="haru-player-title"></span>
     <div class="haru-player-vol" hidden>
      <button type="button" class="haru-player-btn is-mute" aria-label="Mute stream audio" title="Mute stream">${ICON_VOL_ON}</button>
      <input type="range" class="haru-player-slider" min="0" max="100" step="1" value="100" aria-label="Stream volume">
      <span class="haru-player-vol-pct">100%</span>
     </div>
    </div>
    <div class="haru-player-right">
     <button type="button" class="haru-player-btn is-fit" aria-label="Fill screen" title="Switch Fit / Fill" aria-pressed="false">
      <span class="haru-player-ico">${ICON_FIT_CONTAIN}</span>
      <span class="haru-player-lbl">Fit</span>
     </button>
     <button type="button" class="haru-player-btn is-pip" hidden aria-label="Picture in Picture" title="Picture-in-Picture" aria-pressed="false">
      ${ICON_PIP}
     </button>
     <button type="button" class="haru-player-btn is-fs" aria-label="Full screen" title="Full screen (F)" aria-pressed="false">
      ${ICON_FS_ENTER}
     </button>
    </div>`;
   container.append(bar);
  }
  const liveTag = bar.querySelector('.haru-player-live');
  const titleEl = bar.querySelector('.haru-player-title');
  const volWrap = bar.querySelector('.haru-player-vol');
  const muteBtn = bar.querySelector('.haru-player-btn.is-mute');
  const volSlider = bar.querySelector('.haru-player-slider');
  const volPct = bar.querySelector('.haru-player-vol-pct');
  const fitBtn = bar.querySelector('.haru-player-btn.is-fit');
  const fitIco = fitBtn?.querySelector('.haru-player-ico');
  const fitLbl = fitBtn?.querySelector('.haru-player-lbl');
  const pipBtn = bar.querySelector('.haru-player-btn.is-pip');
  const fsBtn = bar.querySelector('.haru-player-btn.is-fs');

  let idleTimer = 0;
  let hoveringControls = false;
  let draggingVol = false;
  let wasFullscreen = false;
  let lastExitAt = 0;
  let fitMode = 'contain';

  function isFullscreen() {
   return getFullscreenElement() === container || container.classList.contains('is-expanded');
  }

  function clearIdleTimer() {
   clearTimeout(idleTimer);
   idleTimer = 0;
  }

  function scheduleIdle(ms) {
   clearIdleTimer();
   if (hoveringControls || draggingVol || container.hidden) return;
   const delay = typeof ms === 'number' ? ms : (isFullscreen() ? 2400 : 2100);
   idleTimer = setTimeout(() => {
    if (!hoveringControls && !draggingVol && !container.hidden) {
     container.classList.add('is-hud-idle');
    }
   }, delay);
  }

  function wakeHud(ms) {
   container.classList.remove('is-hud-idle');
   scheduleIdle(ms);
  }

  function peek() {
   if (container.hidden) return;
   container.classList.remove('is-hud-idle');
   scheduleIdle(3800);
  }

  function syncFsButtons() {
   const fs = isFullscreen();
   container.classList.toggle('is-fullscreen', fs);
   if (wasFullscreen && !fs) {
    lastExitAt = Date.now();
   }
   wasFullscreen = fs;
   const icon = fs ? ICON_FS_EXIT : ICON_FS_ENTER;
   const label = fs ? 'Exit full screen' : 'Full screen';
   const tip = fs ? 'Exit full screen (F)' : 'Full screen (F)';
   if (fsBtn) {
    fsBtn.innerHTML = icon;
    fsBtn.setAttribute('aria-label', label);
    fsBtn.setAttribute('aria-pressed', String(fs));
    fsBtn.title = tip;
   }
   if (extraToggleBtn) {
    extraToggleBtn.innerHTML = icon;
    extraToggleBtn.setAttribute('aria-label', label);
    extraToggleBtn.setAttribute('aria-pressed', String(fs));
    extraToggleBtn.title = tip;
   }
  }

  function sync() {
   syncFsButtons();
   const sharing = Boolean(getIsSharing?.());
   const title = String(getTitle?.() || '').trim();
   if (liveTag) liveTag.hidden = !sharing;
   if (titleEl) {
    titleEl.textContent = title;
    titleEl.hidden = !title;
   }
   const canVol = Boolean(getCanVolume?.());
   if (volWrap) {
    volWrap.hidden = !canVol;
    if (canVol) {
     const muted = Boolean(getMuted?.());
     const vol = Math.max(0, Math.min(100, Math.round(Number(getVolume?.()) || 0)));
     const effective = muted ? 0 : vol;
     if (volSlider && !draggingVol && document.activeElement !== volSlider) {
      volSlider.value = String(effective);
     }
     if (volSlider) volSlider.style.setProperty('--vol-pct', effective + '%');
     if (volPct) volPct.textContent = muted ? 'Muted' : (vol + '%');
     if (muteBtn) {
      muteBtn.innerHTML = (muted || vol === 0) ? ICON_VOL_MUTE : (vol < 50 ? ICON_VOL_LOW : ICON_VOL_ON);
      muteBtn.setAttribute('aria-pressed', String(muted));
      muteBtn.setAttribute('aria-label', muted ? 'Unmute stream audio' : 'Mute stream audio');
      muteBtn.title = muted ? 'Unmute' : 'Mute';
     }
    }
   }
   if (fitBtn) {
    const isCover = fitMode === 'cover';
    container.dataset.fit = fitMode;
    fitBtn.setAttribute('aria-pressed', String(isCover));
    fitBtn.setAttribute('aria-label', isCover ? 'Fit to screen' : 'Fill screen');
    fitBtn.title = isCover ? 'Fit whole screen (no crop)' : 'Fill screen';
    if (fitIco) fitIco.innerHTML = isCover ? ICON_FIT_COVER : ICON_FIT_CONTAIN;
    if (fitLbl) fitLbl.textContent = isCover ? 'Fill' : 'Fit';
   }
   if (pipBtn) {
    const pipSupported = !window.__hjNativeScreenShare
     && Boolean(document.pictureInPictureEnabled)
     && typeof video?.requestPictureInPicture === 'function'
     && Boolean(video?.srcObject);
    pipBtn.hidden = !pipSupported;
    if (pipSupported) {
     const activePip = document.pictureInPictureElement === video;
     pipBtn.setAttribute('aria-pressed', String(activePip));
     pipBtn.title = activePip ? 'Exit Picture-in-Picture' : 'Picture-in-Picture';
    }
   }
  }

  async function enter() {
   if (container.hidden) return;
   wakeHud(2600);
   if (typeof container.requestFullscreen === 'function') {
    try {
     await container.requestFullscreen();
     sync();
     return;
    } catch {}
   } else if (typeof container.webkitRequestFullscreen === 'function') {
    try {
     container.webkitRequestFullscreen();
     sync();
     return;
    } catch {}
   }
   container.classList.add('is-expanded');
   sync();
  }

  async function exit() {
   const activeNow = isFullscreen();
   if (activeNow) lastExitAt = Date.now();
   container.classList.remove('is-expanded', 'is-fullscreen', 'is-hud-idle');
   clearIdleTimer();
   if (getFullscreenElement() === container) {
    try {
     if (typeof document.exitFullscreen === 'function') await document.exitFullscreen();
     else if (typeof document.webkitExitFullscreen === 'function') document.webkitExitFullscreen();
    } catch {}
   }
   sync();
  }

  function toggle() {
   if (isFullscreen()) void exit();
   else void enter();
  }

  function reset() {
   clearIdleTimer();
   hoveringControls = false;
   draggingVol = false;
   fitMode = 'contain';
   container.dataset.fit = 'contain';
   container.classList.remove('is-hud-idle');
   if (isFullscreen()) void exit();
   if (video && document.pictureInPictureElement === video && typeof document.exitPictureInPicture === 'function') {
    void document.exitPictureInPicture().catch(() => {});
   }
  }

  if (fsBtn) fsBtn.onclick = e => { e.stopPropagation(); toggle(); };
  if (extraToggleBtn) extraToggleBtn.onclick = e => { e.stopPropagation(); toggle(); };
  if (fitBtn) {
   fitBtn.onclick = e => {
    e.stopPropagation();
    fitMode = fitMode === 'cover' ? 'contain' : 'cover';
    sync();
    wakeHud(2200);
   };
  }
  if (pipBtn) {
   pipBtn.onclick = async e => {
    e.stopPropagation();
    if (!video || !video.srcObject) return;
    try {
     if (document.pictureInPictureElement === video) {
      await document.exitPictureInPicture();
     } else {
      if (isFullscreen()) await exit();
      await video.requestPictureInPicture();
     }
    } catch {}
    sync();
   };
  }
  if (muteBtn) {
   muteBtn.onclick = e => {
    e.stopPropagation();
    onToggleMute?.();
    sync();
    wakeHud(2200);
   };
  }
  if (volSlider) {
   volSlider.addEventListener('pointerdown', () => { draggingVol = true; clearIdleTimer(); });
   const finishDrag = () => {
    if (!draggingVol) return;
    draggingVol = false;
    onVolume?.(Math.max(0, Math.min(100, Number(volSlider.value) || 0)), true);
    scheduleIdle();
   };
   volSlider.addEventListener('pointerup', finishDrag);
   volSlider.addEventListener('pointercancel', finishDrag);
   volSlider.addEventListener('change', finishDrag);
   volSlider.addEventListener('input', () => {
    const val = Math.max(0, Math.min(100, Number(volSlider.value) || 0));
    volSlider.style.setProperty('--vol-pct', val + '%');
    if (volPct) volPct.textContent = val + '%';
    onVolume?.(val, false);
    clearIdleTimer();
   });
  }

  function isControlTarget(target) {
   return Boolean(target?.closest?.('.haru-player-bar,.vs-spot-bar,.call-share-banner,.call-self,.haru-sq-pop,button,input,select'));
  }

  container.addEventListener('pointermove', e => {
   if (e.pointerType === 'touch') return;
   hoveringControls = isControlTarget(e.target);
   if (hoveringControls) {
    container.classList.remove('is-hud-idle');
    clearIdleTimer();
   } else {
    wakeHud();
   }
  });
  container.addEventListener('pointerleave', () => {
   hoveringControls = false;
   if (!draggingVol && !isFullscreen()) scheduleIdle(700);
  });
  container.addEventListener('pointerdown', e => {
   if (isControlTarget(e.target)) {
    hoveringControls = true;
    container.classList.remove('is-hud-idle');
    clearIdleTimer();
    return;
   }
   if (e.pointerType === 'touch') {
    if (container.classList.contains('is-hud-idle')) wakeHud(3000);
    else { clearIdleTimer(); container.classList.add('is-hud-idle'); }
   } else {
    wakeHud();
   }
  });
  if (video) {
   video.addEventListener('dblclick', e => {
    if (isControlTarget(e.target)) return;
    e.preventDefault();
    toggle();
   });
   video.addEventListener('enterpictureinpicture', sync);
   video.addEventListener('leavepictureinpicture', sync);
  }
  const onFsChange = () => {
   sync();
   if (isFullscreen()) wakeHud(2500);
   else {
    container.classList.remove('is-hud-idle');
    scheduleIdle(2000);
   }
  };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);

  return {
   bar,
   sync,
   peek,
   wakeHud,
   enter,
   exit,
   toggle,
   reset,
   isFullscreen,
   lastExitAt: () => lastExitAt
  };
 }

 window.__haruCinemaPlayer = { attach: attachCinemaPlayer };
})();

// The existing audio peer also carries one optional video track in each direction.
window.__hjCallMedia = ({sheet, control, bridge, callId, partner, onCamera, onScreenAudio, onToggleScreenAudio, getScreenAudioState, getPartnerVolume, isPartnerMuted, onPartnerVolume, onTogglePartnerMute}) => {
 const SQ = window.__haruScreenQuality;
 const stage=sheet.querySelector('.call-video-stage');
 const remote=stage.querySelector('.call-remote-video');
 const placeholder=stage.querySelector('.call-video-placeholder');
 const preview=stage.querySelector('.call-self');
 const self=preview.querySelector('video');
 const banner=sheet.querySelector('.call-share-banner');
 const note=sheet.querySelector('.call-media-status');
 const topPill=sheet.querySelector('.call-top-pill');
 const stripTitle=document.querySelector('.call-strip-copy strong');
 const camera=control('camera'), share=control('share'), flip=control('flip-camera');
 let liveQBtn = banner?.querySelector('.haru-sq-live-btn');
 if (banner && !liveQBtn) {
  liveQBtn = document.createElement('button');
  liveQBtn.type = 'button';
  liveQBtn.className = 'haru-sq-live-btn';
  liveQBtn.setAttribute('aria-label', 'Change screen share quality');
  liveQBtn.hidden = true;
  banner.querySelector('[data-call="stop-share"]')?.before(liveQBtn);
 }
 let dmFsTopBtn = banner?.querySelector('.haru-dm-fs-btn');
 if (banner && !dmFsTopBtn) {
  dmFsTopBtn = document.createElement('button');
  dmFsTopBtn.type = 'button';
  dmFsTopBtn.className = 'haru-dm-fs-btn';
  dmFsTopBtn.setAttribute('aria-label', 'Full screen');
  dmFsTopBtn.title = 'Full screen (F)';
  dmFsTopBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  banner.append(dmFsTopBtn);
 }
 let rtc,sender,channel,remoteStream,localStream,projection,remoteMode='off',mode='off';
 let facing='user', supported=false, ready=false, busy=false, checking=true, checkTimer;
 let pipCorner='br', pipPositioned=false, stageWasVisible=false;
 const cinemaPlayer = window.__haruCinemaPlayer?.attach?.({
  container: stage,
  video: remote,
  extraToggleBtn: dmFsTopBtn,
  getTitle: () => {
   const localShare = mode === 'screen';
   const remoteShare = remoteMode === 'screen';
   const audState = localShare ? (getScreenAudioState?.() || {active:false, muted:false}) : {active:false, muted:false};
   const audSuffix = audState.active ? (audState.muted ? ' · Audio muted' : ' · Audio') : '';
   if (localShare) return 'You · Screen · ' + (SQ?.preset()?.label || '720p') + audSuffix;
   if (remoteShare) return partner() + ' · Screen share';
   if (remoteMode === 'camera') return partner() + ' · Camera';
   return '';
  },
  getIsSharing: () => mode === 'screen' || remoteMode === 'screen',
  getCanVolume: () => mode !== 'screen' && remoteMode !== 'off' && Boolean(remoteStream),
  getVolume: () => getPartnerVolume?.() ?? 100,
  getMuted: () => Boolean(isPartnerMuted?.()),
  onVolume: (val, commit) => onPartnerVolume?.(val, commit),
  onToggleMute: () => onTogglePartnerMute?.()
 });
 const qPop = SQ?.createPopover({
  host: sheet.querySelector('.call-actions') || sheet,
  isSharing: () => mode === 'screen',
  hasLiveAudio: () => Boolean(getScreenAudioState?.().active),
  isLiveAudioMuted: () => Boolean(getScreenAudioState?.().muted),
  onStart: () => void change('screen', false, true),
  onChangeLive: h => void applyLiveShareQuality(h),
  onToggleAudio: enabled => {
   onToggleScreenAudio?.(enabled);
   if (projection && window.__hjNativeScreenShare) {
    void bridge('callShareAudio', { callId: projection.callId, enabled: Boolean(enabled) }).catch(() => {});
   }
   render();
  },
  onStop: () => void change('screen', false, true)
 });
 if (liveQBtn) liveQBtn.onclick = () => {
  if (cinemaPlayer?.isFullscreen?.()) void cinemaPlayer.exit();
  qPop?.toggle();
 };

 function pipBounds(){
  const margin=10;
  const topMin=!banner.hidden?Math.max(margin,banner.offsetTop+banner.offsetHeight+8):margin;
  const maxX=Math.max(margin,stage.clientWidth-preview.offsetWidth-margin);
  const maxY=Math.max(topMin,stage.clientHeight-preview.offsetHeight-margin);
  return {margin,topMin,maxX,maxY};
 }
 function snapPip(corner=pipCorner,instant=false){
  if(preview.hidden||!stage.clientWidth||!preview.offsetWidth)return;
  pipCorner=corner;
  const {margin,topMin,maxX,maxY}=pipBounds();
  const left=corner.endsWith('l')?margin:maxX;
  const top=corner.startsWith('t')?topMin:maxY;
  if(instant)preview.classList.add('is-dragging');
  preview.style.right='auto';preview.style.bottom='auto';
  preview.style.left=Math.round(left)+'px';preview.style.top=Math.round(top)+'px';
  pipPositioned=true;
  if(instant)requestAnimationFrame(()=>preview.classList.remove('is-dragging'));
 }
 function resetPip(){
  pipCorner='br';pipPositioned=false;
  preview.classList.remove('is-dragging');
  preview.style.left=preview.style.top=preview.style.right=preview.style.bottom='';
 }
 let pipDrag=null;
 preview.addEventListener('pointerdown',event=>{
  if(event.button>0||event.target.closest('button'))return;
  const bounds=pipBounds();
  const origLeft=preview.offsetLeft,origTop=preview.offsetTop;
  preview.style.right='auto';preview.style.bottom='auto';
  preview.style.left=origLeft+'px';preview.style.top=origTop+'px';
  preview.classList.add('is-dragging');
  pipDrag={id:event.pointerId,startX:event.clientX,startY:event.clientY,origLeft,origTop,bounds};
  try{preview.setPointerCapture(event.pointerId);}catch{}
 });
 preview.addEventListener('pointermove',event=>{
  if(!pipDrag||event.pointerId!==pipDrag.id)return;
  const {margin,topMin,maxX,maxY}=pipDrag.bounds;
  const nextX=Math.max(margin,Math.min(maxX,pipDrag.origLeft+(event.clientX-pipDrag.startX)));
  const nextY=Math.max(topMin,Math.min(maxY,pipDrag.origTop+(event.clientY-pipDrag.startY)));
  preview.style.left=Math.round(nextX)+'px';
  preview.style.top=Math.round(nextY)+'px';
  pipPositioned=true;
 });
 function finishPipDrag(event){
  if(!pipDrag||event.pointerId!==pipDrag.id)return;
  pipDrag=null;
  preview.classList.remove('is-dragging');
  const cx=preview.offsetLeft+preview.offsetWidth/2;
  const cy=preview.offsetTop+preview.offsetHeight/2;
  const corner=(cy<stage.clientHeight/2?'t':'b')+(cx<stage.clientWidth/2?'l':'r');
  snapPip(corner,false);
 }
 preview.addEventListener('pointerup',finishPipDrag);
 preview.addEventListener('pointercancel',finishPipDrag);
 window.addEventListener('resize',()=>{if(pipPositioned&&!preview.hidden)snapPip(pipCorner,true);});

 function showNote(message=''){
  note.textContent=message;
  note.hidden=!message;
 }

 function render(connected=ready){
  if(connected&&!ready&&checking&&!supported){
   clearTimeout(checkTimer);
   checkTimer=setTimeout(()=>{checking=false;render();},2200);
  }
  ready=connected;
  const localShare=mode==='screen', remoteShare=remoteMode==='screen';
  const hasRemote=remoteMode!=='off'&&Boolean(remoteStream);
  const sharing=localShare||remoteShare;
  const mainStream=localShare?localStream:hasRemote?remoteStream:null;
  const showSelf=mode==='camera';
  const BLANK_POSTER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  function bindMediaVideo(vidEl, stream) {
   if (!vidEl) return;
   if (!vidEl.poster) vidEl.poster = BLANK_POSTER;
   vidEl.muted = true;
   vidEl.autoplay = true;
   vidEl.playsInline = true;
   vidEl.setAttribute('playsinline', '');
   vidEl.setAttribute('webkit-playsinline', '');
   if (!stream) {
    if (vidEl.srcObject) vidEl.srcObject = null;
    vidEl._haruTrackId = '';
    return;
   }
   const vTrack = stream.getVideoTracks?.()[0] || null;
   const trackId = vTrack?.id || '';
   if (vidEl.srcObject !== stream || (trackId && vidEl._haruTrackId !== trackId)) {
    vidEl._haruTrackId = trackId;
    vidEl.srcObject = vTrack ? new MediaStream([vTrack]) : stream;
   }
   const kick = () => {
    if (!vidEl.srcObject || vidEl.hidden) return;
    if (vidEl.paused || vidEl.readyState < 2) {
     void vidEl.play().catch(() => {});
    }
   };
   if (!vidEl._haruKickWired) {
    vidEl._haruKickWired = true;
    vidEl.addEventListener('loadedmetadata', kick);
    vidEl.addEventListener('canplay', kick);
    vidEl.addEventListener('resize', kick);
   }
   if (vTrack && !vTrack._haruDmUnmuteWired) {
    vTrack._haruDmUnmuteWired = true;
    vTrack.addEventListener('unmute', () => {
     if (vidEl._haruTrackId === vTrack.id && !vidEl.hidden) {
      vidEl.srcObject = new MediaStream([vTrack]);
      kick();
     }
    });
   }
   kick();
   requestAnimationFrame(kick);
  }
  stage.hidden=!mainStream&&!showSelf;
  placeholder.hidden=Boolean(mainStream);
  remote.hidden=!mainStream;
  stage.toggleAttribute('data-sharing',sharing);
  preview.hidden=!showSelf;
  preview.toggleAttribute('data-mirror',facing==='user');
  bindMediaVideo(remote, mainStream);
  bindMediaVideo(self, showSelf ? localStream : null);
  flip.hidden=mode!=='camera';
  control('stop-share').hidden=!localShare;
  if(liveQBtn){
   liveQBtn.hidden=!localShare;
   if(localShare)liveQBtn.textContent=(SQ?.preset()?.label||'720p')+' ▾';
  }
  const audState=localShare?(getScreenAudioState?.()||{active:false,muted:false}):{active:false,muted:false};
  const audSuffix=audState.active?(audState.muted?' · Audio muted':' · Audio'):'';
  banner.hidden=!sharing;
  banner.firstElementChild.textContent=localShare?('Sharing · '+(SQ?.preset()?.label||'720p')+audSuffix):remoteShare?partner()+' is sharing':'';
  if(sharing||!stage.hidden)stripTitle.textContent=sharing?'Screen sharing':'Video call';
  for(const [button,kind] of [[camera,'camera'],[share,'screen']]){
   button.hidden=!ready;
   button.disabled=busy||checking;
   button.setAttribute('aria-pressed',String(mode===kind));
  }
  const mediaVisible=!stage.hidden;
  sheet.toggleAttribute('data-video',mediaVisible);
  if(topPill)topPill.hidden=!mediaVisible;
  if(showSelf&&pipPositioned)requestAnimationFrame(()=>snapPip(pipCorner,false));
  if(dmFsTopBtn)dmFsTopBtn.hidden=!mainStream;
  if(cinemaPlayer?.bar)cinemaPlayer.bar.hidden=!mainStream;
  if(mainStream){
   if(!stageWasVisible)cinemaPlayer?.peek();
   cinemaPlayer?.sync();
  }else if(stageWasVisible){
   cinemaPlayer?.reset();
  }
  stageWasVisible=Boolean(mainStream);
  const wantRotate=Boolean(sharing&&mediaVisible&&sheet.open);
  if(wantRotate!==lastDmRotateSent){
   lastDmRotateSent=wantRotate;
   void bridge('callScreenRotate',{enabled:wantRotate}).catch(()=>{});
  }
 }
 let lastDmRotateSent=false;

 function announce(){
  if(channel?.readyState==='open')channel.send(mode);
 }

 function useChannel(next){
  channel=next;
  next.onopen=announce;
  next.onmessage=event=>{
   if(channel!==next||!['off','camera','screen'].includes(event.data))return;
   supported=true;checking=false;remoteMode=event.data;render();
  };
  if(next.readyState==='open')announce();
 }

 function begin(peer, outgoing){
  rtc=peer;
  checking=true;
  clearTimeout(checkTimer);
  if(outgoing){
   sender=peer.addTransceiver('video',{direction:'sendrecv'}).sender;
   useChannel(peer.createDataChannel('call-media'));
  }else peer.ondatachannel=event=>{
   if(event.channel.label==='call-media'&&rtc===peer)useChannel(event.channel);
  };
 }

 function acceptOffer(peer){
  const video=peer.getTransceivers().find(item=>item.receiver.track.kind==='video');
  if(!video)return;
  video.direction='sendrecv';
  sender=video.sender;
 }

 function stopStream(stream){stream?.getTracks().forEach(track=>track.stop());}

 function closeProjection(token){
  if(projection===token)projection=undefined;
  token?.pcm?.stop?.();
  if(token)void bridge('callShareStop',{callId:token.callId}).catch(()=>{});
 }

 async function tuneVideoSender(rtcSender,nextMode,track){
  if(track){
   try{
    if('contentHint' in track)track.contentHint=nextMode==='screen'?'detail':'motion';
   }catch{}
  }
  if(!rtcSender||typeof rtcSender.getParameters!=='function'||typeof rtcSender.setParameters!=='function')return;
  const sp=nextMode==='screen'?(SQ?.preset()||{maxBitrate:2800000,fps:30}):null;
  try{
   const params=rtcSender.getParameters()||{};
   if(!Array.isArray(params.encodings)||!params.encodings.length)params.encodings=[{}];
   params.degradationPreference=nextMode==='screen'?'maintain-resolution':'balanced';
   for(const enc of params.encodings){
    enc.maxBitrate=nextMode==='screen'?(sp.maxBitrate||2800000):2800000;
    enc.maxFramerate=nextMode==='screen'?(sp.fps||30):30;
    enc.scaleResolutionDownBy=1.0;
   }
   await rtcSender.setParameters(params);
  }catch{}
 }
 async function applyLiveShareQuality(height){
  if(mode!=='screen'||!localStream)return;
  const p=SQ?.preset(height);
  if(!p)return;
  if(projection&&window.__hjNativeScreenShare){
   void bridge('callShareQuality',{callId:projection.callId,maxHeight:p.height}).catch(()=>{});
  }else{
   const track=localStream.getVideoTracks()[0];
   if(track)await SQ.applyLiveTrack(track,p.height);
  }
  if(sender)void tuneVideoSender(sender,'screen',localStream.getVideoTracks()[0]);
  render();
 }
 document.addEventListener('haru:screen-quality-changed',ev=>{
  if(mode==='screen'&&ev?.detail?.policyChanged){
   void applyLiveShareQuality(ev.detail.height);
  }else if(mode==='screen'){
   render();
  }
 });

 async function setTrack(stream,nextMode,current){
  const track=stream?.getVideoTracks()[0];
  if(current!==rtc){stopStream(stream);return;}
  if(track){
   try{if('contentHint' in track)track.contentHint=nextMode==='screen'?'detail':'motion';}catch{}
  }
  try{await sender.replaceTrack(track||null);}
  catch(error){stopStream(stream);throw error;}
  if(current!==rtc){stopStream(stream);return;}
  if(track)void tuneVideoSender(sender,nextMode,track);
  const screenAudioTrack=nextMode==='screen'?(stream?.getAudioTracks?.()[0]||null):null;
  if(nextMode==='screen')await onScreenAudio?.(screenAudioTrack);
  else await onScreenAudio?.(null);
  stopStream(localStream);
  const wasCamera=mode==='camera';
  localStream=stream;mode=track?nextMode:'off';
  if(!wasCamera&&mode==='camera')onCamera?.(callId());
  if(window.__hjNativeScreenShare&&wasCamera!==(mode==='camera'))
   void bridge('callCameraActive',{callId:callId(),enabled:mode==='camera'}).catch(()=>{});
  if(track)track.addEventListener('ended',()=>{
   if(localStream===stream)void change(mode,false,true);
  },{once:true});
  if(screenAudioTrack)screenAudioTrack.addEventListener('ended',()=>{
   if(localStream===stream){void onScreenAudio?.(null);render();qPop?.render?.();}
  },{once:true});
  announce();render();qPop?.render?.();
 }

 async function nativeScreen(current){
  const p=SQ?.preset()||{height:720,width:1280};
  const wantAud=Boolean(SQ?.getShareAudio?.());
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(144,Math.min(1440,p.height));canvas.height=Math.round(canvas.width*16/9);
  const context=canvas.getContext('2d',{alpha:false});
  if(context){context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';}
  const stream=canvas.captureStream(0);
  const frame=stream.getVideoTracks()[0];
  if(frame){try{if('contentHint' in frame)frame.contentHint='detail';}catch{}}
  const token={callId:callId(),canvas,context,frame,decoding:false,pcm:null};
  projection=token;
  try{
   const res=await bridge('callShareStart',{callId:token.callId,maxHeight:p.height,shareAudio:wantAud});
   if(rtc!==current||projection!==token)throw new DOMException('Screen sharing stopped.','AbortError');
   if(wantAud&&res?.audioActive){
    const pcm=window.__haruNativePcmSource?.create?.();
    if(pcm?.track){
     token.pcm=pcm;
     stream.addTrack(pcm.track);
    }
   }
   return stream;
  }catch(error){stopStream(stream);closeProjection(token);throw error;}
 }

 window.__hjCallShareAudio=(id,base64,sampleRate,channels)=>{
  const token=projection;
  if(!token||id!==token.callId){
   window.__hjVoiceShareAudio?.(id,base64,sampleRate,channels);
   return;
  }
  token.pcm?.pushPcm16?.(base64,sampleRate,channels);
 };

 window.__hjCallShareFrame=(id,base64)=>{
  const token=projection;
  if(!token||id!==token.callId){
   window.__hjVoiceShareFrame?.(id,base64);
   return;
  }
  if(token.decoding)return;
  token.decoding=true;
  const frame=new Image();
  frame.onload=()=>{
   token.decoding=false;
   if(projection!==token)return;
   if(token.canvas.width!==frame.naturalWidth||token.canvas.height!==frame.naturalHeight){
    token.canvas.width=frame.naturalWidth;token.canvas.height=frame.naturalHeight;
   }
   token.context.drawImage(frame,0,0);
   token.frame.requestFrame();
  };
  frame.onerror=()=>{token.decoding=false;};
  frame.src='data:image/jpeg;base64,'+base64;
 };
 window.__hjCallShareEnded=id=>{
  if(projection?.callId!==id){
   window.__hjVoiceShareEnded?.(id);
   return;
  }
  projection=undefined;
  if(mode==='screen')void change('screen');
 };

 async function change(kind,switching=false,skipPicker=false){
  if(!ready||busy)return;
  if(!sender||!supported){showNote('Both phones need the updated app to use video or screen sharing.');return;}
  if(kind==='screen'&&mode!=='screen'&&!skipPicker&&qPop){
   qPop.toggle();
   return;
  }
  qPop?.close();
  busy=true;render();showNote();
  const current=rtc;
  const stopping=mode===kind&&!switching;
  let stream,token;
  try{
   if(stopping||switching){
    if(mode==='screen')closeProjection(projection);
    await setTrack(null,'off',current);
   }
   if(stopping||rtc!==current)return;
   if(kind==='camera'){
    const target=switching?(facing==='user'?'environment':'user'):facing;
    try{
     stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:target},width:{ideal:1920,min:640},height:{ideal:1080,min:480},frameRate:{ideal:30,max:60}},audio:false});
    }catch(hdErr){
     if(hdErr?.name==='OverconstrainedError'||hdErr?.name==='ConstraintNotSatisfiedError'){
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:target},width:{ideal:1280},height:{ideal:720}},audio:false});
     }else throw hdErr;
    }
    if(rtc===current)facing=target;
   }else if(window.__hjNativeScreenShare){
    const pending=nativeScreen(current);
    token=projection;stream=await pending;
   }else if(navigator.mediaDevices.getDisplayMedia){
    const vc=SQ?SQ.constraints():{width:{ideal:1280,max:1280},height:{ideal:720,max:720},frameRate:{ideal:30,max:30},cursor:'always'};
    const wantAud=Boolean(SQ?.getShareAudio?.());
    const ac=wantAud?(SQ.audioConstraints?.()||true):false;
    const req={video:vc,audio:ac,...(wantAud?{systemAudio:'include'}:{})};
    try{
     stream=await navigator.mediaDevices.getDisplayMedia(req);
    }catch(dispErr){
     if(dispErr?.name==='OverconstrainedError'||dispErr?.name==='ConstraintNotSatisfiedError'||dispErr?.name==='TypeError'){
      stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:wantAud});
     }else throw dispErr;
    }
    const vTrack=stream.getVideoTracks()[0];
    if(vTrack&&SQ)await SQ.applyLiveTrack(vTrack);
    if(wantAud&&!stream.getAudioTracks().length){
     showNote('Screen shared without audio — tick “Share audio” in the browser picker to include sound.');
    }
   }else{
    showNote('Screen sharing is unavailable in this browser.');return;
   }
   if(kind==='camera'&&mode==='screen')closeProjection(projection);
   await setTrack(stream,kind,current);
  }catch(error){
   if(token)closeProjection(token);
   if(current===rtc&&error.name!=='AbortError')
    showNote(error.name==='NotAllowedError'?'Access was canceled. Your call is still connected.':error.message||'Couldn’t start video.');
  }finally{
   if(current===rtc){busy=false;render();}
  }
 }
 camera.onclick=()=>change('camera');
 share.onclick=()=>change('screen');
 control('stop-share').onclick=()=>change('screen',false,true);
 flip.onclick=()=>change('camera',true);

 return {
  begin, acceptOffer, render,
  track(track){remoteStream=new MediaStream([track]);render();},
  canFullscreen(){return !stage.hidden&&!remote.hidden&&Boolean(remote.srcObject);},
  isFullscreen(){return Boolean(cinemaPlayer?.isFullscreen?.());},
  lastFullscreenExitAt(){return cinemaPlayer?.lastExitAt?.()||0;},
  toggleFullscreen(){cinemaPlayer?.toggle?.();},
  exitFullscreen(){cinemaPlayer?.exit?.();},
  syncPlayer(){cinemaPlayer?.sync?.();},
  release(){
   qPop?.close();
   cinemaPlayer?.reset?.();
   stageWasVisible=false;
   void onScreenAudio?.(null);
   closeProjection(projection);
   stopStream(localStream);
   if(channel){channel.onmessage=null;channel.onopen=null;channel.close();}
   clearTimeout(checkTimer);
   rtc=sender=channel=remoteStream=localStream=undefined;
   supported=ready=busy=false;checking=true;mode=remoteMode='off';facing='user';
   if(lastDmRotateSent){lastDmRotateSent=false;void bridge('callScreenRotate',{enabled:false}).catch(()=>{});}
   resetPip();
   render();showNote();
  }
 };
};
