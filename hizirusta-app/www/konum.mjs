// SantiyeX — Konumla puantaj (29 Kasım 2026). Şantiye konumu bir kez kaydedilir; her giriş ve çıkışta telefonun konumu
// alınır, şantiyeye uzaklığı yazılır. Çıkışta çalışılan saat puantaja işlenir. Konumlar yalnız telefonda saklanır.

export function konumAl(){
  if (window.EMNative && window.EMNative.call && window.EMNative.platform === 'ios')
    return window.EMNative.call({action: 'konum'}).then(k => ({lat: k.lat, lon: k.lon, dogruluk: k.dogruluk}));
  return new Promise((ok, no) => {
    if (!navigator.geolocation) return no(new Error('KONUM_YOK'));
    navigator.geolocation.getCurrentPosition(p => ok({lat: p.coords.latitude, lon: p.coords.longitude, dogruluk: p.coords.accuracy}), e => no(e), {enableHighAccuracy: true, timeout: 20000, maximumAge: 10000});
  });
}
export const mesafe = (a, b) => { const R = 6371000, r = x => x * Math.PI / 180, dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
// çalışılan süreden puantaj: 5 saati geçen günlerde 1 saat öğle arası düşülür; 8 saati aşan kısım fazla mesai
export function gunHesap(saat){
  const net = saat > 5 ? saat - 1 : saat;
  return {d: net >= 7 ? 'T' : 'Y', m: Math.max(0, Math.round((net - 8) * 2) / 2), net};
}

export function kur({ekran, toast, perde, kacis, depo, Reklam, yazdir, geri}){
  const saatYaz = t => new Date(t).toLocaleTimeString('tr-TR', {hour: '2-digit', minute: '2-digit'});
  const gunAnahtari = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const mYaz = m => m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m) + ' m';

  async function konumIste(){
    const b = perde(`<h2>Konum alınıyor…</h2><p class="alt-baslik">Açık alandaysan birkaç saniye sürer.</p>`, () => {}); b.onclick = null;
    try { return await konumAl(); }
    catch(e){ toast(String(e && (e.message || e)).includes('IZIN') || (e && e.code === 1) ? 'Konum izni verilmedi. Telefon ayarlarından SantiyeX için konuma izin ver.' : 'Konum alınamadı. Konumun açık olduğundan emin ol.'); return null; }
    finally { b.remove(); }
  }

  async function ekranAc(){
    const S = depo.al('konumSantiye', null), isciler = depo.al('isciler', []), gun = gunAnahtari(), kayit = depo.al('giris-' + gun, {});
    ekran.innerHTML = `<button class="geri">‹ Puantaj</button><div class="kart"><h2>Konumla giriş-çıkış</h2><p class="alt-baslik">${new Date().toLocaleDateString('tr-TR', {weekday: 'long', day: 'numeric', month: 'long'})}. Çıkışta çalışılan saat puantaja işlenir.</p>
      ${S ? `<div class="not" style="margin:0 0 8px">📍 Şantiye konumu kayıtlı${S.ad ? ' · ' + kacis(S.ad) : ''} · ${S.yaricap} m çember</div>` : '<div class="kotu" style="margin:0 0 8px">Önce şantiye konumunu kaydet.</div>'}
      <div class="yanyana" style="margin-top:0"><button class="dugme ${S ? 'ikincil' : ''}" id="kSan">📍 ${S ? 'Şantiye konumunu değiştir' : 'Şantiye konumunu buraya kaydet'}</button></div></div>
      <div class="kart">${isciler.length ? isciler.map(i => { const k = kayit[i.id] || {}; return `<div style="display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--cizgi)">
        <span style="flex:1;min-width:0"><b translate="no">${kacis(i.ad)}</b><div class="not" style="margin:2px 0 0">${k.gir ? `Giriş ${saatYaz(k.gir)}${k.girUzak ? ` <span class="kotu">(${mYaz(k.girUzak)} uzakta)</span>` : ''}` : 'Gelmedi'}${k.cik ? ` · Çıkış ${saatYaz(k.cik)}${k.cikUzak ? ` <span class="kotu">(${mYaz(k.cikUzak)} uzakta)</span>` : ''} · ${((k.cik - k.gir) / 36e5).toFixed(1).replace('.', ',')} saat` : ''}</div></span>
        ${!k.gir ? `<button class="dugme" data-gir="${i.id}" style="padding:8px 12px">Giriş</button>` : !k.cik ? `<button class="dugme ikincil" data-cik="${i.id}" style="padding:8px 12px">Çıkış</button>` : '<span class="iyi">✓</span>'}</div>`; }).join('') : '<div class="bos">Önce puantajdan işçi ekle.</div>'}
      ${isciler.length ? `<div class="yanyana"><button class="dugme ikincil" id="kHepGir">Hepsine giriş</button><button class="dugme ikincil" id="kHepCik">Hepsine çıkış</button><button class="dugme ikincil" id="kYaz">🖨 Liste</button></div>` : ''}
      <p class="not">Konum yalnız bu telefonda saklanır. Şantiye çemberi dışındaki kayıtlar kırmızı görünür.</p></div>`;
    ekran.querySelector('.geri').onclick = geri;
    ekran.querySelector('#kSan').onclick = santiyeKaydet;
    ekran.querySelectorAll('[data-gir]').forEach(b => b.onclick = () => isle([b.dataset.gir], 'gir'));
    ekran.querySelectorAll('[data-cik]').forEach(b => b.onclick = () => isle([b.dataset.cik], 'cik'));
    const hg = ekran.querySelector('#kHepGir'); if (hg) hg.onclick = () => isle(isciler.filter(i => !(kayit[i.id] || {}).gir).map(i => i.id), 'gir');
    const hc = ekran.querySelector('#kHepCik'); if (hc) hc.onclick = () => isle(isciler.filter(i => (kayit[i.id] || {}).gir && !(kayit[i.id] || {}).cik).map(i => i.id), 'cik');
    const yz = ekran.querySelector('#kYaz'); if (yz) yz.onclick = () => liste(isciler, kayit, gun);
  }

  async function santiyeKaydet(){
    const k = await konumIste(); if (!k) return;
    const eski = depo.al('konumSantiye', {}) || {};
    perde(`<h2>Şantiye konumu</h2><p class="alt-baslik">Bulunduğun yer şantiye olarak kaydedilecek (doğruluk ±${Math.round(k.dogruluk)} m).</p>
      <label>Şantiye adı</label><input id="sAd" value="${kacis(eski.ad || '')}"><label>Çember</label><select id="sYr">${[100, 200, 300, 500, 1000].map(r => `<option value="${r}" ${r === (eski.yaricap || 200) ? 'selected' : ''}>${r} m</option>`).join('')}</select>
      <div class="yanyana"><button class="dugme" id="sK">Kaydet</button></div>`, (p, kapat) => {
      p.querySelector('#sK').onclick = () => { depo.koy('konumSantiye', {lat: k.lat, lon: k.lon, yaricap: +p.querySelector('#sYr').value, ad: p.querySelector('#sAd').value.trim()}); kapat(); toast('Şantiye konumu kaydedildi'); ekranAc(); };
    });
  }

  async function isle(idler, yon){
    if (!idler.length) return toast('İşlenecek kimse yok');
    const S = depo.al('konumSantiye', null); if (!S) return toast('Önce şantiye konumunu kaydet');
    const k = await konumIste(); if (!k) return;
    const uzak = Math.max(0, mesafe(S, k) - S.yaricap - Math.min(k.dogruluk || 0, 100));
    const yaz = () => {
      const t = Date.now(), gun = gunAnahtari(t), kayit = depo.al('giris-' + gun, {}), isciler = depo.al('isciler', []);
      for (const id of idler){
        const r = kayit[id] = kayit[id] || {};
        if (yon === 'gir'){ r.gir = t; r.girK = k; r.girUzak = Math.round(uzak); }
        else if (r.gir){ r.cik = t; r.cikK = k; r.cikUzak = Math.round(uzak);
          // puantaja işle
          const g = gunHesap((t - r.gir) / 36e5), ay = gun.slice(0, 7), gunNo = +gun.slice(8), pk = 'puantaj-' + ay, pt = depo.al(pk, {});
          pt[id] = pt[id] || {}; pt[id][gunNo] = {d: g.d, m: g.m}; depo.koy(pk, pt);
        }
      }
      depo.koy('giris-' + gun, kayit); Reklam.islem();
      toast(`${idler.length} kişi: ${yon === 'gir' ? 'giriş' : 'çıkış'} ${saatYaz(t)}${uzak ? ' (şantiye dışında)' : ''}`); ekranAc();
    };
    if (uzak > 0) return perde(`<h2>Şantiye dışındasın</h2><p class="alt-baslik">Şantiye çemberine ${mYaz(uzak)} uzaktasın. Yine de kaydedilsin mi? Kayıt kırmızı işaretlenir.</p>
      <div class="yanyana"><button class="dugme" id="uE">Yine de kaydet</button><button class="dugme ikincil" id="uV">Vazgeç</button></div>`, (p, kapat) => { p.querySelector('#uV').onclick = kapat; p.querySelector('#uE').onclick = () => { kapat(); yaz(); }; });
    yaz();
  }

  function liste(isciler, kayit, gun){
    const f = depo.al('firma', {}), S = depo.al('konumSantiye', {}) || {};
    document.getElementById('belge').innerHTML = `<div class="bas"><div>${f.logo ? `<img src="${f.logo}" alt="">` : ''}<h2 style="margin:6px 0 0">${kacis(f.ad || '')}</h2></div><div style="text-align:right"><h1 style="margin:0;font-size:18pt">Giriş-çıkış listesi</h1><div>${kacis(S.ad || '')}</div><div>${new Date(gun).toLocaleDateString('tr-TR')}</div></div></div>
      <table translate="no"><thead><tr><th>İşçi</th><th>Giriş</th><th>Çıkış</th><th class="s">Saat</th><th>Konum</th></tr></thead><tbody>${isciler.map(i => { const k = kayit[i.id] || {}; return `<tr><td>${kacis(i.ad)}</td><td>${k.gir ? saatYaz(k.gir) : '—'}</td><td>${k.cik ? saatYaz(k.cik) : '—'}</td><td class="s">${k.gir && k.cik ? ((k.cik - k.gir) / 36e5).toFixed(1).replace('.', ',') : ''}</td><td>${k.gir ? (k.girUzak || k.cikUzak ? 'Şantiye dışında' : 'Şantiyede') : ''}</td></tr>`; }).join('')}</tbody></table>
      <p style="margin-top:36px">Şantiye şefi · Ad Soyad / İmza:</p>`;
    Reklam.islem(); setTimeout(() => yazdir('Giris-cikis ' + gun), 80);
  }

  return {ekranAc};
}
