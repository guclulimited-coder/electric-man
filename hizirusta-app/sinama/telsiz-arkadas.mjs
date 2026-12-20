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
    r.setHeader('content-type', ['.mjs','.js'].includes(extname(p)) ? 'text/javascript' : 'application/octet-stream'); r.end(await readFile(p));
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

  await page.evaluate(async()=>{
    const data=new Map([['sxHesap',{id:'1111111111111111',anahtar:'synthetic-only'}],['telsizOnay',true],['telsizKanallar',[{kod:'SX-ESKIKI',ad:'Eski ekip',kayit:false}]]]);
    window.calls=[]; window.native=[];window.notices=[];window.beats=[];
    window.setInterval=(f,ms)=>{window.beats.push({f,ms});return 1;};
    window.fetch=async(u,opt={})=>{
      window.calls.push({path:new URL(u).pathname,body:opt.body?JSON.parse(opt.body):null});
      const p=new URL(u).pathname;
      const v=p==='/arkadas'?{kod:'SX-ABCDEF',arkadaslar:[{id:'2222222222222222',ad:'Sentetik arkadaş',telsizSon:Date.now()}],mesajlar:[{id:1,birebir:'2222222222222222',ad:'Sentetik arkadaş',kanal:'DM-1111111111111111-2222222222222222'}]}:
        p==='/arkadas/telsiz/birebir'?{kanal:'DM-1111111111111111-2222222222222222',bilet:'fixture'}:{ok:true,uyeler:[]};
      return {ok:true,status:200,json:async()=>v};
    };
    window.EMNative={call:async o=>{window.native.push(o);return {ok:true};}};
    window.WebSocket=class {
      constructor(url){this.url=url;this.readyState=0;window.sock=this;setTimeout(()=>{this.readyState=1;this.onopen?.();this.onmessage?.({data:JSON.stringify({t:'hos',ben:'1111111111111111',meta:{ad:'Birebir konuşma',kayit:false}})});},10);}
      send(s){if(typeof s==='string'&&JSON.parse(s).t==='bas')setTimeout(()=>this.onmessage?.({data:JSON.stringify({t:'izin',ok:true})}),0);}
      close(){this.readyState=3;}
    };
    const {kur}=await import('/telsiz.mjs');
    const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
    window.app=kur({ekran:document.querySelector('main'),toast:s=>window.notices.push(s),kacis:escape,depo:{al:(k,d)=>data.get(k)??d,koy:(k,v)=>data.set(k,v)},perde:(html,fn)=>{const p=document.createElement('aside');p.innerHTML=html;document.body.append(p);fn(p,()=>p.remove());},Paket:{},geri:()=>{document.querySelector('main').innerHTML='<div id="elsewhere">Başka ekran</div>';},wp(){},cagir(){}});
    window.app.ac();window.fixtureData=data;
  });
  await page.waitForSelector('#tArk [data-ark]');
  assert.equal(await page.locator('#tArkTab').textContent(),'Arkadaşlarım');
  await page.locator('#aEkle').click();
  await page.waitForSelector('#dQr svg');
  assert.match(await page.locator('#dUrl').inputValue(),/davet.html#tur=arkadas/);
  await page.evaluate(()=>document.querySelector('aside').remove());
  await page.locator('[data-ark]').click();
  await page.waitForFunction(()=>!document.querySelector('#tB').disabled);
  const b=await page.locator('#tB').boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
  await page.waitForFunction(()=>window.native.some(o=>o.action==='telsizMikrofon'&&o.ac));
  await page.evaluate(()=>{window.ptt=document.querySelector('#tB');window.sock.onmessage({data:JSON.stringify({t:'uyeler',liste:[]})});});
  assert.equal(await page.evaluate(()=>window.ptt===document.querySelector('#tB')),true);
  await page.mouse.move(5,5);
  assert.equal(await page.evaluate(()=>window.native.filter(o=>o.action==='telsizMikrofon').at(-1).ac),true);
  await page.mouse.up();
  await page.waitForFunction(()=>window.native.filter(o=>o.action==='telsizMikrofon').at(-1)?.ac===false);
  assert.match(await page.evaluate(()=>window.sock.url),/DM-1111111111111111-2222222222222222/);
  assert.equal(await page.evaluate(()=>window.calls.some(o=>o.path==='/hesap')),false);
  assert.equal(await page.evaluate(()=>window.fixtureData.get('telsizKanallar')[0].kod),'SX-ESKIKI');
  console.log('PASS friend selection, invitation QR, private channel, pointer capture, release and legacy data');
  await page.evaluate(()=>{window.EMNative.call=async o=>{window.native.push(o);return o.action==='telsizMikrofon'&&o.ac?{ok:false,hata:'Mikrofon izni reddedildi'}:{ok:true};};});
  const mic=await page.locator('#tB').boundingBox();
  await page.mouse.move(mic.x+mic.width/2,mic.y+mic.height/2);await page.mouse.down();
  await page.waitForFunction(()=>window.notices.includes('Mikrofon izni reddedildi'));
  await page.mouse.up();
  assert.match(await page.locator('#tB').textContent(),/BAS KONUŞ/);
  console.log('PASS microphone rejection shows clear message and releases PTT');
  const beats=await page.evaluate(async()=>{
    const fn=window.beats.find(x=>x.ms===30000).f;
    const before=window.calls.filter(x=>x.path.endsWith('/nabiz')).length;
    fn();await new Promise(r=>setTimeout(r,30));
    const after=window.calls.filter(x=>x.path.endsWith('/nabiz')).length;
    document.querySelector('main').innerHTML='<div id="anaArkadas"></div>';window.app.anaKutu(document.querySelector('#anaArkadas'));
    fn();await new Promise(r=>setTimeout(r,30));
    return {before,after,last:window.calls.filter(x=>x.path.endsWith('/nabiz')).length};
  });
  assert.equal(beats.after,beats.before+1);assert.equal(beats.last,beats.after);
  assert.match(await page.locator('#anaArkadas').textContent(),/Sentetik arkadaş/);
  console.log('PASS 30s heartbeat only on radio screen and home friend shortcut');
  assert.deepEqual(errors,[]);

} finally { await browser?.close(); await new Promise(r => server.close(r)); }
