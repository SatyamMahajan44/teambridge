# TeamBridge (working name)

An interactive **prototype** of an international platform where FIRST Tech Challenge (FTC) teams find each other, exchange skills, build mentorship relationships, solve technical problems and attend workshops.

Founded by UFORCE, Dubai. Independent, student-led initiative by UFORCE. Not affiliated with or endorsed by FIRST. "TeamBridge" is a placeholder name, not a verified brand or domain.

> **Interactive prototype: fictional teams and simulated activity.** Every team except UFORCE is invented. Nothing is sent to any real team, no email is sent, no calendar, inbox or AI service is connected, and nothing leaves your browser.

## Season collaboration

- **Design Reviews** turn a design decision into a review brief with structured feedback, clarifying questions, reviewer matching, asynchronous requests, live meeting proposals, and documented test results. Technical Help Board requests can be linked or converted.
- **Build Circles** bring small groups of teams together through applications, invitations, member discussion, resources, agendas and action items. Slot estimates use listed availability, and teams respond separately with their attendance.
- **Team Journey** includes editable FTC starter milestones for rookie teams and custom plans for any team. Connect a goal or blocker to actual demonstration teams, workshops, official FIRST resources, Help Board requests or design reviews.
- **Workshop topic requests** show team-level demand, preferred languages and time zones, and potential hosts. The organizer reviews linked workshop proposals and interested teams can register separately after approval.
- **We tried your idea** records adaptations and tests. A published follow-up credits and links back to the original resource, review or reviewer feedback.

Use **Discover** for team matching, **Collaborate** for review and circle discovery, and **Learn** for your journey and workshops. The account menu includes the fictional teams used in the demonstrations. **Dashboard**, **Digest** and **Preferences** include collaboration activity and controls.

## What it does

- **Real availability, across time zones.** Teams mark their weekly availability on a **calendar grid** (drag to paint half-hours with a mouse, tap or press Space to toggle, arrow keys to move, one-click presets), with exact times and date exceptions under "Fine-tune". It is stored as recurring windows with an IANA time zone. The app computes the actual overlap, including daylight-saving changes, half-hour and quarter-hour offsets, midnight crossings and different local dates, and says things like *"Available together Saturday 16:00–19:00 Dubai / 07:00–10:00 Montréal."* When there is no overlap it says so and points to asynchronous help or proposing another time.
- **Matching with distinct reasons.** Matching skill, shared language, real schedule overlap, relevant hardware and software, available capacity, and local versus remote suitability. Ongoing mentoring capacity and one-time help are counted separately. Awards and results are never used.
- **Sign-up questionnaire that presets your filters.** A five-step questionnaire (basics and location, technical setup, help and availability, *what are you looking for?*, contact) means nobody builds filters from scratch. Where to look (anywhere / my region / my country) and kind of help join the languages, skills and meeting format already chosen. Find Teams opens already filtered, every filter marked "from defaults"; teams can remove any one, reset, explore beyond them, or edit them in Preferences.
- **Registration and preferences.** Searchable country/region and every IANA time zone, a suggested zone that must be confirmed, languages you can add, team age separate from members' experience, hardware, environment, library versions, workshop topics and difficulty. **Preferences** has three separate layers: team defaults, personal settings (notifications, digest, display), and today's temporary search.
- **Natural-language search helper.** A transparent local parser turns a sentence into visible, removable filter chips over the demonstration records. It uses your defaults as context, asks a follow-up only when needed, asks before saving anything, and says plainly when nothing matches. It is not a chatbot.
- **Connections that follow through.** Requests (14-day expiry, reminders, duplicate prevention, rematch suggestions), shared goal, agreed actions versus suggestions (with private actions), progress notes, check-ins, pause, history.
- **Ask for a specific time in the request.** A request can carry a proposed time, shown in both teams' local times with a note if it is outside their listed availability. The other team answers *yes* (the meeting is confirmed on both dashboards), *no, suggest another time* (a counter-proposal, not confirmed until accepted) or *decide later*. Teams that are busy are never hidden: free teams are only listed first.
- **Meeting proposals.** Propose date, time, duration and link; both teams' local times; accept, decline, suggest another time, reschedule, cancel; clearly *proposed* versus *confirmed*; export to `.ics` with no calendar account.
- **Messages.** Team-to-team conversations integrated with connections, conversation requests for unknown teams, unread indicators, search, code blocks with language labels and copy, CAD / repository / documentation / help-request links, local attachment previews, shared-goal panel, next meeting, notification mute, report and block. Read receipts are only shown when the other account actually opened the thread.
- **Dashboard.** Overview with "Needs your attention", and tabs for Requests, Connections, Messages, Workshops, Saved and History.
- **Workshops and events.** Team-hosted workshop proposals reviewed by a simulated organizer (approve, edit, decline, request changes), clearly labelled external listings with attribution and duplicate flags, full event pages (your time first, host time second), capacity in teams or people, waitlist, calendar export, reschedule and cancel with notifications.
- **Digest.** Dashboard preview, full page and email-style preview, built only from your records; confirmed items are separated from suggestions; "Preview digest" and "Simulate delivery" (never sent).
- **Help Board.** Structured requests that show only fields relevant to the category, formatted code, clarifying questions, helpful marks, Open / In progress / Resolved / Closed, a requester-selected solution, a resolution summary, optional public publishing, and official-source links for rules questions.
- **Workspace and trust.** Simulated members and roles, ownership transfer, annual review, a "who sees what" guide, a moderation queue, and a demo organizer role.

Parts donations, shipping and starter-kit logistics are deliberately out of scope (a separate initiative).

## Deploying for real teams

