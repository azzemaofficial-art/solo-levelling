import React, { Suspense, lazy, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronRight, Play, X } from 'lucide-react';
import { fireEgg, surpriseEgg } from '../easter/eggs';
import AnimeScene, { BreathScene, CHAPTER_SCENES, sceneOfArt } from './AnimeScene';
import CountUp from './CountUp';
import { summonChase } from './DragonSky';
import { backupEvent, privateBackupAllowed, privateBackupState } from '../utils/privateBackup.js';
import { PERSONAL_WEEKS, PLAN_WEEKS, weekMonday } from '../utils/planWeeks';
import { CHAPTERS, CHEST_AT, CHEST_TICKETS, chapterArt, chapterOf, dayStreak, readComic, saveComic, ticketsOf, weekPanels, weekScore, weekSessionsDone } from '../utils/comic';
import { motionAllowed, motionBlocked, setMotionOn } from '../utils/motion';
import { playComboHit, playEpicDing } from '../utils/sfx';

const ComicArcade = lazy(() => import('./ComicArcade'));
const DAYS = ['LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB', 'DOM'];

// Tavola della settimana su un foglio 100×124: sette vignette tagliate in diagonale.
const H = 124;
const SHAPES = [
  [[0, 0], [54, 0], [47, 37], [0, 37]], [[56.5, 0], [100, 0], [100, 37], [49.5, 37]],
  [[0, 40], [31, 40], [36, 82], [0, 82]], [[33.5, 40], [68, 40], [62, 82], [38.5, 82]], [[70.5, 40], [100, 40], [100, 82], [64.5, 82]],
  [[0, 85], [57, 85], [50, 124], [0, 124]], [[59.5, 85], [100, 85], [100, 124], [52.5, 124]],
].map((points) => {
  const xs = points.map((p) => p[0]); const ys = points.map((p) => p[1]);
  const x = Math.min(...xs); const y = Math.min(...ys); const w = Math.max(...xs) - x; const h = Math.max(...ys) - y;
  return {
    box: { left: `${x}%`, top: `${(y / H) * 100}%`, width: `${w}%`, height: `${(h / H) * 100}%` },
    clip: `polygon(${points.map(([px, py]) => `${((px - x) / w) * 100}% ${((py - y) / h) * 100}%`).join(',')})`,
  };
});

export const slam = (i = 0) => ({
  initial: { opacity: 0, scale: 1.3, rotate: i % 2 ? 4 : -4 }, whileInView: { opacity: 1, scale: 1, rotate: 0 },
  viewport: { once: true, amount: 0.15 }, transition: { type: 'spring', stiffness: 340, damping: 19, delay: i * 0.07 }, whileTap: { scale: 0.94 },
});
export const slideIn = (from = -40, delay = 0) => ({
  initial: { opacity: 0, x: from }, whileInView: { opacity: 1, x: 0 }, viewport: { once: true, amount: 0.2 },
  transition: { type: 'spring', stiffness: 260, damping: 22, delay },
});

export const Sheet = ({ children, className = '', label }) => createPortal(
  <motion.div className={`cx-sheet ${className}`} role="dialog" aria-modal="true" aria-label={label} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>{children}</motion.div>, document.body);

export const Confetti = ({ n = 26 }) => <span className="cx-confetti" aria-hidden="true">{Array.from({ length: n }, (_, i) =>
  <i key={i} style={{ '--a': `${(i * 137) % 360}deg`, '--d': `${90 + ((i * 53) % 130)}px`, '--r': `${(i * 97) % 720}deg`, '--c': ['#ffd60a', '#ff6a1a', '#ff3347', '#2ee6d6', '#f6f1e4'][i % 5], animationDelay: `${(i % 6) * 0.03}s` }} />)}</span>;


