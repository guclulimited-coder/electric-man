// SantiyeX DWG çevirici (Cloudflare Worker, 29 Kasım 2026, 2. sürüm).
// POST /cevir : gövde = DWG dosyası (en fazla 40 MB). Yanıt: uygulamanın çizim verisi (JSON).
// GET  /sonuc/<sha256> : aynı dosya daha önce çevrildiyse sonucu hemen verir (yükleme gerekmez).
// Çeviri önce yerli dwg2dxf kutusunda (Cloudflare Containers: hızlı, büyük dosyalar) yapılır; kutu yoksa ya da
// cevap vermezse küçük dosyalar bu sunucudaki WebAssembly çeviriciyle çevrilir.
// Çevirici LibreDWG (GPLv3); yalnız sunucuda çalışır, uygulamaya dağıtılmaz. Kaynak: https://github.com/LibreDWG/libredwg
// Asıl DWG dosyası saklanmaz; yalnız çizim verisi (çizgiler, yazılar, sayımlar) dosyanın özetiyle 60 gün saklanır.
import {Container, getContainer} from '@cloudflare/containers';
import wasmModul from './dwg2dxf.wasm';
import DwgCevir from './dwg2dxf.mjs';
import {dxfOku} from './dxf.mjs';
import {paketle, DWG_IMZA} from './cikti.mjs';

export class DwgKutu extends Container {
  defaultPort = 8080;
  sleepAfter = '15m';
}

const CORS = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-HU, X-Ozet', 'Access-Control-Expose-Headers': 'X-Kaynak'};
const yanit = (veri, durum = 200, ek = {}) => new Response(typeof veri === 'string' ? veri : JSON.stringify(veri), {status: durum, headers: {...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...ek}});
const OZET = /^[0-9a-f]{64}$/;
const WASM_SINIR = 12 * 1024 * 1024; // bu sunucunun belleği daha büyük dosyalara yetmez
const KUTU_SAYISI = 4;

async function ozetAl(veri){ const h = await crypto.subtle.digest('SHA-256', veri); return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join(''); }
async function sikistir(metin){ return new Response(new Blob([metin]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(); }
async function ac(govde){ return new Response(govde.pipeThrough(new DecompressionStream('gzip'))).text(); }

async function kutudaCevir(env, veri){
  if (!env.KUTU) return null;
  const kutu = getContainer(env.KUTU, 'k' + Math.floor(Math.random() * KUTU_SAYISI));
  const r = await kutu.fetch(new Request('http://kutu/cevir', {method: 'POST', body: veri}));
  const metin = await r.text();
  if (r.status >= 500) throw new Error('KUTU ' + r.status + ' ' + metin.slice(0, 120));
  return {durum: r.status, metin};
}

async function wasmdaCevir(veri, imza){
  const t0 = Date.now(), gunluk = [];
  const m = await DwgCevir({print: () => {}, printErr: x => { if (gunluk.length < 20) gunluk.push(String(x)); },
    instantiateWasm(imports, tamam){ WebAssembly.instantiate(wasmModul, imports).then(i => tamam(i)); return {}; }});
  m.FS.writeFile('/g.dwg', veri);
  const kod = m.callMain(['-y', '-o', '/c.dxf', '/g.dwg']);
  let dxf;
  try { dxf = m.FS.readFile('/c.dxf', {encoding: 'utf8'}); } catch(e){ return {durum: 422, metin: JSON.stringify({hata: 'CEVRILEMEDI', kod, gunluk: gunluk.slice(0, 5)})}; }
  return {durum: 200, metin: JSON.stringify(paketle(dxfOku(dxf), imza, t0, 'wasm'))};
}

export default {
  async fetch(req, env, ctx){
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, {headers: CORS});
    if (url.pathname === '/') return new Response('SantiyeX DWG çevirici. Kaynak: https://github.com/LibreDWG/libredwg (GPLv3)', {headers: {'Content-Type': 'text/plain; charset=utf-8'}});
    if (url.pathname === '/saglik'){
      let kutuDurum = null;
      if (url.searchParams.has('dene') && env.KUTU){ const t = Date.now(); try { const r = await getContainer(env.KUTU, 'k0').fetch(new Request('http://kutu/')); kutuDurum = {durum: r.status, metin: (await r.text()).slice(0, 120), ms: Date.now() - t}; } catch(e){ kutuDurum = {hata: String(e && e.message || e).slice(0, 300), ms: Date.now() - t}; } }
      return yanit({ok: true, kutu: !!env.KUTU, onbellek: !!env.ONBELLEK, kutuDurum});
    }

    const m = url.pathname.match(/^\/sonuc\/([0-9a-f]{64})$/);
    if (m && req.method === 'GET'){
      if (!env.ONBELLEK) return yanit({hata: 'YOK'}, 404);
      const o = await env.ONBELLEK.get('cizim/' + m[1]);
      if (!o) return yanit({hata: 'YOK'}, 404);
      return yanit(await ac(o.body), 200, {'X-Kaynak': 'onbellek'});
    }

    if (url.pathname !== '/cevir' || req.method !== 'POST') return yanit({hata: 'YOL'}, 404);
    if (req.headers.get('X-HU') !== '1') return yanit({hata: 'ISTEMCI'}, 403);
    const veri = new Uint8Array(await req.arrayBuffer());
    if (veri.length < 64 || veri.length > 40 * 1024 * 1024) return yanit({hata: 'BOYUT'}, 413);
    const imza = String.fromCharCode(...veri.subarray(0, 6));
    if (!DWG_IMZA.test(imza)) return yanit({hata: 'DWG_DEGIL', imza}, 415);

    const ozet = await ozetAl(veri);
    if (env.ONBELLEK){
      const o = await env.ONBELLEK.get('cizim/' + ozet);
      if (o) return yanit(await ac(o.body), 200, {'X-Kaynak': 'onbellek'});
    }
    let sonuc = null, kutuHatasi = '';
    try { sonuc = await kutudaCevir(env, veri); } catch(e){ kutuHatasi = String(e && e.message || e).slice(0, 160); }
    if (!sonuc){
      if (veri.length > WASM_SINIR) return yanit({hata: 'SUNUCU', ileti: 'büyük dosya çeviricisine ulaşılamadı', kutu: kutuHatasi}, 503);
      try { sonuc = await wasmdaCevir(veri, imza); }
      catch(e){ return yanit({hata: 'SUNUCU', ileti: String(e && e.message || e).slice(0, 200), kutu: kutuHatasi}, 500); }
    }
    if (sonuc.durum === 200 && env.ONBELLEK) ctx.waitUntil(sikistir(sonuc.metin).then(g => env.ONBELLEK.put('cizim/' + ozet, g, {customMetadata: {boyut: String(veri.length)}})).catch(() => {}));
    return yanit(sonuc.metin, sonuc.durum, {'X-Kaynak': 'cevrildi', ...(kutuHatasi ? {'X-Kutu-Hata': kutuHatasi.replace(/[^\x20-\x7e]/g, '?')} : {})});
  }
};
