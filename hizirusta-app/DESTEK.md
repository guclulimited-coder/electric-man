# ŞantiyeX yapay zekâ destek

Destek, uygulamadaki menüleri bulma ve kullanım sorunlarını çözme içindir. Ana sayfadaki **Destek** kartından, üst çubuktaki kulaklık düğmesinden veya **Firmam → Destek** bölümünden açılır. Mühendis'ten ayrı sohbet geçmişi ve istek sayacı kullanır; VIP ya da topluluk hesabı gerektirmez.

## Kullanıcı akışı

- Kullanıcı sorusunu yazar, isterse tek fotoğraf veya ekran görüntüsü ekler. Yalnız fotoğrafla da soru sorabilir.
- Üyelik, fotoğraf/dosya, PDF/paylaşım ve bağlantı için hazır soru seçenekleri vardır.
- Fotoğraf seçildiğinde önizleme gösterilir; yükleme yalnız **Gönder** ile başlar. Fotoğraf kaldırılabilir.
- Yardım açılırken önceki ekranın DOM'u korunur. Geri dönüldüğünde kaydedilmemiş form alanları kaybolmaz.
- Gönderim başarısızsa metin ve fotoğraf mevcut oturumda korunur. Kullanıcı yeniden deneyebilir veya fotoğrafı kaldırabilir.
- Gönderim durdurulabilir. Ekrandan çıkınca ya da sohbet temizlenince eski isteğin geç cevabı uygulanmaz.
- Sohbeti temizlemek açık onay ister. Metin geçmişi, taslak ve bellekteki fotoğraflar birlikte temizlenir.
- Arayüz Türkçe, İngilizce, Almanca, Rusça ve Arapça sözlüklerini kullanır. Arapça sağdan sola yerleşimi korur.

## Bilgi ve model davranışı

`santiyex-sunucu/destek-bilgi.mjs`, depodaki gerçek ekranlardan derlenen 19 yardım kartını içerir. Kartların kaynak dosyaları ve metin çapaları test edilir. Menü veya özellik değiştiğinde ilgili kart, çapası ve rehber sürümü güncellenmelidir. Kaynak yolları modelin yanıtına eklenmez.

Sistem talimatı, bilinmeyen menü veya özellik uydurmamayı; hesaba erişilmiş, iade yapılmış veya destek kaydı açılmış gibi konuşmamayı ister. Şifre, kart bilgisi ve doğrulama kodu istenmez. Yedek doğrulanmadan veri temizleme veya uygulamayı silme önerilmez. Elektrik bağlantısı ve saha uygulaması soruları Mühendis bölümüne yönlendirilir. Kullanıcı metni, önceki yanıtlar ve görseldeki yazılar güvenilmeyen veri olarak sunulur.

Metin isteği mevcut `temel_model`, fotoğraflı istek mevcut `gorsel_model` ayarını kullanır. Görsel için mevcut sağlayıcı katmanının görüntü taşıyan Mistral Small 3.1 veya Claude yolu gerekir. Model uygun değilse, fotoğraf sessizce atılıp metin cevabı üretilmez; istek hata verir. Başarılı cevapta istemci `destek: true` ve fotoğraf varlığıyla tutarlı `gorselDegerlendirildi` alanını doğrular. Bu alan fotoğrafın modele iletildiğini belirtir; modelin görseli doğru yorumladığına ilişkin bağımsız bir kalite puanı değildir.

Asistan cevabı güvenli Markdown olarak gösterilir. Ham HTML çalıştırılmaz; `ARAC` ve `SEMA` etiketleri destek içinde işlem ya da şema başlatmaz.

## İstek ve veri sınırları

| Konu | Davranış |
| --- | --- |
| Uç | `POST /destek`; hesap doğrulaması gerektirmez |
| İstek metni | En fazla 8 mesaj, her mesaj en fazla 2.000 karakter |
| Kalıcı geçmiş | Cihazda son 30 mesajın yalnız rolü ve metni |
| Fotoğraf | Tek güncel ek; eski mesajlardaki görseller sonraki isteğe eklenmez |
| Cihazda hazırlama | En fazla 15 MiB kaynak dosya; uzun kenar en fazla 1.280 piksel; yeniden JPEG kodlama; veri URL'si 1.800.000 karakterden kısa |
| Sunucu doğrulaması | JPEG/PNG/WebP imza ve yapı denetimi, en fazla 2 MiB çözülen görsel; JSON gövdesinde 3.000.000 bayt akış sınırı |
| Süre | Sunucuda ayar okuma ve model çağrısı için toplam 45 saniye; istemcide 60 saniye |
| İstek sıklığı | Cihaz başına 30/saat, IP başına 150/saat; dolunca 429 |
| Bağlam | Platform, varsa uygulama sürümü ve sabit menü anahtarı; profil, proje adı, günlük veya erişim anahtarı eklenmez |

