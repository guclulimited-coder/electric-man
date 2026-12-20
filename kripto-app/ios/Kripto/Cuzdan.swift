// Tusneldax CryptoAI — uygulama içi cüzdan (BNB Smart Chain; TSNX ve aynı ağdaki coinler), 20 Aralık 2026.
// Kapsam: yalnız ALMA ve bakiye görme. Bu dosyada imzalama ya da gönderme yoktur.
// Güvenlik düzeni:
//  • Kurtarma ifadesi telefonda üretilir, yalnız güvenli kasada (Keychain, bu cihaza özel) durur; sayfaya ve sunucuya hiç verilmez.
//  • Sayfa yalnız açık adresi alır. Kurtarma ifadesi yalnız yerel pencerede, Face ID / paroladan sonra gösterilir.
//  • Adres üretimi yaygın açık kaynak kitaplıkla yapılır ve her açılışta bilinen sınama değeriyle doğrulanır; doğrulama geçmezse cüzdan oluşturulmaz.
import Foundation
import UIKit
import CoreImage
import Security
import LocalAuthentication
import web3swift
import Web3Core

final class Cuzdan {
    static let ortak = Cuzdan()
    private let servis = "com.tusneldax.cryptoai.cuzdan"
    private let yol = "m/44'/60'/0'/0" // MetaMask ve Trust Wallet ile aynı yol: ifade o uygulamalarda da aynı adresi verir
    // Herkesçe bilinen sınama ifadesi ve ondan çıkması gereken adres (Hardhat/Foundry varsayılanı). Yalnız doğrulama içindir, para tutmaz.
    private let sinamaIfade = "test test test test test test test test test test test junk"
    private let sinamaAdres = "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266"

    private func adresUret(_ ifade: String) -> String? {
        guard let k = try? BIP32Keystore(mnemonics: ifade, password: "", mnemonicsPassword: "", language: .english, prefixPath: yol) else { return nil }
        return k.addresses?.first?.address
    }
    lazy var saglam: Bool = adresUret(sinamaIfade)?.lowercased() == sinamaAdres

    private func kasaYaz(_ deger: String) -> Bool {
        let s: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: servis, kSecAttrAccount as String: "ifade"]
        var e = s; e[kSecValueData as String] = Data(deger.utf8); e[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        return SecItemAdd(e as CFDictionary, nil) == errSecSuccess // var olanın üstüne yazmaz: mevcut cüzdan yanlışlıkla silinemez
    }
    private func kasaOku() -> String? {
        let s: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: servis, kSecAttrAccount as String: "ifade", kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var c: CFTypeRef?
        guard SecItemCopyMatching(s as CFDictionary, &c) == errSecSuccess, let d = c as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }
    var adres: String? { if let a = UserDefaults.standard.string(forKey: "cuzdanAdres") { return a }; guard let i = kasaOku(), let a = adresUret(i) else { return nil }; UserDefaults.standard.set(a, forKey: "cuzdanAdres"); return a }

    // Adresin karekodu (PNG, base64): telefonda üretilir.
    func karekod() -> String {
        guard let a = adres, let f = CIFilter(name: "CIQRCodeGenerator") else { return "" }
        f.setValue(Data(a.utf8), forKey: "inputMessage"); f.setValue("M", forKey: "inputCorrectionLevel")
        guard let c = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 10, y: 10)), let g = CIContext().createCGImage(c, from: c.extent) else { return "" }
        return UIImage(cgImage: g).pngData()?.base64EncodedString() ?? ""
    }
    func olustur() throws -> String {
        guard saglam else { throw BorsaHata(mesaj: "Cüzdan doğrulaması geçmedi; güvenlik için cüzdan oluşturulmadı.") }
        if let a = adres { return a } // tek cüzdan: var olan korunur
        guard let ifade = try? BIP39.generateMnemonics(bitsOfEntropy: 128), ifade.split(separator: " ").count == 12, let a = adresUret(ifade), adresUret(ifade) == a else { throw BorsaHata(mesaj: "Cüzdan üretilemedi.") }
        guard kasaYaz(ifade), kasaOku() == ifade else { throw BorsaHata(mesaj: "Kurtarma ifadesi güvenli kasaya yazılamadı; cüzdan oluşturulmadı.") }
        UserDefaults.standard.set(a, forKey: "cuzdanAdres"); return a
    }
    private func kimlik(_ neden: String) async -> Bool {
        let b = LAContext(); var e: NSError?
        guard b.canEvaluatePolicy(.deviceOwnerAuthentication, error: &e) else { return false }
        return (try? await b.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: neden)) ?? false
    }
    // Kurtarma ifadesini yalnız yerel pencerede gösterir; sayfaya dönmez.
    @MainActor func yedekGoster() async throws {
        guard let ifade = kasaOku() else { throw BorsaHata(mesaj: "Cüzdan yok.") }
        guard await kimlik("Kurtarma ifadesini göster") else { throw BorsaHata(mesaj: "Kimlik doğrulanmadı.") }
        guard let kok = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first?.rootViewController else { return }
        let sirali = ifade.split(separator: " ").enumerated().map { String($0.offset + 1) + ". " + $0.element }.joined(separator: "\n")
        await withCheckedContinuation { (s: CheckedContinuation<Void, Never>) in
            let a = UIAlertController(title: "Kurtarma ifaden (12 kelime)", message: sirali + "\n\nKâğıda yaz ve sakla. Ekran görüntüsü alma, kimseyle paylaşma. Bu kelimeleri bilen coinlerini alabilir; kaybedersen coinlerin geri gelmez.", preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "Yazdım, kapat", style: .default) { _ in s.resume() })
            var ust = kok; while let p = ust.presentedViewController { ust = p }; ust.present(a, animated: true)
        }
    }
}
