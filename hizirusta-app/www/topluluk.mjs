// SantiyeX — Topluluk (29 Kasım 2026): meslek forumu, iş ilanları, ihale dergisi, profil.
// Sunucu: santiyex-sunucu (Cloudflare). Hesap ilk kullanımda kendiliğinden açılır; anahtar yalnız bu telefonda durur.
export const SUNUCU = 'https://santiyex-api.guclu-limited.workers.dev';

const KAT = [['elektrik', 'Elektrik'], ['mekanik', 'Mekanik tesisat'], ['insaat', 'İnşaat'], ['ince', 'İnce işler'], ['proje', 'Proje ve hesap'], ['mevzuat', 'Mevzuat ve ihale'], ['is-guvenligi', 'İş güvenliği'], ['diger', 'Diğer']];
const ILAN = [['eleman', 'Eleman arıyorum'], ['is', 'İş arıyorum'], ['taseron', 'Taşeron arıyorum'], ['kiralik', 'Ekip ve makine kiralık']];
const MESLEK = ['Elektrikçi', 'Elektrik mühendisi', 'Mekanik tesisatçı', 'Makine mühendisi', 'İnşaat mühendisi', 'Mimar', 'Şantiye şefi', 'Formen', 'Kalıpçı', 'Demirci', 'Duvarcı', 'Sıvacı', 'Seramikçi', 'Boyacı', 'Alçıpancı', 'Kaynakçı', 'Operatör', 'Müteahhit', 'Ofis çalışanı', 'Diğer'];

