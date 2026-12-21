// Tusneldax CryptoAI — iPhone kabuğu (20 Aralık 2026).
// Uygulama, canlı sayfayı tam ekran gösterir: fiyat verisi tarayıcı motorundan (anlık Paribu aktarıcısı ve Binance) okunduğu için
// telefondaki deneyim sayfayla birebir aynıdır. Ek olarak: Face ID / parola ile uygulama kilidi, aşağı çekip yenileme,
// internet yokken açık hata ekranı, dış bağlantıların Safari'de açılması. Gerçek alım-satım yoktur; borsa anahtarı istenmez.
import SwiftUI
import WebKit
import LocalAuthentication
import AuthenticationServices
import Speech
import AVFoundation
import UserNotifications

private let ADRES = URL(string: "https://tusneldax-token.omerguclu17081987.chatgpt.site/cryptoal/")!
private let IZINLI_SUNUCULAR: Set<String> = ["tusneldax-token.omerguclu17081987.chatgpt.site", "www.tusneldax.com", "tusneldax.com", "auth.openai.com", "chatgpt.com", "accounts.google.com", "appleid.apple.com"]

@main struct KriptoApp: App {
    @UIApplicationDelegateAdaptor(Bildirimci.self) private var bildirimci
    var body: some Scene { WindowGroup { Kok() } }
}

// Fiyat alarmı bildirimleri: cihaz kaydı Apple'dan alınır, sayfaya verilir; sayfa onu hesap sunucusuna kaydeder.
// Bildirime dokununca ilgili coin açılır. Uygulama açıkken de bildirim şeridi ve ses gösterilir.
final class Bildirimci: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    static var belirtec: String?
    static var bekleyenSimge: String?
    static var sonuc: (([String: Any]) -> Void)?
    static var ac: ((String) -> Void)?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let t = deviceToken.map { String(format: "%02x", $0) }.joined()
        Bildirimci.belirtec = t
        Bildirimci.sonuc?(["izin": true, "belirtec": t])
    }
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        Bildirimci.sonuc?(["izin": true, "hata": "Bildirim kaydı alınamadı."])
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound, .list])
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        if let s = response.notification.request.content.userInfo["simge"] as? String, s.range(of: "^[A-Z0-9]{1,20}$", options: .regularExpression) != nil {
            if let ac = Bildirimci.ac { ac(s) } else { Bildirimci.bekleyenSimge = s }
        }
        completionHandler()
    }
    static func iste() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { izin, _ in
            DispatchQueue.main.async {
                guard izin else { sonuc?(["izin": false]); return }
                if let t = belirtec { sonuc?(["izin": true, "belirtec": t]) }
                UIApplication.shared.registerForRemoteNotifications()
            }
        }
    }
}

final class Durum: ObservableObject {
    @Published var kilitli = UserDefaults.standard.bool(forKey: "kilit")
    @Published var hata: String? = nil
    @Published var yukleniyor = true
    @Published var koyu = UserDefaults.standard.bool(forKey: "koyuTema")
    @Published var kilitAcik = UserDefaults.standard.bool(forKey: "kilit") { didSet { UserDefaults.standard.set(kilitAcik, forKey: "kilit") } }
    var yenile: (() -> Void)? = nil
    func ac() {
        let b = LAContext(); var e: NSError?
        guard b.canEvaluatePolicy(.deviceOwnerAuthentication, error: &e) else { kilitli = false; return }
        b.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "CryptoAI kilidini aç") { tamam, _ in DispatchQueue.main.async { if tamam { self.kilitli = false } } }
    }
}

struct Kok: View {
    @StateObject private var d = Durum()
    @Environment(\.scenePhase) private var evre
    // Üst şerit (saat ve pil alanı) sayfa başlığıyla aynı renktedir; sayfa bu alanın altından başlar, başlık saatin altına girmez.
    private var zemin: Color { d.koyu ? Color(red: 11 / 255, green: 16 / 255, blue: 25 / 255) : .white }
    var body: some View {
        ZStack {
            zemin.ignoresSafeArea()
            Sayfa(d: d).ignoresSafeArea(.container, edges: [.bottom, .horizontal]).ignoresSafeArea(.keyboard).opacity(d.hata == nil ? 1 : 0)
            if d.yukleniyor && d.hata == nil { ProgressView().tint(.mint) }
            if let h = d.hata {
                VStack(spacing: 14) {
                    Image(systemName: "wifi.exclamationmark").font(.system(size: 44)).foregroundStyle(.mint)
                    Text("Bağlanılamadı").font(.title3.bold())
                    Text(h).font(.footnote).multilineTextAlignment(.center).foregroundStyle(.secondary).padding(.horizontal, 30)
                    Button("Tekrar dene") { d.hata = nil; d.yukleniyor = true; d.yenile?() }.buttonStyle(.borderedProminent).tint(.mint)
                }
            }
            if d.kilitli {
                zemin.ignoresSafeArea()
                VStack(spacing: 16) {
                    Image(systemName: "lock.shield").font(.system(size: 48)).foregroundStyle(.mint)
                    Text("CryptoAI kilitli").font(.title3.bold())
                    Button("Kilidi aç") { d.ac() }.buttonStyle(.borderedProminent).tint(.mint)
                }
            }
        }
        .preferredColorScheme(d.koyu ? .dark : .light)
        .onAppear { if d.kilitli { d.ac() } }
        .onChange(of: evre) { e in if e == .background && d.kilitAcik { d.kilitli = true } else if e == .active && d.kilitli { d.ac() } }
    }
}

