# Known limitations

TeamBridge builds in two modes (see `docs/DEPLOY.md`). **Live mode** uses Supabase for sign-in and data; **demo mode** is the self-contained prototype described in the rest of this file.

## Live mode (first release)
- **Adults only.** Coaches and adult mentors (18+) sign in by emailed link. Students have no accounts in this release.
- **Included:** directory and matching, team registration with moderator verification, invites, connections, meetings, team-to-team messages, Help Board, reports, blocks, moderation, account deletion.
- **Not open yet:** Design Reviews, Build Circles, Team Journey, workshops and events, email digests. Their routes show "Not open yet".
- **Updates arrive on refresh.** Other teams' replies appear when the page refreshes itself (every 20 seconds, and when you return to the tab), not instantly.
- **Concurrent edits.** If both teams edit the same connection's notes or actions at the same moment, the later save wins.
- **Notifications** are shown in the app only (incoming requests and unread conversations). No email is sent except the sign-in link.
- **Personal preferences and saved items** stay in the browser you use.
- **Sign-in links** must be opened in the browser that requested them.
- **Security boundary.** Row-level security in `supabase/migrations/` is what protects data; `src/state/authz.ts` only keeps the app honest. Both are covered by tests (`src/live/rls.test.ts`, `src/live/sync.e2e.test.ts`, `src/state/authz.test.ts`).

# Demo mode

This is a demonstration prototype. Use fictional information while presenting or trying the demo.

## Everything is simulated
- **No backend, no accounts, no authentication.** "Demo accounts" are team workspaces you switch between with a menu. Workspace members, roles, invitations and ownership transfer demonstrate the screens only. They are **not** production security.
- **No email, calendar, video or inbox access.** The digest can be previewed and "delivery" simulated; no email is ever sent and no inbox is read. Calendar export is a downloaded `.ics` file. Meeting links are whatever a team pastes.
- **No real teams.** Every team except UFORCE is fictional (`D-` numbers). Events, hosts and attendance numbers are fictional. UFORCE's skills, availability, capacity and members are placeholders. UFORCE awards, statistics and results are not stated anywhere.
- **Demo teams never reply on their own.** Replies, acceptances and answers are made by switching accounts, or with the clearly labelled "Demo tool: write a reply as ..." box.
- **Moderation is a demonstration.** Reports reach the organizer queue and can be dismissed or marked actioned, but nothing is removed or sent. Message content is deliberately not shown to the organizer.
- **Organizer approval is simulated.** "Organizer" is a demo role switch, not a permission.
- **Access rules are a contract, not security.** `src/state/authz.ts` refuses any action that names a team other than the active account (or moderation outside the organizer role), and `src/state/authz.test.ts` covers it. Because anyone can switch accounts and edit browser storage, a backend must enforce the same rules server-side against the signed-in user.
- **Policies are drafts.** The Privacy Policy, Code of Conduct and Safety pages (`src/pages/policy/`) are marked as drafts, have not been legally reviewed or approved by FIRST, and show where an operator decision is still needed (`src/config/site.ts`).

## Data and storage
- State lives in this browser's `localStorage` (about 5 MB limit). Another browser or device sees a fresh demo. Clearing site data resets it.
- Compatible version 2 saves are migrated to version 3. Unrecognized versions or unreadable state load the starting demo.
- Attachments stay on this device. Small PNG, JPEG, GIF, WebP and AVIF images up to 150 KB can be stored as previews. Other local files show name and size only.
- Today's temporary search is kept in `sessionStorage` per demo account and disappears when the tab closes.

## Scheduling
- The availability calendar works in 30-minute cells. Drag-painting is for mouse and pen; on touch, tap each cell (so the page can still scroll). Times that are not on the half-hour are set under "Fine-tune exact times", and opening an existing window that is not on the half-hour shows it rounded outward on the grid until edited.
- Overlap looks four weeks ahead and ignores overlaps shorter than 30 minutes. Times shift when daylight saving changes; the UI says so when either team's offset changes inside that period.
- A wall-clock time that does not exist (the hour skipped when clocks go forward) is resolved to the nearest valid instant rather than rejected.
- Exceptions apply to windows that *start* on the excepted date.
- Time-zone names come from the browser's `Intl` data. A very old browser may offer a shorter list; the curated list is always available.
- Build Circles can display a typical recurring time and propose several candidate slots for a meeting. Each new meeting is scheduled and exported individually. Listed availability is an estimate, and attendance is an explicit team response.

## Search and matching
- The search helper is a local, rule-based parser for English. It does not understand arbitrary phrasing, does not call an AI service and does not answer questions about FTC or its rules. When it cannot understand a sentence it says so or asks a follow-up.
- Matching uses only what teams self-report. No verification has taken place, and awards or results are never used.
- "Last active" is updated when a team saves its profile or completes the annual review in this demo. It is not a measure of real activity.

## Help Board
- Replies are community advice, **not official rulings**. Rules-related requests require a season and link to FIRST's public pages. Those links are provided for convenience; their content and availability are outside this project, and no endorsement by FIRST is implied.

## Season collaboration

- Review access and circle membership are enforced by the local UI and state transitions. All demo records live in one browser store. Anyone who can inspect that store or switch to an invited demo account can access the underlying information.
- Published follow-ups reflect what teams entered about their own tests. Publication does not verify results, convey permission to redistribute a design or establish a mentorship relationship.
- Team profile resource listings are fictional references. The official FIRST links in the journey open the source documentation. Inspection and competition decisions follow the current official materials and process.
- Journey milestones and task statuses track the team’s own plan. Different teams can choose different goals, orders, dates and evidence. The checklist does not track official eligibility or predict awards.
- Group discussions have team-level authorship and local attachment previews. They open in the circle workspace, with entry links from Messages for member teams.
- Interest is a planning signal. Approved workshops keep their own capacity, RSVP and waitlist.

## Interface
- English only. Languages are a matching attribute, not a translation feature.
- Pages are code-split and load on first visit (a brief "Loading…" appears). The production build reports the bundle sizes.
- Automated tests cover logic and state (including the earlier demonstration journey and season collaboration rules). The four season collaboration journeys were checked manually in a browser.
