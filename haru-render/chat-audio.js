(() => {
 const svg='http://www.w3.org/2000/svg';
 const play='M8 5.8a.9.9 0 0 0-1.4.75v10.9a.9.9 0 0 0 1.4.75l8.5-5.45a.9.9 0 0 0 0-1.5Z';
 const pause='M8 6h2.5v12H8zm5.5 0H16v12h-2.5z';
 const levels=[4,7,5,12,8,16,12,7,13,16,9,19,13,8,14,9,17,11,15,7,10,5,7,3];

 function clock(seconds){
  const elapsed=Math.max(0,Math.floor(seconds||0));
  return Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0');
 }

 function meter(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return null;
  let context;
  try{context=new Audio();}catch{return null;}
  let source, analyser, wave, silentOutput, frame=0;
  const resume=()=>['suspended','interrupted'].includes(context.state)?context.resume().catch(()=>{}):Promise.resolve();
  void resume();
  function attach(stream,update,interval=32,bandCount=0){
   if(context.state==='closed')return;
   source?.disconnect();
   analyser?.disconnect();
   silentOutput?.disconnect();
   cancelAnimationFrame(frame);
   try{
    analyser=context.createAnalyser();
    analyser.fftSize=bandCount?2048:512;
    analyser.smoothingTimeConstant=.56;
    source=context.createMediaStreamSource(stream);
    source.connect(analyser);
    if(bandCount){
     // Keep WebView pulling samples without feeding microphone audio back to the speaker.
     silentOutput=context.createGain();
     silentOutput.gain.value=0;
     analyser.connect(silentOutput).connect(context.destination);
    }
    wave=new Float32Array(analyser.fftSize);
   }catch{return;}
   void resume();
   const spectrum=bandCount?new Float32Array(analyser.frequencyBinCount):null;
   const bands=new Float32Array(bandCount);
   const hzPerBin=context.sampleRate/analyser.fftSize;
   const edges=bandCount?Array.from({length:bandCount+1},(_,i)=>
    Math.min(analyser.frequencyBinCount,Math.round(80*Math.pow(100,i/bandCount)/hzPerBin))):[];
   let sampled=0,level=0;
   const measure=now=>{
    frame=requestAnimationFrame(measure);
    if(now-sampled<interval)return;
    sampled=now;
    analyser.getFloatTimeDomainData(wave);
    let sum=0;
    for(const sample of wave)sum+=sample*sample;
    const rms=Math.sqrt(sum/wave.length);
    const target=bandCount?Math.min(1,Math.max(0,(20*Math.log10(rms)+65)/45)):
      Math.min(1,Math.max(0,(rms-.016)*8.5));
    level+=(target-level)*(target>level?.64:.26);
    if(spectrum){
     analyser.getFloatFrequencyData(spectrum);
     for(let i=0;i<bands.length;i++){
      let peak=-100;
      for(let bin=edges[i];bin<Math.max(edges[i]+1,edges[i+1]);bin++)peak=Math.max(peak,spectrum[bin]);
      const amplitude=Math.min(1,Math.max(0,(peak+84)/56));
      bands[i]+=(amplitude-bands[i])*(amplitude>bands[i]?.82:.32);
     }
    }
    update(level<.01?0:level,bands);
   };
   frame=requestAnimationFrame(measure);
  }
  return {attach,resume,close(){
   cancelAnimationFrame(frame);
   source?.disconnect();
   analyser?.disconnect();
   silentOutput?.disconnect();
   if(context.state!=='closed')void context.close().catch(()=>{});
  }};
 }

 function bars(target,samples){
  const nodes=samples.map(level=>{
   const bar=document.createElement('i');
   bar.style.setProperty('--bar',String(Math.max(3,level)));
   return bar;
  });
  target.replaceChildren(...nodes);
  return nodes;
 }

 function compress(samples){
  const count=Math.min(24,samples.length);
  return Array.from({length:count},(_,index)=>{
   const start=Math.floor(index*samples.length/count),end=Math.floor((index+1)*samples.length/count);
   return Math.max(3,Math.round(Math.max(...samples.slice(start,end))*20));
  });
 }

 const rates=[1,1.5,2];
 let sharedRateIndex=0;
 try{
  const savedRate=Number(localStorage.getItem('hj-chat-voice-speed-v1'));
  const found=rates.indexOf(savedRate);
  if(found>=0)sharedRateIndex=found;
 }catch{}
 function setSharedRate(nextIndex){
  sharedRateIndex=((nextIndex%rates.length)+rates.length)%rates.length;
  const rate=rates[sharedRateIndex];
  try{localStorage.setItem('hj-chat-voice-speed-v1',String(rate));}catch{}
  document.dispatchEvent(new CustomEvent('hj:voice-speed',{detail:rate}));
  return rate;
 }

 function audioNote(url,file){
  const card=document.createElement('div');card.className='chat-voice-note';
  const audio=document.createElement('audio');audio.preload='metadata';audio.src=url;audio.hidden=true;
  audio.playbackRate=rates[sharedRateIndex];
  const button=document.createElement('button');button.type='button';button.setAttribute('aria-label','Play voice message');
  const icon=document.createElementNS(svg,'svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg,'path');path.setAttribute('d',play);icon.append(path);button.append(icon);
  const body=document.createElement('div');body.className='chat-voice-note-body';
  const track=document.createElement('div');track.className='chat-voice-track';
  const waveform=document.createElement('span');waveform.className='chat-wave-bars';waveform.setAttribute('aria-hidden','true');
  const hasWaveform=Array.isArray(file.waveform)&&file.waveform.length>1;
  const display=bars(waveform,hasWaveform?file.waveform:levels.map(()=>5));
  const seek=document.createElement('input');seek.type='range';seek.min='0';seek.max='1000';seek.value='0';
  seek.disabled=!(file.durationMs>0);
  seek.setAttribute('aria-label','Seek voice message');
  const meta=document.createElement('div');meta.className='chat-voice-meta';
  const time=document.createElement('span');time.className='chat-voice-time';time.textContent=file.durationMs?clock(file.durationMs/1000):'0:00';
  const speed=document.createElement('button');speed.type='button';speed.className='chat-voice-speed';
  function paintSpeed(pop=false){
   const rate=rates[sharedRateIndex];
   audio.playbackRate=rate;
   speed.textContent=rate+'×';
   speed.dataset.fast=String(rate!==1);
   speed.setAttribute('aria-label','Playback speed '+rate+'×');
   if(pop){
    speed.classList.remove('is-popping');
    void speed.offsetWidth;
    speed.classList.add('is-popping');
   }
  }
  paintSpeed(false);
  speed.onclick=()=>{
   setSharedRate(sharedRateIndex+1);
   paintSpeed(true);
  };
  const onSpeedSync=()=>{
   if(!card.isConnected){document.removeEventListener('hj:voice-speed',onSpeedSync);return;}
   paintSpeed(false);
  };
  document.addEventListener('hj:voice-speed',onSpeedSync);
  const status=document.createElement('span');status.className='chat-voice-error';status.setAttribute('role','status');status.hidden=true;
  meta.append(time,speed);
  track.append(waveform,seek);body.append(track,meta,status);card.append(audio,button,body);
  let pendingFraction=null,scrubbing=false;
  const clipDuration=()=>Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:(file.durationMs?file.durationMs/1000:0);
  function applyPendingSeek(){
   if(pendingFraction===null)return;
   const duration=clipDuration();
   if(duration>0&&Number.isFinite(audio.duration)){
    audio.currentTime=Math.max(0,Math.min(duration,duration*pendingFraction));
    pendingFraction=null;
   }
  }
  function paintBars(progress){
   const headIndex=!audio.paused&&clipDuration()>0?Math.min(display.length-1,Math.floor(progress*display.length)):-1;
   display.forEach((bar,index)=>{
    bar.classList.toggle('is-played',(index+1)/display.length<=progress);
    bar.classList.toggle('is-head',index===headIndex);
   });
  }
  function sync(){
   applyPendingSeek();
   const duration=clipDuration();
   const current=pendingFraction!==null&&duration>0?duration*pendingFraction:(audio.currentTime||0);
   const progress=duration>0?Math.min(1,Math.max(0,current/duration)):0;
   seek.disabled=!(duration>0);
   if(!scrubbing)seek.value=String(Math.round(progress*1000));
   seek.setAttribute('aria-valuetext',clock(current)+(duration>0?' of '+clock(duration):''));
   paintBars(progress);
   time.textContent=current>0?clock(current)+(duration>0?' / '+clock(duration):''):clock(duration);
  }
  const failed=()=>{status.textContent='Audio unavailable. Tap play to retry.';status.hidden=false;};
  async function startPlay(){
   status.hidden=true;
   if(audio.error)audio.load();
   audio.playbackRate=rates[sharedRateIndex];
   for(const other of document.querySelectorAll('.chat-voice-note audio'))if(other!==audio&&!other.paused)other.pause();
   try{await audio.play();}catch{failed();}
  }
  card._hjPlayVoice=startPlay;
  button.onclick=async()=>{
   if(!audio.paused){audio.pause();return;}
   await startPlay();
  };
  function seekToFraction(fraction,autoStart=false){
   const clamped=Math.max(0,Math.min(1,fraction));
   const duration=clipDuration();
   if(!(duration>0))return;
   seek.value=String(Math.round(clamped*1000));
   paintBars(clamped);
   time.textContent=clock(duration*clamped)+' / '+clock(duration);
   if(Number.isFinite(audio.duration)&&audio.duration>0){
    audio.currentTime=Math.min(audio.duration,duration*clamped);
    pendingFraction=null;
    if(autoStart&&audio.paused)void startPlay();
   }else{
    pendingFraction=clamped;
    if(audio.paused)void startPlay();
   }
  }
  seek.addEventListener('pointerdown',()=>{scrubbing=true;});
  seek.addEventListener('pointerup',()=>{scrubbing=false;});
  seek.addEventListener('pointercancel',()=>{scrubbing=false;});
  seek.oninput=()=>{if(!seek.disabled)seekToFraction(Number(seek.value)/1000,false);};
  seek.onchange=()=>{scrubbing=false;if(!seek.disabled)seekToFraction(Number(seek.value)/1000,audio.paused);};
  for(const event of ['loadedmetadata','durationchange','timeupdate','seeked'])audio.addEventListener(event,sync);
  for(const event of ['play','pause','ended'])audio.addEventListener(event,()=>{
   const playing=!audio.paused&&!audio.ended;
   card.classList.toggle('is-playing',playing);
   button.setAttribute('aria-label',audio.paused?'Play voice message':'Pause voice message');
   path.setAttribute('d',audio.paused?play:pause);
   sync();
  });
  audio.addEventListener('ended',()=>{
   if(card.classList.contains('chat-draft-voice'))return;
   const row=card.closest('.chat-reply-group')||card.closest('article');
   if(!row||row.parentElement?.id!=='messages')return;
   let next=row.nextElementSibling;
   while(next&&next.classList.contains('chat-unread-divider'))next=next.nextElementSibling;
   const nextArticle=next?.tagName==='ARTICLE'?next:next?.querySelector?.(':scope > article');
   const nextVoice=nextArticle?.querySelector?.('.chat-voice-note');
   if(nextVoice&&typeof nextVoice._hjPlayVoice==='function'){
    const rect=nextArticle.getBoundingClientRect();
    const box=document.getElementById('history');
    if(box){
     const boxRect=box.getBoundingClientRect();
     if(rect.bottom>boxRect.bottom||rect.top<boxRect.top){
      nextArticle.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
     }
    }
    void nextVoice._hjPlayVoice();
   }
  });
  audio.addEventListener('error',failed);
  return card;
 }

 window.HJChatAudio={meter,bars,compress,clock,audioNote};
})();
