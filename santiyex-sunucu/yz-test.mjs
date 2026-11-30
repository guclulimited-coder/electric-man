// SantiyeX Mühendis doğruluk testleri: canlı sunucuya beş dilde sorular sorar, beklenen ifadeleri arar.
// Kullanım: node yz-test.mjs https://santiyex-api.guclu-limited.workers.dev
import {readFileSync} from 'node:fs';
const URL = process.argv[2], T = JSON.parse(readFileSync(new URL_('./yz-test.json', import.meta.url)));
function URL_(p, b){ return new globalThis.URL(p, b); }
let gecen = 0; const sonuc = [];
for (const t of T){
  let metin = '', hata = '';
  for (let d = 0; d < 2 && !metin; d++){
    try { const r = await fetch(URL + '/asistan', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Cihaz': 'otomatik-test-' + (Date.now() % 1e6)}, body: JSON.stringify({mesajlar: [{rol: 'kullanici', metin: t.soru}], dil: t.dil, paket: 'vip'})});
      const j = await r.json(); metin = j.metin || ''; hata = j.hata || ''; } catch(e){ hata = String(e); }
  }
  const k = metin.toLocaleLowerCase('tr').replace(/[\u00a0\u2009\u202f\u2007]/g, ' ').replace(/[\u2010\u2011\u2012\u2013]/g, '-');
  const eksik = t.icermeli.filter(g => !g.some(x => k.includes(x.toLocaleLowerCase('tr'))));
  const yasak = (t.icermemeli || []).filter(x => k.includes(x.toLocaleLowerCase('tr')));
  const ok = metin && !eksik.length && !yasak.length; if (ok) gecen++;
  sonuc.push({ad: t.ad, ok, eksik: eksik.map(g => g.join('/')), yasak, hata, ozet: metin.replace(/\s+/g, ' ').slice(0, 220)});
  console.log((ok ? 'GEÇTİ ' : 'KALDI ') + t.ad + (ok ? '' : ` | eksik: ${eksik.map(g => g.join('/')).join(', ')} ${yasak.length ? '| yasak: ' + yasak.join(', ') : ''} ${hata} | ${metin.replace(/\s+/g, ' ').slice(0, 300)}`));
}
const oran = gecen / T.length;
console.log(`SONUÇ: ${gecen}/${T.length} (%${Math.round(oran * 100)})`);
process.exit(oran >= 0.8 ? 0 : 1);
