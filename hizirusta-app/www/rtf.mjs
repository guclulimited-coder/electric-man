// SantiyeX — RTF okuyucu (5 Aralık 2026). İhale dosyalarındaki mahal listeleri RTF gelir.
// Yalnız yazıyı ve tablo satırlarını çıkarır; biçim, resim ve yazı tipi bilgisi atlanır. Dış kütüphane yok.
const ATLA = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'themedata', 'colorschememapping', 'latentstyles', 'datastore', 'listtable', 'listoverridetable', 'rsidtbl', 'generator', 'xmlnstbl', 'mmathPr', 'footer', 'footerl', 'footerr', 'footerf', 'ftnsep', 'ftnsepc', 'aftnsep', 'aftnsepc', 'fldinst', 'shpinst', 'nonshppict', 'bkmkstart', 'bkmkend', 'pgdsctbl', 'revtbl', 'filetbl', 'wgrffmtfilter', 'pntext', 'listtext', 'operator', 'author', 'title']);
const UST = new Set(['header', 'headerl', 'headerr', 'headerf']);
const KOD = {1254: 'windows-1254', 1252: 'windows-1252', 1250: 'windows-1250', 1251: 'windows-1251', 1253: 'windows-1253', 65001: 'utf-8'};

/** @param {Uint8Array|string} veri RTF dosyasının baytları (ya da her karakteri bir bayt olan dizgi)
 *  @returns {{govde: string[][], ust: string[][], yazi: string}} gövde tablosu satırları, sayfa üst bilgisindeki tablo satırları ve düz yazı */
export function rtfOku(veri){
  const s = typeof veri === 'string' ? veri : (() => { let t = ''; for (let i = 0; i < veri.length; i += 32768) t += String.fromCharCode.apply(null, veri.subarray(i, i + 32768)); return t; })();
  if (!/^\s*\{\\rtf/.test(s)) throw new Error('RTF değil');
  const sayfa = +((s.match(/\\ansicpg(\d+)/) || [])[1] || 1254);
  let coz; try { coz = new TextDecoder(KOD[sayfa] || 'windows-1254'); } catch(e){ coz = new TextDecoder('latin1'); }
  const govde = [], ust = [], yazi = [];
  let hucre = '', satir = [], bayt = [], atla = 0, tabloda = false;
  // yığın: her grup için {atla: bu grup atlanıyor mu, ust: üst bilgi içinde mi, uc: \uN'den sonra atlanacak karakter sayısı}
  const yigin = []; let d = {atla: false, ust: false, uc: 1};
  const baytBosalt = () => { if (bayt.length){ hucre += coz.decode(new Uint8Array(bayt)); bayt = []; } };
  const ekle = k => { if (!d.atla) hucre += k; };
  const hucreBitir = () => { baytBosalt(); satir.push(hucre.replace(/\s+/g, ' ').trim()); hucre = ''; };
  const satirBitir = () => { tabloda = false; if (hucre.trim()) hucreBitir(); if (satir.some(Boolean)) (d.ust ? ust : govde).push(satir); satir = []; hucre = ''; };
  const paragraf = () => { baytBosalt(); if (!satir.length && !tabloda){ const m = hucre.replace(/\s+/g, ' ').trim(); if (m && !d.ust) yazi.push(m); hucre = ''; } else hucre += ' '; };
  const n = s.length;
  for (let i = 0; i < n; i++){
    const c = s[i];
    if (c === '{'){ baytBosalt(); yigin.push(d); d = {...d}; continue; }
    if (c === '}'){ baytBosalt(); const onceki = d; d = yigin.pop() || {atla: false, ust: false, uc: 1};
      if (onceki.ust && !d.ust){ if (hucre.trim() || satir.length){ const t = d; d = onceki; satirBitir(); d = t; } hucre = ''; satir = []; } continue; }
    if (c === '\\'){
      const e = s[i + 1];
      if (e === '\\' || e === '{' || e === '}'){ if (atla > 0) atla--; else { baytBosalt(); ekle(e); } i++; continue; }
      if (e === "'"){ const b = parseInt(s.substr(i + 2, 2), 16); i += 3; if (atla > 0){ atla--; continue; } if (!d.atla && !Number.isNaN(b)) bayt.push(b); continue; }
      if (e === '*'){ d.atla = true; i++; continue; }
      if (e === '~'){ baytBosalt(); ekle(' '); i++; continue; }
      if (e === '-' || e === '_' || e === '|' || e === ':'){ if (e === '_'){ baytBosalt(); ekle('-'); } i++; continue; }
      if (e === '\r' || e === '\n'){ if (!d.atla) paragraf(); i++; continue; }
      let j = i + 1; while (j < n && /[a-zA-Z]/.test(s[j])) j++;
      const ad = s.slice(i + 1, j); let k = j; if (s[k] === '-') k++; while (k < n && s[k] >= '0' && s[k] <= '9') k++;
      const deger = k > j ? parseInt(s.slice(j, k), 10) : null; i = k - 1; if (s[k] === ' ') i = k;
      if (!ad) continue;
      if (ad === 'bin'){ i += Math.max(0, deger || 0); continue; }
      if (ATLA.has(ad)){ d.atla = true; continue; }
      if (UST.has(ad)){ baytBosalt(); if (hucre.trim() || satir.length) satirBitir(); d.ust = true; d.atla = false; continue; }
      if (d.atla) continue;
      if (ad === 'uc'){ d.uc = deger == null ? 1 : deger; continue; }
      if (ad === 'u'){ baytBosalt(); hucre += String.fromCharCode(deger < 0 ? deger + 65536 : deger); atla = d.uc; continue; }
      baytBosalt();
      if (ad === 'intbl') tabloda = true; else if (ad === 'pard') tabloda = false;
      if (ad === 'cell' || ad === 'nestcell') hucreBitir();
      else if (ad === 'row' || ad === 'nestrow') satirBitir();
      else if (ad === 'par' || ad === 'sect' || ad === 'page') paragraf();
      else if (ad === 'tab' || ad === 'line') hucre += ' ';
      else if (ad === 'emdash' || ad === 'endash') hucre += '-';
      else if (ad === 'lquote' || ad === 'rquote') hucre += "'";
      else if (ad === 'ldblquote' || ad === 'rdblquote') hucre += '"';
      else if (ad === 'bullet') hucre += '•';
      continue;
    }
    if (c === '\r' || c === '\n') continue;
    if (atla > 0){ atla--; continue; }
    if (d.atla) continue;
    if (c.charCodeAt(0) < 128){ baytBosalt(); hucre += c; } else bayt.push(c.charCodeAt(0) & 255);
  }
  baytBosalt(); if (satir.length) satirBitir(); else paragraf();
  return {govde, ust, yazi: yazi.join('\n')};
}
