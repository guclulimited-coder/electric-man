// SantiyeX — belge tarama (3 Aralık 2026): seri çekim, kalıcı taslak, sayfa düzenleme, tek / ayrı / gruplu PDF, taramalar arşivi.
// Her şey telefonda yapılır; fotoğraflar sunucuya gitmez. Taslak IndexedDB'de durur: uygulama kapansa da tarama kaybolmaz.
import * as T from './tarama.mjs';

const istek = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const VT = {
  db: null,
  ac(){ return this.db || (this.db = new Promise((ok, no) => { const r = indexedDB.open('santiyex-tarama', 1);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('sayfa')) d.createObjectStore('sayfa', {keyPath: 'id'}); if (!d.objectStoreNames.contains('arsiv')) d.createObjectStore('arsiv', {keyPath: 'id'}); };
    r.onsuccess = () => ok(r.result); r.onerror = () => { this.db = null; no(r.error); }; })); },
  async is(depo, mod, f){ const d = await this.ac(), tx = d.transaction(depo, mod), s = tx.objectStore(depo); const r = f(s); const v = r ? await istek(r) : undefined; await new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = () => no(tx.error); tx.onabort = () => no(tx.error); }); return v; },
  koy(depo, v){ return this.is(depo, 'readwrite', s => s.put(v)); },
  al(depo, id){ return this.is(depo, 'readonly', s => s.get(id)); },
  sil(depo, id){ return this.is(depo, 'readwrite', s => s.delete(id)); },
  hepsi(depo){ return this.is(depo, 'readonly', s => s.getAll()); },
};
export const vtHazir = () => VT.ac();