struct Sayfa: UIViewRepresentable {
    @ObservedObject var d: Durum
    func makeCoordinator() -> Yonetici { Yonetici(d) }
    func makeUIView(context: Context) -> WKWebView {
        let a = WKWebViewConfiguration(); a.websiteDataStore = .default(); a.allowsInlineMediaPlayback = true
        a.userContentController.add(context.coordinator, name: "kilit")
        a.userContentController.add(context.coordinator, name: "giris")
        a.userContentController.add(context.coordinator, name: "tema")
        a.userContentController.add(context.coordinator, name: "ses")
        a.userContentController.add(context.coordinator, name: "borsa")
        a.userContentController.add(context.coordinator, name: "cuzdan")
        a.userContentController.add(context.coordinator, name: "bildirim")
        let betik = """
        (function(){
          var m=document.querySelector('meta[name=viewport]'); if(m) m.setAttribute('content','width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover');
          document.documentElement.classList.add('uygulama');
          function satir(){
            var s=document.getElementById('settings'); if(!s||document.getElementById('uygKilit')) return;
            var p=document.createElement('div'); p.className='panel p20'; p.id='uygKilit';
            var h=document.createElement('h3'); h.textContent='Uygulama kilidi';
            var y=document.createElement('p'); y.textContent='Açıkken uygulama her açılışta Face ID ya da telefon parolası ister. Yalnız bu telefondaki ekranı korur.';
            var b=document.createElement('button'); b.className='primary';
            function yaz(){ b.textContent=window.__kilitAcik?'Kilidi kapat':'Kilidi aç'; }
            b.onclick=function(){ window.__kilitAcik=!window.__kilitAcik; yaz(); window.webkit.messageHandlers.kilit.postMessage(window.__kilitAcik?'ac':'kapat'); };
            var k=document.createElement('button'); k.textContent='Şimdi kilitle'; k.style.marginLeft='8px'; k.onclick=function(){ window.webkit.messageHandlers.kilit.postMessage('simdi'); };
            yaz(); p.appendChild(h); p.appendChild(y); p.appendChild(b); p.appendChild(k); s.insertBefore(p, s.children[1]||null);
          }
          document.addEventListener('DOMContentLoaded', satir); setTimeout(satir, 1500);
        })();
        """
        a.userContentController.addUserScript(WKUserScript(source: "window.__kilitAcik=" + (d.kilitAcik ? "true" : "false") + ";", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        a.userContentController.addUserScript(WKUserScript(source: betik, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        let w = WKWebView(frame: .zero, configuration: a)
        w.navigationDelegate = context.coordinator; w.uiDelegate = context.coordinator
        w.isOpaque = false; Sayfa.renk(w, koyu: UserDefaults.standard.bool(forKey: "koyuTema"))
        w.allowsBackForwardNavigationGestures = false; w.scrollView.contentInsetAdjustmentBehavior = .never
        w.scrollView.alwaysBounceHorizontal = false; w.scrollView.showsHorizontalScrollIndicator = false; w.scrollView.bouncesZoom = false; w.scrollView.minimumZoomScale = 1; w.scrollView.maximumZoomScale = 1
        let y = UIRefreshControl(); y.tintColor = .systemMint; y.addTarget(context.coordinator, action: #selector(Yonetici.cek(_:)), for: .valueChanged); w.scrollView.refreshControl = y
        context.coordinator.w = w; d.yenile = { [weak w] in guard let w else { return }; if w.url == nil { w.load(URLRequest(url: ADRES)) } else { w.reload() } }
        w.load(URLRequest(url: ADRES, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 30))
        return w
    }
    func updateUIView(_ w: WKWebView, context: Context) {}
    static func renk(_ w: WKWebView?, koyu: Bool) {
        let r = koyu ? UIColor(red: 11 / 255, green: 16 / 255, blue: 25 / 255, alpha: 1) : UIColor(red: 244 / 255, green: 247 / 255, blue: 251 / 255, alpha: 1)
        w?.backgroundColor = r; w?.scrollView.backgroundColor = r
    }

    final class Yonetici: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
        // Apple ile giriş: yerel pencere açılır, Apple'ın imzalı kimlik belirteci sayfaya verilir; sunucu belirteci doğrular. Parola uygulamaya gelmez.
        func appleGiris() {
            let i = ASAuthorizationAppleIDProvider().createRequest(); i.requestedScopes = [.fullName, .email]
            let k = ASAuthorizationController(authorizationRequests: [i]); k.delegate = self; k.presentationContextProvider = self; k.performRequests()
        }
        func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { w?.window ?? ASPresentationAnchor() }
        private func sonuc(_ v: [String: String]) {
            guard let d = try? JSONSerialization.data(withJSONObject: v), let j = String(data: d, encoding: .utf8) else { return }
            w?.evaluateJavaScript("window.__girisSonuc && window.__girisSonuc(" + j + ")", completionHandler: nil)
        }
        func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization a: ASAuthorization) {
            guard let c = a.credential as? ASAuthorizationAppleIDCredential, let t = c.identityToken, let b = String(data: t, encoding: .utf8) else { sonuc(["hata": "Apple kimliği alınamadı."]); return }
            var v = ["belirtec": b]
            let ad = [c.fullName?.givenName, c.fullName?.familyName].compactMap { $0 }.joined(separator: " ")
            if !ad.isEmpty { v["ad"] = ad }
            sonuc(v)
        }
        func authorizationController(controller: ASAuthorizationController, didCompleteWithError e: Error) {
            sonuc(["hata": (e as NSError).code == ASAuthorizationError.canceled.rawValue ? "Giriş iptal edildi." : "Apple ile giriş tamamlanamadı."])
        }
        func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
            if m.name == "giris" { if (m.body as? String) == "apple" { appleGiris() }; return }
            if m.name == "bildirim" { bildirimIstek(m); return }
            if m.name == "borsa" { borsaIstek(m); return }
            if m.name == "cuzdan" { cuzdanIstek(m); return }
            if m.name == "ses" { let k = (m.body as? String) ?? ""; if k.hasPrefix("basla") { let p = k.split(separator: ":"); dinleyici.basla(dil: p.count > 1 ? String(p[1]) : "tr-TR", sonuc: { [weak self] t, b in self?.sesBildir(["metin": t, "bitti": b]) }, hata: { [weak self] h in self?.sesBildir(["hata": h]) }) } else { dinleyici.bitir() }; return }
            if m.name == "tema" { let k = (m.body as? String) == "koyu"; UserDefaults.standard.set(k, forKey: "koyuTema"); Sayfa.renk(w, koyu: k); d.koyu = k; return }
            guard m.name == "kilit", let k = m.body as? String else { return }
            if k == "ac" { d.kilitAcik = true } else if k == "kapat" { d.kilitAcik = false } else if k == "simdi" { d.kilitli = true }
        }
        let d: Durum; weak var w: WKWebView?
        let dinleyici = Dinleyici()
        // Bildirim köprüsü: yalnız uygulamanın kendi sayfasından gelen istek kabul edilir.
        private func bildirimIstek(_ m: WKScriptMessage) {
            guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.host == ADRES.host else { return }
            let gonder: (String, String) -> Void = { [weak self] ad, veri in self?.w?.evaluateJavaScript("window." + ad + " && window." + ad + "(" + veri + ")", completionHandler: nil) }
            Bildirimci.sonuc = { v in
                guard let d = try? JSONSerialization.data(withJSONObject: v), let j = String(data: d, encoding: .utf8) else { return }
                gonder("__bildirimSonuc", j)
            }
            Bildirimci.ac = { s in gonder("__bildirimAc", "\"" + s + "\"") }
            let k = (m.body as? String) ?? ""
            if k == "iste" { Bildirimci.iste() }
            else if k == "hazir", let s = Bildirimci.bekleyenSimge { Bildirimci.bekleyenSimge = nil; Bildirimci.ac?(s) }
        }
        // Cüzdan köprüsü: sayfaya yalnız açık adres verilir; kurtarma ifadesi yerel pencerede kalır.
        private func cuzdanIstek(_ m: WKScriptMessage) {
            guard m.frameInfo.isMainFrame, m.frameInfo.request.url?.host?.lowercased() == ADRES.host?.lowercased(), let g = m.body as? [String: Any], let isAd = g["is"] as? String else { return }
            let no = g["no"] as? Int ?? 0
            let yanit: ([String: Any]) -> Void = { [weak self] v in
                var c = v; c["is"] = isAd; c["no"] = no
                guard let d = try? JSONSerialization.data(withJSONObject: c), let j = String(data: d, encoding: .utf8) else { return }
                DispatchQueue.main.async { self?.w?.evaluateJavaScript("window.__cuzdanSonuc && window.__cuzdanSonuc(" + j + ")", completionHandler: nil) }
            }
            Task {
                do {
                    let c = Cuzdan.ortak
                    switch isAd {
                    case "durum": yanit(["ok": true, "adres": c.adres ?? "", "saglam": c.saglam, "karekod": c.karekod()])
                    case "olustur": let a = try c.olustur(); yanit(["ok": true, "adres": a, "saglam": true, "karekod": c.karekod()])
                    case "yedek": try await c.yedekGoster(); yanit(["ok": true])
                    default: yanit(["ok": false, "mesaj": "Bilinmeyen istek."])
                    }
                } catch let e as BorsaHata { yanit(["ok": false, "mesaj": e.mesaj]) } catch { yanit(["ok": false, "mesaj": "Beklenmeyen hata."]) }
            }
        }
        // Gerçek hesap köprüsü: yalnız uygulamanın kendi sayfasından gelen istekler kabul edilir; emirler yerel onay ve Face ID ister (Borsa.swift).
        private func borsaIstek(_ m: WKScriptMessage) {
            guard m.frameInfo.isMainFrame, m.frameInfo.request.url?.host?.lowercased() == ADRES.host?.lowercased(), let g = m.body as? [String: Any], let isAd = g["is"] as? String else { return }
            let no = g["no"] as? Int ?? 0
            let yanit: ([String: Any]) -> Void = { [weak self] v in
                var c = v; c["is"] = isAd; c["no"] = no
                guard let d = try? JSONSerialization.data(withJSONObject: c), let j = String(data: d, encoding: .utf8) else { return }
                DispatchQueue.main.async { self?.w?.evaluateJavaScript("window.__borsaSonuc && window.__borsaSonuc(" + j + ")", completionHandler: nil) }
            }
            let b = Borsa.ortak
            Task {
                do {
                    switch isAd {
                    case "durum": yanit(["ok": true, "bagli": b.bagli, "ust": b.ustSinir])
                    case "bagla": var h = try await b.bagla(); h["ok"] = true; h["bagli"] = true; h["ust"] = b.ustSinir; yanit(h)
                    case "kopar": b.kopar(); yanit(["ok": true, "bagli": false, "ust": b.ustSinir])
                    case "bakiye": var h = try await b.hesap(); h["ok"] = true; yanit(h)
                    case "pariteler": yanit(["ok": true, "pariteler": try await b.pariteler()])
                    case "sinir": await b.sinirSor(); yanit(["ok": true, "bagli": b.bagli, "ust": b.ustSinir])
                    case "plan":
                        guard let t = g["taban"] as? String, let k = g["karsi"] as? String, let tu = (g["tutar"] as? NSNumber)?.doubleValue, let du = (g["durdur"] as? NSNumber)?.doubleValue, let he = (g["hedef"] as? NSNumber)?.doubleValue else { throw BorsaHata(mesaj: "Plan eksik.") }
                        yanit(try await b.plan(taban: t, karsi: k, tutar: tu, durdur: du, hedef: he))
                    default: yanit(["ok": false, "mesaj": "Bilinmeyen istek."])
                    }
                } catch let e as BorsaHata { yanit(["ok": false, "mesaj": e.mesaj]) } catch { yanit(["ok": false, "mesaj": "Beklenmeyen hata."]) }
            }
        }
        private func sesBildir(_ v: [String: Any]) {
            guard let d = try? JSONSerialization.data(withJSONObject: v), let j = String(data: d, encoding: .utf8) else { return }
            w?.evaluateJavaScript("window.__sesSonuc && window.__sesSonuc(" + j + ")", completionHandler: nil)
        }
        init(_ d: Durum) { self.d = d }
        @objc func cek(_ y: UIRefreshControl) { d.hata = nil; if w?.url == nil { w?.load(URLRequest(url: ADRES)) } else { w?.reload() }; DispatchQueue.main.asyncAfter(deadline: .now() + 1) { y.endRefreshing() } }
        func webView(_ w: WKWebView, decidePolicyFor n: WKNavigationAction, decisionHandler karar: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let u = n.request.url, let s = u.scheme?.lowercased() else { karar(.cancel); return }
            if s == "about" || s == "blob" || s == "data" { karar(.allow); return }
            // Uygulama ve giriş sayfaları içeride; diğer her bağlantı Safari'de açılır. https dışı adresler açılmaz.
            if s == "https", let h = u.host?.lowercased(), IZINLI_SUNUCULAR.contains(h) || n.targetFrame?.isMainFrame == false { karar(.allow); return }
            if s == "https" && n.navigationType == .linkActivated { UIApplication.shared.open(u) }
            karar(.cancel)
        }
        func webView(_ w: WKWebView, createWebViewWith a: WKWebViewConfiguration, for n: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let u = n.request.url, u.scheme?.lowercased() == "https" { if let h = u.host?.lowercased(), IZINLI_SUNUCULAR.contains(h) { w.load(n.request) } else { UIApplication.shared.open(u) } }
            return nil
        }
        func webView(_ w: WKWebView, didFinish n: WKNavigation!) { d.yukleniyor = false; d.hata = nil }
        func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { bildir(e) }
        func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { bildir(e) }
        func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }
        private func bildir(_ e: Error) { let k = (e as NSError).code; if k == NSURLErrorCancelled || k == 102 { return }; d.yukleniyor = false; d.hata = "İnternet bağlantını kontrol et. (" + e.localizedDescription + ")" }
    }
}

// Sesli soru: mikrofon düğmesine basılınca konuşma yazıya çevrilir ve sayfadaki yazma kutusuna verilir. Ses kaydedilmez, saklanmaz.
final class Dinleyici {
    private let motor = AVAudioEngine()
    private var istek: SFSpeechAudioBufferRecognitionRequest?
    private var gorev: SFSpeechRecognitionTask?
    private var acik = false
    func basla(dil: String, sonuc: @escaping (String, Bool) -> Void, hata: @escaping (String) -> Void) {
        SFSpeechRecognizer.requestAuthorization { d in DispatchQueue.main.async {
            guard d == .authorized else { hata("Konuşma tanıma izni verilmedi. Ayarlar'dan açabilirsin."); return }
            AVAudioSession.sharedInstance().requestRecordPermission { ok in DispatchQueue.main.async {
                guard ok else { hata("Mikrofon izni verilmedi. Ayarlar'dan açabilirsin."); return }
                self.calistir(dil: dil, sonuc: sonuc, hata: hata)
            } }
        } }
    }
    private func calistir(dil: String, sonuc: @escaping (String, Bool) -> Void, hata: @escaping (String) -> Void) {
        bitir(); gorev?.cancel(); gorev = nil
        guard let tanir = SFSpeechRecognizer(locale: Locale(identifier: dil)) ?? SFSpeechRecognizer(), tanir.isAvailable else { hata("Konuşma tanıma şu an kullanılamıyor."); return }
        do {
            let o = AVAudioSession.sharedInstance()
            try o.setCategory(.playAndRecord, mode: .measurement, options: [.duckOthers, .defaultToSpeaker])
            try o.setActive(true, options: .notifyOthersOnDeactivation)
            let r = SFSpeechAudioBufferRecognitionRequest(); r.shouldReportPartialResults = true
            let g = motor.inputNode, b = g.outputFormat(forBus: 0)
            guard o.isInputAvailable, b.sampleRate > 0, b.channelCount > 0 else { throw NSError(domain: "ses", code: 1) }
            g.removeTap(onBus: 0)
            g.installTap(onBus: 0, bufferSize: 1024, format: nil) { buf, _ in r.append(buf) }
            motor.prepare(); try motor.start(); istek = r; acik = true
            gorev = tanir.recognitionTask(with: r) { [weak self] s, e in DispatchQueue.main.async {
                guard let self = self else { return }
                let son = s?.isFinal ?? false
                if let s = s { sonuc(s.bestTranscription.formattedString, son) }
                if e != nil || son { let acikti = self.acik; self.bitir(); self.gorev = nil; if e != nil && s == nil && acikti { hata("Ses anlaşılamadı; yeniden dene.") } else if e != nil { sonuc(s?.bestTranscription.formattedString ?? "", true) } }
            } }
        } catch { bitir(); hata("Mikrofon açılamadı.") }
    }
    func bitir() {
        guard acik || motor.isRunning else { return }
        acik = false
        if motor.isRunning { motor.stop() }
        motor.inputNode.removeTap(onBus: 0)
        istek?.endAudio(); istek = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }
}
