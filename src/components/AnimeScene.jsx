import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BREATHING_PROTOCOLS } from '../../lib/breathingProtocols.js';
import { motionAllowed } from '../utils/motion';
import '../styles/anime.css';

// Scene animate «anime»: sfondi vivi fatti solo di CSS e SVG. Si scelgono con scene="…".
// Senza `bg` la scena è un velo sopra un disegno che c'è già; con `bg` dipinge anche cielo e sagome.
const ORO = '#F5B83D'; const SMERALDO = '#2EC4A0'; const VIOLA = '#9B7BFF'; const CORALLO = '#FF7A6B';
const AZZURRO = '#4DA8FF'; const ROSA = '#FF8FC7'; const MENTA = '#7BE0AD';

// Particelle con posizioni da una formula (niente Math.random: il disegno non cambia a ogni render).
const bits = (n, kind, { size = [4, 8], time = [5, 3], colors } = {}) => Array.from({ length: n }, (_, i) => <i key={kind + i} className={`an-p ${kind}`} style={{
  '--x': `${(i * 37 + 9) % 100}%`, '--y': `${(i * 53 + 7) % 100}%`, '--s': `${size[0] + ((i * 7) % size[1])}px`,
  '--t': `${(time[0] + (((i * 13) % 10) / 10) * time[1]).toFixed(1)}s`, '--w': `${(-i * 1.37).toFixed(2)}s`, '--dx': `${((i * 29) % 60) - 30}px`,
  ...(colors && { '--c': colors[i % colors.length] }) }} />);

// Sagome che scorrono: il disegno è ripetuto due volte, così il giro riparte senza salto.
const HILLS = 'M0 80V52L12 30l10 16 14-32 16 30 12-18 14 26 10-12 12 12V80Z';
const CITY = 'M0 80V50h6V34h8v16h5V20h9v30h4V40h7V26h6v24h5V44h8V16h7v28h6V38h9v12h5V28h8v22h7V80Z';
const Sil = ({ d, far }) => <svg className={`an-mid ${far ? 'far' : ''}`} viewBox="0 0 200 80" preserveAspectRatio="none"><path d={d} /><path d={d} transform="translate(100)" /></svg>;
const Waves = () => ['w1', 'w2', 'w3'].map((w) => <svg key={w} className={`an-wave ${w}`} viewBox="0 0 200 40" preserveAspectRatio="none"><path d="M0 18q12.5-16 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0V40H0Z" /></svg>);
const Bolt = ({ x, t, w }) => <svg className="an-bolt" style={{ '--x': x, '--t': t, '--w': w }} viewBox="0 0 40 100" preserveAspectRatio="none"><path d="M22 0 12 38h9L8 100l22-52h-9L30 0Z" /></svg>;
const Rings = ({ colors }) => colors.map((c, i) => <i key={c} className="an-ring" style={{ '--c': c, '--w': `${-i}s` }} />);

// Il Tiranno di Ferro: mantello verde e maschera di metallo. Forme nostre, nessun marchio.
const Tyrant = ({ ghost }) => <svg className={`an-doom-fig ${ghost ? 'ghost' : ''}`} viewBox="0 0 120 140">
  <path className="cape" d="M38 52C10 70 4 108 0 140h70Z" /><path className="cape c2" d="M82 52c30 16 36 52 38 88H52Z" />
  <path className="hood" d="M60 6C36 6 28 28 30 52l6 14h48l6-14C92 28 84 6 60 6Z" />
  <path className="mask" d="M44 30q16-9 32 0l2 20-10 19H52L42 50Z" /><path className="shade" d="M60 26l3 22-3 6v15h8l10-19-2-20q-8-4-16-4Z" />
  <path className="slit" d="M46 37h12v6H46ZM62 37h12v6H62Z" /><path className="glow" d="M48 39h8v2h-8ZM64 39h8v2h-8Z" />
  <path className="grille" d="M52 56h16v6H52ZM56 56v6M60 56v6M64 56v6" /><path className="rivet" d="M46 32h2v2h-2ZM72 32h2v2h-2ZM51 64h2v2h-2ZM67 64h2v2h-2Z" />
  <path className="body" d="M30 70q30-12 60 0l10 70H20Z" /><path className="clasp" d="M34 70h8v8h-8ZM78 70h8v8h-8ZM42 73h36v2H42Z" />
