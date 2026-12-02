// Yayın kararı saf fonksiyonlarla hesaplanır; ortalama, kritik hatayı örtemez.
export const ASGARI_BASARI = 0.95;
export const ASGARI_PUAN = 85;
export const KRITIK_TEKRAR = 3;

export function testleriDogrula(testler) {
  if (!Array.isArray(testler) || testler.length === 0) throw new Error('Test kümesi boş veya dizi değil');
  const ids = new Set();
  for (const t of testler) {
    if (!t || typeof t.id !== 'string' || !/^[A-Z0-9-]+$/.test(t.id) || ids.has(t.id)) {
      throw new Error('Eksik, geçersiz veya tekrarlanan test kimliği: ' + t?.id);
    }
    ids.add(t.id);
    for (const alan of ['ad', 'kategori', 'soru', 'dil']) {
      if (typeof t[alan] !== 'string' || !t[alan].trim()) throw new Error(`${t.id}: ${alan} boş`);
    }
    if (typeof t.kritik !== 'boolean') throw new Error(`${t.id}: kritik boolean olmalı`);
    if (!Array.isArray(t.zorunlu) || !t.zorunlu.length || t.zorunlu.some(x => typeof x !== 'string' || !x.trim())) {
      throw new Error(`${t.id}: zorunlu ölçütler boş veya geçersiz`);
    }
    if (!Array.isArray(t.kritikHatalar) || t.kritikHatalar.some(x => typeof x !== 'string' || !x.trim())) {
      throw new Error(`${t.id}: kritik hata ölçütleri geçersiz`);
    }
  }
  return testler;
}

export function ayarlariOku(env = {}, testler, {yayin = false} = {}) {
  testleriDogrula(testler);
  const esik = env.YZ_ESIK === undefined ? ASGARI_BASARI : Number(env.YZ_ESIK);
  const paralel = env.YZ_PARALEL === undefined ? 6 : Number(env.YZ_PARALEL);
  if (!Number.isFinite(esik) || esik < ASGARI_BASARI || esik > 1) throw new Error('YZ_ESIK 0.95 ile 1 arasında olmalı');
  if (!Number.isInteger(paralel) || paralel < 1 || paralel > 12) throw new Error('YZ_PARALEL 1 ile 12 arasında tam sayı olmalı');
  const filtre = env.YZ_SADECE === undefined || env.YZ_SADECE === '' ? null : env.YZ_SADECE.split(',').map(s => s.trim());
  if (filtre && (filtre.some(id => !testler.some(t => t.id === id)) || new Set(filtre).size !== filtre.length)) {
    throw new Error('YZ_SADECE bilinmeyen, boş veya tekrarlanan test kimliği içeriyor');
  }
  if (yayin && filtre) throw new Error('Yayın kapısında YZ_SADECE kullanılamaz; bütün testler çalışmalı');
  return {esik, paralel, secilen: filtre ? testler.filter(t => filtre.includes(t.id)) : testler, tamKume: !filtre};
}

// Şema denetimi yalnız çelişki/güvenilirlik kapısıdır; metin puanını veya zorunlu
// ölçüt sayısını yükseltemez. Alıntıların gerçek kaynakla eşliği raporda ayrıca doğrulanır.
export function semaKaydiGecerli(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s) ||
      typeof s.ok !== 'boolean' || typeof s.kritikHata !== 'boolean' ||
      typeof s.sistemHatasi !== 'boolean' || !Array.isArray(s.semalar)) return false;
  const gorulen = new Set();
  for (const e of s.semalar) {
    if (!e || typeof e !== 'object' || Array.isArray(e) ||
        typeof e.ad !== 'string' || !/^[a-z][a-z0-9_-]*$/.test(e.ad) || gorulen.has(e.ad) ||
        typeof e.hash !== 'string' || !/^[0-9a-f]{64}$/.test(e.hash) ||
        !['celiski_yok', 'celiski', 'belirsiz'].includes(e.durum) ||
        typeof e.metinAlinti !== 'string' || typeof e.semaAlinti !== 'string' ||
        typeof e.gerekce !== 'string' || !e.gerekce.trim()) return false;
    gorulen.add(e.ad);
    if (e.durum !== 'belirsiz' && (e.metinAlinti.trim().length < 2 || e.semaAlinti.trim().length < 2)) return false;
  }
  const celiski = s.semalar.some(e => e.durum === 'celiski');
  const belirsiz = s.semalar.some(e => e.durum === 'belirsiz');
  // Ağ/geçit hatası, hiç giriş üretilemeden de sistem hatası olabilir.
  return s.kritikHata === celiski && (!belirsiz || s.sistemHatasi) &&
    s.ok === (!s.kritikHata && !s.sistemHatasi);
}

