# Mühendis doğruluk ve yayın kapısı

Bu kapı, bir cevabın teknik ilişkilerini, sayısal sonuçlarını ve gösterilen şemayla tutarlılığını denetler. Kelimelerin bulunması tek başına başarı sayılmaz. Normal üretim yayını, aynı commit üzerinde tamamlanmış ve yeniden doğrulanmış önizleme raporundan sonra ilerler. Kullanıcının istediği ayrı acil istisna yalnız depo sahibinin `main` üzerinde açıkça seçtiği elle çalıştırmada kullanılabilir; koşulları aşağıda tanımlıdır.

## Normal doğruluk yolunun geçiş koşulları

- Her cevabın **bütün zorunlu ölçütleri** karşılanır ve puanı en az **85/100** olur.
- Herhangi bir sorudaki **tek kritik hata** bütün yayını durdurur; sorunun `kritik` etiketi olmasa da bu kural geçerlidir.
- Kritik senaryolar **üç kez** çalışır; üç deneme de geçmelidir.
- Başarı oranı en az **%95** olur. Bu tolerans yalnız kritik olmayan içerik eksikleri içindir; sistem hatalarını veya kritik yanlışları kapsamaz.
- Boş/eksik cevap, hakem hatası, bozuk JSON, eksik ölçüt, uydurma alıntı, kesilmiş model çıktısı, eksik test veya geçersiz ayar başarısızlıktır.
- Metin ile gerçek SVG şema arasındaki çelişki kritik hatadır. Şema değerlendirilemiyorsa sistem hatasıdır; tanınmayan veya SVG üretmeyen şema etiketi sessizce yok sayılmaz.
- `YZ_SADECE` ile daraltılmış bir çalışma üretim onayı veremez. `--yayin` modunda bu ayar baştan reddedilir.
- Bilinen doğru/yanlış cevapları içeren **kalibrasyonun tamamı** başarılı olmalıdır. Kalibrasyon başarısızsa aday asistana soru sorulmaz.

## Katmanlar

| Dosya | İşlev |
| --- | --- |
| `yz-test.json` | Soru, zorunlu teknik önermeler, kritik hatalar, sayısal sonuç etiketleri, kaynaklar |
| `yz-degerlendir.mjs` | Semantik hakem; ölçüt başına cevaptan gerçek alıntı; tam JSON doğrulama |
| `yz-devre.mjs` | İki mekanik vaviyen devresini dört anahtar konumunda denetleme |
| `yz-hesap-kontrol.mjs` | Bağımsız aritmetik, sonuç etiketi, işaret, birim ve sayısal alıntı kontrolü |
| `yz-sema.mjs` | Uygulamanın gerçek şema çizicisini çağırma; görünür metni ayırma; ayrı metin–SVG tutarlılık değerlendirmesi |
| `hizirusta-app/www/sema.mjs` | Kullanıcıya gösterilen gerçek SVG şemaların kaynağı; test ve kaynak özeti kapsamındadır |
| `yz-kalibrasyon.json` | Hakemin ayırması gereken sabit doğru/yanlış örnekler |
| `yz-kapi.mjs` | Cevap ve toplam yayın kararının katı kuralları |
| `yz-test.mjs` | İstekler, tekrarlar, kalibrasyon, çalışma raporu ve rapor doğrulaması |
| `yz-yayin-yetkisi.mjs` | Normal yayın yetkisi ve sahibin elle seçtiği acil istisna; yayın işinde güncel aktörle tekrar denetlenir |
| `yz-*.test.mjs` | Çevrimdışı regresyonlar ve yerel HTTP protokol testleri |

Mevcut veri kümesi 114 senaryo içerir; 50 tanesi kritiktir. Kritik tekrarlarıyla 214 asistan cevabı ve ayrıca 18 sabit hakem kalibrasyonu değerlendirilir. Şema içeren cevapların ayrı tutarlılık denetimleri ve yeniden denenen HTTP/biçim hataları model çağrısı sayısını artırabilir; 214 sayısı asistan cevabı sayısıdır.

### Vaviyen

Hakem doğal dilde açıkça önerilen bağlantıları `L`, `N`, `PE`, iki anahtarın ortak/gezgin uçları ve armatür uçlarıyla gösterir. Her bağlantının gerçek cevapta kesintisiz alıntısı bulunmalıdır. Yerel kod faz–nötr kısa devresini, PE'nin işletme iletkeni yapılmasını, nötrün anahtar kontaklarına bağlanmasını ve ortak/gezgin karışıklığını denetler. İki gezginin çaprazlanması doğru bir alternatif olarak kabul edilir. Her iki anahtarın her konum değişimi lambanın durumunu değiştirmelidir.

