import test from 'node:test';
import assert from 'node:assert/strict';
import { movementAt, rotationReferenceFrame, weeklyRotationDecisions } from '../lib/mmaRotationReview.js';
import { weeklyShadowPlan } from '../lib/mmaShadowWeek.js';
import { advanceGuidedClock, initialGuidedClock } from '../lib/weeklyConditioning.js';
import { weekPlan } from '../lib/mmaFighterPath.js';
import { weeklyReview } from '../scripts/punch-training/revisione-settimanale.mjs';
import { encodeReplayPhoto, feedbackPacket, replayPhotoBlob, weekOf } from '../lib/mmaReplay.js';

const at=+new Date(2026,11,2,12);
const rep={id:'rep',session:'session',at,sessionAt:at,title:'Sequenza',sessionMode:'combo',round:1,
  marks:[{label:'Jab',start:0,end:75,issues:[]},{label:'Diretto',start:100,end:160,issues:[]}]};
const note={frame:3,timeMs:140,reading:'clear',rotation:'differs',cause:'covered',updatedAt:at+10};
const marked={...rep,rotationReview:note};

test('il replay conserva i byte della foto, riapre le vecchie immagini e lascia le foto fuori dal feedback',async()=>{
  const values=Uint8Array.of(0,255,42), original=new Blob([values],{type:'image/jpeg'});
  const encoded=await encodeReplayPhoto(original);
  assert.ok(encoded.bytes instanceof ArrayBuffer);
  const reopened=replayPhotoBlob(structuredClone(encoded));
  assert.deepEqual(new Uint8Array(await reopened.arrayBuffer()),values);assert.equal(reopened.type,original.type);
  assert.equal(replayPhotoBlob(original),original);assert.equal(replayPhotoBlob(await encodeReplayPhoto(null)),null);
  assert.equal(await encodeReplayPhoto({arrayBuffer:()=>Promise.reject(new Error('Foto illeggibile'))}),null);
  assert.deepEqual(feedbackPacket(rep,[{t:0,points:[],photo:encoded}],{...note,frame:0}).frames,[{t:0,points:[]}]);
  const frames=[{t:0,points:[]},{t:65,points:[],photo:encoded}];
  assert.equal(rotationReferenceFrame(rep,frames),1);
  assert.equal(rotationReferenceFrame({...rep,rotationReview:{...note,frame:0,timeMs:0}},frames),0);
});

test('solo il movimento sotto il fotogramma segnalato identifica il cross dentro una combo',()=>{
  assert.equal(movementAt(rep,45),'combo');
  assert.equal(movementAt(rep,140),'cross');
  assert.equal(movementAt(rep,220),'combo');
  const d=weeklyRotationDecisions([marked]);
  assert.equal(d.mat.kind,'scheduled');
  for (const lane of ['single','combo']) {
    assert.equal(d[lane].kind,'check');
    assert.deepEqual(d[lane].reference,{repId:'rep',session:'session',frame:3,timeMs:140,movement:'cross',title:'Sequenza'});
    const plan=weeklyShadowPlan(11,'standard',lane,d[lane]);
    assert.match(plan.steps[0].text,/cross/);
    assert.match(plan.steps[0].text,/lo stesso passaggio/);
    assert.equal(plan.steps[1].phase,'review');
    assert.match(plan.steps[1].text,/spalle e le anche/);
    assert.equal(plan.steps[1].sec,30);
    assert.equal(plan.steps[1].sec+plan.steps[2].sec,plan.rest);
    assert.equal(plan.steps.reduce((s,p)=>s+p.sec,0),plan.totalSec);
    const clock=advanceGuidedClock(plan.steps,initialGuidedClock(),plan.totalSec*1000);
    assert.deepEqual([clock.activeMs,clock.completed,clock.ended],[plan.rounds*plan.sec*1000,plan.rounds,true]);
  }
});

test('la correzione manuale vale anche se il gesto era perso, e modificare il giudizio ripristina i round ordinari',()=>{
  const manual={...rep,marks:[],rotationReview:{...note,movement:'cross',frame:0,timeMs:0}};
  assert.equal(weeklyRotationDecisions([manual]).single.reference.frame,0);
  const edited={...manual,rotationReview:{...manual.rotationReview,rotation:'matches',updatedAt:at+20}};
  const d=weeklyRotationDecisions([manual,edited]);
  assert.equal(d.combo.kind,'matched');
  assert.ok(weeklyShadowPlan(11,'light','combo',d.combo).steps.every(s=>s.phase!=='review'));
  const inCombo=weeklyRotationDecisions([{...marked,rotationReview:{...note,movement:'combo'}}]);
  assert.equal(inCombo.single.kind,'scheduled');assert.equal(inCombo.combo.kind,'check');
});