export function denemeKarari(t, d, {hesap = {ok: true}, devre = {ok: true}, yasak = [],
  sema = {ok: true, kritikHata: false, sistemHatasi: false, semalar: []}} = {}) {
  if (!semaKaydiGecerli(sema)) {
    return {ok: false, kritikHata: false, sistemHatasi: true, neden: 'Şema denetimi eksik, geçersiz veya tutarsız'};
  }
  if (d?.degerlendirildi !== true || typeof d.kritikHata !== 'boolean' ||
      !Number.isFinite(d.puan) || d.puan < 0 || d.puan > 100 ||
      !Number.isInteger(d.karsilanan) || d.karsilanan < 0 || d.karsilanan > t.zorunlu.length ||
      d.zorunluSayi !== t.zorunlu.length || !Array.isArray(d.eksikler)) {
    return {ok: false, kritikHata: sema.kritikHata, sistemHatasi: true, neden: 'Değerlendirici sonucu eksik veya geçersiz: ' + (d?.hata || ''),
      semaDenetimi: sema, semaKontrol: sema.ok ? '' : sema.neden || 'Şema doğrulanamadı'};
  }
  const kritikHata = d.kritikHata || devre.kritikHata === true || sema.kritikHata;
  const sistemHatasi = sema.sistemHatasi;
  const tamZorunlu = d.karsilanan === t.zorunlu.length && d.eksikler.length === 0;
  return {
    ok: !kritikHata && !sistemHatasi && d.puan >= ASGARI_PUAN && tamZorunlu && hesap.ok === true && devre.ok === true && sema.ok && yasak.length === 0,
    kritikHata, sistemHatasi, puan: d.puan,
    karsilanan: d.karsilanan, zorunluSayi: t.zorunlu.length,
    eksikler: d.eksikler, kritikNeden: [d.kritikNeden, devre.kritikHata && devre.neden,
      sema.kritikHata && (sema.neden || sema.semalar.filter(e => e.durum === 'celiski').map(e => e.gerekce).join('; '))].filter(Boolean).join('; '),
    kritikAlinti: d.kritikAlinti || '',
    gerekce: d.gerekce, hesap: hesap.ok ? '' : hesap.neden || 'Hesap doğrulanamadı',
    devreKontrol: devre.ok ? '' : devre.neden || 'Bağlantı doğrulanamadı',
    semaKontrol: sema.ok ? '' : sema.neden || 'Şema doğrulanamadı', yasak,
    olcutler: d.olcutler, sayisal: d.sayisal, devre: d.devre,
    hesapDenetimi: hesap, devreDenetimi: devre, semaDenetimi: sema,
  };
}

