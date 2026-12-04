import assert from 'node:assert/strict';
import test from 'node:test';
import { makeBackupCode, personalVault } from '../lib/personalVault.js';
import { cameraReplay } from '../lib/archivedCamera.js';
import { createBackupPayload, ownerKey, restorePrivateData } from '../src/utils/progressRecovery.js';

class Storage {
  constructor(values) {this.map=new Map(Object.entries(values));}
  get length() {return this.map.size;}
  key(i) {return [...this.map.keys()][i];}
  getItem(k) {return this.map.get(k) ?? null;}
  setItem(k,v) {this.map.set(k,v);}
  removeItem(k) {this.map.delete(k);}
}
const stats='shadow_monarch_stats', cut='shadow_monarch_cut_plan_v1', fuel='shadow_monarch_fuel_log_v1';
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
