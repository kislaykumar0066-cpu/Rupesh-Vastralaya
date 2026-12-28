# Rupesh Merchant for Android

Rupesh Merchant is a native Kotlin and Jetpack Compose app for Android 8.0 and later. It connects to the production Rupesh backend over HTTPS. Its Android package is `in.rupeshvastralaya.merchant`.

## Admin and Merchant access

- An **Admin** signs in with the configured Google account, adds companies, and approves up to five Gmail accounts per company. The Merchants tab also supports suspension and restoring available slots.
- A **Merchant** signs in with an approved Google account. The approved Gmail accounts for a company share its orders, inventory, and store settings.
- The Android app sends a Firebase ID token to the backend. The backend verifies the Google identity, checks the chosen role and workspace, and reads Firestore on behalf of the app.

## Build

Install JDK 17 or newer, Android SDK Platform 36, and Android Build Tools 36.0.0. Download the `google-services.json` file for the registered **Rupesh Merchant** Android app in Firebase project `rupesh-vastralaya-854d3`, then put it in `app/google-services.json`. The Firebase registration must include the SHA-1 fingerprint of the signing certificate used for Google sign-in.

Keep the existing PKCS#12 keystore and its signing password in their private signing directory. The Gradle build can use that certificate for both release and local debug testing when `RUPESH_ANDROID_SIGNING_DIRECTORY` is set.

On Windows, run:

```powershell
.\build.ps1 -JavaHome <jdk> -SdkRoot <android-sdk> -SigningDirectory <private-signing-directory> -OutputApk <destination.apk>
```

The script builds the signed release, verifies its signature, and copies it to the requested destination. Android installs it as an update to the previously signed Rupesh Merchant app.

## Test

From this directory, run `gradlew.bat :app:connectedDebugAndroidTest` with an Android emulator or device attached. The Compose tests exercise the Admin and Merchant screens against fixtures. From the repository root, run `npm test` to verify backend access and approval rules.
