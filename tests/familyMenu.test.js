import test from 'node:test';
import assert from 'node:assert/strict';
import { menu16Weeks } from '../src/data/menu16.js';
import { massaDishes, massaWeeks } from '../src/data/menuMassa.js';
import { alternativesFor, applyMenu16, familyMassMenu, pickKey } from '../src/utils/mealPrefs.js';
import { validFamilyValue } from '../src/data/familyMenuFields.js';
import { sharedFamilyMenu } from '../lib/familyMenu.js';

test('il menu di Alessandro segue i piatti effettivi anche a cena prima del calcio, con la dose massa', () => {
  const slot = menu16Weeks[3][0].slots.find(s => s.label.startsWith('Cena'));
  const alternatives = alternativesFor(slot);
  const picks = { [pickKey(9, 0, slot.label)]: alternatives[0].id };
  const prefs = { [menu16Weeks[3][2].slots[1].id]: 'down', [alternatives[1].id]: 'super' };
  const source = applyMenu16(prefs, picks);
  const family = familyMassMenu(massaWeeks, prefs, picks);
  for (const [w, week] of family.entries()) for (const [d, day] of week.entries()) {
    day.slots.forEach((s, i) => {
      const base = massaWeeks[w][d].slots[i];
      if (!base.family || base.family === 'extra') return assert.equal(s, base);
      const owner = source[w][d].slots.find(m => (m.plannedId || m.id) === base.id &&
        m.label.split(' · ')[0] === base.label.split(' · ')[0]);
      assert.equal(s.id, owner.id);
      assert.equal(s.meal, massaDishes.find(dish => dish.id === s.id && dish.phase === s.phase).meal);
    });
  }
  assert.equal(family[3][0].slots.find(s => s.label === 'Cena').id, alternatives[0].id);
  assert.notEqual(family[3][2].slots[1].id, menu16Weeks[3][2].slots[1].id);
});

test('solo i voti noti e le alternative della stessa famiglia possono entrare nella condivisione', () => {
  const meal = menu16Weeks[3][0].slots.find(s => s.label.startsWith('Cena'));
  const field = 's:' + pickKey(9, 0, meal.label);
  assert.ok(validFamilyValue('v:bananaBread','up'));
  assert.ok(validFamilyValue('v:bananaBread',''));
  assert.ok(validFamilyValue(field,alternativesFor(meal)[0].id));
  assert.ok(validFamilyValue(field,''));
  for (const [key, val] of [['v:bananaBread','arbitrary'], ['v:__proto__','down'], [field,'bananaBread'], ['s:9-0-NonEsiste', ''], ['progress','private']])
    assert.equal(validFamilyValue(key, val),false);
});

test('il link di lettura non ammette scritture e non può revocare il menu', async () => {
  const view = '1'.repeat(64);
  for (const body of [{ view, changes:[['v:bananaBread','0','down']] }, { view, close:true }, { view, edit:view }, { edit:'invalid' }]) {
    const response = { setHeader() {}, status(code) { this.code = code; return this; }, json() {} };
    await sharedFamilyMenu({ method:'POST', headers:{ origin:'https://solo-levelling-steel.vercel.app' }, body }, response);
    assert.equal(response.code,400);
  }
});
