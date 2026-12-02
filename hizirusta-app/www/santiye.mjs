// SantiyeX — Şantiye yönetimi (29 Kasım 2026): blok/kat iş takibi, günlük rapor, eksik listesi, malzeme talebi ve stok, tutanaklar.
// Her şey telefonda (IndexedDB) saklanır; raporlar yazdırılır, PDF olarak kaydedilir veya WhatsApp'la gönderilir.

import * as ILR from './ilerleme.mjs';
import {excelYap, excelOku, paylas} from './dosyalar.mjs';

const VT = {
  db: null,
  ac(){ return this.db || (this.db = new Promise((ok, no) => { const r = indexedDB.open('santiyex-santiye', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('santiye', {keyPath: 'id'}); const k = d.createObjectStore('kayit', {keyPath: 'id'}); k.createIndex('sid', 'sid'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); },
  async is(depo, kip, f){ const d = await this.ac(); return new Promise((ok, no) => { const t = d.transaction(depo, kip), r = f(t.objectStore(depo)); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); }); },
  santiyeler(){ return this.is('santiye', 'readonly', s => s.getAll()); },
  santiye(id){ return this.is('santiye', 'readonly', s => s.get(id)); },
  santiyeKoy(x){ return this.is('santiye', 'readwrite', s => s.put(x)); },
  kayitlar(sid){ return this.is('kayit', 'readonly', s => s.index('sid').getAll(sid)); },
  kayitKoy(x){ return this.is('kayit', 'readwrite', s => s.put(x)); },
  kayitSil(id){ return this.is('kayit', 'readwrite', s => s.delete(id)); },
  async santiyeSil(id){ const k = await this.kayitlar(id); await this.is('kayit', 'readwrite', s => { k.forEach(x => s.delete(x.id)); }); await this.is('santiye', 'readwrite', s => s.delete(id)); }
};
const yeniId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const bugun = () => new Date().toISOString().slice(0, 10);
const tarihYaz = t => t ? new Date(t).toLocaleDateString('tr-TR', {day: '2-digit', month: '2-digit', year: 'numeric'}) : '';

const IS_SABLON = {
  elektrik: ['Boru ve kutu montajı', 'Kablo çekimi', 'Buat ve kasalar', 'Anahtar ve priz montajı', 'Armatür montajı', 'Pano montajı', 'Test ve ölçüm'],
  insaat: ['Kalıp', 'Demir', 'Beton', 'Duvar', 'Sıva', 'Şap', 'Seramik', 'Boya'],
  mekanik: ['Pis su tesisatı', 'Temiz su tesisatı', 'Isıtma tesisatı', 'Vitrifiye montajı', 'Radyatör montajı', 'Basınç testi'],
  ince: ['Alçıpan', 'Sıva', 'Seramik', 'Parke', 'Kapı ve doğrama', 'Boya', 'Temizlik']
};
const ISG = ['Baret, yelek ve iş ayakkabısı kullanılıyor', 'İskele ve korkuluklar sağlam', 'Boşluk ve kenarlarda düşme koruması var', 'Elektrik panoları kapalı ve kilitli', 'Kaçak akım rölesi çalışıyor (test butonu)', 'Uzatma kabloları ve fişler sağlam',
  'Seyyar aydınlatma güvenli gerilimde', 'Merdiven ve geçitler sağlam, temiz', 'Yangın söndürücü yerinde ve dolu', 'İlk yardım dolabı dolu', 'Malzeme istifi düzenli', 'Uyarı ve yönlendirme levhaları yerinde', 'Kazı kenarları korumalı', 'Kişisel koruyucu donanım dağıtıldı'];
const TUTANAK = {
  isg: 'İş güvenliği günlük kontrol listesi', topraklama: 'Topraklama ölçüm tutanağı', yalitim: 'Yalıtım direnci ölçüm tutanağı', kar: 'Kaçak akım rölesi test tutanağı', teslim: 'Teslim tutanağı', bitim: 'İş bitim (tamamlama) tutanağı'
};

export function kur({ekran, toast, perde, kacis, depo, Reklam, yazdir, geri, hakedisAktar, api}){
  const $ = s => ekran.querySelector(s);
  const resim = (f, en = 1280) => new Promise((ok, no) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { const k = Math.min(1, en / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .72)); }; i.onerror = () => { URL.revokeObjectURL(u); no(); }; i.src = u; });
  const fotoSec = (cok = true, cek = false, en = 1280) => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = cok; if (cek) i.setAttribute('capture', 'environment'); i.onchange = async () => { const r = []; for (const f of i.files) try { r.push(await resim(f, en)); } catch(e){} ok(r); }; i.click(); });
  const wp = metin => open('https://wa.me/?text=' + encodeURIComponent(metin), '_blank');

  /* ---------- yazdırma: firma başlıklı belge ---------- */
  function baski(s, baslik, govde, imzalar = ['Hazırlayan', 'Kontrol eden']){
    const f = depo.al('firma', {});
    document.getElementById('belge').innerHTML = `<div class="bas"><div>${f.logo ? `<img src="${f.logo}" alt="">` : ''}<h2 style="margin:6px 0 0">${kacis(f.ad || '')}</h2><div>${kacis(f.tel || '')} ${kacis(f.adres || '')}</div></div>
      <div style="text-align:right"><h1 style="margin:0;font-size:18pt">${kacis(baslik)}</h1><div>${kacis(s.ad)}</div>${s.adres ? `<div>${kacis(s.adres)}</div>` : ''}</div></div>
      <div translate="no">${govde}</div>
      ${imzalar.length ? `<table style="margin-top:36px"><tr>${imzalar.map(a => `<td style="border:0;width:${100 / imzalar.length}%;vertical-align:top"><b>${kacis(a)}</b><br><br>Ad Soyad:<br><br>İmza:</td>`).join('')}</tr></table>` : ''}`;
    Reklam.islem(); setTimeout(() => yazdir(baslik + ' ' + s.ad), 80);
  }
  const fotoIzgara = fl => fl && fl.length ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0">${fl.map(u => `<img src="${u}" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:4px">`).join('')}</div>` : '';

  /* ---------- şantiye listesi ---------- */
  const ilerleme = s => { const g = ILR.genel(s); return g > 0 && g < 10 ? Math.round(g * 10) / 10 : Math.round(g); };
  const birimler = s => s.bloklar.flatMap(b => Array.from({length: s.kat}, (_, i) => `${b}${b ? '-' : ''}${s.katAd ? s.katAd[i] : i + 1}`));
  async function liste(){
    let L = []; try { L = await VT.santiyeler(); } catch(e){}
    L.sort((a, b) => (b.son || 0) - (a.son || 0));
    ekran.innerHTML = `<button class="geri">‹ Geri</button><div class="kart"><h2>Şantiyelerim</h2><p class="alt-baslik">İş takibi, günlük rapor, eksikler, malzeme ve tutanaklar.</p>
      ${L.map(s => `<div class="kart" data-s="${s.id}" style="cursor:pointer;margin:0 0 8px;padding:12px"><b>${kacis(s.ad)}</b>${s.ortak ? ' <span class="not">👥 ekip</span>' : ''}<div class="not" style="margin:2px 0 6px">${kacis(s.adres || '')}</div>
        <div style="height:8px;background:var(--alan);border-radius:4px;overflow:hidden"><div style="height:100%;width:${ilerleme(s)}%;background:var(--iyi)"></div></div><div class="not" style="margin-top:4px">%${ilerleme(s)} tamamlandı</div></div>`).join('') || '<p class="not">Henüz şantiye yok.</p>'}
      <div class="yanyana"><button class="dugme" id="sYeni">+ Yeni şantiye</button>${api ? '<button class="dugme ikincil" id="sKat">👥 Kodla katıl</button>' : ''}</div></div>`;
    $('.geri').onclick = geri;
    $('#sYeni').onclick = () => ayarlar(null);
    if ($('#sKat')) $('#sKat').onclick = () => ORT.katil();
    ekran.querySelectorAll('[data-s]').forEach(k => k.onclick = () => detay(k.dataset.s));
  }

  function ayarlar(s){
    const yeni = !s;
    s = s || {id: yeniId(), ad: '', adres: '', isveren: '', bas: bugun(), bloklar: ['A'], kat: 4, isler: IS_SABLON.elektrik.slice(), ilerleme: {}};
    ILR.hazirla(s);
    perde(`<h2>${yeni ? 'Yeni şantiye' : 'Şantiye bilgileri'}</h2>
      <label>Şantiye adı</label><input id="aAd" value="${kacis(s.ad)}" placeholder="Örn. Kandilli Konutları">
      <label>Adres</label><input id="aAdr" value="${kacis(s.adres)}">
      <label>İşveren</label><input id="aIs" value="${kacis(s.isveren || '')}">
      <div class="satir"><div><label>Bloklar (virgülle)</label><input id="aBl" value="${kacis(s.bloklar.join(', '))}" placeholder="A, B, C"></div><div><label>Kat sayısı</label><input id="aKat" type="number" min="1" value="${s.kat}"></div></div>
      <p class="not">İş kalemleri, payları ve hazır şablonlar: İlerleme sekmesinde ✎ Kalemler.</p>
      <div class="yanyana"><button class="dugme" id="aKay">Kaydet</button>${yeni ? '' : '<button class="dugme ikincil" id="aSil" style="color:var(--kotu)">Şantiyeyi sil</button>'}</div>`, (p, kapat) => {
      p.querySelector('#aKay').onclick = async () => {
        s.ad = p.querySelector('#aAd').value.trim(); if (!s.ad) return toast('Şantiye adı yaz');
        s.adres = p.querySelector('#aAdr').value.trim(); s.isveren = p.querySelector('#aIs').value.trim();
        const eskiB = (s.bloklar || []).slice(), eskiK = s.kat, eskiKA = s.katAd ? s.katAd.slice() : null;
        s.bloklar = p.querySelector('#aBl').value.split(',').map(x => x.trim()); if (!s.bloklar.filter(Boolean).length) s.bloklar = [''];
        s.kat = Math.max(1, Math.min(80, parseInt(p.querySelector('#aKat').value) || 1));
        const tasindi = !yeni && ILR.birimAdTasi(s, eskiB, eskiK, eskiKA);
        s.son = Date.now(); if (s.ortak){ ILR.hazirla(s)._yapi = true; } await VT.santiyeKoy(s); if (s.ortak) ORT.gonder(s); kapat(); toast(tasindi ? 'Kaydedildi; ilerleme ve fotoğraflar yeni blok adlarına taşındı' : 'Kaydedildi'); detay(s.id);
      };
      if (!yeni) p.querySelector('#aSil').onclick = () => perde(`<h2>Şantiye silinsin mi?</h2><p class="alt-baslik">"${kacis(s.ad)}" ve bütün raporları, eksikleri, tutanakları silinir. Geri alınamaz.</p><div class="yanyana"><button class="dugme" id="eS" style="background:var(--kotu)">Sil</button><button class="dugme ikincil" id="eV">Vazgeç</button></div>`, (q, k2) => {
        q.querySelector('#eV').onclick = k2; q.querySelector('#eS').onclick = async () => { await VT.santiyeSil(s.id); k2(); kapat(); toast('Silindi'); liste(); }; });
    });
  }

  /* ---------- şantiye ayrıntısı ---------- */
  let sekme = 'ilerleme';
  async function detay(id, sek){
    if (sek) sekme = sek;
    const s = await VT.santiye(id); if (!s) return liste();
    s.son = Date.now(); VT.santiyeKoy(s);
    const K = (await VT.kayitlar(id)).sort((a, b) => (b.tarih || '').localeCompare(a.tarih || '') || b.zaman - a.zaman);
    const acikEksik = K.filter(k => k.tur === 'eksik' && !k.tamam).length;
    const SEK = [['ilerleme', 'İlerleme'], ['rapor', 'Günlük rapor'], ['eksik', `Eksikler${acikEksik ? ' (' + acikEksik + ')' : ''}`], ['malzeme', 'Malzeme'], ['tutanak', 'Tutanak']];
    ekran.innerHTML = `<button class="geri">‹ Şantiyeler</button><div class="kart"><div style="display:flex;align-items:center;gap:8px"><h2 style="flex:1;margin:0">${kacis(s.ad)}</h2><button class="dugme ikincil" id="dAyar" style="padding:8px 12px">⚙</button></div>
      <p class="alt-baslik" style="margin:4px 0 10px">${kacis(s.adres || '')}${s.isveren ? ' · ' + kacis(s.isveren) : ''} · %${ilerleme(s)} tamamlandı</p>
      <div class="secenekler" style="grid-template-columns:repeat(5,1fr);gap:4px">${SEK.map(([k, a]) => `<button data-sek="${k}" class="${sekme === k ? 'on' : ''}" style="padding:9px 2px;font-size:11.5px">${a}</button>`).join('')}</div></div><div id="sIc"></div>`;
    $('.geri').onclick = () => liste();
    $('#dAyar').onclick = () => ayarlar(s);
    ekran.querySelectorAll('[data-sek]').forEach(b => b.onclick = () => detay(id, b.dataset.sek));
    const ic = $('#sIc');
    ({ilerleme: ilerlemeEkrani, rapor: raporEkrani, eksik: eksikEkrani, malzeme: malzemeEkrani, tutanak: tutanakEkrani})[sekme](s, K, ic);
    scrollTo(0, 0);
  }

  /* ---------- 1. İlerleme: blok ve kat bazında iş takibi ---------- */
  /* ---------- ekiple ortak iş takibi: paylaşım kodu, sunucu üzerinden birkaç saniyede eşitleme ---------- */
  const benimAd = () => depo.al('ilrAd', '') || (depo.al('firma', {}).ad || '');
  const yapiAl = s => { const I = ILR.hazirla(s); return {ad: s.ad, adres: s.adres || '', isveren: s.isveren || '', bloklar: s.bloklar, kat: s.kat, katAd: s.katAd || null, kalemler: I.kalemler, mod: I.mod, daire: I.daire, bedel: I.bedel}; };
  const ORT = {
    kilit: {}, sayac: null,
    async cek(s){ // sunucudaki son hâli al, yerelde gönderilmemiş değişiklikleri üstüne koy
      const r = await api('/ortak/' + s.ortak.kod + '?surum=' + (s.ortak.surum || 0)); if (!r.yapi) return false;
      const I = ILR.hazirla(s), bek = I._ops || [];
      if (!I._yapi){ const y = r.yapi; Object.assign(s, {ad: y.ad, adres: y.adres, isveren: y.isveren, bloklar: y.bloklar, kat: y.kat}); if (y.katAd) s.katAd = y.katAd; else delete s.katAd;
        Object.assign(I, {kalemler: y.kalemler, mod: y.mod, daire: y.daire || {}, bedel: y.bedel || 0}); }
      I.deger = r.deger || {}; for (const o of bek) if (o.tip === 'd'){ if (o.v) I.deger[o.h] = o.v; else delete I.deger[o.h]; }
      I.gecmis = (r.gecmis || []).map(g => ({t: g.t, k: g.k, h: g.h, e: g.e, y: g.y, ...(g.olay ? {olay: g.olay} : {})}));
      const eski = I.foto || {}, yeni = {}, varId = new Set();
      for (const L of Object.values(eski)) for (const f of L) varId.add(f.id);
      const bekF = bek.filter(o => o.tip === 'f'), silF = new Set(bek.filter(o => o.tip === 'fs').map(o => o.id));
      let getir = 0;
      for (const m of r.foto || []){ if (silF.has(m.id)) continue; let f = Object.values(eski).flat().find(x => x.id === m.id);
        if (!f && getir < 12){ getir++; try { const g = await api(`/ortak/${s.ortak.kod}/foto/${m.id}`); f = {id: m.id, u: g.u, t: m.t, k: m.k}; } catch(e){} }
        if (f) (yeni[m.h] = yeni[m.h] || []).push(f); }
      for (const o of bekF) if (!(yeni[o.h] || []).some(x => x.id === o.id)) (yeni[o.h] = yeni[o.h] || []).push({id: o.id, u: o.u, t: o.t, k: o.k});
      I.foto = yeni; s.ortak.uyeler = r.uyeler || []; s.ortak.surum = getir >= 12 ? -1 : r.surum; // eksik fotoğraf kaldıysa bir sonraki turda yine al
      await VT.santiyeKoy(s); return true;
    },
    async gonder(s, ikinci){
      if (!s.ortak || this.kilit[s.id]) return; this.kilit[s.id] = true;
      try {
        const I = ILR.hazirla(s);
        while ((I._ops || []).length || I._yapi){
          const L = I._ops || [], fi = L.findIndex(o => o.tip === 'f');
          const paket = fi === 0 ? [L[0]] : L.slice(0, fi < 0 ? 300 : fi).slice(0, 300); // fotoğraflar tek tek gider
          const yapiVar = !!I._yapi;
          let r;
          try { r = await api(`/ortak/${s.ortak.kod}/ops`, {yontem: 'POST', govde: {ops: paket, yapi: yapiVar ? yapiAl(s) : undefined}}); }
          catch(e){ if (/CAKISMA/.test(e.message) && !ikinci){ s.ortak.surum = -1; await this.cek(s); this.kilit[s.id] = false; return this.gonder(s, true); } throw e; }
          I._ops = (I._ops || []).filter(o => !paket.includes(o)); if (yapiVar) I._yapi = false;
          s.ortak.surum = r.surum; await VT.santiyeKoy(s);
        }
      } catch(e){ /* çevrim dışı: kuyruk telefonda kalır, sonra gider */ }
      finally { this.kilit[s.id] = false; }
    },
    izle(s, ic, yenile){
      clearInterval(this.sayac); if (!s.ortak) return;
      if (!ic._ortakDinle){ ic._ortakDinle = true; const d = () => { ic._sonDokunma = Date.now(); }; ic.addEventListener('touchstart', d, {passive: true}); ic.addEventListener('mousedown', d); }
      const tur = async () => {
        if (!ic.isConnected){ clearInterval(this.sayac); return; }
        if (document.hidden || this.kilit[s.id]) return;
        await this.gonder(s);
        try { const d = await this.cek(s); if (d && Date.now() - (ic._sonDokunma || 0) > 3000 && !document.querySelector('.perde') && !document.querySelector('.ilr-etiket')) yenile(); } catch(e){}
      };
      this.sayac = setInterval(tur, 6000);
    },
    ekran(s, kaydetS, sonra){
      if (!s.ortak) return perde(`<h2>Ekiple paylaş</h2><p class="alt-baslik">İş takibi tablosu için bir paylaşım kodu oluşur. Kodu verdiğin ekip arkadaşları aynı tabloyu görür ve işaretler; değişiklikler birkaç saniyede herkese gider.</p>
        <p class="not">Paylaşılan: kalemler, katlar, işaretler, fotoğraflar ve geçmiş. Günlük rapor, eksik ve malzeme listeleri senin telefonunda kalır.</p>
        <label>Adın (ekip görecek)</label><input id="oA" value="${kacis(benimAd())}" placeholder="Örn. Ömer">
        <div class="yanyana"><button class="dugme tam" id="oK">Paylaşım kodu oluştur</button></div>`, (p, kapat) => {
        p.querySelector('#oK').onclick = async e => { const ad = p.querySelector('#oA').value.trim(); if (!ad) return toast('Adını yaz'); depo.koy('ilrAd', ad); e.target.disabled = true;
          try { const I = ILR.hazirla(s), r = await api('/ortak', {yontem: 'POST', govde: {ad, yapi: yapiAl(s), deger: I.deger, gecmis: (I.gecmis || []).slice(-3000)}});
            s.ortak = {kod: r.kod, surum: r.surum}; I._ops = []; I._yapi = false;
            for (const [h, L] of Object.entries(I.foto || {})) for (const f of L) I._ops.push({tip: 'f', h, ...f});
            await VT.santiyeKoy(s); kapat(); sonra(); this.gonder(s); this.ekran(s, kaydetS, sonra);
          } catch(x){ e.target.disabled = false; toast(x.message); } }; });
      const U = s.ortak.uyeler || [];
      perde(`<h2>Ekip: ${kacis(s.ortak.kod)}</h2><p class="alt-baslik">Bu kodu ekip arkadaşına gönder. SantiyeX → Şantiyelerim → "Kodla katıl" ile aynı tabloya girer.</p>
        <div style="font-size:28px;font-weight:800;letter-spacing:2px;text-align:center;padding:12px;background:var(--alan);border-radius:12px;user-select:all">${kacis(s.ortak.kod)}</div>
        <div class="yanyana"><button class="dugme" id="oW">WhatsApp ile gönder</button><button class="dugme ikincil" id="oC">Kopyala</button></div>
        <label style="margin-top:12px">Ekip (${U.length})</label><div class="not" style="line-height:1.7">${U.map(u => `${kacis(u.ad || 'İsimsiz')}${u.son ? ' · son ' + new Date(u.son).toLocaleString('tr-TR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}) : ''}`).join('<br>') || '—'}</div>
        <div class="yanyana" style="margin-top:12px"><button class="dugme ikincil" id="oX" style="color:var(--kotu)">Ekipten çık</button></div>`, (p, kapat) => {
        p.querySelector('#oW').onclick = () => wp(`"${s.ad}" şantiyesinin iş takibi tablosuna katıl.\nSantiyeX → Şantiyelerim → Kodla katıl\nKod: ${s.ortak.kod}\n\nUygulama: https://tusneldax.com/hizirusta/`);
        p.querySelector('#oC').onclick = async () => { try { await navigator.clipboard.writeText(s.ortak.kod); toast('Kopyalandı'); } catch(e){ toast(s.ortak.kod); } };
        p.querySelector('#oX').onclick = () => perde(`<h2>Ekipten çıkılsın mı?</h2><p class="alt-baslik">Tablo telefonunda kalır ama artık eşitlenmez.${'' } Paylaşımı açan sensen paylaşım herkes için kapanır.</p><div class="yanyana"><button class="dugme" id="eE" style="background:var(--kotu)">Çık</button><button class="dugme ikincil" id="eH">Vazgeç</button></div>`, (q, k2) => {
          q.querySelector('#eH').onclick = k2;
          q.querySelector('#eE').onclick = async () => { try { await api('/ortak/' + s.ortak.kod, {yontem: 'DELETE'}); } catch(e){} delete s.ortak; await VT.santiyeKoy(s); k2(); kapat(); sonra(); toast('Ekipten çıkıldı'); }; });
      });
    },
    katil(){
      perde(`<h2>Kodla katıl</h2><p class="alt-baslik">Ekip arkadaşının gönderdiği paylaşım kodunu yaz.</p>
        <label>Kod</label><input id="kK" placeholder="SXT-XXXXXXX" style="text-transform:uppercase">
        <label>Adın (ekip görecek)</label><input id="kA" value="${kacis(benimAd())}">
        <div class="yanyana"><button class="dugme tam" id="kG">Katıl</button></div>`, (p, kapat) => {
        p.querySelector('#kG').onclick = async e => {
          const kod = p.querySelector('#kK').value.trim().toUpperCase().replace(/\s/g, ''), ad = p.querySelector('#kA').value.trim();
          if (!kod) return toast('Kodu yaz'); if (!ad) return toast('Adını yaz'); depo.koy('ilrAd', ad); e.target.disabled = true;
          try {
            const L = await VT.santiyeler(), var_ = L.find(x => x.ortak && x.ortak.kod === kod); if (var_){ kapat(); return detay(var_.id); }
            const r = await api(`/ortak/${kod}/katil`, {yontem: 'POST', govde: {ad}}), y = r.yapi;
            const s = {id: yeniId(), ad: y.ad, adres: y.adres || '', isveren: y.isveren || '', bas: bugun(), bloklar: y.bloklar, kat: y.kat, isler: [], ilerleme: {}, son: Date.now(), ortak: {kod, surum: -1}};
            if (y.katAd) s.katAd = y.katAd;
            s.ilr = {surum: 2, mod: y.mod, kalemler: y.kalemler, deger: {}, bedel: y.bedel || 0, daire: y.daire || {}};
            await VT.santiyeKoy(s); await this.cek(s).catch(() => {}); kapat(); toast('Ekibe katıldın'); detay(s.id);
          } catch(x){ e.target.disabled = false; toast(x.message); }
        };
      });
    }
  };
  const bildirimKur = window.EMNative && window.EMNative.call ? (id, x) => { try { window.EMNative.call(x ? {action: 'bildirim', id, ...x} : {action: 'bildirimSil', id}).catch(() => {}); } catch(e){} } : null;
  const IL = ILR.kur({perde, toast, kacis, baski: (s, b, g, i) => baski(s, b, g, i), kaydet: paylas, wp, tarihYaz, excelYap, excelOku, hakedisAktar: x => hakedisAktar(x),
    fotoSec: (cok, cek) => fotoSec(cok, cek, 960), kim: benimAd, bildirimKur, ortak: api ? {izle: (s, ic, y) => ORT.izle(s, ic, y), ekran: (s, k, y) => ORT.ekran(s, k, y)} : null});
  function ilerlemeEkrani(s, K, ic){
    IL.ekran(s, ic, async yalnizGorunum => { s.son = Date.now(); await VT.santiyeKoy(s); if (s.ortak && !yalnizGorunum) ORT.gonder(s); });
  }

  /* ---------- 2. Günlük rapor ---------- */
  const HAVA = ['Güneşli', 'Parçalı bulutlu', 'Bulutlu', 'Yağmurlu', 'Karlı', 'Rüzgârlı', 'Sisli'];
  function raporEkrani(s, K, ic){
    const R = K.filter(k => k.tur === 'rapor');
    ic.innerHTML = `<div class="kart"><div class="yanyana" style="margin:0 0 10px"><button class="dugme" id="rYeni">+ Bugünün raporu</button></div>
      ${R.map(r => `<div class="kart" data-r="${r.id}" style="margin:0 0 8px;padding:12px;cursor:pointer"><b>${tarihYaz(r.tarih)}</b> · ${kacis(r.hava || '')} ${r.sicaklik !== '' && r.sicaklik != null ? kacis(r.sicaklik) + '°C' : ''} · ${(+r.usta || 0) + (+r.kalfa || 0) + (+r.isci || 0)} kişi
        <div class="not" style="margin-top:4px">${kacis((r.isler || '').slice(0, 120))}</div></div>`).join('') || '<p class="not">Henüz rapor yok.</p>'}</div>`;
    ic.querySelector('#rYeni').onclick = () => raporForm(s, R.find(r => r.tarih === bugun()) || null);
    ic.querySelectorAll('[data-r]').forEach(k => k.onclick = () => raporGor(s, R.find(r => r.id === k.dataset.r)));
  }
  function raporForm(s, r){
    r = r || {id: yeniId(), sid: s.id, tur: 'rapor', tarih: bugun(), hava: 'Güneşli', sicaklik: '', usta: '', kalfa: '', isci: '', isler: '', malzeme: '', sorun: '', ziyaret: '', foto: [], zaman: Date.now()};
    const fotoHtml = () => r.foto.map((u, i) => `<span style="position:relative;display:inline-block"><img src="${u}" style="width:72px;height:54px;object-fit:cover;border-radius:6px"><button data-fs="${i}" style="position:absolute;top:-6px;right:-6px;border:0;border-radius:50%;width:20px;height:20px;background:var(--kotu);color:#fff;font-size:12px">×</button></span>`).join(' ');
    perde(`<h2>Günlük rapor</h2>
      <div class="satir"><div><label>Tarih</label><input id="rT" type="date" value="${r.tarih}"></div><div><label>Hava</label><select id="rH">${HAVA.map(h => `<option ${h === r.hava ? 'selected' : ''}>${h}</option>`).join('')}</select></div></div>
      <div class="satir"><div><label>Sıcaklık (°C)</label><input id="rS" type="number" inputmode="decimal" value="${kacis(r.sicaklik)}"></div><div><label>Usta</label><input id="rU" type="number" min="0" value="${kacis(r.usta)}"></div></div>
      <div class="satir"><div><label>Kalfa</label><input id="rK" type="number" min="0" value="${kacis(r.kalfa)}"></div><div><label>İşçi</label><input id="rI" type="number" min="0" value="${kacis(r.isci)}"></div></div>
      <label>Yapılan işler</label><textarea id="rY" rows="4" style="width:100%" placeholder="A blok 3. kat kablo çekimi tamamlandı…">${kacis(r.isler)}</textarea>
      <label>Gelen / kullanılan malzeme</label><textarea id="rM" rows="2" style="width:100%">${kacis(r.malzeme)}</textarea>
      <label>Sorunlar, gecikmeler</label><textarea id="rP" rows="2" style="width:100%">${kacis(r.sorun)}</textarea>
      <label>Ziyaretçi, denetim</label><input id="rZ" value="${kacis(r.ziyaret)}">
      <label>Fotoğraflar</label><div id="rF" style="display:flex;flex-wrap:wrap;gap:8px;margin:4px 0">${fotoHtml()}</div>
      <div class="yanyana" style="margin-top:4px"><button class="dugme ikincil" id="rFc">📷 Çek</button><button class="dugme ikincil" id="rFg">Galeriden</button></div>
      <div class="yanyana"><button class="dugme" id="rKay">Kaydet</button>${r.zaman && K0(r) ? '<button class="dugme ikincil" id="rSil" style="color:var(--kotu)">Sil</button>' : ''}</div>`, (p, kapat) => {
      const fotoBagla = () => { p.querySelector('#rF').innerHTML = fotoHtml(); p.querySelectorAll('[data-fs]').forEach(b => b.onclick = () => { r.foto.splice(+b.dataset.fs, 1); fotoBagla(); }); };
      fotoBagla();
      p.querySelector('#rFc').onclick = async () => { r.foto.push(...await fotoSec(false, true)); fotoBagla(); };
      p.querySelector('#rFg').onclick = async () => { r.foto.push(...await fotoSec(true)); fotoBagla(); };
      p.querySelector('#rKay').onclick = async () => {
        Object.assign(r, {tarih: p.querySelector('#rT').value || bugun(), hava: p.querySelector('#rH').value, sicaklik: p.querySelector('#rS').value, usta: p.querySelector('#rU').value, kalfa: p.querySelector('#rK').value, isci: p.querySelector('#rI').value,
          isler: p.querySelector('#rY').value.trim(), malzeme: p.querySelector('#rM').value.trim(), sorun: p.querySelector('#rP').value.trim(), ziyaret: p.querySelector('#rZ').value.trim(), kayitli: true});
        await VT.kayitKoy(r); kapat(); toast('Rapor kaydedildi'); Reklam.islem(); detay(s.id, 'rapor');
      };
      const sil = p.querySelector('#rSil'); if (sil) sil.onclick = async () => { await VT.kayitSil(r.id); kapat(); detay(s.id, 'rapor'); };
    });
  }
  const K0 = r => r.kayitli;
  const raporMetni = (s, r) => `${s.ad} — Günlük şantiye raporu\nTarih: ${tarihYaz(r.tarih)}\nHava: ${r.hava}${r.sicaklik !== '' ? ', ' + r.sicaklik + ' °C' : ''}\nPersonel: ${+r.usta || 0} usta, ${+r.kalfa || 0} kalfa, ${+r.isci || 0} işçi (toplam ${(+r.usta || 0) + (+r.kalfa || 0) + (+r.isci || 0)})\n\nYapılan işler:\n${r.isler || '—'}${r.malzeme ? '\n\nMalzeme:\n' + r.malzeme : ''}${r.sorun ? '\n\nSorunlar:\n' + r.sorun : ''}${r.ziyaret ? '\n\nZiyaret / denetim: ' + r.ziyaret : ''}`;
  function raporGor(s, r){
    perde(`<h2>${tarihYaz(r.tarih)} raporu</h2><pre style="white-space:pre-wrap;font:14px/1.45 system-ui;margin:0" translate="no">${kacis(raporMetni(s, r))}</pre>${fotoIzgara(r.foto)}
      <div class="yanyana"><button class="dugme" id="gY">🖨 Yazdır / PDF</button><button class="dugme ikincil" id="gW">WhatsApp</button><button class="dugme ikincil" id="gK">Kopyala</button><button class="dugme ikincil" id="gD">Düzenle</button></div>
      <p class="not">"Kopyala" ile metni Şantiye-M defterine yapıştırabilirsin.</p>`, (p, kapat) => {
      p.querySelector('#gY').onclick = () => { kapat(); baski(s, 'Günlük şantiye raporu', `<pre style="white-space:pre-wrap;font:11pt/1.5 system-ui">${kacis(raporMetni(s, r))}</pre>${fotoIzgara(r.foto)}`, ['Şantiye şefi', 'Yapı denetim']); };
      p.querySelector('#gW').onclick = () => wp(raporMetni(s, r));
      p.querySelector('#gK').onclick = async () => { try { await navigator.clipboard.writeText(raporMetni(s, r)); toast('Kopyalandı'); } catch(e){ toast('Kopyalanamadı'); } };
      p.querySelector('#gD').onclick = () => { kapat(); raporForm(s, r); };
    });
  }

  /* ---------- 3. Eksik listesi ---------- */
  let eksikFiltre = 'acik';
  function eksikEkrani(s, K, ic){
    const E = K.filter(k => k.tur === 'eksik'), G = E.filter(e => eksikFiltre === 'hepsi' || (eksikFiltre === 'acik' ? !e.tamam : e.tamam));
    ic.innerHTML = `<div class="kart"><div class="secenekler" style="margin:0 0 10px">${[['acik', 'Açık'], ['tamam', 'Tamamlanan'], ['hepsi', 'Hepsi']].map(([k, a]) => `<button data-ef="${k}" class="${eksikFiltre === k ? 'on' : ''}">${a} (${k === 'hepsi' ? E.length : E.filter(e => k === 'acik' ? !e.tamam : e.tamam).length})</button>`).join('')}</div>
      ${G.map(e => { const gec = !e.tamam && e.son && e.son < bugun(); return `<div class="kart" data-e="${e.id}" style="margin:0 0 8px;padding:10px;display:flex;gap:10px;cursor:pointer">${e.foto && e.foto[0] ? `<img src="${e.foto[0]}" style="width:64px;height:64px;object-fit:cover;border-radius:8px;flex:none">` : ''}
        <div style="flex:1;min-width:0"><b style="${e.tamam ? 'text-decoration:line-through;color:var(--soluk)' : ''}">${kacis(e.aciklama)}</b><div class="not" style="margin:2px 0 0">${kacis(e.yer || '')}${e.sorumlu ? ' · ' + kacis(e.sorumlu) : ''}${e.son ? ` · <span class="${gec ? 'kotu' : ''}">${gec ? 'gecikti ' : ''}${tarihYaz(e.son)}</span>` : ''}</div></div>${e.tamam ? '<span class="iyi">✓</span>' : ''}</div>`; }).join('') || '<p class="not">Kayıt yok.</p>'}
      <div class="yanyana"><button class="dugme" id="eYeni">+ Eksik ekle</button><button class="dugme ikincil" id="eYaz">🖨 Eksik listesi</button></div></div>`;
    ic.querySelectorAll('[data-ef]').forEach(b => b.onclick = () => { eksikFiltre = b.dataset.ef; eksikEkrani(s, K, ic); });
    ic.querySelector('#eYeni').onclick = () => eksikForm(s, null);
    ic.querySelectorAll('[data-e]').forEach(k => k.onclick = () => eksikForm(s, E.find(e => e.id === k.dataset.e)));
    ic.querySelector('#eYaz').onclick = () => { const A = E.filter(e => !e.tamam); baski(s, 'Eksik iş listesi', `<p>Tarih: ${tarihYaz(Date.now())} · Açık: ${A.length} · Tamamlanan: ${E.length - A.length}</p>
      <table><thead><tr><th>#</th><th>Yer</th><th>Eksik</th><th>Sorumlu</th><th>Son tarih</th></tr></thead><tbody>${A.map((e, i) => `<tr><td>${i + 1}</td><td>${kacis(e.yer || '')}</td><td>${kacis(e.aciklama)}${fotoIzgara(e.foto)}</td><td>${kacis(e.sorumlu || '')}</td><td>${tarihYaz(e.son)}</td></tr>`).join('')}</tbody></table>`); };
  }
  function eksikForm(s, e){
    const yeni = !e; e = e || {id: yeniId(), sid: s.id, tur: 'eksik', tarih: bugun(), yer: '', aciklama: '', sorumlu: '', son: '', foto: [], tamam: false, zaman: Date.now()};
    const B = birimler(s);
    perde(`<h2>${yeni ? 'Eksik ekle' : 'Eksik'}</h2>
      <label>Yer</label><input id="eY" list="eYL" value="${kacis(e.yer)}" placeholder="Örn. A-3, daire 7, mutfak"><datalist id="eYL">${B.map(b => `<option value="${kacis(b)}">`).join('')}</datalist>
      <label>Eksik / kusur</label><textarea id="eA" rows="3" style="width:100%">${kacis(e.aciklama)}</textarea>
      <div class="satir"><div><label>Sorumlu (ekip, taşeron)</label><input id="eS" value="${kacis(e.sorumlu)}"></div><div><label>Son tarih</label><input id="eT" type="date" value="${e.son}"></div></div>
      <div id="eF" style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0">${e.foto.map(u => `<img src="${u}" style="width:80px;height:60px;object-fit:cover;border-radius:6px">`).join('')}</div>
      <div class="yanyana" style="margin-top:0"><button class="dugme ikincil" id="eFc">📷 Fotoğraf</button><button class="dugme ikincil" id="eFg">Galeriden</button></div>
      <div class="yanyana"><button class="dugme" id="eK">Kaydet</button>${yeni ? '' : `<button class="dugme ikincil" id="eD">${e.tamam ? 'Yeniden aç' : '✓ Tamamlandı'}</button><button class="dugme ikincil" id="eSil" style="color:var(--kotu)">Sil</button>`}</div>`, (p, kapat) => {
      const goster = () => p.querySelector('#eF').innerHTML = e.foto.map(u => `<img src="${u}" style="width:80px;height:60px;object-fit:cover;border-radius:6px">`).join('');
      p.querySelector('#eFc').onclick = async () => { e.foto.push(...await fotoSec(false, true)); goster(); };
      p.querySelector('#eFg').onclick = async () => { e.foto.push(...await fotoSec(true)); goster(); };
      const al = () => Object.assign(e, {yer: p.querySelector('#eY').value.trim(), aciklama: p.querySelector('#eA').value.trim(), sorumlu: p.querySelector('#eS').value.trim(), son: p.querySelector('#eT').value});
      p.querySelector('#eK').onclick = async () => { al(); if (!e.aciklama) return toast('Eksiği yaz'); await VT.kayitKoy(e); kapat(); toast('Kaydedildi'); Reklam.islem(); detay(s.id, 'eksik'); };
      if (!yeni){
        p.querySelector('#eD').onclick = async () => { al(); e.tamam = !e.tamam; e.tamamTarih = e.tamam ? bugun() : ''; await VT.kayitKoy(e); kapat(); toast(e.tamam ? 'Tamamlandı' : 'Yeniden açıldı'); detay(s.id, 'eksik'); };
        p.querySelector('#eSil').onclick = async () => { await VT.kayitSil(e.id); kapat(); detay(s.id, 'eksik'); };
      }
    });
  }

  /* ---------- 4. Malzeme: talep formu ve stok ---------- */
  function malzemeEkrani(s, K, ic){
    const T = K.filter(k => k.tur === 'talep'), H = K.filter(k => k.tur === 'stok'), stok = {};
    for (const h of H){ const k = h.kalem.trim().toLocaleLowerCase('tr') + '|' + h.birim; stok[k] = stok[k] || {ad: h.kalem.trim(), birim: h.birim, gir: 0, cik: 0}; stok[k][h.yon] += +h.miktar || 0; }
    const S = Object.values(stok).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    ic.innerHTML = `<div class="kart"><h3 style="margin:0 0 8px">Malzeme talepleri</h3>${T.map(t => `<div class="kart" data-t="${t.id}" style="margin:0 0 8px;padding:10px;cursor:pointer"><b>Talep ${tarihYaz(t.tarih)}</b> · ${t.kalemler.length} kalem${t.ihtiyac ? ' · ihtiyaç ' + tarihYaz(t.ihtiyac) : ''}<div class="not" style="margin:2px 0 0">${kacis(t.kalemler.slice(0, 3).map(k => k.ad).join(', '))}</div></div>`).join('') || '<p class="not">Talep yok.</p>'}
      <div class="yanyana"><button class="dugme" id="mT">+ Malzeme talebi</button></div></div>
      <div class="kart"><h3 style="margin:0 0 8px">Stok</h3>${S.length ? `<table class="pt" style="width:100%;font-size:13px"><thead><tr><th style="text-align:left">Malzeme</th><th>Giren</th><th>Çıkan</th><th>Kalan</th></tr></thead><tbody>${S.map(x => `<tr><td>${kacis(x.ad)}</td><td style="text-align:right">${x.gir.toLocaleString('tr-TR')}</td><td style="text-align:right">${x.cik.toLocaleString('tr-TR')}</td><td style="text-align:right"><b class="${x.gir - x.cik < 0 ? 'kotu' : ''}">${(x.gir - x.cik).toLocaleString('tr-TR')} ${kacis(x.birim)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="not">Stok hareketi yok.</p>'}
      <div class="yanyana"><button class="dugme ikincil" id="mG">+ Giriş</button><button class="dugme ikincil" id="mC">− Çıkış</button>${S.length ? '<button class="dugme ikincil" id="mY">🖨</button>' : ''}</div>
      ${H.length ? `<details style="margin-top:10px"><summary class="not">Hareketler (${H.length})</summary>${H.map(h => `<div class="not" data-h="${h.id}" style="padding:6px 0;border-bottom:1px solid var(--cizgi)">${tarihYaz(h.tarih)} · ${h.yon === 'gir' ? '＋' : '−'} ${kacis(h.miktar)} ${kacis(h.birim)} ${kacis(h.kalem)}${h.not ? ' · ' + kacis(h.not) : ''} <a href="#" data-hs="${h.id}" style="color:var(--kotu);float:right">sil</a></div>`).join('')}</details>` : ''}</div>`;
    ic.querySelector('#mT').onclick = () => talepForm(s, null);
    ic.querySelectorAll('[data-t]').forEach(k => k.onclick = () => talepGor(s, T.find(t => t.id === k.dataset.t)));
    ic.querySelector('#mG').onclick = () => stokForm(s, 'gir', S); ic.querySelector('#mC').onclick = () => stokForm(s, 'cik', S);
    const y = ic.querySelector('#mY'); if (y) y.onclick = () => baski(s, 'Stok durumu', `<p>Tarih: ${tarihYaz(Date.now())}</p><table><thead><tr><th>Malzeme</th><th class="s">Giren</th><th class="s">Çıkan</th><th class="s">Kalan</th></tr></thead><tbody>${S.map(x => `<tr><td>${kacis(x.ad)}</td><td class="s">${x.gir}</td><td class="s">${x.cik}</td><td class="s">${x.gir - x.cik} ${kacis(x.birim)}</td></tr>`).join('')}</tbody></table>`, ['Depo sorumlusu', 'Şantiye şefi']);
    ic.querySelectorAll('[data-hs]').forEach(a => a.onclick = async ev => { ev.preventDefault(); await VT.kayitSil(a.dataset.hs); detay(s.id, 'malzeme'); });
  }
  const BIR = ['adet', 'm', 'm²', 'm³', 'kg', 'ton', 'torba', 'top', 'paket', 'kutu', 'L'];
  function talepForm(s, t){
    t = t || {id: yeniId(), sid: s.id, tur: 'talep', tarih: bugun(), ihtiyac: '', not: '', kalemler: [{ad: '', miktar: '', birim: 'adet'}], zaman: Date.now()};
    const satir = (k, i) => `<div class="satir" style="grid-template-columns:2fr 1fr 1fr auto;align-items:end" data-i="${i}"><div><input class="tA" value="${kacis(k.ad)}" placeholder="Malzeme"></div><div><input class="tM" type="number" inputmode="decimal" value="${kacis(k.miktar)}" placeholder="Miktar"></div><div><select class="tB">${BIR.map(b => `<option ${b === k.birim ? 'selected' : ''}>${b}</option>`).join('')}</select></div><button class="tS" style="border:0;background:none;color:var(--kotu);font-size:20px">×</button></div>`;
    perde(`<h2>Malzeme talebi</h2><div class="satir"><div><label>Tarih</label><input id="tT" type="date" value="${t.tarih}"></div><div><label>İhtiyaç tarihi</label><input id="tI" type="date" value="${t.ihtiyac}"></div></div>
      <div id="tK">${t.kalemler.map(satir).join('')}</div><button class="dugme ikincil" id="tE" style="margin-top:6px">+ Kalem</button>
      <label>Not</label><input id="tN" value="${kacis(t.not)}"><div class="yanyana"><button class="dugme" id="tKay">Kaydet</button></div>`, (p, kapat) => {
      const oku = () => { t.kalemler = [...p.querySelectorAll('#tK [data-i]')].map(r => ({ad: r.querySelector('.tA').value.trim(), miktar: r.querySelector('.tM').value, birim: r.querySelector('.tB').value})); };
      const bagla = () => p.querySelectorAll('.tS').forEach(b => b.onclick = () => { oku(); t.kalemler.splice(+b.closest('[data-i]').dataset.i, 1); p.querySelector('#tK').innerHTML = t.kalemler.map(satir).join(''); bagla(); });
      bagla();
      p.querySelector('#tE').onclick = () => { oku(); t.kalemler.push({ad: '', miktar: '', birim: 'adet'}); p.querySelector('#tK').innerHTML = t.kalemler.map(satir).join(''); bagla(); };
      p.querySelector('#tKay').onclick = async () => { oku(); t.kalemler = t.kalemler.filter(k => k.ad); if (!t.kalemler.length) return toast('En az bir malzeme yaz'); Object.assign(t, {tarih: p.querySelector('#tT').value || bugun(), ihtiyac: p.querySelector('#tI').value, not: p.querySelector('#tN').value.trim()}); await VT.kayitKoy(t); kapat(); toast('Talep kaydedildi'); detay(s.id, 'malzeme'); talepGor(s, t); };
    });
  }
  function talepGor(s, t){
    const metin = `${s.ad} — Malzeme talebi (${tarihYaz(t.tarih)})${t.ihtiyac ? '\nİhtiyaç tarihi: ' + tarihYaz(t.ihtiyac) : ''}\n\n${t.kalemler.map((k, i) => `${i + 1}. ${k.ad}: ${k.miktar} ${k.birim}`).join('\n')}${t.not ? '\n\nNot: ' + t.not : ''}`;
    perde(`<h2>Malzeme talebi</h2><pre style="white-space:pre-wrap;font:14px/1.45 system-ui" translate="no">${kacis(metin)}</pre><div class="yanyana"><button class="dugme" id="gW">WhatsApp</button><button class="dugme ikincil" id="gY">🖨 Yazdır / PDF</button><button class="dugme ikincil" id="gG">↧ Stoğa giriş yap</button><button class="dugme ikincil" id="gD">Düzenle</button><button class="dugme ikincil" id="gS" style="color:var(--kotu)">Sil</button></div>`, (p, kapat) => {
      p.querySelector('#gW').onclick = () => wp(metin);
      p.querySelector('#gY').onclick = () => { kapat(); baski(s, 'Malzeme talep formu', `<p>Tarih: ${tarihYaz(t.tarih)}${t.ihtiyac ? ' · İhtiyaç: ' + tarihYaz(t.ihtiyac) : ''}</p><table><thead><tr><th>#</th><th>Malzeme</th><th class="s">Miktar</th><th>Birim</th></tr></thead><tbody>${t.kalemler.map((k, i) => `<tr><td>${i + 1}</td><td>${kacis(k.ad)}</td><td class="s">${kacis(k.miktar)}</td><td>${kacis(k.birim)}</td></tr>`).join('')}</tbody></table>${t.not ? `<p>Not: ${kacis(t.not)}</p>` : ''}`, ['Talep eden', 'Onaylayan', 'Satın alma']); };
      // Kısmi teslimat: her kalemde gelen miktar girilir, talep kalemine bağlı tutulur; aynı talep iki kez stoğa tam girilmez.
      p.querySelector('#gG').onclick = () => { t.teslim = t.teslim || {}; const say = v => +String(v ?? '').replace(',', '.') || 0;
        const kalan = t.kalemler.map((k, i) => Math.max(0, say(k.miktar) - say(t.teslim[i])));
        if (!kalan.some(x => x > 0)) return toast('Bu talebin bütün kalemleri zaten teslim alındı');
        perde(`<h2>Teslim alınan miktar</h2><p class="alt-baslik">Gelen miktarı yaz; eksik kalan sonra ayrıca girilebilir.</p>${t.kalemler.map((k, i) => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><span style="flex:1">${kacis(k.ad)}<br><span class="not" style="margin:0">istenen ${kacis(k.miktar)} ${kacis(k.birim || '')} · gelen ${say(t.teslim[i])} · kalan ${kalan[i]}</span></span><input class="tsM" data-i="${i}" inputmode="decimal" value="${kalan[i] || ''}" style="width:90px"></div>`).join('')}<div class="yanyana"><button class="dugme" id="tsK">Stoğa gir</button><button class="dugme ikincil" id="tsV">Vazgeç</button></div>`, (q, k2) => {
          q.querySelector('#tsV').onclick = k2;
          q.querySelector('#tsK').onclick = async () => { const b = q.querySelector('#tsK'); if (b.disabled) return; b.disabled = true; let n = 0;
            for (const inp of q.querySelectorAll('.tsM')){ const i = +inp.dataset.i, m = Math.min(say(inp.value), kalan[i]); if (!(m > 0)) continue; const k = t.kalemler[i];
              await VT.kayitKoy({id: yeniId(), sid: s.id, tur: 'stok', tarih: bugun(), yon: 'gir', kalem: k.ad, miktar: m, birim: k.birim, not: 'Talep ' + tarihYaz(t.tarih), talep: t.id, zaman: Date.now()}); t.teslim[i] = say(t.teslim[i]) + m; n++; }
            if (!n){ b.disabled = false; return toast('Gelen miktar yaz'); }
            await VT.kayitKoy(t); k2(); kapat(); toast(t.kalemler.every((k, i) => say(t.teslim[i]) >= say(k.miktar)) ? 'Stoğa girildi; talep tamamlandı' : 'Stoğa girildi; eksik kalemler bekliyor'); detay(s.id, 'malzeme'); };
        }); };
      p.querySelector('#gD').onclick = () => { kapat(); talepForm(s, t); };
      p.querySelector('#gS').onclick = async () => { await VT.kayitSil(t.id); kapat(); detay(s.id, 'malzeme'); };
    });
  }
  function stokForm(s, yon, S){
    perde(`<h2>${yon === 'gir' ? 'Stok girişi' : 'Stoktan çıkış'}</h2><label>Malzeme</label><input id="sK" list="sKL"><datalist id="sKL">${S.map(x => `<option value="${kacis(x.ad)}">`).join('')}</datalist>
      <div class="satir"><div><label>Miktar</label><input id="sM" type="number" inputmode="decimal"></div><div><label>Birim</label><select id="sB">${BIR.map(b => `<option>${b}</option>`).join('')}</select></div></div>
      <div class="satir"><div><label>Tarih</label><input id="sT" type="date" value="${bugun()}"></div><div><label>${yon === 'gir' ? 'Nereden' : 'Nereye / kime'}</label><input id="sN"></div></div><div class="yanyana"><button class="dugme" id="sKay">Kaydet</button></div>`, (p, kapat) => {
      p.querySelector('#sK').oninput = e => { const x = S.find(z => z.ad === e.target.value); if (x) p.querySelector('#sB').value = x.birim; };
      p.querySelector('#sKay').onclick = async () => { const kalem = p.querySelector('#sK').value.trim(), miktar = p.querySelector('#sM').value; if (!kalem || !(+miktar > 0)) return toast('Malzeme ve miktar yaz');
        await VT.kayitKoy({id: yeniId(), sid: s.id, tur: 'stok', tarih: p.querySelector('#sT').value || bugun(), yon, kalem, miktar, birim: p.querySelector('#sB').value, not: p.querySelector('#sN').value.trim(), zaman: Date.now()}); kapat(); toast('Kaydedildi'); detay(s.id, 'malzeme'); };
    });
  }

  /* ---------- 5. Tutanaklar ---------- */
  function tutanakEkrani(s, K, ic){
    const T = K.filter(k => k.tur === 'tutanak');
    ic.innerHTML = `<div class="kart"><h3 style="margin:0 0 8px">Yeni tutanak</h3><div class="izgara">${Object.entries(TUTANAK).map(([k, a]) => `<button class="secim" data-yt="${k}"><b style="font-size:13px">${a}</b></button>`).join('')}</div></div>
      <div class="kart"><h3 style="margin:0 0 8px">Kayıtlı tutanaklar</h3>${T.map(t => `<div class="kart" data-t="${t.id}" style="margin:0 0 8px;padding:10px;cursor:pointer"><b>${TUTANAK[t.sablon]}</b><div class="not" style="margin:2px 0 0">${tarihYaz(t.tarih)}${t.konu ? ' · ' + kacis(t.konu) : ''}${t.sonuc ? ` · <span class="${t.sonuc === 'Uygun' ? 'iyi' : 'kotu'}">${t.sonuc}</span>` : ''}</div></div>`).join('') || '<p class="not">Kayıt yok.</p>'}</div>`;
    ic.querySelectorAll('[data-yt]').forEach(b => b.onclick = () => tutanakForm(s, {id: yeniId(), sid: s.id, tur: 'tutanak', sablon: b.dataset.yt, tarih: bugun(), konu: '', satirlar: [], metin: '', zaman: Date.now()}));
    ic.querySelectorAll('[data-t]').forEach(k => k.onclick = () => tutanakForm(s, T.find(t => t.id === k.dataset.t)));
  }
  // ölçüm tutanaklarının sütunları ve uygunluk kuralları
  const OLCUM = {
    topraklama: {kol: [['nokta', 'Ölçüm noktası'], ['deger', 'Ölçülen (Ω)']], sinir: {ad: 'Sınır değer (Ω)', v: 10}, uygun: (r, s) => +r.deger <= s, not: 'TT sistemde Ra × IΔn ≤ 50 V koşulu sağlanmalıdır (30 mA için 1.666 Ω, 300 mA için 166 Ω). Yıldırımdan korumada 10 Ω altı istenir.'},
    yalitim: {kol: [['nokta', 'Devre / hat'], ['gerilim', 'Test gerilimi (V)'], ['deger', 'Ölçülen (MΩ)']], sinir: {ad: 'En az (MΩ)', v: 1}, uygun: (r, s) => +r.deger >= s, not: '500 V test gerilimiyle ölçülen devrelerde en az 1 MΩ (TS HD 60364-6).'},
    kar: {kol: [['nokta', 'Devre'], ['anma', 'Anma (mA)'], ['akim', 'Açma akımı (mA)'], ['deger', 'Açma süresi (ms)']], sinir: {ad: 'En çok süre (ms)', v: 300}, uygun: (r, s) => +r.deger <= s && (!r.anma || !r.akim || (+r.akim >= r.anma * .5 && +r.akim <= +r.anma)), not: 'Genel tip rölede IΔn akımında açma süresi en çok 300 ms; açma akımı IΔn/2 ile IΔn arasında olmalıdır.'}
  };
  function tutanakForm(s, t){
    const o = OLCUM[t.sablon];
    if (o && !t.satirlar.length) t.satirlar = [{}, {}, {}];
    if (t.sablon === 'isg' && !t.satirlar.length) t.satirlar = ISG.map(m => ({madde: m, durum: ''}));
    if (o && t.sinir == null) t.sinir = o.sinir.v;
    const govde = () => {
      if (o) return `<label>${o.sinir.ad}</label><input id="tSin" type="number" inputmode="decimal" value="${t.sinir}"><div style="overflow:auto"><table class="pt" style="width:100%;font-size:13px"><thead><tr>${o.kol.map(([, a]) => `<th>${a}</th>`).join('')}<th></th></tr></thead><tbody>${t.satirlar.map((r, i) => `<tr data-i="${i}">${o.kol.map(([k]) => `<td><input data-k="${k}" value="${kacis(r[k] ?? '')}" ${k === 'nokta' ? '' : 'type="number" inputmode="decimal"'} style="min-width:70px"></td>`).join('')}<td class="uy"></td></tr>`).join('')}</tbody></table></div><button class="dugme ikincil" id="tEk" style="margin-top:6px">+ Satır</button><p class="not">${o.not}</p>`;
      if (t.sablon === 'isg') return t.satirlar.map((r, i) => `<div data-i="${i}" style="padding:8px 0;border-bottom:1px solid var(--cizgi)"><div style="font-size:14px;margin-bottom:6px">${kacis(r.madde)}</div><div class="secenekler" style="margin:0;grid-template-columns:repeat(3,1fr)">${['Uygun', 'Uygun değil', 'Yok'].map(d => `<button data-d="${d}" class="${r.durum === d ? 'on' : ''}" style="padding:7px 2px;font-size:12px">${d}</button>`).join('')}</div></div>`).join('');
      return `<label>${t.sablon === 'teslim' ? 'Teslim edilen işler ve malzemeler' : 'Tamamlanan işler'}</label><textarea id="tMet" rows="7" style="width:100%">${kacis(t.metin)}</textarea>${t.sablon === 'teslim' ? `<div class="satir"><div><label>Teslim eden</label><input id="tTe" value="${kacis(t.teslimEden || '')}"></div><div><label>Teslim alan</label><input id="tTa" value="${kacis(t.teslimAlan || '')}"></div></div>` : ''}`;
    };
    perde(`<h2>${TUTANAK[t.sablon]}</h2><div class="satir"><div><label>Tarih</label><input id="tT" type="date" value="${t.tarih}"></div><div><label>Yer / konu</label><input id="tKo" value="${kacis(t.konu)}" placeholder="Örn. A blok ana pano"></div></div>
      <div id="tG">${govde()}</div><label>Açıklama</label><input id="tAc" value="${kacis(t.aciklama || '')}">
      <div class="yanyana"><button class="dugme" id="tKay">Kaydet</button><button class="dugme ikincil" id="tYaz">🖨 Yazdır / PDF</button><button class="dugme ikincil" id="tSil" style="color:var(--kotu)">Sil</button></div>`, (p, kapat) => {
      const oku = () => {
        t.tarih = p.querySelector('#tT').value || bugun(); t.konu = p.querySelector('#tKo').value.trim(); t.aciklama = p.querySelector('#tAc').value.trim();
        if (o){ t.sinir = parseFloat(String(p.querySelector('#tSin').value).replace(',', '.')) || o.sinir.v; t.satirlar = [...p.querySelectorAll('#tG tr[data-i]')].map(r => Object.fromEntries([...r.querySelectorAll('[data-k]')].map(x => [x.dataset.k, x.value.replace(',', '.')]))); }
        if (t.sablon === 'teslim' || t.sablon === 'bitim'){ t.metin = p.querySelector('#tMet').value; if (t.sablon === 'teslim'){ t.teslimEden = p.querySelector('#tTe').value.trim(); t.teslimAlan = p.querySelector('#tTa').value.trim(); } }
        const dolu = (t.satirlar || []).filter(r => o ? r.deger !== '' && r.deger != null : r.durum);
        t.sonuc = o ? (dolu.length ? (dolu.every(r => o.uygun(r, t.sinir)) ? 'Uygun' : 'Uygun değil') : '') : t.sablon === 'isg' ? (dolu.some(r => r.durum === 'Uygun değil') ? 'Uygun değil' : dolu.length ? 'Uygun' : '') : '';
      };
      const uyIsaretle = () => { if (!o) return; oku(); p.querySelectorAll('#tG tr[data-i]').forEach(r => { const x = t.satirlar[+r.dataset.i], c = r.querySelector('.uy'); c.innerHTML = x.deger === '' || x.deger == null ? '' : o.uygun(x, t.sinir) ? '<span class="iyi">✓</span>' : '<span class="kotu">✗</span>'; }); };
      const bagla = () => {
        p.querySelectorAll('#tG input').forEach(x => x.oninput = uyIsaretle); uyIsaretle();
        const ek = p.querySelector('#tEk'); if (ek) ek.onclick = () => { oku(); t.satirlar.push({}); p.querySelector('#tG').innerHTML = govde(); bagla(); };
        p.querySelectorAll('#tG [data-d]').forEach(b => b.onclick = () => { const i = +b.closest('[data-i]').dataset.i; t.satirlar[i].durum = t.satirlar[i].durum === b.dataset.d ? '' : b.dataset.d; b.parentElement.querySelectorAll('button').forEach(z => z.classList.toggle('on', z.dataset.d === t.satirlar[i].durum)); });
        const sn = p.querySelector('#tSin'); if (sn) sn.oninput = uyIsaretle;
      };
      bagla();
      p.querySelector('#tKay').onclick = async () => { oku(); await VT.kayitKoy(t); kapat(); toast('Tutanak kaydedildi'); Reklam.islem(); detay(s.id, 'tutanak'); };
      p.querySelector('#tSil').onclick = async () => { await VT.kayitSil(t.id); kapat(); detay(s.id, 'tutanak'); };
      p.querySelector('#tYaz').onclick = async () => { oku(); await VT.kayitKoy(t); kapat(); tutanakYaz(s, t); };
    });
  }
  function tutanakYaz(s, t){
    const o = OLCUM[t.sablon];
    let g = `<p>Tarih: ${tarihYaz(t.tarih)}${t.konu ? ' · Yer / konu: ' + kacis(t.konu) : ''}</p>`;
    if (o) g += `<table><thead><tr><th>#</th>${o.kol.map(([, a]) => `<th>${a}</th>`).join('')}<th>Sonuç</th></tr></thead><tbody>${t.satirlar.filter(r => r.nokta || r.deger).map((r, i) => `<tr><td>${i + 1}</td>${o.kol.map(([k]) => `<td>${kacis(r[k] ?? '')}</td>`).join('')}<td>${r.deger === '' || r.deger == null ? '' : o.uygun(r, t.sinir) ? 'Uygun' : 'Uygun değil'}</td></tr>`).join('')}</tbody></table><p>${o.sinir.ad}: ${t.sinir} · ${o.not}</p>`;
    else if (t.sablon === 'isg') g += `<table><thead><tr><th>#</th><th>Kontrol maddesi</th><th>Durum</th></tr></thead><tbody>${t.satirlar.map((r, i) => `<tr><td>${i + 1}</td><td>${kacis(r.madde)}</td><td>${kacis(r.durum || '—')}</td></tr>`).join('')}</tbody></table>`;
    else g += `<div style="white-space:pre-wrap;border:1px solid #ccc;padding:10px;min-height:120px">${kacis(t.metin)}</div>${t.sablon === 'teslim' ? `<p>Teslim eden: ${kacis(t.teslimEden || '')} · Teslim alan: ${kacis(t.teslimAlan || '')}</p>` : ''}`;
    if (t.sonuc) g += `<p><b>Genel sonuç: ${t.sonuc}</b></p>`;
    if (t.aciklama) g += `<p>Açıklama: ${kacis(t.aciklama)}</p>`;
    baski(s, TUTANAK[t.sablon], g, t.sablon === 'teslim' ? ['Teslim eden', 'Teslim alan'] : t.sablon === 'isg' ? ['Kontrol eden', 'İş güvenliği uzmanı'] : ['Ölçümü yapan', 'Kontrol eden', 'İşveren']);
  }

  return {liste, detay};
}
export const santiyeListesi = () => VT.santiyeler().catch(() => []);
// ana sayfa özeti: ilerleme, açık eksik, bugünkü raporda yazan personel
export async function ozet(s){
  const K = await VT.kayitlar(s.id).catch(() => []), b = bugun(), r = K.find(k => k.tur === 'rapor' && k.tarih === b);

  return {ilerleme: Math.round(ILR.genel(s)), eksik: K.filter(k => k.tur === 'eksik' && !k.tamam).length, personel: r ? (+r.usta || 0) + (+r.kalfa || 0) + (+r.isci || 0) : '—'};
}

export const vtHazir = () => VT.ac(); // yedekten geri yüklemeden önce veritabanını uygulamanın şemasıyla oluşturur
