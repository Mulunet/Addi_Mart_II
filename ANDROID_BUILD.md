# Addi Mart (ዓዲ ማርት) — Android APK Build Guide

This repository includes a complete **Capacitor 7+ Android project** in `android/` configured for `et.addimart.mekelle` (`Addi Mart`).

> **Environment Note:** Building a binary `.apk` requires **Java JDK 17+** and the **Android SDK** (`ANDROID_HOME`). Because this cloud web workspace does not include Java or the Android SDK, compile the APK locally or in CI using the steps below.

---

## 1. Prerequisites
- **Node.js 20+**
- **Java JDK 17** (`JAVA_HOME` configured)
- **Android Studio / Android SDK** (Platform 35, Build-Tools 35.0.0)

---

## 2. Build Debug APK (`app-debug.apk`)

```bash
# 1. Build the web & PWA bundle and sync to android/
npm run build
npx cap sync android

# 2. Build the installable debug APK with Gradle
cd android
./gradlew assembleDebug
```

Output path:
`android/app/build/outputs/apk/debug/app-debug.apk`

Install directly onto a connected Android device via ADB:
```bash
adb install android/app/build/outputs/apk/debug/app-debug.apk
```

---

## 3. Generate a Signed Release APK (`app-release.apk`)

### Step A: Create a Release Keystore (once)
```bash
keytool -genkeypair -v \
  -keystore addimart-release.keystore \
  -alias addimart \
  -keyalg RSA -keysize 2048 -validity 10000
```

### Step B: Configure Signing in `android/app/build.gradle`
Add a `signingConfigs` block inside `android { ... }` (load passwords from environment variables or `keystore.properties` — never commit secrets):

```groovy
android {
    signingConfigs {
        release {
            storeFile file(System.getenv("KEYSTORE_FILE") ?: "addimart-release.keystore")
            storePassword System.getenv("KEYSTORE_PASSWORD")
            keyAlias System.getenv("KEY_ALIAS") ?: "addimart"
            keyPassword System.getenv("KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled true
            shrinkResources true
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
    }
}
```

### Step C: Build Release APK or Play Store AAB
```bash
npm run build
npx cap sync android
cd android
./gradlew assembleRelease   # Produces android/app/build/outputs/apk/release/app-release.apk
./gradlew bundleRelease     # Produces android/app/build/outputs/bundle/release/app-release.aab
```
