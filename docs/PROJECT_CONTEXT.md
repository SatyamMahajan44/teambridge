# Project context

Read this first if you are a new contributor or coding assistant.

## What this is

TeamBridge is a working name for an international platform for **FIRST Tech Challenge (FTC)** teams. FTC is a student robotics competition with a new game each season. Teams help each other with programming, mechanical design, electronics, CAD, organisation, outreach and judging preparation. A **rookie** team is new; a **veteran** team is experienced.

It is founded by **UFORCE**, an FTC team in Dubai, UAE, competing in the 2026-2027 BIOBUZZ season. The user is responsible for outreach at UFORCE. UFORCE already mentors three teams outside this platform. The platform must serve teams in any country equally.

Core promise: "Find the right team. Solve the next problem. Grow together."

The current site is a **prototype to present to the team captain**, so the captain can judge whether UFORCE should recruit international teams for a pilot. A website alone does not establish impact or guarantee an award (UFORCE aims for the Inspire Award).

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
- Privacy: approximate (city-level) locations, no private contact details on public profiles, no home addresses, birth dates, private phone numbers or student names. No identity verification or screening is implied or claimed.
- Report and block exist and work locally: blocking stops new messages and requests in both directions; reports appear in the organizer moderation queue.
- Not affiliated with or endorsed by FIRST. Do not use FIRST branding in ways implying official status.

## Season collaboration

- Design Reviews document an existing approach, a specific decision, reviewer feedback and follow-up experiments. The Help Board continues to handle questions and troubleshooting. Owners can link a suitable request or use it to prefill a new review.
- Review drafts are owner-only. Private reviews, links, attachment previews, feedback and live proposals require the requesting team or an explicit reviewer invitation. The organizer role uses the public review view. A shared private review stays private when it already has contributions or invitations.
- Build Circle discovery shows public information and opted-in team names. Group discussion, roster, working documents, proposed slots and attendance responses require current team membership. The facilitator chooses a slot with listed overlap and explicit responses visible and can assign a different member to lead the session.
- Journeys are team-owned checklists. Teams can skip, reorder and reopen work. Milestones link to the current official FIRST resources where rules or inspection come up. Checklist completion measures progress through the team’s plan.
- Workshop demand records one editable response per team. Approval creates a local notification for the requester and interested teams. Each team can then register on the event page.
- Published adaptations credit their original source, including a specific review response when appropriate. The original review’s visibility governs downstream publication.

## Honesty rules for the demo

- Show "Interactive prototype: fictional teams and simulated activity."
- All teams except UFORCE are fictional, labelled "Demo team", with `D-` numbers.
- Do not invent UFORCE awards, member names, partnerships or impact figures. UFORCE's listed skills, availability and capacity are placeholders.
- No fake testimonials or impact metrics.
- Never send real email or messages, or contact teams.

## Explicitly out of scope

Parts donations, starter-kit distribution, shipping and logistics (a separate UFORCE initiative); payments; a general AI chatbot; live video; production authentication; official rule interpretations (the Help Board links to official sources instead); automated award or impact claims; FGC support; connecting to any email, calendar or video service.

## Technical overview

- React 19, TypeScript, Vite, Tailwind CSS 4, React Router 6, zod, Vitest. No other runtime dependencies.
- **One coherent local data model** (`src/types.ts`, `DemoState`). All state changes go through pure domain reducers composed in `src/state/reducer.ts`: `reducers/workspace.ts`, `connections.ts` (requests, connections, meetings), `messaging.ts`, `help.ts`, `events.ts`. Actions carry their own ids and timestamps so reducers stay deterministic and testable. Components read via selectors (`src/state/selectors.ts`) and `useDemo()`.
- Derived views are pure functions of state: `src/state/attention.ts` (dashboard "Needs your attention") and `src/state/digest.ts` (digest). Neither invents records.
- Domain logic lives in `src/lib/`: `availability.ts` (time-zone overlap), `matching.ts`, `filters.ts` (temporary filters and defaults), `nlSearch.ts` (transparent local parser), `events.ts` (capacity, waitlist, duplicates), `ics.ts`, `links.ts` (safe link and code-block parsing), `validation.ts` (zod).
- Data loading and saving go through `DemoRepository` (`src/data/repository.ts`); the local implementation uses a versioned `localStorage` key (`teambridge-demo-state`). The current schema is version 3. `src/data/storage.ts` migrates compatible version 2 data by adding the new demonstration records. Add a migration when changing the persisted shape. Unrecognized or unreadable state falls back to the seed.
- `src/state/season/` owns the review, circle and learning actions and visibility selectors. Review meetings reuse the one-to-one proposal flow, circle slots use the existing availability and calendar tools, and topic proposals reuse workshop approval and RSVP. Dashboard and digest use scoped source links.
- Today's temporary search is held per demo account in `sessionStorage` (`src/state/SearchProvider.tsx`), separately from saved data.
- Per-account lists (saved teams, requests, events, blocks) and preferences are keyed by the active demo account id. **Demo accounts stand in for team workspaces; there is no authentication.** Workspace members and roles are simulated (`TeamMember`). A real pilot would key preferences by individual user inside a team workspace.
- Demo dates are generated relative to "now" in `src/data/activity.ts` and `src/data/seed.ts`. Request expiry runs on load and once a minute (`tick` action).
- Time-zone maths uses the platform `Intl` API only (`src/lib/time.ts`, `src/lib/availability.ts`). No hard-coded UTC offsets.
- Coding style: immutable data, small focused files, no `console.log`.

## Presentation journey the prototype must keep supporting

See `docs/DEMO_WALKTHROUGH.md` for the review, circle, journey and workshop demand stories. The earlier flow also remains available. It takes you through how to register a rookie team, see recommendations with real availability overlap, refine with natural-language search, request a connection, switch to UFORCE and accept, exchange messages and a code snippet, propose and accept a meeting, see it in both dashboards and the digest, RSVP to a workshop and watch the host reschedule it, log a session outcome, resolve a public help request, refresh to keep state, Reset demo. Also: organizer approval of a workshop, and the unanswered request that needs rematching.

## Known limitations and next steps

See `docs/KNOWN_LIMITATIONS.md` and `docs/ROADMAP.md`.
