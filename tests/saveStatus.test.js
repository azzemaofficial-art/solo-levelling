// Riquadro "Dove sono i tuoi progressi" (src/utils/saveSummary.js): solo il testo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saveSummary } from '../src/utils/saveSummary.js';

test('riassunto del salvataggio: sedute passate, cloud collegato o no', () => {
  const log = [{ date: '2026-12-05' }, { date: '2026-09-28' }, { date: '2026-10-10' }];
  const off = saveSummary({ log, measures: 1, votes: 3, cloud: { paired: false } });
  assert.match(off.phone, /^3 sedute dal 28 set 2026 al 5 dic 2026 · 1 misura · 3 ricette votate$/);
  assert.match(off.cloud, /NON collegato/);
  assert.equal(off.safe, false);
  assert.equal(saveSummary({ log: [], cloud: null }).cloud, null);
  assert.equal(saveSummary({ log, cloud: { paired: true, saved: { at: Date.now() } } }).safe, true);
  const old = saveSummary({ log, cloud: { paired: true, saved: { at: Date.now() - 3 * 864e5 } } });
  assert.equal(old.safe, false);
  assert.match(old.cloud, /copia vecchia/);
});
