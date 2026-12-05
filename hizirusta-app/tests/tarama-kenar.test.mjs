import test from 'node:test';
import assert from 'node:assert/strict';
import {kenarBul, kagitBul, sirala} from '../www/tarama.mjs';

// yapay fotoğraf: zemin + dörtgen kâğıt (+ gölge ve gürültü)
function sahne(w, h, K, {zemin = 90, kagit = 235, golge = 0, gurultu = 6, yazi = true, doku = 0} = {}){
  const g = new Uint8Array(w * h); let tohum = 7; const rast = () => (tohum = (tohum * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const ic = (x, y) => { let s = 0; for (let i = 0; i < 4; i++){ const [x1, y1] = K[i], [x2, y2] = K[(i + 1) % 4]; s += (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1) > 0 ? 1 : -1; } return Math.abs(s) === 4; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){
    let v = ic(x, y) ? kagit : zemin + (doku ? ((x >> 3) + (y >> 3)) % 2 * doku : 0);
    if (ic(x, y) && yazi && y % 9 < 2 && x % 40 > 6) v -= 120 * (rast() > .45 ? 1 : 0);
    v -= golge * (x / w); v += (rast() - .5) * gurultu * 2; g[y * w + x] = Math.max(0, Math.min(255, v)); }
  return g;
}
const yakin = (bul, K, pay) => { const A = sirala(bul), B = sirala(K); return A.every((p, i) => Math.hypot(p[0] - B[i][0], p[1] - B[i][1]) <= pay); };
const W = 320, H = 240, K = [[70, 30], [250, 44], [262, 205], [52, 190]];

test('koyu masada kâğıt: iki yöntem de köşeleri bulur', () => {
  const g = sahne(W, H, K);
  assert.ok(yakin(kenarBul(g, W, H).koseler, K, 10));
  const r = kagitBul(g, W, H); assert.ok(r.bulundu); assert.ok(yakin(r.koseler, K, 8), JSON.stringify(r.koseler));
});

test('açık renkli, ışığı dengesiz masada kâğıt: eski yöntem şaşırır, kenar çizgisi yöntemi bulur', () => {
  const g = sahne(W, H, K, {zemin: 215, kagit: 240, golge: 45});
  const eski = kenarBul(g, W, H); assert.ok(!eski.bulundu || !yakin(eski.koseler, K, 12));
  const r = kagitBul(g, W, H); assert.ok(r.bulundu); assert.ok(yakin(r.koseler, K, 8), JSON.stringify(r.koseler));
});

test('gölgeli ve desenli zeminde kâğıt bulunur', () => {
  const g = sahne(W, H, K, {zemin: 150, kagit: 238, golge: 60, doku: 14});
  const r = kagitBul(g, W, H); assert.ok(r.bulundu); assert.ok(yakin(r.koseler, K, 10), JSON.stringify(r.koseler));
});

test('kâğıt yoksa (düz zemin) uydurma köşe verilmez', () => {
  const g = sahne(W, H, [[-9, -9], [-8, -9], [-8, -8], [-9, -8]], {zemin: 140, yazi: false});
  assert.equal(kagitBul(g, W, H).bulundu, false);
});
