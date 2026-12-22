"use strict";
/* ============ Coach screens ============ */
const tone=p=>p>0.15?"var(--rosso)":p>0.1?"var(--giallo)":"var(--verde)";
const vf=a=>a==="V"||a===1?"VERO":"FALSO";
/* shared pieces of the guide: icons, banner, empty state, statement row, note fold */
const ICON={check:"M4.5 10.5l3.5 3.5 7.5-8",cross:"M5.5 5.5l9 9M14.5 5.5l-9 9",close:"M6 6l8 8M14 6l-8 8",
  info:"M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM10 9.5v4M10 6.5v.01",alert:"M10 3l7.5 13.5h-15zM10 8.5v3.5M10 14.5v.01",
  zoom:"M8.5 14.5a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM13 13l4.5 4.5M8.5 6v5M6 8.5h5",clock:"M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM10 6v4l2.5 2.5",
  "chevron-right":"M8 5l5 5-5 5","chevron-left":"M12 5l-5 5 5 5","chevron-down":"M5 8l5 5 5-5",
  gear:"M8.6 2.5h2.8l.5 2.1 1.6.9 2-.7 1.4 2.4-1.6 1.5v1.8l1.6 1.5-1.4 2.4-2-.7-1.6.9-.5 2.1H8.6l-.5-2.1-1.6-.9-2 .7-1.4-2.4 1.6-1.5V9.1L3.1 7.6l1.4-2.4 2 .7 1.6-.9zM10 12.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z",
  sun:"M10 13.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM10 2v1.5M10 16.5V18M2 10h1.5M16.5 10H18M4.3 4.3l1.1 1.1M14.6 14.6l1.1 1.1M4.3 15.7l1.1-1.1M14.6 5.4l1.1-1.1",
  moon:"M16 12.2A6.5 6.5 0 0 1 7.8 4a6.5 6.5 0 1 0 8.2 8.2z",
  flag:"M5 17.5V3M5 3.5h9.5l-2 3 2 3H5",
  more:"M4.2 10a.8.8 0 1 0 1.6 0 .8.8 0 0 0-1.6 0M9.2 10a.8.8 0 1 0 1.6 0 .8.8 0 0 0-1.6 0M14.2 10a.8.8 0 1 0 1.6 0 .8.8 0 0 0-1.6 0",
  route:"M5 17.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM15 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM6.5 16H13a2.5 2.5 0 0 0 0-5H7a2.5 2.5 0 0 1 0-5h6.5",
  target:"M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM10 13.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM10 10v.01",
  "list-x":"M3 5h9M3 10h9M3 15h5.5M12.5 12.5l4.5 4.5M17 12.5l-4.5 4.5",
  bars:"M3 17.5h14M5.5 15v-4M9 15V6M12.5 15V9M16 15V3.5",
  cards:"M4 6.5h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM6.5 3.5H16a1 1 0 0 1 1 1V14",
  dot:"M10 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"};
const Icon=({d,size=20,fill,pl})=>h("svg.ico",{viewBox:"0 0 20 20",width:size,height:size,fill:fill?"currentColor":"none",stroke:"currentColor",strokeWidth:1.75,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},h("path",{d,pathLength:pl?1:undefined}));
const REDUCED=()=>document.documentElement.dataset.motion==="reduced"||!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
/* ---- motion (release 4, 6.3) ---- */
// a View Transition around a state change: tab changes, opening and closing a revision, list changes. Never pick, next, start, onNext, onEnd.
// The three promises are caught (App toasts unhandled rejections); never call window.confirm inside fn. opt.after runs once the DOM is updated
// (sync=true inside the transition); opt.list turns on the row names for the morph.
let VT_LAST=0;
function vt(fn,opt){
  const now=Date.now(),fast=now-VT_LAST<400;VT_LAST=now;
  const after=opt&&opt.after,list=opt&&opt.list,de=document.documentElement;
  if(!document.startViewTransition||REDUCED()||fast){fn();if(after)requestAnimationFrame(()=>requestAnimationFrame(()=>after(false)));return;}
  if(list)de.classList.add("vtl");
  const rm=()=>{if(list)de.classList.remove("vtl");};
  let t;try{t=document.startViewTransition(()=>{ReactDOM.flushSync(fn);if(after)after(true);});}catch(e){rm();fn();if(after)after(false);return;}
  t.ready.catch(()=>{});t.updateCallbackDone.catch(()=>{});t.finished.then(rm,rm);
}
// values that changed (rows 16-19): paint the value last shown in this page load, then the new one, so the CSS transition runs.
// First paint of a page load: no previous value, nothing moves. A tab switch changes nothing, so nothing replays. Reduced motion: the value at once.
const LASTVAL=new Map();
function useChanged(key,value){
  const prev=LASTVAL.get(key);
  const [v,setV]=useState(prev===undefined||REDUCED()?value:prev);
  useEffect(()=>{LASTVAL.set(key,value);if(v===value)return;if(REDUCED()){setV(value);return;}
    let id2=0;const id=requestAnimationFrame(()=>{id2=requestAnimationFrame(()=>setV(value));});
    return()=>{cancelAnimationFrame(id);cancelAnimationFrame(id2);};},[key,value]);   // eslint-disable-line
  return REDUCED()?value:v;
}
// an entrance class is dropped once its keyframes end, so showing a hidden tab panel again does not replay them
const settle=cls=>e=>{const el=e.currentTarget;
  if(el.getAnimations&&el.getAnimations({subtree:true}).some(a=>(typeof CSSAnimation==="undefined"||a instanceof CSSAnimation)&&a.playState!=="finished"))return;
  el.classList.remove(cls);};
// a bar fill: full width, scaleX(v); it moves only when v changed (row 18)
function Fill({k,v,bg}){const p=useChanged(k,Math.max(0,Math.min(1,+v||0)));
  return h("i",{className:"fillx",style:{transform:"scaleX("+p+")",background:bg}});}
let UID=0;
const useUid=React.useId||function(){const r=useRef(null);if(r.current===null)r.current="u"+(++UID);return r.current;};
/* reading marks on a plain-text statement (q[1], card.question, EN[qid]); never on rule or note HTML.
   mode "off" returns the string. Otherwise the <mark> spans are there from the first paint and "shown" only colours them,
   so nothing reflows. find {picked:Set, toggle(i)}: every word is a tappable span (the Reading block) */
function markText(text,mode,shown,lang,find){
  if(mode==="off"||text==null)return text;
  text=String(text);
  let nm=0;const dl=()=>({transitionDelay:30*Math.min(5,nm++)+"ms"});   // the marks colour in 30 ms apart, at most 5 steps
  if(!find)return markSplit(text,lang).map((p,i)=>p.cls?h("mark",{key:i,className:"mk "+p.cls+(shown?" on":""),style:dl()},p.t):p.t);
  return markUnits(text).map((u,k)=>{
    if(u.i===undefined)return u.t;
    const pk=!!(find.picked&&find.picked.has(u.i));
    const w=h("span",{key:u.cls?"w":k,className:"w"+(pk?" pick":""),onClick:find.toggle?()=>find.toggle(u.i):undefined},u.t);
    return u.cls?h("mark",{key:k,className:"mk "+u.cls+(shown?" on":"")+(shown&&pk?" found":""),style:dl()},w):w;});
}
const markLegend=text=>{const ws=[];markSplit(String(text||""),"it").forEach(p=>{if(p.cls&&ws.indexOf(p.w)<0)ws.push(p.w);});return ws.length?"Marked words: "+ws.join(", "):null;};
const marksPref=pr=>{const v=pr&&pr.marks;return v==="always"||v==="off"?v:"after";};   // older prefs have no "marks"
/* a figure: a button that opens the lightbox; if it fails to load, a dashed box with Retry */
function Fig({src,thumb}){
  const [open,setOpen]=useState(false),[tries,setTries]=useState(0),[fail,setFail]=useState(false);
  const btn=useRef(null);
  useEffect(()=>{setFail(false);setTries(0);setOpen(false);},[src]);
  if(!src)return null;
  const s=tries&&src.indexOf("data:")!==0?src+"?r="+tries:src;
  if(fail)return h("div",{className:"figfail"+(thumb?" small":"")},h("span",null,"Figure did not load"),
    h("button.btn.text",{type:"button",onClick:()=>{setFail(false);setTries(t=>t+1);}},"Retry"));
  return h(React.Fragment,null,
    h("button",{ref:btn,type:"button",className:thumb?"thumb":"fig","aria-label":"Enlarge figure",onClick:()=>setOpen(true)},
      h("img",{src:s,alt:"",onError:()=>setFail(true)})),
    open?h(Lightbox,{src:s,onClose:()=>{setOpen(false);if(btn.current)btn.current.focus({preventScroll:true});}}):null);
}
function Lightbox({src,onClose}){   // a modal <dialog>: top layer, native focus trap and Esc; a click on the backdrop closes it
  const ref=useRef(null);
  useEffect(()=>{const d=ref.current;if(d&&d.showModal&&!d.open){try{d.showModal();}catch(e){}}},[]);
  const close=()=>{const d=ref.current;if(d&&d.open&&d.close)d.close();else onClose();};
  return h("dialog.lightbox",{ref,"aria-label":"Figure",onClose,onClick:e=>{if(e.target===ref.current)close();}},
    h("div.lbin",null,h("button.lbclose",{type:"button","aria-label":"Close",onClick:close},h(Icon,{d:ICON.close})),h("img",{src,alt:""})));
}
/* a statement with its marks, from a memo so a timer tick does not rebuild the spans; the legend is for screen readers */
function MarkedText({tag,cls,text,mode,shown,find,lang}){
  const n=find&&find.picked?find.picked.size:0;
  const kids=useMemo(()=>markText(text,mode,shown,lang||"it",find),[text,mode,shown,lang,n,find&&find.toggle?1:0,find&&find.v]);   // eslint-disable-line
  const id=useUid(),leg=mode!=="off"&&shown?markLegend(text):null;
  return h(React.Fragment,null,h(tag||"p",{className:cls,lang:lang||"it","aria-describedby":leg?id:undefined},kids),leg?h("span.sr-only",{id},leg):null);
}
/* the word line: the marked words with their English in the order they occur, then deve / può …, then (after the answer)
   the chapter's trap words found in the statement */
