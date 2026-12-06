// SantiyeX — Finans (29 Kasım 2026): KDV ve tevkifat, maaş (brütten nete), hakediş, cari hesap, çek ve senet, şantiye kâr-zarar, sözleşme şablonları.
// Oranlar 2026 içindir; mevzuat değişirse güncellenmelidir. Muhasebe ve hukuk danışmanlığı yerine geçmez.
import {santiyeListesi} from './santiye.mjs';
import * as PARA from './para.mjs';

const VT = {
  db: null,
  ac(){ return this.db || (this.db = new Promise((ok, no) => { const r = indexedDB.open('santiyex-finans', 1);
    r.onupgradeneeded = () => { const d = r.result; for (const n of ['cari', 'cek', 'sozlesme']) d.createObjectStore(n, {keyPath: 'id'}); const h = d.createObjectStore('hareket', {keyPath: 'id'}); h.createIndex('cid', 'cid'); const g = d.createObjectStore('gg', {keyPath: 'id'}); g.createIndex('sid', 'sid'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); },
  async is(depo, kip, f){ const d = await this.ac(); return new Promise((ok, no) => { const t = d.transaction(depo, kip), r = f(t.objectStore(depo)); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); }); },
  hepsi(d){ return this.is(d, 'readonly', s => s.getAll()); },
  koy(d, x){ return this.is(d, 'readwrite', s => s.put(x)); },
  sil(d, id){ return this.is(d, 'readwrite', s => s.delete(id)); },
  indeks(d, i, k){ return this.is(d, 'readonly', s => s.index(i).getAll(k)); }
};
const yeniId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const bugun = () => new Date().toISOString().slice(0, 10);
const tarihYaz = t => t ? new Date(t).toLocaleDateString('tr-TR', {day: '2-digit', month: '2-digit', year: 'numeric'}) : '';
const tl = x => PARA.yaz(x);
const sayiAl = x => parseFloat(String(x ?? '').replace(/\./g, '').replace(',', '.')) || 0;
const sayiAlNokta = x => parseFloat(String(x ?? '').replace(',', '.')) || 0;

/* ---------- 2026 bordro değerleri ---------- */
export const BORDRO = {asgariBrut: 33030, asgariMatrah: 28075.5, sgk: .14, issizlik: .01, isverenSgk: .2175, isverenIndirimli: .1975, isverenIssizlik: .02, tavan: 297270, damga: .00759,
  dilim: [[190000, .15], [400000, .20], [1500000, .27], [5300000, .35], [Infinity, .40]]};
const gv = m => { let v = 0, alt = 0; for (const [ust, o] of BORDRO.dilim){ if (m > alt) v += (Math.min(m, ust) - alt) * o; alt = ust; } return v; };
export function brutNet(brut, ay = 1, tesvik = true){
  const B = BORDRO, prim = Math.min(brut, B.tavan), sgk = prim * B.sgk, iss = prim * B.issizlik, matrah = brut - sgk - iss;
  const oncekiMatrah = matrah * (ay - 1), vergi = gv(oncekiMatrah + matrah) - gv(oncekiMatrah);
  const asg = B.asgariMatrah, istisna = gv(asg * ay) - gv(asg * (ay - 1)), gvOde = Math.max(0, vergi - istisna);
  const damga = Math.max(0, brut * B.damga - B.asgariBrut * B.damga), net = brut - sgk - iss - gvOde - damga;
  const isveren = prim * ((tesvik ? B.isverenIndirimli : B.isverenSgk) + B.isverenIssizlik);
  return {brut, sgk, iss, matrah, vergi, istisna, gvOde, damga, net, isveren, maliyet: brut + isveren};
}
export function netBrut(net, ay = 1, tesvik = true){ let a = net, b = net * 2.2; for (let i = 0; i < 60; i++){ const m = (a + b) / 2; if (brutNet(m, ay, tesvik).net < net) a = m; else b = m; } return brutNet(Math.round(b * 100) / 100, ay, tesvik); }

/* ---------- KDV tevkifat oranları (KDV Genel Uygulama Tebliği) ---------- */
const TEVKIFAT = [['0', 'Tevkifat yok'], ['4/10', 'Yapım işleri ve birlikte yapılan proje hizmetleri (4/10)'], ['9/10', 'Etüt, plan-proje, danışmanlık (9/10)'], ['9/10', 'İşgücü temini (9/10)'], ['9/10', 'Yapı denetim hizmetleri (9/10)'],
  ['7/10', 'Makine, teçhizat bakım ve onarımı (7/10)'], ['9/10', 'Temizlik, çevre ve bahçe bakımı (9/10)'], ['9/10', 'Özel güvenlik (9/10)'], ['5/10', 'Yemek servisi (5/10)'], ['5/10', 'Personel servis taşımacılığı (5/10)'], ['3/10', 'Ticari reklam (3/10)']];
const kesir = k => { if (k === '0') return 0; const [a, b] = k.split('/').map(Number); return a / b; };

export function kur({ekran, toast, perde, kacis, depo, Reklam, yazdir, geri, Paket, kilit}){
  const $ = s => ekran.querySelector(s);
  const wp = metin => open('https://wa.me/?text=' + encodeURIComponent(metin), '_blank');
  const baski = (baslik, alt, govde, imzalar = []) => {
    const f = depo.al('firma', {});
    document.getElementById('belge').innerHTML = `<div class="bas"><div>${f.logo ? `<img src="${f.logo}" alt="">` : ''}<h2 style="margin:6px 0 0">${kacis(f.ad || '')}</h2><div>${kacis(f.tel || '')} ${kacis(f.adres || '')}</div>${f.vergi ? `<div>${kacis(f.vergi)}</div>` : ''}</div>
      <div style="text-align:right"><h1 style="margin:0;font-size:18pt">${kacis(baslik)}</h1>${alt ? `<div>${alt}</div>` : ''}</div></div><div translate="no">${govde}</div>
      ${imzalar.length ? `<table style="margin-top:36px"><tr>${imzalar.map(a => `<td style="border:0;width:${100 / imzalar.length}%;vertical-align:top"><b>${kacis(a)}</b><br><br>Ad Soyad:<br><br>İmza / Kaşe:</td>`).join('')}</tr></table>` : ''}`;
    Reklam.islem(); setTimeout(() => yazdir(baslik), 80);
  };
  const dl = r => `<dl>${r.map(([a, b, v]) => `<dt>${a}</dt><dd${v ? ' style="font-size:16px;color:var(--yazi)"' : ''}>${b}</dd>`).join('')}</dl>`;
  const ust = (baslik, acik) => `<button class="geri">‹ Finans</button><div class="kart"><h2>${baslik}</h2>${acik ? `<p class="alt-baslik">${acik}</p>` : ''}`;
  const geriBagla = () => $('.geri').onclick = () => ana();

  // Yurt dışı modu (para birimi lira değilse): Türkiye mevzuatına özel araçlar (bordro, tevkifat, stopaj, sözleşme şablonları) gösterilmez;
  // yerlerine ülkeden bağımsız, oranı kullanıcının girdiği vergi hesabı gelir.
  const YD = PARA.birim() !== 'TRY';
  const ARAC = [
    YD ? ['kdv', '%', 'Vergi hesabı', 'Vergi dahil ve hariç tutar', false] : ['kdv', '%', 'KDV ve tevkifat', 'Fatura tutarı, tevkifat, stopaj', false],
    ['maas', '₺', 'Maaş hesabı', 'Brütten nete, netten brüte, işveren maliyeti', false],
    ['hakedis', 'H', 'Hakediş', 'Sözleşme kalemlerinden aylık hakediş', true],
    ['cari', 'C', 'Cari hesaplar', 'Müşteri, tedarikçi, taşeron borç-alacak', true],
    ['cek', '🧾', 'Çek ve senet', 'Vade takibi, tahsil ve ödeme', true],
    ['karzarar', '📈', 'Şantiye kâr-zarar', 'Gelir, gider ve kâr oranı', true],
    ['sozlesme', '📜', 'Sözleşme şablonları', 'Taşeron, hizmet, malzeme alım', true]
  ].filter(a => !YD || (a[0] !== 'maas' && a[0] !== 'sozlesme'));
  function ana(){
    ekran.innerHTML = `<button class="geri">‹ Geri</button><div class="kart"><h2>Finans</h2><p class="alt-baslik">${YD ? 'Hakediş, cari, çek-senet ve vergi hesapları.' : 'Hakediş, cari, çek-senet, maaş ve vergi hesapları.'}</p>
      <div class="izgara">${ARAC.map(([id, ik, ad, acik]) => `<button class="secim" data-f="${id}"><span class="ik">${ik}</span><b>${ad}</b><span>${acik}</span></button>`).join('')}</div>
      <p class="not">${YD ? 'Bu araçlar muhasebeci ve avukat görüşünün yerine geçmez.' : 'Oranlar 2026 içindir. Bu araçlar muhasebeci ve avukat görüşünün yerine geçmez.'}</p></div>`;
    $('.geri').onclick = geri;
    ekran.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const a = ARAC.find(x => x[0] === b.dataset.f); if (a[4] && !Paket.aktif) return kilit(a[2]); ({kdv, maas, hakedis, cari, cek, karzarar, sozlesme})[a[0]](); scrollTo(0, 0); });
  }

  /* ---------- KDV ve tevkifat ---------- */
  function kdv(){
    if (YD){ // ülkeden bağımsız vergi hesabı: oran kullanıcıdan
      ekran.innerHTML = ust('Vergi hesabı', 'Tutarın vergisini ve vergi dahil karşılığını hesaplar.') + `<form id="f">
        <label>Tutar (₺)</label><input id="t" inputmode="decimal" value="1000"><label>Tutar</label><select id="dahil"><option value="0">Vergi hariç</option><option value="1">Vergi dahil</option></select>
        <label>Vergi oranı (%)</label><input id="k" type="number" min="0" max="60" step="any" value="${depo.al('vergiOran', 0)}"></form><div class="sonuc" id="s"></div></div>`;
      geriBagla();
      const calis = () => { const t = sayiAlNokta($('#t').value), k = (+$('#k').value || 0) / 100, mat = +$('#dahil').value ? t / (1 + k) : t; depo.koy('vergiOran', +$('#k').value || 0);
        $('#s').innerHTML = `<div class="alt-baslik">Vergi dahil tutar</div><div class="buyuk">${tl(mat * (1 + k))}</div>` + dl([['Vergi hariç tutar', tl(mat)], ['Vergi', tl(mat * k)]]); };
      $('#f').oninput = calis; calis(); return;
    }
    ekran.innerHTML = ust('KDV ve tevkifat', 'Faturanın kesintilerini ve ödenecek tutarı hesaplar.') + `<form id="f">
      <label>Tutar (₺)</label><input id="t" inputmode="decimal" value="100000"><label>Tutar</label><select id="dahil"><option value="0">KDV hariç</option><option value="1">KDV dahil</option></select>
      <label>KDV oranı</label><select id="k"><option value="20">%20</option><option value="10">%10</option><option value="1">%1</option></select>
      <label>KDV tevkifatı</label><select id="tv">${TEVKIFAT.map(([k, a], i) => `<option value="${i}" ${i === 1 ? 'selected' : ''}>${a}</option>`).join('')}</select>
      <label>Gelir / kurumlar vergisi stopajı</label><select id="st"><option value="0">Yok</option><option value="5">%5 (yıllara yaygın inşaat ve onarım işi)</option><option value="20">%20 (serbest meslek)</option></select></form><div class="sonuc" id="s"></div>
      <p class="not">Tevkifat, alıcı belirlenmiş alıcılardansa (kamu kurumları, büyük firmalar) uygulanır. Oranları güncel mevzuattan kontrol edin.</p></div>`;
    geriBagla();
    const calis = () => {
      const t = sayiAl($('#t').value), k = +$('#k').value / 100, mat = +$('#dahil').value ? t / (1 + k) : t, kv = mat * k, tv = kv * kesir(TEVKIFAT[+$('#tv').value][0]), st = mat * +$('#st').value / 100;
      $('#s').innerHTML = `<div class="alt-baslik">Alıcının ödeyeceği</div><div class="buyuk">${tl(mat + kv - tv - st)}</div>` + dl([['Matrah (KDV hariç)', tl(mat)], ['KDV', tl(kv)], ['Fatura toplamı', tl(mat + kv)], ['Tevkif edilen KDV (alıcı öder)', tl(tv)], ['Satıcıya ödenen KDV', tl(kv - tv)], ['Stopaj kesintisi', tl(st)]]);
    };
    $('#f').oninput = calis; calis();
  }

  /* ---------- Maaş ---------- */
  function maas(){
    ekran.innerHTML = ust('Maaş hesabı', '2026 bordro değerleri: SGK %14, işsizlik %1, damga %0,759, asgari ücret istisnası.') + `<form id="f">
      <label>Hesap</label><select id="y"><option value="bn">Brütten nete</option><option value="nb">Netten brüte</option></select>
      <label>Tutar (₺)</label><input id="t" inputmode="decimal" value="${BORDRO.asgariBrut.toLocaleString('tr-TR')}">
      <label>Ay</label><select id="a">${['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'].map((m, i) => `<option value="${i + 1}" ${i === new Date().getMonth() ? 'selected' : ''}>${m}</option>`).join('')}</select>
      <label>İşveren teşviki</label><select id="tv"><option value="1">2 puan indirim (%19,75)</option><option value="0">Teşviksiz (%21,75)</option></select></form><div class="sonuc" id="s"></div>
      <div class="yanyana"><button class="dugme ikincil" id="tablo">12 aylık tablo</button></div><p class="not">Her ay aynı brüt ücret alındığı varsayılır. Asgari ücret: brüt ${tl(BORDRO.asgariBrut)}, net ${tl(BORDRO.asgariMatrah)}.</p></div>`;
    geriBagla();
    const hesap = () => { const t = sayiAl($('#t').value), ay = +$('#a').value, tv = $('#tv').value === '1'; return $('#y').value === 'bn' ? brutNet(t, ay, tv) : netBrut(t, ay, tv); };
    const calis = () => { const r = hesap();
      $('#s').innerHTML = `<div class="alt-baslik">Net ücret</div><div class="buyuk">${tl(r.net)}</div>` + dl([['Brüt ücret', tl(r.brut), 1], ['SGK işçi payı (%14)', '− ' + tl(r.sgk)], ['İşsizlik işçi payı (%1)', '− ' + tl(r.iss)], ['Gelir vergisi matrahı', tl(r.matrah)], ['Gelir vergisi', tl(r.vergi)], ['Asgari ücret istisnası', '− ' + tl(Math.min(r.vergi, r.istisna))], ['Ödenecek gelir vergisi', '− ' + tl(r.gvOde)], ['Damga vergisi', '− ' + tl(r.damga)], ['İşveren SGK ve işsizlik', tl(r.isveren)], ['İşverene toplam maliyet', tl(r.maliyet), 1]]); };
    $('#f').oninput = calis; calis();
    $('#tablo').onclick = () => { const r0 = hesap(), tv = $('#tv').value === '1'; const sat = Array.from({length: 12}, (_, i) => brutNet(r0.brut, i + 1, tv));
      perde(`<h2>12 aylık bordro</h2><div style="overflow:auto"><table class="pt" style="width:100%;font-size:12px"><thead><tr><th>Ay</th><th>Net</th><th>Gelir v.</th><th>Maliyet</th></tr></thead><tbody>${sat.map((r, i) => `<tr><td>${i + 1}</td><td style="text-align:right">${tl(r.net)}</td><td style="text-align:right">${tl(r.gvOde)}</td><td style="text-align:right">${tl(r.maliyet)}</td></tr>`).join('')}</tbody></table></div><p class="not">Yıl içinde vergi dilimi yükseldikçe net ücret düşer.</p>`, () => {}); };
  }

  /* ---------- Hakediş ---------- */
  async function hakedis(){
    const L = (await VT.hepsi('sozlesme')).sort((a, b) => b.zaman - a.zaman);
    ekran.innerHTML = ust('Hakediş', 'Sözleşme kalemlerini bir kez gir, her ay yalnız gerçekleşen miktarları yaz.') +
      `${L.map(s => `<div class="kart" data-s="${s.id}" style="margin:0 0 8px;padding:12px;cursor:pointer"><b>${kacis(s.ad)}</b><div class="not" style="margin:2px 0 0">${kacis(s.isveren || '')} · ${s.hakedisler.length} hakediş · sözleşme ${tl(sozTutar(s))}</div></div>`).join('') || '<p class="not">Henüz sözleşme yok.</p>'}
      <div class="yanyana"><button class="dugme" id="yeni">+ Yeni sözleşme</button></div></div>`;
    geriBagla();
    $('#yeni').onclick = () => sozForm(null);
    ekran.querySelectorAll('[data-s]').forEach(k => k.onclick = () => sozDetay(L.find(s => s.id === k.dataset.s)));
  }
  const sozTutar = s => s.kalemler.reduce((t, k) => t + (+k.miktar || 0) * (+k.fiyat || 0), 0);
  function sozForm(s){
    const yeni = !s;
    s = s || {id: yeniId(), ad: '', isveren: '', kalemler: [], hakedisler: [], kdv: YD ? depo.al('vergiOran', 0) : 20, tevkifat: YD ? 0 : 1, stopaj: YD ? 0 : 5, teminat: 0, avans: 0, zaman: Date.now()};
    const isler = depo.al('isler', []).filter(x => x.kalemler && x.kalemler.some(k => k.ad));
    const satir = (k, i) => `<tr data-i="${i}"><td><input class="kA" value="${kacis(k.ad)}" style="min-width:150px"></td><td><input class="kB" value="${kacis(k.birim || '')}" style="width:52px"></td><td><input class="kM" inputmode="decimal" value="${kacis(k.miktar ?? '')}" style="width:70px"></td><td><input class="kF" inputmode="decimal" value="${kacis(k.fiyat ?? '')}" style="width:80px"></td><td><button class="kS" style="border:0;background:none;color:var(--kotu);font-size:18px">×</button></td></tr>`;
    perde(`<h2>${yeni ? 'Yeni sözleşme' : 'Sözleşme'}</h2><label>İş / sözleşme adı</label><input id="sA" value="${kacis(s.ad)}"><label>İşveren</label><input id="sI" value="${kacis(s.isveren)}">
      ${isler.length ? `<label>Kalemleri tekliften al</label><select id="sT"><option value="">Seç…</option>${isler.map(x => `<option value="${x.id}">No ${x.no} · ${kacis(x.musteri || '')}</option>`).join('')}</select>` : ''}
      <label>Kalemler (birim fiyat KDV hariç)</label><div style="overflow:auto"><table class="pt" style="font-size:12px"><thead><tr><th>Kalem</th><th>Birim</th><th>Miktar</th><th>Birim fiyat</th><th></th></tr></thead><tbody id="sK">${s.kalemler.map(satir).join('')}</tbody></table></div>
      <button class="dugme ikincil" id="sE" style="margin-top:6px">+ Kalem</button>
      <div class="satir"><div><label>KDV %</label><input id="sKdv" type="number" value="${s.kdv}"></div><div${YD ? ' style="display:none"' : ''}><label>KDV tevkifatı</label><select id="sTv">${TEVKIFAT.map(([k, a], i) => `<option value="${i}" ${i === s.tevkifat ? 'selected' : ''}>${k === '0' ? 'Yok' : k}</option>`).join('')}</select></div></div>
      <div class="satir"><div${YD ? ' style="display:none"' : ''}><label>Stopaj %</label><input id="sSt" type="number" value="${s.stopaj}"></div><div><label>Teminat kesintisi %</label><input id="sTe" type="number" value="${s.teminat}"></div></div>
      <label>Şantiye katılım payı % (genel kesinti)</label><input id="sKp" type="number" step="any" value="${s.katilim || ''}" placeholder="Örn. 1,5">
      <label>Verilen avans (₺, hakedişlerden düşülür)</label><input id="sAv" inputmode="decimal" value="${s.avans || ''}">
      <div class="yanyana"><button class="dugme" id="sKay">Kaydet</button>${yeni ? '' : '<button class="dugme ikincil" id="sSil" style="color:var(--kotu)">Sil</button>'}</div>`, (p, kapat) => {
      const oku = () => { s.kalemler = [...p.querySelectorAll('#sK tr')].map(r => ({ad: r.querySelector('.kA').value.trim(), birim: r.querySelector('.kB').value.trim(), miktar: sayiAlNokta(r.querySelector('.kM').value), fiyat: sayiAlNokta(r.querySelector('.kF').value)})); };
      const ciz = () => { p.querySelector('#sK').innerHTML = s.kalemler.map(satir).join(''); p.querySelectorAll('.kS').forEach(b => b.onclick = () => { oku(); s.kalemler.splice(+b.closest('tr').dataset.i, 1); ciz(); }); };
      ciz();
      p.querySelector('#sE').onclick = () => { oku(); s.kalemler.push({ad: '', birim: 'adet', miktar: '', fiyat: ''}); ciz(); };
      const st = p.querySelector('#sT'); if (st) st.onchange = () => { const x = isler.find(z => z.id === st.value); if (!x) return; oku(); s.kalemler = s.kalemler.filter(k => k.ad).concat(x.kalemler.filter(k => k.ad).map(k => ({ad: k.ad, birim: k.birim, miktar: +k.miktar || 0, fiyat: +k.fiyat || 0}))); if (!s.isveren) p.querySelector('#sI').value = x.musteri || ''; ciz(); };
      p.querySelector('#sKay').onclick = async () => { oku(); s.ad = p.querySelector('#sA').value.trim(); if (!s.ad) return toast('Sözleşme adı yaz'); s.kalemler = s.kalemler.filter(k => k.ad);
        Object.assign(s, {isveren: p.querySelector('#sI').value.trim(), kdv: +p.querySelector('#sKdv').value || 0, tevkifat: +p.querySelector('#sTv').value, stopaj: +p.querySelector('#sSt').value || 0, teminat: +p.querySelector('#sTe').value || 0, katilim: +String(p.querySelector('#sKp').value).replace(',', '.') || 0, avans: sayiAl(p.querySelector('#sAv').value)});
        await VT.koy('sozlesme', s); kapat(); toast('Kaydedildi'); sozDetay(s); };
      const sl = p.querySelector('#sSil'); if (sl) sl.onclick = async () => { await VT.sil('sozlesme', s.id); kapat(); hakedis(); };
    });
  }
  // hakediş hesabı: kümülatif imalat − önceki = bu dönem; kesintiler bu dönem tutarından
  // Onaylanmış (son olmayan) hakedişler kaydedildikleri andaki birim fiyatlarla sabit kalır; sözleşme fiyatı sonradan değişse de eski dönem tutarı değişmez.
  const hkFiyat = (h, k) => { const f = h && h.fiyat && h.fiyat[k.ad]; return f !== undefined && f !== null && isFinite(f) ? +f : +k.fiyat || 0; };
  function fiyatSabitle(s){ const son = s.hakedisler.length - 1, simdi = Object.fromEntries(s.kalemler.map(k => [k.ad, +k.fiyat || 0]));
    s.hakedisler.forEach((h, i) => { if (!h.fiyat || i === son) h.fiyat = {...simdi, ...(i === son ? {} : h.fiyat)}; }); }
  function hkHesap(s, n){
    const h = s.hakedisler[n], once = n ? s.hakedisler[n - 1] : null;
    const kum = s.kalemler.reduce((t, k, i) => t + (+h.miktar[i] || 0) * hkFiyat(h, k), 0), onceki = once ? s.kalemler.reduce((t, k, i) => t + (+once.miktar[i] || 0) * hkFiyat(once, k), 0) : 0;
    const donem = kum - onceki, kdv = donem * s.kdv / 100, tev = kdv * kesir(TEVKIFAT[s.tevkifat][0]), stop = donem * s.stopaj / 100, tem = donem * s.teminat / 100;
    const avansKalan = Math.max(0, (s.avans || 0) - s.hakedisler.slice(0, n).reduce((t, x) => t + (x.avansMahsup || 0), 0)), avans = Math.min(avansKalan, h.avansMahsup ?? 0);
    const katilim = donem * (+s.katilim || 0) / 100, diger = (h.kesintiler || []).reduce((t, x) => t + (+x.tutar || 0), 0);
    return {kum, onceki, donem, kdv, tev, stop, tem, avans, katilim, diger, odenecek: donem + kdv - tev - stop - tem - avans - katilim - diger};
  }
  function sozDetay(s){
    ekran.innerHTML = ust(kacis(s.ad), `${kacis(s.isveren || '')} · Sözleşme bedeli ${tl(sozTutar(s))} + KDV`) +
      `${s.hakedisler.map((h, n) => { const r = hkHesap(s, n); return `<div class="kart" data-h="${n}" style="margin:0 0 8px;padding:12px;cursor:pointer"><b>${n + 1}. hakediş</b> · ${tarihYaz(h.tarih)}<div class="not" style="margin:2px 0 0">Bu dönem ${tl(r.donem)} · ödenecek ${tl(r.odenecek)} · ilerleme %${Math.round(r.kum / (sozTutar(s) || 1) * 100)}</div></div>`; }).join('') || '<p class="not">Henüz hakediş yok.</p>'}
      <div class="yanyana"><button class="dugme" id="hY">+ ${s.hakedisler.length + 1}. hakediş</button><button class="dugme ikincil" id="hD">Sözleşmeyi düzenle</button></div></div>`;
    $('.geri').onclick = () => hakedis();
    $('#hD').onclick = () => sozForm(s);
    $('#hY').onclick = () => { if (!s.kalemler.length) return toast('Önce sözleşmeye kalem ekle'); const son = s.hakedisler[s.hakedisler.length - 1]; s.hakedisler.push({tarih: bugun(), miktar: son ? son.miktar.slice() : s.kalemler.map(() => 0), avansMahsup: 0}); hkForm(s, s.hakedisler.length - 1, true); };
    ekran.querySelectorAll('[data-h]').forEach(k => k.onclick = () => hkForm(s, +k.dataset.h));
  }
  function hkForm(s, n, yeni){
    const h = s.hakedisler[n], once = n ? s.hakedisler[n - 1] : null;
    perde(`<h2>${n + 1}. hakediş</h2><label>Tarih</label><input id="hT" type="date" value="${h.tarih}">
      <p class="not">Her kalem için bugüne kadar yapılan <b>toplam</b> miktarı yaz (önceki hakedişler dahil).</p>
      <div style="overflow:auto"><table class="pt" style="font-size:12px;width:100%"><thead><tr><th style="text-align:left">Kalem</th><th>Sözleşme</th><th>Önceki</th><th>Toplam</th></tr></thead><tbody>${s.kalemler.map((k, i) => `<tr><td>${kacis(k.ad)}</td><td style="text-align:right">${k.miktar} ${kacis(k.birim)}</td><td style="text-align:right">${once ? once.miktar[i] || 0 : 0}</td><td><input class="hm" data-i="${i}" inputmode="decimal" value="${h.miktar[i] ?? 0}" style="width:76px"></td></tr>`).join('')}</tbody></table></div>
      ${s.avans ? `<label>Bu hakedişten avans mahsubu (₺)</label><input id="hAv" inputmode="decimal" value="${h.avansMahsup || ''}">` : ''}
      <label>Diğer kesintiler (yemek, malzeme, gecikme cezası…)</label><div id="hKs"></div><button class="dugme ikincil" id="hKe" style="margin-top:4px">+ Kesinti</button>
      <div class="sonuc" id="hS"></div>
      <div class="yanyana"><button class="dugme" id="hK">Kaydet</button><button class="dugme ikincil" id="hRap">🖨 Hakediş raporu</button>${n === s.hakedisler.length - 1 ? '<button class="dugme ikincil" id="hSil" style="color:var(--kotu)">Sil</button>' : ''}</div>`, (p, kapat) => {
      p.onclick = null;
      h.kesintiler = h.kesintiler || [];
      const ksCiz = () => { p.querySelector('#hKs').innerHTML = h.kesintiler.map((x, i) => `<div style="display:flex;gap:6px;margin-bottom:4px" data-ks="${i}"><input class="ksA" list="ksL" value="${kacis(x.ad)}" placeholder="Kesinti" style="flex:1"><input class="ksT" inputmode="decimal" value="${x.tutar || ''}" placeholder="₺" style="width:110px"><button class="dugme ikincil ksS" style="padding:4px 8px">✕</button></div>`).join('') + '<datalist id="ksL"><option value="Yemek tutanağı"><option value="Malzeme tutanağı"><option value="Gecikme cezası"><option value="Şantiye diğer kesintiler"><option value="İşçi SGK ödemesi"><option value="Avans ödemesi"></datalist>';
        p.querySelectorAll('.ksS').forEach(b => b.onclick = () => { oku(); h.kesintiler.splice(+b.parentNode.dataset.ks, 1); ksCiz(); goster(); });
        p.querySelectorAll('#hKs input').forEach(x => x.oninput = goster); };
      p.querySelector('#hKe').onclick = () => { oku(); h.kesintiler.push({ad: '', tutar: ''}); ksCiz(); };
      const oku = () => { p.querySelectorAll('[data-ks]').forEach(r => { const x = h.kesintiler[+r.dataset.ks]; x.ad = r.querySelector('.ksA').value.trim(); x.tutar = sayiAl(r.querySelector('.ksT').value); }); h.tarih = p.querySelector('#hT').value || bugun(); p.querySelectorAll('.hm').forEach(x => h.miktar[+x.dataset.i] = sayiAlNokta(x.value)); const av = p.querySelector('#hAv'); if (av) h.avansMahsup = sayiAl(av.value); };
      const goster = () => { oku(); const r = hkHesap(s, n); p.querySelector('#hS').innerHTML = `<div class="alt-baslik">Ödenecek tutar</div><div class="buyuk">${tl(r.odenecek)}</div>` + dl([['Toplam imalat (kümülatif)', tl(r.kum)], ['Önceki hakedişler', '− ' + tl(r.onceki)], ['Bu dönem imalat', tl(r.donem), 1], [`KDV %${s.kdv}`, tl(r.kdv)], ['KDV tevkifatı', '− ' + tl(r.tev)], [`Stopaj %${s.stopaj}`, '− ' + tl(r.stop)], [`Teminat %${s.teminat}`, '− ' + tl(r.tem)], ['Avans mahsubu', '− ' + tl(r.avans)], ...(s.katilim ? [[`Şantiye katılım payı %${s.katilim}`, '− ' + tl(r.katilim)]] : []), ...(h.kesintiler || []).filter(x => x.tutar).map(x => [x.ad || 'Kesinti', '− ' + tl(x.tutar)])]); };
      ksCiz();
      p.querySelectorAll('input').forEach(x => x.oninput = goster); goster();
      const kaydet = async () => { oku(); fiyatSabitle(s); await VT.koy('sozlesme', s); };
      p.querySelector('#hK').onclick = async () => { await kaydet(); kapat(); toast('Hakediş kaydedildi'); Reklam.islem(); sozDetay(s); };
      p.querySelector('#hRap').onclick = async () => { await kaydet(); kapat(); sozDetay(s); hkYaz(s, n); };
      const sl = p.querySelector('#hSil'); if (sl) sl.onclick = async () => { s.hakedisler.splice(n, 1); await VT.koy('sozlesme', s); kapat(); sozDetay(s); };
      if (yeni) p.addEventListener('click', e => { if (e.target === p){ s.hakedisler.splice(n, 1); kapat(); } });
    });
  }
  function hkYaz(s, n){
    const h = s.hakedisler[n], once = n ? s.hakedisler[n - 1] : null, r = hkHesap(s, n);
    baski(`${n + 1}. Hakediş`, `${kacis(s.ad)}<br>${kacis(s.isveren || '')}<br>Tarih: ${tarihYaz(h.tarih)}`,
      `<h3>Yeşil defter (metraj özeti)</h3><table><thead><tr><th>#</th><th>Kalem</th><th>Birim</th><th class="s">Sözleşme</th><th class="s">Önceki</th><th class="s">Bu dönem</th><th class="s">Toplam</th><th class="s">Birim fiyat</th><th class="s">Toplam tutar</th></tr></thead><tbody>
      ${s.kalemler.map((k, i) => { const t = +h.miktar[i] || 0, o = once ? +once.miktar[i] || 0 : 0; return `<tr><td>${i + 1}</td><td>${kacis(k.ad)}</td><td>${kacis(k.birim)}</td><td class="s">${k.miktar}</td><td class="s">${o}</td><td class="s">${R2(t - o)}</td><td class="s">${t}</td><td class="s">${tl(hkFiyat(h, k))}</td><td class="s">${tl(t * hkFiyat(h, k))}</td></tr>`; }).join('')}</tbody></table>
      <h3>Hakediş icmali</h3><table style="width:60%;margin-left:auto"><tbody>${[['Toplam imalat tutarı', r.kum], ['Önceki hakedişler toplamı', -r.onceki], ['Bu hakediş tutarı', r.donem], [`KDV (%${s.kdv})`, r.kdv], ['KDV tevkifatı', -r.tev], [`Gelir/kurumlar vergisi stopajı (%${s.stopaj})`, -r.stop], [`Teminat kesintisi (%${s.teminat})`, -r.tem], ['Avans mahsubu', -r.avans], ...(s.katilim ? [[`Şantiye katılım payı (%${s.katilim})`, -r.katilim]] : []), ...(h.kesintiler || []).filter(x => x.tutar).map(x => [x.ad || 'Kesinti', -x.tutar])].map(([a, x]) => `<tr><td>${a}</td><td class="s">${tl(x)}</td></tr>`).join('')}<tr><th>Ödenecek tutar</th><th class="s">${tl(r.odenecek)}</th></tr></tbody></table>`,
      ['Yüklenici', 'Kontrol mühendisi', 'İşveren onayı']);
  }
  const R2 = x => Math.round(x * 1000) / 1000;

  /* ---------- Cari hesaplar ---------- */
  async function cari(){
    const C = await VT.hepsi('cari'), H = await VT.hepsi('hareket'), bak = {};
    for (const h of H) bak[h.cid] = (bak[h.cid] || 0) + (h.yon === 'borc' ? 1 : -1) * h.tutar;
    const top = Object.values(bak).reduce((t, x) => t + x, 0);
    ekran.innerHTML = ust('Cari hesaplar', `Artı bakiye: bize borçlu · eksi bakiye: bizim borcumuz. Genel bakiye ${tl(top)}`) +
      `${C.sort((a, b) => a.ad.localeCompare(b.ad, 'tr')).map(c => `<div class="kart" data-c="${c.id}" style="margin:0 0 8px;padding:12px;cursor:pointer;display:flex;justify-content:space-between;gap:8px"><span><b>${kacis(c.ad)}</b><div class="not" style="margin:2px 0 0">${kacis(c.tur)}${c.tel ? ' · ' + kacis(c.tel) : ''}</div></span><b class="${(bak[c.id] || 0) < 0 ? 'kotu' : 'iyi'}">${tl(bak[c.id] || 0)}</b></div>`).join('') || '<p class="not">Henüz cari yok.</p>'}
      <div class="yanyana"><button class="dugme" id="yeni">+ Yeni cari</button></div></div>`;
    geriBagla();
    $('#yeni').onclick = () => cariForm(null);
    ekran.querySelectorAll('[data-c]').forEach(k => k.onclick = () => cariDetay(C.find(c => c.id === k.dataset.c)));
  }
  function cariForm(c){
    const yeni = !c; c = c || {id: yeniId(), ad: '', tur: 'Müşteri', tel: '', vergi: '', adres: ''};
    perde(`<h2>${yeni ? 'Yeni cari' : 'Cari bilgileri'}</h2><label>Ad / unvan</label><input id="cA" value="${kacis(c.ad)}"><label>Tür</label><select id="cT">${['Müşteri', 'Tedarikçi', 'Taşeron', 'Personel', 'Diğer'].map(t => `<option ${t === c.tur ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <div class="satir"><div><label>Telefon</label><input id="cTel" type="tel" value="${kacis(c.tel)}"></div><div><label>Vergi no</label><input id="cV" value="${kacis(c.vergi)}"></div></div><label>Adres</label><input id="cAd" value="${kacis(c.adres)}">
      <div class="yanyana"><button class="dugme" id="cK">Kaydet</button>${yeni ? '' : '<button class="dugme ikincil" id="cS" style="color:var(--kotu)">Sil</button>'}</div>`, (p, kapat) => {
      p.querySelector('#cK').onclick = async () => { c.ad = p.querySelector('#cA').value.trim(); if (!c.ad) return toast('Ad yaz'); Object.assign(c, {tur: p.querySelector('#cT').value, tel: p.querySelector('#cTel').value.trim(), vergi: p.querySelector('#cV').value.trim(), adres: p.querySelector('#cAd').value.trim()}); await VT.koy('cari', c); kapat(); cariDetay(c); };
      const sl = p.querySelector('#cS'); if (sl) sl.onclick = async () => { const H = await VT.indeks('hareket', 'cid', c.id); for (const h of H) await VT.sil('hareket', h.id); await VT.sil('cari', c.id); kapat(); cari(); };
    });
  }
  async function cariDetay(c){
    const H = (await VT.indeks('hareket', 'cid', c.id)).sort((a, b) => a.tarih.localeCompare(b.tarih) || a.zaman - b.zaman);
    let b = 0; const satirlar = H.map(h => { b += (h.yon === 'borc' ? 1 : -1) * h.tutar; return {...h, bakiye: b}; });
    ekran.innerHTML = ust(kacis(c.ad), `${kacis(c.tur)} · Bakiye <b class="${b < 0 ? 'kotu' : 'iyi'}">${tl(b)}</b>`) +
      `<div class="yanyana" style="margin-top:0"><button class="dugme" data-y="borc">+ Borç (satış, iş)</button><button class="dugme ikincil" data-y="alacak">− Alacak (tahsilat, ödeme)</button></div>
      <div style="overflow:auto;margin-top:10px"><table class="pt" style="width:100%;font-size:12px"><thead><tr><th>Tarih</th><th style="text-align:left">Açıklama</th><th>Borç</th><th>Alacak</th><th>Bakiye</th></tr></thead><tbody>${satirlar.slice().reverse().map(h => `<tr data-h="${h.id}"><td>${tarihYaz(h.tarih)}</td><td>${kacis(h.aciklama)}</td><td style="text-align:right">${h.yon === 'borc' ? tl(h.tutar) : ''}</td><td style="text-align:right">${h.yon === 'alacak' ? tl(h.tutar) : ''}</td><td style="text-align:right">${tl(h.bakiye)}</td></tr>`).join('')}</tbody></table></div>
      <div class="yanyana"><button class="dugme ikincil" id="eY">🖨 Ekstre</button><button class="dugme ikincil" id="eW">WhatsApp</button><button class="dugme ikincil" id="eD">Bilgiler</button></div><p class="not">Satıra dokunarak silebilirsin.</p></div>`;
    $('.geri').onclick = () => cari();
    $('#eD').onclick = () => cariForm(c);
    ekran.querySelectorAll('[data-y]').forEach(x => x.onclick = () => perde(`<h2>${x.dataset.y === 'borc' ? 'Borç kaydı' : 'Alacak kaydı'}</h2><div class="satir"><div><label>Tarih</label><input id="hT" type="date" value="${bugun()}"></div><div><label>Tutar (₺)</label><input id="hM" inputmode="decimal"></div></div><label>Açıklama</label><input id="hA" placeholder="${x.dataset.y === 'borc' ? 'Fatura no, iş' : 'Nakit, havale, çek'}"><div class="yanyana"><button class="dugme" id="hK">Kaydet</button></div>`, (p, kapat) => {
      p.querySelector('#hK').onclick = async () => { const t = sayiAl(p.querySelector('#hM').value); if (!(t > 0)) return toast('Tutar yaz'); await VT.koy('hareket', {id: yeniId(), cid: c.id, yon: x.dataset.y, tarih: p.querySelector('#hT').value || bugun(), tutar: t, aciklama: p.querySelector('#hA').value.trim(), zaman: Date.now()}); kapat(); Reklam.islem(); cariDetay(c); };
    }));
    ekran.querySelectorAll('[data-h]').forEach(r => r.onclick = () => perde(`<h2>Kayıt silinsin mi?</h2><div class="yanyana"><button class="dugme" id="sE" style="background:var(--kotu)">Sil</button><button class="dugme ikincil" id="sV">Vazgeç</button></div>`, (p, kapat) => { p.querySelector('#sV').onclick = kapat; p.querySelector('#sE').onclick = async () => { await VT.sil('hareket', r.dataset.h); kapat(); cariDetay(c); }; }));
    const metin = () => `${c.ad} — hesap ekstresi (${tarihYaz(Date.now())})\n\n${satirlar.map(h => `${tarihYaz(h.tarih)} ${h.aciklama || ''}: ${h.yon === 'borc' ? '+' : '−'}${tl(h.tutar)}`).join('\n')}\n\nBakiye: ${tl(b)}`;
    $('#eW').onclick = () => wp(metin());
    $('#eY').onclick = () => baski('Hesap ekstresi', `${kacis(c.ad)}<br>Tarih: ${tarihYaz(Date.now())}`, `<table><thead><tr><th>Tarih</th><th>Açıklama</th><th class="s">Borç</th><th class="s">Alacak</th><th class="s">Bakiye</th></tr></thead><tbody>${satirlar.map(h => `<tr><td>${tarihYaz(h.tarih)}</td><td>${kacis(h.aciklama)}</td><td class="s">${h.yon === 'borc' ? tl(h.tutar) : ''}</td><td class="s">${h.yon === 'alacak' ? tl(h.tutar) : ''}</td><td class="s">${tl(h.bakiye)}</td></tr>`).join('')}<tr><th colspan="4">Bakiye</th><th class="s">${tl(b)}</th></tr></tbody></table>`);
  }

  /* ---------- Çek ve senet ---------- */
  const CDURUM = ['Portföyde', 'Bankada tahsilde', 'Tahsil edildi', 'Ödendi', 'Ciro edildi', 'Karşılıksız / protestolu'];
  async function cek(){
    const L = (await VT.hepsi('cek')).sort((a, b) => a.vade.localeCompare(b.vade)), acik = L.filter(c => ['Portföyde', 'Bankada tahsilde'].includes(c.durum));
    const yedi = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
    const top = yon => acik.filter(c => c.yon === yon).reduce((t, c) => t + c.tutar, 0);
    ekran.innerHTML = ust('Çek ve senet', `Alınacak ${tl(top('alinan'))} · Ödenecek ${tl(top('verilen'))}`) +
      `${L.map(c => { const yakin = acik.includes(c) && c.vade <= yedi; return `<div class="kart" data-c="${c.id}" style="margin:0 0 8px;padding:10px;cursor:pointer;${yakin ? 'border-color:var(--kotu)' : ''}"><div style="display:flex;justify-content:space-between"><b>${c.yon === 'alinan' ? '↓ Alınan' : '↑ Verilen'} ${c.tur}</b><b>${tl(c.tutar)}</b></div><div class="not" style="margin:2px 0 0">${kacis(c.kisi)} · vade <span class="${yakin ? 'kotu' : ''}">${tarihYaz(c.vade)}</span> · ${kacis(c.durum)}${c.banka ? ' · ' + kacis(c.banka) : ''}</div></div>`; }).join('') || '<p class="not">Kayıt yok.</p>'}
      <div class="yanyana"><button class="dugme" id="yeni">+ Çek / senet</button></div><p class="not">Vadesine 7 gün kalanlar kırmızı görünür.</p></div>`;
    geriBagla();
    $('#yeni').onclick = () => cekForm(null);
    ekran.querySelectorAll('[data-c]').forEach(k => k.onclick = () => cekForm(L.find(c => c.id === k.dataset.c)));
  }
  function cekForm(c){
    const yeni = !c; c = c || {id: yeniId(), tur: 'Çek', yon: 'alinan', kisi: '', banka: '', no: '', tutar: 0, vade: bugun(), durum: 'Portföyde', zaman: Date.now()};
    perde(`<h2>${yeni ? 'Yeni kayıt' : 'Çek / senet'}</h2><div class="satir"><div><label>Tür</label><select id="kT"><option ${c.tur === 'Çek' ? 'selected' : ''}>Çek</option><option ${c.tur === 'Senet' ? 'selected' : ''}>Senet</option></select></div><div><label>Yön</label><select id="kY"><option value="alinan" ${c.yon === 'alinan' ? 'selected' : ''}>Alınan</option><option value="verilen" ${c.yon === 'verilen' ? 'selected' : ''}>Verilen</option></select></div></div>
      <label>Kimden / kime</label><input id="kK" value="${kacis(c.kisi)}"><div class="satir"><div><label>Banka</label><input id="kB" value="${kacis(c.banka)}"></div><div><label>Seri no</label><input id="kN" value="${kacis(c.no)}"></div></div>
      <div class="satir"><div><label>Tutar (₺)</label><input id="kM" inputmode="decimal" value="${c.tutar ? c.tutar.toLocaleString('tr-TR') : ''}"></div><div><label>Vade</label><input id="kV" type="date" value="${c.vade}"></div></div>
      <label>Durum</label><select id="kD">${CDURUM.map(d => `<option ${d === c.durum ? 'selected' : ''}>${d}</option>`).join('')}</select>
      <div class="yanyana"><button class="dugme" id="kKay">Kaydet</button>${yeni ? '' : '<button class="dugme ikincil" id="kS" style="color:var(--kotu)">Sil</button>'}</div>`, (p, kapat) => {
      p.querySelector('#kKay').onclick = async () => { const t = sayiAl(p.querySelector('#kM').value); if (!(t > 0)) return toast('Tutar yaz'); Object.assign(c, {tur: p.querySelector('#kT').value, yon: p.querySelector('#kY').value, kisi: p.querySelector('#kK').value.trim(), banka: p.querySelector('#kB').value.trim(), no: p.querySelector('#kN').value.trim(), tutar: t, vade: p.querySelector('#kV').value || bugun(), durum: p.querySelector('#kD').value}); await VT.koy('cek', c); kapat(); Reklam.islem(); cek(); };
      const sl = p.querySelector('#kS'); if (sl) sl.onclick = async () => { await VT.sil('cek', c.id); kapat(); cek(); };
    });
  }

  /* ---------- Şantiye kâr-zarar ---------- */
  const GIDER = ['Malzeme', 'İşçilik', 'Taşeron', 'Makine ve ekipman', 'Nakliye', 'Genel gider', 'Diğer'];
  async function karzarar(sid){
    const S = await santiyeListesi(), G = await VT.hepsi('gg'), sec = sid ?? '';
    const L = G.filter(g => (g.sid || '') === sec).sort((a, b) => b.tarih.localeCompare(a.tarih));
    const gel = L.filter(g => g.yon === 'gelir').reduce((t, g) => t + g.tutar, 0), gid = L.filter(g => g.yon === 'gider').reduce((t, g) => t + g.tutar, 0), kat = {};
    L.filter(g => g.yon === 'gider').forEach(g => kat[g.kategori] = (kat[g.kategori] || 0) + g.tutar);
    ekran.innerHTML = ust('Şantiye kâr-zarar', 'Tutarları KDV hariç girin.') + `<label>Şantiye</label><select id="sS"><option value="">Genel (şantiyesiz)</option>${S.map(s => `<option value="${s.id}" ${s.id === sec ? 'selected' : ''}>${kacis(s.ad)}</option>`).join('')}</select>
      <div class="sonuc"><div class="alt-baslik">${gel - gid >= 0 ? 'Kâr' : 'Zarar'}</div><div class="buyuk ${gel - gid >= 0 ? 'iyi' : 'kotu'}">${tl(gel - gid)}</div>${dl([['Gelir', tl(gel)], ['Gider', tl(gid)], ['Kâr oranı', gel ? '%' + Math.round((gel - gid) / gel * 100) : '—'], ...Object.entries(kat).sort((a, b) => b[1] - a[1]).map(([k, x]) => ['· ' + k, tl(x) + (gid ? ` (%${Math.round(x / gid * 100)})` : '')])])}</div>
      <div class="yanyana"><button class="dugme" data-y="gelir">+ Gelir</button><button class="dugme ikincil" data-y="gider">− Gider</button></div>
      ${L.map(g => `<div class="not" data-g="${g.id}" style="padding:8px 0;border-bottom:1px solid var(--cizgi);display:flex;justify-content:space-between;cursor:pointer"><span>${tarihYaz(g.tarih)} · ${kacis(g.yon === 'gelir' ? 'Gelir' : g.kategori)}${g.aciklama ? ' · ' + kacis(g.aciklama) : ''}</span><b class="${g.yon === 'gelir' ? 'iyi' : 'kotu'}">${g.yon === 'gelir' ? '+' : '−'}${tl(g.tutar)}</b></div>`).join('')}</div>`;
    geriBagla();
    $('#sS').onchange = e => karzarar(e.target.value);
    ekran.querySelectorAll('[data-y]').forEach(x => x.onclick = () => perde(`<h2>${x.dataset.y === 'gelir' ? 'Gelir' : 'Gider'}</h2>${x.dataset.y === 'gider' ? `<label>Kategori</label><select id="gK">${GIDER.map(k => `<option>${k}</option>`).join('')}</select>` : ''}
      <div class="satir"><div><label>Tarih</label><input id="gT" type="date" value="${bugun()}"></div><div><label>Tutar (₺)</label><input id="gM" inputmode="decimal"></div></div><label>Açıklama</label><input id="gA"><div class="yanyana"><button class="dugme" id="gKay">Kaydet</button></div>`, (p, kapat) => {
      p.querySelector('#gKay').onclick = async () => { const t = sayiAl(p.querySelector('#gM').value); if (!(t > 0)) return toast('Tutar yaz'); await VT.koy('gg', {id: yeniId(), sid: sec, yon: x.dataset.y, kategori: x.dataset.y === 'gider' ? p.querySelector('#gK').value : 'Gelir', tarih: p.querySelector('#gT').value || bugun(), tutar: t, aciklama: p.querySelector('#gA').value.trim(), zaman: Date.now()}); kapat(); Reklam.islem(); karzarar(sec); };
    }));
    ekran.querySelectorAll('[data-g]').forEach(r => r.onclick = () => perde(`<h2>Kayıt silinsin mi?</h2><div class="yanyana"><button class="dugme" id="sE" style="background:var(--kotu)">Sil</button><button class="dugme ikincil" id="sV">Vazgeç</button></div>`, (p, kapat) => { p.querySelector('#sV').onclick = kapat; p.querySelector('#sE').onclick = async () => { await VT.sil('gg', r.dataset.g); kapat(); karzarar(sec); }; }));
  }

  /* ---------- Sözleşme şablonları ---------- */
  const SABLON = {
    taseron: {ad: 'Taşeron (alt yüklenici) sözleşmesi', alan: [['isveren', 'Yüklenici (işi veren)'], ['taseron', 'Taşeron'], ['santiye', 'Şantiye / iş yeri'], ['is', 'İşin tanımı', 1], ['bedel', 'Sözleşme bedeli (₺, KDV hariç)'], ['odeme', 'Ödeme şekli', 0, 'Aylık hakedişle, onaydan sonra 15 gün içinde'], ['bas', 'Başlangıç tarihi', 'date'], ['bit', 'Bitiş tarihi', 'date'], ['teminat', 'Teminat kesintisi (%)', 0, '5'], ['ceza', 'Günlük gecikme cezası (₺)', 0, '']],
      maddeler: v => [`İŞİN KONUSU: ${v.santiye} şantiyesinde ${v.is} işlerinin, projesine, teknik şartnameye, ilgili yönetmeliklere ve standartlara uygun olarak yapılmasıdır.`,
        `SÖZLEŞME BEDELİ: ${v.bedel} ₺ + KDV'dir. Bedel, birim fiyat esaslıysa gerçekleşen miktarlar üzerinden hesaplanır.`, `ÖDEME: ${v.odeme}. Hakedişlerden %${v.teminat || 0} teminat kesintisi yapılır; teminat geçici kabulden sonra iade edilir.`,
        `SÜRE: İşe ${tarihYaz(v.bas)} tarihinde başlanır, ${tarihYaz(v.bit)} tarihinde bitirilir.${v.ceza ? ` Süresinde bitirilmeyen her gün için ${v.ceza} ₺ gecikme cezası uygulanır.` : ''}`,
        'İŞ SAĞLIĞI VE GÜVENLİĞİ: Taşeron, 6331 sayılı İş Sağlığı ve Güvenliği Kanunu ile ilgili mevzuata uymak, çalışanlarına gerekli eğitim ve kişisel koruyucu donanımı sağlamakla yükümlüdür.',
        'SİGORTA VE ÇALIŞANLAR: Taşeron, çalıştırdığı tüm personeli sigortalı olarak bildirir; ücret, prim ve vergi yükümlülükleri taşerona aittir.', 'MALZEME: Aksi yazılı kararlaştırılmadıkça malzeme işi verenden, işçilik ve el aletleri taşerondan sağlanır. Teslim alınan malzemeden taşeron sorumludur.',
        'KUSURLU İŞ: Projeye ve şartnameye aykırı yapılan işler taşeron tarafından bedelsiz düzeltilir.', 'GARANTİ: Taşeron, yaptığı işleri geçici kabulden itibaren 2 yıl süreyle işçilik hatalarına karşı garanti eder.',
        'FESİH: Taraflardan biri yükümlülüklerini yerine getirmezse, yazılı ihtardan sonra 7 gün içinde düzeltilmezse sözleşme feshedilebilir. Yapılan işler hakedişle ödenir.', 'UYUŞMAZLIK: Bu sözleşmeden doğan uyuşmazlıklarda iş yerinin bulunduğu yer mahkemeleri ve icra daireleri yetkilidir.'],
      imza: v => [v.isveren || 'Yüklenici', v.taseron || 'Taşeron']},
    hizmet: {ad: 'Hizmet / tadilat sözleşmesi (müşteriyle)', alan: [['firma', 'Hizmeti veren'], ['musteri', 'Müşteri'], ['adres', 'İşin adresi'], ['is', 'Yapılacak işler', 1], ['bedel', 'Toplam bedel (₺, KDV dahil)'], ['pesinat', 'Peşinat (₺)'], ['bas', 'Başlangıç', 'date'], ['sure', 'Süre (gün)']],
      maddeler: v => [`KONU: ${v.adres} adresinde ${v.is} işlerinin yapılmasıdır.`, `BEDEL: Toplam bedel ${v.bedel} ₺'dir (KDV dahil). ${v.pesinat ? `${v.pesinat} ₺ peşin, kalan tutar iş tesliminde ödenir.` : 'Ödeme iş tesliminde yapılır.'}`,
        `SÜRE: İşe ${tarihYaz(v.bas)} tarihinde başlanır ve ${v.sure || '…'} gün içinde teslim edilir. Müşteriden kaynaklanan gecikmeler süreye eklenir.`, 'EK İŞLER: Sözleşmede yazmayan ek işler, yazılı onayla ve ayrıca fiyatlandırılarak yapılır.',
        'MALZEME: Kullanılacak malzemeler standartlara uygun ve faturalı olacaktır. Müşterinin özel seçtiği malzemelerin fiyat farkı müşteriye aittir.', 'GARANTİ: İşçilik 2 yıl, malzeme üretici garantisi süresince garantilidir. Kullanım hatasından doğan arızalar garanti dışıdır.',
        'TESLİM: İş bitince birlikte kontrol edilir ve teslim tutanağı imzalanır.', 'UYUŞMAZLIK: Uyuşmazlıklarda tüketici hakem heyetleri ve tüketici mahkemeleri yetkilidir.'],
      imza: v => [v.firma || 'Hizmeti veren', v.musteri || 'Müşteri']},
    malzeme: {ad: 'Malzeme alım sözleşmesi', alan: [['alici', 'Alıcı'], ['satici', 'Satıcı'], ['malzeme', 'Malzemeler ve miktarlar', 1], ['bedel', 'Toplam bedel (₺, KDV hariç)'], ['teslim', 'Teslim yeri'], ['tarih', 'Teslim tarihi', 'date'], ['odeme', 'Ödeme şekli', 0, 'Teslimden sonra 30 gün içinde havale']],
      maddeler: v => [`KONU: Aşağıdaki malzemelerin ${v.teslim} adresine teslimidir:\n${v.malzeme}`, `BEDEL: ${v.bedel} ₺ + KDV. Fiyatlar sözleşme süresince sabittir.`, `TESLİM: Malzemeler en geç ${tarihYaz(v.tarih)} tarihinde, nakliye ve indirme satıcıya ait olmak üzere teslim edilir.`,
        `ÖDEME: ${v.odeme}.`, 'KALİTE: Malzemeler TSE / CE belgeli ve şartnameye uygun olacaktır. Uygun olmayan malzeme satıcı tarafından bedelsiz değiştirilir.', 'GECİKME: Teslimde gecikme olursa alıcı, gecikilen her gün için bedelin binde 1\'i oranında ceza kesebilir.',
        'UYUŞMAZLIK: Alıcının bulunduğu yer mahkemeleri ve icra daireleri yetkilidir.'],
      imza: v => [v.alici || 'Alıcı', v.satici || 'Satıcı']}
  };
  function sozlesme(){
    ekran.innerHTML = ust('Sözleşme şablonları', 'Alanları doldur, yazdır veya PDF olarak kaydet.') + `<div class="izgara">${Object.entries(SABLON).map(([k, s]) => `<button class="secim" data-s="${k}"><b>${s.ad}</b></button>`).join('')}</div>
      <p class="not">Şablonlar genel örnektir; önemli işlerde avukata kontrol ettirin.</p></div>`;
    geriBagla();
    ekran.querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
      const S = SABLON[b.dataset.s], f = depo.al('firma', {}), on = depo.al('soz-' + b.dataset.s, {});
      const ilk = k => on[k] ?? ({isveren: f.ad, firma: f.ad, alici: f.ad}[k] || '');
      ekran.innerHTML = `<button class="geri">‹ Şablonlar</button><div class="kart"><h2>${S.ad}</h2>${S.alan.map(([k, a, t, v]) => `<label>${a}</label>${t === 1 ? `<textarea id="z_${k}" rows="4" style="width:100%">${kacis(ilk(k))}</textarea>` : `<input id="z_${k}" ${t === 'date' ? 'type="date"' : ''} value="${kacis(ilk(k) || v || (t === 'date' ? bugun() : ''))}">`}`).join('')}
        <div class="yanyana"><button class="dugme" id="zY">🖨 Yazdır / PDF</button></div></div>`;
      $('.geri').onclick = () => sozlesme();
      $('#zY').onclick = () => { const v = Object.fromEntries(S.alan.map(([k]) => [k, ekran.querySelector('#z_' + k).value.trim()])); depo.koy('soz-' + b.dataset.s, v);
        baski(S.ad.replace(/ \(.*\)$/, '').toLocaleUpperCase('tr'), `Tarih: ${tarihYaz(Date.now())}`, `<ol style="padding-left:18px;line-height:1.55">${S.maddeler(v).map(m => `<li style="margin-bottom:8px;white-space:pre-wrap">${kacis(m)}</li>`).join('')}</ol><p>İşbu sözleşme ${S.maddeler(v).length} maddeden ibaret olup iki nüsha olarak düzenlenmiş ve taraflarca okunarak imzalanmıştır.</p>`, S.imza(v)); };
    });
  }

  // Şantiye iş takibinden: sözleşmeyi kur/güncelle, bu ayın hakedişine kümülatif oranları yaz ve hakediş formunu aç
  async function hakedisAktar({id, ad, isveren, kalemler, miktar}){
    let s = (await VT.hepsi('sozlesme')).find(x => x.id === id);
    if (!s) s = YD ? {id, ad, isveren, kalemler: [], hakedisler: [], kdv: depo.al('vergiOran', 0), tevkifat: 0, stopaj: 0, teminat: 0, katilim: 0, avans: 0, zaman: Date.now()} : {id, ad, isveren, kalemler: [], hakedisler: [], kdv: 20, tevkifat: 1, stopaj: 5, teminat: 5, katilim: 1.5, avans: 0, zaman: Date.now()};
    const eski = s.kalemler; s.kalemler = kalemler; s.ad = ad; if (isveren) s.isveren = isveren;
    // kalem sırası değiştiyse önceki hakedişlerin miktarlarını ada göre eşle
    if (eski.length && eski.map(k => k.ad).join('|') !== kalemler.map(k => k.ad).join('|')) for (const h of s.hakedisler){ const m = {}; eski.forEach((k, i) => m[k.ad] = h.miktar[i]); h.miktar = kalemler.map(k => m[k.ad] || 0); }
    const ay = bugun().slice(0, 7), son = s.hakedisler[s.hakedisler.length - 1];
    let n; if (son && (son.tarih || '').slice(0, 7) === ay){ son.miktar = miktar.slice(); n = s.hakedisler.length - 1; }
    else { s.hakedisler.push({tarih: bugun(), miktar: miktar.slice(), avansMahsup: 0, kesintiler: []}); n = s.hakedisler.length - 1; }
    fiyatSabitle(s); await VT.koy('sozlesme', s); sozDetay(s); hkForm(s, n); toast(`${n + 1}. hakediş ilerlemeden dolduruldu`);
  }
  return {hakedisAktar, ana, ac: id => { const a = ARAC.find(x => x[0] === id); if (a[4] && !Paket.aktif) return kilit(a[2]); ({kdv, maas, hakedis, cari, cek, karzarar, sozlesme})[id](); }};
}

export const vtHazir = () => VT.ac(); // yedekten geri yüklemeden önce veritabanını uygulamanın şemasıyla oluşturur
