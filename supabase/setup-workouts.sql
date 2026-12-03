-- NutriSnap: workout plans. Supabase dashboard > SQL Editor > New query >
-- paste all of this > Run. Safe to run more than once.

-- The plan each user picked: one row per user.
create table if not exists public.workout_plans (
  user_id uuid primary key references auth.users on delete cascade,
  goal text not null check (goal in ('lose', 'fit', 'strength')),
  level text not null check (level in ('beginner', 'intermediate')),
  place text not null check (place in ('home', 'gym')),
  started_at timestamptz not null default now()
);

alter table public.workout_plans enable row level security;

drop policy if exists "own workout plan" on public.workout_plans;
create policy "own workout plan" on public.workout_plans for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.workout_plans to authenticated;

-- Workouts marked done, with the calories they burned.
create table if not exists public.workout_logs (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  session text not null,
  title text not null,
  minutes int not null check (minutes > 0 and minutes <= 600),
  kcal int not null check (kcal >= 0 and kcal <= 5000),
  created_at timestamptz not null default now()
);

create index if not exists workout_logs_user_day on public.workout_logs (user_id, day);

alter table public.workout_logs enable row level security;

drop policy if exists "own workouts" on public.workout_logs;
create policy "own workouts" on public.workout_logs for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on public.workout_logs to authenticated;
