# Uygulamanın kendi sınıfları küçük (yaklaşık 1100 satır); adları korunur ki çökme kayıtları okunabilsin.
-keep class com.tusneldax.hizirusta.** { *; }
-keepattributes SourceFile,LineNumberTable,*Annotation*,Signature
# Kitaplıklar (reklam, satın alma, değerlendirme) kendi kurallarını getirir; eksik isteğe bağlı sınıflar derlemeyi durdurmasın.
-dontwarn com.unity3d.**
-dontwarn com.google.android.gms.**
