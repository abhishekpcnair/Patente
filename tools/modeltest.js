// Model checks with synthetic logs: run the page's pure functions (js/model.js) in Node.
// node tools/modeltest.js patente-web.html bank/quiz.json   (exit code 1 on any failure)
// The model is docs/EVALUATION-MODEL.md, "Final decision": readiness from app mocks only, question risk, closing rules, today's plan.
const fs=require('fs'),bankPath=process.argv[3];
const js=require('./pagejs')(process.argv[2]);
const start=js.indexOf('/* ============ Coach:'),end=js.indexOf('/* ============ Coach screens');
if(start<0||end<0){console.log('FAIL model block not found in the page script');process.exit(1);}
const pre=js.slice(js.indexOf('function shuffle'),js.indexOf('function matchFilter'))+js.slice(js.indexOf('const MONTHS'),js.indexOf('function fmtDay'))+
  'const isChapter=t=>/^CH[-_ ]/i.test(t.id||"");const examTests=ts=>ts.filter(t=>!isChapter(t));';
const ctx={};
new Function('ctx','localStorage','fetch',pre+js.slice(start,end)+';Object.assign(ctx,{indexBank,buildModel,readiness,questionRisk,chapterRates,subValue,'+
  'buildMistakes,sidaQueue,todayPlan,extraBlocks,bookingChecks,bookLine,milestones,examDraw,timeLeft,DOUBLE,EXAM_N,SCHOOL_OK,lday,addDays,'+
  'sidaPrior,betaBinomQuant,romeDay,pickFrom,siblings,hardOrder});')(ctx,{getItem:()=>null,setItem:()=>{}},null);
const B=ctx.indexBank(JSON.parse(fs.readFileSync(bankPath,'utf8')),{words:[]});
let fails=0,count=0;const check=(name,ok,info)=>{count++;console.log((ok?'ok   ':'FAIL ')+name+(info!==undefined?'  ('+info+')':''));if(!ok)fails++;};
const safe=(name,f)=>{try{f();}catch(e){check(name+' (threw)',false,e.stack.split('\n').slice(0,2).join(' | '));}};

const now=Date.now(),day=864e5,T0=Date.parse(ctx.lday(now)+'T00:00:00');
const tToday=(k=0)=>now-Math.min(60000,(now-T0)/2)+k;           // a moment earlier today, even just after midnight
const today=ctx.lday(now),dAgo=k=>ctx.addDays(today,-k);
const qid=qi=>B.q[qi][5],sk=qi=>B.q[qi][0]+':'+B.q[qi][4];
const ev=(qi,ok,ts,mode,sid)=>[qid(qi),ok,20000,0,mode||'p',ts,sid||'s1'];
const own=(qi,ok,ago)=>ev(qi,ok,ago===0?tToday():now-ago*day,'p','s1');
const sida=(qi,ok,ago,sid)=>ev(qi,ok,now-ago*day,'sd',sid||'SIDA-T-B1');
// events -> one log document per day (sessions with their minutes), oldest first
const docs=(events,extraSes)=>{const by={};events.forEach(e=>{const d=ctx.lday(e[5]);const x=by[d]||(by[d]={day:d,sessions:{},events:[]});x.events.push(e);
    if(!x.sessions[e[6]])x.sessions[e[6]]={id:e[6],activeMs:e[4]==='sd'?0:60000,estimated:e[4]==='sd'||undefined};});
  (extraSes||[]).forEach(s=>{const d=s.day||today;const x=by[d]||(by[d]={day:d,sessions:{},events:[]});x.sessions[s.id]=s;});
  return Object.values(by).sort((a,b)=>a.day.localeCompare(b.day));};
const prefs={budget:45,buffer:21,hidden:{},revised:{},tags:{}};
const model=(events,tests,extraSes,cards)=>ctx.buildModel(B,docs(events,extraSes),[],cards||[],tests||[],prefs);
const mock=(i,date,errors,x)=>Object.assign({id:'MOCK-'+i,date,errors,order:i,secs:900,fresh:true,timed:true,missed:[],missedSubs:[]},x||{});
// checked questions handed out once each, so the synthetic cases never share a question
const CK=B.checked.filter(i=>!B.q[i][3]);let cur=0;const fresh=n=>{const a=CK.slice(cur,cur+n);cur+=n;return a;};
const near=(a,b,eps)=>Math.abs(a-b)<=eps;

/* ---- the bank: ministry quota and mock draw ---- */
safe('quota',()=>{const sum=B.quota.reduce((a,b)=>a+b,0);
  check('quota follows the ministry table (30, doubles on 5 chapters)',sum===30&&ctx.DOUBLE.every(c=>B.quota[c]===2),ctx.DOUBLE.map(c=>B.chapters[c].name).join(', '));
  let ok=true;for(let r=0;r<200;r++){const d=ctx.examDraw(B),c=B.chapters.map(()=>0);d.forEach(i=>c[B.q[i][0]]++);if(d.length!==30||new Set(d).size!==30||c.some((n,i)=>n!==B.quota[i]))ok=false;}
  check('200 mocks: 30 different questions, exactly the ministry count per chapter',ok);});
