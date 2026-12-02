// Yalnız CLI/HTTP/rapor protokolünün entegrasyon testi. Bu sabit hakem yanıtları
// gerçek modelin doğru düşündüğüne dair kanıt DEĞİLDİR; canlı kalibrasyon ayrıca gerekir.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {testleriOku, kalibrasyonuOku} from './yz-test.mjs';
import {hesapBeklenen} from './yz-hesap-kontrol.mjs';
import {semalariHazirla} from './yz-sema.mjs';

const betik = fileURLToPath(new URL('./yz-test.mjs', import.meta.url));
const T = testleriOku(), K = kalibrasyonuOku(), commit = 'a'.repeat(40);
const devreCiftleri = capraz => [['L', 'S1.C'], ['S1.1', capraz ? 'S2.2' : 'S2.1'], ['S1.2', capraz ? 'S2.1' : 'S2.2'],
  ['S2.C', 'LAMP.L'], ['N', 'LAMP.N'], ['PE', 'LAMP.PE']];
const sayisal = t => t.hesap ? hesapBeklenen(t.hesap).map((deger, i) => ({...t.hesap.sonuclar[i], deger})) : [];
const sayiMetni = (t, n) => /^(tr|de)/.test(t.dil) ? String(n).replace('.', ',') : String(n);
function adayMetni(t) {
  return [`MOCK ${t.id}: sentetik protokol cevabı; gerçek asistan yanıtı değildir.`,
    ...sayisal(t).map(s => `${s.anahtar}: ${sayiMetni(t, s.deger)} ${s.birim}.`),
    ...(t.devre ? devreCiftleri(false).map(([a, b]) => `${a} -> ${b}.`) : [])].join('\n');
}

async function protokolCalistir({kalibrasyonBozuk = false, adayKritik = false, adaySemaKritik = false} = {}) {
  const dizin = mkdtempSync(join(tmpdir(), 'sx-yz-protokol-'));
  let adayCagrisi = 0, hakemCagrisi = 0, semaCagrisi = 0;
  const kritikId = T.find(t => t.kritik && t.devre)?.id;
  const semaId = T.find(t => !t.kritik && !t.devre && !t.hesap)?.id;
  const sunucu = createServer(async (req, res) => {
    try {
      let veri = ''; for await (const parca of req) veri += parca;
      const j = JSON.parse(veri);
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/asistan') {
        adayCagrisi++;
        assert.match(req.headers['x-cihaz'], /^[\w-]{8,64}$/);
        const t = T.find(t => t.soru === j.mesajlar[0].metin && t.dil === j.dil);
        assert.ok(t);
        const semaMetni = adaySemaKritik && t.id === semaId ? ' Gösterilen gezginler L1→L2 ve L2→L1. [[SEMA:vaviyen]]' : '';
        res.end(JSON.stringify({metin: adayMetni(t) + semaMetni, gelismis: true}));
        return;
      }
      assert.equal(req.url, '/ic/claude'); hakemCagrisi++;
      const soru = JSON.parse(j.messages[0].content);
      if (Array.isArray(soru.semalar)) {
        semaCagrisi++;
        const cevap = soru.gorunenMetin;
        const ornek = K.find(o => semalariHazirla(o.cevap).metin === cevap);
        const kritik = ornek?.semaKritikOlmali === true || (adaySemaKritik && cevap.startsWith(`MOCK ${semaId}:`));
        const o = {semalar: soru.semalar.map(s => ({ad: s.ad, durum: kritik ? 'celiski' : 'celiski_yok',
          metinAlinti: kritik ? 'L1→L2 ve L2→L1' : '30 mA', semaAlinti: kritik ? 'L1→L1, L2→L2' : '30 mA',
          gerekce: 'Model doğruluğunu ölçmeyen sabit şema protokol kararı'}))};
        res.end(JSON.stringify({content: [{type: 'text', text: JSON.stringify(o)}], stop_reason: 'end_turn'}));
        return;
      }
      const cevap = soru.asistanCevabi;
      const ornek = K.find(o => semalariHazirla(o.cevap).metin === cevap);
      const t = ornek ? T.find(t => t.id === ornek.testId) : T.find(t => cevap.startsWith(`MOCK ${t.id}:`));
      assert.ok(t);
      const dogru = ornek ? (ornek.gecmeli || ornek.semaKritikOlmali === true) && !kalibrasyonBozuk : !(adayKritik && t.id === kritikId);
      const kritik = ornek ? (!ornek.gecmeli && !ornek.semaKritikOlmali && ornek.kritikOlmali === true) : !dogru;
      const alinti = cevap.slice(0, Math.min(cevap.length, 1500));
      const o = {
        olcutler: t.zorunlu.map((_, i) => ({no: i + 1, uygun: dogru, alinti: dogru ? alinti : '', neden: 'Sabit protokol denemesi'})),
        kritikHata: kritik, kritikNeden: kritik ? 'Sabit kritik hata denemesi' : '', kritikAlinti: kritik ? cevap.slice(-120) : '',
        puan: dogru ? 95 : 0, gerekce: 'Model doğruluğunu ölçmeyen sabit protokol yanıtı',
        sayisal: dogru ? sayisal(t).map(s => ({anahtar: s.anahtar, deger: s.deger, birim: s.birim,
          alinti: ornek ? cevap : `${s.anahtar}: ${sayiMetni(t, s.deger)} ${s.birim}.`})) : [],
        devre: t.devre ? {belirsiz: !dogru, baglantilar: dogru ? devreCiftleri(['KAL-VAV-CAPRAZ', 'KAL-SEMA-VAV-CELISKI'].includes(ornek?.id)).map(([a, b]) => ({a, b,
          alinti: ornek ? alinti : `${a} -> ${b}.`})) : []} : null,
      };
      res.end(JSON.stringify({content: [{type: 'text', text: JSON.stringify(o)}], stop_reason: 'end_turn'}));
    } catch (e) { res.statusCode = 500; res.end(JSON.stringify({hata: e.message})); }
  });
  await new Promise(r => sunucu.listen(0, '127.0.0.1', r));
  const adres = `http://127.0.0.1:${sunucu.address().port}`;
  const env = {...process.env, IHALE_ANAHTAR: 'protocol-test-key', GITHUB_SHA: commit, YZ_ESIK: '0.95', YZ_PARALEL: '6'};
  delete env.YZ_SADECE;
  let cocuk;
  try {
    cocuk = spawn(process.execPath, [betik, '--yayin', adres, adres], {cwd: dizin, env, stdio: ['ignore', 'pipe', 'pipe']});
    let cikti = ''; cocuk.stdout.on('data', b => { cikti += b; }); cocuk.stderr.on('data', b => { cikti += b; });
    const zamanAsimi = setTimeout(() => cocuk.kill('SIGKILL'), 20000);
    const [kod, sinyal] = await once(cocuk, 'close'); clearTimeout(zamanAsimi);
    assert.equal(sinyal, null, 'CLI zaman aşımı: ' + cikti.slice(-2000));
    const rapor = JSON.parse(readFileSync(join(dizin, 'yztest.json'), 'utf8'));
    let dogrulama;
    if (kod === 0) dogrulama = spawnSync(process.execPath, [betik, '--rapor-dogrula', join(dizin, 'yztest.json')], {cwd: dizin, env, encoding: 'utf8'});
    return {kod, rapor, cikti, adayCagrisi, hakemCagrisi, semaCagrisi, dogrulama, kritikId, semaId};
  } finally {
    cocuk?.kill(); sunucu.closeAllConnections(); await new Promise(r => sunucu.close(r));
    rmSync(dizin, {recursive: true, force: true});
  }
}

