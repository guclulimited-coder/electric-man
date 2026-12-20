# Telsiz: Arkadaşlarım ve Kanallar

20 Aralık 2026 — dal: `codex/telsiz-arkadas`.
Başlangıç: `d24bb85bef4b5d9d1ee1169d10da3c6caf1928d4`.
Son sınanan uygulama kodu: `b5cd99316d2b0db3d39b2a1155903edf4e752777`.

Ana dala, mağazaya, TestFlight'a veya canlı sunucuya yükleme yapılmadı. Yeni hesap açılmadı; gerçek kullanıcı hesabıyla davet gönderilmedi, parola/kart girilmedi ve koşul kabul edilmedi. Davranış sınamaları sentetik hesap verileri ve sahte API/yerel sunucu kullanır.

## Değişen davranış

- Telsizde **Arkadaşlarım / Kanallar** sekmeleri var. Kabul edilmiş arkadaşlar sunucudan alınır; son başarılı liste hesap kimliğine göre cihazda önbelleğe alınır.
- Arkadaşa dokunmak iki kimliğin sıralanmasıyla üretilen aynı birebir kanalı açar ve mevcut davet tablosuna davet bırakır. Bağlantı yenilemeleri tekrar davet üretmez; aynı kişinin 30 saniye içindeki yinelenen daveti birleştirilir.
- Birebir kanala yalnız ilgili iki arkadaş bağlanabilir. Sunucu kısa ömürlü bağlantı bileti, arkadaşlık/engel durumu ve hesap kimliğini doğrular. Kanal adını bilmek tek başına yeterli değildir. Uzun ömürlü hesap anahtarı WebSocket adresine konmaz.
- Davet alıcısı ana sayfadaki **Telsiz davetleri** veya Telsiz → Arkadaşlarım üzerinden davete dokunup aynı kanala katılır. Alıcı katıldıktan sonra açık uygulamada ses gelir. Başka bir konuşma otomatik olarak kesilip yeni kanala geçirilmez.
- Kapalı uygulamaya push gönderilmez. Davet sunucuda mevcut düzenin süresiyle saklanır; kullanıcı açınca listelenir. Ekrandaki açıklama: **“Arkadaşın uygulamayı açınca görür.”**
- Telsiz ekranı görünürken 30 saniyede bir HTTP nabzı gönderilir. Son 90 saniye içindeki nabız “Çevrimiçi”, daha eskisi “Son görülme” olarak gösterilir. Başka ekrana veya arka plana geçince nabız durur. Genel hesap kullanım zamanı çevrimiçi göstergesi olarak kullanılmaz.
- **Arkadaş ekle** paylaşılabilir HTTPS bağlantısı ve cihazda üretilen karekod gösterir. WhatsApp paylaşımı ve kopyalama var. Daveti açan kişi “Arkadaş olarak ekle” dediğinde mevcut sunucu akışı iki tarafı aynı kabul edilmiş ilişkiye ekler. Telefon veya rehber istenmez.
- Kanalın Paylaş düğmesi de davet bağlantısı/karekod verir. Eski “Kodla katıl” seçeneği geriye uyum için kalır. Kanal şifresi davet bağlantısına konmaz; şifreli kanal mevcut şifre ekranını kullanır.
- **Kişi ekle** mevcut arkadaş seçicisini kullanır. Kanal üyelikleri eklemeli olarak sunucuda saklanır; yeniden açılışta üyeler gösterilir. Hesabı olmayan eski istemciler mevcut kodlu kanal akışını kullanmaya devam eder.
- Ana sayfanın altında çevrimiçi arkadaşlar, tüm arkadaşlara geçiş ve bekleyen davetler görünür.
- PTT pointer capture kullanır: parmak düğmenin dışına kaysa da konuşma sürer; kaldırınca/cancel olunca biter. Eski 60 saniyelik otomatik kesme kaldırıldı. Bağlantı kaybı, uygulamanın arka plana geçmesi veya native ses kesintisi kontrollü durdurur.
- Geçmiş kaydının mevcut boyut sınırı korunmuştur; bu değişiklik sınırsız uzunlukta konuşma arşivleme getirmez. Birebir kanallarda kayıt kapalıdır.
- Mikrofon reddi veya bağlantı hatası açık mesaj verir. Yeni arkadaş istemcisi 401 cevabında mevcut hesabı silmez ve otomatik hesap oluşturmaz.
- iOS/Android `santiyex://davet` bağlantısını tanır; web sayfası hazır olana kadar bağlantı teslimi bekler. Yeni metinler mevcut Türkçe esaslı dil sözlüğüne eklenmiştir.

