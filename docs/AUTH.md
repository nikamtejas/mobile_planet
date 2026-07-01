# Auth & Admin — routes and how to test

This is a runbook for the authentication flows and the admin console. Everything
below works against the dev stubs (SMS + email print codes to the API server log
and, in non-production, echo them back in the JSON response as `devCode` /
`devMobileCode` / `devEmailCode`).

Base URL in dev: `http://localhost:4000` (API), `http://localhost:3000` (web).

```bash
pnpm dev                                   # runs api + web
pnpm --filter @mobile-planet/api seed      # seeds products + staff accounts (needs MONGODB_URI)
```

---

## Auth routes

| Method | Path                      | Auth   | Body                                   | Purpose |
| ------ | ------------------------- | ------ | -------------------------------------- | ------- |
| POST   | `/api/auth/register`      | –      | `{ name, email, mobile, password }`    | Create account; issues tokens; sends a code to email **and** mobile. |
| POST   | `/api/auth/login`         | –      | `{ identifier, password }`             | Password login (`identifier` = email **or** mobile). |
| POST   | `/api/auth/otp/request`   | –      | `{ mobile }`                           | Passwordless: send a login OTP. |
| POST   | `/api/auth/otp/verify`    | –      | `{ mobile, code }`                     | Passwordless: verify OTP → tokens (registers on first use). |
| POST   | `/api/auth/email/send`    | Bearer | –                                      | (Re)send the email verification code to the signed-in user. |
| POST   | `/api/auth/email/verify`  | Bearer | `{ code }`                             | Mark the signed-in user's email verified. |
| POST   | `/api/auth/mobile/send`   | Bearer | –                                      | (Re)send the mobile verification code. |
| POST   | `/api/auth/mobile/verify` | Bearer | `{ code }`                             | Mark the signed-in user's mobile verified. |
| POST   | `/api/auth/google`        | –      | `{ idToken }`                          | Google sign-in (503 until `GOOGLE_CLIENT_ID` is set). |
| POST   | `/api/auth/refresh`       | –      | `{ refreshToken }`                     | Rotate the refresh token → new token pair. |
| POST   | `/api/auth/logout`        | –      | `{ refreshToken }`                     | Revoke a refresh token (idempotent). |
| GET    | `/api/auth/me`            | Bearer | –                                      | Current user DTO. |

**Password rules:** 8–72 chars, at least one letter and one number.
**Mobile:** Indian 10-digit (6–9 lead); `+91` / `91` prefixes are accepted and normalized to E.164.

### Codes surfaced in dev
- SMS codes appear as `[SMS:console] OTP for +91… : 123456` in the API log, and as
  `devCode` / `devMobileCode` in JSON when `SMS_PROVIDER=console` (the default).
- Email codes appear as `[EMAIL:console] verification code for … : 123456`, and as
  `devCode` / `devEmailCode` when `EMAIL_PROVIDER=console` (the default).

---

## Admin routes (RBAC)

All require a `Bearer` access token whose user has the listed role. `admin` implies all.

| Path prefix               | Required role     | Console section |
| ------------------------- | ----------------- | --------------- |
| `/api/admin/dashboard`    | catalog/ops/admin | Dashboard |
| `/api/admin/catalog`      | catalog / admin   | Catalog |
| `/api/admin/reviews`      | catalog / admin   | Reviews |
| `/api/admin/coupons`      | catalog / admin   | Coupons |
| `/api/admin/cms`          | catalog / admin   | CMS |
| `/api/admin/stores`       | catalog / admin   | Stores |
| `/api/admin/orders`       | ops / admin       | Orders |
| `/api/admin/buyback`      | ops / admin       | Buyback |
| `/api/admin/users`        | admin             | Users & roles |
| `/api/admin/audit`        | admin             | Audit log |

Web console lives at `/admin` (single profile). The sidebar only shows sections
the signed-in user's role allows; each page also enforces the capability, and the
API is the final gate.

### Seeded staff accounts (log in via OTP)
| Mobile          | Roles            |
| --------------- | ---------------- |
| `+919999900000` | admin, customer  |
| `+919999900001` | catalog, customer|
| `+919999900002` | ops, customer    |

---

