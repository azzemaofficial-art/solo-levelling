import { useCallback, useRef, useState } from 'react';
import { captureRep, flushReviews, newSession, putSession, queueReview, repetitions, reviewCounts } from '../../lib/mmaReplay.js';

import { readTrainLog } from '../../lib/mmaTrain.js';
import { readChatId } from '../../lib/mmaClips.js';

export default function useMmaArchive() {
  const session = useRef(null), pending = useRef(new Set()), publishing = useRef(Promise.resolve());
  const [latest, setLatest] = useState(null), [error, setError] = useState('');
  const saveSession = useCallback(row => {
    session.current = row;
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
    try {
      const write = captureRep({ ...options, session: owner });
      pending.current.add(write);
      let row;
      try { row=await write; } finally { pending.current.delete(write); }
      if (row && session.current?.id === owner.id) setLatest(last => !last || last.first <= row.first ? row : last);
      return row;
    } catch { setError('Replay non salvato. Controlla lo spazio disponibile sul dispositivo.'); return null; }
  }, []);
  return { session, begin, update, capture, latest, error };
}
