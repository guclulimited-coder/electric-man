// SantiyeX — hazır bağlantı şemaları (30 Kasım 2026). Mühendis cevabındaki [[SEMA:ad]] etiketi buradaki çizime dönüşür.
// Şemalar elle çizilmiştir; yapay zekâ şema üretmez, bu yüzden yanlış bağlantı göstermez.
// Renkler: faz kahverengi, nötr mavi, koruma (PE) yeşil-sarı kesikli, gezici (mekik) teller turuncu.
const R = {L: '#8a4b16', N: '#1f6fd6', PE: '#3f9b2f', G: '#e07b00', K: '#334155'};
const cizgi = (d, r = R.L, k = 2.4, kesik) => `<path d="${d}" fill="none" stroke="${r}" stroke-width="${k}" ${kesik ? 'stroke-dasharray="6 4"' : ''} stroke-linecap="round" stroke-linejoin="round"/>`;
const yazi = (x, y, t, r = R.K, b = 11, a = 'middle') => `<text x="${x}" y="${y}" font-size="${b}" fill="${r}" text-anchor="${a}" font-family="system-ui,sans-serif" font-weight="600">${t}</text>`;
const nokta = (x, y, r = R.K) => `<circle cx="${x}" cy="${y}" r="3.2" fill="${r}"/>`;
const lamba = (x, y, ad = '') => `<circle cx="${x}" cy="${y}" r="15" fill="#fff8d6" stroke="${R.K}" stroke-width="2"/><path d="M${x - 10} ${y - 10}L${x + 10} ${y + 10}M${x + 10} ${y - 10}L${x - 10} ${y + 10}" stroke="${R.K}" stroke-width="2"/>${ad ? yazi(x, y + 30, ad) : ''}`;
const kaynak = (x, y) => `<rect x="${x}" y="${y}" width="46" height="96" rx="6" fill="#f1f5f9" stroke="${R.K}" stroke-width="1.5"/>${yazi(x + 23, y - 6, 'Pano', R.K, 10)}${yazi(x + 23, y + 22, 'L', R.L)}${yazi(x + 23, y + 52, 'N', R.N)}${yazi(x + 23, y + 82, 'PE', R.PE)}`;
const anahtar = (x, y, ad, uclar) => `<rect x="${x - 26}" y="${y - 30}" width="52" height="60" rx="8" fill="#fff" stroke="${R.K}" stroke-width="1.8"/>${yazi(x, y - 36, ad, R.K, 10)}` + uclar.map(([dx, dy, t]) => nokta(x + dx, y + dy) + yazi(x + dx + (dx < 0 ? -10 : 10), y + dy + 4, t, R.K, 9, dx < 0 ? 'end' : 'start')).join('');
const kap = (ic, h = 230, alt = '') => `<svg viewBox="0 0 520 ${h}" width="100%" role="img" style="max-width:560px;background:#fff;border-radius:10px;border:1px solid #e2e8f0">${ic}</svg>` + (alt ? `<div class="not" style="margin:4px 0 0;font-size:12px">${alt}</div>` : '');
const ACIK = 'Kahverengi: faz (L) · Mavi: nötr (N) · Yeşil-sarı kesikli: koruma (PE)';

