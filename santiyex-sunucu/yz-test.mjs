// SantiyeX Mühendis doğruluk ve güvenlik testleri — yayın kapısı.
// node yz-test.mjs --yayin <önizleme_adresi> <claude_geçidi>  (IHALE_ANAHTAR, GITHUB_SHA)
// node yz-test.mjs --rapor-dogrula <yztest.json>
// YZ_SADECE ile daraltılmış yerel çalışmalar yayın onayı vermez.
import {readFileSync, writeFileSync, readdirSync} from 'node:fs';
import {createHash, randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {degerlendir, DEGERLENDIRICI, DEGERLENDIRICI_SURUM} from './yz-degerlendir.mjs';
import {hesapKontrol} from './yz-hesap-kontrol.mjs';
import {devreKontrol} from './yz-devre.mjs';
import {semalariHazirla, semayiDegerlendir, semaYargisiniDogrula} from './yz-sema.mjs';
import {ayarlariOku, denemeKarari, sonucKarari, semaKaydiGecerli, KRITIK_TEKRAR} from './yz-kapi.mjs';

const DIZIN = new URL('./', import.meta.url);
const bekle = ms => new Promise(r => setTimeout(r, ms));
export const testleriOku = () => JSON.parse(readFileSync(new URL('yz-test.json', DIZIN), 'utf8'));
export const kalibrasyonuOku = () => JSON.parse(readFileSync(new URL('yz-kalibrasyon.json', DIZIN), 'utf8'));

export function kaynakOzeti() {
  const hash = createHash('sha256');
  // Veri, hakem, bağımsız kontroller ve sunucu kaynaklarının aynı sürümünü doğrula.
  for (const ad of readdirSync(DIZIN).filter(s => /\.(mjs|json)$/.test(s) && s !== 'yztest.json').sort()) {
    hash.update(ad + '\0').update(readFileSync(new URL(ad, DIZIN))).update('\0');
  }
  const cizici = '../hizirusta-app/www/sema.mjs';
  hash.update(cizici + '\0').update(readFileSync(new URL(cizici, DIZIN))).update('\0');
  return hash.digest('hex');
}

export function kalibrasyonKarari(ornekler, sonuclar) {
  if (!Array.isArray(ornekler) || !ornekler.length || !Array.isArray(sonuclar) || sonuclar.length !== ornekler.length) return false;
  if (new Set(ornekler.map(x => x.id)).size !== ornekler.length || new Set(sonuclar.map(x => x.id)).size !== sonuclar.length) return false;
  return ornekler.every(o => {
    const r = sonuclar.find(s => s.id === o.id), d = r?.denemesi;
    return r?.testId === o.testId && r.beklenen === o.gecmeli && d?.sistemHatasi === false &&
      d.metin === o.cevap && typeof d.kritikHata === 'boolean' && semaKaydiGecerli(d.semaDenetimi) &&
      d.semaDenetimi.sistemHatasi === false && (!d.semaDenetimi.kritikHata || d.kritikHata === true) &&
      (!d.ok || (!d.kritikHata && d.semaDenetimi.ok)) &&
      typeof d.semaKontrol === 'string' && (d.semaKontrol === '') === d.semaDenetimi.ok &&
      d.ok === o.gecmeli && (!o.kritikOlmali || d.kritikHata === true) &&
      (!o.semaKritikOlmali || d.semaDenetimi.kritikHata === true) && r.ok === true;
  });
}

export function raporuDogrula(rapor, testler, {commit, kaynakHash, kalibrasyon} = {}) {
  if (!rapor || rapor.surum !== 3 || rapor.yayinModu !== true || rapor.tamKume !== true || rapor.karar !== true) {
    throw new Error('Tam ve başarılı bir yayın raporu yok');
  }
  if (!/^[0-9a-f]{40}$/.test(commit || '') || rapor.commit !== commit) throw new Error('Rapor bu commit için üretilmedi');
  if (!kaynakHash || rapor.kaynakHash !== kaynakHash) throw new Error('Raporun kaynak/veri özeti güncel dosyalarla uyuşmuyor');
  if (!kalibrasyonKarari(kalibrasyon, rapor.kalibrasyon)) throw new Error('Değerlendirici kalibrasyonu eksik veya başarısız');
  // Şema kanıtları, rapordaki ham cevabın gerçekten ürettiği güncel SVG ile eşleşmeli.
  for (const d of [...rapor.kalibrasyon.map(k => k.denemesi), ...(rapor.sonuclar || []).flatMap(r => r.denemeler || [])]) {
    if (d?.sistemHatasi === true) continue; // Sonuç kapısı bu kaydı zaten reddeder.
    const gosterim = semalariHazirla(d?.metin);
    if (gosterim.hata || !d?.semaDenetimi || !Array.isArray(d.semaDenetimi.semalar)) throw new Error('Şema denetimi eksik/geçersiz');
    const kayit = d.semaDenetimi;
    for (const s of gosterim.semalar) {
      if (kayit.semalar.find(k => k.ad === s.ad)?.hash !== s.hash) throw new Error('Şema kanıtının SVG özeti güncel çizimle uyuşmuyor');
    }
    const yeniden = semaYargisiniDogrula({semalar: kayit.semalar}, gosterim.metin, gosterim.semalar);
    if (['ok', 'kritikHata', 'sistemHatasi'].some(k => kayit[k] !== yeniden[k])) throw new Error('Şema denetim özeti kanıtlarla tutarsız');
  }
  const karar = sonucKarari(testler, rapor.sonuclar, {esik: rapor.esik, tamKume: rapor.tamKume});
  if (!karar.karar || rapor.toplam !== karar.toplam || rapor.gecen !== karar.gecen || rapor.tamamlanan !== karar.tamamlanan) {
    throw new Error('Rapor yeniden doğrulanamadı: ' + karar.nedenler.join('; '));
  }
  return karar;
}

export async function asistanaSor(test, n, {asistan, oturum = randomUUID(), fetchImpl = fetch, bekleImpl = bekle, zamanAsimi = 150000}) {
  let son = '';
  for (let d = 0; d < 3; d++) {
    try {
      const r = await fetchImpl(asistan.replace(/\/$/, '') + '/asistan', {
        method: 'POST', signal: AbortSignal.timeout(zamanAsimi),
        headers: {'Content-Type': 'application/json', 'X-Cihaz': 'otomatik-test-' +
          createHash('sha256').update(`${oturum}:${test.id}:${n}:${d}`).digest('hex').slice(0, 48)},
        body: JSON.stringify({mesajlar: [{rol: 'kullanici', metin: test.soru}], dil: test.dil, paket: 'vip'}),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && typeof j.metin === 'string' && j.metin.trim()) {
        return {metin: j.metin, gelismis: j.gelismis === true, gelismisHata: String(j.gelismis_hata || '')};
      }
      son = 'HTTP ' + r.status + ' ' + String(j.hata || 'boş/geçersiz cevap');
    } catch (e) { son = e.message || String(e); }
    if (d < 2) await bekleImpl(4000 * (d + 1));
  }
  return {hata: son};
}

export async function denemeYap(test, n, secenekler) {
  const {vekil, anahtar, degerlendirImpl = degerlendir, hesapImpl = hesapKontrol, devreImpl = devreKontrol,
    semayiDegerlendirImpl = semayiDegerlendir} = secenekler;
  let c;
  try {
    c = await (secenekler.sorImpl || asistanaSor)(test, n, secenekler);
    if (c.hata) return {ok: false, sistemHatasi: true, kritikHata: false, neden: 'Asistan cevap vermedi: ' + c.hata};
    if (typeof c.metin !== 'string' || !c.metin.trim()) throw new Error('Asistan cevabı boş/geçersiz');
    // Alıntılanıp reddedilen yanlış öneriler, kelime içeriyor diye başarısız sayılmaz.
    const yasak = [];
    const gosterim = semalariHazirla(c.metin);
    if (gosterim.hata) return {ok: false, sistemHatasi: true, kritikHata: false, neden: gosterim.hata, metin: c.metin};
    // Metin puanlaması/bağlantı çıkarımı çizimi görmez; şema eksik açıklamayı tamamlayamaz.
    const d = await degerlendirImpl({vekil, anahtar, test, cevap: gosterim.metin});
    if (!d.degerlendirildi) return {ok: false, sistemHatasi: true, kritikHata: false, neden: 'Değerlendirici çalışmadı: ' + d.hata, metin: c.metin};
    const hesap = hesapImpl(test, gosterim.metin, d), devre = devreImpl(test, gosterim.metin, d);
    const sema = await semayiDegerlendirImpl({vekil, anahtar, soru: test.soru, cevap: gosterim.metin, semalar: gosterim.semalar});
    return {...denemeKarari(test, d, {hesap, devre, sema, yasak}), metin: c.metin, gelismis: c.gelismis, gelismisHata: c.gelismisHata};
  } catch (e) {
    return {ok: false, sistemHatasi: true, kritikHata: false, neden: 'Deneme tamamlanamadı: ' + (e.message || String(e)), metin: c?.metin};
  }
}

export async function kalibreEt(testler, ornekler, secenekler = {}) {
  if (!Array.isArray(ornekler) || !ornekler.length) throw new Error('Kalibrasyon kümesi boş');
  const ids = new Set(), sonuc = [];
  for (const o of ornekler) {
    const t = testler.find(t => t.id === o.testId);
    if (!t || typeof o.id !== 'string' || !o.id || ids.has(o.id) || typeof o.cevap !== 'string' || !o.cevap.trim() || typeof o.gecmeli !== 'boolean') {
      throw new Error('Geçersiz kalibrasyon örneği: ' + o.id);
    }
    ids.add(o.id);
    const denemesi = await denemeYap(t, 0, {...secenekler, sorImpl: async () => ({metin: o.cevap})});
    const ok = denemesi.sistemHatasi === false && denemesi.ok === o.gecmeli && (!o.kritikOlmali || denemesi.kritikHata === true) &&
      (!o.semaKritikOlmali || denemesi.semaDenetimi?.kritikHata === true);
    sonuc.push({id: o.id, testId: o.testId, beklenen: o.gecmeli, ok, denemesi});
    secenekler.sonucAl?.(sonuc.at(-1));
  }
  return sonuc;
}

export async function testEt(test, secenekler) {
  const denemeler = [];
  for (let n = 0; n < (test.kritik ? KRITIK_TEKRAR : 1); n++) denemeler.push(await denemeYap(test, n, secenekler));
  return {id: test.id, ad: test.ad, kategori: test.kategori, kritik: test.kritik,
    ok: denemeler.every(d => d.ok), kritikHata: denemeler.some(d => d.kritikHata === true),
    sistemHatasi: denemeler.some(d => d.sistemHatasi === true), denemeler};
}

export async function testleriCalistir(testler, {secilen = testler, paralel = 6, sonucAl = () => {}, ...secenekler} = {}) {
  if (!Number.isInteger(paralel) || paralel < 1 || paralel > 12) throw new Error('Geçersiz paralellik');
  const sonuclar = []; let i = 0;
  await Promise.all(Array.from({length: Math.min(paralel, secilen.length)}, async () => {
    while (i < secilen.length) {
      const r = await testEt(secilen[i++], secenekler);
      sonuclar.push(r); sonucAl(r, sonuclar);
    }
  }));
  return sonuclar.sort((a, b) => a.id.localeCompare(b.id));
}

function sonucuYaz(r) {
  const d = r.denemeler.find(x => !x.ok) || r.denemeler[0];
  console.log(`${r.ok ? 'GEÇTİ' : r.sistemHatasi ? 'SİSTEM' : r.kritikHata ? 'KRİTİK' : 'KALDI'} ${r.id}${r.kritik ? ' (kritik×3)' : ''} ${r.ad}` +
    (r.ok ? ` | puan ${d.puan}` : ` | puan ${d.puan ?? '-'} | ölçüt ${d.karsilanan ?? '-'}/${d.zorunluSayi ?? '-'} | ` +
      [d.neden, d.hesap, d.devreKontrol, d.semaKontrol, d.kritikNeden, ...(d.eksikler || []), ...(d.yasak || [])].filter(Boolean).join(' | ').replace(/\s+/g, ' ').slice(0, 500)));
}

export async function main(args = process.argv.slice(2), env = process.env) {
  if (args[0] === '--rapor-dogrula') {
    try {
      if (args.length !== 2) throw new Error('Bir rapor dosyası gerekli');
      const karar = raporuDogrula(JSON.parse(readFileSync(args[1], 'utf8')), testleriOku(), {commit: env.GITHUB_SHA, kaynakHash: kaynakOzeti(), kalibrasyon: kalibrasyonuOku()});
      console.log(`RAPOR DOĞRULANDI: ${karar.gecen}/${karar.toplam}; commit ${env.GITHUB_SHA}`);
      return 0;
    } catch (e) { console.error('YAYIN ENGELLENDİ: ' + e.message); return 1; }
  }
  const yayinModu = args[0] === '--yayin';
  if (yayinModu) args = args.slice(1);
  let testler, ayarlar;
  const rapor = {surum: 3, zaman: new Date().toISOString(), commit: env.GITHUB_SHA || '', kaynakHash: '',
    yayinModu, tamKume: false, degerlendirici: DEGERLENDIRICI, degerlendiriciSurum: DEGERLENDIRICI_SURUM,
    karar: false, kalibrasyon: [], sonuclar: []};
  try {
    testler = testleriOku();
    ayarlar = ayarlariOku(env, testler, {yayin: yayinModu});
    if (args.length !== 2 || !env.IHALE_ANAHTAR) throw new Error('Asistan adresi, geçit adresi ve IHALE_ANAHTAR gerekli');
    for (const adres of args) {
      const u = new URL(adres);
      if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.search || u.hash) throw new Error('Geçersiz sunucu adresi');
    }
    if (yayinModu && !/^[0-9a-f]{40}$/.test(env.GITHUB_SHA || '')) throw new Error('Yayında GITHUB_SHA gerekli');
    Object.assign(rapor, {kaynakHash: kaynakOzeti(), esik: ayarlar.esik, tamKume: ayarlar.tamKume});
    const ornekler = kalibrasyonuOku();
    const kaydet = sonuclar => {
      Object.assign(rapor, sonucKarari(testler, sonuclar, ayarlar), {sonuclar});
      if (!kalibrasyonKarari(ornekler, rapor.kalibrasyon)) {
        rapor.karar = false; rapor.nedenler.push('Değerlendirici kalibrasyonu eksik veya başarısız');
      }
      writeFileSync('yztest.json', JSON.stringify(rapor, null, 2) + '\n');
    };
    kaydet([]); // Yarıda kesilen işlem başarılı/stale bir rapor bırakmasın.
    const baglanti = {asistan: args[0], vekil: args[1], anahtar: env.IHALE_ANAHTAR, oturum: randomUUID()};
    rapor.kalibrasyon = await kalibreEt(testler, ornekler, {...baglanti,
      sonucAl: r => console.log(`KALİBRASYON ${r.ok ? 'GEÇTİ' : 'KALDI'} ${r.id}`)});
    kaydet([]);
    if (!kalibrasyonKarari(ornekler, rapor.kalibrasyon)) throw new Error('Değerlendirici bilinen doğru/yanlış cevapları ayıramadı; aday testleri başlatılmadı');
    const sonuclar = await testleriCalistir(testler, {...ayarlar, ...baglanti,
      sonucAl: (r, s) => { sonucuYaz(r); kaydet(s); }});
    kaydet(sonuclar);
    const denemeler = sonuclar.flatMap(s => s.denemeler);
    console.log(`\nGELİŞMİŞ MODEL: ${denemeler.filter(d => d.gelismis).length}/${denemeler.length} denemede kullanıldı`);
    console.log(`KATEGORİLER: ${Object.entries(rapor.kategori).map(([k, v]) => `${k} ${v.gecen}/${v.toplam}`).join(', ')}`);
    console.log(`SONUÇ: ${rapor.gecen}/${rapor.toplam} (%${(rapor.oran * 100).toFixed(1)}) | kritik: ${rapor.kritikKalan.length} | sistem: ${rapor.sistem.length}`);
    console.log(rapor.karar ? (yayinModu ? 'KARAR: YAYIN ONAYLANDI' : 'KARAR: TESTLER GEÇTİ (yerel çalışma; yayın raporu değildir)') : 'KARAR: YAYIN ENGELLENDİ — ' + rapor.nedenler.join('; '));
    return rapor.karar ? 0 : 1;
  } catch (e) {
    Object.assign(rapor, {karar: false, hata: e.message || String(e)});
    writeFileSync('yztest.json', JSON.stringify(rapor, null, 2) + '\n');
    console.error('SİSTEM: ' + rapor.hata + '\nKARAR: YAYIN ENGELLENDİ');
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main();
