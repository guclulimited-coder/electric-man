# ŞantiyeX bağımsız kod ve davranış denetimi

Tarih: 20 Aralık 2026. İncelenen ana dal: `28bb448f57299436159216bd71b687c2351758af`.
Düzeltme dalı: `codex/santiyex-denetim`. Sınanan kod: `20e24596145f407ee60365e91ca861fffbfbb087`.

Ana dala, canlı sisteme, TestFlight'a veya mağazaya yükleme yapılmadı. Bu rapor kaynak kodu, otomatik davranış sınamaları ve derleme sonuçlarını birbirinden ayırır. Fiziksel iPhone'daki 1.0.8 çökmesi yeniden üretilemedi; cihaz çökme kaydı ve yüklü binary'nin kaynak SHA'sı mevcut değil. Projedeki sürüm numarası tek başına TestFlight binary'sinin hangi kaynak koddan üretildiğini kanıtlamaz.

## Öncelik sonucu

Ana daldaki ses düzeltmesi faydalı, ancak yeterli değil. Özellikle izin yarışı, başarısız motor başlangıcından sonra yeniden bağlama ve paylaşılan ses tamponu riskleri kalıyordu. Düzeltmeler derlendi; gerçek mikrofon ve Bluetooth geçişleriyle cihaz doğrulaması hâlâ gerekli.

Aşağıdaki satırlar **inceleme başlangıcındaki ana dal sürümüne** aittir; düzeltmelerden sonra satır numaraları kayabilir. P1: yüksek etki; P2: normal öncelik. “Yeniden üretim” sütunu otomatik olarak çalıştırılanlarla cihazda uygulanması gereken adımları açıkça ayırır.

## Önem sırasına göre bulgular ve düzeltmeler

