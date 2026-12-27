import {randomBytes,timingSafeEqual} from 'node:crypto';
import {pipeline} from 'node:stream/promises';

const plannerKey='chat/planner.json';
const photoKey=(id,slot)=>'chatfiles/pl-'+id+'-'+slot;
const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const dateRe=/^\d{4}-\d{2}-\d{2}$/;
const timeRe=/^([01]\d|2[0-3]):[0-5]\d$/;
const colors=new Set(['rose','sage','amber','sky','lavender','coral','plum','teal']);
const memberPalette=['rose','sky','amber','lavender','coral','plum','teal','sage'];
const categories=new Set(['personal','date','outing','vacation','work','school','milestone','errand','other']);
const statuses=new Set(['proposed','confirmed','completed','cancelled']);
const freqs=new Set(['none','daily','weekly','monthly','yearly','custom']);
const priorities=new Set(['low','medium','high']);
const milestoneKinds=new Set(['anniversary','monthsary','birthday','vacation','custom']);
const milestoneRecur=new Set(['yearly','monthly','none']);
const availStatuses=new Set(['available','busy','tentative']);
const bucketCats=new Set(['places','activities','food','travel','goals']);
const stopKinds=new Set(['departure','meetup','travel','spot','home']);
const imageTypes=new Set(['image/jpeg','image/png','image/webp']);
const maxPhotoBytes=4*1024*1024;
const jsonBytes=v=>Buffer.from(JSON.stringify(v));
const cleanText=(value,max=200)=>typeof value==='string'?value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim().normalize('NFC').slice(0,max):'';
const defaultPrefs=()=>({events:true,reminders:true,tasks:true,proposals:true,chatStrip:true});
const emptyState=()=>({
  version:0,events:[],tasks:[],milestones:[],availability:[],bucket:[],
  prefs:{},firedReminders:{},
  calendarFeed:{enabled:false,token:'',rotatedAt:0}
});

