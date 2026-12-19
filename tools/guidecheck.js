// Guide checks: the notes shown for a question are about its subtopic, and the day state of Today.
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
new Function('ctx','localStorage','fetch',pre+js.slice(start,end)+';'+notesSrc+';Object.assign(ctx,{indexBank,buildModel,todayPlan,dayState,notesFor,stems,setNotes:n=>{NOTES=n;}});')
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
console.log(fails?fails+' FAILED':'all ok');process.exit(fails?1:0);
