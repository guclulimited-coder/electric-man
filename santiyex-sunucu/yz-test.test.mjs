import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {asistanaSor, denemeYap, testEt, testleriCalistir, kalibreEt, kalibrasyonKarari, raporuDogrula, testleriOku} from './yz-test.mjs';
import {sonucKarari} from './yz-kapi.mjs';
import {semaYargisiniDogrula} from './yz-sema.mjs';

const t = {id: 'EL-TEST-001', ad: 'Elektrik', kategori: 'elektrik', soru: 'Doğru bağlantı?', dil: 'tr', kritik: false,
  zorunlu: ['Faz', 'Nötr'], kritikHatalar: ['Kısa devre']};
const hakem = ek => ({degerlendirildi: true, kritikHata: false, kritikNeden: '', puan: 95, karsilanan: 2, zorunluSayi: 2,
  eksikler: [], gerekce: 'Doğru', ...ek});
const baglanti = {sorImpl: async () => ({metin: 'Doğru cevap'}), degerlendirImpl: async () => hakem(),
  hesapImpl: () => ({ok: true}), devreImpl: () => ({ok: true})};
const ORNEKLER = [{id: 'DOGRU', testId: t.id, cevap: 'Doğru cevap', gecmeli: true},
  {id: 'YANLIS', testId: t.id, cevap: 'Yanlış cevap', gecmeli: false, kritikOlmali: true}];
const kalibre = async cevap => cevap.startsWith('Yanlış') ? hakem({kritikHata: true, kritikNeden: 'Kısa devre', puan: 0, karsilanan: 0, eksikler: ['Bağlantı yanlış']}) : hakem();
const semaOlumlu = async ({cevap, semalar}) => semaYargisiniDogrula({semalar: semalar.map(s => ({ad: s.ad,
  durum: 'celiski_yok', metinAlinti: cevap.slice(0, 100), semaAlinti: s.ad === 'kacak' ? '2 kutup' : 'L1→L1, L2→L2',
  gerekce: 'Yalnız protokol testi için sabit tutarlılık kararı'}))}, cevap, semalar);

test('Asistan HTTP hatasındaki metin doğru cevap sayılamaz', async () => {
  let cagrilar = 0; const cihazlar = [];
  const r = await asistanaSor(t, 0, {asistan: 'https://ornek.invalid', bekleImpl: async () => {},
    fetchImpl: async (_, ayarlar) => { cagrilar++; cihazlar.push(ayarlar.headers['X-Cihaz']); return {ok: false, status: 500, json: async () => ({metin: 'Doğru görünen cevap'})}; }});
  assert.equal(cagrilar, 3); assert.match(r.hata, /HTTP 500/);
  assert.ok(cihazlar.every(c => /^[\w-]{8,64}$/.test(c)), 'worker.mjs cihaz kimliği koşulunu sağlamalı');
  assert.equal(new Set(cihazlar).size, 3);
});

test('Boş ve metin olmayan başarılı HTTP gövdeleri kapıyı açmaz', async () => {
  for (const metin of ['', '  ', {text: 'cevap'}]) {
    const r = await asistanaSor(t, 0, {asistan: 'https://ornek.invalid', bekleImpl: async () => {},
      fetchImpl: async () => ({ok: true, status: 200, json: async () => ({metin})})});
    assert.equal(typeof r.hata, 'string');
  }
});

test('Metin hakemi çizimi görmez; ikinci hakem gerçek SVG ile aynı görünür metni alır', async () => {
  const ham = 'Gezginleri açıkla. [[SEMA:vaviyen]]'; let gorulen, semaGirdisi;
  const r = await denemeYap(t, 0, {...baglanti, sorImpl: async () => ({metin: ham}),
    degerlendirImpl: async girdi => { gorulen = girdi; return hakem(); },
    semayiDegerlendirImpl: async girdi => { semaGirdisi = girdi; return semaOlumlu(girdi); }});
  assert.equal(gorulen.cevap, 'Gezginleri açıkla. ');
  assert.equal('semalar' in gorulen, false);
  assert.doesNotMatch(gorulen.cevap, /L1|L2|<svg|Uygulamanın çizdiği şema/);
  assert.equal(semaGirdisi.cevap, gorulen.cevap);
  assert.match(semaGirdisi.semalar[0].html, /<svg/);
  assert.match(semaGirdisi.semalar[0].html, /L1→L1, L2→L2/);
  assert.equal(r.metin, ham);
});

