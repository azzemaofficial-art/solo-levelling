import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import CountUp from './CountUp';
import { dayStreak, weekPanels, weekScore, weekSessionsDone } from '../utils/comic';
import { PERSONAL_WEEKS } from '../utils/planWeeks';
import { slam, slideIn } from './ComicHome';
import AnimeScene from './AnimeScene';

const kg = (n) => n.toLocaleString('it-IT', { maximumFractionDigits: 1 });

// Scheda chiusa: il contenuto si monta solo quando la apre.
const Fold = ({ icon, title, hint, boxRef, children }) => {
  const [open, setOpen] = useState(false);
  return <details ref={boxRef} className="px-fold" onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary><i aria-hidden="true">{icon}</i><span><b>{title}</b><small>{hint}</small></span></summary>
    {open && <div>{children}</div>}
  </details>;
};

// Progressi di Emanuele: tre numeri, una cosa da segnare, il resto chiuso.
export default function ComicProgress({ log, days, week, start, profile, weight, panels, form, trend, history, status }) {
  const totalWeeks = Math.max(PERSONAL_WEEKS, week+1);
  const save = useRef(null);
  const now = weekPanels(log, days, week, start);
  const { done, planned } = weekScore(now);
  const bars = Array.from({ length: totalWeeks }, (_, w) => weekSessionsDone(log, w, start));
  const total = bars.reduce((a, b) => a + b, 0);
  const streak = dayStreak(log);
  const lost = profile && weight ? profile.startWeightKg - weight : null;
  const left = profile && weight ? weight - profile.targetWeightKg : null;
  const openSave = () => { save.current.open = true; save.current.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  return <>
    <section className="cut-page-head"><span className="cut-kicker">SETTIMANA {week + 1} DI {totalWeeks}</span><h1>A che punto<br /><em>sei.</em></h1></section>

    <motion.section className="px-week" {...slam(0)}>
      <img src="/fumetto/scalata.webp" alt="" /><AnimeScene scene="alba" />
      <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" /><motion.circle cx="60" cy="60" r="50" className="fill" initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(0.001, Math.min(1, done / planned)) }} transition={{ duration: 1.3, delay: 0.3, ease: [0.16, 1, 0.3, 1] }} /></svg>
      <div className="px-count"><b><CountUp value={done} /></b><small>su {planned}</small></div>
      <p><b>{done >= planned ? 'Settimana piena!' : done ? `Ne ${planned - done === 1 ? 'manca' : 'mancano'} ${planned - done}` : 'Si parte!'}</b><span>Sedute di questa settimana</span></p>
    </motion.section>

    <div className="px-duo">
      <motion.div {...slam(1)}><small>PESO</small><b>{weight ? `${kg(weight)} kg` : '—'}</b><p>{lost == null ? 'Segnalo qui sotto' : left <= 0 ? 'Obiettivo raggiunto!' : `${lost > 0 ? `−${kg(lost)}` : `+${kg(-lost)}`} kg dall’inizio. Ne mancano ${kg(left)}.`}</p></motion.div>
      <motion.div {...slam(2)} className={streak ? 'hot an-host' : ''}>{streak > 0 && <AnimeScene scene="braci" />}<small>DI FILA</small><b><i aria-hidden="true">🔥</i> <CountUp value={streak} /></b><p>{streak === 1 ? 'giorno' : 'giorni'} senza saltare. In tutto {total} sedute.</p></motion.div>
    </div>

    <section className="px-road" aria-label={`Sedute per settimana: ${bars.slice(0, week + 1).join(', ')}`}>
      <motion.h2 className="cx-title" {...slideIn()}>Le tue {totalWeeks} settimane</motion.h2>
      <div aria-hidden="true">{bars.map((n, w) => <span key={w} className={w === week ? 'now' : w > week ? 'next' : ''}>
        <motion.i initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 220, damping: 14, delay: w * 0.045 }} style={{ height: `${Math.max(6, Math.min(1, n / 6) * 100)}%` }}>{n > 0 && <em>{n}</em>}</motion.i><small>{w + 1}</small></span>)}</div>
      <p className="cx-note">Ogni barra è una settimana: il numero dice quante sedute hai fatto.</p>
    </section>

    <motion.h2 className="cx-title" {...slideIn()}>Segna il peso</motion.h2>
    {form}
    {trend}

    {status(openSave)}

    <h2 className="cx-title">Il resto</h2>
    <Fold icon="📅" title="Cosa hai fatto" hint="Settimana per settimana, e il diario">{panels.settimane}</Fold>
    <Fold icon="💪" title="Quanto sei forte" hint="Trazioni, piegamenti e carichi">{panels.forza}</Fold>
    <Fold icon="🏆" title="Record e totali" hint="Tutto il percorso dalla settimana 1">{panels.anno}</Fold>
    <Fold icon="📏" title="Tutte le misure" hint="Ogni peso e girovita segnati">{history}</Fold>
    <Fold icon="☁️" title="Salvataggio e profilo" hint="Copia nel cloud, recupero, i tuoi dati" boxRef={save}>{panels.profilo}</Fold>
  </>;
}
