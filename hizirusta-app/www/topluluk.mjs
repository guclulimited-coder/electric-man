// SantiyeX — Topluluk (29 Kasım 2026): meslek forumu, iş ilanları, ihale dergisi, profil.
// Sunucu: santiyex-sunucu (Cloudflare). Hesap ilk kullanımda kendiliğinden açılır; anahtar yalnız bu telefonda durur.
export const SUNUCU = 'https://santiyex-api.guclu-limited.workers.dev';

const KAT = [['elektrik', 'Elektrik'], ['mekanik', 'Mekanik tesisat'], ['insaat', 'İnşaat'], ['ince', 'İnce işler'], ['proje', 'Proje ve hesap'], ['mevzuat', 'Mevzuat ve ihale'], ['is-guvenligi', 'İş güvenliği'], ['diger', 'Diğer']];
const ILAN = [['eleman', 'Eleman arıyorum'], ['is', 'İş arıyorum'], ['taseron', 'Taşeron arıyorum'], ['kiralik', 'Ekip ve makine kiralık']];
const MESLEK = ['Elektrikçi', 'Elektrik mühendisi', 'Mekanik tesisatçı', 'Makine mühendisi', 'İnşaat mühendisi', 'Mimar', 'Şantiye şefi', 'Formen', 'Kalıpçı', 'Demirci', 'Duvarcı', 'Sıvacı', 'Seramikçi', 'Boyacı', 'Alçıpancı', 'Kaynakçı', 'Operatör', 'Müteahhit', 'Ofis çalışanı', 'Diğer'];

