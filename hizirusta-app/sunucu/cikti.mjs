// SantiyeX DWG çevirici — çizim verisini uygulamanın beklediği biçime getirir (sunucu ve kutu ortak kullanır).
const yuvarla = x => Math.round(x * 1000) / 1000;
export function paketle(d, imza, t0, motor){
  return {surum: 2, imza, motor, birim: d.birim, katmanlar: d.katmanlar, katmanBilgi: d.katmanBilgi, sinir: d.sinir,
    cizgiler: d.cizgiler.map(c => ({k: c.k, r: c.r, p: c.p.map(q => [yuvarla(q[0]), yuvarla(q[1])]), ...(c.kapali ? {kapali: 1} : {}), ...(c.merkez ? {merkez: [yuvarla(c.merkez[0]), yuvarla(c.merkez[1])]} : {})})),
    yazilar: d.yazilar.map(y => ({k: y.k, r: y.r, x: yuvarla(y.x), y: yuvarla(y.y), h: yuvarla(y.h), t: y.t, a: Math.round(y.a * 100) / 100, ha: y.ha || 0, va: y.va || 0})),
    sayim: d.sayim, sure: Date.now() - t0};
}
export const DWG_IMZA = /^AC10(1[2-9]|2[0-9]|3[0-9])$/;
