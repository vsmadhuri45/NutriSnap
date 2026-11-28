# Connect NutriSnap to your Supabase project

About 15 minutes. Keys go into your `.env` file or your terminal, never into chat or the code.

## 1. Check your `.env`

In the app folder, `.env` should contain:

```
EXPO_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon / publishable key>
```

Both are on Supabase: **Project Settings → API** (the URL and the `anon` `public` key, or the newer "publishable" key). Never put the `service_role` / secret key in `.env`: anything starting with `EXPO_PUBLIC_` ships inside the app.

`EXPO_PUBLIC_ANALYZE_URL` is optional; the app works it out from the project URL.

## 2. Create the database tables

1. Supabase dashboard → **SQL Editor** → **New query**.
2. Paste the whole of `supabase/migrations/0001_init.sql` and click **Run**.
3. **Table Editor** should now show `profiles` and `meals`.

This also sets the security rules: users only see their own data, and they can't change their own credits or unlock status.

## 3. Turn on sign-in

**Authentication → Sign In / Providers**:

- Turn on **Allow anonymous sign-ins**. The app uses this for now, so you can test right away. Each phone gets a real account that can later be linked to Apple or Google without losing data.
- Apple and Google come later. They need your Apple Developer account and a Google Cloud OAuth client, plus a development build of the app.

## 4. Deploy the AI function

On your computer, in the app folder:

```
npx supabase login
npx supabase init            # only if there's no supabase/config.toml yet; answer "N" to the prompts
npx supabase link --project-ref <your-project-ref>
npx supabase secrets set ANTHROPIC_API_KEY=<your Anthropic key>
npx supabase functions deploy analyze-meal
```

- Get the Anthropic key at console.anthropic.com → API Keys, and add a little credit (each scan costs roughly ₹2).
- The project ref is the part of your Supabase URL before `.supabase.co`.
- If scans come back "unauthorized", redeploy with `npx supabase functions deploy analyze-meal --no-verify-jwt`. The function checks the user itself, so this is safe.

## 5. Try it

```
npm install
npx expo start
```

Open it in Expo Go and go through onboarding. Then check Supabase:

- **Authentication → Users** shows a new anonymous user.
- **Table Editor → profiles** has your name and calorie goal, and `free_scans_left = 2`.
- Scan a real meal. The "Demo result" banner should be gone, and `free_scans_left` drops by 1.
- Log it. A row appears in **meals**.

## Testing after the 2 free scans

Purchases are still simulated, so they don't add credits on the server. To keep testing, open **Table Editor → profiles**, set `lifetime_unlocked` to `true` and `scan_credits` to, say, `50` for your user. Real purchases come with RevenueCat in the next step.
