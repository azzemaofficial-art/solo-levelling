import React, { useEffect, useState } from 'react';
import { privateBackupState } from '../utils/privateBackup';

// La ricevuta del registro dei punti non conferma il salvataggio del video.
// Attendi la scrittura locale di ogni prova, anche se arriva fuori ordine.
export default function MmaComboReplays({rows,onOpen}) {
  const [saved,setSaved]=useState(null);
  useEffect(()=>{
    let active=true;
    Promise.allSettled(rows.map(row=>row.review)).then(results=>{
      if (active) setSaved(results.map(r=>r.status==='fulfilled' ? r.value : null));
    });
    return ()=>{ active=false; };
  },[rows]);
  if (!saved) return <p role="status">Salvo i replay sul dispositivo…</p>;
  const count=saved.filter(Boolean).length;
  const videos=saved.filter(r=>r?.videoType && !r.videoIncomplete).length;
  return <details className="mma-combo-replays">
    <summary>Replay sul dispositivo · {count}/{rows.length} · Con video {videos}</summary>
    <div>
      {privateBackupState().paired && <p>Per la copia nel Cloud personale premi Fine e lascia aperta l’app mentre carica.</p>}
      {saved.map((rep,i)=>rep ?
        <button type="button" key={rep.id} onClick={()=>onOpen(rep)}>
          Prova {i+1}<span>{rep.videoIncomplete?'Video interrotto':rep.videoType?'Video':'Fotogrammi'} · {Math.round(rep.duration/100)/10} s</span>
        </button>
        : <p key={i} role="alert">Prova {i+1} · Salvataggio non riuscito. Controlla lo spazio disponibile.</p>)}
    </div>
  </details>;
}
