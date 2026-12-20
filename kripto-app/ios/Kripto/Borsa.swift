// Tusneldax CryptoAI — gerçek hesap bağlantısı (Binance TR), 20 Aralık 2026.
// Güvenlik düzeni:
//  • Borsa anahtarı yalnız bu dosyada, iPhone'un güvenli kasasında (Keychain) durur; sayfaya, sunucuya ya da kayıtlara yazılmaz.
//  • Anahtarı kullanıcı yerel pencerede kendisi girer. Sayfa anahtarı göremez; yalnız "şu planı uygula" diye istek yapabilir.
//  • Her gerçek emir önce yerel onay penceresinde bütün rakamlarıyla gösterilir, sonra Face ID / parola istenir. Onaysız emir gitmez.
//  • Yalnız spot alım-satım ve hesap okuma adresleri çağrılır; para çekme adresi bu kodda yoktur. Emir başına üst sınır vardır.
import Foundation
import UIKit
import CryptoKit
import Security
import LocalAuthentication

struct BorsaHata: Error { let mesaj: String }

final class Borsa {
    static let ortak = Borsa()
    private let taban = "https://www.binance.tr"
    private let servis = "com.tusneldax.cryptoai.borsa"
    private var semboller: [[String: Any]] = []
    private var mesgul = false

    // MARK: güvenli kasa
    private func kasaYaz(_ ad: String, _ deger: String) -> Bool {
        let s: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: servis, kSecAttrAccount as String: ad]
        SecItemDelete(s as CFDictionary)
        var e = s; e[kSecValueData as String] = Data(deger.utf8); e[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        return SecItemAdd(e as CFDictionary, nil) == errSecSuccess
    }
    private func kasaOku(_ ad: String) -> String? {
        let s: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: servis, kSecAttrAccount as String: ad, kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var c: CFTypeRef?
        guard SecItemCopyMatching(s as CFDictionary, &c) == errSecSuccess, let d = c as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }
    private func kasaSil() { for ad in ["anahtar", "gizli"] { SecItemDelete([kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: servis, kSecAttrAccount as String: ad] as CFDictionary) } }
    var bagli: Bool { kasaOku("anahtar") != nil && kasaOku("gizli") != nil }
    var ustSinir: Double { let v = UserDefaults.standard.double(forKey: "borsaUst"); return v > 0 ? v : 2000 }