The site has two build modes. With the Supabase settings it runs **live** (real sign-in, verified teams, team-to-team messages protected by row-level security); without them it runs as the self-contained demo described below. See **`docs/DEPLOY.md`** for the Supabase and Vercel setup, the moderation workflow and the decisions only the operator can make.

## Requirements

Node.js 20 or newer with npm, **or** [Bun](https://bun.sh). No API keys, accounts or backend.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5173. Routes such as `/teams` or `/dashboard` can be refreshed in the dev server and preview server.

With Bun instead: `bun install` then `bun --bun run dev`. A `bun.lock` is included. npm will create its own `package-lock.json` on first install; commit whichever you use.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run typecheck` | TypeScript check (`tsc -b`) |
| `npm run build` | Type check, then production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm test` | Unit and state tests (Vitest) |
| `npm run lint` | ESLint |
| `npm run check` | Typecheck, lint and tests in one go |

## Reset

Click **Reset demo** in the dark bar to restore the starting scenario and clear this tab’s temporary team search. The current release automatically migrates compatible saved version 2 demos to version 3, preserving existing records and adding the season examples. A reset replaces the saved demo, including any changes you made.

## Presenting it

`docs/DEMO_WALKTHROUGH.md` is a five-minute script. The **Demo guide** button inside the app lists the same steps with links. The starting scenario already contains: successful matches, a team with no schedule overlap (Pacific Pulse), a team with no shared language (Kansai Kinematics), teams whose ongoing mentoring is full but who still answer one-time questions, pending and accepted conversations, a confirmed meeting and a pending proposal, a workshop proposal awaiting review, another needing changes, an external event (and a duplicate of it), a rescheduled and a cancelled event, resolved help requests, and an unanswered request that needs rematching. All dates are relative to the moment the demo is created.

## Project layout

```
src/
  pages/          One component per route (Home, FindTeams, Messages, Dashboard, Events, Help, Digest, Preferences, Settings, Organizer, ...)
  components/
    ui/           Buttons, fields, searchable select, tabs, chips, modal, toast, status tags, code blocks
    layout/       App shell, header, demo guide, account switcher
    register/     Questionnaire steps, profile editor, personal preferences
    schedule/     Weekly availability editor, overlap panel
    teams/        Cards, filters, search assistant, connection request modal
    connections/  Connection cards, meetings, next actions, check-in and accept modals
    messages/     Conversation list, thread, composer
    events/ help/ dashboard/ digest/   Feature components
  state/          Reducers (workspace, connections, messaging, help, events), selectors, attention, digest, providers
  data/           Seed teams and activity, options, places, repository + localStorage storage
  lib/            Availability and overlap, matching, filters, natural-language parser, events, ICS, links, validation, time
  types.ts        The single data model
docs/             PROJECT_CONTEXT, ROADMAP, DEMO_WALKTHROUGH, KNOWN_LIMITATIONS
```

## Where demonstration data lives

- `src/data/season.ts` defines the demonstration reviews, circles, journey, workshop demand and credited follow-up. `src/state/season/` contains their typed records, visibility selectors and reducer logic.

- `src/data/teams.ts`: UFORCE and 14 fictional teams (numbers use a `D-` prefix), with weekly windows in each team's own time zone.
- `src/data/activity.ts`: help requests, replies, events, registrations, connections, meetings, conversations, members and reports, all relative to the moment the demo is created.
- `src/data/seed.ts`: assembles the starting state and holds `STATE_VERSION`.
- `src/data/repository.ts`: the interface the UI uses to load, save and reset data. `localRepository` implements it with `localStorage` (key `teambridge-demo-state`, versioned). Compatible version 2 data is migrated. Unrecognized or unreadable state falls back to fresh demo data. If storage is blocked, a notice appears in the top bar.

To move to a backend, implement `DemoRepository` against an API and pass it to `<DemoProvider repository={...}>`. See `docs/ROADMAP.md`.

UFORCE's skills, availability, capacity and workspace members are **placeholders**. Edit them under Preferences before presenting. No UFORCE awards, statistics or results are stated anywhere.

## What is simulated

Account switching (no sign-in), workspace members and roles, every request, message, acceptance, reminder, meeting and check-in (local state only), notifications and the digest (previewed, never delivered), organizer review and moderation, reports and blocks, event registrations and attendance numbers, and "public resources" links (disabled). Demo teams never reply by themselves; the only way to add a reply on their behalf is the clearly labelled demo tool or switching accounts.

## Testing

Run `npm run check` (or `bun --bun run check`) for type checks, lint and Vitest. Run `npm run build` (or `bun --bun run build`) to produce the application in `dist/`.

State tests cover private review access, lifecycle and meeting proposals, circle membership and time-zone availability, journey progress, workshop interest versus RSVP, notifications, digest, migration and reset. The four season collaboration journeys in the walkthrough were also exercised in the browser with fictional accounts. Browser walkthroughs are manual.

## Before a real pilot

- A backend, individual accounts inside team workspaces, and coach-verified teams.
- Real, opt-in notifications and digest delivery.
- Moderation and a safeguarding policy for student users.
- Data-protection and consent terms that work across countries, including for minors.
- A name and domain that have been checked as available.
- A small number of real teams willing to test it, and a way to measure whether sessions happen and lead to next steps.

## More

- `docs/PROJECT_CONTEXT.md`: product background and decisions for a new contributor or coding assistant.
- `docs/DEMO_WALKTHROUGH.md`: the five-minute presentation journey.
- `docs/KNOWN_LIMITATIONS.md`: what is simulated or unfinished.
- `docs/ROADMAP.md`: what is implemented and what a real pilot still needs.
