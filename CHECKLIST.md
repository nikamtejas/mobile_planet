# Go-live checklist — Mobile Planet

Last verified: 2026-07-02 (branch `feat/admin-profile-and-password-auth`).
Everything in **Must do before launch** blocks the launch; the rest is strongly recommended
within the first week.

---

## 1. Third-party accounts needed

| Service | Used for | Plan needed | Where the keys go |
|---|---|---|---|
| **MongoDB Atlas** | Production database | M10+ (enables continuous backups) | `MONGODB_URI` (API) |
| **Cloudinary** | Image CDN + admin uploads | Free tier OK to start | `CLOUDINARY_*` (API) |
| **Razorpay** | Online payments | Live keys after KYC | `RAZORPAY_*` (API) |
| **MSG91** | OTP + transactional SMS (India, DLT) | DLT-registered sender + approved templates | `MSG91_*` (API) |
| SMTP (Gmail app-password / Resend) | Email verification codes | — | `EMAIL_*` (API) |
| Google Cloud Console | Google login (optional) | OAuth client ID | `GOOGLE_CLIENT_ID` (API) |
| **Sentry** | Error tracking (API + web) | Free tier OK | `SENTRY_DSN` (API), `NEXT_PUBLIC_SENTRY_DSN` (web) |
| Plausible **or** GA4 | Analytics + conversion events | — | `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` / `NEXT_PUBLIC_GA_ID` (web) |
| Hosting: Vercel (web) + Render/Railway (API), or equivalent | Staging + production | — | Deploy hooks in GitHub environment secrets |
| Domain + DNS | mobileplanet.in (or chosen domain) | — | Hosting provider |

## 2. Environment variables

Authoritative templates: `apps/api/.env.example` and `apps/web/.env.example`
(both regenerated 2026-07-02 to match the validated env contract in
`apps/api/src/config/env.ts`).

### API — must set in production

- `NODE_ENV=production`
- `MONGODB_URI` — Atlas connection string
- `CORS_ORIGIN` — comma-separated web origins, e.g. `https://mobileplanet.in,https://www.mobileplanet.in`
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` — `openssl rand -hex 32` each, **different values**
- `SMS_PROVIDER=msg91` + `MSG91_AUTH_KEY`, `MSG91_SENDER_ID`, `MSG91_OTP_TEMPLATE_ID`
  (until DLT approval completes, OTP login will not work in production — `console` provider only logs)
- `EMAIL_PROVIDER=smtp` + `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (live keys), `RAZORPAY_WEBHOOK_SECRET`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `STORE_LEGAL_NAME`, `STORE_GSTIN`, `STORE_ADDRESS`, `STORE_CONTACT` — **real registered values**
  (current defaults are placeholders and print on GST invoices)
- `SENTRY_DSN`
- `ADMIN_SETUP_KEY` — set temporarily to create the first admin via `/admin-setup`,
  then **unset it** (feature disables itself when unset)

### Web — must set at build time (they are inlined into the bundle)

- `NEXT_PUBLIC_API_BASE_URL` — public API origin, e.g. `https://api.mobileplanet.in`
- `NEXT_PUBLIC_SITE_URL` — canonical site URL (sitemap/robots/OG)
- `NEXT_PUBLIC_WHATSAPP_NUMBER`
- `NEXT_PUBLIC_SENTRY_DSN`
- `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` **or** `NEXT_PUBLIC_GA_ID` (conversion events
  `add_to_cart`, `begin_checkout`, `purchase`, `buyback_quote` fire automatically)

## 3. Must do before launch

1. **Razorpay webhook**: in the Razorpay dashboard add
   `https://<api-host>/api/payments/razorpay/webhook` with events `payment.captured`
   and `order.paid`, and set the same secret as `RAZORPAY_WEBHOOK_SECRET`.
   Online-payment fulfilment happens **only** via this webhook.
2. **First admin**: deploy with `ADMIN_SETUP_KEY` set → visit `/admin-setup` → create the
   admin account → remove the env var and redeploy.
3. **Seed / import catalog**: `pnpm --filter @mobile-planet/api seed` (sample data) or
   the admin CSV import at `/admin/catalog`.