const yeniId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const tuval = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const blobYap = (c, kalite) => new Promise(ok => c.toBlob(ok, 'image/jpeg', kalite));
const resim = kaynak => new Promise((ok, no) => { const u = URL.createObjectURL(kaynak), im = new Image(); im.onload = () => { ok(im); setTimeout(() => URL.revokeObjectURL(u), 1000); }; im.onerror = () => { URL.revokeObjectURL(u); no(new Error('RESIM')); }; im.src = u; });
const BOYUT = n => n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const KALITE = {kucuk: [1100, .6, 'Küçük dosya'], std: [2000, .85, 'Standart'], ayr: [2800, .92, 'Ayrıntılı']};
const FILTRE = {ay: 'Aydınlatılmış renkli (önerilen)', sb: 'Siyah-beyaz belge', gri: 'Gri', renk: 'Renkli, dokunulmamış'};
const adTemiz = a => (String(a || '').trim() || 'tarama').replace(/[\\/:*?"<>|]/g, '-').slice(0, 80);

/** Sayfayı ham fotoğraftan üretir (kırpma + perspektif + görünüm + döndürme); en uzun kenar enBuyuk pikseli geçmez. */
export async function sayfaIsle(s, enBuyuk){
  const im = await resim(s.ham), W = im.width, H = im.height, c = tuval(W, H), cx = c.getContext('2d'); cx.drawImage(im, 0, 0);
  const q = T.sirala(s.kose.map(k => k.slice())), uz = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let gw = (uz(q[0], q[1]) + uz(q[3], q[2])) / 2, gh = (uz(q[0], q[3]) + uz(q[1], q[2])) / 2; const k = Math.min(1, enBuyuk / Math.max(gw, gh)); gw = Math.max(8, Math.round(gw * k)); gh = Math.max(8, Math.round(gh * k));
  const duz = T.duzelt(cx.getImageData(0, 0, W, H).data, W, H, q, gw, gh);
  // siyah-beyaz seçiliyken fotoğraflı belge (kimlik, pasaport) simsiyah çıkar; böyle sayfa kendiliğinden renkli aydınlatılır
  if (s.filtre === 'sb' && s.fotolu == null && gw * gh <= 400000) s.fotolu = T.fotoVar(duz, gw, gh) ? 1 : 0;
  const out = T.filtre(duz, gw, gh, s.filtre === 'sb' && s.fotolu ? 'ay' : (s.filtre || 'ay'));
  let oc = tuval(gw, gh); oc.getContext('2d').putImageData(new ImageData(out, gw, gh), 0, 0);
  const don = ((s.don || 0) % 4 + 4) % 4;
  if (don){ const r = tuval(don % 2 ? gh : gw, don % 2 ? gw : gh), rx = r.getContext('2d'); rx.translate(r.width / 2, r.height / 2); rx.rotate(don * Math.PI / 2); rx.drawImage(oc, -gw / 2, -gh / 2); oc = r; }
  return oc;
}
/** Bulanıklık ölçüsü: küçültülmüş gri görüntüde Laplace değişintisi (düşükse fotoğraf bulanık olabilir). */
export function netlik(c){
  const k = Math.min(1, 480 / Math.max(c.width, c.height)), w = Math.max(8, Math.round(c.width * k)), h = Math.max(8, Math.round(c.height * k)), t = tuval(w, h), x = t.getContext('2d'); x.drawImage(c, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0; i < w * h; i++) g[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2];
  let t1 = 0, t2 = 0, n = 0; for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++){ const i = y * w + xx, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; t1 += l; t2 += l * l; n++; }
  const o = t1 / n; return t2 / n - o * o;
}
/** Sayfaları çıktı biçimine göre belgelere böler: tek | ayri | grup (bol: yeni belge başlatan sayfa kimlikleri). */
export function belgelereBol(sira, cikti, bol = []){
  if (!sira.length) return [];
  if (cikti === 'ayri') return sira.map(id => [id]);
  if (cikti !== 'grup') return [sira.slice()];
  const G = []; for (const id of sira){ if (!G.length || bol.includes(id)) G.push([]); G[G.length - 1].push(id); } return G;
}

export function kur({ekran, toast, perde, kacis, depo, Reklam, santiyeler = async () => [], dosyaAraci = null}){
  const metaAl = () => ({ad: '', sira: [], bol: [], cikti: 'tek', kalite: 'std', filtre: depo.al('taramaFiltre', 'ay'), ...(depo.al('taramaTaslak', null) || {})});
  let M = metaAl(); const S = new Map(); // kimlik → sayfa kaydı
  const metaYaz = () => { depo.koy('taramaTaslak', M); };
  const varsayilanAd = () => 'tarama-' + new Date().toISOString().slice(0, 10);
  let yuklendi = false;
  async function yukle(){ if (yuklendi) return;
    // 6 Aralık 2026: varsayılan görünüm siyah-beyazdan aydınlatılmış renkliye alındı; eski kayıtlı tercih bir kez yenilenir
    if (!depo.al('taramaAyGecis', false)){ depo.koy('taramaAyGecis', true); depo.koy('taramaFiltre', 'ay'); const t = depo.al('taramaTaslak', null); if (t && t.filtre === 'sb'){ t.filtre = 'ay'; depo.koy('taramaTaslak', t); } }
    // ikinci geçiş: "Renkli, dokunulmamış" seçili kalanlar da bir kez aydınlatılmış (net) görünüme alınır; isteyen yeniden seçebilir
    if (!depo.al('taramaAyGecis2', false)){ depo.koy('taramaAyGecis2', true); if (depo.al('taramaFiltre', 'ay') === 'renk') depo.koy('taramaFiltre', 'ay'); const t = depo.al('taramaTaslak', null); if (t && t.filtre === 'renk'){ t.filtre = 'ay'; depo.koy('taramaTaslak', t); } }
    M = metaAl(); S.clear();
    try { for (const s of await VT.hepsi('sayfa')) S.set(s.id, s); } catch(e){}
    M.sira = M.sira.filter(id => S.has(id)); for (const id of S.keys()) if (!M.sira.includes(id)) M.sira.push(id); // taslaktaki her sayfa görünür kalsın
    M.bol = M.bol.filter(id => S.has(id)); metaYaz(); yuklendi = true; }

  // kalıcı dosya seçiciler: ekran yeniden çizilse de seri çekim sürer
  const giris = (cok, kamera) => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.hidden = true; if (cok) i.multiple = true; if (kamera) i.setAttribute('capture', 'environment'); document.body.appendChild(i); return i; };
  const kameraG = giris(false, true), galeriG = giris(true, false);
  let kuyruk = Promise.resolve(), degisen = null; // degisen: "tekrar çek" ile değiştirilecek sayfa
  const al = e => { const L = [...e.target.files]; e.target.value = ''; if (!L.length) return; const hedef = degisen; degisen = null;
    kuyruk = kuyruk.then(async () => { for (const f of L) await kirp({dosya: f, hedef, seri: e.target === kameraG && !hedef}); }).catch(er => { console.warn(er); toast('Fotoğraf işlenemedi'); }).then(() => ciz()); };
  kameraG.onchange = al; galeriG.onchange = al;

  // 6 Aralık 2026: çekim artık elle. Kamera canlı açılır, kâğıt yeşil çerçeveyle gösterilir ama düğmeye basılmadan çekilmez (hazır tarayıcılar kendi kendine çekiyordu).
  // iPhone: sayfa güvenli sayılmadığı için tarayıcı kamerası yok; yerel kamera ekranı (belgeKamera) açılır ve düzeltilmiş sayfalar döner.
  // Android ve tarayıcı: aşağıdaki kamera ekranı. İkisi de yoksa telefonun kamera uygulaması + kenar ayarlama ekranı kullanılır.
  const yerel = () => window.EMNative && window.EMNative.call ? window.EMNative : null;
  const yerelKameraVar = () => !!yerel() && yerel().platform === 'ios' && !depo.al('taramaKameraYok', false);
  const canliVar = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && !depo.al('taramaCanliYok', false);
  const cv = m => window.SXCevir ? window.SXCevir(m) : m;
  let taraniyor = false;
  /** Yerel taraftan gelen düzeltilmiş sayfaları (adres listesi) taslağın sonuna ekler. */
  async function sayfalariEkle(L){
    if (!L.length) return;
    toast(`${L.length} sayfa ekleniyor…`); let eklenen = 0, neden = '';
    for (const u of L){
      try {
        // önce adresinden okunur; olmazsa (iPhone'da görüldü) içerik doğrudan yerel taraftan istenir
        let im; try { const c0 = await fetch(u); if (!c0.ok) throw new Error('OKUNAMADI ' + c0.status); im = await resim(new Blob([await c0.arrayBuffer()], {type: 'image/jpeg'})); }
        catch(e1){ const y = await yerel().call({action: 'belgeSayfa', yol: u}); if (!y || !y.b64) throw e1; const ik = atob(y.b64), d = new Uint8Array(ik.length); for (let i = 0; i < ik.length; i++) d[i] = ik.charCodeAt(i); im = await resim(new Blob([d], {type: 'image/jpeg'})); }
        const k = Math.min(1, 2800 / Math.max(im.width, im.height)), W = Math.round(im.width * k), Hh = Math.round(im.height * k), c = tuval(W, Hh); c.getContext('2d').drawImage(im, 0, 0, W, Hh);
        const s = {id: yeniId(), ham: await blobYap(c, .93), W, H: Hh, kose: [[0, 0], [W, 0], [W, Hh], [0, Hh]], filtre: M.filtre, don: 0, bulanik: false, hazir: 1, zaman: Date.now()};
        if (!s.ham) throw 0; await kucukYap(s); await sayfaKaydet(s); M.sira.push(s.id); metaYaz(); eklenen++; c.width = c.height = 0;
      } catch(e){ if (e && e.name === 'QuotaExceededError'){ toast('Telefonda yer kalmadı'); break; } neden = String((e && (e.message || e.name)) || e || '').slice(0, 40); }
    }
    if (eklenen < L.length) toast(`${L.length - eklenen} sayfa eklenemedi` + (neden ? ' · ' + neden : ''));
    Reklam && Reklam.islem && Reklam.islem();
  }
  async function cek(){
    if (taraniyor) return; taraniyor = true;
    try {
      if (yerelKameraVar()){
        try { const r = await yerel().call({action: 'belgeKamera', tamam: cv('Tamam'), ipucu: cv('Kâğıdı çerçeveye al, düğmeye bas')}); await sayfalariEkle((r && r.sayfalar) || []); return; }
        catch(e){ if (String(e && e.message || e).includes('IZIN')){ toast('Kamera izni verilmedi; Ayarlar > SantiyeX > Kamera'); return; } depo.koy('taramaKameraYok', true); }
      }
      if (canliVar()){ const r = await canliKamera(); if (r !== 'YOK') return; depo.koy('taramaCanliYok', true); }
      kameraG.click();
    } finally { taraniyor = false; await ciz(); }
  }
  /** Bir tuvaldeki kâğıdın köşelerini bulur (tuval ölçüsünde); bulunamazsa null. */
  function koseBul(c){
    const W = c.width, Hh = c.height, kk = 320 / Math.max(W, Hh), w = Math.round(W * kk), h = Math.round(Hh * kk), kc = tuval(w, h), kx = kc.getContext('2d', {willReadFrequently: true}); kx.filter = 'blur(2px)'; kx.drawImage(c, 0, 0, w, h);
    const d = kx.getImageData(0, 0, w, h).data, gri = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) gri[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2];
    const bul = T.kagitBul(gri, w, h); return bul.bulundu ? bul.koseler.map(([x, y]) => [x / kk, y / kk]) : null;
  }
  /** Canlı kamera ekranı: kâğıt yeşil çerçeveyle gösterilir, çekim düğmesine basınca sayfa alınır; art arda çekilir, "Tamam" ile kapanır. */
  function canliKamera(){
    return new Promise(async bitti => {
      try { if (yerel() && yerel().platform !== 'ios'){ const iz = await yerel().call({action: 'kameraIzin'}); if (!iz || !iz.ok){ toast('Kamera izni verilmedi; Ayarlar > Uygulamalar > SantiyeX > İzinler'); return bitti('IZIN'); } } } catch(e){ return bitti('YOK'); }
      let akis; try { akis = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: {ideal: 'environment'}, width: {ideal: 3840}, height: {ideal: 2160}}}); }
      catch(e){ if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')){ toast('Kamera izni verilmedi'); return bitti('IZIN'); } return bitti('YOK'); }
      const kap = document.createElement('div'); kap.className = 'tkam';
      kap.innerHTML = `<style>.tkam{position:fixed;inset:0;z-index:60;background:#000;color:#fff;display:flex;flex-direction:column;touch-action:none}.tkam .ust{display:flex;justify-content:space-between;padding:calc(env(safe-area-inset-top) + 8px) 12px 8px}.tkam .ust button{background:rgba(255,255,255,.14);border:0;color:#fff;border-radius:999px;width:44px;height:44px;font-size:20px}.tkam .orta{flex:1;position:relative;overflow:hidden}.tkam video,.tkam svg{position:absolute;inset:0;width:100%;height:100%}.tkam video{object-fit:contain}.tkam .ipucu{position:absolute;left:0;right:0;bottom:8px;text-align:center;font:600 13px system-ui;text-shadow:0 1px 3px #000}.tkam .alt{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:14px 18px calc(env(safe-area-inset-bottom) + 18px)}.tkam .son{grid-column:1}.tkam .cekim{grid-column:2}.tkam .tamam{grid-column:3}.tkam .cekim{width:74px;height:74px;border-radius:50%;border:4px solid #1fd18b;background:#fff;box-shadow:inset 0 0 0 4px #000}.tkam .cekim:active{transform:scale(.94)}.tkam .son{justify-self:start;position:relative;width:52px;height:68px;border-radius:6px;background:#222 center/cover;border:1px solid #555}.tkam .son b{position:absolute;top:-8px;right:-8px;background:#e5484d;border-radius:999px;min-width:22px;height:22px;font:700 12px/22px system-ui;text-align:center}.tkam .tamam{justify-self:end;background:#1fd18b;color:#042;border:0;border-radius:10px;padding:12px 18px;font:700 15px system-ui}.tkam .flas{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity .25s}</style>
        <div class="ust"><button id="kKapat" aria-label="Kapat">✕</button><button id="kIsik" aria-label="Işık" hidden>⚡</button></div>
        <div class="orta"><video playsinline autoplay muted></video><svg preserveAspectRatio="xMidYMid meet"><polygon fill="rgba(31,209,139,.22)" stroke="#1fd18b" stroke-linejoin="round"/></svg><div class="flas"></div><div class="ipucu">Kâğıdı çerçeveye al, düğmeye bas</div></div>
        <div class="alt"><div class="son" hidden><b>0</b></div><span></span><button class="cekim" id="kCek" aria-label="Çek"></button><button class="tamam" id="kTamam" hidden>Tamam</button></div>`;
      // ızgara: [son | çekim | tamam]; boş span yerleşimi bozmasın
      kap.querySelector('.alt span').remove();
      document.body.appendChild(kap);
      const v = kap.querySelector('video'), svg = kap.querySelector('svg'), pol = kap.querySelector('polygon'), son = kap.querySelector('.son'), q = x => kap.querySelector(x);
      v.srcObject = akis; try { await v.play(); } catch(e){}
      const iz = akis.getVideoTracks()[0]; let isik = false;
      try { if (iz.getCapabilities && iz.getCapabilities().torch){ q('#kIsik').hidden = false; q('#kIsik').onclick = async () => { isik = !isik; try { await iz.applyConstraints({advanced: [{torch: isik}]}); } catch(e){} q('#kIsik').style.background = isik ? '#1fd18b' : ''; }; } } catch(e){}
      let acik = true, mesgul = false, sayi = 0, sonKose = null, isler = Promise.resolve();
      const kare = enB => { const vw = v.videoWidth, vh = v.videoHeight; if (!vw || !vh) return null; const k = Math.min(1, enB / Math.max(vw, vh)), c = tuval(Math.round(vw * k), Math.round(vh * k)); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); return c; };
      const bak = () => { if (!acik) return; if (!mesgul && document.visibilityState === 'visible'){ const c = kare(480); if (c){ svg.setAttribute('viewBox', `0 0 ${c.width} ${c.height}`); pol.setAttribute('stroke-width', c.width / 110); let k = null; try { k = koseBul(c); } catch(e){} sonKose = k; pol.setAttribute('points', k ? k.map(p => p.join(',')).join(' ') : ''); c.width = c.height = 0; } } setTimeout(bak, 280); };
      setTimeout(bak, 400);
      const kapat = sonuc => { if (!acik) return; acik = false; try { akis.getTracks().forEach(t => t.stop()); } catch(e){} v.srcObject = null; isler.then(() => { kap.remove(); removeEventListener('popstate', geri); bitti(sonuc); }); };
      const geri = () => kapat('TAMAM'); history.pushState({tkam: 1}, ''); addEventListener('popstate', geri);
      const cik = () => { if (history.state && history.state.tkam) history.back(); else kapat('TAMAM'); };
      q('#kKapat').onclick = cik; q('#kTamam').onclick = cik;
      q('#kCek').onclick = () => {
        if (mesgul || !acik) return; const yedek = kare(2800); if (!yedek) return; mesgul = true;
        const fl = kap.querySelector('.flas'); fl.style.transition = 'none'; fl.style.opacity = .8; requestAnimationFrame(() => { fl.style.transition = ''; fl.style.opacity = 0; });
        try { navigator.vibrate && navigator.vibrate(20); } catch(e){}
        isler = isler.then(async () => {
          let c = yedek;
          try {
            // telefon destekliyorsa görüntü karesi yerine gerçek fotoğraf çekilir: çok daha net
            if (window.ImageCapture){ try { const f = await Promise.race([new ImageCapture(iz).takePhoto(), new Promise((_, no) => setTimeout(() => no(new Error('SURE')), 4000))]); const im = await resim(f);
              if (im.width * im.height > yedek.width * yedek.height * 1.2){ const k = Math.min(1, 2800 / Math.max(im.width, im.height)); c = tuval(Math.round(im.width * k), Math.round(im.height * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); yedek.width = yedek.height = 0; } } catch(e){} }
            const W = c.width, Hh = c.height; let kose = null; try { kose = koseBul(c); } catch(e){}
            if (!kose) kose = [[0, 0], [W, 0], [W, Hh], [0, Hh]];
            const s = {id: yeniId(), ham: await blobYap(c, .93), W, H: Hh, kose, filtre: M.filtre, don: 0, bulanik: netlik(c) < 18, zaman: Date.now()};
            if (!s.ham) throw new Error('BLOB'); await kucukYap(s); await sayfaKaydet(s); M.sira.push(s.id); metaYaz(); sayi++;
            son.hidden = false; son.style.backgroundImage = `url(${s.kucuk})`; son.querySelector('b').textContent = sayi; q('#kTamam').hidden = false;
          } catch(e){ toast(e && e.name === 'QuotaExceededError' ? 'Telefonda yer kalmadı; sayfa kaydedilemedi' : 'Sayfa hazırlanamadı'); }
          c.width = c.height = 0; mesgul = false;
        });
      };
    });
  }

  async function kucukYap(s){ const c = await sayfaIsle(s, 320); s.kucuk = c.toDataURL('image/jpeg', .7); }
  async function sayfaKaydet(s){ await VT.koy('sayfa', s); S.set(s.id, s); }

  /** Kenar ayarlama: yeni fotoğraf (dosya) ya da var olan sayfanın yeniden kırpılması (sayfa). */
  function kirp({dosya, sayfa, hedef, seri}){
    return new Promise(async bitti => {
      let im; try { im = await resim(dosya || sayfa.ham); } catch(e){ toast('Fotoğraf açılamadı'); return bitti(); }
      const k = sayfa ? 1 : Math.min(1, 2000 / Math.max(im.width, im.height)), W = Math.round(im.width * k), Hh = Math.round(im.height * k);
      const c = tuval(W, Hh), cx = c.getContext('2d'); cx.drawImage(im, 0, 0, W, Hh);
      let kose, bulundu = true;
      if (sayfa) kose = sayfa.kose.map(q => q.slice());
      else { const kk = 320 / Math.max(W, Hh), w = Math.round(W * kk), h = Math.round(Hh * kk), kc = tuval(w, h), kx = kc.getContext('2d'); kx.filter = 'blur(2px)'; kx.drawImage(c, 0, 0, w, h);
        const d = kx.getImageData(0, 0, w, h).data, gri = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) gri[i] = .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2];
        const bul = T.kagitBul(gri, w, h); bulundu = bul.bulundu; kose = bul.koseler.map(([x, y]) => [x / kk, y / kk]); }
      const net = sayfa ? null : netlik(c), bulanik = net !== null && net < 18;
      perde(`<h2>Kenarları ayarla</h2><p class="alt-baslik">${bulundu ? 'Kâğıt bulundu. Gerekirse turuncu noktaları sürükle.' : 'Kâğıt bulunamadı; turuncu noktaları köşelere sürükle.'}</p>
        ${bulanik ? '<p class="not" style="background:#fff3df;border-radius:10px;padding:8px 10px;margin:0 0 8px">⚠ Fotoğraf bulanık görünüyor. Yazılar okunmuyorsa Vazgeç deyip yeniden çek.</p>' : ''}
        <div class="kirp" id="kirp" style="max-width:${Math.round(Math.min(480, 56 * innerHeight / 100 * W / Hh))}px"><svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none"><polygon id="cerceve" fill="rgba(252,163,17,.15)" stroke="#fca311" stroke-width="${W / 200}"/>${[0, 1, 2, 3].map(i => `<circle class="tutamak" data-k="${i}" r="${W / 28}"/>`).join('')}</svg></div>
        <p style="margin:6px 0 0;text-align:center"><a href="#" id="tTum">Kırpma, fotoğrafın tamamını al</a></p>
        <div class="yanyana">${seri ? '<button class="dugme" id="tSira">Ekle, sıradakini çek 📷</button>' : ''}<button class="dugme${seri ? ' ikincil' : ''}" id="tEkle">${sayfa ? 'Kaydet' : seri ? 'Ekle ve bitir' : 'Düzelt ve ekle'}</button><button class="dugme ikincil" id="tVaz">Vazgeç</button></div>`, (p, kapat) => {
        const kap = p.querySelector('#kirp'); kap.prepend(c);
        const cizK = () => { p.querySelector('#cerceve').setAttribute('points', kose.map(q => q.join(',')).join(' ')); p.querySelectorAll('.tutamak').forEach((t, i) => { t.setAttribute('cx', kose[i][0]); t.setAttribute('cy', kose[i][1]); }); };
        cizK(); let surukle = -1;
        const nokta = e => { const r = kap.getBoundingClientRect(); return [Math.max(0, Math.min(W, (e.clientX - r.left) / r.width * W)), Math.max(0, Math.min(Hh, (e.clientY - r.top) / r.height * Hh))]; };
        kap.addEventListener('pointerdown', e => { const q = nokta(e); let en = Infinity; kose.forEach((kk, i) => { const d = Math.hypot(kk[0] - q[0], kk[1] - q[1]); if (d < en){ en = d; surukle = i; } }); if (en > W / 6) surukle = -1; else { kap.setPointerCapture(e.pointerId); kose[surukle] = q; cizK(); } });
        kap.addEventListener('pointermove', e => { if (surukle < 0) return; kose[surukle] = nokta(e); cizK(); });
        kap.addEventListener('pointerup', () => { surukle = -1; });
        p.querySelector('#tTum').onclick = e => { e.preventDefault(); kose = [[0, 0], [W, 0], [W, Hh], [0, Hh]]; cizK(); };
        let calisiyor = false;
        const ekle = async () => { if (calisiyor) return; calisiyor = true;
          try {
            if (sayfa){ sayfa.kose = kose; await kucukYap(sayfa); await sayfaKaydet(sayfa); }
            else { const s = {id: hedef ? hedef.id : yeniId(), ham: await blobYap(c, .88), W, H: Hh, kose, filtre: hedef ? hedef.filtre : M.filtre, don: 0, bulanik, zaman: Date.now()};
              if (!s.ham) throw new Error('BLOB'); await kucukYap(s); await sayfaKaydet(s);
              if (!hedef){ M.sira.push(s.id); metaYaz(); } }
            Reklam && Reklam.islem && Reklam.islem();
          } catch(e){ console.warn(e); toast(e && e.name === 'QuotaExceededError' ? 'Telefonda yer kalmadı; sayfa kaydedilemedi' : 'Sayfa hazırlanamadı'); }
          kapat(); bitti(); };
        p.querySelector('#tEkle').onclick = () => { toast('Sayfa hazırlanıyor…'); setTimeout(ekle, 30); };
        const sr = p.querySelector('#tSira'); if (sr) sr.onclick = () => { kameraG.click(); toast(`Sayfa ${M.sira.length + 1} hazırlanıyor…`); setTimeout(ekle, 30); }; // kamera, dokunuşla aynı anda açılır
        p.querySelector('#tVaz').onclick = () => { kapat(); bitti(); };
        p.onclick = null;
      });
    });
  }

  /* ---------- sayfa işlemleri ---------- */
  function sayfaMenu(id){
    const s = S.get(id), i = M.sira.indexOf(id); if (!s) return;
    perde(`<h2>Sayfa ${i + 1}</h2><div style="text-align:center"><img src="${s.kucuk}" alt="" id="smR" style="max-width:100%;max-height:46vh;border-radius:8px;border:1px solid var(--cizgi)"></div>
      ${s.bulanik ? '<p class="not" style="margin:6px 0 0">⚠ Bu sayfa bulanık olabilir; büyüterek kontrol et.</p>' : ''}
      <div class="secenekler" style="grid-template-columns:1fr 1fr;gap:6px;margin-top:10px">
        <button data-m="buyut">🔍 Büyüt</button><button data-m="don">⟳ Döndür</button>
        <button data-m="once" ${i ? '' : 'disabled'}>◀ Öne al</button><button data-m="sonra" ${i < M.sira.length - 1 ? '' : 'disabled'}>Sona doğru ▶</button>
        <button data-m="kirp">✂ Yeniden kırp</button><button data-m="tekrar">📷 Tekrar çek</button>
        <button data-m="filtre">🎨 Görünüm</button><button data-m="araya">＋ Sonrasına sayfa çek</button>
        ${i ? `<button data-m="bol" style="grid-column:1/3">${M.bol.includes(id) ? '✓ Yeni belge buradan başlıyor (kaldır)' : '📑 Yeni belgeyi buradan başlat'}</button>` : ''}
        <button data-m="sil" style="grid-column:1/3;color:var(--kotu)">Sayfayı sil</button></div>`, (p, kapat) => {
      p.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => { const m = b.dataset.m;
        if (m === 'buyut'){ const c = await sayfaIsle(s, 1600); return perde(`<div style="overflow:auto;max-height:80vh"><img src="${c.toDataURL('image/jpeg', .85)}" alt="" style="width:200%;max-width:none"></div><p class="not">Kaydırarak kontrol et.</p>`, () => {}); }
        if (m === 'don'){ s.don = ((s.don || 0) + 1) % 4; await kucukYap(s); await sayfaKaydet(s); p.querySelector('#smR').src = s.kucuk; return ciz(); }
        if (m === 'once' || m === 'sonra'){ const j = i + (m === 'once' ? -1 : 1); M.sira.splice(i, 1); M.sira.splice(j, 0, id); metaYaz(); kapat(); return ciz(); }
        if (m === 'kirp'){ kapat(); await kirp({sayfa: s}); return ciz(); }
        if (m === 'tekrar'){ degisen = s; kameraG.click(); return kapat(); }
        if (m === 'araya'){ kapat(); const once = M.sira.length; arayaYer = i + 1; kameraG.click(); return; }
        if (m === 'bol'){ M.bol = M.bol.includes(id) ? M.bol.filter(x => x !== id) : [...M.bol, id]; if (M.bol.length) M.cikti = 'grup'; metaYaz(); kapat(); return ciz(); }
        if (m === 'filtre'){ kapat(); return filtreSec(s); }
        if (m === 'sil'){ await VT.sil('sayfa', id).catch(() => {}); S.delete(id); M.sira = M.sira.filter(x => x !== id); M.bol = M.bol.filter(x => x !== id); metaYaz(); kapat(); return ciz(); } // dosya adı korunur
      });
    });
  }
  let arayaYer = null; // "sonrasına sayfa çek": yeni sayfa bu sıraya yerleşir
  function filtreSec(s){
    perde(`<h2>Görünüm</h2><label>Görünüm</label><select id="fS">${Object.entries(FILTRE).map(([k, a]) => `<option value="${k}" ${k === (s.filtre || 'ay') ? 'selected' : ''}>${a}</option>`).join('')}</select>
      <div class="yanyana"><button class="dugme" id="fB">Yalnız bu sayfa</button><button class="dugme ikincil" id="fH">Bütün sayfalar</button></div>`, (p, kapat) => {
      const uygula = async hepsi => { const f = p.querySelector('#fS').value, L = hepsi ? M.sira.map(id => S.get(id)) : [s]; kapat(); toast('Görünüm uygulanıyor…');
        for (const x of L){ x.filtre = f; x.fotolu = 0; await kucukYap(x); await sayfaKaydet(x); } if (hepsi){ M.filtre = f; depo.koy('taramaFiltre', f); metaYaz(); } ciz(); };
      p.querySelector('#fB').onclick = () => uygula(false); p.querySelector('#fH').onclick = () => uygula(true);
    });
  }

  /* ---------- PDF ---------- */
  async function pdfUret(durum){
    const [enB, kal] = KALITE[M.kalite] || KALITE.std, G = belgelereBol(M.sira, M.cikti, M.bol), ad = adTemiz(M.ad || varsayilanAd()), sonuc = []; let n = 0;
    for (let g = 0; g < G.length; g++){ const sayfalar = [];
      for (const id of G[g]){ durum(`Sayfa ${++n}/${M.sira.length} hazırlanıyor`); await new Promise(ok => setTimeout(ok, 0));
        const c = await sayfaIsle(S.get(id), enB), b = await blobYap(c, kal); sayfalar.push({jpeg: new Uint8Array(await b.arrayBuffer()), w: c.width, h: c.height}); c.width = c.height = 0; }
      sonuc.push({ad: G.length > 1 ? `${ad}-${g + 1}` : ad, veri: T.pdfYap(sayfalar), sayfa: sayfalar.length}); }
    return sonuc;
  }
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  async function paylas(L){ // L: [{ad, veri}]; birden çok belge ZIP olarak paylaşılır
    let ad, veri, mime;
    if (L.length === 1){ ad = L[0].ad + '.pdf'; veri = L[0].veri; mime = 'application/pdf'; }
    else { const {zipSync} = await import('./vendor/fflate.js'), o = {}; L.forEach((x, i) => { let a = x.ad + '.pdf'; if (o[a]) a = `${x.ad}-${i + 1}.pdf`; o[a] = x.veri; }); ad = adTemiz(M.ad || varsayilanAd()) + '.zip'; veri = zipSync(o, {level: 0}); mime = 'application/zip'; }
    if (window.EMNative && window.EMNative.call){ try { await window.EMNative.call({action: 'shareFile', name: ad, mime, base64: b64(veri)}); return; } catch(e){ if (e && /TOO_LARGE/.test(e.message || e)) return toast('Dosya paylaşmak için çok büyük; "Küçük dosya" kalitesiyle tekrar oluştur'); } }
    const dosya = new File([veri], ad, {type: mime});
    try { if (navigator.canShare && navigator.canShare({files: [dosya]})){ await navigator.share({files: [dosya], title: ad}); return; } } catch(e){ if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(dosya); a.download = ad; document.body.appendChild(a); a.click(); a.remove(); toast('İndirildi');
  }
  async function pdfOlustur(){
    if (!M.sira.length) return;
    const bekle = perde(`<h2>PDF hazırlanıyor…</h2><p class="alt-baslik" id="pD"></p>`, () => {}); bekle.onclick = null;
    let L; try { L = await pdfUret(m => { const x = bekle.querySelector('#pD'); if (x) x.textContent = m; }); } catch(e){ console.warn(e); bekle.remove(); return toast('PDF oluşturulamadı; daha düşük kaliteyle tekrar dene'); }
    bekle.remove();
    const toplam = L.reduce((t, x) => t + x.veri.length, 0); let kayitli = false;
    perde(`<h2>${L.length > 1 ? L.length + ' belge hazır' : 'Belge hazır'}</h2><p class="alt-baslik">${M.sira.length} sayfa · ${BOYUT(toplam)}</p>
      ${L.map((x, i) => `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><input class="bA" data-i="${i}" value="${kacis(x.ad)}" style="flex:1"><span class="not" style="margin:0;white-space:nowrap">${x.sayfa} sayfa · ${BOYUT(x.veri.length)}</span></div>`).join('')}
      <div class="yanyana"><button class="dugme" id="bP">Paylaş</button><button class="dugme ikincil" id="bK">Yalnız arşive kaydet</button></div>${dosyaAraci && L.length === 1 ? '<div class="yanyana"><button class="dugme ikincil" id="bI">✍️ İmzala</button><button class="dugme ikincil" id="bC">🗜 Küçült</button></div>' : ''}<p class="not">Belgeler Taramalarım'da da saklanır; sonra yeniden açıp paylaşabilirsin.</p>`, (p, kapat) => {
      p.onclick = null;
      const kaydet = async () => { p.querySelectorAll('.bA').forEach(x => { L[+x.dataset.i].ad = adTemiz(x.value); }); if (kayitli) return true;
        try { for (const x of L) await VT.koy('arsiv', {id: yeniId(), ad: x.ad, zaman: Date.now(), sayfa: x.sayfa, boyut: x.veri.length, blob: new Blob([x.veri], {type: 'application/pdf'})}); kayitli = true; return true; }
        catch(e){ toast('Arşive kaydedilemedi (telefonda yer kalmamış olabilir); belgeyi şimdi paylaş'); return false; } };
      // belge arşive girdiyse taslak boşalır: ekrana dönünce eski sayfalar değil temiz bir başlangıç görünür
      const bosalt = async () => { if (!kayitli) return; for (const id of M.sira) await VT.sil('sayfa', id).catch(() => {}); S.clear(); M.sira = []; M.bol = []; M.ad = ''; M.cikti = 'tek'; metaYaz(); };
      p.querySelector('#bP').onclick = async () => { await kaydet(); await paylas(L); await bosalt(); kapat(); ciz(); };
      const arac = id => async () => { await kaydet(); await bosalt(); kapat(); ciz(); dosyaAraci(id, new File([L[0].veri], L[0].ad + '.pdf', {type: 'application/pdf'})); };
      if (p.querySelector('#bI')){ p.querySelector('#bI').onclick = arac('imza'); p.querySelector('#bC').onclick = arac('kucult'); }
      p.querySelector('#bK').onclick = async () => { if (await kaydet()){ await bosalt(); toast('Taramalarım\'a kaydedildi'); kapat(); ciz(); } };
    });
  }

  /* ---------- arşiv ---------- */
  function arsivMenu(a){
    perde(`<h2>${kacis(a.ad)}</h2><p class="alt-baslik">${new Date(a.zaman).toLocaleString('tr-TR')} · ${a.sayfa} sayfa · ${BOYUT(a.boyut)}${a.santiyeAd ? ' · ' + kacis(a.santiyeAd) : ''}</p>
      <div class="secenekler" style="grid-template-columns:1fr;gap:6px"><button data-m="paylas">📤 Aç / paylaş</button>${dosyaAraci ? '<button data-m="imza">✍️ İmzala</button><button data-m="kucult">🗜 Küçült</button>' : ''}<button data-m="ad">✎ Adını değiştir</button><button data-m="santiye">🏗 Şantiyeye bağla</button><button data-m="sil" style="color:var(--kotu)">Sil</button></div>`, (p, kapat) => {
      p.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => { const m = b.dataset.m;
        if (m === 'paylas'){ kapat(); return paylas([{ad: a.ad, veri: new Uint8Array(await a.blob.arrayBuffer())}]); }
        if (m === 'imza' || m === 'kucult'){ kapat(); return dosyaAraci(m, new File([a.blob], a.ad + '.pdf', {type: 'application/pdf'})); } // belge yeniden seçilmeden işlenir
        if (m === 'ad') return perde(`<h2>Belge adı</h2><input id="aA" value="${kacis(a.ad)}"><div class="yanyana"><button class="dugme tam" id="aK">Kaydet</button></div>`, (q, k2) => { q.querySelector('#aK').onclick = async () => { a.ad = adTemiz(q.querySelector('#aA').value); await VT.koy('arsiv', a); k2(); kapat(); ciz(); }; });
        if (m === 'santiye'){ let L = []; try { L = await santiyeler(); } catch(e){} if (!L.length) return toast('Kayıtlı şantiye yok');
          return perde(`<h2>Şantiye seç</h2><div class="secenekler" style="grid-template-columns:1fr;gap:6px">${L.map((s, i) => `<button data-s="${i}" style="text-align:left">${kacis(s.ad)}</button>`).join('')}<button data-s="-1">Bağlantıyı kaldır</button></div>`, (q, k2) => {
            q.querySelectorAll('[data-s]').forEach(x => x.onclick = async () => { const s = L[+x.dataset.s]; if (s){ a.sid = s.id; a.santiyeAd = s.ad; } else { delete a.sid; delete a.santiyeAd; } await VT.koy('arsiv', a); k2(); kapat(); ciz(); }); }); }
        if (m === 'sil') return perde(`<h2>Belge silinsin mi?</h2><p class="alt-baslik">"${kacis(a.ad)}" arşivden silinir. Geri alınamaz.</p><div class="yanyana"><button class="dugme" id="eS" style="background:var(--kotu)">Sil</button><button class="dugme ikincil" id="eV">Vazgeç</button></div>`, (q, k2) => { q.querySelector('#eV').onclick = k2; q.querySelector('#eS').onclick = async () => { await VT.sil('arsiv', a.id); k2(); kapat(); ciz(); }; });
      });
    });
  }

  /* ---------- ekran ---------- */
  async function ciz(){
    if (!ekran.querySelector('#trmKok')) return;
    if (arayaYer !== null && M.sira.length){ /* araya eklenen sayfa sona düştüyse yerine al */ const son = M.sira[M.sira.length - 1], s = S.get(son); if (s && Date.now() - (s.zaman || 0) < 60000 && arayaYer < M.sira.length - 1){ M.sira.pop(); M.sira.splice(arayaYer, 0, son); metaYaz(); } arayaYer = null; }
    const kok = ekran.querySelector('#trmKok');
    let arsiv = []; try { arsiv = (await VT.hepsi('arsiv')).sort((a, b) => b.zaman - a.zaman); } catch(e){}
    if (!kok || ekran.querySelector('#trmKok') !== kok) return;
    const N = M.sira.length, G = belgelereBol(M.sira, M.cikti, M.bol), grupNo = id => G.findIndex(g => g.includes(id)) + 1;
    ekran.querySelector('#trmKok').innerHTML = `<div class="kart"><h2>Belge tarama</h2><p class="alt-baslik">Kamerayı kâğıda tut: kâğıt yeşil çerçeveyle gösterilir, düğmeye basınca çekilir ve düzeltilir. Art arda istediğin kadar sayfa çek; hepsi aynı belgeye eklenir.</p>
      <div class="satir"><button class="dugme" id="trCek">${N ? '📄 Sayfa ekle (tara)' : '📄 Belge tara'}</button><button class="dugme ikincil" id="trGal">${N ? 'Galeriden ekle' : 'Galeriden seç'}</button></div>
      <label>Yeni sayfaların görünümü</label><select id="trF">${Object.entries(FILTRE).map(([k, a]) => `<option value="${k}" ${k === M.filtre ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
    <div class="kart"><h2>Sayfalar (${N})</h2>${N ? `<p class="not" style="margin:0 0 4px">Sayfaya dokun: sırala, döndür, yeniden kırp, tekrar çek, sil.</p><div class="sayfalar">${M.sira.map((id, i) => { const s = S.get(id); return `<figure data-sy="${id}" style="cursor:pointer"><img src="${s.kucuk || ''}" alt=""><figcaption>${i + 1}${M.cikti === 'grup' && G.length > 1 ? ' · B' + grupNo(id) : ''}${s.bulanik ? ' ⚠' : ''}</figcaption></figure>`; }).join('')}</div>
      <label>Dosya adı</label><input id="trAd" value="${kacis(M.ad || varsayilanAd())}">
      <label>Çıktı</label><select id="trC"><option value="tek" ${M.cikti === 'tek' ? 'selected' : ''}>Hepsi tek PDF (${N} sayfa)</option><option value="ayri" ${M.cikti === 'ayri' ? 'selected' : ''}>Her sayfa ayrı PDF (${N} belge)</option><option value="grup" ${M.cikti === 'grup' ? 'selected' : ''}>Belgelere ayır${M.cikti === 'grup' ? ` (${G.length} belge)` : ''}</option></select>
      ${M.cikti === 'grup' ? `<p class="not" style="margin:4px 0 0">${G.length > 1 ? `Belgeler: ${G.map((g, i) => `B${i + 1} = ${g.length} sayfa`).join(', ')}.` : 'Yeni belgenin başladığı sayfaya dokunup "Yeni belgeyi buradan başlat" de.'}</p>` : ''}
      <label>Kalite</label><select id="trK">${Object.entries(KALITE).map(([k, v]) => `<option value="${k}" ${k === M.kalite ? 'selected' : ''}>${v[2]}</option>`).join('')}</select>
      <div class="yanyana"><button class="dugme" id="trPdf">PDF oluştur</button><button class="dugme ikincil" id="trSil">Taslağı temizle</button></div>` : '<div class="bos">Henüz sayfa yok.</div>'}</div>
    <div class="kart"><h2>Taramalarım (${arsiv.length})</h2>${arsiv.length ? arsiv.slice(0, 60).map((a, i) => `<button class="secim" data-ar="${i}" style="width:100%;text-align:left;padding:10px;margin-bottom:6px"><b>${kacis(a.ad)}</b><span class="not" style="display:block;margin:2px 0 0">${new Date(a.zaman).toLocaleDateString('tr-TR')} · ${a.sayfa} sayfa · ${BOYUT(a.boyut)}${a.santiyeAd ? ' · ' + kacis(a.santiyeAd) : ''}</span></button>`).join('') : '<div class="bos">Oluşturduğun belgeler burada saklanır.</div>'}</div>`;
    const $ = s => ekran.querySelector(s);
    $('#trCek').onclick = cek; $('#trGal').onclick = () => galeriG.click();
    $('#trF').onchange = e => { M.filtre = e.target.value; depo.koy('taramaFiltre', M.filtre); metaYaz(); };
    ekran.querySelectorAll('[data-sy]').forEach(f => f.onclick = () => sayfaMenu(f.dataset.sy));
    ekran.querySelectorAll('[data-ar]').forEach(b => b.onclick = () => arsivMenu(arsiv[+b.dataset.ar]));
    if (N){
      $('#trAd').oninput = e => { M.ad = e.target.value; metaYaz(); }; // yazılan ad sayfa eklenip silinince değişmez
      $('#trC').onchange = e => { M.cikti = e.target.value; metaYaz(); ciz(); };
      $('#trK').onchange = e => { M.kalite = e.target.value; metaYaz(); };
      $('#trPdf').onclick = pdfOlustur;
      $('#trSil').onclick = () => perde(`<h2>Taslak temizlensin mi?</h2><p class="alt-baslik">${N} sayfa silinir. Taramalarım'daki belgelere dokunulmaz.</p><div class="yanyana"><button class="dugme" id="eS" style="background:var(--kotu)">Temizle</button><button class="dugme ikincil" id="eV">Vazgeç</button></div>`, (q, k2) => {
        q.querySelector('#eV').onclick = k2; q.querySelector('#eS').onclick = async () => { for (const id of M.sira) await VT.sil('sayfa', id).catch(() => {}); S.clear(); M.sira = []; M.bol = []; M.ad = ''; M.cikti = 'tek'; metaYaz(); k2(); ciz(); }; });
    }
  }
  // Ekrana sonradan dönüldüğünde eski çekim karşılamasın: son sayfası 10 dakikadan eski taslak kendiliğinden belge yapılıp
  // Taramalarım'a kaydedilir, ekran boş açılır. Hiçbir sayfa kaybolmaz. Belge yapılamazsa taslak olduğu gibi kalır.
  async function eskiTaslagiKaldir(){
    if (!M.sira.length) return;
    const son = Math.max(...M.sira.map(id => (S.get(id) || {}).zaman || 0)); if (Date.now() - son < 10 * 60000) return;
    try {
      const L = await pdfUret(() => {});
      for (const x of L) await VT.koy('arsiv', {id: yeniId(), ad: x.ad, zaman: son || Date.now(), sayfa: x.sayfa, boyut: x.veri.length, blob: new Blob([x.veri], {type: 'application/pdf'})});
      const n = M.sira.length; for (const id of M.sira) await VT.sil('sayfa', id).catch(() => {}); S.clear(); M.sira = []; M.bol = []; M.ad = ''; M.cikti = 'tek'; metaYaz();
      toast(`Önceki tarama (${n} sayfa) Taramalarım'a kaydedildi`);
    } catch(e){ console.warn(e); }
  }
  async function ekranAc(){
    ekran.innerHTML = '<div id="trmKok"><div class="kart"><h2>Belge tarama</h2><div class="bos">Açılıyor…</div></div></div>';
    await yukle(); await eskiTaslagiKaldir();
    await ciz();
  }
  // ana sayfa araması için: arşivdeki belgeler ve birini açma
  const arsivListe = async () => { try { return (await VT.hepsi('arsiv')).sort((x, y) => y.zaman - x.zaman); } catch(e){ return []; } };
  return {ekranAc, arsivListe, arsivAc: async a => { await ekranAc(); arsivMenu(a); }, taslakSayisi: () => (depo.al('taramaTaslak', null) || {sira: []}).sira.length};
}

