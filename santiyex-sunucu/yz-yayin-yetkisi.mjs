// Acil yayın istisnası tek yerde hesaplanır; iş akışı bu çıktıyı kullanır.
// Bir hata veya farklı aktör, normal doğruluk eşiklerini gevşetmez.
import {appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const ACIL_YAYIN_SAHIBI = 'guclulimited-coder';

export function yayinPolitikasi({olay, ref, yzAtla, aktor, tetikleyen}) {
  const main = ref === 'refs/heads/main';
  const elle = olay === 'workflow_dispatch';
  const yayinOlayi = olay === 'push' || elle;
  const acilIstek = yzAtla === true;
  const acilGecis = main && elle && acilIstek &&
    aktor === ACIL_YAYIN_SAHIBI && tetikleyen === ACIL_YAYIN_SAHIBI;
  const hata = acilIstek && !acilGecis
    ? 'Acil geçiş yalnız main üzerinde, depo sahibinin başlattığı ve yine kendisinin tetiklediği elle çalıştırmada kullanılabilir.'
    : '';
  return {yayinIzinli: main && yayinOlayi && !hata, acilGecis, hata};
}

export function yayinYetkisiniYaz(env = process.env) {
  let yzAtla;
  try { yzAtla = JSON.parse(env.YZ_ATLA_JSON || 'false'); }
  catch { throw new Error('yz_atla girdisi geçerli JSON değil'); }
  const karar = yayinPolitikasi({olay: env.GITHUB_EVENT_NAME, ref: env.GITHUB_REF, yzAtla,
    aktor: env.GITHUB_ACTOR, tetikleyen: env.GITHUB_TRIGGERING_ACTOR});
  if (!env.GITHUB_OUTPUT || !env.GITHUB_STEP_SUMMARY) throw new Error('GitHub çıktı ve özet dosyaları gerekli');
  appendFileSync(env.GITHUB_OUTPUT, `yayin_izinli=${karar.yayinIzinli}\nacil_gecis=${karar.acilGecis}\n`);
  const durum = karar.hata ? 'REDDEDİLDİ' : karar.acilGecis ? 'ACİL İSTİSNA' : karar.yayinIzinli ? 'NORMAL DOĞRULUK KAPISI' : 'YAYIN YOK';
  const aciklama = karar.hata || (karar.acilGecis
    ? 'Depo sahibi yz_atla seçeneğini elle açtı. Önizleme, canlı model doğruluk testi ve bu testin yayın raporu atlanacak. Çevrimdışı doğruluk altyapısı testleri ve sunucu sınamaları yine zorunlu.'
    : karar.yayinIzinli ? 'Önizleme, doğruluk testi ve aynı commit için başarılı rapor zorunlu.' : 'Bu olay veya dal canlı yayın yapamaz.');
  appendFileSync(env.GITHUB_STEP_SUMMARY, [
    '## ŞantiyeX yayın yetkisi', '', `**${durum}**`, '', aciklama, '',
    `- İlk aktör: ${env.GITHUB_ACTOR || '(yok)'}`,
    `- Bu çalıştırmanın aktörü: ${env.GITHUB_TRIGGERING_ACTOR || '(yok)'}`,
    `- Olay / dal: ${env.GITHUB_EVENT_NAME || '(yok)'} / ${env.GITHUB_REF || '(yok)'}`,
    `- Commit: ${env.GITHUB_SHA || '(yok)'}`,
    `- Çalışma / deneme: ${env.GITHUB_RUN_ID || '(yok)'} / ${env.GITHUB_RUN_ATTEMPT || '(yok)'}`, '',
  ].join('\n'));
  console.log(`${durum}: ${aciklama}`);
  return karar.hata ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.exitCode = yayinYetkisiniYaz(); }
  catch (e) { console.error('Yayın yetkisi doğrulanamadı: ' + e.message); process.exitCode = 1; }
}
