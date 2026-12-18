// Model checks with synthetic logs: run the page's pure functions in Node.
const fs=require('fs'),path=process.argv[2],bankPath=process.argv[3];
const html=fs.readFileSync(path,'utf8');
const js=html.slice(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>'));
const start=js.indexOf('/* ============ Coach:'),end=js.indexOf('/* ============ Coach screens');
const pre=js.slice(js.indexOf('function shuffle'),js.indexOf('function matchFilter'))+js.slice(js.indexOf('const MONTHS'),js.indexOf('function fmtDay'))+
  'const isChapter=t=>/^CH[-_ ]/i.test(t.id||"");const examTests=ts=>ts.filter(t=>!isChapter(t));';
const ctx={};new Function('ctx','localStorage','fetch',pre+js.slice(start,end)+';Object.assign(ctx,{examDraw,DOUBLE,indexBank,buildModel,passChance,todayPlan,revisionSuggestions,lday,addDays,EXAM_N});')(ctx,{getItem:()=>null,setItem:()=>{}},null);
const B=ctx.indexBank(JSON.parse(fs.readFileSync(bankPath,'utf8')),{words:[]});
let fails=0;const check=(name,ok,info)=>{console.log((ok?'ok   ':'FAIL ')+name+(info!==undefined?'  ('+info+')':''));if(!ok)fails++;};
const flat=p=>B.chapters.map(()=>p);
{const sum=B.quota.reduce((a,b)=>a+b,0);check('quota follows the ministry table (30, doubles on 5 chapters)',sum===30&&ctx.DOUBLE.every(c=>B.quota[c]===2),ctx.DOUBLE.map(c=>B.chapters[c].name).join(', '));
 let ok=true;for(let r=0;r<200;r++){const d=ctx.examDraw(B),c=B.chapters.map(()=>0);d.forEach(i=>c[B.q[i][0]]++);if(d.length!==30||c.some((n,i)=>n!==B.quota[i]))ok=false;}
 check('200 mocks: exactly the ministry count per chapter',ok);}
check('E=6 (all 20%) gives about 12% pass',Math.abs(ctx.passChance(B,flat(0.2))-0.123)<0.02,ctx.passChance(B,flat(0.2)).toFixed(3));
check('E=1.8 (all 6%) gives about 89% pass',Math.abs(ctx.passChance(B,flat(0.06))-0.89)<0.03,ctx.passChance(B,flat(0.06)).toFixed(3));
const now=Date.now(),day=864e5;
const mkEv=(qi,ok,ago,mode)=>[B.q[qi][5],ok,20000,0,mode||'p',now-ago*day,'x'];
const doc=ev=>[{day:'2026-12-18',sessions:{x:{id:'x',activeMs:60000}},events:ev}];
const prefs={revise:true,budget:30,buffer:7,hidden:{},revised:{},tags:{}};
// empty: E = 6
let m=ctx.buildModel(B,doc([]),[],[],[],prefs);
check('no answers: E is 6',Math.abs(m.E-6)<0.01,m.E.toFixed(2));
// a chapter answered all wrong moves its rate up; an unseen subtopic follows its chapter
const c0=B.byCh[0].slice(0,30).map(qi=>mkEv(qi,0,1));
m=ctx.buildModel(B,doc(c0),[],[],[],prefs);
const s0=B.q[B.byCh[0][0]][4],unseen=B.chapters[0].subs.findIndex((_,s)=>!m.R.sub['0:'+s]);
check('30 wrong in chapter 0: its rate rises above 60%',m.R.pc[0]>0.6,m.R.pc[0].toFixed(2));
check('a subtopic never answered follows its chapter',unseen<0||Math.abs((m.R.sub['0:'+unseen]?m.R.sub['0:'+unseen].p:m.R.pc[0])-m.R.pc[0])<1e-9);
// decay: the same errors 63 days ago weigh 1/8
const old=B.byCh[0].slice(0,30).map(qi=>mkEv(qi,0,63));
const mo=ctx.buildModel(B,doc(old),[],[],[],prefs);
check('errors 63 days old weigh less',mo.R.pc[0]<m.R.pc[0],mo.R.pc[0].toFixed(2)+' < '+m.R.pc[0].toFixed(2));
// review answers do not move the estimate
const rv=B.byCh[0].slice(0,30).map(qi=>mkEv(qi,0,1,'r'));
const mr=ctx.buildModel(B,doc(rv),[],[],[],prefs);
check('review answers leave the estimate alone',Math.abs(mr.E-6)<0.01,mr.E.toFixed(2));
check('…but they become mistakes',mr.M.items.length===30,mr.M.items.length);
// plan: slots sum to about N and include reviews
const pl=ctx.todayPlan(B,mr);
check('plan fills the budget',Math.abs(pl.total-pl.N)<=2,pl.total+' of '+pl.N);
check('reviews at most 40%',pl.blocks.filter(b=>b.mode==='r').reduce((a,b)=>a+b.items.length,0)<=Math.floor(pl.N*0.4)+2);
check('baseline before M0',pl.blocks.some(b=>b.mode==='d'));
// after baseline: weak blocks appear, mistakes closed after spaced right answers
const base=[];B.chapters.forEach((c,ci)=>B.byCh[ci].slice(0,6).forEach((qi,k)=>base.push(mkEv(qi,k===0&&ci<5?0:1,2))));
const mb=ctx.buildModel(B,doc(base),[],[],[],prefs);
check('M0 done after 150 answers',mb.miles[0].done,mb.R.raw);
check('no mock for 7 days after the baseline: a mock is planned',ctx.todayPlan(B,mb).blocks.some(b=>b.exam));
const recentMock=[{id:'MOCK-1',date:ctx.addDays(ctx.lday(),-1),errors:5,order:1}];
const mbm=ctx.buildModel(B,doc(base),[],[],recentMock,prefs);
const pb=ctx.todayPlan(B,mbm);
check('mock yesterday: weak-spot blocks instead',pb.blocks.filter(b=>b.mode==='w').length===2&&!pb.blocks.some(b=>b.exam),pb.blocks.map(b=>b.mode).join(','));
check('3 answers barely move the estimate',(()=>{const e=ctx.buildModel(B,doc([mkEv(B.byCh[5][0],0,0),mkEv(B.byCh[6][0],0,0),mkEv(B.byCh[7][0],1,0)]),[],[],[],prefs).E;return [e<7.5,e.toFixed(2)];})()[0],'E after 2 wrong, 1 right (was 9.4)');
const qi=B.byCh[3][0];
const closing=[mkEv(qi,0,20),mkEv(qi,1,15),mkEv(qi,1,10),mkEv(qi,1,5)];
const mc=ctx.buildModel(B,doc(closing),[],[],[],prefs);
check('3 right on days 5+ apart closes a mistake',mc.M.items[0].closed);
const notyet=[mkEv(qi,0,3),mkEv(qi,1,2),mkEv(qi,1,2),mkEv(qi,1,1)];
check('3 right within 2 days does not',!ctx.buildModel(B,doc(notyet),[],[],[],prefs).M.items[0].closed);
// time: a faster pace gives an earlier exam date
const t=mb.time;check('never 0 hours before the end',t.H>=1,t.H.toFixed(1));check('what-if dates move the right way',t.whatIf[0].exam>=t.whatIf[1].exam&&t.whatIf[1].exam>=t.whatIf[2].exam,t.whatIf.map(w=>w.exam).join(' '));
const pBooked=Object.assign({},prefs,{examDate:ctx.addDays(ctx.lday(),10)});
const mk=ctx.buildModel(B,doc(base),[],[],recentMock,pBooked);
check('booked date gives on track / behind',mk.time.booked&&typeof mk.time.booked.onTrack==='boolean'&&mk.time.booked.daysLeft===10,JSON.stringify(mk.time.booked&&{need:Math.round(mk.time.booked.need),ahead:mk.time.booked.ahead.toFixed(1)}));
// trend: E falling over study days gives H_emp
const days=[];for(let d=6;d>=0;d--){B.chapters.forEach((c,ci)=>B.byCh[ci].slice(d*8,d*8+8).forEach((qi,k)=>days.push([B.q[qi][5],k<Math.max(0,d-2)?0:1,20000,0,'p',now-d*day-3600e3,'s'+d])));}
const dd=[];for(let d=6;d>=0;d--)dd.push({day:ctx.lday(now-d*day-3600e3),sessions:{['s'+d]:{id:'s'+d,activeMs:3600e3}},events:days.filter(e=>e[6]==='s'+d)});
const mt=ctx.buildModel(B,dd,[],[],[],prefs);
check('7 study days with errors falling: trend estimate exists',mt.trend==='improving'&&mt.H_emp!==null,'slope '+(mt.slope&&mt.slope.toFixed(3))+' H_emp '+(mt.H_emp&&mt.H_emp.toFixed(1)));
check('real pace used after 3 study days',!mt.time.planned,Math.round(mt.time.pace)+' min/day');
{const old=dd.map(x=>Object.assign({},x,{day:ctx.addDays(x.day,-90),events:x.events.map(e=>e.slice(0,5).concat([e[5]-90*day,e[6]]))}));
 const mo=ctx.buildModel(B,old,[],[],[],prefs);check('study days 3 months old: plan pace, not 0 min',mo.time.planned&&mo.time.pace===(+prefs.budget||25),mo.time.pace+' min/day');}
// revision suggestions: 2 open mistakes in one subtopic -> suggestion; hidden -> gone; off -> none
const sub=B.bySub[Object.keys(B.bySub).find(k=>B.bySub[k].length>5&&k.startsWith('11:'))];
const two=[mkEv(sub[0],0,1),mkEv(sub[1],0,1)];
let ms=ctx.buildModel(B,doc(two),[],[],[],prefs);let sg=ctx.revisionSuggestions(B,ms).filter(x=>x.kind==='errors');
check('2 open mistakes in a subtopic suggest revising it',sg.length>=1,sg.map(x=>x.name+': '+x.why).join(' / '));
const ph=Object.assign({},prefs,{hidden:{[sg[0].key]:'never'}});
check("don't suggest removes it",!ctx.revisionSuggestions(B,ctx.buildModel(B,doc(two),[],[],[],ph)).some(x=>x.key===sg[0].key));
check('revision off: no suggestions',ctx.revisionSuggestions(B,ctx.buildModel(B,doc(two),[],[],[],Object.assign({},prefs,{revise:false}))).length===0);
// SIDA import: a hint, not a backlog
{const sd=[];const qs=B.byCh[2].filter(i=>B.q[i][6]).slice(0,40);
 const tsS=now-100*day;qs.forEach((qi,k)=>sd.push([B.q[qi][5],k<20?0:1,0,0,'sd',tsS+k,'SIDA-X']));
 const sdoc=[{day:ctx.lday(tsS),sessions:{'SIDA-X':{id:'SIDA-X',activeMs:0}},events:sd}];
 const m0=ctx.buildModel(B,sdoc,[],[],[],prefs);
 check('SIDA mistakes are checks, not open reviews',m0.checks.length===20&&m0.open.length===0,m0.checks.length+' checks, '+m0.open.length+' open');
 check('SIDA answers do not count for the baseline',m0.R.raw===0&&m0.miles[0].progress===0);
 check('baseline first: no SIDA check block before 120 fresh answers',!ctx.todayPlan(B,m0).blocks.some(b=>b.id==='sida'));
 const fr=[];const q0=qs[0],q1=qs[1];
 fr.push([B.q[q0][5],1,5000,0,'p',now-3*3600e3,'f1']);fr.push([B.q[q1][5],0,5000,0,'p',now-3*3600e3+1,'f1']);
 const fdoc=sdoc.concat([{day:ctx.lday(now-3*3600e3),sessions:{f1:{id:'f1',activeMs:6e5}},events:fr}]);
 const m1=ctx.buildModel(B,fdoc,[],[],[],prefs);const it0=m1.M.byQi[q0],it1=m1.M.byQi[q1];
 check('right once in the coach closes a SIDA mistake',it0.closed&&!it0.check);
 check('wrong again makes it a normal mistake',!it1.closed&&!it1.check&&m1.open.indexOf(it1)>-1);
 // after a baseline of 120 fresh answers, at most 8 checks in the plan
 const bl=[];let k=0;B.chapters.forEach((c,ci)=>B.byCh[ci].filter(i=>B.q[i][6]&&qs.indexOf(i)<0).slice(0,5).forEach(qi=>bl.push([B.q[qi][5],1,20000,0,'p',now-5*3600e3+(k++),'b1'])));
 const bdoc=sdoc.concat([{day:ctx.lday(now-5*3600e3),sessions:{b1:{id:'b1',activeMs:36e5}},events:bl}]);
 const m2=ctx.buildModel(B,bdoc,[],[],[],prefs),pl=ctx.todayPlan(B,m2),sb=pl.blocks.find(b=>b.id==='sida');
 check('after the baseline: SIDA checks come 8 a session',m2.R.raw>=120&&sb&&sb.items.length>0&&sb.items.length<=8,sb?sb.items.length+' in plan of '+pl.N:'none');}
process.exit(fails?1:0);
