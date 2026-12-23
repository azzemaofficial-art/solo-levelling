// Controllo della tecnica: misure della figura 3D nel momento del colpo,
// confrontate con le regole che il coach insegna. Unità ≈ cm, testa a 150.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COMBOS } from '../src/data/mmaCombos.js';
import { MOVES, comboKeys } from '../src/data/mmaMoves.js';
import { lessons } from '../src/mma/lessons.js';
import { POSES, sampleKeys, timelineDuration } from '../src/mma/skeleton.js';
import { rigPose } from '../src/mma/rig.js';
import { studyMove } from '../src/mma/focus.js';

const at = (k) => rigPose({ pose: POSES[k], poseKey: k });
const B = at('base');
const deg = (a, b, c) => a.clone().sub(b).angleTo(c.clone().sub(b)) * 180 / Math.PI;
const shin = (s) => s.knee.y + 0.7 * (s.foot.y - s.knee.y); // punto della tibia che colpisce
const turn = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

test('Diretti: braccio disteso, palmo giù, l’altra mano alla guancia', () => {
  for (const [k, i] of [['jab', 0], ['cross', 1]]) {
    const p = at(k), s = p.sides[i];
    assert.ok(s.hand.distanceTo(s.shoulder) / 68 > 0.95 && deg(s.shoulder, s.elbow, s.hand) > 160, k);
    assert.ok(s.palm.y < -0.9, k);
    assert.ok(p.sides[1 - i].hand.distanceTo(p.head) < 26, k);
  }
});

test('Ganci: braccio a circa 90 gradi e gomito all’altezza del pugno', () => {
  for (const [k, i] of [['hook', 0], ['rearHook', 1]]) {
    const s = at(k).sides[i], a = deg(s.shoulder, s.elbow, s.hand);
    assert.ok(a > 80 && a < 100, `${k} ${a}`);
    assert.ok(Math.abs(s.elbow.y - s.hand.y) <= 5 && s.hand.y > s.shoulder.y, k);
  }
});

test('Montanti: pugno al mento, avambraccio verticale, carica corta', () => {
  for (const [k, load, i] of [['uppercut', 'upperLoad', 0], ['rearUpper', 'rearUpperLoad', 1]]) {
    const s = at(k).sides[i], a = deg(s.shoulder, s.elbow, s.hand);
    assert.ok(a > 70 && a < 95 && s.hand.y - s.elbow.y > 25, k);
    assert.ok(s.hand.y - s.shoulder.y > 15 && s.hand.y - s.shoulder.y < 30, k);
    assert.ok(s.palm.x < -0.9, k);
    // il pugno scende poco prima di salire: una carica lunga si vede arrivare
    assert.ok(B.sides[i].hand.y - at(load).sides[i].hand.y < 30, load);
  }
});

test('Colpi al corpo: si scende con le gambe, non con la schiena', () => {
  for (const [k, i] of [['bodyHook', 0], ['bodyCross', 1]]) {
    const p = at(k);
    // bersaglio tra costole e stomaco, braccio quasi orizzontale: è il corpo che scende
    const {hand,shoulder} = p.sides[i];
    assert.ok(hand.y > B.pelvis.y + 8 && hand.y < B.neck.y - 30 && shoulder.y - hand.y < 18, k);
    const drop = B.pelvis.y - p.pelvis.y, headDrop = B.head.y - p.head.y;
    assert.ok(drop >= 12 && Math.abs(headDrop - drop) <= 3, k);
  }
});

test('Gomitate: braccio chiuso e gomito all’altezza del viso', () => {
  for (const [k, i] of [['leadElbow', 0], ['rearElbow', 1]]) {
    const s = at(k).sides[i];
    assert.ok(deg(s.shoulder, s.elbow, s.hand) < 40, k);
    assert.ok(s.elbow.y - s.shoulder.y > 5 && s.elbow.y - s.shoulder.y < 15, k);
  }
});

test('Calci circolari: gamba distesa, altezza giusta, perno e guardia', () => {
  // nel low kick il piede d'appoggio gira meno che nei calci alti
  for (const [k, lo, hi, pivot] of [['lowKick', 52, 68, 60], ['bodyKick', 85, 110, 80], ['headKick', 132, 150, 80]]) {
    const p = at(k), s = p.sides[1], support = p.sides[0];
    assert.ok(deg(s.hip, s.knee, s.foot) > 155, k);
    assert.ok(shin(s) >= lo && shin(s) <= hi, `${k} tibia a ${Math.round(shin(s))}`);
    assert.ok(support.footAngle > pivot, k); // punta girata, tallone verso il bersaglio
    assert.ok(support.foot.y > B.sides[0].foot.y, k); // sull'avampiede
    assert.ok(support.hand.distanceTo(p.head) < 40, k);
  }
});

