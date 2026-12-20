import * as ARK from './telsiz-arkadas.mjs';
// SantiyeX Telsiz (30 Kasım 2026) — bas-konuş. Bu sürümde internet modu çalışır; yerel ağ ve doğrudan bağlantı sonraki sürümde.
// Ses: 8 kHz, tek kanal, μ-law (telsiz kalitesi, düşük veri: dakikada ~0,5 MB). Uygulamada mikrofon ve hoparlör telefonun kendi ses
// katmanıyla (Bluetooth kulaklık dahil) yönetilir; tarayıcıda Web Audio kullanılır.
// Şifreli kanal: ses telefonda kanal şifresinden türetilen anahtarla (PBKDF2 → AES-GCM) şifrelenir; sunucu dinleyemez.
import {SUNUCU} from './topluluk.mjs';
const WS = SUNUCU.replace(/^http/, 'ws');
const ORAN = 8000;

/* ---------- μ-law ---------- */
function mulawKodla(s){ const BIAS = 0x84, CLIP = 32635; let i = s >> 8 & 0x80; if (i) s = -s; if (s > CLIP) s = CLIP; s += BIAS; let e = 7; for (let m = 0x4000; (s & m) === 0 && e > 0; e--, m >>= 1); const man = (s >> (e + 3)) & 0x0F; return ~(i | (e << 4) | man) & 0xFF; }
function mulawCoz(u){ u = ~u & 0xFF; const i = u & 0x80, e = (u >> 4) & 7, man = u & 0x0F; let s = ((man << 3) + 0x84) << e; s -= 0x84; return i ? -s : s; }

/* ---------- şifre ---------- */
async function anahtarTuret(sifre, kod){
  const h = await crypto.subtle.importKey('raw', new TextEncoder().encode(sifre), 'PBKDF2', false, ['deriveKey', 'deriveBits']);
  const k = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: new TextEncoder().encode('santiyex-telsiz:' + kod), iterations: 120000, hash: 'SHA-256'}, h, {name: 'AES-GCM', length: 256}, true, ['encrypt', 'decrypt']);
  const ham = new Uint8Array(await crypto.subtle.exportKey('raw', k)), d = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array([...ham, ...new TextEncoder().encode('dogrula')])));
  return {k, dg: btoa(String.fromCharCode(...d.slice(0, 12)))};
}
async function sifrele(k, veri){ const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, k, veri)); const o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
async function coz(k, veri){ return new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv: veri.slice(0, 12)}, k, veri.slice(12))); }

/* ---------- ses katmanı: uygulamada yerel, tarayıcıda Web Audio ---------- */
export function sesKatmani(toast){
  const yerel = !!(window.EMNative && window.EMNative.call);
  let ctx = null, kaynak = null, isleyici = null, akis = null, calZaman = 0, alici = null, nesil = 0;
  const hata = () => toast('Ses bağlantısı kullanılamıyor; tekrar dene');
  const yerelCagir = o => Promise.resolve().then(() => window.EMNative.call(o));
  const calCtx = () => { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume().catch(hata); return ctx; };
  const ilet = (cb, u) => { try { Promise.resolve(cb(u)).catch(hata); } catch(e){ hata(); } };
  const temizle = () => {
    if (isleyici) { isleyici.onaudioprocess = null; try { isleyici.disconnect(); } catch(e){} }
    try { kaynak && kaynak.disconnect(); } catch(e){}
    if (akis) akis.getTracks().forEach(t => t.stop());
    isleyici = kaynak = akis = null;
  };
  window.__telsizSes = b64 => {
    if (!alici) return;
    try { const s = atob(b64), u = Uint8Array.from(s, c => c.charCodeAt(0)); ilet(alici, u); } catch(e){ hata(); }
  };
  return {
    yerel,
    async baslat(cb){
      const benim = ++nesil; alici = cb;
      try {
        if (yerel){
          const r = await yerelCagir({action: 'telsizMikrofon', ac: true});
          if (!r || r.ok !== true) throw new Error(r?.hata || 'Mikrofon açılamadı');
          return;
        }
        const c = calCtx();
        const yeniAkis = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}});
        if (benim !== nesil){ yeniAkis.getTracks().forEach(t => t.stop()); return; }
        temizle(); akis = yeniAkis;
        kaynak = c.createMediaStreamSource(akis); isleyici = c.createScriptProcessor(4096, 1, 1);
        const adim = c.sampleRate / ORAN; let tampon = [], konum = 0;
        isleyici.onaudioprocess = e => {
          if (benim !== nesil) return;
          const d = e.inputBuffer.getChannelData(0);
          for (; konum < d.length; konum += adim){ const v = Math.max(-1, Math.min(1, d[Math.floor(konum)])); tampon.push(mulawKodla(Math.round(v * 32767))); }
          konum -= d.length;
          while (tampon.length >= 800) ilet(cb, new Uint8Array(tampon.splice(0, 800)));
        };
        kaynak.connect(isleyici); isleyici.connect(c.destination);
      } catch(e){ if (benim === nesil){ alici = null; temizle(); } throw e; }
    },
    async durdur(){
      ++nesil; alici = null;
      if (yerel){ try { await yerelCagir({action: 'telsizMikrofon', ac: false}); } catch(e){} return; }
      temizle();
    },
    cal(u){
      if (!u.length) return;
      if (yerel){ let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); yerelCagir({action: 'telsizCal', veri: btoa(s)}).catch(hata); return; }
      try {
        const c = calCtx(), b = c.createBuffer(1, u.length, ORAN), d = b.getChannelData(0);
        for (let i = 0; i < u.length; i++) d[i] = mulawCoz(u[i]) / 32768;
        if (calZaman - c.currentTime > 1.2) calZaman = c.currentTime + 0.05;
        const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); const t = Math.max(c.currentTime + 0.05, calZaman); s.start(t); calZaman = t + b.duration;
      } catch(e){ hata(); }
    },
    ton(tur){
      if (yerel){ yerelCagir({action: 'telsizTon', tur}).catch(hata); return; }
      try { const c = calCtx(), o = c.createOscillator(), g = c.createGain(); const f = {bas: 880, bitti: 520, mesgul: 300, acil: 1200, anons: 660}[tur] || 600;
        o.frequency.value = f; g.gain.value = 0.15; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + (tur === 'acil' ? 0.9 : 0.12)); } catch(e){}
    },
    hoparlor(ac){ if (yerel) yerelCagir({action: 'telsizHoparlor', ac}).catch(hata); }
  };
}

