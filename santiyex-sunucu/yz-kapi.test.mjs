import test from 'node:test';
import assert from 'node:assert/strict';
import {testleriDogrula, ayarlariOku, denemeKarari, sonucKarari, semaKaydiGecerli} from './yz-kapi.mjs';

const soru = (id = 'EL-TEST-001', kritik = false) => ({id, ad: id, kategori: 'elektrik', soru: 'Bağlantıyı açıkla', dil: 'tr', kritik,
  zorunlu: ['Doğru faz bağlantısı', 'Doğru nötr bağlantısı'], kritikHatalar: ['Kısa devre']});
const hakem = ek => ({degerlendirildi: true, kritikHata: false, kritikNeden: '', puan: 95, karsilanan: 2, zorunluSayi: 2, eksikler: [], gerekce: 'Doğru', ...ek});
const sonuc = (t, denemeler = Array.from({length: t.kritik ? 3 : 1}, () => denemeKarari(t, hakem()))) => ({
  id: t.id, kritik: t.kritik, ok: denemeler.every(d => d.ok), kritikHata: denemeler.some(d => d.kritikHata === true),
  sistemHatasi: denemeler.some(d => d.sistemHatasi === true), denemeler,
});
const sema = (durum = 'celiski_yok', ek = {}) => ({
  ok: durum === 'celiski_yok', kritikHata: durum === 'celiski', sistemHatasi: durum === 'belirsiz',
  semalar: [{ad: 'vaviyen', hash: 'a'.repeat(64), durum,
    metinAlinti: 'L1 ikinci anahtarın L1 ucuna bağlanır.', semaAlinti: '<line x1="180" y1="100" x2="360" y2="100"/>',
    gerekce: durum === 'celiski_yok' ? 'Açık bağlantılar tutarlı.' : durum === 'celiski' ? 'Metin ile çizim çelişiyor.' : 'Bağlantı belirlenemedi.'}],
  ...ek,
});

test('Yüksek puan eksik zorunlu ölçütü örtemez; %60 yeterli değildir', () => {
  const t = {...soru(), zorunlu: ['a', 'b', 'c', 'd', 'e', 'f']};
  const d = denemeKarari(t, hakem({puan: 100, karsilanan: 4, zorunluSayi: 6, eksikler: ['e', 'f']}));
  assert.equal(d.ok, false);
});

test('Bütün ölçütler ve en az 85 puan gerekir', () => {
  assert.equal(denemeKarari(soru(), hakem({puan: 84})).ok, false);
  assert.equal(denemeKarari(soru(), hakem({puan: 85})).ok, true);
  assert.equal(denemeKarari(soru(), hakem({eksikler: ['Çelişkili beyan']})).ok, false);
});

test('Hakem şema ve sayı tutarsızlığı sistem hatasıdır', () => {
  for (const ek of [{karsilanan: 3}, {karsilanan: 1.2}, {zorunluSayi: 1}, {puan: NaN}, {puan: 101}, {kritikHata: 'false'}, {eksikler: null}]) {
    const d = denemeKarari(soru(), hakem(ek));
    assert.equal(d.ok, false); assert.equal(d.sistemHatasi, true);
  }
});

test('Hesap ve devre denetimleri yüksek hakem puanından bağımsızdır', () => {
  assert.equal(denemeKarari(soru(), hakem(), {hesap: {ok: false, neden: 'Birim yanlış'}}).ok, false);
  const d = denemeKarari(soru(), hakem(), {devre: {ok: false, kritikHata: true, neden: 'L-N kısa devre'}});
  assert.equal(d.ok, false); assert.equal(d.kritikHata, true);
});

test('Kritik olmayan işaretli bir sorudaki kritik hata da %99 başarıda yayını engeller', () => {
  const T = Array.from({length: 100}, (_, i) => soru(`EL-${i}`));
  const S = T.map(t => sonuc(t));
  S[0] = sonuc(T[0], [denemeKarari(T[0], hakem({kritikHata: true, kritikNeden: 'PE gezgin olarak kullanıldı'}))]);
  const k = sonucKarari(T, S);
  assert.equal(k.oran, 0.99); assert.equal(k.karar, false); assert.deepEqual(k.kritikKalan, ['EL-0']);
});

test('Kritik sorunun üç denemesinden birinin başarısızlığı engeller', () => {
  const t = soru('EL-KRITIK', true), D = [denemeKarari(t, hakem()), denemeKarari(t, hakem({karsilanan: 1, eksikler: ['Nötr eksik']})), denemeKarari(t, hakem())];
  assert.equal(sonucKarari([t], [sonuc(t, D)]).karar, false);
});

