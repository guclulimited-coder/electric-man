package com.tusneldax.hizirusta;

// SantiyeX Telsiz — yerel ağ modu (internetsiz), Android (30 Kasım 2026).
// Ana cihaz TCP dinler ve NSD (Bonjour uyumlu) ile "_sxtelsiz._tcp" duyurur; diğerleri aynı ağda bulup bağlanır.
// Ana cihaz gelen her çerçeveyi diğer herkese aktarır. Çerçeve: [tip 1 bayt][uzunluk 4 bayt][veri]. iPhone sürümüyle aynı biçim.
import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.util.Base64;
import android.webkit.WebView;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

final class YerelTelsiz {
    interface Cevap { void ver(boolean ok, String hata, Object veri); }
    private static final String TUR = "_sxtelsiz._tcp.";
    private final Context ctx;
    private final WebView web;
    private final NsdManager nsd;
    private final ExecutorService yaziIs = Executors.newSingleThreadExecutor();
    private ServerSocket sunucu;
    private final CopyOnWriteArrayList<Socket> baglantilar = new CopyOnWriteArrayList<>();
    private Socket istemci;
    private NsdManager.RegistrationListener kayitDinle;
    private NsdManager.DiscoveryListener aramaDinle;
    private final Map<String, NsdServiceInfo> bulunan = new ConcurrentHashMap<>();

    YerelTelsiz(Context ctx, WebView web) { this.ctx = ctx; this.web = web; this.nsd = (NsdManager) ctx.getSystemService(Context.NSD_SERVICE); }

    void sunucu(String ad, Cevap c) {
        kapat();
        try {
            sunucu = new ServerSocket(0);
            NsdServiceInfo bilgi = new NsdServiceInfo(); bilgi.setServiceName(ad.length() > 40 ? ad.substring(0, 40) : ad); bilgi.setServiceType(TUR); bilgi.setPort(sunucu.getLocalPort());
            kayitDinle = new NsdManager.RegistrationListener() {
                public void onServiceRegistered(NsdServiceInfo i) { c.ver(true, null, null); }
                public void onRegistrationFailed(NsdServiceInfo i, int e) { c.ver(false, "Yerel ağ duyurusu başlatılamadı (" + e + ")", null); }
                public void onServiceUnregistered(NsdServiceInfo i) {}
                public void onUnregistrationFailed(NsdServiceInfo i, int e) {}
            };
            nsd.registerService(bilgi, NsdManager.PROTOCOL_DNS_SD, kayitDinle);
            final ServerSocket ss = sunucu;
            new Thread(() -> { while (!ss.isClosed()) { try { Socket s = ss.accept(); s.setTcpNoDelay(true); baglantilar.add(s); oku(s, true); } catch (Exception e) { break; } } }).start();
        } catch (IOException e) { c.ver(false, "Yerel ağ başlatılamadı", null); }
    }
    void ara(Cevap c) {
        aramaBitir(); bulunan.clear();
        aramaDinle = new NsdManager.DiscoveryListener() {
            public void onDiscoveryStarted(String t) {}
            public void onServiceFound(NsdServiceInfo i) { bulunan.put(i.getServiceName(), i); }
            public void onServiceLost(NsdServiceInfo i) { bulunan.remove(i.getServiceName()); }
            public void onDiscoveryStopped(String t) {}
            public void onStartDiscoveryFailed(String t, int e) {}
            public void onStopDiscoveryFailed(String t, int e) {}
        };
        try { nsd.discoverServices(TUR, NsdManager.PROTOCOL_DNS_SD, aramaDinle); } catch (Exception e) { c.ver(false, "Arama başlatılamadı", null); return; }
        web.postDelayed(() -> { org.json.JSONArray L = new org.json.JSONArray(); for (String a : bulunan.keySet()) L.put(a); c.ver(true, null, L); }, 2500);
    }
    void baglan(String ad, Cevap c) {
        NsdServiceInfo i = bulunan.get(ad);
        if (i == null) { c.ver(false, "Ana cihaz bulunamadı; aynı ağda olduğunuzdan emin olun", null); return; }
        aramaBitir();
        nsd.resolveService(i, new NsdManager.ResolveListener() {
            public void onResolveFailed(NsdServiceInfo s, int e) { c.ver(false, "Ana cihaza ulaşılamadı (" + e + ")", null); }
            public void onServiceResolved(NsdServiceInfo s) { // NSD geri çağrısı arka planda gelir
                new Thread(() -> {
                    try { InetAddress a = s.getHost(); Socket so = new Socket(a, s.getPort()); so.setTcpNoDelay(true); istemci = so; c.ver(true, null, null); oku(so, false); }
                    catch (Exception e) { c.ver(false, "Bağlanılamadı", null); }
                }).start();
            }
        });
    }
    void gonder(int tip, byte[] veri) {
        yaziIs.execute(() -> {
            if (istemci != null) yaz(istemci, tip, veri);
            for (Socket s : baglantilar) yaz(s, tip, veri);
        });
    }
    void kapat() {
        aramaBitir();
        try { if (kayitDinle != null) nsd.unregisterService(kayitDinle); } catch (Exception ignored) {}
        kayitDinle = null;
        try { if (sunucu != null) sunucu.close(); } catch (IOException ignored) {}
        sunucu = null;
        for (Socket s : baglantilar) try { s.close(); } catch (IOException ignored) {}
        baglantilar.clear();
        try { if (istemci != null) istemci.close(); } catch (IOException ignored) {}
        istemci = null;
    }
    private void aramaBitir() { try { if (aramaDinle != null) nsd.stopServiceDiscovery(aramaDinle); } catch (Exception ignored) {} aramaDinle = null; }

    private synchronized void yaz(Socket s, int tip, byte[] veri) {
        try { DataOutputStream o = new DataOutputStream(s.getOutputStream()); o.writeByte(tip); o.writeInt(veri.length); o.write(veri); o.flush(); }
        catch (IOException e) { baglantilar.remove(s); }
    }
    private void oku(Socket s, boolean anaCihaz) {
        new Thread(() -> {
            try {
                DataInputStream in = new DataInputStream(s.getInputStream());
                while (true) {
                    int tip = in.readUnsignedByte(), n = in.readInt();
                    if (n < 0 || n > 1_000_000) break;
                    byte[] v = new byte[n]; in.readFully(v);
                    if (anaCihaz) yaziIs.execute(() -> { for (Socket b : baglantilar) if (b != s) yaz(b, tip, v); });
                    jsye(tip, v);
                }
            } catch (Exception ignored) {}
            baglantilar.remove(s);
            if (!anaCihaz) web.post(() -> web.evaluateJavascript("window.__yerelKoptu&&window.__yerelKoptu()", null));
        }).start();
    }
    private void jsye(int tip, byte[] v) {
        final String b64 = Base64.encodeToString(v, Base64.NO_WRAP);
        web.post(() -> web.evaluateJavascript("window.__yerelGelen&&window.__yerelGelen(" + tip + ",'" + b64 + "')", null));
    }
}
