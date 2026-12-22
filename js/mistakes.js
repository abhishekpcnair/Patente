"use strict";
/* ---- Mistakes ---- */
const riskDots=r=>r>0.5?3:r>0.25?2:r>0?1:0;
const RISK_WORD=["no","low","medium","high"];
const riskWord=r=>r>0.5?"high":r>0.25?"medium":"low";
// risk as three bars of rising height plus a visible word, so it never rests on colour alone
const RiskBars=({n})=>h("span.rbars",{"data-n":n},h("span.rbi",{"aria-hidden":"true"},[0,1,2].map(i=>h("i",{key:i,className:i<n?"on":""}))),h("span.rbl",null,RISK_WORD[n]+" risk"));
// the day walk starts with a cold mock: until it is taken, re-asking old misses here is revision before the mock
const goToday=()=>{const t=document.getElementById("tab-today");if(t)t.click();};
const vtSafe=t=>String(t).toLowerCase().replace(/[^a-z0-9-]/g,"-");
function MistakeGroup({g,B,m,by,isOpen,toggle,quizOf,openRev,row,locked}){
  const ever=useRef(false);if(isOpen)ever.current=true;
  const nOpen=g.items.filter(it=>!it.closed&&!it.check).length,nCheck=g.items.filter(it=>it.check).length;
  const op=g.items.filter(it=>!it.closed),dots=op.length?(g.rel>0.66?3:g.rel>0.33?2:1):0;   // share of the riskiest chapter's open risk
  const id="mg-"+String(g.key).replace(/[^a-z0-9]/gi,"-");
  return h("div",{className:"mgroup2 vrow"+(isOpen?" open":""),style:{"--vtn":"mg-"+vtSafe(by+"-"+g.key)}},
    h("button.mghead",{type:"button","aria-expanded":String(isOpen),"aria-controls":id,onClick:toggle},
      h("span.mgchev.chev",{"aria-hidden":"true"},h(Icon,{d:ICON["chevron-right"],size:18})),
      h("span.mgname",null,h("b",null,g.name),h("span.mgsub",null,nOpen+" open · "+(nCheck?nCheck+" SIDA to check · ":"")+g.items.length+" in all")),
      h(RiskBars,{n:dots})),
    h("div",{id,className:"fold"+(isOpen?" open":""),inert:isOpen?undefined:""},h("div",null,ever.current?h("div.mgbody",null,
      locked?h("p.note.mglock",null,"Quizzing opens after today's mock."):h("div.mgacts",null,h("button.btn.text",{type:"button",onClick:()=>quizOf(op.length?op:g.items,g.name)},"Quiz these"),
        by==="chapter"&&g.key>=0?h("button.btn.text",{type:"button",onClick:()=>openRev({kind:"errors",ch:g.key,subs:[],name:g.name})},"Revise this chapter"):null),
      Object.keys(g.subs).sort((a,b)=>g.subs[b].reduce((x,it)=>x+it.risk,0)-g.subs[a].reduce((x,it)=>x+it.risk,0)).map(sk=>
        h("div",{key:sk},by==="chapter"&&g.key>=0?h("div.subhead",null,+sk>=0?B.chapters[g.key].subs[sk]:"Subtopic not known"):null,
          g.subs[sk].slice().sort((a,b)=>(a.closed-b.closed)||b.risk-a.risk).map(it=>row(it,g.key,isOpen))))):null)));
}
/* ---- the Old SIDA queue: the order old SIDA errors come into practice, grouped and numbered ---- */
const SIDA_GROUPS=[["always","Always wrong"],["mock","Missed in September mocks"],["topic","Topic sheets (latest first)"]];
const sidaGroup=it=>it.always?"always":it.origin==="mock"?"mock":"topic";
const sidaNeeds=it=>it.always?"needs 2 right on different days":"right once closes it";
function SidaQueue({B,m,queue,start,say,locked}){
  const [lim,setLim]=useState({});   // rows shown per group: 10, then 30 more per tap
  const mk=marksPref(m.prefs)!=="off";
  if(!queue.length)return h(EmptyState,{tone:"ok",title:"Old SIDA queue cleared",text:"Every old SIDA mistake has been checked again."});
  const run=()=>{const its=queue.slice(0,10).map(it=>({qi:it.qi,mode:"r",why:SIDA_WHY(it)}));
    if(!its.length){say("Nothing to quiz here",true);return;}
    start({title:"Old SIDA mistakes",mode:"r",blocks:[{id:"sida",label:"Old SIDA mistakes",mode:"r",items:its}]});};
  let n=0;   // groups are contiguous in queue order, so a row's number is its place in the queue
  const parts=SIDA_GROUPS.map(([k,name])=>{const its=queue.filter(it=>sidaGroup(it)===k),first=n+1;n+=its.length;
    if(!its.length)return null;
    const l=lim[k]||10,shown=its.slice(0,l),left=its.length-shown.length;
    return h("section.sqgroup",{key:k,"aria-label":name},
      h("h3.sqhead",null,name,h("span.num",null," · "+its.length)),
      h("ol.sidaq",{start:first,style:{counterReset:"sq "+(first-1)}},shown.map(it=>{const q=B.q[it.qi];
        return h("li",{key:q[5]},h(StatementRow,{q,marks:mk,sub:[h("b",{key:"w"},SIDA_WHY(it))," · "+sidaNeeds(it)]}));})),
      left>0?h("button.btn.text.sqmore",{type:"button",onClick:()=>setLim(o=>Object.assign({},o,{[k]:l+30}))},"Show "+Math.min(30,left)+" more · "+left+" left"):null);});
  return h("div.sidapanel",null,
    h("div.mphead",null,
      h("div",null,h("h2",null,queue.length+" old SIDA mistake"+(queue.length>1?"s":"")+" to check"),
        h("p.note",null,Math.min(10,queue.length)+" of these come into every practice, in this order."+(locked?" They open after today's mock.":""))),
      locked?null:h("button.btn.ghost",{type:"button",onClick:run},"Do the next "+Math.min(10,queue.length)+" now")),
    parts);
}
function Mistakes({B,m,start,openRev,saveCard,say,prefs,savePrefs}){
  const [show,setShow]=useState("due");
  const [allOpen,setAllOpen]=useState(false);
  const [dueAll,setDueAll]=useState(false);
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
  if(allOpen)items.forEach(it=>{
    if(by==="chapter"){const ck=it.ch>=0?it.ch:-1,sk=it.sub>=0?it.sub:-1;
      const g=groups[ck]||(groups[ck]={key:ck,name:ck>=0?B.chapters[ck].name:"Not linked to the list yet",w:ck>=0?B.quota[ck]:1,subs:{},items:[]});
      g.items.push(it);(g.subs[sk]||(g.subs[sk]=[])).push(it);}
    else{const ts=it.tags.length?it.tags:["?"];ts.forEach(t=>{const g=groups[t]||(groups[t]={key:t,name:t==="?"?"Not tagged":t+" · "+TAG_DESC[t],w:1,subs:{},items:[]});g.items.push(it);(g.subs[-1]||(g.subs[-1]=[])).push(it);});}
  });
  const list=Object.values(groups).map(g=>Object.assign(g,{orisk:g.items.reduce((a,it)=>a+(it.closed?0:it.risk),0)})).map(g=>Object.assign(g,{score:g.w*g.orisk})).sort((a,b)=>b.score-a.score);
  const maxRisk=list.reduce((a,g)=>Math.max(a,g.orisk),0);list.forEach(g=>{g.rel=maxRisk?g.orisk/maxRisk:0;});
  const tagCount={};m.M.items.forEach(it=>(it.tags.length?it.tags:["?"]).forEach(t=>{tagCount[t]=(tagCount[t]||0)+1;}));
  const mk=marksPref(m.prefs)!=="off";
  const due=m.open.filter(it=>it.due<=m.today).sort((a,b)=>b.risk-a.risk),nDue=due.length;
  const queue=useMemo(()=>sidaQueue(B,m),[B,m]);
  const locked=useMemo(()=>{try{return guideCtx(B,m,todayPlan(B,m)).stage==="mock";}catch(e){return false;}},[B,m]);
  const nWords=Object.keys((prefs&&prefs.words)||{}).length;
  const fo=useMemo(()=>recentFocus(B,m),[m]);   // eslint-disable-line
  const filtered=!!tag||!showClosed;
  const vtSeen=new Set();
  const vtName=(gk,id)=>{if(vtSeen.size>=40)return null;const n=vtSafe("row-"+gk+"-"+id);if(vtSeen.has(n))return null;vtSeen.add(n);return n;};
  const lv=fn=>vt(fn,{list:1});
  const row=(it,gk,open)=>{const q=it.qi>=0?B.q[it.qi]:null,c=it.cards&&it.cards[0];
    const pick=!q&&c&&c.cand&&c.cand.length;
    const rc=it.closed?"var(--line-2)":it.risk>0.5?"var(--rosso)":it.risk>0.25?"var(--giallo)":"var(--verde)";
    const state=it.closed?" · closed":it.check?" · to check once":it.streak?" · "+it.streak+" right since":"";
    const when=it.closed||it.check?"":it.due<=m.today?" · due today":" · next "+fmtDate(it.due);
    return h(StatementRow,{key:(q?q[5]:c.id),q,card:q?null:c,marks:mk,cls:it.closed?"closed":"",vtn:open?vtName(gk,q?q[5]:c.id):null,
      sub:["it is ",h("b",{key:"b"},q?vf(q[2]):vf(c.answer))," · "+it.source+" · wrong "+it.times+"×"+(it.tags.length?" · "+it.tags.map(t=>TAG_SHORT[t]||t).join(", "):"")+state+when+
        (it.closed?"":" · "),it.closed?null:h("span.rword",{key:"r","data-r":riskWord(it.risk)},riskWord(it.risk)+" risk")],
      right:h("span.risk2",{"aria-hidden":"true",style:{background:rc}})},
      pick?h("div.picker",null,h("span.sub",null,"Which question in the list is this?"),
        c.cand.map(k=>{const i=B.byQid[k];return i===undefined?null:h("button.mini",{key:k,type:"button",onClick:()=>{saveCard(Object.assign({},c,{qid:k,ch:B.q[i][0],sub:B.q[i][4],link:"picked"}));say("Linked");}},
          (B.q[i][3]?"[fig. "+B.q[i][3]+"] ":"")+B.q[i][1].slice(0,60)+"…");})):null);};
  const tags=["K","C","L","R","D","?"].filter(t=>tagCount[t]);
  // the next re-asks after today: "5 tomorrow" or "3 on 28 Dec"
  const nextDue=()=>{const later=m.open.filter(it=>it.due>m.today);if(!later.length)return null;
    const d=later.reduce((a,it)=>it.due<a?it.due:a,later[0].due),k=later.filter(it=>it.due===d).length;
    const tmr=lday(new Date(m.today+"T12:00:00").getTime()+864e5);
    return "Next re-asks: "+k+(d===tmr?" tomorrow.":" on "+fmtDate(d)+".");};
  const panelId="mpanel-"+show;
  const mockBtn=()=>h("button.btn.big",{type:"button","data-primary":"",onClick:goToday},"Go to today's mock",h("kbd",null,"Enter"));
  const nMore=Math.min(30,nDue)-10;
  const duePanel=()=>nDue?h("div.duepanel",null,
      h("div.mphead",null,
        h("div",null,h("h2",null,nDue>30?nDue+" due · 30 riskiest first":nDue+" due today"),
          h("p.note",null,locked?"Opens after today's mock. Take the mock cold first.":
            (nDue>30?"The 30 riskiest come first; the rest stay due for the next quiz. ":"")+"Each comes with one similar question, so you learn the rule.")),
        locked?mockBtn():h("button.btn.big",{type:"button","data-primary":"",onClick:()=>quizOf(due,"Mistakes due today")},nDue>30?"Quiz 30 of "+nDue:"Quiz the "+nDue+" due",h("kbd",null,"Enter"))),
      h("div.card.duelist",null,due.slice(0,dueAll?30:10).map(it=>row(it,"due",false))),
      nMore>0?h("button.btn.text.sqmore",{type:"button","aria-expanded":String(dueAll),onClick:()=>setDueAll(a=>!a)},dueAll?"Show fewer":"Show "+nMore+" more"):null):
    h("div.duepanel",null,
      h(EmptyState,{tone:"ok",title:"Nothing due today",text:nextDue()||"No re-asks waiting."}),
      locked?h("div.mphead.after",null,h("p.note",null,"Extra quizzes open after today's mock."),mockBtn()):
      m.open.length?h("div.mphead.after",null,h("p.note",null,"Want more? Your riskiest open mistakes, with a similar question each."),
        h("button.btn.big",{type:"button","data-primary":"",onClick:()=>quizOf(m.open,"Your riskiest mistakes")},"Quiz the riskiest "+Math.min(30,m.open.length),h("kbd",null,"Enter"))):null);
  return h("div.mistakes",null,
    h("section.card.mband",null,
      h("div.mbtext",null,h("h2",null,m.open.length+" open mistake"+(m.open.length===1?"":"s")),
        h("p.mbmeta",null,m.M.items.length+" ever · "+m.M.items.filter(it=>it.closed).length+" closed"+(m.checks.length?" · "+m.checks.length+" old SIDA ones to check":"")),
        h("p.mbmeta",null,"They come back after 1, 3, 7, 14 days."))),
    h("div.mshow",null,h(Segmented,{label:"Show",value:show,onChange:v=>lv(()=>setShow(v)),
      options:[["due","Due",nDue],["sida","Old SIDA",queue.length],["words","Your words",nWords]].map(([k,t,n])=>[k,h("span.segl",null,h("span.segt",null,t),h("span.segn.num",null," "+n))])})),
    h("div.mpanel",{id:panelId,role:"region","aria-label":show==="due"?"Due today":show==="sida"?"Old SIDA queue":"Your words"},
      show==="due"?duePanel():
      show==="sida"?h(SidaQueue,{B,m,queue,start,say,locked}):
      h(WordsSection,{B,m,prefs,savePrefs,start,say})),
    h("details.mall",{open:allOpen,onToggle:e=>setAllOpen(e.currentTarget.open)},
      h("summary",null,h("span.mallt",null,"All mistakes by chapter"),h("span.mallc.num",null,m.M.items.length+" in all"),h(Chev)),
      allOpen?h("div.mallbody",null,
        fo.groups.length&&!locked?h("section.sect",null,h("h2",null,"Focus areas · from "+fo.from),
          h(FocusAreas,{B,m,groups:fo.groups,onStart:start,onRevise:openRev,primary:false,unit:fo.from.indexOf("errors")>-1?"error":"open mistake"})):null,
        h("div.mlayout",null,
          h("aside.mfilters",{"aria-label":"Filters"},
            h("span.eyebrow.fhead2",null,"Filters"),
            h("div.fgroup",null,h("span.flab",null,"Group by"),h(Segmented,{label:"Group by",options:[["chapter","Chapter"],["tag","How I miss"]],value:by,onChange:v=>lv(()=>setBy(v))})),
            h("label.check",null,h("input",{type:"checkbox",checked:!showClosed,onChange:e=>{const v=!e.target.checked;lv(()=>setShowClosed(v));}}),"Open only"),
            tags.length?h("div.fgroup.ftags",{role:"group","aria-label":"How I miss"},h("span.flab",null,"How I miss"),
              tags.map(t=>h("button.chip",{key:t,type:"button","aria-pressed":String(tag===t),title:TAG_DESC[t]||"not tagged",onClick:()=>lv(()=>setTag(tag===t?null:t))},
                t==="?"?"not tagged":t+" · "+TAG_SHORT[t],h("span.n",null,tagCount[t])))):null),
          h("div.mlist",null,
            list.length?list.map(g=>h(MistakeGroup,{key:g.key,g,B,m,by,isOpen:!!open[g.key],toggle:()=>setOpen(o=>Object.assign({},o,{[g.key]:!o[g.key]})),quizOf,openRev,row,locked})):
              filtered?h(EmptyState,{title:"Nothing matches this filter",action:{label:"Clear filters",ghost:true,run:()=>lv(()=>{setTag(null);setShowClosed(true);})}}):
              h(EmptyState,{title:"No mistakes here",text:"Errors from practice, mocks and the deck land here."})))):null));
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
