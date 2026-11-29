// SantiyeX — klasör incelemesi (29 Kasım 2026): bir proje arşivinin bütün çizim ve PDF'lerinden
// keşif özeti, şartname bilgileri, eksik bilgiler ve öneriler çıkarır. Çizimler ve PDF'ler telefonda okunur;
// yalnız öneriler için kısa bir özet metin (dosyaların kendisi değil) sunucudaki yapay zekâya gönderilir.
import {metraj} from './kesif.mjs';
import {SUNUCU} from './topluluk.mjs';

const ELEK = /(socket|soket|priz|light|lamba|armat|\blum|spot|switch|anahtar|\bjb\b|buat|\btv\b|internet|data|rj|tel|ups|panel|pano|\bdb\b|^e[-_ ]|elek|elec|power|cable|kablo|hat|circ|aydınlat|sorti|linye|yangın|dedekt|kamera|cctv|diafon|acil|exit)/i;
const sayi = n => n.toLocaleString('tr-TR', {maximumFractionDigits: 1});

// metinden bilgi çıkarma kuralları (Türk elektrik projelerinde sık geçen yazımlar)
const KABLO = /\b(NYM|NYY|NHXMH|N2XH|N2XSY|N2XS2Y|NYA|NYAF|H07V-?[KUR]|H05VV-?F|H07RN-?F|YVV|TTR|YAVV|XLPE|LIYCY|JY\(ST\)Y|J-Y\(ST\)Y|CAT\s?6A?|CAT\s?5E?|RG\s?6|RG\s?59|U\/?FTP|F\/?UTP|UTP|FTP|SVV|NHXH|FE180)\b(?:[^\n\d]{0,12}(\d{1,2}\s*[xX×]\s*\d{1,3}(?:[.,]\d+)?(?:\s*\+\s*\d{1,3}(?:[.,]\d+)?)?))?/g;
const PANO = /\b((?:ADP|AGP|ATP|MDP|ASP|AAP|KDP|ZDP|TDP|DP|TP|KP|ZP|SP|AP|BP|GP|YP|UPS|PV)[-_ .]?\d{0,3}[A-Z]?)\b/g;
const SIGORTA = /\b([BCD])\s?(6|10|13|16|20|25|32|40|50|63|80|100|125)\s?A?\b/g;
const KACAK = /\b(10|30|100|300|500)\s?mA\b/gi;
const KVA = /\b(\d{2,4})\s?kVA\b/gi, KW = /\b(\d{1,4}(?:[.,]\d{1,2})?)\s?kW\b/gi;
const KONULAR = [
  ['Aydınlatma', /(aydınlatma|armatür|led\b|projektör|downlight|spot)/i], ['Acil aydınlatma ve yönlendirme', /(acil aydınlatma|exit|yönlendirme|kaçış)/i],
  ['Priz ve kuvvet', /(priz|kuvvet|monofaze|trifaze)/i], ['Topraklama', /(topraklama|eşpotansiyel|toprak hattı)/i], ['Yıldırımdan korunma', /(paratoner|yıldırım)/i],
  ['Yangın algılama', /(yangın alg|duman dedekt|ısı dedekt|yangın ihbar|buton)/i], ['Kamera (CCTV)', /(kamera|cctv|nvr|dvr)/i], ['Data ve telefon', /(data|rj ?45|cat ?6|telefon|santral|kabinet|rack)/i],
  ['TV ve uydu', /(\btv\b|uydu|multiswitch|anten)/i], ['Diyafon / görüntülü', /(diafon|diyafon|görüntülü)/i], ['Kartlı geçiş', /(kartlı geçiş|turnike|access)/i], ['Seslendirme', /(seslendirme|anons|hoparlör)/i],
  ['Jeneratör', /(jeneratör|generator)/i], ['Kesintisiz güç (UPS)', /\bups\b/i], ['Kompanzasyon', /kompanzasyon/i], ['Trafo / OG', /(trafo|kva|orta gerilim|\bog\b|hücre)/i],
  ['Güneş enerjisi', /(güneş|fotovoltaik|\bpv\b|solar)/i], ['Elektrikli araç şarjı', /(şarj istasyon|ev şarj|wallbox)/i], ['Asansör', /asansör/i], ['Kablo tavası', /(kablo tava|kablo merdiven|tava\b)/i]
];
const STANDART = /\b(TS\s?(?:EN|HD|IEC)?\s?\d{3,5}(?:-\d+)*|IEC\s?\d{4,5}(?:-\d+)*|EN\s?\d{4,5}(?:-\d+)*)\b/g;
const YONETMELIK = /(Elektrik İç Tesisleri Yönetmeliği|Elektrik Tesislerinde Topraklamalar Yönetmeliği|Binaların Yangından Korunması Hakkında Yönetmelik|Kuvvetli Akım Tesisleri Yönetmeliği|Elektrik Tesisleri Proje Yönetmeliği|İç Tesisat Yönetmeliği)/gi;