## Şema değişikliği

Dosya: [20261220-telsiz-arkadas.sql](../santiyex-sunucu/migrations/20261220-telsiz-arkadas.sql).

| Tablo | Amaç |
|---|---|
| `telsiz_nabiz` | Hesap kimliği ve son telsiz ekranı etkinliği |
| `telsiz_bilet` | Birebir WebSocket için iki dakikalık bağlantı bileti |
| `telsiz_uye` | Kanal/hesap çiftine göre kalıcı üye listesi |

Bilet bitiş indeksi de eklenir. Geçiş yalnız `CREATE ... IF NOT EXISTS` kullanır; mevcut tabloları/verileri silmez veya yeniden yazmaz. Yeni kurulumlar için aynı ekler `sema.sql` içinde bulunur. İki kez uygulama ve önceki kaydın korunması SQLite sınamasında doğrulanır.

Sunucu uçları:

- `POST /arkadas/telsiz/nabiz`
- `POST /arkadas/telsiz/birebir` — `{hedef, davet}`
- `POST /arkadas/telsiz/uyeler` — `{kanal}`
- Mevcut `GET /arkadas` cevabına `telsizSon` alanı eklenir.
- Mevcut arkadaş kabulü ve `POST /arkadas/telsiz` ekip daveti korunur.

İnceleme sonrası yayın sırasında önce eklemeli şema, ardından sunucu ve istemci birlikte güncellenmeli. Bu iş kapsamında bu yayınların hiçbiri yapılmadı.

## Değişen dosyalar

### İstemci

- `www/telsiz.mjs`: iki sekme, arkadaş entegrasyonu, birebir bağlantı, kalıcı kanal üyeleri, PTT davranışı.
- `www/telsiz-arkadas.mjs`: hesap oluşturmayan API istemcisi, arkadaş görünümü, nabız, davet bağlantısı/karekod ve ana sayfa kutusu.
- `www/topluluk.mjs`: mevcut kişi seçicisine güvenli API bağımlılığı aktarımı ve davet açıklaması.
- `www/index.html`: ana sayfa kutusu, arkadaş seçici bağlantısı ve web davet açılışı.
- `www/davet.html`: paylaşılabilir davet karşılama sayfası; uygulamada aç / tarayıcıda devam et.
- `www/dil.json`: yeni metinlerin İngilizce, Arapça, Rusça ve Almanca karşılıkları.
- `www/vendor/qrcode.js`, `www/vendor/qrcode-LICENSE.txt`: yerel QR üreticisi ve MIT lisansı; karekod üretmek için üçüncü tarafa davet verisi gönderilmez. Kaynak: kazuhikoarase/qrcode-generator, kaynak blob `df13f829bf41f36b82f0ed85751ed3b4c39cfeb8`.

### Native kabuklar

- `ios/HizirUsta/AppView.swift`, `ios/HizirUsta/Info.plist`: davet URL şeması ve JS'ye güvenli aktarımı.
- `android/app/src/main/java/com/tusneldax/hizirusta/MainActivity.java`, `android/app/src/main/AndroidManifest.xml`: sıcak/soğuk açılışta davet aktarımı.
- Önceki mikrofon düzeltmelerinin bulunduğu native ses sınıfları değiştirilmedi.

### Sunucu ve sınamalar

- `santiyex-sunucu/arkadas-telsiz.mjs`, `worker.mjs`, `telsiz.mjs`, `sema.sql`, `migrations/20261220-telsiz-arkadas.sql`.
- `hizirusta-app/tests/telsiz-arkadas.test.mjs`, `santiyex-sunucu/arkadas-telsiz.test.mjs`.
- `hizirusta-app/sinama/gez.mjs`, `sinama/telsiz-arkadas.mjs`, `sinama/karekod.mjs`.
- `.github/workflows/santiyex-arkadas.yml`: yalnız bu dalda, secrets kullanmadan, deploy/signing/upload adımı olmadan test ve debug derlemeleri.

## Doğrulama sonuçları

