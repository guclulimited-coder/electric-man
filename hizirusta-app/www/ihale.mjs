// SantiyeX — İhale çalışması: ihale inceleme ve hazır keşif maliyetlendirme (3 Aralık 2026, ilk sürüm).
// Bu sürüm: dosya dökümü, bütün sayfaların okunması (sayfa sayfa durum), hazır keşif cetvelinden kalemler, firma fiyatlarıyla maliyet, Excel çıktısı.
// Bu sürümde YOK: çizimden metraj (çizimler listelenir, "incelenmedi" diye işaretlenir) ve keşifteki miktarın çizime göre denetimi.
// Her adım telefonda kaydedilir: uygulama kapanırsa iş kaybolmaz, okunan sayfalar yeniden okunmaz.
import {hesapla, kesifTablo, kesifMetin, mahalTablo, fiyatTablo, birimNorm, sayiOku} from './ihale-hesap.mjs';

const VT_AD = 'santiyex-ihale';
let _vt = null;
export function vtHazir(){
  return _vt || (_vt = new Promise((ok, red) => {
    const r = indexedDB.open(VT_AD, 1);
    r.onupgradeneeded = () => { const d = r.result;
      d.createObjectStore('is', {keyPath: 'id'});
      d.createObjectStore('dosya', {keyPath: 'id'}).createIndex('is', 'isId');
      d.createObjectStore('sayfa', {keyPath: ['dosyaId', 'no']}).createIndex('dosya', 'dosyaId'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => { _vt = null; red(r.error); };
  }));
}
const tx = async (depolar, kip, is) => { const d = await vtHazir(); return new Promise((ok, red) => { const t = d.transaction(depolar, kip); let s; t.oncomplete = () => ok(s); t.onerror = t.onabort = () => red(t.error); s = is(t); }); };
const istek = r => new Promise((ok, red) => { r.onsuccess = () => ok(r.result); r.onerror = () => red(r.error); });
const VT = {
  koy: (depo, v) => tx([depo], 'readwrite', t => { t.objectStore(depo).put(v); }),
  al: async (depo, k) => { const d = await vtHazir(); return istek(d.transaction([depo]).objectStore(depo).get(k)); },
  hepsi: async depo => { const d = await vtHazir(); return istek(d.transaction([depo]).objectStore(depo).getAll()); },
  dizin: async (depo, dizin, k) => { const d = await vtHazir(); return istek(d.transaction([depo]).objectStore(depo).index(dizin).getAll(k)); },
  // sayfa listesi metinsiz (yalnız durum) okunur: büyük belgede bellek dolmasın
  sayfaDurum: async dosyaId => { const d = await vtHazir(); return new Promise((ok, red) => { const L = [], c = d.transaction(['sayfa']).objectStore('sayfa').index('dosya').openCursor(IDBKeyRange.only(dosyaId));
    c.onsuccess = () => { const x = c.result; if (!x) return ok(L); L.push({no: x.value.no, durum: x.value.durum, uz: (x.value.metin || '').length}); x.continue(); }; c.onerror = () => red(c.error); }); },
  isSil: async id => { const D = await VT.dizin('dosya', 'is', id); const d = await vtHazir();
    return new Promise((ok, red) => { const t = d.transaction(['is', 'dosya', 'sayfa'], 'readwrite'); t.oncomplete = ok; t.onerror = () => red(t.error);
      t.objectStore('is').delete(id); for (const x of D){ t.objectStore('dosya').delete(x.id); const c = t.objectStore('sayfa').index('dosya').openKeyCursor(IDBKeyRange.only(x.id)); c.onsuccess = () => { const k = c.result; if (k){ t.objectStore('sayfa').delete(k.primaryKey); k.continue(); } }; } }); }
};

const uzanti = ad => (String(ad).match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();
/** Dosya türü: okuyucu ve kullanıcıya gösterilecek ad. */
export function turBul(ad){
  const u = uzanti(ad);
  if (u === 'pdf') return {tur: 'pdf', ad: 'PDF'};
  if (u === 'docx') return {tur: 'word', ad: 'Word'};
  if (['xlsx', 'xls', 'ods', 'csv'].includes(u)) return {tur: 'excel', ad: 'Excel'};
  if (u === 'rtf') return {tur: 'rtf', ad: 'RTF'};
  if (u === 'txt') return {tur: 'yazi', ad: 'Yazı'};
  if (['jpg', 'jpeg', 'png', 'tif', 'tiff', 'bmp', 'webp'].includes(u)) return {tur: 'resim', ad: 'Resim'};
  if (['dwg', 'dxf'].includes(u)) return {tur: 'cizim', ad: 'Çizim'};
  if (['zip', 'rar'].includes(u)) return {tur: 'arsiv', ad: 'Arşiv'};
  return {tur: 'diger', ad: u ? u.toUpperCase() : 'Bilinmeyen'};
}
const kimlik = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const KISA = 20; // bu kadar karakterden az yazı çıkan PDF sayfası "taranmış" sayılır
const BOYUT = b => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';

export function kur({ekran, toast, perde, kacis, depo, Paket, kilit, geri, teklifeAktar, yazdir, SUNUCU}){
  const tl = n => (n == null ? '—' : Number(n).toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' ₺');
  const sayi = n => Number(n).toLocaleString('tr-TR', {maximumFractionDigits: 3});
  let calisan = null; // o an okunan işin kimliği (aynı iş iki kez başlamasın)

  /* ---------- dosya alma ---------- */
  async function dosyaEkle(is, dosyalar, durum){
    const A = await import('./arsiv.mjs'); let eklenen = 0;
    const kaydet = async (ad, yol, blob) => { const t = turBul(ad);
      await VT.koy('dosya', {id: kimlik(), isId: is.id, ad, yol: yol || ad, tur: t.tur, turAd: t.ad, boyut: blob.size, blob, zaman: Date.now(),
        durum: t.tur === 'cizim' ? 'cizim' : t.tur === 'diger' ? 'desteklenmiyor' : 'bekliyor', sayfa: 0, okunan: 0, taranmis: 0, hata: ''}); eklenen++; };
    for (const f of dosyalar){
      // Excel ve Word dosyaları da içten sıkıştırılmış klasördür; arşiv sanılıp açılmamalı
      if (!/\.(xlsx|xlsm|xls|docx|ods|odt|pptx)$/i.test(f.name) && await A.arsivMi(f)){
        try { await A.ac(f, async ({ad, yol, veri}) => { if (/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db)/i.test(yol)) return;
          const ic = new File([veri], ad); if (/\.(zip|rar)$/i.test(ad)) await dosyaEkle(is, [ic], durum); else await kaydet(ad, f.name + ' › ' + yol, ic); }, durum, /./); }
        catch(e){ await VT.koy('dosya', {id: kimlik(), isId: is.id, ad: f.name, yol: f.name, tur: 'arsiv', turAd: 'Arşiv', boyut: f.size, blob: null, zaman: Date.now(), durum: 'hata', sayfa: 0, okunan: 0, taranmis: 0, hata: 'Arşiv açılamadı (şifreli ya da bozuk olabilir)'}); eklenen++; }
      } else await kaydet(f.name, f.name, f);
    }
    return eklenen;
  }

  /* ---------- okuma: her sayfa ayrı kaydedilir, kaldığı yerden sürer ---------- */
  async function dosyaOku(d, durum, dur){
    const sayfaKoy = (no, metin, st) => VT.koy('sayfa', {dosyaId: d.id, isId: d.isId, no, metin, durum: st});
    const okunmus = new Set((await VT.sayfaDurum(d.id)).map(x => x.no));
    try {
      if (d.tur === 'pdf'){
        const pj = await import('./vendor/pdfjs/pdf.min.mjs'); pj.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
        const pdf = await pj.getDocument({data: new Uint8Array(await d.blob.arrayBuffer()), standardFontDataUrl: new URL('./vendor/pdfjs/standard_fonts/', import.meta.url).href, isEvalSupported: false}).promise;
        d.sayfa = pdf.numPages;
        for (let i = 1; i <= pdf.numPages; i++){
          if (dur()) return 'durdu';
          if (okunmus.has(i)) continue;
          durum(`${d.ad}: sayfa ${i}/${pdf.numPages}`);
          try { const s = await pdf.getPage(i), t = await s.getTextContent(); let y = null, sat = '', L = [];
            for (const x of t.items){ const yy = x.transform ? Math.round(x.transform[5]) : y; if (y !== null && Math.abs(yy - y) > 3){ L.push(sat.trim()); sat = ''; } sat += x.str + ' '; y = yy; if (x.hasEOL){ L.push(sat.trim()); sat = ''; } }
            if (sat.trim()) L.push(sat.trim()); s.cleanup();
            const metin = L.filter(Boolean).join('\n'); await sayfaKoy(i, metin, metin.replace(/\s/g, '').length < KISA ? 'taranmis' : 'okundu');
          } catch(e){ await sayfaKoy(i, '', 'okunamadi'); }
        }
        try { pdf.destroy(); } catch(e){}
        // PDF keşif cetveli: satırlar yazıdan çıkarılır (tablo çizgileri PDF'de yoktur), bu yüzden kalemler "kontrol et" diye işaretlenir
        try { const P = await VT.dizin('sayfa', 'dosya', d.id), r = kesifMetin(P.map(x => ({no: x.no, metin: x.metin})), d.ad); d.tablo = {kalemler: r.kalemler.map(k => ({...k, pdf: 1})), atlanan: []}; } catch(e){}
      } else if (d.tur === 'word'){
        if (!okunmus.has(1)){ durum(d.ad + ' okunuyor');
          if (!window.mammoth) await new Promise((ok, red) => { const s = document.createElement('script'); s.src = new URL('./vendor/mammoth/mammoth.browser.min.js', import.meta.url).href; s.onload = ok; s.onerror = red; document.head.appendChild(s); });
          const r = await window.mammoth.extractRawText({arrayBuffer: await d.blob.arrayBuffer()}), m = (r.value || '').trim();
          // Word'de sayfa sınırı dosyada yazmaz: yazı 3000 karakterlik bölümlere ayrılır, kaynak "bölüm" olarak gösterilir
          const B = []; for (let i = 0; i < m.length; i += 3000) B.push(m.slice(i, i + 3000));
          d.sayfa = Math.max(1, B.length); if (!B.length) await sayfaKoy(1, '', 'bos'); for (let i = 0; i < B.length; i++) await sayfaKoy(i + 1, B[i], 'okundu'); }
      } else if (d.tur === 'excel'){
        if (!okunmus.size){ durum(d.ad + ' okunuyor');
          const X = await import('./vendor/xlsx/xlsx.mjs'), wb = X.read(new Uint8Array(await d.blob.arrayBuffer()), {type: 'array', codepage: 65001});
          const S = wb.SheetNames.map(n => ({ad: n, r: X.utils.sheet_to_json(wb.Sheets[n], {header: 1, raw: true, defval: ''})}));
          d.sayfa = S.length; d.tablo = kesifTablo(S, d.ad);
          for (let i = 0; i < S.length; i++){ const m = S[i].r.map(r => r.map(x => String(x == null ? '' : x)).join('\t').trimEnd()).filter(Boolean).join('\n'); await sayfaKoy(i + 1, 'Sayfa adı: ' + S[i].ad + '\n' + m, m ? 'okundu' : 'bos'); } }
      } else if (d.tur === 'rtf'){
        if (!okunmus.size){ durum(d.ad + ' okunuyor');
          const {rtfOku} = await import('./rtf.mjs'), r = rtfOku(new Uint8Array(await d.blob.arrayBuffer()));
          // mahal listesi: kalemler pozuyla alınır, miktar çizimden girilir
          d.tablo = mahalTablo(r, d.ad); if (!d.tablo.kalemler.length) d.tablo = null;
          const m = [...r.ust, ...r.govde].map(x => x.join('\t').trimEnd()).filter(Boolean).join('\n') + (r.yazi ? '\n' + r.yazi : '');
          const B = []; for (let i = 0; i < m.length; i += 3000) B.push(m.slice(i, i + 3000));
          d.sayfa = Math.max(1, B.length); if (!B.length) await sayfaKoy(1, '', 'bos'); for (let i = 0; i < B.length; i++) await sayfaKoy(i + 1, B[i], 'okundu'); }
      } else if (d.tur === 'yazi'){
        if (!okunmus.has(1)){ const m = await d.blob.text(); d.sayfa = 1; await sayfaKoy(1, m, m.trim() ? 'okundu' : 'bos'); }
      } else if (d.tur === 'resim'){
        if (!okunmus.has(1)){ d.sayfa = 1; await sayfaKoy(1, '', 'taranmis'); }
      } else return d.durum;
      const S = await VT.sayfaDurum(d.id);
      d.sayfa = Math.max(d.sayfa || 0, S.length); d.okunan = S.filter(x => x.durum === 'okundu').length; d.taranmis = S.filter(x => x.durum === 'taranmis').length; d.okunamayan = S.filter(x => x.durum === 'okunamadi').length;
      d.durum = d.okunamayan || d.taranmis ? 'eksik' : 'okundu'; d.hata = '';
    } catch(e){ d.durum = 'hata'; d.hata = /password|şifre/i.test(String(e && e.message)) ? 'Dosya şifreli' : 'Dosya açılamadı (bozuk ya da desteklenmeyen biçim)'; }
    await VT.koy('dosya', d); return d.durum;
  }
  // taranmış sayfalar: yazı tanıma telefonda çalışır (ücretsiz, yavaş); her sayfa bitince kaydedilir
  async function taranmisOku(d, durum, dur){
    const DS = await import('./dosyalar.mjs'); const S = (await VT.sayfaDurum(d.id)).filter(x => x.durum === 'taranmis'); let pdf = null;
    if (d.tur === 'pdf'){ const pj = await import('./vendor/pdfjs/pdf.min.mjs'); pj.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href; pdf = await pj.getDocument({data: new Uint8Array(await d.blob.arrayBuffer()), isEvalSupported: false}).promise; }
    for (let i = 0; i < S.length; i++){
      if (dur()) break; durum(`${d.ad}: taranmış sayfa ${i + 1}/${S.length} okunuyor`);
      try { let kaynak = d.blob;
        if (pdf){ const s = await pdf.getPage(S[i].no), vp = s.getViewport({scale: 2}), c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await s.render({canvasContext: x, viewport: vp}).promise; s.cleanup(); kaynak = c; }
        const r = await DS.ocr(kaynak, () => {}), m = (r.metin || '').trim();
        await VT.koy('sayfa', {dosyaId: d.id, isId: d.isId, no: S[i].no, metin: m, durum: m.replace(/\s/g, '').length < KISA ? 'bos' : 'okundu', tanima: 1});
      } catch(e){ await VT.koy('sayfa', {dosyaId: d.id, isId: d.isId, no: S[i].no, metin: '', durum: 'okunamadi'}); }
    }
    const T = await VT.sayfaDurum(d.id); d.okunan = T.filter(x => x.durum === 'okundu').length; d.taranmis = T.filter(x => x.durum === 'taranmis').length; d.okunamayan = T.filter(x => x.durum === 'okunamadi').length; d.bos = T.filter(x => x.durum === 'bos').length;
    d.durum = d.okunamayan || d.taranmis ? 'eksik' : 'okundu'; await VT.koy('dosya', d);
  }

  /* ---------- kalemler ve fiyat ---------- */
  // Firma fiyat defteri: kullanıcının kendi fiyatları; kalem adına ve birimine göre hatırlanır.
  const anahtar = (ad, birim) => String(ad).toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim().slice(0, 140) + '|' + birimNorm(birim);
  const defter = () => depo.al('firmaFiyat', {});
  // defterde fiyat önce kalem adına, yoksa poz numarasına göre aranır
  const pozAnahtar = poz => 'poz:' + String(poz || '').replace(/\s/g, '').toLocaleLowerCase('tr');
  function defterUygula(L){ const D = defter(); let n = 0;
    for (const k of L) if (!k.fiyat){ const f = D[anahtar(k.ad, k.birim)] || (k.poz && D[pozAnahtar(k.poz)]); if (f){ k.fiyat = {...f}; n++; } }
    return n; }
  function kalemleriKur(is, dosyalar){
    const eski = new Map((is.kalemler || []).map(k => [k.kaynak ? k.kaynak.dosya + '|' + k.kaynak.sayfa + '|' + k.kaynak.satir : k.id, k]));
    const L = [];
    for (const d of dosyalar) for (const k of (d.tablo && d.tablo.kalemler) || []){ const a = k.kaynak.dosya + '|' + k.kaynak.sayfa + '|' + k.kaynak.satir, e = eski.get(a);
      L.push(e ? {...k, id: e.id, fiyat: e.fiyat, fire: e.fire, miktar: e.elle ? e.miktar : k.miktar, elle: e.elle} : {...k, id: kimlik(), fire: 0}); }
    for (const k of is.kalemler || []) if (k.elleEklendi) L.push(k);
    defterUygula(L);
    is.kalemler = L; return L;
  }

  /* ---------- ekranlar ---------- */
  async function liste(){
    if (Paket && !Paket.aktif) return kilit('İhale çalışması');
    const L = (await VT.hepsi('is')).sort((a, b) => b.zaman - a.zaman);
    ekran.innerHTML = `<div class="kart"><button class="geri" id="ihG">‹ Geri</button><h2>İhale çalışması</h2>
      <p class="alt-baslik">İhale dosyalarını yükle; bütün belgeleri okuyup hazır keşfi senin fiyatlarınla hesaplayayım.</p>
      <p class="not">Bu sürüm hazır keşifteki miktarları fiyatlandırır. Miktarların çizime göre doğruluğunu denetlemez; çizimden metraj sonraki sürümde.</p>
      <button class="dugme tam" id="ihY">+ Yeni ihale çalışması</button>
      <div class="liste" style="margin-top:10px">${L.map(x => `<div class="is" data-ih="${x.id}"><div><b translate="no">${kacis(x.ad)}</b><div class="not" style="margin:2px 0 0">${new Date(x.zaman).toLocaleDateString('tr-TR')} · ${x.dosyaSayisi || 0} dosya${x.kalemler && x.kalemler.length ? ' · ' + x.kalemler.length + ' kalem' : ''}</div></div><button class="dugme ikincil" data-ihs="${x.id}" style="padding:3px 8px">✕</button></div>`).join('') || '<p class="not">Henüz ihale çalışması yok.</p>'}</div></div>`;
    ekran.querySelector('#ihG').onclick = geri;
    ekran.querySelector('#ihY').onclick = () => perde(`<h2>Yeni ihale çalışması</h2><label>İşin adı</label><input id="ihAd" placeholder="Örn. … Okulu elektrik tesisatı"><button class="dugme tam" id="ihT" style="margin-top:10px">Oluştur</button>`, (p, kapat) => {
      p.querySelector('#ihT').onclick = async () => { const ad = p.querySelector('#ihAd').value.trim(); if (!ad) return toast('İşin adını yaz'); const is = {id: kimlik(), ad, zaman: Date.now(), dosyaSayisi: 0, kalemler: [], ayar: {genelGider: 0, kar: 0, kdv: 20, diger: []}}; await VT.koy('is', is); kapat(); ac(is.id); }; });
    ekran.querySelectorAll('[data-ih]').forEach(r => r.onclick = e => { if (e.target.closest('[data-ihs]')) return; ac(r.dataset.ih); });
    ekran.querySelectorAll('[data-ihs]').forEach(b => b.onclick = () => perde(`<h2>Çalışma silinsin mi?</h2><p class="not">Yüklenen dosyalar, okunan sayfalar ve girilen fiyat eşleşmeleri bu telefondan silinir. Geri alınamaz.</p><div class="yanyana"><button class="dugme" id="ihE" style="background:var(--kotu)">Sil</button><button class="dugme ikincil" id="ihH">Vazgeç</button></div>`, (p, kapat) => {
      p.querySelector('#ihH').onclick = kapat; p.querySelector('#ihE').onclick = async () => { await VT.isSil(b.dataset.ihs); kapat(); liste(); }; }));
  }

  const DURUM = {bekliyor: ['⏳', 'Okunmayı bekliyor'], okundu: ['✅', 'Tamamı okundu'], eksik: ['⚠️', 'Eksik okundu'], hata: ['❌', 'Açılamadı'], cizim: ['📐', 'Çizim: bu sürümde metrajı incelenmedi'], desteklenmiyor: ['🚫', 'Desteklenmeyen dosya türü: okunmadı']};
  async function ac(id, sekme = 'dosya'){
    const is = await VT.al('is', id); if (!is) return liste();
    let D = (await VT.dizin('dosya', 'is', id)).sort((a, b) => a.yol.localeCompare(b.yol, 'tr'));
    let dur = false; const durMu = () => dur || !document.body.contains(kok);
    ekran.innerHTML = `<div class="kart" id="ihKok"><button class="geri" id="ihG">‹ İhale çalışmaları</button><h2 translate="no">${kacis(is.ad)}</h2>
      <div class="secenekler" style="grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0"><button data-sk="dosya" style="padding:8px 2px;font-size:13px">Dosyalar</button><button data-sk="sart" style="padding:8px 2px;font-size:13px">Şartlar</button><button data-sk="kalem" style="padding:8px 2px;font-size:13px">Keşif</button><button data-sk="ozet" style="padding:8px 2px;font-size:13px">Maliyet</button></div>
      <p class="not" id="ihD"></p><div id="ihIc"></div></div>`;
    const kok = ekran.querySelector('#ihKok'), ic = kok.querySelector('#ihIc'), durumYaz = t => { const e = kok.querySelector('#ihD'); if (e) e.textContent = t || ''; };
    kok.querySelector('#ihG').onclick = () => { dur = true; liste(); };
    kok.querySelectorAll('[data-sk]').forEach(b => b.onclick = () => { sekme = b.dataset.sk; ciz(); });
    const isKaydet = () => VT.koy('is', is);

    async function oku(){
      if (calisan === id) return; calisan = id; dur = false;
      try { for (const d of D){ if (durMu()) break; if (d.durum === 'bekliyor' || (d.tur === 'pdf' && d.durum === 'eksik' && d.sayfa > d.okunan + d.taranmis + (d.okunamayan || 0))){ await dosyaOku(d, durumYaz, durMu); if (!durMu() && sekme === 'dosya') ciz(); } }
        if (!durMu()){ kalemleriKur(is, D); is.dosyaSayisi = D.length; await isKaydet(); durumYaz(''); ciz(); }
      } finally { calisan = null; }
    }

    function dosyaSekme(){
      const sayfa = D.reduce((t, d) => t + (d.sayfa || 0), 0), okunan = D.reduce((t, d) => t + (d.okunan || 0), 0), taranmis = D.reduce((t, d) => t + (d.taranmis || 0), 0), okunamayan = D.reduce((t, d) => t + (d.okunamayan || 0), 0);
      const cizim = D.filter(d => d.durum === 'cizim').length, dstk = D.filter(d => d.durum === 'desteklenmiyor').length, hata = D.filter(d => d.durum === 'hata').length, bekleyen = D.filter(d => d.durum === 'bekliyor').length;
      const tam = D.length && !taranmis && !okunamayan && !dstk && !hata && !bekleyen;
      ic.innerHTML = `<button class="dugme tam" id="ihEk">+ Dosya ekle (klasör arşivi, PDF, Word, Excel, çizim)</button><input type="file" id="ihF" multiple hidden>
        ${window.EMNative && /Android/.test(navigator.userAgent) ? '<button class="dugme ikincil tam" id="ihEkap" style="margin-top:8px">EKAP\'tan indir</button><p class="not" style="margin:4px 0 0">EKAP uygulamanın içinde açılır, ihale adı kendiliğinden aranır; ihaleyi seçip indirirsin, dosya buraya gelir ve okunup keşfi çıkarılır. Giriş istenirse şifren yalnız bu telefonda kalır.</p>' : ''}
        ${D.length ? `<div class="kart" style="margin:10px 0;background:${tam ? '#eefaf0' : '#fff8e6'}"><b>${tam && !cizim ? 'Yüklenen bütün belgeler sonuna kadar okundu.' : 'İnceleme eksik: aşağıdaki kısımlar okunmadı.'}</b>
          <div class="not" style="margin-top:4px">${D.length} dosya · ${sayfa} sayfa/bölüm · ${okunan} okundu${taranmis ? ` · <b>${taranmis} taranmış sayfa okunmadı</b>` : ''}${okunamayan ? ` · <b>${okunamayan} sayfa okunamadı</b>` : ''}${bekleyen ? ` · ${bekleyen} dosya sırada` : ''}${hata ? ` · <b>${hata} dosya açılamadı</b>` : ''}${dstk ? ` · <b>${dstk} dosya desteklenmiyor</b>` : ''}${cizim ? ` · <b>${cizim} çizimin metrajı incelenmedi</b>` : ''}</div>
          ${taranmis ? `<button class="dugme ikincil" id="ihOcr" style="margin-top:8px">Taranmış ${taranmis} sayfayı oku (telefonda, yavaş)</button>` : ''}</div>` : '<p class="not" style="margin-top:10px">İhale klasörünü sıkıştırılmış olarak (ZIP/RAR) ya da belgeleri tek tek ekle.</p>'}
        <div class="liste">${D.map(d => { const [ik, ac2] = DURUM[d.durum] || DURUM.bekliyor; return `<div class="is"><div><span>${ik}</span> <b translate="no" style="word-break:break-all">${kacis(d.ad)}</b><div class="not" style="margin:2px 0 0">${d.turAd} · ${BOYUT(d.boyut)}${d.sayfa ? ` · ${d.okunan || 0}/${d.sayfa} sayfa okundu` : ''}${d.taranmis ? ` · ${d.taranmis} taranmış` : ''}${d.okunamayan ? ` · ${d.okunamayan} okunamadı` : ''}${d.tablo && d.tablo.kalemler.length ? ` · ${d.tablo.kalemler.length} keşif kalemi` : ''}<br>${d.hata ? kacis(d.hata) : ac2}${d.yol !== d.ad ? '<br><span translate="no">' + kacis(d.yol) + '</span>' : ''}</div></div></div>`; }).join('')}</div>`;
      const f = ic.querySelector('#ihF'); ic.querySelector('#ihEk').onclick = () => f.click();
      f.onchange = async () => { const S = [...f.files]; if (!S.length) return; durumYaz('Dosyalar alınıyor…'); try { await dosyaEkle(is, S, durumYaz); } catch(e){ toast('Dosya eklenemedi'); }
        D = (await VT.dizin('dosya', 'is', id)).sort((a, b) => a.yol.localeCompare(b.yol, 'tr')); is.dosyaSayisi = D.length; await isKaydet(); ciz(); oku(); };
      const ek = ic.querySelector('#ihEkap'); if (ek) ek.onclick = () => perde(`<h2>EKAP'ta ara</h2><label>İhalenin kısa adı ya da kayıt numarası</label><input id="ihAra" maxlength="120" value="${kacis(is.ekapAra || is.ad || '')}"><p class="not">Kısa yaz (örn. yer adı): uzun adlarda EKAP sonuç bulamayabiliyor. İhaleyi listeden seçip indir düğmesine basarsın; EKAP'ın güvenlik sorusunu sen yanıtlarsın.</p><button class="dugme tam" id="ihAraT" style="margin-top:10px">EKAP'ı aç ve ara</button>`, (p, kapat) => {
        p.querySelector('#ihAraT').onclick = () => { const ara = p.querySelector('#ihAra').value.trim(); kapat(); ekapAc(ara); }; });
      async function ekapAc(ara){
        if (ara){ is.ekapAra = ara; await isKaydet(); }
        let r; try { r = await window.EMNative.call({action: 'ihaleTarayici', url: 'https://ekapv2.kik.gov.tr/ekap/search', ara}); } catch(e){ // iPhone'da uygulama içi ihale tarayıcısı yok: EKAP Safari'de açılır, indirilen dosyalar "Dosya ekle" ile yüklenir
          try { window.open('https://ekapv2.kik.gov.tr/ekap/search', '_blank'); } catch(_){}
          return toast('EKAP tarayıcıda açıldı. Dosyaları indirip buradan "Dosya ekle" ile yükle.'); }
        const L = (r && r.dosyalar) || []; if (!L.length) return toast('Dosya indirilmedi');
        durumYaz('Dosyalar alınıyor…'); const S = [];
        for (const x of L){ try { const c = await fetch(x.url); if (!c.ok) throw 0; S.push(new File([await c.blob()], x.ad)); } catch(e){ toast(x.ad + ' alınamadı'); } }
        try { await dosyaEkle(is, S, durumYaz); } catch(e){ toast('Dosya eklenemedi'); }
        D = (await VT.dizin('dosya', 'is', id)).sort((a, b) => a.yol.localeCompare(b.yol, 'tr')); is.dosyaSayisi = D.length; await isKaydet(); ciz(); oku(); }
      const o = ic.querySelector('#ihOcr'); if (o) o.onclick = async () => { if (calisan) return toast('Okuma sürüyor'); calisan = id; dur = false; o.disabled = true;
        try { for (const d of D){ if (durMu()) break; if (d.taranmis) await taranmisOku(d, durumYaz, durMu); } } catch(e){ toast('Yazı tanıma başlatılamadı'); } finally { calisan = null; } durumYaz(''); if (!durMu()) ciz(); };
    }

    function kalemSekme(){
      const K = is.kalemler || [], S = hesapla(K, is.ayar).satirlar, atlanan = D.flatMap(d => ((d.tablo && d.tablo.atlanan) || []).map(a => ({...a, dosya: d.ad})));
      const excelVar = D.some(d => d.tur === 'excel');
      ic.innerHTML = `${!K.length ? `<p class="not">${excelVar ? 'Yüklenen Excel dosyalarında keşif cetveli bulunamadı (işin cinsi ve miktar sütunları olan bir tablo aranır).' : 'Keşif cetveli için ihale dosyasındaki Excel keşfi/teklif cetvelini ekle.'} Taranmış (resim) PDF keşiften kalem çıkarılamaz.</p>` : `<p class="not">${K.length} kalem · ${S.filter(x => x.durum === 'tamam').length} hesaplandı · <b>${S.filter(x => x.durum === 'fiyat bekleniyor').length} fiyat bekliyor</b>${S.some(x => x.durum === 'miktar yok') ? ` · <b>${S.filter(x => x.durum === 'miktar yok').length} kalemde miktar yok</b>` : ''}${S.some(x => x.durum === 'birim uyuşmuyor') ? ` · <b>${S.filter(x => x.durum === 'birim uyuşmuyor').length} kalemde birim uyuşmuyor</b>` : ''}</p>`}
        <button class="dugme ikincil tam" id="kD" style="margin-bottom:8px">📒 Firma fiyat listesini Excel'den al${Object.keys(defter()).length ? ` (defterde ${Object.keys(defter()).length} fiyat)` : ''}</button>
        ${K.some(k => k.poz && !k.fiyat) ? `<button class="dugme ikincil tam" id="kR" style="margin-bottom:8px">Fiyatsız pozlu ${K.filter(k => k.poz && !k.fiyat).length} kaleme resmî 2026 birim fiyatını uygula</button>` : ''}
        ${K.some(k => k.fiyat && k.fiyat.resmi) ? `<p class="not"><b>${K.filter(k => k.fiyat && k.fiyat.resmi).length} kalem resmî birim fiyatla hesaplandı.</b> Bu fiyatlar senin alış fiyatın değildir; içinde %25 yüklenici kârı ve genel gider vardır, üstüne yeniden kâr eklersen çift sayılır.</p>` : ''}
        ${atlanan.length ? `<p class="not">Keşif bulunamayan sayfalar: ${atlanan.map(a => kacis(a.dosya + ' › ' + a.sayfa)).join(', ')}</p>` : ''}
        ${K.some(k => k.mahal && k.miktar == null) ? `<p class="not"><b>${K.filter(k => k.mahal && k.miktar == null).length} kalem mahal listesinden alındı: idare miktar vermemiş.</b> Kaleme dokunup miktarı çizimden gir; resmî birim fiyat pozdan uygulanabilir.</p>` : ''}
        <div class="liste">${S.map((s, i) => `<div class="is" data-kl="${i}"><div><b translate="no">${kacis(s.ad)}</b><div class="not" style="margin:2px 0 0">${s.poz ? kacis(s.poz) + ' · ' : ''}${s.miktar == null ? 'miktar yok' : sayi(s.miktar) + ' ' + kacis(s.birim || '')}${s.kaynak ? ` · <span translate="no">${kacis(s.kaynak.dosya)} › ${kacis(s.kaynak.sayfa)} › satır ${s.kaynak.satir}</span>` : ''}${K[i].pdf ? ' · <b>PDF\'den okundu: miktarı kontrol et</b>' : ''}${K[i].katlar ? ' · bulunduğu yer: ' + kacis(K[i].katlar.join(', ')) : ''}<br>${s.durum === 'tamam' ? `<b>${tl(s.toplam)}</b> (malzeme ${tl(s.malzeme)}${s.iscilik ? ' + işçilik ' + tl(s.iscilik) : ''}) · fiyat: ${kacis((s.fiyat.kaynak || 'elle') + (s.fiyat.tarih ? ' ' + s.fiyat.tarih : ''))}` : `<b style="color:var(--kotu)">${s.durum}</b>`}</div></div></div>`).join('')}</div>`;
      ic.querySelectorAll('[data-kl]').forEach(r => r.onclick = () => fiyatPerde(K[+r.dataset.kl]));
      const kd = ic.querySelector('#kD'); if (kd) kd.onclick = () => { const g = document.createElement('input'); g.type = 'file'; g.accept = '.xlsx,.xls,.xlsm,.ods,.csv';
        g.onchange = async () => { const f = g.files[0]; if (!f) return; durumYaz('Fiyat listesi okunuyor…');
          try { const X = await import('./vendor/xlsx/xlsx.mjs'), wb = X.read(new Uint8Array(await f.arrayBuffer()), {type: 'array', codepage: 65001});
            const r = fiyatTablo(wb.SheetNames.map(n => ({ad: n, r: X.utils.sheet_to_json(wb.Sheets[n], {header: 1, raw: true, defval: ''})})), f.name);
            if (!r.fiyatlar.length){ durumYaz(''); return toast('Bu dosyada fiyat bulunamadı: tanım ve fiyat sütunu olmalı'); }
            const D2 = defter(), tarih = new Date().toISOString().slice(0, 10);
            for (const x of r.fiyatlar){ const kayit = {malzeme: x.malzeme, iscilik: x.iscilik, montajli: x.montajli, birim: x.birim, tarih, kaynak: 'Firma fiyat listesi: ' + f.name};
              D2[anahtar(x.ad, x.birim)] = kayit; if (x.poz) D2[pozAnahtar(x.poz)] = kayit; }
            if (!depo.koy('firmaFiyat', D2)){ durumYaz(''); return toast('Fiyat defteri kaydedilemedi: telefonda yer açın'); }
            const n = defterUygula(K); await isKaydet(); toast(`${r.fiyatlar.length} fiyat deftere alındı, ${n} kaleme uygulandı`); }
          catch(e){ toast('Dosya açılamadı'); }
          durumYaz(''); ciz(); };
        g.click(); };
      const kr = ic.querySelector('#kR'); if (kr) kr.onclick = async () => { kr.disabled = true; durumYaz('Birim fiyatlar yükleniyor…');
        try { const BF = await import('./bf.mjs'), V = await BF.hepsi(), M = new Map(V.map(x => [String(x.poz).replace(/\s/g, ''), x])); let n = 0, yok = 0;
          for (const k of K){ if (!k.poz || k.fiyat) continue; const x = M.get(String(k.poz).replace(/\s/g, '')); if (!x || !(x.fiyat > 0)){ yok++; continue; }
            k.fiyat = {malzeme: x.fiyat, iscilik: null, montajli: true, birim: BF.birimCevir(x.birim), tarih: '2026', kaynak: 'ÇŞB 2026 birim fiyatı ' + x.poz + ' (kâr ve genel gider dahil)', resmi: 1}; n++; }
          await isKaydet(); toast(`${n} kaleme uygulandı${yok ? `, ${yok} pozun fiyatı listede yok` : ''}`); }
        catch(e){ toast('Birim fiyat listesi açılamadı'); }
        durumYaz(''); ciz(); };
    }
    function fiyatPerde(k){
      const f = k.fiyat || {};
      perde(`<h2>Fiyat</h2><p class="alt-baslik" translate="no">${kacis(k.ad)}</p><p class="not">${k.kaynak ? 'Kaynak: ' + kacis(k.kaynak.dosya + ' › ' + k.kaynak.sayfa + ' › satır ' + k.kaynak.satir) : ''}</p>
        <div class="yanyana"><div><label>Miktar</label><input id="fM" inputmode="decimal" value="${k.miktar == null ? '' : String(k.miktar).replace('.', ',')}"></div><div><label>Birim</label><input id="fB" value="${kacis(k.birim || '')}"></div></div>
        <div class="yanyana"><div><label>Malzeme birim fiyatı (₺)</label><input id="fMal" inputmode="decimal" value="${f.malzeme == null ? '' : String(f.malzeme).replace('.', ',')}"></div><div><label>İşçilik birim fiyatı (₺)</label><input id="fIs" inputmode="decimal" value="${f.iscilik == null ? '' : String(f.iscilik).replace('.', ',')}"></div></div>
        <label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="fMon" ${f.montajli ? 'checked' : ''} style="width:auto"> Malzeme fiyatına montaj dahil (işçilik eklenmez)</label>
        <div class="yanyana"><div><label>Fire (%) — yalnız malzemeye</label><input id="fF" inputmode="decimal" value="${k.fire ? String(Math.round(k.fire * 1000) / 10).replace('.', ',') : ''}"></div><div><label>Fiyat tarihi</label><input id="fT" type="date" value="${f.tarih || new Date().toISOString().slice(0, 10)}"></div></div>
        <label>Fiyatın kaynağı</label><input id="fK" placeholder="Tedarikçi adı, teklif no, kendi alışım…" value="${kacis(f.kaynak || '')}">
        <p class="not">Kaydedilen fiyat firma fiyat defterine yazılır; aynı kalem başka ihalede kendiliğinden gelir.</p>
        <div class="yanyana"><button class="dugme" id="fKy">Kaydet</button><button class="dugme ikincil" id="fSil">Fiyatı kaldır</button></div>`, (p, kapat) => {
        const v = s => p.querySelector(s).value.trim(), n = s => { const x = sayiOku(v(s)); return Number.isFinite(x) ? x : null; };
        p.querySelector('#fKy').onclick = async () => { const m = n('#fM');
          if (m !== k.miktar){ k.miktar = m; k.elle = 1; } k.birim = birimNorm(v('#fB')); k.fire = Math.max(0, (n('#fF') || 0) / 100);
          const mal = n('#fMal'), isc = n('#fIs');
          if (mal == null && isc == null) k.fiyat = null;
          else { k.fiyat = {malzeme: mal, iscilik: isc, montajli: p.querySelector('#fMon').checked, birim: k.birim, tarih: v('#fT'), kaynak: v('#fK') || 'elle girildi'};
            const D2 = defter(); D2[anahtar(k.ad, k.birim)] = {...k.fiyat}; if (!depo.koy('firmaFiyat', D2)) toast('Fiyat defteri kaydedilemedi: telefonda yer açın'); }
          await isKaydet(); kapat(); ciz(); };
        p.querySelector('#fSil').onclick = async () => { k.fiyat = null; await isKaydet(); kapat(); ciz(); };
      });
    }

    function ozetSekme(){
      const K = is.kalemler || [], H = hesapla(K, is.ayar), o = H.ozet, a = is.ayar;
      const eksikDosya = D.filter(d => ['eksik', 'hata', 'desteklenmiyor', 'bekliyor'].includes(d.durum)).length, cizim = D.filter(d => d.durum === 'cizim').length;
      const sat = (ad, deger, kalin) => `<tr><td>${kalin ? '<b>' + ad + '</b>' : ad}</td><td style="text-align:right">${kalin ? '<b>' + tl(deger) + '</b>' : tl(deger)}</td></tr>`;
      ic.innerHTML = `<div class="kart" style="background:${o.tam && !eksikDosya ? '#eefaf0' : '#fff8e6'};margin-bottom:10px"><b>${o.tam ? 'Bütün kalemler hesaplandı.' : K.length ? `Bu toplam EKSİK: ${o.kalem} kalemden ${o.hesaplanan} tanesi hesaplandı.` : 'Henüz keşif kalemi yok.'}</b>
        <div class="not" style="margin-top:4px">${K.some(k => k.fiyat && k.fiyat.resmi) ? `<b>${K.filter(k => k.fiyat && k.fiyat.resmi).length} kalem resmî birim fiyatla hesaplandı (içinde %25 kâr ve genel gider var; firma alış fiyatı değildir).</b> ` : ''}${o.fiyatsiz ? o.fiyatsiz + ' kalem fiyat bekliyor. ' : ''}${o.miktarsiz ? o.miktarsiz + ' kalemde miktar yok. ' : ''}${o.birimUyusmaz ? o.birimUyusmaz + ' kalemde birim uyuşmuyor. ' : ''}${eksikDosya ? eksikDosya + ' dosya tam okunmadı. ' : ''}${cizim ? cizim + ' çizimin metrajı incelenmedi. ' : ''}Miktarlar hazır keşiften alınmıştır; çizime göre denetlenmemiştir. Bu bir firma maliyet çalışmasıdır, idarenin yaklaşık maliyeti değildir.</div></div>
        <table style="width:100%;font-size:14px">${sat('Malzeme', o.malzeme)}${sat('İşçilik', o.iscilik)}${sat('Diğer giderler', o.diger)}${sat('Maliyet', o.maliyet, 1)}${sat(`Genel gider (%${a.genelGider || 0})`, o.genelGider)}${sat(`Kâr (%${a.kar || 0})`, o.kar)}${sat('Teklif (KDV hariç)', o.teklif, 1)}${sat(`KDV (%${a.kdv || 0})`, o.kdv)}${sat('Genel toplam', o.genel, 1)}</table>
        <div class="yanyana" style="margin-top:8px"><div><label>Genel gider %</label><input id="oG" inputmode="decimal" value="${a.genelGider || ''}"></div><div><label>Kâr %</label><input id="oK" inputmode="decimal" value="${a.kar || ''}"></div><div><label>KDV %</label><input id="oV" inputmode="decimal" value="${a.kdv == null ? '' : a.kdv}"></div></div>
        <label>Diğer giderler (her satıra: ad ve tutar)</label><textarea id="oD" rows="3" style="width:100%" placeholder="Nakliye 25.000&#10;Şantiye giderleri 40.000">${kacis((a.diger || []).map(d => d.ad + ' ' + String(d.tutar).replace('.', ',')).join('\n'))}</textarea>
        <div class="yanyana" style="margin-top:8px"><button class="dugme ikincil" id="oY">Yeniden hesapla</button><button class="dugme" id="oX">Excel olarak al</button></div>
        ${yazdir ? '<button class="dugme ikincil tam" id="oP" style="margin-top:8px">PDF rapor</button>' : ''}
        ${teklifeAktar ? '<button class="dugme ikincil tam" id="oT" style="margin-top:8px">Hesaplanan kalemleri teklife aktar</button>' : ''}`;
      const ayarOku = () => { const n = s => { const x = sayiOku(ic.querySelector(s).value); return Number.isFinite(x) ? x : 0; }; a.genelGider = n('#oG'); a.kar = n('#oK'); a.kdv = n('#oV');
        a.diger = ic.querySelector('#oD').value.split('\n').map(s => { const m = s.trim().match(/^(.*?)[\s:]+([\d.,]+)\s*(₺|tl)?$/i); const t = m ? sayiOku(m[2]) : NaN; return m && Number.isFinite(t) ? {ad: m[1].trim(), tutar: t} : null; }).filter(Boolean); };
      ic.querySelector('#oY').onclick = async () => { ayarOku(); await isKaydet(); ciz(); };
      ic.querySelector('#oX').onclick = async () => { ayarOku(); await isKaydet(); try { await excelAl(); } catch(e){ toast('Excel oluşturulamadı'); } };
      const pr = ic.querySelector('#oP'); if (pr) pr.onclick = async () => { ayarOku(); await isKaydet(); raporAl(); };
      const t = ic.querySelector('#oT'); if (t) t.onclick = () => { const L = hesapla(K, is.ayar).satirlar.filter(s => s.durum === 'tamam').map(s => ({ad: s.ad, miktar: s.miktar, birim: s.birim || 'adet', fiyat: Math.round(s.toplam / s.miktar * 100) / 100})); if (!L.length) return toast('Hesaplanan kalem yok'); teklifeAktar(L, is.ad + ' ihale çalışması'); };
    }
    // PDF rapor: özet, eksikler, maliyet cetveli ve dosya dökümü tek belgede; telefonun yazdırma ekranından PDF olarak kaydedilir
    function raporAl(){
      const H = hesapla(is.kalemler || [], is.ayar), o = H.ozet, a = is.ayar, td = 'border:1px solid #bbb;padding:3pt 5pt;vertical-align:top', sag = td + ';text-align:right;white-space:nowrap';
      const eksikD = D.filter(d => ['eksik', 'hata', 'desteklenmiyor', 'bekliyor', 'cizim'].includes(d.durum));
      const sat = (ad, v, kalin) => `<tr><td style="${td}">${kalin ? '<b>' + ad + '</b>' : ad}</td><td style="${sag}">${kalin ? '<b>' + tl(v) + '</b>' : tl(v)}</td></tr>`;
      const html = `<div style="font:10pt/1.4 system-ui,sans-serif;color:#111">
        <h1 style="font-size:16pt;margin:0 0 2pt">İhale inceleme ve hazır keşif maliyetlendirme</h1>
        <div style="font-size:12pt;font-weight:700">${kacis(is.ad)}</div><div style="color:#555;margin-bottom:8pt">${new Date().toLocaleDateString('tr-TR')} · Firma maliyet çalışması (idarenin yaklaşık maliyeti değildir)</div>
        <div style="border:1px solid #c80;background:#fff7e0;padding:6pt;margin-bottom:8pt"><b>${o.tam ? 'Bütün kalemler hesaplandı.' : `Toplam EKSİKTİR: ${o.kalem} kalemden ${o.hesaplanan} tanesi hesaplandı.`}</b>
          ${o.fiyatsiz ? ` ${o.fiyatsiz} kalem fiyat bekliyor.` : ''}${o.miktarsiz ? ` ${o.miktarsiz} kalemde miktar yok.` : ''}${o.birimUyusmaz ? ` ${o.birimUyusmaz} kalemde birim uyuşmuyor.` : ''}
          ${(is.kalemler || []).some(k => k.fiyat && k.fiyat.resmi) ? ` ${is.kalemler.filter(k => k.fiyat && k.fiyat.resmi).length} kalem resmî 2026 birim fiyatıyla hesaplanmıştır; bu fiyatlar %25 kâr ve genel gider içerir, firma alış fiyatı değildir.` : ''}
          Miktarlar hazır keşiften alınmıştır; çizime göre denetlenmemiştir.${eksikD.length ? ` ${eksikD.length} dosya tam incelenmedi (aşağıda listelenmiştir).` : ''}</div>
        <h2 style="font-size:12pt;margin:8pt 0 3pt">Özet</h2>
        <table style="border-collapse:collapse;width:60%">${sat('Malzeme', o.malzeme)}${sat('İşçilik', o.iscilik)}${(a.diger || []).map(d => sat('Diğer: ' + kacis(d.ad), d.tutar)).join('')}${sat('Maliyet', o.maliyet, 1)}${sat(`Genel gider (%${a.genelGider || 0})`, o.genelGider)}${sat(`Kâr (%${a.kar || 0})`, o.kar)}${sat('Teklif (KDV hariç)', o.teklif, 1)}${sat(`KDV (%${a.kdv || 0})`, o.kdv)}${sat('Genel toplam', o.genel, 1)}</table>
        ${eksikD.length ? `<h2 style="font-size:12pt;margin:10pt 0 3pt">Tam incelenmeyen dosyalar</h2><table style="border-collapse:collapse;width:100%">${eksikD.map(d => `<tr><td style="${td}">${kacis(d.ad)}</td><td style="${td}">${kacis(d.hata || (DURUM[d.durum] || DURUM.bekliyor)[1])}${d.taranmis ? ` · ${d.taranmis} taranmış sayfa okunmadı` : ''}${d.okunamayan ? ` · ${d.okunamayan} sayfa okunamadı` : ''}</td></tr>`).join('')}</table>` : ''}
        ${(is.bulgular || []).length ? `<h2 style="font-size:12pt;margin:10pt 0 3pt">Şartnameden çıkarılan hükümler (ön inceleme)</h2><table style="border-collapse:collapse;width:100%;font-size:8.5pt">${Object.keys(TUR_AD).filter(t => is.bulgular.some(b => b.tur === t)).map(t => `<tr><th colspan="2" style="${td};background:#eee;text-align:left">${TUR_AD[t]}</th></tr>` + is.bulgular.filter(b => b.tur === t).map(b => `<tr><td style="${td};width:62%"><b>${kacis(b.baslik)}</b><br>${kacis(b.ozet)}</td><td style="${td};font-size:7.5pt">${kacis(b.dosya)} › sayfa ${b.sayfa}<br><i>“${kacis(b.alinti)}”</i></td></tr>`).join('')).join('')}</table>` : ''}
        <h2 style="font-size:12pt;margin:10pt 0 3pt">Maliyet cetveli</h2>
        <table style="border-collapse:collapse;width:100%;font-size:8.5pt"><tr>${['No', 'İşin cinsi', 'Miktar', 'Malzeme', 'İşçilik', 'Toplam', 'Kaynaklar'].map(x => `<th style="${td};background:#eee;text-align:left">${x}</th>`).join('')}</tr>
        ${H.satirlar.map((s, i) => { const k = is.kalemler[i], f = s.fiyat || {}; return `<tr><td style="${td}">${i + 1}</td><td style="${td}">${s.poz ? kacis(s.poz) + '<br>' : ''}${kacis(s.ad)}</td><td style="${sag}">${s.miktar == null ? '—' : sayi(s.miktar) + ' ' + kacis(s.birim || '')}${k.fire ? '<br>fire %' + sayi(k.fire * 100) : ''}</td><td style="${sag}">${s.durum === 'tamam' ? tl(s.malzeme) : ''}</td><td style="${sag}">${s.durum === 'tamam' ? tl(s.iscilik) : ''}</td><td style="${sag}">${s.durum === 'tamam' ? '<b>' + tl(s.toplam) + '</b>' : '<b>' + s.durum + '</b>'}</td><td style="${td};font-size:7.5pt">${s.kaynak ? 'Miktar: ' + kacis(s.kaynak.dosya + ' › ' + s.kaynak.sayfa + ' › satır ' + s.kaynak.satir) + (k.pdf ? ' (PDF yazısından)' : '') + (k.elle ? ' (elle düzeltildi)' : '') : 'Miktar: elle'}${f.kaynak ? '<br>Fiyat: ' + kacis(f.kaynak) + (f.tarih ? ' · ' + f.tarih : '') + (f.montajli ? ' · montaj dahil' : '') : ''}</td></tr>`; }).join('')}</table>
        <h2 style="font-size:12pt;margin:10pt 0 3pt">Dosya dökümü</h2>
        <table style="border-collapse:collapse;width:100%;font-size:8.5pt"><tr>${['Dosya', 'Tür', 'Sayfa', 'Okunan', 'Durum'].map(x => `<th style="${td};background:#eee;text-align:left">${x}</th>`).join('')}</tr>${D.map(d => `<tr><td style="${td}">${kacis(d.ad)}</td><td style="${td}">${d.turAd}</td><td style="${sag}">${d.sayfa || 0}</td><td style="${sag}">${d.okunan || 0}</td><td style="${td}">${kacis(d.hata || (DURUM[d.durum] || DURUM.bekliyor)[1])}</td></tr>`).join('')}</table></div>`;
      const b = document.getElementById('belge'); if (!b) return toast('Rapor hazırlanamadı'); b.innerHTML = `<div class="dosyaBaski" translate="no">${html}</div>`;
      toast('Yazdırma ekranında "PDF olarak kaydet"i seç'); setTimeout(() => yazdir(is.ad + ' maliyet raporu'), 80);
    }
    async function excelAl(){
      const DS = await import('./dosyalar.mjs'), H = hesapla(is.kalemler || [], is.ayar), o = H.ozet, a = is.ayar;
      const kalem = [['No', 'Poz', 'İşin cinsi', 'Birim', 'Keşif miktarı', 'Fire %', 'Satın alma miktarı', 'Malzeme birim fiyatı', 'İşçilik birim fiyatı', 'Montaj dahil', 'Malzeme tutarı', 'İşçilik tutarı', 'Toplam', 'Durum', 'Miktarın kaynağı', 'Fiyatın kaynağı', 'Fiyat tarihi']];
      H.satirlar.forEach((s, i) => { const k = is.kalemler[i], f = s.fiyat || {}; kalem.push([i + 1, s.poz, s.ad, s.birim, s.miktar, k.fire ? k.fire * 100 : 0, s.alimMiktar, f.malzeme ?? '', f.iscilik ?? '', f.montajli ? 'evet' : '', s.malzeme ?? '', s.iscilik ?? '', s.toplam ?? '', s.durum, s.kaynak ? `${s.kaynak.dosya} › ${s.kaynak.sayfa} › satır ${s.kaynak.satir}` : 'elle', f.kaynak || '', f.tarih || '']); });
      const ozet = [['İhale çalışması', is.ad], ['Tarih', new Date().toLocaleDateString('tr-TR')], [], ['Malzeme', o.malzeme], ['İşçilik', o.iscilik], ['Diğer giderler', o.diger], ...(a.diger || []).map(d => ['  ' + d.ad, d.tutar]), ['Maliyet', o.maliyet], [`Genel gider %${a.genelGider || 0}`, o.genelGider], [`Kâr %${a.kar || 0}`, o.kar], ['Teklif (KDV hariç)', o.teklif], [`KDV %${a.kdv || 0}`, o.kdv], ['Genel toplam', o.genel], [],
        ['Kalem sayısı', o.kalem], ['Hesaplanan', o.hesaplanan], ['Fiyat bekleyen', o.fiyatsiz], ['Miktarı olmayan', o.miktarsiz], ['Birimi uyuşmayan', o.birimUyusmaz], [],
        ['Not', o.tam ? 'Bütün kalemler hesaplandı.' : 'TOPLAM EKSİKTİR: hesaplanmayan kalemler toplama girmemiştir.'], ['Not', 'Miktarlar hazır keşiften alınmıştır; çizime göre denetlenmemiştir.'], ['Not', 'Firma maliyet çalışmasıdır; idarenin yaklaşık maliyeti değildir.']];
      const dosya = [['Dosya', 'Tür', 'Boyut', 'Sayfa/bölüm', 'Okunan', 'Taranmış (okunmadı)', 'Okunamayan', 'Durum', 'Konum']];
      for (const d of D) dosya.push([d.ad, d.turAd, BOYUT(d.boyut), d.sayfa || 0, d.okunan || 0, d.taranmis || 0, d.okunamayan || 0, d.hata || (DURUM[d.durum] || DURUM.bekliyor)[1], d.yol]);
      const sart = [['Tür', 'Başlık', 'Özet', 'Dosya', 'Sayfa', 'Belgeden alıntı']]; for (const b of is.bulgular || []) sart.push([TUR_AD[b.tur] || b.tur, b.baslik, b.ozet, b.dosya, b.sayfa, b.alinti]);
      if (is.gider) ozet.push([], ['Şartname incelemesi: sayfa', is.gider.sayfa], ['Şartname incelemesi: yapay zekâ gideri (TL)', is.gider.tl]);
      const veri = await DS.excelYap([{ad: 'Özet', r: ozet}, {ad: 'Maliyet cetveli', r: kalem}, ...(sart.length > 1 ? [{ad: 'Şartlar', r: sart}] : []), {ad: 'Dosya dökümü', r: dosya}]);
      await DS.paylas(veri, is.ad.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 60) + ' maliyet.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }

    /* ---------- şartlar: Necmettin şartname sayfalarını okur; her bulgu sayfadan alıntısıyla gelir ---------- */
    const TUR_AD = {kapsam: 'İş kapsamı', sure: 'Süre ve tarihler', odeme: 'Ödeme ve hakediş', teminat: 'Teminat', ceza: 'Ceza ve kesinti', yeterlilik: 'Yeterlilik ve belgeler', teknik: 'Teknik şart', fiyatfarki: 'Fiyat farkı', sorumluluk: 'Yüklenici sorumluluğu', risk: 'Riskli madde'};
    const cihaz = () => { let c = depo.al('cihazId', ''); if (!c){ c = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); depo.koy('cihazId', c); } return c; };
    const paketAd = () => depo.al('abone', false) || (depo.al('kodBitis', 0) || 0) > Date.now() ? 'vip' : Paket && Paket.kalanGun > 0 ? 'deneme' : 'ucretsiz';
    // incelenecek sayfalar: PDF, Word ve yazı dosyalarının okunmuş, henüz incelenmemiş sayfaları (keşif Excel'i ayrı okunur)
    async function bekleyenSayfalar(){
      const L = []; is.incelenen = is.incelenen || {};
      for (const d of D){ if (!['pdf', 'word', 'yazi'].includes(d.tur)) continue; const gor = new Set(is.incelenen[d.id] || []);
        for (const x of await VT.sayfaDurum(d.id)) if (x.durum === 'okundu' && x.uz > 40 && !gor.has(x.no)) L.push({d, no: x.no, uz: x.uz}); }
      return L;
    }
    async function sartIncele(){
      if (calisan) return toast('Başka bir işlem sürüyor'); if (!navigator.onLine) return toast('İnternet yok');
      calisan = id; dur = false; let hataMesaj = '';
      try {
        let B = await bekleyenSayfalar(); const toplam = B.length; let biten = 0, tekTek = 0; // tekTek: kesilen gruptan tek tek gönderilecek kalan sayfa sayısı
        while (B.length && !durMu()){
          // bir istek: aynı dosyadan, en çok 6 sayfa ve 12.000 karakter (cevap yarıda kesilmesin diye küçük tutulur)
          const d = B[0].d, parca = []; let uz = 0;
          for (const x of B){ if (x.d !== d || parca.length >= (tekTek ? 1 : 6) || (parca.length && uz + x.uz > 12000)) break; parca.push(x); uz += x.uz; }
          const sayfalar = []; for (const x of parca){ const s = await VT.al('sayfa', [d.id, x.no]); sayfalar.push({no: x.no, metin: (s.metin || '').slice(0, 14000)}); }
          durumYaz(`Şartlar okunuyor: ${biten}/${toplam} sayfa (${d.ad})`);
          const kontrol = new AbortController(), zaman = setTimeout(() => kontrol.abort(), 90000);
          let r, j;
          try {
            r = await fetch(SUNUCU + '/ihale/incele', {method: 'POST', signal: kontrol.signal, headers: {'Content-Type': 'application/json', 'X-Cihaz': cihaz()}, body: JSON.stringify({paket: paketAd(), dosya: d.ad, sayfalar})});
            j = await r.json();
          } finally { clearTimeout(zaman); }
          if (!r.ok){ hataMesaj = j.hata || 'Şartname incelemesi şu an cevap veremedi'; break; }
          const g = is.gider = is.gider || {cagri: 0, sayfa: 0, giris: 0, cikis: 0, tl: 0, atilan: 0};
          g.cagri++; if (!(j.kesildi && parca.length > 1)) g.sayfa += parca.length; g.giris += j.giris || 0; g.cikis += j.cikis || 0; g.tl = Math.round((g.tl + (j.maliyet || 0)) * 100) / 100; g.atilan += j.atilan || 0;
          if (j.kesildi && parca.length > 1) await isKaydet();
          // cevap yarıda kesildiyse bu sayfalar incelenmiş SAYILMAZ: aynı sayfalar tek tek yeniden gönderilir; tek sayfa da kesilirse sayfa "eksik incelendi" diye işaretlenir
          if (j.kesildi && parca.length > 1){ tekTek = parca.length; continue; }
          if (j.kesildi){ is.kesik = [...(is.kesik || []), {dosya: d.ad, sayfa: parca[0].no}]; }
          if (tekTek) tekTek--;
          is.bulgular = [...(is.bulgular || []), ...(j.bulgular || [])];
          is.incelenen[d.id] = [...(is.incelenen[d.id] || []), ...parca.map(x => x.no)];
          await isKaydet(); biten += parca.length; B = B.slice(parca.length); if (!durMu() && sekme === 'sart') ciz();
        }
      } catch(e){ hataMesaj = 'Bağlantı kesildi; kaldığı yerden sürdürebilirsin'; }
      finally { calisan = null; }
      durumYaz(''); if (hataMesaj) toast(hataMesaj); if (!durMu()) ciz();
    }
    async function sartSekme(){
      const B = is.bulgular || [], bek = await bekleyenSayfalar(), g = is.gider, okunan = Object.values(is.incelenen || {}).reduce((t, x) => t + x.length, 0);
      const okunmayan = D.filter(d => ['pdf', 'resim'].includes(d.tur)).reduce((t, d) => t + (d.taranmis || 0) + (d.okunamayan || 0), 0);
      if (sekme !== 'sart') return;
      ic.innerHTML = `<p class="not">Necmettin şartname sayfalarını okur; maliyeti ve riski etkileyen hükümleri sayfa numarası ve belgeden alıntısıyla çıkarır. Alıntısı belgede bulunmayan bulgu gösterilmez.</p>
        <div class="kart" style="margin:8px 0;background:${!bek.length && okunan && !okunmayan ? '#eefaf0' : '#fff8e6'}"><b>${okunan} sayfa incelendi${bek.length ? ` · ${bek.length} sayfa bekliyor` : ''}</b>
          <div class="not" style="margin-top:4px">${okunmayan ? `<b>${okunmayan} taranmış ya da okunamayan sayfa incelenemez</b> (önce Dosyalar sekmesinden okut). ` : ''}${(is.kesik || []).length ? `<b>${is.kesik.length} sayfa eksik incelendi</b> (${is.kesik.slice(0, 6).map(k => kacis(k.dosya) + ' s.' + k.sayfa).join(', ')}): bu sayfaları kendin oku. ` : ''}${g ? `${g.cagri} istek · bu çalışmanın yapay zekâ gideri ${tl(g.tl)}${g.atilan ? ` · alıntısı doğrulanamayan ${g.atilan} bulgu atıldı` : ''}. ` : ''}Bulgular bir ön inceleme içindir; teklif vermeden önce belgeyi kendin de oku.</div>
          ${bek.length ? `<button class="dugme tam" id="sI" style="margin-top:8px">${okunan ? 'Kalan' : ''} ${bek.length} sayfayı Necmettin'e incelet</button>` : ''}</div>
        ${Object.keys(TUR_AD).filter(t => B.some(b => b.tur === t)).map(t => `<h3>${TUR_AD[t]}</h3><div class="liste">${B.filter(b => b.tur === t).sort((a, b) => a.dosya.localeCompare(b.dosya, 'tr') || a.sayfa - b.sayfa).map(b => `<div class="is" style="cursor:default"><div><b>${kacis(b.baslik)}</b><div style="margin:3px 0">${kacis(b.ozet)}</div><div class="not" style="margin:0"><span translate="no">${kacis(b.dosya)} › sayfa ${b.sayfa}</span><br><i translate="no">“${kacis(b.alinti)}”</i></div></div></div>`).join('')}</div>`).join('') || (okunan ? '<p class="not">İncelenen sayfalarda maliyeti ya da riski etkileyen hüküm bulunmadı.</p>' : '')}`;
      const b = ic.querySelector('#sI'); if (b) b.onclick = () => { if (paketAd() === 'ucretsiz') return kilit('Şartname incelemesi'); b.disabled = true; sartIncele(); };
    }

    function ciz(){ kok.querySelectorAll('[data-sk]').forEach(b => b.style.background = b.dataset.sk === sekme ? '#fff3df' : ''); (sekme === 'dosya' ? dosyaSekme : sekme === 'sart' ? sartSekme : sekme === 'kalem' ? kalemSekme : ozetSekme)(); }
    ciz(); oku();
  }
  return {liste, ac};
}