/* ---------- yerel ağ taşıması (internetsiz): sunucunun işini telefonlar kendi arasında yapar ---------- */
function yerelTasima({rol, kanalAd, ben, ad, meta0}){
  const N = window.EMNative, t = {readyState: 0, binaryType: 'arraybuffer', onopen: null, onmessage: null, onclose: null};
  const uyeler = new Map(); let konusan = null, meta = meta0 || {}, nabiz = null;
  const yerele = o => t.onmessage && t.onmessage({data: JSON.stringify(o)});
  const ag = o => { const s = JSON.stringify(o); N.call({action: 'yerelGonder', tip: 0, veri: btoa(unescape(encodeURIComponent(s)))}); };
  const uyeYay = () => { const simdi = Date.now(); for (const [k, u] of uyeler) if (k !== ben && simdi - u.son > 12000) uyeler.delete(k); yerele({t: 'uyeler', liste: [...uyeler.values()].map(u => ({kim: u.kim, ad: u.ad}))}); };
  window.__yerelGelen = (tip, b64) => {
    const ham = atob(b64);
    if (tip === 1){ if (konusan && konusan.hedef && konusan.hedef !== ben) return; const u = new Uint8Array(ham.length); for (let i = 0; i < ham.length; i++) u[i] = ham.charCodeAt(i); t.onmessage && t.onmessage({data: u.buffer}); return; }
    let o; try { o = JSON.parse(decodeURIComponent(escape(ham))); } catch(e){ return; }
    if (o.t === 'merhaba' || o.t === 'buradayim'){ uyeler.set(o.kim, {kim: o.kim, ad: o.ad, son: Date.now()}); if (o.t === 'merhaba'){ uyeYay(); if (rol === 'ana') ag({t: 'meta', meta}); } return; }
    if (o.t === 'meta'){ meta = o.meta; yerele(o); return; }
    if (o.t === 'basladi'){ konusan = o; } if (o.t === 'bitti') konusan = null;
    yerele(o);
  };
  window.__yerelKoptu = () => { t.readyState = 3; clearInterval(nabiz); t.onclose && t.onclose(); };
  t.send = m => {
    if (typeof m !== 'string'){ const u = m instanceof Uint8Array ? m : new Uint8Array(m); let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); N.call({action: 'yerelGonder', tip: 1, veri: btoa(s)}); return; }
    const o = JSON.parse(m);
    if (o.t === 'bas'){ if (konusan && konusan.kim !== ben) return yerele({t: 'izin', ok: false, konusan: konusan.ad}); konusan = {kim: ben, ad, hedef: o.hedef, anons: o.anons}; yerele({t: 'izin', ok: true}); ag({t: 'basladi', kim: ben, ad, hedef: o.hedef, anons: !!o.anons}); }
    else if (o.t === 'bitti'){ if (konusan && konusan.kim === ben){ konusan = null; ag({t: 'bitti', kim: ben}); } }
    else if (o.t === 'acil'){ const a = {t: 'acil', kim: ben, ad, konum: o.konum || null, not: o.not || ''}; ag(a); yerele(a); }
    else if (o.t === 'gecmis') yerele({t: 'gecmis', liste: []});
  };
  t.close = () => { clearInterval(nabiz); try { N.call({action: 'yerelKapat'}); } catch(e){} window.__yerelGelen = null; window.__yerelKoptu = null; };
  t.baslat = async hedefAd => {
    const r = rol === 'ana' ? await N.call({action: 'yerelSunucu', ad: kanalAd}) : await N.call({action: 'yerelBaglan', ad: hedefAd});
    if (!r || r.ok === false) throw new Error((r && r.hata) || 'Yerel ağ bağlantısı kurulamadı');
    t.readyState = 1; uyeler.set(ben, {kim: ben, ad, son: Date.now()});
    yerele({t: 'hos', meta, ben}); t.onopen && t.onopen(); uyeYay();
    ag({t: 'merhaba', kim: ben, ad});
    nabiz = setInterval(() => { uyeler.set(ben, {kim: ben, ad, son: Date.now()}); ag({t: 'buradayim', kim: ben, ad}); uyeYay(); }, 5000);
  };
  return t;
}