test('Switch kick: piede d’appoggio girato come nei calci posteriori, ma a specchio', () => {
  const p = at('switchKick'), s = p.sides[0];
  assert.ok(p.sides[1].footAngle < -75 && deg(s.hip, s.knee, s.foot) > 155);
  assert.ok(shin(s) >= 80 && shin(s) <= 110, `tibia a ${Math.round(shin(s))}`);
});

test('Teep, ginocchiata e check', () => {
  const t = at('teep'), ts = t.sides[0];
  assert.ok(deg(ts.hip, ts.knee, ts.foot) > 155 && Math.abs(ts.foot.y - ts.hip.y) < 15);
  assert.ok(t.head.x < t.pelvis.x && turn(t.sides[1].footAngle, B.sides[1].footAngle) < 15);
  const k = at('rearKnee'), ks = k.sides[1];
  assert.ok(ks.knee.y > ks.hip.y && k.pelvis.x - B.pelvis.x > 20 && k.sides[0].foot.y > B.sides[0].foot.y);
  for (const p of [at('clinch'), k]) assert.ok(Math.abs(p.sides[0].elbow.z - p.sides[1].elbow.z) < 20);
  const c = at('check').sides[0];
  assert.ok(c.knee.y > c.hip.y + 10 && c.knee.z - c.hip.z > 15 && c.knee.distanceTo(c.elbow) < 20);
});

test('Nei colpi che girano, le anche partono prima delle spalle', () => {
  for (const id of ['cross', 'hook', 'rearHook', 'uppercut', 'rearUppercut', 'bodyHook', 'bodyCross', 'lowKick', 'bodyKick', 'headKick']) {
    const keys = comboKeys([id]), h = keys.findIndex((k) => k.curve === 'out');
    const t0 = timelineDuration(keys.slice(0, h)), dur = keys[h].move;
    const a = rigPose(sampleKeys(keys, t0)), z = rigPose(sampleKeys(keys, t0 + dur)), q = rigPose(sampleKeys(keys, t0 + dur / 4));
    assert.ok((q.waist - a.waist) / (z.waist - a.waist) >= (q.chest - a.chest) / (z.chest - a.chest), id);
  }
});

test('Ordine di partenza: piede, bacino, spalle e per ultimo il braccio o la gamba. Nel jab prima il pugno', () => {
  const line = (a, b) => Math.atan2(b.z - a.z, b.x - a.x) * 180 / Math.PI;
  const leg = { rearKnee: 1, teep: 0, lowKick: 1, bodyKick: 1, headKick: 1, switchKick: 0 };
  const arm = { jab: 0, cross: 1, hook: 0, rearHook: 1, uppercut: 0, rearUppercut: 1, bodyHook: 0, bodyCross: 1, leadElbow: 0, rearElbow: 1 };
  for (const [id, i] of Object.entries({ ...leg, ...arm })) for (const study of [true, false]) {
    const keys = study ? studyMove(id).keys : comboKeys([id]), h = keys.findIndex((k) => k.pose === MOVES[id].keys.find((m) => m.curve === 'out').pose);
    const t0 = timelineDuration(keys.slice(0, h)), path = [], sum = [0, 0, 0, 0];
    let prev;
    for (let t = 0; t <= keys[h].move; t += 1) {
      const p = rigPose(sampleKeys(keys, t0 + t)), s = p.sides[i];
      const now = [p.sides[id in leg ? 1 - i : i].footAngle, line(p.sides[0].hip, p.sides[1].hip), line(p.sides[0].shoulder, p.sides[1].shoulder),
        id in leg ? s.foot.clone().sub(s.hip) : s.hand.clone().sub(s.shoulder)];
      if (prev) now.forEach((x, j) => { sum[j] += j === 3 ? x.distanceTo(prev[j]) : turn(x, prev[j]); });
      prev = now; path.push([...sum]);
    }
    const [foot, hip, chest, limb] = sum.map((all, j) => all < 3 ? null : path.findIndex((x) => x[j] >= all / 2) / keys[h].move);
    if (id === 'jab') { assert.ok(limb < hip - .05 && limb < chest - .05, 'jab: prima il pugno'); continue; }
    const row = [foot, hip, chest, limb].filter((x) => x != null);
    assert.ok(row.every((x, j) => !j || x > row[j - 1] + .02), `${id} ${row.map((x) => x.toFixed(2))}`);
  }
});

