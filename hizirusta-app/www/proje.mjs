// HızırUsta — Projeler: proje listesi ve çizim görüntüleyici (26 Kasım 2026).
// DXF telefonda açılır; DWG sunucuda çizim verisine çevrilir (DWG_SUNUCU). Projeler ve notlar telefonda (IndexedDB) saklanır.
import * as D from './dxf.mjs';
import * as T from './tarama.mjs';
import * as A from './arsiv.mjs';

export const DWG_SUNUCU = 'https://hizirusta-dwg.guclu-limited.workers.dev/cevir';
const DWG_KOK = DWG_SUNUCU.replace(/\/cevir$/, '');
const SUNUCU_SURUM = 2; // sunucu güçlendikçe artar: eski sürümde açılamayan çizimler yeniden denenir
const DWG_ONBELLEK_BEKLEME_MS = 600;
const AYNI_ANDA = 2;    // arka planda aynı anda çevrilen çizim sayısı (6 iken bellek ve ağ baskısı yapıyor, dokunulan çizimi bekletiyordu)
const AG_HATASI = e => !!e && ['INTERNET', 'SUNUCU_YOK'].includes(e.message); // bağlantı yokluğu dosya hatası değildir
// dosyanın özeti: sunucu aynı dosyayı daha önce çevirdiyse sonuç yüklemeden gelir
async function dosyaOzeti(f){ try { if (!crypto.subtle) return null; const h = await crypto.subtle.digest('SHA-256', await f.arrayBuffer()); return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join(''); } catch(e){ return null; } }

async function sunucudaHazirDwg(oz){
  const denetim = new AbortController();
  const zaman = setTimeout(() => denetim.abort(), DWG_ONBELLEK_BEKLEME_MS);
  try {
    const r = await fetch(DWG_KOK + '/sonuc/' + oz, {signal: denetim.signal});
    if (r.ok){
      // Süre sınırı önbelleğin bulunmasına kadar geçerli. Büyük hazır çizimi kesme.
      clearTimeout(zaman);
      const j = await r.json();
      if (!j.hata) return j;
    }
  } catch(e){ /* önbellek yanıt vermezse doğrudan dönüştür */ }
  finally { clearTimeout(zaman); }
  return null;
}

function dwgGonder(dosya, durum){
  return new Promise((ok, no) => {
    const istek = new XMLHttpRequest();
    istek.open('POST', DWG_SUNUCU);
    istek.responseType = 'json';
    istek.setRequestHeader('Content-Type', 'application/octet-stream');
    istek.setRequestHeader('X-HU', '1');
    istek.upload.onprogress = e => durum('DWG yükleniyor…', e.lengthComputable ? e.loaded / e.total : null);
    istek.upload.onload = () => durum('Çizim dönüştürülüyor…');
    istek.onprogress = e => durum('Çizim indiriliyor…', e.lengthComputable ? e.loaded / e.total : null);
    istek.onload = () => ok({ok: istek.status >= 200 && istek.status < 300, veri: istek.response});
    istek.onerror = istek.onabort = () => no(new Error('SUNUCU_YOK'));
    durum('DWG yükleniyor…', 0);
    istek.send(dosya);
  });
}

function yuklemeDurumu(kutu){
  const durum = kutu.querySelector('[data-durum]');
  const cubuk = kutu.querySelector('progress');
  const oran = kutu.querySelector('[data-oran]');
  return (metin, pay = null) => {
    durum.textContent = metin;
    if (pay === null || !Number.isFinite(pay)){
      cubuk.removeAttribute('value');
      oran.textContent = '';
      return;
    }
    const yuzde = Math.min(100, Math.max(0, Math.floor(pay * 100)));
    cubuk.value = yuzde;
    oran.textContent = `% ${yuzde}`;
  };
}

const YUKLEME_CUBUGU = '<div style="display:flex;align-items:center;gap:10px"><progress max="100" aria-label="Dosya aktarımı" style="width:100%;height:14px;accent-color:#ff9f1c"></progress><strong data-oran></strong></div>';

/* ---------- depo (IndexedDB) ---------- */
const VT = {
  db: null,
  ac(){ return this.db || (this.db = new Promise((ok, no) => { const r = indexedDB.open('hizirusta-projeler', 3);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const n of ['ozet', 'veri', 'dosya']) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, {keyPath: 'id'});
      r.transaction.objectStore('ozet').createIndex('dwgOzeti', 'oz');
    };
    r.onsuccess = () => {
      const d = r.result;
      d.onversionchange = () => { d.close(); this.db = null; };
      ok(d);
    };
    r.onerror = () => { this.db = null; no(r.error); }; })); },
  async is(depo, kip, f){ const d = await this.ac(); return new Promise((ok, no) => { const t = d.transaction(depo, kip), s = t.objectStore(depo), r = f(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); }); },
  liste(){ return this.is('ozet', 'readonly', s => s.getAll()); },
  dwgAdaylari(oz){ return this.is('ozet', 'readonly', s => s.index('dwgOzeti').getAll(oz)); },
  ozetAl(id){ return this.is('ozet', 'readonly', s => s.get(id)); },
  ozet(o){ return this.is('ozet', 'readwrite', s => s.put(o)); },
  veri(id){ return this.is('veri', 'readonly', s => s.get(id)); },
  veriKoy(v){ return this.is('veri', 'readwrite', s => s.put(v)); },
  dosya(id){ return this.is('dosya', 'readonly', s => s.get(id)); },
  dosyaKoy(v){ return this.is('dosya', 'readwrite', s => s.put(v)); },
  async hamDosyayiSakla(id, blob, onbellek){
    if (!onbellek || await this.is('dosya', 'readonly', s => s.getKey(id)) === undefined){
      await this.dosyaKoy({id, blob, ham: 1});
    }
  },
  async sil(id){ await this.is('ozet', 'readwrite', s => s.delete(id)); await this.is('veri', 'readwrite', s => { s.delete(IDBKeyRange.bound(id + '#', id + '#\uffff')); return s.delete(id); }); await this.is('dosya', 'readwrite', s => s.delete(id)); }
};

