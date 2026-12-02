import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {yayinPolitikasi, ACIL_YAYIN_SAHIBI} from './yz-yayin-yetkisi.mjs';

const workflow = readFileSync(new URL('../.github/workflows/sx-sunucu.yml', import.meta.url), 'utf8');
const main = 'refs/heads/main', feature = 'refs/heads/codex-dogruluk', owner = ACIL_YAYIN_SAHIBI;
const job = ad => workflow.split(`\n  ${ad}:\n`)[1]?.split(/\n  [a-z_]+:\n/)[0];
function kosul(ad) {
  // İş akışındaki gerçek koşul kullanılır. Bu koşulların &&, ||, ==, != ve durum
  // fonksiyonları JS ile aynı anlamdadır; ikinci bir yayın politikası kopyalanmaz.
  const ifade = job(ad)?.match(/^    if: \$\{\{ (.+) \}\}$/m)?.[1];
  assert.ok(ifade, `${ad} koşulu bulunmalı`);
  return new Function('github', 'needs', 'always', 'cancelled', `"use strict"; return (${ifade});`);
}
const yayin = kosul('yayin'), onizleme = kosul('onizleme');
const need = (p, durumlar = {}) => ({
  yayin_yetkisi: {result: durumlar.yetki || 'success', outputs: {yayin_izinli: String(p.yayinIzinli), acil_gecis: String(p.acilGecis)}},
  dogruluk_altyapisi: {result: durumlar.dogruluk || 'success'}, sina: {result: durumlar.sina || 'success'},
  onizleme: {result: durumlar.onizleme || (p.acilGecis ? 'skipped' : 'success')},
});
const politika = ek => yayinPolitikasi({olay: 'workflow_dispatch', ref: main, yzAtla: false, aktor: owner, tetikleyen: owner, ...ek});

test('Acil istisna 1.215 olay/dal/girdi/aktör birleşiminde yalnız açık sahibin main seçimiyle açılır', () => {
  let toplam = 0, acik = 0;
  for (const olay of ['push', 'pull_request', 'workflow_dispatch', 'schedule', 'workflow_run'])
    for (const ref of [main, feature, 'refs/pull/1/merge'])
      for (const yzAtla of [true, false, 'true', 'false', undefined, null, 1, 0, ''])
        for (const aktor of [owner, 'another-user', undefined])
          for (const tetikleyen of [owner, 'another-user', undefined]) {
            const p = yayinPolitikasi({olay, ref, yzAtla, aktor, tetikleyen});
            const beklenen = olay === 'workflow_dispatch' && ref === main && yzAtla === true && aktor === owner && tetikleyen === owner;
            assert.equal(p.acilGecis, beklenen, JSON.stringify({olay, ref, yzAtla, aktor, tetikleyen}));
            if (p.acilGecis) { acik++; assert.equal(p.yayinIzinli, true); assert.equal(p.hata, ''); }
            if (yzAtla === true && !beklenen) { assert.equal(p.yayinIzinli, false); assert.ok(p.hata); }
            if (ref !== main || !['push', 'workflow_dispatch'].includes(olay)) assert.equal(p.yayinIzinli, false);
            toplam++;
          }
  assert.equal(toplam, 1215); assert.equal(acik, 1);
});

test('Normal main push ve elle çalışma aktörden bağımsız aynı doğruluk kapısını kullanır', () => {
  for (const olay of ['push', 'workflow_dispatch']) {
    const p = politika({olay, aktor: 'another-user', tetikleyen: 'another-user'});
    assert.equal(p.yayinIzinli, true); assert.equal(p.acilGecis, false);
    assert.equal(onizleme({ref: main}, need(p), () => true, () => false), true);
    assert.equal(yayin({ref: main}, need(p), () => true, () => false), true);
    for (const durum of ['failure', 'skipped', 'cancelled']) {
      assert.equal(yayin({ref: main}, need(p, {onizleme: durum}), () => true, () => false), false);
    }
  }
});

test('Acil istisna önizlemeyi atlar; başarısız önizleme veya temel testleri geçersiz kılamaz', () => {
  const p = politika({yzAtla: true});
  assert.equal(onizleme({ref: main}, need(p), () => true, () => false), false);
  assert.equal(yayin({ref: main}, need(p), () => true, () => false), true);
  const durumlar = ['success', 'failure', 'skipped', 'cancelled'];
  for (const yetki of durumlar) for (const dogruluk of durumlar) for (const sina of durumlar) for (const onizleme of durumlar) {
    const beklenen = yetki === 'success' && dogruluk === 'success' && sina === 'success' && ['success', 'skipped'].includes(onizleme);
    assert.equal(yayin({ref: main}, need(p, {yetki, dogruluk, sina, onizleme}), () => true, () => false), beklenen,
      JSON.stringify({yetki, dogruluk, sina, onizleme}));
  }
  assert.equal(yayin({ref: main}, need(p), () => true, () => true), false);
});