export const SEMA = {
  adi: () => kap(kaynak(14, 60) +
    cizgi('M60 82 H200 V110') + anahtar(200, 140, 'Adi anahtar', [[0, -30, ''], [0, 30, '']]) + cizgi('M200 170 V190 H330 V140 H440 V125') +
    cizgi('M60 112 H120 V40 H470 V110', R.N) + cizgi('M60 142 H110 V210 H486 V110 H465', R.PE, 2, 1) + lamba(450, 110, 'Lamba') +
    yazi(260, 205, 'anahtar yalnız fazı keser', R.K, 10), 240, ACIK),
  komutator: () => kap(kaynak(14, 60) +
    cizgi('M60 82 H170 V115') + anahtar(170, 140, 'Komütatör', [[0, -25, 'L'], [-20, 25, 'L1'], [20, 25, 'L2']]) +
    cizgi('M150 165 V200 H350 V135') + cizgi('M190 165 V185 H440 V135') +
    cizgi('M60 112 H110 V40 H470 V60 M350 40 V105 M470 60 V60 H455 V105', R.N) + cizgi('M60 142 H100 V218 H486 V115', R.PE, 2, 1) +
    lamba(350, 120, 'Lamba 1') + lamba(455, 120, 'Lamba 2'), 240, ACIK),
  vaviyen: () => kap(kaynak(14, 60) +
    cizgi('M60 82 H140 V112') + anahtar(140, 140, 'Vaviyen 1', [[0, -28, 'C'], [-14, 28, 'L1'], [14, 28, 'L2']]) +
    cizgi('M126 168 V196 H306 V168', R.G) + cizgi('M154 168 V184 H334 V168', R.G) +
    anahtar(320, 140, 'Vaviyen 2', [[0, -28, 'C'], [-14, 28, 'L1'], [14, 28, 'L2']]) + cizgi('M320 112 V95 H450 V125') +
    cizgi('M60 112 H100 V40 H470 V105', R.N) + cizgi('M60 142 H92 V218 H486 V118', R.PE, 2, 1) + lamba(455, 120, 'Lamba') +
    yazi(230, 212, 'gezici (mekik) teller: L1→L1, L2→L2', R.G, 10), 240, ACIK + ' · Turuncu: gezici teller'),
  aravaviyen: () => kap(kaynak(14, 60) +
    cizgi('M60 82 H120 V112') + anahtar(120, 140, 'Vaviyen 1', [[0, -28, 'C'], [-14, 28, 'L1'], [14, 28, 'L2']]) +
    cizgi('M106 168 V192 H222 V168', R.G) + cizgi('M134 168 V182 H246 V168', R.G) +
    `<rect x="208" y="110" width="52" height="60" rx="8" fill="#fff" stroke="${R.K}" stroke-width="1.8"/>${yazi(234, 104, 'Ara vaviyen', R.K, 10)}${nokta(222, 168)}${nokta(246, 168)}${nokta(222, 112)}${nokta(246, 112)}` + cizgi('M222 125 L246 155 M246 125 L222 155', '#94a3b8', 1.5) +
    cizgi('M222 112 V92 H316 V112', R.G) + cizgi('M246 112 V100 H344 V112', R.G) +
    anahtar(330, 140, 'Vaviyen 2', [[-14, -28, 'L1'], [14, -28, 'L2'], [0, 28, 'C']]) + cizgi('M330 168 V200 H450 V135') +
    cizgi('M60 112 H80 V40 H470 V105', R.N) + cizgi('M60 142 H70 V218 H486 V118', R.PE, 2, 1) + lamba(455, 120, 'Lamba'), 240, ACIK + ' · Her ek nokta için bir ara vaviyen'),
  priz: () => kap(kaynak(14, 60) +
    `<rect x="330" y="70" width="110" height="110" rx="18" fill="#fff" stroke="${R.K}" stroke-width="2"/><circle cx="385" cy="125" r="34" fill="#f8fafc" stroke="${R.K}" stroke-width="1.5"/><circle cx="370" cy="125" r="5" fill="${R.K}"/><circle cx="400" cy="125" r="5" fill="${R.K}"/><rect x="380" y="88" width="10" height="7" fill="${R.PE}"/><rect x="380" y="155" width="10" height="7" fill="${R.PE}"/>` +
    cizgi('M60 82 H250 V100 H404 V120') + cizgi('M60 112 H230 V150 H370 V130', R.N) + yazi(356, 129, 'N', R.N, 10, 'end') + yazi(414, 129, 'L', R.L, 10, 'start') + yazi(385, 196, 'önden bakınca: L sağ, N sol', R.K, 9) + cizgi('M60 142 H210 V200 H470 V91 H390', R.PE, 2, 1) +
    yazi(150, 76, 'L (2,5 mm²)', R.L, 10) + yazi(150, 106, 'N', R.N, 10) + yazi(150, 136, 'PE', R.PE, 10) + yazi(385, 60, 'Topraklı priz', R.K, 10) + yazi(260, 222, 'priz devresi: 16 A sigorta + 30 mA kaçak akım', R.K, 10), 240, ACIK),
  kacak: () => kap(kaynak(14, 60) +
    `<rect x="130" y="60" width="80" height="100" rx="6" fill="#eef6ff" stroke="${R.K}" stroke-width="1.8"/>${yazi(170, 52, 'Kaçak akım', R.K, 10)}${yazi(170, 105, '30 mA', R.K, 12)}${yazi(170, 122, '2 kutup', R.K, 9)}` +
    `<rect x="270" y="60" width="46" height="60" rx="6" fill="#fff" stroke="${R.K}" stroke-width="1.8"/>${yazi(293, 52, 'Sigorta', R.K, 10)}${yazi(293, 95, '16 A', R.K, 11)}` +
    cizgi('M60 82 H130 M210 82 H270 M316 82 H470') + cizgi('M60 112 H130 M210 112 H250 V145 H470', R.N) + cizgi('M60 142 H110 V200 H470', R.PE, 2, 1) +
    yazi(480, 86, 'L', R.L, 11, 'start') + yazi(480, 149, 'N', R.N, 11, 'start') + yazi(480, 204, 'PE', R.PE, 11, 'start') + yazi(300, 225, 'PE kaçak akım rölesinden geçmez', R.K, 10), 240, ACIK + ' · Sıra: sayaç → ana sigorta → kaçak akım rölesi → hat sigortası → hat'),
  yildizucgen: () => kap(
    yazi(40, 30, 'L1 L2 L3', R.L, 11, 'start') + cizgi('M40 40 H500 M40 52 H500 M40 64 H500', R.L, 1.8) +
    `<rect x="70" y="90" width="80" height="44" rx="6" fill="#fff" stroke="${R.K}" stroke-width="1.8"/>${yazi(110, 117, 'K1 ana', R.K, 11)}` +
    `<rect x="210" y="90" width="80" height="44" rx="6" fill="#fff" stroke="${R.K}" stroke-width="1.8"/>${yazi(250, 117, 'K3 üçgen', R.K, 11)}` +
    `<rect x="360" y="170" width="90" height="44" rx="6" fill="#fff" stroke="${R.K}" stroke-width="1.8"/>${yazi(405, 197, 'K2 yıldız', R.K, 11)}` +
    `<circle cx="180" cy="200" r="34" fill="#f8fafc" stroke="${R.K}" stroke-width="2"/>${yazi(180, 204, 'M 3~', R.K, 12)}` +
    cizgi('M110 64 V90 M110 134 V170 H150') + yazi(118, 160, 'U1 V1 W1', R.K, 9, 'start') +
    cizgi('M250 64 V90 M250 134 V165 H214') + yazi(258, 160, 'W2 U2 V2', R.K, 9, 'start') + cizgi('M214 200 H360', R.K, 1.8) +
    yazi(300, 245, 'K2 ile K3 arasında kilitleme; zaman rölesi K2→K3 geçişini yapar', R.K, 10), 260, 'Basitleştirilmiş güç devresi; motor etiketinde 400 V Δ olmalı'),
};
// metindeki [[SEMA:ad]] etiketlerini şema HTML'ine çevirir; dönen: {metin (etiketsiz), semalar: [html]}
export function semalariAyikla(metin){
  const S = []; const m = String(metin || '').replace(/\[\[SEMA:([a-z]+)\]\]/g, (_, a) => { if (SEMA[a] && !S.some(x => x.a === a)) S.push({a, h: SEMA[a]()}); return ''; });
  return {metin: m, semalar: S.map(x => x.h)};
}
