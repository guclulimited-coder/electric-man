// Isolated synthetic fixtures. No accounts, consent, real files or remote requests.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve, extname, sep} from 'node:path';
import * as pw from 'playwright';
const root = fileURLToPath(new URL('../www/', import.meta.url));
const server = createServer(async (q, r) => {
  if (q.url === '/fixture') { r.setHeader('content-type', 'text/html'); return r.end('<!doctype html><html><body><main></main></body></html>'); }
  try {
    const p = resolve(root, '.' + decodeURIComponent(q.url.split('?')[0]));
    if (!p.startsWith(resolve(root) + sep)) throw Error();
    r.setHeader('content-type', extname(p) === '.mjs' ? 'text/javascript' : 'application/octet-stream'); r.end(await readFile(p));
  } catch {r.statusCode = 404; r.end();}
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await pw[process.argv[2] || 'chromium'].launch();
  const context = await browser.newContext();
  await context.route(u => !u.href.startsWith(url + '/'), r => r.abort());
  await context.routeWebSocket('**/*', s => s.close());
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url + '/fixture');
  const assistant = await page.evaluate(async () => {
    const {kur} = await import('/asistan.mjs');
    const ekran = document.querySelector('main'), data = new Map(), notices = [];
    let complete;
    window.fetch = () => new Promise(r => complete = r);
    const app = kur({ekran, toast: m => notices.push(m), kacis: s => String(s), depo: {al: (k, d) => data.get(k) ?? d, koy: (k, v) => data.set(k, v)}, Paket: {}, kilit(){}, geri(){}, yazdir(){}});
    app.ac(); ekran.querySelector('#aS').value = 'Sentetik sınama sorusu';
    const request = ekran.querySelector('#aG').onclick();
    ekran.innerHTML = '<h2 id="other">Hesaplar</h2>';
    complete({ok: true, json: async () => ({metin: 'Sentetik yanıt'})}); await request;
    return {other: !!ekran.querySelector('#other'), saved: data.get('asistanGecmis')?.at(-1)?.metin};
  });
  assert.deepEqual(assistant, {other: true, saved: 'Sentetik yanıt'});
  console.log('PASS assistant delayed answer preserves current screen and stores answer');
  await page.goto(url + '/fixture');
  const bodyTimeout = await page.evaluate(async () => {
    const {kur} = await import('/asistan.mjs');
    const ekran = document.querySelector('main'), data = new Map(), notices = [];
    const timer = window.setTimeout;
    window.setTimeout = (f, ms, ...a) => timer(f, ms === 90000 ? 30 : ms, ...a);
    window.fetch = async (_, {signal}) => ({ok: true, json: () => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))});
    const app = kur({ekran, toast: m => notices.push(m), kacis: s => String(s), depo: {al: (k, d) => data.get(k) ?? d, koy: (k, v) => data.set(k, v)}, Paket: {}, kilit(){}, geri(){}, yazdir(){}});
    app.ac(); ekran.querySelector('#aS').value = 'Geciken gövde';
    await ekran.querySelector('#aG').onclick();
    return {enabled: !ekran.querySelector('#aG').disabled, question: ekran.querySelector('#aS').value, notices: notices.length};
  });
  assert.equal(bodyTimeout.enabled, true); assert.equal(bodyTimeout.question, 'Geciken gövde'); assert.equal(bodyTimeout.notices, 1);
  console.log('PASS assistant timeout covers response body and restores question');
  await page.goto(url + '/fixture');
  const scan = await page.evaluate(async () => {
    const {kur} = await import('/taramaui.mjs');
    const ekran = document.querySelector('main');
    const getAll = IDBObjectStore.prototype.getAll;
    IDBObjectStore.prototype.getAll = function(...args){
      const r = getAll.apply(this, args);
      if (this.name === 'arsiv') ekran.innerHTML = '<h2 id="other">Hesaplar</h2>';
      return r;
    };
    const app = kur({ekran, toast(){}, perde(){}, kacis: s => s, depo: {al: (_, d) => d, koy(){}}, Reklam: {islem(){}}});
    await app.ekranAc(); return !!ekran.querySelector('#other');
  });
  assert.equal(scan, true); console.log('PASS scan IndexedDB completion after navigation does not throw');
  assert.deepEqual(errors, []);
} finally { await browser?.close(); await new Promise(r => server.close(r)); }
