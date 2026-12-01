import test from 'node:test';
import assert from 'node:assert/strict';
import { matPlan, matWeeks } from '../lib/mmaMatWeek.js';
import { rotationAt, rotationDecision, summarizeRotation } from '../lib/mmaRotationReview.js';
import { feedbackKey, feedbackPacket, packFrame, reviewCounts, weekOf } from '../lib/mmaReplay.js';
import { weekPlan } from '../lib/mmaFighterPath.js';
import { weeklyReview } from '../scripts/punch-training/revisione-settimanale.mjs';

function frame(t,width=.36) {
  const points=[];
  for (const [id,x,y] of [[11,.5-width/2,.25],[12,.5+width/2,.25],[23,.38,.65],[24,.62,.65]])
    points[id]={x,y,visibility:.99};
  return packFrame({t,points},0);
}
const frames=[frame(0),frame(65,.32),frame(130,.28)];
const note={frame:2, timeMs:130, rotation:'differs', reading:'clear', updatedAt:40};
const row={id:'r',session:'s',at:10,round:1,count:3,marks:[],rotationReview:note};

test('il replay misura due larghezze visibili su un tratto continuo, rispettando le proporzioni',()=>{
  const r=rotationAt(frames,2,1);
  assert.deepEqual([r.state,r.fromMs,r.toMs,r.shoulders,r.hips],['clear',0,130,-20,0]);
  assert.equal(rotationAt(frames,2,.5).shoulders,-10);
  assert.equal(rotationAt(frames,1,1).state,'short');
  assert.equal(rotationAt([frame(0),frame(200),frame(265)],2,1).state,'short');
  const obscured=frame(200); obscured.points[1][2]=30;
  assert.equal(rotationAt([...frames,obscured],3,1).state,'hidden');
  assert.equal(rotationAt([frame(0,.01)],0,1).state,'overlap');
  assert.deepEqual(summarizeRotation(frames,1),{index:2,usable:true});
  assert.equal(summarizeRotation([frame(0),frame(250),frame(490)],1).usable,false);
  const fast=Array.from({length:50},(_,i)=>frame(i*12));
  const packet=feedbackPacket(row,fast,{...note,frame:49,fromMs:0});
  assert.equal(packet.frames[0].t,0);
  assert.equal(packet.frames.at(-1).t,588);
});

test('una modifica al feedback sostituisce il giudizio precedente. Le note generiche restano separate',()=>{
  const edited={...row,rotationReview:{...note,frame:1,rotation:'matches',updatedAt:50}};
  assert.equal(feedbackKey(note),feedbackKey(edited.rotationReview));
  assert.equal(rotationDecision([row,edited,row]).kind,'matched');
  assert.equal(rotationDecision([{...edited,rotationReview:{...edited.rotationReview,reading:'short'}}]).kind,'check');
  for (const [cause,expected] of [['covered',/spariva/],['camera',/sfondo/],['gap',/continuità/]]) {
    const decision=rotationDecision([{...row,rotationReview:{...note,cause}}]);
    assert.match(matPlan(11,'standard',decision).steps[0].text,expected);
  }
  assert.equal(rotationDecision([{...row,rotationReview:null,verdict:'disputed'}]).kind,'scheduled');
  const legacy={...row,rotationReview:null,feedback:{...note,rotation:null,joint:'Spalla',side:'R',verdict:'disputed'},marks:[{side:'R',start:0,end:160,issues:[{key:'rotate'}]}]};
  assert.equal(rotationDecision([legacy]).kind,'check');
  assert.equal(rotationDecision([{...legacy,feedback:{...legacy.feedback,timeMs:200}}]).kind,'scheduled');
});

test('due clip dello stesso round non sono due prove indipendenti di scarsa visibilità',()=>{
  const r={...row,rotationReview:null,rotationSample:{usable:false}};
  assert.equal(rotationDecision([r,{...r,id:'b'}]).kind,'scheduled');
  assert.equal(rotationDecision([r,{...r,id:'b',round:2}]).kind,'check');
});

test('le consegne effettive e i tempi seguono le settimane MMA, con una prova finale comparabile',()=>{
  assert.equal(matPlan(9),null);
  for(const entry of matWeeks) for(const dose of ['standard','light']) {
    const p=matPlan(entry.week,dose), next=matPlan(entry.week,dose,rotationDecision([row]));
    assert.equal(p.totalSec,p.steps.reduce((sum,s)=>sum+s.sec,0));
    assert.deepEqual(p.steps.filter(s=>s.phase==='work').map(s=>s.text),p.cues);
    assert.equal(p.rounds,next.rounds);
    if (entry.week<16) {
      assert.notEqual(p.cues[0],next.cues[0]);
      assert.deepEqual(p.cues.slice(1),next.cues.slice(1));
    } else {
      assert.deepEqual(p.steps,matPlan(10,dose).steps);
      assert.deepEqual(next.steps,p.steps);
      assert.ok(next.setup);
    }
  }
});

test('solo una seduta completa del blocco MMA in quella settimana spunta il nuovo esercizio',()=>{
  const at=new Date(2026,11,2,16).getTime(), state={matDecision:rotationDecision([row])};
  const base=weekPlan(state,at), i=base.blocks.findIndex(b=>b.kind==='mat');
  const b=base.blocks[i], session={exerciseId:b.exerciseId,weekKey:b.weekKey,finished:true,rounds:2,completed:2};
  assert.equal(b.mat.steps[0].text,base.mat.cues[0]);
  assert.equal(weekPlan({...state,weeklySessions:[session]},at).done[i],true);
  assert.equal(weekPlan({...state,weeklySessions:[{...session,completed:1}]},at).done[i],false);
  assert.equal(weekPlan({...state,weeklySessions:[session]},at+7*86400000).done[i],false);
});

test('la revisione esportata e quella sul telefono danno lo stesso esito e preservano la revisione più recente',()=>{
  const at=new Date(2026,11,2,16).getTime();
  const counts=reviewCounts([{...row,rotationSample:{usable:true}}]);
  const session={id:'s',type:'session',at,counts,exerciseId:'weekly-mma-mat',completed:2,activeMs:90000};
  const item={id:'r/torso-rotation',rep:'r',session:'s',type:'annotation',feedback:note,at,revision:2};
  const result=weeklyReview([item,{...item,revision:1,feedback:{...note,rotation:'matches'}},session],weekOf(at));
  assert.equal(result.matNextWeek.kind,rotationDecision([row]).kind);
  assert.equal(result.matNextWeek.replay,'r');
  assert.equal(result.sessions[0].mat.actualWorkSec,90);
  assert.deepEqual(result.verdicts,{confirmed:0,disputed:0});
});
