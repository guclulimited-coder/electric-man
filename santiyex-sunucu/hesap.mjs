// SantiyeX Mühendis — doğrulanmış hesaplar (30 Kasım 2026).
// Yapay zekâ sayıları kendi hesaplamaz; sorudan girdileri çıkarır, hesabı buradaki test edilmiş formüller yapar.
import {sinirDeger} from './sinir.mjs';

const K = {cu: 56, al: 35};
const STD_KESIT = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];
const y = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;
const sayi = v => { if (typeof v === 'number') return isFinite(v) ? v : null; let t = String(v ?? '').trim().replace(/\s/g, ''); if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, ''); const n = parseFloat(t.replace(',', '.')); return isFinite(n) ? n : null; };

export const HESAPLAR = {
  // P (W) veya I (A), L (m, tek yön), S (mm²), faz 1/3, malzeme cu/al, cosfi
  gerilim_dusumu(g){
    const faz = +g.faz === 3 ? 3 : 1, U = sayi(g.U) || (faz === 3 ? 400 : 230), cos = sayi(g.cosfi) || 1, k = K[g.malzeme === 'al' ? 'al' : 'cu'];
    const L = sayi(g.L), S = sayi(g.S); let P = sayi(g.P); const I = sayi(g.I);
    if (!L || !S || (!P && !I)) return {eksik: 'uzunluk (m), kesit (mm²) ve güç (W) ya da akım (A)'};
    if (!P) P = faz === 3 ? Math.sqrt(3) * U * I * cos : U * I * cos;
    const e = faz === 3 ? 100 * P * L / (k * S * U * U) : 200 * P * L / (k * S * U * U);
    return {formul: faz === 3 ? '%e = 100·P·L/(k·S·U²)' : '%e = 200·P·L/(k·S·U²)', girdiler: {faz, U, P: y(P, 0), L, S, k, cosfi: cos}, sonuc: {yuzde: y(e, 3), volt: y(e * U / 100, 2)},
      not: e <= 1.5 ? 'Aydınlatma/priz için %1,5 sınırının altında.' : e <= 3 ? '%1,5 aydınlatma sınırını aşıyor; motorlu tüketiciler için %3 sınırının altında.' : '%3 sınırını aşıyor; kesit büyütülmeli ya da hat kısaltılmalı.'};
  },
  // istenen en büyük % düşüme göre en küçük standart kesit
  kesit_secimi(g){
    const faz = +g.faz === 3 ? 3 : 1, U = sayi(g.U) || (faz === 3 ? 400 : 230), cos = sayi(g.cosfi) || 1, k = K[g.malzeme === 'al' ? 'al' : 'cu'];
    const L = sayi(g.L), lim = sayi(g.sinir) || 1.5; let P = sayi(g.P); const I = sayi(g.I);
    if (!L || (!P && !I)) return {eksik: 'uzunluk (m) ve güç (W) ya da akım (A)'};
    if (!P) P = faz === 3 ? Math.sqrt(3) * U * I * cos : U * I * cos;
    const Smin = (faz === 3 ? 100 : 200) * P * L / (k * lim * U * U), S = STD_KESIT.find(s => s >= Smin) || null;
    return {formul: 'S = (200 veya 100)·P·L/(k·%e·U²)', girdiler: {faz, U, P: y(P, 0), L, sinir: lim, k}, sonuc: {en_az_mm2: y(Smin, 2), standart_kesit_mm2: S},
      not: 'Yalnız gerilim düşümüne göredir; akım taşıma kapasitesi (TS HD 60364-5-52) ve sigorta uyumu ayrıca kontrol edilmelidir.'};
  },
  akim(g){
    const faz = +g.faz === 3 ? 3 : 1, U = sayi(g.U) || (faz === 3 ? 400 : 230), cos = sayi(g.cosfi) || 1, P = sayi(g.P);
    let v = sayi(g.verim); if (v > 1) v /= 100; v = v > 0 && v <= 1 ? v : 1; // motor etiketindeki güç mil gücüdür: şebekeden çekilen = P/η
    if (!P) return {eksik: 'güç (W)'};
    const I = (faz === 3 ? P / (Math.sqrt(3) * U * cos) : P / (U * cos)) / v;
    return {formul: (faz === 3 ? 'I = P/(√3·U·cosφ' : 'I = P/(U·cosφ') + (v < 1 ? '·η)' : ')'), girdiler: {faz, U, P, cosfi: cos, ...(v < 1 ? {verim: v} : {})}, sonuc: {akim_A: y(I, 2)}};
  },
  guc(g){
    const faz = +g.faz === 3 ? 3 : 1, U = sayi(g.U) || (faz === 3 ? 400 : 230), cos = sayi(g.cosfi) || 1, I = sayi(g.I);
    if (!I) return {eksik: 'akım (A)'};
    const P = faz === 3 ? Math.sqrt(3) * U * I * cos : U * I * cos;
    return {formul: faz === 3 ? 'P = √3·U·I·cosφ' : 'P = U·I·cosφ', girdiler: {faz, U, I, cosfi: cos}, sonuc: {guc_W: y(P, 0)}};
  },
  kompanzasyon(g){
    const P = sayi(g.P_kW), c1 = sayi(g.cos1), c2 = sayi(g.cos2) || 0.98;
    if (!P || !c1) return {eksik: 'aktif güç (kW) ve mevcut cosφ'};
    const t = c => Math.tan(Math.acos(c)), Q = P * (t(c1) - t(c2));
    return {formul: 'Qc = P·(tanφ1 − tanφ2)', girdiler: {P_kW: P, cos1: c1, cos2: c2}, sonuc: {kondansator_kVAr: y(Q, 2)}};
  },
  topraklama_siniri(g){
    const Ia = sayi(g.Ia_mA) ? sayi(g.Ia_mA) / 1000 : sayi(g.Ia_A); if (!Ia) return {eksik: 'kaçak akım rölesinin anma değeri (mA)'};
    return {formul: 'RA ≤ 50 V / IΔn (TT sistemi)', girdiler: {IΔn_A: Ia}, sonuc: {en_buyuk_direnc_ohm: y(50 / Ia, 1)}, not: 'Paratoner topraklamasında genellikle 10 Ω altı istenir.'};
  },
  donati(g){
    const d = sayi(g.cap_mm), L = sayi(g.uzunluk_m) || 1, n = sayi(g.adet) || 1;
    if (!d) return {eksik: 'çap (mm)'};
    const kgm = d * d / 162;
    return {formul: 'kg/m = d²/162', girdiler: {cap_mm: d, uzunluk_m: L, adet: n}, sonuc: {kg_m: y(kgm, 3), toplam_kg: y(kgm * L * n, 2)}};
  },
  beton(g){
    const a = sayi(g.uzunluk_m), b = sayi(g.genislik_m), h = sayi(g.yukseklik_m), n = sayi(g.adet) || 1, fire = sayi(g.fire) ?? 3;
    if (!a || !b || !h) return {eksik: 'uzunluk, genişlik ve yükseklik (m)'};
    const V = a * b * h * n;
    return {formul: 'V = a·b·h·adet', girdiler: {uzunluk_m: a, genislik_m: b, yukseklik_m: h, adet: n}, sonuc: {hacim_m3: y(V, 3), fireli_m3: y(V * (1 + fire / 100), 3)}};
  },
  kdv_tevkifat(g){
    const T = sayi(g.tutar); let oran = sayi(String(g.kdv ?? '').replace('%', '')) ?? 20, pay = sayi(g.tevkifat_pay) ?? 4, payda = sayi(g.tevkifat_payda) ?? 10;
    if (oran > 0 && oran < 1) oran *= 100; // 0,20 gibi kesir verilmişse yüzdeye çevir (0,2 → %20)
    { const m = String(g.tevkifat ?? g.tevkifat_pay ?? '').match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/); if (m){ pay = +m[1]; payda = +m[2]; } }
    if (pay > 0 && pay < 1 && g.tevkifat_payda == null){ pay *= 10; payda = 10; } // 0,4 → 4/10
    if (!T) return {eksik: 'KDV hariç tutar'};
    const kdv = T * oran / 100, tev = kdv * pay / payda;
    return {formul: 'KDV = tutar·oran; tevkifat = KDV·pay/payda', girdiler: {tutar: T, kdv_orani: oran, tevkifat: `${pay}/${payda}`}, sonuc: {kdv: y(kdv), tevkif_edilen: y(tev), saticiya_odenen_kdv: y(kdv - tev), fatura_toplami: y(T + kdv), odenecek: y(T + kdv - tev)}};
  },
  sinir_deger(g){
    const ym = sayi(g.yaklasik_maliyet), L = (Array.isArray(g.teklifler) ? g.teklifler : []).map(sayi).filter(Boolean), n = sayi(g.N) || 1;
    if (!ym || L.length < 2) return {eksik: 'yaklaşık maliyet ve en az iki teklif'};
    const sd = sinirDeger(L, ym, n);
    return {formul: 'Kamu İhale Genel Tebliği sınır değer yöntemi', girdiler: {yaklasik_maliyet: ym, teklif_sayisi: L.length, N: n}, sonuc: {sinir_deger: sd ? y(sd) : null}};
  },
};
export function hesapla(tur, girdiler){
  const f = HESAPLAR[tur]; if (!f) return null;
  try { return {tur, ...f(girdiler || {})}; } catch(e){ return {tur, hata: 'hesaplanamadı'}; }
}
