
export function birebirKod(a, b){
  if (!/^[0-9a-f]{16}$/.test(a) || !/^[0-9a-f]{16}$/.test(b) || a === b) throw new Error('Kişi geçersiz');
  return 'DM-' + [a,b].sort().join('-').toUpperCase();
}
export function birebirKisiler(kod){
  const m = /^DM-([0-9A-F]{16})-([0-9A-F]{16})$/.exec(kod);
  return m && m[1] !== m[2] ? m.slice(1).map(x=>x.toLowerCase()) : null;
}
export async function arkadasMi(db, a, b){
  [a,b] = [a,b].sort();
  return !!await db.prepare("SELECT 1 FROM arkadas WHERE a = ? AND b = ? AND durum = 'kabul' AND NOT EXISTS (SELECT 1 FROM engel WHERE (kid = ? AND hedef = ?) OR (kid = ? AND hedef = ?))").bind(a,b,a,b,b,a).first();
}
export async function ozelGiris(req, env){
  const url = new URL(req.url), kod = url.pathname.split('/').pop().toUpperCase();
  const kisiler = birebirKisiler(kod);
  if (!kisiler) return null;
  const bilet = url.searchParams.get('bilet') || '';
  if (!/^[0-9a-f]{48}$/.test(bilet)) return null;
  const v = await env.DB.prepare('SELECT kid FROM telsiz_bilet WHERE bilet = ? AND kanal = ? AND bitis > ?').bind(bilet,kod,Date.now()).first();
  if (!v || !kisiler.includes(v.kid) || !await arkadasMi(env.DB,...kisiler)) return null;
  const kisi = await env.DB.prepare('SELECT id, ad FROM kullanici WHERE id = ? AND yasakli = 0').bind(v.kid).first();
  if (!kisi) return null;
  url.searchParams.delete('bilet');
  url.searchParams.set('kim',kisi.id); url.searchParams.set('ad',kisi.ad);
  url.searchParams.set('birebir','1'); url.searchParams.set('kanal','Birebir konuşma'); url.searchParams.set('kayit','0'); url.searchParams.set('sifreli','0');
  return new Request(url,req);
}
export async function telsizArkadasYolu({yol,M,k,govde,env,json,hata,rastgele}){
  if (!yol.startsWith('/arkadas/telsiz/')) return null;
  if (!k) return hata('Mevcut hesabınla giriş yapmalısın',401);
  const db=env.DB, now=Date.now();
  if (yol === '/arkadas/telsiz/nabiz' && M === 'POST'){
    await db.prepare('INSERT INTO telsiz_nabiz (kid, son) VALUES (?, ?) ON CONFLICT(kid) DO UPDATE SET son = excluded.son').bind(k.id,now).run();
    return json({ok:true});
  }
  if (yol === '/arkadas/telsiz/birebir' && M === 'POST'){
    const h=String(govde.hedef||''); let kanal;
    try { kanal=birebirKod(k.id,h); } catch { return hata('Kişi geçersiz'); }
    if (!await arkadasMi(db,k.id,h)) return hata('Yalnız arkadaşlarınla konuşabilirsin',403);
    const bilet=rastgele(24);
    await db.prepare('DELETE FROM telsiz_bilet WHERE bitis < ?').bind(now).run();
    await db.prepare('INSERT INTO telsiz_bilet (bilet, kid, kanal, bitis) VALUES (?, ?, ?, ?)').bind(bilet,k.id,kanal,now+120000).run();
    // Bağlantı yenilemede tekrar davet gönderilmez; son 30 saniyede aynı çağrı birleştirilir.
    if (govde.davet !== false){
      const eski=await db.prepare("SELECT 1 FROM arkadas_mesaj WHERE alici = ? AND gonderen = ? AND tur = 'telsiz' AND zaman > ? AND json_extract(veri, '$.kanal') = ?").bind(h,k.id,now-30000,kanal).first();
      if (!eski) await db.prepare('INSERT INTO arkadas_mesaj (alici, gonderen, tur, veri, zaman) VALUES (?, ?, ?, ?, ?)').bind(h,k.id,'telsiz',JSON.stringify({kanal,kanalAd:k.ad,birebir:k.id,sifreli:false}),now).run();
    }
    return json({kanal,bilet});
  }
  if (yol === '/arkadas/telsiz/uyeler' && (M === 'POST' || M === 'GET')){
    const kanal=String(govde.kanal||'').toUpperCase();
    if (!/^[A-Z0-9-]{6,40}$/.test(kanal) || kanal.startsWith('DM-')) return hata('Kanal geçersiz');
    if (M === 'POST') await db.prepare('INSERT INTO telsiz_uye (kanal, kid, katilma) VALUES (?, ?, ?) ON CONFLICT(kanal,kid) DO NOTHING').bind(kanal,k.id,now).run();
    const {results}=await db.prepare('SELECT u.id, u.ad, n.son AS telsizSon FROM telsiz_uye t JOIN kullanici u ON u.id = t.kid LEFT JOIN telsiz_nabiz n ON n.kid = u.id WHERE t.kanal = ? AND u.yasakli = 0 ORDER BY u.ad LIMIT 200').bind(kanal).all();
    return json({uyeler:results});
  }
  return hata('Yol bulunamadı',404);
}
