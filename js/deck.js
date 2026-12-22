"use strict";
/* ============ Fix: blocked cards get their answer, figure and sign name here ============ */
function Fix({visible,cards,saveCard,say}){
  const blocked=cards.filter(c=>c.answer==="?");
  const [picked,setPicked]=useState(null);
  const target=blocked.find(c=>c.id===picked&&!c.img)||blocked.find(c=>!c.img)||null;
  useEffect(()=>{
    if(!visible)return;
    const onPaste=e=>{const f=imageFromPaste(e);if(!f||!target)return;e.preventDefault();
      shrink(f).then(d=>{if(!d){say("Image too large — crop it tighter",true);return;}saveCard(Object.assign({},target,{img:d}));say("Figure attached to "+target.id);});};
    document.addEventListener("paste",onPaste);return()=>document.removeEventListener("paste",onPaste);
  });
  const byTopic={};blocked.forEach(c=>{byTopic[c.topic]=(byTopic[c.topic]||0)+1;});
  return h("section",{hidden:!visible,role:"tabpanel"},
    blocked.length?[
      h("p.hint",{key:"i",style:{marginTop:0}},h("b",null,blocked.length+" cards can't be drilled yet")," because their correct answer isn't set — "+
        Object.entries(byTopic).sort((a,b)=>b[1]-a[1]).map(([t,n])=>n+" "+t).join(", ")+". "+
        "For each one: look at the figure (attach a screenshot, or name the sign), then press VERO or FALSO. It joins the drill immediately. "+
        "Paste a screenshot anywhere and it lands on the highlighted card."),
      ...blocked.map(c=>h(FixRow,{key:c.id,c,active:target&&target.id===c.id,onPick:()=>setPicked(c.id),saveCard,say}))
    ]:h("div.empty",null,h("strong",null,"Nothing blocked"),h("p",null,"Every card in the deck has its answer set. New cards from the Add tab land here if you leave the answer on —.")));
}
function FixRow({c,active,onPick,saveCard,say}){
  const [name,setName]=useState(c.figure||"");
  useEffect(()=>{setName(c.figure||"");},[c.figure]);
  const [drop,setDrop]=useState(false);
  const fileRef=useRef(null);
  async function attach(f){const d=await shrink(f);if(!d){say("Image too large — crop it tighter",true);return;}saveCard(Object.assign({},c,{img:d}));}
  function setAns(a){
    saveCard(Object.assign({},c,{answer:a,check:"sure",figure:name.trim()||c.figure||""}));
    say(c.id+" unblocked — it's in the drill now");
  }
  return h("div",{className:"fixrow"+(active?" act":"")+(drop?" dropzone":""),onClick:onPick,
      onDragOver:e=>{if(hasFiles(e)){e.preventDefault();setDrop(true);}},onDragLeave:()=>setDrop(false),
      onDrop:e=>{if(hasFiles(e)){e.preventDefault();setDrop(false);attach(e.dataTransfer.files[0]);}}},
    h("div.meta",null,h("span.id",null,c.id),h("span.badge",null,c.topic),
      c.tag&&c.tag!=="?"?h("span.badge.tag",{title:tagFull(c.tag)},tagLabel(c.tag)):null),
    c.img?h("img.fig",{src:c.img,alt:"Figure for "+c.id}):null,
    c.figure?h("div.figname",null,"sign: "+c.figure):null,
    h("p.q",null,c.question),
    c.rule?h("p.rule",{dangerouslySetInnerHTML:{__html:c.rule}}):null,
    h("div.figtools",null,
      h("button.mini",{onClick:e=>{e.stopPropagation();fileRef.current&&fileRef.current.click();}},c.img?"Replace image":"Add image"),
      c.img?h("button.mini",{onClick:e=>{e.stopPropagation();const x=Object.assign({},c);delete x.img;saveCard(x);}},"Remove"):null,
      h("input",{type:"text",value:name,onChange:e=>setName(e.target.value),onClick:e=>e.stopPropagation(),placeholder:"What sign was it? e.g. divieto di sosta"}),
      h("button.mini",{onClick:e=>{e.stopPropagation();saveCard(Object.assign({},c,{figure:name.trim()}));say("Sign name saved");}},"Save name")),
    h("div.answers.small",null,
      h("button.pick-v",{onClick:e=>{e.stopPropagation();setAns("V");}},"The answer is VERO"),
      h("button.pick-f",{onClick:e=>{e.stopPropagation();setAns("F");}},"The answer is FALSO")),
    h("input",{ref:fileRef,type:"file",accept:"image/*",hidden:true,onClick:e=>e.stopPropagation(),
      onChange:e=>{const f=e.target.files&&e.target.files[0];if(f)attach(f);e.target.value="";}}));
}