// PDF projeleri: sayfa resim olarak arkaya konur, ölçüm ve notlar aynı araçlarla yapılır (pdf.js, Apache 2.0)
let _pj = null;
async function PDFJS(){ if (!_pj){ _pj = await import('./vendor/pdfjs/pdf.min.mjs'); _pj.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href; } return _pj; }
async function resimKucult(f, en = 1280){
  const u = URL.createObjectURL(f);
  try { const i = await new Promise((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = no; m.src = u; });
    const k = Math.min(1, en / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .75); } finally { URL.revokeObjectURL(u); }
}
const YOL = new WeakMap(); // çizim -> renk başına Path2D (IndexedDB'ye yazılmaz)
const BOYUT = n => n > 1048576 ? (n / 1048576).toFixed(2).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const TARIH = t => new Date(t).toLocaleString('tr-TR', {year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'});

export function kur(o){
  const {ekran, toast, perde, kacis, sayi, depo, hesapAc, Reklam, geri, Paket, teklifeAktar, yazdir} = o;
  const $ = s => document.querySelector(s);
  let sekme = 'son', arama = '', acikKlasor = null, secim = null; // secim: Set(proje kimliği) ya da null

  /* ---------- proje listesi: arşivden gelenler tek klasör olarak görünür ---------- */
  const kutuStil = 'width:96px;height:68px;border-radius:8px;display:grid;place-items:center;font-weight:800;flex:none;text-align:center';
  function onizleme(p){
    if (p.tur === 'pdf') return `<div style="${kutuStil};background:#fde8e6;color:#c0392b">PDF</div>`;
    if (p.tur === 'ham') return `<div style="${kutuStil};background:#eef5ff;color:#1673e6;font-size:12px;font-weight:700">${p.hata ? 'Açılamadı<br><small>dokun, tekrar dene</small>' : 'Hazırlanıyor…'}</div>`;
    return `<img src="${p.resim || ''}" alt="" style="width:96px;height:68px;object-fit:cover;border-radius:8px;background:#000;flex:none">`;
  }
  const isaret = on => `<span style="width:24px;height:24px;border-radius:7px;border:2px solid ${on ? '#ff9f1c' : '#c9ccd3'};background:${on ? '#ff9f1c' : '#fff'};color:#fff;display:grid;place-items:center;font-weight:900;flex:none">${on ? '✓' : ''}</span>`;
  async function projeler(){
    let liste = [];
    try { liste = await VT.liste(); } catch(e){}
    liste.sort((a, b) => (b.acilis || b.tarih) - (a.acilis || a.tarih));
    if (liste.some(p => p.tur === 'ham' && (!p.hata || p.hataSurum !== SUNUCU_SURUM))) setTimeout(arkaPlan, 0);
    const uyar = p => !arama || (p.ad + ' ' + (p.klasor || '')).toLocaleLowerCase('tr').includes(arama);
    // satırlar: klasör içindeysek o klasörün dosyaları; değilsek klasörler tek satır + tek dosyalar
    let satir = [];
    if (acikKlasor){
      satir = liste.filter(p => p.klasor === acikKlasor && (sekme === 'son' || p.fav) && uyar(p)).map(p => ({p}));
    } else {
      const klasorler = new Map();
      for (const p of liste){
        if (p.klasor){ let k = klasorler.get(p.klasor); if (!k){ k = {klasor: p.klasor, ogeler: []}; klasorler.set(p.klasor, k); satir.push(k); } k.ogeler.push(p); }
        else satir.push({p});
      }
      satir = satir.filter(x => x.p ? (sekme === 'son' || x.p.fav) && uyar(x.p) : (sekme === 'son' || x.ogeler.some(p => p.fav)) && x.ogeler.some(uyar));
    }
    const kimlikler = x => x.p ? [x.p.id] : x.ogeler.map(p => p.id);
    const seciliMi = x => secim && kimlikler(x).every(id => secim.has(id));
    const klasorSatiri = (x, i) => {
      const cizim = x.ogeler.filter(p => p.tur !== 'pdf'), hazir = cizim.filter(p => p.tur !== 'ham').length, pdf = x.ogeler.length - cizim.length;
      const boyut = x.ogeler.reduce((t, p) => t + (p.boyut || 0), 0), son = Math.max(...x.ogeler.map(p => p.acilis || p.tarih));
      const resim = (x.ogeler.find(p => p.resim) || {}).resim;
      return `<div class="kart pr" data-i="${i}" style="display:flex;gap:12px;padding:10px;align-items:center;cursor:pointer;margin-bottom:8px">
        ${secim ? isaret(seciliMi(x)) : ''}
        <div style="position:relative;flex:none">${resim ? `<img src="${resim}" alt="" style="width:96px;height:68px;object-fit:cover;border-radius:8px;background:#000;opacity:.85">` : `<div style="${kutuStil};background:#fff3df;font-size:30px">📁</div>`}<span style="position:absolute;left:4px;bottom:4px;background:#fff;border-radius:6px;padding:0 5px;font-size:13px">📁</span></div>
        <div style="flex:1;min-width:0"><b style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:15px">${x.ogeler.some(p => p.fav) ? '★ ' : ''}${kacis(x.klasor)}</b>
        <span class="not" style="margin:2px 0 0;display:block">${cizim.length} çizim${pdf ? ', ' + pdf + ' PDF' : ''}${hazir < cizim.length ? ` · ${hazir}/${cizim.length} hazır` : ''} · ${TARIH(son)} · ${BOYUT(boyut)}</span></div>
        ${secim ? '' : `<button class="pMenu" data-i="${i}" aria-label="Menü" style="border:0;background:none;color:var(--soluk);font-size:22px;padding:6px 8px">⋮</button>`}</div>`;
    };
    const dosyaSatiri = (x, i) => { const p = x.p; return `<div class="kart pr" data-i="${i}" style="display:flex;gap:12px;padding:10px;align-items:center;cursor:pointer;margin-bottom:8px">
        ${secim ? isaret(seciliMi(x)) : ''}${onizleme(p)}
        <div style="flex:1;min-width:0"><b style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:15px">${p.fav ? '★ ' : ''}${kacis(p.ad)}</b>
        <span class="not" style="margin:2px 0 0;display:block">${p.tur === 'pdf' ? 'PDF · ' : ''}${p.klasor && !acikKlasor ? '📁 ' + kacis(p.klasor) + ' · ' : ''}${TARIH(p.acilis || p.tarih)} · ${BOYUT(p.boyut || 0)}</span></div>
        ${secim ? '' : `<button class="pMenu" data-i="${i}" aria-label="Menü" style="border:0;background:none;color:var(--soluk);font-size:22px;padding:6px 8px">⋮</button>`}</div>`; };
    const klasorOgeleri = acikKlasor ? liste.filter(p => p.klasor === acikKlasor) : [];
    ekran.innerHTML = `<button class="geri">‹ ${acikKlasor ? 'Projeler' : 'Hesaplar'}</button>
    <div class="kart" style="padding:12px 14px">${acikKlasor ? `<h2 style="margin:0;word-break:break-word">📁 ${kacis(acikKlasor)}</h2>
        <p class="alt-baslik" style="margin:4px 0 0">${klasorOgeleri.filter(p => p.tur !== 'pdf').length} çizim, ${klasorOgeleri.filter(p => p.tur === 'pdf').length} PDF</p>
        <div class="secenekler" style="grid-template-columns:1fr 1fr;margin-top:10px"><button id="kIncele" style="background:#fff3df;border-color:#ff9f1c;font-weight:700">🔍 Klasörün tamamını incele</button><button id="kKesif">📋 Keşif ve maliyet</button></div>`
      : `<div style="display:flex;align-items:center;gap:10px"><h2 style="flex:1;margin:0">Projeler</h2><button class="dugme" id="pAc" style="padding:9px 14px">+ Proje aç</button></div>`}
      <div class="secenekler" style="grid-template-columns:1fr 1fr 1fr;margin-top:12px"><button data-sekme="son" class="${sekme === 'son' ? 'on' : ''}">Son açılanlar</button><button data-sekme="fav" class="${sekme === 'fav' ? 'on' : ''}">★ Favoriler</button><button id="pSec" class="${secim ? 'on' : ''}">${secim ? 'Seçimi bitir' : '☑ Seç'}</button></div>
      <input id="pAra" placeholder="${acikKlasor ? 'Klasörde ara' : 'Projelerde ara'}" value="${kacis(arama)}" style="margin-top:10px">
      <input type="file" id="pDosya" accept=".dwg,.dxf,.pdf,.rar,.zip,application/acad,image/vnd.dwg,application/dxf,image/vnd.dxf,application/pdf,application/zip,application/x-rar-compressed,application/vnd.rar,application/octet-stream" hidden></div>
    ${secim ? `<div class="kart" style="padding:10px 12px;display:flex;align-items:center;gap:8px;position:sticky;top:6px;z-index:5;border-color:#ff9f1c"><b style="flex:1">${secim.size} seçildi</b><button class="dugme ikincil" id="sTum" style="padding:8px 10px">Tümü</button><button class="dugme ikincil" id="sKesif" style="padding:8px 10px" ${secim.size ? '' : 'disabled'}>📋 Keşif</button><button class="dugme" id="sSil" style="padding:8px 10px;background:var(--kotu);color:#fff" ${secim.size ? '' : 'disabled'}>🗑 Sil</button></div>` : ''}
    <div id="pListe">${satir.length ? satir.map((x, i) => x.p ? dosyaSatiri(x, i) : klasorSatiri(x, i)).join('')
      : `<div class="kart bos">${sekme === 'fav' ? 'Favori proje yok.' : arama ? 'Aramaya uyan proje yok.' : 'Henüz proje yok. "+ Proje aç" ile telefondaki DWG, DXF, PDF ya da RAR/ZIP proje arşivini seç.'}</div>`}</div>`;
    ekran.querySelector('.geri').onclick = () => { if (acikKlasor){ acikKlasor = null; arama = ''; secim = null; projeler(); } else geri(); };
    const pa = $('#pAc'); if (pa) pa.onclick = () => $('#pDosya').click();
    $('#pDosya').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) girdi(f); };
    $('#pAra').oninput = e => { arama = e.target.value.toLocaleLowerCase('tr'); clearTimeout(projeler._z); projeler._z = setTimeout(() => { projeler().then(() => { const a = $('#pAra'); a.focus(); a.setSelectionRange(a.value.length, a.value.length); }); }, 250); };
    ekran.querySelectorAll('[data-sekme]').forEach(b => b.onclick = () => { sekme = b.dataset.sekme; projeler(); });
    $('#pSec').onclick = () => { secim = secim ? null : new Set(); projeler(); };
    if (acikKlasor){ $('#kIncele').onclick = () => inceleAc(acikKlasor); $('#kKesif').onclick = () => kesifAc(klasorOgeleri.map(p => p.id), acikKlasor); }
    if (secim){
      $('#sTum').onclick = () => { const hepsi = satir.flatMap(kimlikler); const tumu = hepsi.every(id => secim.has(id)); hepsi.forEach(id => tumu ? secim.delete(id) : secim.add(id)); projeler(); };
      $('#sKesif').onclick = () => { const ids = [...secim]; kesifAc(ids, ids.length === 1 ? (liste.find(p => p.id === ids[0]) || {}).ad : ids.length + ' seçili proje'); };
      $('#sSil').onclick = () => topluSil([...secim], liste);
    }
    ekran.querySelectorAll('.pr').forEach(k => k.onclick = e => {
      if (e.target.closest('.pMenu')) return;
      const x = satir[+k.dataset.i];
      if (secim){ const ids = kimlikler(x), hepsi = ids.every(id => secim.has(id)); ids.forEach(id => hepsi ? secim.delete(id) : secim.add(id)); const y = scrollY; return projeler().then(() => scrollTo(0, y)); }
      if (x.p) return ac(x.p.id);
      acikKlasor = x.klasor; arama = ''; projeler();
    });
    ekran.querySelectorAll('.pMenu').forEach(b => b.onclick = () => { const x = satir[+b.dataset.i]; x.p ? menu(x.p) : klasorMenu(x.klasor, x.ogeler); });
    if (!secim) scrollTo(0, 0);
  }
  function topluSil(ids, liste){
    const adlar = ids.map(id => (liste.find(p => p.id === id) || {}).ad).filter(Boolean);
    perde(`<h2>${ids.length} proje silinsin mi?</h2><p class="alt-baslik">${kacis(adlar.slice(0, 5).join(', '))}${adlar.length > 5 ? ` ve ${adlar.length - 5} proje daha` : ''} ve üzerlerindeki notlar bu telefondan kalıcı olarak silinir. Telefondaki asıl dosyalara dokunulmaz.</p><div class="yanyana"><button class="dugme" id="sE" style="background:var(--kotu);color:#fff">Sil</button><button class="dugme ikincil" id="sH">Vazgeç</button></div>`, (q, k2) => {
      q.querySelector('#sE').onclick = async () => { k2(); for (const id of ids) await VT.sil(id).catch(() => {}); secim = null;
        if (acikKlasor && !(await VT.liste()).some(p => p.klasor === acikKlasor)) acikKlasor = null;
        projeler(); toast(ids.length + ' proje silindi'); };
      q.querySelector('#sH').onclick = k2; });
  }
  function klasorMenu(klasor, ogeler){
    const fav = ogeler.some(p => p.fav);
    perde(`<h2 style="word-break:break-word">📁 ${kacis(klasor)}</h2><p class="alt-baslik">${ogeler.length} dosya</p><div class="secenekler" style="grid-template-columns:1fr">
      <button data-m="ac">Aç</button><button data-m="incele">🔍 Klasörün tamamını incele</button><button data-m="kesif">📋 Keşif ve maliyet</button><button data-m="fav">${fav ? '☆ Favorilerden çıkar' : '★ Favorilere ekle'}</button><button data-m="ad">Yeniden adlandır</button><button data-m="sil" style="color:var(--kotu)">Klasörü sil</button></div>`, (pp, kapat) => {
      pp.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
        const m = b.dataset.m; kapat();
        if (m === 'ac'){ acikKlasor = klasor; arama = ''; return projeler(); }
        if (m === 'incele') return inceleAc(klasor);
        if (m === 'kesif') return kesifAc(ogeler.map(p => p.id), klasor);
        if (m === 'fav'){ for (const p of ogeler){ p.fav = !fav; await VT.ozet(p); } return projeler(); }
        if (m === 'ad') return perde(`<h2>Klasörü yeniden adlandır</h2><input id="yAd" value="${kacis(klasor)}"><div class="yanyana"><button class="dugme tam" id="yK">Kaydet</button></div>`, (q, k2) => {
          q.querySelector('#yK').onclick = async () => { const v = q.querySelector('#yAd').value.trim(); if (v){ for (const p of ogeler){ p.klasor = v; await VT.ozet(p); } } k2(); projeler(); }; });
        if (m === 'sil') return topluSil(ogeler.map(p => p.id), ogeler);
      });
    });
  }
  function menu(p){
    perde(`<h2 style="word-break:break-word">${kacis(p.ad)}</h2><div class="secenekler" style="grid-template-columns:1fr">
      <button data-m="ac">Aç</button>${p.tur === 'pdf' ? '' : '<button data-m="kesif">📋 Keşif ve maliyet</button>'}<button data-m="fav">${p.fav ? '☆ Favorilerden çıkar' : '★ Favorilere ekle'}</button><button data-m="ad">Yeniden adlandır</button><button data-m="sil" style="color:var(--kotu)">Sil</button></div>`, (pp, kapat) => {
      pp.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
        const m = b.dataset.m; kapat();
        if (m === 'ac') return ac(p.id);
        if (m === 'kesif') return kesifAc([p.id], p.ad);
        if (m === 'fav'){ p.fav = !p.fav; await VT.ozet(p); return projeler(); }
        if (m === 'ad') return perde(`<h2>Yeniden adlandır</h2><input id="yAd" value="${kacis(p.ad)}"><div class="yanyana"><button class="dugme tam" id="yK">Kaydet</button></div>`, (q, k2) => {
          q.querySelector('#yK').onclick = async () => { const v = q.querySelector('#yAd').value.trim(); if (v){ p.ad = v; await VT.ozet(p); } k2(); projeler(); }; });
        if (m === 'sil') return topluSil([p.id], [p]);
      });
    });
  }

  /* ---------- dosya içe alma: DXF telefonda, DWG sunucuda ---------- */
  /** DWG/DXF dosyasını hazırlar; görüntüleyici için proje ve çizim verisini birlikte döndürür. */
  async function donustur(f, durum = () => {}, ek = {}, resimErtele = false){
    const bas = new Uint8Array(await f.slice(0, 6).arrayBuffer()), imza = String.fromCharCode(...bas);
    let d;
    let oz = null;
    if (imza.startsWith('AC10')){
      oz = await dosyaOzeti(f);
      // Aynı dosya daha önce hazırlandıysa telefondaki kayıt açılır: sunucuya gidilmez, internet gerekmez.
      if (oz && !ek.id){
        const adaylar = await VT.dwgAdaylari(oz).catch(() => []);
        for (const p of adaylar){
          if (p.tur === 'ham' || p.tur === 'pdf') continue;
          const v = await VT.veri(p.id).catch(() => null);
          if (v?.d) return {p, v, onbellek: true};
        }
      }
      if (!navigator.onLine) throw new Error('INTERNET');
      durum('Hazır çizim kontrol ediliyor…');
      if (oz) d = await sunucudaHazirDwg(oz);
      if (!d){
        const r = await dwgGonder(f, durum);
        const j = r.veri || {hata: 'SUNUCU'};
        if (!r.ok || j.hata) throw new Error(j.hata === 'DWG_DEGIL' ? 'BICIM' : j.hata === 'BOYUT' ? 'BOYUT' : j.hata === 'CEVRILEMEDI' ? 'BOZUK' : 'SUNUCU');
        d = j;
      }
      durum('Çizim ekrana hazırlanıyor…');
    } else {
      durum('DXF okunuyor…');
      d = D.dxfOku(await f.text());
    }
    const id = ek.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const p = {id, ad: f.name.replace(/\.(dwg|dxf)$/i, ''), boyut: f.size, tarih: Date.now(), acilis: Date.now(), fav: false, ...ek, ...(oz ? {oz} : {})};
    if (!resimErtele) p.resim = kucukResim(d);
    delete p.tur;
    const eski = ek.id ? await VT.veri(id).catch(() => null) : null;
    const v = {id, d, notlar: (eski && eski.notlar) || [], ...(eski && eski.kal ? {kal: eski.kal} : {})};
    await VT.veriKoy(v); await VT.ozet(p);
    return {p, v};
  }
  /* ---------- çevrilmemiş (ham) çizimler: arşivden gelir, dokununca ya da arka planda çevrilir ---------- */
  async function hamKaydet(ad, veri, ek = {}){
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await VT.dosyaKoy({id, blob: new Blob([veri])});
    await VT.ozet({id, ad: ad.replace(/\.(dwg|dxf)$/i, ''), dosyaAdi: ad, tur: 'ham', boyut: veri.byteLength ?? veri.size, tarih: Date.now(), acilis: Date.now(), fav: false, ...ek});
    return id;
  }
  const cevriliyor = new Map();
  function hamCevir(p, durum = () => {}){
    const suren = cevriliyor.get(p.id);
    if (suren){
      suren.dinleyenler.add(durum);
      if (suren.son) durum(...suren.son);
      return suren.is;
    }
    const kayit = {dinleyenler: new Set([durum]), son: null};
    const bildir = (...ilerleme) => {
      kayit.son = ilerleme;
      for (const dinleyen of kayit.dinleyenler) dinleyen(...ilerleme);
    };
    const is = (async () => {
      const v = await VT.dosya(p.id); if (!v) throw new Error('YOK');
      const ek = {...p}; delete ek.tur; delete ek.dosyaAdi; delete ek.resim;
      await donustur(new File([v.blob], p.dosyaAdi || p.ad + '.dwg'), bildir, ek);
      // asıl dosya saklanır: sunucu geliştikçe (ör. sembol sayımı) çizim yeniden hazırlanabilir
    })();
    kayit.is = is;
    cevriliyor.set(p.id, kayit); is.finally(() => cevriliyor.delete(p.id)).catch(() => {});
    return is;
  }
  let arkaCalisiyor = false;
  async function arkaPlan(){
    if (arkaCalisiyor) return; arkaCalisiyor = true;
    try {
      // önce açık klasörün çizimleri, küçük dosyalar önce (liste çabuk dolar)
      const sira = (await VT.liste()).filter(p => p.tur === 'ham' && (!p.hata || p.hataSurum !== SUNUCU_SURUM))
        .sort((a, b) => (b.klasor === acikKlasor) - (a.klasor === acikKlasor) || (a.boyut || 0) - (b.boyut || 0));
      let i = 0;
      const isci = async () => { while (i < sira.length){ const p = sira[i++];
        try { await hamCevir(p); } catch(e){ if (AG_HATASI(e) || !navigator.onLine){ i = sira.length; break; } // internet yok: kuyruk durur, çizim "açılamadı" diye işaretlenmez; bağlantı gelince devam eder
          p.hata = 1; p.hataSurum = SUNUCU_SURUM; await VT.ozet(p).catch(() => {}); }
        if (ekran.querySelector('#pListe') && !document.getElementById('cizici') && !document.querySelector('.kesif')) projeler().catch(() => {}); } };
      await Promise.all(Array.from({length: AYNI_ANDA}, isci));
    } finally { arkaCalisiyor = false; }
  }
  window.addEventListener('online', () => { arkaPlan().catch(() => {}); }); // bağlantı gelince bekleyen çizimler hazırlanır
  async function pdfKaydet(ad, veri, ek = {}){
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await VT.dosyaKoy({id, blob: new Blob([veri], {type: 'application/pdf'})});
    await VT.ozet({id, ad: ad.replace(/\.pdf$/i, ''), tur: 'pdf', boyut: veri.byteLength ?? veri.size, tarih: Date.now(), acilis: Date.now(), fav: false, ...ek});
    return id;
  }
  const HATA = e => ({INTERNET: 'DWG dosyası için internet bağlantısı gerekiyor.', SUNUCU_YOK: 'DWG çeviri hizmetine ulaşılamadı. Biraz sonra tekrar deneyin ya da dosyayı DXF olarak açın.',
    BICIM: 'Bu dosya tanınan bir DWG değil.', BOYUT: 'Dosya çok büyük (en fazla 40 MB).', BOZUK: 'Bu DWG dosyası okunamadı.', SUNUCU: 'DWG çevrilemedi. Biraz sonra tekrar deneyin.',
    DWG: 'Bu bir DWG dosyası.', VARLIK: 'Dosyada çizim bulunamadı.'}[e && e.message] || 'Dosya okunamadı. DWG, DXF, PDF, RAR veya ZIP olduğundan emin olun.');
  /** Dışarıdan gelen her dosyanın kapısı: arşiv, PDF ya da çizim. */
  async function girdi(f){
    if (await A.arsivMi(f)) return arsivIce(f);
    if (/\.pdf$/i.test(f.name)){ const id = await pdfKaydet(f.name, await f.arrayBuffer()); return ac(id); }
    return ice(f);
  }
  async function ice(f){
    const bekle = perde(`<h2>Proje açılıyor…</h2><p class="alt-baslik" data-durum role="status">${kacis(f.name)}</p>${YUKLEME_CUBUGU}`, () => {});
    bekle.onclick = null;
    const durum = yuklemeDurumu(bekle);
    try {
      const hazir = await donustur(f, durum, {}, true);
      const {id} = hazir.p;
      VT.hamDosyayiSakla(id, f, hazir.onbellek).catch(() => {});
      bekle.remove();
      await ac(id, undefined, hazir);
      if (!hazir.p.resim) arkaPlandaResim(hazir);
    }
    catch(e){ console.warn('proje acilamadi', e && e.message); bekle.remove(); toast(HATA(e)); }
  }
  async function arsivIce(f){
    const klasor = f.name.replace(/\.(rar|zip)$/i, '');
    const bekle = perde(`<h2>Proje arşivi açılıyor…</h2><p class="alt-baslik">${kacis(f.name)} · ${BOYUT(f.size)}</p><div style="height:10px;border-radius:99px;background:#f0e4d2;overflow:hidden;margin:14px 0 6px"><div id="aCubuk" style="height:100%;width:2%;background:linear-gradient(90deg,#ffb53c,#ff8a1f);border-radius:99px;transition:width .4s"></div></div>
      <div style="display:flex;justify-content:space-between;font-weight:700;font-size:14px"><span id="aYuzde">%0</span><span id="aKalan">Toplam süre hesaplanıyor…</span></div>
      <p id="aDurum" class="not"></p><div class="not">Dosyalar önce listeye eklenir; çizimler sonra arka planda hazırlanır. Uygulamayı kapatmayın.</div>`, () => {});
    bekle.onclick = null;
    const durum = m => { const x = bekle.querySelector('#aDurum'); if (x) x.textContent = 'Şu an: ' + m; };
    let cizim = 0, pdf = 0, hata = 0;
    const bas = Date.now();
    const ilerle = (bitti, toplam) => {
      const o = toplam ? bitti / toplam : 0, yuzde = Math.round(o * 100);
      const c = bekle.querySelector('#aCubuk'), y = bekle.querySelector('#aYuzde'), kl = bekle.querySelector('#aKalan');
      if (c) c.style.width = Math.max(2, yuzde) + '%'; if (y) y.textContent = '%' + yuzde + ` (${bitti}/${toplam} dosya)`;
      if (kl){ if (bitti < 1) kl.textContent = 'Toplam süre hesaplanıyor…'; else { const sn = Math.round((Date.now() - bas) / bitti * (toplam - bitti) / 1000);
        kl.textContent = sn <= 0 ? 'Bitiyor…' : sn < 60 ? `Tamamına ~${sn} sn` : `Tamamına ~${Math.ceil(sn / 60)} dk`; } }
    };
    // Hızlı açılış: dosyalar önce olduğu gibi kaydedilir ve hemen listelenir; çizimler arka planda (4'er 4'er) çevrilir,
    // dokunulan çizim sıraya girmeden hemen çevrilir.
    const isle = async (ad, veri) => {
      try {
        if (/\.pdf$/i.test(ad)){ await pdfKaydet(ad, veri, {klasor}); pdf++; }
        else { await hamKaydet(ad, veri, {klasor}); cizim++; }
      } catch(e){ hata++; console.warn('arsiv dosyasi', ad, e && e.message); }
    };
    try {
      const sonuc = await A.ac(f, async ({ad, veri, sira, toplam}) => { await isle(ad, veri); ilerle(sira, toplam); }, durum);

      bekle.remove();
      acikKlasor = klasor; arama = ''; secim = null; sekme = 'son'; await projeler();
      toast(`${cizim} çizim, ${pdf} PDF eklendi${hata ? `, ${hata} dosya açılamadı` : ''}${sonuc.atlanan ? ` (${sonuc.atlanan} başka dosya atlandı)` : ''}. Çizimler arka planda hazırlanıyor.`);
      arkaPlan();
    } catch(e){
      console.warn('arsiv acilamadi', e && e.message); bekle.remove();
      toast(/password/i.test(e && e.message || '') ? 'Arşiv şifreli; şifresiz arşiv gerekiyor.' : /memory/i.test(e && e.message || '') ? 'Arşiv telefon belleği için çok büyük.' : 'Arşiv açılamadı.');
    }
  }
  /** Çizimleri hazırlar (çevrilmemişleri çevirir); hazır olanlarla devam etmeye izin verir. Dönüş: [{ad, d}] */
  async function cizimleriHazirla(ids, baslik){
    const tum = (await VT.liste()).filter(q => ids.includes(q.id) && q.tur !== 'pdf');
    const hamlar = tum.filter(q => q.tur === 'ham').sort((a, b) => (a.boyut || 0) - (b.boyut || 0));
    if (hamlar.length){
      let devam = false, n = 0, hata = 0;
      const bekle = perde(`<h2>Çizimler hazırlanıyor…</h2><p class="alt-baslik">${kacis(baslik)}</p>
        <div style="height:10px;border-radius:99px;background:#f0e4d2;overflow:hidden;margin:10px 0 6px"><div id="kCubuk" style="height:100%;width:2%;background:#ff9f1c;transition:width .3s"></div></div>
        <p id="kDurum" style="font-weight:700">0/${hamlar.length}</p><p class="not">Bir kez hazırlanan çizim telefonda kalır; bir daha beklemezsin.</p>
        <button class="dugme ikincil tam" id="kDevam" disabled>Hazır olanlarla devam et</button>`, () => {}); bekle.onclick = null;
      const goster = () => { const x = bekle.querySelector('#kDurum'), c = bekle.querySelector('#kCubuk'), dv = bekle.querySelector('#kDevam');
        if (x) x.textContent = `${n}/${hamlar.length} hazır${hata ? `, ${hata} açılamadı` : ''}`; if (c) c.style.width = Math.max(2, n / hamlar.length * 100) + '%';
        if (dv) dv.disabled = tum.length - hamlar.length + n - hata < 1; };
      let i = 0; let bitir; const erken = new Promise(ok => bitir = ok);
      bekle.querySelector('#kDevam').onclick = () => { devam = true; bitir(); };
      const isci = async () => { while (i < hamlar.length && !devam){ const q = hamlar[i++]; try { await hamCevir(q); } catch(e){ hata++; if (!AG_HATASI(e) && navigator.onLine){ q.hata = 1; q.hataSurum = SUNUCU_SURUM; await VT.ozet(q).catch(() => {}); } } n++; goster(); } };
      goster();
      await Promise.race([Promise.all(Array.from({length: AYNI_ANDA}, isci)), erken]); bekle.remove();
      if (devam) arkaPlan(); // kalanlar arka planda hazırlanmaya devam eder
    }
    const hazir = (await VT.liste()).filter(q => ids.includes(q.id) && q.tur !== 'pdf' && q.tur !== 'ham');
    const cizimler = [];
    for (const q of hazir){ const v = await VT.veri(q.id); if (v && v.d) cizimler.push({id: q.id, ad: q.ad, d: v.d, kal: v.kal || 1}); }
    return {cizimler, eksik: tum.length - cizimler.length};
  }
  async function kesifAc(ids, baslik){
    if (Paket && !Paket.aktif) return toast('Keşif ve maliyet VIP Paket\'te');
    const {cizimler, eksik} = await cizimleriHazirla(ids, baslik);
    if (!cizimler.length) return toast('Hazır çizim yok');
    if (eksik) toast(`${eksik} çizim henüz hazır değil; keşif ${cizimler.length} çizimden çıkarıldı`);
    const K = await import('./kesif.mjs');
    // yapay zekâ için bağlam: çizimlerdeki kablo cinsi, halojensiz şartı gibi notlar
    const notlar = new Set(); for (const c of cizimler) for (const y of c.d.yazilar || []){ const t = String(y.t || ''); if (t.length < 120 && /(NYM|NYY|NHXMH|N2XH|halojen|güvenlik hatt|UPS|etanj|sıva üstü|sıva altı|kablo tava|mm²|mm2)/i.test(t)) notlar.add(t.trim()); if (notlar.size > 25) break; }
    K.ekran({baslik, cizimler, kacis, toast, teklifeAktar, baglam: [...notlar].join(' | ').slice(0, 600)});
  }
  // satır yapısını koruyarak PDF metni (keşif listesi okumak için)
  async function pdfSatirlar(blob){
    const pj = await PDFJS(), pdf = await pj.getDocument({data: new Uint8Array(await blob.arrayBuffer())}).promise, parca = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 30); i++){ const t = await (await pdf.getPage(i)).getTextContent(); let y = null, sat = '';
      for (const x of t.items){ const yy = x.transform ? Math.round(x.transform[5]) : y; if (y !== null && Math.abs(yy - y) > 3){ parca.push(sat.trim()); sat = ''; } sat += x.str + ' '; y = yy; if (x.hasEOL){ parca.push(sat.trim()); sat = ''; } }
      if (sat.trim()) parca.push(sat.trim()); }
    return parca.filter(Boolean).join('\n');
  }
  // hazır keşif listesinden (Excel, PDF, yapıştırma) fiyat çıkarma
  async function hazirKesif(){
    if (Paket && !Paket.aktif) return toast('Keşif ve maliyet VIP Paket\'te');
    const K = await import('./kesif.mjs'), DS = await import('./dosyalar.mjs');
    K.ekran({baslik: 'Hazır keşif', cizimler: [], kacis, toast, teklifeAktar, hazirAc: true, pdfMetni: pdfSatirlar, excelOku: DS.excelOku, perde});
  }
  // Mühendise sor için: proje ya da klasör seçtir
  async function projeSec(){
    const L = (await VT.liste()).sort((a, b) => (b.acilis || b.tarih) - (a.acilis || a.tarih));
    const gor = new Set(), S = [];
    for (const q of L){ if (q.klasor){ if (!gor.has('k:' + q.klasor)){ gor.add('k:' + q.klasor); S.push({ad: q.klasor, ids: L.filter(z => z.klasor === q.klasor).map(z => z.id), klasor: 1}); } } else if (q.tur !== 'pdf') S.push({ad: q.ad, ids: [q.id]}); if (S.length >= 25) break; }
    if (!S.length){ toast('Kayıtlı proje yok; önce Projeler\'den bir çizim aç'); return null; }
    return new Promise(ok => perde(`<h2>Proje ekle</h2><p class="alt-baslik">Mühendis bu projenin sembol sayımlarını ve hat uzunluklarını görür.</p><div class="secenekler" style="grid-template-columns:1fr">${S.map((x, i) => `<button data-ps="${i}" style="text-align:left">${x.klasor ? '📁 ' : '📐 '}${kacis(x.ad)}</button>`).join('')}</div>`, (p, kapat) => {
      p.querySelectorAll('[data-ps]').forEach(b => b.onclick = () => { kapat(); ok(S[+b.dataset.ps]); }); p.addEventListener('click', e => { if (e.target === p) ok(null); }); }));
  }
  async function projeOzeti(sec){
    const {cizimler} = await cizimleriHazirla(sec.ids, sec.ad); if (!cizimler.length) return '';
    const K = await import('./kesif.mjs'), M = K.metraj(cizimler);
    const notlar = new Set(); for (const c of cizimler) for (const y of c.d.yazilar || []){ const t = String(y.t || '').trim(); if (t.length > 3 && t.length < 100 && /(NYM|NYY|NHXMH|N2XH|halojen|UPS|etanj|kablo|mm²|mm2|pano|sigorta|kaçak|topraklama|\bA\b|kW|kVA)/i.test(t)) notlar.add(t); if (notlar.size > 30) break; }
    return `Proje: ${sec.ad} (${cizimler.length} çizim)\nSemboller (blok adı | katman | adet):\n` + M.bloklar.slice(0, 60).map(b => `${b.ad} | ${b.alt.slice(0, 40)} | ${b.miktar}`).join('\n') +
      `\nHat uzunlukları (katman | metre):\n` + M.uzunluklar.slice(0, 30).map(u => `${u.ad} | ${u.miktar}`).join('\n') + (notlar.size ? `\nÇizimdeki notlar: ${[...notlar].join(' / ')}` : '');
  }
  async function inceleAc(klasor){
    if (Paket && !Paket.aktif) return toast('Klasör incelemesi VIP Paket\'te');
    const ogeler = (await VT.liste()).filter(q => q.klasor === klasor);
    const {cizimler, eksik} = await cizimleriHazirla(ogeler.map(q => q.id), klasor);
    const pdfler = [];
    for (const q of ogeler.filter(q => q.tur === 'pdf')){ const v = await VT.dosya(q.id).catch(() => null); if (v && v.blob) pdfler.push({ad: q.ad, blob: v.blob}); }
    const I = await import('./inceleme.mjs');
    I.ekran({baslik: klasor, cizimler, pdfler, eksik, kacis, toast, perde, yazdir, Paket,
      kesifAc: () => kesifAc(ogeler.map(q => q.id), klasor), pdfMetni: async blob => {
        const pj = await PDFJS(), pdf = await pj.getDocument({data: new Uint8Array(await blob.arrayBuffer())}).promise, parca = [];
        for (let i = 1; i <= Math.min(pdf.numPages, 40); i++){ const t = await (await pdf.getPage(i)).getTextContent(); parca.push(t.items.map(x => x.str).join(' ')); }
        return parca.join('\n'); }});
  }
  async function pdfAc(p){
    const v = await VT.dosya(p.id); if (!v) return toast('Dosya bulunamadı');
    p.acilis = Date.now(); VT.ozet(p);
    if (window.EMNative && window.EMNative.platform === 'android'){
      // Android görüntüleyicisi sayfa içinde PDF göstermez: telefonun PDF uygulamasıyla açılır
      const b64 = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(v.blob); });
      try { await window.EMNative.call({action: 'shareFile', name: p.ad + '.pdf', mime: 'application/pdf', base64: b64, view: true}); } catch(e){ toast('PDF açılamadı'); }
      return;
    }
    const url = URL.createObjectURL(v.blob);
    const k = document.createElement('div'); k.id = 'pdfGor';
    k.style.cssText = 'position:fixed;inset:0;z-index:40;background:#fff;display:flex;flex-direction:column';
    k.innerHTML = `<div style="display:flex;align-items:center;gap:8px;padding:calc(8px + env(safe-area-inset-top)) 12px 8px;border-bottom:1px solid var(--cizgi)"><button id="pdfK" style="border:0;background:none;font-size:22px">✕</button><b style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${kacis(p.ad)}</b></div><iframe src="${url}" style="flex:1;border:0;width:100%"></iframe>`;
    document.body.appendChild(k);
    const kapat = () => { k.remove(); URL.revokeObjectURL(url); geriKanca = null; };
    k.querySelector('#pdfK').onclick = kapat; geriKanca = () => { kapat(); return true; };
  }

  function kucukResim(d){
    const c = document.createElement('canvas'); c.width = 240; c.height = 170; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, 240, 170); cizimiCiz(x, d, gorunumSigdir(d, 240, 170), 240, 170, new Set(), true);
    return c.toDataURL('image/jpeg', .7);
  }

  function arkaPlandaResim({p, v}){
    // Görüntüleyici ilk çizimini yaptıktan sonra liste küçük resmini hazırla.
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(async () => {
      try {
        const resim = kucukResim(v.d);
        await VT.is('ozet', 'readwrite', s => {
          const r = s.get(p.id);
          r.onsuccess = () => {
            const guncel = r.result;
            if (guncel && !guncel.resim) s.put({...guncel, resim});
          };
        });
      } catch(e){ /* küçük resim olmadan da proje açılır */ }
    }, 0)));
  }

  /* ---------- çizim ---------- */
  function gorunumSigdir(d, W, H){ const [x1, y1, x2, y2] = d.sinir, s = Math.min(W / ((x2 - x1) || 1), H / ((y2 - y1) || 1)) * .92; return {s, ox: W / 2 - (x1 + x2) / 2 * s, oy: H / 2 + (y1 + y2) / 2 * s}; }
  // Path2D önbelleği: renk başına tek yol, dünya koordinatında
  function yollar(d, gizli){
    const anahtar = [...gizli].join('\u0001'), on = YOL.get(d);
    if (on && on.a === anahtar) return on.m;
    const m = new Map();
    for (const c of d.cizgiler){ if (gizli.has(c.k)) continue; let y = m.get(c.r); if (!y){ y = new Path2D(); m.set(c.r, y); } const p = c.p; y.moveTo(p[0][0], -p[0][1]); for (let i = 1; i < p.length; i++) y.lineTo(p[i][0], -p[i][1]); }
    YOL.set(d, {a: anahtar, m}); return m;
  }
  function cizimiCiz(x, d, g, W, H, gizli, kaba){
    x.save(); x.setTransform(x.getTransform().a, 0, 0, x.getTransform().d, 0, 0);
    const dp = x.getTransform().a;
    x.setTransform(dp * g.s, 0, 0, dp * g.s, dp * g.ox, dp * g.oy);
    x.lineWidth = 1 / g.s; x.lineJoin = 'round';
    for (const [r, y] of yollar(d, gizli)){ x.strokeStyle = r; x.stroke(y); }
    x.setTransform(dp, 0, 0, dp, 0, 0);
    if (!kaba){
      const ekr = (X, Y) => [X * g.s + g.ox, -Y * g.s + g.oy];
      for (const y of d.yazilar){
        if (gizli.has(y.k)) continue; const px = y.h * g.s; if (px < 4 || px > 400) continue;
        const [a, b] = ekr(y.x, y.y); if (a < -400 || b < -400 || a > W + 400 || b > H + 400) continue;
        x.save(); x.translate(a, b); x.rotate(-y.a * Math.PI / 180); x.fillStyle = y.r; x.font = `${px}px system-ui,sans-serif`;
        x.textAlign = ['left', 'center', 'right'][y.ha || 0];
        const satir = String(y.t).split('\n'), va = y.va || 0;
        x.textBaseline = va === 3 ? 'top' : va === 2 ? 'middle' : va === 1 ? 'bottom' : 'alphabetic';
        satir.forEach((s, i) => x.fillText(s, 0, i * px * 1.35));
        x.restore();
      }
    }
    x.restore();
  }

  /* ---------- görüntüleyici ---------- */
  async function pdfSayfa(p, sayfa){
    const kayit = await VT.dosya(p.id); if (!kayit){ toast('Dosya bulunamadı'); return null; }
    const bekle = perde(`<h2>PDF açılıyor…</h2><p class="alt-baslik">${kacis(p.ad)}</p>`, () => {}); bekle.onclick = null;
    try {
      const pj = await PDFJS(), doc = await pj.getDocument({data: new Uint8Array(await kayit.blob.arrayBuffer()), standardFontDataUrl: new URL('./vendor/pdfjs/standard_fonts/', import.meta.url).href, isEvalSupported: false}).promise;
      bekle.remove();
      let no = sayfa || 1;
      if (!sayfa && doc.numPages > 1){ no = await sayfaSor(doc, p); if (!no) return null; }
      const page = await doc.getPage(no), vp = page.getViewport({scale: 1}), k = Math.min(4, 3000 / Math.max(vp.width, vp.height)), v2 = page.getViewport({scale: k});
      const base = document.createElement('canvas'); base.width = Math.ceil(v2.width); base.height = Math.ceil(v2.height);
      const bx = base.getContext('2d'); bx.fillStyle = '#fff'; bx.fillRect(0, 0, base.width, base.height); await page.render({canvasContext: bx, viewport: v2}).promise;
      return {doc, page, no, N: doc.numPages, W: vp.width, H: vp.height, base};
    } catch(e){ bekle.remove(); console.error(e); toast('PDF açılamadı'); return null; }
  }
  function sayfaSor(doc, p){
    return new Promise(ok => perde(`<h2>${kacis(p.ad)}</h2><p class="alt-baslik">${doc.numPages} sayfa. Açılacak sayfayı seç.</p><div class="izgara" id="sKut">${Array.from({length: doc.numPages}, (_, i) => `<button class="secim" data-n="${i + 1}" style="align-items:center"><canvas width="150" height="110" style="width:100%;background:#fff;border-radius:6px"></canvas><b>Sayfa ${i + 1}</b></button>`).join('')}</div>`, (pp, k2) => {
      pp.onclick = e => { if (e.target === pp){ k2(); ok(null); } };
      pp.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { k2(); ok(+b.dataset.n); });
      (async () => { for (const b of pp.querySelectorAll('[data-n]')){ if (!pp.isConnected) return; try { const s2 = await doc.getPage(+b.dataset.n), c = b.querySelector('canvas'), v0 = s2.getViewport({scale: 1}), k = Math.min(150 / v0.width, 110 / v0.height); const v1 = s2.getViewport({scale: k}); c.width = Math.ceil(v1.width); c.height = Math.ceil(v1.height); await s2.render({canvasContext: c.getContext('2d'), viewport: v1}).promise; } catch(e){} } })();
    }));
  }

  async function ac(id, sayfa, hazir){
    let p = hazir?.p || await VT.ozetAl(id);
    let arka = null;
    if (p?.tur === 'pdf'){ arka = await pdfSayfa(p, sayfa); if (!arka) return; }
    if (p?.tur === 'ham'){
      const bekle = perde(`<h2>Çizim hazırlanıyor…</h2><p class="alt-baslik" data-durum role="status">${kacis(p.ad)}</p>${YUKLEME_CUBUGU}`, () => {}); bekle.onclick = null;
      try { await hamCevir(p, yuklemeDurumu(bekle)); bekle.remove(); p = await VT.ozetAl(id); }
      catch(e){ bekle.remove(); return toast(HATA(e)); }
    }
    const vid = arka ? id + '#' + arka.no : id;
    const v0 = hazir?.v || await VT.veri(vid);
    const v = arka ? (v0 || {id: vid, notlar: []}) : v0;
    if (arka) v.d = {cizgiler: [], yazilar: [], katmanlar: [], sinir: [0, 0, arka.W, arka.H], birim: 4};
    if (!p || !v) return toast('Proje bulunamadı');
    p.acilis = Date.now(); VT.ozet(p).catch(() => {});
    const d = v.d; d.katmanBilgi = d.katmanBilgi || {};
    const gizli = new Set(Object.entries(d.katmanBilgi).filter(([, b]) => b.gizli).map(([k]) => k));
    const notlar = v.notlar || [], geriY = [], ileriY = [];
    const birimM = () => (D.METRE[S.birim] || .001) * S.kal;
    const S = {arac: 'kaydir', kat: 'olcum', renk: '#ffcc00', kalin: 3, birim: d.birim && D.METRE[d.birim] ? d.birim : (Math.max(d.sinir[2] - d.sinir[0], d.sinir[3] - d.sinir[1]) > 2000 ? 4 : 6), kal: v.kal || (arka ? 0.35278 * 100 : 1), nokta: [], degisti: false, karsi: null};
    if (arka) S.renk = '#ff3b30';
    let uclar;

    const kap = document.createElement('div');
    kap.id = 'cizici';
    kap.style.cssText = 'position:fixed;inset:0;z-index:25;background:#000;color:#fff;display:flex;flex-direction:column;touch-action:none;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
    const dg = (i, t, ek = '', sinif = '') => `<button class="cz-d ${sinif}" data-i="${i}" title="${t}" aria-label="${t}" ${ek}>${IKON[i] || t}</button>`;
    kap.innerHTML = `<style>
      #cizici .ust{display:flex;align-items:center;gap:6px;padding:8px 10px}#cizici .ust .bos2{flex:1}
      #cizici .cz-d{width:42px;height:42px;border:0;border-radius:10px;background:#15181f;color:#fff;display:grid;place-items:center;flex:none}
      #cizici .cz-d svg{width:22px;height:22px}#cizici .cz-d.on{background:#ff9f1c;color:#fff}#cizici .cz-d:disabled{opacity:.35}
      #cizici .alt{background:#0d0f14;border-top:1px solid #222}
      #cizici .araclar{display:flex;gap:8px;padding:10px;overflow-x:auto}
      #cizici .arac{min-width:62px;height:54px;border:0;border-radius:14px;background:#1b1f28;color:#dfe5ee;font:600 11px system-ui;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;flex:none;padding:0 8px}
      #cizici .arac svg{width:22px;height:22px}#cizici .arac.on{background:#2ec4c4;color:#03222a}
      #cizici .katlar{display:flex;overflow-x:auto;border-top:1px solid #1d2129}
      #cizici .kat{flex:1;min-width:76px;border:0;background:none;color:#8d96a6;font:700 12px system-ui;padding:9px 4px 10px;display:flex;flex-direction:column;align-items:center;gap:4px}
      #cizici .kat svg{width:24px;height:24px}#cizici .kat.on{color:#fff}
      #cizici canvas{flex:1;min-height:0;width:100%;display:block;touch-action:none}
      #cizici .bilgi{position:absolute;left:12px;top:calc(64px + env(safe-area-inset-top));background:rgba(20,33,61,.92);border-radius:10px;padding:7px 12px;font:700 15px system-ui;pointer-events:none;max-width:70%}
      #cizici .bilgi:empty{display:none}
      #cizici .panel{position:absolute;right:10px;top:calc(64px + env(safe-area-inset-top));bottom:150px;width:min(78vw,300px);background:#11141b;border:1px solid #262b36;border-radius:14px;overflow:auto;padding:10px;display:none}
      #cizici .panel.on{display:block}#cizici .panel label{display:flex;align-items:center;gap:8px;color:#dfe5ee;margin:0;padding:7px 4px;font-size:14px;border-bottom:1px solid #1d2129}
      #cizici .panel input{width:auto}
      #cizici.tam .ust,#cizici.tam .alt{display:none}
      #cizici .cikis{position:absolute;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));display:none}#cizici.tam .cikis{display:grid}
    </style>
    <div class="ust">${dg('kapat', 'Kapat', 'style="background:#2ec4c4;color:#03222a;border-radius:50%"')}<span class="bos2"></span>${dg('kaydet', 'Kaydet')}${dg('geri', 'Geri al')}${dg('ileri', 'İleri al')}${dg('pencere', 'Pencereyle yakınlaştır')}${dg('sigdir', 'Tümünü sığdır')}${dg('tam', 'Tam ekran')}${dg('daha', 'Diğer')}</div>
    <div style="position:relative;flex:1;min-height:0;display:flex"><canvas id="czT"></canvas><div class="bilgi" id="czB"></div><div class="panel" id="czP"></div></div>
    <div class="alt"><div class="araclar" id="czA"></div><div class="katlar" id="czK"></div></div>
    ${dg('tam', 'Tam ekrandan çık', '', 'cikis')}`;
    document.body.appendChild(kap);
    const tv = kap.querySelector('#czT'), cx = tv.getContext('2d'); let W = 0, H = 0, g = null;
    const boyut = () => { const r = tv.getBoundingClientRect(), dp = Math.min(3, devicePixelRatio || 1); W = r.width; H = r.height; tv.width = Math.round(W * dp); tv.height = Math.round(H * dp); cx.setTransform(dp, 0, 0, dp, 0, 0); if (!g) g = gorunumSigdir(d, W, H); ciz(); };
    const ekr = ([x, y]) => [x * g.s + g.ox, -y * g.s + g.oy], dun = (a, b) => [(a - g.ox) / g.s, -(b - g.oy) / g.s];

    /* araç kümeleri */
    const KUMELER = {
      olcum: [['kaydir', 'Kaydır'], ['uzunluk', 'Uzunluk'], ['guzergah', 'Güzergâh'], ['alan', 'Alan'], ['aci', 'Açı'], ['olcek', 'Ölçek'], ['aktar', 'Kabloya aktar']],
      aciklama: [['foto', 'Fotoğraf'], ['kalem', 'Kalem'], ['yazi', 'Yazı'], ['ok', 'Ok'], ['bulut', 'Bulut'], ['sil', 'Silgi']],
      ciz: [['cizgi', 'Çizgi'], ['dikdortgen', 'Dikdörtgen'], ['daire', 'Daire'], ['boyut', 'Ölçü çizgisi']],
      katman: [], renk: []
    };
    const KATAD = {olcum: 'Ölçüm', aciklama: 'Ek açıklama', ciz: 'Çiz', katman: 'Katman', renk: 'Renk'};
    const altCiz = () => {
      kap.querySelector('#czK').innerHTML = Object.keys(KATAD).map(k => `<button class="kat ${S.kat === k ? 'on' : ''}" data-k="${k}">${IKON['k_' + k]}${KATAD[k]}</button>`).join('');
      const a = kap.querySelector('#czA'), panel = kap.querySelector('#czP');
      panel.classList.toggle('on', S.kat === 'katman');
      if (S.kat === 'katman'){
        a.innerHTML = `<button class="arac" data-t="hepsi">${IKON.goz}Hepsini aç</button><button class="arac" data-t="hic">${IKON.gozk}Hepsini kapat</button>`;
        panel.innerHTML = `<b style="display:block;padding:4px 4px 8px">Katmanlar (${d.katmanlar.length})</b>` + d.katmanlar.map(k => `<label><input type="checkbox" data-kat="${kacis(k)}" ${gizli.has(k) ? '' : 'checked'}><span style="width:12px;height:12px;border-radius:3px;background:${(d.katmanBilgi[k] || {}).renk || '#fff'};flex:none"></span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${kacis(k)}</span></label>`).join('');
        panel.querySelectorAll('[data-kat]').forEach(c => c.onchange = () => { c.checked ? gizli.delete(c.dataset.kat) : gizli.add(c.dataset.kat); ciz(); });
        a.querySelector('[data-t="hepsi"]').onclick = () => { gizli.clear(); altCiz(); ciz(); };
        a.querySelector('[data-t="hic"]').onclick = () => { d.katmanlar.forEach(k => gizli.add(k)); altCiz(); ciz(); };
      } else if (S.kat === 'renk'){
        const R = ['#ffcc00', '#ff3b30', '#34c759', '#2ec4c4', '#0a84ff', '#bf5af2', '#ffffff', '#ff9500'];
        a.innerHTML = R.map(r => `<button class="arac ${S.renk === r ? 'on' : ''}" data-r="${r}" style="min-width:48px"><span style="width:24px;height:24px;border-radius:50%;background:${r};border:2px solid #fff"></span></button>`).join('') +
          [2, 3, 6].map(k => `<button class="arac ${S.kalin === k ? 'on' : ''}" data-kl="${k}"><span style="width:28px;height:${k}px;background:currentColor;border-radius:2px"></span>${k === 2 ? 'İnce' : k === 3 ? 'Orta' : 'Kalın'}</button>`).join('');
        a.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { S.renk = b.dataset.r; altCiz(); });
        a.querySelectorAll('[data-kl]').forEach(b => b.onclick = () => { S.kalin = +b.dataset.kl; altCiz(); });
      } else {
        a.innerHTML = `<button class="arac" data-t="kapatAlt" aria-label="Geri">${IKON.sol}</button>` + KUMELER[S.kat].map(([t, ad]) => `<button class="arac ${S.arac === t ? 'on' : ''}" data-t="${t}">${IKON['a_' + t] || ''}${ad}</button>`).join('');
        if (S.arac === 'guzergah' || S.arac === 'alan'){ const b = document.createElement('button'); b.className = 'arac'; b.style.background = '#34c759'; b.style.color = '#04210f'; b.innerHTML = `${IKON.tamam}Bitir`; b.onclick = bitir; a.appendChild(b); }
        a.querySelectorAll('[data-t]').forEach(b => b.onclick = () => aracSec(b.dataset.t));
      }
      kap.querySelectorAll('#czK [data-k]').forEach(b => b.onclick = () => { S.kat = b.dataset.k; altCiz(); });
    };
    const aracSec = t => {
      if (t === 'kapatAlt'){ S.arac = 'kaydir'; S.nokta = []; altCiz(); ciz(); return; }
      if (t === 'aktar'){ const son = [...notlar].reverse().find(n => n.tur === 'guzergah' || n.tur === 'uzunluk'); if (!son) return toast('Önce bir uzunluk veya güzergâh ölç'); kapat(); hesapAc('kesit', {L: Math.ceil(D.uzunluk(son.p) * birimM())}); return; }
      if (t === 'olcek'){ toast('Ölçüsü bilinen bir çizginin iki ucuna dokun'); }
      S.arac = t; S.nokta = []; altCiz(); ciz();
      const ipucu = {uzunluk: 'İki noktaya dokun', guzergah: 'Köşelere dokun, bitirmek için ✓', alan: 'Köşelere dokun, kapatmak için ✓', aci: 'Üç noktaya dokun: kol, köşe, kol', kalem: 'Parmağınla çiz', yazi: 'Yazının yerine dokun', foto: 'Fotoğrafın konacağı yere dokun', ok: 'Başlangıç ve uç noktasına dokun', bulut: 'Bulutun iki köşesine dokun', sil: 'Silinecek notun üstüne dokun', cizgi: 'İki noktaya dokun', dikdortgen: 'İki köşeye dokun', daire: 'Merkeze, sonra kenara dokun', boyut: 'Ölçünün iki ucuna dokun'}[t];
      if (ipucu) bilgi(ipucu, 2500);
    };
    let bilgiZ = 0; const bilgi = (m, sure) => { const b = kap.querySelector('#czB'); b.textContent = m || ''; clearTimeout(bilgiZ); if (sure) bilgiZ = setTimeout(() => { b.textContent = ''; ciz(); }, sure); };

    /* not çizimi */
    const yazOlcu = m => m >= 1 ? sayi(m, 2) + ' m' : sayi(m * 100, 1) + ' cm';
    const notCiz = (n, gecici) => {
      cx.save(); cx.strokeStyle = n.renk || '#ffcc00'; cx.fillStyle = n.renk || '#ffcc00'; cx.lineWidth = n.kalin || 3; cx.lineCap = cx.lineJoin = 'round';
      const P = (n.p || []).map(ekr), cizgi = (pts, kapali) => { if (pts.length < 1) return; cx.beginPath(); pts.forEach((q, i) => i ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1])); if (kapali) cx.closePath(); cx.stroke(); };
      const etiket = (t, q) => { cx.font = '700 14px system-ui'; const w = cx.measureText(t).width + 12; cx.fillStyle = 'rgba(20,33,61,.92)'; cx.fillRect(q[0] - w / 2, q[1] - 26, w, 22); cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.fillText(t, q[0], q[1] - 10); };
      const orta = pts => [(pts[0][0] + pts[pts.length - 1][0]) / 2, (pts[0][1] + pts[pts.length - 1][1]) / 2];
      switch (n.tur){
        case 'uzunluk': case 'guzergah': cizgi(P); P.forEach(q => { cx.beginPath(); cx.arc(q[0], q[1], 4, 0, 7); cx.fill(); }); if (n.p.length > 1) etiket(yazOlcu(D.uzunluk(n.p) * birimM()), n.tur === 'uzunluk' ? orta(P) : P[P.length - 1]); break;
        case 'alan': { cx.globalAlpha = .18; cx.beginPath(); P.forEach((q, i) => i ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1])); cx.closePath(); cx.fill(); cx.globalAlpha = 1; cizgi(P, !gecici);
          if (n.p.length > 2){ const m2 = D.alan(n.p) * birimM() ** 2, c2 = [P.reduce((t, q) => t + q[0], 0) / P.length, P.reduce((t, q) => t + q[1], 0) / P.length]; etiket(sayi(m2, 2) + ' m² · çevre ' + yazOlcu(D.uzunluk([...n.p, n.p[0]]) * birimM()), c2); } break; }
        case 'aci': cizgi(P); if (n.p.length === 3){ const [a, b, c] = n.p, a1 = Math.atan2(a[1] - b[1], a[0] - b[0]), a2 = Math.atan2(c[1] - b[1], c[0] - b[0]); let derece = Math.abs((a2 - a1) * 180 / Math.PI); if (derece > 180) derece = 360 - derece; etiket(sayi(derece, 1) + '°', P[1]); } break;
        case 'kalem': cizgi(P); break;
        case 'foto': if (P.length){ const [a, b] = P[0]; cx.beginPath(); cx.moveTo(a - 7, b - 9); cx.lineTo(a, b); cx.lineTo(a + 7, b - 9); cx.fill(); cx.beginPath(); cx.arc(a, b - 16, 14, 0, 7); cx.fill(); cx.lineWidth = 2; cx.strokeStyle = '#fff'; cx.stroke();
          cx.fillStyle = '#fff'; cx.font = '14px system-ui'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('📷', a, b - 16); if (n.t) etiket(n.t, [a, b - 32]); } break;
        case 'cizgi': cizgi(P); break;
        case 'dikdortgen': if (P.length === 2){ const [a, b] = P; cx.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); } break;
        case 'daire': if (P.length === 2){ cx.beginPath(); cx.arc(P[0][0], P[0][1], Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), 0, 7); cx.stroke(); } break;
        case 'ok': if (P.length === 2){ cizgi(P); const [a, b] = P, t = Math.atan2(b[1] - a[1], b[0] - a[0]), u = 14 + (n.kalin || 3) * 2; cx.beginPath(); cx.moveTo(b[0], b[1]); cx.lineTo(b[0] - u * Math.cos(t - .4), b[1] - u * Math.sin(t - .4)); cx.lineTo(b[0] - u * Math.cos(t + .4), b[1] - u * Math.sin(t + .4)); cx.closePath(); cx.fill(); } break;
        case 'bulut': if (P.length === 2){ const [a, b] = P, x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]), y1 = Math.min(a[1], b[1]), y2 = Math.max(a[1], b[1]), r = 12; cx.beginPath();
          for (let x = x1; x < x2; x += r * 2) cx.arc(Math.min(x + r, x2 - r), y1, r, Math.PI, 0); for (let y = y1; y < y2; y += r * 2) cx.arc(x2, Math.min(y + r, y2 - r), r, -Math.PI / 2, Math.PI / 2);
          for (let x = x2; x > x1; x -= r * 2) cx.arc(Math.max(x - r, x1 + r), y2, r, 0, Math.PI); for (let y = y2; y > y1; y -= r * 2) cx.arc(x1, Math.max(y - r, y1 + r), r, Math.PI / 2, Math.PI * 1.5); cx.stroke(); } break;
        case 'boyut': if (P.length === 2){ const [a, b] = P, t = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(t) * 8, ny = Math.cos(t) * 8; cx.lineWidth = 1.5; cizgi(P);
          [a, b].forEach(q => { cx.beginPath(); cx.moveTo(q[0] - nx, q[1] - ny); cx.lineTo(q[0] + nx, q[1] + ny); cx.stroke(); }); etiket(yazOlcu(D.uzunluk(n.p) * birimM()), orta(P)); } break;
        case 'yazi': if (P.length){ cx.font = `700 ${Math.max(10, (n.boy || 16) * (n.olcek ? g.s / n.olcek : 1))}px system-ui`; cx.textBaseline = 'middle'; cx.fillText(n.t, P[0][0], P[0][1]); } break;
      }
      cx.restore();
    };
    let cizBekle = false;
    function ciz(){ if (cizBekle || !g) return; cizBekle = true; requestAnimationFrame(() => { cizBekle = false;
      cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = arka ? '#3a3f4b' : '#000'; cx.fillRect(0, 0, tv.width, tv.height); cx.restore();
      if (arka) arkaCiz();
      cizimiCiz(cx, S.karsi ? S.karsi.d : d, g, W, H, S.karsi ? new Set() : gizli, false);
      for (const n of notlar) notCiz(n);
      if (S.nokta.length) notCiz({tur: S.arac === 'olcek' ? 'uzunluk' : S.arac, p: S.nokta, renk: S.arac === 'olcek' ? '#34c759' : S.renk, kalin: S.kalin}, true);
      if (S.pencere){ const [a, b] = S.pencere; cx.save(); cx.strokeStyle = '#2ec4c4'; cx.setLineDash([6, 4]); cx.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); cx.restore(); }
      dugmeler();
    }); }
    // PDF sayfası: önce hazır resim, yakınlaşınca görünen bölge keskin olarak yeniden çizilir
    let netZ = 0;
    const arkaCiz = () => {
      const h = arka.hi;
      if (h && h.s === g.s && h.ox === g.ox && h.oy === g.oy && h.cw === tv.width && h.ch === tv.height){ cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(h.c, 0, 0); cx.restore(); return; }
      const x0 = g.ox, y0 = g.oy - arka.H * g.s, w = arka.W * g.s, hh = arka.H * g.s, dp = Math.min(3, devicePixelRatio || 1);
      cx.fillStyle = '#fff'; cx.fillRect(x0, y0, w, hh); cx.drawImage(arka.base, x0, y0, w, hh);
      if (w * dp > arka.base.width * 1.15 && w * dp < 60000) netlestir();
    };
    const netlestir = () => { clearTimeout(netZ); netZ = setTimeout(async () => {
      const dp = Math.min(3, devicePixelRatio || 1), an = {s: g.s, ox: g.ox, oy: g.oy, cw: tv.width, ch: tv.height};
      if (arka.gorev) try { arka.gorev.cancel(); } catch(e){}
      const c = document.createElement('canvas'); c.width = tv.width; c.height = tv.height; const x = c.getContext('2d');
      x.fillStyle = '#3a3f4b'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.fillRect(g.ox * dp, (g.oy - arka.H * g.s) * dp, arka.W * g.s * dp, arka.H * g.s * dp);
      const gorev = arka.page.render({canvasContext: x, viewport: arka.page.getViewport({scale: g.s * dp}), transform: [1, 0, 0, 1, g.ox * dp, (g.oy - arka.H * g.s) * dp]}); arka.gorev = gorev;
      try { await gorev.promise; } catch(e){ return; }
      if (g.s === an.s && g.ox === an.ox && g.oy === an.oy){ arka.hi = {c, ...an}; ciz(); }
    }, 220); };
    const dugmeler = () => { kap.querySelector('[data-i="geri"]').disabled = !geriY.length; kap.querySelector('[data-i="ileri"]').disabled = !ileriY.length; kap.querySelector('[data-i="kaydet"]').classList.toggle('on', S.degisti); };
    const ekle = n => { notlar.push(n); geriY.push({tur: 'ekle', n}); ileriY.length = 0; S.degisti = true; ciz(); };
    const bitir = () => {
      if (S.arac === 'guzergah' && S.nokta.length > 1) ekle({tur: 'guzergah', p: S.nokta, renk: S.renk, kalin: S.kalin});
      if (S.arac === 'alan' && S.nokta.length > 2) ekle({tur: 'alan', p: S.nokta, renk: S.renk, kalin: S.kalin});
      S.nokta = []; bilgi(''); ciz();
    };
    const fotoEkle = q => perde(`<h2>Fotoğraf ekle</h2><p class="alt-baslik">Fotoğraf bu noktaya iğne olarak eklenir.</p><label>Açıklama</label><input id="fA" placeholder="Örn. pano kapağı eksik"><div class="yanyana"><button class="dugme" id="fK">📷 Çek</button><button class="dugme ikincil" id="fG">Galeriden</button></div>`, (pp, k2) => {
      const al = cek => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if (cek) i.setAttribute('capture', 'environment');
        i.onchange = async () => { const f = i.files[0]; if (!f) return; const t2 = pp.querySelector('#fA').value.trim(); try { const img = await resimKucult(f); k2(); ekle({tur: 'foto', p: [q], img, t: t2, tarih: Date.now(), renk: '#ff3b30'}); toast('Fotoğraf eklendi'); } catch(e){ toast('Fotoğraf okunamadı'); } };
        i.click(); };
      pp.querySelector('#fK').onclick = () => al(true); pp.querySelector('#fG').onclick = () => al(false); });
    const fotoGoster = n => perde(`<img src="${n.img}" style="width:100%;border-radius:12px;display:block"><h2 style="margin-top:10px">${kacis(n.t || 'Fotoğraf')}</h2><p class="alt-baslik">${n.tarih ? TARIH(n.tarih) : ''}</p><div class="yanyana"><button class="dugme ikincil" id="fS" style="color:var(--kotu)">Sil</button><button class="dugme" id="fT">Kapat</button></div>`, (pp, k2) => {
      pp.querySelector('#fT').onclick = k2;
      pp.querySelector('#fS').onclick = () => { k2(); const i = notlar.indexOf(n); if (i < 0) return; notlar.splice(i, 1); geriY.push({tur: 'sil', n}); ileriY.length = 0; S.degisti = true; ciz(); };
    });
    const IKI = {uzunluk: 1, ok: 1, bulut: 1, cizgi: 1, dikdortgen: 1, daire: 1, boyut: 1};
    const dokun = q => {
      const t = S.arac;
      if (t === 'kaydir'){ const [c0, e0] = ekr(q), f = [...notlar].reverse().find(n => n.tur === 'foto' && (([a, b]) => Math.hypot(a - c0, b - 16 - e0) < 28)(ekr(n.p[0]))); if (f) fotoGoster(f); return; }
      if (t === 'kalem') return;
      if (t === 'foto') return fotoEkle(q);
      if (t === 'sil'){ const s = [...notlar].reverse().find(n => n.p.some(p2 => { const [a, b] = ekr(p2), [c, e] = ekr(q); return Math.hypot(a - c, b - e) < 24; })); if (s){ notlar.splice(notlar.indexOf(s), 1); geriY.push({tur: 'sil', n: s}); ileriY.length = 0; S.degisti = true; ciz(); } return; }
      if (t === 'yazi') return perde(`<h2>Yazı ekle</h2><input id="yT" placeholder="Not yaz"><div class="yanyana"><button class="dugme tam" id="yE">Ekle</button></div>`, (pp, k2) => { setTimeout(() => pp.querySelector('#yT').focus(), 50); pp.querySelector('#yE').onclick = () => { const v2 = pp.querySelector('#yT').value.trim(); k2(); if (v2) ekle({tur: 'yazi', p: [q], t: v2, renk: S.renk, boy: 16, olcek: g.s}); }; });
      if (!uclar){
        uclar = [];
        for (const c of d.cizgiler){
          if (c.merkez){ uclar.push(c.merkez); continue; }
          uclar.push(c.p[0], c.p[c.p.length - 1]);
          if (c.p.length < 40) uclar.push(...c.p);
        }
      }
      const y = D.yapis(uclar, q[0], q[1], 16 / g.s); if (y) q = y;
      S.nokta.push(q);
      if (t === 'olcek' && S.nokta.length === 2){ const ham = D.uzunluk(S.nokta) * (D.METRE[S.birim] || .001); const nk = S.nokta; S.nokta = []; ciz();
        return perde(`<h2>Ölçek ayarla</h2><p class="alt-baslik">Seçtiğin iki nokta arası çizimde ${sayi(ham, 3)} m görünüyor. Gerçekte kaç metre?</p><label>Gerçek uzunluk (m)</label><input id="gr" type="number" step="0.01" inputmode="decimal">
          <label>Çizim birimi</label><select id="br">${[[4, 'mm'], [5, 'cm'], [6, 'm']].map(([k, a2]) => `<option value="${k}" ${k === S.birim ? 'selected' : ''}>${a2}</option>`).join('')}</select>
          <div class="yanyana"><button class="dugme" id="gO">Ayarla</button><button class="dugme ikincil" id="gS">Sıfırla</button></div>`, (pp, k2) => {
          pp.querySelector('#br').onchange = e => { S.birim = +e.target.value; S.kal = 1; S.degisti = true; ciz(); };
          pp.querySelector('#gO').onclick = () => { const gr = parseFloat(pp.querySelector('#gr').value.replace(',', '.')); const h2 = D.uzunluk(nk) * (D.METRE[S.birim] || .001); if (!gr || !h2) return toast('Uzunluk yazın'); S.kal = gr / h2; S.degisti = true; k2(); aracSec('uzunluk'); toast('Ölçek ayarlandı'); };
          pp.querySelector('#gS').onclick = () => { S.kal = 1; S.degisti = true; k2(); ciz(); };
        }); }
      if (IKI[t] && S.nokta.length === 2){ ekle({tur: t, p: S.nokta, renk: S.renk, kalin: S.kalin}); S.nokta = []; }
      if (t === 'aci' && S.nokta.length === 3){ ekle({tur: 'aci', p: S.nokta, renk: S.renk, kalin: S.kalin}); S.nokta = []; }
      if (t === 'guzergah' || t === 'alan'){ const L = t === 'alan' && S.nokta.length > 2 ? sayi(D.alan(S.nokta) * birimM() ** 2, 2) + ' m²' : yazOlcu(D.uzunluk(S.nokta) * birimM()); bilgi(`${L} — bitirmek için ✓`); }
      ciz();
    };

    /* dokunma: tek parmak araç / kaydırma, iki parmak yakınlaştırma */
    const ptr = new Map(); let sur = null, iki = null, kalemN = null;
    const yer = e => { const r = tv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    tv.addEventListener('pointerdown', e => { tv.setPointerCapture(e.pointerId); const q = yer(e); ptr.set(e.pointerId, q);
      if (ptr.size === 1){ sur = {q, ox: g.ox, oy: g.oy, oyn: false};
        if (S.arac === 'kalem'){ kalemN = {tur: 'kalem', p: [dun(...q)], renk: S.renk, kalin: S.kalin}; notlar.push(kalemN); }
        if (S.arac === 'pencere') S.pencere = [q, q]; }
      else if (ptr.size === 2){ if (kalemN){ notlar.splice(notlar.indexOf(kalemN), 1); kalemN = null; } const [a, b] = [...ptr.values()]; iki = {d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: g.s, m: dun((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)}; sur = null; S.pencere = null; } });
    tv.addEventListener('pointermove', e => { if (!ptr.has(e.pointerId)) return; const q = yer(e); ptr.set(e.pointerId, q);
      if (iki && ptr.size === 2){ const [a, b] = [...ptr.values()], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; g.s = Math.max(1e-9, iki.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / (iki.d || 1)); g.ox = mx - iki.m[0] * g.s; g.oy = my + iki.m[1] * g.s; ciz(); return; }
      if (!sur) return; const dx = q[0] - sur.q[0], dy = q[1] - sur.q[1]; if (Math.hypot(dx, dy) > 8) sur.oyn = true;
      if (kalemN){ kalemN.p.push(dun(...q)); ciz(); return; }
      if (S.pencere){ S.pencere[1] = q; ciz(); return; }
      if (sur.oyn){ g.ox = sur.ox + dx; g.oy = sur.oy + dy; ciz(); } });
    const birak = e => { const q = yer(e); ptr.delete(e.pointerId); if (ptr.size < 2) iki = null;
      if (kalemN){ if (kalemN.p.length > 1){ geriY.push({tur: 'ekle', n: kalemN}); ileriY.length = 0; S.degisti = true; } else notlar.splice(notlar.indexOf(kalemN), 1); kalemN = null; ciz(); }
      else if (S.pencere){ const [a, b] = S.pencere; S.pencere = null; if (Math.abs(b[0] - a[0]) > 20 && Math.abs(b[1] - a[1]) > 20){ const w1 = dun(Math.min(a[0], b[0]), Math.min(a[1], b[1])), w2 = dun(Math.max(a[0], b[0]), Math.max(a[1], b[1])); g = gorunumSigdir({sinir: [w1[0], w2[1], w2[0], w1[1]]}, W, H); } aracSec('kaydir'); ciz(); }
      else if (sur && !sur.oyn) dokun(dun(...q));
      if (!ptr.size) sur = null; };
    tv.addEventListener('pointerup', birak);
    tv.addEventListener('pointercancel', e => { ptr.delete(e.pointerId); sur = null; iki = null; });
    tv.addEventListener('wheel', e => { e.preventDefault(); const q = yer(e), k = e.deltaY < 0 ? 1.25 : 1 / 1.25, m = dun(...q); g.s *= k; g.ox = q[0] - m[0] * g.s; g.oy = q[1] + m[1] * g.s; ciz(); }, {passive: false});

    /* üst düğmeler */
    const kaydet = async (sessiz) => { v.notlar = notlar; v.kal = S.kal; v.d.birim = S.birim; await VT.veriKoy(v); S.degisti = false; dugmeler(); if (!sessiz) toast('Kaydedildi'); Reklam.islem(); };
    const kapat = () => { if (S.degisti) kaydet(true); window.removeEventListener('resize', boyut); kap.remove(); geriKanca = null; projeler(); };
    const geriAl = () => { const s = geriY.pop(); if (!s) return; if (s.tur === 'ekle') notlar.splice(notlar.indexOf(s.n), 1); else notlar.push(s.n); ileriY.push(s); S.degisti = true; ciz(); };
    const ileriAl = () => { const s = ileriY.pop(); if (!s) return; if (s.tur === 'ekle') notlar.push(s.n); else notlar.splice(notlar.indexOf(s.n), 1); geriY.push(s); S.degisti = true; ciz(); };
    const disaAktar = async tur => {
      const yuk = 2400, oran = W / H, cw = oran >= 1 ? yuk : Math.round(yuk * oran), ch = oran >= 1 ? Math.round(yuk / oran) : yuk;
      const c2 = document.createElement('canvas'); c2.width = cw; c2.height = ch; const x2 = c2.getContext('2d'); x2.fillStyle = arka ? '#fff' : '#000'; x2.fillRect(0, 0, cw, ch);
      const k = cw / W, g2 = {s: g.s * k, ox: g.ox * k, oy: g.oy * k};
      if (arka) x2.drawImage(arka.base, g2.ox, g2.oy - arka.H * g2.s, arka.W * g2.s, arka.H * g2.s);
      cizimiCiz(x2, S.karsi ? S.karsi.d : d, g2, cw, ch, S.karsi ? new Set() : gizli, false);
      const eskiCx = cx, eskiG = g; // notları da aynı ölçekle çiz
      const ekr2 = ([X, Y]) => [X * g2.s + g2.ox, -Y * g2.s + g2.oy];
      x2.save(); x2.scale(1, 1); for (const n of notlar){ x2.save(); x2.strokeStyle = x2.fillStyle = n.renk; x2.lineWidth = (n.kalin || 3) * k; x2.lineCap = x2.lineJoin = 'round'; const P2 = n.p.map(ekr2);
        if (['uzunluk', 'guzergah', 'kalem', 'cizgi', 'aci', 'ok', 'boyut', 'alan'].includes(n.tur)){ x2.beginPath(); P2.forEach((q, i) => i ? x2.lineTo(q[0], q[1]) : x2.moveTo(q[0], q[1])); if (n.tur === 'alan') x2.closePath(); x2.stroke(); }
        if (n.tur === 'dikdortgen' || n.tur === 'bulut'){ const [a, b] = P2; x2.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); }
        if (n.tur === 'foto'){ x2.beginPath(); x2.arc(P2[0][0], P2[0][1] - 16 * k, 14 * k, 0, 7); x2.fill(); }
        if (n.tur === 'daire'){ x2.beginPath(); x2.arc(P2[0][0], P2[0][1], Math.hypot(P2[1][0] - P2[0][0], P2[1][1] - P2[0][1]), 0, 7); x2.stroke(); }
        const et = n.tur === 'uzunluk' || n.tur === 'guzergah' || n.tur === 'boyut' ? yazOlcu(D.uzunluk(n.p) * birimM()) : n.tur === 'alan' ? sayi(D.alan(n.p) * birimM() ** 2, 2) + ' m²' : n.tur === 'yazi' || n.tur === 'foto' ? (n.t || '') : '';
        if (et){ x2.font = `700 ${16 * k}px system-ui`; x2.fillText(et, P2[P2.length - 1][0] + 6 * k, P2[P2.length - 1][1] - 6 * k); }
        x2.restore(); } x2.restore();
      const url = c2.toDataURL('image/jpeg', .9), ad = p.ad.replace(/[\\/:*?"<>|]/g, '-');
      const bayt = u => { const b = atob(u.split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
      const veri = tur === 'pdf' ? T.pdfYap([{jpeg: bayt(url), w: cw, h: ch}]) : bayt(url);
      const isim = ad + (tur === 'pdf' ? '.pdf' : '.jpg'), mime = tur === 'pdf' ? 'application/pdf' : 'image/jpeg';
      if (window.EMNative && window.EMNative.call){ let s = ''; for (let i = 0; i < veri.length; i += 32768) s += String.fromCharCode(...veri.subarray(i, i + 32768)); try { await window.EMNative.call({action: 'shareFile', name: isim, mime, base64: btoa(s)}); } catch(e){ toast('Paylaşılamadı'); } }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([veri], {type: mime})); a.download = isim; a.click(); }
      Reklam.islem();
    };
    kap.querySelectorAll('.cz-d').forEach(b => b.onclick = () => {
      const i = b.dataset.i;
      if (i === 'kapat') return kapat();
      if (i === 'kaydet') return kaydet();
      if (i === 'geri') return geriAl();
      if (i === 'ileri') return ileriAl();
      if (i === 'sigdir'){ g = gorunumSigdir(d, W, H); return ciz(); }
      if (i === 'pencere'){ S.arac = 'pencere'; bilgi('Yakınlaştırılacak alanı parmağınla çerçevele', 2500); return; }
      if (i === 'tam'){ kap.classList.toggle('tam'); setTimeout(boyut, 30); return; }
      if (i === 'daha') return perde(`<h2>${kacis(p.ad)}</h2><div class="secenekler" style="grid-template-columns:1fr"><button data-m="pdf">PDF olarak paylaş</button><button data-m="jpg">Resim olarak paylaş</button>${arka && arka.N > 1 ? `<button data-m="sayfa">Başka sayfa aç (${arka.no}/${arka.N})</button>` : ''}${arka ? '<button data-m="dis">Telefonun PDF uygulamasıyla aç</button>' : `<button data-m="karsi">${S.karsi ? 'Karşılaştırmayı kapat' : 'Eski revizyonla karşılaştır'}</button>`}<button data-m="fav">${p.fav ? '☆ Favorilerden çıkar' : '★ Favorilere ekle'}</button><button data-m="temizle" style="color:var(--kotu)">Bütün notları sil</button></div>
        <div class="not">Ölçüm birimi: ${D.BIRIM[S.birim] || 'mm'}${S.kal !== 1 ? ' · ölçek düzeltildi' : ''}</div>`, (pp, k2) => {
        pp.querySelectorAll('[data-m]').forEach(x => x.onclick = async () => { k2(); const m = x.dataset.m;
          if (m === 'pdf' || m === 'jpg') return disaAktar(m);
          if (m === 'sayfa'){ if (S.degisti) await kaydet(true); window.removeEventListener('resize', boyut); kap.remove(); geriKanca = null; return ac(p.id); }
          if (m === 'dis') return pdfAc(p);
          if (m === 'karsi') return karsilastir();
          if (m === 'fav'){ p.fav = !p.fav; await VT.ozet(p); toast(p.fav ? 'Favorilere eklendi' : 'Favorilerden çıkarıldı'); }
          if (m === 'temizle'){ if (!notlar.length) return; geriY.push(...notlar.map(n => ({tur: 'sil', n}))); notlar.length = 0; S.degisti = true; ciz(); } }); });
    });
    // revizyon karşılaştırma: bu çizim yeni, seçilen eski kabul edilir; çizgiler uçlarına göre eşleştirilir
    const karsilastir = async () => {
      if (S.karsi){ S.karsi = null; bilgi(''); return ciz(); }
      const liste = (await VT.liste()).filter(q => q.id !== p.id && q.tur !== 'pdf').sort((a, b) => (b.acilis || b.tarih) - (a.acilis || a.tarih));
      if (!liste.length) return toast('Karşılaştırmak için önce eski revizyonu da projelere ekle');
      perde(`<h2>Eski revizyonu seç</h2><p class="alt-baslik">Yeşil: yeni eklenen · Kırmızı: kaldırılan · Gri: değişmeyen</p><div class="secenekler" style="grid-template-columns:1fr">${liste.slice(0, 40).map(q => `<button data-r="${q.id}">${kacis(q.ad)}</button>`).join('')}</div>`, (pp, k2) => {
        pp.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { k2();
          const q = liste.find(x => x.id === b.dataset.r);
          try { if (q.tur === 'ham') await hamCevir(q); } catch(e){ return toast('Eski çizim açılamadı'); }
          const v2 = await VT.veri(q.id); if (!v2 || !v2.d) return toast('Eski çizim açılamadı');
          const d2 = v2.d, tol = (Math.max(d.sinir[2] - d.sinir[0], d.sinir[3] - d.sinir[1]) / 20000) || 1;
          const an = pts => { const f = z => Math.round(z[0] / tol) + ',' + Math.round(z[1] / tol), a = pts.map(f).join(';'), r = [...pts].reverse().map(f).join(';'); return a < r ? a : r; };
          const A2 = new Set(d.cizgiler.map(c => an(c.p)));
          let eski = d2.cizgiler, hiza = false;
          const say = L => { let n = 0; for (const c of L) if (A2.has(an(c.p))) n++; return n; };
          if (say(eski) < Math.min(eski.length, d.cizgiler.length) * .05){ // farklı konum ya da birimle çizilmiş: çerçeveye göre hizala
            const s0 = d.sinir, s1 = d2.sinir, k = ((s0[2] - s0[0]) / ((s1[2] - s1[0]) || 1)) || 1;
            const t = eski.map(c => ({...c, p: c.p.map(z => [(z[0] - s1[0]) * k + s0[0], (z[1] - s1[1]) * k + s0[1]])}));
            if (say(t) > say(eski)){ eski = t; hiza = true; }
          }
          const B = new Set(eski.map(c => an(c.p))), cz = []; let yeni = 0, giden = 0;
          for (const c of d.cizgiler){ const ayni = B.has(an(c.p)); if (!ayni) yeni++; cz.push({...c, r: ayni ? '#555b66' : '#34c759', k: ''}); }
          for (const c of eski) if (!A2.has(an(c.p))){ giden++; cz.push({...c, r: '#ff3b30', k: ''}); }
          const s0 = d.sinir, s1 = hiza ? d.sinir : d2.sinir;
          S.karsi = {d: {cizgiler: cz, yazilar: [], katmanlar: [], sinir: [Math.min(s0[0], s1[0]), Math.min(s0[1], s1[1]), Math.max(s0[2], s1[2]), Math.max(s0[3], s1[3])]}};
          bilgi(`${q.ad} ile: ${yeni.toLocaleString('tr-TR')} yeni · ${giden.toLocaleString('tr-TR')} kaldırılan çizgi${hiza ? ' (konumlar hizalandı)' : ''}`); ciz();
        }); });
    };
    geriKanca = () => { if (kap.classList.contains('tam')){ kap.classList.remove('tam'); setTimeout(boyut, 30); return true; } if (S.nokta.length){ S.nokta = []; bilgi(''); ciz(); return true; } kapat(); return true; };
    window.addEventListener('resize', boyut);
    // ilk kurulum
    altCiz();
    requestAnimationFrame(boyut);
    if (arka){
      toast(`Sayfa ${arka.no}/${arka.N}`);
      if (!v.kal) perde(`<h2>Çizim ölçeği</h2><p class="alt-baslik">Ölçümlerin doğru çıkması için PDF'in ölçeğini seç. Emin değilsen "Ölçek" aracıyla bilinen bir ölçüyü işaretle.</p><div class="secenekler">${[20, 50, 100, 200, 500, 1000].map(o2 => `<button data-o="${o2}" class="${o2 === 100 ? 'on' : ''}">1/${o2}</button>`).join('')}</div><div class="yanyana"><button class="dugme ikincil" id="oB">Bilinen ölçüyle ayarla</button></div>`, (pp, k2) => {
        pp.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { S.kal = 0.35278 * +b.dataset.o; S.birim = 4; S.degisti = true; k2(); kaydet(true); toast('Ölçek 1/' + b.dataset.o); });
        pp.querySelector('#oB').onclick = () => { k2(); S.kat = 'olcum'; aracSec('olcek'); };
      });
    } else toast(`${d.katmanlar.length} katman · ${d.cizgiler.length.toLocaleString('tr-TR')} çizgi`);
  }

  let geriKanca = null;
  // telefonun "HızırUsta ile aç" özelliği: yerli kabuk dosyayı base64 olarak verir
  window.__dosyaAc = (ad, b64) => { try { const b = atob(b64), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); const k = document.getElementById('cizici'); if (k) k.remove(); geriKanca = null; projeler().then(() => girdi(new File([a], ad))); } catch(e){ toast('Dosya açılamadı'); } };
  // büyük dosyalar (RAR/ZIP arşivleri) telefon kabuğundan adres olarak gelir
  window.__dosyaUrl = async (ad, url) => { try { const r = await fetch(url); if (!r.ok) throw 0; const b = await r.blob(); const k = document.getElementById('cizici'); if (k) k.remove(); geriKanca = null; await projeler(); girdi(new File([b], ad)); } catch(e){ toast('Dosya açılamadı'); } };
  return {hazirKesif, projeSec, projeOzeti, kesifAc, projeler, ac: async f => { await projeler(); return girdi(f); }, goster: id => ac(id), son: async n => { try { return (await VT.liste()).sort((a, b) => (b.acilis || b.tarih) - (a.acilis || a.tarih)).slice(0, n); } catch(e){ return []; } }, geri: () => geriKanca ? geriKanca() : false};
}