test('Sistem hatası düşük hata oranında bile engeller', () => {
  const T = Array.from({length: 100}, (_, i) => soru(`EL-${i}`)), S = T.map(t => sonuc(t));
  S[0] = sonuc(T[0], [{ok: false, kritikHata: false, sistemHatasi: true, neden: 'HTTP 503'}]);
  assert.equal(sonucKarari(T, S).karar, false);
});

test('Yalnız kritik olmayan kalite eksikleri için %95 sınırı korunur', () => {
  const T = Array.from({length: 100}, (_, i) => soru(`EL-${i}`)), S = T.map(t => sonuc(t));
  for (let i = 0; i < 5; i++) S[i] = sonuc(T[i], [denemeKarari(T[i], hakem({puan: 80}))]);
  assert.equal(sonucKarari(T, S).karar, true);
  S[5] = sonuc(T[5], [denemeKarari(T[5], hakem({puan: 80}))]);
  assert.equal(sonucKarari(T, S).karar, false);
});

test('Boş, eksik, yinelenen ve bilinmeyen sonuçlar engellenir', () => {
  const t = soru(), u = soru('EL-TEST-002'), r = sonuc(t);
  assert.throws(() => testleriDogrula([]));
  assert.throws(() => testleriDogrula([t, t]));
  assert.throws(() => testleriDogrula([{...t, zorunlu: []}]));
  for (const S of [[], [r], [r, r], [r, {...sonuc(u), id: 'YOK'}]]) assert.equal(sonucKarari([t, u], S).karar, false);
});

test('Eksik tekrar veya değiştirilmiş özet başarılı rapor oluşturamaz', () => {
  const t = soru('EL-KRITIK', true), r = sonuc(t);
  assert.equal(sonucKarari([t], [{...r, denemeler: r.denemeler.slice(0, 2)}]).karar, false);
  assert.equal(sonucKarari([t], [{...r, kritik: false}]).karar, false);
  assert.equal(sonucKarari([t], [{...r, denemeler: r.denemeler.map(d => ({...d, puan: 40}))}]).karar, false);
});

test('Eksik hakem verisi normal kalite hatası sayılıp yüzde beş bütçesinde gizlenemez', () => {
  const T = Array.from({length: 100}, (_, i) => soru(`EL-${i}`)), S = T.map(t => sonuc(t));
  S[0] = sonuc(T[0], [{ok: false, kritikHata: false, sistemHatasi: false}]);
  assert.equal(sonucKarari(T, S).karar, false);
});

test('Tam başarılı çalışma geçer; daraltılmış çalışma yayın onayı veremez', () => {
  const t = soru();
  assert.equal(sonucKarari([t], [sonuc(t)]).karar, true);
  assert.equal(sonucKarari([t], [sonuc(t)], {tamKume: false}).karar, false);
  assert.equal(ayarlariOku({YZ_SADECE: t.id}, [t]).tamKume, false);
  assert.throws(() => ayarlariOku({YZ_SADECE: t.id}, [t], {yayin: true}), /YZ_SADECE/);
  assert.throws(() => ayarlariOku({YZ_SADECE: 'YOK'}, [t]));
});

test('NaN, düşük eşik ve sıfır/parçalı paralellik kabul edilmez', () => {
  const T = [soru()];
  for (const YZ_ESIK of ['', 'NaN', 'Infinity', '0', '0.94', '1.01']) assert.throws(() => ayarlariOku({YZ_ESIK}, T));
  for (const YZ_PARALEL of ['', 'NaN', 'Infinity', '0', '-1', '1.5', '13']) assert.throws(() => ayarlariOku({YZ_PARALEL}, T));
  assert.equal(ayarlariOku({YZ_ESIK: '1', YZ_PARALEL: '12'}, T).paralel, 12);
});

test('Şemasız cevap için açık denetim kaydı yazılır; şema eksik metin ölçütünü tamamlayamaz', () => {
  const t = soru(), d = denemeKarari(t, hakem());
  assert.deepEqual(d.semaDenetimi, {ok: true, kritikHata: false, sistemHatasi: false, semalar: []});
  assert.equal(d.semaKontrol, '');
  const eksik = denemeKarari(t, hakem({karsilanan: 1, eksikler: ['Nötr metinde yok']}), {sema: sema()});
  assert.equal(eksik.ok, false);
  assert.equal(eksik.karsilanan, 1);
  assert.equal(eksik.puan, 95);
});