| No / önem | Dosya ve satır | Neden ve etki | Yeniden üretim / kanıt | Uygulanan düzeltme |
|---|---|---|---|---|
| 1 / P1 | `ios/HizirUsta/TelsizSes.swift:47–52, 69–77` | Motor başlangıcı başarısız olunca `hazir` false kalırken player node bağlanmış olabilir; tekrar deneme yeniden attach yapar. Yalnız input outputFormat >0 kontrolü, donanım giriş/çıkışının kullanılabilirliğini ve dönüştürücünün başarısını doğrulamaz. AVAudioEngine assertion/exception riski. | Statik tespit. Cihazda mikrofon/ses yolu kullanılamazken başlat; sonra yolu düzeltip tekrar bas. Bluetooth bağlantısını değiştirerek tekrarla. Gerçek crash stack olmadığı için 1.0.8'in kesin kök nedeni olarak sunulamaz. | Node bağlanması ve motorun çalışması ayrı durumlar oldu. Donanım giriş ve çıkış biçimleri, sonlu/pozitif hızlar, kanal sayıları ve converter doğrulanıyor. Tap'e eski biçim zorlanmıyor. |
| 2 / P1 | `ios/HizirUsta/TelsizSes.swift:15, 76–101` | Ses callback'i tamponu append/remove ederken ana iş parçacığı aynı tamponu temizleyebiliyor. Dönüştürücü de yeniden başlangıçta değişebiliyor. | Statik iş parçacığı yarışı. Cihazda hızlı bas/bırak, arka plana geçiş ve ses yolu kesilmesi; Thread Sanitizer ile ayrıca doğrulanmalı. | Tampon ve converter her kayıt oturumunun callback closure'ında tutuluyor; ana iş parçacığı aynı mutable tamponu değiştirmiyor. Eski callback'ler oturum numarasıyla eleniyor. |
| 3 / P1 | `ios/HizirUsta/TelsizSes.swift:55–62`; `www/telsiz.mjs:31–43, 158–172` | Mikrofon izni beklenirken bırakılan PTT için geç gelen izin sonucu yeniden kayıt başlatabilir; eski başlatma sonucu yeni oturumu durdurabilir. | Tarayıcı izin sonucunu geciktir, bırak, sonra izin yanıtını döndür. Yeni davranış sınaması geç gelen stream'in kapandığını doğrular. Native izin yarışı kod incelemesi/derleme ile değerlendirildi. | Native ve tarayıcı oturum kimlikleri, iptal kontrolü, geç stream kapatma ve eski sonuçları eleme eklendi. Tekrarlı başlatma korunuyor. |
| 4 / P1 | `santiyex-sunucu/worker.mjs:657–660` | Denetçi cevabı uygunsuz bulduğunda süre yetmezse cevap korunuyor; düzeltme boş dönerse `c = ilk` ile reddedilmiş taslak geri dönüyor. | Sahte model sağlayıcısı önce taslak, sonra uygun=false, ardından düzeltme hatası döndürür. Handler davranış sınaması eklendi ve geçti. | Reddedilmiş taslak önce temizleniyor. Düzeltilemezse kullanıcıya başarısızlık dönüyor; reddedilen taslağa geri dönüş ve kota tüketimi yok. Bu değişiklik tüm model cevaplarının mühendislik doğruluğunu garanti etmez. |
| 5 / P1 | `www/hesap2.mjs:4` | `yukari`, istenen değer katalog üst sınırını aşınca en büyük mevcut elemanı seçiyor; gereksinimden küçük ekipman normal sonuç gibi gösterilebiliyor. | Katalog sınırını aşan yük ve geçersiz/sıfır güç faktörüyle hesapla. Yeni sınır testleri geçti. | Sonlu/pozitif girdi ve katalog kapasite kontrolü; kapasite aşımında açık hata, yetersiz elemanı sonuç olarak sunmama. |
| 6 / P1 | `www/asistan.mjs:75–87` | Timeout başlıklar geldikten sonra kapatılıyor, JSON gövdesi takılırsa bekleme sonsuz olabilir. Geç cevap başka sekmenin içeriğini asistan ekranıyla değiştirebilir. | Başlıkları hemen, gövdeyi gecikmeli döndür; veya soru gönderip başka sekmeye geç. Dört tarayıcı/kip koşumunda hedefli davranış sınamaları geçti. | Timeout gövde okumasını da kapsıyor ve finally'de temizleniyor. Cevap saklanıyor, yalnız asistan hâlâ görünürse ekran yenileniyor; kota görünümü de aynı kontrolü kullanıyor. |
| 7 / P1 | `android/app/src/main/java/com/tusneldax/hizirusta/TelsizSes.java:52–82` | Eski okuyucu thread yalnız ortak `kayitta` değerine bakıyor; hızlı yeniden başlatma eski döngüyü canlı tutabilir. Hatalı read devamlı dönerek CPU tüketebilir. Başlatma hatalarında kaynaklar bırakılmıyor. | Statik tespit. Android'de hızlı PTT tekrarları ve mikrofon açma/read hatası enjekte edilerek cihaz sınaması yapılmalı. | Başlat/durdur senkronizasyonu, nesil numarası, geç callback engeli, read hatasında çıkış ve başarısız başlatma kaynak temizliği. Android SDK ile sınıf derlendi; tam APK/cihaz sınaması yapılmadı. |
| 8 / P2 | `www/telsiz.mjs:28, 49, 58, 62, 275` | Native promise hataları yakalanmıyor; kayıt sırasında yeniden çizim basılı düğmenin DOM düğümünü değiştirebilir. Parse hatası da mesaj callback'inden dışarı çıkabilir. | Bridge çağrısını reddet; geç ses callback'i gönder; basılıyken kanal olayı üret. Beş yeni ses katmanı sınaması promise/izin/temizlik yollarını doğruladı. DOM/PTT davranışı ayrıca kodla incelendi. | Bridge ve callback hataları yakalanıyor; başarısız izin sonrası alıcı temizleniyor; hatalı mesaj güvenli ele alınıyor. Basılı PTT düğmesi korunuyor; menü/geri geçişi ve native kesinti kaydı sonlandırıyor. |
| 9 / P2 | `www/taramaui.mjs:310–315` | IndexedDB arşiv beklemesinden sonra kullanıcı sekme değiştirmişse tarama kökü artık yok; null üzerinde DOM erişimi. | Arşiv getAll yanıtını geciktirip sekme değiştir. Hedefli WebKit ve Chromium sınamaları geçti. | Async işlem öncesi kök referansı alınıyor; sonuç geldiğinde aynı kökün görünür olduğu doğrulanıyor. |
| 10 / P2 | `www/ihale.mjs:363` | İnceleme isteğinin timeout'u yok; sunucu bağlantısı veya gövde takılırsa çalışma durumu açık kalabilir. | Yerel sahte uç noktada yanıtı tamamlamama; özgün kodda süre sınırı olmadığı statik olarak doğrulandı. 90 saniyelik uçtan uca bekleme testi bu denetimde çalıştırılmadı. | AbortController ile 90 saniyelik istek+gövde sınırı, finally ile timer temizliği; mevcut hata/çalışma durumuna dönüş. |
| 11 / P2 | `santiyex-sunucu/worker.mjs:536, 664–667` | Boş cevapta başarı yanıtı ve kota tüketimi; tamamlanan çağrılarda timeout timer'ları açık kalıyor. | Tüm sağlayıcıları başarısız döndüren handler sınaması geçti; HTTP503 ve kota yazılmaması doğrulandı. | Boş cevap sayaç batch'inden önce hata oluyor; süreli yardımcı timer'ı finally'de temizliyor. |
| 12 / P2 | `www/index.html:375` | Teklif kalemi silme yolu otomatik kaydetmiyor; son işlem silme olursa yeniden açıldığında kalem geri gelebilir. | Kaydedilmiş sentetik teklifte kalem sil, başka düzenleme yapmadan çıkıp yeniden aç. Kod yolu tespiti; ayrı otomatik kalıcılık sınaması eklenmedi. | Silme sonrası `otoKaydet()` çağrısı eklendi. |
| 13 / P2 | `www/index.html:499, 521` | Puantaj ayı UTC tarihinden, gün ise yerel tarihten alınıyor. İstanbul'da ayın ilk günü 00:00–02:59 arasında önceki ay seçilebilir. | Europe/Istanbul saat diliminde 1 Ocak 00:30. Yeni tarih sınaması geçti. | Yerel takvim yardımcı modülü `www/tarih.mjs`; puantaj ayı ve bugün kontrolü aynı yerel takvimi kullanıyor. |
| 14 / P2 | `sinama/gez.mjs`; `santiyex-sunucu/destek-sinir.test.mjs` | Gezinti sıfır sekme bulduğunda yanlış başarı ihtimali ve testlerin Windows'ta python3 varsayımı. | İlk yerel test turunda Python çalıştırma hatası görüldü; düzeltme sonrası tüm testler geçti. | Gezinti altı sekmeyi zorunlu doğruluyor, dış WebSocket'leri de kapatıyor, onay/koşul düğmelerini dışlıyor. Python seçimi platforma uygun. |