/* ---------- simgeler ---------- */
const s = (d, ek = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${ek}>${d}</svg>`;
const IKON = {
  kapat: s('<path d="M6 6l12 12M18 6L6 18"/>'), kaydet: s('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>'),
  geri: s('<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'), ileri: s('<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>'),
  pencere: s('<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M8 9V8h1M14 9V8h-1M8 13v1h1M14 13v1h-1"/>'), sigdir: s('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  tam: s('<path d="M8 3H3v5M21 8V3h-5M3 16v5h5M16 21h5v-5"/>'), daha: s('<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'),
  sol: s('<path d="M15 18l-6-6 6-6"/>'), tamam: s('<path d="M5 12l5 5L20 7"/>'), goz: s('<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'), gozk: s('<path d="M3 3l18 18M10.6 5.1A10.7 10.7 0 0 1 12 5c7 0 11 7 11 7a18 18 0 0 1-3.2 4M6.6 6.6A18 18 0 0 0 1 12s4 7 11 7a10 10 0 0 0 5.4-1.6"/>'),
  k_olcum: s('<rect x="2" y="7" width="20" height="10" rx="2"/><path d="M6 7v4M10 7v3M14 7v4M18 7v3"/>'), k_aciklama: s('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>'),
  k_ciz: s('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'), k_katman: s('<path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/>'),
  k_renk: s('<circle cx="12" cy="12" r="10"/><circle cx="8" cy="9" r="1.5" fill="currentColor"/><circle cx="15" cy="8" r="1.5" fill="currentColor"/><circle cx="16.5" cy="14" r="1.5" fill="currentColor"/>'),
  a_kaydir: s('<path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/>'), a_uzunluk: s('<path d="M3 12h18M3 8v8M21 8v8"/>'),
  a_guzergah: s('<circle cx="5" cy="18" r="2"/><circle cx="12" cy="6" r="2"/><circle cx="19" cy="16" r="2"/><path d="M6.5 16.5l4-9M13.5 7.5l4.5 7"/>'), a_alan: s('<path d="M4 20L7 4l13 4-3 12z"/>'),
  a_aci: s('<path d="M4 20h16M4 20L16 6"/><path d="M10 20a6 6 0 0 0-2-4.5"/>'), a_olcek: s('<path d="M12 3v18M5 7h14M5 7l-3 7a4 4 0 0 0 6 0zM19 7l-3 7a4 4 0 0 0 6 0z"/>'),
  a_aktar: s('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'), a_kalem: s('<path d="M3 17c3-3 5 3 8 0s3-7 6-7 3 4 4 4"/>'), a_yazi: s('<path d="M4 6V4h16v2M9 20h6M12 4v16"/>'), a_foto: s('<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'),
  a_ok: s('<path d="M5 19L19 5M10 5h9v9"/>'), a_bulut: s('<path d="M7 18a4 4 0 0 1-.5-8A5 5 0 0 1 16 8a4 4 0 0 1 1 8z"/>'), a_sil: s('<path d="M20 20H8l-5-5 10-10 8 8-6 7"/><path d="M6 12l7 7"/>'),
  a_cizgi: s('<path d="M4 20L20 4"/>'), a_dikdortgen: s('<rect x="3" y="6" width="18" height="12" rx="1"/>'), a_daire: s('<circle cx="12" cy="12" r="8"/>'), a_boyut: s('<path d="M3 12h18M3 8v8M21 8v8M7 10l-4 2 4 2M17 10l4 2-4 2"/>')
};

export const vtHazir = () => VT.ac(); // yedekten geri yüklemeden önce veritabanını uygulamanın şemasıyla oluşturur
