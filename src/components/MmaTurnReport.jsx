import React from 'react';
import { footTurnHint, turnIssueLabel, turnSummary } from '../../lib/mmaBodyTurn';

const labels = {shoulders:'Spalle', hips:'Bacino', left:'Piede sinistro', right:'Piede destro'};
const reasons = {
  'visibilità': 'Punti coperti',
  'profilo': 'Punti sovrapposti',
  'inclinazione': 'Asse inclinato',
  'scala': 'Scala variabile',
  'campioni': 'Pochi fotogrammi',
  'salto': 'Lettura interrotta',
  'asse': 'Lati incerti',
  'instabile': 'Punti instabili',
  'non confermata': 'Non confermata',
};

// Ogni quadrante riparte da mezzogiorno. È la variazione fra due
// orientamenti, non una bussola e neppure una posa da imitare.
function TurnDial({ reading }) {
  const {degrees,direction}=reading;
  const a=degrees*direction*Math.PI/180;
  const x=24+17*Math.sin(a), y=24-17*Math.cos(a);
  return <svg viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="20" fill="#081826" stroke="#385065"/>
    <path d="M24 2v5M3 24h4M24 41v4M41 24h4" stroke="#7895aa" strokeWidth="1.5"/>
    {degrees ? <>
      <path d={'M24 24V7 A17 17 0 0 '+(direction>0?1:0)+' '+x+' '+y+'Z'} fill="currentColor" fillOpacity=".28"/>
      <path d="M24 24V7" stroke="#d7e8f4" strokeDasharray="2 2"/>
      <path d={'M24 7 A17 17 0 0 '+(direction>0?1:0)+' '+x+' '+y} stroke="currentColor" strokeWidth="3" fill="none"/>
      <path d={'M24 24L'+x+' '+y} stroke="currentColor" strokeWidth="2"/>
      <circle cx={x} cy={y} r="3" fill="currentColor"/>
      <circle cx="24" cy="24" r="2" fill="#cfe9f8"/>
    </> : <path d="M19 24h10" stroke="#93adbf" strokeWidth="2.5" strokeLinecap="round"/>}
  </svg>;
}

export default function MmaTurnReport({ turns, name }) {
  if (!turns) return null;
  const hasAngle=Object.values(turns).some(r=>r.degrees);
  const summary=turnSummary(turns);
  const footHint=footTurnHint(turns);
  return <section className="mma-turns" aria-label="Rotazioni stimate">
    <strong>{name ? name+' · ' : ''}Rotazioni stimate in 3D</strong>
    <div className="mma-turn-grid">{Object.entries(labels).map(([key,label]) => {
      const reading=turns[key];
      return <div key={key} className={'mma-turn-part '+key}>
        <TurnDial reading={reading}/>
        <div><span>{label}</span>
          {reading.degrees ? <b>≈ {reading.degrees}°<span className="sr-only"> in senso {reading.direction>0?'orario':'antiorario'} visto dall’alto</span></b>
            : <span className="mma-turn-reason">{turnIssueLabel(reading) || reasons[reading.reason] || 'Incerta'}</span>}
        </div>
      </div>;
    })}</div>
    <p>{summary}{footHint && footHint!==summary && ' '+footHint}</p>
    <small>{hasAngle && 'Vista dall’alto, dall’inizio del gesto al picco. '}Stime da una camera, senza voto. Per i piedi leggo l’orientamento. La pressione a terra non è misurabile.</small>
  </section>;
}
