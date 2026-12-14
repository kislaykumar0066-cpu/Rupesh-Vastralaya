# Rupesh Merchant for Android

The Android app opens the merchant portal in a browser Custom Tab. Both roles use Firebase's Google sign-in and a secure server session. **Admin** approves merchants. An approved **Merchant** can manage their own products, stock, store settings, orders, customers, reports and order summaries.

## Install and connect

1. Install the signed `Rupesh-Merchant-1.2.0.apk` on an Android 8 or newer device.
2. Open **Rupesh Merchant**. It opens the hosted merchant portal using [rupeshvastralaya.web.app/merchant/](https://rupeshvastralaya.web.app/merchant/).
3. Choose **Admin** or **Merchant**, then select **Continue with Google**.

To use another server, close the browser tab to return to the launcher. Enter its HTTPS origin or `/merchant/` URL, then select **Open merchant dashboard**. The app remembers a valid HTTPS server for the next launch.

The browser portal is at `/merchant/` and the public storefront is at `/`. The APK includes the launcher and configuration screen. Dashboard screens run on the web server and require a connection.

## Approve a merchant

1. Set `ADMIN_MAIL` in the server's private environment to the owner's exact Google email. Restart the API after changing it.
2. Sign in to **Admin** with that Google account. Open **Merchant onboarding**, enter the merchant's name and Google account email, and select **Approve merchant**.
3. The merchant chooses **Merchant** and signs in with the approved Google email. Their first successful sign-in links the approval to their Firebase UID, which identifies their own workspace. Approval doesn't send an invitation email.

Existing store staff permissions managed by `npm run admin:role` apply to the original storefront's admin portal. They do not grant entry to this Android app.

The original public storefront places orders in the primary Rupesh workspace. Other workspaces start empty and cannot see its records. Inventory edits are shared across devices in each workspace. The public catalog uses the primary Rupesh workspace. Approving a separate merchant gives them their own workspace and does not publish their products to the Rupesh storefront.

Admin can suspend and restore merchant access from Merchant onboarding. Suspension ends existing merchant sessions and requires a fresh sign-in after access is restored.

## Serve the portal

Run `npm ci`, `npm run build`, and `npm start` on the host. Follow the project README to configure Firestore and the exact HTTPS origin in `APP_ORIGIN` and `ALLOWED_ORIGINS`. Set `NODE_ENV=production`, terminate TLS with the hosting provider or reverse proxy, enable Google in Firebase Authentication, and add the host to its authorized domains.

Run `node --test tests/merchantOnboarding.test.js` to check the app's role and onboarding rules using fixtures.

For the Windows preview, use `http://localhost:5175/merchant/`. A phone's localhost is the phone itself. To preview over USB with a development device, start the built app on a dedicated loopback port:

```powershell
$env:APP_ORIGIN = 'http://localhost:5176'
$env:ALLOWED_ORIGINS = 'http://localhost:5176'
$env:PORT = '5176'
npm start
```

Enable USB debugging on the development device and run `adb reverse tcp:5176 tcp:5176` in another terminal. Return to the launcher, enter `http://localhost:5176`, and select **Open merchant dashboard** for that preview. Use the deployed HTTPS address for regular use.

## Rebuild the APK

Use JDK 21, the Android 36 platform, and Android Build Tools 36. Run `android-merchant/build.ps1` with paths to the JDK, `android.jar`, Build Tools, the private signing directory and the output APK. Retain the signing files for future APK updates and keep them outside version control. The first build creates a local signing key if one does not already exist.
