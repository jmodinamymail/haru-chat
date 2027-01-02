'use strict';
const el=id=>document.getElementById(id),historyBox=el('history'),items=new Map();
let api='',activeRoomToken=0,roomAbort=null;
let user,peer,reply,recorder,recordStream,version=0,latest,more=false,lastTyping=0,live=false;
let feedEpoch,feedRequests=0,appliedFeedRequest=0,lastFullFeed=0;
let detailsRequest,lastDetails,initialDetails;
let attachments=[];
let editing;
const outbox=[];
const pendingReactions=new Map();
let pinnedIds=new Set(),pinVersion=-1,pinEpoch,oldestPageId;
const voiceMetadata=new WeakMap();
let sending=false;
const clock=t=>new Date(t).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
function lastSeenLabel(t){
 const d=new Date(t),now=new Date();
 if(d.toDateString()===now.toDateString())return 'Last seen '+d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
 return 'Last seen '+clock(t);
}
const id=()=>crypto.randomUUID().replaceAll('-','');
let toastTimer;
const notify=t=>{clearTimeout(toastTimer);delete el('status').dataset.toast;el('status').textContent=t;};
function notifyToast(t){
 if(el('status').dataset.offline)return;
 clearTimeout(toastTimer);
 el('status').dataset.toast='1';
 el('status').textContent=t;
 toastTimer=setTimeout(()=>{if(el('status').dataset.toast==='1'){delete el('status').dataset.toast;el('status').textContent='';}},2200);
}
function messageCopyText(m){return (m?.text||'').trim();}
async function copyMessage(message){
 const text=messageCopyText(message);
 if(!text)return;
 try{
  if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);}
  else throw Error();
 }catch{
  const temp=document.createElement('textarea');
  temp.value=text;temp.setAttribute('readonly','');
  temp.style.cssText='position:fixed;opacity:0;pointer-events:none';
  document.body.append(temp);temp.select();
  const ok=document.execCommand?.('copy');
  temp.remove();
  if(!ok){notifyToast('Could not copy message.');return;}
 }
 notifyToast('Copied');
}
let replyDraftFallback=null;
function draftKey(){return user&&window.__haruConvId?'haru-chat-draft-v1:'+user+':'+window.__haruConvId:'';}
function buildReplyFallback(sourceId){
 const src=items.get(sourceId);
 if(!src||src.deleted)return replyDraftFallback;
 return {
  from:src.from,
  text:(src.text||'').slice(0,120),
  photo:src.file?.type?.startsWith('image/')===true,
  attachment:src.file?.name||''
 };
}
function saveComposerDraft(){
 if(!user||editing)return;
 const key=draftKey(),text=el('text').value,replyId=reply||null;
 try{
  if(!text&&!replyId){localStorage.removeItem(key);return;}
  const payload={text,reply:replyId,replyPreview:replyId?buildReplyFallback(replyId):null};
  localStorage.setItem(key,JSON.stringify(payload));
 }catch{}
}
function restoreComposerDraft(){
 if(!user||editing)return;
 try{
  const raw=localStorage.getItem(draftKey());
  if(!raw)return;
  let savedText='',savedReply=null,savedPreview=null;
  if(raw.startsWith('{')){
   const parsed=JSON.parse(raw);
   if(typeof parsed?.text==='string')savedText=parsed.text;
   if(typeof parsed?.reply==='string'&&/^[a-f0-9]{32}$/.test(parsed.reply)){
    savedReply=parsed.reply;
    savedPreview=parsed.replyPreview&&typeof parsed.replyPreview==='object'?parsed.replyPreview:null;
   }
  }else{
   savedText=raw;
  }
  if(savedText&&!el('text').value){
   el('text').value=savedText;
   el('text').dispatchEvent(new Event('input',{bubbles:true}));
  }
  if(savedReply&&!reply){
   const known=items.get(savedReply);
   if(!known||!known.deleted){
    reply=savedReply;
    replyDraftFallback=savedPreview;
    draft();
   }
  }
 }catch{}
}
const jumpLatest=el('jumpLatest'),jumpCount=jumpLatest?.querySelector('.chat-jump-count');
let unseenBelow=0;
function isNearBottom(){return historyBox.scrollHeight-historyBox.scrollTop-historyBox.clientHeight<120;}
function updateJumpLatest(){
 if(!jumpLatest)return;
 if(isNearBottom()){
  unseenBelow=0;
  jumpLatest.hidden=true;
  if(jumpCount){jumpCount.hidden=true;jumpCount.textContent='';}
  return;
 }
 const scrollable=historyBox.scrollHeight-historyBox.clientHeight>220;
 jumpLatest.hidden=!scrollable&&unseenBelow===0;
 if(jumpCount){
  jumpCount.hidden=unseenBelow===0;
  jumpCount.textContent=unseenBelow>99?'99+':String(unseenBelow||'');
 }
 jumpLatest.setAttribute('aria-label',unseenBelow?('Jump to '+unseenBelow+(unseenBelow===1?' new message':' new messages')):'Jump to latest messages');
}
jumpLatest?.addEventListener('click',()=>{
 unseenBelow=0;updateJumpLatest();
 historyBox.scrollTo({top:historyBox.scrollHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 recordRead();
});
const mainContainer=historyBox.closest('main');
const statusHolder=el('status')?.parentElement;
let scrollDayPill,scrollDayTimer,lastScrollTop=0,lastUserScrollAt=0;
if(statusHolder){
 scrollDayPill=node('div');
 scrollDayPill.className='chat-scroll-day';
 scrollDayPill.setAttribute('aria-hidden','true');
 statusHolder.append(scrollDayPill);
}
function hideScrollDay(){
 clearTimeout(scrollDayTimer);
 scrollDayPill?.classList.remove('is-visible');
}
const markUserScroll=()=>{lastUserScrollAt=Date.now();};
historyBox.addEventListener('wheel',markUserScroll,{passive:true});
historyBox.addEventListener('touchstart',markUserScroll,{passive:true});
historyBox.addEventListener('touchmove',markUserScroll,{passive:true});
historyBox.addEventListener('pointerdown',markUserScroll,{passive:true});
function formatScrollDay(ts){
 if(!Number.isFinite(ts))return '';
 const d=new Date(ts),today=new Date().toDateString();
 return d.toDateString()===today?'Today':d.toLocaleDateString([], {month:'short',day:'numeric'});
}
function updateScrollChrome(){
 const curTop=historyBox.scrollTop;
 const moved=Math.abs(curTop-lastScrollTop);
 lastScrollTop=curTop;
 mainContainer?.classList.toggle('is-scrolled',curTop>12);
 updateJumpLatest();
 if(!scrollDayPill)return;
 const scrollable=historyBox.scrollHeight-historyBox.clientHeight;
 if(scrollable<220||isNearBottom()){hideScrollDay();return;}
 if(Date.now()-lastUserScrollAt>1400||moved<10)return;
 const topEdge=historyBox.getBoundingClientRect().top+16;
 let label='';
 for(const row of el('messages').querySelectorAll('article[data-id]')){
  const rect=row.getBoundingClientRect();
  if(rect.bottom>=topEdge){
   const rec=items.get(row.dataset.id);
   if(rec)label=formatScrollDay(rec.at);
   break;
  }
 }
 if(!label){hideScrollDay();return;}
 if(scrollDayPill.textContent!==label)scrollDayPill.textContent=label;
 scrollDayPill.classList.add('is-visible');
 clearTimeout(scrollDayTimer);
 scrollDayTimer=setTimeout(()=>scrollDayPill.classList.remove('is-visible'),860);
}
historyBox.addEventListener('scroll',updateScrollChrome,{passive:true});
function spawnReactionBurst(anchor,emoji){
 if(!anchor||!emoji||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const rect=anchor.getBoundingClientRect();
 if(!rect.width&&!rect.height)return;
 const host=node('div');host.className='chat-reaction-burst';host.setAttribute('aria-hidden','true');
 host.style.left=(rect.left+rect.width/2)+'px';
 host.style.top=(rect.top+Math.min(24,rect.height*0.35))+'px';
 const mark=node('span',emoji);mark.className='chat-reaction-burst-emoji';
 host.append(mark);
 const angles=[-135,-85,-35,20,165];
 const anims=[mark.animate([
  {transform:'scale(.45) translateY(8px)',opacity:.2},
  {transform:'scale(1.32) translateY(-22px)',opacity:1,offset:.46},
  {transform:'scale(.94) translateY(-34px)',opacity:0}
 ],{duration:470,easing:'cubic-bezier(.18,.84,.28,1)',fill:'forwards'})];
 for(const deg of angles){
  const spark=node('span');spark.className='chat-reaction-spark';
  host.append(spark);
  const rad=deg*Math.PI/180,dist=26+Math.random()*16;
  anims.push(spark.animate([
   {transform:'translate(0,0) scale(1)',opacity:.95},
   {transform:'translate('+Math.round(Math.cos(rad)*dist)+'px,'+Math.round(Math.sin(rad)*dist)+'px) scale(.15)',opacity:0}
  ],{duration:420,easing:'cubic-bezier(.15,.8,.25,1)',fill:'forwards'}));
 }
 document.body.append(host);
 Promise.allSettled(anims.map(a=>a.finished)).finally(()=>host.remove());
}
window.__hjReactionBurst=spawnReactionBurst;
function spawnHeartDrift(anchor,emoji='❤️'){
 if(!anchor||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const rect=anchor.getBoundingClientRect();
 if(!rect.width&&!rect.height)return;
 const offsets=[{dx:-22,drift:-34,delay:0,scale:.95},{dx:6,drift:18,delay:90,scale:1.12},{dx:26,drift:32,delay:170,scale:.82},{dx:-6,drift:-16,delay:240,scale:.75}];
 for(const item of offsets){
  const heart=node('span',emoji||'❤️');heart.className='chat-heart-drift';heart.setAttribute('aria-hidden','true');
  heart.style.left=(rect.left+rect.width/2+item.dx)+'px';
  heart.style.top=(rect.top+rect.height*0.45)+'px';
  document.body.append(heart);
  const anim=heart.animate([
   {transform:'translate(-50%,0) scale('+(item.scale*.5)+')',opacity:0},
   {transform:'translate(calc(-50% + '+(item.drift*0.45)+'px),-34px) scale('+item.scale+')',opacity:.78,offset:.32},
   {transform:'translate(calc(-50% + '+item.drift+'px),-86px) scale('+(item.scale*.7)+')',opacity:0}
  ],{duration:1050,delay:item.delay,easing:'cubic-bezier(.2,.75,.25,1)',fill:'forwards'});
  anim.finished.finally(()=>heart.remove());
 }
}
let draftAudioUrl='';
const bridge=type=>window.HJApp?.postMessage(JSON.stringify({id:'chat-'+id(),type}));
function displayName(account){return latest?.nicknames?.[account]||account||'';}
function roomHeaderTitle(feed){
 if(feed?.convType==='group')return feed.convTitle||'Group Chat';
 return displayName(peer||feed?.peer||'')||feed?.convTitle||'Haru';
}
function roomPresenceText(feed){
 if(feed?.typingMembers?.length){
  if(feed.convType==='group'){
   const names=feed.typingMembers.slice(0,2).map(m=>displayName(m));
   return names.join(', ')+(feed.typingMembers.length>2?' & others are typing':names.length>1?' are typing':' is typing');
  }
  return 'typing';
 }
 if(feed?.convType==='preview')return 'UI Preview · Simulated user';
 if(feed?.convType==='group'){
  const count=Array.isArray(feed.members)?feed.members.length:0;
  const on=Array.isArray(feed.onlineMembers)?feed.onlineMembers.length:0;
  return (on?on+' online · ':'')+count+(count===1?' member':' members');
 }
 return feed?.typing?'typing':feed?.online?'Online':feed?.lastSeen?lastSeenLabel(feed.lastSeen):'Last seen unavailable';
}
let typingStageEl=null,typingAvatarsEl=null,typingCaptionEl=null,typingHideTimer=0,lastTypingKey='',lastHeaderPresenceKey='';
function typingAvatarSrc(account){
 const rev=latest?.profiles?.[account];
 if(/^[a-f0-9]{32}$/.test(rev||'')&&api)return api+'profile/'+encodeURIComponent(account)+'?v='+rev;
 return window.__haruAvatarUrl?.(account)||'';
}
function ensureTypingStage(){
 if(typingStageEl)return typingStageEl;
 const hist=el('history');
 if(!hist)return null;
 const stage=node('div');
 stage.id='haruTypingStage';
 stage.className='haru-typing-stage';
 stage.setAttribute('role','status');
 stage.setAttribute('aria-live','polite');
 stage.hidden=true;
 const avs=node('div');avs.className='haru-typing-avatars';avs.setAttribute('aria-hidden','true');
 const bub=node('div');bub.className='haru-typing-bubble';
 const wave=node('span');wave.className='haru-typing-wave';wave.setAttribute('aria-hidden','true');
 for(let i=0;i<3;i++)wave.append(node('i'));
 const cap=node('span');cap.className='haru-typing-caption';cap.hidden=true;
 bub.append(wave,cap);
 stage.append(avs,bub);
 hist.append(stage);
 typingStageEl=stage;typingAvatarsEl=avs;typingCaptionEl=cap;
 return stage;
}
function clearTypingIndicators(immediate=true){
 lastTypingKey='';lastHeaderPresenceKey='';
 clearTimeout(typingHideTimer);
 const p=el('presence');
 if(p){p.classList.remove('is-typing');}
 if(typingStageEl){
  typingStageEl.classList.remove('is-entering','is-leaving');
  if(immediate){typingStageEl.hidden=true;}
 }
}
function renderTypingIndicators(feed){
 const p=el('presence');
 const isGrp=feed?.convType==='group';
 const typers=isGrp
  ?(Array.isArray(feed?.typingMembers)?feed.typingMembers.filter(Boolean):[])
  :(feed?.typing?[peer||feed?.peer||(feed?.convType==='preview'?'preview_bot':'')].filter(Boolean):[]);
 const isTyping=typers.length>0;
 let label='';
 if(isTyping){
  if(isGrp){
   const names=typers.slice(0,2).map(m=>displayName(m)||m);
   if(typers.length===1)label=names[0]+' is typing';
   else if(typers.length===2)label=names[0]+' & '+names[1]+' are typing';
   else label=names[0]+' & '+(typers.length-1)+' others typing';
  }else{
   label='typing';
  }
 }
 if(p){
  const onlineNow=Boolean(feed?.online&&!isTyping);
  p.classList.toggle('is-online',onlineNow);
  p.classList.toggle('is-typing',isTyping);
  if(isTyping){
   const hKey='T:'+label;
   if(lastHeaderPresenceKey!==hKey){
    lastHeaderPresenceKey=hKey;
    const bars=node('span');bars.className='haru-hd-typing';bars.setAttribute('aria-hidden','true');
    for(let i=0;i<3;i++)bars.append(node('i'));
    const txt=node('span',label);txt.className='haru-hd-typing-txt';
    p.replaceChildren(bars,txt);
   }
  }else{
   const text=roomPresenceText(feed);
   const hKey='P:'+text;
   if(lastHeaderPresenceKey!==hKey){
    lastHeaderPresenceKey=hKey;
    p.textContent=text;
   }
  }
 }
 const stage=ensureTypingStage();
 if(!stage)return;
 const reduceMotion=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const tKey=isTyping?(typers.join(',')+'|'+(isGrp?label:'')):'';
 if(isTyping){
  clearTimeout(typingHideTimer);
  const wasHidden=stage.hidden||stage.classList.contains('is-leaving');
  if(tKey!==lastTypingKey||wasHidden){
   lastTypingKey=tKey;
   if(typingAvatarsEl){
    typingAvatarsEl.replaceChildren();
    for(const uname of typers.slice(0,3)){
     const av=node('span');av.className='haru-typing-av';
     const nm=displayName(uname)||uname;
     av.append(node('span',nm.charAt(0).toUpperCase()));
     const src=typingAvatarSrc(uname);
     if(src){
      const im=node('img');im.alt='';im.decoding='async';im.hidden=true;
      im.onload=()=>{im.hidden=false;};im.onerror=()=>{im.hidden=true;};
      im.src=src;
      av.append(im);
     }
     typingAvatarsEl.append(av);
    }
   }
   if(typingCaptionEl){
    typingCaptionEl.hidden=!isGrp;
    if(isGrp)typingCaptionEl.textContent=label;
   }
  }
  stage.classList.toggle('is-group',isGrp);
  stage.hidden=false;
  stage.classList.remove('is-leaving');
  if(wasHidden){
   if(!reduceMotion){
    stage.classList.remove('is-entering');
    void stage.offsetWidth;
    stage.classList.add('is-entering');
   }
   const hist=el('history');
   if(hist&&(hist.scrollHeight-hist.scrollTop-hist.clientHeight)<150){
    requestAnimationFrame(()=>{hist.scrollTo({top:hist.scrollHeight,behavior:reduceMotion?'instant':'smooth'});});
   }
  }
 }else if(!stage.hidden){
  lastTypingKey='';
  clearTimeout(typingHideTimer);
  if(reduceMotion){
   stage.hidden=true;
   stage.classList.remove('is-entering','is-leaving');
  }else{
   stage.classList.remove('is-entering');
   stage.classList.add('is-leaving');
   typingHideTimer=setTimeout(()=>{
    stage.hidden=true;
    stage.classList.remove('is-leaving');
   },170);
  }
 }
}
window.__haruRenderTyping=()=>latest&&renderTypingIndicators(latest);
async function request(route,data,signal){
  if(!api)throw Error('Select a conversation first.');
  const r=await fetch(api+route,{cache:'no-store',signal,...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
  if(r.status===401){live=false;stopLiveStream?.();outbox.length=0;items.clear();el('messages').replaceChildren();window.__haruOnUnauthorized?.();throw Error('Sign in to Haru.');}
  const value=await r.json();if(!r.ok)throw Error(value.error||'Please try again.');return value;
}
window.__hjScheduleRecipient=async signal=>{
 if(peer&&latest?.nicknames)return displayName(peer);
 const profile=await request('profiles',null,signal);
 if(!profile.peer)throw Error('Could not connect to Chat.');
 return profile.nicknames?.[profile.peer]||profile.peer;
};
function node(tag,text){const n=document.createElement(tag);if(text)n.textContent=text;return n;}
function action(title,fn){const b=node('button',title);b.type='button';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn();}catch(e){notify(e.message);}finally{b.disabled=false;}};return b;}
let draftThumbUrls=[];
function revokeDraftThumbs(){for(const u of draftThumbUrls)URL.revokeObjectURL(u);draftThumbUrls=[];}
function draft(){
 if(editing)return;
 if(draftAudioUrl){URL.revokeObjectURL(draftAudioUrl);draftAudioUrl='';}
 revokeDraftThumbs();
 const info=el('draftInfo'),clr=el('clear');
 info.querySelector('.haru-draft-grid')?.remove();
 if(clr&&!clr.querySelector('svg')){
  clr.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M9.5 11v6M14.5 11v6M6.5 7l1 12.5A1.5 1.5 0 0 0 9 21h6a1.5 1.5 0 0 0 1.5-1.5L17.5 7"/></svg><span>Clear</span>';
 }
 const files=attachments.map(entry=>entry.file);
 info.hidden=!files.length&&!reply;
 clr.hidden=!files.length;
 const preview=info.firstElementChild;
 preview.replaceChildren();
 if(reply)preview.append(replyCard(reply,replyDraftFallback,'div'));
 if(files.length){
  const recording=voiceMetadata.get(files[0]);
  if(files.length===1&&recording&&window.HJChatAudio?.audioNote){
   draftAudioUrl=URL.createObjectURL(files[0]);
   const player=window.HJChatAudio.audioNote(draftAudioUrl,recording);
   player.classList.add('chat-draft-voice');
   preview.append(player);
  }else if(!window.HJApp){
   const gifCount=files.filter(f=>f.type==='image/gif').length;
   const label=recording?'Voice message · '+window.HJChatAudio.clock(recording.durationMs/1000):
    files.length>1?(gifCount===files.length?files.length+' GIFs ready':files.length+' files ready'):
    files[0].type==='image/gif'?'GIF · '+files[0].name:files[0].name;
   preview.append(node('small',label));
   const grid=node('div');grid.className='haru-draft-grid';
   const imgGallery=[];
   files.forEach((file,index)=>{
    if(file.type.startsWith('image/')){
     const url=URL.createObjectURL(file);draftThumbUrls.push(url);
     const gIdx=imgGallery.length;
     imgGallery.push({url,name:file.name||'Photo',meta:file.type==='image/gif'?'GIF attachment':'Draft photo'});
     const item=node('div');item.className='haru-draft-item';
     const thumb=node('button');thumb.type='button';thumb.className='haru-draft-thumb';
     thumb.setAttribute('aria-label','Preview '+(file.name||'photo'));
     const im=node('img');im.src=url;im.alt='';thumb.append(im);
     if(file.type==='image/gif'){const tag=node('span','GIF');tag.className='haru-draft-gif';thumb.append(tag);}
     thumb.onclick=()=>window.__hjShowWebDraftPhotos?.(imgGallery,gIdx);
     const rm=node('button');rm.type='button';rm.className='haru-draft-rm';rm.setAttribute('aria-label','Remove '+(file.name||'photo'));
     rm.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
     rm.onclick=()=>removeAttachment(index);
     item.append(thumb,rm);grid.append(item);
    }else{
     const pill=node('div');pill.className='haru-draft-file-pill';
     const ico=chatGlyph('M6 3h8l4 4v14H6zM14 3v5h4');
     ico.style.cssText='width:14px;height:14px;flex:none;opacity:.78';
     const lbl=node('span',file.name||'Attachment');
     const rm=node('button');rm.type='button';rm.className='haru-draft-rm';rm.setAttribute('aria-label','Remove '+(file.name||'attachment'));
     rm.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
     rm.onclick=()=>removeAttachment(index);
     pill.append(ico,lbl,rm);grid.append(pill);
    }
   });
   info.append(grid);
  }else{
   const gifCount=files.filter(f=>f.type==='image/gif').length;
   const label=recording?'Voice message · '+window.HJChatAudio.clock(recording.durationMs/1000):
    files.length>1?(gifCount===files.length?files.length+' GIFs':files.length+' photos'):
    files[0].type==='image/gif'?'GIF · '+files[0].name:files[0].name;
   preview.append(node('small',label));
  }
 }
 document.dispatchEvent(new Event('hj:chat-draft'));
}
window.__hjWebDraftHooks={
 isEditing:()=>Boolean(editing),
 hasReply:()=>Boolean(reply),
 fileCount:()=>attachments.length,
 attachFiles:(files,append=true)=>setAttachments(files,append)
};
function chatGlyph(path){
 const ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg'),line=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');
 svg.setAttribute('aria-hidden','true');
 svg.setAttribute('class','chat-glyph');
 line.setAttribute('d',path);svg.append(line);
 return svg;
}
function chatName(account){
 const label=node('bdi',displayName(account));
 label.dataset.chatName=account;
 return label;
}
function replyCard(sourceId,fallback,tag){
 const source=items.get(sourceId);
 const quote=node(tag);
 quote.className='chat-reply-card';
 if(tag==='button'){
  quote.type='button';
  quote.onclick=async()=>{
   if(quote.hasAttribute('aria-busy'))return;
   quote.setAttribute('aria-busy','true');
   try{await window.__hjFindMessage(sourceId);}
   finally{quote.removeAttribute('aria-busy');}
  };
 }
 const copy=node('span');
 copy.className='chat-reply-copy';
 let author,snippet='Earlier message';
 let thumbnail;
 if(source?.deleted||fallback?.deleted)snippet='Message removed';
 else if(source||fallback){
  const record=source||fallback;
  author=record.from;
  const photos=source?.photos?.length;
  const hasPhoto=source?source.file?.type.startsWith('image/'):fallback.photo;
  snippet=(record.text||'').replace(/\[HJ-ALARM [a-f0-9]{32} \d{13}\][ \t]*/g,'').trim().slice(0,120)
   ||(hasPhoto?(photos>1?photos+' photos':'Photo'):source?.file?.name||fallback?.attachment||'Message');
  if(hasPhoto){
   thumbnail=node('img');
   thumbnail.alt='';thumbnail.loading='lazy';thumbnail.decoding='async';
   thumbnail.src=api+'file/'+sourceId;
   thumbnail.addEventListener('error',()=>thumbnail.remove());
  }
 }
 const heading=node('strong');
 heading.append(chatGlyph('M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5V19'));
 if(author){
  const verb=node('span',tag==='button'?'Replied to ':'Replying to ');
  verb.className='chat-reply-verb';
  heading.append(verb,chatName(author));
 }
 else heading.append('Reply');
 copy.append(heading,node('span',snippet));
 if(thumbnail)quote.append(thumbnail);
 quote.append(copy);
 if(tag!=='button'){
  const cancel=action('×',()=>{reply=undefined;replyDraftFallback=null;saveComposerDraft();draft();el('text').focus();});
  cancel.className='chat-reply-cancel';
  cancel.setAttribute('aria-label','Cancel reply');
  quote.append(cancel);
 }
 return quote;
}
function jumpToQuote(id){
 const target=el('messages').querySelector('article[data-id="'+CSS.escape(id)+'"]');
 if(!target){
  notify(more?'Load earlier messages to see the original.':'Original message unavailable.');
  return;
 }
 target.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 clearTimeout(target._quoteTimer);
 target.classList.add('chat-quote-target');
 target._quoteTimer=setTimeout(()=>target.classList.remove('chat-quote-target'),1400);
}
const pinsDialog=el('pins'),pinList=el('pin-list'),pinStatus=el('pin-status');
const pinShape='M8 3h8m-7 0v6l-4 4v2h14v-2l-4-4V3m-3 12v6';
function pinSymbol(){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const path=document.createElementNS(svg.namespaceURI,'path');
 path.setAttribute('d',pinShape);svg.append(path);
 return svg;
}
function showPinState(article){
 const pinned=pinnedIds.has(article.dataset.id);
 const button=article.querySelector('[data-pin-action]');
 if(!button)return;
 button.textContent=pinned?'Unpin':'Pin';
 const mark=article.querySelector('.chat-pinned');
 if(!pinned){mark?.remove();return;}
 if(mark)return;
 const indicator=node('span','Pinned');indicator.className='chat-pinned';
 indicator.prepend(pinSymbol());button.parentElement.before(indicator);
}
let pinNotice,pinTimer,lastPinEvent;
function announcePin(event){
 pinNotice?.remove();clearTimeout(pinTimer);
 const notice=pinNotice=action('',()=>{notice.remove();return findMessage(event.messageId);});
 notice.className='chat-pin-notice';
 notice.dataset.target=event.messageId;
 const author=event.from===user?'You':displayName(event.from);
 const preview=items.get(event.messageId);
 const copy=node('span');copy.setAttribute('role','status');
 copy.append(node('strong',author+' pinned a message'));
 if(preview&&!preview.deleted)copy.append(node('span',preview.text||preview.file?.name||'Attachment'));
 notice.append(pinSymbol(),copy);
 el('status').after(notice);
 pinTimer=setTimeout(()=>notice.remove(),5200);
}
function receivePins(result,changedIds){
 if(!Array.isArray(result.pinnedIds)||result.epoch===pinEpoch&&result.version<pinVersion)return;
 const known=pinVersion>=0;
 pinEpoch=result.epoch;pinVersion=result.version;
 const event=result.lastPin;
 if(pinNotice&&!result.pinnedIds.includes(pinNotice.dataset.target))pinNotice.remove();
 if(known&&event&&event.id!==lastPinEvent&&result.pinnedIds.includes(event.messageId))announcePin(event);
 lastPinEvent=event?.id;
 const next=new Set(result.pinnedIds);
 const changed=new Set([...pinnedIds,...next].filter(id=>next.has(id)!==pinnedIds.has(id)));
 pinnedIds=next;
 if(changed.size){
  for(const article of el('messages').querySelectorAll('article'))if(changed.has(article.dataset.id))showPinState(article);
  document.dispatchEvent(new CustomEvent('hj:pins',{detail:pinnedIds.size}));
 }
 if(pinsDialog.open&&(changed.size||result.pinnedIds.some(id=>changedIds?.has(id))))void loadPins();
}
async function changePin(messageId,pinned){
 const result=await request('pin',{id:messageId,pinned},AbortSignal.timeout(12000));
 if(result.epoch===feedEpoch)receivePins(result);
 else await refresh();
}
let pinsRequest=0;
async function loadPins(){
 const ticket=++pinsRequest;
 pinStatus.textContent=pinList.children.length?'':'Loading pins…';
 try{
  const result=await request('pins',null,AbortSignal.timeout(15000));
  if(ticket!==pinsRequest||!pinsDialog.open)return;
  const cards=result.pins.map(pin=>{
   const card=node('div');card.className='pin-entry';
   const jump=action('',async()=>{
    pinStatus.textContent='Opening message…';
    try{await findMessage(pin.id,()=>pinsDialog.open);}
    catch(error){pinStatus.textContent=error.message;}
   });
   jump.className='pin-jump';
   const copy=node('span'),byline=node('span');
   byline.append(node('strong',displayName(pin.from)),node('time',clock(pin.at)));
   copy.append(byline,node('span',pin.preview||'Attachment'));
   if(pin.photo){
    const photo=node('img');photo.loading='lazy';photo.alt='';photo.src=api+'file/'+pin.id;
    photo.onerror=()=>photo.remove();jump.append(photo);
   }
   jump.append(copy);
   const unpin=action('',async()=>{
    try{await changePin(pin.id,false);}
    catch(error){pinStatus.textContent=error.message;}
   });
   unpin.setAttribute('aria-label','Unpin message from '+displayName(pin.from));
   unpin.className='pin-remove';unpin.append(pinSymbol());
   card.append(jump,unpin);return card;
  });
  pinList.replaceChildren(...cards);
  pinStatus.replaceChildren();
  if(!cards.length)pinStatus.append(pinSymbol(),node('strong','No pinned messages yet'),node('span','Hold a message and tap Pin to save it here for both of you.'));
 }catch(error){
  if(ticket!==pinsRequest)return;
  pinStatus.replaceChildren(node('span',error.message),action('Try again',loadPins));
 }
}
el('openPins').onclick=()=>{
 pinList.replaceChildren();pinsDialog.showModal();void loadPins();
};
pinsDialog.querySelector('.pin-head button').onclick=()=>pinsDialog.close();
pinsDialog.onclose=()=>{pinsRequest++;pinList.replaceChildren();};
const searchDialog=el('search'),searchForm=el('search-form'),searchInput=el('search-input');
const searchList=el('search-list'),searchStatus=el('search-status'),searchCount=el('search-count'),searchClear=el('search-clear');
const searchFiltersBox=el('search-filters'),searchJumpDateBtn=el('search-jump-date');
const jumpDateDialog=el('jumpDateDialog'),jumpDateGrid=el('jumpDateGrid'),jumpDateMonth=el('jumpDateMonth');
const jumpDatePrev=el('jumpDatePrev'),jumpDateNext=el('jumpDateNext'),jumpDateClose=el('jumpDateClose');
const jumpDateHint=el('jumpDateHint'),jumpDateStatus=el('jumpDateStatus'),jumpDateQuick=el('jumpDateQuick');
let searchController,searchTimer,searchNextCursor=null,searchMoreBtn=null,searchQuery='',searchFilter='all';
const searchRenderedIds=new Set();
const urlDetectRegex=/\b(?:(?:https?:\/\/|www\.)[^\s<>"\u0000-\u001f]+|(?:[a-z0-9][a-z0-9-]{0,62}\.)+(?:com|org|net|edu|gov|io|co|ph|me|app|dev|gg|be|tv|link|info|tech|xyz|uk|ca|au|jp|de)\b(?:[/?#][^\s<>"\u0000-\u001f]*)?)/i;
const searchFilterMeta={
 all:{label:'All',placeholder:'Search messages or files…',empty:'Type a word or choose a filter above.'},
 media:{label:'Photos & GIFs',placeholder:'Filter photos or captions…',empty:'No photos or GIFs matched.'},
 voice:{label:'Voice',placeholder:'Filter voice messages…',empty:'No voice messages found.'},
 links:{label:'Links',placeholder:'Filter links or domains…',empty:'No links found.'},
 files:{label:'Files',placeholder:'Filter filenames…',empty:'No files found.'}
};
function highlightText(container,text,needle){
 if(!needle){container.append(text);return;}
 const lower=text.toLowerCase(),term=needle.toLowerCase();
 let index=0,pos=term?lower.indexOf(term):-1;
 while(pos!==-1){
  if(pos>index)container.append(text.slice(index,pos));
  const mark=node('mark',text.slice(pos,pos+term.length));
  container.append(mark);
  index=pos+term.length;
  pos=lower.indexOf(term,index);
 }
 if(index<text.length)container.append(text.slice(index));
}
function searchKindGlyph(kind){
 if(kind==='voice')return chatGlyph('M9 3.5h6v10.5a3 3 0 0 1-6 0ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21');
 if(kind==='link')return chatGlyph('M10 14a4.5 4.5 0 0 1 0-6.4l2.2-2.2a4.5 4.5 0 0 1 6.4 6.4l-1.3 1.3M14 10a4.5 4.5 0 0 1 0 6.4l-2.2 2.2a4.5 4.5 0 0 1-6.4-6.4l1.3-1.3');
 if(kind==='file')return chatGlyph('M6.5 3.5H14l4.5 4.5V19a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5ZM14 3.5V8h4.5');
 return null;
}
function renderSearchCard(hit,needle){
 const card=node('div');card.className='pin-entry';
 const jump=action('',async()=>{
  searchStatus.textContent='Opening message…';
  try{
   await findMessage(hit.id,()=>searchDialog.open);
  }catch(error){searchStatus.textContent=error.message;}
 });
 jump.className='pin-jump';
 const copy=node('span'),byline=node('span'),snippet=node('span');
 const sender=displayName(hit.from);
 byline.append(node('strong',sender),node('time',clock(hit.at)));
 highlightText(snippet,hit.preview||'Attachment',needle);
 copy.append(byline,snippet);
 if(hit.photo){
  const photo=node('img');photo.loading='lazy';photo.alt='';photo.src=api+'file/'+hit.id;
  photo.onerror=()=>photo.remove();jump.append(photo);
 }else{
  const kindIcon=searchKindGlyph(hit.kind);
  const avatar=node('span');
  avatar.className='chat-search-avatar'+(kindIcon?' is-kind':'');
  avatar.setAttribute('aria-hidden','true');
  if(kindIcon)avatar.append(kindIcon);
  else avatar.textContent=(sender||'?').charAt(0).toUpperCase();
  jump.append(avatar);
 }
 jump.append(copy);card.append(jump);
 return card;
}
function updateSearchCount(hasMore){
 if(!searchCount)return;
 const count=searchList.children.length;
 if((!searchQuery&&searchFilter==='all')||!count){searchCount.hidden=true;searchCount.textContent='';return;}
 searchCount.hidden=false;
 searchCount.textContent=count+(hasMore?'+':'')+(count===1&&!hasMore?' match':' matches');
}
function classifyMessage(m){
 const files=m.photos||(m.file?[m.file]:[]);
 const isMedia=files.some(f=>f?.type?.startsWith('image/'));
 const isVoice=files.some(f=>f?.type?.startsWith('audio/'));
 const isFile=files.some(f=>f?.type&&!f.type.startsWith('image/')&&!f.type.startsWith('audio/'));
 const text=messageCopyText(m);
 const hasLink=Boolean(text&&urlDetectRegex.test(text));
 const kind=isMedia?'media':isVoice?'voice':isFile?'file':hasLink?'link':'text';
 const fallback=files.length>1?files.length+' photos':
  files[0]?.type==='image/gif'?'GIF':files[0]?.type?.startsWith('image/')?'Photo':
  files[0]?.type?.startsWith('audio/')?'Voice message':files[0]?.name||'Attachment';
 return {files,text,isMedia,isVoice,isFile,hasLink,kind,fallback};
}
function localSearchMatches(needle,filter='all'){
 const term=needle.toLowerCase(),hits=[];
 const loaded=[...items.values()].sort((a,b)=>(b.at||0)-(a.at||0));
 for(const m of loaded){
  if(m.deleted||m.system)continue;
  const info=classifyMessage(m);
  if(filter==='media'&&!info.isMedia)continue;
  if(filter==='voice'&&!info.isVoice)continue;
  if(filter==='links'&&!info.hasLink)continue;
  if(filter==='files'&&!info.isFile)continue;
  if(!term){
   hits.push({id:m.id,from:m.from,at:m.at,preview:(info.text||info.fallback).slice(0,140),photo:info.isMedia,kind:info.kind});
   continue;
  }
  const fileMatch=info.files.find(f=>f?.name&&f.name.toLowerCase().includes(term));
  const textMatches=info.text.toLowerCase().includes(term);
  if(textMatches||fileMatch){
   hits.push({
    id:m.id,from:m.from,at:m.at,
    preview:(textMatches?info.text:fileMatch.name).slice(0,140),
    photo:info.isMedia,kind:info.kind
   });
  }
 }
 return hits;
}
function syncSearchFilterUI(){
 if(searchFiltersBox){
  for(const btn of searchFiltersBox.querySelectorAll('button[data-filter]')){
   btn.setAttribute('aria-pressed',String(btn.dataset.filter===searchFilter));
  }
 }
 if(searchInput)searchInput.placeholder=searchFilterMeta[searchFilter]?.placeholder||'Search messages or files…';
}
function runLocalSearch(query){
 searchController?.abort();
 searchMoreBtn?.remove();searchMoreBtn=null;
 searchNextCursor=null;
 searchRenderedIds.clear();
 searchList.replaceChildren();
 const needle=query.trim();
 searchQuery=needle;
 if(searchClear)searchClear.hidden=!searchInput.value;
 if(!needle&&searchFilter==='all'){
  updateSearchCount(false);
  searchStatus.textContent=searchFilterMeta.all.empty;
  return 0;
 }
 const hits=localSearchMatches(needle,searchFilter);
 const cards=[];
 for(const hit of hits){
  if(searchRenderedIds.has(hit.id))continue;
  searchRenderedIds.add(hit.id);
  cards.push(renderSearchCard(hit,needle));
 }
 if(cards.length)searchList.append(...cards);
 updateSearchCount(Boolean(more));
 if(!more)searchStatus.textContent=cards.length?'':(needle?'No messages matched “'+needle+'”.':searchFilterMeta[searchFilter]?.empty||'No matches found.');
 else searchStatus.textContent=cards.length?'Checking earlier messages…':'Searching…';
 return cards.length;
}
async function runServerSearch(query,append=false){
 searchController?.abort();
 const needle=query.trim(),activeFilter=searchFilter;
 searchMoreBtn?.remove();searchMoreBtn=null;
 if(!needle&&activeFilter==='all')return;
 if(!append&&!more){
  updateSearchCount(false);
  searchStatus.textContent=searchList.children.length?'':(needle?'No messages matched “'+needle+'”.':searchFilterMeta[activeFilter]?.empty||'No matches found.');
  return;
 }
 const controller=searchController=new AbortController();
 if(append)searchStatus.textContent='Loading more matches…';
 try{
  const params=new URLSearchParams();
  if(needle)params.set('q',needle);
  if(activeFilter!=='all')params.set('filter',activeFilter);
  if(append&&searchNextCursor)params.set('before',searchNextCursor);
  const signal=AbortSignal.any?AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]):controller.signal;
  const page=await request('search?'+params,null,signal);
  if(controller.signal.aborted||!searchDialog.open||searchQuery!==needle||searchFilter!==activeFilter)return;
  const cards=[];
  for(const hit of page.results||[]){
   if(searchRenderedIds.has(hit.id))continue;
   searchRenderedIds.add(hit.id);
   cards.push(renderSearchCard(hit,needle));
  }
  if(cards.length)searchList.append(...cards);
  searchNextCursor=page.before||null;
  updateSearchCount(Boolean(searchNextCursor));
  searchStatus.textContent=searchList.children.length?'':(needle?'No messages matched “'+needle+'”.':searchFilterMeta[activeFilter]?.empty||'No matches found.');
  if(searchNextCursor){
   searchMoreBtn=action('Search earlier messages',()=>runServerSearch(needle,true));
   searchMoreBtn.className='chat-search-more';
   searchList.after(searchMoreBtn);
  }
 }catch(error){
  if(controller.signal.aborted)return;
  const note=searchList.children.length?'Could not search earlier messages.':(error.message||'Search unavailable.');
  searchStatus.replaceChildren(node('span',note),action('Try again',()=>runServerSearch(needle,append)));
 }
}
function triggerSearch(immediate=false){
 clearTimeout(searchTimer);
 const value=searchInput.value;
 runLocalSearch(value);
 if(!value.trim()&&searchFilter==='all')return;
 if(!more)return;
 if(immediate)void runServerSearch(value,false);
 else searchTimer=setTimeout(()=>void runServerSearch(value,false),180);
}
function openSearchDialog(){
 searchDialog.showModal();
 syncSearchFilterUI();
 searchInput.focus({preventScroll:true});
 const current=searchInput.value;
 if(searchClear)searchClear.hidden=!current;
 triggerSearch(true);
}
el('openSearch')?.addEventListener('click',openSearchDialog);
el('chatSearch')?.addEventListener('click',openSearchDialog);
el('search-back')?.addEventListener('click',()=>searchDialog.close());
searchClear?.addEventListener('click',()=>{
 clearTimeout(searchTimer);searchInput.value='';
 triggerSearch(true);searchInput.focus({preventScroll:true});
});
searchFiltersBox?.addEventListener('click',e=>{
 const btn=e.target.closest('button[data-filter]');
 if(!btn||btn.dataset.filter===searchFilter)return;
 searchFilter=btn.dataset.filter;
 syncSearchFilterUI();
 triggerSearch(true);
});
searchDialog?.addEventListener('close',()=>{
 clearTimeout(searchTimer);searchController?.abort();searchMoreBtn?.remove();searchMoreBtn=null;
});
searchForm?.addEventListener('submit',e=>{
 e.preventDefault();
 triggerSearch(true);
});
searchInput?.addEventListener('input',()=>triggerSearch(false));

