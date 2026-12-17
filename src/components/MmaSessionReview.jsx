import React, { useEffect, useState } from 'react';
import { repetitions } from '../../lib/mmaReplay.js';
import { chooseReview } from '../../lib/mmaReviewFocus.js';

export default function MmaSessionReview({ sessionId, latest, revision, onOpen, round, onlyRounds=false }) {
  const [rows,setRows] = useState([]);
  useEffect(()=>{
    let active = true;
    if (sessionId) repetitions(sessionId).then(rows=>{
      if (active) setRows(rows);
    }).catch(()=>{if(active)setRows([]);});
    return ()=>{active=false;};
  },[sessionId,latest,revision]);
  const rounds=rows.filter(r=>r.recording && (round==null || r.round===round)).sort((a,b)=>a.first-b.first);
  const pick = !onlyRounds && chooseReview(rows.filter(r=>!r.recording));
  const bookmarks = rows.filter(r=>r.bookmarked && (round==null || r.round===round)).sort((a,b)=>a.first-b.first);
  if (!rounds.length && (!pick || (round!=null && !bookmarks.length))) return null;
  return <section className="mma-pro-card">
    {rounds.length>0 && <><h3>Replay dei round</h3>{rounds.map(r=>
      <button key={r.id} className="mma-pro-secondary" onClick={()=>onOpen(r)}>
        {r.title} · {Math.round(r.duration/1000)} s · {r.videoType?'Video':'Fotogrammi'}{r.recording.clear?' e scheletro':''}
      </button>)}</>}
    {pick && round==null && <><h3>Da rivedere per prima</h3>
    <p>{pick.rep.title} · {pick.reason}</p>
    <button className="mma-pro-secondary" onClick={()=>onOpen(pick.rep)}>Apri il replay suggerito</button></>}
    {!onlyRounds && bookmarks.length>0 && <details><summary>Momenti segnati · {bookmarks.length}</summary>
      {bookmarks.map((r,n)=><button key={r.id} onClick={()=>onOpen(r)}>Round {r.round} · Segnalibro {n+1}</button>)}
    </details>}
  </section>;
}
