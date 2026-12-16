import test from 'node:test';
import assert from 'node:assert/strict';
import { AURA_KEY,auraRep,auraStats,repAura,saveAura,readAura,changeVote,mergeAura,jabNote } from '../lib/mmaAura.js';
import { speedIndex } from '../lib/mmaMetrics.js';
import { comboFraming,createBodyCheck } from '../lib/mmaFraming.js';
import { LESSON_KEY,TEMPLATE_KEY,recoveredLesson,loadTemplates,saveTemplates } from '../lib/mmaTemplates.js';
import { restorePrivateData,restoreProgress,createBackupPayload,ownerKey } from '../src/utils/progressRecovery.js';
import { comboReceipt } from '../src/utils/privateBackup.js';

class Storage {
  constructor(owner='1'){this.map=new Map([[ownerKey,owner]]);}
  get length(){return this.map.size;}
  key(i){return [...this.map.keys()][i];}
  getItem(k){return this.map.get(k)??null;}
  setItem(k,v){this.map.set(k,v);}
  removeItem(k){this.map.delete(k);}
}
const start=Date.parse('2026-12-09T23:10:00Z');
const punch=(speed=6.62,fields={})=>({id:'jab',status:'ok',
  gesture:{limb:'arm',reason:'return',speed,impactMs:180,...fields}});
const row=(moves=[punch()],n=0)=>auraRep({moves,samples:[{},{}],aspect:.75,rep:start+n+1,
  session:start,series:'serie',combo:'1-2',stance:'orthodox',bag:false,motion:[{turns:{hips:{degrees:null}}}]});

test('Aura usa il riferimento della singola tecnica e non il voto del coach',()=>{
  assert.equal(speedIndex('jab',6.62),50);
  assert.equal(speedIndex('bodyCross',8.4),50);
  assert.equal(speedIndex('cross',3.31),10);
  assert.equal(speedIndex('jab',10.1),90);
  assert.equal(speedIndex('jab',20),100);
  assert.equal(speedIndex('lowKick',10),null);
  for(const s of [0,null,NaN,Infinity,-2])assert.equal(speedIndex('jab',s),null);
  assert.equal(row().day,'2026-12-10');
  assert.equal(auraStats([row()]).turns,0);
});
test('Una prova equivale a un voto nella media. I buchi e le contestazioni non valgono zero',()=>{
  const uncertain=['gap','again','long'].map(reason=>punch(10,{reason}));
  const missed=row([...uncertain,punch(10,{unsure:true}),punch(4,{hit:false}),{id:'jab',status:'missing'},
    {...punch(),status:'partial'},punch(5,{kind:'drop'})],1);
  assert.equal(repAura(missed),null);
  const two=row([punch(10.1),punch(10.1)],2);
  const stats=auraStats([row(),two,missed,changeVote(row(),false)]);
  assert.equal(stats.mean,70);assert.equal(stats.measured,2);
  assert.equal(stats.peak,90);assert.equal(stats.sessions,1);assert.equal(stats.series,1);
  assert.equal(stats.time,180);assert.equal(stats.punches,3);
  assert.equal(auraStats([missed]).mean,null);
  assert.match(jabNote(missed.trace,false),/Manca il tuo esempio/);
  assert.match(jabNote('return',true),/rientro non confermato/);
});
test('La perdita dei talloni ferma la partenza anche dopo 10 secondi, salvo scelta esplicita',()=>{
  const pts=Array.from({length:33},(_,i)=>({x:.1+i*.019,y:.5,visibility:1}));
  pts[29].visibility=0;
  let reading;
  const check=createBodyCheck();
  for(let t=0;t<=10000;t+=50)reading=check.update(pts,t,1,true);
  assert.equal(reading.adjusting,false);
  assert.equal(comboFraming(reading).ok,false);
  assert.equal(comboFraming(reading,true).ok,true);
  pts[29].visibility=1;
  for(let t=10050;t<=10700;t+=50)reading=check.update(pts,t,1,true);
  assert.equal(comboFraming(reading).ok,true);
  pts[31].y=.99;
  assert.equal(comboFraming(check.update(pts,10750,1,true)).ok,false);
  pts[23].visibility=0;
  assert.equal(comboFraming(check.update(pts,10800,1,true),true).ok,false);
});
test('Profilo cancellato e ripristinato, unione degli ID e revisione più recente senza regressione',async()=>{
  const phone=new Storage(),clean=new Storage(), outsider=new Storage('2');
  const rep=row(),changed=changeVote(rep,false);
  assert.ok(saveAura(rep,phone));
  const old=createBackupPayload(phone);
  assert.ok(saveAura(changed,phone));
  const corrected=createBackupPayload(phone);
  assert.notEqual((await comboReceipt(old.data)).auraHash,(await comboReceipt(corrected.data)).auraHash);
  assert.ok(saveAura(row([punch(10.1)],1),phone));
  const next=createBackupPayload(phone);
  restorePrivateData([old,corrected,next,old],clean);
  assert.equal(readAura(clean).length,2);
  assert.equal(auraStats(readAura(clean)).mean,90);
  assert.equal(restoreProgress([old],clean),0);
  assert.equal(restorePrivateData([next],clean),0);
  assert.equal(restorePrivateData([next],outsider),0);
  assert.deepEqual(readAura(outsider),[]);
  assert.equal(mergeAura([],[null,{at:1}]).length,0);
  const raw='[null,{"at":6}]';
  clean.setItem(AURA_KEY,raw);
  assert.equal(saveAura(rep,clean),false);assert.equal(clean.getItem(AURA_KEY),raw);
});
test('La lezione di riserva non sostituisce gli esempi personali, neppure dopo il ripristino',async()=>{
  const phone=new Storage(),other=new Storage();
  const t={v:2,stance:'orthodox',at:'2026-11-12',items:[{move:'jab',arm:'lead',path:[[0,0],[.5,0],[.6,0],[0,0]]}]};
  phone.setItem(LESSON_KEY,JSON.stringify(t));
  restorePrivateData([createBackupPayload(phone)],other);
  assert.equal(loadTemplates('orthodox',other),null);
  assert.equal(recoveredLesson('southpaw',other),null);
  assert.deepEqual(recoveredLesson('orthodox',other),t);
  assert.ok(saveTemplates({...t,at:'2026-12-16'},other));
  restorePrivateData([createBackupPayload(phone)],other);
  assert.equal(loadTemplates('orthodox',other).at,'2026-12-16');
  assert.equal((await comboReceipt(createBackupPayload(other).data)).exampleCount,1);
  assert.ok(other.getItem(TEMPLATE_KEY));
});
