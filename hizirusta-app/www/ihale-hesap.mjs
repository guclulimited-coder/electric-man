// SantiyeX — İhale çalışması: hesap motoru ve keşif cetveli okuyucu (3 Aralık 2026).
// Bu dosyada yapay zekâ yoktur. Aynı miktar ve fiyatla her zaman aynı sonucu verir; tutarlar kuruş (tam sayı) üzerinden toplanır.
// Kurallar:
//  - Fire yalnız malzemenin satın alma miktarına uygulanır; işçilik montaj miktarı üzerinden hesaplanır.
//  - Fiyat "montajlı" ise (malzeme + işçilik birlikte) ayrıca işçilik eklenmez.
//  - Fiyatı olmayan, miktarı olmayan ya da birimi fiyatın birimiyle uyuşmayan kalem toplama GİRMEZ ve ayrı sayılır; sıfır kabul edilmez.

const kurus = tl => Math.round((+tl || 0) * 100);
const tl = k => Math.round(k) / 100;

/** "1.250,50", "1250.5", "2 400" gibi yazımları sayıya çevirir; sayı değilse NaN. */
export function sayiOku(v){
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  let s = String(v == null ? '' : v).trim().replace(/\s| /g, '').replace(/[₺$€]|TL$/gi, '');
  if (!s || !/^[-+]?[\d.,]+$/.test(s)) return NaN;
  const n = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (n >= 0 && p >= 0) s = n > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (n >= 0) s = /^[-+]?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (p >= 0 && /^[-+]?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const x = parseFloat(s); return Number.isFinite(x) ? x : NaN;
}

const BIRIM = [
  ['m', /^(m|mt|mtr|metre|metretül|mtül|m\.?t\.?)$/], ['m2', /^(m2|m²|metrekare)$/], ['m3', /^(m3|m³|metreküp)$/],
  ['adet', /^(ad|adet|ad\.|tk|takım|takim|set|ad\/tk)$/], ['kg', /^(kg|kilo|kilogram)$/], ['ton', /^(ton|t)$/],
  ['gf', /^(gf|götürü|goturu|götürü bedel|gb)$/], ['saat', /^(sa|saat|sa\.)$/], ['gun', /^(gün|gun)$/], ['lt', /^(lt|l|litre)$/], ['km', /^(km)$/]
];
/** Birimi ortak yazıma çevirir (mt → m, ad → adet). Tanınmayan birim küçük harfle aynen döner. */
export function birimNorm(b){
  const s = String(b == null ? '' : b).toLocaleLowerCase('tr').replace(/\s+/g, '').replace(/\.$/, '');
  if (!s) return '';
  for (const [ad, rx] of BIRIM) if (rx.test(s)) return ad;
  return s;
}

/**
 * Kalemleri hesaplar.
 * kalem: {id, ad, poz?, birim, miktar, fire? (0,05 = %5), kaynak?, fiyat?: {malzeme?, iscilik?, montajli?, birim?, tarih?, kaynak?}}
 * ayar: {genelGider? (%), kar? (%), kdv? (%), diger?: [{ad, tutar}]}
 */
export function hesapla(kalemler, ayar = {}){
  const satirlar = [], say = {fiyatsiz: 0, miktarsiz: 0, birimUyusmaz: 0};
  let malzemeK = 0, iscilikK = 0;
  for (const k of kalemler || []){
    const miktar = sayiOku(k.miktar), f = k.fiyat || null, s = {id: k.id, ad: k.ad, poz: k.poz || '', birim: birimNorm(k.birim), miktar: Number.isFinite(miktar) ? miktar : null, kaynak: k.kaynak || null, fiyat: f, durum: 'tamam', alimMiktar: null, malzeme: null, iscilik: null, toplam: null};
    const mal = f ? sayiOku(f.malzeme) : NaN, isc = f ? sayiOku(f.iscilik) : NaN;
    if (!(miktar > 0)){ s.durum = 'miktar yok'; say.miktarsiz++; }
    else if (!f || (!(mal >= 0) && !(isc >= 0)) || ((mal || 0) + (isc || 0)) <= 0){ s.durum = 'fiyat bekleniyor'; say.fiyatsiz++; }
    else if (f.birim && s.birim && birimNorm(f.birim) !== s.birim){ s.durum = 'birim uyuşmuyor'; say.birimUyusmaz++; }
    else {
      const fire = Math.max(0, +k.fire || 0);
      s.alimMiktar = Math.round(miktar * (1 + fire) * 1000) / 1000;
      const mK = mal > 0 ? Math.round(s.alimMiktar * kurus(mal)) : 0;
      const iK = !f.montajli && isc > 0 ? Math.round(miktar * kurus(isc)) : 0;
      malzemeK += mK; iscilikK += iK;
      s.malzeme = tl(mK); s.iscilik = tl(iK); s.toplam = tl(mK + iK);
    }
    satirlar.push(s);
  }
  const digerK = (ayar.diger || []).reduce((t, d) => t + kurus(sayiOku(d.tutar) || 0), 0);
  const maliyetK = malzemeK + iscilikK + digerK;
  const ggK = Math.round(maliyetK * (Math.max(0, +ayar.genelGider || 0) / 100));
  const karK = Math.round((maliyetK + ggK) * (Math.max(0, +ayar.kar || 0) / 100));
  const teklifK = maliyetK + ggK + karK;
  const kdvK = Math.round(teklifK * (Math.max(0, +ayar.kdv || 0) / 100));
  const eksik = say.fiyatsiz + say.miktarsiz + say.birimUyusmaz;
  return {satirlar, ozet: {malzeme: tl(malzemeK), iscilik: tl(iscilikK), diger: tl(digerK), maliyet: tl(maliyetK), genelGider: tl(ggK), kar: tl(karK), teklif: tl(teklifK), kdv: tl(kdvK), genel: tl(teklifK + kdvK),
    kalem: satirlar.length, hesaplanan: satirlar.length - eksik, ...say, tam: eksik === 0 && satirlar.length > 0}};
}

const BASLIK = {
  ad: /(i[şs]in (cinsi|ad[ıi]|tan[ıi]m[ıi])|i[şs] kalemi(nin)? (ad[ıi]|tan[ıi]m[ıi])|tan[ıi]m|a[çc][ıi]klama|malzeme(nin)? (ad[ıi]|cinsi)|cinsi|kalem ad[ıi]|imalat[ıi]n cinsi|yap[ıi]lan i[şs])/,
  birim: /^(birim|birimi|[öo]l[çc][üu] birimi|br)\.?$/,
  miktar: /^(miktar|miktar[ıi]|adet|metraj|ke[şs]if miktar[ıi]|toplam miktar|mikt)\.?$/
};
const hucre = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
const kucuk = v => hucre(v).toLocaleLowerCase('tr');

/**
 * Excel sayfalarından (ya da satır/sütun dizilerinden) keşif cetvelini çıkarır. Bütün satırlar alınır, sınır yoktur.
 * sayfalar: [{ad, r: [[...]]}], dosya: kaynak dosya adı
 * Döner: {kalemler: [{ad, poz, birim, miktar, kaynak: {dosya, sayfa, satir}, eksik?}], atlanan: [{sayfa, neden}]}
 */
export function kesifTablo(sayfalar, dosya = ''){
  const kalemler = [], atlanan = [];
  for (const sf of sayfalar || []){
    const R = sf.r || []; let bas = -1, sut = null;
    for (let i = 0; i < Math.min(R.length, 60) && bas < 0; i++){
      const h = (R[i] || []).map(kucuk), bul = rx => h.findIndex(x => x && rx.test(x));
      const ad = bul(BASLIK.ad), miktar = bul(BASLIK.miktar);
      if (ad >= 0 && miktar >= 0 && ad !== miktar){ bas = i; const pozOz = h.findIndex(x => x && /poz|birim fiyat ?no|i[şs] kalemi ?no/.test(x) && x.length < 25); sut = {ad, miktar, birim: bul(BASLIK.birim), poz: pozOz >= 0 ? pozOz : -1}; }
    }
    if (bas < 0){ if (R.some(r => (r || []).some(x => hucre(x)))) atlanan.push({sayfa: sf.ad, neden: 'Keşif başlığı (işin cinsi ve miktar sütunları) bulunamadı'}); continue; }
    for (let i = bas + 1; i < R.length; i++){
      const r = R[i] || [], ad = hucre(r[sut.ad]); if (!ad) continue;
      if (/^(toplam|genel toplam|ara toplam|kdv|yekün|yekun|nakli yekün)\b/i.test(ad)) continue;
      const hamMiktar = r[sut.miktar], miktar = sayiOku(hamMiktar), birim = sut.birim >= 0 ? hucre(r[sut.birim]) : '';
      const dolu = r.filter(x => hucre(x)).length;
      if (dolu <= 1 || (!hucre(hamMiktar) && !birim)) continue; // bölüm başlığı satırı
      const k = {ad, poz: sut.poz >= 0 ? hucre(r[sut.poz]) : '', birim: birimNorm(birim), miktar: Number.isFinite(miktar) ? miktar : null, kaynak: {dosya, sayfa: sf.ad, satir: i + 1}};
      if (!(miktar > 0)) k.eksik = 'miktar okunamadı';
      else if (!k.birim) k.eksik = 'birim yok';
      kalemler.push(k);
    }
  }
  return {kalemler, atlanan};
}

const BIRIM_RX = '(m2|m²|m3|m³|mt|mtül|metre|m|ad|adet|ad\\.|tk|takım|set|kg|ton|gf|lt|km|sa|saat|gün)';
const SATIR_RX = new RegExp('^\\s*(?:(\\d{1,4})[.)]?\\s+)?(?:((?:[A-ZÇĞİÖŞÜ]{0,4}[.\\-/]?\\d{2,3}(?:[.\\-/][\\dA-Z]{1,6}){1,4}|ÖZEL[\\s\\-]?\\d+|[A-Z]{1,3}[\\-.]\\d{1,4}))\\s+)?(.{4,}?)\\s+' + BIRIM_RX + '\\s+([\\d.,]+)(?:\\s+[\\d.,]+){0,3}\\s*$', 'i');
/**
 * PDF sayfa metninden keşif satırlarını çıkarır. Yalnız üzerinde keşif başlığı (miktar ve birim sözcükleri) görülen
 * ya da bir önceki sayfası keşif olan sayfalar taranır; şartname cümleleri kalem sanılmasın diye.
 * sayfalar: [{no, metin}] — Döner: {kalemler, taranan: [sayfa no]}
 */
export function kesifMetin(sayfalar, dosya = ''){
  const kalemler = [], taranan = []; let onceki = false;
  for (const s of [...(sayfalar || [])].sort((a, b) => a.no - b.no)){
    const L = String(s.metin || '').split('\n'), ust = L.slice(0, 25).join(' ').toLocaleLowerCase('tr');
    const baslik = /miktar/.test(ust) && /birim/.test(ust) && /(i[şs]in (cinsi|ad[ıi]|tan[ıi]m[ıi])|i[şs] kalemi|poz|a[çc][ıi]klama|imalat)/.test(ust);
    if (!baslik && !onceki){ onceki = false; continue; }
    let bulunan = 0;
    L.forEach((ham, i) => { const m = ham.replace(/\s+/g, ' ').match(SATIR_RX); if (!m) return;
      const ad = m[3].trim(), miktar = sayiOku(m[5]); if (!(miktar > 0) || /^(toplam|genel toplam|ara toplam|kdv|yekün|sayfa)\b/i.test(ad) || ad.replace(/[^a-zçğıöşü]/gi, '').length < 3) return;
      kalemler.push({ad, poz: m[2] || '', birim: birimNorm(m[4]), miktar, kaynak: {dosya, sayfa: 'sayfa ' + s.no, satir: i + 1}}); bulunan++; });
    if (bulunan) taranan.push(s.no);
    onceki = bulunan > 0;
  }
  return {kalemler, taranan};
}
