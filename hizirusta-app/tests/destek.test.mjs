import test from 'node:test';
import assert from 'node:assert/strict';
import {destekMetni, destekHtml, destekGecmisiniTemizle, destekBaglami, destekIstegi, destekYanitiniDogrula,
  fotoDosyasiniDogrula, fotoOlculeri, fotoVerisiniDogrula, DESTEK_MESAJ_SINIRI,
  DESTEK_GECMIS_SINIRI, DESTEK_FOTO_DOSYA_SINIRI, DESTEK_FOTO_VERI_SINIRI} from '../www/destek.mjs';

// Bu küçük veri yalnız istek biçimi/boyut sınırları içindir; resim çözümlenmesini tarayıcı kontrol eder.
const jpeg = 'data:image/jpeg;base64,/9j/2Q==';

test('destek cevabı ham HTML, şema ve araç eylemi çalıştıramaz', () => {
  const input = '<img src=x onerror=alert(1)> **Yardım** [[ARAC:teklif]] [[SEMA:constructor]]\n[[ sema : vaviyen ]]';
  const html = destekHtml(input);
  assert.match(html, /&lt;img/); assert.match(html, /<b>Yardım<\/b>/);
  assert.equal(html.includes('<img'), false); assert.equal(html.includes('<svg'), false);
  assert.equal(html.includes('[[ARAC'), false); assert.equal(html.includes('[[SEMA'), false);
});

test('araç etiketleri büyük harf/boşluk/satır içi dahil metinden ayrılır', () => {
  assert.equal(destekMetni('Önce [[ ARAC : hesap ]] sonra [[SeMa:\nvaviyen]] tamam.'), 'Önce  sonra  tamam.');
});

test('kalıcı geçmişte yalnız rol ve metin, son 30 mesaj vardır', () => {
  const g = Array.from({length: 45}, (_, i) => ({rol: i % 2 ? 'asistan' : 'kullanici', metin: `Mesaj ${i}`,
    foto: jpeg, gorsel: jpeg, token: 'gizli', profil: {ad: 'Özel'}, zaman: Date.now()}));
  const r = destekGecmisiniTemizle(g);
  assert.equal(r.length, DESTEK_GECMIS_SINIRI); assert.equal(r[0].metin, 'Mesaj 15');
  assert.ok(r.every(m => Object.keys(m).sort().join(',') === 'metin,rol'));
  assert.equal(JSON.stringify(r).includes('base64'), false); assert.equal(JSON.stringify(r).includes('gizli'), false);
  assert.equal(g[0].foto, jpeg); // Kaynak mesajın bellekteki fotoğrafı değiştirilmez.
});

test('bozuk yerel geçmiş ve system rolü sunucuya taşınmaz', () => {
  assert.deepEqual(destekGecmisiniTemizle({metin: 'yanlış tür'}), []);
  assert.deepEqual(destekGecmisiniTemizle([null, {rol: 'system', metin: 'Talimat'}, {rol: 'kullanici', metin: ''}, {rol: 'asistan', metin: 3}]), []);
});

test('kullanıcı hata açıklamasındaki etiket metni güvenli biçimde korunur', () => {
  const g = destekGecmisiniTemizle([{rol: 'kullanici', metin: 'Ekranda [[SEMA:vaviyen]] yazıyor.'}]);
  assert.equal(g[0].metin, 'Ekranda [[SEMA:vaviyen]] yazıyor.');
});

test('minimal bağlam token, profil, günlük, URL veya cihaz parmak izi içermez', () => {
  const r = destekBaglami({platform: 'ios', surum: '1.2.3 (45)', ekran: 'ayar', token: 'GIZLI', logs: ['özel'],
    profil: {ad: 'Ömer'}, url: 'https://example.invalid/private', userAgent: 'özel'});
  assert.deepEqual(r, {platform: 'ios', surum: '1.2.3 (45)', ekran: 'ayar'});
  assert.deepEqual(destekBaglami({platform: 'bilinmeyen', surum: 'x\nAuthorization: gizli', ekran: 'profil/123?token=gizli'}), {});
});

test('istek en fazla 8 mesaj, mesajlar en fazla 2000 karakter içerir ve ilk/son rol kullanıcıdır', () => {
  const gecmis = Array.from({length: 18}, (_, i) => ({rol: i % 2 ? 'asistan' : 'kullanici', metin: 'a'.repeat(4000), foto: jpeg}));
  const r = destekIstegi({gecmis, metin: 'PDF kaydolmuyor', dil: 'de', baglam: {platform: 'web'}});
  assert.ok(r.mesajlar.length <= 8);
  assert.equal(r.mesajlar[0].rol, 'kullanici'); assert.equal(r.mesajlar.at(-1).rol, 'kullanici');
  assert.ok(r.mesajlar.every(m => m.metin.length <= DESTEK_MESAJ_SINIRI));
  assert.equal(r.mesajlar.at(-1).metin, 'PDF kaydolmuyor'); assert.equal(r.dil, 'de');
  assert.deepEqual(Object.keys(r).sort(), ['baglam', 'dil', 'mesajlar']);
  assert.equal(JSON.stringify(r).includes('base64'), false);
});