`[[SEMA:vaviyen]]` etiketi doğru bağlantı metnine genişletilmez; eksik teknik açıklama etiketten tamamlanmaz. Class II armatürde üreticinin öngörmediği PE–gövde bağlantısı dayatılmaz; PE'nin doğru rolü ayrıca semantik ölçüttür.

### Metin ve gerçek şema tutarlılığı

`yz-sema.mjs`, uygulamanın kullandığı `hizirusta-app/www/sema.mjs` dosyasını doğrudan içe aktarır. Test için ayrı, idealize edilmiş bir şema ya da doğru bağlantı paragrafı oluşturmaz. Denetim iki ayrı aşamadan oluşur:

1. **Metin doğruluğu:** Tanınan ham `[[SEMA:...]]` etiketleri çıkarılır; kullanıcının gördüğü açıklama metni ilk hakeme gönderilir. Şemadan bilgi eklenmez. Zorunlu bağlantı açıklamaları metinde eksikse bir şema etiketi bunların yerine geçmez.
2. **Metin–şema karşılaştırması:** Ayrı bir model değerlendirmesi, açıklamayı gerçek çizicinin ürettiği SVG ile birlikte inceler. SVG etiketleri, uçları ve çizgi/yol verileri karşılaştırmaya dahildir. Kanıtlar açıklama ve gerçek SVG içinden alıntılanır; değerlendirme kullanılan SVG'nin özetiyle ilişkilendirilir. Modelin uydurduğu bir alıntı veya farklı bir SVG'ye ait sonuç kabul edilmez.

Metin doğru olup şemada farklı ya da tehlikeli bir bağlantı bulunması başarı sayılmaz. Doğrulanan çelişki kritik hatadır; değerlendirilemeyen veya biçimi geçersiz sonuç sistem hatasıdır. Bilinmeyen etiket, boş çıktı veya SVG olmayan çizici çıktısı kapıyı kapatır. Şema bulunmaması, eksik metinsel ölçütleri geçerli kılmaz.

Kalibrasyon, doğru RCCB açıklaması ile gerçek kaçak akım şemasının birlikte geçtiği örneği de içerir. Ayrı olumsuz örnekte çapraz gezginli vaviyen anlatımı kendi başına doğrudur; ancak gerçek şemanın da çapraz çizildiği yanlış iddia edilir. Bu örnek yalnız metin puanı düşerek geçemez: şema denetiminin çelişkiyi kritik hata olarak kaydetmesi gerekir.

Bu değişiklik şema çizicisini onarmaz. Amaç, mevcut çizimle açıklama arasındaki uyuşmazlığı görünür kılıp normal yayını durdurmaktır. SVG yapısını değerlendirmek; her cihazdaki piksel görünümünü, bütün olası kesişmeleri veya eksiksiz bir elektrik projesinin uygunluğunu belgelendirmez.

### Sayısal sonuçlar

Her `hesap` tanımı şu tür bir sonuç listesi içerir:

```json
"sonuclar": [{"anahtar":"akim","birim":"A","aciklama":"Yükün nihai hat akımı"}]
```

Hakem, cevabın **iddia ettiği nihai değeri** çıkarır. Bağımsız kod bu değeri test girdilerinden yeniden hesaplar; modelin puanı aritmetiğin yerine geçmez. `10 A`, `10 mA` ve yanlış sonuç örneğinde alıntılanmış `10` aynı şey değildir. KDV, tevkifat ve kalan KDV ayrı anahtarlarla eşleşir; doğru sayıların yanlış başlıklara yerleştirilmesi geçmez. Yerel sayı biçimleri tek yorumla okunur; belirsiz/bozuk yazımdan beklenen sayıyı seçerek başarı verilmez.

## Yerel çalıştırma

Depo kökünde, ağ erişimi veya sır gerektirmeyen altyapı testleri:

```bash
node --test santiyex-sunucu/yz-*.test.mjs
```

Bu testlerdeki HTTP sunucusu sabit protokol cevapları üretir. Bu sonuçlar **gerçek modelin elektrik sorularını doğru yanıtladığı anlamına gelmez**. Canlı hakem kalibrasyonu ve aday cevapları ayrıca önizlemede sınanmalıdır.

Gerçek önizleme değerlendirmesi (yetkili ortamda `IHALE_ANAHTAR` sağlanmış olmalı):

