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
function sesKatmani(toast){
  const yerel = !!(window.EMNative && window.EMNative.call);
  let ctx = null, kaynak = null, isleyici = null, akis = null, calZaman = 0, alici = null;
  const calCtx = () => { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
  window.__telsizSes = b64 => { if (!alici) return; const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); alici(u); };
  return {
    yerel,
    async baslat(cb){ // cb(Uint8Array μ-law, 100 ms parçalar)
      alici = cb;
      if (yerel){ const r = await window.EMNative.call({action: 'telsizMikrofon', ac: true}); if (r && r.ok === false) throw new Error(r.hata || 'Mikrofon izni verilmedi'); return; }
      const c = calCtx(); akis = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}});
      kaynak = c.createMediaStreamSource(akis); isleyici = c.createScriptProcessor(4096, 1, 1);
      const adim = c.sampleRate / ORAN; let tampon = [], konum = 0;
      isleyici.onaudioprocess = e => { const d = e.inputBuffer.getChannelData(0);
        for (; konum < d.length; konum += adim){ const v = Math.max(-1, Math.min(1, d[Math.floor(konum)])); tampon.push(mulawKodla(Math.round(v * 32767))); }
        konum -= d.length;
        while (tampon.length >= 800){ cb(new Uint8Array(tampon.splice(0, 800))); } };
      kaynak.connect(isleyici); isleyici.connect(c.destination);
    },
    async durdur(){
      alici = null;
      if (yerel){ try { await window.EMNative.call({action: 'telsizMikrofon', ac: false}); } catch(e){} return; }
      try { isleyici && isleyici.disconnect(); kaynak && kaynak.disconnect(); akis && akis.getTracks().forEach(t => t.stop()); } catch(e){}
      isleyici = kaynak = akis = null;
    },
    cal(u){ // μ-law parçayı çal
      if (yerel){ let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); window.EMNative.call({action: 'telsizCal', veri: btoa(s)}); return; }
      const c = calCtx(), b = c.createBuffer(1, u.length, ORAN), d = b.getChannelData(0);
      for (let i = 0; i < u.length; i++) d[i] = mulawCoz(u[i]) / 32768;
      const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); const t = Math.max(c.currentTime + 0.05, calZaman); s.start(t); calZaman = t + b.duration;
    },
    ton(tur){ // kısa uyarı sesleri: bas, bitti, mesgul, acil, anons
      if (yerel){ window.EMNative.call({action: 'telsizTon', tur}); return; }
      try { const c = calCtx(), o = c.createOscillator(), g = c.createGain(); const f = {bas: 880, bitti: 520, mesgul: 300, acil: 1200, anons: 660}[tur] || 600;
        o.frequency.value = f; g.gain.value = 0.15; o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + (tur === 'acil' ? 0.9 : 0.12)); } catch(e){}
    },
    hoparlor(ac){ if (yerel) window.EMNative.call({action: 'telsizHoparlor', ac}); }
  };
}