test('Un tempo appena fuori da 0-1 per arrotondamento non fa sparire il braccio', () => {
  for (const blend of [-3e-16, 1 - 1e-16, 1 + 3e-16]) for (const [from, to] of [['lowRear', 'bodyCross'], ['bodyKickChamber', 'bodyKick'], ['leadSet', 'jab']])
    for (const s of rigPose({ pose: POSES[from], fromKey: from, poseKey: to, blend }).sides) assert.ok([...s.hand.toArray(), ...s.foot.toArray()].every(Number.isFinite), to);
});

test('Rotolamento: la testa passa sotto il gancio piegando le gambe, busto dritto', () => {
  const p = at('roll');
  assert.ok(B.head.y - p.head.y >= 15 && Math.abs((B.head.y - p.head.y) - (B.pelvis.y - p.pelvis.y)) <= 3);
  for (const s of p.sides) assert.ok(s.hand.distanceTo(p.head) < 30);
  assert.ok((at('duckIn').head.z - B.head.z) * (at('duckOut').head.z - B.head.z) < 0); // entra da un lato, esce dall'altro
});

test('Piedi: quanto gira ciascun piede nel colpo', () => {
  const t = (k, i) => turn(at(k).sides[i].footAngle, B.sides[i].footAngle);
  const up = (k, i) => at(k).sides[i].heel.y - B.sides[i].heel.y;
  assert.ok(t('jab', 0) < 3 && t('jab', 1) < 3, 'nel jab i piedi restano fermi');
  for (const k of ['cross', 'bodyCross', 'rearHook', 'rearUpper', 'rearElbow']) assert.ok(t(k, 1) >= 25 && t(k, 1) <= 50 && up(k, 1) > 2 && t(k, 0) < 3, k);
  for (const k of ['hook', 'bodyHook', 'leadElbow']) assert.ok(t(k, 0) >= 20 && t(k, 0) <= 40 && up(k, 0) > 2 && t(k, 1) < 3, k);
  assert.ok(t('uppercut', 0) >= 10 && t('uppercut', 0) < t('hook', 0), 'montante: perno più piccolo del gancio');
  assert.ok(t('lowKick', 0) < t('bodyKick', 0) && t('bodyKick', 0) < t('headKick', 0), 'più alto il calcio, più gira il piede');
  for (const k of ['slip', 'roll', 'duckIn', 'duckOut', 'feint']) assert.ok(t(k, 0) < 5 && t(k, 1) < 5, k); // nelle schivate i piedi quasi non girano
  assert.ok(Math.abs(Math.abs(B.sides[0].foot.z - B.sides[1].foot.z) - Math.abs(B.sides[0].shoulder.z - B.sides[1].shoulder.z)) < 4, 'guardia larga come le spalle');
});

test('Sprawl: gambe indietro e piedi sulle punte', () => {
  for (const s of at('sprawl').sides) assert.ok(s.foot.x < -70 && s.pitch < -0.6 && s.foot.y > B.sides[0].foot.y + 8);
  // «anche giù», ma senza cadere sulle ginocchia
  const p = at('sprawl');
  assert.ok(p.pelvis.y < 34 && p.sides.every((s) => s.knee.y > 9) && p.head.y > p.pelvis.y + 25);
});

