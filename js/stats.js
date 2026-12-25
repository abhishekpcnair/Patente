"use strict";
/* ============ Stats: the coach model, working live ============
   StatsScreen({B,m,plan,prefs,start}): read only. Every card shows the live numbers, one plain line on what they mean
   and a "How it is computed" fold with the formula and its inputs. Everything below is recomputed from m (memoised per m),
   so it moves as answers arrive. The server fit gate comes from GET /api/stats/fit (tools/fitcheck.py analyse). */

/* ---- stats compute (pure; tools can slice from here to "stats UI") ---- */
const ST_HIGH=0.35,ST_GATE=500,ST_CH_NEED=40,ST_TOP=15,ST_DAY=864e5,ST_JUDGE=100,ST_SHOW=5,ST_REV_DAY=10;
const ST_PAGAIN=[0.6,0.35,0.2,0.1];   // the re-ask order in buildMistakes (model.js), by days right
const ST_MEMO=new WeakMap();
function stMemo(obj,key,f){let o=ST_MEMO.get(obj);if(!o){o={};ST_MEMO.set(obj,o);}return key in o?o[key]:(o[key]=f());}
const stPct=x=>x===null||x===undefined||!isFinite(x)?"–":Math.round(100*x)+"%";
const stPct1=x=>x===null||x===undefined||!isFinite(x)?"–":(Math.round(1000*x)/10).toFixed(1)+"%";
const stN=n=>Number(n||0).toLocaleString("en-GB");
const stF=(x,d)=>x===null||x===undefined||!isFinite(x)?"–":(+x).toFixed(d===undefined?2:d);
const stSign=(x,d)=>(x>0?"+":x<0?"−":"±")+Math.abs(x).toFixed(d===undefined?2:d);
const stClock=t=>{const d=new Date(t);return pad2(d.getHours())+":"+pad2(d.getMinutes());};

/* the same terms as questionRisk (model.js), one by one, so they can be shown and added up */
function stRiskParts(B,m,qi){
  const q=B.q[qi],hist=m.byQ[q[5]]||[],th=m.theta,base=logit(th);
  const chOn=m.R.rawC[q[0]]>=ST_CH_NEED,ch=chOn?logit(Math.min(0.95,Math.max(0.01,m.R.pc[q[0]])))-base:0;
  let sdN=0,ow=0,orr=0,wW=0,wR=0;
  for(const e of hist){
    if(e[4]==="sd"){if(!e[1])sdN++;continue;}
    const w=Math.pow(0.5,(m.now-e[5])/ST_DAY/HALF_DAYS);
    if(e[1]){wR-=1.3*w;orr++;}else{wW+=1.2*w;ow++;}}
  const sida=sdN?1.0:0,x=base+ch+sida+wW+wR;
  return{qi,base,ch,chOn,sida,sdN,wW,wR,ow,orr,x,p:sigm(x)};
}
/* risk over every checked question: a 5% histogram, the high-risk count, the 15 riskiest with their terms */
function stRiskAll(B,m){return stMemo(m,"risk",()=>{
  const bins=new Array(20).fill(0),all=[];let high=0,seen=0,sdOnly=0;
  for(const qi of B.checked){const r=stRiskParts(B,m,qi);all.push(r);bins[Math.min(19,Math.floor(r.p*20))]++;
    if(r.p>=ST_HIGH)high++;if(r.ow||r.orr)seen++;else if(r.sdN)sdOnly++;}
  all.sort((a,b)=>b.p-a.p||b.x-a.x);
  const top=all.slice(0,ST_TOP).map(r=>Object.assign({},r,{coach:questionRisk(B,m,r.qi)}));
  const agree=top.every(r=>Math.abs(r.coach.p-r.p)<1e-9);
  // rows that read the same (same chapter, same percentages after each step, same counts) are shown once, "and N more like this"
  const groups=[],byKey={};
  for(const r of top){let c=r.base;const k=[B.q[r.qi][0],stPct(sigm(c+=r.ch)),stPct(sigm(c+=r.sida)),stPct(sigm(c+=r.wW)),stPct(sigm(c+=r.wR)),r.ow,r.orr].join("|");
    if(byKey[k])byKey[k].more.push(r.qi);else groups.push(byKey[k]=Object.assign({},r,{more:[]}));}
  return{bins,n:all.length,high,seen,sdOnly,plain:all.length-seen-sdOnly,top,groups,agree};});}

/* readiness inputs: the September prior's weight and each app mock's age weight */
function stReadyInputs(m){return stMemo(m,"ready",()=>{
  const r=m.ready,k=r.k,wp=r.wp,P=r.pr;
  const mocks=r.mocks.map(t=>{const age=Math.max(0,(m.now-(t.t0||Date.parse((t.date||lday(m.now))+"T12:00:00")))/ST_DAY),e=Math.max(0,Math.min(EXAM_N,+t.errors||0));
    return{id:t.id,date:t.day||t.date,errors:e,age,w:Math.pow(0.5,age/14)};});
  // errors in ONE mock: beta-binomial(30, a, b) 10%/90% (readiness Plo/Phi), wider than the range of the average
  const pw=(P.a+P.b)/EXAM_N;
  return{wp,priorWorth:pw,priorE:P.E!==undefined?P.E:EXAM_N*P.a/(P.a+P.b),priorN:P.n,priorFrom:P.from,priorTo:P.to,priorMocks:pw*wp,pa0:P.a,pb0:P.b,priorA:P.a*wp,priorB:P.b*wp,mocks,plo:r.Plo,phi:r.Phi,worth:(r.a+r.b)/EXAM_N};});}

/* today's plan, each block with its first 5 questions and the model's risk.
   A row keeps one reason (the plan's); the model's is added only when it tells something more (your own answers here). */
function stPlan(B,m,plan){if(!plan)return null;return stMemo(plan,"plan:"+m.now,()=>plan.blocks.map(b=>({id:b.id,label:b.label,why:b.why,exam:!!b.exam,
  n:b.exam?EXAM_N:b.items.length,
  items:b.items.slice(0,5).map(it=>{
    if(it.qi===undefined||it.qi<0)return{card:it.card,why:it.why,risk:null};
    const r=questionRisk(B,m,it.qi),mi=m.M&&m.M.byQi?m.M.byQi[it.qi]:null;
    let why=it.why||r.why,extra=null;
    const sd=/Missed on SIDA in (\w+)(?: \((\d+) times\))?/.exec(r.why||""),own=/(wrong|right) [^·]*here/.exec(r.why||"");
    if(b.id==="fresh"&&sd)why="New here, missed on SIDA in "+sd[1]+(sd[2]?" ("+sd[2]+" times)":"");
    if(own&&!/here/.test(why))extra=own[0];
    return{qi:it.qi,why,extra,risk:typeof it.risk==="number"?it.risk:r.p,prio:b.id==="rev"&&mi?mi.risk:null};})})));}

