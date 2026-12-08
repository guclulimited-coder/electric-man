// Keşif metrajı: adsız semboller katmana göre toplanır, sembol çizgileri uzunluğa katılmaz (8 Aralık 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = {getItem(){ return null; }, setItem(){}};
const {metraj} = await import('../www/kesif.mjs');
const d = {birim: 6, sinir: [0, 0, 10, 10], sayim: [{ad: '*U1', k: 'E_ANAHTAR', n: 3}, {ad: '*U2', k: 'E_ANAHTAR', n: 2}, {ad: 'Armatür', k: 'E_AYD', n: 4}],
  cizgiler: [{k: 'E_KABLO', p: [[0, 0], [10, 0]]}, {k: 'E_AYD', p: [[0, 0], [5, 0]], b: 1}, {k: 'E_AYD', p: [[0, 0], [1, 0], [1, 1]], kapali: true, b: 1}]};
test('adsız semboller katman başına tek satır', () => {
  const M = metraj([{d, kal: 1}]);
  assert.deepEqual(M.bloklar.map(b => [b.ad, b.miktar, b.anahtar]), [['Adsız sembol', 5, 'b:*@E_ANAHTAR'], ['Armatür', 4, 'b:Armatür']]);
});
test('sembol çizgileri uzunluk ve alana katılmaz', () => {
  const M = metraj([{d, kal: 1}]);
  assert.deepEqual(M.uzunluklar.map(u => [u.ad, u.miktar]), [['E_KABLO', 10]]);
  assert.equal(M.alanlar.length, 0);
});
