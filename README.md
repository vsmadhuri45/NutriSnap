# NutriSnap: photo calorie tracker (v0.3)

NutriSnap (formerly the placeholder "Morsel"). Expo (React Native + TypeScript) app for iOS and Android, with a Supabase backend and a Claude vision model for food recognition.

## What works today

- Onboarding: goal, activity, body details, daily calorie and macro plan (Mifflin-St Jeor)
- Sign in with Google or a one-time email code (Sign in with Apple comes with the iOS app); signing in on a second device loads the same plan and meals
- Runs as a website (Expo web) and as iOS/Android apps from the same code
- Scan: take a photo or pick from the gallery, animated analysis screen
- Results: food labels on the photo, total with a likely range, per-item confidence, portion +/- steppers, remove/add items, and a "how much oil or ghee?" question
- Today: calorie ring, macro bars, meal list; manual food search
- Progress: 7-day chart, daily average, meal history
- Paywall: ₹2000 lifetime unlock, then scan packs at ₹10 per scan; restore purchases
- Profile: targets, restore purchases, account deletion (required by both stores)
- Light and dark mode, haptics, spring animations

**Two modes:**
- **Demo mode** (no `.env`): scans return a sample result labelled "Demo result", and data stays on the device.
- **Connected** (`.env` filled in, see [SETUP-SUPABASE.md](SETUP-SUPABASE.md) and [SETUP-PHASE1.md](SETUP-PHASE1.md)): real sign-in (Google or email code), profile, scan credits and meals saved in Supabase, and real AI scans through the `analyze-meal` function.

Purchases are simulated in both modes until RevenueCat is set up.

## Run it on your phone

1. Install Node.js 20+ and the **Expo Go** app on your phone.
2. In this folder: `npm install`, then `npx expo start`.
3. Scan the QR code with your phone camera (iOS) or Expo Go (Android).

Web preview: `npx expo start --web`.

## Project layout

```
src/app/            screens (Expo Router: one file per screen)
src/components/     UI kit, charts, icons
src/lib/analyze.ts  photo -> items, ranges, follow-up questions
src/lib/nutrition-db.ts  starter nutrition table (per 100 g)
src/lib/purchases.ts     prices and the purchase layer (simulated)
src/lib/store.tsx        app state, saved on device
supabase/functions/analyze-meal  backend that calls the vision model
supabase/migrations/0001_init.sql database tables, credit rules
```

## Going live: remaining steps

Each needs an account in your name; keys go into Supabase secrets or EAS secrets, never into the code or chat.

1. **Supabase:** follow [SETUP-SUPABASE.md](SETUP-SUPABASE.md): run `supabase/migrations/0001_init.sql`, deploy `supabase functions deploy analyze-meal`, set `ANTHROPIC_API_KEY` with `supabase secrets set`.
2. **AI:** an Anthropic API key. Estimated cost about ₹2 per scan with `claude-opus-5-5`.
3. **App config:** copy `.env.example` to `.env` and set `EXPO_PUBLIC_ANALYZE_URL` and the Supabase URL and anon key. Swap the simulated sign-in for Supabase Auth with Sign in with Apple and Google.
4. **Payments:** RevenueCat project; products `nutrisnap_lifetime` (non-consumable, ₹2000) and `nutrisnap_scans_10/30/100` (consumables); webhook calls `grant_purchase`. Swap the bodies in `src/lib/purchases.ts`. This needs a development build (`eas build --profile development`), since Expo Go can't run in-app purchases.
5. **Nutrition data:** import the full IFCT 2017 and USDA FoodData Central tables; add Open Food Facts for barcode scanning.
6. **Stores:** Apple Developer (US$99/yr) and Google Play Console (US$25 once). Build and submit with `eas build` and `eas submit`. Needed: privacy policy URL, screenshots, health disclaimer, account deletion (done in the app).

## Accuracy notes

Photo estimates can't be exact: hidden oil, sugar and portion depth are invisible. The app is built to be honest and correctable: it shows a range and a confidence level for every item, asks about added fat, and lets the user adjust portions. Before launch, measure real error on a set of weighed meals and tune the prompt in `supabase/functions/analyze-meal/index.ts`.
