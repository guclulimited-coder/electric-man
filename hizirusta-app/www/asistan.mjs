// SantiyeX — "Mühendise sor" (29 Kasım 2026): elektrik ve inşaat mühendisi gibi sohbet eden yapay zekâ.
// Fotoğraf gönderilebilir (pano, tesisat, tutanak, çizim); proje eklenince çizimden sayılan semboller ve hat uzunlukları mühendise gider.
// Cevaptaki [[ARAC:…]] etiketleri uygulama araçlarına düğme olur: keşif, hazır keşif, klasör incelemesi, teklif, şantiye, PDF.
// Sohbet telefonda saklanır; yalnız son mesajlar cevap için sunucuya gönderilir. Ücretsiz kullanıcıya günde 3 soru, VIP Paket'te sınırsız.
import {SUNUCU} from './topluluk.mjs';

const ORNEK = ['3x2,5 NYM kabloyla 40 metrede 16 A için gerilim düşümü nedir?', 'Topraklama direnci kaç ohm olmalı?', '100 m² daire için kaç priz ve aydınlatma sortisi gerekir?', 'Hakedişte %20 KDV ve 2/10 tevkifat nasıl hesaplanır?', 'Sınır değerin altında kalırsam aşırı düşük teklif açıklamasında ne vermeliyim?'];
const ARAC = {kesif: '📐 Projeden keşif çıkar', hazirkesif: '📋 Hazır keşiften fiyat çıkar', incele: '🔍 Proje klasörünü incele', teklif: '📝 Teklif hazırla', santiye: '🏗 Şantiye ve hakediş', pdf: '📄 PDF yap'};

