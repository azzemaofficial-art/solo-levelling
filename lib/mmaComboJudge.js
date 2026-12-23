// ─────────────────────────────────────────────────────────────────────────────
// Giudice delle combo MMA dalla camera (MediaPipe Pose, coordinate 3D stimate in
// metri — "world landmarks" — più le 2D per la visibilità).
//
// 1. calibrate(): la tua guardia di riferimento (busto, braccia, spalle, testa, piedi)
//    → tutte le misure diventano relative al TUO corpo.
// 2. push(frame): segmenta ogni gesto (arto che lascia la guardia e ci torna) e lo
//    classifica: diretto, gancio, montante, al corpo, gomito, ginocchiata, teep,
//    calci basso/corpo/testa, switch kick, check, schivata, rotolamento, parata,
//    finta, cambio di livello, clinch. Braccia (lib/mmaStrikes.js) e gambe
//    (lib/mmaLegs.js, dal 21/10) si leggono solo in 2D: il 3D del telefono le inventava.
// 3. judgeRep(expected): allinea i gesti visti con la combo scelta e valuta ogni colpo
//    (guardia dell'altra mano, distensione, ritorno, rotazione, gomito, equilibrio).
//
// Limiti onesti: una camera sola → profondità stimata (errori di qualche cm), niente
// potenza né impatto. Soglie da tarare su persone reali (vedi THRESH).
// ─────────────────────────────────────────────────────────────────────────────

import { TORSO_CM } from './mmaMetrics.js';
import { buildModel, classify } from './mmaTemplates.js';
import { createStrikeEngine, unflip } from './mmaStrikes.js';
import { createHookTracker, loweredAfterHook, sameProfilePass } from './mmaHook.js';
import { createLegEngine } from './mmaLegs.js';
import { ARM_FEATURES, hasFeatures } from './mmaArmFeatures.js';
import { kindProbs } from './mmaPunchModel.js';

// Indici MediaPipe
const NOSE = 0;
const J = {
  L: { sh: 11, el: 13, wr: 15, hip: 23, knee: 25, ank: 27 },
  R: { sh: 12, el: 14, wr: 16, hip: 24, knee: 26, ank: 28 },
};

export const THRESH = {
  guardSlack: 0.2,      // polso-naso: entro la TUA guardia calibrata + 0,2 busto = in guardia
  activeSlack: 0.25,    // oltre la tua guardia + 0,25 busto = braccio fuori
  elbowNear: 0.45,      // gomito: polso resta vicino alla testa (tua guardia + 0,45)
  elbowUp: -0.14,       // altezza gomito rispetto alle spalle / busto: sopra = gomito alto
  straightExt: 0.8,     // distensione minima di un diretto (polso-spalla / braccio)
  straightAngle: 140,   // gomito quasi disteso
  fullExt: 0.8,         // distensione: su BoxingVI (lato) il 10–15% dei diretti resta sotto
  bodyLevel: -0.45,     // polso sotto le spalle di quasi mezzo busto = colpo al corpo
  uppercutRise: 0.3,    // salita del polso nel montante
  rotateLow: 6,         // sotto questi gradi il colpo dietro è quasi solo braccio: lì il consiglio «ruota»
  rotateDeg: 12,        // rotazione minima delle spalle nei colpi dietro: su BoxingVI l'89% la supera, solo il 12% dei jab
  returnMs: 600,        // ritorno in guardia "rapido" (misurato fino al rientro nel rumore della guardia)
  slipDisp: 0.28, rollDrop: 0.5, levelDrop: 0.3,
  maxGestureMs: 1600,
  calmMs: 150,          // un gesto finisce solo dopo 150 ms di calma (niente doppi conteggi)
  snapExt: 0.65,        // …oppure subito, se il braccio era lontano ed è tornato in guardia
  out2d: 0.35,          // polso spostato nell'immagine di 0,35 busti dalla tua guardia = braccio fuori
  guardDown: 0.0,       // polso all'altezza della spalla o sotto (immagine) = guardia abbassata
  minVis: 0.35,         // sotto questa visibilità un punto 2D non si usa
  uppercutDoubt: 0.25,  // montante delle regole con probabilità < 25% per il modellino dei pugni = tipo non deciso
  // tarati sulle prime clip vere (iPhone, colpi tirati verso la camera):
  grow2d: 0.1,          // il braccio si allunga di 0,1 busti nell'immagine rispetto alla TUA guardia…
  openExt: 0.15,        // …o in 3D si distende di 0,15 E il gomito si apre di 25°…
  openAng: 25,
  move2d: 0.14,         // …o il polso si sposta di 0,14 busti nell'immagine = colpo (clip vere: fermo ≤ 0,10, jab ≥ 0,17)
  dropDown: 0.15,       // mano 0,15 busti sotto la TUA guardia (immagine) = guardia abbassata
  dropHard: 0.25,       // mano al petto (0,25 sotto la spalla) = abbassata comunque
  refMs: 1500,          // la guardia di riferimento segue piano i tuoi aggiustamenti
  minArmMs: 90,         // un colpo vero resta fuori almeno 90 ms
  settleMs: 200,        // pugno fermo da 0,2 s dopo il colpo…
  settle2d: 0.05,       // …(si muove meno di 0,05 busti) = colpo finito, nuova guardia
};

