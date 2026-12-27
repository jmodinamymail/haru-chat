(() => {
 'use strict';
 if (window.__hjPlannerReady || !['/', '/chat', '/chat/'].includes(location.pathname)) return;
 window.__hjPlannerReady = true;

 const getApi = () => window.__haruConvId ? '/api/haru/c/' + encodeURIComponent(window.__haruConvId) + '/planner' : '';
 const DAY_NAMES = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
 const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];
 const MONTH_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
 const SWATCHES = ['rose','sage','amber','sky','lavender','coral','plum','teal'];
 const CATEGORIES = [
  ['personal','Personal'],['work','Work'],['school','School'],['errand','Errand'],
  ['date','Date'],['outing','Outing'],['vacation','Trip'],['milestone','Milestone'],['other','Other']
 ];
 const REMINDER_PRESETS = [
  [0,'At start'],[15,'15 min'],[60,'1 hr'],[180,'3 hrs'],[1440,'1 day'],[4320,'3 days']
 ];
 const BUCKET_CATS = [
  ['places','Places'],['activities','Activities'],['food','Food'],['travel','Travel'],['goals','Goals']
 ];
 const STOP_KINDS = {
  departure:{label:'Departure', short:'Depart', hint:'Planned time leaving home or starting out', color:'var(--pl-sky)', defaultMins:15,
   icon:{fill:'M5.5 19.5V8.5a4 4 0 0 1 8 0v11h-8Z', d:'M4 19.5h11M5.5 19.5V8.5a4 4 0 0 1 8 0v2.2M13.5 13.5h7m-3-3 3 3-3 3'}, placeholder:'Leave home, head out…'},
  travel:{label:'Travel', short:'Travel', hint:'Allotted commute, drive, or transit time', color:'var(--pl-amber)', defaultMins:40,
   icon:{fill:'M6.5 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM17.5 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z', op:'0.28', d:'M6.5 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM17.5 10a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM9 16.5h4.2a2.8 2.8 0 0 0 0-5.6h-2.4a2.8 2.8 0 0 1 0-5.6H15'}, placeholder:'Travel to meetup / next spot…'},
  meetup:{label:'Meetup', short:'Meetup', hint:'Where both of you meet up together', color:'var(--pl-hazel)', defaultMins:20,
   icon:{fill:'M12 21c-4.2-3.4-7-6.8-7-10.6a7 7 0 1 1 14 0C19 14.2 16.2 17.6 12 21Z', d:'M12 21c-4.2-3.4-7-6.8-7-10.6a7 7 0 1 1 14 0C19 14.2 16.2 17.6 12 21Z', solid:'M12 13.4c-1-.8-2.4-1.8-2.4-3a1.4 1.4 0 0 1 2.4-1 1.4 1.4 0 0 1 2.4 1c0 1.2-1.4 2.2-2.4 3Z'}, placeholder:'Meet at coffee shop, station, lobby…'},
  spot:{label:'Spot / Activity', short:'Spot', hint:'An actual place, meal, or activity together', color:'var(--pl-both)', defaultMins:90,
   icon:{fill:'M5 10h11v4a5.5 5.5 0 0 1-11 0v-4Z', d:'M5 10h11v4a5.5 5.5 0 0 1-11 0v-4ZM16 11h1.8a2.2 2.2 0 0 1 0 4.4H15.8M4 19.5h13M8.5 6.8c0-1.1 1-1.3 1-2.3M12.5 6.8c0-1.1 1-1.3 1-2.3'}, placeholder:'Dinner, museum, café, sunset walk…'},
  home:{label:'Going Home', short:'Home', hint:'Heading back home safely at the end', color:'var(--pl-plum)', defaultMins:45,
   icon:{fill:'M5.5 11.2 12 5.5l6.5 5.7V19a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19v-7.8Z', d:'M3.5 11.5 12 4.5l8.5 7M5.5 10.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-8.5M10 20.5v-4.5a2 2 0 0 1 4 0v4.5'}, placeholder:'Ride home, drop-off, arrive home…'}
 };
 const STOP_ORDER = ['departure','travel','meetup','spot','home'];

 /* Bespoke Editorial Duotone Iconography (tailored for Hazel & Josh Planner) */
 const ICONS = {
  back:{d:'M15.5 5.5 9 12l6.5 6.5'},
  close:{d:'M7.5 7.5 16.5 16.5M16.5 7.5 7.5 16.5'},
  plus:{fill:'M12 4.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15Z', op:'0.13', d:'M12 7v10M7 12h10'},
  plusBare:{d:'M12 6v12M6 12h12'},
  bell:{fill:'M12 4a5.5 5.5 0 0 0-5.5 5.5c0 4.2-1.8 5.8-2.5 6.8h16c-.7-1-2.5-2.6-2.5-6.8A5.5 5.5 0 0 0 12 4Z', d:'M12 4a5.5 5.5 0 0 0-5.5 5.5c0 4.2-1.8 5.8-2.5 6.8h16c-.7-1-2.5-2.6-2.5-6.8A5.5 5.5 0 0 0 12 4ZM9.8 19.5a2.4 2.4 0 0 0 4.4 0'},
  cal:{fill:'M4 8.5h16V7a2.5 2.5 0 0 0-2.5-2.5h-11A2.5 2.5 0 0 0 4 7v1.5ZM14.5 19.5V15H19l-4.5 4.5Z', d:'M4 8.5h16M8 3v3M16 3v3M6.5 4.5h11A2.5 2.5 0 0 1 20 7v8l-5 5H6.5A2.5 2.5 0 0 1 4 17.5V7a2.5 2.5 0 0 1 2.5-2.5ZM14.5 20v-4.5a.5.5 0 0 1 .5-.5H20', solid:'M9.5 15c-.9-.6-2-1.5-2-2.4a1.2 1.2 0 0 1 2-.9 1.2 1.2 0 0 1 2 .9c0 .9-1.1 1.8-2 2.4Z'},
  clock:{fill:'M12 12V6a6 6 0 0 1 6 6h-6Z', op:'0.26', d:'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 7.5V12l3.2 2'},
  heart:{fill:'M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4V7.5Z', d:'M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4V7.5Z', solid:'M12 15.6c-1.5-1.1-3.4-2.5-3.4-4.1a2 2 0 0 1 3.4-1.4 2 2 0 0 1 3.4 1.4c0 1.6-1.9 3-3.4 4.1Z'},
  check:{fill:'M5.5 6.5h13a1.5 1.5 0 0 1 1.5 1.5v10.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a1.5 1.5 0 0 1 1.5-1.5Z', d:'M9 4h6a1.5 1.5 0 0 1 0 3H9a1.5 1.5 0 0 1 0-3ZM6.5 5.5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-11a2 2 0 0 0-2-2h-.5M8.6 13.4l2.3 2.3 4.8-4.9'},
  free:{fill:'M12 7.2a5.5 5.5 0 0 1 0 9.6 5.5 5.5 0 0 1 0-9.6Z', op:'0.34', d:'M9 17.5a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11ZM15 17.5a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11Z'},
  spark:{fill:'M11 3.5 13.1 9l5.4 2-5.4 2-2.1 5.5L8.9 13l-5.4-2 5.4-2Z', d:'M11 3.5 13.1 9l5.4 2-5.4 2-2.1 5.5L8.9 13l-5.4-2 5.4-2Z', solid:'M18.6 15.2l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7ZM18.2 4.2l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5Z'},
  chevL:{d:'M14.5 6.5 9 12l5.5 5.5'},
  chevR:{d:'M9.5 6.5 15 12l-5.5 5.5'},
  chevD:{d:'M6.5 9.5 12 15l5.5-5.5'},
  arrowR:{d:'M5 12h13.5m-5-5 5.2 5-5.2 5'},
  arrowL:{d:'M19 12H5.5m5-5L5.3 12l5.2 5'},
  up:{fill:'M12 8.5 7.5 13.5h9L12 8.5Z', op:'0.22', d:'M6.5 5.5h11M12 9v9.5M8.2 12.8 12 9l3.8 3.8'},
  down:{fill:'M12 15.5 7.5 10.5h9L12 15.5Z', op:'0.22', d:'M6.5 18.5h11M12 15V5.5M8.2 11.2 12 15l3.8-3.8'},
  edit:{fill:'M15.8 4.8 19.2 8.2 9.4 18 5.2 18.8 6 14.6Z', d:'M15.8 4.8a2.2 2.2 0 0 1 3.4 3.4L9.4 18 5 19l1-4.4 9.8-9.8ZM13.6 7l3.4 3.4M14 19.5h5.5'},
  gear:{fill:'M5 12.2a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM12 6.2a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM19 13.8a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z', op:'0.28', d:'M5 4v8m0 4v4M12 4v2m0 4v10M19 4v10m0 4v2M5 12.2a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8ZM12 6.2a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8ZM19 13.8a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8Z'},
  more:{fill:'M5.5 10.2h2.8a1.2 1.2 0 0 1 1.2 1.2v1.2a1.2 1.2 0 0 1-1.2 1.2H5.5a1.2 1.2 0 0 1-1.2-1.2v-1.2a1.2 1.2 0 0 1 1.2-1.2Zm5.1 0h2.8a1.2 1.2 0 0 1 1.2 1.2v1.2a1.2 1.2 0 0 1-1.2 1.2h-2.8a1.2 1.2 0 0 1-1.2-1.2v-1.2a1.2 1.2 0 0 1 1.2-1.2Zm5.1 0h2.8a1.2 1.2 0 0 1 1.2 1.2v1.2a1.2 1.2 0 0 1-1.2 1.2h-2.8a1.2 1.2 0 0 1-1.2-1.2v-1.2a1.2 1.2 0 0 1 1.2-1.2Z', op:'0.3', d:'M6.2 12h1.4M11.3 12h1.4M16.4 12h1.4'},
  share:{fill:'M20 4.5 10.2 14.3 4.2 11l15.8-6.5Z', d:'M20 4.5 13.6 19.8 10.2 14.3 4.2 11 20 4.5ZM10.2 14.3 20 4.5'},
  alarm:{fill:'M12 6a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15Z', d:'M12 6a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15ZM12 9.5v4l2.8 1.8M5.2 4 3 6.2M18.8 4 21 6.2'},
  pin:{fill:'M12 21c-4.2-3.4-7-6.8-7-10.6a7 7 0 1 1 14 0C19 14.2 16.2 17.6 12 21Z', d:'M12 21c-4.2-3.4-7-6.8-7-10.6a7 7 0 1 1 14 0C19 14.2 16.2 17.6 12 21ZM12 12.6a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6Z'},
  trash:{fill:'M6.8 7h10.4l-.8 12.2a1.8 1.8 0 0 1-1.8 1.7H9.4a1.8 1.8 0 0 1-1.8-1.7L6.8 7Z', d:'M4.5 7h15M9.5 7V4.8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7M6.8 7l.8 12.2a1.8 1.8 0 0 0 1.8 1.7h5.2a1.8 1.8 0 0 0 1.8-1.7L17.2 7'},
  sync:{d:'M19.5 7.5v4.5H15M4.5 16.5V12H9M5.8 9.2A7 7 0 0 1 18 7.4l1.5 1.6M18.2 14.8A7 7 0 0 1 6 16.6L4.5 15'},
  gcal:{fill:'M4.5 9h15v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V9Z', d:'M4.5 9h15M8 3.5v3M16 3.5v3M6.5 5h11a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM12 12v4.8M9.6 14.4h4.8'},
  download:{fill:'M6 4h8l4 4v11.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 19.5V5.5A1.5 1.5 0 0 1 6.5 4Z', op:'0.14', d:'M14 4v4h4M12 10.5v6.2m-2.8-2.6L12 17l2.8-2.9M6.5 4H14l4 4v11a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z'},
  upload:{d:'M12 15.5V4.5m0 0-3.8 3.8M12 4.5l3.8 3.8M4.5 18.5h15'},
  /* Scope, Status, Category & Feature-Specific Editorial Icons (Zero Dots!) */
  scopeAll:{fill:'M12 3.5 14.8 9.2 20.5 12l-5.7 2.8L12 20.5l-2.8-5.7L3.5 12l5.7-2.8Z', op:'0.22', d:'M12 3.5 14.8 9.2 20.5 12l-5.7 2.8L12 20.5l-2.8-5.7L3.5 12l5.7-2.8Z'},
  scopeHazel:{fill:'M12 5.2a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6Z', op:'0.26', d:'M12 5.2a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6ZM6 19.2c1.1-3.1 3.3-4.7 6-4.7s4.9 1.6 6 4.7'},
  scopeJosh:{fill:'M12 5.2a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6Z', op:'0.26', d:'M12 5.2a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6ZM6.5 19.2c.9-2.8 2.9-4.4 5.5-4.4s4.6 1.6 5.5 4.4M10 15l2 2 2-2'},
  scopeBoth:{fill:'M9.2 12a4.2 4.2 0 1 1 8.4 0 4.2 4.2 0 0 1-8.4 0Z', op:'0.2', d:'M9 16.2a4.2 4.2 0 1 1 0-8.4 4.2 4.2 0 0 1 0 8.4ZM15 16.2a4.2 4.2 0 1 1 0-8.4 4.2 4.2 0 0 1 0 8.4Z'},
  availOpen:{fill:'M12 3.8 19 6.6v5.2c0 4.5-3 7.5-7 8.8-4-1.3-7-4.3-7-8.8V6.6l7-2.8Z', op:'0.22', d:'M12 3.8 19 6.6v5.2c0 4.5-3 7.5-7 8.8-4-1.3-7-4.3-7-8.8V6.6l7-2.8ZM8.8 12.2l2.1 2.1 4.4-4.5'},
  availWarn:{fill:'M12 3.8 20.2 12 12 20.2 3.8 12 12 3.8Z', op:'0.22', d:'M12 3.8 20.2 12 12 20.2 3.8 12 12 3.8ZM12 8.2v4.3', solid:'M12 15.8a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z'},
  milestone:{fill:'M12 20.2c-2.6-1.8-8-5.9-8-10.6a4.8 4.8 0 0 1 8-3.5 4.8 4.8 0 0 1 8 3.5c0 4.7-5.4 8.8-8 10.6Z', op:'0.24', d:'M12 20.2c-2.6-1.8-8-5.9-8-10.6a4.8 4.8 0 0 1 8-3.5 4.8 4.8 0 0 1 8 3.5c0 4.7-5.4 8.8-8 10.6Z', solid:'M16.2 7.2l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5Z'},
  rangeSpan:{fill:'M4 9h6v9H4V9Zm10 0h6v9h-6V9Z', op:'0.18', d:'M4.5 6.5h5a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1ZM14.5 6.5h5a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1ZM8.5 12h7m-2-2 2 2-2 2'},
  departSync:{fill:'M12 15.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z', op:'0.24', d:'M5 4.5c0 4.5 7 4.2 7 9.5M19 4.5c0 4.5-7 4.2-7 9.5M12 14.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z'},
  photo:{fill:'M4.5 6.5h15v11h-15v-11Z', op:'0.15', d:'M4.5 6.5h15a1.5 1.5 0 0 1 1.5 1.5v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5V8a1.5 1.5 0 0 1 1.5-1.5ZM4.5 16l4.2-4.2 3.2 3.2 2.5-2.4 5.1 4.4', solid:'M15.8 10.5a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4Z'},
  external:{d:'M14 5h5v5M19 5l-7.5 7.5M18 13.5V18a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V7.5A1.5 1.5 0 0 1 6 6h4.5'},
  checkMini:{d:'M5.5 12.5 10 17l8.5-9.5'},
  catPlaces:{fill:'M4.5 18 9.8 10.5 13.8 15l2.4-3 3.3 6h-15Z', op:'0.22', d:'M4.5 18 9.8 10.5 13.8 15l2.4-3 3.3 6h-15Z', solid:'M16.2 8.2a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z'},
  catActivities:{fill:'M4 8.5h16v7H4v-7Z', op:'0.16', d:'M4 8a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 20 8v2a2 2 0 0 0 0 4v2a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16v-2a2 2 0 0 0 0-4V8ZM12 9.8l.7 1.6 1.7.2-1.3 1.1.4 1.7-1.5-.9-1.5.9.4-1.7-1.3-1.1 1.7-.2Z'},
  catFood:{fill:'M4.5 12h15a7.5 7.5 0 0 1-15 0Z', op:'0.2', d:'M4.5 12h15a7.5 7.5 0 0 1-15 0ZM8 19.5h8M9 8.5c0-1 .9-1.2.9-2.2M12.5 8.5c0-1 .9-1.2.9-2.2M16 8.5c0-1 .9-1.2.9-2.2'},
  catTravel:{fill:'M4 11.5 20 4.5 14 20l-2.6-5.6L4 11.5Z', op:'0.2', d:'M4 11.5 20 4.5 14 20l-2.6-5.6L4 11.5ZM11.4 14.4 20 4.5'},
  catGoals:{fill:'M7 4.5h10.5l-2.2 4 2.2 4H7v-8Z', op:'0.22', d:'M7 20V4.5h10.5l-2.2 4 2.2 4H7M4.5 20h5'},
  presetAnniv:{fill:'M9 12.5a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0Z', op:'0.18', d:'M8.8 17a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9ZM15.2 17a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9Z', solid:'M12 4.2l.8 1.6 1.6.8-1.6.8-.8 1.6-.8-1.6-1.6-.8 1.6-.8Z'},
  presetMonth:{fill:'M15.8 15.8A6.8 6.8 0 0 1 8.2 8.2a6.8 6.8 0 1 0 7.6 7.6Z', op:'0.24', d:'M16.5 15.2A6.6 6.6 0 0 1 8.8 7.5a6.8 6.8 0 1 0 7.7 7.7Z', solid:'M16.8 6.2l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6Z'},
  presetBday:{fill:'M5 13h14v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-6Z', op:'0.2', d:'M5 13h14v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-6ZM5 15.8c1.8 0 1.8-1.2 3.5-1.2s1.8 1.2 3.5 1.2 1.8-1.2 3.5-1.2 1.8 1.2 3.5 1.2M12 13V9.5', solid:'M12 4.5c1.1 1.3 1.6 2.1 1.6 2.9a1.6 1.6 0 1 1-3.2 0c0-.8.5-1.6 1.6-2.9Z'},
  presetTrip:{fill:'M5.5 8.5h13a1.5 1.5 0 0 1 1.5 1.5v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a1.5 1.5 0 0 1 1.5-1.5Z', op:'0.18', d:'M5.5 8.5h13a1.5 1.5 0 0 1 1.5 1.5v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a1.5 1.5 0 0 1 1.5-1.5ZM9 8.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2.5M9 8.5V20M15 8.5V20'}
 };

 const style = document.createElement('style');
 style.textContent = `
  :root{
   --pl-bg-a:#f9f5f6;--pl-bg-b:#f2eaed;--pl-surface:rgba(252,249,250,.90);--pl-card:rgba(255,254,254,.94);
   --pl-tonal:rgba(82,34,54,.052);--pl-tonal-hi:rgba(255,253,253,.92);
   --pl-well:rgba(82,34,54,.052);--pl-well-hi:rgba(82,34,54,.095);--pl-ink:#321924;--pl-muted:#775a66;
   --pl-accent:#9e2d56;--pl-on-accent:#ffffff;--pl-rim:rgba(255,255,255,.94);
   --pl-hairline:rgba(82,34,54,.085);--pl-line:rgba(82,34,54,.13);--pl-shadow:rgba(48,18,32,.06);
   --pl-hazel:#a82d5a;--pl-josh:#2b5f8f;--pl-both:#266b4c;
   --pl-ok:#226b49;--pl-warn:#8c5310;--pl-danger:#ab2443;
   --pl-sky:#2b5f8f;--pl-amber:#8c5310;--pl-plum:#6e2f5e;
   --pl-sw-rose:#a82d5a;--pl-sw-sage:#2c6e4f;--pl-sw-amber:#8c5310;--pl-sw-sky:#2b5f8f;
   --pl-sw-lavender:#633d96;--pl-sw-coral:#ad4434;--pl-sw-plum:#6e2f5e;--pl-sw-teal:#1f686b;
  }
  @media(prefers-color-scheme:dark){
   html:not(.hj-themed-chat){
    --pl-bg-a:#161014;--pl-bg-b:#110c0f;--pl-surface:rgba(28,20,25,.90);--pl-card:rgba(36,26,32,.92);
    --pl-tonal:rgba(246,232,238,.058);--pl-tonal-hi:rgba(37,27,33,.92);
    --pl-well:rgba(246,232,238,.058);--pl-well-hi:rgba(246,232,238,.11);--pl-ink:#f6ecef;--pl-muted:#a58c97;
    --pl-accent:#eab0c6;--pl-on-accent:#1c1117;--pl-rim:rgba(246,232,238,.10);
    --pl-hairline:rgba(246,232,238,.085);--pl-line:rgba(246,232,238,.14);--pl-shadow:rgba(4,1,5,.44);
    --pl-hazel:#f0a3c0;--pl-josh:#8cc4f2;--pl-both:#7fd4aa;
    --pl-ok:#7fd4aa;--pl-warn:#e8bd7a;--pl-danger:#f28da2;
    --pl-sky:#8cc4f2;--pl-amber:#e8bd7a;--pl-plum:#d99ccc;
    --pl-sw-rose:#f0a3c0;--pl-sw-sage:#7fd4aa;--pl-sw-amber:#e8bd7a;--pl-sw-sky:#8cc4f2;
    --pl-sw-lavender:#c2a4f5;--pl-sw-coral:#f09c8d;--pl-sw-plum:#d99ccc;--pl-sw-teal:#7bd2d6;
   }
  }
  html.hj-themed-chat{
   --pl-bg-a:color-mix(in srgb,var(--hj-theme-glass) 52%,var(--hj-theme-base));
   --pl-bg-b:var(--hj-theme-base);
   --pl-surface:color-mix(in srgb,var(--hj-theme-glass) 90%,transparent);
   --pl-card:color-mix(in srgb,var(--hj-theme-glass) 96%,transparent);
   --pl-tonal:color-mix(in srgb,var(--hj-theme-action) 6.5%,var(--hj-theme-glass));
   --pl-tonal-hi:color-mix(in srgb,var(--hj-theme-glass) 96%,#ffffff);
   --pl-well:color-mix(in srgb,var(--hj-theme-action) 6.5%,transparent);
   --pl-well-hi:color-mix(in srgb,var(--hj-theme-action) 12%,transparent);
   --pl-ink:var(--hj-theme-action);
   --pl-muted:color-mix(in srgb,var(--hj-theme-action) 62%,var(--hj-theme-glass));
   --pl-accent:var(--hj-theme-action);--pl-on-accent:var(--hj-theme-action-ink);
   --pl-rim:color-mix(in srgb,var(--hj-theme-rim) 86%,transparent);
   --pl-hairline:color-mix(in srgb,var(--hj-theme-action) 9%,transparent);
   --pl-line:color-mix(in srgb,var(--hj-theme-action) 15%,transparent);
   --pl-shadow:color-mix(in srgb,var(--hj-theme-action) 8%,transparent);
  }
  @media(prefers-color-scheme:dark){
   html.hj-themed-chat{
    --pl-bg-a:color-mix(in srgb,var(--hj-theme-base) 88%,#0d090c);
    --pl-bg-b:color-mix(in srgb,var(--hj-theme-shade) 84%,#0a0709);
    --pl-card:color-mix(in srgb,var(--hj-theme-glass) 92%,#161014);
    --pl-tonal:color-mix(in srgb,var(--hj-theme-action) 7.5%,var(--hj-theme-base));
    --pl-tonal-hi:color-mix(in srgb,var(--hj-theme-glass) 92%,#1b1419);
    --pl-hazel:#f0a3c0;--pl-josh:#8cc4f2;--pl-both:#7fd4aa;
    --pl-ok:#7fd4aa;--pl-warn:#e8bd7a;--pl-danger:#f28da2;
    --pl-sky:#8cc4f2;--pl-amber:#e8bd7a;--pl-plum:#d99ccc;
    --pl-sw-rose:#f0a3c0;--pl-sw-sage:#7fd4aa;--pl-sw-amber:#e8bd7a;--pl-sw-sky:#8cc4f2;
    --pl-sw-lavender:#c2a4f5;--pl-sw-coral:#f09c8d;--pl-sw-plum:#d99ccc;--pl-sw-teal:#7bd2d6;
   }
  }

  /* Quiet dismissible upcoming chip inside Chat */
  .chat-plan-strip{
   display:flex;align-items:center;gap:.4rem;width:min(94%,32rem);margin:.28rem auto .1rem;
   padding:.24rem .3rem .24rem .62rem;border-radius:999px;font-size:.76rem;font-weight:600;
   color:var(--pl-ink);background:var(--pl-surface);border:1px solid var(--pl-rim);
   backdrop-filter:blur(14px);box-shadow:inset 0 1px 1px var(--pl-rim),0 3px 12px var(--pl-shadow);
   flex:none;min-width:0
  }
  .chat-plan-strip[hidden]{display:none!important}
  .chat-plan-strip-open{
   display:flex;align-items:center;gap:.45rem;flex:1 1 auto;min-width:0;margin:0;padding:.2rem 0;
   min-height:30px;border:0;background:transparent;color:inherit;text-align:start;font:inherit
  }
  .chat-plan-strip-badge{
   flex:none;padding:.12rem .48rem;border-radius:999px;font-size:.69rem;font-weight:680;
   background:var(--pl-accent);color:var(--pl-on-accent)
  }
  .chat-plan-strip-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .chat-plan-strip-dismiss{
   flex:0 0 28px;width:28px;height:28px;min-width:28px;min-height:28px;margin:0;padding:0;border:0;border-radius:50%;
   display:grid;place-items:center;background:var(--pl-well);color:var(--pl-muted)
  }
  .chat-plan-strip-dismiss svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}

  /* Interactive Event Card inside Chat messages */
  article.chat-plan-entry{padding:.48rem .52rem}
  .chat-plan-card{
   display:grid;gap:.5rem;min-width:min(70vw,17.2rem);max-width:100%;margin:.06rem 0;
   padding:.72rem .82rem;border-radius:18px;color:var(--pl-ink);
   background:color-mix(in srgb,var(--pl-card) 96%,transparent);
   border:1px solid var(--pl-hairline);box-shadow:0 4px 14px var(--pl-shadow)
  }
  .chat-plan-card-main{
   display:grid;grid-template-columns:44px minmax(0,1fr);gap:.68rem;align-items:center;
   width:100%;margin:0;padding:0;min-height:0;border:0;background:transparent;color:inherit;text-align:start
  }
  .chat-plan-datebox{
   display:grid;place-items:center;align-content:center;width:44px;height:46px;border-radius:13px;
   background:color-mix(in srgb,var(--card-accent,var(--pl-accent)) 12%,var(--pl-card));
   border:1px solid color-mix(in srgb,var(--card-accent,var(--pl-accent)) 24%,transparent);
   color:var(--card-accent,var(--pl-accent));line-height:1
  }
  .chat-plan-datebox span{font-size:.61rem;font-weight:700;text-transform:uppercase;letter-spacing:.07em}
  .chat-plan-datebox strong{font:600 1.15rem/1 Georgia,serif;margin-top:2px}
  .chat-plan-card-copy{min-width:0;display:grid;gap:.16rem}
  .chat-plan-card-top{display:flex;align-items:flex-start;justify-content:space-between;gap:.42rem;min-width:0}
  .chat-plan-card-copy strong{font-size:.93rem;font-weight:660;line-height:1.26;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .chat-plan-card-meta{font-size:.75rem;color:var(--pl-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .chat-plan-card-route{
   display:flex;align-items:center;gap:.28rem;flex-wrap:wrap;padding-top:.32rem;
   border-top:1px dashed var(--pl-hairline);font-size:.72rem;color:var(--pl-muted)
  }
  .chat-plan-card-route span{
   display:inline-flex;align-items:center;gap:.2rem;padding:.08rem .42rem;border-radius:999px;
   background:var(--pl-well);color:var(--pl-ink);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap
  }
  .chat-plan-status{
   display:inline-flex;align-items:center;flex:none;padding:.1rem .44rem;border-radius:999px;
   font-size:.66rem;font-weight:660;text-transform:capitalize;letter-spacing:.01em;
   background:var(--pl-well);color:var(--pl-muted)
  }
  .chat-plan-status[data-status=confirmed]{background:color-mix(in srgb,var(--pl-ok) 12%,transparent);color:var(--pl-ok)}
  .chat-plan-status[data-status=proposed]{background:color-mix(in srgb,var(--pl-warn) 13%,transparent);color:var(--pl-warn)}
  .chat-plan-status[data-status=completed]{background:color-mix(in srgb,var(--pl-both) 12%,transparent);color:var(--pl-both)}
  .chat-plan-status[data-status=cancelled]{background:color-mix(in srgb,var(--pl-danger) 12%,transparent);color:var(--pl-danger)}
  .chat-plan-card-actions{display:flex;gap:.4rem}
  .chat-plan-card-actions button{
   flex:1 1 auto;min-height:36px;margin:0;padding:.28rem .7rem;border-radius:999px;font-size:.78rem;font-weight:620;
   border:1px solid var(--pl-line);background:transparent;color:var(--pl-ink)
  }
  .chat-plan-card-actions button.is-accept{background:var(--pl-accent);color:var(--pl-on-accent);border-color:transparent}

  /* =========================================================================
     EDITORIAL MINIMALIST PLANNER SHELL (Bespoke Borderless Canvas)
     ========================================================================= */
  dialog#hj-planner{
   color-scheme:light dark;
   position:fixed;inset:0;width:min(100%,40rem);height:100dvh;max-width:100%;max-height:100dvh;
   margin:auto;padding:0;border:0;border-radius:0;overflow:hidden;
   background:linear-gradient(180deg,var(--pl-bg-a) 0%,var(--pl-bg-b) 100%);color:var(--pl-ink);
   font:15px/1.46 system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased
  }
  dialog#hj-planner[open]{display:flex;flex-direction:column}
  dialog#hj-planner::backdrop{background:#120a0f68;backdrop-filter:blur(12px)}
  dialog#hj-planner *,dialog.pl-sheet *,dialog.pl-picker *{box-sizing:border-box}
  dialog#hj-planner button,dialog.pl-sheet button,dialog.pl-picker button{font:inherit;color:inherit;cursor:pointer}
  dialog.pl-sheet input,dialog.pl-sheet select,dialog.pl-sheet textarea{font:inherit;color:inherit}

  /* Serene Concept 2 Top Chrome (Aligned 1rem Gutters) */
  .pl-head{
   display:flex;align-items:center;justify-content:space-between;gap:.6rem;flex:none;
   padding:calc(env(safe-area-inset-top) + .72rem) 1rem .45rem;
   background:transparent
  }
  .pl-head-left{display:flex;align-items:center;gap:.45rem;min-width:0}
  .pl-head-copy{min-width:0}
  .pl-head-copy h2{margin:0;font:500 1.28rem/1.12 Georgia,serif;letter-spacing:-.018em;color:var(--pl-ink)}
  .pl-head-copy small{display:block;margin-top:2px;font-size:.73rem;font-weight:520;color:var(--pl-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pl-head-actions{display:flex;align-items:center;gap:.18rem}

  /* Minimal Borderless Icon Controls & Hairline Pills */
  #hj-planner .pl-ghost-icon,dialog.pl-sheet .pl-ghost-icon,dialog.pl-picker .pl-ghost-icon{
   display:grid;place-items:center;width:36px;height:36px;min-width:36px;min-height:36px;margin:0;padding:0;
   border-radius:50%;border:0;background:transparent;color:var(--pl-ink);
   transition:background-color .14s ease,transform .12s ease
  }
  #hj-planner .pl-ghost-icon:active,dialog.pl-sheet .pl-ghost-icon:active,dialog.pl-picker .pl-ghost-icon:active{
   background:var(--pl-well);transform:scale(.9)
  }
  #hj-planner .pl-ghost-icon svg,dialog.pl-sheet .pl-ghost-icon svg,dialog.pl-picker .pl-ghost-icon svg{
   width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round
  }
  #hj-planner .pl-circle,dialog.pl-sheet .pl-circle,dialog.pl-picker .pl-circle{
   display:grid;place-items:center;width:36px;height:36px;min-width:36px;min-height:36px;margin:0;padding:0;
   border-radius:50%;border:1px solid var(--pl-hairline);background:color-mix(in srgb,var(--pl-card) 72%,transparent);
   color:var(--pl-ink);transition:transform .13s ease,background-color .14s ease
  }
  #hj-planner .pl-circle:active,dialog.pl-sheet .pl-circle:active,dialog.pl-picker .pl-circle:active{transform:scale(.9)}
  #hj-planner .pl-circle.is-primary{background:var(--pl-accent);color:var(--pl-on-accent);border-color:transparent}
  #hj-planner .pl-circle svg,dialog.pl-sheet .pl-circle svg,dialog.pl-picker .pl-circle svg{
   width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round
  }

  #hj-planner .pl-pill-btn,dialog.pl-sheet .pl-pill-btn,dialog.pl-picker .pl-pill-btn{
   display:inline-flex;align-items:center;justify-content:center;gap:.36rem;margin:0;min-height:34px;padding:.24rem .82rem;
   border-radius:999px;font-size:.78rem;font-weight:560;white-space:nowrap;
   border:1px solid var(--pl-line);background:transparent;color:var(--pl-ink);
   transition:transform .12s ease,background-color .14s ease
  }
  #hj-planner .pl-pill-btn:active,dialog.pl-sheet .pl-pill-btn:active,dialog.pl-picker .pl-pill-btn:active{transform:scale(.96);background:var(--pl-well)}
  #hj-planner .pl-pill-btn.is-primary,dialog.pl-sheet .pl-pill-btn.is-primary,dialog.pl-picker .pl-pill-btn.is-primary{
   background:var(--pl-accent);color:var(--pl-on-accent);border-color:transparent;font-weight:600
  }
  #hj-planner .pl-pill-btn.is-danger,dialog.pl-sheet .pl-pill-btn.is-danger{
   color:var(--pl-danger);border-color:color-mix(in srgb,var(--pl-danger) 28%,transparent)
  }
  #hj-planner .pl-pill-btn svg,dialog.pl-sheet .pl-pill-btn svg,dialog.pl-picker .pl-pill-btn svg{
   width:14px;height:14px;flex:none;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round
  }

  /* Open Tonal Scroll Canvas (Consistent 1rem Symmetric Gutters) */
  .pl-body{
   flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;
   padding:.45rem 1rem calc(env(safe-area-inset-bottom) + 6.4rem);
   display:flex;flex-direction:column;gap:.88rem;
   scrollbar-width:none
  }
  .pl-body::-webkit-scrollbar,.pl-sheet-body::-webkit-scrollbar,.pl-pk-body::-webkit-scrollbar,.pl-photo-row::-webkit-scrollbar{display:none}
  .pl-body>*{flex:0 0 auto}
  .pl-status-bar{
   margin:0;padding:.52rem .78rem;border-radius:14px;font-size:.8rem;font-weight:560;
   background:color-mix(in srgb,var(--pl-warn) 10%,var(--pl-card));
   border:1px solid color-mix(in srgb,var(--pl-warn) 28%,transparent);color:var(--pl-ink)
  }
  .pl-status-bar:empty{display:none}

  /* Detached Floating Frosted Glass Bottom Pill Dock (Concept A & B) */
  .pl-dock-wrap{
   position:absolute;left:0;right:0;bottom:0;z-index:5;pointer-events:none;
   padding:1.1rem .95rem calc(env(safe-area-inset-bottom) + .65rem);
   background:linear-gradient(180deg,transparent 0%,color-mix(in srgb,var(--pl-bg-b) 88%,transparent) 58%,var(--pl-bg-b) 100%)
  }
  .pl-dock{
   pointer-events:auto;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:2px;
   max-width:25rem;margin:0 auto;padding:5px 6px;border-radius:999px;
   background:color-mix(in srgb,var(--pl-surface) 88%,transparent);
   -webkit-backdrop-filter:blur(24px) saturate(135%);backdrop-filter:blur(24px) saturate(135%);
   border:1px solid var(--pl-rim);
   box-shadow:inset 0 1px 1px var(--pl-rim),0 10px 28px var(--pl-shadow)
  }
  #hj-planner .pl-dock button{
   position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;
   margin:0;padding:.34rem .12rem;min-height:48px;border:0;border-radius:999px;
   background:transparent;color:var(--pl-muted);font-size:.63rem;font-weight:560;letter-spacing:.01em;
   transition:background-color .16s ease,color .16s ease,transform .12s ease
  }
  #hj-planner .pl-dock button:active{transform:scale(.92)}
  #hj-planner .pl-dock button svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.55;stroke-linecap:round;stroke-linejoin:round}
  #hj-planner .pl-dock button[aria-selected=true]{
   background:color-mix(in srgb,var(--pl-accent) 13%,transparent);color:var(--pl-accent);font-weight:660
  }
  .pl-dock-dot{
   position:absolute;top:5px;right:calc(50% - 15px);min-width:14px;height:14px;padding:0 3px;border-radius:999px;
   display:grid;place-items:center;font-size:.58rem;font-weight:720;
   background:var(--pl-accent);color:var(--pl-on-accent)
  }

  /* Concept 2 Borderless Tonal Surface Cards (Soft Depth, Zero Harsh Gray Outlines) */
  .pl-card{
   width:100%;box-sizing:border-box;
   padding:1rem 1.05rem;border-radius:22px;border:0;
   background:var(--pl-tonal-hi);
   box-shadow:inset 0 1px 0 var(--pl-rim),0 4px 18px var(--pl-shadow);
   display:flex;flex-direction:column;gap:.78rem
  }
  .pl-card.is-flat{padding:0;background:transparent;box-shadow:none;border-radius:0}
  .pl-editorial-title{
   margin:0;font:500 1.4rem/1.14 Georgia,serif;letter-spacing:-.018em;color:var(--pl-ink)
  }
  .pl-editorial-title span{color:var(--pl-muted);font-weight:460;font-size:.96rem;margin-left:.36rem;font-family:system-ui,-apple-system,sans-serif}
  .pl-section-eyebrow{
   font-size:.69rem;font-weight:660;text-transform:uppercase;letter-spacing:.09em;color:var(--pl-muted);margin:0
  }
  .pl-row{display:flex;align-items:center;justify-content:space-between;gap:.55rem;flex-wrap:wrap}

  /* Concept 2 Borderless Tonal View Switcher (Month · Week · Day · Agenda) */
  .pl-view-tabs{
   display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:3px;
   padding:3px;border-radius:14px;background:var(--pl-tonal);border:0
  }
  #hj-planner .pl-view-tabs button{
   position:relative;margin:0;padding:.34rem .35rem;min-height:33px;border:0;border-radius:11px;
   background:transparent;color:var(--pl-muted);font-size:.77rem;font-weight:560;white-space:nowrap;
   transition:background-color .15s ease,color .15s ease,box-shadow .15s ease
  }
  #hj-planner .pl-view-tabs button[aria-pressed=true]{
   background:var(--pl-tonal-hi);color:var(--pl-ink);font-weight:650;
   box-shadow:0 2px 8px var(--pl-shadow)
  }

  /* Clean Segmented Control (Sheets & Sub-Filters) */
  .pl-seg{
   display:inline-flex;padding:3px;border-radius:999px;background:var(--pl-well);border:1px solid var(--pl-hairline);gap:2px;
   max-width:100%;overflow-x:auto;scrollbar-width:none
  }
  .pl-seg::-webkit-scrollbar{display:none}
  #hj-planner .pl-seg button,dialog.pl-sheet .pl-seg button,dialog.pl-picker .pl-seg button{
   flex:none;margin:0;min-height:30px;height:30px;padding:0 .76rem;border:0;border-radius:999px;background:transparent;
   color:var(--pl-muted);font-size:.76rem;font-weight:580;transition:background-color .15s ease,color .15s ease
  }
  #hj-planner .pl-seg button[aria-pressed=true],dialog.pl-sheet .pl-seg button[aria-pressed=true],dialog.pl-picker .pl-seg button[aria-pressed=true]{
   background:var(--pl-accent);color:var(--pl-on-accent);font-weight:640
  }
  .pl-seg.is-full{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;width:100%}

  /* Editorial Borderless Calendar Grid */
  .pl-cal-nav{display:flex;align-items:center;justify-content:space-between;gap:.4rem}
  #hj-planner .pl-cal-title-btn{
   display:inline-flex;align-items:baseline;gap:.35rem;margin:0;min-height:38px;padding:.15rem .25rem .15rem 0;
   border:0;border-radius:10px;background:transparent;color:var(--pl-ink);
   font:400 1.62rem/1.1 Georgia,serif;letter-spacing:-.02em;white-space:nowrap
  }
  #hj-planner .pl-cal-title-btn .pl-cal-yr{
   font:400 .96rem/1 system-ui,-apple-system,sans-serif;color:var(--pl-muted);letter-spacing:.01em
  }
  #hj-planner .pl-cal-title-btn:active{opacity:.7}
  .pl-cal-arrows{display:flex;align-items:center;gap:.1rem}
  .pl-weekdays,.pl-month-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
  .pl-weekdays span{
   text-align:center;font-size:.66rem;font-weight:620;letter-spacing:.06em;text-transform:uppercase;
   color:var(--pl-muted);opacity:.78;padding:.1rem 0 .25rem
  }
  #hj-planner .pl-day-cell{
   position:relative;display:grid;place-items:center;aspect-ratio:1;min-height:40px;width:100%;
   margin:0;padding:0;border:0;border-radius:12px;
   background:transparent;color:var(--pl-ink);font-size:.87rem;font-weight:510;font-variant-numeric:tabular-nums;
   transition:background-color .14s ease,color .14s ease,transform .12s ease
  }
  #hj-planner .pl-day-cell .pl-day-num{line-height:1}
  #hj-planner .pl-day-cell:active{transform:scale(.92)}
  #hj-planner .pl-day-cell.is-other{opacity:.26}
  #hj-planner .pl-day-cell.is-free:not(.is-selected){
   background:color-mix(in srgb,var(--pl-ok) 12%,transparent);color:var(--pl-ok);font-weight:600
  }
  #hj-planner .pl-day-cell.is-today:not(.is-selected){
   box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--pl-accent) 55%,transparent);font-weight:680
  }
  #hj-planner .pl-day-cell.is-selected{
   background:var(--pl-accent);color:var(--pl-on-accent);font-weight:660;
   box-shadow:0 4px 12px color-mix(in srgb,var(--pl-accent) 28%,transparent)
  }
  #hj-planner .pl-day-cell.is-selected .pl-bar{background:var(--pl-on-accent);opacity:.85}
  .pl-bars{
   position:absolute;left:50%;bottom:5px;transform:translateX(-50%);
   display:flex;align-items:center;justify-content:center;gap:2.5px;height:3px;pointer-events:none
  }
  .pl-bar{width:9px;height:2.5px;border-radius:99px;background:var(--bar-c,var(--pl-accent));opacity:.9}
  .pl-ico{fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;flex:none}
  .pl-inline-ico{width:14px;height:14px;vertical-align:-2px}
  .pl-btn-ico{display:inline-flex;align-items:center;justify-content:center;gap:.34rem}
  .pl-btn-ico svg{width:14px;height:14px}

  /* Horizontal 7-Day Minimalist Week Strip */
  .pl-week-strip{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
  #hj-planner .pl-week-day{
   position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;
   margin:0;padding:.48rem .1rem .62rem;border-radius:14px;border:0;background:var(--pl-tonal);color:var(--pl-ink);
   transition:background-color .14s ease,color .14s ease
  }
  #hj-planner .pl-week-day small{font-size:.63rem;color:var(--pl-muted);font-weight:620;text-transform:uppercase;letter-spacing:.05em}
  #hj-planner .pl-week-day strong{font-size:.9rem;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.1}
  #hj-planner .pl-week-day.is-today:not(.is-selected){box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--pl-accent) 55%,transparent)}
  #hj-planner .pl-week-day.is-selected{background:var(--pl-accent);color:var(--pl-on-accent)}
  #hj-planner .pl-week-day.is-selected small{color:var(--pl-on-accent);opacity:.82}
  #hj-planner .pl-week-day.is-selected .pl-bar{background:var(--pl-on-accent)}

  /* Open Editorial Agenda Ledger Rows (Zero Boxy Cards) */
  .pl-agenda-wrap{display:flex;flex-direction:column}
  .pl-event-block{padding:.1rem 0}
  .pl-event-block+.pl-event-block{border-top:1px solid var(--pl-hairline)}
  .pl-event-row{
   display:grid;grid-template-columns:4.2rem minmax(0,1fr);gap:.75rem;align-items:stretch;width:100%;
   margin:0;padding:.65rem .1rem;border:0;border-radius:12px;text-align:start;
   background:transparent;color:var(--pl-ink);transition:opacity .12s ease
  }
  .pl-event-row:active{opacity:.68}
  .pl-time-col{
   padding-top:2px;line-height:1.25;font-variant-numeric:tabular-nums;text-align:start
  }
  .pl-time-col strong{display:block;font-size:.77rem;font-weight:560;color:var(--pl-muted)}
  .pl-time-col small{display:block;font-size:.67rem;color:var(--pl-muted);opacity:.72;margin-top:2px}
  .pl-event-copy{
   min-width:0;display:grid;gap:.18rem;padding-inline-start:.82rem;
   border-inline-start:2px solid var(--item-c,var(--pl-accent))
  }
  .pl-event-top{display:flex;align-items:baseline;justify-content:space-between;gap:.5rem}
  .pl-item-title{font-size:.94rem;font-weight:590;color:var(--pl-ink);overflow-wrap:anywhere;letter-spacing:-.006em}
  .pl-item-sub{font-size:.78rem;color:var(--pl-muted);line-height:1.4;overflow-wrap:anywhere}
  .pl-route-trace{
   font-size:.73rem;color:var(--pl-muted);opacity:.88;margin-top:.12rem;
   overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums
  }

  /* Minimal Hairline List Items (To-Do, Free Time, Bucket, Countdowns) */
  .pl-item{
   display:grid;gap:.38rem;padding:.72rem 0;background:transparent;border:0;border-radius:0;
   border-inline-start:2px solid var(--item-c,var(--pl-accent));padding-inline-start:.82rem
  }
  .pl-item+.pl-item{border-top:1px solid var(--pl-hairline);padding-top:.85rem}
  .pl-item-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.55rem}
  .pl-badges{display:flex;align-items:center;gap:.32rem;flex-wrap:wrap}
  .pl-badge{
   display:inline-flex;align-items:center;gap:.22rem;padding:.11rem .48rem;border-radius:999px;
   font-size:.69rem;font-weight:580;background:var(--pl-well);color:var(--pl-muted)
  }
  .pl-badge.is-hazel{background:color-mix(in srgb,var(--pl-hazel) 11%,transparent);color:var(--pl-hazel)}
  .pl-badge.is-josh{background:color-mix(in srgb,var(--pl-josh) 11%,transparent);color:var(--pl-josh)}
  .pl-badge.is-both{background:color-mix(in srgb,var(--pl-both) 11%,transparent);color:var(--pl-both)}
  .pl-badge.is-ok{background:color-mix(in srgb,var(--pl-ok) 12%,transparent);color:var(--pl-ok)}
  .pl-badge.is-warn{background:color-mix(in srgb,var(--pl-warn) 13%,transparent);color:var(--pl-warn)}
  .pl-badge.is-danger{background:color-mix(in srgb,var(--pl-danger) 12%,transparent);color:var(--pl-danger)}

  .pl-actions{display:flex;align-items:center;gap:.38rem;flex-wrap:wrap;padding-top:.14rem}
  #hj-planner .pl-mini-btn,dialog.pl-sheet .pl-mini-btn{
   display:inline-flex;align-items:center;gap:.26rem;margin:0;min-height:30px;padding:.18rem .66rem;border-radius:999px;
   font-size:.74rem;font-weight:560;border:1px solid var(--pl-line);background:transparent;color:var(--pl-ink)
  }
  #hj-planner .pl-mini-btn svg,dialog.pl-sheet .pl-mini-btn svg{width:13px;height:13px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
  #hj-planner .pl-mini-btn.is-primary,dialog.pl-sheet .pl-mini-btn.is-primary{background:var(--pl-accent);color:var(--pl-on-accent);border-color:transparent;font-weight:600}
  #hj-planner .pl-mini-btn.is-danger,dialog.pl-sheet .pl-mini-btn.is-danger{color:var(--pl-danger);border-color:color-mix(in srgb,var(--pl-danger) 28%,transparent)}

  /* Bespoke Sculpted Squircle Checkboxes (Zero Native OS Checkboxes, 100% Theme-Adaptive) */
  .pl-checklist{display:grid;gap:.44rem}
  .pl-check-row{display:flex;align-items:center;gap:.58rem;font-size:.86rem;color:var(--pl-ink);cursor:pointer}
  .pl-check-row input[type=checkbox],
  .pl-tap-lead input[type=checkbox]{
   appearance:none;-webkit-appearance:none;position:relative;flex:none;
   width:20px;height:20px;min-width:20px;min-height:20px;margin:0;padding:0;cursor:pointer;
   border-radius:7px;border:1.5px solid color-mix(in srgb,var(--pl-ink) 28%,transparent);
   background:var(--pl-well);
   transition:background-color .16s ease,border-color .16s ease,transform .18s cubic-bezier(.34,1.56,.64,1),box-shadow .16s ease
  }
  .pl-tap-lead input[type=checkbox]{margin-top:.1rem}
  .pl-check-row input[type=checkbox]::after,
  .pl-tap-lead input[type=checkbox]::after{
   content:'';position:absolute;inset:2px;background:var(--pl-on-accent);opacity:0;transform:scale(.45) rotate(-10deg);
   transition:opacity .14s ease,transform .2s cubic-bezier(.34,1.56,.64,1);
   -webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='none' stroke='%23000' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round' d='M3.2 8.4 6.5 11.7 13 4.6'/%3E%3C/svg%3E") center/contain no-repeat;
   mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath fill='none' stroke='%23000' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round' d='M3.2 8.4 6.5 11.7 13 4.6'/%3E%3C/svg%3E") center/contain no-repeat
  }
  .pl-check-row input[type=checkbox]:checked,
  .pl-tap-lead input[type=checkbox]:checked{
   background:var(--pl-accent);border-color:var(--pl-accent);
   box-shadow:0 2px 8px color-mix(in srgb,var(--pl-accent) 30%,transparent)
  }
  .pl-check-row input[type=checkbox]:checked::after,
  .pl-tap-lead input[type=checkbox]:checked::after{opacity:1;transform:scale(1) rotate(0)}
  .pl-check-row input[type=checkbox]:active,
  .pl-tap-lead input[type=checkbox]:active{transform:scale(.88)}
  .pl-check-row.is-done span{text-decoration:line-through;opacity:.52}
  .pl-progress{height:3px;border-radius:99px;background:var(--pl-hairline);overflow:hidden}
  .pl-progress i{display:block;height:100%;border-radius:99px;background:var(--pl-accent);transition:width .2s ease}

  /* =========================================================================
     CONCEPT 2 BORDERLESS TONAL ITINERARY STOP CARDS
     ========================================================================= */
  .pl-timeline{display:flex;flex-direction:column;gap:.52rem;padding:.15rem 0}
  .pl-tl-step{
   display:grid;grid-template-columns:28px minmax(0,1fr) auto;gap:.72rem;align-items:center;
   position:relative;padding:.76rem .88rem;border-radius:16px;border:0;
   background:var(--pl-tonal);box-shadow:inset 0 1px 0 var(--pl-rim)
  }
  .pl-tl-rail{display:grid;place-items:center;align-self:start;padding-top:2px}
  .pl-tl-node{
   width:26px;height:26px;border-radius:9px;display:grid;place-items:center;flex:none;
   background:transparent;border:0;color:var(--step-c,var(--pl-accent));font-size:.78rem;font-weight:720;line-height:1
  }
  .pl-tl-node.is-mono{
   border-radius:50%;background:color-mix(in srgb,var(--step-c,var(--pl-accent)) 16%,transparent);
   color:var(--step-c,var(--pl-accent))
  }
  .pl-tl-node svg{width:19px;height:19px}
  .pl-tl-line{display:none}
  .pl-tl-copy{min-width:0;display:grid;gap:.16rem;align-content:start}
  .pl-tl-eyebrow{
   font-size:.74rem;font-weight:560;color:var(--pl-muted);font-variant-numeric:tabular-nums;
   display:flex;align-items:center;gap:.34rem;flex-wrap:wrap
  }
  .pl-tl-title{font-size:.93rem;font-weight:600;color:var(--pl-ink);line-height:1.28;overflow-wrap:anywhere}
  .pl-tl-right{
   display:flex;flex-direction:column;align-items:flex-end;justify-content:center;gap:.24rem;
   font-size:.71rem;font-weight:600;color:var(--pl-muted);font-variant-numeric:tabular-nums;white-space:nowrap
  }
  .pl-tl-dur{
   padding:.2rem .58rem;border-radius:999px;background:var(--pl-tonal-hi);color:var(--pl-ink);
   font-size:.71rem;font-weight:600;box-shadow:0 1px 4px var(--pl-shadow)
  }
  .pl-tl-who{
   display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;font-size:.66rem;font-weight:680;
   background:color-mix(in srgb,var(--who-c,var(--pl-accent)) 14%,transparent);
   color:var(--who-c,var(--pl-accent))
  }
  .pl-tl-tools{display:flex;align-items:center;gap:.28rem;margin-top:.32rem}
  dialog.pl-sheet .pl-tl-tool{
   display:inline-flex;align-items:center;justify-content:center;gap:.28rem;min-width:28px;min-height:28px;height:28px;padding:0 10px;margin:0;
   border-radius:999px;border:1px solid var(--pl-hairline);background:transparent;color:var(--pl-muted);font-size:.72rem;font-weight:580;white-space:nowrap
  }
  dialog.pl-sheet .pl-tl-tool:active{background:var(--pl-well);color:var(--pl-ink)}
  dialog.pl-sheet .pl-tl-tool svg{width:13px;height:13px}
  .pl-tl-summary{
   display:flex;align-items:center;justify-content:space-between;gap:.45rem;flex-wrap:wrap;
   padding:.48rem 0;border-top:1px solid var(--pl-hairline);border-bottom:1px solid var(--pl-hairline);
   font-size:.76rem;font-weight:560;color:var(--pl-muted)
  }

  /* Concept 2 Glowing Tonal Countdown Hero & Memory Photos */
  .pl-hero{
   position:relative;overflow:hidden;
   display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:.85rem;
   padding:1.15rem 1.2rem;border-radius:22px;color:var(--pl-ink);
   background:linear-gradient(135deg,color-mix(in srgb,var(--pl-accent) 16%,var(--pl-tonal-hi)),var(--pl-tonal-hi));
   box-shadow:inset 0 1px 0 var(--pl-rim),0 8px 24px var(--pl-shadow)
  }
  .pl-hero-copy{min-width:0;display:grid;gap:.18rem}
  .pl-hero small{font-size:.7rem;color:var(--pl-accent);font-weight:680;letter-spacing:.08em;text-transform:uppercase}
  .pl-hero strong{font:500 1.85rem/1.08 Georgia,serif;letter-spacing:-.02em;color:var(--pl-ink)}
  .pl-hero p{margin:.08rem 0 0;font-size:.82rem;color:var(--pl-muted)}
  .pl-hero-art{
   width:56px;height:56px;border-radius:18px;display:grid;place-items:center;flex:none;
   color:var(--pl-accent);
   background:radial-gradient(circle,color-mix(in srgb,var(--pl-accent) 22%,transparent) 0%,transparent 72%)
  }
  .pl-hero-art svg{width:42px;height:42px}
  .pl-photo-row{display:flex;gap:.5rem;overflow-x:auto;padding:.15rem 0;scrollbar-width:none}
  .pl-photo-thumb{position:relative;flex:0 0 88px;height:88px;border-radius:15px;overflow:hidden;border:0;background:var(--pl-tonal)}
  .pl-photo-thumb img{display:block;width:100%;height:100%;object-fit:cover}
  #hj-planner .pl-photo-save{
   position:absolute;inset:auto 5px 5px;margin:0;padding:.14rem .42rem;min-height:22px;border-radius:999px;border:0;
   display:inline-flex;align-items:center;gap:.24rem;
   font-size:.62rem;font-weight:680;background:rgba(18,10,16,.78);color:#fff;backdrop-filter:blur(6px)
  }
  #hj-planner .pl-photo-save svg{width:11px;height:11px}
  .pl-empty{
   text-align:center;padding:2rem 1.25rem;border-radius:22px;background:var(--pl-tonal-hi);
   box-shadow:inset 0 1px 0 var(--pl-rim),0 4px 16px var(--pl-shadow);
   color:var(--pl-muted);font-size:.85rem;display:grid;gap:.5rem;justify-items:center
  }
  .pl-empty-emblem{
   width:50px;height:50px;border-radius:16px;display:grid;place-items:center;margin-bottom:.1rem;
   color:var(--pl-accent);background:color-mix(in srgb,var(--pl-accent) 12%,var(--pl-tonal))
  }
  .pl-empty-emblem svg{width:24px;height:24px}
  .pl-empty strong{color:var(--pl-ink);font:500 1.12rem/1.2 Georgia,serif}

  /* Concept 2 Icon-Led 5-Column Scope Switcher (Zero Dots, Zero Clipped Pills!) */
  .pl-scope-tabs{
   display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;width:100%
  }
  #hj-planner .pl-scope-tab{
   display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;
   min-height:54px;margin:0;padding:.42rem .15rem;border:0;border-radius:15px;
   background:transparent;color:var(--pl-muted);font-size:.69rem;font-weight:580;line-height:1.1;
   transition:background-color .15s ease,color .15s ease,transform .12s ease
  }
  #hj-planner .pl-scope-tab:active{transform:scale(.94)}
  #hj-planner .pl-scope-tab svg{width:18px;height:18px;color:var(--scope-c,var(--pl-muted))}
  #hj-planner .pl-scope-tab span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  #hj-planner .pl-scope-tab[aria-pressed=true]{
   background:color-mix(in srgb,var(--scope-c,var(--pl-accent)) 14%,var(--pl-tonal));
   color:var(--pl-ink);font-weight:660
  }
  #hj-planner .pl-scope-tab[aria-pressed=true] svg{color:var(--scope-c,var(--pl-accent))}

  /* Scrollable Tonal Category Bar (Bucket List) */
  .pl-scope-bar{
   display:flex;align-items:center;gap:.38rem;overflow-x:auto;padding:.1rem 1.2rem .1rem 0;scrollbar-width:none;
   -webkit-mask-image:linear-gradient(90deg,#000 0%,#000 90%,transparent 100%);
   mask-image:linear-gradient(90deg,#000 0%,#000 90%,transparent 100%)
  }
  .pl-scope-bar::-webkit-scrollbar{display:none}
  #hj-planner .pl-scope-pill{
   flex:0 0 auto;display:inline-flex;align-items:center;gap:.36rem;min-height:34px;margin:0;padding:.2rem .78rem;
   border-radius:999px;border:0;background:var(--pl-tonal-hi);color:var(--pl-muted);
   font-size:.75rem;font-weight:580;box-shadow:inset 0 1px 0 var(--pl-rim);
   transition:background-color .14s ease,color .14s ease,transform .12s ease
  }
  #hj-planner .pl-scope-pill svg{width:14px;height:14px;color:var(--scope-c,var(--pl-muted))}
  #hj-planner .pl-scope-pill[aria-pressed=true]{
   background:var(--pl-accent);color:var(--pl-on-accent);font-weight:640;box-shadow:0 3px 10px color-mix(in srgb,var(--pl-accent) 26%,transparent)
  }
  #hj-planner .pl-scope-pill[aria-pressed=true] svg{color:var(--pl-on-accent)}
  .pl-kind-tag{
   flex:none;display:inline-flex;align-items:center;padding:.1rem .48rem;border-radius:999px;
   font-size:.66rem;font-weight:640;letter-spacing:.01em;line-height:1.35;
   background:color-mix(in srgb,var(--tag-c,var(--pl-accent)) 14%,transparent);
   color:var(--tag-c,var(--pl-accent))
  }

  /* Concept 2 Asymmetric "What are we planning?" Tonal Deck (ZERO Generic 2x2 Outlined Boxes!) */
  .pl-deck-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.65rem;padding-bottom:.1rem}
  .pl-deck-title-wrap{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .55rem;min-width:0}
  .pl-deck-title-wrap h3{margin:0;font:500 1.46rem/1.12 Georgia,serif;letter-spacing:-.02em;color:var(--pl-ink)}
  .pl-deck-date-pill{
   display:inline-flex;align-items:center;gap:.3rem;padding:.2rem .62rem;border-radius:999px;
   background:var(--pl-tonal);color:var(--pl-muted);font-size:.73rem;font-weight:600;white-space:nowrap
  }
  .pl-deck-date-pill svg{width:13px;height:13px;color:var(--pl-accent)}
  .pl-deck{display:grid;gap:.62rem}
  dialog.pl-sheet .pl-deck-hero{
   position:relative;overflow:hidden;
   display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:.75rem;
   width:100%;margin:0;padding:1.05rem 1.1rem;border-radius:20px;border:0;text-align:start;
   background:var(--pl-accent);color:var(--pl-on-accent);
   box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 8px 22px color-mix(in srgb,var(--pl-accent) 26%,transparent);
   transition:transform .13s ease,opacity .13s ease
  }
  dialog.pl-sheet .pl-deck-hero:active{transform:scale(.982)}
  .pl-deck-hero-copy{position:relative;z-index:1;display:grid;gap:.2rem;min-width:0}
  .pl-deck-hero-copy strong{font:500 1.08rem/1.18 Georgia,serif;color:var(--pl-on-accent)}
  .pl-deck-hero-copy small{font-size:.77rem;line-height:1.34;color:var(--pl-on-accent);opacity:.84}
  .pl-deck-hero-arrow{position:relative;z-index:1;width:19px;height:19px;color:var(--pl-on-accent);opacity:.9}
  .pl-wm-art{
   position:absolute;right:12px;top:50%;transform:translateY(-50%);width:104px;height:72px;
   color:currentColor;opacity:.16;pointer-events:none;z-index:0
  }
  .pl-deck-duo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.62rem}
  dialog.pl-sheet .pl-deck-tile{
   display:grid;gap:.55rem;justify-items:start;align-content:start;text-align:start;
   width:100%;margin:0;padding:1rem;border-radius:20px;border:0;
   background:var(--pl-tonal);color:var(--pl-ink);
   box-shadow:inset 0 1px 0 var(--pl-rim);
   transition:transform .13s ease,background-color .14s ease
  }
  dialog.pl-sheet .pl-deck-tile:active{transform:scale(.97);background:var(--pl-well-hi)}
  dialog.pl-sheet .pl-deck-tile svg{width:23px;height:23px;color:var(--qt-c,var(--pl-accent))}
  dialog.pl-sheet .pl-deck-tile-copy{display:grid;gap:.16rem}
  dialog.pl-sheet .pl-deck-tile strong{font-size:.93rem;font-weight:650;line-height:1.2;color:var(--pl-ink)}
  dialog.pl-sheet .pl-deck-tile small{font-size:.74rem;line-height:1.34;color:var(--pl-muted);font-weight:480}
  dialog.pl-sheet .pl-deck-ribbon{
   display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:.62rem;
   width:100%;min-height:48px;margin:0;padding:.72rem 1rem;border-radius:16px;border:0;text-align:start;
   background:var(--pl-tonal);color:var(--pl-ink);
   box-shadow:inset 0 1px 0 var(--pl-rim);
   transition:transform .13s ease,background-color .14s ease
  }
  dialog.pl-sheet .pl-deck-ribbon:active{transform:scale(.982);background:var(--pl-well-hi)}
  dialog.pl-sheet .pl-deck-ribbon > svg:first-child{width:19px;height:19px;color:var(--pl-ok)}
  dialog.pl-sheet .pl-deck-ribbon > svg:last-child{width:16px;height:16px;color:var(--pl-muted)}
  .pl-deck-ribbon-text{min-width:0;font-size:.82rem;color:var(--pl-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pl-deck-ribbon-text strong{color:var(--pl-ink);font-weight:640;margin-right:.28rem}

  /* Concept 2 Borderless Tonal Up-Next Ticket Card */
  #hj-planner .pl-upnext{
   position:relative;overflow:hidden;
   display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:.7rem;
   width:100%;margin:0;padding:.88rem 1rem;border-radius:20px;border:0;text-align:start;
   background:var(--pl-tonal-hi);color:var(--pl-ink);
   box-shadow:inset 0 1px 0 var(--pl-rim),0 4px 16px var(--pl-shadow);
   transition:transform .12s ease
  }
  #hj-planner .pl-upnext:active{transform:scale(.985)}
  .pl-upnext-copy{position:relative;z-index:1;min-width:0;display:grid;gap:.14rem}
  .pl-upnext-copy small{font-size:.7rem;font-weight:660;letter-spacing:.06em;text-transform:uppercase;color:var(--up-c,var(--pl-accent))}
  .pl-upnext-copy strong{font-size:.94rem;font-weight:640;color:var(--pl-ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pl-upnext-copy span{font-size:.76rem;color:var(--pl-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pl-upnext > svg:not(.pl-wm-art){position:relative;z-index:1;width:16px;height:16px;color:var(--pl-muted)}

  #hj-planner .pl-today-chip{
   min-height:28px;margin:0;padding:.14rem .68rem;border-radius:999px;border:0;
   background:color-mix(in srgb,var(--pl-accent) 14%,var(--pl-tonal));color:var(--pl-accent);
   font-size:.73rem;font-weight:650
  }

  /* Date Picker Mode Segmented Switch & Locked-Baseline Availability (Zero Dots, Zero Vertical Shift!) */
  .pl-pk-mode-seg{
   display:grid;grid-template-columns:1fr 1fr;gap:.24rem;padding:.2rem;border-radius:999px;
   background:var(--pl-well);border:1px solid var(--pl-hairline)
  }
  dialog.pl-picker .pl-pk-mode-btn{
   display:inline-flex;align-items:center;justify-content:center;gap:.34rem;min-height:33px;margin:0;padding:.16rem .6rem;
   border-radius:999px;border:0;background:transparent;color:var(--pl-muted);font-size:.77rem;font-weight:580;white-space:nowrap;
   transition:background-color .14s ease,color .14s ease,box-shadow .14s ease
  }
  dialog.pl-picker .pl-pk-mode-btn svg{width:14px;height:14px}
  dialog.pl-picker .pl-pk-mode-btn[aria-pressed=true]{
   background:var(--pl-card);color:var(--pl-ink);font-weight:640;box-shadow:0 2px 8px var(--pl-shadow)
  }
  dialog.pl-picker .pl-pk-mode-btn[aria-pressed=true] svg{color:var(--pl-accent)}
  dialog.pl-picker .pl-pk-day{position:relative}
  dialog.pl-picker .pl-pk-day.is-free:not(.is-selected):not(.is-range-mid){
   background:color-mix(in srgb,var(--pl-ok) 11%,transparent);color:var(--pl-ok);font-weight:590
  }
  dialog.pl-picker .pl-pk-day.is-busy::after{
   content:'';position:absolute;left:50%;bottom:5px;width:11px;height:2px;transform:translateX(-50%);
   border-radius:99px;background:var(--pl-warn);opacity:.82;pointer-events:none
  }
  dialog.pl-picker .pl-pk-day.is-selected.is-busy::after{background:var(--pl-on-accent);opacity:.82}
  dialog.pl-picker .pl-pk-day.is-range-mid{
   border-radius:6px;background:color-mix(in srgb,var(--pl-accent) 13%,transparent);color:var(--pl-ink);font-weight:600
  }
  dialog.pl-picker .pl-pk-day.is-range-start{border-radius:999px 6px 6px 999px}
  dialog.pl-picker .pl-pk-day.is-range-end{border-radius:6px 999px 999px 6px}
  .pl-pk-legend{display:flex;align-items:center;justify-content:center;gap:1rem;font-size:.71rem;color:var(--pl-muted);padding-top:.12rem}
  .pl-pk-legend span{display:inline-flex;align-items:center;gap:.36rem}
  .pl-leg-swatch{
   width:12px;height:12px;border-radius:4px;display:inline-block;flex:none;
   background:color-mix(in srgb,var(--pl-ok) 20%,transparent);
   border:1px solid color-mix(in srgb,var(--pl-ok) 36%,transparent)
  }
  .pl-leg-dash{width:13px;height:2.5px;border-radius:99px;display:inline-block;flex:none;background:var(--pl-warn);opacity:.86}

  /* Single-Sheet Time Range Switcher */
  .pl-range-seg{
   display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:.45rem;
   padding:.26rem;border-radius:16px;background:var(--pl-well);border:1px solid var(--pl-hairline)
  }
  dialog.pl-picker .pl-range-tab{
   display:grid;gap:.04rem;justify-items:center;margin:0;padding:.4rem .5rem;min-height:46px;
   border-radius:12px;border:1px solid transparent;background:transparent;color:var(--pl-muted);transition:all .14s ease
  }
  dialog.pl-picker .pl-range-tab small{font-size:.66rem;font-weight:640;letter-spacing:.05em;text-transform:uppercase;opacity:.8}
  dialog.pl-picker .pl-range-tab strong{font-size:.98rem;font-weight:640;font-variant-numeric:tabular-nums;color:var(--pl-ink)}
  dialog.pl-picker .pl-range-tab[aria-pressed=true]{
   background:var(--pl-card);border-color:color-mix(in srgb,var(--pl-accent) 38%,transparent);
   box-shadow:0 2px 10px var(--pl-shadow)
  }
  dialog.pl-picker .pl-range-tab[aria-pressed=true] strong{color:var(--pl-accent)}
  .pl-range-dur{font-size:.72rem;font-weight:640;color:var(--pl-muted);padding:.16rem .46rem;border-radius:999px;background:var(--pl-card);border:1px solid var(--pl-hairline);white-space:nowrap}

  /* Airy Editorial Title Input & Unified When Surface (NOT boxy/fat) */
  dialog.pl-sheet .pl-title-hero{
   width:100%;min-width:0;padding:.2rem 0 .48rem;margin:0;border:0;border-bottom:1px solid var(--pl-hairline);border-radius:0;
   background:transparent;color:var(--pl-ink);font:500 1.24rem/1.25 Georgia,serif;letter-spacing:-.015em;outline:none
  }
  dialog.pl-sheet .pl-title-hero:focus{border-bottom-color:var(--pl-accent);box-shadow:none}
  dialog.pl-sheet .pl-title-hero::placeholder{color:var(--pl-muted);opacity:.65}
  .pl-when-card{
   border:0;border-radius:16px;background:var(--pl-tonal);overflow:hidden;
   box-shadow:inset 0 1px 0 var(--pl-rim)
  }
  dialog.pl-sheet .pl-when-row{
   display:grid;grid-template-columns:18px minmax(0,1fr) auto;align-items:center;gap:.55rem;
   width:100%;min-height:44px;margin:0;padding:.48rem .78rem;border:0;border-radius:0;background:transparent;color:var(--pl-ink);text-align:start
  }
  dialog.pl-sheet .pl-when-row+.pl-when-row{border-top:1px solid var(--pl-hairline)}
  dialog.pl-sheet .pl-when-row:active{background:var(--pl-well)}
  dialog.pl-sheet .pl-when-row svg{width:16px;height:16px;fill:none;stroke:var(--pl-muted);stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
  .pl-when-val{font-size:.88rem;font-weight:580;color:var(--pl-ink);font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pl-when-meta{font-size:.74rem;font-weight:580;color:var(--pl-muted);white-space:nowrap}

  /* Guided 3-Step Date Plan Tabs */
  .pl-step-bar{
   display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr) minmax(0,1fr);gap:.24rem;
   padding:.22rem;border-radius:999px;background:var(--pl-well);border:1px solid var(--pl-hairline);flex:none
  }
  dialog.pl-sheet .pl-step-tab{
   display:inline-flex;align-items:center;justify-content:center;gap:.28rem;min-height:34px;margin:0;padding:.18rem .32rem;
   border-radius:999px;border:0;background:transparent;color:var(--pl-muted);font-size:.75rem;font-weight:560;white-space:nowrap;transition:all .14s ease
  }
  dialog.pl-sheet .pl-step-tab i{
   flex:none;display:inline-grid;place-items:center;width:17px;height:17px;border-radius:50%;font-style:normal;font-size:.66rem;font-weight:700;
   background:color-mix(in srgb,var(--pl-ink) 9%,transparent);color:var(--pl-muted)
  }
  dialog.pl-sheet .pl-step-tab[aria-selected=true]{
   background:var(--pl-card);color:var(--pl-ink);font-weight:650;box-shadow:0 2px 8px var(--pl-shadow)
  }
  dialog.pl-sheet .pl-step-tab[aria-selected=true] i{background:var(--pl-accent);color:var(--pl-on-accent)}

  /* Calm Live Availability Strip inside Editors (Bespoke Duotone Icon, Zero Dots!) */
  .pl-avail-strip{
   display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap;
   padding:.48rem .74rem;border-radius:14px;font-size:.78rem;font-weight:560;line-height:1.35;
   background:color-mix(in srgb,var(--pl-ok) 8%,var(--pl-card));
   border:1px solid color-mix(in srgb,var(--pl-ok) 24%,transparent);color:var(--pl-ink)
  }
  .pl-avail-strip.is-warn{
   background:color-mix(in srgb,var(--pl-warn) 10%,var(--pl-card));
   border-color:color-mix(in srgb,var(--pl-warn) 32%,transparent)
  }
  .pl-avail-strip span{display:inline-flex;align-items:center;gap:.44rem;min-width:0}
  .pl-avail-strip span svg{width:16px;height:16px;color:var(--pl-ok)}
  .pl-avail-strip.is-warn span svg{color:var(--pl-warn)}
  dialog.pl-sheet .pl-avail-jump{
   display:inline-flex;align-items:center;gap:.28rem;
   margin:0;padding:.16rem .56rem;min-height:27px;border-radius:999px;font-size:.72rem;font-weight:640;
   border:1px solid color-mix(in srgb,var(--pl-accent) 34%,transparent);
   background:color-mix(in srgb,var(--pl-accent) 11%,transparent);color:var(--pl-accent)
  }
  dialog.pl-sheet .pl-avail-jump svg{width:12px;height:12px}

  /* Inline Timeline Insert Connector & Auto-Shift Bar */
  .pl-tl-insert-row{display:flex;align-items:center;justify-content:center;margin:-.22rem 0;padding:0}
  dialog.pl-sheet .pl-tl-insert-btn{
   display:inline-flex;align-items:center;gap:.28rem;min-height:25px;height:25px;margin:0;padding:0 .66rem 0 .42rem;
   border-radius:999px;border:0;background:var(--pl-tonal);color:var(--pl-muted);
   font-size:.7rem;font-weight:600;z-index:2;transition:all .13s ease
  }
  dialog.pl-sheet .pl-tl-insert-btn:active{color:var(--pl-accent);background:color-mix(in srgb,var(--pl-accent) 12%,var(--pl-tonal))}
  dialog.pl-sheet .pl-tl-insert-btn svg{width:11px;height:11px}
  dialog.pl-sheet .pl-tl-time-btn{
   display:inline-flex;align-items:center;gap:.22rem;margin:0;padding:.08rem .46rem;min-height:22px;border-radius:8px;
   border:0;background:var(--pl-tonal-hi);color:var(--pl-ink);font-size:.73rem;font-weight:640;font-variant-numeric:tabular-nums
  }
  dialog.pl-sheet .pl-tl-time-btn:active{color:var(--pl-accent)}
  .pl-shift-bar{
   display:flex;align-items:center;justify-content:space-between;gap:.45rem;flex-wrap:wrap;
   padding:.54rem .78rem;border-radius:15px;font-size:.77rem;font-weight:580;color:var(--pl-ink);
   background:color-mix(in srgb,var(--pl-accent) 12%,var(--pl-tonal-hi))
  }

  /* Concept 2 Accent Boarding Cards & Borderless Tonal Date Cards */
  #hj-planner article.pl-date-card,#hj-planner article.pl-mem-card{max-width:none}
  .pl-date-card{
   position:relative;overflow:hidden;
   width:100%;align-self:stretch;box-sizing:border-box;
   display:grid;gap:.55rem;padding:1.05rem 1.1rem;border-radius:22px;border:0;
   background:var(--pl-tonal-hi);color:var(--pl-ink);cursor:pointer;
   box-shadow:inset 0 1px 0 var(--pl-rim),0 5px 18px var(--pl-shadow);
   transition:transform .12s ease
  }
  .pl-date-card:active{transform:scale(.988)}
  .pl-date-card.is-hero{
   background:var(--pl-accent);color:var(--pl-on-accent);
   box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 10px 26px color-mix(in srgb,var(--pl-accent) 26%,transparent)
  }
  .pl-date-card.is-hero .pl-date-stamp,
  .pl-date-card.is-hero h4,
  .pl-date-card.is-hero .pl-date-route,
  .pl-date-card.is-hero .pl-date-prog small,
  .pl-date-card.is-hero .pl-icon-route{color:var(--pl-on-accent)}
  .pl-date-card.is-hero .pl-date-stamp,
  .pl-date-card.is-hero .pl-date-route,
  .pl-date-card.is-hero .pl-date-prog small{opacity:.86}
  .pl-date-card.is-hero .chat-plan-status{
   background:color-mix(in srgb,var(--pl-on-accent) 16%,transparent);color:var(--pl-on-accent)
  }
  .pl-date-card.is-hero .pl-progress{background:color-mix(in srgb,var(--pl-on-accent) 24%,transparent)}
  .pl-date-card.is-hero .pl-progress i{background:var(--pl-on-accent)}
  #hj-planner .pl-date-card .pl-actions{position:relative;z-index:1}
  #hj-planner .pl-date-card.is-hero .pl-mini-btn{
   border:1px solid color-mix(in srgb,var(--pl-on-accent) 34%,transparent);
   background:color-mix(in srgb,var(--pl-on-accent) 13%,transparent);
   color:var(--pl-on-accent)
  }
  #hj-planner .pl-date-card.is-hero .pl-mini-btn.is-primary{
   background:var(--pl-on-accent);color:var(--pl-accent);border-color:transparent;font-weight:660
  }
  #hj-planner .pl-date-card.is-hero .pl-mini-btn.is-danger{
   border-color:color-mix(in srgb,var(--pl-on-accent) 44%,transparent);
   background:color-mix(in srgb,var(--pl-on-accent) 10%,transparent);
   color:var(--pl-on-accent)
  }
  .pl-date-card-top{position:relative;z-index:1;display:flex;align-items:flex-start;justify-content:space-between;gap:.5rem}
  .pl-date-stamp{
   display:inline-flex;align-items:center;gap:.35rem;font-size:.75rem;font-weight:620;
   color:var(--dc-c,var(--pl-accent));letter-spacing:.01em
  }
  .pl-date-card h4{position:relative;z-index:1;margin:0;font:500 1.18rem/1.18 Georgia,serif;color:var(--pl-ink)}
  .pl-icon-route{
   position:relative;z-index:1;display:flex;align-items:center;gap:.35rem;padding:.15rem 0 .05rem;
   color:var(--pl-muted)
  }
  .pl-icon-route svg{width:15px;height:15px;flex:none}
  .pl-icon-route-line{flex:1 1 12px;max-width:26px;height:1.5px;border-radius:99px;background:currentColor;opacity:.34}
  .pl-date-route{position:relative;z-index:1;font-size:.78rem;color:var(--pl-muted);line-height:1.38;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
  .pl-date-prog{position:relative;z-index:1;display:grid;gap:.3rem;margin-top:.1rem}
  .pl-date-prog small{font-size:.72rem;font-weight:600;color:var(--pl-muted)}
  .pl-date-card .pl-progress{height:4px}
  .pl-more-drawer{
   display:flex;flex-wrap:wrap;gap:.38rem;padding:.58rem .66rem;border-radius:16px;
   background:var(--pl-tonal);border:0
  }

  /* Concept 2 Borderless Tonal Quick-Add Input Bar (To-Do & Bucket List) */
  .pl-inline-add{
   display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:.35rem;
   padding:.32rem .36rem .32rem .92rem;border-radius:16px;border:0;
   background:var(--pl-tonal);box-shadow:inset 0 1px 0 var(--pl-rim);
   transition:background-color .15s ease,box-shadow .15s ease
  }
  .pl-inline-add:focus-within{
   background:var(--pl-tonal-hi);
   box-shadow:0 0 0 2px color-mix(in srgb,var(--pl-accent) 28%,transparent)
  }
  .pl-inline-add input{
   width:100%;min-width:0;min-height:36px;border:0;background:transparent;color:var(--pl-ink);font:inherit;font-size:.86rem;outline:none
  }
  .pl-inline-add input::placeholder{color:var(--pl-muted);opacity:.76}
  #hj-planner .pl-inline-add button{min-height:34px;margin:0;padding:.18rem .78rem;border-radius:12px;border:0;font-size:.78rem;font-weight:620}
  #hj-planner .pl-inline-add .pl-inline-opts{
   width:34px;min-width:34px;padding:0;display:grid;place-items:center;border:0;background:transparent;color:var(--pl-muted)
  }
  #hj-planner .pl-inline-add .pl-inline-opts svg{width:16px;height:16px}

  /* Tappable Clean Rows (Consistent Vertical Rhythm) */
  .pl-tap-item{
   display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:.65rem;
   padding:.64rem .12rem;border-bottom:1px solid var(--pl-hairline);cursor:pointer
  }
  .pl-tap-item:last-child{border-bottom:0;padding-bottom:.08rem}
  .pl-tap-item:first-child{padding-top:.08rem}
  .pl-tap-lead{display:flex;align-items:flex-start;gap:.68rem;min-width:0}
  .pl-tap-item-copy{min-width:0;display:grid;gap:.14rem}
  .pl-tap-item.is-done .pl-item-title{text-decoration:line-through;opacity:.52}
  .pl-tap-chev{color:var(--pl-muted);opacity:.55;display:grid;place-items:center}
  .pl-tap-chev svg{width:14px;height:14px}
  .pl-tap-sub-wrap{grid-column:1 / -1;padding-left:1.9rem;margin-top:.22rem}

  /* Concept 2 7-Day Couple Overlap Deck with Continuous Tonal Tracks & Bold Best-Day CTA */
  .pl-overlap-week{display:grid;gap:.65rem;padding:.1rem 0}
  .pl-ov-title-row{display:grid;gap:.1rem}
  .pl-ov-title-row strong{font:500 1.05rem/1.2 Georgia,serif;color:var(--pl-ink)}
  .pl-ov-title-row small{font-size:.74rem;color:var(--pl-muted)}
  .pl-ov-grid{display:grid;grid-template-columns:48px repeat(7,minmax(0,1fr));gap:.32rem .24rem;align-items:center}
  .pl-ov-who{font-size:.73rem;font-weight:600;color:var(--pl-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pl-ov-dayhead{
   display:grid;justify-items:center;gap:.14rem;padding:.28rem .1rem;border-radius:11px;border:0;
   background:transparent;color:var(--pl-muted);font-size:.66rem;font-weight:620;margin:0;min-height:44px;
   transition:background-color .14s ease,transform .12s ease
  }
  .pl-ov-dayhead:active{transform:scale(.92)}
  .pl-ov-dayhead strong{font-size:.82rem;color:var(--pl-ink);font-weight:640}
  #hj-planner .pl-ov-dayhead.is-open{
   background:color-mix(in srgb,var(--pl-ok) 14%,transparent);color:var(--pl-ok)
  }
  #hj-planner .pl-ov-dayhead.is-open strong{color:var(--pl-ok)}
  #hj-planner .pl-ov-dayhead.is-best{
   background:var(--pl-accent);color:var(--pl-on-accent)
  }
  #hj-planner .pl-ov-dayhead.is-best strong{color:var(--pl-on-accent)}
  .pl-ov-cell{height:11px;border-radius:999px;border:0;background:var(--pl-tonal)}
  .pl-ov-cell.is-free{background:color-mix(in srgb,var(--pl-ok) 36%,transparent)}
  .pl-ov-cell.is-busy{background:color-mix(in srgb,var(--pl-danger) 36%,transparent)}
  .pl-ov-cell.is-tent{background:color-mix(in srgb,var(--pl-warn) 36%,transparent)}
  #hj-planner .pl-ov-cta{
   width:100%;min-height:44px;margin:.18rem 0 0;padding:.45rem 1rem;border-radius:999px;border:0;
   background:var(--pl-accent);color:var(--pl-on-accent);font-size:.82rem;font-weight:640;
   box-shadow:0 6px 18px color-mix(in srgb,var(--pl-accent) 24%,transparent);
   transition:transform .12s ease
  }
  #hj-planner .pl-ov-cta:active{transform:scale(.982)}

  /* Concept 2 Borderless Tonal Journal Memory Card & Floating Toast */
  .pl-mem-card{
   width:100%;align-self:stretch;box-sizing:border-box;
   display:grid;gap:.6rem;padding:1rem 1.05rem;border-radius:22px;border:0;
   background:var(--pl-tonal-hi);box-shadow:inset 0 1px 0 var(--pl-rim),0 5px 18px var(--pl-shadow)
  }
  .pl-mem-card h4{margin:0;font:500 1.08rem/1.22 Georgia,serif;color:var(--pl-ink)}
  .pl-mem-quote{
   margin:0;padding:.5rem .78rem;border-left:2.5px solid color-mix(in srgb,var(--pl-accent) 48%,transparent);
   border-radius:0 12px 12px 0;background:var(--pl-tonal);
   font:italic .87rem/1.44 Georgia,serif;color:var(--pl-ink);opacity:.92
  }
  .pl-toast{
   position:fixed;left:50%;bottom:calc(74px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:35;
   display:inline-flex;align-items:center;gap:.65rem;max-width:min(360px,calc(100% - 28px));
   padding:.44rem .52rem .44rem .9rem;border-radius:999px;font-size:.82rem;font-weight:580;
   color:var(--pl-ink);background:color-mix(in srgb,var(--pl-bg-a) 94%,transparent);
   border:1px solid var(--pl-rim);backdrop-filter:blur(16px);box-shadow:0 10px 30px var(--pl-shadow)
  }
  #hj-planner .pl-toast button{
   min-height:30px;margin:0;padding:.14rem .68rem;border-radius:999px;border:0;
   background:var(--pl-accent);color:var(--pl-on-accent);font-size:.76rem;font-weight:640
  }
  .pl-card-preview{
   padding:.68rem .78rem;border-radius:16px;border:1px solid var(--pl-hairline);
   background:color-mix(in srgb,var(--pl-accent) 6%,var(--pl-card));display:grid;gap:.2rem
  }
  .pl-card-preview small{font-size:.69rem;font-weight:660;letter-spacing:.05em;text-transform:uppercase;color:var(--pl-accent)}
  .pl-card-preview strong{font:500 .98rem/1.25 Georgia,serif;color:var(--pl-ink)}
  .pl-card-preview span{font-size:.77rem;color:var(--pl-muted)}
  .pl-resume-bar{
   display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.52rem .72rem;border-radius:14px;
   background:color-mix(in srgb,var(--pl-accent) 10%,var(--pl-card));
   border:1px solid color-mix(in srgb,var(--pl-accent) 28%,transparent);font-size:.8rem;color:var(--pl-ink)
  }

  /* =========================================================================
     SERENE EDITORIAL BOTTOM SHEETS (Detail, Editor, Stop, Google Calendar Sync)
     ========================================================================= */
  dialog.pl-sheet{
   color-scheme:light dark;
   position:fixed;inset:auto 0 max(8px,env(safe-area-inset-bottom));margin:0 auto;
   width:min(448px,calc(100% - 14px));max-width:none;max-height:min(90dvh,49rem);
   padding:.65rem 1.25rem 1.15rem;border-radius:28px;border:1px solid var(--pl-rim);
   background:linear-gradient(180deg,var(--pl-bg-a),var(--pl-bg-b));color:var(--pl-ink);
   box-shadow:inset 0 1px 1px var(--pl-rim),0 22px 56px var(--pl-shadow);overflow:hidden
  }
  dialog.pl-sheet[open]{display:flex;flex-direction:column;gap:.82rem}
  dialog.pl-sheet::backdrop{background:#120a0f5c;backdrop-filter:blur(8px)}
  dialog.pl-sheet::before{
   content:'';display:block;flex:none;width:34px;height:3.5px;margin:0 auto .08rem;border-radius:99px;
   background:color-mix(in srgb,var(--pl-ink) 18%,transparent)
  }
  .pl-sheet-head{display:grid;grid-template-columns:minmax(0,1fr) 34px;align-items:start;gap:.55rem;flex:none}
  .pl-sheet-head h3{margin:0;font:400 1.38rem/1.18 Georgia,serif;letter-spacing:-.018em;color:var(--pl-ink)}
  .pl-sheet-head p{margin:.2rem 0 0;font-size:.78rem;color:var(--pl-muted)}
  dialog.pl-sheet .pl-sheet-close{
   display:grid;place-items:center;width:34px;height:34px;min-width:34px;min-height:34px;margin:0;padding:0;
   border-radius:50%;border:0;background:transparent;color:var(--pl-muted)
  }
  dialog.pl-sheet .pl-sheet-close:active{background:var(--pl-well);color:var(--pl-ink)}
  dialog.pl-sheet .pl-sheet-close svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
  .pl-sheet-body{
   flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;
   display:flex;flex-direction:column;gap:.9rem;
   scrollbar-width:none
  }
  .pl-sheet-body>*{flex:0 0 auto}
  .pl-group{
   padding:.85rem 0 0;border-top:1px solid var(--pl-hairline);
   background:transparent;border-radius:0;display:grid;gap:.68rem
  }
  .pl-sheet-body>.pl-group:first-child{padding-top:0;border-top:0}
  .pl-group-head{display:flex;align-items:center;justify-content:space-between;gap:.45rem}
  .pl-group-head strong{font-size:.76rem;font-weight:660;letter-spacing:.06em;text-transform:uppercase;color:var(--pl-muted)}
  details.pl-disclosure{
   border-top:1px solid var(--pl-hairline);border-bottom:1px solid var(--pl-hairline);
   background:transparent;border-radius:0;overflow:hidden
  }
  details.pl-disclosure summary{
   list-style:none;display:flex;align-items:center;justify-content:space-between;gap:.5rem;
   padding:.72rem 0;font-size:.84rem;font-weight:580;color:var(--pl-ink);cursor:pointer
  }
  details.pl-disclosure summary::-webkit-details-marker{display:none}
  details.pl-disclosure summary small{font-size:.74rem;font-weight:480;color:var(--pl-muted)}
  details.pl-disclosure .pl-disclosure-body{padding:.1rem 0 .85rem;display:grid;gap:.7rem}

  .pl-field{display:grid;gap:.28rem}
  .pl-field>span,.pl-field>label{font-size:.73rem;font-weight:600;color:var(--pl-muted);letter-spacing:.02em}
  .pl-field input[type=text],.pl-field input[type=number],.pl-field select,.pl-field textarea{
   width:100%;min-width:0;min-height:44px;padding:.52rem .84rem;border-radius:14px;
   border:0;background:var(--pl-tonal);color:var(--pl-ink);font:inherit;outline:none;
   box-shadow:inset 0 1px 0 var(--pl-rim);transition:background-color .14s ease,box-shadow .14s ease
  }
  .pl-field input::placeholder,.pl-field textarea::placeholder{color:var(--pl-muted);opacity:.72}
  .pl-field input:focus,.pl-field select:focus,.pl-field textarea:focus{
   background:var(--pl-tonal-hi);box-shadow:0 0 0 2px color-mix(in srgb,var(--pl-accent) 30%,transparent)
  }
  dialog.pl-sheet option{background:var(--pl-bg-a);color:var(--pl-ink)}
  .pl-field textarea{min-height:72px;resize:vertical}
  .pl-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.6rem}

  /* Custom In-App Date & Time Field Triggers */
  .pl-dt-trigger{
   display:grid;grid-template-columns:16px minmax(0,1fr) 13px;align-items:center;gap:.5rem;
   width:100%;min-width:0;min-height:44px;margin:0;padding:.48rem .78rem;border-radius:14px;
   border:0;background:var(--pl-tonal);color:var(--pl-ink);text-align:start;
   box-shadow:inset 0 1px 0 var(--pl-rim);transition:background-color .14s ease,transform .12s ease
  }
  .pl-dt-trigger:active{transform:scale(.98);background:var(--pl-well-hi)}
  .pl-dt-trigger svg{width:15px;height:15px;fill:none;stroke:var(--pl-muted);stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex:none}
  .pl-dt-trigger .pl-dt-chev{width:13px;height:13px;stroke:var(--pl-muted);opacity:.65}
  .pl-dt-trigger span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.86rem;font-weight:560;font-variant-numeric:tabular-nums}
  .pl-dt-trigger.is-empty span{color:var(--pl-muted);font-weight:460}

  /* Concept 2 Borderless Tonal Chips, Swatches, Toggle Rows */
  .pl-chips{display:flex;flex-wrap:wrap;gap:.38rem}
  dialog.pl-sheet .pl-chip,dialog.pl-picker .pl-chip{
   display:inline-flex;align-items:center;gap:.3rem;margin:0;min-height:33px;padding:.2rem .76rem;border-radius:999px;
   font-size:.76rem;font-weight:560;border:0;background:var(--pl-tonal);color:var(--pl-ink);
   transition:transform .12s ease,background-color .14s ease,color .14s ease
  }
  dialog.pl-sheet .pl-chip:active,dialog.pl-picker .pl-chip:active{transform:scale(.95)}
  dialog.pl-sheet .pl-chip svg{width:14px;height:14px}
  dialog.pl-sheet .pl-chip[aria-pressed=true],dialog.pl-picker .pl-chip[aria-pressed=true]{
   background:var(--pl-accent);color:var(--pl-on-accent);font-weight:640
  }
  .pl-swatches{display:flex;flex-wrap:wrap;gap:.48rem}
  dialog.pl-sheet .pl-swatch{
   width:26px;height:26px;min-width:26px;min-height:26px;margin:0;padding:0;border-radius:50%;
   border:2px solid transparent;background:var(--sw-c);transition:transform .13s ease
  }
  dialog.pl-sheet .pl-swatch[aria-pressed=true]{border-color:var(--pl-ink);box-shadow:0 0 0 2px var(--pl-bg-a) inset;transform:scale(1.1)}
  /* Bespoke Liquid-Glass Pill Toggle Switches (Zero Native OS Checkboxes!) */
  .pl-toggle-row{
   display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.58rem 0;
   border-bottom:1px solid var(--pl-hairline);background:transparent;font-size:.85rem;font-weight:520;cursor:pointer
  }
  .pl-toggle-row:last-of-type{border-bottom:0}
  .pl-toggle-row input[type=checkbox]{
   appearance:none;-webkit-appearance:none;position:relative;flex:none;margin:0;padding:0;cursor:pointer;
   width:42px;height:24px;min-width:42px;min-height:24px;border-radius:999px;
   border:1px solid var(--pl-line);background:var(--pl-well-hi);
   transition:background-color .18s ease,border-color .18s ease,box-shadow .18s ease
  }
  .pl-toggle-row input[type=checkbox]::after{
   content:'';position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;
   background:var(--pl-card);box-shadow:0 1.5px 4px var(--pl-shadow);
   transition:transform .22s cubic-bezier(.22,1.18,.36,1),background-color .18s ease
  }
  .pl-toggle-row input[type=checkbox]:checked{
   background:var(--pl-accent);border-color:var(--pl-accent);
   box-shadow:inset 0 1px 1px rgba(255,255,255,.22)
  }
  .pl-toggle-row input[type=checkbox]:checked::after{
   transform:translateX(18px);background:var(--pl-on-accent)
  }
  .pl-toggle-row input[type=checkbox]:active::after{width:21px}
  .pl-toggle-row input[type=checkbox]:checked:active::after{transform:translateX(15px)}
  .pl-conflict-box{
   padding:.62rem .78rem;border-radius:14px;font-size:.78rem;line-height:1.42;
   background:color-mix(in srgb,var(--pl-warn) 10%,var(--pl-card));
   border:1px solid color-mix(in srgb,var(--pl-warn) 30%,transparent);color:var(--pl-ink);display:grid;gap:.2rem
  }
  .pl-sheet-footer{
   display:flex;align-items:center;gap:.6rem;flex:none;
   padding-top:.55rem;border-top:1px solid var(--pl-hairline)
  }
  dialog.pl-sheet .pl-sheet-footer button,dialog.pl-picker .pl-sheet-footer button{
   flex:1;margin:0;min-height:44px;border-radius:999px;font-size:.88rem;font-weight:580;
   border:1px solid var(--pl-line);background:transparent;color:var(--pl-ink)
  }
  dialog.pl-sheet .pl-sheet-footer button.is-ghost{border-color:transparent;background:transparent;color:var(--pl-muted);flex:0 0 auto;padding:0 .9rem}
  dialog.pl-sheet .pl-sheet-footer button.is-primary,dialog.pl-picker .pl-sheet-footer button.is-primary{
   background:var(--pl-accent);color:var(--pl-on-accent);border-color:transparent;font-weight:620
  }
  dialog.pl-sheet .pl-sheet-footer button.is-danger{
   flex:0 0 auto;padding:0 .95rem;border-color:transparent;background:transparent;color:var(--pl-danger)
  }
  .pl-list-add{display:flex;gap:.38rem;align-items:center}
  .pl-list-add input{
   flex:1;min-width:0;min-height:42px;padding:.5rem .82rem;border-radius:14px;
   border:0;background:var(--pl-tonal);color:var(--pl-ink);
   box-shadow:inset 0 1px 0 var(--pl-rim);
   font:inherit;font-size:.88rem;box-sizing:border-box;transition:background-color .14s ease,box-shadow .14s ease
  }
  .pl-list-add input::placeholder{color:var(--pl-muted);opacity:.74}
  .pl-list-add input:focus{outline:none;background:var(--pl-tonal-hi);box-shadow:0 0 0 2px color-mix(in srgb,var(--pl-accent) 30%,transparent)}
  dialog.pl-sheet .pl-list-add button{
   flex:none;margin:0;min-height:42px;padding:0 .95rem;border-radius:14px;
   border:0;background:var(--pl-accent);color:var(--pl-on-accent);font-weight:620
  }

  /* =========================================================================
     CUSTOM EDITORIAL DATE PICKER & HAIRLINE SCROLL-WHEEL TIME PICKER (Concept A & B)
     ========================================================================= */
  dialog.pl-picker{
   color-scheme:light dark;
   position:fixed;inset:auto 0 max(10px,env(safe-area-inset-bottom));margin:0 auto;
   width:min(404px,calc(100% - 18px));max-width:none;max-height:min(86dvh,42rem);
   padding:.65rem 1.25rem 1.15rem;border-radius:28px;border:1px solid var(--pl-rim);
   background:linear-gradient(180deg,var(--pl-bg-a),var(--pl-bg-b));color:var(--pl-ink);
   box-shadow:inset 0 1px 1px var(--pl-rim),0 24px 60px rgba(12,5,10,.36);overflow:hidden
  }
  dialog.pl-picker[open]{display:flex;flex-direction:column;gap:.65rem;animation:plPickIn .2s cubic-bezier(.2,.8,.26,1)}
  dialog.pl-picker::backdrop{background:#12081058;backdrop-filter:blur(9px)}
  dialog.pl-picker::before{
   content:'';display:block;flex:none;width:34px;height:3.5px;margin:0 auto .06rem;border-radius:99px;
   background:color-mix(in srgb,var(--pl-ink) 18%,transparent)
  }
  @keyframes plPickIn{from{opacity:.4;transform:translateY(14px) scale(.985)}to{opacity:1;transform:none}}
  .pl-pk-body{
   flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:.7rem;
   scrollbar-width:none
  }
  .pl-pk-body>*{flex:0 0 auto}
  .pl-pk-head{display:grid;grid-template-columns:minmax(36px,auto) minmax(0,1fr) minmax(36px,auto);align-items:center;gap:.45rem;text-align:center}
  .pl-pk-head h4{margin:0;font:500 1.08rem/1.2 Georgia,serif;color:var(--pl-ink);white-space:nowrap}
  .pl-pk-head > :first-child{justify-self:start}
  .pl-pk-head > :last-child{justify-self:end}
  dialog.pl-picker .pl-pk-clear{
   min-height:30px;margin:0;padding:.14rem .62rem;border-radius:999px;white-space:nowrap;
   border:1px solid var(--pl-line);background:transparent;color:var(--pl-muted);font-size:.74rem;font-weight:580
  }
  .pl-pk-month-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.4rem}
  dialog.pl-picker .pl-pk-month-btn{
   margin:0;min-height:40px;border-radius:12px;border:1px solid var(--pl-hairline);background:transparent;
   color:var(--pl-ink);font-size:.83rem;font-weight:560
  }
  dialog.pl-picker .pl-pk-month-btn[aria-pressed=true]{background:var(--pl-accent);color:var(--pl-on-accent);border-color:transparent}
  dialog.pl-picker .pl-pk-day{
   display:grid;place-items:center;aspect-ratio:1;min-height:38px;width:100%;margin:0;padding:0;
   border-radius:50%;border:1px solid transparent;background:transparent;color:var(--pl-ink);
   font-size:.86rem;font-weight:500;font-variant-numeric:tabular-nums;transition:transform .12s ease,background-color .13s ease
  }
  dialog.pl-picker .pl-pk-day:active{transform:scale(.88)}
  dialog.pl-picker .pl-pk-day.is-other{opacity:.28}
  dialog.pl-picker .pl-pk-day.is-today{border-color:color-mix(in srgb,var(--pl-accent) 55%,transparent);font-weight:660}
  dialog.pl-picker .pl-pk-day.is-selected{background:var(--pl-accent);color:var(--pl-on-accent);border-color:transparent;font-weight:640}
  dialog.pl-picker .pl-pk-day.is-dim{opacity:.4}

  /* Airy Hairline Alarm Scroll Wheel (Concept A Screen 3) */
  .pl-wheel-sub{font-size:.78rem;font-weight:500;color:var(--pl-muted);text-align:center;margin:-.32rem 0 .1rem;font-variant-numeric:tabular-nums}
  .pl-wheel-stage{
   position:relative;display:grid;grid-template-columns:1fr 18px 1fr;align-items:center;
   height:212px;max-width:16.5rem;width:100%;margin:0 auto;
   background:transparent;border:0;overflow:hidden;user-select:none;-webkit-user-select:none
  }
  .pl-wheel-band{
   position:absolute;left:0;right:0;top:50%;height:46px;transform:translateY(-50%);
   pointer-events:none;background:transparent;
   border-top:1px solid var(--pl-line);border-bottom:1px solid var(--pl-line)
  }
  .pl-wheel-col{
   position:relative;height:100%;overflow:hidden;cursor:ns-resize;touch-action:none;outline:none;
   -webkit-mask-image:linear-gradient(180deg,transparent 0%,#000 24%,#000 76%,transparent 100%);
   mask-image:linear-gradient(180deg,transparent 0%,#000 24%,#000 76%,transparent 100%)
  }
  .pl-wheel-col:focus-visible{box-shadow:inset 0 0 0 1.5px var(--pl-accent);border-radius:12px}
  .pl-wheel-item{
   position:absolute;left:0;right:0;top:50%;height:44px;margin-top:-22px;
   display:grid;place-items:center;pointer-events:none;will-change:transform,opacity;
   font:460 1.95rem/1 system-ui,-apple-system,sans-serif;font-variant-numeric:tabular-nums;
   letter-spacing:-.02em;color:var(--pl-muted)
  }
  .pl-wheel-item.is-active{color:var(--pl-ink);font-weight:540}
  .pl-wheel-colon{
   position:relative;z-index:2;text-align:center;font:520 1.65rem/1 system-ui,sans-serif;
   color:var(--pl-ink);opacity:.82;transform:translateY(-2px);pointer-events:none
  }
  .pl-wheel-ampm{
   display:inline-flex;align-items:center;justify-content:center;gap:.32rem;margin:.1rem auto;
   font-size:.82rem;color:var(--pl-muted)
  }
  .pl-wheel-ampm-sep{opacity:.4;user-select:none}
  dialog.pl-picker .pl-wheel-ampm button{
   margin:0;min-height:30px;padding:.15rem .62rem;border:0;border-radius:9px;background:transparent;
   color:var(--pl-muted);font-size:.8rem;font-weight:560;transition:background-color .14s ease,color .14s ease
  }
  dialog.pl-picker .pl-wheel-ampm button[aria-pressed=true]{
   background:color-mix(in srgb,var(--pl-accent) 16%,transparent);color:var(--pl-accent);font-weight:660
  }
  .pl-feed-url{
   font:500 .75rem/1.38 ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all;
   padding:.58rem .72rem;border-radius:13px;background:var(--pl-card);border:1px solid var(--pl-hairline);color:var(--pl-ink)
  }
  dialog.pl-sheet .pl-export-open{
   display:inline-flex;align-items:center;gap:.38rem;margin:0;min-height:34px;padding:.24rem .82rem;
   border-radius:999px;font-size:.78rem;font-weight:560;white-space:nowrap;
   border:1px solid var(--pl-line);background:transparent;color:var(--pl-ink)
  }
  dialog.pl-sheet .pl-export-open:active{background:var(--pl-well);transform:scale(.96)}
  dialog.pl-sheet .pl-export-open small{font-size:.68rem;font-weight:500;color:var(--pl-muted);margin-left:.15rem}
  dialog.pl-sheet .pl-export-open svg{width:14px;height:14px;flex:none;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
  .pl-link-btn{text-decoration:none}
  @media(prefers-reduced-motion:reduce){
   dialog.pl-picker[open]{animation:none}
  }
 `;
 document.head.append(style);

 /* Date & Time Formatting Helpers */
 const todayStr = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
 };
 const parseDay = str => { const [y,m,d] = str.split('-').map(Number); return new Date(y, m - 1, d); };
 const fmtDay = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
 const addDays = (str, n) => { const d = parseDay(str); d.setDate(d.getDate() + n); return fmtDay(d); };
 const diffDays = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 86400000);
 const timeToMin = t => {
  if (!t || !/^\d\d:\d\d$/.test(t)) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
 };
 const minToTime = mins => {
  const wrapped = ((Math.round(mins) % 1440) + 1440) % 1440;
  return String(Math.floor(wrapped / 60)).padStart(2, '0') + ':' + String(wrapped % 60).padStart(2, '0');
 };
 const durationMins = (start, end) => {
  const s = timeToMin(start), e = timeToMin(end);
  if (s === null || e === null) return 0;
  return e >= s ? e - s : (1440 - s + e);
 };
 const fmtDur = mins => {
  if (!mins || mins <= 0) return '';
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
 };
 const fmtShortDate = str => {
  if (!str) return '';
  const d = parseDay(str);
  return d.toLocaleDateString([], {month:'short', day:'numeric'});
 };
 const fmtMedDate = str => {
  if (!str) return '';
  const d = parseDay(str);
  return d.toLocaleDateString([], {weekday:'short', month:'short', day:'numeric'});
 };
 const fmtLongDate = str => {
  if (!str) return '';
  const d = parseDay(str);
  return d.toLocaleDateString([], {weekday:'short', month:'short', day:'numeric', year:'numeric'});
 };
 const fmtTime = t => {
  if (!t || !/^\d\d:\d\d$/.test(t)) return '';
  const [h, m] = t.split(':').map(Number);
  const d = new Date(2026, 0, 1, h, m);
  return d.toLocaleTimeString([], {hour:'numeric', minute:'2-digit'});
 };
 const roomMembers = () => Array.isArray(data.members) && data.members.length ? data.members : [data.user, data.peer].filter(Boolean);
 const ownerOptions = () => ['Both', ...roomMembers()];
 const memberColorVars = ['var(--pl-hazel)', 'var(--pl-josh)', 'var(--pl-sw-amber)', 'var(--pl-sw-lavender)', 'var(--pl-sw-coral)', 'var(--pl-sw-plum)', 'var(--pl-sw-teal)'];
 const memberSwatchNames = ['rose', 'sky', 'amber', 'lavender', 'coral', 'plum', 'teal', 'sage'];
 const personLabel = acct => {
  if (acct === 'Both') return roomMembers().length > 2 ? 'Everyone' : 'Both of us';
  return typeof displayName === 'function' ? displayName(acct) : acct;
 };
 const colorVar = c => SWATCHES.includes(c) ? `var(--pl-sw-${c})` : 'var(--pl-accent)';
 const ownerColor = owner => {
  if (!owner || owner === 'Both') return 'var(--pl-both)';
  const idx = roomMembers().indexOf(owner);
  return idx >= 0 ? memberColorVars[idx % memberColorVars.length] : 'var(--pl-both)';
 };

 function svgEl(def) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('pl-ico');
  if (typeof def === 'string') {
   const p = document.createElementNS(ns, 'path');
   p.setAttribute('d', def);
   svg.append(p);
   return svg;
  }
  if (def?.fill) {
   const f = document.createElementNS(ns, 'path');
   f.setAttribute('d', def.fill);
   f.setAttribute('fill', 'currentColor');
   f.setAttribute('fill-opacity', def.op ?? '0.18');
   f.setAttribute('stroke', 'none');
   svg.append(f);
  }
  if (def?.solid) {
   const s = document.createElementNS(ns, 'path');
   s.setAttribute('d', def.solid);
   s.setAttribute('fill', 'currentColor');
   s.setAttribute('stroke', 'none');
   svg.append(s);
  }
  const strokes = Array.isArray(def?.d) ? def.d : (def?.d ? [def.d] : []);
  for (const d of strokes) {
   const p = document.createElementNS(ns, 'path');
   p.setAttribute('d', d);
   svg.append(p);
  }
  return svg;
 }
 function icoBtn(text, cls, fn, {lead = null, trail = null} = {}) {
  const b = btn('', cls ? cls + ' pl-btn-ico' : 'pl-btn-ico', fn);
  if (lead) b.append(svgEl(lead));
  if (text) b.append(document.createTextNode(text));
  if (trail) b.append(svgEl(trail));
  return b;
 }
 function emptyState(iconDef, title, sub, actionEl = null) {
  const emp = mk('div', 'pl-empty');
  const emb = mk('div', 'pl-empty-emblem');
  emb.append(svgEl(iconDef));
  emp.append(emb, mk('strong', '', title), mk('span', '', sub));
  if (actionEl) emp.append(actionEl);
  return emp;
 }
 /* Ghosted Fine-Line Route & Outing Ticket Watermark (Concept 2 Signature Motif) */
 function makeTicketWatermark() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 112 76');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('pl-wm-art');
  const add = (tag, attrs) => {
   const el = document.createElementNS(ns, tag);
   for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
   svg.append(el);
  };
  add('path', {
   d:'M52 24 L94 12 a5 5 0 0 1 6 3.5 l2 7 a5 5 0 0 0-3.5 6.2 5 5 0 0 0 6.2 3.5 l2 7 a5 5 0 0 1-3.5 6 L61 57 a5 5 0 0 1-6-3.5 l-2-7 a5 5 0 0 0 3.5-6.2 5 5 0 0 0-6.2-3.5 l-2-7 a5 5 0 0 1 3.7-5.8 Z',
   fill:'none', stroke:'currentColor', 'stroke-width':'1.6', 'stroke-linejoin':'round'
  });
  add('path', {
   d:'M78 17 l9 31',
   fill:'none', stroke:'currentColor', 'stroke-width':'1.3', 'stroke-dasharray':'3 3', 'stroke-linecap':'round'
  });
  add('path', {
   d:'M8 58 C24 58 26 42 40 42 C50 42 50 52 58 50',
   fill:'none', stroke:'currentColor', 'stroke-width':'1.5', 'stroke-dasharray':'3.5 3.5', 'stroke-linecap':'round'
  });
  add('path', {
   d:'M28 33 c-4.5-3.6-7.5-7-7.5-11 a7.5 7.5 0 1 1 15 0 c0 4-3 7.4-7.5 11 Z',
   fill:'currentColor', 'fill-opacity':'0.22', stroke:'currentColor', 'stroke-width':'1.5'
  });
  add('path', {
   d:'M28 24.8 c-1-.8-2.3-1.7-2.3-2.9 a1.35 1.35 0 0 1 2.3-.95 1.35 1.35 0 0 1 2.3.95 c0 1.2-1.3 2.1-2.3 2.9 Z',
   fill:'currentColor', stroke:'none'
  });
  return svg;
 }
 function mk(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
 }
 function btn(text, cls, fn) {
  const b = mk('button', cls, text);
  b.type = 'button';
  if (fn) b.onclick = fn;
  return b;
 }
 async function apiCall(path = '', body = null) {
  const base = getApi();
  if (!base) throw Error('Select a conversation first.');
  const url = base + (path ? (path.startsWith('?') ? path : '/' + path) : '');
  const opts = body ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)} : {cache:'no-store'};
  const res = await fetch(url, opts);
  const resData = await res.json().catch(() => ({}));
  if (!res.ok) throw Error(resData.error || 'Could not update Calendar & Planner.');
  return resData;
 }

 /* Recurrence & Matching Logic */
 function eventOccursOn(ev, dateStr) {
  if (!ev || ev.status === 'cancelled' || !ev.startDate) return false;
  const end = ev.endDate && ev.endDate >= ev.startDate ? ev.endDate : ev.startDate;
  const span = diffDays(ev.startDate, end);
  const rec = ev.recurrence || {freq:'none', interval:1, days:[], until:''};
  if (dateStr < ev.startDate) return false;
  if (rec.until && dateStr > rec.until) return false;
  if (!rec.freq || rec.freq === 'none') return dateStr >= ev.startDate && dateStr <= end;
  const interval = Math.max(1, Number(rec.interval) || 1);
  if (rec.freq === 'daily' || rec.freq === 'custom') {
   const mod = diffDays(ev.startDate, dateStr) % interval;
   return mod >= 0 && mod <= span;
  }
  if (rec.freq === 'weekly') {
   const days = Array.isArray(rec.days) && rec.days.length ? rec.days : [parseDay(ev.startDate).getDay()];
   for (let off = 0; off <= span; off++) {
    const startCand = addDays(dateStr, -off);
    if (startCand < ev.startDate) continue;
    const weeks = Math.floor(diffDays(ev.startDate, startCand) / 7);
    if (weeks >= 0 && weeks % interval === 0 && days.includes(parseDay(startCand).getDay())) return true;
   }
   return false;
  }
  if (rec.freq === 'monthly') {
   const [sy,sm,sd] = ev.startDate.split('-').map(Number);
   for (let off = 0; off <= span; off++) {
    const cand = addDays(dateStr, -off);
    if (cand < ev.startDate) continue;
    const [cy,cm,cd] = cand.split('-').map(Number);
    const months = (cy - sy) * 12 + (cm - sm);
    if (months < 0 || months % interval !== 0) continue;
    const maxD = new Date(cy, cm, 0).getDate();
    if (cd === Math.min(sd, maxD)) return true;
   }
   return false;
  }
  if (rec.freq === 'yearly') {
   const [sy,sm,sd] = ev.startDate.split('-').map(Number);
   for (let off = 0; off <= span; off++) {
    const cand = addDays(dateStr, -off);
    if (cand < ev.startDate) continue;
    const [cy,cm,cd] = cand.split('-').map(Number);
    const yrs = cy - sy;
    if (yrs < 0 || yrs % interval !== 0 || cm !== sm) continue;
    const maxD = new Date(cy, cm, 0).getDate();
    if (cd === Math.min(sd, maxD)) return true;
   }
   return false;
  }
  return false;
 }
 function nextMilestoneDate(m, today = todayStr()) {
  if (!m?.date) return null;
  if (m.recurring === 'none') return m.date >= today ? m.date : null;
  const [sy,sm,sd] = m.date.split('-').map(Number);
  const [ty,tm] = today.split('-').map(Number);
  if (m.recurring === 'monthly') {
   let y = ty, mo = tm;
   for (let i = 0; i < 3; i++) {
    const maxD = new Date(y, mo, 0).getDate();
    const c = y + '-' + String(mo).padStart(2,'0') + '-' + String(Math.min(sd, maxD)).padStart(2,'0');
    if (c >= today && c >= m.date) return c;
    mo++; if (mo > 12) { mo = 1; y++; }
   }
   return null;
  }
  let y = Math.max(sy, ty);
  for (let i = 0; i < 2; i++) {
   const maxD = new Date(y, sm, 0).getDate();
   const c = y + '-' + String(sm).padStart(2,'0') + '-' + String(Math.min(sd, maxD)).padStart(2,'0');
   if (c >= today) return c;
   y++;
  }
  return null;
 }
 function availabilityMatches(av, dateStr) {
  if (!av) return false;
  if (av.recurring) return Array.isArray(av.days) && av.days.includes(parseDay(dateStr).getDay());
  if (!av.startDate) return false;
  const end = av.endDate && av.endDate >= av.startDate ? av.endDate : av.startDate;
  return dateStr >= av.startDate && dateStr <= end;
 }

 /* State */
 let data = {
  user:'', peer:'', version:-1, events:[], tasks:[], milestones:[], availability:[], bucket:[],
  prefs:{events:true,reminders:true,tasks:true,proposals:true,chatStrip:true}, suggestedDays:[], summary:null
 };
 let activeTab = 'calendar'; // 'calendar' | 'plans' | 'todo' | 'schedule' | 'moments'
 let momentsSub = 'countdowns'; // 'countdowns' | 'bucket' | 'memories'
 let calView = 'month'; // 'month' | 'week' | 'day' | 'agenda'
 let calScope = 'all'; // 'all' | 'both' | 'Hazel' | 'Josh' | 'dates'
 let selectedDate = todayStr();
 let cursorMonth = parseDay(selectedDate); cursorMonth.setDate(1);
 let planFilter = 'upcoming';
 let taskFilter = 'open';
 let bucketFilter = 'all';
 let loadingPlanner = false;
 let stripDismissedKey = '';

 /* Main Planner Dialog + Top-Layer Sub-Sheets */
 const dialog = mk('dialog');
 dialog.id = 'hj-planner';
 dialog.setAttribute('aria-labelledby', 'hj-planner-title');

 const head = mk('div', 'pl-head');
 const headLeft = mk('div', 'pl-head-left');
 const backBtn = btn('', 'pl-ghost-icon', () => dialog.close());
 backBtn.setAttribute('aria-label', 'Close Calendar & Planner');
 backBtn.append(svgEl(ICONS.back));
 const headCopy = mk('div', 'pl-head-copy');
 const headTitle = mk('h2', '', 'Planner'); headTitle.id = 'hj-planner-title';
 const headSub = mk('small', '', 'Haru');
 headCopy.append(headTitle, headSub);
 headLeft.append(backBtn, headCopy);
 const headActions = mk('div', 'pl-head-actions');
 const prefsBtn = btn('', 'pl-ghost-icon', () => openPrefsSheet());
 prefsBtn.setAttribute('aria-label', 'Planner settings & Google Calendar');
 prefsBtn.title = 'Planner settings & Google Calendar';
 prefsBtn.append(svgEl(ICONS.gear));
 const addBtn = btn('', 'pl-ghost-icon', () => openQuickAdd());
 addBtn.setAttribute('aria-label', 'Add to planner');
 addBtn.append(svgEl(ICONS.plus));
 headActions.append(prefsBtn, addBtn);
 head.append(headLeft, headActions);

 const bodyEl = mk('div', 'pl-body');
 const statusBar = mk('p', 'pl-status-bar'); statusBar.setAttribute('role', 'status');
 const dockWrap = mk('div', 'pl-dock-wrap');
 const dockEl = mk('nav', 'pl-dock'); dockEl.setAttribute('role', 'tablist'); dockEl.setAttribute('aria-label', 'Planner sections');
 dockWrap.append(dockEl);
 const toastEl = mk('div', 'pl-toast'); toastEl.hidden = true; toastEl.setAttribute('role', 'status');
 dialog.append(head, bodyEl, toastEl, dockWrap);
 document.body.append(dialog);

 let toastTimer = 0;
 function showUndoToast(message, onUndo) {
  clearTimeout(toastTimer);
  toastEl.replaceChildren(mk('span', '', message));
  if (onUndo) {
   toastEl.append(btn('Undo', '', async () => {
    clearTimeout(toastTimer);
    toastEl.hidden = true;
    try { await onUndo(); } catch (err) { showError(err.message); }
   }));
  }
  toastEl.hidden = false;
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 4200);
 }

 const DRAFT_KEY = 'hj-planner-draft-v1';
 function readPlannerDraft() {
  try {
   const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
   if (raw && typeof raw === 'object' && Date.now() - (raw.savedAt || 0) < 48 * 3600000 && (raw.title || raw.itinerary?.length)) return raw;
  } catch {}
  return null;
 }
 function savePlannerDraft(draft) {
  try {
   if (!draft || (!draft.title?.trim() && !draft.itinerary?.length)) { localStorage.removeItem(DRAFT_KEY); return; }
   localStorage.setItem(DRAFT_KEY, JSON.stringify({...draft, savedAt:Date.now()}));
  } catch {}
 }
 function clearPlannerDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch {}
 }

 const subDialog = mk('dialog', 'pl-sheet');
 subDialog.id = 'hj-planner-sheet';
 document.body.append(subDialog);
 subDialog.addEventListener('click', e => { if (e.target === subDialog) subDialog.close(); });

 const stopDialog = mk('dialog', 'pl-sheet');
 stopDialog.id = 'hj-planner-stop';
 document.body.append(stopDialog);
 stopDialog.addEventListener('click', e => { if (e.target === stopDialog) stopDialog.close(); });

 const pickerDialog = mk('dialog', 'pl-picker');
 pickerDialog.id = 'hj-planner-picker';
 document.body.append(pickerDialog);
 pickerDialog.addEventListener('click', e => { if (e.target === pickerDialog) pickerDialog.close(); });

 function showError(msg) {
  statusBar.textContent = msg || '';
  if (msg && !bodyEl.contains(statusBar)) bodyEl.prepend(statusBar);
 }

 /* =========================================================================
    CUSTOM IN-APP DATE & TIME RANGE PICKERS (Availability-Aware, Zero Native Popups)
    ========================================================================= */
 function dayAvailabilityHint(dateStr) {
  const hasBusy = (data.availability || []).some(a => a.status === 'busy' && availabilityMatches(a, dateStr))
   || (data.events || []).some(e => e.status !== 'cancelled' && eventOccursOn(e, dateStr));
  if (hasBusy) return 'busy';
  const freeDay = (data.suggestedDays || []).some(s => s.date === dateStr);
  return freeDay ? 'free' : '';
 }

 function monthGridCells(monthDate) {
  const firstDow = monthDate.getDay();
  const daysInMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate();
  const totalSlots = firstDow + daysInMonth <= 35 ? 35 : 42;
  const startGrid = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1 - firstDow);
  const out = [];
  for (let i = 0; i < totalSlots; i++) {
   out.push(new Date(startGrid.getFullYear(), startGrid.getMonth(), startGrid.getDate() + i));
  }
  return out;
 }

 function openDatePicker({value = '', endValue = '', title = 'Choose date', minDate = '', optional = false, allowRange = false, showAvailability = true, onSelect, onSelectRange}) {
  const today = todayStr();
  let chosen = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
  let chosenEnd = allowRange && endValue && /^\d{4}-\d{2}-\d{2}$/.test(endValue) && endValue >= chosen ? endValue : chosen;
  let rangeMode = Boolean(allowRange && chosen && chosenEnd && chosenEnd > chosen);
  let pickingSecond = false;
  let viewDate = parseDay(chosen || today); viewDate.setDate(1);
  let mode = 'days'; // 'days' | 'months' | 'years'

  const finishSingle = dStr => {
   pickerDialog.close();
   if (allowRange && onSelectRange) onSelectRange(dStr, dStr);
   else onSelect?.(dStr);
  };

  const render = () => {
   pickerDialog.replaceChildren();
   const hdr = mk('div', 'pl-pk-head');
   if (optional && chosen) {
    hdr.append(btn('Clear', 'pl-pk-clear', () => { pickerDialog.close(); onSelect?.(''); onSelectRange?.('', ''); }));
   } else {
    hdr.append(mk('span'));
   }
   hdr.append(mk('h4', '', rangeMode ? (pickingSecond ? 'Pick end date' : 'Pick start date') : title));
   const closeB = btn('', 'pl-ghost-icon', () => pickerDialog.close());
   closeB.setAttribute('aria-label', 'Close date picker');
   closeB.append(svgEl(ICONS.close));
   hdr.append(closeB);

   const body = mk('div', 'pl-pk-body');

   if (allowRange) {
    const modeSeg = mk('div', 'pl-pk-mode-seg');
    const singleB = icoBtn('Single day', 'pl-pk-mode-btn', () => {
     if (!rangeMode) return;
     rangeMode = false; pickingSecond = false; chosenEnd = chosen; render();
    }, {lead:ICONS.cal});
    singleB.setAttribute('aria-pressed', String(!rangeMode));
    const multiB = icoBtn('Multi-day', 'pl-pk-mode-btn', () => {
     if (rangeMode) return;
     rangeMode = true; pickingSecond = Boolean(chosen); render();
    }, {lead:ICONS.rangeSpan});
    multiB.setAttribute('aria-pressed', String(rangeMode));
    modeSeg.append(singleB, multiB);
    body.append(modeSeg);
   }

   if (!rangeMode) {
    const quick = mk('div', 'pl-chips');
    quick.style.justifyContent = 'center';
    const satOff = (6 - parseDay(today).getDay() + 7) % 7 || 7;
    const quickItems = [
     ['Today', today],
     ['Tomorrow', addDays(today, 1)],
     ['This Sat', addDays(today, satOff)],
     ['Next week', addDays(today, 7)]
    ];
    for (const [lbl, dStr] of quickItems) {
     if (minDate && dStr < minDate) continue;
     const qb = btn(lbl, 'pl-chip', () => finishSingle(dStr));
     qb.setAttribute('aria-pressed', String(chosen === dStr));
     quick.append(qb);
    }
    body.append(quick);
   } else {
    const summaryText = chosen
     ? (chosenEnd && chosenEnd > chosen ? `${fmtMedDate(chosen)} – ${fmtMedDate(chosenEnd)}` : `${fmtMedDate(chosen)} – Tap end date`)
     : 'Tap start date, then end date';
    body.append(mk('div', 'pl-wheel-sub', summaryText));
   }

   /* Month/Year navigation */
   const nav = mk('div', 'pl-cal-nav');
   const yrStart = Math.floor(viewDate.getFullYear() / 12) * 12;
   const prev = btn('', 'pl-circle', () => {
    if (mode === 'days') viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1);
    else if (mode === 'months') viewDate = new Date(viewDate.getFullYear() - 1, viewDate.getMonth(), 1);
    else viewDate = new Date(viewDate.getFullYear() - 12, viewDate.getMonth(), 1);
    render();
   });
   prev.setAttribute('aria-label', 'Previous');
   prev.append(svgEl(ICONS.chevL));
   const next = btn('', 'pl-circle', () => {
    if (mode === 'days') viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1);
    else if (mode === 'months') viewDate = new Date(viewDate.getFullYear() + 1, viewDate.getMonth(), 1);
    else viewDate = new Date(viewDate.getFullYear() + 12, viewDate.getMonth(), 1);
    render();
   });
   next.setAttribute('aria-label', 'Next');
   next.append(svgEl(ICONS.chevR));
   const titleLabel = mode === 'days'
    ? MONTH_NAMES[viewDate.getMonth()] + ' ' + viewDate.getFullYear()
    : mode === 'months' ? String(viewDate.getFullYear()) : `${yrStart} – ${yrStart + 11}`;
   const titleBtn = btn(titleLabel, 'pl-pill-btn', () => {
    mode = mode === 'days' ? 'months' : mode === 'months' ? 'years' : 'days';
    render();
   });
   titleBtn.append(svgEl(ICONS.chevD));
   nav.append(prev, titleBtn, next);
   body.append(nav);

   if (mode === 'years') {
    const yg = mk('div', 'pl-pk-month-grid');
    for (let y = yrStart; y < yrStart + 12; y++) {
     const yb = btn(String(y), 'pl-pk-month-btn', () => { viewDate = new Date(y, viewDate.getMonth(), 1); mode = 'months'; render(); });
     yb.setAttribute('aria-pressed', String(y === viewDate.getFullYear()));
     yg.append(yb);
    }
    body.append(yg);
   } else if (mode === 'months') {
    const mg = mk('div', 'pl-pk-month-grid');
    MONTH_SHORT.forEach((mLbl, idx) => {
     const mb = btn(mLbl, 'pl-pk-month-btn', () => { viewDate = new Date(viewDate.getFullYear(), idx, 1); mode = 'days'; render(); });
     mb.setAttribute('aria-pressed', String(idx === viewDate.getMonth()));
     mg.append(mb);
    });
    body.append(mg);
   } else {
    const wk = mk('div', 'pl-weekdays');
    for (const d of DAY_NAMES) wk.append(mk('span', '', d[0]));
    body.append(wk);

    const grid = mk('div', 'pl-month-grid');
    for (const cd of monthGridCells(viewDate)) {
     const key = fmtDay(cd);
     const inM = cd.getMonth() === viewDate.getMonth();
     const dim = Boolean(minDate && key < minDate);
     const isStart = Boolean(chosen && key === chosen);
     const isEnd = Boolean(rangeMode && chosenEnd && key === chosenEnd);
     const isMid = Boolean(rangeMode && chosen && chosenEnd && key > chosen && key < chosenEnd);
     const hint = showAvailability && inM && key >= today ? dayAvailabilityHint(key) : '';
     const cls = 'pl-pk-day' + (!inM ? ' is-other' : '') + (key === today ? ' is-today' : '')
      + ((isStart || isEnd) ? ' is-selected' : '')
      + (hint ? ' is-' + hint : '')
      + (isMid ? ' is-range-mid' : '')
      + (rangeMode && isStart && chosenEnd > chosen ? ' is-range-start' : '')
      + (rangeMode && isEnd && chosenEnd > chosen ? ' is-range-end' : '')
      + (dim ? ' is-dim' : '');
     const cell = btn(String(cd.getDate()), cls, () => {
      if (!rangeMode) { chosen = key; finishSingle(key); return; }
      if (!pickingSecond || !chosen || key < chosen) {
       chosen = key; chosenEnd = key; pickingSecond = true; render();
      } else {
       chosenEnd = key; pickingSecond = false; render();
      }
     });
     grid.append(cell);
    }
    body.append(grid);
    if (showAvailability) {
     const leg = mk('div', 'pl-pk-legend');
     const s1 = mk('span'); s1.append(mk('i', 'pl-leg-swatch'), 'Both free');
     const s2 = mk('span'); s2.append(mk('i', 'pl-leg-dash'), 'Scheduled');
     leg.append(s1, s2);
     body.append(leg);
    }
   }

   if (rangeMode) {
    const foot = mk('div', 'pl-sheet-footer');
    foot.style.borderTop = '0'; foot.style.paddingTop = '.2rem';
    foot.append(btn(chosen && chosenEnd > chosen ? `Use ${fmtShortDate(chosen)} – ${fmtShortDate(chosenEnd)}` : 'Use selected date', 'is-primary', () => {
     const s = chosen || today;
     const e = chosenEnd && chosenEnd >= s ? chosenEnd : s;
     pickerDialog.close();
     onSelectRange?.(s, e);
    }));
    pickerDialog.append(hdr, body, foot);
   } else {
    pickerDialog.append(hdr, body);
   }
  };
  render();
  if (!pickerDialog.open) pickerDialog.showModal();
 }

 /* Alarm-style infinite-wrapping drum scroll wheel (mirrors AlarmWheel.java) */
 function createNumberWheel({label, min, max, initial, pad = false, onChange}) {
  const ROW_H = 44;
  const count = max - min + 1;
  const mod = (n, m) => ((n % m) + m) % m;
  const labels = Array.from({length:count}, (_, i) => {
   const v = min + i;
   return pad ? String(v).padStart(2, '0') : String(v);
  });
  let selected = Math.max(min, Math.min(max, initial));
  let position = selected - min;
  let targetPosition = null;
  let rafId = 0;
  let lastTick = 0;

  const col = mk('div', 'pl-wheel-col');
  col.tabIndex = 0;
  col.setAttribute('role', 'spinbutton');
  col.setAttribute('aria-label', label);
  col.setAttribute('aria-valuemin', String(min));
  col.setAttribute('aria-valuemax', String(max));

  const slots = Array.from({length:5}, () => {
   const item = mk('div', 'pl-wheel-item');
   col.append(item);
   return item;
  });

  const paint = () => {
   const center = Math.round(position);
   for (let i = 0; i < 5; i++) {
    const row = center - 2 + i;
    const dist = Math.abs(row - position);
    const prom = Math.max(0, 1 - dist);
    const scale = 0.67 + 0.33 * prom;
    const alpha = dist < 1 ? (1 - 0.42 * dist) : (0.58 * Math.max(0, 2.2 - dist) / 1.2);
    const el = slots[i];
    el.textContent = labels[mod(row, count)];
    el.style.transform = `translate3d(0,${((row - position) * ROW_H).toFixed(1)}px,0) scale(${scale.toFixed(3)})`;
    el.style.opacity = Math.max(0, Math.min(1, alpha)).toFixed(3);
    el.classList.toggle('is-active', dist < 0.5);
   }
   col.setAttribute('aria-valuenow', String(selected));
   col.setAttribute('aria-valuetext', labels[selected - min]);
  };

  const stopAnim = () => {
   if (rafId) cancelAnimationFrame(rafId);
   rafId = 0;
   targetPosition = null;
  };
  const tick = () => {
   const now = performance.now();
   if (now - lastTick < 45) return;
   lastTick = now;
   try { navigator.vibrate?.(4); } catch {}
  };
  const moveTo = (target, feedback, updateSelection = true) => {
   position = target;
   const next = min + mod(Math.round(position), count);
   if (updateSelection && next !== selected) {
    selected = next;
    onChange?.(next);
    if (feedback) tick();
   }
   paint();
  };
  const glideTo = (targetRow, feedback = false, durationOverride = 0, showIntermediate = true) => {
   stopAnim();
   const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
   const from = position, delta = targetRow - from;
   if (reduce || Math.abs(delta) < 0.01) { moveTo(targetRow, feedback); return; }
   targetPosition = targetRow;
   const dur = durationOverride || Math.min(360, 150 + Math.round(Math.abs(delta) * 26));
   const startT = performance.now();
   const step = now => {
    const t = Math.min(1, (now - startT) / dur);
    const ease = 1 - Math.pow(1 - t, 3);
    moveTo(from + delta * ease, feedback, showIntermediate || t === 1);
    if (t < 1) rafId = requestAnimationFrame(step);
    else stopAnim();
   };
   rafId = requestAnimationFrame(step);
  };

  let pointerId = -1, startY = 0, startPos = 0, dragging = false, samples = [];
  col.addEventListener('pointerdown', e => {
   if (e.button && e.button !== 0) return;
   stopAnim();
   pointerId = e.pointerId;
   startY = e.clientY;
   startPos = position;
   dragging = false;
   samples = [{y:e.clientY, t:performance.now()}];
   try { col.setPointerCapture(pointerId); } catch {}
  });
  col.addEventListener('pointermove', e => {
   if (e.pointerId !== pointerId) return;
   const now = performance.now();
   samples.push({y:e.clientY, t:now});
   while (samples.length > 2 && now - samples[0].t > 110) samples.shift();
   const dy = startY - e.clientY;
   if (Math.abs(dy) > 5) dragging = true;
   if (dragging) moveTo(startPos + dy / ROW_H, true);
  });
  const endDrag = (e, released) => {
   if (e.pointerId !== pointerId) return;
   try { col.releasePointerCapture(pointerId); } catch {}
   pointerId = -1;
   if (released && !dragging) {
    const rect = col.getBoundingClientRect();
    const tapOffset = Math.max(-2, Math.min(2, Math.round((e.clientY - rect.top - rect.height / 2) / ROW_H)));
    if (tapOffset !== 0) glideTo(Math.round(position) + tapOffset, true);
    else glideTo(Math.round(position), false);
    return;
   }
   let momentum = 0;
   if (released && dragging && samples.length >= 2) {
    const first = samples[0], last = samples[samples.length - 1];
    const dt = Math.max(12, last.t - first.t);
    const vy = (last.y - first.y) / dt; // px/ms
    momentum = Math.max(-7, Math.min(7, -vy * 140 / ROW_H));
   }
   glideTo(Math.round(position + momentum), released);
  };
  col.addEventListener('pointerup', e => endDrag(e, true));
  col.addEventListener('pointercancel', e => endDrag(e, false));

  let wheelAccum = 0;
  col.addEventListener('wheel', e => {
   e.preventDefault();
   wheelAccum += e.deltaY;
   if (Math.abs(wheelAccum) >= 24) {
    const dir = Math.sign(wheelAccum);
    wheelAccum = 0;
    glideTo(Math.round(position) + dir, true, 120);
   }
  }, {passive:false});

  col.addEventListener('keydown', e => {
   if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'PageUp' || e.key === 'PageDown') {
    e.preventDefault();
    const stepAmt = e.key === 'PageUp' ? -5 : e.key === 'PageDown' ? 5 : e.key === 'ArrowUp' ? -1 : 1;
    glideTo(Math.round(position) + stepAmt, true, 130);
   }
  });

  paint();
  return {
   el:col,
   get value() { return selected; },
   animateTo(val) {
    const clamped = Math.max(min, Math.min(max, val));
    const curIdx = mod(Math.round(position), count);
    const targetIdx = clamped - min;
    let diff = mod(targetIdx - curIdx, count);
    if (diff > count / 2) diff -= count;
    glideTo(Math.round(position) + diff, false, 260, false);
   },
   introRoll(rows) {
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    stopAnim();
    const dest = selected - min;
    targetPosition = dest;
    const from = dest - rows;
    const dur = 380;
    const startT = performance.now();
    const step = now => {
     const t = Math.min(1, (now - startT) / dur);
     const ease = 1 - Math.pow(1 - t, 3);
     position = from + rows * ease;
     paint();
     if (t < 1) rafId = requestAnimationFrame(step);
     else stopAnim();
    };
    rafId = requestAnimationFrame(step);
   },
   snap() {
    const row = targetPosition ?? Math.round(position);
    stopAnim();
    moveTo(row, false);
   },
   destroy() { stopAnim(); }
  };
 }

 function openTimePicker({value = '', title = 'Choose time', optional = false, baseTime = '', onSelect}) {
  const baseMin0 = timeToMin(baseTime);
  const initMin = timeToMin(value) ?? (baseMin0 !== null ? (baseMin0 + 60) % 1440 : 18 * 60);
  let h24 = Math.floor(initMin / 60);
  let minute = initMin % 60;
  let isPm = h24 >= 12;
  let h12 = h24 % 12 || 12;

  const toVal = () => {
   const hr = isPm ? (h12 === 12 ? 12 : h12 + 12) : (h12 === 12 ? 0 : h12);
   return String(hr).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
  };

  pickerDialog.replaceChildren();
  const hdr = mk('div', 'pl-pk-head');
  if (optional && value) {
   hdr.append(btn('Clear', 'pl-pk-clear', () => { pickerDialog.close(); onSelect?.(''); }));
  } else {
   hdr.append(mk('span'));
  }
  hdr.append(mk('h4', '', title));
  const closeB = btn('', 'pl-ghost-icon', () => pickerDialog.close());
  closeB.setAttribute('aria-label', 'Close time picker');
  closeB.append(svgEl(ICONS.close));
  hdr.append(closeB);

  const body = mk('div', 'pl-pk-body');
  const subLine = mk('div', 'pl-wheel-sub');

  /* Airy Hairline Wrapping Drum Scroll Wheels (Concept A Screen 3) */
  const stage = mk('div', 'pl-wheel-stage');
  const band = mk('div', 'pl-wheel-band');
  band.setAttribute('aria-hidden', 'true');
  const colon = mk('div', 'pl-wheel-colon', ':');
  colon.setAttribute('aria-hidden', 'true');

  const presetButtons = [];
  let setBtn = null;
  let amB = null, pmB = null;

  const syncSummary = () => {
   const v = toVal();
   const formatted = fmtTime(v);
   if (baseMin0 !== null) {
    const dur = durationMins(baseTime, v);
    subLine.textContent = formatted + (dur ? ` · ${fmtDur(dur)} after ${fmtTime(baseTime)}` : ` · Same as ${fmtTime(baseTime)}`);
   } else {
    subLine.textContent = formatted + ' · Scroll or tap to adjust';
   }
   if (amB && pmB) {
    amB.setAttribute('aria-pressed', String(!isPm));
    pmB.setAttribute('aria-pressed', String(isPm));
   }
   for (const [pb, target] of presetButtons) pb.setAttribute('aria-pressed', String(v === target));
   if (setBtn) setBtn.textContent = 'Set ' + formatted;
  };

  const hourWheel = createNumberWheel({
   label:'Hour', min:1, max:12, initial:h12, pad:false,
   onChange:val => { h12 = val; syncSummary(); }
  });
  const minWheel = createNumberWheel({
   label:'Minute', min:0, max:59, initial:minute, pad:true,
   onChange:val => { minute = val; syncSummary(); }
  });
  stage.append(band, hourWheel.el, colon, minWheel.el);

  /* Minimal centered AM / PM toggle below the wheels */
  const ampm = mk('div', 'pl-wheel-ampm');
  amB = btn('AM', '', () => { isPm = false; syncSummary(); });
  pmB = btn('PM', '', () => { isPm = true; syncSummary(); });
  ampm.append(amB, mk('span', 'pl-wheel-ampm-sep', '/'), pmB);

  /* Whisper-Light Quick Presets */
  const presets = mk('div', 'pl-chips');
  presets.style.justifyContent = 'center';
  const applyPresetMin = total => {
   const w = ((total % 1440) + 1440) % 1440;
   const hr = Math.floor(w / 60);
   minute = w % 60;
   isPm = hr >= 12;
   h12 = hr % 12 || 12;
   hourWheel.animateTo(h12);
   minWheel.animateTo(minute);
   syncSummary();
  };
  if (baseMin0 !== null) {
   for (const [delta, lbl] of [[15,'+15m'],[30,'+30m'],[45,'+45m'],[60,'+1h'],[120,'+2h']]) {
    const target = minToTime(baseMin0 + delta);
    const pb = btn(lbl, 'pl-chip', () => applyPresetMin(baseMin0 + delta));
    presetButtons.push([pb, target]);
    presets.append(pb);
   }
  } else {
   for (const [tStr, lbl] of [['09:00','9 AM'],['12:00','12 PM'],['14:00','2 PM'],['18:00','6 PM'],['21:00','9 PM']]) {
    const pb = btn(lbl, 'pl-chip', () => applyPresetMin(timeToMin(tStr)));
    presetButtons.push([pb, tStr]);
    presets.append(pb);
   }
  }

  body.append(subLine, stage, ampm, presets);

  const footer = mk('div', 'pl-sheet-footer');
  footer.style.borderTop = '0';
  footer.style.paddingTop = '.2rem';
  setBtn = btn('Set ' + fmtTime(toVal()), 'is-primary', () => {
   hourWheel.snap(); minWheel.snap();
   const v = toVal();
   pickerDialog.close();
   onSelect?.(v);
  });
  footer.append(setBtn);
  pickerDialog.append(hdr, body, footer);
  syncSummary();

  const onClose = () => { hourWheel.destroy(); minWheel.destroy(); pickerDialog.removeEventListener('close', onClose); };
  pickerDialog.addEventListener('close', onClose);
  if (!pickerDialog.open) pickerDialog.showModal();
  hourWheel.introRoll(3);
  minWheel.introRoll(6);
 }

 /* Combined Start + End Alarm-Style Scroll Wheel Time Range Picker (Zero Double Modals) */
 function openTimeRangePicker({startTime = '14:00', endTime = '16:00', title = 'Set time', onSelect}) {
  let startVal = timeToMin(startTime) !== null ? startTime : '14:00';
  let endVal = timeToMin(endTime) !== null ? endTime : minToTime((timeToMin(startVal) ?? 840) + 120);
  let active = 'start'; // 'start' | 'end'
  let syncLock = false;

  const parseHM = str => {
   const m = timeToMin(str) ?? 840;
   const hr = Math.floor(m / 60);
   return {h12: hr % 12 || 12, minute: m % 60, isPm: hr >= 12};
  };
  const composeHM = ({h12, minute, isPm}) => {
   const hr = isPm ? (h12 === 12 ? 12 : h12 + 12) : (h12 === 12 ? 0 : h12);
   return String(hr).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
  };

  let cur = parseHM(startVal);
  pickerDialog.replaceChildren();
  const hdr = mk('div', 'pl-pk-head');
  hdr.append(mk('span'), mk('h4', '', title));
  const closeB = btn('', 'pl-ghost-icon', () => pickerDialog.close());
  closeB.setAttribute('aria-label', 'Close time picker');
  closeB.append(svgEl(ICONS.close));
  hdr.append(closeB);

  const body = mk('div', 'pl-pk-body');

  const rangeSeg = mk('div', 'pl-range-seg');
  const startTab = btn('', 'pl-range-tab', () => switchField('start'));
  const startDisp = mk('strong', '', fmtTime(startVal));
  startTab.append(mk('small', '', 'Starts'), startDisp);
  const durBadge = mk('span', 'pl-range-dur', '');
  const endTab = btn('', 'pl-range-tab', () => switchField('end'));
  const endDisp = mk('strong', '', fmtTime(endVal));
  endTab.append(mk('small', '', 'Ends'), endDisp);
  rangeSeg.append(startTab, durBadge, endTab);

  const stage = mk('div', 'pl-wheel-stage');
  const band = mk('div', 'pl-wheel-band'); band.setAttribute('aria-hidden', 'true');
  const colon = mk('div', 'pl-wheel-colon', ':'); colon.setAttribute('aria-hidden', 'true');

  let amB = null, pmB = null, setBtn = null;
  const durButtons = [];

  const syncDisplay = () => {
   startDisp.textContent = fmtTime(startVal);
   endDisp.textContent = fmtTime(endVal);
   startTab.setAttribute('aria-pressed', String(active === 'start'));
   endTab.setAttribute('aria-pressed', String(active === 'end'));
   const d = durationMins(startVal, endVal);
   durBadge.textContent = d ? fmtDur(d) : '0m';
   if (amB && pmB) {
    amB.setAttribute('aria-pressed', String(!cur.isPm));
    pmB.setAttribute('aria-pressed', String(cur.isPm));
   }
   for (const [b, mins] of durButtons) b.setAttribute('aria-pressed', String(d === mins));
   if (setBtn) setBtn.textContent = `Set ${fmtTime(startVal)} – ${fmtTime(endVal)}`;
  };

  const commitCur = () => {
   if (syncLock) return;
   const nextVal = composeHM(cur);
   if (active === 'start') {
    const prevDur = durationMins(startVal, endVal) || 60;
    startVal = nextVal;
    const sM = timeToMin(startVal), eM = timeToMin(endVal);
    if (sM !== null && (eM === null || eM <= sM)) endVal = minToTime(sM + Math.min(prevDur, 360));
   } else {
    endVal = nextVal;
   }
   syncDisplay();
  };

  const hourWheel = createNumberWheel({
   label:'Hour', min:1, max:12, initial:cur.h12, pad:false,
   onChange:val => { cur.h12 = val; commitCur(); }
  });
  const minWheel = createNumberWheel({
   label:'Minute', min:0, max:59, initial:cur.minute, pad:true,
   onChange:val => { cur.minute = val; commitCur(); }
  });
  stage.append(band, hourWheel.el, colon, minWheel.el);

  function switchField(nextField) {
   if (active === nextField) return;
   hourWheel.snap(); minWheel.snap();
   active = nextField;
   cur = parseHM(active === 'start' ? startVal : endVal);
   syncLock = true;
   hourWheel.animateTo(cur.h12);
   minWheel.animateTo(cur.minute);
   syncLock = false;
   syncDisplay();
  }

  const ampm = mk('div', 'pl-wheel-ampm');
  amB = btn('AM', '', () => { cur.isPm = false; commitCur(); });
  pmB = btn('PM', '', () => { cur.isPm = true; commitCur(); });
  ampm.append(amB, mk('span', 'pl-wheel-ampm-sep', '/'), pmB);

  const durBar = mk('div', 'pl-chips');
  durBar.style.justifyContent = 'center';
  for (const [mins, lbl] of [[30,'+30m'],[60,'+1h'],[120,'+2h'],[180,'+3h'],[240,'+4h']]) {
   const pb = btn(lbl, 'pl-chip', () => {
    const sM = timeToMin(startVal) ?? 840;
    endVal = minToTime(sM + mins);
    if (active === 'end') {
     cur = parseHM(endVal);
     syncLock = true;
     hourWheel.animateTo(cur.h12);
     minWheel.animateTo(cur.minute);
     syncLock = false;
    }
    syncDisplay();
   });
   durButtons.push([pb, mins]);
   durBar.append(pb);
  }

  body.append(rangeSeg, stage, ampm, durBar);
  const footer = mk('div', 'pl-sheet-footer');
  footer.style.borderTop = '0'; footer.style.paddingTop = '.2rem';
  setBtn = btn('Set time', 'is-primary', () => {
   hourWheel.snap(); minWheel.snap();
   pickerDialog.close();
   onSelect?.(startVal, endVal);
  });
  footer.append(setBtn);
  pickerDialog.append(hdr, body, footer);
  syncDisplay();

  const onClose = () => { hourWheel.destroy(); minWheel.destroy(); pickerDialog.removeEventListener('close', onClose); };
  pickerDialog.addEventListener('close', onClose);
  if (!pickerDialog.open) pickerDialog.showModal();
  hourWheel.introRoll(3);
  minWheel.introRoll(6);
 }

 function createDateTrigger({value = '', title = 'Choose date', placeholder = 'Pick date', minDate = '', optional = false, onChange}) {
  let current = value || '';
  const el = mk('button', 'pl-dt-trigger');
  el.type = 'button';
  const label = mk('span');
  const chev = svgEl(ICONS.chevD); chev.classList.add('pl-dt-chev');
  el.append(svgEl(ICONS.cal), label, chev);
  const paint = () => {
   label.textContent = current ? fmtMedDate(current) : placeholder;
   el.classList.toggle('is-empty', !current);
  };
  paint();
  el.onclick = () => openDatePicker({
   value:current, title, minDate:typeof minDate === 'function' ? minDate() : minDate, optional,
   onSelect:val => { current = val; paint(); ctrl.onchange?.(val); onChange?.(val); }
  });
  const ctrl = {
   el, onchange:null,
   get value() { return current; },
   set value(v) { current = v || ''; paint(); }
  };
  return ctrl;
 }

 function createTimeTrigger({value = '', title = 'Choose time', placeholder = 'Pick time', optional = false, baseTime = '', onChange}) {
  let current = value || '';
  const el = mk('button', 'pl-dt-trigger');
  el.type = 'button';
  const label = mk('span');
  const chev = svgEl(ICONS.chevD); chev.classList.add('pl-dt-chev');
  el.append(svgEl(ICONS.clock), label, chev);
  const paint = () => {
   label.textContent = current ? fmtTime(current) : placeholder;
   el.classList.toggle('is-empty', !current);
  };
  paint();
  el.onclick = () => openTimePicker({
   value:current, title, optional, baseTime:typeof baseTime === 'function' ? baseTime() : baseTime,
   onSelect:val => { current = val; paint(); ctrl.onchange?.(val); onChange?.(val); }
  });
  const ctrl = {
   el, onchange:null,
   get value() { return current; },
   set value(v) { current = v || ''; paint(); }
  };
  return ctrl;
 }

 /* =========================================================================
    DATA SYNC & CHAT INTEGRATION
    ========================================================================= */
 async function refreshData(silent = false) {
  if (loadingPlanner) return;
  loadingPlanner = true;
  if (!silent && dialog.open && data.version < 0) {
   bodyEl.replaceChildren(mk('div', 'pl-empty', 'Loading shared planner…'));
  }
  try {
   const fresh = await apiCall('?today=' + encodeURIComponent(todayStr()));
   data = {...data, ...fresh};
   updateStripAndBadge(fresh.summary);
   syncLiveChatCards();
   if (dialog.open) renderPlanner();
  } catch (err) {
   if (dialog.open) showError(err.message);
  } finally {
   loadingPlanner = false;
  }
 }

 /* Quiet dismissible countdown / next-plan chip inside Chat */
 const chatStrip = mk('div', 'chat-plan-strip');
 chatStrip.hidden = true;
 const stripOpenBtn = btn('', 'chat-plan-strip-open', () => {
  void openPlanner(chatStrip.dataset.target || 'open', chatStrip.dataset.tab || 'calendar');
 });
 const stripBadge = mk('span', 'chat-plan-strip-badge');
 const stripText = mk('span', 'chat-plan-strip-text');
 stripOpenBtn.append(stripBadge, stripText);
 const stripCloseBtn = btn('', 'chat-plan-strip-dismiss', () => {
  stripDismissedKey = chatStrip.dataset.key || '1';
  chatStrip.hidden = true;
 });
 stripCloseBtn.setAttribute('aria-label', 'Hide upcoming reminder');
 stripCloseBtn.append(svgEl(ICONS.close));
 chatStrip.append(stripOpenBtn, stripCloseBtn);
 const statusWrap = document.querySelector('#status')?.parentElement;
 if (statusWrap) statusWrap.append(chatStrip);

 function updateStripAndBadge(summary) {
  if (!summary) return;
  data.summary = summary;
  let badgeLabel = '';
  const m = summary.nextMilestone, ev = summary.nextEvent;
  if (m && m.days <= 30) badgeLabel = (m.days === 0 ? 'Today' : m.days + 'd') + ' · ' + m.title;
  else if (ev) badgeLabel = (ev.days === 0 ? 'Today' : ev.days === 1 ? 'Tomorrow' : fmtShortDate(ev.date)) + ' · ' + ev.title;
  else if (summary.openTasks) badgeLabel = summary.openTasks + ' to-do';
  document.dispatchEvent(new CustomEvent('hj:planner-summary', {detail:{...summary, badgeLabel}}));

  if (document.documentElement.dataset.hjChatBubble === 'true' || summary.chatStrip === false) {
   chatStrip.hidden = true; return;
  }
  let pick = null;
  if (m && m.days <= 14) {
   pick = {
    key:'m:' + m.id + ':' + m.days, tab:'countdowns', target:'open',
    badge:m.days === 0 ? 'Today' : m.days === 1 ? 'Tomorrow' : m.days + 'd',
    text:m.title + ' · ' + fmtShortDate(m.date)
   };
  } else if (ev && ev.days <= 7) {
   pick = {
    key:'e:' + ev.id + ':' + ev.date, tab:'calendar', target:ev.id,
    badge:ev.days === 0 ? 'Today' : ev.days === 1 ? 'Tomorrow' : fmtShortDate(ev.date),
    text:ev.title + (ev.startTime && !ev.allDay ? ' · ' + fmtTime(ev.startTime) : '')
   };
  }
  if (!pick || pick.key === stripDismissedKey) { chatStrip.hidden = true; return; }
  chatStrip.dataset.key = pick.key;
  chatStrip.dataset.tab = pick.tab;
  chatStrip.dataset.target = pick.target;
  stripBadge.textContent = pick.badge;
  stripText.textContent = pick.text;
  chatStrip.hidden = false;
 }

 function syncLiveChatCards() {
  const byId = new Map((data.events || []).map(e => [e.id, e]));
  for (const card of document.querySelectorAll('.chat-plan-card[data-event-id]')) {
   const ev = byId.get(card.dataset.eventId);
   if (!ev) continue;
   const st = card.querySelector('.chat-plan-status');
   if (st) { st.dataset.status = ev.status; st.textContent = ev.status; }
   const act = card.querySelector('.chat-plan-card-actions');
   if (act) act.hidden = !(ev.isDatePlan && ev.status === 'proposed');
  }
 }

 function eventTimeMs(day, time, timeZone) {
  const localTime = day + 'T' + time + ':00';
  if (!timeZone) return Date.parse(localTime);
  try {
   const formatter = new Intl.DateTimeFormat('en-US', {timeZone, timeZoneName:'longOffset'});
   const offsetAt = ms => {
    const offset = formatter.formatToParts(ms).find(part => part.type === 'timeZoneName')?.value;
    const match = /^GMT([+-])(\d{2}):(\d{2})$/.exec(offset || '');
    return match ? (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) * 60000 : 0;
   };
   const wallTime = Date.parse(localTime + 'Z');
   return wallTime - offsetAt(wallTime - offsetAt(wallTime));
  } catch {
   return Date.parse(localTime);
  }
 }

 async function scheduleNativeAlarmForEvent(ev) {
  if (!window.__hjCallNative) {
   showError('Alarm-level reminders require the Android app. Push reminders still work.');
   return;
  }
  const mins = Array.isArray(ev.reminders) && ev.reminders.length ? ev.reminders[0] : 30;
  const startTime = ev.allDay ? '09:00' : (ev.startTime || '09:00');
  const at = eventTimeMs(ev.startDate, startTime, ev.timeZone) - mins * 60000;
  if (at <= Date.now() + 65000) {
   showError('Alarm time must be at least 1 minute in the future.');
   return;
  }
  const alarmId = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');
  try {
   await window.__hjCallNative('plannerAlarm', {alarmId, at, title:ev.title + (ev.location ? ' · ' + ev.location : '')});
  } catch (err) {
   showError(err.message);
  }
 }

 async function updateEventStatus(id, status) {
  try {
   await apiCall('event-status', {id, status});
   await refreshData(true);
  } catch (err) { showError(err.message); }
 }

 /* Itinerary Stats Helper */
 function itineraryStats(stops = []) {
  let travelMins = 0, spotMins = 0;
  for (const s of stops) {
   const d = durationMins(s.startTime, s.endTime);
   if (s.kind === 'travel' || s.kind === 'departure' || s.kind === 'home') travelMins += d;
   else spotMins += d;
  }
  return {count:stops.length, travelMins, spotMins};
 }
 function findItineraryOverlaps(stops = []) {
  const warnings = [];
  for (let i = 0; i < stops.length; i++) {
   const a = stops[i], as = timeToMin(a.startTime), ae = timeToMin(a.endTime);
   if (as === null || ae === null || ae <= as) continue;
   for (let j = i + 1; j < stops.length; j++) {
    const b = stops[j], bs = timeToMin(b.startTime), be = timeToMin(b.endTime);
    if (bs === null || be === null || be <= bs) continue;
    const samePerson = a.who === 'Both' || b.who === 'Both' || a.who === b.who;
    if (samePerson && as < be && bs < ae) {
     warnings.push(`“${a.title}” overlaps with “${b.title}”`);
    }
   }
  }
  return warnings.slice(0, 3);
 }

 /* =========================================================================
    5-TAB BOTTOM DOCK & QUICK ADD
    ========================================================================= */
 function renderDock() {
  const pendingPlans = (data.events || []).filter(e => e.isDatePlan && e.status === 'proposed').length;
  const openTasks = (data.tasks || []).filter(t => !t.done).length;
  const tabs = [
   ['calendar','Calendar', ICONS.cal, 0],
   ['plans','Dates', ICONS.heart, pendingPlans],
   ['todo','To-Do', ICONS.check, openTasks],
   ['schedule','Free Time', ICONS.free, 0],
   ['moments','Moments', ICONS.spark, 0]
  ];
  dockEl.replaceChildren(...tabs.map(([key, label, iconPath, count]) => {
   const b = btn('', '', () => { activeTab = key; renderPlanner(); });
   b.setAttribute('role', 'tab');
   b.setAttribute('aria-selected', String(key === activeTab));
   b.append(svgEl(iconPath), mk('span', '', label));
   if (count > 0) b.append(mk('span', 'pl-dock-dot', String(Math.min(99, count))));
   return b;
  }));
 }

 function openQuickAdd() {
  if (activeTab === 'plans') openEventEditor({startDate:selectedDate, isDatePlan:true, status:'proposed', owner:'Both', category:'date'});
  else if (activeTab === 'todo') openTaskEditor({dueDate:selectedDate});
  else if (activeTab === 'schedule') openAvailabilityEditor({startDate:selectedDate});
  else if (activeTab === 'moments') {
   if (momentsSub === 'countdowns') openMilestoneEditor();
   else if (momentsSub === 'bucket') openBucketEditor();
   else openEventEditor({startDate:selectedDate, isDatePlan:true, status:'completed', owner:'Both', category:'date'});
  } else {
   subDialog.replaceChildren();
   const deckHead = mk('div', 'pl-deck-head');
   const titleWrap = mk('div', 'pl-deck-title-wrap');
   const datePill = mk('span', 'pl-deck-date-pill');
   datePill.append(svgEl(ICONS.cal), document.createTextNode(fmtMedDate(selectedDate)));
   titleWrap.append(mk('h3', '', 'What are we planning?'), datePill);
   const closeB = btn('', 'pl-ghost-icon', () => subDialog.close());
   closeB.setAttribute('aria-label', 'Close');
   closeB.append(svgEl(ICONS.close));
   deckHead.append(titleWrap, closeB);

   const body = mk('div', 'pl-sheet-body');
   const savedDraft = readPlannerDraft();
   if (savedDraft) {
    const resume = mk('div', 'pl-resume-bar');
    const rCopy = mk('span', '', 'Unfinished: ' + (savedDraft.title || (savedDraft.isDatePlan ? 'Date plan' : 'Event')));
    const rActs = mk('div', 'pl-actions'); rActs.style.paddingTop = '0';
    const clearDraftBtn = btn('', 'pl-mini-btn', () => { clearPlannerDraft(); resume.remove(); });
    clearDraftBtn.setAttribute('aria-label', 'Discard draft');
    clearDraftBtn.append(svgEl(ICONS.close));
    rActs.append(
     btn('Resume', 'pl-mini-btn is-primary', () => { subDialog.close(); openEventEditor({...savedDraft, _resumed:true}); }),
     clearDraftBtn
    );
    resume.append(rCopy, rActs);
    body.append(resume);
   }

   const deck = mk('div', 'pl-deck');

   /* Tier 1 — Signature Full-Width Accent Date Plan Hero Banner */
   const heroBtn = btn('', 'pl-deck-hero', () => {
    subDialog.close();
    openEventEditor({startDate:selectedDate, isDatePlan:true, status:'proposed', owner:'Both', category:'date'});
   });
   const heroCopy = mk('div', 'pl-deck-hero-copy');
   heroCopy.append(mk('strong', '', 'Date Plan'), mk('small', '', 'Shared outing with timed itinerary & prep'));
   const heroArr = svgEl(ICONS.arrowR); heroArr.classList.add('pl-deck-hero-arrow');
   heroBtn.append(makeTicketWatermark(), heroCopy, heroArr);
   deck.append(heroBtn);

   /* Tier 2 — Borderless Soft Tonal Duo (Freely Floating Sculpted Icons, Zero Boxes!) */
   const duo = mk('div', 'pl-deck-duo');
   const duoItems = [
    {title:'Quick Event', sub:'Solo or general plan', icon:ICONS.cal, color:ownerColor(data.user || 'Both'),
     run:() => openEventEditor({startDate:selectedDate, isDatePlan:false, owner:data.user || 'Both', category:'personal'})},
    {title:'Shared To-Do', sub:'Deadlines & steps', icon:ICONS.check, color:'var(--pl-warn)',
     run:() => openTaskEditor({dueDate:selectedDate})}
   ];
   for (const t of duoItems) {
    const tile = btn('', 'pl-deck-tile', () => { subDialog.close(); t.run(); });
    tile.style.setProperty('--qt-c', t.color);
    const tc = mk('div', 'pl-deck-tile-copy');
    tc.append(mk('strong', '', t.title), mk('small', '', t.sub));
    tile.append(svgEl(t.icon), tc);
    duo.append(tile);
   }
   deck.append(duo);

   /* Tier 3 — Sleek Full-Width Availability Ribbon */
   const availBtn = btn('', 'pl-deck-ribbon', () => {
    subDialog.close();
    openAvailabilityEditor({startDate:selectedDate});
   });
   const availTxt = mk('span', 'pl-deck-ribbon-text');
   availTxt.append(mk('strong', '', 'Availability'), '· Mark free or busy hours');
   availBtn.append(svgEl(ICONS.free), availTxt, svgEl(ICONS.arrowR));
   deck.append(availBtn);

   body.append(deck);
   subDialog.append(deckHead, body);
   subDialog.showModal();
  }
 }

 /* =========================================================================
    CLEAN SCANNABLE EVENT ROW + READ-FIRST DETAIL SHEET
    ========================================================================= */
 function renderEventRow(ev, dateContext, opts = {}) {
  const wrap = mk('div', 'pl-event-block');

  const row = mk('button', 'pl-event-row');
  row.type = 'button';
  row.style.setProperty('--item-c', ev.owner === 'Both' ? colorVar(ev.color) : ownerColor(ev.owner));
  row.onclick = () => openEventDetail(ev);

  const timeCol = mk('div', 'pl-time-col');
  if (opts.showDateBadge) {
   const dObj = parseDay(ev.startDate);
   timeCol.append(mk('strong', '', MONTH_SHORT[dObj.getMonth()] + ' ' + dObj.getDate()));
   if (!ev.allDay && ev.startTime) timeCol.append(mk('small', '', fmtTime(ev.startTime)));
   else if (ev.allDay) timeCol.append(mk('small', '', 'All day'));
  } else if (ev.allDay) {
   timeCol.append(mk('strong', '', 'All day'));
  } else {
   timeCol.append(mk('strong', '', fmtTime(ev.startTime) || 'Anytime'));
   if (ev.endTime) timeCol.append(mk('small', '', fmtTime(ev.endTime)));
  }

  const copy = mk('div', 'pl-event-copy');
  const top = mk('div', 'pl-event-top');
  top.append(mk('span', 'pl-item-title', ev.title));
  if (ev.isDatePlan) {
   if (ev.status !== 'confirmed') {
    const st = mk('span', 'chat-plan-status', ev.status);
    st.dataset.status = ev.status;
    top.append(st);
   } else if (!opts.showDateBadge) {
    const dt = mk('span', 'pl-kind-tag', 'Date');
    dt.style.setProperty('--tag-c', colorVar(ev.color));
    top.append(dt);
   }
  } else if (ev.owner && ev.owner !== 'Both') {
   const own = mk('span', 'pl-kind-tag', personLabel(ev.owner));
   own.style.setProperty('--tag-c', ownerColor(ev.owner));
   top.append(own);
  }
  copy.append(top);

  const meta = [];
  if (ev.endDate && ev.endDate > ev.startDate) {
   meta.push(fmtShortDate(ev.startDate) + ' – ' + fmtShortDate(ev.endDate));
  }
  const stops = Array.isArray(ev.itinerary) ? ev.itinerary : [];
  if (stops.length) {
   const st = itineraryStats(stops);
   meta.push(st.count + (st.count === 1 ? ' stop' : ' stops') + (st.travelMins ? ' · ' + fmtDur(st.travelMins) + ' travel' : ''));
  } else {
   if (ev.location) meta.push(ev.location);
   meta.push(personLabel(ev.owner));
   if (ev.checklist?.length) {
    const done = ev.checklist.filter(c => c.done).length;
    meta.push(`${done}/${ev.checklist.length} prep`);
   }
  }
  if (ev.budget) meta.push(ev.budget);
  copy.append(mk('div', 'pl-item-sub', meta.filter(Boolean).join(' · ')));

  if (stops.length) {
   const trace = stops.slice(0, 3).map(s => (s.startTime ? fmtTime(s.startTime) + ' ' : '') + s.title).join(' · ')
    + (stops.length > 3 ? `  +${stops.length - 3}` : '');
   copy.append(mk('div', 'pl-route-trace', trace));
  } else if (ev.proposals?.length) {
   copy.append(mk('div', 'pl-route-trace', ev.proposals.slice(0, 3).join('  ·  ')));
  }

  row.append(timeCol, copy);
  wrap.append(row);

  if (ev.isDatePlan && ev.status === 'proposed' && opts.showDateBadge) {
   const quickActs = mk('div', 'pl-actions');
   quickActs.style.paddingLeft = '4.95rem';
   quickActs.style.paddingBottom = '.35rem';
   quickActs.append(
    btn('Confirm plan', 'pl-mini-btn is-primary', () => updateEventStatus(ev.id, 'confirmed')),
    btn('Decline', 'pl-mini-btn is-danger', () => updateEventStatus(ev.id, 'cancelled'))
   );
   wrap.append(quickActs);
  }
  return wrap;
 }

 /* Continuous Borderless Editorial Itinerary Thread (Concept A & B Screen 2) */
 function renderTimeline(stops, {editable = false, onEdit, onQuickTime, onInsertAfter, onMove, onDelete} = {}) {
  const wrap = mk('div', 'pl-timeline');
  stops.forEach((s, idx) => {
   const info = STOP_KINDS[s.kind] || STOP_KINDS.spot;
   const step = mk('div', 'pl-tl-step');
   step.dataset.kind = s.kind || 'spot';
   step.style.setProperty('--step-c', s.who && s.who !== 'Both' ? ownerColor(s.who) : info.color);

   const rail = mk('div', 'pl-tl-rail');
   const node = mk('span', 'pl-tl-node');
   if (s.kind === 'departure' && s.who && s.who !== 'Both') {
    node.classList.add('is-mono');
    node.textContent = (personLabel(s.who)[0] || s.who[0]).toUpperCase();
   } else {
    node.append(svgEl(info.icon));
   }
   rail.append(node, mk('span', 'pl-tl-line'));

   const copy = mk('div', 'pl-tl-copy');
   const timeStr = s.startTime ? fmtTime(s.startTime) : '';
   const eyebrow = mk('div', 'pl-tl-eyebrow');
   if (editable && onQuickTime) {
    const tBtn = btn(timeStr || 'Set time', 'pl-tl-time-btn', () => onQuickTime(idx));
    tBtn.title = 'Tap to adjust time';
    eyebrow.append(tBtn);
    eyebrow.append(mk('span', '', info.label + (s.kind !== 'departure' && s.who && s.who !== 'Both' ? ' · ' + personLabel(s.who) : '')));
   } else {
    const eyebrowParts = [timeStr, info.label].filter(Boolean);
    if (s.kind !== 'departure' && s.who && s.who !== 'Both') eyebrowParts.push(personLabel(s.who));
    eyebrow.textContent = eyebrowParts.join(' · ');
   }
   const titleEl = mk('div', 'pl-tl-title', s.title);
   if (editable && onEdit) {
    titleEl.style.cursor = 'pointer';
    titleEl.onclick = () => onEdit(idx);
   }
   copy.append(eyebrow, titleEl);

   const subParts = [s.location, s.cost ? 'Est. ' + s.cost : '', s.notes].filter(Boolean);
   if (subParts.length) copy.append(mk('div', 'pl-item-sub', subParts.join(' · ')));

   if (editable) {
    const tools = mk('div', 'pl-tl-tools');
    tools.append(icoBtn('Edit', 'pl-tl-tool', () => onEdit?.(idx), {lead:ICONS.edit}));
    if (idx > 0) {
     const upB = btn('', 'pl-tl-tool', () => onMove?.(idx, -1));
     upB.setAttribute('aria-label', 'Move stop earlier'); upB.append(svgEl(ICONS.up));
     tools.append(upB);
    }
    if (idx < stops.length - 1) {
     const dnB = btn('', 'pl-tl-tool', () => onMove?.(idx, 1));
     dnB.setAttribute('aria-label', 'Move stop later'); dnB.append(svgEl(ICONS.down));
     tools.append(dnB);
    }
    const delB = btn('', 'pl-tl-tool', () => onDelete?.(idx));
    delB.setAttribute('aria-label', 'Remove stop'); delB.append(svgEl(ICONS.trash));
    tools.append(delB);
    copy.append(tools);
   }

   const right = mk('div', 'pl-tl-right');
   const dur = durationMins(s.startTime, s.endTime);
   if (dur) right.append(mk('span', 'pl-tl-dur', fmtDur(dur)));
   else if (s.who && s.who !== 'Both') {
    const mono = mk('span', 'pl-tl-who', (personLabel(s.who)[0] || s.who[0]).toUpperCase());
    mono.style.setProperty('--who-c', ownerColor(s.who));
    right.append(mono);
   }

   step.append(rail, copy, right);
   wrap.append(step);

   if (editable && onInsertAfter && idx < stops.length - 1) {
    const insRow = mk('div', 'pl-tl-insert-row');
    const insBtn = icoBtn('Insert stop', 'pl-tl-insert-btn', () => onInsertAfter(idx), {lead:ICONS.plusBare});
    insRow.append(insBtn);
    wrap.append(insRow);
   }
  });
  return wrap;
 }

 /* EVENT / DATE PLAN DETAIL SHEET */
 function planForExport(event) {
  const people = owner => owner && owner !== 'Both'
   ? personLabel(owner) : (data.roomTitle || roomMembers().map(m => personLabel(m)).join(' & ') || 'Everyone');
  const dateLabel = day => parseDay(day).toLocaleDateString('en-GB', {
   weekday:'long', day:'numeric', month:'long', year:'numeric'
  });
  const dates = [dateLabel(event.startDate)];
  if (event.endDate && event.startDate !== event.endDate) dates.push(dateLabel(event.endDate));
  const times = event.allDay ? 'All day' : [fmtTime(event.startTime), fmtTime(event.endTime)].filter(Boolean).join(' – ');
  const meta = [event.location];
  if (event.status && event.status !== 'confirmed') meta.push(event.status[0].toUpperCase() + event.status.slice(1));
  if (event.recurrence?.freq && event.recurrence.freq !== 'none') meta.push('Repeats ' + event.recurrence.freq);
  const stops = (event.itinerary || []).map(stop => ({
   title:stop.title, start:fmtTime(stop.startTime), end:fmtTime(stop.endTime),
   duration:fmtDur(durationMins(stop.startTime, stop.endTime)),
   kind:stop.kind === 'spot' ? '' : STOP_KINDS[stop.kind]?.label,
   who:stop.who && stop.who !== 'Both' ? people(stop.who) : '',
   location:stop.location, cost:stop.cost, notes:stop.notes
  }));
  return {
   title:event.title, day:event.startDate, owner:people(event.owner),
   date:dates.join(' – '), times, context:meta.filter(Boolean).join(' · '),
   stops, proposals:event.proposals || [], budget:event.budget,
   checklist:event.checklist || [], notes:event.description
  };
 }

 function openEventDetail(ev) {
  const live = (data.events || []).find(e => e.id === ev.id) || ev;
  const when = live.startDate === (live.endDate || live.startDate)
   ? fmtMedDate(live.startDate)
   : fmtShortDate(live.startDate) + ' – ' + fmtMedDate(live.endDate);
  const timeText = live.allDay ? 'All day' : (fmtTime(live.startTime) + (live.endTime ? ' – ' + fmtTime(live.endTime) : ''));
  const subParts = [when, timeText, personLabel(live.owner)];
  if (live.budget) subParts.push(live.budget);
  const {body, footer} = buildSheet(live.title, subParts.filter(Boolean).join(' · '));

  /* Clean 2-action primary row + expandable More drawer so the Itinerary shines immediately */
  const quickBar = mk('div', 'pl-actions');
  quickBar.style.paddingTop = '0';
  const shareBtn = btn('Share in Chat', 'pl-pill-btn', async () => {
   try { await apiCall('event-share', {id:live.id}); subDialog.close(); dialog.close(); }
   catch (err) { showError(err.message); }
  });
  shareBtn.prepend(svgEl(ICONS.share));
  quickBar.append(shareBtn);

  const exportError = mk('p', 'pl-status-bar');
  exportError.setAttribute('role', 'alert');
  exportError.hidden = true;
  const exportButton = btn('Export', 'pl-export-open', async () => {
   exportButton.disabled = true;
   exportError.hidden = true;
   try {
    const {openPlanExport} = await import('/chat-plan-export.mjs');
    if (!subDialog.open || !exportButton.isConnected) return;
    const event = data.events.find(item => item.id === live.id);
    if (!event) throw Error('This plan is no longer in the calendar.');
    openPlanExport(planForExport(event), {mk, btn, svgEl, icons:ICONS});
   } catch (error) {
    exportError.textContent = error.message || 'Could not open the preview. Please try again.';
    exportError.hidden = false;
   } finally { exportButton.disabled = false; }
  });
  exportButton.prepend(svgEl(ICONS.download));
  exportButton.setAttribute('aria-label', 'Export plan as JPG, DOCX, or PDF');
  exportButton.append(mk('small', '', 'JPG · DOCX · PDF'));
  quickBar.append(exportButton);

  const moreDrawer = mk('div', 'pl-more-drawer');
  moreDrawer.hidden = true;
  const moreBtn = btn('More', 'pl-pill-btn', () => {
   moreDrawer.hidden = !moreDrawer.hidden;
   moreBtn.setAttribute('aria-expanded', String(!moreDrawer.hidden));
  });
  moreBtn.setAttribute('aria-expanded', 'false');
  moreBtn.prepend(svgEl(ICONS.more));
  quickBar.append(moreBtn);

  const gcalAddBtn = btn('Google Calendar', 'pl-pill-btn', () => addEventToGoogleCalendar(live));
  gcalAddBtn.prepend(svgEl(ICONS.gcal));
  moreDrawer.append(gcalAddBtn);
  if (window.__hjCallNative && live.status !== 'cancelled' && live.status !== 'completed') {
   const alarmB = btn('Set Alarm', 'pl-pill-btn', () => scheduleNativeAlarmForEvent(live));
   alarmB.prepend(svgEl(ICONS.alarm));
   moreDrawer.append(alarmB);
  }
  const icsLink = mk('a', 'pl-pill-btn pl-link-btn', 'Download .ics');
  icsLink.href = getApi() + '/calendar.ics?id=' + encodeURIComponent(live.id);
  icsLink.download = 'haru-event.ics';
  icsLink.prepend(svgEl(ICONS.download));
  moreDrawer.append(icsLink);
  if (live.status === 'confirmed') {
   moreDrawer.append(btn('Mark done', 'pl-pill-btn', async () => { await updateEventStatus(live.id, 'completed'); subDialog.close(); }));
  }
  body.append(quickBar, moreDrawer, exportError);

  if (live.location || live.description || (live.recurrence?.freq && live.recurrence.freq !== 'none')) {
   const infoGroup = mk('div', 'pl-group');
   if (live.location) infoGroup.append(mk('div', 'pl-item-sub', 'Location · ' + live.location));
   if (live.recurrence?.freq && live.recurrence.freq !== 'none') infoGroup.append(mk('div', 'pl-item-sub', 'Repeats ' + live.recurrence.freq));
   if (live.description) infoGroup.append(mk('div', 'pl-item-sub', live.description));
   body.append(infoGroup);
  }

  const stops = Array.isArray(live.itinerary) ? live.itinerary : [];
  if (stops.length) {
   const itGroup = mk('div', 'pl-group');
   const st = itineraryStats(stops);
   const itHead = mk('div', 'pl-group-head');
   itHead.append(
    mk('strong', '', 'Itinerary'),
    mk('span', 'pl-item-sub', `${st.count} stops` + (st.travelMins ? ` · ${fmtDur(st.travelMins)} travel` : '') + (st.spotMins ? ` · ${fmtDur(st.spotMins)} spots` : ''))
   );
   itGroup.append(itHead, renderTimeline(stops));
   body.append(itGroup);
  } else if (live.proposals?.length) {
   const prGroup = mk('div', 'pl-group');
   prGroup.append(mk('p', 'pl-section-eyebrow', 'Proposed places & activities'));
   const chips = mk('div', 'pl-badges');
   for (const p of live.proposals) chips.append(mk('span', 'pl-badge', p));
   prGroup.append(chips);
   body.append(prGroup);
  }

  if (live.checklist?.length) {
   const ckGroup = mk('div', 'pl-group');
   const done = live.checklist.filter(c => c.done).length;
   const prog = mk('div', 'pl-progress');
   const bar = mk('i'); bar.style.width = Math.round(done * 100 / live.checklist.length) + '%';
   prog.append(bar);
   const ckHead = mk('div', 'pl-group-head');
   ckHead.append(mk('strong', '', `Prep checklist`), mk('span', 'pl-item-sub', `${done} of ${live.checklist.length}`));
   ckGroup.append(ckHead, prog);
   const list = mk('div', 'pl-checklist');
   for (const item of live.checklist) {
    const row = mk('label', 'pl-check-row' + (item.done ? ' is-done' : ''));
    const cb = mk('input'); cb.type = 'checkbox'; cb.checked = Boolean(item.done);
    cb.onchange = async () => {
     try {
      await apiCall('event-checklist', {id:live.id, itemId:item.id, done:cb.checked});
      await refreshData(true);
      openEventDetail(live);
     } catch (err) { cb.checked = !cb.checked; showError(err.message); }
    };
    row.append(cb, mk('span', '', item.text));
    list.append(row);
   }
   ckGroup.append(list);
   body.append(ckGroup);
  }

  if (live.isDatePlan && live.status === 'proposed') {
   footer.append(
    btn('Decline', 'is-danger', async () => { await updateEventStatus(live.id, 'cancelled'); subDialog.close(); }),
    btn('Edit', 'is-ghost', () => openEventEditor(live)),
    btn('Confirm plan', 'is-primary', async () => { await updateEventStatus(live.id, 'confirmed'); subDialog.close(); })
   );
  } else {
   footer.append(
    btn('Close', 'is-ghost', () => subDialog.close()),
    btn(live.isDatePlan ? 'Edit date plan' : 'Edit event', 'is-primary', () => openEventEditor(live))
   );
  }
  if (!subDialog.open) subDialog.showModal();
 }

 /* =========================================================================
    1. EDITORIAL MINIMALIST CALENDAR TAB (Month / Week / Day / Agenda)
    ========================================================================= */
 function matchesCalScope(ev) {
  if (calScope === 'all') return true;
  if (calScope === 'dates') return Boolean(ev.isDatePlan);
  if (calScope === 'both') return ev.owner === 'Both';
  return ev.owner === calScope;
 }
 function attachHorizontalSwipe(el, onLeft, onRight) {
  let startX = 0, startY = 0, pid = -1;
  el.addEventListener('pointerdown', e => {
   if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
   pid = e.pointerId; startX = e.clientX; startY = e.clientY;
  });
  el.addEventListener('pointerup', e => {
   if (e.pointerId !== pid) return;
   pid = -1;
   const dx = e.clientX - startX, dy = e.clientY - startY;
   if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.6) {
    if (dx < 0) onLeft(); else onRight();
   }
  });
  el.addEventListener('pointercancel', () => { pid = -1; });
 }

 function renderUpNextWhisper(today) {
  const soonDate = (data.events || [])
   .filter(e => e.isDatePlan && e.status !== 'cancelled' && e.status !== 'completed' && (e.endDate || e.startDate) >= today && diffDays(today, e.startDate) <= 14)
   .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
  const soonMilestone = (data.milestones || [])
   .map(m => ({...m, nextDate:nextMilestoneDate(m, today)}))
   .filter(m => m.nextDate && diffDays(today, m.nextDate) <= 14)
   .sort((a, b) => a.nextDate.localeCompare(b.nextDate))[0];
  const useDate = soonDate && (!soonMilestone || soonDate.startDate <= soonMilestone.nextDate);
  if (!useDate && !soonMilestone) return null;
  if (useDate) {
   const d = diffDays(today, soonDate.startDate);
   const when = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : fmtShortDate(soonDate.startDate);
   const strip = btn('', 'pl-upnext', () => openEventDetail(soonDate));
   strip.style.setProperty('--up-c', colorVar(soonDate.color));
   const copy = mk('div', 'pl-upnext-copy');
   copy.append(
    mk('small', '', 'Up Next'),
    mk('strong', '', soonDate.title),
    mk('span', '', when + (!soonDate.allDay && soonDate.startTime ? ' · ' + fmtTime(soonDate.startTime) : '') + (soonDate.location ? ' · ' + soonDate.location : ''))
   );
   strip.append(makeTicketWatermark(), copy, svgEl(ICONS.chevR));
   return strip;
  }
  const d = diffDays(today, soonMilestone.nextDate);
  const when = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `in ${d} days`;
  const strip = btn('', 'pl-upnext', () => { activeTab = 'moments'; momentsSub = 'countdowns'; renderPlanner(); });
  strip.style.setProperty('--up-c', colorVar(soonMilestone.color));
  const copy = mk('div', 'pl-upnext-copy');
  copy.append(mk('small', '', 'Countdown'), mk('strong', '', soonMilestone.title), mk('span', '', when));
  strip.append(makeTicketWatermark(), copy, svgEl(ICONS.chevR));
  return strip;
 }

 function renderCalendarTab() {
  const today = todayStr();
  const upNext = renderUpNextWhisper(today);
  if (upNext) bodyEl.append(upNext);

  /* Concept 2 Icon-Led 5-Column Scope Tabs (Zero Dots, Zero Clipping!) */
  const scopeTabs = mk('div', 'pl-scope-tabs');
  const members = roomMembers();
  const scopes = [
   ['all', 'All', '', ICONS.scopeAll],
   ...members.slice(0, 3).map((m, idx) => [m, personLabel(m), ownerColor(m), idx % 2 === 0 ? ICONS.scopeHazel : ICONS.scopeJosh]),
   ['both', members.length > 2 ? 'Everyone' : 'Together', 'var(--pl-both)', ICONS.scopeBoth],
   ['dates', 'Plans', 'var(--pl-accent)', ICONS.heart]
  ];
  for (const [k, lbl, tintColor, iconDef] of scopes) {
   const p = btn('', 'pl-scope-tab', () => { calScope = k; renderPlanner(); });
   if (tintColor) p.style.setProperty('--scope-c', tintColor);
   p.setAttribute('aria-pressed', String(calScope === k));
   p.append(svgEl(iconDef), mk('span', '', lbl));
   scopeTabs.append(p);
  }
  bodyEl.append(scopeTabs);

  const topCard = mk('div', 'pl-card');
  const viewTabs = mk('div', 'pl-view-tabs');
  for (const [k, label] of [['month','Month'],['week','Week'],['day','Day'],['agenda','Agenda']]) {
   const b = btn(label, '', () => { calView = k; renderPlanner(); });
   b.setAttribute('aria-pressed', String(calView === k));
   viewTabs.append(b);
  }
  topCard.append(viewTabs);

  const todayDateObj = parseDay(today);
  const awayFromToday = selectedDate !== today
   || cursorMonth.getFullYear() !== todayDateObj.getFullYear()
   || cursorMonth.getMonth() !== todayDateObj.getMonth();
  const makeTodayChip = () => btn('Today', 'pl-today-chip', () => {
   selectedDate = today; cursorMonth = parseDay(today); cursorMonth.setDate(1); renderPlanner();
  });

  if (calView === 'month') {
   const nav = mk('div', 'pl-cal-nav');
   const titleB = btn('', 'pl-cal-title-btn', () => {
    openDatePicker({
     value:selectedDate, title:'Jump to date',
     onSelect:val => { selectedDate = val; cursorMonth = parseDay(val); cursorMonth.setDate(1); renderPlanner(); }
    });
   });
   titleB.append(MONTH_NAMES[cursorMonth.getMonth()], mk('span', 'pl-cal-yr', String(cursorMonth.getFullYear())));
   const arrows = mk('div', 'pl-cal-arrows');
   if (awayFromToday) arrows.append(makeTodayChip());
   const goPrev = () => { cursorMonth = new Date(cursorMonth.getFullYear(), cursorMonth.getMonth() - 1, 1); renderPlanner(); };
   const goNext = () => { cursorMonth = new Date(cursorMonth.getFullYear(), cursorMonth.getMonth() + 1, 1); renderPlanner(); };
   const prev = btn('', 'pl-ghost-icon', goPrev);
   prev.setAttribute('aria-label', 'Previous month'); prev.append(svgEl(ICONS.chevL));
   const next = btn('', 'pl-ghost-icon', goNext);
   next.setAttribute('aria-label', 'Next month'); next.append(svgEl(ICONS.chevR));
   arrows.append(prev, next);
   nav.append(titleB, arrows);
   topCard.append(nav);

   const wk = mk('div', 'pl-weekdays');
   for (const d of DAY_NAMES) wk.append(mk('span', '', d[0]));
   topCard.append(wk);

   const grid = mk('div', 'pl-month-grid');
   for (const cellDate of monthGridCells(cursorMonth)) {
    const key = fmtDay(cellDate);
    const inMonth = cellDate.getMonth() === cursorMonth.getMonth();
    const isFreeDay = inMonth && key >= today && dayAvailabilityHint(key) === 'free';
    const cell = btn('', 'pl-day-cell' + (!inMonth ? ' is-other' : '') + (isFreeDay ? ' is-free' : '') + (key === today ? ' is-today' : '') + (key === selectedDate ? ' is-selected' : ''), () => {
     selectedDate = key;
     if (!inMonth) { cursorMonth = new Date(cellDate.getFullYear(), cellDate.getMonth(), 1); }
     renderPlanner();
    });
    cell.append(mk('span', 'pl-day-num', String(cellDate.getDate())));
    const bars = mk('div', 'pl-bars');
    const barColors = [];
    for (const ev of data.events || []) {
     if (barColors.length >= 3) break;
     if (matchesCalScope(ev) && eventOccursOn(ev, key)) barColors.push(ev.owner === 'Both' ? colorVar(ev.color) : ownerColor(ev.owner));
    }
    for (const m of data.milestones || []) {
     if (barColors.length >= 3) break;
     if (nextMilestoneDate(m, key) === key) barColors.push(colorVar(m.color));
    }
    if (barColors.length < 3 && (data.tasks || []).some(t => !t.done && t.dueDate === key)) barColors.push('var(--pl-warn)');
    for (const c of barColors) {
     const d = mk('span', 'pl-bar'); d.style.setProperty('--bar-c', c); bars.append(d);
    }
    cell.append(bars);
    grid.append(cell);
   }
   attachHorizontalSwipe(grid, goNext, goPrev);
   topCard.append(grid);
   bodyEl.append(topCard);
   renderDayPanel(selectedDate);
   return;
  }

  if (calView === 'week') {
   const sel = parseDay(selectedDate);
   const weekStart = addDays(selectedDate, -sel.getDay());
   const nav = mk('div', 'pl-cal-nav');
   const titleB = btn(fmtShortDate(weekStart) + ' – ' + fmtShortDate(addDays(weekStart, 6)), 'pl-cal-title-btn', () => {
    openDatePicker({value:selectedDate, title:'Jump to week', onSelect:val => { selectedDate = val; renderPlanner(); }});
   });
   const arrows = mk('div', 'pl-cal-arrows');
   if (selectedDate !== today) arrows.append(makeTodayChip());
   const goPrev = () => { selectedDate = addDays(selectedDate, -7); renderPlanner(); };
   const goNext = () => { selectedDate = addDays(selectedDate, 7); renderPlanner(); };
   const prev = btn('', 'pl-ghost-icon', goPrev);
   prev.append(svgEl(ICONS.chevL));
   const next = btn('', 'pl-ghost-icon', goNext);
   next.append(svgEl(ICONS.chevR));
   arrows.append(prev, next);
   nav.append(titleB, arrows);
   topCard.append(nav);

   const strip = mk('div', 'pl-week-strip');
   for (let i = 0; i < 7; i++) {
    const dayKey = addDays(weekStart, i);
    const dObj = parseDay(dayKey);
    const hasEv = (data.events || []).some(e => matchesCalScope(e) && eventOccursOn(e, dayKey));
    const hasTask = (data.tasks || []).some(t => !t.done && t.dueDate === dayKey);
    const cell = btn('', 'pl-week-day' + (dayKey === today ? ' is-today' : '') + (dayKey === selectedDate ? ' is-selected' : ''), () => {
     selectedDate = dayKey; renderPlanner();
    });
    cell.append(mk('small', '', DAY_NAMES[dObj.getDay()][0]), mk('strong', '', String(dObj.getDate())));
    const bars = mk('div', 'pl-bars');
    if (hasEv) bars.append(mk('span', 'pl-bar'));
    if (hasTask) { const tb = mk('span', 'pl-bar'); tb.style.setProperty('--bar-c', 'var(--pl-warn)'); bars.append(tb); }
    cell.append(bars);
    strip.append(cell);
   }
   attachHorizontalSwipe(strip, goNext, goPrev);
   topCard.append(strip);
   bodyEl.append(topCard);
   renderDayPanel(selectedDate);
   return;
  }

  if (calView === 'day') {
   const nav = mk('div', 'pl-cal-nav');
   const titleB = btn(fmtLongDate(selectedDate), 'pl-cal-title-btn', () => {
    openDatePicker({value:selectedDate, title:'Jump to day', onSelect:val => { selectedDate = val; renderPlanner(); }});
   });
   const arrows = mk('div', 'pl-cal-arrows');
   if (selectedDate !== today) arrows.append(makeTodayChip());
   const goPrev = () => { selectedDate = addDays(selectedDate, -1); renderPlanner(); };
   const goNext = () => { selectedDate = addDays(selectedDate, 1); renderPlanner(); };
   const prev = btn('', 'pl-ghost-icon', goPrev);
   prev.append(svgEl(ICONS.chevL));
   const next = btn('', 'pl-ghost-icon', goNext);
   next.append(svgEl(ICONS.chevR));
   arrows.append(prev, next);
   nav.append(titleB, arrows);
   attachHorizontalSwipe(nav, goNext, goPrev);
   topCard.append(nav);
   bodyEl.append(topCard);
   renderDayPanel(selectedDate);
   return;
  }

  /* Agenda view */
  bodyEl.append(topCard);
  const overdue = (data.tasks || []).filter(t => !t.done && t.dueDate && t.dueDate < today);
  if (overdue.length) {
   const ovCard = mk('div', 'pl-card');
   ovCard.append(mk('p', 'pl-section-eyebrow', 'Overdue tasks'));
   for (const t of overdue) ovCard.append(renderCompactTask(t));
   bodyEl.append(ovCard);
  }
  let any = false;
  for (let i = 0; i < 60; i++) {
   const key = addDays(today, i);
   const evs = (data.events || []).filter(e => matchesCalScope(e) && eventOccursOn(e, key));
   const mls = (data.milestones || []).filter(m => nextMilestoneDate(m, key) === key);
   const tks = (data.tasks || []).filter(t => !t.done && t.dueDate === key);
   if (!evs.length && !mls.length && !tks.length) continue;
   any = true;
   const card = mk('div', 'pl-card');
   card.append(mk('p', 'pl-section-eyebrow', (i === 0 ? 'Today · ' : i === 1 ? 'Tomorrow · ' : '') + fmtLongDate(key)));
   for (const m of mls) {
    const b = mk('div', 'pl-item'); b.style.setProperty('--item-c', colorVar(m.color));
    const mt = mk('div', 'pl-item-title pl-btn-ico'); mt.style.justifyContent = 'flex-start';
    const mi = svgEl(ICONS.milestone); mi.style.color = colorVar(m.color);
    mt.append(mi, document.createTextNode(m.title));
    b.append(mt, mk('div', 'pl-item-sub', m.kind + (m.note ? ' · ' + m.note : '')));
    card.append(b);
   }
   for (const ev of evs) card.append(renderEventRow(ev, key));
   for (const t of tks) card.append(renderCompactTask(t));
   bodyEl.append(card);
  }
  if (!any && !overdue.length) {
   bodyEl.append(emptyState(ICONS.cal, 'Your agenda is wide open', 'Tap + above to schedule an event or plan a date together.'));
  }
 }

 function renderDayPanel(dateStr) {
  const today = todayStr();
  const dObj = parseDay(dateStr);
  const card = mk('div', 'pl-card');
  const hdr = mk('div', 'pl-row');
  const heading = mk('h3', 'pl-editorial-title');
  if (dateStr === today) {
   heading.append('Today', mk('span', '', '· ' + DAY_NAMES[dObj.getDay()] + ' ' + dObj.getDate()));
  } else {
   heading.append(DAY_NAMES[dObj.getDay()] + ', ' + MONTH_SHORT[dObj.getMonth()] + ' ' + dObj.getDate());
  }
  hdr.append(heading);
  const btns = mk('div', 'pl-actions');
  btns.style.paddingTop = '0';
  btns.append(
   icoBtn('Event', 'pl-mini-btn', () => openEventEditor({startDate:dateStr, isDatePlan:false, owner:data.user || 'Both', category:'personal'}), {lead:ICONS.plusBare}),
   icoBtn('Date', 'pl-mini-btn is-primary', () => openEventEditor({startDate:dateStr, isDatePlan:true, status:'proposed', owner:'Both', category:'date'}), {lead:ICONS.heart})
  );
  hdr.append(btns);
  card.append(hdr);

  const avs = (data.availability || []).filter(a => availabilityMatches(a, dateStr));
  if (avs.length) {
   const avRow = mk('div', 'pl-badges');
   for (const av of avs) {
    const cls = av.status === 'available' ? 'is-ok' : av.status === 'busy' ? 'is-danger' : 'is-warn';
    const when = av.allDay ? 'All day' : (fmtTime(av.startTime) + '–' + fmtTime(av.endTime));
    avRow.append(mk('span', 'pl-badge ' + cls, `${personLabel(av.user)}: ${av.label || av.status} (${when})`));
   }
   card.append(avRow);
  }

  const mls = (data.milestones || []).filter(m => nextMilestoneDate(m, dateStr) === dateStr);
  for (const m of mls) {
   const row = mk('div', 'pl-item'); row.style.setProperty('--item-c', colorVar(m.color));
   const mt = mk('div', 'pl-item-title pl-btn-ico'); mt.style.justifyContent = 'flex-start';
   const mi = svgEl(ICONS.milestone); mi.style.color = colorVar(m.color);
   mt.append(mi, document.createTextNode(m.title));
   row.append(mt, mk('div', 'pl-item-sub', m.kind + (m.note ? ' · ' + m.note : '')));
   card.append(row);
  }

  const evs = (data.events || []).filter(e => matchesCalScope(e) && eventOccursOn(e, dateStr))
   .sort((a, b) => (a.allDay ? -1 : b.allDay ? 1 : (a.startTime || '').localeCompare(b.startTime || '')));
  for (const ev of evs) card.append(renderEventRow(ev, dateStr));

  const tks = (data.tasks || []).filter(t => t.dueDate === dateStr);
  for (const t of tks) card.append(renderCompactTask(t));

  if (!mls.length && !evs.length && !tks.length) {
   card.append(mk('div', 'pl-item-sub', 'Nothing scheduled on this day yet.'));
  }
  bodyEl.append(card);
 }

 function renderCompactTask(task) {
  const today = todayStr();
  const overdue = !task.done && task.dueDate && task.dueDate < today;
  const row = mk('div', 'pl-tap-item' + (task.done ? ' is-done' : ''));
  const lead = mk('div', 'pl-tap-lead');
  const cb = mk('input'); cb.type = 'checkbox'; cb.checked = Boolean(task.done);
  cb.setAttribute('aria-label', 'Mark ' + task.title + (task.done ? ' open' : ' done'));
  cb.onclick = e => e.stopPropagation();
  cb.onchange = async () => {
   const nextDone = cb.checked;
   try {
    await apiCall('task-toggle', {id:task.id, done:nextDone});
    await refreshData(true);
    showUndoToast(nextDone ? 'Task completed' : 'Task reopened', async () => {
     await apiCall('task-toggle', {id:task.id, done:!nextDone});
     await refreshData(true);
    });
   } catch (err) { cb.checked = !nextDone; showError(err.message); }
  };
  const copy = mk('div', 'pl-tap-item-copy');
  copy.append(mk('div', 'pl-item-title', task.title));
  const metaParts = [
   personLabel(task.assignee),
   task.priority === 'high' ? 'High' : task.priority === 'low' ? 'Low' : '',
   task.dueDate ? (overdue ? 'Overdue ' : 'Due ') + fmtShortDate(task.dueDate) : ''
  ].filter(Boolean);
  const sub = mk('div', 'pl-item-sub', metaParts.join(' · '));
  if (overdue) sub.style.color = 'var(--pl-danger)';
  copy.append(sub);
  lead.append(cb, copy);
  const chev = mk('span', 'pl-tap-chev'); chev.append(svgEl(ICONS.chevR));
  row.append(lead, chev);
  row.onclick = () => openTaskEditor(task);
  return row;
 }

 /* =========================================================================
    2. COUPLE DATE PLANS TAB (Editorial Boarding Cards)
    ========================================================================= */
 function renderPlansTab() {
  const today = todayStr();
  const hdr = mk('div', 'pl-row');
  hdr.append(mk('h3', 'pl-editorial-title', 'Date Plans'), icoBtn('Plan a Date', 'pl-pill-btn is-primary', () => openEventEditor({startDate:selectedDate, isDatePlan:true, status:'proposed', owner:'Both', category:'date'}), {lead:ICONS.heart}));
  const tabs = mk('div', 'pl-view-tabs');
  for (const [k, lbl] of [['upcoming','Upcoming'],['proposed','Proposed'],['completed','Done'],['all','All']]) {
   const b = btn(lbl, '', () => { planFilter = k; renderPlanner(); });
   b.setAttribute('aria-pressed', String(planFilter === k));
   tabs.append(b);
  }
  bodyEl.append(hdr, tabs);

  const plans = (data.events || []).filter(e => Boolean(e.isDatePlan))
   .filter(e => {
    if (planFilter === 'upcoming') return e.status !== 'cancelled' && e.status !== 'completed' && (e.endDate || e.startDate) >= today;
    if (planFilter === 'proposed') return e.status === 'proposed';
    if (planFilter === 'completed') return e.status === 'completed';
    return true;
   })
   .sort((a, b) => a.startDate.localeCompare(b.startDate));

  if (!plans.length) {
   bodyEl.append(emptyState(
    ICONS.heart,
    'Plan your next outing together',
    'Map out departures, meetup spots, travel legs, activities, budget, and prep in one calm timeline.',
    icoBtn('Plan a Date', 'pl-pill-btn is-primary', () => openEventEditor({startDate:selectedDate, isDatePlan:true, status:'proposed', owner:'Both', category:'date'}), {lead:ICONS.heart})
   ));
   return;
  }

  plans.forEach((ev, idx) => {
   const isHero = idx === 0 && ev.status !== 'cancelled';
   const card = mk('article', 'pl-date-card' + (isHero ? ' is-hero' : ''));
   card.style.setProperty('--dc-c', colorVar(ev.color) || ownerColor(ev.owner));
   card.onclick = () => openEventDetail(ev);
   if (isHero) card.append(makeTicketWatermark());

   const top = mk('div', 'pl-date-card-top');
   const dateRange = ev.endDate && ev.endDate > ev.startDate
    ? fmtShortDate(ev.startDate) + ' – ' + fmtShortDate(ev.endDate)
    : fmtShortDate(ev.startDate) + (ev.allDay ? ' · All day' : ev.startTime ? ' · ' + fmtTime(ev.startTime) : '');
   const stampParts = [dateRange, ev.budget || ''].filter(Boolean);
   const stamp = mk('div', 'pl-date-stamp', stampParts.join(' · '));
   const st = mk('span', 'chat-plan-status', ev.status || 'confirmed');
   st.dataset.status = ev.status || 'confirmed';
   top.append(stamp, st);
   card.append(top);

   card.append(mk('h4', '', ev.title));

   const stops = Array.isArray(ev.itinerary) ? ev.itinerary : [];
   if (stops.length) {
    /* Visual mini-icon route trace (Concept 2 Signature Motif) */
    const sampleStops = stops.slice(0, 4);
    if (sampleStops.length >= 2) {
     const iconRow = mk('div', 'pl-icon-route');
     sampleStops.forEach((s, si) => {
      if (si > 0) iconRow.append(mk('span', 'pl-icon-route-line'));
      const kInfo = STOP_KINDS[s.kind] || STOP_KINDS.spot;
      iconRow.append(svgEl(kInfo.icon));
     });
     card.append(iconRow);
    }
    const names = sampleStops.map(s => s.title).filter(Boolean);
    const tail = stops.length > 4 ? ` +${stops.length - 4} more` : '';
    card.append(mk('div', 'pl-date-route', names.join(' · ') + tail));
   } else if (ev.location) {
    card.append(mk('div', 'pl-date-route', ev.location));
   } else if (ev.description) {
    card.append(mk('div', 'pl-date-route', ev.description));
   }

   if (ev.checklist?.length) {
    const done = ev.checklist.filter(c => c.done).length;
    const total = ev.checklist.length;
    const progWrap = mk('div', 'pl-date-prog');
    const bar = mk('div', 'pl-progress');
    const fill = mk('i'); fill.style.width = Math.round((done / total) * 100) + '%';
    bar.append(fill);
    progWrap.append(mk('small', '', `${done} of ${total} ready`), bar);
    card.append(progWrap);
   }

   if (ev.status === 'proposed') {
    const acts = mk('div', 'pl-actions');
    const okB = btn('Confirm', 'pl-mini-btn is-primary', e => { e.stopPropagation(); updateEventStatus(ev.id, 'confirmed'); });
    const noB = btn('Decline', 'pl-mini-btn', e => { e.stopPropagation(); updateEventStatus(ev.id, 'cancelled'); });
    acts.append(okB, noB);
    card.append(acts);
   }

   bodyEl.append(card);
  });
 }

 /* =========================================================================
    3. SHARED TO-DO LISTS TAB (Inline Quick-Add + Clean Tappable Rows)
    ========================================================================= */
 function renderTodoTab() {
  const today = todayStr();
  const hdr = mk('div', 'pl-row');
  hdr.append(mk('h3', 'pl-editorial-title', 'Shared To-Do'));
  const tabs = mk('div', 'pl-view-tabs');
  for (const [k, lbl] of [['open','Open'],['shared','Shared'],['mine','Mine'],['overdue','Overdue'],['done','Done']]) {
   const b = btn(lbl, '', () => { taskFilter = k; renderPlanner(); });
   b.setAttribute('aria-pressed', String(taskFilter === k));
   tabs.append(b);
  }

  /* Inline Quick-Add Bar inside Unified Tonal Deck Card */
  const quickBar = mk('form', 'pl-inline-add');
  const quickIn = mk('input');
  quickIn.type = 'text';
  quickIn.maxLength = 140;
  quickIn.placeholder = 'Add a shared task…';
  quickIn.setAttribute('aria-label', 'Quick add a task');
  const optsB = btn('', 'pl-inline-opts', () => openTaskEditor({title:quickIn.value.trim(), dueDate:selectedDate}));
  optsB.type = 'button';
  optsB.setAttribute('aria-label', 'More task options');
  optsB.title = 'Add with deadline, subtasks & notes';
  optsB.append(svgEl(ICONS.edit));
  const addB = btn('Add', 'is-primary');
  addB.type = 'submit';
  quickBar.onsubmit = async e => {
   e.preventDefault();
   const title = quickIn.value.trim();
   if (!title) { openTaskEditor({dueDate:selectedDate}); return; }
   addB.disabled = true;
   try {
    await apiCall('task', {
     title,
     assignee:taskFilter === 'mine' ? data.user : 'Both',
     priority:'medium',
     dueDate:'',
     dueTime:'',
     notes:'',
     subtasks:[]
    });
    quickIn.value = '';
    if (taskFilter === 'done') taskFilter = 'open';
    await refreshData(true);
   } catch (err) { showError(err.message); } finally { addB.disabled = false; }
  };
  quickBar.append(quickIn, optsB, addB);
  bodyEl.append(hdr, tabs);

  const tasks = (data.tasks || []).filter(t => {
   if (taskFilter === 'open') return !t.done;
   if (taskFilter === 'shared') return !t.done && t.assignee === 'Both';
   if (taskFilter === 'mine') return !t.done && (t.assignee === data.user || t.assignee === 'Both');
   if (taskFilter === 'overdue') return !t.done && t.dueDate && t.dueDate < today;
   return t.done;
  }).sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));

  const wrap = mk('div', 'pl-card');
  wrap.append(quickBar);
  if (!tasks.length) {
   bodyEl.append(wrap, emptyState(ICONS.check, 'All caught up', 'Type above to add a quick task, or tap the pen icon for deadlines and subtasks.'));
   return;
  }
  for (const t of tasks) {
   const overdue = !t.done && t.dueDate && t.dueDate < today;
   const item = mk('div', 'pl-tap-item' + (t.done ? ' is-done' : ''));
   const lead = mk('div', 'pl-tap-lead');
   const cb = mk('input'); cb.type = 'checkbox'; cb.checked = Boolean(t.done);
   cb.setAttribute('aria-label', 'Mark ' + t.title + (t.done ? ' open' : ' done'));
   cb.onclick = e => e.stopPropagation();
   cb.onchange = async () => {
    const nextDone = cb.checked;
    try {
     await apiCall('task-toggle', {id:t.id, done:nextDone});
     await refreshData(true);
     showUndoToast(nextDone ? 'Task completed' : 'Task reopened', async () => {
      await apiCall('task-toggle', {id:t.id, done:!nextDone});
      await refreshData(true);
     });
    } catch (err) { cb.checked = !nextDone; showError(err.message); }
   };
   const copy = mk('div', 'pl-tap-item-copy');
   copy.append(mk('div', 'pl-item-title', t.title));
   const subDone = (t.subtasks || []).filter(s => s.done).length;
   const meta = [
    personLabel(t.assignee),
    t.priority === 'high' ? 'High' : t.priority === 'low' ? 'Low' : '',
    t.dueDate ? (overdue ? 'Overdue ' : 'Due ') + fmtShortDate(t.dueDate) + (t.dueTime ? ' ' + fmtTime(t.dueTime) : '') : '',
    t.subtasks?.length ? `${subDone}/${t.subtasks.length} steps` : ''
   ].filter(Boolean).join(' · ');
   const subEl = mk('div', 'pl-item-sub', meta);
   if (overdue) subEl.style.color = 'var(--pl-danger)';
   copy.append(subEl);
   if (t.notes) copy.append(mk('div', 'pl-item-sub', t.notes));
   lead.append(cb, copy);

   const right = mk('span', 'pl-tap-chev'); right.append(svgEl(ICONS.chevR));
   item.append(lead, right);
   item.onclick = () => openTaskEditor(t);

   if (t.subtasks?.length && !t.done) {
    const subs = mk('div', 'pl-checklist pl-tap-sub-wrap');
    subs.onclick = e => e.stopPropagation();
    for (const st of t.subtasks) {
     const sr = mk('label', 'pl-check-row' + (st.done ? ' is-done' : ''));
     const scb = mk('input'); scb.type = 'checkbox'; scb.checked = Boolean(st.done);
     scb.onchange = async () => {
      try { await apiCall('task-toggle', {id:t.id, subtaskId:st.id, done:scb.checked}); await refreshData(true); }
      catch (err) { scb.checked = !scb.checked; showError(err.message); }
     };
     sr.append(scb, mk('span', '', st.text));
     subs.append(sr);
    }
    item.append(subs);
   }
   wrap.append(item);
  }
  bodyEl.append(wrap);
 }

 /* =========================================================================
    4. FREE TIME & SCHEDULE COORDINATION TAB (7-Day Visual Overlap Strip)
    ========================================================================= */
 function personDayStatus(user, dateStr) {
  const avs = (data.availability || []).filter(a => a.user === user && availabilityMatches(a, dateStr));
  const hasEvent = (data.events || []).some(e => e.status !== 'cancelled' && (e.owner === user || e.owner === 'Both') && eventOccursOn(e, dateStr));
  if (avs.some(a => a.status === 'busy') || hasEvent) return 'busy';
  if (avs.some(a => a.status === 'tentative')) return 'tent';
  if (avs.some(a => a.status === 'available')) return 'free';
  return '';
 }

 function renderScheduleTab() {
  const today = todayStr();
  const hdr = mk('div', 'pl-row');
  hdr.append(mk('h3', 'pl-editorial-title', 'Free Time'), icoBtn('Mark Schedule', 'pl-pill-btn is-primary', () => openAvailabilityEditor({startDate:selectedDate}), {lead:ICONS.plusBare}));
  bodyEl.append(hdr);

  const ovCard = mk('div', 'pl-card');
  const ovTitle = mk('div', 'pl-ov-title-row');
  ovTitle.append(mk('strong', '', 'Next 7 days together'), mk('small', '', 'Overlap Grid'));
  ovCard.append(ovTitle);

  const sug = (data.suggestedDays || []).slice(0, 5);
  const bestSug = sug[0] || null;
  const members = roomMembers();
  const ovWrap = mk('div', 'pl-overlap-week');
  const grid = mk('div', 'pl-ov-grid');
  grid.append(mk('span', 'pl-ov-who', ''));
  const days7 = [];
  for (let i = 0; i < 7; i++) {
   const dStr = addDays(today, i);
   const d = parseDay(dStr);
   const statuses = Object.fromEntries(members.map(m => [m, personDayStatus(m, dStr)]));
   const openBoth = members.every(m => statuses[m] !== 'busy');
   days7.push({dStr, d, statuses, openBoth});
   const isBest = Boolean(bestSug && bestSug.date === dStr);
   const headBtn = btn('', 'pl-ov-dayhead' + (isBest ? ' is-best' : openBoth ? ' is-open' : ''), () => openEventEditor({startDate:dStr, isDatePlan:true, status:'proposed', owner:'Both', category:'date'}));
   headBtn.title = `Plan an outing on ${fmtLongDate(dStr)}`;
   headBtn.append(mk('span', '', DAY_NAMES[d.getDay()].slice(0, 2)), mk('strong', '', String(d.getDate())));
   grid.append(headBtn);
  }
  for (const person of members) {
   grid.append(mk('span', 'pl-ov-who', personLabel(person)));
   for (const day of days7) {
    const st = day.statuses[person];
    const cell = mk('div', 'pl-ov-cell' + (st ? ' is-' + st : ''));
    cell.title = `${personLabel(person)} · ${fmtShortDate(day.dStr)}: ${st === 'busy' ? 'Busy' : st === 'tent' ? 'Tentative' : st === 'free' ? 'Available' : 'Open'}`;
    grid.append(cell);
   }
  }
  ovWrap.append(grid);
  const ctaDate = bestSug?.date || days7.find(x => x.openBoth)?.dStr || today;
  ovWrap.append(icoBtn(`Best open day: ${fmtMedDate(ctaDate)} · Plan`, 'pl-ov-cta', () => {
   openEventEditor({startDate:ctaDate, isDatePlan:true, status:'proposed', owner:'Both', category:'date'});
  }, {trail:ICONS.arrowR}));
  ovCard.append(ovWrap);
  bodyEl.append(ovCard);

  if (sug.length > 1) {
   const moreOpen = mk('div', 'pl-card');
   moreOpen.append(mk('p', 'pl-section-eyebrow', 'More open days'));
   for (const s of sug.slice(1)) {
    const row = mk('div', 'pl-tap-item');
    const copy = mk('div', 'pl-tap-item-copy');
    copy.append(
     mk('div', 'pl-item-title', fmtLongDate(s.date)),
     mk('div', 'pl-item-sub', s.bothMarkedAvailable ? 'Both marked available' : s.tentative ? 'No busy conflicts · 1 tentative' : 'Both open with no conflicts')
    );
    const pill = mk('span', 'pl-badge is-ok pl-btn-ico');
    pill.append(document.createTextNode('Plan'), svgEl(ICONS.arrowR));
    row.append(copy, pill);
    row.onclick = () => openEventEditor({startDate:s.date, isDatePlan:true, status:'proposed', owner:'Both', category:'date'});
    moreOpen.append(row);
   }
   bodyEl.append(moreOpen);
  }

  const recurring = (data.availability || []).filter(a => a.recurring);
  const specific = (data.availability || []).filter(a => !a.recurring).sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));

  const recCard = mk('div', 'pl-card');
  recCard.append(mk('p', 'pl-section-eyebrow', 'Weekly work & school routines'));
  if (!recurring.length) recCard.append(mk('div', 'pl-item-sub', 'Add recurring work or class hours so scheduling conflicts warn you automatically.'));
  for (const a of recurring) recCard.append(renderAvailabilityItem(a));
  bodyEl.append(recCard);

  const spCard = mk('div', 'pl-card');
  spCard.append(mk('p', 'pl-section-eyebrow', 'Specific dates'));
  if (!specific.length) spCard.append(mk('div', 'pl-item-sub', 'Mark specific days or hours as Available, Busy, or Tentative.'));
  for (const a of specific) spCard.append(renderAvailabilityItem(a));
  bodyEl.append(spCard);
 }

 function renderAvailabilityItem(a) {
  const row = mk('div', 'pl-tap-item');
  const copy = mk('div', 'pl-tap-item-copy');
  const title = personLabel(a.user) + ' · ' + (a.label || a.status);
  const when = a.recurring
   ? (a.days || []).map(d => DAY_NAMES[d]).join(', ')
   : (a.startDate === (a.endDate || a.startDate) ? fmtLongDate(a.startDate) : fmtShortDate(a.startDate) + ' – ' + fmtShortDate(a.endDate));
  const timeText = a.allDay ? 'All day' : (fmtTime(a.startTime) + ' – ' + fmtTime(a.endTime));
  copy.append(mk('div', 'pl-item-title', title), mk('div', 'pl-item-sub', when + ' · ' + timeText));
  const badge = mk('span', 'pl-badge ' + (a.status === 'available' ? 'is-ok' : a.status === 'busy' ? 'is-danger' : 'is-warn'), a.status);
  row.append(copy, badge);
  row.onclick = () => openAvailabilityEditor(a);
  return row;
 }

 /* =========================================================================
    5. MOMENTS TAB (Countdowns · Bucket List · Memories)
    ========================================================================= */
 function renderMomentsTab() {
  const hdr = mk('div', 'pl-row');
  hdr.append(mk('h3', 'pl-editorial-title', 'Moments'));
  const tabs = mk('div', 'pl-view-tabs');
  for (const [k, lbl] of [['countdowns','Countdowns'],['bucket','Bucket List'],['memories','Memories']]) {
   const b = btn(lbl, '', () => { momentsSub = k; renderPlanner(); });
   b.setAttribute('aria-pressed', String(momentsSub === k));
   tabs.append(b);
  }
  bodyEl.append(hdr, tabs);
  if (momentsSub === 'countdowns') renderCountdownsSub();
  else if (momentsSub === 'bucket') renderBucketSub();
  else renderMemoriesSub();
 }

 function renderCountdownsSub() {
  const today = todayStr();
  const list = (data.milestones || []).map(m => {
   const nextDate = nextMilestoneDate(m, today);
   return {...m, nextDate, days:nextDate ? diffDays(today, nextDate) : null};
  }).sort((a, b) => (a.days ?? 99999) - (b.days ?? 99999));

  const heroItem = list.find(m => m.days !== null);
  if (heroItem) {
   const heroIcons = {anniversary:ICONS.presetAnniv, monthsary:ICONS.presetMonth, birthday:ICONS.presetBday, vacation:ICONS.presetTrip};
   const hero = mk('div', 'pl-hero');
   hero.style.cursor = 'pointer';
   hero.onclick = () => openMilestoneEditor(heroItem);
   const hCopy = mk('div', 'pl-hero-copy');
   hCopy.append(
    mk('small', '', heroItem.kind + (heroItem.recurring !== 'none' ? ' · Repeats ' + heroItem.recurring : '')),
    mk('strong', '', heroItem.days === 0 ? 'Today!' : heroItem.days === 1 ? '1 day left' : heroItem.days + ' days left'),
    mk('p', '', heroItem.title + ' · ' + fmtLongDate(heroItem.nextDate))
   );
   const hArt = mk('div', 'pl-hero-art');
   hArt.append(svgEl(heroIcons[heroItem.kind] || ICONS.milestone));
   hero.append(hCopy, hArt);
   bodyEl.append(hero);
  }

  const presetCard = mk('div', 'pl-card');
  presetCard.append(mk('p', 'pl-section-eyebrow', 'Add important date'));
  const presets = mk('div', 'pl-actions');
  for (const [kind, lbl, rec, iconDef] of [
   ['anniversary','Anniversary','yearly', ICONS.presetAnniv],
   ['monthsary','Monthsary','monthly', ICONS.presetMonth],
   ['birthday','Birthday','yearly', ICONS.presetBday],
   ['vacation','Trip','none', ICONS.presetTrip],
   ['custom','Milestone','yearly', ICONS.milestone]
  ]) {
   presets.append(icoBtn(lbl, 'pl-mini-btn', () => openMilestoneEditor({kind, title:lbl === 'Milestone' ? '' : 'Our ' + lbl, recurring:rec, date:today}), {lead:iconDef}));
  }
  presetCard.append(presets);
  bodyEl.append(presetCard);

  if (!list.length) {
   bodyEl.append(emptyState(ICONS.milestone, 'No countdowns yet', 'Save your anniversary, monthsary, birthdays, and trips for live countdowns.'));
   return;
  }
  const wrap = mk('div', 'pl-card');
  for (const m of list) {
   const item = mk('div', 'pl-tap-item');
   const left = mk('div', 'pl-tap-item-copy');
   left.append(mk('div', 'pl-item-title', m.title));
   left.append(mk('div', 'pl-item-sub', (m.nextDate ? fmtLongDate(m.nextDate) : fmtLongDate(m.date)) + (m.note ? ' · ' + m.note : '')));
   const badge = mk('span', 'pl-badge ' + (m.days === 0 ? 'is-ok' : ''), m.days === null ? 'Passed' : m.days === 0 ? 'Today' : m.days === 1 ? 'Tomorrow' : m.days + 'd');
   item.append(left, badge);
   item.onclick = () => openMilestoneEditor(m);
   wrap.append(item);
  }
  bodyEl.append(wrap);
 }

 function renderBucketSub() {
  const bucketIcons = {
   all:ICONS.scopeAll, places:ICONS.catPlaces, activities:ICONS.catActivities,
   food:ICONS.catFood, travel:ICONS.catTravel, goals:ICONS.catGoals, done:ICONS.checkMini
  };
  /* Scrollable category pills — bespoke icon per category */
  const catBar = mk('div', 'pl-scope-bar');
  for (const [k, lbl] of [['all','All'], ...BUCKET_CATS, ['done','Done']]) {
   const b = icoBtn(lbl, 'pl-scope-pill', () => { bucketFilter = k; renderPlanner(); }, {lead:bucketIcons[k] || ICONS.spark});
   b.setAttribute('aria-pressed', String(bucketFilter === k));
   catBar.append(b);
  }

  /* Inline quick-add dream bar */
  const quickBar = mk('form', 'pl-inline-add');
  const quickIn = mk('input');
  quickIn.type = 'text';
  quickIn.maxLength = 140;
  quickIn.placeholder = 'Add a dream or place to try…';
  quickIn.setAttribute('aria-label', 'Quick add bucket list dream');
  const defaultCat = BUCKET_CATS.some(([k]) => k === bucketFilter) ? bucketFilter : 'places';
  const optsB = btn('', 'pl-inline-opts', () => openBucketEditor({title:quickIn.value.trim(), category:defaultCat}));
  optsB.type = 'button';
  optsB.setAttribute('aria-label', 'More dream options');
  optsB.title = 'Add location, budget & notes';
  optsB.append(svgEl(ICONS.edit));
  const addB = btn('Add', 'is-primary');
  addB.type = 'submit';
  quickBar.onsubmit = async e => {
   e.preventDefault();
   const title = quickIn.value.trim();
   if (!title) { openBucketEditor({category:defaultCat}); return; }
   addB.disabled = true;
   try {
    await apiCall('bucket', {title, category:defaultCat, location:'', estimatedBudget:'', notes:''});
    quickIn.value = '';
    if (bucketFilter === 'done') bucketFilter = 'all';
    await refreshData(true);
   } catch (err) { showError(err.message); } finally { addB.disabled = false; }
  };
  quickBar.append(quickIn, optsB, addB);
  bodyEl.append(catBar);

  const items = (data.bucket || []).filter(b => {
   if (bucketFilter === 'all') return !b.done;
   if (bucketFilter === 'done') return b.done;
   return !b.done && b.category === bucketFilter;
  });
  const wrap = mk('div', 'pl-card');
  wrap.append(quickBar);
  if (!items.length) {
   bodyEl.append(wrap, emptyState(ICONS.spark, 'Dream together', 'Save places to visit, activities, foods to try, and goals — then schedule them onto your calendar.'));
   return;
  }
  for (const b of items) {
   const row = mk('div', 'pl-tap-item' + (b.done ? ' is-done' : ''));
   const lead = mk('div', 'pl-tap-lead');
   const cb = mk('input'); cb.type = 'checkbox'; cb.checked = Boolean(b.done);
   cb.setAttribute('aria-label', 'Mark ' + b.title + (b.done ? ' open' : ' done'));
   cb.onclick = e => e.stopPropagation();
   cb.onchange = async () => {
    const nextDone = cb.checked;
    try {
     await apiCall('bucket-toggle', {id:b.id, done:nextDone, completedDate:todayStr()});
     await refreshData(true);
     showUndoToast(nextDone ? 'Dream completed' : 'Dream reopened', async () => {
      await apiCall('bucket-toggle', {id:b.id, done:!nextDone, completedDate:todayStr()});
      await refreshData(true);
     });
    } catch (err) { cb.checked = !nextDone; showError(err.message); }
   };
   const copy = mk('div', 'pl-tap-item-copy');
   copy.append(mk('div', 'pl-item-title', b.title));
   const sub = [b.category, b.location, b.estimatedBudget ? 'Est. ' + b.estimatedBudget : '', b.done && b.completedDate ? 'Done ' + fmtShortDate(b.completedDate) : ''].filter(Boolean).join(' · ');
   if (sub) copy.append(mk('div', 'pl-item-sub', sub));
   lead.append(cb, copy);
   row.append(lead);
   if (!b.done) {
    const sched = icoBtn('Schedule', 'pl-mini-btn is-primary', e => { e.stopPropagation(); openBucketScheduleSheet(b); }, {trail:ICONS.arrowR});
    row.append(sched);
   } else {
    const chev = mk('span', 'pl-tap-chev'); chev.append(svgEl(ICONS.chevR));
    row.append(chev);
   }
   row.onclick = () => openBucketEditor(b);
   wrap.append(row);
  }
  bodyEl.append(wrap);
 }

 function renderMemoriesSub() {
  const today = todayStr();
  const past = (data.events || []).filter(e => e.status === 'completed' || (e.status !== 'cancelled' && (e.endDate || e.startDate) < today))
   .sort((a, b) => b.startDate.localeCompare(a.startDate));
  if (!past.length) {
   bodyEl.append(emptyState(ICONS.photo, 'Your keepsake timeline', 'Completed dates and past events appear here so you can attach photos, write notes, and save memories to your shared Album.'));
   return;
  }
  for (const ev of past) {
   const card = mk('article', 'pl-mem-card');
   if (ev.memoryPhotos?.length) {
    const strip = mk('div', 'pl-photo-row');
    for (const p of ev.memoryPhotos) {
     const box = mk('div', 'pl-photo-thumb');
     const url = getApi() + '/photo/' + ev.id + '/' + p.slot;
     const img = mk('img'); img.src = url; img.alt = ev.title; img.loading = 'lazy';
     img.onclick = () => {
      if (window.__hjShowChatPhotos) {
       const all = ev.memoryPhotos.map(ph => ({url:getApi() + '/photo/' + ev.id + '/' + ph.slot, name:ev.title}));
       window.__hjShowChatPhotos(all, ev.memoryPhotos.indexOf(p), img);
      }
     };
     box.append(img);
     strip.append(box);
    }
    card.append(strip);
   }

   const top = mk('div', 'pl-date-card-top');
   const copy = mk('div', 'pl-tap-item-copy');
   copy.append(mk('h4', '', ev.title));
   copy.append(mk('div', 'pl-item-sub', fmtLongDate(ev.startDate) + (ev.location ? ' · ' + ev.location : '') + (ev.budget ? ' · ' + ev.budget : '')));
   const st = mk('span', 'chat-plan-status', ev.status === 'completed' ? 'completed' : 'past');
   st.dataset.status = 'completed';
   top.append(copy, st);
   card.append(top);

   if (ev.memoryNote) card.append(mk('blockquote', 'pl-mem-quote', '“' + ev.memoryNote + '”'));

   const acts = mk('div', 'pl-actions');
   acts.append(icoBtn(ev.memoryNote || ev.memoryPhotos?.length ? 'Edit memory' : 'Add note or photo', 'pl-mini-btn is-primary', () => openMemoryNoteSheet(ev), {lead:ev.memoryNote || ev.memoryPhotos?.length ? ICONS.edit : ICONS.photo}));
   if (ev.itinerary?.length) acts.append(icoBtn('Itinerary', 'pl-mini-btn', () => openEventDetail(ev), {lead:STOP_KINDS.travel.icon}));
   card.append(acts);
   bodyEl.append(card);
  }
 }

 async function compressPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
   const img = new Image(); img.src = url; await img.decode();
   const scale = Math.min(1, 1440 / Math.max(img.naturalWidth, img.naturalHeight));
   const canvas = document.createElement('canvas');
   canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
   canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
   const ctx = canvas.getContext('2d');
   ctx.fillStyle = '#fff8f4'; ctx.fillRect(0, 0, canvas.width, canvas.height);
   ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
   const dataUrl = canvas.toDataURL('image/jpeg', .84);
   const blob = await (await fetch(dataUrl)).blob();
   return {base64:dataUrl.split(',')[1], blob};
  } finally { URL.revokeObjectURL(url); }
 }

 async function publishPhotoToSharedAlbum(ev, photoUrl, filename, button) {
  if (button.disabled) return;
  button.disabled = true; button.textContent = 'Saving…';
  try {
   const resp = await fetch(photoUrl);
   if (!resp.ok) throw Error('Could not read event photo.');
   const blob = await resp.blob();
   const type = ['image/jpeg','image/png','image/webp'].includes(blob.type) ? blob.type : 'image/jpeg';
   const upload = await fetch('/api/album/photos', {
    method:'POST',
    headers:{
     'Content-Type':type,
     'x-album-name':encodeURIComponent(filename.slice(0, 100)),
     'x-album-caption':encodeURIComponent((ev.title + (ev.location ? ' · ' + ev.location : '')).slice(0, 220))
    },
    body:blob
   });
   const created = await upload.json().catch(() => ({}));
   if (!upload.ok || !created.photo?.id) throw Error(created.error || 'Could not save to shared Memories.');
   await fetch('/api/album/photos/' + created.photo.id, {
    method:'PATCH', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({date:ev.startDate, place:(ev.location || '').slice(0, 200), story:(ev.memoryNote || ev.description || ev.title).slice(0, 480)})
   }).catch(() => {});
   await apiCall('event-memory', {id:ev.id, albumPhotoId:created.photo.id});
   await refreshData(true);
  } catch (err) {
   button.disabled = false;
   button.replaceChildren(svgEl(ICONS.photo), document.createTextNode('Album'));
   showError(err.message);
  }
 }

 /* =========================================================================
    SHEET HELPERS + INDIVIDUAL ITINERARY STOP EDITOR
    ========================================================================= */
 function buildSheet(titleText, subText, target = subDialog) {
  target.replaceChildren();
  const hdr = mk('div', 'pl-sheet-head');
  const copy = mk('div');
  copy.append(mk('h3', '', titleText));
  if (subText) copy.append(mk('p', '', subText));
  const close = btn('', 'pl-sheet-close', () => target.close());
  close.setAttribute('aria-label', 'Close');
  close.append(svgEl(ICONS.close));
  hdr.append(copy, close);
  const body = mk('div', 'pl-sheet-body');
  const footer = mk('div', 'pl-sheet-footer');
  target.append(hdr, body, footer);
  return {body, footer};
 }
 function field(labelText, control) {
  const wrap = mk('div', 'pl-field');
  wrap.append(mk('span', '', labelText), control);
  return wrap;
 }

 /* INDIVIDUAL DURATION-FIRST STOP EDITOR (Departure, Travel, Meetup, Spot/Activity, Going Home) */
 function openStopEditor({initial = {}, defaultStart = '14:00', onSave}) {
  const editing = Boolean(initial.title);
  let kind = STOP_KINDS[initial.kind] ? initial.kind : 'spot';
  const info0 = STOP_KINDS[kind];
  const {body, footer} = buildSheet(editing ? 'Edit stop' : 'Add stop', info0.hint, stopDialog);
  const subTitleEl = stopDialog.querySelector('.pl-sheet-head p');

  const titleIn = mk('input', 'pl-title-hero'); titleIn.type = 'text'; titleIn.maxLength = 120;
  titleIn.value = initial.title || ''; titleIn.placeholder = info0.placeholder;

  let startTime = initial.startTime || defaultStart || '14:00';
  const initStartMin = timeToMin(startTime) ?? 14 * 60;
  let endTime = initial.endTime || minToTime(initStartMin + info0.defaultMins);

  const timeCard = mk('div', 'pl-when-card');
  const timeRowBtn = btn('', 'pl-when-row', () => {
   openTimeRangePicker({
    startTime, endTime, title:'Stop timing',
    onSelect:(s, e) => { startTime = s; endTime = e; syncTiming(); }
   });
  });
  const timeValEl = mk('span', 'pl-when-val', '');
  const timeMetaEl = mk('span', 'pl-when-meta', '');
  timeRowBtn.append(svgEl(ICONS.clock), timeValEl, timeMetaEl);
  timeCard.append(timeRowBtn);

  const durChips = mk('div', 'pl-chips');
  const durOptions = [[15,'15m'],[30,'30m'],[45,'45m'],[60,'1h'],[90,'1.5h'],[120,'2h']];
  const syncTiming = () => {
   const d = durationMins(startTime, endTime);
   timeValEl.textContent = `${fmtTime(startTime)} – ${fmtTime(endTime)}`;
   timeMetaEl.textContent = d ? fmtDur(d) : 'Adjust';
   durChips.replaceChildren(...durOptions.map(([mins, lbl]) => {
    const b = btn(lbl, 'pl-chip', () => {
     const sM = timeToMin(startTime) ?? 840;
     endTime = minToTime(sM + mins);
     syncTiming();
    });
    b.setAttribute('aria-pressed', String(d === mins));
    return b;
   }));
  };
  syncTiming();

  const kindChips = mk('div', 'pl-chips');
  const paintKinds = () => {
   const info = STOP_KINDS[kind];
   if (subTitleEl) subTitleEl.textContent = info.hint;
   titleIn.placeholder = info.placeholder;
   kindChips.replaceChildren(...STOP_ORDER.map(k => {
    const meta = STOP_KINDS[k];
    const b = btn(meta.short, 'pl-chip', () => {
     const prevDefault = STOP_KINDS[kind].defaultMins;
     kind = k;
     if (!editing && durationMins(startTime, endTime) === prevDefault) {
      const s = timeToMin(startTime);
      if (s !== null) endTime = minToTime(s + STOP_KINDS[k].defaultMins);
      syncTiming();
     }
     paintKinds();
    });
    b.prepend(svgEl(meta.icon));
    b.setAttribute('aria-pressed', String(kind === k));
    return b;
   }));
  };
  paintKinds();

  let who = initial.who || 'Both';
  const whoChips = mk('div', 'pl-chips');
  const paintWho = () => whoChips.replaceChildren(...ownerOptions().map(o => {
   const b = btn(personLabel(o), 'pl-chip', () => { who = o; paintWho(); });
   b.setAttribute('aria-pressed', String(who === o)); return b;
  }));
  paintWho();

  const locIn = mk('input'); locIn.type = 'text'; locIn.maxLength = 140; locIn.placeholder = 'Place, station or transit'; locIn.value = initial.location || '';
  const costIn = mk('input'); costIn.type = 'text'; costIn.maxLength = 40; costIn.placeholder = 'e.g. ₱450'; costIn.value = initial.cost || '';
  const noteIn = mk('input'); noteIn.type = 'text'; noteIn.maxLength = 240; noteIn.placeholder = 'Optional note…'; noteIn.value = initial.notes || '';
  const extraGrid = mk('div', 'pl-grid2');
  extraGrid.append(field('Place / Transit', locIn), field('Est. cost', costIn));

  body.append(titleIn, kindChips, timeCard, field('Quick duration', durChips), field('Who', whoChips), extraGrid, field('Notes', noteIn));

  footer.append(
   btn('Cancel', 'is-ghost', () => stopDialog.close()),
   btn(editing ? 'Update stop' : 'Add stop', 'is-primary', () => {
    const title = titleIn.value.trim() || STOP_KINDS[kind].label;
    onSave?.({
     id:initial.id, kind, title, location:locIn.value.trim(),
     startTime, endTime, who, cost:costIn.value.trim(), notes:noteIn.value.trim()
    });
    stopDialog.close();
   })
  );
  stopDialog.showModal();
  requestAnimationFrame(() => titleIn.focus());
 }

 /* CONVERGING DEPARTURES HELPER (members leave separately → meet at exact Meetup time) */
 function openDeparturesHelper({defaultMeetup = '14:00', defaultSpot = '', onBuild}) {
  const members = roomMembers();
  const {body, footer} = buildSheet('Converging departures', 'Everyone leaves on time to meet together', stopDialog);
  let meetTime = defaultMeetup || '14:00';
  const travelMins = Object.fromEntries(members.map((m, idx) => [m, idx === 0 ? 35 : 25]));
  const spotIn = mk('input', 'pl-title-hero'); spotIn.type = 'text'; spotIn.maxLength = 120;
  spotIn.placeholder = 'Meetup spot (e.g. Coffee shop, station)…'; spotIn.value = defaultSpot || '';

  const meetCard = mk('div', 'pl-when-card');
  const meetBtn = btn('', 'pl-when-row', () => {
   openTimePicker({value:meetTime, title:'Meetup time', onSelect:v => { meetTime = v; paintSummary(); }});
  });
  const meetVal = mk('span', 'pl-when-val', '');
  const meetMeta = mk('span', 'pl-when-meta', 'Tap to change');
  meetBtn.append(svgEl(ICONS.clock), meetVal, meetMeta);
  meetCard.append(meetBtn);

  const memberRows = members.map(m => ({member:m, row:mk('div', 'pl-chips')}));
  const previewBox = mk('div', 'pl-card-preview');
  const durChoices = [15, 25, 35, 45, 60, 90];

  const paintSummary = () => {
   const mMin = timeToMin(meetTime) ?? 840;
   meetVal.textContent = 'Meet at ' + fmtTime(meetTime);
   for (const item of memberRows) {
    item.row.replaceChildren(...durChoices.map(m => {
     const b = btn(fmtDur(m), 'pl-chip', () => { travelMins[item.member] = m; paintSummary(); });
     b.setAttribute('aria-pressed', String(travelMins[item.member] === m)); return b;
    }));
   }
   const leaveLine = members.map(m => `${personLabel(m)} leaves ${fmtTime(minToTime(mMin - travelMins[m]))}`).join(' · ');
   previewBox.replaceChildren(
    mk('small', '', 'Auto-timed arrival'),
    mk('strong', '', leaveLine),
    mk('span', '', `Arrive together at ${fmtTime(meetTime)}${spotIn.value.trim() ? ' · ' + spotIn.value.trim() : ''}`)
   );
  };
  spotIn.oninput = paintSummary;
  paintSummary();

  body.append(spotIn, meetCard, ...memberRows.map(item => field(`${personLabel(item.member)}’s commute`, item.row)), previewBox);
  footer.append(
   btn('Cancel', 'is-ghost', () => stopDialog.close()),
   btn('Add to timeline', 'is-primary', () => {
    const mMin = timeToMin(meetTime) ?? 840;
    const spot = spotIn.value.trim();
    const stops = [
     ...members.map(m => ({
      kind:'departure', title:personLabel(m) + ' leaves & commutes', location:'',
      startTime:minToTime(mMin - travelMins[m]), endTime:meetTime, who:m,
      notes:`${fmtDur(travelMins[m])} travel`, cost:''
     })),
     {kind:'meetup', title:spot ? 'Meet at ' + spot : 'Meet up together', location:spot, startTime:meetTime, endTime:minToTime(mMin + 20), who:'Both', notes:'', cost:''}
    ];
    stops.sort((a, b) => (timeToMin(a.startTime) ?? 0) - (timeToMin(b.startTime) ?? 0));
    stopDialog.close();
    onBuild?.(stops, spot);
   })
  );
  stopDialog.showModal();
 }

 function parseCostAmount(str) {
  if (!str) return null;
  const cleaned = String(str).replace(/,/g, '');
  const m = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  return m ? Number(m[1]) : null;
 }
 function sumItineraryCosts(stops) {
  let total = 0, count = 0, currency = '₱';
  for (const s of stops) {
   const amt = parseCostAmount(s.cost);
   if (amt !== null && amt > 0) {
    total += amt; count++;
    const cur = String(s.cost).match(/[₱$€£¥]/);
    if (cur) currency = cur[0];
   }
  }
  return count ? {total, formatted:currency + total.toLocaleString(undefined, {maximumFractionDigits:2}), count} : null;
 }

 /* =========================================================================
    SPLIT EVENT & GUIDED 3-STEP DATE PLAN EDITOR
    - Quick Event: ultra-fast 1-screen sheet (Title → When + Duration → Who → Save)
    - Date Plan Studio: 3 calm steps (1. When → 2. Timeline → 3. Prep & Share)
    ========================================================================= */
 function openEventEditor(initial = {}) {
  const editing = Boolean(initial.id);
  let isDatePlan = Boolean(initial.isDatePlan || initial.itinerary?.length);
  let step = 0; // Date Plan Studio steps: 0 = When, 1 = Timeline, 2 = Prep & Share

  const defaultOwnerForMode = flag => flag ? 'Both' : (data.user || 'Both');
  const defaultColorForOwner = who => {
   if (!who || who === 'Both') return 'sage';
   const idx = roomMembers().indexOf(who);
   return idx >= 0 ? memberSwatchNames[idx % memberSwatchNames.length] : 'sage';
  };

  let startDate = initial.startDate || selectedDate;
  let endDate = initial.endDate && initial.endDate >= startDate ? initial.endDate : startDate;
  let allDay = Boolean(initial.allDay);
  let startTime = initial.startTime || (isDatePlan ? '14:00' : '10:00');
  let endTime = initial.endTime || (isDatePlan ? '19:00' : '11:00');
  let owner = initial.owner || defaultOwnerForMode(isDatePlan);
  let category = initial.category || (isDatePlan ? 'date' : 'personal');
  let color = initial.color || (isDatePlan ? 'rose' : defaultColorForOwner(owner));
  let statusVal = initial.status || (isDatePlan ? 'proposed' : 'confirmed');
  let shareInChat = initial.shareInChat ?? (!editing && isDatePlan);
  let alarmReminder = Boolean(initial.alarmReminder);
  let ownerTouched = Boolean(editing || initial.owner);
  let categoryTouched = Boolean(editing || initial.category);
  let colorTouched = Boolean(editing || initial.color);
  let shareTouched = Boolean(editing);

  let itinerary = Array.isArray(initial.itinerary) && initial.itinerary.length
   ? initial.itinerary.map(s => ({...s}))
   : (Array.isArray(initial.proposals) && initial.proposals.length
      ? initial.proposals.map(p => ({kind:'spot', title:p, location:'', startTime:'', endTime:'', who:'Both', notes:'', cost:''}))
      : []);
  let checklist = Array.isArray(initial.checklist) ? initial.checklist.map(c => ({...c})) : [];
  let recFreqVal = initial.recurrence?.freq || 'none';
  let recIntervalVal = initial.recurrence?.interval || 1;
  let recUntilVal = initial.recurrence?.until || '';
  const recDaysSet = new Set(initial.recurrence?.days || []);
  const remSet = new Set(Array.isArray(initial.reminders) ? initial.reminders : [60]);

  const titleIn = mk('input', 'pl-title-hero'); titleIn.type = 'text'; titleIn.maxLength = 120; titleIn.value = initial.title || '';
  const locIn = mk('input'); locIn.type = 'text'; locIn.maxLength = 160; locIn.value = initial.location || '';
  const budgetIn = mk('input'); budgetIn.type = 'text'; budgetIn.maxLength = 60; budgetIn.placeholder = 'e.g. ₱2,500'; budgetIn.value = initial.budget || '';
  const descIn = mk('textarea'); descIn.maxLength = 1200; descIn.placeholder = 'Notes or details…'; descIn.value = initial.description || '';
  const errNote = mk('p', 'pl-status-bar');

  let pendingShift = null; // {fromIndex, deltaMins}

  const persistDraft = () => {
   if (editing) return;
   savePlannerDraft({
    title:titleIn.value, description:descIn.value, location:locIn.value,
    startDate, endDate, allDay, startTime, endTime, owner, color, category,
    isDatePlan, status:statusVal, budget:budgetIn.value, itinerary, checklist,
    recurrence:{freq:recFreqVal, interval:recIntervalVal, days:[...recDaysSet], until:recUntilVal},
    reminders:[...remSet], alarmReminder, shareInChat
   });
  };
  titleIn.addEventListener('input', persistDraft);
  locIn.addEventListener('input', persistDraft);
  budgetIn.addEventListener('input', persistDraft);
  descIn.addEventListener('input', persistDraft);

  /* Calm Live Availability / Conflict Banner */
  const availStrip = mk('div', 'pl-avail-strip');
  let conflictSeq = 0;
  async function checkConflicts() {
   const seq = ++conflictSeq;
   if (!startDate) { availStrip.hidden = true; return; }
   try {
    const qs = new URLSearchParams({
     startDate, endDate:endDate || startDate, startTime, endTime,
     allDay:allDay ? '1' : '0', owner, excludeEventId:initial.id || ''
    });
    const res = await apiCall('conflicts?' + qs);
    if (seq !== conflictSeq) return;
    const list = res.conflicts || [];
    availStrip.hidden = false;
    if (!list.length) {
     availStrip.classList.remove('is-warn');
     const whoMsg = owner === 'Both' ? 'Both free · no conflicts' : `${personLabel(owner)} is open · no conflicts`;
     const copy = mk('span');
     copy.append(svgEl(ICONS.availOpen), whoMsg);
     availStrip.replaceChildren(copy);
     return;
    }
    availStrip.classList.add('is-warn');
    const first = list[0];
    const summary = first.kind === 'event'
     ? `Conflicts with ${first.title} (${first.time})`
     : `${personLabel(first.user)} is ${first.label} (${first.time})`;
    const copy = mk('span');
    copy.append(svgEl(ICONS.availWarn), summary + (list.length > 1 ? ` +${list.length - 1}` : ''));
    availStrip.replaceChildren(copy);
    const nextOpen = (data.suggestedDays || []).find(s => s.date > startDate) || (data.suggestedDays || [])[0];
    if (nextOpen && nextOpen.date !== startDate) {
     availStrip.append(icoBtn(`Use ${fmtShortDate(nextOpen.date)}`, 'pl-avail-jump', () => {
      const span = diffDays(startDate, endDate);
      startDate = nextOpen.date;
      endDate = span > 0 ? addDays(startDate, span) : startDate;
      persistDraft();
      renderEditor();
     }, {trail:ICONS.arrowR}));
    }
   } catch { availStrip.hidden = true; }
  }

  /* Unified When Card (Date + Time Range — 1 tap each!) */
  function buildWhenCard() {
   const card = mk('div', 'pl-when-card');
   const dateBtn = btn('', 'pl-when-row', () => {
    openDatePicker({
     value:startDate, endValue:endDate, title:'Choose date', allowRange:true, showAvailability:true,
     onSelectRange:(s, e) => { startDate = s; endDate = e || s; persistDraft(); renderEditor(); },
     onSelect:s => { startDate = s; if (endDate < s) endDate = s; persistDraft(); renderEditor(); }
    });
   });
   const dateText = endDate > startDate ? `${fmtMedDate(startDate)} – ${fmtMedDate(endDate)}` : fmtLongDate(startDate);
   const spanDays = diffDays(startDate, endDate) + 1;
   dateBtn.append(svgEl(ICONS.cal), mk('span', 'pl-when-val', dateText), mk('span', 'pl-when-meta', spanDays > 1 ? `${spanDays} days` : '1 day'));
   card.append(dateBtn);

   const timeBtn = btn('', 'pl-when-row', () => {
    if (allDay) { allDay = false; persistDraft(); }
    openTimeRangePicker({
     startTime, endTime, title:'Set time',
     onSelect:(s, e) => { startTime = s; endTime = e; allDay = false; persistDraft(); renderEditor(); }
    });
   });
   const dur = durationMins(startTime, endTime);
   timeBtn.append(
    svgEl(ICONS.clock),
    mk('span', 'pl-when-val', allDay ? 'All day' : `${fmtTime(startTime)} – ${fmtTime(endTime)}`),
    mk('span', 'pl-when-meta', allDay ? 'Tap for time' : (dur ? fmtDur(dur) : ''))
   );
   card.append(timeBtn);
   return card;
  }

  /* Collapsible More Options (Category, Color, Repeat, Reminders, Notes) */
  function buildMoreDisclosure(includeLocation = false) {
   const extras = mk('details', 'pl-disclosure');
   extras.open = Boolean(editing && recFreqVal !== 'none');
   const catLbl = CATEGORIES.find(([k]) => k === category)?.[1] || 'Event';
   const recLbl = recFreqVal === 'none' ? 'Once' : recFreqVal[0].toUpperCase() + recFreqVal.slice(1);
   const remLbl = remSet.size ? `${remSet.size} reminder${remSet.size === 1 ? '' : 's'}` : 'No reminder';
   const exSum = mk('summary');
   const exHint = mk('small', '', `${catLbl} · ${recLbl} · ${remLbl}`);
   exSum.append(mk('span', '', 'More options'), exHint);
   const exBody = mk('div', 'pl-disclosure-body');

   if (includeLocation) {
    locIn.placeholder = 'Location (optional)';
    exBody.append(field('Location', locIn));
   }

   const catChips = mk('div', 'pl-chips');
   for (const [k, lbl] of CATEGORIES) {
    const b = btn(lbl, 'pl-chip', () => { category = k; categoryTouched = true; persistDraft(); renderEditor(); });
    b.setAttribute('aria-pressed', String(category === k)); catChips.append(b);
   }
   const swatchRow = mk('div', 'pl-swatches');
   for (const sw of SWATCHES) {
    const b = btn('', 'pl-swatch', () => { color = sw; colorTouched = true; persistDraft(); renderEditor(); });
    b.style.setProperty('--sw-c', colorVar(sw));
    b.setAttribute('aria-label', sw); b.setAttribute('aria-pressed', String(color === sw)); swatchRow.append(b);
   }
   const recFreqChips = mk('div', 'pl-chips');
   for (const [k, lbl] of [['none','Once'],['daily','Daily'],['weekly','Weekly'],['monthly','Monthly'],['yearly','Yearly']]) {
    const b = btn(lbl, 'pl-chip', () => { recFreqVal = k; persistDraft(); renderEditor(); });
    b.setAttribute('aria-pressed', String(recFreqVal === k)); recFreqChips.append(b);
   }
   const remChips = mk('div', 'pl-chips');
   for (const [mins, lbl] of REMINDER_PRESETS) {
    const b = btn(lbl, 'pl-chip', () => { if (remSet.has(mins)) remSet.delete(mins); else remSet.add(mins); persistDraft(); renderEditor(); });
    b.setAttribute('aria-pressed', String(remSet.has(mins))); remChips.append(b);
   }
   exBody.append(field('Category', catChips), field('Color', swatchRow), field('Repeats', recFreqChips));
   if (recFreqVal === 'weekly') {
    const daysWrap = mk('div', 'pl-chips');
    DAY_NAMES.forEach((dn, idx) => {
     const b = btn(dn, 'pl-chip', () => { if (recDaysSet.has(idx)) recDaysSet.delete(idx); else recDaysSet.add(idx); persistDraft(); renderEditor(); });
     b.setAttribute('aria-pressed', String(recDaysSet.has(idx))); daysWrap.append(b);
    });
    exBody.append(field('On days', daysWrap));
   }
   if (recFreqVal !== 'none') {
    const recUntilCtrl = createDateTrigger({value:recUntilVal, title:'Repeat until', placeholder:'Forever', optional:true, minDate:startDate, onChange:v => { recUntilVal = v; persistDraft(); }});
    exBody.append(field('Repeat until', recUntilCtrl.el));
   }
   exBody.append(field('Reminders', remChips), field('Notes', descIn));
   extras.append(exSum, exBody);
   return extras;
  }

  function nextDefaultStart(afterIdx = itinerary.length - 1) {
   for (let i = afterIdx; i >= 0; i--) {
    if (itinerary[i]?.endTime) return itinerary[i].endTime;
    if (itinerary[i]?.startTime) return minToTime(timeToMin(itinerary[i].startTime) + 45);
   }
   return startTime || '14:00';
  }
  function syncEventTimeFromItinerary() {
   const starts = itinerary.map(s => timeToMin(s.startTime)).filter(n => n !== null);
   const ends = itinerary.map(s => timeToMin(s.endTime) ?? timeToMin(s.startTime)).filter(n => n !== null);
   if (starts.length) {
    allDay = false;
    startTime = minToTime(Math.min(...starts));
    if (ends.length) endTime = minToTime(Math.max(...ends));
   }
  }
  function applyTemplate(kind) {
   const base = timeToMin(startTime) ?? 13 * 60 + 30;
   const area = locIn.value.trim();
   const members = roomMembers();
   if (kind === 'coffee') {
    itinerary = [
     ...members.slice(0, 4).map((m, idx) => ({kind:'departure', title:personLabel(m) + ' leaves home', location:'', startTime:minToTime(base + idx * 5), endTime:minToTime(base + 30), who:m, notes:'', cost:''})),
     {kind:'meetup', title:'Meet up', location:area, startTime:minToTime(base + 30), endTime:minToTime(base + 45), who:'Both', notes:'', cost:''},
     {kind:'spot', title:'Coffee or dinner together', location:area, startTime:minToTime(base + 45), endTime:minToTime(base + 165), who:'Both', notes:'', cost:''},
     {kind:'home', title:'Heading back home', location:'', startTime:minToTime(base + 165), endTime:minToTime(base + 205), who:'Both', notes:'', cost:''}
    ];
   } else if (kind === 'fullday') {
    itinerary = [
     ...members.slice(0, 4).map((m, idx) => ({kind:'departure', title:personLabel(m) + ' leaves home', location:'', startTime:minToTime(base + idx * 5), endTime:minToTime(base + 35), who:m, notes:'', cost:''})),
     {kind:'meetup', title:'Meet up together', location:area, startTime:minToTime(base + 35), endTime:minToTime(base + 50), who:'Both', notes:'', cost:''},
     {kind:'spot', title:'First spot / lunch', location:area, startTime:minToTime(base + 50), endTime:minToTime(base + 150), who:'Both', notes:'', cost:''},
     {kind:'travel', title:'Travel to next stop', location:'', startTime:minToTime(base + 150), endTime:minToTime(base + 180), who:'Both', notes:'', cost:''},
     {kind:'spot', title:'Afternoon activity / sunset', location:area, startTime:minToTime(base + 180), endTime:minToTime(base + 300), who:'Both', notes:'', cost:''},
     {kind:'home', title:'Going back home', location:'', startTime:minToTime(base + 300), endTime:minToTime(base + 345), who:'Both', notes:'', cost:''}
    ];
   } else if (kind === 'trip') {
    itinerary = [
     {kind:'departure', title:'Leave & head out together', location:'', startTime:minToTime(base), endTime:minToTime(base + 30), who:'Both', notes:'', cost:''},
     {kind:'travel', title:'Road trip / transit', location:area, startTime:minToTime(base + 30), endTime:minToTime(base + 150), who:'Both', notes:'', cost:''},
     {kind:'spot', title:'Check-in & settle in', location:area, startTime:minToTime(base + 150), endTime:minToTime(base + 210), who:'Both', notes:'', cost:''},
     {kind:'spot', title:'Explore & dinner', location:area, startTime:minToTime(base + 210), endTime:minToTime(base + 360), who:'Both', notes:'', cost:''},
     {kind:'home', title:'Return trip home', location:'', startTime:minToTime(base + 360), endTime:minToTime(base + 480), who:'Both', notes:'', cost:''}
    ];
   }
   syncEventTimeFromItinerary();
   persistDraft();
   renderEditor();
  }

  async function saveCurrentPlan(btnEl) {
   if (!titleIn.value.trim()) {
    errNote.textContent = 'Enter a title first.';
    if (isDatePlan && step !== 0) { step = 0; renderEditor(); }
    titleIn.focus();
    return;
   }
   btnEl.disabled = true; errNote.textContent = '';
   try {
    const res = await apiCall('event', {
     id:initial.id, title:titleIn.value.trim(), description:descIn.value.trim(), location:locIn.value.trim(),
     startDate, endDate:endDate || startDate, allDay, startTime, endTime,
     timeZone:initial.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
     owner, color, category, isDatePlan,
     status:isDatePlan ? statusVal : (initial.status || 'confirmed'),
     budget:budgetIn.value.trim(),
     itinerary:isDatePlan ? itinerary : [],
     proposals:isDatePlan ? itinerary.filter(s => s.kind === 'spot' || s.kind === 'meetup').map(s => s.title) : [],
     checklist:isDatePlan ? checklist : [],
     recurrence:{freq:recFreqVal, interval:Number(recIntervalVal) || 1, days:[...recDaysSet], until:recUntilVal},
     reminders:[...remSet], alarmReminder,
     linkedMessageId:initial.linkedMessageId || '', shareInChat
    });
    clearPlannerDraft();
    subDialog.close();
    selectedDate = res.event.startDate;
    await refreshData(true);
    if (alarmReminder && window.__hjCallNative) await scheduleNativeAlarmForEvent(res.event);
   } catch (err) {
    errNote.textContent = err.message;
   } finally { btnEl.disabled = false; }
  }

  function renderEditor() {
   const headingText = editing
    ? (isDatePlan ? 'Edit date plan' : 'Edit event')
    : (isDatePlan ? 'Plan a date' : 'Quick event');
   const subText = isDatePlan
    ? (step === 0 ? 'Set the date, window & destination' : step === 1 ? 'Map departures, travel, meetup & spots' : 'Prep checklist, budget & chat invite')
    : 'Individual or general calendar event';
   const {body, footer} = buildSheet(headingText, subText);
   errNote.textContent = '';

   /* ---- MODE A: FAST 1-SCREEN QUICK EVENT ---- */
   if (!isDatePlan) {
    titleIn.placeholder = 'Dentist, Work shift, Errand…';
    const durChips = mk('div', 'pl-chips');
    const curDur = allDay ? -1 : durationMins(startTime, endTime);
    for (const [mins, lbl] of [[30,'30m'],[60,'1h'],[120,'2h'],[-1,'All day']]) {
     const b = btn(lbl, 'pl-chip', () => {
      if (mins === -1) { allDay = !allDay; }
      else {
       allDay = false;
       const sM = timeToMin(startTime) ?? 600;
       endTime = minToTime(sM + mins);
      }
      persistDraft(); renderEditor();
     });
     b.setAttribute('aria-pressed', String(curDur === mins));
     durChips.append(b);
    }

    const ownerChips = mk('div', 'pl-chips');
    for (const o of ownerOptions()) {
     const b = btn(personLabel(o), 'pl-chip', () => {
      owner = o; ownerTouched = true;
      if (!colorTouched) color = defaultColorForOwner(owner);
      persistDraft(); renderEditor();
     });
     b.setAttribute('aria-pressed', String(owner === o));
     ownerChips.append(b);
    }

    const switchRow = mk('div', 'pl-row');
    switchRow.style.paddingTop = '.15rem';
    switchRow.append(
     mk('span', 'pl-item-sub', 'Planning an outing together?'),
     icoBtn('Switch to Date Plan', 'pl-mini-btn', () => {
      isDatePlan = true; step = 0;
      if (!editing) {
       statusVal = 'proposed';
       owner = 'Both';
       category = 'date';
       if (!colorTouched) color = 'rose';
       if (!shareTouched) shareInChat = true;
      }
      persistDraft(); renderEditor();
     }, {trail:ICONS.arrowR})
    );

    body.append(titleIn, buildWhenCard(), durChips, availStrip, field('Who', ownerChips), buildMoreDisclosure(true), switchRow, errNote);

    if (editing) {
     footer.append(btn('Delete', 'is-danger', async () => {
      try { await apiCall('event-delete', {id:initial.id}); subDialog.close(); await refreshData(true); }
      catch (err) { errNote.textContent = err.message; }
     }));
    }
    const saveBtn = btn(editing ? 'Save changes' : 'Save event', 'is-primary', () => saveCurrentPlan(saveBtn));
    footer.append(saveBtn);
    checkConflicts();
    return;
   }

   /* ---- MODE B: GUIDED 3-STEP DATE PLAN STUDIO ---- */
   const stepBar = mk('div', 'pl-step-bar');
   stepBar.setAttribute('role', 'tablist');
   [['When', 0], ['Timeline', 1], ['Prep', 2]].forEach(([lbl, idx]) => {
    const t = btn('', 'pl-step-tab', () => { step = idx; renderEditor(); });
    t.setAttribute('role', 'tab');
    t.setAttribute('aria-selected', String(step === idx));
    const stepText = idx === 1 && itinerary.length ? `${lbl} (${itinerary.length})` : lbl;
    t.append(mk('i', '', String(idx + 1)), stepText);
    stepBar.append(t);
   });
   body.append(stepBar);

   if (step === 0) {
    titleIn.placeholder = 'BGC Coffee & Sunset, Baguio Trip…';
    locIn.placeholder = 'Main area or destination (optional)';

    const windowChips = mk('div', 'pl-chips');
    for (const [lbl, s, e, isAll] of [
     ['Morning','09:00','12:30',false],
     ['Afternoon','13:30','18:00',false],
     ['Evening','17:30','21:30',false],
     ['Full day','09:00','21:00',true]
    ]) {
     const active = isAll ? allDay : (!allDay && startTime === s && endTime === e);
     const b = btn(lbl, 'pl-chip', () => { allDay = isAll; startTime = s; endTime = e; persistDraft(); renderEditor(); });
     b.setAttribute('aria-pressed', String(active));
     windowChips.append(b);
    }

    const stChoices = editing ? ['proposed','confirmed','completed','cancelled'] : ['proposed','confirmed'];
    const statusChips = mk('div', 'pl-chips');
    for (const st of stChoices) {
     const b = btn(st[0].toUpperCase() + st.slice(1), 'pl-chip', () => { statusVal = st; persistDraft(); renderEditor(); });
     b.setAttribute('aria-pressed', String(statusVal === st));
     statusChips.append(b);
    }

    body.append(titleIn, buildWhenCard(), windowChips, availStrip, field('Area / Destination', locIn), field('Status', statusChips));
    if (!editing) {
     const backQuick = mk('div', 'pl-row');
     backQuick.append(
      mk('span', 'pl-item-sub', 'Just a regular schedule item?'),
      btn('Quick Event', 'pl-mini-btn', () => {
       isDatePlan = false;
       if (!ownerTouched) owner = data.user || 'Both';
       if (!categoryTouched) category = 'personal';
       if (!colorTouched) color = defaultColorForOwner(owner);
       if (!shareTouched) shareInChat = false;
       persistDraft(); renderEditor();
      })
     );
     body.append(backQuick);
    }
    body.append(errNote);

    if (editing) {
     footer.append(btn('Delete', 'is-danger', async () => {
      try { await apiCall('event-delete', {id:initial.id}); subDialog.close(); await refreshData(true); }
      catch (err) { errNote.textContent = err.message; }
     }));
     const quickSave = btn('Save', 'is-ghost', () => saveCurrentPlan(quickSave));
     footer.append(quickSave);
    }
    footer.append(icoBtn('Next: Timeline', 'is-primary', () => { step = 1; renderEditor(); }, {trail:ICONS.arrowR}));
    checkConflicts();
    return;
   }

   if (step === 1) {
    /* Dedicated Full-Space Timed Itinerary Studio */
    if (!itinerary.length) {
     body.append(mk('div', 'pl-item-sub', 'Pick a starting outline or add stops one by one.'));
     const templates = mk('div', 'pl-chips');
     for (const [k, lbl, iconDef] of [
      ['coffee','Coffee / Dinner', STOP_KINDS.spot.icon],
      ['fullday','Full Day Out', ICONS.cal],
      ['trip','Overnight Trip', ICONS.presetTrip]
     ]) {
      templates.append(icoBtn(lbl, 'pl-chip', () => applyTemplate(k), {lead:iconDef}));
     }
     const depBtn = icoBtn('Set converging departures', 'pl-pill-btn', () => {
      openDeparturesHelper({
       defaultMeetup:startTime || '14:00', defaultSpot:locIn.value.trim(),
       onBuild:(stops, spot) => {
        if (spot && !locIn.value.trim()) locIn.value = spot;
        itinerary = stops;
        syncEventTimeFromItinerary();
        persistDraft(); renderEditor();
       }
      });
     }, {lead:ICONS.departSync});
     body.append(field('Quick starter outlines', templates), depBtn);
    } else {
     const st = itineraryStats(itinerary);
     const bits = [`${st.count} ${st.count === 1 ? 'stop' : 'stops'}`];
     if (st.travelMins) bits.push(fmtDur(st.travelMins) + ' travel');
     if (st.spotMins) bits.push(fmtDur(st.spotMins) + ' spots');
     const sumBar = mk('div', 'pl-tl-summary');
     const sumTools = mk('div', 'pl-actions'); sumTools.style.paddingTop = '0';
     const outOfOrder = itinerary.some((s, i) => i > 0 && timeToMin(s.startTime) !== null && timeToMin(itinerary[i - 1].startTime) !== null && timeToMin(s.startTime) < timeToMin(itinerary[i - 1].startTime));
     if (outOfOrder) {
      sumTools.append(btn('Sort', 'pl-mini-btn', () => {
       itinerary.sort((a, b) => (timeToMin(a.startTime) ?? 9999) - (timeToMin(b.startTime) ?? 9999));
       persistDraft(); renderEditor();
      }));
     }
     sumTools.append(icoBtn('Departures', 'pl-mini-btn', () => {
      openDeparturesHelper({
       defaultMeetup:itinerary[0]?.startTime || startTime || '14:00', defaultSpot:locIn.value.trim(),
       onBuild:(stops, spot) => {
        if (spot && !locIn.value.trim()) locIn.value = spot;
        itinerary = [...stops, ...itinerary.filter(x => x.kind !== 'departure' && x.kind !== 'meetup')];
        syncEventTimeFromItinerary();
        persistDraft(); renderEditor();
       }
      });
     }, {lead:ICONS.departSync}));
     sumBar.append(mk('span', '', bits.join(' · ')), sumTools);
     body.append(sumBar);

     if (pendingShift && pendingShift.fromIndex < itinerary.length - 1 && pendingShift.deltaMins !== 0) {
      const countFollowing = itinerary.length - 1 - pendingShift.fromIndex;
      const sign = pendingShift.deltaMins > 0 ? '+' : '−';
      const shiftBar = mk('div', 'pl-shift-bar');
      shiftBar.append(mk('span', '', `Shift ${countFollowing} following ${countFollowing === 1 ? 'stop' : 'stops'} by ${sign}${fmtDur(Math.abs(pendingShift.deltaMins))}?`));
      const sActs = mk('div', 'pl-actions'); sActs.style.paddingTop = '0';
      sActs.append(
       btn('Shift', 'pl-mini-btn is-primary', () => {
        const {fromIndex, deltaMins} = pendingShift;
        for (let i = fromIndex + 1; i < itinerary.length; i++) {
         const sM = timeToMin(itinerary[i].startTime), eM = timeToMin(itinerary[i].endTime);
         if (sM !== null) itinerary[i].startTime = minToTime(sM + deltaMins);
         if (eM !== null) itinerary[i].endTime = minToTime(eM + deltaMins);
        }
        pendingShift = null;
        syncEventTimeFromItinerary();
        persistDraft(); renderEditor();
       }),
       btn('Keep', 'pl-mini-btn', () => { pendingShift = null; renderEditor(); })
      );
      shiftBar.append(sActs);
      body.append(shiftBar);
     }

     const overlaps = findItineraryOverlaps(itinerary);
     if (overlaps.length) {
      const warn = mk('div', 'pl-conflict-box');
      warn.append(mk('strong', '', 'Time overlap'), ...overlaps.map(w => mk('span', '', '• ' + w)));
      body.append(warn);
     }

     const handleUpdatedStop = (idx, updated) => {
      const prevEnd = timeToMin(itinerary[idx]?.endTime);
      const nextEnd = timeToMin(updated.endTime);
      itinerary[idx] = updated;
      if (prevEnd !== null && nextEnd !== null && nextEnd !== prevEnd && idx < itinerary.length - 1) {
       pendingShift = {fromIndex:idx, deltaMins:nextEnd - prevEnd};
      }
      syncEventTimeFromItinerary();
      persistDraft(); renderEditor();
     };

     body.append(renderTimeline(itinerary, {
      editable:true,
      onEdit:idx => openStopEditor({
       initial:itinerary[idx], defaultStart:nextDefaultStart(idx - 1),
       onSave:updated => handleUpdatedStop(idx, updated)
      }),
      onQuickTime:idx => {
       const cur = itinerary[idx];
       openTimeRangePicker({
        startTime:cur.startTime || startTime,
        endTime:cur.endTime || minToTime((timeToMin(cur.startTime || startTime) ?? 840) + 45),
        title:cur.title,
        onSelect:(s, e) => handleUpdatedStop(idx, {...cur, startTime:s, endTime:e})
       });
      },
      onInsertAfter:idx => openStopEditor({
       initial:{kind:'travel', who:'Both'}, defaultStart:nextDefaultStart(idx),
       onSave:added => {
        itinerary.splice(idx + 1, 0, added);
        syncEventTimeFromItinerary();
        persistDraft(); renderEditor();
       }
      }),
      onMove:(idx, delta) => {
       const to = idx + delta;
       if (to < 0 || to >= itinerary.length) return;
       [itinerary[idx], itinerary[to]] = [itinerary[to], itinerary[idx]];
       pendingShift = null;
       persistDraft(); renderEditor();
      },
      onDelete:idx => {
       itinerary.splice(idx, 1);
       pendingShift = null;
       syncEventTimeFromItinerary();
       persistDraft(); renderEditor();
      }
     }));
    }

    const addStopBar = mk('div', 'pl-chips');
    for (const k of STOP_ORDER) {
     const meta = STOP_KINDS[k];
     const ab = icoBtn(meta.short, 'pl-chip', () => {
      openStopEditor({
       initial:{kind:k, who:'Both'}, defaultStart:nextDefaultStart(),
       onSave:added => { itinerary.push(added); syncEventTimeFromItinerary(); persistDraft(); renderEditor(); }
      });
     }, {lead:meta.icon});
     addStopBar.append(ab);
    }
    body.append(field('Add a stop', addStopBar), errNote);

    footer.append(
     icoBtn('Back', 'is-ghost', () => { step = 0; renderEditor(); }, {lead:ICONS.arrowL}),
     icoBtn('Next: Prep', 'is-primary', () => { step = 2; renderEditor(); }, {trail:ICONS.arrowR})
    );
    return;
   }

   /* Step 2 — Prep Checklist, Auto-Summed Budget & Chat Invite Preview */
   const costSum = sumItineraryCosts(itinerary);
   const budWrap = mk('div', 'pl-field');
   const budHead = mk('div', 'pl-group-head');
   budHead.append(mk('strong', '', 'Estimated budget'));
   if (costSum) {
    budHead.append(btn(`Use stops total (${costSum.formatted})`, 'pl-mini-btn', () => {
     budgetIn.value = costSum.formatted; persistDraft(); renderEditor();
    }));
   }
   budWrap.append(budHead, budgetIn);
   body.append(budWrap);

   const chkWrap = mk('div', 'pl-group');
   chkWrap.append(mk('div', 'pl-group-head').appendChild(mk('strong', '', 'Shared prep checklist')).parentNode);
   const chkIn = mk('input'); chkIn.type = 'text'; chkIn.placeholder = 'Add item to bring…';
   const addChk = textVal => {
    const v = (textVal ?? chkIn.value).trim();
    if (!v || checklist.some(c => c.text.toLowerCase() === v.toLowerCase())) return;
    checklist.push({text:v, done:false});
    if (textVal === undefined) chkIn.value = '';
    persistDraft(); renderEditor();
   };
   chkIn.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addChk(); } };
   const chkAdd = mk('div', 'pl-list-add');
   chkAdd.append(chkIn, btn('Add', '', () => addChk()));
   chkWrap.append(chkAdd);

   if (checklist.length) {
    const chkList = mk('div', 'pl-chips');
    checklist.forEach((c, idx) => {
     chkList.append(icoBtn(c.text, 'pl-chip', () => { checklist.splice(idx, 1); persistDraft(); renderEditor(); }, {lead:c.done ? ICONS.checkMini : null, trail:ICONS.close}));
    });
    chkWrap.append(chkList);
   }
   const staples = ['Umbrella','Powerbank','Camera','Tickets','Extra clothes','Water']
    .filter(s => !checklist.some(c => c.text.toLowerCase() === s.toLowerCase()));
   if (staples.length) {
    const stapleBar = mk('div', 'pl-chips');
    for (const s of staples) stapleBar.append(icoBtn(s, 'pl-chip', () => addChk(s), {lead:ICONS.plusBare}));
    chkWrap.append(stapleBar);
   }
   body.append(chkWrap, buildMoreDisclosure(false));

   if (window.__hjCallNative) {
    const alarmRow = mk('label', 'pl-toggle-row');
    const alarmCb = mk('input'); alarmCb.type = 'checkbox'; alarmCb.checked = alarmReminder;
    alarmCb.onchange = () => { alarmReminder = alarmCb.checked; persistDraft(); };
    alarmRow.append(mk('span', '', 'Set Android alarm reminder'), alarmCb);
    body.append(alarmRow);
   }
   const shareRow = mk('label', 'pl-toggle-row');
   const shareCb = mk('input'); shareCb.type = 'checkbox'; shareCb.checked = shareInChat;
   shareCb.onchange = () => { shareInChat = shareCb.checked; shareTouched = true; persistDraft(); renderEditor(); };
   shareRow.append(mk('span', '', 'Share interactive card in Chat'), shareCb);
   body.append(shareRow);

   if (shareInChat) {
    const prevCard = mk('div', 'pl-card-preview');
    const whenTxt = fmtMedDate(startDate) + (allDay ? ' · All day' : ` · ${fmtTime(startTime)} – ${fmtTime(endTime)}`);
    const metaBits = [locIn.value.trim(), itinerary.length ? `${itinerary.length} stops` : '', budgetIn.value.trim()].filter(Boolean);
    prevCard.append(
     mk('small', '', 'Chat invite preview · ' + statusVal),
     mk('strong', '', titleIn.value.trim() || 'Untitled Date Plan'),
     mk('span', '', whenTxt + (metaBits.length ? ' · ' + metaBits.join(' · ') : ''))
    );
    body.append(prevCard);
   }
   body.append(errNote);

   footer.append(icoBtn('Timeline', 'is-ghost', () => { step = 1; renderEditor(); }, {lead:ICONS.arrowL}));
   const finalLabel = editing ? 'Save changes' : (shareInChat ? 'Propose & Share' : 'Save date plan');
   const saveBtn = btn(finalLabel, 'is-primary', () => saveCurrentPlan(saveBtn));
   footer.append(saveBtn);
  }

  renderEditor();
  if (!subDialog.open) subDialog.showModal();
  if (!editing && !initial.title) requestAnimationFrame(() => titleIn.focus());
 }

 /* =========================================================================
    MILESTONE, TASK, AVAILABILITY, BUCKET, MEMORY & PREFS SHEETS (Custom Pickers)
    ========================================================================= */
 function openMilestoneEditor(initial = {}) {
  const editing = Boolean(initial.id);
  const {body, footer} = buildSheet(editing ? 'Edit countdown' : 'New important date', 'Automatic live countdowns');
  const titleIn = mk('input'); titleIn.type = 'text'; titleIn.maxLength = 90; titleIn.placeholder = 'Our Anniversary, Monthsary, Japan Trip…'; titleIn.value = initial.title || '';
  const dateCtrl = createDateTrigger({value:initial.date || todayStr(), title:'Milestone date'});
  let kindVal = initial.kind || 'anniversary';
  let recVal = initial.recurring || (kindVal === 'monthsary' ? 'monthly' : kindVal === 'vacation' ? 'none' : 'yearly');
  const kindChips = mk('div', 'pl-chips');
  const recChips = mk('div', 'pl-chips');
  const paintRec = () => recChips.replaceChildren(...[['yearly','Every year'],['monthly','Every month'],['none','One-time']].map(([k, lbl]) => {
   const b = btn(lbl, 'pl-chip', () => { recVal = k; paintRec(); });
   b.setAttribute('aria-pressed', String(recVal === k)); return b;
  }));
  const paintKind = () => kindChips.replaceChildren(...[
   ['anniversary','Anniversary'],['monthsary','Monthsary'],['birthday','Birthday'],['vacation','Trip'],['custom','Custom']
  ].map(([k, lbl]) => {
   const b = btn(lbl, 'pl-chip', () => {
    kindVal = k;
    if (!editing) { recVal = k === 'monthsary' ? 'monthly' : k === 'vacation' ? 'none' : 'yearly'; paintRec(); }
    paintKind();
   });
   b.setAttribute('aria-pressed', String(kindVal === k)); return b;
  }));
  paintKind(); paintRec();
  let color = initial.color || 'rose';
  const swRow = mk('div', 'pl-swatches');
  const paintSw = () => swRow.replaceChildren(...SWATCHES.map(sw => {
   const b = btn('', 'pl-swatch', () => { color = sw; paintSw(); });
   b.style.setProperty('--sw-c', colorVar(sw)); b.setAttribute('aria-pressed', String(color === sw)); return b;
  }));
  paintSw();
  const noteIn = mk('input'); noteIn.type = 'text'; noteIn.maxLength = 240; noteIn.placeholder = 'Optional sweet note…'; noteIn.value = initial.note || '';
  const errNote = mk('p', 'pl-status-bar');
  body.append(field('Title', titleIn), field('Date', dateCtrl.el), field('Type', kindChips), field('Repeats', recChips), field('Color', swRow), field('Note', noteIn), errNote);
  if (editing) {
   footer.append(btn('Delete', 'is-danger', async () => {
    try { await apiCall('milestone-delete', {id:initial.id}); subDialog.close(); await refreshData(true); }
    catch (e) { errNote.textContent = e.message; }
   }));
  }
  const save = btn('Save countdown', 'is-primary', async () => {
   if (!titleIn.value.trim()) { errNote.textContent = 'Enter a title.'; return; }
   save.disabled = true;
   try {
    await apiCall('milestone', {id:initial.id, title:titleIn.value.trim(), date:dateCtrl.value, kind:kindVal, recurring:recVal, color, note:noteIn.value.trim()});
    subDialog.close(); await refreshData(true);
   } catch (e) { errNote.textContent = e.message; } finally { save.disabled = false; }
  });
  footer.append(save);
  subDialog.showModal();
 }

 function openTaskEditor(initial = {}) {
  const editing = Boolean(initial.id);
  const {body, footer} = buildSheet(editing ? 'Edit task' : 'New to-do', 'Shared or personal task with subtasks');
  const titleIn = mk('input'); titleIn.type = 'text'; titleIn.maxLength = 140; titleIn.placeholder = 'Book hotel, buy flowers, pack snacks…'; titleIn.value = initial.title || '';
  const notesIn = mk('textarea'); notesIn.maxLength = 600; notesIn.placeholder = 'Extra notes…'; notesIn.value = initial.notes || '';
  const dueDateCtrl = createDateTrigger({value:initial.dueDate || '', title:'Deadline date', placeholder:'No deadline', optional:true});
  const dueTimeCtrl = createTimeTrigger({value:initial.dueTime || '', title:'Deadline time', placeholder:'Optional', optional:true});
  let assignee = initial.assignee || 'Both';
  const asChips = mk('div', 'pl-chips');
  const paintAs = () => asChips.replaceChildren(...ownerOptions().map(o => {
   const b = btn(personLabel(o), 'pl-chip', () => { assignee = o; paintAs(); });
   b.setAttribute('aria-pressed', String(assignee === o)); return b;
  }));
  paintAs();
  let priority = initial.priority || 'medium';
  const prChips = mk('div', 'pl-chips');
  const paintPr = () => prChips.replaceChildren(...['low','medium','high'].map(p => {
   const b = btn(p[0].toUpperCase() + p.slice(1), 'pl-chip', () => { priority = p; paintPr(); });
   b.setAttribute('aria-pressed', String(priority === p)); return b;
  }));
  paintPr();
  let subtasks = Array.isArray(initial.subtasks) ? initial.subtasks.map(s => ({...s})) : [];
  const subList = mk('div', 'pl-chips');
  const paintSubs = () => subList.replaceChildren(...subtasks.map((s, idx) =>
   icoBtn(s.text, 'pl-chip', () => { subtasks.splice(idx, 1); paintSubs(); }, {lead:s.done ? ICONS.checkMini : null, trail:ICONS.close})
  ));
  paintSubs();
  const subIn = mk('input'); subIn.type = 'text'; subIn.placeholder = 'Add subtask…';
  const addSub = () => { const v = subIn.value.trim(); if (v) { subtasks.push({text:v, done:false}); subIn.value = ''; paintSubs(); } };
  subIn.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addSub(); } };
  const subAdd = mk('div', 'pl-list-add');
  subAdd.append(subIn, btn('Add', '', addSub));
  const errNote = mk('p', 'pl-status-bar');
  const dueRow = mk('div', 'pl-grid2'); dueRow.append(field('Deadline date', dueDateCtrl.el), field('Time', dueTimeCtrl.el));
  body.append(field('Task', titleIn), field('Assign to', asChips), field('Priority', prChips), dueRow, field('Subtasks', subAdd), subList, field('Notes', notesIn), errNote);
  if (editing) {
   footer.append(btn('Delete', 'is-danger', async () => {
    try { await apiCall('task-delete', {id:initial.id}); subDialog.close(); await refreshData(true); }
    catch (e) { errNote.textContent = e.message; }
   }));
  }
  const save = btn('Save task', 'is-primary', async () => {
   if (!titleIn.value.trim()) { errNote.textContent = 'Enter a task title.'; return; }
   save.disabled = true;
   try {
    await apiCall('task', {id:initial.id, title:titleIn.value.trim(), notes:notesIn.value.trim(), assignee, dueDate:dueDateCtrl.value, dueTime:dueTimeCtrl.value, priority, subtasks});
    subDialog.close(); await refreshData(true);
   } catch (e) { errNote.textContent = e.message; } finally { save.disabled = false; }
  });
  footer.append(save);
  subDialog.showModal();
 }

 function openAvailabilityEditor(initial = {}) {
  const editing = Boolean(initial.id);
  const isOwn = !editing || initial.user === data.user;
  if (!isOwn) {
   const when = initial.recurring
    ? (initial.days || []).map(d => DAY_NAMES[d]).join(', ')
    : (initial.startDate === (initial.endDate || initial.startDate) ? fmtLongDate(initial.startDate) : fmtShortDate(initial.startDate) + ' – ' + fmtShortDate(initial.endDate));
   const timeText = initial.allDay ? 'All day' : (fmtTime(initial.startTime) + ' – ' + fmtTime(initial.endTime));
   const {body, footer} = buildSheet(personLabel(initial.user) + '’s schedule', when + ' · ' + timeText);
   const card = mk('div', 'pl-card');
   card.append(
    mk('div', 'pl-item-title', initial.label || initial.status),
    mk('div', 'pl-item-sub', 'Status: ' + initial.status)
   );
   const errNote = mk('p', 'pl-status-bar');
   body.append(card, errNote);
   footer.append(btn('Remove', 'is-danger', async () => {
    try { await apiCall('availability-delete', {id:initial.id}); subDialog.close(); await refreshData(true); }
    catch (e) { errNote.textContent = e.message; }
   }), btn('Done', 'is-primary', () => subDialog.close()));
   subDialog.showModal();
   return;
  }

  const {body, footer} = buildSheet(editing ? 'Edit schedule' : 'Mark your schedule', 'Finds overlapping free days & warns about conflicts');
  let status = initial.status || 'busy';
  const stChips = mk('div', 'pl-chips');
  const paintSt = () => stChips.replaceChildren(...[['available','Available'],['busy','Busy'],['tentative','Tentative']].map(([k, lbl]) => {
   const b = btn(lbl, 'pl-chip', () => { status = k; paintSt(); });
   b.setAttribute('aria-pressed', String(status === k)); return b;
  }));
  paintSt();
  const labelIn = mk('input'); labelIn.type = 'text'; labelIn.maxLength = 80; labelIn.placeholder = 'Work, Class, Rest day, Free evening…'; labelIn.value = initial.label || '';
  const recRow = mk('label', 'pl-toggle-row');
  const recCb = mk('input'); recCb.type = 'checkbox'; recCb.checked = Boolean(initial.recurring);
  recRow.append(mk('span', '', 'Recurring weekly work / school schedule'), recCb);
  const daySet = new Set(initial.days || [1,2,3,4,5]);
  const dayChips = mk('div', 'pl-chips');
  const paintDays = () => dayChips.replaceChildren(...DAY_NAMES.map((dn, idx) => {
   const b = btn(dn, 'pl-chip', () => { if (daySet.has(idx)) daySet.delete(idx); else daySet.add(idx); paintDays(); });
   b.setAttribute('aria-pressed', String(daySet.has(idx))); return b;
  }));
  paintDays();
  let startDate = initial.startDate || selectedDate;
  let endDate = initial.endDate && initial.endDate >= startDate ? initial.endDate : startDate;
  const dateTrigger = btn('', 'pl-pick-btn', () => openDatePicker({
   value:startDate, endValue:endDate, allowRange:true, title:'Choose date or range',
   onSelectRange:(s, e) => { startDate = s; endDate = e || s; paintDateTrigger(); }
  }));
  const dateLabel = mk('span', '');
  const paintDateTrigger = () => {
   dateLabel.textContent = endDate > startDate ? fmtShortDate(startDate) + ' – ' + fmtShortDate(endDate) : fmtLongDate(startDate);
  };
  dateTrigger.append(dateLabel, svgEl(ICONS.cal));
  paintDateTrigger();
  const dateField = field('Date', dateTrigger);

  const allDayRow = mk('label', 'pl-toggle-row');
  const allDayCb = mk('input'); allDayCb.type = 'checkbox'; allDayCb.checked = Boolean(initial.allDay);
  allDayRow.append(mk('span', '', 'All day'), allDayCb);
  let startTime = initial.startTime || '09:00';
  let endTime = initial.endTime || '17:00';
  const timeTrigger = btn('', 'pl-pick-btn', () => openTimeRangePicker({
   startTime, endTime, title:'Schedule hours',
   onSelect:(s, e) => { startTime = s; endTime = e; paintTimeTrigger(); }
  }));
  const timeLabel = mk('span', '');
  const paintTimeTrigger = () => { timeLabel.textContent = fmtTime(startTime) + ' – ' + fmtTime(endTime); };
  timeTrigger.append(timeLabel, svgEl(ICONS.clock));
  paintTimeTrigger();
  const timeField = field('Hours', timeTrigger);

  const syncMode = () => { dayChips.hidden = !recCb.checked; dateField.hidden = recCb.checked; timeField.hidden = allDayCb.checked; };
  recCb.onchange = syncMode; allDayCb.onchange = syncMode; syncMode();
  const errNote = mk('p', 'pl-status-bar');
  body.append(field('Status', stChips), field('Label', labelIn), recRow, dayChips, dateField, allDayRow, timeField, errNote);
  if (editing) {
   footer.append(btn('Delete', 'is-danger', async () => {
    try { await apiCall('availability-delete', {id:initial.id}); subDialog.close(); await refreshData(true); }
    catch (e) { errNote.textContent = e.message; }
   }));
  }
  const save = btn('Save schedule', 'is-primary', async () => {
   save.disabled = true;
   try {
    await apiCall('availability', {id:initial.id, status, label:labelIn.value.trim(), recurring:recCb.checked, days:[...daySet], startDate, endDate:endDate || startDate, allDay:allDayCb.checked, startTime, endTime});
    subDialog.close(); await refreshData(true);
   } catch (e) { errNote.textContent = e.message; } finally { save.disabled = false; }
  });
  footer.append(save);
  subDialog.showModal();
 }

 function openBucketEditor(initial = {}) {
  const editing = Boolean(initial.id);
  const {body, footer} = buildSheet(editing ? 'Edit dream' : 'New bucket list dream', 'Places, activities & goals together');
  const titleIn = mk('input'); titleIn.type = 'text'; titleIn.maxLength = 140; titleIn.placeholder = 'Watch sunrise in Baguio, pottery class…'; titleIn.value = initial.title || '';
  let cat = initial.category || 'places';
  const bucketCatIcons = {places:ICONS.catPlaces, activities:ICONS.catActivities, food:ICONS.catFood, travel:ICONS.catTravel, goals:ICONS.catGoals};
  const chips = mk('div', 'pl-chips');
  const paint = () => chips.replaceChildren(...BUCKET_CATS.map(([k, lbl]) => {
   const b = icoBtn(lbl, 'pl-chip', () => { cat = k; paint(); }, {lead:bucketCatIcons[k] || ICONS.spark});
   b.setAttribute('aria-pressed', String(cat === k)); return b;
  }));
  paint();
  const locIn = mk('input'); locIn.type = 'text'; locIn.maxLength = 140; locIn.placeholder = 'Where?'; locIn.value = initial.location || '';
  const budIn = mk('input'); budIn.type = 'text'; budIn.maxLength = 60; budIn.placeholder = 'Estimated budget (optional)'; budIn.value = initial.estimatedBudget || '';
  const noteIn = mk('textarea'); noteIn.maxLength = 600; noteIn.placeholder = 'Why we want to do this…'; noteIn.value = initial.notes || '';
  const errNote = mk('p', 'pl-status-bar');
  body.append(field('Idea / Goal', titleIn), field('Category', chips), field('Location', locIn), field('Estimated budget', budIn), field('Notes', noteIn), errNote);
  if (editing) {
   footer.append(btn('Delete', 'is-danger', async () => {
    try { await apiCall('bucket-delete', {id:initial.id}); subDialog.close(); await refreshData(true); }
    catch (e) { errNote.textContent = e.message; }
   }));
  }
  const save = btn('Save dream', 'is-primary', async () => {
   if (!titleIn.value.trim()) { errNote.textContent = 'Enter a bucket list idea.'; return; }
   save.disabled = true;
   try {
    await apiCall('bucket', {id:initial.id, title:titleIn.value.trim(), category:cat, location:locIn.value.trim(), estimatedBudget:budIn.value.trim(), notes:noteIn.value.trim()});
    subDialog.close(); await refreshData(true);
   } catch (e) { errNote.textContent = e.message; } finally { save.disabled = false; }
  });
  footer.append(save);
  subDialog.showModal();
 }

 function openBucketScheduleSheet(item) {
  const {body, footer} = buildSheet('Schedule “' + item.title + '”', 'Turns into a Date Plan you can build an itinerary for');
  const dateCtrl = createDateTrigger({value:selectedDate, title:'Pick date'});
  const timeCtrl = createTimeTrigger({value:'15:00', title:'Start time'});
  const errNote = mk('p', 'pl-status-bar');
  const r = mk('div', 'pl-grid2'); r.append(field('Date', dateCtrl.el), field('Start time', timeCtrl.el));
  body.append(r, errNote);
  const save = btn('Add to Date Plans', 'is-primary', async () => {
   save.disabled = true;
   try {
    const res = await apiCall('bucket-convert', {id:item.id, startDate:dateCtrl.value, startTime:timeCtrl.value});
    subDialog.close(); activeTab = 'plans'; await refreshData(true);
    if (res.event) openEventDetail(res.event);
   } catch (e) { errNote.textContent = e.message; } finally { save.disabled = false; }
  });
  footer.append(save);
  subDialog.showModal();
 }

 function openMemoryNoteSheet(ev) {
  const {body, footer} = buildSheet(ev.title, fmtLongDate(ev.startDate) + (ev.location ? ' · ' + ev.location : ''));
  const noteIn = mk('textarea'); noteIn.maxLength = 1500; noteIn.placeholder = 'Write your favorite moment from this day…'; noteIn.value = ev.memoryNote || '';
  const picker = mk('input'); picker.type = 'file'; picker.accept = 'image/jpeg,image/png,image/webp'; picker.hidden = true;
  const photoStatus = mk('span', 'pl-item-sub', ev.memoryPhotos?.length ? `${ev.memoryPhotos.length} photo${ev.memoryPhotos.length === 1 ? '' : 's'} attached` : 'No photos attached yet');
  const addPhotoB = icoBtn('Add photo', 'pl-mini-btn', () => picker.click(), {lead:ICONS.photo});
  const photoRow = mk('div', 'pl-row');
  photoRow.append(photoStatus, addPhotoB, picker);
  const errNote = mk('p', 'pl-status-bar');
  picker.onchange = async () => {
   const file = picker.files?.[0]; picker.value = '';
   if (!file) return;
   addPhotoB.disabled = true;
   addPhotoB.textContent = 'Adding…';
   try {
    const prepared = await compressPhoto(file);
    await apiCall('event-photo', {id:ev.id, type:'image/jpeg', name:file.name || 'memory.jpg', data:prepared.base64});
    await refreshData(true);
    const updated = (data.events || []).find(e => e.id === ev.id);
    const cnt = updated?.memoryPhotos?.length || 1;
    photoStatus.textContent = `${cnt} photo${cnt === 1 ? '' : 's'} attached`;
   } catch (err) { errNote.textContent = err.message; }
   finally { addPhotoB.disabled = false; addPhotoB.replaceChildren(svgEl(ICONS.photo), document.createTextNode('Add photo')); }
  };

  body.append(field('Personal note', noteIn), field('Photos', photoRow));
  let markDoneCb = null;
  if (ev.status !== 'completed') {
   const doneRow = mk('label', 'pl-toggle-row');
   markDoneCb = mk('input'); markDoneCb.type = 'checkbox'; markDoneCb.checked = true;
   doneRow.append(mk('span', '', 'Mark this date as completed'), markDoneCb);
   body.append(doneRow);
  }
  body.append(errNote);
  const save = btn('Save memory', 'is-primary', async () => {
   save.disabled = true;
   try {
    await apiCall('event-memory', {id:ev.id, memoryNote:noteIn.value.trim()});
    if (markDoneCb && markDoneCb.checked) await apiCall('event-status', {id:ev.id, status:'completed'});
    subDialog.close(); await refreshData(true);
   } catch (e) { errNote.textContent = e.message; } finally { save.disabled = false; }
  });
  footer.append(save);
  subDialog.showModal();
 }

 /* =========================================================================
    GOOGLE CALENDAR INTEGRATION (Native Android Insert, Web Template, Live Feed & ICS Import)
    ========================================================================= */
 const GCAL_DAYS = ['SU','MO','TU','WE','TH','FR','SA'];
 function buildEventDetailsText(ev) {
  const parts = [];
  if (ev.description) parts.push(ev.description);
  if (ev.budget) parts.push('Budget: ' + ev.budget);
  const stops = Array.isArray(ev.itinerary) ? ev.itinerary : [];
  if (stops.length) {
   const lines = ['Planned Itinerary:'];
   for (const s of stops) {
    const info = STOP_KINDS[s.kind] || STOP_KINDS.spot;
    const t = s.startTime ? (fmtTime(s.startTime) + (s.endTime ? ' – ' + fmtTime(s.endTime) : '')) : '';
    const who = s.who && s.who !== 'Both' ? ` (${personLabel(s.who)})` : '';
    const extra = [s.location, s.cost ? 'Est. ' + s.cost : '', s.notes].filter(Boolean).join(' · ');
    lines.push(`• ${t ? t + ' ' : ''}[${info.short}] ${s.title}${who}${extra ? ' — ' + extra : ''}`);
   }
   parts.push(lines.join('\n'));
  }
  if (ev.checklist?.length) {
   parts.push('Prep Checklist:\n' + ev.checklist.map(c => `${c.done ? '[x]' : '[ ]'} ${c.text}`).join('\n'));
  }
  return parts.join('\n\n');
 }
 function buildEventRrule(rec) {
  if (!rec || !rec.freq || rec.freq === 'none') return '';
  const freq = rec.freq === 'custom' ? 'DAILY' : rec.freq.toUpperCase();
  const segs = ['FREQ=' + freq];
  const interval = Math.max(1, Math.min(365, Number(rec.interval) || 1));
  if (interval > 1) segs.push('INTERVAL=' + interval);
  if (rec.freq === 'weekly' && Array.isArray(rec.days) && rec.days.length) {
   const by = rec.days.filter(d => Number.isInteger(d) && d >= 0 && d <= 6).map(d => GCAL_DAYS[d]);
   if (by.length) segs.push('BYDAY=' + by.join(','));
  }
  if (rec.until && /^\d{4}-\d{2}-\d{2}$/.test(rec.until)) segs.push('UNTIL=' + rec.until.replace(/-/g, '') + 'T235959Z');
  return segs.join(';');
 }
 function computeEventBounds(ev) {
  const endDate = ev.endDate && ev.endDate >= ev.startDate ? ev.endDate : ev.startDate;
  if (ev.allDay) {
   const exclEnd = addDays(endDate, 1);
   const [sy, sm, sd] = ev.startDate.split('-').map(Number);
   const [ey, em, ed] = exclEnd.split('-').map(Number);
   return {
    allDay:true,
    datesParam:ev.startDate.replace(/-/g, '') + '/' + exclEnd.replace(/-/g, ''),
    startMs:Date.UTC(sy, sm - 1, sd),
    endMs:Date.UTC(ey, em - 1, ed)
   };
  }
  const st = /^\d\d:\d\d$/.test(ev.startTime || '') ? ev.startTime : '09:00';
  const sMin = timeToMin(st) ?? 540;
  let et = /^\d\d:\d\d$/.test(ev.endTime || '') ? ev.endTime : '';
  let etDate = endDate;
  if (!et) {
   const endM = sMin + 60;
   if (endM >= 1440) { etDate = addDays(endDate, 1); et = minToTime(endM - 1440); }
   else et = minToTime(endM);
  } else if (etDate === ev.startDate && (timeToMin(et) ?? 0) <= sMin) {
   etDate = addDays(etDate, 1);
  }
  return {
   allDay:false,
   datesParam:ev.startDate.replace(/-/g, '') + 'T' + st.replace(':', '') + '00/' + etDate.replace(/-/g, '') + 'T' + et.replace(':', '') + '00',
   startMs:eventTimeMs(ev.startDate, st, ev.timeZone),
   endMs:eventTimeMs(etDate, et, ev.timeZone)
  };
 }
 function buildGoogleCalendarUrl(ev) {
  const b = computeEventBounds(ev);
  const tz = ev.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const qs = new URLSearchParams({action:'TEMPLATE', text:ev.title, dates:b.datesParam});
  if (tz && !b.allDay) qs.set('ctz', tz);
  if (ev.location) qs.set('location', ev.location);
  const details = buildEventDetailsText(ev);
  if (details) qs.set('details', details);
  const rrule = buildEventRrule(ev.recurrence);
  if (rrule) qs.set('recur', 'RRULE:' + rrule);
  return 'https://calendar.google.com/calendar/render?' + qs.toString();
 }
 async function addEventToGoogleCalendar(ev) {
  const webUrl = buildGoogleCalendarUrl(ev);
  if (window.__hjCallNative) {
   const b = computeEventBounds(ev);
   const tz = ev.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || '';
   try {
    await window.__hjCallNative('openGoogleCalendar', {
     title:ev.title, startMs:b.startMs, endMs:b.endMs, allDay:b.allDay,
     location:ev.location || '', description:buildEventDetailsText(ev),
     timeZone:tz, rrule:buildEventRrule(ev.recurrence), webUrl
    });
    return;
   } catch {}
  }
  window.open(webUrl, '_blank', 'noopener,noreferrer');
 }
 function openExternalLink(url) {
  if (window.__hjCallNative) {
   window.__hjCallNative('openGoogleCalendar', {webUrl:url, urlOnly:true})
    .catch(() => window.open(url, '_blank', 'noopener,noreferrer'));
   return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
 }

 function openGoogleCalSheet() {
  const render = () => {
   const {body, footer} = buildSheet('Google Calendar Sync', 'Connect Haru Planner with Google Calendar');
   const feed = data.calendarFeed || {enabled:false, token:''};
   const feedUrl = feed.enabled && feed.token && window.__haruConvId
    ? (location.origin + '/api/haru/c/' + encodeURIComponent(window.__haruConvId) + '/planner/feed/' + feed.token + '.ics') : '';
   const msgEl = mk('p', 'pl-status-bar');

   /* 1. Live Auto-Sync Subscription Feed */
   const syncGroup = mk('div', 'pl-group');
   const syncHead = mk('div', 'pl-group-head');
   syncHead.append(
    mk('strong', '', 'Live auto-sync feed'),
    mk('span', 'pl-badge ' + (feed.enabled ? 'is-ok' : ''), feed.enabled ? 'Active' : 'Off')
   );
   syncGroup.append(
    syncHead,
    mk('div', 'pl-item-sub', 'Subscribe once in Google Calendar so every shared date plan, timed itinerary, and countdown updates automatically.')
   );

   if (feed.enabled && feedUrl) {
    syncGroup.append(mk('div', 'pl-feed-url', feedUrl));
    const feedActs = mk('div', 'pl-actions');
    const subUrl = 'https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(feedUrl.replace(/^https?:\/\//i, 'webcal://'));
    const subBtn = btn('Subscribe in Google Calendar', 'pl-pill-btn is-primary', () => openExternalLink(subUrl));
    subBtn.prepend(svgEl(ICONS.gcal));
    const copyBtn = btn('Copy link', 'pl-pill-btn', async () => {
     try {
      await navigator.clipboard.writeText(feedUrl);
      copyBtn.textContent = 'Copied!';
      setTimeout(() => { copyBtn.textContent = 'Copy link'; }, 1800);
     } catch { msgEl.textContent = 'Long-press the link above to copy it.'; }
    });
    const rotBtn = btn('Rotate link', 'pl-mini-btn', async () => {
     rotBtn.disabled = true;
     try {
      const res = await apiCall('gcal-feed', {action:'rotate'});
      data.calendarFeed = res.calendarFeed;
      render();
     } catch (e) { msgEl.textContent = e.message; } finally { rotBtn.disabled = false; }
    });
    const offBtn = btn('Turn off', 'pl-mini-btn is-danger', async () => {
     offBtn.disabled = true;
     try {
      const res = await apiCall('gcal-feed', {action:'disable'});
      data.calendarFeed = res.calendarFeed;
      render();
     } catch (e) { msgEl.textContent = e.message; } finally { offBtn.disabled = false; }
    });
    feedActs.append(subBtn, copyBtn, rotBtn, offBtn);
    syncGroup.append(feedActs);
    if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
     syncGroup.append(mk('div', 'pl-item-sub', 'Note: Google Calendar can only poll live HTTPS URLs (such as your Render site), not localhost.'));
    }
   } else {
    const enableBtn = btn('Enable private Google Calendar feed', 'pl-pill-btn is-primary', async () => {
     enableBtn.disabled = true;
     try {
      const res = await apiCall('gcal-feed', {action:'enable'});
      data.calendarFeed = res.calendarFeed;
      render();
     } catch (e) { msgEl.textContent = e.message; } finally { enableBtn.disabled = false; }
    });
    enableBtn.prepend(svgEl(ICONS.sync));
    syncGroup.append(enableBtn);
   }
   body.append(syncGroup);

   /* 2. One-Tap Export (.ics) */
   const expGroup = mk('div', 'pl-group');
   expGroup.append(
    mk('strong', '', 'Export & single events'),
    mk('div', 'pl-item-sub', 'Tap “Google Calendar” inside any event to add it immediately, or download your full shared calendar as a Google-compatible .ics file.')
   );
   const dlAll = mk('a', 'pl-pill-btn pl-link-btn', 'Download full calendar (.ics)');
   dlAll.href = getApi() + '/calendar.ics';
   dlAll.download = 'haru-planner.ics';
   dlAll.prepend(svgEl(ICONS.download));
   expGroup.append(dlAll);
   body.append(expGroup);

   /* 3. Import from Google Calendar (.ics) */
   const impGroup = mk('div', 'pl-group');
   impGroup.append(
    mk('strong', '', 'Import from Google Calendar'),
    mk('div', 'pl-item-sub', 'Export your calendar from Google Calendar (Settings → Import & export → Export) and choose the .ics file to bring events here.')
   );
   let impOwner = 'Both';
   const ownerRow = mk('div', 'pl-chips');
   const paintImpOwners = () => ownerRow.replaceChildren(...ownerOptions().map(o => {
    const b = btn(personLabel(o), 'pl-chip', () => { impOwner = o; paintImpOwners(); });
    b.setAttribute('aria-pressed', String(impOwner === o)); return b;
   }));
   paintImpOwners();
   const fileIn = mk('input'); fileIn.type = 'file'; fileIn.accept = '.ics,text/calendar'; fileIn.hidden = true;
   const impBtn = btn('Import Google Calendar (.ics)', 'pl-pill-btn', () => fileIn.click());
   impBtn.prepend(svgEl(ICONS.upload));
   fileIn.onchange = async () => {
    const file = fileIn.files?.[0]; fileIn.value = '';
    if (!file) return;
    impBtn.disabled = true; msgEl.textContent = 'Importing calendar events…';
    try {
     const text = await file.text();
     const res = await apiCall('import-ics', {
      ics:text, owner:impOwner, timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone || ''
     });
     msgEl.textContent = `Imported ${res.imported} ${res.imported === 1 ? 'event' : 'events'}` + (res.skipped ? ` · ${res.skipped} skipped` : '') + '.';
     await refreshData(true);
    } catch (e) { msgEl.textContent = e.message; }
    finally { impBtn.disabled = false; }
   };
   impGroup.append(field('Assign imported events to', ownerRow), fileIn, impBtn);
   body.append(impGroup, msgEl);

   footer.append(btn('Done', 'is-primary', () => subDialog.close()));
   if (!subDialog.open) subDialog.showModal();
  };
  render();
 }

 function openPrefsSheet() {
  const {body, footer} = buildSheet('Planner settings', 'Notifications & Google Calendar');
  const gcalGroup = mk('div', 'pl-group');
  const gcalRow = mk('div', 'pl-row');
  const gcalCopy = mk('div');
  gcalCopy.append(
   mk('strong', '', 'Google Calendar integration'),
   mk('div', 'pl-item-sub', data.calendarFeed?.enabled ? 'Live sync feed is active' : 'Sync feed, export & .ics import')
  );
  const gcalOpen = btn('Manage', 'pl-mini-btn is-primary', () => openGoogleCalSheet());
  gcalRow.append(gcalCopy, gcalOpen);
  gcalGroup.append(gcalRow);
  body.append(gcalGroup);
  const p = {...(data.prefs || {})};
  const switches = [
   ['events','Shared event created, edited, or cancelled'],
   ['proposals','Date plan proposals & confirmations'],
   ['reminders','Scheduled event reminders'],
   ['tasks','New shared to-do tasks'],
   ['chatStrip','Show quiet upcoming countdown chip in Chat']
  ];
  const inputs = {};
  for (const [key, label] of switches) {
   const row = mk('label', 'pl-toggle-row');
   const cb = mk('input'); cb.type = 'checkbox'; cb.checked = p[key] !== false;
   inputs[key] = cb;
   row.append(mk('span', '', label), cb);
   body.append(row);
  }
  const errNote = mk('p', 'pl-status-bar');
  body.append(errNote);
  const save = btn('Save preferences', 'is-primary', async () => {
   save.disabled = true;
   try {
    const next = {};
    for (const k of Object.keys(inputs)) next[k] = inputs[k].checked;
    const res = await apiCall('prefs', next);
    data.prefs = res.prefs;
    subDialog.close();
    await refreshData(true);
   } catch (e) { errNote.textContent = e.message; } finally { save.disabled = false; }
  });
  footer.append(save);
  subDialog.showModal();
 }

 function renderPlanner() {
  renderDock();
  const sum = data.summary;
  headSub.textContent = sum?.nextMilestone
   ? `${sum.nextMilestone.days === 0 ? 'Today!' : sum.nextMilestone.days + 'd'} until ${sum.nextMilestone.title}`
   : (data.roomTitle || roomMembers().map(m => personLabel(m)).join(' & ') || 'Haru');
  bodyEl.replaceChildren();
  if (statusBar.textContent) bodyEl.append(statusBar);
  if (activeTab === 'calendar') renderCalendarTab();
  else if (activeTab === 'plans') renderPlansTab();
  else if (activeTab === 'todo') renderTodoTab();
  else if (activeTab === 'schedule') renderScheduleTab();
  else renderMomentsTab();
 }

 /* =========================================================================
    PUBLIC HOOKS FOR CHAT SETTINGS, DEEP LINKS & INTERACTIVE CHAT CARDS
    ========================================================================= */
 async function openPlanner(target = 'open', tab) {
  const opts = document.getElementById('options');
  if (opts?.open) opts.close();
  if (tab === 'countdowns' || tab === 'bucket' || tab === 'memories') {
   activeTab = 'moments'; momentsSub = tab;
  } else if (tab) {
   activeTab = tab;
  }
  if (!dialog.open) dialog.showModal();
  statusBar.textContent = '';
  await refreshData(false);
  if (target && /^[a-f0-9]{32}$/.test(target)) {
   const ev = (data.events || []).find(e => e.id === target);
   if (ev) {
    selectedDate = ev.startDate;
    cursorMonth = parseDay(selectedDate); cursorMonth.setDate(1);
    activeTab = ev.isDatePlan ? 'plans' : 'calendar';
    renderPlanner();
    openEventDetail(ev);
   }
  }
  return true;
 }

 window.__hjOpenPlanner = (target, tab) => { void openPlanner(target, tab); return true; };
 window.__hjClosePlanner = () => {
  const preview = document.getElementById('hj-plan-export');
  if (preview?.open) { preview.close(); return true; }
  if (pickerDialog.open) { pickerDialog.close(); return true; }
  if (stopDialog.open) { stopDialog.close(); return true; }
  if (subDialog.open) { subDialog.close(); return true; }
  if (dialog.open) { dialog.close(); return true; }
  return false;
 };
 window.__hjPlanFromMessage = async message => {
  const raw = (message?.text || '').replace(/\[HJ-ALARM [a-f0-9]{32} \d{13}\][ \t]*/g, '').trim();
  const title = raw.split('\n')[0].slice(0, 90) || 'Chat plan';
  await openPlanner('open', 'plans');
  openEventEditor({
   title, description:raw.length > 90 ? raw : '', startDate:selectedDate,
   isDatePlan:true, status:'proposed', owner:'Both', category:'date', linkedMessageId:message?.id || ''
  });
 };
 window.__hjRenderPlannerCard = message => {
  const p = message?.planner;
  if (!p) return null;
  const liveEv = (data.events || []).find(e => e.id === p.eventId);
  const info = liveEv ? {
   ...p, status:liveEv.status, title:liveEv.title, location:liveEv.location, budget:liveEv.budget,
   stopCount:(liveEv.itinerary || []).length,
   routePreview:(liveEv.itinerary || []).slice(0, 3).map(s => ({kind:s.kind, title:s.title, startTime:s.startTime || ''}))
  } : p;
  const card = mk('div', 'chat-plan-card');
  card.dataset.eventId = info.eventId;
  card.style.setProperty('--card-accent', info.owner === 'Both' ? colorVar(info.color) : ownerColor(info.owner));

  const mainBtn = btn('', 'chat-plan-card-main', () => { void openPlanner(info.eventId, info.isDatePlan ? 'plans' : 'calendar'); });
  const dObj = info.startDate ? parseDay(info.startDate) : new Date();
  const dBox = mk('div', 'chat-plan-datebox');
  dBox.append(mk('span', '', MONTH_SHORT[dObj.getMonth()]), mk('strong', '', String(dObj.getDate())));
  const copy = mk('div', 'chat-plan-card-copy');
  const top = mk('div', 'chat-plan-card-top');
  top.append(mk('strong', '', info.title));
  const st = mk('span', 'chat-plan-status', info.status || 'confirmed');
  st.dataset.status = info.status || 'confirmed';
  top.append(st);
  const metaParts = [info.allDay ? 'All day' : fmtTime(info.startTime) || fmtShortDate(info.startDate)];
  if (info.location) metaParts.push(info.location);
  if (info.budget) metaParts.push(info.budget);
  if (info.stopCount) metaParts.push(info.stopCount + (info.stopCount === 1 ? ' stop' : ' stops'));
  copy.append(top, mk('span', 'chat-plan-card-meta', metaParts.filter(Boolean).join(' · ')));
  mainBtn.append(dBox, copy);
  card.append(mainBtn);

  if (Array.isArray(info.routePreview) && info.routePreview.length) {
   const routeEl = mk('div', 'chat-plan-card-route');
   info.routePreview.forEach((s, i) => {
    if (i > 0) {
     const sep = svgEl(ICONS.chevR);
     sep.style.width = '11px'; sep.style.height = '11px'; sep.style.opacity = '.55';
     routeEl.append(sep);
    }
    routeEl.append(mk('span', '', (s.startTime ? fmtTime(s.startTime) + ' ' : '') + s.title));
   });
   if (info.stopCount > info.routePreview.length) routeEl.append(document.createTextNode(`+${info.stopCount - info.routePreview.length}`));
   card.append(routeEl);
  }

  const actions = mk('div', 'chat-plan-card-actions');
  actions.hidden = !(info.isDatePlan && info.status === 'proposed');
  const acceptBtn = btn('Accept', 'is-accept', async () => {
   acceptBtn.disabled = declineBtn.disabled = true;
   try { await updateEventStatus(info.eventId, 'confirmed'); } finally { acceptBtn.disabled = declineBtn.disabled = false; }
  });
  const declineBtn = btn('Decline', '', async () => {
   acceptBtn.disabled = declineBtn.disabled = true;
   try { await updateEventStatus(info.eventId, 'cancelled'); } finally { acceptBtn.disabled = declineBtn.disabled = false; }
  });
  actions.append(acceptBtn, declineBtn);
  card.append(actions);
  return card;
 };

 window.__hjSyncPlannerSummary = summary => {
  if (!summary) return;
  const changed = summary.version !== data.version;
  updateStripAndBadge(summary);
  if (changed && (dialog.open || document.querySelector('.chat-plan-card'))) {
   void refreshData(true);
  }
 };

 /* Wire plain-web Chat Settings button if present */
 const openBtn = document.getElementById('openPlanner');
 if (openBtn) openBtn.onclick = () => { void openPlanner('open'); };

 /* Reset planner state cleanly when switching conversations in Haru */
 document.addEventListener('haru:conversation-changed', () => {
  if (stopDialog.open) stopDialog.close();
  if (subDialog.open) subDialog.close();
  if (dialog.open) dialog.close();
  data = {
   user:'', peer:'', members:[], roomTitle:'', version:-1, events:[], tasks:[], milestones:[], availability:[], bucket:[],
   prefs:{events:true,reminders:true,tasks:true,proposals:true,chatStrip:true}, suggestedDays:[], summary:null
  };
  calScope = 'all';
  updateStripAndBadge(null);
 });

 /* Handle /chat?planner=... deep links on initial page load */
 const params = new URLSearchParams(location.search);
 const deep = params.get('planner');
 if (deep && (deep === 'open' || /^[a-f0-9]{32}$/.test(deep))) {
  params.delete('planner');
  history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
  setTimeout(() => { if (window.__haruConvId) void openPlanner(deep); }, 550);
 }
})();