safe('examDraw unseen',()=>{
  // chapter 0: everything answered today except 3 never-seen and 2 seen 20 days ago; the draw takes its one question from those 5
  const ch0=B.checked.filter(i=>B.q[i][0]===0),plain=ch0.filter(i=>!B.q[i][3]),keep=plain.slice(0,3),old=plain.slice(3,5);
  const e=[];ch0.forEach(i=>{if(keep.indexOf(i)>-1)return;e.push(old.indexOf(i)>-1?own(i,1,20):own(i,1,0));});
  const m=model(e);let ok=true,bad=0;
  for(let r=0;r<100;r++){const d=ctx.examDraw(B,m),p=d.filter(i=>B.q[i][0]===0);if(d.length!==30||p.length!==1)ok=false;else if(keep.concat(old).indexOf(p[0])<0)bad++;}
  check('a mock prefers questions not seen in the last 14 days',ok&&bad===0,bad+' of 100 draws took a question seen lately');
  const all=model(ch0.map(i=>own(i,1,0)));let cnt=0;for(let r=0;r<20;r++)cnt+=ctx.examDraw(B,all).filter(i=>B.q[i][0]===0).length;
  check('…and still fills the quota when every question was seen lately',cnt===20,cnt+' of 20');});

/* ---- question risk ---- */
safe('risk',()=>{
  const [qa,qb,qc,qd]=fresh(4);
  const m0=model([]),th=m0.theta;
  check('no mocks: theta is the September prior (0.21)',near(th,0.21,1e-9),th.toFixed(4));
  const r0=ctx.questionRisk(B,m0,qa);
  check('unseen question: risk = theta',near(r0.p,th,1e-9)&&/^New/.test(r0.why),r0.p.toFixed(3)+' · '+r0.why);
  const m1=model([sida(qa,0,100),own(qb,1,0),own(qc,0,0),sida(qd,0,100),own(qd,1,0)]);
  const ra=ctx.questionRisk(B,m1,qa),rb=ctx.questionRisk(B,m1,qb),rc=ctx.questionRisk(B,m1,qc),rd=ctx.questionRisk(B,m1,qd);
  check('one SIDA miss: about 0.40',ra.p>0.38&&ra.p<0.44&&/^Missed on SIDA in [A-Z][a-z]{2}$/.test(ra.why),ra.p.toFixed(3)+' · '+ra.why);
  check('one own right today: 0.07-0.10',rb.p>=0.06&&rb.p<=0.10&&rb.why==='Right 1× here',rb.p.toFixed(3)+' · '+rb.why);
  check('wrong here raises it above theta',rc.p>th+0.15&&rc.why==='Wrong 1× here',rc.p.toFixed(3)+' · '+rc.why);
  check('SIDA miss then right here: in between, both reasons',rd.p<ra.p&&rd.p>rb.p&&/Missed on SIDA/.test(rd.why)&&/right 1× here/.test(rd.why),rd.p.toFixed(3)+' · '+rd.why);
  const m2=model([sida(qa,0,100),sida(qa,0,90,'SIDA-T-C1')]);const r2=ctx.questionRisk(B,m2,qa);
  check('missed twice on SIDA: the why says so',/\(2 times\)/.test(r2.why),r2.why);
  const m3=model([own(qc,0,63)]);
  check('an own error 63 days old weighs 1/8',near(ctx.questionRisk(B,m3,qc).p,1/(1+Math.exp(-(Math.log(th/(1-th))+1.2/8))),1e-6));});

/* ---- school sheets (SIDA-S-*) are dropped while SCHOOL_OK is false ---- */
safe('school',()=>{
  const qs=fresh(6),c=B.q[qs[0]][0];
  const m=model(qs.map((qi,k)=>sida(qi,0,100,'SIDA-S-'+(k+1))));
  check('SCHOOL_OK is false',ctx.SCHOOL_OK===false);
  check('school events are not in ev',m.ev.length===0&&m.evAll.length===6,m.ev.length+' of '+m.evAll.length);
  check('school events are not in the rule rates',Object.values(m.R.sub).every(x=>!x.sn)&&m.R.sidaN.every(n=>n===0));
  check('school events make no mistakes and no checks',m.M.items.length===0&&m.checks.length===0);
  check('…and leave the risk at theta',near(ctx.questionRisk(B,m,qs[0]).p,m.theta,1e-9));
  const R=ctx.chapterRates(B,qs.map((qi,k)=>sida(qi,0,100,'SIDA-S-'+k)),now,0.21);
  check('chapterRates drops them by itself too',R.sidaN[c]===0);});

