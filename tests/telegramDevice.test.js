import assert from 'node:assert/strict';
import test from 'node:test';
import { deviceCode, trustedDevice } from '../lib/telegramDevice.js';
import { saveCutState } from '../lib/cutReminders.js';
import claimImport from '../api/telegram/claim-import.js';
import { EMANUELE_CHAT_ID, ALESSANDRO_CHAT_ID } from '../src/utils/fuelPlan.js';

Object.assign(process.env, {
  SHADOW_BOT_TOKEN: '123:prova', SHADOW_BOT_CHAT_ID: `${EMANUELE_CHAT_ID},${ALESSANDRO_CHAT_ID}`,
  KV_REST_API_URL: 'https://kv.prova', KV_REST_API_TOKEN: 'kv',
});
const origin = 'https://solo-levelling-steel.vercel.app';
const reply = () => ({ setHeader() {}, status(n) { this.code = n; return this; }, json(v) { this.body = v; return this; }, end() { return this; } });
// Conta le chiamate al cloud: senza codice non deve partirne nessuna.
const cloud = (answer) => { const calls = []; globalThis.fetch = async (url, init) => { calls.push(init?.body); return { ok: true, status: 200, json: async () => answer(init) }; }; return calls; };

test('il numero pubblico da solo non basta: serve il codice della stessa persona', async () => {
  const code = deviceCode(ALESSANDRO_CHAT_ID);
  assert.match(code, /^[a-f0-9]{24}$/);
  assert.equal(await trustedDevice({ headers: {} }, ALESSANDRO_CHAT_ID), false);
  assert.equal(await trustedDevice({ headers: { 'x-solo-key': code } }, ALESSANDRO_CHAT_ID), true);
  assert.equal(await trustedDevice({ headers: { 'x-solo-key': code } }, EMANUELE_CHAT_ID), false);
  assert.equal(await trustedDevice({ headers: { 'x-solo-key': code } }, 'abc'), false);
});

test('il telefono di Emanuele abbinato al cloud personale passa anche senza codice', async () => {
  const calls = cloud(() => ({ result: ['dispositivo-1'] }));
  const cookie = '__Host-solo-backup=' + 'a'.repeat(64);
  assert.equal(await trustedDevice({ headers: { cookie } }, EMANUELE_CHAT_ID), true);
  assert.equal(calls.length, 1);
  assert.equal(await trustedDevice({ headers: { cookie } }, ALESSANDRO_CHAT_ID), false);
});

test('senza codice la coda Telegram non si legge e non si svuota', async () => {
  const calls = cloud(() => [{ result: ['{"type":"meal","kcal":500}'] }, { result: 1 }]);
  const res = reply();
  await claimImport({ method: 'POST', headers: { origin }, query: { chat_id: ALESSANDRO_CHAT_ID } }, res);
  assert.equal(res.code, 401);
  assert.deepEqual(res.body.items, []);
  assert.equal(calls.length, 0);

  const ok = reply();
  await claimImport({ method: 'POST', headers: { origin, 'x-solo-key': deviceCode(ALESSANDRO_CHAT_ID) }, query: { chat_id: ALESSANDRO_CHAT_ID } }, ok);
  assert.equal(ok.code, 200);
  assert.equal(ok.body.items[0].kcal, 500);
});

test('senza codice nessuno può cancellare i voti del menu', async () => {
  const calls = cloud(() => ({ result: null }));
  const res = reply();
  await saveCutState({ headers: { origin }, body: { chat_id: ALESSANDRO_CHAT_ID, menu: { prefs: {}, removed: ['piadina'] } } }, res);
  assert.equal(res.code, 401);
  assert.equal(calls.length, 0);
});
