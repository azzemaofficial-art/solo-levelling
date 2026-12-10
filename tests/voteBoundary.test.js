import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanMenu } from '../lib/cutReminders.js';
import { massaWeeks } from '../src/data/menuMassa.js';
import { menu16Weeks } from '../src/data/menu16.js';

// I voti restano sul bot «per sempre»: se il filtro del server ne scarta uno, dopo una reinstallazione è perso.
const rateable = (weeks) => [...new Set(weeks.flat().flatMap((day) => day.slots).filter((slot) => slot.family).map((slot) => slot.id))];

for (const [name, weeks] of [['menu 16 settimane', menu16Weeks], ['piano massa', massaWeeks]]) {
  test(`voti: ogni piatto votabile del ${name} supera il filtro del server`, () => {
    const ids = rateable(weeks);
    assert.ok(ids.length > 0);
    const kept = cleanMenu({ prefs: Object.fromEntries(ids.map((id) => [id, 'down'])) }).prefs;
    assert.deepEqual(ids.filter((id) => kept[id] !== 'down'), []);
  });
}

test('voti: valori inventati e piatti inesistenti restano fuori', () => {
  const kept = cleanMenu({ prefs: { 'extra-yogurt-avena': 'constructor', 'piatto-che-non-esiste': 'up', __proto__: 'up' } }).prefs;
  assert.deepEqual(Object.keys(kept), []);
});
