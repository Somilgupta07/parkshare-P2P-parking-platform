# Submission checklist

## Before submitting
- [ ] `docker compose up --build` runs without errors
- [ ] `npm run smoke` ends with ALL CHECKS PASSED
- [ ] `npm test` passes (run `npm run install:all` first)
- [ ] `git status` shows no `server/.env` and no `node_modules`
- [ ] `package-lock.json` files in `server/` and `client/` are committed
- [ ] Code pushed; GitHub Actions shows a green tick
- [ ] README opens correctly on GitHub (diagrams render)
- [ ] Optional: deployed on Render + Vercel (`docs/DEPLOYMENT.md`) and the link added to the README

## What to hand in
1. GitHub repository link.
2. `README.md`, `docs/ARCHITECTURE.md` (HLD, ER diagram, flows), `docs/TEST_CASES.md`.
3. Screenshots (suggested): login, search with map, listing detail, booking with QR code, host dashboard, admin listings, admin payouts, Swagger page, green CI run.
4. Live link, if deployed.

## 3 minute demo script
1. Host submits an ID proof, admin verifies it. Host adds a parking space (map pin, photo, hours). Admin approves it.
2. Seeker searches on the map, opens the spot, reserves a slot.
3. Pay (test mode), show the QR code.
4. Host checks the guest in (scan or type), completes the booking.
5. Seeker reviews. Host dashboard shows earnings; admin marks the payout paid.
6. Show `/api/docs`, the green GitHub Actions run and the ER diagram.

## Likely questions
| Question | Short answer |
|---|---|
| How do you prevent double booking? | A PostgreSQL exclusion constraint on listing and time range, so even simultaneous requests cannot overlap. |
| Why PostgreSQL and not MongoDB? | Booking and payments need transactions, and PostGIS gives fast location search. |
| How does search by location work? | `ST_DWithin` on a geography column with a GIST index, plus filters; popular searches are cached in Redis. |
| How is payment secured? | The order is created on the server, the payment signature is verified, and a webhook is a second confirmation. Confirmation is idempotent. |
| What if someone pays after the hold expires? | The system refunds it automatically. |
| How is login secured? | OTP hashed in Redis with limits, short JWT, rotating refresh token in an httpOnly cookie, role checks. |
| How would it scale? | Stateless API behind a load balancer, read replicas, Redis cache, and splitting modules into services if needed. |
| How do you verify hosts? | Hosts upload a government ID (only the last 4 digits are stored). It is kept privately, an admin reviews it, and no listing can be approved until the host is verified. |
| What is not automated? | Transferring money to hosts: payouts are tracked and an admin marks them paid; Razorpay Route can automate it. |
