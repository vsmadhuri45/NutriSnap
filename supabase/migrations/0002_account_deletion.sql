-- Lets a signed-in user permanently delete their own account.
-- Deleting the auth.users row cascades to profiles and meals.
-- Both app stores require in-app account deletion.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
