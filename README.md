<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/bc17941e-556b-4c93-b5b9-ee5905ed5fd3

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`
4. Set `VITE_API_URL` in `.env.local` to the deployed Google Apps Script Web App URL ending in `/exec`. Customer pages require this public-data API and do not fall back to browser-stored demo data.

## Booking backend status

The Apps Script API supports public catalog reads, three-minute slot holds, guest Gmail OTP, and OTP-verified booking creation. OTPs are not returned by the API; salted hashes expire after three minutes and allow at most three attempts. Holds, availability checks, and booking creation are protected by the same script lock. The server revalidates schedules and availability, calculates prices from Sheets, and returns a six-character booking reference only after confirmation. Active holds are included in public availability without exposing hold IDs or guest data.

The admin portal uses backend-issued, expiring sessions. It supports rate-limited login, logout, password changes, authenticated admin data and catalog/settings changes, booking management, and walk-in bookings. Only the session token is stored in the browser; credential verification and admin mutations happen on the server. Counter-payment collection is not implemented because the existing UI has no supported payment-status workflow.

OTP and booking receipt emails use the cafe theme. Confirmed bookings receive a formatted receipt with the Google review QR; notification status is recorded, and email delivery failure does not undo a booking. Reminder/follow-up emails are not implemented.

Customer confirmation receipts print on a single custom 420pt × 726pt page with the full-page cafe background. Enable **Background graphics** in the browser print dialog to preserve the receipt colors.

### Test environment setup

The current workspace remains connected to the verified **test** Apps Script deployment (version 6). Its spreadsheet setup is complete, `authorizeBookingOtpMail` has been run, and the ignored local `.env.local` points to the test Web App. Production uses a separately copied Apps Script project and spreadsheet; its Web App has been deployed independently. Keep the local `.clasp.json` and `.env.local` pointed at test, and configure the production Web App URL only in the production hosting environment.

For a new test project, verify the `.clasp.json` target and spreadsheet first. Configure `ADMIN_USERNAME` and `ADMIN_INITIAL_PASSWORD` in that project's Script Properties, run `setupProject()` once, and run `authorizeBookingOtpMail` from the Apps Script editor to approve Mail permission. Push and deploy only to the verified test project, then set `VITE_API_URL` in the ignored `.env.local` to its Web App URL ending in `/exec`. Keep deployment URLs and credentials out of source control and never point local testing at production.

Backend tests run with `node --test backend/tests/setup.test.cjs`; frontend tests can be run with `node --import tsx --test src/utils/bookingEngine.test.ts src/services/storageService.test.ts src/services/posterUploadService.test.ts src/utils/validators.test.ts`. `npm run lint` type-checks the frontend.