function say(metin, rx, f = m => m[0]){ const m = new Map(); for (const x of metin.matchAll(rx)){ const k = f(x).replace(/\s+/g, ' ').trim().toUpperCase(); if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); }

function cozumle({cizimler, pdfMetinleri, eksik}){
  const M = metraj(cizimler);
  const cizimYazi = cizimler.flatMap(c => (c.d.yazilar || []).map(y => String(y.t || ''))).filter(t => t.length > 1 && t.length < 160);
  const tumMetin = [...new Set(cizimYazi)].join('\n') + '\n' + pdfMetinleri.map(p => p.metin).join('\n');
  const kablolar = say(tumMetin, KABLO, m => m[1].replace(/\s/g, '') + (m[2] ? ' ' + m[2].replace(/\s/g, '').replace('×', 'x').replace('X', 'x') : '')).slice(0, 25);
  const panolar = say(tumMetin, PANO, m => m[1].replace(/[_ .]/g, '-')).filter(([k]) => /\d|^(ADP|AGP|ATP|MDP|ASP|UPS)$/.test(k)).slice(0, 30);
  const sigortalar = say(tumMetin, SIGORTA, m => m[1] + m[2]).slice(0, 15);
  const kacak = say(tumMetin, KACAK, m => m[1] + ' mA');
  const trafo = say(tumMetin, KVA, m => m[1] + ' kVA').slice(0, 5), guc = say(tumMetin, KW, m => m[1].replace('.', ',') + ' kW').slice(0, 10);
  const konular = KONULAR.filter(([, rx]) => rx.test(tumMetin)).map(([ad]) => ad);
  const standartlar = say(tumMetin, STANDART).slice(0, 15), yonetmelik = say(tumMetin, YONETMELIK, m => m[1]);
  const elekSembol = M.bloklar.filter(r => ELEK.test(r.ad) || ELEK.test(r.alt || '')).slice(0, 40);
  const kabloUz = M.uzunluklar.filter(r => /(kablo|cable|circ|powr|hat|linye|nym|nyy|tava)/i.test(r.ad)).slice(0, 20);
  const eksikler = [];
  if (eksik) eksikler.push(`${eksik} çizim açılamadı ya da henüz hazır değil; keşfe girmedi.`);
  const birimsiz = cizimler.filter(c => !c.d.birim).map(c => c.ad); if (birimsiz.length) eksikler.push(`Birimi yazılmamış çizim (ölçek tahmin edildi, kontrol edin): ${birimsiz.slice(0, 6).join(', ')}${birimsiz.length > 6 ? '…' : ''}`);
  if (!pdfMetinleri.length) eksikler.push('Klasörde PDF yok: teknik şartname, keşif özeti ve tek hat şeması ayrıca istenmeli.');
  else if (pdfMetinleri.every(p => p.metin.trim().length < 50)) eksikler.push('PDF dosyaları taranmış resim; yazı okunamadı. Şartname bilgisi için Dosya merkezi > Fotoğraftan yazı kullanılabilir.');
  if (!elekSembol.length) eksikler.push('Çizimlerde elektrik sembolü (priz, armatür, anahtar) sayılamadı; semboller blok olarak çizilmemiş olabilir.');
  if (!kabloUz.length) eksikler.push('Kablo katmanı bulunamadı; kablo metrajı çizimden çıkmadı, güzergâh ölçümüyle tamamlanmalı.');
  if (!panolar.length) eksikler.push('Pano adı (ADP, TP, KP…) bulunamadı; pano listesi ve tek hat şeması kontrol edilmeli.');
  if (!/tek hat|single ?line|kolon şema/i.test(tumMetin)) eksikler.push('Tek hat / kolon şeması görünmüyor.');
  if (!konular.includes('Topraklama')) eksikler.push('Topraklama bilgisi bulunamadı.');
  if (!kablolar.length) eksikler.push('Kablo cinsi ve kesiti yazılmamış (NYM 3x2,5 gibi).');
  return {M, elekSembol, kabloUz, kablolar, panolar, sigortalar, kacak, trafo, guc, konular, standartlar, yonetmelik, eksikler, tumMetin};
}

