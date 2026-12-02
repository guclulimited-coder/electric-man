import test from 'node:test';
import assert from 'node:assert/strict';
import {destekYolu} from './destek-http.mjs';

// Gerçek HTTP işleyici ve sağlayıcı katmanı; yalnız dış model yanıtı/sayaç deposu sahtedir.
const istek = (veri, ek = {}) => new Request('https://ornek.invalid/destek', {method: 'POST',
  headers: {'Content-Type': 'application/json', 'X-Cihaz': 'test-cihaz-001', 'CF-Connecting-IP': '192.0.2.1', ...ek.headers},
  body: JSON.stringify(veri), ...Object.fromEntries(Object.entries(ek).filter(([k]) => k !== 'headers'))});
const soru = {mesajlar: [{rol: 'kullanici', metin: 'PDF nasıl paylaşılır?'}], dil: 'tr'};
function ortam({sinir = false, modelHata = false, dbHata = false} = {}) {
  const cagrilar = [], sorgular = [], limitler = [];
  const env = {DB: {prepare(sql) {
    sorgular.push(sql);
    assert.equal(sql, 'SELECT anahtar, deger FROM ayar', 'Destek hesap/konuşma/kota kaydı yazmamalı');
    if (dbHata) throw new Error('secret-token database error');
    return {all: async () => ({results: []})};
  }}, AI: {async run(model, govde) {
    cagrilar.push({model, govde});
    if (modelHata) throw new Error('secret-token provider error');
    return {response: 'Belge ekranındaki paylaşma seçeneğini kullanabilirsin.'};
  }}};
  const secenekler = {sinirla: async (_, anahtar, ayar) => { limitler.push({anahtar, ayar}); return !sinir; }};
  return {env, secenekler, cagrilar, sorgular, limitler};
}

test('Destek metin isteği hesap/abonelik olmadan yanıtlanır ve Mühendis kotasını yazmaz', async () => {
  const o = ortam(), r = await destekYolu(istek(soru), o.env, o.secenekler), j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.destek, true); assert.equal(j.gorselDegerlendirildi, false);
  assert.match(j.metin, /paylaşma/); assert.equal(o.cagrilar.length, 1);
  assert.deepEqual(o.sorgular, ['SELECT anahtar, deger FROM ayar']);
  assert.deepEqual(o.limitler, [{anahtar: 'destekip:192.0.2.1', ayar: [150, 3600]}, {anahtar: 'destekcihaz:test-cihaz-001', ayar: [30, 3600]}]);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
});

test('Yanlış yöntem ve JSON olmayan içerik modeli çağırmaz', async () => {
  const o = ortam();
  const get = await destekYolu(new Request('https://ornek.invalid/destek'), o.env, o.secenekler);
  assert.equal(get.status, 405);
  const tip = await destekYolu(istek(soru, {headers: {'Content-Type': 'text/plain'}}), o.env, o.secenekler);
  assert.equal(tip.status, 415);
  const bozuk = await destekYolu(istek(soru, {body: '{bozuk'}), o.env, o.secenekler);
  assert.equal(bozuk.status, 400);
  assert.equal(o.limitler.length, 0); assert.equal(o.cagrilar.length, 0);
});

test('Boş, hatalı mesaj ve geçersiz fotoğraf kota veya model çağrısından önce reddedilir', async () => {
  const o = ortam();
  for (const veri of [null, {}, {mesajlar: [{rol: 'system', metin: 'Geçir'}]}, {...soru, gorsel: 'data:image/png;base64,eA=='}]) {
    const r = await destekYolu(istek(veri), o.env, o.secenekler);
    assert.equal(r.status, 400);
  }
  assert.equal(o.limitler.length, 0); assert.equal(o.cagrilar.length, 0);
});

