# Phase 1 setup: website, Google and email sign-in

About 30 minutes, all in web dashboards. Keys go into dashboards, never into chat or the code.
You need a Supabase project and an Anthropic API key with billing turned on.

## 1. Set up the database (one script)

Supabase → **SQL Editor** → **+ New query** → paste all of `supabase/setup-all.sql` → **Run** ("Success. No rows returned").

It is safe to run again at any time. It creates or repairs the tables, rules and functions,
grants the server functions (`service_role`) the access they need, and creates a profile row
for every account that signed up before the tables existed.
You don't need to run the separate files in `supabase/migrations/` as well.

## 2. Deploy the scan function

Supabase → **Edge Functions** → **analyze-meal** (or **Deploy a new function → Via Editor**, name `analyze-meal`) →
**Code** tab → replace everything with the raw contents of `supabase/functions/analyze-meal/index.ts` → **Deploy**.
The secret `ANTHROPIC_API_KEY` goes in **Edge Functions → Secrets**.

Re-paste and deploy after every change to that file. Every reply from the function includes
`"version": "analyze-meal vN"`, so an error box in the app shows which version is live.

## 3. Put the website online (Vercel)

Use **one** Vercel project for the repository (ours is `nutrisnap-diet`). A second project on the
same repo builds every push too, and fails if it lacks the variables below; delete extras under
Project → **Settings → General → Delete Project**.

1. vercel.com → **Add New… → Project** → import the **NutriSnap** GitHub repository.
2. Vercel reads `vercel.json`, so leave the build settings as they are.
3. **Settings → Environment Variables**: add both, ticking **Production, Preview and Development**:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` (the anon / publishable key, never the service_role key)
4. **Deploy**.

These two values are build-time config: they are baked into the site when it is built, they are
public by design, and changing them does nothing until the next deploy (**Deployments → ⋯ → Redeploy**).
If either is missing the build stops with a message naming it, instead of producing a site
that silently runs in demo mode. The Scan screen shows `Build <commit>` so you can check which
build you are looking at (press Cmd+Shift+R / Ctrl+Shift+R if it is old).

Every push to `main` updates the production site; every pull request gets its own preview link.

## 4. Tell Supabase about the website

Supabase → **Authentication → URL Configuration**:

- **Site URL**: your Vercel address, e.g. `https://nutrisnap.vercel.app`
- **Redirect URLs**, add:
  - `https://nutrisnap.vercel.app/auth-callback`
  - `https://*-<your-vercel-team>.vercel.app/auth-callback` (preview links)
  - `http://localhost:8081/auth-callback` (testing on your computer)
  - `nutrisnap://auth-callback` and `exp://**` (the phone app)

## 5. Turn on Google sign-in

1. Google Cloud Console → create a project (any name) → **APIs & Services → OAuth consent screen**: External, app name, your email. Add yourself as a test user.
2. **Credentials → Create credentials → OAuth client ID** → type **Web application**.
   - **Authorised redirect URI**: `https://<your-project-ref>.supabase.co/auth/v1/callback`
3. Copy the **Client ID** and **Client secret**.
4. Supabase → **Authentication → Sign In / Providers → Google** → turn on, paste both → **Save**.

## 6. Turn on email sign-in

1. Supabase → **Authentication → Sign In / Providers → Email**: make sure it is on, and **Enable magic links and email OTP** is on.
2. Leave the email template as it is. The app works with Supabase's default "Your sign-in link" email: the link opens `/auth-callback` on the website and signs the person in. It must be opened in the same browser where they asked for it.
3. Supabase's built-in sender allows only a few emails an hour, and its templates can't be edited on the free plan. Before the beta (phase 5) we connect a proper sender such as Resend; then the template can also include a typed code (`{{ .Token }}`), which the app already accepts under "I have a code instead".

## 7. Test (the phase 1 checklist)

- [ ] Site opens on your phone browser and laptop
- [ ] Scan a meal photo: a result with a calorie range appears and the scan count drops by one
- [ ] Sign in with Google, sign out, sign back in: your plan and meals are still there
- [ ] Sign in with an email link on a second browser: same account works
- [ ] "Delete account and data" removes the user from Supabase → Authentication → Users

## If something goes wrong

The Scan screen shows a red box with the error code, HTTP status and the server's message.

| What you see | Cause | Fix |
| --- | --- | --- |
| "Demo mode: not connected" on the You tab | Site built without the two variables | Step 3, then Redeploy |
| `no_profile` | Account has no profile row | Run `setup-all.sql` again (step 1) |
| `profile_read_failed` | Database rules or grants missing | Run `setup-all.sql` again (step 1) |
| `no_scans_left` | Free scans and credits used up | Buy credits, or for testing run: `update public.profiles set scan_credits = scan_credits + 30, lifetime_unlocked = true where id = '<user id>';` |
| `function_not_deployed` / HTTP 404 | Function missing or misnamed | Step 2 (name must be `analyze-meal`) |
| `unauthorized` / HTTP 401 | Signed out, or JWT check rejected the token | Sign out and in; if it persists, turn off **Enforce JWT verification** on the function |
| `model_error` | Anthropic key missing, wrong, or no billing | Check the secret in step 2 and billing at console.anthropic.com |
| A reply without `version` | An old copy of the function is deployed | Re-paste the function (step 2) |

Lesson from setup: the scan function used to read profiles with the `service_role` client and
treated any read error as "no scans left". On projects where SQL-created tables aren't granted to
`service_role`, that hid a perfectly good account. It now reads the profile as the signed-in user
and reports the real error; `setup-all.sql` also grants `service_role` explicitly.
