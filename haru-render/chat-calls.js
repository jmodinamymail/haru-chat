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
 const vsRoomHealth=document.querySelector('#vsRoomHealth');
 const vsRoomRate=document.querySelector('#vsRoomRate');
 const vsBoostBtn=document.querySelector('#vsBoostBtn');
 const vsLayoutBtn=document.querySelector('#vsLayoutBtn');
 const voiceWaitNote=document.querySelector('#voice-wait-note');
 const voiceSheetStatus=document.querySelector('#voice-sheet-status');
 const vsAudioBlockedBar=document.querySelector('#vsAudioBlockedBar');
 const vsAudioUnlockBtn=document.querySelector('#vsAudioUnlockBtn');
 const vsMinimize=document.querySelector('#vsMinimize');
 const vsMute=document.querySelector('#vsMute');
 const vsCamera=document.querySelector('#vsCamera');
 const vsShare=document.querySelector('#vsShare');
 const vsDeafen=document.querySelector('#vsDeafen');
 const vsSpeaker=document.querySelector('#vsSpeaker');
 const vsLeave=document.querySelector('#vsLeave');
 const vsSpotlight=document.querySelector('#vsSpotlight');
 const vsSpotLabel=document.querySelector('#vsSpotLabel');
 const vsSpotAudio=document.querySelector('#vsSpotAudio');
 const vsSpotQuality=document.querySelector('#vsSpotQuality');
 const vsFlipCam=document.querySelector('#vsFlipCam');
 const vsSpotFull=document.querySelector('#vsSpotFull');
 const vsSpotClose=document.querySelector('#vsSpotClose');
 const vsSpotVideo=document.querySelector('#vsSpotVideo');
 const vsInputBtn=document.querySelector('#vsInputBtn');
 const vsInputPanel=document.querySelector('#vsInputPanel');
 const vsInputClose=document.querySelector('#vsInputClose');
 const vsInputModeBadge=document.querySelector('#vsInputModeBadge');
 const vsMicMeterFill=document.querySelector('#vsMicMeterFill');
 const vsMicList=document.querySelector('#vsMicList');
 const vsOutWrap=document.querySelector('#vsOutWrap');
 const vsOutList=document.querySelector('#vsOutList');
 const vsMicRefresh=document.querySelector('#vsMicRefresh');
 const vsMicStatus=document.querySelector('#vsMicStatus');
 const vsOptNs=document.querySelector('#vsOptNs');
 const vsOptEc=document.querySelector('#vsOptEc');
 const vsOptAgc=document.querySelector('#vsOptAgc');
 const vsPeerMenu=document.querySelector('#vsPeerMenu');
 const vsPmClose=document.querySelector('#vsPmClose');
 const vsPmInit=document.querySelector('#vsPmInit');
 const vsPmImg=document.querySelector('#vsPmImg');
 const vsPmName=document.querySelector('#vsPmName');
 const vsPmMeta=document.querySelector('#vsPmMeta');
 const vsPmVolVal=document.querySelector('#vsPmVolVal');
 const vsPmVolRange=document.querySelector('#vsPmVolRange');
 const vsPmMuteBtn=document.querySelector('#vsPmMuteBtn');
 const vsPmRetryBtn=document.querySelector('#vsPmRetryBtn');
 const vsPmSpotBtn=document.querySelector('#vsPmSpotBtn');
 const vsPttWrap=document.querySelector('#vsPttWrap');
 const vsPttBtn=document.querySelector('#vsPttBtn');
 const vsPttLabel=document.querySelector('#vsPttLabel');
 const callPttWrap=sheet.querySelector('#callPttWrap');
 const callPttBtn=sheet.querySelector('#callPttBtn');
 const callPttLabel=sheet.querySelector('#callPttLabel');
 const callInputModeTag=sheet.querySelector('#call-input-mode-tag');
 const callOutputWrap=sheet.querySelector('#call-output-wrap');
 const callOutputSelect=sheet.querySelector('#call-output-device');
 const callOptNs=sheet.querySelector('#call-opt-ns');
 const callOptEc=sheet.querySelector('#call-opt-ec');
 const callOptAgc=sheet.querySelector('#call-opt-agc');
 const callQualityBadge=sheet.querySelector('#call-quality-badge');
 const phoneIconSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h4l2 5-3 2a13 13 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2Z"/></svg>';
 const voiceJoinIconSvg='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="13" width="4" height="6" rx="1.8"/><rect x="17" y="13" width="4" height="6" rx="1.8"/><path d="M10 13.5v3M12 12v6M14 13.5v3"/></svg>';
 const stripPicture=strip.querySelector('img');
 const stripInitial=strip.querySelector('.call-strip-avatar span');
 const labelControl=(name,label)=>{control(name).querySelector('.call-control-label').textContent=label;};
 const settingsStatus=prefs.querySelector('[role=status]');
 const toneFiles={haru:'haru_chime.wav',pulse:'haru_pulse.wav',glass:'glass_bells.mp3',landline:'landline.ogg',socotel:'socotel.ogg',ringback:'ringback.wav'};
 const TONE_LABELS={haru:'Haru Chime',pulse:'Horizon Pulse',glass:'Glass Bells',landline:'Classic Landline',socotel:'Retro Bell',custom:'Personal sound'};
 const getSavedTone=()=>{
  try{
   const saved=localStorage.getItem('haru-call-tone');
   if(saved&&saved!=='ringback'&&toneFiles[saved])return saved;
  }catch{}
  return 'haru';
 };
 const setSavedTone=tone=>{
  if(!tone||tone==='ringback'||!toneFiles[tone])return;
  try{localStorage.setItem('haru-call-tone',tone);}catch{}
  document.dispatchEvent(new CustomEvent('haru:ringtone-changed',{detail:tone}));
 };
 window.__haruSelectedRingtone=()=>TONE_LABELS[getSavedTone()]||'Haru Chime';
 const toneAudio=new Audio();
 toneAudio.volume=.68;
 const toneButtons=[...prefs.querySelectorAll('[data-tone]')];
 const previewButtons=[...prefs.querySelectorAll('[data-preview]')];
 const pickTone=prefs.querySelector('#pick-call-tone');
 const androidSettings=prefs.querySelector('#call-android-settings');
 const silenceBtn=sheet.querySelector('#call-silence-btn');
 const unmuteRingBtn=sheet.querySelector('#call-unmute-ring-btn');
 const callEyebrow=sheet.querySelector('.call-eyebrow');
 const micToggle=sheet.querySelector('#call-input-toggle');
 const micPanel=sheet.querySelector('#call-input-panel');
 const micClose=sheet.querySelector('#call-input-close');
 const micSelect=sheet.querySelector('#call-input-device');
 const micRetry=sheet.querySelector('#call-input-retry');
 const micNotice=sheet.querySelector('.call-audio-notice');
 const micStatus=micPanel.querySelector('[role=status]');
 let previewTone,previewTimer,toneRequest=0,ringback,ringTimer,ringGeneration=0;
 const audio=sheet.querySelector('audio');
 const picture=sheet.querySelector('#call-partner-img')||sheet.querySelector('.call-portrait img');
 const glyph=sheet.querySelector('#call-partner-initial')||sheet.querySelector('.call-initial');
 const nameView=sheet.querySelector('h2');
 const stateView=sheet.querySelector('.call-state [role=status]');
 const durationView=sheet.querySelector('.call-state time');
 const topPill=sheet.querySelector('.call-top-pill');
 const topName=sheet.querySelector('.call-top-name');
 const topDuration=sheet.querySelector('.call-top-pill time');
 const callDock=sheet.querySelector('.call-dock');
 const callPrimaryActions=sheet.querySelector('.call-primary-actions');
 const dmVoiceGrid=sheet.querySelector('#dm-voice-grid');
 const dmSelfTile=sheet.querySelector('#call-self-tile');
 const dmSelfInitial=sheet.querySelector('#call-self-initial');
 const dmSelfImg=sheet.querySelector('#call-self-img');
 const dmSelfMuteBadge=sheet.querySelector('#call-self-mute-badge');
 const dmSelfNameEl=sheet.querySelector('#call-self-name');
 const dmSelfStatusEl=sheet.querySelector('#call-self-status');
 const dmPartnerTile=sheet.querySelector('#call-partner-tile');
 const dmPartnerTop=sheet.querySelector('#call-partner-top');
 const dmPartnerSig=sheet.querySelector('#call-partner-sig');
 const dmPartnerNet=sheet.querySelector('#call-partner-net');
 const dmStageRate=sheet.querySelector('#call-stage-rate');
 const dmPartnerMixerBtn=sheet.querySelector('#call-partner-mixer-btn');
 const dmPartnerVolLbl=sheet.querySelector('#call-partner-vol-lbl');
 const dmSelfMutedChip=sheet.querySelector('#call-self-muted-chip');
 const dmHeroTime=sheet.querySelector('#call-hero-time');
 const dmPartnerMuteBadge=sheet.querySelector('#call-partner-mute-badge');
 const dmPartnerNameEl=sheet.querySelector('#call-partner-name');
 const dmPartnerStatusEl=sheet.querySelector('#call-partner-status');
 const dmStatusPillText=sheet.querySelector('#call-status-pill-text');
 const dmMetaRate=sheet.querySelector('#call-meta-rate');
 const callMicMeterFill=sheet.querySelector('#callMicMeterFill');
 const dmPeerMenu=sheet.querySelector('#dmPeerMenu');
 const dmPmClose=sheet.querySelector('#dmPmClose');
 const dmPmInit=sheet.querySelector('#dmPmInit');
 const dmPmImg=sheet.querySelector('#dmPmImg');
 const dmPmName=sheet.querySelector('#dmPmName');
 const dmPmMeta=sheet.querySelector('#dmPmMeta');
 const dmPmVolVal=sheet.querySelector('#dmPmVolVal');
 const dmPmVolRange=sheet.querySelector('#dmPmVolRange');
 const dmPmMuteBtn=sheet.querySelector('#dmPmMuteBtn');
 const dmPmRetryBtn=sheet.querySelector('#dmPmRetryBtn');
 const feedback=document.querySelector('#call-feedback');
 const client=crypto.randomUUID().replaceAll('-','');
 const query=new URLSearchParams(location.search);
 let answerFromNotice=query.get('answer')==='1'?query.get('call'):null;
 let startFromBubble=Boolean(window.HJApp&&query.get('voice')==='1');
 if(query.has('call')||query.has('voice')){
  query.delete('call');query.delete('answer');query.delete('voice');
  history.replaceState(null,'','/chat'+(query.size?'?'+query:''));
 }
 let account,boundConv='',cursor=-1,epoch,active,connection,microphone,sessionId,startedAt,disconnectTimer,dmRetryTimers=[],heartbeatTimer,minimized=false;
 let starting=false,answering=false,shownNotice,observedAnswer=false,processed=0,ice=[];
 let lastIceRestart=0,iceRestarts=0,lastRestartRequest=0,handledRestartAt=0,negotiating=false,pollController;
 let restartOffer,restartAnswer,lastOfferSentAt=0;
 let dmCallFrom='',dmCallTo='',dmResuming=false,dmLastResumeAt=0;
 let configuration,configurationConvId='',configurationFetchedAt=0;
 let activeAudioPolicy={scope:'dm',sendMaxKbps:128,recvMaxKbps:128,hdVoice256:false,screenAudioSendMaxKbps:128,screenAudioRecvMaxKbps:128,hdScreenAudio256:false};
 let feedbackTimer,speakerAvailable=false,callAudioReady=false,callAudioRoute='earpiece';
 let voiceTimer,voiceLevel=0,voiceReceiver;
 let dmSelfAudioCtx=null,dmSelfSource=null,dmSelfAnalyser=null,dmSelfData=null,dmSelfTimer=0,dmSelfLevel=0,dmSelfHoldUntil=0;
 let dmPartnerMuted=false,dmPartnerRttMs=null,dmPartnerRelay=false,dmPartnerTier='good';
 let outgoingAudio,micListeners,micMuted=false,micIssue='',micSwitching=false;
 let micDeviceId='',outputDeviceId='';
 let inputMode='vad',micNoiseSupp=true,micEchoCancel=true,micAutoGain=true,pttActive=false,voiceMicSwitching=false;
 let peerVolumes={};
 const canSelectOutput=typeof HTMLMediaElement!=='undefined'&&typeof HTMLMediaElement.prototype.setSinkId==='function'&&!window.__hjNativeCallAudio;
 try{
  const savedMode=localStorage.getItem('haru-voice-input-mode');
  if(savedMode==='ptt'||savedMode==='vad')inputMode=savedMode;
  micDeviceId=localStorage.getItem('haru-mic-device-id')||'';
  outputDeviceId=localStorage.getItem('haru-speaker-device-id')||'';
  if(localStorage.getItem('haru-mic-ns')==='0')micNoiseSupp=false;
  if(localStorage.getItem('haru-mic-ec')==='0')micEchoCancel=false;
  if(localStorage.getItem('haru-mic-agc')==='0')micAutoGain=false;
  const rawVols=JSON.parse(localStorage.getItem('haru-peer-volumes')||'{}');
  if(rawVols&&typeof rawVols==='object'&&!Array.isArray(rawVols))peerVolumes=rawVols;
 }catch{}
 function savePeerVolumes(){
  try{localStorage.setItem('haru-peer-volumes',JSON.stringify(peerVolumes));}catch{}
 }
 function getPeerVolume(uname){
  const v=Number(peerVolumes[uname]);
  return Number.isFinite(v)?Math.max(0,Math.min(100,Math.round(v))):100;
 }
 function buildMicConstraints(deviceId,exact=false,hdStereo=false){
  const audioConstraints={
   echoCancellation:micEchoCancel,
   noiseSuppression:micNoiseSupp,
   autoGainControl:micAutoGain,
   channelCount:{ideal:hdStereo?2:1},
   sampleRate:{ideal:48000}
  };
  if(deviceId)audioConstraints.deviceId=exact?{exact:deviceId}:{ideal:deviceId};
  return audioConstraints;
 }
 function tagSpeechTrack(track){
  if(!track)return;
  // Use fullband 'music' hint so Chromium/WebView Opus honors 128 kbps (group) and 256 kbps (DM HD) instead of throttling to 32k narrowband speech.
  try{if('contentHint' in track)track.contentHint='music';}catch{}
 }
 function canHdScreenAudio(){
  return Boolean(window.__haruScreenQuality?.canHd1440?.()||activeAudioPolicy?.hdScreenAudio256||Number(activeAudioPolicy?.screenAudioSendMaxKbps)>=256);
 }
 function isHdScreenAudioActive(mode='group'){
  if(!canHdScreenAudio())return false;
  if(mode==='group')return voiceMediaMode==='screen'&&Boolean(voiceAudioMixer?.isActive?.());
  return Boolean(dmAudioMixer?.isActive?.());
 }
 function resolveDmSendKbps(){
  const policyKbps=(activeAudioPolicy?.scope==='dm')?(Number(activeAudioPolicy.sendMaxKbps)||128):128;
  const clamped=policyKbps>=384?384:(policyKbps>=256?256:128);
  return Math.max(clamped,isHdScreenAudioActive('dm')?256:128);
 }
 function resolveDmRecvKbps(){
  const policyRecv=(activeAudioPolicy?.scope==='dm')?(Number(activeAudioPolicy.recvMaxKbps)||128):128;
  const scrRecv=Number(activeAudioPolicy?.screenAudioRecvMaxKbps)||128;
  const maxVal=Math.max(policyRecv,scrRecv,resolveDmSendKbps());
  return maxVal>=384?384:(maxVal>=256?256:128);
 }
 function formatDmRateLabel(kbps){
  if(kbps>=384)return '384 kbps Studio';
  if(kbps>=256)return '256 kbps HD';
  return '128 kbps';
 }
 function isGroupVoiceBoosted(){
  return Boolean(voiceRoomState?.boost256||(activeAudioPolicy?.scope==='group'&&Number(activeAudioPolicy.sendMaxKbps)>=256));
 }
 function targetVoiceBitrate(mode='group'){
  if(mode==='dm')return resolveDmSendKbps()*1000;
  if(isGroupVoiceBoosted()||isHdScreenAudioActive(mode))return 256000;
  return 128000;
 }
 function targetSdpAudioBitrate(mode='group'){
  if(mode==='dm')return resolveDmRecvKbps()*1000;
  if(isGroupVoiceBoosted()||isHdScreenAudioActive(mode))return 256000;
  if(Number(activeAudioPolicy?.screenAudioRecvMaxKbps)>=256)return 256000;
  return 128000;
 }
 function enhanceOpusSdp(sdp,bitrate=128000,stereo=false){
  if(typeof sdp!=='string'||!sdp)return sdp;
  const match=sdp.match(/^a=rtpmap:(\d+)\s+opus\/48000(?:\/2)?/im);
  if(!match)return sdp;
  const pt=match[1];
  const sep=sdp.includes('\r\n')?'\r\n':'\n';
  const lines=sdp.split(sep);
  const fmtpPrefix='a=fmtp:'+pt+' ';
  const desired={
   minptime:'10',
   useinbandfec:'1',
   usedtx:'0',
   cbr:'0',
   maxplaybackrate:'48000',
   stereo:stereo?'1':'0',
   'sprop-stereo':stereo?'1':'0',
   maxaveragebitrate:String(bitrate)
  };
  let found=false;
  for(let i=0;i<lines.length;i++){
   if(lines[i].startsWith(fmtpPrefix)){
    const kv=new Map();
    for(const part of lines[i].slice(fmtpPrefix.length).split(';')){
     const trimmed=part.trim();
     if(!trimmed)continue;
     const eq=trimmed.indexOf('=');
     if(eq>0)kv.set(trimmed.slice(0,eq).trim().toLowerCase(),trimmed.slice(eq+1).trim());
     else kv.set(trimmed.toLowerCase(),'');
    }
    for(const [k,v] of Object.entries(desired))kv.set(k,v);
    lines[i]=fmtpPrefix+[...kv.entries()].map(([k,v])=>v?k+'='+v:k).join(';');
    found=true;
    break;
   }
  }
  if(!found){
   const rtpIdx=lines.findIndex(l=>l.startsWith('a=rtpmap:'+pt+' '));
   if(rtpIdx>=0){
    lines.splice(rtpIdx+1,0,fmtpPrefix+Object.entries(desired).map(([k,v])=>k+'='+v).join(';'));
   }
  }
  return lines.join(sep);
 }
 async function setTunedLocalDescription(rtc,desc,mode='group'){
  if(!desc?.sdp){await rtc.setLocalDescription(desc);return;}
  const sdpBitrate=targetSdpAudioBitrate(mode);
  const stereo=sdpBitrate>=256000;
  const tuned={type:desc.type,sdp:enhanceOpusSdp(desc.sdp,sdpBitrate,stereo)};
  try{await rtc.setLocalDescription(tuned);}
  catch{await rtc.setLocalDescription(desc);}
 }
 async function applySinkId(el){
  if(!canSelectOutput||!el||typeof el.setSinkId!=='function')return;
  try{await el.setSinkId(outputDeviceId||'');}catch{}
 }
 function syncAudioPrefControls(){
  const modeLabel=inputMode==='ptt'?'Push to Talk':'Voice Activity';
  if(vsInputModeBadge)vsInputModeBadge.textContent=modeLabel;
  if(callInputModeTag)callInputModeTag.textContent=modeLabel;
  const vsRate=document.querySelector('#vsBitrateBadge');
  const grpBoost=isGroupVoiceBoosted();
  if(vsRate){
   const scr256=isHdScreenAudioActive('group');
   vsRate.textContent=grpBoost?'256 kbps · Session boost':(scr256?'256 kbps · Screen':'128 kbps');
   vsRate.classList.toggle('is-hd',grpBoost||scr256);
  }
  if(vsRoomRate){
   vsRoomRate.textContent=grpBoost?'256 kbps · Boost':'128 kbps';
   vsRoomRate.classList.toggle('is-boosted',grpBoost);
  }
  if(vsBoostBtn){
   const isAdminUser=window.__haruMe?.role==='admin';
   vsBoostBtn.hidden=!(voiceJoined&&isAdminUser);
   vsBoostBtn.setAttribute('aria-pressed',String(grpBoost));
   const sp=vsBoostBtn.querySelector('span');
   if(sp)sp.textContent=grpBoost?'256k Live':'Boost 256k';
   vsBoostBtn.title=grpBoost
    ?'Session boosted to 256 kbps · click to return to 128 kbps'
    :'Temporarily boost this VC session to 256 kbps';
  }
  const callRate=document.querySelector('#call-bitrate-badge');
  if(callRate){
   const dmKbps=resolveDmSendKbps();
   callRate.textContent=formatDmRateLabel(dmKbps);
   callRate.classList.toggle('is-hd',dmKbps>=256);
   callRate.classList.toggle('is-studio',dmKbps>=384);
  }
  for(const b of document.querySelectorAll('[data-vs-input-mode]')){
   b.setAttribute('aria-selected',String(b.dataset.vsInputMode===inputMode));
  }
  for(const b of sheet.querySelectorAll('[data-call-input-mode]')){
   b.setAttribute('aria-selected',String(b.dataset.callInputMode===inputMode));
  }
  if(vsOptNs)vsOptNs.setAttribute('aria-pressed',String(micNoiseSupp));
  if(vsOptEc)vsOptEc.setAttribute('aria-pressed',String(micEchoCancel));
  if(vsOptAgc)vsOptAgc.setAttribute('aria-pressed',String(micAutoGain));
  if(callOptNs)callOptNs.setAttribute('aria-pressed',String(micNoiseSupp));
  if(callOptEc)callOptEc.setAttribute('aria-pressed',String(micEchoCancel));
  if(callOptAgc)callOptAgc.setAttribute('aria-pressed',String(micAutoGain));
  const hasVsMic=Boolean(voiceMic?.getAudioTracks()?.length);
  const showVsPtt=Boolean(voiceJoined&&inputMode==='ptt');
  if(vsPttWrap)vsPttWrap.hidden=!showVsPtt;
  const showCallPtt=Boolean(!voiceJoined&&microphone&&connection&&callAudioReady&&inputMode==='ptt');
  if(callPttWrap)callPttWrap.hidden=!showCallPtt;
  if(vsPttBtn){
   vsPttBtn.disabled=!hasVsMic;
   vsPttBtn.setAttribute('aria-pressed',String(Boolean(voiceJoined&&pttActive)));
  }
  if(vsPttLabel)vsPttLabel.textContent=!hasVsMic?'No microphone detected':(voiceJoined&&pttActive)?'Transmitting…':'Hold to talk';
  if(callPttBtn)callPttBtn.setAttribute('aria-pressed',String(Boolean(!voiceJoined&&pttActive)));
  if(callPttLabel)callPttLabel.textContent=(!voiceJoined&&pttActive)?'Transmitting…':'Hold to talk';
  if(!voiceJoined&&typeof syncDmCards==='function'&&sheet.open)syncDmCards();
 }
 let playbackRequest,needsPlayback=false,deafened=false;
 let callPartnerId='',callPartnerName='',callPartnerRev='',callSilentRestarts=0,callInboundBytes=0,callHealthTick=0;
 let voiceRoomState=null,voiceJoined=false,voiceJoining=false,voiceConvId='',voiceRoomId='',voiceNativeCallId='',voiceGroupName='';
 let voiceStartedAt=0,voiceMic=null,voiceMuted=false,voiceDeafened=false,voiceSpeaker=false,voiceMinimized=false;
 let voiceHeartbeatTimer=undefined,voiceSignalCursor=-1,voiceSelfSession='',voiceSyncChain=Promise.resolve();
 let voiceAudioUnlockBound=false,voiceHasTurn=false,voiceLoopTick=0,voiceRejoining=false,voiceLastRejoinAt=0;
 let voiceMediaMode='off',voiceFacing='user',voiceVideoStream=null,voiceMediaBusy=false,voiceProjection=null;
 let voiceSpotlightUser='',voiceSpotlightDismissed=false,voiceStatusTimer=0,voicePeerMenuUser='';
 let voiceAudioCtx=null,voiceSpeakTimer=0;
 const voicePeerGenSeq=new Map(); // Map<username, number>
 const voiceMonitors=new Map(); // Map<username, { source, analyser, data, level, holdUntil }>
 const voicePeers=new Map(); // Map<username, peerEntry>
 const isCurrentGroup=()=>latest?.convType==='group';
 const callBusy=()=>Boolean(active||sessionId||starting||answering||connection||voiceJoined||voiceJoining);
 function isDmRtcConnected(rtc=connection){
  if(!rtc)return false;
  return rtc.connectionState==='connected'||rtc.iceConnectionState==='connected'||rtc.iceConnectionState==='completed';
 }
 function clearDmRecoveryTimers(){
  for(const t of dmRetryTimers)clearTimeout(t);
  dmRetryTimers=[];
  clearTimeout(disconnectTimer);disconnectTimer=undefined;
 }
 function syncLaunchAppearance(){
  const grp=isCurrentGroup();
  const inThisVoice=Boolean(grp&&voiceJoined&&voiceConvId&&voiceConvId===window.__haruConvId);
  const liveCount=grp&&boundConv===window.__haruConvId&&Array.isArray(voiceRoomState?.participants)?voiceRoomState.participants.length:0;
  launch.setAttribute('aria-label',grp?(inThisVoice?'Open voice room':(liveCount?('Join voice room ('+liveCount+' active)'):'Join voice room')):'Start voice call');
  launch.title=grp?(inThisVoice?'Open voice room':(liveCount?('Join voice room · '+liveCount+' in voice'):'Join voice room')):'Voice call';
  const kind=grp?(inThisVoice?'voice-open':'voice'):'phone';
  const liveKey=kind+':'+(grp?liveCount:0);
  launch.toggleAttribute('data-voice-live',Boolean(grp&&!inThisVoice&&liveCount>0));
  if(launch.dataset.iconKind!==kind||launch.dataset.liveKey!==liveKey){
   launch.dataset.iconKind=kind;
   launch.dataset.liveKey=liveKey;
   if(!grp){
    launch.innerHTML=phoneIconSvg;
   }else if(inThisVoice){
    launch.innerHTML=voiceJoinIconSvg+'<span class="haru-join-lbl">In voice</span>';
   }else if(liveCount>0){
    launch.innerHTML='<span class="haru-join-pulse" aria-hidden="true"></span>'+voiceJoinIconSvg+'<span class="haru-join-lbl">Join</span><span class="haru-join-cnt">'+liveCount+'</span>';
   }else{
    launch.innerHTML=voiceJoinIconSvg+'<span class="haru-join-lbl">Join</span>';
   }
  }
 }
 window.__haruVoiceState=()=>({joined:voiceJoined,convId:voiceConvId});
 async function callRequest(path,body,signal,convId=boundConv||window.__haruConvId){
  if(!convId)throw Error('No conversation selected.');
  const reqSignal=signal||(AbortSignal.timeout?AbortSignal.timeout(14000):undefined);
  const r=await fetch('/api/haru/c/'+encodeURIComponent(convId)+'/'+path,{
   cache:'no-store',signal:reqSignal,
   ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  });
  const data=await r.json().catch(()=>({}));
  if(!r.ok){
   const err=Error(data.error||'Call request failed.');
   err.status=r.status;
   throw err;
  }
  return data;
 }
 const post=(step,callId,fields,convId)=>callRequest('call/'+step,{id:callId,client,...fields},undefined,convId);
 const bridgeCall=(type,data={})=>{
  if(window.__hjCallNative)return window.__hjCallNative(type,data);
  return Promise.resolve();
 };
 const hasNative=()=>typeof window.__hjCallNative==='function';
 const dmAudioMixer=window.__haruAudioMixer?.create?.()||null;
 const voiceAudioMixer=window.__haruAudioMixer?.create?.()||null;
 async function applyDmScreenAudio(screenAudioTrack){
  const rawMic=microphone?.getAudioTracks?.()[0]||null;
  if(!dmAudioMixer||!outgoingAudio)return;
  const hadHdScr=isHdScreenAudioActive('dm');
  if(screenAudioTrack&&screenAudioTrack.readyState==='live'){
   const res=dmAudioMixer.attach(rawMic,screenAudioTrack,{micMuted,screenMuted:false});
   if(res.mixed&&res.track){
    try{await outgoingAudio.replaceTrack(res.track);}catch{}
    void tuneVoiceAudioSender(outgoingAudio,'dm');
   }
  }else if(dmAudioMixer.isActive()){
   const prevMic=dmAudioMixer.detach(false)||rawMic;
   if(prevMic){
    prevMic.enabled=!(inputMode==='ptt'?!pttActive:micMuted);
    try{await outgoingAudio.replaceTrack(prevMic);}catch{}
    void tuneVoiceAudioSender(outgoingAudio,'dm');
   }
  }
  syncAudioPrefControls();
  const hasHdScr=isHdScreenAudioActive('dm');
  if(hadHdScr!==hasHdScr&&connection&&sessionId&&connection.signalingState==='stable'){
   void sendDescription(connection,sessionId,'offer').catch(()=>{});
  }
 }
 const visuals=window.__hjCallMedia?.({sheet,control,bridge:bridgeCall,callId:()=>sessionId,partner:()=>nameView.textContent,
  onCamera:id=>{if(id&&id===sessionId)void post('video',id).catch(()=>{});},
  onScreenAudio:applyDmScreenAudio,
  onToggleScreenAudio:enabled=>{dmAudioMixer?.setScreenMuted?.(!enabled);},
  getScreenAudioState:()=>({active:Boolean(dmAudioMixer?.isActive?.()),muted:Boolean(dmAudioMixer?.isScreenMuted?.())}),
  getPartnerVolume:()=>(callPartnerId?getPeerVolume(callPartnerId):100),
  isPartnerMuted:()=>Boolean(deafened||dmPartnerMuted),
  onPartnerVolume:(val,commit)=>{
   if(!callPartnerId)return;
   peerVolumes[callPartnerId]=val;
   if(val>0&&dmPartnerMuted)dmPartnerMuted=false;
   if(val>0&&deafened)setDeafened(false);
   applyDmPartnerAudio();
   if(commit)savePeerVolumes();
  },
  onTogglePartnerMute:()=>{
   if(deafened){setDeafened(false);dmPartnerMuted=false;}
   else dmPartnerMuted=!dmPartnerMuted;
   applyDmPartnerAudio();
  }});
 let voiceSpotWasVisible=false;
 const voicePlayer=(vsSpotlight&&window.__haruCinemaPlayer?.attach)?window.__haruCinemaPlayer.attach({
  container:vsSpotlight,
  video:vsSpotVideo,
  extraToggleBtn:vsSpotFull,
  getTitle:()=>vsSpotLabel?.textContent||'',
  getIsSharing:()=>vsSpotlight?.dataset?.kind==='screen',
  getCanVolume:()=>Boolean(voiceJoined&&voiceSpotlightUser&&voiceSpotlightUser!==account&&voicePeers.has(voiceSpotlightUser)),
  getVolume:()=>(voiceSpotlightUser?getPeerVolume(voiceSpotlightUser):100),
  getMuted:()=>Boolean(voiceDeafened||voicePeers.get(voiceSpotlightUser)?.localMuted),
  onVolume:(val,commit)=>{
   const target=voiceSpotlightUser;
   if(!target||target===account)return;
   peerVolumes[target]=val;
   if(val>0&&voiceDeafened){
    voiceDeafened=false;
    for(const [u,e] of voicePeers.entries())applyPeerAudioSettings(u,e);
   }
   const entry=voicePeers.get(target);
   if(entry){
    if(val>0&&entry.localMuted)entry.localMuted=false;
    applyPeerAudioSettings(target,entry);
    if(!voiceDeafened&&!entry.localMuted&&entry.audio?.paused)playPeerAudio(entry,false);
   }
   if(voicePeerMenuUser===target)updatePeerMenu();
   if(commit)savePeerVolumes();
   renderVoiceSheet();
  },
  onToggleMute:()=>{
   const target=voiceSpotlightUser;
   if(!target||target===account)return;
   if(voiceDeafened){toggleVoiceDeafen();return;}
   const entry=voicePeers.get(target);
   if(!entry)return;
   entry.localMuted=!entry.localMuted;
   applyPeerAudioSettings(target,entry);
   if(!entry.localMuted&&!voiceDeafened&&entry.audio?.paused)playPeerAudio(entry,false);
   if(voicePeerMenuUser===target)updatePeerMenu();
   renderVoiceSheet();
  }
 }):null;
 const reduceVoiceMotion=matchMedia('(prefers-reduced-motion:reduce)');
 function paintVoiceLevel(level){
  const next=reduceVoiceMotion.matches?(level>=.14?.72:0):Math.round(level*20)/20;
  if(next===voiceLevel)return;
  voiceLevel=next;
  for(const surface of [sheet,strip])surface.style.setProperty('--call-voice-level',next);
  if(dmPartnerTile){
   const audible=!deafened&&!dmPartnerMuted;
   const shown=audible?next:0;
   dmPartnerTile.style.setProperty('--speak-level',String(shown));
   dmPartnerTile.classList.toggle('is-speaking',audible&&shown>=.14);
  }
 }
 function stopDmSelfMonitor(){
  clearInterval(dmSelfTimer);dmSelfTimer=0;
  try{dmSelfSource?.disconnect();}catch{}
  try{dmSelfAnalyser?.disconnect();}catch{}
  dmSelfSource=null;dmSelfAnalyser=null;dmSelfData=null;dmSelfLevel=0;dmSelfHoldUntil=0;
  if(dmSelfAudioCtx){try{void dmSelfAudioCtx.close().catch(()=>{});}catch{} dmSelfAudioCtx=null;}
  if(dmSelfTile){
   dmSelfTile.style.setProperty('--speak-level','0');
   dmSelfTile.classList.remove('is-speaking');
  }
  if(callMicMeterFill)callMicMeterFill.style.width='0%';
 }
 function startDmSelfMonitor(stream){
  stopDmSelfMonitor();
  if(!stream||!stream.getAudioTracks().length)return;
  const Ctx=window.AudioContext||window.webkitAudioContext;
  if(!Ctx)return;
  try{
   dmSelfAudioCtx=new Ctx();
   if(dmSelfAudioCtx.state==='suspended')void dmSelfAudioCtx.resume().catch(()=>{});
   dmSelfSource=dmSelfAudioCtx.createMediaStreamSource(stream);
   dmSelfAnalyser=dmSelfAudioCtx.createAnalyser();
   dmSelfAnalyser.fftSize=256;
   dmSelfAnalyser.smoothingTimeConstant=0.45;
   dmSelfSource.connect(dmSelfAnalyser);
   dmSelfData=new Uint8Array(dmSelfAnalyser.fftSize);
   dmSelfTimer=setInterval(()=>{
    if(!connection||!dmSelfAnalyser||!dmSelfData||voiceJoined)return;
    if(document.hidden||!sheet.open)return;
    const effectiveMuted=inputMode==='ptt'?!pttActive:micMuted;
    const sampleRaw=micPanel&&!micPanel.hidden;
    let strength=0;
    if(!effectiveMuted||sampleRaw){
     try{
      dmSelfAnalyser.getByteTimeDomainData(dmSelfData);
      let sum=0;
      for(let i=0;i<dmSelfData.length;i++){
       const v=(dmSelfData[i]-128)/128;
       sum+=v*v;
      }
      strength=Math.sqrt(sum/dmSelfData.length);
     }catch{}
    }
    if(callMicMeterFill){
     const pct=Math.min(100,Math.round(strength*440));
     callMicMeterFill.style.width=(effectiveMuted?0:pct)+'%';
    }
    const now=performance.now();
    if(strength>0.022&&!effectiveMuted)dmSelfHoldUntil=now+230;
    const target=(now<dmSelfHoldUntil&&!effectiveMuted)?Math.min(1,0.32+strength*5.2):0;
    dmSelfLevel+=(target-dmSelfLevel)*(target>dmSelfLevel?0.78:0.46);
    const out=reduceVoiceMotion.matches?(dmSelfLevel>=.14?.72:0):(dmSelfLevel<0.05?0:Math.round(dmSelfLevel*20)/20);
    if(dmSelfTile){
     dmSelfTile.style.setProperty('--speak-level',String(out));
     dmSelfTile.classList.toggle('is-speaking',!effectiveMuted&&out>=0.14);
    }
   },90);
  }catch{stopDmSelfMonitor();}
 }
 function closeDmPeerMenu(){
  if(dmPeerMenu)dmPeerMenu.hidden=true;
 }
 function applyDmPartnerAudio(){
  const vol=callPartnerId?getPeerVolume(callPartnerId):100;
  audio.muted=Boolean(deafened||dmPartnerMuted);
  audio.volume=Math.max(0,Math.min(1,vol/100));
  if(dmPartnerTile){
   dmPartnerTile.classList.toggle('is-local-muted',Boolean(deafened||dmPartnerMuted));
   if(deafened||dmPartnerMuted){
    dmPartnerTile.style.setProperty('--speak-level','0');
    dmPartnerTile.classList.remove('is-speaking');
   }
  }
  if(dmPartnerMuteBadge)dmPartnerMuteBadge.hidden=!(deafened||dmPartnerMuted);
  if(dmPartnerMixerBtn)dmPartnerMixerBtn.classList.toggle('is-custom',Boolean(dmPartnerMuted||vol!==100));
  updateDmPeerMenu();
  syncDmCards();
  visuals?.syncPlayer?.();
 }
 function updateDmPeerMenu(){
  if(!dmPeerMenu||dmPeerMenu.hidden)return;
  const name=callPartnerName||defaultName()||'Partner';
  const vol=callPartnerId?getPeerVolume(callPartnerId):100;
  if(dmPmName)dmPmName.textContent=name;
  if(dmPmInit)dmPmInit.textContent=name.charAt(0).toUpperCase();
  const src=picture?.getAttribute('src')||'';
  if(dmPmImg){
   if((dmPmImg.getAttribute('src')||'')!==src){
    dmPmImg.hidden=true;
    if(src)dmPmImg.src=src;else dmPmImg.removeAttribute('src');
   }
  }
  if(dmPmMeta){
   dmPmMeta.textContent=isDmRtcConnected(connection)
    ?((dmPartnerRelay?'Relayed':'Direct')+(dmPartnerRttMs!==null?' · '+dmPartnerRttMs+' ms':''))
    :(stateView?.textContent||'Connecting…');
  }
  if(dmPmVolVal)dmPmVolVal.textContent=vol+'%';
  if(dmPmVolRange)dmPmVolRange.value=String(vol);
  if(dmPmMuteBtn){
   dmPmMuteBtn.setAttribute('aria-pressed',String(dmPartnerMuted));
   const sp=dmPmMuteBtn.querySelector('span');
   if(sp)sp.textContent=dmPartnerMuted?'Unmute':'Mute for me';
  }
 }
 if(dmPmImg){
  dmPmImg.onload=()=>{dmPmImg.hidden=false;};
  dmPmImg.onerror=()=>{dmPmImg.hidden=true;};
 }
 if(dmPmClose)dmPmClose.onclick=closeDmPeerMenu;
 if(dmPartnerMixerBtn)dmPartnerMixerBtn.onclick=ev=>{
  ev.stopPropagation();
  if(!dmPeerMenu)return;
  if(!dmPeerMenu.hidden){closeDmPeerMenu();return;}
  closeInput();
  dmPeerMenu.hidden=false;
  updateDmPeerMenu();
 };
 if(dmPmVolRange)dmPmVolRange.oninput=()=>{
  if(!callPartnerId)return;
  const next=Math.max(0,Math.min(100,Number(dmPmVolRange.value)||0));
  peerVolumes[callPartnerId]=next;
  savePeerVolumes();
  applyDmPartnerAudio();
 };
 if(dmPmMuteBtn)dmPmMuteBtn.onclick=()=>{
  dmPartnerMuted=!dmPartnerMuted;
  applyDmPartnerAudio();
  if(!deafened&&!dmPartnerMuted&&audio.paused)void playCallAudio(true);
 };
 if(dmPmRetryBtn)dmPmRetryBtn.onclick=()=>{
  closeDmPeerMenu();
  if(connection&&startedAt)connection.__hjRequestRestart?.(true);
 };
 function syncDmCards(){
  const incoming=active?.phase==='ringing'&&active.to===account&&!answering;
  const connected=isDmRtcConnected(connection)||Boolean(startedAt);
  const showTools=Boolean(connected&&!incoming);
  if(dmSelfTile)dmSelfTile.hidden=true;
  if(dmVoiceGrid)dmVoiceGrid.dataset.count='1';
  if(dmPartnerTop)dmPartnerTop.hidden=!showTools;
  const partnerName=callPartnerName||defaultName()||'Voice call';
  if(dmPartnerNameEl)dmPartnerNameEl.textContent=partnerName;
  const vol=callPartnerId?getPeerVolume(callPartnerId):100;
  if(dmPartnerStatusEl){
   if(!connected){
    dmPartnerStatusEl.textContent=stateView?.textContent||(incoming?'Incoming voice call':'Calling…');
   }else if(!isDmRtcConnected(connection)){
    dmPartnerStatusEl.textContent='Reconnecting…';
   }else if(deafened||dmPartnerMuted){
    dmPartnerStatusEl.textContent='Muted for you';
   }else{
    dmPartnerStatusEl.textContent='Connected';
   }
  }
  if(dmHeroTime){
   dmHeroTime.hidden=!connected;
   if(connected&&!dmHeroTime.textContent)dmHeroTime.textContent=durationView?.textContent||'0:00';
  }
  if(dmPartnerTile){
   dmPartnerTile.classList.toggle('is-reconnecting',Boolean(connected&&!isDmRtcConnected(connection)));
  }
  if(dmPartnerSig&&showTools){
   const tier=isDmRtcConnected(connection)?(dmPartnerTier||'good'):'poor';
   if(dmPartnerSig.dataset.tier!==tier||!dmPartnerSig.innerHTML){
    dmPartnerSig.dataset.tier=tier;
    dmPartnerSig.innerHTML=renderQualityBarsSvg(tier);
   }
   const netText=isDmRtcConnected(connection)
    ?((dmPartnerRelay?'Relayed':'Direct')+(dmPartnerRttMs!==null?' · '+dmPartnerRttMs+' ms':''))
    :'Reconnecting…';
   dmPartnerSig.title=netText;
   if(dmPartnerNet)dmPartnerNet.textContent=netText;
  }
  const dmKbps=resolveDmSendKbps();
  const rateText=formatDmRateLabel(dmKbps);
  if(dmStageRate){
   dmStageRate.textContent=rateText;
   dmStageRate.classList.toggle('is-hd',dmKbps>=256);
   dmStageRate.classList.toggle('is-studio',dmKbps>=384);
  }
  if(dmPartnerVolLbl){
   dmPartnerVolLbl.textContent=(deafened||dmPartnerMuted)?'Muted':(vol+'%');
  }
  if(dmSelfMutedChip){
   dmSelfMutedChip.hidden=!(showTools&&micMuted&&inputMode!=='ptt');
  }
  if(dmStatusPillText){
   dmStatusPillText.textContent=connected?'Private call':(incoming?'Incoming':active?.phase==='ringing'?'Ringing…':'Connecting…');
  }
  if(dmMetaRate){
   dmMetaRate.textContent=rateText;
   dmMetaRate.classList.toggle('is-hd',dmKbps>=256);
   dmMetaRate.classList.toggle('is-studio',dmKbps>=384);
   dmMetaRate.hidden=!connected;
  }
 }
 if(dmSelfImg){
  dmSelfImg.onload=()=>{dmSelfImg.hidden=false;};
  dmSelfImg.onerror=()=>{dmSelfImg.hidden=true;};
 }
 function renderQualityBarsSvg(tier='good'){
  const active=tier==='poor'?1:tier==='fair'?2:3;
  return '<svg class="vs-sig-svg is-'+tier+'" viewBox="0 0 16 14" aria-hidden="true">'
   +'<rect x="1.5" y="9" width="2.8" height="4" rx="1" opacity="'+(active>=1?'1':'0.26')+'"/>'
   +'<rect x="6.5" y="5.5" width="2.8" height="7.5" rx="1" opacity="'+(active>=2?'1':'0.26')+'"/>'
   +'<rect x="11.5" y="2" width="2.8" height="11" rx="1" opacity="'+(active>=3?'1':'0.26')+'"/>'
   +'</svg>';
 }
 function monitorVoice(receiver,rtc){
  clearTimeout(voiceTimer);
  voiceReceiver=receiver;
  callHealthTick=0;
  let prior,level=0,holdUntil=0;
  const sample=async()=>{
   if(connection!==rtc||voiceReceiver!==receiver)return;
   callHealthTick++;
   let strength=0;
   if(receiver.track.readyState==='live'&&!receiver.track.muted){
    try{
     const report=[...(await receiver.getStats()).values()].find(row=>row.type==='inbound-rtp'&&(row.kind||row.mediaType)==='audio');
     if(report){
      if(typeof report.bytesReceived==='number'&&report.bytesReceived>0)callInboundBytes=report.bytesReceived;
      const duration=report.totalSamplesDuration-(prior?.totalSamplesDuration??0);
      const energy=report.totalAudioEnergy-(prior?.totalAudioEnergy??0);
      const measured=duration>0&&energy>=0?Math.sqrt(energy/duration):0;
      strength=Number.isFinite(measured)&&duration>0?measured:(duration===0?0:report.audioLevel||0);
      prior=report;
     }
    }catch{/* The audio player keeps running even if the statistics API is unavailable. */}
   }
   // Sample 1-on-1 RTT & silent-audio watchdog every ~2.5s
   if(callHealthTick%22===0&&rtc.connectionState==='connected'){
    if(startedAt&&Date.now()-startedAt>=7500&&!(callInboundBytes>0)&&callSilentRestarts<2){
     callSilentRestarts++;
     rtc.__hjRequestRestart?.();
    }
    try{
     const stats=await rtc.getStats();
     if(connection!==rtc)return;
     let rttMs=null,relay=false;
     const localCands=new Map(),remoteCands=new Map();
     let activePair=null;
     for(const row of stats.values()){
      if(row.type==='local-candidate')localCands.set(row.id,row);
      else if(row.type==='remote-candidate')remoteCands.set(row.id,row);
      else if(row.type==='candidate-pair'&&(row.nominated||row.selected||row.state==='succeeded')){
       if(!activePair||row.nominated||row.selected)activePair=row;
      }
     }
     if(activePair){
      if(typeof activePair.currentRoundTripTime==='number'&&Number.isFinite(activePair.currentRoundTripTime)){
       rttMs=Math.round(activePair.currentRoundTripTime*1000);
      }
      const lc=localCands.get(activePair.localCandidateId);
      const rc=remoteCands.get(activePair.remoteCandidateId);
      relay=lc?.candidateType==='relay'||rc?.candidateType==='relay';
     }
     dmPartnerRttMs=rttMs;
     dmPartnerRelay=relay;
     if(rttMs!==null){
      const tier=rttMs<=140?'good':rttMs<=280?'fair':'poor';
      dmPartnerTier=tier;
      if(callQualityBadge){
       callQualityBadge.innerHTML=renderQualityBarsSvg(tier)+'<span>'+rttMs+' ms</span>';
       callQualityBadge.hidden=false;
      }
      syncDmCards();
      updateDmPeerMenu();
     }
    }catch{}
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
   const vol=callPartnerId?getPeerVolume(callPartnerId):100;
   audio.muted=Boolean(deafened||dmPartnerMuted);
   audio.volume=Math.max(0,Math.min(1,vol/100));
   void applySinkId(audio);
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
   stopSynthRingback();
   if(hasNative())void bridgeCall('callRingback',{enabled:false}).catch(()=>{});
   return;
  }
  stopPreview();
  ringTimer=setTimeout(()=>setRingback(null),invitation.until-Date.now());
  const webRingback=()=>{
   if(ringGeneration!==generation)return;
   toneAudio.src='/media/calls/'+toneFiles.ringback;
   toneAudio.loop=true;
   toneAudio.volume=.55;
   toneAudio.play().catch(()=>startSynthRingback());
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
  syncDmCards();
  syncStrip();
 }
 let browserRing,ringDeadline,ringGesture,ringVibeTimer,ringSilenced=false,ringBlocked=false;
 let synthRingCtx,synthRingTimer,synthRbCtx,synthRbTimer;
 function stopSynthRingback(){
  clearInterval(synthRbTimer);synthRbTimer=0;
  if(synthRbCtx){try{synthRbCtx.close().catch(()=>{});}catch{} synthRbCtx=null;}
 }
 function startSynthRingback(){
  stopSynthRingback();
  const Ctx=window.AudioContext||window.webkitAudioContext;
  if(!Ctx)return;
  try{
   const ctx=synthRbCtx=new Ctx();
   const burst=()=>{
    if(synthRbCtx!==ctx)return;
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    const now=ctx.currentTime+0.02;
    for(const f of [440,480]){
     const o=ctx.createOscillator(),g=ctx.createGain();
     o.type='sine';o.frequency.value=f;
     g.gain.setValueAtTime(0.0001,now);
     g.gain.linearRampToValueAtTime(0.06,now+0.03);
     g.gain.setValueAtTime(0.06,now+1.15);
     g.gain.exponentialRampToValueAtTime(0.0001,now+1.25);
     o.connect(g).connect(ctx.destination);
     o.start(now);o.stop(now+1.28);
    }
   };
   burst();
   synthRbTimer=setInterval(burst,3600);
  }catch{}
 }
 function stopSynthRing(){
  clearInterval(synthRingTimer);synthRingTimer=0;
  if(synthRingCtx){try{synthRingCtx.close().catch(()=>{});}catch{} synthRingCtx=null;}
 }
 function startSynthRing(){
  stopSynthRing();
  const Ctx=window.AudioContext||window.webkitAudioContext;
  if(!Ctx)return;
  try{
   const ctx=synthRingCtx=new Ctx();
   const notes=[[587.33,0],[739.99,0.14],[880,0.28],[1174.66,0.44]];
   const chime=()=>{
    if(synthRingCtx!==ctx||ringSilenced)return;
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    const base=ctx.currentTime+0.03;
    for(const [freq,offset] of notes){
     const o=ctx.createOscillator(),g=ctx.createGain();
     o.type='triangle';o.frequency.value=freq;
     g.gain.setValueAtTime(0.0001,base+offset);
     g.gain.linearRampToValueAtTime(0.11,base+offset+0.02);
     g.gain.exponentialRampToValueAtTime(0.0001,base+offset+0.68);
     o.connect(g).connect(ctx.destination);
     o.start(base+offset);o.stop(base+offset+0.72);
    }
   };
   chime();
   synthRingTimer=setInterval(chime,3200);
  }catch{}
 }
 function syncIncomingRingControls(){
  const incoming=active?.phase==='ringing'&&active.to===account&&!answering;
  if(silenceBtn){
   silenceBtn.hidden=!incoming;
   silenceBtn.disabled=ringSilenced;
   const lbl=silenceBtn.querySelector('span');
   if(lbl)lbl.textContent=ringSilenced?'Ringer silenced':'Silence ringer';
   silenceBtn.setAttribute('aria-pressed',String(ringSilenced));
  }
  if(unmuteRingBtn){
   unmuteRingBtn.hidden=!incoming||!ringBlocked||ringSilenced;
  }
 }
 function canBrowserVibrate(){
  return typeof navigator.vibrate==='function'&&Boolean(navigator.userActivation?.hasBeenActive);
 }
 function stopBrowserRing(){
  clearTimeout(ringDeadline);ringDeadline=0;
  clearInterval(ringVibeTimer);ringVibeTimer=0;
  ringBlocked=false;
  if(canBrowserVibrate())try{navigator.vibrate(0);}catch{}
  if(ringGesture){window.removeEventListener('pointerdown',ringGesture,true);ringGesture=null;}
  if(browserRing){browserRing.pause();browserRing=null;}
  stopSynthRing();
  syncIncomingRingControls();
 }
 function startBrowserRing(until){
  if(until<=Date.now()||ringSilenced)return;
  const chosen=getSavedTone();
  const src='/media/calls/'+(toneFiles[chosen]||toneFiles.haru);
  if(!browserRing){
   browserRing=new Audio(src);
   browserRing.loop=true;
   browserRing.volume=.86;
   browserRing.onerror=()=>{if(!ringSilenced)startSynthRing();};
   ringDeadline=setTimeout(stopBrowserRing,Math.max(1000,until-Date.now()));
  }
  if(!ringVibeTimer&&canBrowserVibrate()){
   try{navigator.vibrate([420,220,420]);}catch{}
   ringVibeTimer=setInterval(()=>{
    if(!ringSilenced&&!document.hidden&&canBrowserVibrate()){try{navigator.vibrate([420,220,420]);}catch{}}
   },2400);
  }
  if(browserRing.paused){
   void browserRing.play().then(()=>{
    ringBlocked=false;
    syncIncomingRingControls();
   }).catch(()=>{
    ringBlocked=true;
    syncIncomingRingControls();
    if(!ringGesture&&browserRing){
     ringGesture=()=>{
      if(ringGesture){window.removeEventListener('pointerdown',ringGesture,true);ringGesture=null;}
      if(!ringSilenced&&browserRing?.paused){
       void browserRing.play().then(()=>{ringBlocked=false;syncIncomingRingControls();}).catch(()=>startSynthRing());
      }
     };
     window.addEventListener('pointerdown',ringGesture,{capture:true,once:true});
    }
   });
  }
 }
 function silenceRinger(){
  if(ringSilenced)return;
  ringSilenced=true;
  stopBrowserRing();
  if(hasNative())void bridgeCall('silenceCallRing').catch(()=>{});
  if(active?.phase==='ringing'&&active.to===account&&!answering)status('Ringer silenced');
  syncIncomingRingControls();
 }
 if(silenceBtn)silenceBtn.onclick=silenceRinger;
 if(unmuteRingBtn)unmuteRingBtn.onclick=()=>{
  ringBlocked=false;
  if(browserRing){
   void browserRing.play().then(()=>{ringBlocked=false;syncIncomingRingControls();}).catch(()=>startSynthRing());
  }else if(active?.until){
   startBrowserRing(active.until);
  }
 };
 window.__hjRingSilenced=()=>{
  ringSilenced=true;
  stopBrowserRing();
  if(active?.phase==='ringing'&&active.to===account&&!answering)status('Ringer silenced');
  syncIncomingRingControls();
 };
 function setRinging(call,resumed=false){
  const incoming=call&&call.phase==='ringing'&&call.to===account?call:null;
  if(!incoming||answering){
   ringSilenced=false;
   stopBrowserRing();
  }
  if(incoming&&!answering&&!ringSilenced&&!hasNative()&&!window.HJApp){
   startBrowserRing(incoming.until);
  }
  if(incoming&&!answering&&!ringSilenced&&(shownNotice!==incoming.id||resumed)&&hasNative()){
   shownNotice=incoming.id;
   const targetId=incoming.id,targetUntil=incoming.until;
   const convId=boundConv||window.__haruConvId||'';
   void bridgeCall('incomingCall',{id:targetId,convId,from:incoming.from,name:label(incoming.from,incoming),
    revision:incoming.profiles?.[incoming.from]||'',until:targetUntil}).then(result=>{
     if(result?.ringing||result?.muted||result?.vibrating)stopBrowserRing();
     else if(!document.hidden&&!answering&&!ringSilenced&&active?.id===targetId&&active?.phase==='ringing')startBrowserRing(targetUntil);
    }).catch(()=>{
     if(shownNotice===targetId)shownNotice=undefined;
     if(!document.hidden&&!answering&&!ringSilenced&&active?.id===targetId&&active?.phase==='ringing')startBrowserRing(targetUntil);
    });
  }else if(!incoming&&shownNotice){
   void bridgeCall('dismissCall',{id:shownNotice}).catch(()=>{});
   shownNotice=undefined;
  }
  syncIncomingRingControls();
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
  syncDmCards();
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
  if(dmHeroTime){dmHeroTime.dateTime='PT'+elapsed+'S';dmHeroTime.textContent=clock;dmHeroTime.hidden=false;}
  if(topDuration){topDuration.dateTime='PT'+elapsed+'S';topDuration.textContent=clock;topDuration.hidden=false;}
 }
 function syncMute(){
  if(voiceJoined){
   const isPtt=inputMode==='ptt';
   const label=isPtt?(pttActive?'Live':'PTT'):(voiceMuted?'Unmute':'Mute');
   if(vsMute){
    vsMute.setAttribute('aria-pressed',String(voiceMuted));
    vsMute.setAttribute('aria-label',isPtt?'Push to Talk active':label);
    const sp=vsMute.querySelector('span:last-child');
    if(sp)sp.textContent=label;
   }
   const button=stripControl('mute');
   button.setAttribute('aria-pressed',String(voiceMuted));button.setAttribute('aria-label',label);
   button.disabled=!voiceMic?.getAudioTracks()?.length;
   syncAudioPrefControls();
   return;
  }
  const tracks=microphone?.getAudioTracks();
  const muted=micMuted;
  const isPtt=inputMode==='ptt';
  const label=isPtt?(pttActive?'Live':'PTT'):(muted?'Unmute':'Mute');
  control('mute').setAttribute('aria-pressed',String(Boolean(muted)));labelControl('mute',label);
  const button=stripControl('mute');
  button.setAttribute('aria-pressed',String(Boolean(muted)));button.setAttribute('aria-label',label);
  button.disabled=!tracks?.length;
  syncDmCards();
  syncAudioPrefControls();
 }
 function syncStrip(){
  if(voiceJoined){
   const visible=voiceMinimized;
   strip.hidden=!visible;
   if(!visible)return;
   const parts=voiceRoomState?.participants||[];
   const count=parts.length||1;
   const anyShare=voiceMediaMode==='screen'||parts.some(p=>p.sharing);
   const anyVideo=voiceMediaMode==='camera'||parts.some(p=>p.video);
   strip.toggleAttribute('data-connected',true);
   strip.dataset.mode=anyShare?'sharing':anyVideo?'video':'voice';
   if(stripTitle)stripTitle.textContent=voiceGroupName||'Group Voice';
   stripInitial.textContent=(voiceGroupName||'V').charAt(0).toUpperCase();
   stripPicture.hidden=true;
   const phase=anyShare
    ?(count>1?(count+' in voice · Sharing'):'Sharing screen')
    :anyVideo
     ?(count>1?(count+' in voice · Video'):'Camera on')
     :(count>1?(count+' in voice'):'Waiting for others');
   if(stripPhase.textContent!==phase)stripPhase.textContent=phase;
   stripDuration.hidden=false;
   stripControl('hangup').setAttribute('aria-label','Leave voice room');
   updateDuration();syncMute();
   return;
  }
  const visible=minimized&&canMinimize();
  strip.hidden=!visible;
  if(!visible)return;
  const connected=isDmRtcConnected(connection);
  strip.toggleAttribute('data-connected',connected);
  strip.dataset.mode=connected?'call':'connecting';
  const phase=micIssue?'Microphone unavailable':needsPlayback?'Tap to resume audio':connected?'Live audio':stateView.textContent;
  if(stripPhase.textContent!==phase)stripPhase.textContent=phase;
  stripDuration.hidden=!connected;
  stripControl('hangup').setAttribute('aria-label',startedAt?'Hang up':'Cancel call');
  updateDuration();syncMute();
 }
 function minimize(focus=true){
  if(voiceJoined){
   voicePlayer?.exit?.();
   voiceMinimized=true;
   syncNativeScreenRotate(false);
   if(voiceSheet?.open)voiceSheet.close();
   void bridgeCall('callPresentation',{callId:voiceNativeCallId||voiceRoomId,expanded:false}).catch(()=>{});
   syncStrip();renderVoiceLounge();
   if(focus)stripControl('expand').focus({preventScroll:true});
   return true;
  }
  if(!canMinimize())return false;
  visuals?.exitFullscreen?.();
  minimized=true;
  closeInput();
  closeDmPeerMenu();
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
    voiceTitle?.focus({preventScroll:true});
   }
   for(const peerEntry of voicePeers.values()){
    if(peerEntry.audio?.paused)void peerEntry.audio.play().catch(()=>{});
   }
   void bridgeCall('callPresentation',{callId:voiceNativeCallId||voiceRoomId,expanded:true}).catch(()=>{});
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
  if(callPrimaryActions)callPrimaryActions.hidden=!incoming;
  control('minimize').hidden=!canMinimize();
  control('hangup').hidden=incoming;
  labelControl('hangup',active?.phase==='ringing'||starting?'Cancel call':'End call');
  control('mute').hidden=!calling;
  control('deafen').hidden=!calling;
  control('speaker').hidden=!calling||!speakerAvailable||!callAudioReady;
  if(callDock)callDock.hidden=incoming;
  const connected=isDmRtcConnected(connection)||Boolean(startedAt);
  sheet.dataset.phase=connected?'connected':(incoming||active?.phase==='ringing'||starting)?'ringing':'connecting';
  sheet.dataset.incoming=String(Boolean(incoming));
  if(callEyebrow){
   const dm256=activeAudioPolicy?.scope==='dm'&&Number(activeAudioPolicy.sendMaxKbps)>=256;
   callEyebrow.textContent=incoming?'INCOMING HARU CALL':(connected&&dm256?'HARU HD VOICE · 256 KBPS':'HARU VOICE CALL');
  }
  syncIncomingRingControls();
  visuals?.render(calling&&callAudioReady);
  if(topPill)topPill.hidden=!sheet.hasAttribute('data-video');
  micToggle.hidden=!calling||!callAudioReady||!navigator.mediaDevices.enumerateDevices;
  syncRingback();
  if(incoming)status(ringSilenced?'Ringer silenced':'Incoming voice call');
  else if(!startedAt)status(answering?'Getting your microphone…':active?.phase==='ringing'?'Ringing…':'Connecting…');
  syncDmCards();
  if(minimized&&canMinimize()){syncStrip();return;}
  minimized=false;syncStrip();
  if(!sheet.open){
   clearTimeout(feedbackTimer);
   feedback.hidden=true;feedback.textContent='';
   for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
   sheet.showModal();
   nameView?.focus({preventScroll:true});
  }
 }
 function release(){
  const releasedId=sessionId;
  setRingback(null);
  closeInput();
  closeDmPeerMenu();
  stopDmSelfMonitor();
  micToggle.hidden=true;
  clearDmRecoveryTimers();
  clearInterval(heartbeatTimer);heartbeatTimer=undefined;
  lastIceRestart=0;iceRestarts=0;lastRestartRequest=0;handledRestartAt=0;negotiating=false;
  restartOffer=restartAnswer=undefined;lastOfferSentAt=0;
  dmCallFrom='';dmCallTo='';dmResuming=false;dmLastResumeAt=0;
  dmPartnerMuted=false;dmPartnerRttMs=null;dmPartnerRelay=false;dmPartnerTier='good';
  clearTimeout(voiceTimer);voiceReceiver=undefined;paintVoiceLevel(0);
  callSilentRestarts=0;callInboundBytes=0;callHealthTick=0;
  if(callQualityBadge){callQualityBadge.hidden=true;callQualityBadge.textContent='';}
  if(dmMetaRate)dmMetaRate.hidden=true;
  if(dmSelfTile)dmSelfTile.hidden=true;
  if(dmPartnerTop)dmPartnerTop.hidden=true;
  if(dmPartnerMuteBadge)dmPartnerMuteBadge.hidden=true;
  if(dmVoiceGrid)dmVoiceGrid.dataset.count='1';
  if(callPrimaryActions)callPrimaryActions.hidden=true;
  micListeners?.abort();micListeners=undefined;outgoingAudio=undefined;
  setDeafened(false);
  micIssue='';micMuted=false;micSwitching=false;pttActive=false;playbackRequest=undefined;needsPlayback=false;
  micRetry.disabled=control('retry-mic').disabled=false;
  dmAudioMixer?.detach?.(true);
  visuals?.release();
  if(connection){
   connection.onicecandidate=null;connection.ontrack=null;connection.onconnectionstatechange=null;connection.oniceconnectionstatechange=null;connection.close();
  }
  microphone?.getTracks().forEach(track=>track.stop());
  connection=undefined;microphone=undefined;sessionId=undefined;startedAt=undefined;
  if(releasedId)void bridgeCall('activeCallScreen',{enabled:false,callId:releasedId}).catch(()=>{});
  audio.pause();audio.srcObject=null;ice=[];processed=0;observedAnswer=false;
  durationView.hidden=true;durationView.textContent='';stripDuration.textContent='';
  if(dmHeroTime){dmHeroTime.hidden=true;dmHeroTime.textContent='';}
  if(topDuration){topDuration.hidden=true;topDuration.textContent='';}
  if(topPill)topPill.hidden=true;
  if(callDock)callDock.hidden=true;
  delete sheet.dataset.phase;
  delete sheet.dataset.incoming;
  ringSilenced=false;
  syncIncomingRingControls();
  syncMute();
  callAudioRoute='earpiece';
  control('speaker').setAttribute('aria-pressed','false');
  labelControl('speaker','Speaker');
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
  const wantHdStereo=Boolean(window.__haruMe?.hdVoice256||(activeAudioPolicy?.scope==='dm'&&Number(activeAudioPolicy.sendMaxKbps)>=256));
  const stream=await navigator.mediaDevices.getUserMedia({audio:buildMicConstraints(micDeviceId,false,wantHdStereo),video:false});
  for(const t of stream.getAudioTracks())tagSpeechTrack(t);
  if(inputMode==='ptt'){
   micMuted=true;pttActive=false;
   for(const t of stream.getAudioTracks())t.enabled=false;
  }
  return stream;
 }
 async function resumeDmCallOnServer(force=false){
  if(!sessionId||!startedAt||!boundConv||voiceJoined||dmResuming)return false;
  if(!force&&Date.now()-dmLastResumeAt<4500)return false;
  const fromUser=active?.from||dmCallFrom;
  const toUser=active?.to||dmCallTo;
  if(!fromUser||!toUser)return false;
  dmResuming=true;dmLastResumeAt=Date.now();
  const callId=sessionId,convId=boundConv;
  try{
   await callRequest('call/resume',{id:callId,client,from:fromUser,to:toUser,startedAt,renegotiate:true},undefined,convId);
   if(sessionId!==callId||boundConv!==convId)return false;
   if(!active||active.id!==callId){
    active={id:callId,from:fromUser,to:toUser,phase:'connected',owned:true,renegotiate:true,startedAt};
   }else{
    active.renegotiate=true;
    active.owned=true;
    active.phase='connected';
   }
   pollController?.abort();
   return true;
  }catch(err){
   if(err?.status===409&&/ended/i.test(err.message||'')){
    if(sessionId===callId)dismiss('Call ended.');
   }
   return false;
  }finally{
   dmResuming=false;
  }
 }
 async function makePeer(callId,stream){
  const convId=boundConv||window.__haruConvId;
  const config=await getVoiceIceConfig(convId,true);
  if(sessionId!==callId){stream.getTracks().forEach(track=>track.stop());return;}
  const rtc=new RTCPeerConnection({...(config||{}),bundlePolicy:'max-bundle',rtcpMuxPolicy:'require'});connection=rtc;
  const partner=active?(active.from===account?active.to:active.from):(callPartnerId||peer||latest?.convTitle||'Call');
  const fromUser=active?.from||dmCallFrom||account||'';
  const toUser=active?.to||dmCallTo||partner||'';
  void bridgeCall('activeCallScreen',{enabled:true,callId,client,convId,partner,partnerName:label(partner,active)||callPartnerName||defaultName(),from:fromUser,to:toUser}).then(result=>{
   if(connection!==rtc||sessionId!==callId)return;
   speakerAvailable=Boolean(result?.speakerAvailable);
   if(result?.audioRoute)syncSpeakerRoute(result.audioRoute,Boolean(result?.speakerEnabled));
   if(result?.background===false)window.__hjCallBackgroundUnavailable(callId);
   if(minimized)void bridgeCall('callPresentation',{callId,expanded:false}).catch(()=>{});
   if(active||!starting)void bridgeCall('callSignaled',{callId}).catch(()=>{});
   if(startedAt)void bridgeCall('callConnected',{callId,at:startedAt}).catch(()=>{});
   render();
  }).catch(()=>{});
  const track=stream.getAudioTracks()[0];
  if(!track||track.readyState!=='live')throw Error('No active microphone was found.');
  tagSpeechTrack(track);
  outgoingAudio=rtc.addTrack(track,stream);
  void tuneVoiceAudioSender(outgoingAudio,'dm');
  syncAudioPrefControls();
  watchMicrophone(stream);
  startDmSelfMonitor(stream);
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
  const canRenegotiate=()=>Boolean(connection===rtc&&sessionId===callId&&startedAt&&(active?.renegotiate!==false));
  async function attemptIceRestart(allowCalleeFallback=false){
   if(!canRenegotiate()||negotiating)return;
   const isCaller=(active?.from||dmCallFrom)===account;
   if(!isCaller&&!allowCalleeFallback)return;
   if(iceRestarts>=10||Date.now()-lastIceRestart<4500)return;
   negotiating=true;lastIceRestart=Date.now();iceRestarts++;
   try{
    if(rtc.signalingState==='have-local-offer'){
     if(restartOffer&&Date.now()-lastOfferSentAt<12000){
      await postRestartDescription(callId,'offer',restartOffer);
      return;
     }
     await rtc.setLocalDescription({type:'rollback'}).catch(()=>{});
     restartOffer=undefined;
    }
    if(rtc.signalingState!=='stable')return;
    try{
     const freshCfg=await getVoiceIceConfig(convId,true);
     if(connection!==rtc||sessionId!==callId)return;
     if(freshCfg?.iceServers?.length&&typeof rtc.setConfiguration==='function'){
      try{rtc.setConfiguration({iceServers:freshCfg.iceServers,bundlePolicy:'max-bundle',rtcpMuxPolicy:'require'});}catch{}
     }
    }catch{}
    const offer=await rtc.createOffer({iceRestart:true});
    if(connection!==rtc||sessionId!==callId)return;
    await setTunedLocalDescription(rtc,offer,'dm');
    if(connection!==rtc||sessionId!==callId)return;
    restartOffer={type:rtc.localDescription.type,sdp:rtc.localDescription.sdp};
    lastOfferSentAt=Date.now();
    await postRestartDescription(callId,'offer',restartOffer);
   }catch{/* Retry on next scheduled recovery tick if signaling was interrupted. */}
   finally{negotiating=false;}
  }
  function requestIceRestart(allowCalleeFallback=false){
   if(!canRenegotiate())return;
   const isCaller=(active?.from||dmCallFrom)===account;
   if(isCaller){void attemptIceRestart(false);return;}
   if((active?.to||dmCallTo)===account){
    if(Date.now()-lastRestartRequest>=4500){
     lastRestartRequest=Date.now();
     void post('reconnect',callId).catch(async err=>{
      if(err?.status===409&&sessionId===callId&&startedAt){
       if(await resumeDmCallOnServer(true)&&sessionId===callId){
        void post('reconnect',callId).catch(()=>{});
       }
      }
     });
    }
    if(allowCalleeFallback)void attemptIceRestart(true);
   }
  }
  rtc.__hjRestartIce=attemptIceRestart;
  rtc.__hjRequestRestart=requestIceRestart;
  function markDmConnected(){
   clearDmRecoveryTimers();
   iceRestarts=0;
   if(!startedAt){
    startedAt=Date.now();
    void post('connected',callId).catch(()=>{});
    void bridgeCall('callConnected',{callId,at:startedAt}).catch(()=>{});
   }
   if(!heartbeatTimer){
    heartbeatTimer=setInterval(()=>{
     if(sessionId===callId&&boundConv&&startedAt){
      void post('heartbeat',callId,{},boundConv).then(res=>{
       if(sessionId===callId&&res?.restartAt&&res.restartAt>handledRestartAt&&connection===rtc){
        handledRestartAt=res.restartAt;
        if((active?.from||dmCallFrom)===account)void attemptIceRestart(false);
       }
      }).catch(err=>{
       if(sessionId===callId&&err?.status===409)void resumeDmCallOnServer();
      });
     }
    },18000);
   }
   callAudioReady=true;
   sheet.dataset.phase='connected';
   status('Connected');
   if(durationView.hidden)durationView.textContent='0:00';
   durationView.hidden=false;
   if(dmHeroTime){if(dmHeroTime.hidden)dmHeroTime.textContent='0:00';dmHeroTime.hidden=false;}
   if(topDuration){if(topDuration.hidden)topDuration.textContent='0:00';topDuration.hidden=false;}
   updateDuration();syncStrip();
   control('speaker').hidden=!speakerAvailable;
   if(callDock)callDock.hidden=false;
   visuals?.render(true);
   micToggle.hidden=!navigator.mediaDevices.enumerateDevices;
   applyDmPartnerAudio();
   syncDmCards();
   if(audio.paused)void playCallAudio();
  }
  function handleInterruption(isFailed){
   if(connection!==rtc)return;
   if(!startedAt){
    if(isFailed)end('Could not connect the call.');
    return;
   }
   sheet.dataset.phase='connecting';
   status('Reconnecting…');
   requestIceRestart(false);
   if(!dmRetryTimers.length){
    const schedule=[
     [6000,false],
     [15000,true],
     [32000,true],
     [55000,true],
     [85000,true]
    ];
    for(const [delayMs,fallback] of schedule){
     dmRetryTimers.push(setTimeout(()=>{
      if(connection===rtc&&!isDmRtcConnected(rtc))requestIceRestart(fallback);
     },delayMs));
    }
   }
   if(!disconnectTimer)disconnectTimer=setTimeout(()=>{
    disconnectTimer=undefined;
    if(connection===rtc&&!isDmRtcConnected(rtc))end('Call disconnected.');
   },120000);
  }
  rtc.oniceconnectionstatechange=()=>{
   if(connection!==rtc)return;
   if(rtc.iceConnectionState==='connected'||rtc.iceConnectionState==='completed'){
    markDmConnected();
    return;
   }
   if(rtc.iceConnectionState==='disconnected'||rtc.iceConnectionState==='failed')handleInterruption(rtc.iceConnectionState==='failed');
  };
  rtc.onconnectionstatechange=()=>{
   if(connection!==rtc)return;
   if(rtc.connectionState==='connected'){
    markDmConnected();
    return;
   }
   if(rtc.connectionState==='disconnected')handleInterruption(false);
   if(rtc.connectionState==='failed')handleInterruption(true);
  };
  return rtc;
 }
 async function sendDescription(rtc,callId,kind){
  const desc=kind==='offer'?await rtc.createOffer():await rtc.createAnswer();
  await setTunedLocalDescription(rtc,desc,'dm');
  if(outgoingAudio)void tuneVoiceAudioSender(outgoingAudio,'dm');
  if(connection===rtc)await post('signal',callId,{kind,value:{type:rtc.localDescription.type,sdp:rtc.localDescription.sdp}});
 }
 async function postRestartDescription(callId,kind,value){
  const sig=AbortSignal.timeout?AbortSignal.timeout(14000):undefined;
  try{
   return await callRequest('call/signal',{id:callId,client,kind,value},sig);
  }catch(err){
   if(err?.status===409&&sessionId===callId&&startedAt){
    const resumed=await resumeDmCallOnServer(true);
    if(resumed&&sessionId===callId){
     const retrySig=AbortSignal.timeout?AbortSignal.timeout(14000):undefined;
     return await callRequest('call/signal',{id:callId,client,kind,value},retrySig);
    }
   }
   throw err;
  }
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
    const restarting=Boolean(startedAt&&event.from&&event.from!==account);
    const offerCollision=rtc.signalingState!=='stable';
    const politePeer=call.to===account||!isDmRtcConnected(rtc);
    const allowOffer=restarting?(!offerCollision||politePeer):(!observedAnswer&&call.to===account);
    if(restarting&&restartAnswer?.version===event.v){
     await postRestartDescription(call.id,'answer',restartAnswer.value);
     restartAnswer=undefined;
     processed=event.v;
     continue;
    }
    if(allowOffer){
     if(restarting){
      try{
       const freshCfg=await getVoiceIceConfig(boundConv||window.__haruConvId,false);
       if(connection!==rtc||sessionId!==call.id)return;
       if(freshCfg?.iceServers?.length&&typeof rtc.setConfiguration==='function'){
        try{rtc.setConfiguration({iceServers:freshCfg.iceServers,bundlePolicy:'max-bundle',rtcpMuxPolicy:'require'});}catch{}
       }
      }catch{}
      if(rtc.signalingState!=='stable'){
       await rtc.setLocalDescription({type:'rollback'}).catch(()=>{});
       restartOffer=undefined;
      }
     }
     await rtc.setRemoteDescription(event.value);
     for(const candidate of ice.splice(0))await rtc.addIceCandidate(candidate).catch(()=>{});
     if(!observedAnswer){
      observedAnswer=true;
      if(!restarting)visuals?.acceptOffer(rtc);
     }
     if(restarting){
      await setTunedLocalDescription(rtc,await rtc.createAnswer(),'dm');
      if(connection!==rtc)return;
      restartAnswer={version:event.v,value:{type:rtc.localDescription.type,sdp:rtc.localDescription.sdp}};
      await postRestartDescription(call.id,'answer',restartAnswer.value);
      restartAnswer=undefined;
     }else await sendDescription(rtc,call.id,'answer');
    }
   }else if(event.kind==='answer'){
    if(rtc.signalingState==='have-local-offer'){
     await rtc.setRemoteDescription(event.value);
     observedAnswer=true;
     restartOffer=undefined;
     for(const candidate of ice.splice(0))await rtc.addIceCandidate(candidate).catch(()=>{});
    }
   }
   processed=event.v;
  }
 }
 const shouldOpenFullChat=()=>document.documentElement.dataset.hjChatBubble==='true'&&window.__hjNativeCallBackground;
 async function startCall(){
  if(active&&active.phase==='ringing'&&active.until<=Date.now())dismiss();
  if(starting||active||!account)return;
  if(voiceJoined){await leaveVoiceRoom();}
  if(shouldOpenFullChat()){
   try{await bridgeCall('chatCallFull',{convId:boundConv||window.__haruConvId||''});return;}catch(error){notify(error.message);return;}
  }
  const targetConv=window.__haruConvId||boundConv;
  if(!targetConv)return;
  if(boundConv!==targetConv){const savedAcc=account;rebindPoll(targetConv);account=savedAcc;}
  callPartnerId=peer||'';
  callPartnerName=defaultName();
  callPartnerRev=latest?.profiles?.[callPartnerId]||'';
  dmCallFrom=account||'';
  dmCallTo=callPartnerId||'';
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

 // ===== JOINABLE GROUP VOICE + VIDEO + SCREEN SHARE ENGINE =====
 function setVoiceStatus(msg=''){
  if(!voiceSheetStatus)return;
  clearTimeout(voiceStatusTimer);
  voiceSheetStatus.textContent=msg;
  voiceSheetStatus.hidden=!msg;
  if(msg)voiceStatusTimer=setTimeout(()=>{voiceSheetStatus.textContent='';voiceSheetStatus.hidden=true;},4200);
 }
 function voiceMemberLabel(uname,room){
  return room?.nicknames?.[uname]||displayName(uname)||uname;
 }
 function voiceMemberAvatar(uname,room){
  const rev=room?.profiles?.[uname]||latest?.profiles?.[uname];
  return /^[a-f0-9]{32}$/.test(rev||'')?'/api/haru/profile/'+encodeURIComponent(uname)+'?v='+rev:'';
 }
 function ensureVoiceAudioCtx(){
  if(voiceAudioCtx){
   if(voiceAudioCtx.state==='suspended')voiceAudioCtx.resume().catch(()=>{});
   return voiceAudioCtx;
  }
  const Ctx=window.AudioContext||window.webkitAudioContext;
  if(!Ctx)return null;
  try{
   voiceAudioCtx=new Ctx();
   if(voiceAudioCtx.state==='suspended')voiceAudioCtx.resume().catch(()=>{});
   return voiceAudioCtx;
  }catch{return null;}
 }
 function detachVoiceMonitor(uname){
  const m=voiceMonitors.get(uname);
  if(!m)return;
  voiceMonitors.delete(uname);
  try{m.source.disconnect();}catch{}
  try{m.analyser.disconnect();}catch{}
 }
 function attachVoiceMonitor(uname,stream){
  detachVoiceMonitor(uname);
  if(!uname||!stream||!stream.getAudioTracks().length)return;
  const ctx=ensureVoiceAudioCtx();
  if(!ctx)return;
  try{
   const source=ctx.createMediaStreamSource(stream);
   const analyser=ctx.createAnalyser();
   analyser.fftSize=256;
   analyser.smoothingTimeConstant=0.45;
   source.connect(analyser);
   voiceMonitors.set(uname,{source,analyser,data:new Uint8Array(analyser.fftSize),level:0,holdUntil:0});
   startVoiceSpeakLoop();
  }catch{}
 }
 function stopAllVoiceMonitors(){
  clearInterval(voiceSpeakTimer);voiceSpeakTimer=0;
  for(const k of [...voiceMonitors.keys()])detachVoiceMonitor(k);
  if(voiceAudioCtx){try{voiceAudioCtx.close().catch(()=>{});}catch{} voiceAudioCtx=null;}
  strip.style.setProperty('--call-voice-level','0');
 }
 function samplePeerHealth(uname,entry,mutedSelf){
  if(!entry?.rtc||entry.closed||entry.healthBusy)return;
  entry.healthBusy=true;
  void entry.rtc.getStats().then(stats=>{
   if(entry.closed||voicePeers.get(uname)!==entry)return;
   let rttMs=null,relay=false,packetsLost=0,packetsRecv=0,bytesRecv=0,packetsSent=0;
   const localCands=new Map(),remoteCands=new Map();
   let activePair=null;
   for(const row of stats.values()){
    if(row.type==='local-candidate')localCands.set(row.id,row);
    else if(row.type==='remote-candidate')remoteCands.set(row.id,row);
    else if(row.type==='candidate-pair'&&(row.nominated||row.selected||row.state==='succeeded')){
     if(!activePair||row.nominated||row.selected)activePair=row;
    }else if(row.type==='inbound-rtp'&&(row.kind||row.mediaType)==='audio'){
     if(typeof row.bytesReceived==='number')bytesRecv+=row.bytesReceived;
     if(typeof row.packetsReceived==='number')packetsRecv+=row.packetsReceived;
     if(typeof row.packetsLost==='number')packetsLost+=Math.max(0,row.packetsLost);
    }else if(row.type==='outbound-rtp'&&(row.kind||row.mediaType)==='audio'){
     if(typeof row.packetsSent==='number')packetsSent+=row.packetsSent;
    }
   }
   if(activePair){
    if(typeof activePair.currentRoundTripTime==='number'&&Number.isFinite(activePair.currentRoundTripTime)){
     rttMs=Math.round(activePair.currentRoundTripTime*1000);
    }
    const lc=localCands.get(activePair.localCandidateId);
    const rc=remoteCands.get(activePair.remoteCandidateId);
    relay=lc?.candidateType==='relay'||rc?.candidateType==='relay';
   }
   if(bytesRecv>0){entry.lastAudioBytes=bytesRecv;entry.lastAudioBytesAt=Date.now();}
   if(packetsSent>0){entry.lastOutAudioPackets=packetsSent;}
   const deltaLost=Math.max(0,packetsLost-(entry.prevPacketsLost??packetsLost));
   const deltaRecv=Math.max(0,packetsRecv-(entry.prevPacketsRecv??packetsRecv));
   entry.prevPacketsLost=packetsLost;
   entry.prevPacketsRecv=packetsRecv;
   const lossRatio=(deltaRecv+deltaLost)>=25?(deltaLost/(deltaRecv+deltaLost)):0;
   entry.rttMs=rttMs;
   entry.relay=relay;
   entry.lossPct=Math.round(lossRatio*100);
   if(!isVoicePeerConnected(entry)){
    entry.quality='poor';
   }else if((rttMs!==null&&rttMs>280)||lossRatio>=0.08){
    entry.quality='poor';
   }else if((rttMs!==null&&rttMs>140)||lossRatio>=0.03){
    entry.quality='fair';
   }else{
    entry.quality='good';
   }
   // Outbound audio watchdog: if connected >= 6.5s, our mic is live & unmuted, and 0 outbound packets sent, re-bind track!
   const liveMic=voiceMic?.getAudioTracks()?.[0];
   if(!mutedSelf&&liveMic&&liveMic.readyState==='live'&&liveMic.enabled&&isVoicePeerConnected(entry)
      &&entry.connectedAt&&(Date.now()-entry.connectedAt>=6500)&&!(entry.lastOutAudioPackets>0)){
    entry.silentOutRestarts=(entry.silentOutRestarts||0)+1;
    if(entry.silentOutRestarts===1&&entry.audioSender){
     void entry.audioSender.replaceTrack(liveMic).catch(()=>{});
    }else if(entry.silentOutRestarts===2&&!entry.recoveryTimer){
     void recoverVoicePeer(uname,entry,voiceRoomId,true);
    }
   }
   updatePeerTileHealth(uname,entry);
   if(voicePeerMenuUser===uname)updatePeerMenu();
   syncRoomHealthBadge();
  }).catch(()=>{}).finally(()=>{entry.healthBusy=false;});
 }
 function updatePeerTileHealth(uname,entry){
  if(!voiceGrid)return;
  for(const tile of voiceGrid.children){
   if(tile.dataset.vsUser!==uname)continue;
   const sigEl=tile.querySelector('.vs-sig-bars');
   if(sigEl){
    const tier=isVoicePeerConnected(entry)?(entry.quality||'good'):'poor';
    if(sigEl.dataset.tier!==tier){
     sigEl.dataset.tier=tier;
     sigEl.innerHTML=renderQualityBarsSvg(tier);
    }
    sigEl.title=isVoicePeerConnected(entry)
     ?((entry.relay?'Relayed':'Direct')+(entry.rttMs!==null?' · '+entry.rttMs+' ms':''))
     :'Connecting…';
   }
  }
 }
 function syncRoomHealthBadge(){
  if(!vsRoomHealth||!voiceJoined)return;
  const entries=[...voicePeers.values()].filter(e=>!e.closed);
  if(!entries.length){
   vsRoomHealth.hidden=false;
   vsRoomHealth.dataset.tier='good';
   vsRoomHealth.innerHTML=renderQualityBarsSvg('good')+'<span>Ready</span>';
   return;
  }
  const reconnecting=entries.some(e=>!isVoicePeerConnected(e));
  const poor=entries.some(e=>e.quality==='poor');
  const fair=entries.some(e=>e.quality==='fair');
  const rtts=entries.map(e=>e.rttMs).filter(v=>typeof v==='number');
  const maxRtt=rtts.length?Math.max(...rtts):null;
  const tier=reconnecting||poor?'poor':fair?'fair':'good';
  vsRoomHealth.hidden=false;
  vsRoomHealth.dataset.tier=tier;
  const txt=reconnecting?'Connecting…':(maxRtt!==null?('HD · '+maxRtt+' ms'):'HD Voice');
  vsRoomHealth.innerHTML=renderQualityBarsSvg(tier)+'<span>'+txt+'</span>';
 }
 function startVoiceSpeakLoop(){
  if(voiceSpeakTimer)return;
  voiceSpeakTimer=setInterval(()=>{
   if(!voiceJoined)return;
   voiceLoopTick++;
   // Periodically resume any connected remote <audio> or visible <video> silently paused by mobile OS / WebView focus changes.
   if(voiceLoopTick%16===0){
    if(!voiceDeafened&&voiceLoopTick%32===0)resumeAllVoicePeerAudio(false);
    if(vsSpotlight&&!vsSpotlight.hidden&&vsSpotVideo?.srcObject&&vsSpotVideo.paused){
     void vsSpotVideo.play().catch(()=>{});
    }
    if(voiceGrid){
     for(const v of voiceGrid.querySelectorAll('.vs-tile-media:not([hidden]) video')){
      if(v.srcObject&&v.paused)void v.play().catch(()=>{});
     }
    }
   }
   const parts=voiceRoomState?.participants||[];
   const mutedSet=new Set(parts.filter(p=>p.muted).map(p=>p.user));
   if(voiceMuted&&account)mutedSet.add(account);
   // Periodic RTT / packet loss / outbound audio health check every ~2.5s (runs even if hidden!)
   if(voiceLoopTick%28===0){
    for(const [uname,entry] of voicePeers.entries()){
     if(!entry.closed)samplePeerHealth(uname,entry,voiceMuted);
    }
   }
   if(document.hidden)return;
   const now=performance.now();
   let peak=0;
   const paintTile=(uname,out)=>{
    if(out>peak)peak=out;
    if(voiceGrid){
     for(const tile of voiceGrid.children){
      if(tile.dataset.vsUser===uname){
       tile.style.setProperty('--speak-level',String(out));
       tile.classList.toggle('is-speaking',out>=0.14);
      }
     }
    }
   };
   // Local microphone via AudioContext analyser (never attaches AudioContext to remote WebRTC streams!).
   for(const [uname,m] of voiceMonitors.entries()){
    let strength=0;
    const sampleRaw=uname===account&&vsInputPanel&&!vsInputPanel.hidden;
    if(!mutedSet.has(uname)||sampleRaw){
     try{
      m.analyser.getByteTimeDomainData(m.data);
      let sum=0;
      for(let i=0;i<m.data.length;i++){
       const v=(m.data[i]-128)/128;
       sum+=v*v;
      }
      strength=Math.sqrt(sum/m.data.length);
     }catch{}
    }
    if(uname===account&&vsMicMeterFill){
     const pct=Math.min(100,Math.round(strength*440));
     vsMicMeterFill.style.width=(mutedSet.has(uname)?0:pct)+'%';
    }
    if(strength>0.022&&!mutedSet.has(uname))m.holdUntil=now+230;
    const target=(now<m.holdUntil&&!mutedSet.has(uname))?Math.min(1,0.32+strength*5.2):0;
    m.level+=(target-m.level)*(target>m.level?0.78:0.46);
    paintTile(uname,m.level<0.05?0:Math.round(m.level*20)/20);
   }
   // Remote peers via RTCRtpReceiver.getStats() (same reliable method as 1-on-1 calls; never interferes with <audio> playback).
   for(const [uname,entry] of voicePeers.entries()){
    if(entry.closed)continue;
    if(!entry.audioReceiver||entry.audioTrack?.readyState!=='live'){
     entry.speakLevel=(entry.speakLevel||0)*0.45;
     paintTile(uname,entry.speakLevel<0.05?0:Math.round(entry.speakLevel*20)/20);
     continue;
    }
    if(voiceLoopTick%2===0&&!entry.statsBusy){
     entry.statsBusy=true;
     void entry.audioReceiver.getStats().then(stats=>{
      if(entry.closed||voicePeers.get(uname)!==entry)return;
      const row=[...stats.values()].find(r=>r.type==='inbound-rtp'&&(r.kind||r.mediaType)==='audio');
      let strength=0;
      if(row){
       if(typeof row.bytesReceived==='number'&&row.bytesReceived>0){
        entry.lastAudioBytes=row.bytesReceived;
        entry.lastAudioBytesAt=Date.now();
       }
       const dur=row.totalSamplesDuration-(entry.audioStatsPrior?.totalSamplesDuration??0);
       const eng=row.totalAudioEnergy-(entry.audioStatsPrior?.totalAudioEnergy??0);
       const measured=dur>0&&eng>=0?Math.sqrt(eng/dur):0;
       strength=Number.isFinite(measured)&&dur>0?measured:(dur===0?0:row.audioLevel||0);
       entry.audioStatsPrior=row;
      }
      // Audio-flow watchdog: if connected >= 6.5s, peer is NOT muted, and 0 inbound audio bytes arrived, FORCE recovery!
      if(!mutedSet.has(uname)&&isVoicePeerConnected(entry)&&entry.connectedAt&&(Date.now()-entry.connectedAt>=6500)
         &&!(entry.lastAudioBytes>0)&&(entry.silentAudioRestarts||0)<2&&!entry.recoveryTimer){
       entry.silentAudioRestarts=(entry.silentAudioRestarts||0)+1;
       void recoverVoicePeer(uname,entry,voiceRoomId,true);
      }
      if(mutedSet.has(uname)||entry.localMuted){
       entry.speakLevel=(entry.speakLevel||0)*0.45;
       paintTile(uname,entry.speakLevel<0.05?0:Math.round(entry.speakLevel*20)/20);
       return;
      }
      const tNow=performance.now();
      if(strength>0.021)entry.speakHoldUntil=tNow+240;
      const target=tNow<(entry.speakHoldUntil||0)?Math.min(1,0.34+strength*5.0):0;
      entry.speakLevel=(entry.speakLevel||0)+(target-(entry.speakLevel||0))*(target>(entry.speakLevel||0)?0.80:0.52);
      paintTile(uname,entry.speakLevel<0.05?0:Math.round(entry.speakLevel*20)/20);
     }).catch(()=>{}).finally(()=>{entry.statsBusy=false;});
    }
   }
   if(voiceJoined&&voiceMinimized)strip.style.setProperty('--call-voice-level',String(peak));
  },90);
 }
 function stopVoiceProjection(token){
  if(voiceProjection===token)voiceProjection=null;
  token?.pcm?.stop?.();
  if(token)void bridgeCall('callShareStop',{callId:token.callId}).catch(()=>{});
 }
 window.__hjVoiceShareAudio=(id,base64,sampleRate,channels)=>{
  const token=voiceProjection;
  if(!token||id!==token.callId)return;
  token.pcm?.pushPcm16?.(base64,sampleRate,channels);
 };
 window.__hjVoiceShareFrame=(id,base64)=>{
  const token=voiceProjection;
  if(!token||id!==token.callId||token.decoding)return;
  token.decoding=true;
  const frame=new Image();
  frame.onload=()=>{
   token.decoding=false;
   if(voiceProjection!==token)return;
   if(token.canvas.width!==frame.naturalWidth||token.canvas.height!==frame.naturalHeight){
    token.canvas.width=frame.naturalWidth;token.canvas.height=frame.naturalHeight;
   }
   token.context.drawImage(frame,0,0);
   token.frame.requestFrame();
  };
  frame.onerror=()=>{token.decoding=false;};
  frame.src='data:image/jpeg;base64,'+base64;
 };
 window.__hjVoiceShareEnded=id=>{
  if(voiceProjection?.callId!==id)return;
  voiceProjection=null;
  if(voiceMediaMode==='screen')void toggleVoiceMedia('screen');
 };
 async function startVoiceNativeScreen(){
  const sq=window.__haruScreenQuality;
  const maxH=sq?(sq.get?.()||sq.getHeight?.()||720):720;
  const wantAud=Boolean(sq?.getShareAudio?.());
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(144,Math.min(1440,maxH));canvas.height=Math.round(canvas.width*16/9);
  const context=canvas.getContext('2d',{alpha:false});
  if(context){context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';}
  const stream=canvas.captureStream(0);
  const frame=stream.getVideoTracks()[0];
  if(frame){try{if('contentHint' in frame)frame.contentHint='detail';}catch{}}
  const token={callId:voiceNativeCallId||voiceRoomId,canvas,context,frame,decoding:false,pcm:null};
  voiceProjection=token;
  try{
   const res=await bridgeCall('callShareStart',{callId:token.callId,maxHeight:maxH,shareAudio:wantAud});
   if(!voiceJoined||voiceProjection!==token)throw new DOMException('Screen sharing stopped.','AbortError');
   if(wantAud&&res?.audioActive){
    const pcm=window.__haruNativePcmSource?.create?.();
    if(pcm?.track){
     token.pcm=pcm;
     stream.addTrack(pcm.track);
    }
   }
   return stream;
  }catch(err){
   stream.getTracks().forEach(t=>t.stop());
   stopVoiceProjection(token);
   throw err;
  }
 }
 function voiceVideoProfile(nextMode,remoteCount){
  const peers=Math.max(1,remoteCount||voicePeers.size||1);
  if(nextMode==='screen'){
   const sq=window.__haruScreenQuality;
   const pre=sq?.preset?.()||sq?.getPreset?.()||{height:720,maxBitrate:3200000,fps:30};
   if(peers<=1)return {maxBitrate:pre.maxBitrate,maxFramerate:pre.fps,scaleResolutionDownBy:1.0,degradationPreference:'maintain-resolution'};
   if(peers<=3)return {maxBitrate:Math.min(pre.maxBitrate,Math.max(400000,Math.round(pre.maxBitrate*0.72))),maxFramerate:Math.min(pre.fps,60),scaleResolutionDownBy:1.0,degradationPreference:'maintain-resolution'};
   if(peers<=5)return {maxBitrate:Math.min(pre.maxBitrate,3200000),maxFramerate:Math.min(pre.fps,30),scaleResolutionDownBy:1.0,degradationPreference:'maintain-resolution'};
   return {maxBitrate:Math.min(pre.maxBitrate,1600000),maxFramerate:Math.min(pre.fps,24),scaleResolutionDownBy:pre.height>720?1.25:1.0,degradationPreference:'maintain-resolution'};
  }
  if(peers<=1)return {maxBitrate:2800000,maxFramerate:30,scaleResolutionDownBy:1.0,degradationPreference:'balanced'};
  if(peers<=3)return {maxBitrate:1400000,maxFramerate:30,scaleResolutionDownBy:1.25,degradationPreference:'balanced'};
  if(peers<=5)return {maxBitrate:800000,maxFramerate:24,scaleResolutionDownBy:1.5,degradationPreference:'balanced'};
  return {maxBitrate:500000,maxFramerate:20,scaleResolutionDownBy:2.0,degradationPreference:'maintain-framerate'};
 }
 function getVoiceOutboundAudio(){
  if(voiceAudioMixer?.isActive?.()){
   const mt=voiceAudioMixer.track();
   if(mt)return {track:mt,stream:new MediaStream([mt])};
  }
  const raw=voiceMic?.getAudioTracks?.()[0]||null;
  return {track:raw,stream:voiceMic};
 }
 async function syncVoiceAudioSendersToTrack(audioTrack,audioStream){
  for(const entry of voicePeers.values()){
   if(entry.closed||!entry.audioSender)continue;
   try{
    await entry.audioSender.replaceTrack(audioTrack||null);
    if(audioStream&&typeof entry.audioSender.setStreams==='function'){
     try{entry.audioSender.setStreams(audioStream);}catch{}
    }
    void tuneVoiceAudioSender(entry.audioSender,'group');
   }catch{}
  }
 }
 async function applyVoiceScreenAudio(screenAudioTrack){
  if(!voiceAudioMixer)return;
  const rawMic=voiceMic?.getAudioTracks?.()[0]||null;
  const micIsMuted=inputMode==='ptt'?!pttActive:voiceMuted;
  if(screenAudioTrack&&screenAudioTrack.readyState==='live'){
   const res=voiceAudioMixer.attach(rawMic,screenAudioTrack,{micMuted:micIsMuted,screenMuted:false});
   if(res.mixed&&res.track){
    await syncVoiceAudioSendersToTrack(res.track,new MediaStream([res.track]));
   }
  }else if(voiceAudioMixer.isActive()){
   const prevMic=voiceAudioMixer.detach(false)||rawMic;
   if(prevMic)prevMic.enabled=!micIsMuted;
   await syncVoiceAudioSendersToTrack(prevMic||null,voiceMic);
  }
  syncAudioPrefControls();
 }
 function renegotiateVoicePeers(){
  if(!voiceJoined||!voiceRoomId)return;
  for(const [uname,entry] of voicePeers.entries()){
   if(entry.closed||!entry.rtc||entry.makingOffer)continue;
   if(entry.rtc.signalingState!=='stable')continue;
   void sendVoiceOffer(uname,entry,voiceRoomId,false);
  }
 }
 async function tuneVoiceVideoSender(rtcSender,nextMode,track,remoteCount){
  if(track){
   try{if('contentHint' in track)track.contentHint=nextMode==='screen'?'detail':'motion';}catch{}
  }
  if(!rtcSender||typeof rtcSender.getParameters!=='function'||typeof rtcSender.setParameters!=='function')return;
  const prof=voiceVideoProfile(nextMode,remoteCount);
  try{
   const params=rtcSender.getParameters()||{};
   if(!Array.isArray(params.encodings)||!params.encodings.length)params.encodings=[{}];
   params.degradationPreference=prof.degradationPreference;
   for(const enc of params.encodings){
    enc.maxBitrate=prof.maxBitrate;
    enc.maxFramerate=prof.maxFramerate;
    enc.scaleResolutionDownBy=prof.scaleResolutionDownBy;
   }
   await rtcSender.setParameters(params);
  }catch{}
 }
 async function tuneVoiceAudioSender(rtcSender,mode='group'){
  if(!rtcSender||typeof rtcSender.getParameters!=='function'||typeof rtcSender.setParameters!=='function')return;
  const targetBitrate=targetVoiceBitrate(mode);
  try{
   const params=rtcSender.getParameters()||{};
   if(!Array.isArray(params.encodings)||!params.encodings.length)params.encodings=[{}];
   for(const enc of params.encodings){
    enc.maxBitrate=targetBitrate;
    enc.priority='high';
    enc.networkPriority='high';
   }
   await rtcSender.setParameters(params);
  }catch{
   try{
    const params=rtcSender.getParameters()||{};
    if(!Array.isArray(params.encodings)||!params.encodings.length)params.encodings=[{}];
    for(const enc of params.encodings)enc.maxBitrate=targetBitrate;
    await rtcSender.setParameters(params);
   }catch{}
  }
 }
 function retuneAllVoiceSenders(){
  const count=Math.max(1,voicePeers.size);
  const vTrack=voiceMediaMode!=='off'?(voiceVideoStream?.getVideoTracks()?.[0]||null):null;
  for(const entry of voicePeers.values()){
   if(entry.closed)continue;
   if(entry.audioSender)void tuneVoiceAudioSender(entry.audioSender,'group');
   if(vTrack&&entry.videoSender)void tuneVoiceVideoSender(entry.videoSender,voiceMediaMode,vTrack,count);
  }
 }
 function postVoiceState(){
  if(!voiceJoined||!voiceConvId)return;
  void callRequest('call/voice/state',{
   client,
   muted:voiceMuted,
   video:voiceMediaMode==='camera',
   sharing:voiceMediaMode==='screen'
  },undefined,voiceConvId).catch(()=>{});
 }
 async function setVoiceVideoTrack(stream,nextMode){
  const track=stream?.getVideoTracks()?.[0]||null;
  const screenAudioTrack=nextMode==='screen'?(stream?.getAudioTracks?.()[0]||null):null;
  const prevStream=voiceVideoStream;
  const wasCamera=voiceMediaMode==='camera';
  const hadHdScreenAudio=isHdScreenAudioActive('group');
  voiceVideoStream=track?stream:null;
  voiceMediaMode=track?nextMode:'off';
  if(track){
   try{if('contentHint' in track)track.contentHint=nextMode==='screen'?'detail':'motion';}catch{}
  }
  await applyVoiceScreenAudio(screenAudioTrack);
  const hasHdScreenAudio=isHdScreenAudioActive('group');
  for(const entry of voicePeers.values()){
   if(entry.closed)continue;
   if(entry.videoSender){
    try{
     const vTx=entry.rtc?.getTransceivers?.()?.find(t=>t.sender===entry.videoSender);
     if(vTx&&vTx.direction!=='sendrecv'){try{vTx.direction='sendrecv';}catch{}}
     await entry.videoSender.replaceTrack(track);
     if(track&&stream&&typeof entry.videoSender.setStreams==='function'){
      try{entry.videoSender.setStreams(stream);}catch{}
     }
     if(track)void tuneVoiceVideoSender(entry.videoSender,nextMode,track);
    }catch{}
   }
  }
  // Renegotiate in-place (no ICE teardown) whenever starting video/screen share OR changing 256k stereo screen audio
  // so watching peers immediately receive active video SSRCs/keyframes & updated 256 kbps Opus SDP without rejoining VC.
  if(track||hadHdScreenAudio!==hasHdScreenAudio){
   renegotiateVoicePeers();
  }
  prevStream?.getTracks().forEach(t=>t.stop());
  if(window.__hjNativeScreenShare&&wasCamera!==(voiceMediaMode==='camera')){
   void bridgeCall('callCameraActive',{callId:voiceNativeCallId||voiceRoomId,enabled:voiceMediaMode==='camera'}).catch(()=>{});
  }
  if(track){
   voiceSpotlightDismissed=false;
   if(nextMode==='screen')voiceSpotlightUser=account;
   track.addEventListener('ended',()=>{
    if(voiceVideoStream===stream&&voiceJoined)void toggleVoiceMedia(nextMode);
   },{once:true});
  }else if(voiceSpotlightUser===account){
   voiceSpotlightUser='';
  }
  if(screenAudioTrack){
   screenAudioTrack.addEventListener('ended',()=>{
    if(voiceVideoStream===stream&&voiceJoined){
     void applyVoiceScreenAudio(null).then(()=>{renderVoiceSheet();vsShareQPop?.render?.();});
    }
   },{once:true});
  }
  postVoiceState();
  renderVoiceSheet();
  vsShareQPop?.render?.();
  syncStrip();
 }
 async function toggleVoiceMedia(kind,switching=false){
  if(!voiceJoined||voiceMediaBusy)return;
  voiceMediaBusy=true;
  setVoiceStatus('');
  renderVoiceSheet();
  const stopping=voiceMediaMode===kind&&!switching;
  let stream=null,token=null;
  try{
   if(stopping||switching){
    if(voiceMediaMode==='screen')stopVoiceProjection(voiceProjection);
    await setVoiceVideoTrack(null,'off');
   }
   if(stopping||!voiceJoined)return;
   if(kind==='camera'){
    const target=switching?(voiceFacing==='user'?'environment':'user'):voiceFacing;
    try{
     stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:target},width:{ideal:1920,min:640},height:{ideal:1080,min:480},frameRate:{ideal:30,max:60}},audio:false});
    }catch(hdErr){
     if(hdErr?.name==='OverconstrainedError'||hdErr?.name==='ConstraintNotSatisfiedError'){
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:target},width:{ideal:1280},height:{ideal:720}},audio:false});
     }else throw hdErr;
    }
    if(voiceJoined)voiceFacing=target;
   }else if(window.__hjNativeScreenShare){
    const pending=startVoiceNativeScreen();
    token=voiceProjection;
    stream=await pending;
   }else if(navigator.mediaDevices.getDisplayMedia){
    const sq=window.__haruScreenQuality;
    const videoConstraints=sq?sq.constraints():{width:{ideal:1280,max:1280},height:{ideal:720,max:720},frameRate:{ideal:30,max:30},cursor:'always'};
    const wantAudio=Boolean(sq?.getShareAudio?.());
    const audioConstraints=wantAudio?(sq.audioConstraints?.()||true):false;
    const req={video:videoConstraints,audio:audioConstraints,...(wantAudio?{systemAudio:'include'}:{})};
    try{
     stream=await navigator.mediaDevices.getDisplayMedia(req);
    }catch(dispErr){
     if(dispErr?.name==='OverconstrainedError'||dispErr?.name==='ConstraintNotSatisfiedError'||dispErr?.name==='TypeError'){
      stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:wantAudio});
     }else throw dispErr;
    }
    const vTrack=stream?.getVideoTracks?.()[0];
    if(vTrack&&sq)await sq.applyLiveTrack(vTrack);
    if(wantAudio&&!stream?.getAudioTracks?.().length){
     setVoiceStatus('Screen shared without audio — tick “Share audio” in the browser picker to include sound.');
    }
   }else{
    setVoiceStatus('Screen sharing is unavailable on this browser.');
    return;
   }
   if(kind==='camera'&&voiceMediaMode==='screen')stopVoiceProjection(voiceProjection);
   await setVoiceVideoTrack(stream,kind);
  }catch(err){
   if(token)stopVoiceProjection(token);
   stream?.getTracks().forEach(t=>t.stop());
   if(voiceJoined&&err?.name!=='AbortError'){
    setVoiceStatus(err?.name==='NotAllowedError'?'Access was canceled. You are still in voice.':(err?.message||'Could not start video.'));
   }
  }finally{
   voiceMediaBusy=false;
   if(voiceJoined)renderVoiceSheet();
  }
 }
 async function applyVoiceScreenQuality(nextHeight){
  if(!voiceJoined||voiceMediaMode!=='screen')return;
  const sq=window.__haruScreenQuality;
  const h=sq?(sq.clampHeight?.(nextHeight)||sq.get?.()||720):720;
  if(window.__hjNativeScreenShare&&voiceProjection){
   await bridgeCall('callShareQuality',{callId:voiceProjection.callId,maxHeight:h}).catch(()=>{});
  }else{
   const vTrack=voiceVideoStream?.getVideoTracks?.()[0];
   if(vTrack&&sq)await sq.applyLiveTrack(vTrack,h);
  }
  retuneAllVoiceSenders();
  renderVoiceSheet();
 }
 document.addEventListener('haru:screen-quality-changed',()=>{
  if(voiceJoined&&voiceMediaMode==='screen')renderVoiceSheet();
 });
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
  syncLaunchAppearance();
 }
 const BLANK_VIDEO_POSTER='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
 function detachVoiceVideo(videoEl){
  if(!videoEl)return;
  if(videoEl._haruRetry1){clearTimeout(videoEl._haruRetry1);videoEl._haruRetry1=0;}
  if(videoEl._haruRetry2){clearTimeout(videoEl._haruRetry2);videoEl._haruRetry2=0;}
  videoEl._haruBindKey='';
  if(videoEl.srcObject)videoEl.srcObject=null;
 }
 function attachAndPlayVoiceVideo(videoEl,stream){
  if(!videoEl)return;
  if(!videoEl.poster)videoEl.poster=BLANK_VIDEO_POSTER;
  videoEl.muted=true;
  videoEl.autoplay=true;
  videoEl.playsInline=true;
  videoEl.setAttribute('playsinline','');
  videoEl.setAttribute('webkit-playsinline','');
  if(!stream){
   detachVoiceVideo(videoEl);
   return;
  }
  const vTrack=stream.getVideoTracks?.()[0]||null;
  const bindKey=(vTrack?.id||'')+':'+(stream.id||'');
  const needsBind=!videoEl.srcObject||videoEl._haruBindKey!==bindKey;
  if(needsBind){
   videoEl._haruBindKey=bindKey;
   // Give each <video> its own MediaStream wrapper so Spotlight & grid tile never contend on one MediaStream in Android WebView.
   videoEl.srcObject=vTrack?new MediaStream([vTrack]):stream;
  }
  const kick=()=>{
   if(!videoEl.srcObject||!videoEl.isConnected)return;
   if(videoEl.paused||videoEl.readyState<2){
    void videoEl.play().catch(()=>{});
   }
  };
  if(!videoEl._haruPlayWired){
   videoEl._haruPlayWired=true;
   videoEl.addEventListener('loadedmetadata',kick);
   videoEl.addEventListener('canplay',kick);
   videoEl.addEventListener('resize',kick);
  }
  kick();
  requestAnimationFrame(kick);
  if(needsBind||videoEl.paused||videoEl.videoWidth===0){
   if(videoEl._haruRetry1)clearTimeout(videoEl._haruRetry1);
   if(videoEl._haruRetry2)clearTimeout(videoEl._haruRetry2);
   videoEl._haruRetry1=setTimeout(()=>{
    videoEl._haruRetry1=0;
    if(!videoEl.srcObject||!videoEl.isConnected)return;
    if(videoEl.paused||videoEl.videoWidth===0){
     if(vTrack&&vTrack.readyState==='live'&&!vTrack.muted&&videoEl.readyState===0){
      videoEl.srcObject=new MediaStream([vTrack]);
     }
     void videoEl.play().catch(()=>{});
    }
   },320);
   videoEl._haruRetry2=setTimeout(()=>{
    videoEl._haruRetry2=0;
    if(!videoEl.srcObject||!videoEl.isConnected)return;
    if(videoEl.paused||videoEl.videoWidth===0){
     if(vTrack&&vTrack.readyState==='live'){
      videoEl.srcObject=new MediaStream([vTrack]);
     }
     void videoEl.play().catch(()=>{});
    }
   },1150);
  }
 }
 function getParticipantVideoStream(p){
  if(p.user===account)return voiceMediaMode!=='off'?voiceVideoStream:null;
  const entry=voicePeers.get(p.user);
  if((p.video||p.sharing)&&entry?.remoteVideoStream)return entry.remoteVideoStream;
  return null;
 }
 function syncAudioBlockedBar(){
  if(!vsAudioBlockedBar)return;
  const anyBlocked=Boolean(voiceJoined&&!voiceDeafened&&[...voicePeers.values()].some(e=>!e.closed&&e.audioBlocked));
  vsAudioBlockedBar.hidden=!anyBlocked;
 }
 function applyPeerAudioSettings(uname,entry){
  if(!entry?.audio)return;
  const vol=getPeerVolume(uname)/100;
  entry.audio.muted=Boolean(voiceDeafened||entry.localMuted||vol<=0);
  entry.audio.volume=Math.max(0,Math.min(1,vol));
  void applySinkId(entry.audio);
 }
 function closePeerMenu(){
  voicePeerMenuUser='';
  if(vsPeerMenu)vsPeerMenu.hidden=true;
 }
 function updatePeerMenu(){
  if(!vsPeerMenu||!voicePeerMenuUser||!voiceJoined){closePeerMenu();return;}
  const uname=voicePeerMenuUser;
  const part=(voiceRoomState?.participants||[]).find(p=>p.user===uname);
  const entry=voicePeers.get(uname);
  if(!part||!entry||entry.closed){closePeerMenu();return;}
  const name=voiceMemberLabel(uname,voiceRoomState);
  if(vsPmName)vsPmName.textContent=name;
  if(vsPmInit)vsPmInit.textContent=name.charAt(0).toUpperCase();
  if(vsPmImg){
   const src=voiceMemberAvatar(uname,voiceRoomState);
   if((vsPmImg.getAttribute('src')||'')!==src){
    vsPmImg.hidden=true;
    if(src)vsPmImg.src=src;else vsPmImg.removeAttribute('src');
   }
  }
  const connected=isVoicePeerConnected(entry);
  let metaTxt=connected?'Connected':'Connecting…';
  if(connected){
   const route=entry.relay?'Relayed (TURN)':'Direct P2P';
   metaTxt=entry.rttMs!==null?(route+' · '+entry.rttMs+' ms'):route;
   if(entry.lossPct>=2)metaTxt+=' · '+entry.lossPct+'% loss';
  }else if(entry.reconnecting){
   metaTxt='Reconnecting…';
  }else if(entry.stalled){
   metaTxt='Connection stalled';
  }
  if(vsPmMeta)vsPmMeta.textContent=metaTxt;
  const vol=getPeerVolume(uname);
  if(vsPmVolVal)vsPmVolVal.textContent=entry.localMuted?'Muted':(vol+'%');
  if(vsPmVolRange&&document.activeElement!==vsPmVolRange)vsPmVolRange.value=String(vol);
  if(vsPmMuteBtn){
   vsPmMuteBtn.setAttribute('aria-pressed',String(Boolean(entry.localMuted)));
   const lbl=vsPmMuteBtn.querySelector('span');
   if(lbl)lbl.textContent=entry.localMuted?'Unmute for me':'Mute for me';
  }
  const hasVid=Boolean(getParticipantVideoStream(part));
  if(vsPmSpotBtn)vsPmSpotBtn.hidden=!hasVid;
 }
 function openPeerMenu(uname){
  if(!vsPeerMenu||!uname||uname===account||!voiceJoined)return;
  if(voicePeerMenuUser===uname&&!vsPeerMenu.hidden){closePeerMenu();return;}
  closeVoiceInputPanel();
  voicePeerMenuUser=uname;
  vsPeerMenu.hidden=false;
  updatePeerMenu();
 }
 if(vsPmImg){
  vsPmImg.onload=()=>{vsPmImg.hidden=false;};
  vsPmImg.onerror=()=>{vsPmImg.hidden=true;};
 }
 let lastVoiceRotateSent=false;
 function syncNativeScreenRotate(enabled){
  const want=Boolean(enabled);
  if(want===lastVoiceRotateSent)return;
  lastVoiceRotateSent=want;
  void bridgeCall('callScreenRotate',{enabled:want}).catch(()=>{});
 }
 function renderVoiceSheet(){
  if(!voiceSheet||!voiceJoined)return;
  const baseParticipants=voiceRoomState?.participants?.length
   ?voiceRoomState.participants
   :[{user:account,muted:voiceMuted,video:voiceMediaMode==='camera',sharing:voiceMediaMode==='screen'}];
  const participants=baseParticipants.map(p=>p.user===account
   ?{...p,muted:voiceMuted,video:voiceMediaMode==='camera',sharing:voiceMediaMode==='screen'}
   :p);
  if(voiceTitle)voiceTitle.textContent=voiceGroupName||'Group Voice';
  if(voiceCount)voiceCount.textContent=participants.length+' in room';
  if(voiceWaitNote)voiceWaitNote.hidden=participants.length>1;
  syncAudioPrefControls();

  // Determine Spotlight video/screen stream
  const activeVideoPeers=participants
   .map(p=>({p,stream:getParticipantVideoStream(p)}))
   .filter(x=>Boolean(x.stream));
  let spot=null;
  if(!voiceSpotlightDismissed&&activeVideoPeers.length){
   spot=activeVideoPeers.find(x=>x.p.user===voiceSpotlightUser)
    ||activeVideoPeers.find(x=>x.p.sharing)
    ||activeVideoPeers[0];
   if(spot)voiceSpotlightUser=spot.p.user;
  }
  function applyGroupVoiceBoostChange(enabled,announce=true){
  if(!voiceJoined)return;
  for(const entry of voicePeers.values()){
   if(!entry.closed&&entry.audioSender)void tuneVoiceAudioSender(entry.audioSender,'group');
  }
  renegotiateVoicePeers();
  syncAudioPrefControls();
  renderVoiceSheet();
  if(announce){
   setVoiceStatus(enabled?'Session temporarily boosted to 256 kbps.':'Session audio returned to 128 kbps.');
  }
 }
 if(vsBoostBtn){
  vsBoostBtn.onclick=async()=>{
   if(!voiceJoined||!voiceConvId||window.__haruMe?.role!=='admin'||vsBoostBtn.disabled)return;
   const next=!isGroupVoiceBoosted();
   vsBoostBtn.disabled=true;
   try{
    const res=await callRequest('call/voice/boost',{client,enabled:next},undefined,voiceConvId);
    if(!voiceJoined)return;
    if(res?.voiceRoom)voiceRoomState={...(voiceRoomState||{}),...res.voiceRoom,boost256:Boolean(res.boost256)};
    else if(voiceRoomState)voiceRoomState={...voiceRoomState,boost256:Boolean(res?.boost256)};
    applyGroupVoiceBoostChange(Boolean(res?.boost256),true);
   }catch(err){
    setVoiceStatus(err?.message||'Could not update session boost.');
   }finally{
    vsBoostBtn.disabled=false;
   }
  };
 }
 if(vsLayoutBtn){
   vsLayoutBtn.hidden=!activeVideoPeers.length;
   const sp=vsLayoutBtn.querySelector('span');
   if(sp)sp.textContent=spot?'Grid':'Stage';
  }
  if(vsSpotlight&&vsSpotVideo){
   if(spot){
    vsSpotlight.hidden=false;
    vsSpotlight.dataset.kind=spot.p.sharing?'screen':'camera';
    const isLocalCam=spot.p.user===account&&voiceMediaMode==='camera';
    vsSpotVideo.classList.toggle('is-mirrored',isLocalCam&&voiceFacing==='user');
    attachAndPlayVoiceVideo(vsSpotVideo,spot.stream);
    const who=spot.p.user===account?'You':voiceMemberLabel(spot.p.user,voiceRoomState);
    const isLocalScreen=spot.p.user===account&&voiceMediaMode==='screen';
    const sq=window.__haruScreenQuality;
    const sqLbl=(sq?.preset?.()||sq?.getPreset?.())?.label||'720p';
    const hasScrAudio=Boolean(isLocalScreen&&voiceAudioMixer?.isActive?.());
    const scrAudioMuted=Boolean(voiceAudioMixer?.isScreenMuted?.());
    const audTag=hasScrAudio?(scrAudioMuted?' · Audio muted':' · Audio'):'';
    if(vsSpotLabel)vsSpotLabel.textContent=spot.p.sharing?(isLocalScreen?('You · Screen · '+sqLbl+audTag):(who+' · Screen share')):(who+' · Camera');
    if(vsSpotAudio){
     vsSpotAudio.hidden=!hasScrAudio;
     if(hasScrAudio){
      vsSpotAudio.classList.toggle('is-muted',scrAudioMuted);
      vsSpotAudio.setAttribute('aria-pressed',String(!scrAudioMuted));
      vsSpotAudio.innerHTML=scrAudioMuted
       ?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6m0-6 6 6"/></svg><span>Muted</span>'
       :'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg><span>Audio</span>';
     }
    }
    if(vsSpotQuality){
     vsSpotQuality.hidden=!isLocalScreen;
     if(isLocalScreen)vsSpotQuality.textContent=sqLbl+' ▾';
    }
    if(vsFlipCam)vsFlipCam.hidden=!isLocalCam;
    if(!voiceSpotWasVisible)voicePlayer?.peek?.();
    voicePlayer?.sync?.();
    voiceSpotWasVisible=true;
   }else{
    vsSpotlight.hidden=true;
    vsSpotlight.classList.remove('is-expanded');
    if(voiceSpotWasVisible){voicePlayer?.reset?.();voiceSpotWasVisible=false;}
    detachVoiceVideo(vsSpotVideo);
    if(vsSpotAudio)vsSpotAudio.hidden=true;
    if(vsSpotQuality)vsSpotQuality.hidden=true;
    if(vsFlipCam)vsFlipCam.hidden=true;
   }
  }
  voiceSheet.toggleAttribute('data-has-spotlight',Boolean(spot));
  syncNativeScreenRotate(Boolean(voiceJoined&&!voiceMinimized&&spot&&spot.p.sharing));
  voiceSheet.toggleAttribute('data-dense',participants.length>=6);
  voiceSheet.dataset.density=participants.length<=1?'solo':participants.length<=4?'small':participants.length<=6?'medium':participants.length<=9?'large':'crowd';

  if(voiceGrid){
   voiceGrid.dataset.count=participants.length<=9?String(participants.length):'many';
   const existingByUser=new Map([...voiceGrid.children].map(el=>[el.dataset.vsUser,el]));
   const nextOrder=[];
   for(const p of participants){
    const isMe=p.user===account;
    const name=voiceMemberLabel(p.user,voiceRoomState);
    const vidStream=getParticipantVideoStream(p);
    const hasVid=Boolean(vidStream);
    let tile=existingByUser.get(p.user);
    if(!tile){
     tile=document.createElement('div');
     tile.dataset.vsUser=p.user;

     const topBar=document.createElement('div');
     topBar.className='vs-tile-top';
     const sigBars=document.createElement('span');
     sigBars.className='vs-sig-bars';
     const mixBtn=document.createElement('button');
     mixBtn.type='button';
     mixBtn.className='vs-tile-mixer-btn';
     mixBtn.setAttribute('aria-label','Audio controls for '+name);
     mixBtn.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14"/></svg>';
     mixBtn.onclick=ev=>{ev.stopPropagation();openPeerMenu(p.user);};
     topBar.append(sigBars,mixBtn);

     const vidWrap=document.createElement('div');
     vidWrap.className='vs-tile-media';
     const vid=document.createElement('video');
     vid.autoplay=true;vid.playsInline=true;vid.muted=true;
     vid.poster=BLANK_VIDEO_POSTER;
     vid.setAttribute('playsinline','');vid.setAttribute('webkit-playsinline','');
     const badge=document.createElement('span');
     badge.className='vs-tile-badge';
     vidWrap.append(vid,badge);

     const av=document.createElement('div');
     av.className='vs-avatar';
     const initSpan=document.createElement('span');
     initSpan.className='vs-av-init';
     const img=document.createElement('img');
     img.alt='';img.hidden=true;
     img.onload=()=>{img.hidden=false;};
     img.onerror=()=>{img.hidden=true;};
     const muteBadge=document.createElement('span');
     muteBadge.className='vs-av-mute-badge';
     muteBadge.hidden=true;
     muteBadge.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3"/><path d="m3 3 18 18"/></svg>';
     av.append(initSpan,img,muteBadge);

     const foot=document.createElement('div');
     foot.className='vs-tile-foot';
     const labelEl=document.createElement('strong');
     const statusRow=document.createElement('div');
     statusRow.className='vs-tile-status-row';
     const subEl=document.createElement('small');
     const eqEl=document.createElement('span');
     eqEl.className='vs-tile-eq';
     eqEl.setAttribute('aria-hidden','true');
     eqEl.innerHTML='<i></i><i></i><i></i>';
     statusRow.append(subEl,eqEl);
     foot.append(labelEl,statusRow);

     tile.append(topBar,vidWrap,av,foot);
    }
    const peerConn=isMe?null:voicePeers.get(p.user);
    const peerConnected=isMe||isVoicePeerConnected(peerConn);
    const localMuted=Boolean(!isMe&&peerConn?.localMuted);
    const peerVol=isMe?100:getPeerVolume(p.user);
    const canRetryTile=Boolean(!isMe&&peerConn&&!peerConnected&&(peerConn.stalled||peerConn.recoveryAttempts>=2));

    tile.classList.add('vs-tile');
    tile.classList.toggle('is-me',isMe);
    tile.classList.toggle('is-muted',Boolean(p.muted));
    tile.classList.toggle('is-local-muted',localMuted);
    tile.classList.toggle('has-video',hasVid);
    tile.classList.toggle('is-spotlit',Boolean(spot&&spot.p.user===p.user));
    tile.classList.toggle('is-reconnecting',Boolean(!isMe&&peerConn&&!peerConnected&&peerConn.reconnecting));
    tile.classList.toggle('is-stalled',Boolean(!isMe&&peerConn&&!peerConnected&&peerConn.stalled));
    tile.onclick=hasVid?()=>{
     voiceSpotlightUser=p.user;
     voiceSpotlightDismissed=false;
     renderVoiceSheet();
    }:canRetryTile?()=>{
     void retryVoicePeerManual(p.user);
    }:null;
    tile.title=canRetryTile?'Tap to retry connecting to '+name:'';

    const topBar=tile.querySelector('.vs-tile-top');
    const sigBars=topBar.querySelector('.vs-sig-bars');
    const mixBtn=topBar.querySelector('.vs-tile-mixer-btn');
    if(isMe){
     topBar.hidden=true;
    }else{
     topBar.hidden=false;
     const tier=peerConnected?(peerConn?.quality||'good'):'poor';
     if(sigBars.dataset.tier!==tier){
      sigBars.dataset.tier=tier;
      sigBars.innerHTML=renderQualityBarsSvg(tier);
     }
     mixBtn.classList.toggle('is-custom',localMuted||peerVol!==100);
     mixBtn.setAttribute('aria-label','Volume and audio controls for '+name);
    }

    const vidWrap=tile.querySelector('.vs-tile-media');
    const vid=vidWrap.querySelector('video');
    const badge=vidWrap.querySelector('.vs-tile-badge');
    if(hasVid){
     vidWrap.hidden=false;
     const isLocalCam=isMe&&voiceMediaMode==='camera';
     vid.classList.toggle('is-mirrored',isLocalCam&&voiceFacing==='user');
     vid.classList.toggle('is-contain',Boolean(p.sharing));
     badge.textContent=p.sharing?'SCREEN':'VIDEO';
     attachAndPlayVoiceVideo(vid,vidStream);
    }else{
     vidWrap.hidden=true;
     detachVoiceVideo(vid);
    }

    const av=tile.querySelector('.vs-avatar');
    av.hidden=hasVid;
    const initSpan=av.querySelector('.vs-av-init');
    const img=av.querySelector('img');
    const muteBadge=av.querySelector('.vs-av-mute-badge');
    initSpan.textContent=name.charAt(0).toUpperCase();
    const src=voiceMemberAvatar(p.user,voiceRoomState);
    if((img.getAttribute('src')||'')!==src){
     img.hidden=true;
     if(src)img.src=src;else img.removeAttribute('src');
    }
    if(muteBadge)muteBadge.hidden=!(p.muted||localMuted);

    const labelEl=tile.querySelector('.vs-tile-foot strong');
    labelEl.textContent=name+(isMe?' (You)':'');
    const subEl=tile.querySelector('.vs-tile-foot small');
    subEl.textContent=!peerConnected
     ?(peerConn?.stalled
       ?'Tap to retry'
       :peerConn?.reconnecting
        ?'Reconnecting…'
        :'Connecting…')
     :localMuted
      ?'Muted for you'
      :p.muted
       ?'Muted'
       :p.sharing
        ?'Sharing screen'
        :p.video
         ?'Camera on'
         :(peerVol<100&&!isMe?('Vol '+peerVol+'%'):'Connected');
    nextOrder.push(tile);
   }
   for(const child of [...voiceGrid.children]){
    if(!nextOrder.includes(child)){
     const v=child.querySelector('video');
     if(v)v.srcObject=null;
     child.remove();
    }
   }
   for(let i=0;i<nextOrder.length;i++){
    if(voiceGrid.children[i]!==nextOrder[i])voiceGrid.insertBefore(nextOrder[i],voiceGrid.children[i]||null);
   }
  }
  syncMute();
  if(vsCamera){
   const camOn=voiceMediaMode==='camera';
   vsCamera.setAttribute('aria-pressed',String(camOn));
   vsCamera.disabled=voiceMediaBusy;
   const sp=vsCamera.querySelector('span:last-child');
   if(sp)sp.textContent=camOn?'Cam On':'Camera';
  }
  if(vsShare){
   const shareOn=voiceMediaMode==='screen';
   vsShare.setAttribute('aria-pressed',String(shareOn));
   vsShare.disabled=voiceMediaBusy;
   const sp=vsShare.querySelector('span:last-child');
   if(sp)sp.textContent=shareOn?'Stop':'Share';
  }
  if(vsDeafen){
   vsDeafen.setAttribute('aria-pressed',String(voiceDeafened));
   const sp=vsDeafen.querySelector('span:last-child');
   if(sp)sp.textContent=voiceDeafened?'Listen':'Deafen';
  }
  if(vsSpeaker){
   vsSpeaker.hidden=!speakerAvailable;
   vsSpeaker.setAttribute('aria-pressed',String(voiceSpeaker));
  }
  syncRoomHealthBadge();
  syncAudioBlockedBar();
  if(voicePeerMenuUser)updatePeerMenu();
  updateDuration();
 }
 function isVoicePeerConnected(entry){
  if(!entry?.rtc)return false;
  const st=entry.rtc.connectionState;
  const iceSt=entry.rtc.iceConnectionState;
  return st==='connected'||iceSt==='connected'||iceSt==='completed';
 }
 function bindVoiceAudioUnlock(){
  if(voiceAudioUnlockBound)return;
  voiceAudioUnlockBound=true;
  const unlock=()=>{
   voiceAudioUnlockBound=false;
   window.removeEventListener('pointerdown',unlock,true);
   window.removeEventListener('keydown',unlock,true);
   if(!voiceJoined)return;
   ensureVoiceAudioCtx();
   resumeAllVoicePeerAudio(false);
  };
  window.addEventListener('pointerdown',unlock,{capture:true,once:true});
  window.addEventListener('keydown',unlock,{capture:true,once:true});
 }
 function getVoiceIceConfig(convId,forceRefresh=false){
  const now=Date.now();
  const targetConv=convId||boundConv||'';
  if(forceRefresh||!configuration||configurationConvId!==targetConv||now-configurationFetchedAt>10*60*1000){
   configurationFetchedAt=now;
   configurationConvId=targetConv;
   configuration=callRequest('call/config',null,undefined,targetConv).then(res=>{
    if(res?.audioPolicy&&typeof res.audioPolicy==='object'){
     activeAudioPolicy=res.audioPolicy;
     syncAudioPrefControls();
    }
    if(res?.screenPolicy&&typeof res.screenPolicy==='object'){
     window.__haruScreenQuality?.setServerPolicy?.(res.screenPolicy);
    }
    return res;
   }).catch(error=>{
    configuration=undefined;configurationConvId='';configurationFetchedAt=0;throw error;
   });
  }
  return configuration;
 }
 document.addEventListener('haru:voice-tier',()=>{
  const prevSdp=targetSdpAudioBitrate('dm');
  configuration=undefined;configurationConvId='';configurationFetchedAt=0;
  if(connection&&outgoingAudio&&boundConv&&!voiceJoined){
   void getVoiceIceConfig(boundConv,true).then(()=>{
    if(outgoingAudio)void tuneVoiceAudioSender(outgoingAudio,'dm');
    syncAudioPrefControls();
    const nextSdp=targetSdpAudioBitrate('dm');
    if(nextSdp!==prevSdp&&connection&&sessionId&&connection.signalingState==='stable'){
     void sendDescription(connection,sessionId,'offer').catch(()=>{});
    }
   }).catch(()=>{});
  }
 });
 document.addEventListener('haru:screen-tier',()=>{
  configuration=undefined;configurationConvId='';configurationFetchedAt=0;
  const sq=window.__haruScreenQuality;
  const targetConv=voiceJoined?voiceConvId:boundConv;
  if(targetConv&&(voiceJoined||connection)){
   void getVoiceIceConfig(targetConv,true).then(()=>{
    if(voiceJoined&&voiceMediaMode==='screen'&&sq){
     void applyVoiceScreenQuality(sq.get?.()||720);
     renegotiateVoicePeers();
    }else if(connection&&outgoingAudio&&!voiceJoined){
     void tuneVoiceAudioSender(outgoingAudio,'dm');
    }
    syncAudioPrefControls();
    vsShareQPop?.render?.();
   }).catch(()=>{});
  }else{
   syncAudioPrefControls();
   vsShareQPop?.render?.();
  }
 });
 function extractFreshVoiceSignals(room){
  if(!room?.signals?.length)return [];
  const fresh=[];
  let maxV=voiceSignalCursor;
  for(const sig of room.signals){
   if(sig.v<=voiceSignalCursor)continue;
   if(sig.v>maxV)maxV=sig.v;
   fresh.push(sig);
  }
  voiceSignalCursor=maxV;
  return fresh;
 }
 async function rejoinVoiceRoom(){
  if(!voiceJoined||!voiceConvId||voiceRejoining||Date.now()-voiceLastRejoinAt<3500)return;
  voiceRejoining=true;
  voiceLastRejoinAt=Date.now();
  try{
   void getVoiceIceConfig(voiceConvId,true).catch(()=>{});
   const res=await callRequest('call/voice/join',{
    client,
    muted:voiceMuted,
    video:voiceMediaMode==='camera',
    sharing:voiceMediaMode==='screen'
   },undefined,voiceConvId);
   if(!voiceJoined)return;
   if(res.epoch)epoch=res.epoch;
   if(typeof res.version==='number')cursor=res.version;
   const prevRoomId=voiceRoomId;
   voiceRoomState=res.voiceRoom;
   voiceRoomId=res.voiceRoom?.id||voiceRoomId;
   voiceSelfSession=res.voiceRoom?.selfSession||voiceSelfSession;
   voiceSignalCursor=-1;
   if(prevRoomId&&voiceRoomId!==prevRoomId){
    for(const uname of [...voicePeers.keys()])closeVoicePeer(uname);
   }
   const fresh=extractFreshVoiceSignals(voiceRoomState);
   await queueVoiceSync(async()=>{
    await syncVoicePeers(voiceRoomState);
    if(fresh.length)await applyVoiceSignals(voiceRoomState,fresh);
    renderVoiceSheet();
    syncStrip();
   });
   pollController?.abort();
  }catch{}
  finally{voiceRejoining=false;}
 }
 function playPeerAudio(entry,announceBlock=true){
  if(!entry?.audio?.srcObject)return;
  applyPeerAudioSettings(entry.user,entry);
  void entry.audio.play().then(()=>{
   entry.audioBlocked=false;
   syncAudioBlockedBar();
  }).catch(()=>{
   if(!voiceJoined||entry.closed)return;
   entry.audioBlocked=true;
   bindVoiceAudioUnlock();
   syncAudioBlockedBar();
   if(announceBlock)setVoiceStatus('Tap "Enable sound" to hear incoming voice.');
  });
 }
 function resumeAllVoicePeerAudio(announceBlock=false){
  if(!voiceJoined)return;
  for(const entry of voicePeers.values()){
   if(entry.closed||!entry.audio?.srcObject)continue;
   applyPeerAudioSettings(entry.user,entry);
   if(!voiceDeafened&&!entry.localMuted&&(entry.audio.paused||entry.audioBlocked)){
    playPeerAudio(entry,announceBlock);
   }
  }
  syncAudioBlockedBar();
 }
 function queueVoiceSync(fn){
  voiceSyncChain=voiceSyncChain.then(fn,fn).catch(()=>{});
  return voiceSyncChain;
 }
 function enqueuePeer(entry,fn){
  if(!entry)return Promise.resolve();
  entry.queue=(entry.queue||Promise.resolve()).then(fn,fn).catch(()=>{});
  return entry.queue;
 }
 async function sendVoiceSignal(roomId,to,kind,value,toSession='',convId=voiceConvId||boundConv,pcGen){
  if(!voiceJoined||voiceRoomId!==roomId||!convId)return false;
  const body={
   id:roomId,client,to,kind,value,
   ...(toSession?{toSession}:{}),
   ...(Number.isInteger(pcGen)?{pcGen}:{})
  };
  const delays=[260,780,1650];
  for(let attempt=0;attempt<=delays.length;attempt++){
   if(!voiceJoined||voiceRoomId!==roomId)return false;
   try{
    const r=await fetch('/api/haru/c/'+encodeURIComponent(convId)+'/call/voice/signal',{
     method:'POST',
     cache:'no-store',
     headers:{'Content-Type':'application/json'},
     body:JSON.stringify(body),
     signal:AbortSignal.timeout?AbortSignal.timeout(8000):undefined
    });
    if(r.ok)return true;
    // Do not retry permanent room/participant/session errors.
    if(r.status===400||r.status===403||r.status===404||r.status===409)return false;
   }catch{}
   if(attempt<delays.length){
    await new Promise(res=>setTimeout(res,delays[attempt]));
   }
  }
  return false;
 }
 function flushPeerIce(targetUser,entry,roomId,convId){
  if(!entry)return;
  clearTimeout(entry.iceFlushTimer);
  entry.iceFlushTimer=0;
  if(!entry.iceOutbox.length)return;
  const batch=entry.iceOutbox.splice(0,48);
  if(!voiceJoined||voiceRoomId!==roomId||voicePeers.get(targetUser)!==entry)return;
  if(batch.length===1){
   void sendVoiceSignal(roomId,targetUser,'ice',batch[0],entry.peerSession,convId,entry.pcGen);
  }else{
   void sendVoiceSignal(roomId,targetUser,'ice-batch',batch,entry.peerSession,convId,entry.pcGen);
  }
  if(entry.iceOutbox.length){
   entry.iceFlushTimer=setTimeout(()=>flushPeerIce(targetUser,entry,roomId,convId),90);
  }
 }
 function closeVoicePeer(uname){
  detachVoiceMonitor(uname);
  const entry=voicePeers.get(uname);
  if(!entry)return;
  voicePeers.delete(uname);
  clearTimeout(entry.recoveryTimer);
  clearTimeout(entry.iceFlushTimer);
  clearTimeout(entry.mediaWatchTimer);
  entry.closed=true;
  entry.iceOutbox.length=0;
  try{
   entry.rtc.onicecandidate=entry.rtc.ontrack=entry.rtc.onconnectionstatechange=entry.rtc.oniceconnectionstatechange=null;
   entry.rtc.close();
  }catch{}
  try{entry.audio.pause();entry.audio.srcObject=null;entry.audio.remove();}catch{}
  entry.remoteVideoStream=null;
  entry.remoteVideoTrack=null;
 }
 function clearPeerRecovery(entry){
  if(!entry)return;
  clearTimeout(entry.recoveryTimer);
  entry.recoveryTimer=0;
 }
 function schedulePeerRecovery(targetUser,entry,roomId,delayMs){
  if(!entry||entry.closed||!voiceJoined||voiceRoomId!==roomId)return;
  clearTimeout(entry.recoveryTimer);
  entry.recoveryTimer=setTimeout(()=>{
   entry.recoveryTimer=0;
   if(!voiceJoined||voiceRoomId!==roomId||voicePeers.get(targetUser)!==entry||entry.closed)return;
   if(isVoicePeerConnected(entry))return;
   void recoverVoicePeer(targetUser,entry,roomId);
  },delayMs);
 }
 async function sendVoiceOffer(targetUser,entry,roomId,iceRestart=false){
  if(!entry||entry.closed||!voiceJoined||voiceRoomId!==roomId||voicePeers.get(targetUser)!==entry)return;
  await enqueuePeer(entry,async()=>{
   if(!voiceJoined||voiceRoomId!==roomId||voicePeers.get(targetUser)!==entry||entry.closed)return;
   if(entry.makingOffer)return;
   if(!iceRestart&&entry.rtc.signalingState!=='stable')return;
   entry.makingOffer=true;
   try{
    if(iceRestart&&entry.rtc.signalingState!=='stable'){
     await entry.rtc.setLocalDescription({type:'rollback'}).catch(()=>{});
    }
    const offer=await entry.rtc.createOffer(iceRestart?{iceRestart:true}:undefined);
    if(!voiceJoined||voiceRoomId!==roomId||voicePeers.get(targetUser)!==entry||entry.closed)return;
    await setTunedLocalDescription(entry.rtc,offer,'group');
    if(entry.audioSender)void tuneVoiceAudioSender(entry.audioSender,'group');
    const vTrack=voiceMediaMode!=='off'?(voiceVideoStream?.getVideoTracks()?.[0]||null):null;
    if(vTrack&&entry.videoSender)void tuneVoiceVideoSender(entry.videoSender,voiceMediaMode,vTrack,voicePeers.size);
    entry.lastOfferAt=Date.now();
    await sendVoiceSignal(
     roomId,
     targetUser,
     'offer',
     {type:entry.rtc.localDescription.type,sdp:entry.rtc.localDescription.sdp},
     entry.peerSession,
     voiceConvId,
     entry.pcGen
    );
    if(entry.iceOutbox.length)flushPeerIce(targetUser,entry,roomId,voiceConvId||boundConv);
   }catch{}
   finally{entry.makingOffer=false;}
  });
 }
 async function rebuildVoicePeerClean(targetUser,roomId,session,nextAttempts=0,refreshIce=false){
  const prevLocalMuted=Boolean(voicePeers.get(targetUser)?.localMuted);
  closeVoicePeer(targetUser);
  if(refreshIce)void getVoiceIceConfig(voiceConvId||boundConv,true).catch(()=>{});
  const rebuilt=await ensureVoicePeer(targetUser,roomId,session);
  if(!rebuilt||rebuilt.closed||!voiceJoined||voiceRoomId!==roomId)return null;
  rebuilt.localMuted=prevLocalMuted;
  rebuilt.recoveryAttempts=nextAttempts;
  rebuilt.reconnecting=true;
  applyPeerAudioSettings(targetUser,rebuilt);
  // Tell the remote peer to also discard its stale RTCPeerConnection before our fresh offer/restart!
  await sendVoiceSignal(roomId,targetUser,'reset',{at:Date.now()},rebuilt.peerSession,voiceConvId,rebuilt.pcGen);
  if(!rebuilt.polite){
   await sendVoiceOffer(targetUser,rebuilt,roomId,false);
  }
  schedulePeerRecovery(targetUser,rebuilt,roomId,8500);
  renderVoiceSheet();
  return rebuilt;
 }
 async function recoverVoicePeer(targetUser,entry,roomId,force=false){
  if(!entry||entry.closed||!voiceJoined||voiceRoomId!==roomId||voicePeers.get(targetUser)!==entry)return;
  if(!force&&isVoicePeerConnected(entry))return;
  entry.recoveryAttempts=(entry.recoveryAttempts||0)+1;
  entry.reconnecting=true;
  renderVoiceSheet();
  // If force (connected yet 0 audio bytes) OR attempts >= 2, do a clean bilateral reset so DTLS & transceivers rebuild cleanly!
  if(!force&&entry.recoveryAttempts===1){
   try{
    const freshCfg=await getVoiceIceConfig(voiceConvId||boundConv,true);
    if(voicePeers.get(targetUser)===entry&&!entry.closed&&freshCfg?.iceServers?.length&&typeof entry.rtc.setConfiguration==='function'){
     try{entry.rtc.setConfiguration({iceServers:freshCfg.iceServers,bundlePolicy:'max-bundle',rtcpMuxPolicy:'require'});}catch{}
    }
   }catch{}
   if(voicePeers.get(targetUser)!==entry||entry.closed)return;
   if(!entry.polite){
    await sendVoiceOffer(targetUser,entry,roomId,true);
   }else{
    await sendVoiceSignal(roomId,targetUser,'restart',{at:Date.now()},entry.peerSession,voiceConvId,entry.pcGen);
   }
   if(voicePeers.get(targetUser)===entry&&!isVoicePeerConnected(entry)){
    schedulePeerRecovery(targetUser,entry,roomId,7000);
   }
   return;
  }
  if(entry.recoveryAttempts<=3||entry.recoveryAttempts%3===0){
   const peerMeta=(voiceRoomState?.participants||[]).find(p=>p.user===targetUser);
   const session=peerMeta?.session||entry.peerSession||'';
   await rebuildVoicePeerClean(targetUser,roomId,session,entry.recoveryAttempts,true);
   return;
  }
  entry.stalled=true;
  entry.reconnecting=false;
  if(!voiceHasTurn){
   setVoiceStatus('Some mobile/WiFi networks block direct voice. Tap a stalled tile to retry, or add TURN.');
  }
  renderVoiceSheet();
  // Keep gentle slow background recovery alive for the entire voice session so long network drops self-heal without rejoining.
  schedulePeerRecovery(targetUser,entry,roomId,22000);
 }
 async function retryVoicePeerManual(targetUser){
  if(!voiceJoined||!voiceRoomId)return;
  const peerMeta=(voiceRoomState?.participants||[]).find(p=>p.user===targetUser);
  if(!peerMeta)return;
  setVoiceStatus('Reconnecting audio with '+voiceMemberLabel(targetUser,voiceRoomState)+'…');
  await rebuildVoicePeerClean(targetUser,voiceRoomId,peerMeta.session||'',0,true);
 }
 async function ensureVoicePeer(targetUser,roomId,peerSession=''){
  let entry=voicePeers.get(targetUser);
  if(entry){
   if(peerSession&&!entry.peerSession)entry.peerSession=peerSession;
   return entry;
  }
  const convId=voiceConvId||boundConv;
  const config=await getVoiceIceConfig(convId,false);
  voiceHasTurn=Boolean(config?.iceServers?.some(s=>{
   const urls=Array.isArray(s?.urls)?s.urls:[s?.urls];
   return urls.some(u=>typeof u==='string'&&/^turns?:/i.test(u));
  }));
  if(!voiceJoined||voiceRoomId!==roomId)return null;
  if(voicePeers.has(targetUser)){
   const existing=voicePeers.get(targetUser);
   if(peerSession&&!existing.peerSession)existing.peerSession=peerSession;
   return existing;
  }
  const rtcConfig={
   ...(config||{}),
   bundlePolicy:'max-bundle',
   rtcpMuxPolicy:'require',
   iceCandidatePoolSize:0
  };
  const rtc=new RTCPeerConnection(rtcConfig);
  const remoteAudio=document.createElement('audio');
  remoteAudio.preload='auto';
  remoteAudio.autoplay=true;remoteAudio.playsInline=true;remoteAudio.muted=voiceDeafened;remoteAudio.volume=getPeerVolume(targetUser)/100;
  remoteAudio.style.cssText='position:fixed;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none';
  document.body.append(remoteAudio);
  const polite=account>targetUser;
  const nextGen=(voicePeerGenSeq.get(targetUser)||0)+1;
  voicePeerGenSeq.set(targetUser,nextGen);
  entry={
   user:targetUser,
   pcGen:nextGen,
   remotePcGen:0,
   rtc,
   audio:remoteAudio,
   audioBlocked:false,
   localMuted:false,
   audioReceiver:null,
   audioTrack:null,
   audioStatsPrior:null,
   lastAudioBytes:0,
   lastAudioBytesAt:0,
   lastOutAudioPackets:0,
   prevPacketsLost:null,
   prevPacketsRecv:null,
   rttMs:null,
   relay:false,
   lossPct:0,
   quality:'good',
   connectedAt:0,
   silentAudioRestarts:0,
   silentOutRestarts:0,
   statsBusy:false,
   healthBusy:false,
   speakLevel:0,
   speakHoldUntil:0,
   remoteVideoStream:null,
   remoteVideoTrack:null,
   remoteWasMedia:false,
   mediaWatchTimer:0,
   audioSender:null,
   videoSender:null,
   iceQueue:[],
   iceOutbox:[],
   iceFlushTimer:0,
   remoteSet:false,
   polite,
   peerSession:peerSession||'',
   makingOffer:false,
   ignoreOffer:false,
   everConnected:false,
   reconnecting:false,
   stalled:false,
   recoveryAttempts:0,
   recoveryTimer:0,
   lastOfferAt:0,
   closed:false,
   queue:Promise.resolve()
  };
  voicePeers.set(targetUser,entry);
  applyPeerAudioSettings(targetUser,entry);
  remoteAudio.addEventListener('playing',()=>{
   if(!entry.closed){entry.audioBlocked=false;syncAudioBlockedBar();}
  });
  if(!polite){
   const outA=getVoiceOutboundAudio();
   if(outA.track){
    tagSpeechTrack(outA.track);
    entry.audioSender=rtc.addTrack(outA.track,outA.stream||new MediaStream([outA.track]));
   }else{
    try{
     const atx=rtc.addTransceiver('audio',{direction:'sendrecv'});
     entry.audioSender=atx.sender;
    }catch{}
   }
   const tx=rtc.addTransceiver('video',{direction:'sendrecv'});
   entry.videoSender=tx.sender;
   const vTrack=voiceVideoStream?.getVideoTracks()?.[0];
   if(vTrack){
    void tx.sender.replaceTrack(vTrack).catch(()=>{});
   }
  }
  rtc.onicecandidate=ev=>{
   if(!voiceJoined||voiceRoomId!==roomId||voicePeers.get(targetUser)!==entry||entry.closed)return;
   if(ev.candidate){
    entry.iceOutbox.push(ev.candidate.toJSON());
    if(entry.iceOutbox.length>=12){
     flushPeerIce(targetUser,entry,roomId,convId);
    }else if(!entry.iceFlushTimer){
     entry.iceFlushTimer=setTimeout(()=>flushPeerIce(targetUser,entry,roomId,convId),110);
    }
   }else{
    flushPeerIce(targetUser,entry,roomId,convId);
   }
  };
  rtc.ontrack=ev=>{
   if(voicePeers.get(targetUser)!==entry||entry.closed)return;
   if(ev.track.kind==='video'){
    entry.remoteVideoTrack=ev.track;
    entry.remoteVideoStream=new MediaStream([ev.track]);
    ev.track.addEventListener('unmute',()=>{
     if(voicePeers.get(targetUser)===entry&&!entry.closed){
      entry.remoteVideoStream=new MediaStream([ev.track]);
      if(entry.mediaWatchTimer){clearTimeout(entry.mediaWatchTimer);entry.mediaWatchTimer=0;}
      renderVoiceSheet();
     }
    });
    ev.track.addEventListener('mute',()=>{if(voicePeers.get(targetUser)===entry&&!entry.closed)renderVoiceSheet();});
    ev.track.addEventListener('ended',()=>{
     if(voicePeers.get(targetUser)===entry){entry.remoteVideoStream=null;entry.remoteVideoTrack=null;renderVoiceSheet();}
    });
    renderVoiceSheet();
    return;
   }
   const aStream=new MediaStream([ev.track]);
   entry.audioReceiver=ev.receiver||null;
   entry.audioTrack=ev.track;
   entry.audioStatsPrior=null;
   remoteAudio.srcObject=aStream;
   playPeerAudio(entry);
   ev.track.addEventListener('unmute',()=>{
    if(voicePeers.get(targetUser)===entry&&!entry.closed)playPeerAudio(entry);
   });
   startVoiceSpeakLoop();
   renderVoiceSheet();
  };
  const onState=()=>{
   if(voicePeers.get(targetUser)!==entry||entry.closed)return;
   const connSt=rtc.connectionState;
   const iceSt=rtc.iceConnectionState;
   if(isVoicePeerConnected(entry)){
    clearPeerRecovery(entry);
    entry.everConnected=true;
    entry.connectedAt=entry.connectedAt||Date.now();
    entry.reconnecting=false;
    entry.stalled=false;
    entry.recoveryAttempts=0;
    if(remoteAudio.srcObject&&remoteAudio.paused)playPeerAudio(entry);
   }else if(connSt==='failed'||iceSt==='failed'){
    entry.reconnecting=true;
    schedulePeerRecovery(targetUser,entry,roomId,650);
   }else if(connSt==='disconnected'||iceSt==='disconnected'){
    entry.reconnecting=true;
    schedulePeerRecovery(targetUser,entry,roomId,3500);
   }
   renderVoiceSheet();
  };
  rtc.onconnectionstatechange=onState;
  rtc.oniceconnectionstatechange=onState;
  schedulePeerRecovery(targetUser,entry,roomId,8500);
  return entry;
 }
 async function syncVoicePeers(room){
  if(!voiceJoined||!room||room.id!==voiceRoomId)return;
  const participantMap=new Map();
  for(const p of (room.participants||[])){
   if(p?.user&&p.user!==account)participantMap.set(p.user,p);
  }
  let topologyChanged=false;
  for(const existing of [...voicePeers.keys()]){
   const nextPeer=participantMap.get(existing);
   const entry=voicePeers.get(existing);
   if(!nextPeer){
    closeVoicePeer(existing);
    topologyChanged=true;
   }else if(nextPeer.session&&entry?.peerSession&&entry.peerSession!==nextPeer.session){
    // Peer rejoined from a fresh tab/device session; tear down stale RTCPeerConnection cleanly.
    closeVoicePeer(existing);
    topologyChanged=true;
   }
  }
  const newOffers=[];
  for(const [other,p] of participantMap.entries()){
   const had=voicePeers.has(other);
   const entry=await ensureVoicePeer(other,room.id,p.session||'');
   if(!entry||!voiceJoined||entry.closed)continue;
   const peerHasMedia=Boolean(p.sharing||p.video);
   if(had){
    if(peerHasMedia&&!entry.remoteWasMedia){
     // Remote peer just started screen share or camera on an existing connection:
     // bind a fresh MediaStream wrapper immediately and verify video frames arrive without needing a VC rejoin.
     if(entry.remoteVideoTrack&&entry.remoteVideoTrack.readyState==='live'){
      entry.remoteVideoStream=new MediaStream([entry.remoteVideoTrack]);
     }
     if(entry.mediaWatchTimer)clearTimeout(entry.mediaWatchTimer);
     entry.mediaWatchTimer=setTimeout(()=>{
      entry.mediaWatchTimer=0;
      if(!voiceJoined||voiceRoomId!==room.id||voicePeers.get(other)!==entry||entry.closed)return;
      const latestMeta=(voiceRoomState?.participants||[]).find(x=>x.user===other);
      if(!latestMeta?.sharing&&!latestMeta?.video)return;
      const trackMissing=!entry.remoteVideoTrack||entry.remoteVideoTrack.muted||entry.remoteVideoTrack.readyState!=='live';
      const spotStalled=Boolean(voiceSpotlightUser===other&&vsSpotVideo&&vsSpotVideo.videoWidth===0);
      if(trackMissing||spotStalled){
       if(entry.remoteVideoTrack&&entry.remoteVideoTrack.readyState==='live'){
        entry.remoteVideoStream=new MediaStream([entry.remoteVideoTrack]);
        renderVoiceSheet();
       }
       if(entry.rtc.signalingState==='stable'&&!entry.makingOffer){
        if(!entry.polite)void sendVoiceOffer(other,entry,room.id,false);
        else void sendVoiceSignal(room.id,other,'restart',{at:Date.now()},entry.peerSession,voiceConvId,entry.pcGen);
       }
      }
     },2200);
    }else if(!peerHasMedia&&entry.mediaWatchTimer){
     clearTimeout(entry.mediaWatchTimer);
     entry.mediaWatchTimer=0;
    }
    entry.remoteWasMedia=peerHasMedia;
    continue;
   }
   entry.remoteWasMedia=peerHasMedia;
   topologyChanged=true;
   if(!entry.polite){
    newOffers.push({other,entry});
   }
  }
  if(topologyChanged)retuneAllVoiceSenders();
  // Stagger simultaneous initial offers in larger (5-8+) rooms to avoid NAT port/CPU spikes.
  newOffers.forEach(({other,entry},idx)=>{
   const delay=newOffers.length>2?idx*75:0;
   if(!delay){
    void sendVoiceOffer(other,entry,room.id,false);
   }else{
    setTimeout(()=>{
     if(voiceJoined&&voiceRoomId===room.id&&voicePeers.get(other)===entry&&!entry.closed){
      void sendVoiceOffer(other,entry,room.id,false);
     }
    },delay);
   }
  });
 }
 async function applyVoiceSignals(room,preExtracted){
  if(!voiceJoined)return;
  const fresh=Array.isArray(preExtracted)?preExtracted:extractFreshVoiceSignals(room);
  if(!fresh.length)return;
  const byUser=new Map((room.participants||[]).map(p=>[p.user,p]));
  const peerJobs=[];
  for(const sig of fresh){
   const from=sig.from;
   if(!from||from===account)continue;
   const peerMeta=byUser.get(from);
   const activeSession=peerMeta?.session||'';
   if(sig.fromSession&&activeSession&&sig.fromSession!==activeSession)continue;
   let entry=voicePeers.get(from);
   if(sig.kind==='reset'){
    if(Number.isInteger(sig.pcGen)&&entry?.remotePcGen>0&&sig.pcGen<entry.remotePcGen)continue;
    const prevMuted=Boolean(entry?.localMuted);
    closeVoicePeer(from);
    entry=await ensureVoicePeer(from,room.id,sig.fromSession||activeSession);
    if(!entry||!voiceJoined||entry.closed)continue;
    entry.localMuted=prevMuted;
    if(Number.isInteger(sig.pcGen))entry.remotePcGen=sig.pcGen;
    applyPeerAudioSettings(from,entry);
    if(!entry.polite){
     peerJobs.push(sendVoiceOffer(from,entry,room.id,false));
    }
    continue;
   }
   if(entry&&sig.fromSession&&entry.peerSession&&entry.peerSession!==sig.fromSession){
    closeVoicePeer(from);
    entry=null;
   }
   // If remote peer created a brand-new RTCPeerConnection (higher pcGen) on an offer, cleanly rebuild our side too!
   if(sig.kind==='offer'&&entry&&Number.isInteger(sig.pcGen)&&entry.remotePcGen>0&&sig.pcGen>entry.remotePcGen){
    const prevMuted=Boolean(entry.localMuted);
    closeVoicePeer(from);
    entry=await ensureVoicePeer(from,room.id,sig.fromSession||activeSession);
    if(entry){entry.localMuted=prevMuted;applyPeerAudioSettings(from,entry);}
   }else{
    entry=await ensureVoicePeer(from,room.id,sig.fromSession||activeSession);
   }
   if(!entry||!voiceJoined||entry.closed)continue;
   peerJobs.push(enqueuePeer(entry,async()=>{
    if(!voiceJoined||voiceRoomId!==room.id||voicePeers.get(from)!==entry||entry.closed)return;
    const rtc=entry.rtc;
    try{
     if(sig.kind==='offer'){
      if(Number.isInteger(sig.pcGen)&&entry.remotePcGen>0&&sig.pcGen<entry.remotePcGen)return;
      if(Number.isInteger(sig.pcGen))entry.remotePcGen=sig.pcGen;
      const offerCollision=entry.makingOffer||rtc.signalingState!=='stable';
      const failedSelf=rtc.connectionState==='failed'||rtc.iceConnectionState==='failed';
      entry.ignoreOffer=!entry.polite&&offerCollision&&!failedSelf;
      if(entry.ignoreOffer)return;
      if(offerCollision){
       await rtc.setLocalDescription({type:'rollback'}).catch(()=>{});
      }
      await rtc.setRemoteDescription(sig.value);
      entry.remoteSet=true;
      const audioTx=rtc.getTransceivers().find(t=>t.mid!==null&&t.receiver?.track?.kind==='audio')
       ||rtc.getTransceivers().find(t=>t.receiver?.track?.kind==='audio');
      if(audioTx){
       const outA=getVoiceOutboundAudio();
       const localAudioTrack=outA.track;
       const localAudioStream=outA.stream;
       if(localAudioTrack)tagSpeechTrack(localAudioTrack);
       if(localAudioTrack&&!audioTx.sender.track){
        // Canonical Unified Plan binding: addTrack matches the incoming recvonly transceiver,
        // binds both track + stream (msid), switches direction to sendrecv, and emits SSRC in answer!
        try{
         entry.audioSender=rtc.addTrack(localAudioTrack,localAudioStream||new MediaStream([localAudioTrack]));
        }catch{
         try{audioTx.direction='sendrecv';}catch{}
         entry.audioSender=audioTx.sender;
         await audioTx.sender.replaceTrack(localAudioTrack).catch(()=>{});
         if(localAudioStream&&typeof audioTx.sender.setStreams==='function'){
          try{audioTx.sender.setStreams(localAudioStream);}catch{}
         }
        }
       }else{
        try{audioTx.direction='sendrecv';}catch{}
        entry.audioSender=audioTx.sender;
        if(localAudioTrack&&audioTx.sender.track!==localAudioTrack){
         await audioTx.sender.replaceTrack(localAudioTrack).catch(()=>{});
         if(localAudioStream&&typeof audioTx.sender.setStreams==='function'){
          try{audioTx.sender.setStreams(localAudioStream);}catch{}
         }
        }
       }
      }
      const videoTx=rtc.getTransceivers().find(t=>t.mid!==null&&t.receiver?.track?.kind==='video')
       ||rtc.getTransceivers().find(t=>t.receiver?.track?.kind==='video');
      if(videoTx){
       const vTrack=voiceVideoStream?.getVideoTracks()?.[0]||null;
       if(vTrack&&!videoTx.sender.track){
        try{
         entry.videoSender=rtc.addTrack(vTrack,voiceVideoStream);
        }catch{
         try{videoTx.direction='sendrecv';}catch{}
         entry.videoSender=videoTx.sender;
         await videoTx.sender.replaceTrack(vTrack).catch(()=>{});
         if(voiceVideoStream&&typeof videoTx.sender.setStreams==='function'){
          try{videoTx.sender.setStreams(voiceVideoStream);}catch{}
         }
        }
       }else{
        try{videoTx.direction='sendrecv';}catch{}
        entry.videoSender=videoTx.sender;
        if(vTrack&&videoTx.sender.track!==vTrack){
         await videoTx.sender.replaceTrack(vTrack).catch(()=>{});
         if(voiceVideoStream&&typeof videoTx.sender.setStreams==='function'){
          try{videoTx.sender.setStreams(voiceVideoStream);}catch{}
         }
        }
       }
      }
      for(const cand of entry.iceQueue.splice(0)){
       await rtc.addIceCandidate(cand).catch(()=>{});
      }
      const ans=await rtc.createAnswer();
      if(!voiceJoined||voicePeers.get(from)!==entry||entry.closed)return;
      await setTunedLocalDescription(rtc,ans,'group');
      if(entry.audioSender)void tuneVoiceAudioSender(entry.audioSender,'group');
      const liveVTrack=voiceMediaMode!=='off'?(voiceVideoStream?.getVideoTracks()?.[0]||null):null;
      if(liveVTrack&&entry.videoSender)void tuneVoiceVideoSender(entry.videoSender,voiceMediaMode,liveVTrack,voicePeers.size);
      await sendVoiceSignal(
       room.id,
       from,
       'answer',
       {type:rtc.localDescription.type,sdp:rtc.localDescription.sdp},
       entry.peerSession,
       voiceConvId,
       entry.pcGen
      );
      if(entry.iceOutbox.length)flushPeerIce(from,entry,room.id,voiceConvId||boundConv);
      if(!isVoicePeerConnected(entry))schedulePeerRecovery(from,entry,room.id,8500);
     }else if(sig.kind==='answer'){
      if(Number.isInteger(sig.pcGen)&&entry.remotePcGen>0&&sig.pcGen<entry.remotePcGen)return;
      if(Number.isInteger(sig.pcGen))entry.remotePcGen=sig.pcGen;
      if(rtc.signalingState==='have-local-offer'){
       await rtc.setRemoteDescription(sig.value);
       entry.remoteSet=true;
       entry.ignoreOffer=false;
       for(const cand of entry.iceQueue.splice(0)){
        await rtc.addIceCandidate(cand).catch(()=>{});
       }
      }
     }else if(sig.kind==='ice'){
      if(entry.ignoreOffer)return;
      if(Number.isInteger(sig.pcGen)&&entry.remotePcGen>0&&sig.pcGen<entry.remotePcGen)return;
      if(entry.remoteSet&&rtc.remoteDescription){
       await rtc.addIceCandidate(sig.value).catch(()=>{});
      }else{
       if(entry.iceQueue.length<120)entry.iceQueue.push(sig.value);
      }
     }else if(sig.kind==='restart'){
      if(!entry.polite&&Date.now()-(entry.lastOfferAt||0)>=2500){
       setTimeout(()=>{
        if(voiceJoined&&voiceRoomId===room.id&&voicePeers.get(from)===entry&&!entry.closed){
         void sendVoiceOffer(from,entry,room.id,true);
        }
       },0);
      }
     }
    }catch{}
   }));
  }
  if(peerJobs.length)await Promise.allSettled(peerJobs);
 }
 async function joinVoiceRoom(){
  const targetConv=window.__haruConvId||boundConv;
  if(!targetConv||!account)return;
  if(voiceJoined&&voiceConvId===targetConv){expand();return;}
  if(voiceJoining||starting)return;
  if(active&&active.phase==='ringing'&&active.until<=Date.now())dismiss();
  if(active)return;
  if(voiceJoined&&voiceConvId!==targetConv){await leaveVoiceRoom();}
  if(shouldOpenFullChat()){
   try{await bridgeCall('chatCallFull',{convId:boundConv||window.__haruConvId||''});return;}catch(error){notify(error.message);return;}
  }
  voiceJoining=true;
  if(boundConv!==targetConv){const savedAcc=account;rebindPoll(targetConv);account=savedAcc;}
  voiceConvId=targetConv;
  voiceGroupName=latest?.convTitle||document.querySelector('#partner')?.textContent||'Group Voice';
  voiceSignalCursor=-1;
  voiceSelfSession='';
  const tempId=crypto.randomUUID().replaceAll('-','');
  let preparedAudio=false;
  try{
   if(recorder?.state==='recording')throw Error('Finish the voice message before joining voice.');
   if(window.__hjNativeCallAudio){
    await bridgeCall('prepareCallAudio',{callId:tempId});
    preparedAudio=true;
   }
   let stream=null,startMuted=false;
   try{
    stream=await navigator.mediaDevices.getUserMedia({audio:buildMicConstraints(micDeviceId,false),video:false});
   }catch(micErr){
    if(micErr?.name==='NotFoundError'||micErr?.name==='DevicesNotFoundError'){
     // Allow joining a group voice lounge in listen-only muted mode when no mic is attached.
     startMuted=true;
    }else throw micErr;
   }
   if(!voiceJoining){
    stream?.getTracks().forEach(t=>t.stop());
    if(preparedAudio)void bridgeCall('activeCallScreen',{enabled:false,callId:tempId}).catch(()=>{});
    return;
   }
   voiceMic=stream;
   if(stream){for(const t of stream.getAudioTracks())tagSpeechTrack(t);}
   if(stream&&inputMode==='ptt'){
    startMuted=true;
    for(const t of stream.getAudioTracks())t.enabled=false;
   }
   voiceMuted=startMuted;pttActive=false;voiceDeafened=false;voiceMinimized=false;
   voiceMediaMode='off';voiceFacing='user';voiceSpotlightUser='';voiceSpotlightDismissed=false;
   if(stream)attachVoiceMonitor(account,stream);
   pollController?.abort();
   const res=await callRequest('call/voice/join',{client,muted:startMuted},undefined,targetConv);
   if(res.epoch){epoch=res.epoch;}
   if(typeof res.version==='number'){cursor=res.version;}
   voiceRoomState=res.voiceRoom;
   voiceRoomId=res.voiceRoom?.id||tempId;
   voiceNativeCallId=voiceRoomId;
   voiceSelfSession=res.voiceRoom?.selfSession||'';
   voiceSignalCursor=-1;
   const initialSignals=extractFreshVoiceSignals(voiceRoomState);
   voiceStartedAt=Date.now();
   voiceJoined=true;
   voiceJoining=false;
   launch.hidden=true;launch.disabled=true;
   void bridgeCall('activeCallScreen',{enabled:true,callId:voiceNativeCallId,previousCallId:tempId,client,convId:targetConv,partner:'group',partnerName:voiceGroupName,group:true}).then(result=>{
    if(!voiceJoined)return;
    speakerAvailable=Boolean(result?.speakerAvailable);
    if(typeof result?.speakerEnabled==='boolean')voiceSpeaker=result.speakerEnabled;
    void bridgeCall('callSignaled',{callId:voiceNativeCallId}).catch(()=>{});
    void bridgeCall('callConnected',{callId:voiceNativeCallId,at:voiceStartedAt}).catch(()=>{});
    renderVoiceSheet();
   }).catch(()=>{});
   clearInterval(voiceHeartbeatTimer);
   voiceHeartbeatTimer=setInterval(()=>{
    if(!voiceJoined||!voiceConvId)return;
    void callRequest('call/voice/heartbeat',{client},undefined,voiceConvId).then(hb=>{
     if(voiceJoined&&hb&&hb.active===false)void rejoinVoiceRoom();
    }).catch(()=>{});
   },15000);
   renderVoiceLounge();
   renderVoiceSheet();
   syncLaunchAppearance();
   document.dispatchEvent(new Event('haru:voice-changed'));
   if(voiceSheet&&!voiceSheet.open){
    for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
    voiceSheet.showModal();
    voiceTitle?.focus({preventScroll:true});
   }
   await queueVoiceSync(async()=>{
    await syncVoicePeers(voiceRoomState);
    if(initialSignals.length)await applyVoiceSignals(voiceRoomState,initialSignals);
   });
   pollController?.abort();
  }catch(error){
   voiceJoining=false;voiceJoined=false;voiceConvId='';voiceRoomId='';
   voiceMic?.getTracks().forEach(t=>t.stop());voiceMic=null;
   if(preparedAudio)void bridgeCall('activeCallScreen',{enabled:false,callId:tempId}).catch(()=>{});
   const msg=error.name==='NotAllowedError'?'Microphone access is needed to join voice.':(error.message||'Could not join voice room.');
   feedback.textContent=msg;feedback.hidden=false;
   clearTimeout(feedbackTimer);feedbackTimer=setTimeout(()=>{feedback.hidden=true;feedback.textContent='';},3600);
  }
 }
 async function leaveVoiceRoom(){
  const targetConv=voiceConvId;
  const releasedId=voiceNativeCallId||voiceRoomId;
  const wasCamera=voiceMediaMode==='camera';
  voiceJoined=false;voiceJoining=false;voiceMinimized=false;voiceMediaBusy=false;
  clearInterval(voiceHeartbeatTimer);voiceHeartbeatTimer=undefined;
  stopAllVoiceMonitors();
  voiceAudioMixer?.detach?.(true);
  stopVoiceProjection(voiceProjection);
  voiceVideoStream?.getTracks().forEach(t=>t.stop());voiceVideoStream=null;
  voiceMediaMode='off';voiceFacing='user';voiceSpotlightUser='';voiceSpotlightDismissed=false;
  voiceSpotWasVisible=false;
  voicePlayer?.reset?.();
  if(vsSpotVideo)vsSpotVideo.srcObject=null;
  if(vsSpotlight){vsSpotlight.hidden=true;vsSpotlight.classList.remove('is-expanded');}
  setVoiceStatus('');
  closePeerMenu();
  vsShareQPop?.close?.();
  if(vsAudioBlockedBar)vsAudioBlockedBar.hidden=true;
  if(vsRoomHealth){vsRoomHealth.hidden=true;vsRoomHealth.textContent='';}
  for(const uname of [...voicePeers.keys()])closeVoicePeer(uname);
  voiceMic?.getTracks().forEach(t=>t.stop());voiceMic=null;
  voiceMuted=false;pttActive=false;voiceDeafened=false;voiceSpeaker=false;voiceStartedAt=0;voiceRoomId='';voiceNativeCallId='';voiceConvId='';voiceGroupName='';voiceSignalCursor=-1;voiceSelfSession='';
  closeVoiceInputPanel();
  if(vsPttWrap)vsPttWrap.hidden=true;
  if(vsMicMeterFill)vsMicMeterFill.style.width='0%';
  if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
  if(voiceSheet?.open)voiceSheet.close();
  syncNativeScreenRotate(false);
  if(releasedId&&wasCamera&&window.__hjNativeScreenShare)void bridgeCall('callCameraActive',{callId:releasedId,enabled:false}).catch(()=>{});
  if(releasedId)void bridgeCall('activeCallScreen',{enabled:false,callId:releasedId,force:true}).catch(()=>{});
  syncLaunchAppearance();
  syncStrip();
  if(targetConv)try{await callRequest('call/voice/leave',{client},undefined,targetConv);}catch{}
  document.dispatchEvent(new Event('haru:voice-changed'));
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
 function closeVoiceInputPanel(){
  if(vsInputPanel)vsInputPanel.hidden=true;
  if(vsInputBtn)vsInputBtn.setAttribute('aria-expanded','false');
  if(vsMicStatus)vsMicStatus.textContent='';
 }
 function setInputMode(nextMode){
  const clean=nextMode==='ptt'?'ptt':'vad';
  if(inputMode===clean){syncAudioPrefControls();return;}
  inputMode=clean;
  pttActive=false;
  try{localStorage.setItem('haru-voice-input-mode',inputMode);}catch{}
  if(voiceJoined&&voiceMic){
   voiceMuted=inputMode==='ptt';
   if(voiceAudioMixer?.isActive?.()){
    voiceAudioMixer.setMicMuted(voiceMuted);
   }else{
    for(const t of voiceMic.getAudioTracks())t.enabled=!voiceMuted;
   }
   renderVoiceSheet();
   postVoiceState();
  }else if(microphone&&connection){
   micMuted=inputMode==='ptt';
   if(dmAudioMixer?.isActive?.()){
    dmAudioMixer.setMicMuted(micMuted);
   }else{
    for(const t of microphone.getAudioTracks())t.enabled=!micMuted;
   }
   syncMute();
  }
  syncAudioPrefControls();
  if(vsMicStatus&&vsInputPanel&&!vsInputPanel.hidden){
   vsMicStatus.textContent=inputMode==='ptt'?'Push to Talk enabled. Hold button or Space to speak.':'Voice Activity enabled.';
  }
 }
 function setPttTransmitting(activeNow){
  if(inputMode!=='ptt')return;
  if(voiceJoined){
   const tracks=voiceMic?.getAudioTracks();
   if(!tracks?.length)return;
   if(pttActive===activeNow)return;
   pttActive=activeNow;
   voiceMuted=!activeNow;
   if(voiceAudioMixer?.isActive?.()){
    voiceAudioMixer.setMicMuted(voiceMuted);
   }else{
    for(const t of tracks)t.enabled=activeNow;
   }
   syncMute();renderVoiceSheet();postVoiceState();
   return;
  }
  if(microphone&&connection){
   const tracks=microphone.getAudioTracks();
   if(!tracks?.length)return;
   if(pttActive===activeNow)return;
   pttActive=activeNow;
   micMuted=!activeNow;
   if(dmAudioMixer?.isActive?.()){
    dmAudioMixer.setMicMuted(micMuted);
   }else{
    for(const t of tracks)t.enabled=activeNow;
   }
   syncMute();
  }
 }
 async function listAudioInputs(){
  if(!navigator.mediaDevices?.enumerateDevices)return [];
  const all=await navigator.mediaDevices.enumerateDevices();
  return all.filter(d=>d.kind==='audioinput');
 }
 async function populateVoiceMicList(){
  if(!vsMicList)return;
  vsMicList.replaceChildren();
  const activeTrack=voiceMic?.getAudioTracks()?.[0];
  const currentId=activeTrack?.getSettings?.()?.deviceId||'';
  let devices=[];
  try{devices=await listAudioInputs();}catch{}
  const items=[{deviceId:'',label:'System default'}];
  const seen=new Set(['','default']);
  devices.forEach((d,idx)=>{
   if(!d.deviceId||seen.has(d.deviceId))return;
   seen.add(d.deviceId);
   items.push({deviceId:d.deviceId,label:d.label||('Microphone '+(idx+1))});
  });
  const selectedId=items.some(i=>i.deviceId===micDeviceId)?micDeviceId:(items.some(i=>i.deviceId===currentId)?currentId:'');
  for(const item of items){
   const btn=document.createElement('button');
   btn.type='button';
   btn.className='vs-mic-item';
   btn.setAttribute('role','radio');
   const isSel=item.deviceId===selectedId;
   btn.setAttribute('aria-checked',String(isSel));
   btn.disabled=voiceMicSwitching;
   const ico=document.createElement('span');
   ico.className='vs-mic-ico';
   ico.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-3 0h6"/></svg>';
   const copy=document.createElement('span');
   copy.className='vs-mic-copy';
   const st=document.createElement('strong');
   st.textContent=item.label;
   copy.append(st);
   if(isSel){
    const sm=document.createElement('small');
    sm.textContent=item.deviceId?'Active microphone':'Using system default';
    copy.append(sm);
   }
   const chk=document.createElement('span');
   chk.className='vs-mic-chk';
   chk.innerHTML=isSel?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 9.5 17 19 7.5"/></svg>':'';
   btn.append(ico,copy,chk);
   btn.onclick=()=>void switchVoiceMicrophone(item.deviceId);
   vsMicList.append(btn);
  }
 }
 async function listAudioOutputs(){
  if(!canSelectOutput||!navigator.mediaDevices?.enumerateDevices)return [];
  const all=await navigator.mediaDevices.enumerateDevices();
  return all.filter(d=>d.kind==='audiooutput');
 }
 async function switchAudioOutput(deviceId){
  outputDeviceId=deviceId||'';
  try{localStorage.setItem('haru-speaker-device-id',outputDeviceId);}catch{}
  if(audio)await applySinkId(audio);
  for(const entry of voicePeers.values()){
   if(!entry.closed&&entry.audio)await applySinkId(entry.audio);
  }
  if(voiceJoined&&vsInputPanel&&!vsInputPanel.hidden){
   await populateVoiceOutputList();
   if(vsMicStatus)vsMicStatus.textContent='Output speaker updated.';
  }
  if(!micPanel.hidden&&micStatus)micStatus.textContent='Output speaker updated.';
 }
 async function populateVoiceOutputList(){
  if(!vsOutWrap||!vsOutList)return;
  if(!canSelectOutput){vsOutWrap.hidden=true;return;}
  let devices=[];
  try{devices=await listAudioOutputs();}catch{}
  const items=[{deviceId:'',label:'System default speaker'}];
  const seen=new Set(['','default']);
  devices.forEach((d,idx)=>{
   if(!d.deviceId||seen.has(d.deviceId))return;
   seen.add(d.deviceId);
   items.push({deviceId:d.deviceId,label:d.label||('Speaker '+(idx+1))});
  });
  if(items.length<=1){vsOutWrap.hidden=true;return;}
  vsOutWrap.hidden=false;
  vsOutList.replaceChildren();
  const selectedId=items.some(i=>i.deviceId===outputDeviceId)?outputDeviceId:'';
  for(const item of items){
   const btn=document.createElement('button');
   btn.type='button';
   btn.className='vs-mic-item';
   btn.setAttribute('role','radio');
   const isSel=item.deviceId===selectedId;
   btn.setAttribute('aria-checked',String(isSel));
   const ico=document.createElement('span');
   ico.className='vs-mic-ico';
   ico.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3zM16 9a5 5 0 0 1 0 6"/></svg>';
   const copy=document.createElement('span');
   copy.className='vs-mic-copy';
   const st=document.createElement('strong');
   st.textContent=item.label;
   copy.append(st);
   if(isSel){
    const sm=document.createElement('small');
    sm.textContent=item.deviceId?'Active output':'Using system default';
    copy.append(sm);
   }
   const chk=document.createElement('span');
   chk.className='vs-mic-chk';
   chk.innerHTML=isSel?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 9.5 17 19 7.5"/></svg>':'';
   btn.append(ico,copy,chk);
   btn.onclick=()=>void switchAudioOutput(item.deviceId);
   vsOutList.append(btn);
  }
 }
 async function switchVoiceMicrophone(deviceId){
  if(!voiceJoined||voiceMicSwitching)return;
  voiceMicSwitching=true;
  if(vsMicStatus)vsMicStatus.textContent='Switching microphone…';
  for(const b of vsMicList?.querySelectorAll('button')||[])b.disabled=true;
  let nextStream=null;
  const previous=voiceMic;
  try{
   nextStream=await navigator.mediaDevices.getUserMedia({audio:buildMicConstraints(deviceId,Boolean(deviceId)),video:false});
   if(!voiceJoined){nextStream.getTracks().forEach(t=>t.stop());return;}
   const track=nextStream.getAudioTracks()[0];
   if(!track||track.readyState!=='live')throw Error('No active microphone found.');
   tagSpeechTrack(track);
   const shouldMute=inputMode==='ptt'?!pttActive:voiceMuted;
   if(voiceAudioMixer?.isActive?.()){
    track.enabled=true;
    const mixed=voiceAudioMixer.replaceMic(track,shouldMute);
    if(mixed)await syncVoiceAudioSendersToTrack(mixed,new MediaStream([mixed]));
   }else{
    track.enabled=!shouldMute;
    for(const entry of voicePeers.values()){
     if(entry.closed)continue;
     if(entry.audioSender){
      await entry.audioSender.replaceTrack(track).catch(()=>{});
      if(typeof entry.audioSender.setStreams==='function'){
       try{entry.audioSender.setStreams(nextStream);}catch{}
      }
      void tuneVoiceAudioSender(entry.audioSender,'group');
     }else if(entry.rtc&&!entry.polite){
      entry.audioSender=entry.rtc.addTrack(track,nextStream);
     }
    }
   }
   voiceMic=nextStream;
   micDeviceId=deviceId;
   try{localStorage.setItem('haru-mic-device-id',micDeviceId);}catch{}
   attachVoiceMonitor(account,nextStream);
   previous?.getTracks().forEach(t=>t.stop());
   if(vsMicStatus)vsMicStatus.textContent='Microphone updated.';
  }catch(err){
   nextStream?.getTracks().forEach(t=>t.stop());
   if(vsMicStatus)vsMicStatus.textContent=err?.message||'Could not switch microphone.';
  }finally{
   voiceMicSwitching=false;
   if(voiceJoined){
    await populateVoiceMicList();
    await populateVoiceOutputList();
    syncMute();
    renderVoiceSheet();
   }
  }
 }
 async function toggleAudioOption(kind){
  if(kind==='ns'){
   micNoiseSupp=!micNoiseSupp;
   try{localStorage.setItem('haru-mic-ns',micNoiseSupp?'1':'0');}catch{}
  }else if(kind==='agc'){
   micAutoGain=!micAutoGain;
   try{localStorage.setItem('haru-mic-agc',micAutoGain?'1':'0');}catch{}
  }else{
   micEchoCancel=!micEchoCancel;
   try{localStorage.setItem('haru-mic-ec',micEchoCancel?'1':'0');}catch{}
  }
  syncAudioPrefControls();
  const track=(voiceJoined?voiceMic:microphone)?.getAudioTracks()?.[0];
  if(track&&typeof track.applyConstraints==='function'){
   try{
    await track.applyConstraints({echoCancellation:micEchoCancel,noiseSuppression:micNoiseSupp,autoGainControl:micAutoGain});
    if(vsMicStatus&&vsInputPanel&&!vsInputPanel.hidden)vsMicStatus.textContent='Audio processing updated.';
    return;
   }catch{}
  }
  if(voiceJoined)void switchVoiceMicrophone(micDeviceId);
  else if(connection&&microphone)void replaceMicrophone(micDeviceId);
 }
 function toggleVoiceMute(){
  if(!voiceJoined)return;
  if(inputMode==='ptt'){
   if(vsInputPanel&&vsInputPanel.hidden){
    vsInputPanel.hidden=false;
    if(vsInputBtn)vsInputBtn.setAttribute('aria-expanded','true');
    void populateVoiceMicList();
   }
   if(vsMicStatus)vsMicStatus.textContent='Push to Talk is active. Hold Talk or switch to Voice Activity.';
   return;
  }
  const tracks=voiceMic?.getAudioTracks();if(!tracks?.length)return;
  voiceMuted=!voiceMuted;
  if(voiceAudioMixer?.isActive?.()){
   voiceAudioMixer.setMicMuted(voiceMuted);
  }else{
   for(const t of tracks)t.enabled=!voiceMuted;
  }
  syncMute();renderVoiceSheet();
  postVoiceState();
 }
 function toggleVoiceDeafen(){
  if(!voiceJoined)return;
  voiceDeafened=!voiceDeafened;
  for(const [uname,entry] of voicePeers.entries()){
   applyPeerAudioSettings(uname,entry);
  }
  if(!voiceDeafened)resumeAllVoicePeerAudio(false);
  renderVoiceSheet();
 }
 if(vsInputBtn){
  vsInputBtn.onclick=()=>{
   if(!vsInputPanel)return;
   const opening=vsInputPanel.hidden;
   if(opening)closePeerMenu();
   vsInputPanel.hidden=!opening;
   vsInputBtn.setAttribute('aria-expanded',String(opening));
   if(opening){syncAudioPrefControls();void populateVoiceMicList();void populateVoiceOutputList();}
   else if(vsMicStatus)vsMicStatus.textContent='';
  };
 }
 if(vsInputClose)vsInputClose.onclick=closeVoiceInputPanel;
 if(vsMicRefresh)vsMicRefresh.onclick=()=>{void populateVoiceMicList();void populateVoiceOutputList();};
 if(vsPmClose)vsPmClose.onclick=closePeerMenu;
 if(vsPmVolRange){
  vsPmVolRange.addEventListener('input',()=>{
   if(!voicePeerMenuUser)return;
   const val=Math.max(0,Math.min(100,Number(vsPmVolRange.value)||0));
   peerVolumes[voicePeerMenuUser]=val;
   const entry=voicePeers.get(voicePeerMenuUser);
   if(entry){
    if(val>0&&entry.localMuted)entry.localMuted=false;
    applyPeerAudioSettings(voicePeerMenuUser,entry);
    if(!voiceDeafened&&!entry.localMuted&&entry.audio?.paused)playPeerAudio(entry,false);
   }
   if(vsPmVolVal)vsPmVolVal.textContent=val+'%';
   renderVoiceSheet();
  });
  vsPmVolRange.addEventListener('change',savePeerVolumes);
 }
 if(vsPmMuteBtn){
  vsPmMuteBtn.onclick=()=>{
   if(!voicePeerMenuUser)return;
   const entry=voicePeers.get(voicePeerMenuUser);
   if(!entry)return;
   entry.localMuted=!entry.localMuted;
   applyPeerAudioSettings(voicePeerMenuUser,entry);
   if(!entry.localMuted&&!voiceDeafened&&entry.audio?.paused)playPeerAudio(entry,false);
   updatePeerMenu();
   renderVoiceSheet();
  };
 }
 if(vsPmRetryBtn){
  vsPmRetryBtn.onclick=()=>{
   const target=voicePeerMenuUser;
   closePeerMenu();
   if(target)void retryVoicePeerManual(target);
  };
 }
 if(vsPmSpotBtn){
  vsPmSpotBtn.onclick=()=>{
   const target=voicePeerMenuUser;
   closePeerMenu();
   if(target){voiceSpotlightUser=target;voiceSpotlightDismissed=false;renderVoiceSheet();}
  };
 }
 if(vsAudioUnlockBtn){
  vsAudioUnlockBtn.onclick=()=>{
   ensureVoiceAudioCtx();
   resumeAllVoicePeerAudio(false);
  };
 }
 function applyGroupVoiceBoostChange(enabled,announce=true){
  if(!voiceJoined)return;
  for(const entry of voicePeers.values()){
   if(!entry.closed&&entry.audioSender)void tuneVoiceAudioSender(entry.audioSender,'group');
  }
  renegotiateVoicePeers();
  syncAudioPrefControls();
  renderVoiceSheet();
  if(announce){
   setVoiceStatus(enabled?'Session temporarily boosted to 256 kbps.':'Session audio returned to 128 kbps.');
  }
 }
 if(vsBoostBtn){
  vsBoostBtn.onclick=async()=>{
   if(!voiceJoined||!voiceConvId||window.__haruMe?.role!=='admin'||vsBoostBtn.disabled)return;
   const next=!isGroupVoiceBoosted();
   vsBoostBtn.disabled=true;
   try{
    const res=await callRequest('call/voice/boost',{client,enabled:next},undefined,voiceConvId);
    if(!voiceJoined)return;
    if(res?.voiceRoom)voiceRoomState={...(voiceRoomState||{}),...res.voiceRoom,boost256:Boolean(res.boost256)};
    else if(voiceRoomState)voiceRoomState={...voiceRoomState,boost256:Boolean(res?.boost256)};
    applyGroupVoiceBoostChange(Boolean(res?.boost256),true);
   }catch(err){
    setVoiceStatus(err?.message||'Could not update session boost.');
   }finally{
    vsBoostBtn.disabled=false;
   }
  };
 }
 if(vsLayoutBtn){
  vsLayoutBtn.onclick=()=>{
   voiceSpotlightDismissed=!voiceSpotlightDismissed;
   renderVoiceSheet();
  };
 }
 if(vsSpotFull&&!voicePlayer){
  vsSpotFull.onclick=()=>{
   if(!vsSpotlight||vsSpotlight.hidden)return;
   if(document.fullscreenElement===vsSpotlight){
    void document.exitFullscreen().catch(()=>{});
    return;
   }
   if(typeof vsSpotlight.requestFullscreen==='function'){
    void vsSpotlight.requestFullscreen().catch(()=>{
     vsSpotlight.classList.toggle('is-expanded');
    });
   }else{
    vsSpotlight.classList.toggle('is-expanded');
   }
  };
 }
 const vsShareQPop=(voiceSheet&&window.__haruScreenQuality?.createPopover)?window.__haruScreenQuality.createPopover({
  host:voiceSheet.querySelector('.vs-dock-wrap')||voiceSheet,
  isSharing:()=>voiceJoined&&voiceMediaMode==='screen',
  hasLiveAudio:()=>Boolean(voiceAudioMixer?.isActive?.()),
  isLiveAudioMuted:()=>Boolean(voiceAudioMixer?.isScreenMuted?.()),
  onStart:()=>void toggleVoiceMedia('screen'),
  onChangeLive:h=>void applyVoiceScreenQuality(h),
  onToggleAudio:enabled=>{
   voiceAudioMixer?.setScreenMuted?.(!enabled);
   if(voiceProjection&&window.__hjNativeScreenShare){
    void bridgeCall('callShareAudio',{callId:voiceProjection.callId,enabled:Boolean(enabled)}).catch(()=>{});
   }
   renderVoiceSheet();
  },
  onStop:()=>void toggleVoiceMedia('screen')
 }):null;
 voiceSheet?.addEventListener('pointerdown',ev=>{
  if(vsInputPanel&&!vsInputPanel.hidden&&!vsInputPanel.contains(ev.target)&&!vsInputBtn?.contains(ev.target)){
   closeVoiceInputPanel();
  }
  if(vsPeerMenu&&!vsPeerMenu.hidden&&!vsPeerMenu.contains(ev.target)&&!ev.target.closest?.('.vs-tile-mixer-btn')){
   closePeerMenu();
  }
  if(vsShareQPop&&!vsShareQPop.el.hidden&&!vsShareQPop.el.contains(ev.target)&&!vsShare?.contains(ev.target)&&!vsSpotQuality?.contains(ev.target)){
   vsShareQPop.close();
  }
 });
 for(const b of document.querySelectorAll('[data-vs-input-mode]')){
  b.onclick=()=>setInputMode(b.dataset.vsInputMode);
 }
 for(const b of sheet.querySelectorAll('[data-call-input-mode]')){
  b.onclick=()=>setInputMode(b.dataset.callInputMode);
 }
 if(vsOptNs)vsOptNs.onclick=()=>void toggleAudioOption('ns');
 if(vsOptEc)vsOptEc.onclick=()=>void toggleAudioOption('ec');
 if(vsOptAgc)vsOptAgc.onclick=()=>void toggleAudioOption('agc');
 if(callOptNs)callOptNs.onclick=()=>void toggleAudioOption('ns');
 if(callOptEc)callOptEc.onclick=()=>void toggleAudioOption('ec');
 if(callOptAgc)callOptAgc.onclick=()=>void toggleAudioOption('agc');
 function bindPttButton(btn){
  if(!btn)return;
  btn.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||e.button!==0)return;
   e.preventDefault();
   try{btn.setPointerCapture(e.pointerId);}catch{}
   setPttTransmitting(true);
  });
  const releasePtt=()=>setPttTransmitting(false);
  btn.addEventListener('pointerup',releasePtt);
  btn.addEventListener('pointercancel',releasePtt);
  btn.addEventListener('lostpointercapture',releasePtt);
 }
 bindPttButton(vsPttBtn);
 bindPttButton(callPttBtn);
 window.addEventListener('keydown',e=>{
  if(e.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
  if((e.key==='f'||e.key==='F')&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
   if(voiceJoined&&voiceSheet?.open&&vsSpotlight&&!vsSpotlight.hidden){
    e.preventDefault();
    voicePlayer?.toggle?.();
    return;
   }
   if(!voiceJoined&&sheet.open&&visuals?.canFullscreen?.()){
    e.preventDefault();
    visuals.toggleFullscreen();
    return;
   }
  }
  if(e.code!=='Space'||e.repeat||inputMode!=='ptt')return;
  const inModal=(voiceJoined&&voiceSheet?.open)||(!voiceJoined&&sheet.open&&Boolean(connection));
  if(!inModal)return;
  e.preventDefault();
  setPttTransmitting(true);
 });
 window.addEventListener('keyup',e=>{
  if(e.code!=='Space'||!pttActive)return;
  setPttTransmitting(false);
 });
 window.addEventListener('blur',()=>{if(pttActive)setPttTransmitting(false);});
 navigator.mediaDevices?.addEventListener?.('devicechange',()=>{
  if(voiceJoined&&vsInputPanel&&!vsInputPanel.hidden){void populateVoiceMicList();void populateVoiceOutputList();}
  if(!micPanel.hidden)void micToggle.onclick?.();
 });
 syncAudioPrefControls();
 if(vlJoinBtn)vlJoinBtn.onclick=()=>void joinVoiceRoom();
 if(vlOpenBtn)vlOpenBtn.onclick=()=>expand();
 if(vlLeaveBtn)vlLeaveBtn.onclick=()=>void leaveVoiceRoom();
 if(vsMinimize)vsMinimize.onclick=()=>minimize();
 if(vsMute)vsMute.onclick=toggleVoiceMute;
 if(vsCamera)vsCamera.onclick=()=>void toggleVoiceMedia('camera');
 if(vsShare)vsShare.onclick=()=>{
  if(vsShareQPop){
   closeVoiceInputPanel();closePeerMenu();
   vsShareQPop.toggle();
  }else void toggleVoiceMedia('screen');
 };
 if(vsSpotAudio)vsSpotAudio.onclick=()=>{
  if(!voiceAudioMixer?.isActive?.())return;
  const nextMuted=!voiceAudioMixer.isScreenMuted();
  voiceAudioMixer.setScreenMuted(nextMuted);
  if(voiceProjection&&window.__hjNativeScreenShare){
   void bridgeCall('callShareAudio',{callId:voiceProjection.callId,enabled:!nextMuted}).catch(()=>{});
  }
  renderVoiceSheet();
  vsShareQPop?.render?.();
 };
 if(vsSpotQuality)vsSpotQuality.onclick=()=>{
  if(voicePlayer?.isFullscreen?.())void voicePlayer.exit();
  if(vsShareQPop){closeVoiceInputPanel();closePeerMenu();vsShareQPop.toggle();}
 };
 if(vsFlipCam)vsFlipCam.onclick=()=>void toggleVoiceMedia('camera',true);
 if(vsSpotClose)vsSpotClose.onclick=()=>{voiceSpotlightDismissed=true;renderVoiceSheet();};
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
 voiceSheet?.addEventListener('cancel',ev=>{
  ev.preventDefault();
  if(voicePlayer?.isFullscreen?.()){voicePlayer.exit();return;}
  if(Date.now()-(voicePlayer?.lastExitAt?.()||0)<350)return;
  minimize();
 });
 voiceSheet?.addEventListener('close',()=>{if(voiceJoined&&!voiceMinimized)minimize(false);});
 document.addEventListener('haru:room-details',()=>{syncLaunchAppearance();renderVoiceLounge();});
 async function answer(){
  if(answering||active?.to!==account||active.phase!=='ringing')return;
  const callId=active.id;
  if(shouldOpenFullChat()){
   try{await bridgeCall('chatCallFull',{callId,convId:boundConv||window.__haruConvId||''});return;}catch(error){status(error.message);return;}
  }
  stopBrowserRing();
  if(hasNative())void bridgeCall('dismissCall',{id:callId}).catch(()=>{});
  dmCallFrom=active?.from||'';
  dmCallTo=active?.to||account||'';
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
  applyDmPartnerAudio();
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
  if(inputMode==='ptt'){
   if(micPanel.hidden)void micToggle.onclick?.();
   micStatus.textContent='Push to Talk is active. Hold Talk or switch to Voice Activity.';
   return;
  }
  const tracks=microphone?.getAudioTracks();if(!tracks?.length)return;
  micMuted=!micMuted;
  if(dmAudioMixer?.isActive?.()){
   dmAudioMixer.setMicMuted(micMuted);
  }else{
   for(const track of tracks)track.enabled=!micMuted;
  }
  syncMute();
 }
 control('mute').onclick=stripControl('mute').onclick=toggleMute;
 stripControl('expand').onclick=expand;
 stripControl('hangup').onclick=()=>{if(voiceJoined)void leaveVoiceRoom();else void end();};
 control('minimize').onclick=()=>minimize();
 function syncSpeakerRoute(route,speakerOn){
  callAudioRoute=route||(speakerOn?'speaker':'earpiece');
  const btn=control('speaker');
  if(!btn)return;
  const pressed=callAudioRoute==='speaker'||Boolean(speakerOn);
  btn.setAttribute('aria-pressed',String(pressed));
  const lbl=callAudioRoute==='bluetooth'?'Bluetooth':callAudioRoute==='headset'?'Headset':'Speaker';
  labelControl('speaker',lbl);
 }
 window.__hjCallAudioRoute=(route,speakerOn)=>{
  syncSpeakerRoute(route,speakerOn);
 };
 control('speaker').onclick=async()=>{
  if(!speakerAvailable||!callAudioReady)return;
  const button=control('speaker'),rtc=connection;
  button.disabled=true;
  try{
   const result=await bridgeCall('callSpeaker',{enabled:button.getAttribute('aria-pressed')!=='true'});
   if(connection===rtc){
    syncSpeakerRoute(result?.audioRoute,Boolean(result?.speakerEnabled));
    status('Connected');
    if(audio.paused)void playCallAudio();
   }
  }catch(error){if(connection===rtc)status(error.message);}
  finally{button.disabled=false;}
 };
 control('listen').onclick=()=>playCallAudio(true);
 audio.addEventListener('playing',()=>{
  if(canPlayCall()){needsPlayback=false;updateAudioNotice();}
 });
 sheet.addEventListener('cancel',event=>{
  event.preventDefault();
  if(visuals?.isFullscreen?.()){visuals.exitFullscreen();return;}
  if(Date.now()-(visuals?.lastFullscreenExitAt?.()||0)<350)return;
  minimize();
 });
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
   const pollTimeout=setTimeout(()=>{try{controller.abort();}catch{}},18000);
   const reqStartedAt=Date.now();
   try{
    const signal=controller.signal;
    const feedParams={client,after:cursor,epoch:epoch||'',wait:'1'};
    if(voiceJoined&&convId===voiceConvId)feedParams.voiceAfter=String(voiceSignalCursor);
    const feed=await callRequest('call/feed?'+new URLSearchParams(feedParams),null,signal,convId);
    if(token!==callPollToken||convId!==boundConv)return;
    const previousEpoch=epoch;
    if(previousEpoch&&previousEpoch!==feed.epoch){
     voiceSignalCursor=-1;
     processed=0;
     recentSignals=[];
     handledRestartAt=0;
     restartAnswer=undefined;
    }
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
      const prevBoost=Boolean(voiceRoomState?.boost256);
      voiceRoomState=nextVoiceRoom;
      voiceSelfSession=nextVoiceRoom.selfSession||voiceSelfSession;
      const nextBoost=Boolean(nextVoiceRoom.boost256);
      if(nextBoost!==prevBoost){
       applyGroupVoiceBoostChange(nextBoost,true);
      }
      // Advance voiceSignalCursor synchronously BEFORE the next poll iteration to eliminate any busy-spin loop!
      const freshSignals=extractFreshVoiceSignals(nextVoiceRoom);
      void queueVoiceSync(async()=>{
       await syncVoicePeers(nextVoiceRoom);
       if(freshSignals.length)await applyVoiceSignals(nextVoiceRoom,freshSignals);
       renderVoiceSheet();
       syncStrip();
      });
      renderVoiceSheet();
      syncStrip();
     }else if(reqStartedAt>voiceStartedAt+2500){
      // Auto-rejoin seamlessly if server restarted or our heartbeat lapsed (never freeze as zombie or kill active voice!).
      void rejoinVoiceRoom();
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
    const rtcConnected=isDmRtcConnected(connection);
    if(observedId&&feed.ended?.id===observedId&&call?.id!==observedId){
     const reason=feed.ended.reason;
     // Never tear down a connected DM call due to a server HTTP heartbeat timeout alone; rehydrate server signaling instead.
     if(reason==='disconnected'&&startedAt){
      void resumeDmCallOnServer();
      continue;
     }
     const message=reason==='declined'?'Call declined.':
      reason==='missed'?(active?.to===account?'Missed voice call.':'No answer.'):
      reason==='disconnected'?'Call disconnected.':'Call ended.';
     dismiss(message);
    }
    if(!call){
     setRinging(null);
     // Keep an active connected DM call alive across Render restarts / server resets and rehydrate server signaling.
     if(startedAt&&sessionId){
      void resumeDmCallOnServer();
     }else if(active&&!rtcConnected){
      dismiss();
     }
     if(startFromBubble){startFromBubble=false;void startCall();}
     continue;
    }
    startFromBubble=false;
    if(call.id!==active?.id)recentSignals=[];
    recentSignals.push(...feed.signals.filter(event=>!recentSignals.some(saved=>saved.v===event.v)));
    recentSignals.sort((a,b)=>a.v-b.v);
    if(call.owned||call.to===account&&call.phase==='ringing'){
     active=call;
     if(call.from)dmCallFrom=call.from;
     if(call.to)dmCallTo=call.to;
     setRinging(call);render();
     if(answerFromNotice===call.id&&call.phase==='ringing'){
      answerFromNotice=null;void answer();
     }
     if(!answering){
      try{await applySignals(call,recentSignals);}
      catch(signalError){if(signalError instanceof DOMException&&active&&!startedAt)end('Could not connect the call.');}
     }
     if(call.restartAt&&call.restartAt>handledRestartAt&&call.from===account&&connection&&startedAt){
      handledRestartAt=call.restartAt;
      void connection.__hjRestartIce?.(false);
     }
    }else if(active&&!starting&&!rtcConnected){
     if(startedAt&&call.id===sessionId)void resumeDmCallOnServer();
     else dismiss('Call opened on another device.');
    }
    else setRinging(null);
   }catch(error){
    if(token!==callPollToken||convId!==boundConv)return;
    const woke=controller.signal.aborted;
    await new Promise(resolve=>setTimeout(resolve,woke?150:1200));
   }finally{
    clearTimeout(pollTimeout);
    if(pollController===controller)pollController=undefined;
   }
  }
 }
 function showToneSelection(result){
  if(!result?.tone)return;
  for(const button of toneButtons)button.setAttribute('aria-pressed',String(button.dataset.tone===result.tone));
  const custom=toneButtons.find(button=>button.dataset.tone==='custom');
  if(custom){
   custom.parentElement.hidden=!result.customName;
   const titleEl=custom.querySelector('strong');
   if(titleEl)titleEl.textContent=result.customName||'Personal sound';
   else custom.textContent=result.customName||'Personal sound';
  }
  if(hasNative()){
   pickTone.querySelector('span').textContent=result.customName?'Choose another audio file':'Choose audio file';
   pickTone.hidden=false;
   androidSettings.hidden=Boolean(result.notifications&&result.managedSound);
   settingsStatus.textContent=!result.notifications?'Turn on call sounds in Android to hear this ringtone.':
    result.silentChannel?'Call ringtone alerts are muted. Select a sound in Android settings.':
    result.ringerMuted?'This phone is on silent, vibrate, or zero ring volume.':
    !result.managedSound?'Android is using its own ringtone for calls.':'';
  }else{
   pickTone.hidden=true;
   androidSettings.hidden=true;
   settingsStatus.textContent='Applies to incoming Haru calls in this browser.';
  }
  if(toneFiles[result.tone])setSavedTone(result.tone);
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
    toneAudio.src='/media/calls/'+toneFiles[tone];toneAudio.loop=false;toneAudio.volume=.78;
    await toneAudio.play();
   }catch(error){if(requestNumber===toneRequest){stopPreview();settingsStatus.textContent=error.message;}}
  };
 }
 toneAudio.onended=stopPreview;
 async function changeTone(action,data){
  stopPreview();
  if(!hasNative()){
   if(action==='selectCallTone'&&data?.tone)setSavedTone(data.tone);
   showToneSelection({tone:getSavedTone(),defaultTone:'haru',customName:'',notifications:true,managedSound:true});
   return;
  }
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
  if(!prefs.open)prefs.showModal();
  await changeTone('callToneStatus');
  return true;
 };
 window.__hjRefreshCallAudio=()=>{
  if(active?.phase==='ringing'&&active.to===account)setRinging(active,true);
  if(prefs.open&&!pickTone.disabled)void changeTone('callToneStatus');
  if(ringback){ringback=null;syncRingback();}
  if(audio.paused)void playCallAudio();
  if(voiceJoined)resumeAllVoicePeerAudio(false);
 };
 function closeInput(){
  micPanel.hidden=true;micToggle.setAttribute('aria-expanded','false');micStatus.textContent='';
 }
 if(micClose)micClose.onclick=closeInput;
 micToggle.onclick=async()=>{
  if(!micPanel.hidden){closeInput();return;}
  closeDmPeerMenu();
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
   if(callOutputWrap&&callOutputSelect){
    if(canSelectOutput){
     const outs=await listAudioOutputs();
     callOutputSelect.replaceChildren(new Option('System default speaker',''));
     const seenOut=new Set(['','default']);
     outs.forEach((d,idx)=>{
      if(!d.deviceId||seenOut.has(d.deviceId))return;
      seenOut.add(d.deviceId);
      callOutputSelect.add(new Option(d.label||('Speaker '+(idx+1)),d.deviceId));
     });
     callOutputSelect.value=[...callOutputSelect.options].some(o=>o.value===outputDeviceId)?outputDeviceId:'';
     callOutputWrap.hidden=callOutputSelect.options.length<=1;
    }else{
     callOutputWrap.hidden=true;
    }
   }
  }catch{micStatus.textContent='Microphones unavailable.';}
 };
 if(callOutputSelect)callOutputSelect.onchange=()=>void switchAudioOutput(callOutputSelect.value);
 async function replaceMicrophone(deviceId){
  const rtc=connection,previous=microphone,sender=outgoingAudio;
  if(!rtc||!sender||!previous||micSwitching)return;
  micSwitching=true;micSelect.disabled=micRetry.disabled=control('retry-mic').disabled=true;
  micStatus.textContent='Connecting microphone…';
  let replacement;
  try{
   const wantHdStereo=Boolean(window.__haruMe?.hdVoice256||(activeAudioPolicy?.scope==='dm'&&Number(activeAudioPolicy.sendMaxKbps)>=256));
   const input=buildMicConstraints(deviceId,Boolean(deviceId),wantHdStereo);
   replacement=await navigator.mediaDevices.getUserMedia({audio:input,video:false});
   if(connection!==rtc)return;
   const track=replacement.getAudioTracks()[0];
   if(!track||track.readyState!=='live')throw Error('No active microphone was found.');
   tagSpeechTrack(track);
   const shouldMute=inputMode==='ptt'?!pttActive:micMuted;
   if(dmAudioMixer?.isActive?.()){
    track.enabled=true;
    const mixed=dmAudioMixer.replaceMic(track,shouldMute);
    if(mixed)await sender.replaceTrack(mixed);
   }else{
    track.enabled=!shouldMute;
    await sender.replaceTrack(track);
   }
   void tuneVoiceAudioSender(sender,'dm');
   if(connection!==rtc)return;
   if(!dmAudioMixer?.isActive?.())track.enabled=!shouldMute;
   microphone=replacement;
   micDeviceId=deviceId;
   try{localStorage.setItem('haru-mic-device-id',micDeviceId);}catch{}
   watchMicrophone(replacement);
   startDmSelfMonitor(replacement);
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
   if(voiceJoined)resumeAllVoicePeerAudio(false);
   if(sessionId&&boundConv&&(isDmRtcConnected(connection)||startedAt)){
    void post('heartbeat',sessionId,{},boundConv).catch(err=>{
     if(err?.status===409)void resumeDmCallOnServer();
    });
   }
   if(voiceJoined&&voiceConvId)void callRequest('call/voice/heartbeat',{client},undefined,voiceConvId).then(hb=>{
    if(voiceJoined&&hb&&hb.active===false)void rejoinVoiceRoom();
   }).catch(()=>{});
  }
  syncRingback();
 });
 window.addEventListener('online',()=>{
  pollController?.abort();
  if(sessionId&&boundConv&&(isDmRtcConnected(connection)||startedAt)){
   void post('heartbeat',sessionId,{},boundConv).catch(err=>{
    if(err?.status===409)void resumeDmCallOnServer();
   });
  }
  if(voiceJoined&&voiceConvId){
   void callRequest('call/voice/heartbeat',{client},undefined,voiceConvId).then(hb=>{
    if(voiceJoined&&hb&&hb.active===false)void rejoinVoiceRoom();
   }).catch(()=>{});
   for(const [uname,entry] of voicePeers.entries()){
    if(!isVoicePeerConnected(entry)&&!entry.closed){
     entry.recoveryAttempts=0;entry.stalled=false;
     schedulePeerRecovery(uname,entry,voiceRoomId,400);
    }
   }
  }
  if(connection&&startedAt&&!isDmRtcConnected(connection))connection.__hjRequestRestart?.(false);
 });
 document.addEventListener('haru:resume-connection',()=>{
  pollController?.abort();
  if(sessionId&&boundConv&&(isDmRtcConnected(connection)||startedAt)){
   void post('heartbeat',sessionId,{},boundConv).catch(err=>{
    if(err?.status===409)void resumeDmCallOnServer();
   });
  }
  if(connection&&startedAt&&!isDmRtcConnected(connection))connection.__hjRequestRestart?.(false);
  if(voiceJoined&&voiceConvId){
   resumeAllVoicePeerAudio(false);
   void callRequest('call/voice/heartbeat',{client},undefined,voiceConvId).then(hb=>{
    if(voiceJoined&&hb&&hb.active===false)void rejoinVoiceRoom();
   }).catch(()=>{});
   for(const [uname,entry] of voicePeers.entries()){
    if(!isVoicePeerConnected(entry)&&!entry.closed){
     entry.recoveryAttempts=Math.min(entry.recoveryAttempts||0,1);
     entry.stalled=false;
     schedulePeerRecovery(uname,entry,voiceRoomId,500);
    }
   }
  }
 });
 window.__hjHandleCallBack=()=>{
  if(voicePlayer?.isFullscreen?.()){voicePlayer.exit();return true;}
  if(visuals?.isFullscreen?.()){visuals.exitFullscreen();return true;}
  if(!sheet.open&&!voiceSheet?.open)return false;
  minimize();
  return true;
 };
 window.__hjKeepCallOpen=canMinimize;
 window.__haruActiveCallConv=()=>voiceJoined?voiceConvId:(callBusy()?boundConv:'');
 window.__haruEndActiveCall=()=>voiceJoined?leaveVoiceRoom():(callBusy()?end():Promise.resolve());
 window.__hjResumeOngoingCall=id=>(id===sessionId||id===voiceRoomId||id===voiceNativeCallId)&&expand();
 window.__haruCallAudioPolicy=()=>({
  ...activeAudioPolicy,
  dmSendBps:targetVoiceBitrate('dm'),
  dmSdpBps:targetSdpAudioBitrate('dm'),
  groupSendBps:targetVoiceBitrate('group'),
  groupSdpBps:targetSdpAudioBitrate('group')
 });
 window.__hjEndNativeCall=(id,message)=>{
  if(id===voiceRoomId||id===voiceNativeCallId)void leaveVoiceRoom();
  else if(id===sessionId)dismiss(message||'');
 };
 window.__hjWakeCallRestart=id=>{
  if(id===sessionId&&connection&&startedAt){
   pollController?.abort();
   void connection.__hjRestartIce?.(false);
  }
 };
 window.__hjVoiceNeedsRejoin=id=>{
  if(voiceJoined&&(id===voiceRoomId||id===voiceNativeCallId)){
   pollController?.abort();
   void rejoinVoiceRoom();
  }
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
 document.addEventListener('haru:incoming-call',event=>{
  const d=event.detail||{};
  if(d.type==='incoming-call-end'){
   if(active?.id&&active.id===d.callId&&active.phase==='ringing'&&!answering){
    dismiss('Missed voice call.');
   }
   return;
  }
  if(d.type!=='incoming-call'||!d.convId||!d.call?.id)return;
  if(active?.id===d.call.id)return;
  if(callBusy())return;
  const meUser=account||window.__haruMe?.username||'';
  if(meUser&&d.call.to&&d.call.to!==meUser)return;
  const serverNow=d.call.serverNow||Date.now();
  const until=Date.now()+Math.max(0,(d.call.until||0)-serverNow);
  if(until<=Date.now())return;
  account=meUser||d.call.to;
  active={
   id:d.call.id,
   from:d.call.from,
   to:d.call.to||account,
   phase:'ringing',
   until,
   nicknames:d.call.name?{[d.call.from]:d.call.name}:undefined,
   profiles:d.call.avatar?{[d.call.from]:d.call.avatar}:undefined
  };
  callPartnerId=d.call.from||'';
  callPartnerName=d.call.name||displayName(d.call.from)||d.call.from||'Voice call';
  callPartnerRev=d.call.avatar||'';
  ringSilenced=false;
  if(boundConv!==d.convId){
   rebindPoll(d.convId);
   account=meUser||d.call.to;
  }
  setRinging(active);
  render();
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