/* the rules worth most: v_s = quota_c × (n_s / n_c) × p_s, doubled in late chapters SIDA barely covered */
function stRules(B,m){return stMemo(m,"rules",()=>{
  const out=[];
  for(const k in B.bySub){const[c,s]=k.split(":").map(Number);if(!B.chapters[c]||!B.chapters[c].subs)continue;
    const n=B.bySub[k].length,share=B.quota[c]*(n/Math.max(1,B.chapters[c].n)),x=m.R.sub[k]||{raw:0,bad:0,sn:0,sw:0,p:0.2};
    const late=!!unknownLeft(m.R,c);
    out.push({k,c,s,n,share,p:subRate(m.R,c,s),raw:x.raw||0,bad:x.bad||0,sn:x.sn||0,sw:x.sw||0,late,v:subValue(B,m.R,c,s)});}
  out.sort((a,b)=>b.v-a.v);
  return{top:out.slice(0,ST_TOP),total:out.length,sum:out.reduce((a,x)=>a+x.v,0),late:out.filter(x=>x.late).length};});}

/* the mistakes engine: open, old SIDA queue by group, closed, re-asks due over 14 days */
function stMistakes(B,m){return stMemo(m,"mist",()=>{
  const q=sidaQueue(B,m),always=q.filter(it=>it.always).length,mock=q.filter(it=>!it.always&&it.origin==="mock").length;
  const items=m.M.items,closed=items.filter(it=>it.closed),weekAgo=m.now-7*ST_DAY;
  const closedWeek=closed.filter(it=>it.lastTs>=weekAgo).length;
  const due=new Array(14).fill(0);let overdue=0;
  m.open.forEach(it=>{const d=daysBetween(m.today,it.due);if(d<0)overdue++;const i=Math.max(0,d);if(i<14)due[i]++;});
  return{open:m.open.length,queue:q.length,always,mock,topic:q.length-always-mock,checks:m.checks.length,closed:closed.length,closedWeek,due,overdue,
    total:items.length};});}

/* does the logged risk match what happened? own answers that carry a risk (e[7]); mocks and SIDA left out, as in fitcheck.py */
function stAuc(ps,ys){
  const n1=ys.reduce((a,y)=>a+y,0),n0=ys.length-n1;if(!n1||!n0)return null;
  const ord=ps.map((p,i)=>i).sort((a,b)=>ps[a]-ps[b]),rank=new Array(ps.length);
  for(let i=0;i<ord.length;){let j=i;while(j+1<ord.length&&ps[ord[j+1]]===ps[ord[i]])j++;const r=(i+j)/2+1;for(let k=i;k<=j;k++)rank[ord[k]]=r;i=j+1;}
  let s1=0;ys.forEach((y,i)=>{if(y)s1+=rank[i];});return(s1-n1*(n1+1)/2)/(n1*n0);
}
const stLL=(p,y)=>{p=Math.min(1-1e-9,Math.max(1e-9,p));return y?-Math.log(p):-Math.log(1-p);};
const ST_BINS=[[0,0.1],[0.1,0.2],[0.2,0.35],[0.35,0.5],[0.5,1.0001]];
function stCalib(m){return stMemo(m,"calib",()=>{
  const ps=[],ys=[];let own=0;
  for(const e of m.ev){if(e[4]==="sd"||e[4]==="x")continue;own++;if(typeof e[7]!=="number")continue;ps.push(e[7]);ys.push(e[1]?0:1);}
  const n=ps.length,bins=ST_BINS.map(([a,b])=>({a,b,n:0,p:0,w:0}));
  ps.forEach((p,i)=>{const x=bins.find(b=>p>=b.a&&p<b.b);if(x){x.n++;x.p+=p;x.w+=ys[i];}});
  const nW=ys.reduce((a,y)=>a+y,0),rate=n?nW/n:null;
  const ll=n?ps.reduce((a,p,i)=>a+stLL(p,ys[i]),0)/n:null,llBase=n&&rate>0&&rate<1?-(rate*Math.log(rate)+(1-rate)*Math.log(1-rate)):null;
  // a verdict (green/red) only from 100 answers with at least 15 wrong and 15 right: fewer than that is noise
  const enough=n>=ST_JUDGE&&nW>=15&&n-nW>=15;
  return{own,n,nW,bins,rate,ll,llBase,enough,auc:n?stAuc(ps,ys):null};});}

/* where the answers come from */
function stSources(B,m){return stMemo(m,"src",()=>{
  const S={own:{n:0,w:0},rev:{n:0,w:0},mock:{n:0,w:0},topic:{n:0,w:0},smock:{n:0,w:0},school:{n:0,w:0}};
  for(const e of m.evAll||m.ev){const bad=e[1]?0:1;let k;
    if(e[4]==="sd")k=/^SIDA-S-/.test(e[6]||"")?"school":/^SIDA-T-/.test(e[6]||"")?"topic":"smock";
    else k=e[4]==="x"?"mock":REVIEW_MODES.has(e[4])?"rev":"own";
    S[k].n++;S[k].w+=bad;}
  const chOk=m.R.rawC.filter(n=>n>=ST_CH_NEED).length;
  return{S,chOk,C:B.chapters.length};});}

/* ---- stats UI ---- */
function StHow({children}){
  return h("details.sthow",null,h("summary",null,"How it is computed"),h("div.sthowin",null,children));
}
const StF=({children})=>h("p.stformula",null,children);
// a number with its label and one plain line on what it means
function StFact({k,v,mean,tone}){
  return h("div",{className:"stfact"+(tone?" "+tone:"")},h("span.stk",null,k),h("b.stv.num",null,v),mean?h("span.stmean",null,mean):null);
}
function StCard({id,title,lead,wide,children}){
  return h("section",{className:"card stcard"+(wide?" wide":""),"aria-labelledby":id},
    h("h3.sthead",{id,tabIndex:-1},title),lead?h("p.stlead",null,lead):null,children);
}
const StScroll=({label,hint,children})=>h("div.stscrollw",null,
  hint?h("p.note.stswipe",{"aria-hidden":"true"},hint):null,
  h("div.stscroll",{role:"region","aria-label":label,tabIndex:0},children));
// "Show all 15" under a long table; the first ST_SHOW rows are always there
function StMore({n,all,set,what}){
  if(n<=ST_SHOW)return null;
  return h("button.btn.text.stmore",{type:"button","aria-expanded":String(all),onClick:()=>set(x=>!x)},all?"Show the first "+ST_SHOW:"Show all "+n+" "+what);
}

