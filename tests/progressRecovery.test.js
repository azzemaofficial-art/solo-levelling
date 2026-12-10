import { fetchTelegramLogs, telegramSyncStatus } from '../src/utils/personalAgentSync.js';
import { cloudPushAutomatic } from '../src/utils/cloudSync.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { archivedWorkouts, bindIncomingOwner, compactLegacyBackups, createBackupPayload, historyKeys, importDeviceBackup, mergedProgress, missingProgress,
  ownerKey, progressCounts, readLegacyPoints, restoreProgress, writeLocal } from '../src/utils/progressRecovery.js';
import { updateCutSnapshot } from '../src/utils/cutSync.js';

const t='shadow_monarch_training_log_v1', c='shadow_monarch_cut_plan_v1', s='shadow_monarch_stats', logs='shadow_monarch_logs';
const trip = (date,title) => ({id:date,date,kind:'mma',title,minutes:30});
function storage(initial={}) {
  const values = new Map(Object.entries(initial));
  return {get length(){return values.size;}, key:i=>Array.from(values.keys())[i], getItem:k=>values.get(k)??null,
    setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)};
}
const data = (id, fields) => ({[ownerKey]:id,...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,JSON.stringify(v)]))});

test('salvataggi nuovi privi di copie annidate o credenziali, vecchie copie accessibili anche da un punto annidato',()=>{
  const inner={id:'a',createdAt:'2026-11-01',payload:{data:data('a',{[s]:{level:6}})}};
  const outer={id:'b',createdAt:'2026-11-02',payload:{data:{...data('a',{[s]:{level:1}}),[historyKeys[0]]:JSON.stringify([inner,inner,inner,inner])}}};
  const store=storage({[ownerKey]:'a',[historyKeys[1]]:JSON.stringify([outer]),shadow_monarch_cloud_token:'test',shadow_monarch_cloud_refresh_token:'test'});
  const file=createBackupPayload(store);
  assert.deepEqual(file.keys,[ownerKey]);
  assert.equal(readLegacyPoints(store,historyKeys[1]).length,2);
  compactLegacyBackups(store);
  assert.ok(readLegacyPoints(store,historyKeys[1]).some(p=>JSON.parse(p.payload.data[s]).level===6));
  const smaller=store.getItem(historyKeys[1]); compactLegacyBackups(store);assert.equal(store.getItem(historyKeys[1]),smaller);
  store.setItem(historyKeys[0],'{rotto');compactLegacyBackups(store);assert.equal(store.getItem(historyKeys[0]),'{rotto');
});

test('il ripristino conserva nuove registrazioni, rispetta il profilo e resta idempotente',()=>{
  const local=data('a',{[t]:[trip('2026-12-04','Venerdì')],[c]:{progress:[{date:'2026-12-03',weight:75}],completed:{wed:false}},
    [s]:{level:2,exp:50,objective:'bulk'},[logs]:[{date:'01/12',burned:0}]});
  const old=data('a',{[t]:[trip('2026-11-27','Una prova')],[c]:{progress:[{date:'2026-11-25',weight:79}],completed:{wed:true,tue:true}},[s]:{level:9,exp:12,objective:'cut',gold:88},[logs]:[{date:'01/12',burned:200}]});
  const other=data('b',{[s]:{level:80}});
  const pub=storage(local), copies=[{data:old},{data:other}];
  const preview=mergedProgress(local,copies,'a');assert.ok(missingProgress(local,preview));
  assert.equal(restoreProgress(copies,pub),4);
  const current=createBackupPayload(pub).data, counts=progressCounts(current);
  assert.equal(counts.workouts,2);assert.equal(counts.measures,2);assert.equal(counts.loggedDays,1);assert.equal(counts.level,9);
  assert.equal(JSON.parse(current[c]).completed.wed,false);assert.equal(JSON.parse(current[s]).objective,'bulk');
  assert.equal(restoreProgress(copies,pub),0);
  assert.equal(missingProgress(current,mergedProgress(current,copies,'a')),false);
  assert.deepEqual(mergedProgress(current,[{data:other}],'a'),current);
});

test('in caso di quota esaurita il recupero lascia le chiavi nella situazione precedente',()=>{
  const store=storage(data('a',{[t]:[trip('2026-12-03','Locale')],[s]:{level:2}}));
  const before=createBackupPayload(store).data, write=store.setItem;
  store.setItem=(k,v)=>{if(k===s)throw new Error('quota');write(k,v);};
  assert.throws(()=>restoreProgress([{data:data('a',{[t]:[trip('2026-11-01','Passato')],[s]:{level:8}})}],store));
  assert.deepEqual(createBackupPayload(store).data,before);
  assert.equal(writeLocal(s,'{}',store),false);
});

test('un salvataggio in una scheda vecchia mantiene misure e spunte aggiunte nell’altra',()=>{
  const a={date:'2026-12-01',weight:76}, b={date:'2026-12-03',waist:88}, d={date:'2026-12-04',weight:75};
  const base={week:4,progress:[a],completed:{tue:true}}, next={...base,week:5,progress:[a,d],completed:{tue:false}};
  const current={...base,progress:[a,b],completed:{tue:true,thu:true}};
  const result=updateCutSnapshot(base,next,current);
  assert.equal(result.week,5);assert.deepEqual(result.progress,[a,b,d]);assert.deepEqual(result.completed,{tue:false,thu:true});
});

