// SantiyeX — projeden keşif ve yaklaşık maliyet (29 Kasım 2026).
// Çizimden: blok (sembol) adetleri, katman başına çizgi uzunluğu (m) ve kapalı alan (m²).
// Kullanıcı her satırı bir kez 2026 birim fiyat pozuyla eşleştirir; eşleştirme telefonda hatırlanır.
import * as D from './dxf.mjs';

const ESLE = 'ec-kesifEsle';
const esleAl = () => { try { return JSON.parse(localStorage.getItem(ESLE)) || {}; } catch(e){ return {}; } };
const esleKoy = v => { try { localStorage.setItem(ESLE, JSON.stringify(v)); } catch(e){} };
const para = n => n.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});

function metre(d){
  if (d.birim && D.METRE[d.birim]) return D.METRE[d.birim];
  const g = Math.max(d.sinir[2] - d.sinir[0], d.sinir[3] - d.sinir[1]);
  return g > 2000 ? .001 : 1; // büyük sayılar mm çizim demektir
}

/** Bir ya da birden çok çizimin metrajını çıkarır. */
export function metraj(cizimler){
  const blok = new Map(), uz = new Map(), al = new Map();
  for (const {d} of cizimler){
    const m = metre(d);
    for (const s of d.sayim || []){ const x = blok.get(s.ad) || {ad: s.ad, n: 0, k: new Set()}; x.n += s.n; x.k.add(s.k); blok.set(s.ad, x); }
    for (const c of d.cizgiler){
      if (c.merkez) continue;
      if (c.kapali && c.p.length > 2){ al.set(c.k, (al.get(c.k) || 0) + D.alan(c.p) * m * m); }
      else uz.set(c.k, (uz.get(c.k) || 0) + D.uzunluk(c.p) * m);
    }
  }
  const sirala = (a, f) => [...a].filter(([, v]) => v > .05).sort((x, y) => y[1] - x[1]).map(f);
  return {
    bloklar: [...blok.values()].sort((a, b) => b.n - a.n).map(b => ({anahtar: 'b:' + b.ad, ad: b.ad, alt: [...b.k].join(', '), miktar: b.n, birim: 'adet'})),
    uzunluklar: sirala(uz, ([k, v]) => ({anahtar: 'u:' + k, ad: k, alt: 'çizgi uzunluğu', miktar: Math.round(v * 10) / 10, birim: 'm'})),
    alanlar: sirala(al, ([k, v]) => ({anahtar: 'a:' + k, ad: k, alt: 'kapalı alan', miktar: Math.round(v * 10) / 10, birim: 'm²'}))
  };
}

