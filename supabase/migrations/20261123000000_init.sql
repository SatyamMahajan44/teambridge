-- TeamBridge schema with row-level security.
--
-- Safety model (see docs/DEPLOY.md and the Code of Conduct):
--   * Accounts are for adults only (coaches and mentors who attest they are 18+ and screened under
--     their program's youth protection rules). Students take part through their team, never through
--     a private account, so there is no private adult-student channel.
--   * Conversations are team-to-team and readable by every member of both teams (observable and
--     interruptible). Messages cannot be edited or deleted by users.
--   * New teams are 'pending' until a moderator verifies them. Pending or suspended teams cannot
--     appear in the directory, send requests, post on the Help Board or message anyone.
--   * Moderators are listed in public.moderators by the operator (SQL editor), never from the client.
--     They can read reports, the reported messages only, and change a team's verification.
--
-- Every table has RLS enabled. The anon role gets no table access at all.

-- ───────────────────────── Accounts and moderators ─────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 60),
  role_kind text not null check (role_kind in ('coach', 'mentor')),
  adult_attested boolean not null check (adult_attested),
  ypp_attested boolean not null check (ypp_attested),
  policies_version text not null check (char_length(policies_version) between 1 and 40),
  policies_accepted_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.moderators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

-- ───────────────────────── Teams ─────────────────────────

create table public.teams (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  number text check (number is null or number ~ '^[0-9]{1,6}$'),
  country text not null check (country ~ '^[A-Z]{2}$'),
  city text not null check (char_length(city) between 1 and 80),
  time_zone text not null check (char_length(time_zone) between 1 and 64),
  languages text[] not null default '{}' check (cardinality(languages) <= 20),
  seasons_active int not null default 0 check (seasons_active between 0 and 50),
  experience text not null check (experience in ('rookie', 'developing', 'veteran')),
  about text not null default '' check (char_length(about) <= 1200),
  offers text[] not null default '{}' check (cardinality(offers) <= 20),
  needs text[] not null default '{}' check (cardinality(needs) <= 20),
  hardware text[] not null default '{}' check (cardinality(hardware) <= 20),
  programming text not null check (programming in ('blocks', 'onbot-java', 'android-studio', 'other')),
  tools text[] not null default '{}' check (cardinality(tools) <= 30),
  sdk_version text check (sdk_version is null or char_length(sdk_version) <= 40),
  library_versions jsonb not null default '{}' check (octet_length(library_versions::text) <= 4000),
  mode text not null check (mode in ('remote', 'in-person', 'either')),
  schedule jsonb not null default '{"windows":[],"exceptions":[]}' check (octet_length(schedule::text) <= 20000),
  capacity int not null default 0 check (capacity between 0 and 3),
  one_time_help boolean not null default true,
  mentoring_paused boolean not null default false,
  support_types text[] not null default '{}',
  workshop_interests jsonb not null default '{"topics":[],"levels":[]}' check (octet_length(workshop_interests::text) <= 2000),
  looking_for jsonb check (looking_for is null or octet_length(looking_for::text) <= 500),
  resources jsonb not null default '[]' check (octet_length(resources::text) <= 4000),
  accepting_requests boolean not null default true,
  last_active_at timestamptz,
  availability_confirmed_at timestamptz,
  capacity_updated_at timestamptz,
  verification text not null default 'pending' check (verification in ('pending', 'verified', 'suspended')),
  -- Null after the creator deletes their account.
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Private team contact. Never readable outside the team.
create table public.team_private (
  team_id text primary key references public.teams (id) on delete cascade,
  contact_email text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact_email) <= 254),
  coach_confirmed boolean not null check (coach_confirmed)
);

create table public.team_members (
  team_id text not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'coach', 'mentor')),
  added_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index team_members_user on public.team_members (user_id);

