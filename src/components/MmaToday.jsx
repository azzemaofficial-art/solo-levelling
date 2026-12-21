import { mmaSyllabusWeek } from '../utils/planWeeks.js';
import { localDateKey } from '../utils/trainingLog.js';
import MmaPreparationVideo from './MmaPreparationVideo';
import MmaCheckButton from './MmaCheckButton';
import { checkedBlocks, manualKey } from '../../lib/mmaChecklist';
import useMmaArchive from '../hooks/useMmaArchive';
import useScreenAwake from '../hooks/useScreenAwake';
import useMmaMatReviews from '../hooks/useMmaMatReviews';
import MmaFrameReview from './MmaFrameReview';
import MmaShadowWeek from './MmaShadowWeek';
import { matPlan } from '../../lib/mmaMatWeek.js';
import { ROTATION_CAUSES } from '../../lib/mmaRotationReview.js';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, BookOpen, Camera, Check, Dumbbell, Flame, Pause, Play, ShieldAlert, SkipForward, Smartphone, Target, Timer, Volume2, VolumeX, X, Zap } from 'lucide-react';
import AnimeScene, { BreathScene } from './AnimeScene';
import { mmaStages } from '../data/mmaPath';
import { readChatId } from '../../lib/mmaClips.js';
import { usesFixedMenu } from '../utils/fuelPlan';
import { MMA_SAFETY, PHONE_TIP } from '../data/mmaWeeks';
import { videosFor } from '../data/exerciseVideos';
import { blockDone, pathSummary, planToday, weekPlan } from '../../lib/mmaFighterPath';
import { advanceGuidedClock, comparableBaseline, conditioningPlan, durationLabel, initialGuidedClock } from '../../lib/weeklyConditioning.js';

// L'allenamento di oggi e il percorso del combattente (lib/mmaFighterPath.js), nella pagina Accademia.
// Qui solo la vista: lo stato arriva già letto dai salvataggi veri (fighterState).

const say = (text, on = true) => {
  if (!on || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'it-IT';
    const v = window.speechSynthesis.getVoices().find((x) => /^it/i.test(x.lang));
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch { /* niente voce */ }
};
// iOS fa parlare la voce solo dopo un tocco: la "sblocchiamo" nel tocco che apre il blocco
const unlockVoice = () => { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis?.speak(u); } catch { /* niente voce */ } };

const ICON = { guided: Flame, reflex: Zap, lesson: BookOpen, combo: Camera, rounds: Timer, mat: Target, shadow:Timer };

export function MmaTodayCard({ weekly, state, now, onOpen, onMinutes, onFreeze }) {
  const plan = planToday(state, { minutes: state.minutes, now });
  // prima apertura del giorno: le scelte di oggi si fissano (un blocco superato resta quello fatto)
  useEffect(() => { if (!plan.frozen) onFreeze?.(plan.picks); }, [plan.frozen]); // eslint-disable-line react-hooks/exhaustive-deps
  const measured = plan.blocks.map(b=>blockDone(b,state,now));
  const {done,manual,keys} = checkedBlocks(plan.blocks,measured,weekly.checks,
    b=>manualKey(readChatId(),localDateKey(new Date(now)),'free',b.id+'-'+(b.combo || b.lesson || b.drill || '')));
  const count = done.filter(Boolean).length;
  const next = done.indexOf(false);
  return <section className="mma-today" aria-labelledby="mma-today-title">
    <div className="mma-today-top"><small>ALLENAMENTO DI OGGI · TAPPA 0{plan.stage + 1}</small><span>{count}/{plan.blocks.length}</span></div>
    <h2 id="mma-today-title">{next < 0 ? 'Fatto. Ottimo lavoro.' : `${plan.minutes} minuti, in quest’ordine.`}</h2>
    <div className="mma-today-len" role="radiogroup" aria-label="Quanto tempo hai oggi">{[20, 40, 60].map((m) => <button key={m} role="radio" aria-checked={state.minutes === m} className={state.minutes === m ? 'active' : ''} onClick={() => onMinutes(m)}>{m} min</button>)}</div>
    <ol className="mma-today-blocks">{plan.blocks.map((b, i) => {
      const Icon = ICON[b.kind] || Flame;
      return <li key={b.id}><button className={`${done[i] ? 'done' : ''} ${i === next ? 'next' : ''}`} onClick={() => { unlockVoice(); onOpen({...b, onSkip:()=>weekly.mark(keys[i], 'skipped')}); }}>
        <span className="mma-today-no">{done[i] ? <Check size={15} /> : <Icon size={15} />}</span>
        <span><b>{b.title}</b><small>{manual[i] ? 'Completato a mano' : b.minutes+' min · '+b.why}</small></span>
        <ArrowRight size={15} />
      </button>{!measured[i] && <MmaCheckButton title={b.title} status={manual[i]} onChange={value=>weekly.mark(keys[i],value)}/>}</li>;
    })}</ol>
    <p className="mma-today-gym" ><Dumbbell size={15} />{plan.gymNote}</p>
  </section>;
}

