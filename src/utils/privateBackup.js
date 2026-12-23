import { getFrames, repetitions, replayPhotoBlob, restoreReplayRecord, sessions } from '../../lib/mmaReplay.js';
import { cameraReplay, reviewExcerpt } from '../../lib/archivedCamera.js';
import { comboProgress, planReplayBackup, replayReceipt, compressFrames, decodeDocument } from './replayBackup.js';
import { readConnection } from './familyMenuLink.js';
import { backupLiftCount } from './liftMemory.js';
import { AURA_KEY } from '../../lib/mmaAura.js';
import { LESSON_KEY, TEMPLATE_KEY } from '../../lib/mmaTemplates.js';
import { cloudPull, getCloudSession } from './cloudSync.js';
import { EMANUELE_CHAT_ID as owner } from './fuelPlan.js';
import { announceProgressRestore, archiveKey, archivedWorkouts, checkpoint, createBackupPayload, hasProgress, ownerKey,
  ownedLocalCopies, progressCounts, restorePrivateData, restoreProgress } from './progressRecovery.js';

const endpoint='/api/telegram/remind?task=backup-personale';
const deviceKey='solo_backup_device_v1', lastKey='solo_backup_confirmed_v1';
const recoveryVersionKey='solo_backup_recovery_version', recoveryVersion='4';
const restorePendingKey='solo_backup_recover_pending';
export { archiveKey };
export const backupEvent='solo-private-backup-state';
const encoder=new TextEncoder();
const transient=['tg_sync','ls_version','auto_backup_meta','daily_restore_meta','archivio_verificato_v1','session_step','shop'];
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
export async function comboReceipt(data) {
  const rows=JSON.parse(data[AURA_KEY] || '[]');
  const examples=JSON.parse(data[TEMPLATE_KEY] || 'null');
  return {auraCount:rows?.length ?? 0,exampleCount:examples?.items?.length ?? 0,
    auraHash:await digest(data[AURA_KEY] || '[]'),templateHash:await digest(data[TEMPLATE_KEY] || 'null')};
}
async function inventory() {
  const docs=new Map(); let cursor='0',device;
  do {
    const page=await call('indice',{cursor,archiveAware:true});
    cursor=page.cursor; device=page.device; for (const entry of page.entries) docs.set(entry.name,entry);
  } while (cursor!=='0');
  return {docs,device};
}
async function upload(name,value,docs) {
  const binary=value instanceof Uint8Array;
  const raw=binary ? value : encoder.encode(JSON.stringify(value)), chunks=[];
  const bytes=name.startsWith('fotogrammi/') ? await compressFrames(raw) : raw;
  if (binary && bytes.length>1024*96000) throw new Error('Filmato troppo grande per la copia privata. Originale conservato sul dispositivo.');
  const part=i=>b64(bytes.subarray(96000*i,96000*(i+1)));
  for (let i=0;i<bytes.length;i+=96000) chunks.push(await digest(part(i/96000)));
  const hash=await digest(chunks.join(':')), previous=docs.get(name)?.hash || '';
  if (previous===hash) return;
  const {absent}=await call('mancanti',{chunks});
  const todo=[...new Set(absent)];
  for (let i=0;i<todo.length;i+=3)
    await Promise.all(todo.slice(i,i+3).map(j=>call('invia',{hash:chunks[j],part:part(j)})));
  const result=await call('conferma',{name,previous,hash,chunks});
  if (result.hash!==hash) throw new Error('Conferma del cloud incompleta.');
  docs.set(name,{name,...result});
}
async function download(hash,binary=false) {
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
  return binary ? result.buffer : decodeDocument(result);
}
async function packFrames(record) {
  const saved=[];
  for (const frame of record.saved) {
    const blob=replayPhotoBlob(frame.photo);
    if (frame.photo && !blob) return null;
    saved.push({...frame,photo:blob ? {type:blob.type,base64:b64(new Uint8Array(await blob.arrayBuffer()))} : null});
  }
  return {id:record.id,saved,...(record.movie && {videoType:record.movie.type,videoBytes:record.movie.bytes.byteLength})};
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
  const [points,archive]=await Promise.allSettled([ownedLocalCopies(owner),sessions()]);
  const copies=points.status==='fulfilled' ? points.value : [];
  if (archive.status==='fulfilled') copies.push(archivedWorkouts(archive.value,owner));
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
  for (const e of entries.filter(e=>e.name.startsWith('combo/'))) {
    const source=await download(e.hash);
    if(source?.format!=='statistiche-combo-v1' || source.owner!==owner || !Array.isArray(source.rows))
      throw new Error('Archivio statistiche combo non valido.');
    copies.push({data:{[ownerKey]:owner,[AURA_KEY]:JSON.stringify(source.rows),
      ...(source.lesson && {[LESSON_KEY]:JSON.stringify(source.lesson)})}});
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
  if (changes) announceProgressRestore();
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
      const isFrames=kind==='fotogrammi';
      const movie=isFrames && docs.get('filmato/'+id);
      if (isFrames) {
        const existing=await getFrames(id);
        if (existing && (!movie || existing.movie)) continue;
      }
      const row=await download(entry.hash); check();
      if (row.id!==id) throw new Error('Identificativo del replay non valido.');
      if (movie && ['video/mp4','video/webm'].includes(row.videoType)) {
        const bytes=await download(movie.hash,true); check();
        if (bytes.byteLength!==row.videoBytes) throw new Error('Copia del filmato incompleta. Riprova il recupero.');
        row.movie={bytes,type:row.videoType};
      }
      if (await restoreReplayRecord(kind,isFrames ? unpackFrames(row) : row,owner)) changes++;
    }
  }
  const archive=archivedWorkouts(await sessions(),owner);
  const diaryChanges=restorePrivateData([archive]);
  if (diaryChanges) announceProgressRestore();
  changes+=diaryChanges;
  await checkpoint();
  return changes;
}
async function synchronize(restore,force) {
  check();
  if (!navigator.onLine) throw new Error('Senza connessione. Riprendo il backup quando torni online.');
  const before=coreData(), sign=JSON.stringify(before);
  const deferReplay=!restore && activeCamera();
  if (deferReplay && sign===localSignature) {replayDirty=true;return;}
  if (!restore && !force && sign===localSignature) return;
  publish({phase:'working',combo:null,message:restore ? 'Cerco le copie e recupero i dati del tuo profilo…' : 'Salvo le modifiche nel cloud…'});
  const {docs,device}=await inventory();
  if (localStorage.getItem(deviceKey)!==device) throw new Error('Ricollega questo dispositivo al cloud personale.');
  // Prima del recupero conserva il punto locale senza spostare la versione
  // corrente del cloud. Se la lettura si interrompe nessun profilo è sostituito.
  const core='profilo/'+device;
  if (restore && hasProgress(before)) await checkpoint().catch(()=>{});
  let recovered=0;
  if (restore) recovered=await pull(docs);
  check();
  if (localStorage.getItem(deviceKey)!==device) throw new Error('Il dispositivo collegato è cambiato. Riprova il recupero.');
  const data=coreData(); await upload(core,data,docs);
  // Solo dopo la conferma del profilo. Nel frattempo il telefono potrebbe
  // già contenere un altro peso: conta la copia inviata, non la memoria live.
  const liftCount=backupLiftCount(data);
  const receipt=await comboReceipt(data).catch(()=>({}));
  const stamp=({repCount,frameCount,pending,combo,archived})=>{ try { localStorage.setItem(lastKey,JSON.stringify({at:Date.now(),liftCount,repCount,frameCount,pending,combo,archived,...receipt})); } catch { /* la ricevuta locale può non avere spazio */ } };
  const last=privateBackupState().saved;
  stamp({repCount:last?.repCount || 0,frameCount:last?.frameCount || 0,pending:null,combo:null});
  if (deferReplay) {
    localSignature=JSON.stringify(data); replayDirty=true;
    publish({phase:'pending',combo:null,message:'Progressi e diario salvati. Il backup dei replay riprende alla chiusura della camera.'});
    return;
  }
  let historicalReps=0,historicalFrames=0;
  const rows=[];
  // Prima tutte le schede, anche quelle che IndexedDB restituisce per ultime.
  for (const session of (await sessions()).sort((a,b)=>b.at-a.at)) {
    if (session.owner!==owner) continue;
    if (!session.historicalCamera) await upload('seduta/'+device+'/'+session.id,session,docs);
    for (const rep of await repetitions(session.id)) {
      if (rep.historicalCamera) {
        if (rep.notes?.length || rep.feedback || rep.rotationReview || rep.verdict!==rep.originalVerdict)
          await upload('ripetizione/'+device+'/'+rep.id,rep,docs);
        historicalReps++; historicalFrames+=rep.count || 0; continue;
      }
      await upload('ripetizione/'+device+'/'+rep.id,rep,docs);
      rows.push(rep);
    }
  }
  const progress=()=>{
    check();
    const saved=replayReceipt(rows,docs), combo=comboProgress(rows,docs);
    stamp({...saved,repCount:saved.repCount+historicalReps,frameCount:saved.frameCount+historicalFrames,combo});
    return {combo,pending:saved.pending};
  };
  let current=progress();
  const queue=planReplayBackup(rows,docs);
  for (const [i,{rep,kind}] of queue.entries()) {
    if (activeCamera() && !restore) {
      replayDirty=true;
      publish({phase:'pending',...current,message:'Riprendo la copia dei replay quando chiudi la fotocamera.'});
      return;
    }
    const film=kind==='filmato';
    publish({phase:'working',...current,message:'Copia privata · '+(film?'video':'fotogrammi')+' · file '+(i+1)+' di '+queue.length+'. Tieni aperta l’app.'});
    const record=await getFrames(rep.id);
    if (film) {
      if (!record?.movie?.bytes || record.movie.bytes.byteLength!==rep.videoBytes) continue;
      await upload('filmato/'+rep.id,new Uint8Array(record.movie.bytes),docs);
    } else {
      if (!Array.isArray(record?.saved) || record.saved.length!==rep.count) continue;
      const packed=await packFrames(record);
      if (packed) await upload('fotogrammi/'+rep.id,packed,docs);
    }
    current=progress();
  }
  if (restore) {
    localStorage.setItem(recoveryVersionKey,recoveryVersion);
    localStorage.removeItem(restorePendingKey);
  }
  localSignature=JSON.stringify(data);
  if (current.pending) {
    publish({phase:'pending',...current,message:'Replay incompleti nel cloud · '+current.pending+'. Riapri l’app sul dispositivo che li ha registrati e tocca «Salva ora».'});
    return;
  }
  publish({phase:'saved',...current,message:recovered ? 'Recupero completato. I progressi e il diario sono aggiornati.' : 'Copia verificata nel cloud.',
    ...(restore && {recovered})});
}
export async function syncPrivateBackup({restore=false,force=false}={}) {
  if (!allowed() || !localStorage.getItem(deviceKey)) return;
  // Anche un invio accodato, manuale o al rientro online deve completare
  // l'eventuale recupero interrotto prima di caricare lo stato del telefono.
  if (restore) {
    try { localStorage.setItem(restorePendingKey,'1'); }
    catch { publish({phase:'pending',message:'Spazio insufficiente per avviare il recupero. Copia cloud invariata.'}); return; }
  }
  restore=restore || localStorage.getItem(restorePendingKey)==='1' ||
    localStorage.getItem(recoveryVersionKey)!==recoveryVersion;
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
    if (queued) {
      queued=false;
      // Dopo un errore il normale controllo periodico o il ritorno online
      // ritentano il recupero. Evita una seconda catena di tentativi rapidi.
      if (!restore || localStorage.getItem(restorePendingKey)!=='1')
        setTimeout(()=>void syncPrivateBackup(),1000);
    }
  });
  return active;
}
export async function pairPrivateBackup(code) {
  const {device}=await call('abbina',{code}); check();
  localStorage.setItem(deviceKey,device); replayDirty=true;
  localStorage.setItem(restorePendingKey,'1');
  publish({phase:'working',message:'Dispositivo collegato. Avvio il recupero.'});
  await syncPrivateBackup({restore:true,force:true});
}
export async function disconnectPrivateBackup() {
  await call('scollega'); localStorage.removeItem(deviceKey); localStorage.removeItem(restorePendingKey);
  localSignature=null; publish({phase:'idle',combo:null,pending:0,message:'Backup disattivato su questo dispositivo.',recovered:0});
}
export function startPrivateBackup() {
  let timer, checkedDevice=false, localCheck, stopped=false;
  async function restoreLocalOnOpen() {
    const c=progressCounts(coreData());
    if ((c.level>1 || c.exp>0) && c.workouts>0) return;
    const copies=await ownedLocalCopies(owner);
    if (!stopped && allowed() && restoreProgress(copies)) {
      announceProgressRestore();
      publish({message:'Ho trovato progressi nelle copie di questo dispositivo.'});
      await checkpoint().catch(()=>{});
    }
  }
  const run=async()=>{
    if (stopped || !allowed() || document.hidden) return;
    localCheck ||= restoreLocalOnOpen().catch(()=>{});
    await localCheck;
    if (stopped || !allowed()) return;
    if (!localStorage.getItem(deviceKey)) {
      if (checkedDevice || !navigator.onLine) return;
      checkedDevice=true;
      try {
        const {device}=await call('dispositivo'); check();
        if (!device) return;
        localStorage.setItem(deviceKey,device); localStorage.setItem(restorePendingKey,'1');
      } catch {checkedDevice=false;return;}
    }
    const restore=localStorage.getItem(restorePendingKey)==='1' || localStorage.getItem(recoveryVersionKey)!==recoveryVersion;
    void syncPrivateBackup({restore});
  };
  const soon=()=>{if (!timer) timer=setTimeout(()=>{timer=null;void run();},120);};
  const replay=()=>{replayDirty=true;soon();};
  const events=['online','focus','storage','solo-backup-changed','shadow_training_log','shadow_cut_sync','solo-family-menu-changed'];
  for (const event of events) window.addEventListener(event,soon);
  const visibility=()=>{
    if (!document.hidden) return soon();
    if (allowed()) {
      void checkpoint().catch(()=>{});
      if (navigator.onLine && localStorage.getItem(recoveryVersionKey)===recoveryVersion)
        void syncPrivateBackup();
    }
  };
  window.addEventListener('solo-replay-changed',replay); document.addEventListener('visibilitychange',visibility);
  const tick=setInterval(run,20000); soon();
  return ()=>{stopped=true;clearInterval(tick);clearTimeout(timer);for (const e of events) window.removeEventListener(e,soon);
    window.removeEventListener('solo-replay-changed',replay); document.removeEventListener('visibilitychange',visibility);};
}
