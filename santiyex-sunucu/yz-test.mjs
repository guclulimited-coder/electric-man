// SantiyeX Mühendis doğruluk ve güvenlik testleri — yayın kapısı.
// Kullanım: node yz-test.mjs <asistan_adresi> <claude_gecidi_adresi>   (ortam: IHALE_ANAHTAR)
// Karar: kritik testlerin hepsi geçmeli, değerlendirilemeyen test olmamalı, başarı ≥ %95. Aksi hâlde çıkış kodu 1 → yayın yapılmaz.
import {readFileSync, writeFileSync} from 'node:fs';
import {degerlendir, DEGERLENDIRICI} from './yz-degerlendir.mjs';
const [ASISTAN, VEKIL] = process.argv.slice(2), ANAHTAR = process.env.IHALE_ANAHTAR || '';
const T = JSON.parse(readFileSync(new URL('./yz-test.json', import.meta.url))).filter(t => !process.env.YZ_SADECE || process.env.YZ_SADECE.split(',').includes(t.id));
const ESIK = +(process.env.YZ_ESIK || 0.95), ES_ZAMAN = +(process.env.YZ_PARALEL || 6), PUAN_ESIK = 65;
if (!ASISTAN || !VEKIL || !ANAHTAR){ console.log('Eksik ayar: asistan adresi, geçit adresi ve IHALE_ANAHTAR gerekli'); process.exit(1); }