/* ---- readiness: beta-binomial on app mocks ---- */
safe('readiness',()=>{
  const r0=ctx.readiness([],now);
  check('no mocks: the prior, E 6.3',near(r0.E,6.3,1e-9)&&r0.prior&&r0.k===0,r0.E.toFixed(2)+' ('+r0.Elo.toFixed(1)+'-'+r0.Ehi.toFixed(1)+')');
  const five=[1,2,3,4,5].map(i=>mock(i,today,2)),four=five.slice(0,4);
  const r4=ctx.readiness(four,now),r5=ctx.readiness(five,now);
  check('4 app mocks: the prior still pulls up',r4.prior&&r4.E>2.05,r4.E.toFixed(2));
  check('5th app mock: prior weight gone (E = the mocks)',!r5.prior&&near(r5.E,2,1e-9),r5.E.toFixed(3));
  check('prior fades 0.6 mock per app mock',near(ctx.readiness([mock(1,today,0)],now).a,18.9*2.4/3,1e-9));
  const extra=[mock(9,today,20,{aided:true}),{id:'SIDA-C3',date:today,errors:20,order:9},{id:'EXAM-3',date:today,errors:20},{id:'CH-1',date:today,errors:20}];
  const rx=ctx.readiness(four.concat(extra),now);
  check('aided mocks and non-MOCK tests are ignored',rx.k===4&&near(rx.E,r4.E,1e-9),rx.k+' counted, E '+rx.E.toFixed(2));
  const old=ctx.readiness([1,2,3,4,5].map(i=>mock(i,dAgo(14),2)).concat([mock(6,today,8)]),now);
  check('a mock 14 days old weighs about half (age counted from its noon)',near(old.E,30*(5*0.5*2+8)/(5*0.5*30+30),0.1),old.E.toFixed(2));
  let inRange=true,prev=2,dec=true;const rows=[];
  for(let e=0;e<=12;e++){const r=ctx.readiness([1,2,3,4,5,6].map(i=>mock(i,dAgo(i),e)),now);
    if(!(r.Elo<=r.E&&r.E<=r.Ehi&&r.pLo<=r.p+1e-4&&r.p<=r.pHi+1e-4))inRange=false;if(r.p>prev+1e-12)dec=false;prev=r.p;rows.push(r.E.toFixed(1)+':'+r.p.toFixed(2));}
  check('80% range contains E (errors and pass chance)',inRange&&r0.Elo<=r0.E&&r0.E<=r0.Ehi);
  check('pass chance falls as E rises',dec,rows.filter((_,i)=>i%3===0).join(' '));
  check('no mocks: pass chance about 11%',r0.p>0.05&&r0.p<0.2,r0.p.toFixed(3));});

/* ---- chapter levels: own answers only, from 40 ---- */
safe('chapter level',()=>{
  const c=3,q39=B.byCh[c].slice(0,39),q40=B.byCh[c].slice(0,40);
  const m39=model(q39.map(qi=>own(qi,0,1))),m40=model(q40.map(qi=>own(qi,0,1)));
  check('39 own answers (all wrong): chapter level = theta',m39.R.pc[c]===m39.theta&&m39.R.rawC[c]===39,m39.R.pc[c].toFixed(3));
  check('40 own answers: own level, shrunk to theta',m40.R.pc[c]>m40.theta&&near(m40.R.pc[c],(39.4+40*0.21)/(79.4+0.6),0.03),m40.R.pc[c].toFixed(3));
  const rk=ctx.questionRisk(B,m40,B.byCh[c][60]),rk39=ctx.questionRisk(B,m39,B.byCh[c][60]);
  check('the chapter term enters the risk only from 40',near(rk39.p,m39.theta,1e-9)&&near(rk.p,m40.R.pc[c],1e-9),rk39.p.toFixed(3)+' -> '+rk.p.toFixed(3));
  const ms=model(B.byCh[2].slice(0,100).map(qi=>sida(qi,0,100)));
  check('SIDA answers never set a chapter level',ms.R.pc[2]===ms.theta&&ms.R.rawC[2]===0);
  const mr=model(q40.map(qi=>ev(qi,0,now-day,'r','rv')));
  check('review answers (r) leave the rates alone',mr.R.rawC[c]===0&&mr.M.items.length===40);});

/* ---- closing old mistakes ---- */
safe('closing',()=>{
  const it=(m,qi)=>m.M.byQi[qi];
  const [a]=fresh(1);
  check('SIDA miss alone: a check',it(model([sida(a,0,100)]),a).check);
  const ca=it(model([sida(a,0,100),own(a,1,0)]),a);
  check('one right here closes an old SIDA miss',ca.closed&&!ca.check);
  const cw=it(model([sida(a,0,100),own(a,0,0)]),a);
  check('wrong here instead: a normal open mistake',!cw.closed&&!cw.check&&cw.today);
  const [b]=fresh(1),aw=[sida(b,0,120),sida(b,0,100,'SIDA-C3')];
  const b0=it(model(aw),b);
  check('wrong every time on SIDA: always-wrong, mock origin',b0.always&&b0.origin==='mock'&&b0.check);
  check('always-wrong: one right is not enough',it(model(aw.concat([own(b,1,0)])),b).check);
  check('always-wrong: two right the same day are not enough',it(model(aw.concat([own(b,1,0),ev(b,1,tToday(1),'p','s1')])),b).check);
  check('always-wrong: two right on different days close it',it(model(aw.concat([own(b,1,3),own(b,1,0)])),b).closed);
  // 4 different questions right in a row on the rule close single misses there
  const key=Object.keys(B.bySub).find(k=>B.bySub[k].filter(i=>B.q[i][6]&&CK.indexOf(i)>=cur).length>=8);
  const pool=B.bySub[key].filter(i=>B.q[i][6]&&CK.indexOf(i)>=cur).slice(0,7);pool.forEach(i=>{CK.splice(CK.indexOf(i),1);});
  const [x,o1,o2,o3,o4,o5]=pool;
  const run=(oks)=>it(model([sida(x,0,100)].concat([o1,o2,o3,o4,o5].slice(0,oks.length).map((q,k)=>own(q,oks[k],5-k)))),x);
  check('4 different right in a row on the rule close a single miss',run([1,1,1,1]).closed,key);
  check('3 right are not enough',run([1,1,1]).check);
  check('a wrong among the last 4: not closed',run([1,1,0,1]).check);
  check('wrong first, then 4 right: closed',run([0,1,1,1,1]).closed);
  const runA=it(model(aw.concat([own(o1,1,4),own(o2,1,3),own(o3,1,2),own(o4,1,1)])),b);
  check('…but not an always-wrong one',runA.check);
  const [c,d,e]=fresh(3);
  const lc=it(model([sida(c,0,100),sida(c,1,90,'SIDA-C7')]),c);
  check('a later right on SIDA closes it',lc&&lc.closed&&!lc.check);
  check('a right on SIDA before the miss does not',it(model([sida(c,1,110,'SIDA-C7'),sida(c,0,100)]),c).check);
  check('a single miss on a group-A topic sheet is closed',it(model([sida(d,0,200,'SIDA-T-A*3')]),d).closed);
  check('…two misses there are not',it(model([sida(e,0,200,'SIDA-T-A*3'),sida(e,0,190,'SIDA-T-A*4')]),e).check);});