export function kur({ekran, toast, kacis, depo, Paket, kilit, geri, yazdir, araclar = {}}){
  const gecmis = () => depo.al('asistanGecmis', []) || [];
  const gun = () => new Date().toISOString().slice(0, 10);
  const kalanHak = () => { if (Paket.aktif) return Infinity; const d = depo.al('asistanGun', {g: '', n: 0}); return d.g === gun() ? Math.max(0, 3 - d.n) : 3; };
  const say = () => { const d = depo.al('asistanGun', {g: '', n: 0}); depo.koy('asistanGun', {g: gun(), n: d.g === gun() ? d.n + 1 : 1}); };
  const temizle = s => String(s || '').replace(/\[\[ARAC:[a-z]+\]\]/g, '').trim();
  const bicim = s => kacis(temizle(s)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm, '<b>$1</b>').replace(/\n/g, '<br>');
  const aracBul = s => [...new Set([...String(s || '').matchAll(/\[\[ARAC:([a-z]+)\]\]/g)].map(m => m[1]).filter(k => ARAC[k]))].slice(0, 3);
  let bekliyor = false, foto = null, proje = null; // proje: {ad, ozet}

  function ac(){
    const G = gecmis();
    ekran.innerHTML = `<button class="geri">‹ Geri</button>
      <div class="kart"><div style="display:flex;align-items:center;gap:8px"><h2 style="flex:1;margin:0">👷 Mühendise sor</h2>${G.length ? '<button class="dugme ikincil" id="aT" style="padding:6px 10px">Temizle</button>' : ''}</div>
      <p class="alt-baslik" style="margin:6px 0 0">Elektrik ve inşaat sorularını sor, fotoğraf gönder, projeni ekle: mühendis yorumlar, hesaplar, kontrol eder, öneride bulunur. Cevaplar yol göstericidir; can güvenliği gerektiren işlerde ölçüm yap ve ehil kişiye danış.</p></div>
      <div id="aL">${G.length ? G.map((m, i) => m.rol === 'asistan'
        ? `<div class="kart" style="padding:10px 12px"><div style="font-size:14px;line-height:1.5">${bicim(m.metin)}</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${aracBul(m.metin).filter(k => k !== 'pdf').map(k => `<button class="dugme ikincil" data-arac="${k}" style="padding:6px 10px;font-size:13px">${ARAC[k]}</button>`).join('')}
            <button class="dugme ikincil" data-pdf="${i}" style="padding:6px 10px;font-size:13px">📄 PDF</button>${m.puan ? `<span class="not" style="align-self:center;margin:0">${m.puan > 0 ? '👍' : '👎'} Teşekkürler</span>` : `<button class="dugme ikincil" data-pu="${i}:1" style="padding:6px 10px">👍</button><button class="dugme ikincil" data-pu="${i}:-1" style="padding:6px 10px">👎</button>`}</div></div>`
        : `<div class="kart" style="padding:10px 12px;background:#fff3df;border-color:#ffd9a0;margin-left:36px">${m.foto ? `<img src="${m.foto}" style="max-width:100%;max-height:180px;border-radius:8px;display:block;margin-bottom:6px">` : ''}${m.proje ? `<div class="not" style="margin:0 0 4px">📐 ${kacis(m.proje)}</div>` : ''}<div style="font-size:14px;line-height:1.5" translate="no">${bicim(m.metin)}</div></div>`).join('')
        : `<div class="kart"><p class="not" style="margin:0 0 8px">Örnek sorular:</p>${ORNEK.map((o, i) => `<button class="secim" data-o="${i}" style="width:100%;margin-bottom:6px;padding:10px 12px"><span style="font-size:14px;color:var(--yazi)">${kacis(o)}</span></button>`).join('')}</div>`}
        ${bekliyor ? '<div class="kart"><p class="not" style="margin:0">Mühendis düşünüyor…</p></div>' : ''}</div>
      <div class="kart" style="position:sticky;bottom:8px;padding:10px;border-color:#ff9f1c">
        ${foto || proje ? `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">${foto ? `<img src="${foto}" style="width:54px;height:54px;object-fit:cover;border-radius:6px">` : ''}${proje ? `<span class="not" style="margin:0;flex:1">📐 ${kacis(proje.ad)}</span>` : '<span style="flex:1"></span>'}<button class="dugme ikincil" id="aEkSil" style="padding:4px 10px">✕</button></div>` : ''}
        <textarea id="aS" rows="2" style="width:100%" placeholder="Sorunu yaz…"></textarea>
        <div style="display:flex;align-items:center;gap:6px;margin-top:6px"><button class="dugme ikincil" id="aF" style="padding:8px 10px" aria-label="Fotoğraf ekle">📷</button><button class="dugme ikincil" id="aP" style="padding:8px 10px" aria-label="Proje ekle">📐</button>
          <span class="not" style="flex:1;margin:0;font-size:12px">${Paket.aktif ? 'VIP: sınırsız soru' : `Bugün ${kalanHak()} ücretsiz soru`}</span><button class="dugme" id="aG" ${bekliyor ? 'disabled' : ''}>Gönder</button></div></div>`;
    ekran.querySelector('.geri').onclick = geri;
    const t = ekran.querySelector('#aT'); if (t) t.onclick = () => { depo.koy('asistanGecmis', []); ac(); };
    ekran.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { ekran.querySelector('#aS').value = ORNEK[+b.dataset.o]; gonder(); });
    ekran.querySelectorAll('[data-arac]').forEach(b => b.onclick = () => { const f = araclar[b.dataset.arac]; f ? f() : toast('Bu araç şu an açılamadı'); });
    ekran.querySelectorAll('[data-pdf]').forEach(b => b.onclick = () => pdf(+b.dataset.pdf));
    ekran.querySelectorAll('[data-pu]').forEach(b => b.onclick = () => puanla(...b.dataset.pu.split(':').map(Number)));
    ekran.querySelector('#aG').onclick = gonder;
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
    if (!kalanHak()) return kilit('Sınırsız Mühendise sor');
    const G = [...gecmis(), {rol: 'kullanici', metin: soru.slice(0, 2000), ...(foto ? {foto} : {}), ...(proje ? {proje: proje.ad} : {})}];
    const gorsel = foto, baglam = proje && proje.ozet; foto = null; proje = null;
    depo.koy('asistanGecmis', kisalt(G)); bekliyor = true; ac();
    try {
      const c = new AbortController(), z = setTimeout(() => c.abort(), 90000);
      const r = await fetch(SUNUCU + '/asistan', {method: 'POST', headers: {'Content-Type': 'application/json'}, signal: c.signal,
        body: JSON.stringify({mesajlar: G.slice(-10).map(m => ({rol: m.rol, metin: m.metin})), dil: (document.documentElement.lang || 'tr').slice(0, 2), ...(gorsel ? {gorsel} : {}), ...(baglam ? {baglam} : {})})}); clearTimeout(z);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.hata || 'Mühendis şu an cevap veremiyor');
      say(); depo.koy('asistanGecmis', kisalt([...G, {rol: 'asistan', metin: j.metin, soru: soru.slice(0, 600)}]));
    } catch(e){ toast(e.name === 'AbortError' ? 'Cevap gecikti; tekrar dene' : e.message || 'İnternet bağlantını kontrol et'); depo.koy('asistanGecmis', kisalt(G.slice(0, -1))); }
    bekliyor = false; ac();
  }
  // telefonda yer kaplamasın: son 30 mesaj, fotoğraf yalnız son 4 mesajda
  function kisalt(G){ G = G.slice(-30); return G.map((m, i) => i < G.length - 4 && m.foto ? {...m, foto: undefined} : m); }
  function puanla(i, p){
    const G = gecmis(), m = G[i]; if (!m || m.puan) return; m.puan = p; depo.koy('asistanGecmis', G); ac();
    try { fetch(SUNUCU + '/asistan/geri', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({soru: m.soru || '', cevap: temizle(m.metin).slice(0, 2000), puan: p})}).catch(() => {}); } catch(e){}
    if (p < 0) toast('Not aldım; daha iyi cevap için soruyu ayrıntılı yazabilirsin');
  }
  function pdf(i){
    const G = gecmis(), m = G[i]; if (!m) return; const s = G[i - 1];
    const f = depo.al('firma', {});
    document.getElementById('belge').innerHTML = `<div class="bas"><div>${f.logo ? `<img src="${f.logo}" alt="">` : ''}<h2 style="margin:6px 0 0">${kacis(f.ad || '')}</h2></div><div style="text-align:right"><h1 style="margin:0;font-size:18pt">Mühendis görüşü</h1><div>${new Date().toLocaleDateString('tr-TR')}</div></div></div>
      ${s && s.rol !== 'asistan' ? `<h3>Soru</h3><p>${bicim(s.metin)}</p>${s.foto ? `<img src="${s.foto}" style="max-width:60%;max-height:240px">` : ''}` : ''}<h3>Cevap</h3><div style="line-height:1.5">${bicim(m.metin)}</div>
      <p style="margin-top:24px;font-size:9pt;color:#666">SantiyeX yapay zekâ mühendisi tarafından hazırlanmıştır; yol göstericidir. Uygulamadan önce ölçüm ve yetkili kişi kontrolü gerekir.</p>`;
    setTimeout(() => yazdir('Mühendis görüşü'), 80);
  }
  return {ac};
}
