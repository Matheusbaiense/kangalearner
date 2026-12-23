-- Migration 036: tell the account-delete route whether a user has a password.
--
-- user.identities is not enough: a Google user who sets a password through the
-- recovery flow can keep only the `google` identity.
create or replace function public.user_has_password(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users
    where id = p_user_id and coalesce(encrypted_password, '') <> ''
  );
$$;

revoke all on function public.user_has_password(uuid) from public, anon, authenticated;
grant execute on function public.user_has_password(uuid) to service_role;
