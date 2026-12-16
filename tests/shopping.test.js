// Spesa della domenica su Telegram e gusti conservati (lib/cutReminders.js, src/utils/shopping.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanMenu, cutCommand, likesText, saveCutState, shoppingText } from '../lib/cutReminders.js';
import { shoppingList } from '../src/utils/shopping.js';
import { applyMenu16 } from '../src/utils/mealPrefs.js';
import { deviceCode } from '../lib/telegramDevice.js';

test('domenica 13 dicembre arriva la spesa della settimana 12, dopo la 16 più niente', () => {
  const text = shoppingText(null, '2026-12-13');
  assert.match(text, /settimana 12/);
  assert.match(text, /petto di pollo — 650 g/);
  assert.ok(text.length < 4096, 'oltre 4096 caratteri Telegram rifiuta il messaggio');
  assert.match(shoppingText({ menu: { people: 2 } }, '2026-12-13'), /2 persone[\s\S]*petto di pollo — 1,3 kg/);
  assert.ok(shoppingText(null, '2027-01-10').includes('settimana 16'));
  assert.equal(shoppingText(null, '2027-01-17'), null);
  assert.equal(shoppingText(null, '2026-09-27'), null);
});

test('la spesa somma anche i pasti fissi e mette ogni cosa nel suo reparto', () => {
  for (const week of applyMenu16()) {
    const { groups } = shoppingList(week);
    const all = groups.flatMap(([, rows]) => rows.map(([name]) => name));
    assert.equal(new Set(all).size, all.length, 'nomi doppi');
    assert.ok(all.includes('frutta fresca') && all.includes('latte scremato'));
    const veg = groups.find(([title]) => title.includes('verdura'))[1].map(([name]) => name);
    assert.ok(!veg.some((name) => /emmental|brodo/.test(name)));
  }
});

test('dal telefono passano solo piatti, pasti e voti che esistono', () => {
  const menu = cleanMenu({ prefs: { 'dal-makhani-pollo-tikka': 'super', inventato: 'up', 'cannolo-in-tazza-ricotta-e-cacao': '<b>' }, picks: { 'x-y': 'z' }, people: 99 });
  assert.deepEqual(menu, { prefs: { 'dal-makhani-pollo-tikka': 'super' }, picks: {}, people: 1 });
  assert.match(likesText(menu.prefs), /⭐ <b>1<\/b>/);
  assert.match(likesText({}), /Non ho ancora voti/);
});

test('i voti restano per sempre anche se un telefono vuoto manda il suo stato', async () => {
  const db = new Map(), sent = [];
  const before = { fetch: globalThis.fetch, env: { ...process.env } };
  Object.assign(process.env, { SHADOW_BOT_TOKEN: '1:test', SHADOW_BOT_CHAT_ID: '264863579', KV_REST_API_URL: 'https://kv.test', KV_REST_API_TOKEN: 'x' });
  globalThis.fetch = async (url, init) => {
    const get = String(url).match(/\/get\/(.+)$/);
    if (get) return { ok: true, json: async () => ({ result: db.get(decodeURIComponent(get[1])) ?? null }) };
    for (const c of JSON.parse(init.body)) { sent.push(c); db.set(c[1], c[2]); }
    return { ok: true, json: async () => [{ result: 'OK' }] };
  };
  const post = async (menu) => {
    let out;
    const res = { setHeader() {}, status: () => res, json: (v) => { out = v; return res; }, end: () => res };
    await saveCutState({ method: 'POST', headers: { origin: 'https://solo-levelling-steel.vercel.app', host: 'solo-levelling-steel.vercel.app', 'x-solo-key': deviceCode('264863579') }, body: { chat_id: '264863579', menu } }, res);
    return out;
  };
  try {
    await post({ prefs: { 'dal-makhani-pollo-tikka': 'super' }, people: 2 });
    const empty = await post({ prefs: {} });
    assert.deepEqual(empty.likes, { 'dal-makhani-pollo-tikka': 'super' });
    const kept = await post({ prefs: { 'cannolo-in-tazza-ricotta-e-cacao': 'up' }, removed: ['dal-makhani-pollo-tikka', 'cannolo-in-tazza-ricotta-e-cacao'] });
    assert.deepEqual(kept.likes, { 'cannolo-in-tazza-ricotta-e-cacao': 'up' }, 'un voto tolto a mano sparisce, uno rimesso resta');
    const saves = sent.filter((c) => c[1] === 'cut_likes:264863579');
    assert.equal(saves.length, 2);
    assert.ok(!saves[0].includes('EX'), 'i gusti non devono scadere');
    assert.match(await cutCommand('gusti', '264863579'), /👍/);
  } finally { globalThis.fetch = before.fetch; process.env = before.env; }
});
