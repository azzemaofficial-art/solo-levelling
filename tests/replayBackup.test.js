import test from 'node:test';
import assert from 'node:assert/strict';
import { comboProgress, comboSummary, planReplayBackup, replayReceipt, compressFrames, decodeDocument } from '../src/utils/replayBackup.js';
import { backupEntries, personalVault } from '../lib/personalVault.js';
import { saveSummary } from '../src/utils/saveSummary.js';

const rep=(id,change={})=>({id,at:new Date(2025,2,1,16).getTime()+id*1000,
  sessionMode:'combo',count:10,videoType:'video/mp4',videoBytes:300000,...change});
const names=queue=>queue.map(({rep,kind})=>kind+'/'+rep.id);

test('prima i video brevi, poi i fotogrammi e infine i video grandi o dei round',()=>{
  const rows=[rep(1),rep(2,{videoType:null}),rep(3,{videoBytes:1900000}),rep(4,{sessionMode:'camera'}),rep(5)];
  const docs=new Set(['fotogrammi/1','filmato/3']);
  assert.deepEqual(names(planReplayBackup(rows,docs)),['filmato/5','filmato/1',
    'fotogrammi/5','fotogrammi/4','fotogrammi/3','fotogrammi/2','filmato/4']);
  assert.equal(comboProgress(rows,docs).total,4);
  assert.equal(comboProgress(rows,docs).videos,3);
  assert.equal(comboProgress(rows,docs).films,1);
});

test('invio interrotto, la sola scheda non basta e al rientro partono solo i file mancanti',()=>{
  const rows=Array.from({length:11},(_,i)=>rep(i+1));
  const docs=new Set(['ripetizione/telefono/1',...rows.slice(2,7).map(r=>'fotogrammi/'+r.id)]);
  assert.deepEqual(replayReceipt(rows,docs),{repCount:5,frameCount:50,pending:11});
  assert.equal(comboSummary(comboProgress(rows,docs)),'Video 0/11 · Replay con fotogrammi 5/11');
  const initial=names(planReplayBackup(rows,docs));
  assert.equal(initial.length,17);
  for(const name of initial.slice(0,11))docs.add(name);
  assert.equal(comboSummary(comboProgress(rows,docs)),'Video 11/11 · Replay con fotogrammi 5/11');
  assert.equal(comboProgress(rows,docs).complete,false);
  const resumed=names(planReplayBackup(rows,docs));
  assert.deepEqual(resumed,initial.slice(11));
  assert.deepEqual(replayReceipt(rows,docs),{repCount:5,frameCount:50,pending:6});
  for(const name of resumed)docs.add(name);
  assert.equal(comboProgress(rows,docs).complete,true);
  assert.deepEqual(planReplayBackup(rows,docs),[]);
  assert.deepEqual(replayReceipt(rows,docs),{repCount:11,frameCount:110,pending:0});
});

test('contatori per l’ultimo giorno di combo, senza confondere video e sole pose',()=>{
  const day=rep(3,{videoType:null});
  const rows=[rep(1,{at:day.at-86400000}),day,rep(4,{sessionMode:'camera',at:day.at+86400000})];
  assert.equal(comboSummary(comboProgress(rows,new Set(['fotogrammi/3']))),'Replay con fotogrammi 1/1');
  assert.equal(comboProgress([],new Set()),null);
});

test('profilo salvato durante un invio o un’interruzione, nessuna conferma prematura dei replay',()=>{
  for (const [phase,pending] of [['pending',0],['working',2],['idle',null],['idle',1],['saved',0]]) {
    const cloud={paired:true,phase,saved:{at:Date.now(),pending}};
    assert.equal(saveSummary({cloud}).safe,phase==='saved');
  }
});

test('archivio Mac, le immagini non ripartono dal telefono e le pose restano recuperabili',()=>{
  const fields=['fotogrammi/1','x|100|mac-video','fotogrammi/2','y|120|mac','fotogrammi/3','z|152'];
  const old=backupEntries(fields,false), entries=backupEntries(fields,true);
  assert.ok(old.some(e=>e.name==='filmato/1'));
  assert.ok(!entries.some(e=>e.name==='filmato/1'));
  const docs=new Map(entries.map(e=>[e.name,e]));
  const rows=[rep(1),rep(2,{videoType:null}),rep(3)];
  assert.deepEqual(names(planReplayBackup(rows,docs)),['filmato/3']);
  assert.deepEqual(replayReceipt(rows,docs),{repCount:1,frameCount:10,archived:2,pending:1});
  assert.equal(comboProgress(rows,docs).total,1);
  assert.equal(comboProgress(rows.slice(0,2),docs),null);
  assert.equal(docs.get('fotogrammi/1').hash,'x');
});

test('salvataggio senza perdita, ripristino di vecchi e nuovi formati e rifiuto della copia troncata',async()=>{
  const record={id:'a',saved:Array.from({length:250},(_,i)=>({t:i*31,points:[[i,120,99]],photo:{type:'image/jpeg',base64:'AQIDBA=='}}))};
  const raw=new TextEncoder().encode(JSON.stringify(record));
  const compressed=await compressFrames(raw);
  assert.ok(compressed.length<raw.length);
  assert.deepEqual(await decodeDocument(raw),record);
  assert.deepEqual(await decodeDocument(compressed),record);
  await assert.rejects(decodeDocument(compressed.slice(0,10)));
  const small=raw.slice(0,20);
  assert.equal(await compressFrames(small),small);
});

test('quota esaurita distinta dal guasto temporaneo, senza esporre i dettagli del provider',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({error:'ERR DB capacity quota exceeded. Threshold: 42'}),{status:400}));
  const env=process.env;
  t.mock.property(process,'env',{...env,KV_REST_API_TOKEN:'test',KV_REST_API_URL:'https://test.invalid'});
  const res={setHeader(){},status(n){this.code=n;return this;},json(v){this.body=v;}};
  await personalVault({method:'POST',headers:{origin:'https://solo-levelling-steel.vercel.app',cookie:'__Host-solo-backup='+'a'.repeat(64)},body:{action:'indice'}},res);
  assert.equal(res.code,507);
  assert.match(res.body.error,/Spazio/);
  assert.doesNotMatch(res.body.error,/42/);
});
