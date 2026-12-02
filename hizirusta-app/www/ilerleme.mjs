// SantiyeX — İş takibi (pursantajlı ilerleme), 29 Kasım 2026.
// Kalemler düzenlenebilir; her kalemin genel işteki payı (%) seçilir. Hücreye yüzde ya da yapılan daire sayısı girilir.
// Detaylı tablo: imalat yüzdesi (A), bölüm ve grup payı, katsayı, birim fiyat (götürü bedel × katsayı), imalat tutarı, grup ilerlemesi.
// Hesap TOKİ pursantaj tablolarındaki gibi: katsayı = bölüm payı × grup payı, imalat tutarı = A × birim fiyat.

const yeniId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* Hazır şablonlar: [grup, grup payı %, [[kalem, grup içindeki pay %], ...]] */
const SABLON = {
  toki: {ad: 'TOKİ elektrik pursantajı (blok ve daire)', mod: 'blok', gruplar: [
    ['Alçak gerilim şalt grubu', 11.74, [['Termik manyetik şalterler', 3.5], ['Anahtarlı otomatik sigortalar', 18.46], ['Kaçak akım röleleri', 10.51], ['Pano karkası', 67.53]]],
    ['Aydınlatma armatürleri', 7.07, [['Aydınlatma armatürleri', 100]]],
    ['Acil aydınlatma armatürleri ve kitleri', 0.83, [['Acil aydınlatma armatürleri ve kitleri montajı', 100]]],
    ['Acil yönlendirme armatürleri', 0.23, [['Acil yönlendirme armatürleri montajı', 100]]],
    ['Alçak gerilim kabloları', 6.93, [['Boş boru döşenmesi', 10], ['Besleme kabloları montajı', 80], ['Test ve devreye alma', 10]]],
    ['Aydınlatma ve priz sortileri', 43.65, [['Boş boru döşenmesi', 10], ['Aydınlatma sorti montajı', 24.77], ['Priz sorti montajı', 55.23], ['Test ve devreye alma', 10]]],
    ['Telefon-data sistemi', 7.28, [['Boş boru döşenmesi', 10], ['Telefon-data sortisi montajı', 25.16], ['Telefon-data kablolama', 13.54], ['Telefon-data dağıtım panoları', 41.3], ['Test ve devreye alma', 10]]],
    ['Yangın algılama ve ihbar', 9.5, [['Boş boru döşenmesi', 10], ['Yangın ihbar santrali montajı', 18.2], ['Dedektör montajı', 29.89], ['Yangın ihbar kornası montajı', 22.48], ['Yapısal kablolama', 9.43], ['Test ve devreye alma', 10]]],
    ['TV sistemi', 3.13, [['Boş boru döşenmesi', 10], ['TV santrali montajı', 24.04], ['TV sortisi montajı', 16.2], ['TV kablolama', 39.76], ['Test ve devreye alma', 10]]],
    ['İnterkom sistemi', 2.72, [['Boş boru döşenmesi', 10], ['Yapısal kablolama', 25.07], ['Santral montajı', 54.93], ['Test ve devreye alma', 10]]],
    ['Jeneratör', 0.62, [['Jeneratör', 100]]],
    ['Kablo tava tesisatı', 2.15, [['Kablo tava tesisatı', 100]]],
    ['Temel topraklama ve paratoner', 4.15, [['Temel topraklama montajı', 23.52], ['Yapısal kablolama ve topraklama', 66.48], ['Test ve devreye alma', 10]]]]},
  konut: {ad: 'Konut elektrik (daire sayımlı)', mod: 'blok', gruplar: [
    ['Topraklama', 1, [['Temel topraklama', 75], ['Kat topraklama', 15], ['Bina etrafı topraklama', 10]]],
    ['Boş boru, desant, kasa', 40, [['Boş boru', 40], ['Desant', 60]]],
    ['Kablo çekimi', 33, [['Daire içi zayıf akım', 30], ['Daire içi kuvvetli akım', 30], ['Kuvvet ve zayıf akım kolon', 30], ['Şaft tava', 10]]],
    ['Montaj işleri', 18, [['Anahtar priz montajı', 45], ['Sigorta montajı', 30], ['Zayıf akım ve yangın montajı', 25]]],
    ['Test ve teslim', 8, [['Test, ölçüm ve teslim', 100]]]]},
  elektrik: {ad: 'Elektrik (kat kat, basit)', mod: 'kat', gruplar: [['Elektrik', 100, [['Boru ve kutu montajı', 15], ['Kablo çekimi', 30], ['Buat ve kasalar', 10], ['Anahtar ve priz montajı', 15], ['Armatür montajı', 10], ['Pano montajı', 15], ['Test ve ölçüm', 5]]]]},
  insaat: {ad: 'Kaba inşaat', mod: 'kat', gruplar: [['Kaba inşaat', 100, [['Kalıp', 15], ['Demir', 15], ['Beton', 20], ['Duvar', 15], ['Sıva', 12], ['Şap', 8], ['Seramik', 8], ['Boya', 7]]]]},
  mekanik: {ad: 'Mekanik tesisat', mod: 'kat', gruplar: [['Mekanik', 100, [['Pis su tesisatı', 20], ['Temiz su tesisatı', 20], ['Isıtma tesisatı', 25], ['Vitrifiye montajı', 12], ['Radyatör montajı', 15], ['Basınç testi', 8]]]]},
  ince: {ad: 'İnce işler', mod: 'kat', gruplar: [['İnce işler', 100, [['Alçıpan', 15], ['Sıva', 15], ['Seramik', 15], ['Parke', 15], ['Kapı ve doğrama', 15], ['Boya', 20], ['Temizlik', 5]]]]}
};
const sablondan = k => SABLON[k].gruplar.flatMap(([g, gp, L]) => L.map(([ad, p]) => ({id: yeniId(), grup: g, ad, pay: Math.round(gp * p * 100) / 10000})));
const yuv = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;
const yz = x => '%' + yuv(x, x < 10 ? 2 : 1).toLocaleString('tr-TR');
const tl = x => (Math.round(x * 100) / 100).toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' ₺';

/* Değer yazma: her değişiklik geçmişe (kim, ne zaman, eski, yeni) ve ortak şantiye kuyruğuna girer */
let KIM = () => '';
export function degerYaz(I, h, v){
  const e = +I.deger[h] || 0; v = Math.max(0, Math.min(100, +v || 0)); if (e === v) return false;
  if (v) I.deger[h] = v; else delete I.deger[h];
  const t = Date.now(), k = KIM();
  (I.gecmis = I.gecmis || []).push({t, k, h, e, y: v}); if (I.gecmis.length > 3000) I.gecmis.splice(0, I.gecmis.length - 3000);
  (I._ops = I._ops || []).push({tip: 'd', h, v, t, k});
  return true;
}

