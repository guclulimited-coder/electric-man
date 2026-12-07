// SantiyeX — takip (30 Kasım 2026): uygulamanın açık olduğunu, hangi ekranda olduğunu, sürümü ve hataları sunucuya bildirir.
// Kişisel içerik gönderilmez: yalnız rastgele cihaz kimliği, platform, sürüm, ekran adı ve hata metni. Android'de bir önceki çökme raporu da gönderilir.
const NABIZ = 120e3;
export function baslat({depo, SUNUCU, paket}){
  const cihaz = () => { let c = depo.al('cihazId', ''); if (!c){ c = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); depo.koy('cihazId', c); } return c; };
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), android = /Android/.test(ua), yerli = !!(window.EMNative && window.EMNative.call);
  const bilgi = {platform: (ios ? 'iOS' : android ? 'Android' : 'Web') + (yerli ? '' : ' tarayıcı'), surum: window.HU_TESTFLIGHT ? 'TestFlight' : '', model: ''};
  const ekran = () => { const e = document.querySelector('#ekran'); const h = e && e.querySelector('h2, h1'); return ((h && h.textContent) || (e && e.dataset.sekme) || '').trim().slice(0, 60); };
  let kuyruk = [], zaman = null, cokmeVar = false; const gorulen = new Map();
  // 7 Aralık 2026: abonelik hunisi ölçümü. Olay adları sabit ve kişisel veri içermez (ör. 'kilit', 'paket:aylik', 'satin'); sunucu cihaz başına sayar.
  let olaylar = [], oz = null;
  window.__olay = ad => { try { if (olaylar.length < 20) olaylar.push(String(ad).slice(0, 40)); clearTimeout(oz); oz = setTimeout(() => gonder(), 2500); } catch(e){} };
  const gonder = (ek = {}) => {
    const govde = {cihaz: cihaz(), ...bilgi, dil: document.documentElement.lang || 'tr', paket: (() => { try { return paket(); } catch(e){ return ''; } })(), ekran: ekran(),
      hesap: ((depo.al('sxHesap', null) || {}).id || ''), hatalar: kuyruk.splice(0, 10), olaylar: ek.yalnizHata ? [] : olaylar.splice(0, 20), ...ek};
    // sunucu kabul etmezse hatalar kuyruğa geri döner; dönen söz (Promise) gönderimin başarılı olup olmadığını söyler
    try { return fetch(SUNUCU + '/izle', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(govde), keepalive: true}).then(r => { if (!r.ok) throw new Error(r.status); return true; }).catch(() => { kuyruk.unshift(...govde.hatalar); return false; }); } catch(e){ kuyruk.unshift(...govde.hatalar); return Promise.resolve(false); }
  };
  const hata = (tur, mesaj, yigin) => {
    mesaj = String(mesaj || '?').slice(0, 400); const an = tur + mesaj, t = Date.now();
    if (gorulen.has(an) && t - gorulen.get(an) < 60e3) return; gorulen.set(an, t); // aynı hata dakikada bir
    if (kuyruk.length < 30) kuyruk.push({tur, mesaj, yigin: String(yigin || '').slice(0, 3000), ekran: ekran(), zaman: t});
    (window.__sonHatalar = window.__sonHatalar || []).push(mesaj.slice(0, 160)); if (window.__sonHatalar.length > 5) window.__sonHatalar.shift(); // Destek'teki hata raporu için
    clearTimeout(zaman); zaman = setTimeout(() => gonder({yalnizHata: true}), 3000);
  };
  window.addEventListener('error', e => { if (!e || (!e.message && !e.error)) return; hata('js', `${e.message} @${String(e.filename || '').split('/').pop()}:${e.lineno}:${e.colno}`, e.error && e.error.stack); });
  window.addEventListener('unhandledrejection', e => { const r = e && e.reason; hata('js', 'Yakalanmamış: ' + (r && r.message || r), r && r.stack); });
  { const e = document.querySelector('#ekran'); let z = null; if (e) new MutationObserver(() => { clearTimeout(z); z = setTimeout(() => depo.koy('sonEkran', ekran()), 400); }).observe(e, {childList: true}); } // çökme olursa hangi ekranda olduğu bilinsin
  window.__yerelHata = (m, y) => hata('yerel', m, y);
  window.__izleHata = hata;
  (async () => {
    if (yerli){
      try { const u = await window.EMNative.call({action: 'uygulama'}); if (u){ bilgi.surum = (u.surum || '') + (window.HU_TESTFLIGHT ? ' TF' : ''); bilgi.model = [u.model, u.sistem].filter(Boolean).join(' · ').slice(0, 60); } } catch(e){}
      try { const c = await window.EMNative.call({action: 'cokme'}); if (c && c.var){ cokmeVar = true; kuyruk.push({tur: 'cokme', mesaj: String(c.mesaj || 'çökme').slice(0, 400), yigin: String(c.yigin || '').slice(0, 3000), ekran: depo.al('sonEkran', ''), zaman: c.zaman || Date.now()}); } } catch(e){}
    }
    // Önceki oturum görünürken kapanmadan bittiyse (donma, bellek yetmezliği, sistemin kapatması) bunu da bildir
    if (depo.al('acikti', false)) kuyruk.push({tur: 'beklenmedik_kapanma', mesaj: 'Uygulama ekrandayken beklenmedik şekilde kapandı (donma, bellek ya da sistem)', yigin: '', ekran: depo.al('sonEkran', ''), zaman: depo.al('sonCanli', Date.now())});
    depo.koy('acikti', document.visibilityState === 'visible');
    // Çökme kaydı telefondan ancak sunucu aldığını doğruladıktan sonra silinir
    if (await gonder({acilis: true}) && cokmeVar) try { await window.EMNative.call({action: 'cokmeSil'}); } catch(e){}
    setInterval(() => { depo.koy('sonEkran', ekran()); if (document.visibilityState === 'visible') gonder(); }, NABIZ);
    setInterval(() => { if (document.visibilityState === 'visible') depo.koy('sonCanli', Date.now()); }, 10e3);
    document.addEventListener('visibilitychange', () => { const v = document.visibilityState === 'visible'; depo.koy('acikti', v); if (v) gonder(); else depo.koy('sonEkran', ekran()); });
    window.addEventListener('pagehide', () => depo.koy('acikti', false));
  })();
  return {hata};
}
