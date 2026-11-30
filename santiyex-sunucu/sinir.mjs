// Kamu İhale Genel Tebliği yapım işleri sınır değer hesabı
export function sinirDeger(teklifler, ym, n = 1){
  const T = teklifler.filter(t => t >= ym * .4 && t <= ym * 1.2); if (!ym || T.length < 2) return null;
  const ort1 = T.reduce((a, b) => a + b, 0) / T.length;
  const sap = Math.sqrt(T.reduce((a, t) => a + (t - ort1) ** 2, 0) / (T.length - 1));
  const T2 = T.filter(t => t >= ort1 - sap && t <= ort1 + sap); if (!T2.length) return null;
  const ort2 = T2.reduce((a, b) => a + b, 0) / T2.length, C = ort2 / ym;
  const K = C < .6 ? C : C <= 1 ? (3.2 * C - C * C - .6) / (C + 1) : 1;
  return Math.round(K * ort2 / (n * C) * 100) / 100;
}
