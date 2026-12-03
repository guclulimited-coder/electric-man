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
export function gunHesap(saat, mola = 1){
  const net = saat > 5 ? saat - mola : saat;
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
    // Gece vardiyası: dün başlayıp henüz çıkışı yapılmamış vardiyalar bugün de görünür ve kapatılabilir (20 saate kadar).
    const dun = gunAnahtari(Date.now() - 864e5), dunK = depo.al('giris-' + dun, {});
    for (const i of isciler){ const d = dunK[i.id]; if (d && d.gir && !d.cik && Date.now() - d.gir < 20 * 36e5 && !(kayit[i.id] || {}).gir) kayit[i.id] = {...d, _gun: dun}; }
    const sureYaz = k => (((k.toplam || 0) + (k.cik && k.gir ? k.cik - k.gir : 0)) / 36e5).toFixed(1).replace('.', ',');
    const mola = depo.al('konumMola', 1);
    ekran.innerHTML = `<button class="geri">‹ Puantaj</button><div class="kart"><h2>Konumla giriş-çıkış</h2><p class="alt-baslik">${new Date().toLocaleDateString('tr-TR', {weekday: 'long', day: 'numeric', month: 'long'})}. Çıkışta çalışılan saat puantaja işlenir.</p>
      ${S ? `<div class="not" style="margin:0 0 8px">📍 Şantiye konumu kayıtlı${S.ad ? ' · ' + kacis(S.ad) : ''} · ${S.yaricap} m çember</div>` : '<div class="kotu" style="margin:0 0 8px">Önce şantiye konumunu kaydet.</div>'}
      <div class="yanyana" style="margin-top:0"><button class="dugme ${S ? 'ikincil' : ''}" id="kSan">📍 ${S ? 'Şantiye konumunu değiştir' : 'Şantiye konumunu buraya kaydet'}</button></div></div>
      <div class="kart">${isciler.length ? isciler.map(i => { const k = kayit[i.id] || {}; return `<div style="display:flex;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--cizgi)">
        <span style="flex:1;min-width:0"><b translate="no">${kacis(i.ad)}</b><div class="not" style="margin:2px 0 0">${k.gir ? `${k._gun ? 'Dün ' : ''}Giriş ${saatYaz(k.gir)}${k.girUzak ? ` <span class="kotu">(${mYaz(k.girUzak)} uzakta)</span>` : ''}` : 'Gelmedi'}${k.cik ? ` · Çıkış ${saatYaz(k.cik)}${k.cikUzak ? ` <span class="kotu">(${mYaz(k.cikUzak)} uzakta)</span>` : ''} · ${sureYaz(k)} saat` : ''}</div></span>
        ${!k.gir ? `<button class="dugme" data-gir="${i.id}" style="padding:8px 12px">Giriş</button>` : !k.cik ? `<button class="dugme ikincil" data-cik="${i.id}" style="padding:8px 12px">Çıkış</button>` : `<button class="dugme ikincil" data-gir="${i.id}" style="padding:8px 12px" title="Aynı gün yeniden giriş">↻ Giriş</button>`}</div>`; }).join('') : '<div class="bos">Önce puantajdan işçi ekle.</div>'}
      ${isciler.length ? `<div class="yanyana"><button class="dugme ikincil" id="kHepGir">Hepsine giriş</button><button class="dugme ikincil" id="kHepCik">Hepsine çıkış</button><button class="dugme ikincil" id="kYaz">🖨 Liste</button></div>` : ''}
      <label>Öğle arası (5 saati geçen günlerde düşülür)</label><select id="kMola">${[[0, 'Düşme'], [.5, '30 dakika'], [1, '1 saat'], [1.5, '1,5 saat']].map(([v, a]) => `<option value="${v}" ${v === mola ? 'selected' : ''}>${a}</option>`).join('')}</select>
      <p class="not">Konum yalnız bu telefonda saklanır. Şantiye çemberi dışındaki kayıtlar kırmızı görünür.</p></div>`;
    ekran.querySelector('.geri').onclick = geri;
    ekran.querySelector('#kSan').onclick = santiyeKaydet;
    ekran.querySelector('#kMola').onchange = e => { depo.koy('konumMola', +e.target.value); toast('Öğle arası ayarı kaydedildi'); };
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
      const t = Date.now(), bugun = gunAnahtari(t), dun = gunAnahtari(t - 864e5), isciler = depo.al('isciler', []), mola = depo.al('konumMola', 1);
      const gunler = {[bugun]: depo.al('giris-' + bugun, {}), [dun]: depo.al('giris-' + dun, {})}, elle = [];
      for (const id of idler){
        if (yon === 'gir'){ const r = gunler[bugun][id] = gunler[bugun][id] || {};
          if (r.gir && r.cik){ r.toplam = (r.toplam || 0) + (r.cik - r.gir); delete r.cik; delete r.cikK; delete r.cikUzak; } // aynı gün ikinci giriş: önceki süre saklanır
          r.gir = t; r.girK = k; r.girUzak = Math.round(uzak); continue; }
        // çıkış: vardiya bugün başladıysa bugüne, dün başlayıp açık kaldıysa (gece vardiyası) başladığı güne yazılır
        const g = gunler[bugun][id] && gunler[bugun][id].gir && !gunler[bugun][id].cik ? bugun : gunler[dun][id] && gunler[dun][id].gir && !gunler[dun][id].cik && t - gunler[dun][id].gir < 20 * 36e5 ? dun : null;
        if (!g) continue; const r = gunler[g][id];
        r.cik = t; r.cikK = k; r.cikUzak = Math.round(uzak);
        const h = gunHesap(((r.toplam || 0) + (t - r.gir)) / 36e5, mola), ay = g.slice(0, 7), gunNo = +g.slice(8), pk = 'puantaj-' + ay, pt = depo.al(pk, {});
        const eski = (pt[id] || {})[gunNo];
        if (eski && !eski.k && (eski.d !== h.d || (eski.m || 0) !== h.m)){ elle.push({id, pk, gunNo, h, eski, ad: (isciler.find(x => x.id === id) || {}).ad || ''}); continue; } // elle girilmiş puantaj sormadan değiştirilmez
        pt[id] = pt[id] || {}; pt[id][gunNo] = {d: h.d, m: h.m, k: 1}; depo.koy(pk, pt);
      }
      depo.koy('giris-' + bugun, gunler[bugun]); depo.koy('giris-' + dun, gunler[dun]); Reklam.islem();
      toast(`${idler.length} kişi: ${yon === 'gir' ? 'giriş' : 'çıkış'} ${saatYaz(t)}${uzak ? ' (şantiye dışında)' : ''}`); ekranAc();
      if (elle.length) perde(`<h2>Puantajda elle girilmiş kayıt var</h2><p class="alt-baslik">Şu kişilerin o günü puantajda elle işaretlenmiş. Konumdan hesaplanan değerle değiştirilsin mi?</p>${elle.map(e => `<div class="not" style="margin:0 0 4px"><b translate="no">${kacis(e.ad)}</b>: puantajda ${e.eski.d}${e.eski.m ? ' +' + e.eski.m : ''} → hesaplanan ${e.h.d}${e.h.m ? ' +' + e.h.m : ''}</div>`).join('')}
        <div class="yanyana"><button class="dugme" id="eD">Değiştir</button><button class="dugme ikincil" id="eB">Elle girileni koru</button></div>`, (p, kapat) => { p.querySelector('#eB').onclick = kapat;
        p.querySelector('#eD').onclick = () => { for (const e of elle){ const pt = depo.al(e.pk, {}); pt[e.id] = pt[e.id] || {}; pt[e.id][e.gunNo] = {d: e.h.d, m: e.h.m, k: 1}; depo.koy(e.pk, pt); } kapat(); toast('Puantaj güncellendi'); }; });
    };
    if (uzak > 0) return perde(`<h2>Şantiye dışındasın</h2><p class="alt-baslik">Şantiye çemberine ${mYaz(uzak)} uzaktasın. Yine de kaydedilsin mi? Kayıt kırmızı işaretlenir.</p>
      <div class="yanyana"><button class="dugme" id="uE">Yine de kaydet</button><button class="dugme ikincil" id="uV">Vazgeç</button></div>`, (p, kapat) => { p.querySelector('#uV').onclick = kapat; p.querySelector('#uE').onclick = () => { kapat(); yaz(); }; });
    yaz();
  }

  function liste(isciler, kayit, gun){
    const f = depo.al('firma', {}), S = depo.al('konumSantiye', {}) || {};
    document.getElementById('belge').innerHTML = `<div class="bas"><div>${f.logo ? `<img src="${f.logo}" alt="">` : ''}<h2 style="margin:6px 0 0">${kacis(f.ad || '')}</h2></div><div style="text-align:right"><h1 style="margin:0;font-size:18pt">Giriş-çıkış listesi</h1><div>${kacis(S.ad || '')}</div><div>${new Date(gun).toLocaleDateString('tr-TR')}</div></div></div>
      <table translate="no"><thead><tr><th>İşçi</th><th>Giriş</th><th>Çıkış</th><th class="s">Saat</th><th>Konum</th></tr></thead><tbody>${isciler.map(i => { const k = kayit[i.id] || {}; return `<tr><td>${kacis(i.ad)}</td><td>${k.gir ? saatYaz(k.gir) : '—'}</td><td>${k.cik ? saatYaz(k.cik) : '—'}</td><td class="s">${k.gir && k.cik ? (((k.toplam || 0) + k.cik - k.gir) / 36e5).toFixed(1).replace('.', ',') : ''}</td><td>${k.gir ? (k.girUzak || k.cikUzak ? 'Şantiye dışında' : 'Şantiyede') : ''}</td></tr>`; }).join('')}</tbody></table>
      <p style="margin-top:36px">Şantiye şefi · Ad Soyad / İmza:</p>`;
    Reklam.islem(); setTimeout(() => yazdir('Giris-cikis ' + gun), 80);
  }

  return {ekranAc};
}
