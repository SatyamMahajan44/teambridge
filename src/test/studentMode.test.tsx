// @vitest-environment happy-dom
import { cleanup, configure, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import studentModePatch from '../../supabase/staging/student_mode.sql?raw'
import type { TestDb } from '../live/testDb'
import type { createFakeSupabase } from './fakeSupabase'

/**
 * Staging-only student test mode: the live app against PGlite with the production migrations plus
 * the staging patch. Production never gets the patch, and the flag is ignored off a staging host.
 */
const hoisted = vi.hoisted(() => ({ db: null as TestDb | null, fake: null as ReturnType<typeof createFakeSupabase> | null }))

vi.mock('../config/studentMode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../config/studentMode')>()),
  STUDENT_MODE: true,
}))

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

async function renderLive(path: string, user: { id: string; email: string } | null) {
  hoisted.fake!.signIn(user)
  window.history.pushState({}, '', path)
  const { default: LiveApp } = await import('../live/LiveApp')
  const { ToastProvider } = await import('../components/ui/Toast')
  return render(<ToastProvider><LiveApp /></ToastProvider>)
}

beforeAll(async () => {
  const { createTestDb } = await import('../live/testDb')
  const { createFakeSupabase } = await import('./fakeSupabase')
  db = await createTestDb()
  const statements = studentModePatch.split('\n').filter((line) => !line.trim().startsWith('--')).join('\n').split(';').map((s) => s.trim()).filter(Boolean)
  for (const statement of statements) await db.admin(statement)
  hoisted.db = db
  hoisted.fake = createFakeSupabase(() => db)
}, 60_000)

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

afterAll(async () => {
  await db.close()
})

describe('student test mode (staging only)', () => {
  it('labels the site as a staging test and invites students to sign in', async () => {
    await renderLive('/', null)
    expect((await screen.findAllByText(/Staging test site/)).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Accounts are for adults \(18\+\)/)).toBeNull()
  })

  it('lets a student create a profile without claiming to be 18', async () => {
    const user = userEvent.setup()
    const id = crypto.randomUUID()
    await db.admin('insert into auth.users (id, email) values ($1, $2)', [id, 'student@example.test'])
    await renderLive('/', { id, email: 'student@example.test' })

    expect(await screen.findByRole('heading', { level: 1, name: 'About you' })).toBeTruthy()
    await user.click(screen.getByRole('radio', { name: /Student on an FTC team/ }))
    expect(screen.queryByLabelText(/I am 18 or older/)).toBeNull()
    await user.type(screen.getByLabelText(/^Your name/), 'Maya K.')
    for (const box of screen.getAllByRole('checkbox')) await user.click(box)
    await user.click(screen.getByRole('button', { name: 'Continue' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Your team' })).toBeTruthy()
    const [profile] = await db.admin('select role_kind, adult_attested from public.profiles where id = $1', [id])
    expect(profile).toEqual({ role_kind: 'student', adult_attested: false })
  })

  it('still requires adults to confirm their age', async () => {
    const user = userEvent.setup()
    const id = crypto.randomUUID()
    await db.admin('insert into auth.users (id, email) values ($1, $2)', [id, 'mentor@example.test'])
    await renderLive('/', { id, email: 'mentor@example.test' })
    expect(await screen.findByRole('heading', { level: 1, name: 'About you' })).toBeTruthy()
    await user.type(screen.getByLabelText(/^Your name/), 'Mentor Omar')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByText(/accounts are for adults/i)).toBeTruthy()
  })

  it('keeps the database rule for adult roles', async () => {
    const id = crypto.randomUUID()
    await db.admin('insert into auth.users (id, email) values ($1, $2)', [id, 'fake@example.test'])
    await expect(db.as(id, `insert into public.profiles (id, display_name, role_kind, adult_attested, ypp_attested, policies_version) values ($1, 'Fake', 'coach', false, true, 'x')`, [id])).rejects.toThrow()
  })
})
