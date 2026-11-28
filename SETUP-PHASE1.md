# Phase 1 setup: website, Google and email sign-in

About 30 minutes, all in web dashboards. Keys go into dashboards, never into chat or the code.
Do [SETUP-SUPABASE.md](SETUP-SUPABASE.md) first if you haven't (tables, AI function).

## 1. Run the new database change

Supabase → **SQL Editor** → **New query** → paste all of `supabase/migrations/0002_account_deletion.sql` → **Run**.
This lets "Delete account and data" really delete the account.

## 2. Put the website online (Vercel)

1. Go to vercel.com → **Add New… → Project** → import the **NutriSnap** GitHub repository.
2. Vercel reads `vercel.json`, so leave the build settings as they are.
3. Under **Environment Variables** add the same two values that are in your local `.env`:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` (the anon / publishable key, never the service_role key)
4. Click **Deploy**. Note the address it gives you, for example `https://nutrisnap.vercel.app`.

Every push to `main` now updates the site, and every pull request gets its own preview link.

## 3. Tell Supabase about the website

Supabase → **Authentication → URL Configuration**:

- **Site URL**: your Vercel address, e.g. `https://nutrisnap.vercel.app`
- **Redirect URLs**, add:
  - `https://nutrisnap.vercel.app/auth-callback`
  - `https://*-<your-vercel-team>.vercel.app/auth-callback` (preview links)
  - `http://localhost:8081/auth-callback` (testing on your computer)
  - `nutrisnap://auth-callback` and `exp://**` (the phone app)

## 4. Turn on Google sign-in

1. Google Cloud Console → create a project (any name) → **APIs & Services → OAuth consent screen**: External, app name, your email. Add yourself as a test user.
2. **Credentials → Create credentials → OAuth client ID** → type **Web application**.
   - **Authorised redirect URI**: `https://<your-project-ref>.supabase.co/auth/v1/callback`
3. Copy the **Client ID** and **Client secret**.
4. Supabase → **Authentication → Sign In / Providers → Google** → turn on, paste both → **Save**.

## 5. Turn on email sign-in

1. Supabase → **Authentication → Sign In / Providers → Email**: make sure it is on, and **Enable magic links and email OTP** is on.
2. Leave the email template as it is. The app works with Supabase's default "Your sign-in link" email: the link opens `/auth-callback` on the website and signs the person in. It must be opened in the same browser where they asked for it.
3. Supabase's built-in sender allows only a few emails an hour, and its templates can't be edited on the free plan. Before the beta (phase 5) we connect a proper sender such as Resend; then the template can also include a typed code (`{{ .Token }}`), which the app already accepts under "I have a code instead".

## 6. Test (the phase 1 checklist)

- [ ] Site opens on your phone browser and laptop
- [ ] Sign in with Google, sign out, sign back in: your plan and meals are still there
- [ ] Sign in with an email link on a second browser: same account works
- [ ] "Delete account and data" removes the user from Supabase → Authentication → Users
