"use strict";
/* ============ Coach: the question bank, the answer log, and the model that plans the work ============
   Everything here is plain statistics on one person's answers, not a trained model.
   Log event: [qid, ok 1/0, ms to answer, changed (0 no, 1 right→wrong, 2 other), mode, ts, session id]
   Modes: d baseline · p practice · w weak-subtopic block · g reading set · f fresh · x mock exam
          r review of a mistake · s related question in a review · v "test me" after revision · k deck drill
   Review modes (r s k) move mistakes through the review ladder but are left out of the error-rate estimates,
   because they are drawn from what you already got wrong. */
const EXAM_N=30,EXAM_SECS=20*60,EXAM_MAX=3,EXTRA=EXAM_N-25;
// chapters with two questions in every exam (MIT summary sheet with circolare 19281 of 05/07/2024): precedence signs, safe distance, road rules, motorways and loads, alcohol and first aid
const DOUBLE=[4,11,12,16,21];
const HALF_DAYS=21,K_SUB=4,K_CH=6,BASE_RATE=0.2,TARGET_E=1.8;
const REVIEW_MODES=new Set(["r","s","k"]);   // "test me" (v) is drawn at random from the chapter, so it counts
const LADDER=[1,3,7,14,30];          // days until a mistake comes back, by its streak of right answers
const MODE_NAME={d:"Baseline",p:"Practice",w:"Weak spot",g:"Reading",f:"New questions",x:"Mock exam",r:"Review",s:"Related",v:"Test me",k:"Deck drill"};
const pad2=n=>String(n).padStart(2,"0");
// mocks that count: exam tests without English help (4.7). An "aided" mock still counts as practice and for the gap to the next mock
const scoredTests=ts=>examTests(ts).filter(t=>!t.aided);
const lday=(t=Date.now())=>{const d=new Date(t);return d.getFullYear()+"-"+pad2(d.getMonth()+1)+"-"+pad2(d.getDate());};
const addDays=(iso,n)=>{const d=new Date(iso+"T12:00:00");d.setDate(d.getDate()+n);return lday(d.getTime());};
const daysBetween=(a,b)=>Math.round((Date.parse(b+"T12:00:00")-Date.parse(a+"T12:00:00"))/864e5);
const pct=x=>Math.round(100*x)+"%";
const mmss=s=>Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
const fmtDate=iso=>{const[y,m,d]=iso.split("-");return(+d)+" "+MONTHS[(+m)-1];};
const fmtHours=h=>h<1?Math.round(h*60)+" min":(h<10?h.toFixed(1):Math.round(h))+" h";
const ABS_RE=/\b(sempre|solo|soltanto|mai|tutti|tutte|esclusivamente|qualunque|qualsiasi|unicamente|in ogni caso|nessuno|nessuna|obbligatoriamente)\b/i;   // "comunque" is false only a third of the time: not a tell
const NON_RE=/\bnon\b/i;
/* reading marks (display only; NON_RE and ABS_RE above stay the model's). No lookbehind anywhere: it is a parse error
   on Safari before 16.4 and would blank the page. The left edge is captured as group 1 and kept as plain text. */
const MARK_WORDS={
  neg:["non","né","senza","neanche","nemmeno","neppure"],
  abs:["in\\s+ogni\\s+caso","sempre","soltanto","solamente","solo","mai","tutti","tutte","ogni","esclusivamente","qualunque","qualsiasi","unicamente","nessuno","nessuna","nessun","obbligatoriamente"],
  lim:["tranne","salvo","eccetto","purché"]};
const MARK_SRC="(^|[^\\p{L}])("+[].concat(MARK_WORDS.neg,MARK_WORDS.abs,MARK_WORDS.lim).join("|")+")(?![\\p{L}])";
const markRe=()=>new RegExp(MARK_SRC,"giu");            // a fresh regex per use: /g keeps lastIndex
const markKey=w=>w.toLowerCase().replace(/\s+/g," ");
const MARK_CLASS={};                                    // "non" -> "neg", "in ogni caso" -> "abs", …
Object.keys(MARK_WORDS).forEach(c=>MARK_WORDS[c].forEach(w=>{MARK_CLASS[w.replace(/\\s\+/g," ")]=c;}));
const WORDLINE_ONLY=/(^|[^\p{L}])(deve|devono|può|possono|anche|comunque)(?![\p{L}])/giu;   // only with matchAll / replace
const GLOSS={non:"not","né":"nor",senza:"without",neanche:"not even",nemmeno:"not even",neppure:"not even",
  sempre:"always",solo:"only",soltanto:"only",solamente:"only",mai:"never",tutti:"all",tutte:"all",ogni:"every",
  esclusivamente:"exclusively",qualunque:"any",qualsiasi:"any",unicamente:"solely","in ogni caso":"in every case",
  nessuno:"no one",nessuna:"none",nessun:"no",obbligatoriamente:"compulsorily",
  tranne:"except",salvo:"except",eccetto:"except","purché":"provided that",
  deve:"must",devono:"must","può":"may / can",possono:"may / can",anche:"also",comunque:"anyway / in any case"};
const MARK_EN={neg:["cannot","not","no one","nobody","never","without","neither","nor","no"],
  abs:["always","only","every","exclusively","solely","none"],lim:["except","unless","provided"]};
const MARK_SRC_EN="(^|[^\\p{L}])("+[].concat(MARK_EN.neg,MARK_EN.abs,MARK_EN.lim).map(w=>w.replace(/ /g,"\\s+")).join("|")+")(?![\\p{L}])";
const markReEn=()=>new RegExp(MARK_SRC_EN,"giu");
const MARK_CLASS_EN={};Object.keys(MARK_EN).forEach(c=>MARK_EN[c].forEach(w=>{MARK_CLASS_EN[w]=c;}));
// a plain-text statement cut into pieces: {t} plain text, {t,cls,w} a marked word. Joining every t gives the text back.
function markSplit(text,lang){
  const out=[],cl=lang==="en"?MARK_CLASS_EN:MARK_CLASS;let last=0;
  for(const m of String(text).matchAll(lang==="en"?markReEn():markRe())){const s=m.index+m[1].length,w=m[2];
    if(s>last)out.push({t:text.slice(last,s)});out.push({t:w,cls:cl[markKey(w)]||"abs",w:markKey(w)});last=s+w.length;}
  if(last<text.length)out.push({t:text.slice(last)});
  return out;
}
// the same pieces with every word numbered, for the Reading block (tap the words you think are traps). A marked
// word or phrase is one unit; i is the unit's index, so "picked" holds indexes
const WORD_RE=/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
function markUnits(text){
  const out=[];let i=0;
  markSplit(text,"it").forEach(p=>{
    if(p.cls){out.push(Object.assign({i:i++},p));return;}
    let last=0;for(const m of p.t.matchAll(WORD_RE)){if(m.index>last)out.push({t:p.t.slice(last,m.index)});out.push({t:m[0],i:i++});last=m.index+m[0].length;}
    if(last<p.t.length)out.push({t:p.t.slice(last)});});
  return out;
}
// "You found 1 of 2 trap words." for a set of picked unit indexes; null when there is nothing to say
function foundLine(picked,text){
  const marked=markUnits(text).filter(u=>u.cls);
  if(!marked.length)return picked&&picked.size?"No trap words in this one.":null;
  return"You found "+marked.filter(u=>picked&&picked.has(u.i)).length+" of "+marked.length+" trap word"+(marked.length===1?"":"s")+".";
}
// the reading cause of a wrong answer: the statement's negation, or else its absolute word. pct only when the bank backs it
function readingCause(q,B){
  if(!q)return null;
  const ps=markSplit(q[1],"it").filter(p=>p.cls==="neg"||p.cls==="abs");if(!ps.length)return null;
  const st=w=>{const x=B&&B.wordStats&&B.wordStats[w];return x&&x.n>=30&&x.f/x.n>=0.6?Math.round(100*x.f/x.n):null;};
  const neg=ps.find(p=>p.cls==="neg"),abs=ps.find(p=>p.cls==="abs"&&st(p.w)!==null)||ps.find(p=>p.cls==="abs"),p=neg||abs;
  return{word:p.w,cls:p.cls,gloss:GLOSS[p.w]||"",pct:p.cls==="abs"?st(p.w):null};
}
const PATTERNS=[["With “non”",q=>NON_RE.test(q[1])],["With sempre, solo, mai, tutti…",q=>ABS_RE.test(q[1])],
  ["True statements",q=>q[2]===1],["False statements",q=>q[2]===0],["With a figure",q=>!!q[3]],["Text only",q=>!q[3]]];
const TAG_SOURCE=t=>/^EXAM/i.test(t||"")?"real exam":/^SIDA/i.test(t||"")?"SIDA":"mock";
const SOURCE_W={"real exam":1.5,"SIDA":1.2,"mock":1.2,"practice":1};

