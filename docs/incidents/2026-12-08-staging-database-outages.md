# Test database outages, 8 December 2026

Project: `teambridge-staging` (`rxfcgakqktnxwslfunbt`), free tier. The live project was not touched.
Times are UTC (add 4 hours for the Mac and the Supabase dashboard).

## Root cause

The database server ran out of memory. Three things combined to cause it:

1. **TeamBridge code.** Every visible tab reloads all 34 tables every 20 seconds, whether or not anything changed
   (`src/live/LiveProvider.tsx`, the refresh effect; `src/live/sync.ts`, `TABLES`). That is 1.7 requests a second per tab.
2. **A bug in the test harness (written by Claude, not part of TeamBridge).** Finished agents' browsers were never
   closed: `lastUsed` was only set inside the loop that closes idle browsers, behind a check that required it to be
   set already. Every agent who had signed in kept polling until the harness restarted.
3. **Free-tier size.** About 400 MB of RAM, with memory already committed at about 1.1 GB and swapping before load.

Earlier explanations ("crashed at about 6 agents", "crashed with only 4 running") were wrong. Four agents were
working, but up to 40 browsers were open.

## The three outages

| | Onset | Signed-in browsers | Requests per second | Recovery |
|---|---|---|---|---|
| 1 | 07:13 | 32-40 | about 83 | Postgres refused connections at 07:20; restarted by hand about 08:23 |
| 2 | 09:35 | 40 | about 81 | restarted by hand about 10:38 |
| 3 | 14:43 | 33 | about 91 | Postgres restarted itself at 14:54:51; errors continued while browsers kept polling |

From 08:39 to 09:30, 19 browsers sent exactly 3 full reloads a minute each (32 requests a second) with **no writes**:
nobody was using them.

## Evidence

**Traffic (API gateway logs).** 530,096 requests in the day: 494,097 table reads, 694 writes, 0 real-time requests.
Collapse minutes: latency went from about 170 ms to 9-42 s, then Cloudflare 522/520/521 errors.

**Server metrics (dashboard graphs, values read by eye).**

| Measure | Normal | During collapse | Limit |
|---|---|---|---|
| Memory committed | about 1.1 GB | 1.7-1.8 GB (marked "severe") | about 400 MB RAM plus swap |
| Swap | about 300 MB | up to about 850 MB | |
| CPU waiting on disk (IO wait) | near 0% | 55% (07:04), about 40% (second window), 85-90% (third) | |
| Database connections | 15-17 | peak about 19 | 60 |
| Database size on disk | 0.03 GB | unchanged | 2 GB |

**Ruled out**

- Connection leak or connection limit: never above about 19 of 60. "Timed out acquiring connection from connection
  pool" (pool of 10) appeared only once the server was already stalling.
- Real-time subscriptions: the app uses none.
- Disk full: 0.03 of 2 GB.
- CPU-bound queries: run warm as a signed-in member, all 34 queries took 1.5 ms to execute plus 1.3 ms to plan.
  Caveat: the data was tiny (31 profiles, 1 team). Cost with a large dataset is untested.
- A particular agent action: writes were 0-30 a minute, and a collapse followed rising browser count, not any one action.

**Amplifiers in the app (read in code; their share of the extra load is inferred).** A new reload starts even if the
last one has not finished; there is no back-off after errors; the Supabase library retries 503 and 520 responses.
During outages reloads rose to as many as 471 a minute, against about 146 before.

## Free tier or TeamBridge code?

Both. The free instance is the ceiling and TeamBridge uses it wastefully. The harness bug pushed it over. It was not
only a test artefact: about 35-40 people with TeamBridge visible on screen would produce a similar load. That is an
estimate from the figures above, not a test with real people. Hidden tabs do not poll.

## Not established

- Which process used the memory (no per-process figures were available).
- Whether the self-restarts were out-of-memory kills (no log line says so).
- Whether fixing the app is enough on the free tier (needs a controlled load test).
- The live project's size and load (not examined).

## Effect on test results

Kept retest reports (32) ran before the third collapse; one (T02-D) ended in the minute it began. Parts of the
baseline overlap short stalls (07:04-07:05, 08:54, 09:11-09:12), so some baseline "slow" or "stuck" complaints may
come from the server rather than the site.

## Proposed fixes (not yet made)

1. Harness: close each agent's browser when it finishes, and fix idle closing. Check the open-session count.
2. App: one database function that returns the whole snapshot (1 request instead of 34); never overlap reloads;
   back off after errors; pause when the user is idle.
3. Controlled load test on staging, stepping from 10 to 40 browsers while watching memory, with a stop threshold.
4. Only then resume the retest. Paid compute is a separate decision for real events.

## Where the evidence is

`~/Downloads/teambridge-rca-2026-12-08/`: server logs (database, API gateway summary, auth, connection pooler),
dashboard graph screenshots, queries used, and a copy of all test results. Free-tier logs expire after about a day.
