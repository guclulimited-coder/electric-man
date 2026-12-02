// Destek sayacı: koşul ve artış tek SQLite/D1 yazma işlemidir.
// Aynı anda gelen istekler eski sayıyı okuyup sınırı aşamaz; pencere yenilemesi
// de aynı sorgudadır. Diğer uçların mevcut sayacı bu modülü kullanmaz.
// https://developers.cloudflare.com/d1/best-practices/query-d1/#conditional-atomic-updates
const SQL = `INSERT INTO sayac (anahtar, deger, bitis) VALUES (?1, 1, ?2)
ON CONFLICT(anahtar) DO UPDATE SET
  deger = CASE WHEN sayac.bitis <= ?3 THEN 1 ELSE sayac.deger + 1 END,
  bitis = CASE WHEN sayac.bitis <= ?3 THEN excluded.bitis ELSE sayac.bitis END
WHERE sayac.bitis <= ?3 OR sayac.deger < ?4
RETURNING deger`;

export async function destekSinirla(env, anahtar, [en, sure], {simdiImpl = Date.now} = {}) {
  const simdi = simdiImpl(), bitis = simdi + sure * 1000;
  if (typeof anahtar !== 'string' || !/^destek(?:ip|cihaz):.+$/.test(anahtar) || anahtar.length > 128 ||
      !Number.isSafeInteger(en) || en < 1 || !Number.isSafeInteger(sure) || sure < 1 ||
      !Number.isSafeInteger(simdi) || simdi < 0 || !Number.isSafeInteger(bitis)) {
    throw new Error('Destek hız sınırı yapılandırması geçersiz');
  }
  const sonuc = await env.DB.prepare(SQL).bind(anahtar, bitis, simdi, en).first();
  if (sonuc === null) return false;
  if (!sonuc || !Number.isSafeInteger(sonuc.deger) || sonuc.deger < 1 || sonuc.deger > en) {
    throw new Error('Destek hız sınırı sonucu doğrulanamadı');
  }
  return true;
}