let BANK=null,BANKP=null,NOTES=null;
function loadBank(){
  return BANKP||(BANKP=Promise.all([
      // "no-cache": the old server let browsers keep quiz.json a day, and an old copy lacks subtopics and ids
      fetch("bank/quiz.json?v=2",{cache:"no-cache"}).then(r=>{if(!r.ok)throw new Error("HTTP "+r.status);return r.json();})
        .then(d=>{if(!d.chapters||!d.chapters[0]||!d.chapters[0].subs||!d.q[0]||!d.q[0][5])throw new Error("the question list is an old copy: reload the page");return d;}),
      fetch("bank/notes.json",{cache:"no-cache"}).then(r=>r.ok?r.json():{rules:[],words:[],reading:""}).catch(()=>({rules:[],words:[],reading:""})),
      // how hard each question is for learners in general (selection only); without it the draw is plain random
      fetch("bank/difficulty.json",{cache:"no-cache"}).then(r=>r.ok?r.json():{}).catch(()=>({}))])
    .then(([d,n,h])=>{NOTES=n;BANK=indexBank(d,n);BANK.b0=(h&&h.b0)||{};return BANK;}).catch(e=>{BANKP=null;throw e;}));
}
/* English meaning of each statement (bank/en.json, qid -> text); loaded once, only when first shown */
let EN=null,ENP=null,EN_MODE="tap";
function loadEn(){return ENP||(ENP=fetch("bank/en.json",{cache:"no-cache"}).then(r=>r.ok?r.json():{}).catch(()=>({})).then(d=>(EN=d||{})));}
// marks: the English is marked too (non = not); onOpen: called each time it opens; off: render nothing (a mock with English off);
// row: the question screen's help row (Mark words, Skip): the EN pill joins it and the English opens under it
function En({qid,init,hot,marks,onOpen,off,row}){
  const [open,setOpen]=useState(EN_MODE==="always"||!!init),[,tick]=useState(0);
  const openRef=useRef(open);openRef.current=open;
  const onOpenRef=useRef(onOpen);onOpenRef.current=onOpen;
  const toggle=()=>{if(!openRef.current&&onOpenRef.current)onOpenRef.current();openRef.current=!openRef.current;setOpen(openRef.current);};
  useEffect(()=>{if(!EN&&EN_MODE!=="off")loadEn().then(()=>tick(x=>x+1));},[]);
  useEffect(()=>{setOpen(EN_MODE==="always"||!!init);},[qid]);
  useEffect(()=>{if(!hot||off)return;const f=()=>toggle();window.addEventListener("en-toggle",f);return()=>window.removeEventListener("en-toggle",f);},[hot,off]);   // eslint-disable-line
  const t=qid&&EN?EN[qid]:null;
  const none=off||!qid||EN_MODE==="off"||(EN&&!t);
  const btn=none||EN_MODE==="always"?null:h("button",{key:"en",type:"button",className:row?"pill":"enbtn","aria-expanded":String(open),
    disabled:!EN,"aria-busy":EN?undefined:"true",onClick:e=>{e.stopPropagation();toggle();}},open?"Hide English":"EN");
  const txt=!none&&t?(marks?markText(t,"on",true,"en"):t):null,shut=!(open&&txt);   // the text stays in a closed fold, so closing can move too
  const fold=(tag,inner)=>h(tag,{className:"fold en"+(shut?"":" open"),inert:shut?"":undefined,"aria-hidden":shut?"true":undefined},h(tag==="div"?"div":"span",null,inner));
  if(row)return h(React.Fragment,null,h("div.helprow",null,btn,row),txt?fold("div",h("p.entx.qen",{lang:"en"},txt)):null);
  if(none)return null;
  return h("span.en",null,btn,txt?fold("span",h("span.entx",{lang:"en"},txt)):null);
}
/* words you did not understand: prefs.words {word:{n,q:[qid…],d,own}}; meanings from bank/gloss.json (one per word form), loaded on first use */
let GL=null,GLP=null;
function loadGloss(){return GLP||(GLP=fetch("bank/gloss.json",{cache:"no-cache"}).then(r=>r.ok?r.json():{}).catch(()=>({})).then(d=>(GL=d||{})));}
const wkey=t=>String(t||"").toLowerCase().replace(/’/g,"'").replace(/\s+/g," ").trim();
function glossOf(w,words){   // your own meaning first, then the trap-word list, then the glossary; "l'auto" joins "the" and "car"
  const e=words&&words[w];if(e&&e.own)return e.own;if(GLOSS[w])return GLOSS[w];if(!GL)return"";if(GL[w])return GL[w];
  const ps=w.split(/['\s]+/).filter(Boolean);return ps.length>1?ps.map(x=>GLOSS[x]||GL[x]||x).join(" "):"";}
function useGloss(){const [,t]=useState(0);useEffect(()=>{if(!GL)loadGloss().then(()=>t(x=>x+1));},[]);}
const wordsIn=(text,words)=>{if(!text||!words)return[];const out=[],seen=new Set();
  markUnits(String(text)).forEach(u=>{if(u.i===undefined)return;const k=wkey(u.w||u.t);if(words[k]&&!seen.has(k)){seen.add(k);out.push(k);}});return out;};
const wordRe=w=>new RegExp("(^|[^\\p{L}])"+w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&").replace(/'/g,"['’]")+"(?![\\p{L}])","iu");
/* the line under a statement: in word mode the words you tapped, with their meaning and a remove button;
   otherwise the words from your list that are in this statement, as a reminder */
function MyWords({text,words,active,remove}){
  useGloss();
  const ks=wordsIn(text,words);
  if(!active&&!ks.length)return null;
  return h("div",{className:"mywords"+(active?" on":"")},
    active?h("p.mwhint",null,ks.length?"Saved to Your words. Tap a word again to remove it.":"Tap each word you don't understand. It is saved with its meaning."):null,
    ks.length?h("ul.mwlist",null,ks.map(k=>h("li",{key:k},h("b",{lang:"it"},k),h("span",null," = "+(glossOf(k,words)||"no meaning yet")),
      active&&remove?h("button.mwx",{type:"button","aria-label":"Remove "+k,onClick:()=>remove(k)},h(Icon,{d:ICON.close,size:14})):null))):null);
}
/* why an answer is what it is: bank/why.json, qid -> one or two sentences, written for this app from the official answer */
let WHY=null,WHYP=null;
function loadWhy(){return WHYP||(WHYP=fetch("bank/why.json",{cache:"no-cache"}).then(r=>r.ok?r.json():{}).catch(()=>({})).then(d=>(WHY=d||{})));}
function WhyLine({qid,prefs,savePrefs,fold}){   // fold: a "Why?" button first (after a right answer)
  const [,t]=useState(0),[op,setOp]=useState(!fold);
  useEffect(()=>{if(!WHY)loadWhy().then(()=>t(x=>x+1));},[]);
  useEffect(()=>{setOp(!fold);},[qid,fold]);
  const txt=qid&&WHY?WHY[qid]:null;if(!txt)return null;
  if(!op)return h("button.btn.text.whybtn",{type:"button",onClick:()=>setOp(true)},"Why?");
  const flagged=!!(prefs&&prefs.whyFlag&&prefs.whyFlag[qid]);
  return h("div.why",null,h("p.whytx",null,h("b",null,"Why: "),txt),
    savePrefs?h("button.btn.text.whyflag",{type:"button",disabled:flagged,onClick:()=>savePrefs({whyFlag:{[qid]:lday()}})},flagged?"Flagged, thanks: it will be checked":"This reason looks wrong"):null);
}
const bankImg=n=>n?"bank/img/"+n+".png":null;
const subKey=(c,s)=>c+":"+s;

/* bank index: everything the model and the planner look up often */
function indexBank(bank,notes){
  const N=bank.q.length,byQid={},byCh=bank.chapters.map(()=>[]),bySub={},checked=[];
  bank.q.forEach((q,i)=>{byQid[q[5]]=byQid[q[5]]===undefined?i:byQid[q[5]];byCh[q[0]].push(i);
    (bySub[subKey(q[0],q[4])]||(bySub[subKey(q[0],q[4])]=[])).push(i);if(q[6])checked.push(i);});
  const quota=bank.chapters.map((c,i)=>bank.chapters.length===25?(DOUBLE.indexOf(i)>-1?2:1):1+EXTRA*c.n/N);   // ministry table: one per chapter, two for five of them
  // trap words that really occur in a chapter's questions
  const words=(notes&&notes.words)||[],trap=bank.chapters.map(()=>[]);
  words.forEach(([it,en])=>{const k=it.toLowerCase().replace(/[^a-zàèéìòù ]/g,"").trim();if(k.length<4)return;
    bank.chapters.forEach((c,ci)=>{let n=0;for(const i of byCh[ci]){if(bank.q[i][1].toLowerCase().indexOf(k)>-1&&++n>=2)break;}if(n>=2)trap[ci].push([it,en]);});});
  // reading marks: for each negation and absolute word, how many checked statements have it and how many of those are false
  const wordStats={};
  checked.forEach(i=>{const q=bank.q[i],seen=new Set();
    markSplit(q[1],"it").forEach(p=>{if((p.cls==="neg"||p.cls==="abs")&&!seen.has(p.w)){seen.add(p.w);
      const x=wordStats[p.w]||(wordStats[p.w]={n:0,f:0});x.n++;if(q[2]===0)x.f++;}});});
  return Object.assign({},bank,{N,byQid,byCh,bySub,checked,quota,trap,wordStats});
}

/* ---- the log: server documents plus batches not sent yet ---- */
const OUTBOX="patente-outbox-v1";
const MEM_OUT=new Map();   // batches not yet confirmed, kept in memory too in case localStorage is full
const lsOut=()=>{try{return JSON.parse(localStorage.getItem(OUTBOX)||"[]");}catch(e){return[];}};
const outboxRead=()=>{const a=lsOut(),ids=new Set(a.map(b=>b.session.id));MEM_OUT.forEach((b,id)=>{if(!ids.has(id))a.push(b);});return a;};
const outboxWrite=a=>{try{localStorage.setItem(OUTBOX,JSON.stringify(a));return true;}catch(e){return false;}};
const outboxDrop=id=>{MEM_OUT.delete(id);outboxWrite(lsOut().filter(x=>x.session.id!==id));};
const DEAD="patente-outbox-refused";
function deadLetter(b,e){try{const a=JSON.parse(localStorage.getItem(DEAD)||"[]");a.push({batch:b,error:String(e.message||e),at:Date.now()});localStorage.setItem(DEAD,JSON.stringify(a.slice(-20)));}catch(x){}}
async function sendBatch(b){
  const r=await fetch("/api/log",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b),redirect:"manual"});
  if(r.type==="opaqueredirect"||r.status===401||r.status===403)throw new Error("sign-in needed");
  if(r.status>=400&&r.status<500){const e=new Error("the server refused it (HTTP "+r.status+")");e.refused=true;throw e;}
  if(!r.ok)throw new Error("HTTP "+r.status);
  if(!/json/.test(r.headers.get("content-type")||""))throw new Error("unexpected reply (sign-in page?)");
}
let FLUSHING=null,AGAIN=false;
function flushOutbox(){
  if(FLUSHING){AGAIN=true;return FLUSHING;}
  FLUSHING=(async()=>{let sent=0,err=null,refused=0;
    do{AGAIN=false;
      for(const b of outboxRead()){
        try{await sendBatch(b);sent++;outboxDrop(b.session.id);}
        catch(e){if(e.refused){deadLetter(b,e);outboxDrop(b.session.id);refused++;continue;}err=e;break;}
      }
    }while(AGAIN&&!err);
    return{sent,refused,left:outboxRead().length,err};})().finally(()=>{FLUSHING=null;});
  return FLUSHING;
}
function queueBatch(b){MEM_OUT.set(b.session.id,b);
  const stored=outboxWrite(lsOut().filter(x=>x.session.id!==b.session.id).concat([b]));
  return flushOutbox().then(r=>Object.assign({stored},r));}
const newId=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
async function fetchLog(){
  const r=await fetch("/api/log?since=",{cache:"no-store",redirect:"manual"});
  if(!r.ok||!/json/.test(r.headers.get("content-type")||""))throw new Error("log not loaded");
  return r.json();
}
/* all events and sessions, oldest first; batches still in the outbox count already */
function flatten(docs,outbox){
  const ev=[],ses=[],seen=new Set();
  (docs||[]).forEach(d=>{Object.values(d.sessions||{}).forEach(s=>{seen.add(s.id);ses.push(Object.assign({day:d.day},s));});
    (d.events||[]).forEach(e=>ev.push(e));});
  (outbox||[]).forEach(b=>{if(seen.has(b.session.id))return;ses.push(Object.assign({day:b.day,pending:true},b.session));
    b.events.forEach(e=>ev.push(e.slice(0,6).concat([b.session.id],e.length>6?[e[6]]:[])));});
  ev.sort((a,b)=>a[5]-b[5]);
  return{ev,ses};
}

/* ---- estimates (docs/EVALUATION-MODEL.md, "Final decision") ----
   Readiness comes from timed mocks only. Training is planned question by question: a question you missed before is
   about three times more likely to be missed again, while chapter levels from SIDA proved to be noise. */
const SCHOOL_OK=false;   // SIDA school sheets are left out until the overlap check explains them (tools/school_overlap.py)
const isSchool=e=>e[4]==="sd"&&/^SIDA-S-/.test(e[6]||"");
const FRESH_MORE=20,READY_BEFORE=3,BUDGET_DEFAULT=45,DAY_CAP=150,BREAK_EVERY=45,EXTRA_MIN=15,PRACTICE_N=30;
// late chapters SIDA barely covered: they come first among new questions until they have a few answers (Distanza di sicurezza needs 25)
const UNKNOWN_CH=[11,20,21,22,14,15,17,23,8,18];
const unknownLeft=(R,c)=>UNKNOWN_CH.indexOf(c)>-1?Math.max(0,(c===11?25:15)-R.rawC[c]):0;
const logit=p=>Math.log(p/(1-p)),sigm=x=>1/(1+Math.exp(-x));
function lgam(x){const g=[76.18009172947146,-86.50532032941677,24.01409824083091,-1.231739572450155,0.1208650973866179e-2,-0.5395239384953e-5];
  let y=x,t=x+5.5;t-=(x+0.5)*Math.log(t);let s=1.000000000190015;for(const c of g)s+=c/++y;return -t+Math.log(2.5066282746310005*s/x);}
const lbeta=(a,b)=>lgam(a)+lgam(b)-lgam(a+b);
const lchoose=(n,k)=>lgam(n+1)-lgam(k+1)-lgam(n-k+1);
function binomCdf(k,n,p){let s=0;for(let i=0;i<=k;i++)s+=Math.exp(lchoose(n,i)+i*Math.log(Math.max(p,1e-12))+(n-i)*Math.log(Math.max(1-p,1e-12)));return Math.min(1,s);}
function betaBinomCdf(k,n,a,b){let s=0;for(let i=0;i<=k;i++)s+=Math.exp(lchoose(n,i)+lbeta(i+a,n-i+b)-lbeta(a,b));return Math.min(1,s);}
// the smallest k with P(X <= k) >= q under a beta-binomial(n, a, b): the range of ONE mock, luck of the draw included
function betaBinomQuant(q,n,a,b){let s=0;for(let i=0;i<=n;i++){s+=Math.exp(lchoose(n,i)+lbeta(i+a,n-i+b)-lbeta(a,b));if(s>=q-1e-9)return i;}return n;}
// exam days are Rome days, whatever the device clock says (a mock started after midnight on a device clock ahead of Rome belongs to the evening before)
const ROME_FMT=(()=>{try{return new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Rome",year:"numeric",month:"2-digit",day:"2-digit"});}catch(e){return null;}})();
const romeDay=t=>ROME_FMT?ROME_FMT.format(new Date(t)):lday(t);
function betaQuant(a,b,q){   // by a grid on (0,1): plenty for a range shown to one decimal
  const n=2000,d=[];let tot=0;for(let i=0;i<n;i++){const x=(i+0.5)/n,v=Math.exp((a-1)*Math.log(x)+(b-1)*Math.log(1-x)-lbeta(a,b))/n;d.push(v);tot+=v;}
  let c=0;for(let i=0;i<n;i++){c+=d[i]/tot;if(c>=q)return(i+0.5)/n;}return 1;}
// app mocks that count: timed, without English (the September SIDA mocks are the prior, not data)
const appMocks=ts=>scoredTests(ts).filter(t=>/^MOCK-/.test(t.id||"")).slice().sort((a,b)=>(a.date||"").localeCompare(b.date||"")||(a.order||0)-(b.order||0));
const SEPT_PRIOR=[18.9,71.1];   // fallback only (no SIDA mock in the log): 6.3 errors of 30, worth 3 mocks
const PRIOR_MOCKS=3,PRIOR_HALF=14,PRIOR_FLOOR=1/3;
/* the starting point before app mocks: your SIDA mocks in the log (a sheet SIDA-X and its second half SIDA-M-X are one mock),
   the newer ones counting more (half-life 14 days). Worth 3 mocks when fresh, losing half every 14 days down to 1 mock. */
function sidaPrior(ev,now){
  const by={};
  for(const e of ev){if(e[4]!=="sd"||e[5]>=now)continue;const s=e[6]||"";if(!/^SIDA-/.test(s)||/^SIDA-[TS]-/.test(s))continue;
    const k=s.replace(/^SIDA-M-/,"SIDA-"),x=by[k]||(by[k]={n:0,w:0,ts:Infinity});x.n++;if(!e[1])x.w++;if(e[5]<x.ts)x.ts=e[5];}
  const ms=Object.values(by).filter(x=>x.n>=23);
  if(!ms.length){const T=SEPT_PRIOR[0]+SEPT_PRIOR[1];return{a:SEPT_PRIOR[0],b:SEPT_PRIOR[1],n:0,E:EXAM_N*SEPT_PRIOR[0]/T,worth:T/EXAM_N,from:null,to:null,fallback:true};}
  let last=0,first=Infinity;for(const x of ms){if(x.ts>last)last=x.ts;if(x.ts<first)first=x.ts;}
  let sw=0,se=0;for(const x of ms){const w=Math.pow(0.5,(last-x.ts)/864e5/PRIOR_HALF);sw+=w;se+=w*x.w/x.n;}
  const th=Math.min(0.95,Math.max(0.02,se/sw)),worth=PRIOR_MOCKS*Math.max(PRIOR_FLOOR,Math.pow(0.5,Math.max(0,now-last)/864e5/PRIOR_HALF)),T=EXAM_N*worth;
  return{a:th*T,b:(1-th)*T,n:ms.length,E:EXAM_N*th,worth,from:first,to:last,fallback:false};
}
// startOf: test id -> time of its first answer (the mock's day and age come from it, not from the device-dated t.date)
function readiness(tests,now,prior,startOf){
  const P=prior||{a:SEPT_PRIOR[0],b:SEPT_PRIOR[1]},S=startOf||{};
  const ms=appMocks(tests).map(t=>{const t0=S[t.id]||null;return Object.assign({},t,{t0,day:t0?romeDay(t0):t.date});}),k=ms.length,wp=Math.max(0,3-0.6*k)/3;   // the prior loses 0.6 mock of weight per app mock, gone at the 5th
  let a=P.a*wp,b=P.b*wp;
  ms.forEach(t=>{const at=t.t0||Date.parse((t.date||lday(now))+"T12:00:00"),age=Math.max(0,(now-at)/864e5),w=Math.pow(0.5,age/14),e=Math.max(0,Math.min(EXAM_N,+t.errors||0));
    a+=w*e;b+=w*(EXAM_N-e);});
  a=Math.max(a,0.5);b=Math.max(b,0.5);
  const theta=a/(a+b),lo=betaQuant(a,b,0.1),hi=betaQuant(a,b,0.9);
  // Elo/Ehi: where your AVERAGE is (80%); Plo/Phi: what ONE mock will likely give (80%), the range shown as "a mock"
  return{k,a,b,theta,E:EXAM_N*theta,Elo:EXAM_N*lo,Ehi:EXAM_N*hi,Plo:betaBinomQuant(0.1,EXAM_N,a,b),Phi:betaBinomQuant(0.9,EXAM_N,a,b),
    p:betaBinomCdf(EXAM_MAX,EXAM_N,a,b),pLo:binomCdf(EXAM_MAX,EXAM_N,hi),pHi:binomCdf(EXAM_MAX,EXAM_N,lo),prior:wp>0,wp,pr:P,mocks:ms};
}
function chapterRates(B,ev,now,theta){   // own answers per chapter and subtopic (decayed); SIDA only as raw counts per rule
  const th=theta||0.21,C=B.chapters.length,Nc=new Array(C).fill(0),Wc=new Array(C).fill(0),rawC=new Array(C).fill(0),lastC=new Array(C).fill(0),sub={};
  const Sn=new Array(C).fill(0),Sw=new Array(C).fill(0),ss={};let N=0,W=0,raw=0;
  for(const e of ev){const qi=B.byQid[e[0]];if(qi===undefined||e[5]>now)continue;const q=B.q[qi],bad=e[1]?0:1,k=subKey(q[0],q[4]);
    if(e[4]==="sd"){if(isSchool(e)&&!SCHOOL_OK)continue;const x=ss[k]||(ss[k]={rn:0,rw:0});x.rn++;x.rw+=bad;Sn[q[0]]++;Sw[q[0]]+=bad;continue;}
    const w=Math.pow(0.5,(now-e[5])/864e5/HALF_DAYS);
    if(e[5]>lastC[q[0]])lastC[q[0]]=e[5];
    Nc[q[0]]+=w;Wc[q[0]]+=w*bad;rawC[q[0]]++;N+=w;W+=w*bad;raw++;
    const s=sub[k]||(sub[k]={N:0,W:0,raw:0,bad:0});s.N+=w;s.W+=w*bad;s.raw++;s.bad+=bad;}
  // a chapter has its own level only from 40 answers of your own, shrunk to your overall rate
  const pc=Nc.map((n,c)=>rawC[c]>=40?(Wc[c]+40*th)/(n+40):th);
  for(const k in ss)if(!sub[k])sub[k]={N:0,W:0,raw:0,bad:0};
  for(const k in sub){const s=sub[k],x=ss[k]||{rn:0,rw:0};s.sn=x.rn;s.sw=x.rw;s.p=(s.bad+x.rw+2)/(s.raw+x.rn+10);}   // a rule: own + SIDA answers, pulled to 20%
  const E=pc.reduce((a,p,c)=>a+B.quota[c]*p,0);
  return{pg:th,pc,Nc,rawC,lastC,sidaN:Sn,sidaW:Sw,sub,E,raw};
}
const subRate=(R,c,s)=>{const x=R.sub[subKey(c,s)];return x?x.p:0.2;};
// what a rule is worth now: its share of the exam times how likely you miss it; late chapters SIDA barely covered count double until sampled
function subValue(B,R,c,s){const n=(B.bySub[subKey(c,s)]||[]).length;return B.quota[c]*(n/Math.max(1,B.chapters[c].n))*subRate(R,c,s)*(unknownLeft(R,c)?2:1);}
// how likely you miss this question now, and why, in one plain line
function questionRisk(B,m,qi){
  const q=B.q[qi],h=m.byQ[q[5]]||[],th=m.theta;let x=logit(th);const why=[];
  if(m.R.rawC[q[0]]>=40)x+=logit(Math.min(0.95,Math.max(0.01,m.R.pc[q[0]])))-logit(th);
  const sdMiss=h.filter(e=>e[4]==="sd"&&!e[1]);
  if(sdMiss.length){x+=1.0;why.push("Missed on SIDA in "+MONTHS[new Date(sdMiss[sdMiss.length-1][5]).getMonth()]+(sdMiss.length>1?" ("+sdMiss.length+" times)":""));}
  let ow=0,orr=0,lastOwn=0;
  for(const e of h){if(e[4]==="sd")continue;const w=Math.pow(0.5,(m.now-e[5])/864e5/21);if(e[1]){x-=1.3*w;orr++;}else{x+=1.2*w;ow++;}lastOwn=e[5];}
  if(ow||orr)why.push(ow?"wrong "+ow+"×"+(orr?", right "+orr+"×":"")+" here":"right "+orr+"× here");
  if(!h.length)why.push(m.R.rawC[q[0]]<15?"New: chapter you have barely tried":"New question");
  const w=why.join(" · ");return{p:sigm(x),why:w?w[0].toUpperCase()+w.slice(1):w,lastOwn};
}
function theilSen(pts){const sl=[];for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++){const dx=pts[j][0]-pts[i][0];if(dx>1e-6)sl.push((pts[j][1]-pts[i][1])/dx);}
  if(!sl.length)return null;sl.sort((a,b)=>a-b);return sl[Math.floor(sl.length/2)];}

/* ---- mistakes: every question ever answered wrong, plus every card of the deck ----
   An old SIDA mistake closes with one right answer here (one you always got wrong needs two, on different days);
   four different questions right in a row on its rule close the single misses there. */
function buildMistakes(B,ev,cards,prefs,now){
  const per={};   // qi -> log answers
  for(const e of ev){const qi=B.byQid[e[0]];if(qi===undefined)continue;(per[qi]||(per[qi]=[])).push(e);}
  const noon=d=>Date.parse(d+"T12:00:00"),today_=lday(now);
  const subOwn={};ev.filter(e=>e[4]!=="sd").forEach(e=>{const qi=B.byQid[e[0]];if(qi===undefined)return;
    const k=subKey(B.q[qi][0],B.q[qi][4]);(subOwn[k]||(subOwn[k]=[])).push(e);});
  const run4=(k,after)=>{const xs=(subOwn[k]||[]).filter(e=>e[5]>after),seen=new Set(),last=[];
    for(let i=xs.length-1;i>=0&&last.length<4;i--){if(seen.has(xs[i][0]))continue;seen.add(xs[i][0]);last.push(xs[i]);}
    return last.length>=4&&last.every(e=>e[1]);};
  const cardHist=cs=>{const out=[];cs.forEach(c=>{const d0=c.added||"2026-09-01";out.push([null,0,0,0,"c",noon(d0)-1]);
    (c.correctDays||[]).forEach(d=>{if(d>=d0)out.push([null,1,0,0,"c",noon(d)]);});});return out;};
  const mk=(qi,cs)=>{
    const h=((qi>=0&&per[qi])||[]).concat(cardHist(cs)).sort((a,b)=>a[5]-b[5]);
    const wrongs=h.filter(e=>!e[1]);
    if(!wrongs.length)return null;
    let streak=0;const okDays=new Set();
    for(let i=h.length-1;i>=0;i--){if(!h[i][1])break;streak++;okDays.add(lday(h[i][5]));}
    const days=Array.from(okDays).sort(),lastTs=h[h.length-1][5];
    const span=days.length?daysBetween(days[0],days[days.length-1]):0;
    let learned=days.length>=2&&span>=3;   // a mistake of your own: right on two days at least 3 days apart, nothing wrong since
    const sidaOnly=!cs.length&&wrongs.every(e=>e[4]==="sd");let check=false,always=false,origin=null;
    if(sidaOnly&&qi>=0){
      const sdR=h.filter(e=>e[4]==="sd"&&e[1]),lw=wrongs[wrongs.length-1][5];
      always=wrongs.length>=2&&!sdR.length;
      origin=wrongs.some(e=>!/^SIDA-T-/.test(e[6]||""))?"mock":"topic";
      const own=h.filter(e=>e[5]>lw&&e[1]&&e[4]!=="sd"),ownDays=new Set(own.map(e=>lday(e[5])));
      const laterSida=sdR.some(e=>e[5]>lw),groupA=wrongs.length===1&&/^SIDA-T-A/.test(wrongs[0][6]||"");
      const k=subKey(B.q[qi][0],B.q[qi][4]);
      learned=always?ownDays.size>=2:(own.length>=1||laterSida||groupA||run4(k,lw));
      if(!learned)check=true;}
    const lastWrong=wrongs[wrongs.length-1],card=cs[0]||null;
    const fresh=!learned&&!sidaOnly&&!lastWrong[1]&&lastWrong===h[h.length-1]&&lday(lastWrong[5])===today_;   // missed today: its rule is reviewed today
    const due=lday(lastTs+(learned?30:LADDER[Math.min(days.length,3)])*864e5);
    const fromLog=wrongs.filter(e=>e[0]);
    const source=card?TAG_SOURCE(card.test):fromLog.some(e=>e[4]==="sd")?"SIDA":fromLog.some(e=>e[4]==="x")?"mock":"practice";
    const qid=qi>=0?B.q[qi][5]:null;
    const tags=((card&&card.tag&&card.tag!=="?"?card.tag:"")||(qid&&prefs.tags?prefs.tags[qid]:"")||(lastWrong[3]===1?"D":"")||"").split(",").filter(Boolean);
    let pAgain=[0.6,0.35,0.2,0.1][Math.min(days.length,3)];
    if(days.length&&daysBetween(days[days.length-1],lday(now))>14)pAgain+=0.1;
    const risk=pAgain*(SOURCE_W[source]||1)*(tags.some(t=>t==="L"||t==="D")?1.2:1);
    return{qi,card,cards:cs,times:wrongs.length,streak,okDays:days.length,closed:learned,check,always,origin,today:fresh,due,lastTs,lastWrong,source,tags,risk,
      ch:qi>=0?B.q[qi][0]:(card&&card.ch>=0?card.ch:-1),sub:qi>=0?B.q[qi][4]:(card&&card.sub>=0?card.sub:-1)};
  };
  const items=[],byQi={},linked={};
  cards.forEach(c=>{if(c.answer==="?")return;const qi=c.qid&&B.byQid[c.qid]!==undefined?B.byQid[c.qid]:-1;
    if(qi>=0)(linked[qi]||(linked[qi]=[])).push(c);else{const it=mk(-1,[c]);if(it)items.push(it);}});
  for(const qi in linked){const it=mk(+qi,linked[qi]);if(it){items.push(it);byQi[qi]=it;}}
  for(const qi in per){if(byQi[qi])continue;const it=mk(+qi,[]);if(it){items.push(it);byQi[qi]=it;}}
  return{items,byQi};
}
// the order old SIDA mistakes are checked in: always wrong, then September mocks, then the latest topic sheets; ties by exam weight
function sidaQueue(B,m){
  const rank=it=>it.always?0:it.origin==="mock"?1:2;
  return m.checks.filter(it=>it.qi>=0&&B.q[it.qi][6]).slice().sort((a,b)=>rank(a)-rank(b)||(rank(a)===2?b.lastTs-a.lastTs:0)||B.quota[b.ch]-B.quota[a.ch]||b.times-a.times);
}
const SIDA_WHY=it=>it.always?"Wrong every time on SIDA ("+it.times+"×)":it.origin==="mock"?"Missed in a SIDA mock":"Missed on a SIDA topic sheet in "+MONTHS[new Date(it.lastTs).getMonth()];
function buildModel(B,docs,outbox,cards,tests,prefs){
  const now=Date.now(),today_=lday(now);
  const all=flatten(docs,outbox),ses=all.ses;
  const ev=SCHOOL_OK?all.ev:all.ev.filter(e=>!isSchool(e));
  const est=ev.filter(e=>!REVIEW_MODES.has(e[4]));
  const first={},startOf={};for(const e of all.ev)if(e[6]&&!(first[e[6]]<=e[5]))first[e[6]]=e[5];
  ses.forEach(s=>{if(s.testId){const t0=first[s.id]||s.start;if(t0&&!(startOf[s.testId]<=t0))startOf[s.testId]=t0;}});
  const prior0=sidaPrior(ev,now),ready=readiness(tests,now,prior0,startOf),theta=ready.theta;
  const R=chapterRates(B,est,now,theta);
  const byQ={};for(const e of ev)(byQ[e[0]]||(byQ[e[0]]=[])).push(e);
  const M=buildMistakes(B,ev,cards,prefs,now);
  const open=M.items.filter(it=>!it.closed&&!it.check),checks=M.items.filter(it=>it.check);   // checks: old SIDA errors not yet re-tested
  const ms=ev.slice(-200).filter(e=>e[4]!=="sd").map(e=>e[2]).filter(x=>x>500&&x<120000).sort((a,b)=>a-b);
  const secs=ms.length>=20?Math.min(90,Math.max(8,ms[Math.floor(ms.length/2)]/1000)):30;
  const recent=est.filter(e=>now-e[5]<60*864e5&&e[4]!=="sd");
  const pat=PATTERNS.map(([label,f])=>{let n=0,w=0;for(const e of recent){const qi=B.byQid[e[0]];if(qi===undefined||!f(B.q[qi]))continue;n++;if(!e[1])w++;}return{label,n,w,rate:n?w/n:null};});
  let tn=0,tw=0,pn=0,pw=0;
  for(const e of recent){const qi=B.byQid[e[0]];if(qi===undefined)continue;const t=B.q[qi][1];
    if(NON_RE.test(t)||ABS_RE.test(t)){tn++;if(!e[1])tw++;}else{pn++;if(!e[1])pw++;}}
  const examEv=ev.filter(e=>e[4]==="x").slice(-90),hurt=examEv.filter(e=>e[3]===1).length;
  const words=Object.keys((prefs&&prefs.words)||{}).length;
  const reading={tn,tw,pn,pw,trapRate:tn?tw/tn:null,plainRate:pn?pw/pn:null,examN:examEv.length,hurtPer30:examEv.length?30*hurt/examEv.length:null,words};
  // time: what you spent in the app; estimated sessions (SIDA imports) are left out
  const dayMs={};ses.forEach(s=>{if(s.estimated)return;dayMs[s.day]=(dayMs[s.day]||0)+(s.activeMs||0);});
  const loggedIds=new Set(ses.map(s=>s.testId||s.id));
  const estTests=tests.filter(t=>!isChapter(t)&&!loggedIds.has(t.id)&&!loggedIds.has("mock-"+t.id));
  const spentH=Object.values(dayMs).reduce((a,b)=>a+b,0)/36e5,estH=estTests.length*20/60;
  const studyDays=Object.keys(dayMs).filter(d=>dayMs[d]>60000).sort();
  let last7=0;for(let i=0;i<7;i++)last7+=dayMs[addDays(today_,-i)]||0;
  const pace7=last7/7/60000;
  const clock={today:Math.round((dayMs[today_]||0)/60000),week:Math.round(last7/60000),total:spentH};
  // the trend: app mock errors against the hours you had spent by then (6 mocks over 3+ hours, or it is noise)
  let H_emp=null,slope=null,trend="none";const series=[];
  {const cumAt={};let cum=0;Object.keys(dayMs).sort().forEach(d=>{cum+=dayMs[d]/36e5;cumAt[d]=cum;});
    ready.mocks.forEach(t=>{const d=Object.keys(cumAt).filter(x=>x<=(t.date||today_)).pop();series.push([d?cumAt[d]:0,+t.errors||0,t.date]);});}
  if(series.length>=6&&series[series.length-1][0]-series[0][0]>=3){slope=theilSen(series);
    if(slope!==null&&slope<-0.01){trend="improving";H_emp=Math.max(0,(ready.E-2.5)/(-slope));}else trend="flat";}
  const mdl={now,today:today_,ev,evAll:all.ev,ses,est,R,byQ,theta,ready,startOf,E:ready.E,pass:ready.p,M,open,checks,secs,pat,reading,dayMs,clock,spentH,estH,studyDays,pace7,H_emp,slope,trend,series,prefs,tests,cards};
  mdl.miles=milestones(B,mdl);
  mdl.time=timeLeft(B,mdl);
  mdl.course=courseToDate(mdl);
  return mdl;
}

/* ---- milestones ---- */
// the booking rule, checked on your last 10 app mocks
function bookingChecks(m){
  const l10=m.ready.mocks.slice(-10),n=l10.length,fresh=l10.filter(t=>t.fresh!==false&&t.timed!==false).length;
  const span=n?daysBetween(l10[0].day||l10[0].date||m.today,l10[n-1].day||l10[n-1].date||m.today):0;
  const pass=l10.filter(t=>t.errors<=3).length,over4=l10.filter(t=>t.errors>4).length,over5=l10.filter(t=>t.errors>5).length;
  const mean=n?l10.reduce((a,t)=>a+t.errors,0)/n:null;
  const subs={};l10.slice(-5).forEach(t=>(t.missedSubs||[]).forEach(k=>{subs[k]=(subs[k]||0)+1;}));
  const twice=Object.keys(subs).filter(k=>subs[k]>=2).length;
  const c=(t,v,ok)=>({t,v,ok:!!ok});
  return[c("10 mocks over 7 days or more, fresh, timed, without English",n+" of 10"+(n?" · over "+(span+1)+" day"+(span?"s":""):"")+(fresh<n?" · "+(n-fresh)+" not fresh":""),n===10&&span>=6&&fresh===10),
    c("8 or more of them at 3 errors or fewer",pass+" of "+n,n===10&&pass>=8),
    c("At most one above 4 errors, none above 5",over4+" above 4 · "+over5+" above 5",n===10&&over4<=1&&!over5),
    c("2.5 errors or fewer on average, no rule missed twice in the last 5",(mean===null?"no mocks yet":mean.toFixed(1)+" average")+(twice?" · "+twice+" rule"+(twice>1?"s":"")+" missed twice":""),n===10&&mean<=2.5&&!twice)];
}
const wordingErrs=(t,pr)=>(t.missed||[]).filter(q=>String((pr.tags||{})[q]||"").indexOf("L")>-1).length;
function milestones(B,m){
  const R=m.R,C=B.chapters.length,mk=m.ready.mocks;
  const last5=mk.slice(-5);
  const subsOpen=new Set(m.open.filter(it=>it.ch>=0).map(it=>subKey(it.ch,it.sub)));
  const chOk=c=>R.rawC[c]>=40&&R.pc[c]<=(B.quota[c]>=1.4?0.07:0.10);
  const out=[];
  const add=(id,name,goal,done,progress,detail)=>out.push({id,name,goal,done,progress:Math.max(0,Math.min(1,progress)),detail});
  add("M0","First mock","One cold timed mock: 30 questions, 20 minutes, no English, no revision before. It is where you stand",
    mk.length>=1,mk.length?1:0,mk.length?mk.length+" mock"+(mk.length>1?"s":"")+" taken":"no mock yet");
  const r5=last5.filter(t=>t.fresh!==false),okW=r5.filter(t=>wordingErrs(t,m.prefs)<=1).length;
  add("M1","Reading","5 fresh mocks without English, each with at most 1 error you tagged as Italian wording; keep your words list going",
    r5.length===5&&okW===5,okW/5,okW+" of 5 mocks with 1 wording error or fewer · "+m.reading.words+" words saved");
  const okC=B.chapters.filter((_,c)=>chOk(c)).length;
  add("M2","Coverage","Every chapter has 40 answers of your own and at most 10% wrong (7% for the chapters with 2 questions)",
    okC===C,okC/C,okC+" of "+C+" chapters there");
  const m3=m.open.length<=10&&m.E<=2.5;
  add("M3","Mistakes cleared","10 or fewer open mistakes, and 2.5 or fewer errors expected in a mock",
    m3,0.5*Math.min(1,10/Math.max(10,m.open.length))+0.5*Math.min(1,Math.max(0,(m.ready.pr.E-m.E)/Math.max(0.5,m.ready.pr.E-2.5))),
    m.open.length+" open mistakes in "+subsOpen.size+" subtopics · "+m.E.toFixed(1)+" errors expected");
  const good5=last5.filter(t=>t.errors<=3).length,mean5=last5.length?last5.reduce((a,t)=>a+t.errors,0)/last5.length:null;
  const timeOk=last5.every(t=>t.secs===undefined||t.secs<=EXAM_SECS-180);
  const m4=last5.length===5&&good5>=4&&mean5<=2&&timeOk;
  add("M4","Mock form","4 of your last 5 mocks with 3 errors or fewer, 2.0 on average, each finished with 3 minutes to spare",
    m4,last5.length?(good5/4)*0.6+(mean5!==null?Math.min(1,2/Math.max(2,mean5))*0.4:0):0,
    last5.length?good5+" of last "+last5.length+" passed · average "+mean5.toFixed(1):"no mocks yet");
  const bc=bookingChecks(m),okB=bc.filter(x=>x.ok).length;
  add("M5","Book the exam","Your last 10 mocks: 8 or more at 3 errors or fewer, at most one above 4 and none above 5, 2.5 on average, no rule missed twice in the last 5",
    okB===4,okB/4,okB+" of 4 booking checks · "+Math.min(10,mk.length)+" of 10 mocks");
  return out;
}
const currentMile=miles=>miles.find(x=>!x.done)||null;

/* ---- time left, ready range, tentative exam date ---- */
function nextWeekday(iso){let d=iso;while([0,6].indexOf(new Date(d+"T12:00:00").getDay())>-1)d=addDays(d,1);return d;}
function timeLeft(B,m){
  const R=m.R,pr=m.prefs,C=B.chapters.length;
  if(m.miles[5].done)return{H:0,ready:true};
  let A=0;for(let c=0;c<C;c++)A+=Math.max(0,40-R.rawC[c]);
  A+=3*m.open.length+m.checks.length;
  const mk=m.ready.mocks,good=mk.slice(-10).filter(t=>t.errors<=3).length;
  const mocksNeeded=Math.max(1,10-Math.min(10,mk.length))+Math.max(0,8-good);
  const gapH=Math.max(0,m.E-2.5)*2;   // about 2 hours of rule work per expected error above 2.5
  let H_model=A*m.secs/3600+mocksNeeded*0.45+gapH;
  let H=H_model,note="";
  if(m.trend==="improving"&&m.H_emp!==null)H=Math.min(3*H_model,Math.max(H_model,m.H_emp));
  if(m.trend==="flat"){H=H_model*1.5;note="your mock errors are not falling yet, so this is stretched by half";}
  H=Math.max(1,H);
  const planned=m.studyDays.filter(d=>d>=addDays(m.today,-13)).length<3;   // your own pace from 3 study days in the last 2 weeks
  const pace=planned?(+pr.budget||BUDGET_DEFAULT):Math.max(5,m.pace7);
  const dateAt=(hours,mins)=>addDays(m.today,Math.ceil(hours*60/mins));
  const lo=dateAt(0.8*H,pace),hi=dateAt(1.5*H,pace);
  const buffer=+pr.buffer>=0?+pr.buffer:21;   // book about 3 weeks out
  const exam=nextWeekday(addDays(hi,buffer));
  const whatIf=[45,90,150].map(mins=>({mins,exam:nextWeekday(addDays(dateAt(1.5*H,mins),buffer))}));
  // a date set in Settings: the minutes a day it takes to be ready READY_BEFORE days before it; the daily plan grows to that (up to the day cap)
  let booked=null,budget=+pr.budget||BUDGET_DEFAULT;
  if(pr.examDate){const left=daysBetween(m.today,pr.examDate),days=Math.max(1,left-READY_BEFORE),up5=x=>Math.ceil(x/5)*5;
    if(left<=0)booked={date:pr.examDate,daysLeft:left,past:true};
    else{const need=up5(H*60/days),safe=up5(1.5*H*60/days),fits=need<=DAY_CAP;
      const earliest=nextWeekday(addDays(m.today,Math.ceil(H*60/DAY_CAP)+READY_BEFORE)),safeDate=nextWeekday(addDays(m.today,Math.ceil(1.5*H*60/DAY_CAP)+READY_BEFORE));
      booked={date:pr.examDate,daysLeft:left,studyDays:days,need,safe,fits,earliest,safeDate,ahead:pace*days/60-H,onTrack:pace>=need,raised:false};
      if(need>budget){booked.raised=true;booked.from=budget;budget=Math.min(DAY_CAP,need);}}}
  return{A,gapH,mocksNeeded,H_model,H_emp:m.H_emp,H,lo,hi,exam,whatIf,pace,planned,booked,buffer,note,budget,ready:false};
}
// the road to a set exam date: three stages, and what is practical when the date is tight
//   build (first 60% of the study days): the normal day, coverage first
//   sharpen (next 40%): a second mock is offered first among the extras; revise the rules mocks keep hitting
//   final (the last READY_BEFORE+4 days): mocks, error review, old misses; new questions only on rules your mocks miss
function courseToDate(m){
  const t=m.time,b=t&&t.booked;if(!b||b.past)return null;
  const days=b.studyDays,d1=addDays(m.today,Math.floor(days*0.6)),d2=addDays(b.date,-(READY_BEFORE+4));
  const stage=b.daysLeft<=READY_BEFORE+4?"final":m.today>=d1?"sharpen":"build";
  // at the plan's daily minutes, how much of the hours left fits before the date, and the errors you would likely carry in
  const hoursThere=t.budget*days/60,share=Math.min(1,hoursThere/Math.max(0.1,t.H));
  const Eat=Math.max(2.5,m.E-(m.E-2.5)*share),th=Math.min(0.95,Eat/EXAM_N);
  const pAt=binomCdf(EXAM_MAX,EXAM_N,th);
  const stages=[{id:"build",label:"Build",from:m.today,to:d1<d2?d1:d2,what:"the normal day: mock, its errors, 30 practice questions; every chapter to 40 answers"},
    {id:"sharpen",label:"Sharpen",from:d1<d2?d1:d2,to:d2,what:"second mock first among the extras; revise the rules your mocks keep hitting"},
    {id:"final",label:"Final days",from:d2,to:b.date,what:"mocks, error review and old misses only; new questions just on rules your mocks miss"}].filter(s=>s.to>s.from||s.id==="final");
  return{stage,stages,share,hoursThere,Eat,pAt,fits:b.fits&&share>=1,date:b.date,
    practical:share>=1?"At "+t.budget+" min a day you cover all of it with time to spare for mocks.":
      "At "+t.budget+" min a day you get through about "+Math.round(share*100)+"% of the work before "+fmtDate(b.date)+
      ": likely about "+Eat.toFixed(1)+" errors there, "+Math.round(pAt*100)+"% chance to pass. The plan puts the costliest rules and old misses first."};
}
// the exam date in one plain sentence; tone ok | behind | late
function bookLine(t){
  const b=t&&t.booked;if(!b)return null;
  const fm=n=>n>=60?Math.floor(n/60)+" h"+(n%60?" "+(n%60)+" min":""):n+" min",D=fmtDate(b.date);
  if(b.past)return{tone:"behind",text:"The exam date you set ("+D+") has passed. Set the new one in Settings."};
  if(!b.fits)return{tone:"late",text:"Exam "+D+" is too soon: it needs about "+fm(b.need)+" a day, more than the "+fm(DAY_CAP)+" that still sticks. "+
    "Earliest realistic date: "+fmtDate(b.earliest)+" ("+fmtDate(b.safeDate)+" to be safe). Move it in Settings; today's plan is set to "+fm(DAY_CAP)+"."};
  const head="Exam "+D+" · "+b.daysLeft+" day"+(b.daysLeft===1?"":"s")+" left. ";
  if(b.onTrack)return{tone:"ok",text:head+"On track: about "+fm(b.need)+" a day is enough ("+fm(b.safe)+" to be safe), you average "+fm(Math.round(t.pace))+"."};
  return{tone:"behind",text:head+"You need about "+fm(b.need)+" a day ("+fm(b.safe)+" to be safe) to be ready "+READY_BEFORE+" days before"+
    (b.raised?"; today's plan is set to "+fm(t.budget)+".":": today's "+fm(t.budget)+" plan covers it if you do it every day.")};
}
const recentlyAnswered=(m,days)=>{const s=new Set(),t=m.now-days*864e5;for(const e of m.ev)if(e[5]>=t)s.add(e[0]);return s;};
// a mock: checked questions by the ministry table; questions not seen in the last 14 days first, then the least recently seen
function examDraw(B,m){
  const seen={};if(m)for(const e of m.ev)if(e[4]!=="sd")seen[e[0]]=Math.max(seen[e[0]]||0,e[5]);
  const cut=m?m.now-14*864e5:0,fresh=i=>!(seen[B.q[i][5]]>cut);
  const by=B.chapters.map(()=>[]);B.checked.forEach(i=>by[B.q[i][0]].push(i));
  const pick=new Set(),figs=new Set();
  const add=i=>{const f=B.q[i][3];if(pick.has(i)||(f&&figs.has(f)))return false;pick.add(i);if(f)figs.add(f);return true;};
  const order=a=>{const f=shuffle(a.filter(fresh)),o=a.filter(i=>!fresh(i)).sort((x,y)=>(seen[B.q[x][5]]||0)-(seen[B.q[y][5]]||0));return f.concat(o);};
  by.forEach((a,c)=>{const want=Math.round(B.quota[c]);let got=0;for(const i of order(a)){if(got>=want)break;if(add(i))got++;}});
  for(const i of order(B.checked)){if(pick.size>=EXAM_N)break;add(i);}
  return shuffle(Array.from(pick)).slice(0,EXAM_N);
}
// a random order that puts questions hard for learners in general first: weighted draw without replacement (Efraimidis-Spirakis).
// b0 is standardised within the candidates, as the spread inside one rule is small: weight exp(HARD_K*z), z=(b0-mean)/max(sd,HARD_SD_MIN), so a question 1 sd harder is e times as likely
// HARD_SD_MIN: rules whose questions are nearly equal in difficulty stay close to a plain random draw (small differences are mostly noise)
const HARD_K=1,HARD_SD_MIN=0.2;
function hardOrder(B,a){
  const d=B.b0||{},v=a.map(i=>d[B.q[i][5]]||0),n=v.length,mu=v.reduce((x,y)=>x+y,0)/(n||1),sd=Math.sqrt(v.reduce((x,y)=>x+(y-mu)*(y-mu),0)/(n||1));
  return a.map((i,j)=>({i,k:Math.log(Math.random()||1e-12)/Math.exp(HARD_K*(v[j]-mu)/Math.max(sd,HARD_SD_MIN))})).sort((x,y)=>y.k-x.k).map(x=>x.i);
}
function pickFrom(B,pool,n,avoid,prefer){   // prefer: questions never answered; avoid: qids answered lately; harder first within each group
  const a=hardOrder(B,pool.filter(i=>!avoid.has(B.q[i][5])));
  const fresh=a.filter(i=>!prefer.has(B.q[i][5])),old=a.filter(i=>prefer.has(B.q[i][5]));
  return fresh.concat(old).slice(0,n);
}
function answeredSet(B,m){   // questions to draw last: answered before, except SIDA mistakes not yet re-tested, which come first with the new ones
  const s=new Set(m.ev.map(e=>e[0]));m.checks.forEach(it=>{if(it.qi>=0)s.delete(B.q[it.qi][5]);});return s;
}
function siblings(B,qi,n,avoid,answered){   // questions on the same rule, unseen first, at least one with the other answer
  const q=B.q[qi],pool=(B.bySub[subKey(q[0],q[4])]||[]).filter(i=>i!==qi&&B.q[i][6]&&!avoid.has(B.q[i][5]));
  const unseen=i=>!(answered&&answered.has(B.q[i][5]));
  const srt=a=>hardOrder(B,a).sort((x,y)=>unseen(y)-unseen(x));
  const other=srt(pool.filter(i=>B.q[i][2]!==q[2])),same=srt(pool.filter(i=>B.q[i][2]===q[2]));
  const out=[];if(other.length)out.push(other[0]);for(const i of same.concat(other.slice(1))){if(out.length>=n)break;if(out.indexOf(i)<0)out.push(i);}
  return out;
}
// new questions: rules drawn in proportion to their value, at most 4 per rule, unseen first, harder ones more likely
function freshDraw(B,m,n,used,avoid,known,onlySubs){
  const subs=[];for(const k in B.bySub){const[c,s]=k.split(":").map(Number);if(onlySubs&&onlySubs.indexOf(k)<0)continue;const v=subValue(B,m.R,c,s);if(v>0)subs.push({k,c,s,v});}
  const per={},out=[];let sum=subs.reduce((a,x)=>a+x.v,0);
  for(let tries=0;out.length<n&&tries<n*8&&sum>0;tries++){let r=Math.random()*sum,x=subs[0];for(const y of subs){r-=y.v;if(r<=0){x=y;break;}}
    if((per[x.k]||0)>=4)continue;
    const got=pickFrom(B,(B.bySub[x.k]||[]).filter(i=>B.q[i][6]&&!used.has(B.q[i][5])),1,avoid,known);
    if(got.length){used.add(B.q[got[0]][5]);out.push(got[0]);per[x.k]=(per[x.k]||0)+1;}}
  return out;
}
function smartDraw(B,m,ci,n){   // Practice: ci<0 any chapter by value; else that chapter, the rules worth most first
  const avoid=recentlyAnswered(m,1),known=answeredSet(B,m),used=new Set();
  const subs=ci>=0?B.chapters[ci].subs.map((_,s)=>subKey(ci,s)):null;
  return shuffle(freshDraw(B,m,n,used,avoid,known,subs));
}
const freshWhy=(B,m,qi)=>{const q=B.q[qi];return m.R.rawC[q[0]]<15?"New: chapter you have barely tried":"New question · "+B.chapters[q[0]].subs[q[4]];};

// each question of a round carries the model's risk (logged with the answer) and, outside a mock, why it was picked
function withRisk(B,m,spec){
  if(!m||!spec||!spec.blocks)return spec;
  return Object.assign({},spec,{blocks:spec.blocks.map(b=>Object.assign({},b,{items:b.items.map(it=>{
    if(it.qi===undefined||it.qi<0)return it;const r=questionRisk(B,m,it.qi);
    return Object.assign({},it,{risk:Math.round(r.p*1000)/1000,why:spec.exam?undefined:(it.why||r.why)});})}))});
}
/* ---- revision suggestions (after errors, never before a mock) ---- */
function hiddenNow(pr,key,today_){const v=pr.hidden&&pr.hidden[key];return v==="never"||(v&&v>today_);}
function revisedRecently(pr,key,today_,days){const d=pr.revised&&pr.revised[key];return d&&daysBetween(d,today_)<days;}
function revisionSuggestions(B,m){
  const pr=m.prefs;if(pr.revise===false)return[];
  const R=m.R,out=[],t=m.today;
  const bySub={};m.open.forEach(it=>{if(it.ch<0)return;const k=subKey(it.ch,it.sub>=0?it.sub:-1);(bySub[k]||(bySub[k]=[])).push(it);});
  const cand={};
  for(const k in R.sub){const x=R.sub[k],c=+k.split(":")[0];if(x.raw>=3&&x.p>=2*m.theta)(cand[k]||(cand[k]={k,c,subs:[+k.split(":")[1]],mist:[]}));}
  for(const k in bySub){if(bySub[k].length>=2){const[c,s]=k.split(":").map(Number);(cand[k]||(cand[k]={k,c,subs:s>=0?[s]:[],mist:[]})).mist=bySub[k];}}
  const byCh={};Object.values(cand).forEach(x=>{(byCh[x.c]||(byCh[x.c]=[])).push(x);});
  const list=[];
  for(const c in byCh){const xs=byCh[c],ch=+c;
    const g=xs.reduce((a,x)=>a+(x.subs.length?subValue(B,R,ch,x.subs[0]):B.quota[ch]*R.pc[ch]),0);
    const mist=xs.reduce((a,x)=>a.concat(x.mist||[]),[]);
    const key=xs.length>=2?"ch:"+ch:"sub:"+xs[0].k;
    const subs=xs.length>=2?xs.reduce((a,x)=>a.concat(x.subs),[]):xs[0].subs;
    const name=xs.length>=2||!subs.length?B.chapters[ch].name:B.chapters[ch].subs[subs[0]];
    const sx=subs.map(s=>R.sub[subKey(ch,s)]).filter(Boolean),n=sx.reduce((a,x)=>a+x.raw,0),w=sx.reduce((a,x)=>a+x.bad,0);
    const why=mist.length>=2?mist.length+" open mistakes here"+(n?" · "+w+" of your "+n+" answers wrong":""):w+" of your "+n+" answers wrong, twice your rate";
    list.push({kind:"errors",key,ch,subs,name,why,g,mist});}
  list.sort((a,b)=>b.g-a.g);
  for(const x of list){if(out.length>=2)break;if(hiddenNow(pr,x.key,t)||revisedRecently(pr,x.key,t,3)||revisedRecently(pr,"ch:"+x.ch,t,3))continue;out.push(x);}
  return out;
}
const needsFirstRevision=(m,ch)=>m.prefs.revise!==false&&m.R.rawC[ch]<5&&!(m.prefs.revised&&m.prefs.revised["ch:"+ch]);
const chapterTest=(B,m,c,n)=>({title:B.chapters[c].name,mode:"p",blocks:[{label:B.chapters[c].name,mode:"p",
  revise:needsFirstRevision(m,c)?{kind:"first",ch:c,subs:[],name:B.chapters[c].name}:null,items:smartDraw(B,m,c,n||20).map(qi=>({qi,mode:"p",why:freshWhy(B,m,qi)}))}]});
// rules your recent mocks keep hitting: the subtopics missed in 2 of your last 5 mocks
function mockRules(B,m){const cnt={};m.ready.mocks.slice(-5).forEach(t=>(t.missedSubs||[]).forEach(k=>{cnt[k]=(cnt[k]||0)+1;}));
  return Object.keys(cnt).filter(k=>cnt[k]>=2&&B.bySub[k]).sort((a,b)=>cnt[b]-cnt[a]);}
// a mock's day is the Rome day of its first answer (t.date is the device's day); falls back to t.date for old tests
const takenToday=(m,t)=>{const t0=(m.startOf||{})[t.id];return t0?romeDay(t0)===romeDay(m.now):t.date===m.today;};
const mocksToday=m=>m.ready.mocks.filter(t=>takenToday(m,t)).concat(m.tests.filter(t=>t.aided&&/^MOCK-/.test(t.id||"")&&takenToday(m,t)));
const lastMockTs=m=>{let t=0;for(const s of m.ses)if(s.mode==="x"&&s.end>t)t=s.end;return t;};

/* ---- today's plan: a cold mock, its errors with their rules, then 30 practice questions ---- */
function todayPlan(B,m){
  const pr=m.prefs,budget=(m.time&&m.time.budget)||+pr.budget||BUDGET_DEFAULT;   // raised when an exam date needs more
  const avoid=recentlyAnswered(m,1),known=answeredSet(B,m),used=new Set();
  const take=list=>{const out=[];for(const i of list){const k=B.q[i][5];if(used.has(k))continue;used.add(k);out.push(i);}return out;};
  const blocks=[];
  // 1. the cold mock, first thing, once a day
  const mockedToday=mocksToday(m).length>0;
  if(!mockedToday)blocks.push({id:"mock",label:"Timed mock",mode:"x",exam:true,items:[],
    why:"30 questions in 20 minutes, no English, no revision before · the only thing that measures where you stand"});
  // 2. today's errors: the rule again, on 3 other questions each (the question itself comes back tomorrow)
  const sToday=m.ev.filter(e=>e[4]==="s"&&lday(e[5])===m.today);
  const reviewed=it=>{const k=subKey(B.q[it.qi][0],B.q[it.qi][4]),need=Math.min(3,(B.bySub[k]||[]).length-1);
    return sToday.filter(e=>{if(e[5]<=it.lastWrong[5])return false;const qi=B.byQid[e[0]];return qi!==undefined&&subKey(B.q[qi][0],B.q[qi][4])===k;}).length>=need;};
  const errs=m.open.filter(it=>it.today&&it.qi>=0&&!reviewed(it)).sort((a,b)=>b.lastTs-a.lastTs),eit=[];
  for(const it of errs){const qn=B.q[it.qi];used.add(qn[5]);
    for(const s of take(siblings(B,it.qi,3,avoid,known)))eit.push({qi:s,mode:"s",why:"Same rule as today's error: "+B.chapters[qn[0]].subs[qn[4]]});}
  if(eit.length)blocks.push({id:"errs",label:"Today's errors: the same rules",mode:"s",items:eit,n:errs.length,
    why:errs.length+" error"+(errs.length>1?"s":"")+" today · 3 other questions on each rule, so you learn the rule, not the sentence"});
  // 3. practice: up to 10 re-asks due, 10 old SIDA mistakes, the rest new questions
  const N=PRACTICE_N,due=m.open.filter(it=>!it.today&&it.due<=m.today).sort((a,b)=>b.risk-a.risk),rit=[];
  for(const it of due){if(rit.length>=10)break;
    if(it.qi>=0){if(used.has(B.q[it.qi][5]))continue;used.add(B.q[it.qi][5]);rit.push({qi:it.qi,mode:"r",why:"Due again: missed "+daysBetween(lday(it.lastWrong[5]),m.today)+" days ago"});}
    else if(it.card&&it.card.answer!=="?")rit.push({card:it.card.id,mode:"k",why:"Due again: from your deck"});}
  if(rit.length)blocks.push({id:"rev",label:"Due again",mode:"r",items:rit,why:due.length+" mistake"+(due.length>1?"s":"")+" due · back after 1, 3, 7 and 14 days"});
  const q=sidaQueue(B,m).filter(it=>!used.has(B.q[it.qi][5])&&!avoid.has(B.q[it.qi][5])),sit=[];
  for(const it of q){if(sit.length>=10)break;used.add(B.q[it.qi][5]);sit.push({qi:it.qi,mode:"r",why:SIDA_WHY(it)});}
  if(sit.length)blocks.push({id:"sida",label:"Old SIDA mistakes",mode:"r",items:sit,
    why:m.checks.length+" left · always-wrong first, then your September mocks · right once here closes one"});
  const room=Math.max(15,N-rit.length-sit.length);
  // final days before a set exam: new questions only on rules your mocks miss (and today's errors), when there are any
  const fin=m.course&&m.course.stage==="final"?mockRules(B,m).concat(m.open.filter(it=>it.today&&it.ch>=0).map(it=>subKey(it.ch,it.sub))):null;
  let fr=fin&&fin.length?freshDraw(B,m,room,used,avoid,known,fin):[];
  if(fr.length<room)fr=fr.concat(freshDraw(B,m,room-fr.length,used,avoid,known));
  if(fr.length)blocks.push({id:"fresh",label:"New questions",mode:"f",items:fr.map(qi=>({qi,mode:"f",why:freshWhy(B,m,qi)})),
    why:"most mock errors come from questions you have never missed · the rules worth most first, late chapters you barely tried first"});
  const total=blocks.reduce((a,b)=>a+(b.exam?EXAM_N:b.items.length),0);
  return{blocks,N,total,mins:Math.round(blocks.reduce((a,b)=>a+(b.exam?20:b.items.length*m.secs/60),0)),budget};
}
/* after the daily budget: 15-minute blocks, one at a time, until about 2.5 hours */
function extraBlocks(B,m,plan){
  const mins=m.clock.today,left=DAY_CAP-mins,n=Math.max(10,Math.round(EXTRA_MIN*60/m.secs)),out=[];
  if(left<=0)return out;
  const avoid=recentlyAnswered(m,1),known=answeredSet(B,m),used=new Set();
  (plan?plan.blocks:[]).forEach(b=>b.items.forEach(it=>{if(it.qi!==undefined)used.add(B.q[it.qi][5]);}));
  const errSubs=[...new Set(m.ev.filter(e=>!e[1]&&e[4]!=="sd"&&lday(e[5])===m.today).map(e=>{const qi=B.byQid[e[0]];return qi===undefined?null:subKey(B.q[qi][0],B.q[qi][4]);}).filter(Boolean))];
  if(errSubs.length){const qs=freshDraw(B,m,n,new Set(used),avoid,known,errSubs);
    if(qs.length)out.push({id:"rules",label:"New questions on today's error rules",why:qs.length+" questions on the "+errSubs.length+" rule"+(errSubs.length>1?"s":"")+" you missed today",
      spec:{title:"More · today's rules",mode:"t",blocks:[{id:"rules",label:"Today's error rules",mode:"f",items:qs.map(qi=>({qi,mode:"f",why:"Same rule as today's error"}))}]}});}
  // 20 more new questions from the whole bank: most mock errors come from questions never missed (replay: 72-79%)
  {const u2=new Set(used);out.forEach(x=>x.spec&&x.spec.blocks.forEach(b=>b.items.forEach(it=>u2.add(B.q[it.qi][5]))));
    const qs=freshDraw(B,m,FRESH_MORE,u2,avoid,known);
    if(qs.length)out.push({id:"fresh2",label:qs.length+" more new questions",why:"most mock errors come from questions you have never missed",
      spec:{title:"More · new questions",mode:"t",blocks:[{id:"fresh2",label:"New questions",mode:"f",items:qs.map(qi=>({qi,mode:"f",why:freshWhy(B,m,qi)}))}]}});}
  const sq=sidaQueue(B,m).filter(it=>!used.has(B.q[it.qi][5])&&!avoid.has(B.q[it.qi][5])).slice(0,10);
  if(sq.length)out.push({id:"sida2",label:"10 more old SIDA mistakes",why:m.checks.length+" still to check",
    spec:{title:"More · old SIDA mistakes",mode:"t",blocks:[{id:"sida",label:"Old SIDA mistakes",mode:"r",items:sq.map(it=>({qi:it.qi,mode:"r",why:SIDA_WHY(it)}))}]}});
  const mr=mockRules(B,m);
  if(mr.length){const ch=+mr[0].split(":")[0],subs=mr.filter(k=>+k.split(":")[0]===ch).slice(0,3).map(k=>+k.split(":")[1]);
    const qs=freshDraw(B,m,10,new Set(used),avoid,known,subs.map(s=>subKey(ch,s)));
    out.push({id:"revmock",label:"Revise "+B.chapters[ch].name,why:"rules your recent mocks keep hitting: "+subs.map(s=>B.chapters[ch].subs[s]).join(", "),
      revise:{kind:"errors",ch,subs,name:B.chapters[ch].name},
      spec:{title:"Revise · "+B.chapters[ch].name,mode:"t",blocks:[{id:"revmock",label:B.chapters[ch].name,mode:"v",revise:{kind:"errors",ch,subs,name:B.chapters[ch].name},items:qs.map(qi=>({qi,mode:"v",why:"Rule your mocks keep hitting"}))}]}});}
  const mt=mocksToday(m).length,since=lastMockTs(m)?(m.now-lastMockTs(m))/60000:1e9;
  if(left>=30&&mt>=1&&mt<2)out.push({id:"mock2",label:"A second mock",mock:true,wait:since<60?Math.ceil(60-since):0,
    why:since<60?"in "+Math.ceil(60-since)+" min: an hour after the first":"your second and last mock today"});
  if(m.course&&m.course.stage!=="build"){const k=out.findIndex(x=>x.id==="mock2");if(k>0)out.unshift(out.splice(k,1)[0]);}
  return out;
}
/* the state of the day on Today, one at a time: resume > done > first > midday > fresh
   "first" means no answer of your own yet (SIDA imports do not count), not "few answers" */
function dayState(m,plan,live,gc){
  if(live&&live.ans&&Object.keys(live.ans).length)return"resume";
  if(gc.done)return"done";
  if(!m.ev.some(e=>e[4]!=="sd"))return"first";
  if(gc.mins>0)return"midday";
  return"fresh";
}
