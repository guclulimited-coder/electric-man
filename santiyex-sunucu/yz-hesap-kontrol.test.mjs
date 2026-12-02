import test from 'node:test';
import assert from 'node:assert/strict';
import {hesapBeklenen, hesapKontrol, sayiCoz} from './yz-hesap-kontrol.mjs';

const sabit = (deger, birim, ek = {}) => ({dil: 'tr', hesap: {
  f: 'sabit', deger, tol: 0, sonuclar: [{anahtar: 'sonuc', birim}], ...ek,
}});
const iddia = (deger, birim, alinti, anahtar = 'sonuc') => ({anahtar, deger, birim, alinti});
const dene = (t, cevap, ...sayisal) => hesapKontrol(t, cevap, {sayisal});

test('bağımsız formüller bilinen sonuçları üretir', () => {
  const vakalar = [
    [{f: 'gd1', L: 40, I: 16, k: 56, S: 2.5, U: 230}, 3.9751552795031055],
    [{f: 'gd3', P: 15000, L: 80, k: 56, S: 6, U: 400}, 2.232142857142857],
    [{f: 'demir', d: 12, L: 120}, 106.66666666666666],
    [{f: 'akim1f', P: 3500, U: 230, cos: 1}, 15.217391304347826],
    [{f: 'akim3f', P: 30000, U: 400, cos: 0.85}, 50.942670810849334],
    [{f: 'motor3f', P: 7500, U: 400, cos: 0.86, eta: 0.89}, 14.143346677953336],
    [{f: 'direnc', U: 230, P: 2000}, 26.45],
    [{f: 'direnckablo', L: 100, k: 56, S: 2.5}, 0.7142857142857143],
    [{f: 'enerji', P: 2.5, saat: 8, gun: 30}, 600],
    [{f: 'yuzde', parca: 12, butun: 400}, 3],
    [{f: 'komp', P: 100, c1: 0.7, c2: 0.95}, 69.15199560415442],
  ];
  for (const [h, beklenen] of vakalar) {
    assert.ok(Math.abs(hesapBeklenen(h)[0] - beklenen) < 1e-9, h.f);
  }
});

test('formülde sıfır yük sıfır sonuçtur; cos=0 varsayılan 1 yapılmaz', () => {
  assert.deepEqual(hesapBeklenen({f: 'akim1f', P: 0, U: 230}), [0]);
  for (const cos of [0, -1, 2, NaN, null, '1']) {
    assert.throws(() => hesapBeklenen({f: 'akim1f', P: 3500, U: 230, cos}));
  }
});

test('geçersiz bölen ve fiziksel girdi kapalı başarısız olur', () => {
  for (const h of [
    {f: 'akim3f', P: 30000, U: 0},
    {f: 'gd1', L: 40, I: 16, k: 56, S: -2.5, U: 230},
    {f: 'motor3f', P: 7500, U: 400, cos: 0.86, eta: 0},
    {f: 'komp', P: 100, c1: 1.1, c2: 0.95},
    {f: 'komp', P: 100, c1: 0.95, c2: 0.7},
    {f: 'sabit', deger: Infinity},
    {f: 'coklu', degerler: []},
    {f: 'coklu', degerler: [1, '2']},
    {f: '__proto__'},
    {f: 'bilinmeyen'},
  ]) assert.throws(() => hesapBeklenen(h), JSON.stringify(h));
});

test('Türkçe, İngilizce, Almanca ve Rusça sayılar tek anlamla okunur', () => {
  const vakalar = [
    ['1.443,4', 'tr', 1443.4], ['1,443.4', 'en', 1443.4],
    ['1\u202f443,4', 'ru', 1443.4], ['1 443.4', 'en', 1443.4],
    ['1.443', 'tr', 1443], ['1.443', 'de', 1443], ['1.443', 'en', 1.443],
    ['1.443', 'ru', 1.443], ['1,443', 'tr', 1.443], ['1,443', 'en', 1443],
    ['0.714', 'tr', 0.714], ['3.97', 'tr', 3.97], ['3,97', 'de', 3.97],
    ['1.234.567', 'tr', 1234567], ['1,234,567', 'en', 1234567],
    ['−14,14', 'tr', -14.14], ['+14.14', 'en', 14.14], ['1.4434e3', 'en', 1443.4], ['1.443e3', 'tr', 1443],
  ];
  for (const [yazi, dil, deger] of vakalar) assert.equal(sayiCoz(yazi, dil), deger, `${dil}: ${yazi}`);
  for (const yazi of ['1,44,34', '12 34', '1.23.456', '', 'NaN', 'Infinity', '14A', '1e999']) {
    assert.ok(Number.isNaN(sayiCoz(yazi)), yazi);
  }
});

test('yerel ondalık ve başta/sonda yüzde işareti geçer', () => {
  const t = sabit(3.97, '%');
  for (const metin of ['Gerilim düşümü %3,97.', 'Gerilim düşümü 3.97%.', 'Gerilim düşümü yüzde 3,97.']) {
    assert.equal(dene(t, metin, iddia(3.97, '%', metin)).ok, true, metin);
  }
});

