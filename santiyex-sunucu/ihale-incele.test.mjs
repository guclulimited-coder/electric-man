import test from 'node:test';
import assert from 'node:assert/strict';
import {girdiHazirla, kullaniciMetni, bulgulariDogrula, EN_COK_SAYFA, EN_COK_KARAKTER} from './ihale-incele.mjs';

const girdi = girdiHazirla({dosya: 'idari.pdf', sayfalar: [
  {no: 59, metin: 'Madde 40 - Genel hükümler.\nYüklenici işyerini teslim aldıktan sonra işe başlar.'},
  {no: 60, metin: 'Madde 41 - Gecikme halinde, her takvim günü için sözleşme bedelinin   binde altısı\noranında gecikme cezası uygulanır.'}]});

test('girdi: boş, çok sayfalı ve çok uzun istek sessizce kırpılmaz, hata döner', () => {
  assert.equal(girdiHazirla({}).hata, 'Okunacak sayfa yok');
  assert.match(girdiHazirla({sayfalar: Array.from({length: EN_COK_SAYFA + 1}, (_, i) => ({no: i + 1, metin: 'yazı'}))}).hata, /en çok/);
  assert.match(girdiHazirla({sayfalar: [{no: 1, metin: 'a'.repeat(EN_COK_KARAKTER + 1)}]}).hata, /karakter/);
  assert.equal(girdi.sayfalar.length, 2);
  assert.match(kullaniciMetni(girdi), /\[SAYFA 60\]\nMadde 41/);
});

test('alıntısı sayfada geçen bulgu kabul edilir (boşluk ve satır farkı önemsiz)', () => {
  const r = bulgulariDogrula(JSON.stringify({bulgular: [{tur: 'ceza', baslik: 'Gecikme cezası', ozet: 'Her gün için binde 6 ceza.', sayfa: 60, alinti: 'sözleşme bedelinin binde altısı oranında gecikme cezası uygulanır'}]}), girdi);
  assert.equal(r.bulgular.length, 1); assert.equal(r.atilan, 0);
  assert.deepEqual([r.bulgular[0].tur, r.bulgular[0].dosya, r.bulgular[0].sayfa], ['ceza', 'idari.pdf', 60]);
});

test('uydurma alıntı, yanlış sayfa, bilinmeyen tür ve verilmeyen sayfa atılır', () => {
  const r = bulgulariDogrula({bulgular: [
    {tur: 'ceza', baslik: 'x', ozet: 'Binde 10 ceza.', sayfa: 60, alinti: 'sözleşme bedelinin binde onu oranında gecikme cezası uygulanır'},
    {tur: 'ceza', baslik: 'x', ozet: 'Ceza.', sayfa: 59, alinti: 'sözleşme bedelinin binde altısı oranında gecikme cezası uygulanır'},
    {tur: 'uydurma', baslik: 'x', ozet: 'x', sayfa: 60, alinti: 'oranında gecikme cezası uygulanır'},
    {tur: 'sure', baslik: 'x', ozet: 'x', sayfa: 7, alinti: 'Yüklenici işyerini teslim aldıktan sonra işe başlar'},
    {tur: 'sure', baslik: 'x', ozet: 'x', sayfa: 59, alinti: 'işe başlar'},
    {tur: 'sure', baslik: 'İşe başlama', ozet: 'Yer tesliminden sonra işe başlanır.', sayfa: 59, alinti: 'Yüklenici işyerini teslim aldıktan sonra işe başlar'},
    {tur: 'sure', baslik: 'İşe başlama', ozet: 'Aynı hüküm yine.', sayfa: 59, alinti: 'Yüklenici işyerini teslim aldıktan sonra işe başlar.'}]}, girdi);
  assert.equal(r.bulgular.length, 1); assert.equal(r.bulgular[0].sayfa, 59); assert.equal(r.atilan, 5);
});

test('bozuk ya da boş model çıktısı çökmeden boş döner', () => {
  assert.deepEqual(bulgulariDogrula('anlamsız yazı', girdi), {bulgular: [], atilan: 0});
  assert.deepEqual(bulgulariDogrula('{"bulgular": [', girdi), {bulgular: [], atilan: 0});
});

test('yarıda kesilen çıktıdan tamamlanmış bulgular kurtarılır', () => {
  const kesik = '{"bulgular":[{"tur":"ceza","baslik":"Gecikme cezası","ozet":"Günlük binde 6.","sayfa":60,"alinti":"sözleşme bedelinin binde altısı oranında gecikme cezası uygulanır"},{"tur":"sure","baslik":"İşe başl';
  const r = bulgulariDogrula(kesik, girdi);
  assert.equal(r.bulgular.length, 1); assert.equal(r.bulgular[0].tur, 'ceza');
});
