# Project context

Read this first if you are a new contributor or coding assistant.

## What this is

TeamBridge is an international platform for **FIRST Tech Challenge (FTC)** teams. FTC is a student robotics competition with a new game each season. Teams help each other with programming, mechanical design, electronics, CAD, organisation, outreach and judging preparation. A **rookie** team is new; a **veteran** team is experienced.

It is founded by **UFORCE**, an FTC team in Dubai, UAE, competing in the 2026-2027 BIOBUZZ season. The user is responsible for outreach at UFORCE. UFORCE already mentors three teams outside this platform. The platform must serve teams in any country equally.

Core promise: "Find the right team. Solve the next problem. Grow together."

The site is the **live platform**: real coaches and mentors sign in, register verified teams and work with each other. A website alone does not establish impact or guarantee an award (UFORCE aims for the Inspire Award).

## Current project location

The maintained application is the outer `teambridge/` directory containing this document and `src/`. The older nested `teambridge/teambridge/` is a historical copy.

## Product decisions

- Team-to-team service. Coaches are expected to be involved in arranging mentorship.
- Teams can both offer and request help. There is no permanent mentor or mentee role.
- Focus on making connections useful from first request to a completed session and next steps, not on being the first or biggest directory. Do not claim it is the first, only, official or largest platform. Similar projects exist.
- Matching is transparent and rule-based (`src/lib/matching.ts`). It never uses AI claims, percentage scores, awards or competition results. Every explanation is one of: matching skill, shared language, **real schedule overlap**, relevant hardware and software, available capacity, or local-versus-remote suitability. Missing overlap or language is shown as a caution, not hidden.
- Availability is **never** a weekday label. Teams store recurring weekly windows with start/end times in their own IANA time zone, plus optional date exceptions. Overlap is computed by expanding both teams' windows into UTC intervals (`src/lib/availability.ts`) so daylight saving, half-hour and quarter-hour offsets, midnight crossings and different local dates are handled by the platform's time-zone database.
- Ongoing mentoring capacity and one-time help are separate. A team that is full can still answer a question.
- Team age (`seasonsActive`) and current members' experience (`experience`) are separate fields.
- Three preference layers stay separate: **A** team defaults (the Team record), **B** individual preferences (notifications, digest, display), **C** today's temporary search filters (never saved unless "Save as defaults" is chosen).
- The sign-up questionnaire presets Find Teams filters through `Team.lookingFor` (scope and kind of support) plus languages, needs and meeting format (`defaultFiltersFor` in `src/lib/filters.ts`). It is the same questionnaire as Preferences, not a second one.
- Nobody is hidden for not being free at the same time. Time windows only rank free teams first; the request itself carries a specific proposed time (`Connection.requestedTime`) that the receiver confirms or counters.
- Messages, meetings, shared goals and progress notes belong to team workspaces and are visible only between the connected teams.
- Privacy: approximate (city-level) locations, no private contact details on public profiles, no home addresses, birth dates, private phone numbers or student names. Moderators verify that a team exists with its coach; nothing else about people is verified or claimed to be.
- Accounts are for adults (18+) only. Students take part through their team; there is no private adult–student channel.
- Report and block are enforced by the database: blocking stops new messages and requests in both directions; reports reach moderators, never the reported team.
- Not affiliated with or endorsed by FIRST. Do not use FIRST branding in ways implying official status.

## Season collaboration

- Design Reviews document an existing approach, a specific decision, reviewer feedback and follow-up experiments. The Help Board continues to handle questions and troubleshooting. Owners can link a suitable request or use it to prefill a new review.
- Review drafts are owner-only. Private reviews, links, attachment previews, feedback and live proposals require the requesting team or an explicit reviewer invitation. Moderators see only public reviews. A shared private review stays private when it already has contributions or invitations.
- Build Circle discovery shows public information and opted-in team names. Group discussion, roster, working documents, proposed slots and attendance responses require current team membership. The facilitator chooses a slot with listed overlap and explicit responses visible and can assign a different member to lead the session.
- Journeys are team-owned checklists. Teams can skip, reorder and reopen work. Milestones link to the current official FIRST resources where rules or inspection come up. Checklist completion measures progress through the team’s plan.
- Workshop demand records one editable response per team. After moderator approval, the requester and interested teams see the workshop on their dashboards. Each team can then register on the event page.
- Published adaptations credit their original source, including a specific review response when appropriate. The original review’s visibility governs downstream publication.

## Parts Bank and acknowledgement letters

