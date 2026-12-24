// SantiyeX — "Mühendise sor" (29 Kasım 2026): elektrik ve inşaat mühendisi gibi sohbet eden yapay zekâ.
// Fotoğraf gönderilebilir (pano, tesisat, tutanak, çizim); proje eklenince çizimden sayılan semboller ve hat uzunlukları mühendise gider.
// Cevaptaki [[ARAC:…]] etiketleri uygulama araçlarına düğme olur: keşif, hazır keşif, klasör incelemesi, teklif, şantiye, PDF.
// Sohbet telefonda saklanır; yalnız son mesajlar cevap için sunucuya gönderilir. Ücretsiz kullanıcıya günde 5 soru; VIP Paket'te günlük sınır yok, ayda 500 gelişmiş soru (sonrası temel modelle devam).
import {SUNUCU} from './topluluk.mjs';
import {semalariAyikla} from './sema.mjs';
import {mdHtml} from './md.mjs';

const ORNEK = ['3x2,5 NYM kabloyla 40 metrede 16 A için gerilim düşümü nedir?', 'Topraklama direnci kaç ohm olmalı?', '100 m² daire için kaç priz ve aydınlatma sortisi gerekir?', 'Hakedişte %20 KDV ve 2/10 tevkifat nasıl hesaplanır?', 'Sınır değerin altında kalırsam aşırı düşük teklif açıklamasında ne vermeliyim?'];
const KONU = [['', 'Genel'], ['elektrik', 'Elektrik'], ['insaat', 'İnşaat'], ['mekanik', 'Mekanik'], ['mimari', 'Mimari'], ['isg', 'İSG'], ['hakedis', 'Hakediş'], ['ihale', 'İhale'], ['finans', 'Finans']];
const ARAC = {kesif: '📐 Projeden keşif çıkar', hazirkesif: '📋 Hazır keşiften fiyat çıkar', incele: '🔍 Proje klasörünü incele', teklif: '📝 Teklif hazırla', santiye: '🏗 Şantiye ve hakediş', pdf: '📄 PDF yap'};

// Use the already-existing ŞantiyeX account only for an exact, fresh public concept.
export function ortakBilgiBasliklari(soru, G, gorsel, baglam, hesap) {
  const basliklar = new Set(['elektrik mühendisliği','topraklama','transformatör','trafo','elektrik dağıtımı','şantiye yönetimi','metraj','hakediş','iş güvenliği','proje yönetimi']);
  if (G.length !== 1 || gorsel || baglam || typeof soru !== 'string' || soru.length > 100) return {};
  const q = soru.trim().toLocaleLowerCase('tr-TR').normalize('NFC').replace(/\s+/g,' ').replace(/[?.!]+$/,'').trim();
  const m = /^(.+) (?:nedir|ne demek|ne demektir)$/.exec(q);
  const a = hesap?.anahtar;
  if (!m || !basliklar.has(m[1]) || typeof a !== 'string' || !/^[a-f0-9]{16}\.[a-f0-9]{48}$/i.test(a)) return {};
  return {Authorization:'Bearer '+a};
}

