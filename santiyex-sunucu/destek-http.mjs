import {destekYanitla, destekIstekDogrula, DestekHatasi} from './destek.mjs';
import {destekSinirla} from './destek-sinir.mjs';

const cors = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type,X-Cihaz', 'Access-Control-Max-Age': '86400'};
const json = (v, status = 200) => new Response(JSON.stringify(v), {status,
  headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors}});

// Destek bağımsızdır: topluluk hesabı veya Mühendis aboneliği gerektirmez.
// Fotoğraflı gövde okunurken sınır uygulanır; Content-Length başlığına güvenilmez.
const DESTEK_GOVDE_UST_SINIR = 3_000_000;
async function destekGovdesi(req){
  if (!/^application\/json(?:\s*;|\s*$)/i.test(req.headers.get('Content-Type') || '')) throw new DestekHatasi(415, 'ICERIK_TURU', 'İstek JSON biçiminde olmalı.');
  if (Number(req.headers.get('Content-Length')) > DESTEK_GOVDE_UST_SINIR) throw new DestekHatasi(413, 'GOVDE_BUYUK', 'Fotoğraf çok büyük; daha küçük bir görüntü seç.');
  if (!req.body) throw new DestekHatasi(400, 'GOVDE_YOK', 'Sorunu yaz veya bir fotoğraf ekle.');
  const okuyucu = req.body.getReader(), coz = new TextDecoder('utf-8', {fatal: true});
  let bayt = 0, yazi = '';
  try {
    while (true){
      const {done, value} = await okuyucu.read(); if (done) break;
      bayt += value.byteLength;
      if (bayt > DESTEK_GOVDE_UST_SINIR){ await okuyucu.cancel(); throw new DestekHatasi(413, 'GOVDE_BUYUK', 'Fotoğraf çok büyük; daha küçük bir görüntü seç.'); }
      yazi += coz.decode(value, {stream: true});
    }
    return JSON.parse(yazi + coz.decode());
  } catch(e){
    if (e instanceof DestekHatasi) throw e;
    throw new DestekHatasi(400, 'GECERSIZ_JSON', 'İstek okunamadı; tekrar gönder.');
  } finally { okuyucu.releaseLock(); }
}
export async function destekYolu(req, env, {sinirla = destekSinirla} = {}){
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
  if (req.method !== 'POST') return json({hata: 'Destek için POST isteği gerekli.', kod: 'YONTEM'}, 405);
  try {
    const govde = await destekGovdesi(req);
    if (typeof sinirla !== 'function') throw new Error('Destek hız sınırı yapılandırılmadı');
    destekIstekDogrula(govde); // Geçersiz dosya/mesaj, modeli veya soru sayacını tüketmez.
    const ip = req.headers.get('CF-Connecting-IP') || 'yok';
    const cihaz = /^[\w-]{8,64}$/.test(req.headers.get('X-Cihaz') || '') ? req.headers.get('X-Cihaz') : 'ip:' + ip;
    if (!await sinirla(env, 'destekip:' + ip, [150, 3600]) || !await sinirla(env, 'destekcihaz:' + cihaz, [30, 3600])) {
      return json({hata: 'Kısa sürede çok sayıda destek isteği gönderdin. Bir süre sonra tekrar dene.', kod: 'DESTEK_SINIR'}, 429);
    }
    return json(await destekYanitla(env, govde));
  } catch(e){
    if (e instanceof DestekHatasi) return json({hata: e.message, kod: e.kod}, e.status);
    // İç servis hataları, anahtarlar ve kullanıcı içeriği günlük/cevaba taşınmaz.
    return json({hata: 'Destek şu an yanıt veremiyor. Biraz sonra tekrar dene.', kod: 'DESTEK_KULLANILAMIYOR'}, 503);
  }
}