Uygulama yolları tabloda `hizirusta-app/` altında; sunucu yolları depo kökünden verilmiştir.
[Başlangıç kaynak ağacı](https://github.com/guclulimited-coder/electric-man/tree/28bb448f57299436159216bd71b687c2351758af) · [Sınanan düzeltme ağacı](https://github.com/guclulimited-coder/electric-man/tree/20e24596145f407ee60365e91ca861fffbfbb087)

## iPhone telsizinin ayrıntılı değerlendirmesi

- Ana dalda zaten bulunan `0af293309ec4f7f296358e20954b461dfe8a6319` düzeltmesi motoru durdurup tap kuruyor, sonra yeniden başlatıyor; >0 format kontrolü ve bazı kesinti gözlemcileri ekliyor. Bunlar yararlı fakat yukarıdaki yaşam döngüsü ve iş parçacığı açıklarını kapatmıyor.
- **“Motor çalışmadan tap kurulması tek başına hatadır” doğru değil.** Apple'ın kendi örneği tap'i kurup ardından motoru başlatır. İncelenen eski uygulama da motor hazırlığını tap'ten önce çağırıyordu. Gerekli olan geçerli donanım biçimi, uygun graph ve bus başına tek tap.
- `Info.plist:25` içinde `NSMicrophoneUsageDescription` mevcut. Eksik mikrofon açıklaması bu kaynak sürümünde bulgu değil.
- Mikrofon reddi kontrollü başarısızlık olarak dönüyor; reddedilen izin için tap kurulmuyor.
- Public native ses girişleri ana iş parçacığına taşınıyor. Tap callback'inin ses iş parçacığında kalması normal; UI/JS teslimi ana iş parçacığına alınıyor ve oturum kontrolünden geçiyor.
- Tap yalnız kurulduysa kaldırılıyor. Aynı etkin kayda tekrarlı başlatma ikinci tap üretmiyor. Başlatma başarısızlığından sonra yeniden denemede node tekrar attach edilmiyor.
- Ses yolu değişimi, interruption, motor configuration change ve uygulamanın etkinlik kaybında kayıt sonlandırılıyor; JS durumuna kesinti bildiriliyor. Uygulamanın kendi kategori/hoparlör değişimlerini gereksiz kesinti saymamak için ilgili route reason'lar ayrılıyor.
- `AppView.swift` sökülürken ses ve yerel telsiz temizliği eklendi.

Kaynaklar: [Apple installTap](https://developer.apple.com/documentation/avfaudio/avaudionode/installtap(onbus:buffersize:format:block:)), [Apple inputNode](https://developer.apple.com/documentation/avfaudio/avaudioengine/inputnode), [Apple outputNode](https://developer.apple.com/documentation/avfaudio/avaudioengine/outputnode).
Swift `do/catch` her AVAudioEngine Objective-C assertion/exception'ını yakalayan bir kalkan değildir. Ön kontroller riski azaltır; donanım yolu değişirken gerçek cihaz sınaması yine gerekir.

## Altı sekme ve bağlı özelliklerin kapsamı

| Sekme | Okunan / sınanan alan | Sonuç ve sınır |
|---|---|---|
| Ana sayfa | Kartlar ve yönlendirmeler; asistan, telsiz, ihale, keşif/proje/metraj, destek ve bağlı modüller | Gecikmiş asistan yanıtı ve hata yolları düzeltildi. Canlı AI sağlayıcı başarısı/cevap kalitesi doğrulanmadı. |
| Hesaplar | Hesap formları, elektrik ve diğer hesap yardımcıları, sınır girdileri | Mevcut birim sınamaları geçti; katalog kapasite taşması düzeltildi. Bu denetim proje tasarım onayı değildir. |
| Teklif | Kalemler, toplam/iskonto/KDV, kaydetme ve belge akışı | Sayısal sınamalar geçti; silme otomatik kaydı düzeltildi. Fiziksel yazıcı/yerel paylaşım cihazda denenmedi. |
| Tara | Tarama UI, arşiv, PDF/görsel akışı; iOS kamera kodunun statik incelemesi | Ekran değişim yarışı düzeltildi. Gerçek kamera, yüksek çözünürlükte çok sayfa bellek tüketimi ve native tarama ayrıca cihaz testi ister. |
| Puantaj | Ay/gün, personel görünümü ve kayıt yolları | Yerel ay sınırı düzeltildi; İstanbul tarih regresyonu geçti. |
| Firmam | Ayarlar, dil, firma ve ilgili ekranlar | İzole gezinti geçti. Satın alma, kod girme, hesap açma ve koşul onayı çalıştırılmadı. |

Metraj/DXF/ihale hesap testlerinin geçmesi, gerçek DWG dönüştürücü hizmetinin veya canlı EKAP indirme/giriş akışının çalıştığını kanıtlamaz. Hazır metrajı fiyatlama ile DWG'den otomatik metraj çıkarma ayrı yeteneklerdir. Uygulamanın tüm olası girdileri ve cihaz kombinasyonları tüketilmedi; gezinti “her özellik uçtan uca çalışır” belgesi değildir.

## Çalıştırılan sınamalar

[GitHub Actions doğrulama koşumu](https://github.com/guclulimited-coder/electric-man/actions/runs/50645335115)

- `node --test hizirusta-app/tests/*.test.mjs santiyex-sunucu/*.test.mjs`: **106 geçti, 0 başarısız**. Yerel Windows ve Ubuntu CI.
- Android SDK'ya karşı değiştirilmiş `TelsizSes.java` sınıfı `javac` ile derlendi. Tam Android uygulama/Gradle derlemesi yapılmadı.
- iPhone simülatör SDK'sı ile Swift ses dosyası typecheck ve uygulamanın tamamının **imzasız Debug simülatör derlemesi geçti**. Uygulama fiziksel cihazda çalıştırılmadı.
- Yerel Wrangler + yerel D1 şeması + `telsiz-test.mjs`: iki sentetik istemci, konuşma izni/başlangıç, üç ses parçası, geçmiş ve üye olayları geçti. Gerçek mikrofon/ses çözüm kalitesi ölçülmedi.
- `sinama/gez.mjs`: Chromium/WebKit × tarayıcı/native-köprü taklidi; her koşum altı sekme, yakalanmayan JS hata izleme. Güncel sayılar aşağıdadır.
- `sinama/denetim.mjs`: gecikmiş asistan cevabının mevcut ekranı koruması, gövde timeout'unda soru/gönderme durumunun geri gelmesi, tarama arşivinin ekran değişiminden sonra hata üretmemesi. Dört koşumda geçti.
- Dış HTTP ve WebSocket bağlantıları gezintide engellendi. Kullanılan model sonuçları ve belgeler sentetik; gerçek müşteri belgesi depoya eklenmedi.

| Motor | Kip | Sekme | Basış | Yakalanmayan farklı hata |
|---|---|---:|---:|---:|
| Chromium | Tarayıcı | 6 | 311 | 0 |
| Chromium | Uygulama köprüsü taklidi | 6 | 276 | 0 |
| WebKit | Tarayıcı | 6 | 313 | 0 |
| WebKit | Uygulama köprüsü taklidi | 6 | 273 | 0 |

Toplam **1.173 basış, dört koşumda sıfır yakalanmayan farklı hata**. Bu sayım mikrofon donanımı, canlı servis ve cihaz performansı testi değildir.

## Bilerek çalıştırılmayan / erişilemeyen doğrulamalar

- `santiyex-sunucu/sina.sh` olduğu gibi çalıştırılmadı: hesap açma ve kimlik doğrulama bilgisi çıktıları ile dış servis işlemleri içeriyor. Kullanıcının sınırları korunarak birim sınamaları, yerel sağlık ve telsiz entegrasyonu çalıştırıldı.
- `yz-test.mjs` canlı model değerlendirmesi çalıştırılmadı; gerçek hizmet erişimi/sistem anahtarı gerektiriyor. Canlı mühendis cevabının kalitesi ve sağlayıcı erişilebilirliği açık doğrulama alanı.
- Yerelde Playwright paketi yoktu ve ağ kısıtı nedeniyle kurulamadı; gerçek gezinti GitHub CI'da yapıldı. İlk CI ortamı Ubuntu latest uyumsuzluğu verdi; Ubuntu 24.04 sabitlendi, tekrar koşuldu.
- Fiziksel iPhone'da mikrofon kabul/ret, hızlı bas-bırak, Bluetooth/kablolu kulaklık, çağrı kesintisi, kilit/arka plan, tarama ve bellek baskısı henüz sınanmadı.
- Tam Android APK, gerçek push/bildirim, mağaza ödeme/abonelik, yazdırma/paylaşma ve canlı sunucuya bağımlı işlemler onaylanmış sayılmaz.

## Cihazda uygulanacak kısa kabul planı

1. İlk mikrofon isteğinde reddet; uygulama açık kalmalı, tekrar basınca kontrollü açıklama gelmeli.
2. İzin penceresi açıkken PTT'yi bırak; izin sonradan verilse bile kayıt kendi kendine başlamamalı.
3. Normal bas-konuş/bırak işlemini 50 kez tekrarla; takılı mikrofon, ikinci tap, eski ses paketleri veya artan CPU olmamalı.
4. Basılıyken menü/geri, kilit ekranı, uygulama değişimi, telefon kesintisi ve Bluetooth bağla/çıkar dene; kayıt kontrollü bitmeli, yeniden basma çalışmalı.
5. İki gerçek cihazda ses alışverişi ve hoparlör/kulaklık yollarını dinleyerek doğrula.
6. Asistana soru gönderip başka sekmeye geç; geç cevap o sekmeyi değiştirmemeli. Ağ kesilince gönderme düğmesi geri gelmeli.
7. Tarama arşivini açarken sekme değiştir; ardından kamera ile sentetik sayfaları tara, PDF ve paylaşımı doğrula.

Bu plan gelecekteki cihaz doğrulamasıdır; bu denetimde çalıştırılmış sonuç olarak sunulmaz.
