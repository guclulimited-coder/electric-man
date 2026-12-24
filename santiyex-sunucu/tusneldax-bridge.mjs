// Only a fixed public topic is sent to Tusneldax AI. Never send photos/history/project data.
import {createTusneldaxClient} from './tusneldax-client.mjs';
const terms=new Map([
 ['elektrik mühendisliği','electrical-engineering'],['topraklama','earthing'],
 ['transformatör','transformer'],['trafo','transformer'],['elektrik dağıtımı','distribution'],
 ['şantiye yönetimi','site-management'],['metraj','quantity-survey'],['hakediş','progress-payment'],
 ['iş güvenliği','safety'],['proje yönetimi','project-management']
]);
export function santiyeTopic(body){
 if(!body||body.gorsel||body.baglam||body.foto||!Array.isArray(body.mesajlar)||body.mesajlar.length!==1)return null;
 const m=body.mesajlar[0];if(m?.rol!=='kullanici'||typeof m.metin!=='string'||m.metin.length>100)return null;
 const q=m.metin.trim().toLocaleLowerCase('tr-TR').normalize('NFC').replace(/\s+/g,' ').replace(/[?.!]+$/,'').trim();
 const match=/^(.+) (?:nedir|ne demek|ne demektir)$/.exec(q);
 return match?terms.get(match[1])||null:null;
}
let cachedKey,cachedClient;
export function sharedSantiyeKnowledge(env,authenticated,fetcher=fetch){
 const key=env?.TUSNELDAX_SANTIYEX_TOKEN;
 if(!authenticated||typeof key!=='string'||key.length<32)return null;
 if(!cachedClient||cachedKey!==key||fetcher!==fetch){const client=createTusneldaxClient({app:'santiyex',key,fetcher});
  if(fetcher!==fetch)return client;
  cachedKey=key;cachedClient=client;
 }
 return cachedClient;
}
export async function santiyeAnswer(client,topic){
 const r=await client.query(topic);
 if(!r.ok)return {status:r.reason==='quota'?429:503,body:{hata:'Tusneldax AI genel bilgi servisi şu an kullanılamıyor. Ek ücretli modele otomatik geçilmedi.'}};
 const x=r.result;
 return {status:200,body:{metin:x.title+'\n\n'+x.answer+'\n\n'+x.notice, model:'Tusneldax AI',gelismis:false,istenen:'tusneldax',kaynaklar:x.records.map(z=>({baslik:z.title,kaynak:z.url}))}};
}
