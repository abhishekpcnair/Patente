"use strict";
/* ============ tiny h() helper: h('div.card.ok', props, ...kids) ============ */
const RE=React.createElement;
function h(tag,props,...kids){
  if(typeof tag==="string"&&tag.indexOf(".")>-1){
    const parts=tag.split("."),t=parts.shift()||"div";
    props=Object.assign({},props||{},{className:[parts.join(" "),(props&&props.className)||""].join(" ").trim()});
    tag=t;
  }
  return RE(tag,props,...kids);
}
const {useState,useEffect,useMemo,useRef,useCallback}=React;

/* ============ domain: tags, topics, parsing ============ */
const TAG_DESC={K:"I didn't know the rule",C:"I confused two rules/signs",L:"Italian/wording fooled me",R:"rushed/read incorrectly",D:"I changed/doubted an answer"};
const TAG_SHORT={K:"didn't know",C:"confused two",L:"Italian",R:"rushed",D:"doubted"};
const TAGS={};Object.keys(TAG_DESC).forEach(k=>{TAGS[k]=k+" = "+TAG_DESC[k];});
const tagLabel=t=>t.split(",").map(x=>x+" · "+(TAG_SHORT[x]||x)).join("  ");
const tagFull=t=>t.split(",").map(x=>x+" = "+(TAG_DESC[x]||x)).join(" + ");
const tagLegend=()=>h("div.legend",null,Object.keys(TAG_DESC).map(k=>h("span",{key:k},h("b",null,k)," "+TAG_DESC[k])));
const TAGOPTS=["?","K","C","L","R","D","K,L","D,K"];
const TAG_ORDER=["K","C","L","R","D"];   // the order of the "how did you miss it" chips and of keys 1-5
const TOPICS={
 "right of way":[["precedenza",4],["incrocio",4],["intersezion",4],["dare la precedenza",5],["passare per primo",3],["vigile",4],["agente del traffico",4]],
 "traffic lights":[["semaforo",5],["semaforic",4],["luce verde",4],["luce rossa",4],["luce gialla",4],["lampeggiant",2]],
 "signs":[["segnale",3],["segnali",3],["pannello integrativo",5],["pannello",3],["cartello",2],["delineator",4],["preannuncia",3],["prescrive",2],["segnaletic",2],["indicazione",2]],
 "road markings":[["striscia",5],["strisce",4],["linea di mezzeria",5],["linea di margine",5],["mezzeria",4],["margine",3],["zebrat",4],["attraversamento pedonale",3]],
 "lanes":[["corsia",4],["carreggiata",4],["banchina",4],["piattaforma",3],["marciapiede",3],["corsia di emergenza",5]],
 "stopping & parking":[["sosta",5],["fermata",5],["parcheggi",4],["arresto",2],["cassonett",3]],
 "overtaking":[["sorpasso",5],["sorpassare",5]],
 "licences":[["patente di categoria",5],["patente",3],["abilita",3],["foglio rosa",4],["patente a punti",4],["neopatentat",4]],
 "vehicle classes":[["ciclomotor",4],["motociclo",4],["quadriciclo",5],["autoveicolo",3],["rimorchio",4],["autotreno",4],["autocarro",3],["autobus",3],["massa complessiva",4],["macchina agricola",4]],
 "speed":[["velocità",4],["km/h",4],["limite massimo",3],["distanza di sicurezza",5],["spazio di frenata",5],["si percorrono",3],["moderata",3]],
 "lights":[["abbagliant",5],["anabbagliant",5],["fendinebbia",5],["fari",4],["luci di posizione",4],["luci",2],["frecce",3]],
 "equipment":[["a.b.s",5],["abs",4],["poggiatesta",5],["cintur",5],["airbag",5],["pneumatic",4],["casco",4],["e.s.p",4],["servosterzo",4],["retrovisor",4]],
 "documents & insurance":[["assicura",5],["polizza",5],["kasko",5],["r.c.a",5],["bollo",4],["revisione",4],["carta di circolazione",4],["libretto",3]],
 "first aid":[["infortunat",5],["soccorso",5],["ferit",4],["emorragia",5],["trauma",5],["respirazione",4],["ustion",5],["frattur",4],["shock",4]],
 "alcohol & drugs":[["alcol",5],["alcolem",5],["droghe",5],["stupefacent",5],["sostanze",3],["stanchezza",3],["sonnolenza",3],["farmac",3]],
 "environment":[["inquinament",5],["emission",4],["consumo di carburante",4],["ecolog",4],["rumore",3]],
 "general rules":[["codice della strada",4],["sanzion",4],["norma",2],["obbligo",2],["prudenza",3],["responsabil",3]]
};
const TOPICLIST=Object.keys(TOPICS).concat(["unsorted"]);
const FIGHINT=["raffigurat","in figura","rappresentat","come in figura"];
function classify(q){
  const s=q.toLowerCase(),sc=[];
  for(const t in TOPICS){let n=0;for(const[k,w]of TOPICS[t])if(s.indexOf(k)>-1)n+=w;if(n)sc.push([t,n]);}
  if(!sc.length)return"unsorted";
  sc.sort((a,b)=>b[1]-a[1]);return sc[0][0];
}
const needsFig=q=>FIGHINT.some(x=>q.toLowerCase().indexOf(x)>-1);
function parseLine(line){
  let raw=line.trim().replace(/^[-•*\s]+/,"").trim();
  if(!raw||raw[0]==="#")return null;
  let tag="?";
  const m=raw.match(/^([KCLRD](?:\s*,\s*[KCLRD])*)\s*[-–:]\s*(.+)$/i);
  if(m){tag=m[1].split(",").map(t=>t.trim().toUpperCase()).join(",");raw=m[2].trim();}
  let answer="?";
  const a=raw.match(/=\s*([VF])\s*$/i);
  if(a){answer=a[1].toUpperCase();raw=raw.slice(0,a.index).trim();}
  let note="";
  const i=raw.indexOf(" - ");
  if(i>-1){note=raw.slice(i+3).trim();raw=raw.slice(0,i).trim();}
  raw=raw.replace(/[\s-]+$/,"");
  return raw?{tag,answer,question:raw,note}:null;
}
const escHtml=s=>String(s).replace(/[<>&]/g,ch=>({"<":"&lt;",">":"&gt;","&":"&amp;"}[ch]));
const qkey=q=>String(q).toLowerCase().replace(/\s+/g," ").replace(/[\s.?!;:,]+$/,"").trim();

