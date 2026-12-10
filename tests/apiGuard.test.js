import test from 'node:test';
import assert from 'node:assert/strict';
import { guardApi } from '../lib/apiGuard.js';

const SITE = process.env.SITE_URL || 'https://solo-levelling-steel.vercel.app';
let n = 0;
// Ogni richiesta ha un IP suo: il limite al minuto non entra in questi test.
const ask = (headers) => {
  const res = { code: 200, status(code) { this.code = code; return this; }, json() { return this; } };
  const ok = guardApi({ headers: { 'x-forwarded-for': `10.0.0.${++n}`, ...headers } }, res);
  return { ok, code: res.code };
};

test('apiGuard: passa la richiesta che arriva dal sito (Origin o Referer)', () => {
  assert.equal(ask({ origin: SITE }).ok, true);
  assert.equal(ask({ referer: SITE + '/?recupera' }).ok, true);
});

test('apiGuard: un dominio che comincia come il sito non passa', () => {
  assert.deepEqual(ask({ origin: SITE + '.evil.example' }), { ok: false, code: 401 });
  assert.deepEqual(ask({ referer: SITE + '.evil.example/pagina' }), { ok: false, code: 401 });
  assert.deepEqual(ask({ origin: SITE + '@evil.example' }), { ok: false, code: 401 });
});

test('apiGuard: senza Origin, con Origin malformato o di un altro sito risponde 401', () => {
  assert.deepEqual(ask({}), { ok: false, code: 401 });
  assert.deepEqual(ask({ origin: 'null' }), { ok: false, code: 401 });
  assert.deepEqual(ask({ origin: 'https://example.com' }), { ok: false, code: 401 });
});

test('apiGuard: oltre il limite al minuto risponde 429', () => {
  const headers = { 'x-forwarded-for': '10.9.9.9', origin: SITE };
  const res = () => ({ code: 200, status(code) { this.code = code; return this; }, json() { return this; } });
  for (let i = 0; i < 3; i++) assert.equal(guardApi({ headers }, res(), { maxPerMinute: 3 }), true);
  const last = res();
  assert.equal(guardApi({ headers }, last, { maxPerMinute: 3 }), false);
  assert.equal(last.code, 429);
});

test('apiGuard: il ponte senza Origin passa con il segreto, non con uno sbagliato', () => {
  const before = process.env.HIVE_SECRET;
  process.env.HIVE_SECRET = 'segreto-di-prova';
  try {
    assert.equal(ask({ 'x-solo-client': 'segreto-di-prova' }).ok, true);
    assert.deepEqual(ask({ 'x-solo-client': 'sbagliato' }), { ok: false, code: 401 });
  } finally {
    if (before === undefined) delete process.env.HIVE_SECRET; else process.env.HIVE_SECRET = before;
  }
});
