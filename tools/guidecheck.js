// Guide checks: the notes shown for a question are about its subtopic, the day state of Today, and the reading marks.
// node tools/guidecheck.js patente-web.html bank/quiz.json bank/notes.json
const fs=require('fs'),[,,path,bankPath,notesPath]=process.argv;
const html=fs.readFileSync(path,'utf8');
const js=html.slice(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>'));
// the same model slice as modeltest.js, plus the notes helpers
const start=js.indexOf('/* ============ Coach:'),end=js.indexOf('/* ============ Coach screens');
const pre=js.slice(js.indexOf('function shuffle'),js.indexOf('function matchFilter'))+js.slice(js.indexOf('const MONTHS'),js.indexOf('function fmtDay'))+
  'const isChapter=t=>/^CH[-_ ]/i.test(t.id||"");const examTests=ts=>ts.filter(t=>!isChapter(t));';
const notesSrc=js.slice(js.indexOf('/* rule notes:'),js.indexOf('/* the revision card'));
const ctx={};
new Function('ctx','localStorage','fetch',pre+js.slice(start,end)+';'+notesSrc+';Object.assign(ctx,{indexBank,buildModel,todayPlan,dayState,notesFor,stems,markRe,markSplit,markUnits,foundLine,readingCause,MARK_CLASS,GLOSS,WORDLINE_ONLY,setNotes:n=>{NOTES=n;}});')
  (ctx,{getItem:()=>null,setItem:()=>{}},null);
const Q=JSON.parse(fs.readFileSync(bankPath,'utf8')),N=JSON.parse(fs.readFileSync(notesPath,'utf8'));
ctx.setNotes(N);
let fails=0;const check=(name,ok,info)=>{console.log((ok?'ok   ':'FAIL ')+name+(info!==undefined?'  ('+info+')':''));if(!ok)fails++;};

// notes: every hit shares a word with the subtopic in its title
let bad=[],hits=0;
Q.chapters.forEach((c,ci)=>c.subs.forEach(s=>{const ks=new Set(ctx.stems(s));
  ctx.notesFor(ci,[s]).hit.forEach(r=>{hits++;if(!ctx.stems(r.title).some(k=>ks.has(k)))bad.push(s+' -> '+r.title);});}));
check('every note shown for a subtopic has a title about it',!bad.length,bad.length?bad.slice(0,3).join(' | '):hits+' hits over '+Q.chapters.reduce((a,c)=>a+c.subs.length,0)+' subtopics');
const ds=Q.chapters.findIndex(c=>c.subs.indexOf('Divieto sosta')>-1);
const dHit=ds<0?[]:ctx.notesFor(ds,['Divieto sosta']).hit.map(r=>r.title);
check('"Divieto sosta" finds its note',ds>-1&&dHit.length>0,dHit.join(' | '));
check('"Divieto sosta" does not return the sign-shape table (delineatori)',!dHit.some(t=>/shape/i.test(t)));

// day state: resume > done > first > midday > fresh
const B=ctx.indexBank(Q,{words:[]});
const now=Date.now(),day=864e5,prefs={revise:true,budget:25,buffer:7,hidden:{},revised:{},tags:{}};
const doc=ev=>[{day:'2026-12-18',sessions:{x:{id:'x',activeMs:60000}},events:ev}];
const ev=(qi,ok,ago,mode)=>[B.q[qi][5],ok,20000,0,mode||'p',now-ago*day,'x'];
const sida=B.byCh[0].slice(0,20).map(qi=>ev(qi,0,90,'sd')),own=sida.concat([ev(B.byCh[1][0],1,0)]);
const mS=ctx.buildModel(B,doc(sida),[],[],[],prefs),mO=ctx.buildModel(B,doc(own),[],[],[],prefs);
const live={ans:{0:{pick:'V'}}},gc=(mins,done)=>({mins,done});
check('dayState: only SIDA imports → first',ctx.dayState(mS,null,null,gc(0,false))==='first');
check('dayState: own answers, no minutes today → fresh',ctx.dayState(mO,null,null,gc(0,false))==='fresh');
check('dayState: some minutes today → midday',ctx.dayState(mO,null,null,gc(12,false))==='midday');
check('dayState: budget reached → done',ctx.dayState(mO,null,null,gc(26,true))==='done');
check('dayState: an unfinished session wins over done → resume',ctx.dayState(mO,null,live,gc(26,true))==='resume');
check('dayState: a saved session with no answers is not resume',ctx.dayState(mO,null,{ans:{}},gc(5,false))==='midday');
check('dayState: done wins over first',ctx.dayState(mS,null,null,gc(30,true))==='done');

// reading marks: markText itself, run with a stand-in h(), over every statement of the bank
const mtSrc=js.slice(js.indexOf('function markText'),js.indexOf('const markLegend'));
const mk={};new Function('mk','h','markSplit','markUnits',mtSrc+';mk.markText=markText;')(mk,(tag,props,...kids)=>({tag,props,kids}),ctx.markSplit,ctx.markUnits);
const flat=n=>n==null?'':typeof n==='string'?n:Array.isArray(n)?n.map(flat).join(''):flat(n.kids);
const marked=n=>n==null||typeof n==='string'?[]:Array.isArray(n)?[].concat(...n.map(marked)):n.tag==='mark'?[flat(n.kids)]:[].concat(...n.kids.map(marked));
const mkWords=t=>marked(mk.markText(t,'on',true,'it'));
let changed=[],thrown=[],withMark=0,nonInside=[],findBad=[];
Q.q.forEach(q=>{const t=q[1];try{
  const out=mk.markText(t,'on',true,'it');if(flat(out)!==t)changed.push(q[5]);
  const f=mk.markText(t,'on',false,'it',{picked:new Set([0,1,2]),toggle:()=>{}});if(flat(f)!==t)findBad.push(q[5]);
  const ws=marked(out);if(ws.length)withMark++;
  // "non" inside a word (nonché, nonostante…) must never be marked
  ws.forEach(w=>{if(!ctx.MARK_CLASS[w.toLowerCase().replace(/\s+/g,' ')])nonInside.push(q[5]+':'+w);});
  let at=0;ctx.markSplit(t,'it').forEach(p=>{if(p.cls&&(/\p{L}/u.test(t[at-1]||'')||/\p{L}/u.test(t[at+p.t.length]||'')))nonInside.push(q[5]+':'+p.t);at+=p.t.length;});
}catch(e){thrown.push(q[5]+': '+e.message);}});
check('markText: no statement throws',!thrown.length,thrown.slice(0,2).join(' | '));
check('markText: every statement is unchanged once the marks are stripped',!changed.length,changed.length?changed.slice(0,5).join(', '):Q.q.length+' statements');
check('markText in the Reading block (tappable words) keeps the text too',!findBad.length,findBad.slice(0,5).join(', '));
check('markText: only listed words are marked, never "non" inside a word',!nonInside.length,nonInside.slice(0,5).join(', '));
console.log('     '+withMark+' of '+Q.q.length+' statements get at least one mark ('+Math.round(100*withMark/Q.q.length)+'%)');
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
check('marks "non" in "non consente"',eq(mkWords('Il segnale non consente la sosta'),['non']));
check('"nonché", "nonostante", "maiuscolo", "solidi", "mainly" are not marked',eq(mkWords('Nonché nonostante il maiuscolo, i solidi e mainly ognuno.'),[]));
check('marks "né" and a capital "Non"',eq(mkWords('Non è consentito né sostare né fermarsi'),['Non','né','né']));
check('"può", "deve", "anche" are word-line only',eq(mkWords('Il conducente può e deve anche rallentare'),[]));
check('"in ogni caso" is one unit, also across a line break',eq(mkWords('Si deve in ogni\ncaso dare la precedenza'),['in ogni\ncaso']));
check("apostrophes: \"nessun'altra\", \"c'è sempre\", \"l'auto non\"",eq(mkWords("Nessun'altra via: c'è sempre l'auto non ferma"),['Nessun','sempre','non']));
check('accents: "purché", "perché" (not né)',eq(mkWords('Si può purché sia lento, perché è vietato'),['purché']));
check('curly apostrophe: "dell’ogni" marks ogni',eq(mkWords('dell’ogni veicolo'),['ogni']));
const B2=ctx.indexBank(Q,{words:[]}),ws=B2.wordStats||{};
check('wordStats.solo: at least 30 statements, about 75% false',ws.solo&&ws.solo.n>=30&&Math.abs(ws.solo.f/ws.solo.n-0.75)<0.1,ws.solo?ws.solo.f+' of '+ws.solo.n+' false':'missing');
check('wordStats.non is below 60% false (no percentage sentence)',ws.non&&ws.non.f/ws.non.n<0.6,ws.non?Math.round(100*ws.non.f/ws.non.n)+'%':'missing');
{const qs=B2.q.find(q=>/(^|[^\p{L}])solo(?![\p{L}])/iu.test(q[1])&&!/(^|[^\p{L}])(non|né|senza|neanche|nemmeno|neppure)(?![\p{L}])/iu.test(q[1]));
 const c=ctx.readingCause(qs,B2);check('readingCause: "solo" gives the abs line with a percentage',c&&c.word==='solo'&&c.cls==='abs'&&c.pct>=60,c&&c.pct);
 const qn=B2.q.find(q=>/(^|[^\p{L}])non(?![\p{L}])/iu.test(q[1])&&/(^|[^\p{L}])sempre(?![\p{L}])/iu.test(q[1]));
 const cn=ctx.readingCause(qn,B2);check('readingCause: with "non" and "sempre" the neg line wins',!qn||(cn&&cn.word==='non'&&cn.pct===null));}
{const t='Il segnale non consente la sosta solo nei giorni festivi',u=ctx.markUnits(t),mi=u.filter(x=>x.cls).map(x=>x.i);
 check('foundLine counts the marked words picked',ctx.foundLine(new Set([mi[0],0]),t)==='You found 1 of 2 trap words.'&&ctx.foundLine(new Set(),'Il segnale vieta la sosta')===null&&ctx.foundLine(new Set([1]),'Il segnale vieta la sosta')==='No trap words in this one.');}
console.log(fails?fails+' FAILED':'all ok');process.exit(fails?1:0);
