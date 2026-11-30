// SantiyeX — lazer metre ölçü defteri ve malzeme/tedarikçi fiyat karşılaştırma (29 Kasım 2026). Her şey telefonda saklanır.
// Lazer metre: Bluetooth lazer metre "klavye modunda" (HID) eşleştirilince ölçüm tuşu değeri doğrudan ölçü kutusuna yazar.

const sayi = s => { s = String(s || '').trim().toLowerCase().replace(/\s/g, ''); const mm = /mm$/.test(s), cm = /cm$/.test(s); s = s.replace(/[a-z]+$/, '').replace(',', '.'); const v = parseFloat(s); if (!isFinite(v)) return NaN; return mm ? v / 1000 : cm ? v / 100 : v; };
const fmt = (n, k = 3) => Number(n).toLocaleString('tr-TR', {minimumFractionDigits: 0, maximumFractionDigits: k});
const para = n => Number(n || 0).toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});

export function kur({ekran, toast, perde, kacis, depo, Paket, yazdir, kilit, geri, teklifeAktar}){
  const $ = s => ekran.querySelector(s);
  const yerli = () => window.EMNative && window.EMNative.call;

  /* ---------------- lazer metre ölçü defteri ---------------- */
  function lazer(){
    const D = depo.al('olcuDefteri', []) || [], sec = new Set();
    const ciz = () => {
      const S = D.filter((_, i) => sec.has(i)).map(r => r.m);
      const t = S.reduce((a, b) => a + b, 0);
      const sonuc = S.length === 1 ? `${fmt(S[0])} m` : S.length === 2 ? `Alan ${fmt(S[0] * S[1], 2)} m² · çevre ${fmt(2 * (S[0] + S[1]), 2)} m` : S.length === 3 ? `Hacim ${fmt(S[0] * S[1] * S[2], 2)} m³ · zemin ${fmt(S[0] * S[1], 2)} m² · duvar ${fmt(2 * (S[0] + S[1]) * S[2], 2)} m²` : S.length ? `Toplam uzunluk ${fmt(t, 2)} m` : '';
      ekran.innerHTML = `<button class="geri">‹ Geri</button>
        <div class="kart"><h2>📏 Lazer metre ölçü defteri</h2><p class="alt-baslik">Bluetooth lazer metreni telefonla <b>klavye modunda</b> eşleştir (Leica DISTO, Stabila ve çoğu Bluetooth lazer metre bunu destekler; cihazın kılavuzunda "klavye" ya da "HID" modu). Ölçü kutusuna dokun, lazer metrenin ölçüm tuşuna bas: değer kendiliğinden yazılır. Elle de yazabilirsin (m, cm, mm).</p><p class="not" style="background:#fff3df;border-radius:10px;padding:8px 10px;margin:6px 0 0">Ölçüm doğruluğu lazer metrenin kendisine bağlıdır (çoğu cihazda ±1,5–2 mm). Telefon kendi başına lazerle ölçmez; desteklenen: klavye (HID) modunda çalışan Bluetooth lazer metreler ve elle giriş.</p>
          <div style="display:flex;gap:8px"><input id="lD" inputmode="decimal" placeholder="Ölçü (ör. 3,456 m)" autocomplete="off" style="flex:1;font-size:20px"><button class="dugme" id="lE">Ekle</button></div>
          <input id="lA" placeholder="Bu ölçünün adı (ör. Salon boy)" style="margin-top:8px"></div>
        <div class="kart"><div style="display:flex;align-items:center;gap:8px"><h2 style="flex:1;margin:0">Ölçüler (${D.length})</h2>${D.length ? '<button class="dugme ikincil" id="lT" style="padding:6px 10px">Temizle</button>' : ''}</div>
          <p class="not" style="margin:6px 0">Hesap için seç: 2 ölçü → alan ve çevre, 3 ölçü → hacim, zemin ve duvar alanı, daha fazlası → toplam uzunluk.</p>
          ${D.map((r, i) => `<label style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--cizgi);margin:0"><input type="checkbox" data-s="${i}" ${sec.has(i) ? 'checked' : ''} style="width:22px;height:22px"><span style="flex:1" translate="no">${kacis(r.ad)}</span><b>${fmt(r.m)} m</b><button data-x="${i}" class="dugme ikincil" style="padding:4px 9px">✕</button></label>`).join('') || '<p class="not">Henüz ölçü yok.</p>'}
          ${sonuc ? `<div style="margin-top:10px;padding:10px 12px;background:#fff3df;border-radius:10px;font-weight:700">${sonuc}</div>` : ''}
          ${D.length ? '<div class="yanyana" style="flex-wrap:wrap"><button class="dugme ikincil" id="lY">🖨 Yazdır</button><button class="dugme ikincil" id="lK">📝 Teklife aktar</button></div>' : ''}</div>`;
      $('.geri').onclick = geri;
      const g = $('#lD'), ekle = () => { const v = sayi(g.value); if (!(v > 0)) return; D.push({ad: ($('#lA').value || '').trim() || 'Ölçü ' + (D.length + 1), m: Math.round(v * 1000) / 1000}); depo.koy('olcuDefteri', D.slice(-300)); ciz(); setTimeout(() => $('#lD').focus(), 30); };
      g.onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); ekle(); } };
      $('#lE').onclick = ekle;
      ekran.querySelectorAll('[data-s]').forEach(c => c.onchange = () => { c.checked ? sec.add(+c.dataset.s) : sec.delete(+c.dataset.s); ciz(); });
      ekran.querySelectorAll('[data-x]').forEach(b => b.onclick = e => { e.preventDefault(); D.splice(+b.dataset.x, 1); sec.clear(); depo.koy('olcuDefteri', D); ciz(); });
      const tm = $('#lT'); if (tm) tm.onclick = () => { D.length = 0; sec.clear(); depo.koy('olcuDefteri', D); ciz(); };
      const y = $('#lY'); if (y) y.onclick = () => { const b = document.getElementById('belge'); if (!b) return; b.innerHTML = `<h1 style="font-size:16pt">Ölçü defteri</h1><table><tr><th>#</th><th>Ad</th><th style="text-align:right">Ölçü (m)</th></tr>${D.map((r, i) => `<tr><td>${i + 1}</td><td>${kacis(r.ad)}</td><td style="text-align:right">${fmt(r.m)}</td></tr>`).join('')}</table>${sonuc ? `<p><b>${sonuc}</b></p>` : ''}<p style="font-size:9pt">SantiyeX · ${new Date().toLocaleDateString('tr-TR')}</p>`; setTimeout(() => yazdir('Olcu-defteri'), 60); };
      const k = $('#lK'); if (k) k.onclick = () => { const L = (sec.size ? D.filter((_, i) => sec.has(i)) : D); teklifeAktar(L.map(r => ({ad: r.ad, miktar: String(r.m), birim: 'm', fiyat: ''})), 'Lazer metre ölçülerinden'); };
      setTimeout(() => { const x = $('#lD'); if (x) x.focus(); }, 50);
    };
    ciz();
  }

  /* ---------------- malzeme talebi, tedarikçiler ve fiyat karşılaştırma ---------------- */
  let mSek = 'liste';
  const L = () => depo.al('malzemeTalep', []) || [], T = () => depo.al('tedarikci', []) || [], F = () => depo.al('tedarikFiyat', {}) || {};
  function listeMetni(){ return 'Merhaba, aşağıdaki malzemeler için fiyat rica ederim:\n' + L().map((r, i) => `${i + 1}) ${r.ad} — ${fmt(r.miktar, 2)} ${r.birim}`).join('\n') + '\nTeşekkürler. (SantiyeX)'; }
  function market(){
    const Ls = L(), Ts = T(), Fs = F();
    const sek = [['liste', `Talep listesi (${Ls.length})`], ['tedarik', `Tedarikçiler (${Ts.length})`], ['karsi', 'Fiyat karşılaştır']];
    let govde = '';
    if (mSek === 'liste') govde = `<div class="kart"><div style="display:flex;gap:6px"><input id="mA" placeholder="Malzeme (ör. NYM 3x2,5 kablo)" style="flex:2"><input id="mM" inputmode="decimal" placeholder="Miktar" style="flex:1"><select id="mB" style="flex:1"><option>m</option><option>adet</option><option>kg</option><option>top</option><option>paket</option><option>m²</option><option>m³</option></select></div>
        <div class="yanyana" style="flex-wrap:wrap"><button class="dugme" id="mE">+ Ekle</button><button class="dugme ikincil" id="mP">📖 Birim fiyat listesinden seç</button></div></div>
      <div class="kart">${Ls.map((r, i) => `<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--cizgi)"><span style="flex:1" translate="no">${kacis(r.ad)}</span><b>${fmt(r.miktar, 2)} ${kacis(r.birim)}</b><button class="dugme ikincil" data-x="${i}" style="padding:4px 9px">✕</button></div>`).join('') || '<p class="not">Liste boş. Malzeme ekle; sonra tedarikçilere tek dokunuşla fiyat sor.</p>'}
        ${Ls.length ? '<div class="yanyana" style="flex-wrap:wrap"><button class="dugme" id="mS">📨 Tedarikçilere fiyat sor</button><button class="dugme ikincil" id="mY">🖨 Yazdır / PDF</button><button class="dugme ikincil" id="mT">Temizle</button></div>' : ''}</div>`;
    else if (mSek === 'tedarik') govde = `<div class="kart"><input id="tA" placeholder="Firma adı"><div class="satir"><div><input id="tT" type="tel" placeholder="Telefon (WhatsApp)"></div><div><input id="tI" placeholder="İl / ilçe"></div></div><input id="tN" placeholder="Not (ör. kablo, pano, aydınlatma)"><div class="yanyana"><button class="dugme" id="tE">+ Tedarikçi ekle</button></div></div>
      <div class="kart">${Ts.map((t, i) => `<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--cizgi)"><div style="flex:1"><b translate="no">${kacis(t.ad)}</b><div class="not" style="margin:0">${[t.tel, t.il, t.not].filter(Boolean).map(kacis).join(' · ')}</div></div><button class="dugme ikincil" data-w="${i}" style="padding:5px 10px">WhatsApp</button><button class="dugme ikincil" data-x="${i}" style="padding:4px 9px">✕</button></div>`).join('') || '<p class="not">Çalıştığın tedarikçileri ekle: elektrik malzemecisi, kablo bayii, aydınlatma, pano imalatçısı…</p>'}</div>`;
    else {
      const top = Ts.map(t => Ls.reduce((a, r, i) => a + (+(Fs[t.ad] || {})[i] || 0) * r.miktar, 0));
      govde = !Paket.aktif ? `<div class="kart"><p>Tedarikçilerden gelen fiyatları yan yana karşılaştırma, en ucuzu seçme ve teklife aktarma VIP Paket'te.</p><button class="dugme" id="mK">Aç</button></div>`
        : !Ls.length || !Ts.length ? '<div class="kart"><p class="not">Önce talep listesine malzeme ve tedarikçi ekle; gelen fiyatları burada gir.</p></div>'
        : `<div class="kart"><p class="not" style="margin-top:0">Tedarikçiden gelen birim fiyatları gir (KDV hariç). En ucuz fiyat yeşil.</p><div class="tablo-kap"><table style="border-collapse:collapse;font-size:13px;min-width:100%"><tr><th style="text-align:left;padding:6px 4px">Malzeme</th>${Ts.map(t => `<th style="padding:6px 4px;min-width:90px" translate="no">${kacis(t.ad)}</th>`).join('')}</tr>
          ${Ls.map((r, i) => { const fs = Ts.map(t => +(Fs[t.ad] || {})[i] || 0), min = Math.min(...fs.filter(v => v > 0)); return `<tr style="border-top:1px solid var(--cizgi)"><td style="padding:6px 4px" translate="no">${kacis(r.ad)}<div class="not" style="margin:0">${fmt(r.miktar, 2)} ${kacis(r.birim)}</div></td>${Ts.map((t, j) => `<td style="padding:4px"><input data-f="${j}:${i}" inputmode="decimal" value="${fs[j] || ''}" style="padding:6px;${fs[j] && fs[j] === min ? 'background:#e9f7ef;border-color:#1f8a4c' : ''}"></td>`).join('')}</tr>`; }).join('')}
          <tr style="border-top:2px solid var(--cizgi);font-weight:700"><td style="padding:6px 4px">Toplam</td>${top.map(v => `<td style="padding:6px 4px;text-align:right">${v ? para(v) : '—'}</td>`).join('')}</tr></table></div>
          <div class="satir" style="margin-top:10px"><div><label>Kâr ve işçilik payı %</label><input id="mKr" inputmode="decimal" value="${depo.al('tedarikKar', 25)}"></div><div style="align-self:end"><button class="dugme tam" id="mTk">📝 En ucuzlarla teklife aktar</button></div></div></div>`;
    }
    ekran.innerHTML = `<button class="geri">‹ Geri</button><div class="kart"><h2>🛒 Malzeme ve tedarikçi</h2><p class="alt-baslik">Malzeme listeni hazırla, tedarikçilerine WhatsApp'tan tek dokunuşla fiyat sor, gelen fiyatları karşılaştır, en ucuzlarla teklif hazırla.</p>
      <div class="secenekler" style="grid-template-columns:1fr 1fr 1fr;margin-top:0">${sek.map(([k, a]) => `<button data-sk="${k}" class="${mSek === k ? 'on' : ''}">${a}</button>`).join('')}</div></div>${govde}`;
    $('.geri').onclick = geri;
    ekran.querySelectorAll('[data-sk]').forEach(b => b.onclick = () => { mSek = b.dataset.sk; market(); });
    const kaydetL = v => { depo.koy('malzemeTalep', v.slice(0, 300)); market(); };
    if (mSek === 'liste'){
      $('#mE').onclick = () => { const ad = $('#mA').value.trim(), m = sayi($('#mM').value) || 1; if (!ad) return toast('Malzeme adını yaz'); kaydetL([...Ls, {ad, miktar: m, birim: $('#mB').value}]); };
      $('#mP').onclick = async () => { const bf = await import('./bf.mjs'); if (!document.getElementById('bfStil')){ const st = document.createElement('style'); st.id = 'bfStil'; st.textContent = bf.STIL; document.head.appendChild(st); }
        bf.pencere(x => kaydetL([...L(), {ad: x.ad.replace(/\s+/g, ' ').slice(0, 120), miktar: 1, birim: bf.birimCevir(x.birim), poz: x.poz}])); };
      ekran.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const v = L(); v.splice(+b.dataset.x, 1); kaydetL(v); });
      const t = $('#mT'); if (t) t.onclick = () => { depo.koy('tedarikFiyat', {}); kaydetL([]); };
      const y = $('#mY'); if (y) y.onclick = () => { const b = document.getElementById('belge'); if (!b) return; const firma = depo.al('firma', {}) || {};
        b.innerHTML = `<h1 style="font-size:16pt">Malzeme talep listesi</h1><p>${kacis(firma.ad || '')} · ${new Date().toLocaleDateString('tr-TR')}</p><table><tr><th>#</th><th>Malzeme</th><th style="text-align:right">Miktar</th><th>Birim</th><th>Birim fiyat</th></tr>${L().map((r, i) => `<tr><td>${i + 1}</td><td>${kacis(r.ad)}</td><td style="text-align:right">${fmt(r.miktar, 2)}</td><td>${kacis(r.birim)}</td><td></td></tr>`).join('')}</table>`; setTimeout(() => yazdir('Malzeme-talep-listesi'), 60); };
      const s = $('#mS'); if (s) s.onclick = () => { const Ts2 = T(); if (!Ts2.length){ mSek = 'tedarik'; toast('Önce tedarikçi ekle'); return market(); }
        perde(`<h2>Fiyat sor</h2><p class="alt-baslik">Listeyi WhatsApp'tan göndermek istediğin tedarikçiye dokun.</p>${Ts2.map((t, i) => `<button class="secim" data-g="${i}" style="width:100%;flex-direction:row;align-items:center;margin-bottom:6px"><b style="flex:1" translate="no">${kacis(t.ad)}</b><span>${kacis(t.tel || '')}</span></button>`).join('')}<div class="yanyana"><button class="dugme ikincil tam" id="gP">Başka uygulamayla paylaş</button></div>`, (p, kapat) => {
          p.querySelectorAll('[data-g]').forEach(b => b.onclick = () => whatsapp(T()[+b.dataset.g].tel, listeMetni()));
          p.querySelector('#gP').onclick = () => paylas(listeMetni()); }); };
    } else if (mSek === 'tedarik'){
      $('#tE').onclick = () => { const ad = $('#tA').value.trim(); if (!ad) return toast('Firma adını yaz'); depo.koy('tedarikci', [...Ts, {ad, tel: $('#tT').value.trim(), il: $('#tI').value.trim(), not: $('#tN').value.trim()}].slice(0, 100)); market(); };
      ekran.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const v = T(); v.splice(+b.dataset.x, 1); depo.koy('tedarikci', v); market(); });
      ekran.querySelectorAll('[data-w]').forEach(b => b.onclick = () => whatsapp(T()[+b.dataset.w].tel, L().length ? listeMetni() : 'Merhaba'));
    } else {
      const k = $('#mK'); if (k) k.onclick = () => kilit('Tedarikçi fiyat karşılaştırma');
      ekran.querySelectorAll('[data-f]').forEach(i => i.onchange = () => { const [j, r] = i.dataset.f.split(':').map(Number), f = F(), ad = T()[j].ad; f[ad] = f[ad] || {}; f[ad][r] = sayi(i.value) || 0; depo.koy('tedarikFiyat', f); market(); });
      const tk = $('#mTk'); if (tk) tk.onclick = () => { const kar = sayi($('#mKr').value) || 0; depo.koy('tedarikKar', kar); const f = F();
        const kalem = L().map((r, i) => { const fs = T().map(t => +(f[t.ad] || {})[i] || 0).filter(v => v > 0); const min = fs.length ? Math.min(...fs) : 0; return {ad: r.ad, miktar: String(r.miktar), birim: r.birim, fiyat: min ? String(Math.round(min * (1 + kar / 100) * 100) / 100) : ''}; });
        teklifeAktar(kalem, 'Tedarikçi fiyatlarının en ucuzlarından, %' + fmt(kar, 1) + ' kâr ve işçilik payıyla'); };
    }
  }
  function whatsapp(tel, metin){
    const t = String(tel || '').replace(/\D/g, '').replace(/^0/, '90').replace(/^(5\d{9})$/, '90$1');
    const url = 'https://wa.me/' + t + '?text=' + encodeURIComponent(metin);
    if (yerli()) window.EMNative.call({action: 'open', url}).catch(() => window.open(url, '_blank')); else window.open(url, '_blank');
  }
  async function paylas(metin){ try { if (navigator.share) await navigator.share({text: metin}); else { await navigator.clipboard.writeText(metin); toast('Liste kopyalandı'); } } catch(e){} }
  return {lazer, market};
}
