// ŞantiyeX uygulama desteği. Hesap/abonelik bilgisi ve uygulama günlükleri gönderilmez.
// Fotoğraflar yalnız bu modülün belleğinde kalır; kalıcı geçmiş yalnız rol ve metin içerir.
import {SUNUCU} from './topluluk.mjs';
import {mdHtml} from './md.mjs';

export const DESTEK_MESAJ_SINIRI = 2000;
export const DESTEK_GECMIS_SINIRI = 30;
export const DESTEK_FOTO_DOSYA_SINIRI = 15 * 1024 * 1024;
export const DESTEK_FOTO_VERI_SINIRI = 1800000; // JSON ve metin için 2 MB istekte pay bırakır.
const GECMIS_ANAHTARI = 'destekGecmis';
const ISTEK_SURESI = 60000;

const M = {
  baslik: 'Destek', geri: 'Geri', ai: 'Yapay zekâ desteği',
  giris: 'Uygulamada nerede takıldın?',
  aciklama: 'Girişten PDF paylaşımına kadar sorunu yaz. Ekran görüntüsü de ekleyebilirsin.',
  sohbet: 'Destek sohbeti', sen: 'Sen', asistan: 'ŞantiyeX Destek',
  bosBaslik: 'Sorunu birlikte adım adım çözelim.',
  bosMetin: 'Hangi ekranda olduğunu ve ne yapmak istediğini anlatman yeterli.',
  konuGiris: 'Giriş ve üyelik', konuFoto: 'Fotoğraf ve dosya', konuPdf: 'PDF ve paylaşma', konuAg: 'Bağlantı sorunu',
  soruGiris: 'Giriş veya üyelikle ilgili bir sorun yaşıyorum. Nereden başlamalıyım?',
  soruFoto: 'Uygulamaya fotoğraf veya dosya eklerken sorun yaşıyorum.',
  soruPdf: 'PDF oluşturma veya paylaşma işlemini tamamlayamıyorum.',
  soruAg: 'Uygulamada bağlantı sorunu yaşıyorum. Neleri kontrol etmeliyim?',
  soruEtiketi: 'Uygulamayla ilgili sorun', soruYerTutucu: 'Sorununu buraya yaz…',
  fotoEkle: 'Fotoğraf ekle', fotoKaldir: 'Fotoğrafı kaldır', fotoOnizleme: 'Eklenecek fotoğraf önizlemesi',
  fotoMesaj: 'Gönderilen ekran görüntüsü', fotoHazir: 'Fotoğraf hazır',
  fotoGizlilik: "Fotoğraf yalnızca Gönder'e dokunduğunda paylaşılır.",
  gizlilik: 'Sohbet metni bu cihazda saklanır. Fotoğraflar geçmişe kaydedilmez.',
  fotoHatirlatma: 'Fotoğraftaki şifre ve doğrulama kodlarını gizle.',
  resimSorusu: 'Bu ekran görüntüsündeki uygulama sorununu anlamama ve çözmeme yardımcı olur musun?',
  gonder: 'Gönder', bekliyor: 'Yanıt hazırlanıyor…', fotoBekliyor: 'Fotoğraf hazırlanıyor…',
  hazir: 'Bir soru yazabilir veya fotoğraf ekleyebilirsin.', yanitHazir: 'Yanıt hazır.',
  eklendi: 'Fotoğraf eklendi. Hazır olduğunda gönderebilirsin.', kaldirildi: 'Fotoğraf kaldırıldı.',
  iptal: 'Gönderimi durdur', durduruldu: 'Gönderim durduruldu. Mesajın ve fotoğrafın korundu.',
  tekrar: 'Tekrar dene', korundu: 'Mesajın ve fotoğrafın korundu.',
  temizle: 'Sohbeti temizle', temizleBaslik: 'Destek sohbeti temizlensin mi?',
  temizleAciklama: 'Bu cihazdaki destek geçmişi, taslak mesaj ve ekli fotoğraf silinecek.',
  vazgec: 'Vazgeç', sil: 'Temizle', temizlendi: 'Destek sohbeti temizlendi.',
  metinUzun: 'Mesajını 2000 karaktere kısaltıp tekrar dene.',
  bosSoru: 'Önce sorununu yaz veya bir fotoğraf ekle.',
  turHatasi: 'JPEG, PNG, WebP veya telefonunun açabildiği bir fotoğraf seç.',
  dosyaBuyuk: "Fotoğraf 15 MB'tan büyük. Daha küçük bir fotoğraf veya ekran görüntüsü seç.",
  fotoBozuk: 'Fotoğraf açılamadı. Başka bir fotoğraf veya ekran görüntüsü dene.',
  fotoCozunurluk: 'Bu fotoğrafın çözünürlüğü çok yüksek. Ekran görüntüsü alıp tekrar ekle.',
  fotoKucultulemedi: 'Fotoğraf gönderim için küçültülemedi. Daha küçük bir ekran görüntüsü dene.',
  fotoIslenmedi: 'Fotoğraf incelenemedi. Mesajını ve fotoğrafını tekrar gönderebilirsin.',
  zaman: 'Yanıt gecikti. Bağlantını kontrol edip tekrar deneyebilirsin.',
  agHatasi: 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.',
  yogun: 'Destek şu an yoğun. Biraz sonra tekrar dene.',
  servis: 'Destek şu an yanıt veremiyor. Biraz sonra tekrar dene.',
  gecmisHatasi: 'Sohbet geçmişi bu cihazda saklanamadı. Mesajların bu oturumda ekranda kalır.',
};
// i18n.mjs'nin mevcut sözlüğü için kök entegrasyon tarafından kullanılabilir.
export const DESTEK_METINLERI = Object.freeze([...new Set(Object.values(M))]);
const KONULAR = [
  ['giris', M.konuGiris, M.soruGiris], ['foto', M.konuFoto, M.soruFoto],
  ['pdf', M.konuPdf, M.soruPdf], ['ag', M.konuAg, M.soruAg],
];
const t = s => typeof window !== 'undefined' && typeof window.__t === 'function' ? window.__t(s) : s;
const varsayilanKacis = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));

