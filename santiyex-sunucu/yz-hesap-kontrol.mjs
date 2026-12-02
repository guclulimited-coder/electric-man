// Sayısal doğruluk: hesap uygulamanın/modelin hesabından bağımsız yapılır.
// Değerlendirici cevabın iddia ettiği SONUÇLARI ve özgün alıntılarını çıkarır;
// bu modül anahtar, değer, işaret, birim ve alıntının sayısal karşılığını denetler.
// Hangi cümlenin sonuç olduğu ve bir sonucun reddedilip reddedilmediği anlamsal
// değerlendiricinin görevidir; burada metindeki herhangi bir sayı aranarak onay verilmez.

const sonlu = x => typeof x === 'number' && Number.isFinite(x);
const hata = neden => ({ok: false, neden});

function sayi(h, ad, {sifir = false, enFazla = Infinity, varsayilan} = {}) {
  const x = h[ad] === undefined ? varsayilan : h[ad];
  if (!sonlu(x) || (sifir ? x < 0 : x <= 0) || x > enFazla) {
    throw new Error(`geçersiz hesap girdisi: ${ad}`);
  }
  return x;
}

// P: W, U: V, I: A, L: m, S: mm², k: m/(ohm·mm²).
// komp için P: kW, enerji için P: kW; eta ve cos 0..1 oranıdır.
const HESAP = {
  sabit: h => [h.deger],
  coklu: h => h.degerler,
  gd1: h => [100 * 2 * sayi(h, 'L', {sifir: true}) * sayi(h, 'I', {sifir: true}) *
    sayi(h, 'cos', {varsayilan: 1, enFazla: 1}) /
    (sayi(h, 'k') * sayi(h, 'S') * sayi(h, 'U'))],
  gd3: h => [100 * sayi(h, 'P', {sifir: true}) * sayi(h, 'L', {sifir: true}) /
    (sayi(h, 'k') * sayi(h, 'S') * sayi(h, 'U') ** 2)],
  demir: h => [sayi(h, 'd') ** 2 / 162 * sayi(h, 'L', {sifir: true})],
  akim1f: h => [sayi(h, 'P', {sifir: true}) /
    (sayi(h, 'U') * sayi(h, 'cos', {varsayilan: 1, enFazla: 1}))],
  akim3f: h => [sayi(h, 'P', {sifir: true}) /
    (Math.sqrt(3) * sayi(h, 'U') * sayi(h, 'cos', {varsayilan: 1, enFazla: 1}))],
  motor3f: h => [sayi(h, 'P', {sifir: true}) /
    (Math.sqrt(3) * sayi(h, 'U') * sayi(h, 'cos', {enFazla: 1}) * sayi(h, 'eta', {enFazla: 1}))],
  direnc: h => [sayi(h, 'U', {sifir: true}) ** 2 / sayi(h, 'P')],
  direnckablo: h => [sayi(h, 'L', {sifir: true}) / (sayi(h, 'k') * sayi(h, 'S'))],
  enerji: h => [sayi(h, 'P', {sifir: true}) * sayi(h, 'saat', {sifir: true}) * sayi(h, 'gun', {sifir: true})],
  yuzde: h => [100 * sayi(h, 'parca', {sifir: true}) / sayi(h, 'butun')],
  komp: h => {
    const c1 = sayi(h, 'c1', {enFazla: 1}), c2 = sayi(h, 'c2', {enFazla: 1});
    if (c2 < c1) throw new Error('hedef güç faktörü başlangıçtan küçük');
    return [sayi(h, 'P', {sifir: true}) * (Math.tan(Math.acos(c1)) - Math.tan(Math.acos(c2)))];
  },
};

/** Test tanımındaki girdilerden bağımsız beklenen değerler; hatalı tanımda hata verir. */
export function hesapBeklenen(h) {
  if (!h || typeof h !== 'object' || !Object.hasOwn(HESAP, h.f)) throw new Error('bilinmeyen hesap türü');
  const sonuc = HESAP[h.f](h);
  if (!Array.isArray(sonuc) || !sonuc.length || sonuc.some(x => !sonlu(x))) throw new Error('hesap sonucu sonlu değil');
  return sonuc;
}