/* Custom theme-adaptive Jump-to-Date dialog (zero native OS date popups) */
let jumpMonthDate=new Date(),jumpBounds=null,jumpBusy=false;
const jumpMonthNames=['January','February','March','April','May','June','July','August','September','October','November','December'];
function renderJumpDateCalendar(){
 if(!jumpDateGrid||!jumpDateMonth)return;
 const y=jumpMonthDate.getFullYear(),m=jumpMonthDate.getMonth();
 jumpDateMonth.textContent=jumpMonthNames[m]+' '+y;
 const today=new Date();today.setHours(0,0,0,0);
 const firstOfMonth=new Date(y,m,1);
 const startDay=firstOfMonth.getDay();
 const daysInMonth=new Date(y,m+1,0).getDate();
 const prevDays=new Date(y,m,0).getDate();
 const firstBound=jumpBounds?.firstAt?new Date(jumpBounds.firstAt):null;
 if(firstBound)firstBound.setHours(0,0,0,0);
 const cells=[];
 for(let i=0;i<42;i++){
  const dayNum=i-startDay+1;
  let cellDate,other=false;
  if(dayNum<=0){cellDate=new Date(y,m-1,prevDays+dayNum);other=true;}
  else if(dayNum>daysInMonth){cellDate=new Date(y,m+1,dayNum-daysInMonth);other=true;}
  else cellDate=new Date(y,m,dayNum);
  const btn=node('button',String(cellDate.getDate()));
  btn.type='button';
  btn.className='chat-date-day';
  if(other)btn.classList.add('is-other');
  if(cellDate.getTime()===today.getTime())btn.classList.add('is-today');
  const future=cellDate.getTime()>today.getTime();
  const tooEarly=firstBound&&cellDate.getTime()<firstBound.getTime();
  if(future||tooEarly)btn.disabled=true;
  btn.setAttribute('aria-label',cellDate.toLocaleDateString([],{weekday:'long',month:'long',day:'numeric',year:'numeric'}));
  btn.onclick=()=>void jumpToLocalDay(cellDate);
  cells.push(btn);
 }
 jumpDateGrid.replaceChildren(...cells);
 if(jumpDateNext)jumpDateNext.disabled=y>today.getFullYear()||(y===today.getFullYear()&&m>=today.getMonth());
 if(jumpDatePrev)jumpDatePrev.disabled=Boolean(firstBound&&(y<firstBound.getFullYear()||(y===firstBound.getFullYear()&&m<=firstBound.getMonth())));
}
async function jumpToLocalDay(dateObj){
 if(jumpBusy)return;
 jumpBusy=true;
 const dayStart=new Date(dateObj.getFullYear(),dateObj.getMonth(),dateObj.getDate(),0,0,0,0).getTime();
 const dayEnd=new Date(dateObj.getFullYear(),dateObj.getMonth(),dateObj.getDate()+1,0,0,0,0).getTime();
 if(jumpDateStatus)jumpDateStatus.textContent='Finding messages…';
 try{
  const hit=await request('jump-date?start='+dayStart+'&end='+dayEnd,null,AbortSignal.timeout(15000));
  if(!hit?.id){
   if(jumpDateStatus)jumpDateStatus.textContent='No messages in this conversation yet.';
   return;
  }
  if(jumpDateDialog?.open)jumpDateDialog.close();
  await findMessage(hit.id);
  const label=new Date(hit.at).toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'});
  notifyToast(hit.exact?('Jumped to '+label):('Nearest message · '+label));
 }catch(error){
  if(jumpDateStatus)jumpDateStatus.textContent=error.message||'Could not jump to that date.';
 }finally{jumpBusy=false;}
}
async function openJumpDateDialog(){
 if(!jumpDateDialog)return;
 jumpMonthDate=new Date();jumpMonthDate.setDate(1);
 if(jumpDateStatus)jumpDateStatus.textContent='';
 if(jumpDateHint)jumpDateHint.textContent='Pick a day in your chat';
 const firstBtn=jumpDateQuick?.querySelector('[data-quick="first"]');
 if(firstBtn)firstBtn.hidden=true;
 renderJumpDateCalendar();
 jumpDateDialog.showModal();
 try{
  const bounds=await request('jump-date?bounds=1',null,AbortSignal.timeout(10000));
  if(!jumpDateDialog.open)return;
  jumpBounds=bounds;
  if(bounds?.firstAt){
   const since=new Date(bounds.firstAt).toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'});
   if(jumpDateHint)jumpDateHint.textContent='Messages since '+since;
   if(firstBtn)firstBtn.hidden=false;
  }
  renderJumpDateCalendar();
 }catch{}
}
searchJumpDateBtn?.addEventListener('click',openJumpDateDialog);
jumpDateClose?.addEventListener('click',()=>jumpDateDialog?.close());
jumpDateDialog?.addEventListener('click',e=>{if(e.target===jumpDateDialog)jumpDateDialog.close();});
jumpDatePrev?.addEventListener('click',()=>{jumpMonthDate=new Date(jumpMonthDate.getFullYear(),jumpMonthDate.getMonth()-1,1);renderJumpDateCalendar();});
jumpDateNext?.addEventListener('click',()=>{jumpMonthDate=new Date(jumpMonthDate.getFullYear(),jumpMonthDate.getMonth()+1,1);renderJumpDateCalendar();});
jumpDateQuick?.addEventListener('click',e=>{
 const btn=e.target.closest('button[data-quick]');
 if(!btn)return;
 const q=btn.dataset.quick;
 const d=new Date();
 if(q==='yesterday')d.setDate(d.getDate()-1);
 else if(q==='week')d.setDate(d.getDate()-7);
 else if(q==='first'&&jumpBounds?.firstAt){void jumpToLocalDay(new Date(jumpBounds.firstAt));return;}
 void jumpToLocalDay(d);
});
async function findMessage(messageId,active=()=>true){
 if(!/^[a-f0-9]{32}$/.test(messageId))return;
 while(live&&more&&!items.has(messageId)&&active()){
  const before=oldestPageId;
  if(!before)break;
  await refresh(before);
  if(before===oldestPageId)break;
 }
 if(!active())return;
 if(!items.has(messageId)||items.get(messageId).deleted)throw Error('This message is no longer available.');
 if(pinsDialog.open)pinsDialog.close();
 if(searchDialog?.open)searchDialog.close();
 if(el('options').open)el('options').close();
 requestAnimationFrame(()=>jumpToQuote(messageId));
}
window.__hjFindMessage=messageId=>findMessage(messageId).catch(error=>notify(error.message));
// Generate rich local link cards safely. Reading a conversation never contacts a linked site.
function describeLink(url){
 const host=url.hostname.replace(/^www\./i,'').toLowerCase();
 const parts=url.pathname.split('/').filter(Boolean).map(p=>{try{return decodeURIComponent(p);}catch{return p;}});
 const clean=s=>(s||'').replace(/[-_+]+/g,' ').replace(/\.[a-z]{2,5}$/i,'').trim().slice(0,88);
 if(host==='maps.app.goo.gl'||host==='maps.apple.com'||host==='waze.com'||/(^|\.)maps\.google\./.test(host)||(host.includes('google.')&&parts[0]==='maps')){
  const place=url.searchParams.get('q')||url.searchParams.get('query')||(parts[0]==='maps'&&parts[1]==='place'?parts[2]:parts[1]==='place'?parts[2]:'');
  return {service:'Maps',host,title:clean(place)||'Open location in Maps',icon:'M12 21c-4.2-3.5-7-6.8-7-10.5a7 7 0 1 1 14 0C19 14.2 16.2 17.5 12 21Zm0-8.2a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6Z'};
 }
 if(host==='youtu.be'||host==='youtube.com'||host==='m.youtube.com'||host==='music.youtube.com'){
  const isMusic=host==='music.youtube.com';
  const kind=parts[0]==='shorts'?'YouTube Short':parts[0]==='playlist'||url.searchParams.has('list')?'YouTube Playlist':isMusic?'Listen on YouTube Music':'Watch on YouTube';
  return {service:isMusic?'YouTube Music':'YouTube',host,title:kind,icon:'M8 6.2a1 1 0 0 1 1.5-.86l9.2 5.8a1 1 0 0 1 0 1.72l-9.2 5.8A1 1 0 0 1 8 17.8Z'};
 }
 if(host==='open.spotify.com'||host==='spotify.link'||host==='spotify.com'){
  const kindMap={track:'Spotify Track',playlist:'Spotify Playlist',album:'Spotify Album',artist:'Spotify Artist',episode:'Spotify Episode'};
  const kind=kindMap[parts[0]]||'Listen on Spotify';
  return {service:'Spotify',host,title:kind,icon:'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM8 10.2c2.6-.9 5.9-.7 8.4.7M8.8 13.2c2.1-.6 4.7-.5 6.8.6M9.5 16c1.5-.4 3.4-.3 4.9.4'};
 }
 if(host.endsWith('tiktok.com')){
  const handle=parts.find(p=>p.startsWith('@'));
  return {service:'TikTok',host,title:handle?('Video by '+handle):'Watch on TikTok',icon:'M14 4v10.5a3.5 3.5 0 1 1-2.5-3.35V6.5c2.2 1.7 4.2 2.2 6.5 2.2'};
 }
 if(host==='instagram.com'||host==='instagr.am'){
  const kind=parts[0]==='reel'||parts[0]==='reels'?'Instagram Reel':parts[0]==='p'?'Instagram Post':parts[0]==='stories'?'Instagram Story':parts[0]?'@'+parts[0]:'Open on Instagram';
  return {service:'Instagram',host,title:kind,icon:'M7 3.5h10A3.5 3.5 0 0 1 20.5 7v10a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17V7A3.5 3.5 0 0 1 7 3.5ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm1.4-4.6h.01'};
 }
 if(host==='x.com'||host==='twitter.com'){
  const who=parts[0]&&!['i','home','search','explore'].includes(parts[0])?'@'+parts[0]:'';
  return {service:'X',host,title:who?(parts[1]==='status'?'Post by '+who:who):'View on X',icon:'M5 5l14 14M19 5 5 19'};
 }
 if(host==='github.com'){
  const repo=parts.length>=2?(parts[0]+' / '+parts[1]):parts[0]||'Open on GitHub';
  return {service:'GitHub',host,title:repo.slice(0,88),icon:'m8.5 8-4.5 4 4.5 4M15.5 8l4.5 4-4.5 4M13.5 5.5l-3 13'};
 }
 const title=clean(parts.slice(-2).join(' / '));
 return {service:host,host,title:title||'Visit website',icon:'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM3.8 12h16.4M12 3.5c2.5 2.3 3.8 5.2 3.8 8.5s-1.3 6.2-3.8 8.5c-2.5-2.3-3.8-5.2-3.8-8.5s1.3-6.2 3.8-8.5Z'};
}
function appendTextWithMentions(paragraph,segment,article,message){
 if(!segment)return;
 const isGroup=latest?.convType==='group';
 if(!isGroup||!segment.includes('@')){paragraph.append(segment);return;}
 const members=new Set((latest?.members||[]).map(m=>String(m).toLowerCase()));
 const explicit=new Set((message?.mentions||[]).map(m=>String(m).toLowerCase()));
 let last=0;
 const re=/(^|[^\w.@])@([a-z0-9._-]{2,24})\b/gi;
 for(const m of segment.matchAll(re)){
  const prefix=m[1]||'';
  const handle=m[2].toLowerCase();
  const isAll=handle==='everyone'||handle==='all';
  if(!isAll&&!members.has(handle)&&!explicit.has(handle))continue;
  const start=m.index+prefix.length;
  if(start>last)paragraph.append(segment.slice(last,start));
  const isMe=isAll||(user&&handle===user.toLowerCase());
  const chip=node(isAll?'span':'button','@'+(isAll?'everyone':displayName(handle)));
  if(!isAll){
   chip.type='button';
   chip.onclick=e=>{e.stopPropagation();window.__haruOpenUserProfile?.(handle);};
  }
  chip.className='haru-mention'+(isMe?' is-me':'')+(isAll?' is-all':'');
  chip.dataset.mention=handle;
  if(isMe&&article)article.classList.add('has-mention-me');
  paragraph.append(chip);
  last=start+1+m[2].length;
 }
 if(last<segment.length)paragraph.append(segment.slice(last));
}
function isEmojiOnlyText(str){
 const s=String(str||'').trim();
 if(!s||s.length>24||/[a-zA-Z0-9]/.test(s))return false;
 const segs=Intl.Segmenter
  ?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(s)].map(x=>x.segment).filter(x=>!/^\s+$/.test(x))
  :[...s].filter(x=>!/^\s+$/.test(x));
 if(!segs.length||segs.length>3)return false;
 return segs.every(g=>/\p{Extended_Pictographic}/u.test(g));
}
function linkedText(article,text,message){
 const paragraph=node('p');
 let cursor=0,preview;
 for(const match of text.matchAll(/\b(?:(?:https?:\/\/|www\.)[^\s<>"\u0000-\u001f]+|(?:[a-z0-9][a-z0-9-]{0,62}\.)+(?:com|org|net|edu|gov|io|co|ph|me|app|dev|gg|be|tv|link|info|tech|xyz|uk|ca|au|jp|de)\b(?:[/?#][^\s<>"\u0000-\u001f]*)?)/gi)){
  if(match.index&&/[@:/.\w-]/.test(text[match.index-1]))continue;
  let label=match[0].replace(/[.,;:!?'"\]\u2019\u201d]+$/u,'');
  while(label.endsWith(')')&&label.split(')').length>label.split('(').length)label=label.slice(0,-1);
  let url;
  try{url=new URL(/^https?:/i.test(label)?label:'https://'+label);}catch{continue;}
  if(!['https:','http:'].includes(url.protocol)||!url.hostname||url.username||url.password)continue;
  const link=node('a',label);
  link.href=url.href;link.rel='noopener noreferrer';link.className='chat-url';
  if(!window.HJApp)link.target='_blank';
  appendTextWithMentions(paragraph,text.slice(cursor,match.index),article,message);
  paragraph.append(link);
  cursor=match.index+label.length;
  if(preview)continue;
  const meta=describeLink(url);
  preview=link.cloneNode(false);preview.className='chat-link-card';
  const badge=node('span');badge.className='chat-link-badge';badge.setAttribute('aria-hidden','true');
  badge.append(chatGlyph(meta.icon));
  const info=node('span');info.className='chat-link-copy';
  const eyebrow=meta.service!==meta.host?(meta.service+' · '+meta.host):meta.host;
  info.append(node('strong',meta.title),node('span',eyebrow));
  const ext=chatGlyph('M9 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M10 14 21 3m-8 0h8v8');
  ext.classList.add('chat-link-ext');
  preview.append(badge,info,ext);
 }
 appendTextWithMentions(paragraph,text.slice(cursor),article,message);
 article.append(paragraph);
 if(preview)article.append(preview);
 return paragraph;
}
const chatPhonePath='M4 4h3.5L10 9l-2.4 2.1a15 15 0 0 0 5.3 5.3L15 14l5 2.5V20a2 2 0 0 1-2.2 2A18 18 0 0 1 2 6.2 2 2 0 0 1 4 4Z';
function callDuration(seconds){
 const total=Math.max(0,Math.floor(seconds||0));
 const hours=Math.floor(total/3600),minutes=Math.floor(total/60)%60,secs=total%60;
 if(hours)return hours+'h '+String(minutes).padStart(2,'0')+'m';
 if(minutes)return minutes+'m'+(secs?' '+secs+'s':'');
 return secs+'s';
}
function callCard(message){
 const {outcome,seconds,video,cancelled,groupVoice,participants}=message.call;
 const outgoing=message.from===user;
 const missed=!groupVoice&&outcome==='missed'&&!outgoing;
 const state=groupVoice?'group':missed?'missed':outcome==='missed'?'cancelled':outcome==='declined'?'declined':outcome==='completed'?'completed':'failed';
 const kind=groupVoice?'Group voice':(video?'Video call':'Voice call');
 const title=groupVoice?'Group voice':missed?'Missed '+kind.toLowerCase():outcome==='missed'?(cancelled?'Call cancelled':'No answer'):
   outcome==='declined'?'Call declined':outcome==='completed'?kind:'Call failed';
 const card=node('div'),mark=node('span'),copy=node('div');
 card.className='chat-call-card';
 card.dataset.outcome=outcome;
 card.dataset.state=state;
 card.dataset.dir=outgoing?'out':'in';
 card.classList.toggle('chat-missed',missed);
 mark.className='chat-call-mark';
 const missedGlyph=chatPhonePath+'M15.5 4.5l5 5M20.5 4.5l-5 5';
 const outGlyph=chatPhonePath+'M14.5 9.5l5.5-5.5m-4.5 0H20v4.5';
 const inGlyph=chatPhonePath+'M20 4l-5.5 5.5m0-4.5v4.5H19';
 const groupGlyph='M4 10v4h3.5l4.5 4V6L7.5 10H4Zm12.2-1.2a4.6 4.6 0 0 1 0 6.4m2.6-9a8.2 8.2 0 0 1 0 11.6';
 const videoGlyph='M3 6.5h11a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H3A1.5 1.5 0 0 1 1.5 16V8A1.5 1.5 0 0 1 3 6.5ZM15.5 10.2l6-3.2v10l-6-3.2';
 const iconPath=groupVoice?groupGlyph:video?videoGlyph:missed?missedGlyph:(outgoing?outGlyph:inGlyph);
 mark.append(chatGlyph(iconPath));
 copy.className='chat-call-copy';
 const when=node('time',new Date(message.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}));
 when.dateTime=new Date(message.at).toISOString();
 const detail=node('span');
 detail.className='chat-call-meta';
 if(outcome==='completed'){
  const dur=callDuration(seconds);
  const stat=node('span',groupVoice&&participants?(participants+' joined · '+dur):dur);
  stat.className='chat-call-stat';
  detail.append(stat);
 }
 detail.append(when);
 const direction=node('span',groupVoice?'Group voice session ':outgoing?'Outgoing call to ':'Incoming call from ');
 direction.className='chat-call-direction';
 direction.append(chatName(peer||message.from),' ');
 copy.append(direction,node('strong',title),detail);
 card.append(mark,copy);
 const button=action('',()=>{
  const launch=el('call');
  if(!el('call-strip').hidden){el('call-strip').querySelector('[data-strip="expand"]').click();return;}
  if(launch.hidden||launch.disabled){notify('Voice is unavailable right now.');return;}
  launch.click();
 });
 const pillAction=missed||groupVoice;
 button.className='chat-redial'+(pillAction?' is-pill':'');
 button.setAttribute('aria-label',groupVoice?'Join voice room':missed?'Call back':'Call again');
 button.append(chatGlyph(groupVoice?'M4 10v4h3.5l4.5 4V6L7.5 10H4Zm12.2-1.2a4.6 4.6 0 0 1 0 6.4':chatPhonePath));
 if(missed)button.append(node('span','Call back'));
 else if(groupVoice)button.append(node('span','Join'));
 card.append(button);
 return card;
}
async function resizePhoto(file){
 if(file.type!=='image/jpeg'||file.size<=700000)return file;
 try{
  const image=await createImageBitmap(file);
  const canvas=document.createElement('canvas');
  try{
   const scale=Math.min(1,2048/Math.max(image.width,image.height));
   canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
   canvas.getContext('2d',{alpha:false}).drawImage(image,0,0,canvas.width,canvas.height);
  }finally{image.close();}
  const smaller=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.86));
  if(smaller&&smaller.size<file.size)return new File([smaller],file.name,{type:'image/jpeg'});
 }catch{/* Keep the original when compression is unavailable. */}
 return file;
}
async function prepareFile(original){
  const attachment=await resizePhoto(original);
  if(attachment.size>6*1024*1024)throw Error('Choose a file up to 6 MB.');
  const reader=new FileReader();
  return new Promise((resolve,reject)=>{
    reader.onload=()=>resolve({data:reader.result.split(',')[1],type:attachment.type.split(';')[0],name:attachment.name,...voiceMetadata.get(original)});
    reader.onerror=()=>reject(reader.error);
    reader.onabort=()=>reject(new Error('Attachment changed. Select the file again.'));
    reader.readAsDataURL(attachment);
  });
}
function setAttachments(files,append=false){
 if(editing)return;
 const current=append?attachments:[];
 if(!files.length)return;
 const next=[...current.map(entry=>entry.file),...files];
 if(next.length>12){notify('Select up to 12 photos per message.');return;}
 if(next.length>1&&!next.every(file=>file.type.startsWith('image/'))){notify('Only photos can be grouped. Send other files separately.');return;}
 if(next.some(file=>file.size>(file.type==='image/jpeg'?32:6)*1024*1024)){
  notify('Select smaller attachments.');return;
 }
 attachments=[...current,...files.map(file=>({file}))];draft();return true;
}
function setFile(file){if(file)setAttachments([file]);}
function removeAttachment(index){attachments.splice(index,1);draft();}
function beginReply(messageId){
 if(editing)return;
 const message=items.get(messageId);
 if(!message||message.deleted)return;
 reply=messageId;replyDraftFallback=buildReplyFallback(messageId);saveComposerDraft();draft();el('text').focus();
}
function canEdit(message){
 return Boolean(user)&&message.from===user&&!message.deleted&&!message.call
  &&message.text.trim()&&!message.text.includes('[HJ-ALARM ');
}
function beginEdit(messageId){
 const message=items.get(messageId);
 if(!message||!canEdit(message)||editing||recorder?.state==='recording'||el('voice').disabled)return;
 const field=el('text'),send=el('send');
 editing={messageId,original:message.text,draft:field.value,sendLabel:send.getAttribute('aria-label'),title:send.title};
 el('compose').dataset.editing='';
 el('editControls').hidden=false;
 el('editStatus').textContent='';
 field.value=message.text;
 send.setAttribute('aria-label','Save edit');send.title='Save edit';
 field.focus();field.setSelectionRange(field.value.length,field.value.length);
}
function finishEdit(){
 const field=el('text'),send=el('send');
 field.value=editing.draft;
 field.readOnly=false;
 if(editing.sendLabel===null)send.removeAttribute('aria-label');
 else send.setAttribute('aria-label',editing.sendLabel);
 send.title=editing.title;
 send.disabled=false;el('cancelEdit').disabled=false;
 editing=undefined;
 delete el('compose').dataset.editing;
 el('editControls').hidden=true;
 draft();
}
async function saveEdit(){
 if(editing.saving)return;
 const field=el('text'),text=field.value.trim(),status=el('editStatus');
 if(!text){status.textContent='Enter a message before saving.';return;}
 editing.saving=true;
 field.readOnly=true;el('send').disabled=true;el('cancelEdit').disabled=true;
 status.textContent='Saving…';
 try{
  await request('edit',{id:editing.messageId,text,original:editing.original},AbortSignal.timeout(15000));
 }catch(error){
  editing.saving=false;
  field.readOnly=false;el('send').disabled=false;el('cancelEdit').disabled=false;
  status.textContent=error.message;
  return;
 }
 finishEdit();
 refresh().catch(()=>{});
}
el('cancelEdit').onclick=finishEdit;
const deleteDialog=el('deleteConfirm'),deletePreview=el('deleteConfirmPreview'),deleteCancel=el('deleteConfirmCancel'),deleteOk=el('deleteConfirmOk');
let deleteResolve=null;
function confirmDeleteMessage(message){
 if(!deleteDialog)return Promise.resolve(window.confirm('Delete this message for both of you?'));
 if(deleteResolve){deleteResolve(false);deleteResolve=null;}
 const snippet=(message?.text||'').replace(/\[HJ-ALARM [a-f0-9]{32} \d{13}\](?: Reason: [^\r\n]{1,120})?/g,'').trim()
  ||(message?.photos?.length?message.photos.length+' photos':message?.file?.type==='image/gif'?'GIF':message?.file?.type?.startsWith('image/')?'Photo':message?.file?.name||'');
 if(deletePreview){
  deletePreview.textContent=snippet.slice(0,120);
  deletePreview.hidden=!snippet;
 }
 return new Promise(resolve=>{
  deleteResolve=resolve;
  deleteDialog.showModal();
 });
}
function finishDeleteConfirm(confirmed){
 const resolve=deleteResolve;
 deleteResolve=null;
 if(deleteDialog?.open)deleteDialog.close();
 resolve?.(confirmed);
}
deleteCancel?.addEventListener('click',()=>finishDeleteConfirm(false));
deleteOk?.addEventListener('click',()=>finishDeleteConfirm(true));
deleteDialog?.addEventListener('cancel',e=>{e.preventDefault();finishDeleteConfirm(false);});
deleteDialog?.addEventListener('click',e=>{if(e.target===deleteDialog)finishDeleteConfirm(false);});
let unreadAnchorId=null;
let unreadCaptured=false;
const originalDialog=el('originalMessage');
function showOriginalMessage(message){
 const current=items.get(message.id);
 if(!current?.originalText||current.deleted)return;
 const name=displayName(current.from);
 originalDialog.querySelector('.chat-original-author').textContent=name;
 originalDialog.querySelector('.chat-original-avatar span').textContent=name.charAt(0);
 const image=originalDialog.querySelector('img');
 const avatar=latest?.profiles?.[current.from];
 image.hidden=true;
 if(/^[a-f0-9]{32}$/.test(avatar||'')){
  image.onload=()=>{image.hidden=false;};image.onerror=()=>{image.hidden=true;};
  image.src=api+'profile/'+current.from+'?v='+avatar;
  if(image.complete&&image.naturalWidth)image.hidden=false;
 }else image.removeAttribute('src');
 originalDialog.querySelector('.chat-original-text').textContent=current.originalText;
 originalDialog.querySelector('.chat-edit-version h3').textContent=current.originalWasEdited?'Earlier version':'Original';
 originalDialog.querySelector('.chat-edit-current p').textContent=current.text;
 originalDialog.showModal();
}
const defaultQuickEmoji='❤️';
let quickEmoji=defaultQuickEmoji;
try{
 const savedQuick=localStorage.getItem('hj-chat-quick-emoji-v1');
 if(savedQuick&&savedQuick.length<=24)quickEmoji=savedQuick;
}catch{}
function applyQuickEmoji(next){
 const value=typeof next==='string'&&next.trim()&&next.length<=24?next.trim():defaultQuickEmoji;
 if(quickEmoji===value)return;
 quickEmoji=value;
 try{localStorage.setItem('hj-chat-quick-emoji-v1',quickEmoji);}catch{}
 if(latest)latest.quickEmoji=quickEmoji;
 document.dispatchEvent(new CustomEvent('hj:quick-emoji',{detail:quickEmoji}));
}
window.__hjQuickEmoji={
 defaultEmoji:defaultQuickEmoji,
 get:()=>quickEmoji,
 async set(emoji){
  const target=emoji===defaultQuickEmoji?defaultQuickEmoji:emoji;
  const res=await request('quick-emoji',target===defaultQuickEmoji?{reset:true}:{emoji:target},AbortSignal.timeout(12000));
  applyQuickEmoji(res.quickEmoji||target);
  return res;
 }
};
const defaultReactionList=['❤️','🥹','😂','😢','😭','🫶'];
const reactionNameMap=new Map([['❤️','heart'],['🥹','touched'],['😂','laugh'],['👍','thumbs up'],['😢','tearful'],['😭','loudly crying'],['✨','sparkles'],['🫶','heart hands'],['🔥','fire'],['💋','kiss'],['🌷','tulip'],['🎉','celebrate']]);
function loadReactionChoices(){
 try{
  const parsed=JSON.parse(localStorage.getItem('hj-chat-reactions-v1')||'null');
  if(Array.isArray(parsed)&&parsed.length===6&&new Set(parsed).size===6&&parsed.every(v=>typeof v==='string'&&v.trim()&&v.length<=24)){
   return parsed.map(v=>[v,reactionNameMap.get(v)||v]);
  }
 }catch{}
 return defaultReactionList.map(v=>[v,reactionNameMap.get(v)||v]);
}
let reactionChoices=loadReactionChoices();
function rebuildMessageMenus(){
 for(const article of el('messages').querySelectorAll('article')){
  const m=items.get(article.dataset.id);
  const menu=article.querySelector(':scope > details');
  if(!m||m.deleted||m.system||!menu)continue;
  const anchor=menu.querySelector('[data-pin-action]')||menu.querySelector('summary');
  for(const oldBtn of menu.querySelectorAll('[data-reaction]'))oldBtn.remove();
  let insertAfter=anchor;
  for(const [emoji,name] of reactionChoices){
   const reaction=action(emoji,()=>toggleReaction(m.id,emoji));
   reaction.dataset.reaction=emoji;reaction.dataset.reactionName=name;
   insertAfter.after(reaction);insertAfter=reaction;
  }
  updateMessageMenu(menu,m);
 }
}
window.__hjReactionBar={
 defaults:defaultReactionList.slice(),
 get:()=>reactionChoices.map(([emoji])=>emoji),
 set(list){
  if(!Array.isArray(list)||list.length!==6||new Set(list).size!==6||list.some(v=>typeof v!=='string'||!v.trim()||v.length>24))return false;
  reactionChoices=list.map(v=>[v,reactionNameMap.get(v)||v]);
  try{localStorage.setItem('hj-chat-reactions-v1',JSON.stringify(list));}catch{}
  rebuildMessageMenus();
  document.dispatchEvent(new CustomEvent('hj:reaction-bar',{detail:list.slice()}));
  return true;
 },
 reset(){return this.set(defaultReactionList.slice());},
 react:(messageId,emoji)=>toggleReaction(messageId,emoji)
};
function reactionFor(message){
 return pendingReactions.get(message.id)?.desired??message.reactions[user]??'';
}
function toggleReaction(messageId,emoji){
 const message=items.get(messageId);
 if(!message||message.deleted||!user)return;
 const desired=emoji===reactionFor(message)?'':emoji;
 const pending=pendingReactions.get(messageId)||{sending:false};
 pending.desired=desired;pending.ack=null;
 pendingReactions.set(messageId,pending);
 if(desired){
  const row=el('messages').querySelector('article[data-id="'+CSS.escape(messageId)+'"]');
  if(row)spawnReactionBurst(row,desired);
 }
 render(false,new Set([messageId]));
 if(!pending.sending)void sendReaction(messageId,pending);
}
window.__hjDoubleTapReact=article=>{
 const msgId=article?.dataset?.id;
 if(!msgId)return false;
 const message=items.get(msgId);
 if(!message||message.deleted||message.system||!user)return false;
 toggleReaction(msgId,quickEmoji||defaultQuickEmoji);
 return true;
};
async function sendReaction(messageId,pending){
 pending.sending=true;
 const changed=new Set([messageId]);
 try{
  while(live&&pendingReactions.get(messageId)===pending){
   const emoji=pending.desired;
   const result=await request('react',{id:messageId,emoji},AbortSignal.timeout(12000));
   if(pendingReactions.get(messageId)!==pending)return;
   if(pending.desired!==emoji)continue;
   pending.ack=result;
   if(!result.epoch)await refresh();
   if(!result.epoch||feedEpoch===result.epoch&&version>=result.version){
    pendingReactions.delete(messageId);
    render(false,changed);
   }
   break;
  }
 }catch(error){
  if(pendingReactions.get(messageId)!==pending)return;
  pendingReactions.delete(messageId);
  if(!live)return;
  render(false,changed);
  notify(error.message||'Could not update the reaction.');
  refresh().catch(()=>{});
 }finally{pending.sending=false;}
}
function updateMessageMenu(menu,message){
 const emojis=Object.values(message.reactions).filter(Boolean).join(' ');
 const status=message.from===user?(message.read?'Read':message.delivered?'Delivered':'Sent'):'';
 const summary=menu.querySelector('summary');
 summary.textContent=[emojis,status,'Options'].filter(Boolean).join(' · ');
 summary.setAttribute('aria-label',[status,emojis,'Message options'].filter(Boolean).join(', '));
 for(const reaction of menu.querySelectorAll('[data-reaction]')){
  const selected=message.reactions[user]===reaction.dataset.reaction;
  reaction.setAttribute('aria-label',(selected?'Remove ':'React with ')+reaction.dataset.reactionName);
  reaction.setAttribute('aria-pressed',String(selected));
 }
 const legacy=menu.querySelector('[data-legacy-reaction]');
 const current=message.reactions[user];
 const legacyReaction=Boolean(current)&&!reactionChoices.some(([emoji])=>emoji===current);
 if(legacyReaction&&!legacy){
  const remove=action('Remove reaction',()=>{
   const entry=items.get(message.id);
   const emoji=entry&&reactionFor(entry);
   if(emoji&&!reactionChoices.some(([choice])=>choice===emoji))toggleReaction(message.id,emoji);
  });
  remove.dataset.legacyReaction='';
  menu.append(remove);
 }else if(!legacyReaction)legacy?.remove();
}
const visibleRows=new Set();let readTimer,reading=false;
let bubbleVisible,lastBadgeThrough=-1;
function canReadChat(){
 return !document.hidden&&bubbleVisible!==false;
}
function syncBubbleBadge(feed){
 const targetKey=window.__haruConvId||peer;
 if(!canReadChat()||feed?.unread!==0||!targetKey||!window.HJApp)return;
 const through=feed.latestMessageAt||0;
 if(through<=lastBadgeThrough)return;
 lastBadgeThrough=through;
 window.HJApp.postMessage(JSON.stringify({id:'badge-'+id(),type:'chatBubbleRead',peer:targetKey,through}));
}
window.__hjSetBubbleVisible=visible=>{
 bubbleVisible=visible;
 if(visible){
  lastBadgeThrough=-1;
  window.__haruResumeConnection?.();
 }
};
function recordRead(){
 clearTimeout(readTimer);if(!live||!canReadChat()||!user)return;
 readTimer=setTimeout(async ()=>{
  if(reading||!live||!canReadChat()||!user)return;
  const ids=[...visibleRows].filter(n=>n.isConnected).map(n=>n.dataset.id).filter(id=>{
   const m=items.get(id);return m&&m.from!==user&&!(m.readBy?.[user])&&!m.deleted&&!m.system;
  }).slice(0,80);
  const catchUp=(isNearBottom()||(latest?.unread||0)>0)&&Boolean(latest?.latestMessageAt);
  const upTo=catchUp?latest.latestMessageAt:0;
  if(!ids.length&&!(upTo&&(latest?.unread||0)>0))return;
  reading=true;
  try{
   const body={ids,read:true,...(upTo?{upTo}:{})};
   const receipt=await request('receipt',body);
   if(latest&&typeof receipt?.unread==='number'){
    latest.unread=receipt.unread;
    document.dispatchEvent(new CustomEvent('haru:room-feed',{detail:{convId:window.__haruConvId,unread:receipt.unread}}));
   }
   syncBubbleBadge(receipt);
   for(const id of ids)pendingDeliveries.delete(id);
  }catch{/* A later refresh retries the receipt. */}
  finally{reading=false;sendDeliveries();}
 },110);
}
const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting)visibleRows.add(entry.target);else visibleRows.delete(entry.target);}recordRead();},{root:historyBox,threshold:0.2});
function messageState(stored){
 const pending=pendingReactions.get(stored.id);
 const m=pending&&!stored.deleted?{...stored,reactions:{...stored.reactions,[user]:pending.desired}}:stored;
 const source=items.get(m.reply);
 const replyContent=source?[source.deleted,source.text,source.file,source.photos?.length]:m.replyPreview;
 const fingerprint=JSON.stringify([{...m,read:m.from===user?m.read:null,delivered:m.from===user?m.delivered:null},replyContent]);
 const content=JSON.stringify([m.at,m.from,m.deleted,m.reply,m.text,m.heartSize,m.editedAt,m.originalText,m.file,m.photos,m.call,m.system,m.planner,source?.deleted,replyContent]);
 return {m,fingerprint,content};
}
function applyMessageBursts(){
 const children=[...el('messages').children];
 for(const child of children){
  const article=child.tagName==='ARTICLE'?child:child.querySelector(':scope > article');
  if(!article)continue;
  delete article.dataset.burstPrev;delete article.dataset.burstNext;
  delete article.dataset.hideAvatar;delete article.dataset.hideAuthor;
 }
 let prevEl=null,prevRec=null,prevDay='';
 let authorSender='',authorDay='',authorRun=0;
 for(const child of children){
  const article=child.tagName==='ARTICLE'?child:child.querySelector(':scope > article');
  if(!article||article.classList.contains('chat-call-entry')||article.classList.contains('chat-system-entry')||article.classList.contains('hj-alarm-only')){
   prevEl=null;prevRec=null;prevDay='';
   authorSender='';authorDay='';authorRun=0;
   continue;
  }
  const rec=items.get(article.dataset.id);
  if(!rec||rec.deleted||rec.call||rec.system){
   prevEl=null;prevRec=null;prevDay='';
   authorSender='';authorDay='';authorRun=0;
   continue;
  }
  const day=new Date(rec.at).toDateString();
  const hasDayBreak=child.hasAttribute('data-hj-day')||article.hasAttribute('data-hj-day');
  if(!hasDayBreak&&rec.from===authorSender&&day===authorDay&&authorRun<5){
   authorRun++;
   article.dataset.hideAuthor='';
  }else{
   authorSender=rec.from;authorDay=day;authorRun=1;
  }
  if(child.tagName!=='ARTICLE'){prevEl=null;prevRec=null;prevDay='';continue;}
  const reactionsMap=pendingReactions.has(rec.id)?{...rec.reactions,[user]:pendingReactions.get(rec.id).desired}:(rec.reactions||{});
  const hasReactions=Object.values(reactionsMap).some(Boolean);
  if(prevEl&&prevRec&&prevRec.from===rec.from&&day===prevDay&&rec.at-prevRec.at>=0&&rec.at-prevRec.at<=120000
     &&!prevRec.editedAt&&!hasReactions&&!hasDayBreak){
   prevEl.dataset.burstNext='';
   prevEl.dataset.hideAvatar='';
   child.dataset.burstPrev='';
  }
  prevEl=child;prevRec=rec;prevDay=day;
 }
}
function updateMeta(row,{m,fingerprint,content}){
 if(!row)return false;
 if(row._state===fingerprint)return true;
 if(m.deleted||row._content!==content||window.HJApp&&!window.__hjLiveMessageMeta)return false;
 row._state=fingerprint;
 updateMessageMenu(row.querySelector(':scope > details'),m);
 row.dispatchEvent(new Event('hj:message-meta',{bubbles:true}));
 applyMessageBursts();
 return true;
}
function render(keepPosition=false,changedIds){
  // A reaction or receipt can be painted without measuring or reordering the history.
  if(!keepPosition&&changedIds?.size===1){
    const [id]=changedIds,stored=items.get(id);
    const row=el('messages').querySelector('article[data-id="'+CSS.escape(id)+'"]');
    if(row&&stored&&!stored.deleted&&updateMeta(row,messageState(stored)))return;
  }
  const atBottom=isNearBottom(),oldHeight=historyBox.scrollHeight;
  const messages=el('messages'),prior=new Map([...messages.querySelectorAll('article')].map(n=>[n.dataset.id,n]));
  const ordered=[...items.values()].sort((a,b)=>a.at-b.at);
  if(!ordered.length){if(!messages.children.length)messages.append(node('p','Your conversation starts here.'));return;}
  messages.querySelector(':scope > p')?.remove();let position=0;
  for(const stored of ordered){
    const old=prior.get(stored.id);
    const oldRow=old?.closest('.chat-reply-group')||old;
    if(old&&changedIds&&!changedIds.has(stored.id)&&!changedIds.has(stored.reply)&&messages.children[position]===oldRow){position++;continue;}
    const state=messageState(stored);
    if(updateMeta(old,state)){
      if(messages.children[position]!==oldRow)messages.insertBefore(oldRow,messages.children[position]||null);
      position++;continue;
    }
    const {m,fingerprint,content}=state;
    const a=node('article');a.dataset.id=m.id;a._state=fingerprint;a._content=content;if(m.from===user&&!m.system)a.className='mine';
    if(!old&&latest&&!keepPosition&&(m.from!==user||m.call||m.system)&&atBottom&&m.at>=(latest.latestMessageAt||0)){
      a.classList.add('chat-arriving');
      a.addEventListener('animationend',()=>a.classList.remove('chat-arriving'),{once:true});
    }
    const row=m.reply&&!m.deleted&&!m.system?node('div'):a;
    if(row!==a){
      row.className='chat-reply-group'+(m.from===user?' mine':'');
      row.append(replyCard(m.reply,m.replyPreview,'button'),a);
    }
    if(old){observer.unobserve(old);visibleRows.delete(old);oldRow.replaceWith(row);}
    if(messages.children[position]!==row)messages.insertBefore(row,messages.children[position]||null);
    position++;observer.observe(a);
    if(!old&&m.from===user&&outbox.length){
      const entry=outbox.find(item=>item.messageId===m.id);
      if(entry)animateSend(a,entry.started,entry.originRect);
    }
    if(m.system){
      a.className='chat-system-entry';
      const pill=node('span');pill.className='chat-system-pill';
      pill.append(chatGlyph('M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z'),node('span',m.text));
      a.append(pill);
      continue;
    }
    const authorMeta=node('small');
    const authorSpan=node('span',displayName(m.from));authorSpan.dataset.chatName=m.from;
    authorMeta.append(authorSpan,document.createTextNode(' · '+clock(m.at)));
    a.append(authorMeta);
    if(latest?.convType==='group'&&m.from!==user&&!window.HJApp){
      const groupName=node('div',displayName(m.from));groupName.className='haru-group-sender';groupName.dataset.chatName=m.from;groupName.dataset.profileUser=m.from;groupName.setAttribute('role','button');groupName.setAttribute('tabindex','0');
      a.append(groupName);
    }
    if(m.deleted){a.append(node('i','Message removed'));continue;}
    const files=m.photos||[m.file].filter(Boolean);
    const isEmojiOnly=!m.call&&!files.length&&Boolean(m.text)&&([2,3].includes(m.heartSize)||isEmojiOnlyText(m.text));
    if(isEmojiOnly)a.classList.add('chat-emoji-only');
    if(m.call){a.classList.add('chat-call-entry');a.append(callCard(m));}
    else if(m.text){
      const copy=linkedText(a,m.text,m);
      if(!m.file&&!m.photos&&[2,3].includes(m.heartSize)){
        copy.dataset.heartSize=m.heartSize;
        if(!old&&latest&&!keepPosition&&m.heartSize===3&&m.at>=(latest.latestMessageAt||0)){
          requestAnimationFrame(()=>spawnHeartDrift(a,m.text));
        }
      }
    }
    const mediaOnly=!m.text&&!m.call&&files.length>0&&files.every(f=>f.type.startsWith('image/'));
    if(mediaOnly)a.classList.add('chat-media-only');
    const gallery=files.length>1?node('div'):a;
    if(gallery!==a){gallery.className='hj-message-photos';gallery.setAttribute('aria-label',files.length+' photos');a.append(gallery);}
    files.forEach((file,index)=>{const url=api+'file/'+m.id+(index?'/'+index:'');let media;
      if(file.type.startsWith('image/')){
        media=node('img');media.loading='lazy';media.decoding='async';media.alt=file.name;media.src=url;
        if(file.type==='image/gif')media.dataset.chatGif='1';
      }
      else if(file.type.startsWith('audio/')){
        media=window.HJChatAudio?.audioNote(url,file);
        if(!media){media=node('audio');media.controls=true;media.preload='none';media.src=url;}
      }
      else{media=node('a',file.name);media.href=url;media.download=file.name;media.dataset.chatFile=file.type;}
      gallery.append(media);
    });
    if(m.editedAt){
      const label=m.originalText?action('Edited',()=>showOriginalMessage(m)):node('span','Edited');
      if(m.originalText){
        label.setAttribute('aria-label','Edited · View original');
        label.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v5h5M3.8 8a8.5 8.5 0 1 1-.2 7m8.4-7v4l2.5 1.5"/></svg>');
        label.insertAdjacentHTML('beforeend','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg>');
      }
      label.className='chat-edited';a.append(label);
    }
    const menu=node('details');menu.open=Boolean(old?.querySelector('details')?.open);menu.append(node('summary'));
    menu.append(action('Reply',()=>beginReply(m.id)));
    if(!m.call&&messageCopyText(m))menu.append(action('Copy',()=>copyMessage(m)));
    const pin=action('Pin',()=>changePin(m.id,!pinnedIds.has(m.id)));
    pin.dataset.pinAction='';menu.append(pin);
    for(const [emoji,name] of reactionChoices){
      const reaction=action(emoji,()=>toggleReaction(m.id,emoji));
      reaction.dataset.reaction=emoji;reaction.dataset.reactionName=name;menu.append(reaction);
    }
    updateMessageMenu(menu,m);
    if(canEdit(m))menu.append(action('Edit',()=>beginEdit(m.id)));
    if(m.from===user)menu.append(action('Delete',async()=>{if(await confirmDeleteMessage(m)){await request('delete',{id:m.id});await refresh();}}));
    a.append(menu);
    if(pinnedIds.has(m.id))showPinState(a);
  }
  if(!messages.children.length)messages.append(node('p','Your conversation starts here.'));
  messages.querySelector('.chat-unread-divider')?.remove();
  if(unreadAnchorId){
   const targetArticle=messages.querySelector('article[data-id="'+CSS.escape(unreadAnchorId)+'"]');
   const anchorNode=targetArticle?.closest('.chat-reply-group')||targetArticle;
   if(anchorNode&&anchorNode.parentElement===messages){
    const div=node('div');div.className='chat-unread-divider';div.setAttribute('role','separator');
    div.append(node('span','New messages'));
    messages.insertBefore(div,anchorNode);
   }
  }
  applyMessageBursts();
  if(keepPosition)historyBox.scrollTo({top:historyBox.scrollTop+historyBox.scrollHeight-oldHeight,behavior:'instant'});
  else if(atBottom)historyBox.scrollTo({top:historyBox.scrollHeight,behavior:'instant'});
  updateJumpLatest();
}
const wakeLabels={accepted:'Accepted by the server',pushAccepted:'Accepted by Firebase',received:'Received on the phone',started:'Alarm playback started',ringing:'Ringing',snoozed:'Snoozed',dismissed:'Dismissed',awake:'I’m awake',timeout:'Timed out',expired:'Request expired',failed:'Delivery or playback failed',fallback:'Notification shown · tap on phone to ring'};
const pendingDeliveries=new Set();
let delivering=false;
async function sendDeliveries(){
  if(delivering||!pendingDeliveries.size)return;
  delivering=true;
  try{
    while(live&&pendingDeliveries.size){
      const canRead=canReadChat();
      const visible=canRead?new Set([...visibleRows].filter(row=>row.isConnected).map(row=>row.dataset.id)):null;
      const ids=[...pendingDeliveries].filter(id=>!visible?.has(id)).slice(0,80);
      if(!ids.length)break;
      await request('receipt',{ids,read:false});
      for(const id of ids)pendingDeliveries.delete(id);
    }
  }catch{ /* Keep unsent receipts for the next refresh. */ }
  finally{delivering=false;}
}
let refreshAbort=null,loopRunningToken=0;
function makeLinkedAbort(timeoutMs,...parentSignals){
  const ctrl=new AbortController();
  const cleanups=[];
  const onAbort=()=>{
    clearTimeout(timer);
    for(const fn of cleanups)fn();
    cleanups.length=0;
    if(!ctrl.signal.aborted)ctrl.abort();
  };
  const timer=timeoutMs>0?setTimeout(onAbort,timeoutMs):0;
  for(const sig of parentSignals){
    if(!sig)continue;
    if(sig.aborted){onAbort();break;}
    sig.addEventListener('abort',onAbort,{once:true});
    cleanups.push(()=>sig.removeEventListener('abort',onAbort));
  }
  return {
    signal:ctrl.signal,
    cleanup(){
      clearTimeout(timer);
      for(const fn of cleanups)fn();
      cleanups.length=0;
    }
  };
}
async function refresh(before,wait=false){
  const token=activeRoomToken;
  const requestNumber=++feedRequests;
  const query=new URLSearchParams();
  if(before)query.set('before',before);
  else{
    query.set('fast','1');
    if(feedEpoch){query.set('epoch',feedEpoch);query.set('since',version);if(wait)query.set('wait','1');}
    if(performance.now()-lastFullFeed>=30000)query.set('details','1');
  }
  const timeoutMs=before?20000:(wait?30000:12000);
  const reqAbort=before?null:new AbortController();
  if(reqAbort){
    refreshAbort?.abort();
    refreshAbort=reqAbort;
  }
  const linked=makeLinkedAbort(timeoutMs,roomAbort?.signal,reqAbort?.signal);
  try{
    const messages=request('feed?'+query,null,linked.signal);
    // Start the wallpaper and profile lookup in parallel without blocking the first messages.
    if(!before&&!feedEpoch&&!initialDetails){
      const dLink=makeLinkedAbort(10000,roomAbort?.signal);
      initialDetails=request('details',null,dLink.signal).catch(()=>null).finally(()=>dLink.cleanup());
    }
    applyFeed(await messages,{before,requestNumber,token});
  }finally{
    linked.cleanup();
    if(reqAbort&&refreshAbort===reqAbort)refreshAbort=null;
  }
}
function applyFeed(feed,{before,requestNumber,token=activeRoomToken}){
  if(!live||token!==activeRoomToken)return;
  if(user&&user!==feed.user){location.reload();return;}
  if(!before&&feed.epoch){
    if(feed.epoch===feedEpoch&&feed.version<version)return;
    if(user&&feed.epoch!==feedEpoch&&requestNumber<appliedFeedRequest)return;
  }
  if(feed.partial){
    if(!latest||feed.epoch!==feedEpoch)return;
    feed={...latest,...feed};
  }else if(feed.detailsPending&&feed.epoch===feedEpoch){
    feed={...latest,...feed};
  }
  const first=!user;user=feed.user;peer=feed.peer;
  const changedIds=new Set(),archivedPins=[];
  let photosChanged=false,newIncomingCount=0;
  const historyStart=feed.partial&&more?items.get(oldestPageId)?.at:undefined;
  for(const m of feed.messages){
    if(before&&items.has(m.id))continue;
    if(!before&&!first&&(m.deleted||m.file?.type.startsWith('image/')&&!items.has(m.id)))photosChanged=true;
    // Receipts and reactions may reference a message older than the loaded window.
    // Keep the page contiguous so jumping to an old pin loads its neighbors too.
    if(m.at<historyStart&&!items.has(m.id)){
      if(pinsDialog.open&&pinnedIds.has(m.id))archivedPins.push(m.id);
      continue;
    }
    if(!before&&!first&&m.from!==user&&!m.deleted&&!m.system&&!items.has(m.id))newIncomingCount++;
    const outgoing=outbox.find(entry=>entry.messageId===m.id);
    if(outgoing===outbox[0]&&outgoing?.failed){settleOutgoing(outgoing);sendQueued();}
    else if(outgoing){outgoing.row.remove();outgoing.committed?.({message:m});}
    if(JSON.stringify(items.get(m.id))!==JSON.stringify(m)){items.set(m.id,m);changedIds.add(m.id);}
    if(m.from!==user&&!m.deleted&&!m.system&&!m.delivered)pendingDeliveries.add(m.id);
  }
  if(!before){
    for(const [id,pending] of pendingReactions){
      if(items.get(id)?.deleted||pending.ack&&(pending.ack.epoch!==feed.epoch||feed.version>=pending.ack.version)){
        pendingReactions.delete(id);changedIds.add(id);
      }
    }
  }
  if(first||before&&before===oldestPageId){
    more=feed.more;oldestPageId=feed.messages[0]?.id;
    el('older').hidden=!more;
  }
  if(photosChanged)document.dispatchEvent(new Event('hj:photos-changed'));
  if(!before)receivePins(feed,archivedPins.length?new Set([...changedIds,...archivedPins]):changedIds);
  if(newIncomingCount&&!isNearBottom()){
    unseenBelow+=newIncomingCount;
    if(jumpLatest){jumpLatest.classList.remove('is-bouncing');void jumpLatest.offsetWidth;jumpLatest.classList.add('is-bouncing');}
  }
  if(!unreadCaptured&&first&&user){
   unreadCaptured=true;
   const firstUnread=[...items.values()].sort((a,b)=>a.at-b.at).find(m=>m.from!==user&&!(m.readBy?.[user])&&!m.deleted&&!m.system);
   if(firstUnread)unreadAnchorId=firstUnread.id;
  }
  if(first||changedIds.size)render(Boolean(before),changedIds);
  else if(newIncomingCount)updateJumpLatest();
  if(first){historyBox.scrollTo({top:historyBox.scrollHeight,behavior:'instant'});restoreComposerDraft();updateJumpLatest();finishChatOpening();}
  if(first){
   const url=new URL(location.href),target=url.searchParams.get('message');
   if(target){
    url.searchParams.delete('message');history.replaceState(history.state,'',url);
    window.__hjFindMessage(target);
   }
  }
  if(!before){
   appliedFeedRequest=Math.max(appliedFeedRequest,requestNumber);feedEpoch=feed.epoch;version=feed.version;latest=feed;
   const headerTitle=roomHeaderTitle(feed);
   if(el('partner').textContent!==headerTitle)el('partner').textContent=headerTitle;
   renderTypingIndicators(feed);
   latest.receivedTime=Date.now();
   document.title=(feed.unread?'('+feed.unread+') ':'')+headerTitle+' · Haru';
   syncBubbleBadge(feed);
   if((feed.unread||0)>0)recordRead();
   document.dispatchEvent(new CustomEvent('haru:room-feed',{detail:feed}));
   if(feed.detailsPending)refreshDetails();
   else if(!feed.partial)applyDetails(feed);
  }
  scheduleDeliveries();
}
function applyDetails(feed){
 if(lastDetails?.epoch===feed.epoch&&feed.version<lastDetails.version){
  Object.assign(latest,lastDetails.values);
  return;
 }
 const namesChanged=JSON.stringify(lastDetails?.values.nicknames)!==JSON.stringify(feed.nicknames);
 const values={readiness:feed.readiness,pushConfigured:feed.pushConfigured,profiles:feed.profiles,nicknames:feed.nicknames,customNicknames:feed.customNicknames||{},members:feed.members,convType:feed.convType,convTitle:feed.convTitle};
 if(Object.hasOwn(feed,'wallpaper'))values.wallpaper=feed.wallpaper;
 if(Object.hasOwn(feed,'theme'))values.theme=feed.theme||'';
 if(Object.hasOwn(feed,'quickEmoji'))values.quickEmoji=feed.quickEmoji;
 lastDetails={epoch:feed.epoch,version:feed.version,values};lastFullFeed=performance.now();
 Object.assign(latest,values);
 if(feed.quickEmoji)applyQuickEmoji(feed.quickEmoji);
 const headerTitle=roomHeaderTitle(feed);
 if(el('partner').textContent!==headerTitle)el('partner').textContent=headerTitle;
 if(namesChanged)for(const name of document.querySelectorAll('[data-chat-name]'))name.textContent=displayName(name.dataset.chatName);
 if(feed.profiles)document.dispatchEvent(new CustomEvent('hj:chat-profiles',{detail:feed}));
 if(Object.hasOwn(feed,'wallpaper')||Object.hasOwn(feed,'theme')){
  document.dispatchEvent(new CustomEvent('hj:chat-wallpaper',{detail:feed}));
 }
 document.dispatchEvent(new CustomEvent('haru:room-details',{detail:latest}));
 const d=feed.readiness;
 if(el('device')){
  el('device').textContent=feed.convType==='preview'
   ?'Admin UI preview conversation · Simulate messages from the preview bar.'
   :feed.convType==='group'
   ?((feed.members?.length||0)+' members in this group · '+((feed.pushConfigured)?'Push alerts ready':'Web notifications only'))
   :(d?'Last reported '+clock(d.updated)+'. Notifications '+(d.notifications?'enabled':'off')+(d.priority?' · Priority on':'')+'.':'No Android device registered for this contact yet.');
 }
}
let pendingDetails;
function refreshDetails(){
 const token=activeRoomToken;
 pendingDetails={epoch:feedEpoch,version:pendingDetails?.epoch===feedEpoch?Math.max(pendingDetails.version,version):version};
 if(detailsRequest)return;
 const requested=pendingDetails;
 let received;
 const early=initialDetails;
 initialDetails=undefined;
 const signal=roomAbort?.signal;
 detailsRequest=(early?early.then(feed=>feed&&token===activeRoomToken&&feed.user===user&&feed.epoch===requested.epoch&&feed.version>=requested.version
  ?feed:request('details',null,signal)):request('details',null,signal)).then(feed=>{
  if(!live||token!==activeRoomToken||feed.epoch!==feedEpoch||feed.user!==user)return;
  applyDetails(feed);
  received=feed;
 }).catch(()=>{
  if(token!==activeRoomToken)return;
  // Make the next feed check request fresh details again.
  lastFullFeed=-30000;
 }).finally(()=>{
  if(token!==activeRoomToken)return;
  detailsRequest=undefined;
  if(!live)return;
  const more=pendingDetails&&pendingDetails.epoch===feedEpoch&&(received
   ?received.version<pendingDetails.version
   :pendingDetails.epoch!==requested.epoch);
  pendingDetails=undefined;
  if(more)refreshDetails();
 });
}
let deliveryTimer;
function scheduleDeliveries(){
 clearTimeout(deliveryTimer);
 if(pendingDeliveries.size)deliveryTimer=setTimeout(sendDeliveries,150);
}
const chatOpening=el('chatOpening'),chatOpeningLabel=el('chatOpeningLabel'),chatOpeningDetail=el('chatOpeningDetail');
const chatOpeningBar=el('chatOpeningBar'),chatOpeningRetry=el('chatOpeningRetry');
const isHaruAndroidShell=Boolean(window.HJApp||/HaruAndroid/i.test(navigator.userAgent||''));
if(isHaruAndroidShell&&chatOpening){
 document.documentElement.dataset.haruAndroid='true';
 chatOpening.hidden=true;
}
let openingDone=!chatOpening||isHaruAndroidShell,openingSlowTimer,wakeLoop;
function startOpeningSlowTimer(){
 clearTimeout(openingSlowTimer);
 if(openingDone)return;
 openingSlowTimer=setTimeout(()=>{
  if(openingDone)return;
  if(chatOpeningLabel)chatOpeningLabel.textContent=navigator.onLine?'Waking Haru…':'You’re offline';
  if(chatOpeningRetry)chatOpeningRetry.hidden=false;
 },6500);
}
function finishChatOpening(){
 if(openingDone)return;
 openingDone=true;clearTimeout(openingSlowTimer);
 if(chatOpeningLabel)chatOpeningLabel.textContent='Connected';
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){
  chatOpening.hidden=true;return;
 }
 requestAnimationFrame(()=>chatOpening.classList.add('is-done'));
 setTimeout(()=>{if(chatOpening)chatOpening.hidden=true;},280);
}
function showChatOpeningError(message){
 if(openingDone)return;
 clearTimeout(openingSlowTimer);
 if(chatOpeningLabel)chatOpeningLabel.textContent=navigator.onLine?'Couldn’t reach Chat':'You’re offline';
 if(chatOpeningBar)chatOpeningBar.hidden=true;
 if(chatOpeningDetail){chatOpeningDetail.textContent=message||'Check your connection and try again.';chatOpeningDetail.hidden=false;}
 if(chatOpeningRetry)chatOpeningRetry.hidden=false;
}
chatOpeningRetry?.addEventListener('click',()=>{
 if(openingDone)return;
 if(chatOpeningLabel)chatOpeningLabel.textContent='Connecting…';
 if(chatOpeningBar)chatOpeningBar.hidden=false;
 if(chatOpeningDetail){chatOpeningDetail.textContent='';chatOpeningDetail.hidden=true;}
 chatOpeningRetry.hidden=true;
 startOpeningSlowTimer();
 refreshAbort?.abort();
 waitAbort?.abort();
 stopLiveStream?.();
 wakeLoop?.();
 document.dispatchEvent(new Event('haru:retry-boot'));
});
if(!openingDone)startOpeningSlowTimer();
const pause=ms=>new Promise(done=>{
 const timer=setTimeout(()=>{wakeLoop=null;done();},ms);
 wakeLoop=()=>{clearTimeout(timer);wakeLoop=null;done();};
});
let stopLiveStream,streamRetryAt=0,waitAbort=null;
function streamUpdates(token){
 return new Promise(resolve=>{
  if(!live||token!==activeRoomToken){resolve();return;}
  const params=new URLSearchParams({epoch:feedEpoch,since:version});
  const stream=new EventSource(api+'stream?'+params);
  let watchdog;
  const finish=()=>{
   clearTimeout(watchdog);stream.close();if(stopLiveStream===finish)stopLiveStream=undefined;resolve();
  };
  stopLiveStream=finish;
  watchdog=setTimeout(finish,7000);
  stream.onmessage=event=>{
   clearTimeout(watchdog);
   if(!live||token!==activeRoomToken){finish();return;}
   try{
    applyFeed(JSON.parse(event.data),{requestNumber:++feedRequests,token});
    watchdog=setTimeout(finish,33000);
   }catch{finish();}
  };
  stream.onerror=finish;
 });
}
async function loop(token){
  loopRunningToken=token;
  let delay=1000;
  try{
    while(live&&token===activeRoomToken){
      try{
        await refresh(undefined,latest?.liveFeed===true);
        if(!live||token!==activeRoomToken)return;
        delay=1000;
        if(el('status').dataset.offline){notify('');delete el('status').dataset.offline;}
        if(latest?.streamFeed&&window.EventSource&&!document.hidden&&Date.now()>=streamRetryAt){
          await streamUpdates(token);
          if(!live||token!==activeRoomToken)return;
          streamRetryAt=Date.now()+4000;
          continue;
        }
        if(!latest?.liveFeed){
          waitAbort?.abort();
          waitAbort=new AbortController();
          const wLink=makeLinkedAbort(26000,roomAbort?.signal,waitAbort.signal);
          try{await request('wait?'+new URLSearchParams({v:version,epoch:feedEpoch||''}),null,wLink.signal);}
          catch(waitErr){if(waitErr?.name==='AbortError'||waitErr?.name==='TimeoutError'){if(!live||token!==activeRoomToken)return;continue;}throw waitErr;}
          finally{wLink.cleanup();waitAbort=null;}
        }
      }catch(error){
        if(!live||token!==activeRoomToken)return;
        if(error?.name==='AbortError'||error?.name==='TimeoutError'){
          await pause(250);
          continue;
        }
        notify(navigator.onLine?error.message:'Offline · reconnecting');
        el('status').dataset.offline='1';
        if(!user)showChatOpeningError(navigator.onLine?error.message:'Offline · reconnecting');
        await pause(delay);
        delay=Math.min(12000,delay*2);
      }
    }
  }finally{
    if(loopRunningToken===token)loopRunningToken=0;
  }
}
window.__haruResumeConnection=()=>{
 if(user||live)finishChatOpening();
 else window.__haruRetryBoot?.();
 if(el('status')?.dataset.offline){notify('');delete el('status').dataset.offline;}
 streamRetryAt=0;
 refreshAbort?.abort();
 refreshAbort=null;
 waitAbort?.abort();
 waitAbort=null;
 stopLiveStream?.();
 wakeLoop?.();
 if(live&&api){
  if(loopRunningToken!==activeRoomToken)loop(activeRoomToken);
  pulse();
  refresh().then(()=>recordRead()).catch(()=>{});
 }
 document.dispatchEvent(new Event('haru:resume-connection'));
};
function pulse(typing=false){if(user&&live)request('pulse',{viewing:!document.hidden&&bubbleVisible!==false,typing}).catch(()=>{});}
el('text').oninput=()=>{saveComposerDraft();if(Date.now()-lastTyping>1500){lastTyping=Date.now();pulse(true);}};
document.addEventListener('visibilitychange',()=>{pulse();if(!document.hidden)window.__haruResumeConnection?.();else{refreshAbort?.abort();waitAbort?.abort();stopLiveStream?.();sendDeliveries();}});
window.addEventListener('pageshow',ev=>{if(ev.persisted){window.__haruResumeConnection?.();document.dispatchEvent(new Event('haru:pageshow'));}});
window.addEventListener('online',()=>{window.__haruResumeConnection?.();});
window.addEventListener('focus',()=>{pulse();recordRead();});
window.addEventListener('blur',()=>{pulse();sendDeliveries();});
setInterval(()=>pulse(),12000);
el('older').onclick=async ()=>{
 const button=el('older');if(button.disabled)return;
  button.disabled=true;button.setAttribute('aria-busy','true');button.lastElementChild.textContent='Loading history…';
 try{await refresh(oldestPageId);}
 catch(error){notify(error.message);}
  finally{button.disabled=false;button.removeAttribute('aria-busy');button.lastElementChild.textContent='Earlier messages';}
};
function clearDraft(){reply=null;replyDraftFallback=null;attachments=[];el('file').value='';saveComposerDraft();draft();}
el('clear').onclick=clearDraft;
el('file').onchange=e=>{setAttachments(Array.from(e.target.files));e.target.value='';};
const keyboardImageTypes=new Set(['image/gif','image/webp','image/png','image/jpeg']);
el('text').addEventListener('paste',e=>{
 const items=Array.from(e.clipboardData?.items||[]);
 const pasted=[];
 for(const item of items){
  if(item.kind!=='file')continue;
  const f=item.getAsFile();
  if(f&&keyboardImageTypes.has(f.type))pasted.push(f);
 }
 if(!pasted.length)return;
 e.preventDefault();
 if(editing){notify('Finish editing before attaching a GIF or photo.');return;}
 if(recorder?.state==='recording'){notify('Finish or cancel your voice message first.');return;}
 setAttachments(pasted,true);
});
window.__hjAttachKeyboardMedia=async items=>{
 if(!live||!Array.isArray(items)||!items.length)return;
 if(editing){notify('Finish editing before inserting a GIF or photo.');return;}
 if(recorder?.state==='recording'){notify('Finish or cancel your voice message first.');return;}
 try{
  const files=[];
  for(const item of items){
   if(typeof item?.url!=='string'||!item.url.startsWith('/__android_drop/'))continue;
   const type=keyboardImageTypes.has(item.type)?item.type:'image/gif';
   const response=await fetch(item.url,{cache:'no-store'});
   if(!response.ok)throw Error('Could not read that image from your keyboard.');
   const blob=await response.blob();
   if(!blob.size||blob.size>6*1024*1024)throw Error('Choose a GIF or image up to 6 MB.');
   const fallbackExt=type==='image/gif'?'gif':type==='image/webp'?'webp':type==='image/png'?'png':'jpg';
   files.push(new File([blob],item.name||'Keyboard.'+fallbackExt,{type}));
  }
  if(!files.length)return;
  if(setAttachments(files,true)){
   const firstGif=files.every(f=>f.type==='image/gif');
   notify(firstGif?(files.length>1?files.length+' GIFs ready to send':'GIF ready to send'):'Image ready to send');
  }
 }catch(error){notify(error.message||'Could not insert that image from your keyboard.');}
};
function animateSend(element,start,originRect){
 const elapsed=performance.now()-start;
 if(elapsed>=310||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const group=element.closest('.chat-reply-group')||element;
 let dx=8,dy=22;
 if(originRect){
  const target=group.getBoundingClientRect();
  if(target.width&&target.height){
   dx=Math.max(-96,Math.min(48,(originRect.left+originRect.width*0.65)-(target.left+target.width*0.5)));
   dy=Math.max(16,Math.min(130,originRect.top-target.top));
  }
 }
 group.animate([
  {opacity:.42,transform:'translate3d('+Math.round(dx)+'px,'+Math.round(dy)+'px,0) scale(.92)'},
  {opacity:1,transform:'translate3d(0,-2px,0) scale(1.015)',offset:.72},
  {opacity:1,transform:'translate3d(0,0,0) scale(1)'}
 ],{duration:310,delay:-elapsed,easing:'cubic-bezier(.22,1.12,.36,1)'});
}
function settleOutgoing(entry,message){
 if(unreadAnchorId){unreadAnchorId=null;el('messages').querySelector('.chat-unread-divider')?.remove();}
 entry.row.remove();outbox.shift();
 if(message&&!items.has(message.id)){
  items.set(message.id,message);render(false,new Set([message.id]));
  if(message.file?.type.startsWith('image/'))document.dispatchEvent(new Event('hj:photos-changed'));
  const bubble=el('messages').querySelector('article[data-id="'+message.id+'"]');
  if(bubble)animateSend(bubble,entry.started,entry.originRect);
 }
}
function identifyOutgoing(entry){
 if(!user)return Promise.resolve();
 const actor=entry.asPreview?'preview_bot':user;
 return crypto.subtle.digest('SHA-256',new TextEncoder().encode(actor+'|'+entry.nonce)).then(digest=>{
  entry.messageId=Array.from(new Uint8Array(digest,0,16),byte=>byte.toString(16).padStart(2,'0')).join('');
 }).catch(()=>{});
}
function markSendFailed(entry,error){
 entry.failed=true;entry.status.textContent=error.name==='TimeoutError'?'Send timed out.':error.message||'Could not send.';
 const actions=node('div');actions.className='hj-send-actions';
 actions.append(action('Retry',()=>{entry.failed=false;actions.remove();sendQueued();}),
   action('Discard',()=>{settleOutgoing(entry);sendQueued();}));
 entry.row.append(actions);
}
function queuedTextBatch(){
 const entries=[];
 if(latest?.batchSend){
  for(const entry of outbox.slice(0,6)){
   if(entry.attachments.length||entry.failed||entry.asPreview)break;
   entries.push(entry);
  }
 }
 return entries;
}
async function sendTextBatch(entries){
 const identified=Promise.all(entries.map(entry=>{
  entry.status.textContent='Sending…';
  return identifyOutgoing(entry);
 }));
 try{
  const payload=entries.map(({nonce,text,reply,heartSize})=>({nonce,text,reply,heartSize}));
  const {results}=await request('send-batch',{entries:payload},AbortSignal.timeout(90000));
  if(!live)return;
  for(const entry of entries){
   const result=results.find(result=>result.nonce===entry.nonce);
   if(result?.message){settleOutgoing(entry,result.message);continue;}
   throw Error(result?.error||'Could not send.');
  }
 }catch(error){
  if(!live)return;
  await identified;
  for(const entry of entries){
   if(outbox[0]!==entry)continue;
   if(entry.messageId&&items.has(entry.messageId)){settleOutgoing(entry);continue;}
   markSendFailed(entry,error);
   break;
  }
 }finally{
  for(const entry of entries)if(entry.row.isConnected&&!entry.failed)entry.status.textContent='Queued';
 }
}
async function sendQueued(){
 if(sending||!live)return;
 sending=true;
 try{
  while(live&&outbox.length){
   const entry=outbox[0];if(entry.failed)break;
   const batch=queuedTextBatch();
   if(batch.length>1){await sendTextBatch(batch);continue;}
   entry.status.textContent='Sending…';
   // Start hashing for feed reconciliation without holding up the upload.
   const identify=identifyOutgoing(entry);
   try{
    const files=[];
    for(let i=0;i<entry.attachments.length;i+=3){
     files.push(...await Promise.all(entry.attachments.slice(i,i+3).map(({file})=>prepareFile(file))));
    }
    const payload={nonce:entry.nonce,text:entry.text,reply:entry.reply,heartSize:entry.heartSize};
    if(files.length===1)payload.file=files[0];
    if(files.length>1)payload.files=files;
    const confirmed=new Promise(resolve=>{entry.committed=resolve;});
    const response=request(entry.asPreview?'preview-send':'send',payload,AbortSignal.timeout(90000));
    const {message}=await Promise.race([confirmed,response]);
    if(!live)return;
    if(!user)refresh().catch(()=>{});
    settleOutgoing(entry,(entry.asPreview||user===message?.from)?message:null);
   }catch(error){
    if(!live)return;
    await identify;
    if(entry.messageId&&items.has(entry.messageId)){settleOutgoing(entry);continue;}
    markSendFailed(entry,error);
   }finally{entry.committed=undefined;}
  }
 }finally{sending=false;}
}
el('compose').onsubmit=e=>{e.preventDefault();if(!live||el('compose').hasAttribute('data-recording'))return;
 if(editing){void saveEdit();return;}
 const typed=el('text').value.trim();
 const quickHeart=!typed&&e.submitter===el('send')&&el('send').dataset.quickHeart==='true'&&!reply&&!attachments.length;
 const heartSize=quickHeart?Number(el('send').dataset.heartSize)||undefined:undefined;
 delete el('send').dataset.heartSize;
 const text=typed||(quickHeart?quickEmoji:'');
 if(!attachments.length&&!text)return;
 if(outbox.length>=30){notify('The send queue is full. Wait for messages to finish.');return;}
 const asPreview=Boolean(window.__haruPreviewAsBot&&latest?.convType==='preview');
 const pending=node('div');
 pending.className='pending-message'+(asPreview?' is-preview-pending':'')+(!attachments.length&&(heartSize>=2||isEmojiOnlyText(text))?' chat-emoji-only':'');
 const preview=text.trim();
 const status=node('small','Queued');status.setAttribute('role','status');
 const copy=node('p',preview||(attachments.length>1?attachments.length+' photos':attachments[0]?.file.name)||'Message');
 if(heartSize)copy.dataset.heartSize=heartSize;
 pending.append(copy,status);
 const started=performance.now();
 const originRect=el('text').getBoundingClientRect();
 outbox.push({nonce:id(),text,reply,heartSize,attachments,asPreview,row:pending,status,started,originRect});
 el('messages').querySelector(':scope > p')?.remove();
 el('messages').append(pending);
 el('text').__haruSuppressBreakUntil=Date.now()+120;
 el('text').value='';el('text').dispatchEvent(new Event('input',{bubbles:true}));saveComposerDraft();clearDraft();
 if(text&&!quickHeart)el('text').focus({preventScroll:true});
 if(!el('status').dataset.offline)notify('');
 historyBox.scrollTop=historyBox.scrollHeight;
 animateSend(pending,started,originRect);
 if(heartSize===3)requestAnimationFrame(()=>spawnHeartDrift(pending,text));
 const sendBtn=el('send');
 sendBtn.classList.remove('chat-send-recoil');void sendBtn.offsetWidth;sendBtn.classList.add('chat-send-recoil');
 sendQueued();
};
const voiceButton=el('voice'),recordingStrip=document.querySelector('.chat-recording');
voiceButton.onclick=async()=>{
 if(editing||voiceButton.disabled||recorder?.state==='recording')return;
 if(window.__hjKeepCallOpen?.()){notify('Finish the call before recording a voice message.');return;}
 if(attachments.length){notify('Send or clear your attachment before recording.');return;}
 const stop=recordingStrip.querySelector('[data-record=stop]'),cancel=recordingStrip.querySelector('[data-record=cancel]');
 const audioUI=window.HJChatAudio;
 const meter=audioUI?.meter();
 voiceButton.disabled=true;
 let stream;
 try{
  const type=['audio/webm','audio/mp4','audio/ogg'].find(t=>window.MediaRecorder?.isTypeSupported(t));
  if(!type)throw Error('Voice recording is unavailable.');
  stream=await navigator.mediaDevices.getUserMedia({audio:true});
  if(!live||editing||window.__hjKeepCallOpen?.()||attachments.length){
   stream.getTracks().forEach(track=>track.stop());meter?.close();voiceButton.disabled=false;return;
  }
  const capture=new MediaRecorder(stream,{mimeType:type}),chunks=[],samples=[];
  const waveform=recordingStrip.querySelector('.chat-wave-bars'),clock=recordingStrip.querySelector('time');
  const display=audioUI?.bars(waveform,Array(23).fill(3))||[];
  const resumeMeter=()=>{if(!document.hidden)void meter?.resume();};
  const track=stream.getAudioTracks()[0];
  let discard=false,finished=false,interval,timeout,durationMs;
  function finish(){
   if(finished)return;
   finished=true;clearInterval(interval);clearTimeout(timeout);
   document.removeEventListener('visibilitychange',resumeMeter);
   track?.removeEventListener('unmute',resumeMeter);
   meter?.close();stream.getTracks().forEach(track=>track.stop());
   if(recordStream===stream)recordStream=undefined;
   el('compose').removeAttribute('data-recording');recordingStrip.hidden=true;voiceButton.disabled=false;
   if(!discard&&live&&chunks.length){
    const file=new File(chunks,'Voice message.'+type.split('/')[1],{type});
    voiceMetadata.set(file,{durationMs:durationMs||Math.round(performance.now()-startedAt),waveform:audioUI?.compress(samples)||[]});
    setFile(file);el('send').focus({preventScroll:true});
   }else if(live)voiceButton.focus({preventScroll:true});
  }
  function stopCapture(drop){
   discard=drop;durationMs=Math.round(performance.now()-startedAt);
   stop.disabled=cancel.disabled=true;
   if(capture.state!=='inactive')capture.stop();
  }
  capture.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  capture.onstop=finish;
  capture.onerror=()=>{discard=true;finish();if(live)notify('Couldn’t record that voice message.');};
  capture.start();
  document.addEventListener('visibilitychange',resumeMeter);
  track?.addEventListener('unmute',resumeMeter);
  const startedAt=performance.now();
  recordStream=stream;recorder=capture;notify('');
  el('compose').setAttribute('data-recording','');recordingStrip.hidden=false;
  stop.disabled=cancel.disabled=false;
  stop.onclick=()=>stopCapture(false);cancel.onclick=()=>stopCapture(true);
  stop.focus({preventScroll:true});
  clock.textContent='0:00';
  interval=setInterval(()=>{clock.textContent=audioUI?.clock((performance.now()-startedAt)/1000)||'0:00';},200);
  timeout=setTimeout(()=>stopCapture(false),90000);
  meter?.attach(stream,(level,bands)=>{
   samples.push(level);
   display.forEach((bar,index)=>{
    const value=String(Math.max(3,Math.round((bands?.[index]??level)*20)));
    if(bar.style.getPropertyValue('--bar')!==value)bar.style.setProperty('--bar',value);
   });
  },35,display.length);
 }catch(error){
  stream?.getTracks().forEach(track=>track.stop());meter?.close();
  voiceButton.disabled=false;notify(error.message);
 }
};
el('settings').onclick=()=>el('options').showModal();el('native').hidden=!window.HJApp;el('native').onclick=()=>bridge('chatSettings');
window.addEventListener('pagehide',()=>{live=false;stopLiveStream?.();recordStream?.getTracks().forEach(t=>t.stop());if(draftAudioUrl){URL.revokeObjectURL(draftAudioUrl);draftAudioUrl='';}});
window.addEventListener('beforeunload',event=>{if(outbox.length){event.preventDefault();event.returnValue='';}});
window.addEventListener('pageshow',e=>{
 if(e.persisted){
  finishChatOpening();
  if(window.__haruConvId&&!live){window.__haruStartRoom?.(window.__haruConvId);}
  else if(live&&api){streamRetryAt=0;stopLiveStream?.();refresh().catch(()=>{});}
  document.dispatchEvent(new Event('haru:pageshow'));
 }
});
/* Smooth horizontal swipe-to-reply gesture on touch/pen devices */
(()=>{
 const box=el('messages');
 if(!box)return;
 const badge=document.createElement('div');
 badge.className='chat-swipe-reply-badge';
 badge.setAttribute('aria-hidden','true');
 badge.innerHTML='<svg viewBox="0 0 24 24"><path d="M9 17 4 12l5-5M4 12h11a5 5 0 0 1 5 5v1"/></svg>';
 document.body.append(badge);
 let drag=null;
 const resetBadge=()=>{badge.style.opacity='0';badge.style.transform='translate(-50%,-50%) scale(.6)';badge.classList.remove('is-ready');};
 const finishDrag=(commit)=>{
  if(!drag)return;
  const {target,id:msgId,ready,active}=drag;
  drag=null;
  resetBadge();
  if(active){
   target.style.transition='transform .24s cubic-bezier(.22,1.15,.36,1)';
   target.style.transform='';
   setTimeout(()=>{if(target)target.style.transition='';},260);
   if(commit&&ready&&msgId)beginReply(msgId);
  }
 };
 box.addEventListener('pointerdown',e=>{
  if(editing||!e.isPrimary||(e.pointerType==='mouse'&&e.button!==0))return;
  if(e.target.closest('button,a,summary,input,textarea,audio,details[open]'))return;
  const article=e.target.closest('article[data-id]');
  if(!article||article.classList.contains('chat-system-entry'))return;
  const msg=items.get(article.dataset.id);
  if(!msg||msg.deleted||msg.system)return;
  const mine=article.classList.contains('mine');
  const target=article.closest('.chat-reply-group')||article;
  drag={pointerId:e.pointerId,id:msg.id,article,target,mine,x:e.clientX,y:e.clientY,active:false,ready:false,vibrated:false};
 });
 box.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.active){
   if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)*0.9){drag=null;return;}
   const dirOk=drag.mine?dx<-12:dx>12;
   if(!dirOk||Math.abs(dx)<Math.abs(dy)*1.35)return;
   drag.active=true;
   drag.target.style.transition='none';
  }
  const signed=drag.mine?Math.min(0,dx):Math.max(0,dx);
  const abs=Math.abs(signed);
  const damped=abs<=42?abs:42+(abs-42)*0.32;
  const clamped=Math.min(58,damped)*(drag.mine?-1:1);
  drag.target.style.transform='translate3d('+clamped.toFixed(1)+'px,0,0)';
  const progress=Math.min(1,abs/42);
  const rect=drag.article.getBoundingClientRect();
  const bx=drag.mine?Math.min(window.innerWidth-22,rect.right+22):Math.max(22,rect.left-22);
  badge.style.left=bx+'px';
  badge.style.top=(rect.top+Math.min(rect.height/2,44))+'px';
  badge.style.opacity=progress.toFixed(2);
  badge.style.transform='translate(-50%,-50%) scale('+(0.62+0.38*progress).toFixed(2)+')';
  drag.ready=abs>=42;
  badge.classList.toggle('is-ready',drag.ready);
  if(drag.ready&&!drag.vibrated){drag.vibrated=true;try{navigator.vibrate?.(10);}catch{}}
 });
 box.addEventListener('pointerup',e=>{if(drag&&e.pointerId===drag.pointerId)finishDrag(true);});
 box.addEventListener('pointercancel',e=>{if(drag&&e.pointerId===drag.pointerId)finishDrag(false);});
})();

