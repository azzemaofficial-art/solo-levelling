// Pagina «Segreti»: le 50 caselle, gli indizi e l'altare per provare i gesti
// (titolo, sigillo/pietra dei gesti, eroe, pugno, parola segreta).
import { useEffect, useState } from 'react';
import { EGGS, EGG_FOUND_EVENT, EGG_SEQ_EVENT, fireEgg, readFound, sfxOf } from './eggs.js';
import { enableShake } from './EasterEggs.jsx';
import '../styles/eggs.css';

const ARROWS = { U: '↑', D: '↓', L: '←', R: '→' };

export default function EggCollection() {
  const [found, setFound] = useState(readFound);
  const [seq, setSeq] = useState('');
  const [shake, setShake] = useState(typeof DeviceMotionEvent !== 'undefined' && !!DeviceMotionEvent.requestPermission ? 'ask' : '');
  useEffect(() => {
    const refresh = () => setFound(readFound()), drawn = (e) => setSeq(e.detail || '');
    window.addEventListener(EGG_FOUND_EVENT, refresh); window.addEventListener('storage', refresh); window.addEventListener(EGG_SEQ_EVENT, drawn);
    return () => { window.removeEventListener(EGG_FOUND_EVENT, refresh); window.removeEventListener('storage', refresh); window.removeEventListener(EGG_SEQ_EVENT, drawn); };
  }, []);

  return <section className="eggc" aria-label="Segreti">
    <div className="eggc-head">
      <h2 data-egg="logo">SEGRETI</h2>
      <button type="button" className="eggc-count" data-egg="contatore" data-egg-n={found.length} aria-label={`${found.length} segreti scoperti su 50`}>{found.length}/50 scoperti</button>
    </div>
    <p>50 scene nascoste. Compaiono solo se fai il gesto giusto: leggi gli indizi, poi prova qui sotto o in giro per l'app.</p>
    <div className="eggc-altar">
      <div className="eggc-pad" data-egg="sigillo" data-egg-pad="" tabIndex={0} role="application" aria-label="Sigillo e pietra dei gesti: tocca, tieni premuto, striscia il dito o usa le frecce">
        <b aria-hidden="true">◈</b>Sigillo · pietra dei gesti<i aria-live="polite">{[...seq].map((d) => ARROWS[d]).join(' ')}</i>
      </div>
      <button type="button" className="eggc-img" data-egg="eroe" aria-label="L'eroe"><img src="/fumetto/esulta.webp" alt="" /></button>
      <button type="button" className="eggc-img" data-egg="pugno" aria-label="Il pugno"><img src="/fumetto/pugno.webp" alt="" /></button>
    </div>
    <label>Parola segreta
      <input type="text" inputMode="text" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} placeholder="scrivi e aspetta un attimo…" />
    </label>
    {shake && <button type="button" className="eggc-shake" onClick={async () => setShake((await enableShake()) ? 'on' : 'no')}>
      {shake === 'on' ? 'Scossa attiva: scuoti il telefono' : shake === 'no' ? 'Permesso negato: riprova dalle impostazioni di Safari' : 'Attiva la scossa del telefono'}
    </button>}
    <ol className="eggc-grid">
      {EGGS.map((e, i) => {
        const on = found.includes(e.id);
        return <li key={e.id} className={e.theme}>
          <small>{i + 1}/50</small>
          {on ? <span className={`eggc-thumb egg-bg-${e.scene.bg}`} style={{ '--c': e.scene.tint }} aria-hidden="true">{sfxOf(e)}</span>
            : <span className="eggc-thumb off" aria-hidden="true">?</span>}
          {on ? <b>{e.title}</b> : <span>{e.hint}</span>}
          {on && <button type="button" className="eggc-again" onClick={() => fireEgg(e.id, true)}>Rivedi</button>}
        </li>;
      })}
    </ol>
  </section>;
}
