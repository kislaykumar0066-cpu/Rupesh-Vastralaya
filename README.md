# Rupesh Vastralaya & Shopping Mall

React, TypeScript, Vite, and Express storefront with Firebase Authentication, server-managed sessions, Firestore customer/order data, and an optional Google Sheets webhook.

The current Firebase project is `rupesh-vastralaya-854d3`. The older `rupesh-vastralaya` project is separate. Existing accounts, merchant access and database records require a planned migration. The merchant APK opens the same web authentication flow in a browser Custom Tab.

## Architecture

The public storefront serves visitors without login. The cart stays in browser storage. Checkout and account data require a verified Firebase account. The email/password or Google sign-in flow exchanges Firebase tokens with the same-origin Express API. The API validates identities and admin roles through Firebase Admin, then uses Firestore for sessions and application data. Google Sheets remains an optional server-only order webhook.

- The Firebase browser SDK uses in-memory persistence. Firebase credentials are not persisted in LocalStorage or SessionStorage. After sign-in the browser exchanges tokens with the backend, then clears the in-memory Firebase user.
- Express stores an opaque random session ID in an HttpOnly, SameSite=Strict cookie. The session ID is hashed in Firestore; Firebase ID and refresh tokens are AES-256-GCM encrypted server-side. Sessions have idle and absolute expiry, server-side token refresh, CSRF validation, and logout invalidation.
- Admin membership is read from the server-only admin_users/{firebaseUid} collection. No customer registration flow can grant admin access. Browser storage and user metadata do not affect the role.
- Firestore rules deny browser reads and writes. All customer, order, invoice, and merchant data operations pass through the authenticated API. Customer queries are scoped to the verified Firebase UID.
- The pending checkout/account action is a short-lived session-storage hint restored through the email action callback.
- The public catalog uses primary-store inventory. The server prices carts from product records and commits each order and its stock changes together. It accepts cash on delivery and uses a per-customer idempotency key for retries.

## Requirements

- Node.js 22 or newer
- Firebase Authentication with Email/Password and Google providers enabled
- A Firestore database created in the rupesh-vastralaya-854d3 Firebase project
- The Firebase Admin service-account JSON supplied outside this repository
- The old Supabase URL and server key only while importing the existing customer/order data

## Local setup

1. Install dependencies and create .env from .env.example.

       npm install
       Copy-Item .env.example .env

2. Configure Firebase web settings in .env using the Firebase Web App config:
   - VITE_FIREBASE_API_KEY
   - VITE_FIREBASE_AUTH_DOMAIN
   - VITE_FIREBASE_PROJECT_ID
   - VITE_FIREBASE_STORAGE_BUCKET
   - VITE_FIREBASE_MESSAGING_SENDER_ID
   - VITE_FIREBASE_APP_ID

   These web values identify the Firebase app and are public client configuration. The Firebase Admin private key is separate and must never be put in a VITE_* variable.

3. Configure server-only settings:
   - FIREBASE_PROJECT_ID=rupesh-vastralaya-854d3
   - FIREBASE_SERVICE_ACCOUNT_PATH pointing to the service-account JSON file outside this repository
   - SESSION_ENCRYPTION_KEY, exactly 32 random bytes encoded as base64
   - APP_ORIGIN=http://localhost:5173
   - ALLOWED_ORIGINS=http://localhost:5173
   - PORT=3001

   Generate an encryption key with:

       node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"

   Keep .env and the service-account JSON out of Git. The project .gitignore excludes .env and Firebase service-account JSON files.

4. In Firebase Console:
   - Enable Email/Password and Google sign-in under Authentication → Sign-in method.
   - Add localhost and the production host to Authentication → Settings → Authorized domains.
   - Configure email verification and password reset templates. Their continue URL should return to /auth/callback; the app restores a pending checkout/account action from that URL.
   - Set `FIRESTORE_DATABASE_ID` to the exact ID in the console. For Firestore Native mode, leave `FIRESTORE_MONGODB_HOST` empty and deploy `firestore.rules` to deny direct browser access. For a MongoDB compatible Firestore database, set `FIRESTORE_MONGODB_HOST` to its `<database-uid>.<region>.firestore.goog` hostname. The server connects over TLS using short-lived Google tokens from the existing Firebase service account. Give that account `roles/datastore.user` on the database. All browser access goes through the application's API.

