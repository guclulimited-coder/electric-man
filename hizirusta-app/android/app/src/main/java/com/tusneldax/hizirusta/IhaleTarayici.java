package com.tusneldax.hizirusta;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.view.Gravity;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;

/**
 * İhale dosyası için uygulama içi tarayıcı (4 Aralık 2026).
 * Kullanıcı EKAP gibi bir siteye BURADA kendi girer; şifre ve oturum yalnız bu telefonda, bu tarayıcının çerezlerinde kalır,
 * uygulamanın sunucusuna gitmez. Kullanıcının burada indirdiği dosyalar yakalanıp ihale çalışmasına aktarılır.
 * İstenirse ihale adı EKAP arama kutusuna kendiliğinden yazılıp aranır (5 Aralık 2026); bunun dışında uygulama sayfaya tıklamaz:
 * ihaleyi kullanıcı seçer, güvenlik sorusunu kullanıcı yanıtlar, dosyayı kullanıcı indirir.
 */
public class IhaleTarayici extends Activity {
    private static final long EN_COK = 400L * 1024 * 1024; // bir oturumda en çok 400 MB
    private WebView web;
    private TextView durum;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayList<String> dosyalar = new ArrayList<>(); // "ad\tönbellekteki dosya adı"
    private File dir;
    private long toplam;
    private String ara; private boolean arandi;
    private FileOutputStream blobCikti; private File blobDosya; private String blobAd;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        dir = new File(getCacheDir(), "gelen"); dir.mkdirs();
        File[] eski = dir.listFiles(); if (eski != null) for (File f : eski) if (f.getName().startsWith("ihale-") && System.currentTimeMillis() - f.lastModified() > 86400000L) f.delete();
        String url = getIntent().getStringExtra("url");
        if (url == null || !url.startsWith("https://")) { finish(); return; }
        ara = getIntent().getStringExtra("ara"); if (ara != null) { ara = ara.trim(); if (ara.isEmpty() || ara.length() > 120) ara = null; }

