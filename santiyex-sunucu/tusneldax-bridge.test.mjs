import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {santiyeTopic,sharedSantiyeKnowledge,santiyeAnswer} from './tusneldax-bridge.mjs';
const hooks=registerHooks({resolve(s,c,next){return s==='cloudflare:workers'?{url:'data:text/javascript,export class DurableObject {}',shortCircuit:true}:next(s,c)}});
const {default:worker}=await import('./worker.mjs');hooks.deregister();
const env={TUSNELDAX_SANTIYEX_TOKEN:'x'.repeat(64)};
const question=(metin)=>({mesajlar:[{rol:'kullanici',metin}]});
const data={app:'santiyex',topic:'earthing',title:'Topraklama',answer:'Genel elektriksel bağlantı kavramı.',notice:'Saha talimatı değildir.',records:[],generated:false};
const response=()=>new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
test('fixed Turkish definitions only; private project context and attachments never match',()=>{
 assert.equal(santiyeTopic(question('Topraklama nedir?')),'earthing');
 assert.equal(santiyeTopic(question('METRAJ ne demek?')),'quantity-survey');
 for(const body of [question('Topraklama nasıl yapılır?'),question('Topraklama nedir? 6B18 400 V'),{...question('Topraklama nedir?'),baglam:'proje'}, {...question('Topraklama nedir?'),gorsel:'test'}, {mesajlar:[...question('Topraklama nedir?').mesajlar,{rol:'asistan',metin:'önceki yanıt'}]}])assert.equal(santiyeTopic(body),null);
});
test('needs server credential and verified user',()=>{
 assert.equal(sharedSantiyeKnowledge(env,false),null);
 assert.equal(sharedSantiyeKnowledge({},true),null);
});
test('fixed HTTPS endpoint, body only topic, no user data',async()=>{
 let calls=0;const c=sharedSantiyeKnowledge(env,true,async(url,o)=>{calls++;assert.equal(url,'https://tusneldax-ai-learning.netlify.app/integration/v1/santiyex/query');assert.deepEqual(JSON.parse(o.body),{topic:'earthing'});assert.equal(o.redirect,'error');return response();});
 let r=await santiyeAnswer(c,'earthing');assert.equal(r.status,200);assert.equal(r.body.model,'Tusneldax AI');assert.match(r.body.metin,/Saha talimatı değildir/);await santiyeAnswer(c,'earthing');assert.equal(calls,1);
});
test('quota and outage fail closed, no paid fallback',async()=>{
 for(const [status,fetcher] of [[429,async()=>new Response('',{status:429})],[503,async()=>{throw Error('secret')}]] ){
  const c=sharedSantiyeKnowledge(env,true,fetcher);const r=await santiyeAnswer(c,'earthing');assert.equal(r.status,status);assert.match(r.body.hata,/otomatik geçilmedi/);assert.doesNotMatch(r.body.hata,/secret/);
 }
});
test('authenticated worker route uses common motor even if existing AI is unavailable', async()=>{
 const old=globalThis.fetch;let n=0;
 try{
 globalThis.fetch=async(url,o)=>{n++;assert.equal(url,'https://tusneldax-ai-learning.netlify.app/integration/v1/santiyex/query');assert.deepEqual(JSON.parse(o.body),{topic:'earthing'});return response()};
 const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('fake-test-key')))].map(x=>x.toString(16).padStart(2,'0')).join('');
 const DB={prepare(sql){return {bind(){return this},async first(){return sql.includes('FROM kullanici')?{id:'fixture',anahtar:hash,son:Date.now()}:null},async run(){return {}},async all(){return {results:[]}}}}};
 const req=new Request('https://fixture.invalid/asistan',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer fixture.fake-test-key'},body:JSON.stringify(question('Topraklama nedir?'))});
 const r=await worker.fetch(req,{...env,DB,AI:{run(){throw Error('paid model must not be called')}}});assert.equal(r.status,200);assert.equal((await r.json()).model,'Tusneldax AI');assert.equal(n,1);
 }finally{globalThis.fetch=old;}
});
test('native client attaches existing account only for fresh, exact public concept',async()=>{
 const {ortakBilgiBasliklari}=await import('../hizirusta-app/www/asistan.mjs');
 const account={anahtar:'a'.repeat(16)+'.'+'b'.repeat(48)};
 const G=question('Topraklama nedir?').mesajlar;
 assert.deepEqual(ortakBilgiBasliklari('Topraklama nedir?',G,null,null,account),{Authorization:'Bearer '+account.anahtar});
 for(const [q,g,img,ctx,a] of [['Topraklama nedir?',G,'image',null,account],['Topraklama nedir?',G,null,'proje',account],['Topraklama nedir? Konya 601',G,null,null,account],['Topraklama nedir?',G,null,null,null],['Topraklama nedir?',[...G,...G],null,null,account]])assert.deepEqual(ortakBilgiBasliklari(q,g,img,ctx,a),{});
});