/* 2. readiness */
function StReadiness({m}){
  const r=m.ready,x=stReadyInputs(m),prior=!r.k;
  const shown=x.mocks.slice(-10),older=x.mocks.length-shown.length,olderW=x.mocks.slice(0,older).reduce((a,t)=>a+t.w,0);
  const lo=Math.round(r.Elo),hi=Math.max(lo,Math.round(r.Ehi));
  return h(StCard,{id:"st-ready",wide:true,title:"Where you stand: expected errors in a mock",
      lead:prior?"No app mock yet, so this is only your September SIDA mocks. Each app mock you take replaces some of them.":
        "Built from your app mocks only. Practice answers never move this number."},
    h("div.stfacts",null,
      h(StFact,{k:"Expected errors",v:r.E.toFixed(1),
        mean:"One mock today will likely give "+x.plo+" to "+x.phi+" errors (80%). Your average per mock is likely "+lo+" to "+hi+". Pass is "+EXAM_MAX+" or fewer."}),
      h(StFact,{k:"Chance to pass",v:stPct(r.p),mean:"Likely between "+stPct(r.pLo)+" and "+stPct(r.pHi)+" for a mock today.",tone:r.p>=0.8?"good":r.p<0.3?"bad":null}),
      h(StFact,{k:"Based on",v:stF(x.worth,1)+" mocks",
        mean:prior?"Only your September SIDA mocks so far. Each app mock you take adds up to 1.":"Your app mocks, recent ones counting most"+(x.priorMocks>0?", plus what is left of September.":".")})),
    h("div.stcols",null,h("div.stcol",null,
    h(RangeBar,{m}),
    h("p.note.strbcap",null,"Errors in a mock: the dot is your expected "+r.E.toFixed(1)+", the band is the likely range of one mock ("+x.plo+" to "+x.phi+"), the line is the pass mark ("+EXAM_MAX+")."),
    h("h4.stsub",null,"What goes in"),
    h(StScroll,{label:"Readiness inputs"},
      h("table.sttable",null,h("caption.sr-only",null,"Readiness inputs and their weight"),
        h("thead",null,h("tr",null,h("th",{scope:"col"},"Source"),h("th",{scope:"col"},"Date"),h("th",{scope:"col"},"Errors"),h("th",{scope:"col"},"Weight"))),
        h("tbody",null,
          h("tr",null,h("th",{scope:"row"},x.priorN?x.priorN+" SIDA mocks":"Starting point"),h("td",null,x.priorFrom?fmtDate(lday(x.priorFrom))+" – "+fmtDate(lday(x.priorTo)):"–"),h("td.num",null,stF(x.priorE,1)),
            h("td.num",null,x.priorMocks>0?stF(x.priorMocks,1)+" mocks":"gone")),
          shown.map(t=>h("tr",{key:t.id},h("th",{scope:"row"},"App mock"),h("td",null,t.date?fmtDate(t.date):"–"),h("td.num",null,t.errors),
            h("td.num",null,stF(t.w,2),h("span.stdim",null," · "+Math.round(t.age)+" d old")))),
          older?h("tr",null,h("th",{scope:"row"},older+" older app mocks"),h("td",null,"–"),h("td",null,"–"),h("td.num",null,stF(olderW,2))):null))),
    h("p.note",null,prior?"The SIDA mocks count as "+stF(x.priorWorth,1)+" mocks (3 when fresh, half every 14 days, never under 1). Each app mock takes a fifth off that; after the 5th they are gone.":
      "A mock counts fully today, half after 14 days, a quarter after 28. The September prior now counts as "+stF(x.priorMocks,1)+" mocks."),
    ),h("div.stcol",null,h(StBooking,{m}))),
    h(StHow,null,
      h(StF,null,"prior fade w₀ = max(0, 3 − 0.6 × ",h("b",null,r.k)," app mocks) / 3 = ",h("b",null,stF(x.wp,2))),
      h(StF,null,"a = "+stF(x.pa0,2)+" × w₀ + Σ w × errors = ",h("b",null,stF(x.priorA,2))," + ",h("b",null,stF(r.a-x.priorA,2))," = ",h("b",null,stF(r.a,2))),
      h(StF,null,"b = "+stF(x.pb0,2)+" × w₀ + Σ w × (30 − errors) = ",h("b",null,stF(x.priorB,2))," + ",h("b",null,stF(r.b-x.priorB,2))," = ",h("b",null,stF(r.b,2))),
      h(StF,null,"mock weight w = 0.5 ^ (age in days / 14); based on (a + b) / 30 = ",h("b",null,stF(x.worth,2))," mocks"),
      h(StF,null,"error rate θ = a / (a + b) = ",h("b",null,stPct1(r.theta)),"; expected errors = 30 × θ = ",h("b",null,r.E.toFixed(2))),
      h(StF,null,"range of your average: 30 × the 10th and 90th percentile of Beta(a, b) = ",h("b",null,stF(r.Elo,1)+" to "+stF(r.Ehi,1))),
      h(StF,null,"range of one mock: the 10th and 90th percentile of a beta-binomial(30, a, b), which adds the luck of the draw = ",h("b",null,x.plo+" to "+x.phi)),
      h(StF,null,"pass chance: P(3 or fewer of 30) under a beta-binomial(30, a, b) = ",h("b",null,stPct1(r.p)),
        "; its range uses the binomial at those two percentiles: ",h("b",null,stPct1(r.pLo)+" to "+stPct1(r.pHi))),
      h("p.note",null,"The prior is your SIDA mock average ("+stF(x.priorE,1)+" errors of 30, newer mocks counting more), worth "+stF(x.priorWorth,1)+" mocks before the fade.")));
}
// the booking rule as a part of this card (h4), from the same bookingChecks / bookingVals as the Today rail
function StBooking({m}){
  const bc=bookingChecks(m),ok=bc.filter(x=>x.ok).length,vals=bookingVals(m,bc),all=ok===bc.length;
  return h("div.booking",null,
    h("h4.stsub",{id:"st-book"},"Ready to book? ",h("span.num",null,ok+" of "+bc.length)),
    h("div.bkbar",{"aria-hidden":"true"},h(Fill,{k:"bar:booking",v:ok/bc.length,bg:all?"var(--verde)":"var(--blu)"})),
    h("ul.mpchecks",{"aria-labelledby":"st-book"},bc.map((x,i)=>h("li",{key:i,className:x.ok?"ok":undefined},
      h("span.mpic",null,h(Icon,{d:x.ok?ICON.check:RB_OPEN,size:18})),
      h("span.mpt",null,x.t,h("span.sr-only",null,x.ok?" (met)":" (still needed)")),
      h("span.mpv",null,vals[i])))));
}

