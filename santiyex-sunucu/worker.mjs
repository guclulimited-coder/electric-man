// SantiyeX sunucusu (Cloudflare Worker + D1), 29 Kasım 2026.
// Hesap ve profil, meslek forumu, iş ilanları, ihale dergisi (ilan.gov.tr'den günde birkaç kez çekilir).
// Giriş: uygulama ilk açılışta hesap açar; kimlik + gizli anahtar telefonda saklanır, sunucuda yalnız anahtarın özeti durur.

const KATEGORI = ['elektrik', 'mekanik', 'insaat', 'ince', 'proje', 'mevzuat', 'is-guvenligi', 'diger'];
const ILAN_TUR = ['eleman', 'is', 'taseron', 'kiralik'];
const GIZLE_SIKAYET = 3; // bu kadar farklı kişi şikâyet edince içerik otomatik gizlenir
const SINIR = {konu: [10, 3600], cevap: [60, 3600], ilan: [5, 86400], basvuru: [30, 86400], hesap: [5, 3600]};

// uygunsuz içerik süzgeci (App Store 1.2): küfür ve hakaret içeren yazılar kabul edilmez
const H = 'a-zçğıöşüа-яё';
const KUFUR = new RegExp(`(^|[^${H}])((amk|aq|amq|oç|piç|göt|salak|aptal|mal herif|gerizekalı|kahpe|ibne|yarrak|ficken|scheiße|whore|cunt|bastard|زب|كس)(?=$|[^${H}])|(orospu|siktir|sikerim|sikeyim|sikim|amına|pezevenk|şerefsiz|serefsiz|fuck|shit|bitch|asshole|сука|бляд|хуй|пизд|ебат|arschloch|hurensohn|شرموط))`, 'i');
const temiz = (...m) => !m.some(x => x && KUFUR.test(String(x).toLocaleLowerCase('tr')));
// yapay zekâ denetimi (App Store 1.2): şikâyet edilen içerik hemen, gözden kaçan şikâyetler her saat incelenir
const YZ_MODEL = '@cf/meta/llama-guard-3-8b';
async function yzUygunsuz(env, yazi){
  if (!env.AI || !yazi) return null;
  try {
    const r = await env.AI.run(YZ_MODEL, {messages: [{role: 'user', content: String(yazi).slice(0, 4000)}]});
    const c = r && r.response;
    if (c && typeof c === 'object') return c.safe === false;
    if (typeof c === 'string') return /^\s*unsafe/i.test(c);
  } catch(e){}
  return null;
}
async function hedefMetni(env, tur, hedef){
  if (tur === 'konu'){ const x = await env.DB.prepare('SELECT baslik, metin FROM konu WHERE id = ?').bind(+hedef).first(); return x && x.baslik + '\n' + x.metin; }
  if (tur === 'cevap'){ const x = await env.DB.prepare('SELECT metin FROM cevap WHERE id = ?').bind(+hedef).first(); return x && x.metin; }
  if (tur === 'ilan'){ const x = await env.DB.prepare('SELECT baslik, aciklama, ucret FROM ilan WHERE id = ?').bind(+hedef).first(); return x && [x.baslik, x.aciklama, x.ucret].join('\n'); }
  if (tur === 'ihale_sonuc'){ const x = await env.DB.prepare("SELECT s.kazanan, s.aciklama, (SELECT group_concat(firma, ', ') FROM ihale_teklif WHERE sonuc = s.id) AS firmalar FROM ihale_sonuc s WHERE s.id = ?").bind(+hedef).first(); return x && [x.kazanan, x.aciklama, x.firmalar].join('\n'); }
  const x = await env.DB.prepare('SELECT ad, firma, hakkinda FROM kullanici WHERE id = ?').bind(hedef).first(); return x && [x.ad, x.firma, x.hakkinda].join('\n');
}
async function yzIncele(env, tur, hedef){
  const yazi = await hedefMetni(env, tur, hedef);
  if (!yazi) { await env.DB.prepare('INSERT OR REPLACE INTO denetim VALUES (?, ?, ?, ?)').bind(tur, hedef, 'silinmis', simdi()).run(); return 'silinmis'; }
  const kotu = !temiz(yazi) || await yzUygunsuz(env, yazi);
  if (kotu === null) return null; // yapay zekâ cevap vermedi; bir sonraki taramada yeniden denenir
  const sonuc = kotu ? 'gizlendi' : 'uygun';
  if (kotu){
    if (tur === 'kullanici') await env.DB.prepare('UPDATE kullanici SET yasakli = 1 WHERE id = ?').bind(hedef).run();
    else await env.DB.prepare(`UPDATE ${tur} SET gizli = 1 WHERE id = ?`).bind(+hedef).run();
  }
  await env.DB.prepare('INSERT OR REPLACE INTO denetim VALUES (?, ?, ?, ?)').bind(tur, hedef, sonuc, simdi()).run();
  return sonuc;
}
async function bekleyenleriIncele(env){
  const L = (await env.DB.prepare('SELECT s.tur, s.hedef, MAX(s.zaman) AS z FROM sikayet s LEFT JOIN denetim d ON d.tur = s.tur AND d.hedef = s.hedef GROUP BY s.tur, s.hedef HAVING d.zaman IS NULL OR d.zaman < MAX(s.zaman) LIMIT 50').all()).results;
  let n = 0; for (const r of L) if (await yzIncele(env, r.tur, r.hedef)) n++;
  return {bekleyen: L.length, incelenen: n};
}
// Kamu İhale Genel Tebliği 45.1.1: yapım işlerinde sınır değer (N: üst yapı, elektrik, mekanik 1,00; diğer yapım işleri 1,20)
export function sinirDeger(teklifler, ym, n = 1){
  const T = teklifler.filter(t => t >= ym * .4 && t <= ym * 1.2); if (!ym || T.length < 2) return null;
  const ort1 = T.reduce((a, b) => a + b, 0) / T.length;
  const sap = Math.sqrt(T.reduce((a, t) => a + (t - ort1) ** 2, 0) / (T.length - 1));
  const T2 = T.filter(t => t >= ort1 - sap && t <= ort1 + sap); if (!T2.length) return null;
  const ort2 = T2.reduce((a, b) => a + b, 0) / T2.length, C = ort2 / ym;
  const K = C < .6 ? C : C <= 1 ? (3.2 * C - C * C - .6) / (C + 1) : 1;
  return Math.round(K * ort2 / (n * C) * 100) / 100;
}
const firmaAd = x => metin(x, 120).replace(/\s+/g, ' ').toLocaleUpperCase('tr');
const cors = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Authorization', 'Access-Control-Max-Age': '86400'};
const json = (v, durum = 200) => new Response(JSON.stringify(v), {status: durum, headers: {'Content-Type': 'application/json; charset=utf-8', ...cors}});
const hata = (mesaj, durum = 400) => json({hata: mesaj}, durum);
const simdi = () => Date.now();
const metin = (x, en) => String(x ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, en);
const rastgele = n => { const b = new Uint8Array(n); crypto.getRandomValues(b); return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); };
async function ozet(s){ const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join(''); }
// küçük JPEG (data URL), en çok ~300 KB
const foto = x => typeof x === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x) && x.length < 420000 ? x : null;

