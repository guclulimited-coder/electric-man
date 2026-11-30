// SantiyeX — veri yedekleme (30 Kasım 2026). Telefondaki bütün kayıtlar (teklifler, şantiyeler, hakedişler, puantaj, finans,
// ayarlar; isteğe bağlı proje çizimleri) tek bir dosyaya yazılır; kullanıcı dosyayı iCloud Drive, Google Drive ya da bilgisayarına kaydeder.
// İsteğe bağlı şifre: dosya AES-GCM ile şifrelenir (şifre unutulursa açılamaz).
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const ub64 = s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
const istek = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });

async function veritabanlari(){
  if (indexedDB.databases) return (await indexedDB.databases()).map(d => d.name).filter(Boolean);
  return ['santiyex', 'hizirusta', 'santiye', 'finans', 'projeler'];
}
async function deger(v, cizim){
  if (v instanceof Blob){ if (!cizim) return {__atla: 1}; return {__blob: v.type || 'application/octet-stream', b: b64(new Uint8Array(await v.arrayBuffer()))}; }
  if (v instanceof ArrayBuffer){ if (!cizim) return {__atla: 1}; return {__ab: b64(new Uint8Array(v))}; }
  if (ArrayBuffer.isView(v)){ if (!cizim) return {__atla: 1}; return {__u8: b64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength))}; }
  if (Array.isArray(v)){ const o = []; for (const x of v) o.push(await deger(x, cizim)); return o; }
  if (v && typeof v === 'object' && !(v instanceof Date)){ const o = {}; for (const [k, x] of Object.entries(v)) o[k] = await deger(x, cizim); return o; }
  return v;
}
function geri(v){
  if (Array.isArray(v)) return v.map(geri);
  if (v && typeof v === 'object'){
    if (v.__blob) return new Blob([ub64(v.b)], {type: v.__blob});
    if (v.__ab) return ub64(v.__ab).buffer;
    if (v.__u8) return ub64(v.__u8);
    const o = {}; for (const [k, x] of Object.entries(v)) if (!(x && x.__atla)) o[k] = geri(x); return o;
  }
  return v;
}
export async function topla(cizim = false){
  const ls = {}; for (let i = 0; i < localStorage.length; i++){ const k = localStorage.key(i); if (k && k.startsWith('ec-') && k !== 'ec-sxHesap') ls[k] = localStorage.getItem(k); }
  const idb = {};
  for (const ad of await veritabanlari()){
    let db; try { db = await istek(indexedDB.open(ad)); } catch(e){ continue; }
    idb[ad] = {};
    for (const st of db.objectStoreNames){
      const t = db.transaction(st, 'readonly').objectStore(st), anah = await istek(t.getAllKeys()), deg = await istek(db.transaction(st, 'readonly').objectStore(st).getAll());
      const satir = []; for (let i = 0; i < deg.length; i++){ const v = await deger(deg[i], cizim); if (v && v.__atla) continue; satir.push({k: anah[i], v}); }
      idb[ad][st] = {kp: t.keyPath, satir};
    }
    db.close();
  }
  return {uygulama: 'SantiyeX', surum: 1, zaman: Date.now(), ls, idb};
}
export async function yaz(yedek){
  for (const [k, v] of Object.entries(yedek.ls || {})) try { localStorage.setItem(k, v); } catch(e){}
  for (const [ad, depolar] of Object.entries(yedek.idb || {})){
    let db; try { db = await istek(indexedDB.open(ad)); } catch(e){ continue; }
    for (const [st, {kp, satir}] of Object.entries(depolar)){
      if (!db.objectStoreNames.contains(st)) continue;
      const tx = db.transaction(st, 'readwrite'), os = tx.objectStore(st);
      for (const {k, v} of satir){ const g = geri(v); if (os.keyPath) os.put(g); else os.put(g, k); }
      await new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = () => ko(tx.error); });
    }
    db.close();
  }
}
async function anahtar(sifre, tuz){
  const h = await crypto.subtle.importKey('raw', new TextEncoder().encode(sifre), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', salt: tuz, iterations: 150000, hash: 'SHA-256'}, h, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}
export async function paketle(yedek, sifre){
  const ham = new TextEncoder().encode(JSON.stringify(yedek));
  if (!sifre) return ham;
  const tuz = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), k = await anahtar(sifre, tuz);
  const c = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, k, ham));
  return new TextEncoder().encode(JSON.stringify({uygulama: 'SantiyeX', sifreli: 1, tuz: b64(tuz), iv: b64(iv), veri: b64(c)}));
}
export async function ac(metin, sifre){
  const o = JSON.parse(metin);
  if (o.uygulama !== 'SantiyeX') throw new Error('Bu dosya SantiyeX yedeği değil');
  if (!o.sifreli) return o;
  if (!sifre) throw Object.assign(new Error('Bu yedek şifreli; şifreyi gir'), {sifreGerek: true});
  try { const k = await anahtar(sifre, ub64(o.tuz)); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: ub64(o.iv)}, k, ub64(o.veri)))); }
  catch(e){ throw new Error('Şifre yanlış ya da dosya bozuk'); }
}
