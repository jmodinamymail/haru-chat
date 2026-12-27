(() => {
 const launch=document.querySelector('#call');
 const sheet=document.querySelector('#call-sheet');
 const strip=document.querySelector('#call-strip');
 const prefs=document.querySelector('#call-settings');
 if(!launch||!sheet||!strip||typeof RTCPeerConnection==='undefined'||!navigator.mediaDevices?.getUserMedia)return;
 const control=name=>sheet.querySelector('[data-call="'+name+'"]');
 const stripControl=name=>strip.querySelector('[data-strip="'+name+'"]');
 const stripPhase=strip.querySelector('.call-strip-phase');
 const stripTitle=strip.querySelector('.call-strip-copy strong');
 const stripDuration=strip.querySelector('time');
 const lounge=document.querySelector('#voice-lounge');
 const vlAvatars=document.querySelector('#vlAvatars');
 const vlTitle=document.querySelector('#vlTitle');
 const vlStatus=document.querySelector('#vlStatus');
 const vlJoinBtn=document.querySelector('#vlJoinBtn');
 const vlOpenBtn=document.querySelector('#vlOpenBtn');
 const vlLeaveBtn=document.querySelector('#vlLeaveBtn');
 const voiceSheet=document.querySelector('#voice-sheet');
 const voiceGrid=document.querySelector('#voice-grid');
 const voiceTitle=document.querySelector('#voice-room-title');
 const voiceTime=document.querySelector('#voice-room-time');
 const voiceCount=document.querySelector('#voice-room-count');
 const voiceWaitNote=document.querySelector('#voice-wait-note');
 const voiceSheetStatus=document.querySelector('#voice-sheet-status');
 const vsMinimize=document.querySelector('#vsMinimize');
 const vsMute=document.querySelector('#vsMute');
 const vsDeafen=document.querySelector('#vsDeafen');
 const vsSpeaker=document.querySelector('#vsSpeaker');
 const vsLeave=document.querySelector('#vsLeave');
 const phoneIconSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h4l2 5-3 2a13 13 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2Z"/></svg>';
 const voiceIconSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h3.5l4.5 4V6L7.5 10H4Zm12.5-1.5a5 5 0 0 1 0 7m2.8-9.5a8.5 8.5 0 0 1 0 12"/></svg>';
 const stripPicture=strip.querySelector('img');
 const stripInitial=strip.querySelector('.call-strip-avatar span');
 const labelControl=(name,label)=>{control(name).querySelector('.call-control-label').textContent=label;};
 const settingsStatus=prefs.querySelector('[role=status]');
 const toneFiles={socotel:'socotel.ogg',glass:'glass_bells.mp3',landline:'landline.ogg',ringback:'ringback.ogg'};
 const toneAudio=new Audio();
 toneAudio.volume=.55;
 const toneButtons=[...prefs.querySelectorAll('[data-tone]')];
 const previewButtons=[...prefs.querySelectorAll('[data-preview]')];
 const pickTone=prefs.querySelector('#pick-call-tone');
 const androidSettings=prefs.querySelector('#call-android-settings');
 const micToggle=sheet.querySelector('#call-input-toggle');
 const micPanel=sheet.querySelector('#call-input-panel');
 const micSelect=sheet.querySelector('#call-input-device');
 const micRetry=sheet.querySelector('#call-input-retry');
 const micNotice=sheet.querySelector('.call-audio-notice');
 const micStatus=micPanel.querySelector('[role=status]');
 let previewTone,previewTimer,toneRequest=0,ringback,ringTimer,ringGeneration=0;
 const audio=sheet.querySelector('audio');
 const picture=sheet.querySelector('img');
 const glyph=sheet.querySelector('.call-initial');
 const nameView=sheet.querySelector('h2');
 const stateView=sheet.querySelector('.call-state [role=status]');
 const durationView=sheet.querySelector('.call-state time');
 const topPill=sheet.querySelector('.call-top-pill');
 const topName=sheet.querySelector('.call-top-name');
 const topDuration=sheet.querySelector('.call-top-pill time');
 const callDock=sheet.querySelector('.call-dock');
 const feedback=document.querySelector('#call-feedback');
 const client=crypto.randomUUID().replaceAll('-','');
 const query=new URLSearchParams(location.search);
 let answerFromNotice=query.get('answer')==='1'?query.get('call'):null;
 let startFromBubble=Boolean(window.HJApp&&query.get('voice')==='1');
 if(query.has('call')||query.has('voice')){
  query.delete('call');query.delete('answer');query.delete('voice');
  history.replaceState(null,'','/chat'+(query.size?'?'+query:''));
 }
 let account,boundConv='',cursor=-1,epoch,active,connection,microphone,sessionId,startedAt,disconnectTimer,retryRestartTimer,retryRestartTimer2,heartbeatTimer,minimized=false;
 let starting=false,answering=false,shownNotice,observedAnswer=false,processed=0,ice=[];
 let lastIceRestart=0,iceRestarts=0,lastRestartRequest=0,handledRestartAt=0,negotiating=false,pollController;
 let restartOffer,restartAnswer;
 let configuration;
 let feedbackTimer,speakerAvailable=false,callAudioReady=false;
 let voiceTimer,voiceLevel=0,voiceReceiver;
 let outgoingAudio,micListeners,micMuted=false,micIssue='',micSwitching=false,micDeviceId='';
 let playbackRequest,needsPlayback=false,deafened=false;
 let callPartnerId='',callPartnerName='',callPartnerRev='';
 let voiceRoomState=null,voiceJoined=false,voiceJoining=false,voiceConvId='',voiceRoomId='',voiceGroupName='';
 let voiceStartedAt=0,voiceMic=null,voiceMuted=false,voiceDeafened=false,voiceSpeaker=false,voiceMinimized=false;
 let voiceHeartbeatTimer=undefined,voiceSignalCursor=0;
 const voicePeers=new Map(); // Map<username, { rtc, audio, iceQueue, remoteSet }>
 const isCurrentGroup=()=>latest?.convType==='group';
 const callBusy=()=>Boolean(active||sessionId||starting||answering||connection||voiceJoined||voiceJoining);
 function syncLaunchAppearance(){
  const grp=isCurrentGroup();
  launch.setAttribute('aria-label',grp?'Join voice room':'Start voice call');
  launch.title=grp?'Join voice room':'Voice call';
  const want=grp?voiceIconSvg:phoneIconSvg;
  if(launch.dataset.iconKind!==(grp?'voice':'phone')){
   launch.dataset.iconKind=grp?'voice':'phone';
   launch.innerHTML=want;
  }
 }
 async function callRequest(path,body,signal,convId=boundConv||window.__haruConvId){
  if(!convId)throw Error('No conversation selected.');
  const r=await fetch('/api/haru/c/'+encodeURIComponent(convId)+'/'+path,{
   cache:'no-store',signal,
   ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  });
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(data.error||'Call request failed.');
  return data;
 }
 const post=(step,callId,fields,convId)=>callRequest('call/'+step,{id:callId,client,...fields},undefined,convId);
 const bridgeCall=(type,data={})=>{
  if(window.__hjCallNative)return window.__hjCallNative(type,data);
  return Promise.resolve();
 };
 const hasNative=()=>typeof window.__hjCallNative==='function';
 const visuals=window.__hjCallMedia?.({sheet,control,bridge:bridgeCall,callId:()=>sessionId,partner:()=>nameView.textContent,
  onCamera:id=>{if(id&&id===sessionId)void post('video',id).catch(()=>{});}});
 const reduceVoiceMotion=matchMedia('(prefers-reduced-motion:reduce)');
 function paintVoiceLevel(level){
  const next=reduceVoiceMotion.matches?(level>=.14?.72:0):Math.round(level*20)/20;
  if(next===voiceLevel)return;
  voiceLevel=next;
  for(const surface of [sheet,strip])surface.style.setProperty('--call-voice-level',next);
 }
 function monitorVoice(receiver,rtc){
  clearTimeout(voiceTimer);
  voiceReceiver=receiver;
  let prior,level=0,holdUntil=0;
  const sample=async()=>{
   if(connection!==rtc||voiceReceiver!==receiver)return;
   let strength=0;
   if(!document.hidden&&receiver.track.readyState==='live'&&!receiver.track.muted){
    try{
     const report=[...(await receiver.getStats()).values()].find(row=>row.type==='inbound-rtp'&&(row.kind||row.mediaType)==='audio');
     if(report){
      const duration=report.totalSamplesDuration-(prior?.totalSamplesDuration??0);
      const energy=report.totalAudioEnergy-(prior?.totalAudioEnergy??0);
      const measured=duration>0&&energy>=0?Math.sqrt(energy/duration):0;
      strength=Number.isFinite(measured)&&duration>0?measured:(duration===0?0:report.audioLevel||0);
      prior=report;
     }
    }catch{/* The audio player keeps running even if the statistics API is unavailable. */}
   }
   if(connection!==rtc||voiceReceiver!==receiver)return;
   // Sustain one contour through short gaps between syllables.
   const now=performance.now();
   if(strength>.021)holdUntil=now+180;
   const next=now<holdUntil&&!document.hidden?Math.min(1,.34+strength*5):0;
   level+=(next-level)*(next>level?.82:.55);
   paintVoiceLevel(level<.055?0:level);
   voiceTimer=setTimeout(sample,document.hidden?700:100);
  };
  void sample();
 }
 function updateAudioNotice(){
  micNotice.hidden=!micIssue&&!needsPlayback;
  micNotice.firstElementChild.textContent=micIssue;
  control('retry-mic').hidden=!micIssue;
  control('listen').hidden=!needsPlayback;
  syncStrip();
 }
 const canPlayCall=()=>Boolean(connection&&audio.srcObject);
 function playCallAudio(force=false){
  if(!canPlayCall())return;
  const stream=audio.srcObject;
  if(playbackRequest?.stream===stream&&!force)return playbackRequest.job;
  const task={stream};
  playbackRequest=task;
  try{
   audio.muted=deafened;
   task.job=Promise.resolve(audio.play()).then(()=>{
    if(playbackRequest!==task||audio.srcObject!==stream)return;
    needsPlayback=false;updateAudioNotice();
   }).catch(()=>{
    if(playbackRequest!==task||audio.srcObject!==stream)return;
    needsPlayback=true;updateAudioNotice();
   }).finally(()=>{if(playbackRequest===task)playbackRequest=undefined;});
   return task.job;
  }catch{
   playbackRequest=undefined;needsPlayback=true;updateAudioNotice();
  }
 }
 function watchMicrophone(stream){
  micListeners?.abort();
  micListeners=new AbortController();
  const track=stream.getAudioTracks()[0];
  const sync=()=>{
   if(microphone!==stream)return;
   micIssue=track.readyState==='ended'?'Your microphone disconnected.':track.muted?'Your microphone is unavailable.':'';
   updateAudioNotice();
  };
  for(const event of ['mute','unmute','ended'])track.addEventListener(event,sync,{signal:micListeners.signal});
  sync();
 }
 function setRingback(invitation){
  const next=invitation&&!document.hidden&&invitation.until>Date.now()?invitation.id:null;
  if(next===ringback)return;
  ringback=next;
  const generation=++ringGeneration;
  clearTimeout(ringTimer);
  if(!next){
   toneAudio.pause();
   if(hasNative())void bridgeCall('callRingback',{enabled:false}).catch(()=>{});
   return;
  }
  stopPreview();
  ringTimer=setTimeout(()=>setRingback(null),invitation.until-Date.now());
  const webRingback=()=>{
   if(ringGeneration!==generation)return;
   toneAudio.src='/media/calls/'+toneFiles.ringback;
   toneAudio.loop=true;
   toneAudio.play().catch(()=>{});
  };
  if(hasNative()){
   void bridgeCall('callRingback',{enabled:true,until:invitation.until}).catch(webRingback);
  }else webRingback();
 }
 function syncRingback(){
  setRingback(active?.phase==='ringing'&&active.from===account?active:null);
 }
 const defaultName=()=>displayName(peer)||'Your partner';
 const label=(person,record)=>record?.nicknames?.[person]||displayName(person);
 function status(message){
  if(stateView.textContent!==message)stateView.textContent=message;
  syncStrip();
 }
 let browserRing,ringDeadline,ringGesture;
 function stopBrowserRing(){
  clearTimeout(ringDeadline);
  if(ringGesture){window.removeEventListener('pointerdown',ringGesture,true);ringGesture=null;}
  if(browserRing){browserRing.pause();browserRing=null;}
 }
 function startBrowserRing(until){
  if(until<=Date.now())return;
  if(!browserRing){
   browserRing=new Audio('/media/calls/'+toneFiles.socotel);
   browserRing.loop=true;
   ringDeadline=setTimeout(stopBrowserRing,until-Date.now());
  }
  if(browserRing.paused){
   void browserRing.play().catch(()=>{
    if(!ringGesture&&browserRing){
     ringGesture=()=>{
      if(ringGesture){window.removeEventListener('pointerdown',ringGesture,true);ringGesture=null;}
      if(browserRing?.paused)void browserRing.play().catch(()=>{});
     };
     window.addEventListener('pointerdown',ringGesture,{capture:true,once:true});
    }
   });
  }
 }
 function setRinging(call,resumed=false){
  const incoming=call&&call.phase==='ringing'&&call.to===account?call:null;
  if(!incoming||answering)stopBrowserRing();
  if(incoming&&!hasNative()&&!window.HJApp&&!answering){
   startBrowserRing(incoming.until);
  }
  if(incoming&&!answering&&(shownNotice!==incoming.id||resumed)&&hasNative()){
   shownNotice=incoming.id;
   const targetId=incoming.id,targetUntil=incoming.until;
   void bridgeCall('incomingCall',{id:targetId,from:incoming.from,name:label(incoming.from,incoming),
    revision:incoming.profiles?.[incoming.from]||'',until:targetUntil}).then(result=>{
     if(result?.ringing||result?.muted)stopBrowserRing();
     else if(!document.hidden&&!answering&&active?.id===targetId&&active?.phase==='ringing')startBrowserRing(targetUntil);
    }).catch(()=>{
     if(shownNotice===targetId)shownNotice=undefined;
     if(!document.hidden&&!answering&&active?.id===targetId&&active?.phase==='ringing')startBrowserRing(targetUntil);
    });
  }else if(!incoming&&shownNotice){
   void bridgeCall('dismissCall',{id:shownNotice}).catch(()=>{});
   shownNotice=undefined;
  }
 }
 function describe(call){
  const sameRoom=!boundConv||boundConv===window.__haruConvId;
  const person=call?(call.from===account?call.to:call.from):(callPartnerId||(sameRoom?peer:''));
  if(person)callPartnerId=person;
  const computedName=call?(label(person,call)||callPartnerName||defaultName()):(callPartnerName||(sameRoom?defaultName():'Voice call'));
  const name=computedName||'Voice call';
  if(call||sameRoom)callPartnerName=name;
  nameView.textContent=name;glyph.textContent=name.charAt(0);
  if(topName)topName.textContent=name;
  if(stripTitle)stripTitle.textContent=name;
  stripInitial.textContent=name.charAt(0);
  const rev=call?.profiles?.[person]||(sameRoom?latest?.profiles?.[person]:'')||callPartnerRev;
  if(rev)callPartnerRev=rev;
  const src=/^[a-f0-9]{32}$/.test(rev||'')&&person?'/api/haru/profile/'+encodeURIComponent(person)+'?v='+rev:'';
  if((picture.getAttribute('src')||'')!==src){
   picture.hidden=true;
   stripPicture.hidden=true;
   if(src){picture.src=src;stripPicture.src=src;sheet.style.setProperty('--call-image','url("'+src+'")');}
   else{picture.removeAttribute('src');stripPicture.removeAttribute('src');sheet.style.removeProperty('--call-image');}
  }
 }
 picture.onload=()=>{picture.hidden=false;};
 picture.onerror=()=>{picture.hidden=true;};
 stripPicture.onload=()=>{stripPicture.hidden=false;};
 stripPicture.onerror=()=>{stripPicture.hidden=true;};
 const canMinimize=()=>Boolean(voiceJoined||(sessionId&&(active?.owned||starting||answering||connection)));
 function updateDuration(){
  if(voiceJoined&&voiceStartedAt){
   const elapsed=Math.max(0,Math.floor((Date.now()-voiceStartedAt)/1000));
   const clock=Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0');
   if(voiceTime){voiceTime.dateTime='PT'+elapsed+'S';voiceTime.textContent=clock;}
   stripDuration.dateTime='PT'+elapsed+'S';
   stripDuration.textContent=clock;
  }
  if(!startedAt)return;
  const elapsed=Math.max(0,Math.floor((Date.now()-startedAt)/1000));
  const clock=Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0');
  durationView.dateTime=stripDuration.dateTime='PT'+elapsed+'S';
  durationView.textContent=stripDuration.textContent=clock;
  if(topDuration){topDuration.dateTime='PT'+elapsed+'S';topDuration.textContent=clock;topDuration.hidden=false;}
 }
 function syncMute(){
  if(voiceJoined){
   const label=voiceMuted?'Unmute':'Mute';
   if(vsMute){
    vsMute.setAttribute('aria-pressed',String(voiceMuted));
    vsMute.setAttribute('aria-label',label);
    const sp=vsMute.querySelector('span:last-child');
    if(sp)sp.textContent=label;
   }
   const button=stripControl('mute');
   button.setAttribute('aria-pressed',String(voiceMuted));button.setAttribute('aria-label',label);
   button.disabled=!voiceMic?.getAudioTracks()?.length;
   return;
  }
  const tracks=microphone?.getAudioTracks();
  const muted=micMuted;
  const label=muted?'Unmute':'Mute';
  control('mute').setAttribute('aria-pressed',String(Boolean(muted)));labelControl('mute',label);
  const button=stripControl('mute');
  button.setAttribute('aria-pressed',String(Boolean(muted)));button.setAttribute('aria-label',label);
  button.disabled=!tracks?.length;
 }
 function syncStrip(){
  if(voiceJoined){
   const visible=voiceMinimized;
   strip.hidden=!visible;
   if(!visible)return;
   const count=voiceRoomState?.participants?.length||1;
   strip.toggleAttribute('data-connected',true);
   if(stripTitle)stripTitle.textContent=voiceGroupName||'Group Voice';
   stripInitial.textContent=(voiceGroupName||'V').charAt(0).toUpperCase();
   stripPicture.hidden=true;
   const phase=count>1?(count+' in voice'):'Waiting for others';
   if(stripPhase.textContent!==phase)stripPhase.textContent=phase;
   stripDuration.hidden=false;
   stripControl('hangup').setAttribute('aria-label','Leave voice room');
   updateDuration();syncMute();
   return;
  }
  const visible=minimized&&canMinimize();
  strip.hidden=!visible;
  if(!visible)return;
  const connected=connection?.connectionState==='connected';
  strip.toggleAttribute('data-connected',connected);
  const phase=micIssue?'Microphone unavailable':needsPlayback?'Tap to resume audio':connected?'':stateView.textContent;
  if(stripPhase.textContent!==phase)stripPhase.textContent=phase;
  stripDuration.hidden=!connected;
  stripControl('hangup').setAttribute('aria-label',startedAt?'Hang up':'Cancel call');
  updateDuration();syncMute();
 }
 function minimize(focus=true){
  if(voiceJoined){
   voiceMinimized=true;
   if(voiceSheet?.open)voiceSheet.close();
   void bridgeCall('callPresentation',{callId:voiceRoomId,expanded:false}).catch(()=>{});
   syncStrip();renderVoiceLounge();
   if(focus)stripControl('expand').focus({preventScroll:true});
   return true;
  }
  if(!canMinimize())return false;
  minimized=true;
  closeInput();
  if(sheet.open)sheet.close();
  void bridgeCall('callPresentation',{callId:sessionId,expanded:false}).catch(()=>{});
  syncStrip();
  if(focus)stripControl('expand').focus({preventScroll:true});
  return true;
 }
 function expand(){
  if(voiceJoined){
   voiceMinimized=false;
   syncStrip();renderVoiceSheet();
   if(voiceSheet&&!voiceSheet.open){
    for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
    voiceSheet.showModal();
   }
   for(const peerEntry of voicePeers.values()){
    if(peerEntry.audio?.paused)void peerEntry.audio.play().catch(()=>{});
   }
   void bridgeCall('callPresentation',{callId:voiceRoomId,expanded:true}).catch(()=>{});
   return true;
  }
  if(!canMinimize())return false;
  minimized=false;syncStrip();render();
  if(audio.paused)void playCallAudio(needsPlayback);
  void bridgeCall('callPresentation',{callId:sessionId,expanded:true}).catch(()=>{});
  return true;
 }
 function render(){
  if(!active&&!starting)return;
  const incoming=active?.phase==='ringing'&&active.to===account&&!answering;
  const calling=Boolean(microphone&&connection);
  launch.disabled=starting||Boolean(active)||!account;launch.hidden=true;
  describe(active);
  control('answer').hidden=!incoming;
  control('decline').hidden=!incoming;
  control('minimize').hidden=!canMinimize();
  control('hangup').hidden=incoming;
  labelControl('hangup',active?.phase==='ringing'||starting?'Cancel call':'End call');
  control('mute').hidden=!calling;
  control('deafen').hidden=!calling;
  control('speaker').hidden=!calling||!speakerAvailable||!callAudioReady;
  if(callDock)callDock.hidden=incoming||!calling;
  const connected=connection?.connectionState==='connected'||Boolean(startedAt);
  sheet.dataset.phase=connected?'connected':(incoming||active?.phase==='ringing'||starting)?'ringing':'connecting';
  visuals?.render(calling&&callAudioReady);
  if(topPill)topPill.hidden=!sheet.hasAttribute('data-video');
  micToggle.parentElement.hidden=!calling||!callAudioReady||!navigator.mediaDevices.enumerateDevices;
  syncRingback();
  if(incoming)status('Incoming voice call');
  else if(!startedAt)status(answering?'Getting your microphone…':active?.phase==='ringing'?'Ringing…':'Connecting…');
  if(minimized&&canMinimize()){syncStrip();return;}
  minimized=false;syncStrip();
  if(!sheet.open){
   clearTimeout(feedbackTimer);
   feedback.hidden=true;feedback.textContent='';
   for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
   sheet.showModal();
  }
 }
 function release(){
  const releasedId=sessionId;
  setRingback(null);
  closeInput();
  micToggle.parentElement.hidden=true;
  clearTimeout(disconnectTimer);disconnectTimer=undefined;
  clearTimeout(retryRestartTimer);retryRestartTimer=undefined;
  clearTimeout(retryRestartTimer2);retryRestartTimer2=undefined;
  clearInterval(heartbeatTimer);heartbeatTimer=undefined;
  lastIceRestart=0;iceRestarts=0;lastRestartRequest=0;handledRestartAt=0;negotiating=false;
  restartOffer=restartAnswer=undefined;
  clearTimeout(voiceTimer);voiceReceiver=undefined;paintVoiceLevel(0);
  micListeners?.abort();micListeners=undefined;outgoingAudio=undefined;
  setDeafened(false);
  micIssue='';micMuted=false;micSwitching=false;micDeviceId='';playbackRequest=undefined;needsPlayback=false;
  micRetry.disabled=control('retry-mic').disabled=false;
  visuals?.release();
  if(connection){
   connection.onicecandidate=null;connection.ontrack=null;connection.onconnectionstatechange=null;connection.oniceconnectionstatechange=null;connection.close();
  }
  microphone?.getTracks().forEach(track=>track.stop());
  connection=undefined;microphone=undefined;sessionId=undefined;startedAt=undefined;
  if(releasedId)void bridgeCall('activeCallScreen',{enabled:false,callId:releasedId}).catch(()=>{});
  audio.pause();audio.srcObject=null;ice=[];processed=0;observedAnswer=false;
  durationView.hidden=true;durationView.textContent='';stripDuration.textContent='';
  if(topDuration){topDuration.hidden=true;topDuration.textContent='';}
  if(topPill)topPill.hidden=true;
  if(callDock)callDock.hidden=true;
  delete sheet.dataset.phase;
  syncMute();
  control('speaker').setAttribute('aria-pressed','false');
  speakerAvailable=false;callAudioReady=false;
  updateAudioNotice();
 }
 function dismiss(message){
  minimized=false;
  release();active=undefined;starting=false;answering=false;
  callPartnerId='';callPartnerName='';callPartnerRev='';
  setRinging(null);
  if(sheet.open)sheet.close();
  syncStrip();
  const isPreview=document.querySelector('#haruPreviewBar')&&!document.querySelector('#haruPreviewBar').hidden;
  const currentConv=window.__haruConvId||'';
  if(currentConv&&currentConv!==boundConv){
   rebindPoll(currentConv);
  }else{
   launch.disabled=!account||!currentConv||isPreview;
   launch.hidden=!account||!currentConv||isPreview;
  }
  if(message){
   feedback.textContent=message;feedback.hidden=false;
   clearTimeout(feedbackTimer);
   feedbackTimer=setTimeout(()=>{
    feedback.hidden=true;feedback.textContent='';
   },3600);
  }
 }
 async function end(reason,decline=false){
  const callId=active?.id||sessionId;
  const targetConv=boundConv||window.__haruConvId;
  dismiss(reason);
  if(callId&&targetConv)try{await post(decline?'decline':'end',callId,{},targetConv);}catch(error){if(live)notify(error.message);}
 }
 async function openMicrophone(callId){
  if(recorder?.state==='recording')throw Error('Finish the voice message before calling.');
  if(window.__hjNativeCallAudio)await bridgeCall('prepareCallAudio',{callId});
  if(sessionId!==callId)throw new DOMException('Call closed.','AbortError');
  return navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
 }
 async function makePeer(callId,stream){
  const convId=boundConv||window.__haruConvId;
  configuration??=callRequest('call/config',null,undefined,convId).catch(error=>{configuration=undefined;throw error;});
  const config=await configuration;
  if(sessionId!==callId){stream.getTracks().forEach(track=>track.stop());return;}
  const rtc=new RTCPeerConnection(config);connection=rtc;
  const partner=active?(active.from===account?active.to:active.from):(callPartnerId||peer||latest?.convTitle||'Call');
  void bridgeCall('activeCallScreen',{enabled:true,callId,client,convId,partner,partnerName:label(partner,active)||callPartnerName||defaultName()}).then(result=>{
   if(connection!==rtc)return;
   speakerAvailable=Boolean(result?.speakerAvailable);
   if(result?.background===false)window.__hjCallBackgroundUnavailable(callId);
   if(minimized)void bridgeCall('callPresentation',{callId,expanded:false}).catch(()=>{});
   render();
  }).catch(()=>{});
  const track=stream.getAudioTracks()[0];
  if(!track||track.readyState!=='live')throw Error('No active microphone was found.');
  outgoingAudio=rtc.addTrack(track,stream);
  watchMicrophone(stream);
  visuals?.begin(rtc,!active||active.from===account);
  rtc.onicecandidate=event=>{
   if(event.candidate&&sessionId===callId)post('signal',callId,{kind:'ice',value:event.candidate.toJSON()}).catch(()=>{});
  };
  rtc.ontrack=event=>{
   if(connection!==rtc)return;
   if(event.track.kind==='video'){visuals?.track(event.track);return;}
   audio.srcObject=new MediaStream([event.track]);
   monitorVoice(event.receiver,rtc);
   if(event.track.muted)event.track.addEventListener('unmute',()=>{
    if(connection===rtc&&audio.paused)void playCallAudio();
   },{once:true});
   void playCallAudio();
  };
  const canRenegotiate=()=>Boolean(connection===rtc&&sessionId===callId&&startedAt&&active?.renegotiate);
  async function attemptIceRestart(){
   if(!canRenegotiate()||negotiating||active?.from!==account)return;
   if((!restartOffer&&rtc.signalingState!=='stable')||iceRestarts>=6||Date.now()-lastIceRestart<5000)return;
   negotiating=true;lastIceRestart=Date.now();iceRestarts++;
   try{
    if(!restartOffer){
     const offer=await rtc.createOffer({iceRestart:true});
     if(connection!==rtc||sessionId!==callId)return;
     await rtc.setLocalDescription(offer);
     if(connection!==rtc||sessionId!==callId)return;
     restartOffer={type:rtc.localDescription.type,sdp:rtc.localDescription.sdp};
    }
    await postRestartDescription(callId,'offer',restartOffer);
   }catch{/* Retry the same offer if the signaling request was interrupted. */}
   finally{negotiating=false;}
  }
  function requestIceRestart(){
   if(!canRenegotiate())return;
   if(active?.from===account){void attemptIceRestart();return;}
   if(active?.to===account&&Date.now()-lastRestartRequest>=5000){
    lastRestartRequest=Date.now();
    void post('reconnect',callId).catch(()=>{});
   }
  }
  rtc.__hjRestartIce=attemptIceRestart;
  rtc.__hjRequestRestart=requestIceRestart;
  function handleInterruption(isFailed){
   if(connection!==rtc)return;
   if(!startedAt){
    if(isFailed)end('Could not connect the call.');
    return;
   }
   sheet.dataset.phase='connecting';
   status('Reconnecting…');
   requestIceRestart();
   if(!retryRestartTimer)retryRestartTimer=setTimeout(()=>{
    retryRestartTimer=undefined;
    if(connection===rtc&&rtc.connectionState!=='connected')requestIceRestart();
   },8000);
   if(!retryRestartTimer2)retryRestartTimer2=setTimeout(()=>{
    retryRestartTimer2=undefined;
    if(connection===rtc&&rtc.connectionState!=='connected')requestIceRestart();
   },22000);
   if(!disconnectTimer)disconnectTimer=setTimeout(()=>{
    disconnectTimer=undefined;
    if(connection===rtc&&rtc.connectionState!=='connected')end('Call disconnected.');
   },60000);
  }
  rtc.oniceconnectionstatechange=()=>{
   if(connection!==rtc)return;
   if(rtc.iceConnectionState==='connected'||rtc.iceConnectionState==='completed'){
    clearTimeout(disconnectTimer);disconnectTimer=undefined;
    clearTimeout(retryRestartTimer);retryRestartTimer=undefined;
    clearTimeout(retryRestartTimer2);retryRestartTimer2=undefined;
    iceRestarts=0;
    if(rtc.connectionState==='connected'||startedAt){
     sheet.dataset.phase='connected';
     status('Connected');
    }
    return;
   }
   if(rtc.iceConnectionState==='disconnected'||rtc.iceConnectionState==='failed')handleInterruption(rtc.iceConnectionState==='failed');
  };
  rtc.onconnectionstatechange=()=>{
   if(connection!==rtc)return;
   if(rtc.connectionState==='connected'){
    clearTimeout(disconnectTimer);disconnectTimer=undefined;
    clearTimeout(retryRestartTimer);retryRestartTimer=undefined;
    clearTimeout(retryRestartTimer2);retryRestartTimer2=undefined;
    iceRestarts=0;
    if(!startedAt){
     void post('connected',callId).catch(()=>{});
     void bridgeCall('callConnected',{callId,at:Date.now()}).catch(()=>{});
    }
    if(!heartbeatTimer){
     heartbeatTimer=setInterval(()=>{
      if(sessionId===callId&&boundConv&&(connection?.connectionState==='connected'||startedAt)){
       void post('heartbeat',callId,{},boundConv).catch(()=>{});
      }
     },25000);
    }
    startedAt??=Date.now();callAudioReady=true;
    sheet.dataset.phase='connected';
    status('Connected');
    if(durationView.hidden)durationView.textContent='0:00';
    durationView.hidden=false;
    if(topDuration){if(topDuration.hidden)topDuration.textContent='0:00';topDuration.hidden=false;}
    updateDuration();syncStrip();
    control('speaker').hidden=!speakerAvailable;
    if(callDock)callDock.hidden=false;
    visuals?.render(true);
    micToggle.parentElement.hidden=!navigator.mediaDevices.enumerateDevices;
    if(audio.paused)void playCallAudio();
   }
   if(rtc.connectionState==='disconnected')handleInterruption(false);
   if(rtc.connectionState==='failed')handleInterruption(true);
  };
  return rtc;
 }
 async function sendDescription(rtc,callId,kind){
  await rtc.setLocalDescription(kind==='offer'?await rtc.createOffer():await rtc.createAnswer());
  if(connection===rtc)await post('signal',callId,{kind,value:{type:rtc.localDescription.type,sdp:rtc.localDescription.sdp}});
 }
 function postRestartDescription(callId,kind,value){
  return callRequest('call/signal',{id:callId,client,kind,value},AbortSignal.timeout(5000));
 }
 async function applySignals(call,signals){
  const rtc=connection;
  if(!rtc||sessionId!==call.id)return;
  for(const event of signals){
   if(event.v<=processed)continue;
   if(event.kind==='ice'){
    if(rtc.remoteDescription)await rtc.addIceCandidate(event.value).catch(()=>{});
    else ice.push(event.value);
   }else if(event.kind==='offer'){
    const restarting=observedAnswer&&startedAt&&call.to===account;
    const allowOffer=!observedAnswer||(restarting&&rtc.signalingState==='stable');
    if(restarting&&restartAnswer?.version===event.v){
     await postRestartDescription(call.id,'answer',restartAnswer.value);
     restartAnswer=undefined;
     processed=event.v;
     continue;
    }
    if(allowOffer){
     await rtc.setRemoteDescription(event.value);
     for(const candidate of ice.splice(0))await rtc.addIceCandidate(candidate).catch(()=>{});
     if(!observedAnswer){
      observedAnswer=true;
      visuals?.acceptOffer(rtc);
     }
     if(restarting){
      await rtc.setLocalDescription(await rtc.createAnswer());
      if(connection!==rtc)return;
      restartAnswer={version:event.v,value:{type:rtc.localDescription.type,sdp:rtc.localDescription.sdp}};
      await postRestartDescription(call.id,'answer',restartAnswer.value);
      restartAnswer=undefined;
     }else await sendDescription(rtc,call.id,'answer');
    }
   }else if(event.kind==='answer'){
    if(rtc.signalingState==='have-local-offer'){
     await rtc.setRemoteDescription(event.value);
     restartOffer=undefined;
     for(const candidate of ice.splice(0))await rtc.addIceCandidate(candidate).catch(()=>{});
    }
   }
   processed=event.v;
  }
 }
 const shouldOpenFullChat=()=>document.documentElement.dataset.hjChatBubble==='true'&&window.__hjNativeCallBackground;
 async function startCall(){
  if(starting||active||!account)return;
  if(shouldOpenFullChat()){
   try{await bridgeCall('chatCallFull');return;}catch(error){notify(error.message);return;}
  }
  boundConv=window.__haruConvId||boundConv;
  if(!boundConv)return;
  callPartnerId=peer||'';
  callPartnerName=defaultName();
  callPartnerRev=latest?.profiles?.[callPartnerId]||'';
  starting=true;
  const callId=crypto.randomUUID().replaceAll('-','');
  sessionId=callId;
  render();
  try{
   const stream=await openMicrophone(callId);
   if(sessionId!==callId){stream.getTracks().forEach(track=>track.stop());return;}
   microphone=stream;
   const rtc=await makePeer(callId,stream);if(!rtc)return;
   await post('start',callId,{renegotiate:true});
   if(sessionId!==callId){await post('end',callId);return;}
   void bridgeCall('callSignaled',{callId}).catch(()=>{});
   await sendDescription(rtc,callId,'offer');
  }catch(error){
   if(sessionId===callId){
    if(active&&active.id!==callId){
     release();starting=false;render();
    }else end(error.name==='NotAllowedError'?'Microphone access is needed for calls.':error.message);
   }
  }
  finally{if(sessionId===callId){starting=false;render();}}
 }
 launch.onclick=()=>{
  if(isCurrentGroup()){
   if(voiceJoined&&voiceConvId===window.__haruConvId)expand();
   else void joinVoiceRoom();
  }else void startCall();
 };

 // ===== DISCORD-STYLE JOINABLE GROUP VOICE ROOM ENGINE =====
 function voiceMemberLabel(uname,room){
  return room?.nicknames?.[uname]||displayName(uname)||uname;
 }
 function voiceMemberAvatar(uname,room){
  const rev=room?.profiles?.[uname]||latest?.profiles?.[uname];
  return /^[a-f0-9]{32}$/.test(rev||'')?'/api/haru/profile/'+encodeURIComponent(uname)+'?v='+rev:'';
 }
 function renderVoiceLounge(){
  if(!lounge)return;
  const showingSameRoom=Boolean(window.__haruConvId&&boundConv===window.__haruConvId);
  const room=showingSameRoom?voiceRoomState:null;
  const participants=room?.participants||[];
  if(!participants.length||!isCurrentGroup()||(voiceJoined&&voiceConvId===window.__haruConvId)){
   lounge.hidden=true;
   return;
  }
  lounge.hidden=false;
  const inThisVoice=Boolean(voiceJoined&&voiceConvId===window.__haruConvId);
  if(vlTitle)vlTitle.textContent=inThisVoice?'Voice Connected':'Voice Lounge';
  const names=participants.map(p=>voiceMemberLabel(p.user,room));
  if(vlStatus){
   if(participants.length===1){
    vlStatus.textContent=participants[0].user===account?'Waiting for others to join…':(names[0]+' is in voice · Waiting for others');
   }else{
    vlStatus.textContent=names.slice(0,3).join(', ')+(names.length>3?' +'+(names.length-3):'')+' · '+participants.length+' in voice';
   }
  }
  if(vlAvatars){
   vlAvatars.replaceChildren();
   for(const p of participants.slice(0,4)){
    const chip=document.createElement('span');
    chip.className='vl-av';
    chip.textContent=voiceMemberLabel(p.user,room).charAt(0).toUpperCase();
    const src=voiceMemberAvatar(p.user,room);
    if(src){
     const im=document.createElement('img');im.src=src;im.alt='';im.onerror=()=>im.remove();
     chip.append(im);
    }
    vlAvatars.append(chip);
   }
  }
  if(vlJoinBtn)vlJoinBtn.hidden=inThisVoice||callBusy();
  if(vlOpenBtn)vlOpenBtn.hidden=!inThisVoice;
  if(vlLeaveBtn)vlLeaveBtn.hidden=!inThisVoice;
 }
 function renderVoiceSheet(){
  if(!voiceSheet||!voiceJoined)return;
  const room=voiceRoomState||{participants:[{user:account,muted:voiceMuted}]};
  const participants=room.participants?.length?room.participants:[{user:account,muted:voiceMuted}];
  if(voiceTitle)voiceTitle.textContent=voiceGroupName||'Group Voice';
  if(voiceCount)voiceCount.textContent=participants.length+(participants.length===1?' in voice':' in voice');
  if(voiceWaitNote)voiceWaitNote.hidden=participants.length>1;
  if(voiceGrid){
   voiceGrid.replaceChildren();
   for(const p of participants){
    const tile=document.createElement('div');
    tile.className='vs-tile'+(p.user===account?' is-me':'')+(p.muted?' is-muted':'');
    const av=document.createElement('div');
    av.className='vs-avatar';
    const name=voiceMemberLabel(p.user,room);
    av.textContent=name.charAt(0).toUpperCase();
    const src=voiceMemberAvatar(p.user,room);
    if(src){
     const im=document.createElement('img');im.src=src;im.alt='';im.onerror=()=>im.remove();
     av.append(im);
    }
    const labelEl=document.createElement('strong');
    labelEl.textContent=name+(p.user===account?' (You)':'');
    const subEl=document.createElement('small');
    const peerConn=p.user===account?null:voicePeers.get(p.user);
    subEl.textContent=p.muted?'Muted':(p.user===account?'Connected':(peerConn?.rtc?.connectionState==='connected'?'Connected':'Connecting…'));
    tile.append(av,labelEl,subEl);
    voiceGrid.append(tile);
   }
  }
  syncMute();
  if(vsDeafen){
   vsDeafen.setAttribute('aria-pressed',String(voiceDeafened));
   const sp=vsDeafen.querySelector('span:last-child');
   if(sp)sp.textContent=voiceDeafened?'Listen':'Deafen';
  }
  if(vsSpeaker){
   vsSpeaker.hidden=!speakerAvailable;
   vsSpeaker.setAttribute('aria-pressed',String(voiceSpeaker));
  }
  updateDuration();
 }
 function closeVoicePeer(uname){
  const entry=voicePeers.get(uname);
  if(!entry)return;
  voicePeers.delete(uname);
  try{entry.rtc.onicecandidate=entry.rtc.ontrack=entry.rtc.onconnectionstatechange=null;entry.rtc.close();}catch{}
  try{entry.audio.pause();entry.audio.srcObject=null;entry.audio.remove();}catch{}
 }
 async function ensureVoicePeer(targetUser,roomId){
  let entry=voicePeers.get(targetUser);
  if(entry)return entry;
  const convId=voiceConvId||boundConv;
  configuration??=callRequest('call/config',null,undefined,convId).catch(error=>{configuration=undefined;throw error;});
  const config=await configuration;
  if(!voiceJoined||voiceRoomId!==roomId)return null;
  if(voicePeers.has(targetUser))return voicePeers.get(targetUser);
  const rtc=new RTCPeerConnection(config);
  const remoteAudio=document.createElement('audio');
  remoteAudio.autoplay=true;remoteAudio.playsInline=true;remoteAudio.muted=voiceDeafened;
  remoteAudio.hidden=true;document.body.append(remoteAudio);
  entry={rtc,audio:remoteAudio,iceQueue:[],remoteSet:false};
  voicePeers.set(targetUser,entry);
  const track=voiceMic?.getAudioTracks()?.[0];
  if(track)rtc.addTrack(track,voiceMic);
  rtc.onicecandidate=ev=>{
   if(ev.candidate&&voiceJoined&&voiceRoomId===roomId){
    void callRequest('call/voice/signal',{id:roomId,client,to:targetUser,kind:'ice',value:ev.candidate.toJSON()},undefined,convId).catch(()=>{});
   }
  };
  rtc.ontrack=ev=>{
   if(voicePeers.get(targetUser)!==entry)return;
   remoteAudio.srcObject=new MediaStream([ev.track]);
   remoteAudio.muted=voiceDeafened;
   void remoteAudio.play().catch(()=>{});
   renderVoiceSheet();
  };
  rtc.onconnectionstatechange=()=>{
   if(voicePeers.get(targetUser)!==entry)return;
   renderVoiceSheet();
  };
  return entry;
 }
 async function syncVoicePeers(room){
  if(!voiceJoined||!room||room.id!==voiceRoomId)return;
  const others=new Set((room.participants||[]).map(p=>p.user).filter(u=>u&&u!==account));
  for(const existing of [...voicePeers.keys()]){
   if(!others.has(existing))closeVoicePeer(existing);
  }
  for(const other of others){
   const had=voicePeers.has(other);
   const entry=await ensureVoicePeer(other,room.id);
   if(!entry||had||!voiceJoined)continue;
   if(account<other){
    try{
     const offer=await entry.rtc.createOffer();
     if(!voiceJoined||voicePeers.get(other)!==entry)continue;
     await entry.rtc.setLocalDescription(offer);
     await callRequest('call/voice/signal',{id:room.id,client,to:other,kind:'offer',value:{type:entry.rtc.localDescription.type,sdp:entry.rtc.localDescription.sdp}},undefined,voiceConvId);
    }catch{}
   }
  }
 }
 async function applyVoiceSignals(room){
  if(!voiceJoined||!room?.signals?.length)return;
  for(const sig of room.signals){
   if(sig.v<=voiceSignalCursor)continue;
   voiceSignalCursor=sig.v;
   const from=sig.from;
   if(!from||from===account)continue;
   const entry=await ensureVoicePeer(from,room.id);
   if(!entry||!voiceJoined)continue;
   try{
    if(sig.kind==='offer'){
     await entry.rtc.setRemoteDescription(sig.value);
     entry.remoteSet=true;
     for(const cand of entry.iceQueue.splice(0))await entry.rtc.addIceCandidate(cand).catch(()=>{});
     const ans=await entry.rtc.createAnswer();
     if(!voiceJoined||voicePeers.get(from)!==entry)continue;
     await entry.rtc.setLocalDescription(ans);
     await callRequest('call/voice/signal',{id:room.id,client,to:from,kind:'answer',value:{type:entry.rtc.localDescription.type,sdp:entry.rtc.localDescription.sdp}},undefined,voiceConvId);
    }else if(sig.kind==='answer'){
     if(entry.rtc.signalingState==='have-local-offer'){
      await entry.rtc.setRemoteDescription(sig.value);
      entry.remoteSet=true;
      for(const cand of entry.iceQueue.splice(0))await entry.rtc.addIceCandidate(cand).catch(()=>{});
     }
    }else if(sig.kind==='ice'){
     if(entry.remoteSet)await entry.rtc.addIceCandidate(sig.value).catch(()=>{});
     else entry.iceQueue.push(sig.value);
    }
   }catch{}
  }
 }
 async function joinVoiceRoom(){
  if(voiceJoined||voiceJoining||active||starting||!account)return;
  const targetConv=window.__haruConvId||boundConv;
  if(!targetConv)return;
  if(shouldOpenFullChat()){
   try{await bridgeCall('chatCallFull');return;}catch(error){notify(error.message);return;}
  }
  voiceJoining=true;
  boundConv=targetConv;
  voiceConvId=targetConv;
  voiceGroupName=latest?.convTitle||document.querySelector('#partner')?.textContent||'Group Voice';
  voiceSignalCursor=0;
  try{
   if(recorder?.state==='recording')throw Error('Finish the voice message before joining voice.');
   const tempId=crypto.randomUUID().replaceAll('-','');
   if(window.__hjNativeCallAudio)await bridgeCall('prepareCallAudio',{callId:tempId});
   let stream=null,startMuted=false;
   try{
    stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
   }catch(micErr){
    if(micErr?.name==='NotFoundError'||micErr?.name==='DevicesNotFoundError'){
     // Allow joining a Discord-style voice lounge in listen-only muted mode when no mic is attached.
     startMuted=true;
    }else throw micErr;
   }
   if(!voiceJoining){stream?.getTracks().forEach(t=>t.stop());return;}
   voiceMic=stream;
   voiceMuted=startMuted;voiceDeafened=false;voiceMinimized=false;
   pollController?.abort();
   const res=await callRequest('call/voice/join',{client,muted:startMuted},undefined,targetConv);
   voiceRoomState=res.voiceRoom;
   voiceRoomId=res.voiceRoom?.id||tempId;
   voiceStartedAt=Date.now();
   voiceJoined=true;
   voiceJoining=false;
   launch.hidden=true;launch.disabled=true;
   void bridgeCall('activeCallScreen',{enabled:true,callId:voiceRoomId,client,convId:targetConv,partner:'group',partnerName:voiceGroupName,group:true}).then(result=>{
    if(!voiceJoined)return;
    speakerAvailable=Boolean(result?.speakerAvailable);
    void bridgeCall('callSignaled',{callId:voiceRoomId}).catch(()=>{});
    void bridgeCall('callConnected',{callId:voiceRoomId,at:voiceStartedAt}).catch(()=>{});
    renderVoiceSheet();
   }).catch(()=>{});
   clearInterval(voiceHeartbeatTimer);
   voiceHeartbeatTimer=setInterval(()=>{
    if(voiceJoined&&voiceConvId)void callRequest('call/voice/heartbeat',{client},undefined,voiceConvId).catch(()=>{});
   },25000);
   renderVoiceLounge();
   renderVoiceSheet();
   if(voiceSheet&&!voiceSheet.open){
    for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
    voiceSheet.showModal();
   }
   await syncVoicePeers(voiceRoomState);
   pollController?.abort();
  }catch(error){
   voiceJoining=false;
   voiceMic?.getTracks().forEach(t=>t.stop());voiceMic=null;
   const msg=error.name==='NotAllowedError'?'Microphone access is needed to join voice.':(error.message||'Could not join voice room.');
   feedback.textContent=msg;feedback.hidden=false;
   clearTimeout(feedbackTimer);feedbackTimer=setTimeout(()=>{feedback.hidden=true;feedback.textContent='';},3600);
  }
 }
 async function leaveVoiceRoom(){
  const targetConv=voiceConvId;
  const releasedId=voiceRoomId;
  voiceJoined=false;voiceJoining=false;voiceMinimized=false;
  clearInterval(voiceHeartbeatTimer);voiceHeartbeatTimer=undefined;
  for(const uname of [...voicePeers.keys()])closeVoicePeer(uname);
  voiceMic?.getTracks().forEach(t=>t.stop());voiceMic=null;
  voiceMuted=false;voiceDeafened=false;voiceSpeaker=false;voiceStartedAt=0;voiceRoomId='';voiceConvId='';voiceGroupName='';voiceSignalCursor=0;
  if(voiceSheet?.open)voiceSheet.close();
  if(releasedId)void bridgeCall('activeCallScreen',{enabled:false,callId:releasedId}).catch(()=>{});
  syncStrip();
  if(targetConv)try{await callRequest('call/voice/leave',{client},undefined,targetConv);}catch{}
  const currentConv=window.__haruConvId||'';
  if(currentConv&&currentConv!==boundConv){
   rebindPoll(currentConv);
  }else{
   const isPreview=document.querySelector('#haruPreviewBar')&&!document.querySelector('#haruPreviewBar').hidden;
   launch.hidden=!account||!currentConv||isPreview;
   launch.disabled=!account||!currentConv||isPreview;
   renderVoiceLounge();
  }
 }
 function toggleVoiceMute(){
  if(!voiceJoined)return;
  const tracks=voiceMic?.getAudioTracks();if(!tracks?.length)return;
  voiceMuted=!voiceMuted;
  for(const t of tracks)t.enabled=!voiceMuted;
  syncMute();renderVoiceSheet();
  if(voiceConvId)void callRequest('call/voice/state',{client,muted:voiceMuted},undefined,voiceConvId).catch(()=>{});
 }
 function toggleVoiceDeafen(){
  if(!voiceJoined)return;
  voiceDeafened=!voiceDeafened;
  for(const entry of voicePeers.values())entry.audio.muted=voiceDeafened;
  renderVoiceSheet();
 }
 if(vlJoinBtn)vlJoinBtn.onclick=()=>void joinVoiceRoom();
 if(vlOpenBtn)vlOpenBtn.onclick=()=>expand();
 if(vlLeaveBtn)vlLeaveBtn.onclick=()=>void leaveVoiceRoom();
 if(vsMinimize)vsMinimize.onclick=()=>minimize();
 if(vsMute)vsMute.onclick=toggleVoiceMute;
 if(vsDeafen)vsDeafen.onclick=toggleVoiceDeafen;
 if(vsLeave)vsLeave.onclick=()=>void leaveVoiceRoom();
 if(vsSpeaker)vsSpeaker.onclick=async()=>{
  if(!speakerAvailable||!voiceJoined)return;
  vsSpeaker.disabled=true;
  try{
   const res=await bridgeCall('callSpeaker',{enabled:!voiceSpeaker});
   voiceSpeaker=Boolean(res?.speakerEnabled);
   renderVoiceSheet();
  }catch{}finally{vsSpeaker.disabled=false;}
 };
 voiceSheet?.addEventListener('cancel',ev=>{ev.preventDefault();minimize();});
 voiceSheet?.addEventListener('close',()=>{if(voiceJoined&&!voiceMinimized)minimize(false);});
 document.addEventListener('haru:room-details',()=>{syncLaunchAppearance();renderVoiceLounge();});
 async function answer(){
  if(answering||active?.to!==account||active.phase!=='ringing')return;
  const callId=active.id;
  if(shouldOpenFullChat()){
   try{await bridgeCall('chatCallFull',{callId});return;}catch(error){status(error.message);return;}
  }
  stopBrowserRing();
  if(hasNative())void bridgeCall('dismissCall',{id:callId}).catch(()=>{});
  answering=true;sessionId=callId;render();
  try{
   const stream=await openMicrophone(callId);
   if(sessionId!==callId){stream.getTracks().forEach(track=>track.stop());return;}
   microphone=stream;
   const rtc=await makePeer(callId,stream);if(!rtc)return;
   await post('answer',callId,{renegotiate:true});
   if(sessionId!==callId){await post('end',callId);return;}
   void bridgeCall('callSignaled',{callId}).catch(()=>{});
   // Re-read the offer and candidates that arrived while the microphone prompt was open.
   cursor=-1;
   await applySignals(active,recentSignals);
  }catch(error){
   if(sessionId!==callId)return;
   release();answering=false;
   if(active?.phase==='ringing'){render();status(error.name==='NotAllowedError'?'Microphone access is needed to answer.':error.message);}
   else end(error.message);
  }finally{if(sessionId===callId){answering=false;render();}}
 }
 control('answer').onclick=answer;
 control('decline').onclick=()=>end('',true);
 control('hangup').onclick=()=>end();
 function setDeafened(value){
  deafened=value;
  audio.muted=value;
  const button=control('deafen');
  button.setAttribute('aria-pressed',String(value));
  button.setAttribute('aria-label',value?'Restore incoming audio':'Deafen incoming audio');
  labelControl('deafen',value?'Listen':'Deafen');
 }
 control('deafen').onclick=()=>{
  setDeafened(!deafened);
  if(!deafened&&audio.paused)void playCallAudio(true);
 };
 function toggleMute(){
  if(voiceJoined){toggleVoiceMute();return;}
  const tracks=microphone?.getAudioTracks();if(!tracks?.length)return;
  micMuted=!micMuted;
  for(const track of tracks)track.enabled=!micMuted;
  syncMute();
 }
 control('mute').onclick=stripControl('mute').onclick=toggleMute;
 stripControl('expand').onclick=expand;
 stripControl('hangup').onclick=()=>{if(voiceJoined)void leaveVoiceRoom();else void end();};
 control('minimize').onclick=()=>minimize();
 control('speaker').onclick=async()=>{
  if(!speakerAvailable||!callAudioReady)return;
  const button=control('speaker'),rtc=connection;
  button.disabled=true;
  try{
   const result=await bridgeCall('callSpeaker',{enabled:button.getAttribute('aria-pressed')!=='true'});
   if(connection===rtc){
    button.setAttribute('aria-pressed',String(Boolean(result?.speakerEnabled)));status('Connected');
    if(audio.paused)void playCallAudio();
   }
  }catch(error){if(connection===rtc)status(error.message);}
  finally{button.disabled=false;}
 };
 control('listen').onclick=()=>playCallAudio(true);
 audio.addEventListener('playing',()=>{
  if(canPlayCall()){needsPlayback=false;updateAudioNotice();}
 });
 sheet.addEventListener('cancel',event=>{event.preventDefault();minimize();});
 sheet.addEventListener('close',()=>{if(!sheet.open&&canMinimize()&&!minimized)minimize(false);});
 setInterval(updateDuration,1000);
 let recentSignals=[];
 let callPollToken=0;
 function rebindPoll(convId){
  callPollToken++;
  pollController?.abort();
  boundConv=convId||'';
  cursor=-1;epoch=undefined;recentSignals=[];
  if(!boundConv){launch.hidden=true;launch.disabled=true;return;}
  account=undefined;
  poll(callPollToken,boundConv);
 }
 async function poll(token,convId){
  while(token===callPollToken&&convId&&convId===boundConv){
   const controller=pollController=new AbortController();
   const reqStartedAt=Date.now();
   try{
    const signal=AbortSignal.any?AbortSignal.any([controller.signal,AbortSignal.timeout(18000)]):controller.signal;
    const feed=await callRequest('call/feed?'+new URLSearchParams({client,after:cursor,epoch:epoch||'',wait:'1'}),null,signal,convId);
    if(token!==callPollToken||convId!==boundConv)return;
    const previousEpoch=epoch;
    cursor=epoch===feed.epoch?Math.max(cursor,feed.version):feed.version;epoch=feed.epoch;
    if(!account){
     account=feed.user;
     syncLaunchAppearance();
     const isPreview=document.querySelector('#haruPreviewBar')&&!document.querySelector('#haruPreviewBar').hidden;
     if(!callBusy()&&!isPreview){launch.hidden=false;launch.disabled=false;}
    }
    const nextVoiceRoom=feed.voiceRoom||null;
    if(voiceJoined&&convId===voiceConvId){
     if(nextVoiceRoom&&nextVoiceRoom.joined){
      voiceRoomState=nextVoiceRoom;
      void syncVoicePeers(voiceRoomState);
      void applyVoiceSignals(voiceRoomState);
      renderVoiceSheet();
      syncStrip();
     }else if(!nextVoiceRoom&&reqStartedAt>voiceStartedAt+2000){
      voiceRoomState=null;
      void leaveVoiceRoom();
     }
    }else{
     voiceRoomState=nextVoiceRoom;
    }
    renderVoiceLounge();
    const call=feed.call;
    if(call?.phase==='ringing'&&call.serverNow){
     // Project the server deadline onto this phone once, even with skewed clocks.
     const until=Date.now()+Math.max(0,call.until-call.serverNow);
     call.until=active?.id===call.id&&active.phase==='ringing'?Math.min(active.until,until):until;
    }
    const observedId=active?.id||sessionId;
    const rtcConnected=connection?.connectionState==='connected'||connection?.iceConnectionState==='connected'||connection?.iceConnectionState==='completed';
    if(observedId&&feed.ended?.id===observedId&&call?.id!==observedId){
     const reason=feed.ended.reason;
     // Never tear down a live P2P WebRTC voice call due to a server HTTP heartbeat timeout alone.
     if(reason==='disconnected'&&rtcConnected){
      continue;
     }
     const message=reason==='declined'?'Call declined.':
      reason==='missed'?(active?.to===account?'Missed voice call.':'No answer.'):
      reason==='disconnected'?'Call disconnected.':'Call ended.';
     dismiss(message);
    }
    if(!call){
     setRinging(null);
     // Keep an active peer-to-peer WebRTC call alive if Render restarted or heartbeats paused mid-call.
     if(active&&!rtcConnected)dismiss();
     if(startFromBubble){startFromBubble=false;void startCall();}
     continue;
    }
    startFromBubble=false;
    if(call.id!==active?.id)recentSignals=[];
    recentSignals.push(...feed.signals.filter(event=>!recentSignals.some(saved=>saved.v===event.v)));
    recentSignals.sort((a,b)=>a.v-b.v);
    if(call.owned||call.to===account&&call.phase==='ringing'){
     active=call;setRinging(call);render();
     if(answerFromNotice===call.id&&call.phase==='ringing'){
      answerFromNotice=null;void answer();
     }
     if(!answering){
      try{await applySignals(call,recentSignals);}
      catch(signalError){if(signalError instanceof DOMException&&active&&!startedAt)end('Could not connect the call.');}
     }
     if(call.restartAt&&call.restartAt>handledRestartAt&&call.from===account&&connection&&startedAt){
      handledRestartAt=call.restartAt;
      void connection.__hjRestartIce?.();
     }
    }else if(active&&!starting&&!rtcConnected){dismiss('Call opened on another device.');}
    else setRinging(null);
   }catch(error){
    if(token!==callPollToken||convId!==boundConv)return;
    const woke=controller.signal.aborted;
    await new Promise(resolve=>setTimeout(resolve,woke?150:1200));
   }finally{
    if(pollController===controller)pollController=undefined;
   }
  }
 }
 function showToneSelection(result){
  if(!result?.tone)return;
  for(const button of toneButtons)button.setAttribute('aria-pressed',String(button.dataset.tone===result.tone));
  toneButtons.find(button=>button.dataset.tone==='socotel').parentElement.hidden=result.defaultTone!=='socotel';
  const custom=toneButtons.find(button=>button.dataset.tone==='custom');
  custom.parentElement.hidden=!result.customName;
  custom.textContent=result.customName||'Personal sound';
  pickTone.querySelector('span').textContent=result.customName?'Choose another audio file':'Choose audio file';
  pickTone.hidden=false;
  androidSettings.hidden=result.notifications&&result.managedSound;
  settingsStatus.textContent=!result.notifications?'Turn on call sounds in Android to hear this ringtone.':
   result.silentChannel?'The Partner calls channel is silent. Select a sound in Android settings.':
   result.ringerMuted?'This phone is on silent, vibrate, or zero ring volume.':
   !result.managedSound?'Android is using its own ringtone for calls.':'';
 }
 function stopPreview(){
  if(!previewTone)return;
  toneRequest++;
  clearTimeout(previewTimer);
  if(hasNative())void bridgeCall('previewCallTone',{enabled:false}).catch(()=>{});
  if(!ringback)toneAudio.pause();
  previewTone=null;
  for(const button of previewButtons)button.setAttribute('aria-pressed','false');
 }
 for(const button of previewButtons){
  button.setAttribute('aria-pressed','false');
  button.onclick=async()=>{
   const tone=button.dataset.preview,stopping=previewTone===tone;
   stopPreview();
   if(stopping)return;
   const requestNumber=++toneRequest;
   previewTone=tone;button.setAttribute('aria-pressed','true');
   previewTimer=setTimeout(stopPreview,6500);
   try{
    if(hasNative()){
     const result=await bridgeCall('previewCallTone',{enabled:true,tone});
     if(result?.playing||requestNumber!==toneRequest)return;
    }
    if(!toneFiles[tone])throw Error('Could not play this audio file.');
    toneAudio.src='/media/calls/'+toneFiles[tone];toneAudio.loop=false;
    await toneAudio.play();
   }catch(error){if(requestNumber===toneRequest){stopPreview();settingsStatus.textContent=error.message;}}
  };
 }
 toneAudio.onended=stopPreview;
 async function changeTone(action,data){
  stopPreview();
  const buttons=[...toneButtons,pickTone,...previewButtons];
  buttons.forEach(button=>button.disabled=true);
  try{showToneSelection(await bridgeCall(action,data));}
  catch(error){settingsStatus.textContent=error.message;}
  finally{buttons.forEach(button=>button.disabled=false);}
 }
 for(const button of toneButtons)button.onclick=()=>changeTone('selectCallTone',{tone:button.dataset.tone});
 pickTone.onclick=()=>changeTone('pickCallTone');
 androidSettings.onclick=()=>bridgeCall('callToneAndroidSettings').catch(error=>{settingsStatus.textContent=error.message;});
 prefs.addEventListener('close',stopPreview);
 window.__hjOpenCallSettings=async()=>{
  if(!hasNative())return false;
  if(!prefs.open)prefs.showModal();
  await changeTone('callToneStatus');
  return true;
 };
 window.__hjRefreshCallAudio=()=>{
  if(active?.phase==='ringing'&&active.to===account)setRinging(active,true);
  if(prefs.open&&!pickTone.disabled)void changeTone('callToneStatus');
  if(ringback){ringback=null;syncRingback();}
  if(audio.paused)void playCallAudio();
 };
 function closeInput(){
  micPanel.hidden=true;micToggle.setAttribute('aria-expanded','false');micStatus.textContent='';
 }
 micToggle.onclick=async()=>{
  if(!micPanel.hidden){closeInput();return;}
  micPanel.hidden=false;micToggle.setAttribute('aria-expanded','true');
  micSelect.disabled=true;
  try{
   const current=microphone?.getAudioTracks()[0]?.getSettings().deviceId;
   const devices=(await navigator.mediaDevices.enumerateDevices()).filter(device=>device.kind==='audioinput');
   micSelect.replaceChildren(new Option('System default',''));
   for(const [index,device] of devices.entries()){
    if(device.deviceId&&device.deviceId!=='default')micSelect.add(new Option(device.label||'Microphone '+(index+1),device.deviceId));
   }
   micSelect.value=[...micSelect.options].some(option=>option.value===micDeviceId)?micDeviceId:current||'';
   micSelect.disabled=micSwitching;
  }catch{micStatus.textContent='Microphones unavailable.';}
 };
 async function replaceMicrophone(deviceId){
  const rtc=connection,previous=microphone,sender=outgoingAudio;
  if(!rtc||!sender||!previous||micSwitching)return;
  micSwitching=true;micSelect.disabled=micRetry.disabled=control('retry-mic').disabled=true;
  micStatus.textContent='Connecting microphone…';
  let replacement;
  try{
   const input={echoCancellation:true,noiseSuppression:true,autoGainControl:true};
   if(deviceId)input.deviceId={exact:deviceId};
   replacement=await navigator.mediaDevices.getUserMedia({audio:input,video:false});
   if(connection!==rtc)return;
   const track=replacement.getAudioTracks()[0];
   if(!track||track.readyState!=='live')throw Error('No active microphone was found.');
   track.enabled=!micMuted;
   await sender.replaceTrack(track);
   if(connection!==rtc)return;
   track.enabled=!micMuted;
   microphone=replacement;
   micDeviceId=deviceId;
   watchMicrophone(replacement);
   previous.getTracks().forEach(track=>track.stop());
   micSelect.value=micDeviceId;
   micStatus.textContent='Microphone connected.';
  }catch{
   if(connection===rtc){
    micSelect.value=micDeviceId;
    micStatus.textContent='Could not reconnect the microphone.';
    if(micIssue){micIssue=micStatus.textContent;updateAudioNotice();}
   }
  }finally{
   if(replacement!==microphone)replacement?.getTracks().forEach(track=>track.stop());
   if(connection===rtc){micSwitching=false;micSelect.disabled=micRetry.disabled=control('retry-mic').disabled=false;}
  }
 }
 micSelect.onchange=()=>replaceMicrophone(micSelect.value);
 micRetry.onclick=()=>replaceMicrophone(micDeviceId);
 control('retry-mic').onclick=()=>replaceMicrophone('');
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){stopPreview();if(sheet.open||voiceSheet?.open)minimize(false);}
  else{
   pollController?.abort();updateDuration();syncStrip();
   if(audio.paused)void playCallAudio();
   if(sessionId&&boundConv&&(connection?.connectionState==='connected'||startedAt))void post('heartbeat',sessionId,{},boundConv).catch(()=>{});
   if(voiceJoined&&voiceConvId)void callRequest('call/voice/heartbeat',{client},undefined,voiceConvId).catch(()=>{});
  }
  syncRingback();
 });
 window.addEventListener('online',()=>{
  pollController?.abort();
  if(sessionId&&boundConv&&(connection?.connectionState==='connected'||startedAt))void post('heartbeat',sessionId,{},boundConv).catch(()=>{});
  if(voiceJoined&&voiceConvId)void callRequest('call/voice/heartbeat',{client},undefined,voiceConvId).catch(()=>{});
  if(connection&&startedAt&&connection.connectionState!=='connected')connection.__hjRequestRestart?.();
 });
 window.__hjHandleCallBack=()=>{
  if(!sheet.open&&!voiceSheet?.open)return false;
  minimize();
  return true;
 };
 window.__hjKeepCallOpen=canMinimize;
 window.__haruActiveCallConv=()=>voiceJoined?voiceConvId:(callBusy()?boundConv:'');
 window.__haruEndActiveCall=()=>voiceJoined?leaveVoiceRoom():(callBusy()?end():Promise.resolve());
 window.__hjResumeOngoingCall=id=>(id===sessionId||id===voiceRoomId)&&expand();
 window.__hjEndNativeCall=(id,message)=>{
  if(id===voiceRoomId)void leaveVoiceRoom();
  else if(id===sessionId)dismiss(message||'');
 };
 window.__hjCallBackgroundUnavailable=id=>{
  if(id===sessionId){
   feedback.textContent='Keep Chat open to stay on this call. Android couldn’t start background calling.';
   feedback.hidden=false;
  }
 };
 window.__hjStartVoiceCall=()=>{
  if(account){if(!active&&!starting)void startCall();}
  else startFromBubble=true;
  return true;
 };
 window.__hjShowIncomingCall=(callId,autoAnswer)=>{
  if(autoAnswer){
   if(active?.id===callId&&active.phase==='ringing')void answer();
   else answerFromNotice=callId;
  }
  return true;
 };
 document.addEventListener('hj:call-native',()=>{if(active)setRinging(active);});
 window.addEventListener('pagehide',()=>{
  stopBrowserRing();stopPreview();
  if(voiceJoined&&voiceConvId){
   fetch('/api/haru/c/'+encodeURIComponent(voiceConvId)+'/call/voice/leave',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
    body:JSON.stringify({client})}).catch(()=>{});
  }
  const callId=sessionId,convId=boundConv;
  if(callId&&convId)fetch('/api/haru/c/'+encodeURIComponent(convId)+'/call/end',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({id:callId,client})}).catch(()=>{});
  release();
 });
 document.addEventListener('haru:conversation-changed',event=>{
  const nextId=event.detail?.convId||'';
  syncLaunchAppearance();
  if(callBusy()){
   // Keep active call or group voice room running uninterrupted while browsing other conversations.
   if(nextId&&nextId!==boundConv&&(sheet.open||voiceSheet?.open))minimize(false);
   launch.hidden=true;launch.disabled=true;
   syncStrip();renderVoiceLounge();
   return;
  }
  voiceRoomState=null;renderVoiceLounge();
  if(nextId&&nextId===boundConv)return;
  rebindPoll(nextId);
 });
})();