// Festa a fine seduta: si apre solo dopo che Emanuele tocca «fatto».
export function ComicWin({ win, log, onClose }) {
  useEffect(() => { playEpicDing(); if (motionAllowed()) navigator.vibrate?.([40, 60, 90]); }, []);
  const streak = dayStreak(log);
  return <Sheet className="cx-win" label="Seduta completata">
    <i className="cx-rays" aria-hidden="true" />
    <Confetti n={34} />
    <motion.span className="cx-bam" initial={{ scale: 3.4, rotate: -24, opacity: 0 }} animate={{ scale: 1, rotate: -7, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 15 }}>BAM!</motion.span>
    <motion.div className="cx-win-art" initial={{ y: 120, rotate: 8, opacity: 0 }} animate={{ y: 0, rotate: -2, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 16, delay: 0.15 }}>
      <img src="/fumetto/esulta.webp" alt="" className="cx-grey" /><img src="/fumetto/esulta.webp" alt="" className="cx-color paint" style={{ animationDelay: '.5s' }} />
    </motion.div>
    <motion.div className="cx-win-copy" {...slideIn(0, 0.5)}>
      <small>VIGNETTA COLORATA</small><h2>{win.title}</h2>
      <div className="cx-win-stats"><span><b>+<CountUp value={win.xp} duration={1300} /></b>XP</span><span><b>🔥 <CountUp value={streak} /></b>{streak === 1 ? 'giorno' : 'giorni di fila'}</span><span><b>+1 🎟</b>gettone</span></div>
      <button type="button" className="cx-go" onClick={onClose}>Continua</button>
    </motion.div>
  </Sheet>;
}

function Reader({ current, start, onClose }) {
  useEffect(() => { const el = document.getElementById(`cx-ch-${current}`); if (el) el.parentElement.scrollTop = el.offsetTop; }, [current]);
  const week = Math.floor((Date.now() - start) / 6048e5);
  return <Sheet className="cx-reader" label="Il tuo fumetto">
    <button type="button" className="cx-x" onClick={onClose} aria-label="Chiudi il fumetto"><X size={22} /></button>
    {CHAPTERS.map((c, i) => {
      const n = i + 1; const open = n <= current;
      const pages = c.pages.filter((_, p) => week >= i * 2 + p);
      return <motion.section key={c.title} id={`cx-ch-${n}`} className={open ? '' : 'locked'} {...slideIn(n % 2 ? -50 : 50)}>
        <div className="cx-reader-art"><img src={chapterArt(n)} alt="" loading="lazy" className={open ? 'cx-kb' : 'cx-grey'} />{open && (n === 6 ? <BreathScene strike /> : <AnimeScene scene={CHAPTER_SCENES[i]} />)}<b>{open ? `CAPITOLO ${n}` : `🔒 CAPITOLO ${n}`}</b></div>
        <h3>{open ? c.title : `Esce il ${weekMonday(i * 2, start).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}`}</h3>
        {pages.map((t, p) => <React.Fragment key={t}><motion.p {...slideIn(n % 2 ? 40 : -40, 0.15)}>{t}</motion.p>
          {p === 0 && <div className="cx-strip" aria-hidden="true">{c.crops.map((at, k) => <motion.span key={at} {...slam(k)}><i style={{ backgroundImage: `url(${chapterArt(n)})`, backgroundPosition: at }} /></motion.span>)}
            <motion.em initial={{ scale: 3, rotate: -20, opacity: 0 }} whileInView={{ scale: 1, rotate: -8, opacity: 1 }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 420, damping: 15, delay: 0.25 }}>{c.sfx}</motion.em></div>}
        </React.Fragment>)}
        {open && pages.length < 2 && <p className="cx-next">Il resto della pagina esce lunedì.</p>}
      </motion.section>;
    })}
  </Sheet>;
}