test('Feature dalı push/elle çalıştırma veya PR hiçbir koşulda yayın işi açmaz', () => {
  for (const olay of ['push', 'workflow_dispatch', 'pull_request']) for (const yzAtla of [true, false]) {
    const p = politika({olay, ref: feature, yzAtla});
    assert.equal(p.yayinIzinli, false);
    assert.equal(onizleme({ref: feature}, need(p), () => true, () => false), false);
    assert.equal(yayin({ref: feature}, need(p), () => true, () => false), false);
  }
  // Hatalı eski çıktıda izin=true olsa da işteki açık ref kontrolü feature dalını durdurur.
  const eski = need(politika({yzAtla: true}));
  assert.equal(yayin({ref: feature}, eski, () => true, () => false), false);
  assert.match(workflow, /push:\n    branches: \[main\]/);
});

test('Gerçek şema çizicisinin değişmesi main push ve PR doğruluk testlerini tetikler', () => {
  for (const olay of ['push', 'pull_request']) {
    const kisim = workflow.split(`\n  ${olay}:\n`)[1]?.split(/\n(?:  [a-z_]+:|[a-z_]+:)/)[0];
    assert.ok(kisim, `${olay} tetikleyicisi bulunmalı`);
    assert.match(kisim, /branches: \[main\]/);
    assert.match(kisim, /'hizirusta-app\/www\/sema\.mjs'/);
    assert.match(kisim, /'santiyex-sunucu\/\*\*'/);
  }
});

test('Yalnız başarısız işleri başkası yeniden çalıştırınca eski acil izin tekrar kullanılamaz', () => {
  const onceki = politika({yzAtla: true});
  assert.equal(onceki.acilGecis, true);
  const yeni = politika({yzAtla: true, tetikleyen: 'another-user'});
  assert.equal(yeni.acilGecis, false); assert.ok(yeni.hata);
  const y = job('yayin');
  assert.match(y, /id: yeniden_yetki[\s\S]*?run: node santiyex-sunucu\/yz-yayin-yetkisi\.mjs/);
  assert.ok(y.indexOf('id: yeniden_yetki') < y.indexOf('actions/download-artifact'));
  assert.ok(y.indexOf('id: yeniden_yetki') < y.indexOf('name: Veritabanı, şema ve yayın'));
  assert.equal((y.match(/if: steps\.yeniden_yetki\.outputs\.acil_gecis != 'true'/g) || []).length, 2);
  assert.doesNotMatch(y, /if: needs\.yayin_yetkisi\.outputs\.acil_gecis/);
});

test('Acil yetki CLI çıktısı ve iz kaydı doğru; yetkisiz yeniden çalıştırmada exit1', () => {
  const dizin = mkdtempSync(join(tmpdir(), 'sx-yayin-yetki-'));
  try {
    for (const [ad, tetikleyen, kod, acil] of [['sahip', owner, 0, true], ['tekrar', 'another-user', 1, false]]) {
      const output = join(dizin, ad + '.out'), summary = join(dizin, ad + '.md');
      const r = spawnSync(process.execPath, [fileURLToPath(new URL('./yz-yayin-yetkisi.mjs', import.meta.url))],
        {encoding: 'utf8', env: {...process.env, YZ_ATLA_JSON: 'true', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: main,
          GITHUB_ACTOR: owner, GITHUB_TRIGGERING_ACTOR: tetikleyen, GITHUB_SHA: 'a'.repeat(40), GITHUB_RUN_ID: '42', GITHUB_RUN_ATTEMPT: '2',
          GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary}});
      assert.equal(r.status, kod, r.stderr);
      assert.match(readFileSync(output, 'utf8'), new RegExp(`acil_gecis=${acil}`));
      const iz = readFileSync(summary, 'utf8');
      assert.ok(iz.includes(owner)); assert.ok(iz.includes(tetikleyen)); assert.ok(iz.includes('42 / 2'));
    }
  } finally { rmSync(dizin, {recursive: true, force: true}); }
});

test('Acil seçenek varsayılan kapalıdır ve doğruluk eşikleri değiştirilmez', () => {
  assert.match(workflow, /yz_atla:\n        type: boolean\n        default: false/);
  assert.match(job('yayin_yetkisi'), /YZ_ATLA_JSON: \$\{\{ toJSON\(inputs\.yz_atla\) \}\}/);
  assert.match(job('yayin'), /YZ_ATLA_JSON: \$\{\{ toJSON\(inputs\.yz_atla\) \}\}/);
  assert.doesNotMatch(workflow, /YZ_ESIK|YZ_SADECE|continue-on-error/);
  assert.match(job('yayin'), /Çevrimdışı doğruluk altyapısı ve sunucu sınamaları başarılı/);
});