function WordLine({text,ch,B,after}){
  const items=[],seen=new Set(),t=String(text||"");
  markSplit(t,"it").forEach(p=>{if(p.cls&&!seen.has(p.w)){seen.add(p.w);items.push({w:p.w,cls:p.cls,g:GLOSS[p.w]});}});
  for(const mm of t.matchAll(WORDLINE_ONLY)){const k=markKey(mm[2]);if(!seen.has(k)){seen.add(k);items.push({w:k,g:GLOSS[k]});}}
  if(after&&B&&B.trap&&B.trap[ch]){const lo=t.toLowerCase();
    B.trap[ch].forEach(([it,en])=>{const k=String(it).toLowerCase().replace(/[^a-zàèéìòù ]/g,"").trim();
      if(k.length>=4&&!seen.has(k)&&lo.indexOf(k)>-1){seen.add(k);items.push({w:String(it),g:en});}});}
  if(!items.length)return null;
  return h("p.wordline",null,items.map((x,i)=>h(React.Fragment,{key:x.w},i?" · ":null,
    x.cls?h("mark",{className:"mk "+x.cls+" on",lang:"it"},x.w):h("span",{lang:"it"},x.w),x.g?" = "+x.g:"")));
}
function Banner({tone="info",children,action,onClose}){
  return h("div",{className:"banner bin "+tone,onAnimationEnd:settle("bin")},h("span.bicon",null,h(Icon,{d:tone==="info"?ICON.info:tone==="error"?ICON.cross:ICON.alert})),
    h("div.btext",null,children),
    action?h("button.btn.text",{type:"button",onClick:action.run},action.label):null,
    onClose?h("button.bclose",{type:"button","aria-label":"Close",onClick:onClose},h(Icon,{d:ICON.close,size:18})):null);
}
function EmptyState({icon,title,text,action,tone}){   // tone: none (dashed), ok, error
  const ic=icon||(tone==="ok"?ICON.check:tone==="error"?ICON.alert:null);
  return h("div",{className:"empty"+(tone?" "+tone:"")},ic?h("div.eicon",null,h(Icon,{d:ic,size:24})):null,
    h("strong",null,title),text?h("p",null,text):null,
    action?h("div.nav-row",null,h("button",{className:action.ghost?"btn ghost":"btn",onClick:action.run},action.label)):null);
}
const Stat=({k,v,d})=>h("div.stat",null,h("span.k",null,k),h("b",null,v),d?h("span.d",null,d):null);
function StatementRow({q,card,sub,enInit,right,children,marks,cls,vtn}){   // a statement with its figure, English and a line under it; marks: show the reading marks; vtn: its view-transition name
  const img=q&&q[3]?bankImg(q[3]):card&&card.img?card.img:null,text=q?q[1]:card?card.question:null;
  return h("div",{className:"srow"+(cls?" "+cls:"")+(vtn?" vrow":""),style:vtn?{"--vtn":vtn}:undefined},img?h(Fig,{src:img,thumb:true}):null,
    h("div.stxt",null,text?h(MarkedText,{cls:"st",text,mode:marks?"on":"off",shown:!!marks}):h("p.st",null,"(this card was deleted)"),
      h(En,{qid:q?q[5]:card&&card.qid,init:enInit,marks:!!marks}),
      sub?h("span.sub",null,sub):null,children),
    right?h("div.sright",null,right):null);
}
const noteSlug=t=>String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,48);
const noteHidden=(pr,sk,title)=>!!(pr&&pr.noteHide&&pr.noteHide[sk+"|"+noteSlug(title)]);
const Chev=()=>h("span.chev",{"aria-hidden":"true"},h(Icon,{d:ICON["chevron-right"],size:16}));
function NoteFold({note,label,sk,savePrefs,open}){   // the title shows before the note is opened; sk: the subtopic it was shown for
  const [op,setOp]=useState(!!open),id=useUid();
  return h("div.notefold",null,
    h("button.foldbtn",{type:"button","aria-expanded":String(op),"aria-controls":id,onClick:()=>setOp(o=>!o)},h(Chev),h("span",null,label?h("span.nlabel",null,label):null,note.title)),
    h("div",{id,className:"fold"+(op?" open":""),inert:op?undefined:""},h("div",null,
      h("div.nbody",null,h("div.notehtml",{dangerouslySetInnerHTML:{__html:noteHtml(note.html)}}),
        sk&&savePrefs?h("button.btn.text",{type:"button",onClick:()=>savePrefs({noteHide:{[sk+"|"+noteSlug(note.title)]:1}})},"This note does not fit this topic"):null))));
}
const PART_LABEL={rev:"Re-asks",sida:"Old SIDA misses",fresh:"New"};
const partsOf=blocks=>blocks.map(b=>({label:PART_LABEL[b.id]||String(b.label).split(" · ")[0],n:b.items.length,why:b.why}));
const cap=t=>t?t[0].toUpperCase()+t.slice(1):t;
const WEEKDAY=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
function DayHeader({state,mins,budget,date,stage,week}){
  const d=new Date(date+"T12:00:00"),over=mins>budget,scale=over?DAY_CAP:budget;
  const head=stage==="cap"?"Stop for today · "+fmtMins(mins):state==="first"?"Start here: one cold mock":state==="done"?fmtMins(mins)+" done · extra time is optional":
    mins>0?mins+" of "+budget+" min done":"About "+budget+" min today";
  return h("div.dayhead",null,h("div.dayeyebrow",null,h("span.eyebrow",null,"Today · "+WEEKDAY[d.getDay()]+" "+fmtDate(date)),
      h("span.clockchip.num",{role:"timer","aria-label":"Time in the app today: "+fmtMins(mins)+(week?", this week: "+fmtMins(week):"")},h(Icon,{d:ICON.clock,size:16}),fmtMins(mins))),
    h("h2",null,head),
    h("div.daybar",{role:"progressbar","aria-label":"Minutes studied today","aria-valuemin":0,"aria-valuemax":scale,"aria-valuenow":Math.min(mins,scale)},
      h(Fill,{k:"bar:day",v:Math.min(1,Math.min(mins,budget)/scale)}),over?h("i.over",{style:{left:pct(budget/scale),width:pct(Math.min(mins-budget,scale-budget)/scale)}}):null));
}
/* the route: revise or not, the next round, stop; one active stop with the only filled button */
function Route({steps,vkey}){   // Enter: the App-level handler clicks the [data-primary] button; vkey: where the last states shown are kept (rows 16-17)
  const now=steps.find(s=>s.state==="now"),b0=now&&now.btns&&now.btns[0];
  const prim=b0&&!b0.ghost&&!b0.text&&!b0.disabled?b0:null;
  const [why,setWhy]=useState(-1);const lastWhy=useRef(-1);if(why>=0)lastWhy.current=why;
  const primRef=useRef(null),prevKey=useRef(null),uid=useUid();
  const nowKey=now?steps.indexOf(now)+":"+now.title:"";
  useEffect(()=>{const was=prevKey.current;prevKey.current=nowKey;setWhy(-1);   // a new active stop takes the focus at once (mouse users see no ring)
    if(was!==null&&was!==nowKey&&primRef.current&&window.matchMedia&&window.matchMedia("(pointer:fine)").matches)primRef.current.focus({preventScroll:true});},[nowKey]);
  // the stops are painted in their previous states for a frame, then in the new ones: the disc, tick, spine and cards move (all within 340 ms).
  // The buttons of the new active stop are there and live from the first frame.
  const painted=useChanged(vkey||"route:"+uid,steps.map(s=>s.state).join(",")).split(",");
  const prevP=useRef(painted.join(",")),chg=useRef([]);
  if(prevP.current!==painted.join(",")){const was=prevP.current.split(",");chg.current=painted.map((st,i)=>st==="done"&&st!==was[i]);prevP.current=painted.join(",");}
  return h("ol.route2",null,steps.map((s,i)=>{const isNow=s.state==="now",pst=painted[i]||s.state,pNow=pst==="now";
    const wi=isNow&&s.parts?lastWhy.current:-1,wTxt=wi>=0&&s.parts[wi]&&s.parts[wi].why?cap(s.parts[wi].why)+".":"";
    return h("li",{key:i,className:"stop "+pst+(chg.current[i]?" chg":""),"aria-current":isNow?"step":undefined,
        onAnimationEnd:e=>{if(e.animationName==="draw")e.currentTarget.classList.remove("chg");}},
      h("span.disc",{"aria-hidden":"true"},pst==="done"?h(Icon,{d:ICON.check,size:16,pl:1}):i+1),
      h("div.stopbody",null,
        h("b.stoptitle",null,h("span.sr-only",null,s.state==="done"?"Done: ":isNow?"Now: ":"Later: "),s.title),
        isNow||s.detail?h("div",{className:"fold cardf"+(pNow?" open":""),inert:isNow?undefined:"","aria-hidden":isNow?undefined:"true"},h("div",null,
          h("div.stopcard",null,
            s.detail?h("p.stopdetail",null,s.detail):null,
            s.note?h("p.stopnote",null,s.note):null,
            isNow&&s.parts&&s.parts.length?h("div.parts",null,s.parts.map((p,j)=>h("button.chip",{key:j,type:"button","aria-expanded":String(why===j),
              onClick:()=>setWhy(w=>w===j?-1:j)},p.label+" ",h("span.n",null,p.n)))):null,
            isNow&&s.parts&&s.parts.length?h("div",{className:"fold"+(why>=0&&wTxt?" open":"")},h("div",null,h("p.partwhy",null,wTxt))):null,
            isNow&&s.btns&&s.btns.length?h("div.nav-row",null,s.btns.map((b,j)=>h("button",{key:j,type:"button",ref:b===prim?primRef:undefined,
              className:b.ghost?"btn ghost":b.text?"btn text":"btn big",disabled:!!b.disabled,"data-primary":b===prim?"":undefined,onClick:b.run},
              b.label,b===prim?h("kbd",{key:"k"},"Enter"):null))):null))):null,
        s.detail?h("div",{className:"fold"+(pNow?"":" open"),"aria-hidden":isNow?"true":undefined},h("div",null,h("p.stopdetail",{title:s.detail},s.detail))):null));}));
}
const Guide=Route;
function Ring({value,label,sub,color,size=96}){
  const sw=8,r=(size-sw)/2,c=2*Math.PI*r,big=size>=110;
  const v=useChanged("ring",value),first=useRef(v),swapped=v!==first.current;   // row 19: static on first render, moves when the value changed
  return h("div.ring",{role:"img","aria-label":label+": "+(value===null?"no data yet":pct(value))},
    h("svg",{viewBox:"0 0 "+size+" "+size,width:size,height:size,"aria-hidden":"true",style:{flex:"none"}},
      h("circle",{cx:size/2,cy:size/2,r,fill:"none",stroke:"var(--sunk)",strokeWidth:sw}),
      v===null?null:h("circle",{className:"arc",cx:size/2,cy:size/2,r,fill:"none",stroke:color,strokeWidth:sw,strokeDasharray:c,style:{strokeDashoffset:c*(1-Math.max(0.005,v))},transform:"rotate(-90 "+size/2+" "+size/2+")",strokeLinecap:"round"}),
      h("text",{key:String(v),className:swapped?"swap":undefined,onAnimationEnd:settle("swap"),x:size/2,y:size/2,dy:"0.35em",textAnchor:"middle",style:{fontSize:big?"var(--fs-head)":"var(--fs-stop)"},fontWeight:600,fill:"var(--ink)",fontFamily:"Archivo,sans-serif"},v===null?"—":pct(v))),
    h("div",{"aria-hidden":"true"},h("div.k",null,label),sub?h("div.d",null,sub):null));
}
function MileBar({x,compact,k}){
  return h("div",{className:"mile"+(x.done?" done":"")},
    h("div.mhead",null,h("b",null,x.id+" · "+x.name),h("span",null,x.done?[h(Icon,{key:"i",d:ICON.check,size:16})," done"]:pct(x.progress))),
    h("div.mbar",null,h(Fill,{k:"bar:mile:"+(k||"")+x.id,v:x.done?1:x.progress})),
    compact?null:h("div.mgoal",null,x.goal),h("div.mdet",null,x.detail));
}
/* the time card: one sentence on Today, the what-if lines and the working on Progress */
function PaceCard({m,full}){
  const t=m.time;
  if(t.ready)return h("div.pace.ok",null,h("p",null,h(Icon,{d:ICON.check,size:18})," ",h("b",null,"Ready to book."),
    " Every milestone is reached. Book the exam and keep one mock every two days until then."));
  if(!m.ready.k&&m.R.raw<30&&!full)return h("div.pace",null,h("p",null,"No time estimate yet. Take today's mock and practise: it appears with a tentative exam date."));
  const paceTxt=t.planned?t.pace+" min a day":Math.round(t.pace)+" min a day (your last 7 days)";
  const booked=t.booked?(t.booked.past?h("p.behind",null,h(Icon,{d:ICON.clock,size:18})," The exam date you set ("+fmtDate(t.booked.date)+") has passed. Set the new one in Settings."):
    h("p",{className:t.booked.onTrack?"ontrack":"behind"},h(Icon,{d:t.booked.onTrack?ICON.check:ICON.clock,size:18}),
      " Exam "+fmtDate(t.booked.date)+" · "+t.booked.daysLeft+" days left. ",
      t.booked.onTrack?"On track, about "+fmtHours(t.booked.ahead)+" to spare.":"Behind by about "+fmtHours(-t.booked.ahead)+": study about "+Math.ceil(t.booked.need)+" min a day.")):null;
  if(!full)return h("div.pace",null,
    h("p",null,"Exam about ",h("b.big",null,fmtDate(t.exam))," · at "+paceTxt+", "+fmtHours(0.8*t.H)+"–"+fmtHours(1.5*t.H)+" more."),booked);
  return h("div.pace",null,
    h("p",null,"At "+paceTxt+": about ",h("b",null,fmtHours(0.8*t.H)+"–"+fmtHours(1.5*t.H))," more, ready ",
      h("b",null,fmtDate(t.lo)+" – "+fmtDate(t.hi)),". Exam about ",h("b.big",null,fmtDate(t.exam)),
      m.miles[4].done?".":" (firm once your mocks pass)."),
    t.note?h("p.note",null,"Note: "+t.note+"."):null,
    booked,
    h("div.whatif",null,t.whatIf.map(w=>h("span",{key:w.mins},w.mins+" min a day → exam about ",h("b",null,fmtDate(w.exam))))),
    h("details.how",null,h("summary",null,"How is this worked out?"),
      h("p.note",null,"Answers still needed (chapters below 40 answers of your own, "+m.open.length+" open mistakes × 3"+(m.checks.length?", "+m.checks.length+" old SIDA mistakes to check × 1":"")+
      ") × your "+Math.round(m.secs)+" s per answer, plus "+t.mocksNeeded+" mocks and about "+fmtHours(t.gapH)+" for the gap between your expected mock errors and 2.5 = "+fmtHours(t.H_model)+". "+
      (m.trend==="improving"?"Your mocks (errors falling "+(-m.slope).toFixed(2)+" per hour) say "+fmtHours(t.H_emp)+"; the longer of the two is used, capped at 3× the first. ":
       m.trend==="flat"?"Your mock errors are not falling yet, so the hours are stretched by half. ":"The trend check starts after 6 app mocks over 3+ hours. ")+
      "Shown as a range (0.8× to 1.5×). The date adds a "+t.buffer+"-day booking buffer and moves to a weekday.")));
}
/* a pill-shaped choice; the selected option is a panel pill. Equal-width columns, so nothing is measured */
function Segmented({options,value,onChange,label}){
  const i=Math.max(0,options.findIndex(o=>o[0]===value)),n=options.length;
  const key=e=>{if(e.key!=="ArrowRight"&&e.key!=="ArrowLeft"&&e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;e.preventDefault();e.stopPropagation();
    const j=(i+(e.key==="ArrowRight"||e.key==="ArrowDown"?1:n-1))%n;onChange(options[j][0]);
    const btns=e.currentTarget.parentNode.querySelectorAll("button");if(btns[j])btns[j].focus();};
  return h("div.seg",{role:"radiogroup","aria-label":label,style:{gridTemplateColumns:"repeat("+n+",minmax(0,1fr))"}},
    h("span.segpill",{"aria-hidden":"true",style:{width:"calc((100% - 6px) / "+n+")",transform:"translateX("+(100*i)+"%)"}}),
    options.map(([v,t],k)=>h("button",{key:String(v),type:"button",role:"radio","aria-checked":String(k===i),tabIndex:k===i?0:-1,onClick:()=>onChange(v),onKeyDown:key},t)));
}
/* the ⋯ menu on a row: position fixed from the button, so no fold clips it; global keys wait while it is open */
let MENU_OPEN=false;
function RowMenu({items,label}){
  const [pos,setPos]=useState(null);const btn=useRef(null),menu=useRef(null);
  const close=focus=>{setPos(null);MENU_OPEN=false;if(focus&&btn.current)btn.current.focus({preventScroll:true});};
  useEffect(()=>{if(!pos)return;MENU_OPEN=true;
    const first=menu.current&&menu.current.querySelector("button");if(first)first.focus({preventScroll:true});
    const down=e=>{if(menu.current&&!menu.current.contains(e.target)&&btn.current&&!btn.current.contains(e.target))close(false);};
    const key=e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close(true);return;}
      if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();const bs=Array.from(menu.current.querySelectorAll("button")),k=bs.indexOf(document.activeElement);
        const j=k<0?0:(k+(e.key==="ArrowDown"?1:bs.length-1))%bs.length;bs[j].focus();}
      if(e.key==="Tab")close(false);};
    const sc=e=>{if(menu.current&&menu.current.contains(e.target))return;close(false);};
    document.addEventListener("mousedown",down);document.addEventListener("touchstart",down);window.addEventListener("keydown",key,true);
    window.addEventListener("scroll",sc,true);window.addEventListener("resize",sc);
    return()=>{document.removeEventListener("mousedown",down);document.removeEventListener("touchstart",down);window.removeEventListener("keydown",key,true);
      window.removeEventListener("scroll",sc,true);window.removeEventListener("resize",sc);MENU_OPEN=false;};},[pos]);
  const toggle=()=>{if(pos){close(true);return;}const r=btn.current.getBoundingClientRect();setPos({top:Math.round(r.bottom+4),right:Math.max(8,Math.round(window.innerWidth-r.right))});};
  return h(React.Fragment,null,
    h("button.iconbtn.rowmenu",{ref:btn,type:"button","aria-label":label||"More","aria-haspopup":"menu","aria-expanded":String(!!pos),onClick:toggle},h(Icon,{d:ICON.more})),
    pos?h("div.menu",{ref:menu,role:"menu",style:{top:pos.top,right:pos.right}},items.map((it,i)=>h("button",{key:i,type:"button",role:"menuitem",onClick:()=>{close(true);it.run();}},it.label))):null);
}
/* grey blocks in the shape of the content; they do not shimmer */
function Skeleton({shape}){
  const b=(cls,k)=>h("i",{key:k,className:"sk "+cls});
  const body=shape==="today"?h("div.skgrid",null,h("div",null,b("w30",1),b("h30 w60",2),b("bar",3),b("stop",4),b("stop",5),b("stop",6)),h("div",null,b("card",7),b("card short",8))):
    shape==="cards"?h("div",null,h("div.skrow2",null,b("card",1),b("card",2)),[3,4,5,6,7,8].map(k=>b("row",k))):
    h("div",null,b("h30 w60",1),b("card short",2),[3,4,5,6,7].map(k=>b("row",k)));
  return h("div.skel",{"aria-busy":"true","aria-label":"Loading"},body);
}
/* ---- the road to the exam: the six milestones as stops (shell, under the app bar) ---- */
const MILE_SHORT={M0:"First mock",M1:"Reading",M2:"Coverage",M3:"Mistakes cleared",M4:"Mock form",M5:"Book the exam"};
const MILE_MEANS={M0:"One cold timed mock shows where you really stand. No preparation before it.",
  M1:"The Italian wording should cost you at most one error a mock. Save the words you do not know.",
  M2:"Every chapter has 40 answers of your own, enough to trust its error rate, and few errors.",
  M3:"Your list of open mistakes is short and your expected exam errors are low.",
  M4:"Your timed mocks pass, on average and with time to spare.",
  M5:"Your last 10 mocks pass with margin: then book the exam about 3 weeks out."};