/* 2b. the exam date: how the plan adapts to it (m.time.booked, m.course) */
function StCourse({m}){
  const t=m.time,b=t&&t.booked,c=m.course,set=+(m.prefs&&m.prefs.budget)||BUDGET_DEFAULT;
  if(!t)return null;
  if(!b)return h(StCard,{id:"st-course",wide:true,title:"Your exam date and the plan",
      lead:"No exam date set. With a date in Settings, the plan works out the minutes a day it takes, raises today's plan when needed, and changes in the last weeks."},
    h("div.stfacts",null,
      h(StFact,{k:"Plan a day",v:fmtMins(t.budget),mean:"Your setting in Settings."}),
      h(StFact,{k:"Work left",v:fmtHours(t.H),mean:"About this much practice and mocks until you are ready."}),
      h(StFact,{k:"Ready around",v:fmtDate(t.hi),mean:"At "+fmtMins(Math.round(t.pace))+" a day; book about "+t.buffer+" days after: "+fmtDate(t.exam)+"."})));
  const line=bookLine(t);
  if(b.past)return h(StCard,{id:"st-course",wide:true,title:"Your exam date and the plan"},h("p.stlead",null,line.text));
  const stages=(c&&c.stages)||[];
  return h(StCard,{id:"st-course",wide:true,title:"Your exam date and the plan",lead:line.text},
    h("div.stfacts",null,
      h(StFact,{k:"Exam",v:fmtDate(b.date),mean:b.daysLeft+" day"+(b.daysLeft===1?"":"s")+" left; the plan aims to have you ready "+READY_BEFORE+" days before."}),
      h(StFact,{k:"Plan a day",v:fmtMins(t.budget),
        mean:b.raised?"Raised from your "+fmtMins(b.from)+" because the date needs about "+fmtMins(b.need)+" a day"+(b.fits?".":" (capped at "+fmtMins(DAY_CAP)+")."):
          "Your setting. The date needs about "+fmtMins(b.need)+" a day ("+fmtMins(b.safe)+" to be safe).",tone:b.raised?"bad":"good"}),
      c?h(StFact,{k:"Work done by then",v:stPct(c.share),mean:"At this plan, about "+c.Eat.toFixed(1)+" errors on the day: "+stPct(c.pAt)+" chance to pass.",
        tone:c.share>=1?"good":c.share<0.7?"bad":null}):null),
    stages.length?h("ol.ststages",{"aria-label":"Stages to the exam date"},stages.map(s=>{const now=c.stage===s.id;
      return h("li",{key:s.id,className:now?"now":undefined},
        h("div.ststhead",null,h("b",null,s.label),h("span.stdim",null,fmtDate(s.from)+" – "+fmtDate(s.to)),now?h("span.stnow",null,"Now"):null),
        h("p",null,cap(s.what)));})):null,
    c&&c.share<1?h("p.note",null,c.practical):null,
    h(StHow,null,
      h(StF,null,"work left H = ",h("b",null,fmtHours(t.H)),"; study days = days left − "+READY_BEFORE+" = ",h("b",null,b.studyDays)),
      h(StF,null,"minutes a day needed = H × 60 / study days, rounded up to 5 = ",h("b",null,fmtMins(b.need)),"; safe = 1.5 × that = ",h("b",null,fmtMins(b.safe))),
      h(StF,null,"today's plan = the larger of your "+fmtMins(set)+" and the need, at most "+fmtMins(DAY_CAP)+" = ",h("b",null,fmtMins(t.budget))),
      c?h(StF,null,"work done by then = plan × study days / 60 / H = ",h("b",null,stPct(c.share)),"; errors then = max(2.5, E − (E − 2.5) × share) = ",h("b",null,c.Eat.toFixed(2))):null,
      h(StF,null,"stages: Build for the first 60% of the study days, Sharpen until "+(READY_BEFORE+4)+" days before, then Final days"),
      h("ul.stlist",null,
        h("li",null,"Sharpen: a second mock is offered first among the extra blocks."),
        h("li",null,"Final days: new questions come only from rules your last 5 mocks missed twice, plus today's error rules; the rest as usual."))));
}

/* 3. today's plan */
const ST_BLOCK_NAME={mock:"Timed mock",errs:"Today's errors",rev:"Due again",sida:"Old SIDA mistakes",fresh:"New in the app"};
function StRiskTag({p}){
  if(p===null||p===undefined)return h("span.strisk",null,"no risk");
  const hi=p>=ST_HIGH;
  return h("span",{className:"strisk"+(hi?" hi":"")},h("b.num",null,stPct(p)),hi?" high":"");
}
function StQRow({B,it}){
  if(it.qi===undefined)return h("li.stq",null,h("p.stqt",null,"A card from your deck"),h("p.stqwhy",null,it.why||""));
  const q=B.q[it.qi];
  return h("li.stq",null,
    h("p.stqt",{lang:"it"},q[1]),
    h("p.stqwhy",null,h(StRiskTag,{p:it.risk}),h("span",null," · "+(it.why||"")),
      it.extra?h("span.stdim",null," · "+it.extra):null));
}
function StPlan({B,m,plan}){
  const blocks=stPlan(B,m,plan);
  if(!blocks)return h(StCard,{id:"st-plan",wide:true,title:"Today's plan"},h("p.note",null,"The plan appears once the question bank and your answers are loaded."));
  const total=blocks.reduce((a,b)=>a+b.n,0),c=m.course,raised=m.time&&m.time.booked&&m.time.booked.raised;
  return h(StCard,{id:"st-plan",wide:true,title:"Today's plan, and why",
      lead:total+" questions in "+blocks.length+" block"+(blocks.length===1?"":"s")+", about "+plan.mins+" min"+
        (raised?" (your plan is raised to "+fmtMins(m.time.budget)+" a day for your exam date)":"")+". The first five of each block, with the risk the coach gives them."},
    c&&c.stage!=="build"?h("p.stwarn.stinfo",null,c.stage==="final"?"Final days before your exam: new questions come only from rules your mocks keep missing.":
      "Sharpen stage: a second mock is offered first among the extra blocks."):null,
    blocks.length?h("ol.stblocks",null,blocks.map(b=>h("li",{key:b.id,className:"stblock"+(b.exam?" exam":"")},
      h("div.stbhead",null,h("h4",null,ST_BLOCK_NAME[b.id]||b.label),h("span.stbn.num",null,b.n+" question"+(b.n===1?"":"s"))),
      h("p.stbwhy",null,cap(b.why||"")),
      b.id==="rev"?h("p.note.stbnote",null,"In re-ask order (see Mistakes), not by the risk shown."):null,
      b.exam?h("p.note.stbnote",null,"Questions are drawn when you start: the ministry count per chapter, unseen ones first. No reasons are shown during a mock."):
        h("ul.stqs",{"aria-label":"First questions of "+(ST_BLOCK_NAME[b.id]||b.label)},b.items.map((it,i)=>h(StQRow,{key:i,B,it})))))):
      h("p.note",null,"Nothing planned today."),
    h(StHow,null,
      h("p",null,"The blocks always come in this order; what goes in them changes with your answers and your exam date:"),
      h("ol.stlist",null,
        h("li",null,"A cold timed mock first, once a day (no revision before it)."),
        h("li",null,"Today's errors: 3 other questions on each rule you missed today, unseen ones first."),
        h("li",null,"Due again: up to "+ST_REV_DAY+" mistakes whose day has come (1, 3, 7, 14 days), in re-ask order (see Mistakes)."),
        h("li",null,"Old SIDA mistakes: up to 10, always-wrong first, then September mocks, then the latest topic sheets."),
        h("li",null,"New questions: at least 15, rules drawn in proportion to their value (see the rules card), at most 4 per rule. Late chapters you barely tried count double in the draw until you have 15 answers there (25 for Distanza di sicurezza)."),
        h("li",null,"In the final days before a set exam date: new questions only from rules your last 5 mocks missed twice, plus today's error rules.")),
      h("p.note",null,"Practice is "+PRACTICE_N+" questions: new ones fill what the re-asks and SIDA mistakes leave, never fewer than 15. Minutes use your median "+Math.round(m.secs)+" s per answer.")));
}