</svg>;

const SCENES = {
  alba: (bg) => <>{bg && <Sil d={HILLS} far />}<i className="an-rays" /><i className="an-sun" />{bits(3, 'side cloud', { size: [30, 26], time: [24, 14] })}{bg && <Sil d={HILLS} />}</>,
  pioggia: (bg) => <>{bg && <Sil d={CITY} far />}<i className="an-glare" style={{ '--t': '7s' }} /><Bolt x="64%" t="7s" />{bits(12, 'rain', { size: [5, 5], time: [0.7, 0.5] })}</>,
  braci: (bg) => <>{bg && <Sil d={HILLS} />}<i className="an-heat" />{bits(12, 'up ember', { time: [4, 4], colors: [ORO, CORALLO, '#fff2c2'] })}</>,
  ciliegi: (bg) => <>{bg && <><Sil d={HILLS} far /><Sil d={HILLS} /></>}{bits(11, 'sway petal', { size: [7, 7], time: [6, 5], colors: [ROSA, '#ffd9ea'] })}</>,
  foglie: (bg) => <>{bg && <><Sil d={HILLS} far /><Sil d={HILLS} /></>}{bits(10, 'side leaf', { size: [7, 7], time: [3.4, 3], colors: [MENTA, ORO, SMERALDO] })}</>,
  velocita: () => <><i className="an-lines" />{bits(7, 'side streak', { size: [2, 3], time: [0.6, 0.7] })}</>,
  aura: () => <><Rings colors={[VIOLA, AZZURRO, ROSA]} />{bits(9, 'up flame', { size: [5, 6], time: [2.2, 2], colors: [VIOLA, AZZURRO, ROSA] })}</>,
  vignette: () => <><i className="an-dots" />{[CORALLO, ORO, AZZURRO, VIOLA].map((c, k) => <i key={c} className="an-cell" style={{ '--k': k, '--c': c }} />)}</>,
  puntini: () => <><i className="an-dots" /><i className="an-band" style={{ '--c': AZZURRO }} /><i className="an-band" style={{ '--c': ROSA, '--w': '-3s' }} /></>,
  citta: (bg) => <>{bits(10, 'dot star', { size: [2, 3], time: [1.4, 2] })}{bg && <><i className="an-moon" /><Sil d={CITY} far /><Sil d={CITY} /></>}{bits(5, 'up ember', { time: [6, 4], colors: [AZZURRO, VIOLA] })}</>,
  onda: () => <>{bits(6, 'up ember', { size: [3, 4], time: [3, 3] })}<Waves /></>,
  stelle: (bg) => <>{bits(12, 'dot star', { size: [2, 3], time: [1.2, 2.4] })}{bits(2, 'side comet')}{bg && <Sil d={HILLS} />}</>,
  duello: () => <><span className="an-half" style={{ '--c': CORALLO }}><i /></span><span className="an-half b" style={{ '--c': AZZURRO }}><i /></span><i className="an-slash" /></>,
  'doom-trono': () => <><i className="an-rays" /><Tyrant />{bits(9, 'up ember', { time: [4, 3], colors: [MENTA, SMERALDO] })}<b className="an-doom-word">DOOM!</b></>,
  'doom-tempesta': () => <><Tyrant ghost /><i className="an-glare" style={{ '--t': '5s' }} /><Bolt x="16%" t="5s" /><Bolt x="72%" t="7s" w="-2s" />
    <svg className="an-castle" viewBox="0 0 100 80" preserveAspectRatio="none"><path d="M0 80V62l14-6 8 4 10-14h4V30h3v-6h2v6h3v10h6V22h3v-8h2v8h3v24h6V36h3v-6h2v6h3v14l10 6 12-4 6 4V80Z" /></svg>
    {bits(10, 'rain', { size: [5, 5], time: [0.8, 0.6] })}</>,
  colpo: () => null, // solo lampo e raggi, una volta
};
export const SCENE_NAMES = [...Object.keys(SCENES), 'respiro'];