/* Shared conversation-wide photo collector */
window.__hjCollectChatPhotos=clickedImg=>{
 const imgs=[...el('messages').querySelectorAll('article:not(.chat-system-entry) > img:not(.hj-avatar-photo):not(.chat-web-avatar-img), article .hj-message-photos > img')];
 const list=[];
 let index=-1;
 for(const img of imgs){
  let parsed;
  try{parsed=new URL(img.src,location.href);}catch{continue;}
  if(parsed.origin!==location.origin||!/^\/api\/haru\/c\/[^/]+\/file\/[a-f0-9]{32}(?:\/\d{1,2})?$/.test(parsed.pathname))continue;
  const article=img.closest('article[data-id]');
  const rec=article?items.get(article.dataset.id):null;
  const sender=rec?displayName(rec.from):'';
  const senderUser=rec?.from||'';
  const senderRev=senderUser?(latest?.profiles?.[senderUser]||''):'';
  const senderAvatar=/^[a-f0-9]{32}$/.test(senderRev)?('/api/haru/profile/'+encodeURIComponent(senderUser)+'?v='+senderRev):'';
  const time=rec?clock(rec.at):'';
  const meta=rec?(sender+' · '+time):'';
  if(img===clickedImg)index=list.length;
  list.push({url:img.src,name:img.alt||'Chat photo',meta,sender,senderAvatar,time,at:rec?.at||0});
 }
 return {items:list,index:Math.max(0,index)};
};
window.__hjIsSavedToMemories=()=>false;

