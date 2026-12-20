import SwiftUI
import UIKit
import WebKit
import CoreMotion
import CoreLocation
import UserNotifications
import VisionKit

/// Uygulama sayfaları (www/) huapp://app/ altında sunulur; ES modülleri internet sürümündeki gibi çalışır.
final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    static let scheme = "huapp"
    static var gelenDizin: URL { FileManager.default.temporaryDirectory.appendingPathComponent("gelen", isDirectory: true) }
    let root = Bundle.main.resourceURL!.appendingPathComponent("www", isDirectory: true)
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.host == "app" else { task.didFailWithError(URLError(.badURL)); return }
        var path = url.path; if path.isEmpty || path == "/" { path = "/index.html" }
        // "Birlikte aç" ile gelen dosyalar (RAR/ZIP arşivleri yüzlerce MB olabilir)
        if path.hasPrefix("/gelen/") {
            let dir = BundleSchemeHandler.gelenDizin
            let file = dir.appendingPathComponent(String(path.dropFirst("/gelen/".count))).standardizedFileURL
            guard file.path.hasPrefix(dir.standardizedFileURL.path + "/"), let data = try? Data(contentsOf: file, options: .mappedIfSafe) else {
                task.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: [:])!); task.didFinish(); return
            }
            task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": ["jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png"][file.pathExtension.lowercased()] ?? "application/octet-stream", "Content-Length": String(data.count), "Access-Control-Allow-Origin": "*"])!)
            task.didReceive(data); task.didFinish(); return
        }
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: [:])!); task.didFinish(); return
        }
        let types = ["html": "text/html; charset=utf-8", "css": "text/css; charset=utf-8", "mjs": "text/javascript; charset=utf-8", "js": "text/javascript; charset=utf-8", "json": "application/json", "wasm": "application/wasm", "png": "image/png", "svg": "image/svg+xml"]
        let headers = ["Content-Type": types[file.pathExtension.lowercased()] ?? "application/octet-stream", "Content-Length": String(data.count), "Cache-Control": "no-cache"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(data); task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

struct AppView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(context.coordinator.files, forURLScheme: BundleSchemeHandler.scheme)
        config.websiteDataStore = .default()
        config.userContentController.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "em")
        let shim = "(()=>{window.EMNative=Object.freeze({platform:'ios',call:o=>window.webkit.messageHandlers.em.postMessage(o)});})();"
        config.userContentController.addUserScript(WKUserScript(source: shim, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // TestFlight (deneme dağıtımı) kurulumlarında Usta Paketi açık: testçiler ödeme ekranına takılmasın. Mağaza sürümünü etkilemez.
        if Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt" {
            config.userContentController.addUserScript(WKUserScript(source: "window.HU_TESTFLIGHT=true;", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        let view = WKWebView(frame: .zero, configuration: config)
        view.isOpaque = false
        view.backgroundColor = UIColor(red: 1.0, green: 0.957, blue: 0.886, alpha: 1)
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        context.coordinator.view = view
        view.load(URLRequest(url: URL(string: "\(BundleSchemeHandler.scheme)://app/index.html")!))
        return view
    }
    func updateUIView(_ view: WKWebView, context: Context) {}
    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.configuration.userContentController.removeScriptMessageHandler(forName: "em", contentWorld: .page)
        coordinator.stopMag()
        TelsizSes.shared.durdur()
        TelsizSes.shared.web = nil
        YerelTelsiz.shared.kapat()
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
        static var eskiParlaklik: CGFloat? = nil
        let files = BundleSchemeHandler()
        let ads = AdManager()
        let store = StoreManager()
        let motion = CMMotionManager()
        weak var view: WKWebView?
        private var gelenGozcu: NSObjectProtocol?
        override init() {
            super.init()
            gelenGozcu = NotificationCenter.default.addObserver(forName: .gelenDosya, object: nil, queue: .main) { [weak self] n in
                if let u = n.object as? URL { self?.gelenDosya(u) }
            }
        }
        /// "SantiyeX ile aç": dosya geçici klasöre kopyalanır, sayfa huapp://app/gelen/… adresinden okur.
        func gelenDosya(_ u: URL) {
            if u.scheme == "santiyex", u.host == "davet" {
                let arg = (try? String(data: JSONSerialization.data(withJSONObject: [u.absoluteString]), encoding: .utf8)) ?? "[]"
                var deneme = 0
                func ilet() {
                    guard let v = view else { return }
                    v.evaluateJavaScript("!!window.__telsizDavet") { r, _ in
                        if (r as? Bool) == true { v.evaluateJavaScript("window.__telsizDavet(...\(arg))") }
                        else if deneme < 120 { deneme += 1; DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { ilet() } }
                    }
                }
                ilet(); return
            }
            let erisim = u.startAccessingSecurityScopedResource(); defer { if erisim { u.stopAccessingSecurityScopedResource() } }
            let fm = FileManager.default, dir = BundleSchemeHandler.gelenDizin
            try? fm.removeItem(at: dir); try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
            let ad = u.lastPathComponent
            let guvenli = ad.components(separatedBy: CharacterSet(charactersIn: "/\\:?#%")).joined(separator: "-")
            let hedef = dir.appendingPathComponent("\(Int(Date().timeIntervalSince1970))-\(guvenli)")
            do { try fm.copyItem(at: u, to: hedef) } catch { return }
            let yol = "huapp://app/gelen/" + (hedef.lastPathComponent.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? "")
            let adJS = (try? String(data: JSONSerialization.data(withJSONObject: [ad, yol]), encoding: .utf8)) ?? "[]"
            var deneme = 0
            func dene() {
                guard let v = view else { return }
                v.evaluateJavaScript("!!window.__dosyaUrl") { r, _ in
                    if (r as? Bool) == true { v.evaluateJavaScript("window.__dosyaUrl(...\(adJS))") }
                    else if deneme < 60 { deneme += 1; DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { dene() } }
                }
            }
            dene()
        }
        private var magBuf: [Double] = []
        private var magTimer: Timer?

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { decisionHandler(.cancel); return }
            if url.scheme == BundleSchemeHandler.scheme && url.host == "app" { decisionHandler(.allow); return }
            if url.scheme == "about" || url.scheme == "blob" || url.scheme == "data" { decisionHandler(.allow); return }
            decisionHandler(.cancel)
            if ["https", "tel", "mailto", "whatsapp"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }
        }
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url, ["https", "whatsapp"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }
            return nil
        }
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
            guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.scheme == BundleSchemeHandler.scheme,
                  let body = message.body as? [String: Any], let action = body["action"] as? String else { replyHandler(nil, "INVALID_SOURCE"); return }
            let root = view?.window?.rootViewController
            switch action {
            case "adtest": replyHandler(["on": ads.toggleTestPhone()], nil)
            case "cepModu": // telsiz cep modu: ekran kilitlenmez ve kararır
                let ac = body["ac"] as? Bool ?? false
                if ac { if Coordinator.eskiParlaklik == nil { Coordinator.eskiParlaklik = UIScreen.main.brightness }; UIScreen.main.brightness = 0.0 }
                else if let p = Coordinator.eskiParlaklik { UIScreen.main.brightness = p; Coordinator.eskiParlaklik = nil }
                UIApplication.shared.isIdleTimerDisabled = ac
                replyHandler(["ok": true], nil)
            case "telsizMikrofon": TelsizSes.shared.web = view; TelsizSes.shared.mikrofon(ac: body["ac"] as? Bool ?? false, cevap: replyHandler)
            case "telsizCal": TelsizSes.shared.cal(body["veri"] as? String ?? ""); replyHandler(["ok": true], nil)
            case "telsizTon": TelsizSes.shared.ton(body["tur"] as? String ?? ""); replyHandler(["ok": true], nil)
            case "yerelSunucu": YerelTelsiz.shared.web = view; TelsizSes.shared.web = view; YerelTelsiz.shared.sunucu(ad: body["ad"] as? String ?? "SantiyeX", cevap: replyHandler)
            case "yerelAra": YerelTelsiz.shared.web = view; YerelTelsiz.shared.ara(cevap: replyHandler)
            case "yerelBaglan": YerelTelsiz.shared.web = view; TelsizSes.shared.web = view; YerelTelsiz.shared.baglan(ad: body["ad"] as? String ?? "", cevap: replyHandler)
            case "yerelGonder": YerelTelsiz.shared.gonder(tip: body["tip"] as? Int ?? 0, veri: Data(base64Encoded: body["veri"] as? String ?? "") ?? Data()); replyHandler(["ok": true], nil)
            case "yerelKapat": YerelTelsiz.shared.kapat(); replyHandler(["ok": true], nil)
            case "telsizHoparlor": TelsizSes.shared.hoparlorAyarla(body["ac"] as? Bool ?? true); replyHandler(["ok": true], nil)
            case "ad":
                guard let root = root else { replyHandler(nil, "SCREEN_UNAVAILABLE"); return }
                ads.show(kind: body["kind"] as? String ?? "", from: root, reply: replyHandler)
            case "subscribe": Task { await store.subscribe(id: body["id"] as? String ?? "", reply: replyHandler) }
            case "subStatus": Task { await store.status(id: body["id"] as? String ?? "", reply: replyHandler) }
            case "subRestore": Task { await store.restore(id: body["id"] as? String ?? "", reply: replyHandler) }
            case "subPrice": Task { await store.price(id: body["id"] as? String ?? "", reply: replyHandler) }
            case "magStart": let ok = startMag(); replyHandler(ok ? ["ok": true] : nil, ok ? nil : "NO_SENSOR")
            case "magStop": stopMag(); replyHandler(["ok": true], nil)
            case "konum": KonumAl.shared.al { replyHandler($0, $1) }
            case "bildirim": Hatirlatma.kur(id: body["id"] as? String ?? "", baslik: body["baslik"] as? String ?? "SantiyeX", metin: body["metin"] as? String ?? "", zaman: (body["zaman"] as? Double ?? 0) / 1000, replyHandler)
            case "bildirimSil": UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [body["id"] as? String ?? ""]); replyHandler(["ok": true], nil)
            case "uygulama":
                var sistem = utsname(); uname(&sistem)
                let model = withUnsafePointer(to: &sistem.machine) { $0.withMemoryRebound(to: CChar.self, capacity: 1) { String(cString: $0) } }
                replyHandler(["surum": (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "") + " (" + (Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "") + ")",
                              "model": model, "sistem": "iOS " + UIDevice.current.systemVersion], nil)
            case "cokme": replyHandler(["var": false], nil)
            case "belgeTara": BelgeTara.shared.baslat(root, replyHandler)
            case "belgeKamera": BelgeKamera.baslat(root, body, replyHandler)
            case "belgeSayfa": BelgeTara.sayfaVer(body["yol"] as? String ?? "", replyHandler)
            case "shareFile": shareFile(body, root, replyHandler)
            case "print": printPage(body["name"] as? String ?? "SantiyeX", replyHandler)
            default: replyHandler(nil, "INVALID_ACTION")
            }
        }

        // PDF paylaşma: sayfa base64 gönderir, geçici dosya paylaş menüsüyle açılır
        private func shareFile(_ body: [String: Any], _ root: UIViewController?, _ reply: @escaping (Any?, String?) -> Void) {
            guard let root = root, let b64 = body["base64"] as? String, let data = Data(base64Encoded: b64), data.count < 60_000_000 else { reply(nil, "INVALID_FILE"); return }
            let raw = (body["name"] as? String ?? "belge.pdf").components(separatedBy: CharacterSet(charactersIn: "/\\:")).joined(separator: "-")
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(raw.isEmpty ? "belge.pdf" : raw)
            do { try data.write(to: url, options: .atomic) } catch { reply(nil, "SHARE_FAILED"); return }
            let vc = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            vc.popoverPresentationController?.sourceView = root.view
            root.present(vc, animated: true); reply(["ok": true], nil)
        }

        // Belge / PDF: iOS yazdırma ekranı (iki parmakla büyütünce PDF olarak paylaşılabilir)
        private func printPage(_ name: String, _ reply: @escaping (Any?, String?) -> Void) {
            guard let v = view else { reply(nil, "PRINT_FAILED"); return }
            let info = UIPrintInfo(dictionary: nil); info.jobName = name; info.outputType = .general
            let pc = UIPrintInteractionController.shared
            pc.printInfo = info; pc.printFormatter = v.viewPrintFormatter()
            pc.present(animated: true) { _, _, _ in }
            reply(["ok": true], nil)
        }

        // pusula algılayıcısı (metal ve akım bulucu): ham manyetometre, 60 ms'de bir toplu gönderim
        func startMag() -> Bool {
            if motion.isMagnetometerActive { return true }
            guard motion.isMagnetometerAvailable else { return false }
            motion.magnetometerUpdateInterval = 1.0 / 100.0
            motion.startMagnetometerUpdates(to: .main) { [weak self] d, _ in
                guard let f = d?.magneticField, let self = self, self.magBuf.count < 1200 else { return }
                self.magBuf += [f.x, f.y, f.z]
            }
            magTimer = Timer.scheduledTimer(withTimeInterval: 0.06, repeats: true) { [weak self] _ in
                guard let self = self, !self.magBuf.isEmpty else { return }
                let s = self.magBuf.map { String(format: "%.2f", $0) }.joined(separator: ","); self.magBuf.removeAll()
                self.view?.evaluateJavaScript("window.__magOrnek&&window.__magOrnek([\(s)])", completionHandler: nil)
            }
            return true
        }
        func stopMag() { motion.stopMagnetometerUpdates(); magTimer?.invalidate(); magTimer = nil; magBuf.removeAll() }
    }
}