/* ---- order of the old SIDA mistakes ---- */
safe('sidaQueue',()=>{
  const [aw,mk,t1,t2,t3]=fresh(5);
  const m=model([sida(t1,0,200,'SIDA-T-B1'),sida(t2,0,60,'SIDA-T-K2'),sida(t3,0,130,'SIDA-T-F1'),sida(mk,0,100,'SIDA-C9'),sida(aw,0,210,'SIDA-T-C1'),sida(aw,0,205,'SIDA-T-D1')]);
  const q=ctx.sidaQueue(B,m).map(it=>it.qi);
  check('always-wrong, then mock origin, then topic sheets latest first',JSON.stringify(q)===JSON.stringify([aw,mk,t2,t3,t1]),q.map(i=>[aw,mk,t1,t2,t3].indexOf(i)).join(','));});

/* ---- today's plan ---- */
const flatQ=pl=>pl.blocks.reduce((a,b)=>a.concat(b.items.filter(x=>x.qi!==undefined).map(x=>x.qi)),[]);
safe('todayPlan',()=>{
  const p0=ctx.todayPlan(B,model([]));
  check('first day: the mock first, then at least 15 new questions',p0.blocks[0].id==='mock'&&p0.blocks[0].exam&&p0.blocks[1].id==='fresh'&&p0.blocks[1].items.length>=15,p0.blocks.map(b=>b.id+':'+(b.exam?30:b.items.length)).join(' '));
  check('first day: 30 practice questions',p0.blocks[1].items.length===30,p0.blocks[1].items.length);
  // rich day: 2 errors today, 15 mistakes due, 20 old SIDA misses
  const errs=fresh(1).concat(CK.slice(cur).filter(i=>B.q[i][0]!==B.q[CK[cur-1]][0]).slice(0,1));CK.splice(CK.indexOf(errs[1]),1);const due=fresh(15),old=fresh(20);
  const e=errs.map(qi=>own(qi,0,0)).concat(due.map(qi=>own(qi,0,3)),old.map(qi=>sida(qi,0,100)));
  const m=model(e),pl=ctx.todayPlan(B,m),ids=pl.blocks.map(b=>b.id),blk=id=>pl.blocks.find(b=>b.id===id)||{items:[]};
  check('order: mock, today\'s errors, due again, old SIDA, new',JSON.stringify(ids)==='["mock","errs","rev","sida","fresh"]',ids.join(','));
  const es=blk('errs').items;
  check('today\'s errors: 3 other questions on each rule',es.length===6&&errs.every(qi=>es.filter(x=>sk(x.qi)===sk(qi)).length===3)&&es.every(x=>errs.indexOf(x.qi)<0),es.length);
  check('due re-asks: at most 10',blk('rev').items.length===10&&blk('rev').items.every(x=>due.indexOf(x.qi)>-1),blk('rev').items.length);
  check('old SIDA misses: 10',blk('sida').items.length===10&&blk('sida').items.every(x=>old.indexOf(x.qi)>-1),blk('sida').items.length);
  const fr=blk('fresh').items,per={};fr.forEach(x=>{per[sk(x.qi)]=(per[sk(x.qi)]||0)+1;});
  check('new questions: at least 15, none answered here before (old SIDA misses may join), at most 4 per rule',fr.length>=15&&Math.max(...Object.values(per))<=4&&fr.every(x=>!(m.byQ[qid(x.qi)]||[]).some(e=>e[4]!=='sd')),fr.length+' new, max '+Math.max(...Object.values(per))+' per rule');
  const all=flatQ(pl);
  check('no question twice across the blocks',new Set(all.map(qid)).size===all.length,all.length+' questions');
  check('today\'s wrong questions are not asked again today',errs.every(qi=>all.indexOf(qi)<0));
  const pm=ctx.todayPlan(B,model(e,[mock(1,today,4)]));
  check('an app mock today: no mock block',!pm.blocks.some(b=>b.exam)&&pm.blocks[0].id==='errs',pm.blocks.map(b=>b.id).join(','));
  check('an aided mock today counts too',!ctx.todayPlan(B,model(e,[mock(1,today,4,{aided:true})])).blocks.some(b=>b.exam));
  check('a mock yesterday: mock again today',ctx.todayPlan(B,model(e,[mock(1,dAgo(1),4)])).blocks[0].id==='mock');
  const few=ctx.todayPlan(B,model(old.slice(0,3).map(qi=>sida(qi,0,100))));
  check('few re-asks: new questions fill up to 30',few.blocks.find(b=>b.id==='fresh').items.length===27,few.blocks.map(b=>b.id+':'+(b.exam?30:b.items.length)).join(' '));});