create table public.team_invites (
  code text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  team_id text not null references public.teams (id) on delete cascade,
  role text not null default 'mentor' check (role in ('coach', 'mentor')),
  created_by uuid default auth.uid() references auth.users (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  created_at timestamptz not null default now()
);

create table public.blocks (
  blocker_team_id text not null references public.teams (id) on delete cascade,
  blocked_team_id text not null references public.teams (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_team_id, blocked_team_id),
  check (blocker_team_id <> blocked_team_id)
);

-- ───────────────────────── Connections, meetings, conversations ─────────────────────────

create table public.connections (
  id text primary key check (char_length(id) between 1 and 80),
  from_team_id text not null references public.teams (id) on delete cascade,
  to_team_id text not null references public.teams (id) on delete cascade,
  topic text not null check (char_length(topic) <= 40),
  goal text not null check (char_length(goal) <= 400),
  support_type text not null check (support_type in ('one-time', 'recurring', 'exchange')),
  preferred_times text not null default '' check (char_length(preferred_times) <= 160),
  requested_time jsonb,
  intro text not null check (char_length(intro) <= 600),
  status text not null check (status in ('pending', 'declined', 'withdrawn', 'expired', 'active', 'paused', 'completed', 'closed')),
  expires_at timestamptz,
  help_request_id text,
  shared_goal text check (shared_goal is null or char_length(shared_goal) <= 400),
  next_step text check (next_step is null or char_length(next_step) <= 400),
  notes jsonb not null default '[]',
  check_ins jsonb not null default '[]',
  tasks jsonb not null default '[]',
  reminders jsonb not null default '[]',
  history jsonb not null default '[]',
  closed_note text check (closed_note is null or char_length(closed_note) <= 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_team_id <> to_team_id),
  check (octet_length(notes::text) + octet_length(check_ins::text) + octet_length(tasks::text) + octet_length(reminders::text) + octet_length(history::text) <= 200000)
);
create index connections_from on public.connections (from_team_id);
create index connections_to on public.connections (to_team_id);

-- Actions a team marked private stay with that team only.
create table public.private_tasks (
  id text primary key check (char_length(id) between 1 and 80),
  team_id text not null references public.teams (id) on delete cascade,
  connection_id text not null references public.connections (id) on delete cascade,
  task jsonb not null check (octet_length(task::text) <= 2000)
);

create table public.meetings (
  id text primary key check (char_length(id) between 1 and 80),
  connection_id text not null references public.connections (id) on delete cascade,
  proposed_by_team_id text not null references public.teams (id) on delete cascade,
  starts_at timestamptz not null,
  duration_minutes int not null check (duration_minutes between 15 and 480),
  link text check (link is null or (link ~ '^https://' and char_length(link) <= 500)),
  note text check (note is null or char_length(note) <= 600),
  status text not null check (status in ('proposed', 'confirmed', 'declined', 'cancelled', 'superseded')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  superseded_by text,
  replaces text
);

create table public.conversations (
  id text primary key check (char_length(id) between 1 and 200),
  team_a text not null references public.teams (id) on delete cascade,
  team_b text not null references public.teams (id) on delete cascade,
  status text not null check (status in ('request', 'active', 'declined', 'blocked')),
  status_before_block text check (status_before_block is null or status_before_block in ('request', 'active', 'declined')),
  requested_by text not null references public.teams (id) on delete cascade,
  connection_id text references public.connections (id) on delete set null,
  created_at timestamptz not null default now(),
  check (team_a <> team_b),
  check (requested_by in (team_a, team_b)),
  -- Same rule as conversationId() in the app; with the primary key this means one conversation per pair.
  check (id = 'cv-' || least(team_a collate "C", team_b collate "C") || '~' || greatest(team_a collate "C", team_b collate "C"))
);

-- Read position and mute, per team, so the two teams never overwrite each other.
create table public.conversation_reads (
  conversation_id text not null references public.conversations (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  last_read_at timestamptz,
  muted boolean not null default false,
  primary key (conversation_id, team_id)
);

create table public.messages (
  id text primary key check (char_length(id) between 1 and 200),
  conversation_id text not null references public.conversations (id) on delete cascade,
  -- Null only for system lines ("X accepted the connection").
  sender_team_id text references public.teams (id) on delete cascade,
  -- Kept for accountability; null only after the author deleted their account.
  sender_user_id uuid default auth.uid() references auth.users (id) on delete set null,
  sender_role text,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  kind text not null check (kind in ('text', 'system')),
  attachments jsonb check (attachments is null or octet_length(attachments::text) <= 400000),
  created_at timestamptz not null default now(),
  check ((kind = 'system') = (sender_team_id is null))
);
create index messages_conversation on public.messages (conversation_id, created_at);
create index messages_sender_recent on public.messages (sender_user_id, created_at);

-- ───────────────────────── Help Board ─────────────────────────

create table public.help_requests (
  id text primary key check (char_length(id) between 1 and 80),
  team_id text not null references public.teams (id) on delete cascade,
  title text not null check (char_length(title) between 8 and 100),
  category text not null check (category in ('programming', 'cad', 'electronics', 'troubleshooting', 'organization', 'outreach', 'documentation', 'rules')),
  -- Remaining fields (description, expected, actual, tried, links, environment...) as one document.
  details jsonb not null check (octet_length(details::text) <= 20000),
  status text not null check (status in ('open', 'in-progress', 'resolved', 'closed')),
  accepted_response_id text,
  resolution_summary text check (resolution_summary is null or char_length(resolution_summary) <= 1000),
  solution_published boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.help_responses (
  id text primary key check (char_length(id) between 1 and 80),
  request_id text not null references public.help_requests (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  kind text not null check (kind in ('reply', 'question')),
  helpful boolean not null default false,
  created_at timestamptz not null default now()
);

-- ───────────────────────── Moderation ─────────────────────────

create table public.reports (
  id text primary key check (char_length(id) between 1 and 80),
  reporter_team_id text not null references public.teams (id) on delete cascade,
  reporter_user_id uuid default auth.uid() references auth.users (id) on delete set null,
  target_kind text not null check (target_kind in ('team', 'message', 'help-request', 'help-reply', 'event')),
  target_id text not null check (char_length(target_id) <= 200),
  target_team_id text not null references public.teams (id) on delete cascade,
  reason text not null check (reason in ('youth-protection', 'inaccurate', 'inappropriate', 'private-info', 'unsafe', 'spam')),
  details text not null default '' check (char_length(details) <= 2000),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  review_note text check (review_note is null or char_length(review_note) <= 1000),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ───────────────────────── Helper functions ─────────────────────────
-- In the private schema, which Supabase's API does not expose, so they cannot be called over RPC.

create schema private;
-- SECURITY DEFINER so policies can check membership without recursive RLS.

create function private.is_moderator() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.moderators where user_id = auth.uid())
$$;

create function private.has_profile() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid())
$$;

create function private.is_member(team text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where team_id = team and user_id = auth.uid())
$$;

create function private.is_team_admin(team text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where team_id = team and user_id = auth.uid() and role in ('owner', 'coach'))
$$;

create function private.is_verified(team text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.teams where id = team and verification = 'verified')
$$;

create function private.is_blocked(a text, b text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks where (blocker_team_id = a and blocked_team_id = b) or (blocker_team_id = b and blocked_team_id = a))
$$;

create function private.in_conversation(conv text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversations c where c.id = conv and (private.is_member(c.team_a) or private.is_member(c.team_b)))
$$;

create function private.in_connection(conn text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.connections c where c.id = conn and (private.is_member(c.from_team_id) or private.is_member(c.to_team_id)))
$$;

create function private.can_see_help(req text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.help_requests r where r.id = req and (private.is_verified(r.team_id) or private.is_member(r.team_id) or private.is_moderator()))
$$;

-- True for the operator (SQL editor, service role): anything not running as an end-user role.
create function private.is_operator() returns boolean
language sql stable as $$
  select coalesce(nullif(current_setting('role', true), ''), 'none') not in ('authenticated', 'anon')
$$;

-- While a conversation request waits, the requester gets one message per reply from the other team
-- (plus the intro of a connection request it just sent).
create function private.request_turn(conv text, team text, msg text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from public.messages m where m.conversation_id = conv and m.sender_team_id = team
      and m.created_at >= coalesce((select max(o.created_at) from public.messages o where o.conversation_id = conv and o.sender_team_id is not null and o.sender_team_id <> team), '-infinity'::timestamptz))
  or exists (select 1 from public.connections c where c.from_team_id = team and c.status = 'pending' and msg = 'm-' || c.id || '-intro')
$$;

-- The acting person belongs to a verified team on this side of the pair.
create function private.acts_verified(a text, b text) returns boolean
language sql stable security definer set search_path = public as $$
  select (private.is_member(a) and private.is_verified(a)) or (private.is_member(b) and private.is_verified(b))
$$;

-- Server-written conversation line, such as "Bravo accepted the connection." Clients cannot post these.
create function private.system_line(a text, b text, body text) returns void
language plpgsql security definer set search_path = public as $$
declare conv text := 'cv-' || least(a collate "C", b collate "C") || '~' || greatest(a collate "C", b collate "C");
begin
  if exists (select 1 from public.conversations where id = conv) then
    insert into public.messages (id, conversation_id, sender_team_id, body, kind) values ('sys-' || gen_random_uuid(), conv, null, body, 'system');
  end if;
end $$;

create function private.message_reported(msg text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.reports r where r.target_kind = 'message' and r.target_id = msg)
$$;

-- ───────────────────────── Triggers ─────────────────────────

-- New team: creator must have a profile, at most 3 teams created per account, always starts pending,
-- and the creator becomes its owner.
create function private.on_team_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not private.has_profile() then raise exception 'Complete your profile before creating a team'; end if;
  if (select count(*) from public.teams where created_by = auth.uid()) >= 3 then raise exception 'Team limit reached'; end if;
  new.created_by := auth.uid();
  new.verification := 'pending';
  new.created_at := now();
  return new;
end $$;
create trigger team_insert before insert on public.teams for each row execute function private.on_team_insert();

create function private.after_team_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.team_members (team_id, user_id, role) values (new.id, new.created_by, 'owner');
  return null;
end $$;
create trigger team_owner after insert on public.teams for each row execute function private.after_team_insert();

-- Only moderators change verification; nobody changes who created a team.
create function private.on_team_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- created_by may only become null, when its account is deleted.
  if (new.created_by is distinct from old.created_by and new.created_by is not null) or new.created_at is distinct from old.created_at then raise exception 'Immutable team fields'; end if;
  if new.verification is distinct from old.verification and not (private.is_moderator() or private.is_operator() or coalesce(current_setting('teambridge.system', true), '') = 'on') then raise exception 'Only moderators change verification'; end if;
  return new;
end $$;
create trigger team_update before update on public.teams for each row execute function private.on_team_update();

create function private.on_member_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.team_id, new.user_id, new.added_at) is distinct from (old.team_id, old.user_id, old.added_at) then raise exception 'Memberships cannot be moved'; end if;
  return new;
end $$;
create trigger member_update before update on public.team_members for each row execute function private.on_member_update();

-- Invites: the server chooses the code and the expiry.
create function private.on_invite_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
  new.expires_at := now() + interval '7 days';
  new.created_by := auth.uid();
  new.created_at := now();
  return new;
end $$;
create trigger invite_insert before insert on public.team_invites for each row execute function private.on_invite_insert();

-- New requests: the server sets time and expiry; at most 10 a day per team.
create function private.on_connection_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.created_at := now();
  new.updated_at := now();
  new.expires_at := now() + interval '14 days';
  if (select count(*) from public.connections where from_team_id = new.from_team_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many requests today. Please try again tomorrow.';
  end if;
  return new;
end $$;
create trigger connection_insert before insert on public.connections for each row execute function private.on_connection_insert();

-- Connection status changes follow the request lifecycle.
create function private.on_connection_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare blocked boolean := private.is_blocked(old.from_team_id, old.to_team_id);
begin
  if (new.from_team_id, new.to_team_id, new.topic, new.goal, new.support_type, new.intro, new.created_at, new.expires_at, new.requested_time, new.help_request_id)
     is distinct from (old.from_team_id, old.to_team_id, old.topic, old.goal, old.support_type, old.intro, old.created_at, old.expires_at, old.requested_time, old.help_request_id) then
    raise exception 'Immutable connection fields';
  end if;
  -- After a block, the only change is withdrawing a pending request.
  if blocked and not (old.status = 'pending' and new.status = 'withdrawn') then raise exception 'These teams have blocked each other'; end if;
  if not blocked and not private.acts_verified(old.from_team_id, old.to_team_id) and not (old.status = 'pending' and new.status = 'expired') then
    raise exception 'Only verified teams can update a connection';
  end if;
  -- The record of what happened can grow but never be rewritten.
  if not (new.history @> old.history and new.notes @> old.notes and new.check_ins @> old.check_ins and new.reminders @> old.reminders) then
    raise exception 'History, notes, check-ins and reminders are append-only';
  end if;
  if new.status is distinct from old.status then
    if old.status = 'pending' and new.status in ('active', 'declined') and private.is_member(old.to_team_id) then null;
    elsif old.status = 'pending' and new.status = 'withdrawn' and (private.is_member(old.from_team_id) or blocked) then null;
    elsif old.status = 'pending' and new.status = 'expired' and old.expires_at is not null and old.expires_at <= now() then null;
    elsif old.status in ('active', 'paused') and new.status in ('active', 'paused', 'completed', 'closed') then null;
    else raise exception 'Connection cannot move from % to %', old.status, new.status;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger connection_update before update on public.connections for each row execute function private.on_connection_update();

create function private.after_connection_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'pending' and new.status = 'active' then
    perform private.system_line(new.from_team_id, new.to_team_id, (select name from public.teams where id = new.to_team_id) || ' accepted the connection.');
  end if;
  return null;
end $$;
create trigger connection_accepted after update on public.connections for each row execute function private.after_connection_update();

create function private.on_conversation_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  other_side boolean := private.is_member(case when old.requested_by = old.team_a then old.team_b else old.team_a end);
  blocked boolean := private.is_blocked(old.team_a, old.team_b);
  linked boolean := exists (select 1 from public.connections c where c.status in ('active', 'paused')
    and ((c.from_team_id = old.team_a and c.to_team_id = old.team_b) or (c.from_team_id = old.team_b and c.to_team_id = old.team_a)));
begin
  if (new.team_a, new.team_b, new.created_at) is distinct from (old.team_a, old.team_b, old.created_at) then raise exception 'Immutable conversation fields'; end if;
  -- Only the team that declined may reopen; it then becomes the requester.
  if old.status = 'declined' and new.status = 'request' and not (new.requested_by <> old.requested_by and private.is_member(new.requested_by) and not blocked) then
    raise exception 'Only the team that declined can reopen this conversation';
  end if;
  if new.requested_by is distinct from old.requested_by and not (old.status = 'declined' and new.status = 'request') then raise exception 'Requester cannot change'; end if;
  if new.status is distinct from old.status then
    if new.status = 'blocked' and blocked then null;
    elsif old.status = 'blocked' and not blocked and new.status = coalesce(old.status_before_block, 'declined') then null;
    elsif old.status = 'request' and new.status = 'active' and (other_side or linked) and not blocked then null;
    elsif old.status = 'request' and new.status = 'declined' then null;
    elsif old.status = 'declined' and new.status = 'request' then null;
    elsif new.status = 'active' and linked and not blocked then null;
    else raise exception 'Conversation cannot move from % to %', old.status, new.status;
    end if;
    if old.status = 'request' and new.status = 'active' and not linked then
      perform private.system_line(old.team_a, old.team_b, (select name from public.teams where id = case when old.requested_by = old.team_a then old.team_b else old.team_a end) || ' accepted the conversation request.');
    end if;
  end if;
  return new;
end $$;
create trigger conversation_update before update on public.conversations for each row execute function private.on_conversation_update();

-- Messages: the author is always the signed-in user; the role comes from their membership;
-- at most 20 messages a minute per account.
create function private.on_message_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.sender_user_id := auth.uid();
  new.created_at := now();
  if new.sender_team_id is not null then
    new.sender_role := (select role from public.team_members where team_id = new.sender_team_id and user_id = auth.uid());
  else
    new.sender_role := null;
  end if;
  if (select count(*) from public.messages where sender_user_id = auth.uid() and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Too many messages. Please wait a minute.';
  end if;
  return new;
end $$;
create trigger message_insert before insert on public.messages for each row execute function private.on_message_insert();

create function private.on_meeting_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.connections;
begin
  select * into c from public.connections where id = new.connection_id;
  if c is null then raise exception 'Unknown connection'; end if;
  if private.is_blocked(c.from_team_id, c.to_team_id) and not (tg_op = 'UPDATE' and new.status in ('cancelled', 'declined') and new.status is distinct from old.status) then
    raise exception 'These teams have blocked each other';
  end if;
  if not private.acts_verified(c.from_team_id, c.to_team_id) then raise exception 'Only verified teams can schedule meetings'; end if;
  if tg_op = 'INSERT' then
    new.created_at := now();
    if new.status = 'proposed' and private.is_member(new.proposed_by_team_id) then null;
    -- Saying yes to the exact time the requester asked for in its request confirms it straight away.
    elsif new.status = 'confirmed' and new.proposed_by_team_id = c.from_team_id and private.is_member(c.to_team_id) and not private.is_member(c.from_team_id)
      and c.requested_time is not null and (c.requested_time->>'startsAt')::timestamptz = new.starts_at and (c.requested_time->>'durationMinutes')::int = new.duration_minutes then null;
    else raise exception 'A meeting is proposed by your own team and confirmed by the other team';
    end if;
    return new;
  end if;
  if (new.connection_id, new.proposed_by_team_id, new.starts_at, new.duration_minutes, new.created_at, new.replaces)
     is distinct from (old.connection_id, old.proposed_by_team_id, old.starts_at, old.duration_minutes, old.created_at, old.replaces) then
    raise exception 'Immutable meeting fields';
  end if;
  -- The link and note can only be changed by the proposer while it is still a proposal.
  if (new.link, new.note) is distinct from (old.link, old.note) and not (old.status = 'proposed' and private.is_member(old.proposed_by_team_id)) then
    raise exception 'Link and note cannot change once the other team has answered';
  end if;
  if new.superseded_by is distinct from old.superseded_by and new.status <> 'superseded' then raise exception 'Only a superseded meeting points to its replacement'; end if;
  if new.status is distinct from old.status then
    if old.status = 'proposed' and new.status in ('confirmed', 'declined') and not private.is_member(old.proposed_by_team_id) then null;
    elsif new.status in ('cancelled', 'superseded') and old.status in ('proposed', 'confirmed') then null;
    else raise exception 'Meeting cannot move from % to %', old.status, new.status;
    end if;
  end if;
  return new;
end $$;
create trigger meeting_change before insert or update on public.meetings for each row execute function private.on_meeting_change();

-- Help responses: authors cannot be changed; only the requesting team may change "helpful".
create function private.on_help_response_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.request_id, new.team_id, new.message, new.kind, new.created_at) is distinct from (old.request_id, old.team_id, old.message, old.kind, old.created_at) then
    raise exception 'Replies cannot be edited';
  end if;
  return new;
end $$;
create function private.on_help_response_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.created_at := now();
  if (select count(*) from public.help_responses where team_id = new.team_id and created_at > now() - interval '1 day') >= 50 then
    raise exception 'Too many replies today. Please try again tomorrow.';
  end if;
  return new;
end $$;
create trigger help_response_insert before insert on public.help_responses for each row execute function private.on_help_response_insert();

create trigger help_response_update before update on public.help_responses for each row execute function private.on_help_response_update();

create function private.on_help_request_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.team_id, new.created_at) is distinct from (old.team_id, old.created_at) then raise exception 'Immutable help fields'; end if;
  return new;
end $$;
create trigger help_request_update before update on public.help_requests for each row execute function private.on_help_request_update();

-- Reports: always filed open by the signed-in user; only moderators review, and the review is stamped.
create function private.on_report_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.reports where reporter_user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
      raise exception 'Too many reports today. For anything urgent, contact a coach or local authorities.';
    end if;
    new.reporter_user_id := auth.uid();
    new.status := 'open';
    new.review_note := null; new.reviewed_by := null; new.reviewed_at := null;
    new.created_at := now();
  else
    if (new.reporter_team_id, new.reporter_user_id, new.target_kind, new.target_id, new.target_team_id, new.reason, new.details, new.created_at)
       is distinct from (old.reporter_team_id, old.reporter_user_id, old.target_kind, old.target_id, old.target_team_id, old.reason, old.details, old.created_at) then
      raise exception 'Reports cannot be edited';
    end if;
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end $$;
create trigger report_change before insert or update on public.reports for each row execute function private.on_report_change();

-- ───────────────────────── Invites ─────────────────────────

create function public.join_team(invite_code text) returns text
language plpgsql security definer set search_path = public as $$
declare inv public.team_invites;
begin
  if not private.has_profile() then raise exception 'Complete your profile first'; end if;
  select * into inv from public.team_invites where code = invite_code and expires_at > now();
  if inv is null then raise exception 'This invite code is not valid or has expired'; end if;
  insert into public.team_members (team_id, user_id, role) values (inv.team_id, auth.uid(), inv.role) on conflict do nothing;
  delete from public.team_invites where code = invite_code;
  return inv.team_id;
end $$;

-- Deletes the signed-in person's account. A team where they were the only member is suspended, not
-- deleted, so its messages and any reports stay available to moderators. A team they own that still
-- has other members must be handed over first (Settings > Members).
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if exists (select 1 from public.team_members m where m.user_id = me and m.role = 'owner'
             and exists (select 1 from public.team_members o where o.team_id = m.team_id and o.user_id <> me)) then
    raise exception 'Transfer ownership of your team before deleting your account';
  end if;
  perform set_config('teambridge.system', 'on', true);
  update public.teams t set verification = 'suspended' where exists (select 1 from public.team_members m where m.team_id = t.id and m.user_id = me)
    and not exists (select 1 from public.team_members o where o.team_id = t.id and o.user_id <> me);
  perform set_config('teambridge.system', 'off', true);
  delete from auth.users where id = me;
end $$;

-- Hands team ownership to another member; the previous owner becomes a coach.
create function public.transfer_ownership(team text, new_owner uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.team_members where team_id = team and user_id = auth.uid() and role = 'owner') then raise exception 'Only the owner can transfer ownership'; end if;
  if not exists (select 1 from public.team_members where team_id = team and user_id = new_owner) or new_owner = auth.uid() then raise exception 'Choose another member of this team'; end if;
  update public.team_members set role = 'coach' where team_id = team and user_id = auth.uid();
  update public.team_members set role = 'owner' where team_id = team and user_id = new_owner;
end $$;

-- ───────────────────────── Row-level security ─────────────────────────

alter table public.profiles enable row level security;
alter table public.moderators enable row level security;
alter table public.teams enable row level security;
alter table public.team_private enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invites enable row level security;
alter table public.blocks enable row level security;
alter table public.connections enable row level security;
alter table public.private_tasks enable row level security;
alter table public.meetings enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_reads enable row level security;
alter table public.messages enable row level security;
alter table public.help_requests enable row level security;
alter table public.help_responses enable row level security;
alter table public.reports enable row level security;

-- Profiles: yourself, your teammates and moderators.
create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid() or private.is_moderator()
  or exists (select 1 from public.team_members me join public.team_members them on me.team_id = them.team_id where me.user_id = auth.uid() and them.user_id = profiles.id)
);
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy moderators_self on public.moderators for select to authenticated using (user_id = auth.uid());

-- Teams: the directory shows verified teams to signed-in users; members and moderators see their own.
create policy teams_read on public.teams for select to authenticated using (verification = 'verified' or private.is_member(id) or private.is_moderator());
create policy teams_insert on public.teams for insert to authenticated with check (private.has_profile());
create policy teams_update on public.teams for update to authenticated using (private.is_team_admin(id) or private.is_moderator()) with check (private.is_team_admin(id) or private.is_moderator());

-- Members read their contact; moderators read it to verify a team with its coach. Only team admins write it.
create policy team_private_read on public.team_private for select to authenticated using (private.is_member(team_id) or private.is_moderator());
create policy team_private_insert on public.team_private for insert to authenticated with check (private.is_team_admin(team_id));
create policy team_private_update on public.team_private for update to authenticated using (private.is_team_admin(team_id)) with check (private.is_team_admin(team_id));

create policy team_members_read on public.team_members for select to authenticated using (private.is_member(team_id) or private.is_moderator());
create policy team_members_update on public.team_members for update to authenticated
  using (private.is_team_admin(team_id) and role <> 'owner') with check (private.is_team_admin(team_id) and role <> 'owner');
create policy team_members_delete on public.team_members for delete to authenticated
  using (role <> 'owner' and (user_id = auth.uid() or private.is_team_admin(team_id)));

create policy team_invites_all on public.team_invites for all to authenticated using (private.is_team_admin(team_id)) with check (private.is_team_admin(team_id));

create policy blocks_all on public.blocks for all to authenticated using (private.is_member(blocker_team_id)) with check (private.is_member(blocker_team_id));

-- Connections: both teams read and update; only a verified team starts one, with a verified, unblocked team.
create policy connections_read on public.connections for select to authenticated using (private.is_member(from_team_id) or private.is_member(to_team_id));
create policy connections_insert on public.connections for insert to authenticated with check (
  private.is_member(from_team_id) and private.is_verified(from_team_id) and private.is_verified(to_team_id)
  and not private.is_blocked(from_team_id, to_team_id) and status = 'pending'
);
create policy connections_update on public.connections for update to authenticated
  using (private.is_member(from_team_id) or private.is_member(to_team_id))
  with check (private.is_member(from_team_id) or private.is_member(to_team_id));

create policy private_tasks_all on public.private_tasks for all to authenticated
  using (private.is_member(team_id)) with check (private.is_member(team_id) and private.in_connection(connection_id));

create policy meetings_read on public.meetings for select to authenticated using (private.in_connection(connection_id));
create policy meetings_insert on public.meetings for insert to authenticated with check (
  private.in_connection(connection_id)
  and exists (select 1 from public.connections c where c.id = connection_id and proposed_by_team_id in (c.from_team_id, c.to_team_id) and c.status in ('pending', 'active'))
);
create policy meetings_update on public.meetings for update to authenticated using (private.in_connection(connection_id)) with check (private.in_connection(connection_id));

create policy conversations_read on public.conversations for select to authenticated using (private.is_member(team_a) or private.is_member(team_b));
create policy conversations_insert on public.conversations for insert to authenticated with check (
  private.is_member(requested_by) and private.is_verified(team_a) and private.is_verified(team_b)
  and not private.is_blocked(team_a, team_b)
  and (status = 'request' or (status = 'active' and exists (select 1 from public.connections c where c.status in ('active', 'paused')
    and ((c.from_team_id = team_a and c.to_team_id = team_b) or (c.from_team_id = team_b and c.to_team_id = team_a)))))
);
create policy conversations_update on public.conversations for update to authenticated
  using (private.is_member(team_a) or private.is_member(team_b)) with check (private.is_member(team_a) or private.is_member(team_b));

-- Both teams see read receipts; each team writes only its own row.
create policy conversation_reads_read on public.conversation_reads for select to authenticated using (private.in_conversation(conversation_id));
create policy conversation_reads_insert on public.conversation_reads for insert to authenticated
  with check (private.is_member(team_id) and private.in_conversation(conversation_id));
create policy conversation_reads_update on public.conversation_reads for update to authenticated
  using (private.is_member(team_id)) with check (private.is_member(team_id) and private.in_conversation(conversation_id));

-- Messages: every member of both teams can read; moderators read only reported messages.
create policy messages_read on public.messages for select to authenticated using (
  private.in_conversation(conversation_id) or (private.is_moderator() and private.message_reported(id))
);
create policy messages_insert on public.messages for insert to authenticated with check (
  private.in_conversation(conversation_id)
  and exists (
    select 1 from public.conversations c where c.id = conversation_id
      and not private.is_blocked(c.team_a, c.team_b)
      and (
        messages.kind = 'text' and messages.sender_team_id in (c.team_a, c.team_b) and private.is_member(messages.sender_team_id) and private.is_verified(messages.sender_team_id)
        and (c.status = 'active' or (c.status = 'request' and c.requested_by = messages.sender_team_id and private.request_turn(c.id, messages.sender_team_id, messages.id)))
      )
  )
);

create policy help_requests_read on public.help_requests for select to authenticated using (private.is_verified(team_id) or private.is_member(team_id) or private.is_moderator());
create policy help_requests_insert on public.help_requests for insert to authenticated with check (private.is_member(team_id) and private.is_verified(team_id));
create policy help_requests_update on public.help_requests for update to authenticated using (private.is_member(team_id)) with check (private.is_member(team_id));

create policy help_responses_read on public.help_responses for select to authenticated using (private.can_see_help(request_id));
create policy help_responses_insert on public.help_responses for insert to authenticated with check (
  private.is_member(team_id) and private.is_verified(team_id) and private.can_see_help(request_id) and helpful = false
);
create policy help_responses_update on public.help_responses for update to authenticated
  using (exists (select 1 from public.help_requests r where r.id = request_id and private.is_member(r.team_id)))
  with check (exists (select 1 from public.help_requests r where r.id = request_id and private.is_member(r.team_id)));

create policy reports_read on public.reports for select to authenticated using (private.is_member(reporter_team_id) or private.is_moderator());
create policy reports_insert on public.reports for insert to authenticated with check (private.is_member(reporter_team_id));
create policy reports_update on public.reports for update to authenticated using (private.is_moderator()) with check (private.is_moderator());

-- ───────────────────────── Grants ─────────────────────────

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on schema private from public;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon;
-- Row-level security policies run as the signed-in user, so they need these helpers.
grant execute on all functions in schema private to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.moderators to authenticated;
grant select, insert, update on public.teams to authenticated;
grant select, insert, update on public.team_private to authenticated;
grant select, update, delete on public.team_members to authenticated;
grant select, insert, delete on public.team_invites to authenticated;
grant select, insert, delete on public.blocks to authenticated;
grant select, insert, update on public.connections to authenticated;
grant select, insert, update, delete on public.private_tasks to authenticated;
grant select, insert, update on public.meetings to authenticated;
grant select, insert, update on public.conversations to authenticated;
grant select, insert, update on public.conversation_reads to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert, update on public.help_requests to authenticated;
grant select, insert, update on public.help_responses to authenticated;
grant select, insert, update on public.reports to authenticated;
grant execute on function public.join_team(text) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.transfer_ownership(text, uuid) to authenticated;
