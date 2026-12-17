import test from 'node:test';
import assert from 'node:assert/strict';
import { readPoseModel, startupWait } from '../lib/mmaPoseStartup.js';

test('avvio camera · il download che avanza oltre 35 s ha tempo, ma resta un limite assoluto', () => {
  assert.equal(startupWait(0), 35000);
  assert.equal(startupWait(41000), 35000);
  assert.equal(startupWait(166000), 14000);
  assert.equal(startupWait(181000), 0);
});

test('modello · i blocchi mantengono ordine e contenuto, anche senza Content-Length', async () => {
  for (const known of [true, false]) {
    const stream = new ReadableStream({
      start(controller) {
        for (const block of [[], [10, 11], [12], [13]]) controller.enqueue(Uint8Array.from(block));
        controller.close();
      },
    });
    const messages = [];
    const response = new Response(stream, { headers: known ? { 'Content-Length': '4' } : {} });
    assert.deepEqual([...await readPoseModel(response, p => messages.push(p))], [10, 11, 12, 13]);
    assert.equal(messages[0], known ? 50 : null);
    assert.equal(stream.locked, false);
  }
});

test('modello · errore HTTP, risposta vuota e flusso interrotto non avviano il riconoscimento', async () => {
  const stop = new ReadableStream({ start(c) { c.error(new Error('interruzione')); } });
  const report = () => assert.fail('Nessun avanzamento atteso');
  await assert.rejects(readPoseModel(new Response('errore', { status: 503 }), report), /503/);
  await assert.rejects(readPoseModel(new Response(''), report), /vuoto/);
  await assert.rejects(readPoseModel(new Response(null), report), /vuoto/);
  await assert.rejects(readPoseModel(new Response(stop), report), /interruzione/);
  assert.equal(stop.locked, false);
});

test('modello · supporta la lettura in un solo blocco se manca lo streaming', async () => {
  const response = { ok: true, arrayBuffer: async () => new Uint8Array([5, 6]).buffer };
  assert.deepEqual([...await readPoseModel(response, assert.fail)], [5, 6]);
});