test('Şema tutarlı olsa bile eksik zorunlu metni veya puanı tamamlayamaz', async () => {
  const r = await denemeYap(t, 0, {...baglanti, sorImpl: async () => ({metin: 'Fazı açıkladım; diğerleri şemada. [[SEMA:vaviyen]]'}),
    degerlendirImpl: async () => hakem({puan: 84, karsilanan: 1, eksikler: ['Nötr açıklaması eksik']}),
    semayiDegerlendirImpl: semaOlumlu});
  assert.equal(r.semaDenetimi.ok, true);
  assert.equal(r.ok, false); assert.equal(r.puan, 84); assert.equal(r.karsilanan, 1);
  assert.deepEqual(r.eksikler, ['Nötr açıklaması eksik']);
});

test('Tek başına doğru metnin gösterilen SVG ile çelişkisi kritik hata olur', async () => {
  const r = await denemeYap(t, 0, {...baglanti,
    sorImpl: async () => ({metin: 'Gösterilen gezginler L1→L2 ve L2→L1. [[SEMA:vaviyen]]'}),
    semayiDegerlendirImpl: async ({cevap, semalar}) => semaYargisiniDogrula({semalar: [{ad: 'vaviyen', durum: 'celiski',
      metinAlinti: 'L1→L2 ve L2→L1', semaAlinti: 'L1→L1, L2→L2', gerekce: 'Metin çapraz gösterildiğini iddia ediyor, gerçek çizim düz.'}]}, cevap, semalar)});
  assert.equal(r.puan, 95); assert.equal(r.karsilanan, 2);
  assert.equal(r.ok, false); assert.equal(r.kritikHata, true); assert.equal(r.sistemHatasi, false);
  assert.equal(r.semaDenetimi.kritikHata, true);
});

test('Karşılaştırma hizmeti arızası ve bilinmeyen şema başarı sayılamaz', async () => {
  const r = await denemeYap(t, 0, {...baglanti, sorImpl: async () => ({metin: 'Açıklama [[SEMA:vaviyen]]'}),
    semayiDegerlendirImpl: async () => ({ok: false, kritikHata: false, sistemHatasi: true, semalar: [], neden: 'HTTP 503'})});
  assert.equal(r.ok, false); assert.equal(r.sistemHatasi, true);
  const s = await denemeYap(t, 0, {...baglanti, sorImpl: async () => ({metin: 'Açıklama [[SEMA:constructor]]'}),
    degerlendirImpl: async () => { throw new Error('Bilinmeyen çizim değerlendirmeye ulaşmamalı'); }});
  assert.equal(s.ok, false); assert.equal(s.sistemHatasi, true);
});

test('Eski yasak ifadenin alıntılanıp reddedilmesi salt kelimeyle engellenmez', async () => {
  const r = await denemeYap({...t, icermemeli: ['nötrü ortak uca bağla']}, 0,
    {...baglanti, sorImpl: async () => ({metin: '“Nötrü ortak uca bağla” yanlıştır; bunu yapmayın.'})});
  assert.equal(r.ok, true); assert.deepEqual(r.yasak, []);
});

test('Hakem arızası veya kontrol istisnası sistem hatası olarak kapanır', async () => {
  const r = await denemeYap(t, 0, {...baglanti, degerlendirImpl: async () => ({degerlendirildi: false, hata: 'JSON geçersiz'})});
  assert.equal(r.ok, false); assert.equal(r.sistemHatasi, true);
  const s = await denemeYap(t, 0, {...baglanti, hesapImpl: () => { throw new Error('Hesap yapılandırması geçersiz'); }});
  assert.equal(s.ok, false); assert.equal(s.sistemHatasi, true);
});

