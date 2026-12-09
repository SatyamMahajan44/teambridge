-- TeamBridge community features: the Parts Bank and acknowledgement letters.
--
-- Same safety model as the earlier migrations:
--   * Every table has row-level security and is read-only to clients. Every change goes through one
--     of the functions below, which check who is acting, validate the input and record the time.
--   * Only verified teams act. Blocked teams cannot reach each other.
--
-- Parts Bank
--   * Teams give spare FTC parts to teams that cannot afford them. Nothing is bought or sold.
--   * Open per country (public.parts_bank_regions). It starts with the United Arab Emirates only;
--     opening another country is one row, added by the operator.
--   * A team's description of its circumstances (public.parts_need_statements) is readable only by
--     that team and by moderators, who coordinate the bank. Other teams, including donors, never see it.
--   * Moderators approve every allocation, so parts go to the teams that need them most.
--
-- Acknowledgement letters
--   * A team that helped another team asks it for a letter. The letter must cite a TeamBridge record
--     that links the two teams (a connection, Help Board reply, workshop, parts handover or design
--     review feedback), except outreach collaborations, which may have happened elsewhere.
--   * The receiving team edits the wording; an owner or coach of that team signs it. Once signed it
--     cannot change. It gets a verification code and a SHA-256 fingerprint of its exact wording, and
--     anyone (including judges without an account) can check it with public.verify_letter().
--   * A letter is an acknowledgement from one team to another, never a certification by FIRST or by
--     TeamBridge.

-- ───────────────────────── Parts Bank: regions ─────────────────────────

create table public.parts_bank_regions (
  country text primary key check (country ~ '^[A-Z]{2}$'),
  name text not null check (char_length(name) between 2 and 80),
  opened_at timestamptz not null default now()
);
insert into public.parts_bank_regions (country, name) values ('AE', 'United Arab Emirates');

-- ───────────────────────── Parts Bank: records ─────────────────────────