export function kur({ekran, toast, kacis, depo, perde, Paket, geri, wp, cagir}){
  const SES = sesKatmani(toast);
  let sekme='arkadas', baglanN=0, istekBirebir=false;
  const AK=ARK.kur({depo,toast,kacis,perde,ac:(kod,ad,sifreli)=>kod?katil(kod,ad,sifreli):ac(),birebir});
  async function birebir(a,davet=true){
    if(!depo.al('telsizOnay',false))return onay(()=>birebir(a,davet));
    if(istekBirebir)return; istekBirebir=true;
    try{const v=await AK.api('/arkadas/telsiz/birebir',{hedef:a.id,davet});
      hedef=null;anons=false;mod='internet';sekme='arkadas';
      ac(); await baglan({kod:v.kanal,ad:'Birebir: '+a.ad,ozel:a.id,kayit:false,bilet:v.bilet});
      if(davet)toast('Davet gönderildi. Arkadaşın uygulamayı açınca görür.');
    }finally{istekBirebir=false;}
  }
  async function arkadasYenile(nabiz=false){
    try{await AK.yenile(nabiz);const el=ekran.querySelector('#tArk')||ekran.querySelector('#anaArkadas');if(el&&!basili)AK.ciz(el,{kisa:el.id==='anaArkadas'});}
    catch(e){const el=ekran.querySelector('#tArk');if(el){el.querySelector('.arkHata')?.remove();const p=document.createElement('p');p.className='not arkHata';p.textContent=e.message;el.append(p);}}
  }
  setInterval(()=>{if(document.visibilityState==='visible'&&ekran.querySelector('#telsiz'))arkadasYenile(true);},30000);
  window.__telsizDavet=s=>AK.davet(s);
  function anaKutu(el){AK.ciz(el,{kisa:true});arkadasYenile(false);}

  let mod = depo.al('telsizMod', 'internet') === 'yerel' ? 'yerel' : 'internet', oturum = 0, izinCoz = null, durdurma = Promise.resolve(), baglanZ = null, ws = null, kanal = null, anahtar = null, ben = '', meta = {}, uyeler = [], konusan = null, basili = false, hedef = null, anons = false, gecmis = [], dinleniyor = null, hoparlor = true, yeniden = null, pingZ = null;
  const kanallar = () => depo.al('telsizKanallar', []) || [];
  const kanalKoy = L => depo.koy('telsizKanallar', L.slice(0, 20));
  const kimlik = () => { let c = depo.al('cihazId', ''); if (!c){ c = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); depo.koy('cihazId', c); } return c; };
  const adim = () => depo.al('telsizAd', '') || ((depo.al('firma', {}) || {}).ad || '').split(' ')[0] || 'Usta';
  const vip = () => !!(depo.al('abone', false) || window.HU_TESTFLIGHT);
  // Kanalda daha önce görülen kişiler bu telefonda saklanır; çevrimdışı olsalar da listede görünür (en çok 60 kişi).
  const tanidiklar = () => { try { const l = depo.al('telsizTanidik:' + (kanal?.kod || ''), []); return Array.isArray(l) ? l : []; } catch { return []; } };
  const tanidikEkle = () => { if (!kanal || !Array.isArray(uyeler)) return; const m = new Map(tanidiklar().map(t => [t.kim, t])); for (const u of uyeler) if (u && u.kim && u.kim !== ben) m.set(u.kim, {kim: u.kim, ad: String(u.ad || '').slice(0, 40)}); try { depo.koy('telsizTanidik:' + kanal.kod, [...m.values()].slice(-60)); } catch {} };
  const kodUret = () => 'SX-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

  function onay(sonra){
    if (depo.al('telsizOnay', false)) return sonra();
    perde(`<h2>ŞantiyeX Telsiz</h2><p class="alt-baslik">Bas-konuş ile ekibinle konuş.</p>
      <ul style="font-size:14px;line-height:1.5;padding-left:18px"><li>Konuşmak için mikrofon izni gerekir.</li><li><b>İnternet modu</b> her mesafede, <b>yerel ağ modu</b> internetsiz (erişim noktası ya da aynı Wi-Fi) çalışır; doğrudan bağlantı sonraki sürümde.</li>
      <li>Uygulama açıkken konuşma alınır; kilit ekranında alma sonraki sürümde.</li><li>Kanal ayarında geçmiş açıksa konuşmalar kanal geçmişinde saklanır (kanalı açan VIP ise 30 gün, değilse 24 saat). Kendi kayıtlarını, kanal sahibi tüm kayıtları silebilir.</li>
      <li>Şifreli kanallarda ses telefonda şifrelenir; sunucu dinleyemez.</li><li>Telsiz, resmî acil durum haberleşmesinin yerine geçmez; acil durumda 112'yi arayın.</li></ul>
      <div class="yanyana"><button class="dugme tam" id="tO">Anladım, devam</button></div>`, (p, kapat) => { p.querySelector('#tO').onclick = () => { depo.koy('telsizOnay', true); kapat(); sonra(); }; });
  }

  /* ---------- bağlantı ---------- */
  async function baglan(k){
    const n=++baglanN;
    if(k.ozel&&!k.bilet){try{const v=await AK.api('/arkadas/telsiz/birebir',{hedef:k.ozel,davet:false});if(n!==baglanN)return;k={...k,bilet:v.bilet};}catch(e){toast(e.message);return;}}
    if(n!==baglanN)return;
    kapat(); hedef=null; anons=false; kanal = k; anahtar = null; meta = {}; uyeler = []; konusan = null; gecmis = [];
    if (k.sifre){ try { anahtar = await anahtarTuret(k.sifre, k.kod); } catch(e){ toast('Şifre hazırlanamadı'); } }
    const q = new URLSearchParams({kim: kimlik(), ad: adim(), vip: vip() ? '1' : '0', kanal: k.ad || 'Kanal', sifreli: k.sifre ? '1' : '0', dg: anahtar ? anahtar.dg : '', kayit: k.kayit === false ? '0' : '1'});
    if (k.yerel){
      ws = yerelTasima({rol: k.yerel.rol, kanalAd: k.ad, ben: kimlik(), ad: adim(), meta0: k.yerel.rol === 'ana' ? {ad: k.ad, sahip: kimlik(), sifreli: !!k.sifre, dogrulayici: anahtar ? anahtar.dg : '', kayit: false, yerel: true} : {yerel: true}});
    } else { if(k.ozel)q.set('bilet',k.bilet); ws = new WebSocket(`${WS}/telsiz/${k.kod}?${q}`); ws.binaryType = 'arraybuffer'; }
    clearTimeout(baglanZ); baglanZ = setTimeout(() => { if (kanal === k && (!ws || ws.readyState !== 1)){ toast(k.yerel ? 'Yerel ağda ana cihaza ulaşılamadı; aynı ağda mısınız?' : (navigator.onLine === false ? 'İnternet yok. İnternetsiz konuşmak için Yerel ağ modunu seç.' : 'Kanala bağlanılamadı; tekrar deneniyor')); if (k.yerel){ kapat(); kanal = null; } ciz(); } }, 12000);
    ws.onopen = () => { if(k.ozel)delete k.bilet;
      if(!k.ozel&&!k.yerel&&depo.al('sxHesap',null))AK.api('/arkadas/telsiz/uyeler',{kanal:k.kod}).then(v=>{if(kanal===k){depo.koy('telsizUyeler:'+k.kod,v.uyeler||[]);ciz();}}).catch(()=>{});
      clearTimeout(baglanZ); ciz(); pingZ = setInterval(() => { try { ws.send(JSON.stringify({t: 'ping'})); } catch(e){} }, 25000); };
    ws.onclose = () => { clearInterval(pingZ); if (kanal === k){ birak(); ciz(); if (k.yerel){ toast('Yerel ağ bağlantısı koptu'); kanal = null; ws = null; ciz(); return; } yeniden = setTimeout(() => kanal === k && baglan(k), 3000); } };
    ws.onmessage = async e => {
      if (typeof e.data !== 'string'){ let u = new Uint8Array(e.data); if (anahtar){ try { u = await coz(anahtar.k, u); } catch(er){ return; } } SES.cal(u); return; }
      let o; try { o = JSON.parse(e.data); } catch(er){ return; }
      if (!o || typeof o !== 'object') return;
      if (o.t === 'hos'){ meta = o.meta || {}; ben = o.ben; if (meta.sifreli && (!anahtar || meta.dogrulayici !== anahtar.dg)){ toast(anahtar ? 'Kanal şifresi yanlış' : 'Bu kanal şifreli; şifreyi gir'); kanalAyar(k, true); kapat(); return; } ciz(); }
      else if (o.t === 'meta'){ meta = o.meta; if (meta.sifreli && (!anahtar || meta.dogrulayici !== anahtar.dg)){ toast(anahtar ? 'Kanal şifresi yanlış' : 'Bu kanal şifreli; şifreyi gir'); kapat(); return; } ciz(); }
      else if (o.t === 'uyeler'){ uyeler = o.liste; tanidikEkle(); ciz(); }
      else if (o.t === 'basladi'){ konusan = o; SES.ton(o.anons ? 'anons' : 'bas'); ciz(); }
      else if (o.t === 'bitti'){ konusan = null; SES.ton('bitti'); ciz(); }
      else if (o.t === 'izin'){ if (izinCoz){ izinCoz(!!o.ok); izinCoz = null; } if (!o.ok){ SES.ton('mesgul'); toast(`${o.konusan} konuşuyor; bekle`); if (basili){ basili = false; durdurma = SES.durdur(); } ciz(); } }
      else if (o.t === 'acil'){ SES.ton('acil'); try { navigator.vibrate && navigator.vibrate([400, 200, 400, 200, 400]); } catch(er){}
        perde(`<h2 style="color:var(--kotu)">🚨 ACİL DURUM</h2><p style="font-size:18px"><b>${kacis(o.ad)}</b> acil çağrı gönderdi.</p>${o.not ? `<p>${kacis(o.not)}</p>` : ''}${o.konum ? `<p><a href="https://maps.google.com/?q=${o.konum.lat},${o.konum.lng}" target="_blank">📍 Konumu haritada aç</a></p>` : ''}<p class="not">Gerekirse 112'yi arayın.</p><div class="yanyana"><button class="dugme tam" id="aK">Tamam</button></div>`, (p, kp) => { p.querySelector('#aK').onclick = kp; }); }
      else if (o.t === 'gecmis'){ gecmis = o.liste; gecmisGoster(); }
      else if (o.t === 'kayit'){ dinleniyor = o.id; }
      else if (o.t === 'kayitbitti'){ dinleniyor = null; }
      else if (o.t === 'silindi'){ try { ws.send(JSON.stringify({t: 'gecmis'})); } catch(er){} }
    };
    if (k.yerel){ const w = ws; try { await w.baslat(k.yerel.hedef); } catch(e){ toast(e.message); if (ws === w){ kanal = null; ws = null; } ciz(); } }
  }
  function kapat(){ cepKapat(); clearTimeout(yeniden); clearInterval(pingZ); clearTimeout(baglanZ); if (izinCoz){ izinCoz(false); izinCoz = null; } const w = ws; ws = null; if (w){ w.onclose = null; try { w.close(); } catch(e){} } if (basili){ basili = false; oturum++; durdurma = SES.durdur(); } }

  /* ---------- konuşma ---------- */
  // Konuşma: önce kanal izni beklenir, mikrofon izin gelince açılır. Her basış ayrı oturumdur; eski kaydın
  // geç gelen parçaları ya da geç biten kapatma işlemi yeni konuşmaya karışmaz.
  async function basla(){
    if (basili) return;
    if (!ws || ws.readyState !== 1){ toast(mod === 'yerel' ? 'Yerel ağ bağlantısı yok' : 'Bağlantı yok; internetini kontrol et'); return; }
    if (konusan && konusan.kim !== ben){ SES.ton('mesgul'); toast(`${konusan.ad} konuşuyor; bekle`); return; }
    const benim = ++oturum; basili = true; tusGoster(); SES.ton('bas');
    const izin = new Promise(ok => { izinCoz = ok; setTimeout(() => ok(null), 2500); });
    try { ws.send(JSON.stringify({t: 'bas', hedef: hedef ? hedef.kim : null, anons})); }
    catch(e){ birak(); toast('Bağlantı koptu; tekrar bağlan'); return; }
    const r = await izin; if (izinCoz) izinCoz = null;
    if (benim !== oturum || !basili){ if (r) try { ws && ws.send(JSON.stringify({t: 'bitti'})); } catch(e){} return; } // bu arada bırakıldı
    if (r === null){ basili = false; toast('Bağlantı yavaş; tekrar bas'); try { ws.send(JSON.stringify({t: 'bitti'})); } catch(e){} ciz(); return; }
    if (!r) return; // meşgul: izin mesajı zaten işlendi
    await durdurma; // önceki kaydın kapanması bitsin
    if (benim !== oturum || !basili){ try { ws.send(JSON.stringify({t: 'bitti'})); } catch(e){} return; }
    try { await SES.baslat(async u => { if (benim !== oturum || !basili || !ws || ws.readyState !== 1) return; ws.send(anahtar ? await sifrele(anahtar.k, u) : u); }); }
    catch(e){ if (benim === oturum){ basili = false; toast(e.message || 'Mikrofon açılamadı'); try { ws.send(JSON.stringify({t: 'bitti'})); } catch(er){} ciz(); } return; }
    if (benim !== oturum || !basili) return; // bırakma ses katmanındaki bekleyen açılışı zaten iptal etti

  }
  function birak(){ if (!basili) return; basili = false; oturum++; if (izinCoz){ izinCoz(false); izinCoz = null; } durdurma = SES.durdur(); SES.ton('bitti'); try { ws && ws.send(JSON.stringify({t: 'bitti'})); } catch(e){} tusGoster(); }
  // bas-konuş düğmesi konuşma sırasında yeniden çizilmez (parmağı bırakma olayı kaybolmasın); yalnız görünümü değişir
  window.__telsizKesildi = () => { birak(); toast('Ses bağlantısı değişti; konuşmak için yeniden bas'); };
  // Menüye geçişte de kayıt kesilir; dinleme bağlantısı korunur.
  document.addEventListener('click', e => { if (e.target.closest?.('#altMenu button, .geri')) birak(); }, true);
  function tusGoster(){ const B = ekran.querySelector('#tB'); if (!B) return ciz(); const baskasi = konusan && konusan.kim !== ben;
    B.style.background = basili ? '#dc2626' : baskasi ? '#64748b' : '#f59e0b'; B.style.fontSize = (basili ? 16 : 20) + 'px'; B.innerHTML = '🎙<br>' + (basili ? 'KONUŞUYORSUN' : 'BAS KONUŞ'); }
  // parmak düğmeden kayarsa ya da ekran değişirse de konuşma biter
  document.addEventListener('pointerup', () => { if (basili) birak(); }, true);
  document.addEventListener('pointercancel', () => { if (basili) birak(); }, true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible'){ if (basili) birak(); cepKapat(); }
    // ekrana dönüşte kopmuş internet kanalı hemen yeniden bağlanır
    else if (kanal && !kanal.yerel && (!ws || ws.readyState > 1)){ clearTimeout(yeniden); baglan(kanal); } });
  // Cep modu: ekran kilitlenmez, kararır ve dokunmaya kapanır; telefon cepteyken ses tuşuyla (Android) konuşulur.
  // Ekran kilidinde arka plan izni gerektirmediği için mağaza beyanı istemez; uygulama açık kalır, dinleme sürer.
  let cep = null;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  function cepKapat(){ if (!cep) return; if (basili) birak(); cep.remove(); cep = null; window.__telsizTus = null; try { window.EMNative.call({action: 'cepModu', ac: false}); } catch(e){} }
  function cepAc(){
    if (cep) return; if (!kanal || !(ws && ws.readyState === 1)) return toast('Önce bir kanala bağlan');
    cep = document.createElement('div'); cep.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#000;color:#555;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;padding:24px;touch-action:none;-webkit-user-select:none;user-select:none;font-size:14px';
    cep.innerHTML = `<div id="cepD" style="font-size:18px;font-weight:800;color:#777">📻 Cep modu</div><div>${ios ? 'Konuşmak için ekrana iki parmakla basılı tut.' : 'Konuşmak için ses tuşuna basılı tut.'}<br>Dinleme açık; ekran kilitlenmez.</div><button id="cepC" style="margin-top:30px;padding:14px 22px;border-radius:14px;border:1px solid #333;background:#111;color:#888;font-weight:700">Çıkmak için 2 saniye basılı tut</button>`;
    document.body.appendChild(cep);
    const yaz = () => { const d = cep && cep.querySelector('#cepD'); if (d){ d.textContent = basili ? '🎙 KONUŞUYORSUN' : '📻 Cep modu'; d.style.color = basili ? '#dc2626' : '#777'; } };
    window.__telsizTus = bas => { if (!cep) return; if (bas){ if (!basili) basla(); } else birak(); setTimeout(yaz, 50); };
    let z = null; const c = cep.querySelector('#cepC');
    c.addEventListener('pointerdown', e => { e.stopPropagation(); z = setTimeout(cepKapat, 2000); }); const iptal = () => clearTimeout(z); c.addEventListener('pointerup', iptal); c.addEventListener('pointerleave', iptal); c.addEventListener('pointercancel', iptal);
    // iPhone'da ses tuşu uygulamaya verilmez: cepte yanlışlıkla basılmasın diye iki parmak şartı var
    if (ios){ cep.addEventListener('touchstart', e => { if (e.touches.length >= 2 && !basili){ basla(); setTimeout(yaz, 50); } }, {passive: true}); cep.addEventListener('touchend', e => { if (e.touches.length < 2 && basili){ birak(); setTimeout(yaz, 50); } }, {passive: true}); }
    try { window.EMNative.call({action: 'cepModu', ac: true}); } catch(e){}
  }
  function acil(){
    perde(`<h2 style="color:var(--kotu)">Acil çağrı gönderilsin mi?</h2><p class="alt-baslik">Kanaldaki herkeste alarm çalar${navigator.geolocation ? ' ve konumun paylaşılır' : ''}.</p><input id="aN" placeholder="Kısa not (isteğe bağlı): ör. 3. kat düşme"><div class="yanyana"><button class="dugme" id="aG" style="background:var(--kotu)">ACİL ÇAĞRI</button><button class="dugme ikincil" id="aV">Vazgeç</button></div>`, (p, kp) => {
      p.querySelector('#aV').onclick = kp;
      p.querySelector('#aG').onclick = () => { const not = p.querySelector('#aN').value.trim(); kp();
        const gonder = konum => { try { ws.send(JSON.stringify({t: 'acil', konum, not})); toast('Acil çağrı gönderildi'); } catch(e){ toast('Gönderilemedi'); } };
        if (navigator.geolocation) navigator.geolocation.getCurrentPosition(g => gonder({lat: g.coords.latitude, lng: g.coords.longitude}), () => gonder(null), {timeout: 5000}); else gonder(null); }; });
  }

  /* ---------- yerel ağ modu ---------- */
  function yerelSec(){
    if (!(window.EMNative && window.EMNative.call)) return toast('Yerel ağ modu yalnız uygulamada çalışır');
    perde(`<h2>📶 Yerel ağ modu (internetsiz)</h2><p class="alt-baslik">Bir telefon kişisel erişim noktasını (hotspot) açar, diğerleri o ağa bağlanır. Aynı Wi-Fi ağında da çalışır. Menzil açık alanda yaklaşık 30–60 metre; beton katlarda daha az.</p>
      <label>Kanal adı</label><input id="yA" value="${kacis(depo.al('yerelKanal', '') || 'Şantiye')}"><label>Şifre (isteğe bağlı)</label><input id="yS" type="password" autocomplete="off">
      <div class="secenekler" style="grid-template-columns:1fr;gap:6px;margin-top:10px"><button id="yAna" style="text-align:left">📡 Ana cihaz ol (erişim noktasını ben açtım)</button><button id="yBul" style="text-align:left">🔎 Ana cihazı bul ve bağlan</button></div>
      <div id="yL"></div><p class="not">Yerel modda konuşma geçmişi tutulmaz.</p>`, (p, kp) => {
      const al = () => ({ad: p.querySelector('#yA').value.trim().slice(0, 40) || 'Şantiye', sifre: p.querySelector('#yS').value});
      p.querySelector('#yAna').onclick = () => { const x = al(); depo.koy('yerelKanal', x.ad); mod = 'yerel'; depo.koy('telsizMod', mod); kp(); baglan({kod: 'YEREL-' + x.ad, ad: x.ad, sifre: x.sifre, yerel: {rol: 'ana'}}); };
      // Ana cihaz araması canlı: perde açık kaldıkça 3 sn'de bir tekrar aranır, sonradan bulunanlar da listeye eklenir (en çok 30 sn)
      let arama = false; const bulunan = [];
      const listeCiz = () => { const L = p.querySelector('#yL'); if (!L) return;
        L.innerHTML = (bulunan.length ? bulunan.map((a, i) => `<button class="secim" data-y="${i}" style="width:100%;text-align:left;padding:10px;margin-top:6px">📶 ${kacis(a)}</button>`).join('') : '') + (arama ? '<p class="not">Aranıyor… (bulunanlar burada belirir)</p>' : bulunan.length ? '' : '<p class="not">Ana cihaz bulunamadı. Aynı ağa bağlı olduğunuzdan ve ana cihazda telsizin açık olduğundan emin olun.</p>');
        L.querySelectorAll('[data-y]').forEach(b => b.onclick = () => { const a = bulunan[+b.dataset.y], x = al(); mod = 'yerel'; depo.koy('telsizMod', mod); arama = false; kp(); baglan({kod: 'YEREL-' + a, ad: a, sifre: x.sifre, yerel: {rol: 'istemci', hedef: a}}); }); };
      p.querySelector('#yBul').onclick = async () => { if (arama) return; arama = true; listeCiz(); const bas = Date.now();
        while (arama && document.body.contains(p) && Date.now() - bas < 30000){
          let r; try { r = await window.EMNative.call({action: 'yerelAra'}); } catch(e){ r = null; }
          for (const a of (r && r.liste) || []) if (!bulunan.includes(a)) bulunan.push(a);
          listeCiz(); if (arama) await new Promise(ok => setTimeout(ok, 3000)); }
        arama = false; listeCiz(); };
    });
  }

  /* ---------- kanallar ---------- */
  function kanalAyar(k, sifreSor){
    const yeni = !k;
    perde(`<h2>${yeni ? 'Yeni kanal' : sifreSor ? 'Kanal şifresi' : 'Kanala katıl'}</h2>
      ${sifreSor ? '' : `<label>Kanal adı</label><input id="kA" value="${kacis(k ? k.ad : '')}" placeholder="Ör. Avrupa Konutları B Blok">`}
      ${yeni ? '' : `<label>Kanal kodu</label><input id="kK" value="${kacis(k ? k.kod : '')}" placeholder="SX-XXXXXX" style="text-transform:uppercase" ${sifreSor ? 'disabled' : ''}>`}
      <label>Şifre ${yeni ? '(isteğe bağlı: şifreli kanal)' : '(kanal şifreliyse)'}</label><input id="kS" type="password" autocomplete="off" value="">
      ${yeni ? '<label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="kG" style="width:auto" checked> Konuşma geçmişi saklansın</label>' : ''}
      <div class="yanyana"><button class="dugme tam" id="kT">${yeni ? 'Kanalı aç' : 'Bağlan'}</button></div>`, (p, kp) => {
      p.querySelector('#kT').onclick = () => {
        const ad = (p.querySelector('#kA') || {}).value, kod = yeni ? kodUret() : String((p.querySelector('#kK') || {}).value || k.kod).trim().toUpperCase(), sifre = p.querySelector('#kS').value;
        if (!/^[A-Z0-9-]{6,40}$/.test(kod)) return toast('Kanal kodu geçersiz');
        const kk = {kod, ad: (ad || (k && k.ad) || 'Kanal').trim().slice(0, 40), sifre: sifre || (k && !sifreSor ? k.sifre : '') || '', kayit: yeni ? p.querySelector('#kG').checked : (k ? k.kayit : true)};
        kanalKoy([kk, ...kanallar().filter(x => x.kod !== kod)]); kp(); baglan(kk); };
    });
  }
  function kanalListesi(){
    const L = kanallar();
    perde(`<h2>Kanallar</h2><p class="alt-baslik">Şantiye, blok, kat ya da ekip için ayrı kanal aç; davet bağlantısını ekibinle paylaş.</p>
      ${L.map((k, i) => `<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px"><button class="secim" data-kn="${i}" style="flex:1;text-align:left;padding:10px">${k.sifre ? '🔒 ' : ''}<b>${kacis(k.ad)}</b><div class="not" style="margin:0">${kacis(k.kod)}</div></button><button class="dugme ikincil" data-kp="${i}" style="padding:8px 10px">Paylaş</button>${cagir ? `<button class="dugme ikincil" data-kc="${i}" style="padding:8px 10px">Kişi ekle</button>` : ''}<button class="dugme ikincil" data-ks="${i}" style="padding:8px 10px">✕</button></div>`).join('') || '<p class="not">Kayıtlı kanal yok.</p>'}
      <div class="yanyana"><button class="dugme" id="kY">+ Yeni kanal</button><button class="dugme ikincil" id="kJ">Kodla katıl</button></div>
      <label>Telsizde görünen adın</label><input id="kAd" value="${kacis(adim())}">`, (p, kp) => {
      p.querySelector('#kAd').onchange = e => depo.koy('telsizAd', e.target.value.trim().slice(0, 30));
      p.querySelectorAll('[data-kn]').forEach(b => b.onclick = () => { kp(); baglan(L[+b.dataset.kn]); });
      p.querySelectorAll('[data-kp]').forEach(b => b.onclick = () => { const k=L[+b.dataset.kp]; AK.paylas('kanal',k.kod,k.ad); });
      p.querySelectorAll('[data-kc]').forEach(b => b.onclick = () => { kp(); cagir(L[+b.dataset.kc]); });
      p.querySelectorAll('[data-ks]').forEach(b => b.onclick = () => { const k = L[+b.dataset.ks]; kanalKoy(L.filter(x => x !== k)); if (kanal && kanal.kod === k.kod){ kanal = null; kapat(); } kp(); kanalListesi(); ciz(); });
      p.querySelector('#kY').onclick = () => { kp(); kanalAyar(null); };
      p.querySelector('#kJ').onclick = () => { kp(); kanalAyar({kod: '', ad: ''}); };
    });
  }
  function gecmisGoster(){
    const z = t => new Date(t).toLocaleString('tr-TR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
    perde(`<h2>Konuşma geçmişi</h2><p class="alt-baslik">${meta.kayit === false ? 'Bu kanalda geçmiş kapalı.' : `Kayıtlar ${meta.saklama === 30 ? '30 gün' : '24 saat'} saklanır.`}</p>
      ${gecmis.map(g => `<div style="display:flex;gap:6px;align-items:center;border-top:1px solid var(--cizgi);padding:6px 0"><div style="flex:1"><b>${g.acil ? '🚨 ' : g.anons ? '📢 ' : ''}${kacis(g.ad)}</b><div class="not" style="margin:0">${z(g.zaman)}${g.sure ? ' · ' + Math.max(1, Math.round(g.sure / 1000)) + ' sn' : ''}</div></div>${g.sure ? `<button class="dugme ikincil" data-gd="${g.id}" style="padding:6px 10px">▶</button>` : ''}${g.kim === ben || meta.sahip === ben ? `<button class="dugme ikincil" data-gs="${g.id}" style="padding:6px 10px">✕</button>` : ''}</div>`).join('') || '<p class="not">Kayıt yok.</p>'}
      ${meta.sahip === ben ? `<div class="yanyana"><button class="dugme ikincil" id="gT">Tüm geçmişi sil</button><button class="dugme ikincil" id="gK">${meta.kayit === false ? 'Geçmişi aç' : 'Geçmişi kapat'}</button></div>` : ''}`, (p, kp) => {
      p.querySelectorAll('[data-gd]').forEach(b => b.onclick = () => { try { ws.send(JSON.stringify({t: 'dinle', id: +b.dataset.gd})); } catch(e){} });
      p.querySelectorAll('[data-gs]').forEach(b => b.onclick = () => { try { ws.send(JSON.stringify({t: 'sil', id: +b.dataset.gs})); } catch(e){} kp(); });
      const t = p.querySelector('#gT'); if (t) t.onclick = () => { try { ws.send(JSON.stringify({t: 'sil', hepsi: true})); } catch(e){} kp(); };
      const g = p.querySelector('#gK'); if (g) g.onclick = () => { try { ws.send(JSON.stringify({t: 'ayar', kayit: meta.kayit === false})); } catch(e){} kp(); };
    });
  }

  /* ---------- ekran ---------- */
  function ciz(){
    if (!ekran.querySelector('#telsiz')) return;
    if (basili && ekran.querySelector('#tB')){ tusGoster(); return; }
    const bagli = ws && ws.readyState === 1, baskasi = konusan && konusan.kim !== ben;
    ekran.querySelector('#telsiz').innerHTML = `
      <div class="yanyana" role="tablist" aria-label="Telsiz"><button class="dugme ${sekme==='arkadas'?'':'ikincil'}" id="tArkTab" role="tab" aria-selected="${sekme==='arkadas'}">Arkadaşlarım</button><button class="dugme ${sekme==='kanal'?'':'ikincil'}" id="tKanalTab" role="tab" aria-selected="${sekme==='kanal'}">Kanallar</button></div>
      ${sekme==='arkadas'?'<div id="tArk" style="margin-top:12px"></div>':'<div class="kart" style="margin-top:12px"><h2>Kanallar</h2><button class="dugme" id="tKanalAc">Kanal seç / oluştur</button><p class="not">Kayıtlı şantiye ve ekip kanalların korunur.</p></div>'}

      <div class="kart" style="background:#1f2937;color:#fff;border-color:#1f2937">
        <div style="display:flex;align-items:center;gap:8px"><h2 style="flex:1;margin:0;color:#fff">📻 ŞantiyeX Telsiz</h2><button class="dugme ikincil" id="tK" style="background:#334155;color:#fff;border-color:#475569;padding:6px 10px">Kanallar</button></div>
        <div style="background:#334155;border-radius:12px;padding:10px 12px;margin-top:10px">
          ${kanal ? `<div style="font-size:12px;opacity:.7">${meta.sifreli ? '🔒 Şifreli kanal · ' : ''}${kanal.yerel ? (kanal.yerel.rol === 'ana' ? '📶 Yerel ağ · ana cihaz' : '📶 Yerel ağ') : kacis(kanal.kod)}</div><div style="font-size:20px;font-weight:800">${kacis(meta.ad || kanal.ad)}</div>
            <div style="color:${bagli ? '#4ade80' : '#fbbf24'};font-size:14px">${bagli ? `● ${uyeler.length} kişi bağlı` : '○ Bağlanıyor…'}</div>` : '<div style="font-size:16px">Kanal seçilmedi</div><div style="font-size:13px;opacity:.7">Kanallar\'dan yeni kanal aç ya da kodla katıl.</div>'}</div>
        <div style="margin-top:10px;font-size:13px">
          <label style="display:flex;gap:8px;align-items:center;color:#fff"><input type="radio" name="tm" value="internet" ${mod === 'internet' ? 'checked' : ''} style="width:auto"> 🌐 İnternet modu <span style="opacity:.6">(uzak mesafe)</span></label>
          <label style="display:flex;gap:8px;align-items:center;color:#fff"><input type="radio" name="tm" value="yerel" ${mod === 'yerel' ? 'checked' : ''} style="width:auto"> 📶 Yerel ağ modu <span style="opacity:.6">(internetsiz, erişim noktasıyla)</span></label>
          <label style="display:flex;gap:8px;align-items:center;color:#94a3b8"><input type="radio" name="tm" disabled style="width:auto"> 📡 Doğrudan bağlantı <span>(yakın mesafe) — sonraki sürümde</span></label></div>
        ${baskasi ? `<div style="text-align:center;margin-top:10px;color:#fbbf24;font-weight:700">${konusan.anons ? '📢 ANONS: ' : ''}${kacis(konusan.ad)} konuşuyor${konusan.hedef ? ' (sana özel)' : ''}…</div>` : ''}
        ${hedef ? `<div style="text-align:center;margin-top:8px">Birebir: <b>${kacis(hedef.ad)}</b> <a href="#" id="tHI" style="color:#93c5fd">kaldır</a></div>` : ''}${anons ? '<div style="text-align:center;margin-top:6px;color:#fbbf24">📢 Anons modu açık</div>' : ''}
        <div style="display:flex;justify-content:center;margin:18px 0 8px"><button id="tB" ${kanal && bagli ? '' : 'disabled'} style="width:170px;height:170px;border-radius:50%;border:10px solid #334155;background:${basili ? '#dc2626' : baskasi ? '#64748b' : '#f59e0b'};color:#fff;font-weight:900;font-size:${basili ? 16 : 20}px;touch-action:none;-webkit-user-select:none;user-select:none">🎙<br>${basili ? 'KONUŞUYORSUN' : 'BAS KONUŞ'}</button></div>
        <div style="text-align:center;font-size:12px;opacity:.7">Basılı tut ve konuş; bırakınca mikrofon kapanır. Uygulama açıkken konuşma alınır.</div>
        ${SES.yerel && kanal ? '<button class="dugme ikincil" id="tCep" style="width:100%;margin-top:10px;background:#0f172a;color:#fff;border-color:#475569">📴 Cep modu: ekran kararsın, ' + (ios ? 'iki parmakla' : 'ses tuşuyla') + ' konuş</button>' : ''}
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:12px">
          <button class="dugme ikincil" id="tG" style="background:#334155;color:#fff;border-color:#475569;padding:8px 4px;font-size:12px">🕘 Geçmiş</button><button class="dugme ikincil" id="tH" style="background:#334155;color:#fff;border-color:#475569;padding:8px 4px;font-size:12px">${hoparlor ? '🔊 Hoparlör' : '🎧 Kulaklık'}</button>
          <button class="dugme ikincil" id="tA" style="background:#334155;color:#fff;border-color:#475569;padding:8px 4px;font-size:12px">📢 Anons</button><button class="dugme" id="tE" style="padding:8px 4px;font-size:12px;background:var(--kotu)">🚨 Acil</button></div></div>
      ${kanal ? `<div class="kart"><h3 style="margin:0 0 6px">Bağlı olanlar</h3><p class="not" style="margin:0 0 6px">Birine dokun: yalnız ona konuş (birebir).</p>${uyeler.map(u => `<button class="secim" data-u="${kacis(u.kim)}" style="width:100%;text-align:left;padding:8px 10px;margin-bottom:4px">${u.kim === ben ? '🙂 ' : '👷 '}${kacis(u.ad)}${u.kim === ben ? ' (sen)' : ''}${meta.sahip === u.kim ? ' · kanal sahibi' : ''}</button>`).join('')}${(kanal&&!kanal.ozel?(depo.al('telsizUyeler:'+kanal.kod,[])||[]):[]).map(u=>'<div class="not" translate="no">'+kacis(u.ad)+' · '+ARK.durum(u)+'</div>').join('')}${tanidiklar().filter(t => !uyeler.some(u => u.kim === t.kim)).map(t => `<div class="secim" style="width:100%;text-align:left;padding:8px 10px;margin-bottom:4px;opacity:.55">👷 ${kacis(t.ad)} · çevrimdışı</div>`).join('')}</div>` : ''}`;
    ekran.querySelector('#tArkTab').onclick=()=>{birak();sekme='arkadas';ciz();arkadasYenile(true);};
    ekran.querySelector('#tKanalTab').onclick=()=>{birak();sekme='kanal';ciz();};
    ekran.querySelector('#tKanalAc')?.addEventListener('click',kanalListesi);
    if(ekran.querySelector('#tArk'))AK.ciz(ekran.querySelector('#tArk'));
    const B = ekran.querySelector('#tB');
    if (B){ const bas = e => { e.preventDefault(); if (!basili) basla(); }, birakE = e => { e.preventDefault(); birak(); };
      B.addEventListener('pointerdown', e=>{try{B.setPointerCapture(e.pointerId);}catch{}bas(e);}); B.addEventListener('pointerup', birakE); B.addEventListener('pointercancel', birakE); B.oncontextmenu = e => e.preventDefault(); }
    ekran.querySelector('#tK').onclick = () => mod === 'yerel' ? yerelSec() : kanalListesi();
    ekran.querySelectorAll('input[name=tm]').forEach(r => r.onchange = () => { if (r.value === 'yerel') yerelSec(); else { mod = 'internet'; depo.koy('telsizMod', mod); kapat(); kanal = null; const L = kanallar(); if (L.length) baglan(L[0]); else kanalListesi(); ciz(); } });
    const tc = ekran.querySelector('#tCep'); if (tc) tc.onclick = cepAc;
    ekran.querySelector('#tG').onclick = () => { if (!ws || ws.readyState !== 1) return toast('Önce bir kanala bağlan'); ws.send(JSON.stringify({t: 'gecmis'})); };
    ekran.querySelector('#tH').onclick = () => { hoparlor = !hoparlor; SES.hoparlor(hoparlor); ciz(); };
    ekran.querySelector('#tA').onclick = () => { anons = !anons; toast(anons ? 'Anons modu: herkeste uyarı sesiyle çalar' : 'Anons modu kapandı'); ciz(); };
    ekran.querySelector('#tE').onclick = () => { if (!ws || ws.readyState !== 1) return toast('Önce bir kanala bağlan'); acil(); };
    const hi = ekran.querySelector('#tHI'); if (hi) hi.onclick = e => { e.preventDefault(); hedef = null; ciz(); };
    ekran.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { const u = uyeler.find(x => x.kim === b.dataset.u); if (!u || u.kim === ben) return; hedef = u; toast(`Birebir: ${u.ad}`); ciz(); });
  }
  function ac(){
    ekran.innerHTML = '<button class="geri">‹ Geri</button><div id="telsiz"></div>';
    ekran.querySelector('.geri').onclick = () => { geri(); };
    arkadasYenile(true);
    onay(() => { ciz(); if (!kanal){ if (mod === 'yerel') return yerelSec(); // internetsiz kullanıyorsa internet kanalına bağlanmaya çalışma
      if (navigator.onLine === false) return toast('İnternet yok. İnternetsiz konuşmak için Yerel ağ modunu seç.');
      if(sekme==='kanal'){const L = kanallar(); if (L.length) baglan(L[0]);} } else ciz(); });
    ciz();
  }
  function katil(kod,ad,sifreli){
    kod=String(kod||'').toUpperCase();
    if(kod.startsWith('DM-')){const ids=kod.slice(3).split('-').map(s=>s.toLowerCase()), me=depo.al('sxHesap',null)?.id;const h=ids.find(x=>x!==me);if(ids.length!==2||!ids.includes(me))return toast('Birebir daveti geçersiz');return birebir({id:h,ad:ad||'Arkadaşın'},false).catch(e=>toast(e.message));}
    if(!/^[A-Z0-9-]{6,40}$/.test(kod))return toast('Kanal kodu geçersiz');
    const eski=kanallar().find(x=>x.kod===kod);
    if(sifreli&&!eski?.sifre){ac();kanalAyar({kod,ad:ad||'Kanal'},true);return;}
    const k=eski||{kod,ad:ad||'Kanal',sifre:'',kayit:true};
    kanalKoy([k,...kanallar().filter(x=>x.kod!==kod)]);
    hedef=null;anons=false;mod='internet';sekme='kanal';ac();baglan(k);
  }
  return {ac,kapat,katil,anaKutu,davet:AK.davet};
}
