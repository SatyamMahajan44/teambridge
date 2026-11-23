# Roadmap

The roadmap below covers the working browser prototype and the work required for a real pilot.

## Implemented in the prototype

| # | Item | Where |
| --- | --- | --- |
| 1 | Team-to-team messaging with conversation requests, code blocks, attachments, mute, report and block | `pages/MessagesPage.tsx`, `state/reducers/messaging.ts` |
| 2 | Time-zone-aware availability, real overlap and meeting proposals with `.ics` export | `lib/availability.ts`, `components/connections/` |
| 3 | Saved preferences versus temporary filters | `lib/filters.ts`, `state/SearchProvider.tsx`, `pages/PreferencesPage.tsx` |
| 4 | Workshop proposals, organizer review, external listings, event pages | `pages/Events*.tsx`, `pages/OrganizerPage.tsx`, `state/reducers/events.ts` |
| 5 | Actionable dashboard and personalized digest | `pages/DashboardPage.tsx`, `state/attention.ts`, `state/digest.ts` |
| 6 | Transparent natural-language search helper | `lib/nlSearch.ts`, `components/teams/SearchAssistant.tsx` |
| 7 | Structured technical help requests | `components/help/NewHelpRequestModal.tsx`, `pages/HelpDetailPage.tsx` |
| 8 | Workspace members, roles, ownership transfer, annual review (simulated) | `pages/SettingsPage.tsx` |
| 9 | Request expiry, reminders, activity indicators, rematching | `state/reducers/connections.ts`, `components/connections/ConnectionCards.tsx` |
| 10 | Solved summaries and reusable published solutions | `pages/HelpBoardPage.tsx` (Solved & shared) |
| 11 | Structured Design Reviews, Help Board conversion, reviewer matching and live sessions | `pages/ReviewsPage.tsx`, `state/season/reviews.ts` |
| 12 | Build Circle membership, group workspace and attendance-aware scheduling | `pages/CirclesPage.tsx`, `components/season/CircleMeetings.tsx`, `state/season/circles.ts` |
| 13 | Rookie Journey Companion and custom team checklists | `pages/JourneyPage.tsx`, `data/season.ts` |
| 14 | Workshop demand and test follow-ups with attribution | `pages/WorkshopTopicsPage.tsx`, `pages/FollowupsPage.tsx` |

## Later product ideas

- Alumni office hours.
- Interface and content translations.
- Practice partners and scrimmage coordination.
- End-of-season handover between teams or cohorts.

## Before a real pilot

1. **Backend and accounts.** Implement `DemoRepository` against an API. Individual accounts that belong to team workspaces (not a shared password), with real roles enforced server-side, an audit trail, and coach-verified teams.
2. **Safeguarding and moderation.** A safeguarding policy for student users, a staffed moderation process, rate limiting, abuse handling, and server-side enforcement of block and report. The in-app moderation queue is a demonstration of the screens only.
3. **Real notifications.** Email (and possibly push) delivery with unsubscribe, bounce handling and digest scheduling in the recipient's time zone. Today the digest is previewed and delivery is simulated.
4. **Calendar and calls.** Optional calendar integrations (the `.ics` export needs none) and a decision on whether to host video. Today teams paste their own meeting links.
5. **Data protection.** Consent and data-protection terms that work across countries, including for minors; retention and deletion rules; hosting region decisions; a privacy review of attachments and code snippets.
6. **Event operations.** Real registration confirmations, reminders before events, an organizer rota, and a process for checking external listings (the prototype shows a last-checked date but does not verify anything).
7. **Search.** If a language model is ever used for search, keep the visible, editable filter chips, ask before changing saved defaults, and never answer rules questions. The current helper is a local parser.
8. **Verification and trust.** Decide what, if anything, to verify (team existence, coach contact). Never present self-reported data as verified.
9. **Naming and legal.** A checked name and domain; confirm how FIRST's trademark guidance applies; keep the independent, student-led attribution.
10. **Pilot measurement.** A small number of real teams willing to test it, and a way to measure whether sessions happen and lead to next steps.

## Smaller improvements

- Automate the four season collaboration walkthroughs in a browser regression suite. They are currently checked in the browser manually and covered by state tests.
- Extend calendar exports with recurring series and cancellation updates if teams need them.
