// SantiyeX — Çevre, Şehircilik ve İklim Değişikliği Bakanlığı 2026 birim fiyatları (poz arama). 29 Kasım 2026.
// Veri: bf2026.json = [poz, tanım, birim, fiyat (malzeme + montaj), malzeme?, montaj?]
let VERI = null;
const kucuk = s => s.toLocaleLowerCase('tr').replace(/[ıi̇]/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/(\d)\s*[x×]\s*(\d)/g, '$1x$2').replace(/²/g, '2').replace(/³/g, '3');
async function yukle(){
  if (VERI) return VERI;
  const r = await fetch('bf2026.json'); const d = await r.json();
  VERI = d.map(x => ({poz: x[0], ad: x[1], birim: x[2], fiyat: x[3], mal: x[4], mon: x[5], ara: kucuk(x[0] + ' ' + x[1])}));
  return VERI;
}
export const hepsi = () => yukle();
export async function ara(metin, sinir = 60){
  const v = await yukle(); const t = kucuk(metin).split(/\s+/).filter(Boolean);
  if (!t.length) return [];
  const out = [];
  for (const x of v){ if (t.every(k => x.ara.includes(k))){ out.push(x); if (out.length >= sinir) break; } }
  return out;
}
const BIRIM = {'Ad': 'adet', 'ad': 'adet', 'Adet': 'adet', 'Ton': 'ton', 'Sa': 'saat', 'Gün': 'gün', 'Tk': 'takım', 'Takım': 'takım', 'Kg': 'kg', 'Lt': 'lt'};
export const birimCevir = b => BIRIM[b] || b || 'adet';
const para = n => n.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
/** Tam ekran arama penceresi; seçilen poz `sec` ile döner. */
export function pencere(sec){
  const d = document.createElement('div');
  d.className = 'bf-pencere';
  d.innerHTML = `<div class="bf-ust"><b>2026 birim fiyatları</b><button class="bf-kapat" aria-label="Kapat">✕</button></div>
    <input class="bf-ara" type="search" placeholder="Poz no veya tanım: NYM 3x2,5, seramik, C25 beton…" autofocus>
    <div class="bf-not">Çevre, Şehircilik ve İklim Değişikliği Bakanlığı 2026 birim fiyatları (KDV hariç; elektrik ve mekanikte malzeme + montaj).</div>
    <div class="bf-liste"></div>`;
  document.body.appendChild(d);
  const kapat = () => d.remove();
  d.querySelector('.bf-kapat').onclick = kapat;
  const liste = d.querySelector('.bf-liste'); let z;
  d.querySelector('.bf-ara').oninput = e => { clearTimeout(z); z = setTimeout(async () => {
    const s = await ara(e.target.value);
    liste.innerHTML = s.map((x, i) => `<button class="bf-kalem" data-i="${i}"><span class="bf-poz">${x.poz}</span><span class="bf-ad">${x.ad.replace(/</g, '&lt;')}</span><span class="bf-fy">${para(x.fiyat)} ₺ / ${birimCevir(x.birim)}${x.mal != null ? `<small> (malzeme ${para(x.mal)} + montaj ${para(x.mon)})</small>` : ''}</span></button>`).join('') || (e.target.value.trim() ? '<div class="bf-not">Sonuç yok</div>' : '');
    liste.querySelectorAll('.bf-kalem').forEach(b => b.onclick = () => { sec(s[+b.dataset.i]); kapat(); });
  }, 180); };
  setTimeout(() => d.querySelector('.bf-ara').focus(), 50);
}
export const STIL = `.bf-pencere{position:fixed;inset:0;z-index:50;background:var(--bg);display:flex;flex-direction:column;padding:calc(12px + env(safe-area-inset-top)) 14px 14px}
.bf-ust{display:flex;justify-content:space-between;align-items:center;font-size:17px;margin-bottom:8px}.bf-kapat{border:0;background:none;font-size:22px;color:var(--soluk)}
.bf-not{font-size:12px;color:var(--soluk);margin:6px 2px}.bf-liste{overflow:auto;flex:1;margin-top:6px}
.bf-kalem{display:flex;flex-direction:column;gap:2px;width:100%;text-align:left;border:1px solid var(--cizgi);background:var(--kart);border-radius:12px;padding:10px 12px;margin-bottom:8px;font:inherit;color:inherit}
.bf-poz{font-size:12px;color:#1673e6;font-weight:700}.bf-ad{font-size:14px}.bf-fy{font-size:14px;font-weight:700}.bf-fy small{font-weight:400;color:var(--soluk)}`;
