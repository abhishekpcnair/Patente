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
  // v is in the deps: any committed mismatch between the painted and the real value schedules the catch-up again,
  // so a cancelled frame (a re-render, a view transition) can never leave the old value painted
  useEffect(()=>{LASTVAL.set(key,value);if(v===value)return;if(REDUCED()){setV(value);return;}
    let id2=0;const id=requestAnimationFrame(()=>{id2=requestAnimationFrame(()=>setV(value));});
    const safety=setTimeout(()=>setV(value),400);   // rAF can stall in a hidden tab or during a transition
    return()=>{cancelAnimationFrame(id);cancelAnimationFrame(id2);clearTimeout(safety);};},[key,value,v]);   // eslint-disable-line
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
  return h("ol.route2",null,steps.map((s,i)=>{const isNow=s.state==="now",pst=isNow?"now":(painted[i]||s.state),pNow=isNow;   // the lagging paint never hides the live active stop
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
    h("p",null,"Book for about ",h("b.big",null,examRange(m))," · at "+paceTxt+", "+fmtHours(0.8*t.H)+"–"+fmtHours(1.5*t.H)+" more, then "+bufTxt(t)+" to the exam."),booked);
  return h("div.pace",null,
    h("p",null,"At "+paceTxt+": about ",h("b",null,fmtHours(0.8*t.H)+"–"+fmtHours(1.5*t.H))," more, ready ",
      h("b",null,fmtDate(t.lo)+" – "+fmtDate(t.hi)),". Book for about ",h("b.big",null,examRange(m)),
      ", "+bufTxt(t)+" after you are ready"+(m.miles[4].done?".":" (firm once your mocks pass).")),
    t.note?h("p.note",null,"Note: "+t.note+"."):null,
    booked,
    h("div.whatif",null,whatIfs(m).map(w=>h("span",{key:w.mins},w.mins+" min a day → exam about ",h("b",null,fmtDate(w.exam))))),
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
// the booking date: the ready range plus the booking buffer. A range while fewer than 5 mocks back the estimate, so one mock does not move "the" date
function examRange(m){
  const t=m.time,from=nextWeekday(addDays(t.lo,t.buffer));
  return m.ready.k<5&&from<t.exam?fmtDate(from)+" – "+fmtDate(t.exam):fmtDate(t.exam);
}
const bufTxt=t=>t.buffer>=14?Math.round(t.buffer/7)+" weeks":t.buffer===7?"a week":t.buffer+" days";
function examLine(m){
  const t=m.time;if(!t)return"";
  if(t.booked&&!t.booked.past)return"Exam booked "+fmtDate(t.booked.date);
  if(t.ready)return"Ready to book the exam";
  return m.R.raw>=30?"Book for about "+examRange(m)+" ("+bufTxt(t)+" after you are ready)":"";
}
// what-if lines from your own pace up: your pace, twice it, 150 min (the day cap)
function whatIfs(m){
  const t=m.time,base=Math.max(5,Math.round(t.pace)),out=[];
  [base,Math.min(DAY_CAP,2*base),DAY_CAP].forEach(mins=>{if(out.some(w=>w.mins===mins))return;
    out.push({mins,exam:nextWeekday(addDays(addDays(m.today,Math.ceil(1.5*t.H*60/mins)),t.buffer))});});
  return out;
}
// a stretch of the road: the fill and the "You are here" pin grow only when the value changed since it was last shown (none on first render)
function RoadFill({id,v,pin}){
  const p=useChanged("road:"+id,v),w=Math.round(100*p)+"%";
  return h(React.Fragment,null,h("i",{style:{width:w}}),
    pin?h("span",{className:"erpin"+(p>0.5?" r":""),style:{left:w}},h("span.erpintag",null,pin)):null);
}
function ExamRoad({m,onOpen}){
  const [foc,setFoc]=useState(-1);   // roving tabindex: the road is one Tab stop; Left/Right/Home/End move along it
  if(!m)return h("div.examroad.wait",null,h("ol.erstops",{"aria-hidden":"true"},["M0","M1","M2","M3","M4","M5"].map((id,i)=>
      h("li",{key:id,className:"erstop later"},h("span.erseg",null),h("span.erbtn",null,h("span.erkm",null,i),h("span.erlab",null,h("b",null,id)," "+MILE_SHORT[id]))))),
    h("p.ercap",null,"The road to the exam: six milestones. It fills in once your answers load."));
  const miles=m.miles,cur=currentMile(miles),ci=cur?miles.indexOf(cur):miles.length,nx=cur?miles.slice(ci+1).find(x=>!x.done)||null:null,ex=examLine(m);
  const tab=foc>=0&&foc<miles.length?foc:Math.min(ci,miles.length-1);
  const key=e=>{const n=miles.length,k=e.key;let j=-1;
    if(k==="ArrowRight"||k==="ArrowDown")j=(tab+1)%n;else if(k==="ArrowLeft"||k==="ArrowUp")j=(tab+n-1)%n;else if(k==="Home")j=0;else if(k==="End")j=n-1;
    if(j<0)return;e.preventDefault();e.stopPropagation();setFoc(j);
    const bs=e.currentTarget.closest("ol").querySelectorAll("button.erbtn");if(bs[j])bs[j].focus();};
  return h("nav.examroad",{"aria-label":"Road to the exam"},
    h("ol.erstops",null,miles.map((x,i)=>{const st=x.done?"done":i===ci?"now":"later",fill=x.done?1:i===ci?x.progress:0;
      const lab=x.id+" "+x.name+": "+(x.done?"reached":st==="now"?"you are here, "+mileNow(x):"later")+". Show what it takes";
      return h("li",{key:x.id,className:"erstop "+st,"aria-current":st==="now"?"step":undefined},
        h("span.erseg",{"aria-hidden":"true"},h(RoadFill,{id:x.id,v:fill,style:{width:Math.round(100*fill)+"%"},pin:st==="now"?"You are here · "+mileNow(x):null})),
        h("button.erbtn",{type:"button","aria-label":lab,title:x.id+" "+x.name,tabIndex:i===tab?0:-1,onKeyDown:key,onFocus:()=>setFoc(i),onClick:e=>onOpen(x.id,e.currentTarget)},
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
const TABS=[["today","Today","route"],["mistakes","Mistakes","list-x"],["progress","Progress","bars"],["stats","Stats","target"],["deck","Deck","cards"]];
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
  const clampV=(k,v)=>k==="budget"?Math.max(5,+v||BUDGET_DEFAULT):k==="buffer"?Math.max(0,+v||0):(v||null);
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
