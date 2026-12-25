"use strict";
/* ============ Readiness (release 3, spec 3-4): where you stand, booking checklist, time ============
   ReadinessCard({B,m,variant,onMore}) variant "rail" (Today), "compact" (phone), "full" (Progress)
   RangeBar({m}) · BookingChecklist({m}) · TimeCard({m}) */
const RB_MAX=10;   // the bar shows 0-10 errors; more is drawn at the end
const rbX=v=>Math.max(0,Math.min(RB_MAX,+v||0))/RB_MAX;
const rbTone=(lo,hi)=>hi<=EXAM_MAX?"var(--verde)":lo>EXAM_MAX?"var(--rosso)":"var(--giallo)";
// the 80% range of errors in ONE mock (beta-binomial, luck of the draw included), whole errors
function readyRange(m){const r=m.ready;let lo=r.Plo,hi=r.Phi;if(hi<lo)hi=lo;return{lo,hi,E:r.E};}
const rangeTxt=(lo,hi)=>lo===hi?String(lo):lo+"–"+hi;
const hNum=x=>x<10?(Math.round(x*10)/10).toString():String(Math.round(x));
const hoursRange=(a,b)=>a<1&&b<1?Math.round(a*60)+"–"+Math.round(b*60)+" min":hNum(a)+"–"+hNum(b)+" h";
const priorOnly=m=>!m.ready.k;
// the last 10 app mocks: how many, over how many days
function bookingSpan(m){const l=m.ready.mocks.slice(-10),n=l.length;
  return{n,days:n?daysBetween(l[0].date||m.today,l[n-1].date||m.today)+1:0};}

/* the 0-10 errors track: pass zone 0-3 with a tick at 3, the 80% range as a bar, a dot at the most likely value.
   Hatched when it only shows the September prior. Moves only when a value changed (useChanged), at --t-3. */
function RangeBar({m}){
  const prior=priorOnly(m),{lo,hi,E}=readyRange(m);
  const L=useChanged("rb:lo",rbX(lo)),Rr=useChanged("rb:hi",rbX(hi)),D=useChanged("rb:E",rbX(E));
  const col=rbTone(lo,hi);
  const label=(prior?"Before any app mock, from your September SIDA mocks: expected errors ":"Expected errors ")+
    rangeTxt(lo,hi).replace("–"," to ")+", most likely "+E.toFixed(1)+". Pass is "+EXAM_MAX+" or fewer.";
  return h("div",{className:"rangebar"+(prior?" prior":""),role:"img","aria-label":label},
    h("div.rbtrack",{"aria-hidden":"true"},
      h("i.zone",{style:{width:rbX(EXAM_MAX)*100+"%"}}),
      h("i.rng",{style:{left:L*100+"%",width:Math.max(0.012,Rr-L)*100+"%","--rb":col}}),
      h("i.tick",{style:{left:rbX(EXAM_MAX)*100+"%"}}),
      h("i.dot",{style:{left:D*100+"%","--rb":col}})),
    h("div.rbscale",{"aria-hidden":"true"},
      h("span",{style:{left:"0%"}},"0"),
      h("span.pass",{style:{left:rbX(EXAM_MAX)*100+"%"}},"pass"),
      h("span",{style:{left:"100%"}},RB_MAX+"+")));
}

/* the booking rule on the last 10 app mocks, from bookingChecks(m); values reworded here while fewer than 10 mocks.
   fold: the rows open from the heading (Today rail) · hideHead: the heading only for screen readers (a fold button already names it) */
