package com.tusneldax.hizirusta;

// SantiyeX Telsiz — Android ses katmanı (30 Kasım 2026).
// Mikrofon: AudioRecord 8 kHz tek kanal → μ-law → 100 ms parçalar (800 bayt) web sayfasına (window.__telsizSes).
// Hoparlör: AudioTrack (ses iletişimi modu); Bluetooth kulaklık bağlıysa ses oraya gider.
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.media.ToneGenerator;
import android.util.Base64;
import android.webkit.WebView;

final class TelsizSes {
    private static final int ORAN = 8000;
    private final Context ctx;
    private final WebView web;
    private AudioRecord kayit;
    private AudioTrack calici;
    private Thread is;
    private volatile boolean kayitta = false;
    private volatile long nesil = 0;
    private boolean hoparlor = true;

    TelsizSes(Context ctx, WebView web) { this.ctx = ctx; this.web = web; }

    private AudioManager am() { return (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE); }
    private void sesModu() { try { sesModu0(); } catch (Exception ignored) {} }
    private void sesModu0() {
        AudioManager a = am();
        a.setMode(AudioManager.MODE_IN_COMMUNICATION);
        boolean bt = a.isBluetoothScoAvailableOffCall();
        a.setSpeakerphoneOn(hoparlor && !a.isWiredHeadsetOn() && !a.isBluetoothA2dpOn());
        if (!hoparlor && bt) { try { a.startBluetoothSco(); a.setBluetoothScoOn(true); } catch (Exception ignored) {} }
    }
    private synchronized AudioTrack calici() {
        if (calici != null) return calici;
        int min = AudioTrack.getMinBufferSize(ORAN, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        try { calici = new AudioTrack.Builder()
            .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setAudioFormat(new AudioFormat.Builder().setSampleRate(ORAN).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setBufferSizeInBytes(Math.max(min, ORAN)).setTransferMode(AudioTrack.MODE_STREAM).build();
        } catch (Exception e) { calici = null; return null; }
        try { sesModu(); } catch (Exception ignored) {}
        try { calici.play(); } catch (Exception e) { try { calici.release(); } catch (Exception ignored) {} calici = null; }
        return calici;
    }

    @SuppressWarnings("MissingPermission")
    synchronized boolean baslat() {
        if (kayitta) return true;
        int min = AudioRecord.getMinBufferSize(ORAN, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        try {
            kayit = new AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, ORAN, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, 3200));
            if (kayit.getState() != AudioRecord.STATE_INITIALIZED) { kayit.release(); kayit = null; return false; }
            sesModu();
            kayit.startRecording();
        } catch (Exception e) { if (kayit != null) { try { kayit.release(); } catch (Exception ignored) {} kayit = null; } return false; }
        kayitta = true;
        final long benim = ++nesil;
        final AudioRecord k = kayit; // durdur() alanı boşaltsa da bu iş parçası kendi kopyasıyla güvenle biter
        is = new Thread(() -> {
            short[] b = new short[800];
            while (kayitta && benim == nesil) {
                int n = 0;
                while (n < 800 && kayitta && benim == nesil) { int r; try { r = k.read(b, n, 800 - n); } catch (Exception e) { r = -1; } if (r <= 0) break; n += r; }
                if (n < 800) break;
                byte[] u = new byte[800];
                for (int i = 0; i < 800; i++) u[i] = mulaw(b[i]);
                final String b64 = Base64.encodeToString(u, Base64.NO_WRAP);
                web.post(() -> { if (kayitta && benim == nesil) web.evaluateJavascript("window.__telsizSes&&window.__telsizSes('" + b64 + "')", null); });
            }
            synchronized (TelsizSes.this) { if (benim == nesil) durdur(); }
        });
        is.start();
        return true;
    }
    synchronized void durdur() {
        kayitta = false;
        ++nesil;
        final AudioRecord k = kayit; final Thread t = is; kayit = null; is = null;
        if (k == null) return;
        new Thread(() -> { try { if (t != null) t.join(500); } catch (Exception ignored) {} try { k.stop(); } catch (Exception ignored) {} try { k.release(); } catch (Exception ignored) {} }).start();
    }
    void cal(String b64) {
        byte[] u; try { u = Base64.decode(b64, Base64.DEFAULT); } catch (Exception e) { return; }
        short[] s = new short[u.length];
        for (int i = 0; i < u.length; i++) s[i] = coz(u[i]);
        AudioTrack t = calici(); if (t == null) return;
        t.write(s, 0, s.length, AudioTrack.WRITE_NON_BLOCKING);
    }
    void ton(String tur) {
        int t; int ms = 120;
        switch (tur) { case "acil": t = ToneGenerator.TONE_CDMA_EMERGENCY_RINGBACK; ms = 900; break; case "mesgul": t = ToneGenerator.TONE_SUP_BUSY; break; case "anons": t = ToneGenerator.TONE_PROP_BEEP2; break; case "bitti": t = ToneGenerator.TONE_PROP_ACK; break; default: t = ToneGenerator.TONE_PROP_BEEP; }
        try { ToneGenerator g = new ToneGenerator(AudioManager.STREAM_VOICE_CALL, 70); g.startTone(t, ms); web.postDelayed(g::release, ms + 200); } catch (Exception ignored) {}
        if ("acil".equals(tur)) try { ((android.os.Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE)).vibrate(new long[]{0, 400, 200, 400, 200, 400}, -1); } catch (Exception ignored) {}
    }
    void hoparlorAyarla(boolean ac) { hoparlor = ac; sesModu(); }

    static byte mulaw(short ornek) {
        int s = ornek, isaret = (s >> 8) & 0x80;
        if (isaret != 0) s = -s;
        if (s > 32635) s = 32635;
        s += 0x84;
        int us = 7; for (int m = 0x4000; (s & m) == 0 && us > 0; us--, m >>= 1) { }
        int man = (s >> (us + 3)) & 0x0F;
        return (byte) (~(isaret | (us << 4) | man) & 0xFF);
    }
    static short coz(byte b) {
        int u = ~b & 0xFF, isaret = u & 0x80, us = (u >> 4) & 7, man = u & 0x0F;
        int s = ((man << 3) + 0x84) << us; s -= 0x84;
        return (short) (isaret != 0 ? -s : s);
    }
}