5. Plan the legacy data import if historical records are needed.

   Back up both databases. Configure the legacy Supabase URL and server-only key locally, then run a dry run:

       npm run migrate:firestore

   Review the counts for duplicate emails, records needing manual review, and existing target records. Review staff access separately. Run the reviewed import explicitly:

       npm run migrate:firestore -- --apply

   Add the optional --include-admins flag only after reviewing the specific staff accounts. The importer preserves existing Firestore documents, and repeated runs skip rows already copied. It does not delete or modify Supabase rows. A customer or order can be linked automatically only when its verified Supabase Auth owner matches the source email, the email is unambiguous, and the Firebase account has the same verified email. Older unlinked rows without this evidence require manual review. Reconcile record counts and spot-check ownership in staging before cutover.

   Supabase Auth passwords and sessions cannot be imported by this script. Customers sign in to an existing Firebase account or create a new one. Retire the local Supabase credentials after the transfer has been verified and the legacy project is ready to be retired.

6. Start the API and Vite in separate terminals:

       npm run server:dev
       npm run dev

   Open the `localhost` URL printed by Vite. If another copy of the app occupies the port, set `APP_ORIGIN` and `ALLOWED_ORIGINS` to a free `http://localhost:<port>` origin and restart both processes. Firebase checks the hostname on verification links, so `localhost` and `127.0.0.1` are separate entries.

   If an account appears in Firebase but its verification email did not arrive, choose **Resend verification email** in the sign-in form and use the existing account.

   Vite proxies /api to the API. The API fails closed if Firebase Admin configuration is missing or invalid. Static-only hosting cannot provide secure authentication.

## Provision the first admin

For the separate `/merchant/` portal, workspace assignments and Android installation instructions, see [Rupesh Merchant for Android](android-merchant/README.md).

1. Register or sign in to the intended merchant account with Firebase and verify its email.
2. Copy its Firebase UID from Firebase Console → Authentication → Users.
3. With Firebase Admin environment variables configured, grant access to the original store:

       npm run admin:role -- <verified-firebase-uid> grant rupesh-vastralaya

4. Revoke access and invalidate that account's server sessions:

       npm run admin:role -- <firebase-uid> revoke

There is no admin self-registration or default merchant password. Admin roles are stored only in Firestore and verified server-side.

## Checkout and order operations

- New orders store an immutable order summary with seller details, purchased items, and amounts in paise. For GST tax invoices, use the store’s approved invoicing process until invoice numbering, HSN, rates, and place-of-supply rules are configured and verified. Treat online UPI as a future payment-provider integration.
- Cancelling a new order before dispatch restocks it once. A dispatched order follows the store’s return process. When editing an absolute stock count, the dashboard asks the merchant to reload if the count changed while the form was open.
- With a configured Google Sheets webhook, the first export is attempted after order creation. Export state is stored with the order so main-store staff can retry a failed or pending export from the Orders tab. The Apps Script receiver should deduplicate by eventId before appending. A retry after a lost response can otherwise append the row twice. Use a staging sheet to verify deduplication and limit access to order contact details.
- Platform Admin can suspend or restore merchant access. Suspension blocks merchant sign-in and invalidates existing merchant sessions. The person’s customer account remains available. Restoring access requires a fresh merchant sign-in.

## Production deployment

- Build with npm run build and run the Node API with npm start. Express serves the app and API on the same origin.
- Set APP_ORIGIN and ALLOWED_ORIGINS to the exact HTTPS production origin and NODE_ENV=production. Production cookies use the __Host- prefix and Secure.
- Store the Firebase Admin service-account credential and SESSION_ENCRYPTION_KEY in a secret manager. Keep the Admin private key server-only. Changing the encryption key invalidates existing sessions.
- Enable Firebase Auth providers, authorized domains, email templates, and Firestore on the production Firebase project before enabling account flows.
- Configure GOOGLE_SHEET_WEBHOOK_URL only on the server. The webhook is called after Firestore successfully stores an order.