/* 4. question risk */
function StHist({bins,n,theta,narrow}){
  const W=narrow?340:560,H=narrow?210:200,PL=8,PR=8,PT=22,PB=34,iw=W-PL-PR,ih=H-PT-PB,bw=iw/20,fs=narrow?14:12,vs=narrow?13:11;
  const srt=bins.slice().sort((a,b)=>b-a),capped=srt[0]>3*Math.max(1,srt[1]),max=capped?Math.max(1,srt[1])*1.6:Math.max(1,srt[0]);
  const y=v=>Math.min(ih,(v/max)*ih);
  const txt=(p,s)=>h("text",Object.assign({fontSize:fs,fontFamily:"Archivo,sans-serif"},p),s);
  const parts=bins.map((c,i)=>c?(i*5)+"–"+(i*5+5)+"%: "+c:null).filter(Boolean);
  const hx=PL+bw*ST_HIGH*20;
  return h("svg.sthist",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"How many of the "+stN(n)+" checked questions have each risk, in steps of 5%. "+parts.join(", ")+
      ". Questions at 35% or more count as high risk."},
    h("rect",{x:hx,y:PT-14,width:W-PR-hx,height:ih+14,fill:"var(--rosso-w)",opacity:0.55}),
    txt({x:hx+6,y:PT-3,fill:"var(--rosso)",fontWeight:600},"high risk"),
    bins.map((c,i)=>{const x=PL+bw*i+1.5,hh=c?Math.max(2,y(c)):0,top=PT+ih-hh,hi=i/20>=ST_HIGH-1e-9;
      return h("g",{key:i},
        c?h("rect",{x,y:top,width:bw-3,height:hh,rx:2,fill:hi?"var(--rosso)":"var(--blu)"}):null,
        capped&&c===srt[0]?h("path",{d:"M"+(x-1)+" "+(PT+14)+"l"+(bw-1)+" -6M"+(x-1)+" "+(PT+20)+"l"+(bw-1)+" -6",stroke:"var(--panel)",strokeWidth:3}):null,
        c&&(!narrow||c===srt[0]||i%2===0)?txt({x:x+(bw-3)/2,y:Math.max(12,top-4),textAnchor:"middle",fill:"var(--ink-2)",fontSize:vs},c>=1000?(c/1000).toFixed(1)+"k":c):null);}),
    h("line",{x1:PL,y1:PT+ih+0.5,x2:W-PR,y2:PT+ih+0.5,stroke:"var(--line-2)"}),
    [0,20,40,60,80,100].map(v=>txt({key:v,x:PL+bw*v/5,y:H-12,textAnchor:v===0?"start":v===100?"end":"middle",fill:"var(--ink-3)"},v+"%")),
    h("line",{x1:PL+bw*theta*20,y1:PT+ih,x2:PL+bw*theta*20,y2:PT+ih+6,stroke:"var(--ink)",strokeWidth:2}));
}
function StRisk({B,m}){
  const narrow=useProgNarrow("(max-width:599px)"),[all,setAll]=useState(false);
  const R=stRiskAll(B,m),th=m.theta,rows=all?R.groups:R.groups.slice(0,ST_SHOW);
  // main value: the risk after this step; small: the step itself on the log-odds scale (the fold explains it)
  const cell=(v,cum,extra)=>h("td.num",null,v?h("span.stmain",null,stPct(cum)):h("span.stdim",null,"–"),
    v?h("span.stcum",null,(extra?extra+" · ":"")+stSign(v)):null);
  return h(StCard,{id:"st-risk",wide:true,title:"Question risk: how likely you miss each question",
      lead:"Every question starts at your mock error rate and moves with what you did on it. The coach uses this to show reasons and to pick what to check."},
    h("div.stfacts",null,
      h(StFact,{k:"Starting point",v:stPct1(th),mean:"Your mock error rate: the risk of a question you never saw."}),
      h(StFact,{k:"High risk",v:stN(R.high),mean:"Of "+stN(R.n)+" checked questions, this many are at 35% or more.",tone:R.high?"bad":null}),
      h(StFact,{k:"With your own answers",v:stN(R.seen),mean:stN(R.sdOnly)+" more only moved by a SIDA miss; "+stN(R.plain)+" still at the start."})),
    h("div.sthistw",null,h(StHist,{bins:R.bins,n:R.n,theta:th,narrow}),
      h("p.note",null,"Bars: number of questions per 5% of risk. The tick under the axis is your starting point."+
        (R.bins.some(c=>c>3*Math.max(1,R.bins.slice().sort((a,b)=>b-a)[1]))?" The tallest bar is cut (marked with a break) so the others show; its number is on top.":""))),
    h("h4.stsub",null,"The "+ST_TOP+" riskiest questions, step by step"),
    h("p.note.stsubnote",null,"Read left to right: the risk after each thing you did on the question. A dash means that step did not apply."),
    h(StScroll,{label:"The riskiest questions",hint:narrow?"Swipe sideways for the steps.":null},
      h("table.sttable.strisktable",null,h("caption.sr-only",null,"The "+ST_TOP+" riskiest questions, their risk, and the risk after each step"),
        h("thead",null,h("tr",null,h("th",{scope:"col"},"Question"),h("th",{scope:"col"},"Risk"),h("th",{scope:"col"},"Start"),h("th",{scope:"col"},"Chapter"),
          h("th",{scope:"col"},"SIDA miss"),h("th",{scope:"col"},"Wrong here"),h("th",{scope:"col"},"Right here"))),
        h("tbody",null,rows.map(r=>{const q=B.q[r.qi];let cum=r.base;
          const c1=cum+=r.ch,c2=cum+=r.sida,c3=cum+=r.wW,c4=cum+=r.wR;
          return h("tr",{key:r.qi},
            h("th",{scope:"row",className:"stqcell"},h("span.stqtext",{lang:"it"},q[1]),
              h("span.stdim",null,B.chapters[q[0]].name+(r.more.length?" · and "+r.more.length+" more question"+(r.more.length>1?"s":"")+" like this":""))),
            h("td.num.strk",null,h("b",{className:r.p>=ST_HIGH?"hi":undefined},stPct(r.p))),
            h("td.num",null,h("span.stmain",null,stPct(th))),
            cell(r.ch,sigm(c1)),
            cell(r.sida,sigm(c2)),
            cell(r.wW,sigm(c3),r.ow?r.ow+"×":null),
            cell(r.wR,sigm(c4),r.orr?r.orr+"×":null));})))),
    h(StMore,{n:R.groups.length,all,set:setAll,what:"rows"}),
    h("p.note",null,R.agree?"Checked: every row ends at exactly the risk the coach uses.":
      "Warning: these steps differ from the coach's own risk. The model and this page are out of step."),
    h(StHow,null,
      h(StF,null,"log-odds of a miss = logit(θ) + chapter + 1.0 × [missed on SIDA] + Σ 0.5^(days / 21) × (+1.2 if wrong, −1.3 if right)"),
      h(StF,null,"now: θ = ",h("b",null,stPct1(th)),", logit(θ) = ",h("b",null,stF(logit(th))),"; risk = 1 / (1 + e^−log-odds)"),
      h(StF,null,"the small signed number under each step is that step on the log-odds scale; steps add up there, not in percent"),
      h(StF,null,"chapter term = logit(your chapter rate) − logit(θ), only after "+ST_CH_NEED+" answers of your own in that chapter (",
        h("b",null,stSources(B,m).chOk+" of "+B.chapters.length)," chapters so far); the chapter rate is shrunk to θ with weight 40"),
      h(StF,null,"each own answer (practice, re-asks, mocks) fades by half every 21 days; SIDA misses count once, however many there were"),
      h("p.note",null,"Example: a question missed on SIDA and never asked here: logit("+stPct1(th)+") + 1.0 → "+stPct(sigm(logit(th)+1))+".")));
}