export function kur({ekran, toast, perde, kacis, depo, Reklam, Paket, kilit, geri, yazdir, telsizAc}){
  const $ = s => ekran.querySelector(s);
  const zaman = t => { const d = (Date.now() - t) / 1000; return d < 3600 ? Math.max(1, Math.round(d / 60)) + ' dk önce' : d < 86400 ? Math.round(d / 3600) + ' saat önce' : new Date(t).toLocaleDateString('tr-TR'); };
  const satirSonu = s => kacis(s).replace(/\n/g, '<br>');

  /* ---------- sunucu ---------- */
  const bekle = ms => new Promise(r => setTimeout(r, ms));
  async function getir(url, ayar, deneme = 2){ // ağ hatasında kısa bekleyip bir kez daha dener (şantiyede zayıf çekim)
    for (let i = 0; ; i++){ try { return await fetch(url, ayar); } catch(e){ if (i + 1 >= deneme){ try { window.__izleHata && window.__izleHata('ag', (ayar && ayar.method || 'GET') + ' ' + String(url).replace(SUNUCU, '').split('?')[0] + ': ' + (e && e.message || e)); } catch(_){} throw Object.assign(new Error('Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.'), {ag: true}); } await bekle(1200); } }
  }
  async function hesap(){
    let a = depo.al('sxHesap', null); if (a) return a;
    const r = await getir(SUNUCU + '/hesap', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ad: (depo.al('firma', {}).ad || 'Usta').slice(0, 60), dil: document.documentElement.lang || 'tr'})});
    if (!r.ok){ const v = await r.json().catch(() => ({})); throw new Error(v.hata || 'Topluluk hesabı açılamadı; biraz sonra tekrar dene'); }
    a = await r.json(); depo.koy('sxHesap', a); return a;
  }
  async function api(yol, {yontem = 'GET', govde, giris = true} = {}, ikinci = false){
    const h = {'Content-Type': 'application/json'};
    if (giris){ const a = await hesap(); h.Authorization = 'Bearer ' + a.anahtar; }
    const r = await getir(SUNUCU + yol, {method: yontem, headers: h, body: govde ? JSON.stringify(govde) : undefined}, yontem === 'GET' ? 3 : 1);
    const v = await r.json().catch(() => ({}));
    if (r.status === 401 && giris && !ikinci){ depo.koy('sxHesap', null); return api(yol, {yontem, govde, giris}, true); } // hesap geçersizse yenisini açıp bir kez daha dene
    if (!r.ok) throw new Error(v.hata || 'Bir sorun oldu');
    return v;
  }
  const benimId = () => (depo.al('sxHesap', null) || {}).id;
  const yukleniyor = () => '<div class="not" style="text-align:center;padding:20px">Yükleniyor…</div>';
  const hataGoster = (kutu, e) => { kutu.innerHTML = `<div class="kart"><p class="not">${kacis(e.message)}</p><button class="dugme ikincil" id="tekrar">Tekrar dene</button></div>`; kutu.querySelector('#tekrar').onclick = () => kutu.dispatchEvent(new Event('tekrar')); };
  const fotoSec = () => new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => { const f = i.files[0]; if (!f) return ok(null); const u = URL.createObjectURL(f), m = new Image(); m.onload = () => { const k = Math.min(1, 1100 / Math.max(m.naturalWidth, m.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(m.naturalWidth * k); c.height = Math.round(m.naturalHeight * k); c.getContext('2d').drawImage(m, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .7)); }; m.onerror = () => ok(null); m.src = u; }; i.click(); });

  // topluluk kuralları: ilk paylaşımdan önce bir kez kabul edilir (mağaza kuralı)
  const kural = sonra => { if (depo.al('sxKurallar', false)) return sonra();
    perde(`<h2>Topluluk kuralları</h2><ul style="padding-left:18px;line-height:1.5"><li>Hakaret, küfür, nefret söylemi, taciz ve uygunsuz içeriğe hiç tolerans yoktur.</li><li>Sahte ilan, dolandırıcılık ve ücret isteyen ilan yasaktır.</li><li>Başkalarının kişisel bilgisini paylaşma.</li><li>Kurallara uymayan içerik kaldırılır, hesap kapatılabilir. Şikâyetler 24 saat içinde incelenir.</li></ul><div class="yanyana"><button class="dugme" id="kK">Kabul ediyorum</button><button class="dugme ikincil" id="kV">Vazgeç</button></div>`, (p, kapat) => {
      p.querySelector('#kV').onclick = kapat; p.querySelector('#kK').onclick = () => { depo.koy('sxKurallar', true); kapat(); sonra(); }; }); };
  // içerik için şikâyet ve engelleme menüsü (mağaza kuralı: kullanıcı içeriğinde zorunlu)
  function islemMenu(tur, hedef, kid, sonra){
    const ben = kid === benimId();
    perde(`<h2>${ben ? 'Seçenekler' : 'Bu içerik'}</h2><div class="secenekler" style="grid-template-columns:1fr">${ben ? '<button data-m="sil" style="color:var(--kotu)">Sil</button>' : '<button data-m="sikayet">⚑ Şikâyet et</button><button data-m="engel">⛔ Bu kişiyi engelle</button>'}</div>`, (p, kapat) => {
      p.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => { kapat();
        try {
          if (b.dataset.m === 'sil'){ await api(tur === 'konu' ? '/forum/' + hedef : tur === 'cevap' ? '/cevap/' + hedef : tur === 'ihale_sonuc' ? '/sonuc/' + hedef : '/ilan/' + hedef, {yontem: 'DELETE'}); toast('Silindi'); }
          if (b.dataset.m === 'sikayet') return perde(`<h2>Şikâyet</h2><select id="sN"><option>Uygunsuz veya hakaret içeriyor</option><option>Dolandırıcılık veya sahte ilan</option><option>Reklam veya spam</option><option>Yanlış ve tehlikeli bilgi</option><option>Diğer</option></select><div class="yanyana"><button class="dugme" id="sG">Gönder</button></div>`, (q, k2) => {
            q.querySelector('#sG').onclick = async () => { k2(); try { await api('/sikayet', {yontem: 'POST', govde: {tur, hedef: String(hedef), neden: q.querySelector('#sN').value}}); toast('Şikâyetin alındı. Teşekkürler.'); } catch(e){ toast(e.message); } }; });
          if (b.dataset.m === 'engel'){ await api('/engel', {yontem: 'POST', govde: {hedef: kid}}); toast('Engellendi; bu kişinin içerikleri artık görünmez'); }
          sonra && sonra();
        } catch(e){ toast(e.message); }
      });
    });
  }

  /* Listede kart: dokun → aç, sola kaydır → Sil (kendi içeriğin) ya da Şikâyet, basılı tut veya ⋮ → seçenekler */
  function kartBagla(kutu, tur, ac, yenile){
    kutu.querySelectorAll('[data-id]').forEach(d => {
      const id = +d.dataset.id, kid = d.dataset.kid, ben = kid === benimId();
      d.style.position = 'relative'; d.style.overflow = 'hidden'; d.style.touchAction = 'pan-y';
      const ic = document.createElement('div'); while (d.firstChild) ic.appendChild(d.firstChild); d.appendChild(ic);
      ic.style.transition = 'transform .2s'; ic.style.background = 'var(--kart)'; ic.style.position = 'relative'; ic.style.zIndex = 1; ic.style.paddingRight = '28px';
      const m = document.createElement('button'); m.textContent = '⋮'; m.setAttribute('aria-label', 'Seçenekler'); m.style.cssText = 'position:absolute;top:6px;right:4px;z-index:2;border:0;background:none;font-size:20px;padding:4px 8px;color:var(--soluk,#888)'; d.appendChild(m);
      const arka = document.createElement('button'); arka.textContent = ben ? 'Sil' : 'Şikâyet'; arka.style.cssText = `position:absolute;top:0;right:0;bottom:0;width:90px;border:0;color:#fff;font-weight:700;background:${ben ? 'var(--kotu,#d33)' : '#888'}`; d.appendChild(arka);
      const menu = () => islemMenu(tur, id, kid, yenile);
      m.onclick = e => { e.stopPropagation(); menu(); };
      arka.onclick = async e => { e.stopPropagation(); if (!ben) return menu();
        perde(`<h2>Silinsin mi?</h2><p class="alt-baslik">Bu ${tur === 'konu' ? 'soru' : 'ilan'} kalıcı olarak silinir.</p><div class="yanyana"><button class="dugme" id="eS" style="background:var(--kotu)">Sil</button><button class="dugme ikincil" id="eV">Vazgeç</button></div>`, (p, kapat) => {
          p.querySelector('#eV').onclick = () => { kapat(); ic.style.transform = ''; };
          p.querySelector('#eS').onclick = async () => { kapat(); try { await api((tur === 'konu' ? '/forum/' : '/ilan/') + id, {yontem: 'DELETE'}); d.remove(); toast('Silindi'); } catch(er){ toast(er.message); } }; }); };
      let x0 = null, dx = 0, acik = false, uzun;
      d.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; dx = 0; uzun = setTimeout(() => { x0 = null; menu(); }, 600); }, {passive: true});
      d.addEventListener('touchmove', e => { if (x0 === null) return; dx = e.touches[0].clientX - x0; if (Math.abs(dx) > 8) clearTimeout(uzun); ic.style.transition = 'none'; ic.style.transform = `translateX(${Math.min(0, Math.max(-110, dx + (acik ? -90 : 0)))}px)`; }, {passive: true});
      d.addEventListener('touchend', () => { clearTimeout(uzun); if (x0 === null) return; ic.style.transition = 'transform .2s'; acik = dx + (acik ? -90 : 0) < -45; ic.style.transform = acik ? 'translateX(-90px)' : ''; x0 = null; });
      ic.onclick = () => { if (acik){ acik = false; ic.style.transform = ''; return; } if (Math.abs(dx) < 8) ac(id); };
    });
  }

  /* ---------- Forum ---------- */
  let fKat = '', fAra = '';
  async function forum(){
    ekran.innerHTML = `<button class="geri">‹ Geri</button><div class="kart"><h2>Şantiye forumu</h2><p class="alt-baslik">Ustaya, mühendise sor. Fotoğraflı teknik soru, arıza çözümü, mevzuat.</p>
      <input id="fAra" type="search" placeholder="Forumda ara" value="${kacis(fAra)}">
      <div style="display:flex;gap:6px;overflow-x:auto;margin:10px 0 0;padding-bottom:4px">${[['', 'Hepsi'], ...KAT].map(([k, a]) => `<button class="dugme ${fKat === k ? '' : 'ikincil'}" data-k="${k}" style="padding:7px 12px;font-size:13px;white-space:nowrap;flex:none">${a}</button>`).join('')}</div>
      <div class="yanyana"><button class="dugme tam" id="fSor">+ Soru sor</button></div></div><div id="fL">${yukleniyor()}</div>`;
    $('.geri').onclick = geri;
    ekran.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { fKat = b.dataset.k; forum(); });
    let z; $('#fAra').oninput = e => { clearTimeout(z); z = setTimeout(() => { fAra = e.target.value.trim(); yukle(); }, 400); };
    $('#fSor').onclick = () => Paket.aktif ? kural(soruForm) : kilit('Soru sorma');
    const kutu = $('#fL'); kutu.addEventListener('tekrar', () => yukle());
    const yukle = async () => { kutu.innerHTML = yukleniyor();
      try { const v = await api(`/forum?kat=${fKat}&ara=${encodeURIComponent(fAra)}`);
        kutu.innerHTML = v.liste.map(k => `<div class="kart" data-id="${k.id}" data-kid="${kacis(k.kid || '')}" style="cursor:pointer;padding:12px"><b>${kacis(k.baslik)}</b>${k.fotolu ? ' 📷' : ''}<div class="not" style="margin:4px 0">${kacis(k.ozet)}</div>
          <div class="not" style="margin:0">${kacis(k.ad)}${k.meslek ? ' · ' + kacis(k.meslek) : ''} · ${zaman(k.zaman)} · 💬 ${k.cevap}</div></div>`).join('') || '<div class="kart"><p class="not">Henüz soru yok. İlk soruyu sen sor.</p></div>';
        kartBagla(kutu, 'konu', konu, yukle);
      } catch(e){ hataGoster(kutu, e); } };
    yukle();
  }
  function soruForm(){
    let foto = null;
    perde(`<h2>Soru sor</h2><label>Bölüm</label><select id="sK">${KAT.map(([k, a]) => `<option value="${k}" ${k === (fKat || 'elektrik') ? 'selected' : ''}>${a}</option>`).join('')}</select>
      <label>Başlık</label><input id="sB" maxlength="140" placeholder="Örn. Kaçak akım rölesi yağmurda atıyor"><label>Sorun</label><textarea id="sM" rows="5" style="width:100%" placeholder="Ne oldu, neyi denedin, hangi malzeme?"></textarea>
      <div id="sF"></div><div class="yanyana"><button class="dugme ikincil" id="sFo">📷 Fotoğraf ekle</button><button class="dugme" id="sG">Gönder</button></div><p class="not">Kişisel bilgi, telefon ve hakaret yazma. Kurallara uymayan içerik kaldırılır.</p>`, (p, kapat) => {
      p.querySelector('#sFo').onclick = async () => { foto = await fotoSec(); p.querySelector('#sF').innerHTML = foto ? `<img src="${foto}" style="max-width:100%;max-height:160px;border-radius:8px;margin-top:8px">` : ''; };
      p.querySelector('#sG').onclick = async e => { const dg = e.currentTarget; if (dg.disabled) return; const b = p.querySelector('#sB').value.trim(), m = p.querySelector('#sM').value.trim(); if (b.length < 5 || m.length < 5) return toast('Başlık ve soruyu yaz');
        dg.disabled = true; dg.textContent = 'Gönderiliyor…';
        try { const v = await api('/forum', {yontem: 'POST', govde: {kat: p.querySelector('#sK').value, baslik: b, metin: m, foto}}); kapat(); toast('Sorun yayınlandı ✓'); Reklam.islem(); konu(v.id); } catch(e){ dg.disabled = false; dg.textContent = 'Gönder'; toast(e.message); } };
    });
  }
  async function konu(id){
    ekran.innerHTML = `<button class="geri">‹ Forum</button><div id="kI">${yukleniyor()}</div>`;
    $('.geri').onclick = forum;
    const kutu = $('#kI'); kutu.addEventListener('tekrar', () => konu(id));
    try {
      const {konu: k, cevaplar} = await api('/forum/' + id);
      const kisi = (ad, meslek, kid) => `<a href="#" data-p="${kid}" class="not" style="margin:0;color:var(--ana)">${kacis(ad)}${meslek ? ' · ' + kacis(meslek) : ''}</a>`;
      kutu.innerHTML = `<div class="kart"><div style="display:flex;gap:8px"><h2 style="flex:1;margin:0">${kacis(k.baslik)}</h2><button class="dugme ikincil" data-mn="konu" style="padding:4px 10px">⋯</button></div>
        <div style="margin:6px 0 8px">${kisi(k.ad, k.meslek, k.kid)} <span class="not">· ${zaman(k.zaman)}</span></div><div translate="no" style="font-size:15px;line-height:1.5">${satirSonu(k.metin)}</div>${k.foto ? `<img src="${k.foto}" style="width:100%;border-radius:10px;margin-top:10px">` : ''}</div>
        <h3 style="margin:14px 4px 8px">${cevaplar.length} cevap</h3>
        ${cevaplar.map(c => `<div class="kart" style="padding:12px"><div style="display:flex;gap:8px"><span style="flex:1">${kisi(c.ad, c.meslek, c.kid)} <span class="not">· ${zaman(c.zaman)}</span></span><button class="dugme ikincil" data-mc="${c.id}" data-kid="${c.kid}" style="padding:2px 8px">⋯</button></div>
          <div translate="no" style="margin-top:6px;line-height:1.5">${satirSonu(c.metin)}</div>${c.foto ? `<img src="${c.foto}" style="width:100%;border-radius:10px;margin-top:8px">` : ''}</div>`).join('')}
        <div class="kart"><textarea id="cM" rows="3" style="width:100%" placeholder="Cevabını yaz"></textarea><div id="cF"></div><div class="yanyana"><button class="dugme ikincil" id="cFo">📷</button><button class="dugme" id="cG">Cevapla</button></div></div>`;
      let foto = null;
      kutu.querySelector('[data-mn]').onclick = () => islemMenu('konu', k.id, k.kid, forum);
      kutu.querySelectorAll('[data-mc]').forEach(b => b.onclick = () => islemMenu('cevap', +b.dataset.mc, b.dataset.kid, () => konu(id)));
      kutu.querySelectorAll('[data-p]').forEach(a => a.onclick = e => { e.preventDefault(); profilGor(a.dataset.p); });
      kutu.querySelector('#cFo').onclick = async () => { foto = await fotoSec(); kutu.querySelector('#cF').innerHTML = foto ? `<img src="${foto}" style="max-height:120px;border-radius:8px;margin-top:6px">` : ''; };
      kutu.querySelector('#cG').onclick = () => kural(async () => { const m = kutu.querySelector('#cM').value.trim(); if (m.length < 2) return toast('Cevabını yaz');
        try { await api(`/forum/${id}/cevap`, {yontem: 'POST', govde: {metin: m, foto}}); toast('Cevabın eklendi'); Reklam.islem(); konu(id); } catch(e){ toast(e.message); } });
    } catch(e){ hataGoster(kutu, e); }
  }

  /* ---------- İş ilanları ---------- */
  let iTur = 'eleman', iSehir = '', iAra = '';
  async function ilanlar(){
    ekran.innerHTML = `<button class="geri">‹ Geri</button><div class="kart"><h2>İş ilanları</h2><p class="alt-baslik">Usta ve mühendis ara, iş bul, taşeron bul, ekip kirala.</p>
      <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:4px">${ILAN.map(([k, a]) => `<button class="dugme ${iTur === k ? '' : 'ikincil'}" data-t="${k}" style="padding:7px 12px;font-size:13px;white-space:nowrap;flex:none">${a}</button>`).join('')}</div>
      <div class="satir" style="margin-top:8px"><div><input id="iS" placeholder="Şehir" value="${kacis(iSehir)}"></div><div><input id="iA" type="search" placeholder="Ara" value="${kacis(iAra)}"></div></div>
      <div class="yanyana"><button class="dugme" id="iV">+ İlan ver</button><button class="dugme ikincil" id="iB">Benim ilanlarım ve başvurularım</button></div></div><div id="iL">${yukleniyor()}</div>`;
    $('.geri').onclick = geri;
    ekran.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { iTur = b.dataset.t; ilanlar(); });
    let z; const ara = () => { clearTimeout(z); z = setTimeout(() => { iSehir = $('#iS').value.trim(); iAra = $('#iA').value.trim(); yukle(); }, 400); };
    $('#iS').oninput = ara; $('#iA').oninput = ara;
    $('#iV').onclick = () => kural(ilanForm); $('#iB').onclick = benim;
    const kutu = $('#iL'); kutu.addEventListener('tekrar', () => yukle());
    const yukle = async () => { kutu.innerHTML = yukleniyor();
      try { const v = await api(`/ilan?tur=${iTur}&sehir=${encodeURIComponent(iSehir)}&ara=${encodeURIComponent(iAra)}`);
        kutu.innerHTML = v.liste.map(i => `<div class="kart" data-id="${i.id}" data-kid="${kacis(i.kid || '')}" style="cursor:pointer;padding:12px"><b>${kacis(i.baslik)}</b><div class="not" style="margin:4px 0">${[i.meslek, i.sehir, i.ucret].filter(Boolean).map(kacis).join(' · ')}</div>
          <div class="not" style="margin:0">${kacis(i.ozet)}</div><div class="not" style="margin:4px 0 0">${kacis(i.ad)} · ${zaman(i.zaman)} · ${i.basvuru} başvuru</div></div>`).join('') || '<div class="kart"><p class="not">Bu bölümde ilan yok.</p></div>';
        kartBagla(kutu, 'ilan', ilan, yukle);
      } catch(e){ hataGoster(kutu, e); } };
    yukle();
  }
  function ilanForm(){
    perde(`<h2>İlan ver</h2><label>İlan türü</label><select id="lT">${ILAN.map(([k, a]) => `<option value="${k}" ${k === iTur ? 'selected' : ''}>${a}</option>`).join('')}</select>
      <label>Başlık</label><input id="lB" maxlength="120" placeholder="Örn. 3 elektrik ustası aranıyor"><div class="satir"><div><label>Meslek</label><input id="lM" list="lML"><datalist id="lML">${MESLEK.map(m => `<option value="${m}">`).join('')}</datalist></div><div><label>Şehir</label><input id="lS"></div></div>
      <div class="satir"><div><label>Ücret</label><input id="lU" placeholder="Günlük 2.500 ₺"></div><div><label>Ülke</label><select id="lUl">${[['TR', 'Türkiye'], ['IQ', 'Irak'], ['DE', 'Almanya'], ['RU', 'Rusya'], ['SA', 'Suudi Arabistan'], ['AE', 'BAE'], ['QA', 'Katar'], ['LY', 'Libya'], ['XX', 'Diğer']].map(([k, a]) => `<option value="${k}">${a}</option>`).join('')}</select></div></div>
      <label>Açıklama</label><textarea id="lA" rows="5" style="width:100%" placeholder="İş, süre, konaklama, yemek, aranan belgeler…"></textarea>
      <label>İletişim (yalnız başvuranlar görür)</label><input id="lI" placeholder="Telefon veya e-posta">
      <div class="yanyana"><button class="dugme" id="lG">Yayınla</button></div><p class="not">İlan 30 gün yayında kalır. Sahte ilan ve ücret isteyen ilanlar kaldırılır.</p>`, (p, kapat) => {
      p.querySelector('#lG').onclick = async e => { const dg = e.currentTarget; if (dg.disabled) return; const g = {tur: p.querySelector('#lT').value, baslik: p.querySelector('#lB').value.trim(), meslek: p.querySelector('#lM').value.trim(), sehir: p.querySelector('#lS').value.trim(), ucret: p.querySelector('#lU').value.trim(), ulke: p.querySelector('#lUl').value, aciklama: p.querySelector('#lA').value.trim(), iletisim: p.querySelector('#lI').value.trim()};
        if (g.baslik.length < 5 || g.aciklama.length < 10) return toast('Başlık ve açıklamayı doldur');
        dg.disabled = true; dg.textContent = 'Yayınlanıyor…';
        try { const v = await api('/ilan', {yontem: 'POST', govde: g}); kapat(); toast('İlan yayınlandı ✓'); Reklam.islem(); ilan(v.id); } catch(e){ dg.disabled = false; dg.textContent = 'Yayınla'; toast(e.message); } };
    });
  }
  async function ilan(id){
    ekran.innerHTML = `<button class="geri">‹ İş ilanları</button><div id="lI">${yukleniyor()}</div>`;
    $('.geri').onclick = ilanlar;
    const kutu = $('#lI'); kutu.addEventListener('tekrar', () => ilan(id));
    try {
      const i = await api('/ilan/' + id);
      kutu.innerHTML = `<div class="kart"><div style="display:flex;gap:8px"><h2 style="flex:1;margin:0">${kacis(i.baslik)}</h2><button class="dugme ikincil" id="lMn" style="padding:4px 10px">⋯</button></div>
        <div class="not">${[i.meslek, i.sehir, i.ucret].filter(Boolean).map(kacis).join(' · ')}</div><div translate="no" style="margin:10px 0;line-height:1.5">${satirSonu(i.aciklama)}</div>
        <div class="not"><a href="#" id="lP" style="color:var(--ana)">${kacis(i.ad)}</a> · ${zaman(i.zaman)}</div>
        ${i.iletisim ? `<div class="sonuc"><div class="alt-baslik">İletişim</div><b translate="no">${kacis(i.iletisim)}</b></div>` : ''}
        <div class="yanyana">${i.benim ? `<button class="dugme" id="lBs">Başvurular</button><button class="dugme ikincil" id="lK">${i.kapali ? 'Yeniden aç' : 'İlanı kapat'}</button>` : i.basvurdum ? '<span class="iyi">✓ Başvurdun</span>' : '<button class="dugme tam" id="lBv">Başvur</button>'}</div></div>`;
      kutu.querySelector('#lMn').onclick = () => islemMenu('ilan', i.id, i.kid, ilanlar);
      kutu.querySelector('#lP').onclick = e => { e.preventDefault(); profilGor(i.kid); };
      const bv = kutu.querySelector('#lBv'); if (bv) bv.onclick = () => Paket.aktif ? perde(`<h2>Başvur</h2><p class="alt-baslik">Profilin (meslek, deneyim, belgeler) ilan sahibine gider. Profilini güncel tut.</p><textarea id="bM" rows="4" style="width:100%" placeholder="Kısa bir not: deneyim, ne zaman başlayabilirsin…"></textarea><div class="yanyana"><button class="dugme" id="bG">Başvuruyu gönder</button><button class="dugme ikincil" id="bP">Profilimi düzenle</button></div>`, (p, kapat) => {
        p.querySelector('#bP').onclick = () => { kapat(); profil(); };
        p.querySelector('#bG').onclick = async () => { try { await api(`/ilan/${id}/basvuru`, {yontem: 'POST', govde: {mesaj: p.querySelector('#bM').value.trim()}}); kapat(); toast('Başvurun gönderildi'); Reklam.islem(); ilan(id); } catch(e){ toast(e.message); } }; }) : kilit('İlanlara başvurma');
      const bs = kutu.querySelector('#lBs'); if (bs) bs.onclick = () => basvurular(id);
      const kp = kutu.querySelector('#lK'); if (kp) kp.onclick = async () => { try { await api('/ilan/' + id, {yontem: 'PUT', govde: {kapali: !i.kapali}}); ilan(id); } catch(e){ toast(e.message); } };
    } catch(e){ hataGoster(kutu, e); }
  }
  async function basvurular(id){
    try { const v = await api(`/ilan/${id}/basvuru`);
      perde(`<h2>Başvurular (${v.liste.length})</h2>${v.liste.map(b => `<div class="kart" style="padding:10px"><b>${kacis(b.ad)}</b><div class="not" style="margin:2px 0">${[b.meslek, b.sehir, b.deneyim ? b.deneyim + ' yıl deneyim' : ''].filter(Boolean).map(kacis).join(' · ')}</div>
        ${b.mesaj ? `<div translate="no">${satirSonu(b.mesaj)}</div>` : ''}${b.belgeler ? `<div class="not">Belgeler: ${kacis(b.belgeler)}</div>` : ''}${b.tel ? `<div style="margin-top:6px"><a href="tel:${kacis(b.tel)}">📞 ${kacis(b.tel)}</a></div>` : ''}</div>`).join('') || '<p class="not">Henüz başvuru yok.</p>'}`, () => {});
    } catch(e){ toast(e.message); }
  }
  async function benim(){
    try { const v = await api('/benim');
      perde(`<h2>Benim ilanlarım</h2>${v.ilanlar.map(i => `<div class="kart" data-il="${i.id}" style="padding:10px;cursor:pointer"><b>${kacis(i.baslik)}</b><div class="not" style="margin:2px 0 0">${i.basvuru} başvuru${i.kapali ? ' · kapalı' : ''}</div></div>`).join('') || '<p class="not">İlan vermedin.</p>'}
        <h2 style="margin-top:14px">Başvurularım</h2>${v.basvurular.map(b => `<div class="kart" data-il="${b.ilan}" style="padding:10px;cursor:pointer"><b>${kacis(b.baslik)}</b><div class="not" style="margin:2px 0 0">${kacis(b.sehir || '')} · ${zaman(b.zaman)}</div></div>`).join('') || '<p class="not">Başvurun yok.</p>'}`, (p, kapat) => {
        p.querySelectorAll('[data-il]').forEach(d => d.onclick = () => { kapat(); ilan(+d.dataset.il); }); });
    } catch(e){ toast(e.message); }
  }

  /* ---------- İhale dergisi (29 Kasım 2026): ilanlar herkese açık; sonuç, teklif tablosu ve firma analizi VIP Paket'te.
     Sonuçları ve teklif listelerini ihaleye katılan kullanıcılar tutanaktan girer; sınır değer Kamu İhale Genel Tebliği 45.1.1'e göre hesaplanır. */
  const tl = n => n == null || isNaN(n) ? '—' : Number(n).toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' TL';
  const yuzde = n => '%' + Number(n).toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const sayiOku = s => { s = String(s || '').replace(/[^\d.,]/g, ''); if (!s) return 0; if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else if (/\.\d{1,2}$/.test(s) && (s.match(/\./g) || []).length === 1 && !/,/.test(s)) {} else s = s.replace(/[.,]/g, ''); return parseFloat(s) || 0; };
  function sinirDeger(teklifler, ym, n = 1){
    const T = teklifler.filter(t => t >= ym * .4 && t <= ym * 1.2); if (!ym || T.length < 2) return null;
    const ort1 = T.reduce((a, b) => a + b, 0) / T.length, sap = Math.sqrt(T.reduce((a, t) => a + (t - ort1) ** 2, 0) / (T.length - 1));
    const T2 = T.filter(t => t >= ort1 - sap && t <= ort1 + sap); if (!T2.length) return null;
    const ort2 = T2.reduce((a, b) => a + b, 0) / T2.length, C = ort2 / ym, K = C < .6 ? C : C <= 1 ? (3.2 * C - C * C - .6) / (C + 1) : 1;
    return Math.round(K * ort2 / (n * C) * 100) / 100;
  }
  const ajanda = () => depo.al('ihaleAjanda', []) || [];
  // takip edilen aramalar: yeni ilan çıkınca ihale dergisinde ve ana sayfada "yeni" sayısı görünür
  const takipler = () => depo.al('ihaleTakip', []) || [];
  async function takipYeni(){
    const T = takipler(), son = depo.al('ihaleTakipSon', 0) || 0; if (!T.length) return {sayi: 0, liste: []};
    const gor = new Map();
    for (const t of T.slice(0, 5)){ try { const v = await api(`/ihale?il=${encodeURIComponent(t.il || '')}&ara=${encodeURIComponent(t.ara || '')}`, {giris: false}); for (const x of v.liste) if (x.eklendi > son && !gor.has(x.id)) gor.set(x.id, {...x, takip: t}); } catch(e){} }
    return {sayi: gor.size, liste: [...gor.values()]};
  }
  // Takip edilen il/kelimelerde yeni ilan ve sonuç çıkınca telefonda bildirim (uygulama açıldığında ve açıkken yarım saatte bir kontrol edilir)
  async function bildirimKontrol(){
    const T = takipler(); if (!T.length) return 0;
    const son = depo.al('ihaleBildirimSon', 0) || Date.now() - 864e5; let n = 0, yeniSon = son;
    const il = [...new Set(T.map(t => t.il).filter(Boolean))].join(','), ara = [...new Set(T.map(t => t.ara).filter(Boolean))].join(',');
    let v; try { v = await api(`/ihale/yeni?since=${son}&il=${encodeURIComponent(il)}&ara=${encodeURIComponent(ara)}`, {giris: false}); } catch(e){ return 0; }
    yeniSon = v.zaman || Date.now();
    const tl = x => x ? Math.round(x).toLocaleString('tr-TR') + ' ₺' : '';
    const mesajlar = [...(v.sonuc || []).map(x => ({id: 'ihs-' + x.id, baslik: `İhale sonuçlandı${x.il ? ' · ' + x.il : ''}`, metin: `${x.ad.slice(0, 90)}${x.kazanan ? ' — kazanan: ' + x.kazanan : ''}${x.bedel ? ' (' + tl(x.bedel) + ')' : ''}${x.sayi ? ', ' + x.sayi + ' teklif' : ''}`})),
      ...(v.ilan || []).map(x => ({id: 'ihi-' + x.id, baslik: `Yeni ihale${x.il ? ' · ' + x.il : ''}`, metin: `${x.ad.slice(0, 100)}${x.tarih ? ' · ihale tarihi ' + x.tarih : ''}`}))].slice(0, 5);
    for (const m of mesajlar){ if (yerli()) try { await window.EMNative.call({action: 'bildirim', id: m.id, baslik: m.baslik, metin: m.metin, zaman: Date.now() + 3000 + n * 1500}); } catch(e){} n++; }
    depo.koy('ihaleBildirimSon', yeniSon); return n;
  }
  // ajandadaki ihale için telefonda yerel hatırlatma: bir gün önce 18:00 ve ihale günü 08:00 (tarih "gg.aa.yyyy")
  const yerli = () => window.EMNative && window.EMNative.call;
  function hatirlat(x){
    const m = String(x.tarih || '').match(/(\d{1,2})[./](\d{1,2})[./](\d{4})/); if (!m || !yerli()) return 0;
    const gun = new Date(+m[3], +m[2] - 1, +m[1]); let n = 0;
    for (const [ek, saat, metin] of [['1', -6, 'Yarın ihale var: '], ['2', 8, 'Bugün ihale var: ']]){
      const t = new Date(gun); t.setHours(saat < 0 ? 18 : saat, 0, 0, 0); if (saat < 0) t.setDate(t.getDate() - 1);
      if (t.getTime() > Date.now()){ n++; window.EMNative.call({action: 'bildirim', id: 'ihale-' + x.id + '-' + ek, baslik: 'İhale hatırlatması', metin: metin + String(x.ad || '').slice(0, 120) + (x.idare ? ' · ' + x.idare : ''), zaman: t.getTime()}).catch(() => {}); }
    }
    return n;
  }
  const hatirlatSil = id => { if (yerli()) for (const ek of ['1', '2']) window.EMNative.call({action: 'bildirimSil', id: 'ihale-' + id + '-' + ek}).catch(() => {}); };
  let hIl = '', hAra = '', hSek = 'ilan';
  async function ihale(){
    ekran.innerHTML = `<button class="geri">‹ Geri</button><div class="kart"><h2>İhale dergisi</h2><p class="alt-baslik">Resmî ihale ilanları, sonuçlar, kazanan ve bütün teklifler, sınır değer. İlanlar günde birkaç kez güncellenir.</p>
      <div class="secenekler" style="grid-template-columns:1fr 1fr 1fr;margin-top:0">${[['ilan', 'İlanlar'], ['sonuc', 'Sonuçlar'], ['ajanda', '⭐ Ajandam']].map(([k, a]) => `<button data-s="${k}" class="${hSek === k ? 'on' : ''}">${a}</button>`).join('')}</div>
      ${hSek === 'ajanda' ? '' : `<div class="satir" style="margin-top:10px"><div><input id="hI" placeholder="İl" value="${kacis(hIl)}"></div><div><input id="hA" type="search" placeholder="İş adı, idare, ihale no" value="${kacis(hAra)}"></div></div>`}
      <div class="yanyana" style="flex-wrap:wrap">${hSek === 'ilan' ? '<button class="dugme ikincil" id="hT">🔔 Bu aramayı takip et</button>' : ''}<button class="dugme ikincil" id="hY">+ Listede olmayan ihalenin sonucunu gir</button></div></div><div id="hL">${yukleniyor()}</div>`;
    $('.geri').onclick = geri;
    ekran.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { hSek = b.dataset.s; ihale(); });
    $('#hY').onclick = () => kural(ihaleEkle);
    const ht = $('#hT'); if (ht) ht.onclick = () => { const il = ($('#hI').value || '').trim(), ara = ($('#hA').value || '').trim(); if (!il && !ara) return toast('Önce il ya da arama sözcüğü yaz (ör. Manisa, elektrik)');
      const T = takipler().filter(t => !(t.il === il && t.ara === ara)); T.unshift({il, ara}); depo.koy('ihaleTakip', T.slice(0, 5)); if (!depo.al('ihaleTakipSon', 0)) depo.koy('ihaleTakipSon', Date.now()); toast('Takibe alındı: yeni ilanlar "⭐ Ajandam"da ve ana sayfada görünür'); };
    const kutu = $('#hL'); kutu.addEventListener('tekrar', () => yukle());
    const kartHtml = x => `<div class="kart" data-ih="${kacis(x.id)}" style="padding:12px;cursor:pointer"><b translate="no">${kacis(x.ad)}</b><div class="not" style="margin:4px 0" translate="no">${kacis(x.idare || '')}</div>
      <div class="not" style="margin:0">${[x.il, x.tur, x.tarih ? 'İhale: ' + x.tarih : '', x.ikn ? 'No: ' + x.ikn : ''].filter(Boolean).map(kacis).join(' · ')}</div>
      ${x.ss ? '<div style="margin-top:6px;font-size:13px;font-weight:700;color:#1f8a4c">📊 Sonuç ve teklif listesi var</div>' : ''}</div>`;
    const yukle = async () => {
      if (hSek === 'ajanda'){ const A = ajanda(), T = takipler(); kutu.innerHTML = yukleniyor();
        const Y = await takipYeni(); depo.koy('ihaleTakipSon', Date.now());
        kutu.innerHTML = (T.length ? `<div class="kart"><h2>🔔 Takip ettiğin aramalar</h2>${T.map((t, i) => `<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--cizgi)"><span style="flex:1">${kacis([t.il, t.ara].filter(Boolean).join(' · '))}</span><button class="dugme ikincil" data-tx="${i}" style="padding:5px 10px">✕</button></div>`).join('')}
          <p class="not">${Y.sayi ? Y.sayi + ' yeni ilan:' : 'Son bakışından beri yeni ilan yok.'}</p></div>${Y.liste.map(x => kartHtml(x).replace('<b translate="no">', '<span style="background:#ff9f1c;color:#fff;border-radius:6px;padding:1px 6px;font-size:11px;font-weight:800;margin-right:6px">YENİ</span><b translate="no">')).join('')}` : '')
          + (A.length ? '<h2 style="margin:14px 0 8px">⭐ Ajandadaki ihaleler</h2>' + A.map(kartHtml).join('') : '') || '<div class="kart"><p class="not">Ajandan boş. İhale detayında "⭐ Ajandaya ekle" ile ihale kaydet; ilanlar sekmesinde il ya da sözcük yazıp "🔔 Bu aramayı takip et" ile yeni ilanları yakala.</p></div>';
        kutu.querySelectorAll('[data-tx]').forEach(b => b.onclick = () => { const T2 = takipler(); T2.splice(+b.dataset.tx, 1); depo.koy('ihaleTakip', T2); ihale(); });
        bagla(); return; }
      kutu.innerHTML = yukleniyor();
      try { const v = await api(`/ihale?il=${encodeURIComponent(hIl)}&ara=${encodeURIComponent(hAra)}${hSek === 'sonuc' ? '&sonuclu=1' : ''}`, {giris: false});
        kutu.innerHTML = v.liste.map(kartHtml).join('') || `<div class="kart"><p class="not">${hSek === 'sonuc' ? 'Henüz sonuç girilmemiş. İhaleye katıldıysan tutanaktaki teklifleri gir, 7 gün VIP Paket kazan.' : 'Kayıt bulunamadı.'}</p></div>`;
        kutu.insertAdjacentHTML('beforeend', `<p class="not" style="text-align:center">İlanlar: ilan.gov.tr (Basın İlan Kurumu). Sonuçlar: kullanıcıların ihale tutanağından girdiği bilgiler. Başvurudan önce ilanın aslını okuyun.</p>`);
        bagla(); Reklam.islem();
      } catch(e){ hataGoster(kutu, e); } };
    const bagla = () => kutu.querySelectorAll('[data-ih]').forEach(d => d.onclick = () => ihaleDetay(d.dataset.ih));
    if (hSek !== 'ajanda'){ let z; const ara = () => { clearTimeout(z); z = setTimeout(() => { hIl = $('#hI').value.trim(); hAra = $('#hA').value.trim(); yukle(); }, 400); }; $('#hI').oninput = ara; $('#hA').oninput = ara; }
    yukle();
  }
  async function ihaleDetay(id){
    ekran.innerHTML = `<button class="geri">‹ İhale dergisi</button><div id="dI">${yukleniyor()}</div>`;
    $('.geri').onclick = ihale;
    const kutu = $('#dI'); kutu.addEventListener('tekrar', () => ihaleDetay(id));
    let v; try { v = await api('/ihale/' + encodeURIComponent(id), {giris: false}); } catch(e){ return hataGoster(kutu, e); }
    const x = v.ihale, S = v.sonuclar[0], takipte = ajanda().some(a => a.id === x.id);
    const satir = (a, b) => b ? `<tr><td style="color:var(--soluk);padding:5px 8px 5px 0;white-space:nowrap;vertical-align:top">${a}</td><td style="padding:5px 0;font-weight:600" translate="no">${b}</td></tr>` : '';
    let sonucHtml = '';
    if (S){
      const T = S.teklifler, enDusuk = T.length ? T[0].teklif : null, sd = S.sd;
      const kazanan = S.kazanan || (sd ? (T.find(t => t.teklif >= sd) || {}).firma : enDusuk != null ? T[0].firma : '');
      if (!Paket.aktif) sonucHtml = `<div class="kart"><h2>İhale sonucu</h2><p>${T.length} firma teklif verdi.</p><p class="not">Kazanan, bütün teklifler, tenzilat oranları ve sınır değer VIP Paket'te.</p><button class="dugme" id="dK">Teklif tablosunu aç</button></div>`;
      else sonucHtml = `<div class="kart"><h2>İhale sonucu ve teklifler</h2><table style="width:100%;font-size:14px">${satir('Yaklaşık maliyet', S.ym ? tl(S.ym) : '')}${satir('En düşük teklif', tl(enDusuk))}${satir('Sınır değer', sd ? tl(sd) : '')}${satir('Katılan firma', String(T.length))}${satir('Kazanan / en avantajlı', kacis(kazanan || ''))}${satir('Sözleşme bedeli', S.bedel ? tl(S.bedel) : '')}${S.n && S.n !== 1 ? satir('N katsayısı', String(S.n).replace('.', ',')) : ''}</table>
        ${S.aciklama ? `<p class="not" translate="no">${kacis(S.aciklama)}</p>` : ''}
        <div class="satir" style="margin-top:8px"><div><input id="dT" inputmode="decimal" placeholder="Kendi teklifimi dene (TL)"></div><div id="dS" class="not" style="align-self:center"></div></div>
        <div class="tablo-kap"><table style="width:100%;border-collapse:collapse;font-size:13px;margin-top:8px"><tr style="text-align:left;color:var(--soluk)"><th style="padding:6px 4px">#</th><th style="padding:6px 4px">Firma</th><th style="padding:6px 4px;text-align:right">Teklif</th><th style="padding:6px 4px;text-align:right">Tenzilat</th></tr>
        ${T.map(t => { const alt = sd && t.teklif < sd, kaz = kazanan && t.firma === kazanan; return `<tr style="border-top:1px solid var(--cizgi);${kaz ? 'background:#e9f7ef;font-weight:700' : alt ? 'color:#a0522d' : ''}"><td style="padding:6px 4px">${t.sira}</td><td style="padding:6px 4px"><a href="#" data-f="${kacis(t.firma)}" translate="no" style="color:inherit">${kacis(t.firma)}</a>${kaz ? ' 🏆' : ''}</td><td style="padding:6px 4px;text-align:right;white-space:nowrap">${tl(t.teklif).replace(' TL', '')}</td><td style="padding:6px 4px;text-align:right">${S.ym ? yuzde((1 - t.teklif / S.ym) * 100) : ''}</td></tr>`; }).join('')}</table></div>
        <p class="not">${sd ? 'Kahverengi: sınır değerin altında (aşırı düşük teklif açıklaması istenir). ' : ''}Firma adına dokun: girdiği bütün ihaleler.</p>
        <div style="display:flex;align-items:center;gap:6px" class="not"><span style="flex:1">${S.kid === 'sistem' ? 'Resmî kaynak' : 'Ekleyen: ' + kacis(S.ekleyen || 'Kullanıcı')} · ${zaman(S.zaman)}</span><button class="dugme ikincil" id="dM" style="padding:4px 10px">⋯</button></div></div>`;
    } else sonucHtml = `<div class="kart"><h2>Sonuç henüz girilmedi</h2><p class="not">Bu ihaleye katıldıysan tutanaktaki teklifleri gir; herkes görsün, sen de 7 gün VIP Paket kazan.</p></div>`;
    kutu.innerHTML = `<div class="kart"><h2 translate="no" style="line-height:1.3">${kacis(x.ad)}</h2><table style="width:100%;font-size:14px">${satir('İhale tarihi', kacis(x.tarih || ''))}${satir('İhale kayıt no', kacis(x.ikn || ''))}${satir('İdare', kacis(x.idare || ''))}${satir('İl', kacis(x.il || ''))}${satir('Tür', kacis([x.tur, x.usul].filter(Boolean).join(' · ')))}${satir('Kaynak', kacis(x.kaynak || ''))}</table>
      <div class="yanyana" style="flex-wrap:wrap">${x.url ? `<a class="dugme ikincil" href="${kacis(x.url)}" target="_blank" rel="noopener" style="text-decoration:none">İlanı aç</a>` : ''}<button class="dugme ikincil" id="dA">${takipte ? '★ Ajandada' : '⭐ Ajandaya ekle'}</button><button class="dugme ikincil" id="dY">🖨 Yazdır</button></div>
      <div class="yanyana"><button class="dugme tam" id="dG">+ Sonuç ve teklifleri gir</button></div></div>${sonucHtml}`;
    kutu.querySelector('#dA').onclick = () => { let A = ajanda(); A = takipte ? A.filter(a => a.id !== x.id) : [{id: x.id, ad: x.ad, idare: x.idare, il: x.il, tarih: x.tarih, ikn: x.ikn}, ...A].slice(0, 200); depo.koy('ihaleAjanda', A);
      const kurulan = takipte ? (hatirlatSil(x.id), 0) : hatirlat(x); toast(takipte ? 'Ajandadan çıkarıldı' : kurulan ? 'Ajandaya eklendi; ihaleden bir gün önce ve ihale sabahı hatırlatılacak' : 'Ajandaya eklendi'); ihaleDetay(id); };
    kutu.querySelector('#dG').onclick = () => kural(() => sonucGir(x));
    kutu.querySelector('#dY').onclick = () => { const b = document.getElementById('belge'); if (!b || !yazdir) return; const k2 = kutu.cloneNode(true); k2.querySelectorAll('button, input, .yanyana, #dS, a.dugme').forEach(e => e.remove());
      b.innerHTML = `<h1 style="font-size:16pt;margin:0 0 8px">İhale sonuç ve teklif detayı</h1><div class="dosyaBaski" translate="no">${k2.innerHTML}</div><p style="font-size:9pt">SantiyeX · ${new Date().toLocaleDateString('tr-TR')}</p>`; setTimeout(() => yazdir('Ihale-' + (x.ikn || x.id).replace(/\W+/g, '-')), 60); };
    const dk = kutu.querySelector('#dK'); if (dk) dk.onclick = () => kilit('İhale sonuçları ve teklif tabloları');
    const dm = kutu.querySelector('#dM'); if (dm) dm.onclick = () => islemMenu('ihale_sonuc', S.id, S.kid, () => ihaleDetay(id));
    kutu.querySelectorAll('[data-f]').forEach(a => a.onclick = e => { e.preventDefault(); firmaGor(a.dataset.f); });
    const dt = kutu.querySelector('#dT'); if (dt) dt.oninput = () => { const t = sayiOku(dt.value), T = S.teklifler.map(q => q.teklif); if (!t){ kutu.querySelector('#dS').textContent = ''; return; }
      const sira = T.filter(q => q < t).length + 1, sd2 = S.ym ? sinirDeger([...T, t], S.ym, S.n || 1) : null;
      kutu.querySelector('#dS').innerHTML = `${sira}. sırada olurdun${sd2 ? ` · sınır değer ${tl(sd2)} · ${t < sd2 ? '<b style="color:#a0522d">sınır değerin altında</b>' : '<b style="color:#1f8a4c">sınır değerin üstünde</b>'}` : ''}${S.ym ? ' · tenzilat ' + yuzde((1 - t / S.ym) * 100) : ''}`; };
  }
  function ihaleEkle(){
    perde(`<h2>İhale ekle</h2><p class="alt-baslik">Listede olmayan ihalenin bilgilerini yaz; sonra teklifleri gireceksin.</p>
      <label>İşin adı</label><input id="eA"><label>İdare</label><input id="eI"><div class="satir"><div><label>İl</label><input id="eL"></div><div><label>İhale tarihi</label><input id="eT" placeholder="27.11.2026"></div></div>
      <label>İhale kayıt no (İKN)</label><input id="eN" placeholder="2026/2132118"><label>Tür</label><select id="eR"><option>Yapım İşi</option><option>Mal Alımı</option><option>Hizmet Alımı</option></select>
      <div class="yanyana"><button class="dugme tam" id="eK">Devam: teklifleri gir</button></div>`, (p, kapat) => {
      p.querySelector('#eK').onclick = async () => { try { const g = k => p.querySelector(k).value.trim();
        const r = await api('/ihale', {yontem: 'POST', govde: {ad: g('#eA'), idare: g('#eI'), il: g('#eL'), tarih: g('#eT'), ikn: g('#eN'), tur: g('#eR')}}); kapat();
        sonucGir({id: r.id, ad: g('#eA')}); } catch(e){ toast(e.message); } }; });
  }
  // tutanak satırı: "1 - FİRMA ADI   15.238.500,00   59,86%"
  function teklifSatirlari(metin){
    const out = [];
    for (let l of String(metin).split(/\n+/)){ l = l.replace(/\s+/g, ' ').trim(); if (!l) continue;
      const m = l.match(/^(?:\d{1,3}\s*[-.)]\s*)?(.+?)\s+((?:\d{1,3}(?:[.\s]\d{3})+|\d+)(?:,\d{1,2})?)\s*(?:TL)?\s*(?:%?\s*\d{1,3}[.,]\d{1,2}\s*%?)?$/i);
      if (m && /[A-Za-zÇĞİÖŞÜçğıöşü]{2}/.test(m[1])){ const t = sayiOku(m[2].replace(/\s/g, '.')); if (t > 1000) out.push({firma: m[1].replace(/[|_]+/g, ' ').trim(), teklif: t}); } }
    return out;
  }
  function sonucGir(x){
    let satirlar = [];
    ekran.innerHTML = `<button class="geri">‹ Geri</button><div class="kart"><h2>Sonuç ve teklifleri gir</h2><p class="alt-baslik" translate="no">${kacis(x.ad)}</p>
      <div class="satir"><div><label>Yaklaşık maliyet (TL)</label><input id="sY" inputmode="decimal" placeholder="37.965.100,00"></div><div><label>İş grubu (N)</label><select id="sN"><option value="1">Bina, elektrik, mekanik (1,00)</option><option value="1.2">Diğer yapım işleri (1,20)</option></select></div></div>
      <div class="yanyana" style="flex-wrap:wrap"><button class="dugme" id="sO">📷 Tutanaktan oku</button><button class="dugme ikincil" id="sP">📋 Metin yapıştır</button><button class="dugme ikincil" id="sE">+ Satır</button></div>
      <div id="sL"></div><div id="sH" class="not"></div>
      <div class="satir"><div><label>Kazanan firma (biliniyorsa)</label><input id="sK"></div><div><label>Sözleşme bedeli</label><input id="sB" inputmode="decimal"></div></div>
      <label>Not</label><input id="sA" placeholder="Ör. 38. madde açıklaması istendi">
      <div class="yanyana"><button class="dugme tam" id="sG">Kaydet ve paylaş</button></div>
      <p class="not">Yalnız gerçek tutanak bilgilerini gir. Yanlış ya da uydurma bilgi şikâyetle kaldırılır.</p></div>`;
    $('.geri').onclick = () => ihaleDetay(x.id);
    const ciz = () => { const ym = sayiOku($('#sY').value), n = +$('#sN').value;
      $('#sL').innerHTML = satirlar.map((s, i) => `<div style="display:flex;gap:6px;margin-top:6px"><input data-i="${i}" data-k="firma" value="${kacis(s.firma)}" placeholder="Firma" style="flex:2" translate="no"><input data-i="${i}" data-k="teklif" value="${s.teklif ? s.teklif.toLocaleString('tr-TR', {minimumFractionDigits: 2}) : ''}" inputmode="decimal" placeholder="Teklif" style="flex:1.3"><button data-x="${i}" class="dugme ikincil" style="padding:6px 10px">✕</button></div>`).join('');
      $('#sL').querySelectorAll('input').forEach(i => i.onchange = () => { const s = satirlar[+i.dataset.i]; s[i.dataset.k] = i.dataset.k === 'teklif' ? sayiOku(i.value) : i.value; hesap(); });
      $('#sL').querySelectorAll('[data-x]').forEach(b => b.onclick = () => { satirlar.splice(+b.dataset.x, 1); ciz(); }); hesap(); };
    const hesap = () => { const ym = sayiOku($('#sY').value), T = satirlar.map(s => s.teklif).filter(t => t > 0), sd = ym ? sinirDeger(T, ym, +$('#sN').value) : null;
      $('#sH').textContent = `${T.length} teklif${T.length ? ' · en düşük ' + tl(Math.min(...T)) : ''}${sd ? ' · sınır değer ' + tl(sd) : ym && T.length < 2 ? ' · sınır değer için en az 2 teklif' : ''}`; };
    $('#sY').oninput = hesap; $('#sN').onchange = hesap;
    $('#sE').onclick = () => { satirlar.push({firma: '', teklif: 0}); ciz(); };
    $('#sP').onclick = () => perde(`<h2>Teklif listesini yapıştır</h2><p class="alt-baslik">Her satırda firma ve teklif olsun. Ör: 1 - ERCAN SÜLEYMANOĞLU 15.238.500,00 59,86%</p><textarea id="yM" rows="10" style="width:100%"></textarea><div class="yanyana"><button class="dugme tam" id="yK">Ekle</button></div>`, (p, kapat) => {
      p.querySelector('#yK').onclick = () => { const L = teklifSatirlari(p.querySelector('#yM').value); kapat(); satirlar.push(...L); ciz(); toast(L.length + ' teklif eklendi; kontrol et'); }; });
    $('#sO').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = async () => { const f = i.files[0]; if (!f) return;
      const bekle = perde(`<h2>Tutanak okunuyor…</h2><p class="alt-baslik" id="oD">Hazırlanıyor</p>`, () => {}); bekle.onclick = null;
      try { const D = await import('./dosyalar.mjs'); const r = await D.ocr(f, (m, o) => { const e = bekle.querySelector('#oD'); if (e) e.textContent = m + (o ? ' %' + Math.round(o * 100) : ''); });
        const L = teklifSatirlari(r.metin); bekle.remove(); satirlar.push(...L); ciz(); toast(L.length ? L.length + ' teklif okundu; firma adlarını ve tutarları kontrol et' : 'Tutanaktan teklif okunamadı; net, düz bir fotoğraf dene ya da elle gir');
      } catch(e){ bekle.remove(); toast('Yazı tanıma için internet gerekiyor'); } }; i.click(); };
    $('#sG').onclick = async () => { const T = satirlar.filter(s => s.firma && s.teklif > 0); if (!T.length) return toast('En az bir teklif gir');
      try { const r = await api('/ihale/' + encodeURIComponent(x.id) + '/sonuc', {yontem: 'POST', govde: {ym: sayiOku($('#sY').value), n: +$('#sN').value, teklifler: T, kazanan: $('#sK').value, bedel: sayiOku($('#sB').value), aciklama: $('#sA').value}});
        const son = depo.al('odulSon', 0) || 0; if (Date.now() - son > 7 * 864e5){ depo.koy('odulSon', Date.now()); depo.koy('odulBitis', Date.now() + 7 * 864e5); toast('Teşekkürler! 7 gün VIP Paket açıldı'); } else toast('Teşekkürler, sonuç paylaşıldı');
        ihaleDetay(x.id); } catch(e){ toast(e.message); } };
    satirlar.push({firma: '', teklif: 0}); ciz();
  }
  async function firmaGor(ad){
    if (!Paket.aktif) return kilit('Firma analizi');
    try { const v = await api('/firma?ad=' + encodeURIComponent(ad), {giris: false}); const L = v.liste;
      const kaz = L.filter(r => r.kazanan ? r.kazanan === v.ad : r.sd ? false : r.sira === 1).length, tz = L.filter(r => r.ym).map(r => 1 - r.teklif / r.ym);
      perde(`<h2 translate="no">${kacis(v.ad)}</h2><p class="alt-baslik">${L.length} ihaleye teklif verdi · ${kaz} kazandı${tz.length ? ' · ortalama tenzilat ' + yuzde(tz.reduce((a, b) => a + b, 0) / tz.length * 100) : ''}</p>
        ${L.map(r => `<div data-ih="${kacis(r.ihale)}" style="padding:8px 0;border-bottom:1px solid var(--cizgi);cursor:pointer"><b translate="no" style="font-size:14px">${kacis(r.ad)}</b><div class="not" style="margin:2px 0 0">${[r.il, r.sira + '. / ' + r.sayi, tl(r.teklif), r.ym ? 'tenzilat ' + yuzde((1 - r.teklif / r.ym) * 100) : '', r.kazanan === v.ad ? '🏆 kazandı' : ''].filter(Boolean).map(kacis).join(' · ')}</div></div>`).join('') || '<p class="not">Kayıt yok.</p>'}`, (p, kapat) => {
        p.querySelectorAll('[data-ih]').forEach(d => d.onclick = () => { kapat(); ihaleDetay(d.dataset.ih); }); });
    } catch(e){ toast(e.message); }
  }

  /* ---------- Arkadaşlarım ve davet ---------- */
  const paylasMetin = async m => { try { if (navigator.share){ await navigator.share({text: m}); return; } } catch(e){ if (e && e.name === 'AbortError') return; } open('https://wa.me/?text=' + encodeURIComponent(m), '_blank'); };
  const INDIR = 'https://electricman.tusneldax.com/hizirusta/';
  async function arkadasEkle(veri){ // {hedef} ya da {kod}
    const v = await api('/arkadas', {yontem: 'POST', govde: veri});
    toast(v.zaten ? 'Zaten arkadaşsınız' : v.durum === 'kabul' ? 'Arkadaş eklendi ✓' : 'Arkadaşlık isteği gönderildi'); return v;
  }
  async function arkadaslar(){
    ekran.innerHTML = `<button class="geri">‹ Geri</button><div id="aI">${yukleniyor()}</div>`;
    $('.geri').onclick = geri;
    const kutu = $('#aI'); kutu.addEventListener('tekrar', () => arkadaslar());
    try {
      const v = await api('/arkadas'); depo.koy('arkadasSay', v.gelen.length + v.mesajlar.length);
      const kisi = (a, dugmeler) => `<div style="display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--cizgi)"><a href="#" data-p="${a.id}" style="flex:1;color:var(--yazi);text-decoration:none"><b>${kacis(a.ad)}</b><div class="not" style="margin:0">${[a.meslek, a.sehir, a.firma].filter(Boolean).map(kacis).join(' · ') || '&nbsp;'}</div></a>${dugmeler}</div>`;
      kutu.innerHTML = `${v.mesajlar.length ? `<div class="kart"><h2>Çağrılar</h2>${v.mesajlar.map(m => `<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--cizgi)"><span style="flex:1"><b>${kacis(m.ad || 'Arkadaşın')}</b> seni telsiz kanalına çağırıyor: ${kacis(m.kanalAd || m.kanal)}${m.sifreli ? ' 🔒' : ''}<div class="not" style="margin:0">${zaman(m.zaman)}</div></span><button class="dugme" data-tk="${m.id}" style="padding:6px 12px">Katıl</button><button class="dugme ikincil" data-ts="${m.id}" style="padding:6px 10px">✕</button></div>`).join('')}</div>` : ''}
        <div class="kart"><h2>Arkadaşını davet et</h2><p class="alt-baslik">Davet kodunu gönder; kodu giren kişi doğrudan arkadaşın olur.</p>
          <div style="display:flex;align-items:center;gap:10px;margin:6px 0 10px"><b translate="no" style="font-size:22px;letter-spacing:1px">${kacis(v.kod)}</b><a href="#" id="aKop">Kopyala</a></div>
          <div class="yanyana"><button class="dugme" id="aDav">Davet gönder</button><button class="dugme ikincil" id="aKod">Kodla arkadaş ekle</button></div></div>
        ${v.gelen.length ? `<div class="kart"><h2>Arkadaşlık istekleri</h2>${v.gelen.map(a => kisi(a, `<button class="dugme" data-ok="${a.id}" style="padding:6px 12px">Kabul et</button><button class="dugme ikincil" data-red="${a.id}" style="padding:6px 10px">Reddet</button>`)).join('')}</div>` : ''}
        <div class="kart"><h2>Arkadaşlarım (${v.arkadaslar.length})</h2>${v.arkadaslar.map(a => kisi(a, `<button class="dugme ikincil" data-cik="${a.id}" style="padding:6px 10px">Çıkar</button>`)).join('') || '<p class="not">Henüz arkadaşın yok. Davet kodunu paylaş ya da forum ve ilanlarda bir kişinin adına dokunup "Arkadaş ekle" de.</p>'}
          ${v.giden.length ? `<p class="not" style="margin-top:10px">Bekleyen isteklerin: ${v.giden.map(a => kacis(a.ad)).join(', ')}</p>` : ''}</div>`;
      kutu.querySelector('#aKop').onclick = async e => { e.preventDefault(); try { await navigator.clipboard.writeText(v.kod); toast('Kopyalandı'); } catch(er){ toast(v.kod); } };
      kutu.querySelector('#aDav').onclick = () => paylasMetin(`ŞantiyeX'te beni arkadaş olarak ekle.\nDavet kodum: ${v.kod}\nUygulamayı indir: ${INDIR}\nŞantiyeX'te Profilim → Arkadaşlarım → Kodla arkadaş ekle.`);
      kutu.querySelector('#aKod').onclick = () => perde(`<h2>Kodla arkadaş ekle</h2><label>Davet kodu</label><input id="aK" placeholder="SX-XXXXXX" autocomplete="off" style="text-transform:uppercase"><div class="yanyana"><button class="dugme tam" id="aKT">Ekle</button></div>`, (q, k2) => {
        q.querySelector('#aKT').onclick = async () => { try { await arkadasEkle({kod: q.querySelector('#aK').value}); k2(); arkadaslar(); } catch(e){ toast(e.message); } }; });
      kutu.querySelectorAll('[data-p]').forEach(a => a.onclick = e => { e.preventDefault(); profilGor(a.dataset.p); });
      kutu.querySelectorAll('[data-ok]').forEach(b => b.onclick = async () => { try { await api('/arkadas/kabul', {yontem: 'POST', govde: {hedef: b.dataset.ok}}); toast('Arkadaş eklendi ✓'); arkadaslar(); } catch(e){ toast(e.message); } });
      kutu.querySelectorAll('[data-red]').forEach(b => b.onclick = async () => { try { await api('/arkadas', {yontem: 'DELETE', govde: {hedef: b.dataset.red}}); arkadaslar(); } catch(e){ toast(e.message); } });
      kutu.querySelectorAll('[data-cik]').forEach(b => b.onclick = () => perde(`<h2>Arkadaşlıktan çıkarılsın mı?</h2><div class="yanyana"><button class="dugme" id="cE">Çıkar</button><button class="dugme ikincil" id="cH">Vazgeç</button></div>`, (q, k2) => {
        q.querySelector('#cH').onclick = k2; q.querySelector('#cE').onclick = async () => { k2(); try { await api('/arkadas', {yontem: 'DELETE', govde: {hedef: b.dataset.cik}}); arkadaslar(); } catch(e){ toast(e.message); } }; }));
      kutu.querySelectorAll('[data-tk]').forEach(b => b.onclick = async () => { const m = v.mesajlar.find(x => String(x.id) === b.dataset.tk); api('/arkadas/mesaj/' + m.id, {yontem: 'DELETE'}).catch(() => {}); if (telsizAc) telsizAc(m.kanal, m.kanalAd, m.sifreli); });
      kutu.querySelectorAll('[data-ts]').forEach(b => b.onclick = async () => { try { await api('/arkadas/mesaj/' + b.dataset.ts, {yontem: 'DELETE'}); b.parentElement.remove(); } catch(e){ toast(e.message); } });
    } catch(e){ hataGoster(kutu, e); }
  }
  // telsizden: arkadaş seçip kanala çağır
  async function telsizCagir(k, apiCagir=api){
    try { const v = await apiCagir('/arkadas');
      if (!v.arkadaslar.length) return toast('Önce Telsiz → Arkadaşlarım bölümünden arkadaş ekle');
      perde(`<h2>Kişi ekle</h2><p class="not">Arkadaşın uygulamayı açınca görür.</p><p class="alt-baslik">${kacis(k.ad)} · ${kacis(k.kod)}${k.sifre ? ' (şifreyi ayrıca söyle)' : ''}</p>${v.arkadaslar.map(a => `<label style="display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--cizgi)"><input type="checkbox" value="${a.id}" style="width:auto"> <span><b>${kacis(a.ad)}</b> <span class="not">${kacis(a.meslek || '')}</span></span></label>`).join('')}<div class="yanyana"><button class="dugme tam" id="cG">Çağır</button></div>`, (q, k2) => {
        q.querySelector('#cG').onclick = async () => { const S = [...q.querySelectorAll('input:checked')].map(x => x.value); if (!S.length) return toast('Arkadaş seç');
          let n = 0; for (const h of S){ try { await apiCagir('/arkadas/telsiz', {yontem: 'POST', govde: {hedef: h, kanal: k.kod, kanalAd: k.ad, sifreli: !!k.sifre}}); n++; } catch(e){} }
          k2(); toast(n ? `${n} arkadaşın çağrıldı` : 'Çağrı gönderilemedi'); }; });
    } catch(e){ toast(e.message); }
  }
  async function arkadasKontrol(){ // gelen istek ve telsiz çağrılarında bildirim (yalnız hesabı olanlarda)
    if (!depo.al('sxHesap', null)) return 0;
    let v; try { v = await api('/arkadas'); } catch(e){ return 0; }
    const gor = new Set(depo.al('arkadasGor', [])), yeni = [...v.gelen.map(a => ({id: 'ai-' + a.id, baslik: 'Arkadaşlık isteği', metin: `${a.ad} seni arkadaş olarak eklemek istiyor`})), ...v.mesajlar.map(m => ({id: 'am-' + m.id, baslik: 'Telsiz çağrısı', metin: `${m.ad || 'Arkadaşın'} seni "${m.kanalAd || m.kanal}" kanalına çağırıyor`}))].filter(x => !gor.has(x.id));
    depo.koy('arkadasSay', v.gelen.length + v.mesajlar.length);
    for (const [i, m] of yeni.slice(0, 3).entries()) if (yerli()) try { await window.EMNative.call({action: 'bildirim', id: m.id, baslik: m.baslik, metin: m.metin, zaman: Date.now() + 2000 + i * 1500}); } catch(e){}
    depo.koy('arkadasGor', [...gor, ...yeni.map(x => x.id)].slice(-200)); return yeni.length;
  }

  /* ---------- Profil ---------- */
  async function profil(){
    ekran.innerHTML = `<button class="geri">‹ Geri</button><div id="pI">${yukleniyor()}</div>`;
    $('.geri').onclick = geri;
    const kutu = $('#pI'); kutu.addEventListener('tekrar', () => profil());
    try {
      const p = await api('/ben');
      kutu.innerHTML = `<div class="kart"><h2>Mesleki profilim</h2><p class="alt-baslik">Forumda ve iş başvurularında görünür. Telefonun yalnız başvurduğun ilanın sahibine görünür.</p>
        <label>Ad soyad</label><input id="pA" value="${kacis(p.ad)}"><div class="satir"><div><label>Meslek</label><input id="pM" list="pML" value="${kacis(p.meslek)}"><datalist id="pML">${MESLEK.map(m => `<option value="${m}">`).join('')}</datalist></div><div><label>Şehir</label><input id="pS" value="${kacis(p.sehir)}"></div></div>
        <div class="satir"><div><label>Firma</label><input id="pF" value="${kacis(p.firma)}"></div><div><label>Deneyim (yıl)</label><input id="pD" type="number" min="0" value="${p.deneyim || ''}"></div></div>
        <label>Telefon</label><input id="pT" type="tel" value="${kacis(p.tel || '')}"><label>Belgeler (ustalık, MYK, ehliyet, EKAT…)</label><input id="pB" value="${kacis(p.belgeler)}">
        <label>Hakkımda ve referanslar</label><textarea id="pH" rows="4" style="width:100%">${kacis(p.hakkinda)}</textarea>
        <div class="yanyana"><button class="dugme" id="pK">Kaydet</button><button class="dugme ikincil" id="pAr">Arkadaşlarım${depo.al('arkadasSay', 0) ? ' (' + depo.al('arkadasSay', 0) + ')' : ''}</button><button class="dugme ikincil" id="pE">Engellediklerim</button></div>
        <div class="yanyana"><button class="dugme ikincil" id="pSil" style="color:var(--kotu)">Topluluk hesabımı sil</button></div></div>`;
      kutu.querySelector('#pK').onclick = async () => { try { await api('/ben', {yontem: 'PUT', govde: {ad: kutu.querySelector('#pA').value, meslek: kutu.querySelector('#pM').value, sehir: kutu.querySelector('#pS').value, firma: kutu.querySelector('#pF').value, deneyim: kutu.querySelector('#pD').value, tel: kutu.querySelector('#pT').value, belgeler: kutu.querySelector('#pB').value, hakkinda: kutu.querySelector('#pH').value}}); toast('Profil kaydedildi'); } catch(e){ toast(e.message); } };
      kutu.querySelector('#pAr').onclick = () => arkadaslar();
      kutu.querySelector('#pE').onclick = async () => { try { const v = await api('/engel');
        perde(`<h2>Engellediklerim</h2>${v.liste.map(e => `<div style="display:flex;align-items:center;padding:8px 0;border-bottom:1px solid var(--cizgi)"><span style="flex:1">${kacis(e.ad || e.hedef)}</span><button class="dugme ikincil" data-h="${e.hedef}" style="padding:6px 10px">Kaldır</button></div>`).join('') || '<p class="not">Kimseyi engellemedin.</p>'}`, (q, k2) => {
          q.querySelectorAll('[data-h]').forEach(b => b.onclick = async () => { await api('/engel', {yontem: 'DELETE', govde: {hedef: b.dataset.h}}); b.parentElement.remove(); }); }); } catch(e){ toast(e.message); } };
      kutu.querySelector('#pSil').onclick = () => perde(`<h2>Hesap silinsin mi?</h2><p class="alt-baslik">Forum soruların, cevapların, ilanların ve başvuruların sunucudan kalıcı olarak silinir. Telefondaki projeler, teklifler ve şantiyeler silinmez.</p><div class="yanyana"><button class="dugme" id="hS" style="background:var(--kotu)">Kalıcı olarak sil</button><button class="dugme ikincil" id="hV">Vazgeç</button></div>`, (q, k2) => {
        q.querySelector('#hV').onclick = k2; q.querySelector('#hS').onclick = async () => { try { await api('/ben', {yontem: 'DELETE'}); depo.koy('sxHesap', null); k2(); toast('Topluluk hesabın silindi'); geri(); } catch(e){ toast(e.message); } }; });
    } catch(e){ hataGoster(kutu, e); }
  }
  async function profilGor(id){
    try { const p = await api('/profil/' + id, {giris: false});
      perde(`<h2>${kacis(p.ad)}</h2><p class="alt-baslik">${[p.meslek, p.sehir, p.firma, p.deneyim ? p.deneyim + ' yıl deneyim' : ''].filter(Boolean).map(kacis).join(' · ')}</p>${p.hakkinda ? `<div translate="no" style="line-height:1.5">${satirSonu(p.hakkinda)}</div>` : ''}${p.belgeler ? `<p class="not">Belgeler: ${kacis(p.belgeler)}</p>` : ''}
        <p class="not">${p.konu} soru · ${p.cevap} cevap · üyelik ${new Date(p.uye).toLocaleDateString('tr-TR')}</p>${id !== benimId() ? '<div class="yanyana"><button class="dugme" id="pAe">+ Arkadaş ekle</button><button class="dugme ikincil" id="pSk">⚑ Şikâyet et</button><button class="dugme ikincil" id="pEn">⛔ Engelle</button></div>' : ''}`, (q, k2) => {
        const ae = q.querySelector('#pAe'); if (ae) ae.onclick = async () => { k2(); try { await arkadasEkle({hedef: id}); } catch(er){ toast(er.message); } };
        const s = q.querySelector('#pSk'); if (s) s.onclick = async () => { k2(); try { await api('/sikayet', {yontem: 'POST', govde: {tur: 'kullanici', hedef: id, neden: 'profil'}}); toast('Şikâyetin alındı. Teşekkürler.'); } catch(e){ toast(e.message); } };
        const e = q.querySelector('#pEn'); if (e) e.onclick = async () => { k2(); try { await api('/engel', {yontem: 'POST', govde: {hedef: id}}); toast('Engellendi'); } catch(er){ toast(er.message); } };
      });
    } catch(e){ toast(e.message); }
  }

  return {forum, ilanlar, ihale, profil, arkadaslar, telsizCagir, arkadasKontrol, takipYeni, bildirimKontrol, api, hesap, ajandaAc: () => { hSek = 'ajanda'; return ihale(); }};
}
