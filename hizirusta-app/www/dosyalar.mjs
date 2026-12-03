// SantiyeX — Dosya merkezi (29 Kasım 2026). Dönüştürme, birleştirme, imzalama, yazı çıkarma, yazdırma.
// Hepsi telefonda çalışır; yalnız "fotoğraftan yazı" ilk kullanımda dil dosyasını internetten indirir.
// Kütüphaneler: pdf.js (Apache 2.0), pdf-lib (MIT), mammoth (BSD-2), SheetJS (Apache 2.0), fflate (MIT), tesseract.js (Apache 2.0).
import * as T from './tarama.mjs';

const KOK = new URL('./', import.meta.url).href;
let _pdfjs, _pdflib, _xlsx, _fflate;
async function PDFJS(){
  if (!_pdfjs){ _pdfjs = await import('./vendor/pdfjs/pdf.min.mjs'); _pdfjs.GlobalWorkerOptions.workerSrc = KOK + 'vendor/pdfjs/pdf.worker.min.mjs'; }
  return _pdfjs;
}
const PDFLIB = async () => _pdflib || (_pdflib = await import('./vendor/pdflib/pdf-lib.esm.min.js'));
const XLSX = async () => _xlsx || (_xlsx = await import('./vendor/xlsx/xlsx.mjs'));
const FFLATE = async () => _fflate || (_fflate = await import('./vendor/fflate.js'));
const betik = (src, ad) => window[ad] ? Promise.resolve(window[ad]) : new Promise((ok, red) => { const s = document.createElement('script'); s.src = src; s.onload = () => ok(window[ad]); s.onerror = red; document.head.appendChild(s); });
const MAMMOTH = () => betik(KOK + 'vendor/mammoth/mammoth.browser.min.js', 'mammoth');
// Yazı tanıma: uygulama paketindeki bileşenler kullanılır (internetsiz). Pakette yoksa (tarayıcı sürümü) internetten alınır.
const OCR_KOK = KOK + 'vendor/tesseract/';
let _ocrYerel = null;
const ocrYerel = async () => { if (_ocrYerel === null){ try { const r = await fetch(OCR_KOK + 'lang/tur.traineddata', {method: 'HEAD'}); _ocrYerel = r.ok; } catch(e){ _ocrYerel = false; } } return _ocrYerel; };
const TESSERACT = async () => betik((await ocrYerel()) ? OCR_KOK + 'tesseract.min.js' : 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js', 'Tesseract');

const MIME = {pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg: 'image/jpeg', png: 'image/png', zip: 'application/zip', csv: 'text/csv', txt: 'text/plain'};
const uzanti = ad => (ad.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || '';
const govde = ad => ad.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]/g, '-');
const boyutYaz = n => n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const xmlK = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const blobBayt = b => new Promise(ok => b.arrayBuffer().then(a => ok(new Uint8Array(a))));
const tuvalJpeg = (c, q = .85) => new Promise(ok => c.toBlob(b => blobBayt(b).then(ok), 'image/jpeg', q));
const tuvalPng = c => new Promise(ok => c.toBlob(b => blobBayt(b).then(ok), 'image/png'));

/* ---------- PDF okuma ---------- */
async function pdfAc(veri){
  const pj = await PDFJS();
  return pj.getDocument({data: veri.slice(0), standardFontDataUrl: KOK + 'vendor/pdfjs/standard_fonts/', isEvalSupported: false}).promise;
}
async function sayfaResmi(pdf, no, olcek = 2){
  const s = await pdf.getPage(no), vp = s.getViewport({scale: olcek});
  const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  await s.render({canvasContext: x, viewport: vp}).promise; s.cleanup();
  return c;
}
// Sayfadaki yazılar: {s, x, y(taban çizgisi, yukarıdan), w, h}
async function sayfaYazilari(pdf, no){
  const pj = await PDFJS(), s = await pdf.getPage(no), vp = s.getViewport({scale: 1}), ic = await s.getTextContent();
  const ogeler = [];
  for (const o of ic.items){
    if (!o.str || !o.str.trim()) continue;
    const t = pj.Util.transform(vp.transform, o.transform), h = Math.hypot(t[2], t[3]) || o.height || 10;
    ogeler.push({s: o.str, x: t[4], y: t[5], w: o.width || o.str.length * h * .5, h});
  }
  return {ogeler, W: vp.width, H: vp.height};
}

/* ---------- Yerleşim: yazıları satır ve hücrelere ayırma (PDF ve fotoğraftan yazı için ortak) ---------- */
export function satirlar(ogeler){
  const o2 = ogeler.filter(o => o.s.trim()).sort((a, b) => a.y - b.y || a.x - b.x), sat = [];
  for (const o of o2){
    const son = sat[sat.length - 1];
    if (son && Math.abs(son.y - o.y) < Math.max(2, Math.min(son.h, o.h) * .5)) son.o.push(o);
    else sat.push({y: o.y, h: o.h, o: [o]});
  }
  for (const L of sat){
    L.o.sort((a, b) => a.x - b.x); L.hucre = [];
    for (const o of L.o){
      const c = L.hucre[L.hucre.length - 1], bosluk = c ? o.x - c.x2 : 0;
      if (c && bosluk < Math.max(o.h * 1.2, 7)){ c.s += (bosluk > o.h * .12 && !c.s.endsWith(' ') && !o.s.startsWith(' ') ? ' ' : '') + o.s; c.x2 = Math.max(c.x2, o.x + o.w); }
      else L.hucre.push({x: o.x, x2: o.x + o.w, s: o.s});
    }
    L.hucre.forEach(c => c.s = c.s.replace(/\s+/g, ' ').trim());
    L.x = L.hucre[0].x; L.h = Math.max(...L.o.map(o => o.h)); L.metin = L.hucre.map(c => c.s).join('  ');
  }
  return sat;
}
// Satırları sütunlara yerleştirir (tablo). Sütun başları tüm hücrelerin sol kenarlarından kümelenir.
export function tabloyaCevir(sat){
  const xs = sat.flatMap(L => L.hucre.map(c => c.x)).sort((a, b) => a - b), bas = [];
  const tol = Math.max(6, (sat[0]?.h || 10) * .9);
  for (const x of xs){ const b = bas[bas.length - 1]; if (b && x - b.son < tol){ b.son = x; b.n++; b.t += x; } else bas.push({son: x, n: 1, t: x}); }
  const sutun = bas.filter(b => b.n >= Math.max(1, sat.length * .15) || bas.length < 12).map(b => b.t / b.n);
  if (!sutun.length) return sat.map(L => [L.metin]);
  return sat.map(L => {
    const r = new Array(sutun.length).fill('');
    for (const c of L.hucre){
      let i = 0; for (let k = 0; k < sutun.length; k++) if (sutun[k] <= c.x + tol) i = k;
      r[i] = r[i] ? r[i] + ' ' + c.s : c.s;
    }
    return r;
  });
}
// Sayı sayılanlar: 75 · 1.250,00 · 18.000 · 310,50. "35.160.1500" gibi poz numaraları yazı olarak kalır.
const sayiMi = s => { s = s.trim(); return /^-?\d+(,\d+)?$/.test(s) || /^-?\d{1,3}(\.\d{3})+,\d+$/.test(s) || /^-?\d{1,3}\.\d{3}$/.test(s); };
const sayiyaCevir = s => parseFloat(s.trim().replace(/\./g, '').replace(',', '.'));