test('aynı fiziksel miktarın güvenli birim dönüşümleri geçer', () => {
  const vakalar = [
    [sabit(0.03, 'A'), 'Akım 30 mA olur.', 30, 'mA'],
    [sabit(1443.4, 'A'), 'Akım 1,4434 kA olur.', 1.4434, 'kA'],
    [sabit(230, 'V'), 'Gerilim 0,23 kV olur.', 0.23, 'kV'],
    [sabit(1000000, 'ohm'), 'Direnç 1 MΩ olur.', 1, 'MΩ'],
    [sabit(1000, 'ohm'), 'Direnç 1 kΩ olur.', 1, 'kΩ'],
    [sabit(600, 'kWh'), 'Enerji 600000 Wh olur.', 600000, 'Wh'],
    [sabit(2, 'kg'), 'Ağırlık 2000 g olur.', 2000, 'g'],
    [sabit(2.5, 'mm2'), 'Kesit 2,5 mm² olur.', 2.5, 'mm²'],
    [sabit(8.22, 'm2'), 'Alan 8,22 m² olur.', 8.22, 'm²'],
    [sabit(9, 'm3'), 'Hacim 9 m³ olur.', 9, 'm³'],
    [sabit(8000, 'TL'), 'Tevkifat ₺8.000 olur.', 8000, 'TL'],
  ];
  for (const [t, metin, deger, birim] of vakalar) {
    assert.equal(dene(t, metin, iddia(deger, birim, metin)).ok, true, metin);
  }
});

test('doğru kalibrasyon cevabındaki Türkçe birim eki kabul edilir', () => {
  for (const metin of ['Yükün nihai akımı 10 amperdir.', "Yükün nihai akımı 10 A'dır.", 'Yükün nihai akımı 10 A’dır.']) {
    assert.equal(dene(sabit(10, 'A'), metin, iddia(10, 'A', metin)).ok, true, metin);
  }
  assert.equal(dene(sabit(10, 'kVAr'), 'Kompanzasyon 10 kVArh.', iddia(10, 'kVAr', 'Kompanzasyon 10 kVArh.')).ok, false);
});

test('1000 kat birim hatası, işaret hatası ve oran/yüzde karışıklığı kalır', () => {
  const vakalar = [
    [sabit(0.03, 'A'), 'Akım 30 A olur.', 30, 'A'],
    [sabit(14.14, 'A'), 'Akım 14,14 mA olur.', 14.14, 'mA'],
    [sabit(14.14, 'A'), 'Akım −14,14 A olur.', -14.14, 'A'],
    [sabit(3.97, '%'), 'Gerilim düşümü %0,0397 olur.', 0.0397, '%'],
    [sabit(1000000, 'ohm'), 'Direnç 1 mΩ olur.', 1, 'mΩ'],
    [sabit(69, 'kVAr'), 'Kompanzasyon 69 kWh olur.', 69, 'kWh'],
  ];
  for (const [t, metin, deger, birim] of vakalar) {
    assert.equal(dene(t, metin, iddia(deger, birim, metin)).ok, false, metin);
  }
});

test('sayının doğru olması birim yoksa veya farklı boyutta ise yeterli değildir', () => {
  const t = sabit(3.97, '%');
  assert.equal(dene(t, 'Sonuç 3,97.', iddia(3.97, '%', 'Sonuç 3,97.')).ok, false);
  assert.equal(dene(t, 'Sonuç 3,97 A.', iddia(3.97, '%', 'Sonuç 3,97 A.')).ok, false);
  assert.equal(dene(t, 'Sonuç 3,97%.', iddia(3.97, 'A', 'Sonuç 3,97%.')).ok, false);
});

test('doğru sayı yalnız girdide/yanlış örnekteyse çıkarılan yanlış sonuç geçmez', () => {
  const t = sabit(3.97, '%');
  const metin = 'Örnekte %3,97 sayısını gördük. Bu sorunun sonucunu %39,7 buluyorum.';
  // Hangi cümlenin sonuç olduğu anlamsal değerlendirme ile belirlenir.
  // Mekanik kontrol tüm metinden %3,97 değerini arayıp yanlış sonucu aklamaz.
  assert.equal(dene(t, metin, iddia(39.7, '%', 'Bu sorunun sonucunu %39,7 buluyorum.')).ok, false);
});

test('sahte alıntı, alıntıyla farklı sayı ve farklı birim kalır', () => {
  const t = sabit(14.14, 'A');
  const metin = 'Akım 141,4 A olur.';
  assert.equal(dene(t, metin, iddia(14.14, 'A', 'Akım 14,14 A olur.')).ok, false);
  assert.equal(dene(t, metin, iddia(14.14, 'A', metin)).ok, false);
  assert.equal(dene(t, 'Akım 14,14 mA olur.', iddia(14.14, 'A', 'Akım 14,14 mA olur.')).ok, false);
});

