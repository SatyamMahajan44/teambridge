# Deploying TeamBridge

TeamBridge runs on **Supabase** (database, sign-in and row-level security) and is served by **Vercel**. A production build needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; without them `bun run build` stops with an error rather than shipping a site that cannot work. Allow about 45 minutes the first time.

## What TeamBridge includes

- Sign-in by emailed one-time link, for adults (18+) only: coaches and adult mentors. Students take part through their team.
- Profile setup with 18+, youth protection and policy confirmations. When the policies change, everyone accepts the new version before continuing.
- Team registration. New teams stay **pending** until a moderator verifies them, then appear in the directory and can contact other teams.
- Joining a team by invite code; member removal; ownership transfer; downloading your data; account deletion.
- Discover (directory, filters, matching, availability overlap), connection requests, meetings, team-to-team messages readable by every adult on both teams, Help Board, reports and blocks.
- **Collaborate:** design reviews (public or private, with invited reviewers, structured feedback, test results and live review sessions), Build Circles (applications, invitations, discussion, resources, actions and meeting times), and follow-ups that credit the original idea.
- **Learn:** team journeys with FTC starter milestones, workshop topic requests, team-hosted workshops and external event listings (moderator review, capacity, waitlist, joining details shown only to registered teams), and an in-app summary page.
- A moderation area for team verification, workshop and event review, and reports.

Notifications are shown inside the app. The only emails TeamBridge sends are sign-in links.

## 1. Create the Supabase project

1. Create a free account at supabase.com and a new project. Choose the region closest to most teams, and save the database password in your password manager.
2. In **SQL Editor**, run each file in `supabase/migrations/` once, in order: `20261123000000_init.sql`, `20261125000000_season.sql`, `20261125000100_retention.sql`, then `20261210000000_community.sql`. Paste the whole file into a new query each time. (With the Supabase CLI you can run `supabase db push` instead.)
   The Supabase linter will flag `public.parts_handovers` as a security-definer view. That is intended: the view runs as its owner so a contributing team can see who received its parts, filtered to its own listings, without being able to read the requesting team's private purpose or the coordinator's note.
3. In **Project Settings → API**, copy the **Project URL** and the **anon public** key. Never copy the `service_role` key into the website or Vercel.

## 2. Configure sign-in

In **Authentication**:

1. **Sign In / Providers → Email**: keep Email enabled. Turn **Confirm email** on.
2. **URL Configuration**: set **Site URL** to your final address (for example `https://teambridge.example.org`). Under **Redirect URLs** add the same address and your Vercel preview pattern (for example `https://*-yourteam.vercel.app`).
3. **Emails → SMTP Settings**: connect your own email sender (for example Resend, Postmark or Amazon SES). Supabase's built-in sender is limited to a few emails an hour and is not meant for production, so this step is required before launch.
4. **Emails → Templates → Magic Link**: replace the text with something recognisable, for example "Your TeamBridge sign-in link". Do not ask for replies to this address unless someone reads them.
5. Recommended: **Attack Protection → CAPTCHA** with Cloudflare Turnstile or hCaptcha to stop automated sign-ups. If you enable it, sign-in will need a small code change to pass the CAPTCHA token; ask for it before turning it on.

## 3. Add the first moderator

Sign in once on the deployed site (step 5) with the moderator's email so the account exists. Then, in the SQL Editor:

```sql
insert into public.moderators (user_id)
select id from auth.users where email = 'moderator@example.org';
```

Moderators get a **Moderation** item in the account menu. Helper functions used by the security rules live in a `private` schema; keep it out of **Project Settings → API → Exposed schemas** (the default). They verify new teams and review reports, and can read only messages that someone reported. The operator (anyone using the SQL Editor) can also verify a team:

```sql
update public.teams set verification = 'verified' where id = 'team-id';
```

Before verifying a team, check its number against FIRST's public team listings and confirm with the coach, by email, that they registered it.

## 4. Schedule the retention clean-up

The Privacy Policy promises that closed teams are deleted after 12 months, closed reports after 2 years, and expired invites removed. In **Integrations → Cron**, enable Cron and add a job that runs daily (for example `0 3 * * *`) with the SQL:

```sql
select private.purge_expired_data();
```

Users can never call this function; only the database owner and the scheduler can.

## 5. Deploy on Vercel

1. Put this folder in a GitHub repository (do not commit `.env` files) and import it at vercel.com → **Add New → Project**.
2. Vercel reads `vercel.json`: Vite, `bun install --frozen-lockfile`, `bun run build`, output `dist`.
3. In **Settings → Environment Variables** add, for Production and Preview:
   - `VITE_SUPABASE_URL` = the Project URL
   - `VITE_SUPABASE_ANON_KEY` = the anon public key
4. Deploy. Then in **Settings → Domains** add your domain and update the Supabase Site URL to match.

The anon key is designed to be public. Every table has row-level security, and the anonymous role has no table access at all.

`vercel.json` also sets a strict Content Security Policy and security headers, long-term caching for hashed assets, and sends every page address to the app so deep links work. If you add another external service, add its address to `connect-src` in the policy.

**Recommended hardening:** in `vercel.json`, replace both `*.supabase.co` entries in `connect-src` with your exact project host (for example `https://abcd1234.supabase.co wss://abcd1234.supabase.co`), so the page can only talk to your own project. Then update the matching line in `src/lib/deployConfig.test.ts`.

## 6. Check before inviting teams

- [ ] Sign in with a new email, complete the profile and register a test team. It shows "waiting for verification" and is not in the directory for others.
- [ ] As the moderator, verify it. Register a second team with another email, verify it, and send a connection request between them.
- [ ] Accept, message both ways, and confirm a second adult invited to one team can read the conversation.
- [ ] Report a message, then check the moderator sees that message and nothing else from the conversation.
- [ ] Create a public design review on one team and leave feedback from the other; create a private one and check the second team cannot see it until invited.
- [ ] Create a Build Circle, apply from the second team, accept, post and propose a meeting time.
- [ ] Propose a workshop, approve it as the moderator, register from the other team and check the joining link appears only after registering.
- [ ] Download your data (Team settings → Your account) and open the file.
- [ ] Block, unblock, delete a test account.
- [ ] Open the site on a phone.
- [ ] Remove the test teams (Moderation → Suspend, or `delete from public.teams where id = '...'` in the SQL Editor).

## Before you invite teams

1. **Operator and contact (optional but recommended).** Set `operatorName` and `operatorContactEmail` in `src/config/site.ts`. Until you do, the policies name UFORCE as the operator and send people to the in-app Report button. A monitored address makes privacy requests and urgent safety concerns easier to handle.
2. **Review the policies.** The Privacy Policy is written to the GDPR standard (which also covers UAE PDPL). Have someone qualified read it, and the Terms of Use, against where your users are. If you change any policy text, update `policyVersion` and `policyEffectiveDate` in `src/config/site.ts`; everyone is then asked to accept the new version.
3. **Moderators**: who they are, how they are screened, and how quickly reports are answered.
4. **Student accounts** stay off on purpose: adults only removes any private adult–student channel. Adding students later needs parental consent and a review of the youth protection rules first.
5. **Social previews**: once the domain is final, add `og:url` and `og:image` to `index.html` with absolute URLs.

## Running locally

Create `.env.local` (it is ignored by git) with the two `VITE_SUPABASE_*` values from `.env.example`, add `http://localhost:5173` to the Supabase redirect URLs, then:

```bash
bun install
bun run dev
```

`bun run check` runs the type check, lint and all tests, including the row-level security tests. Those load the real migrations into an in-memory Postgres (PGlite), so they need no Supabase account.
