// SantiyeX — yönetim paneli (30 Kasım 2026). Yalnız yönetici olarak eklenmiş hesapta görünür (sunucu doğrular).
// Kullanıcılar, paketler, yapay zekâ kullanımı ve maliyeti, hata kayıtları, hatalı cevap bildirimleri, sınırlar ve model seçimi.
export function kur({ekran, toast, kacis, api, geri}){
  const tl = x => (Math.round((+x || 0) * 100) / 100).toLocaleString('tr-TR', {minimumFractionDigits: 2}) + ' ₺';
  const zaman = t => new Date(t).toLocaleString('tr-TR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
  async function yoneticiMi(){ try { return (await api('/yonetim/ben')).yonetici; } catch(e){ return false; } }
  async function ac(){
    ekran.innerHTML = '<button class="geri">‹ Geri</button><div class="kart"><h2>Yönetim paneli</h2><p class="not">Yükleniyor…</p></div>';
    ekran.querySelector('.geri').onclick = geri;
    let v; try { v = await api('/yonetim/ozet'); } catch(e){ ekran.querySelector('.not').textContent = e.message || 'Yetki yok'; return; }
    const A = v.ayar || {}, tablo = (bas, sat) => `<div style="overflow:auto"><table class="pt" style="font-size:12px;width:100%"><thead><tr>${bas.map(b => `<th style="text-align:left">${b}</th>`).join('')}</tr></thead><tbody>${sat.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${bas.length}" class="not">Kayıt yok</td></tr>`}</tbody></table></div>`;
    ekran.innerHTML = `<button class="geri">‹ Geri</button>
      <div class="kart"><h2>Yönetim paneli</h2><div class="satir" style="text-align:center">
        <div><b style="font-size:20px">${v.kullanici}</b><div class="not">hesap</div></div><div><b style="font-size:20px">${v.aktif_gun}</b><div class="not">son 24 saat aktif</div></div><div><b style="font-size:20px">${v.aktif_30}</b><div class="not">son 30 gün</div></div></div>
        <p class="not" style="margin:8px 0 0">Mühendisi kullananlar (30 gün): ${(v.paketler || []).map(p => `${kacis(p.paket)} ${p.kisi}`).join(' · ') || '—'} · Şikâyet (30 gün): ${v.sikayet}</p></div>
      <div class="kart"><h2>Canlı takip</h2><div id="izL"><p class="not">Yükleniyor…</p></div><div class="yanyana"><button class="dugme ikincil" id="izY">Yenile</button></div></div>
      <div class="kart"><h2>Yapay zekâ</h2>
        <p>Bugün: <b>${v.yz_bugun.soru || 0}</b> soru · ${tl(v.yz_bugun.tl)} · hata ${v.yz_bugun.hata || 0}<br>Bu ay: <b>${v.yz_ay.soru || 0}</b> soru · <b>${tl(v.yz_ay.tl)}</b> · ${v.yz_ay.kisi || 0} kişi</p>
        <p class="not">Gelişmiş model anahtarı: ${v.anahtar_var ? '<b style="color:var(--iyi)">var</b>' : '<b style="color:var(--kotu)">yok</b> (VIP de temel modelle cevaplanıyor)'}</p>
        ${tablo(['Model', 'Soru', 'Maliyet', 'Ort. süre'], (v.modeller || []).map(m => [kacis(m.model || '—'), m.soru, tl(m.tl), Math.round((m.ms || 0) / 100) / 10 + ' sn']))}
        <h3 style="margin:12px 0 4px">Konular</h3>${tablo(['Konu', 'Soru'], (v.konular || []).map(k => [kacis(k.konu || 'genel'), k.soru]))}
        <h3 style="margin:12px 0 4px">En çok maliyet (bu ay)</h3>${tablo(['Kullanıcı', 'Paket', 'Soru', 'Maliyet'], (v.en_cok || []).map(k => [kacis(String(k.kim).slice(0, 14)), kacis(k.paket), k.soru, tl(k.tl)]))}
        <h3 style="margin:12px 0 4px">İkinci kontrol</h3>${tablo(['Sonuç', 'Adet'], (v.kontrol || []).map(k => [kacis(String(k.kontrol).slice(0, 40)), k.n]))}</div>
      <div class="kart"><h2>Promosyon kodları</h2><p class="alt-baslik">Kod giren kişiye seçtiğin gün kadar VIP açılır. Aynı kişi bir kodu bir kez kullanabilir.</p><div id="prL"><p class="not">Yükleniyor…</p></div>
        <div class="satir"><div><label>Kod (boş bırakırsan üretilir)</label><input id="prY" placeholder="Ör. USTA2027" style="text-transform:uppercase"></div><div><label>VIP gün</label><input id="prG" type="number" value="30"></div></div>
        <div class="satir"><div><label>Kaç kişi kullanabilir</label><input id="prS" type="number" value="10"></div><div><label>Son geçerlilik (isteğe bağlı)</label><input id="prB" type="date"></div></div>
        <label>Not</label><input id="prN" placeholder="Ör. ustalara dağıtılan kod">
        <div class="yanyana"><button class="dugme" id="prE">Kod oluştur</button></div></div>
      <div class="kart"><h2>Sınırlar ve modeller</h2>
        <div class="satir"><div><label>Ücretsiz günlük soru</label><input id="yU" type="number" value="${A.ucretsiz_gun}"></div><div><label>VIP aylık gelişmiş soru</label><input id="yV" type="number" value="${A.vip_gelismis_ay}"></div></div>
        <div class="satir"><div><label>VIP günlük üst sınır (0 = yok)</label><input id="yG" type="number" value="${A.vip_gun_ust}"></div><div><label>Dolar kuru (maliyet)</label><input id="yK" type="number" step="any" value="${A.kur_usd}"></div></div>
        <label>Temel model (ücretsiz ve VIP aşımı)</label><input id="yT" value="${kacis(A.temel_model)}">
        <label>Gelişmiş model (VIP)</label><input id="yM" value="${kacis(A.gelismis_model)}" list="yML"><datalist id="yML"><option value="claude-haiku-5-5"><option value="claude-sonnet-5-5"><option value="claude-opus-5-5"></datalist>
        <label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="yC" style="width:auto" ${+A.kontrol ? 'checked' : ''}> Elektrik ve güvenlik cevaplarında ikinci kontrol</label>
        <div class="yanyana"><button class="dugme" id="yKay">Kaydet</button></div></div>
      <div class="kart"><h2>Hatalı cevap bildirimleri</h2>${(v.bildirimler || []).map(b => `<div style="border-top:1px solid var(--cizgi);padding:8px 0"><div class="not" style="margin:0">${zaman(b.zaman)} · <b>${kacis(b.durum)}</b></div>
          <div style="font-size:13px"><b>Soru:</b> ${kacis(b.soru)}</div><div style="font-size:13px"><b>Neden:</b> ${kacis(b.neden || '—')}</div>
          <details><summary class="not">Cevap</summary><div style="font-size:12px;white-space:pre-wrap">${kacis(b.cevap)}</div></details>
          <div class="yanyana"><button class="dugme ikincil" data-bd="${b.id}:incelendi" style="padding:4px 10px">İncelendi</button><button class="dugme ikincil" data-bd="${b.id}:duzeltildi" style="padding:4px 10px">Düzeltildi</button></div></div>`).join('') || '<p class="not">Bildirim yok.</p>'}</div>
      <div class="kart"><h2>Son hatalar</h2>${tablo(['Zaman', 'Model', 'Hata'], (v.hatalar || []).map(h => [zaman(h.zaman), kacis(h.model || ''), kacis(String(h.hata).slice(0, 120))]))}</div>`;
    ekran.querySelector('.geri').onclick = geri;
    ekran.querySelector('#yKay').onclick = async () => {
      try { await api('/yonetim/ayar', {yontem: 'POST', govde: {ucretsiz_gun: +ekran.querySelector('#yU').value, vip_gelismis_ay: +ekran.querySelector('#yV').value, vip_gun_ust: +ekran.querySelector('#yG').value, kur_usd: +ekran.querySelector('#yK').value,
        temel_model: ekran.querySelector('#yT').value.trim(), gelismis_model: ekran.querySelector('#yM').value.trim(), kontrol: ekran.querySelector('#yC').checked ? 1 : 0}}); toast('Kaydedildi; hemen geçerli'); ac(); } catch(e){ toast(e.message); } };
    const izCiz = async () => { const L = ekran.querySelector('#izL');
      try { const r = await api('/yonetim/izle?saat=24'), a = r.aktif || {};
        L.innerHTML = `<div class="satir" style="text-align:center"><div><b style="font-size:20px">${a.dk5 || 0}</b><div class="not">şu an açık</div></div><div><b style="font-size:20px">${a.saat1 || 0}</b><div class="not">son 1 saat</div></div><div><b style="font-size:20px">${a.gun1 || 0}</b><div class="not">son 24 saat</div></div><div><b style="font-size:20px">${a.gun30 || 0}</b><div class="not">30 gün</div></div></div>
          <h3 style="margin:12px 0 4px">Platform ve sürüm (30 gün)</h3>${tablo(['Platform', 'Sürüm', 'Kişi', 'Şu an'], (r.platform || []).map(p => [kacis(p.platform || '?'), kacis(p.surum || '—'), p.kisi, p.simdi]))}
          <h3 style="margin:12px 0 4px">Şu an açık olanlar</h3>${tablo(['Cihaz', 'Platform', 'Ekran', 'Paket', 'Son'], (r.acik || []).map(o => [kacis(o.cihaz), kacis([o.platform, o.surum].filter(Boolean).join(' ')), kacis(o.ekran || '—'), kacis(o.paket || ''), zaman(o.son)]))}
          <h3 style="margin:12px 0 4px">Çökmeler (24 saat)</h3>${(r.cokmeler || []).map(c => `<details style="border-top:1px solid var(--cizgi);padding:6px 0"><summary style="font-size:13px">${zaman(c.zaman)} · ${kacis(c.platform)} ${kacis(c.surum || '')} · ${kacis(c.ekran || '')} — <b>${kacis(String(c.mesaj).slice(0, 120))}</b></summary><div style="font-size:11px;white-space:pre-wrap" translate="no">${kacis(c.yigin || '')}</div></details>`).join('') || '<p class="not">Çökme yok.</p>'}
          <h3 style="margin:12px 0 4px">Hatalar (24 saat, benzerleri birleşik)</h3>${tablo(['Tür', 'Platform', 'Hata', 'Adet', 'Cihaz', 'Son'], (r.hata_gruplari || []).map(h => [kacis(h.tur), kacis([h.platform, h.surum].filter(Boolean).join(' ')), `<span translate="no">${kacis(String(h.mesaj).slice(0, 160))}</span>`, h.adet, h.cihaz, zaman(h.son)]))}`;
      } catch(e){ L.innerHTML = `<p class="not">${kacis(e.message)}</p>`; } };
    izCiz(); ekran.querySelector('#izY').onclick = izCiz;
    const prCiz = async () => { const L = ekran.querySelector('#prL');
      try { const p = await api('/yonetim/promosyon');
        L.innerHTML = tablo(['Kod', 'Gün', 'Kullanılan', 'Durum', 'Not', ''], p.liste.map(x => [`<b translate="no">${kacis(x.kod)}</b>`, x.gun, `${x.kullanilan} / ${x.sinir}`, x.aktif && !(x.son && x.son < Date.now()) ? (x.kullanilan >= x.sinir ? 'doldu' : '<span style="color:var(--iyi)">açık</span>') : 'kapalı', kacis(x.aciklama || ''),
          `<a href="#" data-pk="${kacis(x.kod)}">Kopyala</a> · <a href="#" data-pa="${kacis(x.kod)}:${x.aktif ? 0 : 1}">${x.aktif ? 'Kapat' : 'Aç'}</a>`])) + `<p class="not">Arkadaşlık sayısı: ${p.arkadaslik}</p>`;
        L.querySelectorAll('[data-pk]').forEach(a => a.onclick = async e => { e.preventDefault(); try { await navigator.clipboard.writeText(a.dataset.pk); toast('Kopyalandı'); } catch(er){ toast(a.dataset.pk); } });
        L.querySelectorAll('[data-pa]').forEach(a => a.onclick = async e => { e.preventDefault(); const [kod, ak] = a.dataset.pa.split(':'); try { await api('/yonetim/promosyon/' + kod, {yontem: 'POST', govde: {aktif: +ak}}); prCiz(); } catch(er){ toast(er.message); } });
      } catch(e){ L.innerHTML = `<p class="not">${kacis(e.message)}</p>`; } };
    prCiz();
    ekran.querySelector('#prE').onclick = async () => {
      try { const r = await api('/yonetim/promosyon', {yontem: 'POST', govde: {kod: ekran.querySelector('#prY').value, gun: +ekran.querySelector('#prG').value, sinir: +ekran.querySelector('#prS').value, son: ekran.querySelector('#prB').value, aciklama: ekran.querySelector('#prN').value}});
        toast('Kod oluşturuldu: ' + r.kod); ekran.querySelector('#prY').value = ''; prCiz(); } catch(e){ toast(e.message); } };
    ekran.querySelectorAll('[data-bd]').forEach(b => b.onclick = async () => { const [id, d] = b.dataset.bd.split(':'); try { await api('/yonetim/bildirim/' + id, {yontem: 'POST', govde: {durum: d}}); ac(); } catch(e){ toast(e.message); } });
  }
  return {ac, yoneticiMi};
}
