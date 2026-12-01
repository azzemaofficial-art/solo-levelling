import test from 'node:test';
import assert from 'node:assert/strict';
import {packFrame,armAt,feedbackPacket,reviewCounts,weekOf} from '../lib/mmaReplay.js';
import {weeklyReview} from '../scripts/punch-training/revisione-settimanale.mjs';

test('il replay usa il formato della ripresa e scarta un polso coperto',()=>{
  const points=Array(33).fill(null);
  for(const [id,x,y] of [[11,.5,.2],[13,.5,.5],[15,.7,.5]])points[id]={x,y,visibility:.98};
  const frame=packFrame({t:1025,points},1000);
  assert.equal(frame.t,25);
  assert.equal(armAt(frame,'L',16/9).angle,90);
  points[15].visibility=.1;
  assert.equal(armAt(packFrame({t:0,points},0),'L',16/9).angle,null);
});

test('la revisione settimanale prende l’ultima versione e il feedback contiene solo lo scheletro',()=>{
  const at=new Date(2026,11,2,17).getTime(), week=weekOf(at);
  assert.equal(week,'2026-11-30');
  assert.equal(weekOf(new Date(2026,11,6,23,59)),week);
  const rep={id:'r',session:'s',at,marks:[{issues:[{key:'guard'}]},{issues:[{key:'guard'}]}],count:100,feedback:{note:'polso coperto'}};
  const frames=Array.from({length:100},(_,t)=>({t,points:[null],photo:'private image'}));
  const f={frame:40,side:'L',joint:'Polso',note:'coperto',point:[350,455]};
  const packet=feedbackPacket(rep,frames,f);
  assert.equal(packet.frames.length,49);
  assert.equal(packet.from+24,40);
  assert.deepEqual(packet.frames[24],{t:40,points:[null]});
  assert.ok(!JSON.stringify(packet).includes('private image'));
  const counts=reviewCounts([rep]);
  assert.equal(counts.issues.guard,1);
  const session={id:'s',type:'session',at,counts,effort:6};
  const out=weeklyReview([{...packet,revision:2},{...packet,revision:1},session,{...session,effort:5,revision:3},{...session,at:at-7*86400000}],week);
  assert.equal(out.annotations.length,1);
  assert.equal(out.sessions.length,1);
  assert.equal(out.sessions[0].effort,5);
  assert.equal(out.repetitions,1);
});

import { chooseReview, firstEvidence, framingSample } from '../lib/mmaReviewFocus.js';

test('il replay distingue un campione osservato da un’intera finestra',()=>{
  const rep={marks:[{side:'L',start:0,end:90,peak:60,issues:[{key:'guard'}]}]};
  const frames=[0,30,60,90].map(t=>({t,guard:{R:t!==30}}));
  const evidence=firstEvidence(rep,frames);
  assert.deepEqual([evidence.index,evidence.side,evidence.joint],[1,'R','Polso']);
  assert.match(firstEvidence(rep,frames.map(f=>({t:f.t}))).label,/finestra/);
  rep.marks[0].issues=[{key:'elbow'}];
  assert.equal(firstEvidence(rep,frames).index,2);
  rep.marks[0].peak=400;
  assert.equal(firstEvidence(rep,frames),null);
});

test('la calibrazione usa più campioni e nota un polso che sparisce',()=>{
  const p=Array.from({length:33},()=>({x:.5,y:.5,visibility:1})), history=[];
  assert.equal(framingSample(p,0,history),null);
  p[16].visibility=.1;
  for(let t=100;t<700;t+=100) framingSample(p,t,history);
  assert.deepEqual(framingSample(p,700,history),[true,true,true,true,true,false]);
  assert.equal(framingSample(p,2500,history),null);
});

test('un giudizio tardivo sostituisce il precedente nel rapporto settimanale',()=>{
  const at=new Date(2026,11,1).getTime(), rep={id:'r',marks:[{issues:[{key:'elbow'}]}],count:4,verdict:'confirmed',verdictAt:2};
  const counts=reviewCounts([rep]);
  assert.equal(counts.confirmedIssues.elbow,1);
  const items=[{id:'s',at,type:'session',counts},{id:'a',at,type:'annotation',rep:'r',revision:4,feedback:{verdict:'disputed'},marks:rep.marks}];
  const out=weeklyReview(items,weekOf(at));
  assert.deepEqual(out.verdicts,{confirmed:0,disputed:1});
  assert.deepEqual(out.issues,{});
  assert.equal(out.automaticIssues.elbow,1);
  const picked=chooseReview([rep,{...rep,id:'b',bookmarked:true},{...rep,id:'c',verdict:'disputed'}]);
  assert.equal(picked.rep.id,'c');
});

test('la proiezione sovrapposta sospende l’angolo, anche con alta visibilità',()=>{
  const p = [];
  for (const [i,x,y] of [[11,.4,.3],[12,.6,.3],[13,.35,.4],[14,.65,.4],[15,.5,.5],[16,.501,.5],[23,.45,.6],[24,.55,.6]]) {
    p[i] = {x,y,visibility:.99};
  }
  const read = () => armAt(packFrame({points:p,t:0},0),'R',1.5);
  assert.equal(read().states[2],'overlap');
  assert.equal(read().angle,null);
  p[16].x=.7;
  assert.ok(Number.isFinite(read().angle));
  p[16].visibility=.55;
  assert.equal(read().angle,null);
  p[16].x=1.1;
  assert.equal(read().states[2],'missing');
});

test('anche una sola interruzione lunga richiede nuovi campioni per la partenza automatica',()=>{
  const p=Array.from({length:33},(_,i)=>({x:.3+.01*i,y:.5,visibility:1})), history=[];
  for(let t=0;t<=600;t+=100) framingSample(p,t,history);
  assert.equal(framingSample(p,970,history),null);
  for(let t=1070;t<=1670;t+=100) framingSample(p,t,history);
  p[16].visibility=.55;
  assert.equal(framingSample(p,1770,history)[5],false);
});