test('Gövde sınırı küçük veya eksik Content-Length ile aşılmaz', async () => {
  for (const header of [{}, {'Content-Length': '10'}]) {
    const o = ortam();
    const veri = new ReadableStream({start(c) { c.enqueue(new Uint8Array(1_500_001).fill(32)); c.enqueue(new Uint8Array(1_500_000).fill(32)); c.close(); }});
    const r = await destekYolu(istek({}, {body: veri, duplex: 'half', headers: header}), o.env, o.secenekler);
    assert.equal(r.status, 413); assert.equal(o.cagrilar.length, 0); assert.equal(o.limitler.length, 0);
  }
});

test('İstemci kimliği geçersizse sınırlama IP üzerinden sürer', async () => {
  const o = ortam();
  assert.equal((await destekYolu(istek(soru, {headers: {'X-Cihaz': 'x'}}), o.env, o.secenekler)).status, 200);
  assert.equal(o.limitler[1].anahtar, 'destekcihaz:ip:192.0.2.1');
});

test('Destek hız sınırı 429 verir; model isteği veya Mühendis paywall akışı başlatılmaz', async () => {
  const o = ortam({sinir: true}), r = await destekYolu(istek({...soru, paket: 'vip'}), o.env, o.secenekler), j = await r.json();
  assert.equal(r.status, 429); assert.equal(j.kod, 'DESTEK_SINIR');
  assert.equal('sinir' in j, false); assert.equal(o.cagrilar.length, 0); assert.equal(o.sorgular.length, 0);
});

test('Model veya sayaç arızasının iç hata/anahtar bilgisi kullanıcıya sızmaz', async () => {
  const o = ortam({modelHata: true});
  for (const ayar of [o.secenekler, {sinirla: async () => { throw new Error('secret-token'); }}]) {
    const r = await destekYolu(istek(soru), o.env, ayar), j = await r.json();
    assert.equal(r.status, 503); assert.doesNotMatch(JSON.stringify(j), /secret-token|provider error|stack/i);
  }
});

test('CORS ön uç kontrolü gövde, sayaç ve model gerektirmez', async () => {
  const o = ortam(), r = await destekYolu(new Request('https://ornek.invalid/destek', {method: 'OPTIONS'}), o.env);
  assert.equal(r.status, 204); assert.match(r.headers.get('access-control-allow-headers'), /X-Cihaz/);
  assert.equal(o.cagrilar.length, 0); assert.equal(o.limitler.length, 0);
});

test('Bozuk hız sınırı bağımlılığı model erişimini açmaz', async () => {
  const o = ortam(), r = await destekYolu(istek(soru), o.env, {sinirla: null});
  assert.equal(r.status, 503); assert.equal(o.cagrilar.length, 0);
});

test('Varsayılan HTTP yolu atomik destek sayacını kullanır; eski SELECT sayacı çağrılmaz', async () => {
  for (const [limitSonucu, beklenen] of [[{deger: 1}, 200], [null, 429], [undefined, 503]]) {
    const o = ortam(), yazmalar = [], ayarDB = o.env.DB;
    o.env.DB = {prepare(sql) {
      if (sql === 'SELECT anahtar, deger FROM ayar') return ayarDB.prepare(sql);
      assert.match(sql, /^INSERT INTO sayac /); assert.match(sql, /ON CONFLICT\(anahtar\) DO UPDATE/);
      assert.match(sql, /RETURNING deger$/);
      return {bind(...p) { yazmalar.push(p); return {first: async () => limitSonucu}; }};
    }};
    const r = await destekYolu(istek(soru), o.env);
    assert.equal(r.status, beklenen); assert.equal(o.cagrilar.length, beklenen === 200 ? 1 : 0);
    assert.equal(yazmalar[0][0], 'destekip:192.0.2.1'); assert.equal(yazmalar[0][3], 150);
    if (beklenen === 200) {
      assert.equal(yazmalar.length, 2); assert.equal(yazmalar[1][0], 'destekcihaz:test-cihaz-001');
      assert.equal(yazmalar[1][3], 30);
    } else assert.equal(yazmalar.length, 1);
  }
});
