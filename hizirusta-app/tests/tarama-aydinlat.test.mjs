import test from 'node:test';
import assert from 'node:assert/strict';
import {aydinlat, fotoVar, filtre} from '../www/tarama.mjs';

// gölgeli, sarımsı kâğıt: soldan sağa aydınlanır; ortada koyu yazı çizgileri, isteğe bağlı fotoğraf bölgesi
function sayfa(W, H, foto){
  const px = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++){
    const isik = .5 + .45 * x / W, o = (y * W + x) * 4; let r = 240, g = 225, b = 190;
    if (y % 20 < 3 && x > W * .1 && x < W * .9 && (x >> 3) % 2) r = g = b = 40;
    if (foto && x > W * .2 && x < W * .6 && y > H * .2 && y < H * .6){ const t = 60 + 120 * ((x * 7 + y * 3) % 50) / 50; r = t + 30; g = t; b = t - 20; }
    px[o] = r * isik; px[o + 1] = g * isik; px[o + 2] = b * isik; px[o + 3] = 255;
  }
  return px;
}
const nokta = (px, W, x, y) => [...px.slice((y * W + x) * 4, (y * W + x) * 4 + 3)];

test('aydınlatma: gölgeli sarı kâğıt her yerde beyaza yakın olur, yazı koyu kalır', () => {
  const W = 400, H = 300, px = aydinlat(sayfa(W, H, false), W, H);
  for (const [x, y] of [[20, 10], [380, 10], [20, 290], [200, 150]]){ const [r, g, b] = nokta(px, W, x, y + (y % 20 < 3 ? 5 : 0)); assert.ok(Math.min(r, g, b) > 235, `kâğıt beyaz değil (${x},${y}): ${r},${g},${b}`); }
  const [r] = nokta(px, W, 104, 21); assert.ok(r < 60, 'yazı açıldı: ' + r);
});
test('aydınlatma: fotoğraf bölgesi siyah-beyaza ezilmez, ara tonlar ve renk kalır', () => {
  const W = 400, H = 300, px = aydinlat(sayfa(W, H, true), W, H), tonlar = new Set(); let renkli = 0;
  for (let y = 70; y < 170; y += 3) for (let x = 90; x < 230; x += 3){ const [r, g, b] = nokta(px, W, x, y); tonlar.add(g >> 4); if (r - b > 15) renkli++; }
  assert.ok(tonlar.size >= 5, 'ara ton kalmadı: ' + tonlar.size); assert.ok(renkli > 100, 'renk kayboldu');
});
test('fotoğraf sezme: düz yazıda yok, fotoğraflı sayfada var', () => {
  const W = 400, H = 300;
  assert.equal(fotoVar(sayfa(W, H, false), W, H), false);
  assert.equal(fotoVar(sayfa(W, H, true), W, H), true);
});
test("filtre('ay') aydınlatmayı uygular, 'renk' dokunmaz", () => {
  const W = 200, H = 150, ham = sayfa(W, H, false);
  assert.deepEqual(filtre(ham.slice(), W, H, 'renk'), ham);
  assert.ok(nokta(filtre(ham.slice(), W, H, 'ay'), W, 10, 10)[2] > 235);
});