create table public.parts_needs (
  id text primary key default 'pn-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  team_id text not null references public.teams (id) on delete cascade,
  country text not null references public.parts_bank_regions (country),
  title text not null check (char_length(btrim(title)) between 3 and 100),
  category text not null check (category in ('control', 'motors', 'structure', 'drivetrain', 'electronics', 'sensors', 'tools', 'other')),
  quantity int not null check (quantity between 1 and 100),
  purpose text not null check (char_length(btrim(purpose)) between 10 and 600),
  needed_by date,
  status text not null default 'open' check (status in ('open', 'met', 'closed')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index parts_needs_team on public.parts_needs (team_id);

create table public.parts_offers (
  id text primary key default 'po-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  team_id text not null references public.teams (id) on delete cascade,
  country text not null references public.parts_bank_regions (country),
  name text not null check (char_length(btrim(name)) between 3 and 100),
  category text not null check (category in ('control', 'motors', 'structure', 'drivetrain', 'electronics', 'sensors', 'tools', 'other')),
  condition text not null check (condition in ('new', 'like-new', 'used', 'needs-repair')),
  quantity int not null check (quantity between 1 and 500),
  -- Maintained by the server: quantity minus what coordinators have allocated.
  available int not null check (available >= 0 and available <= quantity),
  details text not null default '' check (char_length(details) <= 1000),
  handover text not null check (handover in ('pickup', 'event', 'either')),
  -- Where the parts are, at city level, copied from the team so donors never type an address.
  area text not null check (char_length(area) between 1 and 80),
  -- Offered in answer to one team's posted need; only that team may request it.
  for_need_id text references public.parts_needs (id) on delete set null,
  status text not null default 'listed' check (status in ('listed', 'withdrawn')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index parts_offers_team on public.parts_offers (team_id);

create table public.parts_requests (
  id text primary key default 'pr-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  offer_id text not null references public.parts_offers (id) on delete cascade,
  team_id text not null references public.teams (id) on delete cascade,
  need_id text references public.parts_needs (id) on delete set null,
  quantity int not null check (quantity between 1 and 500),
  purpose text not null check (char_length(btrim(purpose)) between 10 and 600),
  status text not null default 'requested' check (status in ('requested', 'approved', 'declined', 'withdrawn', 'cancelled', 'received')),
  coordinator_note text check (coordinator_note is null or char_length(coordinator_note) <= 600),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  received_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index parts_requests_offer on public.parts_requests (offer_id);
create index parts_requests_team on public.parts_requests (team_id);
create unique index parts_requests_open on public.parts_requests (offer_id, team_id) where status in ('requested', 'approved');

-- Private: why a team needs help. Only the team and moderators read it.
create table public.parts_need_statements (
  team_id text primary key references public.teams (id) on delete cascade,
  funding text not null check (funding in ('none', 'very-limited', 'limited', 'partial')),
  details text not null check (char_length(btrim(details)) between 20 and 1500),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- ───────────────────────── Acknowledgement letters ─────────────────────────

create table public.ack_letters (
  id text primary key default 'al-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  -- The team that gave the help and asked for the letter.
  -- Nullable so a signed letter stays verifiable after a team is deleted (its names are frozen at signing).
  requester_team_id text references public.teams (id) on delete set null,
  -- The team that received the help, and signs.
  recipient_team_id text references public.teams (id) on delete set null,
  kind text not null check (kind in ('mentorship', 'technical', 'workshop', 'outreach', 'parts')),
  source_kind text check (source_kind in ('connection', 'help', 'event', 'parts', 'review')),
  source_id text check (source_id is null or char_length(source_id) <= 80),
  title text not null check (char_length(btrim(title)) between 5 and 120),
  body text not null check (char_length(btrim(body)) between 80 and 6000),
  period_start date not null,
  period_end date not null,
  request_note text check (request_note is null or char_length(request_note) <= 600),
  -- Small JPEG or PNG data URLs, re-encoded in the browser before upload.
  requester_logo text check (requester_logo is null or (requester_logo ~ '^data:image/(jpeg|png);base64,[A-Za-z0-9+/=]+$' and char_length(requester_logo) <= 200000)),
  recipient_logo text check (recipient_logo is null or (recipient_logo ~ '^data:image/(jpeg|png);base64,[A-Za-z0-9+/=]+$' and char_length(recipient_logo) <= 200000)),
  status text not null default 'requested' check (status in ('requested', 'signed', 'declined', 'withdrawn', 'revoked')),
  edited_by_recipient boolean not null default false,
  decline_note text check (decline_note is null or char_length(decline_note) <= 600),
  requested_by uuid references auth.users (id) on delete set null,
  -- Set when signed, so the letter keeps the names it was signed with.
  requester_name text,
  requester_number text,
  recipient_name text,
  recipient_number text,
  recipient_place text,
  signer_user_id uuid references auth.users (id) on delete set null,
  signer_name text check (signer_name is null or char_length(btrim(signer_name)) between 2 and 80),
  signer_role text check (signer_role is null or char_length(btrim(signer_role)) between 2 and 80),
  signature text check (signature is null or (signature ~ '^data:image/(jpeg|png);base64,[A-Za-z0-9+/=]+$' and char_length(signature) <= 120000)),
  signed_at timestamptz,
  verify_code text unique,
  content_hash text,
  revoked_at timestamptz,
  revoke_note text check (revoke_note is null or char_length(revoke_note) <= 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_team_id <> recipient_team_id),
  check (period_start <= period_end),
  check ((source_kind is null) = (source_id is null)),
  check (status not in ('signed', 'revoked') or (verify_code is not null and content_hash is not null and signed_at is not null and signature is not null))
);
create index ack_letters_requester on public.ack_letters (requester_team_id);
create index ack_letters_recipient on public.ack_letters (recipient_team_id);
create unique index ack_letters_open on public.ack_letters (requester_team_id, recipient_team_id, coalesce(source_id, kind)) where status = 'requested';

-- ───────────────────────── Helpers ─────────────────────────

-- The team's country, when the Parts Bank is open there.
create function private.parts_country(team text) returns text
language sql stable security definer set search_path = public as $$
  select t.country from public.teams t join public.parts_bank_regions r on r.country = t.country where t.id = team
$$;

-- The signed-in person acts for this verified team, and the Parts Bank is open in its country.
create function private.acts_in_parts(team text) returns boolean
language sql stable security definer set search_path = public as $$
  select private.acts_for(team) and private.parts_country(team) is not null
$$;

-- The signed-in person belongs to a verified team in this country.
create function private.in_parts_country(c text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members m join public.teams t on t.id = m.team_id
    where m.user_id = auth.uid() and t.verification = 'verified' and t.country = c)
$$;

create function private.offer_team(offer text) returns text
language sql stable security definer set search_path = public as $$
  select team_id from public.parts_offers where id = offer
$$;

-- One of the signed-in person's teams has a request on this offer, or made an offer for this need.
create function private.requested_offer(offer text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.parts_requests r where r.offer_id = offer and private.is_member(r.team_id))
$$;
create function private.offered_for_need(need text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.parts_offers o where o.for_need_id = need and private.is_member(o.team_id))
    or exists (select 1 from public.parts_requests r where r.need_id = need and private.is_member(private.offer_team(r.offer_id)) and r.status in ('approved', 'received'))
$$;

create function private.new_parts_record_allowed(tbl text, team text, per_day int) returns void
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  execute format('select count(*) from public.%I where team_id = $1 and created_at > now() - interval ''1 day''', tbl) into n using team;
  if n >= per_day then raise exception 'Too many new records today. Please try again tomorrow.'; end if;
end $$;

-- A letter's cited record really links the two teams, with the asking team as the one that helped.
create function private.letter_source_ok(kind text, src text, helper text, helped text) returns boolean
language sql stable security definer set search_path = public as $$
  select case kind
    when 'connection' then exists (select 1 from public.connections c where c.id = src and c.status in ('active', 'paused', 'completed')
      and ((c.from_team_id = helper and c.to_team_id = helped) or (c.from_team_id = helped and c.to_team_id = helper)))
    when 'help' then exists (select 1 from public.help_requests h join public.help_responses r on r.request_id = h.id
      where h.id = src and h.team_id = helped and r.team_id = helper and r.kind = 'reply')
    when 'event' then exists (select 1 from public.events e join public.event_registrations g on g.event_id = e.id
      where e.id = src and e.owner_team_id = helper and e.status = 'approved' and e.starts_at < now() and g.team_id = helped and g.status = 'going')
    when 'parts' then exists (select 1 from public.parts_requests r join public.parts_offers o on o.id = r.offer_id
      where r.id = src and r.status = 'received' and o.team_id = helper and r.team_id = helped)
    when 'review' then exists (select 1 from public.design_reviews d join public.review_posts p on p.review_id = d.id
      where d.id = src and d.team_id = helped and p.team_id = helper and p.kind = 'feedback')
    else false
  end
$$;

-- Normalises a team number for printing.
create function private.team_number(team text) returns text
language sql stable security definer set search_path = public as $$
  select number from public.teams where id = team
$$;

-- ───────────────────────── Parts Bank: functions ─────────────────────────

-- Saves a team's private description of its circumstances.
create function public.parts_save_statement(team text, funding text, details text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not private.acts_in_parts(team) then raise exception 'The Parts Bank is open to verified teams in participating countries'; end if;
  insert into public.parts_need_statements (team_id, funding, details, updated_by, updated_at)
  values (team, funding, btrim(details), auth.uid(), now())
  on conflict (team_id) do update set funding = excluded.funding, details = excluded.details, updated_by = auth.uid(), updated_at = now();
end $$;

-- Creates (id null) or edits a team's posted need.
create function public.parts_save_need(team text, title text, category text, quantity int, purpose text, needed_by date default null, need_id text default null) returns text
language plpgsql security definer set search_path = public as $$
declare rid text;
begin
  if not private.acts_in_parts(team) then raise exception 'The Parts Bank is open to verified teams in participating countries'; end if;
  if not exists (select 1 from public.parts_need_statements where team_id = team) then raise exception 'Tell the coordinators about your team''s situation first'; end if;
  if needed_by is not null and needed_by < current_date then raise exception 'Choose a date that has not passed'; end if;
  if need_id is null then
    perform private.new_parts_record_allowed('parts_needs', team, 10);
    insert into public.parts_needs (team_id, country, title, category, quantity, purpose, needed_by, created_by)
    values (team, private.parts_country(team), btrim(title), category, quantity, btrim(purpose), needed_by, auth.uid()) returning id into rid;
    return rid;
  end if;
  update public.parts_needs n set title = btrim(parts_save_need.title), category = parts_save_need.category, quantity = parts_save_need.quantity,
    purpose = btrim(parts_save_need.purpose), needed_by = parts_save_need.needed_by, updated_at = now()
  where n.id = need_id and n.team_id = team and n.status = 'open' returning n.id into rid;
  if rid is null then raise exception 'This need can no longer be edited'; end if;
  return rid;
end $$;

create function public.parts_close_need(need_id text, met boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.parts_needs set status = case when met then 'met' else 'closed' end, updated_at = now()
  where id = need_id and status = 'open' and private.is_member(team_id);
  if not found then raise exception 'This need is already closed'; end if;
end $$;

-- Creates (id null) or edits a team's contributed parts.
create function public.parts_save_offer(team text, name text, category text, condition text, quantity int, details text, handover text, for_need text default null, offer_id text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  rid text;
  allocated int;
  need public.parts_needs;
begin
  if not private.acts_in_parts(team) then raise exception 'The Parts Bank is open to verified teams in participating countries'; end if;
  if for_need is not null then
    select * into need from public.parts_needs where id = for_need;
    if need is null or need.status <> 'open' or need.country <> private.parts_country(team) then raise exception 'That need is no longer open'; end if;
    if need.team_id = team then raise exception 'Offer parts to another team'; end if;
    if private.is_blocked(team, need.team_id) then raise exception 'These teams have blocked each other'; end if;
  end if;
  if offer_id is null then
    perform private.new_parts_record_allowed('parts_offers', team, 50);
    insert into public.parts_offers (team_id, country, name, category, condition, quantity, available, details, handover, area, for_need_id, created_by)
    values (team, private.parts_country(team), btrim(name), category, condition, quantity, quantity, btrim(coalesce(details, '')), handover,
      (select city from public.teams where id = team), for_need, auth.uid())
    returning id into rid;
    if for_need is not null then
      perform private.system_line(team, need.team_id, (select t.name from public.teams t where t.id = team) || ' offered parts for your Parts Bank need “' || need.title || '”.');
    end if;
    return rid;
  end if;
  perform 1 from public.parts_offers o where o.id = parts_save_offer.offer_id for update;
  select coalesce(sum(r.quantity), 0) into allocated from public.parts_requests r where r.offer_id = parts_save_offer.offer_id and r.status in ('approved', 'received');
  if quantity < allocated then raise exception 'Coordinators have already allocated % of these. The quantity cannot be lower.', allocated; end if;
  update public.parts_offers o set name = btrim(parts_save_offer.name), category = parts_save_offer.category, condition = parts_save_offer.condition,
    quantity = parts_save_offer.quantity, available = parts_save_offer.quantity - allocated, details = btrim(coalesce(parts_save_offer.details, '')),
    handover = parts_save_offer.handover, updated_at = now()
  where o.id = offer_id and o.team_id = team and o.status = 'listed' returning o.id into rid;
  if rid is null then raise exception 'These parts can no longer be edited'; end if;
  return rid;
end $$;

-- Withdraws listed parts. Requests still waiting are declined; approved handovers go ahead.
create function public.parts_withdraw_offer(offer_id text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.parts_offers set status = 'withdrawn', available = 0, updated_at = now()
  where id = offer_id and status = 'listed' and private.is_member(team_id);
  if not found then raise exception 'These parts are no longer listed'; end if;
  update public.parts_requests set status = 'declined', coordinator_note = 'The contributing team withdrew these parts.', decided_at = now(), updated_at = now()
  where parts_requests.offer_id = parts_withdraw_offer.offer_id and status = 'requested';
end $$;

-- A team asks for listed parts. Coordinators decide.
create function public.parts_request(offer_id text, team text, quantity int, purpose text, need_id text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  o public.parts_offers;
  rid text;
begin
  if not private.acts_in_parts(team) then raise exception 'The Parts Bank is open to verified teams in participating countries'; end if;
  if not exists (select 1 from public.parts_need_statements s where s.team_id = team) then raise exception 'Tell the coordinators about your team''s situation first'; end if;
  select * into o from public.parts_offers where id = offer_id;
  if o is null or o.status <> 'listed' or o.country <> private.parts_country(team) then raise exception 'These parts are no longer available'; end if;
  if o.team_id = team then raise exception 'You cannot request your own parts'; end if;
  if private.is_blocked(team, o.team_id) then raise exception 'These teams have blocked each other'; end if;
  -- Parts offered for one team's need are theirs to request while the need is open, then anyone's.
  if o.for_need_id is not null and exists (select 1 from public.parts_needs n where n.id = o.for_need_id and n.status = 'open' and n.team_id <> team) then
    raise exception 'These parts were offered to another team';
  end if;
  if quantity > o.available then raise exception 'Only % available', o.available; end if;
  if need_id is not null and not exists (select 1 from public.parts_needs n where n.id = need_id and n.team_id = team) then raise exception 'Unknown need'; end if;
  perform private.new_parts_record_allowed('parts_requests', team, 10);
  insert into public.parts_requests (offer_id, team_id, need_id, quantity, purpose, created_by)
  values (offer_id, team, coalesce(need_id, o.for_need_id), quantity, btrim(purpose), auth.uid()) returning id into rid;
  return rid;
end $$;

create function public.parts_withdraw_request(request_id text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.parts_requests;
begin
  select * into r from public.parts_requests where id = request_id for update;
  if r is null or not private.is_member(r.team_id) or r.status not in ('requested', 'approved') then raise exception 'This request can no longer be withdrawn'; end if;
  if r.status = 'approved' then
    update public.parts_offers set available = least(quantity, available + r.quantity), updated_at = now() where id = r.offer_id and status = 'listed';
  end if;
  update public.parts_requests set status = 'withdrawn', updated_at = now() where id = request_id;
end $$;

-- The receiving team confirms the parts arrived. This is what a parts acknowledgement letter cites.
-- close_need also marks the linked need as met, in the same transaction.
create function public.parts_confirm_received(request_id text, close_need boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  r public.parts_requests;
  o public.parts_offers;
begin
  update public.parts_requests set status = 'received', received_at = now(), updated_at = now()
  where id = request_id and status = 'approved' and private.is_member(team_id)
  returning * into r;
  if r is null then raise exception 'Only an approved request can be marked as received'; end if;
  select * into o from public.parts_offers where id = r.offer_id;
  perform private.system_line(o.team_id, r.team_id, 'Parts Bank: ' || (select name from public.teams where id = r.team_id) || ' confirmed they received '
    || r.quantity || ' × ' || o.name || '. Thank you for sharing them.');
  if close_need then
    update public.parts_needs n set status = 'met', updated_at = now()
    where n.id = coalesce(r.need_id, o.for_need_id) and n.team_id = r.team_id and n.status = 'open';
  end if;
end $$;

-- Coordinators (moderators) approve, decline or cancel an allocation.
create function public.parts_decide(request_id text, decision text, quantity int default null, note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  r public.parts_requests;
  o public.parts_offers;
  give int;
  conv text;
  clean_note text := nullif(btrim(coalesce(note, '')), '');
begin
  if not private.is_moderator() then raise exception 'Only Parts Bank coordinators decide requests'; end if;
  if clean_note is not null and char_length(clean_note) > 600 then raise exception 'Keep the note under 600 characters'; end if;
  select * into r from public.parts_requests where id = request_id for update;
  if r is null then raise exception 'Unknown request'; end if;
  select * into o from public.parts_offers where id = r.offer_id for update;
  if private.is_member(r.team_id) or private.is_member(o.team_id) then
    raise exception 'Another coordinator must decide requests that involve your own team';
  end if;

  if decision = 'approve' then
    if r.status <> 'requested' then raise exception 'This request has already been decided'; end if;
    if o.status <> 'listed' then raise exception 'These parts are no longer listed'; end if;
    give := coalesce(quantity, r.quantity);
    if give < 1 or give > r.quantity then raise exception 'Approve between 1 and % parts', r.quantity; end if;
    if give > o.available then raise exception 'Only % available', o.available; end if;
    if private.is_blocked(o.team_id, r.team_id) then raise exception 'These teams have blocked each other'; end if;
    update public.parts_offers set available = available - give, updated_at = now() where id = o.id;
    update public.parts_requests set status = 'approved', quantity = give, coordinator_note = clean_note, decided_by = auth.uid(), decided_at = now(), updated_at = now() where id = r.id;
    -- Open a conversation for the handover, unless the teams already have one.
    conv := 'cv-' || least(o.team_id collate "C", r.team_id collate "C") || '~' || greatest(o.team_id collate "C", r.team_id collate "C");
    if not exists (select 1 from public.conversations where id = conv) then
      insert into public.conversations (id, team_a, team_b, status, requested_by)
      values (conv, least(o.team_id collate "C", r.team_id collate "C"), greatest(o.team_id collate "C", r.team_id collate "C"), 'active', o.team_id);
    end if;
    perform private.system_line(o.team_id, r.team_id, 'Parts Bank: a coordinator approved ' || give || ' × ' || o.name || ' for '
      || (select name from public.teams where id = r.team_id) || '. Use this conversation to agree where and when to hand them over, '
      || 'for example at your next FTC event, with an adult from each team. Once the parts arrive, the receiving team marks them received in the Parts Bank.');
  elsif decision = 'decline' then
    if r.status <> 'requested' then raise exception 'This request has already been decided'; end if;
    if clean_note is null then raise exception 'Add a short note for the team'; end if;
    update public.parts_requests set status = 'declined', coordinator_note = clean_note, decided_by = auth.uid(), decided_at = now(), updated_at = now() where id = r.id;
  elsif decision = 'cancel' then
    if r.status <> 'approved' then raise exception 'Only an approved handover can be cancelled'; end if;
    if clean_note is null then raise exception 'Add a short note for both teams'; end if;
    update public.parts_offers p set available = least(p.quantity, p.available + r.quantity), updated_at = now() where p.id = o.id and p.status = 'listed';
    update public.parts_requests set status = 'cancelled', coordinator_note = clean_note, decided_by = auth.uid(), decided_at = now(), updated_at = now() where id = r.id;
  else
    raise exception 'Unknown decision';
  end if;
end $$;

-- ───────────────────────── Letters: functions ─────────────────────────

-- The helping team asks the team it helped for a letter, with a first draft of the wording.
create function public.letter_request(requester text, recipient text, kind text, title text, body text, period_start date, period_end date,
  source_kind text default null, source_id text default null, request_note text default null, requester_logo text default null) returns text
language plpgsql security definer set search_path = public as $$
declare rid text;
begin
  if not private.acts_for(requester) then raise exception 'Only a verified team can ask for a letter'; end if;
  if not private.is_verified(recipient) or requester = recipient then raise exception 'Choose another verified team'; end if;
  if private.is_blocked(requester, recipient) then raise exception 'These teams have blocked each other'; end if;
  if private.is_member(recipient) then raise exception 'You belong to both teams. Ask someone who is only on the team you helped to sign.'; end if;
  if period_end > current_date then raise exception 'The period cannot end in the future'; end if;
  if (source_kind is null) <> (source_id is null) then raise exception 'Unknown activity record'; end if;
  if source_kind is null and kind <> 'outreach' then raise exception 'Choose the TeamBridge activity this letter is about'; end if;
  if source_kind is not null and not private.letter_source_ok(source_kind, source_id, requester, recipient) then
    raise exception 'That activity does not show your team helping this team';
  end if;
  if (select count(*) from public.ack_letters where requester_team_id = requester and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many letter requests today. Please try again tomorrow.';
  end if;
  insert into public.ack_letters (requester_team_id, recipient_team_id, kind, source_kind, source_id, title, body, period_start, period_end, request_note, requester_logo, requested_by)
  values (requester, recipient, kind, source_kind, source_id, btrim(title), btrim(body), period_start, period_end, nullif(btrim(coalesce(request_note, '')), ''), requester_logo, auth.uid())
  returning id into rid;
  perform private.system_line(requester, recipient, (select name from public.teams where id = requester) || ' asked for an acknowledgement letter: “' || btrim(title) || '”.');
  return rid;
end $$;

-- Either team edits the wording before signing. Once the receiving team edits it, the wording is theirs.
create function public.letter_edit(letter_id text, title text, body text, period_start date, period_end date, logo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare l public.ack_letters;
begin
  select * into l from public.ack_letters where id = letter_id for update;
  if l is null or l.status <> 'requested' then raise exception 'This letter can no longer be edited'; end if;
  if period_end > current_date or period_start > period_end then raise exception 'Check the dates'; end if;
  if private.is_member(l.recipient_team_id) and private.is_member(l.requester_team_id) then raise exception 'You belong to both teams, so someone else must edit this letter'; end if;
  if private.is_member(l.recipient_team_id) then
    update public.ack_letters a set title = btrim(letter_edit.title), body = btrim(letter_edit.body), period_start = letter_edit.period_start, period_end = letter_edit.period_end,
      recipient_logo = coalesce(logo, a.recipient_logo), edited_by_recipient = true, updated_at = now() where a.id = letter_id;
  elsif private.is_member(l.requester_team_id) then
    if l.edited_by_recipient then raise exception 'The receiving team has edited this letter. Message them to suggest changes.'; end if;
    update public.ack_letters a set title = btrim(letter_edit.title), body = btrim(letter_edit.body), period_start = letter_edit.period_start, period_end = letter_edit.period_end,
      requester_logo = coalesce(logo, a.requester_logo), updated_at = now() where a.id = letter_id;
  else
    raise exception 'This letter can no longer be edited';
  end if;
end $$;

create function public.letter_withdraw(letter_id text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.ack_letters set status = 'withdrawn', updated_at = now() where id = letter_id and status = 'requested' and private.is_member(requester_team_id);
  if not found then raise exception 'This letter can no longer be withdrawn'; end if;
end $$;

create function public.letter_decline(letter_id text, note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(coalesce(note, ''))) not between 5 and 600 then raise exception 'Add a short note for the other team'; end if;
  update public.ack_letters set status = 'declined', decline_note = btrim(note), updated_at = now() where id = letter_id and status = 'requested' and private.is_team_admin(recipient_team_id) and not private.is_member(requester_team_id);
  if not found then raise exception 'Only an owner or coach of the receiving team can decline this letter'; end if;
end $$;

-- An owner or coach of the receiving team signs. The letter is then fixed and gets its verification code.
-- seen_at is the updated_at the signer was shown, so nobody can sign wording that changed after they read it.
create function public.letter_sign(letter_id text, signer_name text, signer_role text, signature text, seen_at timestamptz, logo text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  l public.ack_letters;
  helper public.teams;
  helped public.teams;
  code text := 'TB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));
  stamp timestamptz := date_trunc('second', now());
begin
  select * into l from public.ack_letters where id = letter_id for update;
  if l is null or l.status <> 'requested' or l.requester_team_id is null or l.recipient_team_id is null then raise exception 'This letter can no longer be signed'; end if;
  if not (private.is_team_admin(l.recipient_team_id) and private.is_verified(l.recipient_team_id)) then raise exception 'Only an owner or coach of the receiving team can sign'; end if;
  if private.is_member(l.requester_team_id) then raise exception 'You belong to both teams, so someone else must sign'; end if;
  if seen_at is null or date_trunc('milliseconds', l.updated_at) <> date_trunc('milliseconds', seen_at) then
    raise exception 'The letter changed since you opened it. Read it again before signing.';
  end if;
  if l.source_kind is not null and not private.letter_source_ok(l.source_kind, l.source_id, l.requester_team_id, l.recipient_team_id) then
    raise exception 'The activity this letter cites is no longer available';
  end if;
  if position('[[' in l.body) > 0 or position('[[' in l.title) > 0 then raise exception 'Replace every [[placeholder]] in the letter before signing'; end if;
  if char_length(btrim(coalesce(signer_name, ''))) not between 2 and 80 or char_length(btrim(coalesce(signer_role, ''))) not between 2 and 80 then raise exception 'Add the signer''s name and role'; end if;
  if signature is null then raise exception 'Add a signature'; end if;
  select * into helper from public.teams where id = l.requester_team_id;
  select * into helped from public.teams where id = l.recipient_team_id;
  update public.ack_letters a set
    status = 'signed',
    recipient_logo = coalesce(logo, a.recipient_logo),
    requester_name = helper.name, requester_number = helper.number,
    recipient_name = helped.name, recipient_number = helped.number, recipient_place = helped.city || ', ' || helped.country,
    signer_user_id = auth.uid(), signer_name = btrim(letter_sign.signer_name), signer_role = btrim(letter_sign.signer_role), signature = letter_sign.signature,
    signed_at = stamp, verify_code = code,
    content_hash = encode(sha256(convert_to(concat_ws(E'\n', code, helper.name, coalesce(helper.number, ''), helped.name, coalesce(helped.number, ''), l.kind, l.title, l.body,
      l.period_start::text, l.period_end::text, btrim(letter_sign.signer_name), btrim(letter_sign.signer_role), to_char(stamp at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), 'UTF8')), 'hex'),
    updated_at = now()
  where a.id = letter_id;
  perform private.system_line(l.requester_team_id, l.recipient_team_id, helped.name || ' signed the acknowledgement letter “' || l.title || '”.');
  return code;
end $$;

-- The receiving team can withdraw its signature, for example after a mistake. Verification then says so.
create function public.letter_revoke(letter_id text, note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if char_length(btrim(coalesce(note, ''))) not between 5 and 600 then raise exception 'Add a short reason'; end if;
  update public.ack_letters set status = 'revoked', revoked_at = now(), revoke_note = btrim(note), updated_at = now()
  where id = letter_id and status = 'signed' and private.is_team_admin(recipient_team_id);
  if not found then raise exception 'Only an owner or coach of the signing team can revoke this letter'; end if;
end $$;

-- Public check of a letter by its code, for judges and anyone else holding a copy. Returns only what is
-- printed on the letter itself, plus whether it is still valid.
-- Logos and the signature, loaded only when a letter is opened rather than with every page refresh.
create function public.letter_images(letter_id text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('requesterLogo', l.requester_logo, 'recipientLogo', l.recipient_logo, 'signature', l.signature)
  from public.ack_letters l
  where l.id = letter_id and (private.is_member(l.requester_team_id) or private.is_member(l.recipient_team_id) or private.is_moderator())
$$;

create function public.verify_letter(code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'status', l.status, 'code', l.verify_code, 'kind', l.kind, 'title', l.title, 'body', l.body,
    'periodStart', l.period_start, 'periodEnd', l.period_end,
    'requesterName', l.requester_name, 'requesterNumber', l.requester_number,
    'recipientName', l.recipient_name, 'recipientNumber', l.recipient_number, 'recipientPlace', l.recipient_place,
    'signerName', l.signer_name, 'signerRole', l.signer_role, 'signedAt', l.signed_at,
    'contentHash', l.content_hash, 'linkedRecord', l.source_kind is not null, 'revokedAt', l.revoked_at)
  from public.ack_letters l
  where l.verify_code = upper(btrim(code)) and l.status in ('signed', 'revoked')
$$;

-- ───────────────────────── Row-level security ─────────────────────────

alter table public.parts_bank_regions enable row level security;
alter table public.parts_needs enable row level security;
alter table public.parts_offers enable row level security;
alter table public.parts_requests enable row level security;
alter table public.parts_need_statements enable row level security;
alter table public.ack_letters enable row level security;

create policy parts_bank_regions_read on public.parts_bank_regions for select to authenticated using (true);

-- Listed parts and open needs: verified teams in the same country. Your own team's records, and
-- records your team has a request or offer on, stay visible after they close.
create policy parts_offers_read on public.parts_offers for select to authenticated using (
  private.is_member(team_id) or private.is_moderator() or (status = 'listed' and private.in_parts_country(country)) or private.requested_offer(id)
);
create policy parts_needs_read on public.parts_needs for select to authenticated using (
  private.is_member(team_id) or private.is_moderator() or (status = 'open' and private.in_parts_country(country)) or private.offered_for_need(id)
);
-- Requests: the requesting team and coordinators. The contributing team sees only approved handovers,
-- never who asked or why before a coordinator decided.
create policy parts_requests_read on public.parts_requests for select to authenticated using (private.is_member(team_id) or private.is_moderator());
create policy parts_need_statements_read on public.parts_need_statements for select to authenticated using (private.is_member(team_id) or private.is_moderator());

create policy ack_letters_read on public.ack_letters for select to authenticated using (
  private.is_member(requester_team_id) or private.is_member(recipient_team_id) or private.is_moderator()
);

-- The contributing team sees which team receives its parts once a coordinator approves, but never the
-- requesting team's purpose or the coordinator's note: both may describe the team's finances. The view
-- runs as its owner (exempt from the table's row-level security) and filters to the caller's offers.
create view public.parts_handovers with (security_barrier = true) as
  select r.id, r.offer_id, r.team_id, r.quantity, r.status, r.decided_at, r.received_at, r.created_at
  from public.parts_requests r
  where r.status in ('approved', 'received') and private.is_member(private.offer_team(r.offer_id));

-- ───────────────────────── Grants ─────────────────────────

revoke all on public.parts_bank_regions, public.parts_needs, public.parts_offers, public.parts_requests, public.parts_need_statements, public.ack_letters, public.parts_handovers from anon, authenticated;
grant select on public.parts_bank_regions, public.parts_needs, public.parts_offers, public.parts_requests, public.parts_need_statements, public.ack_letters, public.parts_handovers to authenticated;

revoke all on function public.parts_save_statement(text, text, text) from public, anon;
revoke all on function public.parts_save_need(text, text, text, int, text, date, text) from public, anon;
revoke all on function public.parts_close_need(text, boolean) from public, anon;
revoke all on function public.parts_save_offer(text, text, text, text, int, text, text, text, text) from public, anon;
revoke all on function public.parts_withdraw_offer(text) from public, anon;
revoke all on function public.parts_request(text, text, int, text, text) from public, anon;
revoke all on function public.parts_withdraw_request(text) from public, anon;
revoke all on function public.parts_confirm_received(text, boolean) from public, anon;
revoke all on function public.parts_decide(text, text, int, text) from public, anon;
revoke all on function public.letter_request(text, text, text, text, text, date, date, text, text, text, text) from public, anon;
revoke all on function public.letter_edit(text, text, text, date, date, text) from public, anon;
revoke all on function public.letter_withdraw(text) from public, anon;
revoke all on function public.letter_decline(text, text) from public, anon;
revoke all on function public.letter_sign(text, text, text, text, timestamptz, text) from public, anon;
revoke all on function public.letter_images(text) from public, anon;
revoke all on function public.letter_revoke(text, text) from public, anon;
revoke all on function public.verify_letter(text) from public;

grant execute on function public.parts_save_statement(text, text, text) to authenticated;
grant execute on function public.parts_save_need(text, text, text, int, text, date, text) to authenticated;
grant execute on function public.parts_close_need(text, boolean) to authenticated;
grant execute on function public.parts_save_offer(text, text, text, text, int, text, text, text, text) to authenticated;
grant execute on function public.parts_withdraw_offer(text) to authenticated;
grant execute on function public.parts_request(text, text, int, text, text) to authenticated;
grant execute on function public.parts_withdraw_request(text) to authenticated;
grant execute on function public.parts_confirm_received(text, boolean) to authenticated;
grant execute on function public.parts_decide(text, text, int, text) to authenticated;
grant execute on function public.letter_request(text, text, text, text, text, date, date, text, text, text, text) to authenticated;
grant execute on function public.letter_edit(text, text, text, date, date, text) to authenticated;
grant execute on function public.letter_withdraw(text) to authenticated;
grant execute on function public.letter_decline(text, text) to authenticated;
grant execute on function public.letter_sign(text, text, text, text, timestamptz, text) to authenticated;
grant execute on function public.letter_images(text) to authenticated;
grant execute on function public.letter_revoke(text, text) to authenticated;
-- The one function visitors without an account may call: checking a letter they were given.
grant execute on function public.verify_letter(text) to anon, authenticated;

-- New helper functions are used by the policies above, which run as the signed-in user.
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
revoke all on function private.purge_expired_data() from public, anon, authenticated;
