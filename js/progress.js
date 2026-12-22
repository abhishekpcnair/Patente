"use strict";
/* ---- Progress (coach part) ---- */
const CH_NEED=40;      // own answers before a chapter gets its own level (model.js chapterRates)
const CALIB_MIN=500;   // own answers before the calibration check is shown (EVALUATION-MODEL, stage 1)

/* errors per app mock, oldest first (last 12); mocks (or tests, as readiness.js passes it): m.ready.mocks, already timed, fresh, no English */
function MockChart({mocks,tests}){
  const ts=(mocks||tests||[]).slice(-12);
  if(!ts.length)return h("p.note",null,"No app mock yet. Each mock you finish shows here as a bar.");
  const W=420,H=184,PL=26,PR=8,PT=14,PB=44,max=Math.max(6,...ts.map(t=>+t.errors||0))+1,iw=W-PL-PR,ih=H-PT-PB;
  const y=v=>PT+ih-(v/max)*ih,step=iw/ts.length,bw=Math.min(28,step*.6);
  const txt=(p,s)=>h("text",Object.assign({style:{fontSize:"var(--fs-min)"},fontFamily:"Archivo,sans-serif"},p),s);
  const mon=t=>t.date?MONTHS[(+t.date.slice(5,7))-1]:"";
  return h("svg.mockchart",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Errors per app mock, oldest first: "+ts.map(t=>(+t.errors||0)+(t.date?" on "+fmtDate(t.date):"")).join(", ")+". Pass is 3 or fewer."},
    h("line",{x1:PL,y1:y(0),x2:W-PR,y2:y(0),stroke:"var(--line-2)"}),
    h("line",{x1:PL,y1:y(3),x2:W-PR,y2:y(3),stroke:"var(--blu)",strokeWidth:1.5,strokeDasharray:"5 4"}),
    txt({x:PL-6,y:y(3)+5,textAnchor:"end",fill:"var(--blu)",fontWeight:600},"3"),
    ts.map((t,i)=>{const e=+t.errors||0,cx=PL+step*i+step/2,hh=Math.max(2,(e/max)*ih),col=e<=3?"var(--verde)":"var(--rosso)";
      const newMon=t.date&&(i===0||mon(ts[i-1])!==mon(t));
      return h("g",{key:t.id||i},
        h("rect",{x:cx-bw/2,y:PT+ih-hh,width:bw,height:hh,rx:2,fill:col}),
        txt({x:cx,y:PT+ih-hh-5,textAnchor:"middle",fill:"var(--ink)",fontWeight:700},e),
        // date under the axis: day number, month name under the first bar of each month, so it does not read as a count
        txt({x:cx,y:H-24,textAnchor:"middle",fill:"var(--ink-3)"},t.date?String(+t.date.slice(8)):"#"+(i+1)),
        newMon?txt({x:cx,y:H-6,textAnchor:"middle",fill:"var(--ink-3)"},mon(t)):null);}));
}

/* the chapter table: own answers against the 40 a level needs; SIDA answers only as a second column */
function chapterRows(B,m){
  const R=m.R;
  return B.chapters.map((c,i)=>({i,name:c.name,raw:R.rawC[i]||0,p:R.pc[i],sn:(R.sidaN&&R.sidaN[i])||0,sw:(R.sidaW&&R.sidaW[i])||0}))
    // chapters with a level first, weakest on top; then the rest, fewest answers first
    .sort((a,b)=>((b.raw>=CH_NEED)-(a.raw>=CH_NEED))||(a.raw>=CH_NEED?b.p-a.p:a.raw-b.raw)||a.i-b.i);
}
/* wrong: false while no chapter has a level yet, so a column of "—" is not shown */
function ChapterTable({rows,cap,wrong}){
  return h("table",{className:"chtable pchtable"+(wrong?"":" nowrong")},
    cap?h("caption.sr-only",null,cap):null,
    h("thead",null,h("tr",null,h("th",{scope:"col"},"Chapter"),h("th",{scope:"col"},"Answers"),wrong?h("th",{scope:"col"},"Wrong"):null,h("th.psida",{scope:"col"},"On SIDA"))),
    h("tbody",null,rows.map(c=>{const has=c.raw>=CH_NEED,sida=c.sn?pct(c.sw/c.sn)+" of "+c.sn:"—";
      return h("tr",{key:c.i},
        h("th.pchname",{scope:"row"},c.name,h("span.psidasub",null,c.sn?"SIDA "+pct(c.sw/c.sn)+" wrong of "+c.sn:"No SIDA answers")),
        h("td.num.pans",null,h("span.pansn",null,has?String(c.raw):c.raw+" of "+CH_NEED,has?h("span.sr-only",null," (enough for a level)"):null),
          h("span.minibar",{"aria-hidden":"true"},h(Fill,{k:"bar:chans:"+c.i,v:Math.min(1,c.raw/CH_NEED),bg:has?"var(--verde)":"var(--blu)"}))),
        wrong?h("td.num.pwrong",null,has?h("span",{style:{color:tone(c.p)}},pct(c.p)):h("span.pneed",{title:"Own level after "+CH_NEED+" answers"},"—",h("span.sr-only",null,"no level until "+CH_NEED+" answers"))):null,
        h("td.num.psida",null,sida));})));
}