export function kur({ekran, toast, perde, kacis, depo, Reklam, Paket, kilit, geri}){
  const $ = s => ekran.querySelector(s);
  const zaman = t => { const d = (Date.now() - t) / 1000; return d < 3600 ? Math.max(1, Math.round(d / 60)) + ' dk önce' : d < 86400 ? Math.round(d / 3600) + ' saat önce' : new Date(t).toLocaleDateString('tr-TR'); };
  const satirSonu = s => kacis(s).replace(/\n/g, '<br>');

  /* ---------- sunucu ---------- */
  async function hesap(){
    let a = depo.al('sxHesap', null); if (a) return a;
    const r = await fetch(SUNUCU + '/hesap', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ad: (depo.al('firma', {}).ad || 'Usta').slice(0, 60), dil: document.documentElement.lang || 'tr'})});
    if (!r.ok) throw new Error('hesap'); a = await r.json(); depo.koy('sxHesap', a); return a;
  }
  async function api(yol, {yontem = 'GET', govde, giris = true} = {}){
    const h = {'Content-Type': 'application/json'};
    if (giris){ const a = await hesap(); h.Authorization = 'Bearer ' + a.anahtar; }
    let r; try { r = await fetch(SUNUCU + yol, {method: yontem, headers: h, body: govde ? JSON.stringify(govde) : undefined}); }
    catch(e){ throw Object.assign(new Error('Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.'), {ag: true}); }
    const v = await r.json().catch(() => ({}));
    if (r.status === 401){ depo.koy('sxHesap', null); }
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
          if (b.dataset.m === 'sil'){ await api(tur === 'konu' ? '/forum/' + hedef : tur === 'cevap' ? '/cevap/' + hedef : '/ilan/' + hedef, {yontem: 'DELETE'}); toast('Silindi'); }
          if (b.dataset.m === 'sikayet') return perde(`<h2>Şikâyet</h2><select id="sN"><option>Uygunsuz veya hakaret içeriyor</option><option>Dolandırıcılık veya sahte ilan</option><option>Reklam veya spam</option><option>Yanlış ve tehlikeli bilgi</option><option>Diğer</option></select><div class="yanyana"><button class="dugme" id="sG">Gönder</button></div>`, (q, k2) => {
            q.querySelector('#sG').onclick = async () => { k2(); try { await api('/sikayet', {yontem: 'POST', govde: {tur, hedef: String(hedef), neden: q.querySelector('#sN').value}}); toast('Şikâyetin alındı. Teşekkürler.'); } catch(e){ toast(e.message); } }; });
          if (b.dataset.m === 'engel'){ await api('/engel', {yontem: 'POST', govde: {hedef: kid}}); toast('Engellendi; bu kişinin içerikleri artık görünmez'); }
          sonra && sonra();
        } catch(e){ toast(e.message); }
      });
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
        kutu.innerHTML = v.liste.map(k => `<div class="kart" data-id="${k.id}" style="cursor:pointer;padding:12px"><b>${kacis(k.baslik)}</b>${k.fotolu ? ' 📷' : ''}<div class="not" style="margin:4px 0">${kacis(k.ozet)}</div>
          <div class="not" style="margin:0">${kacis(k.ad)}${k.meslek ? ' · ' + kacis(k.meslek) : ''} · ${zaman(k.zaman)} · 💬 ${k.cevap}</div></div>`).join('') || '<div class="kart"><p class="not">Henüz soru yok. İlk soruyu sen sor.</p></div>';
        kutu.querySelectorAll('[data-id]').forEach(d => d.onclick = () => konu(+d.dataset.id));
      } catch(e){ hataGoster(kutu, e); } };
    yukle();
  }
  function soruForm(){
    let foto = null;
    perde(`<h2>Soru sor</h2><label>Bölüm</label><select id="sK">${KAT.map(([k, a]) => `<option value="${k}" ${k === (fKat || 'elektrik') ? 'selected' : ''}>${a}</option>`).join('')}</select>
      <label>Başlık</label><input id="sB" maxlength="140" placeholder="Örn. Kaçak akım rölesi yağmurda atıyor"><label>Sorun</label><textarea id="sM" rows="5" style="width:100%" placeholder="Ne oldu, neyi denedin, hangi malzeme?"></textarea>
      <div id="sF"></div><div class="yanyana"><button class="dugme ikincil" id="sFo">📷 Fotoğraf ekle</button><button class="dugme" id="sG">Gönder</button></div><p class="not">Kişisel bilgi, telefon ve hakaret yazma. Kurallara uymayan içerik kaldırılır.</p>`, (p, kapat) => {
      p.querySelector('#sFo').onclick = async () => { foto = await fotoSec(); p.querySelector('#sF').innerHTML = foto ? `<img src="${foto}" style="max-width:100%;max-height:160px;border-radius:8px;margin-top:8px">` : ''; };
      p.querySelector('#sG').onclick = async () => { const b = p.querySelector('#sB').value.trim(), m = p.querySelector('#sM').value.trim(); if (b.length < 5 || m.length < 5) return toast('Başlık ve soruyu yaz');
        try { const v = await api('/forum', {yontem: 'POST', govde: {kat: p.querySelector('#sK').value, baslik: b, metin: m, foto}}); kapat(); toast('Sorun yayınlandı'); Reklam.islem(); konu(v.id); } catch(e){ toast(e.message); } };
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
        kutu.innerHTML = v.liste.map(i => `<div class="kart" data-id="${i.id}" style="cursor:pointer;padding:12px"><b>${kacis(i.baslik)}</b><div class="not" style="margin:4px 0">${[i.meslek, i.sehir, i.ucret].filter(Boolean).map(kacis).join(' · ')}</div>
          <div class="not" style="margin:0">${kacis(i.ozet)}</div><div class="not" style="margin:4px 0 0">${kacis(i.ad)} · ${zaman(i.zaman)} · ${i.basvuru} başvuru</div></div>`).join('') || '<div class="kart"><p class="not">Bu bölümde ilan yok.</p></div>';
        kutu.querySelectorAll('[data-id]').forEach(d => d.onclick = () => ilan(+d.dataset.id));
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
      p.querySelector('#lG').onclick = async () => { const g = {tur: p.querySelector('#lT').value, baslik: p.querySelector('#lB').value.trim(), meslek: p.querySelector('#lM').value.trim(), sehir: p.querySelector('#lS').value.trim(), ucret: p.querySelector('#lU').value.trim(), ulke: p.querySelector('#lUl').value, aciklama: p.querySelector('#lA').value.trim(), iletisim: p.querySelector('#lI').value.trim()};
        if (g.baslik.length < 5 || g.aciklama.length < 10) return toast('Başlık ve açıklamayı doldur');
        try { const v = await api('/ilan', {yontem: 'POST', govde: g}); kapat(); toast('İlan yayınlandı'); Reklam.islem(); ilan(v.id); } catch(e){ toast(e.message); } };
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

  /* ---------- İhale dergisi (yalnız Usta Paketi) ---------- */
  let hIl = '', hAra = '';
  async function ihale(){
    if (!Paket.aktif) return kilit('İhale dergisi');
    ekran.innerHTML = `<button class="geri">‹ Geri</button><div class="kart"><h2>İhale dergisi</h2><p class="alt-baslik">Resmî ilanlardan yapım, elektrik, tesisat ve bakım-onarım ihaleleri. Günde birkaç kez güncellenir.</p>
      <div class="satir"><div><input id="hI" placeholder="İl" value="${kacis(hIl)}"></div><div><input id="hA" type="search" placeholder="Ara: elektrik, okul…" value="${kacis(hAra)}"></div></div></div><div id="hL">${yukleniyor()}</div>`;
    $('.geri').onclick = geri;
    let z; const ara = () => { clearTimeout(z); z = setTimeout(() => { hIl = $('#hI').value.trim(); hAra = $('#hA').value.trim(); yukle(); }, 400); };
    $('#hI').oninput = ara; $('#hA').oninput = ara;
    const kutu = $('#hL'); kutu.addEventListener('tekrar', () => yukle());
    const yukle = async () => { kutu.innerHTML = yukleniyor();
      try { const v = await api(`/ihale?il=${encodeURIComponent(hIl)}&ara=${encodeURIComponent(hAra)}`, {giris: false});
        kutu.innerHTML = v.liste.map(x => `<div class="kart" style="padding:12px"><b translate="no">${kacis(x.ad)}</b><div class="not" style="margin:4px 0" translate="no">${kacis(x.idare)}</div>
          <div class="not" style="margin:0">${[x.il, x.tur, x.tarih ? 'İhale: ' + x.tarih : ''].filter(Boolean).map(kacis).join(' · ')}</div>
          <div class="yanyana" style="margin-top:8px"><a class="dugme ikincil" href="${kacis(x.url)}" target="_blank" rel="noopener" style="padding:7px 12px;font-size:13px;text-decoration:none">İlanı aç</a></div></div>`).join('') || '<div class="kart"><p class="not">Kayıt bulunamadı.</p></div>';
        kutu.insertAdjacentHTML('beforeend', `<p class="not" style="text-align:center">Kaynak: ilan.gov.tr (Basın İlan Kurumu). Başvurudan önce ilanın aslını okuyun.</p>`);
        Reklam.islem();
      } catch(e){ hataGoster(kutu, e); } };
    yukle();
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
        <div class="yanyana"><button class="dugme" id="pK">Kaydet</button><button class="dugme ikincil" id="pE">Engellediklerim</button></div>
        <div class="yanyana"><button class="dugme ikincil" id="pSil" style="color:var(--kotu)">Topluluk hesabımı sil</button></div></div>`;
      kutu.querySelector('#pK').onclick = async () => { try { await api('/ben', {yontem: 'PUT', govde: {ad: kutu.querySelector('#pA').value, meslek: kutu.querySelector('#pM').value, sehir: kutu.querySelector('#pS').value, firma: kutu.querySelector('#pF').value, deneyim: kutu.querySelector('#pD').value, tel: kutu.querySelector('#pT').value, belgeler: kutu.querySelector('#pB').value, hakkinda: kutu.querySelector('#pH').value}}); toast('Profil kaydedildi'); } catch(e){ toast(e.message); } };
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
        <p class="not">${p.konu} soru · ${p.cevap} cevap · üyelik ${new Date(p.uye).toLocaleDateString('tr-TR')}</p>${id !== benimId() ? '<div class="yanyana"><button class="dugme ikincil" id="pSk">⚑ Şikâyet et</button><button class="dugme ikincil" id="pEn">⛔ Engelle</button></div>' : ''}`, (q, k2) => {
        const s = q.querySelector('#pSk'); if (s) s.onclick = async () => { k2(); try { await api('/sikayet', {yontem: 'POST', govde: {tur: 'kullanici', hedef: id, neden: 'profil'}}); toast('Şikâyetin alındı. Teşekkürler.'); } catch(e){ toast(e.message); } };
        const e = q.querySelector('#pEn'); if (e) e.onclick = async () => { k2(); try { await api('/engel', {yontem: 'POST', govde: {hedef: id}}); toast('Engellendi'); } catch(er){ toast(er.message); } };
      });
    } catch(e){ toast(e.message); }
  }

  return {forum, ilanlar, ihale, profil};
}
