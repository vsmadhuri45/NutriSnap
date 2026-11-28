-- NutriSnap: payments setup (Razorpay on the website). Safe to run more than once.
-- Supabase dashboard > SQL Editor > New query > paste all of this > Run.
--
-- Every purchase is recorded here. Credits are only ever added by
-- complete_payment(), which only the server (the "payments" Edge Function,
-- after checking Razorpay's signature) is allowed to call. The app can read
-- its own payments but can never write them.

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  provider text not null default 'razorpay',
  product text not null,
  amount_paise int not null check (amount_paise > 0),
  currency text not null default 'INR',
  order_id text not null unique,
  payment_id text,
  status text not null default 'created' check (status in ('created', 'paid')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists payments_user_time on public.payments (user_id, created_at desc);

alter table public.payments enable row level security;
drop policy if exists "own payments read" on public.payments;
create policy "own payments read" on public.payments for select using (auth.uid() = user_id);
revoke insert, update, delete on public.payments from anon, authenticated;
grant select on public.payments to authenticated;
grant select, insert, update, delete on public.payments to service_role;

-- Called by the server when it creates a Razorpay order.
create or replace function public.record_payment_order(
  uid uuid, product text, amount_paise int, order_id text, provider text default 'razorpay'
) returns void
language sql security definer set search_path = public as $$
  insert into payments (user_id, product, amount_paise, order_id, provider)
  values (uid, product, amount_paise, order_id, provider)
  on conflict (order_id) do nothing;
$$;
revoke execute on function public.record_payment_order(uuid, text, int, text, text) from public, anon, authenticated;
grant execute on function public.record_payment_order(uuid, text, int, text, text) to service_role;

-- Called by the server after it has verified the payment with Razorpay.
-- Grants the purchase exactly once per order, even if called twice
-- (once from the browser and once from Razorpay's webhook).
-- When p_uid is given (a call from the app), the order must belong to that user.
-- Returns 'granted', 'already_granted', 'unknown_order' or 'not_your_order'.
drop function if exists public.complete_payment(text, text);
create or replace function public.complete_payment(p_order_id text, p_payment_id text, p_uid uuid default null)
returns text
language plpgsql security definer set search_path = public as $$
declare
  p payments%rowtype;
begin
  select * into p from payments where order_id = p_order_id for update;
  if not found then
    return 'unknown_order';
  end if;
  if p_uid is not null and p.user_id <> p_uid then
    return 'not_your_order';
  end if;
  if p.status = 'paid' then
    return 'already_granted';
  end if;
  update payments set status = 'paid', payment_id = p_payment_id, paid_at = now() where id = p.id;
  perform grant_purchase(p.user_id, p.product);
  return 'granted';
end $$;
revoke execute on function public.complete_payment(text, text, uuid) from public, anon, authenticated;
grant execute on function public.complete_payment(text, text, uuid) to service_role;

-- Make sure the purchase granting function exists and the server can use it
-- (same as in setup-all.sql).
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

select 'Payments setup done' as result;