const mileNow=x=>x.id==="M1"?pct(x.progress)+" of the way":String(x.detail).split(" · ")[0];
function mileToGo(x,m){
  if(x.id==="M0")return"take your first cold mock";
  const n=/^(\d+) of (\d+)/.exec(x.detail);
  if(x.id==="M2"&&n)return(+n[2]-n[1])+" chapters to go";
  if(x.id==="M3")return m.open.length>10?(m.open.length-10)+" open mistakes to clear":"expected errors down to 2.5 (now "+m.E.toFixed(1)+")";
  return mileNow(x);
}
// the conditions of each milestone with your numbers, from the model as it is (the same rules as milestones())
function mileChecks(B,m,id){
  const R=m.R,rd=m.reading,C=B.chapters.length;
  const ex=m.ready.mocks,l5=ex.slice(-5);
  const c=(t,v,ok)=>({t,v,ok:!!ok});
  if(id==="M0")return[c("One timed mock, no English, no revision before",m.ready.mocks.length+" taken",m.ready.mocks.length>=1)];
  if(id==="M1"){const r5=m.ready.mocks.slice(-5),ok=r5.filter(t=>t.fresh!==false&&wordingErrs(t,m.prefs)<=1).length;return[
    c("5 fresh mocks without English, each with at most 1 error tagged Italian wording",ok+" of 5",ok===5&&r5.length===5),
    c("Your words list: the Italian words you did not know",m.reading.words+" saved",m.reading.words>0)];}
  if(id==="M2"){const ok=B.chapters.filter((_,i)=>R.rawC[i]>=40&&R.pc[i]<=(B.quota[i]>=1.4?0.07:0.10)).length,few=B.chapters.filter((_,i)=>R.rawC[i]<40).length;return[
    c("Every chapter: 40 answers and at most 10% wrong (7% for the chapters with 2 questions)",ok+" of "+C+" chapters",ok===C),
    c("Chapters with fewer than 40 answers",few?few+" left":"none",!few)];}
  if(id==="M3")return[c("10 or fewer open mistakes",m.open.length+" open",m.open.length<=10),c("2.5 or fewer errors expected",m.E.toFixed(1)+" now",m.E<=2.5)];
  const g5=l5.filter(t=>t.errors<=3).length,mean5=l5.length?l5.reduce((a,t)=>a+t.errors,0)/l5.length:null;
  if(id==="M4")return[c("5 scored mocks (without English)",l5.length+" of 5",l5.length===5),
    c("4 of the last 5 with 3 errors or fewer",g5+" of "+l5.length,l5.length===5&&g5>=4),
    c("2.0 errors or fewer on average",mean5===null?"no mocks yet":mean5.toFixed(1),mean5!==null&&mean5<=2&&l5.length===5),
    c("Each finished with 3 minutes to spare",l5.every(t=>t.secs===undefined||t.secs<=EXAM_SECS-180)?"yes":"not yet",l5.length===5&&l5.every(t=>t.secs===undefined||t.secs<=EXAM_SECS-180))];
  return bookingChecks(m);
}
function mileAction(m,id){
  if(id==="M3")return{kind:"mistakes",label:"Review your mistakes"};
  if(id==="M4"||id==="M5"||(id==="M1"&&m.miles[0].done&&!m.miles[1].done&&m.reading.examN<60))return{kind:"mock",label:"Take a timed mock"};
  return{kind:"round",label:"Start the next round"};
}
function examLine(m){
  const t=m.time;if(!t)return"";
  if(t.booked&&!t.booked.past)return"Exam booked "+fmtDate(t.booked.date);
  if(t.ready)return"Ready to book the exam";
  return m.R.raw>=30?"Exam about "+fmtDate(t.exam):"";
}
// a stretch of the road: the fill and the "You are here" pin grow only when the value changed since it was last shown (none on first render)
function RoadFill({id,v,pin}){
  const p=useChanged("road:"+id,v),w=Math.round(100*p)+"%";
  return h(React.Fragment,null,h("i",{style:{width:w}}),
    pin?h("span",{className:"erpin"+(p>0.5?" r":""),style:{left:w}},h("span.erpintag",null,pin)):null);
}
function ExamRoad({m,onOpen}){
  if(!m)return h("div.examroad.wait",null,h("ol.erstops",{"aria-hidden":"true"},["M0","M1","M2","M3","M4","M5"].map((id,i)=>
      h("li",{key:id,className:"erstop later"},h("span.erseg",null),h("span.erbtn",null,h("span.erkm",null,i),h("span.erlab",null,h("b",null,id)," "+MILE_SHORT[id]))))),
    h("p.ercap",null,"The road to the exam: six milestones. It fills in once your answers load."));
  const miles=m.miles,cur=currentMile(miles),ci=cur?miles.indexOf(cur):miles.length,nx=cur?miles.slice(ci+1).find(x=>!x.done)||null:null,ex=examLine(m);
  return h("nav.examroad",{"aria-label":"Road to the exam"},
    h("ol.erstops",null,miles.map((x,i)=>{const st=x.done?"done":i===ci?"now":"later",fill=x.done?1:i===ci?x.progress:0;
      const lab=x.id+" "+x.name+": "+(x.done?"reached":st==="now"?"you are here, "+mileNow(x):"later")+". Show what it takes";
      return h("li",{key:x.id,className:"erstop "+st,"aria-current":st==="now"?"step":undefined},
        h("span.erseg",{"aria-hidden":"true"},h(RoadFill,{id:x.id,v:fill,style:{width:Math.round(100*fill)+"%"},pin:st==="now"?"You are here · "+mileNow(x):null})),
        h("button.erbtn",{type:"button","aria-label":lab,title:x.id+" "+x.name,onClick:e=>onOpen(x.id,e.currentTarget)},
          h("span.erkm",{"aria-hidden":"true"},x.done?h(Icon,{d:ICON.check,size:14}):i),
          h("span.erlab",{"aria-hidden":"true"},h("b",null,x.id),h("span.lab-name",null," "+MILE_SHORT[x.id]))));})),
    h("p.ercap",null,cur?["You are at ",h("b",{key:"b"},cur.id+" "+cur.name),": "+mileToGo(cur,m)+".",nx?" Next: "+nx.id+" "+nx.name+".":""]:"Every milestone is reached.",
      ex?h("span.erexam",{key:"e"}," · "+ex):null));
}
/* what a milestone takes, opened from the road or from Progress: a popover on a big screen, a sheet on a phone */
function MilePanel({B,m,id,anchor,onClose,onAct}){
  const ref=useRef(null),x=m.miles.find(z=>z.id===id),cur=currentMile(m.miles);
  const [at,setAt]=useState(null);
  useEffect(()=>{const d=ref.current;if(!d)return;
    if(anchor&&window.innerWidth>=720){const r=anchor.getBoundingClientRect(),w=Math.min(400,window.innerWidth-32);
      setAt({top:Math.round(Math.min(r.bottom+8,window.innerHeight-200)),left:Math.round(Math.max(16,Math.min(r.left+r.width/2-w/2,window.innerWidth-w-16))),width:w});}
    if(d.showModal&&!d.open){try{d.showModal();}catch(e){}}},[]);
  if(!x)return null;
  const close=()=>{const d=ref.current;if(d&&d.open&&d.close)d.close();else onClose();};
  const st=x.done?"done":cur&&cur.id===x.id?"now":"later",act=st==="now"?mileAction(m,x.id):null;
  const checks=mileChecks(B,m,x.id),prev=m.miles[m.miles.indexOf(x)-1];
  return h("dialog.milepanel",{ref,"aria-labelledby":"mp-h",onClose,onClick:e=>{if(e.target===ref.current)close();},style:at?{position:"fixed",margin:0,top:at.top,left:at.left,width:at.width}:undefined},
    h("div.mpin",null,
      h("div.mphead",null,h("h2",{id:"mp-h"},x.id+" · "+x.name),
        h("span",{className:"badge "+(st==="done"?"pass":st==="now"?"":"tag")},st==="done"?[h(Icon,{key:"i",d:ICON.check,size:14}),"Reached"]:st==="now"?"You are here":"Later"),
        h("button.iconbtn",{type:"button","aria-label":"Close",onClick:close},h(Icon,{d:ICON.close}))),
      h("p.mpmeans",null,MILE_MEANS[x.id]),
      h("h3",null,"To pass it"),h("p.mpgoal",null,x.goal),
      h("ul.mpchecks",null,checks.map((c,i)=>h("li",{key:i,className:c.ok?"ok":""},
        h("span.mpic",null,h(Icon,{d:c.ok?ICON.check:ICON.dot,size:16})),
        h("span.mpt",null,c.t),h("span.mpv",null,c.ok?c.v:[c.v,h("span.sr-only",{key:"s"}," (still needed)")])))),
      st!=="done"?h("div.mpbar",null,h("div.mbar",null,h(Fill,{k:"bar:panel:"+x.id,v:x.progress})),h("span.num",null,pct(x.progress)+" of the way")):null,
      act?h("div.nav-row",null,h("button.btn",{type:"button",onClick:()=>{close();onAct(act.kind);}},act.label),h("button.btn.ghost",{type:"button",onClick:close},"Close")):
        st==="later"&&prev&&!prev.done?h("p.note",null,"Work on "+(cur?cur.id+" "+cur.name:prev.id+" "+prev.name)+" first; the plan moves you here after it."):null));
}
/* Today's rail and Progress: the other milestones as small kilometre stones; Progress: a road with six */
function Milestones({miles,compact,sel,onSel,onOpen}){
  const cur=currentMile(miles);
  const stone=(x,i,extra)=>{const st=x.done?"done":cur&&cur.id===x.id?"now":"later";
    const lab=x.id+" "+x.name+": "+(x.done?"reached":st==="now"?"you are here, "+mileNow(x):x.detail);
    return h("button",Object.assign({key:x.id,type:"button",className:"kmstone "+st,title:lab,"aria-label":lab},extra),x.done?h(Icon,{d:ICON.check,size:14}):i);};
  if(compact)return h("div.milerow",null,miles.map((x,i)=>cur&&x.id===cur.id?null:stone(x,i,{onClick:e=>onOpen&&onOpen(x.id,e.currentTarget)})));
  const ci=cur?miles.indexOf(cur):miles.length;
  return h("div.mroad",null,h("ol",null,miles.map((x,i)=>h("li",{key:x.id,className:(x.done?"done":i===ci?"now":"later")},
    h("span.mseg",{"aria-hidden":"true"},h(Fill,{k:"bar:mroad:"+x.id,v:x.done?1:i===ci?x.progress:0})),
    stone(x,i,{"aria-pressed":String(sel===x.id),onClick:()=>onSel(x.id)}),
    h("span.mlab",{"aria-hidden":"true"},x.id)))));
}
const TABS=[["today","Today","route"],["practice","Practice","target"],["mistakes","Mistakes","list-x"],["progress","Progress","bars"],["deck","Deck","cards"]];
function StatusDot({link,save,pending}){
  const st=save==="failed"?"bad":link==="error"?"off":save==="saving"?"saving":link==="connecting"?"conn":link==="local"?"local":"live";
  const word={bad:"not saved",off:"offline",saving:"saving",conn:"connecting",local:"this browser",live:"live"}[st];
  const full=(LINK_LABEL[link]||link)+(save?" · "+save:"")+(pending?" · "+pending+" session"+(pending>1?"s":"")+" not sent yet":"");
  return h("details.status2",null,h("summary",{"aria-label":"Connection: "+full},h("span",{className:"sdot "+st}),h("span.sword",null,word),
    pending?h("span.pendpill",null,pending+" not sent"):null),h("div.statuspop",null,full));
}
/* the app bar: brand, the one tab list (in the bar from 720 px, fixed to the bottom below), status and three icon buttons */
function AppBar({view,go,link,save,pending,theme,toggleTheme,textSize,cycleText,openSettings,dueDot,blocked}){
  const tabKey=(e,i)=>{if(e.key!=="ArrowRight"&&e.key!=="ArrowLeft")return;e.preventDefault();
    const j=(i+(e.key==="ArrowRight"?1:TABS.length-1))%TABS.length;go(TABS[j][0]);const el=document.getElementById("tab-"+TABS[j][0]);if(el)el.focus();};
  return h("header.appbar",null,
    h("span.brand",null,"Revenge Round"),
    h("nav.tabs",{role:"tablist","aria-label":"Sections"},TABS.map(([k,label,ic],i)=>h("button",{key:k,id:"tab-"+k,type:"button",role:"tab","aria-selected":String(view===k),
        "aria-controls":"panel-"+k,tabIndex:view===k?0:-1,onClick:()=>go(k),onKeyDown:e=>tabKey(e,i)},
      h("span.tabico",null,h(Icon,{d:ICON[ic]})),h("span.tablab",null,label),
      k==="mistakes"&&dueDot?h("span.dot",{role:"img","aria-label":"reviews due"}):null,
      k==="deck"&&blocked?h("span.cnt",{"aria-label":blocked+" blocked"},blocked):null))),
    h("div.abright",null,h(StatusDot,{link,save,pending}),
      h("button.iconbtn.aa",{type:"button",onClick:cycleText,"aria-label":"Text size: "+TEXT_LABEL[textSize]+". Change",title:"Text size: "+TEXT_LABEL[textSize]},"Aa"),
      h("button.iconbtn.themebtn",{type:"button",onClick:toggleTheme,"aria-label":theme==="dark"?"Switch to light colours":"Switch to dark colours",title:"Light or dark colours"},h(Icon,{d:theme==="dark"?ICON.sun:ICON.moon})),
      h("button.iconbtn",{type:"button",onClick:openSettings,"aria-label":"Settings",title:"Settings"},h(Icon,{d:ICON.gear}))));
}
/* the settings sheet: a modal <dialog> (top layer, focus trap, Esc). Every control saves when it changes; typed fields 400 ms later, flushed on close */
function SettingsSheet({prefs,savePrefs,theme,setTheme,onClose}){
  const ref=useRef(null);
  const [vals,setVals]=useState({budget:prefs.budget||BUDGET_DEFAULT,buffer:prefs.buffer===undefined?21:prefs.buffer,examDate:prefs.examDate||""});
  const [ticks,setTicks]=useState({});
  const pend=useRef({}),timer=useRef(null),alive=useRef(true);
  const tick=k=>{if(!alive.current)return;setTicks(t=>Object.assign({},t,{[k]:1}));setTimeout(()=>{if(alive.current)setTicks(t=>{const n=Object.assign({},t);delete n[k];return n;});},1500);};
  const save=(patch,k)=>Promise.resolve(savePrefs(patch)).then(()=>tick(k),()=>{});
  const clampV=(k,v)=>k==="budget"?Math.max(5,+v||25):k==="buffer"?Math.max(0,+v||0):(v||null);
  const flush=()=>{clearTimeout(timer.current);const p=pend.current;pend.current={};const ks=Object.keys(p);if(!ks.length)return;
    const patch={};ks.forEach(k=>{patch[k]=clampV(k,p[k]);});ks.forEach(k=>save(patch,k));};
  const flushRef=useRef(flush);flushRef.current=flush;
  const typed=(k,v)=>{setVals(x=>Object.assign({},x,{[k]:v}));pend.current[k]=v;clearTimeout(timer.current);timer.current=setTimeout(()=>flushRef.current(),400);};
  useEffect(()=>{const d=ref.current;if(d&&d.showModal&&!d.open){try{d.showModal();}catch(e){}}
    return()=>{flushRef.current();alive.current=false;};},[]);
  const close=()=>{flush();const d=ref.current;if(d&&d.open&&d.close)d.close();else onClose();};
  const ok=k=>ticks[k]?h("span.saved",{role:"status"},h(Icon,{d:ICON.check,size:14}),"saved"):null;
  const field=(k,label,ctl,hint)=>h("div.field",{key:k},h("div.flabel",null,h("span",{id:"f-"+k},label),ok(k)),ctl,hint?h("p.fhint",null,hint):null);
  const seg=(k,label,options,value,onChange,hint)=>field(k,label,h(Segmented,{label,options,value,onChange}),hint);
  const pick=k=>v=>save({[k]:v},k);
  const hiddenN=Object.keys(prefs.hidden||{}).length,mk=marksPref(prefs);
  const [motion,setMotion]=useState(()=>document.documentElement.dataset.motion==="reduced"?"reduced":"system");
  const pickMotion=v=>{setMotion(v);const de=document.documentElement;if(v==="reduced")de.setAttribute("data-motion","reduced");else de.removeAttribute("data-motion");
    try{localStorage.setItem("patente-motion",v);}catch(e){}tick("motion");};
  return h("dialog.sheet",{ref,"aria-labelledby":"settings-h",onClose:()=>{flush();onClose();},onClick:e=>{if(e.target===ref.current)close();}},
    h("div.sheetin",null,
      h("div.sheethead",null,h("h2",{id:"settings-h"},"Settings"),
        h("button.iconbtn.sclose",{type:"button","aria-label":"Close settings",onClick:close},h(Icon,{d:ICON.close})),
        h("button.btn.text.sdone",{type:"button",onClick:close},"Done")),
      h("div.sheetbody",null,
        seg("textSize","Text size",[["normal","Normal"],["large","Large"],["xlarge","Extra large"]],TEXT_LABEL[prefs.textSize]?prefs.textSize:"normal",pick("textSize")),
        field("budget","Daily budget (min)",h("input",{type:"number",min:5,max:240,value:vals.budget,"aria-labelledby":"f-budget",onChange:e=>typed("budget",e.target.value),onBlur:flush}),
          "Today's route is sized to this."),
        field("examDate","Exam date (booked or target)",h("input",{type:"date",value:vals.examDate,"aria-labelledby":"f-examDate",onChange:e=>typed("examDate",e.target.value),onBlur:flush})),
        field("buffer","Booking buffer (days)",h("input",{type:"number",min:0,max:60,value:vals.buffer,"aria-labelledby":"f-buffer",onChange:e=>typed("buffer",e.target.value),onBlur:flush}),
          "Days added between being ready and the tentative exam date."),
        field("revise","Revision suggestions",h("button.switch",{type:"button",role:"switch","aria-checked":String(prefs.revise!==false),"aria-labelledby":"f-revise",
            onClick:()=>save({revise:prefs.revise===false},"revise")},h("span.knob")),
          "Off: no revision stop on Today and no “Revise first” badges. Revision cards still open from Practice and Mistakes."),
        seg("en","English meaning",[["tap","On tap"],["always","Always"],["off","Off"]],prefs.en||"tap",pick("en"),
          "An EN button under each statement, or always shown. It is the meaning of the Italian, not a hint."),
        seg("enMock","English in mocks",[[false,"Off (like the exam)"],[true,"On"]],!!prefs.enMock,pick("enMock"),
          "The exam has no English. A mock where you open it does not count toward your last 3."),
        seg("marks","Reading marks",[["after","After I answer"],["always","Always (training wheels)"],["off","Off"]],mk,pick("marks"),
          mk==="always"?"The exam has no marks. Use this for a week at most.":"The exam has no marks."),
        seg("theme","Colours",[["light","Light"],["dark","Dark"]],theme,v=>{setTheme(v);tick("theme");}),
        seg("motion","Motion",[["system","System"],["reduced","Reduced"]],motion,pickMotion,
          motion==="reduced"?"No movement: screens, answers and bars change at once.":"Small movements show what changed. Reduced on your device turns them off here too."),
        hiddenN?field("hidden","Hidden suggestions",h("button.btn.ghost",{type:"button",onClick:()=>save({hidden:null},"hidden")},
          "Show "+hiddenN+" hidden suggestion"+(hiddenN>1?"s":"")+" again")):null)));
}
/* first visit only: three lines on how the plan works */
function IntroCard({onClose}){
  return h("section.intro",{"aria-labelledby":"intro-h"},
    h("div.introhead",null,h("b",{id:"intro-h"},"How this works"),h("button.bclose",{type:"button","aria-label":"Close",onClick:onClose},h(Icon,{d:ICON.close,size:18}))),
    h("ol",null,h("li",null,"Answer the baseline: 120 questions over a few days."),h("li",null,"The plan then targets your weak spots and your reading traps."),
      h("li",null,"Timed mocks start when you are ready.")));
}
/* rule notes: only the ones about this topic, not every note of the chapter */
const NOTE_STOP=new Set(["segna","strad","veico","condu","della","delle","degli","quand","sempr","senza","verso","dopo","prima","quest","quell","their","about","there","which","before","sente","never","every","alway"]);
const stems=t=>[...new Set(String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z]+/).filter(w=>w.length>=4).map(w=>w.slice(0,5)).filter(w=>!NOTE_STOP.has(w)))];
function notesFor(ch,subNames){   // ch: chapter; subNames: the subtopics in question. Returns {hit, other}
  const ks=stems(subNames.join(" ")),hit=[],other=[];
  ((NOTES&&NOTES.rules)||[]).forEach(r=>{
    const tt=new Set(stems(r.title)),bb=new Set(stems(r.html.replace(/<[^>]+>/g," ")));
    const t=ks.filter(k=>tt.has(k)).length,b=ks.filter(k=>bb.has(k)).length,inCh=r.ch.indexOf(ch)>-1;
    // a hit must share a word with the subtopic in its title, so "Your note: <title>" is always about the question;
    // notes that only mention it in the body stay with the chapter's other notes
    if(ks.length&&t)hit.push({r,sc:3*t+b});else if(inCh)other.push({r,sc:0});});
  hit.sort((a,b)=>b.sc-a.sc);
  return{hit:hit.map(x=>x.r),other:other.map(x=>x.r)};
}
// lines that quote an old mock question about a picture are dropped (the picture is not here); the mock code is cut
const noteHtml=html=>html.replace(/<(p|li)>((?:(?!<\/\1>).)*)<\/\1>/g,(all,tag,inner)=>/raffigurat|figur|\bsign was\b/i.test(inner.replace(/<[^>]+>/g,""))&&/→\s*[A-Z]\d{1,2}\b/.test(inner)?"":all)
  .replace(/→\s*([A-Z]\d{1,2}):\s*/g,"Past mock: ").replace(/\s*\((?:you missed this[^)]*?)\bin [A-Z]\d{1,2} alone\)/g," (you missed this often)");