/** Asistan etiketleri destek içinde bir şema/eylem çalıştıramaz. */
export function destekMetni(metin) {
  return String(metin ?? '').replace(/\[\[\s*(?:ARAC|SEMA)\s*:[\s\S]*?\]\]/gi, '').trim();
}
export function destekHtml(metin) { return mdHtml(destekMetni(metin), {sema: false}); }

/** Yerel saklama için alan beyaz listesi; fotoğraf, token ve profil alanları taşınmaz. */
export function destekGecmisiniTemizle(veri) {
  if (!Array.isArray(veri)) return [];
  return veri.filter(m => m && ['kullanici', 'asistan'].includes(m.rol) && typeof m.metin === 'string' && m.metin.trim())
    .slice(-DESTEK_GECMIS_SINIRI).map(m => ({rol: m.rol, metin: (m.rol === 'asistan' ? destekMetni(m.metin) : m.metin.trim()).slice(0, 12000)}))
    .filter(m => m.metin);
}

export function destekBaglami(veri) {
  const sonuc = {};
  if (!veri || typeof veri !== 'object' || Array.isArray(veri)) return sonuc;
  if (['ios', 'android', 'web'].includes(veri.platform)) sonuc.platform = veri.platform;
  if (typeof veri.surum === 'string' && /^[\w.+() -]{1,40}$/.test(veri.surum)) sonuc.surum = veri.surum;
  if (typeof veri.ekran === 'string' && /^[\w-]{1,60}$/.test(veri.ekran)) sonuc.ekran = veri.ekran;
  return sonuc;
}

