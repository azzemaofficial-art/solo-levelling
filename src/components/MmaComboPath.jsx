import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Play, Star } from 'lucide-react';
import { COMBOS } from '../data/mmaCombos';
import { MOVES } from '../data/mmaMoves';
import { comboIsClean, comboToTry, COMBO_PATH } from '../../lib/mmaFighterPath';
import { planWeekIndex } from '../utils/planWeeks';
import { slam, slideIn } from './ComicHome';
import AnimeScene from './AnimeScene';

const CHAPTERS = [
  { level: 1, title: 'Le basi', art: 'guardia', text: 'Due o tre colpi alla volta: pulite, non forti.' },
  { level: 2, title: 'Le combinazioni', art: 'raffica', text: 'Pugni, calci e difesa messi insieme.' },
  { level: 3, title: 'Da incontro', art: 'ginocchiata', text: 'Le più lunghe e le più belle da vedere.' },
];
const XS = [20, 40, 60, 76, 60, 40]; // zig-zag: posizione del nodo in % della larghezza
const readLearned = () => { try { return JSON.parse(localStorage.getItem('shadow_monarch_mma_combos_v1') || '{}'); } catch { return {}; } };
const weekNow = () => planWeekIndex(new Date()) + 1;

// I colpi uno dopo l'altro, come li devi tirare: il giro riparte da solo.
const Hits = ({ moves }) => <span className="mp-hits" style={{ '--n': moves.length }}>{moves.map((id, i) =>
  <i key={i} style={{ '--i': i }}><b>{MOVES[id].num}</b><small>{MOVES[id].name}</small></i>)}</span>;

export function MmaComboToday({ state, onOpen }) {
  const { combo, why } = comboToTry(state, readLearned(), weekNow());
  return <motion.button type="button" className="cx-today mp-today" onClick={() => onOpen({ kind: 'combo', combo: combo.id })} {...slam(0)}>
    <img src="/fumetto/raffica.webp" alt="" /><AnimeScene scene="aura" />
    <span className="mp-top"><small>{why}</small><strong>{combo.name}</strong><Hits moves={combo.moves} /></span>
    <span className="cx-today-copy"><em>{combo.why}</em><span className="cx-go"><Play size={18} fill="currentColor" /> PROVALA COL COACH</span></span>
  </motion.button>;
}

export default function MmaComboPath({ state, onOpen }) {
  const learned = readLearned();
  const now = comboToTry(state, learned, weekNow()).combo;
  const [open, setOpen] = useState(null);
  return <section className="mp" aria-label="Il percorso delle combo">
    <h2 className="cx-title">Il percorso delle combo <em>{COMBO_PATH.filter((c) => comboIsClean(state, learned, c.id)).length}/{COMBOS.length}</em></h2>
    {CHAPTERS.map((chapter, index) => {
      const list = COMBO_PATH.filter((c) => c.level === chapter.level);
      const done = list.filter((c) => comboIsClean(state, learned, c.id)).length;
      return <details key={chapter.level} className="mp-chapter" open={chapter.level === now.level}>
        <summary><img src={`/fumetto/${chapter.art}.webp`} alt="" loading="lazy" /><AnimeScene scene={['ciliegi', 'velocita', 'pioggia'][index]} /><span><small>CAPITOLO {index + 1} · {done}/{list.length}</small><b>{chapter.title}</b><em>{chapter.text}</em><i><u style={{ transform: `scaleX(${done / list.length})` }} /></i></span></summary>
        <ol>{list.map((combo, i) => {
          const x = XS[i % XS.length]; const nx = XS[(i + 1) % XS.length];
          const clean = comboIsClean(state, learned, combo.id);
          const best = state.comboScores?.[combo.id]?.best ?? 0;
          const current = combo.id === now.id;
          return <li key={combo.id} style={{ '--x': x }} className={`${clean ? 'done' : ''} ${current ? 'now' : ''} ${x > 50 ? 'left' : ''}`}>
            {i < list.length - 1 && open !== combo.id && <svg className="mp-road" viewBox="0 0 100 94" preserveAspectRatio="none" aria-hidden="true"><path d={`M${x} 0C${x} 52 ${nx} 42 ${nx} 94`} vectorEffect="non-scaling-stroke" /></svg>}
            <motion.button type="button" aria-expanded={open === combo.id} onClick={() => setOpen(open === combo.id ? null : combo.id)} {...slam(i % 3)}>
              <span className="mp-node">{clean ? <Check size={30} strokeWidth={4} /> : <b>{i + 1}</b>}{current && <em className="cx-bubble">PROVALA!</em>}</span>
              <span className="mp-label"><b>{combo.name}</b><small>{best ? <>{[60, 80, 90].map((min) => <Star key={min} size={13} fill={best >= min ? 'currentColor' : 'none'} aria-hidden="true" />)} voto {best}</> : clean ? 'imparata' : combo.moves.map((id) => MOVES[id].num).join(' · ')}</small></span>
            </motion.button>
            {open === combo.id && <motion.div className="mp-card" {...slideIn(x > 50 ? 60 : -60)}><Hits moves={combo.moves} /><p>{combo.why}</p><button type="button" className="cx-go" onClick={() => onOpen({ kind: 'combo', combo: combo.id })}><Play size={18} fill="currentColor" /> PROVALA COL COACH</button></motion.div>}
          </li>;
        })}</ol>
      </details>;
    })}
  </section>;
}