/* 5. rules by value */
function StRules({B,m}){
  const R=stRules(B,m),narrow=useProgNarrow("(max-width:599px)"),[all,setAll]=useState(false);
  const rows=all?R.top:R.top.slice(0,ST_SHOW),sh=x=>R.sum?x.v/R.sum:0;
  return h(StCard,{id:"st-rules",wide:true,title:"Which rules new questions come from",
      lead:"New questions are drawn rule by rule: the more often a rule is in an exam and the more you miss it, the bigger its share."},
    h("ul.stlist.stcolkey",null,
      h("li",null,h("b",null,"Share of new questions"),": how many of every 100 new questions come from this rule."),
      h("li",null,h("b",null,"Questions per exam"),": how many questions this rule gives in a mock, on average."),
      h("li",null,h("b",null,"Miss rate"),": your wrong answers on it, here and on SIDA, pulled towards 20% while there are few."),
      h("li",null,h("b",null,"Counts double"),": a late chapter SIDA barely covered, until you have 15 answers there (25 for Distanza di sicurezza). "+R.late+" of "+R.total+" rules.")),
    h(StScroll,{label:"Rules by share of new questions",hint:narrow?"Swipe sideways for why.":null},
      h("table.sttable.strules",null,h("caption.sr-only",null,"The "+ST_TOP+" rules with the biggest share of new questions"),
        h("thead",null,h("tr",null,h("th",{scope:"col"},"Rule"),h("th",{scope:"col"},"Share of new questions"),h("th",{scope:"col"},"Questions per exam"),
          h("th",{scope:"col"},"Miss rate"),h("th",{scope:"col"},"Yours"),h("th",{scope:"col"},"SIDA"),h("th",{scope:"col",className:"stmid"},"Counts double"))),
        h("tbody",null,rows.map(x=>h("tr",{key:x.k},
          h("th",{scope:"row",className:"stqcell"},h("span",null,B.chapters[x.c].subs[x.s]),h("span.stdim",null,B.chapters[x.c].name+" · "+x.n+" questions")),
          h("td.num.strk",null,h("b",null,stPct1(sh(x)))),
          h("td.num",null,stF(x.share,2)),
          h("td.num",null,stPct(x.p)),
          h("td.num",null,x.raw?x.bad+" wrong of "+x.raw:h("span.stdim",null,"none")),
          h("td.num",null,x.sn?x.sw+" wrong of "+x.sn:h("span.stdim",null,"none")),
          h("td.stmid",null,x.late?h("span.stflag",null,"Yes"):h("span.stdim",null,"No"))))))),
    h(StMore,{n:R.top.length,all,set:setAll,what:"rules"}),
    h(StHow,null,
      h(StF,null,"value v = per exam × miss rate × (2 if late chapter, else 1); share = v / sum of all values"),
      h(StF,null,"per exam = questions of the chapter in an exam × (questions on the rule / questions in the chapter)"),
      h(StF,null,"miss rate p = (wrong + 2) / (answers + 10), over your own answers (not re-asks) and SIDA topic sheets and mocks (school sheets left out)"),
      h(StF,null,"top rule now: ",h("b",null,stF(R.top[0]?R.top[0].share:0,3))," × ",h("b",null,stPct1(R.top[0]?R.top[0].p:0)),
        R.top[0]&&R.top[0].late?" × 2":""," = ",h("b",null,stF(R.top[0]?R.top[0].v:0,4)),
        " · share ",h("b",null,stPct1(R.top[0]?sh(R.top[0]):0))," (all "+R.total+" rules add up to "+stF(R.sum,3)+")")));
}

/* 6. mistakes engine */
function StDue({due,narrow}){
  const W=narrow?320:420,H=narrow?160:150,PL=8,PR=8,PT=20,PB=32,iw=W-PL-PR,ih=H-PT-PB,bw=iw/14,max=Math.max(4,...due),fs=narrow?14:12,vs=narrow?13:12,ev=narrow?3:2;
  const txt=(p,s)=>h("text",Object.assign({fontSize:fs,fontFamily:"Archivo,sans-serif"},p),s);
  return h("svg.stdue",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Re-asks due over the next 14 days, from today: "+due.join(", ")+"."},
    h("line",{x1:PL,y1:PT+ih+0.5,x2:W-PR,y2:PT+ih+0.5,stroke:"var(--line-2)"}),
    due.map((c,i)=>{const x=PL+bw*i+2,hh=c?Math.max(2,c/max*ih):0;
      return h("g",{key:i},c?h("rect",{x,y:PT+ih-hh,width:bw-4,height:hh,rx:2,fill:i?"var(--blu)":"var(--ink)"}):null,
        c&&(!narrow||i%2===0||c===max)?txt({x:x+(bw-4)/2,y:PT+ih-hh-4,textAnchor:"middle",fill:"var(--ink-2)",fontSize:vs},c):null,
        i%ev===0?txt({x:i===0?PL:x+(bw-4)/2,y:H-10,textAnchor:i===0?"start":"middle",fill:"var(--ink-3)"},i===0?"today":"+"+i):null);}));
}
function StMistakes({B,m}){
  const narrow=useProgNarrow("(max-width:599px)");
  const x=stMistakes(B,m),now=x.due[0],days=Math.ceil(now/ST_REV_DAY);
  const sw=Object.keys(SOURCE_W).filter(k=>SOURCE_W[k]!==1).map(k=>"×"+SOURCE_W[k]+" for "+k+" errors").join(", ");
  return h(StCard,{id:"st-mist",title:"Mistakes: what comes back, and when it closes",
      lead:"Every question you ever got wrong is a mistake until you show you know it."},
    h("div.stfacts",null,
      h(StFact,{k:"Open",v:stN(x.open),mean:"Your own mistakes waiting for a re-ask."}),
      h(StFact,{k:"Due now",v:stN(now),tone:days>3?"bad":null,
        mean:now?"At up to "+ST_REV_DAY+" a day the plan clears these in about "+days+" day"+(days===1?"":"s")+"; new ones keep arriving."+
          (x.overdue?" "+x.overdue+" are overdue, so they come back later than their step.":""):"Nothing due today."}),
      h(StFact,{k:"Old SIDA to check",v:stN(x.queue),mean:h(React.Fragment,null,x.always+" always wrong",h("br"),x.mock+" from September mocks",h("br"),x.topic+" from topic sheets")}),
      h(StFact,{k:"Closed",v:stN(x.closed),mean:x.closedWeek+" of them last answered in the past 7 days.",tone:x.closed?"good":null})),
    h("h4.stsub",null,"Re-asks due, next 14 days"),
    h(StDue,{due:x.due,narrow}),
    h("p.note",null,x.due.some(Boolean)?"Today's bar includes "+x.overdue+" that are overdue.":"Nothing due in the next 14 days."),
    h(StHow,null,
      h("ul.stlist",null,
        h("li",null,"Your own mistake comes back after 1, 3, 7, then 14 days. A wrong answer starts it again."),
        h("li",null,"It closes when you get it right on two days at least 3 days apart, with nothing wrong since. A closed one is not asked again unless you miss it somewhere."),
        h("li",null,"An old SIDA mistake closes with one right answer here."),
        h("li",null,"One you always got wrong on SIDA needs two right answers here, on different days."),
        h("li",null,"Four different questions right in a row on the same rule close that rule's single SIDA misses."),
        h("li",null,"A single miss on the first SIDA topic sheets (group A, while learning) counts as closed."),
        h("li",null,"The plan takes up to "+ST_REV_DAY+" due re-asks a day.")),
      h(StF,null,"re-ask order = "+ST_PAGAIN.map(p=>Math.round(p*100)+"%").join(", ")+" by days right (+10% after 14 quiet days), "+sw+", ×1.2 more if tagged wording (L) or changed answer (D)")));
}

