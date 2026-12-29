// Shared screen-share quality tier controller (144p-720p standard; 144p-1440p for admin & admin-granted users).
(() => {
 const PRESETS = [
  { height: 144,  width: 256,  label: '144p',  tag: 'Ultra-low', maxBitrate: 250000,  fps: 15, hdOnly: false },
  { height: 240,  width: 426,  label: '240p',  tag: 'Low data',  maxBitrate: 450000,  fps: 20, hdOnly: false },
  { height: 360,  width: 640,  label: '360p',  tag: 'Compact',   maxBitrate: 850000,  fps: 24, hdOnly: false },
  { height: 480,  width: 854,  label: '480p',  tag: 'SD',        maxBitrate: 1400000, fps: 30, hdOnly: false },
  { height: 720,  width: 1280, label: '720p',  tag: 'HD',        maxBitrate: 2800000, fps: 30, hdOnly: false },
  { height: 1080, width: 1920, label: '1080p', tag: 'Full HD',   maxBitrate: 5500000, fps: 60, hdOnly: true  },
  { height: 1440, width: 2560, label: '1440p', tag: 'Quad HD',   maxBitrate: 9000000, fps: 60, hdOnly: true  }
 ];
 const STORAGE_KEY = 'haru-screen-share-height';
 let serverPolicy = null;
 let selectedHeight = 720;
 try {
  const saved = Number(localStorage.getItem(STORAGE_KEY));
  if (PRESETS.some(p => p.height === saved)) selectedHeight = saved;
 } catch {}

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
   frameRate: { ideal: Math.min(30, p.fps), max: p.fps },
   cursor: 'always'
  };
 }
 async function applyLiveTrack(track, raw) {
  if (!track || typeof track.applyConstraints !== 'function') return;
  const p = getPreset(raw);
  try {
   await track.applyConstraints({
    width: { ideal: p.width, max: p.width },
    height: { ideal: p.height, max: p.height },
    frameRate: { ideal: Math.min(30, p.fps), max: p.fps }
   });
  } catch {
   try {
    await track.applyConstraints({ height: { ideal: p.height, max: p.height } });
   } catch {}
  }
 }
 function createPopover({ host, isSharing, onStart, onChangeLive, onStop }) {
  const pop = document.createElement('div');
  pop.className = 'haru-sq-pop';
  pop.setAttribute('role', 'region');
  pop.setAttribute('aria-label', 'Screen share quality');
  pop.hidden = true;
  pop.innerHTML = `
   <div class="haru-sq-head">
    <div class="haru-sq-title">
     <strong>Screen quality</strong>
     <span class="haru-sq-cap">Up to 720p</span>
    </div>
    <button type="button" class="haru-sq-close" aria-label="Close quality picker">
     <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>
    </button>
   </div>
   <div class="haru-sq-grid" role="radiogroup" aria-label="Select screen share resolution"></div>
   <p class="haru-sq-note"></p>
   <div class="haru-sq-foot">
    <button type="button" class="haru-sq-stop" hidden>Stop sharing</button>
    <button type="button" class="haru-sq-go">Share screen</button>
   </div>`;
  host.append(pop);
  const capEl = pop.querySelector('.haru-sq-cap');
  const gridEl = pop.querySelector('.haru-sq-grid');
  const noteEl = pop.querySelector('.haru-sq-note');
  const goBtn = pop.querySelector('.haru-sq-go');
  const stopBtn = pop.querySelector('.haru-sq-stop');
  pop.querySelector('.haru-sq-close').onclick = () => { pop.hidden = true; };

  function render() {
   const hd = canHd1440();
   const cur = getHeight();
   const sharing = Boolean(isSharing());
   capEl.textContent = hd ? 'Up to 1440p' : 'Up to 720p';
   capEl.classList.toggle('is-hd', hd);
   gridEl.replaceChildren();
   for (const p of PRESETS) {
    const locked = Boolean(p.hdOnly && !hd);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'haru-sq-tier' + (p.hdOnly ? ' is-hd-tier' : '') + (locked ? ' is-locked' : '');
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(p.height === cur));
    btn.disabled = locked;
    btn.innerHTML = `<span class="haru-sq-res">${p.label}${locked ? '<svg class="haru-sq-lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>' : ''}</span><small>${locked ? 'Admin grant' : p.tag}</small>`;
    btn.onclick = () => {
     if (locked) return;
     setHeight(p.height);
     render();
     if (isSharing()) {
      onChangeLive?.(p.height);
     }
    };
    gridEl.append(btn);
   }
   noteEl.textContent = hd
    ? (sharing ? 'Switching resolution updates your live share immediately.' : '144p to 1440p unlocked for your account.')
    : 'Standard accounts can share from 144p up to 720p. An admin can grant 1080p & 1440p.';
   stopBtn.hidden = !sharing;
   goBtn.hidden = sharing;
   goBtn.textContent = 'Share screen · ' + getPreset(cur).label;
  }

  goBtn.onclick = () => {
   pop.hidden = true;
   onStart?.(getHeight());
  };
  stopBtn.onclick = () => {
   pop.hidden = true;
   onStop?.();
  };
  document.addEventListener('haru:screen-quality-changed', () => { if (!pop.hidden) render(); });
  document.addEventListener('haru:me-updated', () => { if (!pop.hidden) render(); });
  document.addEventListener('haru:screen-tier', () => { if (!pop.hidden) render(); });

  return {
   el: pop,
   render,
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
  get: getHeight,
  preset: getPreset,
  set: setHeight,
  setServerPolicy,
  constraints: buildConstraints,
  applyLiveTrack,
  createPopover
 };
})();

