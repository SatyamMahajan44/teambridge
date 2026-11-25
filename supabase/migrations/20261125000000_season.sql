-- TeamBridge season features: workshop topic requests, workshops and events, design reviews,
-- Build Circles, team journeys and follow-ups.
--
-- Same safety model as the first migration (20261123000000_init.sql):
--   * Every table has row-level security. The anon role has no access.
--   * A team acts only through its own members; only verified teams are visible to other teams or
--     can reach them; blocked teams cannot interact.
--   * Each team writes only its own rows. Shared records (a review, a circle) are split into the
--     owner's row and each participant's own contributions, so no team can rewrite another's words.
--   * Timestamps, statuses that follow from other rows, counts and waitlists are set by the server.

-- ───────────────────────── Helpers ─────────────────────────

-- The signed-in person belongs to this team and the team is verified.
create function private.acts_for(team text) returns boolean
language sql stable security definer set search_path = public as $$
  select private.is_member(team) and private.is_verified(team)
$$;

-- Server-side changes made by triggers (status follow-ups, waitlists, counts).
create function private.is_system() returns boolean
language sql stable as $$
  select private.is_operator() or coalesce(current_setting('teambridge.system', true), '') = 'on'
$$;

-- ───────────────────────── Workshop topic requests ─────────────────────────

create table public.workshop_topics (
  id text primary key check (char_length(id) between 1 and 80),
  team_id text not null references public.teams (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 120),
  -- goal, difficulty, languages, times, setup
  details jsonb not null check (octet_length(details::text) <= 8000),
  created_at timestamptz not null default now()
);
create index workshop_topics_team on public.workshop_topics (team_id);

