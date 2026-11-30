// SantiyeX — cevap biçimlendirme (30 Kasım 2026): yapay zekâ cevabındaki Markdown'u güvenli HTML'e çevirir.
// Başlıklar, madde ve numaralı listeler, tablolar, kalın/italik, satır içi kod; [[SEMA:x]] etiketi bulunduğu yerde şemaya dönüşür.
import {SEMA} from './sema.mjs';
const kacis = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const satirIci = s => kacis(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*(?!\s)(.+?)\*(?=[\s).,;:!?]|$)/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code style="background:var(--alan);padding:0 4px;border-radius:4px">$1</code>');
export function mdHtml(metin, {sema = true} = {}){
  const L = String(metin || '').replace(/\r/g, '').replace(/\[\[ARAC:[a-z]+\]\]/g, '').split('\n');
  const cikti = [], cizilen = new Set(); let i = 0;
  while (i < L.length){
    const s = L[i], t = s.trim();
    if (!t){ i++; continue; }
    const sm = t.match(/^\[\[SEMA:([a-z]+)\]\]$/) || (t.match(/\[\[SEMA:([a-z]+)\]\]/) && !t.replace(/\[\[SEMA:[a-z]+\]\]/g, '').trim() ? t.match(/\[\[SEMA:([a-z]+)\]\]/) : null);
    if (sm){ if (sema && SEMA[sm[1]] && !cizilen.has(sm[1])){ cizilen.add(sm[1]); cikti.push(`<div class="md-sema" translate="no" style="margin:8px 0">${SEMA[sm[1]]()}</div>`); } i++; continue; }
    let h = t.match(/^(#{1,4})\s+(.+)$/);
    if (h){ const n = Math.min(4, h[1].length + 1); cikti.push(`<h${n} style="margin:14px 0 6px;font-size:${n <= 2 ? 17 : n === 3 ? 16 : 15}px">${satirIci(h[2].replace(/\s*#+\s*$/, ''))}</h${n}>`); i++; continue; }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)){ cikti.push('<hr style="border:0;border-top:1px solid var(--cizgi);margin:10px 0">'); i++; continue; }
    if (/^\|.*\|$/.test(t) && i + 1 < L.length && /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(L[i + 1].trim())){
      const hucre = x => x.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const bas = hucre(t); i += 2; const govde = [];
      while (i < L.length && /^\|.*\|$/.test(L[i].trim())){ govde.push(hucre(L[i])); i++; }
      cikti.push(`<div style="overflow-x:auto;margin:8px 0"><table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr>${bas.map(c => `<th style="text-align:left;padding:6px 8px;border-bottom:2px solid var(--cizgi);white-space:nowrap">${satirIci(c)}</th>`).join('')}</tr></thead><tbody>${govde.map(r => `<tr>${bas.map((_, k) => `<td style="padding:6px 8px;border-bottom:1px solid var(--cizgi)">${satirIci(r[k] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^([-*•])\s+/.test(t) || /^\d+[.)]\s+/.test(t)){
      const sirali = /^\d+[.)]\s+/.test(t), tip = sirali ? /^\d+[.)]\s+/ : /^[-*•]\s+/, ogeler = [];
      while (i < L.length && tip.test(L[i].trim())){ let o = L[i].trim().replace(tip, ''); i++;
        while (i < L.length && L[i].trim() && /^\s{2,}/.test(L[i]) && !/^\s*([-*•]|\d+[.)])\s+/.test(L[i])){ o += ' ' + L[i].trim(); i++; } ogeler.push(o); }
      cikti.push(`<${sirali ? 'ol' : 'ul'} style="margin:6px 0;padding-left:22px">${ogeler.map(o => `<li style="margin:3px 0">${satirIci(o)}</li>`).join('')}</${sirali ? 'ol' : 'ul'}>`);
      continue;
    }
    const p = [t]; i++;
    while (i < L.length && L[i].trim() && !/^(#{1,4}\s|[-*•]\s|\d+[.)]\s|\|.*\||\[\[SEMA:)/.test(L[i].trim())){ p.push(L[i].trim()); i++; }
    cikti.push(`<p style="margin:6px 0">${p.map(satirIci).join('<br>')}</p>`);
  }
  // etiket satır içinde kaldıysa şemayı sona ekle
  if (sema) for (const m of String(metin || '').matchAll(/\[\[SEMA:([a-z]+)\]\]/g)) if (SEMA[m[1]] && !cizilen.has(m[1])){ cizilen.add(m[1]); cikti.push(`<div class="md-sema" translate="no" style="margin:8px 0">${SEMA[m[1]]()}</div>`); }
  return cikti.join('').replace(/\[\[SEMA:[a-z]+\]\]/g, '');
}