/* the revision card: a chapter or a few subtopics, before practice or after errors. Notes first, then true statements, then your errors */
function Revision({B,m,target,onTest,onDone,doneLabel,skipLabel,onSkip,savePrefs}){
  const ch=target.ch,chap=B.chapters[ch],R=m.R;
  const opened=useRef(Date.now());
  const subs=(target.subs&&target.subs.length?target.subs:chap.subs.map((_,s)=>s));
  const rated=subs.map(s=>({s,p:subRate(R,ch,s),x:R.sub[subKey(ch,s)],n:(B.bySub[subKey(ch,s)]||[]).length})).sort((a,b)=>b.p-a.p||b.n-a.n);
  const nf=notesFor(ch,(target.subs&&target.subs.length?target.subs:[]).map(s=>chap.subs[s]));
  const tsubs=target.subs&&target.subs.length?target.subs:[],hid=r=>tsubs.some(s=>noteHidden(m.prefs,subKey(ch,s),r.title));   // "does not fit" moves a note to the others
  const notes=tsubs.length?nf.hit.filter(r=>!hid(r)):nf.hit.concat(nf.other),otherNotes=tsubs.length?nf.other.concat(nf.hit.filter(hid)):[];
  const sk1=tsubs.length===1?subKey(ch,tsubs[0]):null;
  const subSet=new Set(subs);
  const mist=m.M.items.filter(it=>it.ch===ch&&(!target.subs||!target.subs.length||subSet.has(it.sub))).sort((a,b)=>b.risk-a.risk).slice(0,10);
  const main=rated.slice().sort((a,b)=>b.n-a.n).slice(0,5);
  const truths=main.map(x=>{const pool=(B.bySub[subKey(ch,x.s)]||[]).filter(i=>B.q[i][2]===1&&B.q[i][6]);return pool.length?pool[Math.floor(pool.length/2)]:null;}).filter(i=>i!==null);
  const words=B.trap[ch]||[];
  const mk=marksPref(m.prefs)!=="off";
  const spent=()=>Math.min(15*60000,Date.now()-opened.current);
  const testItems=()=>{const out=[],used=new Set();let k=0;
    while(out.length<8&&k<60){const x=rated[k%Math.min(rated.length,4)];const pool=(B.bySub[subKey(ch,x.s)]||[]).filter(i=>B.q[i][6]&&!used.has(i));
      if(pool.length){const i=pool[Math.floor(Math.random()*pool.length)];used.add(i);out.push(i);}k++;}
    return shuffle(out);};
  const prim=onTest?{label:"Test me on this · 8",run:()=>onTest(testItems(),spent())}:onDone?{label:doneLabel||"Done",run:()=>onDone(spent())}:null;
  const ghosts=[onTest&&onDone?{label:doneLabel||"Done",run:()=>onDone(spent())}:null,onSkip?{label:skipLabel||"Skip",run:onSkip}:null].filter(Boolean);
  const mins=Math.max(3,Math.min(10,Math.round((notes.length?2:0)+truths.length*0.5+mist.length*0.4)));
  return h("div.revision",null,
    h("div.revmain",null,
      h("span.eyebrow",null,(target.kind==="first"?"Revise before your first try":"Revision")+" · about "+mins+" min"),
      h("h2.rtitle",null,target.name),
      target.why?h("p.rwhy",null,cap(target.why)):null,
      h("section.rsect",null,h("h3",null,"Your notes on this topic"),
        notes.length?notes.map((r,i)=>h(NoteFold,{key:r.title,note:r,open:i===0,sk:sk1,savePrefs})):
          h("p.note",null,"No note of yours on this topic: read the true statements below."),
        otherNotes.length?h("details.othernotes",null,h("summary",null,"Other notes for "+chap.name+" · "+otherNotes.length),
          otherNotes.map(r=>h(NoteFold,{key:r.title,note:r}))):null),
      truths.length?h("section.rsect",null,h("h3",null,"True statements to read once"),
        truths.map(i=>h(StatementRow,{key:i,q:B.q[i],marks:mk,sub:"VERO · "+chap.subs[B.q[i][4]]}))):null,
      mist.length?h("section.rsect",null,h("h3",null,"Your past errors here"),
        mist.map((it,i)=>{const q=it.qi>=0?B.q[it.qi]:null,c=it.cards&&it.cards[0];
          return h(StatementRow,{key:i,q,card:q?null:c,marks:mk,sub:["it is ",h("b",{key:"b"},q?vf(q[2]):vf(c.answer))," · "+it.source+(it.tags.length?" · "+it.tags.join(","):"")]},
            c&&c.rule?h("span.rule.small",{dangerouslySetInnerHTML:{__html:c.rule}}):null);})):null),
    h("aside.revside",null,
      h("section.rsect.first",null,h("h3",null,target.subs&&target.subs.length?"Subtopics":"Subtopics · weakest first"),
        h("ul.rsubs",null,rated.slice(0,10).map(x=>h("li",{key:x.s},h("span",null,chap.subs[x.s]),
          h("span.num",{style:{color:x.x&&(x.x.raw||x.x.sn)?tone(x.p):"var(--ink-3)"}},x.x&&x.x.raw?pct(x.p)+" · "+x.x.raw:x.x&&x.x.sn?"SIDA "+x.x.sw+" of "+x.x.sn:"not tried"))))),
      words.length?h("section.rsect",null,h("h3",null,"Trap words in this chapter"),
        h("table.words",null,h("tbody",null,words.slice(0,14).map(([it,en])=>h("tr",{key:it},h("td",{lang:"it"},h("b",null,it)),h("td",null,en)))))):null,
      prim||ghosts.length?h("div.revbar",null,
        prim?h("button.btn.big",{type:"button","data-primary":"",onClick:prim.run},prim.label,h("kbd",null,"Enter")):null,
        ghosts.map((g,i)=>h("button.btn.ghost",{key:i,type:"button",onClick:g.run},g.label))):null));
}

/* one session: any list of blocks, a mock exam, or a short test */
// a running session is kept on this device after every answer: a reload or a closed tab loses nothing
const LIVE="patente-live-v1";
const liveRead=()=>{try{return JSON.parse(localStorage.getItem(LIVE)||"null");}catch(e){return null;}};
const liveWrite=o=>{try{localStorage.setItem(LIVE,JSON.stringify(o));return true;}catch(e){return false;}};
const liveClear=()=>{try{localStorage.removeItem(LIVE);}catch(e){}};
function specQueue(spec){const q=[];spec.blocks.forEach((b,bi)=>b.items.forEach(it=>q.push(Object.assign({bi},it))));return q;}
function sessionRows(B,queue,ans,cards){
  return queue.map((it,k)=>{const q=it.qi!==undefined?B.q[it.qi]:null,card=it.card?cards.find(c=>c.id===it.card)||null:null;
    return{k,it,q,card,right:q?(q[2]?"V":"F"):card?card.answer:null,a:ans[k]};});
}
function sessionEvents(rows,spec,ts){   // a blank says nothing about what you know: it is not logged
  return rows.filter(r=>r.q&&r.a).map(r=>{
    const ok=r.a.pick===r.right?1:0;
    const changed=r.a.first!==r.a.pick?(r.a.first===r.right?1:2):0;
    const ev=[r.q[5],ok,r.a.ms||0,changed,r.it.mode||spec.mode,r.a.ts||ts];
    if(typeof r.it.risk==="number"&&r.it.risk>=0&&r.it.risk<=1)ev.push(r.it.risk);   // what the model expected, to check it later
    return ev;});
}
function saveLeftover(B,live,cards){   // an unfinished session: its answers count, a mock is not scored
  liveClear();
  const spec=live.spec,rows=sessionRows(B,specQueue(spec),live.ans||{},cards),ts=live.last||Date.now();
  const events=sessionEvents(rows,spec,ts);
  if(!events.length&&!((live.active||0)+(live.revMs||0)>5000))return Promise.resolve(null);
  return queueBatch({day:lday(live.start),session:{id:live.sid,start:live.start,end:ts,activeMs:(live.active||0)+(live.revMs||0),
    mode:spec.mode,title:(spec.title||"Session")+" (unfinished)",unfinished:1},events});
}

/* the question screen's parts (4.1, 4.4, 7.3, 7.4) */
function SessionBar({label,count,errs,quit,lane}){
  return h("div.sbar",null,
    h("button.sbx",{type:"button",onClick:quit,"aria-label":"Stop here and save",title:"Stop here and save"},h(Icon,{d:ICON.close})),
    h("span.sblabel",null,h("b",null,label)," · "+count,errs?" · "+errs+" wrong":""),
    lane);
}
// one dash per question, a gap between blocks; wrong is a broken dash, so right and wrong differ in shape, not only colour
function LaneBar({queue,pos,stateOf}){
  const groups=[];queue.forEach((it,k)=>{const g=groups[groups.length-1];if(g&&g.bi===it.bi)g.ks.push(k);else groups.push({bi:it.bi,ks:[k]});});
  if(queue.length>45)return h("div.lane",{"aria-hidden":"true"},groups.map(g=>{const st=g.ks[0],n=g.ks.length,f=pos>st+n-1?1:pos<st?0:(pos-st)/n;
    return h("span.lgrp.fill",{key:g.bi,style:{flex:n+" 1 0"}},h("i",{style:{width:Math.round(100*f)+"%"}}));}));
  return h("div.lane",{"aria-hidden":"true"},groups.map(g=>h("span.lgrp",{key:g.bi,style:{flex:g.ks.length+" 1 0"}},
    g.ks.map(k=>h("i",{key:k,className:stateOf(k)})))));
}
// VERO / FALSO: neutral before the answer; after it the pick has a tick or a cross, and on a wrong pick the other says "Correct answer"
function Answers({exam,a,right,show,locked,pick,rb}){
  const one=(p,label)=>{const pk=!!(a&&a.pick===p);let cls="pick-"+p.toLowerCase(),icon=null,sub=null;
    if(exam){if(pk){cls+=" sel";icon=ICON.dot;}}
    else if(show){if(pk){cls+=p===right?" was-ok":" was-no";icon=p===right?ICON.check:ICON.cross;}
      else if(a.pick!==right){cls+=" right";sub="Correct answer";}}
    if(locked)cls+=" locked";
    return h("button",{type:"button",className:cls,disabled:show||locked,"aria-pressed":exam?String(pk):undefined,onClick:()=>pick(p)},
      h("span.alab",null,icon?h(Icon,{d:icon,size:16,fill:icon===ICON.dot}):null,label,exam&&pk?h("span.sr-only",null," (your answer)"):null,!show&&!locked?h("kbd",null,p):null),
      sub?h("span.sub",null,sub):null);};
  return h("div",{className:"answers"+(rb?" rb":"")},one("V","VERO"),one("F","FALSO"));
}
// the reading cause of a wrong answer, in words (4.3)
const causeLine=c=>c.word==="non"?["This sentence has ",h("b",{key:"b"},"non"),". Read it once without the “non”, decide, then flip your answer."]:
  c.cls==="neg"?["This sentence turns on ",h("b",{key:"b"},c.word),c.gloss?" ("+c.gloss+").":"."]:
  ["This sentence has ",h("b",{key:"b"},c.word),c.gloss?" ("+c.gloss+")":"",". One exception is enough to make it false.",
    c.pct!==null?" In the question list, "+c.pct+"% of statements with “"+c.word+"” are false.":""];
/* the verdict (4.4): headline, reading cause, where, rule, a true statement, your note, how you missed it, next.
   A right answer shows the headline, where, the rule and next only */
function Verdict({vref,B,q,qi,card,right,a,rule,prefs,savePrefs,marks,stopNote,cause,found,tagOrder,setTagQ,last,onNext,why}){
  const [relMore,setRelMore]=useState(false);
  const ok=a.pick===right,sk=q?subKey(q[0],q[4]):"";
  const notes=q&&!ok&&!rule?notesFor(q[0],[B.chapters[q[0]].subs[q[4]]]).hit.filter(r=>!noteHidden(prefs,sk,r.title)).slice(0,2):[];
  const tg=q&&prefs.tags?prefs.tags[q[5]]:null;
  const rel=!ok&&q?(B.bySub[sk]||[]).filter(i=>i!==qi&&B.q[i][2]===1&&B.q[i][6]).slice(0,2):[];
  return h("div.verdict.v2.vin",{ref:vref,onAnimationEnd:settle("vin")},
    stopNote?h(Banner,{tone:"info"},stopNote):null,
    h("p",{className:"vhead2 "+(ok?"ok":"no")},h(Icon,{d:ok?ICON.check:ICON.cross,size:24,pl:1}),ok?"Correct":"Wrong · the answer is "+vf(right)),
    why?h("p.reason",null,h(Icon,{d:ICON.dot,size:12,fill:1}),"Why this question: "+why):null,
    q?h(WhyLine,{qid:q[5],prefs,savePrefs,fold:ok}):null,
    !ok&&cause?h("p.vcause",null,causeLine(cause)):null,
    found?h("p.vfound",null,found):null,
    q?h("p.where",null,h("span.badge",null,B.chapters[q[0]].name),B.chapters[q[0]].subs[q[4]]):card&&card.topic?h("p.where",null,h("span.badge",null,card.topic)):null,
    rule?h("p.rule",{dangerouslySetInnerHTML:{__html:rule}}):null,
    rel.length?h("div.vsect",null,h("h3",null,"A true statement on the same rule"),h(StatementRow,{q:B.q[rel[0]],marks}),
      rel.length>1?(relMore?h(StatementRow,{q:B.q[rel[1]],marks}):h("button.btn.text",{type:"button",onClick:()=>setRelMore(true)},"1 more")):null):null,
    notes.length?h("div.vsect",null,notes.map(r=>h(NoteFold,{key:r.title,note:r,label:"Your note: ",sk,savePrefs}))):null,
    !ok&&q?h("div.vsect",null,h("h3",{id:"howmiss"},"How did you miss it?"),h("div.tagchips",{role:"group","aria-labelledby":"howmiss"},
      tagOrder.map((t,j)=>h("button.chip",{key:t,type:"button","aria-pressed":String(tg===t),title:TAG_DESC[t],onClick:()=>setTagQ(q[5],t)},
        t+" · "+TAG_SHORT[t],h("kbd",null,j+1))))):null,
    h("div.vnext",null,h("button.btn.big",{type:"button",onClick:onNext},last?"Finish":["Next",h(Icon,{key:"i",d:ICON["chevron-right"],size:18})],h("kbd",{key:"k"},"Enter"))));
}