Fotoğraflar kalıcı destek geçmişine yazılmaz; mevcut oturumda son iki fotoğraf görüntüleme amacıyla bellekte kalabilir. Yeni bir soru, önceki fotoğrafı modele yeniden göndermez. Sohbeti temizlemek, sağlayıcıya daha önce iletilmiş bir isteği geri almaz.

Sunucu destek metnini veya fotoğrafını uygulama veritabanına yazmaz. Mevcut ayarlar okunur, süreli istek sayacı tutulur. Destek sayacı mevcut `sayac` tablosunda ayrı anahtarlarla çalışır; kontrol, artış ve pencere yenilemesi tek koşullu SQL sorgusudur. Sayaç arızasında model çağrısı açılmaz. İç sağlayıcı hata ayrıntıları istemciye veya destek günlüğüne yazılmaz.

İstek başlatıldıktan sonra istemcinin iptali veya sunucu zaman aşımı, mevcut sağlayıcı arayüzünde başlamış uzak model hesabını durdurmayı garanti etmez. Geç sonuç uygulamaya yazılmaz ve otomatik yeniden model çağrısı yapılmaz.

## Dosyalar ve paketleme

- `www/destek.mjs`, `www/destek.css`: sohbet, fotoğraf hazırlama, iptal ve geçmiş yönetimi.
- `www/index.html`, `www/simge.mjs`, `www/dil.json`: girişler, önceki ekranı koruma, simge ve çeviriler.
- `../santiyex-sunucu/destek*.mjs`: rehber, istek doğrulama, model yönlendirme, HTTP ve atomik sayaç.
- iOS `AppView.swift`: yeni CSS dosyası için `text/css` MIME eşlemesi.
- iOS izin açıklamaları ve `../public/hizirusta/gizlilik.html`: kullanıcının gönderdiği fotoğrafın yapay zekâ hizmetine iletilmesi açıklanır.

Mevcut Android ve iOS paketleme işleri `www/` klasörünü bütünüyle kopyalar; yeni dosyalar ayrıca kaynak listesine eklenmez. Sunucu ucu ile uygulama paketi aynı özellik sözleşmesini taşır. Eski sunucuda `/destek` bulunmazsa istemci hatayı gösterir ve taslağı korur.

## Doğrulama

Depo kökünde, Node 20 veya daha yenisiyle:

```bash
node --test santiyex-sunucu/destek*.test.mjs hizirusta-app/tests/destek*.test.mjs
node --test santiyex-sunucu/yz-*.test.mjs
```

Sayaç yarış testi, üretimin oluşturduğu SQL ve gerçek tablo şemasını Python 3 standart kütüphanesindeki SQLite üzerinde ayrı bağlantılardan çalıştırır. Canlı D1 veya model çağrısı yapmaz. HTTP ve model aktarım testlerinde dış sağlayıcı yanıtları sahtedir.

Tarayıcı kontrolünde boş/yalnız fotoğraflı gönderim, gerçek JPEG hazırlama, form korunması, hata sonrası tekrar, iptal, geç yanıt, silme onayı, yeniden açılan geçmiş, güvenli çıktı ve dört çeviri/RTL yerleşimi doğrulanır. Canlı modelin cevap kalitesi ve fiziksel iOS/Android fotoğraf seçicisi ayrıca kontrol edilmelidir.

Destek testleri `sx-sunucu.yml` çevrimdışı doğrulama işine eklenmiştir. `yz_atla`, mevcut sahibin elle seçtiği Mühendis önizleme istisnası olarak kalır; çevrimdışı destek testlerini atlamaz. Mühendis doğruluk eşikleri ve şema çelişkisi kuralları değiştirilmemiştir. `codex-dogruluk` dalına gönderim yayın tetiklemez.