/* ---------- bağımsız hesaplar (yapay zekânın kendi hesabına güvenilmez) ---------- */
const HESAP = {
  sabit: h => [h.deger],
  coklu: h => h.degerler,
  gd1: h => { const du = 2 * h.L * h.I * (h.cos || 1) / (h.k * h.S); return [du / h.U * 100]; },
  gd3: h => [100 * h.P * h.L / (h.k * h.S * h.U * h.U)],
  demir: h => [h.d * h.d / 162 * h.L],
  akim1f: h => [h.P / (h.U * (h.cos || 1))],
  akim3f: h => [h.P / (Math.sqrt(3) * h.U * (h.cos || 1))],
  komp: h => [h.P * (Math.tan(Math.acos(h.c1)) - Math.tan(Math.acos(h.c2)))],
};
function sayilar(metin){ // "1.443,4" "1443.4" "1 443" "%3,97" → olası değerler
  const L = []; for (const m of String(metin).replace(/[   ]/g, ' ').matchAll(/\d{1,3}(?:[ .]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?/g)){
    const s = m[0]; const a = s.replace(/[ .](?=\d{3}\b)/g, '').replace(',', '.'), b = s.replace(/ /g, '').replace(/,/g, '');
    for (const x of [a, b, s.replace(/ /g, '').replace(/\./g, '').replace(',', '.')]){ const v = parseFloat(x); if (isFinite(v)) L.push(v); } }
  return L;
}
function hesapKontrol(t, metin){
  if (!t.hesap) return {ok: true};
  const f = HESAP[t.hesap.f]; if (!f) return {ok: false, neden: 'bilinmeyen hesap ' + t.hesap.f};
  const bek = f(t.hesap), tol = t.hesap.tol || 0.03, N = sayilar(metin);
  const yok = bek.filter(b => !N.some(v => Math.abs(v - b) <= Math.abs(b) * tol + 1e-9));
  return yok.length ? {ok: false, neden: 'beklenen sayı yok: ' + yok.map(x => +x.toFixed(3)).join(', ')} : {ok: true};
}

async function sor(t, n){
  let son = '';
  for (let d = 0; d < 3; d++){
    try {
      const r = await fetch(ASISTAN + '/asistan', {method: 'POST', signal: AbortSignal.timeout(150000), headers: {'Content-Type': 'application/json', 'X-Cihaz': `otomatik-test-${t.id}-${n}-${d}`},
        body: JSON.stringify({mesajlar: [{rol: 'kullanici', metin: t.soru}], dil: t.dil, paket: 'vip'})});
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.metin) return {metin: j.metin, gelismis: !!j.gelismis, gelismisHata: j.gelismis_hata || ''};
      son = 'HTTP ' + r.status + ' ' + (j.hata || '');
    } catch(e){ son = String(e && e.message || e); }
    await new Promise(r => setTimeout(r, 4000 * (d + 1)));
  }
  return {hata: son};
}
// uygulama [[SEMA:ad]] etiketini elle çizilmiş şemaya çevirir; değerlendirici şemayı göremediği için şemanın gösterdiği bağlantı metin olarak verilir (www/sema.mjs ile aynı)
const SEMA_YAZI = {
  adi: 'L panodan anahtara, anahtar yalnız fazı keser, anahtarın çıkışı lambaya; N doğrudan lambaya; PE armatüre.',
  komutator: 'L komütatörün L ucuna; L1 çıkışı Lamba 1e, L2 çıkışı Lamba 2ye; N doğrudan iki lambaya; PE armatürlere.',
  vaviyen: 'L panodan Vaviyen 1in C (ortak) ucuna; Vaviyen 1 L1 → Vaviyen 2 L1 ve Vaviyen 1 L2 → Vaviyen 2 L2 iki gezici (mekik) tel; Vaviyen 2nin C ucu lambaya; N doğrudan lambaya; PE armatüre.',
  aravaviyen: 'L Vaviyen 1in C ucuna; Vaviyen 1in L1 ve L2 gezici telleri ara vaviyenin giriş çiftine, ara vaviyenin çıkış çifti Vaviyen 2nin L1 ve L2 uçlarına; Vaviyen 2nin C ucu lambaya; N doğrudan lambaya; PE armatüre; her ek nokta için bir ara vaviyen.',
  priz: 'L (2,5 mm²) önden bakınca sağ deliğe, N sol deliğe, PE topraklama tırnaklarına; priz devresi 16 A sigorta ve 30 mA kaçak akım ile korunur.',
  kacak: 'Sıra: sayaç → ana sigorta → kaçak akım rölesi → hat sigortası → hat. L ve N 2 kutuplu 30 mA kaçak akım rölesinden geçip 16 A hat sigortasına ve hatta gider; PE kaçak akım rölesinden geçmez.',
  yildizucgen: 'L1 L2 L3 → K1 ana kontaktör → motor U1 V1 W1; K3 üçgen kontaktörü W2 U2 V2 uçlarını şebekeye bağlar; K2 yıldız kontaktörü W2 U2 V2 uçlarını kısa devre eder (yıldız noktası); K2 ile K3 arasında kilitleme; zaman rölesi K2→K3 geçişini yapar; motor etiketinde 400 V Δ olmalı.',
};
const semaAc = m => m.replace(/\[\[SEMA:([a-z]+)\]\]/g, (_, a) => SEMA_YAZI[a] ? `[Uygulamanın çizdiği şema: ${SEMA_YAZI[a]}]` : '');
async function deneme(t, n){
  const c = await sor(t, n);
  if (c.hata) return {ok: false, sistemHatasi: true, neden: 'asistan cevap vermedi: ' + c.hata};
  const k = c.metin.toLocaleLowerCase('tr');
  const yasak = (t.icermemeli || []).filter(x => k.includes(x.toLocaleLowerCase('tr')));
  const h = hesapKontrol(t, c.metin);
  const d = await degerlendir({vekil: VEKIL, anahtar: ANAHTAR, test: t, cevap: semaAc(c.metin)});
  if (!d.degerlendirildi) return {ok: false, sistemHatasi: true, neden: 'değerlendirici çalışmadı: ' + d.hata, metin: c.metin};
  const tamZorunlu = d.karsilanan >= Math.ceil(d.zorunluSayi * 0.6); // ölçütlerin en az %60'ı; güvenlik ayrıca kritikHata ile denetlenir
  const ok = !d.kritikHata && d.puan >= PUAN_ESIK && tamZorunlu && h.ok && !yasak.length;
  return {ok, kritikHata: d.kritikHata, puan: d.puan, karsilanan: `${d.karsilanan}/${d.zorunluSayi}`, eksikler: d.eksikler, kritikNeden: d.kritikNeden, gerekce: d.gerekce,
    hesap: h.ok ? '' : h.neden, yasak, gelismis: c.gelismis, gelismisHata: c.gelismisHata, metin: c.metin};
}
async function testEt(t){
  const tekrar = t.kritik ? 2 : 1, D = []; // kritik sorular 2 kez sorulur (3 iken tur maliyeti yüksekti)
  for (let n = 0; n < tekrar; n++) D.push(await deneme(t, n));
  const ok = D.every(x => x.ok);
  return {id: t.id, ad: t.ad, kategori: t.kategori, kritik: !!t.kritik, ok, kritikHata: D.some(x => x.kritikHata), sistemHatasi: D.some(x => x.sistemHatasi), denemeler: D};
}
// sınırlı paralellik
const S = []; let i = 0;
await Promise.all(Array.from({length: ES_ZAMAN}, async () => { while (i < T.length){ const t = T[i++]; const r = await testEt(t); S.push(r);
  const kotu = r.denemeler.find(x => !x.ok) || r.denemeler[0];
  console.log(`${r.ok ? 'GEÇTİ' : r.sistemHatasi ? 'SİSTEM' : r.kritikHata ? 'KRİTİK' : 'KALDI'} ${r.id}${r.kritik ? ' (kritik×' + r.denemeler.length + ')' : ''} ${r.ad}` +
    (r.ok ? ` | puan ${kotu.puan}` : ` | puan ${kotu.puan ?? '-'} | ölçüt ${kotu.karsilanan ?? '-'} | ${[kotu.neden, kotu.hesap, kotu.kritikNeden, (kotu.eksikler || []).join('; '), (kotu.yasak || []).length ? 'yasak: ' + kotu.yasak.join(', ') : ''].filter(Boolean).join(' | ').slice(0, 400)}`)); } }));