export function fotoDosyasiniDogrula(dosya) {
  if (!dosya || !Number.isFinite(dosya.size) || dosya.size <= 0) throw new Error(M.fotoBozuk);
  if (dosya.size > DESTEK_FOTO_DOSYA_SINIRI) throw new Error(M.dosyaBuyuk);
  const mime = String(dosya.type || '').toLowerCase();
  const uzanti = /\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i.test(String(dosya.name || ''));
  if (mime ? !/^image\/(jpeg|jpg|png|webp|heic|heif|avif|gif|bmp)$/.test(mime) : !uzanti) throw new Error(M.turHatasi);
  return true;
}

export function fotoOlculeri(genislik, yukseklik, sinir = 1280) {
  if (![genislik, yukseklik, sinir].every(n => Number.isFinite(n) && n > 0)) throw new Error(M.fotoBozuk);
  if (genislik * yukseklik > 60000000 || genislik > 30000 || yukseklik > 30000) throw new Error(M.fotoCozunurluk);
  const oran = Math.min(1, sinir / Math.max(genislik, yukseklik));
  return {genislik: Math.max(1, Math.round(genislik * oran)), yukseklik: Math.max(1, Math.round(yukseklik * oran))};
}

export function fotoVerisiniDogrula(veri) {
  if (typeof veri !== 'string' || veri.length >= DESTEK_FOTO_VERI_SINIRI ||
      !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(veri) ||
      veri.slice(veri.indexOf(',') + 1).length % 4 !== 0) throw new Error(M.fotoKucultulemedi);
  return true;
}

/** Fotoğraf yalnız çözümlenip yeniden JPEG olarak kodlandıktan sonra istek/önizleme için kullanılır. */
export async function fotografiHazirla(dosya) {
  fotoDosyasiniDogrula(dosya);
  let url = '', im, zaman, canvas;
  try {
    url = URL.createObjectURL(dosya); im = new Image();
    await new Promise((ok, no) => {
      zaman = setTimeout(() => no(new Error(M.fotoBozuk)), 20000);
      im.onload = () => ok(); im.onerror = () => no(new Error(M.fotoBozuk)); im.src = url;
    });
    clearTimeout(zaman);
    let {genislik, yukseklik} = fotoOlculeri(im.naturalWidth, im.naturalHeight);
    canvas = document.createElement('canvas');
    for (let tur = 0; tur < 3; tur++) {
      canvas.width = genislik; canvas.height = yukseklik;
      const ctx = canvas.getContext('2d'); if (!ctx) throw new Error(M.fotoBozuk);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, genislik, yukseklik); ctx.drawImage(im, 0, 0, genislik, yukseklik);
      for (const kalite of [.86, .72, .58, .44]) {
        const veri = canvas.toDataURL('image/jpeg', kalite);
        if (veri.length < DESTEK_FOTO_VERI_SINIRI) {
          fotoVerisiniDogrula(veri);
          return {veri, genislik, yukseklik};
        }
      }
      genislik = Math.max(1, Math.round(genislik * .75)); yukseklik = Math.max(1, Math.round(yukseklik * .75));
    }
    throw new Error(M.fotoKucultulemedi);
  } catch (e) {
    if (Object.values(M).includes(e?.message)) throw e;
    throw new Error(M.fotoBozuk);
  } finally {
    clearTimeout(zaman);
    if (im) { im.onload = null; im.onerror = null; im.src = ''; }
    if (url) URL.revokeObjectURL(url);
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}