/* ============ card state helpers ============ */
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");};   // local day, like the log
const days=c=>c.correctDays||[];
const isClosed=c=>days(c).length>=2;
const REVIEW_DAYS=10;   // a closed card comes back for one re-check this many days after its last right answer
const dayGap=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
const isStale=c=>isClosed(c)&&dayGap(days(c).slice().sort().pop(),today())>=REVIEW_DAYS;
const rightToday=c=>days(c).indexOf(today())>-1;
const isDue=c=>c.answer!=="?"&&!rightToday(c)&&(!isClosed(c)||isStale(c));
function buckets(cards){
  const t=today(),b={blocked:0,closed:0,review:0,rightToday:0,dueToday:0,dueAgain:0,notStarted:0};
  cards.forEach(c=>{
    if(c.answer==="?"){b.blocked++;return;}
    const d=days(c);
    if(d.length>=2){if(isStale(c))b.review++;else b.closed++;}
    else if(d.indexOf(t)>-1)b.rightToday++;
    else if(d.length===1)b.dueToday++;
    else if(c.seen)b.dueAgain++;
    else b.notStarted++;
  });
  b.total=cards.length;b.drillable=b.total-b.blocked;return b;
}
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function matchFilter(c,f){return(!f.topic||c.topic===f.topic)&&(!f.tag||(c.tag||"").split(",").indexOf(f.tag)>-1);}
const NO_FILTER={topic:null,tag:null,day:null,test:null};
const MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function fmtDay(iso){if(!iso)return"undated";const[y,m,d]=iso.split("-");return(+d)+" "+MONTHS[(+m)-1];}

/* ============ local cache (first paint only; the store is the truth) ============ */
const LS="patente-deck-v3";
function restore(){try{const d=JSON.parse(localStorage.getItem(LS)||"null");if(d&&Array.isArray(d.cards))return{cards:d.cards,tests:d.tests||[],chapters:d.chapters||[],prefs:d.prefs||null};}catch(e){}return{cards:[],tests:[],chapters:[],prefs:null};}
function cache(cards,tests,chapters,prefs){try{localStorage.setItem(LS,JSON.stringify({cards:cards.map(c=>c.img&&c.img.indexOf("data:")===0?Object.assign({},c,{img:undefined}):c),tests,chapters,prefs}));}catch(e){}}
const BOOT=restore();

/* ============ storage adapters: claude.ai db  →  local server API  →  this browser only ============
   subscribe(onCards,onTests,onStatus) returns an unsubscribe fn. onStatus("ok"|"error", err?) */
function claudeStore(d){
  return{kind:"live",
    subscribe(onCards,onTests,onStatus,onChapters){
      const u1=d.collection("cards").onSnapshot(s=>{onCards(s.docs.map(x=>x.data()).filter(Boolean));onStatus("ok");},e=>onStatus("error",e));
      const u2=d.collection("tests").onSnapshot(s=>onTests(s.docs.map(x=>x.data()).filter(Boolean)),()=>{});
      const u3=d.collection("chapters").onSnapshot(s=>onChapters(s.docs.map(x=>x.data()).filter(Boolean)),()=>{});
      return()=>{u1();u2();u3();};
    },
    saveCard:c=>d.doc("cards/"+c.id).set(c),
    saveTest:t=>d.doc("tests/"+t.id).set(t),
    deleteCard:id=>d.doc("cards/"+id).delete(),
    saveChapter:r=>d.doc("chapters/"+r.id).set(r),
    deleteChapter:id=>d.doc("chapters/"+id).delete()};
}
function apiStore(){
  const put=async(path,body)=>{
    const r=await fetch(path,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
    if(!r.ok)throw new Error("server said HTTP "+r.status);
  };
  return{kind:"server",
    subscribe(onCards,onTests,onStatus,onChapters,onPrefs){
      let alive=true,timer=null,ver=-1;
      const tick=async()=>{
        if(!alive)return;
        if(document.hidden){timer=setTimeout(tick,4000);return;}
        try{
          const r=await fetch("/api/state?since="+ver,{cache:"no-store"});
          if(!r.ok)throw new Error("HTTP "+r.status);
          const j=await r.json();
          if(j.version!==ver){ver=j.version;if(j.cards)onCards(j.cards);if(j.tests)onTests(j.tests);if(j.chapters)onChapters(j.chapters);if(j.prefs&&onPrefs)onPrefs(j.prefs);}
          onStatus("ok");
        }catch(e){onStatus("error",e);}
        if(alive)timer=setTimeout(tick,2500);
      };
      tick();
      return()=>{alive=false;clearTimeout(timer);};
    },
    saveCard:c=>put("/api/cards/"+encodeURIComponent(c.id),c),
    saveTest:t=>put("/api/tests/"+encodeURIComponent(t.id),t),
    deleteCard:async id=>{const r=await fetch("/api/cards/"+encodeURIComponent(id),{method:"DELETE"});if(!r.ok)throw new Error("server said HTTP "+r.status);},
    saveChapter:async r=>{try{await put("/api/chapters/"+encodeURIComponent(r.id),r);}catch(e){throw new Error(/404/.test(e.message)?"restart server.py — this version has no chapters yet":e.message);}},
    deleteChapter:async id=>{const r=await fetch("/api/chapters/"+encodeURIComponent(id),{method:"DELETE"});if(!r.ok)throw new Error("server said HTTP "+r.status);},
    savePrefs:async patch=>{   // merged on the server key by key, so two devices never wipe each other's settings
      const r=await fetch("/api/prefs/me",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(patch),redirect:"manual"});
      if(r.status===404||r.status===405){throw new Error("restart server.py: this version cannot merge settings");}
      if(!r.ok)throw new Error("server said HTTP "+r.status);}};
}
async function makeStore(){
  if(typeof claude!=="undefined"&&claude.use){
    try{const d=await claude.use("db");if(d)return claudeStore(d);}catch(e){}
  }
  if(/^https?:$/.test(location.protocol)){
    try{const r=await fetch("/api/state",{cache:"no-store"});
      if(r.ok){const j=await r.json();if(j&&typeof j.version==="number")return apiStore();}}catch(e){}
  }
  return null;
}
const isChapter=t=>/^CH[-_ ]/i.test(t.id||"");
const examTests=ts=>ts.filter(t=>!isChapter(t));
const LINK_LABEL={connecting:"connecting",live:"live · claude.ai",server:"live · local server",local:"this browser only",error:"connection lost"};