// SI harf büyüklüğü korunur: mA ≠ MA ve mΩ ≠ MΩ. Metinle yazılan birimler
// açık eşanlam listeleriyle tanınır; bilinmeyen birim asla tahmin edilmez.
const BIRIMLER = new Map();
function birimEkle(boyut, carpan, adlar) {
  for (const ad of adlar) BIRIMLER.set(ad, {boyut, carpan});
}
birimEkle('oran-yuzde', 1, ['%', 'yüzde', 'Yüzde', 'percent', 'Percent', 'Prozent', 'prozent', 'процент', 'процентов', '٪']);
birimEkle('akim', 1, ['A', 'amper', 'Amper', 'amp', 'amps', 'ampere', 'amperes', 'Ampere', 'А', 'ампер', 'أمبير']);
birimEkle('akim', 1e-3, ['mA', 'miliamper', 'milliamp', 'milliamps', 'milliampere', 'мА']);
birimEkle('akim', 1e3, ['kA', 'kiloamper', 'kiloampere', 'кА']);
birimEkle('gerilim', 1, ['V', 'volt', 'Volt', 'volts', 'В', 'вольт']);
birimEkle('gerilim', 1e-3, ['mV', 'milivolt']);
birimEkle('gerilim', 1e3, ['kV', 'kilovolt', 'кВ']);
birimEkle('direnc', 1, ['ohm', 'Ohm', 'ohms', 'Ω', 'Ω', 'Ом']);
birimEkle('direnc', 1e3, ['kohm', 'kOhm', 'kΩ', 'kΩ', 'kiloohm', 'kiloohms', 'кОм']);
birimEkle('direnc', 1e6, ['Mohm', 'MOhm', 'MΩ', 'MΩ', 'megaohm', 'megaohms', 'megohm', 'megohms', 'МОм']);
birimEkle('direnc', 1e-3, ['mohm', 'mOhm', 'mΩ', 'mΩ', 'milliohm', 'milliohms']);
birimEkle('kutle', 1, ['kg', 'kilogram', 'kilograms', 'Kilogramm', 'кг']);
birimEkle('kutle', 1e-3, ['g', 'gram', 'grams', 'Gramm', 'г']);
birimEkle('para-TRY', 1, ['TL', 'TRY', '₺', 'Türk lirası', 'Türk Lirası']);
birimEkle('reaktif-guc', 1, ['kVAr', 'kvar', 'kVAR']);
birimEkle('reaktif-guc', 1e-3, ['VAr', 'var', 'VAR']);
birimEkle('reaktif-guc', 1e3, ['MVAr', 'Mvar']);
birimEkle('enerji', 1, ['kWh', 'kW·h', 'kW h', 'кВт·ч']);
birimEkle('enerji', 1e-3, ['Wh', 'W·h', 'W h']);
birimEkle('enerji', 1e3, ['MWh']);
birimEkle('alan', 1, ['m2', 'm²', 'm^2', 'metrekare', 'м²']);
birimEkle('alan', 1e-4, ['cm2', 'cm²', 'cm^2']);
birimEkle('alan', 1e-6, ['mm2', 'mm²', 'mm^2']);
birimEkle('hacim', 1, ['m3', 'm³', 'm^3', 'metreküp', 'м³']);
birimEkle('hacim', 1e-6, ['cm3', 'cm³', 'cm^3']);
birimEkle('uzunluk', 1, ['m', 'metre', 'meter', 'meters', 'Meter', 'метр', 'м']);
birimEkle('uzunluk', 1e-2, ['cm', 'santimetre']);
birimEkle('uzunluk', 1e-3, ['mm', 'milimetre']);

const birimDeseni = [...BIRIMLER.keys()].sort((a, b) => b.length - a.length)
  .map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
// Türkçe yüklem eki fiziksel birimi değiştirmez: "10 amperdir", "10 A'dır".
// Yalnız tam ek kabul edilir; ör. kVArh içindeki kVAr böylece kabul edilmez.
const birimSonra = new RegExp(`^\\s*(${birimDeseni})(?:['’]?(?:d[ıiuü]r|t[ıiuü]r))?(?![\\p{L}\\p{N}_])`, 'u');
const birimOnce = /(?:^|[^\p{L}\p{N}_])(%|٪|₺|yüzde|Yüzde)\s*$/u;

