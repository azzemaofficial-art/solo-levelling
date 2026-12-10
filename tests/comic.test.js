// Fumetto della Home: capitoli, vignette, serie di giorni e gettoni (src/utils/comic.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, CHEST_TICKETS, COMIC_START, WELCOME_TICKETS, chapterOf, dayStreak, sessionCards, ticketsOf, weekScore } from '../src/utils/comic.js';

test('otto capitoli coprono le sedici settimane, due per capitolo', () => {
  assert.equal(CHAPTERS.length, 8);
  assert.deepEqual([...new Set(Array.from({ length: 16 }, (_, i) => chapterOf(i)))], [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('la serie conta i giorni di fila e la domenica non la spezza', () => {
  const now = new Date('2026-12-10T12:00:00'); // giovedì
  const log = ['2026-12-10', '2026-12-09', '2026-12-08', '2026-12-07', '2026-12-05'].map((date) => ({ date }));
  assert.equal(dayStreak(log, now), 5);
  assert.equal(dayStreak([{ date: '2026-12-01' }], now), 0);
});

test('i gettoni vengono solo dalle sedute, dalle casse e dal benvenuto, mai sotto zero', () => {
  assert.equal(ticketsOf({}, []), WELCOME_TICKETS);
  assert.equal(ticketsOf({ chests: { 11: true }, spent: 2 }, [{ date: COMIC_START }]), WELCOME_TICKETS + CHEST_TICKETS + 1 - 2);
  assert.equal(ticketsOf({}, [{ date: '2026-11-01' }]), WELCOME_TICKETS);
  assert.ok(ticketsOf({ spent: 99 }, []) >= 0);
});

test('la seduta guidata alterna le superserie e riposa dopo la coppia', () => {
  const cards = sessionCards([['Camminata', '8 min', { block: 'Riscaldamento' }], ['Chest', '3 × 6–10', { block: 'Superserie 1' }], ['Rematore', '2 × 8 / lato', { block: 'Superserie 1' }], ['Nordic', '2 × 4', { block: 'Protezione' }]]);
  assert.deepEqual(cards.map((c) => `${c.name[0]}${c.set}/${c.rest}`), ['C1/0', 'C1/0', 'R1/75', 'C2/0', 'R2/75', 'C3/75', 'N1/60', 'N2/60']);
  assert.equal(cards[0].seconds, 480);
  assert.equal(cards[1].dose, '6–10');
});

test('il punteggio della settimana non va mai oltre il totale', () => {
  const p = (type, done, rest = false) => ({ done, rest, session: { type } });
  const week = [p('calcio', true), p('strength', true), p('optional', false), p('calcio', false), p('rest', false, true)];
  assert.deepEqual(weekScore(week), { done: 2, planned: 3 });
  week[2].done = true; // MMA facoltativa fatta: sale anche il totale
  assert.deepEqual(weekScore(week), { done: 3, planned: 4 });
});