function yerelOneriler(R){
  const o = [];
  if (R.eksikler.length) o.push('Teklif vermeden önce eksik bilgileri işverene yazılı sorun; cevapları teklif ekine koyun.');
  if (R.kablolar.some(([k]) => /^NYM/.test(k)) && R.konular.includes('Yangın algılama')) o.push('Kaçış yollarında ve yangın sistemlerinde halojensiz (NHXMH) ya da yangına dayanıklı (FE180) kablo şartı olup olmadığını kontrol edin.');
  if (R.kabloUz.length) o.push('Çizimden çıkan kablo uzunluklarına dikey çıkışlar, pano bağlantıları ve fire için %10-15 ekleyin.');
  if (R.konular.includes('Kablo tavası')) o.push('Kablo tavası metrajını ayrıca ölçün; askı, dirsek ve kapak kalemlerini unutmayın.');
  if (R.panolar.length > 5) o.push('Pano sayısı fazla: pano imalatını tek tedarikçiden toplu almak fiyat avantajı sağlar.');
  o.push('Birim fiyatları 2026 pozlarıyla eşleştirip piyasa fiyatıyla karşılaştırın; işçilik oranını ayrı kalem yazın.');
  return o;
}

export function ekran({baslik, cizimler, pdfler, eksik, kacis, toast, perde, yazdir, kesifAc, pdfMetni}){
  const k = document.createElement('div'); k.className = 'kesif inceleme'; document.body.appendChild(k);
  if (!document.getElementById('incelemeStil')){
    const st = document.createElement('style'); st.id = 'incelemeStil';
    st.textContent = `.inceleme{position:fixed;inset:0;z-index:45;background:var(--bg);display:flex;flex-direction:column;padding:calc(10px + env(safe-area-inset-top)) 14px calc(10px + env(safe-area-inset-bottom))}
.inceleme .ust{display:flex;align-items:center;gap:8px}.inceleme .ust b{flex:1;font-size:17px}.inceleme .kapat{border:0;background:none;font-size:22px;color:var(--soluk)}
.inceleme .govde{flex:1;overflow:auto;margin-top:8px}.inceleme .bolum{border:1px solid var(--cizgi);background:var(--kart);border-radius:14px;padding:12px 14px;margin-bottom:10px}
.inceleme .bolum h3{margin:0 0 8px;font-size:15px}.inceleme .etiket{display:inline-block;border:1px solid var(--cizgi);border-radius:99px;padding:3px 9px;margin:0 6px 6px 0;font-size:12.5px;background:#fffaf3}
.inceleme table{width:100%;border-collapse:collapse;font-size:13px}.inceleme td{padding:5px 2px;border-bottom:1px solid #f3ece0;vertical-align:top}.inceleme td:last-child{text-align:right;white-space:nowrap;font-weight:700}
.inceleme li{margin-bottom:6px;font-size:13.5px}.inceleme .yz{white-space:pre-wrap;font-size:13.5px;line-height:1.5}`;
    document.head.appendChild(st);
  }
  const kapat = () => k.remove();
  k.innerHTML = `<div class="ust"><b>İnceleme · ${kacis(baslik)}</b><button class="kapat" aria-label="Kapat">✕</button></div><div class="govde"><div class="bolum"><h3>İnceleniyor…</h3><p class="not" id="iAdim">Çizimler okunuyor</p></div></div>`;
  k.querySelector('.kapat').onclick = kapat;
  const adim = m => { const x = k.querySelector('#iAdim'); if (x) x.textContent = m; };

  (async () => {
    const pdfMetinleri = [];
    for (const [i, p] of pdfler.entries()){ adim(`PDF okunuyor ${i + 1}/${pdfler.length}: ${p.ad}`); try { pdfMetinleri.push({ad: p.ad, metin: await pdfMetni(p.blob)}); } catch(e){ pdfMetinleri.push({ad: p.ad, metin: ''}); } }
    adim('Bilgiler çıkarılıyor');
    const R = cozumle({cizimler, pdfMetinleri, eksik});
    const etiketler = l => l.length ? l.map(([a, n]) => `<span class="etiket">${kacis(a)}${n > 1 ? ` <b>×${n}</b>` : ''}</span>`).join('') : '<span class="not">Bulunamadı</span>';
    const tablo = l => l.length ? `<table>${l.map(r => `<tr><td>${kacis(r.ad)}<div class="not" style="margin:0">${kacis(r.alt || '')}</div></td><td>${sayi(r.miktar)} ${r.birim}</td></tr>`).join('')}</table>` : '<p class="not">Bulunamadı</p>';
    const govde = () => `
      <div class="bolum"><h3>Özet</h3><p style="margin:0;font-size:14px">${cizimler.length} çizim, ${pdfler.length} PDF incelendi${eksik ? `, ${eksik} çizim hazır değil` : ''}. ${R.elekSembol.reduce((t, r) => t + r.miktar, 0).toLocaleString('tr-TR')} elektrik sembolü, ${sayi(R.kabloUz.reduce((t, r) => t + r.miktar, 0))} m kablo hattı sayıldı.</p>
        <div class="yanyana" style="margin-top:10px"><button class="dugme" id="iKesif">📋 Keşif ve maliyet</button><button class="dugme ikincil" id="iYaz">🖨 Yazdır / PDF</button></div></div>
      <div class="bolum"><h3>Keşif özeti: elektrik sembolleri</h3>${tablo(R.elekSembol)}</div>
      <div class="bolum"><h3>Kablo hatları (çizimden ölçülen)</h3>${tablo(R.kabloUz)}</div>
      <div class="bolum"><h3>Şartname ve proje bilgileri</h3>
        <p class="not" style="margin:0 0 4px">Kablo cinsleri</p>${etiketler(R.kablolar)}
        <p class="not" style="margin:8px 0 4px">Panolar</p>${etiketler(R.panolar)}
        <p class="not" style="margin:8px 0 4px">Sigortalar ve kaçak akım</p>${etiketler([...R.sigortalar, ...R.kacak])}
        ${R.trafo.length || R.guc.length ? `<p class="not" style="margin:8px 0 4px">Güç</p>${etiketler([...R.trafo, ...R.guc])}` : ''}
        <p class="not" style="margin:8px 0 4px">Projede geçen sistemler</p>${R.konular.length ? R.konular.map(a => `<span class="etiket">${kacis(a)}</span>`).join('') : '<span class="not">Bulunamadı</span>'}
        ${R.standartlar.length || R.yonetmelik.length ? `<p class="not" style="margin:8px 0 4px">Standart ve yönetmelikler</p>${etiketler([...R.yonetmelik, ...R.standartlar])}` : ''}</div>
      <div class="bolum"><h3>Eksik ve kontrol edilecek bilgiler</h3>${R.eksikler.length ? `<ul style="margin:0;padding-left:18px">${R.eksikler.map(e => `<li>${kacis(e)}</li>`).join('')}</ul>` : '<p class="not">Belirgin eksik bulunamadı.</p>'}</div>
      <div class="bolum"><h3>Öneriler</h3><div id="iYz" class="yz"><span class="not">Yapay zekâ önerileri hazırlanıyor…</span></div>
        <ul style="margin:10px 0 0;padding-left:18px">${yerelOneriler(R).map(e => `<li>${kacis(e)}</li>`).join('')}</ul></div>
      <p class="not">Sonuçlar çizim ve PDF yazılarından otomatik çıkarılır; yaklaşıktır, teklif öncesi kontrol edilmelidir.</p>`;
    k.querySelector('.govde').innerHTML = govde();
    k.querySelector('#iKesif').onclick = () => { kapat(); kesifAc(); };
    k.querySelector('#iYaz').onclick = () => {
      const b = document.getElementById('belge'); if (!b) return;
      const kopya = k.querySelector('.govde').cloneNode(true); kopya.querySelectorAll('button').forEach(x => x.remove());
      b.innerHTML = `<h1 style="font-size:18pt;margin:0 0 4px">Proje incelemesi</h1><p style="margin:0 0 12px">${kacis(baslik)} · ${new Date().toLocaleDateString('tr-TR')} · SantiyeX</p><div class="dosyaBaski" translate="no">${kopya.innerHTML}</div>`;
      setTimeout(() => yazdir('Inceleme-' + baslik.slice(0, 40)), 60);
    };
    // yapay zekâ önerileri: yalnız çıkarılan özet gönderilir
    const ozet = [`Proje: ${baslik}`, `Çizim: ${cizimler.length}, PDF: ${pdfler.length}`,
      'Elektrik sembolleri: ' + R.elekSembol.slice(0, 25).map(r => `${r.ad}=${r.miktar}`).join('; '),
      'Kablo hatları (m): ' + R.kabloUz.slice(0, 12).map(r => `${r.ad}=${Math.round(r.miktar)}`).join('; '),
      'Kablolar: ' + R.kablolar.map(([a, n]) => `${a}(${n})`).join(', '), 'Panolar: ' + R.panolar.map(([a]) => a).join(', '),
      'Sigortalar: ' + R.sigortalar.map(([a, n]) => `${a}(${n})`).join(', ') + ' ' + R.kacak.map(([a]) => a).join(', '),
      'Güç: ' + [...R.trafo, ...R.guc].map(([a]) => a).join(', '), 'Sistemler: ' + R.konular.join(', '), 'Eksikler: ' + R.eksikler.join(' | '),
      'Şartname metninden parçalar: ' + pdfMetinleri.map(p => p.metin.replace(/\s+/g, ' ')).join(' ').slice(0, 3500)].join('\n');
    const yz = k.querySelector('#iYz');
    try {
      const c = new AbortController(), z = setTimeout(() => c.abort(), 60000);
      const r = await fetch(SUNUCU + '/incele', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({baslik, ozet}), signal: c.signal}); clearTimeout(z);
      const j = await r.json();
      if (yz) yz.textContent = j.metin || 'Yapay zekâ önerisi alınamadı; aşağıdaki öneriler geçerli.';
    } catch(e){ if (yz) yz.textContent = 'Yapay zekâ önerisi için internet gerekiyor; aşağıdaki öneriler geçerli.'; }
  })().catch(e => { console.warn('inceleme', e); toast('İnceleme tamamlanamadı'); kapat(); });
  return k;
}
