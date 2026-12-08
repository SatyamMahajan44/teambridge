# TeamBridge

An international platform where FIRST Tech Challenge (FTC) teams find each other, exchange skills, build mentorship relationships, solve technical problems and attend workshops.

Founded by UFORCE, Dubai. A community-built, student-led project. Not affiliated with, sponsored by or endorsed by FIRST.

**Accounts are for adults** (coaches and adult mentors, 18+). Students take part through their team. New teams are verified by a moderator before they appear to anyone, every conversation is team-to-team and readable by every adult on both teams, and row-level security in the database checks every read and write.

## Season collaboration

- **Design Reviews** turn a design decision into a review brief with structured feedback, clarifying questions, reviewer matching, asynchronous requests, live meeting proposals, and documented test results. Technical Help Board requests can be linked or converted.
- **Build Circles** bring small groups of teams together through applications, invitations, member discussion, resources, agendas and action items. Slot estimates use listed availability, and teams respond separately with their attendance.
- **Team Journey** includes editable FTC starter milestones for rookie teams and custom plans for any team. Connect a goal or blocker to teams that can help, workshops, official FIRST resources, Help Board requests or design reviews.
- **Workshop topic requests** show team-level demand, preferred languages and time zones, and potential hosts. The organizer reviews linked workshop proposals and interested teams can register separately after approval.
- **We tried your idea** records adaptations and tests. A published follow-up credits and links back to the original resource, review or reviewer feedback.

Use **Discover** for team matching, **Collaborate** for reviews, circles and follow-ups, and **Learn** for your journey, topic requests and workshops. **Dashboard**, **Summary** and **Preferences** bring collaboration activity and controls together.

## What it does

- **Real availability, across time zones.** Teams mark their weekly availability on a **calendar grid** (drag to paint half-hours with a mouse, tap or press Space to toggle, arrow keys to move, one-click presets), with exact times and date exceptions under "Fine-tune". It is stored as recurring windows with an IANA time zone. The app computes the actual overlap, including daylight-saving changes, half-hour and quarter-hour offsets, midnight crossings and different local dates, and says things like *"Available together Saturday 16:00–19:00 Dubai / 07:00–10:00 Montréal."* When there is no overlap it says so and points to asynchronous help or proposing another time.
- **Matching with distinct reasons.** Matching skill, shared language, real schedule overlap, relevant hardware and software, available capacity, and local versus remote suitability. Ongoing mentoring capacity and one-time help are counted separately. Awards and results are never used.
- **Sign-up questionnaire that presets your filters.** A five-step questionnaire (basics and location, technical setup, help and availability, *what are you looking for?*, contact) means nobody builds filters from scratch. Where to look (anywhere / my region / my country) and kind of help join the languages, skills and meeting format already chosen. Find Teams opens already filtered, every filter marked "from defaults"; teams can remove any one, reset, explore beyond them, or edit them in Preferences.
- **Registration and preferences.** Searchable country/region and every IANA time zone, a suggested zone that must be confirmed, languages you can add, team age separate from members' experience, hardware, environment, library versions, workshop topics and difficulty. **Preferences** has three separate layers: team defaults, personal settings (notifications, digest, display), and today's temporary search.
- **Natural-language search helper.** A transparent local parser turns a sentence into visible, removable filter chips over the team directory. It uses your defaults as context, asks a follow-up only when needed, asks before saving anything, and says plainly when nothing matches. It is not a chatbot.
- **Connections that follow through.** Requests (14-day expiry, reminders, duplicate prevention, rematch suggestions), shared goal, agreed actions versus suggestions (with private actions), progress notes, check-ins, pause, history.
- **Ask for a specific time in the request.** A request can carry a proposed time, shown in both teams' local times with a note if it is outside their listed availability. The other team answers *yes* (the meeting is confirmed on both dashboards), *no, suggest another time* (a counter-proposal, not confirmed until accepted) or *decide later*. Teams that are busy are never hidden: free teams are only listed first.
- **Meeting proposals.** Propose date, time, duration and link; both teams' local times; accept, decline, suggest another time, reschedule, cancel; clearly *proposed* versus *confirmed*; export to `.ics` with no calendar account.
- **Messages.** Team-to-team conversations integrated with connections, conversation requests for unknown teams, unread indicators, search, code blocks with language labels and copy, CAD / repository / documentation / help-request links, image previews, shared-goal panel, next meeting, notification mute, report and block. Every adult on both teams can read the conversation. Read receipts are only shown when the other team actually opened the thread.
- **Dashboard.** Overview with "Needs your attention", and tabs for Requests, Connections, Messages, Workshops, Saved and History.
- **Workshops and events.** Team-hosted workshop proposals reviewed by a moderator (approve, edit, decline, request changes), clearly labelled external listings with attribution and duplicate flags, full event pages (your time first, host time second), capacity in teams or people, a waitlist kept by the server, joining details shown only to registered teams, calendar export, reschedule and cancel with notifications.
- **Summary.** A dashboard preview and a full page built only from your team's records; confirmed items are kept apart from suggestions.
- **Help Board.** Structured requests that show only fields relevant to the category, formatted code, clarifying questions, helpful marks, Open / In progress / Resolved / Closed, a requester-selected solution, a resolution summary, optional public publishing, and official-source links for rules questions.
- **Workspace and trust.** Members join by invite code, roles, ownership transfer, annual review, a "who sees what" guide, team verification, reports, blocks and a moderation area.