/** Tek ve tutarlı yorum. Aynı yazımı hem 1,443 hem 1443 saymaz. */
export function sayiCoz(yazi, dil = 'tr') {
  if (typeof yazi !== 'string' || !yazi.length) return NaN;
  let s = yazi.replace(/\u2212/g, '-').replace(/[\u00a0\u2007\u2009\u202f]/g, ' ').trim();
  const us = s.match(/[eE]([+-]?\d+)$/);
  let carpan = 1;
  if (us) {
    carpan = 10 ** Number(us[1]);
    s = s.slice(0, us.index);
  }
  const isaret = /^[+-]/.test(s) ? s[0] : '';
  if (isaret) s = s.slice(1);
  if (!/^\d[\d., ]*$/.test(s)) return NaN;
  // Boşluk yalnız binlik grupları ayırabilir. Örn. 1 443,4; 12 34 reddedilir.
  if (s.includes(' ')) {
    if (!/^\d{1,3}(?: \d{3})+(?:[.,]\d+)?$/.test(s)) return NaN;
    s = s.replaceAll(' ', '');
  }
  const nokta = s.includes('.'), virgul = s.includes(',');
  if (nokta && virgul) {
    const ondalik = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
    const binlik = ondalik === '.' ? ',' : '.';
    const at = s.lastIndexOf(ondalik), tam = s.slice(0, at), kesir = s.slice(at + 1);
    const grup = new RegExp(`^[1-9]\\d{0,2}(?:\\${binlik}\\d{3})+$`);
    if (!/^\d+$/.test(kesir) || !grup.test(tam)) return NaN;
    s = tam.split(binlik).join('') + '.' + kesir;
  } else if (nokta || virgul) {
    const ayirac = nokta ? '.' : ',', bolum = s.split(ayirac);
    if (bolum.some(x => !/^\d+$/.test(x))) return NaN;
    if (bolum.length > 2) {
      if (!/^[1-9]\d{0,2}$/.test(bolum[0]) || bolum.slice(1).some(x => x.length !== 3)) return NaN;
      s = bolum.join('');
    } else {
      const yerelBinlik = us ? null : /^en(?:-|$)/.test(dil) ? ',' : /^(tr|de)(?:-|$)/.test(dil) ? '.' : null;
      const binlik = ayirac === yerelBinlik && /^[1-9]\d{0,2}$/.test(bolum[0]) && bolum[1].length === 3;
      s = bolum.join(binlik ? '' : '.');
    }
  }
  const sonuc = Number(isaret + s) * carpan;
  return Number.isFinite(sonuc) ? sonuc : NaN;
}

function miktarlar(alinti, dil) {
  const sonuc = [];
  // Tüm sayı belirtecini alır: bozuk "1,44,34" içinden doğru görünen "34" seçilmez.
  const desen = /[+\-−]?\d[\d.,]*(?:[ \u00a0\u2007\u2009\u202f]\d{3}(?!\d)[\d.,]*)*(?:[eE][+-]?\d+)?/g;
  for (const es of alinti.matchAll(desen)) {
    const once = alinti.slice(0, es.index), sonra = alinti.slice(es.index + es[0].length);
    // L1, 1e3'ün parçası veya bozuk binlik yazımının son parçası bir sonuç sayılmaz.
    if (/[\p{L}\p{N}_.,]$/u.test(once) || /\d[ \u00a0\u2007\u2009\u202f]$/.test(once)) continue;
    // Yüzde işareti öndeyken cümle sonundaki nokta sayı belirtecine takılabilir.
    const deger = sayiCoz(es[0].replace(/[.,]$/, ''), dil);
    if (!Number.isFinite(deger)) continue;
    const sonBirim = sonra.match(birimSonra)?.[1], onBirim = once.match(birimOnce)?.[1];
    // Hem ön hem arka birim varsa ikisi de aynı boyut/ölçekte olmalı.
    if (sonBirim && onBirim) {
      const a = BIRIMLER.get(sonBirim), b = BIRIMLER.get(onBirim);
      if (a.boyut !== b.boyut || a.carpan !== b.carpan) continue;
    }
    const birim = BIRIMLER.get(sonBirim || onBirim);
    if (birim) sonuc.push({deger: deger * birim.carpan, boyut: birim.boyut});
  }
  return sonuc;
}

const esdeger = (a, b) => a === b || Math.abs(a - b) <= Number.EPSILON * 16 * Math.max(Math.abs(a), Math.abs(b));