function isDate(value){
  if(typeof value!=='string'||!dateRe.test(value))return false;
  const [y,m,d]=value.split('-').map(Number);
  const dt=new Date(Date.UTC(y,m-1,d));
  return dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d;
}
function parseUtcDay(str){
  const [y,m,d]=str.split('-').map(Number);
  return Date.UTC(y,m-1,d);
}
function formatUtcDay(ms){
  const d=new Date(ms);
  return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0');
}
function todayDateStr(now=Date.now(),tzOffsetMin=0){
  return formatUtcDay(now-tzOffsetMin*60000);
}
function addDays(dateStr,days){return formatUtcDay(parseUtcDay(dateStr)+days*86400000);}
function offsetFormatter(timeZone){
  if(typeof timeZone!=='string'||!timeZone||timeZone.length>80)return null;
  try{return new Intl.DateTimeFormat('en-US',{timeZone,timeZoneName:'longOffset'});}
  catch{return null;}
}
function zoneOffsetAt(formatter,ms){
  const offset=formatter?.formatToParts(ms).find(part=>part.type==='timeZoneName')?.value;
  const parts=/^GMT([+-])(\d{2}):(\d{2})$/.exec(offset||'');
  return parts?(parts[1]==='-'?-1:1)*(Number(parts[2])*60+Number(parts[3]))*60000:0;
}
function diffDays(a,b){return Math.round((parseUtcDay(b)-parseUtcDay(a))/86400000);}
function dayOfWeek(dateStr){return new Date(parseUtcDay(dateStr)).getUTCDay();}
function timeToMin(t){
  if(!timeRe.test(t||''))return null;
  const [h,m]=t.split(':').map(Number);
  return h*60+m;
}
function timesOverlap(aAll,aStart,aEnd,bAll,bStart,bEnd){
  if(aAll||bAll)return true;
  const as=timeToMin(aStart)??0,ae=timeToMin(aEnd)??Math.min(1440,as+60);
  const bs=timeToMin(bStart)??0,be=timeToMin(bEnd)??Math.min(1440,bs+60);
  return as<be&&bs<ae;
}
function eventOccursOn(ev,dateStr){
  if(!ev||ev.status==='cancelled'||!isDate(ev.startDate))return false;
  const end=isDate(ev.endDate)&&ev.endDate>=ev.startDate?ev.endDate:ev.startDate;
  const span=diffDays(ev.startDate,end);
  const rec=ev.recurrence||{freq:'none',interval:1,days:[],until:''};
  if(dateStr<ev.startDate)return false;
  if(rec.until&&isDate(rec.until)&&dateStr>rec.until)return false;
  if(rec.freq==='none'||!rec.freq)return dateStr>=ev.startDate&&dateStr<=end;
  const interval=Math.max(1,Math.min(365,Number(rec.interval)||1));
  if(rec.freq==='daily'||rec.freq==='custom'){
    const delta=diffDays(ev.startDate,dateStr);
    const mod=delta%interval;
    return mod>=0&&mod<=span;
  }
  if(rec.freq==='weekly'){
    const days=Array.isArray(rec.days)&&rec.days.length?rec.days:[dayOfWeek(ev.startDate)];
    for(let offset=0;offset<=span;offset++){
      const startCandidate=addDays(dateStr,-offset);
      if(startCandidate<ev.startDate)continue;
      const startWeek=Math.floor((parseUtcDay(startCandidate)-parseUtcDay(ev.startDate))/(7*86400000));
      if(startWeek>=0&&startWeek%interval===0&&days.includes(dayOfWeek(startCandidate)))return true;
    }
    return false;
  }
  if(rec.freq==='monthly'){
    const [sy,sm,sd]=ev.startDate.split('-').map(Number);
    for(let offset=0;offset<=span;offset++){
      const cand=addDays(dateStr,-offset);
      if(cand<ev.startDate)continue;
      const [cy,cm,cd]=cand.split('-').map(Number);
      const months=(cy-sy)*12+(cm-sm);
      if(months<0||months%interval!==0)continue;
      const maxDay=new Date(Date.UTC(cy,cm,0)).getUTCDate();
      if(cd===Math.min(sd,maxDay))return true;
    }
    return false;
  }
  if(rec.freq==='yearly'){
    const [sy,sm,sd]=ev.startDate.split('-').map(Number);
    for(let offset=0;offset<=span;offset++){
      const cand=addDays(dateStr,-offset);
      if(cand<ev.startDate)continue;
      const [cy,cm,cd]=cand.split('-').map(Number);
      const years=cy-sy;
      if(years<0||years%interval!==0||cm!==sm)continue;
      const maxDay=new Date(Date.UTC(cy,cm,0)).getUTCDate();
      if(cd===Math.min(sd,maxDay))return true;
    }
    return false;
  }
  return false;
}
function nextMilestoneDate(m,todayStr){
  if(!m||!isDate(m.date))return null;
  if(m.recurring==='none')return m.date>=todayStr?m.date:null;
  const [sy,sm,sd]=m.date.split('-').map(Number);
  const [ty,tm]=todayStr.split('-').map(Number);
  if(m.recurring==='monthly'){
    let y=ty,mo=tm;
    for(let step=0;step<3;step++){
      const maxDay=new Date(Date.UTC(y,mo,0)).getUTCDate();
      const cand=y+'-'+String(mo).padStart(2,'0')+'-'+String(Math.min(sd,maxDay)).padStart(2,'0');
      if(cand>=todayStr&&cand>=m.date)return cand;
      mo++;if(mo>12){mo=1;y++;}
    }
    return null;
  }
  let y=Math.max(sy,ty);
  for(let step=0;step<2;step++){
    const maxDay=new Date(Date.UTC(y,sm,0)).getUTCDate();
    const cand=y+'-'+String(sm).padStart(2,'0')+'-'+String(Math.min(sd,maxDay)).padStart(2,'0');
    if(cand>=todayStr)return cand;
    y++;
  }
  return null;
}
function availabilityMatchesDate(entry,dateStr){
  if(!entry)return false;
  if(entry.recurring){
    const days=Array.isArray(entry.days)?entry.days:[];
    return days.includes(dayOfWeek(dateStr));
  }
  if(!isDate(entry.startDate))return false;
  const end=isDate(entry.endDate)&&entry.endDate>=entry.startDate?entry.endDate:entry.startDate;
  return dateStr>=entry.startDate&&dateStr<=end;
}
function isValidImage(type,buf){
  if(!buf||buf.length<16||buf.length>maxPhotoBytes)return false;
  if(type==='image/jpeg')return buf[0]===0xff&&buf[1]===0xd8&&buf[2]===0xff;
  if(type==='image/png')return buf.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'));
  if(type==='image/webp')return buf.toString('ascii',0,4)==='RIFF'&&buf.toString('ascii',8,12)==='WEBP';
  return false;
}
const STOP_KIND_LABELS={departure:'Departure',travel:'Travel',meetup:'Meetup',spot:'Spot',home:'Going Home'};
const ICS_DAYS=['SU','MO','TU','WE','TH','FR','SA'];
function icsEscape(str){
  return String(str||'').replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
}
function icsUnescape(str){
  return String(str||'').replace(/\\n/gi,'\n').replace(/\\,/g,',').replace(/\\;/g,';').replace(/\\\\/g,'\\');
}
function icsFold(line){
  const bytes=Buffer.from(line,'utf8');
  if(bytes.length<=75)return line;
  const out=[];
  let cur='',curBytes=0,limit=75;
  for(const ch of line){
    const b=Buffer.byteLength(ch,'utf8');
    if(curBytes+b>limit&&cur){out.push(cur);cur=' '+ch;curBytes=1+b;limit=75;}
    else{cur+=ch;curBytes+=b;}
  }
  if(cur)out.push(cur);
  return out.join('\r\n');
}
function icsStamp(ms=Date.now()){
  return new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
}
function fmtEventDescription(ev){
  const parts=[];
  if(ev.description)parts.push(ev.description);
  if(ev.budget)parts.push('Budget: '+ev.budget);
  const stops=Array.isArray(ev.itinerary)?ev.itinerary:[];
  if(stops.length){
    const lines=['Planned Itinerary:'];
    for(const s of stops){
      const tag=STOP_KIND_LABELS[s.kind]||'Spot';
      const time=s.startTime?(s.startTime+(s.endTime?'–'+s.endTime:'')):'';
      const who=s.who&&s.who!=='Both'?` (${s.who})`:'';
      const extra=[s.location,s.cost?'Est. '+s.cost:'',s.notes].filter(Boolean).join(' · ');
      lines.push(`• ${time?time+' ':''}[${tag}] ${s.title}${who}${extra?' — '+extra:''}`);
    }
    parts.push(lines.join('\n'));
  }
  const checks=Array.isArray(ev.checklist)?ev.checklist:[];
  if(checks.length){
    parts.push('Prep Checklist:\n'+checks.map(c=>`${c.done?'[x]':'[ ]'} ${c.text}`).join('\n'));
  }
  return parts.join('\n\n');
}
function buildRrule(rec){
  if(!rec||!rec.freq||rec.freq==='none')return '';
  const freq=rec.freq==='custom'?'DAILY':rec.freq.toUpperCase();
  const segs=['FREQ='+freq];
  const interval=Math.max(1,Math.min(365,Number(rec.interval)||1));
  if(interval>1)segs.push('INTERVAL='+interval);
  if(rec.freq==='weekly'&&Array.isArray(rec.days)&&rec.days.length){
    const by=rec.days.filter(d=>Number.isInteger(d)&&d>=0&&d<=6).map(d=>ICS_DAYS[d]);
    if(by.length)segs.push('BYDAY='+by.join(','));
  }
  if(rec.until&&isDate(rec.until))segs.push('UNTIL='+rec.until.replace(/-/g,'')+'T235959Z');
  return segs.join(';');
}
function buildCalendarIcs(state,{eventId='',calName='Haru Planner'}={}){
  const lines=[
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Haru//Shared Calendar & Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:'+icsEscape(calName),
    'X-WR-CALDESC:Shared calendar, group & outing plans, itineraries & countdowns'
  ];
  const stamp=icsStamp();
  const evList=eventId
    ?(state.events||[]).filter(e=>e.id===eventId)
    :(state.events||[]).filter(e=>e.status!=='cancelled');
  for(const ev of evList){
    if(!isDate(ev.startDate))continue;
    const endDate=isDate(ev.endDate)&&ev.endDate>=ev.startDate?ev.endDate:ev.startDate;
    lines.push('BEGIN:VEVENT');
    lines.push('UID:haru-ev-'+ev.id+'@haru.chat');
    lines.push('DTSTAMP:'+stamp);
    lines.push('SUMMARY:'+icsEscape(ev.title));
    if(ev.allDay){
      lines.push('DTSTART;VALUE=DATE:'+ev.startDate.replace(/-/g,''));
      lines.push('DTEND;VALUE=DATE:'+addDays(endDate,1).replace(/-/g,''));
    }else{
      const st=timeRe.test(ev.startTime||'')?ev.startTime:'09:00';
      const stMin=timeToMin(st)??540;
      let et=timeRe.test(ev.endTime||'')?ev.endTime:'';
      let etDate=endDate;
      if(!et){
        const endM=stMin+60;
        if(endM>=1440){etDate=addDays(endDate,1);et=String(Math.floor((endM-1440)/60)).padStart(2,'0')+':'+String(endM%60).padStart(2,'0');}
        else et=String(Math.floor(endM/60)).padStart(2,'0')+':'+String(endM%60).padStart(2,'0');
      }else if(etDate===ev.startDate&&(timeToMin(et)??0)<=stMin){
        etDate=addDays(etDate,1);
      }
      const tz=offsetFormatter(ev.timeZone)?.resolvedOptions().timeZone||'';
      const dtStart=ev.startDate.replace(/-/g,'')+'T'+st.replace(':','')+'00';
      const dtEnd=etDate.replace(/-/g,'')+'T'+et.replace(':','')+'00';
      if(tz){
        lines.push('DTSTART;TZID='+tz+':'+dtStart);
        lines.push('DTEND;TZID='+tz+':'+dtEnd);
      }else{
        lines.push('DTSTART:'+dtStart);
        lines.push('DTEND:'+dtEnd);
      }
    }
    if(ev.location)lines.push('LOCATION:'+icsEscape(ev.location));
    const desc=fmtEventDescription(ev);
    if(desc)lines.push('DESCRIPTION:'+icsEscape(desc));
    lines.push('STATUS:'+(ev.status==='proposed'?'TENTATIVE':ev.status==='cancelled'?'CANCELLED':'CONFIRMED'));
    const rrule=buildRrule(ev.recurrence);
    if(rrule)lines.push('RRULE:'+rrule);
    for(const m of (Array.isArray(ev.reminders)?ev.reminders.slice(0,3):[])){
      lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+Math.max(0,Number(m)||0)+'M','DESCRIPTION:'+icsEscape(ev.title),'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  if(!eventId){
    for(const m of state.milestones||[]){
      if(!isDate(m.date))continue;
      lines.push('BEGIN:VEVENT');
      lines.push('UID:haru-ms-'+m.id+'@haru.chat');
      lines.push('DTSTAMP:'+stamp);
      lines.push('SUMMARY:'+icsEscape('♥ '+m.title));
      lines.push('DTSTART;VALUE=DATE:'+m.date.replace(/-/g,''));
      lines.push('DTEND;VALUE=DATE:'+addDays(m.date,1).replace(/-/g,''));
      if(m.note)lines.push('DESCRIPTION:'+icsEscape(m.note));
      if(m.recurring==='yearly')lines.push('RRULE:FREQ=YEARLY');
      else if(m.recurring==='monthly')lines.push('RRULE:FREQ=MONTHLY');
      lines.push('END:VEVENT');
    }
  }
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n')+'\r\n';
}
function parseIcsDateVal(rawVal,paramStr,fallbackTz){
  const val=(rawVal||'').trim();
  const isDateOnly=/VALUE=DATE(?:;|$)/i.test(paramStr||'')||/^\d{8}$/.test(val);
  if(isDateOnly){
    const m=/^(\d{4})(\d{2})(\d{2})/.exec(val);
    if(!m)return null;
    const d=`${m[1]}-${m[2]}-${m[3]}`;
    return isDate(d)?{date:d,time:'',allDay:true,timeZone:''}:null;
  }
  const m=/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(val);
  if(!m)return null;
  const [,y,mo,da,hh,mi,,isUtc]=m;
  const date=`${y}-${mo}-${da}`;
  const time=`${hh}:${mi}`;
  if(!isDate(date)||!timeRe.test(time))return null;
  const tzMatch=/TZID=([^;:]+)/i.exec(paramStr||'');
  const tz=tzMatch?tzMatch[1].replace(/^"|"$/g,''):'';
  if(isUtc==='Z'){
    const utcMs=Date.UTC(Number(y),Number(mo)-1,Number(da),Number(hh),Number(mi));
    const fmt=offsetFormatter(fallbackTz);
    const localMs=fmt?utcMs+zoneOffsetAt(fmt,utcMs):utcMs;
    const ld=new Date(localMs);
    return {
      date:formatUtcDay(localMs),
      time:String(ld.getUTCHours()).padStart(2,'0')+':'+String(ld.getUTCMinutes()).padStart(2,'0'),
      allDay:false,
      timeZone:fmt?.resolvedOptions().timeZone||''
    };
  }
  return {date,time,allDay:false,timeZone:offsetFormatter(tz)?.resolvedOptions().timeZone||offsetFormatter(fallbackTz)?.resolvedOptions().timeZone||''};
}
function parseIcsRrule(val){
  const out={freq:'none',interval:1,days:[],until:''};
  if(!val)return out;
  for(const part of String(val).split(';')){
    const [k,v]=part.split('=');
    const key=(k||'').toUpperCase(),vUp=(v||'').toUpperCase();
    if(key==='FREQ'&&['DAILY','WEEKLY','MONTHLY','YEARLY'].includes(vUp))out.freq=vUp.toLowerCase();
    else if(key==='INTERVAL'){const n=Math.floor(Number(v));if(n>=1&&n<=365)out.interval=n;}
    else if(key==='BYDAY'){
      out.days=vUp.split(',').map(code=>ICS_DAYS.indexOf(code.slice(-2))).filter(i=>i>=0);
    }else if(key==='UNTIL'){
      const um=/^(\d{4})(\d{2})(\d{2})/.exec(vUp);
      if(um){const d=`${um[1]}-${um[2]}-${um[3]}`;if(isDate(d))out.until=d;}
    }
  }
  return out;
}
function parseIcsEvents(text,fallbackTz=''){
  if(typeof text!=='string'||!text.includes('BEGIN:VEVENT'))return [];
  const unfolded=text.replace(/\r\n[ \t]/g,'').replace(/\n[ \t]/g,'');
  const lines=unfolded.split(/\r?\n/);
  const parsed=[];
  let cur=null,inSub=0;
  for(const line of lines){
    const up=line.trim().toUpperCase();
    if(up==='BEGIN:VEVENT'){cur={};inSub=0;continue;}
    if(up==='END:VEVENT'){
      if(cur&&cur.title&&cur.start){
        if(cur.status!=='CANCELLED')parsed.push(cur);
      }
      cur=null;inSub=0;
      if(parsed.length>=80)break;
      continue;
    }
    if(!cur)continue;
    if(up.startsWith('BEGIN:')){inSub++;continue;}
    if(up.startsWith('END:')){inSub=Math.max(0,inSub-1);continue;}
    if(inSub>0)continue;
    const colon=line.indexOf(':');
    if(colon<1)continue;
    const left=line.slice(0,colon),val=line.slice(colon+1);
    const semi=left.indexOf(';');
    const prop=(semi>=0?left.slice(0,semi):left).trim().toUpperCase();
    const params=semi>=0?left.slice(semi+1):'';
    if(prop==='UID')cur.uid=cleanText(val,160);
    else if(prop==='SUMMARY')cur.title=cleanText(icsUnescape(val),120);
    else if(prop==='DESCRIPTION')cur.description=cleanText(icsUnescape(val),1200);
    else if(prop==='LOCATION')cur.location=cleanText(icsUnescape(val),160);
    else if(prop==='STATUS')cur.status=val.trim().toUpperCase();
    else if(prop==='DTSTART')cur.start=parseIcsDateVal(val,params,fallbackTz);
    else if(prop==='DTEND')cur.end=parseIcsDateVal(val,params,fallbackTz);
    else if(prop==='RRULE')cur.recurrence=parseIcsRrule(val.trim());
  }
  return parsed;
}
export function eventChatPayload(ev){
  const stops=Array.isArray(ev.itinerary)?ev.itinerary:[];
  return {
    eventId:ev.id,title:ev.title,startDate:ev.startDate,endDate:ev.endDate,
    startTime:ev.startTime||'',endTime:ev.endTime||'',allDay:Boolean(ev.allDay),
    location:ev.location||'',owner:ev.owner,category:ev.category,color:ev.color,
    isDatePlan:Boolean(ev.isDatePlan),status:ev.status,budget:ev.budget||'',
    stopCount:stops.length,
    routePreview:stops.slice(0,3).map(s=>({kind:s.kind,title:s.title,startTime:s.startTime||''}))
  };
}

export function createPlanner({store,fail,payload,rate,serialize,onChange,notifyPartner,shareToChat,getNicknames,getMembers,getRoomTitle}){
  const listMembers=async()=>{const m=await getMembers?.();return Array.isArray(m)&&m.length?m:[];};
  const validOwner=(value,members)=>value==='Both'||members.includes(value);
  const memberColor=(owner,members)=>{
    if(owner==='Both')return 'sage';
    const idx=members.indexOf(owner);
    return idx>=0?memberPalette[idx%memberPalette.length]:'teal';
  };
  let cached;
  async function load(){
    if(!cached){
      cached=store.json(plannerKey).then(raw=>{
        const base=emptyState();
        if(!raw||typeof raw!=='object')return base;
        const prefs={};
        if(raw.prefs&&typeof raw.prefs==='object'){
          for(const [k,v] of Object.entries(raw.prefs))prefs[k]={...defaultPrefs(),...(v||{})};
        }
        return {
          version:Number(raw.version)||0,
          events:Array.isArray(raw.events)?raw.events:[],
          tasks:Array.isArray(raw.tasks)?raw.tasks:[],
          milestones:Array.isArray(raw.milestones)?raw.milestones:[],
          availability:Array.isArray(raw.availability)?raw.availability:[],
          bucket:Array.isArray(raw.bucket)?raw.bucket:[],
          prefs,
          firedReminders:raw.firedReminders&&typeof raw.firedReminders==='object'?raw.firedReminders:{},
          calendarFeed:{
            enabled:raw.calendarFeed?.enabled===true&&/^[a-f0-9]{64}$/.test(raw.calendarFeed?.token||''),
            token:/^[a-f0-9]{64}$/.test(raw.calendarFeed?.token||'')?raw.calendarFeed.token:'',
            rotatedAt:Number(raw.calendarFeed?.rotatedAt)||0
          }
        };
      }).catch(err=>{cached=undefined;throw err;});
    }
    return cached;
  }
  async function commit(state,silent=false){
    state.version=(Number(state.version)||0)+1;
    await store.save(plannerKey,jsonBytes(state));
    cached=Promise.resolve(state);
    if(!silent)onChange?.();
    return state;
  }

  function findConflicts(state,{startDate,endDate,startTime,endTime,allDay,owner='Both',excludeEventId=''}){
    if(!isDate(startDate))return [];
    const end=isDate(endDate)&&endDate>=startDate?endDate:startDate;
    const span=Math.min(14,Math.max(0,diffDays(startDate,end)));
    const conflicts=[];
    for(let i=0;i<=span;i++){
      const day=addDays(startDate,i);
      for(const ev of state.events){
        if(ev.id===excludeEventId||ev.status==='cancelled')continue;
        if(owner!=='Both'&&ev.owner!=='Both'&&ev.owner!==owner)continue;
        if(!eventOccursOn(ev,day))continue;
        if(timesOverlap(allDay,startTime,endTime,ev.allDay,ev.startTime,ev.endTime)){
          conflicts.push({kind:'event',date:day,id:ev.id,title:ev.title,owner:ev.owner,
            time:ev.allDay?'All day':(ev.startTime+(ev.endTime?'–'+ev.endTime:''))});
        }
      }
      for(const av of state.availability){
        if(av.status==='available')continue;
        if(owner!=='Both'&&av.user!==owner)continue;
        if(!availabilityMatchesDate(av,day))continue;
        if(timesOverlap(allDay,startTime,endTime,av.allDay,av.startTime,av.endTime)){
          conflicts.push({kind:'availability',date:day,id:av.id,user:av.user,status:av.status,
            label:av.label||(av.status==='busy'?'Busy':'Tentative'),
            time:av.allDay?'All day':(av.startTime+(av.endTime?'–'+av.endTime:''))});
        }
      }
    }
    return conflicts.slice(0,24);
  }

  function suggestFreeDays(state,todayStr,members=[],horizon=21){
    const suggestions=[];
    const people=members.length?members:[];
    for(let i=0;i<horizon&&suggestions.length<7;i++){
      const day=addDays(todayStr,i);
      const someoneBusy=people.some(member=>
        state.availability.some(a=>a.user===member&&a.status==='busy'&&availabilityMatchesDate(a,day))
        ||state.events.some(e=>e.status!=='cancelled'&&(e.owner===member||e.owner==='Both')&&eventOccursOn(e,day))
      );
      if(someoneBusy)continue;
      const freeCount=people.filter(member=>
        state.availability.some(a=>a.user===member&&a.status==='available'&&availabilityMatchesDate(a,day))
      ).length;
      const allMarkedAvailable=people.length>0&&freeCount===people.length;
      const tentative=state.availability.some(a=>a.status==='tentative'&&availabilityMatchesDate(a,day));
      suggestions.push({date:day,score:freeCount*2+(tentative?-1:1),bothMarkedAvailable:allMarkedAvailable,tentative});
    }
    return suggestions.sort((a,b)=>b.score-a.score||a.date.localeCompare(b.date)).slice(0,5);
  }

  function buildSummary(state,u,now=Date.now()){
    const todayStr=todayDateStr(now,0);
    let nextMilestone=null;
    for(const m of state.milestones){
      const nextDate=nextMilestoneDate(m,todayStr);
      if(!nextDate)continue;
      const days=diffDays(todayStr,nextDate);
      if(!nextMilestone||days<nextMilestone.days){
        nextMilestone={id:m.id,title:m.title,kind:m.kind,date:nextDate,days,color:m.color};
      }
    }
    let nextEvent=null,upcomingCount=0;
    for(let offset=0;offset<30;offset++){
      const day=addDays(todayStr,offset);
      for(const ev of state.events){
        if(ev.status==='cancelled'||ev.status==='completed')continue;
        if(eventOccursOn(ev,day)){
          upcomingCount++;
          if(!nextEvent){
            nextEvent={id:ev.id,title:ev.title,date:day,startTime:ev.startTime||'',allDay:Boolean(ev.allDay),
              owner:ev.owner,color:ev.color,status:ev.status,isDatePlan:Boolean(ev.isDatePlan),days:offset};
          }
        }
      }
    }
    const openTasks=state.tasks.filter(t=>!t.done).length;
    const overdueTasks=state.tasks.filter(t=>!t.done&&t.dueDate&&t.dueDate<todayStr).length;
    const pendingPlans=state.events.filter(e=>e.isDatePlan&&e.status==='proposed').length;
    return {
      version:state.version,
      nextMilestone,nextEvent,upcomingCount,openTasks,overdueTasks,pendingPlans,
      chatStrip:state.prefs?.[u]?.chatStrip!==false
    };
  }

  async function pushPlanner(recipient,sender,prefKey,{eventId='',title,body}){
    const state=await load();
    const userPrefs=state.prefs?.[recipient]||defaultPrefs();
    if(prefKey&&userPrefs[prefKey]===false)return;
    const names=await getNicknames?.().catch(()=>({}))||{};
    await notifyPartner?.(recipient,{
      kind:'planner',
      id:randomBytes(16).toString('hex'),
      sender,
      name:names[sender]||sender,
      eventId:validId(eventId)?eventId:'',
      title:cleanText(title,80)||'Calendar & Planner',
      body:cleanText(body,140)
    });
  }

  async function checkReminders(now=Date.now()){
    const state=await load();
    if(!state.events.length)return 0;
    const due=[];
    const formatters=new Map();
    for(const ev of state.events){
      if(ev.status==='cancelled'||ev.status==='completed'||!Array.isArray(ev.reminders)||!ev.reminders.length)continue;
      if(!formatters.has(ev.timeZone))formatters.set(ev.timeZone,offsetFormatter(ev.timeZone));
      const formatter=formatters.get(ev.timeZone);
      const startMin=ev.allDay?9*60:(timeToMin(ev.startTime)??9*60);
      for(const minutes of ev.reminders){
        const expectedStart=now+minutes*60000;
        const localDay=formatUtcDay(expectedStart+zoneOffsetAt(formatter,expectedStart));
        for(const day of [addDays(localDay,-1),localDay]){
          if(!eventOccursOn(ev,day))continue;
          const wallTime=parseUtcDay(day)+startMin*60000;
          const estimate=wallTime-zoneOffsetAt(formatter,wallTime);
          const startMs=wallTime-zoneOffsetAt(formatter,estimate);
          const fireAt=startMs-minutes*60000;
          const key=ev.id+':'+day+':'+minutes;
          if(state.firedReminders[key])continue;
          if(now>=fireAt&&now-fireAt<=15*60000){
            due.push({ev,day,minutes,key});
          }
        }
      }
    }
    if(!due.length)return 0;
    let sent=0;
    await serialize(async()=>{
      const fresh=await load();
      let changed=false;
      for(const [k,ts] of Object.entries(fresh.firedReminders)){
        if(now-Number(ts)>7*86400000){delete fresh.firedReminders[k];changed=true;}
      }
      const members=await listMembers();
      for(const item of due){
        if(fresh.firedReminders[item.key])continue;
        fresh.firedReminders[item.key]=now;
        changed=true;
        const recipients=item.ev.owner==='Both'?members:[item.ev.owner];
        const whenText=item.minutes===0?'Starting now':item.minutes<60?`In ${item.minutes} min`:
          item.minutes<1440?`In ${Math.round(item.minutes/60)} hr`:`In ${Math.round(item.minutes/1440)} day(s)`;
        for(const target of recipients){
          sent++;
          await pushPlanner(target,item.ev.createdBy||target,'reminders',{
            eventId:item.ev.id,
            title:'Reminder · '+item.ev.title,
            body:whenText+(item.ev.location?' · '+item.ev.location:'')
          });
        }
      }
      if(changed)await commit(fresh,true);
    });
    return sent;
  }

  const reminderTicker=setInterval(()=>{checkReminders().catch(()=>{});},30000);
  reminderTicker.unref();

  function sanitizeRecurrence(raw){
    const freq=freqs.has(raw?.freq)?raw.freq:'none';
    const interval=Math.max(1,Math.min(365,Math.floor(Number(raw?.interval)||1)));
    const days=Array.isArray(raw?.days)?[...new Set(raw.days.map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=6))].sort():[];
    const until=isDate(raw?.until)?raw.until:'';
    return {freq,interval,days,until};
  }
  function sanitizeChecklist(raw,members=[]){
    if(!Array.isArray(raw))return [];
    return raw.slice(0,50).map(item=>{
      const text=cleanText(item?.text,120);
      if(!text)return null;
      return {id:validId(item?.id)?item.id:randomBytes(16).toString('hex'),text,done:item?.done===true,by:validOwner(item?.by,members)?item.by:''};
    }).filter(Boolean);
  }
  function sanitizeItinerary(raw,members=[]){
    if(!Array.isArray(raw))return [];
    return raw.slice(0,30).map(stop=>{
      const title=cleanText(stop?.title,120);
      if(!title)return null;
      const kind=stopKinds.has(stop?.kind)?stop.kind:'spot';
      const startTime=timeRe.test(stop?.startTime||'')?stop.startTime:'';
      const endTime=timeRe.test(stop?.endTime||'')?stop.endTime:'';
      const who=validOwner(stop?.who,members)?stop.who:'Both';
      const location=cleanText(stop?.location,140);
      const notes=cleanText(stop?.notes,240);
      const cost=cleanText(stop?.cost,40);
      return {
        id:validId(stop?.id)?stop.id:randomBytes(16).toString('hex'),
        kind,title,location,startTime,endTime,who,notes,cost
      };
    }).filter(Boolean);
  }
  function sanitizeReminders(raw){
    if(!Array.isArray(raw))return [];
    return [...new Set(raw.map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=43200))].sort((a,b)=>a-b).slice(0,6);
  }

  async function handle({req,res,path,params,u,json}){
    const members=await listMembers();
    const others=members.filter(m=>m!==u);
    const peerName=others.length===1?others[0]:'';
    const roomTitle=(await getRoomTitle?.(u))||'Haru';
    const notifyOthers=(prefKey,msg)=>{
      for(const target of others)void pushPlanner(target,u,prefKey,msg).catch(()=>{});
    };
    if(req.method==='GET'&&path==='planner'){
      const state=await load();
      const todayStr=isDate(params.get('today'))?params.get('today'):todayDateStr();
      const feedActive=Boolean(state.calendarFeed?.enabled&&state.calendarFeed?.token);
      return json(200,{
        user:u,peer:peerName,members,roomTitle,version:state.version,serverNow:Date.now(),
        events:state.events,tasks:state.tasks,milestones:state.milestones,
        availability:state.availability,bucket:state.bucket,
        prefs:state.prefs[u]||defaultPrefs(),
        calendarFeed:{enabled:feedActive,token:feedActive?state.calendarFeed.token:'',rotatedAt:state.calendarFeed?.rotatedAt||0},
        summary:buildSummary(state,u),
        suggestedDays:suggestFreeDays(state,todayStr,members)
      });
    }
    if(req.method==='GET'&&path==='planner/calendar.ics'){
      const state=await load();
      const evId=params.get('id')||'';
      if(evId&&!validId(evId))fail(400,'Invalid event.');
      if(evId&&!(state.events||[]).some(e=>e.id===evId))fail(404,'Event not found.');
      const ics=buildCalendarIcs(state,{eventId:evId,calName:roomTitle+' · Haru Planner'});
      const filename=evId?'haru-event.ics':'haru-planner.ics';
      res.writeHead(200,{
        'Content-Type':'text/calendar; charset=utf-8',
        'Content-Disposition':`attachment; filename="${filename}"`,
        'Cache-Control':'private, no-store, max-age=0'
      });
      res.end(ics);
      return;
    }
    if(req.method==='GET'&&path==='planner/conflicts'){
      const state=await load();
      const conflicts=findConflicts(state,{
        startDate:params.get('startDate'),endDate:params.get('endDate'),
        startTime:params.get('startTime'),endTime:params.get('endTime'),
        allDay:params.get('allDay')==='1',owner:validOwner(params.get('owner'),members)?params.get('owner'):'Both',
        excludeEventId:params.get('excludeEventId')||''
      });
      return json(200,{conflicts});
    }
    if(req.method==='GET'&&path.startsWith('planner/photo/')){
      const match=/^planner\/photo\/([a-f0-9]{32})\/(\d{1,2})$/.exec(path);
      if(!match)fail(404,'Photo unavailable.');
      const [,id,slotStr]=match,slot=Number(slotStr);
      const state=await load();
      const ev=state.events.find(e=>e.id===id);
      const photo=ev?.memoryPhotos?.find(p=>p.slot===slot);
      if(!photo)fail(404,'Photo unavailable.');
      const stream=await store.media(photoKey(id,slot));
      res.writeHead(200,{
        'Content-Type':photo.type,'Content-Length':photo.size,
        'Cache-Control':'private, max-age=604800, immutable',
        'Content-Security-Policy':"sandbox; default-src 'none'"
      });
      await pipeline(stream,res);
      return;
    }
    if(req.method!=='POST')fail(405,'Action unavailable.');
    const limit=path==='planner/event-photo'?6*1024*1024:path==='planner/import-ics'?512000:64000;
    const data=await payload(req,limit);
    rate(u+':planner',90,60000);

    if(path==='planner/gcal-feed'){
      const action=data.action;
      if(!['enable','rotate','disable'].includes(action))fail(400,'Invalid calendar sync action.');
      let feed;
      await serialize(async()=>{
        const state=await load();
        if(action==='disable'){
          state.calendarFeed={enabled:false,token:'',rotatedAt:Date.now()};
        }else if(action==='rotate'||!state.calendarFeed?.token){
          state.calendarFeed={enabled:true,token:randomBytes(32).toString('hex'),rotatedAt:Date.now()};
        }else{
          state.calendarFeed.enabled=true;
        }
        feed=state.calendarFeed;
        await commit(state);
      });
      return json(200,{calendarFeed:feed,version:(await load()).version});
    }

    if(path==='planner/import-ics'){
      if(typeof data.ics!=='string'||!data.ics.trim())fail(400,'Choose a Google Calendar .ics file to import.');
      const fallbackTz=offsetFormatter(data.timeZone)?.resolvedOptions().timeZone||'';
      const owner=validOwner(data.owner,members)?data.owner:'Both';
      const parsed=parseIcsEvents(data.ics,fallbackTz);
      if(!parsed.length)fail(400,'No calendar events were found in that .ics file.');
      let imported=0,skipped=0;
      await serialize(async()=>{
        const state=await load();
        const existingUids=new Set(state.events.map(e=>e.externalUid).filter(Boolean));
        const existingSigs=new Set(state.events.map(e=>`${e.title.toLowerCase()}|${e.startDate}|${e.startTime||''}`));
        const now=Date.now();
        for(const item of parsed){
          if(state.events.length>=350){skipped++;continue;}
          const allDay=item.start.allDay===true;
          let endDate=item.start.date;
          let endTime='';
          if(item.end){
            if(allDay){
              const inclusiveEnd=addDays(item.end.date,-1);
              endDate=inclusiveEnd>=item.start.date?inclusiveEnd:item.start.date;
            }else{
              endDate=item.end.date>=item.start.date?item.end.date:item.start.date;
              endTime=item.end.time||'';
            }
          }
          const sig=`${item.title.toLowerCase()}|${item.start.date}|${item.start.time||''}`;
          if((item.uid&&existingUids.has(item.uid))||existingSigs.has(sig)){skipped++;continue;}
          const ev={
            id:randomBytes(16).toString('hex'),
            title:item.title,description:item.description||'',location:item.location||'',
            startDate:item.start.date,endDate,
            startTime:allDay?'':(item.start.time||'09:00'),endTime:allDay?'':endTime,allDay,
            recurrence:sanitizeRecurrence(item.recurrence),
            owner,color:memberColor(owner,members),
            category:'other',isDatePlan:false,status:'confirmed',
            proposedBy:u,confirmedBy:u,budget:'',proposals:[],itinerary:[],checklist:[],
            reminders:[60],alarmReminder:false,timeZone:item.start.timeZone||fallbackTz||undefined,
            memoryNote:'',memoryPhotos:[],memoryAlbumIds:[],linkedMessageId:'',
            externalUid:item.uid||'',createdBy:u,createdAt:now,updatedAt:now
          };
          state.events.push(ev);
          if(item.uid)existingUids.add(item.uid);
          existingSigs.add(sig);
          imported++;
        }
        if(imported)await commit(state);
      });
      return json(200,{imported,skipped,total:parsed.length,version:(await load()).version});
    }

    if(path==='planner/event'){
      const title=cleanText(data.title,120);
      if(!title)fail(400,'Enter an event title.');
      if(!isDate(data.startDate))fail(400,'Choose a valid start date.');
      const endDate=isDate(data.endDate)&&data.endDate>=data.startDate?data.endDate:data.startDate;
      const allDay=data.allDay===true;
      const startTime=allDay?'':(timeRe.test(data.startTime||'')?data.startTime:'09:00');
      const endTime=allDay?'':(timeRe.test(data.endTime||'')?data.endTime:'');
      const isDatePlan=data.isDatePlan===true;
      const owner=validOwner(data.owner,members)?data.owner:(isDatePlan?'Both':u);
      const color=colors.has(data.color)?data.color:memberColor(owner,members);
      const category=categories.has(data.category)?data.category:(isDatePlan?'date':'personal');
      const status=statuses.has(data.status)?data.status:(isDatePlan?'proposed':'confirmed');
      const description=cleanText(data.description,1200);
      const location=cleanText(data.location,160);
      const budget=cleanText(data.budget,60);
      const hasItinerary=Array.isArray(data.itinerary);
      const itinerary=hasItinerary?sanitizeItinerary(data.itinerary,members):[];
      const rawProposals=Array.isArray(data.proposals)?data.proposals.map(s=>cleanText(s,120)).filter(Boolean).slice(0,20):[];
      const proposals=rawProposals.length?rawProposals:itinerary.filter(s=>s.kind==='spot'||s.kind==='meetup').map(s=>s.title).slice(0,20);
      const checklist=sanitizeChecklist(data.checklist,members);
      const recurrence=sanitizeRecurrence(data.recurrence);
      const reminders=sanitizeReminders(data.reminders);
      const timeZone=offsetFormatter(data.timeZone)?.resolvedOptions().timeZone;
      const alarmReminder=data.alarmReminder===true;
      const memoryNote=cleanText(data.memoryNote,1500);
      const linkedMessageId=validId(data.linkedMessageId)?data.linkedMessageId:'';
      let created=false,saved,notifyKind='events';
      await serialize(async()=>{
        const state=await load();
        const existing=validId(data.id)?state.events.find(e=>e.id===data.id):null;
        const now=Date.now();
        if(existing){
          const nextItinerary=hasItinerary?itinerary:(Array.isArray(existing.itinerary)?existing.itinerary:[]);
          const nextProposals=rawProposals.length?rawProposals:nextItinerary.filter(s=>s.kind==='spot'||s.kind==='meetup').map(s=>s.title).slice(0,20);
          Object.assign(existing,{
            title,description,location,startDate:data.startDate,endDate,startTime,endTime,allDay,
            recurrence,owner,color,category,isDatePlan,status,budget,proposals:nextProposals,itinerary:nextItinerary,checklist,reminders,
            alarmReminder,memoryNote,updatedAt:now
          });
          if(!existing.timeZone&&timeZone)existing.timeZone=timeZone;
          if(status==='confirmed'&&!existing.confirmedBy)existing.confirmedBy=u;
          saved=existing;
        }else{
          if(state.events.length>=350)fail(409,'Remove older events before adding more.');
          created=true;
          saved={
            id:randomBytes(16).toString('hex'),
            title,description,location,startDate:data.startDate,endDate,startTime,endTime,allDay,
            recurrence,owner,color,category,isDatePlan,status,
            proposedBy:u,confirmedBy:status==='confirmed'?u:'',
            budget,proposals,itinerary,checklist,reminders,alarmReminder,
            timeZone,memoryNote,memoryPhotos:[],memoryAlbumIds:[],linkedMessageId,
            createdBy:u,createdAt:now,updatedAt:now
          };
          state.events.push(saved);
        }
        if(isDatePlan&&status==='proposed')notifyKind='proposals';
        await commit(state);
      });
      if(saved.owner==='Both'||others.includes(saved.owner)){
        const verb=created?(saved.isDatePlan&&saved.status==='proposed'?'suggested a plan':'added an event'):'updated an event';
        const targets=saved.owner==='Both'?others:[saved.owner];
        for(const target of targets){
          void pushPlanner(target,u,notifyKind,{
            eventId:saved.id,title:saved.title,
            body:`${u} ${verb} · ${saved.startDate}${saved.startTime?' at '+saved.startTime:''}`
          }).catch(()=>{});
        }
      }
      if(data.shareInChat===true){
        await shareToChat?.(u,saved);
      }
      const latestState=await load();
      return json(200,{event:saved,version:latestState.version,conflicts:findConflicts(latestState,{...saved,excludeEventId:saved.id})});
    }

    if(path==='planner/event-status'){
      if(!validId(data.id)||!statuses.has(data.status))fail(400,'Invalid event status.');
      let saved,prevStatus;
      await serialize(async()=>{
        const state=await load();
        const ev=state.events.find(e=>e.id===data.id);
        if(!ev)fail(404,'Event not found.');
        prevStatus=ev.status;
        ev.status=data.status;
        if(data.status==='confirmed')ev.confirmedBy=u;
        ev.updatedAt=Date.now();
        saved=ev;
        await commit(state);
      });
      if(prevStatus!==saved.status){
        const label=saved.status==='confirmed'?'confirmed':saved.status==='cancelled'?'declined / cancelled':saved.status;
        notifyOthers(saved.isDatePlan?'proposals':'events',{
          eventId:saved.id,title:saved.title,body:`${u} ${label} “${saved.title}”`
        });
      }
      return json(200,{event:saved,version:(await load()).version});
    }

    if(path==='planner/event-checklist'){
      if(!validId(data.id)||!validId(data.itemId))fail(400,'Invalid checklist item.');
      let saved;
      await serialize(async()=>{
        const state=await load();
        const ev=state.events.find(e=>e.id===data.id);
        if(!ev)fail(404,'Event not found.');
        const item=(ev.checklist||[]).find(c=>c.id===data.itemId);
        if(!item)fail(404,'Checklist item not found.');
        item.done=data.done===true;
        item.by=item.done?u:'';
        ev.updatedAt=Date.now();
        saved=ev;
        await commit(state);
      });
      return json(200,{event:saved,version:(await load()).version});
    }

    if(path==='planner/event-delete'){
      if(!validId(data.id))fail(400,'Invalid event.');
      let removed;
      await serialize(async()=>{
        const state=await load();
        const idx=state.events.findIndex(e=>e.id===data.id);
        if(idx<0)fail(404,'Event not found.');
        [removed]=state.events.splice(idx,1);
        await commit(state);
      });
      if(removed?.memoryPhotos?.length){
        await store.remove(removed.memoryPhotos.map(p=>photoKey(removed.id,p.slot))).catch(()=>{});
      }
      if(removed&&(removed.owner==='Both'||others.includes(removed.owner))){
        const targets=removed.owner==='Both'?others:[removed.owner];
        for(const target of targets){
          void pushPlanner(target,u,'events',{title:removed.title,body:`${u} removed “${removed.title}”`}).catch(()=>{});
        }
      }
      return json(200,{ok:true,version:(await load()).version});
    }

    if(path==='planner/event-share'){
      if(!validId(data.id))fail(400,'Invalid event.');
      const state=await load();
      const ev=state.events.find(e=>e.id===data.id);
      if(!ev)fail(404,'Event not found.');
      const message=await shareToChat?.(u,ev);
      return json(200,{ok:true,message,event:ev});
    }

    if(path==='planner/event-photo'){
      if(!validId(data.id))fail(400,'Invalid event.');
      const type=String(data.type||'image/jpeg').toLowerCase();
      if(!imageTypes.has(type)||typeof data.data!=='string')fail(415,'Choose a JPEG, PNG, or WebP photo.');
      const buf=Buffer.from(data.data,'base64');
      if(!isValidImage(type,buf))fail(415,'Choose a valid photo under 4 MB.');
      let saved,photo;
      await serialize(async()=>{
        const state=await load();
        const ev=state.events.find(e=>e.id===data.id);
        if(!ev)fail(404,'Event not found.');
        ev.memoryPhotos||=[];
        if(ev.memoryPhotos.length>=8)fail(409,'Up to 8 photos per event memory.');
        const slot=ev.memoryPhotos.reduce((m,p)=>Math.max(m,p.slot),-1)+1;
        await store.put(photoKey(ev.id,slot),buf,type);
        photo={slot,type,size:buf.length,name:cleanText(data.name,80)||'memory.jpg',addedBy:u,addedAt:Date.now()};
        ev.memoryPhotos.push(photo);
        ev.updatedAt=Date.now();
        saved=ev;
        await commit(state);
      });
      return json(200,{event:saved,photo,version:(await load()).version});
    }

    if(path==='planner/event-memory'){
      if(!validId(data.id))fail(400,'Invalid event.');
      let saved;
      await serialize(async()=>{
        const state=await load();
        const ev=state.events.find(e=>e.id===data.id);
        if(!ev)fail(404,'Event not found.');
        if(typeof data.memoryNote==='string')ev.memoryNote=cleanText(data.memoryNote,1500);
        if(validId(data.albumPhotoId)){
          ev.memoryAlbumIds||=[];
          if(!ev.memoryAlbumIds.includes(data.albumPhotoId))ev.memoryAlbumIds.push(data.albumPhotoId);
        }
        ev.updatedAt=Date.now();
        saved=ev;
        await commit(state);
      });
      return json(200,{event:saved,version:(await load()).version});
    }

    if(path==='planner/milestone'){
      const title=cleanText(data.title,90);
      if(!title||!isDate(data.date))fail(400,'Enter a title and valid date.');
      const kind=milestoneKinds.has(data.kind)?data.kind:'custom';
      const recurring=milestoneRecur.has(data.recurring)?data.recurring:(kind==='monthsary'?'monthly':kind==='vacation'?'none':'yearly');
      const color=colors.has(data.color)?data.color:'rose';
      const note=cleanText(data.note,240);
      let saved;
      await serialize(async()=>{
        const state=await load();
        const existing=validId(data.id)?state.milestones.find(m=>m.id===data.id):null;
        if(existing){
          Object.assign(existing,{title,date:data.date,kind,recurring,color,note});
          saved=existing;
        }else{
          if(state.milestones.length>=100)fail(409,'Milestone limit reached.');
          saved={id:randomBytes(16).toString('hex'),title,date:data.date,kind,recurring,color,note,createdBy:u,createdAt:Date.now()};
          state.milestones.push(saved);
        }
        await commit(state);
      });
      return json(200,{milestone:saved,version:(await load()).version});
    }

    if(path==='planner/milestone-delete'){
      if(!validId(data.id))fail(400,'Invalid milestone.');
      await serialize(async()=>{
        const state=await load();
        const idx=state.milestones.findIndex(m=>m.id===data.id);
        if(idx<0)fail(404,'Milestone not found.');
        state.milestones.splice(idx,1);
        await commit(state);
      });
      return json(200,{ok:true,version:(await load()).version});
    }

    if(path==='planner/task'){
      const title=cleanText(data.title,140);
      if(!title)fail(400,'Enter a task title.');
      const notes=cleanText(data.notes,600);
      const assignee=validOwner(data.assignee,members)?data.assignee:'Both';
      const dueDate=isDate(data.dueDate)?data.dueDate:'';
      const dueTime=dueDate&&timeRe.test(data.dueTime||'')?data.dueTime:'';
      const priority=priorities.has(data.priority)?data.priority:'medium';
      const subtasks=sanitizeChecklist(data.subtasks,members);
      let saved,created=false;
      await serialize(async()=>{
        const state=await load();
        const existing=validId(data.id)?state.tasks.find(t=>t.id===data.id):null;
        const now=Date.now();
        if(existing){
          Object.assign(existing,{title,notes,assignee,dueDate,dueTime,priority,subtasks,updatedAt:now});
          if(typeof data.done==='boolean'){existing.done=data.done;existing.completedAt=data.done?now:null;}
          saved=existing;
        }else{
          if(state.tasks.length>=350)fail(409,'Remove completed tasks before adding more.');
          created=true;
          saved={id:randomBytes(16).toString('hex'),title,notes,assignee,dueDate,dueTime,priority,
            done:false,completedAt:null,subtasks,createdBy:u,createdAt:now,updatedAt:now};
          state.tasks.push(saved);
        }
        await commit(state);
      });
      if(created&&(saved.assignee==='Both'||others.includes(saved.assignee))){
        const targets=saved.assignee==='Both'?others:[saved.assignee];
        for(const target of targets){
          void pushPlanner(target,u,'tasks',{title:'New task · '+saved.title,
            body:`${u} added a task${saved.dueDate?' · Due '+saved.dueDate:''}`}).catch(()=>{});
        }
      }
      return json(200,{task:saved,version:(await load()).version});
    }

    if(path==='planner/task-toggle'){
      if(!validId(data.id))fail(400,'Invalid task.');
      let saved;
      await serialize(async()=>{
        const state=await load();
        const task=state.tasks.find(t=>t.id===data.id);
        if(!task)fail(404,'Task not found.');
        if(validId(data.subtaskId)){
          const sub=(task.subtasks||[]).find(s=>s.id===data.subtaskId);
          if(!sub)fail(404,'Subtask not found.');
          sub.done=data.done===true;
        }else{
          task.done=data.done===true;
          task.completedAt=task.done?Date.now():null;
        }
        task.updatedAt=Date.now();
        saved=task;
        await commit(state);
      });
      return json(200,{task:saved,version:(await load()).version});
    }

    if(path==='planner/task-delete'){
      if(!validId(data.id))fail(400,'Invalid task.');
      await serialize(async()=>{
        const state=await load();
        const idx=state.tasks.findIndex(t=>t.id===data.id);
        if(idx<0)fail(404,'Task not found.');
        state.tasks.splice(idx,1);
        await commit(state);
      });
      return json(200,{ok:true,version:(await load()).version});
    }

    if(path==='planner/availability'){
      const status=availStatuses.has(data.status)?data.status:'busy';
      const label=cleanText(data.label,80);
      const recurring=data.recurring===true;
      const days=recurring?[...new Set((Array.isArray(data.days)?data.days:[]).map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=6))].sort():[];
      if(recurring&&!days.length)fail(400,'Pick at least one weekday.');
      const startDate=recurring?'':data.startDate;
      if(!recurring&&!isDate(startDate))fail(400,'Choose a valid date.');
      const endDate=recurring?'':(isDate(data.endDate)&&data.endDate>=startDate?data.endDate:startDate);
      const allDay=data.allDay===true;
      const startTime=allDay?'':(timeRe.test(data.startTime||'')?data.startTime:'09:00');
      const endTime=allDay?'':(timeRe.test(data.endTime||'')?data.endTime:'17:00');
      let saved;
      await serialize(async()=>{
        const state=await load();
        const existing=validId(data.id)?state.availability.find(a=>a.id===data.id&&a.user===u):null;
        if(existing){
          Object.assign(existing,{status,label,recurring,days,startDate,endDate,allDay,startTime,endTime});
          saved=existing;
        }else{
          if(state.availability.length>=160)fail(409,'Remove older schedule entries first.');
          saved={id:randomBytes(16).toString('hex'),user:u,status,label,recurring,days,startDate,endDate,allDay,startTime,endTime,createdAt:Date.now()};
          state.availability.push(saved);
        }
        await commit(state);
      });
      return json(200,{entry:saved,version:(await load()).version});
    }

    if(path==='planner/availability-delete'){
      if(!validId(data.id))fail(400,'Invalid availability entry.');
      await serialize(async()=>{
        const state=await load();
        const idx=state.availability.findIndex(a=>a.id===data.id);
        if(idx<0)fail(404,'Availability entry not found.');
        state.availability.splice(idx,1);
        await commit(state);
      });
      return json(200,{ok:true,version:(await load()).version});
    }

    if(path==='planner/bucket'){
      const title=cleanText(data.title,140);
      if(!title)fail(400,'Enter a bucket list idea.');
      const category=bucketCats.has(data.category)?data.category:'places';
      const notes=cleanText(data.notes,600);
      const location=cleanText(data.location,140);
      const estimatedBudget=cleanText(data.estimatedBudget,60);
      let saved;
      await serialize(async()=>{
        const state=await load();
        const existing=validId(data.id)?state.bucket.find(b=>b.id===data.id):null;
        if(existing){
          Object.assign(existing,{title,category,notes,location,estimatedBudget});
          if(typeof data.done==='boolean'){
            existing.done=data.done;
            existing.completedDate=data.done?(isDate(data.completedDate)?data.completedDate:todayDateStr()):'';
          }
          saved=existing;
        }else{
          if(state.bucket.length>=220)fail(409,'Bucket list limit reached.');
          saved={id:randomBytes(16).toString('hex'),title,category,notes,location,estimatedBudget,
            done:false,completedDate:'',scheduledEventId:'',createdBy:u,createdAt:Date.now()};
          state.bucket.push(saved);
        }
        await commit(state);
      });
      return json(200,{item:saved,version:(await load()).version});
    }

    if(path==='planner/bucket-toggle'){
      if(!validId(data.id))fail(400,'Invalid bucket item.');
      let saved;
      await serialize(async()=>{
        const state=await load();
        const item=state.bucket.find(b=>b.id===data.id);
        if(!item)fail(404,'Bucket item not found.');
        item.done=data.done===true;
        item.completedDate=item.done?(isDate(data.completedDate)?data.completedDate:todayDateStr()):'';
        saved=item;
        await commit(state);
      });
      return json(200,{item:saved,version:(await load()).version});
    }

    if(path==='planner/bucket-convert'){
      if(!validId(data.id)||!isDate(data.startDate))fail(400,'Choose a date to schedule this dream.');
      let savedEvent,savedItem;
      await serialize(async()=>{
        const state=await load();
        const item=state.bucket.find(b=>b.id===data.id);
        if(!item)fail(404,'Bucket item not found.');
        const now=Date.now();
        savedEvent={
          id:randomBytes(16).toString('hex'),
          title:item.title,description:item.notes,location:item.location,
          startDate:data.startDate,endDate:isDate(data.endDate)&&data.endDate>=data.startDate?data.endDate:data.startDate,
          startTime:data.allDay?'':(timeRe.test(data.startTime||'')?data.startTime:'18:00'),
          endTime:data.allDay?'':(timeRe.test(data.endTime||'')?data.endTime:''),
          allDay:data.allDay===true,
          recurrence:{freq:'none',interval:1,days:[],until:''},
          owner:'Both',color:'rose',category:item.category==='travel'?'vacation':'date',
          isDatePlan:true,status:'proposed',proposedBy:u,confirmedBy:'',
          budget:item.estimatedBudget,proposals:item.location?[item.location]:[],
          itinerary:[{
            id:randomBytes(16).toString('hex'),
            kind:'spot',title:item.title,location:item.location||'',
            startTime:data.allDay?'':(timeRe.test(data.startTime||'')?data.startTime:'18:00'),
            endTime:data.allDay?'':(timeRe.test(data.endTime||'')?data.endTime:''),
            who:'Both',notes:item.notes||'',cost:item.estimatedBudget||''
          }],
          checklist:[],reminders:[60,1440],alarmReminder:false,
          memoryNote:'',memoryPhotos:[],memoryAlbumIds:[],linkedMessageId:'',
          createdBy:u,createdAt:now,updatedAt:now
        };
        state.events.push(savedEvent);
        item.scheduledEventId=savedEvent.id;
        savedItem=item;
        await commit(state);
      });
      notifyOthers('proposals',{
        eventId:savedEvent.id,title:savedEvent.title,
        body:`${u} scheduled a bucket list plan for ${savedEvent.startDate}`
      });
      return json(200,{event:savedEvent,item:savedItem,version:(await load()).version});
    }

    if(path==='planner/bucket-delete'){
      if(!validId(data.id))fail(400,'Invalid bucket item.');
      await serialize(async()=>{
        const state=await load();
        const idx=state.bucket.findIndex(b=>b.id===data.id);
        if(idx<0)fail(404,'Bucket item not found.');
        state.bucket.splice(idx,1);
        await commit(state);
      });
      return json(200,{ok:true,version:(await load()).version});
    }

    if(path==='planner/prefs'){
      let saved;
      await serialize(async()=>{
        const state=await load();
        const current={...defaultPrefs(),...(state.prefs[u]||{})};
        for(const key of ['events','reminders','tasks','proposals','chatStrip']){
          if(typeof data[key]==='boolean')current[key]=data[key];
        }
        state.prefs[u]=current;
        saved=current;
        await commit(state);
      });
      return json(200,{prefs:saved,version:(await load()).version});
    }

    fail(404,'Planner action unavailable.');
  }

  async function servePublicFeed(token,res){
    if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)){
      res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});
      res.end('Calendar feed not found.');
      return;
    }
    const state=await load();
    const stored=state.calendarFeed?.enabled&&/^[a-f0-9]{64}$/.test(state.calendarFeed?.token||'')?state.calendarFeed.token:'';
    if(!stored||!timingSafeEqual(Buffer.from(token,'ascii'),Buffer.from(stored,'ascii'))){
      res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});
      res.end('Calendar feed not found.');
      return;
    }
    const ics=buildCalendarIcs(state,{calName:(await getRoomTitle?.())||'Haru Planner'});
    res.writeHead(200,{
      'Content-Type':'text/calendar; charset=utf-8',
      'Content-Disposition':'inline; filename="haru-planner.ics"',
      'Cache-Control':'private, max-age=300'
    });
    res.end(ics);
  }

  return {
    handle,
    checkReminders,
    servePublicFeed,
    async summary(u){return buildSummary(await load(),u);},
    async version(){return (await load()).version;}
  };
}
