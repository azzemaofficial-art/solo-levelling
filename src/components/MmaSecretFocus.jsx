import React from 'react';
import { ARM_FOCUS_NAMES, CAMERA_CUES, CHECK_REPS, NEED_OK } from '../../lib/mmaSecretPath';
import { MOVES } from '../data/mmaMoves';

const feedback = {
  unreadable: 'Misura insufficiente. Prova esclusa.',
  other: 'In attesa dello stesso movimento.',
  ok: 'Correzione osservata.',
  repeat: 'Correzione da ripetere.',
  combo: 'Completa questa prova nella combo.',
};

export default function MmaSecretFocus({ pending, trial, reading, event, onClear }) {
  if (event?.type === 'applied') return <p className="mma-train-applied" role="status">✓ Segreto applicato · {(MOVES[event.id]?.name || ARM_FOCUS_NAMES[event.id])}{reading && <span> · {reading}</span>}</p>;
  if (event?.type === 'retry') return <p className="mma-train-note" role="status">Tre prove concluse. Riprendi la correzione con calma. {reading}</p>;
  if (!pending || !Object.hasOwn(CAMERA_CUES, pending.issue)) return null;
  return <section className="mma-train-secret mma-camera-focus" aria-label="Segreto in prova">
    <b>Segreto in prova · {(MOVES[pending.id]?.name || ARM_FOCUS_NAMES[pending.id])}</b>
    <p>{CAMERA_CUES[pending.issue]}</p>
    <p aria-live="polite">{feedback[trial]} {reading && <>{reading}. </>}{pending.ok}/{NEED_OK} riuscite · {pending.tries}/{CHECK_REPS} prove misurate</p>
    <button type="button" className="mma-pro-secondary" onClick={onClear}>Lascia questa prova</button>
  </section>;
}