function Chest({ ready, opened, done, onOpen }) {
  const [show, setShow] = useState(false);
  const open = () => { if (!ready) return; playComboHit(); setTimeout(() => playEpicDing(), 450); onOpen(); setShow(true); };
  return <>
    <motion.button type="button" className={`cx-chest ${ready ? 'ready' : ''} ${opened ? 'opened' : ''}`} onClick={open} disabled={!ready} {...slideIn(40)}>
      <span className="cx-chest-art">{ready && <i className="cx-rays" />}<img src="/fumetto/cassa.webp" alt="" /></span>
      <span><small>CASSA DELLA SETTIMANA</small><b>{opened ? 'Aperta!' : ready ? 'Tocca per aprirla!' : `Ancora ${CHEST_AT - done} ${CHEST_AT - done === 1 ? 'seduta' : 'sedute'}`}</b>
        <span className="cx-pips">{Array.from({ length: CHEST_AT }, (_, i) => <i key={i} className={i < done ? 'on' : ''} style={{ animationDelay: `${i * 0.12}s` }} />)}</span></span>
    </motion.button>
    <AnimatePresence>{show && <Sheet className="cx-win" label="Cassa aperta">
      <i className="cx-rays" aria-hidden="true" /><Confetti n={40} />
      <motion.img className="cx-chest-big" src="/fumetto/cassa.webp" alt="" initial={{ scale: 0.3, rotate: -14 }} animate={{ scale: [0.3, 1.15, 1], rotate: [-14, 7, 0] }} transition={{ duration: 0.8, times: [0, 0.7, 1] }} />
      <motion.div className="cx-win-copy" {...slideIn(0, 0.55)}><small>CASSA APERTA</small><h2>Bottino!</h2>
        <div className="cx-win-stats"><span><b>+60</b>XP</span><span><b>+{CHEST_TICKETS} 🎟</b>gettoni</span></div>
        <button type="button" className="cx-go" onClick={() => setShow(false)}>Prendi tutto</button></motion.div>
    </Sheet>}</AnimatePresence>
  </>;
}

