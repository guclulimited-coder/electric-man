import test from 'node:test';
import assert from 'node:assert/strict';
import {sayiOku, birimNorm, hesapla, kesifTablo} from '../www/ihale-hesap.mjs';

test('sayı okuma: Türkçe ve İngilizce yazımlar', () => {
  assert.equal(sayiOku('1.250,50'), 1250.5);
  assert.equal(sayiOku('1,250.50'), 1250.5);
  assert.equal(sayiOku('2 400'), 2400);
  assert.equal(sayiOku('2.400'), 2400);
  assert.equal(sayiOku('2,5'), 2.5);
  assert.equal(sayiOku('12.5'), 12.5);
  assert.equal(sayiOku(37), 37);
  assert.ok(Number.isNaN(sayiOku('yaklaşık 10')));
  assert.ok(Number.isNaN(sayiOku('')));
});

test('birim: aynı birimin farklı yazımları eşitlenir', () => {
  assert.equal(birimNorm('MT'), 'm'); assert.equal(birimNorm('metre'), 'm'); assert.equal(birimNorm('Ad.'), 'adet');
  assert.equal(birimNorm('m²'), 'm2'); assert.equal(birimNorm('Takım'), 'adet'); assert.equal(birimNorm(''), '');
});

test('fire yalnız malzemeye uygulanır, işçilik montaj miktarından hesaplanır', () => {
  const s = hesapla([{id: 1, ad: 'Kablo 5x6', birim: 'm', miktar: 200, fire: 0.05, fiyat: {malzeme: 100, iscilik: 20, birim: 'mt'}}]);
  assert.equal(s.satirlar[0].alimMiktar, 210);
  assert.equal(s.satirlar[0].malzeme, 21000);
  assert.equal(s.satirlar[0].iscilik, 4000);
  assert.equal(s.ozet.maliyet, 25000);
  assert.equal(s.ozet.tam, true);
});

test('montajlı fiyata ikinci kez işçilik eklenmez', () => {
  const s = hesapla([{id: 1, ad: 'Priz', birim: 'adet', miktar: 10, fiyat: {malzeme: 500, iscilik: 100, montajli: true}}]);
  assert.equal(s.ozet.iscilik, 0); assert.equal(s.ozet.maliyet, 5000);
});

test('fiyatsız, miktarsız ve birimi uyuşmayan kalem toplama girmez, sıfır da sayılmaz', () => {
  const s = hesapla([
    {id: 1, ad: 'A', birim: 'adet', miktar: 2, fiyat: {malzeme: 50}},
    {id: 2, ad: 'B', birim: 'adet', miktar: 5},
    {id: 3, ad: 'C', birim: 'm', miktar: '', fiyat: {malzeme: 10}},
    {id: 4, ad: 'D', birim: 'm', miktar: 100, fiyat: {malzeme: 10, birim: 'adet'}},
    {id: 5, ad: 'E', birim: 'adet', miktar: 1, fiyat: {malzeme: 0, iscilik: 0}}
  ]);
  assert.equal(s.ozet.maliyet, 100);
  assert.deepEqual([s.ozet.fiyatsiz, s.ozet.miktarsiz, s.ozet.birimUyusmaz], [2, 1, 1]);
  assert.equal(s.ozet.tam, false);
  assert.deepEqual(s.satirlar.map(x => x.durum), ['tamam', 'fiyat bekleniyor', 'miktar yok', 'birim uyuşmuyor', 'fiyat bekleniyor']);
  assert.equal(s.satirlar[1].toplam, null);
});

test('genel gider, kâr ve KDV sırasıyla uygulanır; kuruş yuvarlaması tutarlıdır', () => {
  const s = hesapla([{id: 1, ad: 'A', birim: 'adet', miktar: 3, fiyat: {malzeme: 33.33}}], {genelGider: 10, kar: 20, kdv: 20, diger: [{ad: 'Nakliye', tutar: '1.000,00'}]});
  assert.equal(s.ozet.malzeme, 99.99); assert.equal(s.ozet.diger, 1000); assert.equal(s.ozet.maliyet, 1099.99);
  assert.equal(s.ozet.genelGider, 110); assert.equal(s.ozet.kar, 242); assert.equal(s.ozet.teklif, 1451.99);
  assert.equal(s.ozet.kdv, 290.4); assert.equal(s.ozet.genel, 1742.39);
});

