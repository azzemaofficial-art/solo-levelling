import React, { lazy, Suspense, useEffect, useState } from 'react';
import { sessions, repetitions } from '../../lib/mmaReplay.js';
import { readCharacterProgress, progressRestoredEvent } from '../utils/progressRecovery.js';
import { TRAINING_LOG_EVENT, readTrainingLog } from '../utils/trainingLog.js';
import { xpNeededFor } from '../utils/xpLogic.js';
import { comboSummary } from '../utils/replayBackup.js';
import { archiveKey, backupEvent, disconnectPrivateBackup, pairPrivateBackup, privateBackupAllowed,
  privateBackupState, syncPrivateBackup } from '../utils/privateBackup.js';

function readArchive() {
  try {return JSON.parse(localStorage.getItem(archiveKey));} catch {return null;}
}
function visibleProgress() {
  try {return {...readCharacterProgress(),workouts:readTrainingLog().length};}
  catch {return {level:1,exp:0,workouts:0};}
}
const FrameReview=lazy(()=>import('./MmaFrameReview'));
export default function PrivateBackup() {
  const [status,setStatus]=useState(privateBackupState), [archive,setArchive]=useState(readArchive);
  const [code,setCode]=useState(''), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const [recordings,setRecordings]=useState([]),[review,setReview]=useState(null);
  const [progress,setProgress]=useState(visibleProgress);
  useEffect(()=>{
    const update=()=>{setStatus(privateBackupState()); setArchive(readArchive()); setProgress(visibleProgress());};
    const events=[backupEvent,progressRestoredEvent,TRAINING_LOG_EVENT,'solo-backup-changed','solo-family-menu-changed'];
    events.forEach(event=>window.addEventListener(event,update));
    return ()=>events.forEach(event=>window.removeEventListener(event,update));
  },[]);
  if (!privateBackupAllowed()) return null;
  const work=async fn=>{setBusy(true);setError('');try {await fn();} catch(err){setError(err.message || 'Connessione non riuscita.');} finally {setBusy(false);}};
  const waiting=busy || status.phase==='working';
  const quiz=(archive?.learning || []).reduce((best,row)=>Number(row.xp)>Number(best?.xp || 0) ? row : best,null);
  return <section className="cut-section progress-recovery private-backup" aria-labelledby="solo-cloud-title">
    <h2 id="solo-cloud-title">Cloud personale</h2>
    <p><strong>Personaggio · Livello {progress.level} · {progress.exp}/{xpNeededFor(progress.level)} XP</strong><br/>{progress.workouts} {progress.workouts===1 ? 'voce' : 'voci'} nel diario allenamenti</p>
    {!status.paired ? <form onSubmit={e=>{e.preventDefault();void work(async()=>{await pairPrivateBackup(code);setCode('');});}}>
      <p><strong>Come si fa, in 3 passi</strong></p>
      <ol className="cloud-steps">
        <li>Apri Telegram sul bot di Solo Levelling: <a href="https://t.me/Solo_levelling_master_bot" target="_blank" rel="noreferrer">tocca qui per aprirlo</a>.</li>
        <li>Scrivigli <strong>/salvataggio</strong>. Ti risponde con un codice lungo: toccalo e si copia.</li>
        <li>Torna qui, incolla il codice nel riquadro e premi il pulsante. Il codice vale 15 minuti.</li>
      </ol>
      <label htmlFor="solo-cloud-code">Incolla qui il codice che ti ha dato il bot</label>
      <input id="solo-cloud-code" value={code} onChange={e=>setCode(e.target.value)} autoCapitalize="characters" autoComplete="one-time-code" spellCheck={false} maxLength={45}/>
      <p>Collega una volta l’app che usi per allenarti. Recupera le copie disponibili e attiva il salvataggio automatico di personaggio, diario, pesi e replay.</p>
      <button type="submit" className="cut-primary" disabled={waiting || code.replace(/[-\s]/g,'').length!==20}>Collega e recupera</button>
    </form> : <>
      {status.saved && <p><strong>Ultima copia del profilo</strong> · {new Date(status.saved.at).toLocaleString('it-IT')}
        {status.saved.liftCount != null && <><br/>{status.saved.liftCount} {status.saved.liftCount === 1 ? 'carico salvato' : 'carichi salvati'}</>}
        {status.saved.auraCount != null && <><br/>{status.saved.auraCount} prove combo · {status.saved.exampleCount} esempi personali</>}
        <br/>{status.saved.pending == null ? 'Replay da verificare' : <>{status.saved.repCount} replay con fotogrammi · {status.saved.frameCount} fotogrammi</>}</p>}
      {status.saved?.combo && <p><strong>Combo del {status.saved.combo.date} nel cloud</strong><br/>{comboSummary(status.saved.combo)}</p>}
      {status.saved?.archived>0 && <p>{status.saved.archived} replay archiviati sul Mac in Filmati → Solo Levelling → Replay MMA. Le pose restano nel Cloud personale.</p>}
      <p>Salvataggio automatico attivo. Se sei offline, la copia riprende quando riapri con connessione.</p>
      <div className="mma-reference-options">
        <button type="button" disabled={waiting} onClick={()=>work(()=>syncPrivateBackup({force:true}))}>Salva ora</button>
        <button type="button" disabled={waiting} onClick={()=>work(()=>syncPrivateBackup({restore:true,force:true}))}>Recupera dal cloud</button>
        <button type="button" disabled={waiting} onClick={()=>work(disconnectPrivateBackup)}>Scollega il telefono</button>
      </div>
    </>}
    {(error || status.message) && <p role="status">{error || status.message}</p>}
    {status.extra && <p>{status.extra}</p>}
    {status.paired && status.recovered>0 && <button className="cut-primary" type="button" onClick={()=>location.assign('./?pagina=progressi')}>Apri i progressi recuperati</button>}
    {status.paired && archive && <details><summary>Archivio recuperato</summary>
      {archive.characterSnapshot && <p>Copia del personaggio del {new Date(archive.characterSnapshot.date).toLocaleDateString('it-IT')} · livello {archive.characterSnapshot.level} · {archive.characterSnapshot.xp} XP</p>}
      {quiz && <p>Apprendimento Telegram · livello {quiz.level} · {Number(quiz.xp).toLocaleString('it-IT')} XP</p>}
      <p>{archive.meals.length} pasti · {archive.coachSamples.length} campioni del coach</p>
      {archive.motion?.replays>0 && <><p>{archive.motion.replays} registrazioni della camera · {archive.motion.frames} fotogrammi dello scheletro</p>
        <button type="button" className="cut-secondary" onClick={()=>work(async()=>{
          const groups=(await sessions()).filter(s=>s.historicalCamera || s.fromRegister);
          const rows=(await Promise.all(groups.map(s=>repetitions(s.id)))).flat().sort((a,b)=>b.at-a.at);
          if (!rows.length) throw new Error('Il registro è ancora in recupero.');
          setRecordings(rows);setReview(rows[0]);
        })}>Rivedi una registrazione</button></>}
      {review && <><label>Registrazione <select value={review.id} onChange={e=>setReview(recordings.find(r=>r.id===e.target.value))}>
        {recordings.map(r=><option key={r.id} value={r.id}>{new Date(r.at).toLocaleString('it-IT')} · {r.title}</option>)}</select></label>
        <Suspense fallback={<p>Carico il replay…</p>}><FrameReview key={review.id} rep={review} onClose={()=>setReview(null)}/></Suspense></>}
      {archive.measurements?.map(m=><p key={m.date+m.label}>{m.date} · {m.label} · {m.value} {m.unit}</p>)}
      {archive.meals.length>0 && <details><summary>Pasti registrati</summary><ul>{[...archive.meals].reverse().map(m=><li key={m.ts}>{m.date} · {m.name} · {m.kcal} kcal</li>)}</ul></details>}
      {archive.coachSamples.length>0 && <details><summary>Campioni del coach</summary><ul>{archive.coachSamples.map(s=><li key={s.ts}>{String(s.ts).slice(0,10)} · {s.exercise} · {s.verdict || s.label}</li>)}</ul></details>}
    </details>}
  </section>;
}