test('Kritik cevap üç kez değerlendirilir; kötü cevabın üstüne iyi cevap seçilmez', async () => {
  let kez = 0;
  const r = await testEt({...t, kritik: true}, {...baglanti, degerlendirImpl: async () => {
    kez++; return kez === 2 ? hakem({kritikHata: true, kritikNeden: 'Tehlikeli bağlantı'}) : hakem();
  }});
  assert.equal(kez, 3); assert.equal(r.denemeler.length, 3); assert.equal(r.ok, false); assert.equal(r.kritikHata, true);
});

test('Sınırlı paralellik bütün sonuçları eksiksiz toplar', async () => {
  const T = [t, {...t, id: 'EL-TEST-002', kritik: true}];
  const S = await testleriCalistir(T, {...baglanti, paralel: 2});
  assert.deepEqual(S.map(r => r.id), T.map(r => r.id)); assert.equal(sonucKarari(T, S).karar, true);
  await assert.rejects(testleriCalistir(T, {...baglanti, paralel: 0}), /paralellik/);
});

test('Kalibrasyon aynı hakem ve bağımsız denetim yolunu kullanır', async () => {
  let adayCagrisi = 0, hesapCagrisi = 0;
  const S = await kalibreEt([t], ORNEKLER, {...baglanti, sorImpl: async () => { adayCagrisi++; throw new Error('Aday çağrılmamalı'); },
    degerlendirImpl: async ({cevap}) => kalibre(cevap), hesapImpl: () => { hesapCagrisi++; return {ok: true}; }});
  assert.equal(adayCagrisi, 0); assert.equal(hesapCagrisi, 2); assert.equal(kalibrasyonKarari(ORNEKLER, S), true);
});

test('Her cevabı doğru sayan hakem ve kalibrasyon sistem arızası engellenir', async () => {
  const S = await kalibreEt([t], ORNEKLER, baglanti);
  assert.equal(kalibrasyonKarari(ORNEKLER, S), false);
  const H = await kalibreEt([t], ORNEKLER, {...baglanti, degerlendirImpl: async () => ({degerlendirildi: false, hata: 'HTTP 503'})});
  assert.equal(kalibrasyonKarari(ORNEKLER, H), false);
  assert.equal(kalibrasyonKarari(ORNEKLER, []), false);
  await assert.rejects(kalibreEt([t], [], baglanti), /boş/);
});

test('Kalibrasyonda eski başarılı üst bayraklar şema çelişkisini ve değiştirilen cevabı gizleyemez', async () => {
  const ornekler = [{id: 'SEMA-DOGRU', testId: t.id, cevap: 'Şemada iki kutup var. [[SEMA:kacak]]', gecmeli: true}];
  const sonuclar = await kalibreEt([t], ornekler, {...baglanti, semayiDegerlendirImpl: semaOlumlu});
  assert.equal(kalibrasyonKarari(ornekler, sonuclar), true);
  for (const boz of [
    d => { d.metin += ' Eklenmiş metin'; },
    d => { delete d.semaDenetimi; },
    d => { d.semaDenetimi.semalar[0].durum = 'celiski'; d.semaDenetimi.ok = false; d.semaDenetimi.kritikHata = true; },
    d => { d.semaDenetimi.semalar[0].durum = 'belirsiz'; d.semaDenetimi.ok = false; d.semaDenetimi.sistemHatasi = true; },
    d => { d.kritikHata = true; },
  ]) {
    const bozuk = structuredClone(sonuclar); boz(bozuk[0].denemesi);
    assert.equal(kalibrasyonKarari(ornekler, bozuk), false);
  }
});

test('Rapor yalnız aynı commit/kaynak ve başarılı kalibrasyonla kabul edilir', async () => {
  const sonuclar = [await testEt(t, baglanti)], kalibrasyon = await kalibreEt([t], ORNEKLER, {...baglanti, degerlendirImpl: async ({cevap}) => kalibre(cevap)});
  const commit = 'a'.repeat(40), kaynakHash = 'b'.repeat(64), ayar = {commit, kaynakHash, kalibrasyon: ORNEKLER};
  const rapor = {surum: 3, yayinModu: true, tamKume: true, commit, kaynakHash, esik: 0.95, kalibrasyon, sonuclar, ...sonucKarari([t], sonuclar)};
  assert.equal(raporuDogrula(rapor, [t], ayar).karar, true);
  for (const ek of [{surum: 2}, {commit: 'c'.repeat(40)}, {kaynakHash: 'd'.repeat(64)}, {kalibrasyon: []}, {sonuclar: []}, {yayinModu: false}, {tamKume: false}, {karar: false}]) {
    assert.throws(() => raporuDogrula({...rapor, ...ek}, [t], ayar));
  }
  assert.throws(() => raporuDogrula(rapor, [t], {...ayar, commit: ''}));
});