async function kimlik(req, env){
  const a = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''), [id, gizli] = a.split('.');
  if (!id || !gizli) return null;
  const k = await env.DB.prepare('SELECT * FROM kullanici WHERE id = ?').bind(id).first();
  if (!k || k.yasakli || k.anahtar !== await ozet(gizli)) return null;
  if (simdi() - k.son > 3600e3) await env.DB.prepare('UPDATE kullanici SET son = ? WHERE id = ?').bind(simdi(), id).run();
  return k;
}
// keşif satır adını sadeleştir (öğrenme anahtarı): küçük harf, sayılar ve işaretler atılır
const sadeAd = a => String(a || '').toLocaleLowerCase('tr').replace(/[^a-zçğıöşü ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
async function sinirla(env, anahtar, [en, sure]){
  const t = simdi(), s = await env.DB.prepare('SELECT * FROM sayac WHERE anahtar = ?').bind(anahtar).first();
  if (!s || s.bitis < t){ await env.DB.prepare('INSERT OR REPLACE INTO sayac VALUES (?, 1, ?)').bind(anahtar, t + sure * 1000).run(); return true; }
  if (s.deger >= en) return false;
  await env.DB.prepare('UPDATE sayac SET deger = deger + 1 WHERE anahtar = ?').bind(anahtar).run(); return true;
}
const profilAlan = k => ({id: k.id, ad: k.ad, meslek: k.meslek, sehir: k.sehir, firma: k.firma, hakkinda: k.hakkinda, deneyim: k.deneyim, belgeler: k.belgeler, uye: k.olusturma});
const engelliler = async (env, k) => k ? (await env.DB.prepare('SELECT hedef FROM engel WHERE kid = ?').bind(k.id).all()).results.map(r => r.hedef) : [];
const yer = n => Array(n).fill('?').join(',');

export default {
  async fetch(req, env){
    if (req.method === 'OPTIONS') return new Response(null, {headers: cors});
    const url = new URL(req.url), yol = url.pathname.replace(/\/+$/, ''), q = url.searchParams, M = req.method;
    let govde = {}; if (M === 'POST' || M === 'PUT') { try { govde = await req.json(); } catch(e){ govde = {}; } }
    try {
      if (yol === '' || yol === '/saglik') return json({ok: true, ad: 'santiyex-api', zaman: simdi()});

      /* ---------- hesap ---------- */
      if (yol === '/hesap' && M === 'POST'){
        const ip = req.headers.get('CF-Connecting-IP') || 'yok';
        if (!await sinirla(env, 'hesap:' + ip, SINIR.hesap)) return hata('Çok fazla deneme, biraz sonra tekrar deneyin', 429);
        const id = rastgele(8), gizli = rastgele(24), ad = metin(govde.ad, 60) || 'Usta';
        await env.DB.prepare('INSERT INTO kullanici (id, anahtar, ad, meslek, sehir, dil, olusturma, son) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(id, await ozet(gizli), ad, metin(govde.meslek, 40), metin(govde.sehir, 40), metin(govde.dil, 5) || 'tr', simdi(), simdi()).run();
        return json({id, anahtar: id + '.' + gizli});
      }
      const k = await kimlik(req, env);
      if (yol === '/ben'){
        if (!k) return hata('Giriş gerekli', 401);
        if (M === 'PUT'){
          if (!temiz(govde.ad, govde.hakkinda, govde.firma)) return hata('Uygunsuz kelime içeriyor; lütfen düzelt');
          await env.DB.prepare('UPDATE kullanici SET ad = ?, meslek = ?, sehir = ?, firma = ?, hakkinda = ?, deneyim = ?, belgeler = ?, tel = ? WHERE id = ?')
            .bind(metin(govde.ad, 60) || k.ad, metin(govde.meslek, 40), metin(govde.sehir, 40), metin(govde.firma, 80), metin(govde.hakkinda, 1500), Math.max(0, Math.min(70, parseInt(govde.deneyim) || 0)), metin(govde.belgeler, 800), metin(govde.tel, 25), k.id).run();
          return json({ok: true});
        }
        if (M === 'DELETE'){ // hesabı ve bütün içeriği sil (mağaza kuralı)
          for (const s of ['DELETE FROM ihale_teklif WHERE sonuc IN (SELECT id FROM ihale_sonuc WHERE kid = ?)', 'DELETE FROM ihale_sonuc WHERE kid = ?', 'DELETE FROM konu WHERE kid = ?', 'DELETE FROM cevap WHERE kid = ?', 'DELETE FROM ilan WHERE kid = ?', 'DELETE FROM basvuru WHERE kid = ?', 'DELETE FROM engel WHERE kid = ?', 'DELETE FROM kullanici WHERE id = ?']) await env.DB.prepare(s).bind(k.id).run();
          return json({ok: true});
        }
        return json({...profilAlan(k), tel: k.tel});
      }
      let m;
      if ((m = yol.match(/^\/profil\/([0-9a-f]{16})$/))){
        const p = await env.DB.prepare('SELECT * FROM kullanici WHERE id = ? AND yasakli = 0').bind(m[1]).first(); if (!p) return hata('Bulunamadı', 404);
        const sayi = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM konu WHERE kid = ?1 AND gizli = 0) AS konu, (SELECT COUNT(*) FROM cevap WHERE kid = ?1 AND gizli = 0) AS cevap').bind(m[1]).first();
        return json({...profilAlan(p), ...sayi});
      }

      /* ---------- forum ---------- */
      if (yol === '/forum' && M === 'GET'){
        const kat = q.get('kat'), ara = metin(q.get('ara'), 60), sayfa = Math.max(0, parseInt(q.get('sayfa')) || 0), eng = await engelliler(env, k);
        let s = 'SELECT k.id, k.kid, k.kat, k.baslik, substr(k.metin, 1, 180) AS ozet, k.foto IS NOT NULL AS fotolu, k.cevap, k.zaman, k.son, u.ad, u.meslek FROM konu k JOIN kullanici u ON u.id = k.kid WHERE k.gizli = 0';
        const b = [];
        if (KATEGORI.includes(kat)){ s += ' AND k.kat = ?'; b.push(kat); }
        if (ara){ s += ' AND (k.baslik LIKE ? OR k.metin LIKE ?)'; b.push('%' + ara + '%', '%' + ara + '%'); }
        if (eng.length){ s += ` AND k.kid NOT IN (${yer(eng.length)})`; b.push(...eng); }
        s += ' ORDER BY k.son DESC LIMIT 30 OFFSET ?'; b.push(sayfa * 30);
        return json({liste: (await env.DB.prepare(s).bind(...b).all()).results});
      }
      if (yol === '/forum' && M === 'POST'){
        if (!k) return hata('Giriş gerekli', 401);
        const baslik = metin(govde.baslik, 140), yazi = metin(govde.metin, 5000), kat = KATEGORI.includes(govde.kat) ? govde.kat : 'diger';
        if (baslik.length < 5 || yazi.length < 5) return hata('Başlık ve soru en az 5 harf olmalı');
        if (!temiz(baslik, yazi)) return hata('Uygunsuz kelime içeriyor; lütfen düzelt');
        const ayni = await env.DB.prepare('SELECT id FROM konu WHERE kid = ? AND baslik = ? AND zaman > ?').bind(k.id, baslik, simdi() - 600000).first();
        if (ayni) return json({id: ayni.id, ayni: true});
        if (!await sinirla(env, 'konu:' + k.id, SINIR.konu)) return hata('Bir saatte en çok 10 soru sorabilirsin', 429);
        const r = await env.DB.prepare('INSERT INTO konu (kid, kat, baslik, metin, foto, zaman, son) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(k.id, kat, baslik, yazi, foto(govde.foto), simdi(), simdi()).run();
        return json({id: r.meta.last_row_id});
      }
      if ((m = yol.match(/^\/forum\/(\d+)$/))){
        const id = +m[1];
        if (M === 'DELETE'){ if (!k) return hata('Giriş gerekli', 401); await env.DB.prepare('DELETE FROM konu WHERE id = ? AND kid = ?').bind(id, k.id).run(); await env.DB.prepare('DELETE FROM cevap WHERE konu = ?').bind(id).run(); return json({ok: true}); }
        const konu = await env.DB.prepare('SELECT k.*, u.ad, u.meslek FROM konu k JOIN kullanici u ON u.id = k.kid WHERE k.id = ? AND k.gizli = 0').bind(id).first(); if (!konu) return hata('Bulunamadı', 404);
        const eng = await engelliler(env, k);
        const cevaplar = (await env.DB.prepare('SELECT c.id, c.kid, c.metin, c.foto, c.zaman, u.ad, u.meslek FROM cevap c JOIN kullanici u ON u.id = c.kid WHERE c.konu = ? AND c.gizli = 0 ORDER BY c.zaman LIMIT 300').bind(id).all()).results.filter(c => !eng.includes(c.kid));
        return json({konu, cevaplar});
      }
      if ((m = yol.match(/^\/forum\/(\d+)\/cevap$/)) && M === 'POST'){
        if (!k) return hata('Giriş gerekli', 401);
        const id = +m[1], yazi = metin(govde.metin, 4000); if (yazi.length < 2) return hata('Cevap boş olamaz');
        if (!temiz(yazi)) return hata('Uygunsuz kelime içeriyor; lütfen düzelt');
        if (!await env.DB.prepare('SELECT id FROM konu WHERE id = ? AND gizli = 0').bind(id).first()) return hata('Bulunamadı', 404);
        if (!await sinirla(env, 'cevap:' + k.id, SINIR.cevap)) return hata('Çok hızlı yazıyorsun, biraz bekle', 429);
        const r = await env.DB.prepare('INSERT INTO cevap (konu, kid, metin, foto, zaman) VALUES (?, ?, ?, ?, ?)').bind(id, k.id, yazi, foto(govde.foto), simdi()).run();
        await env.DB.prepare('UPDATE konu SET cevap = cevap + 1, son = ? WHERE id = ?').bind(simdi(), id).run();
        return json({id: r.meta.last_row_id});
      }
      if ((m = yol.match(/^\/cevap\/(\d+)$/)) && M === 'DELETE'){
        if (!k) return hata('Giriş gerekli', 401);
        const c = await env.DB.prepare('SELECT konu FROM cevap WHERE id = ? AND kid = ?').bind(+m[1], k.id).first(); if (!c) return hata('Bulunamadı', 404);
        await env.DB.prepare('DELETE FROM cevap WHERE id = ?').bind(+m[1]).run(); await env.DB.prepare('UPDATE konu SET cevap = MAX(0, cevap - 1) WHERE id = ?').bind(c.konu).run();
        return json({ok: true});
      }

      /* ---------- şikâyet ve engelleme ---------- */
      if (yol === '/sikayet' && M === 'POST'){
        if (!k) return hata('Giriş gerekli', 401);
        const tur = ['konu', 'cevap', 'ilan', 'kullanici', 'ihale_sonuc'].includes(govde.tur) ? govde.tur : null, hedef = metin(govde.hedef, 20); if (!tur || !hedef) return hata('Eksik bilgi');
        await env.DB.prepare('INSERT OR IGNORE INTO sikayet (kid, tur, hedef, neden, zaman) VALUES (?, ?, ?, ?, ?)').bind(k.id, tur, hedef, metin(govde.neden, 300), simdi()).run();
        const n = (await env.DB.prepare('SELECT COUNT(*) AS n FROM sikayet WHERE tur = ? AND hedef = ?').bind(tur, hedef).first()).n;
        if (tur !== 'kullanici'){ await env.DB.prepare(`UPDATE ${tur} SET sikayet = ? WHERE id = ?`).bind(n, +hedef).run(); if (n >= GIZLE_SIKAYET) await env.DB.prepare(`UPDATE ${tur} SET gizli = 1 WHERE id = ?`).bind(+hedef).run(); }
        const denetim = await yzIncele(env, tur, hedef);
        return json({ok: true, denetim});
      }
      if (yol === '/engel'){
        if (!k) return hata('Giriş gerekli', 401);
        if (M === 'GET') return json({liste: (await env.DB.prepare('SELECT e.hedef, u.ad FROM engel e LEFT JOIN kullanici u ON u.id = e.hedef WHERE e.kid = ?').bind(k.id).all()).results});
        const hedef = metin(govde.hedef, 20); if (!hedef || hedef === k.id) return hata('Eksik bilgi');
        if (M === 'POST') await env.DB.prepare('INSERT OR IGNORE INTO engel VALUES (?, ?)').bind(k.id, hedef).run();
        if (M === 'DELETE') await env.DB.prepare('DELETE FROM engel WHERE kid = ? AND hedef = ?').bind(k.id, hedef).run();
        return json({ok: true});
      }

      /* ---------- iş ilanları ---------- */
      if (yol === '/ilan' && M === 'GET'){
        const tur = q.get('tur'), sehir = metin(q.get('sehir'), 40), meslek = metin(q.get('meslek'), 40), ara = metin(q.get('ara'), 60), sayfa = Math.max(0, parseInt(q.get('sayfa')) || 0), eng = await engelliler(env, k);
        let s = 'SELECT i.id, i.kid, i.tur, i.baslik, i.meslek, i.sehir, i.ulke, i.ucret, substr(i.aciklama, 1, 200) AS ozet, i.zaman, u.ad, (SELECT COUNT(*) FROM basvuru b WHERE b.ilan = i.id) AS basvuru FROM ilan i JOIN kullanici u ON u.id = i.kid WHERE i.gizli = 0 AND i.kapali = 0 AND (i.bitis IS NULL OR i.bitis > ?)';
        const b = [simdi()];
        if (ILAN_TUR.includes(tur)){ s += ' AND i.tur = ?'; b.push(tur); }
        if (sehir){ s += ' AND i.sehir LIKE ?'; b.push('%' + sehir + '%'); }
        if (meslek){ s += ' AND i.meslek LIKE ?'; b.push('%' + meslek + '%'); }
        if (ara){ s += ' AND (i.baslik LIKE ? OR i.aciklama LIKE ?)'; b.push('%' + ara + '%', '%' + ara + '%'); }
        if (eng.length){ s += ` AND i.kid NOT IN (${yer(eng.length)})`; b.push(...eng); }
        s += ' ORDER BY i.zaman DESC LIMIT 30 OFFSET ?'; b.push(sayfa * 30);
        return json({liste: (await env.DB.prepare(s).bind(...b).all()).results});
      }
      if (yol === '/ilan' && M === 'POST'){
        if (!k) return hata('Giriş gerekli', 401);
        const baslik = metin(govde.baslik, 120), aciklama = metin(govde.aciklama, 4000), tur = ILAN_TUR.includes(govde.tur) ? govde.tur : 'eleman';
        if (baslik.length < 5 || aciklama.length < 10) return hata('Başlık ve açıklamayı doldur');
        if (!temiz(baslik, aciklama, govde.ucret)) return hata('Uygunsuz kelime içeriyor; lütfen düzelt');
        const ayni = await env.DB.prepare('SELECT id FROM ilan WHERE kid = ? AND baslik = ? AND zaman > ?').bind(k.id, baslik, simdi() - 600000).first();
        if (ayni) return json({id: ayni.id, ayni: true}); // aynı ilan iki kez gönderilmesin
        if (!await sinirla(env, 'ilan:' + k.id, SINIR.ilan)) return hata('Günde en çok 5 ilan verebilirsin', 429);
        const r = await env.DB.prepare('INSERT INTO ilan (kid, tur, baslik, meslek, sehir, ulke, ucret, aciklama, iletisim, bitis, zaman) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(k.id, tur, baslik, metin(govde.meslek, 40), metin(govde.sehir, 40), metin(govde.ulke, 2).toUpperCase() || 'TR', metin(govde.ucret, 40), aciklama, metin(govde.iletisim, 120), simdi() + 30 * 864e5, simdi()).run();
        return json({id: r.meta.last_row_id});
      }
      if ((m = yol.match(/^\/ilan\/(\d+)$/))){
        const id = +m[1];
        if (M === 'DELETE' || M === 'PUT'){ if (!k) return hata('Giriş gerekli', 401);
          if (M === 'DELETE') await env.DB.prepare('DELETE FROM ilan WHERE id = ? AND kid = ?').bind(id, k.id).run();
          else await env.DB.prepare('UPDATE ilan SET kapali = ? WHERE id = ? AND kid = ?').bind(govde.kapali ? 1 : 0, id, k.id).run();
          return json({ok: true}); }
        const i = await env.DB.prepare('SELECT i.*, u.ad, u.meslek AS umeslek FROM ilan i JOIN kullanici u ON u.id = i.kid WHERE i.id = ? AND i.gizli = 0').bind(id).first(); if (!i) return hata('Bulunamadı', 404);
        const benim = k && k.id === i.kid, basvurdum = k ? !!await env.DB.prepare('SELECT id FROM basvuru WHERE ilan = ? AND kid = ?').bind(id, k.id).first() : false;
        if (!benim && !basvurdum) i.iletisim = ''; // iletişim bilgisi başvurandan sonra görünür
        return json({...i, benim, basvurdum});
      }
      if ((m = yol.match(/^\/ilan\/(\d+)\/basvuru$/))){
        if (!k) return hata('Giriş gerekli', 401);
        const id = +m[1], i = await env.DB.prepare('SELECT kid FROM ilan WHERE id = ?').bind(id).first(); if (!i) return hata('Bulunamadı', 404);
        if (M === 'GET'){ if (i.kid !== k.id) return hata('Yetki yok', 403);
          return json({liste: (await env.DB.prepare('SELECT b.id, b.mesaj, b.durum, b.zaman, u.id AS uid, u.ad, u.meslek, u.sehir, u.deneyim, u.tel, u.belgeler, u.hakkinda FROM basvuru b JOIN kullanici u ON u.id = b.kid WHERE b.ilan = ? ORDER BY b.zaman DESC').bind(id).all()).results}); }
        if (i.kid === k.id) return hata('Kendi ilanına başvuramazsın');
        if (!await sinirla(env, 'basvuru:' + k.id, SINIR.basvuru)) return hata('Günlük başvuru sınırına ulaştın', 429);
        if (!temiz(govde.mesaj)) return hata('Uygunsuz kelime içeriyor; lütfen düzelt');
        await env.DB.prepare('INSERT OR IGNORE INTO basvuru (ilan, kid, mesaj, zaman) VALUES (?, ?, ?, ?)').bind(id, k.id, metin(govde.mesaj, 1500), simdi()).run();
        return json({ok: true});
      }
      if (yol === '/benim'){
        if (!k) return hata('Giriş gerekli', 401);
        const ilanlar = (await env.DB.prepare('SELECT i.id, i.tur, i.baslik, i.kapali, i.zaman, (SELECT COUNT(*) FROM basvuru b WHERE b.ilan = i.id) AS basvuru FROM ilan i WHERE i.kid = ? ORDER BY i.zaman DESC').bind(k.id).all()).results;
        const basvurular = (await env.DB.prepare('SELECT b.id, b.durum, b.zaman, i.id AS ilan, i.baslik, i.sehir FROM basvuru b JOIN ilan i ON i.id = b.ilan WHERE b.kid = ? ORDER BY b.zaman DESC').bind(k.id).all()).results;
        const konular = (await env.DB.prepare('SELECT id, baslik, cevap, zaman FROM konu WHERE kid = ? ORDER BY zaman DESC LIMIT 50').bind(k.id).all()).results;
        return json({ilanlar, basvurular, konular});
      }

      /* ---------- ihale dergisi ---------- */
      if (yol === '/ihale' && M === 'GET'){
        const il = metin(q.get('il'), 40), ara = metin(q.get('ara'), 60), tur = metin(q.get('tur'), 30), sayfa = Math.max(0, parseInt(q.get('sayfa')) || 0);
        let s = 'SELECT i.*, (SELECT COUNT(*) FROM ihale_sonuc r WHERE r.ihale = i.id AND r.gizli = 0) AS ss FROM ihale i WHERE 1 = 1'; const b = [];
        if (q.get('sonuclu') === '1') s += ' AND EXISTS (SELECT 1 FROM ihale_sonuc r WHERE r.ihale = i.id AND r.gizli = 0)';
        if (il){ s += ' AND il LIKE ?'; b.push('%' + il + '%'); }
        if (tur){ s += ' AND tur LIKE ?'; b.push('%' + tur + '%'); }
        if (ara){ s += ' AND (ad LIKE ? OR idare LIKE ?)'; b.push('%' + ara + '%', '%' + ara + '%'); }
        s += q.get('sonuclu') === '1' ? ' ORDER BY (SELECT MAX(zaman) FROM ihale_sonuc r WHERE r.ihale = i.id) DESC LIMIT 40 OFFSET ?' : ' ORDER BY eklendi DESC, tarih DESC LIMIT 40 OFFSET ?'; b.push(sayfa * 40);
        return json({liste: (await env.DB.prepare(s).bind(...b).all()).results, guncelleme: (await env.DB.prepare('SELECT MAX(eklendi) AS t FROM ihale').first()).t});
      }
      if (yol === '/ihale' && M === 'POST'){ // listede olmayan ihaleyi kullanıcı ekler (sonucunu girmek için)
        if (!k) return hata('Giriş gerekli', 401);
        if (!await sinirla(env, 'ihale:' + k.id, [20, 86400])) return hata('Bugün için ihale ekleme sınırına ulaştın');
        const ad = metin(govde.ad, 300), idare = metin(govde.idare, 200); if (ad.length < 5) return hata('İşin adını yaz');
        if (!temiz(ad, idare)) return hata('Uygunsuz kelime içeriyor; lütfen düzelt');
        const ikn = metin(govde.ikn, 20), id = 'k-' + rastgele(6);
        if (ikn){ const v = await env.DB.prepare('SELECT id FROM ihale WHERE ikn = ?').bind(ikn).first(); if (v) return json({id: v.id}); }
        await env.DB.prepare('INSERT INTO ihale (id, ikn, ad, idare, il, tur, usul, durum, tarih, kaynak, url, eklendi) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(id, ikn, ad, idare, metin(govde.il, 40), metin(govde.tur, 40) || 'Yapım İşi', '', '', metin(govde.tarih, 20), 'Kullanıcı', '', simdi()).run();
        return json({id});
      }
      if ((m = yol.match(/^\/ihale\/([\w-]{1,40})$/)) && M === 'GET'){
        const x = await env.DB.prepare('SELECT * FROM ihale WHERE id = ?').bind(m[1]).first(); if (!x) return hata('Bulunamadı', 404);
        const sonuclar = (await env.DB.prepare('SELECT s.*, u.ad AS ekleyen FROM ihale_sonuc s LEFT JOIN kullanici u ON u.id = s.kid WHERE s.ihale = ? AND s.gizli = 0 ORDER BY s.zaman DESC LIMIT 3').bind(m[1]).all()).results;
        for (const r of sonuclar) r.teklifler = (await env.DB.prepare('SELECT sira, firma, teklif FROM ihale_teklif WHERE sonuc = ? ORDER BY sira').bind(r.id).all()).results;
        return json({ihale: x, sonuclar});
      }
      if ((m = yol.match(/^\/ihale\/([\w-]{1,40})\/sonuc$/)) && M === 'POST'){
        if (!k) return hata('Giriş gerekli', 401);
        if (!await sinirla(env, 'sonuc:' + k.id, [20, 86400])) return hata('Bugün için sonuç ekleme sınırına ulaştın');
        if (!await env.DB.prepare('SELECT id FROM ihale WHERE id = ?').bind(m[1]).first()) return hata('İhale bulunamadı', 404);
        const ym = +govde.ym || 0, n = [1, 1.2].includes(+govde.n) ? +govde.n : 1;
        const tek = (Array.isArray(govde.teklifler) ? govde.teklifler : []).slice(0, 300).map(t => ({firma: firmaAd(t.firma), teklif: Math.round((+t.teklif || 0) * 100) / 100})).filter(t => t.firma && t.teklif > 0);
        if (tek.length < 1) return hata('En az bir teklif gir');
        if (!temiz(govde.kazanan, govde.aciklama, ...tek.map(t => t.firma))) return hata('Uygunsuz kelime içeriyor; lütfen düzelt');
        tek.sort((a, b) => a.teklif - b.teklif);
        const sd = ym ? sinirDeger(tek.map(t => t.teklif), ym, n) : null;
        const r = await env.DB.prepare('INSERT INTO ihale_sonuc (ihale, kid, ym, n, sd, kazanan, bedel, sayi, aciklama, zaman) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(m[1], k.id, ym || null, n, sd, firmaAd(govde.kazanan), +govde.bedel || null, tek.length, metin(govde.aciklama, 500), simdi()).run();
        const sid = r.meta.last_row_id;
        await env.DB.batch(tek.map((t, i) => env.DB.prepare('INSERT INTO ihale_teklif (sonuc, sira, firma, teklif) VALUES (?, ?, ?, ?)').bind(sid, i + 1, t.firma, t.teklif)));
        return json({id: sid, sd});
      }
      if (yol === '/ihale/toplu' && M === 'POST'){ // resmî ve herkese açık kaynaklardan (EKAP sonuç ilanı, TOKİ açık oturum) toplanan sonuçlar; yalnız sistem anahtarıyla
        if (!env.IHALE_ANAHTAR || req.headers.get('X-Ihale') !== env.IHALE_ANAHTAR) return hata('Yetki yok', 403);
        const L = (Array.isArray(govde.ihaleler) ? govde.ihaleler : []).slice(0, 300); let eklenen = 0, guncel = 0;
        for (const x of L){
          const ikn = metin(x.ikn, 30), ad = metin(x.ad, 300); if (!ad) continue;
          let ih = ikn ? await env.DB.prepare('SELECT id FROM ihale WHERE ikn = ?').bind(ikn).first() : null;
          const id = ih ? ih.id : ('ac-' + (ikn || ad).replace(/[^\w]+/g, '-').slice(0, 30) + '-' + (await ozet(ikn + ad)).slice(0, 6));
          if (!ih) await env.DB.prepare('INSERT OR IGNORE INTO ihale (id, ikn, ad, idare, il, tur, usul, durum, tarih, kaynak, url, eklendi) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .bind(id, ikn, ad, metin(x.idare, 200), metin(x.il, 40), metin(x.tur, 40) || 'Yapım İşi', metin(x.usul, 60), 'Sonuçlandı', metin(x.tarih, 20), metin(x.kaynak, 60) || 'Resmî kaynak', metin(x.url, 300), simdi()).run();
          const tek = (Array.isArray(x.teklifler) ? x.teklifler : []).slice(0, 300).map(t => ({firma: firmaAd(t.firma), teklif: Math.round((+t.teklif || 0) * 100) / 100})).filter(t => t.firma && t.teklif > 0).sort((a, b) => a.teklif - b.teklif);
          const ym = +x.ym || 0, n = [1, 1.2].includes(+x.n) ? +x.n : 1, sd = ym && tek.length > 1 ? sinirDeger(tek.map(t => t.teklif), ym, n) : null;
          const eski = await env.DB.prepare("SELECT id FROM ihale_sonuc WHERE ihale = ? AND kid = 'sistem'").bind(id).first();
          if (eski){ await env.DB.batch([env.DB.prepare('DELETE FROM ihale_teklif WHERE sonuc = ?').bind(eski.id), env.DB.prepare('DELETE FROM ihale_sonuc WHERE id = ?').bind(eski.id)]); guncel++; } else eklenen++;
          const r = await env.DB.prepare('INSERT INTO ihale_sonuc (ihale, kid, ym, n, sd, kazanan, bedel, sayi, aciklama, zaman) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .bind(id, 'sistem', ym || null, n, sd, firmaAd(x.kazanan), +x.bedel || null, +x.sayi || tek.length, metin(('Kaynak: ' + (x.kaynak || 'resmî ilan')) + (x.url ? ' · ' + x.url : ''), 500), simdi()).run();
          if (tek.length) await env.DB.batch(tek.map((t, i) => env.DB.prepare('INSERT INTO ihale_teklif (sonuc, sira, firma, teklif) VALUES (?, ?, ?, ?)').bind(r.meta.last_row_id, i + 1, t.firma, t.teklif)));
        }
        return json({eklenen, guncel});
      }
      if ((m = yol.match(/^\/sonuc\/(\d+)$/)) && M === 'DELETE'){ // kendi girdiği sonucu siler
        if (!k) return hata('Giriş gerekli', 401);
        const r = await env.DB.prepare('SELECT id FROM ihale_sonuc WHERE id = ? AND kid = ?').bind(+m[1], k.id).first(); if (!r) return hata('Bulunamadı', 404);
        await env.DB.batch([env.DB.prepare('DELETE FROM ihale_teklif WHERE sonuc = ?').bind(r.id), env.DB.prepare('DELETE FROM ihale_sonuc WHERE id = ?').bind(r.id)]);
        return json({ok: true});
      }
      if (yol === '/firma' && M === 'GET'){ // bir firmanın girdiği ihaleler ve teklifleri
        const ad = firmaAd(q.get('ad')); if (ad.length < 3) return hata('Firma adı kısa');
        const liste = (await env.DB.prepare(`SELECT t.sira, t.teklif, s.ym, s.sd, s.kazanan, s.sayi, s.zaman, i.id AS ihale, i.ad, i.il, i.idare FROM ihale_teklif t JOIN ihale_sonuc s ON s.id = t.sonuc AND s.gizli = 0 JOIN ihale i ON i.id = s.ihale WHERE t.firma = ? ORDER BY s.zaman DESC LIMIT 100`).bind(ad).all()).results;
        return json({ad, liste});
      }
      if (yol === '/ekap/dene' && M === 'POST'){ // EKAP erişim denemesi (yalnız yönetici)
        if (!env.YONETICI || req.headers.get('X-Yonetici') !== env.YONETICI) return hata('Yetki yok', 403);
        const b = await req.json().catch(() => ({}));
        const r = await fetch(EKAP + (b.yol || '/b_ihalearama/api/Ihale/GetListByParameters'), {method: 'POST', headers: EKAP_BASLIK, body: JSON.stringify(b.govde || {})});
        return new Response(JSON.stringify({durum: r.status, metin: (await r.text()).slice(0, b.uzun ? 12000 : 3000)}), {headers: {'Content-Type': 'application/json; charset=utf-8'}});
      }
      if (yol === '/ihale/yenile' && M === 'POST'){ // elle tetikleme (yalnız yönetici anahtarıyla)
        if (!env.YONETICI || req.headers.get('X-Yonetici') !== env.YONETICI) return hata('Yetki yok', 403);
        return json(await ihaleCek(env));
      }
      if (yol === '/asistan' && M === 'POST'){ // "Mühendise sor": elektrik ve inşaat mühendisi gibi sohbet; fotoğraf ve proje özeti okunur, uygulama araçları önerilir
        const ip = req.headers.get('CF-Connecting-IP') || 'yok';
        if (!await sinirla(env, 'asistan:' + ip, [60, 86400])) return hata('Bugünkü soru sınırına ulaştın; yarın tekrar dene', 429);
        if (!env.AI) return hata('Asistan şu an kullanılamıyor', 503);
        const gecmis = (Array.isArray(govde.mesajlar) ? govde.mesajlar : []).slice(-10).map(m => ({role: m.rol === 'asistan' ? 'assistant' : 'user', content: metin(m.metin, 2000)})).filter(m => m.content);
        if (!gecmis.length || gecmis[gecmis.length - 1].role !== 'user') return hata('Soru yok');
        if (!temiz(gecmis[gecmis.length - 1].content)) return hata('Uygunsuz kelime içeriyor; lütfen düzelt');
        if (await yzUygunsuz(env, gecmis[gecmis.length - 1].content)) return json({metin: 'Bu soruya yardımcı olamıyorum. Şantiye, elektrik, tesisat, hesap, keşif, hakediş ya da mevzuat ile ilgili bir soru sorabilirsin.'});
        const baglam = metin(govde.baglam, 6000);
        const gorsel = typeof govde.gorsel === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(govde.gorsel) && govde.gorsel.length < 2_000_000 ? govde.gorsel : null;
        // kullanıcıların beğendiği son cevaplardan birkaç örnek (üslup ve doğruluk için)
        let ornek = ''; try { const o = (await env.DB.prepare('SELECT soru, cevap FROM yz_geri WHERE puan > 0 ORDER BY zaman DESC LIMIT 3').all()).results || []; ornek = o.map(x => `S: ${x.soru.slice(0, 200)}\nC: ${x.cevap.slice(0, 500)}`).join('\n---\n'); } catch(e){}
        const sistem = `Sen SantiyeX uygulamasındaki "Mühendis"sin: Türkiye'de çalışan, sahada yıllarını geçirmiş bir elektrik ve inşaat mühendisi. Elektrik ustalarına, tesisatçılara, şantiye şeflerine, mühendislere ve müteahhitlere yardım ediyorsun; sohbet eder, soru sorar, öneride bulunursun.
Konuların: elektrik iç tesisatı, kablo kesiti, gerilim düşümü, topraklama, kaçak akım, pano, aydınlatma, zayıf akım, yangın algılama, mekanik tesisat, inşaat metrajı ve keşfi, Çevre ve Şehircilik Bakanlığı birim fiyatları ve pozları, hakediş, pursantaj, KDV ve tevkifat, puantaj, iş güvenliği, kamu ihaleleri (4734, sınır değer, aşırı düşük teklif), ilgili yönetmelikler (Elektrik İç Tesisleri Yönetmeliği, Topraklama Yönetmeliği, Binaların Yangından Korunması Hakkında Yönetmelik, TS HD 60364).
Fotoğraf gelirse (pano, tesisat, tutanak, çizim, arıza): gördüğünü kısaca anlat, hata ve tehlike varsa açıkça söyle, ne yapılması gerektiğini sırala.
Proje özeti gelirse (çizimden sayılan semboller, hat uzunlukları): sayıları yorumla, eksik ya da tutarsız görünenleri söyle, keşif için öneride bulun.
Uygulamanın araçları: projeden keşif ve fiyat çıkarma [[ARAC:kesif]], hazır keşif listesinden fiyat çıkarma [[ARAC:hazirkesif]], proje klasörünü inceleme ve eksik listesi [[ARAC:incele]], teklif hazırlama [[ARAC:teklif]], şantiye iş takibi ve hakediş [[ARAC:santiye]], bu cevabı PDF yapma [[ARAC:pdf]]. Etiketi yalnız kullanıcının o anki işine doğrudan yarayacaksa ekle (çoğu cevapta hiç etiket olmaz, en çok iki tane); cevabın en sonuna yaz, uygulama düğmeye çevirir.
Fotoğraflarda sigorta etiketleri: "C16" C eğrili 16 A otomatik sigorta, "B16" B eğrili; "3x2,5" üç damarlı 2,5 mm² kablo demektir.
Kurallar: Kısa, net ve uygulanabilir yaz; gerekirse adım adım ve formülle hesapla, sonucu birimiyle ver. Emin olmadığın sayıyı, poz numarasını ya da yönetmelik maddesini uydurma; "kontrol edilmeli" de. Can güvenliği gerektiren işlerde (gerilim altında çalışma, topraklama, yangın) ehil kişi ve ölçüm uyarısı ekle. Hukuki ve vergi konularında son kararın uzmana ait olduğunu belirt. Konu dışı isteklere kibarca konuya dön. Kullanıcının dilinde cevap ver (dil kodu: ${metin(govde.dil, 5) || 'tr'}).${ornek ? '\nKullanıcıların beğendiği örnek cevaplar:\n' + ornek : ''}`;
        if (baglam) gecmis[gecmis.length - 1].content = `[Eklenen proje özeti]\n${baglam}\n\n[Soru]\n${gecmis[gecmis.length - 1].content}`;
        const cevap = r => String((r && (r.response || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content))) || '').trim();
        try {
          let c = '';
          if (gorsel){
            const son = gecmis.pop();
            const mesaj = [{role: 'system', content: sistem}, ...gecmis.slice(-4), {role: 'user', content: [{type: 'text', text: son.content}, {type: 'image_url', image_url: {url: gorsel}}]}];
            for (const model of ['@cf/mistralai/mistral-small-3.1-24b-instruct', '@cf/google/gemma-3-12b-it']){
              try { c = cevap(await env.AI.run(model, {max_tokens: 1200, temperature: 0.3, messages: mesaj})); if (c) break; } catch(e){}
            }
            if (!c) return json({metin: 'Fotoğrafı şu an okuyamadım; biraz sonra tekrar dene ya da fotoğrafta ne olduğunu yaz.'});
          } else c = cevap(await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {max_tokens: 1400, temperature: 0.3, messages: [{role: 'system', content: sistem}, ...gecmis]}));
          return json({metin: c || 'Şu an cevap üretemedim; biraz sonra tekrar dene.'});
        } catch(e){ return hata('Asistan şu an cevap veremiyor; biraz sonra tekrar dene', 503); }
      }
      if (yol === '/asistan/geri' && M === 'POST'){ // 👍/👎: iyi cevaplar örnek olarak kullanılır (kişisel bilgi tutulmaz)
        const ip = req.headers.get('CF-Connecting-IP') || 'yok';
        if (!await sinirla(env, 'yzgeri:' + ip, [60, 86400])) return json({ok: true});
        const soru = metin(govde.soru, 600), cv = metin(govde.cevap, 2000), puan = +govde.puan > 0 ? 1 : -1;
        if (soru && cv && temiz(soru, cv)) await env.DB.prepare('INSERT INTO yz_geri (soru, cevap, puan, zaman) VALUES (?, ?, ?, ?)').bind(soru, cv, puan, simdi()).run();
        return json({ok: true});
      }
      if (yol === '/kesif-ogren' && M === 'POST'){ // kullanıcının elle seçtiği poz: aynı satır adına sonraki eşleştirmelerde öneri
        const ip = req.headers.get('CF-Connecting-IP') || 'yok';
        if (!await sinirla(env, 'kogren:' + ip, [300, 86400])) return json({ok: true});
        const an = sadeAd(govde.ad), pozlar = (Array.isArray(govde.pozlar) ? govde.pozlar : []).slice(0, 4).map(x => metin(x, 20)).filter(x => /^[\d.]{5,20}$/.test(x));
        if (an && pozlar.length) await env.DB.batch(pozlar.map(z => env.DB.prepare('INSERT INTO kesif_ogren (anahtar, poz, sayi, zaman) VALUES (?, ?, 1, ?) ON CONFLICT(anahtar, poz) DO UPDATE SET sayi = sayi + 1, zaman = excluded.zaman').bind(an, z, simdi())));
        return json({ok: true});
      }
      if (yol === '/kesif-oku' && M === 'POST'){ // hazır keşif listesi (PDF ya da yapıştırılan metin) → satırlar
        const ip = req.headers.get('CF-Connecting-IP') || 'yok';
        if (!await sinirla(env, 'kesifoku:' + ip, [40, 3600])) return hata('Çok sık istek; biraz sonra tekrar deneyin', 429);
        if (!env.AI) return json({satirlar: []});
        const yazi = metin(govde.metin, 9000); if (yazi.length < 10) return json({satirlar: []});
        const sema = {type: 'object', properties: {satirlar: {type: 'array', items: {type: 'object', properties: {ad: {type: 'string'}, miktar: {type: 'number'}, birim: {type: 'string'}, poz: {type: 'string'}}, required: ['ad', 'miktar', 'birim']}}}, required: ['satirlar']};
        try {
          const r = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {max_tokens: 3500, temperature: 0, response_format: {type: 'json_schema', json_schema: sema}, messages: [
            {role: 'system', content: 'Sana bir keşif, metraj ya da malzeme listesinden (PDF veya Excel metni) alınmış yazı veriliyor. Her kalemi çıkar: ad (malzeme ya da işin tanımı, kısaltmadan), miktar (sayı), birim (adet, m, m², kg, takım, set...), varsa poz numarası. Başlık, toplam, ara toplam, fiyat ve tutar satırlarını alma. Miktarı olmayan satırı alma. Uydurma.'},
            {role: 'user', content: yazi}]});
          let c = r && r.response; if (typeof c === 'string'){ const m = c.match(/\{[\s\S]*\}/); c = m ? JSON.parse(m[0]) : {}; }
          const L = (c && Array.isArray(c.satirlar) ? c.satirlar : []).map(x => ({ad: metin(x.ad, 160), miktar: +x.miktar || 0, birim: metin(x.birim, 12) || 'adet', poz: /^\d{2}\.\d{3}/.test(String(x.poz || '')) ? metin(x.poz, 20) : ''})).filter(x => x.ad && x.miktar > 0).slice(0, 300);
          return json({satirlar: L});
        } catch(e){ return json({satirlar: [], hata: String(e && e.message || e).slice(0, 120)}); }
      }
      if (yol === '/kesif-yz' && M === 'POST'){ // keşif satırlarını birim fiyat pozlarıyla mühendis gibi eşleştirir
        const ip = req.headers.get('CF-Connecting-IP') || 'yok';
        if (!await sinirla(env, 'kesifyz:' + ip, [60, 3600])) return hata('Çok sık istek; biraz sonra tekrar deneyin', 429);
        if (!env.AI) return json({satirlar: []});
        const satirlar = (Array.isArray(govde.satirlar) ? govde.satirlar : []).slice(0, 20).map(x => ({no: +x.no, ad: metin(x.ad, 80), katman: metin(x.katman, 80), miktar: +x.miktar || 0, birim: metin(x.birim, 10),
          adaylar: (Array.isArray(x.adaylar) ? x.adaylar : []).slice(0, 12).map(a => [metin(a[0], 20), metin(a[1], 100), metin(a[2], 10), +a[3] || 0])}));
        if (!satirlar.length) return json({satirlar: []});
        try { for (const x of satirlar){ const o = (await env.DB.prepare('SELECT poz, sayi FROM kesif_ogren WHERE anahtar = ? ORDER BY sayi DESC LIMIT 2').bind(sadeAd(x.ad)).all()).results || [];
          for (const z of o) { const a = x.adaylar.find(y => y[0] === z.poz); if (a && z.sayi >= 2 && !a[1].includes('(kullanıcılar seçti)')) a[1] += ' (kullanıcılar seçti)'; } } } catch(e){}
        const kural = `Sen Türkiye'de çalışan deneyimli bir elektrik keşif mühendisisin. Bir elektrik projesi çiziminden sayılan semboller (blok adı, katman adı, adet) ve ölçülen hat uzunlukları veriliyor. Her satır için Çevre ve Şehircilik Bakanlığı 2026 birim fiyat listesinden verilen ADAY pozlar arasından doğru olanları seç.
Kurallar:
- Yalnız o satırın aday listesindeki poz numaralarını kullan; uydurma.
- Sorti pozları (35.160) boru, iletken, buat ve kasayı kapsar; prizin ve anahtarın kendisi (35.185) ayrıca eklenir, armatür (35.170) ayrıca eklenir.
- Normal priz sembolü: normal priz sortisi + gömme topraklı priz. "Güvenlik hatlı priz sortisi" yalnız UPS/kesintisiz hat prizleri için. Etanj/ıslak hacim: etanj priz.
- Aydınlatma sembolü: aydınlatma sortisi + uygun armatür. Anahtar sembolü: yalnız anahtarın kendisi (sorti lambada sayılır).
- Kablo/hat katmanı uzunluğu: besleme/linye/kolon hattıysa (FEED, LINYE, KOLON, BESLEME, SUB-MAIN) uygun kablo pozu, çarpan 1.10-1.15 (fire, dikey çıkış). Sorti/devre hatlarıysa (CIRC, CIRCUIT, SORTI, priz/aydınlatma devre çizgileri) sorti fiyatına dahildir: malzemeDegil=true, gerekçe 'sorti fiyatına dahil'.
- Ok, yazı, açıklama, faz işareti (SPHASE gibi), ölçü, pafta, mobilya, mimari katmanlar malzeme değildir: malzemeDegil=true.
- Katman "hazır keşif" ise satır bir keşif listesindeki kalemin tanımıdır (çizim değil): tanıma en uygun tek pozu seç, çarpan 1, malzemeDegil yalnız açıkça kalem değilse.
- "(kullanıcılar seçti)" yazan aday, başka kullanıcıların bu satır için en çok seçtiği pozdur; uygunsa tercih et.
- Emin değilsen pozlar boş bırak ve gerekçede ne gerektiğini yaz.
- gerekce: en fazla 15 kelime, Türkçe.
Bağlam: ${metin(govde.baglam, 600) || 'yok'}`;
        const istek = satirlar.map(x => `${x.no}) ${x.ad} | katman: ${x.katman} | ${x.miktar} ${x.birim}\n` + (x.adaylar.length ? x.adaylar.map(a => `   - ${a[0]} ${a[1]} (${a[2]}, ${a[3]} TL)`).join('\n') : '   (aday yok)')).join('\n');
        const sema = {type: 'object', properties: {satirlar: {type: 'array', items: {type: 'object', properties: {no: {type: 'integer'}, malzemeDegil: {type: 'boolean'}, pozlar: {type: 'array', items: {type: 'object', properties: {poz: {type: 'string'}}, required: ['poz']}}, carpan: {type: 'number'}, gerekce: {type: 'string'}}, required: ['no', 'malzemeDegil', 'pozlar', 'gerekce']}}}, required: ['satirlar']};
        try {
          const r = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {max_tokens: 2500, temperature: 0.1, response_format: {type: 'json_schema', json_schema: sema},
            messages: [{role: 'system', content: kural}, {role: 'user', content: 'Proje: ' + metin(govde.baslik, 120) + '\n' + istek}]});
          let c = r && r.response; if (typeof c === 'string'){ const m = c.match(/\{[\s\S]*\}/); c = m ? JSON.parse(m[0]) : {}; }
          const gecerli = (c && Array.isArray(c.satirlar) ? c.satirlar : []).map(x => { const s2 = satirlar.find(y => y.no === +x.no); if (!s2) return null;
            const pozlar = (Array.isArray(x.pozlar) ? x.pozlar : []).map(z => String(z && z.poz || z)).filter(z => s2.adaylar.some(a => a[0] === z)).map(poz => ({poz}));
            return {no: s2.no, malzemeDegil: !!x.malzemeDegil, pozlar, carpan: Math.min(3, Math.max(0.1, +x.carpan || 1)), gerekce: metin(x.gerekce, 160)}; }).filter(Boolean);
          return json({satirlar: gecerli});
        } catch(e){ return json({satirlar: [], hata: String(e && e.message || e).slice(0, 120)}); }
      }
      if (yol === '/incele' && M === 'POST'){ // proje klasörü incelemesi: uygulamanın çıkardığı özetten öneri yazar
        const ip = req.headers.get('CF-Connecting-IP') || 'yok';
        if (!await sinirla(env, 'incele:' + ip, [30, 3600])) return hata('Çok sık istek; biraz sonra tekrar deneyin', 429);
        const ozetMetin = metin(govde.ozet, 7000), baslik = metin(govde.baslik, 200);
        if (!ozetMetin || !env.AI) return json({metin: ''});
        try {
          const r = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {max_tokens: 900, temperature: 0.3, messages: [
            {role: 'system', content: 'Sen Türkiye\'de çalışan deneyimli bir elektrik proje ve keşif mühendisisin. Sana bir elektrik projesi klasöründen otomatik çıkarılmış özet veriliyor. Yalnız Türkçe yaz, İngilizce kelime kullanma. Kısa ve maddeli yaz: 1) Projenin kısa tanımı (1-2 cümle), 2) Şartname ve teknik öne çıkanlar, 3) Teklif öncesi sorulması gereken eksik bilgiler, 4) Maliyet riskleri ve tasarruf önerileri, 5) İş sırası önerisi. Özette olmayan sayı uydurma; emin olmadığın yerde "kontrol edilmeli" de. En fazla 250 kelime.'},
            {role: 'user', content: 'Proje: ' + baslik + '\n' + ozetMetin}]});
          return json({metin: String((r && (r.response || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content))) || '').trim()});
        } catch(e){ return json({metin: ''}); }
      }
      if (yol === '/denetim/tara' && M === 'POST'){ // bekleyen şikâyetleri elle inceletme (yalnız yönetici)
        if (!env.YONETICI || req.headers.get('X-Yonetici') !== env.YONETICI) return hata('Yetki yok', 403);
        return json(await bekleyenleriIncele(env));
      }
      return hata('Bulunamadı', 404);
    } catch(e){
      return hata('Sunucu hatası: ' + (e && e.message || e), 500);
    }
  },
  async scheduled(olay, env, ctx){ ctx.waitUntil(bekleyenleriIncele(env)); if (new Date(olay.scheduledTime).getUTCHours() % 6 === 0) ctx.waitUntil(ihaleCek(env)); }
};

/* İhale dergisi kaynağı: Basın İlan Kurumu'nun resmî ilan sitesi ilan.gov.tr (herkese açık ilan arama).
   Yapım, inşaat, elektrik, tesisat ve bakım-onarım ihaleleri günde birkaç kez çekilir. */
const ANAHTAR = /elektri|tesisat|aydınlat|trafo|enerji|yapım|yapı|inşaat|onarım|bakım|mekanik|asansör|yangın|kamera|zayıf akım|güneş|altyapı|bina|kurulum|montaj|doğalgaz|ısıtma|klima|havalandırma|kanalizasyon|içme suyu|asfalt|beton/i;
const IGT = 'https://www.ilan.gov.tr';
const EKAP = 'https://ekapv2.kik.gov.tr';
const EKAP_BASLIK = {'Accept': 'application/json', 'Accept-Language': 'null', 'Content-Type': 'application/json', 'Origin': EKAP, 'Referer': EKAP + '/ekap/search', 'api-version': 'v1', 'User-Agent': 'Mozilla/5.0 (SantiyeX ihale dergisi)'};
async function ihaleCek(env){
  let eklenen = 0, okunan = 0, hataMesaji = null;
  const basliklar = {'accept': 'text/plain', 'content-type': 'application/json-patch+json', 'x-request-origin': 'IGT-UI', 'x-requested-with': 'XMLHttpRequest', 'origin': IGT, 'referer': IGT + '/ilan/tum-ilanlar', 'accept-language': 'tr-TR,tr;q=0.9', 'user-agent': 'Mozilla/5.0 (SantiyeX ihale dergisi)'};
  try {
    for (let sayfa = 0; sayfa < 20; sayfa++){
      const keys = {ats: [3]}; if (sayfa) keys.currentPage = [sayfa + 1];
      const r = await fetch(IGT + '/api/api/services/app/Ad/AdsByFilter', {method: 'POST', headers: basliklar, body: JSON.stringify({keys, skipCount: sayfa * 20, maxResultCount: 20})});
      if (!r.ok){ hataMesaji = 'ilan.gov.tr ' + r.status; break; }
      const L = ((await r.json()).result || {}).ads || [];
      okunan += L.length;
      const t = simdi(), adimlar = [];
      for (const x of L){
        const f = Object.fromEntries((x.adTypeFilters || []).map(z => [z.key, z.value])), tur = f['İhale Türü'] || '', ad = x.title || '';
        if (/kiraya|satış|satis|kiralama/i.test(tur) || (!/yapım|yapim|hizmet/i.test(tur) && !ANAHTAR.test(ad + ' ' + (x.slugifyTitle || '')))) continue;
        adimlar.push(env.DB.prepare('INSERT OR IGNORE INTO ihale (id, ikn, ad, idare, il, tur, usul, durum, tarih, kaynak, url, eklendi) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind('igt-' + x.id, x.adNo || '', ad.slice(0, 400), (x.advertiserName || '').slice(0, 200), [x.addressCityName, x.addressCountyName].filter(Boolean).join(' / '), tur, f['İhale Usulü'] || '', '', f['İhale ve Teklif Açma Tarihi'] || f['İhale Tarihi'] || '', x.adSourceName || 'ilan.gov.tr', IGT + (x.urlStr || ''), t));
      }
      if (adimlar.length){ const sonuc = await env.DB.batch(adimlar); eklenen += sonuc.reduce((a, b) => a + (b.meta.changes || 0), 0); }
      if (!L.length) break;
    }
    await env.DB.prepare('DELETE FROM ihale WHERE eklendi < ? AND id NOT IN (SELECT ihale FROM ihale_sonuc)').bind(simdi() - 90 * 864e5).run();
  } catch(e){ hataMesaji = String(e && e.message || e); }
  return {okunan, eklenen, hata: hataMesaji};
}
