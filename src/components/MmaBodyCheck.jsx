import React from 'react';
import { AlertCircle, Check, Minus } from 'lucide-react';
import { PART_LABELS, TRACKED_PARTS } from '../../lib/mmaFraming';

export function VisibilityReport({ rows }) {
  if (!rows) return null;
  const weak=rows.reduce((a,b)=>a.visible<=b.visible ? a : b);
  const foot=weak.key==='left' || weak.key==='right';
  const hint=foot ? 'Inquadra le scarpe di tre quarti e lascia margine sotto le suole.' : 'Lascia spazio ai lati e tieni il telefono fermo.';
  return <section className="mma-pro-card mma-visibility-report">
    <h3>Cosa ha visto il coach</h3>
    <p>La barra indica in quanti fotogrammi del lavoro ogni parte era ben visibile.</p>
    <ul>{rows.map(({key,visible,turns})=>
      <li key={key}>
        <b>{PART_LABELS[key]}</b>
        <span className="mma-visible-track" aria-hidden="true"><i style={{width:visible+'%'}}/></span>
        <strong>{visible}%</strong>
        <span>{turns} {turns===1?'rotazione':'rotazioni'}</span>
      </li>)}</ul>
    <p>Conto solo le rotazioni confermate anche sullo schermo. Uno zero può indicare che mancavano dati.</p>
    {weak.visible<75 && <p className="mma-visibility-hint">Da controllare · {PART_LABELS[weak.key]}. {hint}</p>}
  </section>;
}

export default function MmaBodyCheck({ reading, fresh, showHint=true }) {
  const parts=fresh && reading?.stable ? reading.parts : null;
  const message=!parts ? 'Attendo un’immagine stabile…' : reading.hint;
  return <section className="mma-body-check" aria-label="Visibilità del corpo">
    <ul>{TRACKED_PARTS.map(key=>{
      const ok=parts?.[key]==='clear';
      const Icon=!parts ? Minus : ok ? Check : AlertCircle;
      return <li key={key} className={!parts?'waiting':ok?'clear':'uncertain'}>
        <Icon size={15} strokeWidth={2.5} aria-hidden="true"/>
        {PART_LABELS[key]}<span className="sr-only">{!parts?' in attesa':ok?' visibile':' da controllare'}</span>
      </li>;
    })}</ul>
    {showHint && message && <p className={parts?'adjust':''}>{message}</p>}
  </section>;
}