        LinearLayout kok = new LinearLayout(this); kok.setOrientation(LinearLayout.VERTICAL); kok.setBackgroundColor(Color.WHITE); kok.setFitsSystemWindows(true);
        LinearLayout ust = new LinearLayout(this); ust.setOrientation(LinearLayout.HORIZONTAL); ust.setGravity(Gravity.CENTER_VERTICAL); ust.setPadding(24, 16, 24, 16); ust.setBackgroundColor(Color.rgb(30, 41, 59));
        durum = new TextView(this); durum.setTextColor(Color.WHITE); durum.setTextSize(13); durum.setText(ara != null ? "“" + ara + "” aranıyor. İhaleni seç, indir düğmesine bas, güvenlik sorusunu yanıtla; dosya SantiyeX'e aktarılır." : "İhale dosyasını indir; indirdiğin dosyalar SantiyeX'e aktarılır.");
        ust.addView(durum, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        Button bitti = new Button(this); bitti.setText("Bitti"); bitti.setAllCaps(false); bitti.setOnClickListener(v -> bitir());
        ust.addView(bitti);
        kok.addView(ust, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setSupportMultipleWindows(false); s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setBuiltInZoomControls(true); s.setDisplayZoomControls(false); s.setLoadWithOverviewMode(true); s.setUseWideViewPort(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.addJavascriptInterface(new Kopru(), "SxIhale");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String sema = r.getUrl().getScheme();
                return !("https".equals(sema) || "blob".equals(sema) || "about".equals(sema)); // yalnız güvenli bağlantılar
            }
            @Override public void onPageFinished(WebView v, String u) { aramaYaz(u); }
        });
        web.setDownloadListener((u, ua, cd, mime, uzunluk) -> {
            String ad = URLUtil.guessFileName(u, cd, mime);
            if (u.startsWith("blob:")) blobIndir(u, ad); else if (u.startsWith("https://")) baglantiIndir(u, ua, ad);
            else yaz("Bu dosya türü indirilemiyor");
        });
        kok.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(kok);
        web.loadUrl(url);
    }

    /** EKAP arama sayfası açılınca ihale adını arama kutusuna bir kez yazar ve aratır. Kutu bulunamazsa hiçbir şey yapmaz; kullanıcı elle yazar. */
    private void aramaYaz(String u) {
        if (ara == null || arandi || web == null || u == null) return;
        Uri a = Uri.parse(u); if (!"ekapv2.kik.gov.tr".equals(a.getHost()) || a.getPath() == null || !a.getPath().startsWith("/ekap/search")) return;
        arandi = true;
        String js = "(function(){var m=" + org.json.JSONObject.quote(ara) + ",n=0,z=setInterval(function(){n++;"
                + "var k=[].slice.call(document.querySelectorAll('input')).filter(function(i){return i.offsetParent&&/^ara$/i.test((i.placeholder||'').trim());})[0];"
                + "if(!k){if(n>40)clearInterval(z);return;}clearInterval(z);"
                + "Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(k,m);"
                + "k.dispatchEvent(new Event('input',{bubbles:true}));k.dispatchEvent(new Event('change',{bubbles:true}));"
                + "['keydown','keypress','keyup'].forEach(function(t){k.dispatchEvent(new KeyboardEvent(t,{key:'Enter',code:'Enter',keyCode:13,which:13,bubbles:true}));});"
                + "},500);})()";
        web.evaluateJavascript(js, null);
    }

    private void yaz(String m) { main.post(() -> durum.setText(m)); }
    private static String guvenli(String ad) { String g = ad == null ? "" : ad.replaceAll("[^A-Za-z0-9ÇĞİÖŞÜçğıöşü ._-]", "-"); return g.isEmpty() ? "dosya" : g; }
    private File yeniDosya(String ad) { return new File(dir, "ihale-" + System.currentTimeMillis() + "-" + guvenli(ad)); }
    private void eklendi(String ad, File f) { synchronized (dosyalar) { dosyalar.add(ad + "\t" + f.getName()); } yaz(dosyalar.size() + " dosya alındı: " + ad + ". Başka dosya indirebilir ya da Bitti'ye basabilirsin."); }

    /** Normal bağlantı: sitenin bu tarayıcıdaki oturum çerezleriyle indirilir. */
    private void baglantiIndir(String u, String ua, String ad) {
        yaz(ad + " indiriliyor…");
        final String cerez = CookieManager.getInstance().getCookie(u), kaynak = web.getUrl();
        new Thread(() -> {
            File f = yeniDosya(ad);
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
                c.setInstanceFollowRedirects(true); c.setConnectTimeout(20000); c.setReadTimeout(60000);
                if (cerez != null) c.setRequestProperty("Cookie", cerez);
                if (ua != null) c.setRequestProperty("User-Agent", ua);
                if (kaynak != null) c.setRequestProperty("Referer", kaynak);
                int kod = c.getResponseCode();
                if (kod < 200 || kod >= 300) { yaz("Dosya indirilemedi (" + kod + "). Siteden yeniden dene."); return; }
                try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(f)) {
                    byte[] b = new byte[262144]; int n;
                    while ((n = in.read(b)) > 0) { out.write(b, 0, n); toplam += n; if (toplam > EN_COK) { f.delete(); yaz("Dosyalar çok büyük (400 MB sınırı)"); return; } }
                }
                eklendi(ad, f);
            } catch (Exception e) { f.delete(); yaz("Dosya indirilemedi; bağlantıyı kontrol edip yeniden dene."); }
        }).start();
    }

    /** Sayfanın kendi ürettiği dosya (blob): sayfa içinden parça parça okunup köprüyle alınır. */
    private void blobIndir(String u, String ad) {
        yaz(ad + " alınıyor…");
        String js = "(async()=>{try{const r=await fetch(" + org.json.JSONObject.quote(u) + ");const b=await r.blob();SxIhale.basla(" + org.json.JSONObject.quote(ad) + ");"
                + "const P=786432;for(let i=0;i<b.size;i+=P){const a=new Uint8Array(await b.slice(i,i+P).arrayBuffer());let s='';for(let j=0;j<a.length;j+=32768)s+=String.fromCharCode.apply(null,a.subarray(j,j+32768));SxIhale.parca(btoa(s));}"
                + "SxIhale.bitti();}catch(e){SxIhale.hata();}})()";
        web.evaluateJavascript(js, null);
    }

    private class Kopru {
        @JavascriptInterface public synchronized void basla(String ad) { kapat(true); blobAd = ad; blobDosya = yeniDosya(ad); try { blobCikti = new FileOutputStream(blobDosya); } catch (Exception e) { blobCikti = null; } }
        @JavascriptInterface public synchronized void parca(String b64) {
            if (blobCikti == null) return;
            try { byte[] v = Base64.decode(b64, Base64.DEFAULT); toplam += v.length; if (toplam > EN_COK) { kapat(true); yaz("Dosyalar çok büyük (400 MB sınırı)"); return; } blobCikti.write(v); }
            catch (Exception e) { kapat(true); }
        }
        @JavascriptInterface public synchronized void bitti() { if (blobCikti == null) return; File f = blobDosya; String ad = blobAd; kapat(false); if (f != null && f.length() > 0) eklendi(ad, f); }
        @JavascriptInterface public synchronized void hata() { kapat(true); yaz("Dosya alınamadı; siteden yeniden dene."); }
        private void kapat(boolean sil) { try { if (blobCikti != null) blobCikti.close(); } catch (Exception ignored) { } if (sil && blobDosya != null) blobDosya.delete(); blobCikti = null; blobDosya = null; blobAd = null; }
    }

    private void bitir() {
        Intent r = new Intent(); synchronized (dosyalar) { r.putStringArrayListExtra("dosyalar", new ArrayList<>(dosyalar)); }
        setResult(RESULT_OK, r); finish();
    }
    @Override public void onBackPressed() { if (web != null && web.canGoBack()) web.goBack(); else bitir(); }
    @Override protected void onDestroy() { if (web != null) { web.stopLoading(); web.destroy(); web = null; } super.onDestroy(); }
}