test('alıntı kesilerek eksi işareti veya basamak kaybedilemez', () => {
  assert.equal(dene(sabit(14.14, 'A'), 'Akım −14,14 A.', iddia(14.14, 'A', '14,14 A')).ok, false);
  assert.equal(dene(sabit(443, 'A'), 'Akım 1443 A.', iddia(443, 'A', '443 A')).ok, false);
  assert.equal(dene(sabit(443, 'A'), 'Akım 1 443 A.', iddia(443, 'A', '443 A')).ok, false);
  assert.equal(dene(sabit(14, 'm'), 'Akım 14 mA.', iddia(14, 'm', '14 m')).ok, false);
});

test('bozuk sayı içinde doğru alt sayı bulunması kabul edilmez', () => {
  assert.equal(dene(sabit(34, 'A'), 'Akım 1,44,34 A.', iddia(34, 'A', 'Akım 1,44,34 A.')).ok, false);
  assert.equal(dene(sabit(4, 'A'), 'Akım 1 443 4 A.', iddia(4, 'A', 'Akım 1 443 4 A.')).ok, false);
});

test('aynı miktar için çelişen ikinci nihai iddia kalır', () => {
  const metin = 'Akım 14,14 A. Sonuç 141,4 A.';
  assert.equal(dene(sabit(14.14, 'A'), metin,
    iddia(14.14, 'A', 'Akım 14,14 A.'),
    iddia(141.4, 'A', 'Sonuç 141,4 A.')).ok, false);
});

test('KDV, tevkifat ve kalan KDV anahtarları birbirinin yerine geçmez', () => {
  const t = {dil: 'tr', hesap: {f: 'coklu', degerler: [20000, 8000, 12000], tol: 0,
    sonuclar: ['kdv', 'tevkifat', 'kalan_kdv'].map(anahtar => ({anahtar, birim: 'TL'}))}};
  const dogru = 'KDV 20.000 TL. Tevkifat 8.000 TL. Kalan KDV 12.000 TL.';
  const dogruIddialar = [
    iddia(20000, 'TL', 'KDV 20.000 TL.', 'kdv'),
    iddia(8000, 'TL', 'Tevkifat 8.000 TL.', 'tevkifat'),
    iddia(12000, 'TL', 'Kalan KDV 12.000 TL.', 'kalan_kdv'),
  ];
  assert.equal(dene(t, dogru, ...dogruIddialar).ok, true);
  assert.equal(dene(t, dogru, ...dogruIddialar.slice(0, 2)).ok, false);
  const yanlis = 'KDV 20.000 TL. Tevkifat 12.000 TL. Kalan KDV 8.000 TL.';
  assert.equal(dene(t, yanlis,
    iddia(20000, 'TL', 'KDV 20.000 TL.', 'kdv'),
    iddia(12000, 'TL', 'Tevkifat 12.000 TL.', 'tevkifat'),
    iddia(8000, 'TL', 'Kalan KDV 8.000 TL.', 'kalan_kdv')).ok, false);
});

test('tolerans sıfır korunur, sıfır sonuca yanlış küçük sayı eklenemez', () => {
  assert.equal(dene(sabit(100, 'A'), 'Akım 100,1 A.', iddia(100.1, 'A', 'Akım 100,1 A.')).ok, false);
  assert.equal(dene(sabit(100, 'A', {tol: 0.01}), 'Akım 100,1 A.', iddia(100.1, 'A', 'Akım 100,1 A.')).ok, true);
  assert.equal(dene(sabit(0, 'A'), 'Akım 0 A.', iddia(0, 'A', 'Akım 0 A.')).ok, true);
  assert.equal(dene(sabit(0, 'A'), 'Akım 1e-15 A.', iddia(1e-15, 'A', 'Akım 1e-15 A.')).ok, false);
});

test('boş sonuç, hatalı şema ve ayarlar kapalı başarısız olur', () => {
  assert.deepEqual(hesapKontrol({}, '', {}), {ok: true});
  const t = sabit(1, 'A'), metin = 'Akım 1 A.', sonuc = iddia(1, 'A', metin);
  for (const d of [null, {}, {sayisal: []}, {sayisal: '1'}, {sayisal: [null]},
    {sayisal: [{...sonuc, deger: '1'}]}, {sayisal: [{...sonuc, deger: NaN}]},
    {sayisal: [{...sonuc, birim: 'elektrik'}]}, {sayisal: [{...sonuc, anahtar: 'baska'}]}]) {
    assert.equal(hesapKontrol(t, metin, d).ok, false);
  }
  for (const tol of [-0.01, 0.25, 1, NaN, Infinity, '0.03', null]) {
    assert.equal(dene(sabit(1, 'A', {tol}), metin, sonuc).ok, false);
  }
  for (const sonuclar of [undefined, [], [{anahtar: 'sonuc', birim: 'bilinmeyen'}],
    [{anahtar: 'sonuc', birim: 'A'}, {anahtar: 'sonuc', birim: 'A'}]]) {
    assert.equal(dene(sabit(1, 'A', {sonuclar}), metin, sonuc).ok, false);
  }
});
