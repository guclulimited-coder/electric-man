// SantiyeX — takip (30 Kasım 2026): uygulamanın açık olduğunu, hangi ekranda olduğunu, sürümü ve hataları sunucuya bildirir.
// Kişisel içerik gönderilmez: yalnız rastgele cihaz kimliği, platform, sürüm, ekran adı ve hata metni. Android'de bir önceki çökme raporu da gönderilir.
const NABIZ = 120e3;
export function baslat({depo, SUNUCU, paket}){
  const cihaz = () => { let c = depo.al('cihazId', ''); if (!c){ c = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); depo.koy('cihazId', c); } return c; };
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), android = /Android/.test(ua), yerli = !!(window.EMNative && window.EMNative.call);
  const bilgi = {platform: (ios ? 'iOS' : android ? 'Android' : 'Web') + (yerli ? '' : ' tarayıcı'), surum: window.HU_TESTFLIGHT ? 'TestFlight' : '', model: ''};
  const ekran = () => { const e = document.querySelector('#ekran'); const h = e && e.querySelector('h2, h1'); return ((h && h.textContent) || (e && e.dataset.sekme) || '').trim().slice(0, 60); };
  let kuyruk = [], zaman = null; const gorulen = new Map();
  const gonder = (ek = {}) => {
    const govde = {cihaz: cihaz(), ...bilgi, dil: document.documentElement.lang || 'tr', paket: (() => { try { return paket(); } catch(e){ return ''; } })(), ekran: ekran(),
      hesap: ((depo.al('sxHesap', null) || {}).id || ''), hatalar: kuyruk.splice(0, 10), ...ek};
    try { fetch(SUNUCU + '/izle', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(govde), keepalive: true}).catch(() => { kuyruk.unshift(...govde.hatalar); }); } catch(e){}
  };
  const hata = (tur, mesaj, yigin) => {
    mesaj = String(mesaj || '?').slice(0, 400); const an = tur + mesaj, t = Date.now();
    if (gorulen.has(an) && t - gorulen.get(an) < 60e3) return; gorulen.set(an, t); // aynı hata dakikada bir
    if (kuyruk.length < 30) kuyruk.push({tur, mesaj, yigin: String(yigin || '').slice(0, 3000), ekran: ekran(), zaman: t});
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
      try { const c = await window.EMNative.call({action: 'cokme'}); if (c && c.var) kuyruk.push({tur: 'cokme', mesaj: String(c.mesaj || 'çökme').slice(0, 400), yigin: String(c.yigin || '').slice(0, 3000), ekran: depo.al('sonEkran', ''), zaman: c.zaman || Date.now()}); } catch(e){}
    }
    gonder({acilis: true});
    setInterval(() => { depo.koy('sonEkran', ekran()); if (document.visibilityState === 'visible') gonder(); }, NABIZ);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') gonder(); else depo.koy('sonEkran', ekran()); });
  })();
  return {hata};
}