/* ---- extra blocks after the daily budget ---- */
safe('extraBlocks',()=>{
  const er=CK.slice(cur).find(i=>B.bySub[sk(i)].filter(j=>B.q[j][6]).length>=20);CK.splice(CK.indexOf(er),1);const old=fresh(25);   // a rule with room for siblings and more
  const rule=Object.keys(B.bySub).find(k=>B.bySub[k].filter(i=>B.q[i][6]).length>=12&&k.split(':')[0]!==String(B.q[er][0]));
  const e=[own(er,0,0)].concat(old.map(qi=>sida(qi,0,100)));
  const tests=[mock(1,dAgo(3),4,{missedSubs:[rule]}),mock(2,dAgo(2),3,{missedSubs:[rule]}),mock(3,today,3)];
  const ses=(endAgoMin,mins)=>[{id:'mx',mode:'x',start:now-endAgoMin*60000-20*60000,end:now-endAgoMin*60000,activeMs:mins*60000}];
  const run=(t,s)=>{const m=model(e,t,s);return ctx.extraBlocks(B,m,ctx.todayPlan(B,m));};
  const x1=run(tests,ses(120,60));
  check('order: today\'s rules, 20 new, old SIDA, revise mock rules, second mock',JSON.stringify(x1.map(x=>x.id))==='["rules","fresh2","sida2","revmock","mock2"]',x1.map(x=>x.id).join(','));
  const m2=x1.find(x=>x.id==='mock2');check('second mock an hour after the first: no wait',m2&&m2.wait===0);
  const rv=x1.find(x=>x.id==='revmock');check('revmock revises the rule missed in 2 of the last 5 mocks',rv&&rv.revise.ch===+rule.split(':')[0]&&rv.revise.subs[0]===+rule.split(':')[1],rule);
  const rl=x1.find(x=>x.id==='rules');check('rules block: other questions on today\'s error rule, not the missed one again',rl&&rl.spec.blocks[0].items.every(x=>sk(x.qi)===sk(er)&&x.qi!==er));
  const w=run(tests,ses(20,60)).find(x=>x.id==='mock2');
  check('first mock 20 min ago: the second waits 40 min',w&&(w.wait===40||w.wait===41),w&&w.wait);
  check('less than 30 min left before 150: no second mock',!run(tests,ses(120,125)).some(x=>x.id==='mock2'));
  check('30 min left exactly: second mock offered',run(tests,ses(120,119)).some(x=>x.id==='mock2'));
  check('150 min done: nothing more',run(tests,ses(120,150)).length===0);
  check('two mocks today: no third',!run(tests.concat([mock(4,today,2)]),ses(120,60)).some(x=>x.id==='mock2'));
  check('no mock today: no second mock',!run(tests.slice(0,2),ses(120,60)).some(x=>x.id==='mock2'));
  // a small rule (5 checked questions): after the 3 siblings in the plan, the extra block must not bring back today's questions
  const small=Object.keys(B.bySub).find(k=>{const a=B.bySub[k].filter(i=>B.q[i][6]&&!B.q[i][3]);return a.length===B.bySub[k].length&&a.length>=5&&a.length<=6&&a.every(i=>CK.indexOf(i)>=cur);});
  if(small){const qs=B.bySub[small],ms=model([own(qs[0],0,0),own(qs[1],1,0)],[mock(3,today,3)],ses(120,60));
    const xb=ctx.extraBlocks(B,ms,ctx.todayPlan(B,ms)).find(x=>x.id==='rules'),got=xb?xb.spec.blocks[0].items.map(x=>x.qi):[];
    check('extra blocks never repeat a question answered today',got.indexOf(qs[0])<0&&got.indexOf(qs[1])<0,small+': '+got.length+' drawn, '+got.filter(q=>q===qs[0]||q===qs[1]).length+' answered today');}});

/* ---- booking checks on the last 10 app mocks ---- */
safe('booking',()=>{
  const bc=(errs,opt)=>{opt=opt||{};const span=opt.span===undefined?6:opt.span;
    const ts=errs.map((e,i)=>mock(i+1,dAgo(span-Math.round(i*span/(errs.length-1))),e,{missedSubs:(opt.subs&&opt.subs[i])||[]}));
    const c=ctx.bookingChecks({ready:ctx.readiness(ts,now),today});return{ok:c.every(x=>x.ok),c:c.map(x=>x.ok?1:0).join('')};};
  let r=bc([2,2,2,2,2,2,2,2,4,5]);check('10 mocks over 7 days, 8 at <=3, one at 4, one at 5, mean 2.5: book',r.ok,r.c);
  r=bc([1,1,1,1,1,1,1,1,4,6]);check('one above 5: not yet',!r.ok&&r.c==='1101',r.c);
  r=bc([1,1,1,1,1,1,1,1,5,5]);check('two above 4: not yet',!r.ok&&r.c==='1101',r.c);
  r=bc([1,1,1,1,1,1,1,1,4,5],{span:5});check('over 6 days only: not yet',!r.ok&&r.c==='0111',r.c);
  r=bc([1,1,1,1,1,1,1,4,4,4]);check('7 at <=3: not yet',!r.ok&&r.c==='1011',r.c);
  r=bc([1,1,1,1,1,1,1,1,1]);check('9 mocks: not yet',!r.ok,r.c);
  const s=[];s[6]=['3:0'];s[8]=['3:0'];r=bc([1,1,1,1,1,1,1,1,4,5],{subs:s});check('a rule missed twice in the last 5: not yet',!r.ok&&r.c==='1110',r.c);
  const s2=[];s2[2]=['3:0'];s2[8]=['3:0'];r=bc([1,1,1,1,1,1,1,1,4,5],{subs:s2});check('…missed twice but once before the last 5: fine',r.ok,r.c);});