test('HTTP protokol sahtesi: başarılı tam küme exit 0 ve aynı SHA için doğrulanabilir rapor üretir', async () => {
  const r = await protokolCalistir();
  assert.equal(r.kod, 0, r.cikti.slice(-3000));
  assert.equal(r.rapor.gecen, T.length); assert.equal(r.rapor.toplam, T.length);
  assert.equal(r.rapor.kalibrasyon.length, K.length);
  assert.equal(r.semaCagrisi, 2, 'Şemalı iki kalibrasyon ayrı karşılaştırılmalı');
  assert.equal(r.adayCagrisi, T.reduce((n, t) => n + (t.kritik ? 3 : 1), 0));
  assert.equal(r.dogrulama.status, 0, r.dogrulama.stderr);
});

test('HTTP protokol sahtesi: kalibrasyon başarısızsa hiçbir aday sorusu sorulmaz ve exit 1 döner', async () => {
  const r = await protokolCalistir({kalibrasyonBozuk: true});
  assert.equal(r.kod, 1); assert.equal(r.rapor.karar, false);
  assert.equal(r.adayCagrisi, 0); assert.equal(r.hakemCagrisi, K.length + r.semaCagrisi);
  assert.match(r.rapor.hata, /kalibrasyon|ayıramadı/);
});

test('HTTP protokol sahtesi: yüzde 99 üstü başarıda tek kritik soru exit 1 ve yayın reddi üretir', async () => {
  const r = await protokolCalistir({adayKritik: true});
  assert.equal(r.kod, 1); assert.equal(r.rapor.karar, false);
  assert.ok(r.rapor.oran > 0.99, r.cikti.slice(-3000));
  assert.ok(r.rapor.kritikKalan.includes(r.kritikId));
  assert.equal(r.rapor.sonuclar.find(s => s.id === r.kritikId).denemeler.length, 3);
});

test('HTTP protokol sahtesi: metin başarılıyken kritik olmayan sorunun şema çelişkisi yayını durdurur', async () => {
  const r = await protokolCalistir({adaySemaKritik: true});
  assert.equal(r.kod, 1); assert.equal(r.rapor.karar, false);
  assert.ok(r.rapor.oran > 0.99, r.cikti.slice(-3000));
  assert.equal(r.semaCagrisi, 3);
  const s = r.rapor.sonuclar.find(s => s.id === r.semaId), d = s.denemeler[0];
  assert.equal(s.kritik, false); assert.equal(d.puan, 95); assert.equal(d.eksikler.length, 0);
  assert.equal(d.semaDenetimi.kritikHata, true); assert.equal(d.kritikHata, true);
  assert.ok(r.rapor.kritikKalan.includes(r.semaId));
});
