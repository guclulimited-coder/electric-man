// SantiyeX Telsiz — iPhone ses katmanı (30 Kasım 2026).
// Mikrofon: AVAudioEngine → 8 kHz tek kanal → μ-law → 100 ms parçalar (800 bayt) web sayfasına (window.__telsizSes).
// Hoparlör: gelen μ-law parçalar 8 kHz olarak AVAudioPlayerNode'da sırayla çalınır.
// Ses oturumu bas-konuş içindir: Bluetooth kulaklık (HFP/A2DP) desteklenir; varsayılan çıkış hoparlör.
import AVFoundation
import AudioToolbox
import WebKit

final class TelsizSes {
    static let shared = TelsizSes()
    private let motor = AVAudioEngine()
    private let calici = AVAudioPlayerNode()
    private let calBicim = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 8000, channels: 1, interleaved: false)!
    private var donustur: AVAudioConverter?
    private var tampon = [UInt8]()
    private var kayitta = false
    private var hazir = false
    weak var web: WKWebView?
    var hoparlor = true

    private func oturum() throws {
        let s = AVAudioSession.sharedInstance()
        try s.setCategory(.playAndRecord, mode: .voiceChat, options: [.allowBluetooth, .allowBluetoothA2DP, .defaultToSpeaker])
        try s.setActive(true)
        try s.overrideOutputAudioPort(hoparlor && !kulaklikVar() ? .speaker : .none)
    }
    private func kulaklikVar() -> Bool {
        AVAudioSession.sharedInstance().currentRoute.outputs.contains { [.bluetoothHFP, .bluetoothA2DP, .bluetoothLE, .headphones].contains($0.portType) }
    }
    private var dinleniyor = false
    // Arama, başka uygulamanın sesi ya da kulaklık değişimi motoru durdurur: dinleyici sökülür, sonraki kullanımda motor yeniden başlar (20 Aralık 2026).
    private func kesintiDinle() {
        if dinleniyor { return }
        dinleniyor = true
        let m = NotificationCenter.default
        let sifirla: (Notification) -> Void = { [weak self] _ in DispatchQueue.main.async { self?.durdur() } }
        m.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: nil, using: sifirla)
        m.addObserver(forName: .AVAudioEngineConfigurationChange, object: motor, queue: nil, using: sifirla)
    }
    private func motorHazirla() throws {
        kesintiDinle()
        if hazir {
            if motor.isRunning { return }
            try oturum(); motor.prepare(); try motor.start(); calici.play(); return
        }
        try oturum()
        motor.attach(calici)
        motor.connect(calici, to: motor.mainMixerNode, format: calBicim)
        motor.prepare()
        try motor.start()
        calici.play()
        hazir = true
    }

    func mikrofon(ac: Bool, cevap: @escaping (Any?, String?) -> Void) {
        if !ac { durdur(); cevap(["ok": true], nil); return }
        AVAudioSession.sharedInstance().requestRecordPermission { izin in
            DispatchQueue.main.async {
                guard izin else { cevap(["ok": false, "hata": "Mikrofon izni verilmedi; Ayarlar > SantiyeX > Mikrofon"], nil); return }
                do { try self.baslat(); cevap(["ok": true], nil) } catch { cevap(["ok": false, "hata": "Mikrofon açılamadı"], nil) }
            }
        }
    }
    private func baslat() throws {
        try motorHazirla()
        if kayitta { return }
        // Motor yalnız çalıcıyla başlamışsa çalışırken takılan mikrofon dinleyicisi ses vermeyebilir: önce durdur, dinleyiciyi tak, yeniden başlat.
        motor.stop()
        let giris = motor.inputNode, gBicim = giris.outputFormat(forBus: 0)
        guard gBicim.sampleRate > 0, gBicim.channelCount > 0,
              let hedef = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 8000, channels: 1, interleaved: true) else {
            motor.prepare(); try? motor.start(); calici.play()
            throw NSError(domain: "TelsizSes", code: 1)
        }
        donustur = AVAudioConverter(from: gBicim, to: hedef)
        tampon.removeAll()
        giris.installTap(onBus: 0, bufferSize: 2048, format: gBicim) { [weak self] buf, _ in self?.isle(buf, hedef) }
        kayitta = true
        do { motor.prepare(); try motor.start(); calici.play() }
        catch { giris.removeTap(onBus: 0); kayitta = false; throw error }
    }
    private func isle(_ buf: AVAudioPCMBuffer, _ hedef: AVAudioFormat) {
        guard let d = donustur else { return }
        let kap = AVAudioFrameCount(Double(buf.frameLength) * 8000 / buf.format.sampleRate) + 32
        guard let cik = AVAudioPCMBuffer(pcmFormat: hedef, frameCapacity: kap) else { return }
        var verildi = false
        _ = d.convert(to: cik, error: nil) { _, durum in
            if verildi { durum.pointee = .noDataNow; return nil }
            verildi = true; durum.pointee = .haveData; return buf
        }
        guard let ornek = cik.int16ChannelData?[0] else { return }
        for i in 0..<Int(cik.frameLength) { tampon.append(TelsizSes.mulaw(ornek[i])) }
        while tampon.count >= 800 {
            let parca = Data(tampon.prefix(800)); tampon.removeFirst(800)
            let b64 = parca.base64EncodedString()
            DispatchQueue.main.async { [weak self] in self?.web?.evaluateJavaScript("window.__telsizSes && window.__telsizSes('\(b64)')", completionHandler: nil) }
        }
    }
    func durdur() {
        if kayitta { motor.inputNode.removeTap(onBus: 0); kayitta = false }
        tampon.removeAll()
    }
    func cal(_ b64: String) {
        guard let veri = Data(base64Encoded: b64) else { return }
        do { try motorHazirla() } catch { return }
        guard let buf = AVAudioPCMBuffer(pcmFormat: calBicim, frameCapacity: AVAudioFrameCount(veri.count)) else { return }
        buf.frameLength = AVAudioFrameCount(veri.count)
        let ch = buf.floatChannelData![0]
        for (i, u) in veri.enumerated() { ch[i] = Float(TelsizSes.coz(u)) / 32768 }
        calici.scheduleBuffer(buf, completionHandler: nil)
        if !calici.isPlaying { calici.play() }
    }
    func ton(_ tur: String) {
        do { try motorHazirla() } catch { return }
        let f: Double = ["bas": 880, "bitti": 520, "mesgul": 300, "acil": 1200, "anons": 660][tur] ?? 600
        let sure = tur == "acil" ? 0.9 : 0.12, n = Int(8000 * sure)
        guard let buf = AVAudioPCMBuffer(pcmFormat: calBicim, frameCapacity: AVAudioFrameCount(n)) else { return }
        buf.frameLength = AVAudioFrameCount(n)
        for i in 0..<n { buf.floatChannelData![0][i] = Float(sin(2 * .pi * f * Double(i) / 8000) * 0.25) }
        calici.scheduleBuffer(buf, completionHandler: nil)
        if tur == "acil" { AudioServicesPlaySystemSound(kSystemSoundID_Vibrate) }
    }
    func hoparlorAyarla(_ ac: Bool) {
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