/* ============ images ============ */
function shrink(file){
  return new Promise(res=>{
    if(!file||!/^image\//.test(file.type))return res(null);
    const r=new FileReader();
    r.onerror=()=>res(null);
    r.onload=()=>{
      const im=new Image();
      im.onerror=()=>res(null);
      im.onload=()=>{
        const max=480,sc=Math.min(1,max/im.width);
        const cv=document.createElement("canvas");
        cv.width=Math.max(1,Math.round(im.width*sc));cv.height=Math.max(1,Math.round(im.height*sc));
        const cx=cv.getContext("2d");cx.fillStyle="#fff";cx.fillRect(0,0,cv.width,cv.height);cx.drawImage(im,0,0,cv.width,cv.height);
        let q=.72,out=cv.toDataURL("image/jpeg",q);
        while(out.length>150000&&q>.3){q-=.12;out=cv.toDataURL("image/jpeg",q);}
        res(out.length>200000?null:out);
      };
      im.src=r.result;
    };
    r.readAsDataURL(file);
  });
}
function imageFromPaste(e){
  const items=(e.clipboardData&&e.clipboardData.items)||[];
  for(let i=0;i<items.length;i++)if(items[i].type&&items[i].type.indexOf("image/")===0)return items[i].getAsFile();
  return null;
}
const hasFiles=e=>e.dataTransfer&&Array.prototype.some.call(e.dataTransfer.types||[],t=>t==="Files");

/* ============ error boundary: a thrown error shows on screen, never a dead button ============ */
class Boundary extends React.Component{
  constructor(p){super(p);this.state={err:null};}
  static getDerivedStateFromError(err){return{err};}
  render(){
    if(this.state.err){
      const e=this.state.err;
      return h("div.wrap",null,h("div.crash",null,
        h("strong",null,"Something broke on this page"),
        h("pre",null,String(e&&e.stack||e)),
        h("button.btn",{onClick:()=>location.reload()},"Reload")));
    }
    return this.props.children;
  }
}

/* ============ App ============ */
// the clock: active time in the app outside a round or a revision (those log their own), paused after 60 s without input or when hidden.
// Saved every 5 minutes and when the page hides, as a session with no answers ("clk-"), so Today, the week and the total add up.
function useClock(paused,flushTo){
  const f=useRef(flushTo);f.current=flushTo;
  useEffect(()=>{
    let acc=0,last=Date.now(),act=Date.now(),since=Date.now();
    const poke=()=>{act=Date.now();};
    const tick=()=>{const now=Date.now(),dt=Math.min(now-last,15000);last=now;
      if(!paused.current&&document.visibilityState==="visible"&&now-act<60000)acc+=dt;};
    const flush=()=>{tick();const ms=acc;acc=0;const t0=since;since=Date.now();if(ms>=5000)f.current(ms,t0);};
    const vis=()=>{if(document.visibilityState==="hidden")flush();else{last=Date.now();act=Date.now();}};
    const evs=["pointerdown","pointermove","keydown","scroll","wheel","touchstart"];
    evs.forEach(e=>window.addEventListener(e,poke,{passive:true}));
    document.addEventListener("visibilitychange",vis);window.addEventListener("pagehide",flush);
    const t1=setInterval(tick,5000),t2=setInterval(flush,300000);
    return()=>{evs.forEach(e=>window.removeEventListener(e,poke));document.removeEventListener("visibilitychange",vis);window.removeEventListener("pagehide",flush);
      clearInterval(t1);clearInterval(t2);flush();};
  },[]);   // eslint-disable-line
}
const PREFS_DEFAULT={id:"me",revise:true,en:"tap",budget:45,buffer:21,examDate:null,hidden:{},revised:{},tags:{},
  textSize:"normal",noteHide:{},seen:{},marks:"after",enMock:false,words:{},whyFlag:{}};   // maps must stay objects here, or mergePrefs turns a null into null
const TEXT_LABEL={normal:"Normal",large:"Large",xlarge:"Extra large"},TEXT_NEXT={normal:"large",large:"xlarge",xlarge:"normal"};
function mergePrefs(cur,patch){   // same rules as the server: maps merge key by key, null removes
  const out=Object.assign({},cur);
  for(const k in patch){const v=patch[k];if(k==="id")continue;
    if(v===null){out[k]=PREFS_DEFAULT[k]!==undefined&&typeof PREFS_DEFAULT[k]==="object"&&PREFS_DEFAULT[k]?{}:null;}
    else if(v&&typeof v==="object"&&!Array.isArray(v)&&cur[k]&&typeof cur[k]==="object"){const mm=Object.assign({},cur[k]);for(const kk in v){if(v[kk]===null)delete mm[kk];else mm[kk]=v[kk];}out[k]=mm;}
    else out[k]=v;}
  return out;}
function App(){
  const [cards,setCards]=useState(BOOT.cards);
  const [tests,setTests]=useState(BOOT.tests);
  const [chapters,setChapters]=useState(BOOT.chapters||[]);
  const [prefs,setPrefs]=useState(()=>Object.assign({},PREFS_DEFAULT,BOOT.prefs||{}));
  EN_MODE=prefs.en||"tap";
  const [store,setStore]=useState(null);
  const [link,setLink]=useState("connecting");
  const [save,setSave]=useState("");
  const [view,setView]=useState("today");
  const [deckView,setDeckView]=useState("drill");
  const [toast,setToast]=useState(null);
  const [round,setRound]=useState(0);
  const [bank,setBank]=useState(BANK);
  const [bankErr,setBankErr]=useState("");
  const [docs,setDocs]=useState(null);
  const [logErr,setLogErr]=useState(false);
  const [outboxVer,setOutboxVer]=useState(0);
  const [session,setSession]=useState(null);   // a running session spec
  const [theme,setTheme]=useState(()=>{try{return localStorage.getItem("patente-theme")||"light";}catch(e){return"light";}});
  useEffect(()=>{document.documentElement.setAttribute("data-theme",theme);try{localStorage.setItem("patente-theme",theme);}catch(e){}},[theme]);
  const toggleTheme=()=>setTheme(t=>t==="dark"?"light":"dark");
  const [rev,setRev]=useState(null);           // an open revision card
  const revFrom=useRef(null);                  // where a revision was opened from: its view and scroll position
  const [sessOpen,setSessOpen]=useState(true); // a running session stays alive while you look at another tab
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [mile,setMile]=useState(null);         // an open milestone panel {id, anchor}
  const [live,setLive]=useState(()=>{const l=liveRead();return l&&l.spec&&l.sid?l:null;});
  const byId=useMemo(()=>{const m={};cards.forEach(c=>{if(c&&c.id)m[c.id]=c;});return m;},[cards]);

  useEffect(()=>{cache(cards,tests,chapters,prefs);},[cards,tests,chapters,prefs]);
  useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(null),3200);return()=>clearTimeout(id);},[toast]);
  const say=useCallback((msg,warn)=>setToast({msg,warn,k:Date.now()}),[]);

  useEffect(()=>{
    const onErr=e=>say("Error: "+((e.reason&&e.reason.message)||e.message||"unknown"),true);
    window.addEventListener("error",onErr);window.addEventListener("unhandledrejection",onErr);
    return()=>{window.removeEventListener("error",onErr);window.removeEventListener("unhandledrejection",onErr);};
  },[say]);

  useEffect(()=>{
    let alive=true,unsub=null;
    (async()=>{
      const s=await makeStore();
      if(!alive)return;
      if(!s){setLink("local");return;}
      setStore(s);setLink(s.kind);
      unsub=s.subscribe(
        inc=>setCards(prev=>inc.length?inc:prev),
        inc=>setTests(inc.slice().sort((a,b)=>(a.order||0)-(b.order||0))),
        (st,e)=>setLink(st==="ok"?s.kind:"error"),
        inc=>setChapters(inc),
        inc=>{const me=(inc||[]).find(x=>x.id==="me");if(me)setPrefs(Object.assign({},PREFS_DEFAULT,me));});
    })();
    return()=>{alive=false;if(unsub)unsub();};
  },[]);

  // the coach needs the server: the question list, and the answer log
  const server=!!(store&&store.kind==="server");
  const reloadLog=useCallback(async()=>{
    const r=await flushOutbox();setOutboxVer(v=>v+1);
    try{const d=await fetchLog();setDocs(d);setLogErr(false);}catch(e){setLogErr(true);setDocs(d=>d||[]);}
    return r;
  },[]);
  useEffect(()=>{if(!server)return;
    loadBank().then(setBank).catch(e=>setBankErr(String((e&&e.message)||e)));
    reloadLog();
    const onVis=()=>{if(!document.hidden)reloadLog();};
    document.addEventListener("visibilitychange",onVis);
    return()=>document.removeEventListener("visibilitychange",onVis);
  },[server]);   // eslint-disable-line

  const saveCard=useCallback(async next=>{
    setCards(cs=>cs.some(c=>c.id===next.id)?cs.map(c=>c.id===next.id?next:c):cs.concat([next]));
    if(!store)return;
    setSave("saving");
    try{await store.saveCard(next);setSave("saved");}
    catch(e){setSave("failed");say("Not saved: "+((e&&e.message)||e),true);}
  },[store,say]);
  const deleteCard=useCallback(async id=>{
    setCards(cs=>cs.filter(c=>c.id!==id));
    if(!store)return;
    try{await store.deleteCard(id);}catch(e){say("Not deleted: "+((e&&e.message)||e),true);}
  },[store,say]);
  const saveChapter=useCallback(async r=>{
    setChapters(cs=>cs.filter(x=>x.id!==r.id).concat([r]));
    if(!store)return;
    try{await store.saveChapter(r);}catch(e){say("Not saved: "+((e&&e.message)||e),true);}
  },[store,say]);
  const deleteChapter=useCallback(async id=>{
    setChapters(cs=>cs.filter(x=>x.id!==id));
    if(!store)return;
    try{await store.deleteChapter(id);}catch(e){say("Not deleted: "+((e&&e.message)||e),true);}
  },[store,say]);
  const saveTest=useCallback(async t=>{
    setTests(ts=>ts.filter(x=>x.id!==t.id).concat([t]).sort((a,b)=>(a.order||0)-(b.order||0)));
    if(!store)return;
    try{await store.saveTest(t);}catch(e){say("Test not saved: "+((e&&e.message)||e),true);}
  },[store,say]);
  const prefsRef=useRef(prefs);prefsRef.current=prefs;
  const savePrefs=useCallback(async patch=>{
    const next=mergePrefs(prefsRef.current,patch);prefsRef.current=next;setPrefs(next);
    if(!store||!store.savePrefs)return;
    try{await store.savePrefs(patch);}catch(e){say("Setting not saved: "+((e&&e.message)||e),true);}
  },[store,say]);

  // Text size: one root variable; mirrored to localStorage so the head script applies it before the first paint
  const textSize=TEXT_LABEL[prefs.textSize]?prefs.textSize:"normal";
  useEffect(()=>{const de=document.documentElement;if(textSize==="normal")de.removeAttribute("data-text");else de.setAttribute("data-text",textSize);
    try{localStorage.setItem("patente-text",textSize);}catch(e){}},[textSize]);
  const cycleText=()=>{const nx=TEXT_NEXT[textSize];savePrefs({textSize:nx});say("Text size: "+TEXT_LABEL[nx]);};

  const m=useMemo(()=>bank&&docs?buildModel(bank,docs,outboxRead(),cards,tests,prefs):null,[bank,docs,outboxVer,cards,tests,prefs]);   // eslint-disable-line
  // the plan is drawn once per state of your answers, not again on every card save or poll
  const planKey=m?[m.today,m.ev.length,m.open.length,m.tests.length,prefs.budget,prefs.revise,JSON.stringify(prefs.hidden||{})].join("|"):"";
  const plan=useMemo(()=>m?todayPlan(bank,m):null,[planKey,bank]);   // eslint-disable-line
  const clockPaused=useRef(false);clockPaused.current=!!session||!!rev||!server;
  const viewNow=useRef(view);viewNow.current=view;
  useClock(clockPaused,(ms,t0)=>{queueBatch({day:lday(t0),session:{id:newId("clk-"),start:t0,end:t0+ms,activeMs:ms,mode:"clk",title:"Time in the app · "+viewNow.current},events:[]})
    .then(()=>reloadLog()).catch(()=>{});});
  // an unfinished session: offer it back, or save its answers when it is too old to resume
  useEffect(()=>{if(!bank||!live||session)return;
    const age=Date.now()-(live.last||live.start||0),expiredMock=live.spec.exam&&Date.now()-live.start>=EXAM_SECS*1000;
    if(age>12*36e5||(expiredMock&&age>36e5)){const l=live;setLive(null);saveLeftover(bank,l,cards).then(r=>{if(r)say("An unfinished session from "+fmtDate(lday(l.start))+" was saved");reloadLog();});}
  },[bank,live,session]);   // eslint-disable-line
  const resumeLive=()=>{const l=live;setLive(null);setRev(null);setSessOpen(true);setSession(Object.assign({},l.spec,{key:Date.now(),resume:l}));};
  const endLive=()=>{const l=live;setLive(null);saveLeftover(bank,l,cards).then(r=>{say(r?"Answers saved":"Nothing to save");reloadLog();});};
  const sugg=useMemo(()=>m?revisionSuggestions(bank,m):[],[m]);   // eslint-disable-line

  const top=()=>requestAnimationFrame(()=>window.scrollTo({top:0,behavior:REDUCED()?"auto":"smooth"}));
  const scrollTop=sync=>window.scrollTo({top:0,behavior:sync||REDUCED()?"auto":"smooth"});
  const entRef=useRef(null),loadedRef=useRef(false);   // {v,c}: the tab panel that fades in once (after a session, or when the content replaces the skeleton)
  const start=spec=>{if(session&&!window.confirm("A session is still running. End it and start this one? Its answers are saved."))return;
    if(session){const l=liveRead();if(l)saveLeftover(bank,l,cards).then(()=>reloadLog());}
    entRef.current=null;revFrom.current=null;setRev(null);setLive(null);setSessOpen(true);setSession(Object.assign({key:Date.now()},withRisk(bank,m,spec)));top();};
  const startMock=()=>start(mockSpec(bank,m));
  const startPlan=which=>{if(!plan)return;const rest=plan.blocks.filter(b=>!b.exam);
    if(which==="mock"||!rest.length){startMock();return;}
    start({title:"Today",mode:"t",blocks:rest});};
  const logRevision=(target,ms)=>{
    const r={},d=lday();r["ch:"+target.ch]=d;if(target.key)r[target.key]=d;
    (target.subs||[]).forEach(s=>{r["sub:"+subKey(target.ch,s)]=d;});
    savePrefs({revised:r});
    if(ms>5000)queueBatch({day:d,session:{id:newId("rev-"),start:Date.now()-ms,end:Date.now(),activeMs:ms,mode:"rev",title:"Revision · "+target.name},events:[]}).then(()=>reloadLog());
  };
  // a revision remembers where it was opened, and Done / Skip go back there (view and scroll position)
  const viewRef=useRef(view);viewRef.current=view;
  // tab changes and the revision card run in a view transition (vt); plain: no transition (a revision opened as a session ends)
  const openRev=(t,plain)=>{revFrom.current={view:viewRef.current,y:window.scrollY};entRef.current=null;
    if(plain){setSessOpen(false);setRev(t);top();}else vt(()=>{setSessOpen(false);setRev(t);},{after:scrollTop});};
  const closeRev=()=>{const f=revFrom.current;revFrom.current=null;entRef.current=null;
    vt(()=>{setRev(null);if(f)setView(f.view);},{after:sync=>{if(f)window.scrollTo({top:f.y});else scrollTop(sync);}});};
  const go=k=>{entRef.current=null;vt(()=>{setSessOpen(false);setRev(null);revFrom.current=null;setView(k);});};
  const openMile=(id,anchor)=>setMile({id,anchor:anchor||null});
  const mileAct=kind=>{if(kind==="mock")startMock();else if(kind==="mistakes")go("mistakes");
    else{const gc=m&&plan?guideCtx(bank,m,plan):null;if(gc&&gc.rest.length)start({title:"Today",mode:"t",blocks:gc.rest});else startPlan();}};

  // Enter runs the one filled button of the screen ([data-primary]); the question screen has its own keys
  useEffect(()=>{
    const f=e=>{if(e.key!=="Enter"||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat)return;
      if(MENU_OPEN||document.querySelector("dialog[open]"))return;
      const t=e.target;if(t&&t.closest&&t.closest("button,a,input,select,textarea,summary,[role=tab],[role=radio],[role=switch],[role=menuitem],[contenteditable]"))return;
      if(document.querySelector("main .qstage"))return;
      const b=Array.from(document.querySelectorAll("main [data-primary]:not([disabled])")).find(x=>x.offsetParent!==null);
      if(b){e.preventDefault();b.click();}};
    window.addEventListener("keydown",f);return()=>window.removeEventListener("keydown",f);},[]);

  const b=buckets(cards);
  const recent=scoredTests(tests).slice(-3);   // a mock with English opened does not count (4.7)
  const avg=recent.length?recent.reduce((s,t)=>s+t.errors,0)/recent.length:null;
  const ready=recent.length>=3&&recent.every(t=>t.errors<=2);
  const n=b.drillable||1;
  const due=b.dueToday+b.dueAgain+b.review;
  const pending=outboxRead().length;

  let coach=null;
  if(!server)coach=link==="connecting"?null:
    h(EmptyState,{title:"The coach needs the server",text:"Today, Practice, Mistakes and Progress read the question list and your answer log from server.py. The Deck works without it.",
      action:{label:"Open the Deck",ghost:true,run:()=>go("deck")}});
  else if(bankErr)coach=h(EmptyState,{tone:"error",title:"The question list did not load",text:bankErr,
    action:{label:"Try again",run:()=>{setBankErr("");loadBank().then(setBank).catch(e=>setBankErr(String(e.message||e)));}}});
  const skel=shape=>coach||(!m?h(Skeleton,{shape}):null);
  const logBanner=server&&m&&logErr?h(Banner,{tone:"warn",action:{label:"Try again",run:()=>reloadLog()}},"Your answers did not load. The plan below may be out of date."):null;

  let main;
  // a session starts or ends: the new section fades up (.enter, a keyframe, not a view transition: V right after Enter must not be lost)
  const sessEl=!coach&&m&&session?h("section",{key:"s",hidden:!sessOpen||!!rev},h("div",{key:session.key,className:"enter",onAnimationEnd:settle("enter")},
    h(Session,{key:session.key,B:bank,m,spec:session,resume:session.resume,cards,saveCard,saveTest,savePrefs,prefs,say,
    plan,sugg,onSaved:()=>reloadLog(),onEnd:()=>{entRef.current={v:viewRef.current,c:"enter"};setSession(null);setSessOpen(true);setRound(r=>r+1);top();},
    onNext:spec=>{setRev(null);setLive(null);setSessOpen(true);setSession(Object.assign({key:Date.now()},withRisk(bank,m,spec)));top();},
    onRevise:t=>{setSession(null);setSessOpen(true);openRev(t,true);}}))):null;
  const backBar=session&&(!sessOpen||rev)?h("button.backbar",{type:"button",onClick:()=>{revFrom.current=null;setRev(null);setSessOpen(true);setView(v=>v==="deck"?"today":v);top();}},
    h("b",null,session.exam?"Mock exam running":"Session in progress")," · back to it",h(Icon,{d:ICON["chevron-right"],size:16})):null;
  if(!coach&&m&&rev)main=h(Revision,{B:bank,m,target:rev,savePrefs,
    onTest:(qs,ms)=>{logRevision(rev,ms);start({title:"Test me · "+rev.name,mode:"v",blocks:[{label:"Test me · "+rev.name,mode:"v",items:qs.map(qi=>({qi,mode:"v"}))}]});},
    onDone:ms=>{logRevision(rev,ms);closeRev();},doneLabel:"Done"});
  else if(session&&sessOpen)main=null;
  else{
  if(m&&!coach&&!loadedRef.current){loadedRef.current=true;if(!entRef.current)entRef.current={v:view,c:"loaded"};}
  const ent=k=>({className:entRef.current&&entRef.current.v===k?entRef.current.c:undefined,
    onAnimationEnd:e=>{if(e.target!==e.currentTarget)return;e.currentTarget.classList.remove("enter","loaded");entRef.current=null;}});
  main=[
    h("section",Object.assign({key:"t",id:"panel-today",hidden:view!=="today",role:"tabpanel","aria-labelledby":"tab-today"},ent("today")),skel("today")||h(React.Fragment,null,logBanner,h(Today,{B:bank,m,plan,sugg,startPlan,openPractice:true,openRev,savePrefs,prefs,goProgress:()=>go("progress"),
      live:session?null:live,resumeLive,endLive,start,reloadLog,openMile}))),
    h("section",Object.assign({key:"m",id:"panel-mistakes",hidden:view!=="mistakes",role:"tabpanel","aria-labelledby":"tab-mistakes"},ent("mistakes")),skel("rows")||h(Mistakes,{B:bank,m,start,openRev,saveCard,say,prefs,savePrefs})),
    h("section",Object.assign({key:"g",id:"panel-progress",hidden:view!=="progress",role:"tabpanel","aria-labelledby":"tab-progress"},ent("progress")),skel("cards")||h(CoachProgress,{B:bank,m,prefs,openSettings:()=>setSettingsOpen(true),avg,recentN:recent.length,ready,openMile})),
    h("section",Object.assign({key:"st",id:"panel-stats",hidden:view!=="stats",role:"tabpanel","aria-labelledby":"tab-stats"},ent("stats")),skel("cards")||(view==="stats"&&typeof StatsScreen==="function"?h(StatsScreen,{B:bank,m,plan,prefs,start}):null)),
    h("section",Object.assign({key:"d",id:"panel-deck",hidden:view!=="deck",role:"tabpanel","aria-labelledby":"tab-deck"},ent("deck")),
      h("div.deckhead",null,h("h2",null,"Deck"),
        h("div.road",{"aria-hidden":"true"},
          h("div.road-half",{style:{width:Math.round(100*(b.closed+b.review*.5+b.rightToday*.5+b.dueToday*.5)/n)+"%"}}),
          h("div.road-fill",{style:{width:Math.round(100*b.closed/n)+"%"}}),
          h("div.road-dash")),
        h("p.decknums",null,b.total+" cards: "+b.closed+" closed · "+b.rightToday+" right today"+(due?" · "+due+" due":"")+(b.notStarted?" · "+b.notStarted+" not started":"")+
          (b.blocked?" · "+b.blocked+" blocked (see Fix)":""))),
      h(Segmented,{label:"Deck",options:[["drill","Drill"],["fix",b.blocked?"Fix · "+b.blocked:"Fix"],["cards","Cards"],["add","Add"],["history","History"]],value:deckView,onChange:setDeckView}),
      h("div.deckbody",null,
        h(Drill,{visible:view==="deck"&&deckView==="drill",cards,byId,tests,saveCard,say,round,goFix:()=>setDeckView("fix")}),
        h(Fix,{visible:deckView==="fix",cards,saveCard,say}),
        h(Cards,{visible:deckView==="cards",cards,tests,saveCard,deleteCard,say}),
        h(Add,{visible:deckView==="add",cards,tests,saveCard,saveTest,say,onDone:()=>{setRound(r=>r+1);setDeckView("drill");}}),
        deckView==="history"?h("div.history",null,
          h("p.note",null,"Your old cards and the tests you logged by hand, from before the coach."),
          h(Progress,{visible:true,cards,tests,b,avg}),
          h("div.sect",null,h("h2",null,"Chapter drill scores (logged by hand)")),
          h(Chapters,{visible:true,chapters,saveChapter,deleteChapter,say})):null))];}

  const focusMode=!!(session&&sessOpen&&!rev);
  useEffect(()=>{document.documentElement.classList.toggle("qfocus",focusMode);},[focusMode]);
  useEffect(()=>{document.documentElement.classList.toggle("hasback",!!backBar);},[!!backBar]);   // eslint-disable-line
  return h("div",{className:"wrap"+(focusMode?" focusmode":"")},
    h(AppBar,{view,go,link,save,pending,theme,toggleTheme,textSize,cycleText,openSettings:()=>setSettingsOpen(true),
      dueDot:!!(m&&m.open.some(it=>it.due<=m.today)),blocked:b.blocked}),
    focusMode?null:h(ExamRoad,{m,onOpen:openMile}),
    h("main",null,backBar,sessEl,main),
    settingsOpen?h(SettingsSheet,{prefs,savePrefs,theme,setTheme,onClose:()=>setSettingsOpen(false)}):null,
    mile&&m?h(MilePanel,{key:mile.id,B:bank,m,id:mile.id,anchor:mile.anchor,onClose:()=>setMile(null),onAct:mileAct}):null,
    toast&&h("div",{className:"toast"+(toast.warn?" warn":""),role:"status",key:toast.k},toast.msg));
}

