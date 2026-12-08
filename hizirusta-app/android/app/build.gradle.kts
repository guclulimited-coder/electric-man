plugins { id("com.android.application") }

// Release values come from CI (environment); debug builds always use Google's official test ads.
fun env(name: String, fallback: String = "") = System.getenv(name)?.takeIf { it.isNotBlank() } ?: fallback
val testApp = "ca-app-pub-3940256099942544~3347511713"

android {
    namespace = "com.tusneldax.hizirusta"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.tusneldax.hizirusta"
        minSdk = 24
        targetSdk = 36
        versionCode = env("EM_VERSION_CODE", "1").toInt()
        versionName = env("EM_VERSION_NAME", "1.0.0")
    }
    signingConfigs {
        create("upload") {
            val ks = env("EM_KEYSTORE_FILE")
            if (ks.isNotEmpty()) {
                storeFile = file(ks)
                storePassword = env("EM_KEYSTORE_PASSWORD")
                keyAlias = env("EM_KEY_ALIAS", "upload")
                keyPassword = env("EM_KEYSTORE_PASSWORD")
            }
        }
    }
    buildTypes {
        getByName("debug") {
            applicationIdSuffix = ".dwgtest"
            manifestPlaceholders["admobAppId"] = testApp
            buildConfigField("String", "AD_APP_OPEN", "\"ca-app-pub-3940256099942544/9257395921\"")
            buildConfigField("String", "AD_INTERSTITIAL", "\"ca-app-pub-3940256099942544/1033173712\"")
            buildConfigField("String", "AD_REWARDED", "\"ca-app-pub-3940256099942544/5224354917\"")
            buildConfigField("String", "UNITY_GAME_ID", "\"" + env("EM_UNITY_GAME_ID_ANDROID") + "\"")
        }
        // Küçültülmüş sürümün emülatörde denenmesi için: debug imzalı, deneme reklamlı, mağaza sürümüyle aynı küçültme
        create("kucuk") {
            initWith(getByName("debug"))
            isDebuggable = false
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            matchingFallbacks += listOf("release")
        }
        getByName("release") {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (env("EM_KEYSTORE_FILE").isNotEmpty()) signingConfig = signingConfigs.getByName("upload")
            manifestPlaceholders["admobAppId"] = env("HU_ADMOB_APP_ANDROID", testApp)
            buildConfigField("String", "AD_APP_OPEN", "\"" + env("HU_AD_APP_OPEN_ANDROID") + "\"")
            buildConfigField("String", "AD_INTERSTITIAL", "\"" + env("HU_AD_INTERSTITIAL_ANDROID") + "\"")
            buildConfigField("String", "AD_REWARDED", "\"" + env("HU_AD_REWARDED_ANDROID") + "\"")
            buildConfigField("String", "UNITY_GAME_ID", "\"" + env("EM_UNITY_GAME_ID_ANDROID") + "\"")
        }
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("androidx.browser:browser:1.8.0")
    implementation("androidx.core:core:1.16.0")
    implementation("com.google.android.gms:play-services-ads:24.5.0")
    implementation("com.unity3d.ads:unity-ads:4.12.2") // 20 Kasım 2026: Google reklamı yoksa yedek ağ
    implementation("com.google.android.ump:user-messaging-platform:3.2.0")
    implementation("com.android.billingclient:billing:8.0.0")
    implementation("com.google.android.play:review:2.0.2")
    implementation("androidx.activity:activity:1.10.1")
    implementation("com.google.android.gms:play-services-mlkit-document-scanner:16.0.0") // 5 Aralık 2026: belge tarama (kâğıdı canlı bulur, köşeleri düzeltir)
}
