# Verify Plus — Native Android APK Guide (Capacitor)

The native Capacitor Android project lives in `android/` (`appId: ng.verifyplus.app`, `appName: Verify Plus`, splash `#083D1F`, status bar `#0D5C2F`) and is configured to load your live website at **`https://verifyplus.com.ng`** over HTTPS (`cleartext: false`).

## Automatic Live Website Updates
Because `capacitor.config.json` sets:
```json
"server": {
  "url": "https://verifyplus.com.ng",
  "androidScheme": "https",
  "cleartext": false,
  "allowNavigation": [
    "verifyplus.com.ng",
    "checkout.paystack.com",
    "standard.paystack.co"
  ]
}
```
Any design or feature update deployed to your live website appears automatically inside the installed Android app—without users having to reinstall the APK. The native shell includes:
- Native Android Splash Screen & Status Bar theming
- Hardware Back Button navigation (`@capacitor/app`)
- Native `DownloadManager` support for HTTPS PDF slips & receipts
- Android App Links for `https://verifyplus.com.ng`

## Serving the APK
Place your compiled APK at `public/downloads/verifyplus.apk` (or set `VITE_ANDROID_APK_URL` to a direct HTTPS download link). The homepage **Download Android App (.APK)** button will serve it automatically.

## Building Locally in Android Studio (Optional)
```bash
bun install
bun run build
bunx cap sync android
bunx cap open android
```
Then choose **Build → Build Bundle(s) / APK(s) → Build APK(s)** (or **Generate Signed Bundle / APK** for Google Play Store).
