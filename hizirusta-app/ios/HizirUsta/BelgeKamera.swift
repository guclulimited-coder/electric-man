import UIKit
import AVFoundation
import Vision
import CoreImage
import AudioToolbox

/// Elle çekimli belge kamerası (6 Aralık 2026). Kâğıt canlı görüntüde yeşil çerçeveyle gösterilir, ama yalnız düğmeye basınca çekilir.
/// Çekilen fotoğrafta kâğıt yeniden bulunur, yamukluğu düzeltilir ve geçici "gelen" klasörüne JPEG yazılır; sayfa huapp://app/gelen/… adresinden okur.
/// Art arda çekilir; "Tamam" ile sayfaların adresleri döner, ✕ ile vazgeçilir.
final class BelgeKamera: UIViewController, AVCaptureVideoDataOutputSampleBufferDelegate, AVCapturePhotoCaptureDelegate {
    private static var acik = false
    static func baslat(_ root: UIViewController?, _ body: [String: Any], _ reply: @escaping (Any?, String?) -> Void) {
        guard let root = root, !acik else { reply(nil, "YOK"); return }
        let ac = {
            DispatchQueue.main.async {
                guard AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back) != nil else { reply(nil, "YOK"); return }
                let v = BelgeKamera(); v.cevap = reply
                v.tamamYazi = body["tamam"] as? String ?? "Tamam"; v.ipucuYazi = body["ipucu"] as? String ?? ""
                v.modalPresentationStyle = .fullScreen; acik = true
                (root.presentedViewController ?? root).present(v, animated: true)
            }
        }
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: ac()
        case .notDetermined: AVCaptureDevice.requestAccess(for: .video) { ok in if ok { ac() } else { DispatchQueue.main.async { reply(nil, "IZIN") } } }
        default: reply(nil, "IZIN")
        }
    }

    private var cevap: ((Any?, String?) -> Void)?
    private var tamamYazi = "Tamam", ipucuYazi = ""
    private let oturum = AVCaptureSession(), fotoCikis = AVCapturePhotoOutput(), videoCikis = AVCaptureVideoDataOutput()
    private let kuyruk = DispatchQueue(label: "sx.belgekamera"), bulKuyruk = DispatchQueue(label: "sx.belgekamera.bul")
    private var onizleme: AVCaptureVideoPreviewLayer!
    private let cerceve = CAShapeLayer()
    private var cihaz: AVCaptureDevice?
    private var sonBakis = Date.distantPast, bakiyor = false, cekiyor = false
    private var sayfalar: [String] = []
    private var cekilen = 0, bekleyen = 0, sira = 0
    private var bitince: (() -> Void)?
    private let islemKuyruk = DispatchQueue(label: "sx.belgekamera.islem")
    private let damga = Int(Date().timeIntervalSince1970 * 1000)
    private let ci = CIContext()
    private let kapatD = UIButton(type: .system), isikD = UIButton(type: .system), cekD = UIButton(type: .custom), tamamD = UIButton(type: .system)
    private let sonGoruntu = UIImageView(), sayac = UILabel(), ipucu = UILabel(), flas = UIView()

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .portrait }
    override var prefersStatusBarHidden: Bool { true }

    override func viewDidLoad() {
        super.viewDidLoad(); view.backgroundColor = .black
        // eski tarama dosyaları silinir (yalnız bu ekranın ve hazır tarayıcının yazdıkları)
        let fm = FileManager.default, dir = BundleSchemeHandler.gelenDizin
        try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
        for eski in (try? fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? [] where eski.lastPathComponent.hasPrefix("tara-") { try? fm.removeItem(at: eski) }

        onizleme = AVCaptureVideoPreviewLayer(session: oturum); onizleme.videoGravity = .resizeAspect
        view.layer.addSublayer(onizleme)
        cerceve.fillColor = UIColor(red: 0.12, green: 0.82, blue: 0.55, alpha: 0.22).cgColor
        cerceve.strokeColor = UIColor(red: 0.12, green: 0.82, blue: 0.55, alpha: 1).cgColor
        cerceve.lineWidth = 3; cerceve.lineJoin = .round
        view.layer.addSublayer(cerceve)
        flas.backgroundColor = .white; flas.alpha = 0; flas.isUserInteractionEnabled = false; view.addSubview(flas)

        func yuvarlak(_ b: UIButton, _ yazi: String) { b.setTitle(yazi, for: .normal); b.titleLabel?.font = .systemFont(ofSize: 20, weight: .semibold); b.tintColor = .white; b.backgroundColor = UIColor(white: 1, alpha: 0.16); b.layer.cornerRadius = 22; view.addSubview(b) }
        yuvarlak(kapatD, "✕"); yuvarlak(isikD, "⚡")
        kapatD.addTarget(self, action: #selector(vazgec), for: .touchUpInside); isikD.addTarget(self, action: #selector(isik), for: .touchUpInside)
        cekD.backgroundColor = .white; cekD.layer.cornerRadius = 37; cekD.layer.borderWidth = 4
        cekD.layer.borderColor = UIColor(red: 0.12, green: 0.82, blue: 0.55, alpha: 1).cgColor
        cekD.addTarget(self, action: #selector(cek), for: .touchUpInside); view.addSubview(cekD)
        tamamD.setTitle(tamamYazi, for: .normal); tamamD.titleLabel?.font = .systemFont(ofSize: 16, weight: .bold)
        tamamD.setTitleColor(UIColor(red: 0, green: 0.2, blue: 0.12, alpha: 1), for: .normal)
        tamamD.backgroundColor = UIColor(red: 0.12, green: 0.82, blue: 0.55, alpha: 1); tamamD.layer.cornerRadius = 10
        tamamD.contentEdgeInsets = UIEdgeInsets(top: 12, left: 18, bottom: 12, right: 18); tamamD.isHidden = true
        tamamD.addTarget(self, action: #selector(tamam), for: .touchUpInside); view.addSubview(tamamD)
        sonGoruntu.contentMode = .scaleAspectFill; sonGoruntu.clipsToBounds = true; sonGoruntu.layer.cornerRadius = 6
        sonGoruntu.layer.borderWidth = 1; sonGoruntu.layer.borderColor = UIColor.gray.cgColor; sonGoruntu.isHidden = true; view.addSubview(sonGoruntu)
        sayac.font = .systemFont(ofSize: 12, weight: .bold); sayac.textColor = .white; sayac.textAlignment = .center
        sayac.backgroundColor = UIColor(red: 0.9, green: 0.28, blue: 0.3, alpha: 1); sayac.layer.cornerRadius = 11; sayac.clipsToBounds = true; sayac.isHidden = true; view.addSubview(sayac)
        ipucu.text = ipucuYazi; ipucu.font = .systemFont(ofSize: 13, weight: .semibold); ipucu.textColor = .white; ipucu.textAlignment = .center
        ipucu.shadowColor = .black; ipucu.shadowOffset = CGSize(width: 0, height: 1); view.addSubview(ipucu)
        kuyruk.async { [weak self] in self?.kur() }
    }

    private func kur() {
        guard let c = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back), let giris = try? AVCaptureDeviceInput(device: c) else { DispatchQueue.main.async { self.bitir(nil, "YOK") }; return }
        cihaz = c
        oturum.beginConfiguration(); oturum.sessionPreset = .photo
        if oturum.canAddInput(giris) { oturum.addInput(giris) }
        if oturum.canAddOutput(fotoCikis) { oturum.addOutput(fotoCikis) }
        fotoCikis.maxPhotoQualityPrioritization = .quality
        if #available(iOS 16.0, *), let enBuyuk = c.activeFormat.supportedMaxPhotoDimensions.filter({ $0.width <= 4300 }).max(by: { $0.width * $0.height < $1.width * $1.height }) { fotoCikis.maxPhotoDimensions = enBuyuk }
        videoCikis.alwaysDiscardsLateVideoFrames = true; videoCikis.setSampleBufferDelegate(self, queue: bulKuyruk)
        if oturum.canAddOutput(videoCikis) { oturum.addOutput(videoCikis) }
        oturum.commitConfiguration()
        if (try? c.lockForConfiguration()) != nil {
            if c.isFocusModeSupported(.continuousAutoFocus) { c.focusMode = .continuousAutoFocus }
            if c.isAutoFocusRangeRestrictionSupported { c.autoFocusRangeRestriction = .near } // belge yakındadır; yakın odak daha hızlı ve net
            if c.isExposureModeSupported(.continuousAutoExposure) { c.exposureMode = .continuousAutoExposure }
            c.unlockForConfiguration()
        }
        oturum.startRunning()
        DispatchQueue.main.async { self.isikD.isHidden = !c.hasTorch }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        let b = view.bounds, g = view.safeAreaInsets, altY = b.height - g.bottom - 110
        onizleme.frame = CGRect(x: 0, y: g.top + 60, width: b.width, height: max(100, altY - g.top - 60))
        cerceve.frame = view.bounds; flas.frame = onizleme.frame
        kapatD.frame = CGRect(x: 12, y: g.top + 8, width: 44, height: 44)
        isikD.frame = CGRect(x: b.width - 56, y: g.top + 8, width: 44, height: 44)
        cekD.frame = CGRect(x: b.width / 2 - 37, y: altY + 14, width: 74, height: 74)
        sonGoruntu.frame = CGRect(x: 18, y: altY + 17, width: 52, height: 68)
        sayac.frame = CGRect(x: 18 + 52 - 14, y: altY + 9, width: 22, height: 22)
        let t = tamamD.sizeThatFits(CGSize(width: 200, height: 60))
        tamamD.frame = CGRect(x: b.width - 18 - t.width, y: altY + 51 - t.height / 2, width: t.width, height: t.height)
        ipucu.frame = CGRect(x: 8, y: altY - 26, width: b.width - 16, height: 20)
    }

    // canlı görüntüde kâğıt arama (saniyede en çok üç kez); yalnız çerçeveyi çizer, çekmez
    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        guard !bakiyor, !cekiyor, Date().timeIntervalSince(sonBakis) > 0.3, let pb = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        bakiyor = true; sonBakis = Date()
        let istek = BelgeKamera.dortgenIstegi { [weak self] g in
            DispatchQueue.main.async {
                guard let s = self else { return }
                s.bakiyor = false
                guard let g = g else { s.cerceve.path = nil; return }
                // Vision: sol alt köşe başlangıçlı; kamera noktası: sol üst başlangıçlı. Önizleme katmanı dönmeyi ve sığdırmayı kendisi hesaplar.
                let n = [g.topLeft, g.topRight, g.bottomRight, g.bottomLeft].map { s.view.layer.convert(s.onizleme.layerPointConverted(fromCaptureDevicePoint: CGPoint(x: $0.x, y: 1 - $0.y)), from: s.onizleme) }
                let yol = UIBezierPath(); yol.move(to: n[0]); n.dropFirst().forEach { yol.addLine(to: $0) }; yol.close()
                s.cerceve.path = yol.cgPath
            }
        }
        do { try VNImageRequestHandler(cvPixelBuffer: pb, orientation: .up, options: [:]).perform([istek]) } catch { DispatchQueue.main.async { self.bakiyor = false } }
    }

    private static func dortgenIstegi(_ bitti: @escaping (VNRectangleObservation?) -> Void) -> VNDetectRectanglesRequest {
        let r = VNDetectRectanglesRequest { istek, _ in bitti((istek.results as? [VNRectangleObservation])?.first) }
        r.minimumAspectRatio = 0.3; r.maximumAspectRatio = 1; r.minimumSize = 0.25; r.quadratureTolerance = 30; r.minimumConfidence = 0.6; r.maximumObservations = 1
        return r
    }

    @objc private func isik() {
        guard let c = cihaz, c.hasTorch, (try? c.lockForConfiguration()) != nil else { return }
        c.torchMode = c.torchMode == .on ? .off : .on
        isikD.backgroundColor = c.torchMode == .on ? UIColor(red: 0.12, green: 0.82, blue: 0.55, alpha: 1) : UIColor(white: 1, alpha: 0.16)
        c.unlockForConfiguration()
    }

    @objc private func cek() {
        guard !cekiyor, oturum.isRunning else { return }
        cekiyor = true; cekD.alpha = 0.5
        flas.alpha = 0.9; UIView.animate(withDuration: 0.3) { self.flas.alpha = 0 }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        AudioServicesPlaySystemSound(1108) // deklanşör sesi
        // çekildiği hemen görülsün: sayaç anında artar, sayfa küçülerek köşeye uçar; işleme arkada sürer
        cekilen += 1; sayac.text = String(cekilen); sayac.isHidden = false; tamamD.isHidden = false; sonGoruntu.isHidden = false
        if let anlik = view.snapshotView(afterScreenUpdates: false) {
            anlik.frame = view.bounds; anlik.layer.mask = { let m = CALayer(); m.frame = onizleme.frame; m.backgroundColor = UIColor.black.cgColor; return m }()
            view.insertSubview(anlik, belowSubview: cekD)
            UIView.animate(withDuration: 0.45, delay: 0.05, options: .curveEaseIn, animations: {
                let h = self.sonGoruntu.frame, k = h.width / max(1, self.onizleme.frame.width)
                anlik.transform = CGAffineTransform(translationX: h.midX - self.onizleme.frame.midX, y: h.midY - self.onizleme.frame.midY).scaledBy(x: k, y: k); anlik.alpha = 0.3
            }, completion: { _ in anlik.removeFromSuperview() })
        }
        let ayar = AVCapturePhotoSettings(); ayar.photoQualityPrioritization = .quality
        if #available(iOS 16.0, *) { ayar.maxPhotoDimensions = fotoCikis.maxPhotoDimensions }
        kuyruk.async { self.fotoCikis.capturePhoto(with: ayar, delegate: self) }
    }

    func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        let veri = photo.fileDataRepresentation()
        DispatchQueue.main.async { self.cekiyor = false; self.cekD.alpha = 1; self.bekleyen += 1 } // fotoğraf alındı: sıradaki sayfa hemen çekilebilir
        islemKuyruk.async {
            var kucuk: UIImage? = nil, ad: String? = nil
            if let veri = veri, let ham = CIImage(data: veri, options: [.applyOrientationProperty: true]) {
                var sonuc = ham
                // fotoğrafın kendisinde kâğıt yeniden aranır (canlı görüntüdeki çerçeve kaba kalır)
                let bekle = DispatchSemaphore(value: 0); var g: VNRectangleObservation? = nil
                let istek = BelgeKamera.dortgenIstegi { g = $0; bekle.signal() }
                if (try? VNImageRequestHandler(ciImage: ham, options: [:]).perform([istek])) != nil { _ = bekle.wait(timeout: .now() + 4) }
                if let g = g {
                    let e = ham.extent, nk = { (p: CGPoint) in CIVector(x: e.minX + p.x * e.width, y: e.minY + p.y * e.height) }
                    sonuc = ham.applyingFilter("CIPerspectiveCorrection", parameters: ["inputTopLeft": nk(g.topLeft), "inputTopRight": nk(g.topRight), "inputBottomLeft": nk(g.bottomLeft), "inputBottomRight": nk(g.bottomRight)])
                }
                let e = sonuc.extent, k = min(1, 3200 / max(e.width, e.height, 1))
                if k < 1 { sonuc = sonuc.applyingFilter("CILanczosScaleTransform", parameters: ["inputScale": k, "inputAspectRatio": 1.0]) }
                sonuc = sonuc.applyingFilter("CISharpenLuminance", parameters: ["inputSharpness": 0.5]) // yazı kenarları keskinleşir
                if let cg = self.ci.createCGImage(sonuc, from: sonuc.extent) {
                    let im = UIImage(cgImage: cg)
                    if let d = im.jpegData(compressionQuality: 0.93) {
                        self.sira += 1
                        let a = "tara-\(self.damga)-\(self.sira).jpg"
                        if (try? d.write(to: BundleSchemeHandler.gelenDizin.appendingPathComponent(a))) != nil { ad = a; kucuk = BelgeTara.kucult(im, 240) }
                    }
                }
            }
            DispatchQueue.main.async {
                self.bekleyen -= 1
                if let ad = ad { self.sayfalar.append("/gelen/" + ad); self.sonGoruntu.image = kucuk }
                else { self.cekilen = max(0, self.cekilen - 1) } // sayfa hazırlanamadı: sayaç gerçeği göstersin
                self.sayac.text = String(self.cekilen); self.sayac.isHidden = self.cekilen == 0; self.sonGoruntu.isHidden = self.cekilen == 0; self.tamamD.isHidden = self.cekilen == 0
                if self.bekleyen == 0, let k = self.bitince { self.bitince = nil; k() }
            }
        }
    }

    // işlenmesi süren sayfa varsa bitmesi beklenir; çekilenler kaybolmasın diye ✕ de çekilen sayfaları geri verir
    @objc private func tamam() { cekD.isEnabled = false; tamamD.isEnabled = false; if bekleyen > 0 || cekiyor { tamamD.alpha = 0.5; bitince = { [weak self] in guard let s = self else { return }; s.bitir(["sayfalar": s.sayfalar], nil) } } else { bitir(["sayfalar": sayfalar], nil) } }
    @objc private func vazgec() { tamam() }
    private func bitir(_ veri: Any?, _ hata: String?) {
        guard let k = cevap else { return }
        cevap = nil
        if let c = cihaz, c.hasTorch, c.torchMode == .on, (try? c.lockForConfiguration()) != nil { c.torchMode = .off; c.unlockForConfiguration() }
        kuyruk.async { self.oturum.stopRunning() }
        dismiss(animated: true) { BelgeKamera.acik = false; k(veri, hata) }
    }
}
