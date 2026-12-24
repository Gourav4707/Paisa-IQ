# PaisaIQ (Android)

**PaisaIQ** — *Intelligent Finance. Limitless Growth.*

PaisaIQ is a personal finance, budgeting, and financial-literacy application designed for Indian college students, hostel residents, freshers, and young adults aged 16–23.

---

## 🎨 Visual Identity & Design System

- **Primary Dark Teal**: `#064E46`
- **Primary Green**: `#16A34A`
- **Accent Green**: `#65C466`
- **Background**: `#F8FAFC`
- **Card Background**: `#FFFFFF`
- **Primary Text**: `#16332F`
- **Secondary Text**: `#64748B`
- **Borders**: `#E2E8F0`

---

## 🌟 Core Features

1. **Opt-In Automatic Transaction Tracking**:
   - **On-Device UPI Notification Listener (`PaymentNotificationListenerService`)**: Opt-in Android Notification Access (`BIND_NOTIFICATION_LISTENER_SERVICE`) parsing payment alerts from allowlisted UPI apps (Google Pay, PhonePe, Paytm, BHIM UPI, CRED).
   - **No SMS Permissions**: Does **not** request `READ_SMS` or `RECEIVE_SMS` (Google Play policy compliant).
   - **CSV Bank Statement Parser**: Local parsing of user-selected CSV account statements.
   - **Deduplication & Merchant Memory**: On-device normalization, fuzzy matching, and OTP filtering.

2. **Pocket Money, Budgets & Savings Goals**:
   - Multi-category expense and income tracking.
   - Customizable monthly limits with 50% / 80% / 100% threshold alerts.
   - Visual savings goals with real-time progress bars.

3. **PaisaIQ AI Coach & Financial Academy**:
   - Deterministic rule-based coaching in Hindi, English, and Hinglish using local spending data.
   - 14 educational modules with quizzes and progress tracking.

4. **Education Loan Calculator (Educational Estimate)**:
   - Monthly EMI amortization formula, moratorium modeling, and general Section 80E guidance.
   - Always verify formulas, bank terms, and tax eligibility with your lender or a Chartered Accountant.

5. **Paper Trading Simulator (Simulated Static Prices)**:
   - ₹1,00,000 virtual capital for risk-free practice.
   - Uses **simulated/static educational prices** — **not** live NSE/BSE market data.

6. **Supabase Authentication & Subscriptions**:
   - Email OTP & Google OAuth using verified HTTPS App Links (`https://paisaiq.app/auth/callback`) and CSRF `state` validation.
   - Session tokens encrypted on-device with Android Keystore AES-256-GCM (`SecureTokenStorage`).
   - Subscription activation is strictly server-verified via the `supabase/functions/razorpay-webhook` Edge Function (`X-Razorpay-Signature` HMAC-SHA256) using `service_role`. Client-side payment activation is disabled.

---

## 🔐 Production Setup Required

Before shipping a release build to Google Play:

1. **Configure `.env`** (release builds fail if placeholders remain):
   - `SUPABASE_URL=https://<your-project>.supabase.co`
   - `SUPABASE_ANON_KEY=<your-anon-key>`
2. **Deploy Supabase SQL & Edge Function**:
   - Apply `supabase_schema_and_rls.sql` and `supabase_subscription_schema.sql`.
   - Deploy `supabase/functions/razorpay-webhook/index.ts`.
   - Set Edge Function secrets: `RAZORPAY_WEBHOOK_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
   - Configure Razorpay webhook URL to point to the deployed function for `payment.captured`, `payment.failed`, and `refund.processed`.
3. **Host Digital Asset Links**:
   - Publish `public/.well-known/assetlinks.json` at `https://paisaiq.app/.well-known/assetlinks.json` with your production Play App Signing SHA-256 fingerprint.
4. **Domain / Package Review**:
   - `applicationId` is currently `com.aistudio.studentfinance.sfmexp` to preserve AI Studio build compatibility; update consistently before Play Store listing if desired.
   - Have a Chartered Accountant review loan amortization and Section 80E educational copy before launch.

---

## 🛠️ Building & Testing

- **Compile App**: `compile_applet` or `./gradlew assembleDebug`
- **Run Local JVM Tests**: `./gradlew :app:testDebugUnitTest`

---

## 🔒 Privacy & Disclaimers

- PaisaIQ is an educational financial literacy and personal budgeting companion — not a bank, NBFC, registered investment adviser, or tax adviser.
- PaisaIQ never asks for UPI PINs, OTPs, or banking passwords.