/* 7. is the model right? */
function StCalPlot({bins}){
  const S=200,P=30,iw=S-P-8,y=v=>8+iw-v*iw,x=v=>P+v*iw;
  const pts=bins.filter(b=>b.n);
  return h("svg.stcal",{viewBox:"0 0 "+S+" "+(S+6),role:"img","aria-label":"Risk given against how often you were actually wrong: "+
      pts.map(b=>"given "+stPct(b.p/b.n)+", wrong "+stPct(b.w/b.n)+" over "+b.n+" answers").join("; ")+". Points on the diagonal mean the risk was right."},
    h("rect",{x:P,y:8,width:iw,height:iw,fill:"none",stroke:"var(--line-2)"}),
    h("line",{x1:x(0),y1:y(0),x2:x(1),y2:y(1),stroke:"var(--ink-3)",strokeDasharray:"4 4"}),
    [0,0.5,1].map(v=>h("g",{key:v},
      h("text",{x:x(v),y:S+4,textAnchor:"middle",fontSize:12,fill:"var(--ink-3)"},stPct(v)),
      h("text",{x:P-4,y:y(v)+4,textAnchor:"end",fontSize:12,fill:"var(--ink-3)"},stPct(v)))),
    pts.map(b=>h("circle",{key:b.a,cx:x(b.p/b.n),cy:y(b.w/b.n),r:Math.min(9,3+Math.sqrt(b.n)/3),fill:"var(--blu)",fillOpacity:0.75,stroke:"var(--panel)"})));
}
// the server fit check; at most one fetch per 30 s, and an answer that arrives inside the window is fetched when it ends
function useStFit(evN){
  const [st,setSt]=useState({s:"loading"}),last=useRef(0);
  useEffect(()=>{
    let dead=false,timer=null;
    const run=()=>{last.current=Date.now();
      fetch("/api/stats/fit",{cache:"no-store",redirect:"manual"})
        .then(r=>{if(!/json/.test(r.headers.get("content-type")||""))throw new Error("HTTP "+r.status);   // a failed check is 503 {error, reason}
          return r.json().then(j=>{if(!r.ok&&!(j&&j.error))throw new Error("HTTP "+r.status);return j;});})
        .then(j=>{if(j&&j.error){const e=new Error(String(j.error));e.server=true;throw e;}
          const d=j&&j.own_non_mock!==undefined?j:j&&(j.fit||j.report||j.data);if(!d||d.own_non_mock===undefined)throw new Error("no report");if(!dead)setSt({s:"ok",d});})
        .catch(e=>{if(!dead)setSt(x=>x.s==="ok"&&!e.server?x:{s:"fail",msg:e.server?e.message:null});});};
    const wait=30000-(Date.now()-last.current);
    if(wait>0&&last.current)timer=setTimeout(run,wait);else run();
    return()=>{dead=true;if(timer)clearTimeout(timer);};
  },[evN]);   // eslint-disable-line
  return st;
}
const ST_DECISION={
  keep:"A model fitted to your answers was tested and did not clearly do better, so the coach keeps its fixed numbers.",
  switch:"A model fitted to your answers did clearly better over the last 7 days. The coach still uses its fixed numbers until this is switched on."};
function StFitServer({fit}){
  if(fit.s==="loading")return h("p.note",{"aria-busy":"true"},"Asking the server for the fit check…");
  if(fit.s!=="ok")return h("p.note",null,fit.msg?"The fit check could not run: "+fit.msg+". Your practice is not affected; the coach keeps its fixed numbers.":
    "The fit check runs on the server, which cannot be reached right now. Your practice is not affected.");
  const d=fit.d,bt=d.backtest,alert=/ALERT/.test(d.decision_line||"");
  return h("div.stfit",null,
    d.decision!=="wait"?h("p.stdecide",null,h(Icon,{d:d.decision==="switch"?ICON.check:ICON.info,size:18}),h("span",null,ST_DECISION[d.decision]||String(d.decision_line||""))):null,
    alert?h("p.stwarn",null,"Alert: the fixed risk sorts your answers barely better than chance. The plan should fall back to a plain review queue."):null,
    bt?h(StScroll,{label:"Backtest"},h("table.sttable",null,h("caption",null,"Tested day by day from "+bt.start_day+": "+bt.days+" days, "+stN(bt.n)+" answers, each scored with a model fitted to the days before"),
      h("thead",null,h("tr",null,h("th",{scope:"col"},"Model"),h("th",{scope:"col"},"Surprise score"),h("th",{scope:"col"},"Sorts misses first"),h("th",{scope:"col"},"Slope, last 7 d"))),
      h("tbody",null,[["fixed","Fixed (without chapter term)"],["refit","Fitted to you"],["base","Same risk for all"]].map(([k,l])=>bt[k]?h("tr",{key:k},h("th",{scope:"row"},l),
        h("td.num",null,stF(bt[k].log_loss,3)),h("td.num",null,stF(bt[k].auc,3)),h("td.num",null,k==="base"?"–":stF(bt[k].last7&&bt[k].last7.cal_slope,2))):null)))):null,
    bt?h("p.note",null,"Slope: 1 means the risks are neither too sure nor too timid. The fixed row leaves out the chapter term, which the coach adds after "+ST_CH_NEED+" answers in a chapter."):null,
    h("p.note.stdim",null,(d.computed_ms!==undefined?"Checked on the server in "+d.computed_ms+" ms"+(d.cached?" (reused: nothing new since)":"")+". ":"")+
      "The server counts "+stN(d.own_non_mock)+" answers."));
}
function StModelCheck({B,m}){
  const c=stCalib(m),fit=useStFit(m.ev.length),own=c.own,S=stSources(B,m).S;
  const gate=Math.min(1,own/ST_GATE),bins=c.bins.filter(b=>b.n),ok=c.enough;
  const fitD=fit.s==="ok"&&fit.d.backtest&&fit.d.backtest.coefficients;
  return h(StCard,{id:"st-check",title:"Is the model right?",
      lead:"Each answer stores the risk the coach gave it before you answered. Here that risk is compared with what happened."},
    c.n?h("div.stfacts",null,
      h(StFact,{k:"Answers with a risk",v:stN(c.n),mean:"Of "+stN(own)+" own answers (mocks and SIDA left out)."}),
      h(StFact,{k:"Sorts misses first (AUC)",v:stF(c.auc,2),mean:!ok?"Too few answers yet to judge ("+stN(c.n)+" of "+ST_JUDGE+", with 15 wrong and 15 right).":
        c.auc===null?"Needs both right and wrong answers.":"0.5 is a coin toss, 1 is perfect.",
        tone:ok&&c.auc!==null?(c.auc>=0.65?"good":c.auc<0.6?"bad":null):null}),
      h(StFact,{k:"Surprise score (log-loss)",v:stF(c.ll,3),mean:!ok?"Too few answers yet to judge.":
        "Lower is better. Giving every question the same "+stPct(c.rate)+" would score "+stF(c.llBase,3)+".",
        tone:ok&&c.ll!==null&&c.llBase!==null?(c.ll<c.llBase?"good":"bad"):null})):
      h("p.stlead",null,"Nothing to compare yet. From your next practice answer on, each one saves the risk the coach gave it."),
    bins.length?h("div.stcalw",null,
      h(StCalPlot,{bins:c.bins}),
      h(StScroll,{label:"Risk given against actual misses"},h("table.sttable",null,h("caption.sr-only",null,"Risk given against how often you were wrong"),
        h("thead",null,h("tr",null,h("th",{scope:"col"},"Risk given"),h("th",{scope:"col"},"Average"),h("th",{scope:"col"},"Wrong"),h("th",{scope:"col"},"Answers"))),
        h("tbody",null,bins.map(b=>h("tr",{key:b.a},h("th",{scope:"row"},stPct(b.a)+"–"+stPct(Math.min(1,b.b))),
          h("td.num",null,stPct(b.p/b.n)),h("td.num",null,stPct(b.w/b.n)),h("td.num",null,b.n))))))):null,
    h("h4.stsub",null,"Fit check on the server"),
    h("div.stgate",null,
      h("div.stgatehead",null,h("span",null,"Answers for the fit check"),h("b.num",null,stN(Math.min(own,ST_GATE))+" of "+ST_GATE)),
      h("div.stgatebar",{role:"progressbar","aria-label":"Answers for the fit check","aria-valuemin":0,"aria-valuemax":ST_GATE,"aria-valuenow":Math.min(own,ST_GATE)},
        h(Fill,{k:"bar:stgate",v:gate,bg:gate>=1?"var(--verde)":"var(--blu)"})),
      h("p.note",null,"Practice + re-asks ("+stN(S.own.n)+" + "+stN(S.rev.n)+"); mocks and SIDA left out. "+
        (own>=ST_GATE?"Enough: the server tests numbers fitted to you against the fixed ones every time it is asked.":
          "At "+ST_GATE+" the coach tests whether numbers fitted to you do better; until then it keeps its fixed ones."))),
    h(StFitServer,{fit}),
    h(StHow,null,
      h(StF,null,"surprise score (log-loss) = average of −log(risk) when wrong and −log(1 − risk) when right"),
      h(StF,null,"sorts misses first (AUC) = chance that a missed answer had a higher risk than a right one (ties count half)"),
      h(StF,null,"switch only if, scored day by day over the last 7 days: log-loss falls by 0.01 or more, AUC rises by 0.02 or more, calibration slope 0.8 to 1.2"),
      fitD?h(StF,null,"numbers fitted to you: start ",h("b",null,stF(fitD.intercept)),", SIDA miss ",h("b",null,stSign(fitD.sida_miss)),
        ", wrong here ",h("b",null,stSign(fitD.own_wrong)),", right here ",h("b",null,stSign(fitD.own_right))," (fixed: +1.00, +1.20, −1.30)"):null,
      h("p.note",null,"Fallback (from the design): if the fixed risk's AUC is under 0.60, or the riskiest tenth of answers is not missed more often than average, for 7 days, the coach goes back to a plain review queue. Only the AUC test runs so far.")));
}

