import { getFrames, repetitions, replayPhotoBlob, restoreReplayRecord, sessions } from '../../lib/mmaReplay.js';
import { cameraReplay, reviewExcerpt } from '../../lib/archivedCamera.js';
import { readConnection } from './familyMenuLink.js';
import { cloudPull, getCloudSession } from './cloudSync.js';
import { EMANUELE_CHAT_ID as owner } from './fuelPlan.js';
import { archivedWorkouts, checkpoint, createBackupPayload, hasProgress, historyKeys, ownerKey,
  readLegacyPoints, restorePrivateData, savedCopies } from './progressRecovery.js';

const endpoint='/api/telegram/remind?task=backup-personale';
const deviceKey='solo_backup_device_v1', lastKey='solo_backup_confirmed_v1';
const recoveryVersionKey='solo_backup_recovery_version', recoveryVersion='2';
export const archiveKey='shadow_monarch_archivio_verificato_v1';
export const backupEvent='solo-private-backup-state';
const encoder=new TextEncoder(), decoder=new TextDecoder();
const transient=['tg_sync','ls_version','auto_backup_meta','daily_restore_meta'];
let state={phase:'idle'}, active, localSignature, replayDirty=true, queued=false, restoring=false;
const allowed=()=>{
  try {
    const family=readConnection(owner);
    return localStorage.getItem(ownerKey)===owner && !(family?.view && !family.edit);
  } catch {return false;}
};
const check=()=>{if (!allowed()) throw new Error('Apri il profilo personale di Emanuele.');};
const publish=next=>{state={...state,...next}; window.dispatchEvent(new Event(backupEvent));};
export const privateBackupAllowed=allowed;
export function privateBackupState() {
  let saved=null; try { saved=JSON.parse(localStorage.getItem(lastKey)); } catch {}
  return {...state, paired:allowed() && Boolean(localStorage.getItem(deviceKey)), saved};
}
async function call(action,params={}) {
  check();
  const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),22000);
  try {
    const res=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',signal:ctrl.signal,
      headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...params})});
    const body=await res.json().catch(()=>({}));
    if (!res.ok) {
      if (res.status===401 && action!=='abbina') localStorage.removeItem(deviceKey);
      throw new Error(body.error || 'Il cloud non risponde. Riproverò al ritorno della connessione.');
    }
    return body;
  } finally {clearTimeout(timer);}
}
function b64(bytes) {
  let str=''; for (let i=0;i<bytes.length;i+=16000) str+=String.fromCharCode(...bytes.subarray(i,i+16000));
  return btoa(str);
}
function unb64(text) {return Uint8Array.from(atob(text),ch=>ch.charCodeAt(0));}
async function digest(text) {
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(text)));
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
async function inventory() {
  const docs=new Map(); let cursor='0',device;
  do {
    const page=await call('indice',{cursor});
    cursor=page.cursor; device=page.device; for (const entry of page.entries) docs.set(entry.name,entry);
  } while (cursor!=='0');
  return {docs,device};
}
async function upload(name,value,docs) {
  const bytes=encoder.encode(JSON.stringify(value)), parts=[],chunks=[];
  for (let i=0;i<bytes.length;i+=96000) {
    const part=b64(bytes.subarray(i,i+96000)); parts.push(part); chunks.push(await digest(part));
  }
  const hash=await digest(chunks.join(':')), previous=docs.get(name)?.hash || '';
  if (previous===hash) return;
  const {absent}=await call('mancanti',{chunks});
  for (const i of new Set(absent)) await call('invia',{hash:chunks[i],part:parts[i]});
  const result=await call('conferma',{name,previous,hash,chunks});
  if (result.hash!==hash) throw new Error('Conferma del cloud incompleta.');
  docs.set(name,{name,...result});
}
async function download(hash) {
  const {chunks}=await call('parti',{hash});
  if (await digest(chunks.join(':'))!==hash) throw new Error('Indice della copia non integro.');
  const parts=[]; let size=0;
  for (const item of chunks) {
    const {part}=await call('leggi',{hash:item});
    if (await digest(part)!==item) throw new Error('Una parte della copia va scaricata di nuovo.');
    const bytes=unb64(part); parts.push(bytes); size+=bytes.length;
  }
  const result=new Uint8Array(size); let off=0;
  for (const bytes of parts) {result.set(bytes,off); off+=bytes.length;}
  return JSON.parse(decoder.decode(result));
}
async function packFrames(record) {
  const saved=[];
  for (const frame of record.saved) {
    const blob=replayPhotoBlob(frame.photo);
    if (frame.photo && !blob) throw new Error('Un fotogramma usa un formato non leggibile. La copia è in attesa.');
    saved.push({...frame,photo:blob ? {type:blob.type,base64:b64(new Uint8Array(await blob.arrayBuffer()))} : null});
  }
  return {id:record.id,saved};
}
function unpackFrames(record) {
  return {...record,saved:record.saved.map(frame=>({...frame,photo:frame.photo ?
    {type:frame.photo.type,bytes:unb64(frame.photo.base64).buffer} : null}))};
}
function coreData() {
  const snapshot=createBackupPayload(),data={};
  for (const key of snapshot.keys) if (!transient.some(k=>key==='shadow_monarch_'+k)) data[key]=snapshot.data[key];
  return data;
}
async function localSources() {
  const copies=[];
  const [points,archive]=await Promise.allSettled([savedCopies(owner),sessions()]);
  if (points.status==='fulfilled') copies.push(...points.value.map(p=>p.payload));
  if (archive.status==='fulfilled') copies.push(archivedWorkouts(archive.value,owner));
  for (const k of historyKeys) {
    try {for (const p of readLegacyPoints(localStorage,k)) if (p.payload.data[ownerKey]===owner) copies.push(p.payload);}
    catch { /* Other independent sources can still recover the journal. */ }
  }
  if (getCloudSession().userId) {
    try {
      const {backup}=await cloudPull();
      if (backup?.data?.[ownerKey]===owner) copies.unshift(backup);
    } catch {publish({extra:'Il backup del precedente account è consultabile anche da Recupera progressi.'});}
  }
  return copies;
}
function historicalCopy(source) {
  if (source?.owner!==owner || source.format!=='storico-personale-v1') throw new Error('Archivio di un altro profilo.');
  const data={...source.payload?.data,[ownerKey]:owner,[archiveKey]:JSON.stringify(source)};
  return {data};
}
const activeCamera=()=>[...document.querySelectorAll('video')].some(v=>v.srcObject?.active);
async function pull(docs) {
  const entries=[...docs.values()].sort((a,b)=>b.savedAt-a.savedAt);
  const local=await localSources(), copies=[],historySeen=new Set(),reports=new Map();
  for (const e of entries.filter(e=>e.name.startsWith('profilo/'))) {
    copies.push({data:await download(e.hash)}); historySeen.add(e.hash);
  }
  for (const e of entries.filter(e=>e.name.startsWith('origine/'))) {
    const source=await download(e.hash);
    copies.push(historicalCopy(source));
    for (const row of source.reviewRegister || []) {
      if (!row.id || row.owner && String(row.owner)!==owner) continue;
      const key=row.type+'/'+row.id;
      if (!reports.has(key) || row.revision>reports.get(key).revision) reports.set(key,row);
    }
  }
  // Also inspect older core versions. A new empty device or a reset must not hide a better backup.
  for (const e of entries.filter(e=>e.name.startsWith('profilo/'))) {
    let offset=0;
    for (;;) {
      const {versions}=await call('versioni',{name:e.name,offset});
      for (let i=0; i<versions.length; i+=2) {
        const hash=versions[i]; if (historySeen.has(hash)) continue;
        historySeen.add(hash); copies.push({data:await download(hash)});
      }
      if (versions.length<64) break; offset+=32;
    }
  }
  check();
  let changes=restorePrivateData([...copies,...local],localStorage);
  for (const row of reports.values()) if (row.type==='session') {
    if (await restoreReplayRecord('seduta',{...row,owner,fromRegister:true},owner)) changes++;
  }
  for (const row of reports.values()) if (row.type==='annotation') {
    const excerpt=reviewExcerpt(row);
    if (!excerpt || !reports.has('session/'+row.session)) continue;
    if (await restoreReplayRecord('ripetizione',excerpt.rep,owner)) changes++;
    if (!await getFrames(excerpt.rep.id) && await restoreReplayRecord('fotogrammi',excerpt.frames,owner)) changes++;
  }
  const registers=entries.filter(e=>e.name.startsWith('registro/'));
  for (const [index,entry] of registers.entries()) {
    publish({message:'Recupero il registro della camera · '+(index+1)+' di '+registers.length});
    const source=await download(entry.hash);
    if (source.owner!==owner || source.format!=='registro-camera-v1') throw new Error('Registro camera non valido.');
    for (const record of source.records) {
      check();
      const {session,rep,frames}=cameraReplay(record,owner);
      if (await restoreReplayRecord('seduta',session,owner)) changes++;
      if (await restoreReplayRecord('ripetizione',rep,owner)) changes++;
      if (!await getFrames(rep.id) && await restoreReplayRecord('fotogrammi',frames,owner)) changes++;
    }
  }
  for (const kind of ['seduta','ripetizione','fotogrammi']) {
    for (const entry of entries.filter(e=>e.name.startsWith(kind+'/'))) {
      const id=entry.name.split('/').pop();
      if (kind==='fotogrammi' && await getFrames(id)) continue;
      const row=await download(entry.hash); check();
      if (row.id!==id) throw new Error('Identificativo del replay non valido.');
      if (await restoreReplayRecord(kind,kind==='fotogrammi' ? unpackFrames(row) : row,owner)) changes++;
    }
  }
  const archive=archivedWorkouts(await sessions(),owner);
  changes+=restorePrivateData([archive]);
  await checkpoint();
  return changes;
}
async function synchronize(restore,force) {
  check();
  if (!navigator.onLine) throw new Error('Senza connessione. Riprendo il backup quando torni online.');
  if (!restore && activeCamera()) {replayDirty=true; publish({phase:'pending',message:'Backup in attesa della chiusura della camera.'});return;}
  const before=coreData(), sign=JSON.stringify(before);
  if (!restore && !force && sign===localSignature) return;
  publish({phase:'working',message:restore ? 'Cerco le copie e recupero i dati del tuo profilo…' : 'Salvo le modifiche nel cloud…'});
  const {docs,device}=await inventory();
  if (localStorage.getItem(deviceKey)!==device) throw new Error('Ricollega questo dispositivo al cloud personale.');
  // Keep the installed version intact before merging in records from other devices.
  const core='profilo/'+device;
  if (restore && hasProgress(before)) await upload(core,before,docs);
  let recovered=0;
  if (restore) recovered=await pull(docs);
  const data=coreData(); await upload(core,data,docs);
  let repCount=0,frameCount=0;
  for (const session of await sessions()) {
    if (session.owner!==owner) continue;
    if (!session.historicalCamera) await upload('seduta/'+device+'/'+session.id,session,docs);
    for (const rep of await repetitions(session.id)) {
      if (rep.historicalCamera) {
        if (rep.notes?.length || rep.feedback || rep.rotationReview || rep.verdict!==rep.originalVerdict)
          await upload('ripetizione/'+device+'/'+rep.id,rep,docs);
        repCount++; frameCount+=rep.count || 0; continue;
      }
      await upload('ripetizione/'+device+'/'+rep.id,rep,docs); repCount++;
      const name='fotogrammi/'+rep.id;
      if (!docs.has(name)) {
        const record=await getFrames(rep.id);
        if (!record || !Array.isArray(record.saved) || record.saved.length!==rep.count)
          throw new Error('Il replay locale è incompleto. La copia dei progressi è conservata.');
        await upload(name,await packFrames(record),docs);
      }
      frameCount+=rep.count || 0;
    }
  }
  check();
  const saved={at:Date.now(),repCount,frameCount};
  localStorage.setItem(lastKey,JSON.stringify(saved));
  if (restore) localStorage.setItem(recoveryVersionKey,recoveryVersion);
  localSignature=JSON.stringify(data);
  publish({phase:'saved',message:recovered ? 'Recupero completato. Riapri il diario per vedere i dati.' : 'Copia verificata nel cloud.',recovered});
  window.dispatchEvent(new Event('solo-private-restored'));
}
export async function syncPrivateBackup({restore=false,force=false}={}) {
  if (!allowed() || !localStorage.getItem(deviceKey)) return;
  if (active) {
    if (restore && !restoring) {await active; return syncPrivateBackup({restore:true,force:true});}
    queued=true; return active;
  }
  restoring=restore;
  const wasDirty=replayDirty;
  replayDirty=false;
  // Keep changes recorded while the current upload is in flight.
  active=synchronize(restore,force || wasDirty).catch(err=>{
    replayDirty=true; publish({phase:'pending',message:err.message || 'Salvataggio in attesa.'});
  }).finally(()=>{
    active=null; restoring=false;
    if (queued) {queued=false; setTimeout(()=>void syncPrivateBackup(),1000);}
  });
  return active;
}
export async function pairPrivateBackup(code) {
  const {device}=await call('abbina',{code}); check();
  localStorage.setItem(deviceKey,device); replayDirty=true;
  localStorage.setItem('solo_backup_recover_pending','1');
  publish({phase:'working',message:'Dispositivo collegato. Avvio il recupero.'});
  await syncPrivateBackup({restore:true,force:true});
  if (state.phase==='saved') localStorage.removeItem('solo_backup_recover_pending');
}
export async function disconnectPrivateBackup() {
  await call('scollega'); localStorage.removeItem(deviceKey); localStorage.removeItem('solo_backup_recover_pending');
  localSignature=null; publish({phase:'idle',message:'Backup disattivato su questo dispositivo.'});
}
export function startPrivateBackup() {
  let timer, checkedDevice=false;
  const run=async()=>{
    if (!allowed() || document.hidden) return;
    if (!localStorage.getItem(deviceKey)) {
      if (checkedDevice || !navigator.onLine) return;
      checkedDevice=true;
      try {
        const {device}=await call('dispositivo'); check();
        if (!device) return;
        localStorage.setItem(deviceKey,device); localStorage.setItem('solo_backup_recover_pending','1');
      } catch {checkedDevice=false;return;}
    }
    const restore=localStorage.getItem('solo_backup_recover_pending')==='1' || localStorage.getItem(recoveryVersionKey)!==recoveryVersion;
    void syncPrivateBackup({restore}).then(()=>{if (restore && state.phase==='saved') localStorage.removeItem('solo_backup_recover_pending');});
  };
  const soon=()=>{clearTimeout(timer); timer=setTimeout(run,900);};
  const replay=()=>{replayDirty=true;soon();};
  const events=['online','focus','storage','solo-backup-changed','shadow_training_log','shadow_cut_sync','solo-family-menu-changed'];
  for (const event of events) window.addEventListener(event,soon);
  window.addEventListener('solo-replay-changed',replay); document.addEventListener('visibilitychange',soon);
  const tick=setInterval(run,20000); soon();
  return ()=>{clearInterval(tick);clearTimeout(timer);for (const e of events) window.removeEventListener(e,soon);
    window.removeEventListener('solo-replay-changed',replay); document.removeEventListener('visibilitychange',soon);};
}