/* ============ Drill ============ */
function Drill({visible,cards,byId,tests,saveCard,say,round,goFix}){
  const [filter,setFilter]=useState(NO_FILTER);
  const testDate=useMemo(()=>{const m={};(tests||[]).forEach(t=>{m[t.id]=t.date;});return m;},[tests]);
  const dayOf=useCallback(c=>c.added||testDate[c.test]||null,[testDate]);
  const fits=useCallback(c=>matchFilter(c,filter)&&(!filter.day||dayOf(c)===filter.day)&&(!filter.test||c.test===filter.test),[filter,dayOf]);
  const [queue,setQueue]=useState([]);
  const [qi,setQi]=useState(0);
  const [verdict,setVerdict]=useState(null);   // {id,pick,right,dup}
  const [figName,setFigName]=useState("");
  const [drop,setDrop]=useState(false);
  const fileRef=useRef(null);
  const started=useRef(false);
  const [fOpen,setFOpen]=useState(()=>window.innerWidth>520);   // phone: filters start closed so the card is on the first screen

  const start=useCallback(()=>{
    setQueue(shuffle(cards.filter(c=>isDue(c)&&fits(c)).map(c=>c.id)));
    setQi(0);setVerdict(null);
  },[cards,fits]);

  useEffect(()=>{ if(!started.current){ if(cards.length){started.current=true;start();} } },[cards.length,start]);
  useEffect(()=>{ if(started.current)start(); },[filter,round]); // eslint-disable-line

  const id=queue[qi],cur=id?byId[id]:null;
  const finished=qi>=queue.length;
  useEffect(()=>{ if(!finished&&id&&!cur)setQi(q=>q+1); },[finished,id,cur]);
  useEffect(()=>{ setFigName(cur?(cur.figure||""):""); },[cur&&cur.id]); // eslint-disable-line
  const showV=!!(verdict&&cur&&verdict.id===cur.id);

  function answer(pick){
    if(!cur||showV)return;
    const t=today(),right=pick===cur.answer,d=days(cur);
    const next=Object.assign({},cur,{seen:(cur.seen||0)+1,last:t});
    let dup=false;
    if(right){ if(d.indexOf(t)>-1)dup=true; else next.correctDays=d.concat([t]); }
    else { next.wrong=(cur.wrong||0)+1; next.correctDays=[]; }
    setVerdict({id:cur.id,pick,right,dup});
    saveCard(next);
  }
  function next(){setQi(q=>q+1);setVerdict(null);
    if(window.innerWidth<=520)requestAnimationFrame(()=>{const el=document.querySelector(".card");if(el)el.scrollIntoView({block:"start",behavior:REDUCED()?"auto":"smooth"});});}
  useEffect(()=>{if(showV){const el=document.querySelector(".verdict");if(el)el.scrollIntoView({block:"nearest",behavior:REDUCED()?"auto":"smooth"});}},[showV]);
  async function attach(file){
    if(!cur)return;
    const d=await shrink(file);
    if(!d){say("Image too large — crop it tighter",true);return;}
    saveCard(Object.assign({},cur,{img:d}));say("Figure attached");
  }
  function flip(ans){
    // the card's stored answer was mine, not confirmed; the user says SIDA disagrees
    saveCard(Object.assign({},cur,{answer:ans,check:"sure",correctDays:[],wrong:0}));
    setVerdict(null);say(cur.id+" now marked "+(ans==="V"?"VERO":"FALSO")+" — progress on it reset");
  }

  useEffect(()=>{
    if(!visible)return;
    const onKey=e=>{
      if(e.metaKey||e.ctrlKey||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
      const k=e.key.toLowerCase();
      if(k==="v")answer("V");else if(k==="f")answer("F");
      else if((k==="enter"||k===" ")&&showV){e.preventDefault();next();}
    };
    const onPaste=e=>{const f=imageFromPaste(e);if(f&&cur){e.preventDefault();attach(f);}};
    document.addEventListener("keydown",onKey);document.addEventListener("paste",onPaste);
    return()=>{document.removeEventListener("keydown",onKey);document.removeEventListener("paste",onPaste);};
  });

  const open=cards.filter(isDue);
  const tc={},gc={};
  open.forEach(c=>{tc[c.topic]=(tc[c.topic]||0)+1;(c.tag||"").split(",").forEach(t=>{if(t&&t!=="?")gc[t]=(gc[t]||0)+1;});});
  const dayCounts={},testCounts={};
  open.forEach(c=>{const d=dayOf(c)||"";dayCounts[d]=(dayCounts[d]||0)+1;testCounts[c.test]=(testCounts[c.test]||0)+1;});
  const allDays=Array.from(new Set(cards.map(c=>dayOf(c)||""))).sort().reverse();
  const allTests=Array.from(new Set(cards.map(c=>c.test))).sort((a,b)=>{const ta=testDate[a]||"",tb=testDate[b]||"";return tb<ta?-1:tb>ta?1:a<b?1:-1;});
  const selects=h("div.filters",null,
    h("select",{value:filter.day||"","aria-label":"Day added",onChange:e=>setFilter(f=>Object.assign({},f,{day:e.target.value||null}))},
      h("option",{value:""},"Any day added"),
      allDays.map(d=>h("option",{key:d||"none",value:d},fmtDay(d)+(dayCounts[d]?" · "+dayCounts[d]+" due":" · none due")))),
    h("select",{value:filter.test||"","aria-label":"Test",onChange:e=>setFilter(f=>Object.assign({},f,{test:e.target.value||null}))},
      h("option",{value:""},"Any test"),
      allTests.map(t=>h("option",{key:t,value:t},t+(testDate[t]?" · "+fmtDay(testDate[t]):"")+(testCounts[t]?" · "+testCounts[t]+" due":" · none due")))));
  const anyFilter=filter.topic||filter.tag||filter.day||filter.test;
  const chips=h("div.chips",null,
    h("button.chip",{"aria-pressed":String(!anyFilter),onClick:()=>setFilter(NO_FILTER)},"all due",h("span.n",null,open.length)),
    Object.keys(gc).sort().map(t=>h("button.chip",{key:"t"+t,"aria-pressed":String(filter.tag===t),title:TAGS[t]||t,onClick:()=>setFilter(f=>Object.assign({},f,{topic:null,tag:f.tag===t?null:t}))},tagLabel(t),h("span.n",null,gc[t]))),
    Object.entries(tc).sort((a,b)=>b[1]-a[1]).map(([t,c])=>h("button.chip",{key:t,"aria-pressed":String(filter.topic===t),onClick:()=>setFilter(f=>Object.assign({},f,{tag:null,topic:f.topic===t?null:t}))},t,h("span.n",null,c))));

  let body;
  if(!cards.length){
    body=h("div.empty",null,h("strong",null,"Loading your deck…"),h("p",null,"If this stays, the page can't reach its data. Check the status line under the title."));
  }else if(finished){
    const bb=buckets(cards),left=cards.filter(c=>isDue(c)&&fits(c)).length;
    body=h("div.empty",null,
      h("strong",null,left?"Round finished":"Done for today"),
      bb.rightToday?h("p",null,h("b",null,bb.rightToday+" right today."),
        " Each needs one more correct answer on a different day to close."):null,
      left?h("p",null,left+" still due today"+(anyFilter?" in this selection":"")+"."):h("p",null,(anyFilter?"Nothing due in this selection. ":"Nothing else is due until tomorrow — ")+"cards you got right today are held back so you're not drilled on them twice in one day."),
      bb.blocked?h("p.note",null,bb.blocked+" cards are blocked: nobody has set their correct answer yet, so they can't be drilled."):null,
      h("div.nav-row",{style:{justifyContent:"center"}},
        left?h("button.btn",{onClick:start},"Next round ("+left+")"):null,
        bb.blocked?h("button.btn",{className:left?"ghost":"",onClick:goFix},"Fix "+bb.blocked+" blocked cards"):null,
        h("button.btn.ghost",{onClick:()=>{setQueue(shuffle(cards.filter(c=>c.answer!=="?"&&fits(c)).map(c=>c.id)));setQi(0);setVerdict(null);}},anyFilter?"Review everything in this selection":"Review everything")));
  }else if(cur){
    const dn=days(cur).length,left=2-days(cur).length;
    const bcls=p=>showV?" was"+(verdict.pick===p?(verdict.right?"-ok":"-no"):""):"";
    body=h("div",{className:"card"+(showV?(verdict.right?" ok":" no"):"")+(drop?" dropzone":""),
        onDragOver:e=>{if(hasFiles(e)){e.preventDefault();setDrop(true);}},onDragLeave:()=>setDrop(false),
        onDrop:e=>{if(hasFiles(e)){e.preventDefault();setDrop(false);attach(e.dataTransfer.files[0]);}}},
      h("div.meta",null,
        h("span.id",null,cur.id),h("span.badge",null,cur.topic),
        cur.tag&&cur.tag!=="?"?h("span.badge.tag",{title:tagFull(cur.tag)},tagLabel(cur.tag)):null,
        cur.check==="verify"?h("span.badge.ver",{title:"Answer set by Claude, not yet confirmed against SIDA"},"verify"):null,
        h("span.streak",{title:dn+" of 2 days"},h("span",{className:"pip"+(dn>=1?" on":"")}),h("span",{className:"pip"+(dn>=2?" on":"")}))),
      h("div.figwrap",null,
        cur.figure&&(showV||!cur.img)?h("div.figname",null,"sign: "+cur.figure):null,
        cur.img?h("img",{src:cur.img,alt:"Figure for "+cur.id}):null,
        (showV||(!cur.img&&needsFig(cur.question)))?h("div.figtools",null,
          h("button.mini",{onClick:()=>fileRef.current&&fileRef.current.click()},cur.img?"Replace image":"Add image"),
          cur.img?h("button.mini",{onClick:()=>{const c=Object.assign({},cur);delete c.img;saveCard(c);}},"Remove"):null,
          h("input",{type:"text",value:figName,onChange:e=>setFigName(e.target.value),placeholder:"What sign was it? e.g. divieto di sosta"}),
          h("button.mini",{onClick:()=>{saveCard(Object.assign({},cur,{figure:figName.trim()}));say("Sign name saved");}},"Save")):null,
        !cur.img&&(showV||needsFig(cur.question))?h("p.note",{style:{marginTop:6}},"Paste a screenshot (Cmd+V), drop one here, or use Add image."):null),
      h("p.q",null,cur.question,h(En,{qid:cur.qid})),
      h("div.answers",null,
        h("button",{className:"pick-v"+bcls("V"),disabled:showV,onClick:()=>answer("V")},"VERO",h("kbd",null,"V")),
        h("button",{className:"pick-f"+bcls("F"),disabled:showV,onClick:()=>answer("F")},"FALSO",h("kbd",null,"F"))),
      showV?h("div.verdict",null,
        h("div.vhead",null,h("strong",null,verdict.right?"Correct":"Wrong"),
          h("span.sub",null,verdict.right?(left<=0?"card closed":verdict.dup?"already counted today — come back tomorrow to close it":"one more day to close it")
                                       :"the answer is "+cur.answer+" — streak reset")),
        cur.rule?h("p.rule",{dangerouslySetInnerHTML:{__html:cur.rule}}):h("p.rule",{style:{color:"var(--ink-3)"}},"No rule written on this card yet."),
        cur.check==="verify"?h("div.flip",null,
          h("span.note",{style:{margin:0}},"This answer was set by Claude, not confirmed against SIDA. If SIDA says otherwise:"),
          h("button.mini",{onClick:()=>flip("V")},"It's VERO"),h("button.mini",{onClick:()=>flip("F")},"It's FALSO"),
          h("button.mini",{onClick:()=>{saveCard(Object.assign({},cur,{check:"sure"}));say("Marked confirmed");}},"Confirmed correct")):null):null,
      h("div.nav-row",null,
        showV?h("button.btn",{onClick:next},"Next ",h("kbd",{style:{opacity:.6}},"↵")):h("button.btn.ghost",{onClick:next},"Skip"),
        h("span.note",{style:{margin:0}},(qi+1)+" / "+queue.length)),
      h("input",{ref:fileRef,type:"file",accept:"image/*",hidden:true,onChange:e=>{const f=e.target.files&&e.target.files[0];if(f)attach(f);e.target.value="";}}));
  }else{
    body=h("div.empty",null,h("strong",null,"…"));
  }
  const fLabel=[filter.tag&&tagLabel(filter.tag),filter.topic,filter.day&&fmtDay(filter.day),filter.test].filter(Boolean).join(" · ");
  const fbar=h("button.fbar",{"aria-expanded":String(fOpen),onClick:()=>setFOpen(o=>!o)},
    h("span",null,h("b",null,open.length+" due"),anyFilter?" · showing "+fLabel:""),h("span.fbar-t",null,fOpen?"Hide filters":"Filters"));
  const everything=cards.filter(c=>c.answer!=="?"&&fits(c));
  const allBtn=h("button.mini",{title:"Drill every card"+(anyFilter?" in this selection":"")+", due or not",
    onClick:()=>{setQueue(shuffle(everything.map(c=>c.id)));setQi(0);setVerdict(null);say("Full revision: "+everything.length+" cards");}},"All "+everything.length);
  return h("section",{hidden:!visible,role:"tabpanel"},h("div.fbarrow",null,fbar,allBtn),fOpen?selects:null,fOpen?chips:null,fOpen&&Object.keys(gc).length?tagLegend():null,body);
}
