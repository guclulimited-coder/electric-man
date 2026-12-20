// SantiyeX — Elektrik, inşaat, mekanik hesapları ve yaklaşık maliyet (29 Kasım 2026).
// Sonuçlar yol göstericidir; kesin değerler proje ve üretici verisiyle doğrulanmalıdır.

const yukari = (liste, x) => {
  if (!Number.isFinite(x) || x <= 0) throw new RangeError('Geçerli bir pozitif değer girin.');
  const secim = liste.find(s => s >= x);
  if (secim === undefined) throw new RangeError('Gereken kapasite tablonun üstünde; proje mühendisine danışın.');
  return secim;
};
const R = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;

// Bakanlık 2026 yapı yaklaşık birim maliyetleri (TL/m², KDV hariç; arsa, çevre düzenlemesi ve altyapı hariç)
// Kaynak: Mimarlık ve Mühendislik Hizmet Bedellerinin Hesabında Kullanılacak 2026 Yılı Yapı Yaklaşık Birim Maliyetleri Hakkında Tebliğ
export const BM2026 = {'III-A': 19800, 'III-B': 21050, 'III-C': 23400, 'IV-A': 26450, 'IV-B': 33900, 'IV-C': 40500, 'V-A': 42350, 'V-B': 43850, 'V-C': 48750, 'V-D': 53500};
const YAPI = [
  ['III-A', 'Apartman, 3 kata kadar'], ['III-B', 'Apartman, 3 kat üstü (21,5 m altı)'], ['III-C', 'Apartman, 21,5–30,5 m'], ['IV-A', 'Apartman, 30,5–51,5 m'], ['IV-B', 'Apartman, 51,5 m üstü'],
  ['III-B', 'Villa / müstakil, 200 m² altı'], ['III-C', 'Villa / müstakil, 200–500 m²'], ['IV-B', 'Villa / müstakil, 500 m² üstü'],
  ['III-B', 'İş yeri / ofis, 3 kata kadar'], ['III-C', 'İş yeri / ofis, 21,5 m altı'], ['IV-A', 'İş yeri / ofis, 21,5–30,5 m'],
  ['III-A', 'Kreş, otopark'], ['III-B', 'İlkokul, ortaokul'], ['III-C', 'Lise, yurt'], ['IV-A', 'AVM (25.000 m² altı), 1–2 yıldızlı otel'], ['IV-C', '3 yıldızlı otel, hastane (200 yatak altı)']
];
// Tipik iş kalemi dağılımı (konut, yaklaşık)
const DAGILIM = [['Kaba yapı (kazı, temel, betonarme, duvar)', .42], ['İnce yapı (sıva, boya, döşeme, doğrama)', .30], ['Mekanik tesisat (su, ısıtma, havalandırma)', .13], ['Elektrik tesisatı', .09], ['Asansör ve diğer', .06]];

const S = (id, ad, v, ek = {}) => ({id, ad, tip: 'sayi', v, ...ek});
const SEC = (id, ad, sec, v) => ({id, ad, tip: 'sec', sec, v: v ?? sec[0][0]});

export const KATEGORI = {elektrik: 'Elektrik', insaat: 'İnşaat', mekanik: 'Mekanik', maliyet: 'Maliyet'};

