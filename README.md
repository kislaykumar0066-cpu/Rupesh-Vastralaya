# Rupesh Vastralaya & Shopping Mall

React, TypeScript and Vite storefront for Rupesh Vastralaya, with a Node/Express API for Supabase Auth, customer data, orders, merchant operations, and the optional Google Sheets webhook.

## Architecture

```mermaid
flowchart TD
  Visitor[Public visitor] --> Store[React storefront]
  Store --> Products[Product catalog and cart]
  Products -->|Checkout or account| AuthUI[Email/password auth UI]
  AuthUI --> API[Same-origin Express API]
  API --> SupabaseAuth[Supabase Auth]
  API --> SessionDB[(auth_sessions: opaque cookie hash + encrypted tokens)]
  API --> RoleDB[(admin_users: server-provisioned membership)]
  API -->|User access token; RLS enforced| CustomerDB[(customers / orders)]
  API -->|Admin-verified server key| MerchantOps[Merchant operations]
  API -->|Optional server-only webhook| Sheets[Google Sheets]
  Store -. cart only .-> BrowserStorage[localStorage]
  API --> Cookie[HttpOnly SameSite session cookie]
```

- Store browsing, product details, and cart use are public. Checkout and account data require a verified customer session.
- The browser uses no Supabase Auth client and stores no passwords, Supabase tokens, or roles. Its cart and non-auth storefront preferences remain in local storage; the pending checkout/account action is only a transient session-storage hint.
- The API stores random opaque session identifiers in an HttpOnly, SameSite=Strict cookie. Supabase tokens are AES-256-GCM encrypted in `auth_sessions`; cookie IDs and CSRF values are stored as hashes. New sign-ins rotate session IDs. Logout invalidates all sessions for that Supabase user.
- Admin status comes only from `admin_users`, checked by the API. User metadata, browser storage, and customer registration cannot grant it.
- Customer API calls use the authenticated user’s Supabase access token so PostgreSQL RLS restricts access by `auth.uid()`. Admin endpoints are guarded by the server-side role check.

## Requirements

- Node.js 20 or newer
- A Supabase project with email/password enabled
- A Supabase server-only secret/service-role key, used only by the API and admin provisioning script

## Local setup

1. Install dependencies and create `.env` from `.env.example`.

   ```powershell
   npm install
   Copy-Item .env.example .env
   ```

2. Fill in the server variables. `SESSION_ENCRYPTION_KEY` must decode from base64 to exactly 32 random bytes. Generate one with:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
   ```

   Do not add Supabase secrets or the Google Sheets webhook to any `VITE_*` variable. The API fails on startup if its required keys are missing; it does not fall back to demo authentication.

3. In Supabase, enable email/password sign-in and email confirmation. Set the Site URL and allowed redirect URL to `http://localhost:5173/auth/callback`. Configure production SMTP before enabling customer registration in production. Leave the standard Supabase confirmation/recovery flow redirecting to the callback. The callback accepts Supabase verification tokens in the URL fragment or a `token_hash` query and immediately removes them from browser history.

4. Run the non-destructive migration in `supabase/migrations/202612040001_auth_sessions_and_ownership.sql` using the Supabase SQL editor or your normal migration runner. It preserves existing customer/order rows, adds ownership columns and secure tables, and replaces existing `customers`/`orders` RLS policies with ownership policies. Existing customer rows are linked only when a verified email has exactly one unclaimed match; ambiguous rows remain unlinked for manual review.

5. Start the API and Vite in separate terminals:

   ```powershell
   npm run server:dev
   npm run dev
   ```

   Vite proxies `/api` to the local API. The app expects the API and browser app to share one origin.

## Provision the first admin

1. Register the intended merchant email through Supabase Auth (or the customer form), then verify that email.
2. Copy that account’s UUID from Supabase Authentication → Users.
3. With server env configured, grant its admin membership:

   ```powershell
   npm run admin:role -- <verified-auth-user-uuid> grant
   ```

4. Revoke access and invalidate that user's server sessions when needed:

   ```powershell
   npm run admin:role -- <auth-user-uuid> revoke
   ```

There is no admin self-registration or default merchant password. Keep `SUPABASE_SECRET_KEY` (or legacy `SUPABASE_SERVICE_ROLE_KEY`) out of frontend builds and public source control.

## Production deployment

- Build with `npm run build` and run the Node API with `npm start`. The Express process serves `dist` and `/api` on the same origin.
- Configure `APP_ORIGIN` and `ALLOWED_ORIGINS` to the exact HTTPS site origin. Set `NODE_ENV=production`; the session cookie then uses the `__Host-` prefix and Secure flag. If deployed behind a proxy, set `TRUST_PROXY_HOPS` to the known proxy hop count.
- Store all server environment variables in the deployment secret manager. Keep Supabase secret key and `SESSION_ENCRYPTION_KEY` server-only. Back up the encryption key securely; changing it invalidates encrypted sessions, requiring users to sign in again.
- Configure Supabase Site URL, callback redirect allowlist, email templates, and production SMTP for the deployed HTTPS origin.
- Static-only/standalone HTML hosting cannot provide secure authentication. The API must be deployed; when it is missing or misconfigured, auth-dependent operations fail closed.

## Existing integrations and records

- The storefront catalog and some dashboard-only product/settings presentation remain the project's existing client-side data model. Customer profiles, orders, and invoices use the authenticated backend. The Google Sheets webhook is now configured only as `GOOGLE_SHEET_WEBHOOK_URL` on the API; order sync is attempted after the Supabase order insert, and merchant connection tests are admin-only.
- The migration preserves database rows. Rows that cannot be safely linked by one verified email are not exposed to a customer and need operator review. Review existing table columns and Supabase grants before running the migration in a non-development environment; it assumes the existing public `customers` and `orders` tables used by this application.

## Checks

```powershell
npm run build
```

Live registration, verification email, recovery email, session refresh/expiry, RLS isolation, and Sheets delivery require a configured Supabase project, applied migration, verified SMTP/redirect configuration, and valid server secrets. The repository does not include those secrets, so those environment-dependent checks must be run after setup.
