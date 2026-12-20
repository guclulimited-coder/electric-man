package com.tusneldax.hizirusta;

import android.annotation.SuppressLint;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.util.Collections;
import java.util.Locale;
import java.util.Set;

/**
 * HızırUsta Android kabuğu (25 Kasım 2026): uygulama sayfaları assets/www içinde gelir ve
 * https://appassets.androidplatform.net/www/ adresinden WebViewAssetLoader ile sunulur.
 * Sayfa uygulamayla yalnız kendi adresinden gelen "EMBridge" mesajlarıyla konuşur:
 * reklam (AdMob), abonelik (Google Play), pusula algılayıcısı, dosya paylaşma, kamera ve galeri.
 */
public class MainActivity extends AppCompatActivity implements SensorEventListener {
    static final String APP_HOST = "appassets.androidplatform.net";
    static final String START = "https://" + APP_HOST + "/www/index.html";

    private WebView web;
    private AdManager ads;
    private BillingManager billing;
    private final Handler main = new Handler(Looper.getMainLooper());

    // pusula algılayıcısı: örnekler 60 ms'de bir toplu gönderilir
    private SensorManager sensors;
    private final StringBuilder magBuf = new StringBuilder();
    private int magCount;
    private boolean magOn;
    private androidx.activity.result.ActivityResultLauncher<Intent> ihaleLauncher; private EMReply ihaleBekleyen;
    private androidx.activity.result.ActivityResultLauncher<androidx.activity.result.IntentSenderRequest> taraLauncher; private EMReply taraBekleyen;
    private interface EMReply { void cevap(String err, JSONObject data); }
    private boolean cepModu; // telsiz cep modu: ekran açık kalır, kararır, ses tuşu bas-konuş olur
    private final Runnable magFlush = this::flushMag;

    // dosya seçme / fotoğraf çekme
    private ValueCallback<Uri[]> fileCb;
    private Uri cameraUri;
    ActivityResultLauncher<String[]> konumLauncher; Runnable konumBekleyen;
    ActivityResultLauncher<String[]> micLauncher; Runnable micBekleyen; TelsizSes telsiz; YerelTelsiz yerel;
    private ActivityResultLauncher<Intent> pickLauncher;
    private ActivityResultLauncher<Uri> cameraLauncher;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        { final Thread.UncaughtExceptionHandler onceki = Thread.getDefaultUncaughtExceptionHandler(); // çökme kaydı: bir sonraki açılışta sunucuya gönderilir
          Thread.setDefaultUncaughtExceptionHandler((th, ex) -> { cokmeYaz(ex, th.getName()); if (onceki != null) onceki.uncaughtException(th, ex); }); }
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        ads = new AdManager(this);
        billing = new BillingManager(this);
        sensors = (SensorManager) getSystemService(SENSOR_SERVICE);