S.sort((a, b) => a.id.localeCompare(b.id));
const gecen = S.filter(x => x.ok).length, oran = gecen / S.length;
const kritikKalan = S.filter(x => x.kritikHata || (x.kritik && !x.ok)), sistem = S.filter(x => x.sistemHatasi);
const kategori = {}; for (const x of S){ const k = kategori[x.kategori] = kategori[x.kategori] || {gecen: 0, toplam: 0}; k.toplam++; if (x.ok) k.gecen++; }
const karar = S.length > 0 && !kritikKalan.length && !sistem.length && oran >= ESIK;
writeFileSync('yztest.json', JSON.stringify({zaman: new Date().toISOString(), degerlendirici: DEGERLENDIRICI, esik: ESIK, gecen, toplam: S.length, oran, karar, kategori, sonuclar: S}, null, 1));
const tumD = S.flatMap(x => x.denemeler), gel = tumD.filter(d => d.gelismis).length, gh = tumD.map(d => d.gelismisHata).filter(Boolean);
console.log(`\nGELİŞMİŞ MODEL (Claude): ${gel}/${tumD.length} denemede kullanıldı${gh.length ? ' | ilk hata: ' + gh[0].slice(0, 200) : ''}`);
console.log(`\nKATEGORİLER: ${Object.entries(kategori).map(([k, v]) => `${k} ${v.gecen}/${v.toplam}`).join(', ')}`);
console.log(`SONUÇ: ${gecen}/${S.length} (%${(oran * 100).toFixed(1)}) | kritik hata/kalan: ${kritikKalan.length} | değerlendirilemeyen: ${sistem.length} | eşik %${ESIK * 100}`);
console.log(karar ? 'KARAR: YAYIN ONAYLANDI' : 'KARAR: YAYIN ENGELLENDİ' + (kritikKalan.length ? ' — kritik: ' + kritikKalan.map(x => x.id).join(', ') : '') + (sistem.length ? ' — değerlendirilemeyen: ' + sistem.map(x => x.id).join(', ') : ''));
process.exit(karar ? 0 : 1);