const sub = (a, b) => [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const dist = (a, b) => len(sub(a, b));
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z || 0) + (b.z || 0)) / 2 });
const angleAt = (a, b, c) => {
  const u = sub(a, b), v = sub(c, b);
  const d = len(u) * len(v);
  return d < 1e-6 ? 180 : Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / d))) * 180 / Math.PI;
};
const yawOf = (l, r) => Math.atan2((r.z || 0) - (l.z || 0), r.x - l.x) * 180 / Math.PI;
const yawDiff = (a, b) => { let d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
// ruota attorno alla verticale: i fianchi calibrati diventano l'asse x (indipendente dall'angolo della camera)
const rotY = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
const seen2d = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1 && (p.visibility ?? 1) >= THRESH.minVis;
const norm = (v) => Math.hypot(...v);
// ampiezza del colpo dalle caratteristiche: 2D se c'è (più affidabile), altrimenti 3D
const reachOf = (f) => (Number.isFinite(f?.[3]) && Number.isFinite(f?.[4]) ? Math.hypot(f[3], f[4]) : Math.hypot(f?.[0] || 0, f?.[1] || 0, f?.[2] || 0));

// ── Aspettative per ogni colpo della libreria (id di src/data/mmaMoves.js) ──
export const EXPECT = {
  jab: { kind: 'straight', side: 'lead', level: 'head' },
  cross: { kind: 'straight', side: 'rear', level: 'head' },
  hook: { kind: 'hook', side: 'lead', level: 'head' },
  rearHook: { kind: 'hook', side: 'rear', level: 'head' },
  uppercut: { kind: 'uppercut', side: 'lead' },
  rearUppercut: { kind: 'uppercut', side: 'rear' },
  bodyHook: { kind: 'hook', side: 'lead', level: 'body' },
  bodyCross: { kind: 'straight', side: 'rear', level: 'body' },
  leadElbow: { kind: 'elbow', side: 'lead' },
  rearElbow: { kind: 'elbow', side: 'rear' },
  clinch: { kind: 'clinch' },
  rearKnee: { kind: 'knee', side: 'rear' },
  teep: { kind: 'teep', side: 'lead' },
  lowKick: { kind: 'kick', side: 'rear', level: 'low' },
  bodyKick: { kind: 'kick', side: 'rear', level: 'body' },
  headKick: { kind: 'kick', side: 'rear', level: 'head' },
  switchKick: { kind: 'kick', side: 'lead', level: 'body' },
  check: { kind: 'check', side: 'lead' },
  slip: { kind: 'slip' },
  roll: { kind: 'roll' },
  parry: { kind: 'parry', side: 'rear' },
  feint: { kind: 'feint', side: 'lead' },
  levelChange: { kind: 'level' },
  doubleLeg: { kind: 'guided' },
  sprawl: { kind: 'guided' },
};
export const needsFeet = (moveIds) => moveIds.some((id) => ['knee', 'teep', 'kick', 'check', 'level', 'guided'].includes(EXPECT[id]?.kind));

const KIND_NAME = { strike: 'colpo', straight: 'diretto', hook: 'gancio', uppercut: 'montante', elbow: 'gomito', clinch: 'clinch', knee: 'ginocchiata', teep: 'teep', kick: 'calcio', check: 'check', slip: 'schivata', roll: 'rotolamento', parry: 'parata', feint: 'finta', level: 'cambio di livello', unclear: 'colpo non chiaro' };
export const describeGesture = (g) => {
  if (!g) return '';
  const side = g.side === 'lead' ? ' avanti' : g.side === 'rear' ? ' dietro' : '';
  const level = g.level === 'body' ? ' al corpo' : g.level === 'low' ? ' basso' : g.level === 'head' && g.kind === 'kick' ? ' alto' : '';
  return `${KIND_NAME[g.kind] || g.kind}${['strike', 'straight', 'hook', 'uppercut', 'elbow'].includes(g.kind) ? (g.kind === 'strike' ? ` col braccio${side}` : side) : ''}${level}`;
};

// punchNet: pesi del modellino dei pugni (di serie lib/mmaPunchWeights.js; null = spento, come fino al 17/10)
export function createComboJudge({ stance = 'orthodox', templates = null, punchNet } = {}) {
  let model = templates ? buildModel(templates) : null;
  const lead = stance === 'southpaw' ? 'R' : 'L';
  const rear = lead === 'L' ? 'R' : 'L';
  const sideOf = { lead, rear };
  let base = null;           // riferimento della guardia
  const calib = [], calib2d = [];
  let active = {};           // gesti in corso per arto: leadArm, rearArm, leadLeg, rearLeg, body
  let gestures = [];         // gesti conclusi (dall'ultimo reset)
  let frames = [];           // fotogrammi della ripetizione (per il replay)
  let lastT = null;
  // braccia: motore 2D relativo al corpo, tarato sulle clip vere (lib/mmaStrikes.js)
  const engine = createStrikeEngine({ stance });
  const hooks = createHookTracker(lead);
  let arcEnd = -Infinity, pairEnd = -Infinity;
  // gambe: motore 2D sull'appoggio dei piedi (lib/mmaLegs.js)
  const legs = createLegEngine({ stance });
  let legActive = { L: false, R: false };
  let armActive = { L: false, R: false }, armDisp = { lead: 0, rear: 0 };

  // ── Misure per fotogramma ──
  function measure(w, p2, aspect = 1) {
    const shM = mid(w[11], w[12]), hipM = mid(w[23], w[24]);
    const yawRad = base?.hipYawRad || 0;
    // 2D: lunghezza del busto nell'immagine (scala indipendente dalla distanza dalla camera)
    const has2d = Array.isArray(p2) && p2.length > 28 && [11, 12, 23, 24].every((i) => seen2d(p2[i]));
    // scala: il busto misurato in calibrazione (in un rotolamento il busto si accorcia, le mani no)
    const T2 = base?.T2 && has2d ? base.T2 : has2d ? Math.hypot(((p2[11].x + p2[12].x) / 2 - (p2[23].x + p2[24].x) / 2) * aspect, (p2[11].y + p2[12].y) / 2 - (p2[23].y + p2[24].y) / 2) : 0;
    const rel2 = (a, b) => (has2d && T2 > 0.02 && seen2d(p2[a]) && seen2d(p2[b]) ? [((p2[a].x - p2[b].x) * aspect) / T2, (p2[a].y - p2[b].y) / T2] : null);
    const torso = base?.torso || dist(shM, hipM);
    const shoulderW = base?.shoulderW || dist(w[11], w[12]);
    const nose = w[NOSE];
    const arm = (S) => {
      const j = J[S];
      const armLen = base?.armLen?.[S] || (dist(w[j.sh], w[j.el]) + dist(w[j.el], w[j.wr]));
      return {
        ext: dist(w[j.wr], w[j.sh]) / armLen,
        elbowAngle: angleAt(w[j.sh], w[j.el], w[j.wr]),
        toNose: dist(w[j.wr], nose) / torso,
        wristH: (shM.y - w[j.wr].y) / torso,
        elbowH: (shM.y - w[j.el].y) / torso,
        wrist: w[j.wr],
        // polso rispetto alla testa (in guardia le mani seguono la testa, anche ruotando):
        // 3D nel riferimento del corpo, 2D nell'immagine
        rel3: rotY(sub(w[j.wr], nose), yawRad).map((x) => x / torso),
        rel2: rel2(j.wr, NOSE),
        // altezza del polso rispetto alla SUA spalla nell'immagine (>0 = sotto la spalla)
        low2: rel2(j.wr, j.sh)?.[1] ?? null,
        // lunghezza del braccio nell'immagine: nei colpi verso la camera è il segnale più netto
        arm2: rel2(j.wr, j.sh) ? norm(rel2(j.wr, j.sh)) : null,
      };
    };
    const yaw = yawOf(w[11], w[12]);
    const shoulderLean = Math.atan2(Math.abs((shM.z || 0) - (hipM.z || 0)), Math.abs(hipM.y - shM.y)) * 180 / Math.PI;
    return {
      torso, shoulderW, yaw, lean: shoulderLean,
      arms: { L: arm('L'), R: arm('R') },
      headDrop: base ? (nose.y - base.noseY) / torso : 0,
      headDisp: base ? Math.hypot(nose.x - base.nose.x, (nose.z || 0) - (base.nose.z || 0), nose.y - base.nose.y) / torso : 0,
      hipDrop: base ? (hipM.y - base.hipY) / torso : 0,
    };
  }

  // vicino alla TUA guardia (3D): serve a capire quando un colpo è finito
  const guardOf = (m, S) => m.arms[S].toNose < base.toNose[S] + THRESH.guardSlack;
  // guardia "giusta" (postura): pugno sopra la linea della spalla nell'immagine.
  // Se il polso non si vede bene si usa il 3D personale.
  const postureOf = (m, S) => {
    const low = m.arms[S].low2;
    if (low == null) return guardOf(m, S);
    // pugno all'altezza del TUO viso (calibrazione) = su, anche se coprendoti la spalla sale al mento
    // (clip 8-12/11: 110 fotogrammi "mano giù" su 334 avevano il pugno al viso)
    const r2 = m.arms[S].rel2, g2 = base.g2?.[S];
    if (r2 && g2 && r2[1] < g2[1] + THRESH.dropDown) return true;
    // abbassata = sotto la TUA guardia di 0,15 busti, oppure al petto in ogni caso
    const mine = base.low2?.[S];
    return mine != null ? low < Math.min(mine + THRESH.dropDown, THRESH.dropHard) : low < THRESH.guardDown;
  };

  // ── Calibrazione: 1,5 s in guardia ──
  function calibrate(world, points2d, aspect = 1) {
    if (!world || world.length < 29) return false;
    if (Array.isArray(points2d)) { engine.calibrate(points2d, aspect); legs.calibrate(points2d, aspect); }
    calib.push(world); calib2d.push({ p: points2d, aspect });
    if (calib.length < 12) return false;
    const avg = (fn) => calib.reduce((s, w) => s + fn(w), 0) / calib.length;
    const torso = avg((w) => dist(mid(w[11], w[12]), mid(w[23], w[24])));
    base = {
      torso,
      shoulderW: avg((w) => dist(w[11], w[12])),
      armLen: { L: avg((w) => dist(w[11], w[13]) + dist(w[13], w[15])), R: avg((w) => dist(w[12], w[14]) + dist(w[14], w[16])) },
      yaw: avg((w) => yawOf(w[11], w[12])),
      noseY: avg((w) => w[NOSE].y),
      nose: { x: avg((w) => w[NOSE].x), y: avg((w) => w[NOSE].y), z: avg((w) => w[NOSE].z || 0) },
      hipY: avg((w) => mid(w[23], w[24]).y),
    };
    // la tua distanza polso-naso in guardia (ognuno tiene i pugni a modo suo)
    base.toNose = { L: avg((w) => dist(w[15], w[NOSE])) / torso, R: avg((w) => dist(w[16], w[NOSE])) / torso };
    // fianchi → asse del corpo; posizione dei polsi e delle caviglie in guardia (3D e 2D)
    const t2s = calib2d.filter((c) => Array.isArray(c.p) && [11, 12, 23, 24].every((i) => seen2d(c.p[i]))).map(({ p, aspect: as }) => Math.hypot(((p[11].x + p[12].x) / 2 - (p[23].x + p[24].x) / 2) * as, (p[11].y + p[12].y) / 2 - (p[23].y + p[24].y) / 2));
    base.T2 = t2s.length ? t2s.reduce((x, y) => x + y, 0) / t2s.length : 0;
    base.hipYawRad = Math.atan2(avg((w) => (w[24].z || 0) - (w[23].z || 0)), avg((w) => w[24].x - w[23].x));
    const ms = calib.map((w, i) => measure(w, calib2d[i]?.p, calib2d[i]?.aspect));
    const avgVec = (get) => { const vs = ms.map(get).filter(Boolean); return vs.length ? vs[0].map((_, k) => vs.reduce((s, v) => s + v[k], 0) / vs.length) : null; };
    base.g3 = { L: avgVec((m) => m.arms.L.rel3), R: avgVec((m) => m.arms.R.rel3) };
    const avgOf = (get) => { const vs = ms.map(get).filter((v) => v != null && Number.isFinite(v)); return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null; };
    base.low2 = { L: avgOf((m) => m.arms.L.low2), R: avgOf((m) => m.arms.R.low2) };
    base.ext = { L: avgOf((m) => m.arms.L.ext), R: avgOf((m) => m.arms.R.ext) };
    base.ang = { L: avgOf((m) => m.arms.L.elbowAngle), R: avgOf((m) => m.arms.R.elbowAngle) };
    base.arm2 = { L: avgOf((m) => m.arms.L.arm2), R: avgOf((m) => m.arms.R.arm2) };
    base.g2 = { L: avgVec((m) => m.arms.L.rel2), R: avgVec((m) => m.arms.R.rel2) };
    return true;
  }

  // ── Braccia: colpo trovato dal motore 2D → che colpo è ──
  // Con i tuoi esempi decide la somiglianza della traiettoria; senza esempi è un "colpo"
  // di quel braccio (tipo non deciso: la camera da sola non distingue bene diretto e gancio).
  function armGesture(ev) {
    let kind = 'strike', move = null, match = null, reachRatio = null;
    // il pugno non è tornato: mano scesa o guardia spostata, non un colpo
    if (ev.returned === false) kind = 'drop';
    else if (model?.[ev.arm]) {
      match = classify(model, ev.arm, { ...ev, f: ev.feat });
      // due tuoi colpi quasi uguali per questa camera: non si decide fra i due
      if (match?.accepted && !match.ambiguous) {
        move = match.move; kind = EXPECT[move]?.kind || 'strike';
        const mine = model[ev.arm].items.filter((it) => it.move === move);
        const refReach = mine.length ? mine.reduce((sum, it) => sum + it.reach, 0) / mine.length : null;
        reachRatio = refReach ? ev.reach / refReach : null;
      } else if (!match?.accepted && ev.reach < 0.24) kind = 'unclear';
    } else if (ev.elbow) kind = 'elbow';
    else if (ev.dip >= 0.08 && ev.up >= 0.05) kind = 'uppercut'; // scende e poi sale sopra la guardia
    // montante letto solo dalle regole: su BoxingVI 65 su 100 erano diretti o ganci. Il modellino dei
    // pugni (atleti veri) dice quanto è probabile; se poco, nella combo vale come colpo non deciso
    const probs = kind === 'uppercut' && !move ? kindProbs(ev.input, punchNet) : null;
    return {
      kind, move, match, side: ev.arm, S: ev.S, probs, unsure: Boolean(probs && probs.uppercut < THRESH.uppercutDoubt),
      level: move ? EXPECT[move]?.level : undefined, limb: 'arm', reason: ev.reason,
      start: ev.start, end: ev.end, peakT: ev.peakT, dur: ev.dur, reach: ev.reach, path: ev.path, peakVec: ev.peakVec, f: ev.feat || null,
      // misure per il modellino dei pugni (input) e per gli script di addestramento (inputOther = l'altro braccio)
      input: ev.input || null, inputOther: ev.inputOther || null,
      guardRatio: ev.otherUp, bothGuard: ev.otherUp, returnMs: ev.returnMs, reachRatio,
      // misure vere del colpo (lib/mmaMetrics.js): di fronte al telefono rotazione e distensione restano null
      rotation: ev.metrics?.rotation ?? null, lean: ev.metrics?.lean ?? null, peakElbowGap: ev.metrics?.elbowGap ?? null,
      hipShift: ev.metrics?.hipShift ?? null, elbowAngle: ev.metrics?.elbowAngle ?? null,
      profileVerified: Boolean(ev.metrics?.profileVerified),
      maxExt: ev.metrics?.ext ?? undefined, speed: ev.metrics?.speed ?? null, impactMs: ev.metrics?.impactMs ?? null, sideView: Boolean(ev.metrics?.side),
    };
  }

  // ── Gambe: gesto trovato dal motore 2D → il gesto per il giudice ──
  // mani in guardia durante il calcio: dai fotogrammi del gesto
  function legGesture(ev) {
    const fs = frames.filter((f) => f.t >= ev.start && f.t <= ev.end);
    const other = ev.side === 'rear' ? lead : rear;
    const share = (fn) => (fs.length ? fs.filter(fn).length / fs.length : 1);
    return {
      ...ev, peak: null,
      // nel calcio dietro il braccio dello stesso lato scende a bilanciare (si fa così): conta la mano dell'altro lato
      bothGuard: share((f) => f.guard[lead] && f.guard[rear]), guardRatio: share((f) => f.guard[other]),
      rotation: null, lean: 0, returnMs: 0, peakElbowGap: 0,
    };
  }

  function finish(key, t) {
    const g = active[key];
    if (!g) return;
    delete active[key];
    g.end = t;
    const info = g.info;
    // qualità: l'altra mano in guardia, rotazione, ritorno, gomito, sbilanciamento
    const other = key === 'leadArm' ? rear : key === 'rearArm' ? lead : null;
    const guardRatio = other ? g.samples.filter((s) => s.guard[other]).length / g.samples.length : 1;
    const bothGuard = g.samples.filter((s) => s.guard[lead] && s.guard[rear]).length / g.samples.length;
    const rot = Math.max(...g.samples.map((s) => s.rot));
    const lean = Math.max(...g.samples.map((s) => s.lean));
    const returnMs = info.holdEndT != null ? (g.calmSince ?? t) - info.holdEndT : 0;
    gestures.push({ ...info, limb: 'body', start: g.start, end: t, guardRatio, bothGuard, rotation: rot, lean, returnMs, peakElbowGap: info.peak ? Math.abs((info.peak.elbowH ?? 0) - (info.peak.wristH ?? 0)) : 0 });
  }

  // ── Fotogramma ──
  function push(worldIn, t, points2dIn, aspect = 1) {
    if (!base || !worldIn || worldIn.length < 29) return null;
    // MediaPipe a volte scambia sinistra e destra (rotazioni, quasi di profilo): si raddrizza
    const fixed = engine.isCalibrated() ? unflip(points2dIn, worldIn, engine.order()) : { points: points2dIn, world: worldIn, flipped: false };
    const world = fixed.world, points2d = fixed.points;
    const dt = lastT == null ? 0 : t - lastT; lastT = t;
    const m = measure(world, points2d, aspect);
    const rot = yawDiff(m.yaw, base.yaw);
    const guard = { L: postureOf(m, 'L'), R: postureOf(m, 'R') };
    const guardKnown = { L: m.arms.L.low2 != null, R: m.arms.R.low2 != null };
    frames.push({ t, world, points: points2d, guard, guardKnown });
    if (frames.length > 600) frames.shift();
    const sample = (extra) => ({ t, guard, rot, lean: m.lean, ...extra });

    // braccia: motore 2D relativo al corpo (lib/mmaStrikes.js)
    if (engine.isCalibrated() && Array.isArray(points2d)) {
      const r = engine.push(points2d, t, aspect, { L: guardKnown.L ? guard.L : null, R: guardKnown.R ? guard.R : null });
      // Un movimento già separato nei suoi picchi non va contato di nuovo
      // alla chiusura tardiva del motore del polso.
      for (const ev of r.done) {
        if (ev.peakT <= arcEnd) continue;
        const g = armGesture(ev);
        if (ev.peakT-arcEnd<=420 && sameProfilePass(frames,
            gestures.find(a=>a.end===arcEnd && a.projection==='profile'),g,aspect)) continue;
        if (ev.peakT <= pairEnd) {
          if (!g.move) continue;
          gestures = gestures.filter(a => a.reason !== 'arc' || a.side !== g.side ||
            a.end < g.start || a.start > g.end);
        }
        // Il braccio che si rilassa verso il basso dopo l'arco non è un
        // altro pugno. Mantieni i gesti riconosciuti dagli esempi personali.
        if (Number.isFinite(arcEnd) && !g.move && g.kind === 'strike' && loweredAfterHook(frames,ev,aspect)) {
          g.kind = 'drop';
        }
        gestures.push(g);
      }
      const arc = hooks.push(frames.at(-1), aspect, engine.order().sh);
      const sequence = arc || hooks.pair(aspect);
      if (sequence) {
        const start = sequence[0].start;
        const overlaps = g => g.limb === 'arm' && g.peakT >= start && g.peakT <= t;
        const found = gestures.filter(overlaps);
        // Conserva esempi personali e misure dei due diretti già distinti.
        // Per una coppia non chiudere la finestra del gesto successivo.
        const complete = !arc && found.some(a => a.side === 'lead' && a.kind === 'strike' &&
          found.some(b => b.side === 'rear' && b.kind === 'strike' && b.peakT-a.peakT>=140));
        if (!complete && !found.some(g => g.move || (!arc && g.kind === 'hook'))) {
          gestures = gestures.filter(g => !overlaps(g));
          gestures.push(...sequence);
          if (arc) arcEnd = t;
          else pairEnd = t;
        }
      }
      armActive = r.active;
      armDisp = { lead: r.disp?.[lead] || 0, rear: r.disp?.[rear] || 0 };
    }
    // gambe: motore 2D (lib/mmaLegs.js); se all'inizio i piedi non si vedevano, si tara adesso
    if (Array.isArray(points2d)) {
      if (!legs.isCalibrated()) legs.calibrate(points2d, aspect);
      else {
        const r = legs.push(points2d, t, aspect);
        for (const ev of r.done) gestures.push(legGesture(ev));
        legActive = r.active;
      }
    }
    // clinch: entrambe le mani avanti all'altezza della testa, tenute
    // clinch: ENTRAMBE le braccia avanti rispetto alla TUA guardia (una guardia alta e avanti non è un clinch)
    const clinchNow = ['L', 'R'].every((S) => m.arms[S].ext > Math.max(0.6, (base.ext?.[S] ?? 0.4) + 0.18) && m.arms[S].wristH > -0.3 && m.arms[S].elbowAngle < 150);
    if (clinchNow) {
      if (!active.clinch) active.clinch = { start: t, samples: [sample({})], calm: 0, offSince: null, info: { kind: 'clinch', peakT: t } };
      else { active.clinch.samples.push(sample({})); active.clinch.offSince = null; }
    } else if (active.clinch) {
      // un fotogramma "storto" non rompe la presa: serve un'uscita vera (≥ 150 ms)
      active.clinch.offSince ??= t;
      if (t - active.clinch.offSince >= THRESH.calmMs) {
        if (active.clinch.offSince - active.clinch.start > 350) finish('clinch', active.clinch.offSince);
        else delete active.clinch;
      }
    }
    // corpo: schivata, rotolamento, cambio di livello (solo se braccia e gambe sono calme)
    // (le mani seguono la testa nella schivata: contano solo le gambe)
    const limbsBusy = legActive.L || legActive.R;
    let bodyKind = null;
    if (m.hipDrop > THRESH.levelDrop) bodyKind = 'level';
    else if (m.headDrop > THRESH.rollDrop) bodyKind = 'roll';
    else if (m.headDisp > THRESH.slipDisp && !limbsBusy) bodyKind = 'slip';
    if (bodyKind) {
      if (!active.body) active.body = { start: t, samples: [sample({})], calm: 0, info: { kind: bodyKind, peakT: t } };
      else {
        active.body.samples.push(sample({}));
        const order = ['slip', 'roll', 'level'];
        if (order.indexOf(bodyKind) > order.indexOf(active.body.info.kind)) active.body.info.kind = bodyKind;
      }
    } else if (active.body) {
      if (t - active.body.start > 150) finish('body', t); else delete active.body;
    }
    // da quanto è fuori ogni arto: un colpo dura < 0,6 s, una mano rimasta giù no
    const armAge = engine.activeAge(t), legAge = legs.activeAge(t);
    const activeAge = {
      ...Object.fromEntries(Object.entries(active).map(([k, g]) => [k, t - g.start])),
      ...(armAge.lead != null ? { leadArm: armAge.lead } : {}), ...(armAge.rear != null ? { rearArm: armAge.rear } : {}),
      ...(legAge.lead != null ? { leadLeg: legAge.lead } : {}), ...(legAge.rear != null ? { rearLeg: legAge.rear } : {}),
    };
    const activeKeys = [...Object.keys(active), ...(armActive[lead] ? ['leadArm'] : []), ...(armActive[rear] ? ['rearArm'] : []), ...(legActive[lead] ? ['leadLeg'] : []), ...(legActive[rear] ? ['rearLeg'] : [])];
    return { dt, measure: m, rot, guard, guardKnown, activeKeys, activeAge, armDisp, gestures: gestures.length, flipped: fixed.flipped };
  }

  const reset = () => { active = {}; gestures = []; frames = []; lastT = null; hooks.reset(); pairEnd = arcEnd = -Infinity; engine.reset(); legs.reset(); armActive = { L: false, R: false }; legActive = { L: false, R: false }; };
  // gesti a metà (corpo uscito dall'inquadratura, pausa): si buttano, non si indovinano
  const abort = () => { active = {}; lastT = null; hooks.reset(); pairEnd = arcEnd = -Infinity; engine.abort(); legs.abort(); armActive = { L: false, R: false }; legActive = { L: false, R: false }; };
  const idle = () => Object.keys(active).length === 0 && !armActive.L && !armActive.R && !legActive.L && !legActive.R;

  return {
    lead, rear, sideOf,
    calibrate, isCalibrated: () => Boolean(base), push, reset, abort, idle, engine, legs,
    gestures: () => gestures.slice(),
    frames: () => frames.slice(),
    judgeRep: (expected, { since = -Infinity } = {}) => judgeSequence(expected, gestures.filter((g) => g.start >= since)),
    setTemplates: (t) => { model = t ? buildModel(t) : null; },
    hasTemplates: () => Boolean(model && Object.keys(model).length),
    base: () => base,
  };
}

// ── Allineamento sequenza attesa ↔ gesti visti (distanza di modifica) + voti ──
const ARM_KINDS = ['straight', 'hook', 'uppercut', 'elbow'];
// Se il motore ha soltanto un movimento del braccio, la combinazione
// selezionata non basta a confermare un gancio alla testa. Chiedi almeno
// un avambraccio trasversale e un gomito che sale o una traiettoria curva.
function plausibleHook(g) {
  if (['gap','long'].includes(g.reason) || (g.peakVec && g.peakVec[1]>.75*Math.hypot(...g.peakVec))) return false;
  if (!hasFeatures(g.f)) return false;
  const get=key=>g.f[ARM_FEATURES.indexOf(key)];
  return get('faH')>.70 && Math.abs(get('uaV'))<.60 && get('dey')<-.12 &&
    (get('straight')<.86 || Math.abs(get('dex'))>.30 && get('uaLen')>.50) &&
    !(g.elbowAngle>145 || g.maxExt>.95);
}

function matchScore(exp, g) {
  if (!g) return 0;
  // riconosciuto per somiglianza con i TUOI colpi: è proprio quel colpo
  if (g.move && exp.id && g.move === exp.id) return 70;
  // montante delle sole regole che il modellino dei pugni ritiene improbabile: tipo non deciso
  if (g.unsure && g.kind === 'uppercut') g = { ...g, kind: 'strike' };
  // colpo del braccio giusto, tipo non deciso dalla camera: vale come quel colpo
  // (anche una "gomitata" letta dalle regole: un gancio verso la camera le somiglia)
  if (g.kind === 'strike' || (g.kind === 'elbow' && !g.move && g.limb === 'arm' && ['straight', 'hook', 'uppercut'].includes(exp.kind))) {
    if (!ARM_KINDS.includes(exp.kind) && !['parry', 'feint'].includes(exp.kind)) return 0;
    // Un polso che scende o una finestra interrotta non confermano un
    // gancio alla testa solo perché si è mosso il braccio atteso.
    if (exp.kind === 'hook' && exp.level === 'head' && !g.move && !plausibleHook(g)) {
      return exp.side === g.side ? 30 : 0;
    }
    return !exp.side || exp.side === g.side ? 75 : 30;
  }
  // gamba avanti distesa: teep o calcio non si distinguono da una camera → vale come quello chiesto
  if (g.limb === 'leg' && g.typeSure === false && ['kick', 'teep'].includes(exp.kind) && ['kick', 'teep'].includes(g.kind)) return !exp.side || exp.side === g.side ? 75 : 30;
  // c'è un colpo dello stesso arto ma poco chiaro: non è "non visto"
  if (g.kind === 'unclear') return ((g.limb !== 'leg' && ARM_KINDS.includes(exp.kind)) || (g.limb === 'leg' && ['kick', 'teep', 'knee', 'check'].includes(exp.kind))) && (!exp.side || exp.side === g.side) ? 30 : 0;
  if (exp.kind !== g.kind) {
    // parentele vicine: un gancio corto letto come diretto, una finta come jab…
    const close = (a, b) => [['straight', 'feint'], ['straight', 'parry'], ['straight', 'hook'], ['hook', 'uppercut'], ['hook', 'elbow'], ['kick', 'teep'], ['knee', 'check'], ['slip', 'roll']].some(([x, y]) => (a === x && b === y) || (a === y && b === x));
    return close(exp.kind, g.kind) && (!exp.side || exp.side === g.side) ? 35 : 0;
  }
  let score = g.reason === 'arc' ? 75 : 70;
  if (exp.side && g.side && exp.side !== g.side) score -= 30;
  if (exp.level && g.level && exp.level !== g.level) score -= 20;
  return score;
}

// busy: l'altro braccio è partito prima che questo rientrasse (1-2): il rientro non si può giudicare
function qualityIssues(moveId, exp, g, busy = false) {
  const issues = [];
  // colpo tagliato da un buco di fotogrammi: le sue misure non valgono (clip 8-12/11: 20 su 135).
  // Spezzato in due (again): guardia e distensione valgono, rotazione e rientro no (vedi sotto)
  if (g.reason === 'gap') return issues;
  const pct = (x) => `${Math.round(x * 100)}%`;
  // ogni consiglio porta il numero misurato e l'obiettivo (measure), così si vede da dove viene
  if (!(exp.kind==='straight' && g.guardDip) && ['straight', 'hook', 'uppercut', 'elbow'].includes(exp.kind) && Number.isFinite(g.guardRatio) && g.guardRatio < 0.7) issues.push({ key: 'guard', pts: 12, text: 'nell’immagine l’altra mano è scesa. Controlla il rientro alla guancia', measure: `in guardia il ${pct(g.guardRatio)} del colpo, obiettivo 70%` });
  if (exp.kind === 'straight' && g.guardDip) issues.push({key:'guard', pts:12,
    text:'mentre parte il diretto, richiama la mano avanti alla guancia prima del gancio',
    measure:'polso sotto le spalle in '+g.guardDip.count+' fotogrammi', at:g.guardDip.at});
  if (exp.kind === 'hook' && Number.isFinite(g.checkLoadAt)) issues.push({key:'load',pts:0,
    text:'forse hai caricato il gancio. Riguarda la partenza e prova un arco più corto dalla guardia',
    measure:'mano bassa e oltre la spalla nell’immagine prima del gancio · nessuna penalità',at:g.checkLoadAt});
  // Confronto personale quando disponibile, altrimenti solo con una vista laterale verificata.
  // sotto la metà non è un braccio corto ma un braccio letto male (clip vere: ext 0,06-0,39, impossibile);
  // a segno sul sacco = è arrivato
  const reach = g.reachRatio ?? ((g.profileVerified ?? g.sideOn) ? g.maxExt : null);
  if (exp.kind === 'straight' && !g.hit && reach != null && reach >= 0.5 && reach < (g.reachRatio != null ? 0.78 : THRESH.fullExt)) issues.push({ key: 'extend', pts: 8, text: 'allunga il movimento con controllo, gomito morbido', measure: g.reachRatio != null ? `arrivi al ${pct(g.reachRatio)} del tuo colpo, obiettivo 78%` : `braccio disteso al ${pct(g.maxExt)}, obiettivo ${pct(THRESH.fullExt)}` });
  // ritorno lento: solo se il rientro in guardia è stato misurato davvero (non un colpo chiuso per buco di fotogrammi)
  if (['straight', 'hook', 'uppercut'].includes(exp.kind) && (g.reason == null || g.reason === 'return') && !busy && g.returnMs > THRESH.returnMs) issues.push({ key: 'return', pts: 8, text: 'richiama la mano più veloce', measure: `rientro in ${Math.round(g.returnMs)} ms, obiettivo sotto ${THRESH.returnMs}` });
  // rotazione stimata dalle spalle in una vista laterale verificata.
  // Sul colpo singolo i gradi sono rumorosi: si dice solo sotto rotateLow (colpo di solo braccio), e vale meno
  // di 10 punti, così non toglie la «Perfetta» (BoxingVI: falsi 1-15% a 6° contro 3-37% a 12°)
  if ((g.profileVerified ?? g.sideOn) && g.reason !== 'again' && g.rotation != null && exp.side === 'rear' && ['straight', 'hook', 'uppercut', 'kick'].includes(exp.kind) && g.rotation < THRESH.rotateLow) issues.push({ key: 'rotate', pts: 6, text: 'ripeti lentamente la rotazione delle spalle', measure: `rotazione circa ${Math.round(g.rotation)} gradi, un colpo dietro di solito supera i ${THRESH.rotateDeg}` });
  if (exp.kind === 'hook' && g.peakElbowGap > 0.25) issues.push({ key: 'elbow', pts: 8, text: 'gomito all’altezza del pugno', measure: `gomito circa ${Math.round(g.peakElbowGap * TORSO_CM.fallback)} cm fuori linea, obiettivo entro ${Math.round(0.25 * TORSO_CM.fallback)}` });
  // nel calcio il braccio del lato che calcia scende a bilanciare (è tecnica giusta): conta l'altra mano
  const legGuard = g.limb === 'leg' ? g.guardRatio : g.bothGuard;
  if (['kick', 'teep', 'knee'].includes(exp.kind) && Number.isFinite(legGuard) && legGuard < 0.5) issues.push({ key: 'kickGuard', pts: 8, text: 'l’altra mano resta sul viso mentre calci', measure: `mano su per il ${pct(g.limb === 'leg' ? g.guardRatio : g.bothGuard)} del calcio, obiettivo 50%` });
  if (g.lean > 35) issues.push({ key: 'lean', pts: 8, text: 'ricontrolla l’inclinazione del busto', measure: `busto inclinato di ${Math.round(g.lean)} gradi, massimo 35` });
  return issues;
}

// I gesti che contano per questa combo (e che il coach ti mostra): solo gli arti della combo,
// niente mani che scendono, niente braccia dentro un clinch o una schivata.
// Senza combo (allenamento libero) si mostra tutto tranne le mani che scendono.
export function visibleGestures(moveIds, gestures) {
  const expected = (moveIds || []).map((id) => ({ id, ...(EXPECT[id] || { kind: 'guided' }) }));
  const free = !expected.length;
  // nel clinch le braccia escono insieme: non sono due pugni in più
  const clinches = gestures.filter((g) => g.kind === 'clinch');
  const armKinds = ['straight', 'hook', 'uppercut', 'elbow', 'parry', 'feint', 'unclear', 'drop', 'strike'];
  // Un arco già completato di profilo può far sovrapporre le mani
  // subito dopo il picco. Conserva solo l'arco interamente precedente.
  const inClinch = (g) => clinches.some((c) => {
    if (g.kind === 'hook' && g.projection === 'profile' && g.end < c.start) return false;
    return g.start < c.end + 150 && g.end > c.start - 150;
  });
  // si cercano solo gli arti della combo: in una 1-2 un piede che si sposta non è un "calcio in più"
  const kinds = new Set(expected.map((e) => e.kind));
  const wantLegs = free || ['kick', 'teep', 'knee', 'check'].some((k) => kinds.has(k));
  const wantClinch = free || kinds.has('clinch') || kinds.has('knee');
  const wantBody = free || ['slip', 'roll', 'level'].some((k) => kinds.has(k));
  const relevant = (g) => (g.limb === 'leg' ? wantLegs : g.kind === 'clinch' ? wantClinch : ['slip', 'roll', 'level'].includes(g.kind) ? wantBody : true);
  // un piccolo spostamento del braccio dentro una schivata/rotolamento fa parte del movimento del corpo
  // (solo nelle combo con schivate: tirando, la testa si sposta col colpo e sembrerebbe una schivata)
  const bodyMoves = wantBody && !free ? gestures.filter((g) => ['slip', 'roll', 'level'].includes(g.kind)) : [];
  const inBodyMove = (g) => g.limb === 'arm' && (g.reach ?? 1) < 0.4 && bodyMoves.some((b) => g.start < b.end + 100 && g.end > b.start - 150);
  // la mano che SCENDE mentre l'altra tira un colpo più ampio è la guardia che si abbassa
  // (la correzione arriva dal colpo vero: "l'altra mano è scesa"), non un pugno in più
  const armGs = gestures.filter((g) => g.limb === 'arm' && g.peakVec);
  // (dritta verso il basso, quasi senza spostamento laterale: nessun pugno, nemmeno al corpo, fa così)
  const guardDrop = (g) => g.limb === 'arm' && g.peakVec && g.peakVec[1] > 0.85 * Math.hypot(...g.peakVec)
    && armGs.some((o) => o !== g && o.side !== g.side && o.reach >= 0.25 && g.start < o.end && g.end > o.start);
  // La mano del gancio può finire il rientro insieme al diretto dietro.
  // Solo un braccio ancora raccolto, partito dentro l'arco e con un
  // secondo picco simultaneo molto più ampio, è parte del rientro.
  const hookReturn = g => g.kind === 'strike' && !g.move && g.side === 'lead' && g.reason === 'return' &&
    g.maxExt < .42 && g.elbowAngle != null && g.elbowAngle < 60 && g.reach < .30 &&
    gestures.some(h => h.kind === 'hook' && h.projection === 'compact' && h.peakT < g.start &&
      g.start <= h.end && g.peakT > h.end && g.peakT - h.end <= 350) &&
    armGs.some(o => o.side === 'rear' && o.kind !== 'drop' && o.reach > 2*g.reach &&
      o.peakVec[1] < 0 && Math.abs(o.peakT-g.peakT) <= 70);
  // durante un calcio le braccia si muovono per bilanciare (il braccio dietro scende, l'altro para):
  // fanno parte del calcio, nessuno tira un pugno a metà calcio. La finestra si chiude 0,4 s dopo il picco:
  // un diretto tirato appena il piede atterra resta un diretto (0,2-0,3 s nascondevano ancora il bilanciamento)
  const kicks = gestures.filter((g) => g.limb === 'leg' && ['kick', 'teep'].includes(g.kind));
  const inKick = (g) => g.limb === 'arm' && kicks.some((k) => g.start >= k.start - 80 && g.start <= Math.min(k.end, (k.peakT ?? k.end) + 400));
  return gestures
    .filter(relevant)
    .filter((g) => !inBodyMove(g) && !guardDrop(g) && !hookReturn(g) && !inKick(g))
    .filter((g) => !(armKinds.includes(g.kind) && inClinch(g)))
    .filter((g) => g.kind !== 'drop' && (g.kind !== 'unclear' || g.dur > 120))
    .sort((a, b) => a.start - b.start);
}

export function judgeSequence(moveIds, gestures) {
  const expected = moveIds.map((id) => ({ id, ...(EXPECT[id] || { kind: 'guided' }) }));
  const seen = visibleGestures(moveIds, gestures);
  const n = expected.length, m = seen.length;
  // stesso braccio che riparte entro 40 ms dalla fine del suo gesto di prima = un pugno spezzato in due dal
  // motore, non un colpo in più (clip 8-12/11: 25 coppie con fine = inizio). Se la combo chiede due colpi
  // di fila con quel braccio, l'abbinamento li prende lo stesso.
  const piece = seen.map((g) => g.limb === 'arm' && seen.some((o) => o !== g && o.limb === 'arm' && o.side === g.side && o.end <= g.start && g.start - o.end <= 40));
  // DP: costo = 100 - punteggio; saltare un atteso = 100, un gesto in più = 25
  const cost = Array.from({ length: n + 1 }, () => Array(m + 1).fill(Infinity));
  const from = Array.from({ length: n + 1 }, () => Array(m + 1).fill(null));
  cost[0][0] = 0;
  for (let i = 0; i <= n; i += 1) {
    for (let j = 0; j <= m; j += 1) {
      if (cost[i][j] === Infinity) continue;
      if (i < n) {
        const guided = expected[i].kind === 'guided';
        const skip = cost[i][j] + (guided ? 0 : 100);
        if (skip < cost[i + 1][j]) { cost[i + 1][j] = skip; from[i + 1][j] = [i, j, 'miss']; }
      }
      if (j < m) {
        // un gesto non chiaro saltato non costa niente: non è un colpo in più (né il pezzo di un pugno spezzato)
        const extra = cost[i][j] + (seen[j].kind === 'unclear' || piece[j] ? 0 : 25);
        if (extra < cost[i][j + 1]) { cost[i][j + 1] = extra; from[i][j + 1] = [i, j, 'extra']; }
      }
      if (i < n && j < m && expected[i].kind !== 'guided') {
        const s = matchScore(expected[i], seen[j]);
        if (s > 0) {
          // A parità di qualità preferisci l'arco misurato al gesto generico.
          const c = cost[i][j] + (100 - s) - (seen[j].reason === 'arc' && s >= 70 ? 1 : 0);
          if (c < cost[i + 1][j + 1]) { cost[i + 1][j + 1] = c; from[i + 1][j + 1] = [i, j, 'match']; }
        }
      }
    }
  }
  // ricostruzione
  const steps = []; let i = n, j = m;
  while (i > 0 || j > 0) { const f = from[i][j]; if (!f) break; steps.unshift({ op: f[2], i: f[0], j: f[1] }); i = f[0]; j = f[1]; }
  const moves = expected.map((exp) => ({ id: exp.id, expected: exp, gesture: null, score: 0, issues: [], status: exp.kind === 'guided' ? 'guided' : 'missing' }));
  let extras = 0;
  for (const s of steps) {
    if (s.op === 'extra' && seen[s.j].kind !== 'unclear' && !piece[s.j]) extras += 1;
    if (s.op === 'match') {
      const mv = moves[s.i], g = seen[s.j];
      const base = matchScore(mv.expected, g);
      // clip vere 8/11-25/11: 3 jab «lenti» su 5 al sacco erano jab con il diretto già partito (da -33 a 366 ms dopo il picco)
      const busy = seen.some((o) => o !== g && o.limb === 'arm' && g.limb === 'arm' && o.side !== g.side && o.start > g.start && o.start < g.peakT + g.returnMs);
      mv.returnBusy = busy;
      // Se il lato o il tipo è in dubbio, verifica quello prima di dare
      // istruzioni o togliere punti per la tecnica del colpo atteso.
      const wrongSide = mv.expected.side && g.side && mv.expected.side !== g.side;
      const uncertain = wrongSide || (base < 70 && g.kind !== mv.expected.kind);
      const issues = uncertain ? [] : qualityIssues(mv.id, mv.expected, g, busy);
      if (wrongSide) issues.unshift({ key: 'side', pts: 0, text: `ho letto ${g.limb === 'leg' ? 'la gamba' : 'il braccio'} ${g.side === 'lead' ? 'avanti' : 'dietro'}. Verifica il lato nel replay` });
      if (!uncertain && mv.expected.level && g.level && g.level !== mv.expected.level) issues.unshift({ key: 'level', pts: 0, text: mv.expected.level === 'body' ? 'era al corpo: scendi con le gambe' : mv.expected.level === 'low' ? 'era basso: colpisci la coscia' : 'più alto' });
      if (base < 70 && g.kind === 'unclear') issues.unshift({ key: 'kind', pts: 0, text: 'colpo poco chiaro: più deciso e completo' });
      else if (base < 70 && mv.expected.kind === 'hook' && g.kind === 'strike' && g.side === mv.expected.side)
        issues.unshift({key:'kind',pts:0,text:'braccio visibile, arco del gancio da verificare nel replay'});
      else if (base < 70 && g.kind !== mv.expected.kind) issues.unshift({ key: 'kind', pts: 0, text: `sembrava un ${describeGesture(g)}` });
      const quality = 30 - issues.reduce((sum, it) => sum + it.pts, 0);
      Object.assign(mv, { gesture: g, score: Math.max(0, Math.min(100, base + Math.max(0, quality))), issues, status: base >= 70 ? 'ok' : 'partial' });
    }
  }
  // ritmo: pause lunghe tra i colpi
  const matched = moves.filter((mv) => mv.gesture);
  const gaps = matched.slice(1).map((mv, k) => mv.gesture.start - matched[k].gesture.end);
  const slow = gaps.filter((gap) => gap > 700).length;
  const scored = moves.filter((mv) => mv.status !== 'guided');
  const avg = scored.length ? scored.reduce((s, mv) => s + mv.score, 0) / scored.length : 100;
  const total = Math.max(0, Math.round(avg - extras * 8 - slow * 5));
  // "Perfetta" solo senza errori importanti: guardia, rotazione, colpo sbagliato o mancante
  const major = scored.some((mv) => mv.status !== 'ok' || mv.issues.some((it) => it.pts >= 10 || ['side', 'level', 'kind'].includes(it.key)));
  const grade = total >= 85 && !major ? 'perfect' : total >= 65 ? 'good' : 'redo';
  return { total, grade, moves, extras, slowGaps: slow, durationMs: matched.length ? matched[matched.length - 1].gesture.end - matched[0].gesture.start : 0 };
}

// Frase del coach per la voce: prima cosa va bene, poi al massimo due correzioni.
export function coachFeedback(result, moveNames) {
  const missing = result.moves.filter((mv) => mv.status === 'missing');
  const issues = result.moves.flatMap((mv, i) => mv.issues.map((it) => ({ ...it, name: moveNames[i] })))
    .sort((a,b)=>Number(a.key==='load')-Number(b.key==='load'));
  if (result.grade==='perfect' && !issues.length && result.moves.some(mv=>mv.gesture?.reason==='arc')) {
    return 'Sequenza riconosciuta. Nel replay controlla la guardia tra un colpo e il successivo.';
  }
  if (result.grade === 'perfect' && !issues.length) return `Perfetta. Pulita, guardia sempre su${result.durationMs > 0 ? `, in ${(result.durationMs / 1000).toFixed(1).replace('.', ',')} secondi` : ''}.`;
  const parts = [];
  parts.push(result.grade === 'perfect' ? 'Ottima.' : result.grade === 'good' ? 'Buona.' : 'Riproviamo.');
  if (missing.length) parts.push(`Mi è mancato ${missing.map((mv) => moveNames[result.moves.indexOf(mv)]).slice(0, 2).join(' e ')}.`);
  const seenKeys = new Set();
  for (const it of issues) {
    if (seenKeys.has(it.key) || parts.length >= 3) continue;
    seenKeys.add(it.key);
    const detail=it.measure && it.key!=='load' ? ` (${it.measure})` : '';
    parts.push(`${it.name}, ${it.text}${detail}.`);
  }
  if (result.extras > 0 && parts.length < 3) parts.push('Hai aggiunto colpi in più: resta sulla combo.');
  if (result.slowGaps > 0 && parts.length < 3) parts.push('Collega i colpi senza pause.');
  return parts.join(' ');
}

// ── Il segreto del maestro (21/10/2026, "è molto superficiale") ──
// La correzione dice COSA cambiare; il segreto dice PERCHÉ: la catena del corpo dietro il consiglio.
// Uno alla volta, per l'errore più importante (tecnica, lato, altezza prima di tutto il resto).
const SECRETS = {
  kind: 'Ogni colpo ha la sua forma: il diretto viaggia dritto e il pugno ruota alla fine, il gancio è un braccio piegato che gira insieme al corpo, il montante sale da sotto. Fallo più lento e completo: la velocità arriva dopo la forma giusta.',
  side: 'Avanti e dietro hanno compiti diversi: il lato avanti è vicino e veloce, misura e apre; il lato dietro fa più strada e porta il peso del corpo. È l’ordine giusto che rende la combo sicura.',
  guard: 'La mano che non colpisce è il tuo scudo: incollata alla guancia, gomito stretto sul fianco. Il contrattacco parte proprio nell’istante in cui colpisci: è lì che lo scudo serve.',
  extend: 'La potenza del diretto sta negli ultimi centimetri: il pugno ruota col palmo verso il basso e la spalla sale a coprire il mento. Mira dieci centimetri dietro il bersaglio, non sulla superficie.',
  return: 'Il pugno torna per la stessa strada, veloce quanto è partito: una frusta, non una spinta. Finché il braccio resta fuori, quella parte del viso è scoperta.',
  rotate: 'Il colpo parte da terra: il piede dietro gira sulla punta, il tallone va in fuori, l’anca ruota e porta la spalla; il braccio è solo l’ultimo anello. Senza l’anca colpisci col braccio, con l’anca colpisci con tutto il peso.',
  elbow: 'Nel gancio gomito e pugno stanno alla stessa altezza, braccio piegato come un blocco unico: non è il braccio che spazza, è il corpo che gira, e il piede dello stesso lato ruota insieme all’anca.',
  kickGuard: 'Mentre calci sei su una gamba sola: una mano resta sempre sul viso. Nel calcio circolare il braccio del lato che calcia può scendere a bilanciare, l’altro no: il pugno di risposta arriva dritto lì.',
  lean: 'La testa non supera mai il ginocchio avanti: è il confine dell’equilibrio. Se ti sbilanci, basta un passo indietro dell’avversario per lasciarti scoperto e senza appoggio.',
};
// altezza sbagliata: il segreto dipende dal colpo
const LEVEL_SECRETS = {
  lowKick: 'Il calcio basso si tira con lo stinco, non col piede, sulla coscia sopra il ginocchio. Gira sul piede d’appoggio, tallone verso l’avversario, e attraversa la coscia come una mazza: non toccare e tornare.',
  bodyKick: 'Al corpo l’anca deve salire sopra la linea del bersaglio: gira sul piede d’appoggio e porta il fianco dentro il calcio, così lo stinco prende le costole e non il gomito.',
  headKick: 'Il calcio alto parte uguale al calcio al corpo: è l’anca che sale e gira a portare lo stinco in alto, non la gamba che si allunga. Prima equilibrio e mobilità, poi la velocità.',
  switchKick: 'Nel calcio in cambio di guardia il passo veloce dei piedi carica l’anca: il piede avanti torna indietro e subito l’anca gira. Il cambio è piccolo e rapido, non un salto.',
  bodyCross: 'Al corpo si scende con le gambe, non piegando la schiena: ginocchia piegate, testa fuori dalla linea, pugno che viaggia orizzontale.',
  bodyHook: 'Il gancio al fegato si tira scendendo sulle gambe dal lato del colpo: il gomito resta vicino al fianco e il pugno sale appena, da sotto il gomito avversario.',
};

// ── Riposo tra le serie (09/11/2026, «consigli più profondi e leggerli prima delle prossime serie») ──
// L'errore più frequente della serie: numero misurato, perché, esercizio da fare nel riposo e UN solo
// obiettivo per la serie dopo (un pensiero alla volta). Alla serie dopo si controlla se è migliorato.
const REST_DRILLS = {
  guard: '5 diretti lenti con un calzino stretto tra la guancia e il guantone dell’altra mano: non deve cadere.',
  extend: '5 diretti lentissimi: fermati un secondo a braccio disteso, palmo in giù, spalla a coprire il mento.',
  return: '10 jab a vuoto contando «uno-e»: su «uno» il pugno è fuori, su «e» è già sulla guancia.',
  rotate: '5 diretti dietro al rallentatore, in ordine: tallone dietro in fuori, poi anca, poi spalla, per ultimo il braccio.',
  elbow: '5 ganci lenti col gomito all’altezza del pugno, girando il piede dello stesso lato insieme all’anca.',
  kickGuard: '5 calci lenti con un guantone premuto sulla guancia: se si stacca, ricomincia.',
  lean: '5 combo lente guardando il ginocchio avanti: la testa non lo supera mai.',
};
const repsWith = (reps, key) => reps.filter((r) => r.moves.some((mv) => mv.issues.some((it) => it.key === key))).length;

// results: ripetizioni della serie ({ moves: [{ issues: [{ key, text, measure }] }] }); prev: il focus della serie prima
export function restAdvice(results, prev = null) {
  const reps = results || [];
  const tally = {};
  // L'apertura della mano è un invito a rivedere il gesto, senza penalità.
  for (const rep of reps) {
    const keys=new Set(rep.moves.flatMap(mv=>mv.issues.map(issue=>issue.key)));
    for (const k of keys) if (k!=='load') tally[k]=(tally[k] || 0)+1;
  }
  const key = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0];
  const last = key ? reps.flatMap((r) => r.moves.flatMap((mv) => mv.issues)).filter((it) => it.key === key).pop() : null;
  const focus = last ? { key, cue: last.text, measure: last.measure || null, n: tally[key], total: reps.length, why: SECRETS[key] || null, drill: REST_DRILLS[key] || null } : null;
  let check = null;
  if (prev && reps.length) {
    const now = repsWith(reps, prev.key);
    // 1 = migliorato (meno ripetizioni con quell'errore, in proporzione), -1 = peggiorato, 0 = uguale
    check = { cue: prev.cue, before: prev.n, beforeTotal: prev.total, now, total: reps.length, trend: Math.sign(prev.n / prev.total - now / reps.length) };
  }
  return { focus, check };
}