/** Keşif ekranı (perde içinde tam ekran). */
export function ekran({baslik, cizimler, kacis, toast, teklifeAktar}){
  const M = metraj(cizimler); let esle = esleAl(), sekme = 'b', ara = '';
  const k = document.createElement('div'); k.className = 'kesif';
  document.body.appendChild(k);
  if (!document.getElementById('kesifStil')){
    const st = document.createElement('style'); st.id = 'kesifStil';
    st.textContent = `.kesif{position:fixed;inset:0;z-index:45;background:var(--bg);display:flex;flex-direction:column;padding:calc(10px + env(safe-area-inset-top)) 14px calc(10px + env(safe-area-inset-bottom))}
.kesif .ust{display:flex;align-items:center;gap:8px}.kesif .ust b{flex:1;font-size:17px}.kesif .kapat{border:0;background:none;font-size:22px;color:var(--soluk)}
.kesif .sek{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:10px 0}.kesif .sek button{border:1px solid var(--cizgi);background:var(--kart);border-radius:10px;padding:8px 4px;font:600 13px system-ui;color:inherit}
.kesif .sek button.on{background:#fff3df;border-color:#ff9f1c}.kesif .liste{flex:1;overflow:auto;margin-top:8px}
.kesif .sat{border:1px solid var(--cizgi);background:var(--kart);border-radius:12px;padding:10px 12px;margin-bottom:8px}
.kesif .sat .a{display:flex;gap:8px;align-items:baseline}.kesif .sat .a b{flex:1;word-break:break-all;font-size:14px}.kesif .sat .a span{font-weight:700;white-space:nowrap}
.kesif .sat .poz{font-size:12px;color:#1673e6;margin-top:4px}.kesif .sat .alt{font-size:12px;color:var(--soluk)}
.kesif .sat .dg{display:flex;gap:6px;margin-top:8px}.kesif .sat .dg button{border:1px solid var(--cizgi);background:#fff;border-radius:9px;padding:6px 10px;font:600 13px system-ui;color:inherit}
.kesif .alt-cubuk{border-top:1px solid var(--cizgi);padding-top:10px;display:flex;align-items:center;gap:10px}.kesif .alt-cubuk .t{flex:1;font-size:13px;color:var(--soluk)}.kesif .alt-cubuk .t b{display:block;font-size:19px;color:var(--yazi)}`;
    document.head.appendChild(st);
  }
  // eşleştirme biçimi: {kat, pozlar: [{poz, ad, birim, fiyat}]} (eski tek poz kayıtları çevrilir)
  for (const [a2, v] of Object.entries(esle)) if (v && v.poz) esle[a2] = {kat: v.kat || 1, pozlar: [{poz: v.poz, ad: v.ad, birim: v.birim, fiyat: v.fiyat}]};
  const ELEK = /(socket|soket|priz|light|lamba|armat|\blum|spot|switch|anahtar|\bjb\b|buat|\btv\b|internet|data|rj|tel|ups|panel|pano|\bdb\b|^e[-_ ]|elek|elec|power|sphase|cable|kablo|hat|circ|aydınlat|sorti|linye)/i;
  const elekMi = r => ELEK.test(r.ad) || ELEK.test(r.alt || '');
  const satirlar = () => { const l = sekme === 'b' ? M.bloklar : sekme === 'u' ? M.uzunluklar : M.alanlar; return [...l.filter(elekMi), ...(digerAcik ? l.filter(r => !elekMi(r)) : [])]; };
  let digerAcik = false;
  const pozTutar = (r, e) => e ? e.pozlar.reduce((t, z) => t + r.miktar * (e.kat || 1) * z.fiyat, 0) : 0;
  const tutar = r => pozTutar(r, esle[r.anahtar]);
  const hepsi = () => [...M.bloklar, ...M.uzunluklar, ...M.alanlar].filter(r => esle[r.anahtar] && esle[r.anahtar].pozlar.length);
  // otomatik eşleştirme kuralları (sembol/katman adına göre; Türkçe ve İngilizce çizimler)
  const KURAL = [
    [/ups/i, ['35.160.1500', '35.190.1702']],
    [/(internet|data|rj ?45|network|cat ?6|cat ?5)/i, ['35.190.1704']],
    [/(tel(efon)?\b|phone|rj ?11)/i, ['35.190.1703']],
    [/(socket|soket|priz|13a)/i, ['35.160.1500', '35.185.1201']],
    [/(light|lamba|armat|\blum|spot|aydınlat|avize)/i, ['35.160.1101', '35.170.1102']]
  ];
  const KABLO = /(e[-_ ]?powr|circ|cable|kablo|^hat$|linye|nym|nvv)/i;
  async function otomatik(){
    const bf = await import('./bf.mjs'); const v = await bf.hepsi(); const bul = poz => v.find(x => x.poz === poz);
    let n = 0;
    for (const r of M.bloklar){ if (esle[r.anahtar] || /^tv|tv/i.test(r.ad)) continue; const kr = KURAL.find(([rx]) => rx.test(r.ad) || rx.test(r.alt)); if (!kr) continue;
      const pozlar = kr[1].map(bul).filter(Boolean).map(x => ({poz: x.poz, ad: x.ad, birim: bf.birimCevir(x.birim), fiyat: x.fiyat})); if (pozlar.length){ esle[r.anahtar] = {kat: 1, pozlar}; n++; } }
    for (const r of M.uzunluklar){ if (esle[r.anahtar] || !KABLO.test(r.ad)) continue; const x = bul('35.140.2508'); if (x){ esle[r.anahtar] = {kat: 1.1, pozlar: [{poz: x.poz, ad: x.ad, birim: 'm', fiyat: x.fiyat}]}; n++; } }
    esleKoy(esle); ciz(); toast(n ? n + ' satır otomatik eşleştirildi; kontrol edin' : 'Otomatik eşleşecek satır bulunamadı');
  }
  function ciz(){
    const s = satirlar().filter(r => !ara || r.ad.toLocaleLowerCase('tr').includes(ara)).slice(0, 200);
    const tumSay = (sekme === 'b' ? M.bloklar : sekme === 'u' ? M.uzunluklar : M.alanlar).length, elekSay = (sekme === 'b' ? M.bloklar : sekme === 'u' ? M.uzunluklar : M.alanlar).filter(elekMi).length;
    const top = hepsi().reduce((t, r) => t + tutar(r), 0), kalem = hepsi().reduce((t, r) => t + esle[r.anahtar].pozlar.length, 0);
    const sayimYok = !cizimler.some(c => c.d.sayim);
    k.innerHTML = `<div class="ust"><b>Keşif · ${kacis(baslik)}</b><button class="kapat" aria-label="Kapat">✕</button></div>
      <div class="not" style="margin:4px 0 0">${cizimler.length} çizim. Elektrik sembolleri ve kablo katmanları üstte. Sonuç yaklaşıktır, çizim kalitesine bağlıdır.</div>
      ${sayimYok ? '<div class="not" style="color:#c25e00">Bu çizimde sembol sayımı yok: DWG sunucusu güncellenince proje yeniden hazırlanır ve semboller sayılır.</div>' : ''}
      <div class="sek"><button data-s="b" class="${sekme === 'b' ? 'on' : ''}">Semboller (${M.bloklar.length})</button><button data-s="u" class="${sekme === 'u' ? 'on' : ''}">Uzunluk (${M.uzunluklar.length})</button><button data-s="a" class="${sekme === 'a' ? 'on' : ''}">Alan (${M.alanlar.length})</button></div>
      <div style="display:flex;gap:8px"><input class="kAra" style="flex:1" placeholder="${sekme === 'b' ? 'Sembol adı ara (priz, armatür…)' : 'Katman adı ara (kablo, duvar…)'}" value="${kacis(ara)}"><button class="dugme ikincil" id="kOto" style="white-space:nowrap">⚡ Otomatik eşleştir</button></div>
      <div class="liste">${s.map((r, i) => { const e = esle[r.anahtar]; return `<div class="sat" data-i="${i}"><div class="a"><b>${kacis(r.ad)}</b><span>${r.miktar.toLocaleString('tr-TR')} ${r.birim}</span></div>
        <div class="alt">${kacis(r.alt)}</div>
        ${e ? e.pozlar.map((z, j) => `<div class="poz">${kacis(z.poz)} ${kacis(z.ad.slice(0, 80))} · ${para(z.fiyat)} ₺/${kacis(z.birim)} <button data-xz="${i}:${j}" style="border:0;background:none;color:#c0392b;font-weight:700">✕</button></div>`).join('') + `<div class="poz"><b>${para(tutar(r))} ₺</b>${(e.kat || 1) !== 1 ? ` (×${e.kat})` : ''}</div>` : ''}
        <div class="dg"><button data-p="${i}">+ Poz ${e ? 'ekle' : 'seç'}</button>${e ? `<label style="display:flex;align-items:center;gap:4px;margin:0;font-size:12px">Çarpan<input data-c="${i}" type="number" inputmode="decimal" step="0.01" min="0.01" value="${e.kat || 1}" style="width:70px;padding:6px"></label><button data-x="${i}">Kaldır</button>` : ''}</div></div>`; }).join('') || '<div class="not">Bu bölümde satır yok.</div>'}
        ${tumSay > elekSay ? `<button class="dugme ikincil tam" id="kDiger" style="margin:4px 0 10px">${digerAcik ? 'Diğer katmanları gizle' : `Diğer ${tumSay - elekSay} satırı göster (mimari, mobilya…)`}</button>` : ''}</div>
      <div class="alt-cubuk"><div class="t">Yaklaşık maliyet (KDV hariç)<b>${para(top)} ₺</b>${kalem} kalem</div><button class="dugme" id="kAktar" ${kalem ? '' : 'disabled'}>Teklife aktar</button></div>`;
    k.querySelector('.kapat').onclick = () => k.remove();
    k.querySelector('#kOto').onclick = otomatik;
    const dg = k.querySelector('#kDiger'); if (dg) dg.onclick = () => { digerAcik = !digerAcik; ciz(); };
    k.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { sekme = b.dataset.s; ara = ''; ciz(); });
    const a = k.querySelector('.kAra'); a.oninput = e => { ara = e.target.value.toLocaleLowerCase('tr'); clearTimeout(a._z); a._z = setTimeout(() => { ciz(); const y = k.querySelector('.kAra'); y.focus(); y.setSelectionRange(y.value.length, y.value.length); }, 300); };
    k.querySelectorAll('[data-p]').forEach(b => b.onclick = async () => {
      const r = s[+b.dataset.p]; const bf = await import('./bf.mjs');
      if (!document.getElementById('bfStil')){ const st = document.createElement('style'); st.id = 'bfStil'; st.textContent = bf.STIL; document.head.appendChild(st); }
      bf.pencere(x => { const e = esle[r.anahtar] || (esle[r.anahtar] = {kat: 1, pozlar: []}); e.pozlar.push({poz: x.poz, ad: x.ad, birim: bf.birimCevir(x.birim), fiyat: x.fiyat}); esleKoy(esle); ciz(); });
      const g = document.querySelector('.bf-pencere .bf-ara'); if (g){ g.value = r.ad.replace(/[_\-.$]+/g, ' ').slice(0, 30); g.dispatchEvent(new Event('input')); }
    });
    k.querySelectorAll('input[data-c]').forEach(b => b.onchange = () => {
      const r = s[+b.dataset.c], e = esle[r.anahtar]; const n = parseFloat(String(b.value).replace(',', '.')); if (n > 0){ e.kat = n; esleKoy(esle); ciz(); }
    });
    k.querySelectorAll('[data-xz]').forEach(b => b.onclick = () => { const [i, j] = b.dataset.xz.split(':').map(Number); const e = esle[s[i].anahtar]; e.pozlar.splice(j, 1); if (!e.pozlar.length) delete esle[s[i].anahtar]; esleKoy(esle); ciz(); });
    k.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { delete esle[s[+b.dataset.x].anahtar]; esleKoy(esle); ciz(); });
    k.querySelector('#kAktar').onclick = () => {
      const kalemler = hepsi().flatMap(r => { const e = esle[r.anahtar]; return e.pozlar.map(z => ({ad: z.poz + ' ' + z.ad, miktar: String(Math.round(r.miktar * (e.kat || 1) * 100) / 100), birim: z.birim, fiyat: String(z.fiyat)})); });
      k.remove(); teklifeAktar(kalemler, baslik); toast(kalemler.length + ' kalem teklife aktarıldı');
    };
  }
  ciz();
  return k;
}
