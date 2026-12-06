import test from 'node:test';
import assert from 'node:assert/strict';
import {tahmin, BIRIMLER} from '../www/para.mjs';

test('para birimi tahmini: dil ve bölgeden', () => {
  assert.equal(tahmin('tr-TR'), 'TRY'); assert.equal(tahmin('tr'), 'TRY');
  assert.equal(tahmin('en-US'), 'USD'); assert.equal(tahmin('en-GB'), 'GBP');
  assert.equal(tahmin('de-DE'), 'EUR'); assert.equal(tahmin('de'), 'EUR'); assert.equal(tahmin('fr-FR'), 'EUR');
  assert.equal(tahmin('ar-SA'), 'SAR'); assert.equal(tahmin('ar-AE'), 'AED'); assert.equal(tahmin('ar-IQ'), 'IQD');
  assert.equal(tahmin('ar'), 'USD'); assert.equal(tahmin('xx-YY'), 'USD'); assert.equal(tahmin(''), 'USD');
  assert.equal(tahmin('tr-DE'), 'EUR'); // Almanya'da Türkçe kullanan
});
test('tahmin edilen her birim listede var', () => {
  for (const d of ['tr', 'en-US', 'en-GB', 'de', 'ar-SA', 'ar-KW', 'ru-RU', 'az-AZ', 'en-IN', 'en-CA', 'pl-PL']) assert.ok(BIRIMLER[tahmin(d)], d);
});