// L'MMA del mercoledì: cosa fai questa settimana, il video, e UN pulsante che apre il prossimo blocco nel coach
export function MmaWeekCard({ state, now, onOpen, weekly }) {
  const comic = usesFixedMenu(readChatId());
  const reviews = useMmaMatReviews(weekly);
  const w = weekPlan({ ...state, weeklySessions: weekly.records, rotationDecisions:reviews.previous }, now, undefined, weekly.dose, comic);
  const previousMat=reviews.previous?.mat, currentMat=reviews.current?.mat;
  const [review,setReview] = useState(null);
  const videos = videosFor(w.video);
  const measured = w.done;
  const keyFor = b=>manualKey(readChatId(),weekly.weekKey,'wednesday',b.id);
  const {done,manual,keys,next} = checkedBlocks(w.blocks,measured,weekly.checks,keyFor);
  const physical = w.conditioning;
  const sessionWeeks=Array.from({length:w.total-9},(_,i)=>10+i);
  const nextMat = w.mat && w.week<w.total && matPlan(mmaSyllabusWeek(w.week+1),weekly.dose,currentMat);
  const matBlock = w.blocks.find(b=>b.kind==='mat');
  const last = weekly.records.filter(row => row.weekKey === weekly.weekKey && row.exerciseId === 'weekly-conditioning' && (row.finished || row.activeMs > 0))
    .sort((a,b) => b.at - a.at)[0];
  const open = block => {
    unlockVoice();
    const recentPrep = weekly.records.some(row => row.exerciseId === 'weekly-conditioning' && row.weekKey === weekly.weekKey &&
      row.prepared && row.finished && row.completed === row.rounds && now >= row.finishedAt && now - row.finishedAt <= 30 * 60000);
    onOpen({ ...block, onSkip:()=>weekly.mark(keyFor(block),'skipped'), warmedUp: recentPrep, baseline: physical && comparableBaseline(weekly.records, physical, weekly.monday) });
  };
  const when = next < 0 ? 'FATTO' : w.isWednesday ? 'OGGI, MERCOLEDÌ' : now < w.wednesday ? `MERCOLEDÌ ${new Date(w.wednesday).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }).toUpperCase()}` : 'DA RECUPERARE ENTRO DOMENICA';
  // stessi pezzi per tutti: Emanuele vede prima cosa fare, il resto si apre a richiesta
  const detail = <>
    <MmaShadowWeek week={w} dose={weekly.dose} current={reviews.current} onOpen={open} loading={weekly.loading || reviews.loading}/>
    {matBlock && <section className="mma-week-mat" aria-label="Esercizio MMA sul tappeto">
      <small>ROUND SUL TAPPETO</small><h3>{w.mat.title}</h3>
      <p>{w.mat.rounds} × {w.mat.sec} s · {w.mat.rest} s di recupero</p>
      <p>{w.mat.cues[0]}</p>
      {previousMat?.reason && <p><b>Dai replay della settimana scorsa</b><br/>{previousMat.reason} {ROTATION_CAUSES[previousMat.cause]} {w.mat.change}</p>}
      {previousMat?.source?.rotationReview?.note && <p>La tua nota · «{previousMat.source.rotationReview.note}»</p>}
      {previousMat?.source && <button className="mma-mat-link" onClick={()=>setReview(previousMat.source)}>Apri il replay di riferimento</button>}
      {!w.ended && <button className="mma-week-go" disabled={weekly.loading || reviews.loading} onClick={()=>open(matBlock)}><Play size={17}/> Apri esercizio MMA <ArrowRight size={16}/></button>}
      {reviews.unavailable || weekly.unavailable ? <p>Archivio temporaneamente indisponibile. Puoi seguire i round in programma.</p> : null}
      <details className="mma-week-progression"><summary>Gli esercizi MMA dalla 10 alla {w.total}</summary>
        <ol>{sessionWeeks.map(n=>{const p=matPlan(mmaSyllabusWeek(n),weekly.dose);return <li key={n} aria-current={n===w.week?'step':undefined}><strong>{n}</strong><span><b>{p.title}</b><small>{p.rounds} × {p.sec} s · recupero {p.rest} s</small></span></li>;})}</ol>
      </details>
      {nextMat && <div className="mma-mat-next"><b>Prossima settimana · {nextMat.title}</b>
        <p>{reviews.loading ? 'Leggo i replay salvati…' : currentMat?.reason || 'Il tuo riscontro su un replay del tappeto può cambiare il primo round.'} {nextMat.change}</p>
        {currentMat?.kind==='check' && <p>{nextMat.week===16 ? nextMat.setup : nextMat.cues[0]}</p>}
        {currentMat?.source && <button className="mma-mat-link" onClick={()=>setReview(currentMat.source)}>Rivedi il fotogramma usato</button>}
      </div>}
      {review && <MmaFrameReview key={review.id} rep={review} initialRotation initialFeedback={review.rotationReview} onClose={()=>setReview(null)}/>}
    </section>}
    {physical && <section className="mma-week-load" aria-label="Carico settimanale">
      <header><h3>{physical.title}</h3></header>
      <p>{physical.focus}</p>
      <div className="mma-reference-options" role="group" aria-label="Carico della seduta">
        <button type="button" aria-pressed={weekly.dose === 'standard'} onClick={() => weekly.chooseDose('standard')}>In programma</button>
        <button type="button" aria-pressed={weekly.dose === 'light'} onClick={() => weekly.chooseDose('light')}>Leggera</button>
      </div>
      <p><b>Fiato e coordinazione · {durationLabel(physical.totalSec)}</b><br/>
        {durationLabel(physical.prepSec)} di preparazione, poi {physical.rounds} × {physical.workSec} s · {physical.restSec} s di recupero tra gli intervalli · sforzo {physical.effort}/10</p>
      {weekly.recommendation.reason && <p>{weekly.recommendation.reason}</p>}
      {weekly.unavailable && <p>Archivio indisponibile. Puoi scegliere il carico per questa seduta.</p>}
      {last && <p>Ultimo blocco di questa settimana · {last.completed}/{last.rounds} intervalli · {durationLabel(last.activeMs / 1000)} di lavoro{last.effort != null && ' · sforzo ' + last.effort + '/10'}.</p>}
      <details className="mma-week-progression"><summary>Preparazione fisica dalla settimana 10 alla {w.total}</summary>
        <ol>{sessionWeeks.map(n=>{const row=conditioningPlan(mmaSyllabusWeek(n),weekly.dose);return <li key={n} aria-current={n===w.week ? 'step' : undefined}>
          <strong>{n}</strong><span><b>{row.title}</b><small>{row.rounds} × {row.workSec} s · recupero {row.restSec} s · sforzo {row.effort}/10</small></span>
        </li>;})}</ol>
        <a href="https://www.cdc.gov/physical-activity-basics/measuring/index.html" target="_blank" rel="noreferrer">Come valutare lo sforzo · CDC</a>
      </details>
    </section>}
  </>;
  const action = <>
    {w.ended && <p className="mma-week-note">Le {w.total} settimane sono finite. Chiedimi il piano nuovo, partendo dai tuoi allenamenti salvati.</p>}
    {w.week > 16 && !w.ended && <p className="mma-week-note">Riprendi i tempi della settimana {mmaSyllabusWeek(w.week)} con il nuovo obiettivo tecnico.</p>}
    {w.carry && <p className="mma-week-carry"><Target size={15} /><span><b>Dall’ultimo allenamento:</b> {w.carry}</span></p>}
    {!w.ended && (next >= 0
      ? <button className="mma-week-go" disabled={(weekly.loading && Boolean(physical)) || ((w.blocks[next].mat || w.blocks[next].shadow) && reviews.loading)} onClick={() => open(w.blocks[next])}><Play size={19} /><span>Apri il coach<small>{next + 1}/{w.blocks.length} · {w.blocks[next].title}</small></span><ArrowRight size={18} /></button>
      : <p className="mma-week-note">Hai completato tutti i blocchi di questa settimana.</p>)}
  </>;
  const media = <>
    {videos.length>0 && <MmaPreparationVideo key={w.week} videos={videos} title={'Video · '+w.title}/>}
    {w.library.length>0 ? <details className="mma-week-progression"><summary>Lezione e combo della settimana</summary>
      <div className="mma-reference-options">{w.library.map(b=><button type="button" key={b.id} onClick={()=>open(b)}>{b.title}</button>)}</div>
    </details> : <ul className="mma-week-tips">{w.tips.map((t) => <li key={t}>{t}</li>)}</ul>}
    <p className="mma-today-gym"><Smartphone size={15} />{PHONE_TIP[w.phone]}</p>
  </>;
  const list = <>
    <ol className="mma-today-blocks">{w.blocks.map((b, i) => {
      const Icon = ICON[b.kind] || Flame;
      return <li key={b.id}><button disabled={w.ended || (weekly.loading && Boolean(physical)) || ((b.mat || b.shadow) && reviews.loading)} className={`${done[i] ? 'done' : ''} ${i === next ? 'next' : ''}`} onClick={() => open(b)}>
        <span className="mma-today-no">{done[i] ? <Check size={15} /> : <Icon size={15} />}</span>
        <span><b>{b.title}</b><small>{manual[i] ? 'Completato a mano' : (b.kind === 'combo' ? '≈ ' : '') + durationLabel(b.minutes * 60)+' · '+b.why}</small></span>
        <ArrowRight size={15} />
      </button>{!w.ended && !measured[i] && <MmaCheckButton title={b.title} status={manual[i]} onChange={value=>weekly.mark(keys[i],value)}/>}</li>;
    })}</ol>
    {manual.some(Boolean) && <p className="mma-manual-note" role="status">Completati a mano · {manual.filter(Boolean).length}. Le spunte non aggiungono tempo, voti o replay.</p>}
  </>;
  return <section className="mma-today mma-week" aria-labelledby="mma-week-title">
    <div className="mma-today-top"><small>{when} · SETTIMANA {w.week}/{w.total}</small><span>{done.filter(Boolean).length}/{w.blocks.length}</span></div>
    <h2 id="mma-week-title">{w.title}</h2>
    {(comic || !w.mat) && <p className="mma-week-goal">{w.goal}</p>}
    {comic ? <>{action}{list}<details className="mma-week-progression mp-more"><summary>Video, versione leggera e dettagli</summary>{detail}{media}</details></> : <>{detail}{action}{media}{list}</>}
    <p className="mma-today-gym"><ShieldAlert size={15} />{MMA_SAFETY}</p>
  </section>;
}

