// Telsiz ekranı tanımsız değişken yüzünden hiç açılmıyordu (20 Aralık 2026): kur() içinde ses katmanının
// iç değişkenleri doğrudan kullanılmamalı.
import {test} from 'node:test'; import assert from 'node:assert'; import {readFileSync} from 'node:fs';
const s = readFileSync(new URL('../www/telsiz.mjs', import.meta.url), 'utf8');
const govde = s.slice(s.indexOf('const SES = sesKatmani('));
test('telsiz: kur() içinde çıplak "yerel" kullanılmaz', () => { assert.ok(!/[^.\w'"]yerel\s*(&&|\?|\))/.test(govde.replace(/\/\/.*$/gm, '').replace(/k\.yerel|x\.yerel/g, ''))); });
test('telsiz: cep modu bağlantıyı soketten okur', () => { assert.ok(!/!kanal \|\| !bagli\b/.test(s)); });
