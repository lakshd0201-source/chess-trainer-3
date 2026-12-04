CHESS TRAINER - ANDROID
=======================
Same app, now in a phone-friendly shell (Capacitor). Stockfish runs in a Web Worker, so no server/PC needed.
Layout auto-adapts: portrait = board on top, panel below; landscape/tablet = board left, panel right.

OPTION A - no Android Studio (easiest): GitHub builds the APK for you
  1. Make a free GitHub repo, upload everything in this folder (keep .github/workflows).
  2. Go to the Actions tab -> "Build APK" -> run (or it runs on push).
  3. Download the "ChessTrainer-apk" artifact -> unzip -> app-debug.apk
  4. Copy to phone, tap it, allow "install unknown apps".

OPTION B - on your PC
  Needs Node.js 18+, JDK 17, Android Studio (SDK).
    npm install
    npx cap add android
    npx cap sync android
    npx cap open android      -> Build > Build APK(s)
  APK: android/app/build/outputs/apk/debug/app-debug.apk

After editing anything in www/, run: npx cap sync android  (then rebuild).
Test fast in a desktop browser: cd www && python -m http.server 8000 -> open localhost:8000 (use phone-size devtools view).

Credits: Stockfish (GPLv3), chess.js (BSD), piece art Cburnett / Rfc1394 (CC BY-SA 3.0).