/* Eski kayıt (½ / ✓) yeni yapıya çevrilir */
export function hazirla(s){
  if (s.ilr && s.ilr.surum === 2) return s.ilr;
  const isler = s.isler || [], pay = isler.length ? 100 / isler.length : 0;
  const kalemler = isler.map(ad => ({id: yeniId(), grup: '', ad, pay: yuv(pay, 4)}));
  const deger = {};
  for (const k in s.ilerleme || {}){ const [i, ...b] = k.split('|'); const km = kalemler[+i]; if (km) deger[km.id + '|' + b.join('|')] = s.ilerleme[k] === 2 ? 100 : 50; }
  return (s.ilr = {surum: 2, mod: 'kat', kalemler, deger, bedel: 0, daire: {}});
}
export function birimler(s){
  const I = hazirla(s);
  if (I.mod === 'blok') return s.bloklar.filter(b => b !== '' || s.bloklar.length === 1).map(b => ({ad: b || 'Bina', w: Math.max(1, +I.daire[b] || 1), daire: +I.daire[b] || 0}));
  return s.bloklar.flatMap(b => Array.from({length: s.kat}, (_, i) => ({ad: `${b}${b ? '-' : ''}${s.katAd ? s.katAd[i] : i + 1}`, w: 1})));
}
// Blok/kat adı değişince ilerleme, fotoğraf ve daire sayısı yeni ada taşınır (blok sayısı aynıysa sıraya göre eşlenir).
// Dönen: taşınan birim sayısı. Blok sayısı değiştiyse eşleme yapılmaz (hangi bloğun hangisi olduğu belirsiz).
export function birimAdTasi(s, eskiBloklar, eskiKat, eskiKatAd){
  const I = hazirla(s), yeniB = s.bloklar;
  if (!Array.isArray(eskiBloklar) || eskiBloklar.length !== yeniB.length) return 0;
  const katAdi = (b, i, ka) => `${b}${b ? '-' : ''}${ka ? ka[i] : i + 1}`, esle = {};
  eskiBloklar.forEach((o, i) => { const n = yeniB[i]; if (o === n) return;
    if (I.mod === 'blok') esle[o || 'Bina'] = n || 'Bina';
    else for (let j = 0; j < Math.min(eskiKat, s.kat); j++) esle[katAdi(o, j, eskiKatAd)] = katAdi(n, j, s.katAd); });
  if (!Object.keys(esle).length) return 0;
  const cevir = k => { const p = k.indexOf('|'); if (p < 0) return k; const b = k.slice(p + 1); return Object.hasOwn(esle, b) ? k.slice(0, p + 1) + esle[b] : k; };
  const tasi = o => { const y = {}; for (const k in o || {}) if (cevir(k) === k) y[k] = o[k]; for (const k in o || {}) if (cevir(k) !== k) y[cevir(k)] = o[k]; return y; };
  if (s.ortak){ // ekip paylaşımında değişiklik işlem olarak da gönderilir
    for (const [k, v] of Object.entries(I.deger)) if (cevir(k) !== k) { degerYaz(I, k, 0); degerYaz(I, cevir(k), v); }
  } else I.deger = tasi(I.deger);
  I.foto = tasi(I.foto);
  if (I.daire){ const d = {}; for (const k in I.daire){ const i = eskiBloklar.indexOf(k); d[i >= 0 ? yeniB[i] : k] = I.daire[k]; } I.daire = d; }
  I._yapi = true;
  return Object.keys(esle).length;
}
// kalemin imalat yüzdesi (A, 0–100): birimlerin ağırlıklı ortalaması (blokta daire sayısı)
export function kalemA(s, km, B = birimler(s)){
  const I = hazirla(s); let t = 0, w = 0;
  for (const b of B){ t += (+I.deger[km.id + '|' + b.ad] || 0) * b.w; w += b.w; }
  return w ? t / w : 0;
}
export function genel(s){
  const I = hazirla(s), B = birimler(s), top = I.kalemler.reduce((t, k) => t + (+k.pay || 0), 0);
  if (!top) return 0;
  return I.kalemler.reduce((t, k) => t + (+k.pay || 0) * kalemA(s, k, B), 0) / top;
}
function gruplar(I){
  const G = []; for (const k of I.kalemler){ let g = G.find(x => x.ad === (k.grup || '')); if (!g) G.push(g = {ad: k.grup || '', L: []}); g.L.push(k); }
  return G;
}

