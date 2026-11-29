import SwiftUI
import AppTrackingTransparency

@main struct HizirUstaApp: App {
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            AppView()
                .ignoresSafeArea(.container, edges: .bottom)
                .background(Color(red: 1.0, green: 0.957, blue: 0.886).ignoresSafeArea())
                // soğuk açılışta onChange ilk "active" durumunu kaçırabilir: izin isteği görünür olduktan sonra da denenir
                .onAppear {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) {
                        if ATTrackingManager.trackingAuthorizationStatus == .notDetermined { ATTrackingManager.requestTrackingAuthorization { _ in } }
                    }
                }
                .onOpenURL { url in
                    // uygulama kapalıyken açılırsa sayfa hazır olana kadar Coordinator bekler
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { NotificationCenter.default.post(name: .gelenDosya, object: url) }
                }
        }
        // Apple 2.1: izleme izni uygulama açılınca bir kez sorulur
        .onChange(of: phase) { p in
            guard p == .active, ATTrackingManager.trackingAuthorizationStatus == .notDetermined else { return }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { ATTrackingManager.requestTrackingAuthorization { _ in } }
        }
    }
}