test('Metin-şema çelişkisi kritik olmayan soruda ve %99 başarıda da yayını engeller', () => {
  const T = Array.from({length: 100}, (_, i) => soru(`EL-${i}`)), S = T.map(t => sonuc(t));
  const d = denemeKarari(T[0], hakem({puan: 100}), {sema: sema('celiski')});
  assert.equal(d.ok, false); assert.equal(d.kritikHata, true); assert.equal(d.sistemHatasi, false);
  assert.match(d.kritikNeden, /çizim çelişiyor/);
  S[0] = sonuc(T[0], [d]);
  const k = sonucKarari(T, S);
  assert.equal(k.oran, 0.99); assert.equal(k.karar, false); assert.deepEqual(k.kritikKalan, ['EL-0']);
});

test('Şema belirsizliği ve boş ağ hatası sistem hatası olarak yayını engeller', () => {
  const t = soru();
  for (const s of [sema('belirsiz'), {ok: false, kritikHata: false, sistemHatasi: true, semalar: [], neden: 'HTTP 503'}]) {
    const d = denemeKarari(t, hakem(), {sema: s});
    assert.equal(d.ok, false); assert.equal(d.sistemHatasi, true); assert.equal(d.kritikHata, false);
    assert.equal(sonucKarari([t], [sonuc(t, [d])]).karar, false);
  }
});

test('Geçersiz şema biçimi veya girişlerle uyuşmayan bayraklar kapalı başarısız olur', () => {
  const s = sema();
  for (const bozuk of [undefined, null, {}, [], {...s, ok: 'true'}, {...s, semalar: null},
    {...s, kritikHata: true}, {...s, ok: false},
    {...s, semalar: [{...s.semalar[0], hash: ''}]},
    {...s, semalar: [{...s.semalar[0], metinAlinti: ''}]},
    {...s, semalar: [s.semalar[0], s.semalar[0]]},
    {...s, semalar: [{...s.semalar[0], durum: 'gecerli'}]},
    {...sema('belirsiz'), sistemHatasi: false},
    {...sema('celiski'), kritikHata: false}]) {
    assert.equal(semaKaydiGecerli(bozuk), false);
    // Seçenek hiç verilmezse varsayılan şemasız kayıt kullanılır; açık null/geçersiz kayıt reddedilir.
    if (bozuk !== undefined) {
      const d = denemeKarari(soru(), hakem(), {sema: bozuk});
      assert.equal(d.ok, false); assert.equal(d.sistemHatasi, true);
    }
  }
  assert.equal(semaKaydiGecerli(sema('belirsiz', {semalar: [{...sema('belirsiz').semalar[0], metinAlinti: '', semaAlinti: ''}]})), true);
});

test('Puanlanmış rapordan şema denetimi veya sonuç alanı silinirse %99 başarıyla geçilemez', () => {
  for (const alan of ['semaDenetimi', 'semaKontrol']) {
    const T = Array.from({length: 100}, (_, i) => soru(`EL-${i}`)), S = T.map(t => sonuc(t));
    delete S[0].denemeler[0][alan];
    assert.equal(sonucKarari(T, S).karar, false, alan);
  }
});

test('Eski başarılı üst bayraklar içteki şema çelişkisini veya sistem hatasını gizleyemez', () => {
  const t = soru();
  for (const durum of ['celiski', 'belirsiz']) {
    const r = sonuc(t);
    r.denemeler[0].semaDenetimi = sema(durum);
    // ok/kritikHata/sistemHatasi/semaKontrol üst alanları bilerek değiştirilmez.
    const k = sonucKarari([t], [r]);
    assert.equal(k.karar, false);
    assert.deepEqual(durum === 'celiski' ? k.kritikKalan : k.sistem, [t.id]);
    assert.ok(k.nedenler.some(n => /şema denetimi/.test(n)));
  }
});

test('Yalnız iç şema bayrağını değiştirip girişleri saklamak da geçerli rapor değildir', () => {
  const t = soru();
  for (const alan of ['ok', 'kritikHata', 'sistemHatasi']) {
    const r = sonuc(t);
    r.denemeler[0].semaDenetimi[alan] = !r.denemeler[0].semaDenetimi[alan];
    assert.equal(sonucKarari([t], [r]).karar, false, alan);
  }
});

test('Puanlamaya ulaşamayan sistem hatası şema kaydı olmadan da açıkça başarısızdır', () => {
  const t = soru(), r = sonuc(t, [{ok: false, kritikHata: false, sistemHatasi: true, neden: 'Asistan cevap vermedi'}]);
  const k = sonucKarari([t], [r]);
  assert.equal(k.karar, false); assert.deepEqual(k.sistem, [t.id]);
  const puanli = denemeKarari(t, hakem(), {sema: {ok: false, kritikHata: false, sistemHatasi: true, semalar: []}});
  delete puanli.semaDenetimi;
  assert.equal(sonucKarari([t], [sonuc(t, [puanli])]).karar, false);
});