        micLauncher = registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), r -> { Runnable k = micBekleyen; micBekleyen = null; if (k != null) k.run(); });
        konumLauncher = registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), r -> { Runnable k = konumBekleyen; konumBekleyen = null; if (k != null) k.run(); });
        // Belge tarama (Google belge tarayıcısı): taranan sayfalar önbellekteki "gelen" klasörüne kopyalanır, sayfa /gelen/ adresinden okur
        taraLauncher = registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), r -> {
            EMReply k = taraBekleyen; taraBekleyen = null; if (k == null) return;
            try {
                org.json.JSONArray L = new org.json.JSONArray();
                com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult s = r.getResultCode() == RESULT_OK ? com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult.fromActivityResultIntent(r.getData()) : null;
                if (s != null && s.getPages() != null) {
                    File dir = new File(getCacheDir(), "gelen"); dir.mkdirs();
                    File[] eski = dir.listFiles(); if (eski != null) for (File o : eski) if (o.getName().startsWith("tara-")) o.delete();
                    long z = System.currentTimeMillis(); int n = 0;
                    for (com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult.Page p : s.getPages()) {
                        File hedef = new File(dir, "tara-" + z + "-" + (n++) + ".jpg");
                        try (java.io.InputStream in = getContentResolver().openInputStream(p.getImageUri()); java.io.OutputStream out = new java.io.FileOutputStream(hedef)) {
                            if (in == null) continue; byte[] b = new byte[65536]; int c; while ((c = in.read(b)) > 0) out.write(b, 0, c); }
                        L.put("/gelen/" + Uri.encode(hedef.getName()));
                    }
                }
                k.cevap(null, new JSONObject().put("sayfalar", L));
            } catch (Exception e) { k.cevap("HATA", null); }
        });
        ihaleLauncher = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), r -> {
            EMReply k = ihaleBekleyen; ihaleBekleyen = null; if (k == null) return;
            org.json.JSONArray L = new org.json.JSONArray();
            java.util.ArrayList<String> D = r.getData() == null ? null : r.getData().getStringArrayListExtra("dosyalar");
            try { if (D != null) for (String x : D) { int i = x.indexOf('\t'); if (i < 0) continue; L.put(new JSONObject().put("ad", x.substring(0, i)).put("url", "/gelen/" + Uri.encode(x.substring(i + 1)))); }
                k.cevap(null, new JSONObject().put("dosyalar", L)); } catch (Exception e) { k.cevap("HATA", null); }
        });
        pickLauncher = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), r -> {
            ValueCallback<Uri[]> cb = fileCb; fileCb = null;
            if (cb == null) return;
            Uri[] out = null;
            Intent d = r.getData();
            if (r.getResultCode() == RESULT_OK && d != null) {
                ClipData clip = d.getClipData();
                if (clip != null) { out = new Uri[clip.getItemCount()]; for (int i = 0; i < out.length; i++) out[i] = clip.getItemAt(i).getUri(); }
                else if (d.getData() != null) out = new Uri[]{d.getData()};
            }
            cb.onReceiveValue(out);
        });
        cameraLauncher = registerForActivityResult(new ActivityResultContracts.TakePicture(), ok -> {
            ValueCallback<Uri[]> cb = fileCb; fileCb = null;
            if (cb != null) cb.onReceiveValue(ok && cameraUri != null ? new Uri[]{cameraUri} : null);
        });

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(0x14, 0x21, 0x3D));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(0xF4, 0xF5, 0xF7));
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets b = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(b.left, b.top, b.right, b.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setGeolocationEnabled(true); // konumla puantaj
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setSupportZoom(false);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/gelen/", new WebViewAssetLoader.InternalStoragePathHandler(this, new File(getCacheDir(), "gelen")))
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClientCompat() {
            @Override
            public WebResourceResponse shouldInterceptRequest(@NonNull WebView view, @NonNull WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }
            // Ekran motoru (WebView) çökerse ya da sistem bellek için kapatırsa uygulama kapanmasın: kayıt bırak, ekranı yeniden kur.
            // Kayıtlar telefonda (localStorage/IndexedDB) durduğu için kaydedilmiş iş korunur. Kısa sürede tekrar olursa döngüye girmez.
            @Override @android.annotation.TargetApi(26)
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                boolean coktu = detail != null && detail.didCrash();
                cokmeYaz(new RuntimeException(coktu ? "WebView ekran motoru çöktü" : "WebView ekran motoru bellek için sistem tarafından kapatıldı"), "webview");
                try { ((android.view.ViewGroup) view.getParent()).removeView(view); } catch (Exception ignored) {}
                try { view.destroy(); } catch (Exception ignored) {}
                long simdi = System.currentTimeMillis(), son = getSharedPreferences("hu", MODE_PRIVATE).getLong("ekranYeniden", 0);
                getSharedPreferences("hu", MODE_PRIVATE).edit().putLong("ekranYeniden", simdi).apply();
                if (simdi - son < 20_000) { finish(); return true; } // art arda çöküyorsa döngüye girme
                main.post(MainActivity.this::recreate);
                return true;
            }
            @Override
            public boolean shouldOverrideUrlLoading(@NonNull WebView view, @NonNull WebResourceRequest request) {
                Uri u = request.getUrl();
                if (APP_HOST.equals(u.getHost())) return false;
                openExternal(u);
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            // konumla puantaj: sayfa konum isteyince Android izni bir kez sorulur
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, android.webkit.GeolocationPermissions.Callback cb) {
                if (checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED) { cb.invoke(origin, true, false); return; }
                konumBekleyen = () -> cb.invoke(origin, checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED, false);
                konumLauncher.launch(new String[]{android.Manifest.permission.ACCESS_FINE_LOCATION, android.Manifest.permission.ACCESS_COARSE_LOCATION});
            }
            // belge tarama: canlı kamera yalnız uygulamanın kendi sayfasına ve Android kamera izni verilmişse açılır
            @Override
            public void onPermissionRequest(final android.webkit.PermissionRequest istek) {
                runOnUiThread(() -> {
                    boolean bizim = istek.getOrigin() != null && APP_HOST.equals(istek.getOrigin().getHost());
                    boolean izin = checkSelfPermission(android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED;
                    for (String k : istek.getResources()) if (bizim && izin && android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(k)) { istek.grant(new String[]{k}); return; }
                    istek.deny();
                });
            }
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try {
                    if (p.isCaptureEnabled()) {
                        File dir = new File(getCacheDir(), "kamera"); dir.mkdirs();
                        File f = new File(dir, "foto-" + System.currentTimeMillis() + ".jpg");
                        cameraUri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".dosyalar", f);
                        cameraLauncher.launch(cameraUri);
                    } else {
                        // ".pdf" gibi uzantıları dosya türüne çevir; bilinmeyen tür varsa (dwg, rar) her dosya gösterilir
                        java.util.ArrayList<String> turler = new java.util.ArrayList<>(); boolean hepsi = false;
                        for (String a : p.getAcceptTypes()) for (String t0 : a.split(",")) { String t = t0.trim().toLowerCase(Locale.ROOT); if (t.isEmpty()) continue;
                            if (t.startsWith(".")) { String mt = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(t.substring(1)); if (mt == null || t.equals(".dwg") || t.equals(".dxf") || t.equals(".rar")) hepsi = true; else turler.add(mt); }
                            else if (t.contains("/")) turler.add(t); }
                        Intent it = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                        if (!hepsi && !turler.isEmpty()) it.putExtra(Intent.EXTRA_MIME_TYPES, turler.toArray(new String[0]));
                        if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) it.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                        pickLauncher.launch(it);
                    }
                    return true;
                } catch (Exception e) { fileCb = null; return false; }
            }
            @Override
            public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture, android.os.Message resultMsg) { return false; }
        });
        // window.open (WhatsApp bağlantısı) WebView içinde açılmaz; sayfa tarafı location ile gider, burada dış uygulamaya yönlenir
        s.setSupportMultipleWindows(false);

        Set<String> origins = Collections.singleton("https://" + APP_HOST);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "EMBridge", origins, (view, message, sourceOrigin, isMainFrame, replyProxy) -> {
                if (!isMainFrame || message.getType() != WebMessageCompat.TYPE_STRING) return;
                handle(message.getData(), replyProxy);
            });
        }
        String shim = "(()=>{if(!window.EMBridge||window.EMNative)return;const cb={};let n=0;"
                + "EMBridge.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(_){return}const c=cb[m.id];if(!c)return;delete cb[m.id];m.error?c.rej(new Error(m.error)):c.res(m.data)};"
                + "window.EMNative=Object.freeze({platform:'android',call:o=>new Promise((res,rej)=>{const id=++n;cb[id]={res,rej};EMBridge.postMessage(JSON.stringify(Object.assign({},o,{id})))})});"
                + "window.open=(u)=>{try{EMBridge.postMessage(JSON.stringify({id:0,action:'open',url:String(u)}))}catch(_){}return null};})();";
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(web, shim, origins);
        }
        web.loadUrl(START);
        gelenDosya(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) { super.onNewIntent(intent); gelenDosya(intent); }

    /** "HızırUsta ile aç / paylaş" ile gelen DWG-DXF dosyasını sayfaya verir (sayfa hazır olana kadar tekrar dener). */
    private void gelenDosya(Intent it) {
        if (it == null) return;
        Uri u = null;
        if (Intent.ACTION_VIEW.equals(it.getAction())) u = it.getData();
        else if (Intent.ACTION_SEND.equals(it.getAction())) u = it.getParcelableExtra(Intent.EXTRA_STREAM);
        if (u == null) return;
        if ("santiyex".equals(u.getScheme()) && "davet".equals(u.getHost())) {
            final String davet = u.toString();
            main.post(new Runnable() { int deneme;
                public void run() {
                    web.evaluateJavascript("!!window.__telsizDavet", v -> {
                        if ("true".equals(v)) web.evaluateJavascript("window.__telsizDavet(" + JSONObject.quote(davet) + ")", null);
                        else if (++deneme < 120) main.postDelayed(this, 250);
                    });
                }
            });
            return;
        }
        final Uri uri = u;
        new Thread(() -> {
            try {
                String ad = "proje";
                try (android.database.Cursor c = getContentResolver().query(uri, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                    if (c != null && c.moveToFirst()) ad = c.getString(0);
                } catch (Exception ignored) { }
                // dosya önbelleğe kopyalanır (RAR/ZIP arşivleri yüzlerce MB olabilir), sayfa adresten okur
                File dir = new File(getCacheDir(), "gelen"); dir.mkdirs();
                File[] old = dir.listFiles(); if (old != null) for (File o : old) if (!o.getName().startsWith("ihale-")) o.delete(); // ihale tarayıcısının aldığı dosyalara dokunma
                String guvenli = ad.replaceAll("[^A-Za-z0-9ÇĞİÖŞÜçğıöşü ._-]", "-");
                if (guvenli.isEmpty()) guvenli = "dosya";
                File hedef = new File(dir, System.currentTimeMillis() + "-" + guvenli);
                try (java.io.InputStream in = getContentResolver().openInputStream(uri); FileOutputStream out = new FileOutputStream(hedef)) {
                    byte[] b = new byte[262144]; int n; long top = 0; while ((n = in.read(b)) > 0) { out.write(b, 0, n); top += n; if (top > 1_073_741_824L) return; }
                }
                final String js = "window.__dosyaUrl&&window.__dosyaUrl(" + JSONObject.quote(ad) + "," + JSONObject.quote("/gelen/" + Uri.encode(hedef.getName())) + ")";
                final int[] deneme = {0};
                main.post(new Runnable() { @Override public void run() {
                    web.evaluateJavascript("!!window.__dosyaUrl", v -> {
                        if ("true".equals(v)) web.evaluateJavascript(js, null);
                        else if (++deneme[0] < 40) main.postDelayed(this, 250);
                    });
                } });
            } catch (Exception ignored) { }
        }).start();
    }

    /* ---------------- köprü ---------------- */
    private void handle(String raw, JavaScriptReplyProxy proxy) {
        int id = 0;
        try {
            JSONObject m = new JSONObject(raw);
            id = m.optInt("id");
            final int rid = id;
            switch (m.optString("action")) {
                case "ad": ads.show(m.optString("kind"), (err, data) -> reply(proxy, rid, err, data)); return;
                case "kameraIzin": gpost(proxy, rid, () -> {
                    Runnable bitir = () -> reply(proxy, rid, null, jsonOf("ok", checkSelfPermission(android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED));
                    if (checkSelfPermission(android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED) bitir.run();
                    else { micBekleyen = bitir; micLauncher.launch(new String[]{android.Manifest.permission.CAMERA}); } }); return;
                case "telsizMikrofon": { final boolean ac = m.optBoolean("ac"); gpost(proxy, rid, () -> {
                    if (telsiz == null) telsiz = new TelsizSes(this, web);
                    if (!ac) { telsiz.durdur(); reply(proxy, rid, null, jsonOf("ok", true)); return; }
                    Runnable dene = () -> { boolean izin = checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED;
                        if (!izin) { reply(proxy, rid, null, telsizHata("Mikrofon izni verilmedi; Ayarlar > Uygulamalar > SantiyeX > İzinler")); return; }
                        boolean ok = telsiz.baslat(); reply(proxy, rid, null, ok ? jsonOf("ok", true) : telsizHata("Mikrofon açılamadı")); };
                    if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED) dene.run();
                    else { micBekleyen = dene; micLauncher.launch(new String[]{android.Manifest.permission.RECORD_AUDIO}); } }); return; }
                case "yerelSunucu": { final String ad = m.optString("ad", "SantiyeX"); gpost(proxy, rid, () -> { if (yerel == null) yerel = new YerelTelsiz(this, web); yerel.sunucu(ad, (ok, h, v) -> reply(proxy, rid, null, ok ? jsonOf("ok", true) : telsizHata(h))); }); return; }
                case "yerelAra": gpost(proxy, rid, () -> { if (yerel == null) yerel = new YerelTelsiz(this, web); yerel.ara((ok, h, v) -> reply(proxy, rid, null, ok ? jsonOf("liste", v) : telsizHata(h))); }); return;
                case "yerelBaglan": { final String ad = m.optString("ad"); gpost(proxy, rid, () -> { if (yerel == null) yerel = new YerelTelsiz(this, web); yerel.baglan(ad, (ok, h, v) -> reply(proxy, rid, null, ok ? jsonOf("ok", true) : telsizHata(h))); }); return; }
                case "yerelGonder": { if (yerel != null) { byte[] v; try { v = android.util.Base64.decode(m.optString("veri"), android.util.Base64.DEFAULT); } catch (Exception e) { v = new byte[0]; } yerel.gonder(m.optInt("tip"), v); } reply(proxy, rid, null, jsonOf("ok", true)); return; }
                case "yerelKapat": { if (yerel != null) yerel.kapat(); reply(proxy, rid, null, jsonOf("ok", true)); return; }
                case "telsizCal": { final String v = m.optString("veri"); gpost(proxy, rid, () -> { if (telsiz == null) telsiz = new TelsizSes(this, web); telsiz.cal(v); }); reply(proxy, rid, null, jsonOf("ok", true)); return; }
                case "telsizTon": { final String t = m.optString("tur"); gpost(proxy, rid, () -> { if (telsiz == null) telsiz = new TelsizSes(this, web); telsiz.ton(t); }); reply(proxy, rid, null, jsonOf("ok", true)); return; }
                case "telsizHoparlor": { final boolean ac = m.optBoolean("ac", true); gpost(proxy, rid, () -> { if (telsiz == null) telsiz = new TelsizSes(this, web); telsiz.hoparlorAyarla(ac); }); reply(proxy, rid, null, jsonOf("ok", true)); return; }
                case "cokme": { java.io.File f = new java.io.File(getFilesDir(), "son_cokme.json"); String v = null;
                    try { if (f.exists()) { byte[] b = new byte[(int) f.length()]; try (java.io.FileInputStream in = new java.io.FileInputStream(f)) { int n = 0; while (n < b.length) { int r = in.read(b, n, b.length - n); if (r < 0) break; n += r; } } v = new String(b, "UTF-8"); } } catch (Exception ignored) {} // sunucu aldıktan sonra "cokmeSil" ile silinir
                    reply(proxy, rid, null, v == null ? jsonOf("var", false) : new JSONObject(v).put("var", true)); return; }
                case "cepModu": { final boolean ac = m.optBoolean("ac"); main.post(() -> { cepAyarla(ac); reply(proxy, rid, null, jsonOf("ok", true)); }); return; }
                case "ihaleTarayici": { final String u = m.optString("url"), ara = m.optString("ara"); if (!u.startsWith("https://")) { reply(proxy, rid, "GECERSIZ", null); return; }
                    main.post(() -> { ihaleBekleyen = (err, data) -> reply(proxy, rid, err, data); ihaleLauncher.launch(new Intent(this, IhaleTarayici.class).putExtra("url", u).putExtra("ara", ara)); }); return; }
                case "belgeTara": { final int sinir = Math.max(1, Math.min(50, m.optInt("sinir", 30)));
                    main.post(() -> { try {
                        com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions o = new com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions.Builder()
                            .setGalleryImportAllowed(true).setPageLimit(sinir)
                            .setResultFormats(com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
                            .setScannerMode(com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions.SCANNER_MODE_FULL).build();
                        com.google.mlkit.vision.documentscanner.GmsDocumentScanning.getClient(o).getStartScanIntent(this)
                            .addOnSuccessListener(is -> { try { taraBekleyen = (err, data) -> reply(proxy, rid, err, data); taraLauncher.launch(new androidx.activity.result.IntentSenderRequest.Builder(is).build()); } catch (Exception e) { taraBekleyen = null; reply(proxy, rid, "YOK", null); } })
                            .addOnFailureListener(e -> reply(proxy, rid, "YOK", null)); // Google Play hizmetleri yok ya da telefon desteklemiyor: sayfa kendi yöntemine döner
                    } catch (Throwable e) { reply(proxy, rid, "YOK", null); } }); return; }
                case "cokmeSil": { new java.io.File(getFilesDir(), "son_cokme.json").delete(); reply(proxy, rid, null, jsonOf("ok", true)); return; }
                case "uygulama": { JSONObject o = new JSONObject(); try { android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0); o.put("surum", pi.versionName).put("kod", pi.versionCode); } catch (Exception ignored) {}
                    o.put("model", android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL).put("sistem", "Android " + android.os.Build.VERSION.RELEASE); reply(proxy, rid, null, o); return; }
                case "adtest": { boolean on = ads.toggleTestPhone(); reply(proxy, rid, null, new JSONObject().put("on", on)); return; }
                case "subscribe": billing.subscribe(this, m.optString("id"), (err, data) -> reply(proxy, rid, err, data)); return;
                case "subStatus": billing.status(m.optString("id"), (err, data) -> reply(proxy, rid, err, data)); return;
                case "subPrice": billing.price(m.optString("id"), (err, data) -> reply(proxy, rid, err, data)); return;
                case "magStart": main.post(() -> { boolean ok = startMag(); reply(proxy, rid, ok ? null : "NO_SENSOR", ok ? jsonOf("ok", true) : null); }); return;
                case "magStop": main.post(() -> { stopMag(); reply(proxy, rid, null, jsonOf("ok", true)); }); return;
                case "bildirim": { final String bid = m.optString("id"), bb = m.optString("baslik"), bm = m.optString("metin"); final long bz = m.optLong("zaman");
                    main.post(() -> { if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
                        requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, 71);
                      BildirimAlici.kur(this, bid, bb, bm, bz); reply(proxy, rid, null, jsonOf("ok", true)); }); return; }
                case "bildirimSil": BildirimAlici.sil(this, m.optString("id")); reply(proxy, rid, null, jsonOf("ok", true)); return;
                case "shareFile": shareFile(m, proxy, rid); return;
                case "print": { String ad = m.optString("name", "SantiyeX"); main.post(() -> {
                    try { android.print.PrintManager pm = (android.print.PrintManager) getSystemService(PRINT_SERVICE);
                        pm.print(ad, web.createPrintDocumentAdapter(ad), new android.print.PrintAttributes.Builder().setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4).build());
                        reply(proxy, rid, null, jsonOf("ok", true)); } catch (Exception e) { reply(proxy, rid, "PRINT_FAILED", null); } }); return; }
                case "open": { String u = m.optString("url"); if (u.startsWith("https://")) main.post(() -> openExternal(Uri.parse(u))); return; }
                default: reply(proxy, rid, "INVALID_ACTION", null);
            }
        } catch (Exception e) {
            reply(proxy, id, "INVALID_MESSAGE", null);
        }
    }

    // telsiz ve yerel ağ işlemleri: hata uygulamayı çökertmez, sayfaya ve takip kaydına bildirilir
    void gpost(JavaScriptReplyProxy proxy, int rid, Runnable r) {
        main.post(() -> { try { r.run(); } catch (Throwable t) {
            java.io.StringWriter sw = new java.io.StringWriter(); t.printStackTrace(new java.io.PrintWriter(sw));
            String y = sw.toString(); if (y.length() > 3000) y = y.substring(0, 3000);
            try { web.evaluateJavascript("window.__yerelHata&&window.__yerelHata(" + JSONObject.quote(String.valueOf(t)) + "," + JSONObject.quote(y) + ")", null); } catch (Throwable ignored) {}
            reply(proxy, rid, null, telsizHata("İşlem tamamlanamadı: " + t.getClass().getSimpleName()));
        } });
    }
    void cokmeYaz(Throwable ex, String is) {
        try {
            java.io.StringWriter sw = new java.io.StringWriter(); ex.printStackTrace(new java.io.PrintWriter(sw));
            String y = sw.toString(); if (y.length() > 6000) y = y.substring(0, 6000);
            JSONObject o = new JSONObject().put("zaman", System.currentTimeMillis()).put("mesaj", String.valueOf(ex)).put("yigin", y).put("is", is)
                .put("model", android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL).put("sistem", "Android " + android.os.Build.VERSION.RELEASE);
            try (java.io.FileOutputStream out = new java.io.FileOutputStream(new java.io.File(getFilesDir(), "son_cokme.json"))) { out.write(o.toString().getBytes("UTF-8")); }
        } catch (Throwable ignored) {}
    }
    static org.json.JSONObject telsizHata(String h) { try { return new org.json.JSONObject().put("ok", false).put("hata", h); } catch (Exception e) { return new org.json.JSONObject(); } }
    void reply(JavaScriptReplyProxy proxy, int id, String error, Object data) {
        if (id == 0) return;
        main.post(() -> {
            try {
                JSONObject r = new JSONObject().put("id", id);
                if (error != null) r.put("error", error); else r.put("data", data == null ? JSONObject.NULL : data);
                proxy.postMessage(r.toString());
            } catch (Exception ignored) { }
        });
    }

    private static JSONObject jsonOf(String k, Object v) { try { return new JSONObject().put(k, v); } catch (Exception e) { return new JSONObject(); } }

    void openExternal(Uri u) {
        String sch = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        if (!sch.equals("https") && !sch.equals("tel") && !sch.equals("mailto") && !sch.equals("whatsapp")) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
    }

    /* ---------------- PDF paylaşma: sayfa base64 gönderir, dosya önbellekte oluşur, paylaş menüsü açılır ---------------- */
    private void shareFile(JSONObject m, JavaScriptReplyProxy proxy, int rid) {
        try {
            String name = m.optString("name", "belge.pdf").replaceAll("[^A-Za-z0-9ÇĞİÖŞÜçğıöşü ._-]", "-");
            String mi = m.optString("mime");
            String mime = java.util.Arrays.asList("application/pdf", "image/jpeg", "image/png", "application/zip", "text/csv", "text/plain",
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet").contains(mi) ? mi : "image/jpeg";
            final String b64 = m.optString("base64"); final boolean goster = m.optBoolean("view");
            // boyut, belleğe açmadan önce denetlenir (base64 uzunluğu × 3/4); çözme ve diske yazma ekran iş parçacığında yapılmaz
            long tahmini = (long) b64.length() * 3 / 4;
            if (b64.isEmpty() || tahmini > 60_000_000L) { reply(proxy, rid, tahmini > 60_000_000L ? "FILE_TOO_LARGE" : "INVALID_FILE", null); return; }
            final String fName = name;
            new Thread(() -> {
                try {
                    byte[] data = Base64.decode(b64, Base64.DEFAULT);
                    if (data.length == 0) { reply(proxy, rid, "INVALID_FILE", null); return; }
                    File dir = new File(getCacheDir(), "paylas"); dir.mkdirs();
                    File[] old = dir.listFiles(); if (old != null) for (File f : old) if (System.currentTimeMillis() - f.lastModified() > 86_400_000L) f.delete();
                    File f = new File(dir, fName);
                    try (FileOutputStream o = new FileOutputStream(f)) { o.write(data); }
                    Uri u = FileProvider.getUriForFile(this, getPackageName() + ".dosyalar", f);
                    Intent send = goster ? new Intent(Intent.ACTION_VIEW).setDataAndType(u, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            : new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    main.post(() -> { try { startActivity(Intent.createChooser(send, fName)); } catch (Exception ignored) { } });
                    reply(proxy, rid, null, jsonOf("ok", true));
                } catch (OutOfMemoryError e) { reply(proxy, rid, "FILE_TOO_LARGE", null); }
                catch (Exception e) { reply(proxy, rid, "SHARE_FAILED", null); }
            }, "paylas").start();
        } catch (Exception e) { reply(proxy, rid, "SHARE_FAILED", null); }
    }

    /* ---------------- pusula algılayıcısı (metal ve akım bulucu) ---------------- */
    private void cepAyarla(boolean ac) {
        cepModu = ac;
        try {
            android.view.Window w = getWindow(); android.view.WindowManager.LayoutParams lp = w.getAttributes();
            if (ac) { w.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); lp.screenBrightness = 0.01f; }
            else { w.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); lp.screenBrightness = android.view.WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE; }
            w.setAttributes(lp);
        } catch (Throwable ignored) {}
    }

    @Override
    public boolean dispatchKeyEvent(android.view.KeyEvent e) {
        int k = e.getKeyCode();
        if (cepModu && web != null && (k == android.view.KeyEvent.KEYCODE_VOLUME_DOWN || k == android.view.KeyEvent.KEYCODE_VOLUME_UP)) {
            if (e.getAction() == android.view.KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) web.evaluateJavascript("window.__telsizTus&&window.__telsizTus(true)", null);
            else if (e.getAction() == android.view.KeyEvent.ACTION_UP) web.evaluateJavascript("window.__telsizTus&&window.__telsizTus(false)", null);
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    private boolean startMag() {
        if (magOn) return true;
        Sensor s = sensors == null ? null : sensors.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD);
        if (s == null) return false;
        magOn = sensors.registerListener(this, s, SensorManager.SENSOR_DELAY_FASTEST);
        if (magOn) main.postDelayed(magFlush, 60);
        return magOn;
    }

    private void stopMag() {
        if (!magOn) return;
        magOn = false; sensors.unregisterListener(this); main.removeCallbacks(magFlush);
        synchronized (magBuf) { magBuf.setLength(0); magCount = 0; }
    }

    @Override public void onSensorChanged(SensorEvent e) {
        if (e.sensor.getType() != Sensor.TYPE_MAGNETIC_FIELD) return;
        synchronized (magBuf) {
            if (magCount > 400) return;
            if (magBuf.length() > 0) magBuf.append(',');
            magBuf.append(String.format(Locale.ROOT, "%.2f,%.2f,%.2f", e.values[0], e.values[1], e.values[2]));
            magCount++;
        }
    }
    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) { }

    private void flushMag() {
        if (!magOn) return;
        String data;
        synchronized (magBuf) { data = magBuf.toString(); magBuf.setLength(0); magCount = 0; }
        if (!data.isEmpty() && web != null) web.evaluateJavascript("window.__magOrnek&&window.__magOrnek([" + data + "])", null);
        main.postDelayed(magFlush, 60);
    }

    @Override protected void onPause() { stopMag(); if (cepModu) cepAyarla(false); super.onPause(); }

    @Override
    public void onBackPressed() {
        if (web != null) web.evaluateJavascript("window.__geri?window.__geri():false", v -> { if (!"true".equals(v)) MainActivity.super.onBackPressed(); });
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        stopMag();
        try { if (telsiz != null) telsiz.durdur(); } catch (Exception ignored) {} // mikrofon ve yerel ağ bağlantısı açık kalmasın
        try { if (yerel != null) yerel.kapat(); } catch (Exception ignored) {}
        main.removeCallbacksAndMessages(null);
        if (web != null) web.destroy();
        billing.close();
        super.onDestroy();
    }
}