// the mock's question grid: 6 × 5 numbered buttons; memoised, so the 1 s clock does not rebuild it
const DotGrid=(React.memo||(f=>f))(function DotGrid({n,ans,pos,go}){
  return h("div.dotgrid",{role:"group","aria-label":"Questions"},Array.from({length:n},(_,j)=>h("button",{key:j,type:"button",
    className:(ans[j]?"done":"")+(j===pos?" cur":""),"aria-current":j===pos?"true":undefined,"aria-label":"Question "+(j+1)+(ans[j]?", answered":", open"),onClick:()=>go(j)},j+1)));
});
function MockConfirm({r}){
  const fin=r.confirm==="finish",blank=r.n-r.nAns;
  return h("div.confirm",{role:"alertdialog","aria-label":fin?"Finish the mock":"Leave the mock"},
    h("p",null,fin?blank+" not answered. They count as errors.":"Leave this mock? It is not scored. Your "+r.nAns+" answer"+(r.nAns===1?"":"s")+" still count for practice."),
    h("div.nav-row",null,h("button.btn",{type:"button","data-keep":"",onClick:r.keep},"Keep going"),
      h("button.btn.ghost",{type:"button",onClick:fin?r.doFinish:r.doLeave},fin?"Finish anyway":"Leave")));
}
// the learn column of a mock: the grid, back / next, and Finish (filled once all 30 are answered)
function MockRail(r){
  const all=r.nAns>=r.n;
  return h("div.railin",null,
    h(DotGrid,{n:r.n,ans:r.ans,pos:r.pos,go:r.go}),
    h("p.dglegend",null,h("span.lg.done"),"answered",h("span.lg"),"open"),
    r.confirm?h(MockConfirm,{r}):h(React.Fragment,null,
      h("div.railnav",null,h("button.btn.ghost",{type:"button",disabled:r.pos===0,onClick:r.back},h(Icon,{d:ICON["chevron-left"],size:18}),"Back"),
        h("button.btn.ghost",{type:"button",disabled:r.last,onClick:r.next},"Next",h(Icon,{d:ICON["chevron-right"],size:18}),r.last?null:h("kbd",null,"Enter"))),
      h("button",{type:"button",className:"btn"+(all?"":" ghost")+" railfinish",onClick:r.finish},"Finish"),
      r.inSheet?h("button.btn.text",{type:"button",onClick:r.leave},"Leave the mock"):null));
}
// a phone: the same grid in a bottom sheet (<dialog>), with Finish and Leave
function QSheet({rail,onClose}){
  const ref=useRef(null);
  useEffect(()=>{const d=ref.current;if(d&&d.showModal&&!d.open){try{d.showModal();}catch(e){}}},[]);
  const close=()=>{const d=ref.current;if(d&&d.open&&d.close)d.close();else onClose();};
  const r=Object.assign({},rail,{inSheet:true,go:j=>{rail.go(j);close();}});
  return h("dialog.qsheet",{ref,"aria-label":"Questions of the mock",onClose,onClick:e=>{if(e.target===ref.current)close();}},
    h("div.qsin",null,h("div.qshead",null,h("b",null,"Questions · "+rail.nAns+" of "+rail.n+" answered"),
      h("button.iconbtn",{type:"button","aria-label":"Close",onClick:close},h(Icon,{d:ICON.close}))),
      h(MockRail,r)));
}
function Session({B,m,spec,resume,cards,saveCard,saveTest,savePrefs,prefs,say,onEnd,onSaved,onNext,onRevise,plan,sugg}){
  const [xpick,setXpick]=useState(0);
  const queue=useMemo(()=>specQueue(spec),[spec]);
  const exam=!!spec.exam,R0=resume||{};
  const [pos,setPos]=useState(Math.min(R0.pos||0,Math.max(0,queue.length-1)));
  const [ans,setAns]=useState(R0.ans||{});          // k -> {pick,first,ms,ts}
  const [shown,setShown]=useState(Date.now());
  const [now,setNow]=useState(Date.now());
  const [revDone,setRevDone]=useState(R0.revDone||{});  // block index -> true once its revision was read or skipped
  const [done,setDone]=useState(null);
  const startTs=useRef(R0.start||Date.now()),lastAct=useRef(Date.now()),active=useRef(R0.active||0),revMs=useRef(R0.revMs||0);
  const sid=useRef(R0.sid||newId(exam?"mock-":"s-")),finishing=useRef(false),warned=useRef(false);
  const [confirm,setConfirm]=useState(null);         // mock: "finish" | "leave", an inline confirm (no window.confirm)
  const [sheet,setSheet]=useState(false);             // mock on a phone: the question grid in a bottom sheet
  const timeUp=useRef(false),said=useRef({});
  const run=useRef(R0.run||{});                      // block index -> right answers in a row
  const [stopNote,setStopNote]=useState(null);       // {pos,text}: the early-stop message, for that one question
  const [announce,setAnnounce]=useState("");         // the persistent status line read by screen readers
  const nextAt=useRef(0);                            // Next is ignored until then: 600 ms after a wrong answer, 250 after a right one
  const pickFrom=useRef(Date.now()+200);             // V / F are ignored for the first 200 ms of a statement
  const [marksOn,setMarksOn]=useState(false);        // "Mark words" for this question
  const [picked,setPicked]=useState(()=>new Set());  // Reading block: the words tapped as traps (unit indexes)
  const [wmode,setWmode]=useState(false);             // "Words I don't know": tap words to save them; stays on until switched off
  const enPeeks=useRef((R0.enPeeks||[]).slice()),markPeeks=useRef((R0.markPeeks||[]).slice());   // positions where English / the marks were opened; older saves lack them
  const [peeks,setPeeks]=useState(0);
  const [storeFull,setStoreFull]=useState(false);
  const startPos=useRef(null);
  const verdictRef=useRef(null);
  const top=useRef(null);
  const toTop=()=>{if(top.current)requestAnimationFrame(()=>top.current&&top.current.scrollIntoView({block:"start",behavior:REDUCED()?"auto":"smooth"}));};
  const tick=()=>{const t=Date.now();active.current+=Math.min(60000,t-lastAct.current);lastAct.current=t;};
  const go=n=>{setConfirm(null);setPos(n);setShown(Date.now());setNow(Date.now());setStopNote(null);setMarksOn(false);setPicked(new Set());pickFrom.current=Date.now()+200;toTop();};
  const goLatest=useRef(null);goLatest.current=go;
  const goRef=useCallback(n=>goLatest.current(n),[]);
  const cur=queue[pos],blk=cur?spec.blocks[cur.bi]:null;
  const card=cur&&cur.card?cards.find(c=>c.id===cur.card):null;
  const q=cur&&cur.qi!==undefined?B.q[cur.qi]:null;
  const right=q?(q[2]?"V":"F"):card?card.answer:null;
  const a=ans[pos];
  const lockLeft=blk&&blk.lock&&!a?Math.max(0,blk.lock*1000-(now-shown)):0;
  if(startPos.current===null)startPos.current=pos;
  const dir=useRef({pos,back:false,first:true});if(dir.current.pos!==pos)dir.current={pos,back:pos<dir.current.pos,first:false};   // row 6: not on the first statement (the section fades up); a mock going back slides the other way
  // reading support (4.3): never in a mock; a Reading block trains finding the words yourself
  const readBlk=!exam&&!!(blk&&blk.lock),mp=marksPref(prefs),show=!exam&&!!a;
  const mMode=exam||mp==="off"?"off":"on";
  const findMode=readBlk&&mMode==="on";
  const marksShown=mMode==="on"&&(show||(!readBlk&&(mp==="always"||marksOn)));
  const canMark=!exam&&mp==="after"&&!readBlk&&!a&&!!(q||card);
  const cause=show&&a.pick!==right&&q?readingCause(q,B):null;
  const tagOrder=cause?["L","R","K","C","D"]:TAG_ORDER;   // a reading cause puts Italian and rushed first; nothing is pre-selected
  const addPeek=r=>{if(r.current.indexOf(pos)<0){r.current=r.current.concat([pos]);setPeeks(x=>x+1);}};
  const toggleMarks=()=>{if(!marksOn)addPeek(markPeeks);setMarksOn(!marksOn);};
  const words=(prefs&&prefs.words)||{};
  const canWords=!exam&&!!(q||card);
  function toggleWord(text,i,qid){const u=markUnits(text).find(x=>x.i===i);if(!u)return;const k=wkey(u.w||u.t);if(!k)return;
    const e=words[k];
    if(e){savePrefs({words:{[k]:null}});setAnnounce("Removed "+k+" from your words");return;}
    savePrefs({words:{[k]:{n:1,q:qid?[qid]:[],d:lday()}}});setAnnounce("Saved "+k+" to your words");}
  function removeWord(k){savePrefs({words:{[k]:null}});setAnnounce("Removed "+k+" from your words");}
  const togglePick=useCallback(i=>setPicked(st=>{const n=new Set(st);if(n.has(i))n.delete(i);else n.add(i);return n;}),[]);
  const left=exam?Math.max(0,EXAM_SECS-Math.floor((now-startTs.current)/1000)):0;
  useEffect(()=>{if(!(exam&&!done)&&!lockLeft)return;const t=setInterval(()=>setNow(Date.now()),exam?1000:200);return()=>clearInterval(t);},[exam,done,lockLeft>0]);
  useEffect(()=>{if(exam&&!done&&left<=0){timeUp.current=true;finish();}});
  // the clock says 5 minutes and 1 minute once each, in the status line
  useEffect(()=>{if(!exam||done)return;if(left<=60&&left>0&&!said.current[1]){said.current[1]=1;said.current[5]=1;setAnnounce("1 minute left");}
    else if(left<=300&&left>60&&!said.current[5]){said.current[5]=1;setAnnounce("5 minutes left");}},[exam&&left<=300,exam&&left<=60]);   // eslint-disable-line
  // a confirm takes the focus on "Keep going", so Enter or Esc cancels it
  useEffect(()=>{if(!confirm)return;const id=requestAnimationFrame(()=>{const b=Array.from(document.querySelectorAll(".confirm [data-keep]")).find(x=>x.offsetParent!==null);if(b)b.focus({preventScroll:true});});
    return()=>cancelAnimationFrame(id);},[confirm,sheet]);
  // keep the session on this device after every step
  useEffect(()=>{if(finishing.current||done)return;
    const ok=liveWrite({spec:Object.assign({},spec,{key:undefined,resume:undefined}),sid:sid.current,start:startTs.current,pos,ans,revDone,
      active:active.current,revMs:revMs.current,run:run.current,last:Date.now(),enPeeks:enPeeks.current,markPeeks:markPeeks.current});
    if(!ok&&!warned.current){warned.current=true;setStoreFull(true);}
  },[pos,ans,revDone,peeks]);   // eslint-disable-line
  // phone and narrow screens: the verdict is inserted at full height, then the page scrolls to it on the next frame
  useEffect(()=>{if(!show)return;const id=requestAnimationFrame(()=>{const el=verdictRef.current;
    if(el&&window.matchMedia&&window.matchMedia("(max-width:999px)").matches)el.scrollIntoView({block:"start",behavior:REDUCED()?"auto":"smooth"});});
    return()=>cancelAnimationFrame(id);},[show,pos]);
  const needRev=blk&&blk.revise&&!revDone[cur.bi]&&prefs.revise!==false&&!exam&&(queue.findIndex(x=>x.bi===cur.bi)===pos);

  function pick(p){
    if(!cur||done||lockLeft||finishing.current)return;
    if(!exam&&a)return;                              // practice: the first answer stands
    tick();
    const prev=ans[pos],ms=Math.min(60000,Date.now()-shown);
    setAns(Object.assign({},ans,{[pos]:{pick:p,first:prev?prev.first:p,ms:prev?prev.ms:ms,ts:prev?prev.ts:Date.now()}}));
    if(exam)return;   // a mock: the choice stays selected; the user moves on with Enter, the arrow or Next (no auto-advance)
    // early stop: enough right in a row in a weak-spot block
    const ok=p===right;run.current[cur.bi]=ok?(run.current[cur.bi]||0)+1:0;
    nextAt.current=Date.now()+(ok?250:600);
    setAnnounce(ok?"Correct.":"Wrong. The answer is "+vf(right)+".");
    if(blk.stopAfter&&run.current[cur.bi]>=blk.stopAfter){
      const e0=queue.findIndex((x,i)=>i>pos&&x.bi!==cur.bi),end=e0===-1?queue.length:e0;
      if(end>pos+1){run.current[cur.bi]=-999;run.current.skipTo=end;setStopNote({pos,text:blk.stopAfter+" right in a row: the rest of this block is skipped."});}
    }
  }
  function next(){
    if(Date.now()<nextAt.current)return;             // a double press cannot skip the verdict
    let n=pos+1;if(run.current.skipTo&&run.current.skipTo>pos){n=run.current.skipTo;run.current.skipTo=0;}
    if(n>=queue.length){finish();return;}
    go(n);
  }
  async function finish(){
    if(finishing.current)return;finishing.current=true;   // a double tap or the timer can call this twice
    tick();setConfirm(null);setSheet(false);
    const rows=sessionRows(B,queue,ans,cards);
    const counted=exam?rows:rows.filter(r=>r.a);
    if(!counted.length&&!revMs.current){liveClear();onEnd(null);return;}
    const wrong=counted.filter(r=>!r.a||r.a.pick!==r.right);
    const ts=Date.now(),t=lday(),events=sessionEvents(rows,spec,ts);
    const st=new Date(startTs.current);
    const name=exam?"MOCK-"+t.slice(5).replace("-","")+"-"+String(st.getHours()).padStart(2,"0")+String(st.getMinutes()).padStart(2,"0"):null;
    const secs=Math.min(EXAM_SECS,Math.floor((ts-startTs.current)/1000));
    const sess={id:sid.current,start:startTs.current,end:ts,activeMs:active.current+revMs.current,mode:spec.mode,title:spec.title};
    if(name)sess.testId=name;
    const changed=rows.filter(r=>r.a&&r.a.first!==r.a.pick);
    const aided=exam&&enPeeks.current.length>0;   // English opened in a mock: easier than the exam, so it is not scored (4.7)
    setDone({rows,counted,wrong,name,secs,changed:changed.length,hurt:changed.filter(r=>r.a.first===r.right).length,E0:m.E,aided,
      timeUp:exam&&timeUp.current,blanks:exam?rows.filter(r=>!r.a).length:0,
      enN:exam?enPeeks.current.length:enPeeks.current.filter(k=>ans[k]).length,markN:exam?0:markPeeks.current.filter(k=>ans[k]).length,   // of the answered ones
      mins:Math.round((active.current+revMs.current)/60000),saving:true});
    toTop();
    const res=queueBatch({day:lday(startTs.current),session:sess,events});
    liveClear();
    // the deck follows: a card answered here counts like a drill (blanks change nothing)
    const upd={};
    for(const r of counted){if(!r.a)continue;
      const cs=r.card?[r.card]:(r.q?cards.filter(c=>c.qid===r.q[5]):[]);
      for(const c0 of cs){const c=upd[c0.id]||c0,ok=r.a.pick===r.right,d=c.correctDays||[];
        const nc=Object.assign({},c,{seen:(c.seen||0)+1,last:t});
        if(ok){if(d.indexOf(t)<0)nc.correctDays=d.concat([t]);}else{nc.wrong=(c.wrong||0)+1;nc.correctDays=[];}
        upd[c0.id]=nc;}}
    const jobs=Object.values(upd).map(c=>saveCard(c));
    if(exam){   // what the booking rule needs: which questions and rules were missed, and whether the mock was fresh and timed
      const cut=startTs.current-14*864e5,seen14=new Set(m.ev.filter(e=>e[4]!=="sd"&&e[5]>=cut&&e[5]<startTs.current).map(e=>e[0]));
      const qs=rows.filter(r=>r.q).map(r=>r.q[5]),fresh=qs.length?qs.filter(x=>!seen14.has(x)).length/qs.length:1;
      const missed=wrong.filter(r=>r.q).map(r=>r.q[5]),missedSubs=[...new Set(wrong.filter(r=>r.q).map(r=>subKey(r.q[0],r.q[4])))];
      jobs.push(saveTest(Object.assign({id:name,date:t,errors:wrong.length,order:m.tests.length,secs,missed,missedSubs,fresh:fresh>=0.7,timed:true},aided?{aided:true}:{})));}
    const out=await Promise.all([res].concat(jobs));
    const r=out[0]||{};
    setDone(d=>Object.assign({},d,{saving:false,sent:!r.err,stored:r.stored!==false,err:r.err?r.err.message:""}));   // the Debrief shows a banner
    if(onSaved)onSaved();
  }
  function quit(){
    const n=Object.keys(ans).length;
    if(exam){if(!n)leaveMock();else askConfirm("leave");return;}
    if(!n&&!revMs.current){finishing.current=true;liveClear();onEnd(null);return;}
    finish();
  }
  function leaveMock(){finishing.current=true;setConfirm(null);setSheet(false);
    const l=liveRead();(l?saveLeftover(B,l,cards):Promise.resolve(null)).then(()=>onSaved&&onSaved());onEnd(null);}
  const narrow=()=>!!(window.matchMedia&&window.matchMedia("(max-width:999px)").matches);
  function askConfirm(c){setConfirm(c);if(narrow())setSheet(true);}
  function askFinish(){const blank=queue.length-Object.keys(ans).length;if(!blank)finish();else askConfirm("finish");}
  // keys: V / F answer, Enter or Space next, E English, Esc stop and save; in a mock the arrows and Enter move, Esc asks to leave
  useEffect(()=>{
    const f=e=>{if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||MENU_OPEN)return;const t=e.target;if(t&&/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))return;
      if(document.querySelector("dialog[open]"))return;   // Esc in the lightbox or the question sheet closes only that
      if(done||!cur||needRev)return;const k=e.key.toLowerCase();
      if(k==="v"||k==="f"){e.preventDefault();if(e.repeat||Date.now()<pickFrom.current)return;pick(k==="v"?"V":"F");}
      else if(k==="e"){e.preventDefault();window.dispatchEvent(new Event("en-toggle"));}
      else if(k==="m"){if(canMark){e.preventDefault();toggleMarks();}}
      else if(k==="w"){if(canWords){e.preventDefault();setWmode(x=>!x);}}
      else if(k==="escape"){e.preventDefault();if(exam&&confirm)setConfirm(null);else quit();}
      else if(exam&&k==="arrowright"&&pos<queue.length-1){e.preventDefault();go(pos+1);}
      else if(exam&&k==="arrowleft"&&pos>0){e.preventDefault();go(pos-1);}
      else if(exam&&(k==="enter"||k===" ")&&!(t&&t.tagName==="BUTTON")){e.preventDefault();if(e.repeat)return;if(pos<queue.length-1)go(pos+1);}   // never Finish on a key
      else if(!exam&&(k==="enter"||k===" ")&&a&&!(t&&t.tagName==="BUTTON")){e.preventDefault();next();}
      else if(!exam&&a&&q&&a.pick!==right&&/^[1-5]$/.test(k)){e.preventDefault();setTagQ(q[5],tagOrder[+k-1]);}};
    window.addEventListener("keydown",f);return()=>window.removeEventListener("keydown",f);});
  function setTagQ(k,tag){const cur_=prefs.tags&&prefs.tags[k];savePrefs({tags:{[k]:cur_===tag?null:tag}});}

  let body;
  if(done){
    const list=done.wrong.filter(r=>r.q).map(r=>({qi:B.byQid[r.q[5]],w:1})).filter(x=>x.qi!==undefined);
    const steps=onNext?endSteps(B,m,plan,sugg,list,{saving:done.saving,next:onNext,back:()=>onEnd(done),pick:xpick,cycle:()=>setXpick(x=>x+1)}):
      [{state:"now",title:"Back to Today",btns:[{label:"Back to Today",run:()=>onEnd(done)}]}];
    body=h(Debrief,{B,m,spec,exam,done,prefs,setTag:setTagQ,steps,list,onNext,onRevise});
  }else if(!cur){body=h(EmptyState,{title:"Nothing to answer",action:{label:"Back to Today",run:()=>{liveClear();onEnd(null);}}});}
  else if(needRev){
    body=h(Revision,{B,m,savePrefs,target:Object.assign({why:blk.why},blk.revise),doneLabel:"Start practice",skipLabel:"Skip, test me cold",
      onDone:ms=>{revMs.current+=ms;lastAct.current=Date.now();savePrefs({revised:{["ch:"+blk.revise.ch]:lday()}});setRevDone(x=>Object.assign({},x,{[cur.bi]:true}));setShown(Date.now());setNow(Date.now());pickFrom.current=Date.now()+200;toTop();},
      onSkip:()=>{lastAct.current=Date.now();setRevDone(x=>Object.assign({},x,{[cur.bi]:true}));setShown(Date.now());setNow(Date.now());pickFrom.current=Date.now()+200;}});
  }else{
    const nAns=Object.keys(ans).length;
    const rightOf=k=>{const it=queue[k];if(it.qi!==undefined)return B.q[it.qi][2]?"V":"F";const c=it.card?cards.find(x=>x.id===it.card):null;return c?c.answer:null;};
    const errs=exam?0:Object.keys(ans).filter(k=>ans[k].pick!==rightOf(+k)).length;
    const linked=q?cards.filter(c=>c.qid===q[5]&&c.rule):[];
    const rule=card&&card.rule?card.rule:linked.length?linked[0].rule:null;
    const ok=show&&a.pick===right;
    const blkStart=queue.findIndex(x=>x.bi===cur.bi),blkLen=blk.items.length;
    const last=pos>=queue.length-1;
    const text=q?q[1]:card?card.question:null,img=q&&q[3]?bankImg(q[3]):card&&card.img?card.img:null;
    const qidNow=q?q[5]:card&&card.qid||null;
    const wPicked=wmode&&text?new Set(markUnits(text).filter(u=>u.i!==undefined&&words[wkey(u.w||u.t)]).map(u=>u.i)):null;
    const find=wmode&&text?{picked:wPicked,toggle:i=>toggleWord(text,i,qidNow),v:Object.keys(words).length+":"+[...wPicked].join(",")}:findMode?{picked,toggle:a?null:togglePick}:null;
    const laneState=k=>{const r=ans[k]?(ans[k].pick===rightOf(k)?"ok":"no"):k<pos?"skip":"";return(k===pos?"cur ":"")+r;};
    const enOff=exam&&!prefs.enMock;   // a mock has no English unless the setting is on
    const hint=exam?[["V","true"],["F","false"]].concat(enOff?[]:[["E","English"]],[["Enter","next"],["← →","move"],["Esc","leave"]]):
      [["V","true"],["F","false"],["E","English"]].concat(mp==="after"&&!readBlk?[["M","mark words"]]:[],canWords?[["W","unknown words"]]:[],[["Enter","next"],["Esc","stop and save"]]);
    const row=[canMark?h("button.pill",{key:"mk",type:"button","aria-pressed":String(marksOn),onClick:toggleMarks},"Mark words"):null,
      canWords?h("button.pill",{key:"wd",type:"button","aria-pressed":String(wmode),onClick:()=>setWmode(x=>!x)},"Words I don't know"):null,
      !exam&&!a?h("button.btn.text.skip",{key:"sk",type:"button",onClick:next},"Skip",h(Icon,{d:ICON["chevron-right"],size:16})):null];
    const rail=exam?{n:queue.length,ans,pos,go:goRef,nAns,confirm,last,
      back:()=>go(pos-1),next:()=>go(pos+1),finish:askFinish,leave:()=>{if(!nAns)leaveMock();else askConfirm("leave");},
      keep:()=>setConfirm(null),doFinish:()=>finish(),doLeave:leaveMock}:null;
    body=h("div",{className:"qstage"+(exam?" exam":" prac")},
      exam?h("div.mockbar",null,
        h("span.mbl",null,h("b",null,"Mock exam"),h("span.mbcount",null," · "+nAns+" of "+queue.length+" answered")),
        h("span",{className:"clock num"+(left<120?" low":""),role:"timer","aria-label":"time left "+mmss(left)},left<120?h(Icon,{d:ICON.clock,size:20}):null,mmss(left)),
        h("button.btn.text.leave",{type:"button",onClick:rail.leave},"Leave")):
      h(SessionBar,{label:blk.label,count:(pos-blkStart+1)+" of "+blkLen+(spec.blocks.length>1?" · block "+(cur.bi+1)+" of "+spec.blocks.length:""),errs,quit,
        lane:h(LaneBar,{queue,pos,stateOf:laneState})}),
      h("div",{className:"card qcard"+(exam?" exam":"")+(show?(ok?" ok":" no"):"")},
        h("div.qread",null,
          h("div.qhead",null,h("span.eyebrow",null,exam?"Question "+(pos+1):MODE_NAME[cur.mode]||""),
            q&&!q[6]?h("span.badge.ver",{title:"This question was not found in the ministry list used at exams"},"not checked"):null),
          h("div",{key:"q"+pos,className:"qstmt"+(wmode&&text?" wmode":"")+(dir.current.first?"":" qin"+(dir.current.back?" back":"")),onAnimationEnd:settle("qin")},
            storeFull?h(Banner,{tone:"warn"},"This device's storage is full: a reload now would lose this session."):null,
            resume&&pos===startPos.current&&nAns?h(Banner,{tone:"info"},"Resumed · "+nAns+" of "+queue.length+" answered"):null,
            readBlk?h("p.routine",null,"Find the verb · Is there a non? · Any sempre, solo, mai, tutti?"):null,
            h(Fig,{src:img}),
            text?h(MarkedText,{cls:"qtext",text,mode:wmode&&mMode==="off"?"on":mMode,shown:marksShown,find}):h("p.qtext",null,"This card was deleted."),
            text&&!exam?h(MyWords,{text,words,active:wmode,remove:removeWord}):null,
            text?h(En,{qid:q?q[5]:card&&card.qid,hot:true,marks:marksShown,off:enOff,onOpen:()=>addPeek(enPeeks),row}):null,
            text&&mMode==="on"?h("div",{className:"fold"+(marksShown?" open":""),"aria-hidden":marksShown?undefined:"true"},h("div",null,h(WordLine,{text,ch:q?q[0]:-1,B,after:show}))):null),
          h("div",{className:"abar"+(show?" answered":"")},
            exam?h("div.mockstrip",null,
              h("button.iconbtn",{type:"button","aria-label":"Previous question",disabled:pos===0,onClick:()=>go(pos-1)},h(Icon,{d:ICON["chevron-left"]})),
              h("button.mstrip",{type:"button","aria-haspopup":"dialog",onClick:()=>setSheet(true)},h("b.num",null,(pos+1)+" / "+queue.length)," · "+nAns+" answered"),
              h("button.iconbtn",{type:"button","aria-label":"Next question",disabled:last,onClick:()=>go(pos+1)},h(Icon,{d:ICON["chevron-right"]}))):null,
            readBlk&&!a?h("p.locknote",null,lockLeft?"Read first. The buttons unlock in a moment.":"Tap the words you think are traps, then answer."):null,
            text?h(Answers,{key:"a"+pos,exam,a,right,show,locked:lockLeft>0,pick,rb:readBlk&&!a}):h("button.btn",{type:"button",onClick:next},"Skip"),
            show?h("div.pnext",null,h("button.btn.big",{type:"button",onClick:next},last?"Finish":["Next",h(Icon,{key:"i",d:ICON["chevron-right"],size:18})])):null)),
        exam?h("div.qlearn.mockrail",null,h(MockRail,rail)):h("div.qlearn",null,show?h(Verdict,{key:pos,vref:verdictRef,B,q,qi:cur.qi,card,right,a,rule,prefs,savePrefs,marks:mMode==="on",why:cur.why,
          stopNote:stopNote&&stopNote.pos===pos?stopNote.text:null,cause,found:readBlk&&text?foundLine(picked,text):null,tagOrder,setTagQ,last,onNext:next}):null)),
      h("p.hintline",{"aria-hidden":"true"},hint.map(([k,t],i)=>h(React.Fragment,{key:k},i?" · ":null,h("kbd",null,k),t))),
      exam&&sheet?h(QSheet,{rail,onClose:()=>{setSheet(false);setConfirm(null);}}):null);
  }
  return h("div",null,h("div",{ref:top,style:{scrollMarginTop:8}}),h("div.sr-only",{role:"status"},announce),body);
}
const mockPace=(secs,n)=>n&&secs?Math.round(secs/n):null;   // average seconds per question of a mock
/* what the wrong statements contained: a trap word (non, sempre, solo…) or not. It says what was in the sentence, not why */
function causeSplit(rows){
  const words={};let trap=0;
  rows.forEach(r=>{const t=r.q?r.q[1]:r.card?r.card.question||"":"",x=[t.match(NON_RE),t.match(ABS_RE)].filter(Boolean);
    if(x.length){trap++;x.forEach(mm=>{const w=mm[0].toLowerCase();words[w]=(words[w]||0)+1;});}});
  return{n:rows.length,trap,plain:rows.length-trap,words:Object.keys(words).sort((a,b)=>words[b]-words[a])};
}
/* the end of a session or a mock: the result in one line, then the route (revise or not, what next, when to stop), then the errors */
function Debrief({B,m,spec,exam,done,prefs,setTag,steps,list,onNext,onRevise}){
  const nw=done.wrong.length,pass=nw<=EXAM_MAX;
  const dueTomorrow=m.open.filter(it=>it.due<=addDays(m.today,1)).length;
  const saveTxt=done.saving?"saving…":done.sent?"saved":"kept on this device";
  const cs=causeSplit(done.wrong.filter(r=>r.a));
  const causeTxt=!cs.n?null:!cs.trap?(cs.n===1?"Your error had no trap word (non, sempre, solo…)":"None of your "+cs.n+" errors had a trap word (non, sempre, solo…)"):
    cs.trap===cs.n?(cs.n===1?"Your error had a trap word ("+cs.words.join(", ")+")":"All "+cs.n+" of your errors had a trap word ("+cs.words.join(", ")+")"):
    cs.trap+" of your "+cs.n+" errors had a trap word ("+cs.words.join(", ")+") · "+cs.plain+" did not";
  const mocks=scoredTests(m.tests).slice().sort((a,b)=>(a.date||"").localeCompare(b.date||"")||(a.order||0)-(b.order||0)).slice(-3);
  const avgS=exam?mockPace(done.secs,done.rows.length):null;
  const dE=done.E0-m.E;
  const gs=focusGroups(B,list||[]);
  const tags=prefs.tags||{};
  const [fo,setFo]=useState(false),foId=useUid();
  return h("div.debrief.din",{onAnimationEnd:settle("din")},
    h("div.dres",null,
      !done.saving&&!done.sent?h(Banner,{tone:done.stored===false?"error":"warn"},done.stored===false?
        "Not sent, and this device's storage is full: keep this page open until the connection is back.":
        "Saved on this device; it is sent when the server answers."):null,
      exam&&done.timeUp?h(Banner,{tone:"warn"},"Time is up"+(done.blanks?": "+done.blanks+" question"+(done.blanks===1?" was":"s were")+" not answered and count"+(done.blanks===1?"s":"")+" as errors.":".")):null,
      h("div.resultline",null,
        h("span.eyebrow",null,(exam?done.name||"Mock exam":spec.title||"Session")+" · "+done.mins+" min · "+saveTxt),
        h("p.resnum",null,exam?[String(nw),h("small",{key:"s"},nw===1?"error":"errors")]:[nw+" wrong ",h("small",{key:"s"},"of "+done.counted.length)],
          exam?h("span",{className:"badge "+(pass?"pass":"fail")},h(Icon,{d:pass?ICON.check:ICON.cross,size:16}),pass?"Pass":"Not a pass · limit "+EXAM_MAX):null),
        exam?h("p.resline",null,mmss(done.secs)+" used of 20:00"+(avgS?" · average "+avgS+" s per question":"")):null,
        exam&&done.aided?h("p.resline",null,"English opened on "+done.enN+" of "+done.rows.length+", so this mock was easier than the exam and does not count toward your last 3."):null,
        causeTxt?h("p.resline",null,causeTxt+"."):null,
        exam&&mocks.length>=2?h("p.resline",null,"Your last "+mocks.length+" scored mocks: "+mocks.map(t=>t.errors).join(", ")+"."):null),
      h("div.statline",null,
        h(Stat,{k:"Expected exam errors",v:m.E.toFixed(1),d:Math.abs(dE)>=0.2?done.E0.toFixed(1)+" → "+m.E.toFixed(1):null}),
        h(Stat,{k:"Reviews by tomorrow",v:dueTomorrow}),
        exam?h(Stat,{k:"Changed answers",v:done.changed,d:done.changed?done.hurt+" went from right to wrong":"you kept every first answer"}):null,
        !exam&&done.enN&&(prefs.en||"tap")!=="always"?h(Stat,{k:"English opened on",v:done.enN+" of "+done.counted.length}):null,
        done.markN?h(Stat,{k:"Word marks used on",v:done.markN+" of "+done.counted.length}):null)),
    h("div.droute",null,h(Route,{steps})),
    nw?h("div.derr",null,h("h3",null,"Your "+nw+" error"+(nw===1?"":"s")),
      done.wrong.map(r=>{const tg=r.q?tags[r.q[5]]:null;
        return h(StatementRow,{key:r.k,q:r.q,card:r.card,marks:marksPref(prefs)!=="off",
          sub:[(r.a?"You said "+vf(r.a.pick):"Not answered")+" · it is ",h("b",{key:"b"},vf(r.right)),
            r.a&&r.a.first!==r.a.pick&&r.a.first===r.right?" · your first answer was right":""]},
          r.q?h(WhyLine,{qid:r.q[5]}):null,
          r.q?h("div.tagchips",{role:"group","aria-label":"How did you miss it?"},TAG_ORDER.map(t=>h("button.chip",{key:t,type:"button","aria-pressed":String(tg===t),title:TAG_DESC[t],onClick:()=>setTag(r.q[5],t)},t+" · "+TAG_SHORT[t]))):null);})):
      h("div.derr0",null,h(EmptyState,{tone:"ok",title:"No errors in this round"})),
    gs.length&&onNext?h("div.dfold",null,h("button.foldbtn",{type:"button","aria-expanded":String(fo),"aria-controls":foId,onClick:()=>setFo(x=>!x)},h(Chev),"Optional: practise this session's errors again"),
      h("div",{id:foId,className:"fold"+(fo?" open":""),inert:fo?undefined:""},h("div",null,h(FocusAreas,{B,m,groups:gs,onStart:onNext,onRevise,primary:false,unit:"error"})))):null);
}
/* ---- coach guide: the day is a walk: a cold mock, its errors, practice, then optional 15-minute blocks ---- */
const fitBlocks=(blocks,n)=>{const out=[];let room=n;for(const b of blocks){if(room<=0)break;const it=b.items.slice(0,room);room-=it.length;if(it.length)out.push(Object.assign({},b,{items:it}));}return out;};
const dayKey=k=>{try{const x=JSON.parse(localStorage.getItem(k)||"null");return x&&x.day===lday()?x.v:null;}catch(e){return null;}};
const setDayKey=(k,v)=>{try{localStorage.setItem(k,JSON.stringify({day:lday(),v}));}catch(e){}};
const mockSpec=(B,m,title)=>({title:title||"Mock exam",mode:"x",exam:true,blocks:[{label:"Mock exam",mode:"x",items:examDraw(B,m).map(qi=>({qi,mode:"x"}))}]});
const fmtMins=n=>n>=60?Math.floor(n/60)+" h"+(n%60?" "+(n%60)+" min":""):n+" min";
function guideCtx(B,m,plan){   // where the day stands: the stage, the next round cut to the time left, the extras after the budget
  const mins=m.clock.today,budget=plan?plan.budget:BUDGET_DEFAULT;
  const skipMock=dayKey("patente-skipmock")===1;
  const mock=plan&&!skipMock?plan.blocks.find(b=>b.exam):null,errs=plan?plan.blocks.find(b=>b.id==="errs"):null;
  const prac=plan?plan.blocks.filter(b=>b.id==="rev"||b.id==="sida"||b.id==="fresh"):[];
  const pracN=m.ev.filter(e=>e[4]!=="sd"&&e[4]!=="x"&&e[4]!=="s"&&lday(e[5])===m.today).length;
  const left=Math.max(0,PRACTICE_N-pracN);
  const rest=left?fitBlocks(prac,Math.min(left,Math.max(10,Math.round(Math.max(5,budget-mins)*60/m.secs)))):[];
  const nq=rest.reduce((a,b)=>a+b.items.length,0);
  const atCap=mins>=DAY_CAP,over=mins>=budget;
  const extras=plan&&!atCap?extraBlocks(B,m,plan).filter(x=>!x.wait):[];
  const stage=mock?"mock":errs?"errs":rest.length&&!atCap?"practice":atCap?"cap":"extra";
  const mt=mocksToday(m),lastMock=mt[mt.length-1]||null;
  const tomorrow=m.open.filter(it=>it.due<=addDays(m.today,1)).length;
  return{mins,budget,over,atCap,done:stage==="cap"||stage==="extra",stage,mock,errs,rest,nq,pracN,left,skipMock,lastMock,
    rmins:Math.max(1,Math.round(nq*m.secs/60)),emins:errs?Math.max(1,Math.round(errs.items.length*m.secs/60)+2*errs.n):0,extras,tomorrow,
    breakDue:!atCap&&mins>=BREAK_EVERY&&Math.floor(mins/BREAK_EVERY)>(dayKey("patente-break")||0),
    stop:{title:"Stop for today",detail:"come back tomorrow: a cold mock first"+(tomorrow?", then the "+tomorrow+" mistake"+(tomorrow>1?"s":"")+" due again":"")+". Short daily sessions stick better than one long one."}};
}
// the four stops of the day; a: {start, startMock, back, saving, pick (index of the extra shown), next (cycle the extras)}
function daySteps(B,m,gc,a){
  const S=gc.stage,ord=["mock","errs","practice","extra"],at=S==="cap"?3:ord.indexOf(S),st=i=>i<at?"done":i===at?"now":"next";
  const busy=a.saving?[{label:"Saving…",disabled:true,run:()=>{}}]:null,back=a.back?[{label:"Back to Today",ghost:true,run:a.back}]:[];
  const steps=[];
  steps.push(st(0)==="now"?{state:"now",title:"Cold mock",detail:"30 questions · 20 minutes · no English, no revision first",
      note:!m.ready.k?"Your first mock is M0. No preparation: it shows where you really are.":"",
      btns:busy||[{label:"Start the mock · 20 min",run:()=>a.startMock()},{label:"Skip the mock today",text:true,run:a.skipMock}].concat(back)}:
    {state:st(0),title:gc.lastMock?"Mock: "+gc.lastMock.errors+" error"+(gc.lastMock.errors===1?"":"s"):gc.skipMock?"Mock skipped today":"Cold mock",
      detail:gc.lastMock?"taken today":gc.skipMock?"tomorrow it comes first again":"30 questions · 20 minutes"});
  steps.push(st(1)==="now"?{state:"now",title:"Review today's "+gc.errs.n+" error"+(gc.errs.n>1?"s":""),
      detail:"For each: the rule, the words, 3 similar questions · about "+gc.emins+" min",
      btns:busy||[{label:"Start the review",run:()=>a.start({title:"Review · today's errors",mode:"t",blocks:[gc.errs]})}].concat(back)}:
    {state:st(1),title:st(1)==="done"?"Errors reviewed":"Review today's errors",detail:"the rule and 3 similar questions for each error"});
  steps.push(st(2)==="now"?{state:"now",title:"Practice · "+(gc.pracN?gc.pracN+" of "+PRACTICE_N+" done":PRACTICE_N+" questions"),
      detail:gc.nq+" questions · about "+gc.rmins+" min"+(gc.over?" · your "+gc.budget+" minutes are done, this is optional":gc.mins?" · "+gc.mins+" of "+gc.budget+" min done today":""),
      parts:partsOf(gc.rest),
      btns:busy||[{label:gc.pracN?"Continue":"Start practice",run:()=>a.start({title:"Practice",mode:"t",blocks:gc.rest})}].concat(back)}:
    {state:st(2),title:st(2)==="done"?"Practice done · "+gc.pracN+" questions today":"Practice · "+PRACTICE_N+" questions",
      detail:st(2)==="done"?"":"re-asks due, old SIDA mistakes, new questions"});
  if(S==="cap")steps.push({state:"now",title:"Stop for today",detail:fmtMins(DAY_CAP)+" is the limit. More today will not stick."});
  else if(S==="extra"&&gc.extras.length){const x=gc.extras[(a.pick||0)%gc.extras.length];
    steps.push({state:"now",title:"15 more minutes: "+x.label.charAt(0).toLowerCase()+x.label.slice(1),
      detail:cap(x.why)+(gc.over?" · or stop here: your "+gc.budget+" minutes are done":""),
      btns:busy||[{label:x.mock?"Start the mock · 20 min":"Start · 15 min",run:()=>x.mock?a.startMock("Second mock"):a.start(x.spec)},
        gc.extras.length>1?{label:"Offer something else",text:true,run:a.next}:null].filter(Boolean).concat(a.back?back:[])});}
  else if(S==="extra")steps.push({state:"now",title:"Stop for today",detail:cap(gc.stop.detail),btns:a.back?[{label:"Back to Today",run:a.back}]:null});
  else steps.push({state:"next",title:"Then stop, or add 15 minutes",detail:"after about "+Math.max(5,gc.budget-gc.mins)+" more minutes"});
  return steps;
}
function endSteps(B,m,plan,sugg,list,a){   // the end of a session: the same walk as Today, from where the day stands now
  return daySteps(B,m,guideCtx(B,m,plan),{start:a.next,startMock:t=>a.next(mockSpec(B,m,t)),skipMock:()=>{setDayKey("patente-skipmock",1);a.back();},
    back:a.back,saving:a.saving,pick:a.pick||0,next:a.cycle||(()=>{})});
}
/* ---- focus areas: where the errors cluster, weighted by the questions each chapter gives in an exam ---- */
function focusGroups(B,list){   // list: [{qi,w}]
  const g={};
  list.forEach(({qi,w})=>{if(qi===undefined||qi<0)return;const q=B.q[qi],c=q[0];
    const x=g[c]||(g[c]={ch:c,name:B.chapters[c].name,n:0,score:0,qis:[],subs:{}});
    x.n++;x.score+=w;if(x.qis.indexOf(qi)<0)x.qis.push(qi);x.subs[q[4]]=(x.subs[q[4]]||0)+1;});
  return Object.values(g).map(x=>Object.assign(x,{score:x.score*B.quota[x.ch],subList:Object.keys(x.subs).sort((a,b)=>x.subs[b]-x.subs[a]).map(Number)}))
    .sort((a,b)=>b.score-a.score).slice(0,3);
}
function recentFocus(B,m){   // wrong answers of the last 7 days (not SIDA); with none, the riskiest open mistakes
  const t=m.now-7*864e5,list=[];
  for(const e of m.ev)if(e[5]>=t&&!e[1]&&e[4]!=="sd"){const qi=B.byQid[e[0]];if(qi!==undefined)list.push({qi,w:1});}
  if(list.length)return {groups:focusGroups(B,list),from:"your errors of the last 7 days"};
  return {groups:focusGroups(B,m.open.filter(it=>it.qi>=0).map(it=>({qi:it.qi,w:it.risk}))),from:"your riskiest open mistakes"};
}
function focusSpec(B,m,g){
  const used=new Set(),its=[],avoid=recentlyAnswered(m,0);
  g.qis.slice(0,6).forEach(qi=>{if(used.has(qi))return;used.add(qi);its.push({qi,mode:"r"});
    siblings(B,qi,1,avoid,null).forEach(s=>{if(!used.has(s)){used.add(s);its.push({qi:s,mode:"s"});}});});
  return {title:"Focus · "+g.name,mode:"r",blocks:[{label:"Focus · "+g.name,mode:"r",items:its}]};
}
function FocusAreas({B,m,groups,onStart,onRevise,primary,unit,compact}){
  const specs=useMemo(()=>groups.map(g=>focusSpec(B,m,g)),[m,groups]);   // eslint-disable-line
  if(!groups.length)return null;
  const meta=g=>g.n+" "+unit+(g.n===1?"":"s")+" · "+g.subList.slice(0,3).map(s=>B.chapters[g.ch].subs[s]).join(", ");
  const rev=g=>({kind:"errors",ch:g.ch,subs:g.subList.slice(0,3),name:g.name});
  if(compact)return h("div.frows",null,groups.map((g,i)=>{const n=specs[i].blocks[0].items.length;
    return h("div.frow",{key:g.ch},
      h("div.ftxt",null,h("div.fname",null,h("b",null,g.name),B.quota[g.ch]>=1.5?h("span.badge",null,"2 per exam"):null),h("p.fmeta",null,meta(g)),
        h("button.btn.text",{type:"button",onClick:()=>onStart(specs[i])},"Practise "+n,h(Icon,{d:ICON["chevron-right"],size:16}))),
      onRevise?h(RowMenu,{label:"More for "+g.name,items:[{label:"Revise first",run:()=>onRevise(rev(g))}]}):null);}));
  return h("div.focusgrid",null,groups.map((g,i)=>{const n=specs[i].blocks[0].items.length;
    return h("div.fcard2",{key:g.ch},
      h("div.fname",null,h("b",null,g.name),B.quota[g.ch]>=1.5?h("span.badge",null,"2 per exam"):null),
      h("p.fmeta",null,meta(g)),
      h("div.nav-row",null,
        h("button",{type:"button",className:"btn"+(primary&&i===0?"":" ghost"),onClick:()=>onStart(specs[i])},"Practise these "+n),
        onRevise?h("button.btn.text",{type:"button",onClick:()=>onRevise(rev(g))},"Revise first"):null));}));
}
/* ---- Today ---- */
function Suggestion({s,openRev,savePrefs}){
  const hide=v=>savePrefs({hidden:{[s.key]:v}});
  return h("div.frow",null,
    h("div.ftxt",null,h("div.fname",null,h("b",null,(s.kind==="first"?"Revise next: ":"Revise ")+s.name)),h("p.fmeta",null,cap(s.why)),
      h("button.btn.text",{type:"button",onClick:()=>openRev(s)},"Open",h(Icon,{d:ICON["chevron-right"],size:16}))),
    h(RowMenu,{label:"More for "+s.name,items:[{label:"Not now (3 days)",run:()=>hide(addDays(lday(),3))},{label:"Don't suggest this",run:()=>hide("never")}]}));
}
const marksReady=m=>{const rd=m.reading;return rd.tn>=60&&rd.plainRate!==null&&rd.trapRate<=1.3*Math.max(rd.plainRate,0.03);};
function Today({B,m,plan,sugg,startPlan,openRev,savePrefs,prefs,goProgress,live,resumeLive,endLive,start,reloadLog,openMile}){
  if(live&&!Object.keys(live.ans||{}).length)live=null;   // nothing answered yet: just offer a fresh start
  const cm=currentMile(m.miles);
  const last3=scoredTests(m.tests).slice().sort((a,b)=>(a.date||"").localeCompare(b.date||"")||(a.order||0)-(b.order||0)).slice(-3),recentN=last3.length;
  const avg=recentN?last3.reduce((a,t)=>a+t.errors,0)/recentN:null;   // English-aided mocks are left out (4.7)
  const rest=plan.blocks.filter(b=>!b.exam),mock=plan.blocks.find(b=>b.exam);
  const noData=false;
  const liveN=live?Object.keys(live.ans||{}).length:0,liveExpired=live&&live.spec.exam&&Date.now()-live.start>=EXAM_SECS*1000;
  const fo=useMemo(()=>recentFocus(B,m),[m]);   // eslint-disable-line
  const [more,setMore]=useState(false);
  const [skipRev,setSkipRev]=useState(false);
  const errsToday=useMemo(()=>{const out=[];for(const e of m.ev)if(!e[1]&&e[4]!=="sd"&&lday(e[5])===m.today){const qi=B.byQid[e[0]];if(qi!==undefined)out.push({qi,w:1});}return out;},[m]);   // eslint-disable-line
  const gc=guideCtx(B,m,plan);
  const st=dayState(m,plan,live,gc);
  const [pick,setPick]=useState(0),[,bump]=useState(0);
  const startMock=t=>start(mockSpec(B,m,t));
  let steps=daySteps(B,m,gc,{start,startMock,pick,next:()=>setPick(x=>x+1),skipMock:()=>{setDayKey("patente-skipmock",1);bump(x=>x+1);}});
  if(st==="resume"){const i=steps.findIndex(s=>s.state==="now"),k=i<0?steps.length-1:i;
    steps[k]={state:"now",title:live.spec.exam?"Finish your unfinished mock":"Finish your unfinished session",
    detail:liveN+" answered so far · started "+fmtDate(lday(live.start))+" at "+new Date(live.start).toTimeString().slice(0,5)+(liveExpired?" · its 20 minutes are over":""),
    btns:[liveExpired?null:{label:"Resume",run:resumeLive},{label:live.spec.exam?"Keep the answers, drop the mock":"End it and save",ghost:true,run:endLive}].filter(Boolean)};}
  else if(!plan.blocks.length&&!gc.done)steps=[{state:"now",title:"Nothing planned",detail:"The question list or your answers did not load.",
    btns:[{label:"Try again",ghost:true,run:()=>reloadLog&&reloadLog()}]}];
  const breakNow=gc.breakDue&&st!=="resume";
  // the rail: where you stand, then what else is worth doing (the revision already in stop 1 is not repeated)
  const restSugg=sugg;
  const shownSugg=more?restSugg:restSugg.slice(0,2);
  const showIntro=st==="first"&&!(prefs.seen&&prefs.seen.intro);
  const marksPrompt=marksPref(prefs)==="always"&&!(prefs.seen&&prefs.seen.marksPrompt)&&marksReady(m);
  const unit=fo.from.indexOf("errors")>-1?"error":"open mistake";
  return h("div.today",null,
    h("div.tleft",null,
      h(DayHeader,{state:st,mins:gc.mins,budget:gc.budget,date:m.today,stage:gc.stage,week:m.clock.week}),
      breakNow?h(Banner,{tone:"info",action:{label:"I'm back",run:()=>{setDayKey("patente-break",Math.floor(gc.mins/BREAK_EVERY));bump(x=>x+1);}}},
        fmtMins(Math.floor(gc.mins/BREAK_EVERY)*BREAK_EVERY)+" in. Take 5 minutes away from the screen."):null,
      marksPrompt?h(Banner,{tone:"info",action:{label:"Switch",run:()=>savePrefs({marks:"after",seen:{marksPrompt:1}})},onClose:()=>savePrefs({seen:{marksPrompt:1}})},
        "Your reading errors are down. Switch reading marks to After I answer?"):null,
      showIntro?h(IntroCard,{onClose:()=>savePrefs({seen:{intro:1}})}):null,
      h(Route,{steps,vkey:"route:"+m.today}),
      st==="done"?h("div.tomorrow",null,h("b",null,"Tomorrow: "),"cold mock first · "+gc.tomorrow+" re-ask"+(gc.tomorrow===1?"":"s")+" due"+
        (cm?" · "+cm.id+" "+cm.name+" at "+pct(cm.progress):"")):null),
    h("div.tright",null,
      h("section.card.standcard",{"aria-labelledby":"stand-h"},
        h("span.eyebrow",{id:"stand-h"},"Where you stand"),
        h("p.standhead",null,noData?"No data yet":"About "+m.E.toFixed(1)+" errors expected · pass is 3 or fewer"),
        h(Ring,{value:noData?null:m.pass,color:m.pass>=0.6?"var(--verde)":m.pass>=0.35?"var(--giallo)":"var(--rosso)",size:96,
          label:"Chance to pass a mock",
          sub:m.ready.k?"from your last "+m.ready.k+" mock"+(m.ready.k>1?"s":"")+" · "+m.ready.Elo.toFixed(1)+"–"+m.ready.Ehi.toFixed(1)+" errors":"from your September SIDA mocks until you take one here"}),
        avg!==null?h("p.standline",null,"Last "+recentN+" mock"+(recentN===1?"":"s")+": ",h("b.num",null,avg.toFixed(1)+" errors")):null,
        h("hr"),
        cm?h(MileBar,{x:cm,compact:true}):null,
        h(Milestones,{miles:m.miles,compact:true,onOpen:openMile}),
        h("hr"),
        h(PaceCard,{m}),
        h("button.btn.text.alllink",{type:"button",onClick:goProgress},"All milestones and time",h(Icon,{d:ICON["chevron-right"],size:16}))),
      fo.groups.length||restSugg.length?h("section.card.alsocard",{"aria-labelledby":"also-h"},
        h("div.cardhead",null,h("span.eyebrow",{id:"also-h"},"Also worth doing"),h("span.opt",null,"optional")),
        h(FocusAreas,{B,m,groups:fo.groups,onStart:start,onRevise:openRev,compact:true,unit}),
        shownSugg.map(s=>h(Suggestion,{key:s.key,s,openRev,savePrefs})),
        restSugg.length>2&&!more?h("button.btn.text",{type:"button",onClick:()=>setMore(true)},"Show "+(restSugg.length-2)+" more"):null):null));
}
/* ---- Practice ---- */
function ChapterRow({B,m,c,start,openRev}){
  const first=needsFirstRevision(m,c.i);
  return h("div.chrow2.vrow",{style:{"--vtn":"ch-"+c.i}},
    h("div.chtop",null,h("b.chname",null,c.name),
      B.quota[c.i]>=1.5?h("span.badge",null,"2 per exam"):null,first?h("span.badge.ver",null,"Revise first"):null,
      h("span.chrate.num",{style:{color:c.raw?tone(c.p):"var(--ink-3)"}},c.raw?pct(c.p)+" wrong":"not tried")),
    h("div.chbar2",{"aria-hidden":"true"},h(Fill,{k:"bar:ch:"+c.i,v:Math.min(1,2.5*c.p),bg:!c.raw?"var(--line-2)":tone(c.p)})),
    m.R.sidaN[c.i]?h("div.chmeta",{style:{marginTop:8}},"On SIDA: "+m.R.sidaW[c.i]+" of "+m.R.sidaN[c.i]+" wrong"):null,
    h("div.chfoot",null,h("span.chmeta",null,c.raw+" answer"+(c.raw===1?"":"s")+" · "+c.n+" questions"),
      h("button.btn.text",{type:"button",onClick:()=>openRev({kind:first?"first":"chapter",ch:c.i,subs:[],name:c.name})},"Revise"),
      h("button.btn.text",{type:"button",onClick:()=>start(chapterTest(B,m,c.i))},"Practise")));
}
function Practice({B,m,start,openRev}){
  const [sort,setSort]=useState("weak");
  const rows=B.chapters.map((c,i)=>({i,name:c.name,n:c.n,p:m.R.pc[i],raw:m.R.rawC[i],cost:B.quota[i]*m.R.pc[i]}));
  if(sort==="weak")rows.sort((a,b)=>b.cost-a.cost);else if(sort==="untried")rows.sort((a,b)=>a.raw-b.raw||b.cost-a.cost);
  const smart=()=>start({title:"Smart practice",mode:"p",blocks:[{label:"Smart practice",mode:"p",items:smartDraw(B,m,-1,EXAM_N).map(qi=>({qi,mode:"p"}))}]});
  const mockGo=()=>start({title:"Mock exam",mode:"x",exam:true,blocks:[{label:"Mock exam",mode:"x",items:examDraw(B,m).map(qi=>({qi,mode:"x"}))}]});
  return h("div.practice",null,
    h("div.launch",null,
      h("section.card.launchcard",null,h("h2",null,"Smart practice"),h("p",null,"30 questions, your weak spots more often · about "+Math.max(5,Math.round(30*m.secs/60))+" min"),
        h("div.nav-row",null,h("button.btn.big",{type:"button","data-primary":"",onClick:smart},"Start smart practice",h("kbd",null,"Enter")))),
      h("section.card.launchcard",null,h("h2",null,"Mock exam"),h("p",null,"30 questions · 20 minutes, like the real one"),
        h("div.nav-row",null,h("button.btn.ghost",{type:"button",onClick:mockGo},"Start a mock")))),
    h("div.secthead",null,h("h2.eyebrow",null,"Chapters · "+{weak:"weakest first",order:"exam order",untried:"not tried first"}[sort]),
      h(Segmented,{label:"Sort the chapters",options:[["weak","Weakest"],["order","Exam order"],["untried","Not tried"]],value:sort,onChange:v=>vt(()=>setSort(v),{list:1})})),
    h("div.chgrid",null,rows.map(c=>h(ChapterRow,{key:c.i,B,m,c,start,openRev}))),
    h("p.note.foot",null,"Smart practice draws from every chapter, more from the ones that would cost you the most exam errors. A mock draws only questions found in the ministry list: one from every chapter and five more, 20 minutes, result at the end. "+(B.checked?B.checked.length+" of "+B.N+" questions are checked against the ministry list.":"")));
}

