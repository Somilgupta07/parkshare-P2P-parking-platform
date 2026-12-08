# ParkShare: architecture and design

## 1. High-level design

```mermaid
flowchart TD
  U1[Seeker] --> W
  U2[Host] --> W
  U3[Admin] --> W
  W[React web app<br/>Vite, Leaflet map] -->|HTTPS /api| LB[Nginx / platform load balancer]
  LB --> API
  subgraph API[Node.js + Express modular monolith]
    A1[Auth + RBAC]
    A2[Listings + Uploads]
    A3[Search]
    A4[Bookings + Reviews]
    A5[Payments + Webhook]
    A6[Host + Admin]
    J[Background job<br/>expire holds, auto-complete]
  end
  API --> PG[(PostgreSQL + PostGIS)]
  API --> R[(Redis<br/>OTP, search cache, job lock, block flags)]
  A2 --> C[Cloudinary / local disk]
  A5 <--> RZ[Razorpay<br/>orders, checkout, webhook, refunds]
  A1 --> SMS[Twilio SMS]
  A4 --> SMS
```

## 2. Database (ER diagram)

```mermaid
erDiagram
  USERS ||--o{ LISTINGS : hosts
  USERS ||--o{ BOOKINGS : makes
  USERS ||--o{ REFRESH_TOKENS : has
  USERS ||--o{ PAYOUTS : receives
  USERS ||--o{ REVIEWS : writes
  LISTINGS ||--o{ AVAILABILITY_RULES : has
  LISTINGS ||--o{ BLACKOUT_DATES : has
  LISTINGS ||--o{ BOOKINGS : booked_in
  LISTINGS ||--o{ REVIEWS : rated_by
  BOOKINGS ||--o{ PAYMENTS : paid_by
  BOOKINGS ||--o| PAYOUTS : settles
  BOOKINGS ||--o| REVIEWS : reviewed_in
  USERS ||--o{ ADMIN_AUDIT_LOGS : performs
  USERS ||--o{ KYC_SUBMISSIONS : submits
  USERS { uuid id PK
          text phone UK
          text name
          text_array roles
          text status }
  LISTINGS { uuid id PK
             uuid host_id FK
             geography location
             numeric price_hour
             numeric price_day
             text status
             numeric avg_rating }
  BOOKINGS { uuid id PK
             uuid listing_id FK
             uuid seeker_id FK
             timestamptz start_ts
             timestamptz end_ts
             text status
             numeric amount
             numeric commission
             text qr_token }
  PAYMENTS { uuid id PK
             uuid booking_id FK
             text razorpay_order_id UK
             text status }
  KYC_SUBMISSIONS { uuid id PK
                    uuid user_id FK
                    text doc_type
                    text id_last4
                    bytea data
                    text status }
  PAYOUTS { uuid id PK
            uuid host_id FK
            uuid booking_id FK
            numeric amount
            text status
            text reference }
```

## 3. Booking and payment flow

```mermaid
sequenceDiagram
  actor S as Seeker
  participant W as Web app
  participant A as API
  participant D as PostgreSQL
  participant R as Razorpay
  actor H as Host
  S->>W: choose time, click Reserve
  W->>A: POST /bookings
  A->>D: check rules, price, INSERT booking (PENDING, 10 min hold)
  D-->>A: ok (or 409 if the slot overlaps)
  A->>R: create order
  A-->>W: booking + order
  S->>R: pay in Checkout
  R-->>W: payment id + signature
  W->>A: POST /payments/verify
  R->>A: webhook payment.captured (backup path)
  A->>D: booking CONFIRMED, QR token, payout row (one transaction, idempotent)
  A-->>W: booking with QR code
  S->>H: show QR at the gate
  H->>A: POST /host/checkin (scan or type)
  A->>D: CHECKED_IN
  H->>A: complete
  A->>D: COMPLETED
```

## 4. Booking states

```mermaid
stateDiagram-v2
  [*] --> PENDING: reserve
  PENDING --> CONFIRMED: payment verified
  PENDING --> EXPIRED: 10 min without payment
  PENDING --> CANCELLED: seeker cancels
  CONFIRMED --> CHECKED_IN: host scans QR
  CONFIRMED --> CANCELLED: seeker cancels (refund if 2h+ before)
  CHECKED_IN --> COMPLETED: host or auto after end time
  COMPLETED --> [*]
  EXPIRED --> [*]
  CANCELLED --> [*]
```

## 5. Key design decisions

| Decision | Why |
|---|---|
| Modular monolith | One deployable app is simple for a small team; modules can be split into services later |
| PostgreSQL + PostGIS | Bookings need transactions; `ST_DWithin` + GIST index gives fast radius search |
| DB exclusion constraint on bookings | Makes double booking impossible even under concurrent requests |
| 10-minute hold (status PENDING) | Reserves the slot while the user pays, auto-released by a job |
| Payment confirmed by signed verify + webhook, idempotent | Never trust the browser alone; duplicate callbacks cannot double-confirm |
| Late payment after expiry is refunded automatically | Prevents taking money for a slot that was released |
| Short-lived JWT + rotating refresh tokens in httpOnly cookie | Limits damage from token theft; reuse detection revokes all sessions |
| OTP stored as HMAC in Redis with attempt and rate limits | No plain OTPs at rest, blocks brute force and SMS abuse |
| Blocked users flagged in Redis | A block applies immediately, not after the access token expires |
| Opening hours evaluated in the listing timezone | Hours mean the same thing for everyone, regardless of server time |
| Payouts as a ledger with manual transfer | Honest and auditable; automatic transfers (Razorpay Route) can be added later |
| Host ID verification before going live | Protects guests; listings stay hidden until an admin verifies the host's government ID |
| ID documents stored privately in the database, last 4 digits only | Not reachable by any public URL, minimal personal data kept, every admin view is audit-logged |
| One slot per listing | Matches the database constraint; hosts with several spaces create several listings |

## 6. Security summary
- OTP login with cooldown, hourly cap and 5-attempt lockout; HMAC-hashed OTPs.
- JWT access tokens (15 min) and rotating, hashed refresh tokens with reuse detection.
- Role checks (seeker, host, admin) on every protected route; owners can only edit their own listings.
- Zod validation on every input; parameterized SQL everywhere; Helmet; CORS allow-list; rate limiting.
- Razorpay signatures verified (checkout and webhook); QR tokens are HMAC-signed.
- Uploads restricted to JPG, PNG and WebP up to 5 MB; Admin actions are written to an audit log.
- ID documents: private storage, admin-only access, file type verified from content, `no-store` caching, views logged.
