#!/bin/bash
# SantiyeX telsiz denemesi: uygulamayı açar, Telsiz'e girer, kanal açar, bas-konuş dener; çökme kaydını toplar.
set -x
OUT=hu-test; mkdir -p $OUT
P=com.tusneldax.hizirusta
adb install -r hizirusta-app/android/app/build/outputs/apk/debug/app-debug.apk
adb shell pm grant $P android.permission.RECORD_AUDIO || true
adb shell pm grant $P android.permission.POST_NOTIFICATIONS || true
adb logcat -c
adb shell am start -n $P/.MainActivity
sleep 25
dok(){ # ekrandaki yazıyı bulup ortasına dokunur (web görünümü ağacı ilk dökümde boş gelebilir: 6 kez dener)
  for d in 1 2 3 4 5 6; do
  adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb exec-out cat /sdcard/u.xml > $OUT/agac.xml
  B=$(python3 - "$1" <<'P'
import re,sys
x=open('hu-test/agac.xml',encoding='utf-8',errors='ignore').read(); h=sys.argv[1]
for m in re.finditer(r'<node [^>]*>', x):
    n=m.group(0); t=re.search(r'text="([^"]*)"',n); d=re.search(r'content-desc="([^"]*)"',n)
    if (t and h in t.group(1)) or (d and h in d.group(1)):
        b=re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n)
        if b:
            a=list(map(int,b.groups())); print((a[0]+a[2])//2,(a[1]+a[3])//2); break
P
)
  [ -n "$B" ] && break; sleep 3; done
  echo "dokun '$1' -> $B"; [ -n "$B" ] && adb shell input tap $B; sleep 4
}
durum(){ adb exec-out screencap -p > $OUT/$1.png; pidof=$(adb shell pidof $P); echo "$1: süreç=${pidof:-YOK}" | tee -a $OUT/durum.txt; }
durum 1-acilis
dok "Telsiz"; durum 2-telsiz
dok "Anladım"; durum 3-onay
dok "Yeni kanal"; durum 4-yeni
dok "Kanalı aç"; sleep 6; durum 5-kanal
# bas-konuş: düğmeyi 3 sn basılı tut
adb shell uiautomator dump /sdcard/u.xml >/dev/null; adb exec-out cat /sdcard/u.xml > $OUT/agac.xml
B=$(python3 -c "
import re;x=open('hu-test/agac.xml',encoding='utf-8',errors='ignore').read()
for m in re.finditer(r'<node [^>]*>',x):
  n=m.group(0)
  if re.search(r'(text|content-desc)=\"[^\"]*(BAS|Bas) ?(KONUŞ|konuş)',n):
    a=list(map(int,re.search(r'bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"',n).groups()));print((a[0]+a[2])//2,(a[1]+a[3])//2);break")
echo "bas-konuş: $B"; [ -n "$B" ] && adb shell input swipe $B $B 3000; sleep 4; durum 6-konustu
adb shell input keyevent KEYCODE_BACK; sleep 3; durum 7-geri
adb logcat -d > $OUT/tum-kayit.txt
grep -iE "AndroidRuntime|FATAL|SantiyeX|hizirusta|chromium.*(Uncaught|Error)" $OUT/tum-kayit.txt | tail -200 > $OUT/kayit.txt
true