## Firebase Cloud Functions

The existing Express app also runs as the second-generation HTTP function `shop` in Delhi (`asia-south2`) on Node.js 22. The function serves both the compiled web app and its `/api` routes. Use the root Cloud Run HTTPS origin returned for the function, or route the entire site through a single root HTTPS origin that forwards both session cookies. Firebase Hosting rewrites forward only the `__session` cookie, and the `cloudfunctions.net/shop` URL has a path prefix. Those URLs do not support the app's existing same-origin routing and two session cookies as configured. [Firebase Hosting cookie behavior](https://firebase.google.com/docs/hosting/manage-cache#using_cookies)

Prepare the package locally with Node.js 22. These commands only install dependencies and build files:

    npm ci
    npm ci --prefix server
    npm run build:functions
    npm test

The Functions source directory is `server/`. The build puts the frontend in `server/dist/`. The Firebase configuration also runs the same build before a future Functions deployment. The root `.env` remains local and supplies the public `VITE_FIREBASE_*` values for the frontend build.

Before a future deployment:

1. Verify the trial or billing status for `rupesh-vastralaya-854d3` before deploying. [Cloud Functions for Firebase FAQ](https://firebase.google.com/docs/functions/faq-and-troubleshooting)
2. Copy `server/.env.example` to `server/.env.rupesh-vastralaya-854d3`. Set `APP_ORIGIN` to the final HTTPS origin, `VITE_FIREBASE_API_KEY` to the Firebase web API key, and `ADMIN_MAIL` to the Google account allowed to use the Admin role. The current project uses the `(default)` Firestore Standard database in Delhi. Leave `FIRESTORE_MONGODB_HOST` blank for this Native mode database.
3. Set `SHOP_RUNTIME_SERVICE_ACCOUNT` to the Google Cloud service account that should run the function. The service identity needs Firestore read/write access (`roles/datastore.user`), Firebase Auth user lookup and management access (`roles/firebaseauth.admin` covers the existing account operations), and access to the backend secret. The deploying identity needs permission to attach that service account. The function uses Google's managed credentials. The local service-account JSON stays on the local machine. MongoDB-compatible Firestore uses OIDC from the runtime metadata service. [Firestore connection and IAM setup](https://docs.cloud.google.com/firestore/mongodb-compatibility/docs/connect)
4. Provision the JSON secret `SHOP_BACKEND_SECRETS` in Secret Manager. Use the shape below. Set `sessionEncryptionKey` to a base64-encoded 32-byte random key. Preserve the existing key when keeping existing sessions. Omit `googleSheetWebhookUrl` if Sheets sync is disabled.

       {
         "sessionEncryptionKey": "YOUR_BASE64_ENCODED_32_BYTE_KEY",
         "googleSheetWebhookUrl": "YOUR_GOOGLE_APPS_SCRIPT_WEBHOOK_URL"
       }

5. Add the final hostname to Firebase Auth's Authorized domains and verify the sign-in and email action URLs. Use the same origin for the Android app's merchant URL. Keep per-instance API rate limits in mind if enabling multiple instances, and set `TRUST_PROXY_HOPS` for the actual proxy chain when putting a separate proxy in front of the function.

The Functions emulator uses `server/.env.local` for overrides and `server/.secret.local` for secrets. For an isolated run, use a `demo-` project, set a disposable encryption key and blank MongoDB hostname, and start Functions together with the Auth and Firestore emulators. With the default Functions port, the API smoke-test endpoint for project `demo-rupesh-vastralaya` is `http://127.0.0.1:5001/demo-rupesh-vastralaya/asia-south2/shop/api/health`.

## Data model

- customers/{documentId}: legacy-compatible profile fields plus firebase_uid and email_normalized
- orders/{documentId}: legacy-compatible order fields, Firebase ownership, and for new orders the idempotency fingerprint, order summary, stock state, and export state
- admin_users/{firebaseUid}: server-provisioned admin membership
- auth_sessions/{sha256(cookieId)}: encrypted tokens, token expiry, CSRF hash, session timestamps, and the merchant access revision. If enabling database TTL cleanup, use the expires_at field for new sessions.
- migration_meta/supabase_import: import counts and completion time

The application API scopes customer profiles, addresses, orders, and invoices by Firebase UID. Admin routes check the Firestore role record on the server for each request.

## Checks

       npx tsc --noEmit
       npm test
       npm run build:functions
       npm audit --omit=dev
       npm audit --prefix server --omit=dev

Registration email delivery, Google OAuth, password recovery, successful session restoration/refresh, checkout continuation, and cross-account Firestore isolation require the Firebase providers, authorized domains, Firestore database/rules, and valid local server credential to be configured.

## Merchant marketplace rollout

Merchant Google sign-in is at `/merchant/`. Platform Admin signs in at `/merchant/admin/` to add a company, select it, and add up to three Gmail accounts. Each approved Gmail uses its own Google sign-in and opens the company's orders, inventory and settings. An approved email holds its slot before its first sign-in. Suspend an account to free its slot, or restore access when a slot is available.

For an existing main store and its associated shops, use `node scripts/stage-shared-merchant-company.js --project=<project> --name="<company name>" --legacy-gmail=<existing Gmail>` with one `--legacy-gmail` per approved legacy shop. Review the dry run before adding `--apply`. This prepares the company and links its existing workspaces. Existing orders, inventory and photo references stay in their original records. The first Gmail added by Admin activates shared access and replaces the legacy sign-ins for those workspaces. A platform Admin may also use a merchant slot if explicitly approved for the company.

Set `MARKETPLACE_ENABLED=true` in the backend environment only after the end-to-end checks pass. When off, public Explorer and new customer checkout remain limited to the main store. Sellers can prepare their listings while this switch is off. Existing orders and Admin resolution remain available when sales are paused.

- Set each shop’s public name and open **Store & Contact Settings → Shop location for delivery**. Select the actual shop pin and choose **Save shop pin**. This enables cash on delivery up to 10 km from that shop in a straight line. Existing delivery rules apply until the shop saves a pin.
- Customers can browse and add products to their cart without sharing location. For shops with a saved pin, customers can check a delivery address using their location at the destination or enter a map pin manually. Checkout verifies the radius on the server and provides the confirmed pin to the seller with the order. Exact shop pins stay out of the public catalogue.
- Choose **Save and publish** to list a product in Explorer or save it as a private draft. Existing non-primary listings stay private until their owner publishes them.
- For variants, enter each actual size and colour combination separately. For fabric, the price is per metre. Record each roll or remnant individually, in whole centimetres, and enter the minimum cut and increment. Enter lengths still available for sale after accounting for any open orders.
- Mark cutting started before making a cut, then confirm the cut before packing. If a cut was interrupted, inspect the roll before confirming the cut or confirming that the fabric remains uncut. Record reusable offcuts separately.
- A company continues operating while it has approved Gmail accounts. Suspending the last account pauses its checkout. Platform Admin can resolve its open orders with a reason via **Open orders**. Shoppers can still view their own orders.
- Cash on delivery is handled separately per seller. The existing Rupesh coupon and Sheets export remain scoped to the main store.

Run `npm test` and `npm run build:functions`, then build the signed app with `android-merchant/build.ps1`. For the pilot, verify live Google sign-in on web and Android with an approved test Admin and two merchant accounts. Publish pieces, variants and fabric from each client. Check separate seller checkouts, PIN eligibility, saved listings sold out, cancellation before and after cutting, the Admin takeover, and retention of other cart groups. Turn the switch off to pause new marketplace sales if the pilot uncovers a release blocker.