const HOW = { camera: ['Camera', Camera], app: ['App', Timer], palestra: ['Palestra', Dumbbell] };

export function MmaFighterPath({ state, onToggleGym }) {
  const s = pathSummary(state);
  return <section className="mma-path" aria-labelledby="mma-path-title">
    <div className="cut-section-title mma-section-title"><span>PERCORSO DEL COMBATTENTE</span><span>{s.ready ? 'PRONTO' : `${s.done}/${s.gates.length}`}</span></div>
    <div className="mma-path-steps" aria-hidden="true">{mmaStages.map((st, i) => <span key={st.id} className={i < s.stage ? 'done' : i === s.stage ? 'now' : ''}>{st.name}</span>)}<span className={s.ready ? 'now' : ''}>Primo incontro</span></div>
    <h3 id="mma-path-title">{s.ready ? 'Pronto per il primo incontro' : `Tappa 0${s.stage + 1} · ${s.name}`}</h3>
    <p className="mma-path-time">{s.ready
      ? 'Tutte le prove fatte. Scegli la gara con il tuo istruttore: dilettanti, 3 round da 3 minuti con 1 minuto di pausa.'
      : `Di solito ${s.time} dall’inizio, con 2–3 allenamenti di palestra a settimana. Passi alla tappa dopo quando tutte le prove sono fatte.`}</p>
    {!s.ready && <ul className="mma-path-gates">{s.gates.map((g) => {
      const [label, Icon] = HOW[g.how];
      return <li key={g.id} className={g.done ? 'done' : ''}>
        <span className="mma-path-how"><Icon size={13} />{label}</span>
        <p>{g.text}{!g.done && g.need > 1 && <small> · {g.now}/{g.need}</small>}</p>
        {g.how === 'palestra'
          ? <button aria-pressed={g.done} aria-label={`${g.done ? 'Togli la spunta' : 'Segna fatto'}: ${g.text}`} onClick={() => onToggleGym(g.id)}>{g.done ? <Check size={14} /> : 'Fatto?'}</button>
          : g.done ? <Check size={16} className="mma-path-ok" /> : null}
      </li>;
    })}</ul>}
    <p className="mma-path-note">Le prove con camera e app si spuntano da sole, con i tuoi dati veri. Quelle di palestra le segni tu: la camera lì non c’è, sii onesto.</p>
    <details className="mma-path-safety"><summary>Prima di combattere: sicurezza</summary><ul>
      <li>Per l’MMA con colpi alla testa serve il certificato medico agonistico: visita di medicina dello sport, neurologo, otorino con esame dell’udito, elettroencefalogramma, oculista.</li>
      <li>Niente sparring per 30 giorni dopo un incontro fermato per colpi, 60 dopo un KO, 90 se hai perso conoscenza; poi si riprende a gradini, con l’ok del medico.</li>
      <li>Sparring con guantoni da 12–22 once e colpi leggeri: il caschetto evita i tagli, non le commozioni cerebrali.</li>
      <li>La prima gara arriva di solito dopo 2–3 anni, alla fine di un camp di 8–12 settimane con il tuo istruttore.</li>
    </ul></details>
  </section>;
}

