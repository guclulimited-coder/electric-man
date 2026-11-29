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
  const satirlar = () => sekme === 'b' ? M.bloklar : sekme === 'u' ? M.uzunluklar : M.alanlar;
  const tutar = r => { const e = esle[r.anahtar]; return e ? r.miktar * (e.kat || 1) * e.fiyat : 0; };
  const hepsi = () => [...M.bloklar, ...M.uzunluklar, ...M.alanlar].filter(r => esle[r.anahtar]);
  function ciz(){
    const s = satirlar().filter(r => !ara || r.ad.toLocaleLowerCase('tr').includes(ara)).slice(0, 150);
    const top = hepsi().reduce((t, r) => t + tutar(r), 0);
    k.innerHTML = `<div class="ust"><b>Keşif · ${kacis(baslik)}</b><button class="kapat" aria-label="Kapat">✕</button></div>
      <div class="not" style="margin:4px 0 0">${cizimler.length} çizim. Satırı bir birim fiyat pozuyla eşleştir; adet, metre ve m² kendiliğinden fiyatlanır. Sonuç yaklaşıktır, çizim kalitesine bağlıdır.</div>
      <div class="sek"><button data-s="b" class="${sekme === 'b' ? 'on' : ''}">Semboller (${M.bloklar.length})</button><button data-s="u" class="${sekme === 'u' ? 'on' : ''}">Uzunluk (${M.uzunluklar.length})</button><button data-s="a" class="${sekme === 'a' ? 'on' : ''}">Alan (${M.alanlar.length})</button></div>
      <input class="kAra" placeholder="${sekme === 'b' ? 'Sembol adı ara (priz, armatür…)' : 'Katman adı ara (kablo, duvar…)'}" value="${kacis(ara)}">
      <div class="liste">${s.map((r, i) => { const e = esle[r.anahtar]; return `<div class="sat" data-i="${i}"><div class="a"><b>${kacis(r.ad)}</b><span>${r.miktar.toLocaleString('tr-TR')} ${r.birim}</span></div>
        <div class="alt">${kacis(r.alt)}</div>
        ${e ? `<div class="poz">${kacis(e.poz)} ${kacis(e.ad.slice(0, 90))} · ${para(e.fiyat)} ₺/${kacis(e.birim)}${e.kat && e.kat !== 1 ? ` · ×${e.kat}` : ''} → <b>${para(tutar(r))} ₺</b></div>` : ''}
        <div class="dg"><button data-p="${i}">${e ? 'Pozu değiştir' : 'Poz seç'}</button>${e ? `<label style="display:flex;align-items:center;gap:4px;margin:0;font-size:12px">Çarpan<input data-c="${i}" type="number" inputmode="decimal" step="0.01" min="0.01" value="${e.kat || 1}" style="width:70px;padding:6px"></label><button data-x="${i}">Kaldır</button>` : ''}</div></div>`; }).join('') || '<div class="not">Bu bölümde satır yok.</div>'}</div>
      <div class="alt-cubuk"><div class="t">Yaklaşık maliyet (KDV hariç)<b>${para(top)} ₺</b>${hepsi().length} kalem</div><button class="dugme" id="kAktar" ${hepsi().length ? '' : 'disabled'}>Teklife aktar</button></div>`;
    k.querySelector('.kapat').onclick = () => k.remove();
    k.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { sekme = b.dataset.s; ara = ''; ciz(); });
    const a = k.querySelector('.kAra'); a.oninput = e => { ara = e.target.value.toLocaleLowerCase('tr'); clearTimeout(a._z); a._z = setTimeout(() => { ciz(); const y = k.querySelector('.kAra'); y.focus(); y.setSelectionRange(y.value.length, y.value.length); }, 300); };
    k.querySelectorAll('[data-p]').forEach(b => b.onclick = async () => {
      const r = s[+b.dataset.p]; const bf = await import('./bf.mjs');
      if (!document.getElementById('bfStil')){ const st = document.createElement('style'); st.id = 'bfStil'; st.textContent = bf.STIL; document.head.appendChild(st); }
      bf.pencere(x => { esle[r.anahtar] = {poz: x.poz, ad: x.ad, birim: bf.birimCevir(x.birim), fiyat: x.fiyat, kat: 1}; esleKoy(esle); ciz(); });
      const g = document.querySelector('.bf-pencere .bf-ara'); if (g){ g.value = r.ad.replace(/[_\-.]+/g, ' ').slice(0, 30); g.dispatchEvent(new Event('input')); }
    });
    // çarpan: ör. bir çizgide 3 kablo varsa 3, fire için 1,05
    k.querySelectorAll('input[data-c]').forEach(b => b.onchange = () => {
      const r = s[+b.dataset.c], e = esle[r.anahtar]; const n = parseFloat(String(b.value).replace(',', '.')); if (n > 0){ e.kat = n; esleKoy(esle); ciz(); }
    });
    k.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { delete esle[s[+b.dataset.x].anahtar]; esleKoy(esle); ciz(); });
    k.querySelector('#kAktar').onclick = () => {
      const kalemler = hepsi().map(r => { const e = esle[r.anahtar]; return {ad: e.poz + ' ' + e.ad, miktar: String(Math.round(r.miktar * (e.kat || 1) * 100) / 100), birim: e.birim, fiyat: String(e.fiyat)}; });
      k.remove(); teklifeAktar(kalemler, baslik); toast(kalemler.length + ' kalem teklife aktarıldı');
    };
  }
  ciz();
  return k;
}