test('aynı girdiyle sonuç her seferinde aynıdır', () => {
  const g = [{id: 1, ad: 'A', birim: 'm', miktar: 123.456, fire: 0.07, fiyat: {malzeme: 17.89, iscilik: 4.31}}];
  assert.deepEqual(hesapla(g, {kar: 15}), hesapla(g, {kar: 15}));
});

test('keşif cetveli: başlık aşağıda olsa da bulunur, bütün satırlar kaynağıyla alınır', () => {
  const r = [['T.C. … İDARESİ'], [], ['Sıra No', 'Poz No', 'İşin Cinsi', 'Birimi', 'Miktarı', 'Birim Fiyat'],
    ['', '', 'A - KUVVETLİ AKIM'], [1, '35.140.2508', 'NHXMH 3x2,5 mm² kablo', 'Mt', '2.400,00', ''], [2, '35.160.1611', 'Topraklı priz', 'Ad', 120, ''],
    [3, '', 'Pano montajı', 'Ad', '', ''], ['', '', 'TOPLAM', '', '', '']];
  for (let i = 0; i < 300; i++) r.push([i + 4, '', 'Kalem ' + i, 'adet', i + 1]);
  const {kalemler, atlanan} = kesifTablo([{ad: 'Keşif', r}, {ad: 'Kapak', r: [['Yalnız yazı']]}, {ad: 'Boş', r: []}], 'kesif.xlsx');
  assert.equal(kalemler.length, 303);
  assert.deepEqual(kalemler[0], {ad: 'NHXMH 3x2,5 mm² kablo', poz: '35.140.2508', birim: 'm', miktar: 2400, kaynak: {dosya: 'kesif.xlsx', sayfa: 'Keşif', satir: 5}});
  assert.equal(kalemler[2].eksik, 'miktar okunamadı');
  assert.equal(kalemler[302].ad, 'Kalem 299'); assert.equal(kalemler[302].miktar, 300);
  assert.deepEqual(atlanan.map(x => x.sayfa), ['Kapak']);
});

test('PDF keşif: yalnız keşif başlıklı sayfalardaki satırlar alınır, şartname cümleleri kalem sanılmaz', async () => {
  const {kesifMetin} = await import('../www/ihale-hesap.mjs');
  const sartname = {no: 1, metin: 'Madde 12 - Yüklenici işi 120 gün içinde bitirecektir.\nKablolar en az 3 m derinlikte olacak, toplam 250 adet armatür takılacaktır.'};
  const kesif = {no: 2, metin: 'ELEKTRİK TESİSATI KEŞİF CETVELİ\nSıra No Poz No İşin Cinsi Birimi Miktarı\n1 35.140.2508 NHXMH 3x2,5 mm² kablo m 2.400,00\n2 35.160.1611 Topraklı priz Ad 120\n3 ÖZEL-1 Dağıtım panosu montajı Adet 4 18.500,00 74.000,00\nTOPLAM m 2.524'};
  const devam = {no: 3, metin: '4 35.170.1101 LED armatür 36W Ad 250\nSayfa 3'};
  const baska = {no: 5, metin: 'Genel hükümler: süre 90 gün olup uzatma 15 gün verilir.'};
  const r = kesifMetin([sartname, kesif, devam, baska], 'kesif.pdf');
  assert.deepEqual(r.kalemler.map(k => [k.poz, k.ad, k.birim, k.miktar]), [
    ['35.140.2508', 'NHXMH 3x2,5 mm² kablo', 'm', 2400], ['35.160.1611', 'Topraklı priz', 'adet', 120], ['ÖZEL-1', 'Dağıtım panosu montajı', 'adet', 4], ['35.170.1101', 'LED armatür 36W', 'adet', 250]]);
  assert.deepEqual(r.kalemler[0].kaynak, {dosya: 'kesif.pdf', sayfa: 'sayfa 2', satir: 3});
  assert.deepEqual(r.taranan, [2, 3]);
});

