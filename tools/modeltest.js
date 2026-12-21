// Model checks with synthetic logs: run the page's pure functions in Node.
const fs=require('fs'),path=process.argv[2],bankPath=process.argv[3];
const html=fs.readFileSync(path,'utf8');
const js=html.slice(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>'));
const start=js.indexOf('/* ============ Coach:'),end=js.indexOf('/* ============ Coach screens');
const pre=js.slice(js.indexOf('function shuffle'),js.indexOf('function matchFilter'))+js.slice(js.indexOf('const MONTHS'),js.indexOf('function fmtDay'))+
  'const isChapter=t=>/^CH[-_ ]/i.test(t.id||"");const examTests=ts=>ts.filter(t=>!isChapter(t));';
const ctx={};new Function('ctx','localStorage','fetch',pre+js.slice(start,end)+';Object.assign(ctx,{smartDraw,weakSubs,mockBefore,chapterBefore,weakRules,examDraw,DOUBLE,indexBank,buildModel,passChance,todayPlan,revisionSuggestions,lday,addDays,EXAM_N,scoredTests,timeLeft});')(ctx,{getItem:()=>null,setItem:()=>{}},null);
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
 check('first session: no SIDA check block',!ctx.todayPlan(B,m0).blocks.some(b=>b.id==='sida'));
 const fr=[];const q0=qs[0],q1=qs[1];
 fr.push([B.q[q0][5],1,5000,0,'p',now-3*3600e3,'f1']);fr.push([B.q[q1][5],0,5000,0,'p',now-3*3600e3+1,'f1']);
 const fdoc=sdoc.concat([{day:ctx.lday(now-3*3600e3),sessions:{f1:{id:'f1',activeMs:6e5}},events:fr}]);
 const m1=ctx.buildModel(B,fdoc,[],[],[],prefs);const it0=m1.M.byQi[q0],it1=m1.M.byQi[q1];
 check('right once in the coach closes a SIDA mistake',it0.closed&&!it0.check);
 check('wrong again makes it a normal mistake',!it1.closed&&!it1.check&&m1.open.indexOf(it1)>-1);
 // SIDA answers never fade: chapter 2 was half wrong there, so it starts out weaker than the others
 check('SIDA sets the starting point, 100 days later',m0.R.pc[2]>1.2*m0.R.pc[1],m0.R.pc[2].toFixed(3)+' vs '+m0.R.pc[1].toFixed(3));
 check('own answers take over from SIDA',(()=>{const own=B.byCh[2].slice(40,70).map((qi,k)=>[B.q[qi][5],1,5000,0,'p',now-2*3600e3+k,'o1']);const mo=ctx.buildModel(B,sdoc.concat([{day:ctx.lday(now-2*3600e3),sessions:{o1:{id:'o1',activeMs:6e5}},events:own}]),[],[],[],prefs);return mo.R.pc[2]<m0.R.pc[2]/2;})());
 check('every chapter can come up in smart practice',(()=>{const seen=new Set();for(let i=0;i<60;i++)ctx.smartDraw(B,m0,-1,30).forEach(qi=>seen.add(B.q[qi][0]));return seen.size===B.chapters.length;})());
 check('chapter practice brings back SIDA mistakes',ctx.smartDraw(B,m0,2,30).some(qi=>m0.checks.some(it=>it.qi===qi)));
 check('SIDA proves reading: M1 done with no traps worse than plain',(()=>{const sd2=[];B.q.forEach((q,i)=>{if(sd2.length<1800&&B.q[i][6])sd2.push([q[5],i%5?1:0,0,0,'sd',tsS+i,'SIDA-R']);});return ctx.buildModel(B,[{day:ctx.lday(tsS),sessions:{'SIDA-R':{id:'SIDA-R'}},events:sd2}],[],[],[],prefs).miles[1].done;})());
 check('before a mock: baseline first',ctx.mockBefore(B,m0).items[0].kind==='base');
 check('chapter half wrong on SIDA: revise its weak rules first',(()=>{const t=ctx.chapterBefore(B,m0,2);return t&&t.subs.length>0;})());
 check('revised today: no revise-first for 3 days',!ctx.chapterBefore(B,ctx.buildModel(B,sdoc,[],[],[],Object.assign({},prefs,{revised:{'ch:2':ctx.lday()}})),2));
 check('topic sheets count less than mocks',(()=>{const mk=(sid,bad)=>B.byCh[3].filter(i=>B.q[i][6]).slice(0,60).map((qi,k)=>[B.q[qi][5],k<bad?0:1,0,0,'sd',tsS+k,sid]);
   const base=B.byCh[4].filter(i=>B.q[i][6]).slice(0,200).map((qi,k)=>[B.q[qi][5],k%5?1:0,0,0,'sd',tsS+k,'SIDA-A1']);
   const r=sid=>ctx.buildModel(B,[{day:ctx.lday(tsS),sessions:{},events:base.concat(mk(sid,30))}],[],[],[],prefs).R.pc[3];return r('SIDA-T-C*1')<r('SIDA-B2');})());
 check('wrong on a topic sheet, right later in a SIDA mock: not a mistake to check',(()=>{const qi=B.byCh[5].filter(i=>B.q[i][6])[0],q=B.q[qi][5];
   const mm=ctx.buildModel(B,[{day:ctx.lday(tsS),sessions:{},events:[[q,0,0,0,'sd',tsS,'SIDA-T-E*1'],[q,1,0,0,'sd',tsS+864e5,'SIDA-C3']]}],[],[],[],prefs);return !mm.checks.some(it=>it.qi===qi);})());
 // after a baseline of 120 fresh answers, at most 10 checks in the plan
 const bl=[];let k=0;B.chapters.forEach((c,ci)=>B.byCh[ci].filter(i=>B.q[i][6]&&qs.indexOf(i)<0).slice(0,5).forEach(qi=>bl.push([B.q[qi][5],1,20000,0,'p',now-5*3600e3+(k++),'b1'])));
 const bdoc=sdoc.concat([{day:ctx.lday(now-5*3600e3),sessions:{b1:{id:'b1',activeMs:36e5}},events:bl}]);
 const m2=ctx.buildModel(B,bdoc,[],[],[],prefs),pl=ctx.todayPlan(B,m2),sb=pl.blocks.find(b=>b.id==='sida');
 check('after the baseline: SIDA checks come 10 a session',m2.R.raw>=120&&sb&&sb.items.length>0&&sb.items.length<=10,sb?sb.items.length+' in plan of '+pl.N:'none');}
