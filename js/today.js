"use strict";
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