/* true under the given width; follows resizes */
function useProgNarrow(q){
  const mq=()=>!!(window.matchMedia&&window.matchMedia(q).matches);
  const [n,setN]=useState(mq);
  useEffect(()=>{if(!window.matchMedia)return;const l=window.matchMedia(q),f=()=>setN(l.matches);
    f();l.addEventListener?l.addEventListener("change",f):l.addListener(f);
    return()=>{l.removeEventListener?l.removeEventListener("change",f):l.removeListener(f);};},[q]);
  return n;
}

/* does the risk the model gave an answer match how often you were wrong? from own answers that logged it */
function calibrationBins(m){
  const bins=[[0,0.1],[0.1,0.2],[0.2,0.35],[0.35,1.01]].map(([a,b])=>({a,b,n:0,p:0,w:0}));
  for(const e of m.evAll||m.ev||[]){if(e[4]==="sd"||typeof e[6]!=="number")continue;
    const x=bins.find(b=>e[6]>=b.a&&e[6]<b.b);if(x){x.n++;x.p+=e[6];x.w+=e[1]?0:1;}}
  return bins;
}
function Calibration({m}){
  const own=m.R.raw||0;
  if(own<CALIB_MIN)return h("p.note.pcalnote",null,"Calibration appears after "+CALIB_MIN+" answers ("+own+" so far).");
  const bins=calibrationBins(m),n=bins.reduce((a,b)=>a+b.n,0);
  return h("section.card.pcal",{"aria-labelledby":"pcal-h"},h("span.eyebrow",{id:"pcal-h"},"Does the risk match?"),
    n<100?h("p.note",null,"Too few answers with a logged risk yet ("+n+"). This fills in as you practise."):
    h("table.pcaltable",null,
      h("thead",null,h("tr",null,h("th",{scope:"col"},"Risk given"),h("th",{scope:"col"},"Expected wrong"),h("th",{scope:"col"},"Actually wrong"),h("th",{scope:"col"},"Answers"))),
      h("tbody",null,bins.filter(b=>b.n).map(b=>h("tr",{key:b.a},
        h("th",{scope:"row"},pct(b.a)+"–"+pct(Math.min(1,b.b))),h("td.num",null,pct(b.p/b.n)),h("td.num",null,pct(b.w/b.n)),h("td.num",null,b.n))))));
}

function CoachProgress({B,m,openSettings,openMile}){
  const cm=currentMile(m.miles);
  const [sel,setSel]=useState(cm?cm.id:"M5");
  const phone=useProgNarrow("(max-width:719px)");
  const sx=m.miles.find(x=>x.id===sel)||m.miles[0];
  const rows=chapterRows(B,m),half=Math.ceil(rows.length/2);
  const enough=rows.filter(c=>c.raw>=CH_NEED).length,wrong=enough>0;
  const FOLD=5;
  const takes=(x,lab)=>h("button.btn.text.ptakes",{type:"button",onClick:e=>openMile(x.id,e.currentTarget)},lab,h(Icon,{d:ICON["chevron-right"],size:16}));
  const chapters=phone?
    [h(ChapterTable,{key:"a",rows:rows.slice(0,FOLD),wrong,cap:"Chapters, first "+FOLD}),
     rows.length>FOLD?h("details.pchfold",{key:"b"},h("summary",null,"All "+rows.length+" chapters"),
       h(ChapterTable,{rows:rows.slice(FOLD),wrong,cap:"Chapters, the rest"})):null]:
    [h(ChapterTable,{key:"a",rows:rows.slice(0,half),wrong,cap:"Chapters, part 1"}),h(ChapterTable,{key:"b",rows:rows.slice(half),wrong,cap:"Chapters, part 2"})];
  return h("div.progress.p3",null,
    // the full ReadinessCard carries the app mock chart itself (beside it from 1100 px); on a phone the compact one
    h("div.ptop.one",null,h(ReadinessCard,{B,m,variant:phone?"compact":"full"})),
    h("div.ptimew",null,h(TimeCard,{m})),
    h("section.card.pmiles",{"aria-labelledby":"pm-h"},h("span.eyebrow",{id:"pm-h"},"Milestones"),
      h(Milestones,{miles:m.miles,sel,onSel:setSel}),
      h(MileBar,{x:sx,k:"sel:"}),
      h("div.ptakesw",null,takes(sx,"What "+sx.id+" takes, with your numbers")),
      h("div.mphone",null,m.miles.map(x=>h("div.pmrow",{key:x.id},h(MileBar,{x,k:"ph:"}),takes(x,h("span",null,"What it takes",h("span.sr-only",null," for "+x.id+" "+x.name))))))),
    h("section.card.pchap",{"aria-labelledby":"pc-h"},
      h("div.pchead",null,h("span.eyebrow",{id:"pc-h"},wrong?"Chapters · weakest first":"Chapters · fewest answers first"),
        h("span.pchcount.num",null,enough+" of "+rows.length+" chapters have "+CH_NEED+" answers")),
      h("p.note.pchnote",null,"A chapter gets its own level after "+CH_NEED+" answers here. Until then it uses your overall rate. SIDA answers are shown for reference only."),
      h("div.chtables",null,chapters)),
    h("div.pcalw",null,h(Calibration,{m})),
    h("div.psettings",null,h("button.btn.ghost",{type:"button",onClick:openSettings},h(Icon,{d:ICON.gear}),"Settings")));
}