/* ============ Cards: browse the deck without being quizzed ============ */
const stripTags=s=>String(s||"").replace(/<[^>]+>/g,"");
function statusOf(c){
  if(c.answer==="?")return["blocked","blocked"];
  if(isStale(c))return["due","re-check"];
  if(isClosed(c))return["closed","closed"];
  if(rightToday(c))return["today","right today"];
  if(days(c).length===1)return["due","due today"];
  if(c.seen)return["due","due again"];
  return["fresh","not started"];
}
function Cards({visible,cards,tests,saveCard,deleteCard,say}){
  const [q,setQ]=useState("");
  const [day,setDay]=useState("");
  const [test,setTest]=useState("");
  const [status,setStatus]=useState("");
  const [open,setOpen]=useState(null);
  const [confirmDel,setConfirmDel]=useState(null);
  const testDate=useMemo(()=>{const m={};(tests||[]).forEach(t=>{m[t.id]=t.date;});return m;},[tests]);
  const dayOf=c=>c.added||testDate[c.test]||"";
  useEffect(()=>{if(!confirmDel)return;const id=setTimeout(()=>setConfirmDel(null),4000);return()=>clearTimeout(id);},[confirmDel]);

  const needle=q.trim().toLowerCase();
  const shown=cards.filter(c=>
    (!day||dayOf(c)===day)&&(!test||c.test===test)&&(!status||statusOf(c)[0]===status)&&
    (!needle||[c.id,c.question,c.figure,stripTags(c.rule),c.topic].join(" ").toLowerCase().indexOf(needle)>-1));
  const groups={};shown.forEach(c=>{(groups[dayOf(c)]=groups[dayOf(c)]||[]).push(c);});
  const dayKeys=Object.keys(groups).sort().reverse();
  const allDays=Array.from(new Set(cards.map(dayOf))).sort().reverse();
  const allTests=Array.from(new Set(cards.map(c=>c.test))).sort((a,b)=>{const ta=testDate[a]||"",tb=testDate[b]||"";return tb<ta?-1:tb>ta?1:a<b?1:-1;});

  function setAnswer(c,a){saveCard(Object.assign({},c,{answer:a,check:"sure",correctDays:[],wrong:0}));say(c.id+" set to "+(a==="V"?"VERO":"FALSO")+" — progress on it reset");}

  return h("section",{hidden:!visible,role:"tabpanel"},
    h("div.searchrow",null,
      h("input",{type:"text",value:q,onChange:e=>setQ(e.target.value),placeholder:"Search question, sign, rule or id…"}),
      h("select",{value:day,onChange:e=>setDay(e.target.value),"aria-label":"Day added"},h("option",{value:""},"Any day added"),
        allDays.map(d=>h("option",{key:d||"none",value:d},fmtDay(d)))),
      h("select",{value:test,onChange:e=>setTest(e.target.value),"aria-label":"Test"},h("option",{value:""},"Any test"),
        allTests.map(t=>h("option",{key:t,value:t},t+(testDate[t]?" · "+fmtDay(testDate[t]):"")))),
      h("select",{value:status,onChange:e=>setStatus(e.target.value),"aria-label":"Status"},h("option",{value:""},"Any status"),
        [["closed","closed"],["today","right today"],["due","due"],["fresh","not started"],["blocked","blocked"]].map(([v,l])=>h("option",{key:v,value:v},l)))),
    h("p.note",{style:{marginTop:0}},shown.length+" of "+cards.length+" cards"+(needle||day||test||status?" match":"")+". Tap a card to see its answer, figure and rule."),
    shown.length?dayKeys.map(d=>[
      h("div.cardday",{key:"h"+d},h("span",null,fmtDay(d)+" · added"),h("span",null,groups[d].length+" card"+(groups[d].length===1?"":"s"))),
      ...groups[d].map(c=>{
        const [cls,lab]=statusOf(c),isOpen=open===c.id;
        return h("div",{key:c.id,className:"cardrow"+(isOpen?" open":""),onClick:()=>setOpen(isOpen?null:c.id)},
          h("div.top",null,h("span.id",{style:{fontSize:"var(--fs-min)",fontWeight:600,color:"var(--ink-3)"}},c.id),
            h("span.badge",null,c.topic),
            c.tag&&c.tag!=="?"?h("span.badge.tag",{title:tagFull(c.tag)},tagLabel(c.tag)):null,
            c.img?h("span",{title:"has a figure",style:{fontSize:"var(--fs-min)",color:"var(--ink-3)"}},"▣"):null,
            h("span",{className:"pill "+cls},lab)),
          h("div.qq",null,c.question),
          isOpen?h("div.more",{onClick:e=>e.stopPropagation()},
            c.img?h("img.fig",{src:c.img,alt:"Figure for "+c.id}):null,
            h("div.kv",null,"Answer: ",h("span",{className:"ans "+(c.answer==="V"?"v":c.answer==="F"?"f":"q")},c.answer==="V"?"VERO":c.answer==="F"?"FALSO":"not set"),
              c.check==="verify"?h("span.note",{style:{margin:"0 0 0 8px"}},"(set by Claude — verify)"):null),
            c.figure?h("div.kv",null,"Sign: ",h("b",null,c.figure)):null,
            h("div.kv",null,"From test ",h("b",null,c.test)," · added ",h("b",null,fmtDay(dayOf(c))),
              " · right on ",h("b",null,days(c).length)," day"+(days(c).length===1?"":"s")," · wrong ",h("b",null,c.wrong||0)," time"+((c.wrong||0)===1?"":"s")),
            c.rule?h("p.rule",{dangerouslySetInnerHTML:{__html:c.rule}}):h("p.rule",{style:{color:"var(--ink-3)"}},"No rule written yet."),
            h("div.nav-row",{style:{marginTop:12}},
              c.answer!=="V"?h("button.mini",{onClick:()=>setAnswer(c,"V")},"Answer is VERO"):null,
              c.answer!=="F"?h("button.mini",{onClick:()=>setAnswer(c,"F")},"Answer is FALSO"):null,
              confirmDel===c.id
                ?h("button.mini.danger",{onClick:()=>{deleteCard(c.id);setConfirmDel(null);setOpen(null);say(c.id+" deleted");}},"Really delete "+c.id+"?")
                :h("button.mini",{onClick:()=>setConfirmDel(c.id)},"Delete"))):null);
      })]):h("div.empty",null,h("strong",null,"No cards match"),h("p",null,"Clear the search or filters.")));
}