/* Web double-tap to quick-react (Android uses coordinated hook in chat-experience.js) */
(()=>{
 const box=el('messages');
 if(!box)return;
 let lastTap=null;
 box.addEventListener('pointerup',e=>{
  if(window.__hjChatExperience||!e.isPrimary||(e.pointerType==='mouse'&&e.button!==0))return;
  if(e.target.closest('button,a,summary,input,textarea,audio,video,img,details[open],.chat-voice-note'))return;
  const article=e.target.closest('article[data-id]');
  if(!article||article.classList.contains('chat-system-entry'))return;
  const now=performance.now();
  if(lastTap&&lastTap.id===article.dataset.id&&now-lastTap.at<=310&&Math.hypot(lastTap.x-e.clientX,lastTap.y-e.clientY)<28){
   lastTap=null;
   window.getSelection()?.removeAllRanges?.();
   window.__hjDoubleTapReact(article);
  }else{
   lastTap={id:article.dataset.id,at:now,x:e.clientX,y:e.clientY};
  }
 });
})();

/* Cinema Photo Lightbox (Swipe, Pinch/Wheel Zoom, Rotate, Immersive Chrome Toggle) */
(()=>{
 const dlg=el('chatLightbox'),stage=el('chatLbStage'),wrap=el('chatLbWrap'),img=el('chatLbImg');
 const senderEl=el('chatLbSender'),countEl=el('chatLbCount'),metaEl=el('chatLbMeta');
 const avInit=el('chatLbInit'),avImg=el('chatLbAvImg'),loaderEl=el('chatLbLoader');
 const stripWrap=el('chatLbStripWrap'),stripEl=el('chatLbStrip');
 const prevBtn=el('chatLbPrev'),nextBtn=el('chatLbNext'),closeBtn=el('chatLbClose');
 const zoomBtn=el('chatLbZoom'),zoomInBtn=el('chatLbZoomIn'),zoomOutBtn=el('chatLbZoomOut');
 const rotBtn=el('chatLbRotate'),openLink=el('chatLbOpen'),dlLink=el('chatLbDownload');
 const mobRotBtn=el('chatLbMobRotate'),mobZoomBtn=el('chatLbMobZoom'),mobDlLink=el('chatLbMobDownload');
 if(!dlg||!stage||!wrap||!img)return;
 let photos=[],idx=0,scale=1,rotation=0,tx=0,ty=0,pinch=null,drag=null,lastTapAt=0,singleTapTimer=0;
 let lightboxDraftMode=false;
 const pointers=new Map();
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const ZOOM_STEPS=[1,1.5,2.25,3.2,4];

 function syncZoomUi(){
  const pct=Math.round(scale*100);
  if(zoomBtn){
   zoomBtn.textContent=pct+'%';
   zoomBtn.classList.toggle('is-active',scale>1.03);
  }
  if(zoomOutBtn)zoomOutBtn.disabled=scale<=1.03;
  if(zoomInBtn)zoomInBtn.disabled=scale>=3.95;
  if(mobZoomBtn){
   const lbl=mobZoomBtn.querySelector('span');
   if(lbl)lbl.textContent=scale>1.05?'Reset':(pct+'%');
  }
  stage.classList.toggle('is-zoomed',scale>1.03);
 }

 function applyTransform(animate=false){
  wrap.style.transition=animate?'transform .22s cubic-bezier(.22,1,.36,1)':'none';
  wrap.style.transform=`translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) scale(${scale.toFixed(3)}) rotate(${rotation}deg)`;
  syncZoomUi();
 }

 function resetView(animate=false){
  scale=1;rotation=0;tx=0;ty=0;
  dlg.style.removeProperty('--lb-dismiss');
  wrap.style.opacity='';
  applyTransform(animate);
 }

 function clampPan(){
  const maxX=Math.max(0,(stage.clientWidth*(scale-1))/2+60);
  const maxY=Math.max(0,(stage.clientHeight*(scale-1))/2+60);
  tx=clamp(tx,-maxX,maxX);ty=clamp(ty,-maxY,maxY);
 }

 function stepZoom(dir){
  if(dir>0){
   const next=ZOOM_STEPS.find(s=>s>scale+0.08)||4;
   scale=next;
  }else{
   const prev=[...ZOOM_STEPS].reverse().find(s=>s<scale-0.08)||1;
   scale=prev;
   if(scale<=1.03){tx=0;ty=0;}
  }
  clampPan();applyTransform(true);
 }

 function setMetaLine(item,dims=''){
  if(!metaEl)return;
  const base=item?.time||item?.meta||item?.name||'';
  metaEl.textContent=base&&dims?(base+' · '+dims):(base||dims);
 }

 function showAt(nextIndex){
  if(!photos.length)return;
  idx=clamp(nextIndex,0,photos.length-1);
  resetView(false);
  delete dlg.dataset.chrome;
  const item=photos[idx];
  const senderLabel=item.sender||(lightboxDraftMode?'Draft attachment':'Photo');
  if(senderEl)senderEl.textContent=senderLabel;
  if(avInit)avInit.textContent=(senderLabel||'H').charAt(0).toUpperCase();
  if(avImg){
   if(item.senderAvatar){
    if(avImg.getAttribute('src')===item.senderAvatar&&avImg.complete&&avImg.naturalWidth){
     avImg.hidden=false;
    }else{
     avImg.hidden=true;
     avImg.onload=()=>{avImg.hidden=false;};
     avImg.onerror=()=>{avImg.hidden=true;};
     avImg.src=item.senderAvatar;
    }
   }else{avImg.hidden=true;avImg.removeAttribute('src');}
  }
  if(countEl){
   countEl.hidden=photos.length<2;
   countEl.textContent=`${idx+1} / ${photos.length}`;
  }
  setMetaLine(item);
  if(loaderEl)loaderEl.hidden=false;
  img.classList.add('is-loading');
  img.onload=()=>{
   if(photos[idx]!==item)return;
   img.classList.remove('is-loading');
   if(loaderEl)loaderEl.hidden=true;
   if(img.naturalWidth&&img.naturalHeight)setMetaLine(item,`${img.naturalWidth} × ${img.naturalHeight}`);
  };
  img.onerror=()=>{
   img.classList.remove('is-loading');
   if(loaderEl)loaderEl.hidden=true;
  };
  img.src=item.url;
  img.alt=item.name||'Chat photo';
  if(img.complete&&img.naturalWidth){
   img.classList.remove('is-loading');
   if(loaderEl)loaderEl.hidden=true;
   setMetaLine(item,`${img.naturalWidth} × ${img.naturalHeight}`);
  }
  dlg.style.setProperty('--lb-bg',`url("${item.url.replace(/"/g,'\\"')}")`);
  if(prevBtn){prevBtn.hidden=photos.length<2;prevBtn.disabled=idx===0;}
  if(nextBtn){nextBtn.hidden=photos.length<2;nextBtn.disabled=idx===photos.length-1;}
  if(dlLink){dlLink.href=item.url;dlLink.download=item.name||'haru-photo';dlLink.hidden=lightboxDraftMode;}
  if(mobDlLink){mobDlLink.href=item.url;mobDlLink.download=item.name||'haru-photo';mobDlLink.hidden=lightboxDraftMode;}
  if(openLink){openLink.href=item.url;openLink.hidden=lightboxDraftMode;}
  if(stripWrap&&stripEl){
   stripWrap.hidden=photos.length<2;
   for(let i=0;i<stripEl.children.length;i++)stripEl.children[i].setAttribute('aria-current',String(i===idx));
   const cur=stripEl.children[idx];
   if(cur)cur.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'});
  }
 }

 function presentGallery(list,startIdx){
  if(!list?.length||dlg.open)return;
  photos=list;idx=clamp(startIdx,0,list.length-1);
  if(stripEl){
   stripEl.replaceChildren(...photos.map((p,i)=>{
    const b=node('button');b.type='button';b.setAttribute('aria-label','Photo '+(i+1));
    const t=node('img');t.src=p.url;t.alt='';t.loading='lazy';
    b.append(t);b.onclick=()=>showAt(i);
    return b;
   }));
  }
  dlg.showModal();
  senderEl?.focus({preventScroll:true});
  showAt(idx);
 }

 window.__hjShowWebDraftPhotos=(list,start=0)=>{
  if(window.__hjShowChatPhotos)return;
  lightboxDraftMode=true;
  presentGallery(list,start);
 };
 window.__hjShowWebGallery=(list,start=0)=>{
  if(window.__hjShowChatPhotos)return;
  lightboxDraftMode=false;
  presentGallery(list,start);
 };

 function openLightbox(clickedImg){
  if(window.__hjShowChatPhotos||document.querySelector('dialog[open]'))return;
  const collected=window.__hjCollectChatPhotos(clickedImg);
  if(!collected.items.length)return;
  lightboxDraftMode=false;
  presentGallery(collected.items,collected.index);
 }
 el('messages')?.addEventListener('click',e=>{
  if(window.__hjShowChatPhotos)return;
  const target=e.target.closest('article:not(.chat-system-entry) > img:not(.hj-avatar-photo):not(.chat-web-avatar-img), article .hj-message-photos > img');
  if(!target)return;
  e.preventDefault();
  openLightbox(target);
 });

 closeBtn?.addEventListener('click',()=>dlg.close());
 zoomBtn?.addEventListener('click',()=>{scale=1;tx=0;ty=0;applyTransform(true);});
 zoomInBtn?.addEventListener('click',()=>stepZoom(1));
 zoomOutBtn?.addEventListener('click',()=>stepZoom(-1));
 const rotatePhoto=()=>{rotation=(rotation+90)%360;applyTransform(true);};
 rotBtn?.addEventListener('click',rotatePhoto);
 mobRotBtn?.addEventListener('click',rotatePhoto);
 mobZoomBtn?.addEventListener('click',()=>{
  if(scale>1.05){scale=1;tx=0;ty=0;applyTransform(true);}
  else{scale=2.2;tx=0;ty=0;applyTransform(true);}
 });
 prevBtn?.addEventListener('click',()=>showAt(idx-1));
 nextBtn?.addEventListener('click',()=>showAt(idx+1));

 dlg.addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft'&&idx>0){e.preventDefault();showAt(idx-1);}
  else if(e.key==='ArrowRight'&&idx<photos.length-1){e.preventDefault();showAt(idx+1);}
  else if(e.key==='+'||e.key==='='){e.preventDefault();stepZoom(1);}
  else if(e.key==='-'||e.key==='_'){e.preventDefault();stepZoom(-1);}
  else if(e.key==='0'){e.preventDefault();scale=1;tx=0;ty=0;applyTransform(true);}
  else if(e.key==='r'||e.key==='R'){e.preventDefault();rotatePhoto();}
 });

 stage.addEventListener('wheel',e=>{
  if(!dlg.open)return;
  e.preventDefault();
  const factor=e.deltaY<0?1.18:1/1.18;
  scale=clamp(scale*factor,1,4);
  if(scale<=1.03){scale=1;tx=0;ty=0;}
  else clampPan();
  applyTransform(false);
 },{passive:false});

 dlg.addEventListener('close',()=>{
  clearTimeout(singleTapTimer);
  lightboxDraftMode=false;pointers.clear();pinch=null;drag=null;photos=[];
  img.removeAttribute('src');dlg.style.removeProperty('--lb-bg');delete dlg.dataset.chrome;
  resetView(false);
 });

 stage.addEventListener('pointerdown',e=>{
  if(e.target.closest('button,a'))return;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  stage.setPointerCapture(e.pointerId);
  if(pointers.size===2){
   drag=null;
   const [a,b]=[...pointers.values()];
   pinch={dist:Math.hypot(a.x-b.x,a.y-b.y)||1,startScale:scale,tx,ty};
  }else if(pointers.size===1){
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,tx,ty,moved:false,axis:''};
   if(scale>1.03)stage.classList.add('is-dragging');
  }
 });

 stage.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(pointers.size===2&&pinch){
   const [a,b]=[...pointers.values()];
   const dist=Math.hypot(a.x-b.x,a.y-b.y)||1;
   scale=clamp(pinch.startScale*(dist/pinch.dist),1,4);
   clampPan();applyTransform(false);
   return;
  }
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>6)drag.moved=true;
  if(scale>1.03){
   tx=drag.tx+dx;ty=drag.ty+dy;clampPan();applyTransform(false);
   return;
  }
  if(!drag.axis&&drag.moved){
   if(Math.abs(dx)>Math.abs(dy)*1.15&&photos.length>1)drag.axis='x';
   else if(dy>10&&dy>Math.abs(dx)*1.2)drag.axis='y';
  }
  if(drag.axis==='x'){
   const edge=(dx>0&&idx===0)||(dx<0&&idx===photos.length-1);
   wrap.style.transition='none';
   wrap.style.transform=`translate3d(${(dx*(edge?.18:.65)).toFixed(1)}px,0,0) rotate(${rotation}deg)`;
  }else if(drag.axis==='y'){
   const pull=clamp(dy,0,260);
   const prog=pull/240;
   wrap.style.transition='none';
   wrap.style.transform=`translate3d(0,${pull.toFixed(1)}px,0) scale(${(1-prog*.16).toFixed(3)}) rotate(${rotation}deg)`;
   wrap.style.opacity=String((1-prog*.48).toFixed(2));
  }
 });

 function endPointer(e){
  pointers.delete(e.pointerId);
  stage.classList.remove('is-dragging');
  if(pointers.size<2)pinch=null;
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y,moved=drag.moved,axis=drag.axis;
  drag=null;
  if(!moved&&pointers.size===0){
   const now=performance.now();
   if(now-lastTapAt<=280){
    clearTimeout(singleTapTimer);
    lastTapAt=0;
    if(scale>1.05){scale=1;tx=0;ty=0;applyTransform(true);}
    else{
     const r=stage.getBoundingClientRect();
     scale=2.35;
     tx=(r.left+r.width/2-e.clientX)*0.72;
     ty=(r.top+r.height/2-e.clientY)*0.72;
     clampPan();applyTransform(true);
    }
   }else{
    lastTapAt=now;
    clearTimeout(singleTapTimer);
    singleTapTimer=setTimeout(()=>{
     if(!dlg.open||scale>1.05)return;
     if(e.target===stage||e.target===wrap){
      dlg.dataset.chrome=dlg.dataset.chrome==='hidden'?'':'hidden';
     }else if(e.target===img){
      dlg.dataset.chrome=dlg.dataset.chrome==='hidden'?'':'hidden';
     }
    },260);
   }
   return;
  }
  if(scale<=1.03){
   wrap.style.opacity='';
   if(axis==='x'&&photos.length>1&&Math.abs(dx)>=52){
    if(dx<0&&idx<photos.length-1)showAt(idx+1);
    else if(dx>0&&idx>0)showAt(idx-1);
    else applyTransform(true);
   }else if(axis==='y'&&dy>95){
    dlg.close();
   }else applyTransform(true);
  }
 }
 stage.addEventListener('pointerup',endPointer);
 stage.addEventListener('pointercancel',endPointer);
})();