/* ---- milestones ---- */
safe('milestones',()=>{
  const m0=model([]);
  check('six milestones M0..M5',m0.miles.map(x=>x.id).join('')==='M0M1M2M3M4M5');
  check('M0 not done before a mock',!m0.miles[0].done);
  check('M0 done after one app mock',model([],[mock(1,today,6)]).miles[0].done);
  check('an aided mock is not M0',!model([],[mock(1,today,6,{aided:true})]).miles[0].done);
  const zero=[1,2,3,4,5].map(i=>mock(i,dAgo(i),0));
  const per=n=>{const e=[];B.chapters.forEach((_,c)=>B.byCh[c].slice(0,n).forEach(qi=>e.push(own(qi,1,1))));return e;};
  const m39=model(per(39),zero),m40=model(per(40),zero);
  check('M2 needs 40 own answers in every chapter',!m39.miles[2].done&&m40.miles[2].done,m39.miles[2].detail+' -> '+m40.miles[2].detail);
  check('time left never below 1 hour; what-if dates move the right way',m0.time.H>=1&&m0.time.whatIf[0].exam>=m0.time.whatIf[1].exam&&m0.time.whatIf[1].exam>=m0.time.whatIf[2].exam,m0.time.H.toFixed(1)+' h · '+m0.time.whatIf.map(w=>w.exam).join(' '));});

/* ---- speed on the real log (only on this PC) ---- */
safe('performance',()=>{
  const live='C:/Users/PayezhiChegattilAbhi/AppData/Local/Temp/claude/s/826878056212/scratchpad/sida/now.json';
  if(!fs.existsSync(live)){console.log('skip performance: no live copy');return;}
  const d=JSON.parse(fs.readFileSync(live,'utf8'));
  const t0=Date.now(),m=ctx.buildModel(B,Object.values(d.log),[],Object.values(d.cards),Object.values(d.tests),Object.values(d.prefs)[0]||{}),ms=Date.now()-t0;
  check('buildModel on the live log under 300 ms',ms<300,ms+' ms for '+m.evAll.length+' events');
  const t1=Date.now(),pl=ctx.todayPlan(B,m);ctx.extraBlocks(B,m,pl);
  check('todayPlan + extraBlocks on the live log under 300 ms',Date.now()-t1<300,(Date.now()-t1)+' ms');});


/* ---- an exam date: the minutes a day it needs, and the plan grows to it ---- */
{const mk=d=>ctx.buildModel(B,docs([]),[],[],[],Object.assign({},prefs,{examDate:d}));
  const far=mk(ctx.addDays(today,400)),mid=mk(ctx.addDays(today,40)),near=mk(ctx.addDays(today,4)),past=mk(ctx.addDays(today,-2)),none=mk(null);
  const H=mid.time.H,bm=mid.time.booked;
  check('exam date: need = hours left over the days before it (ready 3 days early), rounded up to 5 min',bm&&bm.need===Math.ceil(H*60/37/5)*5,bm&&bm.need+' min · H '+H.toFixed(1));
  check('exam date: "to be safe" is 1.5x the hours',bm&&bm.safe>=bm.need&&bm.safe===Math.ceil(1.5*H*60/37/5)*5,bm&&bm.safe);
  check('exam date: plan budget rises to the need when the need is above 45',mid.time.budget===Math.min(150,Math.max(45,bm.need))&&ctx.todayPlan(B,mid).budget===mid.time.budget,mid.time.budget);
  check('exam date far away: budget stays 45, sentence says on track or the need',far.time.budget===45&&!!ctx.bookLine(far.time),ctx.bookLine(far.time).text);
  check('exam date too soon: not reachable, earliest realistic date given, budget capped at 150',near.time.booked.fits===false&&near.time.budget===150&&near.time.booked.earliest>ctx.addDays(today,4)&&ctx.bookLine(near.time).tone==='late',ctx.bookLine(near.time).text);
  check('exam date passed: says so',past.time.booked.past===true&&/passed/.test(ctx.bookLine(past.time).text));
  check('no exam date: no sentence, budget 45',ctx.bookLine(none.time)===null&&none.time.budget===45);}


/* ---- one-mock range, SIDA prior, mock day (fixes P1, P2, P6) ---- */
safe('one-mock range',()=>{
  const r0=ctx.readiness([],now);
  check('no mocks: one-mock range is the beta-binomial 10-90% [3, 10], wider than the range of the average',r0.Plo===3&&r0.Phi===10&&r0.Plo<=r0.Elo&&r0.Phi>=r0.Ehi,r0.Plo+'-'+r0.Phi+' vs '+r0.Elo.toFixed(1)+'-'+r0.Ehi.toFixed(1));
  // synthetic learners with a known rate: theta ~ the prior, k app mocks, then one more mock; it should fall inside [Plo, Phi] about 80% of the time
  let s=7;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647;};
  const gam=a=>{if(a<1)return gam(a+1)*Math.pow(rnd(),1/a);const d=a-1/3,c=1/Math.sqrt(9*d);for(;;){let x,v;do{const u1=rnd(),u2=rnd();x=Math.sqrt(-2*Math.log(u1))*Math.cos(2*Math.PI*u2);v=1+c*x;}while(v<=0);v=v*v*v;const u=rnd();if(Math.log(u)<0.5*x*x+d-d*v+d*Math.log(v))return d*v;}};
  const bin=(n,p)=>{let k=0;for(let i=0;i<n;i++)if(rnd()<p)k++;return k;};
  const cov=[];
  for(const k of [0,1,3,6]){let inn=0,N=1500;for(let i=0;i<N;i++){const g1=gam(18.9),g2=gam(71.1),th=g1/(g1+g2);
      const ts=[];for(let j=0;j<k;j++)ts.push(mock(j+1,today,bin(30,th)));const r=ctx.readiness(ts,now),y=bin(30,th);if(y>=r.Plo&&y<=r.Phi)inn++;}
    cov.push(inn/N);}
  // discrete counts: an inclusive 10-90% interval covers a little over 80%
  check('synthetic learners: one-mock range covers 75-90% of the next mock (0, 1, 3, 6 app mocks)',cov.every(c=>c>=0.75&&c<=0.9),cov.map(c=>c.toFixed(3)).join(' '));
  let ok=true;for(let e=0;e<=12;e++){const r=ctx.readiness([1,2,3,4,5,6].map(i=>mock(i,dAgo(i),e)),now);if(!(r.Plo<=r.E+0.5&&r.E-0.5<=r.Phi&&r.Plo<=Math.floor(r.Elo)+1&&r.Phi>=Math.ceil(r.Ehi)-1))ok=false;}
  check('one-mock range contains E and is at least the range of the average',ok);});
