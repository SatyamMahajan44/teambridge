# Roadmap

What TeamBridge does today, and what comes next.

## Shipped

| # | Item | Where |
| --- | --- | --- |
| 1 | Team-to-team messaging with conversation requests, code blocks, attachments, mute, report and block | `pages/MessagesPage.tsx`, `state/reducers/messaging.ts` |
| 2 | Time-zone-aware availability, real overlap and meeting proposals with `.ics` export | `lib/availability.ts`, `components/connections/` |
| 3 | Saved preferences versus temporary filters | `lib/filters.ts`, `state/SearchProvider.tsx`, `pages/PreferencesPage.tsx` |
| 4 | Workshop proposals, moderator review, external listings, event pages, server-side waitlist | `pages/Events*.tsx`, `pages/OrganizerPage.tsx`, `state/reducers/events.ts` |
| 5 | Actionable dashboard and team summary | `pages/DashboardPage.tsx`, `state/attention.ts`, `state/digest.ts` |
| 6 | Transparent natural-language search helper | `lib/nlSearch.ts`, `components/teams/SearchAssistant.tsx` |
| 7 | Structured technical help requests | `components/help/NewHelpRequestModal.tsx`, `pages/HelpDetailPage.tsx` |
| 8 | Team members by invite code, roles, ownership transfer, annual review | `pages/SettingsPage.tsx`, `live/components/LiveTeamAdmin.tsx` |
| 9 | Request expiry, reminders, activity indicators, rematching | `state/reducers/connections.ts`, `components/connections/ConnectionCards.tsx` |
| 10 | Solved summaries and reusable published solutions | `pages/HelpBoardPage.tsx` (Solved & shared) |
| 11 | Structured Design Reviews, Help Board conversion, reviewer matching and live sessions | `pages/ReviewsPage.tsx`, `state/season/reviews.ts` |
| 12 | Build Circle membership, group workspace and attendance-aware scheduling | `pages/CirclesPage.tsx`, `components/season/CircleMeetings.tsx`, `state/season/circles.ts` |
| 13 | Rookie Journey Companion and custom team checklists | `pages/JourneyPage.tsx`, `state/season/defaults.ts` |
| 14 | Workshop demand and test follow-ups with attribution | `pages/WorkshopTopicsPage.tsx`, `pages/FollowupsPage.tsx` |
| 15 | Real accounts, verified teams and row-level security on every table | `supabase/migrations/`, `live/` |
| 16 | Privacy Policy (GDPR standard), Terms of Use, Code of Conduct, Safety; policy re-acceptance; data download; account deletion; retention clean-up | `pages/policy/`, `live/dataExport.ts`, `supabase/migrations/20261125000100_retention.sql` |
| 17 | UAE FTC Parts Bank: contributions, needs, private situation statements, coordinator allocation and handover | `pages/Parts*.tsx`, `components/parts/`, `supabase/migrations/20261210000000_community.sql` |
| 18 | Acknowledgement letters drafted from TeamBridge records, signed by the helped team, PDF download and public verification | `pages/Letter*.tsx`, `pages/VerifyLetterPage.tsx`, `lib/letterPdf.ts` |

## Later product ideas

- Alumni office hours.
- Interface and content translations.
- Practice partners and scrimmage coordination.
- End-of-season handover between teams or cohorts.

## Next

1. **Email notifications.** Optional email for requests, messages and a weekly summary, with unsubscribe and delivery in the recipient's time zone. Today notifications are in the app and the only email is the sign-in link.
2. **Live updates.** Supabase Realtime instead of refreshing every 20 seconds.
3. **Calendar and calls.** Optional calendar integrations (the `.ics` export needs none). Teams paste their own meeting links.
4. **Student participation.** Only with parental consent and a fresh youth protection review; accounts stay adults-only until then.
5. **Event operations.** Reminders before events and a process for re-checking external listings (the site shows a last-checked date).
6. **Search.** If a language model is ever used for search, keep the visible, editable filter chips, ask before changing saved defaults, and never answer rules questions. The current helper is a local parser.
7. **Pilot measurement.** A way to see whether sessions happen and lead to next steps, without tracking individuals.

## Smaller improvements

- Browser end-to-end tests (Playwright) against a staging Supabase project. Today the flows are covered by state, UI and database tests.
- Extend calendar exports with recurring series and cancellation updates if teams need them.