/* ---- Mistakes ---- */
const riskDots=r=>r>0.5?3:r>0.25?2:r>0?1:0;
const vtSafe=t=>String(t).toLowerCase().replace(/[^a-z0-9-]/g,"-");
function MistakeGroup({g,B,m,by,isOpen,toggle,quizOf,openRev,row}){
  const ever=useRef(false);if(isOpen)ever.current=true;
  const nOpen=g.items.filter(it=>!it.closed&&!it.check).length,nCheck=g.items.filter(it=>it.check).length;
  const op=g.items.filter(it=>!it.closed),mean=op.length?op.reduce((a,it)=>a+it.risk,0)/op.length:0,dots=riskDots(mean);
  const id="mg-"+String(g.key).replace(/[^a-z0-9]/gi,"-");
  return h("div",{className:"mgroup2 vrow"+(isOpen?" open":""),style:{"--vtn":"mg-"+vtSafe(by+"-"+g.key)}},
    h("button.mghead",{type:"button","aria-expanded":String(isOpen),"aria-controls":id,onClick:toggle},
      h("span.mgchev.chev",{"aria-hidden":"true"},h(Icon,{d:ICON["chevron-right"],size:18})),
      h("span.mgname",null,h("b",null,g.name),h("span.mgsub",null,nOpen+" open · "+(nCheck?nCheck+" SIDA to check · ":"")+g.items.length+" in all")),
      h("span.riskmeter",{role:"img","aria-label":"risk "+dots+" of 3"},[0,1,2].map(i=>h("i",{key:i,className:i<dots?"on":""})))),
    h("div",{id,className:"fold"+(isOpen?" open":""),inert:isOpen?undefined:""},h("div",null,ever.current?h("div.mgbody",null,
      h("div.mgacts",null,h("button.btn.text",{type:"button",onClick:()=>quizOf(op.length?op:g.items,g.name)},"Quiz these"),
        by==="chapter"&&g.key>=0?h("button.btn.text",{type:"button",onClick:()=>openRev({kind:"errors",ch:g.key,subs:[],name:g.name})},"Revise this chapter"):null),
      Object.keys(g.subs).sort((a,b)=>g.subs[b].reduce((x,it)=>x+it.risk,0)-g.subs[a].reduce((x,it)=>x+it.risk,0)).map(sk=>
        h("div",{key:sk},by==="chapter"&&g.key>=0?h("div.subhead",null,+sk>=0?B.chapters[g.key].subs[sk]:"Subtopic not known"):null,
          g.subs[sk].slice().sort((a,b)=>(a.closed-b.closed)||b.risk-a.risk).map(it=>row(it,g.key,isOpen))))):null)));
}
function Mistakes({B,m,start,openRev,saveCard,say,prefs,savePrefs}){
  const [by,setBy]=useState("chapter");
  const [tag,setTag]=useState(null);
  const [showClosed,setShowClosed]=useState(true);
  const [open,setOpen]=useState({});
  const items=m.M.items.filter(it=>(showClosed||!it.closed)&&(!tag||it.tags.indexOf(tag)>-1||(tag==="?"&&!it.tags.length)));
  const quizOf=(list,title)=>{const used=new Set(),its=[];const avoid=recentlyAnswered(m,0);
    list.slice().sort((a,b)=>b.risk-a.risk).slice(0,30).forEach(it=>{
      if(it.qi>=0){if(used.has(it.qi))return;used.add(it.qi);its.push({qi:it.qi,mode:"r"});
        siblings(B,it.qi,1,avoid,null).forEach(s=>{if(!used.has(s)){used.add(s);its.push({qi:s,mode:"s"});}});}
      else if(it.card&&it.card.answer!=="?")its.push({card:it.card.id,mode:"k"});});
    if(!its.length){say("Nothing to quiz here",true);return;}
    start({title,mode:"r",blocks:[{label:title,mode:"r",items:its}]});};
  const groups={};
  items.forEach(it=>{
    if(by==="chapter"){const ck=it.ch>=0?it.ch:-1,sk=it.sub>=0?it.sub:-1;
      const g=groups[ck]||(groups[ck]={key:ck,name:ck>=0?B.chapters[ck].name:"Not linked to the list yet",w:ck>=0?B.quota[ck]:1,subs:{},items:[]});
      g.items.push(it);(g.subs[sk]||(g.subs[sk]=[])).push(it);}
    else{const ts=it.tags.length?it.tags:["?"];ts.forEach(t=>{const g=groups[t]||(groups[t]={key:t,name:t==="?"?"Not tagged":t+" · "+TAG_DESC[t],w:1,subs:{},items:[]});g.items.push(it);(g.subs[-1]||(g.subs[-1]=[])).push(it);});}
  });
  const list=Object.values(groups).map(g=>Object.assign(g,{score:g.w*g.items.reduce((a,it)=>a+(it.closed?0:it.risk),0)})).sort((a,b)=>b.score-a.score);
  const tagCount={};m.M.items.forEach(it=>(it.tags.length?it.tags:["?"]).forEach(t=>{tagCount[t]=(tagCount[t]||0)+1;}));
  const mk=marksPref(m.prefs)!=="off";
  const due=m.open.filter(it=>it.due<=m.today),nDue=due.length;
  const fo=useMemo(()=>recentFocus(B,m),[m]);   // eslint-disable-line
  const filtered=!!tag||!showClosed;
  const vtSeen=new Set();
  const vtName=(gk,id)=>{if(vtSeen.size>=40)return null;const n=vtSafe("row-"+gk+"-"+id);if(vtSeen.has(n))return null;vtSeen.add(n);return n;};
  const lv=fn=>vt(fn,{list:1});
  const row=(it,gk,open)=>{const q=it.qi>=0?B.q[it.qi]:null,c=it.cards&&it.cards[0];
    const pick=!q&&c&&c.cand&&c.cand.length;
    const rc=it.closed?"var(--line-2)":it.risk>0.5?"var(--rosso)":it.risk>0.25?"var(--giallo)":"var(--verde)";
    return h(StatementRow,{key:(q?q[5]:c.id),q,card:q?null:c,marks:mk,cls:it.closed?"closed":"",vtn:open?vtName(gk,q?q[5]:c.id):null,
      sub:["it is ",h("b",{key:"b"},q?vf(q[2]):vf(c.answer))," · "+it.source+" · wrong "+it.times+"×"+(it.tags.length?" · "+it.tags.join(","):"")+
        " · "+(it.closed?"closed":it.check?"to check once":it.streak?it.streak+" right since":"open")+(it.closed||it.check?"":" · next "+(it.due<=m.today?"today":fmtDate(it.due)))],
      right:h("span.risk2",{role:"img","aria-label":it.closed?"closed":"risk "+(it.risk>0.5?"high":it.risk>0.25?"medium":"low"),style:{background:rc}})},
      pick?h("div.picker",null,h("span.sub",null,"Which question in the list is this?"),
        c.cand.map(k=>{const i=B.byQid[k];return i===undefined?null:h("button.mini",{key:k,type:"button",onClick:()=>{saveCard(Object.assign({},c,{qid:k,ch:B.q[i][0],sub:B.q[i][4],link:"picked"}));say("Linked");}},
          (B.q[i][3]?"[fig. "+B.q[i][3]+"] ":"")+B.q[i][1].slice(0,60)+"…");})):null);};
  const tags=["K","C","L","R","D","?"].filter(t=>tagCount[t]);
  return h("div.mistakes",null,
    h("section.card.mband",null,
      h("div.mbtext",null,h("h2",null,nDue?nDue+" due today":"Nothing due today"),
        h("p.mbmeta",null,m.open.length+" open · "+m.M.items.length+" ever · "+m.M.items.filter(it=>it.closed).length+" closed"+(m.checks.length?" · "+m.checks.length+" old SIDA ones to check":"")),
        h("p.mbmeta",null,"They come back after 1, 3, 7, 14 days.")),
      h("div.mbacts",null,
        nDue?h("button.btn.big",{type:"button","data-primary":"",onClick:()=>quizOf(due,"Mistakes due today")},"Quiz the "+Math.min(30,nDue)+" due",h("kbd",null,"Enter")):null,
        h("button",{type:"button",className:nDue?"btn ghost":"btn big","data-primary":nDue?undefined:"",onClick:()=>quizOf(m.open.length?m.open:m.M.items,"Your riskiest mistakes")},"Quiz the riskiest 30",nDue?null:h("kbd",null,"Enter")))),
    fo.groups.length?h("section.sect",null,h("h2",null,"Focus areas · from "+fo.from),
      h(FocusAreas,{B,m,groups:fo.groups,onStart:start,onRevise:openRev,primary:false,unit:fo.from.indexOf("errors")>-1?"error":"open mistake"})):null,
    h(WordsSection,{B,m,prefs,savePrefs,start,say}),
    h("div.mlayout",null,
      h("aside.mfilters",{"aria-label":"Filters"},
        h("span.eyebrow.fhead2",null,"Filters"),
        h("div.fgroup",null,h("span.flab",null,"Group by"),h(Segmented,{label:"Group by",options:[["chapter","Chapter"],["tag","How I miss"]],value:by,onChange:v=>lv(()=>setBy(v))})),
        h("label.check",null,h("input",{type:"checkbox",checked:!showClosed,onChange:e=>{const v=!e.target.checked;lv(()=>setShowClosed(v));}}),"Open only"),
        tags.length?h("div.fgroup.ftags",{role:"group","aria-label":"How I miss"},h("span.flab",null,"How I miss"),
          tags.map(t=>h("button.chip",{key:t,type:"button","aria-pressed":String(tag===t),title:TAG_DESC[t]||"not tagged",onClick:()=>lv(()=>setTag(tag===t?null:t))},
            t==="?"?"not tagged":t+" · "+TAG_SHORT[t],h("span.n",null,tagCount[t])))):null),
      h("div.mlist",null,
        list.length?list.map(g=>h(MistakeGroup,{key:g.key,g,B,m,by,isOpen:!!open[g.key],toggle:()=>setOpen(o=>Object.assign({},o,{[g.key]:!o[g.key]})),quizOf,openRev,row})):
          filtered?h(EmptyState,{title:"Nothing matches this filter",action:{label:"Clear filters",ghost:true,run:()=>lv(()=>{setTag(null);setShowClosed(true);})}}):
          h(EmptyState,{title:"No mistakes here",text:"Errors from practice, mocks and the deck land here."}))));
}