safe('SIDA prior',()=>{
  const sdm=(sid,n,w,ago)=>CK.slice(0,n).map((qi,i)=>ev(qi,i>=w,now-ago*day+i*1000,'sd',sid));
  const p0=ctx.sidaPrior([],now);
  check('no SIDA mock: falls back to 6.3 worth 3 mocks',p0.fallback&&near(p0.E,6.3,1e-9)&&near(p0.worth,3,1e-9));
  const ten=[];for(let i=0;i<10;i++)ten.push(...sdm('SIDA-X'+i,30,i<5?6:9,100));
  const p1=ctx.sidaPrior(ten,now);
  check('10 SIDA mocks 100 days old: their mean (7.5), worth the 1-mock floor',near(p1.E,7.5,1e-9)&&near(p1.worth,1,1e-9)&&p1.n===10,p1.E.toFixed(2)+' worth '+p1.worth.toFixed(2));
  const fresh_=ctx.sidaPrior(ten.map(e=>e.slice(0,5).concat([now-1000+e[5]%1000,e[6]])),now);
  check('the same mocks today: worth 3 mocks',near(fresh_.worth,3,1e-3),fresh_.worth.toFixed(2));
  const split=sdm('SIDA-Y1',26,2,100).concat(CK.slice(26,30).map((qi,i)=>ev(qi,0,now-100*day+50000+i,'sd','SIDA-M-Y1')));
  const p2=ctx.sidaPrior(split.concat(sdm('SIDA-T-A1',30,20,100),sdm('SIDA-S-1',30,25,100)),now);
  check('SIDA-M-X is merged into SIDA-X (6 of 30); topic and school sheets are left out',p2.n===1&&near(p2.E,6,1e-9),p2.n+' mock, E '+p2.E.toFixed(2));
  const half=ctx.sidaPrior(sdm('SIDA-Z1',30,3,30).concat(sdm('SIDA-Z2',30,9,16)),now);
  check('a SIDA mock 14 days older counts half',near(half.E,30*(0.5*0.1+0.3)/1.5,1e-6),half.E.toFixed(2));
  const m=model(ten);
  check('buildModel uses the SIDA prior: E 7.5 with no app mock',near(m.ready.E,7.5,1e-6)&&m.ready.prior,m.ready.E.toFixed(2));});
safe('mock day',()=>{
  const d1=ctx.addDays(ctx.romeDay(now),-1),late=Date.parse(d1+'T21:11:00+01:00');   // 21:11 in Rome is already the next day on a UTC+5:30 device clock
  const qs=CK.slice(40,70),es=qs.map((qi,i)=>ev(qi,1,late+i*30000,'x','mock-a'));
  const tst=[mock(1,today,4)],ses=[{id:'mock-a',day:d1,testId:'MOCK-1',mode:'x',start:late,end:late+9e5,activeMs:9e5}];
  check('romeDay: 21:11 Rome is that Rome day',ctx.romeDay(late)===d1,ctx.romeDay(late));
  const pl=ctx.todayPlan(B,model(es,tst,ses));
  check('a mock dated today by the device but taken yesterday evening in Rome: the mock block stays',pl.blocks[0]&&pl.blocks[0].id==='mock',pl.blocks.map(b=>b.id).join(','));
  const t2=tToday(),es2=qs.map((qi,i)=>ev(qi,1,t2-3e5+i*1000,'x','mock-b'));
  const pl2=ctx.todayPlan(B,model(es2,[mock(1,dAgo(1),4)],[{id:'mock-b',day:today,testId:'MOCK-1',mode:'x',start:t2-3e5,end:t2,activeMs:3e5}]));
  check('a mock dated yesterday by the device but taken today in Rome: no mock block',!pl2.blocks.some(b=>b.exam)||ctx.romeDay(t2-3e5)!==ctx.romeDay(now),pl2.blocks.map(b=>b.id).join(','));});

