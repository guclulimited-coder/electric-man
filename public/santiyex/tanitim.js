// SantiyeX tanitim hunisi: yalniz magaza baglantisi tiklamalarini sayar.
// Her tiklama icin yeni, rastgele kimlik kullanilir; uygulama etkin kullanici sayisina eklenmez.
(() => {
  const API = 'https://santiyex-api.guclu-limited.workers.dev/izle';
  const kaynaklar = {youtube: 'yt', youtu: 'yt', tiktok: 'tt', instagram: 'ig', telegram: 'tg', facebook: 'fb', x: 'x', twitter: 'x'};
  const ozellikler = [
    [/belge|tarama|scan|document/, 'scan'],
    [/teklif|quote/, 'quote'],
    [/puantaj|timesheet/, 'time'],
    [/kablo|electrical|calculator/, 'cable'],
    [/telsiz|walkie|radio/, 'radio'],
    [/cevir|convert|pdf|dosya/, 'file'],
    [/dwg|drawing/, 'dwg']
  ];
  const q = new URLSearchParams(location.search);
  const kaynakHam = String(q.get('utm_source') || '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 24);
  const icerikHam = String(q.get('utm_content') || '').toLowerCase().slice(0, 60);
  try {
    if (kaynakHam) sessionStorage.setItem('sx_kaynak', kaynakHam);
    if (icerikHam) sessionStorage.setItem('sx_icerik', icerikHam);
  } catch (_) { /* Gizli gezinmede depolama kullanilamayabilir. */ }
  let kaynak = kaynakHam;
  let icerik = icerikHam;
  try {
    kaynak ||= sessionStorage.getItem('sx_kaynak') || '';
    icerik ||= sessionStorage.getItem('sx_icerik') || '';
  } catch (_) {}
  const kaynakKodu = kaynaklar[kaynak] || (kaynak ? 'other' : 'direct');
  const dil = ({tr: 'tr', en: 'en', ar: 'ar', de: 'de'})[document.documentElement.lang] || 'en';
  const sayfa = location.pathname.split('/').pop()?.replace(/\.html$/, '') || 'home';
  const ozellikKodu = ozellikler.find(([kalip]) => kalip.test(icerik || sayfa))?.[1] || 'home';

  for (const baglanti of document.querySelectorAll('a[href]')) {
    let adres;
    try { adres = new URL(baglanti.href); } catch (_) { continue; }
    const magaza = adres.hostname === 'play.google.com' && adres.pathname === '/store/apps/details' ? 'play'
      : adres.hostname === 'apps.apple.com' && adres.pathname.startsWith('/app/') ? 'ios' : '';
    if (!magaza) continue;
    baglanti.addEventListener('click', () => {
      const bayt = new Uint8Array(16);
      crypto.getRandomValues(bayt);
      const cihaz = 'w' + Array.from(bayt, b => b.toString(16).padStart(2, '0')).join('');
      const olay = `magaza_tiklama:${magaza}_${kaynakKodu}_${dil}_${ozellikKodu}`;
      const govde = JSON.stringify({cihaz, yalnizHata: true, olaylar: [olay]});
      if (!navigator.sendBeacon?.(API, govde)) {
        fetch(API, {method: 'POST', mode: 'no-cors', keepalive: true, body: govde}).catch(() => {});
      }
    });
  }
})();