Parts donations, shipping and starter-kit logistics are deliberately out of scope (a separate initiative).

## Running it

TeamBridge runs on Supabase and Vercel. **`docs/DEPLOY.md`** walks through creating the Supabase project, applying the migrations, configuring sign-in and email, adding the first moderator, scheduling the retention clean-up and deploying.

To run it on your machine, copy `.env.example` to `.env.local`, fill in your Supabase project URL and anon key, then:

```bash
bun install
bun run dev
```

A production build (`bun run build`) stops with an error if the Supabase settings are missing.

## Scripts

| Command | Purpose |
| --- | --- |
| `bun run dev` | Dev server with hot reload |
| `bun run typecheck` | TypeScript check (`tsc -b`) |
| `bun run build` | Type check, then production build into `dist/` |
| `bun run test` | All tests (Vitest), including row-level security against in-memory Postgres |
| `bun run test:coverage` | Tests with a coverage report |
| `bun run lint` | ESLint |
| `bun run check` | Typecheck, lint and tests in one go |

## Project layout

```
supabase/migrations/  Database schema, row-level security, triggers and retention (the security boundary)
src/
  live/           Sign-in phases, loading and syncing data, row mappers, onboarding, account and moderation screens
  pages/          One component per route; pages/policy/ holds the Privacy Policy, Terms, Code of Conduct and Safety
  components/     UI building blocks and feature components
  state/          Reducers, selectors, access rules, dashboard attention and summary
  lib/            Availability and overlap, matching, filters, search parser, events, ICS, links, validation, time
  config/site.ts  Name, operator details and policy version
  AppRoutes.tsx   Every signed-in page
  test/           UI test harness and fixtures (never shipped)
docs/             PROJECT_CONTEXT, DEPLOY, ROADMAP, KNOWN_LIMITATIONS
```

## Testing

`bun run check` runs type checks, lint and the test suite. Row-level security, the retention job and syncing are tested against real Postgres (PGlite) with the production migrations, as real signed-in users trying to read or change what they should not. UI tests render the production route table with fixture data.

## More

- `docs/PROJECT_CONTEXT.md`: product background and decisions for a new contributor or coding assistant.
- `docs/DEPLOY.md`: setting up Supabase and Vercel, and what to check before inviting teams.
- `docs/KNOWN_LIMITATIONS.md`: what TeamBridge does not do yet.
- `docs/ROADMAP.md`: what has shipped and what comes next.
