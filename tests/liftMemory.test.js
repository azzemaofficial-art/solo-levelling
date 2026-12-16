import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionCards } from '../src/utils/comic.js';
import { updateCutSnapshot, CUT_PLAN_KEY } from '../src/utils/cutSync.js';
import { backupLiftCount, confirmLifts, formatLift, liftFor, recordLift, splitLift } from '../src/utils/liftMemory.js';
import { mergedProgress, ownerKey } from '../src/utils/progressRecovery.js';

const slot = (week, day) => ({ week, day, currentWeek: 12 });
const name = 'Chest press alla Unica';
const chest = [name, '4 × 8', { trackLoad: true }];
const row = ['Rematore', '3 × 10', { block: 'Superserie 1' }];
const read = (saved, week) => liftFor(saved, slot(week), name);

test('la ricevuta della copia conta i carichi, esclude note e anteprime e non raddoppia i vecchi valori', () => {
  const saved = {
    lifts: { [name]: '15 kg × 10', Curl: '8 kg' },
    liftWeeks: { 10: { [name]: '15 kg × 10', Plank: '30 s' }, 12: { [name]: '22,5 kg', Rematore: '' } },
  };
  const data = { [CUT_PLAN_KEY]: JSON.stringify(saved) };
  assert.equal(backupLiftCount(data), 3);
  assert.equal(backupLiftCount({}), 0);
  assert.equal(backupLiftCount({ [CUT_PLAN_KEY]: '{' }), null);
});

test('kg decimali, regolazioni e annotazioni precedenti', () => {
  assert.equal(formatLift('12.5', '10 rip.'), '12,5 kg · 10 rip.');
  assert.deepEqual(splitLift('12,5 kg · 10 rip.'), { kg: '12,5', note: '10 rip.' });
  assert.deepEqual(splitLift('20KG × 8 sedile 3'), { kg: '20', note: '× 8 sedile 3' });
  assert.deepEqual(splitLift('16'), { kg: '16', note: '' });
  assert.deepEqual(splitLift('10 rip.'), { kg: '', note: '10 rip.' });
  assert.deepEqual(splitLift(formatLift('', '10')), { kg: '', note: '10' });
  for (const invalid of ['-2', '12,', '1,5.6', 'abc']) assert.equal(formatLift(invalid), null);
});

test('un appunto senza peso e le schede senza esercizi non inventano un carico', () => {
  const saved = recordLift({}, slot(12), name, formatLift('', '10'));
  assert.equal(read(saved, 12).note, '10');
  assert.equal(read(saved, 13).kg, '');
  assert.equal(confirmLifts(saved, slot(13), [chest]), saved);
  assert.equal(confirmLifts(saved, slot(13), null), saved);
});

test('riapertura, salto settimana e modifica con storico separato', () => {
  const saved = recordLift({}, slot(10), name, '15 kg × 10');
  const loaded = JSON.parse(JSON.stringify(saved));
  assert.equal(read(loaded, 12).kg, '15');
  assert.equal(read(loaded, 12).note, '');
  assert.equal(read(loaded, 12).prior.value, '15 kg × 10');
  assert.equal(read(loaded, 12).recorded, false);
  assert.deepEqual(loaded, saved);
  const changed = recordLift(loaded, slot(15), name, '22,5 kg');
  assert.equal(read(changed, 10).note, '× 10');
  assert.equal(read(changed, 14).kg, '15');
  assert.equal(read(changed, 16).kg, '22,5');
  assert.equal(read(changed, 9).kg, '');
  assert.equal(liftFor(changed, slot(16), 'Lat pulldown').kg, '');
});

test('la conferma della scheda e la seduta guidata usano solo gli esercizi mostrati', () => {
  const saved = { lifts: { [name]: '18 kg × 9', Rematore: '12 kg', Plank: '30 s' } };
  const shown = [chest, row, ['Plank', '30 s']];
  assert.deepEqual(sessionCards(shown).filter(c => c.set === 1).map(c => c.load), [true, true, false]);
  const light = confirmLifts(saved, slot(12), [chest]);
  assert.deepEqual(light.liftWeeks[12], { [name]: '18 kg' });
  const modified = recordLift(light, slot(13), name, '19 kg · 9 rip.');
  const full = confirmLifts(modified, slot(13), shown);
  assert.deepEqual(full.liftWeeks[13], { [name]: '19 kg · 9 rip.', Rematore: '12 kg' });
  assert.equal(read(full, 11).kg, '');
  assert.equal(read(full, 12).kg, '18');
  assert.equal(read(full, 14).kg, '19');
});

test('lo stesso esercizio in giorni diversi del piano massa ricorda il peso in ordine di seduta', () => {
  const tue = recordLift({}, slot(12, 1), name, '10 kg');
  const sat = recordLift(tue, slot(12, 5), name, '15 kg');
  assert.equal(liftFor(sat, slot(12, 3), name).kg, '10');
  assert.equal(liftFor(sat, slot(13, 1), name).kg, '15');
  assert.equal(liftFor(sat, slot(12, 1), name).kg, '10');
});

test('due schede aperte e ripristino da backup conservano gli altri esercizi e il valore locale', () => {
  const before = recordLift({}, slot(12), name, '15 kg');
  const after = recordLift(before, slot(12), name, '20 kg');
  const stored = recordLift(recordLift(before, slot(12), 'Rematore', '12 kg'), slot(11), name, '14 kg');
  const merged = updateCutSnapshot(before, after, stored);
  assert.deepEqual(merged.liftWeeks, { 11: { [name]: '14 kg' }, 12: { [name]: '20 kg', Rematore: '12 kg' } });
  const data = (plan) => ({ [ownerKey]: 'a', [CUT_PLAN_KEY]: JSON.stringify(plan) });
  const restored = mergedProgress(data(after), [{ data: data(stored) }], 'a');
  assert.deepEqual(JSON.parse(restored[CUT_PLAN_KEY]).liftWeeks, merged.liftWeeks);
});
