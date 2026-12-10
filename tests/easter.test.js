// Easter egg (src/easter/eggs.js): elenco, scene, regole di scoperta, pausa e salvataggio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { BGS, COOLDOWN_MS, EGGS, LAYERS, STORAGE_KEY, createGate, daysToDoomsday, markFound, matchCode, matchFingers, matchHold, matchShake, matchTap, matchWord, readFound, sfxOf, surpriseEgg } from '../src/easter/eggs.js';

const file = (path) => new URL(`../${path}`, import.meta.url);
const css = readFileSync(file('src/styles/eggs.css'), 'utf8');
const fakeStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

test('50 uova con id unici, indizio e spiegazione: 30 anime, 8 eroi, 12 Doomsday', () => {
  assert.equal(EGGS.length, 50);
  assert.equal(new Set(EGGS.map((e) => e.id)).size, 50);
  assert.equal(new Set(EGGS.map((e) => e.title)).size, 50);
  for (const e of EGGS) for (const k of ['title', 'hint', 'how']) assert.ok(e[k].trim().length > 5, `${e.id}: ${k} vuoto`);
  const count = (theme) => EGGS.filter((e) => e.theme === theme).length;
  assert.deepEqual([count('anime'), count('eroi'), count('doom')], [30, 8, 12]);
});

test('ogni scena esiste: sfondo, pezzi e disegni ci sono davvero, e sono tutte diverse', () => {
  for (const e of EGGS) {
    const s = e.scene;
    assert.ok(BGS.includes(s.bg) && css.includes(`.egg-bg-${s.bg}{`), `${e.id}: sfondo ${s.bg}`);
    assert.ok(s.layers.length >= 1 && s.sfx && /^#[0-9A-F]{6}$/i.test(s.tint), `${e.id}: scena incompleta`);
    for (const l of s.layers) assert.ok(l in LAYERS && css.includes(`.egg-l-${l}`), `${e.id}: manca il pezzo ${l}`);
    if (s.art) assert.ok(existsSync(file(`public/fumetto/${s.art}.webp`)), `${e.id}: manca il disegno ${s.art}`);
    if (s.tone) assert.ok(css.includes(`.egg-tone-${s.tone}{`), `${e.id}: tono ${s.tone}`);
  }
  assert.equal(new Set(EGGS.map((e) => JSON.stringify(e.scene))).size, 50);
  for (const l of Object.keys(LAYERS)) assert.ok(EGGS.some((e) => e.scene.layers.includes(l)), `pezzo mai usato: ${l}`);
});

test('ogni uovo si può scoprire con il suo gesto, anche quando gli altri 49 sono già scoperti', () => {
  const at = { notte: new Date(2026, 5, 1, 1, 0), 333: new Date(2026, 5, 1, 3, 33), 1818: new Date(2026, 5, 1, 18, 18), giorno: new Date(2026, 11, 18, 12, 0) };
  for (const e of EGGS) {
    const t = e.trigger, ctx = { found: EGGS.map((x) => x.id).filter((id) => id !== e.id), n: t.min || 0, now: at[t.when] || new Date(2026, 5, 1, 12, 0) };
    const got = t.tap ? matchTap(t.tap, t.times || 1, ctx) : t.hold ? matchHold(t.hold, ctx) : t.code ? matchCode(t.code, ctx)
      : t.word ? matchWord(`una nota, ${t.word.toUpperCase()}`, ctx) : t.fingers ? matchFingers(t.fingers, ctx) : t.shake ? matchShake(ctx) : t.call ? e.id : null;
    assert.equal(got, e.id, `${e.id} non si raggiunge`);
  }
});

test('i gesti sbagliati non aprono niente e i tocchi in più valgono la soglia più alta', () => {
  const noon = { now: new Date(2026, 5, 1, 12, 0) };
  assert.equal(matchTap('logo', 3, noon), null); // di giorno tre tocchi non bastano
  assert.equal(matchTap('logo', 8, noon), 'zaap');
  assert.equal(matchTap('pugno', 25, noon), 'martello');
  assert.equal(matchTap('serie', 1, { ...noon, n: 6 }), null);
  assert.equal(matchTap('contatore', 1, { ...noon, n: 24 }), null);
  assert.equal(matchTap('sconosciuto', 99, noon), null);
  assert.equal(matchCode('UUDD'), null);
  assert.equal(matchWord('sette banani'), null);
  assert.equal(matchWord('doomsday'), 'tuoni');
  assert.equal(matchWord('HAAAAAAA!'), 'onda');
  assert.equal(matchWord(''), null);
});

test('la pausa tra due uova dura 10 secondi; «Rivedi» la salta', () => {
  assert.equal(COOLDOWN_MS, 10000);
  const gate = createGate();
  assert.equal(gate(1000), true);
  assert.equal(gate(5000), false);
  assert.equal(gate(10999), false);
  assert.equal(gate(11000), true);
  assert.equal(gate(12000, true), true);
  assert.equal(gate(21999), false);
});

test('le scoperte si salvano una volta sola, nella chiave nuova', () => {
  const storage = fakeStorage();
  assert.deepEqual(readFound(storage), []);
  assert.equal(markFound('boom', storage).isNew, true);
  assert.equal(markFound('boom', storage).isNew, false);
  assert.equal(markFound('non-esiste', storage).isNew, false);
  assert.deepEqual(markFound('doki', storage).found, ['boom', 'doki']);
  assert.equal(storage.getItem(STORAGE_KEY), '["boom","doki"]');
  storage.setItem(STORAGE_KEY, '["boom","boom","finto"]');
  assert.deepEqual(readFound(storage), ['boom']);
  storage.setItem(STORAGE_KEY, 'rotto{');
  assert.deepEqual(readFound(storage), []);
});

test('il conto alla rovescia arriva al 18 dicembre 2026 e poi si ferma a zero', () => {
  const countdown = EGGS.find((e) => e.id === 'countdown');
  assert.equal(daysToDoomsday(new Date(2026, 11, 10, 23, 0)), 8);
  assert.equal(sfxOf(countdown, new Date(2026, 11, 17, 9, 0)), '-1 GIORNO');
  assert.equal(sfxOf(countdown, new Date(2026, 11, 18, 9, 0)), 'È ORA!');
  assert.equal(daysToDoomsday(new Date(2027, 0, 5)), 0);
});

test('nessun nome ufficiale, nessuna regola CSS vietata, e il LEGGIMI elenca tutte le uova', () => {
  const text = JSON.stringify(EGGS).toLowerCase();
  for (const name of ['marvel', 'avengers', 'latveria', 'kamehame', 'omae', 'thor', 'hulk', 'spider', 'victor']) assert.ok(!text.includes(name), `nome ufficiale: ${name}`);
  assert.ok(!/overflow-x:\s*clip|\.cut-page/.test(css));
  const doc = readFileSync(file('src/easter/LEGGIMI.md'), 'utf8');
  for (const e of EGGS) assert.ok(doc.includes(e.title) && doc.includes(e.how), `LEGGIMI senza ${e.id}`);
});

test('sorpresa: prima le scene mai viste, mai quelle a orario, e funziona anche con tutte scoperte', () => {
  const free = EGGS.filter((e) => !e.trigger.when).map((e) => e.id);
  assert.equal(surpriseEgg(free.slice(1), () => 0.99), free[0]);
  for (const r of [0, 0.5, 0.999]) assert.ok(free.includes(surpriseEgg([], () => r)));
  assert.ok(free.includes(surpriseEgg(EGGS.map((e) => e.id), () => 0.5)));
});
