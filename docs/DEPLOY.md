# Deploying TeamBridge

TeamBridge builds in one of two modes:

| Mode | When | What it is |
| --- | --- | --- |
| **Live** | `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set at build time | Real accounts, real teams and real messages, stored in Supabase and protected by row-level security. |
| **Demo** | Those variables are missing | The self-contained interactive demo with fictional teams. Nothing leaves the visitor's browser. |

This guide sets up **live mode on Vercel with Supabase**. Allow about 45 minutes the first time.

## What live mode includes

- Sign-in by emailed one-time link, for adults (18+) only: coaches and adult mentors. Students take part through their team.
- Profile setup with 18+, youth protection and policy confirmations.
- Team registration. New teams stay **pending** until a moderator verifies them, then appear in the directory and can contact other teams.
- Joining a team by invite code; member removal; ownership transfer; account deletion.
- Discover (directory, filters, matching, availability overlap), connection requests, meetings, team-to-team messages readable by every adult on both teams, Help Board, reports, blocks, and a moderation area for verification and reports.

Not in the first live release (shown as "Not open yet"): Design Reviews, Build Circles, Team Journey, workshops and events, and email digests.

## 1. Create the Supabase project

1. Create a free account at supabase.com and a new project. Choose the region closest to most teams, and save the database password in your password manager.
2. Apply every file in `supabase/migrations/` in filename order, once each. For a new project, start with `20261123000000_init.sql`, then apply subsequent migrations. For an existing project, apply only migrations not already recorded as applied. With the Supabase CLI, `supabase db push` tracks this for you; confirm the linked project before running it.
3. In **Project Settings → API**, copy the **Project URL** and the **anon public** key. Never copy the `service_role` key into the website or Vercel.

## 2. Configure sign-in

In **Authentication**:

1. **Sign In / Providers → Email**: keep Email enabled. Turn **Confirm email** on.
2. **URL Configuration**: set **Site URL** to your final address (for example `https://teambridge.example.org`). Under **Redirect URLs** add the same address and your Vercel preview pattern (for example `https://*-yourteam.vercel.app`).
3. **Emails → SMTP Settings**: connect your own email sender (for example Resend, Postmark or Amazon SES). Supabase's built-in sender is limited to a few emails an hour and is not meant for production, so this step is required before launch.
4. **Emails → Templates → Magic Link**: replace the text with something recognisable, for example "Your TeamBridge sign-in link". Do not ask for replies to this address unless someone reads them.
5. Recommended: **Attack Protection → CAPTCHA** with Cloudflare Turnstile or hCaptcha to stop automated sign-ups. If you enable it, sign-in will need a small code change to pass the CAPTCHA token; ask for it before turning it on.

## 3. Add the first moderator

Sign in once on the deployed site (step 4) with the moderator's email so the account exists. Then, in the SQL Editor:

```sql
insert into public.moderators (user_id)
select id from auth.users where email = 'moderator@example.org';
```

Moderators get a **Moderation** item in the account menu. Helper functions used by the security rules live in a `private` schema; keep it out of **Project Settings → API → Exposed schemas** (the default). They verify new teams and review reports, and can read only messages that someone reported. The operator (anyone using the SQL Editor) can also verify a team:

```sql
update public.teams set verification = 'verified' where id = 'team-id';
```

Before verifying a team, check its number against FIRST's public team listings and confirm with the coach, by email, that they registered it.

## 4. Deploy on Vercel

1. Put this folder in a GitHub repository (do not commit `.env` files) and import it at vercel.com → **Add New → Project**.
2. Vercel reads `vercel.json`: Vite, `bun install --frozen-lockfile`, `bun run build`, output `dist`.
3. In **Settings → Environment Variables** add, for Production and Preview:
   - `VITE_SUPABASE_URL` = the Project URL
   - `VITE_SUPABASE_ANON_KEY` = the anon public key
4. Deploy. Then in **Settings → Domains** add your domain and update the Supabase Site URL to match.

The anon key is designed to be public. Every table has row-level security, and the anonymous role has no table access at all.

`vercel.json` also sets a strict Content Security Policy and security headers, long-term caching for hashed assets, and sends every page address to the app so deep links work. If you add another external service, add its address to `connect-src` in the policy.

**Recommended hardening:** in `vercel.json`, replace both `*.supabase.co` entries in `connect-src` with your exact project host (for example `https://abcd1234.supabase.co wss://abcd1234.supabase.co`), so the page can only talk to your own project. Then update the matching line in `src/lib/deployConfig.test.ts`.

## 5. Check before inviting teams

- [ ] Sign in with a new email, complete the profile and register a test team. It shows "waiting for verification" and is not in the directory for others.
- [ ] As the moderator, verify it. Register a second team with another email, verify it, and send a connection request between them.
- [ ] Accept, message both ways, and confirm a second adult invited to one team can read the conversation.
- [ ] Report a message, then check the moderator sees that message and nothing else from the conversation.
- [ ] Block, unblock, delete a test account.
- [ ] Open the site on a phone.
- [ ] Remove the test teams (Moderation → Suspend, or `delete from public.teams where id = '...'` in the SQL Editor).

## Decisions only you can make

These are not settled by the code:

1. **Who operates TeamBridge** (a person, a school or an organisation) and a monitored contact email. Set `operatorName` and `operatorContactEmail` in `src/config/site.ts`; the Safety and Privacy pages show them.
2. **Legal review** of the Privacy Policy, Code of Conduct and Safety page, including which data-protection laws apply where your users are (for example GDPR, UK GDPR, COPPA, UAE PDPL), and how long messages and reports are kept.
3. **Moderators**: who they are, how they are screened, and how quickly reports are answered.
4. **Student accounts**. The first release is adults only on purpose: it removes any private adult–student channel. Adding students later needs parental consent and a review of the youth protection rules first.
5. **Name and domain**: "TeamBridge" is a working name that has not been checked.

## Running locally

```bash
bun install
bun run dev          # demo mode
```

For live mode locally, create `.env.local` (it is ignored by git) with the two `VITE_SUPABASE_*` values and add `http://localhost:5173` to the Supabase redirect URLs.

`bun run check` runs the type check, lint and all tests, including the row-level security tests. Those load the real migration into an in-memory Postgres (PGlite), so they need no Supabase account.