## Test case A — password register + verify email + mobile (curl)

```bash
BASE=http://localhost:4000

# 1) Register. Response includes accessToken + devEmailCode + devMobileCode (dev only).
REG=$(curl -s -X POST $BASE/api/auth/register -H 'content-type: application/json' \
  -d '{"name":"Alice Kumar","email":"alice@example.com","mobile":"9812345678","password":"secret123"}')
echo "$REG" | jq
TOKEN=$(echo "$REG" | jq -r .accessToken)
EMAIL_CODE=$(echo "$REG" | jq -r .devEmailCode)
MOBILE_CODE=$(echo "$REG" | jq -r .devMobileCode)

# 2) Verify email
curl -s -X POST $BASE/api/auth/email/verify -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d "{\"code\":\"$EMAIL_CODE\"}" | jq '.user.emailVerified'   # → true

# 3) Verify mobile
curl -s -X POST $BASE/api/auth/mobile/verify -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d "{\"code\":\"$MOBILE_CODE\"}" | jq '.user.mobileVerified' # → true

# 4) Log in again with password (email OR mobile as identifier)
curl -s -X POST $BASE/api/auth/login -H 'content-type: application/json' \
  -d '{"identifier":"alice@example.com","password":"secret123"}' | jq '.user'
curl -s -X POST $BASE/api/auth/login -H 'content-type: application/json' \
  -d '{"identifier":"9812345678","password":"secret123"}' | jq '.user.mobile'
```

Expected error cases:
- Duplicate email/mobile → `409 ACCOUNT_EXISTS`.
- Wrong password → `401 INVALID_CREDENTIALS` (same message whether the account is
  missing, has no password, or the password is wrong — no user enumeration).
- Weak password / bad email / bad mobile → `422 VALIDATION_ERROR` with field errors.
- Wrong verification code → `401 EMAIL_OTP_INVALID` / `OTP_INVALID`.
- Resend within 60s → `429 …_COOLDOWN`.

## Test case B — admin login (OTP) + hit an admin route

```bash
BASE=http://localhost:4000

# 1) Request an OTP for the seeded admin; grab devCode from the response/log.
OTP=$(curl -s -X POST $BASE/api/auth/otp/request -H 'content-type: application/json' \
  -d '{"mobile":"9999900000"}')
CODE=$(echo "$OTP" | jq -r .devCode)

# 2) Verify → tokens
ADMIN=$(curl -s -X POST $BASE/api/auth/otp/verify -H 'content-type: application/json' \
  -d "{\"mobile\":\"9999900000\",\"code\":\"$CODE\"}")
ADMIN_TOKEN=$(echo "$ADMIN" | jq -r .accessToken)

# 3) Admin-only route works with the admin token …
curl -s $BASE/api/admin/dashboard -H "authorization: Bearer $ADMIN_TOKEN" | jq 'keys'
curl -s "$BASE/api/admin/users" -H "authorization: Bearer $ADMIN_TOKEN" | jq '.data | length'

# 4) … but a plain customer token is rejected 403.
curl -s -o /dev/null -w '%{http_code}\n' $BASE/api/admin/users -H "authorization: Bearer $TOKEN"  # → 403
```

## Test case C — in the browser
1. `pnpm dev`, open `http://localhost:3000/login`.
2. **Sign up** tab → fill name/email/mobile/password → you land on `/account` with two
   amber "Verify your mobile / email" banners. The dev codes are pre-filled as a hint.
3. Enter each code → **Verify**; the banner disappears and the field shows a ✓.
4. Log out, use the **Log in** tab with email-or-mobile + password. "Log in with OTP"
   still works as a passwordless option.
5. Admin console: log in as `+919999900000` (OTP), then the shield icon in the header
   (or the "Admin console" card on `/account`) opens `/admin`.

---

## Automated tests

```bash
pnpm --filter @mobile-planet/api test                 # unit (22)
pnpm --filter @mobile-planet/api test:integration     # integration incl. auth + password + RBAC (27)
```

> First integration run downloads a MongoDB binary (mongodb-memory-server). If two
> test files race on that download you can see an ENOENT/`stop` error — re-run, or
> add `--fileParallelism=false`, once the binary is cached.
