// Il percorso dei segreti (21/10/2026, "i segreti me li insegna e verifica? … portiamo al prossimo livello").
// Insegna → verifica → promuovi:
//  1. il coach spiega UN segreto (masterSecret in lib/mmaComboJudge.js), uno alla volta come un maestro;
//  2. nelle ripetizioni dopo guarda lo STESSO colpo: se l'errore sparisce in 2 delle 3 prove
//     il segreto è applicato e resta imparato; altrimenti ripete la correzione corta e lo rispiega più avanti;
//  3. i segreti imparati fanno salire di grado, e ogni grado sblocca una mossa segreta
//     (una tecnica che il coach sa giudicare) con il suo segreto e la combo per allenarla.
// Logica pura e testabile; sul telefono si salvano i segreti imparati e la prova di postura in corso (loadPath/savePath).

import { EXPECT, measured, strikeIdFor } from './mmaComboJudge.js';

// con il prefisso shadow_monarch_ entra nel backup automatico (App.jsx): cambiando telefono non si perde il grado
export const PATH_KEY = 'shadow_monarch_mma_secret_path_v1';
export const CHECK_REPS = 3; // prove per verificare un segreto
export const NEED_OK = 2;    // prove senza l'errore per dirlo applicato

// Short, observable cues for the camera. A single focus stays on screen between attempts.
export const CAMERA_CUES = {
  rotate: 'Ripeti lentamente il movimento di spalle. Tieni entrambe le caviglie nell’inquadratura laterale.',
  extend: 'Allunga il braccio con controllo. Lascia il gomito morbido e visibile di profilo.',
  elbow: 'Controlla la posizione del gomito rispetto al polso, poi torna alla posizione iniziale.',
  guard: 'Mantieni la mano libera vicino al viso e visibile alla camera.',
  return: 'Dopo il movimento riporta la mano alla posizione iniziale, con una breve pausa.',
};

export const ARM_FOCUS_NAMES = { leadArm: 'Braccio avanti', rearArm: 'Braccio dietro' };
const armFocusId = g => g?.limb === 'arm' && ['lead', 'rear'].includes(g.side) ? g.side + 'Arm' : null;

export const RANKS = [
  { min: 0, name: 'Prime armi' },
  { min: 2, name: 'Allievo' },
  { min: 4, name: 'Combattente' },
  { min: 7, name: 'Agonista' },
  { min: 10, name: 'Campione' },
];

// Una mossa segreta per grado: solo colpi che il giudice riconosce, ognuno con una combo della libreria
export const SECRET_MOVES = [
  { id: 'bodyHook', combo: '3b-3', at: 2, text: 'Il gancio al fegato: scendi piegando le ginocchia verso il lato del colpo, gomito vicino al fianco, e il pugno entra sotto il suo gomito. Poi risali col gancio alla testa: per proteggere il fegato abbassa la guardia, e la testa resta aperta.' },
  { id: 'teep', combo: 'teep-1-2', at: 4, text: 'Il teep è il jab delle gambe: prima sale il ginocchio, poi spingi con la pianta del piede nella pancia, anca in avanti. Ferma chi avanza e ti dà la distanza giusta per l’1-2.' },
  { id: 'switchKick', combo: 'sw-2', at: 7, text: 'Lo switch kick nasce da un passo piccolo e veloce: il piede avanti torna indietro e l’anca gira subito, carica come una molla. Il diretto dopo arriva mentre lui pensa ancora alla tua gamba.' },
  { id: 'headKick', combo: '1-2-hk', at: 10, text: 'Il calcio alto si nasconde dietro i pugni: l’1-2 chiude la sua guardia al centro, il calcio arriva dal lato dove la mano non c’è più. Parte come il calcio al corpo: la differenza la fa l’anca che sale.' },
];

export const emptyPath = () => ({ learned: {}, pending: null });

export const learnedCount = (path) => Object.keys(path?.learned || {}).length;

export function rankOf(path) {
  const n = learnedCount(path);
  let i = 0;
  RANKS.forEach((r, k) => { if (n >= r.min) i = k; });
  return { ...RANKS[i], index: i, learned: n, next: RANKS[i + 1] || null };
}

export const unlockedMoves = (path) => SECRET_MOVES.filter((m) => learnedCount(path) >= m.at);

// Un segreto appena spiegato: da ora si verifica (uno alla volta)
export function startSecret(path, secret) {
  if (!secret || path.pending) return path;
  return { ...path, pending: { key: secret.key, id: secret.id, issue: secret.issue, cue: secret.cue || '', tries: 0, ok: 0 } };
}

