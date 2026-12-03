-- NutriSnap: complete database setup. Safe to run more than once.
-- Supabase dashboard > SQL Editor > New query > paste all of this > Run.
-- It creates anything missing (tables, security rules, functions), adds a
-- profile row for every existing account, and leaves existing data alone.

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text,
  sex text check (sex in ('female', 'male')),
  age int,
  height_cm numeric,
  weight_kg numeric,
  activity text,
  goal text,
  target_kcal int,
  lifetime_unlocked boolean not null default false,
  scan_credits int not null default 0 check (scan_credits >= 0),
  free_scans_left int not null default 2 check (free_scans_left >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  eaten_at timestamptz not null default now(),
  title text not null,
  image_path text,
  kcal numeric not null,
  kcal_low numeric,
  kcal_high numeric,
  protein numeric,
  carbs numeric,
  fat numeric,
  items jsonb not null default '[]'
);
create index if not exists meals_user_time on public.meals (user_id, eaten_at desc);

alter table public.profiles enable row level security;
alter table public.meals enable row level security;

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select using (auth.uid() = id);
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;
grant update (name, sex, age, height_cm, weight_kg, activity, goal, target_kcal) on public.profiles to authenticated;

drop policy if exists "own meals" on public.meals;
create policy "own meals" on public.meals for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.meals to authenticated;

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

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts created before this setup ran get their profile row now.
insert into public.profiles (id) select id from auth.users on conflict (id) do nothing;

create or replace function public.consume_scan(uid uuid) returns void
language sql security definer set search_path = public as $$
  update profiles set
    free_scans_left = case when free_scans_left > 0 then free_scans_left - 1 else 0 end,
    scan_credits = case when free_scans_left > 0 then scan_credits else greatest(scan_credits - 1, 0) end
  where id = uid;
$$;
revoke execute on function public.consume_scan(uuid) from public, anon, authenticated;
grant execute on function public.consume_scan(uuid) to service_role;

create or replace function public.grant_purchase(uid uuid, product text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if product in ('nutrisnap_lifetime', 'morsel_lifetime') then
    update profiles set lifetime_unlocked = true where id = uid;
  elsif product in ('nutrisnap_scans_10', 'morsel_scans_10') then
    update profiles set scan_credits = scan_credits + 10 where id = uid;
  elsif product in ('nutrisnap_scans_30', 'morsel_scans_30') then
    update profiles set scan_credits = scan_credits + 30 where id = uid;
  elsif product in ('nutrisnap_scans_100', 'morsel_scans_100') then
    update profiles set scan_credits = scan_credits + 100 where id = uid;
  end if;
end $$;
revoke execute on function public.grant_purchase(uuid, text) from public, anon, authenticated;
grant execute on function public.grant_purchase(uuid, text) to service_role;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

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
