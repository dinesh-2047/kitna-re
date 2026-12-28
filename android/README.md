# kitna-re for Android

The universal release APK is in [public/downloads/kitna-re.apk](../public/downloads/kitna-re.apk). The homepage serves that file directly. It targets Android 15 and supports Android 6 or later with a compatible, up-to-date browser.

The launcher opens https://kitna-re.vercel.app/login?app=android as a Trusted Web Activity using Android Browser Helper. This keeps authentication, Trips, exports, the offline ledger and service worker on the same production origin. Updates to the website are available without replacing the APK. Signed-out launches and logout show the login screen. Existing sessions and previously synced offline users can resume the dashboard. Sign in online first and allow the site to finish caching. The app uses the selected browser's site data. Clearing it can erase unsynced entries.

## Deploy and check

Deploy the web project to its production hostname, including the APK and [Digital Asset Links](../public/.well-known/assetlinks.json). Serve the latter publicly as JSON at `/.well-known/assetlinks.json` with no redirect. Verification depends on the production hostname and the signing certificate. A browser toolbar can appear until the association is deployed and verified, or when the browser lacks TWA support. Google sign-in may also show browser controls on Google's site.

On an Android test device, open the homepage and tap **Download APK**. Verify the source, open the file, and approve installation if prompted. Check sign-in, reopening from the launcher, Trips, back navigation, offline reload after caching, and reconnect. The APK always uses the production site, including when downloaded from a preview deployment.

## Release an update

Use JDK 17 or 21, Android SDK platform 35 and Build Tools 35.0.0. From the repository root, point ANDROID_HOME at the SDK. Use the original signing identity for all updates. Keep the keystore and password file outside Git and back them up securely.

1. Increment versionCode and versionName in `android/build.gradle`. If the production hostname changes, update both URLs in `android/src/main/res/values/config.xml` and publish the association on the new host.
2. Export KITNA_KEYSTORE and KITNA_PASSWORD_FILE as absolute paths to the private PKCS12 file (alias kitna-re) and its single-line password file. Run `./android/release.sh`. The script builds, signs, checks alignment and compares the certificate against assetlinks.json before copying the APK.
3. Run `npm run build` and `npm run integration` from the root. The Android browser test compares the actual download with the signed file and checks headers and the association endpoint.
4. Commit the updated APK and Android sources together. Keep the APK URL stable and publish only the signed build.
