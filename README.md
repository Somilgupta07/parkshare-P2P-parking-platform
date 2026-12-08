# ParkShare: Peer-to-Peer Parking Marketplace

![Node](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-PostGIS-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)

ParkShare is a two-sided marketplace, like "Airbnb for parking". **Hosts** list unused parking spaces, **Seekers** search on a map, book and pay, and **Admins** verify hosts, approve listings and pay hosts out. The platform keeps a commission on every booking.

> **Status:** working web MVP. The whole journey works end to end: host ID verification, listing, admin approval, map search, booking with a 10-minute hold, payment (Razorpay or built-in test mode), QR ticket, check-in, review and host payout.
> Verified with 23 unit tests and a 25-step end-to-end smoke test.

---

## Table of contents

1. [Features](#1-features)
2. [Quick start](#2-quick-start)
3. [Tech stack and architecture](#3-tech-stack-and-architecture)
4. [How it works (user guides)](#4-how-it-works-user-guides)
5. [Host ID verification (KYC)](#5-host-id-verification-kyc)
6. [Business rules](#6-business-rules)
7. [Project structure](#7-project-structure)
8. [Environment variables](#8-environment-variables)
9. [API overview](#9-api-overview)
10. [Authentication and security](#10-authentication-and-security)
11. [Database](#11-database)
12. [Testing](#12-testing)
13. [Payments (Razorpay)](#13-payments-razorpay)
14. [Deployment](#14-deployment)
15. [Git and team workflow](#15-git-and-team-workflow)
16. [Troubleshooting](#16-troubleshooting)
17. [Limitations and roadmap](#17-limitations-and-roadmap)
18. [Documentation index](#18-documentation-index)

---

## 1. Features

| Area                     | What is included                                                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Accounts**             | Phone + OTP login, JWT access tokens, rotating refresh tokens, roles (seeker, host, admin)                                               |
| **Host ID verification** | Hosts submit a government ID; an admin reviews it; listings cannot go live until the host is verified                                    |
| **Listings**             | Create and edit, map location picker, up to 8 photos, hourly / daily / monthly prices, amenities, vehicle types, activate and deactivate |
| **Availability**         | Weekly opening hours and days off, evaluated in the listing's timezone                                                                   |
| **Search**               | Radius search on a map (OpenStreetMap), filters for price, vehicle, amenities and "free at my time", sort by distance, price or rating   |
| **Booking**              | 10-minute slot hold, double booking impossible (database constraint), automatic expiry of unpaid bookings                                |
| **Payments**             | Razorpay Checkout, signature verification, webhook, automatic refunds, and a **test mode with no keys needed**                           |
| **Check-in**             | QR ticket for the seeker; the host scans it with the camera or types the code                                                            |
| **Cancellation**         | Full refund if cancelled at least 2 hours before the start                                                                               |
| **Reviews**              | Ratings and comments after a completed booking, listing rating updates automatically                                                     |
| **Host dashboard**       | Earnings, upcoming bookings, payouts, ID status, check-in box                                                                            |
| **Admin panel**          | Stats, users (block / unblock), ID checks, listing approval, bookings, payouts ledger, audit log                                         |
| **Notifications**        | SMS through Twilio (or logged to the console in development)                                                                             |
| **Operations**           | Docker Compose, GitHub Actions CI, Swagger API docs, health check, rate limiting, structured logs                                        |

## 2. Quick start

### Prerequisites

- [Git](https://git-scm.com/downloads)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (start it and wait until it says running)
- Node.js 20+ is only needed for `npm test`, `npm run smoke` and the manual (non-Docker) mode

### Run with Docker (recommended)

```bash
git clone https://github.com/Somilgupta07/parkshare-P2P-parking-platform.git
cd parkshare-P2P-parking-platform
cp server/.env.example server/.env        # Windows PowerShell: copy server\.env.example server\.env
docker compose up --build
```

Wait until the logs show `API running on http://localhost:4000`. Migrations and demo data are created automatically. Next time, start it in the background with:

```bash
docker compose up -d
```

| What               | URL                                                        |
| ------------------ | ---------------------------------------------------------- |
| **Website**        | http://localhost:5173                                      |
| Health check       | http://localhost:4000/health (should show `"status":"ok"`) |
| API docs (Swagger) | http://localhost:4000/api/docs                             |

Port 4000 alone shows a "not found" message. That is normal: it is the API, not a web page.

### Log in (development)

With `OTP_DEV_ECHO=true` the OTP is shown on the login screen and printed in the server logs, so no SMS is needed.

| Role   | Phone           | Notes                                           |
| ------ | --------------- | ----------------------------------------------- |
| Admin  | `+919999999999` | Opens the **Admin** menu                        |
| Host   | `+919000000001` | Already ID-verified, so it can list immediately |
| Seeker | `+919000000002` | Books parking                                   |

Any other phone number creates a new account. A new **host** must submit an ID first (see [section 5](#5-host-id-verification-kyc)).

### Try the full flow (about 5 minutes)

1. **Host** (`+919000000001`): **Host > Add parking space**, click the map, set a price, upload a photo, create.
2. **Admin** (`+919999999999`, in a private window): **Admin > Listings > pending > Approve**.
3. **Seeker** (`+919000000002`): search on the home page, open the spot, choose a start and an end time, **Reserve and pay**.
4. Click **Pay (test mode)**. The booking is confirmed and a **QR code** appears.
5. **Host**: **Host > Check in a guest**, scan or paste the code, then **Mark completed**.
6. **Seeker**: leave a review. **Host**: dashboard shows earnings. **Admin**: **Payouts > Mark paid**.

### Check that everything works

With the stack running, open a **second** terminal in the project folder:

```bash
npm run install:all     # first time only
npm test                # 23 unit tests
npm run smoke           # 25-step end-to-end API test, ends with ALL CHECKS PASSED
```

### Daily commands

| Goal                              | Command                                                   |
| --------------------------------- | --------------------------------------------------------- |
| Start (keeps data)                | `docker compose up -d`                                    |
| Stop (keeps data)                 | `docker compose stop`                                     |
| Server logs                       | `docker compose logs server --tail 50`                    |
| Restart the API                   | `docker compose restart server`                           |
| Full reset (deletes the database) | `docker compose down -v` then `docker compose up --build` |

### Run without Docker for the apps (optional)

Only the database and Redis run in Docker. Needs Node.js 20+.

```bash
docker compose up db redis -d
npm run install:all
npm run migrate          # create tables
npm run seed             # demo data
npm run dev:server       # terminal 1, port 4000
npm run dev:client       # terminal 2, port 5173
```

If you also started the Docker `server` and `client` containers, stop them first (`docker compose stop server client`) so the ports do not clash.

## 3. Tech stack and architecture

| Layer          | Technology                                                                               |
| -------------- | ---------------------------------------------------------------------------------------- |
| Frontend       | React 18, Vite, React Router, Axios, Leaflet (OpenStreetMap), qrcode.react, html5-qrcode |
| Backend        | Node.js 20, Express 4, Zod (validation), Pino (logging), Helmet, Multer                  |
| Database       | PostgreSQL 16 + PostGIS                                                                  |
| Cache and jobs | Redis 7 (OTP storage, search cache, job lock, block flags)                               |
| Payments       | Razorpay (Checkout, webhook, refunds) with a built-in test mode                          |
| SMS            | Twilio                                                                                   |
| Photos         | Cloudinary in production, local disk in development                                      |
| DevOps         | Docker Compose, GitHub Actions, Render + Vercel                                          |

```mermaid
flowchart TD
  A[Seeker / Host / Admin<br/>React web app] -->|HTTPS /api| B[Express API<br/>modular monolith]
  B --> C[(PostgreSQL + PostGIS)]
  B --> D[(Redis)]
  B <--> E[Razorpay]
  B --> F[Twilio SMS]
  B --> G[Cloudinary photos]
  B --> J[Background job<br/>expire holds, auto-complete]
```

The API is a **modular monolith**: one deployable app with one folder per feature in `server/src/modules`. It can be split into services later if needed. More diagrams (ER diagram, booking sequence, state machine) are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## 4. How it works (user guides)

### Seeker (driver)

1. **Search** on the home page by city or GPS, then filter by radius, price, vehicle, amenities and time.
2. **Open a listing**: photos, hours, reviews, live price estimate.
3. **Reserve**: the slot is held for 10 minutes while you pay.
4. **Pay**: Razorpay Checkout, or **Pay (test mode)** when no keys are set.
5. **Arrive**: show the QR code (it has a directions button).
6. **Afterwards**: review the stay. Cancel any time before the start; refund rules are in [section 6](#6-business-rules).

### Host (space owner)

1. Sign up as a host and **submit your ID** (**Host > ID verification**).
2. **Add a parking space**: map pin, photos, prices, amenities, vehicle types. Then set **opening hours and days off**.
3. Wait for **admin approval**. A rejected listing shows the reason; edit it and it returns to review.
4. When a guest arrives, **Check in a guest** (scan the QR or type the code), then **Mark completed**.
5. Follow **earnings and payouts** on the dashboard.
6. Use **Deactivate** to hide an approved listing without losing it.

### Admin

Admins are not created through signup. Make one with `npm run make-admin -- +91XXXXXXXXXX` (or the seeded `+919999999999` in development). After login the **Admin** menu has these tabs:

| Tab           | What you do                                                                         |
| ------------- | ----------------------------------------------------------------------------------- |
| **Dashboard** | Totals: users, hosts, blocked users, ID checks pending, listings, bookings, revenue |
| **Users**     | Search, filter, **block / unblock** (a block takes effect immediately)              |
| **ID checks** | View each host's ID document, **approve or reject** it                              |
| **Listings**  | **Approve or reject** listings (needs a verified host; a rejection needs a reason)  |
| **Bookings**  | Read-only list of all bookings                                                      |
| **Payouts**   | Send the money by UPI or bank, then **Mark paid** with the reference                |

Every admin action is written to the `admin_audit_logs` table.

## 5. Host ID verification (KYC)

Every host must prove who they are before a parking space can go live.

```mermaid
flowchart LR
  A[Host submits ID] --> B{Admin reviews}
  B -->|Approve| C[Host verified]
  B -->|Reject + reason| D[Host uploads again]
  C --> E[Admin can approve listings]
```

1. **Host**: **Host > ID verification** (`/host/verify`). Choose the ID type (Aadhaar, PAN, driving licence, voter ID or passport), enter the name on the ID and the **last 4 characters** of the number, upload a photo or PDF (JPG, PNG, WebP or PDF, max 3 MB).
2. Until an ID is submitted, the host **cannot create a listing** (`KYC_REQUIRED`). After submitting (status _pending_) listings can be created but stay hidden.
3. **Admin**: **Admin > ID checks** (`/admin/kyc`). Open **View document**, compare the name and type, then **Approve** or **Reject** (a reason is required to reject). The host gets an SMS.
4. An admin **cannot approve a listing** while its host is unverified. The Approve button is disabled and the API refuses too.

How the document is protected:

- It is stored privately in the database, never as a public file, so there is no URL to it. Only an admin can fetch it, through an authenticated endpoint with `Cache-Control: no-store`.
- Every document view by an admin is written to the audit log.
- The real file type is detected from the file's first bytes, so a disguised file (for example a script renamed to `.png`) is rejected.
- The full ID number is never collected, only the last 4 characters. For Aadhaar ask for a masked copy.
- Before a real launch, add a retention rule (delete the file after verification) and a privacy policy.

## 6. Business rules

| Rule                                   | Value                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Payment hold on a new booking          | 10 minutes, then status becomes `EXPIRED`                                             |
| Booking length                         | 1 hour minimum, 30 days maximum                                                       |
| Price                                  | The cheaper of (hours x hourly price) and (days x daily price)                        |
| Platform commission                    | 12% by default (`COMMISSION_PERCENT`)                                                 |
| Host payout                            | Booking amount minus commission, recorded as a pending payout                         |
| Check-in window                        | Opens 15 minutes before the start and closes at the end time                          |
| Cancellation                           | Full refund if at least 2 hours before the start, otherwise no refund                 |
| Late payment (after the hold expired)  | Refunded automatically                                                                |
| Opening hours                          | Checked every 30 minutes in the listing timezone (`TIMEZONE`, default `Asia/Kolkata`) |
| One booking per listing per time range | A host with several spaces creates several listings                                   |
| Listing review                         | Needs a verified host and admin approval before it appears in search                  |

Booking status flow: `PENDING` -> `CONFIRMED` -> `CHECKED_IN` -> `COMPLETED`, or `PENDING` -> `EXPIRED`, or `PENDING / CONFIRMED` -> `CANCELLED`.

## 7. Project structure

```
parkshare/
├── docker-compose.yml           db, redis, server, client
├── package.json                 root scripts
├── render.yaml                  optional Render blueprint
├── .github/workflows/ci.yml     CI: migrate, seed, tests, smoke test, client build
├── docs/                        architecture, deployment, test cases, checklist, GitHub guide
├── server/
│   ├── Dockerfile
│   ├── .env.example
│   ├── scripts/smoke.mjs        end-to-end API smoke test
│   ├── test/                    unit tests
│   └── src/
│       ├── index.js             server start, graceful shutdown, jobs
│       ├── app.js               middleware, health, docs, webhook, routes
│       ├── routes.js            mounts all modules under /api/v1
│       ├── config/              env (validated), db, redis, logger, swagger
│       ├── middleware/          auth, validate, rateLimit, error
│       ├── utils/               ApiError, crypto, tokens, sms, notify, razorpay, pagination
│       ├── jobs/                every-minute expiry of unpaid bookings
│       ├── db/                  migrate.js, seed.js, make-admin.js, migrations/001-003
│       └── modules/
│           ├── auth/            OTP login, refresh, logout
│           ├── users/           profile, become host
│           ├── kyc/             host ID submission, private document handling
│           ├── listings/        CRUD, availability rules, public detail
│           ├── uploads/         photo upload (Cloudinary or local disk)
│           ├── search/          PostGIS radius search + Redis cache
│           ├── bookings/        pricing rules, booking, cancel, QR check-in
│           ├── payments/        Razorpay verify + webhook, test-mode pay
│           ├── reviews/         create and list, updates listing rating
│           ├── host/            dashboard, host bookings, payouts, check-in
│           └── admin/           stats, users, ID review, listings, bookings, payouts
└── client/
    ├── vercel.json              proxies /api to the API in production
    └── src/
        ├── api/client.js        axios with automatic token refresh
        ├── context/             AuthContext (user, login, logout, becomeHost)
        ├── components/          Layout, ProtectedRoute, Maps, ListingCard, QrScanner, Table
        └── pages/               Home, ListingDetail, MyBookings, BookingDetail, Login,
                                 host/ (dashboard, listings, form, verify), admin/ (7 tabs)
```

## 8. Environment variables

Set in `server/.env` (copy from `server/.env.example`). The server validates them on startup and exits with a clear message if something is wrong.

| Variable                                                                 | Default                  | Description                                                       |
| ------------------------------------------------------------------------ | ------------------------ | ----------------------------------------------------------------- |
| `NODE_ENV`                                                               | `development`            | `development`, `test` or `production`                             |
| `PORT`                                                                   | `4000`                   | API port                                                          |
| `DATABASE_URL`                                                           | none                     | PostgreSQL connection string                                      |
| `REDIS_URL`                                                              | `redis://localhost:6379` | Redis connection string                                           |
| `JWT_ACCESS_SECRET`                                                      | none                     | At least 32 characters                                            |
| `ACCESS_TOKEN_TTL`                                                       | `15m`                    | Access token lifetime                                             |
| `REFRESH_TOKEN_DAYS`                                                     | `30`                     | Refresh token lifetime in days                                    |
| `OTP_SECRET`                                                             | none                     | At least 16 characters, used to hash OTPs                         |
| `OTP_TTL_SECONDS`                                                        | `300`                    | OTP validity                                                      |
| `OTP_DEV_ECHO`                                                           | `false`                  | Shows the OTP in the API response. **Ignored in production**      |
| `SMS_PROVIDER`                                                           | `console`                | `console` logs the OTP; `twilio` sends real SMS                   |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM`               | empty                    | Needed when `SMS_PROVIDER=twilio`                                 |
| `CLIENT_URL`                                                             | `http://localhost:5173`  | Allowed frontend origin(s), comma separated (CORS)                |
| `COOKIE_SAMESITE`                                                        | `lax`                    | `none` only when frontend and API are on different sites (HTTPS)  |
| `TRUST_PROXY`                                                            | `1`                      | Reverse proxies in front of the API (`2` behind Vercel + Render)  |
| `ADMIN_PHONE`                                                            | `+919999999999`          | Phone of the seeded admin                                         |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`                                | empty                    | Leave empty for **test mode** (no real money)                     |
| `RAZORPAY_WEBHOOK_SECRET`                                                | empty                    | Secret set on the Razorpay webhook                                |
| `COMMISSION_PERCENT`                                                     | `12`                     | Platform commission per booking                                   |
| `TIMEZONE`                                                               | `Asia/Kolkata`           | Timezone for evaluating opening hours                             |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | empty                    | Set all three to store photos on Cloudinary instead of local disk |

Client (`client/.env`): `VITE_API_URL` is empty in development (Vite proxies `/api`). Leave it empty in production too when using the Vercel proxy in `client/vercel.json`.

> Never commit `.env` files. Only `.env.example` is tracked in Git.

Generate a strong secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## 9. API overview

Base URL `/api/v1`. Interactive docs with every endpoint: `/api/docs`.

| Area     | Method and path                                                         | Access                   | Description                                                          |
| -------- | ----------------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------- |
| Auth     | `POST /auth/request-otp`                                                | Public                   | Send OTP                                                             |
|          | `POST /auth/verify-otp`                                                 | Public                   | Verify OTP, get tokens                                               |
|          | `POST /auth/refresh`, `POST /auth/logout`                               | Cookie                   | Rotate or revoke refresh token                                       |
|          | `GET /auth/me`                                                          | Logged in                | Current user                                                         |
| Users    | `GET / PATCH /users/me`                                                 | Logged in                | View or update profile                                               |
|          | `POST /users/me/become-host`                                            | Logged in                | Add the host role                                                    |
| ID check | `GET /kyc/me`                                                           | Host                     | My verification status                                               |
|          | `POST /kyc`                                                             | Host                     | Submit ID (multipart: `docType`, `fullName`, `idLast4`, `document`)  |
| Listings | `POST /listings`                                                        | Verified-or-pending host | Create (starts `pending`)                                            |
|          | `GET /listings/mine`                                                    | Host                     | My listings                                                          |
|          | `GET /listings/:id`                                                     | Public / owner           | Detail (approved only for the public)                                |
|          | `PATCH /listings/:id`, `PATCH /listings/:id/active`                     | Owner                    | Edit, deactivate or activate                                         |
|          | `GET / PUT /listings/:id/availability`                                  | Public / owner           | Opening hours and days off                                           |
|          | `GET /listings/:id/reviews`                                             | Public                   | Reviews                                                              |
|          | `POST /uploads`                                                         | Host                     | Upload up to 8 photos                                                |
| Search   | `GET /search`                                                           | Public                   | `lat, lng, radiusKm, maxPrice, vehicle, amenities, start, end, sort` |
| Bookings | `POST /bookings`                                                        | Logged in                | Reserve a slot (10-minute hold)                                      |
|          | `GET /bookings/mine`, `GET /bookings/:id`                               | Logged in                | List, detail with QR token                                           |
|          | `POST /bookings/:id/cancel`                                             | Seeker                   | Cancel (refund rules apply)                                          |
|          | `POST /bookings/:id/review`                                             | Seeker                   | Review a completed booking                                           |
| Payments | `POST /payments/verify`                                                 | Seeker                   | Confirm a Razorpay payment                                           |
|          | `POST /payments/mock-pay`                                               | Seeker                   | **Test mode only**                                                   |
|          | `POST /payments/webhook`                                                | Razorpay                 | `payment.captured` (signature verified)                              |
| Host     | `GET /host/dashboard`, `/host/bookings`, `/host/payouts`                | Host                     | Earnings, bookings, payouts                                          |
|          | `POST /host/checkin`                                                    | Host                     | Check in with the QR code                                            |
|          | `POST /host/bookings/:id/complete`                                      | Host                     | Mark completed                                                       |
| Admin    | `GET /admin/stats`                                                      | Admin                    | Dashboard counts                                                     |
|          | `GET /admin/users`, `PATCH /admin/users/:id/status`                     | Admin                    | Users, block / unblock                                               |
|          | `GET /admin/kyc`, `GET /admin/kyc/:id/document`, `PATCH /admin/kyc/:id` | Admin                    | ID queue, private document, approve / reject                         |
|          | `GET /admin/listings`, `PATCH /admin/listings/:id/status`               | Admin                    | Listings, approve / reject                                           |
|          | `GET /admin/bookings`                                                   | Admin                    | All bookings                                                         |
|          | `GET /admin/payouts`, `PATCH /admin/payouts/:id`                        | Admin                    | Payout ledger, mark paid with reference                              |
| System   | `GET /health`                                                           | Public                   | Database and Redis status                                            |

**Response format**

```json
{ "success": true, "data": {}, "meta": { "total": 40, "page": 1, "limit": 20, "pages": 2 } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Invalid request data", "details": [] } }
```

## 10. Authentication and security

- **OTP login:** 6-digit OTP stored in Redis as an HMAC with a 5-minute lifetime, 60-second cooldown, at most 5 requests per hour per phone and 5 wrong attempts before lockout.
- **Tokens:** short-lived JWT access token (15 minutes) plus a rotating refresh token in an httpOnly cookie, stored hashed in the database. Reusing an old refresh token revokes all sessions of that user.
- **Roles:** `seeker`, `host`, `admin`, checked on the server for every protected route. Owners can only edit their own listings.
- **Instant blocking:** blocking a user sets a Redis flag and revokes their refresh tokens.
- **Input safety:** Zod validation on every request, parameterized SQL everywhere, Helmet headers, CORS allow-list, rate limiting (300 requests per 15 minutes for the API, 30 for auth).
- **Payments:** Razorpay signatures verified for checkout and webhook; confirmation is idempotent; QR tokens are HMAC-signed.
- **Uploads:** photos limited to JPG, PNG and WebP (5 MB); ID documents are private (see [section 5](#5-host-id-verification-kyc)).
- **Audit trail:** all admin actions, including ID document views, are logged.

## 11. Database

PostgreSQL with PostGIS. Schema in `server/src/db/migrations/`, applied automatically on server start.

| Migration                 | Content                                                                                                                                                         |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `001_init.sql`            | users, refresh tokens, listings (GIST index on location), availability, blackout dates, bookings (no-overlap constraint), payments, payouts, reviews, audit log |
| `002_payout_tracking.sql` | payout paid date and reference                                                                                                                                  |
| `003_kyc.sql`             | ID verification submissions (private document storage)                                                                                                          |

- Bookings have an **exclusion constraint** that makes double booking impossible for a listing and time range.
- Never edit an applied migration. Add `004_name.sql` and run `npm run migrate`.
- Make someone an admin: `npm run make-admin -- +91XXXXXXXXXX`.
- Demo data comes from `npm run seed` (do not run it in production).

## 12. Testing

```bash
npm test         # 23 unit tests: pricing, availability, input rules, file type detection, crypto
npm run smoke    # 25-step end-to-end flow against a running server
```

The smoke test covers: login for three roles, role checks, the ID verification flow (including a disguised file and admin-only document access), listing approval, search, booking, the double-booking block, payment, QR check-in, completion, review, host earnings and admin payouts. It needs the stack running with `OTP_DEV_ECHO=true` and no Razorpay keys.

GitHub Actions (`.github/workflows/ci.yml`) runs migrations, seed, unit tests, the smoke test and the client build on every push and pull request. Manual test cases (50) are in [`docs/TEST_CASES.md`](docs/TEST_CASES.md).

## 13. Payments (Razorpay)

**Test mode (default):** with no Razorpay keys the booking page shows **Pay (test mode)**. No real money moves. This is disabled in production.

**Live or Razorpay test keys:**

1. Create a Razorpay account and copy the Key ID and Key Secret.
2. Put them in `server/.env` as `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. The test button disappears and real Checkout opens.
3. In the Razorpay dashboard add a webhook with URL `https://<your-api>/api/v1/payments/webhook`, event `payment.captured`, and a secret. Put the same secret in `RAZORPAY_WEBHOOK_SECRET`.
4. Pay with a Razorpay test card or UPI and check the booking becomes `CONFIRMED`. Confirmation happens through both the browser callback and the webhook, and it is idempotent.

**Payouts:** each confirmed booking creates a pending payout (amount minus commission). An admin transfers the money by UPI or bank and marks it **paid** with a reference in **Admin > Payouts**. The host sees the status on their dashboard. Automatic transfers (Razorpay Route) are future work.

## 14. Deployment

Full guide: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). Suggested free setup:

| Part     | Where                                                                                        |
| -------- | -------------------------------------------------------------------------------------------- |
| Website  | Vercel (`client/vercel.json` forwards `/api` to the API; replace the placeholder host first) |
| API      | Render (`render.yaml` blueprint or manual)                                                   |
| Database | Neon or Supabase (PostgreSQL with PostGIS)                                                   |
| Redis    | Upstash or Render Key Value                                                                  |
| Photos   | Cloudinary                                                                                   |
| SMS      | Twilio                                                                                       |

Production checklist:

- [ ] `NODE_ENV=production` and strong `JWT_ACCESS_SECRET` and `OTP_SECRET` (OTP echo is always off in production)
- [ ] `SMS_PROVIDER=twilio` with credentials (or read OTPs in the server logs for a demo)
- [ ] `CLIENT_URL` set to the real website; `TRUST_PROXY=2` behind Vercel + Render
- [ ] Do **not** run the demo seed; create your admin with `npm run make-admin -- +91XXXXXXXXXX`
- [ ] Cloudinary configured (Render's disk is not permanent)
- [ ] Razorpay keys and webhook configured
- [ ] HTTPS everywhere and database backups
- [ ] ID document retention rule and privacy policy

## 15. Git and team workflow

Push the project to GitHub: see [`docs/GITHUB_SETUP.md`](docs/GITHUB_SETUP.md).

```bash
git status                        # server/.env and node_modules must NOT be listed
git add .
git commit -m "feat: describe your change"
git pull --rebase origin main     # avoids the "rejected, fetch first" error
git push
```

- **Branches:** `main` (protected) <- `dev` <- `feat/<name>`. One review per pull request, CI must be green.
- **Commit messages:** `feat:`, `fix:`, `docs:`, `chore:`.
- **New backend module:** create `server/src/modules/<name>/` with routes, service and schema files, mount it in `server/src/routes.js`, protect it with `authenticate` and `authorize('role')`, validate with `validate({ body: schema })`, throw `ApiError` for errors, and document the endpoints in `server/src/config/swagger.js`.
- **New frontend page:** add it in `client/src/App.jsx`, use `api` from `client/src/api/client.js` (token refresh is automatic) and `<ProtectedRoute roles={['host']} />` to guard it.
- **Database changes:** a new migration file only; never edit an applied one.

## 16. Troubleshooting

| Problem                                        | Fix                                                                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `fetch failed` or the site will not load       | Docker was restarted and containers stopped. Run `docker compose up -d`, wait 20 seconds, then `docker compose restart server` |
| "Cannot connect to the Docker daemon"          | Start Docker Desktop first                                                                                                     |
| `database not ready` repeats in the server log | Postgres is not running. `docker compose up -d`, then `docker compose restart server`                                          |
| `Invalid environment variables`                | `server/.env` is missing lines. Copy `server/.env.example` over it                                                             |
| Port already in use (4000, 5173, 5432, 6379)   | Close the other program or run `docker compose down` then `up -d`                                                              |
| "Too many requests" or "wait 60 seconds"       | Rate limit from repeated tests: `docker compose exec redis redis-cli FLUSHALL`                                                 |
| Port 4000 shows `Route not found: GET /`       | Normal. Open http://localhost:5173 for the website                                                                             |
| ID checks tab is empty                         | No host has submitted an ID. The seeded demo host is already verified. Use a new phone number                                  |
| Camera scanner will not open                   | Browsers allow the camera only on HTTPS or localhost, and you must allow access. You can type the code instead                 |
| Map is grey                                    | The map tiles need internet access                                                                                             |
| Photos vanish after a deploy                   | Configure Cloudinary (Render's disk is wiped on deploy)                                                                        |
| `Slot already booked` (409)                    | Expected: the time overlaps another active booking                                                                             |
| Push rejected, "fetch first"                   | `git pull --rebase origin main`, then `git push`                                                                               |
| `extension "postgis" is not available`         | Use the `postgis/postgis` image or a Postgres host with PostGIS (Neon, Supabase)                                               |

## 17. Limitations and roadmap

**Current limitations**

- One booking per listing per time range (a host with several spaces creates several listings).
- Money is not transferred to hosts automatically; an admin sends it and records the reference.
- ID verification is manual (nothing checks the ID against a government database).
- Search uses city presets or GPS; typing an address is not supported yet.
- Monthly price is stored, but booking is hourly and daily only.
- Admin rights are read from the login token, so a role change can take up to 15 minutes to show (blocking is instant).

**Roadmap**

- [x] Auth, roles, admin panel, schema, CI
- [x] Listings with photos and availability, map search, reviews
- [x] Booking, Razorpay payments, QR check-in, cancellation and refunds
- [x] Host ID verification (KYC), payouts ledger, camera QR scanner
- [x] Twilio SMS, Cloudinary photos, deployment guide, architecture docs
- [ ] Address search (geocoding) and monthly passes
- [ ] Automatic host transfers (Razorpay Route)
- [ ] Several vehicles per listing, disputes and complaints
- [ ] Email and web push notifications, mobile app (same API)

## 18. Documentation index

| File                                                           | Content                                                                                    |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)                 | High-level design, ER diagram, booking sequence, state diagram, design decisions, security |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)                     | Step-by-step deployment on Neon, Upstash, Render and Vercel                                |
| [`docs/TEST_CASES.md`](docs/TEST_CASES.md)                     | 50 manual test cases                                                                       |
| [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md) | Submission checklist, 3-minute demo script, likely viva questions                          |
| [`docs/GITHUB_SETUP.md`](docs/GITHUB_SETUP.md)                 | Pushing the project to GitHub from VS Code                                                 |

## License

Choose a license before making the repository public (for example MIT) and add a `LICENSE` file.
