// ŞantiyeX uygulama desteği: yalnız depodaki mevcut kullanıcı akışlarından derlenir.
// kaynaklar/capalar bakım ve yerel doğrulama içindir; modele verilen metne eklenmez.
// Menü, sınır veya native davranış değişince ilgili kartı ve çapasını birlikte güncelle.
export const DESTEK_BILGI_SURUM = '2026-12-02.2';

const W = 'hizirusta-app/www/';
const IOS = 'hizirusta-app/ios/HizirUsta/AppView.swift';
const ANDROID = 'hizirusta-app/android/app/src/main/java/com/tusneldax/hizirusta/MainActivity.java';

export const DESTEK_KARTLARI = Object.freeze([
  {
    id: 'kapsam', baslik: 'Destek kapsamı ve doğru yönlendirme',
    kaynaklar: [W + 'index.html', W + 'asistan.mjs', W + 'topluluk.mjs'],
    capalar: [[W + 'index.html', 'Mühendise sor'], [W + 'asistan.mjs', 'Cevaplar yol göstericidir']],
    metin: `Uygulama desteği menü bulma, kullanım, dosya, fotoğraf, üyelik ve hata çözümü içindir. Elektrik bağlantısı, vaviyen, kablo kesiti, teknik hesap ve proje değerlendirmesi için Ana sayfa → ŞantiyeX Mühendis veya Ana sayfa → Tüm araçlar → Mühendise sor yolunu göster; burada teknik hesap ya da bağlantı tarifi üretme. Mühendis cevapları yol göstericidir; sahada gerekli ölçüm ve yetkili kişi kontrolünün yerini almaz. Destek, telefondaki kayıtları veya mağaza hesabını inceleyemez, satın alımı düzeltemez, hak ekleyemez ve kullanıcı adına işlem yapamaz. Bilinmeyen özelliği, menüyü, düğmeyi veya başarı sonucunu uydurma.`,
  },
  {
    id: 'destek_ekrani', baslik: 'Destek ekranını açma, fotoğraf gönderme ve geçmiş',
    kaynaklar: [W + 'index.html', W + 'destek.mjs', 'santiyex-sunucu/destek.mjs', 'santiyex-sunucu/destek-http.mjs'],
    capalar: [
      [W + 'index.html', 'id="destekKisayol"'],
      [W + 'index.html', 'Yapay zekâ desteği aç'],
      [W + 'destek.mjs', 'Sohbet metni bu cihazda saklanır. Fotoğraflar geçmişe kaydedilmez.'],
      [W + 'destek.mjs', 'Mesajın ve fotoğrafın korundu.'],
      [W + 'destek.mjs', 'Fotoğrafı kaldır'],
      [W + 'destek.mjs', 'görüntü yalnız mevcut soruya aittir.'],
      ['santiyex-sunucu/destek.mjs', 'Mühendis kotasından ve kullanım kayıtlarından ayrı çalışır.'],
      ['santiyex-sunucu/destek-http.mjs', 'topluluk hesabı veya Mühendis aboneliği gerektirmez.'],
    ],
    metin: `Destek'e Ana sayfa → Destek, üst çubuktaki kulaklık simgesi veya Firmam → Destek → Yapay zekâ desteği aç yoluyla girilir. Metin, fotoğraf ya da ikisi birlikte Gönder ile gönderilebilir. Fotoğraf ekle yalnız görüntü seçer; aynı anda bir güncel fotoğraf veya ekran görüntüsü eklenir. Önizlemeyi kontrol et; fotoğraf yalnız Gönder'e basınca hizmete gönderilir. Eski fotoğraflar sonraki sorularda yeniden gönderilmez; tekrar incelenmesi gerekiyorsa yeniden seç. Destek VIP veya topluluk hesabı gerektirmez ve Mühendis soru hakkını tüketmez; ayrı yoğunluk ve sık istek sınırları olabilir. Gönderim başarısız olduğunda veya Gönderimi durdur kullanıldığında taslak ve seçili fotoğraf mevcut oturumda korunur; Tekrar dene ile yeniden gönderilebilir, Fotoğrafı kaldır ile ek çıkarılabilir. Uygulama yeniden başlatıldığında taslak/fotoğrafın korunacağına söz verme. Kalıcı geçmişte bu cihazda yalnız sohbet metni tutulur; fotoğraflar saklanmaz. Sohbeti temizle → Destek sohbeti temizlensin mi? → Temizle onayı, cihazdaki destek geçmişini, taslağı ve ekli fotoğrafı siler. Yanıtları yapay zekâ üretir; insan görevliye aktarıldığını veya destek bileti açıldığını söyleme.`,
  },
  {
    id: 'menu', baslik: 'Ana menüler ve firma bilgileri',
    kaynaklar: [W + 'index.html'],
    capalar: [[W + 'index.html', 'Tüm araçlar'], [W + 'index.html', 'Firma veya usta adı']],
    metin: `Alt sekmeler Ana sayfa, Hesaplar, Teklif, Puantaj ve Firmam. Genel ayarlar için gerçek sekme adı Firmam. Ana sayfa → Tüm araçlar içinde Projeler, Keşif, Dosyalar, Hakediş, Tarama, Şantiyeler, Finans, Şantiye forumu, İş ilanları, İhale dergisi, Mühendise sor, Telsiz (bas-konuş), Lazer metre, Malzeme ve tedarikçi, Profilim ve Firmam bulunur. Ana sayfadaki kısayollar da ilgili ekranları açar. Teklifte görünen şirket adı, telefon, adres, vergi bilgileri ve logo: Firmam → Firma bilgileri → Kaydet. Mesleki profil ayrı ekrandır.`,
  },
  {
    id: 'hesap', baslik: 'Hesap kimliği, profil ve parola',
    kaynaklar: [W + 'index.html', W + 'topluluk.mjs', W + 'yedek.mjs'],
    capalar: [[W + 'index.html', 'Hesap kimliği:'], [W + 'topluluk.mjs', 'Hesap ilk kullanımda kendiliğinden açılır'], [W + 'yedek.mjs', "k !== 'ec-sxHesap'"]],
    metin: `Topluluk hesabı gerektiğinde kendiliğinden açılır; hesabın erişim anahtarı bu telefonda tutulur. Firmam → Hesap bölümünde Hesap kimliği ve Kopyala vardır. E-posta/parola ile giriş, Şifremi unuttum, SMS doğrulama veya hesap kurtarma menüsü yoktur; böyle bir akış tarif etme. Firmam → Yedekleme içindeki Şifre, yalnız isteğe bağlı yedek dosyası şifresidir. Hesap kimliği ile gizli erişim anahtarını karıştırma; kullanıcıdan erişim anahtarı, mağaza parolası, ödeme bilgisi veya yedek şifresi isteme. Yedek dosyası topluluk hesabının erişim anahtarını içermez; yeni telefonda aynı topluluk hesabını geri getireceğini söyleme.`,
  },
  {
    id: 'uyelik', baslik: 'VIP satın alma, geri yükleme ve promosyon',
    kaynaklar: [W + 'index.html', IOS, ANDROID],
    capalar: [[W + 'index.html', 'Satın alımları geri yükle'], [W + 'index.html', 'Etkin abonelik bulunamadı'], [W + 'index.html', 'Promosyon kodu']],
    metin: `Firmam → Paketim mevcut paket durumunu gösterir; Haftalık, Aylık ve Yıllık seçenekleri telefon uygulamasında mağaza satın alma ekranını açar. Güncel tutarı mağazanın onay ekranından kontrol ettir; sabit fiyat veya indirim sözü verme. Tarayıcıda “Abonelik telefon uygulamasından alınır” mesajı çıkar. Satın alınmış paket görünmüyorsa telefon uygulamasında Firmam → Paketim → Satın alımları geri yükle kullanılır; bu bağlantı paket kilidi ekranında da vardır. Sonuç “VIP Paket geri yüklendi”, “Etkin abonelik bulunamadı” veya “Geri yükleme tamamlanmadı” olabilir. Sonuç alınmadan tekrar satın almayı ilk çözüm olarak önerme. İptal ve yönetim mağaza hesap ayarlarındadır; uygulama içinde abonelik iptal düğmesi veya iade onayı yoktur. Firmam → Promosyon kodu → Kod → Uygula gerçek akıştır; kullanıcıya yeni kod üretme. Sunulduğunda “3 gün ücretsiz dene” düğmesi denemeyi başlatır; yeniden deneme hakkı sözü verme.`,
  },
  {
    id: 'muhendis', baslik: 'Mühendise sor kullanımı ve mevcut sınırlar',
    kaynaklar: [W + 'index.html', W + 'asistan.mjs', 'santiyex-sunucu/yz.mjs'],
    capalar: [[W + 'asistan.mjs', 'Sorunu yaz…'], [W + 'asistan.mjs', 'Günde 5 ücretsiz soru'], ['santiyex-sunucu/yz.mjs', 'vip_gelismis_ay: 500']],
    metin: `Ana sayfa → ŞantiyeX Mühendis, Mühendise sor ekranını açar. Konular Genel, Elektrik, İnşaat, Mekanik, Mimari, İSG, Hakediş, İhale ve Finans. Sorunu yaz… alanından Gönder kullanılır. Fotoğraf ekle (📷) görüntü, Proje ekle (📐) kayıtlı projenin hazırlanmış çizim özetini ekler. “Bu projede hazır çizim yok” veya “Proje okunamadı” için önce Projeler'de ilgili çizimin açılabildiğini kontrol ettir. Varsayılan ücretsiz sınır günde 5 soru; VIP varsayılanı ayda 500 gelişmiş soru, sonra temel modelle devamdır. Bunlar sunucu ayarıyla değişebilir; ekranda görünen kalan hak ve sunucunun sınır mesajı esas alınır. Deneme paketini gelişmiş VIP hakkıyla eşitleme, sınırsız kullanım veya hak sıfırlama sözü verme. Bu sınırlar Mühendis'e aittir; uygulama destek kotasını bunlardan çıkarma.`,
  },
  {
    id: 'fotograf', baslik: 'Fotoğraf eklenmiyor veya açılmıyor',
    kaynaklar: [W + 'asistan.mjs', W + 'taramaui.mjs', W + 'dosyalar.mjs', IOS, ANDROID, 'hizirusta-app/ios/HizirUsta/Info.plist'],
    capalar: [[W + 'asistan.mjs', 'Fotoğraf ekle'], [W + 'asistan.mjs', 'Fotoğraf açılamadı'], [W + 'taramaui.mjs', 'Galeriden seç']],
    metin: `Önce hangi ekranda olduğunu ayır: Mühendise sor içindeki 📷, Tarama içindeki Belge tara/Galeriden seç, Dosyalar içindeki bir araç veya firma logosu farklı akışlardır. Mühendis'teki 📷 sistemin fotoğraf/dosya seçicisini açar; her telefonda doğrudan kamerayı açacağına söz verme. Dosyayı seçince küçük önizleme görünmeli, sonra Gönder'e basılmalı. “Fotoğraf açılamadı” için dosyanın telefonda normal açıldığını kontrol ettir; bulutta duruyorsa önce telefona indir. Orijinali koruyarak küçük bir JPEG/JPG veya PNG kopyasını denetmek yararlıdır. HEIC/HEIF'in her cihazda desteklendiğini veya uzantıyı değiştirmekle dönüşeceğini söyleme. Seçici/izin sorunuysa iPhone, Android veya tarayıcı olduğunu ve görünen izin mesajını sor; yalnız ilgili kamera/fotoğraf iznini telefon ayarlarından kontrol ettir, sürüme göre değişen kesin ayar yolunu uydurma. Ağ hatasından sonra Mühendis'in eki otomatik korunmayabilir; önizleme yoksa yeniden seçtir.`,
  },
  {
    id: 'projeler', baslik: 'Proje dosyası açma',
    kaynaklar: [W + 'index.html', W + 'proje.mjs', W + 'arsiv.mjs'],
    capalar: [[W + 'proje.mjs', '+ Proje aç'], [W + 'proje.mjs', '.dwg,.dxf,.pdf,.rar,.zip'], [W + 'proje.mjs', 'DWG çiziliyor (sunucuda çevriliyor)…']],
    metin: `Ana sayfa → Projeler → + Proje aç veya Hesaplar → Projeler (DWG / DXF) yolunu kullan. DWG, DXF, PDF ve RAR/ZIP proje arşivleri alınabilir; her arşivin ve çizim sürümünün açılacağı garanti değildir. DXF telefonda okunur; DWG'nin çizime çevrilmesi internet ve sunucu gerektirir. DWG hizmetine ulaşılamazsa bağlantıyı kontrol et, biraz sonra tekrar dene; kullanıcıda DXF kopyası varsa onu açabilir. Dosyanın uzantısını elle değiştirmek dönüştürme değildir. “Açılamadı / dokun, tekrar dene” görünen proje yeniden denenebilir. Hazır çizim, PDF ve arşiv aynı yeteneklere sahip değildir; her PDF'te sembol sayımı veya düzenlenebilir çizim bekletme. Projeler ve notlar cihazda saklanır. Sil işlemini açılma sorununun ilk çözümü olarak önerme.`,
  },
  {
    id: 'kesif', baslik: 'Keşif listesi ve çizimden maliyet',
    kaynaklar: [W + 'index.html', W + 'proje.mjs', W + 'kesif.mjs'],
    capalar: [[W + 'index.html', 'Hazır keşif listesinden (Excel, PDF, yapıştır)'], [W + 'kesif.mjs', 'Hazır keşif ekle'], [W + 'kesif.mjs', 'Mühendis gibi eşleştir']],
    metin: `Ana sayfa → Keşif, Keşif ve maliyet seçeneklerini açar: Projeden (DWG/DXF çizimden say), Hazır keşif listesinden (Excel, PDF, yapıştır), Mühendise sor. Çizim için Projeler'de ilgili çizimin ⋮ menüsünden Keşif ve maliyet seçilir. Hazır keşif ekle ekranında Excel (.xlsx, .xls, .csv, .ods), PDF veya her satırda kalem ve miktar içeren yapıştırılmış liste kullanılabilir. Listeyi ekledikten sonra Mühendis gibi eşleştir düğmesi vardır. Listede kalem ve miktar bulunamadığında sütunları veya satır biçimini kontrol ettir. Çizim sayımının, yapay zekâ eşleştirmesinin veya fiyatın hatasız olduğu söylenmez; satırlar ve miktarlar kullanıcı tarafından kontrol edilir.`,
  },
  {
    id: 'dosyalar', baslik: 'Dosya araçları ve desteklenen biçimler',
    kaynaklar: [W + 'index.html', W + 'dosyalar.mjs'],
    capalar: [[W + 'dosyalar.mjs', 'Dosya araçları'], [W + 'dosyalar.mjs', "Word'den PDF'e"], [W + 'dosyalar.mjs', "kabul: '.docx'"], [W + 'dosyalar.mjs', 'Fotoğraftan yazı']],
    metin: `Ana sayfa → Tüm araçlar → Dosyalar veya Hesaplar → Dosya araçları. Gerçek araçlar arasında PDF'ten Word'e, PDF'ten Excel'e, PDF'ten resme, PDF'ten metne, Resimden PDF'e, Word'den PDF'e, Excel'den PDF'e, DWG / DXF'ten PDF'e, PDF birleştir, PDF böl, PDF küçült, PDF imzala, PDF döndür, Fotoğraftan yazı, Fotoğraftan Excel'e, Excel ↔ CSV, Dosya görüntüle ve Yazdır vardır. Word girişi .docx'tir; eski .doc için destek sözü verme. Excel dönüştürme .xlsx/.xls/.csv/.ods kabul eder. Birleştirmede en az iki PDF seçilmeli. “İşlem yapılamadı: dosya bozuk ya da desteklenmiyor” için doğru araç/uzantı ve dosyanın normal açılması kontrol edilir; orijinali koruyup küçük bir örnek denenebilir. Fotoğraftan yazı ilk kullanımda internetten dil dosyası indirir; OCR Türkçe/İngilizce kullanır ve sonucu kontrol etmek gerekir. DWG dönüşümü sunucudadır; bütün dosya işlemlerinin internetsiz veya tamamen cihazda kaldığını genelleme.`,
  },
  {
    id: 'tarama', baslik: 'Belge tarama ve fotoğraflardan PDF',
    kaynaklar: [W + 'taramaui.mjs', W + 'tarama.mjs', IOS, ANDROID],
    capalar: [[W + 'taramaui.mjs', 'Kenarları ayarla'], [W + 'taramaui.mjs', 'PDF oluştur'], [W + 'taramaui.mjs', 'Belge tara'], [W + 'taramaui.mjs', 'Taslağı temizle'], [W + 'taramaui.mjs', 'Belgelere ayır']],
    metin: `Alt çubuktaki Tara sekmesi Belge tarama ekranını açar. Belge tara düğmesi canlı kamerayı açar: kâğıt yeşil çerçeveyle gösterilir, ortadaki çekim düğmesine basınca sayfa çekilir ve düzeltilir; art arda çekilir, köşede son sayfa ve sayı görünür, Tamam ile kamera kapanır. Kamera kendi kendine çekmez. Galeriden seç ile de sayfa eklenir; orada Kenarları ayarla ekranındaki turuncu noktalar belgenin dört köşesine getirilir. Kamera izni verilmediyse telefon ayarlarından SantiyeX için Kamera izni açılmalıdır. Yarım kalan tarama telefonda taslak olarak saklanır; belge kaydedilince ya da son sayfadan 10 dakika sonra ekrana dönülünce taslak kendiliğinden Taramalarım'a kaydedilir ve ekran boş açılır. Yeni sayfaların görünümü varsayılan olarak Aydınlatılmış renkli'dir (gölgeyi siler, kâğıdı beyazlatır); siyah-beyaz ve gri de seçilebilir. Sayfaya dokununca sırasını değiştirme, döndürme, yeniden kırpma, tekrar çekme, görünüm ve silme seçenekleri açılır. Çıktı bölümünde "Hepsi tek PDF", "Her sayfa ayrı PDF" veya "Belgelere ayır" seçilir; Belgelere ayır için yeni belgenin başladığı sayfaya dokunup "Yeni belgeyi buradan başlat" denir. Kalite olarak Küçük dosya, Standart veya Ayrıntılı seçilebilir. PDF oluştur'dan sonra sayfa sayısı ve dosya boyutu görünür; Paylaş ya da "Yalnız arşive kaydet" seçilir, birden çok belge tek ZIP olarak paylaşılır. Oluşan belgeler Taramalarım listesinde kalır; oradan yeniden paylaşılabilir, adı değiştirilebilir, şantiyeye bağlanabilir veya silinebilir. "Taslağı temizle" yalnız taslaktaki sayfaları siler, Taramalarım'daki belgelere dokunmaz. Tarama görüntü işleme ve PDF üretimi telefonda yapılır; internet gerekmez. Fotoğraf açılamıyorsa dosyanın telefonda normal açıldığını kontrol ettir.`,
  },
  {
    id: 'pdf', baslik: 'PDF oluşturma, yazdırma ve paylaşma',
    kaynaklar: [W + 'index.html', W + 'asistan.mjs', W + 'dosyalar.mjs', W + 'santiye.mjs', IOS, ANDROID],
    capalar: [[W + 'index.html', 'Belge / PDF'], [W + 'dosyalar.mjs', 'PDF kaydet'], [IOS, 'UIPrintInteractionController'], [ANDROID, 'createPrintDocumentAdapter']],
    metin: `Teklif ve Puantaj ekranlarında Belge / PDF vardır. Mühendis cevabının altındaki 📄 PDF, soru ve cevap için Mühendis görüşü belgesini açar. Bazı raporlarda Yazdır / PDF, dosya dönüştürmede PDF kaydet bulunur. Telefon uygulamasında sistem yazdırma veya paylaşım ekranı açılır; tarayıcıda yazdırma/indirme kullanılır. Android yazdırma ekranında PDF olarak kaydet seçilebilir; iOS'ta yazdırma önizlemesinden PDF paylaşılır, ayrıntılar sistem sürümüne göre değişebilir. Paylaşım penceresinin açılması dosyanın kaydedildiği veya gönderildiği anlamına gelmez; kullanıcı hedef uygulamayı/klasörü seçip tamamlamalıdır. WhatsApp düğmesinin her yerde PDF eki gönderdiğini söyleme; bazı bölümler metin paylaşır. Biçim veya görüntü kayması varsa belgeyi önizleyip eksik bölümü ve kullanılan ekranı sor.`,
  },
  {
    id: 'dil', baslik: 'Uygulama dili',
    kaynaklar: [W + 'index.html', W + 'i18n.mjs'],
    capalar: [[W + 'index.html', 'Dil · Language · اللغة · Язык · Sprache'], [W + 'i18n.mjs', "de: 'Deutsch'"], [W + 'i18n.mjs', 'location.reload()']],
    metin: `Firmam → Dil · Language · اللغة · Язык · Sprache bölümündeki listeden Türkçe, English, العربية, Русский veya Deutsch seçilir; Telefonun dili seçeneği de vardır. Dil değişince uygulama sayfası yeniden yüklenir; kaydedilmemiş form varsa önce kaydet. Kullanıcının yazdığı içerik, proje isimleri veya dosya metinlerinin bu seçimle çevrileceğini söyleme. Listede olmayan bir dil için varmış gibi menü tarif etme. Menü başka dildeyse aynı bölümün seçili dildeki karşılığını kullan; kullanıcı hangi etiketi gördüğünü söyleyebilsin.`,
  },
  {
    id: 'internet', baslik: 'İnternet, gecikme ve güvenli hata çözümü',
    kaynaklar: [W + 'asistan.mjs', W + 'topluluk.mjs', W + 'proje.mjs', W + 'dosyalar.mjs'],
    capalar: [[W + 'asistan.mjs', 'Cevap gecikti; tekrar dene'], [W + 'asistan.mjs', 'Sunucuya ulaşılamadı; bağlantını kontrol edip tekrar dene'], [W + 'topluluk.mjs', 'Tekrar dene']],
    metin: `İlk teşhis için ilgili ekranı, yapılan son adımı, hata mesajının aynısını ve iPhone/Android/tarayıcı bilgisini iste; gerekli olmadıkça kişisel veri toplama. Mühendis, forum/ilanlar ve DWG dönüşümü internet ister. “Sunucuya ulaşılamadı” cihaz bağlantısından veya hizmetten kaynaklanabilir; kesin kesinti iddiası kurma. Kaydedilmemiş metni koruyup bağlantıyı kontrol ettir, mümkünse diğer bağlantıda denet, sonra aynı işlemi bir kez tekrar denet. Listede Tekrar dene düğmesi varsa kullanılır. “Cevap gecikti; tekrar dene” durumunda Mühendis ekranında bekleme bitince soru/ek yeniden gönderilebilir. Sorun sürerse hata metni, yaklaşık saat ve yalnız ilgili alanı gösteren, özel bilgileri kapatılmış ekran görüntüsüyle durumu tarif ettir. Genel çözüm olarak uygulama verilerini temizleme, hesabı silme veya uygulamayı kaldırıp kurma önerme.`,
  },
  {
    id: 'yedek', baslik: 'Yerel kayıtları koruma ve yedek geri yükleme',
    kaynaklar: [W + 'index.html', W + 'yedek.mjs', W + 'proje.mjs', W + 'santiye.mjs', W + 'dosyalar.mjs'],
    capalar: [[W + 'index.html', 'Proje çizimlerini de dahil et (dosya büyük olabilir)'], [W + 'index.html', 'Yedekten geri yükle'], [W + 'yedek.mjs', 'Şifre yanlış ya da dosya bozuk']],
    metin: `Teklif, puantaj, firma ayarları, projeler ve birçok iş kaydı cihazda saklanır; hepsinin otomatik bulut yedeği olduğunu varsayma. Firmam → Yedekleme → Yedek al ile SantiyeX-yedek-…json dosyası hazırlanır. Proje çizimleri gerekiyorsa Proje çizimlerini de dahil et (dosya büyük olabilir) seçeneğini işaretle. İsteğe bağlı Şifre alanı yedek dosyasını şifreler; unutulan şifreyi destek açamaz. Paylaşım ekranından dosyayı güvenli bir dış konuma kaydet ve gerçekten oluştuğunu kontrol et; bu işlem kendiliğinden iCloud/Google Drive eşitlemesi değildir. Yedekten geri yükle ile .json yedeği seçilir; şifreliyse aynı alana şifre girilir. Geri yükleme mevcut kayıtları etkileyebilir; onaydan önce mevcut veriyi de ayrı bir dosyaya yedeklet. Yedekten sonraki bütün yeni kayıtların korunacağına veya eski sürüm yedeğinin sorunsuz geri döneceğine söz verme. Topluluk hesabının erişim anahtarı bu yedeğe dahil değildir. Veriyi silmeden/cihaz değiştirmeden önce asıl çizimleri de ayrıca koru.`,
  },
  {
    id: 'topluluk', baslik: 'Mesleki profil, forum, ilanlar ve hesap silme',
    kaynaklar: [W + 'index.html', W + 'topluluk.mjs'],
    capalar: [[W + 'topluluk.mjs', 'Mesleki profilim'], [W + 'topluluk.mjs', 'Topluluk hesabımı sil'], [W + 'topluluk.mjs', 'Şikâyet et']],
    metin: `Ana sayfa → Tüm araçlar → Profilim, Mesleki profilim ekranını açar; ad, meslek, şehir, firma, deneyim, telefon, belgeler ve Hakkımda ve referanslar alanları Kaydet ile saklanır. Arkadaşlarım'a buradan veya Firmam → Arkadaşlarım ve davet'ten gidilir. Şantiye forumu ve İş ilanları Tüm araçlar'dadır. Forumda + Soru sor, ilanda Başvur/Başvuruyu gönder bulunur; bazı işlemler aktif paket ister. Bir içeriğin ⋮ Seçenekler menüsünde Şikâyet et veya Bu kişiyi engelle kullanılabilir. Kullanıcı özellikle hesap silmeyi sorarsa Profilim → Topluluk hesabımı sil yolunu ve Kalıcı olarak sil onayını anlat: sunucudaki topluluk içerikleri ve başvurular kalıcı silinir; telefondaki proje/teklif/şantiye kayıtları bu işlemle silinmez. Hesap silmek sorun giderme adımı değildir.`,
  },
  {
    id: 'kayitlar', baslik: 'Teklif, puantaj, şantiye ve ekip kayıtları',
    kaynaklar: [W + 'index.html', W + 'santiye.mjs', W + 'finans.mjs'],
    capalar: [[W + 'index.html', '+ Yeni teklif'], [W + 'index.html', '+ İşçi ekle'], [W + 'santiye.mjs', '+ Yeni şantiye'], [W + 'santiye.mjs', 'Kodla katıl']],
    metin: `Alt menü Teklif → + Yeni teklif ile teklif hazırlanır; Kaydet kayıt içindir, Belge / PDF çıktı içindir. Alt menü Puantaj'da + İşçi ekle ve gün hücreleri kullanılır. Ana sayfa → Şantiyeler → + Yeni şantiye ile iş kaydı açılır; ayrıntıda İlerleme, Günlük rapor, Eksikler, Malzeme ve Tutanak sekmeleri vardır. Paylaşılan ilerleme tablosuna Kodla katıl ile girilebilir; bu ekip paylaşımını bütün kişisel kayıtların bulut eşitlemesiyle karıştırma. Hakediş ve Finans araçlarına Tüm araçlar'dan ulaşılır. Vergi/hakediş hesaplarının teknik doğruluğu sorulursa Mühendis'e yönlendir; destek yalnız form ve menü kullanımını açıklar.`,
  },
  {
    id: 'sensor', baslik: 'Telefon sensörleri ve lazer metre sınırları',
    kaynaklar: [W + 'index.html', W + 'radar.mjs', W + 'araclar.mjs'],
    capalar: [[W + 'index.html', 'Metal ve akım bulucu'], [W + 'araclar.mjs', 'Telefon kendi başına lazerle ölçmez']],
    metin: `Ana sayfa → Tüm araçlar → Metal ve akım bulucu, telefonun manyetik algılayıcısını kullanır; her telefon/tarayıcıda bulunmayabilir. Gerilim ölçmez, güvenlik ölçüm cihazı değildir ve yüksüz ya da derindeki kabloyu kaçırabilir. Sonucu “kablo yok/enerji yok” diye yorumlama. Lazer metre ekranı ölçü defteridir: uygun harici Bluetooth lazer metre klavye/HID modunda ölçü kutusuna değer girebilir, elle giriş de vardır. Telefonun kendi başına lazer ölçümü yaptığına veya bütün Bluetooth cihazlarının desteklendiğine söz verme.`,
  },
  {
    id: 'geri_bildirim', baslik: 'Yanlış cevap bildirimi ve doğrulanmış iletişim',
    kaynaklar: [W + 'asistan.mjs', W + 'index.html', W + 'topluluk.mjs'],
    capalar: [[W + 'asistan.mjs', 'Cevapta ne yanlıştı?'], [W + 'asistan.mjs', 'data-pu']],
    metin: `Mühendis'in yanlış cevabı için cevabın altındaki 👎 → Cevapta ne yanlıştı? → açıklama → Gönder akışı vardır. Bu, Mühendis cevabına ilişkin bildirimdir; uygulama destek bileti takibi, canlı görevli sohbeti veya belirli sürede yanıt garantisi değildir. Sohbetin Temizle düğmesi yerel Mühendis geçmişini siler; hata gidermek için gerekmez. Mevcut uygulama akışlarında doğrulanmış bir destek e-postası, telefon hattı veya destek talebi numarası yoktur; adres, bağlantı, görevliyle görüşme veya talep açıldı iddiası uydurma. Çözülemeyen durumda neyin denendiğini ve gözlenen hatayı açıkça toparla; sorunun giderildiğini iddia etme.`,
  },
].map(kart => Object.freeze({
  ...kart,
  kaynaklar: Object.freeze(kart.kaynaklar),
  capalar: Object.freeze(kart.capalar.map(capa => Object.freeze(capa))),
})));

// Tek giriş sözleşmesi: sunucu sistem istemine yalnız bu sınırlı düz metni ekler.
// Metin sadece mevcut uygulama davranışıdır; dış kaynaktan veya kullanıcıdan yüklenmez.
export const DESTEK_BILGI = DESTEK_KARTLARI.map(kart => `${kart.baslik}\n${kart.metin}`).join('\n\n');