/* Web animated GIF & photo profile avatars (skipped when Android chat-profile.js is active) */
(()=>{
 if(window.HJApp)return;
 const maxProfileGifBytes=Math.floor(2.8*1024*1024);
 let profileCard,myAv,myAvImg,myLabel,pickBtn,remBtn,pickInput,profStatus,profBusy=false;
 let partnerAvWrap,partnerAvImg,partnerAvInit;
 function profileSrc(account){
  const rev=latest?.profiles?.[account];
  return /^[a-f0-9]{32}$/.test(rev||'')?(api+'profile/'+encodeURIComponent(account)+'?v='+rev):'';
 }
 function groupAvatarSrc(feed){
  const cid=window.__haruConvId||'';
  const rev=feed?.convAvatarRev;
  return cid&&/^[a-f0-9]{32}$/.test(rev||'')?('/api/haru/group-avatar/'+encodeURIComponent(cid)+'?v='+rev):'';
 }
 function ensurePartnerAvatar(){
  const bar=document.querySelector('.partner');
  if(!bar||partnerAvWrap)return;
  partnerAvWrap=node('span');partnerAvWrap.className='chat-web-partner-avatar';partnerAvWrap.setAttribute('aria-hidden','true');
  partnerAvInit=node('span','');
  partnerAvImg=node('img');partnerAvImg.className='chat-web-avatar-img';partnerAvImg.alt='';partnerAvImg.hidden=true;
  partnerAvImg.onload=()=>{partnerAvImg.hidden=false;};partnerAvImg.onerror=()=>{partnerAvImg.hidden=true;};
  partnerAvWrap.append(partnerAvInit,partnerAvImg);
  bar.prepend(partnerAvWrap);
 }
 function ensureWebProfileSettings(){
  if(window.__haruWebSettings)return;
  const opt=el('options');
  if(!opt||profileCard)return;
  profileCard=node('section');profileCard.className='chat-web-profile';
  myAv=node('span');myAv.className='chat-web-avatar';myAv.setAttribute('aria-hidden','true');
  myAv.append(node('span',''));
  myAvImg=node('img');myAvImg.className='chat-web-avatar-img';myAvImg.alt='';myAvImg.hidden=true;
  myAvImg.onload=()=>{myAvImg.hidden=false;};myAvImg.onerror=()=>{myAvImg.hidden=true;};
  myAv.append(myAvImg);
  const copy=node('div');copy.className='chat-web-profile-copy';
  myLabel=node('strong','Your profile');
  const sub=node('small','Photo or animated GIF');
  copy.append(myLabel,sub);
  const acts=node('div');acts.className='chat-web-profile-actions';
  pickBtn=node('button','Change');pickBtn.type='button';
  remBtn=node('button','Remove');remBtn.type='button';remBtn.hidden=true;
  acts.append(pickBtn,remBtn);
  pickInput=node('input');pickInput.type='file';pickInput.accept='image/gif,image/jpeg,image/png,image/webp';pickInput.hidden=true;
  profStatus=node('p');profStatus.className='chat-web-profile-status';profStatus.setAttribute('role','status');
  profileCard.append(myAv,copy,acts,pickInput,profStatus);
  opt.querySelector('h2')?.after(profileCard);
  pickBtn.onclick=()=>pickInput.click();
  pickInput.onchange=async()=>{
   const file=pickInput.files[0];pickInput.value='';
   if(!file||profBusy)return;
   profBusy=true;pickBtn.disabled=remBtn.disabled=true;profStatus.textContent='Saving…';
   try{
    let payload;
    const isGif=file.type==='image/gif'||/\.gif$/i.test(file.name||'');
    if(isGif){
     if(file.size>maxProfileGifBytes)throw Error('Choose a GIF up to 2.8 MB.');
     const b64=await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=()=>rej(Error('Could not read GIF.'));r.readAsDataURL(file);});
     payload={data:b64,type:'image/gif'};
    }else{
     if(file.size>20*1024*1024)throw Error('Choose an image up to 20 MB.');
     const src=URL.createObjectURL(file);
     try{
      const im=new Image();im.src=src;await im.decode();
      const side=Math.min(im.naturalWidth,im.naturalHeight);
      if(!side)throw Error('Choose a readable image.');
      const c=document.createElement('canvas');c.width=c.height=Math.min(side,320);
      const ctx=c.getContext('2d');ctx.fillStyle='#edf2fa';ctx.fillRect(0,0,c.width,c.height);
      ctx.drawImage(im,(im.naturalWidth-side)/2,(im.naturalHeight-side)/2,side,side,0,0,c.width,c.height);
      payload={jpeg:c.toDataURL('image/jpeg',.86).split(',')[1]};
     }finally{URL.revokeObjectURL(src);}
    }
    const r=await request('profile',payload,AbortSignal.timeout(25000));
    if(latest?.profiles&&user)latest.profiles[user]=r.revision;
    profStatus.textContent=isGif?'Animated GIF profile updated.':'Profile photo updated.';
    syncWebAvatars();
   }catch(err){profStatus.textContent=err.message||'Could not update profile photo.';}
   finally{profBusy=false;pickBtn.disabled=remBtn.disabled=false;}
  };
  remBtn.onclick=async()=>{
   if(profBusy)return;
   profBusy=true;pickBtn.disabled=remBtn.disabled=true;profStatus.textContent='Removing…';
   try{
    await request('profile',{remove:true},AbortSignal.timeout(15000));
    if(latest?.profiles&&user)latest.profiles[user]=null;
    profStatus.textContent='Profile photo removed.';
    syncWebAvatars();
   }catch(err){profStatus.textContent=err.message||'Could not remove photo.';}
   finally{profBusy=false;pickBtn.disabled=remBtn.disabled=false;}
  };
 }
 function setAvatarImg(imgNode,url){
  if((imgNode.getAttribute('src')||'')===url)return;
  imgNode.hidden=true;
  if(url)imgNode.setAttribute('src',url);
  else imgNode.removeAttribute('src');
 }
 function syncWebAvatars(){
  if(window.HJApp||!user)return;
  ensurePartnerAvatar();
  ensureWebProfileSettings();
  if(partnerAvWrap){
   const label=latest?.convType==='group'?(latest?.convTitle||'G'):displayName(peer||'H');
   partnerAvInit.textContent=(label||'H').charAt(0).toUpperCase();
   setAvatarImg(partnerAvImg,latest?.convType==='group'?groupAvatarSrc(latest):profileSrc(peer));
  }
  if(profileCard&&user){
   myLabel.textContent=displayName(user);
   myAv.firstChild.textContent=displayName(user).charAt(0).toUpperCase();
   const mineUrl=profileSrc(user);
   setAvatarImg(myAvImg,mineUrl);
   remBtn.hidden=!mineUrl;
   pickBtn.textContent=mineUrl?'Change':'Add photo / GIF';
  }
  const box=el('messages');
  if(!box)return;
  for(const article of box.querySelectorAll('article[data-id]')){
   if(article.classList.contains('chat-system-entry')||article.classList.contains('chat-call-entry'))continue;
   const rec=items.get(article.dataset.id);
   if(!rec||rec.deleted||rec.system)continue;
   let av=article.querySelector(':scope > .chat-web-msg-avatar');
   if(!av){
    av=node('span');av.className='chat-web-msg-avatar';av.setAttribute('role','button');av.setAttribute('tabindex','0');
    av.append(node('span',''));
    const im=node('img');im.className='chat-web-avatar-img';im.alt='';im.decoding='async';im.hidden=true;
    im.onload=()=>{im.hidden=false;};im.onerror=()=>{im.hidden=true;};
    av.append(im);
    article.classList.add('chat-web-has-avatar');
    article.prepend(av);
   }
   av.dataset.profileUser=rec.from;
   av.setAttribute('aria-label','Profile options for '+displayName(rec.from));
   av.firstChild.textContent=displayName(rec.from).charAt(0).toUpperCase();
   setAvatarImg(av.querySelector('img'),profileSrc(rec.from));
  }
 }
 document.addEventListener('hj:chat-profiles',syncWebAvatars);
 document.addEventListener('haru:group-avatar',e=>{
  if(latest&&e.detail?.convId&&e.detail.convId===window.__haruConvId){
   latest.convAvatarRev=e.detail.revision||null;
  }
  syncWebAvatars();
 });
 new MutationObserver(syncWebAvatars).observe(el('messages'),{childList:true});
})();