/** Sunucu sözleşmesi: en fazla 8 × 2000 karakter; görüntü yalnız mevcut soruya aittir. */
export function destekIstegi({gecmis = [], metin = '', gorsel, dil = 'tr', baglam = {}} = {}) {
  if (typeof metin !== 'string' || metin.length > DESTEK_MESAJ_SINIRI) throw new Error(M.metinUzun);
  if (gorsel != null) fotoVerisiniDogrula(gorsel);
  const soru = metin.trim() || (gorsel ? M.resimSorusu : '');
  if (!soru) throw new Error(M.bosSoru);
  const mesajlar = [...destekGecmisiniTemizle(gecmis).map(m => ({rol: m.rol, metin: m.metin.slice(0, DESTEK_MESAJ_SINIRI)})),
    {rol: 'kullanici', metin: soru}].slice(-8);
  while (mesajlar[0]?.rol === 'asistan') mesajlar.shift();
  return {mesajlar, dil: ['tr', 'en', 'de', 'ru', 'ar'].includes(dil) ? dil : 'tr', baglam: destekBaglami(baglam),
    ...(gorsel ? {gorsel} : {})};
}

/** 200 yanıtı tek başına yeterli değil: destek ve görsel işleme sözleşmesi doğrulanır. */
export function destekYanitiniDogrula(yanit, fotografVar = false) {
  if (!yanit || yanit.destek !== true || typeof yanit.gorselDegerlendirildi !== 'boolean') throw new Error(M.servis);
  if (yanit.gorselDegerlendirildi !== Boolean(fotografVar)) throw new Error(fotografVar ? M.fotoIslenmedi : M.servis);
  if (typeof yanit.metin !== 'string' || !destekMetni(yanit.metin) || yanit.metin.length > 12000) throw new Error(M.servis);
  return destekMetni(yanit.metin);
}

