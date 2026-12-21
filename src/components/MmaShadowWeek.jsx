import React, { useState } from 'react';
import { mmaSyllabusWeek } from '../utils/planWeeks.js';
import { ArrowRight } from 'lucide-react';
import { durationLabel } from '../../lib/weeklyConditioning.js';
import { shadowScheduleLabel, weeklyShadowPlan } from '../../lib/mmaShadowWeek.js';
import { ROTATION_MOVEMENTS } from '../../lib/mmaRotationReview.js';
import MmaFrameReview from './MmaFrameReview';

export default function MmaShadowWeek({ week, dose, current, onOpen, loading }) {
  const [opened,setOpened]=useState(null);
  const blocks=week.blocks.filter(b=>b.shadow);
  if (!blocks.length) return null;
  const next=new Map();
  for (const {shadow} of blocks) {
    const ref=current?.[shadow.lane]?.reference;
    if (week.week>=week.total || !ref || current[shadow.lane].kind!=='check') continue;
    const key=ref.repId+'/'+ref.frame;
    if (!next.has(key)) next.set(key,{ref,rep:current[shadow.lane].source,titles:[]});
    next.get(key).titles.push(shadow.title.toLowerCase());
  }
  return <section className="mma-week-shadow" aria-label="Round di colpi e combo">
    <header><h3>Colpi e combo a vuoto</h3><span>Seduta · {durationLabel(week.totalSec)}</span></header>
    <p>{blocks[0].shadow.focus}</p>
    {blocks.map(block=><button type="button" className="mma-shadow-entry" key={block.id} disabled={loading || week.ended} onClick={()=>onOpen(block)}>
      <span><b>{block.title}</b><small>{shadowScheduleLabel(block.shadow)}</small>
        {block.shadow.reference && <small>{ROTATION_MOVEMENTS[block.shadow.reference.movement]} · confronto sul fotogramma {block.shadow.reference.frame+1}</small>}</span><ArrowRight size={17}/>
    </button>)}
    <p className="mma-shadow-duration">Il totale include preparazione, tappeto, round, recuperi e defaticamento. Le pause manuali e i video sono a parte.</p>
    {Array.from(next,([key,{ref,rep,titles}])=><div key={key} className="mma-mat-next"><b>Dal tuo replay alla settimana {week.week+1}</b><p>{ROTATION_MOVEMENTS[ref.movement]} · fotogramma {ref.frame+1} a {ref.timeMs} ms. Lo ritrovi nel primo recupero dei blocchi {titles.join(' e ')}.</p>
      <button type="button" className="mma-mat-link" onClick={()=>setOpened({ref,rep})}>Rivedi il fotogramma segnalato</button></div>)}
    {opened && <MmaFrameReview key={opened.rep.id} rep={opened.rep} initialRotation initialFeedback={opened.ref} onClose={()=>setOpened(null)}/>}
    <details className="mma-week-progression"><summary>Tempi dei round dalla 10 alla {week.total}</summary>
      <ol>{Array.from({length:week.total-9},(_,i)=>10+i).map(n=>{
        const single=weeklyShadowPlan(mmaSyllabusWeek(n),dose,'single'), combo=weeklyShadowPlan(mmaSyllabusWeek(n),dose,'combo');
        return <li key={n} aria-current={n===week.week?'step':undefined}><strong>{n}</strong><span>Colpi {single.rounds} × {durationLabel(single.sec)} · Combo {combo.rounds} × {durationLabel(combo.sec)}<small>Recupero {durationLabel(single.rest)} fra i round di ogni blocco</small><small>{single.focus}</small></span></li>;
      })}</ol>
    </details>
  </section>;
}
