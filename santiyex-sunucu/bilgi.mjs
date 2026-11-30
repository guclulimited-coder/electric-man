// SantiyeX Mühendis — doğrulanmış teknik bilgi tabanı (30 Kasım 2026).
// Her kart elle yazılmıştır; yapay zekâ cevabını bu kartlara dayandırır ve kaynağı gösterir.
// Kesin madde numarası emin olunmayan yerlerde verilmez; yönetmelik/standart adı verilir.
// Yeni kart eklerken: kısa, doğru, uygulamaya dönük; sayı veriyorsan kaynağını yaz.

/* Şantiye dili ve yazım hataları: soru içindeki kelime → doğru terim (Türkçe kart anahtarı) */
export const SOZLUK = [
  [/va[iyvw]?[iy]?[ae]n|vayven|vaiven|vaizen|vaviyen|vavien|vaivan|vaywen|veviyen|va\s*vi\s*yen|two[- ]?way switch|staircase switch|wechsel(schalter|schaltung)|проходн[а-яё]* выключател[а-яё]*|مفتاح\s*(ثنائي|درج)/i, 'vaviyen'],
  [/ara\s*va[a-zçğıöşü]*|permüt[ae]t[öo]r|permutator|çapraz anahtar|intermediate switch|cross switch|kreuz(schalter|schaltung)|перекр[её]стн[а-яё]* выключател[а-яё]*|مفتاح\s*وسيط/i, 'ara vaviyen'],
  [/kom[üu]t[ae]t[öo]r|komitat[öo]r|komutatör|kommutator|komütatör|çift anahtar|ikili anahtar|two[- ]?gang switch|double switch|serien(schalter|schaltung)|двухклавишн[а-яё]* выключател[а-яё]*|مفتاح\s*مزدوج/i, 'komütatör'],
  [/adi anahtar|tek anahtar|normal anahtar|one[- ]?way switch|single switch|ausschalter|однокл[а-яё]* выключател[а-яё]*|مفتاح\s*(عادي|مفرد)/i, 'adi anahtar'],
  [/ka[çc]ak ak[ıi]m|diferansiyel|kaçak röle|rcd|rccb|elcb|fi[- ]?schutz|fehlerstrom|узо|дифавтомат|قاطع\s*التسرب/i, 'kaçak akım rölesi'],
  [/toprakl?ama|topraklma|earthing|grounding|erdung|заземлен[а-яё]*|تأريض/i, 'topraklama'],
  [/gerilim d[üu]ş[üu]m|voltaj d[üu]ş[üu]m|voltage drop|spannungsfall|падени[а-яё]* напряжени[а-яё]*|هبوط\s*الجهد/i, 'gerilim düşümü'],
  [/kesit|kablo kal[ıi]nl[ıi][ğg]|mm2|mm²|cable size|cross[- ]?section|querschnitt|сечени[а-яё]* кабел[а-яё]*|مقطع\s*الكابل/i, 'kablo kesiti'],
  [/sorti|sortİ|outlet point/i, 'sorti'],
  [/linye|branch circuit/i, 'linye'],
  [/desant/i, 'desant'],
  [/bu[a]?t|buvat|junction box|abzweigdose|распаечн[а-яё]* коробк[а-яё]*|علبة\s*توصيل/i, 'buat'],
  [/y[ıi]ld[ıi]z[- ]?[üu]çgen|star[- ]?delta|stern[- ]?dreieck|звезда[- ]?треугольник|نجمة\s*مثلث/i, 'yıldız üçgen'],
  [/kompanzasyon|reaktif|power factor correction|blindleistung|компенсац[а-яё]*|تعويض\s*القدرة/i, 'kompanzasyon'],
  [/priz|soket|socket|outlet|steckdose|розетк[а-яё]*|مقبس/i, 'priz'],
  [/renk kod|kablo renk|wire colou?r|aderfarb|цвет[а-яё]* провод[а-яё]*|ألوان\s*الأسلاك/i, 'kablo renkleri'],
  [/ny[am]|ttr|nhxmh|n2xh|nyy|h07v|kablo tip/i, 'kablo tipleri'],
  [/izolasyon|yal[ıi]t[ıi]m direnc|megger|meger|insulation resistance|isolationswiderstand|сопротивлени[а-яё]* изоляци[а-яё]*/i, 'yalıtım direnci'],
  [/banyo|ıslak hacim|bathroom|badezimmer|ванн[а-яё]*|حمام/i, 'banyo bölgeleri'],
  [/enerji(siz)? çalış|5 alt[ıi]n kural|five safety rules|fünf sicherheitsregeln|пять правил|إيقاف\s*التيار/i, 'güvenli çalışma'],
  [/s[ıi]n[ıi]r de[ğg]er|a[şs][ıi]r[ıi] d[üu]ş[üu]k|threshold value/i, 'sınır değer'],
  [/tevkifat|kdv|stopaj|vat|mehrwertsteuer|ндс|ضريبة/i, 'kdv tevkifat'],
  [/teminat|guarantee|bürgschaft|гаранти[а-яё]*/i, 'teminat'],
  [/pursantaj|hakedi[şs]|progress payment|abschlagsrechnung|акт выполнен[а-яё]*/i, 'hakediş'],
  [/demir|nervürl[üu]|donat[ıi]|rebar|bewehrung|арматур[а-яё]*|حديد\s*التسليح/i, 'donatı'],
  [/beton s[ıi]n[ıi]f|c25|c30|c35|beton hacm|concrete|beton\b|бетон[а-яё]*|خرسانة/i, 'beton'],
  [/pis su|atık su|e[ğg]im|drain|abwasser|канализац[а-яё]*|صرف/i, 'pis su'],
  [/temiz su|bas[ıi]nç test|pressure test|druckprüfung|опрессовк[а-яё]*/i, 'temiz su'],
  [/g[üu]ç hesab|g[üu]ç form|akım hesab|power formula|leistung|мощност[а-яё]*|قدرة/i, 'güç ve akım'],
  [/paratoner|y[ıi]ld[ıi]r[ıi]m|lightning|blitzschutz|молниезащит[а-яё]*|صاعقة/i, 'yıldırımdan korunma'],
  [/otomatik sigorta|sigorta|mcb|breaker|leitungsschutz|автомат[а-яё]*|قاطع/i, 'sigorta'],
];