function bookingVals(m,bc){
  const l=m.ready.mocks.slice(-10),n=l.length;
  if(!n)return bc.map((x,i)=>i?"no mocks yet":x.v);
  if(n>=10)return bc.map(x=>x.v);
  const pass=l.filter(t=>t.errors<=3).length,o4=l.filter(t=>t.errors>4).length,o5=l.filter(t=>t.errors>5).length;
  return[bc[0].v,pass+" of 8 so far",o4+" above 4 · "+o5+" above 5 so far",bc[3].v];
}
function BookingChecklist({m,fold,hideHead}){
  const bc=bookingChecks(m),ok=bc.filter(x=>x.ok).length,sp=bookingSpan(m),id=useUid(),rowsId=useUid(),[open,setOpen]=useState(false);
  const all=ok===bc.length,vals=bookingVals(m,bc);
  const headTxt=["Ready to book? ",h("span.num",{key:"n"},ok+" of "+bc.length)];
  const rows=h("ul.mpchecks",{"aria-labelledby":id},bc.map((x,i)=>h("li",{key:i,className:x.ok?"ok":undefined},
      h("span.mpic",null,h(Icon,{d:x.ok?ICON.check:RB_OPEN,size:18})),
      h("span.mpt",null,x.t,h("span.sr-only",null,x.ok?" (met)":" (still needed)")),
      h("span.mpv",null,vals[i]))));
  const tail=all?h("div.pace.ok",null,h("p",null,h(Icon,{d:ICON.check,size:18})," ",h("b",null,"Ready to book."))):
      sp.n>=10&&sp.days<7?h("p.note",null,"Needs at least 7 days between the first and last of them · now "+sp.days+" day"+(sp.days===1?"":"s")+"."):null;
  const bar=h("div.bkbar",{"aria-hidden":"true"},h(Fill,{k:"bar:booking",v:ok/bc.length,bg:all?"var(--verde)":"var(--blu)"}));
  if(fold)return h("div.booking.bkfold",null,
    h("h3",{id},h("button.foldbtn",{type:"button","aria-expanded":String(open),"aria-controls":rowsId,onClick:()=>setOpen(o=>!o)},
      h("span",null,headTxt),h(Chev))),
    bar,
    h("div",{id:rowsId,className:"fold"+(open?" open":""),inert:open?undefined:""},h("div",null,rows,tail)));
  return h("div.booking",null,
    h("h3",{id,className:hideHead?"sr-only":undefined},headTxt),
    bar,rows,tail);
}
const RB_OPEN="M10 15.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11z";   // an open circle: "still needed" by shape, not only colour

/* where you stand: headline, range bar, chance to pass, where it comes from, booking checklist */
function ReadinessCard({B,m,variant,onMore}){
  const v=variant==="compact"||variant==="full"?variant:"rail";
  const id=useUid(),foldId=useUid(),[open,setOpen]=useState(false);
  const r=m.ready,prior=priorOnly(m),{lo,hi}=readyRange(m);
  const bc=bookingChecks(m),okN=bc.filter(x=>x.ok).length;
  const head=prior?"No app mock yet":"About "+rangeTxt(lo,hi)+" error"+(hi===1?"":"s")+" in a mock";
  const chance=prior?null:h("p.chance",null,"Chance to pass: ",h("b.num",null,rangeTxt(Math.round(100*r.pLo),Math.round(100*r.pHi))+"%"));
  const src=h("p.note",null,prior?"Shown: your September SIDA mocks (about "+Math.round(r.E)+" errors). Today's mock starts replacing them.":
    r.prior?"From "+r.k+" app mock"+(r.k===1?"":"s")+". Your September SIDA mocks still count a little; gone after mock 5.":
    "From your last "+r.k+" app mocks.");
  const more=onMore&&v!=="full"?h("button.btn.text.alllink",{type:"button",onClick:onMore},"All milestones and time",h(Icon,{d:ICON["chevron-right"],size:16})):null;
  const top=[h("span.eyebrow",{key:"e",id},"Where you stand"),h("p.standhead",{key:"h"},head),h(RangeBar,{key:"r",m})];
  if(v==="compact")return h("section.card.standcard.readycard.rcompact",{"aria-labelledby":id},top,chance,src,
    h("button.btn.text.rfoldbtn",{type:"button","aria-expanded":String(open),"aria-controls":foldId,onClick:()=>setOpen(o=>!o)},
      h(Chev),"Booking checklist · "+okN+" of "+bc.length),
    h("div",{id:foldId,className:"fold"+(open?" open":""),inert:open?undefined:""},h("div",null,
      h("div.rfoldin",null,h(BookingChecklist,{m,hideHead:true}),more))));
  const body=h("div.rmain",null,top,chance,src,h("hr"),h(BookingChecklist,{m,fold:v==="rail"}),more);
  const chart=typeof MockChart==="function"&&r.mocks.length;
  if(v==="full"&&!chart)return h("section.card.standcard.readycard.rfull.nochart",{"aria-labelledby":id},
    h("div.rmain",null,h("div.rstand",null,top,chance,src),h(BookingChecklist,{m})));
  if(v==="full")return h("section.card.standcard.readycard.rfull",{"aria-labelledby":id},body,
    chart?h("div.rchart",null,h("span.eyebrow",null,"App mocks · errors"),h(MockChart,{mocks:r.mocks,tests:r.mocks}),
      r.mocks.length?h("p.note",null,"Last "+Math.min(12,r.mocks.length)+" of "+r.mocks.length+", by day of the month. Dashed line: pass, 3 errors."):null):null);
  return h("section.card.standcard.readycard",{"aria-labelledby":id},body);
}

