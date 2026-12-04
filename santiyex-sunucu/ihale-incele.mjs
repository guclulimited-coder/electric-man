// SantiyeX — İhale çalışması: şartname sayfalarından kapsam, şart ve risk çıkarma (4 Aralık 2026).
// Model yalnız verilen sayfa metnini okur. Her bulgu, geldiği sayfadan kısa bir alıntı taşımak zorundadır;
// alıntı o sayfanın metninde gerçekten geçmiyorsa bulgu ATILIR (uydurma bulgu kullanıcıya gitmez).

export const TURLER = {
  kapsam: 'İş kapsamı', sure: 'Süre ve tarihler', odeme: 'Ödeme ve hakediş', teminat: 'Teminat', ceza: 'Ceza ve kesinti',
  yeterlilik: 'Yeterlilik ve belgeler', teknik: 'Teknik şart', fiyatfarki: 'Fiyat farkı', sorumluluk: 'Yüklenici sorumluluğu', risk: 'Riskli madde'
};
export const EN_COK_KARAKTER = 16000, EN_COK_SAYFA = 14, EN_COK_CIKTI = 6000;

export const SISTEM = `Sen Türkiye'de kamu ve özel sektör ihalelerinde çalışan deneyimli bir elektrik taahhüt mühendisisin. Sana bir ihale belgesinin birkaç sayfasının metni veriliyor. Görevin, teklif maliyetini ya da riskini etkileyen hükümleri bulup çıkarmak.

Kurallar:
- YALNIZ verilen metinde yazanı çıkar. Metinde olmayan hiçbir şeyi ekleme, tahmin yürütme, genel mevzuat bilgisi yazma.
- Her bulgu için "sayfa" (metinde [SAYFA n] ile verilen numara) ve "alinti" ver: alıntı o sayfadan HARFİ HARFİNE kopyalanmış, 30-140 karakterlik kesintisiz bir parça olmalı. Alıntıyı değiştirme, kısaltma, düzeltme.
- "ozet": hükmün ne dediğini kendi cümlenle, rakamlarıyla birlikte TEK cümlede (en çok 30 kelime) yaz. Yorum katma.
- En çok 15 bulgu ver; en önemlilerini seç. Düşünceni, açıklama ya da giriş cümlesi yazma: cevabın ilk karakteri { olmalı.
- "tur" şunlardan biri: kapsam, sure, odeme, teminat, ceza, yeterlilik, teknik, fiyatfarki, sorumluluk, risk.
  kapsam: işin içine giren/girmeyen imalatlar. teknik: malzeme, kablo, cihaz, marka, standart, test şartı. sorumluluk: proje, izin, nakliye, sigorta, test, devreye alma gibi yükleniciye bırakılan işler. risk: yüklenici aleyhine olağandışı, tek taraflı ya da belirsiz hüküm.
- Maliyeti ya da riski etkilemeyen genel/idari cümleleri (tanımlar, tebligat adresleri, başlıklar) alma.
- Bir sayfada önemli hüküm yoksa o sayfadan bulgu çıkarma. Aynı hükmü iki kez yazma.
- Yalnız şu JSON'u döndür, başka hiçbir şey yazma: {"bulgular":[{"tur":"...","baslik":"en çok 8 kelime","ozet":"...","sayfa":12,"alinti":"..."}]}`;

const sade = s => String(s || '').toLocaleLowerCase('tr').replace(/[\s ]+/g, ' ').replace(/[“”„"'’‘`´]/g, '').trim();

/** İstek gövdesini temizler: {dosya, sayfalar:[{no, metin}]} → sınırları aşan kısım atılmaz, hata döner (eksik okuma sessiz kalmasın). */
export function girdiHazirla(govde){
  const dosya = String((govde && govde.dosya) || '').slice(0, 160);
  const S = (Array.isArray(govde && govde.sayfalar) ? govde.sayfalar : []).map(x => ({no: Math.floor(+x.no), metin: String(x.metin || '')})).filter(x => x.no > 0 && x.metin.trim());
  if (!S.length) return {hata: 'Okunacak sayfa yok'};
  if (S.length > EN_COK_SAYFA) return {hata: `Bir istekte en çok ${EN_COK_SAYFA} sayfa gönderilebilir`};
  const toplam = S.reduce((t, x) => t + x.metin.length, 0);
  if (toplam > EN_COK_KARAKTER) return {hata: `Bir istekte en çok ${EN_COK_KARAKTER} karakter gönderilebilir`};
  return {dosya, sayfalar: S, karakter: toplam};
}
export const kullaniciMetni = g => `Belge: ${g.dosya || 'adsız'}\n\n` + g.sayfalar.map(s => `[SAYFA ${s.no}]\n${s.metin}`).join('\n\n');

/** Model çıktısını doğrular. Döner: {bulgular, atilan} — atilan: alıntısı sayfada bulunmayan ya da biçimi bozuk bulgu sayısı. */
export function bulgulariDogrula(ham, girdi){
  let j = ham;
  if (typeof ham === 'string'){
    const m = ham.match(/\{[\s\S]*\}/); try { j = m ? JSON.parse(m[0]) : null; } catch(e){ j = null; }
    // çıktı yarıda kesildiyse bütün JSON okunamaz: tamamlanmış bulgu nesneleri tek tek kurtarılır
    if (!j){ const L = []; for (const n of ham.match(/\{[^{}]*"alinti"[^{}]*\}/g) || []) try { L.push(JSON.parse(n)); } catch(e){} j = {bulgular: L}; }
  }
  const L = j && Array.isArray(j.bulgular) ? j.bulgular : [], sayfa = new Map(girdi.sayfalar.map(s => [s.no, sade(s.metin)]));
  const bulgular = [], gorulen = new Set(); let atilan = 0;
  for (const b of L){
    const no = Math.floor(+b.sayfa), alinti = String(b.alinti || '').trim(), tur = TURLER[b.tur] ? b.tur : null, ozet = String(b.ozet || '').trim();
    const sa = sade(alinti);
    if (!tur || !ozet || !sayfa.has(no) || sa.length < 20 || !sayfa.get(no).includes(sa)){ atilan++; continue; }
    const iz = no + '|' + sa.slice(0, 40); if (gorulen.has(iz)) continue; gorulen.add(iz);
    bulgular.push({tur, baslik: String(b.baslik || TURLER[tur]).trim().slice(0, 90), ozet: ozet.slice(0, 500), dosya: girdi.dosya, sayfa: no, alinti: alinti.slice(0, 200)});
  }
  return {bulgular, atilan};
}
