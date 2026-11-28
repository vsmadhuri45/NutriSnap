-- Morsel database schema (Supabase / Postgres)

create table public.profiles (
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

create table public.meals (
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
create index meals_user_time on public.meals (user_id, eaten_at desc);

alter table public.profiles enable row level security;
alter table public.meals enable row level security;

-- Users can read their own profile and edit their own body details,
-- but never their purchase or credit columns (those change only server-side).
create policy "own profile read" on public.profiles for select using (auth.uid() = id);
create policy "own profile update" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
-- Column-level lock: the app may only change these columns. Purchases and
-- credits change only through the security-definer functions below.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (name, sex, age, height_cm, weight_kg, activity, goal, target_kcal) on public.profiles to authenticated;

create policy "own meals" on public.meals for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- New sign-ups get a profile row.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Called by the analyze-meal function after a successful scan.
create function public.consume_scan(uid uuid) returns void
language sql security definer set search_path = public as $$
  update profiles set
    free_scans_left = case when free_scans_left > 0 then free_scans_left - 1 else 0 end,
    scan_credits = case when free_scans_left > 0 then scan_credits else greatest(scan_credits - 1, 0) end
  where id = uid;
$$;
revoke execute on function public.consume_scan(uuid) from public, anon, authenticated;

-- Called by the RevenueCat webhook handler when a purchase completes.
create function public.grant_purchase(uid uuid, product text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if product = 'morsel_lifetime' then
    update profiles set lifetime_unlocked = true where id = uid;
  elsif product = 'morsel_scans_10' then
    update profiles set scan_credits = scan_credits + 10 where id = uid;
  elsif product = 'morsel_scans_30' then
    update profiles set scan_credits = scan_credits + 30 where id = uid;
  elsif product = 'morsel_scans_100' then
    update profiles set scan_credits = scan_credits + 100 where id = uid;
  end if;
end $$;
revoke execute on function public.grant_purchase(uuid, text) from public, anon, authenticated;
