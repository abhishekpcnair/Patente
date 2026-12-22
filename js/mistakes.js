"use strict";
/* ---- Mistakes ---- */
const riskDots=r=>r>0.5?3:r>0.25?2:r>0?1:0;
const vtSafe=t=>String(t).toLowerCase().replace(/[^a-z0-9-]/g,"-");
function MistakeGroup({g,B,m,by,isOpen,toggle,quizOf,openRev,row}){
  const ever=useRef(false);if(isOpen)ever.current=true;
  const nOpen=g.items.filter(it=>!it.closed&&!it.check).length,nCheck=g.items.filter(it=>it.check).length;
  const op=g.items.filter(it=>!it.closed),mean=op.length?op.reduce((a,it)=>a+it.risk,0)/op.length:0,dots=riskDots(mean);
  const id="mg-"+String(g.key).replace(/[^a-z0-9]/gi,"-");
  return h("div",{className:"mgroup2 vrow"+(isOpen?" open":""),style:{"--vtn":"mg-"+vtSafe(by+"-"+g.key)}},
    h("button.mghead",{type:"button","aria-expanded":String(isOpen),"aria-controls":id,onClick:toggle},
      h("span.mgchev.chev",{"aria-hidden":"true"},h(Icon,{d:ICON["chevron-right"],size:18})),
      h("span.mgname",null,h("b",null,g.name),h("span.mgsub",null,nOpen+" open · "+(nCheck?nCheck+" SIDA to check · ":"")+g.items.length+" in all")),
      h("span.riskmeter",{role:"img","aria-label":"risk "+dots+" of 3"},[0,1,2].map(i=>h("i",{key:i,className:i<dots?"on":""})))),
    h("div",{id,className:"fold"+(isOpen?" open":""),inert:isOpen?undefined:""},h("div",null,ever.current?h("div.mgbody",null,
      h("div.mgacts",null,h("button.btn.text",{type:"button",onClick:()=>quizOf(op.length?op:g.items,g.name)},"Quiz these"),
        by==="chapter"&&g.key>=0?h("button.btn.text",{type:"button",onClick:()=>openRev({kind:"errors",ch:g.key,subs:[],name:g.name})},"Revise this chapter"):null),
      Object.keys(g.subs).sort((a,b)=>g.subs[b].reduce((x,it)=>x+it.risk,0)-g.subs[a].reduce((x,it)=>x+it.risk,0)).map(sk=>
        h("div",{key:sk},by==="chapter"&&g.key>=0?h("div.subhead",null,+sk>=0?B.chapters[g.key].subs[sk]:"Subtopic not known"):null,
          g.subs[sk].slice().sort((a,b)=>(a.closed-b.closed)||b.risk-a.risk).map(it=>row(it,g.key,isOpen))))):null)));
}
function Mistakes({B,m,start,openRev,saveCard,say,prefs,savePrefs}){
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
  items.forEach(it=>{
    if(by==="chapter"){const ck=it.ch>=0?it.ch:-1,sk=it.sub>=0?it.sub:-1;
      const g=groups[ck]||(groups[ck]={key:ck,name:ck>=0?B.chapters[ck].name:"Not linked to the list yet",w:ck>=0?B.quota[ck]:1,subs:{},items:[]});
      g.items.push(it);(g.subs[sk]||(g.subs[sk]=[])).push(it);}
    else{const ts=it.tags.length?it.tags:["?"];ts.forEach(t=>{const g=groups[t]||(groups[t]={key:t,name:t==="?"?"Not tagged":t+" · "+TAG_DESC[t],w:1,subs:{},items:[]});g.items.push(it);(g.subs[-1]||(g.subs[-1]=[])).push(it);});}
  });
  const list=Object.values(groups).map(g=>Object.assign(g,{score:g.w*g.items.reduce((a,it)=>a+(it.closed?0:it.risk),0)})).sort((a,b)=>b.score-a.score);
  const tagCount={};m.M.items.forEach(it=>(it.tags.length?it.tags:["?"]).forEach(t=>{tagCount[t]=(tagCount[t]||0)+1;}));
  const mk=marksPref(m.prefs)!=="off";
  const due=m.open.filter(it=>it.due<=m.today),nDue=due.length;
  const fo=useMemo(()=>recentFocus(B,m),[m]);   // eslint-disable-line
  const filtered=!!tag||!showClosed;
  const vtSeen=new Set();
  const vtName=(gk,id)=>{if(vtSeen.size>=40)return null;const n=vtSafe("row-"+gk+"-"+id);if(vtSeen.has(n))return null;vtSeen.add(n);return n;};
  const lv=fn=>vt(fn,{list:1});
  const row=(it,gk,open)=>{const q=it.qi>=0?B.q[it.qi]:null,c=it.cards&&it.cards[0];
    const pick=!q&&c&&c.cand&&c.cand.length;
    const rc=it.closed?"var(--line-2)":it.risk>0.5?"var(--rosso)":it.risk>0.25?"var(--giallo)":"var(--verde)";
    return h(StatementRow,{key:(q?q[5]:c.id),q,card:q?null:c,marks:mk,cls:it.closed?"closed":"",vtn:open?vtName(gk,q?q[5]:c.id):null,
      sub:["it is ",h("b",{key:"b"},q?vf(q[2]):vf(c.answer))," · "+it.source+" · wrong "+it.times+"×"+(it.tags.length?" · "+it.tags.join(","):"")+
        " · "+(it.closed?"closed":it.check?"to check once":it.streak?it.streak+" right since":"open")+(it.closed||it.check?"":" · next "+(it.due<=m.today?"today":fmtDate(it.due)))],
      right:h("span.risk2",{role:"img","aria-label":it.closed?"closed":"risk "+(it.risk>0.5?"high":it.risk>0.25?"medium":"low"),style:{background:rc}})},
      pick?h("div.picker",null,h("span.sub",null,"Which question in the list is this?"),
        c.cand.map(k=>{const i=B.byQid[k];return i===undefined?null:h("button.mini",{key:k,type:"button",onClick:()=>{saveCard(Object.assign({},c,{qid:k,ch:B.q[i][0],sub:B.q[i][4],link:"picked"}));say("Linked");}},
          (B.q[i][3]?"[fig. "+B.q[i][3]+"] ":"")+B.q[i][1].slice(0,60)+"…");})):null);};
  const tags=["K","C","L","R","D","?"].filter(t=>tagCount[t]);
  return h("div.mistakes",null,
    h("section.card.mband",null,
      h("div.mbtext",null,h("h2",null,nDue?nDue+" due today":"Nothing due today"),
        h("p.mbmeta",null,m.open.length+" open · "+m.M.items.length+" ever · "+m.M.items.filter(it=>it.closed).length+" closed"+(m.checks.length?" · "+m.checks.length+" old SIDA ones to check":"")),
        h("p.mbmeta",null,"They come back after 1, 3, 7, 14 days.")),
      h("div.mbacts",null,
        nDue?h("button.btn.big",{type:"button","data-primary":"",onClick:()=>quizOf(due,"Mistakes due today")},"Quiz the "+Math.min(30,nDue)+" due",h("kbd",null,"Enter")):null,
        h("button",{type:"button",className:nDue?"btn ghost":"btn big","data-primary":nDue?undefined:"",onClick:()=>quizOf(m.open.length?m.open:m.M.items,"Your riskiest mistakes")},"Quiz the riskiest 30",nDue?null:h("kbd",null,"Enter")))),
    fo.groups.length?h("section.sect",null,h("h2",null,"Focus areas · from "+fo.from),
      h(FocusAreas,{B,m,groups:fo.groups,onStart:start,onRevise:openRev,primary:false,unit:fo.from.indexOf("errors")>-1?"error":"open mistake"})):null,
    h(WordsSection,{B,m,prefs,savePrefs,start,say}),
    h("div.mlayout",null,
      h("aside.mfilters",{"aria-label":"Filters"},
        h("span.eyebrow.fhead2",null,"Filters"),
        h("div.fgroup",null,h("span.flab",null,"Group by"),h(Segmented,{label:"Group by",options:[["chapter","Chapter"],["tag","How I miss"]],value:by,onChange:v=>lv(()=>setBy(v))})),
        h("label.check",null,h("input",{type:"checkbox",checked:!showClosed,onChange:e=>{const v=!e.target.checked;lv(()=>setShowClosed(v));}}),"Open only"),
        tags.length?h("div.fgroup.ftags",{role:"group","aria-label":"How I miss"},h("span.flab",null,"How I miss"),
          tags.map(t=>h("button.chip",{key:t,type:"button","aria-pressed":String(tag===t),title:TAG_DESC[t]||"not tagged",onClick:()=>lv(()=>setTag(tag===t?null:t))},
            t==="?"?"not tagged":t+" · "+TAG_SHORT[t],h("span.n",null,tagCount[t])))):null),
      h("div.mlist",null,
        list.length?list.map(g=>h(MistakeGroup,{key:g.key,g,B,m,by,isOpen:!!open[g.key],toggle:()=>setOpen(o=>Object.assign({},o,{[g.key]:!o[g.key]})),quizOf,openRev,row})):
          filtered?h(EmptyState,{title:"Nothing matches this filter",action:{label:"Clear filters",ghost:true,run:()=>lv(()=>{setTag(null);setShowClosed(true);})}}):
          h(EmptyState,{title:"No mistakes here",text:"Errors from practice, mocks and the deck land here."}))));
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