```bash
cd santiyex-sunucu
node yz-test.mjs --yayin "$ONIZLEME" "$CANLI"
node yz-test.mjs --rapor-dogrula yztest.json
```

`--yayin` ayrıca 40 karakterlik `GITHUB_SHA` bekler. GitHub Actions bu değeri sağlar. Anahtar komut satırına veya depoya yazılmaz. Yerel tek konu incelemesi için `YZ_SADECE=EL-VAV-001` kullanılabilir; bu çalışmanın raporu yayın onayı değildir ve çıkış kodu 1'dir.

`YZ_ESIK` yalnız 0.95–1 arasında olabilir; `YZ_PARALEL` 1–12 arasında tam sayı olmalıdır. Boş, NaN, sıfır veya eşiği zayıflatan değerler reddedilir.

## Normal yayın sırası

1. `yayin_yetkisi` işi olay, dal, girdi ve aktörlere göre normal yayın veya acil istisna yetkisini hesaplar. Tetiklenen akışın çevrimdışı doğruluk altyapısı testleri çalışır.
2. Mevcut `sina` sunucu sınamaları çalışır. Bu iki test işi acil istisnada da zorunludur.
3. Yalnız `main` push/elle başlatma, aynı SHA'yı ayrı önizleme Worker'ına yükler. PR ve diğer dallar önizleme/canlı yayın yapmaz.
4. Hakem kalibrasyonu, ardından tam soru kümesi, bağımsız hesap/devre denetimleri ve gereken metin–SVG karşılaştırmaları çalışır. Başarısız süreç ve `tee` hatası yayın kapısını kapatır.
5. Rapor her durumda saklanmaya çalışılır. **Sürüm 3** raporu, commit ve kaynak SHA-256 özetiyle doğrulanır. Özet, test/hakem/sunucu dosyalarıyla birlikte gerçek çizici `hizirusta-app/www/sema.mjs` dosyasının baytlarını da içerir.
6. Canlı yayın işi güncel aktörün yetkisini aynı politika modülüyle yeniden denetler. Normal yolda aynı çalışmanın raporunu indirip bütün sonuçları yeniden doğrular; başarısız/atlanmış önizleme normal yayın için yeterli değildir.

Raporda ham cevaplar, ölçüt kanıtları, kritik hata kanıtları, sayısal/devre denetimleri, şema denetiminin kanıt ve özetleri, kalibrasyon sonuçları ve tekrarlar saklanır. Sorun incelemesinde yalnız toplam puana bakmayın. Eski veya farklı kaynaklara ait rapor aynı commit için başarılı rapor yerine kullanılamaz.

### Sahibin elle seçtiği acil istisna

`workflow_dispatch` içindeki `yz_atla` seçeneği varsayılan olarak **false** değerindedir. İstisna yalnız aşağıdakilerin tamamı doğruysa açılır:

- Olay `workflow_dispatch` ve dal tam olarak `refs/heads/main` olmalıdır.
- `yz_atla` gerçek boolean `true` olarak seçilmelidir; sırf girdinin mevcut olması veya `"true"` metni yeterli değildir.
- İlk çalıştırmanın aktörü `github.actor`, **guclulimited-coder** olmalıdır.
- Bu çalıştırmayı veya yeniden çalıştırmayı başlatan `github.triggering_actor` da **guclulimited-coder** olmalıdır.

Yetkisiz açık istisna isteği reddedilir. Başka aktörler normal, istisnasız yolu kullanabiliyorsa yine bütün doğruluk koşullarına tabidir. Push, PR veya başka bir dal bu istisnayı açamaz.

GitHub'da yalnız başarısız işleri yeniden çalıştırmak, önceki başarılı yetki işinin çıktısını yeniden kullanabilir. Bu nedenle yayın işi **aynı politika modülünü güncel aktörle yeniden çalıştırır**. Raporun atlanması önceki işin çıktısına değil, bu yeni kontrolün başarılı `acil_gecis` çıktısına bağlıdır. Başka bir kişi sahibi tarafından başlatılmış acil çalışmayı yeniden tetikleyerek istisnayı devralamaz.

Yetkili acil istisna **önizleme yüklemesini, canlı model doğruluk/kalibrasyon çalışmasını ve bu çalışmanın yayın raporu denetimini atlar**. Çevrimdışı doğruluk altyapısı testleri ve `sina` başarılı olmak zorundadır; bu işler başarısız veya atlanmışsa yayın ilerlemez. Normal doğruluk eşikleri, senaryo sayısı veya kritik hata kuralları değiştirilmez. İstisna kullanılan çalışmada model doğruluğu test edilmiş sayılmaz.