extension Notification.Name { static let gelenDosya = Notification.Name("SantiyeXGelenDosya") }


/// Konumla puantaj: tek seferlik konum (yalnız uygulama açıkken). Konum telefonda kalır, sunucuya gönderilmez.
final class KonumAl: NSObject, CLLocationManagerDelegate {
    static let shared = KonumAl()
    private let lm = CLLocationManager()
    private var bekleyen: [(Any?, String?) -> Void] = []
    override init() { super.init(); lm.delegate = self; lm.desiredAccuracy = kCLLocationAccuracyBest }
    func al(_ cevap: @escaping (Any?, String?) -> Void) {
        bekleyen.append(cevap)
        switch lm.authorizationStatus {
        case .notDetermined: lm.requestWhenInUseAuthorization()
        case .denied, .restricted: bitir(nil, "IZIN_YOK")
        default: lm.requestLocation()
        }
    }
    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        guard !bekleyen.isEmpty else { return }
        switch m.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways: m.requestLocation()
        case .denied, .restricted: bitir(nil, "IZIN_YOK")
        default: break
        }
    }
    func locationManager(_ m: CLLocationManager, didUpdateLocations l: [CLLocation]) {
        guard let k = l.last else { return }
        bitir(["lat": k.coordinate.latitude, "lon": k.coordinate.longitude, "dogruluk": k.horizontalAccuracy], nil)
    }
    func locationManager(_ m: CLLocationManager, didFailWithError e: Error) { bitir(nil, "KONUM_YOK") }
    private func bitir(_ v: Any?, _ h: String?) { let b = bekleyen; bekleyen = []; b.forEach { $0(v, h) } }
}