window.__haruGetRoomState=()=>({convId:window.__haruConvId||'',live,user,peer,latest});
window.__haruRefreshRoom=()=>live&&api?refresh().catch(()=>{}):Promise.resolve();
window.__haruFinishOpening=finishChatOpening;
window.__haruStopRoom=()=>{
 activeRoomToken++;
 live=false;
 refreshAbort?.abort();
 refreshAbort=null;
 waitAbort?.abort();
 waitAbort=null;
 roomAbort?.abort();
 roomAbort=null;
 window.__haruPreviewAsBot=false;
 stopLiveStream?.();
 wakeLoop?.();
 api='';
 user=undefined;peer=undefined;latest=undefined;
 feedEpoch=undefined;version=0;feedRequests=0;appliedFeedRequest=0;lastDetails=undefined;initialDetails=undefined;
 detailsRequest=undefined;pendingDetails=undefined;lastFullFeed=0;
 oldestPageId=undefined;more=false;unreadCaptured=false;unreadAnchorId=null;
 items.clear();outbox.length=0;pendingDeliveries.clear();pendingReactions.clear();pinnedIds.clear();
 el('messages').replaceChildren();
 clearTypingIndicators(true);
 hideScrollDay();lastScrollTop=0;lastUserScrollAt=0;
 document.dispatchEvent(new CustomEvent('haru:conversation-changed',{detail:{convId:''}}));
};