export default function ComicHome({ log, days, week, start, level, todaySession, tomorrow, meals, creatineTaken, onCreatine, weight, onToday, onOpenDay, onNavigate, rewardOnce, imageMissing }) {
  const [comic, setComic] = useState(readComic);
  const [reader, setReader] = useState(false);
  const [arcade, setArcade] = useState(false);
  const [blocked, setBlocked] = useState(motionBlocked);
  const [cloud, setCloud] = useState(privateBackupState);
  useEffect(() => {
    const update = () => { setCloud(privateBackupState()); setComic(readComic()); };
    window.addEventListener(backupEvent, update);
    return () => window.removeEventListener(backupEvent, update);
  }, []);
  // Si parte sempre da quello che c'è in memoria: un recupero dal cloud può averlo appena riscritto.
  const patch = (change) => { const prev = readComic(); const next = { ...prev, ...change(prev) }; saveComic(next); setComic(next); };

  const panels = weekPanels(log, days, week, start);
  const { done: doneCount, planned } = weekScore(panels);
  const todayPanel = panels.find((p) => p.today);
  const todayDone = Boolean(todayPanel?.done);
  const chapter = chapterOf(week); const first = (chapter - 1) * 2;
  const colored = weekSessionsDone(log, first, start) + weekSessionsDone(log, first + 1, start);
  const page = Math.min(week, PLAN_WEEKS - 1); const newPage = (comic.read ?? -1) < page; // esce una pagina a settimana
  const streak = dayStreak(log);
  const tickets = ticketsOf(comic, log);
  const opened = Boolean(comic.chests?.[week]);
  const fresh = panels.filter((p) => p.done && !comic.seen?.[p.date]).map((p) => p.date);
  useEffect(() => {
    if (!fresh.length) return undefined;
    const t = setTimeout(() => patch((prev) => ({ seen: { ...prev.seen, ...Object.fromEntries(fresh.map((d) => [d, true])) } })), 4200);
    return () => clearTimeout(t);
  }, [fresh.join()]);

  return <>
    <motion.div className="cx-hud" initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
      <span className={streak ? 'fire' : ''} data-egg="serie" data-egg-n={streak} aria-label={`${streak} giorni di fila`}><i>🔥</i><b><CountUp value={streak} /></b></span>
      <span data-egg="livello" aria-label={`Livello ${level}`}><i>⚡</i><b><CountUp value={level} /></b></span>
      <button type="button" onClick={() => setArcade(true)} aria-label={`${tickets} gettoni: apri la sala giochi`}><i>🎟</i><b><CountUp value={tickets} /></b></button>
    </motion.div>

    <section className="cx-cover">
      <img src={chapterArt(chapter)} alt="" className="cx-kb" /><AnimeScene scene={CHAPTER_SCENES[chapter - 1]} art={chapterArt(chapter)} episode={{ kicker: `EPISODIO ${log.length + 1}`, title: todaySession.short }} /><button type="button" className="cx-summon" onClick={summonChase} aria-label="Evoca il drago" />
      <div className="cx-cover-copy">
        <motion.span className="cx-label" initial={{ x: -120, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18, delay: 0.2 }}>CAPITOLO {chapter}</motion.span>
        <motion.h1 data-egg="logo" initial={{ scale: 1.8, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: -2 }} transition={{ type: 'spring', stiffness: 300, damping: 16, delay: 0.35 }}>{CHAPTERS[chapter - 1].title}</motion.h1>
        <div className="cx-bar"><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: Math.min(1, colored / 12) }} transition={{ duration: 1.1, delay: 0.6, ease: [0.16, 1, 0.3, 1] }} /></div>
        <p><span>{colored} di 12 vignette colorate</span><span>Settimana {week + 1}/{Math.max(PERSONAL_WEEKS, week+1)}</span></p>
        <button type="button" className={`cx-read ${newPage ? 'new' : ''}`} onClick={() => { setReader(true); patch(() => ({ read: page })); }}>{newPage ? 'È uscita una pagina nuova!' : 'Leggi il capitolo'} <ChevronRight size={16} /></button>
      </div>
    </section>

    {privateBackupAllowed() && !cloud.paired && <motion.button type="button" className="cx-alert" onClick={() => onNavigate('progress')} {...slideIn(-40)}><b>⚠️ Progressi solo su questo telefono</b><span>Tocca qui: al sicuro nel cloud in un minuto.</span></motion.button>}
    {blocked && <div className="cx-alert calm"><b>Il tuo iPhone tiene ferme le animazioni</b><span>È acceso «Riduci movimento». Se vuoi, qui nell’app si muovono lo stesso.</span><button type="button" className="cx-go small" onClick={() => { setMotionOn(); setBlocked(false); }}>Accendi le animazioni</button></div>}

    <motion.button type="button" className={`cx-today ${todaySession.winter ? 'winter' : ''} ${todayDone ? 'done' : ''}`} onClick={onToday} {...slam(0)}>
      <img src={todayPanel?.art || '/fumetto/guardia.webp'} alt="" />{!todayDone && <AnimeScene scene={sceneOfArt(todayPanel?.art || 'guardia.webp')} />}
      <span className="cx-bubble">{todayDone ? 'Grande!' : todayPanel?.rest ? 'Riposa!' : 'Tocca a te!'}</span>
      <span className="cx-today-copy"><small>OGGI{todaySession.duration !== '—' ? ` · ${todaySession.duration.replace(/ \d+ s$/, '')}` : ''}</small><strong>{todaySession.short}</strong>
        <span className="cx-go">{todayDone ? <><Check size={18} /> Fatta</> : todayPanel?.rest ? 'Vedi la settimana' : <><Play size={17} fill="currentColor" /> Comincia</>}</span></span>
    </motion.button>
    {todayDone && <p className="cx-tomorrow">Domani: <b>{tomorrow.short}</b>{tomorrow.duration !== '—' ? ` · ${tomorrow.duration.replace(/ \d+ s$/, '')}` : ''}</p>}

    <motion.h2 className="cx-title" {...slideIn()}>La tua settimana <em>{doneCount}/{planned}</em></motion.h2>
    <div className="cx-page">{panels.map((p, i) => <motion.button type="button" key={p.date} {...slam(i)} style={{ ...SHAPES[i].box, clipPath: SHAPES[i].clip, WebkitClipPath: SHAPES[i].clip }}
      className={`cx-panel ${p.done ? 'done' : ''} ${p.today ? 'now' : ''} ${p.missed ? 'missed' : ''} side-${[1, 4, 6].includes(i) ? 'r' : 'l'}`} onClick={() => onOpenDay(i)} aria-label={`${p.session.day}: ${p.session.short}, ${p.done ? 'fatta' : p.rest ? 'riposo' : p.missed ? 'saltata' : 'da fare'}`}>
      <span className="cx-cut" style={{ clipPath: SHAPES[i].clip, WebkitClipPath: SHAPES[i].clip }}>
        <img src={p.art} alt="" className="cx-grey" />
        {p.done && <img src={p.art} alt="" className={`cx-color ${fresh.includes(p.date) ? 'paint' : ''}`} style={{ animationDelay: `${0.7 + i * 0.22}s` }} />}
        {p.today && !p.done && <i className="cx-speed" />}
        <b>{DAYS[i]}</b>{p.done ? <em>✓</em> : p.missed ? <em className="miss">×</em> : null}
      </span>
    </motion.button>)}</div>
    <p className="cx-note">Ogni seduta fatta colora una vignetta.</p>

    <Chest ready={!opened && doneCount >= CHEST_AT} opened={opened} done={Math.min(CHEST_AT, doneCount)} onOpen={() => { patch((prev) => ({ chests: { ...prev.chests, [week]: true } })); rewardOnce(`chest-${week}`, 60, 'Cassa della settimana'); setTimeout(() => fireEgg(surpriseEgg()), 2600); }} />

    <motion.h2 className="cx-title" {...slideIn()}>Oggi mangi</motion.h2>
    <div className="cx-meals">{meals.map((m, i) => <motion.button type="button" key={m.label} onClick={() => onNavigate('food')} {...slam(i)}>
      {m.image ? <img src={m.image} alt="" loading="lazy" onError={() => imageMissing(m.image)} /> : <img src="/fumetto/cibo.webp" alt="" loading="lazy" />}<small>{m.label}</small><b>{m.title}</b></motion.button>)}</div>

    <div className="cx-duo">
      <motion.button type="button" className={creatineTaken ? 'on' : ''} aria-pressed={creatineTaken} onClick={onCreatine} {...slam(0)}><i>{creatineTaken ? '✅' : '🥤'}</i><b>Creatina</b><small>{creatineTaken ? 'Presa' : '3–5 g'}</small></motion.button>
      <motion.button type="button" onClick={() => onNavigate('progress')} {...slam(1)}><i>⚖️</i><b>{weight ? `${weight.toLocaleString('it-IT')} kg` : 'Peso'}</b><small>{weight ? 'Aggiorna' : 'Da segnare'}</small></motion.button>
    </div>

    <motion.button type="button" className="cx-arcade" onClick={() => setArcade(true)} {...slideIn(50)}>
      <img src="/fumetto/schiva.webp" alt="" /><span><small>SALA GIOCHI</small><b>Batti la Stasi</b><em>🎟 {tickets} {tickets === 1 ? 'gettone' : 'gettoni'} · uno per ogni seduta</em></span><ChevronRight size={22} />
    </motion.button>

    <AnimatePresence>{reader && <Reader current={chapter} start={start} onClose={() => setReader(false)} />}</AnimatePresence>
    {arcade && <Suspense fallback={null}><ComicArcade comic={comic} tickets={tickets} done={weekSessionsDone(log, week, start)} patch={patch} onClose={() => setArcade(false)} /></Suspense>}
  </>;
}
