"use strict";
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