export function kur({ekran, toast, kacis, depo, perde, Paket, geri, wp}){
  const SES = sesKatmani(toast);
  let ws = null, kanal = null, anahtar = null, ben = '', meta = {}, uyeler = [], konusan = null, basili = false, hedef = null, anons = false, gecmis = [], dinleniyor = null, hoparlor = true, yeniden = null, pingZ = null;
  const kanallar = () => depo.al('telsizKanallar', []) || [];
  const kanalKoy = L => depo.koy('telsizKanallar', L.slice(0, 20));
  const kimlik = () => { let c = depo.al('cihazId', ''); if (!c){ c = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); depo.koy('cihazId', c); } return c; };
  const adim = () => depo.al('telsizAd', '') || ((depo.al('firma', {}) || {}).ad || '').split(' ')[0] || 'Usta';
  const vip = () => !!(depo.al('abone', false) || window.HU_TESTFLIGHT);
  const kodUret = () => 'SX-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

  function onay(sonra){
    if (depo.al('telsizOnay', false)) return sonra();
    perde(`<h2>ŞantiyeX Telsiz</h2><p class="alt-baslik">Bas-konuş ile ekibinle konuş.</p>
      <ul style="font-size:14px;line-height:1.5;padding-left:18px"><li>Konuşmak için mikrofon izni gerekir.</li><li>Bu sürümde <b>internet modu</b> çalışır; yerel ağ ve doğrudan bağlantı sonraki sürümde gelecek.</li>
      <li>Uygulama açıkken konuşma alınır; kilit ekranında alma sonraki sürümde.</li><li>Kanal ayarında geçmiş açıksa konuşmalar kanal geçmişinde saklanır (kanalı açan VIP ise 30 gün, değilse 24 saat). Kendi kayıtlarını, kanal sahibi tüm kayıtları silebilir.</li>
      <li>Şifreli kanallarda ses telefonda şifrelenir; sunucu dinleyemez.</li><li>Telsiz, resmî acil durum haberleşmesinin yerine geçmez; acil durumda 112'yi arayın.</li></ul>
      <div class="yanyana"><button class="dugme tam" id="tO">Anladım, devam</button></div>`, (p, kapat) => { p.querySelector('#tO').onclick = () => { depo.koy('telsizOnay', true); kapat(); sonra(); }; });
  }

  /* ---------- bağlantı ---------- */
  async function baglan(k){
    kapat(); kanal = k; anahtar = null; meta = {}; uyeler = []; konusan = null; gecmis = [];
    if (k.sifre){ try { anahtar = await anahtarTuret(k.sifre, k.kod); } catch(e){ toast('Şifre hazırlanamadı'); } }
    const q = new URLSearchParams({kim: kimlik(), ad: adim(), vip: vip() ? '1' : '0', kanal: k.ad || 'Kanal', sifreli: k.sifre ? '1' : '0', dg: anahtar ? anahtar.dg : '', kayit: k.kayit === false ? '0' : '1'});
    ws = new WebSocket(`${WS}/telsiz/${k.kod}?${q}`); ws.binaryType = 'arraybuffer';
    ws.onopen = () => { ciz(); pingZ = setInterval(() => { try { ws.send(JSON.stringify({t: 'ping'})); } catch(e){} }, 25000); };
    ws.onclose = () => { clearInterval(pingZ); if (kanal === k){ ciz(); yeniden = setTimeout(() => kanal === k && baglan(k), 3000); } };
    ws.onmessage = async e => {
      if (typeof e.data !== 'string'){ let u = new Uint8Array(e.data); if (anahtar){ try { u = await coz(anahtar.k, u); } catch(er){ return; } } SES.cal(u); return; }
      const o = JSON.parse(e.data);
      if (o.t === 'hos'){ meta = o.meta || {}; ben = o.ben; if (meta.sifreli && (!anahtar || meta.dogrulayici !== anahtar.dg)){ toast(anahtar ? 'Kanal şifresi yanlış' : 'Bu kanal şifreli; şifreyi gir'); kanalAyar(k, true); kapat(); return; } ciz(); }
      else if (o.t === 'meta'){ meta = o.meta; ciz(); }
      else if (o.t === 'uyeler'){ uyeler = o.liste; ciz(); }
      else if (o.t === 'basladi'){ konusan = o; SES.ton(o.anons ? 'anons' : 'bas'); ciz(); }
      else if (o.t === 'bitti'){ konusan = null; SES.ton('bitti'); ciz(); }
      else if (o.t === 'izin'){ if (!o.ok){ SES.ton('mesgul'); toast(`${o.konusan} konuşuyor; bekle`); basili = false; SES.durdur(); ciz(); } }
      else if (o.t === 'acil'){ SES.ton('acil'); try { navigator.vibrate && navigator.vibrate([400, 200, 400, 200, 400]); } catch(er){}
        perde(`<h2 style="color:var(--kotu)">🚨 ACİL DURUM</h2><p style="font-size:18px"><b>${kacis(o.ad)}</b> acil çağrı gönderdi.</p>${o.not ? `<p>${kacis(o.not)}</p>` : ''}${o.konum ? `<p><a href="https://maps.google.com/?q=${o.konum.lat},${o.konum.lng}" target="_blank">📍 Konumu haritada aç</a></p>` : ''}<p class="not">Gerekirse 112'yi arayın.</p><div class="yanyana"><button class="dugme tam" id="aK">Tamam</button></div>`, (p, kp) => { p.querySelector('#aK').onclick = kp; }); }
      else if (o.t === 'gecmis'){ gecmis = o.liste; gecmisGoster(); }
      else if (o.t === 'kayit'){ dinleniyor = o.id; }
      else if (o.t === 'kayitbitti'){ dinleniyor = null; }
      else if (o.t === 'silindi'){ try { ws.send(JSON.stringify({t: 'gecmis'})); } catch(er){} }
    };
  }
  function kapat(){ clearTimeout(yeniden); clearInterval(pingZ); const w = ws; ws = null; if (w){ w.onclose = null; try { w.close(); } catch(e){} } if (basili){ basili = false; SES.durdur(); } }

  /* ---------- konuşma ---------- */
  async function basla(){
    if (!ws || ws.readyState !== 1){ toast('Bağlantı yok; internetini kontrol et'); return; }
    if (konusan){ SES.ton('mesgul'); toast(`${konusan.ad} konuşuyor; bekle`); return; }
    basili = true; ciz(); SES.ton('bas');
    ws.send(JSON.stringify({t: 'bas', hedef: hedef ? hedef.kim : null, anons}));
    try { await SES.baslat(async u => { if (!basili || !ws || ws.readyState !== 1) return; ws.send(anahtar ? await sifrele(anahtar.k, u) : u); }); }
    catch(e){ basili = false; toast(e.message || 'Mikrofon açılamadı'); try { ws.send(JSON.stringify({t: 'bitti'})); } catch(er){} ciz(); return; }
    setTimeout(() => { if (basili) birak(); }, 60000);
  }
  function birak(){ if (!basili) return; basili = false; SES.durdur(); SES.ton('bitti'); try { ws && ws.send(JSON.stringify({t: 'bitti'})); } catch(e){} ciz(); }
  function acil(){
    perde(`<h2 style="color:var(--kotu)">Acil çağrı gönderilsin mi?</h2><p class="alt-baslik">Kanaldaki herkeste alarm çalar${navigator.geolocation ? ' ve konumun paylaşılır' : ''}.</p><input id="aN" placeholder="Kısa not (isteğe bağlı): ör. 3. kat düşme"><div class="yanyana"><button class="dugme" id="aG" style="background:var(--kotu)">ACİL ÇAĞRI</button><button class="dugme ikincil" id="aV">Vazgeç</button></div>`, (p, kp) => {
      p.querySelector('#aV').onclick = kp;
      p.querySelector('#aG').onclick = () => { const not = p.querySelector('#aN').value.trim(); kp();
        const gonder = konum => { try { ws.send(JSON.stringify({t: 'acil', konum, not})); toast('Acil çağrı gönderildi'); } catch(e){ toast('Gönderilemedi'); } };
        if (navigator.geolocation) navigator.geolocation.getCurrentPosition(g => gonder({lat: g.coords.latitude, lng: g.coords.longitude}), () => gonder(null), {timeout: 5000}); else gonder(null); }; });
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
    perde(`<h2>Kanallar</h2><p class="alt-baslik">Şantiye, blok, kat ya da ekip için ayrı kanal aç; kodu ekibinle paylaş.</p>
      ${L.map((k, i) => `<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px"><button class="secim" data-kn="${i}" style="flex:1;text-align:left;padding:10px">${k.sifre ? '🔒 ' : ''}<b>${kacis(k.ad)}</b><div class="not" style="margin:0">${kacis(k.kod)}</div></button><button class="dugme ikincil" data-kp="${i}" style="padding:8px 10px">Paylaş</button><button class="dugme ikincil" data-ks="${i}" style="padding:8px 10px">✕</button></div>`).join('') || '<p class="not">Kayıtlı kanal yok.</p>'}
      <div class="yanyana"><button class="dugme" id="kY">+ Yeni kanal</button><button class="dugme ikincil" id="kJ">Kodla katıl</button></div>
      <label>Telsizde görünen adın</label><input id="kAd" value="${kacis(adim())}">`, (p, kp) => {
      p.querySelector('#kAd').onchange = e => depo.koy('telsizAd', e.target.value.trim().slice(0, 30));
      p.querySelectorAll('[data-kn]').forEach(b => b.onclick = () => { kp(); baglan(L[+b.dataset.kn]); });
      p.querySelectorAll('[data-kp]').forEach(b => b.onclick = () => { const k = L[+b.dataset.kp]; wp(`ŞantiyeX Telsiz kanalına katıl: "${k.ad}"\nKanal kodu: ${k.kod}${k.sifre ? '\n(Şifreyi ayrıca sor)' : ''}\nŞantiyeX uygulamasında Telsiz → Kodla katıl.`); });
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
    const bagli = ws && ws.readyState === 1, baskasi = konusan && konusan.kim !== ben;
    ekran.querySelector('#telsiz').innerHTML = `
      <div class="kart" style="background:#1f2937;color:#fff;border-color:#1f2937">
        <div style="display:flex;align-items:center;gap:8px"><h2 style="flex:1;margin:0;color:#fff">📻 ŞantiyeX Telsiz</h2><button class="dugme ikincil" id="tK" style="background:#334155;color:#fff;border-color:#475569;padding:6px 10px">Kanallar</button></div>
        <div style="background:#334155;border-radius:12px;padding:10px 12px;margin-top:10px">
          ${kanal ? `<div style="font-size:12px;opacity:.7">${meta.sifreli ? '🔒 Şifreli kanal · ' : ''}${kacis(kanal.kod)}</div><div style="font-size:20px;font-weight:800">${kacis(meta.ad || kanal.ad)}</div>
            <div style="color:${bagli ? '#4ade80' : '#fbbf24'};font-size:14px">${bagli ? `● ${uyeler.length} kişi bağlı` : '○ Bağlanıyor…'}</div>` : '<div style="font-size:16px">Kanal seçilmedi</div><div style="font-size:13px;opacity:.7">Kanallar\'dan yeni kanal aç ya da kodla katıl.</div>'}</div>
        <div style="margin-top:10px;font-size:13px">
          <label style="display:flex;gap:8px;align-items:center;color:#fff"><input type="radio" name="tm" checked style="width:auto"> 🌐 İnternet modu <span style="opacity:.6">(uzak mesafe)</span></label>
          <label style="display:flex;gap:8px;align-items:center;color:#94a3b8"><input type="radio" name="tm" disabled style="width:auto"> 📶 Yerel ağ modu <span>(internetsiz, erişim noktasıyla) — sonraki sürümde</span></label>
          <label style="display:flex;gap:8px;align-items:center;color:#94a3b8"><input type="radio" name="tm" disabled style="width:auto"> 📡 Doğrudan bağlantı <span>(yakın mesafe) — sonraki sürümde</span></label></div>
        ${baskasi ? `<div style="text-align:center;margin-top:10px;color:#fbbf24;font-weight:700">${konusan.anons ? '📢 ANONS: ' : ''}${kacis(konusan.ad)} konuşuyor${konusan.hedef ? ' (sana özel)' : ''}…</div>` : ''}
        ${hedef ? `<div style="text-align:center;margin-top:8px">Birebir: <b>${kacis(hedef.ad)}</b> <a href="#" id="tHI" style="color:#93c5fd">kaldır</a></div>` : ''}${anons ? '<div style="text-align:center;margin-top:6px;color:#fbbf24">📢 Anons modu açık</div>' : ''}
        <div style="display:flex;justify-content:center;margin:18px 0 8px"><button id="tB" ${kanal && bagli ? '' : 'disabled'} style="width:170px;height:170px;border-radius:50%;border:10px solid #334155;background:${basili ? '#dc2626' : baskasi ? '#64748b' : '#f59e0b'};color:#fff;font-weight:900;font-size:${basili ? 16 : 20}px;touch-action:none;-webkit-user-select:none;user-select:none">🎙<br>${basili ? 'KONUŞUYORSUN' : 'BAS KONUŞ'}</button></div>
        <div style="text-align:center;font-size:12px;opacity:.7">Basılı tut ve konuş; bırakınca gönderilir. En çok 60 saniye.</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:12px">
          <button class="dugme ikincil" id="tG" style="background:#334155;color:#fff;border-color:#475569;padding:8px 4px;font-size:12px">🕘 Geçmiş</button><button class="dugme ikincil" id="tH" style="background:#334155;color:#fff;border-color:#475569;padding:8px 4px;font-size:12px">${hoparlor ? '🔊 Hoparlör' : '🎧 Kulaklık'}</button>
          <button class="dugme ikincil" id="tA" style="background:#334155;color:#fff;border-color:#475569;padding:8px 4px;font-size:12px">📢 Anons</button><button class="dugme" id="tE" style="padding:8px 4px;font-size:12px;background:var(--kotu)">🚨 Acil</button></div></div>
      ${kanal ? `<div class="kart"><h3 style="margin:0 0 6px">Bağlı olanlar</h3><p class="not" style="margin:0 0 6px">Birine dokun: yalnız ona konuş (birebir).</p>${uyeler.map(u => `<button class="secim" data-u="${kacis(u.kim)}" style="width:100%;text-align:left;padding:8px 10px;margin-bottom:4px">${u.kim === ben ? '🙂 ' : '👷 '}${kacis(u.ad)}${u.kim === ben ? ' (sen)' : ''}${meta.sahip === u.kim ? ' · kanal sahibi' : ''}</button>`).join('')}</div>` : ''}`;
    const B = ekran.querySelector('#tB');
    if (B){ const bas = e => { e.preventDefault(); if (!basili) basla(); }, birakE = e => { e.preventDefault(); birak(); };
      B.addEventListener('pointerdown', bas); B.addEventListener('pointerup', birakE); B.addEventListener('pointercancel', birakE); B.addEventListener('pointerleave', e => { if (basili) birakE(e); }); B.oncontextmenu = e => e.preventDefault(); }
    ekran.querySelector('#tK').onclick = kanalListesi;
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
    onay(() => { ciz(); if (!kanal){ const L = kanallar(); if (L.length) baglan(L[0]); else kanalListesi(); } else ciz(); });
    ciz();
  }
  return {ac, kapat};
}
