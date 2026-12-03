// SantiyeX — RAR ve ZIP arşivlerini telefonda açar (29 Kasım 2026). İnternet gerekmez.
// RAR: node-unrar-js (WASM, MIT), ZIP: fflate (MIT). Yalnız proje dosyaları çıkarılır.
export const TURLER = /\.(dwg|dxf|pdf)$/i;
export const arsivMi = async f => {
  if (/\.(rar|zip)$/i.test(f.name)) return true;
  const b = new Uint8Array(await f.slice(0, 4).arrayBuffer());
  return (b[0] === 0x52 && b[1] === 0x61 && b[2] === 0x72 && b[3] === 0x21) || (b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4);
};
const kisaAd = yol => yol.split(/[\\/]/).pop();
// ZIP adları: UTF-8 işareti olmadan yazılmış UTF-8 ya da Windows Türkçe (CP857) olabilir
const CP857 = 'ÇüéâäàåçêëèïîıÄÅÉæÆôöòûùİÖÜø£ØŞşáíóúñÑĞğ';
function adDuzelt(a){
  if (!/[\u0080-\u00ff]/.test(a)) return a;
  const b = Uint8Array.from(a, c => c.charCodeAt(0) & 255);
  try { return new TextDecoder('utf-8', {fatal: true}).decode(b); } catch(e){}
  return [...b].map(x => x >= 0x80 && x < 0x80 + CP857.length ? CP857[x - 0x80] : String.fromCharCode(x)).join('');
}

/** Arşivi açar; her proje dosyası için `her({ad, yol, veri})` çağrılır. Dönüş: {bulunan, atlanan}
 *  TUR verilirse yalnız o kalıba uyan dosyalar çıkarılır (ihale çalışması bütün dosyaları ister). */
export async function ac(f, her, durum = () => {}, TUR = TURLER){
  const veri = new Uint8Array(await f.arrayBuffer());
  const rar = veri[0] === 0x52 && veri[1] === 0x61 && veri[2] === 0x72 && veri[3] === 0x21;
  let bulunan = 0, atlanan = 0;
  if (rar){
    durum('RAR açılıyor…');
    const {createExtractorFromData} = await import('./vendor/unrar/index.js');
    const wasmBinary = await (await fetch('vendor/unrar/unrar.wasm')).arrayBuffer();
    const x = await createExtractorFromData({wasmBinary, data: veri.buffer});
    const liste = [...x.getFileList().fileHeaders].filter(h => !h.flags.directory);
    const istenen = liste.filter(h => TUR.test(h.name));
    atlanan = liste.length - istenen.length;
    const ac = x.extract({files: h => TUR.test(h.name)});
    for (const dosya of ac.files){
      if (!dosya.extraction) continue;
      bulunan++; durum(`Çıkarılıyor ${bulunan}/${istenen.length}: ${kisaAd(dosya.fileHeader.name)}`);
      await her({ad: kisaAd(dosya.fileHeader.name), yol: dosya.fileHeader.name, veri: dosya.extraction, sira: bulunan, toplam: istenen.length});
    }
  } else {
    durum('ZIP açılıyor…');
    const {unzipSync} = await import('./vendor/fflate.js');
    let toplam = 0;
    const cikan = unzipSync(veri, {filter: g => { toplam++; return TUR.test(g.name); }});
    const adlar = Object.keys(cikan).filter(a => !a.endsWith('/'));
    atlanan = Math.max(0, toplam - adlar.length);
    for (const yol of adlar){
      bulunan++; durum(`Çıkarılıyor ${bulunan}/${adlar.length}: ${kisaAd(yol)}`);
      // ZIP içindeki Türkçe adlar bazen eski kod sayfasıyla yazılır; okunamazsa olduğu gibi kalır
      await her({ad: adDuzelt(kisaAd(yol)), yol, veri: cikan[yol], sira: bulunan, toplam: adlar.length});
    }
  }
  return {bulunan, atlanan};
}
