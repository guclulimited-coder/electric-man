// SantiyeX otomatik gezinti sınaması (20 Aralık 2026).
// Uygulamayı tarayıcı motorunda açar, her sekmeye girer, ekrandaki her düğmeye birer kez basar ve
// yakalanmamış hataları (tanımsız değişken, çöken ekran) toplar. Telsiz ekranının hiç açılmaması gibi
// hatalar mağazaya gitmeden burada yakalanır.
// Kullanım: node sinama/gez.mjs [chromium|webkit] [tarayici|uygulama]
import {createServer} from 'node:http'; import {readFile} from 'node:fs/promises'; import {extname, join, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';
const KOK = fileURLToPath(new URL('../www/', import.meta.url));
const MOTOR = process.argv[2] || 'chromium', KIP = process.argv[3] || 'tarayici';
const pw = await import('playwright');
const TUR = {'.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.wasm': 'application/wasm'};
const sunucu = createServer(async (q, r) => { try { let y = decodeURIComponent(q.url.split('?')[0]); if (y.endsWith('/')) y += 'index.html';
  const d = normalize(join(KOK, y)); if (!d.startsWith(KOK)) throw 0; const v = await readFile(d); r.writeHead(200, {'content-type': TUR[extname(d)] || 'application/octet-stream'}); r.end(v); } catch(e){ r.writeHead(404); r.end(); } });
await new Promise(c => sunucu.listen(0, '127.0.0.1', c)); const ADRES = 'http://127.0.0.1:' + sunucu.address().port + '/';
const tarayici = await pw[MOTOR].launch();
const baglam = await tarayici.newContext({viewport: {width: 390, height: 844}, locale: 'tr-TR', permissions: MOTOR === 'chromium' ? ['microphone', 'camera', 'geolocation'] : []});
// dış ağ yok: sunucu çağrıları sahte yanıt alır (uygulama "ulaşılamadı" yolunu da hatasız işlemeli)
await baglam.route(u => !u.href.startsWith(ADRES), r => r.request().resourceType() === 'websocket' ? r.abort() : r.fulfill({status: 503, contentType: 'application/json', body: '{"hata":"sınama: ağ kapalı"}'}));
await baglam.routeWebSocket('**/*', s => s.close());
if (KIP === 'uygulama') await baglam.addInitScript(() => { // telefondaki köprünün taklidi: her eylem "tamam" döner
  window.EMNative = {call: a => Promise.resolve({ok: true, var: false, eylem: a && a.action}), listen(){}, platform: 'ios'}; });
await baglam.addInitScript(() => { window.confirm = () => false; window.alert = () => {}; window.prompt = () => null; window.open = () => null; window.print = () => {};
  const y = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function(){ if (this.type === 'file') return; return y.call(this); }; });
const sayfa = await baglam.newPage(); const HATA = []; let konum = 'açılış';
sayfa.on('pageerror', e => HATA.push({konum, hata: String(e.message || e).slice(0, 300)}));
sayfa.on('console', m => { if (m.type() === 'error' && !/503|Failed to load resource|net::|WebSocket|ERR_/.test(m.text())) HATA.push({konum, hata: 'konsol: ' + m.text().slice(0, 300)}); });
await sayfa.goto(ADRES); await sayfa.waitForTimeout(1500);
const kapat = async () => { await sayfa.evaluate(() => { document.querySelectorAll('.perde').forEach(p => p.remove()); }); };
await kapat();
// Telsizin yeni iki sekmesi onay düğmesine basmadan da çizilmeli; dış ağ zaten kapalı.
await sayfa.evaluate(()=>document.querySelector('[data-k="telsiz"]')?.click());
await kapat();
if (!await sayfa.locator('#tArkTab').count() || !await sayfa.locator('#tKanalTab').count()) HATA.push({konum:'telsiz',hata:'Arkadaşlarım/Kanallar sekmeleri eksik'});
await sayfa.evaluate(()=>document.querySelector('#altMenu [data-s="ana"]').click());
const SEKME = await sayfa.evaluate(() => [...document.querySelectorAll('#altMenu button')].map(b => b.dataset.s));
let basilan = 0; const GORULEN = new Set();
const dugmeler = () => sayfa.evaluate(() => [...document.querySelectorAll('main button, main .secim, main [data-a], main [data-s], main [data-p], .perde button, .perde .secim')]
  .filter(b => b.offsetParent && !b.disabled).map((b, i) => { b.dataset.sn = i; return {i, ad: (b.innerText || b.getAttribute('aria-label') || b.id || '').trim().replace(/\s+/g, ' ').slice(0, 40)}; }));
const TEHLIKE = /sil|kaldır|çıkış|sıfırla|satın|abone|paylaş|whatsapp|gönder|yedekten|geri yükle|hesabı|anladım|kabul|onay/i;
async function gez(sekme, derinlik, yol){
  const L = await dugmeler();
  for (const d of L){
    const anahtar = sekme + '>' + yol.join('>') + '>' + d.ad; if (!d.ad || GORULEN.has(anahtar) || TEHLIKE.test(d.ad)) continue; GORULEN.add(anahtar);
    konum = [sekme, ...yol, d.ad].join(' › ');
    // her basıştan önce aynı ekrana dön
    await sayfa.evaluate(s => document.querySelector('#altMenu button[data-s="' + s + '"]').click(), sekme); await kapat();
    for (const ad of yol){ const ok = await sayfa.evaluate(ad => { const b = [...document.querySelectorAll('main button, main .secim, main [data-a], main [data-s], main [data-p]')].find(b => b.offsetParent && (b.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40) === ad); if (b){ b.click(); return true; } return false; }, ad); if (!ok) break; await sayfa.waitForTimeout(120); }
    const ok = await sayfa.evaluate(ad => { const b = [...document.querySelectorAll('main button, main .secim, main [data-a], main [data-s], main [data-p], .perde button, .perde .secim')].find(b => b.offsetParent && !b.disabled && (b.innerText || b.getAttribute('aria-label') || b.id || '').trim().replace(/\s+/g, ' ').slice(0, 40) === ad); if (b){ b.click(); return true; } return false; }, d.ad).catch(e => { HATA.push({konum, hata: 'basış: ' + String(e.message).slice(0, 200)}); return false; });
    if (!ok) continue; basilan++; await sayfa.waitForTimeout(250);
    const bos = await sayfa.evaluate(() => { const m = document.querySelector('main'); return !m || (m.innerText || '').trim().length < 12 && !document.querySelector('.perde') && !m.querySelector('canvas, video, img, svg'); });
    if (bos) HATA.push({konum, hata: 'ekran boş kaldı'});
    if (derinlik > 0 && !(await sayfa.evaluate(() => !!document.querySelector('.perde')))) await gez(sekme, derinlik - 1, [...yol, d.ad]);
  }
}
if (SEKME.length !== 6) HATA.push({konum: 'açılış', hata: 'Altı sekme yüklenmedi: ' + SEKME.length});
for (const s of SEKME){ konum = s; await sayfa.evaluate(s => document.querySelector('#altMenu button[data-s="' + s + '"]').click(), s); await sayfa.waitForTimeout(300); await gez(s, 1, []); }
await tarayici.close(); sunucu.close();
const tekil = [...new Map(HATA.map(h => [h.hata, h])).values()];
console.log(`SantiyeX gezinti (${MOTOR}, ${KIP}): ${SEKME.length} sekme, ${basilan} basış, ${tekil.length} farklı hata`);
for (const h of tekil) console.log('HATA | ' + h.konum + ' | ' + h.hata);
process.exit(tekil.length ? 1 : 0);

