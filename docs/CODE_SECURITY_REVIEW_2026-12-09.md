# Code and security review — 9 December 2026

Scope: this local checkout of TeamBridge. Source review, TypeScript, ESLint, unit/component tests, production build, and database policy tests using PGlite. No deployment, remote database migration, live configuration inspection, penetration test, or load test was performed. Passing these checks does not establish that every feature is bug-free or that the deployed service is secure.

## Changes made

| Finding | Change | Evidence and limits |
| --- | --- | --- |
| Invitation lookup and deletion were separate statements, allowing simultaneous callers to observe the same code. | Consume the invite with one `DELETE … RETURNING` statement inside the joining transaction. | Database tests check one-use consumption and membership isolation. PGlite does not reproduce separate concurrent Postgres connections; a staging concurrency check is still appropriate. |
| The connection-intro exemption could be used in a different conversation to bypass its first-message limit. | Match the exemption to the connection's actual pair of teams. | A regression test rejects the cross-conversation message and accepts the legitimate intro. |
| A user belonging to several teams could create a read receipt attributed to a team outside the conversation. | Require the receipt's team to participate in that conversation. | A database test exercises the multi-team case. |
| Authenticated users had execute permission on a helper that writes trusted system messages. | Revoke direct execute permission on `private.system_line`. | A database test rejects direct use. This is defense in depth: the private schema was already excluded from the documented HTTP API configuration. |
| JSON columns were cast directly to TypeScript types. Malformed schedules, nested items, attachments or dates could break rendering and matching. SQL text arrays can also contain null elements. | Validate nested values on read; retain valid items and use safe fallbacks for malformed values. Filter null text-array items. | Tests cover malformed and valid schedules, dates, attachments and arrays. This is client resilience, not comprehensive database-side JSON schema enforcement. |
| Attachment previews accepted arbitrary URLs from stored JSON. | Accept only bounded raster-image data URLs for previews; preserve attachment metadata. | Tests cover valid previews and rejected remote previews. Existing CSP already restricted remote images. |
| An in-flight refresh could restore state after sign-out or overwrite an edit made after the refresh began. Token refreshes also unnecessarily triggered the loading route. | Check identity, refresh sequence, edit revision and pending writes; avoid reinitializing for same-user token updates. Stop subsequent queued operations after an identity change. | Component tests reproduce sign-out, editing during refresh, and token refresh. A sync test checks cancellation between operations. Already-issued HTTP requests cannot be recalled. |
| Offset pagination had no explicit ordering. | Order each table by its primary key, including composite keys. | Stable ordering removes dependence on query-plan row order. Offset pages are still not an atomic snapshot if records are inserted or deleted during loading. |
| Repeated policy and rate-limit lookups lacked several matching indexes. | Add indexes for reported-message targets, recent reports, reverse blocks, recent connection requests, recent help responses and response lookup by request. | Migration is exercised by database tests. No production performance improvement or database-outage cause has been measured. |
| ESLint scanned unrelated Claude worktrees; Supabase CLI temporary state appeared as untracked files. | Exclude those paths from linting and ignore CLI temporary state. | No application features were removed. Existing Fast Refresh warnings remain. |

## Existing protections observed

- Row-level security enabled on all application tables, with anonymous table access revoked.
- Server-side membership checks, verification requirements, private contact separation, and restricted moderator access to reported messages.
- Server-controlled message authorship and timestamps; ordinary users cannot edit or delete messages.
- Database checks on many scalar field lengths, enums and payload sizes; limits on messages, connection requests, replies and reports.
- React text rendering and HTTP(S) link checks; no `dangerouslySetInnerHTML` or `eval` found in application source.
- Hosting configuration includes CSP, anti-framing, MIME-sniffing protection and HSTS.
- Environment files are ignored; only `.env.example` is tracked. A limited tracked-file scan found no matches for common private-key, GitHub-token, AWS-access-key or Stripe-live-key patterns. This was not a full git-history or provider-secret audit.

## Remaining work

| Priority | Issue | Recommended next step |
| --- | --- | --- |
| High | Security fixes in the new migration are local only. | Review and apply `supabase/migrations/20261209000000_security_hardening.sql` to staging, test there, then deploy it with the application. Confirm the project before applying any migration. |
| High | Live deployment settings and the actual deployed schema were not inspected. | Compare deployed migrations, grants, RLS, exposed schemas, redirect URLs, email confirmation, SMTP and authentication protection with the repository. |
| High | The operator name and monitored safety/privacy contact remain blank in `src/config/site.ts`. | Supply the responsible operator and a monitored contact before inviting real teams. |
| High | Verified teams can edit identifying profile fields while retaining verification. | Define which identity changes require moderator re-verification, then enforce that policy in the database. This requires a product decision; no edit capability was removed in this pass. |
| Medium | Connection collaboration uses whole JSON arrays and sequential writes rather than an atomic transaction. Two collaborators can overwrite task changes or encounter append-only conflicts; a failed multi-write action can partially save. | Move collaborative child items into independently updated rows or introduce transactional RPCs with revision checks. Add two-user concurrency tests before migrating existing records. |
| Medium | Every refresh reloads all visible rows from 15 tables every 20 seconds. Message and Help Board history grows without a bound on total fetched records. | Introduce incremental refresh, demand-driven history pagination and filtered server queries while preserving access to older records. Benchmark staging first. This review does not diagnose the previously reported staging outages. |
| Medium | Several JSON fields have size checks but lack complete structural database validation. Count-based rate limits also need a dedicated concurrent-request review. | Add server-side JSON schemas/constraints and concurrency-safe abuse controls, with migration checks against existing data. |
| Medium | Reports accept target metadata without a complete database check that the reported target belongs to the specified team and is visible to the reporter. | Validate target existence, ownership and reporter visibility at insertion, while preserving legitimate safety reporting. |
| Medium | Dependency advisory audit could not complete: `bun audit` failed to resolve `registry.npmjs.org`. | Run an advisory audit when registry access works; do not treat the dependency set as vulnerability-free. |
| Low | Eleven pre-existing React Fast Refresh lint warnings remain. | Separate shared utilities from component-only modules when touching those modules. These are development warnings, not evidence of security flaws. |

## Suggested additions

1. Error and database monitoring with alerts, especially for the staging failures already reported.
2. A persistent pending/failed-save indicator with retry, so a team can see whether its changes actually reached the server.
3. Authentication CAPTCHA support and invite revocation controls.
4. Automated checks and dependency advisory scanning on pull requests.

The current checkout explicitly keeps workshops/events, design reviews, build circles, journeys and email digests out of the first live release. They remain implemented in demo mode. This review did not remove or enable those features; broader live feature support is separate implementation work.

## Validation

- Baseline: 329 tests passed.
- Final check: TypeScript and ESLint completed with zero errors; all 346 tests passed across 28 files. Eleven existing Fast Refresh warnings remain.
- Production build passed. Rollup reports two dependency comment-annotation warnings from Zod.
- Database tests apply the original migration followed by the new migration.
- `git diff --check` passed.

Database references: [PostgreSQL locking](https://www.postgresql.org/docs/current/explicit-locking.html), [DELETE RETURNING](https://www.postgresql.org/docs/current/sql-delete.html), [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security).
