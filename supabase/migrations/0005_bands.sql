-- NutriSnap: fitness band connections (WHOOP now; Fitbit and others later).
-- Supabase dashboard > SQL Editor > New query > paste all of this > Run.
-- Safe to run more than once.

-- One row per user per band. Holds the band's sign-in tokens, so the app
-- itself can never read it: row level security is on with NO policies, and
-- only the "bands" edge function (service role) reads and writes it.
create table if not exists public.band_connections (
  user_id uuid not null references auth.users on delete cascade,
  provider text not null check (provider in ('whoop', 'fitbit')),
  access_token text not null,
  refresh_token text,
  expires_at timestamptz not null,
  scope text,
  connected_at timestamptz not null default now(),
  primary key (user_id, provider)
);

alter table public.band_connections enable row level security;
revoke all on public.band_connections from anon, authenticated;

-- Short-lived codes that tie a "Connect" tap to the user who made it, so the
-- band's sign-in page can only connect the account that started it.
create table if not exists public.band_oauth_states (
  state text primary key,
  user_id uuid not null references auth.users on delete cascade,
  provider text not null,
  return_to text not null,
  created_at timestamptz not null default now()
);

alter table public.band_oauth_states enable row level security;
revoke all on public.band_oauth_states from anon, authenticated;