- The **Parts Bank** (`/collaborate/parts`) passes spare FTC parts from teams that can share them to teams that cannot afford them. It is not a marketplace: no prices, payments or sales. It opens country by country through `parts_bank_regions`; only the United Arab Emirates is open. Teams see listed parts and open needs only in their own country.
- A team that asks for parts first writes a short **situation statement**. Only that team and moderators (who act as Parts Bank coordinators) can read it. Contributing teams see what is needed, never why, and see who receives their parts only once a coordinator approves. Coordinators decide in the Moderation view, oldest request first, with the team's situation, parts already received and competing requests beside each request. Approval opens a conversation between the two teams for the handover; the receiving team confirms receipt.
- **Acknowledgement letters** (`/collaborate/letters`) let a team that helped another ask for a signed letter. The request must cite a TeamBridge record that links the two teams (a connection, a Help Board reply, a workshop attended, design review feedback or a received parts donation), except an outreach activity, which the letter and verification page mark as not linked to a record. The draft is written in the helped team's voice from facts in that record; anything only they can say is a `[[placeholder]]` that must be replaced before signing. Once the helped team edits the wording it is theirs. Only an owner or coach of the helped team signs.
- Signing freezes the names, stores a random verification code and a SHA-256 fingerprint of the signed content, and lets either team download a PDF generated in the browser (`src/lib/pdf.ts`, `src/lib/letterPdf.ts`). Anyone can check a code at `/verify` without an account. Letters say they are the team's own acknowledgement, never a certification or endorsement by FIRST or TeamBridge. The signing team can withdraw its signature; the verification page then shows the letter as no longer valid.
- All writes go through security-definer functions in `20261210000000_community.sql`; the tables are read-only to the app.

## Honesty rules

- Do not invent UFORCE awards, member names, partnerships or impact figures.
- No fake testimonials, teams or impact metrics. The site shows only what real teams entered.
- Never claim the site is official, the first, the only or the largest platform of its kind.

## Explicitly out of scope

Starter-kit distribution, shipping and logistics (the Parts Bank only connects teams; they arrange handover themselves); buying or selling parts; payments; a general AI chatbot; live video; official rule interpretations (the Help Board links to official sources instead); automated award or impact claims; FGC support; connecting to any calendar or video service; sending email other than sign-in links.

## Technical overview

- React 19, TypeScript, Vite, Tailwind CSS 4, React Router 7, zod, Supabase (`@supabase/supabase-js`), Vitest.
- **Server:** `supabase/migrations/` holds the whole database: tables, row-level security on every table, triggers that set timestamps, statuses, counts and waitlists, and rate limits. This is the security boundary. `20261123000000_init.sql` covers accounts, teams, connections, meetings, messages, the Help Board and moderation; `20261125000000_season.sql` covers workshops and events, design reviews, Build Circles, journeys, topic requests and follow-ups; `20261125000100_retention.sql` adds the retention clean-up; `20261210000000_community.sql` adds the Parts Bank and acknowledgement letters.
- **Client state:** one data model (`src/types.ts`, `AppState`). Every change goes through pure domain reducers composed in `src/state/reducer.ts` (`reducers/` and `season/`). Actions carry their own ids and timestamps. Components read through selectors and `useAppState()` (`src/state/AppState.tsx`). `src/state/authz.ts` keeps the client honest; the database checks every write again.
- **Sync:** `src/live/LiveProvider.tsx` loads everything the signed-in person may read (`src/live/sync.ts`, `snapshot.ts`), turns each accepted change into database writes (`diff.ts`, `seasonDiff.ts`, row mappers in `rows.ts` and `seasonRows.ts`), and refreshes every 20 seconds, on focus and after a refused write. Each team only writes its own rows; changes on other teams' behalf (a promoted waitlist place) are made by the database.
- **Routes:** `src/live/LiveApp.tsx` picks the screens for each sign-in phase; `src/AppRoutes.tsx` lists every signed-in page and the policy pages.
- Derived views are pure functions of state: `src/state/attention.ts` (dashboard "Needs your attention") and `src/state/digest.ts` (summary). Neither invents records. Notifications are derived from what is waiting (`snapshot.ts`).
- Domain logic lives in `src/lib/`: `availability.ts` (time-zone overlap), `matching.ts`, `filters.ts`, `nlSearch.ts` (transparent local parser), `events.ts` (capacity, waitlist, duplicates), `ics.ts`, `links.ts`, `validation.ts` (zod).
- Today's temporary search is held per team in `sessionStorage` (`src/state/SearchProvider.tsx`). Personal preferences, the team being viewed and saved items are kept per person in `localStorage`.
- Time-zone maths uses the platform `Intl` API only. No hard-coded UTC offsets.
- **Tests:** `bun run check`. Row-level security and sync are tested against real Postgres (PGlite) with the production migrations (`src/live/*.test.ts`). UI tests render the production route table with fixture data (`src/test/`, fixtures in `src/test/fixtures/`, never shipped).
- Coding style: immutable data, small focused files, no `console.log`.

## Known limitations and next steps

See `docs/KNOWN_LIMITATIONS.md` and `docs/ROADMAP.md`.
