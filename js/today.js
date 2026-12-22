"use strict";
const WEEKDAY=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
/* budget: the minutes the day's walk needs (mock, review, practice), at least the learner's own daily budget; short: the learner's budget, when it is below that */
function DayHeader({state,mins,budget,date,stage,week,short}){
  const d=new Date(date+"T12:00:00"),over=mins>budget,scale=over?Math.max(DAY_CAP,mins):budget;
  const head=stage==="cap"?"Stop for today · "+fmtMins(mins):state==="first"?"Start here: one cold mock":state==="done"?fmtMins(mins)+" done · extra time is optional":
    mins>0?Math.min(mins,budget)+" of "+budget+" min done":"About "+budget+" min today";
  return h("div.dayhead",null,h("div.dayeyebrow",null,h("span.eyebrow",null,"Today · "+WEEKDAY[d.getDay()]+" "+fmtDate(date)),
      h("span.clockchip.num",{role:"timer","aria-label":"Time in the app today: "+fmtMins(mins)+(week?", this week: "+fmtMins(week):"")},h(Icon,{d:ICON.clock,size:16}),fmtMins(mins))),
    h("h2",null,head),
    h("div",{className:"daybar"+(over?" past":""),role:"progressbar","aria-label":"Minutes studied today, "+budget+" planned","aria-valuemin":0,"aria-valuemax":scale,"aria-valuenow":Math.min(mins,scale),
        "aria-valuetext":fmtMins(mins)+" of "+budget+" min"+(over?", "+fmtMins(mins-budget)+" extra":""),style:{"--tick":pct(budget/scale)}},
      h(Fill,{k:"bar:day",v:Math.min(1,Math.min(mins,budget)/scale)}),
      over?h(OverFill,{left:budget/scale,w:Math.min(mins-budget,scale-budget)/scale}):null),
    over?null:h("div.dayend",{"aria-hidden":"true"},h("span.num",null,fmtMins(budget))),
    short&&state!=="done"&&stage!=="cap"?h("p.note.dayshort",null,"Your daily time is "+short+" min. The plan needs about "+budget+" min: mock, review, practice."):null);
}
function OverFill({left,w}){   // the time past the budget, in blue; grows like Fill
  const v=useChanged("bar:dayover",w);
  return h("i.over",{style:{left:pct(left),width:pct(v)}});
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
function useTodayMQ(q){   // a media query as state, so the rail can swap the readiness card variant
  const get=()=>!!(window.matchMedia&&window.matchMedia(q).matches);
  const [v,setV]=useState(get);
  useEffect(()=>{if(!window.matchMedia)return;const l=window.matchMedia(q),f=()=>setV(l.matches);f();
    if(l.addEventListener){l.addEventListener("change",f);return()=>l.removeEventListener("change",f);}
    l.addListener(f);return()=>l.removeListener(f);},[q]);
  return v;
}
function useFitsView(ref){   // true while the element is shorter than the window: only then is the rail sticky (a taller one would hide its end)
  const [fits,setFits]=useState(false);
  useEffect(()=>{const el=ref.current;if(!el)return;
    const f=()=>setFits(el.offsetHeight<=window.innerHeight-48);f();
    const ro=window.ResizeObserver?new ResizeObserver(f):null;if(ro)ro.observe(el);window.addEventListener("resize",f);
    return()=>{if(ro)ro.disconnect();window.removeEventListener("resize",f);};},[ref]);
  return fits;
}
/* the time line in the rail: today, this week, total, then the hours left and the ready dates */
function TimeLine({m}){
  const c=m.clock,t=m.time;
  const left=t.ready?"Every milestone is reached. Ready to book.":
    !m.ready.k&&m.R.raw<30?"Hours left appear after today's mock.":
    "About "+(typeof hoursRange==="function"?hoursRange(0.8*t.H,1.5*t.H):fmtHours(0.8*t.H)+"–"+fmtHours(1.5*t.H))+" left · ready "+fmtDate(t.lo)+" – "+fmtDate(t.hi);
  return h("section.card.tline",{"aria-labelledby":"tline-h"},
    h("span.eyebrow",{id:"tline-h"},"Time"),
    h("div.tlstats",null,
      [["Today",fmtMins(c.today)],["This week",fmtMins(c.week)],["Total",c.total<10?fmtMins(Math.round(c.total*60)):fmtHours(c.total)]].map(([k,v])=>
        h("div.tls",{key:k},h("span.k",null,k),h("b.num",null,v)))),
    h("p",{className:"tlleft"+(t.ready?" ok":"")},left));
}
function MorePractice({B,m,start,openRev,locked}){
  return h("section.sect",{id:"more-practice","aria-label":"More practice"},
    h("details.morep",null,
      h("summary",null,h(Chev),h("span.mpt2",null,h("b",null,"More practice"),h("span.mps",null,"chapters and subject tests"),
        locked?h("span.mplock",null,"Opens after today's mock."):null)),
      h("div.mpbody",null,locked?
        h("p.note",null,"The mock comes first and cold: no revision and no chapter practice before it."):
        h(Practice,{B,m,start,openRev}))));
}
function Today({B,m,plan,sugg,startPlan,openRev,savePrefs,prefs,goProgress,live,resumeLive,endLive,start,reloadLog,openMile}){
  if(live&&!Object.keys(live.ans||{}).length)live=null;   // nothing answered yet: just offer a fresh start
  const cm=currentMile(m.miles);
  const liveN=live?Object.keys(live.ans||{}).length:0,liveExpired=live&&live.spec.exam&&Date.now()-live.start>=EXAM_SECS*1000;
  const fo=useMemo(()=>recentFocus(B,m),[m]);   // eslint-disable-line
  const narrow=useTodayMQ("(max-width:719px)");
  const railRef=useRef(null),fits=useFitsView(railRef);
  const gc=guideCtx(B,m,plan);
  const st0=dayState(m,plan,live,gc);
  const noMock=!m.ready.k&&gc.stage==="mock";   // no app mock yet: today is M0, the first cold mock
  const st=st0!=="resume"&&noMock?"first":st0;
  // what is left of the walk: the mock, the review of its errors (estimated from the expected errors before the mock), the practice
  const pre=gc.stage==="mock",inWalk=pre||gc.stage==="errs"||gc.stage==="practice";
  const revMin=pre?Math.round(Math.min(10,m.ready.E||0)*(3*m.secs/60+2)):gc.stage==="errs"?gc.emins:0;
  const walkLeft=inWalk?(pre?20:0)+revMin+Math.round(gc.left*m.secs/60):0;
  const goal=gc.done?gc.budget:Math.max(gc.budget,Math.round((gc.mins+walkLeft)/5)*5);
  const [pick,setPick]=useState(0),[,bump]=useState(0);
  const startMock=t=>start(mockSpec(B,m,t));
  let steps=daySteps(B,m,gc,{start,startMock,pick,next:()=>setPick(x=>x+1),skipMock:()=>{setDayKey("patente-skipmock",1);bump(x=>x+1);}});
  if(noMock&&steps[0])steps[0]=Object.assign({},steps[0],{btns:(steps[0].btns||[]).filter(b=>!b.text)});   // no skipping M0
  const s2=steps[2];
  if(s2&&s2.state==="next"&&plan){   // the practice to come, with the real counts (the re-asks waiting, 10 a session)
    const nb=id=>{const b=plan.blocks.find(x=>x.id===id);return b?b.items.length:0;},r=nb("rev"),sd=nb("sida");
    const due=m.open.filter(it=>!it.today&&it.due<=m.today).length,fr=Math.max(0,PRACTICE_N-r-sd);
    steps[2]=Object.assign({},s2,{detail:[due?r+" of "+due+" re-asks due":"",sd?sd+" old SIDA":"",fr?fr+" new":""].filter(Boolean).join(" · ")||s2.detail});}
  const s3=steps[3];
  if(s3&&s3.state==="next"&&inWalk)steps[3]=Object.assign({},s3,{detail:"after about "+Math.max(5,goal-gc.mins)+" more minutes"});
  if(st==="resume"){const i=steps.findIndex(s=>s.state==="now"),k=i<0?steps.length-1:i;
    steps[k]={state:"now",title:live.spec.exam?"Finish your unfinished mock":"Finish your unfinished session",
    detail:liveN+" answered so far · started "+fmtDate(lday(live.start))+" at "+new Date(live.start).toTimeString().slice(0,5)+(liveExpired?" · its 20 minutes are over":""),
    btns:[liveExpired?null:{label:"Resume",run:resumeLive},{label:live.spec.exam?"Keep the answers, drop the mock":"End it and save",ghost:true,run:endLive}].filter(Boolean)};}
  else if(!plan.blocks.length&&!gc.done)steps=[{state:"now",title:"Nothing planned",detail:"The question list or your answers did not load.",
    btns:[{label:"Try again",ghost:true,run:()=>reloadLog&&reloadLog()}]}];
  const breakNow=gc.breakDue&&st!=="resume";
  const showIntro=st0==="first"&&!(prefs.seen&&prefs.seen.intro);
  const marksPrompt=marksPref(prefs)==="always"&&!(prefs.seen&&prefs.seen.marksPrompt)&&marksReady(m);
  const unit=fo.from.indexOf("errors")>-1?"error":"open mistake";
  const locked=gc.stage==="mock";   // no revision or chapter practice before today's cold mock
  // "Also worth doing": at most two rows, focus areas first, then the revision suggestions
  const nFo=Math.min(2,fo.groups.length),alsoFo=fo.groups.slice(0,nFo),alsoSugg=(sugg||[]).slice(0,2-nFo);
  const hasRC=typeof ReadinessCard==="function";
  return h("div.today",null,
    h("div.tleft",null,
      h(DayHeader,{state:st,mins:gc.mins,budget:goal,short:goal>gc.budget?gc.budget:0,date:m.today,stage:gc.stage,week:m.clock.week}),
      (()=>{const bl=bookLine(m.time),c=m.course;if(!bl)return null;
        const st=c?c.stages.find(x=>x.id===c.stage):null;
        const txt=(st?st.label+" stage until "+fmtDate(st.to)+": "+st.what+". ":"")+(bl.tone!=="ok"?bl.text:"");
        return txt?h("p",{className:"daybook "+bl.tone,role:"status"},h(Icon,{d:ICON.clock,size:18})," "+txt):null;})(),
      h("div.tstatus",{role:"status"},
        breakNow?h(Banner,{tone:"info",action:{label:"I'm back",run:()=>{setDayKey("patente-break",Math.floor(gc.mins/BREAK_EVERY));bump(x=>x+1);}}},
          fmtMins(Math.floor(gc.mins/BREAK_EVERY)*BREAK_EVERY)+" in. Take 5 minutes away from the screen."):null),
      marksPrompt?h(Banner,{tone:"info",action:{label:"Switch",run:()=>savePrefs({marks:"after",seen:{marksPrompt:1}})},onClose:()=>savePrefs({seen:{marksPrompt:1}})},
        "Your reading errors are down. Switch reading marks to After I answer?"):null,
      showIntro?h(IntroCard,{onClose:()=>savePrefs({seen:{intro:1}})}):null,
      h(Route,{steps,vkey:"route:"+m.today}),
      st==="done"||gc.stage==="cap"?h("div.tomorrow",null,h("b",null,"Tomorrow: "),"cold mock first · "+gc.tomorrow+" re-ask"+(gc.tomorrow===1?"":"s")+" due"+
        (cm?" · "+cm.id+" "+cm.name+" at "+pct(cm.progress):"")):null),
    h("aside",{className:"tright"+(fits?" stick":""),ref:railRef,"aria-label":"Where you stand"},
      hasRC?h(ReadinessCard,{B,m,variant:narrow?"compact":"rail",onMore:goProgress}):null,
      narrow?null:h(TimeLine,{m}),   // at 375 px the rail is only the readiness card (time lives in the clock chip and on Progress)
      !narrow&&!locked&&nFo+alsoSugg.length?h("section.card.alsocard",{"aria-labelledby":"also-h"},
        h("div.cardhead",null,h("span.eyebrow",{id:"also-h"},"Also worth doing"),h("span.opt",null,"optional")),
        nFo?h(FocusAreas,{B,m,groups:alsoFo,onStart:start,onRevise:openRev,compact:true,unit}):null,
        alsoSugg.map(s=>h(Suggestion,{key:s.key,s,openRev,savePrefs}))):null),
    h(MorePractice,{B,m,start,openRev,locked}));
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
function Practice({B,m,start,openRev}){   // the chapters, inside "More practice" on Today
  const [sort,setSort]=useState("weak");
  const rows=B.chapters.map((c,i)=>({i,name:c.name,n:c.n,p:m.R.pc[i],raw:m.R.rawC[i],cost:B.quota[i]*m.R.pc[i]}));
  if(sort==="weak")rows.sort((a,b)=>b.cost-a.cost);else if(sort==="untried")rows.sort((a,b)=>a.raw-b.raw||b.cost-a.cost);
  return h("div.practice",null,
    h("div.secthead",null,h("h3.eyebrow",null,"Chapters · "+{weak:"weakest first",order:"exam order",untried:"not tried first"}[sort]),
      h(Segmented,{label:"Sort the chapters",options:[["weak","Weakest"],["order","Exam order"],["untried","Not tried"]],value:sort,onChange:v=>vt(()=>setSort(v),{list:1})})),
    h("div.chgrid",null,rows.map(c=>h(ChapterRow,{key:c.i,B,m,c,start,openRev}))),
    h("p.note.foot",null,"Practise draws from one chapter, the rules worth most first. Weakest first sorts by the exam errors a chapter would cost you."+
      (B.checked?" "+B.checked.length+" of "+B.N+" questions are checked against the ministry list.":"")));
}