[Tam CI koşumu](https://github.com/guclulimited-coder/electric-man/actions/runs/50658296493): sekiz işin tamamı başarılı.

- Uygulama ve sunucu birim sınamaları: **117 geçti, 0 başarısız**.
- Yeni 11 arkadaş/şema sınaması ayrıca yerel Windows ortamında geçti.
- Tam Android `assembleDebug` derlemesi geçti; mağaza imzalama/yükleme yapılmadı.
- iPhone simülatör SDK'sında ses sınıfı typecheck ve tam imzasız uygulama derlemesi geçti.
- Yerel Wrangler/D1 üzerinde iki sentetik telsiz istemcisinin mevcut entegrasyon sınaması geçti.
- Arkadaş seçimi, davet/QR, birebir kanal, pointer capture, mikrofon reddi, bırakmada kapanma, eski kayıt korunması, nabız kapsamı ve ana sayfa kısayolu Chromium/WebKit'te geçti.
- Arkadaş ve kanal karekodları bağımsız `jsQR` okuyucusuyla çözüldü; özgün bağlantılarla eşleşti.

| Motor | Kip | Sekme | Basış | Yakalanmayan farklı hata |
|---|---|---:|---:|---:|
| Chromium | Tarayıcı | 6 | 333 | 0 |
| Chromium | Uygulama köprüsü taklidi | 6 | 297 | 0 |
| WebKit | Tarayıcı | 6 | 333 | 0 |
| WebKit | Uygulama köprüsü taklidi | 6 | 297 | 0 |

Toplam **1.260 basış**. Altı sekme ve yeni telsiz alt sekmeleri gezinti sınamasında doğrulanır.

Sınamalar gerçek iPhone/Android mikrofonu, Bluetooth veya iki fiziksel cihazın ses kalitesinin ölçümü değildir. Native kabuklar derlendi; özel URL'nin işletim sistemi üzerinden gerçek cihazda açılması ayrıca denenmelidir. Uygulama/servis yayına alınmadığı için yeni HTTPS davet sayfasının canlıda hazır olduğu iddia edilmez.

## Nasıl denenir?

Otomatik doğrulama:

```sh
node --test hizirusta-app/tests/*.test.mjs santiyex-sunucu/*.test.mjs
cd hizirusta-app
npm install --ignore-scripts --no-save playwright@1.58.2 jsqr@1.4.0
npx playwright install chromium webkit
node sinama/gez.mjs chromium tarayici
node sinama/gez.mjs webkit uygulama
node sinama/telsiz-arkadas.mjs chromium
node sinama/telsiz-arkadas.mjs webkit
node sinama/karekod.mjs
```

CI her iki motoru her iki kipte çalıştırır. Gezinti dış HTTP/WebSocket erişimini kapatır; hedefli arkadaş sınaması sentetik veriler kullanır. Sunucu işi yerel D1 ve yerel Wrangler üzerinde çalışır; yeni uzak hesap açmaz.

İnceleme ortamında iki mevcut deneme hesabıyla cihaz kabul adımları:

1. Arkadaş ekle → bağlantı/karekod. Diğer cihazda aç → Arkadaş olarak ekle. İki listede de karşı tarafın göründüğünü kontrol et.
2. Telsiz ekranını açık tut: 30 saniyelik yenilemede çevrimiçi; ekrandan çıkıp 90 saniyeyi geçince son görülme.
3. Arkadaşa dokun; karşı cihazda bekleyen davete dokun. İki cihazın aynı birebir kanala girdiğini ve yalnız birbirini duyduğunu kontrol et.
4. Basılı tut, parmağı düğme dışına kaydır, 60 saniyeyi geçir, sonra kaldır. Mikrofon bırakmada kapanmalı. İzin reddinde mesaj ve tekrar deneme çalışmalı.
5. Eski ekip kanalını aç; arkadaş listesinden Kişi ekle ve kanal bağlantısını paylaş. Uygulamayı yeniden açınca kanal ve üye listesi korunmalı.
6. Alıcı kapalıyken davet gönder: push beklenmemeli; yeniden açınca davet görünmeli.
7. iPhone ve Android'de uygulama kapalı/açıkken davet sayfasındaki “Uygulamada aç” bağlantısını dene; eski dosya açma/paylaşma akışı da çalışmalı.

Canlı HTTPS davet adresi `https://electricman.tusneldax.com/hizirusta/davet.html` olarak hazırlanmıştır. Bu dosya senin yayın sürecinde aynı dizine konmalı; uygulamayı açma seçeneği yeni native derlemeyi gerektirir.
