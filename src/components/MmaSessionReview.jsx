import React, { useEffect, useState } from 'react';
import { repetitions } from '../../lib/mmaReplay.js';
import { chooseReview } from '../../lib/mmaReviewFocus.js';

export default function MmaSessionReview({ sessionId, latest, revision, onOpen, round }) {
  const [rows,setRows] = useState([]);
  useEffect(()=>{
    let active = true;
    if (sessionId) repetitions(sessionId).then(rows=>{
      if (active) setRows(rows);
    }).catch(()=>{if(active)setRows([]);});
    return ()=>{active=false;};
  },[sessionId,latest,revision]);
  const pick = chooseReview(rows);
  const bookmarks = rows.filter(r=>r.bookmarked && (round==null || r.round===round)).sort((a,b)=>a.first-b.first);
  if (!pick || (round!=null && !bookmarks.length)) return null;
  return <section className="mma-pro-card">{round==null && <><h3>Da rivedere per prima</h3>
    <p>{pick.rep.title} · {pick.reason}</p>
    <button className="mma-pro-secondary" onClick={()=>onOpen(pick.rep)}>Apri il replay suggerito</button></>}
    {bookmarks.length>0 && <details><summary>Momenti segnati · {bookmarks.length}</summary>
      {bookmarks.map((r,n)=><button key={r.id} onClick={()=>onOpen(r)}>Round {r.round} · Segnalibro {n+1}</button>)}
    </details>}
  </section>;
}
