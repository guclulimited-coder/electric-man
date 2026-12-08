// SantiyeX — projeden keşif ve yaklaşık maliyet (29 Kasım 2026).
// Çizimden: blok (sembol) adetleri, katman başına çizgi uzunluğu (m) ve kapalı alan (m²).
// Kullanıcı her satırı bir kez 2026 birim fiyat pozuyla eşleştirir; eşleştirme telefonda hatırlanır.
import * as D from './dxf.mjs';
import {SUNUCU} from './topluluk.mjs';

const ESLE = 'ec-kesifEsle';
const esleAl = () => { try { return JSON.parse(localStorage.getItem(ESLE)) || {}; } catch(e){ return {}; } };
const esleKoy = v => { try { localStorage.setItem(ESLE, JSON.stringify(v)); } catch(e){} };
const para = n => n.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});

function metre(d){
  if (d.birim && D.METRE[d.birim]) return D.METRE[d.birim];
  const g = Math.max(d.sinir[2] - d.sinir[0], d.sinir[3] - d.sinir[1]);
  return g > 2000 ? .001 : 1; // büyük sayılar mm çizim demektir
}

/** Bir ya da birden çok çizimin metrajını çıkarır. */
export function metraj(cizimler){
  const blok = new Map(), uz = new Map(), al = new Map();
  for (const {d, kal} of cizimler){
    const m = metre(d) * (+kal > 0 ? +kal : 1); // görüntüleyicide yapılan ölçek düzeltmesi keşfe de uygulanır
    // 8 Aralık 2026: adsız semboller ("*U166" gibi) ad yerine katmanına göre tek satırda toplanır; sembollerin kendi çizgileri uzunluk ve alana katılmaz.
    for (const s of d.sayim || []){ const adsiz = s.ad[0] === '*', a = adsiz ? '*@' + s.k : s.ad; const x = blok.get(a) || {ad: adsiz ? 'Adsız sembol' : s.ad, anahtar: a, n: 0, k: new Set()}; x.n += s.n; x.k.add(s.k); blok.set(a, x); }
    for (const c of d.cizgiler){
      if (c.merkez || c.b) continue;
      if (c.kapali && c.p.length > 2){ al.set(c.k, (al.get(c.k) || 0) + D.alan(c.p) * m * m); }
      else uz.set(c.k, (uz.get(c.k) || 0) + D.uzunluk(c.p) * m);
    }
  }
  const sirala = (a, f) => [...a].filter(([, v]) => v > .05).sort((x, y) => y[1] - x[1]).map(f);
  return {
    bloklar: [...blok.values()].sort((a, b) => b.n - a.n).map(b => ({anahtar: 'b:' + b.anahtar, ad: b.ad, alt: [...b.k].join(', '), miktar: b.n, birim: 'adet'})),
    uzunluklar: sirala(uz, ([k, v]) => ({anahtar: 'u:' + k, ad: k, alt: 'çizgi uzunluğu', miktar: Math.round(v * 10) / 10, birim: 'm'})),
    alanlar: sirala(al, ([k, v]) => ({anahtar: 'a:' + k, ad: k, alt: 'kapalı alan', miktar: Math.round(v * 10) / 10, birim: 'm²'}))
  };
}

