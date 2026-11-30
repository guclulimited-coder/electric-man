// SantiyeX Telsiz — yerel ağ modu (internetsiz), iPhone (30 Kasım 2026).
// Bir telefon "ana cihaz" olur (kişisel erişim noktasını açan ya da aynı Wi-Fi'deki herhangi biri): TCP dinler ve Bonjour ile
// "_sxtelsiz._tcp" olarak duyurur. Diğerleri aynı ağda bulur ve bağlanır. Ana cihaz gelen her çerçeveyi diğer herkese aktarır.
// Çerçeve: [tip 1 bayt: 0 yazı, 1 ses][uzunluk 4 bayt][veri]. Yazı ve ses biçimi internet moduyla aynıdır.
import Foundation
import Network
import WebKit

final class YerelTelsiz {
    static let shared = YerelTelsiz()
    weak var web: WKWebView?
    private var dinleyici: NWListener?
    private var baglantilar: [NWConnection] = []
    private var istemci: NWConnection?
    private var tarayici: NWBrowser?
    private var bulunan: [String: NWEndpoint] = [:]
    private let kuyruk = DispatchQueue(label: "yerel-telsiz")

    // ana cihaz olarak başlat
    func sunucu(ad: String, cevap: @escaping (Any?, String?) -> Void) {
        kapat()
        do {
            let p = NWParameters.tcp; p.includePeerToPeer = true
            let d = try NWListener(using: p)
            d.service = NWListener.Service(name: String(ad.prefix(40)), type: "_sxtelsiz._tcp")
            d.newConnectionHandler = { [weak self] c in self?.kabul(c) }
            var cevaplandi = false
            d.stateUpdateHandler = { durum in
                switch durum {
                case .ready: if !cevaplandi { cevaplandi = true; DispatchQueue.main.async { cevap(["ok": true], nil) } }
                case .failed(let e): if !cevaplandi { cevaplandi = true; DispatchQueue.main.async { cevap(["ok": false, "hata": "Yerel ağ başlatılamadı: \(e.localizedDescription)"], nil) } }
                default: break
                }
            }
            d.start(queue: kuyruk); dinleyici = d
        } catch { cevap(["ok": false, "hata": "Yerel ağ başlatılamadı"], nil) }
    }
    private func kabul(_ c: NWConnection) {
        baglantilar.append(c)
        c.stateUpdateHandler = { [weak self, weak c] d in if case .failed = d, let c = c { self?.cikar(c) }; if case .cancelled = d, let c = c { self?.cikar(c) } }
        c.start(queue: kuyruk)
        oku(c) { [weak self] tip, veri in
            guard let self = self else { return }
            for b in self.baglantilar where b !== c { self.yaz(b, tip, veri) }   // diğerlerine aktar
            self.jsye(tip, veri)                                                  // ana cihazın kendisine
        }
    }
    private func cikar(_ c: NWConnection) { baglantilar.removeAll { $0 === c } }

    // aynı ağdaki ana cihazları ara
    func ara(cevap: @escaping (Any?, String?) -> Void) {
        tarayici?.cancel(); bulunan = [:]
        let p = NWParameters(); p.includePeerToPeer = true
        let t = NWBrowser(for: .bonjour(type: "_sxtelsiz._tcp", domain: nil), using: p)
        t.browseResultsChangedHandler = { [weak self] sonuc, _ in
            for r in sonuc { if case let .service(name, _, _, _) = r.endpoint { self?.bulunan[name] = r.endpoint } }
        }
        t.start(queue: kuyruk); tarayici = t
        kuyruk.asyncAfter(deadline: .now() + 2.5) { [weak self] in
            let L: [String] = self.map { Array($0.bulunan.keys) } ?? []
            DispatchQueue.main.async { cevap(["liste": L], nil) }
        }
    }
    func baglan(ad: String, cevap: @escaping (Any?, String?) -> Void) {
        guard let uc = bulunan[ad] else { cevap(["ok": false, "hata": "Ana cihaz bulunamadı; aynı ağda olduğunuzdan emin olun"], nil); return }
        istemci?.cancel()
        let p = NWParameters.tcp; p.includePeerToPeer = true
        let c = NWConnection(to: uc, using: p)
        var cevaplandi = false
        c.stateUpdateHandler = { [weak self] d in
            switch d {
            case .ready: if !cevaplandi { cevaplandi = true; DispatchQueue.main.async { cevap(["ok": true], nil) } }
            case .failed, .cancelled:
                if !cevaplandi { cevaplandi = true; DispatchQueue.main.async { cevap(["ok": false, "hata": "Bağlanılamadı"], nil) } }
                else { DispatchQueue.main.async { self?.web?.evaluateJavaScript("window.__yerelKoptu&&window.__yerelKoptu()", completionHandler: nil) } }
            default: break
            }
        }
        c.start(queue: kuyruk); istemci = c
        oku(c) { [weak self] tip, veri in self?.jsye(tip, veri) }
    }
    func gonder(tip: Int, veri: Data) {
        kuyruk.async { [weak self] in
            guard let self = self else { return }
            if let c = self.istemci { self.yaz(c, UInt8(tip), veri) }
            for b in self.baglantilar { self.yaz(b, UInt8(tip), veri) }
        }
    }
    func kapat() {
        dinleyici?.cancel(); dinleyici = nil
        for b in baglantilar { b.cancel() }; baglantilar = []
        istemci?.cancel(); istemci = nil
        tarayici?.cancel(); tarayici = nil
    }

    private func yaz(_ c: NWConnection, _ tip: UInt8, _ veri: Data) {
        var d = Data([tip]); var n = UInt32(veri.count).bigEndian
        d.append(Data(bytes: &n, count: 4)); d.append(veri)
        c.send(content: d, completion: .contentProcessed { _ in })
    }
    private func oku(_ c: NWConnection, _ gelen: @escaping (UInt8, Data) -> Void) {
        c.receive(minimumIncompleteLength: 5, maximumLength: 5) { [weak self] bas, _, bitti, hata in
            guard let bas = bas, bas.count == 5, hata == nil else { return }
            let tip = bas[bas.startIndex], n = Int(bas.subdata(in: (bas.startIndex + 1)..<(bas.startIndex + 5)).withUnsafeBytes { $0.load(as: UInt32.self).bigEndian })
            if n > 1_000_000 { c.cancel(); return }
            c.receive(minimumIncompleteLength: n, maximumLength: n) { veri, _, _, h2 in
                guard let veri = veri, h2 == nil else { return }
                gelen(tip, veri)
                if !bitti { self?.oku(c, gelen) }
            }
        }
    }
    private func jsye(_ tip: UInt8, _ veri: Data) {
        let b64 = veri.base64EncodedString()
        DispatchQueue.main.async { [weak self] in self?.web?.evaluateJavaScript("window.__yerelGelen&&window.__yerelGelen(\(tip),'\(b64)')", completionHandler: nil) }
    }
}