// Ogni capitolo del fumetto e ogni disegno ha la sua scena.
export const CHAPTER_SCENES = ['citta', 'pioggia', 'foglie', 'velocita', 'duello', 'respiro', 'braci', 'alba'];
const ART_SCENES = { scalata: 'alba', medita: 'ciliegi', affondo: 'braci', pugno: 'velocita', fasce: 'puntini', tiro: 'foglie', forza: 'aura', calcio: 'foglie',
  mma: 'duello', riposo: 'stelle', guardia: 'ciliegi', raffica: 'velocita', ginocchiata: 'pioggia', schiva: 'onda', esulta: 'alba', cassa: 'vignette', cibo: 'puntini' };
export const sceneOfArt = (src = '') => ART_SCENES[src.match(/(\w+)\.webp$/)?.[1]] || 'aura';

// Fuori dallo schermo le scene si fermano: sull'iPhone lavorano solo quelle che si vedono.
function useOnScreen(ref) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return undefined;
    const watch = new IntersectionObserver(([entry]) => setOn(entry.isIntersecting));
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [ref]);
  return on;
}

// Hit-stop: un attimo tutto fermo, poi la «camera» (il riquadro che contiene la scena) trema.
function useHit(ref, hit, atMount = false) {
  const last = useRef(atMount ? null : hit);
  useEffect(() => {
    if (last.current === hit) return undefined;
    last.current = hit;
    const el = ref.current;
    if (!hit || !el || !motionAllowed()) return undefined;
    el.classList.add('an-stop');
    const t = setTimeout(() => {
      el.classList.remove('an-stop');
      el.parentElement?.animate?.([0, -7, 6, -4, 3, 0].map((x, i) => ({ transform: `translate3d(${x}px,${i % 2 ? 3 : -2}px,0)` })), { duration: 260 });
    }, 80);
    return () => { clearTimeout(t); el.classList.remove('an-stop'); };
  }, [hit, ref]);
}
const Boom = ({ id }) => <React.Fragment key={id}><i className="an-burst" /><i className="an-flash" /></React.Fragment>;

export default function AnimeScene({ scene = 'aura', bg = false, art, hit = 0, episode, className = '' }) {
  const ref = useRef(null);
  const on = useOnScreen(ref);
  const once = scene === 'colpo';
  useHit(ref, once ? 1 : hit, once);
  const title = episode && <span className={`an-ep ${episode.stay ? 'stay' : ''}`}><i className="an-ep-wipe" /><b className="an-ep-k">{episode.kicker}</b><b className="an-ep-t">{episode.title}</b></span>;
  if (scene === 'respiro') return <BreathScene quiet strike bg={bg} className={className}>{title}</BreathScene>;
  return <span ref={ref} className={`an an-${scene} ${bg ? 'an-bg' : ''} ${on ? '' : 'an-off'} ${className}`} aria-hidden="true">
    {bg && <i className="an-sky" />}{art && <i className="an-art" style={{ '--art': `url(${art})` }} />}
    {(SCENES[scene] || SCENES.aura)(bg)}
    {(once || hit > 0) && <Boom id={hit} />}
    {title}
  </span>;
}

