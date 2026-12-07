# ParkShare: Peer-to-Peer Parking Marketplace

![Node](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-PostGIS-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)

ParkShare is a two-sided marketplace, like "Airbnb for parking". **Hosts** list unused parking spaces, **Seekers** find, book and pay for them, and **Admins** moderate the platform. The platform takes a commission on each booking.

> **Status:** Working MVP (web-first). Hosts can list spaces with photos and opening hours, seekers can search on a map, book, pay (Razorpay or built-in test mode), show a QR code and leave reviews, hosts check guests in and see earnings, and admins moderate everything.

---

## Table of contents

1. [Features](#1-features)
2. [Tech stack](#2-tech-stack)
3. [Architecture](#3-architecture)
4. [Getting started](#4-getting-started)
5. [Environment variables](#5-environment-variables)
6. [Project structure](#6-project-structure)
7. [API overview](#7-api-overview)
8. [Authentication design](#8-authentication-design)
9. [Database](#9-database)
10. [Team workflow and conventions](#10-team-workflow-and-conventions)
11. [Demo walkthrough](#11-demo-walkthrough-5-minutes-no-razorpay-account-needed)
12. [Going live with Razorpay](#12-going-live-with-razorpay)
13. [Testing](#13-testing)
14. [Deployment](#14-deployment)
15. [Troubleshooting](#15-troubleshooting)
16. [Roadmap](#16-roadmap)

---

## 1. Features

| Area | Status |
|---|---|
| OTP login and signup (phone), JWT access and refresh tokens, roles | Done |
| Admin panel: stats, user management, listing approval, bookings view | Done |
| Host listings: create/edit, map location picker, photo upload, hourly/daily/monthly price, activate/deactivate | Done |
| Availability: weekly opening hours and days off (timezone aware) | Done |
| Map search (PostGIS radius, price, vehicle, amenities, free-for-my-time, sort) with Leaflet/OpenStreetMap | Done |
| Booking with a 10-minute slot hold, no double booking (database constraint) | Done |
| Payments: Razorpay Checkout, signature verification, webhook, refunds; **test mode without keys** | Done |
| QR code ticket, host check-in, completion, auto-expiry of unpaid bookings | Done |
| Cancellation with refund policy (full refund 2+ hours before start) | Done |
| Reviews and ratings | Done |
| Host dashboard: earnings, upcoming bookings, payouts ledger | Done |
| SMS: OTP and booking notifications through Twilio (or console logging in dev) | Done |
| Photo storage on Cloudinary (or local disk in dev) | Done |
| Camera QR scanner for host check-in (plus manual code entry) | Done |
| Host payouts ledger; admin marks payouts paid with a bank/UPI reference | Done |
| Deployment configs (Render + Vercel), production admin script, architecture docs, manual test cases | Done |
| Automatic bank transfers to hosts (Razorpay Route), monthly passes, web push, mobile app | Planned |

## 2. Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router, Axios |
| Backend | Node.js 20, Express 4, Zod (validation), Pino (logging) |
| Database | PostgreSQL 16 + PostGIS |
| Cache and jobs | Redis 7 (OTP storage, search cache, job lock, blocked-user flags) |
| Payments | Razorpay (Checkout + webhook + refunds), built-in test mode |
| Maps | Leaflet + OpenStreetMap (no API key needed) |
| Files | Cloudinary in production, local disk in development |
| SMS | Twilio |
| DevOps | Docker Compose, GitHub Actions, Render + Vercel |

## 3. Architecture

```mermaid
flowchart TD
  A[Seeker / Host / Admin<br/>React web app] -->|HTTPS| B[Express API<br/>modular monolith]
  B --> C[(PostgreSQL + PostGIS)]
  B --> D[(Redis)]
  B --> E[Razorpay]
  B --> F[SMS provider]
  B --> G[Photo storage]
```

The API is a **modular monolith**: one deployable app, with one folder per feature under `server/src/modules`. It can be split into services later if needed.

## 4. Getting started

### Prerequisites

- [Git](https://git-scm.com/downloads)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (easiest route), **or** Node.js 20+, PostgreSQL 16 with PostGIS, and Redis for the manual route.

### Option A: Docker (recommended)

```bash
git clone https://github.com/<your-username>/parkshare.git
cd parkshare
cp server/.env.example server/.env
docker compose up --build
```

Migrations and seed data run automatically on start.

| Service | URL |
|---|---|
| Web app | http://localhost:5173 |
| API | http://localhost:4000/api/v1 |
| Swagger docs | http://localhost:4000/api/docs |
| Health check | http://localhost:4000/health |

### Option B: Manual (apps on your machine)

Start only the database and Redis with Docker:

```bash
docker compose up db redis -d
```

Then run the apps. The server `.env` must point to `localhost` (the default in `.env.example` does):

```bash
cp server/.env.example server/.env
npm run install:all
npm run migrate        # create tables
npm run seed           # demo data
npm run dev:server     # terminal 1, port 4000
npm run dev:client     # terminal 2, port 5173
```

### First login (development)

With `OTP_DEV_ECHO=true` the OTP is shown on the login screen and printed in the server logs, so no SMS is needed.

| Seeded user | Phone | Roles |
|---|---|---|
| Admin | `+919999999999` | admin |
| Demo host | `+919000000001` | host, seeker |
| Demo seeker | `+919000000002` | seeker |

Open `/login`, enter the admin phone, click **Send OTP**, enter the code shown, then open `/admin`.

### Useful scripts (run from the repo root)

| Command | What it does |
|---|---|
| `npm run install:all` | Install server and client dependencies |
| `npm run dev:server` / `npm run dev:client` | Start in watch mode |
| `npm run migrate` | Apply new SQL migrations |
| `npm run seed` | Insert demo data |
| `npm test` | Run server unit tests |
| `npm run docker:up` / `npm run docker:down` | Start or stop the Docker stack |

## 5. Environment variables

Defined in `server/.env` (copy from `server/.env.example`). The server validates them on startup and exits with a clear message if something is wrong.

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test` or `production` |
| `PORT` | `4000` | API port |
| `DATABASE_URL` | none | PostgreSQL connection string |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection string |
| `JWT_ACCESS_SECRET` | none | At least 32 characters. Generate a random one for production |
| `ACCESS_TOKEN_TTL` | `15m` | Access token lifetime |
| `REFRESH_TOKEN_DAYS` | `30` | Refresh token lifetime in days |
| `OTP_SECRET` | none | At least 16 characters, used to hash OTPs |
| `OTP_TTL_SECONDS` | `300` | OTP validity |
| `OTP_DEV_ECHO` | `false` | Returns the OTP in the API response. **Ignored in production** |
| `SMS_PROVIDER` | `console` | `console` only logs the OTP. Add a real provider in `server/src/utils/sms.js` |
| `CLIENT_URL` | `http://localhost:5173` | Allowed frontend origin(s), comma separated (CORS) |
| `COOKIE_SAMESITE` | `lax` | Use `none` (HTTPS only) when frontend and API are on different domains |
| `ADMIN_PHONE` | `+919999999999` | Phone of the seeded admin |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | empty | Leave empty for **test mode** (no real money). Set both for live Razorpay |
| `RAZORPAY_WEBHOOK_SECRET` | empty | Secret you set on the Razorpay webhook (required for the webhook) |
| `COMMISSION_PERCENT` | `12` | Platform commission taken from each booking |
| `TIMEZONE` | `Asia/Kolkata` | Timezone used to evaluate hosts' opening hours |
| `TRUST_PROXY` | `1` | Reverse proxies in front of the API (`2` when Vercel proxies `/api` to Render) |
| `SMS_PROVIDER` | `console` | `console` logs the OTP; `twilio` sends real SMS and needs the three values below |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM` | empty | Twilio credentials and sender number |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | empty | Set all three to store photos on Cloudinary instead of local disk |

Client (`client/.env`): `VITE_API_URL` is empty in development (Vite proxies `/api`). In production set it to the API URL, for example `https://api.example.com/api/v1`.

> Never commit `.env` files. Only `.env.example` is tracked in Git.

Generate a strong secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## 6. Project structure

```
parkshare/
├── docker-compose.yml
├── package.json                 root scripts
├── .github/workflows/ci.yml     CI: migrate, seed, test, build client
├── render.yaml                  optional Render blueprint
├── docs/
│   ├── ARCHITECTURE.md          HLD, ER diagram, flows, design decisions
│   ├── DEPLOYMENT.md            Render + Vercel + Neon + Upstash guide
│   ├── TEST_CASES.md            39 manual test cases
│   ├── SUBMISSION_CHECKLIST.md  checklist, demo script, viva answers
│   └── GITHUB_SETUP.md          how to push this project to GitHub
├── server/
│   ├── Dockerfile
│   ├── .env.example
│   ├── test/                    unit tests (pricing, availability, crypto)
│   ├── scripts/smoke.mjs        end-to-end API smoke test (also runs in CI)
│   ├── uploads/                 uploaded photos (git-ignored)
│   └── src/
│       ├── index.js             server start and graceful shutdown
│       ├── app.js               middleware, health, docs, routes
│       ├── routes.js            mounts all modules under /api/v1
│       ├── config/              env, db, redis, logger, swagger
│       ├── middleware/          auth, validate, rateLimit, error
│       ├── utils/               ApiError, asyncHandler, crypto, tokens, sms, pagination
│       ├── db/                  migrate.js, seed.js, make-admin.js, migrations/*.sql
│       └── modules/
│           ├── auth/            OTP, login, refresh, logout
│           ├── users/           profile, become host
│           ├── admin/           stats, users, listings, bookings
│           ├── listings/        CRUD, availability rules, public detail
│           ├── uploads/         photo upload (local disk; swap for Cloudinary)
│           ├── search/          PostGIS radius search + Redis cache
│           ├── bookings/        pricing rules, booking, cancel, QR check-in
│           ├── payments/        Razorpay verify + webhook, test-mode pay
│           ├── reviews/         create + list, updates listing rating
│           └── host/            dashboard, host bookings, check-in
│       ├── jobs/                every-minute expiry of unpaid bookings
└── client/
    └── src/
        ├── api/client.js        axios with automatic token refresh
        ├── context/             AuthContext (user, login, logout, hasRole)
        ├── components/          Layout, ProtectedRoute, table helpers
        └── pages/               Home (search+map), ListingDetail, MyBookings, BookingDetail,
                                 Login, host/* (dashboard, listings, form), admin/*
```

## 7. API overview

Base URL: `/api/v1`. Full interactive docs: `/api/docs`.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/auth/request-otp` | Public | Send OTP to a phone |
| POST | `/auth/verify-otp` | Public | Verify OTP, returns access token and sets refresh cookie |
| POST | `/auth/refresh` | Cookie | Rotate refresh token, get a new access token |
| POST | `/auth/logout` | Cookie | Revoke the refresh token |
| GET | `/auth/me` | Logged in | Current user |
| GET / PATCH | `/users/me` | Logged in | View or update profile |
| POST | `/users/me/become-host` | Logged in | Add the host role |
| GET | `/admin/stats` | Admin | Dashboard counts |
| GET | `/admin/users` | Admin | List and search users |
| PATCH | `/admin/users/:id/status` | Admin | Block or unblock a user |
| GET | `/admin/listings` | Admin | List listings by status |
| PATCH | `/admin/listings/:id/status` | Admin | Approve or reject (reason required to reject) |
| GET | `/admin/bookings` | Admin | List bookings |
| GET | `/admin/payouts` | Admin | Host payouts ledger |
| PATCH | `/admin/payouts/:id` | Admin | Mark a payout processing / paid / failed with a reference |
| POST | `/listings` | Host | Create listing (starts as `pending`) |
| GET | `/listings/mine` | Host | My listings |
| GET / PATCH | `/listings/:id` | Public / Owner | Detail (approved only) / edit |
| PATCH | `/listings/:id/active` | Owner | Deactivate or activate |
| GET / PUT | `/listings/:id/availability` | Public / Owner | Opening hours and days off |
| GET | `/listings/:id/reviews` | Public | Reviews |
| POST | `/uploads` | Host | Upload up to 8 photos (multipart field `photos`) |
| GET | `/search` | Public | `lat, lng, radiusKm, maxPrice, vehicle, amenities, start, end, sort` |
| POST | `/bookings` | Logged in | Reserve a slot (10-minute hold) |
| GET | `/bookings/mine`, `/bookings/:id` | Logged in | My bookings, detail with QR token |
| POST | `/bookings/:id/cancel` | Seeker | Cancel (refund if 2+ hours before start) |
| POST | `/bookings/:id/review` | Seeker | Review a completed booking |
| POST | `/payments/verify` | Seeker | Confirm a Razorpay Checkout payment |
| POST | `/payments/mock-pay` | Seeker | **Test mode only**: mark a booking as paid |
| POST | `/payments/webhook` | Razorpay | `payment.captured` webhook (signature verified) |
| GET | `/host/dashboard`, `/host/bookings` | Host | Earnings, counts, upcoming bookings |
| GET | `/host/payouts` | Host | My payouts and their status |
| POST | `/host/checkin` | Host | Check a guest in with the QR code |
| POST | `/host/bookings/:id/complete` | Host | Mark a checked-in booking completed |
| GET | `/health` | Public | DB and Redis status |

**Response format**

```json
{ "success": true, "data": {}, "meta": { "total": 40, "page": 1, "limit": 20, "pages": 2 } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Invalid request data", "details": [] } }
```

## 8. Authentication design

1. `POST /auth/request-otp`: a 6-digit OTP is stored in Redis as an HMAC with a 5-minute TTL. There is a 60-second cooldown and a limit of 5 requests per hour per phone.
2. `POST /auth/verify-otp`: allows 5 wrong attempts, creates the user if new, and returns an **access token** (JWT, 15 minutes) in JSON plus a **refresh token** in an httpOnly cookie.
3. `POST /auth/refresh`: rotates the refresh token (stored hashed in the DB). Reusing an old token revokes all sessions for that user.
4. Roles (`seeker`, `host`, `admin`) are in the JWT. Blocking a user takes effect immediately through a Redis flag and revokes their refresh tokens.
5. Every admin action is written to `admin_audit_logs`.

## 9. Database

PostgreSQL with PostGIS. Schema lives in `server/src/db/migrations/`. Main tables: `users`, `refresh_tokens`, `listings`, `availability_rules`, `blackout_dates`, `bookings`, `payments`, `payouts`, `reviews`, `admin_audit_logs`.

- Listings use a `geography(Point)` column with a GIST index for fast radius search.
- Bookings have an **exclusion constraint** that makes double booking impossible for a listing and time range.
- Never edit an applied migration. Add a new file such as `002_add_something.sql` and run `npm run migrate`.
- To make someone an admin: `UPDATE users SET roles = '{admin}' WHERE phone = '+91...';`

## 10. Team workflow and conventions

**Ownership**

| Person | Area |
|---|---|
| 1 | Foundation, auth, database schema, admin, DevOps |
| 2 | Host listings, availability, host dashboard |
| 3 | Search, map, listing detail, reviews |
| 4 | Booking engine, payments, QR check-in, notifications |

**Branches**: `main` (protected, always working) <- `dev` (integration) <- `feat/<short-name>`.

```bash
git checkout dev && git pull
git checkout -b feat/listing-crud
# ...work, commit...
git push -u origin feat/listing-crud      # then open a Pull Request into dev
```

**Commit messages**: `feat: add listing create endpoint`, `fix: handle empty search`, `docs: update readme`, `chore: bump deps`.

**Pull requests**: small, one review before merge, CI must be green, no secrets.

**Adding a backend module**

1. Create `server/src/modules/<name>/` with `<name>.routes.js`, `<name>.service.js`, `<name>.schema.js`.
2. Mount it in `server/src/routes.js`.
3. Protect and validate:

```js
router.post('/', authenticate, authorize('host'), validate({ body: createSchema }),
  asyncHandler(async (req, res) => {
    // req.user = { id, roles }
    res.status(201).json({ success: true, data: await service.create(req.user.id, req.body) });
  }));
```

4. Throw `ApiError.notFound()`, `ApiError.forbidden()` etc. instead of writing error responses by hand.
5. Document the endpoints in `server/src/config/swagger.js`.

**Frontend**: use `import { api } from '../api/client.js'` (token and refresh are automatic), `useAuth()` for the user, and `<ProtectedRoute roles={['host']} />` to guard pages.

**Razorpay webhook**: it needs the raw body, so it is mounted with `express.raw()` **before** `express.json()` in `server/src/app.js`. Keep it there.

## 11. Demo walkthrough (5 minutes, no Razorpay account needed)

Start the stack, then use three browser windows (or one normal and one private window) with the seeded accounts.

1. **Host** (`+919000000001`): open **Host > Add parking space**, click the map, set a price, upload a photo, create it. Optionally set opening hours.
2. **Admin** (`+919999999999`): open **Admin > Listings**, filter *pending*, click **Approve**.
3. **Seeker** (`+919000000002`): on **Find parking**, search Delhi, open the spot, pick a start time a few minutes from now and a 2-hour end, click **Reserve and pay**.
4. On the booking page click **Pay (test mode)**. The booking becomes *CONFIRMED* and a **QR code** appears.
5. **Host** > Dashboard > **Check in a guest**: paste the code shown under the QR, then **Mark completed**.
6. **Seeker**: reopen the booking and leave a **review**. The host dashboard now shows the earnings.

Or run it all automatically against a running server:

```bash
npm run smoke
```

## 12. Going live with Razorpay

1. Create a Razorpay account and copy the **Key ID** and **Key Secret** (use test keys first).
2. Put them in `server/.env` (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`). The test-mode button disappears automatically.
3. In the Razorpay dashboard add a webhook: URL `https://<your-api>/api/v1/payments/webhook`, event **payment.captured**, and a secret. Put the same secret in `RAZORPAY_WEBHOOK_SECRET`.
4. Pay with a Razorpay test card/UPI and check the booking turns *CONFIRMED*. Confirmation happens through both the browser callback and the webhook, and it is idempotent.
5. Payouts are recorded in the `payouts` table (booking amount minus commission). An admin transfers the money to the host (UPI/bank) and marks the payout **paid** with a reference in **Admin > Payouts**; the host sees it on their dashboard. Automatic transfers (for example Razorpay Route) can be added later.

## 13. Testing

```bash
npm test         # unit tests (pricing, availability rules, input schemas, crypto, pagination)
npm run smoke    # end-to-end API flow against a running server
```

Runs the server unit tests with Node's built-in test runner. CI also applies migrations and the seed against a real PostgreSQL and Redis, and builds the client.

## 14. Deployment

Full step-by-step guide: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). Suggested free setup:

| Part | Where |
|---|---|
| Website | Vercel (`client/vercel.json` forwards `/api` to the API) |
| API | Render (`render.yaml` blueprint or manual setup) |
| Database | Neon or Supabase (PostgreSQL with PostGIS) |
| Redis | Upstash or Render Key Value |
| Photos | Cloudinary |
| SMS | Twilio |

Production checklist:

- [ ] `NODE_ENV=production`, strong `JWT_ACCESS_SECRET` and `OTP_SECRET` (OTP echo is always off in production)
- [ ] `SMS_PROVIDER=twilio` with credentials (or read OTPs from the logs for a demo)
- [ ] `CLIENT_URL` set to the real website; `TRUST_PROXY` matches your proxy layers
- [ ] Do **not** run the demo seed. Create your admin with `npm run make-admin -- +91XXXXXXXXXX`
- [ ] Cloudinary configured (Render's disk is not permanent)
- [ ] Razorpay live keys and webhook configured
- [ ] HTTPS everywhere and database backups

## 15. Troubleshooting

| Problem | Fix |
|---|---|
| `Invalid environment variables` on server start | Check `server/.env` against the table in section 5 |
| `extension "postgis" is not available` | Use the `postgis/postgis` image or install PostGIS, not plain PostgreSQL |
| Photos do not show after upload | Locally they are served from `/api/uploads`. In production use Cloudinary (Render's disk is wiped on deploy) |
| Camera scanner does not open | Browsers allow the camera only on HTTPS or localhost, and you must allow camera access. You can always type the code |
| `Slot already booked` (409) | Expected: that time overlaps another active booking. Choose another time |
| `ECONNREFUSED` to Postgres or Redis | Start them (`docker compose up db redis -d`) and check `DATABASE_URL` and `REDIS_URL` |
| Login works but you are logged out on refresh | Frontend and API on different domains: set `COOKIE_SAMESITE=none`, use HTTPS, and set `CLIENT_URL` correctly |
| `403` on `/admin` | The user does not have the admin role. Log in with the seeded admin phone |
| Port already in use | Change `PORT` or stop the other process (4000, 5173, 5432, 6379) |
| Docker client container is slow on first start | It runs `npm install` once. Wait for it to finish |

## 16. Roadmap

- [x] Foundation, auth, admin, schema, CI
- [x] Host listings with photos and availability
- [x] Map search with PostGIS and Redis caching
- [x] Booking engine with slot hold, Razorpay payments and webhook, QR check-in
- [x] Reviews, SMS notification hooks, payout ledger
- [x] Twilio SMS, Cloudinary photos, camera QR scanner, payouts ledger with admin marking, deployment guide
- [ ] Automatic host transfers (Razorpay Route) and KYC for hosts
- [ ] Several vehicles per listing (capacity above 1), monthly passes
- [ ] Web push notifications, mobile app (reusing the same API)

## License

Choose a license before making the repository public (for example MIT) and add a `LICENSE` file.
