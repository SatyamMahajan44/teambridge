# Known limitations

## Accounts and safety
- **Adults only.** Coaches and adult mentors (18+) sign in by emailed link. Students have no accounts.
- **Verification** means a moderator confirmed the team with its coach. Nothing else people enter (skills, availability, experience) is verified.
- **Security boundary.** Row-level security in `supabase/migrations/` is what protects data; `src/state/authz.ts` only keeps the app honest. Both are covered by tests (`src/live/rls*.test.ts`, `src/live/sync*.test.ts`, `src/state/authz.test.ts`).
- **Sign-in links** must be opened in the browser that requested them.

## Updates and notifications
- **Updates arrive on refresh.** Other teams' changes appear when the page refreshes itself (every 20 seconds, and when you return to the tab), not instantly.
- **Concurrent edits.** If both teams edit the same connection's notes or actions at the same moment, the later save wins.
- **Notifications** are shown in the app only. No email is sent except the sign-in link. The Summary page collects what needs attention.
- **Personal preferences, saved items and the team you were viewing** stay in the browser you use.

## Attachments
- Small PNG, JPEG, GIF, WebP and AVIF images up to 150 KB are shared as previews. Other files show their name and size only; share them as links.

## Scheduling
- The availability calendar works in 30-minute cells. Drag-painting is for mouse and pen; on touch, tap each cell (so the page can still scroll). Times that are not on the half-hour are set under "Fine-tune exact times".
- Overlap looks four weeks ahead and ignores overlaps shorter than 30 minutes. Times shift when daylight saving changes; the UI says so when either team's offset changes inside that period.
- A wall-clock time that does not exist (the hour skipped when clocks go forward) is resolved to the nearest valid instant rather than rejected.
- Exceptions apply to windows that *start* on the excepted date.
- Time-zone names come from the browser's `Intl` data. A very old browser may offer a shorter list; the curated list is always available.
- Build Circles show a typical recurring time and propose candidate slots. Each meeting is scheduled and exported individually. Listed availability is an estimate, and attendance is an explicit team response.

## Search and matching
- The search helper is a local, rule-based parser for English. It does not call an AI service and does not answer questions about FTC or its rules. When it cannot understand a sentence it says so or asks a follow-up.
- Matching uses only what teams self-report. Awards and results are never used.

## Help Board and design reviews
- Replies and review feedback are community advice, **not official rulings**. Rules-related requests require a season and link to FIRST's public pages; their content is outside this project, and no endorsement by FIRST is implied.
- Published follow-ups reflect what teams entered about their own tests. Publication does not verify results or grant permission to redistribute a design.

## Parts Bank and letters
- The Parts Bank is open in the United Arab Emirates only. Opening another country is one row in `parts_bank_regions`.
- TeamBridge does not move parts. Teams arrange the handover in their conversation; coordinators rely on the receiving team to confirm receipt.
- Situation statements are self-described and not verified.
- Letter PDFs use the PDF standard Helvetica fonts, which cannot draw non-Latin scripts such as Arabic; such characters print as "?" while the verification page shows the exact text. Logos and signatures are stored as small images inside the letter record.
- A verification code proves what was signed on TeamBridge and by which account's team; it does not prove the signer's identity beyond their team role.

## Workshops and events
- External listings show a last-checked date; TeamBridge does not verify them again automatically.
- Joining details are shown to the host, moderators and teams with a confirmed place, not to waitlisted teams.
