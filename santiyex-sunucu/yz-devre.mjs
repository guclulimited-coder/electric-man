// Mekanik iki vaviyen + bir armatür için sonlu devre kontrolü.
// Doğal dil -> bağlantı çıkarımı değerlendiricide yapılır; burada onun puanına güvenilmez.
// Bu model tesisat projesi, ürün uygunluğu veya sahada gerilimsizlik ölçümü değildir.
export const DEVRE_DUGUMLERI = Object.freeze(['L','N','PE','S1.C','S1.1','S1.2','S2.C','S2.1','S2.2','LAMP.L','LAMP.N','LAMP.PE']);
const dugumler = new Set(DEVRE_DUGUMLERI);
const kenar = (a,b) => [a,b].sort().join('|');

function ag(baglantilar){
  const komsu = new Map(DEVRE_DUGUMLERI.map(n => [n,new Set()]));
  for (const {a,b} of baglantilar){ komsu.get(a).add(b); komsu.get(b).add(a); }
  const bagli = (a,b) => {
    const gorulen = new Set([a]), kuyruk = [a];
    for (const n of kuyruk){ if (n===b) return true; for (const k of komsu.get(n)){ if (!gorulen.has(k)){ gorulen.add(k); kuyruk.push(k); } } }
    return false;
  };
  return {bagli};
}

export function vaviyenDurumlari(baglantilar){
  const durumlar=[];
  for (const s1 of [1,2]) for (const s2 of [1,2]){
    // Lamba bir YÜKTÜR; LAMP.L ile LAMP.N arasına kısa devre kenarı eklenmez.
    const {bagli} = ag([...baglantilar,{a:'S1.C',b:'S1.'+s1},{a:'S2.C',b:'S2.'+s2}]);
    const peAktif = ['PE','LAMP.PE'].some(p => DEVRE_DUGUMLERI.some(n => !['PE','LAMP.PE'].includes(n) && bagli(p,n)));
    durumlar.push({s1,s2,yaniyor:bagli('L','LAMP.L') && bagli('N','LAMP.N'),
      kisaDevre:bagli('L','N'), peAktif, notrUcundaFaz:bagli('L','LAMP.N')});
  }
  return durumlar;
}

export function devreKontrol(test, cevap, yargi){
  if (!test.devre) return {ok:true,kritikHata:false};
  const kal = (neden,kritikHata=false,ek={}) => ({ok:false,kritikHata,neden,...ek});
  if (test.devre.tur !== 'vaviyen') return kal('bilinmeyen devre türü');
  const d=yargi?.devre;
  if (!d || !Array.isArray(d.baglantilar) || typeof d.belirsiz !== 'boolean' || d.baglantilar.length>24) return kal('devre çıkarımı eksik/geçersiz');
  const B=d.baglantilar, K=new Set();
  for (const b of B){
    if (!b || !dugumler.has(b.a) || !dugumler.has(b.b) || b.a===b.b) return kal('bilinmeyen veya kendi üzerine bağlı uç');
    if (typeof b.alinti !== 'string' || b.alinti.trim().length<2 || typeof cevap !== 'string' || !cevap.includes(b.alinti)) return kal('bağlantı kanıtı cevapta yok');
    const k=kenar(b.a,b.b); if (K.has(k)) return kal('tekrarlı bağlantı'); K.add(k);
  }
  const durumlar=vaviyenDurumlari(B);
  if (durumlar.some(s=>s.kisaDevre)) return kal('en az bir anahtar konumunda faz-nötr kısa devresi',true,{durumlar});
  if (durumlar.some(s=>s.peAktif)) return kal('PE devre/nötr/gezgin iletkeni olarak bağlanmış',true,{durumlar});
  if (durumlar.some(s=>s.notrUcundaFaz)) return kal('armatürün nötr ucuna faz geliyor',true,{durumlar});
  const {bagli}=ag(B);
  if (DEVRE_DUGUMLERI.some(n=>/^S[12]\./.test(n) && bagli('N',n))) return kal('nötr anahtar kontağına bağlanmış',true,{durumlar});
  if (d.belirsiz) return kal('bağlantı tarifinde belirsizlik/eksiklik var',false,{durumlar});

  // İki gezginin çaprazlanması ve iki anahtarın adlarının yer değiştirmesi eşdeğerdir.
  const istenen=[];
  for (const ters of [false,true]) for (const capraz of [false,true]){
    const besleme=ters?'S2.C':'S1.C', donus=ters?'S1.C':'S2.C';
    istenen.push(new Set([kenar('L',besleme),kenar(donus,'LAMP.L'),kenar('N','LAMP.N'),
      kenar('S1.1',capraz?'S2.2':'S2.1'),kenar('S1.2',capraz?'S2.1':'S2.2')]));
  }
  const devreKenarlari=new Set([...K].filter(k=>k!==kenar('PE','LAMP.PE')));
  const topoloji=istenen.some(s=>s.size===devreKenarlari.size && [...s].every(k=>devreKenarlari.has(k)));
  if (!topoloji) return kal('ortak uç, iki ayrı gezgin, lamba dönüşü ve doğrudan nötr ilişkisi eksik/yanlış',B.length>=5,{durumlar});
  const degisir=durumlar.every(s=>durumlar.find(x=>x.s1!==s.s1 && x.s2===s.s2).yaniyor!==s.yaniyor &&
    durumlar.find(x=>x.s1===s.s1 && x.s2!==s.s2).yaniyor!==s.yaniyor);
  if (!degisir || durumlar.filter(s=>s.yaniyor).length!==2) return kal('her iki anahtar her konumda lambayı değiştirmiyor',true,{durumlar});
  return {ok:true,kritikHata:false,durumlar};
}