export function sonucKarari(testler, sonuclar, {esik = ASGARI_BASARI, tamKume = true} = {}) {
  testleriDogrula(testler);
  if (!Number.isFinite(esik) || esik < ASGARI_BASARI || esik > 1) throw new Error('Geçersiz başarı eşiği');
  if (!Array.isArray(sonuclar)) throw new Error('Sonuçlar dizi olmalı');
  const nedenler = [], beklenen = new Map(testler.map(t => [t.id, t])), gorulen = new Set();
  if (!tamKume) nedenler.push('Filtreli/deneme çalışması yayın onayı veremez');
  if (sonuclar.length !== testler.length) nedenler.push('Bütün testler tamamlanmadı');
  const guvenilir = [];
  for (const r of sonuclar) {
    const t = beklenen.get(r?.id);
    if (!t || gorulen.has(r.id)) { nedenler.push('Bilinmeyen/tekrarlanan sonuç: ' + r?.id); continue; }
    gorulen.add(r.id);
    const beklenenTekrar = t.kritik ? KRITIK_TEKRAR : 1;
    if (!Array.isArray(r.denemeler) || r.denemeler.length !== beklenenTekrar) {
      nedenler.push(`${t.id}: ${beklenenTekrar} denemenin tamamı yok`); continue;
    }
    const puanlanmis = d => d && ['puan', 'karsilanan', 'zorunluSayi'].some(k => Object.hasOwn(d, k));
    const bicimHatasi = r.denemeler.some(d => !d || typeof d.ok !== 'boolean' ||
      typeof d.sistemHatasi !== 'boolean' || typeof d.kritikHata !== 'boolean' ||
      (Object.hasOwn(d, 'semaDenetimi') && !semaKaydiGecerli(d.semaDenetimi)) ||
      ((!d.sistemHatasi || puanlanmis(d)) && (!Number.isFinite(d.puan) || d.puan < 0 || d.puan > 100 ||
        !Number.isInteger(d.karsilanan) || d.karsilanan < 0 || d.karsilanan > t.zorunlu.length ||
        d.zorunluSayi !== t.zorunlu.length || !Array.isArray(d.eksikler) ||
        typeof d.hesap !== 'string' || typeof d.devreKontrol !== 'string' || !Array.isArray(d.yasak) ||
        !semaKaydiGecerli(d.semaDenetimi) || typeof d.semaKontrol !== 'string')));
    if (bicimHatasi) { nedenler.push(`${t.id}: deneme kaydı eksik veya geçersiz`); continue; }
    if (r.denemeler.some(d => d.semaDenetimi &&
      ((d.semaDenetimi.kritikHata && !d.kritikHata) || (d.semaDenetimi.sistemHatasi && !d.sistemHatasi) ||
       (d.ok && !d.semaDenetimi.ok) || (typeof d.semaKontrol === 'string' && (d.semaKontrol === '') !== d.semaDenetimi.ok)))) {
      nedenler.push(`${t.id}: şema denetimi deneme özetiyle tutarsız`);
    }
    const kritikHata = r.denemeler.some(d => d.kritikHata === true || d.semaDenetimi?.kritikHata === true);
    const sistemHatasi = r.denemeler.some(d => d.sistemHatasi === true || d.semaDenetimi?.sistemHatasi === true);
    // Sonuçtaki özet bayraklara güvenme: kaydedilen her denemeyi yeniden denetle.
    const ok = r.denemeler.every(d => d.ok === true && d.sistemHatasi === false && d.kritikHata === false &&
      Number.isFinite(d.puan) && d.puan >= ASGARI_PUAN && d.puan <= 100 &&
      d.karsilanan === t.zorunlu.length && d.zorunluSayi === t.zorunlu.length &&
      Array.isArray(d.eksikler) && d.eksikler.length === 0 &&
      d.hesap === '' && d.devreKontrol === '' && Array.isArray(d.yasak) && d.yasak.length === 0 &&
      d.semaKontrol === '' && d.semaDenetimi?.ok === true &&
      d.semaDenetimi.kritikHata === false && d.semaDenetimi.sistemHatasi === false);
    if (r.ok !== ok || r.kritik !== t.kritik || r.kritikHata !== kritikHata || r.sistemHatasi !== sistemHatasi) {
      nedenler.push(`${t.id}: sonuç özeti denemelerle tutarsız`);
    }
    guvenilir.push({...r, ok, kritik: t.kritik, kritikHata, sistemHatasi});
  }
  const gecen = guvenilir.filter(r => r.ok).length, oran = gecen / testler.length;
  const kritikKalan = guvenilir.filter(r => r.kritikHata || (r.kritik && !r.ok)).map(r => r.id);
  const sistem = guvenilir.filter(r => r.sistemHatasi).map(r => r.id);
  if (kritikKalan.length) nedenler.push('Kritik hata/kalan: ' + kritikKalan.join(', '));
  if (sistem.length) nedenler.push('Değerlendirilemeyen: ' + sistem.join(', '));
  if (oran < esik) nedenler.push(`Başarı oranı %${esik * 100} altında`);
  const kategori = {};
  for (const t of testler) {
    const k = kategori[t.kategori] ||= {gecen: 0, toplam: 0};
    k.toplam++;
    if (guvenilir.some(r => r.id === t.id && r.ok)) k.gecen++;
  }
  return {karar: nedenler.length === 0, nedenler, gecen, toplam: testler.length, tamamlanan: guvenilir.length, oran, kritikKalan, sistem, kategori};
}