/* ---- Your words: the words you marked as not understood, with their meaning and the statements they came from ---- */
function WordsSection({B,m,prefs,savePrefs,start,say}){
  useGloss();
  const words=(prefs&&prefs.words)||{};
  const [open,setOpen]=useState(false),[sel,setSel]=useState(null),[edit,setEdit]=useState(null),[val,setVal]=useState("");
  const keys=Object.keys(words).sort((a,b)=>(words[b].d||"").localeCompare(words[a].d||"")||a.localeCompare(b));
  if(!keys.length)return h("section.sect.words",null,h("h2",null,"Your words"),
    h("p.note",null,"While answering, press W or tap “Words I don't know”, then tap any word you don't understand. It is saved here with its meaning."));
  const exOf=k=>{const e=words[k],out=[];(e.q||[]).forEach(id=>{const i=B.byQid[id];if(i!==undefined&&out.indexOf(i)<0)out.push(i);});
    if(out.length<3){const re=wordRe(k);for(let i=0;i<B.q.length&&out.length<3;i++)if(out.indexOf(i)<0&&re.test(B.q[i][1]))out.push(i);}
    return out;};
  const practise=()=>{const used=new Set(),its=[];
    keys.forEach(k=>{const re=wordRe(k);let n=0;
      (words[k].q||[]).forEach(id=>{const i=B.byQid[id];if(i!==undefined&&!used.has(i)){used.add(i);its.push({qi:i,mode:"p"});n++;}});
      for(let i=0;i<B.q.length&&n<3;i++)if(!used.has(i)&&re.test(B.q[i][1])){used.add(i);its.push({qi:i,mode:"p"});n++;}});
    const list=its.slice(0,30);
    if(!list.length){say("No questions with these words",true);return;}
    start({title:"Your words",mode:"p",blocks:[{label:"Your words",mode:"p",items:list}]});};
  const shown=open?keys:keys.slice(0,12);
  const saveOwn=k=>{const v=val.trim();savePrefs({words:{[k]:Object.assign({},words[k],{own:v||undefined})}});setEdit(null);};
  return h("section.sect.words",null,
    h("div.wordshead",null,h("h2",null,"Your words · "+keys.length),
      h("button.btn.ghost",{type:"button",onClick:practise},"Practise questions with these words")),
    h("p.note",null,"Words you marked while answering. Tap one to see where it was used."),
    h("ul.wchips",null,shown.map(k=>h("li",{key:k},h("button.chip",{type:"button","aria-pressed":String(sel===k),onClick:()=>{setSel(sel===k?null:k);setEdit(null);}},
      h("b",{lang:"it"},k),h("span",null," "+(glossOf(k,words)||"…")))))),
    keys.length>12?h("button.btn.text",{type:"button",onClick:()=>setOpen(o=>!o)},open?"Show fewer":"Show all "+keys.length):null,
    sel&&words[sel]?h("div.card.wdetail",null,
      h("div.wdhead",null,h("h3",null,h("span",{lang:"it"},sel)," = ",glossOf(sel,words)||"no meaning yet"),
        h("div.wdacts",null,
          h("button.btn.text",{type:"button",onClick:()=>{setEdit(sel);setVal(words[sel].own||"");}},"Write my own meaning"),
          h("button.btn.text",{type:"button",onClick:()=>{savePrefs({words:{[sel]:null}});setSel(null);say("Removed "+sel);}},"I know it now"))),
      edit===sel?h("form.wdedit",{onSubmit:e=>{e.preventDefault();saveOwn(sel);}},
        h("input",{type:"text",value:val,autoFocus:true,"aria-label":"Your meaning for "+sel,placeholder:GL&&GL[sel]||"",onChange:e=>setVal(e.target.value)}),
        h("button.btn",{type:"submit"},"Save"),h("button.btn.text",{type:"button",onClick:()=>setEdit(null)},"Cancel")):null,
      exOf(sel).map(i=>h(StatementRow,{key:i,q:B.q[i],sub:["it is ",h("b",{key:"b"},vf(B.q[i][2]))]}))):null);
}

