// Server-only Tusneldax AI bridge. Never bundle this with a real API key.
// Requests contain a fixed public topic identifier, not the user's original message.
const BASE="https://tusneldax-ai-learning.netlify.app/integration/v1/";
const apps=new Set(["cryptoai","santiyex","learnworld"]);
const topicId=id=>typeof id==="string"&&/^[a-z][a-z0-9-]{0,40}$/.test(id);
function safeResult(data,app,topic){
  if(data?.app!==app||data.topic!==topic||typeof data.answer!=="string"||data.answer.length>1500||typeof data.notice!=="string"||data.notice.length>800||data.generated!==false)throw Error("Invalid integration response");
  const records=Array.isArray(data.records)?data.records.slice(0,3).filter(r=>r&&typeof r.title==="string"&&typeof r.description==="string"&&/^https:\/\/www\.wikidata\.org\/wiki\/Q[1-9][0-9]{0,14}$/.test(r.url)).map(r=>({title:r.title.slice(0,200),description:r.description.slice(0,400),url:r.url,source:"Wikidata"})):[];
  return {app,topic,title:String(data.title||topic).slice(0,200),answer:data.answer,notice:data.notice,records,generated:false};
}
export function createTusneldaxClient({app,key,fetcher=fetch}){
  if(!apps.has(app))throw Error("Unknown integration");
  const enabled=typeof key==="string"&&key.length>=32;
  // Small per-worker cache lowers repeat calls; the main service applies durable daily quotas.
  const cache=new Map();
  async function query(topic){
    if(!enabled)return {ok:false,reason:"not-configured"};
    if(!topicId(topic))return {ok:false,reason:"invalid-topic"};
    const earlier=cache.get(topic);
    if(earlier&&earlier.expires>Date.now())return earlier.promise;
    const promise=(async()=>{
      try{
        const response=await fetcher(BASE+app+"/query",{
          method:"POST",redirect:"error",cache:"no-store",
          headers:{"authorization":"Bearer "+key,"content-type":"application/json"},
          body:JSON.stringify({topic}),signal:AbortSignal.timeout(5000)
        });
        if(!response.ok)return {ok:false,reason:response.status===429?"quota":response.status===401||response.status===403?"not-authorized":"unavailable"};
        if(!response.headers.get("content-type")?.includes("application/json")||!response.body)throw Error("Unexpected response");
        const reader=response.body.getReader();let raw="",length=0;const decoder=new TextDecoder();
        try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>16384){await reader.cancel();throw Error("Response too large");}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}
        finally{reader.releaseLock();}
        return {ok:true,result:safeResult(JSON.parse(raw),app,topic)};
      }catch{return {ok:false,reason:"unavailable"};}
    })();
    if(cache.size>=32)cache.delete(cache.keys().next().value);
    cache.set(topic,{expires:Date.now()+600000,promise});
    const result=await promise;if(!result.ok)cache.set(topic,{expires:Date.now()+60000,promise:Promise.resolve(result)});
    return result;
  }
  return Object.freeze({enabled,query});
}
