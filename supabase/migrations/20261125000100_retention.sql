-- Retention periods stated in the Privacy Policy ("How long we keep it"):
--   * a team closed because its last member deleted their account is deleted 12 months later;
--   * reports are deleted 2 years after a moderator closed them;
--   * expired team invites are removed.
-- private.purge_expired_data() does this. The operator schedules it daily (Supabase dashboard:
-- Integrations > Cron, "select private.purge_expired_data()"); users can never call it.

alter table public.teams add column closed_at timestamptz;

-- Only the server closes a team.
create function private.on_team_closed_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.closed_at is distinct from old.closed_at and not private.is_system() then raise exception 'Immutable team fields'; end if;
  return new;
end $$;
create trigger team_closed before update on public.teams for each row execute function private.on_team_closed_change();

create function private.on_team_insert_closed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.closed_at := null;
  return new;
end $$;
create trigger team_insert_closed before insert on public.teams for each row execute function private.on_team_insert_closed();

-- Same as before, and records when a team was closed.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from public.team_members m where m.user_id = me and m.role = 'owner'
             and exists (select 1 from public.team_members o where o.team_id = m.team_id and o.user_id <> me)) then
    raise exception 'Transfer ownership of your team before deleting your account';
  end if;
  perform set_config('teambridge.system', 'on', true);
  update public.teams t set verification = 'suspended', closed_at = now() where exists (select 1 from public.team_members m where m.team_id = t.id and m.user_id = me)
    and not exists (select 1 from public.team_members o where o.team_id = t.id and o.user_id <> me);
  perform set_config('teambridge.system', 'off', true);
  delete from auth.users where id = me;
end $$;

create function private.purge_expired_data() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.teams t where t.closed_at < now() - interval '12 months'
    and not exists (select 1 from public.team_members m where m.team_id = t.id);
  delete from public.reports where status <> 'open' and coalesce(reviewed_at, created_at) < now() - interval '2 years';
  delete from public.team_invites where expires_at < now();
end $$;

revoke all on function private.purge_expired_data() from public, anon, authenticated;