/* ---- Progress (coach part) ---- */
function MockChart({tests}){
  const ts=examTests(tests).slice().sort((a,b)=>(a.date||"").localeCompare(b.date||"")||(a.order||0)-(b.order||0)).slice(-12);
  if(!ts.length)return h("p.note",null,"No mocks yet. The first one comes after the baseline.");
  const W=420,H=170,PL=26,PR=8,PT=14,PB=30,max=Math.max(6,...ts.map(t=>t.errors))+1,iw=W-PL-PR,ih=H-PT-PB;
  const y=v=>PT+ih-(v/max)*ih,step=iw/ts.length,bw=Math.min(28,step*.6);
  const txt=(p,s)=>h("text",Object.assign({style:{fontSize:"var(--fs-min)"},fontFamily:"Archivo,sans-serif"},p),s);
  return h("svg.mockchart",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Errors per mock, oldest first: "+ts.map(t=>t.errors+(t.aided?" (with English, not counted)":"")).join(", ")+". Pass is 3 or fewer."},
    h("line",{x1:PL,y1:y(0),x2:W-PR,y2:y(0),stroke:"var(--line-2)"}),
    h("line",{x1:PL,y1:y(3),x2:W-PR,y2:y(3),stroke:"var(--blu)",strokeWidth:1.5,strokeDasharray:"5 4"}),
    txt({x:PL-6,y:y(3)+5,textAnchor:"end",fill:"var(--blu)",fontWeight:600},"3"),
    ts.map((t,i)=>{const cx=PL+step*i+step/2,hh=Math.max(2,(t.errors/max)*ih),col=t.errors<=3?"var(--verde)":"var(--rosso)";
      return h("g",{key:t.id||i},
        h("rect",{x:cx-bw/2,y:PT+ih-hh,width:bw,height:hh,rx:2,fill:t.aided?"none":col,stroke:col,strokeWidth:t.aided?1.5:0,strokeDasharray:t.aided?"3 2":undefined}),
        txt({x:cx,y:PT+ih-hh-5,textAnchor:"middle",fill:"var(--ink-2)",fontWeight:600},t.errors),
        txt({x:cx,y:H-8,textAnchor:"middle",fill:"var(--ink-3)"},t.date?String(+t.date.slice(8)):String(i+1)));}));
}
function CoachProgress({B,m,prefs,openSettings,avg,recentN,ready,openMile}){
  const cm=currentMile(m.miles);
  const [sel,setSel]=useState(cm?cm.id:"M5");
  const sx=m.miles.find(x=>x.id===sel)||m.miles[0];
  const chs=B.chapters.map((c,i)=>({i,name:c.name,p:m.R.pc[i],raw:m.R.rawC[i]})).sort((a,b)=>b.p-a.p);
  const half=Math.ceil(chs.length/2),noData=false;
  const aidedN=examTests(m.tests).filter(t=>t.aided).length;
  const table=rows=>h("table.chtable",null,h("thead",null,h("tr",null,h("th",null,"Chapter"),h("th",null,"Answers"),h("th",null,"Wrong"))),
    h("tbody",null,rows.map(c=>h("tr",{key:c.i},h("td",null,c.name),h("td.num",null,c.raw),
      h("td.num",null,h("span.wcell",null,h("span",{style:{color:c.raw?tone(c.p):"var(--ink-3)"}},c.raw?pct(c.p):"—"),
        h("span.minibar",{"aria-hidden":"true"},h(Fill,{k:"bar:chmini:"+c.i,v:c.raw?Math.min(1,2.5*c.p):0,bg:tone(c.p)}))))))));
  return h("div.progress",null,
    h("section.card.pstand",{"aria-labelledby":"ps-h"},h("span.eyebrow",{id:"ps-h"},"Where you stand"),
      h(Ring,{value:noData?null:m.pass,color:m.pass>=0.6?"var(--verde)":m.pass>=0.35?"var(--giallo)":"var(--rosso)",size:120,label:"Chance to pass a mock",
        sub:(m.ready.k?"from "+m.ready.k+" app mock"+(m.ready.k>1?"s":""):"from your September SIDA mocks")+" · about "+m.E.toFixed(1)+" errors expected"}),
      h("p.standline",null,avg===null?"No scored mocks yet":["Last "+recentN+" mock"+(recentN===1?"":"s")+": ",h("b.num",{key:"b"},avg.toFixed(1)+" errors")," · "+(ready?"ready: 3 straight at 2 or fewer":"pass is 3 or fewer · target 2 or fewer")]),
      h(MockChart,{tests:m.tests}),
      aidedN?h("p.note",null,"Hollow bars: mocks with English opened. They do not count toward your last 3 or the milestones."):null),
    h("section.card.pmiles",{"aria-labelledby":"pm-h"},h("span.eyebrow",{id:"pm-h"},"Milestones"),
      h(Milestones,{miles:m.miles,sel,onSel:setSel}),
      h(MileBar,{x:sx,k:"sel:"}),
      h("button.btn.text",{type:"button",onClick:e=>openMile(sx.id,e.currentTarget)},"What it takes, with your numbers",h(Icon,{d:ICON["chevron-right"],size:16})),
      h("div.mphone",null,m.miles.map(x=>h(MileBar,{key:x.id,x,k:"ph:"})))),
    h("section.card.ppat",{"aria-labelledby":"pp-h"},h("span.eyebrow",{id:"pp-h"},"How you miss"),
      m.R.raw<30?h("p.note",null,"This fills in after about 30 answers."):
      m.pat.map(x=>h("div.patrow",{key:x.label},h("span.plab",null,x.label),h("b.prate.num",{style:{color:x.n?tone(x.w/x.n):"var(--ink-3)"}},x.n?pct(x.w/x.n)+" wrong":"—"),
        h("span.pbar",{"aria-hidden":"true"},h(Fill,{k:"bar:pat:"+x.label,v:x.n?Math.min(1,2.5*x.w/x.n):0,bg:x.n?tone(x.w/x.n):"transparent"})),
        h("span.pmeta",null,x.w+" of "+x.n+" answers · last 60 days")))),
    h("section.card.ptime",{"aria-labelledby":"pt-h"},h("span.eyebrow",{id:"pt-h"},"Time"),h(PaceCard,{m,full:true}),
      h("div.statline",null,
        h(Stat,{k:"Spent",v:fmtHours(m.spentH+m.estH),d:fmtHours(m.spentH)+" logged here"+(m.estH?" + "+fmtHours(m.estH)+" for "+Math.round(m.estH*3)+" earlier mocks":"")}),
        h(Stat,{k:"Still needed",v:m.time.ready?"0 h":fmtHours(0.8*m.time.H)+"–"+fmtHours(1.5*m.time.H),d:m.studyDays.length+" study days · "+Math.round(m.pace7)+" min a day this week · "+Math.round(m.secs)+" s per answer"}))),
    h("section.card.pchap",{"aria-labelledby":"pc-h"},h("span.eyebrow",{id:"pc-h"},"Chapters · weakest first"),
      h("div.chtables",null,table(chs.slice(0,half)),table(chs.slice(half)))),
    h("div.psettings",null,h("button.btn.ghost",{type:"button",onClick:openSettings},h(Icon,{d:ICON.gear}),"Settings")));
}
