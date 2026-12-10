// Gli easter egg a tutto schermo. Si monta UNA volta sola: ascolta i gesti dell'utente
// (mai niente all'avvio) e mostra una scena alla volta sopra a tutto.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EGGS, EGG_EVENT, EGG_FOUND_EVENT, EGG_SEQ_EVENT, LAYERS, createGate, fireEgg, markFound, matchCode, matchFingers, matchHold, matchShake, matchTap, matchWord, readFound, sfxOf } from './eggs.js';
import '../styles/eggs.css';

export { fireEgg };

// D, O, O, M scritti con segni da runa disegnati a mano (nessun font speciale).
const RUNE = ['M4 2v36M28 2v36M4 2l24 36M28 2L4 38', 'M16 2l12 14L4 38M16 2L4 16l24 22', 'M16 2l12 14L4 38M16 2L4 16l24 22', 'M4 38V2l24 16M28 38V2L4 18'];
const PANELS = ['pugno', 'affondo', 'scalata'];

function Layer({ name }) {
  const bits = Array.from({ length: LAYERS[name] }, (_, i) => ({ '--i': i, '--x': (i * 37 + 11) % 100, '--d': ((i * 53 + 7) % 100) / 100 }));
  return <i className={`egg-l egg-l-${name}`}>
    {name === 'rune' ? bits.map((style, i) => <svg key={i} viewBox="0 0 32 40" style={style}><path d={RUNE[i]} /></svg>)
      : bits.map((style, i) => <s key={i} style={style}>{name === 'pannelli' && <img src={`/fumetto/${PANELS[i]}.webp`} alt="" />}</s>)}
  </i>;
}

