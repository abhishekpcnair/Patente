"use strict";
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
// the time in the app today (spec 1): a clock icon and "38 min"; it never ticks, so it moves only between questions
function SbClock({mins}){
  return h("span.clockchip.num",{role:"timer","aria-label":"Time in the app today: "+fmtMins(mins)},h(Icon,{d:ICON.clock,size:16}),fmtMins(mins));
}
function SessionBar({label,count,errs,quit,lane,mins}){
  return h("div.sbar",null,
    h("button.sbx",{type:"button",onClick:quit,"aria-label":"Stop here and save",title:"Stop here and save"},h(Icon,{d:ICON.close})),
    h("span.sblabel",null,h("b",null,label),h("span.sbsep",{"aria-hidden":"true"}," · "),h("span.sbcount",null,count+(errs?" · "+errs+" wrong":""))),
    typeof mins==="number"?h(SbClock,{mins}):null,
    lane);
}
// the phase the bar names (spec 6): the review, the day's practice, or the extra block's own title
const PRAC_IDS={rev:1,sida:1,fresh:1};
function phaseLabel(spec,blk){
  if(blk.id==="errs")return"Review · today's errors";
  if(PRAC_IDS[blk.id]&&spec.title==="Practice")return"Practice";
  return spec.title&&spec.title!=="Session"?spec.title:blk.label;
}
/* ---- the error review (spec 6): before the siblings of a rule, the error itself: the statement, the rule, its words ---- */
// errs blocks: consecutive items on one subtopic form a group; the group's first position gets the card. pos -> {start,len,errs}
function errGroups(B,m,spec,queue){
  const out={};let g=null;
  queue.forEach((it,k)=>{const b=spec.blocks[it.bi];
    if(!b||b.id!=="errs"||it.qi===undefined){g=null;return;}
    const sk=subKey(B.q[it.qi][0],B.q[it.qi][4]);
    if(g&&g.bi===it.bi&&g.sk===sk){g.len++;return;}
    g={bi:it.bi,sk,start:k,len:1};out[k]=g;});
  const open=(m&&m.open)||[];
  Object.values(out).forEach(x=>{x.errs=open.filter(it=>it.today&&it.qi>=0&&!fromReview(it)&&subKey(B.q[it.qi][0],B.q[it.qi][4])===x.sk).sort((a,b)=>b.lastTs-a.lastTs).slice(0,3);});
  const list=Object.values(out).filter(x=>x.errs.length);
  list.forEach((x,i)=>{x.idx=i;x.of=list.length;});
  return out;
}
const fromReview=it=>!!(it.lastWrong&&it.lastWrong[4]==="s");   // missed on a review sibling: back tomorrow as a re-ask, not reviewed again today
// the words of a statement worth knowing: trap words, your own words, then the longer content words, each with its English
const ERR_COMMON=new Set(["essere","questo","questa","quello","quella","quando","possono","devono","veicolo","veicoli","strada","segnale","raffigurato","figura","conducente"]);
function errWords(text,words){
  const seen=new Set(ERR_COMMON),out=[];
  const add=(k,force)=>{if(!k||seen.has(k))return;const g=glossOf(k,words);if(!g||g===k)return;if(!force&&k.length<6)return;seen.add(k);out.push({k,g});};
  const us=markUnits(text).filter(u=>u.i!==undefined);
  us.filter(u=>u.cls).forEach(u=>add(wkey(u.w||u.t),true));
  us.forEach(u=>{const k=wkey(u.w||u.t);if(words&&words[k])add(k,true);});
  us.slice().sort((a,b)=>(b.w||b.t).length-(a.w||a.t).length).forEach(u=>add(wkey(u.w||u.t),false));
  return out.slice(0,6);
}
function ErrorCard({B,m,grp,cards,prefs,onGo}){
  useGloss();
  const first=B.q[grp.errs[0].qi],ch=first[0],subName=B.chapters[ch].subs[first[4]];
  const words=(prefs&&prefs.words)||{},marks=marksPref(prefs)!=="off";
  const linked=grp.errs.map(it=>cards.find(c=>c.qid===B.q[it.qi][5]&&c.rule)).filter(Boolean);
  const rule=linked.length?linked[0].rule:null;
  const notes=rule?[]:notesFor(ch,[subName]).hit.filter(r=>!noteHidden(prefs,grp.sk,r.title)).slice(0,1);
  const ws=errWords(grp.errs.map(it=>B.q[it.qi][1]).join(" "),words);
  const [,setW]=useState(0);useEffect(()=>{if(!WHY)loadWhy().then(()=>setW(x=>x+1));},[]);
  const whyQs=WHY?grp.errs.map(it=>B.q[it.qi][5]).filter(id=>WHY[id]):[];
  const r0=B.q[grp.errs[0].qi][2]?"VERO":"FALSO",sameAns=grp.errs.every(it=>B.q[it.qi][2]===first[2]);
  const n=grp.len,many=grp.errs.length>1,wide=!(window.matchMedia&&window.matchMedia("(max-width:999px)").matches);
  return h("div.errcard.card.ecin",{onAnimationEnd:settle("ecin")},
    h("div.echead",null,h("span.eyebrow",null,"Today's error "+(grp.idx+1)+" of "+grp.of),
      h("p.where",null,h("span.badge",null,B.chapters[ch].name),subName)),
    h("div.errq",null,grp.errs.map(it=>{const q=B.q[it.qi],right=q[2]?"V":"F",said=right==="V"?"F":"V";
      return h(StatementRow,{key:it.qi,q,marks,sub:["You said "+vf(said)+" · it is ",h("b",{key:"b"},vf(right))]});})),
    h("div.vsect.ecrule",null,h("h3",null,rule||notes.length||!whyQs.length?(many?"The rule behind these":"The rule"):sameAns?"Why it is "+r0:"Why"),
      rule?h("p.rule",{dangerouslySetInnerHTML:{__html:rule}}):
      notes.length?h(NoteFold,{note:notes[0],label:"Your note: ",sk:grp.sk,open:wide}):
      whyQs.length?whyQs.map(id=>h(WhyLine,{key:id,qid:id})):
      h("p.rule",null,"No written rule for this one yet. Read the "+(n===1?"next question":n+" questions")+" as one rule: "+subName+".")),
    ws.length?h("div.vsect.ecwords",null,h("h3",null,"Words in it"),
      h("ul.wchips.errw",null,ws.map(x=>h("li",{key:x.k},h("span.chip",null,h("b",{lang:"it"},x.k),h("span",null," "+x.g)))))):null,
    h("div.nav-row.ecgo",null,h("button.btn.big",{type:"button","data-primary":"",onClick:onGo},
      n+" similar question"+(n===1?"":"s"),h(Icon,{key:"i",d:ICON["chevron-right"],size:18}),h("kbd",{key:"k"},"Enter"))),
    h("p.note.ecnote",null,"Same rule, other sentences. The question itself comes back tomorrow."));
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
  const [errSeen,setErrSeen]=useState(R0.errSeen||{});  // error review: group start position -> true once its error card was read
  const errShown=useRef(Date.now());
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
  const mNow=useRef(m);mNow.current=m;   // the model as last rendered: the debrief waits for the one after the save
  const toTop=()=>{if(top.current)requestAnimationFrame(()=>{const el=top.current;if(!el)return;
    const y=el.getBoundingClientRect().top+window.scrollY-barBottom()-8;
    if(Math.abs(window.scrollY-Math.max(0,y))>1)window.scrollTo({top:Math.max(0,y),behavior:REDUCED()?"auto":"smooth"});});};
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
    const ok=liveWrite({spec:Object.assign({},spec,{key:undefined,resume:undefined}),sid:sid.current,start:startTs.current,pos,ans,revDone,errSeen,
      active:active.current,revMs:revMs.current,run:run.current,last:Date.now(),enPeeks:enPeeks.current,markPeeks:markPeeks.current});
    if(!ok&&!warned.current){warned.current=true;setStoreFull(true);}
  },[pos,ans,revDone,errSeen,peeks]);   // eslint-disable-line
  // phone and narrow screens: the verdict is inserted at full height, then the page scrolls to it on the next frame
  useEffect(()=>{if(!show)return;const id=requestAnimationFrame(()=>{const el=verdictRef.current;
    if(el&&window.matchMedia&&window.matchMedia("(max-width:999px)").matches)el.scrollIntoView({block:"start",behavior:REDUCED()?"auto":"smooth"});});
    return()=>cancelAnimationFrame(id);},[show,pos]);
  const needRev=blk&&blk.revise&&!revDone[cur.bi]&&prefs.revise!==false&&!exam&&(queue.findIndex(x=>x.bi===cur.bi)===pos);
  const egs=useMemo(()=>exam?{}:errGroups(B,m,spec,queue),[spec,queue,exam]);   // eslint-disable-line
  const grp=!needRev&&!exam&&cur&&egs[pos]&&egs[pos].errs.length&&!errSeen[pos]&&!ans[pos]?egs[pos]:null;
  const grpPos=grp?pos:-1;
  useEffect(()=>{if(grpPos>=0)errShown.current=Date.now();},[grpPos]);
  function seeErr(){if(!grp)return;revMs.current+=Math.min(10*60000,Date.now()-errShown.current);lastAct.current=Date.now();
    setErrSeen(x=>Object.assign({},x,{[pos]:true}));setShown(Date.now());setNow(Date.now());pickFrom.current=Date.now()+200;toTop();}
  const minsNow=m&&m.clock?m.clock.today+Math.round((active.current+revMs.current)/60000):null;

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
    setDone({rows,counted,wrong,name,secs,changed:changed.length,hurt:changed.filter(r=>r.a.first===r.right).length,E0:m.E,R0:debRangeOf(m),probe:events.length?events[events.length-1]:null,aided,
      timeUp:exam&&timeUp.current,blanks:exam?rows.filter(r=>!r.a).length:0,
      enN:exam?enPeeks.current.length:enPeeks.current.filter(k=>ans[k]).length,markN:exam?0:markPeeks.current.filter(k=>ans[k]).length,   // of the answered ones
      mins:Math.round((active.current+revMs.current)/60000),saving:true});
    window.scrollTo({top:0,behavior:"auto"});   // the debrief opens at the result, not where the mock was scrolled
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
    setDone(d=>Object.assign({},d,{saving:false,m1:mNow.current,sent:!r.err,stored:r.stored!==false,err:r.err?r.err.message:""}));   // the Debrief shows a banner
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
      if(grp){if(k==="enter"&&!e.repeat&&!(t&&t.tagName==="BUTTON")){e.preventDefault();seeErr();}else if(k==="escape"){e.preventDefault();quit();}return;}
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
    body=h(Debrief,{B,m,spec,exam,done,prefs,setTag:setTagQ,steps,list,onNext,onRevise,vkey:"droute:"+sid.current});
  }else if(!cur){body=h(EmptyState,{title:"Nothing to answer",action:{label:"Back to Today",run:()=>{liveClear();onEnd(null);}}});}
  else if(needRev){
    body=h(Revision,{B,m,savePrefs,target:Object.assign({why:blk.why},blk.revise),doneLabel:"Start practice",skipLabel:"Skip, test me cold",
      onDone:ms=>{revMs.current+=ms;lastAct.current=Date.now();savePrefs({revised:{["ch:"+blk.revise.ch]:lday()}});setRevDone(x=>Object.assign({},x,{[cur.bi]:true}));setShown(Date.now());setNow(Date.now());pickFrom.current=Date.now()+200;toTop();},
      onSkip:()=>{lastAct.current=Date.now();setRevDone(x=>Object.assign({},x,{[cur.bi]:true}));setShown(Date.now());setNow(Date.now());pickFrom.current=Date.now()+200;}});
  }else if(grp){
    const laneSt=k=>(k===pos?"cur ":"")+(ans[k]?"done":"");
    body=h("div.qstage.prac.errstage",null,
      h(SessionBar,{label:phaseLabel(spec,blk),count:"error "+(grp.idx+1)+" of "+grp.of,quit,mins:minsNow,lane:h(LaneBar,{queue,pos,stateOf:laneSt})}),
      h(ErrorCard,{key:pos,B,m,grp,cards,prefs,onGo:seeErr}),
      h("p.hintline",{"aria-hidden":"true"},h("kbd",null,"Enter"),"similar questions · ",h("kbd",null,"Esc"),"stop and save"));
  }else{
    const nAns=Object.keys(ans).length;
    const rightOf=k=>{const it=queue[k];if(it.qi!==undefined)return B.q[it.qi][2]?"V":"F";const c=it.card?cards.find(x=>x.id===it.card):null;return c?c.answer:null;};
    const errs=exam?0:Object.keys(ans).filter(k=>ans[k].pick!==rightOf(+k)).length;
    const linked=q?cards.filter(c=>c.qid===q[5]&&c.rule):[];
    const rule=card&&card.rule?card.rule:linked.length?linked[0].rule:null;
    const ok=show&&a.pick===right;
    const inGrp=blk.id==="errs"?Object.values(egs).find(g=>g.errs.length&&pos>=g.start&&pos<g.start+g.len)||null:null;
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
      h(SessionBar,{label:phaseLabel(spec,blk),mins:minsNow,errs,quit,
        count:inGrp?"error "+(inGrp.idx+1)+" of "+inGrp.of+" · "+(pos-inGrp.start+1)+" of "+inGrp.len:spec.blocks.length>1?(pos+1)+" of "+queue.length+" · "+(PART_LABEL[blk.id]||blk.label):(pos-blkStart+1)+" of "+blkLen,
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
            exam&&nAns>=queue.length&&narrow()&&!confirm?h("div.mfin",null,h("button.btn.big",{type:"button","data-primary":"",onClick:askFinish},"Finish the mock")):null,
            show?h("div.pnext",null,h("button.btn.big",{type:"button",onClick:next},last?"Finish":["Next",h(Icon,{key:"i",d:ICON["chevron-right"],size:18})])):null)),
        exam?h("div.qlearn.mockrail",null,h(MockRail,rail)):h("div.qlearn",null,show?h(Verdict,{key:pos,vref:verdictRef,B,q,qi:cur.qi,card,right,a,rule,prefs,savePrefs,marks:mMode==="on",why:cur.why,
          stopNote:stopNote&&stopNote.pos===pos?stopNote.text:null,cause,found:readBlk&&text?foundLine(picked,text):null,tagOrder,setTagQ,last,onNext:next}):null)),
      h("p.hintline",{"aria-hidden":"true"},hint.map(([k,t],i)=>h(React.Fragment,{key:k},i?" · ":null,h("kbd",null,k),t))),
      exam&&sheet?h(QSheet,{rail,onClose:()=>{setSheet(false);setConfirm(null);}}):null);
  }
  return h("div",null,h("div",{ref:top}),h("div.sr-only",{role:"status"},announce),body);
}
// the bottom of the sticky app bar (and the top tab row on a phone): what scrolled content must stay below
function barBottom(){const b=document.querySelector(".appbar");if(!b)return 0;const r=b.getBoundingClientRect();return Math.max(0,r.bottom);}
const mockPace=(secs,n)=>n&&secs?Math.round(secs/n):null;   // average seconds per question of a mock
/* what the wrong statements contained: a trap word (non, sempre, solo…) or not. It says what was in the sentence, not why */
function causeSplit(rows){
  const words={};let trap=0;
  rows.forEach(r=>{const t=r.q?r.q[1]:r.card?r.card.question||"":"",x=[t.match(NON_RE),t.match(ABS_RE)].filter(Boolean);
    if(x.length){trap++;x.forEach(mm=>{const w=mm[0].toLowerCase();words[w]=(words[w]||0)+1;});}});
  return{n:rows.length,trap,plain:rows.length-trap,words:Object.keys(words).sort((a,b)=>words[b]-words[a])};
}
/* the end of a session or a mock: the result in one line, then the route (revise or not, what next, when to stop), then the errors */
const debRangeOf=m=>{const r=m&&m.ready;if(!r)return null;let lo=Math.round(r.Elo),hi=Math.round(r.Ehi);if(hi<lo)hi=lo;return{lo,hi};};
const debRangeTxt=r=>r?(r.lo===r.hi?String(r.lo):r.lo+"–"+r.hi):"–";
// the error chips of one debrief row behind one button, so the list is one Tab stop per error
function TagFold({qid,tg,setTag}){
  const [op,setOp]=useState(false),id=useUid();
  return h("div.tagfold",null,h("button.btn.text.tagbtn",{type:"button","aria-expanded":String(op),"aria-controls":id,onClick:()=>setOp(x=>!x)},
      tg?"Why you missed it: "+TAG_SHORT[tg]:"Tag why you missed it"),
    op?h("div.tagchips",{id,role:"group","aria-label":"How did you miss it?"},TAG_ORDER.map(t=>h("button.chip",{key:t,type:"button","aria-pressed":String(tg===t),title:TAG_DESC[t],
      onClick:()=>{setTag(qid,t);setOp(false);}},TAG_SHORT[t]))):null);
}
function Debrief({B,m,spec,exam,done,prefs,setTag,steps,list,onNext,onRevise,vkey}){
  const nw=done.wrong.length,pass=nw<=EXAM_MAX;
  const dueTomorrow=m.open.filter(it=>it.due<=addDays(m.today,1)).length,reTomorrow=Math.min(10,dueTomorrow);
  // the route waits for the saved session to reach the model (or 2 s), so it never shows the day before this session
  // the model holds this session: its last answer, and for a mock its test (the log and the tests can arrive in two reloads)
  const pr=done.probe,fresh=!done.saving&&!!done.m1&&m!==done.m1&&(!pr||m.ev.some(e=>e[5]===pr[5]&&e[0]===pr[0]))&&(!exam||!done.name||(m.tests||[]).some(t=>t.id===done.name)),[late,setLate]=useState(false);
  useEffect(()=>{if(done.saving||fresh)return;const t=setTimeout(()=>setLate(true),2000);return()=>clearTimeout(t);},[done.saving,fresh]);
  const showRoute=!done.saving&&(fresh||late);
  const resRef=useRef(null);
  useEffect(()=>{window.scrollTo({top:0,behavior:"auto"});if(resRef.current)resRef.current.focus({preventScroll:true});},[]);
  const saveTxt=done.saving?"saving…":done.sent?"saved":"kept on this device";
  const cs=causeSplit(done.wrong.filter(r=>r.a));
  const causeTxt=!cs.n?null:!cs.trap?(cs.n===1?"Your error had no trap word (non, sempre, solo…)":"None of your "+cs.n+" errors had a trap word (non, sempre, solo…)"):
    cs.trap===cs.n?(cs.n===1?"Your error had a trap word ("+cs.words.join(", ")+")":"All "+cs.n+" of your errors had a trap word ("+cs.words.join(", ")+")"):
    cs.trap+" of your "+cs.n+" errors had a trap word ("+cs.words.join(", ")+") · "+cs.plain+" did not";
  const mocks=fresh?appMocks(m.tests).slice(-3):[],nMocks=fresh?appMocks(m.tests).length:0;   // app mocks only, as in where you stand
  const R1=debRangeOf(m),R0=done.R0,rMoved=fresh&&R0&&R1&&(R0.lo!==R1.lo||R0.hi!==R1.hi);
  const avgS=exam?mockPace(done.secs,done.rows.length):null;
  const gs=focusGroups(B,list||[]);
  const tags=prefs.tags||{};
  const [fo,setFo]=useState(false),foId=useUid();
  return h("div.debrief.din",{onAnimationEnd:settle("din")},
    h("div.dres",null,
      !done.saving&&!done.sent?h(Banner,{tone:done.stored===false?"error":"warn"},done.stored===false?
        "Not sent, and this device's storage is full: keep this page open until the connection is back.":
        "Saved on this device; it is sent when the server answers."):null,
      exam&&done.timeUp?h(Banner,{tone:"warn"},"Time is up"+(done.blanks?": "+done.blanks+" question"+(done.blanks===1?" was":"s were")+" not answered and count"+(done.blanks===1?"s":"")+" as errors.":".")):null,
      h("div.resultline",{ref:resRef,tabIndex:-1},
        h("span.eyebrow",null,(exam?"Mock exam · "+mmss(done.secs):(spec.title||"Session")+" · "+done.mins+" min")+" · "+saveTxt),
        h("p.resnum",null,exam?[String(nw),h("small",{key:"s"},nw===1?"error":"errors")]:[nw+" wrong ",h("small",{key:"s"},"of "+done.counted.length)],
          exam?h("span",{className:"badge "+(pass?"pass":"fail")},h(Icon,{d:pass?ICON.check:ICON.cross,size:16}),pass?"Pass":"Not a pass · limit "+EXAM_MAX):null),
        exam?h("p.resline",null,mmss(done.secs)+" used of 20:00"+(avgS?" · average "+avgS+" s per question":"")):null,
        exam&&done.aided?h("p.resline",null,"English opened on "+done.enN+" of "+done.rows.length+", so this mock does not count toward where you stand or booking."):null,
        causeTxt?h("p.resline",null,causeTxt+"."):null,
        exam&&mocks.length>=2?h("p.resline",null,(nMocks>mocks.length?"Your last "+mocks.length+" app mocks: ":"Your app mocks so far: ")+mocks.map(t=>t.errors).join(", ")+"."):null),
      h("div.statline",null,
        h(Stat,{k:"Expected errors in a mock",v:debRangeTxt(fresh?R1:R0),d:rMoved?"was "+debRangeTxt(R0):null}),
        h(Stat,{k:"Re-asks tomorrow",v:reTomorrow,d:dueTomorrow>reTomorrow?dueTomorrow+" waiting · 10 come into each practice":null}),
        exam?h(Stat,{k:"Changed answers",v:done.changed,d:done.changed?done.hurt+" went from right to wrong":"you kept every first answer"}):null,
        !exam&&done.enN&&(prefs.en||"tap")!=="always"?h(Stat,{k:"English opened on",v:done.enN+" of "+done.counted.length}):null,
        done.markN?h(Stat,{k:"Word marks used on",v:done.markN+" of "+done.counted.length}):null)),
    h("div.droute",null,showRoute?h(Route,{steps,vkey}):h("p.note.dwait",{role:"status"},"Saving, then the next step…")),
    nw?h("div.derr",null,h("h3",null,"Your "+nw+" error"+(nw===1?"":"s")),
      done.wrong.map(r=>{const tg=r.q?tags[r.q[5]]:null;
        return h(StatementRow,{key:r.k,q:r.q,card:r.card,marks:marksPref(prefs)!=="off",
          sub:[(r.a?"You said "+vf(r.a.pick):"Not answered")+" · it is ",h("b",{key:"b"},vf(r.right)),
            r.a&&r.a.first!==r.a.pick&&r.a.first===r.right?" · your first answer was right":""]},
          r.q?h(WhyLine,{qid:r.q[5]}):null,
          r.q?h(TagFold,{qid:r.q[5],tg,setTag}):null);})):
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
/* today's error review, cut to about 12 minutes (EVALUATION-MODEL "Final decision"): the costliest rules first
   (missed in 2 of the last 5 mocks, then exam quota × risk); errors made in the review itself are not reviewed again today.
   The rest are open mistakes and come back as re-asks. Returns the block with n (errors kept), all (errors today), or null */
const ERR_MINS=12,ERR_RULES=5;
function capErrs(B,m,errs){
  if(!errs)return null;
  // once a review was started today, only the rules picked then, and errors made after it (a second mock), are reviewed today
  const pk=dayKey("patente-errpick"),picked=pk&&pk.sks?new Set(pk.sks):null;
  const today=m.open.filter(it=>it.today&&it.qi>=0&&!fromReview(it)&&(!picked||picked.has(subKey(B.q[it.qi][0],B.q[it.qi][4]))||it.lastWrong[5]>pk.ts));
  const rec={};appMocks(m.tests).slice(-5).forEach(t=>(t.missedSubs||[]).forEach(k=>{rec[k]=(rec[k]||0)+1;}));
  const bySk={};today.forEach(it=>{const q=B.q[it.qi],k=subKey(q[0],q[4]),x=bySk[k]||(bySk[k]={k,n:0,score:0});
    x.n++;x.score=Math.max(x.score,(B.quota[q[0]]||1)*(typeof it.risk==="number"?it.risk:0.5));});
  const items={},order=[];errs.items.forEach(it=>{if(it.qi===undefined)return;const k=subKey(B.q[it.qi][0],B.q[it.qi][4]);
    if(!bySk[k])return;if(!items[k]){items[k]=[];order.push(k);}items[k].push(it);});
  const rank=order.map(k=>bySk[k]).sort((a,b)=>((rec[b.k]||0)>=2)-((rec[a.k]||0)>=2)||b.score-a.score);
  const keep=new Set();let nItems=0,nErr=0;
  for(const x of rank){if(keep.size>=ERR_RULES)break;
    const mins=(nItems+items[x.k].length)*m.secs/60+2*(nErr+x.n);
    if(keep.size&&mins>ERR_MINS)break;keep.add(x.k);nItems+=items[x.k].length;nErr+=x.n;}
  if(!keep.size)return null;
  const all=Object.values(bySk).filter(x=>items[x.k]).reduce((a,x)=>a+x.n,0);
  return Object.assign({},errs,{items:order.filter(k=>keep.has(k)).reduce((a,k)=>a.concat(items[k]),[]),n:nErr,all,sks:[...keep]});
}
function guideCtx(B,m,plan){   // where the day stands: the stage, the next round cut to the time left, the extras after the budget
  const mins=m.clock.today,budget=plan?plan.budget:BUDGET_DEFAULT;
  const skipMock=dayKey("patente-skipmock")===1;
  const mock=plan&&!skipMock?plan.blocks.find(b=>b.exam):null,errs=plan?capErrs(B,m,plan.blocks.find(b=>b.id==="errs")):null;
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
  const rmins=Math.max(1,Math.round(nq*m.secs/60)),emins=errs?Math.max(1,Math.round(errs.items.length*m.secs/60)+2*errs.n):0;
  // what the stops still ahead take: the mock, the review, the practice
  const ahead=(stage==="mock"?20:0)+(stage==="mock"||stage==="errs"?emins:0)+(stage==="mock"||stage==="errs"||stage==="practice"?(rest.length?rmins:0):0);
  return{mins,budget,over,atCap,done:stage==="cap"||stage==="extra",stage,mock,errs,rest,nq,pracN,left,skipMock,lastMock,
    rmins,emins,ahead,extras,tomorrow,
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
      btns:busy||[{label:"Start the mock",run:()=>a.startMock()},{label:"Skip the mock today",text:true,run:a.skipMock}].concat(back)}:
    {state:st(0),title:gc.lastMock?"Mock: "+gc.lastMock.errors+" error"+(gc.lastMock.errors===1?"":"s"):gc.skipMock?"Mock skipped today":"Cold mock",
      detail:gc.lastMock?"taken today":gc.skipMock?"tomorrow it comes first again":"30 questions · 20 minutes"});
  const eAll=gc.errs?gc.errs.all||gc.errs.n:0,eLeft=gc.errs?eAll-gc.errs.n:0;
  steps.push(st(1)==="now"?{state:"now",title:eLeft>0?"Review the "+gc.errs.n+" costliest of "+eAll+" errors":"Review today's "+gc.errs.n+" error"+(gc.errs.n>1?"s":""),
      detail:"For each: the rule, the words, 3 similar questions · about "+gc.emins+" min"+(eLeft>0?" · the other "+eLeft+" come back tomorrow":""),
      btns:busy||[{label:"Review the "+gc.errs.n+" error"+(gc.errs.n>1?"s":""),run:()=>{const o=dayKey("patente-errpick");
        setDayKey("patente-errpick",{ts:Date.now(),sks:[...new Set(((o&&o.sks)||[]).concat(gc.errs.sks||[]))]});
        a.start({title:"Review · today's errors",mode:"t",blocks:[Object.assign({},gc.errs,{sks:undefined,all:undefined})]});}}].concat(back)}:
    {state:st(1),title:st(1)==="done"?(gc.lastMock&&!gc.lastMock.errors?"No mock errors to review":"Errors reviewed"):"Review today's errors",detail:"the rule and 3 similar questions for each error"});
  steps.push(st(2)==="now"?{state:"now",title:"Practice · "+gc.nq+" question"+(gc.nq===1?"":"s"),
      detail:(gc.pracN?gc.pracN+" of "+PRACTICE_N+" done · ":"")+"about "+gc.rmins+" min"+(gc.over?" · your "+gc.budget+" minutes are done, this is optional":gc.mins?" · "+gc.mins+" of "+gc.budget+" min done today":""),
      parts:partsOf(gc.rest),
      btns:busy||[{label:gc.pracN?"Continue":"Start practice",run:()=>a.start({title:"Practice",mode:"t",blocks:gc.rest})}].concat(back)}:
    {state:st(2),title:st(2)==="done"?"Practice done · "+gc.pracN+" questions today":"Practice · up to "+PRACTICE_N+" questions",
      detail:st(2)==="done"?"":"re-asks due, old SIDA mistakes, new questions"});
  if(S==="cap")steps.push({state:"now",title:"Stop for today",detail:fmtMins(DAY_CAP)+" is the limit. More today will not stick."});
  else if(S==="extra"&&gc.extras.length){const x=gc.extras[(a.pick||0)%gc.extras.length];
    steps.push({state:"now",title:"15 more minutes: "+x.label.charAt(0).toLowerCase()+x.label.slice(1),
      detail:cap(x.why)+(gc.over?" · or stop here: your "+gc.budget+" minutes are done":""),
      btns:busy||[{label:x.mock?"Start the mock":"Start · 15 min",run:()=>x.mock?a.startMock("Second mock"):a.start(x.spec)},
        gc.extras.length>1?{label:"Offer something else",text:true,run:a.next}:null].filter(Boolean).concat(a.back?back:[])});}
  else if(S==="extra")steps.push({state:"now",title:"Stop for today",detail:cap(gc.stop.detail),btns:a.back?[{label:"Back to Today",run:a.back}]:null});
  else steps.push({state:"next",title:"Then stop, or add 15 minutes",detail:gc.ahead?"after the practice · about "+fmtMins(gc.ahead)+" more":"after the practice"});
  return steps;
}
function endSteps(B,m,plan,sugg,list,a){   // the end of a session: the same walk as Today, from where the day stands now
  return daySteps(B,m,guideCtx(B,m,plan),{start:a.next,startMock:t=>a.next(mockSpec(B,m,t)),skipMock:()=>{setDayKey("patente-skipmock",1);a.back();},
    back:a.back,saving:a.saving,pick:a.pick||0,next:a.cycle||(()=>{})});
}
