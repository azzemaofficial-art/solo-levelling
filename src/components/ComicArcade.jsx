import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, X } from 'lucide-react';
import { Confetti, Sheet } from './ComicHome';
import AnimeScene from './AnimeScene';
import { fireEgg } from '../easter/eggs';
import { playComboHit, playEpicDing } from '../utils/sfx';

const buzz = (ms) => navigator.vibrate?.(ms);

// ── 1 · Colpo perfetto: tocca quando l'anello combacia con il bersaglio ──
function Timing({ onScore, onEnd }) {
  const ring = useRef(null); const g = useRef({ scale: 2.4, hits: 0, score: 0, lives: 3, word: '' });
  const [view, setView] = useState({ score: 0, lives: 3, word: 'Tocca quando combacia', n: 0 });
  const speed = () => 1.5 + Math.min(1.9, g.current.hits * 0.09); // scala al secondo
  const next = (word, good) => {
    const s = g.current; s.scale = 2.4; if (good) s.hits += 1; else s.lives -= 1;
    setView((v) => ({ score: s.score, lives: s.lives, word, n: v.n + 1 })); onScore(s.score);
    if (s.lives <= 0) onEnd(s.score);
  };
  useEffect(() => {
    let frame; let last = performance.now();
    const tick = (now) => {
      const s = g.current; s.scale -= ((now - last) / 1000) * speed(); last = now;
      if (s.scale < 0.55 && s.lives > 0) { buzz(60); next('Tardi!', false); }
      if (ring.current) ring.current.style.transform = `scale(${s.scale})`;
      if (s.lives > 0) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  const hit = () => {
    const s = g.current; if (s.lives <= 0) return;
    const miss = Math.abs(s.scale - 1);
    if (miss < 0.1) { s.score += 3; buzz(25); playComboHit({ power: 1 }); next('BAM!', true); }
    else if (miss < 0.26) { s.score += 1; playComboHit({ power: 0.5 }); next('Buono', true); }
    else { buzz(60); next(s.scale > 1 ? 'Presto!' : 'Tardi!', false); }
  };
  return <button type="button" className="cxg-field" onPointerDown={hit} aria-label="Colpisci">
    <AnimeScene scene="velocita" hit={g.current.hits} />
    <img src="/fumetto/pugno.webp" alt="" key={view.n} className="cxg-punch" />
    <span className="cxg-target"><i /><b ref={ring} /></span>
    <em key={`w${view.n}`} className="cxg-word">{view.word}</em><span className="cxg-lives">{'❤️'.repeat(Math.max(0, view.lives))}</span>
  </button>;
}

// ── 2 · Schiva l'inchiostro: tre corsie, tocca a destra o a sinistra ──
function Dodge({ onScore, onEnd }) {
  const ref = useRef(null); const lane = useRef(1);
  useEffect(() => {
    const canvas = ref.current; const ctx = canvas.getContext('2d'); const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = canvas.clientWidth; const H = canvas.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr; ctx.scale(dpr, dpr);
    const hero = new Image(); hero.src = '/fumetto/schiva.webp'; const boss = new Image(); boss.src = '/fumetto/goccia.webp';
    const x = (l) => (W / 6) * (l * 2 + 1); const R = Math.min(W / 8, 48); const heroY = H - R - 26;
    let things = []; let heroX = x(1); let t = 0; let spawn = 0; let score = 0; let lives = 3; let flash = 0; let frame; let last = performance.now();
    const circle = (img, cx, cy, r, ring) => {
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fillStyle = '#000'; ctx.fill(); ctx.clip();
      if (img.complete && img.naturalWidth) ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2); ctx.restore();
      ctx.lineWidth = 4; ctx.strokeStyle = ring; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
    };
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; spawn -= dt; flash -= dt;
      const v = 250 + t * 13;
      if (spawn <= 0) { things.push({ l: Math.floor(Math.random() * 3), y: -R, gold: Math.random() < 0.3 }); spawn = Math.max(0.36, 0.95 - t * 0.014); }
      heroX += (x(lane.current) - heroX) * Math.min(1, dt * 16);
      ctx.fillStyle = flash > 0 ? '#5a0f1a' : '#0b0f1c'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#2ee6d633'; ctx.lineWidth = 2;
      for (let i = 0; i < 26; i += 1) { const lx = (i * 61) % W; const ly = ((i * 97 + t * v * 1.4) % (H + 90)) - 90; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 70); ctx.stroke(); }
      things = things.filter((o) => {
        o.y += v * dt;
        const touch = Math.abs(o.y - heroY) < R * 1.2 && Math.abs(x(o.l) - heroX) < R;
        if (touch && o.gold) { score += 5; buzz(15); return false; }
        if (touch) { lives -= 1; flash = 0.18; buzz(80); playComboHit({ power: 0.8 }); return false; }
        if (o.y > H + R) { if (!o.gold) score += 1; return false; }
        if (o.gold) { ctx.fillStyle = '#ffd60a'; ctx.beginPath(); for (let k = 0; k < 10; k += 1) { const a = (k * Math.PI) / 5 + t * 3; const r = k % 2 ? R * 0.28 : R * 0.6; ctx.lineTo(x(o.l) + Math.cos(a) * r, o.y + Math.sin(a) * r); } ctx.fill(); } else circle(boss, x(o.l), o.y, R * 0.8, '#ff3347');
        return true;
      });
      circle(hero, heroX, heroY, R, '#f6f1e4');
      ctx.font = '22px system-ui'; ctx.fillText('❤️'.repeat(Math.max(0, lives)), 14, 32);
      onScore(score);
      if (lives <= 0) { onEnd(score); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={ref} className="cxg-field" role="img" aria-label="Tocca a sinistra o a destra per schivare le gocce" onPointerDown={(e) => {
    const box = e.currentTarget.getBoundingClientRect(); lane.current = Math.max(0, Math.min(2, lane.current + (e.clientX - box.left < box.width / 2 ? -1 : 1)));
  }} />;
}

// ── 3 · Memoria combo: guarda la sequenza, ripetila. Insegna i numeri dei colpi. ──
const MOVES = [['1', 'Jab'], ['2', 'Cross'], ['3', 'Gancio sx'], ['4', 'Gancio dx'], ['5', 'Montante sx'], ['6', 'Montante dx']];
function Memory({ onScore, onEnd }) {
  const [seq, setSeq] = useState(() => [Math.floor(Math.random() * 6), Math.floor(Math.random() * 6)]);
  const [lit, setLit] = useState(-1); const [at, setAt] = useState(0); const [mine, setMine] = useState(false);
  useEffect(() => {
    setMine(false); setAt(0); let dead = false; const timers = [];
    const step = Math.max(340, 720 - seq.length * 40);
    seq.forEach((m, i) => { timers.push(setTimeout(() => { if (!dead) { setLit(m); buzz(10); } }, 700 + i * step)); timers.push(setTimeout(() => { if (!dead) setLit(-1); }, 700 + i * step + step * 0.65)); });
    timers.push(setTimeout(() => { if (!dead) setMine(true); }, 700 + seq.length * step));
    return () => { dead = true; timers.forEach(clearTimeout); };
  }, [seq]);
  const press = (m) => {
    if (!mine) return;
    if (m !== seq[at]) { buzz(90); onEnd(seq.length - 2); return; }
    playComboHit({ power: 0.5 }); setLit(m); setTimeout(() => setLit(-1), 140);
    if (at + 1 === seq.length) { onScore(seq.length - 1); setMine(false); setSeq((s) => [...s, Math.floor(Math.random() * 6)]); } else setAt(at + 1);
  };
  return <div className="cxg-field cxg-memory"><AnimeScene scene="vignette" /><p>{mine ? `Tocca a te: colpo ${at + 1} di ${seq.length}` : 'Guarda la combo…'}</p>
    <div>{MOVES.map(([n, name], m) => <button type="button" key={n} className={lit === m ? 'lit' : ''} onPointerDown={() => press(m)}><b>{n}</b><small>{name}</small></button>)}</div></div>;
}

const GAMES = [
  { id: 'timing', title: 'Colpo perfetto', how: 'Tocca quando l’anello combacia col bersaglio.', art: 'pugno', Play: Timing, need: () => null },
  { id: 'dodge', title: 'Schiva l’inchiostro', how: 'Tocca a destra o a sinistra. Prendi le stelle.', art: 'schiva', Play: Dodge, need: (c, done) => (c.best?.dodge != null || done >= 1 ? null : 'Si sblocca con 1 seduta') },
  { id: 'memory', title: 'Memoria combo', how: 'Guarda la sequenza e ripetila: impari i numeri dei colpi.', art: 'guardia', Play: Memory, need: (c) => (Object.keys(c.chests || {}).length ? null : 'Si sblocca con la prima cassa') },
];

export default function ComicArcade({ comic, tickets, done, patch, onClose }) {
  const [game, setGame] = useState(null); const [score, setScore] = useState(0); const [over, setOver] = useState(null);
  const start = (g) => { if (tickets < 1) return; patch((c) => ({ spent: (Number(c.spent) || 0) + 1 })); setScore(0); setOver(null); setGame({ ...g, run: Date.now() }); };
  const end = (final) => {
    const record = final > (comic.best?.[game.id] || 0);
    if (record) { patch((c) => ({ best: { ...c.best, [game.id]: final } })); playEpicDing(); }
    setTimeout(() => setOver({ final, record }), 250);
  };
  return <Sheet className="cxg" label="Sala giochi">
    <button type="button" className="cx-x" onClick={() => (game ? setGame(null) : onClose())} aria-label={game ? 'Torna ai giochi' : 'Chiudi la sala giochi'}><X size={22} /></button>
    {!game ? <div className="cxg-list">
      <h2>Sala giochi</h2><p>🎟 <b>{tickets}</b> {tickets === 1 ? 'gettone' : 'gettoni'}. Ogni seduta fatta ne vale uno, la cassa della settimana tre.</p>
      <span className="an-box banner"><AnimeScene bg scene="doom-trono" episode={{ kicker: 'EPISODIO SPECIALE · DICEMBRE', title: 'Il Tiranno di Ferro', stay: true }} /></span>
      {GAMES.map((g, i) => { const locked = g.need(comic, done); return <motion.button type="button" key={g.id} disabled={Boolean(locked) || tickets < 1} className={locked ? 'locked' : ''} onClick={() => start(g)} initial={{ opacity: 0, x: i % 2 ? 80 : -80, rotate: i % 2 ? 3 : -3 }} animate={{ opacity: 1, x: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 240, damping: 19, delay: i * 0.1 }} whileTap={{ scale: 0.95 }}>
        <img src={`/fumetto/${g.art}.webp`} alt="" /><span><b>{g.title}</b><small>{locked || g.how}</small><em>{locked ? <Lock size={15} /> : comic.best?.[g.id] != null ? `Record ${comic.best[g.id]}` : 'Nuovo!'}</em></span></motion.button>; })}
      {tickets < 1 && <p className="cxg-empty">Gettoni finiti. La prossima seduta te ne dà uno.</p>}
    </div> : <div className="cxg-play"><div className="cxg-top"><b>{game.title}</b><span>{score}</span></div>
      <game.Play key={game.run} onScore={setScore} onEnd={end} />
      {over && <motion.div className="cxg-over" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><AnimeScene bg scene={over.record ? 'alba' : 'doom-tempesta'} />{over.record && <Confetti n={30} />}
        <motion.b className="cx-bam" initial={{ scale: 2.6, rotate: -20 }} animate={{ scale: 1, rotate: -5 }} transition={{ type: 'spring', stiffness: 380, damping: 15 }}>{over.final}</motion.b>
        <p onClick={() => over.record && fireEgg('record')}>{over.record ? 'Nuovo record!' : `Il tuo record: ${comic.best?.[game.id] || 0}`}</p>
        <button type="button" className="cx-go" disabled={tickets < 1} onClick={() => start(game)}>{tickets < 1 ? 'Gettoni finiti' : `Ancora · 🎟 ${tickets}`}</button>
        <button type="button" className="cxg-back" onClick={() => setGame(null)}>Torna ai giochi</button></motion.div>}
    </div>}
  </Sheet>;
}