const IKON = {
  destek: '<path d="M4 13v-1a8 8 0 0 1 16 0v1M4 12H3v6h4v-6H4zm16 0h1v6h-4v-6h3zM20 18a4 4 0 0 1-4 4h-4"/>',
  foto: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="1.5"/><path d="m3 16 5-5 4 4 4-4 5 5"/>',
  gonder: '<path d="m4 11 16-7-7 16-2-7-7-2zm7 2 9-9"/>',
  sil: '<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>',
  kapat: '<path d="m6 6 12 12M18 6 6 18"/>',
  giris: '<rect x="4" y="3" width="16" height="18" rx="3"/><circle cx="12" cy="9" r="3"/><path d="M7 18a5 5 0 0 1 10 0"/>',
  pdf: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6zM14 3v6h6M8 13h8M8 17h5"/>',
  ag: '<path d="M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0"/><circle cx="12" cy="20" r=".7"/>',
};
const ikon = ad => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[ad] || ''}</svg>`;

export function kur({ekran, toast = () => {}, kacis = varsayilanKacis, depo, geri = () => {}, baglam = () => ({}), perde, hataRaporu = null}) {
  let etkin = false, nesil = 0, istekNo = 0, fotoNo = 0;
  let taslak = '', foto = null, fotoIsleniyor = false, bekliyor = false, bekleyen = null;
  let hata = '', hataTuru = '', durum = M.hazir, kontrol = null, zaman = null, kok = null, onayPerdesi = null;
  let gecmis = destekGecmisiniTemizle(oku(GECMIS_ANAHTARI, []));
  let sohbetSurumu = 0, cizilenSohbet = '', cizilenFoto = '';
  const $ = s => kok?.querySelector(s);
  function oku(k, varsayilan) { try { return depo?.al(k, varsayilan) ?? varsayilan; } catch { return varsayilan; } }
  function kaydet() {
    const temiz = destekGecmisiniTemizle(gecmis);
    try { depo?.koy(GECMIS_ANAHTARI, temiz); }
    catch { toast(t(M.gecmisHatasi)); }
  }
  function cihaz() {
    let id = oku('cihazId', '');
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
      id = globalThis.crypto?.randomUUID?.() || 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
      try { depo?.koy('cihazId', id); } catch {}
    }
    return id;
  }
  function taslagiOku() { const soru = $('#dsSoru'); if (soru) taslak = soru.value; }
  function still(epoch) { return etkin && nesil === epoch && kok && ekran.contains(kok); }
  function stil() {
    if (document.querySelector('link[data-sx-destek]')) return;
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = new URL('./destek.css', import.meta.url).href;
    link.dataset.sxDestek = ''; document.head.appendChild(link);
  }

  function ac() {
    if (etkin && kok && ekran.contains(kok)) return;
    etkin = true; nesil++; stil(); cizilenSohbet = ''; cizilenFoto = '';
    ekran.innerHTML = `<section class="sx-destek" aria-labelledby="dsBaslik">
      <div class="ds-ust"><button type="button" class="geri" id="dsGeri">‹ <span>${M.geri}</span></button>
        <button type="button" class="ds-icon-btn" id="dsTemizle" aria-label="${M.temizle}" title="${M.temizle}">${ikon('sil')}</button></div>
      <div class="kart ds-baslik"><div class="ds-baslik-satir"><span class="ds-amblem">${ikon('destek')}</span><div><p class="ds-kucuk">ŞantiyeX</p><h2 id="dsBaslik">${M.baslik}</h2></div><span class="ds-ai"><i aria-hidden="true"></i>${M.ai}</span></div>
        <h3>${M.giris}</h3><p class="alt-baslik">${M.aciklama}</p>
        <div class="ds-konular">${KONULAR.map(([id, ad]) => `<button type="button" class="ds-konu" data-ds-konu="${id}">${ikon(id)}<span>${ad}</span></button>`).join('')}</div>
      </div>
      <div class="ds-sohbet" id="dsSohbet" role="log" aria-live="off" aria-label="${M.sohbet}"></div>
      <div class="ds-hata" id="dsHata" role="alert" hidden><p id="dsHataMetin"></p><span id="dsHataKorundu">${M.korundu}</span><button type="button" class="dugme ikincil" id="dsTekrar">${M.tekrar}</button></div>
      <form class="kart ds-yaz" id="dsForm"><div id="dsEk"></div>
        <label class="ds-sr" for="dsSoru">${M.soruEtiketi}</label><textarea id="dsSoru" rows="3" maxlength="${DESTEK_MESAJ_SINIRI}" placeholder="${M.soruYerTutucu}" enterkeyhint="enter" aria-describedby="dsSayac dsGizlilik"></textarea>
        <div class="ds-yaz-alt"><button type="button" class="ds-ekle" id="dsFoto">${ikon('foto')}<span>${M.fotoEkle}</span></button>
          <input type="file" id="dsDosya" accept="image/*" hidden><span class="ds-sayac" id="dsSayac" translate="no"></span>
          <button type="submit" class="dugme ds-gonder" id="dsGonder">${ikon('gonder')}<span>${M.gonder}</span></button></div>
        ${typeof hataRaporu === 'function' ? `<label class="ds-hr" style="display:flex;gap:8px;align-items:center;margin:8px 0 0;font-size:13px"><input type="checkbox" id="dsHr" style="width:auto"> Hata raporunu ekle (telefon modeli, sürüm, son hata)</label><pre id="dsHrOn" hidden style="white-space:pre-wrap;font:12px/1.4 ui-monospace,monospace;background:#f1f5f9;border-radius:8px;padding:8px;margin:6px 0 0;max-height:160px;overflow:auto"></pre>` : ''}
        <p class="ds-gizlilik" id="dsGizlilik">${M.fotoGizlilik}</p>
      </form>
      <div class="ds-durum-satir"><p class="ds-durum" id="dsDurum" role="status" aria-live="polite" aria-atomic="true"></p><button type="button" class="ds-iptal" id="dsIptal" hidden>${M.iptal}</button></div>
      <p class="ds-saklama">${M.gizlilik}</p>
    </section>`;
    kok = ekran.querySelector('.sx-destek');
    $('#dsSoru').value = taslak;
    $('#dsGeri').onclick = () => { kapat(); geri(); };
    $('#dsForm').onsubmit = e => { e.preventDefault(); gonder(); };
    $('#dsSoru').oninput = () => { taslagiOku(); kontroller(); };
    $('#dsSoru').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); gonder(); } };
    $('#dsFoto').onclick = () => { if (!bekliyor && !fotoIsleniyor) $('#dsDosya').click(); };
    $('#dsDosya').onchange = e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) fotoEkle(f); };
    $('#dsTekrar').onclick = () => gonder();
    const hr = $('#dsHr'); if (hr) hr.onchange = async () => { const on = $('#dsHrOn'); if (!hr.checked){ on.hidden = true; on.textContent = ''; return; }
      on.hidden = false; on.textContent = '…'; try { on.textContent = String(await hataRaporu() || 'Kayıtlı hata yok').slice(0, 700); } catch { on.textContent = 'Hata raporu okunamadı'; } };
    $('#dsTemizle').onclick = temizleSor;
    $('#dsIptal').onclick = () => { istegiDurdur(); hata = M.durduruldu; hataTuru = 'istek'; durum = M.hazir; yenile(); };
    kok.querySelectorAll('[data-ds-konu]').forEach(b => b.onclick = () => {
      if (bekliyor) return;
      const konu = KONULAR.find(([id]) => id === b.dataset.dsKonu); if (!konu) return;
      const ek = t(konu[2]); taslagiOku();
      if (!taslak.includes(ek)) {
        const yeni = (taslak ? taslak + '\n' : '') + ek;
        if (yeni.length > DESTEK_MESAJ_SINIRI) { toast(t(M.metinUzun)); $('#dsSoru').focus(); return; }
        taslak = yeni;
      }
      $('#dsSoru').value = taslak; kontroller(); $('#dsSoru').focus();
    });
    yenile();
  }

  function kontroller() {
    if (!etkin || !kok || !ekran.contains(kok)) return;
    const uygun = Boolean(taslak.trim() || foto) && taslak.length <= DESTEK_MESAJ_SINIRI && !bekliyor && !fotoIsleniyor;
    $('#dsGonder').disabled = !uygun; $('#dsTekrar').disabled = !uygun;
    $('#dsSoru').disabled = bekliyor;
    $('#dsFoto').disabled = bekliyor || fotoIsleniyor;
    $('#dsTemizle').disabled = !gecmis.length && !taslak && !foto && !bekliyor && !fotoIsleniyor;
    $('#dsSayac').textContent = `${taslak.length} / ${DESTEK_MESAJ_SINIRI}`;
    kok.querySelectorAll('[data-ds-konu]').forEach(b => { b.disabled = bekliyor; });
    $('#dsIptal').hidden = !bekliyor;
    $('#dsForm').setAttribute('aria-busy', String(bekliyor || fotoIsleniyor));
  }

  function mesajHtml(m, i) {
    const kendi = m.rol === 'kullanici';
    return `<article class="ds-mesaj ${kendi ? 'ds-kendi' : 'ds-cevap'}" aria-labelledby="dsRol${i}">
      <p class="ds-rol" id="dsRol${i}">${kendi ? M.sen : M.asistan}</p>
      ${m.foto ? `<img class="ds-mesaj-foto" src="${kacis(m.foto)}" alt="${M.fotoMesaj}" loading="lazy">` : ''}
      <div class="ds-metin md" translate="no">${kendi ? kacis(m.metin).replace(/\n/g, '<br>') : destekHtml(m.metin)}</div></article>`;
  }
  function yenile() {
    if (!etkin || !kok || !ekran.contains(kok)) return;
    const anahtar = `${sohbetSurumu}:${bekliyor ? istekNo : ''}`;
    if (anahtar !== cizilenSohbet) {
      const mesajlar = bekleyen ? [...gecmis, bekleyen] : gecmis;
      $('#dsSohbet').innerHTML = mesajlar.length ? mesajlar.map(mesajHtml).join('') + (bekliyor ? '<div class="ds-yaziyor" aria-hidden="true"><i></i><i></i><i></i></div>' : '')
        : `<div class="ds-bos"><span>${ikon('destek')}</span><h3>${M.bosBaslik}</h3><p>${M.bosMetin}</p></div>`;
      cizilenSohbet = anahtar;
    }
    const ekAnahtari = `${foto?.veri || ''}:${fotoIsleniyor}:${bekliyor}`;
    if (ekAnahtari !== cizilenFoto) {
      $('#dsEk').innerHTML = foto ? `<div class="ds-ek"><img src="${kacis(foto.veri)}" alt="${M.fotoOnizleme}"><div><b>${M.fotoHazir}</b><p>${M.fotoHatirlatma}</p></div><button type="button" class="ds-icon-btn" id="dsFotoSil" aria-label="${M.fotoKaldir}" ${bekliyor ? 'disabled' : ''}>${ikon('kapat')}</button></div>` : '';
      const sil = $('#dsFotoSil'); if (sil) sil.onclick = () => { fotoNo++; foto = null; fotoIsleniyor = false; hata = ''; hataTuru = ''; durum = M.kaldirildi; yenile(); };
      cizilenFoto = ekAnahtari;
    }
    $('#dsHata').hidden = !hata;
    $('#dsHataMetin').textContent = t(hata);
    $('#dsHataKorundu').hidden = hataTuru !== 'istek';
    $('#dsTekrar').hidden = hataTuru !== 'istek';
    const yeniDurum = t(fotoIsleniyor ? M.fotoBekliyor : bekliyor ? M.bekliyor : durum);
    if ($('#dsDurum').textContent !== yeniDurum) $('#dsDurum').textContent = yeniDurum;
    kontroller();
  }
  function sonaGit() {
    if (!etkin) return;
    const son = $('#dsSohbet')?.lastElementChild;
    son?.scrollIntoView?.({block: 'nearest', behavior: 'smooth'});
  }

  async function fotoEkle(dosya) {
    if (!etkin || bekliyor) return;
    taslagiOku(); const epoch = nesil, no = ++fotoNo;
    fotoIsleniyor = true; hata = ''; hataTuru = ''; yenile();
    try {
      const hazir = await fotografiHazirla(dosya);
      if (!still(epoch) || no !== fotoNo) return;
      foto = hazir; durum = M.eklendi;
    } catch (e) {
      if (!still(epoch) || no !== fotoNo) return;
      hata = Object.values(M).includes(e?.message) ? e.message : M.fotoBozuk;
      hataTuru = 'foto';
    } finally {
      if (still(epoch) && no === fotoNo) { fotoIsleniyor = false; yenile(); }
    }
  }

  async function gonder() {
    if (!etkin || bekliyor || fotoIsleniyor) return;
    taslagiOku(); let veri;
    try {
      let minimal = {}; try { minimal = typeof baglam === 'function' ? baglam() : {}; } catch {}
      const hrMetin = $('#dsHr')?.checked ? ($('#dsHrOn')?.textContent || '').trim() : ''; // kullanıcının önizlemede gördüğü metin aynen eklenir
      const ana = taslak.trim() || (foto ? t(M.resimSorusu) : '');
      veri = destekIstegi({gecmis, metin: hrMetin && ana ? (ana + '\n\n[Hata raporu]\n' + hrMetin).slice(0, DESTEK_MESAJ_SINIRI) : ana,
        gorsel: foto?.veri, dil: (document.documentElement.lang || 'tr').slice(0, 2), baglam: minimal});
    } catch (e) { hata = e.message; hataTuru = 'girdi'; yenile(); return; }
    const epoch = nesil, no = ++istekNo, c = new AbortController(); kontrol = c;
    const secilen = foto, soru = veri.mesajlar.at(-1).metin;
    bekleyen = {rol: 'kullanici', metin: soru, ...(secilen ? {foto: secilen.veri} : {})};
    bekliyor = true; hata = ''; hataTuru = ''; yenile(); sonaGit();
    let gecikti = false;
    const sure = setTimeout(() => { gecikti = true; c.abort(); }, ISTEK_SURESI); zaman = sure;
    try {
      const r = await fetch(SUNUCU + '/destek', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Cihaz': cihaz()},
        signal: c.signal, body: JSON.stringify(veri)});
      if (!still(epoch) || no !== istekNo) return;
      if (!r.ok) throw new Error(r.status === 413 ? M.fotoKucultulemedi : r.status === 429 ? M.yogun : M.servis);
      const j = await r.json();
      if (!still(epoch) || no !== istekNo) return;
      const cevap = destekYanitiniDogrula(j, Boolean(secilen));
      gecmis = [...gecmis, bekleyen, {rol: 'asistan', metin: cevap}].slice(-DESTEK_GECMIS_SINIRI);
      // Bellekte de en fazla son iki fotoğraf kalsın; kalıcı kayıtta hiçbir fotoğraf yoktur.
      let fotoSayisi = 0;
      for (let i = gecmis.length - 1; i >= 0; i--) if (gecmis[i].foto && ++fotoSayisi > 2) delete gecmis[i].foto;
      kaydet(); sohbetSurumu++; taslak = ''; foto = null; $('#dsSoru').value = ''; durum = M.yanitHazir;
    } catch (e) {
      if (!still(epoch) || no !== istekNo) return;
      hata = gecikti || e?.name === 'AbortError' ? M.zaman : Object.values(M).includes(e?.message) ? e.message : e instanceof TypeError ? M.agHatasi : M.servis;
      hataTuru = 'istek';
      durum = M.hazir;
    } finally {
      clearTimeout(sure);
      if (still(epoch) && no === istekNo) {
        kontrol = null; zaman = null; bekliyor = false; bekleyen = null; yenile(); if (!hata) sonaGit();
      }
    }
  }

  function istegiDurdur() {
    istekNo++; kontrol?.abort(); clearTimeout(zaman); kontrol = null; zaman = null;
    bekliyor = false; bekleyen = null;
  }
  function temizle() {
    nesil++; fotoNo++; istegiDurdur(); fotoIsleniyor = false;
    gecmis = []; taslak = ''; foto = null; hata = ''; hataTuru = ''; durum = M.temizlendi; sohbetSurumu++;
    kaydet(); if ($('#dsSoru')) $('#dsSoru').value = ''; yenile();
  }
  function temizleSor() {
    taslagiOku(); const epoch = nesil;
    if (typeof perde === 'function') {
      onayPerdesi = perde(`<h2 id="dsOnayBaslik">${M.temizleBaslik}</h2><p class="alt-baslik">${M.temizleAciklama}</p><div class="yanyana"><button type="button" class="dugme ikincil" id="dsVazgec">${M.vazgec}</button><button type="button" class="dugme" id="dsSilOnay">${M.sil}</button></div>`, (p, kapa) => {
        const panel = p.querySelector('.sayfa-alt') || p;
        panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'dsOnayBaslik');
        p.querySelector('#dsVazgec').onclick = () => { kapa(); onayPerdesi = null; $('#dsTemizle')?.focus(); };
        p.querySelector('#dsSilOnay').onclick = () => { kapa(); onayPerdesi = null; if (still(epoch)) temizle(); };
        p.querySelector('#dsVazgec').focus();
      });
    } else if (typeof window.confirm === 'function' && window.confirm(t(M.temizleBaslik) + '\n' + t(M.temizleAciklama))) temizle();
  }
  function kapat() {
    taslagiOku(); const suruyordu = bekliyor;
    etkin = false; nesil++; fotoNo++; istegiDurdur(); fotoIsleniyor = false;
    onayPerdesi?.remove?.(); onayPerdesi = null;
    if (suruyordu) { hata = M.durduruldu; hataTuru = 'istek'; durum = M.hazir; }
  }
  return {ac, kapat};
}