export const HESAPLAR2 = [
  /* ---------------- Elektrik ---------------- */
  {id: 'trafo', kat: 'elektrik', ik: 'kVA', ad: 'Trafo gücü', acik: 'Kurulu güçten trafo seçimi',
    alan: [S('P', 'Kurulu güç (kW)', 400), S('ez', 'Eş zamanlılık (%)', 60), S('cos', 'Güç katsayısı (cos φ)', .9, {adim: .01}), S('yedek', 'Gelecek için pay (%)', 20)],
    hesap: v => { const S = v.P * v.ez / 100 / v.cos * (1 + v.yedek / 100), sec = yukari([50, 100, 160, 250, 400, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150], S);
      return [['Gereken güç', R(S, 1), 'kVA'], ['Önerilen trafo', sec, 'kVA', 1], ['Alçak gerilim akımı (400 V)', R(sec * 1000 / (Math.sqrt(3) * 400), 0), 'A']]; },
    not: 'Dağıtım şirketinin bağlantı görüşü ve proje esastır.'},
  {id: 'jen', kat: 'elektrik', ik: '⚙', ad: 'Jeneratör gücü', acik: 'Yük ve motor kalkışına göre',
    alan: [S('P', 'Beslenecek toplam yük (kW)', 60), S('Pm', 'En büyük motor (kW, yoksa 0)', 11), SEC('kalkis', 'Motor yol verme', [['2', 'Yumuşak yol verici / sürücü'], ['3', 'Yıldız-üçgen'], ['6', 'Direkt yol verme']]), S('cos', 'Güç katsayısı', .8, {adim: .01})],
    hesap: v => { const surekli = v.P / v.cos * 1.25, kalkis = (v.P - v.Pm) / v.cos + v.Pm * +v.kalkis / v.cos * .6, S = Math.max(surekli, kalkis);
      return [['Sürekli yük için', R(surekli, 1), 'kVA'], ['Motor kalkışı için', R(kalkis, 1), 'kVA'], ['Önerilen jeneratör', yukari([10, 15, 20, 30, 45, 60, 80, 100, 135, 165, 200, 250, 330, 400, 500, 630, 800, 1000, 1250, 1500, 2000], S), 'kVA', 1]]; },
    not: 'Standby (yedek) güç değeri esas alınmıştır; sürekli çalışmada üretici tablosuna bakın.'},
  {id: 'ups', kat: 'elektrik', ik: '🔋', ad: 'Kesintisiz güç kaynağı', acik: 'Güç ve akü süresi',
    alan: [S('W', 'Yük (W)', 3000), S('dk', 'İstenen süre (dakika)', 15), SEC('Vdc', 'Akü gerilimi', [['24', '24 V (2 akü)'], ['48', '48 V (4 akü)'], ['96', '96 V (8 akü)'], ['192', '192 V (16 akü)'], ['240', '240 V (20 akü)'], ['384', '384 V (32 akü)']], '96')],
    hesap: v => { const kva = v.W / .9 * 1.25, Wh = v.W * v.dk / 60 / (.9 * .8), Ah = Wh / +v.Vdc;
      return [['Önerilen güç', yukari([1, 2, 3, 6, 10, 15, 20, 30, 40, 60, 80, 100, 120, 160, 200, 300, 400], kva / 1000), 'kVA', 1], ['Gereken enerji', R(Wh, 0), 'Wh'], ['Akü kapasitesi', R(Ah, 1), 'Ah'], ['Akü sayısı (12 V)', +v.Vdc / 12, 'adet'], ['Seçilecek akü', yukari([7, 9, 12, 18, 26, 40, 65, 100, 150, 200], Ah), 'Ah', 1]]; },
    not: 'Akü verimi %90, deşarj derinliği %80 alınmıştır. Kısa sürelerde akü daha az kapasite verir; üretici deşarj tablosuna bakın.'},
  {id: 'gunes', kat: 'elektrik', ik: '☀', ad: 'Güneş enerjisi (çatı)', acik: 'Tüketime göre panel ve inverter',
    alan: [S('kwh', 'Aylık tüketim (kWh)', 450), SEC('bolge', 'Bölge', [['1250', 'Karadeniz'], ['1380', 'Marmara'], ['1480', 'İç Anadolu'], ['1520', 'Ege'], ['1600', 'Akdeniz'], ['1650', 'Güneydoğu']], '1480'), S('pW', 'Panel gücü (W)', 550), S('fiyat', 'Elektrik birim fiyatı (₺/kWh)', 4.5, {adim: .01})],
    hesap: v => { const kWp = v.kwh * 12 / +v.bolge, n = Math.ceil(kWp * 1000 / v.pW), gercek = n * v.pW / 1000;
      return [['Gereken kurulu güç', R(kWp, 2), 'kWp'], ['Panel sayısı', n, 'adet', 1], ['Kurulu güç', R(gercek, 2), 'kWp'], ['İnverter', R(gercek / 1.1, 1), 'kW'], ['Çatı alanı (yaklaşık)', R(gercek * 5, 0), 'm²'], ['Yıllık üretim', R(gercek * +v.bolge, 0), 'kWh'], ['Yıllık tasarruf', R(gercek * +v.bolge * v.fiyat, 0), '₺']]; },
    not: 'Üretim değerleri bölge ortalamasıdır; gölge, yön ve eğim üretimi düşürür.'},
  {id: 'lux', kat: 'elektrik', ik: '💡', ad: 'Aydınlatma', acik: 'Odaya kaç armatür gerekir',
    alan: [S('en', 'Oda eni (m)', 5), S('boy', 'Oda boyu (m)', 6), SEC('E', 'Kullanım', [['500', 'Ofis, sınıf (500 lux)'], ['300', 'Mutfak, toplantı (300 lux)'], ['200', 'Konut odası (200 lux)'], ['150', 'Depo (150 lux)'], ['100', 'Koridor, merdiven (100 lux)'], ['750', 'Mağaza, atölye (750 lux)']]), S('lm', 'Armatür ışık akısı (lümen)', 3600)],
    hesap: v => { const A = v.en * v.boy, n = Math.ceil(+v.E * A / (v.lm * .5));
      return [['Alan', R(A, 1), 'm²'], ['Armatür sayısı', n, 'adet', 1], ['Ortalama aydınlık', R(n * v.lm * .5 / A, 0), 'lux']]; },
    not: 'Kullanım ve bakım katsayısı 0,5 alınmıştır (açık renkli tavan ve duvar).'},
  {id: 'motor', kat: 'elektrik', ik: 'M', ad: 'Motor akımı', acik: 'Motor, termik ve kontaktör',
    alan: [S('P', 'Motor gücü (kW)', 7.5), S('U', 'Gerilim (V)', 400), S('cos', 'Güç katsayısı', .85, {adim: .01}), S('eta', 'Verim (%)', 90)],
    hesap: v => { const I = v.P * 1000 / (Math.sqrt(3) * v.U * v.cos * v.eta / 100);
      return [['Anma akımı', R(I, 1), 'A', 1], ['Termik ayarı', R(I * 1.05, 1), 'A'], ['Kontaktör (AC-3)', yukari([9, 12, 18, 25, 32, 40, 50, 65, 80, 95, 115, 150, 185, 225, 265, 330, 400], I), 'A'], ['Direkt kalkış akımı (yaklaşık)', R(I * 6.5, 0), 'A']]; },
    not: 'Kablo için "Kablo kesiti ve sigorta" hesabını kullanın.'},

  /* ---------------- İnşaat ---------------- */
  {id: 'beton', kat: 'insaat', ik: 'm³', ad: 'Beton', acik: 'Döşeme, kolon, kiriş, temel',
    alan: [S('en', 'En (m)', 10), S('boy', 'Boy (m)', 12), S('h', 'Kalınlık / yükseklik (m)', .15, {adim: .01}), S('adet', 'Adet', 1), S('fire', 'Fire (%)', 3)],
    hesap: v => { const m3 = v.en * v.boy * v.h * v.adet * (1 + v.fire / 100);
      return [['Beton', R(m3, 2), 'm³', 1], ['Transmikser (10 m³)', Math.ceil(m3 / 10), 'sefer'], ['Yaklaşık demir (döşeme 90 kg/m³)', R(m3 * 90 / 1000, 2), 'ton']]; },
    not: 'Demir miktarı ön fikirdir; kesin miktar statik projeden alınır.'},
  {id: 'demir', kat: 'insaat', ik: 'Ø', ad: 'İnşaat demiri', acik: 'Çap ve boydan ağırlık',
    alan: [SEC('d', 'Çap (mm)', [8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32].map(x => [String(x), 'Ø' + x]), '12'), S('L', 'Bir parçanın boyu (m)', 12), S('adet', 'Adet', 100)],
    hesap: v => { const kgm = .00617 * (+v.d) ** 2, top = kgm * v.L * v.adet;
      return [['Metre ağırlığı', R(kgm, 3), 'kg/m'], ['Toplam uzunluk', R(v.L * v.adet, 1), 'm'], ['Toplam ağırlık', R(top, 1), 'kg', 1], ['', R(top / 1000, 3), 'ton'], ['12 m çubuk', Math.ceil(v.L * v.adet / 12), 'adet']]; }},
  {id: 'kalip', kat: 'insaat', ik: '▭', ad: 'Kalıp', acik: 'Kolon, kiriş, perde, döşeme',
    alan: [SEC('tur', 'Eleman', [['kolon', 'Kolon'], ['kiris', 'Kiriş'], ['perde', 'Perde duvar'], ['doseme', 'Döşeme']]), S('a', 'En / genişlik (m)', .3, {adim: .01}), S('b', 'Boy / yükseklik (m)', .5, {adim: .01}), S('L', 'Uzunluk veya kat yüksekliği (m)', 3), S('adet', 'Adet', 10)],
    hesap: v => { const A = {kolon: 2 * (v.a + v.b) * v.L, kiris: (v.a + 2 * v.b) * v.L, perde: 2 * v.b * v.L, doseme: v.a * v.L}[v.tur] * v.adet;
      return [['Kalıp alanı', R(A, 2), 'm²', 1], ['Plywood (122×244)', Math.ceil(A / 2.98 * 1.1), 'levha']]; },
    not: 'Kiriş: alt yüz + iki yan; döşeme: en × uzunluk. Levha sayısına %10 fire eklidir.'},
  {id: 'duvar', kat: 'insaat', ik: '🧱', ad: 'Duvar', acik: 'Tuğla, gazbeton, bims',
    alan: [S('L', 'Duvar uzunluğu (m)', 20), S('H', 'Duvar yüksekliği (m)', 2.8, {adim: .01}), S('bosluk', 'Kapı ve pencere alanı (m²)', 4),
      SEC('tur', 'Malzeme', [['25|0.030', 'Tuğla 19×19×13,5'], ['16.7|0.035', 'Tuğla 29×19×13,5'], ['6.67|0', 'Gazbeton 60×25'], ['12.5|0.025', 'Bims 39×19']]), S('fire', 'Fire (%)', 5)],
    hesap: v => { const A = Math.max(0, v.L * v.H - v.bosluk), [n, harc] = v.tur.split('|').map(Number), adet = Math.ceil(A * n * (1 + v.fire / 100));
      const r = [['Duvar alanı', R(A, 2), 'm²'], ['Blok / tuğla', adet, 'adet', 1]];
      if (harc) r.push(['Harç', R(A * harc, 2), 'm³'], ['Çimento (yaklaşık)', Math.ceil(A * harc * 300 / 50), 'torba (50 kg)']); else r.push(['Yapıştırma harcı', Math.ceil(A * 4 / 25), 'torba (25 kg)']);
      return r; }},
  {id: 'siva', kat: 'insaat', ik: '◪', ad: 'Sıva ve şap', acik: 'Torba ve m³ hesabı',
    alan: [S('A', 'Alan (m²)', 100), S('t', 'Kalınlık (cm)', 2, {adim: .1}), SEC('tur', 'Malzeme', [['14|25', 'Hazır kaba sıva (çimento esaslı)'], ['10|35', 'Alçı sıva'], ['1|25|mm', 'Saten alçı (kalınlık mm)'], ['20|25', 'Hazır şap'], ['0|0|harc', 'Şantiye harcı (çimento + kum)']])],
    hesap: v => { const [kg, torba, ek] = v.tur.split('|');
      if (ek === 'harc'){ const m3 = v.A * v.t / 100; return [['Harç', R(m3, 2), 'm³', 1], ['Çimento (1:4, 350 kg/m³)', Math.ceil(m3 * 350 / 50), 'torba (50 kg)'], ['Kum', R(m3 * 1.1, 2), 'm³']]; }
      const top = v.A * v.t * +kg; // saten alçıda kalınlık mm, diğerlerinde cm
      return [['Malzeme', R(top, 0), 'kg'], ['Torba', Math.ceil(top / +torba), `torba (${torba} kg)`, 1]]; },
    not: 'Saten alçıda kalınlığı milimetre olarak yazın. Tüketimler ortalama değerlerdir.'},
  {id: 'boya', kat: 'insaat', ik: '🎨', ad: 'Boya', acik: 'Litre ve kova sayısı',
    alan: [S('A', 'Boyanacak alan (m²)', 120), S('kat', 'Kat sayısı', 2), SEC('tur', 'Boya', [['11', 'İç cephe (11 m²/L)'], ['8', 'Dış cephe (8 m²/L)'], ['14', 'Tavan boyası (14 m²/L)']]), SEC('astar', 'Astar', [['1', '1 kat astar'], ['0', 'Astarsız']])],
    hesap: v => { const L = v.A * v.kat / +v.tur, aL = +v.astar ? v.A / 10 : 0;
      return [['Boya', R(L, 1), 'L', 1], ['15 L kova', Math.floor(L / 15), 'adet'], ['2,5 L kutu', Math.ceil((L % 15) / 2.5), 'adet'], ...(aL ? [['Astar', R(aL, 1), 'L']] : [])]; }},
  {id: 'seramik', kat: 'insaat', ik: '▦', ad: 'Seramik ve fayans', acik: 'Kutu, yapıştırıcı, derz',
    alan: [S('A', 'Alan (m²)', 40), S('kutu', 'Bir kutudaki m²', 1.44, {adim: .01}), S('fire', 'Fire (%)', 8), SEC('ebat', 'Ebat', [['5', '30×60 ve küçük'], ['6', '60×60'], ['7', '60×120 ve büyük']])],
    hesap: v => { const m2 = v.A * (1 + v.fire / 100);
      return [['Alınacak', R(m2, 2), 'm²'], ['Kutu', Math.ceil(m2 / v.kutu), 'adet', 1], ['Yapıştırıcı', Math.ceil(v.A * +v.ebat / 25), 'torba (25 kg)'], ['Derz dolgu', Math.ceil(v.A * .4 / 5), 'torba (5 kg)']]; },
    not: 'Çapraz döşemede fireyi %12–15 alın.'},
  {id: 'alcipan', kat: 'insaat', ik: '▤', ad: 'Alçıpan', acik: 'Duvar ve asma tavan',
    alan: [SEC('tur', 'Uygulama', [['duvar', 'Bölme duvar (iki yüz tek kat)'], ['tavan', 'Asma tavan']]), S('A', 'Alan (m²)', 50), S('L', 'Duvar uzunluğu / tavan çevresi (m)', 20)],
    hesap: v => { const yuz = v.tur === 'duvar' ? 2 : 1, levha = Math.ceil(v.A * yuz / 3 * 1.07);
      const r = [['Levha (120×250)', levha, 'adet', 1]];
      if (v.tur === 'duvar') r.push(['C profil (60 cm ara)', Math.ceil(v.A / .6 / 3), 'boy (3 m)'], ['U profil', Math.ceil(v.L * 2 / 3), 'boy (3 m)']);
      else r.push(['C profil (taşıyıcı + tali)', Math.ceil(v.A * 3.2 / 3), 'boy (3 m)'], ['U profil (çevre)', Math.ceil(v.L / 3), 'boy (3 m)'], ['Askı', Math.ceil(v.A * 1.3), 'adet']);
      r.push(['Vida', Math.ceil(v.A * yuz * 25 / 1000), 'kutu (1000)'], ['Derz bandı', Math.ceil(v.A * yuz * 1.4), 'm'], ['Derz dolgu', Math.ceil(v.A * yuz * .35 / 25), 'torba (25 kg)']);
      return r; }},
  {id: 'kazi', kat: 'insaat', ik: '⛏', ad: 'Kazı ve hafriyat', acik: 'Kabarma ve kamyon sayısı',
    alan: [S('en', 'En (m)', 15), S('boy', 'Boy (m)', 20), S('h', 'Derinlik (m)', 3, {adim: .1}), SEC('kab', 'Zemin', [['1.15', 'Kum, çakıl (%15)'], ['1.25', 'Toprak, kil (%25)'], ['1.5', 'Kaya (%50)']], '1.25'), S('kamyon', 'Kamyon hacmi (m³)', 16)],
    hesap: v => { const m3 = v.en * v.boy * v.h, gev = m3 * +v.kab; return [['Kazı hacmi', R(m3, 1), 'm³', 1], ['Kabarmış hacim', R(gev, 1), 'm³'], ['Kamyon', Math.ceil(gev / v.kamyon), 'sefer']]; }},

  /* ---------------- Mekanik ---------------- */
  {id: 'boru', kat: 'mekanik', ik: '◎', ad: 'Boru çapı', acik: 'Debi ve hıza göre',
    alan: [S('Q', 'Debi (L/s)', 2), S('hiz', 'Su hızı (m/s)', 1.5, {adim: .1})],
    hesap: v => { const d = Math.sqrt(4 * v.Q / 1000 / (Math.PI * v.hiz)) * 1000, dn = yukari([15, 20, 25, 32, 40, 50, 65, 80, 100, 125, 150, 200], d);
      return [['Gereken iç çap', R(d, 1), 'mm'], ['Seçilecek boru', 'DN ' + dn, '', 1], ['Bu boruda hız', R(v.Q / 1000 / (Math.PI * (dn / 1000) ** 2 / 4), 2), 'm/s'], ['Debi', R(v.Q * 3.6, 2), 'm³/h']]; },
    not: 'Bina içi kullanım suyunda hız 1–2 m/s, ısıtmada 0,5–1,5 m/s önerilir.'},
  {id: 'isitma', kat: 'mekanik', ik: '🔥', ad: 'Isıtma (kombi ve radyatör)', acik: 'Yaklaşık ısı ihtiyacı',
    alan: [S('A', 'Isıtılan alan (m²)', 120), SEC('yal', 'Bina', [['60', 'Yalıtımlı, yeni'], ['90', 'Kısmen yalıtımlı'], ['120', 'Yalıtımsız, eski']], '90'), SEC('iklim', 'İklim', [['0.9', 'Ilık (Ege, Akdeniz)'], ['1', 'Orta (Marmara)'], ['1.25', 'Soğuk (İç Anadolu)'], ['1.5', 'Çok soğuk (Doğu)']], '1')],
    hesap: v => { const W = v.A * +v.yal * +v.iklim;
      return [['Isı ihtiyacı', R(W / 1000, 1), 'kW'], ['Kombi', yukari([20, 24, 28, 30, 35, 42], W / 1000 * 1.15), 'kW', 1], ['Panel radyatör (600 mm, çift)', R(W / 1500, 1), 'm']]; },
    not: 'Kesin hesap için TS 825 ve ısı kaybı projesi esastır.'},
  {id: 'klima', kat: 'mekanik', ik: '❄', ad: 'Klima', acik: 'Odaya göre BTU',
    alan: [S('A', 'Oda alanı (m²)', 25), SEC('yon', 'Cephe', [['500', 'Kuzey, gölgeli'], ['600', 'Doğu / batı'], ['700', 'Güney, çok güneşli']], '600'), S('kisi', 'Kişi sayısı', 2)],
    hesap: v => { const btu = v.A * +v.yon + Math.max(0, v.kisi - 2) * 600; return [['Gereken', R(btu, 0), 'BTU/h'], ['Seçilecek klima', yukari([9000, 12000, 18000, 24000, 30000, 36000, 48000], btu), 'BTU/h', 1]]; }},

  /* ---------------- Maliyet ---------------- */
  {id: 'm2maliyet', kat: 'maliyet', ik: '₺', ad: 'Metrekareye göre maliyet', acik: 'Bakanlık 2026 birim maliyetleri',
    alan: [SEC('yapi', 'Yapı', YAPI.map(([s, a], i) => [String(i), a + ' (' + s + ')']), '1'), S('A', 'Toplam inşaat alanı (m²)', 1000), S('bf', 'Birim maliyet (₺/m², boş bırakırsan resmî değer)', '', {bos: true})],
    hesap: v => { const [sinif] = YAPI[+v.yapi], bf = v.bf || BM2026[sinif], top = bf * v.A;
      return [['Sınıf', sinif, ''], ['Birim maliyet', bf.toLocaleString('tr-TR'), '₺/m²'], ['Yaklaşık maliyet', Math.round(top).toLocaleString('tr-TR'), '₺', 1], ['KDV dahil (%20)', Math.round(top * 1.2).toLocaleString('tr-TR'), '₺'],
        ...DAGILIM.map(([a, o]) => [a, Math.round(top * o).toLocaleString('tr-TR'), '₺'])]; },
    teklif: v => { const [sinif, ad] = YAPI[+v.yapi], bf = v.bf || BM2026[sinif]; return DAGILIM.map(([a, o]) => ({ad: a + ' — ' + ad, miktar: v.A, birim: 'm²', fiyat: Math.round(bf * o)})); },
    not: 'Resmî değerler hizmet bedeli hesabı içindir; piyasa fiyatı çoğu zaman daha yüksektir. Kendi metrekare fiyatını yazabilirsin. Arsa, çevre düzenlemesi ve altyapı dahil değildir. İş kalemi dağılımı tipik konut oranlarıdır.'}
];