export function restSpeech({ focus, check } = {}) {
  const parts = [];
  if (check) parts.push(`Obiettivo di prima, ${check.cue}: ${check.trend > 0 ? 'migliorato' : check.trend < 0 ? 'peggiorato' : 'uguale'}, da ${check.before} su ${check.beforeTotal} a ${check.now} su ${check.total}.`);
  if (focus?.drill) parts.push(`Nel riposo: ${focus.drill}`);
  if (focus) parts.push(`Nella prossima serie pensa solo a questo: ${focus.cue}.`);
  return parts.join(' ');
}

// skip: segreti già spiegati in questa serie (la prima volta il perché, poi basta la correzione)
export function masterSecret(result, { skip = [] } = {}) {
  const rank = (it) => (['kind', 'side', 'level'].includes(it.key) ? 100 : it.pts);
  const all = (result?.moves || []).flatMap((mv) => mv.issues.map((it) => ({ ...it, id: mv.id, kind: (mv.expected || EXPECT[mv.id])?.kind }))).sort((a, b) => rank(b) - rank(a));
  for (const it of all) {
    const key = it.key === 'level' ? `level:${it.id}` : it.key;
    // "la forma del colpo" parla dei colpi di braccio: non vale per una schivata o un calcio
    if (it.key === 'kind' && !['straight', 'hook', 'uppercut', 'elbow'].includes(it.kind)) continue;
    const text = it.key === 'level' ? LEVEL_SECRETS[it.id] : SECRETS[it.key];
    // issue e cue: per verificare nelle ripetizioni dopo se l'hai applicato (lib/mmaSecretPath.js)
    if (text && !skip.includes(key)) return { key, id: it.id, text, issue: it.key, cue: it.text };
  }
  return null;
}

