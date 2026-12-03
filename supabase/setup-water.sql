-- NutriSnap: water tracking. Supabase dashboard > SQL Editor > New query >
-- paste all of this > Run.
-- Daily water intake: one row per user per day, total millilitres.
-- Safe to run more than once.
create table if not exists public.water_intake (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  ml int not null default 0 check (ml >= 0 and ml <= 20000),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.water_intake enable row level security;

drop policy if exists "own water" on public.water_intake;
create policy "own water" on public.water_intake for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.water_intake to authenticated;