export function EggScene({ egg, isNew, total, onClose }) {
  const ref = useRef(null);
  const { scene } = egg, sfx = sfxOf(egg), n = EGGS.indexOf(egg) + 1;
  useEffect(() => {
    const before = document.activeElement, overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // lo scroll resta fermo solo finché la scena è aperta
    ref.current?.focus();
    const timer = setTimeout(onClose, 3800);
    return () => { clearTimeout(timer); document.body.style.overflow = overflow; before?.focus?.({ preventScroll: true }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(<div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Easter egg ${n} di 50: ${egg.title}`}
    className={`egg egg-bg-${scene.bg}${scene.shake ? ' egg-shake' : ''}`} style={{ '--c': scene.tint, '--c2': scene.tint2 || scene.tint }} onClick={onClose}>
    <div className="egg-stage" aria-hidden="true">
      {scene.layers.map((name) => <Layer key={name} name={name} />)}
      {scene.art && <img className={`egg-art${scene.tone ? ` egg-tone-${scene.tone}` : ''}`} src={`/fumetto/${scene.art}.webp`} alt="" />}
      <b className="egg-sfx" style={{ fontSize: `calc(var(--u) * ${Math.min(20, 72 / Math.max(...sfx.split(' ').map((w) => w.length))).toFixed(1)})` }}>{sfx}</b>
    </div>
    <p className="egg-title"><small>EASTER EGG {n}/50{isNew ? ` · NUOVO! ${total}/50` : ''}</small>{egg.title}{scene.line && <em>{scene.line}</em>}</p>
    <button type="button" className="egg-x">Tocca per chiudere</button>
  </div>, document.body);
}

// Scossa del telefono: su iPhone il permesso va chiesto dentro un tocco (pulsante in Segreti).
let shaking = false;
export async function enableShake() {
  if (shaking || typeof DeviceMotionEvent === 'undefined') return shaking;
  if (DeviceMotionEvent.requestPermission && (await DeviceMotionEvent.requestPermission().catch(() => 'denied')) !== 'granted') return false;
  let hits = 0, last = 0;
  window.addEventListener('devicemotion', (e) => {
    const a = e.acceleration, now = Date.now();
    if (!a || document.hidden || Math.hypot(a.x || 0, a.y || 0, a.z || 0) < 18 || now - last < 120) return;
    hits = now - last < 900 ? hits + 1 : 1; last = now;
    if (hits >= 4) { hits = 0; fireEgg(matchShake({ found: readFound() })); }
  }, { passive: true });
  return (shaking = true);
}

export default function EasterEggs() {
  const [open, setOpen] = useState(null);
  const live = useRef(null), gate = useRef(null), openedAt = useRef(0);
  live.current = open;
  if (!gate.current) gate.current = createGate();
  const close = () => { if (Date.now() - openedAt.current > 350) setOpen(null); }; // il tocco che l'ha aperta non la richiude

  useEffect(() => {
    const show = (id, replay) => {
      const egg = EGGS.find((e) => e.id === id);
      if (!egg || live.current || document.hidden || !gate.current(Date.now(), replay)) return;
      const { found, isNew } = markFound(id);
      openedAt.current = Date.now();
      live.current = egg; // subito, così due gesti insieme non ne aprono due
      setOpen({ egg, isNew, total: found.length });
      if (isNew) window.dispatchEvent(new Event(EGG_FOUND_EVENT));
    };
    const spot = (e) => e.target?.closest?.('[data-egg]');
    const ctx = (el) => ({ n: Number(el?.dataset.eggN) || 0, now: new Date(), found: readFound() });
    let taps = {}, tapT, holdT, seqT, wordT, start = null, seq = '', skipClick = false;

    const push = (dir) => {
      seq += dir;
      window.dispatchEvent(new CustomEvent(EGG_SEQ_EVENT, { detail: seq }));
      clearTimeout(seqT);
      seqT = setTimeout(() => { const id = matchCode(seq, ctx()); seq = ''; window.dispatchEvent(new CustomEvent(EGG_SEQ_EVENT, { detail: '' })); show(id); }, 900);
    };
    const onClick = (e) => {
      const el = spot(e);
      if (skipClick) { skipClick = false; return; } // era la fine di una pressione lunga o di una strisciata
      if (!el || live.current) return;
      const key = el.dataset.egg;
      taps = { key, el, n: taps.key === key ? taps.n + 1 : 1 };
      clearTimeout(tapT);
      tapT = setTimeout(() => { const { key: k, n, el: at } = taps; taps = {}; show(matchTap(k, n, ctx(at))); }, 700);
    };
    const onDown = (e) => {
      const el = spot(e);
      clearTimeout(holdT); skipClick = false; start = null;
      if (!el || live.current) return;
      start = { x: e.clientX, y: e.clientY, pad: el.hasAttribute('data-egg-pad') };
      holdT = setTimeout(() => { start = null; skipClick = true; show(matchHold(el.dataset.egg, ctx(el))); }, 1100);
    };
    const onMove = (e) => { if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) clearTimeout(holdT); };
    const onUp = (e) => {
      clearTimeout(holdT);
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y, pad = start.pad;
      start = null;
      if (!pad || Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
      skipClick = true;
      push(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
    };
    const onCancel = () => { clearTimeout(holdT); start = null; };
    const onTouch = (e) => { if (e.touches.length === 3 && e.target?.closest?.('[data-egg-pad]')) { clearTimeout(holdT); start = null; show(matchFingers(3, ctx())); } };
    const onInput = (e) => {
      const t = e.target;
      if (!t || t.type === 'password' || typeof t.value !== 'string') return; // le password non si guardano mai
      clearTimeout(wordT);
      wordT = setTimeout(() => show(matchWord(t.value, ctx())), 700);
    };
    const onKey = (e) => {
      if (e.key === 'Escape' && live.current) return setOpen(null);
      const dir = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R' }[e.key];
      if (dir && e.target?.hasAttribute?.('data-egg-pad')) { e.preventDefault(); push(dir); }
    };
    const onFire = (e) => show(e.detail?.id, e.detail?.replay);

    const on = [[document, 'click', onClick], [document, 'pointerdown', onDown], [document, 'pointermove', onMove], [document, 'pointerup', onUp], [document, 'pointercancel', onCancel],
      [document, 'touchstart', onTouch], [document, 'input', onInput], [document, 'keydown', onKey], [window, EGG_EVENT, onFire]];
    on.forEach(([t, name, fn]) => t.addEventListener(name, fn, { passive: name !== 'keydown' }));
    // Dove il permesso non serve (Android, computer) la scossa si ascolta subito: resta un gesto dell'utente.
    if (typeof DeviceMotionEvent !== 'undefined' && !DeviceMotionEvent.requestPermission) enableShake();
    return () => { on.forEach(([t, name, fn]) => t.removeEventListener(name, fn)); [tapT, holdT, seqT, wordT].forEach(clearTimeout); };
  }, []);

  return open ? <EggScene key={open.egg.id} {...open} onClose={close} /> : null;
}