// Ripetizione pulita: il maestro insegna lo stesso un segreto nuovo (come in palestra quando lavori bene),
// così anche chi non sbaglia sale di grado. Solo segreti che la camera sa poi verificare:
// rotazione e gomito solo quando la camera li ha letti in quel colpo; niente forma/lato/equilibrio (si imparano solo da un errore vero).
const TEACHABLE = { straight: ['extend', 'return', 'guard', 'rotate'], hook: ['return', 'guard', 'elbow', 'rotate'], uppercut: ['return', 'guard', 'rotate'], elbow: ['guard'], kick: ['kickGuard'], teep: ['kickGuard'], knee: ['kickGuard'] };
// La camera ha misurato davvero questo punto in questo colpo? Serve a insegnare un segreto e a verificarlo:
// senza misura un errore «assente» non vuol dire applicato (telefono di fronte = rotazione mai vista).
export function measured(key, mv) {
  const g = mv?.gesture;
  if (!g || g.reason === 'gap') return false;
  if (key === 'kind') return Boolean(g.kind && !['strike', 'unclear'].includes(g.kind) && !g.unsure);
  if (key === 'side') return g.side === 'lead' || g.side === 'rear';
  if (key === 'level') return Boolean(g.level);
  if (key === 'rotate') return Boolean(g.profileVerified ?? g.sideOn) && g.reason !== 'again' && Number.isFinite(g.rotation) && EXPECT[mv.id]?.side === 'rear';
  if (key === 'extend') {
    const reach = g.reachRatio ?? ((g.profileVerified ?? g.sideOn) ? g.maxExt : null);
    return !g.hit && Number.isFinite(reach) && reach >= 0.5;
  }
  if (key === 'elbow') return Number.isFinite(g.peakElbowGap) && g.peakElbowGap >= 0 && g.limb !== 'leg';
  if (key === 'return') return (g.reason == null || g.reason === 'return') && Number.isFinite(g.returnMs) && !mv.returnBusy;
  if (key === 'guard') return Boolean(g.guardDip) || Number.isFinite(g.guardRatio);
  if (key === 'kickGuard') return Number.isFinite(g.limb === 'leg' ? g.guardRatio : g.bothGuard);
  if (key === 'lean') return Number.isFinite(g.lean);
  return false;
}
export function teachNextSecret(result, { skip = [] } = {}) {
  const moves = (result?.moves || []).filter((mv) => mv.status !== 'guided');
  if (!moves.length || !moves.every((mv) => mv.gesture && mv.status === 'ok' && !mv.issues.length)) return null;
  // prima l'altezza giusta dei colpi al corpo e dei calci (il segreto più specifico), poi gli altri
  for (const mv of moves) if (LEVEL_SECRETS[mv.id] && measured('level', mv) && !skip.includes(`level:${mv.id}`)) return { key: `level:${mv.id}`, id: mv.id, text: LEVEL_SECRETS[mv.id], issue: 'level', cue: '', fresh: true };
  for (const mv of moves) {
    for (const key of TEACHABLE[(mv.expected || EXPECT[mv.id])?.kind] || []) if (!skip.includes(key) && measured(key, mv)) return { key, id: mv.id, text: SECRETS[key], issue: key, cue: '', fresh: true };
  }
  return null;
}

