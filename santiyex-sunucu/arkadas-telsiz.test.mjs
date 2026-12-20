
import test from 'node:test';
import assert from 'node:assert/strict';
import {birebirKod,birebirKisiler,ozelGiris,telsizArkadasYolu} from './arkadas-telsiz.mjs';
const a='1111111111111111',b='2222222222222222';
const json=v=>v,hata=(hata,status=400)=>({hata,status});
function dbFor(resolve){const writes=[];return {writes,prepare(sql){let args;return {bind(...v){args=v;return this;},first:async()=>resolve(sql,args),all:async()=>({results:resolve(sql,args)||[]}),run:async()=>{writes.push({sql,args});return {};}};}};}
test('birebir kanal sırası iki tarafta aynı; kendisi/geçersiz kimlik yok',()=>{
 assert.equal(birebirKod(a,b),birebirKod(b,a));assert.deepEqual(birebirKisiler(birebirKod(a,b)),[a,b]);assert.throws(()=>birebirKod(a,a));assert.throws(()=>birebirKod('x',b));
});
test('nabız yalnız mevcut kimliği yazar',async()=>{
 const db=dbFor(()=>null);const r=await telsizArkadasYolu({yol:'/arkadas/telsiz/nabiz',M:'POST',k:{id:a},govde:{kid:b},env:{DB:db},json,hata});
 assert.equal(r.ok,true);assert.equal(db.writes[0].args[0],a);
});
test('birebir daveti arkadaş olmayan kişiye verilmez',async()=>{
 const db=dbFor(()=>null);const r=await telsizArkadasYolu({yol:'/arkadas/telsiz/birebir',M:'POST',k:{id:a},govde:{hedef:b},env:{DB:db},json,hata});
 assert.equal(r.status,403);assert.equal(db.writes.length,0);
});
test('birebir daveti kalıcı mesajdır; bağlantı yenileme tekrar davet üretmez',async()=>{
 for(const davet of [true,false]){
 const db=dbFor(sql=>sql.includes('FROM arkadas WHERE')?{yes:1}:null);
 const r=await telsizArkadasYolu({yol:'/arkadas/telsiz/birebir',M:'POST',k:{id:a,ad:'Sentetik'},govde:{hedef:b,davet},env:{DB:db},json,hata,rastgele:()=> 'f'.repeat(48)});
 assert.equal(r.kanal,birebirKod(a,b));assert.equal(db.writes.filter(x=>x.sql.startsWith('INSERT INTO arkadas_mesaj')).length,davet?1:0);
 }
});
test('özel kanal geçerli bilet ve arkadaşlık ister; istemci kimliği yerine doğrulanan kimlik geçer',async()=>{
 const kod=birebirKod(a,b),url='https://fixture/telsiz/'+kod+'?kim=imposter&bilet='+'f'.repeat(48);
 const db=dbFor(sql=>sql.includes('FROM telsiz_bilet')?{kid:a}:sql.includes('FROM arkadas WHERE')?{yes:1}:sql.includes('FROM kullanici')?{id:a,ad:'Sentetik'}:null);
 const r=await ozelGiris(new Request(url),{DB:db});
 assert.equal(new URL(r.url).searchParams.get('kim'),a);assert.equal(new URL(r.url).searchParams.has('bilet'),false);
 assert.equal(await ozelGiris(new Request(url.split('&bilet=')[0]),{DB:db}),null);
 const denied=dbFor(sql=>sql.includes('FROM telsiz_bilet')?{kid:a}:null);
 assert.equal(await ozelGiris(new Request(url),{DB:denied}),null);
});
test('kanal üyeliği eklemeli ve tekrar edilebilir; özel kanal genel üyeliğe eklenmez',async()=>{
 const db=dbFor(()=>[]);const base={yol:'/arkadas/telsiz/uyeler',M:'POST',k:{id:a},env:{DB:db},json,hata};
 await telsizArkadasYolu({...base,govde:{kanal:'SX-ABCDEF'}});
 assert.match(db.writes[0].sql,/DO NOTHING/);
 const bad=await telsizArkadasYolu({...base,govde:{kanal:birebirKod(a,b)}});assert.equal(bad.status,400);
});

import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
test('şema geçişi iki kez uygulanır ve eski kayıt değişmeden kalır',()=>{
 const script=`import sqlite3, pathlib, sys
db=sqlite3.connect(':memory:')
db.executescript(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8').split('-- Telsiz arkadaşları:')[0])
db.execute("INSERT OR REPLACE INTO ayar VALUES ('sentetik-eski','koru')")
sql=pathlib.Path(sys.argv[2]).read_text(encoding='utf-8')
db.executescript(sql)
db.executescript(sql)
assert db.execute("SELECT deger FROM ayar WHERE anahtar='sentetik-eski'").fetchone()[0]=='koru'
for t in ['telsiz_nabiz','telsiz_bilet','telsiz_uye']:
 assert db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name=?",(t,)).fetchone()
`;
 const r=spawnSync(process.env.PYTHON||(process.platform==='win32'?'python':'python3'),['-c',script,fileURLToPath(new URL('./sema.sql',import.meta.url)),fileURLToPath(new URL('./migrations/20261220-telsiz-arkadas.sql',import.meta.url))],{encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);
});