/* ============ Chapters: score-only log of chapter drills ============ */
const CHAPTERS=["Segnali di pericolo","Segnali di divieto","Segnali di obbligo","Segnali di precedenza","Segnali di indicazione",
  "Pannelli integrativi","Segnaletica orizzontale","Semafori e agenti del traffico","Segnali complementari e temporanei",
  "Norme sulla precedenza","Sorpasso","Velocità e distanza di sicurezza","Sosta e fermata","Uso delle luci","Patenti e documenti",
  "Primo soccorso","Alcol, droghe, stanchezza","Cinture, casco, equipaggiamento","Assicurazione e responsabilità","Inquinamento e ambiente"];
const SIGN_CHAPTERS=new Set(CHAPTERS.slice(0,9));
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,"");
function Chapters({visible,chapters,saveChapter,deleteChapter,say}){
  const [ch,setCh]=useState(CHAPTERS[1]);
  const [custom,setCustom]=useState("");
  const [date,setDate]=useState(today());
  const [total,setTotal]=useState("30");
  const [errors,setErrors]=useState("");
  const [note,setNote]=useState("");
  const [confirmDel,setConfirmDel]=useState(null);
  useEffect(()=>{if(!confirmDel)return;const id=setTimeout(()=>setConfirmDel(null),4000);return()=>clearTimeout(id);},[confirmDel]);
  const name=ch==="__other"?custom.trim():ch;
  const T=parseInt(total,10),E=parseInt(errors,10);
  const canLog=!!name&&!isNaN(T)&&T>0&&!isNaN(E)&&E>=0&&E<=T;
  async function log(){
    if(!canLog)return;
    const r={id:slug(name)+"-"+Date.now().toString(36),chapter:name,date,total:T,errors:E,note:note.trim(),ts:Date.now()};
    await saveChapter(r);
    setErrors("");setNote("");
    say("Logged "+name+": "+E+" wrong of "+T);
  }
  const sorted=chapters.slice().sort((a,b)=>(a.ts||0)-(b.ts||0)||(a.date<b.date?-1:1));
  const by={};sorted.forEach(r=>{(by[r.chapter]=by[r.chapter]||[]).push(r);});
  const rows=Object.entries(by).map(([c,rs])=>{const last=rs[rs.length-1];return{chapter:c,rs,last,rate:last.errors/last.total};})
    .sort((a,b)=>b.rate-a.rate||a.chapter.localeCompare(b.chapter));
  const untouched=CHAPTERS.filter(c=>!by[c]);
  const ready=rows.filter(r=>r.rate<=0.1).length;
  const pct=r=>Math.round(100*(1-r.errors/r.total));
  const color=rate=>rate<=0.1?"var(--verde)":rate<=0.2?"var(--giallo)":"var(--rosso)";
  return h("section",{hidden:!visible,role:"tabpanel"},
    h("div.chform",null,
      h("label",{className:ch==="__other"?"":"full"},h("span.k",null,"Chapter"),
        h("select",{value:ch,onChange:e=>setCh(e.target.value)},
          h("optgroup",{label:"Signs"},CHAPTERS.slice(0,9).map(c=>h("option",{key:c,value:c},c))),
          h("optgroup",{label:"Rules & behaviour"},CHAPTERS.slice(9).map(c=>h("option",{key:c,value:c},c))),
          h("option",{value:"__other"},"Other…"))),
      ch==="__other"?h("label",null,h("span.k",null,"Chapter name"),h("input",{type:"text",value:custom,onChange:e=>setCustom(e.target.value),placeholder:"e.g. Segnali di pericolo 2"})):null,
      h("label",null,h("span.k",null,"Date"),h("input",{type:"date",value:date,onChange:e=>setDate(e.target.value)})),
      h("label",null,h("span.k",null,"Result"),h("div.score",null,
        h("input",{type:"number",min:0,value:errors,onChange:e=>setErrors(e.target.value),placeholder:"0",autoFocus:false,"aria-label":"errors"}),
        h("span",null,"wrong of"),
        h("input",{type:"number",min:1,value:total,onChange:e=>setTotal(e.target.value),"aria-label":"questions"}),
        canLog?h("span",{style:{color:color(E/T),fontWeight:600}},Math.round(100*(1-E/T))+"%"):null)),
      h("label.full",null,h("span.k",null,"Note (optional)"),h("input",{type:"text",value:note,onChange:e=>setNote(e.target.value),placeholder:"what kept tripping you"})),
      h("div.full.nav-row",{style:{marginTop:0}},
        h("button.btn",{disabled:!canLog,onClick:log},!name?"Pick a chapter":errors===""?"Enter how many you got wrong":canLog?"Log result":"Check the numbers"),
        h("span.note",{style:{margin:0}},"Exam pace is ≤10% wrong (3 of 30). A chapter is exam-ready when its last result is under that."))),
    rows.length?[
      h("p.note",{key:"s",style:{marginTop:0}},rows.length+" chapter"+(rows.length===1?"":"s")+" drilled · "+chapters.length+" result"+(chapters.length===1?"":"s")
        +" · "+ready+" exam-ready · worst first"),
      ...rows.map(r=>h("div.chrow",{key:r.chapter},
        h("div.head",null,h("span.name",null,r.chapter),
          h("span.trend",null,r.rs.map((a,i)=>[i?" → ":"",h("b",{key:i},a.errors)]),h("span",{style:{color:"var(--ink-3)"}}," wrong of "+r.last.total)),
          h("span",{className:"pill "+(r.rate<=0.1?"closed":r.rate<=0.2?"blocked":"due")},r.rate<=0.1?"exam-ready":r.rate<=0.2?"close":"working")),
        h("div.rate",null,h("i",{style:{width:Math.min(100,Math.round(100*r.rate))+"%",background:color(r.rate)}}),h("span.thr",{style:{left:"10%"},title:"exam pace: 10% wrong"})),
        h("div.attempts",null,r.rs.map(a=>h("span",{key:a.id,className:"attempt"+(confirmDel===a.id?" confirm":"")},
          fmtDay(a.date)+" · "+a.errors+"/"+a.total+" · "+pct(a)+"%",a.note?h("span",{style:{color:"var(--ink-3)"}}," — "+a.note):null,
          confirmDel===a.id?h("button",{onClick:()=>{deleteChapter(a.id);setConfirmDel(null);},title:"delete"},"delete?")
                           :h("button",{onClick:()=>setConfirmDel(a.id),title:"delete this result"},"×"))))))
    ]:h("div.empty",null,h("strong",null,"No chapter results yet"),h("p",null,"Log the score of each chapter test above. Only the number matters here — the wrong questions themselves go in through Add.")),
    untouched.length?h("div.sect",{style:{marginTop:24}},h("h2",null,"Not yet drilled"),
      h("div.untouched",null,untouched.map(c=>h("button",{key:c,onClick:()=>{setCh(c);window.scrollTo({top:0,behavior:REDUCED()?"auto":"smooth"});}},(SIGN_CHAPTERS.has(c)?"▲ ":"")+c))),
      h("p.note",null,"▲ = signs chapters. Click one to select it in the form.")):null);
}