4. **GitHub environments**: create `staging` and `production` environments;
   add secrets `WEB_DEPLOY_HOOK_URL`, `API_DEPLOY_HOOK_URL` and variables
   `STAGING_WEB_URL`, `STAGING_API_URL`, `PROD_WEB_URL`, `PROD_API_URL` to each.
   Add **required reviewers** on `production` (that is the manual release gate).
5. **Backups**: Atlas M10+ → enable continuous cloud backup (primary). Also schedule
   `scripts/backup-mongo.sh` (mongodump + retention + dry-run restore verification)
   via cron on any box with network access to the cluster:
   `30 2 * * * MONGODB_URI="…" /path/to/scripts/backup-mongo.sh /var/backups/mongo 14`
6. **DNS/TLS**: apex + `www` → web host; `api.` → API host. HSTS is already sent by
   both apps — make sure TLS works before pointing DNS.
7. **Invoices volume**: the API writes PDF invoices to `INVOICE_DIR` (local disk) at
   fulfilment time and serves them from there — they are **not** regenerated if the
   file disappears. On ephemeral hosts (Render/Railway), attach a persistent disk
   mounted at `INVOICE_DIR`.
8. **Rate limits**: defaults are 100 req/min global per IP and 30 req/10 min on
   `/api/auth/*`. If the site sits behind a proxy/CDN, set Express `trust proxy`
   appropriately at the platform level so limits key on the real client IP.

## 4. Deploy / rollback

- **Staging**: every push to `main` → CI (`ci.yml`: typecheck, lint, unit + integration
  tests, both production builds, `pnpm audit --prod --audit-level high`) → `deploy.yml`
  triggers staging deploy hooks and polls `/health` until healthy.
- **Production**: publish a GitHub Release (or run the Deploy workflow manually with
  `environment: production`). Required reviewers on the `production` environment act
  as the approval gate.

### Rollback

1. **Web/API code**: redeploy the previous release from your hosting provider's UI
   (both Vercel and Render keep prior builds — "Rollback to this deploy"), or
   `git revert` the offending commit and let the pipeline redeploy. The API is
   stateless — any previous image can be restored safely.
2. **Database**: restore from Atlas point-in-time backup, or
   `mongorestore --uri="$MONGODB_URI" --archive=backups/mobile_planet-<stamp>.archive.gz --gzip --drop`.
   Schema changes are additive (Mongoose, no destructive migrations), so old code
   runs against new data; restore the DB only for data corruption, not for code bugs.
3. **Kill-switches**: unset `RAZORPAY_KEY_ID`/`KEY_SECRET` → checkout falls back to
   COD-only (site keeps selling). Unset `NEXT_PUBLIC_SENTRY_DSN`/analytics vars →
   those integrations turn off cleanly.

## 5. Verified state (2026-07-02, local production builds)

- **Lighthouse mobile** (Moto G Power emulation, slow-4G + 4× CPU DevTools throttling):
  home / PLP / PDP = **perf 100 / 100 / 100**, LCP 1.4–1.5 s, CLS 0, TBT ≤ 30 ms.
  Default *simulated* (Lantern) method: perf 91 / 84 / 86 — the shortfall is a known
  Lantern artifact: it charges the `display: optional` webfont against text-LCP even
  though paint is never blocked (observed LCP ≈ 0.1 s). Accessibility **100**,
  SEO **100**, Best-practices 96 (remaining flag = no HTTPS on localhost) on all three.
- **Bundle**: 103 kB shared first-load JS; heaviest route (PDP) 128 kB. three.js loads
  only as an async chunk after first user interaction on capable devices.
- **Load test** (`scripts/load-checkout.mjs`, browse → PDP → cart → serviceability):
  50 concurrent × 10 iterations = 2,500 requests, **0 failures**, ~2,400 req/s local,
  p99 ≤ 76 ms per endpoint.
- **Security**: helmet + strict CORS + global and auth rate limits; zod validation on
  every input-taking route; webhook HMAC verified over the raw body before any
  fulfilment; all `/api/admin/*` routers behind `requireAuth + requireRole`; orders
  scoped to the token's user id; `pnpm audit --prod` clean (transitive `postcss`/`uuid`
  advisories patched via `pnpm-workspace.yaml` overrides); client bundle contains no
  secrets (grep-verified).
- **Tests**: 22 unit + API integration suite green; lint + typecheck clean.