test('Piedi in tutte le combo: non scivolano, non entrano nel pavimento, non si incrociano', () => {
  const STEP = new Set(['kickStep', 'leadStep', 'stepped', 'rearBack', 'sideStep', 'sideSet', 'switchStep', 'switchLift', 'switchKick', 'switchBack', 'doubleLeg', 'levelChange', 'sprawl', 'floorBrace', 'crouch']);
  const SWITCH = new Set(['switchStep', 'switchLift', 'switchKick', 'switchBack']);
  const order = Math.sign(B.sides[0].foot.z - B.sides[1].foot.z);
  const list = [...COMBOS.map((c) => [c.id, comboKeys(c.moves)]), ...Object.keys(MOVES).map((id) => [id, comboKeys([id])]), ...Object.entries(lessons)];
  for (const [name, keys] of list) {
    const total = timelineDuration(keys), slide = [0, 0];
    let prev = null;
    for (let ms = 0; ms <= total; ms += 16) {
      const f = sampleKeys(keys, ms), p = rigPose(f);
      p.sides.forEach((s, i) => {
        assert.ok(s.foot.y > 5.4, `${name} ${f.poseKey}: piede nel pavimento`);
        const q = prev?.sides[i], g = B.sides[i].ball.y + 1.5;
        if (q && !STEP.has(f.poseKey) && !STEP.has(f.fromKey) && s.ball.y < g && q.ball.y < g && !(s.lift > .02) && !(q.lift > .02))
          slide[i] += Math.hypot(s.ball.x - q.ball.x, s.ball.z - q.ball.z);
      });
      if (!SWITCH.has(f.poseKey)) assert.equal(Math.sign(p.sides[0].foot.z - p.sides[1].foot.z), order, `${name} ${f.poseKey}: piedi incrociati`);
      prev = p;
    }
    assert.ok(slide[0] < 3 && slide[1] < 3, `${name}: piede a terra che scivola ${slide.map(Math.round)}`);
  }
});

test('Rientro sulla stessa linea e mano di guardia mai sotto il mento nella 1-2-3', () => {
  for (const [hit, back, i] of [['jab', 'leadBack', 0], ['cross', 'crossBack', 1]]) {
    const h = at(hit), b = at(back);
    assert.ok(Math.abs((b.sides[i].hand.y - b.head.y) - (h.sides[i].hand.y - h.head.y)) <= 4, `${back}: la mano scende sotto la linea`);
    assert.ok(b.sides[i].hand.x - b.head.x < 0.55 * (h.sides[i].hand.x - h.head.x), `${back}: rientro fermo a metà`);
  }
  const keys = comboKeys(['jab', 'cross', 'hook']);
  for (let ms = 0; ms <= timelineDuration(keys); ms += 8) {
    const f = sampleKeys(keys, ms), p = rigPose(f);
    if (f.tag == null) continue;
    const guard = p.sides[f.tag === 1 ? 0 : 1].hand; // il mento è circa 11 sotto il centro della testa
    assert.ok(p.head.y - 11 - guard.y < 4, `${f.fromKey}→${f.poseKey}: mano di guardia sotto il mento`);
  }
});

test('Polso, catena e guardia: nessuno strappo e la mano resta fuori dalla testa', () => {
  for (const id of ['jab', 'cross', 'bodyCross', 'hook', 'rearElbow']) {
    const keys = comboKeys([id]);
    let last;
    for (let t = 0; t < timelineDuration(keys); t += 1000 / 60) {
      const now = rigPose(sampleKeys(keys, t)).sides.map((s) => {
        const along = s.hand.clone().sub(s.elbow).normalize();
        return s.palm.clone().addScaledVector(along, -s.palm.dot(along)).normalize();
      });
      if (last) now.forEach((p, i) => assert.ok(p.angleTo(last[i]) * 180 / Math.PI < 40, `${id} ${Math.round(t)}`));
      last = now;
    }
  }
  const slip = at('slip');
  assert.ok(slip.head.z - slip.sides[1].hand.z > 11);
});

test('Caviglie possibili: il tallone dietro si alza quando si scende, nel teep la pianta guarda avanti', () => {
  const ankle = (s) => {
    const a = s.footAngle * Math.PI / 180;
    const toe = s.foot.clone().set(Math.cos(s.pitch) * Math.cos(a), Math.sin(s.pitch), Math.cos(s.pitch) * Math.sin(a));
    return toe.angleTo(s.knee.clone().sub(s.foot)) * 180 / Math.PI;
  };
  for (const k of ['bodyHook', 'bodyCross', 'roll', 'crouch', 'levelChange', 'doubleLeg', 'floorBrace', 'sprawl'])
    for (const s of at(k).sides) assert.ok(ankle(s) > 48, k);
  for (const id of ['lowKick', 'bodyKick', 'headKick', 'switchKick', 'teep', 'check', 'rearKnee']) {
    const keys = comboKeys([id]);
    for (let t = 0; t < timelineDuration(keys); t += 16)
      for (const s of rigPose(sampleKeys(keys, t)).sides) assert.ok(ankle(s) < 141, `${id} ${t}`);
  }
  const teep = ankle(at('teep').sides[0]);
  assert.ok(teep > 78 && teep < 105);
});
