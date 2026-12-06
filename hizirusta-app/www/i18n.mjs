// SantiyeX — dil desteği (29 Kasım 2026): Türkçe (asıl), English, العربية, Русский, Deutsch.
// Sayfalar Türkçe yazılır; bu katman ekrana gelen yazıları sözlükten çevirir (sayılar korunur).
export const DILLER = {tr: 'Türkçe', en: 'English', ar: 'العربية', ru: 'Русский', de: 'Deutsch'};
export function secili(){
  let d = null; try { d = localStorage.getItem('ec-dil'); } catch(e){}
  if (d && DILLER[d]) return d;
  const t = (navigator.language || 'tr').slice(0, 2).toLowerCase();
  return DILLER[t] ? t : (t === 'tr' ? 'tr' : 'en');
}
export function sec(d){ try { if (d) localStorage.setItem('ec-dil', d); else localStorage.removeItem('ec-dil'); } catch(e){} location.reload(); }
const SAYI = /\d+(?:[.,]\d+)*/g;
export async function baslat(){
  const dil = secili();
  document.documentElement.lang = dil;
  if (dil === 'tr') return;
  if (dil === 'ar') document.documentElement.dir = 'rtl';
  let S = {};
  try { S = (await (await fetch('dil.json')).json())[dil] || {}; } catch(e){ return; }
  const cevir = metin => {
    const t = metin.replace(/\s+/g, ' ').trim(); if (!t || !/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(t)) return null;
    const sayilar = t.match(SAYI) || []; const anahtar = t.replace(SAYI, '{n}');
    const k = S[anahtar] ?? S[t]; if (k == null) return null;
    let i = 0; const yeni = k.replace(/\{n\}/g, () => sayilar[i++] ?? '');
    const bas = metin.match(/^\s*/)[0], son = metin.match(/\s*$/)[0];
    return bas + yeni + son;
  };
  window.__t = s => cevir(s) ?? s;
  const islenen = new WeakMap();
  // translate="no" olan yerler (kullanıcının dosyaları, yazdığı metinler) çevrilmez
  const dokunma = n => { const e = n.nodeType === 1 ? n : n.parentElement; return !!(e && e.closest && e.closest('[translate="no"]')); };
  const dugum = n => {
    if (dokunma(n)) return;
    if (n.nodeType === 3){
      if (islenen.get(n) === n.nodeValue) return;
      const y = cevir(n.nodeValue); if (y != null && y !== n.nodeValue){ n.nodeValue = y; } islenen.set(n, n.nodeValue); return;
    }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|CANVAS|SVG|svg)$/.test(n.tagName)) return;
    for (const a of ['placeholder', 'aria-label', 'title']){ const v = n.getAttribute && n.getAttribute(a); if (v){ const y = cevir(v); if (y != null) n.setAttribute(a, y); } }
    if (n.tagName === 'OPTION' || n.tagName === 'BUTTON' || n.childNodes.length) for (const c of n.childNodes) dugum(c);
  };
  window.SXCevir = m => cevir(m) || m; // yerel (uygulama tarafı) ekranlara gönderilen yazılar için
  dugum(document.body);
  if (document.title){ const y = cevir(document.title); if (y) document.title = y; }
  new MutationObserver(ms => { for (const m of ms){
    if (m.type === 'characterData') dugum(m.target);
    else if (m.type === 'attributes') dugum(m.target);
    else m.addedNodes.forEach(dugum);
  } }).observe(document.body, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title']});
}
