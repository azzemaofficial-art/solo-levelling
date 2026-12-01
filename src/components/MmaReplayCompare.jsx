import React, { useEffect, useState } from 'react';
import { getFrames, repetitions } from '../../lib/mmaReplay.js';
import { nearestFrame } from '../../lib/mmaReviewFocus.js';
import { FrameView } from './MmaFrameReview';

export default function MmaReplayCompare({ rep, sessions }) {
  const [open,setOpen] = useState(false), [options,setOptions] = useState(null);
  const [id,select] = useState(''), [pair,setPair] = useState(null), [error,setError] = useState('');
  const [progress,seek] = useState(0), [side,setSide] = useState(rep.marks[0]?.side || 'R');
  useEffect(()=>{
    if (!open) return;
    let active = true;
    const source = sessions.find(s=>s.id===rep.session);
    const matches = sessions.filter(s=>source && !s.legacy && s.mode===source.mode &&
      (s.exerciseId && source.exerciseId ? s.exerciseId===source.exerciseId : s.title===source.title) &&
      (!s.cameraView || !source.cameraView || s.cameraView===source.cameraView));
    Promise.all(matches.map(async s=>(await repetitions(s.id)).filter(r=>r.id!==rep.id && r.title===rep.title && r.count)))
      .then(groups=>{if(active)setOptions(groups.flat().sort((a,b)=>b.at-a.at));})
      .catch(()=>{if(active)setError('Impossibile leggere gli altri replay.');});
    return ()=>{active=false;};
  },[open,sessions,rep]);
  useEffect(()=>{
    if (!open || !id) return;
    let active = true;
    Promise.all([getFrames(rep.id),getFrames(id)]).then(rows=>{
      if (!active) return;
      if (rows.every(r=>r?.saved?.length)) setPair(rows.map(r=>r.saved));
      else setError('Fotogrammi mancanti per questo confronto.');
    }).catch(()=>{if(active)setError('Impossibile aprire i fotogrammi.');});
    return ()=>{active=false;};
  },[open,id,rep.id]);
  const other = options?.find(r=>r.id===id);
  return <section><button aria-expanded={open} onClick={()=>setOpen(!open)}>Confronta due ripetizioni</button>
    {open && <><p>Scegli una ripresa dello stesso esercizio fatta dalla stessa angolazione.</p>
      {options?.length ? <label>Seconda ripetizione <select value={id} onChange={e=>{select(e.target.value);setPair(null);setError('');seek(0);}}>
        <option value="">Scegli dall’archivio</option>
        {options.map((r,n)=><option key={r.id} value={r.id}>{new Date(r.at).toLocaleString('it-IT')} · {r.title} · {n+1}</option>)}
      </select></label> : <p>{options ? 'Serve un’altra ripetizione dello stesso esercizio.' : 'Cerco nell’archivio…'}</p>}
      {pair && other && <><div className="mma-compare-grid">{[rep,other].map((r,n)=>{
        const frames=pair[n], i=nearestFrame(frames, frames.at(-1).t * progress/100);
        return <figure key={r.id}><figcaption>{n ? 'Seconda' : 'Prima'} · {new Date(r.at).toLocaleDateString('it-IT')} · {frames[i].t} ms</figcaption><FrameView frame={frames[i]} rep={r} side={side}/></figure>;
      })}</div>
        <label>Avanzamento comune · {progress}% <input type="range" min="0" max="100" value={progress} onChange={e=>seek(Number(e.target.value))}/></label>
        <label>Braccio del confronto <select value={side} onChange={e=>setSide(e.target.value)}><option value="R">Destro</option><option value="L">Sinistro</option></select></label>
      </>}
      {error && <p role="alert">{error}</p>}
    </>}
  </section>;
}