function kaynaktaTamAlinti(cevap, alinti) {
  if (typeof alinti !== 'string' || !alinti.trim()) return false;
  let bas = cevap.indexOf(alinti);
  while (bas !== -1) {
    const once = cevap.slice(0, bas), sonra = cevap.slice(bas + alinti.length);
    // "-14 A"dan "14 A", "1443 A"dan "443 A" veya "14 mA"dan "14 m"
    // kesilerek üretilen alıntı özgün sayısal iddianın kanıtı değildir.
    const sayiKesik = /^[+\-−]?\d/.test(alinti) &&
      (/[\p{L}\p{N}_.,+\-−]$/u.test(once) || /\d[ \u00a0\u2007\u2009\u202f]$/.test(once));
    const sonKesik = /[\p{L}\p{N}_]$/u.test(alinti) && /^[\p{L}\p{N}_]/u.test(sonra);
    if (!sayiKesik && !sonKesik) return true;
    bas = cevap.indexOf(alinti, bas + 1);
  }
  return false;
}

/**
 * test.hesap.sonuclar: [{anahtar:'akim', birim:'A', aciklama?:'...'}]
 * judgeResult.sayisal: [{anahtar:'akim', deger:14.14, birim:'A', alinti:'Akım 14,14 A olur.'}]
 * Beklenen değerler modele gönderilmez; bu modülde hesaplanır.
 */
export function hesapKontrol(test, cevap, degerlendirme) {
  if (!test?.hesap) return {ok: true};
  const h = test.hesap, tol = h.tol === undefined ? 0.03 : h.tol;
  if (!sonlu(tol) || tol < 0 || tol >= 0.25) return hata('hesap toleransı 0 <= tol < 0,25 olmalı');
  let beklenen;
  try { beklenen = hesapBeklenen(h); } catch (e) { return hata(e.message); }
  if (!Array.isArray(h.sonuclar) || h.sonuclar.length !== beklenen.length) return hata('hesap sonuç tanımı eksik veya yanlış uzunlukta');
  const bek = new Map();
  for (let i = 0; i < h.sonuclar.length; i++) {
    const s = h.sonuclar[i];
    if (!s || typeof s.anahtar !== 'string' || !/^[a-z][a-z0-9_]*$/.test(s.anahtar) || bek.has(s.anahtar)) return hata('hesap sonuç anahtarı geçersiz veya yinelenmiş');
    const b = BIRIMLER.get(s.birim);
    if (!b) return hata('bilinmeyen beklenen birim: ' + s.birim);
    bek.set(s.anahtar, {deger: beklenen[i] * b.carpan, birim: s.birim, boyut: b.boyut});
  }
  if (typeof cevap !== 'string' || !cevap.trim()) return hata('sayısal cevap yok');
  const iddialar = degerlendirme?.sayisal;
  if (!Array.isArray(iddialar) || !iddialar.length) return hata('sayısal sonuçlar çıkarılamadı');
  const karsilanan = new Set(), sonuclar = [];
  for (const iddia of iddialar) {
    if (!iddia || !bek.has(iddia.anahtar)) return hata('bilinmeyen sayısal sonuç anahtarı');
    const b = bek.get(iddia.anahtar), birim = BIRIMLER.get(iddia.birim);
    if (!sonlu(iddia.deger)) return hata(iddia.anahtar + ': sonlu sayısal değer yok');
    if (!birim || birim.boyut !== b.boyut) return hata(iddia.anahtar + ': birim/boyut yanlış');
    if (!kaynaktaTamAlinti(cevap, iddia.alinti)) return hata(iddia.anahtar + ': alıntı özgün cevapta tam bir ifade değil');
    const deger = iddia.deger * birim.carpan;
    if (!Number.isFinite(deger)) return hata(iddia.anahtar + ': birim dönüşümü taşması');
    if (!miktarlar(iddia.alinti, test.dil).some(m => m.boyut === b.boyut && esdeger(m.deger, deger))) {
      return hata(iddia.anahtar + ': alıntıdaki değer, işaret veya birim iddiayla uyuşmuyor');
    }
    if (Math.abs(deger - b.deger) > Math.abs(b.deger) * tol + Number.EPSILON * 16 * Math.abs(b.deger)) {
      return hata(`${iddia.anahtar}: hesap yanlış; beklenen ${Number((b.deger / BIRIMLER.get(b.birim).carpan).toPrecision(9))} ${b.birim}`);
    }
    karsilanan.add(iddia.anahtar);
    sonuclar.push({anahtar: iddia.anahtar, ok: true, deger: iddia.deger, birim: iddia.birim});
  }
  const eksik = [...bek.keys()].filter(k => !karsilanan.has(k));
  if (eksik.length) return hata('eksik sayısal sonuç: ' + eksik.join(', '));
  return {ok: true, sonuclar};
}