/* 8. data used */
function StData({B,m}){
  const x=stSources(B,m),S=x.S,c=m.clock;
  const row=(k,label,use,excl)=>h("tr",{key:k,className:excl?"stexcl":undefined},
    h("th",{scope:"row",className:"stqcell"},h("span.stsrcname",null,label),h("span.stdim",null,use)),h("td.num",null,stN(S[k].n)),
    h("td.num",null,S[k].n?stPct(S[k].w/S[k].n):"–"));
  return h(StCard,{id:"st-data",wide:true,title:"The data behind it",
      lead:stN((m.evAll||m.ev).length)+" answers, "+stN(m.ev.length)+" of them used. School sheets are kept but not used."},
    h("div.stdata",null,
      h(StScroll,{label:"Answers by source"},h("table.sttable.stsrc",null,h("caption.sr-only",null,"Answers by source"),
        h("thead",null,h("tr",null,h("th",{scope:"col"},"Source"),h("th",{scope:"col"},"Answers"),h("th",{scope:"col"},"Wrong"))),
        h("tbody",null,
          row("own","Your practice","Question risk, rule and chapter rates, mistakes, the model check and fit check"),
          row("rev","Your re-asks","Question risk (wrong or right here), closing mistakes, the model check and fit check. Left out of rule and chapter rates: they were picked because you missed them"),
          row("mock","Your app mocks","Readiness (by score), question risk, rule and chapter rates, mistakes"),
          row("topic","SIDA topic sheets","SIDA misses in the risk, rule miss rates, old mistakes"),
          row("smock","SIDA mocks","The same, and the September starting point"),
          row("school","SIDA school sheets","Not used: their questions do not match the bank well yet (overlap check pending)",true)))),
      h("div.stside",null,
        h("div.statline.stclock",null,h(Stat,{k:"Today",v:fmtMins(c.today)}),h(Stat,{k:"This week",v:fmtMins(c.week)}),
          h(Stat,{k:"Total",v:c.total<10?fmtMins(Math.round(c.total*60)):fmtHours(c.total)})),
        h("p.note",null,"Time in the app. Imported SIDA sessions are not counted."),
        h("div.stgate",null,
          h("div.stgatehead",null,h("span",null,"Chapters with "+ST_CH_NEED+" answers of your own"),h("b.num",null,x.chOk+" of "+x.C)),
          h("div.stgatebar",{"aria-hidden":"true"},h(Fill,{k:"bar:stch",v:x.chOk/x.C,bg:"var(--verde)"})),
          h("p.note",null,"Only these chapters get a level of their own in the risk; the rest use your mock rate.")))));
}

/* the screen */
const ST_JUMPS=[["st-ready","Where you stand"],["st-course","Exam date"],["st-plan","Today's plan"],["st-risk","Question risk"],["st-rules","Rules"],
  ["st-mist","Mistakes"],["st-check","Is it right?"],["st-data","Data"]];
function stJump(id){const el=document.getElementById(id);if(!el)return;
  el.scrollIntoView({behavior:REDUCED()?"auto":"smooth",block:"start"});el.focus({preventScroll:true});}
function StatsScreen({B,m,plan}){
  if(!B||!m)return null;
  const S=stSources(B,m).S,inApp=S.own.n+S.rev.n+S.mock.n;
  return h("div.stats",null,
    h("header.sthero",null,
      h("h2",null,"How the coach decides"),
      h("p.stlive",null,h("span.stdot",{"aria-hidden":"true"}),"Live from your ",h("b.num",null,stN((m.evAll||m.ev).length))," answers ("+stN(inApp)+" in the app: "+
        stN(S.own.n)+" practice, "+stN(S.rev.n)+" re-asks, "+stN(S.mock.n)+" in mocks) · updated ",h("time.num",{dateTime:new Date(m.now).toISOString()},stClock(m.now))),
      h("p.note.stintro",null,"Plain statistics on your own answers, not a trained model. Each card shows the numbers the coach uses right now, what they mean, and how they are worked out."),
      h("nav.stjumps",{"aria-label":"Stats sections"},ST_JUMPS.filter(([id])=>id!=="st-course"||(m.time)).map(([id,l])=>
        h("button.chip",{key:id,type:"button",onClick:()=>stJump(id)},l)))),
    h("div.stgrid",null,
      h(StReadiness,{m}),
      h(StCourse,{m}),
      h(StPlan,{B,m,plan}),
      h(StRisk,{B,m}),
      h(StRules,{B,m}),
      h(StMistakes,{B,m}),
      h(StModelCheck,{B,m}),
      h(StData,{B,m})));
}