/* ============ Progress ============ */
function Progress({visible,cards,tests,b,avg}){
  const exams=examTests(tests),chapters=tests.length-exams.length;
  const all=exams.length?exams.reduce((s,t)=>s+t.errors,0)/exams.length:null;
  const seg=(n,col)=>n?h("i",{key:col,style:{width:(100*n/(b.total||1))+"%",background:col}}):null;
  const row=(n,col,label,desc)=>[h("span.n",{key:label+"n"},n),
    h("span",{key:label},h("span.sw",{style:{background:col}}),label,desc?h("span.d",null,desc):null)];
  const W=640,H=220,PL=34,PR=10,PT=16,PB=46;
  let chart;
  if(!tests.length)chart=h("p.note",{style:{margin:0}},"No tests logged yet. Add one from the Add tab.");
  else{
    const max=Math.max(6,...tests.map(t=>t.errors))+1,iw=W-PL-PR,ih=H-PT-PB;
    const y=v=>PT+ih-(v/max)*ih,step=iw/tests.length,bw=Math.min(46,step*.62);
    const grid=[];for(let v=0;v<=max;v+=Math.ceil(max/5))grid.push(
      h("line",{key:"g"+v,x1:PL,y1:y(v),x2:W-PR,y2:y(v),stroke:"var(--line)"}),
      h("text",{key:"t"+v,x:PL-8,y:y(v)+4,textAnchor:"end",style:{fontSize:"var(--fs-min)"},fill:"var(--ink-3)",fontFamily:"Archivo,sans-serif"},v));
    const bars=tests.map((t,i)=>{const cx=PL+step*i+step/2,hh=Math.max(2,(t.errors/max)*ih);return h("g",{key:t.id},
      h("rect",{x:cx-bw/2,y:PT+ih-hh,width:bw,height:hh,rx:1,fill:isChapter(t)?"var(--line-2)":t.errors<=3?"var(--verde)":"var(--rosso)"}),
      h("text",{x:cx,y:PT+ih-hh-6,textAnchor:"middle",style:{fontSize:"var(--fs-min)"},fontWeight:600,fill:"var(--ink-2)",fontFamily:"Archivo,sans-serif"},t.errors),
      h("text",{x:cx,y:H-PB+19,textAnchor:"middle",style:{fontSize:"var(--fs-min)"},fill:"var(--ink-3)",fontFamily:"Archivo,sans-serif"},t.id));});
    chart=h("svg",{viewBox:"0 0 "+W+" "+H,role:"img","aria-label":"Errors per test with the pass threshold at 3"},grid,
      h("line",{x1:PL,y1:y(3),x2:W-PR,y2:y(3),stroke:"var(--blu)",strokeWidth:1.5,strokeDasharray:"5 4"}),
      h("text",{x:W-PR,y:y(3)-7,textAnchor:"end",style:{fontSize:"var(--fs-min)"},fontWeight:600,fill:"var(--blu)",fontFamily:"Archivo,sans-serif"},"threshold 3"),
      bars,h("text",{x:PL,y:H-4,style:{fontSize:"var(--fs-min)"},fill:"var(--ink-3)",fontFamily:"Archivo,sans-serif",letterSpacing:".08em"},"TESTS IN ORDER TAKEN"+(chapters?" · GREY = CHAPTER DRILL, NOT COUNTED":"")));
  }
  const ans=cards.filter(c=>c.answer!=="?"),by={};
  ans.forEach(c=>{const r=by[c.topic]||(by[c.topic]=[0,0]);r[1]++;if(isClosed(c)&&!isStale(c))r[0]++;});
  const miss=cards.filter(c=>(c.wrong||0)>0).sort((a,b)=>b.wrong-a.wrong).slice(0,6);
  return h("section",{hidden:!visible,role:"tabpanel"},
    h("div.sect",null,h("h2",null,"Where every card stands"),
      h("div.funnel",null,
        h("div.stack",null,seg(b.closed,"var(--verde)"),seg(b.review,"var(--asphalt)"),seg(b.rightToday,"var(--verde-half)"),seg(b.dueToday,"var(--blu)"),
          seg(b.dueAgain,"var(--rosso)"),seg(b.notStarted,"var(--line-2)"),seg(b.blocked,"var(--giallo)")),
        h("div.ladder",null,
          h("span.sub",null,"Drillable — "+b.drillable+" cards"),
          row(b.closed,"var(--verde)","Closed","right on two different days — learned"),
          row(b.review,"var(--asphalt)","Re-check","closed more than "+REVIEW_DAYS+" days ago — one right answer keeps it closed"),
          row(b.rightToday,"var(--verde-half)","Right today","one more correct answer tomorrow closes it"),
          row(b.dueToday,"var(--blu)","Due today","right on an earlier day — drill it now to close"),
          row(b.dueAgain,"var(--rosso)","Due again","answered wrong — back in the queue"),
          row(b.notStarted,"var(--line-2)","Not started","never drilled"),
          h("span.sub",null,"Not drillable"),
          row(b.blocked,"var(--giallo)","Blocked","no VERO/FALSO set — fix them in the Fix tab"),
          h("div.sum",null,h("span.n",null,b.total),h("span",null,"cards in the deck"))))),
    h("div.grid2",null,
      h("div.tile",null,h("div.k",null,"Last 3 mock exams"),h("div.v",null,avg===null?"—":avg.toFixed(1)+" errors"),h("div.d",null,"pass threshold 3 · target ≤2")),
      h("div.tile",null,h("div.k",null,"All mock exams"),h("div.v",null,all===null?"—":all.toFixed(1)+" errors"),h("div.d",null,exams.length+" exams"+(chapters?" · "+chapters+" chapter drills not counted":"")))),
    h("div.sect",null,h("h2",null,"Errors per test — pass threshold is 3"),h("div.chartwrap",null,chart)),
    h("div.sect",null,h("h2",null,"By topic"),
      h("table",null,h("thead",null,h("tr",null,h("th",null,"Topic"),h("th",null,"Closed"),h("th"))),
        h("tbody",null,Object.entries(by).sort((a,c)=>(a[1][0]/a[1][1])-(c[1][0]/c[1][1])||c[1][1]-a[1][1]).map(([t,[c,n]])=>
          h("tr",{key:t,className:c/n<.5?"weak":""},h("td",null,t),h("td.num",null,c+"/"+n),
            h("td",null,h("div.bar",null,h("i",{style:{width:(100*c/n)+"%"}})))))))),
    h("div.sect",null,h("h2",null,"Most missed"),
      h("table",null,h("thead",null,h("tr",null,h("th",null,"Question"),h("th",null,"Times wrong"))),
        h("tbody",null,miss.length?miss.map(c=>h("tr",{key:c.id},h("td",null,c.question.slice(0,74)+(c.question.length>74?"…":"")),h("td.num",null,c.wrong)))
          :h("tr",null,h("td",{colSpan:2,className:"note"},"Nothing missed yet."))))));
}

