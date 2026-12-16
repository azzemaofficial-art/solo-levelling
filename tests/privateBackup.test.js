import assert from 'node:assert/strict';
import test from 'node:test';
import { makeBackupCode, personalVault } from '../lib/personalVault.js';
import { cameraReplay, reviewExcerpt } from '../lib/archivedCamera.js';
import { progressRetention } from '../lib/kv.js';
import { EMANUELE_CHAT_ID } from '../src/utils/fuelPlan.js';
import { createBackupPayload, ownerKey, restorePrivateData, restoreProgress } from '../src/utils/progressRecovery.js';
import { backupLiftCount, liftFor, recordLift } from '../src/utils/liftMemory.js';

class Storage {
  constructor(values) {this.map=new Map(Object.entries(values));}
  get length() {return this.map.size;}
  key(i) {return [...this.map.keys()][i];}
  getItem(k) {return this.map.get(k) ?? null;}
  setItem(k,v) {this.map.set(k,v);}
  removeItem(k) {this.map.delete(k);}
}
const stats='shadow_monarch_stats', cut='shadow_monarch_cut_plan_v1', fuel='shadow_monarch_fuel_log_v1';
test('copia personale dei carichi su un altro telefono, poi recupero dopo una modifica locale', () => {
  const phone = new Storage({ [ownerKey]: '1' });
  const slot = { week: 12, currentWeek: 12 };
  phone.setItem(cut, JSON.stringify(recordLift({}, slot, 'Rematore', '12,5 kg · 8 rip.')));
  const old = createBackupPayload(phone);
  phone.setItem(cut, JSON.stringify(recordLift(JSON.parse(phone.getItem(cut)), slot, 'Rematore', '15 kg · 9 rip.')));
  const recent = createBackupPayload(phone);
  const other = new Storage({ [ownerKey]: '1' });
  restorePrivateData([recent, old], other);
  const restored = JSON.parse(other.getItem(cut));
  assert.equal(backupLiftCount(createBackupPayload(other).data), 1);
  assert.equal(liftFor(restored, slot, 'Rematore').note, '9 rip.');
  assert.equal(liftFor(restored, { week: 13, currentWeek: 13 }, 'Rematore').kg, '15');
  other.setItem(cut, JSON.stringify(recordLift(restored, slot, 'Rematore', '17,5 kg')));
  restorePrivateData([old, recent], other);
  assert.equal(liftFor(JSON.parse(other.getItem(cut)), slot, 'Rematore').kg, '17,5');
});
test('riprende il personaggio dalla copia più avanzata e riporta il vecchio allenamento nel diario una sola volta',()=>{
  const log='shadow_monarch_training_log_v1', workouts='shadow_monarch_workout_history';
  const phone=new Storage({[ownerKey]:'1',[stats]:'{"level":8,"exp":19}',[log]:JSON.stringify([
    {id:'placeholder',kind:'mma',title:'Registro sintetico',date:'2026-03-16',source:'archivio-camera'},
    {id:'night',kind:'mma',title:'Seduta MMA',date:'2026-03-16',source:'manual'}
  ])});
  const old={data:{[ownerKey]:'1',[stats]:'{"level":1,"exp":33}',[workouts]:JSON.stringify([
    {id:'lab',title:'Uscita di corsa',date:'2026-03-15',plannedMinutes:30}
  ])}};
  restorePrivateData([old],phone);
  assert.equal(restoreProgress([old],phone),0);
  assert.deepEqual(JSON.parse(phone.getItem(stats)),{level:8,exp:19});
  const diary=JSON.parse(phone.getItem(log));
  assert.deepEqual(diary.map(r=>r.id),['night','storico-lab']);assert.equal(diary[1].minutes,null);
  assert.equal(JSON.parse(phone.getItem(workouts))[0].plannedMinutes,30);
});
test('la correzione torna al suo fotogramma anche se il registro aveva solo un estratto',()=>{
  const value=reviewExcerpt({rep:'abc',session:'s',at:10,from:7,joints:[11],frames:[
    {t:200,points:[[15,20,90]]},{t:250,points:[[20,25,90]]}],feedback:{frame:8,side:'R',joint:'Gomito',updatedAt:10}});
  assert.notEqual(value.rep.id,'abc');assert.equal(value.rep.frameOffset,7);
  assert.equal(value.rep.feedback.frame,1); assert.equal(value.frames.saved[value.rep.feedback.frame].t,250);
});
test('i progressi del bot collegato sopravvivono ai mesi di inattività, il codice monouso conserva la scadenza',()=>{
  assert.equal(progressRetention('tg_learn:'+EMANUELE_CHAT_ID,2592000),null);
  assert.equal(progressRetention('tg_fr_progress:'+EMANUELE_CHAT_ID,2592000),null);
  assert.equal(progressRetention('tg_learn:altro',2592000),2592000);
  assert.equal(progressRetention('codice:'+EMANUELE_CHAT_ID,900),900);
});
test('il replay storico conserva tempo, ordine delle articolazioni e verdetto originale',()=>{
  const clip={j:[16,11],t:[0,80],p:[[500,120,88,200,125,94],[510,130,91,204,120,95]],ok:false};
  const r=cameraReplay({id:'arch-1',group:'series-1',at:10,groupAt:1,clip},'me');
  assert.equal(r.session.owner,'me'); assert.equal(r.session.finished,false); assert.equal(r.rep.verdict,'disputed');
  assert.equal(r.rep.count,2); assert.equal(r.frames.saved[1].t,80);
  assert.deepEqual(r.frames.saved[0].points[1],[200,125,94]);
  assert.deepEqual(r.frames.saved[0].points[6],[500,120,88]); assert.equal(r.frames.saved[0].points[0],null);
  assert.equal(r.frames.saved[0].photo,null);
});
test('ripristino cloud su telefono nuovo conserva preferenze, pasti, XP e altri campi della copia',()=>{
  const phone=new Storage({[ownerKey]:'1',[stats]:'{"level":1,"exp":0}',[cut]:'{"mealPrefs":{}}',
    [fuel]:'{"2026-04-04":[{"id":"local","name":"Locale"}]}',shadow_monarch_dragons:'off'});
  const copy={data:{[ownerKey]:'1',[stats]:'{"level":7,"exp":18,"customFlag":true}',[cut]:'{"mealPrefs":{"p":"up"}}',
    [fuel]:'{"2026-04-04":[{"id":"restored","name":"Archivio"}]}',shadow_monarch_dragons:'on'}};
  restorePrivateData([copy],phone); restorePrivateData([copy],phone);
  assert.equal(JSON.parse(phone.getItem(stats)).customFlag,true);
  assert.equal(JSON.parse(phone.getItem(stats)).level,7);
  assert.equal(JSON.parse(phone.getItem(cut)).mealPrefs.p,'up');
  assert.equal(phone.getItem('shadow_monarch_dragons'),'on');
  assert.equal(JSON.parse(phone.getItem(fuel))['2026-04-04'].length,2);
});
test('preserva modifiche recenti e ignora copie di altri profili, credenziali e round altrui',()=>{
  const device=new Storage({[ownerKey]:'1',[stats]:'{"level":9,"exp":16}',[cut]:'{"mealPrefs":{"a":"down"}}',
    shadow_mma_friday_rounds_2_week:'altro',shadow_mma_friday_rounds_1_week:'mio',shadow_monarch_cloud_token:'fixture'});
  restorePrivateData([{data:{[ownerKey]:'2',[stats]:'{"level":99}'}},{data:{[ownerKey]:'1',
    [cut]:'{"mealPrefs":{"a":"up","b":"super"}}',[stats]:'{"level":7}'}}],device);
  assert.equal(JSON.parse(device.getItem(stats)).level,9);
  assert.deepEqual(JSON.parse(device.getItem(cut)).mealPrefs,{a:'down',b:'super'});
  const {data}=createBackupPayload(device);
  assert.ok(!('shadow_monarch_cloud_token' in data)); assert.ok(!('shadow_mma_friday_rounds_2_week' in data));
  assert.equal(data.shadow_mma_friday_rounds_1_week,'mio');
});
test('scegliere il profilo e leggere il menu di famiglia non autenticano un altro dispositivo',async()=>{
  const headers={},res={setHeader:(k,v)=>{headers[k]=v;},status(n){this.code=n;return this;},json(v){this.body=v;},end(){}};
  await personalVault({method:'POST',headers:{origin:'https://solo-levelling-steel.vercel.app'},body:{action:'indice',chat_id:'1',view:'a'.repeat(64)}},res);
  assert.equal(res.code,401); assert.equal(headers['Cache-Control'],'private, no-store');
  assert.equal(await makeBackupCode({chat:{id:123,type:'group'},from:{id:123}}),null);
});
