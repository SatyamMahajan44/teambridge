// @vitest-environment happy-dom
import { act, cleanup, configure, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { TestDb } from '../live/testDb'
import type { createFakeSupabase } from './fakeSupabase'

/**
 * The live (Supabase) app, rendered for real against PGlite with the production migration and
 * row-level security. Only Supabase's client is replaced, by a thin adapter over the same database.
 */
const hoisted = vi.hoisted(() => ({ db: null as TestDb | null, fake: null as ReturnType<typeof createFakeSupabase> | null }))

vi.mock('../live/mode', () => ({
  LIVE_CONFIG: { url: 'http://localhost:54321', anonKey: 'test-anon-key' },
  IS_LIVE: true,
  copy: (_demo: string, live: string) => live,
}))

vi.mock('../live/supabase', () => ({
  supabase: () => hoisted.fake!.client,
  supabaseBackend: () => hoisted.fake!.backend,
}))

configure({ asyncUtilTimeout: 10_000 })

let db: TestDb
let owner: string
let moderator: string

async function renderLive(path: string, user: { id: string; email: string } | null) {
  hoisted.fake!.signIn(user)
  window.history.pushState({}, '', path)
  const { default: LiveApp } = await import('../live/LiveApp')
  const { ToastProvider } = await import('../components/ui/Toast')
  return render(<ToastProvider><LiveApp /></ToastProvider>)
}

async function newAuthUser(name: string): Promise<{ id: string; email: string }> {
  const id = crypto.randomUUID()
  const email = `${name}@example.org`
  await db.admin('insert into auth.users (id, email) values ($1, $2)', [id, email])
  return { id, email }
}

beforeAll(async () => {
  const { createTestDb, createTeam } = await import('../live/testDb')
  const { createFakeSupabase } = await import('./fakeSupabase')
  db = await createTestDb()
  hoisted.db = db
  hoisted.fake = createFakeSupabase(() => db)
  owner = await db.user('owner')
  moderator = await db.user('mo')
  await db.admin('insert into public.moderators (user_id) values ($1)', [moderator])
  await createTeam(db, moderator, 'moderators')
  await createTeam(db, owner, 'alpha')
  await createTeam(db, await db.user('pending-coach'), 'waiting', false)
}, 60_000)

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

afterAll(async () => {
  await db.close()
})

describe('live app, signed out', () => {
  it('shows the landing page and sends a sign-in link', async () => {
    const user = userEvent.setup()
    await renderLive('/', null)
    expect(await screen.findByRole('heading', { level: 1, name: /Connect your FTC team/ })).toBeTruthy()
    await user.click(screen.getByRole('link', { name: 'Sign in as a coach' }))
    await user.type(await screen.findByLabelText(/^Email/), 'coach@example.org')
    await user.click(screen.getByRole('button', { name: /send|sign in|email me/i }))
    await waitFor(() => expect(hoisted.fake!.client.auth.signInWithOtp).toHaveBeenCalled())
    await user.click(await screen.findByRole('button', { name: 'Use a different email' }))
  })

  it('sends unknown addresses to sign-in', async () => {
    await renderLive('/dashboard', null)
    expect(await screen.findByLabelText(/^Email/)).toBeTruthy()
  })
})

describe('live onboarding', () => {
  it('creates a profile, then joins a team with an invite code', async () => {
    const user = userEvent.setup()
    const [{ code }] = await db.as(owner, `insert into public.team_invites (team_id, role) values ('alpha', 'mentor') returning code`)
    const newcomer = await newAuthUser('newcomer')
    await renderLive('/', newcomer)

    expect(await screen.findByRole('heading', { level: 1, name: 'About you' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0)
    await user.type(screen.getByLabelText(/^Your name/), 'Mentor Lina')
    await user.click(screen.getByRole('radio', { name: /Adult mentor/ }))
    for (const box of screen.getAllByRole('checkbox')) await user.click(box)
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Your team' })).toBeTruthy()
    await user.type(screen.getByLabelText(/^Invite code/), 'nope')
    await user.click(screen.getByRole('button', { name: 'Join team' }))
    expect(await screen.findByText(/Enter the invite code/)).toBeTruthy()
    await user.clear(screen.getByLabelText(/^Invite code/))
    await user.type(screen.getByLabelText(/^Invite code/), String(code))
    await user.click(screen.getByRole('button', { name: 'Join team' }))

    await waitFor(async () => expect((await db.admin('select 1 from public.team_members where user_id = $1', [newcomer.id])).length).toBe(1))
  })

  it('asks for a role instead of assuming the person is a coach', async () => {
    const user = userEvent.setup()
    const undecided = await newAuthUser('undecided')
    await renderLive('/', undecided)

    expect(await screen.findByRole('heading', { level: 1, name: 'About you' })).toBeTruthy()
    for (const radio of screen.getAllByRole('radio')) expect(radio.getAttribute('aria-checked')).toBe('false')
    await user.type(screen.getByLabelText(/^Your name/), 'Sam Undecided')
    for (const box of screen.getAllByRole('checkbox')) await user.click(box)
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByText('Choose your role.')).toBeTruthy()
    expect((await db.admin('select 1 from public.profiles where id = $1', [undecided.id])).length).toBe(0)
  })

  it('keeps the policy links outside the checkbox label', async () => {
    const someone = await newAuthUser('reader')
    await renderLive('/', someone)
    const box = await screen.findByRole('checkbox', { name: /accept the Terms of Use, Code of Conduct and Privacy Policy/ })
    expect(box.closest('label')!.querySelector('a')).toBeNull()
    expect(screen.getAllByRole('link', { name: 'Terms of Use' }).length).toBeGreaterThan(0)
  })

  it('explains why a page is locked until the person is on a team', async () => {
    const teamless = await newAuthUser('teamless')
    await db.admin(`insert into public.profiles (id, display_name, role_kind, adult_attested, ypp_attested, policies_version) values ($1, 'Teamless', 'mentor', true, true, $2)`, [teamless.id, (await import('../config/site')).SITE.policyVersion])
    await renderLive('/help', teamless)
    expect(await screen.findByRole('heading', { level: 1, name: 'Your team' })).toBeTruthy()
    expect(screen.getByText(/Help Board opens once you are on a team/)).toBeTruthy()
    await waitFor(() => expect(window.location.pathname).toBe('/'))
    cleanup()

    await renderLive('/directory', teamless)
    expect(await screen.findByRole('heading', { level: 1, name: 'Your team' })).toBeTruthy()
    expect(screen.getByText(/There is no page at \/directory/)).toBeTruthy()
    expect(document.title).not.toMatch(/Page not found/)
  })

  it('keeps a half-filled form when the same user\'s session refreshes', async () => {
    const user = userEvent.setup()
    const refresher = await newAuthUser('refresher')
    await renderLive('/', refresher)

    expect(await screen.findByRole('heading', { level: 1, name: 'About you' })).toBeTruthy()
    await user.type(screen.getByLabelText(/^Your name/), 'Student Ana')
    act(() => {
      hoisted.fake!.emitAuth('TOKEN_REFRESHED')
      hoisted.fake!.emitAuth('SIGNED_IN')
    })

    await new Promise((r) => setTimeout(r, 50))
    expect(screen.getByRole('heading', { level: 1, name: 'About you' })).toBeTruthy()
    expect((screen.getByLabelText(/^Your name/) as HTMLInputElement).value).toBe('Student Ana')
  })
})

describe('live app, signed in', () => {
  it('shows the dashboard and lets the owner create an invite', async () => {
    const user = userEvent.setup()
    await renderLive('/settings', { id: owner, email: 'owner@example.org' })
    await user.click(await screen.findByRole('button', { name: 'Invite a mentor' }))
    const modal = await screen.findByRole('dialog')
    expect(within(modal).getByText(/[a-f0-9]{8,}/)).toBeTruthy()
    await user.click(within(modal).getByRole('button', { name: 'Done' }))
    const invites = await db.admin(`select 1 from public.team_invites where team_id = 'alpha'`)
    expect(invites.length).toBeGreaterThan(0)
  })

  it('points the owner from the dashboard to inviting teammates', async () => {
    await renderLive('/dashboard', { id: owner, email: 'owner@example.org' })
    const link = await screen.findByRole('link', { name: /Invite teammates/ })
    expect(link.getAttribute('href')).toBe('/settings?tab=members')
  })

  it('shows the account panel and signs out', async () => {
    const user = userEvent.setup()
    await renderLive('/settings?tab=account', { id: owner, email: 'owner@example.org' })
    await user.click(await screen.findByRole('button', { name: 'Delete my account' }))
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    await user.click(screen.getAllByRole('button', { name: 'Sign out' })[0])
    expect(await screen.findByLabelText(/^Email/)).toBeTruthy()
  })

  it.each(['/dashboard', '/teams', '/help', '/messages', '/preferences', '/collaborate', '/register'])('renders %s for a signed-in coach', async (path) => {
    await renderLive(path, { id: owner, email: 'owner@example.org' })
    const main = await screen.findByRole('main')
    await waitFor(() => expect(main.querySelector('[role="status"][aria-label^="Loading"]')).toBeNull())
    expect((main.textContent ?? '').length).toBeGreaterThan(30)
  })

  it('lets a moderator verify a waiting team', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(`teambridge-live:${moderator}`, JSON.stringify({ organizerActive: true }))
    await renderLive('/organizer', { id: moderator, email: 'mo@example.org' })
    await user.click(await screen.findByRole('button', { name: 'Verify' }))
    await waitFor(async () => expect((await db.admin(`select verification from public.teams where id = 'waiting'`))[0].verification).toBe('verified'))
    await act(async () => {
      await user.click(screen.getByRole('tab', { name: /reports/i }))
    })
  })
})