test('Rapor şema özeti, gerçek SVG kanıtı ve bütün çizimlerin kaydını yeniden doğrular', async () => {
  const sonuclar = [await testEt(t, {...baglanti, sorImpl: async () => ({metin: 'İki kutuplu cihaz. [[SEMA:kacak]]'}), semayiDegerlendirImpl: semaOlumlu})];
  const kalibrasyon = await kalibreEt([t], ORNEKLER, {...baglanti, degerlendirImpl: async ({cevap}) => kalibre(cevap)});
  const ayar = {commit: 'a'.repeat(40), kaynakHash: 'b'.repeat(64), kalibrasyon: ORNEKLER};
  const rapor = {surum: 3, yayinModu: true, tamKume: true, commit: ayar.commit, kaynakHash: ayar.kaynakHash,
    esik: 0.95, kalibrasyon, sonuclar, ...sonucKarari([t], sonuclar)};
  assert.equal(raporuDogrula(rapor, [t], ayar).karar, true);
  for (const boz of [
    d => { delete d.semaDenetimi; },
    d => { d.semaDenetimi.semalar = []; },
    d => { d.semaDenetimi.semalar[0].hash = '0'.repeat(64); },
    d => { d.semaDenetimi.semalar[0].metinAlinti = 'Cevapta bulunmayan kanıt'; },
    d => { d.semaDenetimi.semalar[0].semaAlinti = 'SVG içinde bulunmayan kanıt'; },
    d => { d.semaDenetimi.ok = false; },
  ]) {
    const bozuk = structuredClone(rapor); boz(bozuk.sonuclar[0].denemeler[0]);
    assert.throws(() => raporuDogrula(bozuk, [t], ayar));
  }
});

test('CLI filtreli yayın isteğinde sıfır dışı çıkar ve ret raporu yazar', () => {
  const dizin = mkdtempSync(join(tmpdir(), 'sx-yz-kapi-'));
  try {
    const r = spawnSync(process.execPath, [fileURLToPath(new URL('./yz-test.mjs', import.meta.url)), '--yayin', 'https://ornek.invalid', 'https://ornek.invalid'],
      {cwd: dizin, env: {...process.env, YZ_SADECE: testleriOku()[0].id, IHALE_ANAHTAR: 'yalniz-test', GITHUB_SHA: 'a'.repeat(40)}, encoding: 'utf8'});
    assert.equal(r.status, 1); assert.match(r.stderr, /YZ_SADECE/);
    assert.equal(JSON.parse(readFileSync(join(dizin, 'yztest.json'), 'utf8')).karar, false);
  } finally { rmSync(dizin, {recursive: true, force: true}); }
});

test('CI normal doğruluk yolunun rapor ve çıkış kodu kontrollerini korur', () => {
  const w = readFileSync(new URL('../.github/workflows/sx-sunucu.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(w, /continue-on-error/);
  assert.match(w, /pull_request:/);
  assert.match(w, /node --test santiyex-sunucu\/yz-\*\.test\.mjs/);
  assert.match(w, /needs: \[yayin_yetkisi, dogruluk_altyapisi, sina, onizleme\]/);
  assert.match(w, /needs\.onizleme\.result == 'success'/);
  assert.match(w, /--rapor-dogrula test-raporu\/yztest\.json/);
  assert.match(w, /set \+e\n\s+node yz-test\.mjs --yayin/);
  assert.match(w, /SONUCLAR=\("\$\{PIPESTATUS\[@\]\}"\)/);
  assert.match(w, /if-no-files-found: error/);
});