/* Group Chat @mention autocomplete popover (works on both Web & Android) */
(()=>{
 const compose=el('compose'),input=el('text');
 if(!compose||!input)return;
 const menu=document.createElement('div');
 menu.id='haruMentionMenu';
 menu.className='haru-mention-menu';
 menu.setAttribute('role','listbox');
 menu.setAttribute('aria-label','Mention a group member');
 menu.hidden=true;
 compose.append(menu);
 let candidates=[],activeIdx=0,triggerStart=-1,triggerEnd=-1;

 function closeMenu(){
  menu.hidden=true;
  candidates=[];
  activeIdx=0;
  triggerStart=-1;triggerEnd=-1;
 }
 function buildCandidates(query){
  if(latest?.convType!=='group'||!Array.isArray(latest?.members))return [];
  const q=(query||'').toLowerCase();
  const list=[];
  for(const uname of latest.members){
   if(!uname||uname===user)continue;
   const name=displayName(uname);
   const role=latest?.memberRoles?.[uname]||'';
   if(!q||uname.toLowerCase().includes(q)||name.toLowerCase().includes(q)){
    list.push({handle:uname,label:name,sub:'@'+uname,role,isAll:false,score:(uname.toLowerCase().startsWith(q)||name.toLowerCase().startsWith(q))?0:1});
   }
  }
  list.sort((a,b)=>a.score-b.score||a.label.localeCompare(b.label));
  if(!q||'everyone'.startsWith(q)||'all'.startsWith(q)){
   list.push({handle:'everyone',label:'everyone',sub:'Notify all members · bypasses mute',role:'',isAll:true,score:2});
  }
  return list.slice(0,8);
 }
 function insertMention(item){
  if(!item||triggerStart<0)return;
  const val=input.value;
  const before=val.slice(0,triggerStart);
  const after=val.slice(triggerEnd);
  const insert='@'+item.handle+' ';
  input.value=before+insert+after;
  const pos=before.length+insert.length;
  input.focus({preventScroll:true});
  try{input.setSelectionRange(pos,pos);}catch{}
  closeMenu();
  input.dispatchEvent(new Event('input',{bubbles:true}));
 }
 function renderMenu(){
  menu.replaceChildren();
  if(!candidates.length){closeMenu();return;}
  if(activeIdx>=candidates.length)activeIdx=0;
  if(activeIdx<0)activeIdx=candidates.length-1;
  const hdr=document.createElement('div');
  hdr.className='haru-mention-head';
  hdr.innerHTML='<span>Mention in group</span><small>Bypasses mute</small>';
  menu.append(hdr);
  candidates.forEach((c,idx)=>{
   const btn=document.createElement('button');
   btn.type='button';
   btn.className='haru-mention-opt'+(idx===activeIdx?' is-active':'');
   btn.setAttribute('role','option');
   btn.setAttribute('aria-selected',String(idx===activeIdx));
   const av=document.createElement('span');
   av.className='haru-mention-av'+(c.isAll?' is-all':'');
   if(c.isAll){
    av.textContent='@';
   }else{
    av.textContent=(c.label||c.handle).charAt(0).toUpperCase();
    const rev=latest?.profiles?.[c.handle];
    if(/^[a-f0-9]{32}$/.test(rev||'')){
     const im=new Image();im.src='/api/haru/profile/'+encodeURIComponent(c.handle)+'?v='+rev;im.alt='';
     im.onerror=()=>im.remove();
     av.append(im);
    }
   }
   const copy=document.createElement('span');
   copy.className='haru-mention-copy';
   const top=document.createElement('strong');
   top.textContent=c.isAll?'@everyone':c.label;
   if(c.role==='admin'){
    const tag=document.createElement('em');tag.className='haru-mention-role';tag.textContent='Admin';
    top.append(tag);
   }
   const sub=document.createElement('small');sub.textContent=c.sub;
   copy.append(top,sub);
   btn.append(av,copy);
   btn.addEventListener('pointerdown',e=>{e.preventDefault();insertMention(c);});
   menu.append(btn);
  });
  menu.hidden=false;
 }
 function checkMentionTrigger(){
  if(!live||latest?.convType!=='group'){closeMenu();return;}
  const pos=input.selectionStart;
  if(typeof pos!=='number'||pos!==input.selectionEnd){closeMenu();return;}
  const before=input.value.slice(0,pos);
  const m=/(?:^|[\s(\[])@([a-z0-9._-]{0,24})$/i.exec(before);
  if(!m){closeMenu();return;}
  const atIndex=before.lastIndexOf('@');
  triggerStart=atIndex;
  triggerEnd=pos;
  candidates=buildCandidates(m[1]);
  activeIdx=0;
  renderMenu();
 }
 input.addEventListener('input',checkMentionTrigger);
 input.addEventListener('click',checkMentionTrigger);
 input.addEventListener('keydown',e=>{
  if(menu.hidden||!candidates.length)return;
  if(e.key==='ArrowDown'){e.preventDefault();activeIdx=(activeIdx+1)%candidates.length;renderMenu();}
  else if(e.key==='ArrowUp'){e.preventDefault();activeIdx=(activeIdx-1+candidates.length)%candidates.length;renderMenu();}
  else if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();e.stopImmediatePropagation();insertMention(candidates[activeIdx]);}
  else if(e.key==='Escape'){e.preventDefault();closeMenu();}
 },true);
 input.addEventListener('blur',()=>{setTimeout(closeMenu,140);});
 document.addEventListener('haru:conversation-changed',closeMenu);
 // Desktop web: Enter sends, Shift+Enter inserts newline (keeps mobile/Android soft-keyboard Enter as newline).
 if(!window.HJApp){
  input.addEventListener('keydown',e=>{
   if(e.key!=='Enter'||e.shiftKey||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||e.defaultPrevented)return;
   if(window.matchMedia?.('(pointer:coarse)')?.matches)return;
   if(!menu.hidden&&candidates.length)return;
   e.preventDefault();
   e.stopPropagation();
   input.__haruSuppressBreakUntil=Date.now()+120;
   if(e.repeat)return;
   if(!input.value.trim()&&!attachments.length&&!el('file')?.files?.length){
    if(input.value){input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));}
    return;
   }
   compose.requestSubmit(el('send'));
  });
  input.addEventListener('beforeinput',e=>{
   if(Date.now()<(input.__haruSuppressBreakUntil||0)&&(e.inputType==='insertLineBreak'||e.data==='\n'||e.data==='\r')){
    e.preventDefault();
   }
  });
  input.addEventListener('input',()=>{
   if(Date.now()<(input.__haruSuppressBreakUntil||0)&&/^[\r\n]+$/.test(input.value)){
    input.value='';
    input.dispatchEvent(new Event('input',{bubbles:true}));
   }
  });
 }
})();
window.__haruStartRoom=(convId,meta)=>{
 if(!convId){window.__haruStopRoom();return;}
 window.__haruStopRoom();
 window.__haruConvId=convId;
 api='/api/haru/c/'+encodeURIComponent(convId)+'/';
 roomAbort=new AbortController();
 live=true;
 streamRetryAt=0;
 const knownTitle=meta?.title||(el('partner').textContent&&el('partner').textContent!=='Loading…'?el('partner').textContent:'Haru');
 el('partner').textContent=knownTitle;
 el('presence').textContent=meta?.type==='preview'?'UI Preview · Simulated user':meta?.type==='group'?((meta.members?.length||0)+' members'):meta?.online?'Active now':'';
 el('presence').classList.toggle('is-online',Boolean(meta?.online));
 el('older').hidden=true;
 el('text').value='';
 clearDraft();
 const token=++activeRoomToken;
 document.dispatchEvent(new CustomEvent('haru:conversation-changed',{detail:{convId}}));
 bridge('chatRegister');
 loop(token);
};