// Una ripetizione finita: il segreto in prova è stato applicato?
// Conta solo se il colpo del segreto c'è ed è stato visto (se manca, quella prova non vale).
export function checkRep(path, result, now = Date.now()) {
  const p = path?.pending;
  if (!p) return { path, event: null };
  const matching = (result?.moves || []).filter(m => m.gesture && m.status !== 'guided' &&
    (Object.hasOwn(ARM_FOCUS_NAMES, p.id) ? armFocusId(m.gesture) === p.id : m.id === p.id));
  const usable = matching.filter(m => measured(p.issue, m) &&
    (!CAMERA_CUES[p.issue] || (Object.hasOwn(ARM_FOCUS_NAMES, p.id)
      ? !['unclear', 'drop'].includes(m.gesture.kind)
      : !m.issues.some(i => i.key === 'side' || i.key === 'kind') &&
        (m.gesture.limb !== 'arm' || strikeIdFor(m.gesture) === p.id))));
  if (!usable.length) return { path, event: null, trial: matching.length ? 'unreadable' : 'other' };
  // A repeated movement gives one trial per combo. A measured error takes priority.
  const failed = usable.find(m => m.issues.some(it => it.key === p.issue));
  const still = Boolean(failed);
  const g = (failed || usable[0]).gesture;
  const reading = cameraReading(p.issue, g);
  const trial = still ? 'repeat' : 'ok';
  const next = { ...p, tries: p.tries + 1, ok: p.ok + (still ? 0 : 1) };
  if (next.ok >= NEED_OK) {
    const after = { learned: { ...path.learned, [p.key]: now }, pending: null };
    const unlocked = SECRET_MOVES.filter((m) => learnedCount(after) >= m.at && learnedCount(path) < m.at);
    const promoted = rankOf(after).index > rankOf(path).index ? rankOf(after) : null;
    return { path: after, trial, reading, event: { type: 'applied', key: p.key, id: p.id, promoted, unlocked } };
  }
  if (next.tries >= CHECK_REPS) return { path: { ...path, pending: null }, trial, reading, event: { type: 'retry', key: p.key, id: p.id, cue: p.cue } };
  return { path: { ...path, pending: next }, trial, reading, event: null };
}

// Segreti da non spiegare adesso: già imparati o già in prova
export const skipKeys = (path) => [...Object.keys(path?.learned || {}), ...(path?.pending ? [path.pending.key] : [])];

// Older backups contain only learned keys. Resume an unfinished camera drill if its counters are valid.
function resumable(p) {
  return p && Object.hasOwn(CAMERA_CUES, p.issue) && p.key === p.issue && (Object.hasOwn(EXPECT, p.id) || (p.issue === 'guard' && Object.hasOwn(ARM_FOCUS_NAMES, p.id)))
    && typeof p.cue === 'string' && Number.isInteger(p.tries) && p.tries >= 0 && p.tries < CHECK_REPS
    && Number.isInteger(p.ok) && p.ok >= 0 && p.ok < NEED_OK && p.ok <= p.tries;
}

export function loadPath(storage = globalThis.localStorage) {
  try {
    const data = JSON.parse(storage?.getItem(PATH_KEY) || '{}');
    const learned = data?.learned && typeof data.learned === 'object' ? data.learned : {};
    return { learned, pending: resumable(data?.pending) && !Object.hasOwn(learned, data.pending.key) ? data.pending : null };
  } catch { return emptyPath(); }
}

export function savePath(path, storage = globalThis.localStorage) {
  try {
    const learned = { ...loadPath(storage).learned, ...path.learned };
    const data = { learned };
    if (resumable(path.pending) && !Object.hasOwn(learned, path.pending.key)) data.pending = path.pending;
    storage?.setItem(PATH_KEY, JSON.stringify(data));
  } catch { /* storage unavailable */ }
}

// Studio sees individual movements. Offer only feedback that can be checked on that movement.
function cameraReading(key, g) {
  const percent = value => Math.round(value * 100) + '%';
  switch (key) {
    case 'rotate': return 'Spalle ≈ ' + Math.round(g.rotation) + '°';
    case 'guard': return g.guardDip ? 'Polso sotto le spalle in '+g.guardDip.count+' fotogrammi' : 'Mano libera alta nel ' + percent(g.guardRatio) + ' dei fotogrammi leggibili';
    case 'extend': return g.reachRatio != null ? 'Ampiezza rispetto al tuo esempio ' + percent(g.reachRatio) : 'Distensione 2D ' + percent(g.maxExt);
    case 'return': return 'Rientro in ' + Math.round(g.returnMs) + ' ms';
    case 'elbow': return 'Dislivello gomito-polso ' + percent(g.peakElbowGap) + ' del busto';
    default: return null;
  }
}

export function studioCameraTrial(path, id, gesture, issues) {
  if (gesture?.limb !== 'arm' || gesture.reason === 'gap' || ['drop', 'unclear'].includes(gesture.kind)) return { path, trial: 'unreadable' };
  const focusId = id || armFocusId(gesture);
  if (!Object.hasOwn(EXPECT, focusId) && !Object.hasOwn(ARM_FOCUS_NAMES, focusId)) return { path, trial: 'unreadable' };
  const mv = { id: focusId, gesture, issues };
  if (path.pending) {
    if (!CAMERA_CUES[path.pending.issue] || path.pending.issue === 'return') return { path, trial: 'combo' };
    return checkRep(path, { moves: [mv] });
  }
  const kind = EXPECT[id]?.kind;
  const available = ['guard'];
  if (kind === 'straight') available.push('extend');
  if (kind === 'hook') available.push('elbow');
  if (EXPECT[id]?.side === 'rear') available.push('rotate');
  const keys = [...issues.map(i => i.key), ...available];
  const key = keys.find(k => available.includes(k) && !Object.hasOwn(path.learned, k) && measured(k, mv));
  if (!key) return { path };
  return { path: startSecret(path, { key, issue: key, id: focusId, cue: CAMERA_CUES[key] }), trial: 'start' };
}