export function kur({ekran, toast, kacis, Reklam, geri, teklifeAktar}){
  const ac = id => {
    const h = HESAPLAR2.find(x => x.id === id);
    ekran.innerHTML = `<button class="geri">‹ Hesaplar</button><div class="kart"><h2>${h.ad}</h2><p class="alt-baslik">${h.acik}</p><form id="f2">${h.alan.map(a => a.tip === 'sec'
      ? `<label>${a.ad}</label><select id="h_${a.id}">${a.sec.map(([k, ad]) => `<option value="${k}" ${String(k) === String(a.v) ? 'selected' : ''}>${ad}</option>`).join('')}</select>`
      : `<label>${a.ad}</label><input id="h_${a.id}" type="number" inputmode="decimal" step="${a.adim || 'any'}" value="${a.v}">`).join('')}</form>
      <div class="sonuc" id="sonuc2"></div>${h.teklif ? '<div class="yanyana"><button class="dugme" id="hTek">Teklife aktar</button></div>' : ''}${h.not ? `<div class="not">${h.not}</div>` : ''}</div>`;
    ekran.querySelector('.geri').onclick = () => { geri(); Reklam.islem(); };
    const deger = () => Object.fromEntries(h.alan.map(a => { const x = document.getElementById('h_' + a.id).value; return [a.id, a.tip === 'sec' ? x : (x === '' && a.bos ? 0 : parseFloat(String(x).replace(',', '.')))]; }));
    const calis = () => {
      const v = deger();
      if (h.alan.some(a => a.tip === 'sayi' && !a.bos && !(v[a.id] >= 0))) return document.getElementById('sonuc2').innerHTML = '<div class="not">Değerleri kontrol edin.</div>';
      try {
        const r = h.hesap(v), yaz = (x, b) => `${typeof x === 'number' ? x.toLocaleString('tr-TR') : kacis(x)} ${kacis(b)}`;
        document.getElementById('sonuc2').innerHTML = r.filter(z => z[3]).map(([a, x, b]) => `<div class="alt-baslik">${kacis(a)}</div><div class="buyuk">${yaz(x, b)}</div>`).join('') +
          `<dl>${r.filter(z => !z[3]).map(([a, x, b]) => `<dt>${kacis(a)}</dt><dd>${yaz(x, b)}</dd>`).join('')}</dl>`;
      }
      catch(e){ document.getElementById('sonuc2').innerHTML = '<div class="not">' + kacis(e instanceof RangeError ? e.message : 'Değerleri kontrol edin.') + '</div>'; }
    };
    document.getElementById('f2').addEventListener('input', calis); document.getElementById('f2').addEventListener('submit', e => e.preventDefault()); calis();
    if (h.teklif) document.getElementById('hTek').onclick = () => { teklifeAktar(h.teklif(deger()), h.ad); Reklam.islem(); };
    scrollTo(0, 0);
  };
  return {ac};
}

