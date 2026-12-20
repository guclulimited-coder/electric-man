
import test from 'node:test';
import assert from 'node:assert/strict';
import {davetLink,davetOku,durum,servis} from '../www/telsiz-arkadas.mjs';
test('davet bağlantısı Türkçe adla kayıpsız okunur; dış adres ve özel kanal reddedilir',()=>{
 const u=davetLink('kanal','SX-ABCDEF','Şantiye Çatı'); assert.deepEqual(davetOku(u),{tur:'kanal',kod:'SX-ABCDEF',ad:'Şantiye Çatı'});
 assert.equal(davetOku(u.replace('electricman.tusneldax.com','example.com')),null);
 assert.equal(davetOku('santiyex://davet?tur=kanal&kod=DM-ABCDEF'),null);
 assert.equal(davetOku('santiyex://davet?tur=arkadas&kod=SX-ABCDEF').tur,'arkadas');
});
test('çevrimiçi sınırı 90 saniye; genel hesap etkinliği çevrimiçi sayılmaz',()=>{
 const now=1000000;
 assert.equal(durum({telsizSon:now-90000},now),'● Çevrimiçi');
 assert.match(durum({telsizSon:now-90001},now),/Son görülme:/);
 assert.equal(durum({aktif:now},now),'Son görülme bilgisi yok');
});
test('hesap yoksa ağ çağrısı ve otomatik hesap oluşturma yok',async()=>{
 const old=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw Error();};
 try{await assert.rejects(servis({al:()=>null})('/arkadas'),/mevcut topluluk hesab/);assert.equal(calls,0);}finally{globalThis.fetch=old;}
});
test('401 kayıtlı hesabı silmez veya yeniden açmaz',async()=>{
 const old=globalThis.fetch;const paths=[];globalThis.fetch=async(u)=>{paths.push(u);return {ok:false,status:401,json:async()=>({})};};
 try{await assert.rejects(servis({al:()=>({anahtar:'fixture-only'})})('/arkadas'),/Kayıtların korunuyor/);assert.equal(paths.length,1);assert.ok(paths[0].endsWith('/arkadas'));}finally{globalThis.fetch=old;}
});
