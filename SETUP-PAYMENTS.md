# Payments setup (Razorpay, website)

Razorpay test mode first: no real money moves. Everything is done in dashboards.

| # | Where | What |
|---|-------|------|
| 1 | Razorpay | Sign up at dashboard.razorpay.com. Stay in **Test Mode** (toggle at the top). |
| 2 | Razorpay | Account & Settings > API Keys > Generate Test Key. Keep the Key Id (`rzp_test_…`) and Key Secret. |
| 3 | Supabase | SQL Editor > New query > paste `supabase/setup-payments.sql` > Run. Expect "Payments setup done". |
| 4 | Supabase | Edge Functions > Secrets: add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. |
| 5 | Supabase | Edge Functions > Deploy a new function > Via Editor. Name it `payments`, paste `supabase/functions/payments/index.ts`, Deploy. |
| 6 | Supabase | Function `payments` > Details > turn **off** "Enforce JWT verification" (Razorpay's webhook has no Supabase token; the function checks users itself). Save. |
| 7 | Browser | Open `https://<project>.supabase.co/functions/v1/payments`. Expect `"version":"payments v1"` and `"keys":"test"`. |
| 8 | Website | Paywall > Unlock / Buy scans. Pay with a Razorpay test card or UPI `success@razorpay`. Balance updates after payment. |
| 9 (backup) | Razorpay | Account & Settings > Webhooks > Add: URL = the function URL, a secret you make up, events `payment.captured` and `order.paid`. Add the same secret in Supabase as `RAZORPAY_WEBHOOK_SECRET`. Grants credits even if the browser closes right after paying. |

No Vercel changes are needed: the public Key Id comes from the function.

## Going live later
Complete Razorpay KYC (activation), switch to Live Mode, generate live keys, replace the two secrets (and the webhook) with live ones. Nothing in the code changes.

## Checking a payment
Supabase > Table Editor > `payments`: one row per checkout; `status = paid` means credits were granted (once per order).

## Mobile apps
App Store and Google Play require their own in-app purchases. `src/lib/purchases.ts` picks the provider by platform; the store path will grant through the same `complete_payment` database function.
