# CuteFit 🌸

A cute workout tracker for Android: add exercises with photos / videos / GIFs, log reps as many times a day as you like,
see everything on a calendar, draw a doodle for each day, and keep streaks.

Everything is stored on the phone. The UI is a web app (`app/src/main/assets/`) hosted in a native WebView.

## Get the APK

**Option A – GitHub (no setup):** push this folder to a GitHub repo → *Actions* tab → *Build APK* → download the
`CuteFit-apk` artifact → unzip → `app-debug.apk`.

**Option B – your computer:** install JDK 17 and Android Studio (or just the Android SDK), then

    ./gradlew assembleDebug

The APK lands in `app/build/outputs/apk/debug/app-debug.apk`.

## Install on your phone
Copy the APK to your phone, open it, and allow "install unknown apps" when asked. Needs Android 10 or newer.

## Try it without building
Open `app/src/main/assets/index.html` in any browser — it's the same app.