test('ogni seduta prescrive almeno 30 minuti di timer anche in scarico e in versione leggera',()=>{
  const rows=[];
  for(let week=10;week<=16;week++) for(const dose of ['standard','light']) {
    const w=weekPlan({},new Date(2026,11,2+(week-10)*7),undefined,dose);
    const total=w.blocks.flatMap(b=>b.shadow?.steps || b.mat?.steps || b.steps).reduce((s,p)=>s+p.sec,0);
    assert.equal(w.totalSec,total); assert.ok(total>=1800);
    if(week===10) assert.equal(total,dose==='light'?1855:1860);
    if(dose==='standard') rows.push(w.blocks.filter(b=>b.shadow).map(b=>b.shadow.rounds*b.shadow.sec));
  }
  assert.ok(rows[1][0]<rows[0][0] && rows[1][1]<rows[0][1]);
  assert.ok(rows[5][0]>rows[0][0] && rows[5][1]>rows[0][1]);
  assert.deepEqual(rows[6],rows[0]);
  for (const lane of ['single','combo']) {
    const cues=Array.from({length:7},(_,i)=>weeklyShadowPlan(10+i,'standard',lane).cues);
    assert.equal(new Set(cues.slice(0,6).map(c=>c.join(' '))).size,6);
    assert.deepEqual(cues[6],cues[0]);
  }
});

test('una combo libera o un round interrotto non completa i nuovi blocchi a tempo',()=>{
  const w=weekPlan({},at),i=w.blocks.findIndex(b=>b.shadow?.lane==='combo'),b=w.blocks[i];
  const entry={exerciseId:b.exerciseId,weekKey:b.weekKey,finished:true,rounds:4,completed:4,workSec:120,activeMs:480000};
  assert.equal(weekPlan({weeklySessions:[entry]},at).done[i],true);
  for (const bad of [{exerciseId:'1-2'},{activeMs:470000},{completed:3},{weekKey:'altra'}])
    assert.equal(weekPlan({weeklySessions:[{...entry,...bad}]},at).done[i],false);
});

test('archivio esportato e telefono conservano lo stesso riferimento senza inviare foto',()=>{
  const packet=feedbackPacket(rep,[0,45,95,140].map(t=>({t,points:[],photo:{}})),note);
  const report=weeklyReview([packet],weekOf(at));
  assert.deepEqual(report.shadowNextWeek.single.reference,weeklyRotationDecisions([marked]).single.reference);
  assert.deepEqual(report.shadowNextWeek.combo.reference,report.shadowNextWeek.single.reference);
  assert.equal(report.matNextWeek.kind,'scheduled');
  assert.ok(packet.frames.every(f=>!('photo' in f)));
});

test('due giudizi nella stessa ripetizione restano distinti anche nel registro e si possono correggere singolarmente',()=>{
  const cross={...note,movement:'cross'}, combo={...note,movement:'combo',frame:4,timeMs:200,rotation:'matches',updatedAt:at+22};
  const both={...rep,notes:[cross,combo],rotationReview:combo}, frames=[0,50,100,140,200].map(t=>({t,points:[]}));
  const a=feedbackPacket(rep,frames,cross), b=feedbackPacket(rep,frames,combo);
  assert.notEqual(a.id,b.id);
  for (const lane of ['single','combo']) {
    const d=weeklyRotationDecisions([both])[lane];
    assert.equal(d.reference.frame,3); assert.equal(d.counts.differs,1);
    assert.equal(weeklyReview([b,a],weekOf(at)).shadowNextWeek[lane].reference.frame,3);
  }
  const fixed={...cross,rotation:'matches',updatedAt:at+30}, newer={...rep,notes:[fixed,combo],rotationReview:fixed};
  assert.equal(weeklyRotationDecisions([both,newer]).single.kind,'matched');
  assert.equal(weeklyRotationDecisions([newer,both]).combo.counts.matches,2);
  const corrected=feedbackPacket(rep,frames,fixed);
  assert.equal(weeklyReview([corrected,b,a],weekOf(at)).shadowNextWeek.combo.kind,'matched');
  const reclassified={...cross,movement:'combo',updatedAt:at+31};
  assert.equal(weeklyRotationDecisions([both,{...rep,rotationReview:reclassified}]).single.kind,'scheduled');
});
