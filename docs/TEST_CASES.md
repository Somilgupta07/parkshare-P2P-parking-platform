# Manual test cases

Accounts (after `npm run seed`): admin `+919999999999`, host `+919000000001`, seeker `+919000000002`. In dev the OTP is shown on the login screen.

| # | Area | Steps | Expected result |
|---|---|---|---|
| 1 | Login | Enter phone, Send OTP, enter OTP | Logged in, name shown in the header |
| 2 | Login | Enter a wrong OTP | "Invalid OTP" |
| 3 | Login | Enter a wrong OTP 6 times | Locked: "Too many wrong attempts" |
| 4 | Login | Request OTP twice within 60 seconds | "Please wait 60 seconds" |
| 5 | Login | Phone without `+` | Validation error |
| 6 | Session | Log in, refresh the page | Still logged in |
| 7 | Session | Click Logout, then open `/bookings` | Redirected to login |
| 8 | RBAC | As seeker open `/admin` and `/host` | 403 / no access |
| 9 | Host | Add a listing with map pin, price, photo | Created with status pending |
| 10 | Host | Create a listing without any price | Error "Set at least an hourly or a daily price" |
| 11 | Admin | Approve the pending listing | Status approved; visible in search |
| 12 | Admin | Reject a listing without a reason | Blocked; reason required |
| 13 | Host | Edit a rejected listing | Goes back to pending |
| 14 | Search | Search Delhi, radius 5 km | Approved spots appear on list and map |
| 15 | Search | Set max price below the listing price | Listing disappears |
| 16 | Search | Pick a time that is already booked | Listing is hidden |
| 17 | Availability | Host sets Mon 09:00-18:00; seeker books Monday 19:00 | "The host is not available for the selected time" |
| 18 | Availability | Host adds a day off; seeker books that day | Rejected |
| 19 | Booking | Reserve a 2 hour slot | Booking PENDING, 10 minute countdown, price shown |
| 20 | Booking | Another user reserves an overlapping slot | 409 "Time slot already booked" |
| 21 | Booking | Host tries to book own listing | 403 |
| 22 | Booking | Reserve for 30 minutes | "Minimum booking duration is 1 hour" |
| 23 | Payment | Click Pay (test mode) | CONFIRMED and QR code shown |
| 24 | Payment | Wait 10 minutes without paying | Booking EXPIRED, slot free again |
| 25 | Check-in | Host enters the QR code | CHECKED_IN |
| 26 | Check-in | Host scans with the phone camera (HTTPS or localhost) | CHECKED_IN |
| 27 | Check-in | Check in 1 hour before start | "Too early" |
| 28 | Check-in | Another host uses the code | "This booking is for another host" |
| 29 | Complete | Host clicks Mark completed | COMPLETED |
| 30 | Review | Seeker submits 5 stars | Review shown; listing rating updated; cannot review twice |
| 31 | Cancel | Cancel a confirmed booking more than 2 hours ahead | CANCELLED, refund message, payout cancelled |
| 32 | Cancel | Cancel less than 2 hours ahead | CANCELLED, no refund |
| 33 | Dashboard | Host opens dashboard after a completed booking | Earnings equal amount minus commission |
| 34 | Payouts | Admin opens Payouts, marks one paid with a reference | Host sees status paid and the reference |
| 35 | Admin | Block a user | That user is logged out and cannot log in |
| 36 | API | Open `/api/docs` | Swagger lists all endpoints |
| 37 | Health | Open `/health` | `{"status":"ok"}` |
| 38 | Automation | `npm run smoke` | ALL CHECKS PASSED |
| 39 | Automation | `npm test` | All tests pass |
| 40 | ID proof | New host (becomes host) tries Add parking space | Blocked with "ID proof required" and a link to Verify |
| 41 | ID proof | Submit a PAN with a photo | Status pending; banner on the host dashboard |
| 42 | ID proof | Upload a text file renamed to `.png` | Rejected: file must be a JPG, PNG, WebP or PDF |
| 43 | ID proof | Enter a full 12 digit number in "last 4" | Validation error |
| 44 | ID proof | Submit again while pending | "already under review" |
| 45 | Admin | Open ID checks, View document | Document opens in a new tab (admin only) |
| 46 | Admin | Try to approve a listing of an unverified host | Approve button disabled; API returns 400 |
| 47 | Admin | Approve the ID, then approve the listing | Host verified; listing goes live |
| 48 | Admin | Reject an ID without a reason | Blocked; reason required |
| 49 | ID proof | After a rejection, host uploads again | New submission is pending again |
| 50 | Security | Seeker or host calls `/admin/kyc/:id/document` | 403 |
