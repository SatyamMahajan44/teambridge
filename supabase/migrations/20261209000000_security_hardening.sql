-- Consume invitations atomically: concurrent callers cannot both use a one-use code.
create or replace function public.join_team(invite_code text) returns text
language plpgsql security definer set search_path = public as $$
declare inv public.team_invites;
begin
  if not private.has_profile() then raise exception 'Complete your profile first'; end if;
  delete from public.team_invites where code = invite_code and expires_at > now() returning * into inv;
  if inv is null then raise exception 'This invite code is not valid or has expired'; end if;
  insert into public.team_members (team_id, user_id, role) values (inv.team_id, auth.uid(), inv.role) on conflict do nothing;
  return inv.team_id;
end $$;

-- A connection intro exemption only applies to that connection's actual conversation.
create or replace function private.request_turn(conv text, team text, msg text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from public.messages m where m.conversation_id = conv and m.sender_team_id = team
      and m.created_at >= coalesce((select max(o.created_at) from public.messages o where o.conversation_id = conv and o.sender_team_id is not null and o.sender_team_id <> team), '-infinity'::timestamptz))
  or exists (
    select 1 from public.connections c where c.from_team_id = team and c.status = 'pending'
      and msg = 'm-' || c.id || '-intro'
      and conv = 'cv-' || least(c.from_team_id collate "C", c.to_team_id collate "C") || '~' || greatest(c.from_team_id collate "C", c.to_team_id collate "C"))
$$;

-- Bind a read receipt to a participating team, even when a user belongs to several teams.
drop policy conversation_reads_insert on public.conversation_reads;
drop policy conversation_reads_update on public.conversation_reads;
create policy conversation_reads_insert on public.conversation_reads for insert to authenticated
  with check (private.is_member(team_id) and exists (
    select 1 from public.conversations c where c.id = conversation_id and team_id in (c.team_a, c.team_b)));
create policy conversation_reads_update on public.conversation_reads for update to authenticated
  using (private.is_member(team_id)) with check (private.is_member(team_id) and exists (
    select 1 from public.conversations c where c.id = conversation_id and team_id in (c.team_a, c.team_b)));

-- Only triggers need this mutating helper. Policies need read-only helpers, not this one.
revoke execute on function private.system_line(text, text, text) from authenticated;

-- Index the lookups used by moderation, rate limits and cross-team blocking.
create index reports_message_target on public.reports (target_id) where target_kind = 'message';
create index reports_author_recent on public.reports (reporter_user_id, created_at);
create index blocks_reverse on public.blocks (blocked_team_id, blocker_team_id);
create index connections_sender_recent on public.connections (from_team_id, created_at);
create index help_responses_team_recent on public.help_responses (team_id, created_at);
create index help_responses_request on public.help_responses (request_id);
