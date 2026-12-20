-- SantiyeX sunucu veritabanı (Cloudflare D1). Her çalıştırmada güvenle tekrar uygulanabilir.
CREATE TABLE IF NOT EXISTS kullanici (
  id TEXT PRIMARY KEY, anahtar TEXT NOT NULL, ad TEXT NOT NULL, meslek TEXT DEFAULT '', sehir TEXT DEFAULT '', firma TEXT DEFAULT '',
  hakkinda TEXT DEFAULT '', deneyim INTEGER DEFAULT 0, belgeler TEXT DEFAULT '', tel TEXT DEFAULT '', dil TEXT DEFAULT 'tr',
  olusturma INTEGER NOT NULL, son INTEGER NOT NULL, yasakli INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS konu (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kid TEXT NOT NULL, kat TEXT NOT NULL, baslik TEXT NOT NULL, metin TEXT NOT NULL,
  foto TEXT, cevap INTEGER DEFAULT 0, sikayet INTEGER DEFAULT 0, gizli INTEGER DEFAULT 0, zaman INTEGER NOT NULL, son INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS konu_kat ON konu(kat, son DESC);
CREATE TABLE IF NOT EXISTS cevap (
  id INTEGER PRIMARY KEY AUTOINCREMENT, konu INTEGER NOT NULL, kid TEXT NOT NULL, metin TEXT NOT NULL, foto TEXT,
  sikayet INTEGER DEFAULT 0, gizli INTEGER DEFAULT 0, zaman INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cevap_konu ON cevap(konu, zaman);
CREATE TABLE IF NOT EXISTS ilan (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kid TEXT NOT NULL, tur TEXT NOT NULL, baslik TEXT NOT NULL, meslek TEXT DEFAULT '', sehir TEXT DEFAULT '',
  ulke TEXT DEFAULT 'TR', ucret TEXT DEFAULT '', aciklama TEXT NOT NULL, iletisim TEXT DEFAULT '', bitis INTEGER, sikayet INTEGER DEFAULT 0,
  gizli INTEGER DEFAULT 0, kapali INTEGER DEFAULT 0, zaman INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ilan_tur ON ilan(tur, zaman DESC);
CREATE TABLE IF NOT EXISTS basvuru (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ilan INTEGER NOT NULL, kid TEXT NOT NULL, mesaj TEXT DEFAULT '', durum TEXT DEFAULT 'yeni', zaman INTEGER NOT NULL,
  UNIQUE(ilan, kid)
);
CREATE TABLE IF NOT EXISTS sikayet (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kid TEXT NOT NULL, tur TEXT NOT NULL, hedef TEXT NOT NULL, neden TEXT DEFAULT '', zaman INTEGER NOT NULL,
  UNIQUE(kid, tur, hedef)
);
CREATE TABLE IF NOT EXISTS engel (kid TEXT NOT NULL, hedef TEXT NOT NULL, PRIMARY KEY(kid, hedef));
CREATE TABLE IF NOT EXISTS ihale (
  id TEXT PRIMARY KEY, ikn TEXT, ad TEXT NOT NULL, idare TEXT, il TEXT, tur TEXT, usul TEXT, durum TEXT, tarih TEXT, kaynak TEXT, url TEXT, eklendi INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ihale_eklendi ON ihale(eklendi DESC);
CREATE TABLE IF NOT EXISTS sayac (anahtar TEXT PRIMARY KEY, deger INTEGER NOT NULL, bitis INTEGER NOT NULL);

-- yapay zekâ denetim kaydı: şikâyet edilen her içeriğin son inceleme sonucu
CREATE TABLE IF NOT EXISTS denetim (tur TEXT NOT NULL, hedef TEXT NOT NULL, sonuc TEXT NOT NULL, zaman INTEGER NOT NULL, PRIMARY KEY(tur, hedef));

-- ihale sonuçları ve teklif listeleri (kullanıcıların tutanaktan girdiği; 29 Kasım 2026)
CREATE TABLE IF NOT EXISTS ihale_sonuc (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ihale TEXT NOT NULL, kid TEXT NOT NULL, ym REAL, n REAL DEFAULT 1, sd REAL, kazanan TEXT DEFAULT '', bedel REAL,
  sayi INTEGER DEFAULT 0, aciklama TEXT DEFAULT '', sikayet INTEGER DEFAULT 0, gizli INTEGER DEFAULT 0, zaman INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ihale_sonuc_ihale ON ihale_sonuc(ihale);
CREATE TABLE IF NOT EXISTS ihale_teklif (sonuc INTEGER NOT NULL, sira INTEGER NOT NULL, firma TEXT NOT NULL, teklif REAL NOT NULL);
CREATE INDEX IF NOT EXISTS ihale_teklif_sonuc ON ihale_teklif(sonuc);
CREATE INDEX IF NOT EXISTS ihale_teklif_firma ON ihale_teklif(firma);

-- yapay zekâ mühendisin öğrenmesi (29 Kasım 2026): kişisel bilgi tutulmaz
-- kullanıcıların keşifte elle seçtiği pozlar (satır adı sadeleştirilerek), sonraki eşleştirmelerde öneri olarak kullanılır
CREATE TABLE IF NOT EXISTS kesif_ogren (anahtar TEXT NOT NULL, poz TEXT NOT NULL, sayi INTEGER NOT NULL DEFAULT 1, zaman INTEGER NOT NULL, PRIMARY KEY(anahtar, poz));
-- cevaplara verilen beğeni (👍/👎); iyi cevaplar örnek olarak kullanılır
CREATE TABLE IF NOT EXISTS yz_geri (id INTEGER PRIMARY KEY AUTOINCREMENT, soru TEXT NOT NULL, cevap TEXT NOT NULL, puan INTEGER NOT NULL, zaman INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS yz_geri_puan ON yz_geri(puan, zaman DESC);

-- yönetim paneli ayarları (sınırlar, modeller; 30 Kasım 2026)
CREATE TABLE IF NOT EXISTS ayar (anahtar TEXT PRIMARY KEY, deger TEXT NOT NULL);
-- yapay zekâ kullanım sayaçları: cihaz/hesap başına gün ve ay
CREATE TABLE IF NOT EXISTS yz_sayac (kim TEXT NOT NULL, donem TEXT NOT NULL, tur TEXT NOT NULL, sayi INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(kim, donem, tur));
-- her yapay zekâ isteğinin kaydı (maliyet ve hata takibi; soru metni tutulmaz)
CREATE TABLE IF NOT EXISTS yz_kayit (id INTEGER PRIMARY KEY AUTOINCREMENT, zaman INTEGER NOT NULL, kim TEXT, paket TEXT, model TEXT, konu TEXT, giris INTEGER, cikis INTEGER, maliyet REAL, ms INTEGER, kontrol TEXT, hata TEXT);
CREATE INDEX IF NOT EXISTS yz_kayit_zaman ON yz_kayit(zaman DESC);
-- hatalı cevap bildirimleri (kişisel bilgi tutulmaz)
CREATE TABLE IF NOT EXISTS yz_bildirim (id INTEGER PRIMARY KEY AUTOINCREMENT, zaman INTEGER NOT NULL, soru TEXT NOT NULL, cevap TEXT NOT NULL, neden TEXT, durum TEXT DEFAULT 'yeni');

-- Arkadaşlık (a < b; durum 'istek' ya da 'kabul'; isteyen: isteği gönderen)
CREATE TABLE IF NOT EXISTS arkadas (a TEXT NOT NULL, b TEXT NOT NULL, durum TEXT NOT NULL, isteyen TEXT NOT NULL, zaman INTEGER NOT NULL, PRIMARY KEY (a, b));
CREATE INDEX IF NOT EXISTS arkadas_b ON arkadas(b);
-- Kişisel davet kodu (paylaşılınca kodu giren kişi doğrudan arkadaş olur)
CREATE TABLE IF NOT EXISTS davet_kod (kod TEXT PRIMARY KEY, kid TEXT NOT NULL UNIQUE, zaman INTEGER NOT NULL);
-- Arkadaşlar arası küçük bildirimler (telsiz kanalı daveti)
CREATE TABLE IF NOT EXISTS arkadas_mesaj (id INTEGER PRIMARY KEY AUTOINCREMENT, alici TEXT NOT NULL, gonderen TEXT NOT NULL, tur TEXT NOT NULL, veri TEXT NOT NULL, zaman INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS arkadas_mesaj_alici ON arkadas_mesaj(alici, zaman);
-- Promosyon kodları (yönetim panelinden): kod girilince 'gun' gün VIP
CREATE TABLE IF NOT EXISTS promosyon (kod TEXT PRIMARY KEY, gun INTEGER NOT NULL, sinir INTEGER NOT NULL, kullanilan INTEGER DEFAULT 0, aktif INTEGER DEFAULT 1, aciklama TEXT DEFAULT '', son INTEGER DEFAULT 0, zaman INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS promosyon_kullanim (kod TEXT NOT NULL, kim TEXT NOT NULL, zaman INTEGER NOT NULL, PRIMARY KEY (kod, kim));
INSERT OR IGNORE INTO promosyon (kod, gun, sinir, aciklama, zaman) VALUES ('TUSNELDA', 30, 50, 'Ömer: arkadaşlar için 1 ay VIP', 1796058000000);

-- Takip: açık uygulamalar (cihaz başına son durum) ve hata/çökme kayıtları
CREATE TABLE IF NOT EXISTS izle_oturum (cihaz TEXT PRIMARY KEY, hesap TEXT DEFAULT '', platform TEXT DEFAULT '', surum TEXT DEFAULT '', model TEXT DEFAULT '', dil TEXT DEFAULT '', paket TEXT DEFAULT '', ekran TEXT DEFAULT '', ilk INTEGER NOT NULL, son INTEGER NOT NULL, acilis INTEGER DEFAULT 1);
CREATE INDEX IF NOT EXISTS izle_oturum_son ON izle_oturum(son);
-- 5 Aralık 2026: cihazın bağlandığı ülke (iki harfli kod). Reklamın hangi ülkede işe yaradığını görmek için; ayrı tablo ki eski kurulumda sütun ekleme gerekmesin.
CREATE TABLE IF NOT EXISTS izle_ulke (cihaz TEXT PRIMARY KEY, ulke TEXT NOT NULL, zaman INTEGER NOT NULL);
-- 7 Aralık 2026: abonelik hunisi. Cihaz başına olay sayacı (ilk açılış seçimi, abonelik ekranını görme, pakete basma, satın alma).
CREATE TABLE IF NOT EXISTS izle_olay (cihaz TEXT NOT NULL, olay TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 1, ilk INTEGER NOT NULL, son INTEGER NOT NULL, PRIMARY KEY (cihaz, olay));
CREATE TABLE IF NOT EXISTS izle_hata (id INTEGER PRIMARY KEY AUTOINCREMENT, zaman INTEGER NOT NULL, cihaz TEXT DEFAULT '', platform TEXT DEFAULT '', surum TEXT DEFAULT '', tur TEXT NOT NULL, mesaj TEXT NOT NULL, yigin TEXT DEFAULT '', ekran TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS izle_hata_zaman ON izle_hata(zaman);

-- ortak şantiye: iş takibi tablosu ekiple (2 Aralık 2026)
CREATE TABLE IF NOT EXISTS ortak (kod TEXT PRIMARY KEY, sahip TEXT NOT NULL, yapi TEXT NOT NULL, deger TEXT NOT NULL, surum INTEGER NOT NULL, guncel INTEGER NOT NULL, zaman INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ortak_uye (kod TEXT NOT NULL, kid TEXT NOT NULL, ad TEXT DEFAULT '', son INTEGER DEFAULT 0, zaman INTEGER NOT NULL, PRIMARY KEY (kod, kid));
CREATE INDEX IF NOT EXISTS ortak_uye_kid ON ortak_uye (kid);
CREATE TABLE IF NOT EXISTS ortak_gecmis (kod TEXT NOT NULL, t INTEGER NOT NULL, k TEXT DEFAULT '', h TEXT NOT NULL, e REAL DEFAULT 0, y REAL DEFAULT 0, olay TEXT DEFAULT '');
CREATE INDEX IF NOT EXISTS ortak_gecmis_kod ON ortak_gecmis (kod);
CREATE TABLE IF NOT EXISTS ortak_foto (kod TEXT NOT NULL, h TEXT NOT NULL, id TEXT NOT NULL, u TEXT NOT NULL, t INTEGER NOT NULL, k TEXT DEFAULT '', PRIMARY KEY (kod, id));

-- Telsiz arkadaşları: eklemeli geçiş; eski kanal ve hesap kayıtlarını değiştirmez.
CREATE TABLE IF NOT EXISTS telsiz_nabiz (kid TEXT PRIMARY KEY, son INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS telsiz_bilet (bilet TEXT PRIMARY KEY, kid TEXT NOT NULL, kanal TEXT NOT NULL, bitis INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS telsiz_bilet_bitis ON telsiz_bilet(bitis);
CREATE TABLE IF NOT EXISTS telsiz_uye (kanal TEXT NOT NULL, kid TEXT NOT NULL, katilma INTEGER NOT NULL, PRIMARY KEY(kanal,kid));