export function kur({perde, toast, kacis, baski, kaydet, wp, tarihYaz, excelYap, excelOku, hakedisAktar, fotoSec, kim, bildirimKur, ortak}){
  if (kim) KIM = kim;
  const saatYaz = t => new Date(t).toLocaleString('tr-TR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
  const degerYazi = v => !v ? 'boş' : v >= 100 ? '✓' : '%' + yuv(v, 1);
  const payTop = I => I.kalemler.reduce((t, k) => t + (+k.pay || 0), 0);

  /* ---------- ekran ---------- */
  function ekran(s, ic, kaydetS, gorunum = 'tablo'){
    const I = hazirla(s), B = birimler(s), G = gruplar(I), pt = payTop(I), gn = genel(s);
    const uyari = Math.abs(pt - 100) > 0.05 ? `<p class="not" style="color:var(--kotu);margin:6px 0 0">Kalem payları toplamı ${yz(pt)}; %100 olmalı. <a href="#" id="iDuz">Düzelt</a></p>` : '';
    const ust = `<div class="kart" style="padding:12px"><div style="display:flex;align-items:center;gap:8px"><div style="flex:1"><b style="font-size:20px">${yz(gn)}</b> <span class="not">genel ilerleme</span>${I.bedel ? `<div class="not" style="margin:2px 0 0">Yapılan imalat ${tl(I.bedel * gn / 100)} / ${tl(I.bedel)}</div>` : ''}</div>
        <button class="dugme ikincil" id="iAy" style="padding:8px 10px">⚙ Ayarlar</button></div>
      <div style="height:8px;background:var(--alan);border-radius:4px;overflow:hidden;margin-top:8px"><div style="height:100%;width:${Math.min(100, gn)}%;background:var(--iyi)"></div></div>${uyari}
      <div class="secenekler" style="grid-template-columns:repeat(3,1fr);gap:4px;margin-top:10px"><button data-g="tablo" class="${gorunum === 'tablo' ? 'on' : ''}" style="padding:8px 2px;font-size:12px">Takip tablosu</button><button data-g="detay" class="${gorunum === 'detay' ? 'on' : ''}" style="padding:8px 2px;font-size:12px">Detaylı tablo</button><button data-g="kalem" style="padding:8px 2px;font-size:12px">✎ Kalemler</button></div></div>`;
    const eskiK = ic.querySelector('.ilr-kaydir'), yerK = eskiK ? {x: eskiK.scrollLeft, y: eskiK.scrollTop, g: eskiK.dataset.g} : null, sayfaY = scrollY;
    ic.innerHTML = ust + (gorunum === 'detay' ? detayHtml(s) : tabloHtml(s, B, G));
    const yeniK = ic.querySelector('.ilr-kaydir'); // işlemden sonra tablo olduğu yerde kalsın, başa kaymasın
    if (yeniK){ yeniK.dataset.g = gorunum; if (yerK && yerK.g === gorunum){ yeniK.scrollLeft = yerK.x; yeniK.scrollTop = yerK.y; } }
    if (yerK) scrollTo(scrollX, sayfaY);
    const yenile = g => ekran(s, ic, kaydetS, g || gorunum);
    if (yeniK && gorunum === 'tablo'){ // iki başlık satırı varsa ikincisi birincinin altına yapışır
      const r1 = yeniK.querySelector('thead tr.ilr-g'); if (r1){ const y = r1.getBoundingClientRect().height + 3; yeniK.querySelectorAll('thead tr.ilr-k th').forEach(th => th.style.top = y + 'px'); } }
    aksamKur(s);
    if (ortak) ortak.izle(s, ic, () => { if (ic.isConnected) yenile(); });
    ic.querySelectorAll('[data-g]').forEach(b => b.onclick = () => b.dataset.g === 'kalem' ? kalemler(s, kaydetS, () => yenile()) : yenile(b.dataset.g));
    ic.querySelector('#iAy').onclick = () => ayarlar(s, kaydetS, () => yenile());
    const dz = ic.querySelector('#iDuz'); if (dz) dz.onclick = e => { e.preventDefault(); kalemler(s, kaydetS, () => yenile()); };
    if (gorunum === 'tablo'){
      let sustur = 0; // sürükleyip doldurduktan hemen sonra gelen dokunma hücreyi açmasın
      ic.querySelectorAll('[data-c]').forEach(td => td.onclick = () => { if (Date.now() < sustur) return; hucre(s, td.dataset.c, td.dataset.b, kaydetS, () => yenile()); });
      doldurmaBagla(ic.querySelector('table.ilr-tablo'), s, kaydetS, () => yenile(), () => { sustur = Date.now() + 500; });
      let thSustur = 0;
      ic.querySelectorAll('[data-km]').forEach(th => th.onclick = () => { if (Date.now() < thSustur) return; kalemDuzenle(s, th.dataset.km, kaydetS, () => yenile()); });
      sutunTasiBagla(ic.querySelector('table.ilr-tablo'), s, kaydetS, () => yenile(), () => { thSustur = Date.now() + 500; });
      ic.querySelector('#iEk').onclick = () => kalemDuzenle(s, null, kaydetS, () => yenile());
      const V = gorunumAl(I);
      ic.querySelector('#iGz').onclick = () => sutunSec(s, kaydetS, () => yenile());
      ic.querySelector('#iFb').onchange = async e => { V.bitmeyen = e.target.value === '1'; await kaydetS(true); yenile(); };
      const fg = ic.querySelector('#iFg'); if (fg) fg.onchange = async e => { V.grup = e.target.value; await kaydetS(true); yenile(); };
      ic.querySelector('#iFk').onchange = async e => { V.birim = e.target.value; await kaydetS(true); yenile(); };
      const pt2 = ic.querySelector('#iPay'); if (pt2) pt2.onclick = () => ortak && ortak.ekran(s, kaydetS, () => yenile());
    }
    ic.querySelector('#iYaz').onclick = () => yazdir(s);
    ic.querySelector('#iXl').onclick = () => excel(s);
    ic.querySelector('#iWp').onclick = () => wp(raporYazi(s));
    ic.querySelector('#iHk').onclick = () => hakedise(s);
  }
  // WhatsApp raporu: genel durum + bugün işaretlenenler (geçmişten)
  function raporYazi(s){
    const I = hazirla(s), B = birimler(s), G = gruplar(I), bas = new Date(); bas.setHours(0, 0, 0, 0);
    const son = {}; for (const g of (I.gecmis || [])) if (g.t >= bas.getTime() && g.h) son[g.h] = son[g.h] ? {...son[g.h], y: g.y} : {...g};
    const ad = h => { const [kid, ...bb] = h.split('|'), km = I.kalemler.find(k => k.id === kid); return km ? `${bb.join('|')} ${km.ad}` : ''; };
    const bugunL = Object.entries(son).filter(([h, g]) => g.e !== g.y && ad(h)).map(([h, g]) => `• ${ad(h)}: ${degerYazi(g.e)} → ${degerYazi(g.y)}`);
    return `${s.ad} — ilerleme (${tarihYaz(Date.now())})\nGenel: ${yz(genel(s))}\n` + (bugunL.length ? `\nBugün işaretlenenler (${bugunL.length}):\n${bugunL.slice(0, 40).join('\n')}${bugunL.length > 40 ? '\n…' : ''}\n` : '\nBugün işaretlenen hücre yok.\n') +
      '\n' + G.map(g => (g.ad ? g.ad + ': ' + yz(grupA(s, g, B)) + '\n' : '') + g.L.map(k => `  ${k.ad}: ${yz(kalemA(s, k, B))}`).join('\n')).join('\n');
  }
  // akşam raporu: telefona her gün seçilen saatte bildirim (önümüzdeki 7 gün kurulur)
  const kurulan = {};
  function aksamKur(s){
    const I = hazirla(s), A = I.aksam || (I.aksam = {acik: true, saat: '18:00'});
    if (!bildirimKur) return;
    const imza = s.id + A.acik + A.saat + new Date().toDateString(); if (kurulan[s.id] === imza) return; kurulan[s.id] = imza;
    const [hh, mm] = String(A.saat || '18:00').split(':').map(Number);
    for (let i = 0; i < 7; i++){ const t = new Date(); t.setDate(t.getDate() + i); t.setHours(hh || 18, mm || 0, 0, 0);
      const id = `ilr-${s.id}-${i}`;
      bildirimKur(id, A.acik && t.getTime() > Date.now() ? {baslik: 'Günlük ilerleme raporu', metin: `${s.ad}: bugünkü ilerlemeyi ekibine gönder. Şantiye → İlerleme → WhatsApp`, zaman: t.getTime()} : null); }
  }
  const gorunumAl = I => I.gorunum || (I.gorunum = {gizli: [], bitmeyen: false, grup: '', birim: ''});
  function sutunSec(s, kaydetS, sonra){
    const I = hazirla(s), V = gorunumAl(I);
    perde(`<h2>Sütunları göster / gizle</h2><p class="alt-baslik">İşaretli kalemler tabloda görünür. Gizlenen kalem hesaba katılmaya devam eder.</p>
      <div class="yanyana" style="margin:0 0 8px"><button class="dugme ikincil" id="sH">Hepsini seç</button><button class="dugme ikincil" id="sB">Hiçbirini seçme</button></div>
      <div style="max-height:52vh;overflow:auto">${gruplar(I).map(g => `${g.ad ? `<div class="not" style="margin:8px 0 2px;font-weight:700">${kacis(g.ad)}</div>` : ''}${g.L.map(k => `<label style="display:flex;gap:8px;align-items:center;padding:4px 0"><input type="checkbox" class="sK" data-k="${k.id}" style="width:auto" ${V.gizli.includes(k.id) ? '' : 'checked'}> ${kacis(k.ad)}</label>`).join('')}`).join('')}</div>
      <div class="yanyana"><button class="dugme tam" id="sK">Uygula</button></div>`, (p, kapat) => {
      const hep = v => p.querySelectorAll('.sK').forEach(x => x.checked = v);
      p.querySelector('#sH').onclick = () => hep(true); p.querySelector('#sB').onclick = () => hep(false);
      p.querySelector('#sK').onclick = async () => { V.gizli = [...p.querySelectorAll('.sK')].filter(x => !x.checked).map(x => x.dataset.k); await kaydetS(true); kapat(); sonra(); };
    });
  }
  const grupA = (s, g, B) => { const p = g.L.reduce((t, k) => t + (+k.pay || 0), 0); return p ? g.L.reduce((t, k) => t + (+k.pay || 0) * kalemA(s, k, B), 0) / p : 0; };
  const altDugmeler = `<div class="yanyana" style="flex-wrap:wrap"><button class="dugme ikincil" id="iYaz">🖨 Yazdır / PDF</button><button class="dugme ikincil" id="iXl">📊 Excel</button><button class="dugme ikincil" id="iWp">WhatsApp</button><button class="dugme" id="iHk">💵 Hakedişe aktar</button></div>`;

  function hucreGor(I, km, b){
    const v = +I.deger[km.id + '|' + b.ad] || 0, fs = ((I.foto || {})[km.id + '|' + b.ad] || []).length;
    const renk = v >= 100 ? '#c9efd6' : v > 0 ? '#ffe3b3' : 'var(--alan)';
    const yazi = v >= 100 ? '✓' : v > 0 ? (I.mod === 'blok' && b.daire ? `${yuv(b.daire * v / 100, 1)}/${b.daire}` : '%' + yuv(v, 1)) : '';
    return `<td data-c="${km.id}" data-b="${kacis(b.ad)}" style="background:${renk};text-align:center;height:40px;min-width:64px;border-radius:6px;cursor:pointer;font-weight:600;position:relative">${yazi}${fs ? `<span style="position:absolute;top:1px;right:3px;font-size:9px;opacity:.8">📷${fs > 1 ? fs : ''}</span>` : ''}</td>`;
  }
  function tabloHtml(s, B0, G0){
    const I = hazirla(s), V = gorunumAl(I), dv = (k, b) => +I.deger[k.id + '|' + b.ad] || 0;
    let Ks = G0.flatMap(g => g.L).filter(k => !V.gizli.includes(k.id) && (!V.grup || (k.grup || '') === V.grup));
    let B = B0.filter(b => !V.birim || b.ad === V.birim);
    if (V.bitmeyen){ B = B.filter(b => Ks.some(k => dv(k, b) < 100)); Ks = Ks.filter(k => B.some(b => dv(k, b) < 100)); }
    const G = []; for (const k of Ks){ let g = G.find(x => x.ad === (k.grup || '')); if (!g) G.push(g = {ad: k.grup || '', L: []}); g.L.push(k); }
    const gAdlari = [...new Set(G0.map(g => g.ad).filter(Boolean))], suzuldu = V.gizli.length || V.bitmeyen || V.grup || V.birim;
    const yap = 'position:sticky;top:0;z-index:2;background:var(--kart)', kose = 'position:sticky;left:0;top:0;z-index:3;background:var(--kart)';
    const sec = 'padding:6px 4px;font-size:12px;border-radius:8px;border:1px solid var(--cizgi, #ddd);background:var(--kart);max-width:34%';
    return `<div class="kart"><p class="not" style="margin:0 0 8px">Hücreye dokun: yüzde, daire sayısı ya da fotoğraf gir. Hücreye basılı tutup sürükle: aynı değer sürüklediğin bütün hücrelere dolar. Kalem başlığına dokun: adını ve payını değiştir; basılı tutup sürükle: sütunun yerini değiştir.</p>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 8px">
        <button class="dugme ikincil" id="iGz" style="padding:6px 10px;font-size:12px">👁 Sütunlar${V.gizli.length ? ` (${V.gizli.length} gizli)` : ''}</button>
        <select id="iFb" style="${sec}"><option value="0">Hepsi</option><option value="1" ${V.bitmeyen ? 'selected' : ''}>Yalnız bitmeyenler</option></select>
        ${gAdlari.length ? `<select id="iFg" style="${sec}"><option value="">Bütün gruplar</option>${gAdlari.map(a => `<option ${V.grup === a ? 'selected' : ''}>${kacis(a)}</option>`).join('')}</select>` : ''}
        <select id="iFk" style="${sec}"><option value="">${I.mod === 'blok' ? 'Bütün bloklar' : 'Bütün katlar'}</option>${B0.map(b => `<option ${V.birim === b.ad ? 'selected' : ''}>${kacis(b.ad)}</option>`).join('')}</select>
        ${ortak ? `<button class="dugme ikincil" id="iPay" style="padding:6px 10px;font-size:12px">${s.ortak ? '👥 Ekip: ' + kacis(s.ortak.kod) : '👥 Ekiple paylaş'}</button>` : ''}
      </div>${suzuldu ? '<p class="not" style="margin:-2px 0 6px;color:#b45309">Süzgeç açık: bazı satır ya da sütunlar gizli. Genel ilerleme bütün tabloya göre hesaplanır.</p>' : ''}
      ${!Ks.length || !B.length ? '<p class="not" style="padding:16px;text-align:center">Gösterilecek hücre yok. Süzgeci değiştir.</p>' : ''}
      <div class="ilr-kaydir" style="overflow:auto;-webkit-overflow-scrolling:touch;max-height:70vh;overscroll-behavior:contain"><table class="pt ilr-tablo" style="border-collapse:separate;border-spacing:3px;font-size:12px;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none">
      <thead>${G.some(g => g.ad) ? `<tr class="ilr-g"><th style="${kose}"></th>${G.map(g => `<th colspan="${g.L.length}" style="${yap};padding:0"><div style="background:#e8f0fe;border-radius:6px;padding:4px;font-size:11px">${kacis(g.ad || '—')} <span class="not">${yz(g.L.reduce((t, k) => t + (+k.pay || 0), 0))}</span></div></th>`).join('')}<th style="${yap}"></th></tr>` : ''}
      <tr class="ilr-k"><th style="${kose};text-align:left">${I.mod === 'blok' ? 'Blok' : 'Kat'}</th>${Ks.map(k => `<th data-km="${k.id}" style="${yap};min-width:70px;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;font-weight:600;vertical-align:bottom;cursor:pointer">${kacis(k.ad)}<div class="not" style="margin:2px 0 0;font-weight:400">pay ${yz(+k.pay || 0)}<br><b>${yz(kalemA(s, k, B0))}</b></div></th>`).join('')}<th style="${yap}"><button class="dugme ikincil" id="iEk" style="padding:6px 10px">+</button></th></tr></thead>
      <tbody>${B.map(b => `<tr><th style="position:sticky;left:0;z-index:1;background:var(--kart);text-align:left;white-space:nowrap">${kacis(b.ad)}${I.mod === 'blok' && b.daire ? `<div class="not" style="margin:0;font-weight:400">${b.daire} daire</div>` : ''}</th>${Ks.map(k => hucreGor(I, k, b)).join('')}<td></td></tr>`).join('')}</tbody></table></div>
      ${altDugmeler}</div>`;
  }
  // Excel'deki pursantaj tablosu
  function satirlar(s){
    const I = hazirla(s), B = birimler(s), G = gruplar(I), pt = payTop(I) || 1, bedel = +I.bedel || 0;
    const R = [];
    for (const g of G){
      const gp = g.L.reduce((t, k) => t + (+k.pay || 0), 0) / pt;
      g.L.forEach((k, j) => { const A = kalemA(s, k, B) / 100, kat = (+k.pay || 0) / pt, bolum = gp ? kat / gp : 0;
        R.push({grup: g.ad, ilk: j === 0, n: g.L.length, k, B: B.map(b => (+I.deger[k.id + '|' + b.ad] || 0) / 100), A, bolum, gp, kat, fiyat: kat * bedel, tutar: A * kat * bedel, gA: grupA(s, g, B) / 100}); });
    }
    return {R, B, bedel, top: R.reduce((t, r) => t + r.tutar, 0)};
  }
  function detayHtml(s){
    const {R, B, bedel, top} = satirlar(s), p = x => '%' + yuv(x * 100, 2).toLocaleString('tr-TR');
    return `<div class="kart"><p class="not" style="margin:0 0 8px">${bedel ? 'Götürü bedel ' + tl(bedel) : 'Tutarları görmek için ⚙ Ayarlar\'dan götürü bedeli gir.'}</p>
      <div class="ilr-kaydir" style="overflow:auto;-webkit-overflow-scrolling:touch"><table class="pt" style="font-size:11px;border-collapse:collapse;white-space:nowrap">
      <thead><tr style="background:#e8f0fe"><th style="text-align:left">İmalat grubu</th><th style="text-align:left">İmalatın adı</th>${B.map(b => `<th>${kacis(b.ad)}</th>`).join('')}<th>İmalat % (A)</th><th>Bölüm payı (B)</th><th>Grup payı (C)</th><th>Katsayı D=B×C</th>${bedel ? '<th>Birim fiyat E</th><th>İmalat tutarı F=A×E</th>' : ''}<th>Grup ilerleme</th></tr></thead>
      <tbody>${R.map(r => `<tr>${r.ilk ? `<td rowspan="${r.n}" style="background:#f3f7ff;font-weight:600;white-space:normal;min-width:110px">${kacis(r.grup || '—')}</td>` : ''}<td style="white-space:normal;min-width:140px">${kacis(r.k.ad)}</td>${r.B.map(v => `<td style="text-align:center;${v > 0 ? 'background:#fff6c8' : ''}">${v ? p(v) : ''}</td>`).join('')}
        <td style="text-align:right">${p(r.A)}</td><td style="text-align:right">${p(r.bolum)}</td>${r.ilk ? `<td rowspan="${r.n}" style="text-align:right;background:#fff6c8">${p(r.gp)}</td>` : ''}<td style="text-align:right">${yuv(r.kat, 6).toLocaleString('tr-TR')}</td>${bedel ? `<td style="text-align:right">${tl(r.fiyat)}</td><td style="text-align:right">${tl(r.tutar)}</td>` : ''}${r.ilk ? `<td rowspan="${r.n}" style="text-align:right;font-weight:600">${p(r.gA)}</td>` : ''}</tr>`).join('')}
      <tr style="background:#e8f0fe;font-weight:700"><td colspan="${2 + B.length}">Toplam</td><td style="text-align:right">${p(genel(s) / 100)}</td><td></td><td></td><td style="text-align:right">${yuv(R.reduce((t, r) => t + r.kat, 0), 4).toLocaleString('tr-TR')}</td>${bedel ? `<td style="text-align:right">${tl(bedel)}</td><td style="text-align:right">${tl(top)}</td>` : ''}<td></td></tr></tbody></table></div>
      ${altDugmeler}</div>`;
  }

  /* ---------- parmağın üstünde küçük etiket: hangi kat, hangi kalem ---------- */
  function etiket(x, y, yazi){
    let d = document.querySelector('.ilr-etiket');
    if (!yazi){ if (d){ clearTimeout(d._t); d._t = setTimeout(() => d.remove(), 900); } return; }
    if (!d){ d = document.createElement('div'); d.className = 'ilr-etiket'; d.style.cssText = 'position:fixed;z-index:80;pointer-events:none;background:#1f2937;color:#fff;border-radius:10px;padding:5px 9px;font-size:12px;font-weight:600;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.25);transform:translate(-50%,-100%);max-width:80vw;overflow:hidden;text-overflow:ellipsis'; document.body.appendChild(d); }
    clearTimeout(d._t); d.textContent = yazi;
    const w = d.offsetWidth || 120; d.style.left = Math.max(w / 2 + 8, Math.min(innerWidth - w / 2 - 8, x)) + 'px'; d.style.top = Math.max(40, y - 34) + 'px';
  }
  const hucreAdi = (I, td) => { const km = I.kalemler.find(k => k.id === td.dataset.c); return `${td.dataset.b} · ${km ? km.ad : ''}`; };

  /* ---------- kalem başlığına basılı tut + sürükle: sütunun yerini değiştir ---------- */
  function sutunTasiBagla(tablo, s, kaydetS, sonra, tiklamaSustur){
    if (!tablo) return;
    const I = hazirla(s), kap = tablo.closest('.ilr-kaydir');
    let kaynak = null, hedef = null, zaman = null, aktif = false, x0 = 0, y0 = 0, kay = null;
    const boya = () => tablo.querySelectorAll('th[data-km]').forEach(th => { th.style.outline = th === kaynak ? '2px dashed #f59e0b' : th === hedef ? '2px solid #f59e0b' : ''; th.style.opacity = th === kaynak ? '.55' : ''; });
    const kenarKaydir = x => { clearInterval(kay); kay = null; if (!kap) return; const r = kap.getBoundingClientRect(), d = x < r.left + 40 ? -12 : x > r.right - 40 ? 12 : 0; if (d) kay = setInterval(() => { kap.scrollLeft += d; }, 30); };
    const bitir = async () => {
      clearTimeout(zaman); clearInterval(kay); kay = null; etiket();
      if (!aktif){ kaynak = null; return; }
      aktif = false; tiklamaSustur();
      const a = kaynak, b = hedef; kaynak = hedef = null; boya();
      if (!a || !b || a === b) return;
      const km = I.kalemler.find(k => k.id === a.dataset.km), hk = I.kalemler.find(k => k.id === b.dataset.km); if (!km || !hk) return;
      const eskiSira = I.kalemler.slice(), eskiGrup = km.grup;
      const i = I.kalemler.indexOf(km); I.kalemler.splice(i, 1);
      const j = I.kalemler.indexOf(hk); I.kalemler.splice(i <= j ? j + 1 : j, 0, km); // sağa taşırken hedefin sağına, sola taşırken soluna
      km.grup = hk.grup; I._yapi = true;
      await kaydetS(); sonra();
      geriAl(`"${km.ad}" taşındı`, async () => { I.kalemler = eskiSira; km.grup = eskiGrup; I._yapi = true; await kaydetS(); sonra(); });
    };
    const basla = (th, x, y) => { kaynak = hedef = th; x0 = x; y0 = y; clearTimeout(zaman);
      zaman = setTimeout(() => { aktif = true; try { navigator.vibrate && navigator.vibrate(15); } catch(e){} boya(); etiket(x, y, 'Sütunu taşı: ' + th.firstChild.textContent.trim()); }, 400); };
    const tasi = (x, y, e) => {
      if (!kaynak) return;
      if (!aktif){ if (Math.abs(x - x0) > 10 || Math.abs(y - y0) > 10){ clearTimeout(zaman); kaynak = null; } return; }
      if (e && e.cancelable) e.preventDefault();
      kenarKaydir(x);
      const el = document.elementFromPoint(x, y), th = el && el.closest && (el.closest('th[data-km]') || (el.closest('td[data-c]') && tablo.querySelector(`th[data-km="${el.closest('td[data-c]').dataset.c}"]`)));
      if (th && tablo.contains(th) && th !== hedef){ hedef = th; boya(); }
      etiket(x, y, hedef && hedef !== kaynak ? '→ ' + hedef.firstChild.textContent.trim() : 'Sütunu taşı: ' + kaynak.firstChild.textContent.trim());
    };
    tablo.addEventListener('touchstart', e => { const th = e.target.closest('th[data-km]'); if (th && e.touches.length === 1) basla(th, e.touches[0].clientX, e.touches[0].clientY); }, {passive: true});
    tablo.addEventListener('touchmove', e => { const t = e.touches[0]; tasi(t.clientX, t.clientY, e); }, {passive: false});
    tablo.addEventListener('touchend', () => bitir()); tablo.addEventListener('touchcancel', () => { aktif = false; bitir(); });
    tablo.addEventListener('mousedown', e => { const th = e.target.closest('th[data-km]'); if (th) basla(th, e.clientX, e.clientY); });
    if (sutunTasiBagla.fare) sutunTasiBagla.fare.abort();
    const ac = sutunTasiBagla.fare = new AbortController();
    addEventListener('mousemove', e => tasi(e.clientX, e.clientY, e), {signal: ac.signal}); addEventListener('mouseup', () => bitir(), {signal: ac.signal});
  }

  /* ---------- basılı tut + sürükle: Excel'deki gibi doldurma ---------- */
  function doldurmaBagla(tablo, s, kaydetS, sonra, tiklamaSustur){
    if (!tablo) return;
    const I = hazirla(s), hucreler = [...tablo.querySelectorAll('td[data-c]')];
    const yer = td => ({r: td.parentElement.rowIndex, k: [...td.parentElement.querySelectorAll('td[data-c]')].indexOf(td)});
    let bas = null, son = null, zaman = null, aktif = false, x0 = 0, y0 = 0, secili = [];
    const isaretle = () => {
      secili.forEach(td => { td.style.outline = ''; td.style.boxShadow = ''; });
      if (!bas || !son) return;
      const a = yer(bas), b = yer(son), r1 = Math.min(a.r, b.r), r2 = Math.max(a.r, b.r), k1 = Math.min(a.k, b.k), k2 = Math.max(a.k, b.k);
      secili = hucreler.filter(td => { const p = yer(td); return p.r >= r1 && p.r <= r2 && p.k >= k1 && p.k <= k2; });
      secili.forEach(td => { td.style.outline = '2px solid var(--ana, #f59e0b)'; td.style.boxShadow = 'inset 0 0 0 999px rgba(245,158,11,.18)'; });
    };
    let sx = 0, sy = 0;
    const yazEtiket = () => { if (!bas) return etiket(); const n = secili.length; etiket(sx, sy, n > 1 ? `${bas.dataset.b} → ${son.dataset.b} · ${n} hücre` : hucreAdi(I, son || bas)); };
    const kap = tablo.closest('.ilr-kaydir'); let kay = null;
    const kenar = (x, y) => { clearInterval(kay); kay = null; if (!kap) return; const r = kap.getBoundingClientRect(), dx = x < r.left + 36 ? -12 : x > r.right - 36 ? 12 : 0, dy = y < r.top + 30 ? -12 : y > r.bottom - 30 ? 12 : 0; if (dx || dy) kay = setInterval(() => { kap.scrollLeft += dx; kap.scrollTop += dy; }, 30); };
    const bitir = async () => {
      clearTimeout(zaman); zaman = null; etiket(); clearInterval(kay); kay = null;
      if (!aktif){ bas = null; return; }
      aktif = false; tiklamaSustur();
      const v = +I.deger[bas.dataset.c + '|' + bas.dataset.b] || 0, eski = {};
      const L = secili.filter(td => td !== bas);
      secili.forEach(td => { td.style.outline = ''; td.style.boxShadow = ''; }); secili = []; bas = son = null;
      if (!L.length) return;
      for (const td of L){ const h = td.dataset.c + '|' + td.dataset.b; eski[h] = I.deger[h]; degerYaz(I, h, v); }
      await kaydetS(); sonra();
      geriAl(`${L.length} hücre ${v ? (v >= 100 ? '✓ tamamlandı' : '%' + yuv(v, 1) + ' dolduruldu') : 'temizlendi'}`, async () => { for (const [h, x] of Object.entries(eski)) degerYaz(I, h, x || 0); await kaydetS(); sonra(); });
    };
    const basla = (td, x, y) => { bas = son = td; x0 = sx = x; y0 = sy = y; clearTimeout(zaman); etiket(x, y, hucreAdi(I, td));
      zaman = setTimeout(() => { aktif = true; try { navigator.vibrate && navigator.vibrate(15); } catch(e){} isaretle(); yazEtiket(); }, 350); };
    const tasi = (x, y, e) => {
      if (!bas) return;
      if (!aktif){ if (Math.abs(x - x0) > 10 || Math.abs(y - y0) > 10){ clearTimeout(zaman); bas = null; etiket(); } return; } // basılı tutmadan kaydırırsa normal kaydırma
      if (e && e.cancelable) e.preventDefault();
      sx = x; sy = y; kenar(x, y);
      const el = document.elementFromPoint(x, y), td = el && el.closest && el.closest('td[data-c]');
      if (td && tablo.contains(td) && td !== son){ son = td; isaretle(); }
      yazEtiket();
    };
    tablo.addEventListener('touchstart', e => { const td = e.target.closest('td[data-c]'); if (td && e.touches.length === 1) basla(td, e.touches[0].clientX, e.touches[0].clientY); }, {passive: true});
    tablo.addEventListener('touchmove', e => { const t = e.touches[0]; tasi(t.clientX, t.clientY, e); }, {passive: false});
    tablo.addEventListener('touchend', () => bitir()); tablo.addEventListener('touchcancel', () => { aktif = false; bitir(); });
    tablo.addEventListener('contextmenu', e => e.preventDefault());
    tablo.addEventListener('mousedown', e => { const td = e.target.closest('td[data-c]'); if (td) basla(td, e.clientX, e.clientY); });
    if (doldurmaBagla.fare) doldurmaBagla.fare.abort(); // önceki çizimin fare dinleyicileri bırakılır
    const ac = doldurmaBagla.fare = new AbortController();
    addEventListener('mousemove', e => tasi(e.clientX, e.clientY, e), {signal: ac.signal}); addEventListener('mouseup', () => bitir(), {signal: ac.signal});
  }
  function geriAl(yazi, geri){
    document.querySelectorAll('.ilr-geri').forEach(x => x.remove());
    const d = document.createElement('div'); d.className = 'ilr-geri';
    d.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(84px + env(safe-area-inset-bottom));z-index:70;background:#1f2937;color:#fff;border-radius:14px;padding:10px 12px 10px 16px;display:flex;gap:12px;align-items:center;font-size:14px;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:92vw';
    d.innerHTML = `<span>${kacis(yazi)}</span><button style="background:#f59e0b;color:#111;border:0;border-radius:10px;padding:6px 12px;font-weight:700">Geri al</button>`;
    d.querySelector('button').onclick = () => { d.remove(); geri(); };
    document.body.appendChild(d); setTimeout(() => d.remove(), 6000);
  }

  /* ---------- hücre girişi ---------- */
  function hucre(s, kmId, bAd, kaydetS, sonra){
    const I = hazirla(s), km = I.kalemler.find(k => k.id === kmId), B = birimler(s), b = B.find(x => x.ad === bAd); if (!km || !b) return;
    const anah = kmId + '|' + bAd, v = +I.deger[anah] || 0, daireli = I.mod === 'blok' && b.daire;
    perde(`<h2 style="margin-bottom:2px">${kacis(km.ad)}</h2><p class="alt-baslik">${kacis(b.ad)}${daireli ? ` · ${b.daire} daire` : ''}</p>
      <div class="secenekler" style="grid-template-columns:repeat(4,1fr);gap:6px">${[0, 25, 50, 75, 85, 90, 98, 100].map(x => `<button data-v="${x}" class="${x === v ? 'on' : ''}">${x === 100 ? '✓ %100' : '%' + x}</button>`).join('')}</div>
      <div class="satir"><div><label>Yüzde</label><input id="hY" type="number" inputmode="decimal" min="0" max="100" step="any" value="${v || ''}"></div>${daireli ? `<div><label>Yapılan daire</label><input id="hD" type="number" inputmode="decimal" min="0" max="${b.daire}" step="any" value="${v ? yuv(b.daire * v / 100, 2) : ''}"></div>` : ''}</div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="hSat" style="width:auto"> Bu ${I.mod === 'blok' ? 'bloğun' : 'katın'} bütün kalemlerine uygula</label>
      <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="hSut" style="width:auto"> Bu kalemin bütün ${I.mod === 'blok' ? 'bloklarına' : 'katlarına'} uygula</label>
      <div class="yanyana"><button class="dugme tam" id="hK">Kaydet</button></div>
      ${fotoSec ? `<label style="margin-top:12px">Fotoğraflar</label><div id="hF" style="display:flex;flex-wrap:wrap;gap:8px;margin:4px 0"></div>
      <div class="yanyana" style="margin-top:4px"><button class="dugme ikincil" id="hFc">📷 Çek</button><button class="dugme ikincil" id="hFg">🖼 Galeriden</button></div>` : ''}
      <label style="margin-top:12px">Geçmiş</label><div id="hG" class="not" style="margin:2px 0;line-height:1.6">${gecmisHtml(I, anah)}</div>`, (p, kapat) => {
      const F = () => (I.foto = I.foto || {})[anah] || (I.foto[anah] = []);
      const fotoCiz = () => { const k = p.querySelector('#hF'); if (!k) return; k.innerHTML = F().map((f, i) => `<span style="position:relative;display:inline-block"><img data-fb="${i}" src="${f.u}" style="width:84px;height:63px;object-fit:cover;border-radius:6px"><button data-fs="${i}" style="position:absolute;top:-6px;right:-6px;border:0;border-radius:50%;width:22px;height:22px;background:var(--kotu);color:#fff;font-size:12px">×</button></span>`).join('') || '<span class="not">Henüz fotoğraf yok.</span>';
        k.querySelectorAll('[data-fs]').forEach(b => b.onclick = async () => { const f = F().splice(+b.dataset.fs, 1)[0]; if (!F().length) delete I.foto[anah]; (I._ops = I._ops || []).push({tip: 'fs', h: anah, id: f.id}); gecmisEkle(I, anah, 'fotoğraf silindi'); await kaydetS(); fotoCiz(); sonra(); });
        k.querySelectorAll('[data-fb]').forEach(im => im.onclick = () => { const w = open(''); if (w) w.document.write(`<img src="${F()[+im.dataset.fb].u}" style="max-width:100%">`); }); };
      const fotoEkle = async L => { for (const u of L){ const f = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), u, t: Date.now(), k: KIM()}; F().push(f); (I._ops = I._ops || []).push({tip: 'f', h: anah, ...f}); gecmisEkle(I, anah, 'fotoğraf eklendi'); }
        if (L.length){ await kaydetS(); fotoCiz(); p.querySelector('#hG').innerHTML = gecmisHtml(I, anah); sonra(); } };
      if (fotoSec){ fotoCiz(); p.querySelector('#hFc').onclick = async () => fotoEkle(await fotoSec(false, true)); p.querySelector('#hFg').onclick = async () => fotoEkle(await fotoSec(true)); }
      const y = p.querySelector('#hY'), d = p.querySelector('#hD');
      if (d){ d.oninput = () => { y.value = d.value === '' ? '' : yuv(Math.min(100, (+d.value || 0) / b.daire * 100), 4); }; y.oninput = () => { d.value = y.value === '' ? '' : yuv(b.daire * (+y.value || 0) / 100, 2); }; }
      const yaz = async x => {
        x = Math.max(0, Math.min(100, +x || 0));
        const hedef = [];
        const sat = p.querySelector('#hSat').checked, sut = p.querySelector('#hSut').checked;
        const kmL = sat ? I.kalemler.map(k => k.id) : [kmId], bL = sut ? B.map(z => z.ad) : [bAd];
        for (const k of kmL) for (const bb of bL) hedef.push(k + '|' + bb);
        for (const h of hedef) degerYaz(I, h, x);
        await kaydetS(); kapat(); sonra();
      };
      p.querySelectorAll('[data-v]').forEach(bt => bt.onclick = () => yaz(bt.dataset.v));
      p.querySelector('#hK').onclick = () => yaz(y.value);
    });
  }

  function gecmisEkle(I, h, olay){ (I.gecmis = I.gecmis || []).push({t: Date.now(), k: KIM(), h, olay}); }
  function gecmisHtml(I, h){
    const L = (I.gecmis || []).filter(g => g.h === h).slice(-12).reverse();
    return L.map(g => `${saatYaz(g.t)}${g.k ? ' · ' + kacis(g.k) : ''} · ${g.olay ? kacis(g.olay) : `${degerYazi(g.e)} → <b>${degerYazi(g.y)}</b>`}`).join('<br>') || 'Henüz değişiklik yok.';
  }

  /* ---------- kalem düzenleme ---------- */
  function kalemDuzenle(s, id, kaydetS, sonra){
    const I = hazirla(s), yeni = !id, km = yeni ? {id: yeniId(), grup: (I.kalemler[I.kalemler.length - 1] || {}).grup || '', ad: '', pay: 0} : I.kalemler.find(k => k.id === id);
    const gruplarL = [...new Set(I.kalemler.map(k => k.grup).filter(Boolean))];
    const gp = I.kalemler.filter(k => k.grup === km.grup).reduce((t, k) => t + (+k.pay || 0), 0);
    perde(`<h2>${yeni ? 'Yeni iş kalemi' : 'İş kalemi'}</h2>
      <label>Kalem adı</label><input id="kA" value="${kacis(km.ad)}" placeholder="Örn. Priz sorti montajı">
      <label>Grup (isteğe bağlı)</label><input id="kG" list="kGL" value="${kacis(km.grup)}" placeholder="Örn. Aydınlatma ve priz sortileri"><datalist id="kGL">${gruplarL.map(g => `<option value="${kacis(g)}">`).join('')}</datalist>
      <label>Genel işin yüzde kaçı?</label><input id="kP" type="number" inputmode="decimal" step="any" value="${km.pay || ''}" placeholder="Örn. 12,5">
      <p class="not">Şu an kalemler toplamı ${yz(payTop(I))}${km.grup ? ` · "${kacis(km.grup)}" grubu ${yz(gp)}` : ''}. Hepsi birlikte %100 olmalı.</p>
      ${yeni ? '' : `<div class="yanyana"><button class="dugme ikincil" id="kSol">◀ Sola</button><button class="dugme ikincil" id="kSag">Sağa ▶</button></div>`}
      <div class="yanyana"><button class="dugme" id="kK">Kaydet</button>${yeni ? '' : '<button class="dugme ikincil" id="kS" style="color:var(--kotu)">Sil</button>'}</div>`, (p, kapat) => {
      const oku = () => { km.ad = p.querySelector('#kA').value.trim(); km.grup = p.querySelector('#kG').value.trim(); km.pay = Math.max(0, +String(p.querySelector('#kP').value).replace(',', '.') || 0); };
      p.querySelector('#kK').onclick = async () => { oku(); if (!km.ad) return toast('Kalem adını yaz'); if (yeni) I.kalemler.push(km); I._yapi = true; await kaydetS(); kapat(); sonra(); };
      if (!yeni){
        const tasi = async d => { oku(); const i = I.kalemler.indexOf(km), j = i + d; if (j < 0 || j >= I.kalemler.length) return; I.kalemler.splice(i, 1); I.kalemler.splice(j, 0, km); I._yapi = true; await kaydetS(); kapat(); sonra(); };
        p.querySelector('#kSol').onclick = () => tasi(-1); p.querySelector('#kSag').onclick = () => tasi(1);
        p.querySelector('#kS').onclick = () => perde(`<h2>Kalem silinsin mi?</h2><p class="alt-baslik">"${kacis(km.ad)}" ve bu kaleme girilen ilerlemeler silinir.</p><div class="yanyana"><button class="dugme" id="eS" style="background:var(--kotu)">Sil</button><button class="dugme ikincil" id="eV">Vazgeç</button></div>`, (q, k2) => {
          q.querySelector('#eV').onclick = k2;
          q.querySelector('#eS').onclick = async () => { I.kalemler = I.kalemler.filter(k => k !== km); for (const a in I.deger) if (a.startsWith(km.id + '|')) delete I.deger[a]; I._yapi = true; await kaydetS(); k2(); kapat(); sonra(); }; });
      }
    });
  }
  // bütün kalemler tek ekranda: ad, grup, pay; eşit dağıt, %100'e oranla, şablon, Excel'den al
  function kalemler(s, kaydetS, sonra){
    const I = hazirla(s);
    let L = I.kalemler.map(k => ({...k}));
    const satir = (k, i) => `<tr data-i="${i}"><td><input class="kG" value="${kacis(k.grup)}" placeholder="Grup" style="width:110px"></td><td><input class="kA" value="${kacis(k.ad)}" style="min-width:150px"></td><td><input class="kP" inputmode="decimal" value="${k.pay || ''}" style="width:64px"></td><td><button class="dugme ikincil kS" style="padding:4px 8px">✕</button></td></tr>`;
    perde(`<h2>İş kalemleri ve payları</h2><p class="alt-baslik">Her kalemin genel işin yüzde kaçı olduğunu yaz. Grup adı aynı olan kalemler birlikte gösterilir.</p>
      <div class="secenekler" style="grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px"><button id="kSab">📋 Hazır şablon</button><button id="kXl">📊 Excel'den al</button></div>
      <div style="overflow:auto;max-height:46vh"><table class="pt" style="font-size:12px"><thead><tr><th>Grup</th><th>Kalem</th><th>Pay %</th><th></th></tr></thead><tbody id="kL"></tbody></table></div>
      <p class="not" id="kT" style="margin:6px 0"></p>
      <div class="yanyana" style="flex-wrap:wrap"><button class="dugme ikincil" id="kE">+ Kalem</button><button class="dugme ikincil" id="kEs">Eşit dağıt</button><button class="dugme ikincil" id="kOr">%100'e oranla</button></div>
      <div class="yanyana"><button class="dugme tam" id="kK">Kaydet</button></div>`, (p, kapat) => {
      p.onclick = null;
      const oku = () => { L = [...p.querySelectorAll('#kL tr')].map((r, i) => ({...L[i], grup: r.querySelector('.kG').value.trim(), ad: r.querySelector('.kA').value.trim(), pay: Math.max(0, +String(r.querySelector('.kP').value).replace(',', '.') || 0)})); };
      const top = () => { const t = L.reduce((a, k) => a + (+k.pay || 0), 0); p.querySelector('#kT').innerHTML = `Toplam: <b style="color:${Math.abs(t - 100) > 0.05 ? 'var(--kotu)' : 'var(--iyi)'}">${yz(t)}</b>`; };
      const ciz = () => { p.querySelector('#kL').innerHTML = L.map(satir).join(''); p.querySelectorAll('.kS').forEach(b => b.onclick = () => { oku(); L.splice(+b.closest('tr').dataset.i, 1); ciz(); }); p.querySelectorAll('.kP').forEach(x => x.oninput = () => { oku(); top(); }); top(); };
      ciz();
      p.querySelector('#kE').onclick = () => { oku(); L.push({id: yeniId(), grup: (L[L.length - 1] || {}).grup || '', ad: '', pay: 0}); ciz(); const a = p.querySelectorAll('.kA'); a[a.length - 1].focus(); };
      p.querySelector('#kEs').onclick = () => { oku(); const n = L.length || 1; L.forEach(k => k.pay = yuv(100 / n, 4)); ciz(); };
      p.querySelector('#kOr').onclick = () => { oku(); const t = L.reduce((a, k) => a + (+k.pay || 0), 0); if (!t) return toast('Önce paylardan birini yaz'); L.forEach(k => k.pay = yuv((+k.pay || 0) * 100 / t, 4)); ciz(); };
      p.querySelector('#kSab').onclick = () => perde(`<h2>Hazır şablon</h2><p class="alt-baslik">Kalemler ve payları şablondan gelir; sonra istediğin gibi değiştirebilirsin. Girilmiş ilerlemeler silinir.</p><div class="secenekler" style="grid-template-columns:1fr">${Object.entries(SABLON).map(([k, x]) => `<button data-sb="${k}" style="text-align:left">${kacis(x.ad)}</button>`).join('')}</div>`, (q, k2) => {
        q.querySelectorAll('[data-sb]').forEach(b => b.onclick = () => { L = sablondan(b.dataset.sb); I._mod = SABLON[b.dataset.sb].mod; k2(); ciz(); toast('Şablon yüklendi; Kaydet\'e bas'); }); });
      p.querySelector('#kXl').onclick = async () => {
        const i = document.createElement('input'); i.type = 'file'; i.accept = '.xlsx,.xls,.csv';
        i.onchange = async () => { const f = i.files[0]; if (!f) return; try { const Y = await excelden(f); if (!Y.length) return toast('Tabloda kalem ve pay bulunamadı'); L = Y; ciz(); toast(Y.length + ' kalem alındı; kontrol edip Kaydet\'e bas'); } catch(e){ toast('Excel okunamadı'); } };
        i.click(); };
      p.querySelector('#kK').onclick = async () => { oku(); L = L.filter(k => k.ad); if (!L.length) return toast('En az bir kalem olmalı');
        const kalan = new Set(L.map(k => k.id)); for (const a in I.deger) if (!kalan.has(a.split('|')[0])) delete I.deger[a];
        I.kalemler = L; if (I._mod){ I.mod = I._mod; delete I._mod; } I._yapi = true; await kaydetS(); kapat(); sonra(); toast('Kalemler kaydedildi'); };
    });
  }
  // Excel'deki pursantaj tablosundan kalem, grup ve pay okuma: "İmalatın adı" ve "Bölüm/Grup pursantajı" sütunları ya da ad + yüzde
  async function excelden(f){
    const sayfalar = await excelOku(f), cik = [];
    const sayi = v => { if (typeof v === 'number') return v; const t = String(v ?? '').replace('%', '').replace(/\./g, '').replace(',', '.').trim(); return t && !isNaN(+t) ? +t : null; };
    for (const sf of sayfalar){
      const R = sf.r; let bas = -1, cAd = -1, cB = -1, cC = -1, cG = -1;
      for (let i = 0; i < Math.min(R.length, 30) && bas < 0; i++){
        R[i].forEach((h, j) => { const t = String(h ?? '').toLocaleLowerCase('tr'); if (/imalat[ıi]n\s*ad/.test(t)) cAd = j; if (/bölüm\s*pur|bolum\s*pur/.test(t)) cB = j; if (/grup\s*pur/.test(t)) cC = j; if (/imalat\s*grub/.test(t)) cG = j; });
        if (cAd >= 0 && (cB >= 0 || cC >= 0)) bas = i;
      }
      if (bas < 0) continue;
      let grup = '', gp = null;
      for (let i = bas + 1; i < R.length; i++){
        const r = R[i], ad = String(r[cAd] ?? '').trim(); if (cG >= 0 && String(r[cG] ?? '').trim()) grup = String(r[cG]).trim().replace(/\s+/g, ' ');
        if (!ad || /toplam/i.test(ad) || /toplam/i.test(String(r[cG] ?? ''))) continue;
        let b = sayi(r[cB]), c = sayi(r[cC]); if (c != null) gp = c; if (b == null || gp == null) continue;
        if (b > 1.0001) b /= 100; const g = gp > 1.0001 ? gp / 100 : gp;
        cik.push({id: yeniId(), grup: grup.slice(0, 80), ad: ad.replace(/\s+/g, ' ').slice(0, 120), pay: yuv(b * g * 100, 4)});
      }
      if (cik.length) break;
    }
    if (!cik.length){ // basit liste: ad + yüzde
      for (const sf of sayfalar) for (const r of sf.r){ const ad = r.find(v => typeof v === 'string' && v.trim().length > 2); const y = r.map(sayi).find(v => v != null && v > 0 && v <= 100); if (ad && y != null) cik.push({id: yeniId(), grup: '', ad: ad.trim().slice(0, 120), pay: y <= 1 ? y * 100 : y}); }
    }
    return cik;
  }

  /* ---------- ayarlar: takip türü, daire sayıları, götürü bedel ---------- */
  function ayarlar(s, kaydetS, sonra){
    const I = hazirla(s);
    perde(`<h2>İş takibi ayarları</h2>
      <label>Takip</label><select id="aM"><option value="kat" ${I.mod === 'kat' ? 'selected' : ''}>Blok blok, kat kat</option><option value="blok" ${I.mod === 'blok' ? 'selected' : ''}>Blok blok, daire sayılı (TOKİ tablosu gibi)</option></select>
      <div id="aDv" style="${I.mod === 'blok' ? '' : 'display:none'}"><label>Bloklardaki daire sayısı</label>${s.bloklar.map((b, i) => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:4px"><span style="flex:1">${kacis(b || 'Bina')}</span><input class="aD" data-b="${kacis(b)}" type="number" min="0" value="${I.daire[b] || ''}" style="width:90px" placeholder="daire"></div>`).join('')}
        <p class="not">Bloklar şantiye bilgilerinden gelir (⚙ simgesi, üstte).</p></div>
      <label>Götürü bedel (₺, KDV hariç)</label><input id="aB" inputmode="decimal" value="${I.bedel || ''}" placeholder="Örn. 11851346,65">
      <p class="not">Götürü bedel girilirse her kalemin birim fiyatı ve yapılan imalat tutarı hesaplanır; hakedişe aktarılır.</p>
      ${bildirimKur ? `<label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="aA" style="width:auto" ${(I.aksam || {acik: true}).acik ? 'checked' : ''}> Akşam raporu bildirimi</label>
      <div style="display:flex;gap:8px;align-items:center"><span class="not" style="margin:0">Saat</span><input id="aS" type="time" value="${(I.aksam || {}).saat || '18:00'}" style="width:120px"></div>
      <p class="not">Her gün bu saatte telefonuna hatırlatma gelir; İlerleme → WhatsApp ile bugünkü değişiklikleri ekibine gönderirsin.</p>` : ''}
      <div class="yanyana"><button class="dugme tam" id="aK">Kaydet</button></div>`, (p, kapat) => {
      p.querySelector('#aM').onchange = e => p.querySelector('#aDv').style.display = e.target.value === 'blok' ? '' : 'none';
      p.querySelector('#aK').onclick = async () => {
        const yeniMod = p.querySelector('#aM').value;
        if (yeniMod !== I.mod){ I.deger = {}; I.foto = {}; } // birimler değişir
        I.mod = yeniMod; p.querySelectorAll('.aD').forEach(x => { const n = parseInt(x.value) || 0; if (n) I.daire[x.dataset.b] = n; else delete I.daire[x.dataset.b]; });
        I.bedel = +String(p.querySelector('#aB').value).replace(/\./g, '').replace(',', '.') || 0;
        if (p.querySelector('#aA')) I.aksam = {acik: p.querySelector('#aA').checked, saat: p.querySelector('#aS').value || '18:00'};
        I._yapi = true; // ortak şantiyede yapı değişikliği bütün ekibe gider
        await kaydetS(); kapat(); sonra(); toast('Kaydedildi'); };
    });
  }

  /* ---------- çıktı ---------- */
  function yazdir(s){
    const {R, B, bedel, top} = satirlar(s), p = x => '%' + yuv(x * 100, 2).toLocaleString('tr-TR');
    baski(s, 'İş takibi ve pursantaj tablosu', `<p>Tarih: ${tarihYaz(Date.now())} · Genel ilerleme: <b>${yz(genel(s))}</b>${bedel ? ` · Götürü bedel ${tl(bedel)} · Yapılan imalat <b>${tl(top)}</b>` : ''}</p>
      <table style="font-size:8pt"><thead><tr><th>İmalat grubu</th><th>İmalatın adı</th>${B.map(b => `<th>${kacis(b.ad)}</th>`).join('')}<th>A</th><th>Bölüm</th><th>Grup</th><th>Katsayı</th>${bedel ? '<th>Birim fiyat</th><th>İmalat tutarı</th>' : ''}<th>Grup ilerleme</th></tr></thead>
      <tbody>${R.map(r => `<tr>${r.ilk ? `<td rowspan="${r.n}"><b>${kacis(r.grup || '—')}</b></td>` : ''}<td>${kacis(r.k.ad)}</td>${r.B.map(v => `<td style="text-align:center">${v ? p(v) : ''}</td>`).join('')}<td style="text-align:right">${p(r.A)}</td><td style="text-align:right">${p(r.bolum)}</td>${r.ilk ? `<td rowspan="${r.n}" style="text-align:right">${p(r.gp)}</td>` : ''}<td style="text-align:right">${yuv(r.kat, 6)}</td>${bedel ? `<td style="text-align:right">${tl(r.fiyat)}</td><td style="text-align:right">${tl(r.tutar)}</td>` : ''}${r.ilk ? `<td rowspan="${r.n}" style="text-align:right">${p(r.gA)}</td>` : ''}</tr>`).join('')}
      <tr><th colspan="${2 + B.length}">Toplam</th><th style="text-align:right">${p(genel(s) / 100)}</th><th></th><th></th><th></th>${bedel ? `<th style="text-align:right">${tl(bedel)}</th><th style="text-align:right">${tl(top)}</th>` : ''}<th></th></tr></tbody></table>${fotoBaski(s)}`, ['Hazırlayan', 'Kontrol eden', 'Onaylayan']);
  }
  function fotoBaski(s){
    const I = hazirla(s), E = Object.entries(I.foto || {}).filter(([, L]) => L && L.length); if (!E.length) return '';
    const ad = h => { const [kid, ...bb] = h.split('|'), km = I.kalemler.find(k => k.id === kid); return km ? `${bb.join('|')} · ${km.ad}` : ''; };
    return `<h3 style="margin:18px 0 6px;page-break-before:always">Fotoğraflar</h3>` + E.filter(([h]) => ad(h)).map(([h, L]) => `<div style="page-break-inside:avoid;margin:0 0 10px"><b>${kacis(ad(h))}</b> <span style="font-size:8pt">(${yz(+I.deger[h] || 0)})</span>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:4px">${L.map(f => `<div><img src="${f.u}" style="width:100%;aspect-ratio:4/3;object-fit:cover"><div style="font-size:7pt">${saatYaz(f.t)}${f.k ? ' · ' + kacis(f.k) : ''}</div></div>`).join('')}</div></div>`).join('');
  }
  async function excel(s){
    const {R, B, bedel, top} = satirlar(s), y = x => yuv(x, 6);
    const bas = ['İmalat grubu', 'İmalatın adı', ...B.map(b => b.ad), 'İmalat yüzdesi (A)', 'Bölüm payı (B)', 'Grup payı (C)', 'Katsayı (D=B×C)', 'Birim fiyat (E=D×bedel)', 'İmalat tutarı (F=A×E)', 'Grup ilerleme'];
    const sat = [[s.ad], ['Tarih', tarihYaz(Date.now()), 'Götürü bedel', bedel, 'Genel ilerleme', y(genel(s) / 100)], [], bas,
      ...R.map(r => [r.grup, r.k.ad, ...r.B.map(y), y(r.A), y(r.bolum), y(r.gp), y(r.kat), yuv(r.fiyat, 2), yuv(r.tutar, 2), y(r.gA)]),
      ['Toplam', '', ...B.map(() => ''), y(genel(s) / 100), '', '', y(R.reduce((t, r) => t + r.kat, 0)), yuv(bedel, 2), yuv(top, 2), '']];
    try { await kaydet(await excelYap([{ad: 'Pursantaj', r: sat}]), `${s.ad} - is takibi.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); }
    catch(e){ toast('Excel hazırlanamadı'); }
  }
  async function hakedise(s){
    const I = hazirla(s); if (!I.bedel) return toast('Önce ⚙ Ayarlar\'dan götürü bedeli gir');
    const pt = payTop(I) || 1, B = birimler(s);
    await hakedisAktar({id: 'sn-' + s.id, ad: s.ad, isveren: s.isveren || '', kalemler: I.kalemler.map(k => ({ad: (k.grup ? k.grup + ' — ' : '') + k.ad, birim: 'götürü', miktar: 1, fiyat: yuv((+k.pay || 0) / pt * I.bedel, 2)})), miktar: I.kalemler.map(k => yuv(kalemA(s, k, B) / 100, 6))});
  }

  return {ekran, hazirla, genel};
}
