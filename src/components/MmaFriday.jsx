import React, { useState } from 'react';
import { ArrowRight, Play } from 'lucide-react';
import { FRIDAY_ID, fridayDateFor, fridayPlan, fridayVideoId, fridayYears } from '../../lib/mmaFriday.js';
import { durationLabel } from '../../lib/weeklyConditioning.js';
import MmaPreparationVideo from './MmaPreparationVideo';
import { readChatId } from '../../lib/mmaClips.js';

function ClubCheckpoint({ storageKey }) {
  const [entry, setEntry] = useState(() => {
    try { return JSON.parse(localStorage.getItem(storageKey)) || {}; } catch { return {}; }
  });
  const [message, setMessage] = useState('');
  function change(field, value) {
    setEntry(prior => ({...prior, [field]:value})); setMessage('');
  }
  function save(event) {
    event.preventDefault();
    try {
      localStorage.setItem(storageKey, JSON.stringify({date:entry.date || '', goal:(entry.goal || '').trim()}));
      setMessage('Appunto salvato sul telefono.');
    } catch { setMessage('Salvataggio non riuscito. Riprova.'); }
  }
  return <form className="mma-club-checkpoint" onSubmit={save}>
    <h3>Prossimo confronto in palestra</h3>
    <label>Obiettivo da rivedere con l’allenatore <textarea maxLength={400} rows={2} value={entry.goal || ''} onChange={e=>change('goal', e.target.value)}/></label>
    <label>Data del confronto <input type="date" value={entry.date || ''} onChange={e=>change('date', e.target.value)}/></label>
    <button type="submit" className="mma-pro-secondary">Salva appunto</button>
    {message && <p role="status">{message}</p>}
  </form>;
}

function WeeklyAssignment({weekly}) {
  const [name,setName] = useState(weekly.assignment.name || ''), [video,setVideo] = useState(weekly.assignment.video || '');
  const [message,setMessage] = useState('');
  function save(e) {
    e.preventDefault();
    if (video.trim() && !fridayVideoId(video.trim())) { setMessage('Inserisci il link a un video YouTube.'); return; }
    const ok = weekly.saveAssignment({name:name.trim(),video:video.trim()});
    setMessage(ok ? 'Consegna salvata per questo venerdì.' : 'Consegna attiva in questa apertura. La memoria del dispositivo è piena.');
  }
  return <details className="mma-week-progression"><summary>Consegna del tuo allenatore</summary>
    <form className="mma-club-checkpoint" onSubmit={save}>
      <label>Esercizio o sequenza di questa settimana <input maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Video YouTube della consegna <input type="url" value={video} onChange={e=>setVideo(e.target.value)}/></label>
      <button className="mma-pro-secondary" type="submit">Salva nei round</button>{message && <p role="status">{message}</p>}
    </form></details>;
}

export default function MmaFriday({ weekly, onOpen }) {
  const p = weekly.friday;
  const last = weekly.records.filter(s => s.exerciseId === FRIDAY_ID && s.weekKey === p.weekKey && s.finished && s.activeMs > 0)
    .sort((a, b) => b.at - a.at)[0];
  const date = new Date(p.friday + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  const checkpointKey = 'shadow_mma_club_review_' + readChatId();
  const following = new Date(p.friday + 'T12:00:00');
  following.setDate(following.getDate() + 7);
  const next = fridayPlan(fridayDateFor(following), { records:weekly.records });
  const baseline = p.week === 16 && weekly.records.find(s => s.exerciseId === FRIDAY_ID && s.programWeek === 10 && s.routineComplete &&
    s.dose === p.dose && s.rounds === p.rounds && s.workSec === p.sec && s.restSec === p.rest && Number.isInteger(s.effort));
  return <section className="mma-today mma-week" aria-labelledby="friday-mma-title">
    <div className="mma-today-top"><small>{date.toUpperCase()} · SETTIMANA {p.week}</small><span>{durationLabel(p.totalSec)}</span></div>
    <h2 id="friday-mma-title">MMA del venerdì</h2>
    <p className="mma-week-goal">{p.weekFocus} · Round tecnici individuali</p>
    <p>{durationLabel(p.steps.filter(s => s.phase === 'prep').reduce((n, s) => n + s.sec, 0))} di riscaldamento, {p.rounds} round da {durationLabel(p.sec)}, {durationLabel(p.rest)} di recupero tra i round e {durationLabel(p.steps.at(-1).sec)} di defaticamento.</p>
    <div className="mma-reference-options mma-schedule-choice" role="group" aria-label="Carico del venerdì">
      <button type="button" aria-pressed={p.dose === 'standard'} onClick={() => weekly.chooseFridayDose('standard')}>In programma</button>
      <button type="button" aria-pressed={p.dose === 'light'} onClick={() => weekly.chooseFridayDose('light')}>Leggera</button>
    </div>
    <p>Sforzo previsto {p.effort}/10. Se senti ancora il calcio di ieri, scegli «Leggera».</p>
    {p.reason && <p>{p.reason}</p>}{p.check && <p>{p.check}</p>}
    <WeeklyAssignment key={p.friday} weekly={weekly}/>
    <MmaPreparationVideo videos={p.videos}/>
    <button className="mma-week-go" onClick={() => onOpen({ kind: 'friday', exerciseId: FRIDAY_ID, weekKey: p.weekKey, friday: p })}>
      <Play size={18}/><span>Apri il coach del venerdì<small>Timer e replay di spalle, anche e appoggi</small></span><ArrowRight size={17}/>
    </button>
    {last && <p>{last.routineComplete ? 'Seduta completata' : 'Seduta registrata'} · {last.completed}/{last.rounds} round · {durationLabel(last.activeMs / 1000)} di lavoro{Number.isInteger(last.effort) && ' · sforzo ' + last.effort + '/10'}.</p>}
    {baseline && <p>Con questi stessi round in settimana 10 avevi segnato uno sforzo di {baseline.effort}/10.</p>}
    <details className="mma-week-progression"><summary>I {p.rounds} round di questa settimana</summary>
      <ol>{p.steps.filter(s => s.phase === 'work').map(s => <li key={s.round}><strong>{s.round}</strong>
        <span><b>{s.title.split(' · ')[1]} · {durationLabel(s.sec)}</b><small>{s.text}</small></span></li>)}</ol>
      {next && <p>Venerdì {following.toLocaleDateString('it-IT', {day:'numeric', month:'long'})} · {next.weekFocus} · {durationLabel(next.totalSec)} previsti.</p>}
    </details>
    <details className="mma-week-progression"><summary>Obiettivo professionismo · percorso a cinque anni</summary>
      <p>Dicembre 2026 – dicembre 2031. Sei nell’anno {p.year}. Ogni tappa è un obiettivo da rivedere con il tuo allenatore in palestra.</p>
      <ol>{fridayYears.map(([title, goal], i) => <li key={title} aria-current={p.year === i + 1 ? 'step' : undefined}>
        <strong>{i + 1}</strong><span><b>{title}</b><small>{goal}</small></span></li>)}</ol>
      <a href="https://immaf.org/get-involved/participant-pathways/" target="_blank" rel="noreferrer">Percorso dilettantistico e ruolo dei tecnici · IMMAF</a>
      <ClubCheckpoint key={checkpointKey} storageKey={checkpointKey}/>
    </details>
  </section>;
}