test('l’archivio camera aggiunge soltanto lavoro realmente registrato dal profilo e conserva i minuti già nel diario',()=>{
  const row={id:'r',owner:'a',finished:true,title:'Una seduta',activeMs:960000,at:new Date('2026-12-04T12:00:00').getTime(),exerciseId:'mma-friday',routineComplete:true,scheduledDate:'2026-12-04'};
  const archive=archivedWorkouts([row,{...row,owner:'b'},{...row,id:'partial',routineComplete:false},{...row,activeMs:0}], 'a');
  assert.equal(progressCounts(archive.data).workouts,1);
  const local=data('a',{[t]:[trip('2026-12-04','MMA del venerdì')]});
  assert.equal(JSON.parse(mergedProgress(local,[archive],'a')[t])[0].minutes,30);
});

test('aprire il link di un altro profilo non assegna il diario locale alla persona sbagliata',()=>{
  const store=storage();
  assert.equal(bindIncomingOwner(store,'foto'),null);
  assert.equal(bindIncomingOwner(store,'100'),'100');
  assert.equal(bindIncomingOwner(store,'200'),'100');
  assert.equal(store.getItem(ownerKey),'100');
});

test('il ripristino completo da Help mantiene accesso e profilo e non reimporta altri backup',()=>{
  const storageHere=storage({[ownerKey]:'1',shadow_monarch_cloud_token:'valido'});
  assert.throws(()=>importDeviceBackup({data:data('2',{[s]:{level:9}})},storageHere));
  importDeviceBackup({data:{...data('1',{[s]:{level:5}}),shadow_monarch_cloud_token:'vecchio',[historyKeys[0]]:'[]'}},storageHere);
  assert.equal(storageHere.getItem('shadow_monarch_cloud_token'),'valido');assert.equal(storageHere.getItem(historyKeys[0]),null);
  assert.equal(JSON.parse(storageHere.getItem(s)).level,5);
});

test('la copia automatica cloud protegge uno storico più ricco e aggiorna solo la revisione appena letta',async()=>{
  const backup={data:data('1',{[s]:{level:4,exp:3}})};
  const calls=[], connect=async()=>({userId:'profile',token:'fake'});let prior, result=[];
  const request=async(url,params)=>{calls.push({url,params});return params.method ? result : prior?[prior]:[];};
  prior={updated_at:'2026-12-01T10:00:00Z',backup_json:{data:data('1',{[s]:{level:12}})}};
  assert.equal(await cloudPushAutomatic(backup,{request,connect}),false);assert.equal(calls.length,1);
  prior.backup_json={data:data('1',{[s]:{level:2}})};calls.length=0;
  assert.equal(await cloudPushAutomatic(backup,{request,connect}),false);
  assert.equal(calls[1].params.method,'PATCH');assert.ok(calls[1].url.includes(encodeURIComponent('eq.'+prior.updated_at)));
  prior=null;result=[{}];calls.length=0;
  assert.equal(await cloudPushAutomatic(backup,{request,connect}),true);
  assert.equal(calls[1].params.extraHeaders.Prefer,'resolution=ignore-duplicates,return=representation');
  calls.length=0;assert.equal(await cloudPushAutomatic({data:data('1',{[s]:{level:1,exp:0}})},{request,connect}),false);assert.equal(calls.length,0);
});

test('un diario Telegram sospeso o illeggibile conserva l’ultimo dato e differisce da una settimana davvero vuota',async()=>{
  const prior={ok:true,ts:123,count:7,kcal:2080};
  const offline=await fetchTelegramLogs(7,async()=>({ok:false,status:503}));
  assert.equal(offline,null);assert.deepEqual(telegramSyncStatus(offline,prior,'04/12',456),{...prior,ok:false,attemptedAt:456});
  const malformed=await fetchTelegramLogs(7,async()=>({ok:true,json:async()=>({})}));assert.equal(malformed,null);
  const empty=await fetchTelegramLogs(7,async()=>({ok:true,json:async()=>({logs:[]})}));
  assert.deepEqual(telegramSyncStatus(empty,prior,'04/12',789),{ts:789,ok:true,count:0,kcal:0});
});

test('gusti, piatti scelti, carichi e combo imparate si uniscono voce per voce e il telefono vince',()=>{
  const combos='shadow_monarch_mma_combos_v1';
  const local=data('a',{[c]:{mealPrefs:{pita:'down'},liftWeeks:{11:{Rematore:'20 kg'}},completed:{}},[combos]:{jab:true}});
  const old=data('a',{[c]:{mealPrefs:{pita:'up',poke:'super'},mealPicks:{'9-1-Pranzo':'poke'},lifts:{Affondi:'10 kg'},liftWeeks:{11:{Rematore:'18 kg',Affondi:'8 kg'}}},[combos]:{cross:true}});
  const merged=mergedProgress(local,[{data:old}],'a'), cut=JSON.parse(merged[c]);
  assert.deepEqual(cut.mealPrefs,{pita:'down',poke:'super'});
  assert.deepEqual(cut.mealPicks,{'9-1-Pranzo':'poke'});
  assert.deepEqual(cut.lifts,{Affondi:'10 kg'});
  assert.deepEqual(cut.liftWeeks,{11:{Rematore:'20 kg',Affondi:'8 kg'}});
  assert.deepEqual(JSON.parse(merged[combos]),{jab:true,cross:true});
});

test('gettoni, casse e record del fumetto tornano dal cloud anche se il telefono ha già ripreso a giocare',()=>{
  const k='shadow_monarch_comic_v1';
  const local=data('a',{[k]:{spent:1,best:{timing:9},seen:{'2026-12-10':true}}});
  const copy={data:data('a',{[k]:{spent:4,best:{timing:5,dodge:30},chests:{10:true}}})};
  assert.deepEqual(JSON.parse(mergedProgress(local,[copy],'a')[k]),
    {spent:4,best:{timing:9,dodge:30},chests:{10:true},seen:{'2026-12-10':true}});
});