    // MARK: imzalı çağrı
    private func cagri(_ yontem: String, _ yol: String, _ p: [(String, String)] = [], imzali: Bool = true) async throws -> [String: Any] {
        var parca = p.map { $0.0 + "=" + ($0.1.addingPercentEncoding(withAllowedCharacters: .alphanumerics.union(CharacterSet(charactersIn: "._-"))) ?? $0.1) }
        var istek: URLRequest
        if imzali {
            guard let a = kasaOku("anahtar"), let g = kasaOku("gizli") else { throw BorsaHata(mesaj: "Borsa hesabı bağlı değil.") }
            parca.append("timestamp=" + String(Int64(Date().timeIntervalSince1970 * 1000))); parca.append("recvWindow=10000")
            let metin = parca.joined(separator: "&")
            let imza = HMAC<SHA256>.authenticationCode(for: Data(metin.utf8), using: SymmetricKey(data: Data(g.utf8))).map { String(format: "%02x", $0) }.joined()
            let tam = metin + "&signature=" + imza
            if yontem == "GET" { istek = URLRequest(url: URL(string: taban + yol + "?" + tam)!) }
            else { istek = URLRequest(url: URL(string: taban + yol)!); istek.httpBody = Data(tam.utf8); istek.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type") }
            guard a.unicodeScalars.allSatisfy({ $0.value > 32 && $0.value < 127 }) else { throw BorsaHata(mesaj: "API anahtarında boşluk ya da geçersiz karakter var; bağlantıyı kesip anahtarı yeniden yapıştır.") }
            istek.setValue(a, forHTTPHeaderField: "X-MBX-APIKEY")
        } else {
            istek = URLRequest(url: URL(string: taban + yol + (parca.isEmpty ? "" : "?" + parca.joined(separator: "&")))!)
        }
        istek.httpMethod = yontem; istek.timeoutInterval = 25; istek.cachePolicy = .reloadIgnoringLocalCacheData
        let (veri, yanit): (Data, URLResponse)
        do { (veri, yanit) = try await URLSession.shared.data(for: istek) }
        catch {
            // Bir kez daha dene; yine olmazsa hatanın türü kodla bildirilir (anahtar ya da adres yazılmaz).
            do { try await Task.sleep(nanoseconds: 800_000_000); (veri, yanit) = try await URLSession.shared.data(for: istek) }
            catch let e as NSError { throw BorsaHata(mesaj: "Borsaya ulaşılamadı (" + e.domain.replacingOccurrences(of: "NSURLErrorDomain", with: "ağ") + " " + String(e.code) + "). İnternetini kontrol edip yeniden dene.") }
        }
        let j = (try? JSONSerialization.jsonObject(with: veri)) as? [String: Any] ?? [:]
        let kod = (j["code"] as? Int) ?? ((yanit as? HTTPURLResponse)?.statusCode == 200 ? 0 : -1)
        if kod != 0 { throw BorsaHata(mesaj: "Borsa isteği reddetti: " + String(describing: j["msg"] ?? j["message"] ?? "bilinmeyen hata").prefix(140) + " (kod " + String(kod) + ")") }
        return j
    }
    private func sayi(_ v: Any?) -> Decimal? { if let s = v as? String { return Decimal(string: s) }; if let n = v as? NSNumber { return n.decimalValue }; return nil }
    private func asagi(_ x: Decimal, _ adim: Decimal) -> String {
        guard adim > 0 else { return NSDecimalNumber(decimal: x).stringValue }
        var b = x / adim, y = Decimal(); NSDecimalRound(&y, &b, 0, .down)
        return NSDecimalNumber(decimal: y * adim).stringValue
    }

    // MARK: okuma
    func hesap() async throws -> [String: Any] {
        let j = try await cagri("GET", "/open/v1/account/spot"), d = j["data"] as? [String: Any] ?? [:]
        let v = (d["accountAssets"] as? [[String: Any]] ?? []).compactMap { a -> [String: Any]? in
            guard let ad = a["asset"] as? String, let s = sayi(a["free"]), let k = sayi(a["locked"]), s + k > 0 else { return nil }
            return ["varlik": ad, "serbest": NSDecimalNumber(decimal: s).doubleValue, "kilitli": NSDecimalNumber(decimal: k).doubleValue]
        }
        return ["varliklar": v, "islemAcik": (d["canTrade"] as? Int ?? 0) == 1, "cekimAcik": (d["canWithdraw"] as? Int ?? 0) == 1]
    }
    private func sembol(_ taban: String, _ karsi: String) async throws -> [String: Any] {
        if semboller.isEmpty { let j = try await cagri("GET", "/open/v1/common/symbols", imzali: false); semboller = ((j["data"] as? [String: Any])?["list"] as? [[String: Any]]) ?? [] }
        guard let s = semboller.first(where: { ($0["baseAsset"] as? String) == taban && ($0["quoteAsset"] as? String) == karsi }) else { throw BorsaHata(mesaj: taban + "/" + karsi + " bu borsada işlem görmüyor.") }
        return s
    }
    // Borsada işlem gören pariteler (herkese açık liste; anahtar gerekmez).
    func pariteler() async throws -> [[String: String]] {
        if semboller.isEmpty { let j = try await cagri("GET", "/open/v1/common/symbols", imzali: false); semboller = ((j["data"] as? [String: Any])?["list"] as? [[String: Any]]) ?? [] }
        return semboller.compactMap { s in guard let t = s["baseAsset"] as? String, let k = s["quoteAsset"] as? String, (s["spotTradingEnable"] as? Int ?? 1) == 1 else { return nil }; return ["taban": t, "karsi": k] }
    }
    private func suzgec(_ s: [String: Any], _ tur: String, _ alan: String) -> Decimal {
        for f in (s["filters"] as? [[String: Any]] ?? []) where (f["filterType"] as? String) == tur { if let d = sayi(f[alan]) { return d } }
        return 0
    }

    // MARK: plan: piyasa alımı + zarar durdurma ve kâr alma (biri gerçekleşince diğeri iptal olur)
    @MainActor private func onay(_ baslik: String, _ metin: String, _ dugme: String) async -> Bool {
        guard let kok = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first?.rootViewController else { return false }
        return await withCheckedContinuation { s in
            let a = UIAlertController(title: baslik, message: metin, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "Vazgeç", style: .cancel) { _ in s.resume(returning: false) })
            a.addAction(UIAlertAction(title: dugme, style: .default) { _ in s.resume(returning: true) })
            var ust = kok; while let p = ust.presentedViewController { ust = p }; ust.present(a, animated: true)
        }
    }
    private func kimlik(_ neden: String) async -> Bool {
        let b = LAContext(); var e: NSError?
        guard b.canEvaluatePolicy(.deviceOwnerAuthentication, error: &e) else { return false } // telefon kilidi yoksa gerçek emir gönderilmez
        return (try? await b.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: neden)) ?? false
    }
    func plan(taban tb: String, karsi: String, tutar: Double, durdur: Double, hedef: Double) async throws -> [String: Any] {
        guard !mesgul else { throw BorsaHata(mesaj: "Önceki emir hâlâ işleniyor.") }
        guard tb.range(of: "^[A-Z0-9]{1,15}$", options: .regularExpression) != nil, ["TRY", "USDT"].contains(karsi) else { throw BorsaHata(mesaj: "Geçersiz parite.") }
        // Seviyeler isteğe bağlıdır: 0 gönderilen seviye kapalıdır.
        guard tutar > 0, durdur >= 0, hedef >= 0, (durdur == 0 || hedef == 0 || hedef > durdur) else { throw BorsaHata(mesaj: "Seviyeler geçersiz: kâr alma, zarar durdurmanın üstünde olmalı.") }
        guard tutar <= ustSinir else { throw BorsaHata(mesaj: "Tutar emir başına üst sınırı aşıyor (" + String(Int(ustSinir)) + "). Sınırı Hesap ekranından değiştirebilirsin.") }
        let s = try await sembol(tb, karsi)
        guard (s["spotTradingEnable"] as? Int ?? 1) == 1, let ad = s["symbol"] as? String else { throw BorsaHata(mesaj: "Bu paritede işlem kapalı.") }
        let oco = (s["ocoEnable"] as? Int ?? 0) == 1, enAz = suzgec(s, "NOTIONAL", "minNotional"), fiyatAdim = suzgec(s, "PRICE_FILTER", "tickSize"), miktarAdim = suzgec(s, "LOT_SIZE", "stepSize")
        if durdur > 0, hedef > 0, !oco { throw BorsaHata(mesaj: "Bu paritede zarar durdurma ve kâr alma birlikte kurulamıyor; birini kapatıp yeniden dene.") }
        if enAz > 0, Decimal(tutar) < enAz * Decimal(1.05) { throw BorsaHata(mesaj: "Tutar bu parite için en az " + NSDecimalNumber(decimal: enAz * Decimal(1.05)).stringValue + " " + karsi + " olmalı.") }
        let birim = karsi == "TRY" ? "TL" : "USDT", hs = asagi(Decimal(hedef), fiyatAdim), ds = asagi(Decimal(durdur), fiyatAdim), dl = asagi(Decimal(durdur) * Decimal(0.995), fiyatAdim)
        let ozet = "GERÇEK PARA\n\n" + tb + " alımı: " + String(format: "%.2f", tutar) + " " + birim + " (piyasa fiyatından)\nZarar durdurma: " + (durdur > 0 ? ds + " " + birim : "kapalı") + "\nKâr alma: " + (hedef > 0 ? hs + " " + birim : "kapalı") + "\n\nAlım hemen gerçekleşir ve geri alınamaz." + (durdur > 0 && hedef > 0 ? " Ardından satış emirleri birlikte kurulur; biri gerçekleşince diğeri iptal olur." : durdur > 0 || hedef > 0 ? " Ardından satış emri kurulur." : " Otomatik satış emri kurulmaz.")
        guard await onay("Emirleri gönder?", ozet, "Onayla ve gönder") else { throw BorsaHata(mesaj: "Vazgeçildi; emir gönderilmedi.") }
        guard await kimlik("Gerçek emirleri onayla") else { throw BorsaHata(mesaj: "Kimlik doğrulanmadı; emir gönderilmedi.") }
        mesgul = true; defer { mesgul = false }
        // 1) piyasa alımı
        let al = try await cagri("POST", "/open/v1/orders", [("symbol", ad), ("side", "0"), ("type", "2"), ("quoteOrderQty", String(format: "%.2f", tutar))])
        let no = String(describing: (al["data"] as? [String: Any])?["orderId"] ?? "")
        // 2) gerçekleşen miktar
        var alinan = Decimal(0), odenen = Decimal(0)
        for _ in 0..<8 {
            try? await Task.sleep(nanoseconds: 700_000_000)
            if let d = (try? await cagri("GET", "/open/v1/orders/detail", [("orderId", no)]))?["data"] as? [String: Any] { alinan = sayi(d["executedQty"]) ?? 0; odenen = sayi(d["executedQuoteQty"]) ?? 0; if alinan > 0 { break } }
        }
        let ort = alinan > 0 ? NSDecimalNumber(decimal: odenen / alinan).doubleValue : 0
        if durdur == 0 && hedef == 0 && alinan > 0 { return ["ok": true, "adim": "tamam", "alinan": NSDecimalNumber(decimal: alinan).doubleValue, "ortalama": ort, "mesaj": "Alındı."] }
        guard alinan > 0 else { return ["ok": false, "adim": "alim", "mesaj": "Alım emri gönderildi (no " + no + ") ama gerçekleşen miktar okunamadı. Koruma kurulmadı; borsadan denetle."] }
        // 3) koruma: ücret düşmüş olabilir, eldeki serbest miktar esas alınır
        do {
            let h = try await hesap(), serbest = ((h["varliklar"] as? [[String: Any]])?.first { ($0["varlik"] as? String) == tb }?["serbest"] as? Double) ?? 0
            let miktar = asagi(min(alinan, Decimal(serbest)), miktarAdim)
            guard (Decimal(string: miktar) ?? 0) > 0 else { throw BorsaHata(mesaj: "satılabilir miktar çok küçük") }
            if durdur > 0 && hedef > 0 { _ = try await cagri("POST", "/open/v1/orders/oco", [("symbol", ad), ("side", "1"), ("quantity", miktar), ("price", hs), ("stopPrice", ds), ("stopLimitPrice", dl)]) }
            else if hedef > 0 { _ = try await cagri("POST", "/open/v1/orders", [("symbol", ad), ("side", "1"), ("type", "1"), ("quantity", miktar), ("price", hs)]) } // yalnız kâr alma: limit satış
            else if durdur > 0 { _ = try await cagri("POST", "/open/v1/orders", [("symbol", ad), ("side", "1"), ("type", "4"), ("quantity", miktar), ("price", dl), ("stopPrice", ds)]) } // yalnız zarar durdurma
            return ["ok": true, "adim": "tamam", "alinan": NSDecimalNumber(decimal: alinan).doubleValue, "ortalama": ort, "mesaj": "Alındı."]
        } catch let e as BorsaHata {
            return ["ok": false, "adim": "koruma", "alinan": NSDecimalNumber(decimal: alinan).doubleValue, "ortalama": ort, "mesaj": "ALIM YAPILDI ama zarar durdurma ve kâr alma kurulamadı: " + e.mesaj + " Coin hesabında korumasız duruyor; borsadan elle kur ya da sat."]
        }
    }

    // MARK: bağlama (anahtarı kullanıcı yerel pencerede girer)
    @MainActor func baglaPenceresi() async -> (String, String)? {
        guard let kok = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first?.rootViewController else { return nil }
        return await withCheckedContinuation { s in
            let a = UIAlertController(title: "Binance TR hesabını bağla", message: "Binance TR'de bir API anahtarı oluştur: yalnız okuma ve spot işlem yetkisi ver, PARA ÇEKME YETKİSİ VERME. Anahtar yalnız bu telefonun güvenli kasasında saklanır.", preferredStyle: .alert)
            a.addTextField { $0.placeholder = "API anahtarı"; $0.autocorrectionType = .no; $0.autocapitalizationType = .none; $0.isSecureTextEntry = true }
            a.addTextField { $0.placeholder = "Gizli anahtar"; $0.autocorrectionType = .no; $0.autocapitalizationType = .none; $0.isSecureTextEntry = true }
            a.addAction(UIAlertAction(title: "Vazgeç", style: .cancel) { _ in s.resume(returning: nil) })
            a.addAction(UIAlertAction(title: "Bağla", style: .default) { _ in
                let k = a.textFields?[0].text?.trimmingCharacters(in: .whitespacesAndNewlines) ?? "", g = a.textFields?[1].text?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                s.resume(returning: k.count >= 16 && g.count >= 16 ? (k, g) : nil)
            })
            var ust = kok; while let p = ust.presentedViewController { ust = p }; ust.present(a, animated: true)
        }
    }
    func bagla() async throws -> [String: Any] {
        guard let (k, g) = await baglaPenceresi() else { throw BorsaHata(mesaj: "Bağlama iptal edildi ya da anahtar eksik.") }
        guard kasaYaz("anahtar", k), kasaYaz("gizli", g) else { kasaSil(); throw BorsaHata(mesaj: "Anahtar güvenli kasaya yazılamadı.") }
        do { let h = try await hesap(); return h } catch { kasaSil(); throw error } // çalışmayan anahtar saklanmaz
    }
    func kopar() { kasaSil(); semboller = [] }
    @MainActor func sinirSor() async {
        guard let kok = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first?.rootViewController else { return }
        await withCheckedContinuation { (s: CheckedContinuation<Void, Never>) in
            let a = UIAlertController(title: "Emir başına üst sınır", message: "Tek bir gerçek alımda harcanabilecek en yüksek tutar (TL ya da USDT). Şu an: " + String(Int(ustSinir)), preferredStyle: .alert)
            a.addTextField { $0.keyboardType = .numberPad; $0.placeholder = "Örn. 2000" }
            a.addAction(UIAlertAction(title: "Vazgeç", style: .cancel) { _ in s.resume() })
            a.addAction(UIAlertAction(title: "Kaydet", style: .default) { _ in if let v = Double(a.textFields?[0].text ?? ""), v >= 10, v <= 1_000_000 { UserDefaults.standard.set(v, forKey: "borsaUst") }; s.resume() })
            var ust = kok; while let p = ust.presentedViewController { ust = p }; ust.present(a, animated: true)
        }
    }
}