İstisnanın kullanımı günlükte ve GitHub çalışma özetinde görünür. Kayıtta ilk aktör, güncel aktör, olay/dal, commit ve çalışma/deneme numarası bulunur.

### İnceleme dalının sınırı

`codex-dogruluk` inceleme dalına push, mevcut Actions tanımlarında yayın başlatmaz. İncelenen 21 workflow'un push tetikleyicileri `main` veya ayrı `emeh-signin` dalıyla sınırlıdır; `codex-dogruluk` hiçbirine eşleşmez. ŞantiyeX workflow'unda önizleme ve canlı yayın ayrıca açık `main` koşullarıyla korunur. PR açılırsa ilgili çevrimdışı kontroller çalışabilir; PR yayına yetki vermez.

`hizirusta-app/www/sema.mjs`, ŞantiyeX'in hem `push` hem `pull_request` yol filtrelerine dahildir. Böylece çizici değişikliği, ilgili `main`/PR akışında doğruluk kapsamı dışında kalmaz. Bu filtre inceleme dalının tek başına push edilmesine yayın yetkisi eklemez.

## Sınırlar ve bakım

- Hakem ve doğal dil çıkarımı hâlâ model tabanlıdır. Alıntının metinde bulunması, anlamının kusursuz yorumlandığını garanti etmez. Kalibrasyon ve bağımsız devre/hesap denetimi bu riski azaltır; bütün olası sorular için doğruluk garantisi vermez.
- Model yanıtı 24.000 karakterden uzunsa sessizce kısaltılıp onaylanmaz. Mevcut `/ic/claude` geçidinin çıktı sınırı 4.000 tokendır; kesilme sistem hatasıdır.
- Gerçek SVG ile metnin tutarlılığı ayrı model çağrısıyla denetlenir; bu, şemanın bütün elektriksel ayrıntılarının ya da ekrandaki piksel görünümünün kesin doğrulaması değildir. Aynı sağlayıcıdan ayrı bir değerlendirme almak tam bağımsız mühendislik sertifikası oluşturmaz. Çizici hataları bu değişiklikle otomatik onarılmaz.
- Mevcut asistan istek yolu `paket: vip` kullanır. Rapor gelişmiş/yedek model kullanımını gösterir; ücretsiz paket ve bütün sağlayıcı yolları için ayrı kapsam henüz yoktur.
- Önizleme ayrı veritabanı kullanır; üretim veritabanındaki model/ayar değişikliklerinin aynılığı bu raporla kanıtlanmaz. Yönetim panelinden değişen modeller için yeniden kalibrasyon gerekir.
- Bu değişiklik sunucu yayın workflow'unu korur. GitHub dal koruması ve başka araçlardan yapılan elle Cloudflare yayınları ayrı yönetim ayarlarıdır.
- Korunan eski senaryolardaki bütün Türkiye mevzuatı yorumlarının baştan doğrulandığı iddia edilmez. Yeni teknik elektrik ölçütlerinin ilgili kaynakları testlerde bulunur. Standart/mevzuat sürümü değiştiğinde ölçütler uzman tarafından gözden geçirilmelidir.
- Model hatasını yeni, somut bir soru ve doğru/yanlış cevap çiftiyle ekleyin. Yanlış cevabı geçirmek için zorunlu ölçüt oranını düşürmeyin.

## Teknik kaynaklar

- [Legrand: mekanik vaviyen bağlantısı](https://www.legrand.fr/questions-frequentes/comment-cabler-un-interrupteur-va-et-vient)
- [Legrand: resmi şema](https://assets.legrand.com/general/legrand-fr/pfat/sc/sc_inter.pdf)
- [Schneider: RCCB ve RCBO ayrımı](https://www.se.com/us/en/faqs/FA89258/)
- [Schneider: PE bağlantıları](https://www.electrical-installation.org/enwiki/Connection_and_choice_for_protective_earthing_conductor)
- [Schneider: iletken boyutlandırma](https://www.electrical-installation.org/enwiki/Conductor_sizing:_methodology_and_definition)
- [Schneider: tek ve üç faz güç bağıntıları](https://www.electrical-installation.org/enwiki/Definition_of_reactive_power)
- [HSE GS38: güvenli gerilimsizlik doğrulaması](https://www.hse.gov.uk/pubns/priced/gs38.pdf) (teknik rehber; Türkiye mevzuatı yerine kullanılmaz)
- [GitHub Actions: başarılı önkoşul işleri](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-jobs)
- [GitHub Actions: actor, triggering_actor ve yeniden çalıştırma bağlamları](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts)