/* ============ Add ============ */
function Add({visible,cards,tests,saveCard,saveTest,say,onDone}){
  const [testName,setTestName]=useState("");
  const [raw,setRaw]=useState("");
  const [pending,setPending]=useState([]);
  const [manual,setManual]=useState(-1);
  const [drop,setDrop]=useState(false);
  const fileRef=useRef(null);
  const target=useRef(-1);

  useEffect(()=>{
    const inDeck={};cards.forEach(c=>{const k=qkey(c.question);(inDeck[k]=inDeck[k]||[]).push(c);});
    setPending(prev=>{
      // per-row state survives re-parses, keyed by (text, nth occurrence) so identical lines stay separate rows
      const byKey={},seenPrev={};
      prev.forEach(p=>{const k=qkey(p.question),n=seenPrev[k]||0;byKey[k+"#"+n]=p;seenPrev[k]=n+1;});
      const seen={};
      return raw.split("\n").map(parseLine).filter(Boolean).map(r=>{
        const k=qkey(r.question),n=seen[k]||0;seen[k]=n+1;
        const old=byKey[k+"#"+n];
        const row=old?Object.assign({},old,{question:r.question,note:r.note||old.note,
            tag:old.tag!=="?"?old.tag:r.tag,answer:old.answer!=="?"?old.answer:r.answer})
          :Object.assign({},r,{topic:classify(r.question),fig:needsFig(r.question),img:null,force:false});
        row.sameText=inDeck[k]||[];   // existing cards with exactly this text
        row.twin=n;                   // >0: an earlier line in this paste has the same text
        return row;
      });
    });
  },[raw,cards]);
  const isDup=p=>p.sameText&&p.sameText.length>0&&!p.img&&!p.force;
  const isFresh=p=>!isDup(p);
  // any row without an image may receive one — attaching a figure is what turns a "duplicate" into a new variant
  const nextNeedy=rows=>{let i=rows.findIndex(p=>p.fig&&!p.img);if(i<0)i=rows.findIndex(p=>!p.img);return i;};
  const active=manual>-1&&pending[manual]&&!pending[manual].img?manual:nextNeedy(pending);
  const setRow=(i,patch)=>setPending(ps=>ps.map((p,j)=>j===i?Object.assign({},p,patch):p));

  async function distribute(files,forced){
    const list=Array.prototype.slice.call(files).filter(f=>/^image\//.test(f.type));
    if(!list.length)return;
    let rows=pending,done=0;
    for(const f of list){
      const i=forced>-1&&rows[forced]&&!rows[forced].img?forced:nextNeedy(rows);
      forced=-1;
      if(i<0)break;
      const d=await shrink(f);
      if(d){rows=rows.map((p,j)=>j===i?Object.assign({},p,{img:d}):p);done++;}
    }
    setPending(rows);setManual(-1);
    say(done?done+" image"+(done>1?"s":"")+" attached":"No rows left needing an image",!done);
  }

  useEffect(()=>{
    if(!visible)return;
    const onPaste=e=>{const f=imageFromPaste(e);if(!f||!pending.length)return;e.preventDefault();distribute([f],active);};
    document.addEventListener("paste",onPaste);return()=>document.removeEventListener("paste",onPaste);
  });

  async function commit(){
    const name=testName.trim().toUpperCase();
    if(!name){say("Give the test a name first",true);return;}
    const fresh=pending.filter(isFresh);
    if(!fresh.length){say("Nothing new to add",true);return;}
    const ids=new Set(cards.map(c=>c.id));let n=0;
    const made=fresh.map(p=>{let id;do{n++;id=name+"-"+n;}while(ids.has(id));ids.add(id);
      const o={id,test:name,added:today(),topic:p.topic,tag:p.tag,answer:p.answer,check:p.answer==="?"?"verify":"sure",question:p.question,
        rule:p.note?"Your note: "+escHtml(p.note):"",figure:"",correctDays:[],wrong:0,seen:0};
      if(p.img)o.img=p.img;return o;});
    for(const c of made)await saveCard(c);
    const prior=tests.find(t=>t.id===name);   // adding more errors to a test already logged: extend it, don't overwrite
    await saveTest(prior?Object.assign({},prior,{errors:(prior.errors||0)+made.length})
                        :{id:name,date:today(),errors:made.length,order:tests.length});
    const blockedNow=made.filter(c=>c.answer==="?").length;
    setTestName("");setRaw("");setPending([]);setManual(-1);
    say(made.length+" cards added to "+name+(blockedNow?" — "+blockedNow+" need an answer in Fix":""));onDone();
  }

  const fresh=pending.filter(isFresh),needing=pending.filter(p=>isFresh(p)&&!p.img).length;
  const named=!!testName.trim(),canAdd=fresh.length>0&&named;
  const plural=n=>n+" card"+(n===1?"":"s");
  const label=!pending.length?"Paste questions above to add them"
    :!fresh.length?"Same text as cards already in the deck — attach each one's figure, or press Add anyway"
    :!named?"Enter a test name to add "+plural(fresh.length)
    :"Add "+plural(fresh.length)+" to deck";
  const actionbar=h("div.actionbar",null,
    h("button.btn",{disabled:!canAdd,onClick:commit},label),
    pending.length?h("span.note",{style:{margin:0}},fresh.length+" new"
      +(pending.length-fresh.length?" · "+(pending.length-fresh.length)+" same text as existing, no figure yet":"")
      +(needing?" · "+needing+" without image":"")):null);
  return h("section",{hidden:!visible,role:"tabpanel"},
    h("label.fld",null,h("span.k",null,"Test name"),h("input",{type:"text",value:testName,onChange:e=>setTestName(e.target.value),placeholder:"C17",autoComplete:"off"})),
    h("label.fld",null,h("span.k",null,"Paste your errors — one per line"),
      h("textarea",{value:raw,onChange:e=>setRaw(e.target.value),spellCheck:false,
        placeholder:"La fermata è consentita davanti ai cassonetti dei rifiuti urbani\nIl poggiatesta è utile per rilassare la muscolatura"})),
    h("p.hint",null,"Paste the question text straight from SIDA, one per line. A row appears below for each: set its ",h("b",null,"tag"),", ",h("b",null,"topic")," and ",h("b",null,"answer"),
      ", attach a screenshot, then press the button at the bottom. If you write ",h("code",null,"K - question")," the tag is pre-filled. ",
      "Name a chapter drill ",h("code",null,"CH-DIVIETO")," (any name starting CH-) and it stays off the exam trend line."),
    tagLegend(),
    pending.length?h("div",{style:{marginTop:16}},
      h("div.bulk",null,
        h("button.mini",{onClick:()=>{target.current=-1;fileRef.current&&fileRef.current.click();}},"Add images for all — pick several at once"),
        h("span.note",{style:{margin:0}},needing+" row"+(needing===1?"":"s")+" without an image")),
      h("div",{className:"revlist"+(drop?" dropzone":""),
          onDragOver:e=>{if(hasFiles(e)){e.preventDefault();setDrop(true);}},onDragLeave:()=>setDrop(false),
          onDrop:e=>{if(hasFiles(e)){e.preventDefault();setDrop(false);distribute(e.dataTransfer.files,-1);}}},
        pending.map((p,i)=>h("div",{key:i,className:"rev"+(isDup(p)?" dup":"")+(i===active?" act":""),onClick:()=>setManual(i)},
          h("div.txt",null,p.question),
          p.img?h("img.thumb",{src:p.img,alt:"Figure"}):null,
          h("div.ctl",null,
            h("span.lab",null,"tag"),h("select",{value:p.tag,onChange:e=>setRow(i,{tag:e.target.value})},TAGOPTS.map(t=>h("option",{key:t,value:t},t==="?"?"— why did I get it wrong?":tagFull(t)))),
            h("span.lab",null,"topic"),h("select",{value:p.topic,onChange:e=>setRow(i,{topic:e.target.value})},TOPICLIST.map(t=>h("option",{key:t,value:t},t))),
            h("span.lab",null,"answer"),h("select",{value:p.answer,onChange:e=>setRow(i,{answer:e.target.value})},
              h("option",{value:"?"},"—"),h("option",{value:"V"},"VERO"),h("option",{value:"F"},"FALSO")),
            h("button.mini",{onClick:e=>{e.stopPropagation();target.current=i;fileRef.current&&fileRef.current.click();}},p.img?"Replace image":"Add image"),
            p.img?h("button.mini",{onClick:e=>{e.stopPropagation();setRow(i,{img:null});}},"Remove"):null,
            isDup(p)?h("span.fig",null,"same text as "+p.sameText.map(c=>c.id).join(", ")+" — needs its own figure")
            :p.sameText.length&&p.img?h("span.fig.soft",null,"new variant of "+p.sameText.map(c=>c.id).join(", "))
            :p.sameText.length&&p.force?h("span.fig.soft",null,"adding as a new card")
            :(p.fig&&!p.img)?h("span.fig",null,"needs figure"+(p.twin?" — "+(p.twin+1)+"ª identical line":"")):null),
          p.sameText.length?h("div.twin",{onClick:e=>e.stopPropagation()},
            p.sameText.slice(0,4).map(c=>c.img?h("img",{key:c.id,src:c.img,alt:c.id,title:c.id+(c.figure?" · "+c.figure:"")}):
              h("span",{key:c.id,className:"note",style:{margin:0}},c.id+(c.figure?" · "+c.figure:" · no figure"))),
            h("span",null,"← already in the deck with this text. Attach the "+(p.img?"":"new sign's ")+"screenshot to add this one as its own card."),
            isDup(p)?h("button.mini",{onClick:()=>setRow(i,{force:true})},"Add anyway"):null,
            p.force&&!p.img?h("button.mini",{onClick:()=>setRow(i,{force:false})},"Undo"):null):null))),
      h("p.note",null,fresh.length+" new"+(pending.length-fresh.length?", "+(pending.length-fresh.length)+" already in the deck (skipped)":"")+
        ". Paste screenshots one after another (Cmd+V) — each lands on the highlighted row. Or drag a batch of files onto the list. Rows left on — for the answer go to the Fix tab."),
      h("input",{ref:fileRef,type:"file",accept:"image/*",multiple:true,hidden:true,
        onChange:e=>{const fs=e.target.files;if(fs&&fs.length)distribute(fs,target.current);e.target.value="";}})):null,
    actionbar);
}

ReactDOM.createRoot(document.getElementById("root")).render(h(Boundary,null,h(App)));
