import { useCallback, useRef, useState } from 'react';
import { captureRep, flushReviews, newSession, putSession, queueReview, repetitions, reviewCounts } from '../../lib/mmaReplay.js';

import { FREE_LIMITS, buildFreeClip, fitClip, readTrainLog, trainSender } from '../../lib/mmaTrain.js';
import { readChatId } from '../../lib/mmaClips.js';

export default function useMmaArchive() {
  const roundSink = useRef(null);
  const session = useRef(null), pending = useRef(new Set()), publishing = useRef(Promise.resolve()), free = useRef({ id: null, n: 0, at: 0, clips: [] });
  const [latest, setLatest] = useState(null), [error, setError] = useState('');
  // Lezioni, round e riflessi: lo scheletro va anche nel registro train (le combo hanno il loro invio).
  // Le clip partono insieme a fine seduta: il server accetta 12 richieste al minuto, condivise col coach.
  // shortcut: una seduta chiusa senza finire perde le sue clip libere; se servono, salvarle nella coda offline.
  // Mai bloccare il replay: ogni errore qui si ignora.
  const flushFree = () => { const clips = free.current.clips.splice(0); if (clips.length) void trainSender.send(clips); };
  const sendFree = (owner, o) => {
    try {
      if (!owner || owner.mode === 'combo' || !readTrainLog() || !readChatId()) return;
      const f = free.current, now = Date.now();
      if (f.id !== owner.id) { flushFree(); Object.assign(f, { id: owner.id, n: 0, at: 0 }); }
      if (f.n >= FREE_LIMITS.perSession || (!o.bookmarked && now - f.at < FREE_LIMITS.gapMs)) return;
      const clip = fitClip(buildFreeClip({ ...o, src: owner.mode, ex: owner.exerciseId, sessionTitle: owner.title, session: owner.id, n: f.n + 1 }));
      if (!clip) return;
      f.n += 1; f.at = now; f.clips.push(clip);
    } catch { /* il replay locale va avanti */ }
  };
  const saveSession = useCallback(row => {
    session.current = row;
    if (row.finished) { try { flushFree(); } catch { /* mai bloccare il salvataggio */ } }
    if (row.finished && readTrainLog() && row.owner && row.owner === readChatId()) {
      const owner = readChatId(), writes = Array.from(pending.current);
      publishing.current = publishing.current.catch(()=>{}).then(async () => {
        await Promise.allSettled(writes);
        const reps = await repetitions(row.id);
        await queueReview({ type:'session', ...row, counts:reviewCounts(reps) },owner);
        await flushReviews();
      }).catch(()=>setError('Riepilogo conservato sul dispositivo. Puoi esportarlo dall’archivio settimanale.'));
    }
    return putSession(row).then(() => true, () => {
      setError('Memoria locale indisponibile. Salvataggio della seduta non riuscito.');
      return false;
    });
  }, []);
  const begin = useCallback((title, mode, setup = {}) => {
    setLatest(null); setError('');
    return saveSession({...newSession(title, mode), ...setup});
  }, [saveSession]);
  const update = useCallback(fields => {
    if (session.current) return saveSession({ ...session.current, ...fields, updatedAt: Date.now() });
  }, [saveSession]);
  const capture = useCallback(async options => {
    const owner = session.current;
    if (!options.recording) sendFree(owner, options);
    try {
      const write = captureRep({ ...options, session: owner });
      pending.current.add(write);
      let row;
      try { row=await write; } finally { pending.current.delete(write); }
      if (row && session.current?.id === owner.id) setLatest(last => !last || last.first <= row.first ? row : last);
      return row;
    } catch { setError('Replay non salvato. Controlla lo spazio disponibile sul dispositivo.'); return null; }
  }, []);
  const settle=useCallback(async()=>{
    const writes=Array.from(pending.current);
    const results=await Promise.allSettled(writes);
    return results.every(r=>r.status==='fulfilled' && r.value);
  },[]);
  return { session, roundSink, begin, update, capture, latest, error, settle };
}
