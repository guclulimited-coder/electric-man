# İhale sonuçları (SantiyeX ihale dergisi)

Bu klasöre konan her `.json` dosyası, ana dala gönderilince `ihale-aktar` iş akışıyla SantiyeX sunucusuna yüklenir ve uygulamada **İhale dergisi → Sonuçlar** sekmesinde görünür.

Yalnız resmî ve herkese açık kaynaklar kullanılır:
- EKAP sonuç ilanları (Ömer'in kendi EKAP oturumuyla, günde bir kez, yavaş ve az sayıda)
- TOKİ'nin herkese açık oturumlarında okunan teklifler (kaynak bağlantısıyla)

Ücretli sitelerden (ihalenet vb.) veri kopyalanmaz.

Dosya biçimi (`ihale-veri/2026-11-30.json`):

```json
{"ihaleler": [{
  "ikn": "2026/123456", "ad": "İşin adı", "idare": "İdarenin adı", "il": "Manisa", "tarih": "2026-11-20",
  "tur": "Yapım İşi", "kaynak": "EKAP sonuç ilanı", "url": "https://...",
  "kazanan": "Kazanan firma", "bedel": 12345678.90, "sayi": 7,
  "ym": 15000000, "n": 1,
  "teklifler": [{"firma": "Firma A", "teklif": 12345678.90}]
}]}
```

`ym` (yaklaşık maliyet) ve en az iki teklif varsa sınır değer kendiliğinden hesaplanır. `teklifler` bilinmiyorsa boş bırakılabilir.
