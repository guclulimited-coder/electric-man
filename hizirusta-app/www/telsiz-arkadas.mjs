
import {SUNUCU} from './topluluk.mjs';
export const DAVET_TABAN='https://electricman.tusneldax.com/hizirusta/davet.html';
export function davetLink(tur,kod,ad=''){
  if (!['arkadas','kanal'].includes(tur) || !/^[A-Z0-9-]{6,40}$/.test(kod)) throw new Error('Davet geçersiz');
  return DAVET_TABAN+'#'+new URLSearchParams({tur,kod,ad:String(ad).slice(0,40)});
}
export function davetOku(s){
  try { const u=new URL(s), p=new URLSearchParams(u.hash.slice(1)||u.search.slice(1));
    if (u.protocol==='santiyex:'&&u.host!=='davet')return null;
    if (u.protocol!=='santiyex:' && (u.origin!=='https://electricman.tusneldax.com' || !u.pathname.endsWith('/davet.html'))) return null;
    const tur=p.get('tur'), kod=(p.get('kod')||'').toUpperCase();
    if (!['arkadas','kanal'].includes(tur) || !/^[A-Z0-9-]{6,40}$/.test(kod) || kod.startsWith('DM-')) return null;
    return {tur,kod,ad:(p.get('ad')||'Kanal').slice(0,40)};
  } catch { return null; }
}
export function durum(a,simdi=Date.now()){
  const t=Number(a.telsizSon)||0, fark=simdi-t;
  if (t>0 && fark>=0 && fark<=90000) return '● Çevrimiçi';
  return t>0 ? (globalThis.__t?.('Son görülme')||'Son görülme')+': '+new Date(t).toLocaleString(globalThis.document?.documentElement?.lang||'tr-TR') : 'Son görülme bilgisi yok';
}
export function servis(depo){
  return async function api(yol,govde){
    const a=depo.al('sxHesap',null);
    if (!a?.anahtar) throw new Error('Arkadaşlar için mevcut topluluk hesabınla giriş yapmalısın.');
    const c=new AbortController(), z=setTimeout(()=>c.abort(),12000);
    try { const r=await fetch(SUNUCU+yol,{method:govde?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+a.anahtar},body:govde?JSON.stringify(govde):undefined,signal:c.signal});
      const v=await r.json(); if(!r.ok) throw new Error(r.status===401?'Hesabına yeniden giriş yapmalısın. Kayıtların korunuyor.':v.hata||'İstek tamamlanamadı'); return v;
    } catch(e){ if(e.name==='AbortError') throw new Error('Bağlantı zaman aşımına uğradı; tekrar dene.'); if(e instanceof TypeError)throw new Error('Sunucuya ulaşılamadı; internet bağlantını kontrol et.'); if(e instanceof SyntaxError)throw new Error('Sunucudan geçersiz yanıt alındı; tekrar dene.'); throw e; } finally {clearTimeout(z);}
  };
}
let qrHazir;
export async function karekod(el,metin){
  if (!globalThis.qrcode) {
    qrHazir ||= new Promise((ok,red)=>{const s=document.createElement('script');s.src=new URL('./vendor/qrcode.js',import.meta.url);s.onload=ok;s.onerror=()=>{qrHazir=null;red(new Error('Karekod yüklenemedi'));};document.head.append(s);});
    await qrHazir;
  }
  const q=globalThis.qrcode(0,'M');q.addData(metin);q.make();
  el.innerHTML=q.createSvgTag({cellSize:4,margin:4,scalable:true});
  el.setAttribute('aria-label','Davet karekodu');
}
export function kur({depo,toast,kacis,perde,ac,birebir}){
  const api=servis(depo); let veri={arkadaslar:[],mesajlar:[]}, yukleniyor=false;
  const cacheKey=()=> 'telsizArkadaslar:'+(depo.al('sxHesap',null)?.id||'yok');
  const sakli=depo.al(cacheKey(),[]); if(Array.isArray(sakli)) veri.arkadaslar=sakli;
  async function yenile(nabiz=false){
    if(yukleniyor) return veri; if(!depo.al('sxHesap',null)) return veri;
    yukleniyor=true;
    try {if(nabiz) await api('/arkadas/telsiz/nabiz',{});
      const v=await api('/arkadas'); veri={...v,arkadaslar:v.arkadaslar||[],mesajlar:v.mesajlar||[]};
      depo.koy(cacheKey(),veri.arkadaslar);return veri;
    } finally {yukleniyor=false;}
  }
  function paylas(tur,kod,ad){
    const url=davetLink(tur,kod,ad);
    perde('<h2>Davet bağlantısı</h2><div id="dQr" style="max-width:240px;margin:auto"></div><p class="not">Bağlantıyı veya karekodu paylaş. Telefon numarası gerekmez.</p><input id="dUrl" readonly translate="no"><div class="yanyana"><button class="dugme" id="dWp">WhatsApp ile paylaş</button><button class="dugme ikincil" id="dK">Bağlantıyı kopyala</button></div>',p=>{
      p.querySelector('#dUrl').value=url;
      karekod(p.querySelector('#dQr'),url).catch(e=>toast(e.message));
      p.querySelector('#dWp').onclick=()=>open('https://wa.me/?text='+encodeURIComponent('ŞantiyeX daveti: '+url),'_blank','noopener');
      p.querySelector('#dK').onclick=async()=>{try{await navigator.clipboard.writeText(url);toast('Bağlantı kopyalandı');}catch{p.querySelector('#dUrl').select();toast('Bağlantıyı seçip kopyalayabilirsin');}};
    });
  }
  async function ekle(){try{const v=await yenile();if(!v.kod) throw new Error('Önce mevcut hesabınla giriş yapmalısın.');paylas('arkadas',v.kod,'');}catch(e){toast(e.message);}}
  async function davet(s){
    const d=davetOku(s);if(!d)return toast('Davet bağlantısı geçersiz');
    if(d.tur==='kanal') return ac(d.kod,d.ad,false);
    perde('<h2>Arkadaş daveti</h2><p>Bu kişiyi ekleyince ikiniz de birbirinizin arkadaş listesinde görüneceksiniz.</p><button class="dugme" id="dEkle">Arkadaş olarak ekle</button>',(p,kapat)=>{
      p.querySelector('#dEkle').onclick=async()=>{const b=p.querySelector('#dEkle');b.disabled=true;try{await api('/arkadas',{kod:d.kod});await yenile();kapat();ac();toast('Arkadaş eklendi');}catch(e){toast(e.message);}finally{b.disabled=false;}};
    });
  }
  function ciz(el,{kisa=false}={}){
    if(!el)return;
    const L=kisa?veri.arkadaslar.filter(a=>durum(a).includes('Çevrimiçi')).slice(0,6):veri.arkadaslar;
    el.innerHTML='<div class="kart"><h2>Arkadaşlarım</h2>'+L.map((a,i)=>'<button class="secim" data-ark="'+i+'" style="width:100%;margin-bottom:6px"><b translate="no">'+kacis(a.ad)+'</b><span>'+durum(a)+'</span></button>').join('')+
      (!L.length?'<p class="not">'+(kisa?'Şu an çevrimiçi arkadaş görünmüyor.':'Henüz arkadaşın yok. Davet bağlantını paylaşarak ekleyebilirsin.')+'</p>':'')+
      '<div class="yanyana"><button class="dugme" id="aEkle">Arkadaş ekle</button>'+(kisa&&veri.mesajlar.length?'<button class="dugme ikincil" id="aDavetler">Telsiz davetleri ('+veri.mesajlar.length+')</button>':'')+(kisa?'<button class="dugme ikincil" id="aTum">Tüm arkadaşlar</button>':'')+'</div><p class="not">Durum son 90 saniyedeki telsiz etkinliğine göredir. Arkadaşın uygulamayı açınca görür.</p></div>'+
      (!kisa&&veri.mesajlar.length?'<div class="kart"><h3>Telsiz davetleri</h3>'+veri.mesajlar.map((m,i)=>'<button class="secim" data-dav="'+i+'" style="width:100%;margin-bottom:6px"><b translate="no">'+kacis(m.ad||'Arkadaşın')+'</b><span>'+kacis(m.birebir?'Birebir konuşma':m.kanalAd||'Kanala katıl')+'</span></button>').join('')+'</div>':'');
    el.querySelectorAll('[data-ark]').forEach(b=>b.onclick=()=>birebir(L[+b.dataset.ark]).catch(e=>toast(e.message)));
    el.querySelector('#aEkle').onclick=ekle;
    el.querySelector('#aDavetler')?.addEventListener('click',()=>ac());
    const tum=el.querySelector('#aTum');if(tum)tum.onclick=()=>ac();
    el.querySelectorAll('[data-dav]').forEach(b=>b.onclick=()=>{const m=veri.mesajlar[+b.dataset.dav];if(m.birebir)birebir({id:m.birebir,ad:m.ad},false).catch(e=>toast(e.message));else ac(m.kanal,m.kanalAd,m.sifreli);});
  }
  return {api,yenile,ciz,ekle,paylas,davet,veri:()=>veri};
}