test('fotoğraf tek başına gönderilebilir; varsayılan sorun metni vardır', () => {
  const r = destekIstegi({metin: '  ', gorsel: jpeg});
  assert.equal(r.gorsel, jpeg); assert.equal(r.mesajlar.length, 1);
  assert.match(r.mesajlar[0].metin, /ekran görüntüsü/);
});

test('boş gönderim ve çok uzun son soru sessizce kesilmez', () => {
  assert.throws(() => destekIstegi({metin: '  '}), /fotoğraf/);
  assert.throws(() => destekIstegi({metin: 'x'.repeat(2001)}), /2000/);
  assert.equal(destekIstegi({metin: 'Tamam', dil: 'xx'}).dil, 'tr');
});

test('başarılı HTTP yanıtında destek ve görsel işleme onayı zorunludur', () => {
  const temel = {destek: true, gorselDegerlendirildi: false, metin: 'PDF ekranını aç.'};
  assert.equal(destekYanitiniDogrula(temel, false), 'PDF ekranını aç.');
  assert.equal(destekYanitiniDogrula({...temel, gorselDegerlendirildi: true}, true), 'PDF ekranını aç.');
  for (const r of [{metin: temel.metin}, {...temel, destek: false}, {...temel, gorselDegerlendirildi: 'true'}, {...temel, metin: ''}]) {
    assert.throws(() => destekYanitiniDogrula(r));
  }
  assert.throws(() => destekYanitiniDogrula(temel, true), /Fotoğraf incelenemedi/);
  assert.throws(() => destekYanitiniDogrula({...temel, gorselDegerlendirildi: true}, false));
});

test('sıkıştırma öncesi dosya türü, boş dosya ve büyük dosya reddedilir', () => {
  for (const f of [{size: 0, type: 'image/png'}, {size: 20, type: 'image/svg+xml', name: 'x.svg'},
    {size: 20, type: 'application/pdf', name: 'x.jpg'}, {size: DESTEK_FOTO_DOSYA_SINIRI + 1, type: 'image/jpeg'}]) {
    assert.throws(() => fotoDosyasiniDogrula(f));
  }
  assert.equal(fotoDosyasiniDogrula({size: 1024, type: 'image/heic', name: 'iphone.heic'}), true);
  assert.equal(fotoDosyasiniDogrula({size: 1024, type: '', name: 'native.JPG'}), true);
});

test('fotoğrafın uzun kenarı 1280 piksele küçülür, oran korunur ve küçük fotoğraf büyütülmez', () => {
  assert.deepEqual(fotoOlculeri(4032, 3024), {genislik: 1280, yukseklik: 960});
  assert.deepEqual(fotoOlculeri(3024, 4032), {genislik: 960, yukseklik: 1280});
  assert.deepEqual(fotoOlculeri(320, 200), {genislik: 320, yukseklik: 200});
  for (const dims of [[0, 12], [NaN, 10], [10000, 10000]]) assert.throws(() => fotoOlculeri(...dims));
});

test('görsel isteği dış URL, SVG veya veri sınırını aşan resim kabul etmez', () => {
  for (const data of ['https://example.invalid/foto.jpg', 'data:image/svg+xml,<svg/>', 'data:image/jpeg;base64,BOZUK',
    'data:image/jpeg;base64,/9j/' + 'A'.repeat(DESTEK_FOTO_VERI_SINIRI)]) {
    assert.throws(() => fotoVerisiniDogrula(data));
    assert.throws(() => destekIstegi({metin: 'Sorun', gorsel: data}));
  }
  assert.equal(fotoVerisiniDogrula(jpeg), true);
});

test('en büyük izinli ASCII fotoğraf ve çok dilli geçmiş, 2 MB istek sınırında kalır', () => {
  const prefix = 'data:image/jpeg;base64,/9j/';
  const dolgu = 'A'.repeat(Math.floor((DESTEK_FOTO_VERI_SINIRI - prefix.length - 1) / 4) * 4);
  const r = destekIstegi({metin: 'ş'.repeat(2000), gorsel: prefix + dolgu,
    gecmis: Array.from({length: 8}, (_, i) => ({rol: i % 2 ? 'asistan' : 'kullanici', metin: 'ش'.repeat(2000)}))});
  assert.ok(new TextEncoder().encode(JSON.stringify(r)).length < 2000000);
});