// Riscaldamento e defaticamento guidati a voce, passo per passo; nel respiro 5-5 il cerchio si gonfia e sgonfia
export function MmaGuided({ block, onDone, onClose }) {
  const archive = useMmaArchive();
  const plan = block.conditioning;
  useEffect(() => {
    if (archive.session.current) return;
    const setup = block.exerciseId ? { exerciseId: block.exerciseId, weekKey: block.weekKey } : {};
    if (plan) Object.assign(setup, { programWeek: plan.week, rounds: plan.rounds, workSec: plan.workSec, restSec: plan.restSec, dose: plan.dose });
    archive.begin(block.title, 'guidato', setup);
  }, [archive.begin, block, plan]);
  const steps = block.steps;
  const [clock, setClock] = useState(initialGuidedClock);
  const [paused, setPaused] = useState(() => document.hidden);
  const [effort, setEffort] = useState(null);
  const [saving, setSaving] = useState(false);
  const lastTick = useRef(null);
  useScreenAwake(!paused && !clock.ended);
  // voce sì/no: la stessa scelta del coach con la camera e dei riflessi
  const [voice, setVoice] = useState(() => { try { return localStorage.getItem('shadow_monarch_coach_voice') !== '0'; } catch { return true; } });
  const toggleVoice = () => setVoice((v) => {
    try { localStorage.setItem('shadow_monarch_coach_voice', v ? '0' : '1'); } catch { /* storage */ }
    if (v) window.speechSynthesis?.cancel();
    return !v;
  });
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const step = steps[clock.index];
  const left = Math.max(0, Math.ceil(step.sec - clock.stepMs / 1000));
  const elapsed = step.sec - left;
  const breathIn = elapsed % 10 < 5;
  const phase = step.phase === 'work' ? 'Lavoro ' + step.round + '/' + plan?.rounds
    : step.phase === 'rest' ? 'Recupero' : 'Preparazione';

  function tick(skip = false) {
    const now = performance.now(), delta = lastTick.current == null ? 0 : now - lastTick.current;
    if (lastTick.current != null) lastTick.current = now;
    setClock(current => advanceGuidedClock(steps, current, delta, skip));
  }
  function pause() {
    if (lastTick.current != null) tick();
    lastTick.current = null;
    setPaused(true);
    window.speechSynthesis?.cancel();
  }
  useEffect(() => {
    if (paused || clock.ended) return;
    if (document.hidden) { pause(); return; }
    lastTick.current = performance.now();
    const id = setInterval(() => tick(), 250);
    const hide = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', pause);
    return () => {
      clearInterval(id); lastTick.current = null;
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', pause);
    };
  }, [steps, paused, clock.ended]);
  // Announce only a phase change or a deliberate resume, never every tick.
  useEffect(() => {
    if (!paused && !clock.ended) say(plan ? phase + '. ' + left + ' secondi. ' + step.text : step.text, voice);
  }, [step, paused, clock.ended, voice]);
  // nel respiro: dopo la spiegazione, "dentro" e "fuori" ogni 5 secondi
  useEffect(() => { if (step.breath && !paused && elapsed >= 10 && elapsed % 5 === 0) say(breathIn ? 'Dentro' : 'Fuori', voice); }, [elapsed, step.breath, breathIn, paused, voice]);
  // a fine guida la voce finisce la sua frase anche se la guida si chiude; si zittisce solo chiudendo prima
  const endedRef = useRef(false);
  const prepared = Boolean(plan && clock.prepMs >= plan.prepSec * 1000);
  useEffect(() => {
    if (!clock.ended || endedRef.current) return;
    endedRef.current = true;
    if (plan) {
      archive.update({ finished: true, finishedAt: Date.now(), prepared, activeMs: Math.round(clock.activeMs), completed: clock.completed });
      say('Blocco terminato. Quanto sforzo hai sentito?', voice);
    } else {
      archive.update({ finished: true }).then(() => doneRef.current());
      say('Blocco terminato.', voice);
    }
  }, [clock.ended]);
  useEffect(() => () => { if (!endedRef.current) window.speechSynthesis?.cancel(); }, []);

  async function close(saveRating = false, skipBlock = false) {
    if (saving) return;
    if (plan) {
      setSaving(true);
      const end = lastTick.current == null ? clock : advanceGuidedClock(steps, clock, performance.now() - lastTick.current);
      if (!clock.ended) { lastTick.current = null; setClock(end); setPaused(true); }
      const finished = end.ended || end.activeMs > 0;
      const saved = await archive.update({ finished, prepared: end.prepMs >= plan.prepSec * 1000,
        ...(finished && { finishedAt: archive.session.current?.finishedAt ?? Date.now() }),
        completed: end.completed, activeMs: Math.round(end.activeMs), effort });
      setSaving(false);
      if (!saved && (saveRating || skipBlock)) return;
      if (saved && end.ended && end.completed === plan.rounds) { onDone(); return; }
    }
    if (skipBlock) block.onSkip?.();
    onClose();
  }
  // portale su <body>: sopra la barra di navigazione dell'app (come il player delle combo)
  return createPortal(<div className="mma-guided" role="dialog" aria-modal="true" aria-labelledby="mma-guided-title">
    {!step.breath && !clock.ended && <AnimeScene bg scene={step.phase === 'work' ? 'braci' : plan ? 'stelle' : 'foglie'} />}
    <header><small>{block.title.toUpperCase()} · {plan ? 'SETTIMANA ' + plan.week : (clock.index + 1) + '/' + steps.length}</small><span><button onClick={toggleVoice} aria-pressed={voice} aria-label={voice ? 'Spegni la voce' : 'Accendi la voce'}>{voice ? <Volume2 size={19} /> : <VolumeX size={19} />}</button><button disabled={saving} onClick={() => close()} aria-label="Chiudi"><X size={20} /></button></span></header>
    {archive.error && <p role="alert">{archive.error}</p>}
    {clock.ended && plan ? <>
      <h2 id="mma-guided-title">Com’è andata?</h2>
      <p>{clock.completed}/{plan.rounds} intervalli completati · {durationLabel(clock.activeMs / 1000)} di lavoro.</p>
      <label className="mma-conditioning-effort">Sforzo percepito
        <select value={effort ?? ''} onChange={e => setEffort(e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">Scegli da 0 a 10</option>
          {Array.from({ length: 11 }, (_, n) => <option key={n} value={n}>{n}/10</option>)}
        </select>
      </label>
      <p>0 indica riposo, 10 il massimo sforzo. Il coach userà la tua risposta per proporti il carico della prossima settimana.</p>
      {block.baseline && clock.completed === plan.rounds && effort != null && <p>Stessa prova · settimana 10 {block.baseline.effort}/10 · oggi {effort}/10.</p>}
      <div className="mma-guided-actions"><button disabled={saving} onClick={() => close(true)}>{saving ? 'Salvataggio…' : 'Salva e chiudi'}</button></div>
    </> : <>
    {plan && <p className="mma-guided-phase" role="status">{paused ? 'In pausa' : phase} · sforzo previsto {step.phase === 'work' ? plan.effort + '/10' : 'facile'}</p>}
    <h2 id="mma-guided-title">{step.text}</h2>
    {step.breath
      ? <div className="an-box"><BreathScene bg live phase={breathIn ? 'in' : 'out'} sec={5} label={breathIn ? 'Dentro' : 'Fuori'} count={5 - (elapsed % 5)} /></div>
      : <strong className="mma-guided-clock" aria-live="off">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</strong>}
    <div className="mma-guided-bar" aria-hidden="true"><span style={{ width: `${(elapsed / step.sec) * 100}%` }} /></div>
    {plan ? <p>{steps[clock.index + 1] ? 'Poi · ' + (steps[clock.index + 1].phase === 'rest' ? 'Recupero' : steps[clock.index + 1].phase === 'work' ? 'Lavoro' : 'Preparazione') + ' · ' + durationLabel(steps[clock.index + 1].sec) : 'Ultimo intervallo'}</p>
      : <ol className="mma-guided-steps">{steps.map((x, i) => <li key={i} className={i < clock.index ? 'done' : i === clock.index ? 'now' : ''}>{x.text}</li>)}</ol>}
    <div className="mma-guided-actions">
      <button onClick={() => paused ? setPaused(false) : pause()}>{paused ? <Play size={17} /> : <Pause size={17} />}{paused ? 'Riprendi' : 'Pausa'}</button>
      {block.onSkip && <button disabled={saving} onClick={()=>close(false,true)}>Salta e completa esercizio</button>}
      <button onClick={() => tick(true)}><SkipForward size={17} />{plan ? 'Salta fase' : 'Avanti'}</button>
    </div>
    </>}
  </div>, document.body);
}