// The existing audio peer also carries one optional video track in each direction.
window.__hjCallMedia = ({sheet, control, bridge, callId, partner, onCamera}) => {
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
 let rtc,sender,channel,remoteStream,localStream,projection,remoteMode='off',mode='off';
 let facing='user', supported=false, ready=false, busy=false, checking=true, checkTimer;
 let pipCorner='br', pipPositioned=false;
 const qPop = SQ?.createPopover({
  host: sheet.querySelector('.call-actions') || sheet,
  isSharing: () => mode === 'screen',
  onStart: () => void change('screen', false, true),
  onChangeLive: h => void applyLiveShareQuality(h),
  onStop: () => void change('screen', false, true)
 });
 if (liveQBtn) liveQBtn.onclick = () => qPop?.toggle();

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
  if(remote.srcObject!==mainStream)remote.srcObject=mainStream;
  if(self.srcObject!==(showSelf?localStream:null))self.srcObject=showSelf?localStream:null;
  if(mainStream)remote.play().catch(()=>{});
  if(showSelf)self.play().catch(()=>{});
  stage.hidden=!mainStream&&!showSelf;
  placeholder.hidden=Boolean(mainStream);
  remote.hidden=!mainStream;
  stage.toggleAttribute('data-sharing',sharing);
  preview.hidden=!showSelf;
  preview.toggleAttribute('data-mirror',facing==='user');
  flip.hidden=mode!=='camera';
  control('stop-share').hidden=!localShare;
  if(liveQBtn){
   liveQBtn.hidden=!localShare;
   if(localShare)liveQBtn.textContent=(SQ?.preset()?.label||'720p')+' ▾';
  }
  banner.hidden=!sharing;
  banner.firstElementChild.textContent=localShare?('Sharing · '+(SQ?.preset()?.label||'720p')):remoteShare?partner()+' is sharing':'';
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
 }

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
  stopStream(localStream);
  const wasCamera=mode==='camera';
  localStream=stream;mode=track?nextMode:'off';
  if(!wasCamera&&mode==='camera')onCamera?.(callId());
  if(window.__hjNativeScreenShare&&wasCamera!==(mode==='camera'))
   void bridge('callCameraActive',{callId:callId(),enabled:mode==='camera'}).catch(()=>{});
  if(track)track.addEventListener('ended',()=>{
   if(localStream===stream)void change(mode);
  },{once:true});
  announce();render();
 }

 async function nativeScreen(current){
  const p=SQ?.preset()||{height:720,width:1280};
  const canvas=document.createElement('canvas');
  canvas.width=Math.min(720,p.height);canvas.height=p.width;
  const context=canvas.getContext('2d',{alpha:false});
  if(context){context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';}
  const stream=canvas.captureStream(0);
  const frame=stream.getVideoTracks()[0];
  if(frame){try{if('contentHint' in frame)frame.contentHint='detail';}catch{}}
  const token={callId:callId(),canvas,context,frame,decoding:false};
  projection=token;
  try{
   await bridge('callShareStart',{callId:token.callId,maxHeight:p.height});
   if(rtc!==current||projection!==token)throw new DOMException('Screen sharing stopped.','AbortError');
   return stream;
  }catch(error){stopStream(stream);closeProjection(token);throw error;}
 }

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
    stream=await navigator.mediaDevices.getDisplayMedia({video:vc,audio:false});
    const vTrack=stream.getVideoTracks()[0];
    if(vTrack&&SQ)void SQ.applyLiveTrack(vTrack);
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
  release(){
   qPop?.close();
   closeProjection(projection);
   stopStream(localStream);
   if(channel){channel.onmessage=null;channel.onopen=null;channel.close();}
   clearTimeout(checkTimer);
   rtc=sender=channel=remoteStream=localStream=undefined;
   supported=ready=busy=false;checking=true;mode=remoteMode='off';facing='user';
   resetPip();
   render();showNote();
  }
 };
};
