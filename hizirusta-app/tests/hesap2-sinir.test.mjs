import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HESAPLAR2} from '../www/hesap2.mjs';
const trafo = HESAPLAR2.find(x => x.id === 'trafo');
test('equipment above catalogue capacity never recommends an undersized transformer', () => {
  assert.throws(() => trafo.hesap({P: 10000, ez: 100, cos: 1, yedek: 0}), /tablonun üstünde/);
});
test('zero power factor is rejected, exact catalogue limit remains valid', () => {
  assert.throws(() => trafo.hesap({P: 100, ez: 100, cos: 0, yedek: 0}), RangeError);
  assert.equal(trafo.hesap({P: 3150, ez: 100, cos: 1, yedek: 0})[1][1], 3150);
});