create table public.topic_interest (
  topic_id text not null references public.workshop_topics (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  language text not null check (char_length(btrim(language)) between 1 and 40),
  time_zone text not null check (char_length(time_zone) between 1 and 64),
  times text not null default '' check (char_length(times) <= 200),
  host boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (topic_id, team_id)
);

create function private.can_see_topic(topic text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.workshop_topics t where t.id = topic and (private.is_verified(t.team_id) or private.is_member(t.team_id) or private.is_moderator()))
$$;

create function private.on_topic_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.created_at := now();
  if (select count(*) from public.workshop_topics where team_id = new.team_id and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many topic requests today. Please try again tomorrow.';
  end if;
  return new;
end $$;
create trigger topic_insert before insert on public.workshop_topics for each row execute function private.on_topic_insert();

create function private.on_interest_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if (new.topic_id, new.team_id) is distinct from (old.topic_id, old.team_id) then raise exception 'Immutable interest fields'; end if;
    new.created_at := old.created_at;
  else
    new.created_at := now();
  end if;
  return new;
end $$;
create trigger interest_change before insert or update on public.topic_interest for each row execute function private.on_interest_change();

-- ───────────────────────── Workshops and events ─────────────────────────

create table public.events (
  id text primary key check (char_length(id) between 1 and 80),
  kind text not null check (kind in ('hosted', 'external')),
  status text not null check (status in ('pending-review', 'changes-requested', 'approved', 'declined', 'cancelled')),
  -- The hosting team, or the team that listed an external event.
  owner_team_id text not null references public.teams (id) on delete cascade,
  topic_request_id text references public.workshop_topics (id) on delete set null,
  topic text not null check (char_length(btrim(topic)) between 3 and 120),
  starts_at timestamptz not null,
  time_zone text not null check (char_length(time_zone) between 1 and 64),
  capacity int not null check (capacity between 1 and 1000),
  capacity_unit text not null check (capacity_unit in ('teams', 'people')),
  -- description, language, difficulty, duration, format, location, prerequisites, materials, external listing...
  details jsonb not null check (octet_length(details::text) <= 20000),
  changes jsonb not null default '[]' check (octet_length(changes::text) <= 20000),
  review_notes jsonb not null default '[]' check (octet_length(review_notes::text) <= 20000),
  created_at timestamptz not null default now(),
  check (kind = 'hosted' or topic_request_id is null)
);
create index events_owner on public.events (owner_team_id);

-- How to join (link or venue): only for the host, moderators and teams with a confirmed place.
create table public.event_join_info (
  event_id text primary key references public.events (id) on delete cascade,
  join_info text not null default '' check (char_length(join_info) <= 1000)
);

create table public.event_registrations (
  id text primary key check (char_length(id) between 1 and 80),
  event_id text not null references public.events (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  status text not null check (status in ('going', 'waitlist', 'cancelled')),
  participants int check (participants is null or participants between 1 and 50),
  created_at timestamptz not null default now()
);
create unique index event_registrations_active on public.event_registrations (event_id, team_id) where status <> 'cancelled';
create index event_registrations_team on public.event_registrations (team_id);

create function private.can_see_event(ev text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.events e where e.id = ev and (
    (e.status in ('approved', 'cancelled') and private.is_verified(e.owner_team_id)) or private.is_member(e.owner_team_id) or private.is_moderator()))
$$;

create function private.owns_event(ev text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.events e where e.id = ev and private.is_member(e.owner_team_id))
$$;

-- Places taken by confirmed registrations, in the event's capacity unit.
create function private.event_places(ev text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when e.capacity_unit = 'people' then coalesce(r.participants, 1) else 1 end), 0)::int
  from public.event_registrations r join public.events e on e.id = r.event_id
  where r.event_id = ev and r.status = 'going'
$$;

create function private.on_event_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.status := 'pending-review';
  new.changes := '[]';
  new.review_notes := '[]';
  new.created_at := now();
  if new.topic_request_id is not null and not private.can_see_topic(new.topic_request_id) then raise exception 'Unknown topic request'; end if;
  if (select count(*) from public.events where owner_team_id = new.owner_team_id and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many event submissions today. Please try again tomorrow.';
  end if;
  return new;
end $$;
create trigger event_insert before insert on public.events for each row execute function private.on_event_insert();

-- Moderators review submissions; the owning team resubmits, reschedules an approved event or cancels.
create function private.on_event_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  content_changed boolean := (new.topic, new.capacity, new.capacity_unit, new.details) is distinct from (old.topic, old.capacity, old.capacity_unit, old.details);
  time_changed boolean := (new.starts_at, new.time_zone) is distinct from (old.starts_at, old.time_zone);
begin
  if (new.id, new.kind, new.owner_team_id, new.topic_request_id, new.created_at) is distinct from (old.id, old.kind, old.owner_team_id, old.topic_request_id, old.created_at) then
    raise exception 'Immutable event fields';
  end if;
  if not (new.changes @> old.changes and new.review_notes @> old.review_notes) then raise exception 'Event history is append-only'; end if;
  if private.is_moderator() or private.is_system() then
    if new.status is distinct from old.status and not (
      (old.status in ('pending-review', 'changes-requested') and new.status in ('approved', 'declined', 'changes-requested'))
      or (new.status = 'cancelled' and old.status not in ('cancelled', 'declined'))) then
      raise exception 'Event cannot move from % to %', old.status, new.status;
    end if;
    return new;
  end if;
  if old.status = 'changes-requested' and new.status = 'pending-review' then
    null; -- A resubmission may change any detail.
  elsif content_changed then
    raise exception 'Event details change only when resubmitting after a review';
  elsif new.status is distinct from old.status then
    if not (new.status = 'cancelled' and old.status not in ('cancelled', 'declined')) then raise exception 'Event cannot move from % to %', old.status, new.status; end if;
  elsif time_changed and old.status <> 'approved' then
    raise exception 'Only an approved event can be rescheduled';
  end if;
  return new;
end $$;
create trigger event_update before update on public.events for each row execute function private.on_event_update();

-- Registrations: the server decides between a place and the waitlist, so capacity is never exceeded.
create function private.on_registration_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare e public.events;
begin
  select * into e from public.events where id = new.event_id for update;
  if e is null or e.status <> 'approved' or e.kind <> 'hosted' then raise exception 'This event is not open for registration'; end if;
  if e.starts_at <= now() then raise exception 'This event has already started'; end if;
  if new.team_id = e.owner_team_id then raise exception 'The host team does not register for its own event'; end if;
  if private.is_blocked(new.team_id, e.owner_team_id) then raise exception 'These teams have blocked each other'; end if;
  if e.capacity_unit = 'teams' then new.participants := null; end if;
  new.created_at := now();
  new.status := case when private.event_places(e.id) + (case when e.capacity_unit = 'people' then coalesce(new.participants, 1) else 1 end) <= e.capacity then 'going' else 'waitlist' end;
  return new;
end $$;
create trigger registration_insert before insert on public.event_registrations for each row execute function private.on_registration_insert();

create function private.on_registration_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.id, new.event_id, new.team_id, new.participants, new.created_at) is distinct from (old.id, old.event_id, old.team_id, old.participants, old.created_at) then
    raise exception 'Registrations cannot be edited';
  end if;
  if new.status is distinct from old.status and not private.is_system() and not (new.status = 'cancelled' and old.status in ('going', 'waitlist')) then
    raise exception 'A registration can only be cancelled';
  end if;
  return new;
end $$;
create trigger registration_update before update on public.event_registrations for each row execute function private.on_registration_update();

-- A freed place goes to the waitlist, in order.
create function private.after_registration_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare e public.events; w public.event_registrations;
begin
  if not (old.status = 'going' and new.status = 'cancelled') then return null; end if;
  select * into e from public.events where id = new.event_id for update;
  perform set_config('teambridge.system', 'on', true);
  for w in select * from public.event_registrations where event_id = e.id and status = 'waitlist' order by created_at loop
    exit when private.event_places(e.id) + (case when e.capacity_unit = 'people' then coalesce(w.participants, 1) else 1 end) > e.capacity;
    update public.event_registrations set status = 'going' where id = w.id;
  end loop;
  perform set_config('teambridge.system', 'off', true);
  return null;
end $$;
create trigger registration_promote after update on public.event_registrations for each row execute function private.after_registration_update();

-- Attendance totals for events the person may see. A view, so teams see how full an event is
-- without seeing which other teams registered.
create view public.event_attendance as
  select e.id as event_id, private.event_places(e.id) as places
  from public.events e
  where (e.status in ('approved', 'cancelled') and private.is_verified(e.owner_team_id)) or private.is_member(e.owner_team_id) or private.is_moderator();

-- ───────────────────────── Design reviews ─────────────────────────

create table public.design_reviews (
  id text primary key check (char_length(id) between 1 and 80),
  team_id text not null references public.teams (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  status text not null check (status in ('draft', 'open', 'reviewing', 'testing', 'completed', 'archived')),
  visibility text not null check (visibility in ('public', 'private')),
  -- [{teamId, mode, at}]: teams asked for feedback. They can read a private review.
  invited jsonb not null default '[]' check (jsonb_typeof(invited) = 'array' and octet_length(invited::text) <= 20000),
  -- category, question, goal, approach, constraints, alternatives, tests, observations, season, versions, links, attachments, due, language, helpId
  details jsonb not null check (octet_length(details::text) <= 400000),
  results jsonb not null default '[]' check (octet_length(results::text) <= 40000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index design_reviews_team on public.design_reviews (team_id);

create table public.review_posts (
  id text primary key check (char_length(id) between 1 and 80),
  review_id text not null references public.design_reviews (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  kind text not null check (kind in ('feedback', 'question', 'reply')),
  body text not null default '' check (char_length(body) <= 4000),
  structure jsonb check (structure is null or octet_length(structure::text) <= 20000),
  reply_to text references public.review_posts (id) on delete cascade,
  attachments jsonb check (attachments is null or octet_length(attachments::text) <= 400000),
  helpful boolean not null default false,
  created_at timestamptz not null default now()
);
create index review_posts_review on public.review_posts (review_id, created_at);

create table public.review_offers (
  review_id text not null references public.design_reviews (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (review_id, team_id)
);

-- A team's own bookmark ("saved") or notification subscription ("follow").
create table public.review_marks (
  review_id text not null references public.design_reviews (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  kind text not null check (kind in ('saved', 'follow')),
  primary key (review_id, team_id, kind)
);

-- Live review sessions between the reviewing team and one invited team.
create table public.review_meetings (
  id text primary key check (char_length(id) between 1 and 80),
  review_id text not null references public.design_reviews (id) on delete cascade,
  peer_team_id text not null references public.teams (id) on delete cascade,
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

create function private.can_see_review(rev text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.design_reviews r where r.id = rev and (
    private.is_member(r.team_id)
    or (r.status <> 'draft' and private.is_verified(r.team_id) and (
      r.visibility = 'public' or exists (select 1 from jsonb_array_elements(r.invited) i where private.is_member(i ->> 'teamId'))))))
$$;

create function private.owns_review(rev text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.design_reviews r where r.id = rev and private.is_member(r.team_id))
$$;

create function private.review_open(rev text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.design_reviews r where r.id = rev and r.status in ('open', 'reviewing', 'testing'))
$$;

create function private.on_review_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare allowed text[];
begin
  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'open') then raise exception 'A new review starts as a draft or open'; end if;
    new.invited := '[]';
    new.results := '[]';
    new.created_at := now();
    new.updated_at := now();
    if (select count(*) from public.design_reviews where team_id = new.team_id and created_at > now() - interval '1 day') >= 10 then
      raise exception 'Too many design reviews today. Please try again tomorrow.';
    end if;
    return new;
  end if;
  if (new.id, new.team_id, new.created_at) is distinct from (old.id, old.team_id, old.created_at) then raise exception 'Immutable review fields'; end if;
  if not (new.results @> old.results) then raise exception 'Test results are append-only'; end if;
  -- Feedback and invitations were given on a private review; they never become public.
  if old.visibility = 'private' and new.visibility = 'public'
     and (jsonb_array_length(old.invited) > 0 or exists (select 1 from public.review_posts p where p.review_id = old.id)) then
    raise exception 'A private review that other teams have seen cannot be made public';
  end if;
  if new.status is distinct from old.status then
    allowed := case old.status
      when 'draft' then array['open'] when 'open' then array['reviewing', 'testing', 'completed', 'archived']
      when 'reviewing' then array['testing', 'completed', 'archived'] when 'testing' then array['reviewing', 'completed', 'archived']
      when 'completed' then array['open', 'archived'] when 'archived' then array['open'] end;
    if not (new.status = any (allowed)) then raise exception 'Review cannot move from % to %', old.status, new.status; end if;
  elsif old.status = 'archived' and (new.title, new.visibility, new.details, new.invited) is distinct from (old.title, old.visibility, old.details, old.invited) then
    raise exception 'Reopen an archived review before editing it';
  end if;
  if exists (select 1 from jsonb_array_elements(new.invited) i
             where not (old.invited @> jsonb_build_array(i))
               and (i ->> 'teamId' = new.team_id or not private.is_verified(i ->> 'teamId') or private.is_blocked(new.team_id, i ->> 'teamId'))) then
    raise exception 'Only verified teams that have not blocked you can be invited';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger review_change before insert or update on public.design_reviews for each row execute function private.on_review_change();

create function private.on_review_post_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.design_reviews; parent public.review_posts;
begin
  select * into r from public.design_reviews where id = new.review_id;
  if r.status not in ('open', 'reviewing', 'testing') then raise exception 'This review is not taking feedback'; end if;
  if private.is_blocked(new.team_id, r.team_id) then raise exception 'These teams have blocked each other'; end if;
  if new.kind = 'feedback' and new.team_id = r.team_id then raise exception 'Teams do not review their own design'; end if;
  if new.reply_to is not null then
    select * into parent from public.review_posts where id = new.reply_to and review_id = new.review_id;
    if parent is null or private.is_blocked(new.team_id, parent.team_id) then raise exception 'Unknown post'; end if;
  end if;
  if btrim(new.body) = '' and not exists (select 1 from jsonb_each_text(coalesce(new.structure, '{}')) f where btrim(f.value) <> '') then
    raise exception 'Write something before posting';
  end if;
  if (select count(*) from public.review_posts where team_id = new.team_id and created_at > now() - interval '1 day') >= 60 then
    raise exception 'Too many review posts today. Please try again tomorrow.';
  end if;
  new.helpful := false;
  new.created_at := now();
  return new;
end $$;
create trigger review_post_insert before insert on public.review_posts for each row execute function private.on_review_post_insert();

-- The first outside feedback moves an open review to "reviewing".
create function private.after_review_post_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'feedback' then
    perform set_config('teambridge.system', 'on', true);
    update public.design_reviews set status = 'reviewing' where id = new.review_id and status = 'open' and team_id <> new.team_id;
    perform set_config('teambridge.system', 'off', true);
  end if;
  return null;
end $$;
create trigger review_post_feedback after insert on public.review_posts for each row execute function private.after_review_post_insert();

create function private.on_review_post_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.id, new.review_id, new.team_id, new.kind, new.body, new.structure, new.reply_to, new.attachments, new.created_at)
     is distinct from (old.id, old.review_id, old.team_id, old.kind, old.body, old.structure, old.reply_to, old.attachments, old.created_at) then
    raise exception 'Review posts cannot be edited';
  end if;
  if new.helpful is distinct from old.helpful and old.kind <> 'feedback' then raise exception 'Only feedback can be marked helpful'; end if;
  return new;
end $$;
create trigger review_post_update before update on public.review_posts for each row execute function private.on_review_post_update();

create function private.on_review_offer_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.design_reviews;
begin
  select * into r from public.design_reviews where id = new.review_id;
  if r.team_id = new.team_id or private.is_blocked(new.team_id, r.team_id) or r.status not in ('open', 'reviewing', 'testing') then
    raise exception 'You cannot offer to review this design';
  end if;
  new.created_at := now();
  return new;
end $$;
create trigger review_offer_insert before insert on public.review_offers for each row execute function private.on_review_offer_insert();

-- Review sessions: proposed by either side, answered by the other, only while the peer is invited live.
create function private.on_review_meeting_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.design_reviews;
begin
  select * into r from public.design_reviews where id = new.review_id;
  if r is null then raise exception 'Unknown review'; end if;
  if new.proposed_by_team_id not in (r.team_id, new.peer_team_id) then raise exception 'Unknown proposer'; end if;
  if private.is_blocked(r.team_id, new.peer_team_id) and not (tg_op = 'UPDATE' and new.status in ('cancelled', 'declined') and new.status is distinct from old.status) then
    raise exception 'These teams have blocked each other';
  end if;
  if tg_op = 'INSERT' then
    if not (r.invited @> jsonb_build_array(jsonb_build_object('teamId', new.peer_team_id, 'mode', 'live'))) or r.status not in ('open', 'reviewing', 'testing') then
      raise exception 'Live sessions need a live review invitation';
    end if;
    if new.status <> 'proposed' or not private.acts_for(new.proposed_by_team_id) then raise exception 'A session is proposed by your own team'; end if;
    new.created_at := now();
    return new;
  end if;
  if (new.review_id, new.peer_team_id, new.proposed_by_team_id, new.starts_at, new.duration_minutes, new.created_at, new.replaces)
     is distinct from (old.review_id, old.peer_team_id, old.proposed_by_team_id, old.starts_at, old.duration_minutes, old.created_at, old.replaces) then
    raise exception 'Immutable session fields';
  end if;
  if (new.link, new.note) is distinct from (old.link, old.note) and not (old.status = 'proposed' and private.is_member(old.proposed_by_team_id)) then
    raise exception 'Link and note cannot change once the other team has answered';
  end if;
  if new.status is distinct from old.status then
    if old.status = 'proposed' and new.status in ('confirmed', 'declined') and not private.is_member(old.proposed_by_team_id) then null;
    elsif new.status in ('cancelled', 'superseded') and old.status in ('proposed', 'confirmed') then null;
    else raise exception 'Session cannot move from % to %', old.status, new.status;
    end if;
  end if;
  return new;
end $$;
create trigger review_meeting_change before insert or update on public.review_meetings for each row execute function private.on_review_meeting_change();

-- ───────────────────────── Build Circles ─────────────────────────

create table public.circles (
  id text primary key check (char_length(id) between 1 and 80),
  facilitator_team_id text not null references public.teams (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  capacity int not null check (capacity between 2 and 12),
  joining text not null check (joining in ('open', 'invite')),
  archived boolean not null default false,
  -- Maintained by the server, so teams outside the circle see how full it is without seeing who is in it.
  member_count int not null default 0,
  -- purpose, type, topics, languages, rhythm, format, region, experience, commitment, agenda
  details jsonb not null check (octet_length(details::text) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.circle_members (
  circle_id text not null references public.circles (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  -- The team chose to show this circle on its public profile.
  public boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (circle_id, team_id)
);
create index circle_members_team on public.circle_members (team_id);

create table public.circle_requests (
  id text primary key default gen_random_uuid()::text,
  circle_id text not null references public.circles (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  kind text not null check (kind in ('application', 'invitation')),
  status text not null check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create unique index circle_requests_pending on public.circle_requests (circle_id, team_id) where status = 'pending';

-- Discussion posts and workspace entries (resources, progress, actions, notes, check-ins, links).
create table public.circle_posts (
  id text primary key check (char_length(id) between 1 and 80),
  circle_id text not null references public.circles (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  kind text not null check (kind in ('discussion', 'resource', 'progress', 'action', 'notes', 'check-in', 'review', 'help')),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  link text check (link is null or char_length(link) <= 500),
  owner_team_id text references public.teams (id) on delete set null,
  done boolean not null default false,
  attachments jsonb check (attachments is null or octet_length(attachments::text) <= 400000),
  created_at timestamptz not null default now()
);
create index circle_posts_circle on public.circle_posts (circle_id, created_at);

create table public.circle_slots (
  id text primary key check (char_length(id) between 1 and 80),
  circle_id text not null references public.circles (id) on delete cascade,
  proposed_by_team_id text not null references public.teams (id) on delete cascade,
  starts_at timestamptz not null,
  duration_minutes int not null check (duration_minutes between 15 and 180),
  status text not null check (status in ('proposed', 'confirmed', 'cancelled', 'superseded')),
  facilitator_team_id text references public.teams (id) on delete set null,
  replaces text references public.circle_slots (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.circle_slot_responses (
  slot_id text not null references public.circle_slots (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  response text not null check (response in ('yes', 'no')),
  primary key (slot_id, team_id)
);

create function private.circle_has(c text, team text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.circle_members m where m.circle_id = c and m.team_id = team)
$$;

-- The signed-in person belongs to a member team of the circle.
create function private.in_circle(c text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.circle_members m where m.circle_id = c and private.is_member(m.team_id))
$$;

create function private.facilitates(c text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.circles x where x.id = c and private.acts_for(x.facilitator_team_id))
$$;

create function private.slot_circle(slot text) returns text
language sql stable security definer set search_path = public as $$
  select circle_id from public.circle_slots where id = slot
$$;

create function private.on_circle_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.circles where facilitator_team_id = new.facilitator_team_id and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Too many circles today. Please try again tomorrow.';
  end if;
  new.archived := false;
  new.member_count := 0;
  new.created_at := now();
  new.updated_at := now();
  return new;
end $$;
create trigger circle_insert before insert on public.circles for each row execute function private.on_circle_insert();

create function private.after_circle_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.circle_members (circle_id, team_id) values (new.id, new.facilitator_team_id);
  return null;
end $$;
create trigger circle_facilitator after insert on public.circles for each row execute function private.after_circle_insert();

create function private.on_circle_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.id, new.created_at) is distinct from (old.id, old.created_at) then raise exception 'Immutable circle fields'; end if;
  if new.member_count is distinct from old.member_count and not private.is_system() then raise exception 'Member count is kept by the server'; end if;
  if private.is_system() then return new; end if;
  if old.archived then raise exception 'This circle is archived'; end if;
  if not private.is_member(old.facilitator_team_id) then
    -- A moderator may only archive.
    if not (private.is_moderator() and new.archived and (new.facilitator_team_id, new.name, new.capacity, new.joining, new.details) is not distinct from (old.facilitator_team_id, old.name, old.capacity, old.joining, old.details)) then
      raise exception 'Only the facilitator changes a circle';
    end if;
  end if;
  if new.facilitator_team_id is distinct from old.facilitator_team_id and not private.circle_has(old.id, new.facilitator_team_id) then
    raise exception 'The new facilitator must be a member team';
  end if;
  if new.capacity < old.member_count then raise exception 'Capacity cannot be below the current number of teams'; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger circle_update before update on public.circles for each row execute function private.on_circle_update();

-- Archiving cancels upcoming meetings.
create function private.after_circle_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.archived and not old.archived then
    update public.circle_slots set status = 'cancelled' where circle_id = new.id and starts_at > now() and status in ('proposed', 'confirmed');
  end if;
  return null;
end $$;
create trigger circle_archived after update on public.circles for each row execute function private.after_circle_update();

create function private.after_member_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare c text := coalesce(new.circle_id, old.circle_id);
begin
  perform set_config('teambridge.system', 'on', true);
  update public.circles set member_count = (select count(*) from public.circle_members where circle_id = c) where id = c;
  if tg_op = 'DELETE' then
    -- A leaving team hands its upcoming facilitation back and its answers no longer count.
    update public.circle_slots s set facilitator_team_id = (select facilitator_team_id from public.circles where id = c)
      where s.circle_id = c and s.facilitator_team_id = old.team_id and s.starts_at > now();
    delete from public.circle_slot_responses r using public.circle_slots s where r.slot_id = s.id and s.circle_id = c and r.team_id = old.team_id;
  end if;
  perform set_config('teambridge.system', 'off', true);
  return null;
end $$;
create trigger circle_member_count after insert or delete on public.circle_members for each row execute function private.after_member_change();

create function private.on_member_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.circle_id, new.team_id, new.joined_at) is distinct from (old.circle_id, old.team_id, old.joined_at) then raise exception 'Memberships cannot be moved'; end if;
  return new;
end $$;
create trigger circle_member_update before update on public.circle_members for each row execute function private.on_member_flag();

create function private.on_circle_request_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.circles;
begin
  select * into c from public.circles where id = new.circle_id for update;
  if c.archived then raise exception 'This circle is archived'; end if;
  if tg_op = 'INSERT' then
    if private.circle_has(c.id, new.team_id) then raise exception 'This team is already in the circle'; end if;
    if c.member_count >= c.capacity then raise exception 'This circle is full'; end if;
    if private.is_blocked(c.facilitator_team_id, new.team_id) then raise exception 'These teams have blocked each other'; end if;
    if new.kind = 'application' and not (c.joining = 'open' and private.acts_for(new.team_id)) then raise exception 'This circle joins by invitation'; end if;
    if new.kind = 'invitation' and not (private.acts_for(c.facilitator_team_id) and private.is_verified(new.team_id)) then raise exception 'Only the facilitator invites verified teams'; end if;
    if (select count(*) from public.circle_requests where circle_id = c.id and created_at > now() - interval '1 day') >= 30 then
      raise exception 'Too many requests for this circle today. Please try again tomorrow.';
    end if;
    new.status := 'pending';
    new.created_at := now();
    new.decided_at := null;
    return new;
  end if;
  if (new.id, new.circle_id, new.team_id, new.kind, new.created_at) is distinct from (old.id, old.circle_id, old.team_id, old.kind, old.created_at) then
    raise exception 'Immutable request fields';
  end if;
  if new.status is distinct from old.status then
    if old.status <> 'pending' then raise exception 'This request was already answered'; end if;
    if new.status = 'withdrawn' and old.kind = 'application' and private.is_member(old.team_id) then null;
    elsif new.status in ('accepted', 'declined') and old.kind = 'application' and private.acts_for(c.facilitator_team_id) then null;
    elsif new.status in ('accepted', 'declined') and old.kind = 'invitation' and private.acts_for(old.team_id) then null;
    else raise exception 'You cannot answer this request';
    end if;
    if new.status = 'accepted' then
      if c.member_count >= c.capacity then raise exception 'This circle is full'; end if;
      if private.is_blocked(c.facilitator_team_id, old.team_id) then raise exception 'These teams have blocked each other'; end if;
      insert into public.circle_members (circle_id, team_id) values (c.id, old.team_id) on conflict do nothing;
    end if;
    new.decided_at := now();
  end if;
  return new;
end $$;
create trigger circle_request_change before insert or update on public.circle_requests for each row execute function private.on_circle_request_change();

create function private.on_circle_post_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.circles;
begin
  select * into c from public.circles where id = new.circle_id;
  if tg_op = 'INSERT' then
    if c.archived then raise exception 'This circle is archived'; end if;
    if new.owner_team_id is not null and (new.kind <> 'action' or not private.circle_has(c.id, new.owner_team_id)) then raise exception 'Actions are assigned to member teams'; end if;
    if (select count(*) from public.circle_posts where team_id = new.team_id and created_at > now() - interval '1 day') >= 100 then
      raise exception 'Too many circle posts today. Please try again tomorrow.';
    end if;
    new.done := false;
    new.created_at := now();
    return new;
  end if;
  if (new.id, new.circle_id, new.team_id, new.kind, new.body, new.link, new.owner_team_id, new.attachments, new.created_at)
     is distinct from (old.id, old.circle_id, old.team_id, old.kind, old.body, old.link, old.owner_team_id, old.attachments, old.created_at) then
    raise exception 'Circle posts cannot be edited';
  end if;
  if new.done is distinct from old.done and not (old.kind = 'action' and (private.is_member(c.facilitator_team_id) or private.is_member(old.team_id) or private.is_member(old.owner_team_id))) then
    raise exception 'Only the facilitator, the author or the assigned team completes an action';
  end if;
  return new;
end $$;
create trigger circle_post_change before insert or update on public.circle_posts for each row execute function private.on_circle_post_change();

create function private.on_circle_slot_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare c public.circles; replaced public.circle_slots;
begin
  select * into c from public.circles where id = new.circle_id;
  if tg_op = 'INSERT' then
    if c.archived then raise exception 'This circle is archived'; end if;
    if new.starts_at <= now() then raise exception 'Choose a time in the future'; end if;
    if exists (select 1 from public.circle_slots s where s.circle_id = c.id and s.starts_at = new.starts_at and s.status in ('proposed', 'confirmed')) then
      raise exception 'That time is already proposed';
    end if;
    if new.replaces is not null then
      select * into replaced from public.circle_slots where id = new.replaces and circle_id = c.id;
      if not private.acts_for(c.facilitator_team_id) or replaced is null or replaced.status <> 'confirmed' or replaced.starts_at <= now() then
        raise exception 'Only the facilitator reschedules an upcoming meeting';
      end if;
    end if;
    new.status := 'proposed';
    new.facilitator_team_id := null;
    new.created_at := now();
    return new;
  end if;
  if (new.id, new.circle_id, new.proposed_by_team_id, new.starts_at, new.duration_minutes, new.replaces, new.created_at)
     is distinct from (old.id, old.circle_id, old.proposed_by_team_id, old.starts_at, old.duration_minutes, old.replaces, old.created_at) then
    raise exception 'Immutable meeting fields';
  end if;
  if private.is_system() then return new; end if;
  if old.starts_at <= now() then raise exception 'This meeting has already started'; end if;
  if new.status is distinct from old.status and not (old.status in ('proposed', 'confirmed') and new.status in ('confirmed', 'cancelled', 'superseded')) then
    raise exception 'Meeting cannot move from % to %', old.status, new.status;
  end if;
  if new.facilitator_team_id is not null and new.facilitator_team_id is distinct from old.facilitator_team_id and not private.circle_has(c.id, new.facilitator_team_id) then
    raise exception 'The session facilitator must be a member team';
  end if;
  return new;
end $$;
create trigger circle_slot_change before insert or update on public.circle_slots for each row execute function private.on_circle_slot_change();

create function private.on_slot_response() returns trigger
language plpgsql security definer set search_path = public as $$
declare s public.circle_slots;
begin
  select * into s from public.circle_slots where id = new.slot_id;
  if tg_op = 'UPDATE' and (new.slot_id, new.team_id) is distinct from (old.slot_id, old.team_id) then raise exception 'Immutable response fields'; end if;
  if s.status not in ('proposed', 'confirmed') or s.starts_at <= now() then raise exception 'This meeting is no longer open'; end if;
  if not private.circle_has(s.circle_id, new.team_id) then raise exception 'Only member teams answer'; end if;
  return new;
end $$;
create trigger slot_response before insert or update on public.circle_slot_responses for each row execute function private.on_slot_response();

-- ───────────────────────── Team journeys ─────────────────────────

-- A team's own season plan. Private to the team.
create table public.journeys (
  team_id text primary key references public.teams (id) on delete cascade,
  plan jsonb not null check (octet_length(plan::text) <= 200000),
  updated_at timestamptz not null default now()
);

create function private.on_journey_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.team_id is distinct from old.team_id then raise exception 'Immutable journey fields'; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger journey_change before insert or update on public.journeys for each row execute function private.on_journey_change();

-- ───────────────────────── Follow-ups ("we tried your idea") ─────────────────────────

create table public.followups (
  id text primary key check (char_length(id) between 1 and 80),
  team_id text not null references public.teams (id) on delete cascade,
  -- {kind: 'review' | 'feedback' | 'resource', id, teamId, reviewId?, title?}
  source jsonb not null check (octet_length(source::text) <= 2000),
  published boolean not null default false,
  -- adapted, why, tested, results, limits, link, attachments
  details jsonb not null check (octet_length(details::text) <= 400000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index followups_team on public.followups (team_id);

create function private.on_followup_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare review_id text := case new.source ->> 'kind' when 'review' then new.source ->> 'id' when 'feedback' then new.source ->> 'reviewId' end;
begin
  if tg_op = 'UPDATE' then
    if (new.id, new.team_id, new.created_at) is distinct from (old.id, old.team_id, old.created_at) then raise exception 'Immutable follow-up fields'; end if;
  else
    new.created_at := now();
  end if;
  -- Only work that was shared publicly can be credited publicly.
  if new.published and review_id is not null and not exists (select 1 from public.design_reviews r where r.id = review_id and r.visibility = 'public' and r.status <> 'draft') then
    raise exception 'Only follow-ups on public reviews can be published';
  end if;
  if new.published and new.source ->> 'kind' = 'resource' and not private.is_verified(new.source ->> 'teamId') then
    raise exception 'Only follow-ups on public resources can be published';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger followup_change before insert or update on public.followups for each row execute function private.on_followup_change();

-- ───────────────────────── Row-level security ─────────────────────────

alter table public.workshop_topics enable row level security;
alter table public.topic_interest enable row level security;
alter table public.events enable row level security;
alter table public.event_join_info enable row level security;
alter table public.event_registrations enable row level security;
alter table public.design_reviews enable row level security;
alter table public.review_posts enable row level security;
alter table public.review_offers enable row level security;
alter table public.review_marks enable row level security;
alter table public.review_meetings enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;
alter table public.circle_requests enable row level security;
alter table public.circle_posts enable row level security;
alter table public.circle_slots enable row level security;
alter table public.circle_slot_responses enable row level security;
alter table public.journeys enable row level security;
alter table public.followups enable row level security;

-- Topic requests and interest: visible to signed-in teams; each team writes its own.
create policy workshop_topics_read on public.workshop_topics for select to authenticated using (private.can_see_topic(id));
create policy workshop_topics_insert on public.workshop_topics for insert to authenticated with check (private.acts_for(team_id));

create policy topic_interest_read on public.topic_interest for select to authenticated using (private.can_see_topic(topic_id));
create policy topic_interest_insert on public.topic_interest for insert to authenticated with check (private.acts_for(team_id) and private.can_see_topic(topic_id));
create policy topic_interest_update on public.topic_interest for update to authenticated using (private.is_member(team_id)) with check (private.acts_for(team_id));
create policy topic_interest_delete on public.topic_interest for delete to authenticated using (private.is_member(team_id));

-- Events: approved listings are public to signed-in teams; submissions stay with their team and moderators.
create policy events_read on public.events for select to authenticated using (private.can_see_event(id));
create policy events_insert on public.events for insert to authenticated with check (private.acts_for(owner_team_id));
create policy events_update on public.events for update to authenticated
  using (private.acts_for(owner_team_id) or private.is_moderator()) with check (private.acts_for(owner_team_id) or private.is_moderator());

create policy event_join_info_read on public.event_join_info for select to authenticated using (
  private.owns_event(event_id) or private.is_moderator()
  or exists (select 1 from public.event_registrations r where r.event_id = event_join_info.event_id and r.status = 'going' and private.is_member(r.team_id))
);
create policy event_join_info_insert on public.event_join_info for insert to authenticated with check (private.owns_event(event_id) or private.is_moderator());
create policy event_join_info_update on public.event_join_info for update to authenticated
  using (private.owns_event(event_id) or private.is_moderator()) with check (private.owns_event(event_id) or private.is_moderator());

-- Registrations: your own team's, and the host sees who registered for its event.
create policy event_registrations_read on public.event_registrations for select to authenticated using (
  private.is_member(team_id) or private.owns_event(event_id) or private.is_moderator()
);
create policy event_registrations_insert on public.event_registrations for insert to authenticated with check (private.acts_for(team_id) and private.can_see_event(event_id));
create policy event_registrations_update on public.event_registrations for update to authenticated using (private.is_member(team_id)) with check (private.is_member(team_id));

-- Design reviews.
create policy design_reviews_read on public.design_reviews for select to authenticated using (private.can_see_review(id));
create policy design_reviews_insert on public.design_reviews for insert to authenticated with check (private.is_member(team_id));
create policy design_reviews_update on public.design_reviews for update to authenticated using (private.is_member(team_id)) with check (private.is_member(team_id));

create policy review_posts_read on public.review_posts for select to authenticated using (private.can_see_review(review_id));
create policy review_posts_insert on public.review_posts for insert to authenticated with check (private.acts_for(team_id) and private.can_see_review(review_id));
create policy review_posts_update on public.review_posts for update to authenticated using (private.owns_review(review_id)) with check (private.owns_review(review_id));

create policy review_offers_read on public.review_offers for select to authenticated using (private.is_member(team_id) or private.owns_review(review_id));
create policy review_offers_insert on public.review_offers for insert to authenticated with check (private.acts_for(team_id) and private.can_see_review(review_id));

create policy review_marks_read on public.review_marks for select to authenticated using (private.is_member(team_id) or private.owns_review(review_id));
create policy review_marks_insert on public.review_marks for insert to authenticated with check (private.is_member(team_id) and private.can_see_review(review_id));
create policy review_marks_delete on public.review_marks for delete to authenticated using (private.is_member(team_id));

create policy review_meetings_read on public.review_meetings for select to authenticated using (private.owns_review(review_id) or private.is_member(peer_team_id));
create policy review_meetings_insert on public.review_meetings for insert to authenticated with check (private.owns_review(review_id) or private.is_member(peer_team_id));
create policy review_meetings_update on public.review_meetings for update to authenticated
  using (private.owns_review(review_id) or private.is_member(peer_team_id)) with check (private.owns_review(review_id) or private.is_member(peer_team_id));

-- Build Circles: anyone signed in can find a circle; only member teams see inside it.
create policy circles_read on public.circles for select to authenticated using (
  private.is_verified(facilitator_team_id) or private.in_circle(id) or private.is_moderator()
);
create policy circles_insert on public.circles for insert to authenticated with check (private.acts_for(facilitator_team_id));
create policy circles_update on public.circles for update to authenticated
  using (private.is_member(facilitator_team_id) or private.is_moderator()) with check (private.in_circle(id) or private.is_moderator());

create policy circle_members_read on public.circle_members for select to authenticated using (
  private.in_circle(circle_id) or public or private.is_member(team_id) or private.is_moderator()
);
create policy circle_members_update on public.circle_members for update to authenticated using (private.is_member(team_id)) with check (private.is_member(team_id));
-- Any member team except the facilitator may leave (hand over facilitation first).
create policy circle_members_delete on public.circle_members for delete to authenticated using (
  private.is_member(team_id) and not exists (select 1 from public.circles c where c.id = circle_id and c.facilitator_team_id = team_id)
);

create policy circle_requests_read on public.circle_requests for select to authenticated using (
  private.is_member(team_id) or private.facilitates(circle_id) or private.is_moderator()
);
create policy circle_requests_insert on public.circle_requests for insert to authenticated with check (
  (kind = 'application' and private.acts_for(team_id)) or (kind = 'invitation' and private.facilitates(circle_id))
);
create policy circle_requests_update on public.circle_requests for update to authenticated
  using (private.is_member(team_id) or private.facilitates(circle_id)) with check (private.is_member(team_id) or private.facilitates(circle_id));

create policy circle_posts_read on public.circle_posts for select to authenticated using (private.in_circle(circle_id));
create policy circle_posts_insert on public.circle_posts for insert to authenticated with check (private.acts_for(team_id) and private.circle_has(circle_id, team_id));
create policy circle_posts_update on public.circle_posts for update to authenticated using (private.in_circle(circle_id)) with check (private.in_circle(circle_id));

create policy circle_slots_read on public.circle_slots for select to authenticated using (private.in_circle(circle_id));
create policy circle_slots_insert on public.circle_slots for insert to authenticated with check (
  private.acts_for(proposed_by_team_id) and private.circle_has(circle_id, proposed_by_team_id)
);
create policy circle_slots_update on public.circle_slots for update to authenticated using (private.facilitates(circle_id)) with check (private.facilitates(circle_id));

create policy circle_slot_responses_read on public.circle_slot_responses for select to authenticated using (private.in_circle(private.slot_circle(slot_id)));
create policy circle_slot_responses_insert on public.circle_slot_responses for insert to authenticated with check (private.acts_for(team_id));
create policy circle_slot_responses_update on public.circle_slot_responses for update to authenticated using (private.is_member(team_id)) with check (private.acts_for(team_id));

-- Journeys: the team only.
create policy journeys_all on public.journeys for all to authenticated using (private.is_member(team_id)) with check (private.is_member(team_id));

-- Follow-ups: the team, and everyone once published by a verified team.
create policy followups_read on public.followups for select to authenticated using (
  private.is_member(team_id) or (published and private.is_verified(team_id)) or private.is_moderator()
);
create policy followups_insert on public.followups for insert to authenticated with check (private.is_member(team_id));
create policy followups_update on public.followups for update to authenticated using (private.is_member(team_id)) with check (private.is_member(team_id));

-- ───────────────────────── Grants ─────────────────────────

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
-- Re-grant the first migration's table access (the revoke above covers every table).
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
-- Season tables.
grant select, insert on public.workshop_topics to authenticated;
grant select, insert, update, delete on public.topic_interest to authenticated;
grant select, insert, update on public.events to authenticated;
grant select, insert, update on public.event_join_info to authenticated;
grant select, insert, update on public.event_registrations to authenticated;
grant select on public.event_attendance to authenticated;
grant select, insert, update on public.design_reviews to authenticated;
grant select, insert, update on public.review_posts to authenticated;
grant select, insert on public.review_offers to authenticated;
grant select, insert, delete on public.review_marks to authenticated;
grant select, insert, update on public.review_meetings to authenticated;
grant select, insert, update on public.circles to authenticated;
grant select, update, delete on public.circle_members to authenticated;
grant select, insert, update on public.circle_requests to authenticated;
grant select, insert, update on public.circle_posts to authenticated;
grant select, insert, update on public.circle_slots to authenticated;
grant select, insert, update on public.circle_slot_responses to authenticated;
grant select, insert, update on public.journeys to authenticated;
grant select, insert, update on public.followups to authenticated;