/// Yerel hatırlatma (29 Kasım 2026): ihale tarihi gibi ajanda kayıtları; izin ilk kurulan hatırlatmada istenir.
enum Hatirlatma {
    static func kur(id: String, baslik: String, metin: String, zaman: Double, _ reply: @escaping (Any?, String?) -> Void) {
        let m = UNUserNotificationCenter.current()
        m.requestAuthorization(options: [.alert, .sound, .badge]) { izin, _ in
            DispatchQueue.main.async {
                guard izin else { reply(nil, "IZIN_YOK"); return }
                let t = Date(timeIntervalSince1970: zaman); guard t > Date() else { reply(nil, "GECMIS"); return }
                let c = UNMutableNotificationContent(); c.title = baslik; c.body = metin; c.sound = .default
                let d = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: t)
                m.add(UNNotificationRequest(identifier: id, content: c, trigger: UNCalendarNotificationTrigger(dateMatching: d, repeats: false))) { h in
                    DispatchQueue.main.async { if h != nil { reply(nil, "KURULAMADI") } else { reply(["ok": true], nil) } }
                }
            }
        }
    }
}

/// Belge tarama (Apple belge tarayıcısı, 5 Aralık 2026): kâğıdı canlı bulur, köşeleri düzeltir, art arda sayfa çeker.
/// Taranan sayfalar geçici "gelen" klasörüne JPEG olarak yazılır; sayfa huapp://app/gelen/… adresinden okur.
final class BelgeTara: NSObject, VNDocumentCameraViewControllerDelegate {
    static let shared = BelgeTara()
    private var cevap: ((Any?, String?) -> Void)?
    func baslat(_ root: UIViewController?, _ reply: @escaping (Any?, String?) -> Void) {
        guard VNDocumentCameraViewController.isSupported, let root = root, cevap == nil else { reply(nil, "YOK"); return }
        cevap = reply
        let v = VNDocumentCameraViewController(); v.delegate = self
        (root.presentedViewController ?? root).present(v, animated: true)
    }
    private func bitir(_ c: UIViewController, _ veri: Any?, _ hata: String?) { let k = cevap; cevap = nil; c.dismiss(animated: true) { k?(veri, hata) } }
    func documentCameraViewControllerDidCancel(_ c: VNDocumentCameraViewController) { bitir(c, ["sayfalar": [String]()], nil) }
    func documentCameraViewController(_ c: VNDocumentCameraViewController, didFailWithError error: Error) { bitir(c, nil, "HATA") }
    func documentCameraViewController(_ c: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
        let fm = FileManager.default, dir = BundleSchemeHandler.gelenDizin
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        for eski in (try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? [] where eski.lastPathComponent.hasPrefix("tara-") { try? fm.removeItem(at: eski) }
        let z = Int(Date().timeIntervalSince1970 * 1000); var L: [String] = []
        for i in 0..<scan.pageCount {
            guard let d = BelgeTara.kucult(scan.imageOfPage(at: i), 2400).jpegData(compressionQuality: 0.9) else { continue }
            let ad = "tara-\(z)-\(i).jpg"
            if (try? d.write(to: dir.appendingPathComponent(ad))) != nil { L.append("/gelen/" + ad) }
        }
        bitir(c, ["sayfalar": L], nil)
    }
    /// Çok büyük tarama görüntüsü sayfada açılamayabiliyor; en uzun kenar sınırı aşarsa küçültülür, yön düzleştirilir.
    static func kucult(_ im: UIImage, _ enUzun: CGFloat) -> UIImage {
        let b = im.size, k = min(1, enUzun / max(b.width, b.height, 1))
        let hedef = CGSize(width: (b.width * k).rounded(), height: (b.height * k).rounded())
        let f = UIGraphicsImageRendererFormat(); f.scale = 1; f.opaque = true
        return UIGraphicsImageRenderer(size: hedef, format: f).image { _ in im.draw(in: CGRect(origin: .zero, size: hedef)) }
    }
    /// Yedek yol: sayfa dosyayı adresinden okuyamazsa içeriği doğrudan (base64) ister.
    static func sayfaVer(_ yol: String, _ reply: @escaping (Any?, String?) -> Void) {
        let dir = BundleSchemeHandler.gelenDizin, ad = (yol as NSString).lastPathComponent
        guard ad.hasPrefix("tara-"), let d = try? Data(contentsOf: dir.appendingPathComponent(ad)) else { reply(nil, "YOK"); return }
        reply(["b64": d.base64EncodedString()], nil)
    }
}

