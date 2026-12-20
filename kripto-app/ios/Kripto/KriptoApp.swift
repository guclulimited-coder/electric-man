// Tusneldax CryptoAI — iPhone kabuğu (20 Aralık 2026).
// Uygulama, canlı sayfayı tam ekran gösterir: fiyat verisi tarayıcı motorundan (anlık Paribu aktarıcısı ve Binance) okunduğu için
// telefondaki deneyim sayfayla birebir aynıdır. Ek olarak: Face ID / parola ile uygulama kilidi, aşağı çekip yenileme,
// internet yokken açık hata ekranı, dış bağlantıların Safari'de açılması. Gerçek alım-satım yoktur; borsa anahtarı istenmez.
import SwiftUI
import WebKit
import LocalAuthentication

private let ADRES = URL(string: "https://tusneldax-token.omerguclu17081987.chatgpt.site/cryptoal/")!
private let IZINLI_SUNUCULAR: Set<String> = ["tusneldax-token.omerguclu17081987.chatgpt.site", "www.tusneldax.com", "tusneldax.com", "auth.openai.com", "chatgpt.com", "accounts.google.com", "appleid.apple.com"]

@main struct KriptoApp: App {
    var body: some Scene { WindowGroup { Kok().preferredColorScheme(.dark) } }
}

final class Durum: ObservableObject {
    @Published var kilitli = UserDefaults.standard.bool(forKey: "kilit")
    @Published var hata: String? = nil
    @Published var yukleniyor = true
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
    @State private var ayar = false
    private let zemin = Color(red: 10 / 255, green: 17 / 255, blue: 28 / 255)
    var body: some View {
        ZStack {
            zemin.ignoresSafeArea()
            Sayfa(d: d).ignoresSafeArea(.container, edges: .bottom).opacity(d.hata == nil ? 1 : 0)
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
        .overlay(alignment: .top) {
            if !d.kilitli { Button { ayar = true } label: { Image(systemName: "lock.circle").font(.title3).padding(10) }.tint(.mint).opacity(0.7) }
        }
        .confirmationDialog("Uygulama kilidi", isPresented: $ayar, titleVisibility: .visible) {
            Button(d.kilitAcik ? "Açılışta kilidi kapat" : "Açılışta Face ID / parola iste") { d.kilitAcik.toggle() }
            Button("Şimdi kilitle") { d.kilitli = true }
            Button("Sayfayı yenile") { d.hata = nil; d.yenile?() }
            Button("Vazgeç", role: .cancel) {}
        } message: { Text("Kilit yalnız bu telefondaki ekranı korur; hesap doğrulaması değildir.") }
        .onAppear { if d.kilitli { d.ac() } }
        .onChange(of: evre) { e in if e == .background && d.kilitAcik { d.kilitli = true } else if e == .active && d.kilitli { d.ac() } }
    }
}

struct Sayfa: UIViewRepresentable {
    @ObservedObject var d: Durum
    func makeCoordinator() -> Yonetici { Yonetici(d) }
    func makeUIView(context: Context) -> WKWebView {
        let a = WKWebViewConfiguration(); a.websiteDataStore = .default(); a.allowsInlineMediaPlayback = true
        let w = WKWebView(frame: .zero, configuration: a)
        w.navigationDelegate = context.coordinator; w.uiDelegate = context.coordinator
        w.isOpaque = false; w.backgroundColor = UIColor(red: 10 / 255, green: 17 / 255, blue: 28 / 255, alpha: 1); w.scrollView.backgroundColor = w.backgroundColor
        w.allowsBackForwardNavigationGestures = true; w.scrollView.contentInsetAdjustmentBehavior = .always
        let y = UIRefreshControl(); y.tintColor = .systemMint; y.addTarget(context.coordinator, action: #selector(Yonetici.cek(_:)), for: .valueChanged); w.scrollView.refreshControl = y
        context.coordinator.w = w; d.yenile = { [weak w] in guard let w else { return }; if w.url == nil { w.load(URLRequest(url: ADRES)) } else { w.reload() } }
        w.load(URLRequest(url: ADRES, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 30))
        return w
    }
    func updateUIView(_ w: WKWebView, context: Context) {}

    final class Yonetici: NSObject, WKNavigationDelegate, WKUIDelegate {
        let d: Durum; weak var w: WKWebView?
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