// ── Colpo singolo (allenamento libero): quale tecnica era e cosa correggere ──
export function identifyMove(g) {
  if (!g) return null;
  const lead = g.side === 'lead';
  switch (g.kind) {
    case 'strike': return lead ? 'jab' : 'cross'; // tipo non deciso: il colpo base di quel braccio
    case 'straight': return g.level === 'body' ? (lead ? 'jab' : 'bodyCross') : lead ? 'jab' : 'cross';
    case 'hook': return g.level === 'body' ? (lead ? 'bodyHook' : 'rearHook') : lead ? 'hook' : 'rearHook';
    case 'uppercut': return lead ? 'uppercut' : 'rearUppercut';
    case 'elbow': return lead ? 'leadElbow' : 'rearElbow';
    case 'knee': return 'rearKnee';
    case 'teep': return 'teep';
    case 'kick': return lead ? 'switchKick' : g.level === 'head' ? 'headKick' : g.level === 'body' ? 'bodyKick' : 'lowKick';
    case 'check': return 'check';
    case 'slip': return 'slip';
    case 'roll': return 'roll';
    case 'parry': return 'parry';
    case 'feint': return 'feint';
    case 'level': return 'levelChange';
    case 'clinch': return 'clinch';
    default: return null;
  }
}

export function rateGesture(g) {
  // la mano che scende dritta (nessun pugno va giù in verticale pura) non è un colpo da contare
  if (g?.limb === 'arm' && (g.kind === 'drop' || (g.peakVec && g.peakVec[1] > 0.75 * Math.hypot(...g.peakVec)))) return null;
  // gomitata "da regole" (senza i tuoi esempi): incerta, conta come il colpo base di quel braccio
  if (g?.limb === 'arm' && g.kind === 'elbow' && !g.move) g = { ...g, kind: 'strike' };
  const id = identifyMove(g);
  if (!id) return null;
  const issues = qualityIssues(id, EXPECT[id], g);
  return { id, issues, score: Math.max(0, 100 - issues.reduce((s, it) => s + it.pts * 2, 0)) };
}