// release 3: a mock where English was opened ("aided") is practice: not in the last 3, not in M4 / M5, still a mock for the gap
{const d=k=>ctx.addDays(ctx.lday(),-k);
 const five=[1,2,3,4,5].map(i=>({id:'MOCK-'+i,date:d(12-2*i),errors:1,order:i,secs:900}));
 const aided={id:'MOCK-6',date:d(1),errors:8,order:6,secs:900,aided:true};
 const plain=Object.assign({},aided,{aided:undefined});delete plain.aided;
 check('scoredTests leaves out aided mocks',ctx.scoredTests(five.concat([aided])).length===5&&ctx.scoredTests(five.concat([plain])).length===6);
 const base2=[];B.chapters.forEach((c,ci)=>B.byCh[ci].slice(0,6).forEach(qi=>base2.push(mkEv(qi,1,2))));
 const ma=ctx.buildModel(B,doc(base2),[],[],five.concat([aided]),prefs),mp=ctx.buildModel(B,doc(base2),[],[],five.concat([plain]),prefs);
 check('an aided 8-error mock does not undo M4 Mock form',ma.miles[4].done,ma.miles[4].detail);
 check('the same mock without English does',!mp.miles[4].done,mp.miles[4].detail);
 check('M5 reads the last 3 scored mocks only',ma.miles[5].detail===ctx.buildModel(B,doc(base2),[],[],five,prefs).miles[5].detail,ma.miles[5].detail);
 check('an aided mock yesterday still counts as a mock for the gap (no mock planned)',!ctx.todayPlan(B,ma).blocks.some(b=>b.exam));
 // the road to the exam (shell) is drawn from m.miles: six stops, the labels and the current fill come from it
 const scr=js.slice(js.indexOf('const MILE_SHORT'),js.indexOf('/* what a milestone takes'));
 const cm=js.slice(js.indexOf('const currentMile='),js.indexOf(';',js.indexOf('const currentMile='))+1);
 const el=(tag,props,...kids)=>({tag,props:props||{},kids});
 const R={};new Function('R','h','Icon','ICON','React','B',pre+js.slice(start,end)+scr+';Object.assign(R,{ExamRoad,mileChecks,MILE_SHORT});')(R,el,{},{check:'c',dot:'d'},{Fragment:'f'},B);
 const walk=(n,out)=>{if(!n||typeof n!=='object')return out;if(Array.isArray(n)){n.forEach(x=>walk(x,out));return out;}if(n.tag)out.push(n);(n.kids||[]).forEach(k=>walk(k,out));return out;};
 const mm=ctx.buildModel(B,doc(base),[],[],[],prefs),road=walk(R.ExamRoad({m:mm,onOpen:()=>{}}),[]);
 const btns=road.filter(n=>n.tag==='button.erbtn'),stops=road.filter(n=>n.tag==='li');
 check('the road has one stop per milestone in m.miles',btns.length===mm.miles.length&&mm.miles.every((x,i)=>btns[i].props['aria-label'].indexOf(x.id+' '+x.name)===0),btns.map(b=>b.props.title).join(' | '));
 const ci=mm.miles.findIndex(x=>!x.done),fills=road.filter(n=>n.tag==='span.erseg').map(n=>n.kids[0].props.style.width);
 check('stops before the current one are full, the current one shows its progress',fills.slice(0,ci).every(w=>w==='100%')&&fills[ci]===Math.round(100*mm.miles[ci].progress)+'%'&&stops[ci].props['aria-current']==='step',fills.join(' '));
 const mm2=Object.assign({},mm,{miles:mm.miles.map((x,i)=>i<3?Object.assign({},x,{done:true,progress:1}):x)});
 const cur2=walk(R.ExamRoad({m:mm2,onOpen:()=>{}}),[]).filter(n=>n.tag==='li').findIndex(n=>n.props['aria-current']==='step');
 check('change m.miles and the road follows',cur2===mm2.miles.findIndex(x=>!x.done)&&cur2!==ci,'current stop '+cur2);
 check('every milestone has its conditions with your numbers',mm.miles.every(x=>R.mileChecks(B,mm,x.id).length>0&&R.MILE_SHORT[x.id]));
 check('the M4 conditions read scored mocks only',R.mileChecks(B,ma,'M4')[0].v==='5 of 5'&&R.mileChecks(B,ma,'M4')[2].ok);}
process.exit(fails?1:0);
