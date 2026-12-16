import React from 'react';
import { ChevronDown } from 'lucide-react';
import { RANKS } from '../../lib/mmaMetrics';
import { THRESH } from '../../lib/mmaComboJudge';
import { MOVES } from '../data/mmaMoves';

const SCALE = { sacco: 'Scala del sacco', salvata: 'Ultima misura col sacco', stima: 'Scala corporea stimata' };

export default function MmaStrikeHud({ hit, source, onInspect }) {
  if (!hit) return null;
  const rotation = hit.profileVerified ? hit.rotation : null;
  const weak = hit.rear && rotation != null && rotation < THRESH.rotateLow;
  const name = MOVES[hit.id]?.name || (hit.side ? `Braccio ${hit.side === 'lead' ? 'avanti' : 'dietro'}` : 'Gesto');
  return <details className={`mma-hud rank-${hit.rank}`} onToggle={e=>{if(e.currentTarget.open) onInspect?.();}}>
    <summary>
      <span className="mma-hud-rank" aria-label={hit.rank?'Grado '+hit.rank:'Senza grado'}>{hit.rank || '·'}</span>
      <span className="mma-hud-title"><b>{name}</b>
        <small>{hit.isBest && hit.n>1 ? 'Nuovo record' : hit.drop>=10 ? 'Calo '+hit.drop+'%' : 'Velocità stimata 2D'}</small>
      </span>
      <span className="mma-hud-value">≈ {hit.kmh} <small>km/h</small></span><ChevronDown size={18} aria-hidden="true"/>
    </summary>
    <div className="mma-hud-details">
      <div className="mma-hud-ladder" aria-hidden="true">{RANKS.map(r=><i key={r} className={r===hit.rank?'on':r===hit.avgRank?'avg':''}>{r}</i>)}</div>
      <dl>
        <div><dt>Tempo</dt><dd>{hit.impactMs==null?'—':hit.impactMs+' ms'}</dd></div>
        <div className={weak?'weak':''}><dt>Spalle 2D</dt><dd>{rotation==null?'—':Math.round(rotation)+'°'}</dd></div>
        <div><dt>Gomito 2D</dt><dd>{hit.elbowAngle==null?'—':hit.elbowAngle+'°'}</dd></div>
        <div title="Variazione della distanza orizzontale tra le anche rispetto alla lunghezza del busto"><dt>Apertura anche</dt><dd>{hit.hipShift==null?'—':hit.hipShift+'%'}</dd></div>
        <div><dt>Media di 5</dt><dd>{hit.avgKmh==null?'—':hit.avgKmh+' km/h'}</dd></div>
        <div><dt>Record</dt><dd>{hit.bestKmh==null?'—':hit.bestKmh+' km/h'}</dd></div>
      </dl>
      <p>{SCALE[source] || SCALE.stima}. {rotation==null?'Per le spalle serve una vista laterale stabile. ':''}I trattini indicano dati insufficienti.</p>
    </div>
  </details>;
}
