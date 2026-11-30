// Telsiz kanal sunucusu uçtan uca denemesi: iki üye bağlanır, biri konuşur, diğeri sesi alır, geçmişte kayıt görünür.
const URL = process.argv[2].replace(/^http/, 'ws'), kod = 'SX-TEST' + Date.now().toString(36).toUpperCase().slice(-5);
const ac = (kim, ad) => new Promise((ok, ko) => { const w = new WebSocket(`${URL}/telsiz/${kod}?kim=${kim}&ad=${ad}&kanal=Deneme&kayit=1`); w.binaryType = 'arraybuffer'; w.gelen = []; w.onmessage = e => w.gelen.push(typeof e.data === 'string' ? JSON.parse(e.data) : {ses: e.data.byteLength}); w.onopen = () => ok(w); w.onerror = e => ko(new Error('baglanti')); setTimeout(() => ko(new Error('zaman asimi')), 15000); });
const bekle = ms => new Promise(r => setTimeout(r, ms));
let sonuc = 'KALDI';
try {
  const A = await ac('deneme-a', 'Ali'), B = await ac('deneme-b', 'Veli'); await bekle(800);
  A.send(JSON.stringify({t: 'bas'})); await bekle(500);
  for (let i = 0; i < 3; i++){ A.send(new Uint8Array(800).fill(0x7f)); await bekle(100); }
  A.send(JSON.stringify({t: 'bitti'})); await bekle(800);
  B.send(JSON.stringify({t: 'gecmis'})); await bekle(1000);
  const izin = A.gelen.find(x => x.t === 'izin'), basladi = B.gelen.find(x => x.t === 'basladi'), ses = B.gelen.filter(x => x.ses).length, gec = B.gelen.find(x => x.t === 'gecmis'), uye = B.gelen.filter(x => x.t === 'uyeler').pop();
  console.log(`izin=${izin && izin.ok} basladi=${!!basladi} ses_parcasi=${ses} gecmis=${gec ? gec.liste.length : 'yok'} uye=${uye ? uye.liste.length : 0}`);
  if (izin && izin.ok && basladi && ses === 3 && gec && gec.liste.length === 1) sonuc = 'GEÇTİ';
  A.close(); B.close();
} catch(e){ console.log('hata ' + e.message); }
console.log('TELSİZ DENEMESİ: ' + sonuc); process.exit(sonuc === 'GEÇTİ' ? 0 : 1);