/** Keşif ekranı (perde içinde tam ekran). */
export function ekran({baslik, cizimler, kacis, toast, teklifeAktar, baglam = '', hazirAc = false, pdfMetni, excelOku, perde}){
  const M = metraj(cizimler);
  // hazır keşif satırları (Excel, PDF, yapıştırma): sembol listesinin başında durur
  const HZ = 'ec-hazirKesif';
  const hazirAl = () => { try { return JSON.parse(localStorage.getItem(HZ)) || []; } catch(e){ return []; } };
  const hazirKoy = L => { try { localStorage.setItem(HZ, JSON.stringify(L.slice(0, 400))); } catch(e){} };
  let hazir = hazirAc ? hazirAl() : [];
  const hazirSatir = x => ({anahtar: 'h:' + x.ad.toLocaleLowerCase('tr').replace(/\s+/g, ' ').slice(0, 120), ad: x.ad, alt: 'hazır keşif' + (x.poz ? ' · ' + x.poz : ''), miktar: x.miktar, birim: x.birim || 'adet', hazir: 1, poz: x.poz || ''});
  const hazirYerlestir = () => { M.bloklar = [...hazir.map(hazirSatir), ...M.bloklar.filter(r => !r.hazir)]; };
  hazirYerlestir(); let esle = esleAl(), sekme = 'b', ara = '';
  const k = document.createElement('div'); k.className = 'kesif';
  document.body.appendChild(k);
  if (!document.getElementById('kesifStil')){
    const st = document.createElement('style'); st.id = 'kesifStil';
    st.textContent = `.kesif{position:fixed;inset:0;z-index:45;background:var(--bg);display:flex;flex-direction:column;padding:calc(10px + env(safe-area-inset-top)) 14px calc(10px + env(safe-area-inset-bottom))}
.kesif .ust{display:flex;align-items:center;gap:8px}.kesif .ust b{flex:1;font-size:17px}.kesif .kapat{border:0;background:none;font-size:22px;color:var(--soluk)}
.kesif .sek{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:10px 0}.kesif .sek button{border:1px solid var(--cizgi);background:var(--kart);border-radius:10px;padding:8px 4px;font:600 13px system-ui;color:inherit}
.kesif .sek button.on{background:#fff3df;border-color:#ff9f1c}.kesif .liste{flex:1;overflow:auto;margin-top:8px}
.kesif .sat{border:1px solid var(--cizgi);background:var(--kart);border-radius:12px;padding:10px 12px;margin-bottom:8px}
.kesif .sat .a{display:flex;gap:8px;align-items:baseline}.kesif .sat .a b{flex:1;word-break:break-all;font-size:14px}.kesif .sat .a span{font-weight:700;white-space:nowrap}
.kesif .sat .poz{font-size:12px;color:#1673e6;margin-top:4px}.kesif .sat .alt{font-size:12px;color:var(--soluk)}
.kesif .sat .dg{display:flex;gap:6px;margin-top:8px}.kesif .sat .dg button{border:1px solid var(--cizgi);background:#fff;border-radius:9px;padding:6px 10px;font:600 13px system-ui;color:inherit}
.kesif .alt-cubuk{border-top:1px solid var(--cizgi);padding-top:10px;display:flex;align-items:center;gap:10px}.kesif .alt-cubuk .t{flex:1;font-size:13px;color:var(--soluk)}.kesif .alt-cubuk .t b{display:block;font-size:19px;color:var(--yazi)}`;
    document.head.appendChild(st);
  }
  // eşleştirme biçimi: {kat, pozlar: [{poz, ad, birim, fiyat}]} (eski tek poz kayıtları çevrilir)
  for (const [a2, v] of Object.entries(esle)) if (v && v.poz) esle[a2] = {kat: v.kat || 1, pozlar: [{poz: v.poz, ad: v.ad, birim: v.birim, fiyat: v.fiyat}]};
  const ELEK = /(socket|soket|priz|light|lamba|armat|\blum|spot|switch|anahtar|\bjb\b|buat|\btv\b|internet|data|rj|tel|ups|panel|pano|\bdb\b|^e[-_ ]|elek|elec|power|sphase|cable|kablo|hat|circ|aydınlat|sorti|linye)/i;
  const elekMi = r => r.hazir || ELEK.test(r.ad) || ELEK.test(r.alt || '');
  const satirlar = () => { const l = sekme === 'b' ? M.bloklar : sekme === 'u' ? M.uzunluklar : M.alanlar; return [...l.filter(elekMi), ...(digerAcik ? l.filter(r => !elekMi(r)) : [])]; };
  let digerAcik = false;
  const pozTutar = (r, e) => e ? e.pozlar.reduce((t, z) => t + r.miktar * (e.kat || 1) * z.fiyat, 0) : 0;
  const tutar = r => pozTutar(r, esle[r.anahtar]);
  const hepsi = () => [...M.bloklar, ...M.uzunluklar, ...M.alanlar].filter(r => esle[r.anahtar] && esle[r.anahtar].pozlar.length);
  // otomatik eşleştirme kuralları (sembol/katman adına göre; Türkçe ve İngilizce çizimler)
  const KURAL = [
    [/ups/i, ['35.160.1500', '35.185.1201']],
    [/(internet|data|rj ?45|network|cat ?6|cat ?5)/i, ['35.190.1704']],
    [/(tel(efon)?\b|phone|rj ?11)/i, ['35.190.1703']],
    [/(socket|soket|priz|13a)/i, ['35.160.1611', '35.185.1201']],
    [/(light|lamba|armat|\blum|spot|aydınlat|avize)/i, ['35.160.1101', '35.170.1102']]
  ];
  const KABLO = /(e[-_ ]?powr|circ|cable|kablo|^hat$|linye|nym|nvv)/i;
  async function otomatik(){
    const bf = await import('./bf.mjs'); const v = await bf.hepsi(); const bul = poz => v.find(x => x.poz === poz);
    let n = 0;
    for (const r of M.bloklar){ if (esle[r.anahtar] || /^tv|tv/i.test(r.ad)) continue; const kr = KURAL.find(([rx]) => rx.test(r.ad) || rx.test(r.alt)); if (!kr) continue;
      const pozlar = kr[1].map(bul).filter(Boolean).map(x => ({poz: x.poz, ad: x.ad, birim: bf.birimCevir(x.birim), fiyat: x.fiyat})); if (pozlar.length){ esle[r.anahtar] = {kat: 1, pozlar}; n++; } }
    for (const r of M.uzunluklar){ if (esle[r.anahtar] || !KABLO.test(r.ad)) continue; const x = bul('35.140.2508'); if (x){ esle[r.anahtar] = {kat: 1.1, pozlar: [{poz: x.poz, ad: x.ad, birim: 'm', fiyat: x.fiyat}]}; n++; } }
    esleKoy(esle); ciz(); toast(n ? n + ' satır otomatik eşleştirildi; kontrol edin' : 'Otomatik eşleşecek satır bulunamadı');
  }
  // yapay zekâ eşleştirmesi: her satır için birim fiyat listesinden aday pozlar çıkarılır, mühendis gibi seçim sunucudaki yapay zekâya yaptırılır
  // kategori: [sembol/katman kuralı, mühendisin ilk bakacağı pozlar, ek arama sözcükleri]
  const KATEGORI = [
    [/(ups)/i, ['35.160.1500', '35.160.3401', '35.185.1201', '35.185.1202'], []],
    [/(socket|soket|priz|13a|outlet|recept)/i, ['35.160.1611', '35.160.3503', '35.160.1612', '35.160.1500', '35.185.1201', '35.185.1202', '35.185.1203', '35.185.1811', '35.185.1812'], []],
    [/(switch|anahtar|komut|vaev|deviat)/i, ['35.185.1101', '35.185.1102', '35.185.1103', '35.185.1104', '35.185.1110', '35.185.1120', '35.185.1121', '35.185.1122'], []],
    [/(acil|emerg|exit|kacis|yonlendir)/i, [], ['acil aydinlatma', 'yonlendirme']],
    [/(light|lamba|armat|\blum|spot|downl|aydınlat|avize|aplik|led|fluo|etanj)/i, ['35.160.1101', '35.160.1102', '35.160.1103', '35.160.1104', '35.160.1105'], ['armatur', 'downlight', 'etanj armatur', 'aplik']],
    [/(data|rj ?45|network|cat ?6|cat ?5|bilgisayar)/i, [], ['data', 'rj45', 'cat6']],
    [/(tel(efon)?\b|phone|rj ?11)/i, [], ['telefon priz', 'telefon']],
    [/(\btv\b|anten|uydu|sat\b)/i, [], ['tv priz', 'anten']],
    [/(smoke|duman|heat|isi dedek|fire|yangın|yangin|dedekt|siren|flasör)/i, [], ['dedektor', 'yangin ihbar butonu', 'siren']],
    [/(cctv|kamera|camera)/i, [], ['kamera']],
    [/(panel|pano|\bdb\b|tablo)/i, [], ['pano', 'tablo']],
    [/(buat|\bjb\b|junction)/i, ['35.185.1250', '35.185.1251', '35.185.1252'], []],
    [/(cable|kablo|circ|powr|linye|nym|nyy|nhxmh|hat\b)/i, ['35.140.2502', '35.140.2507', '35.140.2508', '35.140.2509', '35.140.2513', '35.140.2514', '35.140.2532'], ['nhxmh kablo', 'nyy kablo']]
  ];
  async function adaylar(bf, r){
    const metin = r.ad + ' ' + (r.alt || ''), kat = KATEGORI.filter(([rx]) => rx.test(metin)); if (!kat.length && !r.hazir) return [];
    const v = await bf.hepsi(), gor = new Map();
    const ekle = x => { if (x && !gor.has(x.poz)) gor.set(x.poz, {poz: x.poz, ad: x.ad.replace(/\s+/g, ' ').slice(0, 90), birim: bf.birimCevir(x.birim), fiyat: x.fiyat}); };
    if (r.hazir){ if (r.poz) ekle(v.find(x => x.poz === r.poz)); const q = r.ad.replace(/[^0-9a-zA-ZçğıöşüÇĞİÖŞÜ,x ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); (await bf.ara(q, 40)).slice(0, 8).forEach(ekle); }
    for (const [, sabit] of kat) for (const z of sabit) ekle(v.find(x => x.poz === z));
    const olcu = metin.match(/(\d{2,3})\s*[xX×]\s*(\d{2,3})/); if (olcu && /(light|lamba|armat|lum|led)/i.test(metin)) (await bf.ara(olcu[1] + 'x' + olcu[2] + ' armatur', 40)).filter(x => x.poz.startsWith('35.170')).slice(0, 4).forEach(ekle);
    for (const [, , sorgular] of kat) for (const q of sorgular){ const l = (await bf.ara(q, 80)).filter(x => x.poz.startsWith('35.')); l.slice(0, 5).forEach(ekle); }
    return [...gor.values()].slice(0, 14);
  }
  // kullanıcının elle seçtiği poz sunucuya bildirilir (kişisel bilgi yok); başka kullanıcıların eşleştirmesine öneri olur
  const ogret = (ad, pozlar) => { try { fetch(SUNUCU + '/kesif-ogren', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ad, pozlar})}).catch(() => {}); } catch(e){} };
  // hazır keşif ekleme penceresi
  function hazirEkle(){
    if (!perde) return toast('Bu ekranda kullanılamıyor');
    const P = perde(`<h2>Hazır keşif ekle</h2><p class="alt-baslik">Elindeki keşif, metraj ya da malzeme listesini ekle; kalemleri pozlarla eşleştirip fiyatını çıkarayım.</p>
      <div class="secenekler" style="grid-template-columns:1fr 1fr;gap:6px"><button id="hzX">📊 Excel</button><button id="hzP">📄 PDF</button></div>
      <label>ya da listeyi yapıştır (her satırda kalem ve miktar)</label><textarea id="hzT" rows="6" style="width:100%" placeholder="NYM 3x2,5 kablo 450 m&#10;Sıva altı topraklı priz 120 adet"></textarea>
      <p class="not" id="hzD"></p><div class="yanyana"><button class="dugme" id="hzE">Ekle</button>${hazir.length ? '<button class="dugme ikincil" id="hzS" style="color:var(--kotu)">Hazır listeyi temizle</button>' : ''}</div>`, (p, kapat) => {
      const durum = t => p.querySelector('#hzD').textContent = t;
      const bitir = L => { L = L.filter(x => x.ad && x.miktar > 0); if (!L.length) return durum('Listede kalem ve miktar bulunamadı.'); hazir = [...hazir, ...L]; hazirKoy(hazir); hazirYerlestir(); sekme = 'b'; kapat(); ciz(); toast(L.length + ' kalem eklendi. Şimdi "🤖 Mühendis gibi eşleştir"e bas.'); };
      const metinden = async yazi => { durum('Mühendis listeyi okuyor…'); const L = [];
        for (let i = 0; i < yazi.length; i += 8000){ const r = await fetch(SUNUCU + '/kesif-oku', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({metin: yazi.slice(i, i + 8000)})}); const j = await r.json().catch(() => ({})); L.push(...(j.satirlar || [])); }
        if (!L.length) L.push(...yerelOku(yazi)); return L; };
      p.querySelector('#hzE').onclick = async () => { const y = p.querySelector('#hzT').value.trim(); if (!y) return durum('Listeyi yapıştır ya da dosya seç.'); try { bitir(await metinden(y)); } catch(e){ bitir(yerelOku(y)); } };
      const dosya = (kabul, isle) => { const i = document.createElement('input'); i.type = 'file'; i.accept = kabul; i.onchange = async () => { const f = i.files[0]; if (!f) return; durum('Okunuyor…'); try { bitir(await isle(f)); } catch(e){ durum('Dosya okunamadı: ' + (e.message || e)); } }; i.click(); };
      p.querySelector('#hzX').onclick = () => dosya('.xlsx,.xls,.csv,.ods', async f => excelSatirlar(await excelOku(f)));
      p.querySelector('#hzP').onclick = () => dosya('.pdf,application/pdf', async f => metinden(await pdfMetni(f)));
      const sl = p.querySelector('#hzS'); if (sl) sl.onclick = () => { hazir = []; hazirKoy(hazir); hazirYerlestir(); kapat(); ciz(); };
    });
    P.style.zIndex = 60;
  }
  let yzNot = {};
  async function yzEsle(){
    const dg = k.querySelector('#kYz'); if (dg){ dg.disabled = true; dg.textContent = '🤖 Düşünüyor…'; }
    try {
      const bf = await import('./bf.mjs');
      const sat = [...M.bloklar.filter(r => r.hazir).slice(0, 60), ...M.bloklar.filter(r => !r.hazir && elekMi(r)).slice(0, 40), ...M.uzunluklar.filter(r => /(kablo|cable|circ|powr|linye|nym|nyy|hat)/i.test(r.ad)).slice(0, 10)];
      const gonder = [];
      for (const r of sat) gonder.push({anahtar: r.anahtar, ad: r.ad, katman: r.alt, miktar: r.miktar, birim: r.birim, adaylar: await adaylar(bf, r)});
      const parcalar = []; for (let i = 0; i < gonder.length; i += 15) parcalar.push(gonder.slice(i, i + 15).filter(x => x.adaylar.length || !x.anahtar.startsWith('h:')));
      const sonuc = (await Promise.all(parcalar.map(async p => {
        const r = await fetch(SUNUCU + '/kesif-yz', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({baslik, baglam, satirlar: p.map((x, i) => ({no: i + 1, ad: x.ad, katman: x.katman, miktar: x.miktar, birim: x.birim, adaylar: x.adaylar.map(a => [a.poz, a.ad, a.birim, a.fiyat])}))})});
        const j = await r.json(); return (j.satirlar || []).map(s2 => ({...s2, x: p[s2.no - 1]})).filter(s2 => s2.x);
      }))).flat();
      let n = 0, dis = 0;
      for (const s2 of sonuc){
        const x = s2.x; yzNot[x.anahtar] = s2.gerekce || '';
        if (s2.malzemeDegil){ delete esle[x.anahtar]; yzNot[x.anahtar] = '🚫 Malzeme değil: ' + (s2.gerekce || 'çizim işareti'); dis++; continue; }
        const pozlar = (s2.pozlar || []).map(z => { const a = x.adaylar.find(a2 => a2.poz === z.poz); return a && {poz: a.poz, ad: a.ad, birim: a.birim, fiyat: a.fiyat}; }).filter(Boolean);
        if (pozlar.length){ esle[x.anahtar] = {kat: s2.carpan > 0 && s2.carpan < 5 ? s2.carpan : 1, pozlar, yz: 1}; n++; }
      }
      esleKoy(esle); ciz();
      toast(n || dis ? `Yapay zekâ ${n} satırı eşleştirdi${dis ? `, ${dis} satırı malzeme değil diye ayırdı` : ''}; kontrol edin` : 'Yapay zekâ eşleşme bulamadı');
    } catch(e){ toast('Yapay zekâ eşleştirmesi için internet gerekiyor'); ciz(); }
  }
  function ciz(){
    const s = satirlar().filter(r => !ara || r.ad.toLocaleLowerCase('tr').includes(ara)).slice(0, 200);
    const tumSay = (sekme === 'b' ? M.bloklar : sekme === 'u' ? M.uzunluklar : M.alanlar).length, elekSay = (sekme === 'b' ? M.bloklar : sekme === 'u' ? M.uzunluklar : M.alanlar).filter(elekMi).length;
    const top = hepsi().reduce((t, r) => t + tutar(r), 0), kalem = hepsi().reduce((t, r) => t + esle[r.anahtar].pozlar.length, 0);
    const sayimYok = cizimler.length && !cizimler.some(c => c.d.sayim);
    k.innerHTML = `<div class="ust"><b>Keşif · ${kacis(baslik)}</b><button class="kapat" aria-label="Kapat">✕</button></div>
      <div class="not" style="margin:4px 0 0">${cizimler.length ? `${cizimler.length} çizim. Elektrik sembolleri ve kablo katmanları üstte. Sonuç yaklaşıktır, çizim kalitesine bağlıdır.` : 'Hazır keşif listesi: kalemleri "🤖 Mühendis gibi eşleştir" ile pozlara bağla, fiyatı kontrol et.'}</div>
      ${sayimYok ? '<div class="not" style="color:#c25e00">Bu çizimde sembol sayımı yok: DWG sunucusu güncellenince proje yeniden hazırlanır ve semboller sayılır.</div>' : ''}
      ${perde ? `<button class="dugme ikincil tam" id="kHz" style="margin-top:8px">📋 Hazır keşif ekle (Excel, PDF, liste)${hazir.length ? ' · ' + hazir.length + ' kalem' : ''}</button>` : ''}
      <div class="sek"><button data-s="b" class="${sekme === 'b' ? 'on' : ''}">Semboller (${M.bloklar.length})</button><button data-s="u" class="${sekme === 'u' ? 'on' : ''}">Uzunluk (${M.uzunluklar.length})</button><button data-s="a" class="${sekme === 'a' ? 'on' : ''}">Alan (${M.alanlar.length})</button></div>
      <div style="display:flex;gap:8px"><input class="kAra" style="flex:1" placeholder="${sekme === 'b' ? 'Sembol adı ara (priz, armatür…)' : 'Katman adı ara (kablo, duvar…)'}" value="${kacis(ara)}"><button class="dugme ikincil" id="kOto" style="white-space:nowrap">⚡ Hızlı</button><button class="dugme" id="kYz" style="white-space:nowrap">🤖 Mühendis gibi eşleştir</button></div>
      <div class="liste">${s.map((r, i) => { const e = esle[r.anahtar]; return `<div class="sat" data-i="${i}"><div class="a"><b>${kacis(r.ad)}</b><span>${r.miktar.toLocaleString('tr-TR')} ${r.birim}</span></div>
        <div class="alt">${kacis(r.alt)}</div>${yzNot[r.anahtar] ? `<div class="alt" style="color:#7a4b00">🤖 ${kacis(yzNot[r.anahtar])}</div>` : ''}
        ${e ? e.pozlar.map((z, j) => `<div class="poz">${kacis(z.poz)} ${kacis(z.ad.slice(0, 80))} · ${para(z.fiyat)} ₺/${kacis(z.birim)} <button data-xz="${i}:${j}" style="border:0;background:none;color:#c0392b;font-weight:700">✕</button></div>`).join('') + `<div class="poz"><b>${para(tutar(r))} ₺</b>${(e.kat || 1) !== 1 ? ` (×${e.kat})` : ''}</div>` : ''}
        <div class="dg"><button data-p="${i}">+ Poz ${e ? 'ekle' : 'seç'}</button>${e ? `<label style="display:flex;align-items:center;gap:4px;margin:0;font-size:12px">Çarpan<input data-c="${i}" type="number" inputmode="decimal" step="0.01" min="0.01" value="${e.kat || 1}" style="width:70px;padding:6px"></label><button data-x="${i}">Kaldır</button>` : ''}</div></div>`; }).join('') || '<div class="not">Bu bölümde satır yok.</div>'}
        ${tumSay > elekSay ? `<button class="dugme ikincil tam" id="kDiger" style="margin:4px 0 10px">${digerAcik ? 'Diğer katmanları gizle' : `Diğer ${tumSay - elekSay} satırı göster (mimari, mobilya…)`}</button>` : ''}</div>
      <div class="alt-cubuk"><div class="t">Yaklaşık maliyet (KDV hariç)<b>${para(top)} ₺</b>${kalem} kalem</div><button class="dugme" id="kAktar" ${kalem ? '' : 'disabled'}>Teklife aktar</button></div>`;
    k.querySelector('.kapat').onclick = () => k.remove();
    k.querySelector('#kOto').onclick = otomatik; k.querySelector('#kYz').onclick = yzEsle;
    const hz = k.querySelector('#kHz'); if (hz) hz.onclick = hazirEkle;
    const dg = k.querySelector('#kDiger'); if (dg) dg.onclick = () => { digerAcik = !digerAcik; ciz(); };
    k.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { sekme = b.dataset.s; ara = ''; ciz(); });
    const a = k.querySelector('.kAra'); a.oninput = e => { ara = e.target.value.toLocaleLowerCase('tr'); clearTimeout(a._z); a._z = setTimeout(() => { ciz(); const y = k.querySelector('.kAra'); y.focus(); y.setSelectionRange(y.value.length, y.value.length); }, 300); };
    k.querySelectorAll('[data-p]').forEach(b => b.onclick = async () => {
      const r = s[+b.dataset.p]; const bf = await import('./bf.mjs');
      if (!document.getElementById('bfStil')){ const st = document.createElement('style'); st.id = 'bfStil'; st.textContent = bf.STIL; document.head.appendChild(st); }
      bf.pencere(x => { const e = esle[r.anahtar] || (esle[r.anahtar] = {kat: 1, pozlar: []}); e.pozlar.push({poz: x.poz, ad: x.ad, birim: bf.birimCevir(x.birim), fiyat: x.fiyat}); esleKoy(esle); ciz(); ogret(r.ad, [x.poz]); });
      const g = document.querySelector('.bf-pencere .bf-ara'); if (g){ g.value = r.ad.replace(/[_\-.$]+/g, ' ').slice(0, 30); g.dispatchEvent(new Event('input')); }
    });
    k.querySelectorAll('input[data-c]').forEach(b => b.onchange = () => {
      const r = s[+b.dataset.c], e = esle[r.anahtar]; const n = parseFloat(String(b.value).replace(',', '.')); if (n > 0){ e.kat = n; esleKoy(esle); ciz(); }
    });
    k.querySelectorAll('[data-xz]').forEach(b => b.onclick = () => { const [i, j] = b.dataset.xz.split(':').map(Number); const e = esle[s[i].anahtar]; e.pozlar.splice(j, 1); if (!e.pozlar.length) delete esle[s[i].anahtar]; esleKoy(esle); ciz(); });
    k.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { delete esle[s[+b.dataset.x].anahtar]; esleKoy(esle); ciz(); });
    k.querySelector('#kAktar').onclick = () => {
      const kalemler = hepsi().flatMap(r => { const e = esle[r.anahtar]; return e.pozlar.map(z => ({ad: z.poz + ' ' + z.ad, miktar: String(Math.round(r.miktar * (e.kat || 1) * 100) / 100), birim: z.birim, fiyat: String(z.fiyat)})); });
      k.remove(); teklifeAktar(kalemler, baslik); toast(kalemler.length + ' kalem teklife aktarıldı');
    };
  }
  ciz();
  if (hazirAc && !hazir.length) hazirEkle();
  return k;
}
const BIRIM = /^(adet|ad|ad\.|m|mt|metre|m2|m²|m3|m³|kg|ton|takım|tk|set|paket|top|lt|litre|gün|saat|sa)$/i;
const sayiCevir = v => { if (typeof v === 'number') return v; const t = String(v ?? '').trim(); if (!/^[\d.,]+$/.test(t)) return null; const n = +t.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); return isNaN(n) ? null : n; };
// Excel: "tanım/açıklama/malzeme" ve "miktar" sütunu bulunur; bulunamazsa her satırda en uzun yazı + ilk sayı
function excelSatirlar(sayfalar){
  const L = [];
  for (const sf of sayfalar){
    const R = sf.r; let cAd = -1, cM = -1, cB = -1, cP = -1, bas = -1;
    for (let i = 0; i < Math.min(R.length, 25) && bas < 0; i++){ R[i].forEach((h, j) => { const t = String(h ?? '').toLocaleLowerCase('tr'); if (cAd < 0 && /(tanım|tanim|açıklama|aciklama|malzeme|imalat|iş kalemi|cinsi|ürün|adı)/.test(t)) cAd = j; if (cM < 0 && /(miktar|adet|metraj)/.test(t)) cM = j; if (cB < 0 && /birim(?!\s*fiyat)/.test(t)) cB = j; if (cP < 0 && /poz/.test(t)) cP = j; }); if (cAd >= 0 && cM >= 0) bas = i; }
    for (let i = bas + 1; i < R.length; i++){ const r = R[i];
      let ad, mk, br = '', poz = '';
      if (bas >= 0){ ad = String(r[cAd] ?? '').trim(); mk = sayiCevir(r[cM]); br = cB >= 0 ? String(r[cB] ?? '').trim() : ''; poz = cP >= 0 ? String(r[cP] ?? '').trim() : ''; }
      else { const y = r.map((v, j) => [String(v ?? '').trim(), j]).filter(([v]) => v.length > 3 && sayiCevir(v) == null).sort((a, b) => b[0].length - a[0].length)[0]; if (!y) continue; ad = y[0]; const j0 = y[1]; for (let j = j0 + 1; j < r.length; j++){ const n = sayiCevir(r[j]); if (n != null && n > 0){ mk = n; const b = String(r[j + 1] ?? r[j - 1] ?? '').trim(); if (BIRIM.test(b)) br = b; break; } } }
      if (!ad || !(mk > 0) || /toplam/i.test(ad)) continue;
      L.push({ad: ad.replace(/\s+/g, ' ').slice(0, 160), miktar: mk, birim: br || 'adet', poz: /^[\d.]{6,}$/.test(poz) ? poz : ''});
    }
    if (L.length) break;
  }
  return L;
}
// yapıştırılan metin: "kalem ... miktar birim" satırları
function yerelOku(yazi){
  return yazi.split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => { const m = s.match(/^(?:\d+[.)-]?\s+)?(.+?)\s+([\d.,]+)\s*(adet|ad|m²|m2|m³|m3|mt|m|metre|kg|takım|set|paket|top)?\.?$/i); return m && sayiCevir(m[2]) > 0 ? {ad: m[1].trim(), miktar: sayiCevir(m[2]), birim: m[3] || 'adet', poz: ''} : null; }).filter(Boolean);
}
