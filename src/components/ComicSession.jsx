import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Pause, Play, X } from 'lucide-react';
import useScreenAwake from '../hooks/useScreenAwake';
import { readSessionTimer, secondsLeft, toggleTimer, extraRest } from '../utils/sessionTimer';
import { sessionCards, stepArt } from '../utils/comic';
import { playComboHit, playEpicDing } from '../utils/sfx';
import { Sheet } from './ComicHome';
import AnimeScene, { BreathScene, sceneOfArt } from './AnimeScene';

const KEY = 'shadow_monarch_session_step'; // se il telefono chiude l'app in palestra si riparte da qui
const SHOUTS = ['BAM!', 'COSÌ!', 'FORTE!', 'ANCORA!', 'SÌ!', 'VAI!'];
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const readStep = (id, total) => { try { const s = JSON.parse(localStorage.getItem(KEY)); return readSessionTimer(s,id,total,Date.now()); } catch { return {step:0,timer:null}; } };
const keepStep = (value) => { try { if (value) localStorage.setItem(KEY, JSON.stringify(value)); else localStorage.removeItem(KEY); } catch { /* storage bloccato */ } };

// Seduta guidata: una serie per schermata, recupero col conto alla rovescia. Si apre solo se la tocca.
export default function ComicSession({ id, title, exercises, field, video, onFinish, onClose }) {
  const cards = sessionCards(exercises);
  const [saved] = useState(() => readStep(id, cards.length));
  const [step, setStep] = useState(saved.step);
  const [timer, setTimer] = useState(saved.timer);
  const [left, setLeft] = useState(() => saved.timer ? secondsLeft(saved.timer,Date.now()) : 0);
  const [shout, setShout] = useState(0);
  const [watch, setWatch] = useState(false);
  useScreenAwake(true);
  useEffect(()=>{
    if (timer) keepStep({id,step,timer});
  },[timer,id,step]);
  useEffect(() => {
    if (!timer) return undefined;
    if (timer.paused) { setLeft(secondsLeft(timer, Date.now())); return; }
    const tick = () => {
      const seconds = secondsLeft(timer, Date.now());
      setLeft(Math.max(0, seconds));
      if (seconds <= 0) { setTimer(null); playEpicDing(); navigator.vibrate?.([120, 60, 120]); }
    };
    tick();
    const loop = setInterval(tick, 250);
    return () => clearInterval(loop);
  }, [timer]);

  const at = Math.min(step, cards.length - 1);
  const card = cards[at];
  const last = at === cards.length - 1;
  const start = (seconds, rest) => { setLeft(seconds); setTimer({ until: Date.now() + seconds * 1000, total: seconds, rest }); };
  const go = (to) => { setStep(to); keepStep({ id, step: to }); setTimer(null); setWatch(false); };
  const finishTimer=()=>{ setTimer(null); keepStep({id,step:at}); };
  const done = () => {
    playComboHit(); navigator.vibrate?.(35);
    if (last) { keepStep(null); onFinish(); return; }
    setShout((n) => n + 1); go(at + 1);
    if (card.rest) start(card.rest, true);
  };
  const resting = Boolean(timer?.rest);
  const film = !resting && video(card.name, card.info);
  const ring = timer && <button type="button" className="cx-ringtime" aria-label={timer.paused?'Riprendi timer':'Metti in pausa il timer'}
    onClick={()=>setTimer(t=>t && toggleTimer(t,Date.now()))}><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" /><circle cx="60" cy="60" r="52" pathLength="1" style={{ strokeDashoffset: 1 - left / timer.total }} /></svg><b role="timer">{clock(left)}</b><span>{timer.paused?<Play size={16}/>:<Pause size={16}/>} {timer.paused?'Riprendi':'Pausa'}</span></button>;

  return <Sheet className="cx-lesson" label={`Seduta guidata: ${title}`}>
    <header><i><motion.b animate={{ scaleX: at / cards.length }} transition={{ type: 'spring', stiffness: 180, damping: 18 }} /></i><button type="button" onClick={onClose} aria-label="Chiudi la seduta guidata"><X size={22} /></button></header>
    <AnimatePresence mode="wait" initial={false}>
      <motion.section key={`${at}-${resting}`} initial={{ x: 90, rotate: 3, opacity: 0 }} animate={{ x: 0, rotate: 0, opacity: 1 }} exit={{ x: -90, rotate: -3, opacity: 0, transition: { duration: 0.14 } }} transition={{ type: 'spring', stiffness: 320, damping: 24 }}>
        <div className="cx-lesson-art"><img className="cx-kb" src={resting ? '/fumetto/medita.webp' : stepArt(card.name)} alt="" />{resting ? <BreathScene /> : <AnimeScene scene={sceneOfArt(stepArt(card.name))} episode={at === 0 ? { kicker: 'IN ONDA ADESSO', title } : undefined} />}<em>{resting ? 'RECUPERA' : card.block && card.block.length < 25 ? card.block : title}</em></div>
        {resting ? <div className="cx-lesson-copy rest">{ring}<p>Poi <strong>{card.name}</strong>{card.sets > 1 && ` · serie ${card.set} di ${card.sets}`}</p></div>
          : <div className="cx-lesson-copy">
            <h2>{card.name}</h2>
            <div className="cx-lesson-dose">{timer ? ring : <strong>{/^[\d–]+$/.test(card.dose) ? `${card.dose} volte` : card.dose}</strong>}{card.sets > 1 && <span className="cx-pips" aria-label={`Serie ${card.set} di ${card.sets}`}>{Array.from({ length: card.sets }, (_, i) => <i key={i} className={i < card.set - 1 ? 'on' : i === card.set - 1 ? 'now' : ''} />)}</span>}</div>
            {card.cue && <p>{card.cue}</p>}
            {card.load && field(card.name)}
            {film && <button type="button" className="cx-film" aria-expanded={watch} onClick={() => setWatch(!watch)}>{watch ? 'Chiudi il video' : '▶ Guarda come si fa'}</button>}
            {film && watch && <iframe className="cut-video-frame" title={`Video: ${card.name}`} src={film} allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />}
          </div>}
      </motion.section>
    </AnimatePresence>
    {shout > 0 && <AnimeScene key={`colpo${shout}`} scene="colpo" />}
    <AnimatePresence>{shout > 0 && <motion.em key={shout} className="cx-shout" aria-hidden="true" initial={{ scale: 3.2, rotate: -22, opacity: 0 }} animate={{ scale: [3.2, 1, 1, 1.3], opacity: [0, 1, 1, 0], rotate: -9 }} transition={{ duration: 0.95, times: [0, 0.22, 0.7, 1] }}>{SHOUTS[shout % SHOUTS.length]}</motion.em>}</AnimatePresence>
    <footer>
      {at > 0 && !resting && <button type="button" className="cx-back" onClick={() => go(at - 1)} aria-label="Torna indietro">←</button>}
      {resting ? <>
        <button type="button" className="cx-back wide" aria-label="Aggiungi 30 secondi al recupero" onClick={()=>setTimer(t=>t && extraRest(t))}>+30 s</button>
        <button type="button" className="cx-go" onClick={() => { if (timer.paused || Date.now()>timer.until-timer.total*1000+600) finishTimer(); }}>Sono pronto</button>
      </>
        : <>{card.seconds > 0 && !timer && <button type="button" className="cx-back wide" onClick={() => start(card.seconds, false)}>▶ {clock(card.seconds)}</button>}
          <button type="button" className="cx-go" onClick={done}>{last ? 'Finisci!' : card.sets > 1 ? 'Serie fatta' : 'Fatto'}</button></>}
    </footer>
  </Sheet>;
}