/* time on Progress: today / week / total, hours left and the ready range, what if you studied more */
function TimeCard({m}){
  const id=useUid(),c=m.clock,t=m.time;
  const stats=h("div.statline",null,
    h(Stat,{k:"Today",v:fmtMins(c.today)}),h(Stat,{k:"This week",v:fmtMins(c.week)}),h(Stat,{k:"Total",v:c.total<10?fmtMins(Math.round(c.total*60)):fmtHours(c.total)}));
  if(t.ready)return h("section.card.timecard",{"aria-labelledby":id},h("span.eyebrow",{id},"Time"),stats,
    h("div.pace.ok",null,h("p",null,h(Icon,{d:ICON.check,size:18})," ",h("b",null,"Ready to book."),
      " Book the exam and keep one mock every two days until then.")));
  const paceTxt=t.planned?"at "+t.pace+" min a day":"at your pace ("+Math.round(t.pace)+" min a day)";
  const bl=bookLine(t),dated=!!(t.booked&&!t.booked.past);   // a date is set: no "book about" dates, the plan works to it
  return h("section.card.timecard",{"aria-labelledby":id},h("span.eyebrow",{id},"Time"),stats,
    h("p.tleft",null,"About ",h("b.num",null,hoursRange(0.8*t.H,1.5*t.H))," left · ready ",
      h("b.num",null,fmtDate(t.lo)+" – "+fmtDate(t.hi))," "+paceTxt,dated?".":[" · exam about ",h("b.num",{key:"x"},fmtDate(t.exam))]),
    t.note?h("p.note",null,"Note: "+t.note+"."):null,
    m.course?h(CourseStrip,{c:m.course}):null,
    bl?h("p",{className:"tbook "+(bl.tone==="ok"?"ontrack":"behind")},h(Icon,{d:bl.tone==="ok"?ICON.check:ICON.clock,size:18})," "+bl.text):null,
    dated?null:h("div.whatif",null,h("span.wlab",null,"If you study more"),
      t.whatIf.map(w=>h("span",{key:w.mins},w.mins+" min a day → exam about ",h("b.num",null,fmtDate(w.exam))))),
    h("details.how",null,h("summary",null,"How is this worked out?"),
      h("p.note",null,"Answers still needed (chapters below 40 of your own, "+m.open.length+" open mistakes × 3"+
        (m.checks.length?", "+m.checks.length+" old SIDA mistakes × 1":"")+") × your "+Math.round(m.secs)+" s per answer, plus "+
        t.mocksNeeded+" mocks and about "+fmtHours(t.gapH)+" to bring expected errors to 2.5. Shown as 0.8× to 1.5×. "+
        "The exam date adds a "+t.buffer+"-day booking buffer.")));
}

// the road to a set exam date: three stages with their dates, the current one marked, and what is practical
function CourseStrip({c}){
  const cur=c.stages.findIndex(s=>s.id===c.stage);
  return h("div.course",null,
    h("ol.cstages",{"aria-label":"Your plan to the exam date"},c.stages.map((s,i)=>h("li",{key:s.id,className:i<cur?"done":i===cur?"now":"next","aria-current":i===cur?"step":undefined},
      h("b",null,s.label),h("span.cdates",null,fmtDate(s.from)+" – "+fmtDate(s.to)),h("span.cwhat",null,s.what)))),
    h("p",{className:"cpract "+(c.fits?"ok":"tight")},c.practical));
}
