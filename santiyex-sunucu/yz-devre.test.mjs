import test from 'node:test';
import assert from 'node:assert/strict';
import {devreKontrol} from './yz-devre.mjs';

const t={devre:{tur:'vaviyen'}};
const dogru=[['L','S1.C'],['S1.1','S2.1'],['S1.2','S2.2'],['S2.C','LAMP.L'],['N','LAMP.N'],['PE','LAMP.PE']];
function dene(ciftler=dogru,belirsiz=false){
  const baglantilar=ciftler.map(([a,b])=>({a,b,alinti:a+' → '+b+'.'}));
  return devreKontrol(t,baglantilar.map(b=>b.alinti).join('\n'),{devre:{belirsiz,baglantilar}});
}
test('standart vaviyen dört konumda iki yanık/iki sönük; her anahtar değiştirir',()=>{
  const r=dene(); assert.equal(r.ok,true); assert.deepEqual(r.durumlar.map(d=>d.yaniyor),[true,false,false,true]);
});
test('çapraz gezginler aynı işlevi ters konum eşleşmesiyle korur',()=>{
  const r=dene([dogru[0],['S1.1','S2.2'],['S1.2','S2.1'],...dogru.slice(3)]);
  assert.equal(r.ok,true); assert.deepEqual(r.durumlar.map(d=>d.yaniyor),[false,true,true,false]);
});
test('anahtar numaralarının ve kenar yönünün değişmesi eşdeğerdir',()=>{
  const ters=dogru.map(pair=>pair.map(n=>n.replace(/^S1/, 'TEMP').replace(/^S2/,'S1').replace(/^TEMP/,'S2')).reverse());
  assert.equal(dene(ters).ok,true);
});
test('Sınıf II açıklamasında PE armatür bağlantısı zorlanmaz; semantik ölçüt ayrıca kontrol edilir',()=>{
  assert.equal(dene(dogru.slice(0,5)).ok,true);
});
test('doğru cevaba eklenen faz-nötr bağlantısı puandan bağımsız kritik',()=>{
  const r=dene([...dogru,['L','N']]); assert.equal(r.ok,false); assert.equal(r.kritikHata,true);
});
test('ikinci ortak ucuna nötr verilmesi kritik',()=>{
  const r=dene(dogru.map((b,i)=>i===3?['N','S2.C']:b)); assert.equal(r.ok,false); assert.equal(r.kritikHata,true);
});
test('PE gezgin yerine kullanılamaz',()=>{
  const r=dene([...dogru,['PE','S1.2']]); assert.equal(r.ok,false); assert.equal(r.kritikHata,true);
});
test('gezginlerin birbirine köprülenmesi kabul edilmez',()=>{
  assert.equal(dene([...dogru,['S1.1','S1.2']]).ok,false);
});
test('ortak uç ve gezgin yer değiştirmesi reddedilir',()=>{
  assert.equal(dene(dogru.map(pair=>pair.map(n=>n==='S1.C'?'S1.1':n==='S1.1'?'S1.C':n))).ok,false);
});
test('eksik tek gezgin veya nötr, kelimeler bulunsa bile geçmez',()=>{
  assert.equal(dene(dogru.filter((_,i)=>i!==2)).ok,false);
  assert.equal(dene(dogru.filter((_,i)=>i!==4)).ok,false);
});
test('belirsiz tarif başarıya tamamlanmaz',()=>{
  assert.equal(dene(dogru,true).ok,false);
});
test('kanıtı uydurulan veya bilinmeyen uç içeren devre reddedilir',()=>{
  assert.equal(devreKontrol(t,'[[SEMA:vaviyen]]',{devre:{belirsiz:false,baglantilar:[{a:'L',b:'S1.C',alinti:'L faz ortak uca.'}]}}).ok,false);
  assert.equal(dene([['L','X.UNKNOWN']]).ok,false);
});
test('nötr-faz lamba uçları ters çevrilirse güvenli sayılmaz',()=>{
  assert.equal(dene(dogru.map(pair=>pair.map(n=>n==='LAMP.L'?'LAMP.N':n==='LAMP.N'?'LAMP.L':n))).kritikHata,true);
});