test('PDF keşif: açıklaması birkaç satıra bölünmüş, miktarı ayrı satırda olan tablolar', async () => {
  const {kesifMetin} = await import('../www/ihale-hesap.mjs');
  const s = {no: 3, metin: 'Yaklaşık Maliyet Raporu · 18.10.2026   Sayfa 3\nNo   İmalat / İş Kalemi   Miktar   Birim   Birim\nFiyat (TL)\nTutar (TL)   Güven\n16   Daire kapıları: giriş kapısı ve\nlaminat kaplı iç kapılar (kasa,\npervaz, kilit dahil)\n573   adet   61.995   35.522.940   TAHMİN\n4   Konut radye temel (C30/37\nbeton, donatı, kenar kalıbı)\n7.274   m²   4.716   34.304.947   TAHMİN'};
  const r = kesifMetin([s], 'ozet.pdf');
  assert.deepEqual(r.kalemler.map(k => [k.ad, k.birim, k.miktar]), [
    ['Daire kapıları: giriş kapısı ve laminat kaplı iç kapılar (kasa, pervaz, kilit dahil)', 'adet', 573],
    ['Konut radye temel (C30/37 beton, donatı, kenar kalıbı)', 'm2', 7274]]);
  assert.equal(r.kalemler[0].kaynak.sayfa, 'sayfa 3');
});

test('firma fiyat listesi: malzeme ve işçilik ayrı, ya da tek birim fiyat; resmî fiyat yerine firma fiyatı alınır', async () => {
  const {fiyatTablo, kesifTablo} = await import('../www/ihale-hesap.mjs');
  const a = fiyatTablo([{ad: 'Fiyat', r: [['Firma fiyat listesi'], ['Poz No', 'Malzemenin Adı', 'Birim', 'Malzeme', 'İşçilik'], ['35.140.2508', 'NHXMH 3x2,5 kablo', 'm', '82,50', 18], ['', 'Bölüm başlığı', '', '', ''], ['', 'Priz', 'Ad', 310, ''], ['', 'TOPLAM', '', 999, '']]}], 'fiyat.xlsx');
  assert.deepEqual(a.fiyatlar.map(x => [x.poz, x.ad, x.birim, x.malzeme, x.iscilik, x.montajli]), [['35.140.2508', 'NHXMH 3x2,5 kablo', 'm', 82.5, 18, false], ['', 'Priz', 'adet', 310, null, false]]);
  // poz cetveli biçimi: resmî fiyat sütunu da var, firma fiyatı girilmiş satırlar alınır
  const r = [['Bölüm', 'Sıra', 'Poz no', 'Tanım', 'Birim', 'Bulunduğu katlar', 'Miktar (çizimden girilecek)', 'Resmî 2026 birim fiyat (TL)', 'Resmî tutar (TL)', 'Firma birim fiyatı (TL)', 'Firma tutarı (TL)', 'Not'],
    ['Aydınlatma', 1, '35.160.3101', 'Normal sorti', 'Adet', 'Zemin', 120, 2931, '', 1850, '', ''], ['Aydınlatma', 2, '35.170.1102', 'LED armatür', 'Adet', 'Zemin', '', 1200, '', '', '', '']];
  const b = fiyatTablo([{ad: 'Elektrik', r}], 'poz.xlsx');
  assert.deepEqual(b.fiyatlar.map(x => [x.poz, x.malzeme, x.montajli]), [['35.160.3101', 1850, true]]);
  // aynı dosya keşif olarak da okunur: miktar girilen satırın miktarı gelir
  const k = kesifTablo([{ad: 'Elektrik', r}], 'poz.xlsx').kalemler;
  assert.deepEqual(k.map(x => [x.poz, x.miktar]), [['35.160.3101', 120], ['35.170.1102', null]]);
  assert.equal(fiyatTablo([{ad: 'Boş', r: [['yalnız yazı']]}]).fiyatlar.length, 0);
});