/* ---- the course to a set date: stages and practicality ---- */
{const mk=d=>ctx.buildModel(B,docs([]),[],[],[],Object.assign({},prefs,{examDate:d}));
  const mid=mk(ctx.addDays(today,40)),fin=mk(ctx.addDays(today,6)),near=mk(ctx.addDays(today,4));
  check('course: 40 days out starts in Build with three stages in date order',mid.course&&mid.course.stage==='build'&&mid.course.stages.length===3&&mid.course.stages.every((s,i,a)=>!i||s.from>=a[i-1].from),mid.course&&mid.course.stages.map(s=>s.id+' '+s.from).join(', '));
  check('course: 6 days out is the final stage',fin.course&&fin.course.stage==='final',fin.course&&fin.course.stage);
  check('course: too soon gives the likely errors and pass chance at the date',near.course&&near.course.share<1&&/% chance to pass/.test(near.course.practical),near.course&&near.course.practical);
  check('course: no date, no course',ctx.buildModel(B,docs([]),[],[],[],prefs).course===null);}


/* ---- extras: 20 more new questions from the whole bank, none already in the plan or another extra ---- */
{const m=ctx.buildModel(B,docs([]),[],[],[],prefs),pl=ctx.todayPlan(B,m),ex=ctx.extraBlocks(B,m,pl),f2=ex.find(x=>x.id==='fresh2');
  const inPlan=new Set();pl.blocks.forEach(b=>b.items.forEach(it=>it.qi!==undefined&&inPlan.add(it.qi)));
  const other=new Set();ex.filter(x=>x!==f2&&x.spec).forEach(x=>x.spec.blocks.forEach(b=>b.items.forEach(it=>other.add(it.qi))));
  const items=f2?f2.spec.blocks[0].items:[],chs=new Set(items.map(it=>B.q[it.qi][0]));
  check('extras: a "20 more new questions" block with 20 fresh questions',!!f2&&items.length===20&&items.every(it=>it.mode==='f'),f2&&f2.label);
  check('extras: it draws from the whole bank (several chapters)',chs.size>=3,chs.size+' chapters');
  check('extras: no question repeats the plan or another extra',items.every(it=>!inPlan.has(it.qi)&&!other.has(it.qi))&&new Set(items.map(it=>it.qi)).size===items.length);
  const ids=ex.map(x=>x.id),iR=ids.indexOf('rules'),iF=ids.indexOf('fresh2'),iS=ids.indexOf('sida2');
  check('extras: after the error rules, before old SIDA misses',iF>=0&&(iR<0||iR<iF)&&(iS<0||iF<iS),ids.join(' > '));}

safe('harder first within a rule',()=>{
  const B2=ctx.indexBank(JSON.parse(fs.readFileSync(bankPath,'utf8')),{words:[]});
  B2.b0=JSON.parse(fs.readFileSync(require('path').join(require('path').dirname(bankPath),'difficulty.json'),'utf8')).b0;
  const d=i=>B2.b0[B2.q[i][5]]||0,mean=a=>a.reduce((x,i)=>x+d(i),0)/a.length;
  const k=Object.keys(B2.bySub).find(k=>B2.bySub[k].filter(i=>B2.q[i][6]).length>=30),pool=B2.bySub[k].filter(i=>B2.q[i][6]);
  const none=new Set(),picks=[];for(let r=0;r<3000;r++)picks.push(ctx.pickFrom(B2,pool,1,none,none)[0]);
  const pm=mean(pool),km=mean(picks),distinct=new Set(picks).size,psd=Math.sqrt(pool.reduce((x,i)=>x+(d(i)-pm)**2,0)/pool.length);
  check('difficulty file covers the bank',Object.keys(B2.b0).length>6500,Object.keys(B2.b0).length);
  check('new question: harder ones drawn more often',km>pm+0.5*psd,'pool '+pm.toFixed(2)+', picked '+km.toFixed(2));
  check('new question: still varies between draws',distinct>=pool.length/3,distinct+' of '+pool.length);
  const top=pool.slice().sort((x,y)=>d(y)-d(x))[0],seen=new Set([B2.q[top][5]]);let hit=0;
  for(let r=0;r<500;r++)if(ctx.pickFrom(B2,pool,1,none,seen)[0]===top)hit++;
  check('new question: unseen still before seen, however hard',hit===0,hit);
  const flat=Object.assign({},B2,{b0:{}}),fm=[];for(let r=0;r<3000;r++)fm.push(ctx.pickFrom(flat,pool,1,none,none)[0]);
  check('no difficulty file: plain random draw',Math.abs(mean(fm)-pm)<0.06,mean(fm).toFixed(2)+' vs '+pm.toFixed(2));
  const near=Object.assign({},B2,{b0:{}});pool.forEach((i,j)=>{near.b0[B2.q[i][5]]=j<pool.length/2?0.01:-0.01;});let hi=0;
  for(let r=0;r<4000;r++)if(near.b0[B2.q[ctx.pickFrom(near,pool,1,none,none)[0]][5]]>0)hi++;
  check('nearly equal difficulty in a rule: close to plain random',hi/4000<0.58,(hi/4000).toFixed(2)+' from the harder half');
  const qi=pool[0],sib=[];let other=0;for(let r=0;r<800;r++){const s=ctx.siblings(B2,qi,3,none,null);sib.push(...s);if(s.some(i=>B2.q[i][2]!==B2.q[qi][2]))other++;}
  const sp=pool.filter(i=>i!==qi);
  check('siblings: harder ones more often',mean(sib)>mean(sp)+0.3*psd,mean(sp).toFixed(2)+' -> '+mean(sib).toFixed(2));
  check('siblings: still one with the other answer',other===800||!sp.some(i=>B2.q[i][2]!==B2.q[qi][2]),other);
});

console.log(count+' checks, '+fails+' failed');
process.exit(fails?1:0);
