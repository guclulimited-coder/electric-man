package com.tusneldax.hizirusta;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** SantiyeX yerel hatırlatmaları (29 Kasım 2026): ihale tarihi gibi ajanda kayıtları; sunucu kullanılmaz. */
public class BildirimAlici extends BroadcastReceiver {
    static final String KANAL = "hatirlatma";

    static PendingIntent niyet(Context c, String id, String baslik, String metin) {
        Intent i = new Intent(c, BildirimAlici.class).setAction("sx.hatirlatma." + id).putExtra("baslik", baslik).putExtra("metin", metin).putExtra("id", id);
        return PendingIntent.getBroadcast(c, id.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static void kur(Context c, String id, String baslik, String metin, long zaman) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, zaman, niyet(c, id, baslik, metin));
    }
    static void sil(Context c, String id) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(niyet(c, id, "", ""));
    }
    @Override public void onReceive(Context c, Intent i) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel(KANAL, "Hatırlatmalar", NotificationManager.IMPORTANCE_DEFAULT));
        Intent ac = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, ac, PendingIntent.FLAG_IMMUTABLE);
        android.app.Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new android.app.Notification.Builder(c, KANAL) : new android.app.Notification.Builder(c);
        b.setSmallIcon(R.mipmap.ic_launcher).setContentTitle(i.getStringExtra("baslik")).setContentText(i.getStringExtra("metin"))
         .setStyle(new android.app.Notification.BigTextStyle().bigText(i.getStringExtra("metin"))).setAutoCancel(true).setContentIntent(pi);
        try { nm.notify(String.valueOf(i.getStringExtra("id")).hashCode(), b.build()); } catch (SecurityException e) { }
    }
}
