// SantiyeX iPhone bas-konuş ses katmanı.
// Motor ve oturum ana iş parçacığında, dönüştürücü/tampon yalnız tap callback'inde kullanılır.
import AVFoundation
import AudioToolbox
import WebKit
import UIKit

final class TelsizSes {
    static let shared = TelsizSes()
    private let motor = AVAudioEngine()
    private let calici = AVAudioPlayerNode()
    private let calBicim = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 8000, channels: 1, interleaved: false)!
    private var baglandi = false
    private var kayitta = false
    private var istek: UInt = 0
    private var gozculer = [NSObjectProtocol]()
    weak var web: WKWebView?
    private var hoparlor = true

    private func oturum() throws {
        let s = AVAudioSession.sharedInstance()
        try s.setCategory(.playAndRecord, mode: .voiceChat, options: [.allowBluetooth, .allowBluetoothA2DP, .defaultToSpeaker])
        try s.setActive(true)
        try? s.overrideOutputAudioPort(hoparlor && !kulaklikVar() ? .speaker : .none) // çıkış yönlendirmesi başarısız olsa da mikrofon açılır
    }
    private func kulaklikVar() -> Bool {
        AVAudioSession.sharedInstance().currentRoute.outputs.contains { [.bluetoothHFP, .bluetoothA2DP, .bluetoothLE, .headphones].contains($0.portType) }
    }
    private func kesintiDinle() {
        guard gozculer.isEmpty else { return }
        let m = NotificationCenter.default
        for ad in [AVAudioSession.interruptionNotification, AVAudioSession.routeChangeNotification,
                   Notification.Name.AVAudioEngineConfigurationChange, UIApplication.willResignActiveNotification] {
            gozculer.append(m.addObserver(forName: ad, object: ad == Notification.Name.AVAudioEngineConfigurationChange ? motor : nil, queue: .main) { [weak self] bildirim in
                guard let self = self else { return }
                if ad == AVAudioSession.routeChangeNotification,
                   let n = bildirim.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
                   let neden = AVAudioSession.RouteChangeReason(rawValue: n),
                   neden == .categoryChange || neden == .override { return }
                self.durdur()
                self.motor.stop()
                self.web?.evaluateJavaScript("window.__telsizKesildi && window.__telsizKesildi()", completionHandler: nil)
            })
        }
    }
    private func grafHazirla() throws {
        kesintiDinle()
        try oturum()
        if !baglandi {
            motor.attach(calici)
            motor.connect(calici, to: motor.mainMixerNode, format: calBicim)
            // start() hata verse bile düğüm ikinci kez attach edilmez.
            baglandi = true
        }
    }
    private func motorHazirla() throws {
        if motor.isRunning { return }
        try grafHazirla()
        try cikisDogrula()
        motor.prepare()
        try motor.start()
        calici.play()
    }
    private func cikisDogrula() throws {
        let bicim = motor.outputNode.outputFormat(forBus: 0)
        guard bicim.sampleRate.isFinite, bicim.sampleRate > 0, bicim.channelCount > 0 else {
            throw NSError(domain: "TelsizSes", code: 2)
        }
    }
    func mikrofon(ac: Bool, cevap: @escaping (Any?, String?) -> Void) {
        guard Thread.isMainThread else {
            DispatchQueue.main.async { self.mikrofon(ac: ac, cevap: cevap) }; return
        }
        if !ac { durdur(); cevap(["ok": true], nil); return }
        if kayitta && motor.isRunning { cevap(["ok": true], nil); return }
        istek &+= 1
        let benim = istek
        AVAudioSession.sharedInstance().requestRecordPermission { izin in
            DispatchQueue.main.async {
                guard benim == self.istek else { cevap(["ok": false, "hata": "Konuşma iptal edildi"], nil); return }
                guard izin else { cevap(["ok": false, "hata": "Mikrofon izni verilmedi; Ayarlar > SantiyeX > Mikrofon"], nil); return }
                do { try self.baslat(); cevap(["ok": true], nil) }
                catch {
                    // Bir kez daha dene: ses oturumu başka bir uygulamadan yeni devralınmış olabilir.
                    self.durdur(); self.motor.stop()
                    do { try self.baslat(); cevap(["ok": true], nil) }
                    catch let e as NSError { self.durdur(); cevap(["ok": false, "hata": "Mikrofon açılamadı (kod " + String(e.code) + "); telefon görüşmesi ya da başka bir ses uygulaması açıksa kapatıp yeniden bas"], nil) }
                }
            }
        }
    }
    private func baslat() throws {
        if kayitta && motor.isRunning { return }
        if kayitta { durdur() }
        try grafHazirla()
        motor.stop()
        let giris = motor.inputNode
        // Donanımın o anki biçimi esas alınır. Oturum yeni etkinleştiyse biçim bir an için boş gelebilir: bir kez yeniden etkinleştirip bakılır.
        var donanim = giris.inputFormat(forBus: 0)
        if !(donanim.sampleRate > 0 && donanim.channelCount > 0) {
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            try oturum(); motor.reset(); donanim = giris.inputFormat(forBus: 0)
        }
        guard AVAudioSession.sharedInstance().isInputAvailable else { throw NSError(domain: "TelsizSes", code: 3) }
        guard donanim.sampleRate.isFinite, donanim.sampleRate > 0, donanim.channelCount > 0,
              let hedef = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 8000, channels: 1, interleaved: true) else {
            throw NSError(domain: "TelsizSes", code: 1)
        }
        let benim = istek
        // Her kayıt kendi tamponuna ve dönüştürücüsüne sahiptir; dönüştürücü gelen sesin gerçek biçimine göre kurulur
        // (motorun bildirdiği biçim ile donanımın verdiği biçim ayrışabildiği için önceden karşılaştırma yapılmaz).
        var tampon = [UInt8]()
        var d: AVAudioConverter? = nil
        giris.installTap(onBus: 0, bufferSize: 2048, format: nil) { [weak self] buf, _ in
            guard buf.frameLength > 0, buf.format.sampleRate > 0, buf.format.channelCount > 0 else { return }
            if d == nil || d?.inputFormat != buf.format { d = AVAudioConverter(from: buf.format, to: hedef) }
            guard let d = d else { return }
            let kap = AVAudioFrameCount(Double(buf.frameLength) * 8000 / buf.format.sampleRate) + 32
            guard let cik = AVAudioPCMBuffer(pcmFormat: hedef, frameCapacity: kap) else { return }
            var verildi = false
            var hata: NSError?
            let sonuc = d.convert(to: cik, error: &hata) { _, durum in
                if verildi { durum.pointee = .noDataNow; return nil }
                verildi = true; durum.pointee = .haveData; return buf
            }
            guard hata == nil, sonuc != .error, let ornek = cik.int16ChannelData?[0] else { return }
            for i in 0..<Int(cik.frameLength) { tampon.append(TelsizSes.mulaw(ornek[i])) }
            while tampon.count >= 800 {
                let b64 = Data(tampon.prefix(800)).base64EncodedString()
                tampon.removeFirst(800)
                DispatchQueue.main.async { [weak self] in
                    guard let self = self, self.kayitta, self.istek == benim else { return }
                    self.web?.evaluateJavaScript("window.__telsizSes && window.__telsizSes('\(b64)')", completionHandler: nil)
                }
            }
        }
        kayitta = true
        do { try cikisDogrula(); motor.prepare(); try motor.start(); calici.play() }
        catch { durdur(); throw error }
    }
    func durdur() {
        guard Thread.isMainThread else { DispatchQueue.main.async { self.durdur() }; return }
        istek &+= 1 // bekleyen izin ve kuyruğa alınmış ses parçalarını iptal eder
        if kayitta { motor.inputNode.removeTap(onBus: 0); kayitta = false }
    }
    func cal(_ b64: String) {
        guard Thread.isMainThread else { DispatchQueue.main.async { self.cal(b64) }; return }
        guard let veri = Data(base64Encoded: b64), !veri.isEmpty, veri.count <= 8000 else { return }
        do { try motorHazirla() } catch { return }
        guard let buf = AVAudioPCMBuffer(pcmFormat: calBicim, frameCapacity: AVAudioFrameCount(veri.count)),
              let ch = buf.floatChannelData?[0] else { return }
        buf.frameLength = AVAudioFrameCount(veri.count)
        for (i, u) in veri.enumerated() { ch[i] = Float(TelsizSes.coz(u)) / 32768 }
        calici.scheduleBuffer(buf, completionHandler: nil)
        if !calici.isPlaying { calici.play() }
    }
    func ton(_ tur: String) {
        guard Thread.isMainThread else { DispatchQueue.main.async { self.ton(tur) }; return }
        do { try motorHazirla() } catch { return }
        let f: Double = ["bas": 880, "bitti": 520, "mesgul": 300, "acil": 1200, "anons": 660][tur] ?? 600
        let sure = tur == "acil" ? 0.9 : 0.12, n = Int(8000 * sure)
        guard let buf = AVAudioPCMBuffer(pcmFormat: calBicim, frameCapacity: AVAudioFrameCount(n)),
              let ch = buf.floatChannelData?[0] else { return }
        buf.frameLength = AVAudioFrameCount(n)
        for i in 0..<n { ch[i] = Float(sin(2 * .pi * f * Double(i) / 8000) * 0.25) }
        calici.scheduleBuffer(buf, completionHandler: nil)
        if tur == "acil" { AudioServicesPlaySystemSound(kSystemSoundID_Vibrate) }
    }
    func hoparlorAyarla(_ ac: Bool) {
        guard Thread.isMainThread else { DispatchQueue.main.async { self.hoparlorAyarla(ac) }; return }
        hoparlor = ac
        try? AVAudioSession.sharedInstance().overrideOutputAudioPort(ac && !kulaklikVar() ? .speaker : .none)
    }

    static func mulaw(_ ornek: Int16) -> UInt8 {
        var s = Int32(ornek); let isaret: Int32 = s < 0 ? 0x80 : 0
        if s < 0 { s = -s }; if s > 32635 { s = 32635 }; s += 0x84
        var us: Int32 = 7; var m: Int32 = 0x4000
        while us > 0 && (s & m) == 0 { us -= 1; m >>= 1 }
        let man = (s >> (us + 3)) & 0x0F
        return UInt8(truncatingIfNeeded: ~(isaret | (us << 4) | man) & 0xFF)
    }
    static func coz(_ u0: UInt8) -> Int16 {
        let u = Int32(~u0 & 0xFF), isaret = u & 0x80, us = (u >> 4) & 7, man = u & 0x0F
        var s = ((man << 3) + 0x84) << us; s -= 0x84
        return Int16(isaret != 0 ? -s : s)
    }
}

