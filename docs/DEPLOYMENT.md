# Deployment guide (free tier, about 30 minutes)

Setup: **Neon** (PostgreSQL + PostGIS) + **Upstash** (Redis) + **Render** (API) + **Vercel** (website).
Vercel forwards `/api/*` to Render, so the browser sees one site and login cookies work without extra settings.

Push the project to GitHub first (see `GITHUB_SETUP.md`).

## 1. Database (Neon)
1. https://neon.tech > create a project (PostgreSQL 16).
2. Copy the **connection string** (it ends with `?sslmode=require`). This is your `DATABASE_URL`.
3. PostGIS is created automatically by the first migration. Neon supports it.

(Alternative: Render's own PostgreSQL, or Supabase. Any Postgres with PostGIS works.)

## 2. Redis (Upstash)
1. https://upstash.com > create a Redis database (region near your API).
2. Copy the connection URL that starts with `rediss://`. This is your `REDIS_URL`.

## 3. API on Render
1. https://render.com > **New > Web Service** > connect your GitHub repo.
2. Settings:
   - Root Directory: `server`
   - Build Command: `npm install`
   - Start Command: `npm run migrate && npm start`
   - Health Check Path: `/health`
3. Environment variables:

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | from Neon |
| `REDIS_URL` | from Upstash |
| `JWT_ACCESS_SECRET` | random 48+ chars: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `OTP_SECRET` | another random string |
| `CLIENT_URL` | your Vercel URL (add after step 4, then redeploy) |
| `COOKIE_SAMESITE` | `lax` |
| `TRUST_PROXY` | `2` |
| `SMS_PROVIDER` | `console` for a demo (read OTPs in Render > Logs) or `twilio` |

4. Deploy, then open `https://<your-api>.onrender.com/health`. It should show `"status":"ok"`. API docs: `/api/docs`.

> Free Render services sleep after 15 minutes without traffic, so the first request can take about a minute. Open the site once before a demo.

## 4. Website on Vercel
1. Edit `client/vercel.json`: replace `REPLACE-WITH-YOUR-API.onrender.com` with your real Render host. Commit and push.
2. https://vercel.com > **Add New > Project** > import the repo.
3. Root Directory: `client`. Framework: Vite. Build: `npm run build`. Output: `dist`.
4. Leave `VITE_API_URL` empty.
5. Deploy. Copy the Vercel URL, put it into `CLIENT_URL` on Render, and redeploy the API.

## 5. Create the first admin
Do not run the demo seed in production. Make your own phone number an admin from your computer:

```bash
# Mac/Linux
DATABASE_URL="<neon connection string>" npm run make-admin -- +91XXXXXXXXXX
# Windows PowerShell
$env:DATABASE_URL="<neon connection string>"; npm run make-admin -- +91XXXXXXXXXX
```

Run it inside `server/` (or from the repo root). Then log in with that phone number on the website.

## 6. Real OTP SMS (Twilio)
1. Create a Twilio account, get a phone number, copy Account SID and Auth Token.
2. On Render set `SMS_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` (your Twilio number).
3. A trial account can only text numbers you verified in Twilio. Sending to Indian numbers at scale needs DLT registration, so for an internship demo keep `console` and read OTPs from the Render logs, or verify your test numbers in Twilio.

## 7. Photos (Cloudinary)
Render's free disk is wiped on every deploy, so use Cloudinary for photos.
1. https://cloudinary.com > free account > copy Cloud name, API Key, API Secret.
2. On Render set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` and redeploy.

## 8. Payments (Razorpay)
1. Razorpay dashboard > get **test** Key ID and Key Secret.
2. On Render set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`. The "test mode" button disappears and real Checkout opens.
3. Razorpay dashboard > Webhooks > add `https://<your-api>.onrender.com/api/v1/payments/webhook`, event `payment.captured`, and a secret. Put the same secret in `RAZORPAY_WEBHOOK_SECRET`.

## 9. Verify the deployment
Run through `docs/TEST_CASES.md` (cases 1 to 20 take about 10 minutes).
The automatic `npm run smoke` needs `OTP_DEV_ECHO`, which is disabled in production on purpose, so run it only on your local or a staging copy.

## Troubleshooting
| Problem | Fix |
|---|---|
| Website loads but every API call fails | `client/vercel.json` still has the placeholder host, or Render is asleep. Fix the URL and wait for Render |
| Logged out on every refresh | `COOKIE_SAMESITE` must be `lax` with the Vercel rewrite, and the API must be reached through the Vercel URL |
| "Too many requests" for everyone | `TRUST_PROXY` must be `2` behind Vercel + Render |
| `extension "postgis" is not available` | Your Postgres has no PostGIS. Use Neon or Supabase |
| Photos disappear after a deploy | Configure Cloudinary (section 7) |
| No OTP arrives | `SMS_PROVIDER=console` only logs it: open Render > Logs |
