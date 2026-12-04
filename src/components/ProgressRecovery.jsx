import React, { useEffect, useRef, useState } from 'react';
import { sessions } from '../../lib/mmaReplay.js';
import { cloudPull, getCloudSession } from '../utils/cloudSync.js';
import { archivedWorkouts, checkpoint, createBackupPayload, historyKeys, mergedProgress, missingProgress, ownerKey,
  progressCounts, readLegacyPoints, restoreProgress, savedCopies } from '../utils/progressRecovery.js';

function summary(c) {
  return [c.workouts+' allenamenti', c.measures+' misure', c.loggedDays+' giorni di diario ('+c.metrics+' valori)', 'livello '+c.level+' · '+c.exp+' XP',
    ...(c.sessions ? [c.sessions+' sedute in Accademia'] : []), ...(c.other ? [c.other+' altre registrazioni'] : [])].join(' · ');
}

export default function ProgressRecovery({chatId, onHelp}) {
  const [open,setOpen] = useState(() => new URLSearchParams(location.search).has('recupera'));
  const [loading,setLoading] = useState(false), [copies,setCopies] = useState([]), [message,setMessage] = useState('');
  const [review,setReview] = useState(null), [unassigned,setUnassigned] = useState([]);
  const [telegramUnavailable,setTelegramUnavailable] = useState(false);
  const input = useRef(null), request = useRef(0);
  useEffect(()=>{
    function readStatus() {
      try { setTelegramUnavailable(JSON.parse(localStorage.getItem('shadow_monarch_tg_sync'))?.ok===false); } catch { setTelegramUnavailable(false); }
    }
    readStatus(); window.addEventListener('solo-telegram-sync', readStatus);
    return ()=>window.removeEventListener('solo-telegram-sync', readStatus);
  },[]);

  function preview(candidates) {
    const current = createBackupPayload().data;
    const merged = mergedProgress(current, candidates, chatId);
    setCopies(candidates);
    setReview({before:progressCounts(current), after:progressCounts(merged), more:missingProgress(current, merged)});
  }
  async function scan() {
    const ticket = ++request.current;
    setLoading(true); setMessage(''); setReview(null); setUnassigned([]);
    const candidates = [], unavailable = [];
    for (const key of historyKeys) {
      try { candidates.push(...readLegacyPoints(localStorage,key)); } catch { unavailable.push('una copia precedente'); }
    }
    const [durable,replays] = await Promise.allSettled([savedCopies(chatId), sessions()]);
    if (ticket !== request.current) return;
    if (durable.status === 'fulfilled') candidates.push(...durable.value); else unavailable.push('i salvataggi protetti');
    if (replays.status === 'fulfilled') {
      const archived = archivedWorkouts(replays.value, chatId);
      if (progressCounts(archived.data).workouts) candidates.push({createdAt:'',payload:archived});
    } else unavailable.push('l’archivio dei replay');
    candidates.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
    setUnassigned(candidates.filter(p=>p.payload?.data && !p.payload.data[ownerKey]).map(p=>p.payload));
    const list = candidates.filter(p=>p.payload?.data?.[ownerKey] === chatId);
    preview(list.map(p=>p.payload)); setLoading(false);
    setMessage([list.length ? list.length+' copie o archivi locali disponibili.' : 'Su questa apertura dell’app non ho trovato copie precedenti.',
      unavailable.length ? 'Non è stato possibile leggere '+unavailable.join(' e ')+'.' : ''].filter(Boolean).join(' '));
  }
  useEffect(() => {
    if (open && chatId) scan().catch(()=>{setLoading(false);setMessage('Lettura della memoria non riuscita. Puoi provare un file o il tuo account cloud.');});
    return () => { request.current++; };
  },[open,chatId]);
  async function addSource(load, label) {
    const ticket = ++request.current;
    setLoading(true);
    try {
      const payload = await load();
      if (ticket!==request.current) return;
      if (!payload?.data || payload.app !== 'solo-leveling-fit') throw new Error('Scegli un file di backup di Solo Levelling.');
      if (payload.data[ownerKey] && payload.data[ownerKey] !== chatId) throw new Error('Questa copia appartiene a un altro profilo.');
      preview([payload,...copies]); setMessage(label + (payload.data[ownerKey] ? ' pronta per il confronto.' : ' senza profilo indicato. Controlla che i dati siano tuoi.'));
    } catch (e) { if (ticket===request.current) setMessage(e.message || 'Copia non disponibile.'); }
    finally { if (ticket===request.current) setLoading(false); }
  }
  function exportFile() {
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(createBackupPayload())], {type:'application/json'}));
      const link = document.createElement('a'); link.href=url; link.download='shadow-monarch-backup-'+new Date().toISOString().slice(0,10)+'.json';
      document.body.append(link); link.click(); link.remove(); setTimeout(()=>URL.revokeObjectURL(url),60000);
      setMessage('Copia pronta. Su iPhone puoi salvarla in File e aprirla dall’altra icona.');
    } catch { setMessage('Esportazione non riuscita.'); }
  }
  async function recover() {
    setLoading(true);
    try {
      if (localStorage.getItem(ownerKey)!==chatId) throw new Error();
      restoreProgress(copies);
      // Wait for this separate copy before unloading the document that owns its transaction.
      await checkpoint().catch(() => {});
      if (new URLSearchParams(location.search).has('recupera')) location.assign(location.pathname);
      else location.reload();
    } catch { setLoading(false); setMessage('Recupero non riuscito. La copia resta disponibile.'); }
  }
  return <section className="cut-section progress-recovery">
    <button className="cut-setup" type="button" aria-expanded={open} onClick={()=>setOpen(!open)}><b>Recupera progressi</b></button>
    {open && <div>
      {chatId ? <>
        {telegramUnavailable && <p>L’ultima lettura dal diario Telegram è fallita. Puoi recuperare le copie del dispositivo, da file o dal tuo cloud.</p>}
        {loading && <p role="status">Cerco i salvataggi del profilo…</p>}
        {review && <><p>Su questo dispositivo · {summary(review.before)}</p>
          {review.more ? <><p><strong>Dopo il recupero</strong> · {summary(review.after)}</p>
            <button type="button" className="cut-primary" disabled={loading} onClick={recover}>Recupera i dati mancanti</button></>
            : <p>Le fonti lette finora non aggiungono progressi al diario attuale.</p>}</>}
        <p>Safari e l’icona sulla Home possono avere salvataggi distinti. Se vedi i progressi nell’altra apertura, esporta lì la copia e scegli qui il file.</p>
        {unassigned.length>0 && <button type="button" disabled={loading} onClick={()=>{
          preview([...copies,...unassigned]); setUnassigned([]); setMessage('Copie senza profilo incluse nel confronto. Verifica che i progressi siano tuoi.');
        }}>Confronta anche le {unassigned.length} copie senza profilo</button>}
        <div className="mma-reference-options">
          <button type="button" disabled={loading} onClick={exportFile}>Esporta una copia</button>
          <button type="button" disabled={loading} onClick={()=>input.current.click()}>Scegli file di backup</button>
          {getCloudSession().userId ? <button type="button" disabled={loading} onClick={()=>addSource(async ()=>(await cloudPull()).backup,'Copia cloud')}>Cerca nel mio cloud</button>
            : <button type="button" onClick={onHelp}>Accedi al tuo backup cloud</button>}
        </div><input hidden ref={input} type="file" accept=".json,application/json" onChange={e=>{
          const file=e.target.files?.[0]; e.target.value=''; if (file) void addSource(async ()=>JSON.parse(await file.text()),'Copia da file');
        }}/>{message && <p role="status">{message}</p>}
      </> : <p>Scegli il tuo profilo per cercare le copie.</p>}
    </div>}
  </section>;
}