/* ---------- Word (.docx) yazıcı ---------- */
// bloklar: {t:'p', s, kalin, boyut} | {t:'tablo', r:[[...]]} | {t:'resim', jpeg, w, h} | {t:'sayfa'}
export async function docxYap(bloklar){
  const {zipSync, strToU8} = await FFLATE(), medya = {}, iliski = [];
  let rn = 0;
  const run = (s, kalin, boyut) => `<w:r>${kalin || boyut ? `<w:rPr>${kalin ? '<w:b/>' : ''}${boyut ? `<w:sz w:val="${Math.round(boyut * 2)}"/>` : ''}</w:rPr>` : ''}<w:t xml:space="preserve">${xmlK(s)}</w:t></w:r>`;
  const govdeX = bloklar.map(b => {
    if (b.t === 'sayfa') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    if (b.t === 'resim'){
      rn++; const id = 'rIdR' + rn, cx = 5760000, cy = Math.round(cx * b.h / b.w);
      medya[`word/media/r${rn}.jpeg`] = b.jpeg; iliski.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/r${rn}.jpeg"/>`);
      return `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${rn}" name="Resim ${rn}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${rn}" name="r${rn}.jpeg"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    }
    if (b.t === 'tablo'){
      const n = Math.max(1, ...b.r.map(r => r.length)), gw = Math.floor(9638 / n), kenar = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('');
      return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${kenar}</w:tblBorders></w:tblPr><w:tblGrid>${'<w:gridCol w:w="' + gw + '"/>'.repeat(n)}</w:tblGrid>${b.r.map(r => `<w:tr>${Array.from({length: n}, (_, i) => `<w:tc><w:tcPr><w:tcW w:w="${gw}" w:type="dxa"/></w:tcPr><w:p>${r[i] ? run(r[i], false, 9) : ''}</w:p></w:tc>`).join('')}</w:tr>`).join('')}</w:tbl><w:p/>`;
    }
    return `<w:p>${b.s ? run(b.s, b.kalin, b.boyut) : ''}</w:p>`;
  }).join('');
  const belge = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${govdeX}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  return zipSync({
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/document.xml': strToU8(belge),
    'word/_rels/document.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${iliski.join('')}</Relationships>`),
    ...medya
  });
}
export const excelYap = (...a) => xlsxYap(...a);
// Excel dosyasını sayfa sayfa satırlara çevirir: [{ad, r: [[...]]}]
export async function excelOku(f){
  const X = await XLSX(), wb = X.read(new Uint8Array(await f.arrayBuffer()), {type: 'array', codepage: 65001});
  return wb.SheetNames.map(n => ({ad: n, r: X.utils.sheet_to_json(wb.Sheets[n], {header: 1, raw: true, defval: ''})}));
}
// dosyayı telefonda paylaş / kaydet (uygulamada paylaşım ekranı, tarayıcıda indirme)
export async function paylas(veri, ad, mime){
  if (window.EMNative && window.EMNative.call){
    let s = ''; for (let i = 0; i < veri.length; i += 32768) s += String.fromCharCode(...veri.subarray(i, i + 32768));
    return window.EMNative.call({action: 'shareFile', name: ad, mime, base64: btoa(s)});
  }
  const dosya = new File([veri], ad, {type: mime});
  try { if (navigator.canShare && navigator.canShare({files: [dosya]})){ await navigator.share({files: [dosya], title: ad}); return; } } catch(e){ if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(dosya); a.download = ad; document.body.appendChild(a); a.click(); a.remove();
}
async function xlsxYap(sayfalar){ // sayfalar: [{ad, r:[[...]]}]
  const X = await XLSX(), wb = X.utils.book_new();
  for (const s of sayfalar){
    const r = s.r.map(satir => satir.map(h => typeof h === 'string' && sayiMi(h) ? sayiyaCevir(h) : h));
    const ws = X.utils.aoa_to_sheet(r.length ? r : [['']]);
    const n = Math.max(1, ...r.map(x => x.length)); ws['!cols'] = Array.from({length: n}, (_, i) => ({wch: Math.min(60, Math.max(8, ...r.map(x => String(x[i] ?? '').length)))}));
    X.utils.book_append_sheet(wb, ws, s.ad.slice(0, 31).replace(/[\\/?*[\]:]/g, '-'));
  }
  return new Uint8Array(X.write(wb, {type: 'array', bookType: 'xlsx'}));
}

/* ---------- Fotoğraftan yazı (internetten dil dosyası; ilk seferde ~15 MB) ---------- */
let _ocr = null;
async function ocrIsci(durum){
  if (_ocr) return _ocr;
  const yerel = await ocrYerel();
  durum(yerel ? 'Yazı tanıma hazırlanıyor…' : 'Yazı tanıma hazırlanıyor (ilk seferde internet gerekir)…');
  const Ts = await TESSERACT();
  _ocr = await Ts.createWorker(['tur', 'eng'], 1, {...(yerel ? {workerPath: OCR_KOK + 'worker.min.js', corePath: OCR_KOK, langPath: OCR_KOK + 'lang', gzip: false, workerBlobURL: false} : {}), logger: m => { if (m.status === 'recognizing text') durum('Yazı okunuyor', m.progress); else if (/loading/.test(m.status)) durum(yerel ? 'Dil dosyası açılıyor' : 'Dil dosyası indiriliyor', m.progress); }});
  return _ocr;
}
export async function ocr(kaynak, durum){ // kaynak: canvas | Blob
  const w = await ocrIsci(durum), r = await w.recognize(kaynak, {}, {text: true, blocks: true});
  const kelimeler = [];
  for (const b of r.data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const k of l.words || [])
    if (k.confidence > 30) kelimeler.push({s: k.text, x: k.bbox.x0, y: k.bbox.y1, w: k.bbox.x1 - k.bbox.x0, h: k.bbox.y1 - k.bbox.y0});
  return {metin: r.data.text || '', ogeler: kelimeler};
}

/* ---------- Görüntüyü tuvale al ---------- */
async function resimTuval(dosya, enBuyuk = 2400){
  const url = URL.createObjectURL(dosya);
  try {
    const img = await new Promise((ok, red) => { const i = new Image(); i.onload = () => ok(i); i.onerror = red; i.src = url; });
    const k = Math.min(1, enBuyuk / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); return c;
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- Ekran ---------- */
export function kur(o){
  const {ekran, toast, perde, kacis, Reklam, yazdir, projeAc, geri, Paket, kilit} = o;

  const ARACLAR = [
    {id: 'pdf2docx', ik: 'W', ad: "PDF'ten Word'e", acik: 'Yazılar, tablolar, taranmış sayfalar', kabul: '.pdf'},
    {id: 'pdf2xlsx', ik: 'X', ad: "PDF'ten Excel'e", acik: 'Tablolar hücre hücre', kabul: '.pdf'},
    {id: 'pdf2jpg', ik: '🖼', ad: "PDF'ten resme", acik: 'Her sayfa bir resim', kabul: '.pdf'},
    {id: 'pdf2txt', ik: 'T', ad: "PDF'ten metne", acik: 'Düz yazı olarak', kabul: '.pdf'},
    {id: 'jpg2pdf', ik: '📄', ad: "Resimden PDF'e", acik: 'Fotoğrafları tek PDF yap', kabul: 'image/*', cok: true},
    {id: 'doc2pdf', ik: '📝', ad: "Word'den PDF'e", acik: 'Görüntüle, PDF kaydet, yazdır', kabul: '.docx'},
    {id: 'xls2pdf', ik: '📊', ad: "Excel'den PDF'e", acik: 'Görüntüle, PDF kaydet, yazdır', kabul: '.xlsx,.xls,.csv,.ods'},
    {id: 'dwg2pdf', ik: '📐', ad: "DWG / DXF'ten PDF'e", acik: 'Projeyi açar, PDF düğmesiyle kaydedilir', kabul: '.dwg,.dxf'},
    {id: 'birlestir', ik: '➕', ad: 'PDF birleştir', acik: 'Birden çok PDF tek dosya', kabul: '.pdf', cok: true},
    {id: 'bol', ik: '✂️', ad: 'PDF böl', acik: 'Sayfa seç ya da her sayfayı ayır', kabul: '.pdf'},
    {id: 'kucult', ik: '🗜', ad: 'PDF küçült', acik: 'WhatsApp ve e-posta için', kabul: '.pdf'},
    {id: 'imza', ik: '✍️', ad: 'PDF imzala', acik: 'Parmakla imza at, yerleştir', kabul: '.pdf'},
    {id: 'dondur', ik: '⟳', ad: 'PDF döndür', acik: 'Sayfaları 90° çevir', kabul: '.pdf'},
    {id: 'numara', ik: '#', ad: 'Sayfa numarası', acik: 'Her sayfanın altına', kabul: '.pdf'},
    {id: 'filigran', ik: '💧', ad: 'Filigran', acik: 'Firma adını sayfalara bas', kabul: '.pdf'},
    {id: 'ocr', ik: '🔍', ad: 'Fotoğraftan yazı', acik: 'Fotoğraf ya da taranmış PDF → yazı', kabul: 'image/*,.pdf', cok: true},
    {id: 'ocrTablo', ik: '▦', ad: "Fotoğraftan Excel'e", acik: 'Kâğıttaki tabloyu Excel yap', kabul: 'image/*', cok: true},
    {id: 'xls2csv', ik: '⇄', ad: 'Excel ↔ CSV', acik: 'İki yönlü çevirme', kabul: '.xlsx,.xls,.csv,.ods'},
    {id: 'gor', ik: '👁', ad: 'Dosya görüntüle', acik: 'PDF, Word, Excel, resim', kabul: '.pdf,.docx,.xlsx,.xls,.csv,image/*,.txt'},
    {id: 'yazdir', ik: '🖨', ad: 'Yazdır', acik: 'Herhangi bir dosyayı yazıcıya gönder', kabul: '.pdf,.docx,.xlsx,.xls,.csv,image/*,.txt'}
  ];

  function ekranAc(){
    ekran.innerHTML = `<div class="kart"><button class="geri">‹ Geri</button><h2>Dosya araçları</h2><p class="alt-baslik">Çevir, birleştir, imzala, yazdır. Dosyalar telefondan dışarı çıkmaz.</p>
      <div class="izgara">${ARACLAR.map(a => `<button class="secim" data-a="${a.id}"><span class="ik">${a.ik}</span><b>${a.ad}</b><span>${a.acik}</span></button>`).join('')}</div></div>`;
    ekran.querySelector('.geri').onclick = geri;
    ekran.querySelectorAll('[data-a]').forEach(b => b.onclick = () => sec(ARACLAR.find(a => a.id === b.dataset.a)));
  }
  function sec(a){
    if (Paket && !Paket.aktif && !['gor', 'yazdir', 'dwg2pdf'].includes(a.id)) return kilit(a.ad); // görüntüleme ve yazdırma ücretsiz
    const g = document.createElement('input'); g.type = 'file'; g.accept = a.kabul; g.multiple = !!a.cok;
    g.onchange = () => { const f = [...g.files]; if (f.length) calistir(a, f); }; g.click();
  }

  /* ilerleme perdesi */
  function isle(baslik, is){
    let kapat, iptal = false;
    perde(`<h2>${kacis(baslik)}</h2><p class="alt-baslik" id="dDurum">Hazırlanıyor…</p><div style="height:8px;background:var(--cizgi);border-radius:4px;overflow:hidden"><div id="dCubuk" style="height:100%;width:3%;background:var(--vurgu);transition:width .2s"></div></div>`, (p, k) => { kapat = k; p.onclick = null; });
    const durum = (t, oran) => { const d = document.getElementById('dDurum'), c = document.getElementById('dCubuk'); if (d) d.textContent = t + (oran != null ? ` %${Math.round(oran * 100)}` : ''); if (c && oran != null) c.style.width = Math.max(3, oran * 100) + '%'; };
    return is(durum).then(r => { kapat(); return r; }, e => { kapat(); console.error(e); toast(e && e.kullanici ? e.message : 'İşlem yapılamadı: dosya bozuk ya da desteklenmiyor'); throw e; });
  }
  const hata = m => Object.assign(new Error(m), {kullanici: true});

  /* sonuç perdesi */
  function sonuc({ad, veri, mime, yazdirHtml, ek = ''}){
    Reklam.islem();
    perde(`<h2>✅ Hazır</h2><p class="alt-baslik">${kacis(ad)} · ${boyutYaz(veri.length)}</p>${ek}
      <div class="yanyana"><button class="dugme" id="sKay">Paylaş / Kaydet</button>${yazdirHtml ? '<button class="dugme ikincil" id="sYaz">🖨 Yazdır</button>' : ''}<button class="dugme ikincil" id="sKap">Kapat</button></div>`, (p, kapat) => {
      p.querySelector('#sKay').onclick = () => kaydet(veri, ad, mime);
      if (yazdirHtml) p.querySelector('#sYaz').onclick = async () => { kapat(); await yazdirHazirla(await yazdirHtml(), ad); };
      p.querySelector('#sKap').onclick = kapat;
    });
  }
  async function kaydet(veri, ad, mime){
    if (window.EMNative && window.EMNative.call){
      let s = ''; for (let i = 0; i < veri.length; i += 32768) s += String.fromCharCode(...veri.subarray(i, i + 32768));
      try { await window.EMNative.call({action: 'shareFile', name: ad, mime, base64: btoa(s)}); return; } catch(e){ toast('Paylaşılamadı'); return; }
    }
    const dosya = new File([veri], ad, {type: mime});
    try { if (navigator.canShare && navigator.canShare({files: [dosya]})){ await navigator.share({files: [dosya], title: ad}); return; } } catch(e){ if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(dosya); a.download = ad; document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- yazdırma: her türü #belge içine koyup telefonun yazdırma ekranını açar ---------- */
  async function yazdirHazirla(html, ad){
    const b = document.getElementById('belge'); b.innerHTML = `<div class="dosyaBaski" translate="no">${html}</div>`;
    await Promise.all([...b.querySelectorAll('img')].map(i => i.complete ? 0 : new Promise(ok => { i.onload = i.onerror = ok; })));
    setTimeout(() => yazdir(govde(ad)), 60);
  }
  async function pdfBaskiHtml(veri, durum = () => {}){
    const pdf = await pdfAc(veri), N = pdf.numPages, parca = [];
    for (let i = 1; i <= N; i++){ durum(`Sayfa ${i}/${N} hazırlanıyor`, i / N); const c = await sayfaResmi(pdf, i, 1.6); parca.push(`<img class="sayfa" src="${c.toDataURL('image/jpeg', .9)}">`); }
    return parca.join('');
  }
  // Dışarıdan gelen belgeden üretilen HTML uygulamaya konmadan temizlenir (mammoth/SheetJS içeriği temizlemez):
  // yalnız izinli etiket ve öznitelikler kalır; betik, olay öznitelikleri, javascript: bağlantıları, iframe/form vb. atılır.
  const IZINLI = new Set(['P','BR','B','STRONG','I','EM','U','S','SUB','SUP','H1','H2','H3','H4','H5','H6','UL','OL','LI','TABLE','THEAD','TBODY','TFOOT','TR','TD','TH','CAPTION','COLGROUP','COL','SPAN','DIV','IMG','A','BLOCKQUOTE','PRE','CODE','HR']);
  const OZNITELIK = new Set(['colspan','rowspan','alt','title','href','src','id']);
  function htmlTemizle(html){
    const d = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html');
    const gez = el => { for (const c of [...el.children]){
      if (!IZINLI.has(c.tagName)){ if (['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','FORM','INPUT','BUTTON','TEXTAREA','SELECT','LINK','META','BASE','SVG','MATH','TEMPLATE','NOSCRIPT','FRAME','FRAMESET','AUDIO','VIDEO','SOURCE'].includes(c.tagName)) { c.remove(); continue; } gez(c); c.replaceWith(...c.childNodes); continue; }
      for (const a of [...c.attributes]){ const n = a.name.toLowerCase(), v = a.value.trim();
        if (!OZNITELIK.has(n)) c.removeAttribute(a.name);
        else if (n === 'href' && !/^(https?:|mailto:|#)/i.test(v)) c.removeAttribute(a.name);
        else if (n === 'src' && !/^data:image\/(png|jpe?g|gif|webp|bmp);base64,/i.test(v)) c.removeAttribute(a.name); }
      if (c.tagName === 'A'){ c.setAttribute('rel', 'noopener noreferrer'); c.setAttribute('target', '_blank'); }
      gez(c); } };
    gez(d.body); return d.body.innerHTML;
  }
  async function dosyaHtml(f, durum){
    const u = uzanti(f.name), veri = await blobBayt(f);
    if (u === 'pdf') return pdfBaskiHtml(veri, durum);
    if (u === 'docx'){ const m = await MAMMOTH(); return htmlTemizle((await m.convertToHtml({arrayBuffer: veri.buffer})).value); }
    if (['xlsx', 'xls', 'csv', 'ods'].includes(u)){ const X = await XLSX(), wb = X.read(veri, {type: 'array'}); return wb.SheetNames.map(n => `<h3>${kacis(n)}</h3>` + htmlTemizle(X.utils.sheet_to_html(wb.Sheets[n], {header: '', footer: ''}).replace(/<\/?(html|head|body|meta)[^>]*>/gi, ''))).join('<div style="page-break-after:always"></div>'); }
    if (u === 'txt') return `<pre style="white-space:pre-wrap;font:11pt/1.4 monospace">${kacis(new TextDecoder().decode(veri))}</pre>`;
    if (f.type.startsWith('image/')){ const c = await resimTuval(f); return `<img class="sayfa" src="${c.toDataURL('image/jpeg', .92)}">`; }
    throw hata('Bu dosya türü desteklenmiyor');
  }
  function goruntule(html, ad, ekDugme = ''){
    Reklam.islem();
    const k = document.createElement('div'); k.id = 'dosyaGor';
    k.innerHTML = `<style>#dosyaGor{position:fixed;inset:0;z-index:30;background:var(--bg);display:flex;flex-direction:column}#dosyaGor .ust{display:flex;gap:8px;align-items:center;padding:calc(env(safe-area-inset-top) + 8px) 12px 8px;background:var(--kart);border-bottom:1px solid var(--cizgi)}#dosyaGor .ust b{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#dosyaGor .ic{flex:1;overflow:auto;padding:12px;-webkit-overflow-scrolling:touch}#dosyaGor .ic img.sayfa{display:block;width:100%;margin:0 0 10px;box-shadow:0 1px 6px #0002;background:#fff}#dosyaGor .ic table{border-collapse:collapse;background:#fff;font-size:13px}#dosyaGor .ic td,#dosyaGor .ic th{border:1px solid #ddd;padding:4px 6px;white-space:nowrap}#dosyaGor .belgeIc{background:#fff;padding:16px;border-radius:10px;overflow:auto}</style>
      <div class="ust"><button class="dugme ikincil" id="gKap" style="flex:0">‹</button><b translate="no">${kacis(ad)}</b>${ekDugme}<button class="dugme ikincil" id="gYaz" style="flex:0">🖨</button></div><div class="ic"><div class="belgeIc" translate="no">${html}</div></div>`;
    document.body.appendChild(k);
    const kapat = () => { k.remove(); window.__dosyaGorKapat = null; };
    window.__dosyaGorKapat = kapat;
    k.querySelector('#gKap').onclick = kapat;
    k.querySelector('#gYaz').onclick = () => yazdirHazirla(html, ad);
    return k;
  }

  /* ---------- PDF yardımcıları ---------- */
  async function sayfaSecimi(N, metin){
    return new Promise(ok => perde(`<h2>${kacis(metin)}</h2><p class="alt-baslik">Toplam ${N} sayfa. Örnek: 1-3, 5, 8-10</p><input id="sSec" value="1-${N}" inputmode="numeric">
      <div class="yanyana"><button class="dugme" id="sTam">Tamam</button><button class="dugme ikincil" id="sVaz">Vazgeç</button></div>`, (p, kapat) => {
      p.querySelector('#sTam').onclick = () => { const s = aralik(p.querySelector('#sSec').value, N); kapat(); ok(s.length ? s : null); };
      p.querySelector('#sVaz').onclick = () => { kapat(); ok(null); };
    }));
  }
  const aralik = (t, N) => { const s = new Set(); for (const p of t.split(/[,;\s]+/)){ const m = p.match(/^(\d+)(?:-(\d+))?$/); if (!m) continue; let a = +m[1], b = +(m[2] || m[1]); if (a > b) [a, b] = [b, a]; for (let i = Math.max(1, a); i <= Math.min(N, b); i++) s.add(i); } return [...s].sort((a, b) => a - b); };
  // Türkçe harfli yazıyı resim olarak basmak için (PDF'in hazır yazı tipleri ğ, ş, ı içermez)
  function yaziResmi(metin, renk = 'rgba(200,70,0,.22)', boy = 120){
    const c = document.createElement('canvas'), x = c.getContext('2d'); x.font = `800 ${boy}px system-ui, sans-serif`;
    const w = Math.ceil(x.measureText(metin).width) + 40; c.width = w; c.height = boy * 1.4;
    x.font = `800 ${boy}px system-ui, sans-serif`; x.fillStyle = renk; x.textBaseline = 'middle'; x.fillText(metin, 20, c.height / 2); return c;
  }

  /* ---------- İmza ---------- */
  function imzaCiz(){
    return new Promise(ok => perde(`<h2>İmzanı at</h2><p class="alt-baslik">Parmağınla kutunun içine imzala.</p>
      <canvas id="iTuval" width="900" height="360" style="width:100%;aspect-ratio:900/360;background:#fff;border:1px dashed var(--cizgi);border-radius:12px;touch-action:none"></canvas>
      <div class="yanyana"><button class="dugme" id="iTam">Tamam</button><button class="dugme ikincil" id="iSil">Temizle</button><button class="dugme ikincil" id="iVaz">Vazgeç</button></div>`, (p, kapat) => {
      const c = p.querySelector('#iTuval'), x = c.getContext('2d'); let ciziyor = false, bos = true;
      x.lineWidth = 6; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#0b2a6b';
      const yer = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
      c.onpointerdown = e => { ciziyor = true; bos = false; c.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo(...yer(e)); };
      c.onpointermove = e => { if (!ciziyor) return; x.lineTo(...yer(e)); x.stroke(); };
      c.onpointerup = c.onpointercancel = () => ciziyor = false;
      p.querySelector('#iSil').onclick = () => { x.clearRect(0, 0, c.width, c.height); bos = true; };
      p.querySelector('#iVaz').onclick = () => { kapat(); ok(null); };
      p.querySelector('#iTam').onclick = () => { if (bos) return toast('Önce imza at'); kapat(); ok(c); };
    }));
  }
  function imzaYeri(sayfaTuval, imza){
    return new Promise(ok => perde(`<h2>İmzanın yerine dokun</h2><p class="alt-baslik">Dokunduğun yere imza konur. Boyutu aşağıdan ayarla.</p>
      <div style="position:relative"><img id="yS" src="${sayfaTuval.toDataURL('image/jpeg', .8)}" style="width:100%;display:block;border:1px solid var(--cizgi)"><img id="yI" src="${imza.toDataURL()}" style="position:absolute;display:none;pointer-events:none"></div>
      <label>İmza boyutu</label><input id="yB" type="range" min="10" max="60" value="28">
      <div class="yanyana"><button class="dugme" id="yTam">İmzala</button><button class="dugme ikincil" id="yVaz">Vazgeç</button></div>`, (p, kapat) => {
      const s = p.querySelector('#yS'), im = p.querySelector('#yI'), bo = p.querySelector('#yB'); let yerX = null, yerY = null;
      const goster = () => { if (yerX == null) return; const w = s.clientWidth * bo.value / 100; im.style.width = w + 'px'; im.style.left = (yerX * s.clientWidth - w / 2) + 'px'; im.style.top = (yerY * s.clientHeight - w * imza.height / imza.width / 2) + 'px'; im.style.display = 'block'; };
      s.onclick = e => { const r = s.getBoundingClientRect(); yerX = (e.clientX - r.left) / r.width; yerY = (e.clientY - r.top) / r.height; goster(); };
      bo.oninput = goster;
      p.querySelector('#yVaz').onclick = () => { kapat(); ok(null); };
      p.querySelector('#yTam').onclick = () => { if (yerX == null) return toast('Önce sayfada yer seç'); kapat(); ok({x: yerX, y: yerY, oran: bo.value / 100}); };
    }));
  }

  /* ---------- araçlar ---------- */
  async function calistir(a, dosyalar){
    const f = dosyalar[0], ad = govde(f.name);
    try {
      switch (a.id){
        case 'pdf2docx': {
          const veri = await isle("Word'e çevriliyor", async durum => {
            const pdf = await pdfAc(await blobBayt(f)), N = pdf.numPages, bloklar = [];
            for (let i = 1; i <= N; i++){
              durum(`Sayfa ${i}/${N}`, (i - 1) / N);
              const {ogeler} = await sayfaYazilari(pdf, i); let og = ogeler;
              if (og.length < 5){ // taranmış sayfa: önce yazıya çevirmeyi dene, olmazsa resim olarak koy
                const c = await sayfaResmi(pdf, i, 2);
                try { og = (await ocr(c, t => durum(`Sayfa ${i}/${N}: ${t}`))).ogeler.map(o => ({...o, x: o.x / 2, y: o.y / 2, w: o.w / 2, h: o.h / 2})); } catch(e){ og = []; }
                if (og.length < 5){ bloklar.push({t: 'resim', jpeg: await tuvalJpeg(c, .85), w: c.width, h: c.height}); if (i < N) bloklar.push({t: 'sayfa'}); continue; }
              }
              bloklar.push(...wordBloklari(satirlar(og))); if (i < N) bloklar.push({t: 'sayfa'});
            }
            durum('Dosya yazılıyor', 1); return docxYap(bloklar);
          });
          return sonuc({ad: ad + '.docx', veri, mime: MIME.docx});
        }
        case 'pdf2xlsx': {
          const veri = await isle("Excel'e çevriliyor", async durum => {
            const pdf = await pdfAc(await blobBayt(f)), N = pdf.numPages, sayfalar = [];
            for (let i = 1; i <= N; i++){
              durum(`Sayfa ${i}/${N}`, (i - 1) / N);
              let {ogeler} = await sayfaYazilari(pdf, i);
              if (ogeler.length < 5){ try { const c = await sayfaResmi(pdf, i, 2); ogeler = (await ocr(c, t => durum(`Sayfa ${i}/${N}: ${t}`))).ogeler; } catch(e){} }
              sayfalar.push({ad: 'Sayfa ' + i, r: tabloyaCevir(satirlar(ogeler))});
            }
            return xlsxYap(sayfalar);
          });
          return sonuc({ad: ad + '.xlsx', veri, mime: MIME.xlsx});
        }
        case 'pdf2txt': {
          const veri = await isle('Metne çevriliyor', async durum => {
            const pdf = await pdfAc(await blobBayt(f)), N = pdf.numPages, parca = [];
            for (let i = 1; i <= N; i++){ durum(`Sayfa ${i}/${N}`, i / N); parca.push(satirlar((await sayfaYazilari(pdf, i)).ogeler).map(L => L.metin).join('\n')); }
            return new TextEncoder().encode(parca.join('\n\n— — —\n\n'));
          });
          return sonuc({ad: ad + '.txt', veri, mime: MIME.txt});
        }
        case 'pdf2jpg': {
          const r = await isle('Resimlere çevriliyor', async durum => {
            const pdf = await pdfAc(await blobBayt(f)), N = pdf.numPages, res = {};
            for (let i = 1; i <= N; i++){ durum(`Sayfa ${i}/${N}`, i / N); res[`${ad}-${String(i).padStart(2, '0')}.jpg`] = await tuvalJpeg(await sayfaResmi(pdf, i, 2), .9); }
            if (N === 1) return {ad: Object.keys(res)[0], veri: Object.values(res)[0], mime: MIME.jpg};
            const {zipSync} = await FFLATE(); return {ad: ad + '-resimler.zip', veri: zipSync(res, {level: 0}), mime: MIME.zip};
          });
          return sonuc(r);
        }
        case 'jpg2pdf': {
          const veri = await isle("PDF'e çevriliyor", async durum => {
            const sayfalar = [];
            for (let i = 0; i < dosyalar.length; i++){ durum(`Resim ${i + 1}/${dosyalar.length}`, (i + 1) / dosyalar.length); const c = await resimTuval(dosyalar[i]); sayfalar.push({jpeg: await tuvalJpeg(c, .88), w: c.width, h: c.height}); }
            return T.pdfYap(sayfalar);
          });
          return sonuc({ad: ad + '.pdf', veri, mime: MIME.pdf, yazdirHtml: () => pdfBaskiHtml(veri)});
        }
        case 'doc2pdf': case 'xls2pdf': case 'gor': {
          const html = await isle('Dosya açılıyor', durum => dosyaHtml(f, durum));
          goruntule(html, f.name, a.id === 'gor' ? '' : '<button class="dugme" id="gPdf" style="flex:0;white-space:nowrap">PDF kaydet</button>');
          const pd = document.getElementById('gPdf');
          if (pd) pd.onclick = () => { toast('Yazdırma ekranında "PDF olarak kaydet"i seç'); yazdirHazirla(html, f.name); };
          return;
        }
        case 'yazdir': {
          const html = await isle('Yazdırmaya hazırlanıyor', durum => dosyaHtml(f, durum));
          Reklam.islem(); return yazdirHazirla(html, f.name);
        }
        case 'dwg2pdf': toast('Proje açılıyor; üstteki PDF düğmesiyle kaydedebilirsin'); return projeAc(f);
        case 'birlestir': {
          if (dosyalar.length < 2) return toast('En az iki PDF seç');
          const veri = await isle('PDF birleştiriliyor', async durum => {
            const {PDFDocument} = await PDFLIB(), yeni = await PDFDocument.create();
            for (let i = 0; i < dosyalar.length; i++){ durum(`${i + 1}/${dosyalar.length}: ${dosyalar[i].name}`, (i + 1) / dosyalar.length); const d = await PDFDocument.load(await blobBayt(dosyalar[i]), {ignoreEncryption: true}); (await yeni.copyPages(d, d.getPageIndices())).forEach(s => yeni.addPage(s)); }
            return yeni.save();
          });
          return sonuc({ad: ad + '-birlesik.pdf', veri, mime: MIME.pdf, yazdirHtml: () => pdfBaskiHtml(veri)});
        }
        case 'bol': {
          const {PDFDocument} = await PDFLIB(), kaynak = await PDFDocument.load(await blobBayt(f), {ignoreEncryption: true}), N = kaynak.getPageCount();
          const secim = await new Promise(ok => perde(`<h2>PDF böl</h2><p class="alt-baslik">${N} sayfa</p><div class="yanyana" style="flex-direction:column"><button class="dugme" data-m="sec">Seçtiğim sayfaları ayır</button><button class="dugme ikincil" data-m="hepsi">Her sayfayı ayrı dosya yap</button></div>`, (p, kapat) => p.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { kapat(); ok(b.dataset.m); })));
          if (secim === 'hepsi'){
            const veri = await isle('Sayfalar ayrılıyor', async durum => {
              const res = {}; for (let i = 0; i < N; i++){ durum(`Sayfa ${i + 1}/${N}`, (i + 1) / N); const y = await PDFDocument.create(); y.addPage((await y.copyPages(kaynak, [i]))[0]); res[`${ad}-${String(i + 1).padStart(2, '0')}.pdf`] = await y.save(); }
              const {zipSync} = await FFLATE(); return zipSync(res, {level: 0});
            });
            return sonuc({ad: ad + '-sayfalar.zip', veri, mime: MIME.zip});
          }
          const s = await sayfaSecimi(N, 'Hangi sayfalar?'); if (!s) return;
          const veri = await isle('Sayfalar ayrılıyor', async () => { const y = await PDFDocument.create(); (await y.copyPages(kaynak, s.map(i => i - 1))).forEach(p => y.addPage(p)); return y.save(); });
          return sonuc({ad: `${ad}-s${s[0]}-${s[s.length - 1]}.pdf`, veri, mime: MIME.pdf, yazdirHtml: () => pdfBaskiHtml(veri)});
        }
        case 'kucult': {
          const ilk = await blobBayt(f);
          const veri = await isle('PDF küçültülüyor', async durum => {
            const pdf = await pdfAc(ilk), N = pdf.numPages, sayfalar = [];
            for (let i = 1; i <= N; i++){ durum(`Sayfa ${i}/${N}`, i / N); const c = await sayfaResmi(pdf, i, 1.5); sayfalar.push({jpeg: await tuvalJpeg(c, .6), w: c.width, h: c.height}); }
            return T.pdfYap(sayfalar);
          });
          if (veri.length >= ilk.length) return toast('Bu PDF zaten küçük; daha fazla küçülmedi');
          return sonuc({ad: ad + '-kucuk.pdf', veri, mime: MIME.pdf, ek: `<p class="not">${boyutYaz(ilk.length)} → ${boyutYaz(veri.length)} (%${Math.round(100 - veri.length / ilk.length * 100)} küçüldü). Sayfalar resme çevrildiği için yazılar seçilemez.</p>`, yazdirHtml: () => pdfBaskiHtml(veri)});
        }
        case 'imza': {
          const ilk = await blobBayt(f), pdf = await pdfAc(ilk), N = pdf.numPages;
          let no = N; if (N > 1){ const s = await sayfaSecimi(N, 'İmza hangi sayfaya?'); if (!s) return; no = s[0]; }
          const imza = await imzaCiz(); if (!imza) return;
          const yer = await imzaYeri(await sayfaResmi(pdf, no, 1.2), imza); if (!yer) return;
          const veri = await isle('İmzalanıyor', async () => {
            const {PDFDocument} = await PDFLIB(), d = await PDFDocument.load(ilk, {ignoreEncryption: true}), s = d.getPage(no - 1), {width: W, height: H} = s.getSize();
            const png = await d.embedPng(await tuvalPng(imza)), w = W * yer.oran, h = w * imza.height / imza.width;
            const rot = s.getRotation().angle % 360; if (rot) throw hata('Döndürülmüş sayfaya imza konamıyor; önce düz bir kopya kullan');
            s.drawImage(png, {x: yer.x * W - w / 2, y: H - yer.y * H - h / 2, width: w, height: h}); return d.save();
          });
          return sonuc({ad: ad + '-imzali.pdf', veri, mime: MIME.pdf, yazdirHtml: () => pdfBaskiHtml(veri)});
        }
        case 'dondur': {
          const veri = await isle('Döndürülüyor', async () => { const {PDFDocument, degrees} = await PDFLIB(), d = await PDFDocument.load(await blobBayt(f), {ignoreEncryption: true}); d.getPages().forEach(s => s.setRotation(degrees((s.getRotation().angle + 90) % 360))); return d.save(); });
          return sonuc({ad: ad + '-donmus.pdf', veri, mime: MIME.pdf, yazdirHtml: () => pdfBaskiHtml(veri)});
        }
        case 'numara': {
          const veri = await isle('Numaralar ekleniyor', async () => {
            const {PDFDocument, StandardFonts, rgb} = await PDFLIB(), d = await PDFDocument.load(await blobBayt(f), {ignoreEncryption: true}), yt = await d.embedFont(StandardFonts.Helvetica), S = d.getPages();
            S.forEach((s, i) => { const {width: W} = s.getSize(), t = `${i + 1} / ${S.length}`, w = yt.widthOfTextAtSize(t, 10); s.drawText(t, {x: W / 2 - w / 2, y: 18, size: 10, font: yt, color: rgb(.35, .35, .35)}); });
            return d.save();
          });
          return sonuc({ad: ad + '-numarali.pdf', veri, mime: MIME.pdf, yazdirHtml: () => pdfBaskiHtml(veri)});
        }
        case 'filigran': {
          const firma = (o.depo.al('firma', {}).ad || 'SantiyeX').trim();
          const metin = await new Promise(ok => perde(`<h2>Filigran</h2><label>Sayfalara basılacak yazı</label><input id="fY" value="${kacis(firma)}"><div class="yanyana"><button class="dugme" id="fT">Bas</button><button class="dugme ikincil" id="fV">Vazgeç</button></div>`, (p, kapat) => { p.querySelector('#fT').onclick = () => { const v = p.querySelector('#fY').value.trim(); kapat(); ok(v || null); }; p.querySelector('#fV').onclick = () => { kapat(); ok(null); }; }));
          if (!metin) return;
          const veri = await isle('Filigran basılıyor', async () => {
            const {PDFDocument, degrees} = await PDFLIB(), d = await PDFDocument.load(await blobBayt(f), {ignoreEncryption: true}), c = yaziResmi(metin), png = await d.embedPng(await tuvalPng(c));
            for (const s of d.getPages()){ const {width: W, height: H} = s.getSize(), w = Math.min(W, H) * .9, h = w * c.height / c.width, a = 35 * Math.PI / 180;
              s.drawImage(png, {x: W / 2 - (w / 2) * Math.cos(a) + (h / 2) * Math.sin(a), y: H / 2 - (w / 2) * Math.sin(a) - (h / 2) * Math.cos(a), width: w, height: h, rotate: degrees(35)}); }
            return d.save();
          });
          return sonuc({ad: ad + '-filigranli.pdf', veri, mime: MIME.pdf, yazdirHtml: () => pdfBaskiHtml(veri)});
        }
        case 'ocr': case 'ocrTablo': {
          const sonuclar = await isle('Yazı çıkarılıyor', async durum => {
            const tuvaller = [];
            for (const d of dosyalar){
              if (uzanti(d.name) === 'pdf'){ const pdf = await pdfAc(await blobBayt(d)); for (let i = 1; i <= pdf.numPages; i++) tuvaller.push(await sayfaResmi(pdf, i, 2)); }
              else tuvaller.push(await resimTuval(d, 2600));
            }
            const r = []; for (let i = 0; i < tuvaller.length; i++) r.push(await ocr(tuvaller[i], (t, x) => durum(`${i + 1}/${tuvaller.length}: ${t}`, x)));
            return r;
          }).catch(e => { if (!e.kullanici) toast('Yazı tanıma için ilk seferde internet gerekir'); throw e; });
          if (a.id === 'ocrTablo'){ const veri = await xlsxYap(sonuclar.map((s, i) => ({ad: 'Sayfa ' + (i + 1), r: tabloyaCevir(satirlar(s.ogeler))}))); return sonuc({ad: ad + '.xlsx', veri, mime: MIME.xlsx}); }
          const metin = sonuclar.map(s => s.metin.trim()).join('\n\n');
          Reklam.islem();
          return perde(`<h2>Çıkan yazı</h2><p class="alt-baslik">Düzeltebilirsin. Hatalar olabilir; önemli yerleri kontrol et.</p><textarea id="oM" translate="no" style="width:100%;min-height:40vh;font:14px/1.4 system-ui">${kacis(metin)}</textarea>
            <div class="yanyana"><button class="dugme" id="oK">Kopyala</button><button class="dugme ikincil" id="oW">Word</button><button class="dugme ikincil" id="oT">Metin</button><button class="dugme ikincil" id="oY">🖨</button></div>`, p => {
            const m = () => p.querySelector('#oM').value;
            p.querySelector('#oK').onclick = async () => { try { await navigator.clipboard.writeText(m()); toast('Kopyalandı'); } catch(e){ p.querySelector('#oM').select(); document.execCommand('copy'); toast('Kopyalandı'); } };
            p.querySelector('#oW').onclick = async () => kaydet(await docxYap(m().split('\n').map(s => ({t: 'p', s}))), ad + '.docx', MIME.docx);
            p.querySelector('#oT').onclick = () => kaydet(new TextEncoder().encode(m()), ad + '.txt', MIME.txt);
            p.querySelector('#oY').onclick = () => yazdirHazirla(`<pre style="white-space:pre-wrap;font:11pt/1.45 system-ui">${kacis(m())}</pre>`, ad);
          });
        }
        case 'xls2csv': {
          const X = await XLSX(), u = uzanti(f.name), wb = X.read(await blobBayt(f), {type: u === 'csv' ? 'array' : 'array', codepage: 65001});
          if (u === 'csv'){ const veri = new Uint8Array(X.write(wb, {type: 'array', bookType: 'xlsx'})); return sonuc({ad: ad + '.xlsx', veri, mime: MIME.xlsx}); }
          const csv = '﻿' + X.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]], {FS: ';'});
          return sonuc({ad: ad + '.csv', veri: new TextEncoder().encode(csv), mime: MIME.csv, ek: wb.SheetNames.length > 1 ? '<p class="not">Yalnız ilk sayfa çevrildi.</p>' : ''});
        }
      }
    } catch(e){ if (e && e.kullanici === undefined) console.error(e); }
  }

  // PDF satırlarından Word blokları: tablo bölgeleri tabloya, diğerleri paragraflara
  function wordBloklari(sat){
    if (!sat.length) return [];
    const boylar = sat.map(L => L.h).sort((a, b) => a - b), orta = boylar[Math.floor(boylar.length / 2)] || 10, b = [];
    let i = 0;
    while (i < sat.length){
      let j = i; while (j < sat.length && sat[j].hucre.length >= 3) j++;
      if (j - i >= 3){ b.push({t: 'tablo', r: tabloyaCevir(sat.slice(i, j))}); i = j; continue; }
      const L = sat[i], onceki = sat[i - 1], buyuk = L.h > orta * 1.25;
      const birlestir = onceki && b.length && b[b.length - 1].t === 'p' && !buyuk && !b[b.length - 1].kalin && L.y - onceki.y < L.h * 1.7 && Math.abs(L.x - onceki.x) < L.h * 2 && !/[.:;!?]$/.test(b[b.length - 1].s);
      if (birlestir) b[b.length - 1].s += ' ' + L.metin;
      else b.push({t: 'p', s: L.metin, kalin: buyuk, boyut: buyuk ? Math.min(20, Math.round(L.h)) : null});
      i++;
    }
    return b;
  }

  // Başka bir bölümden (ör. Tarama) elde hazır dosyayla aracı doğrudan çalıştırır: dosyayı yeniden seçmek gerekmez.
  function dosyaIle(aracId, dosya){ const arac = ARACLAR.find(x => x.id === aracId); if (!arac || !dosya) return;
    if (Paket && !Paket.aktif && !['gor', 'yazdir', 'dwg2pdf'].includes(arac.id)) return kilit(arac.ad);
    return calistir(arac, [dosya]); }
  return {ekranAc, dosyaIle, geri: () => { if (window.__dosyaGorKapat){ window.__dosyaGorKapat(); return true; } return false; }};
}