// ── Il respiro prima del colpo ──
// Stessa regola della guida del Coach (classifyBreathPhase in pages/Coach.jsx): l'etichetta della fase
// dice se l'aura si gonfia («inspira», «carica»), si sgonfia («espira», «sbuffo») o resta ferma.
export const breathKind = (label = '') => {
  const l = label.toLowerCase();
  if (/inspira|respira veloce|carica/.test(l)) return 'in';
  return /espira|sbuffo/.test(l) ? 'out' : 'hold';
};
const WORD = { in: 'DENTRO', hold: 'TIENI', out: 'FUORI' };
const DUST = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2 + 0.3; const r = 30 + ((i * 7) % 16);
  return <i key={i} className="an-br-d" style={{ '--dx': `${(Math.cos(a) * r).toFixed(1)}vmin`, '--dy': `${(Math.sin(a) * r * 0.7).toFixed(1)}vmin`, '--s': `${6 + ((i * 5) % 7)}px`, '--c': [MENTA, ORO, '#ffffff', SMERALDO][i % 4] }} />;
});

// Due modi: «guidata» (phase + sec arrivano da chi ha già il suo orologio, es. MmaGuided)
// oppure da sola, seguendo le fasi di un protocollo di lib/breathingProtocols.js.
export function BreathScene({ protocol = 'coherence', phase, sec, label, count, strike = false, bg = false, quiet = false, live = false, className = '', children }) {
  const ref = useRef(null);
  const on = useOnScreen(ref);
  const guided = phase != null;
  const phases = useMemo(() => (BREATHING_PROTOCOLS.find((p) => p.id === protocol)?.phases || []).filter((p) => p.sec > 0), [protocol]);
  const [auto, setAuto] = useState({ i: 0, left: phases[0]?.sec || 0, cycle: 0 });
  useEffect(() => {
    if (guided || !on || !phases.length) return undefined;
    const total = phases.reduce((sum, p) => sum + p.sec, 0); const t0 = Date.now();
    const tick = () => {
      const t = (Date.now() - t0) / 1000; let rest = t % total; let i = 0;
      while (rest >= phases[i].sec) { rest -= phases[i].sec; i += 1; }
      const left = Math.ceil(phases[i].sec - rest); const cycle = Math.floor(t / total);
      setAuto((p) => (p.i === i && p.left === left && p.cycle === cycle ? p : { i, left, cycle }));
    };
    const loop = setInterval(tick, 250);
    return () => clearInterval(loop);
  }, [guided, on, phases]);
  // il primo fotogramma parte sgonfio: così anche il primo inspiro si vede crescere
  const [armed, setArmed] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setArmed(true)); return () => cancelAnimationFrame(id); }, []);

  const kind = guided ? phase : breathKind(phases[auto.i]?.label);
  const full = useRef(false); // nel trattenuto l'aura resta com'era
  if (kind === 'in') full.current = true; else if (kind === 'out') full.current = false;
  const boom = guided ? Number(strike) || 0 : strike ? auto.cycle : 0; // da sola: il colpo parte alla fine di ogni giro
  useHit(ref, boom);
  return <span ref={ref} className={`an an-breath is-${kind} ${armed && full.current ? 'full' : ''} ${bg ? 'an-bg' : ''} ${on ? '' : 'an-off'} ${className}`}
    style={{ '--sec': `${guided ? sec ?? 5 : phases[auto.i]?.sec || 5}s` }} aria-hidden={quiet || undefined} aria-live={live ? 'polite' : undefined}>
    {bg && <><i className="an-sky" /><Waves /></>}
    <i className="an-vig" /><i className="an-lines" />{DUST}
    <span className="an-br-aura"><i /><i className="r2" /><i className="r3" /><i className="hold" /></span><i className="an-br-heart" />
    {!quiet && <b className="an-br-word">{guided ? label ?? WORD[kind] : WORD[kind]}{(guided ? count : auto.left) != null && <small>{guided ? count : auto.left}</small>}</b>}
    {boom > 0 && <Boom id={boom} />}{children}
  </span>;
}
