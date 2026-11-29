// SantiyeX DWG çevirici kutusu (Cloudflare Containers). LibreDWG'in yerli dwg2dxf programıyla çevirir:
// WebAssembly sürümünden çok daha hızlıdır ve büyük (40 MB'a kadar) dosyalarda bellek sınırına takılmaz.
import http from 'node:http';
import {execFile} from 'node:child_process';
import {mkdtemp, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {dxfOku} from './dxf.mjs';
import {paketle, DWG_IMZA} from './cikti.mjs';

const calistir = (dosya, args, ms) => new Promise((ok, no) => execFile(dosya, args, {timeout: ms, maxBuffer: 1 << 20}, (e, so, se) => e && !e.code ? no(e) : ok({kod: e ? e.code : 0, se: String(se).slice(0, 400)})));
const yanit = (res, durum, veri) => { const g = Buffer.from(JSON.stringify(veri)); res.writeHead(durum, {'Content-Type': 'application/json; charset=utf-8', 'Content-Length': g.length}); res.end(g); };

http.createServer(async (req, res) => {
  if (req.method === 'GET') return yanit(res, 200, {ok: true});
  if (req.method !== 'POST') return yanit(res, 404, {hata: 'YOL'});
  const parca = []; let boy = 0;
  for await (const p of req){ boy += p.length; if (boy > 41 * 1024 * 1024) return yanit(res, 413, {hata: 'BOYUT'}); parca.push(p); }
  const veri = Buffer.concat(parca), imza = veri.subarray(0, 6).toString('latin1');
  if (!DWG_IMZA.test(imza)) return yanit(res, 415, {hata: 'DWG_DEGIL', imza});
  const t0 = Date.now(), klasor = await mkdtemp(join(tmpdir(), 'dwg-'));
  try {
    await writeFile(join(klasor, 'g.dwg'), veri);
    const r = await calistir('/usr/local/bin/dwg2dxf', ['-y', '-o', join(klasor, 'c.dxf'), join(klasor, 'g.dwg')], 240000);
    let dxf; try { dxf = await readFile(join(klasor, 'c.dxf'), 'utf8'); } catch(e){ return yanit(res, 422, {hata: 'CEVRILEMEDI', kod: r.kod, gunluk: r.se}); }
    const d = dxfOku(dxf); dxf = null;
    yanit(res, 200, paketle(d, imza, t0, 'yerli'));
  } catch(e){ yanit(res, 500, {hata: 'SUNUCU', ileti: String(e && e.message || e).slice(0, 200)}); }
  finally { rm(klasor, {recursive: true, force: true}).catch(() => {}); }
}).listen(8080);
