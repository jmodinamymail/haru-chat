// The existing audio peer also carries one optional video track in each direction.
window.__hjCallMedia = ({sheet, control, bridge, callId, partner, onCamera}) => {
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
 let rtc,sender,channel,remoteStream,localStream,projection,remoteMode='off',mode='off';
 let facing='user', supported=false, ready=false, busy=false, checking=true, checkTimer;
 let pipCorner='br', pipPositioned=false;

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
  banner.hidden=!sharing;
  banner.firstElementChild.textContent=localShare?'You’re sharing':remoteShare?partner()+' is sharing':'';
  stripTitle.textContent=sharing?'Screen sharing':!stage.hidden?'Video call':'Voice call';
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
  try{
   const params=rtcSender.getParameters()||{};
   if(!Array.isArray(params.encodings)||!params.encodings.length)params.encodings=[{}];
   params.degradationPreference=nextMode==='screen'?'maintain-resolution':'balanced';
   for(const enc of params.encodings){
    enc.maxBitrate=nextMode==='screen'?5000000:2800000;
    enc.maxFramerate=nextMode==='screen'?60:30;
    enc.scaleResolutionDownBy=1.0;
   }
   await rtcSender.setParameters(params);
  }catch{}
 }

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
  const canvas=document.createElement('canvas');
  canvas.width=720;canvas.height=1280;
  const context=canvas.getContext('2d',{alpha:false});
  if(context){context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';}
  const stream=canvas.captureStream(0);
  const frame=stream.getVideoTracks()[0];
  if(frame){try{if('contentHint' in frame)frame.contentHint='detail';}catch{}}
  const token={callId:callId(),canvas,context,frame,decoding:false};
  projection=token;
  try{
   await bridge('callShareStart',{callId:token.callId});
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

 async function change(kind,switching=false){
  if(!ready||busy)return;
  if(!sender||!supported){showNote('Both phones need the updated app to use video or screen sharing.');return;}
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
    stream=await navigator.mediaDevices.getDisplayMedia({video:{width:{ideal:1920,max:2560},height:{ideal:1080,max:1440},frameRate:{ideal:30,max:60},cursor:'always'},audio:false});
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
 share.onclick=control('stop-share').onclick=()=>change('screen');
 flip.onclick=()=>change('camera',true);

 return {
  begin, acceptOffer, render,
  track(track){remoteStream=new MediaStream([track]);render();},
  release(){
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