// Quale colpo conta per velocità e record. Tipo non deciso: vale solo se la combo ha un solo colpo per quel braccio,
// altrimenti null (si mostrano i km/h, ma niente grado né record: sarebbero di un altro colpo).
const PUNCH_KINDS = ['straight', 'hook', 'uppercut'];
export function strikeIdFor(g, moves = []) {
  if (!g) return null;
  if (g.move) return g.move;
  if (g.limb !== 'arm' || !(g.kind === 'strike' || g.kind === 'elbow' || g.unsure)) return identifyMove(g);
  const same = [...new Set(moves.filter((id) => EXPECT[id]?.side === g.side && PUNCH_KINDS.includes(EXPECT[id].kind)))];
  return same.length === 1 ? same[0] : null;
}

// ── Insegnamento: un gesto fatto su richiesta diventa un tuo esempio ──
export const limbOf = (moveId) => (['kick', 'teep', 'knee', 'check'].includes(EXPECT[moveId]?.kind) ? 'leg' : 'arm');
export const roleOf = (moveId) => EXPECT[moveId]?.side || 'lead';
// Il colpo giusto per l'esempio: braccio giusto, traiettoria dal motore 2D
export function teachSample(moveId, g) {
  if (!g || g.limb !== 'arm' || limbOf(moveId) !== 'arm' || g.side !== roleOf(moveId) || !Array.isArray(g.path) || g.path.length < 4) return null;
  const r3 = (x) => Math.round(x * 1000) / 1000;
  return { move: moveId, arm: g.side, path: g.path.map(([x, y]) => [r3(x), r3(y)]), reach: r3(g.reach), dur: Math.round(g.dur || 0), ...(hasFeatures(g.f) ? { f: g.f } : {}) };
}