/* Kartlar: id, alan, anahtarlar (Türkçe), başlık, metin, kaynak, şema (varsa) */
export const KARTLAR = [
{id: 'adi-anahtar', alan: 'elektrik', anahtar: ['adi anahtar', 'anahtar', 'lamba', 'aydınlatma'], baslik: 'Adi (tek yönlü) anahtar bağlantısı', sema: 'adi',
 metin: 'Bir lambayı tek noktadan açıp kapatır. Faz (L) anahtarın girişine bağlanır; anahtar çıkışı lambanın faz ucuna gider. Nötr (N) anahtara uğramadan doğrudan lambaya gider. Koruma iletkeni (PE, yeşil-sarı) armatür gövdesine/toprak klemensine bağlanır. Anahtar her zaman fazı keser, nötrü değil. Aydınlatma devresinde iletken kesiti genellikle 1,5 mm² bakır, linye sigortası 10 A.',
 kaynak: 'Elektrik İç Tesisleri Yönetmeliği; TS HD 60364 serisi; renk kodları TS HD 308 S2'},
{id: 'komutator', alan: 'elektrik', anahtar: ['komütatör', 'anahtar', 'lamba', 'avize'], baslik: 'Komütatör (çift anahtar) bağlantısı', sema: 'komutator',
 metin: 'Tek kasada iki anahtar bulunur; iki ayrı lamba grubunu (ör. avizenin iki kademesi) aynı yerden ayrı ayrı açıp kapatır. Faz anahtarın ortak giriş ucuna (L) bağlanır; iki çıkış ucu (L1, L2) ayrı ayrı iki lamba grubunun faz uçlarına gider. Nötr her iki lamba grubuna doğrudan gider. Anahtardan lambaya 3 iletken (L1, L2, N) + koruma iletkeni gerekir. Kesit 1,5 mm².',
 kaynak: 'Elektrik İç Tesisleri Yönetmeliği; TS HD 60364 serisi'},
{id: 'vaviyen', alan: 'elektrik', anahtar: ['vaviyen', 'anahtar', 'merdiven', 'koridor', 'iki yerden'], baslik: 'Vaviyen anahtar bağlantısı (iki yerden kumanda)', sema: 'vaviyen',
 metin: 'Vaviyen tesisatı bir lambayı iki farklı noktadan açıp kapatır (merdiven, koridor, yatak odası). Gerekenler: 2 adet vaviyen anahtar (her birinde ortak uç L/C ve iki gezici uç L1, L2), 1,5 mm² iletkenler.\nBağlantı: 1) Faz (L) birinci vaviyenin ortak ucuna (L/C) bağlanır. 2) Birinci vaviyenin L1 ve L2 uçları, ikinci vaviyenin L1 ve L2 uçlarına iki "gezici" (mekik) iletkenle bağlanır (L1→L1, L2→L2). 3) İkinci vaviyenin ortak ucu (L/C) lambanın faz ucuna gider. 4) Nötr (N) anahtarlara uğramadan doğrudan lambaya gider. 5) Koruma iletkeni (PE) armatüre bağlanır.\nAnahtarlar arası en az 2 gezici iletken gerekir (NYM kullanılıyorsa 3x1,5: iki gezici + PE). Ortak uç genellikle anahtarın arkasında "L" ya da "C" ile, gezici uçlar ok veya 1-2 ile işaretlidir; markaya göre değişir, kontrol edilmelidir.\nÜç ve daha fazla noktadan kumanda için iki vaviyen arasına "ara vaviyen" (permütatör) eklenir.\nGüvenlik: bağlantıdan önce sigortayı kapatın, gerilim yokluğunu test cihazıyla doğrulayın.',
 kaynak: 'Elektrik İç Tesisleri Yönetmeliği; TS HD 60364 serisi; TS EN 60669-1 (anahtarlar)'},
{id: 'ara-vaviyen', alan: 'elektrik', anahtar: ['ara vaviyen', 'permütatör', 'üç yerden', 'çok noktadan'], baslik: 'Ara vaviyen (permütatör) ile üç ve daha fazla noktadan kumanda', sema: 'aravaviyen',
 metin: 'Bir lambayı üç veya daha fazla noktadan kumanda etmek için iki vaviyen arasına bir veya birden çok ara vaviyen konur. Faz birinci vaviyenin ortak ucuna girer; birinci vaviyenin iki gezici ucu ara vaviyenin giriş çiftine, ara vaviyenin çıkış çifti son vaviyenin iki gezici ucuna bağlanır; son vaviyenin ortak ucu lambaya gider. Ara vaviyen iki gezici iletkeni düz ya da çapraz bağlar. Nötr doğrudan lambaya gider. Her ek nokta için bir ara vaviyen eklenir.',
 kaynak: 'TS EN 60669-1; Elektrik İç Tesisleri Yönetmeliği'},
{id: 'priz', alan: 'elektrik', anahtar: ['priz', 'topraklı priz', 'priz bağlantısı'], baslik: 'Topraklı priz bağlantısı', sema: 'priz',
 metin: 'Topraklı (şuko) prizde faz (L) ve nötr (N) iki yuvaya, koruma iletkeni (PE, yeşil-sarı) priz gövdesindeki toprak kontaklarına bağlanır. Konut priz devrelerinde iletken kesiti genellikle 2,5 mm² bakır, linye sigortası 16 A. Priz devreleri 30 mA kaçak akım koruma cihazı ile korunmalıdır. Islak hacimlerde (banyo) bölge kurallarına uyulur.',
 kaynak: 'Elektrik İç Tesisleri Yönetmeliği; TS HD 60364-4-41; TS HD 60364-7-701 (banyolar)'},
{id: 'renk', alan: 'elektrik', anahtar: ['kablo renkleri', 'renk', 'nötr', 'faz', 'toprak'], baslik: 'İletken renk kodları',
 metin: 'Koruma iletkeni (PE): yeşil-sarı. Nötr (N): açık mavi. Faz iletkenleri: kahverengi, siyah, gri (L1, L2, L3). Yeşil-sarı yalnız koruma iletkeni için kullanılır; mavi iletken faz olarak kullanılacaksa uçları işaretlenmelidir.',
 kaynak: 'TS HD 308 S2 (IEC 60445)'},
{id: 'kablo-tip', alan: 'elektrik', anahtar: ['kablo tipleri', 'nym', 'nya', 'ttr', 'nhxmh', 'nyy'], baslik: 'Yaygın kablo tipleri',
 metin: 'NYA (H07V-U/R): tek damarlı PVC yalıtımlı iletken; boru içinde çekilir. NYM: çok damarlı PVC kılıflı tesisat kablosu; sıva altı/üstü. TTR (H05VV-F): esnek kordon, seyyar cihazlar. NYY: toprak altına ve dış ortama uygun PVC kılıflı enerji kablosu. NHXMH / N2XH: halojensiz, yangında az duman çıkaran kablo; kaçış yolları, kamu binaları ve yangın kurallarının istediği yerlerde. Kablo seçiminde ortam, döşeme şekli ve yangın yönetmeliği şartları kontrol edilmelidir.',
 kaynak: 'TS EN 50525 serisi; Binaların Yangından Korunması Hakkında Yönetmelik'},
{id: 'sigorta-kesit', alan: 'elektrik', anahtar: ['kablo kesiti', 'sigorta', 'kesit seçimi'], baslik: 'Konut tesisatında yaygın kesit ve sigorta eşleşmeleri',
 metin: 'Bakır iletken, PVC yalıtım, boru içinde, kısa mesafeli konut linyeleri için yaygın uygulama: aydınlatma 1,5 mm² → 10 A; priz 2,5 mm² → 16 A; fırın, klima, şofben gibi büyük yükler 4 mm² → 20–25 A; 6 mm² → 32 A. Bunlar başlangıç değeridir: kesin seçim akım taşıma kapasitesi, döşeme şekli, ortam sıcaklığı, gruplama ve gerilim düşümü hesabıyla yapılır. Sigorta akımı kablonun düzeltilmiş akım taşıma kapasitesini aşmamalıdır (Ib ≤ In ≤ Iz).',
 kaynak: 'TS HD 60364-5-52 (akım taşıma kapasiteleri); TS HD 60364-4-43 (aşırı akım koruması)'},
{id: 'gerilim-dusumu', alan: 'elektrik', anahtar: ['gerilim düşümü', 'kablo kesiti', 'hesap'], baslik: 'Gerilim düşümü hesabı',
 metin: 'Bakırda öz iletkenlik k = 56 m/(Ω·mm²), alüminyumda 35.\nTek fazlı: %e = (200 · P · L) / (k · S · U²)  — P watt, L metre (tek yön), S mm², U = 230 V.\nÜç fazlı: %e = (100 · P · L) / (k · S · U²) — U = 400 V.\nAkımla: tek faz ΔU = 2·L·I·cosφ/(k·S); üç faz ΔU = √3·L·I·cosφ/(k·S); %e = ΔU/U·100.\nBina iç tesislerinde sayaçtan sonra gerilim düşümü aydınlatma ve prizlerde %1,5, motorlu tüketicilerde %3 sınırına göre kontrol edilir (yönetmelikteki güncel değer projede teyit edilmelidir). Hesabı uygulama yapar; sonuçlar bu formüllerle üretilir.',
 kaynak: 'Elektrik İç Tesisleri Yönetmeliği (gerilim düşümü sınırları); klasik elektrik tesisat hesap formülleri'},
{id: 'guc', alan: 'elektrik', anahtar: ['güç ve akım', 'akım', 'güç', 'cosφ'], baslik: 'Güç ve akım formülleri',
 metin: 'Tek faz: P = U · I · cosφ; I = P / (U · cosφ). Üç faz: P = √3 · U · I · cosφ; I = P / (√3 · U · cosφ). Görünür güç S = P / cosφ; reaktif güç Q = P · tanφ. Türkiye\'de alçak gerilim 230 V (faz-nötr), 400 V (faz-faz).',
 kaynak: 'Temel elektrik formülleri; TS EN 60038 (standart gerilimler)'},
{id: 'kacak-akim', alan: 'elektrik', anahtar: ['kaçak akım rölesi', 'rcd', '30 ma', '300 ma'], baslik: 'Kaçak akım koruma cihazları',
 metin: 'Hayat koruması için 30 mA (priz devreleri, ıslak hacimler, dış ortam prizleri); yangın koruması için 300 mA kullanılır. Tipler: AC (yalnız sinüs kaçak), A (darbeli doğru akım bileşenli; elektronik cihazlar, çamaşır makinesi), F, B (düz doğru akım; şarj istasyonu, inverter, bazı frekans konvertörleri). Test butonu periyodik olarak basılarak çalıştığı kontrol edilmelidir; ölçüm cihazıyla açma süresi ve akımı test edilir. Kaçak akım rölesi aşırı akım koruması yapmaz; sigortayla birlikte (ya da RCBO) kullanılır.',
 kaynak: 'TS HD 60364-4-41; TS EN 61008/61009; Elektrik İç Tesisleri Yönetmeliği', sema: 'kacak'},
{id: 'topraklama', alan: 'elektrik', anahtar: ['topraklama', 'topraklama direnci', 'tt', 'tn'], baslik: 'Koruma topraklaması ve direnç değeri',
 metin: 'TT sisteminde kaçak akım rölesiyle korumada koşul: RA × IΔn ≤ 50 V (RA: topraklama direnci + koruma iletkeni direnci, IΔn: rölenin anma kaçak akımı). Örnek: 30 mA için RA ≤ 1666 Ω, 300 mA için RA ≤ 166 Ω; uygulamada bina topraklaması bundan çok daha düşük tutulur. Yıldırımdan korunma (paratoner) topraklamasında genellikle 10 Ω altı istenir. Topraklama ölçümleri yetkili kişilerce yapılır ve periyodik olarak tekrarlanır. Temel topraklaması (temel içine konan iletken) bina topraklamasının esasıdır.',
 kaynak: 'Elektrik Tesislerinde Topraklamalar Yönetmeliği; TS HD 60364-4-41; TS EN 62305 (yıldırımdan korunma)'},
{id: 'yalitim', alan: 'elektrik', anahtar: ['yalıtım direnci', 'megger', 'ölçüm'], baslik: 'Yalıtım (izolasyon) direnci ölçümü',
 metin: 'Enerji kesilip yükler ayrıldıktan sonra yapılır. 50 V–500 V arası devrelerde (230/400 V tesisat) 500 V DC test gerilimiyle ölçülür ve en az 1 MΩ olmalıdır; SELV/PELV devrelerinde 250 V ile en az 0,5 MΩ. Ölçüm faz-nötr, faz-toprak ve nötr-toprak arasında yapılır; elektronik cihazlar ölçüm öncesi sökülür.',
 kaynak: 'TS HD 60364-6 (doğrulama)'},
{id: 'banyo', alan: 'elektrik', anahtar: ['banyo bölgeleri', 'ıslak hacim', 'ip'], baslik: 'Banyo ve ıslak hacimler',
 metin: 'Banyolar 0, 1 ve 2 bölgelerine ayrılır: 0 küvet/duş teknesinin içi, 1 üstü (2,25 m yüksekliğe kadar), 2 bunun 60 cm dışı. 0 ve 1. bölgede priz ve anahtar konmaz; buralarda yalnız uygun IP korumalı ve izin verilen cihazlar kullanılır. Banyo devreleri 30 mA kaçak akım ile korunur. Tamamlayıcı (ek) eş potansiyel bağlantı yönetmelik ve proje gereğine göre yapılır.',
 kaynak: 'TS HD 60364-7-701'},
{id: 'guvenli', alan: 'isg', anahtar: ['güvenli çalışma', 'enerji kesme', 'beş altın kural'], baslik: 'Elektrikte güvenli çalışma: beş altın kural',
 metin: '1) Devreyi ayırın (sigorta/şalter kapatın). 2) Tekrar kapanmaya karşı emniyete alın (kilitleyin, etiketleyin). 3) Gerilim yokluğunu uygun test cihazıyla kontrol edin (önce sağlam bir devrede cihazı deneyin). 4) Topraklayın ve kısa devre edin (yüksek gerilimde ve gerektiğinde). 5) Yakındaki gerilimli bölümlere karşı önlem alın (örtün, ayırın). İş yetkili ve eğitimli kişilerce yapılmalı, kişisel koruyucu donanım kullanılmalıdır.',
 kaynak: 'Elektrikle Çalışmalarla İlgili İş Sağlığı ve Güvenliği Yönetmeliği; TS EN 50110-1'},
{id: 'yildiz-ucgen', alan: 'elektrik', anahtar: ['yıldız üçgen', 'motor', 'yol verme'], baslik: 'Yıldız-üçgen yol verme', sema: 'yildizucgen',
 metin: 'Asenkron motorun kalkış akımını yaklaşık üçte bire düşürmek için kullanılır. Motor şebeke gerilimi 400 V iken üçgen bağlantıda 400 V\'a uygun olmalıdır (etiketinde 400 V Δ / 690 V Y). Üç kontaktör kullanılır: K1 şebeke (ana), K2 yıldız, K3 üçgen; zaman rölesi kalkıştan sonra K2\'yi bırakıp K3\'ü çeker. K2 ile K3 arasında elektriksel ve tercihen mekanik kilitleme olmalıdır. Termik röle motor faz akımının (I/√3) ayarına göre seçilir. Kalkış momenti de üçte bire düşer; yük altında kalkışa uygunluğu kontrol edilir.',
 kaynak: 'Elektrik makineleri ve kumanda devreleri; TS EN 60947-4-1 (kontaktörler)'},
{id: 'kompanzasyon', alan: 'elektrik', anahtar: ['kompanzasyon', 'reaktif', 'kondansatör'], baslik: 'Kompanzasyon (güç katsayısı düzeltme)',
 metin: 'Gerekli kondansatör gücü: Qc = P · (tanφ1 − tanφ2) (P kW, Qc kVAr). Reaktif enerji sınırları dağıtım şirketinin ve EPDK düzenlemelerinin güncel oranlarına göre kontrol edilir; aşılırsa reaktif bedel faturalanır.',
 kaynak: 'EPDK reaktif enerji düzenlemeleri; temel elektrik formülleri'},
{id: 'sorti', alan: 'elektrik', anahtar: ['sorti', 'linye', 'buat', 'desant', 'kolon'], baslik: 'Şantiye terimleri: sorti, linye, buat, desant, kolon',
 metin: 'Sorti: buattan bir prize, anahtara ya da armatüre giden tesisat hattı (birim fiyatlarda "sorti" olarak ölçülür). Linye: sigortadan çıkıp buatlara giden besleme hattı. Buat: bağlantı (ek) kutusu. Desant: tavandan/duvardan anahtar veya prize inen dikey boru-kablo hattı (TOKİ ve şantiye dilinde). Kolon hattı: sayaç panosundan daire panosuna giden besleme. Kasa: sıva altı anahtar/priz kutusu.',
 kaynak: 'Çevre, Şehircilik ve İklim Değişikliği Bakanlığı elektrik tesisatı birim fiyat tarifleri; şantiye uygulaması'},
{id: 'konut-sorti', alan: 'elektrik', anahtar: ['priz sayısı', 'aydınlatma sortisi', 'daire', 'konut'], baslik: 'Konutta priz ve aydınlatma sayısı (uygulama)',
 metin: 'Her odada en az bir aydınlatma sortisi bulunur. Yaygın uygulama: salon 4–6 priz, yatak odası 3–4, çocuk odası 3, mutfak tezgâh üstü 3–4 priz + buzdolabı, fırın, bulaşık ve çamaşır makinesi için ayrı prizler (büyük yüklerde ayrı linye), banyoda kurallara uygun 1 priz, antre 1. Kesin sayı proje ve idare şartnamesine göre belirlenir; TOKİ projelerinde tip daire listesinden alınır.',
 kaynak: 'Uygulama teamülü; idare şartnameleri (kesin değer değildir)'},
{id: 'yildirim', alan: 'elektrik', anahtar: ['yıldırımdan korunma', 'paratoner'], baslik: 'Yıldırımdan korunma',
 metin: 'Risk analizine göre koruma seviyesi seçilir; Faraday kafesi veya aktif paratoner sistemleri kullanılır. İniş iletkenleri ve topraklama sürekli olmalı, topraklama direnci genellikle 10 Ω altında tutulur. Ölçüm ve periyodik kontroller yetkili kişilerce yapılır.',
 kaynak: 'TS EN 62305 serisi; Elektrik Tesislerinde Topraklamalar Yönetmeliği'},
{id: 'beton', alan: 'insaat', anahtar: ['beton', 'beton sınıfı', 'beton hacmi'], baslik: 'Beton sınıfı ve hacim',
 metin: 'Betonarme yapılarda kullanılacak en düşük beton sınıfı C25/30\'dur. Hacim = uzunluk × genişlik × yükseklik (m³); döşeme, kiriş ve kolonlar ayrı ayrı hesaplanır. Sipariş verirken pompa ve kayıplar için %2–3 pay bırakılır. Küp/silindir numuneleri alınır, kür (sulama) en az 7 gün sürdürülür.',
 kaynak: 'Türkiye Bina Deprem Yönetmeliği 2018; TS EN 206; TS 500'},
{id: 'donati', alan: 'insaat', anahtar: ['donatı', 'demir ağırlığı', 'nervürlü'], baslik: 'Donatı (demir) ağırlığı',
 metin: 'Nervürlü çelik birim ağırlığı: kg/m = d² / 162 (d mm). Ör.: Ø8 0,395; Ø10 0,617; Ø12 0,888; Ø14 1,208; Ø16 1,578; Ø20 2,466 kg/m. Toplam = birim ağırlık × uzunluk × adet. Betonarmede B420C ve B500C sınıfları kullanılır.',
 kaynak: 'TS 708; Türkiye Bina Deprem Yönetmeliği 2018'},
{id: 'pis-su', alan: 'mekanik', anahtar: ['pis su', 'eğim', 'atık su'], baslik: 'Pis su tesisatı eğimi',
 metin: 'Yatay pis su borularında eğim genellikle %1–%2 arasında tutulur (çapa göre); çok düşük eğim tıkanmaya, çok yüksek eğim katıların geride kalmasına yol açar. Kolonlar havalık ile çatıya kadar uzatılır, temizleme kapakları konur.',
 kaynak: 'TS EN 12056 serisi; mekanik tesisat uygulama teamülü'},
{id: 'temiz-su', alan: 'mekanik', anahtar: ['temiz su', 'basınç testi'], baslik: 'Temiz su tesisatı basınç testi',
 metin: 'Tesisat kapatılmadan önce, genellikle işletme basıncının 1,5 katı (çoğu konutta 10–15 bar) ile en az birkaç saat test edilir; basınç düşüşü olmamalıdır. Test değeri ve süresi boru malzemesine ve şartnameye göre belirlenir.',
 kaynak: 'TS EN 806 serisi; idare şartnameleri'},
{id: 'kdv', alan: 'finans', anahtar: ['kdv tevkifat', 'stopaj', 'hakediş'], baslik: 'Hakedişte KDV, tevkifat ve stopaj',
 metin: 'KDV genel oranı %20. Yapım işlerinde (belirli alıcılara) KDV tevkifatı 4/10 uygulanır: alıcı KDV\'nin 4/10\'unu kendisi beyan eder, kalan 6/10 faturayı kesene ödenir. Yıllara yaygın inşaat ve onarım işlerinde hakediş üzerinden gelir/kurumlar vergisi stopajı kesilir (güncel oranı mali müşavirle teyit edin). Tevkifat oranları ve alıcı kapsamı KDV Genel Uygulama Tebliği\'ne göre değişebilir.',
 kaynak: 'KDV Genel Uygulama Tebliği; Gelir Vergisi Kanunu 94. madde (güncel oranlar teyit edilmeli)'},
{id: 'teminat', alan: 'ihale', anahtar: ['teminat', 'geçici teminat', 'kesin teminat'], baslik: 'Kamu ihalelerinde teminat',
 metin: '4734 sayılı Kanuna göre geçici teminat teklif edilen bedelin %3\'ünden, kesin teminat ihale bedelinin %6\'sından az olamaz (ihale dokümanında farklı düzenleme varsa ona bakılır). Teminat mektubu, nakit veya devlet iç borçlanma senetleri kabul edilir.',
 kaynak: '4734 sayılı Kamu İhale Kanunu; 4735 sayılı Kamu İhale Sözleşmeleri Kanunu'},
{id: 'sinir-deger', alan: 'ihale', anahtar: ['sınır değer', 'aşırı düşük teklif'], baslik: 'Yapım işlerinde sınır değer',
 metin: 'Yaklaşık maliyetin %40–%120 aralığındaki teklifler alınır, ortalaması (Tort1) ve standart sapması (σ) bulunur; Tort1 ± σ içindeki tekliflerin ortalaması Tort2. C = Tort2 / YM. K katsayısı: C < 0,60 ise K = C; 0,60 ≤ C ≤ 1,00 ise K = (3,2·C − C² − 0,6) / (C + 1); C > 1,00 ise K = 1. Sınır değer = K · Tort2 / (N · C); N: bina işlerinde 1,00, diğer yapım işlerinde 1,20 (güncel tebliğe göre teyit edin). Hesabı uygulama yapar.',
 kaynak: 'Yapım İşleri İhaleleri Uygulama Yönetmeliği; Kamu İhale Genel Tebliği (sınır değer)'},
{id: 'pursantaj', alan: 'hakedis', anahtar: ['hakediş', 'pursantaj', 'götürü bedel'], baslik: 'Pursantaj ile hakediş',
 metin: 'Götürü bedel işlerde her imalatın işin tamamı içindeki payı (pursantaj) belirlenir: katsayı = bölüm payı × grup payı; birim fiyat = katsayı × götürü bedel; imalat tutarı = gerçekleşen yüzde × birim fiyat. Bu dönem hakedişi = kümülatif − önceki hakedişler. Uygulamada Şantiye → İlerleme → Detaylı tablo bu hesabı yapar.',
 kaynak: 'Yapım İşleri Genel Şartnamesi; idarelerin pursantaj cetvelleri'},
];

const kucuk = s => String(s || '').toLocaleLowerCase('tr');
// soruyu sözlükle zenginleştir ve kartları puanla
export function terimler(metin){
  const t = new Set(); for (const [rx, ad] of SOZLUK) if (rx.test(metin)) t.add(ad); return [...t];
}
export function ara(metin, ek = [], alan = '', n = 4){
  const q = kucuk(metin), T = new Set([...terimler(metin), ...ek.map(kucuk)]);
  const puan = K => {
    let p = 0;
    for (const a of K.anahtar){ if (T.has(a)) p += 6; else if (q.includes(a)) p += 3; }
    for (const w of kucuk(K.baslik).split(/[^a-zçğıöşü0-9]+/).filter(x => x.length > 3)) if (q.includes(w)) p += 1;
    if (alan && K.alan === alan) p += 1;
    return p;
  };
  return KARTLAR.map(K => [puan(K), K]).filter(([p]) => p >= 3).sort((a, b) => b[0] - a[0]).slice(0, n).map(([, K]) => K);
}
export const SEMALAR = ['adi', 'komutator', 'vaviyen', 'aravaviyen', 'priz', 'kacak', 'yildizucgen'];