export function kur({ekran, toast, kacis, depo, Paket, kilit, geri, yazdir, perde, araclar = {}}){
  const gecmis = () => depo.al('asistanGecmis', []) || [];
  const gun = () => new Date().toISOString().slice(0, 10);
  const cihaz = () => { let c = depo.al('cihazId', ''); if (!c){ c = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); depo.koy('cihazId', c); } return c; };
  const paketAd = () => depo.al('abone', false) || window.HU_TESTFLIGHT || (depo.al('odulBitis', 0) || 0) > Date.now() || (depo.al('kodBitis', 0) || 0) > Date.now() ? 'vip' : Paket.kalanGun > 0 ? 'deneme' : 'ucretsiz';
  // model seçimi: VIP varsayılan gelişmiş model (uygulamada adı "Necmettin"; sağlayıcı adı gösterilmez), isterse ücretsiz modeli seçer; VIP olmayan yalnız ücretsiz modeli kullanır
  const modelSecim = () => paketAd() === 'vip' && depo.al('mhModel', 'gelismis') !== 'ucretsiz' ? 'gelismis' : 'ucretsiz';
  const kalanYazi = () => { const k = depo.al('mhKalan', null); if (paketAd() === 'ucretsiz') return k && k.g === gun() ? `Bugün ${k.gun} ücretsiz soru` : 'Günde 5 ücretsiz soru'; return k && k.gelismis_ay != null ? `VIP: bu ay ${k.gelismis_ay} gelişmiş soru` : 'VIP: gelişmiş mühendis'; };
  const temizle = s => String(s || '').replace(/\[\[(ARAC|SEMA):[a-z]+\]\]/g, '').trim();
  const bicim = s => kacis(temizle(s)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm, '<b>$1</b>').replace(/\n/g, '<br>');
  const aracBul = s => [...new Set([...String(s || '').matchAll(/\[\[ARAC:([a-z]+)\]\]/g)].map(m => m[1]).filter(k => ARAC[k]))].slice(0, 3);
  let bekliyor = false, foto = null, proje = null; // proje: {ad, ozet}

  function ac(){
    const G = gecmis();
    ekran.innerHTML = `<button class="geri">‹ Geri</button>
      <div class="kart"><div style="display:flex;align-items:center;gap:8px"><h2 style="flex:1;margin:0">👷 Mühendise sor</h2>${G.length ? '<button class="dugme ikincil" id="aT" style="padding:6px 10px">Temizle</button>' : ''}</div>
      <p class="alt-baslik" style="margin:6px 0 0">Elektrik ve inşaat sorularını sor, fotoğraf gönder, projeni ekle: mühendis yorumlar, hesaplar, kontrol eder, öneride bulunur. Cevaplar yol göstericidir; can güvenliği gerektiren işlerde ölçüm yap ve ehil kişiye danış.</p>
        <div style="display:flex;gap:6px;overflow-x:auto;margin-top:8px;padding-bottom:2px">${KONU.map(([k, a]) => `<button class="dugme ${depo.al('mhKonu', '') === k ? '' : 'ikincil'}" data-konu="${k}" style="padding:6px 10px;font-size:13px;white-space:nowrap">${a}</button>`).join('')}</div></div>
      <div id="aL">${G.length ? G.map((m, i) => m.rol === 'asistan'
        ? `<div class="kart" style="padding:10px 12px"><div class="md" style="font-size:14px;line-height:1.55">${mdHtml(m.metin)}</div>${m.model || m.gelismis ? `<div class="not" style="margin:6px 0 0;font-size:11px">${m.gelismis ? '✦ ' : ''}Cevaplayan: <b translate="no">${m.gelismis ? 'Necmettin' : 'Ücretsiz model'}</b>${m.gelismis ? ' (gelişmiş)' : ''}${m.dusus ? ' · Necmettin şu an cevap veremedi' : ''}</div>` : ''}
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${aracBul(m.metin).filter(k => k !== 'pdf').map(k => `<button class="dugme ikincil" data-arac="${k}" style="padding:6px 10px;font-size:13px">${ARAC[k]}</button>`).join('')}
            <button class="dugme ikincil" data-pdf="${i}" style="padding:6px 10px;font-size:13px">📄 PDF</button>${m.puan ? `<span class="not" style="align-self:center;margin:0">${m.puan > 0 ? '👍' : '👎'} Teşekkürler</span>` : `<button class="dugme ikincil" data-pu="${i}:1" style="padding:6px 10px">👍</button><button class="dugme ikincil" data-pu="${i}:-1" style="padding:6px 10px">👎</button>`}</div></div>`
        : `<div class="kart" style="padding:10px 12px;background:#fff3df;border-color:#ffd9a0;margin-left:36px">${m.foto ? `<img src="${m.foto}" style="max-width:100%;max-height:180px;border-radius:8px;display:block;margin-bottom:6px">` : ''}${m.proje ? `<div class="not" style="margin:0 0 4px">📐 ${kacis(m.proje)}</div>` : ''}<div style="font-size:14px;line-height:1.5" translate="no">${bicim(m.metin)}</div></div>`).join('')
        : `<div class="kart"><p class="not" style="margin:0 0 8px">Örnek sorular:</p>${ORNEK.map((o, i) => `<button class="secim" data-o="${i}" style="width:100%;margin-bottom:6px;padding:10px 12px"><span style="font-size:14px;color:var(--yazi)">${kacis(o)}</span></button>`).join('')}</div>`}
        ${bekliyor ? '<div class="kart"><p class="not" style="margin:0">Mühendis düşünüyor…</p></div>' : ''}</div>
      <div class="kart" style="position:sticky;bottom:8px;padding:10px;border-color:#ff9f1c">
        ${foto || proje ? `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">${foto ? `<img src="${foto}" style="width:54px;height:54px;object-fit:cover;border-radius:6px">` : ''}${proje ? `<span class="not" style="margin:0;flex:1">📐 ${kacis(proje.ad)}</span>` : '<span style="flex:1"></span>'}<button class="dugme ikincil" id="aEkSil" style="padding:4px 10px">✕</button></div>` : ''}
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px"><span class="not" style="margin:0;font-size:12px">Model:</span><button class="dugme ${modelSecim() === 'gelismis' ? '' : 'ikincil'}" data-mdl="gelismis" style="padding:5px 10px;font-size:12px">✦ Necmettin${paketAd() === 'vip' ? '' : ' · VIP'}</button><button class="dugme ${modelSecim() === 'ucretsiz' ? '' : 'ikincil'}" data-mdl="ucretsiz" style="padding:5px 10px;font-size:12px">Ücretsiz</button></div>
        <textarea id="aS" rows="2" style="width:100%" placeholder="Sorunu yaz…"></textarea>
        <div style="display:flex;align-items:center;gap:6px;margin-top:6px"><button class="dugme ikincil" id="aF" style="padding:8px 10px" aria-label="Fotoğraf ekle">📷</button><button class="dugme ikincil" id="aP" style="padding:8px 10px" aria-label="Proje ekle">📐</button>
          <span class="not" style="flex:1;margin:0;font-size:12px">${kalanYazi()}</span><button class="dugme" id="aG" ${bekliyor ? 'disabled' : ''}>Gönder</button></div></div>`;
    ekran.querySelector('.geri').onclick = geri;
    ekran.querySelectorAll('[data-mdl]').forEach(b => b.onclick = () => { if (b.dataset.mdl === 'gelismis' && paketAd() !== 'vip') return kilit('Necmettin (gelişmiş yapay zekâ mühendisi)'); const yazi = ekran.querySelector('#aS').value; depo.koy('mhModel', b.dataset.mdl); ac(); ekran.querySelector('#aS').value = yazi; });
    const t = ekran.querySelector('#aT'); if (t) t.onclick = () => { depo.koy('asistanGecmis', []); ac(); };
    ekran.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { ekran.querySelector('#aS').value = ORNEK[+b.dataset.o]; gonder(); });
    ekran.querySelectorAll('[data-arac]').forEach(b => b.onclick = () => { const f = araclar[b.dataset.arac]; f ? f() : toast('Bu araç şu an açılamadı'); });
    ekran.querySelectorAll('[data-pdf]').forEach(b => b.onclick = () => pdf(+b.dataset.pdf));
    ekran.querySelectorAll('[data-pu]').forEach(b => b.onclick = () => puanla(...b.dataset.pu.split(':').map(Number)));
    ekran.querySelector('#aG').onclick = gonder;
    ekran.querySelectorAll('[data-konu]').forEach(b => b.onclick = () => { depo.koy('mhKonu', b.dataset.konu); ac(); });
    ekran.querySelector('#aF').onclick = fotoSec;
    ekran.querySelector('#aP').onclick = async () => { if (!araclar.projeSec) return; const sec = await araclar.projeSec(); if (!sec) return; toast('Proje okunuyor…'); try { const oz = await araclar.projeOzeti(sec); if (!oz) return toast('Bu projede hazır çizim yok'); proje = {ad: sec.ad, ozet: oz}; ac(); } catch(e){ toast('Proje okunamadı'); } };
    const es = ekran.querySelector('#aEkSil'); if (es) es.onclick = () => { foto = null; proje = null; ac(); };
    scrollTo(0, document.body.scrollHeight);
  }
  function fotoSec(){
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    i.onchange = () => { const f = i.files[0]; if (!f) return; const u = URL.createObjectURL(f), im = new Image();
      im.onload = () => { const k = Math.min(1, 1024 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); foto = c.toDataURL('image/jpeg', .8); URL.revokeObjectURL(u); ac(); };
      im.onerror = () => toast('Fotoğraf açılamadı'); im.src = u; };
    i.click();
  }
  async function gonder(){
    const kutu = ekran.querySelector('#aS'); let soru = (kutu.value || '').trim();
    if (!soru && (foto || proje)) soru = foto ? 'Bu fotoğrafa bak; ne görüyorsun, hata ya da eksik var mı?' : 'Bu projeyi yorumla: sayımlar tutarlı mı, eksik görünen ne var, keşif için ne önerirsin?';
    if (!soru || bekliyor) return;
    let geriSoru = '';
    const c = new AbortController(), z = setTimeout(() => c.abort(), 90000);
    const G = [...gecmis(), {rol: 'kullanici', metin: soru.slice(0, 2000), ...(foto ? {foto} : {}), ...(proje ? {proje: proje.ad} : {})}];
    const gorsel = foto, baglam = proje && proje.ozet; foto = null; proje = null;
    depo.koy('asistanGecmis', kisalt(G)); bekliyor = true; ac();
    try {
      const r = await fetch(SUNUCU + '/asistan', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Cihaz': cihaz(), ...ortakBilgiBasliklari(soru, G, gorsel, baglam, depo.al('sxHesap', null))}, signal: c.signal,
        body: JSON.stringify({mesajlar: G.slice(-8).map(m => ({rol: m.rol, metin: temizle(m.metin)})), dil: (document.documentElement.lang || 'tr').slice(0, 2), paket: paketAd(), model: modelSecim(), konu: depo.al('mhKonu', ''), ...(gorsel ? {gorsel} : {}), ...(baglam ? {baglam} : {})})});
      const j = await r.json().catch(() => ({}));
      if (j.kalan) depo.koy('mhKalan', {...j.kalan, g: gun()});
      if (!r.ok){ if (j.sinir){ depo.koy('asistanGecmis', kisalt(G.slice(0, -1))); bekliyor = false; if (ekran.querySelector('#aS')){ ac(); kilit('Günde daha çok Mühendise sor'); } return; } throw new Error(j.hata || 'Mühendis şu an cevap veremiyor'); }
      if (!j.metin) throw new Error('Mühendis şu an cevap veremiyor');
      const yeniG = kisalt([...G, {rol: 'asistan', metin: j.metin, soru: soru.slice(0, 600), gelismis: !!j.gelismis, model: j.model || '', ...(j.gelismis_hata ? {dusus: 1} : {})}]);
      // yer dolduysa fotoğraflar atılıp yeniden yazılır; cevap kaybolmasın
      if (depo.koy('asistanGecmis', yeniG) === false && depo.koy('asistanGecmis', yeniG.map(m => m.foto ? {...m, foto: undefined} : m)) === false) toast('Telefonda yer kalmadı; cevap kaydedilemedi');
    } catch(e){ try { window.__izleHata && window.__izleHata(e.name === 'AbortError' ? 'zaman' : 'ag', 'Mühendise sor: ' + (e.message || e.name)); } catch(_){}
      toast(e.name === 'AbortError' ? 'Cevap gecikti; tekrar dene' : e instanceof TypeError ? 'Sunucuya ulaşılamadı; bağlantını kontrol edip tekrar dene' : e.message || 'İnternet bağlantını kontrol et'); depo.koy('asistanGecmis', kisalt(G.slice(0, -1))); geriSoru = soru; }
    finally { clearTimeout(z); bekliyor = false; }
    if (!ekran.querySelector('#aS')) return;
    ac();
    // hata olduysa soru silinmesin: yazı kutusuna geri konur
    if (geriSoru){ const k2 = ekran.querySelector('#aS'); if (k2 && !k2.value) k2.value = geriSoru; }
  }
  // telefonda yer kaplamasın: son 30 mesaj, fotoğraf yalnız son 4 mesajda
  function kisalt(G){ G = G.slice(-30); return G.map((m, i) => i < G.length - 4 && m.foto ? {...m, foto: undefined} : m); }
  function puanla(i, p){
    const G = gecmis(), m = G[i]; if (!m || m.puan) return; m.puan = p; depo.koy('asistanGecmis', G); ac();
    try { fetch(SUNUCU + '/asistan/geri', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({soru: m.soru || '', cevap: temizle(m.metin).slice(0, 2000), puan: p})}).catch(() => {}); } catch(e){}
    if (p < 0 && perde) perde(`<h2>Cevapta ne yanlıştı?</h2><p class="alt-baslik">Bildirimin incelenir ve mühendisin bilgi tabanı düzeltilir. Kişisel bilgi gönderilmez.</p>
      <textarea id="bN" rows="4" style="width:100%" placeholder="Ör. vaviyen bağlantısını yanlış anlattı; doğrusu…"></textarea><div class="yanyana"><button class="dugme" id="bG">Gönder</button><button class="dugme ikincil" id="bV">Vazgeç</button></div>`, (q, kapat) => {
        q.querySelector('#bV').onclick = kapat;
        q.querySelector('#bG').onclick = () => { try { fetch(SUNUCU + '/asistan/bildir', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({soru: m.soru || '', cevap: temizle(m.metin).slice(0, 3000), neden: q.querySelector('#bN').value.trim().slice(0, 600)})}).catch(() => {}); } catch(e){} kapat(); toast('Teşekkürler, bildirimin alındı'); }; });
  }
  function pdf(i){
    const G = gecmis(), m = G[i]; if (!m) return; const s = G[i - 1];
    const f = depo.al('firma', {});
    document.getElementById('belge').innerHTML = `<div class="bas"><div>${f.logo ? `<img src="${f.logo}" alt="">` : ''}<h2 style="margin:6px 0 0">${kacis(f.ad || '')}</h2></div><div style="text-align:right"><h1 style="margin:0;font-size:18pt">Mühendis görüşü</h1><div>${new Date().toLocaleDateString('tr-TR')}</div></div></div>
      ${s && s.rol !== 'asistan' ? `<h3>Soru</h3><p>${bicim(s.metin)}</p>${s.foto ? `<img src="${s.foto}" style="max-width:60%;max-height:240px">` : ''}` : ''}<h3>Cevap</h3><div style="line-height:1.5">${mdHtml(m.metin)}</div>
      <p style="margin-top:24px;font-size:9pt;color:#666">SantiyeX yapay zekâ mühendisi tarafından hazırlanmıştır; yol göstericidir. Uygulamadan önce ölçüm ve yetkili kişi kontrolü gerekir.</p>`;
    setTimeout(() => yazdir('Mühendis görüşü'), 80);
  }
  return {ac};
}


