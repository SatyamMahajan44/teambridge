// @vitest-environment happy-dom
import { cleanup, configure, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { TestDb } from '../live/testDb'
import type { createFakeSupabase } from './fakeSupabase'

/**
 * The Parts Bank and acknowledgement letters end to end, through the real pages, against PGlite with
 * the production migrations and row-level security. Dana's team "donor" gives parts; Rana's team
 * "rookies" asks for them and later signs a letter; Mo coordinates; a signed-out visitor verifies.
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
let dana: string, rana: string, mo: string
let offerId = '', requestId = '', letterId = '', code = ''

async function renderLive(path: string, user: string | null) {
  hoisted.fake!.signIn(user ? { id: user, email: `${user}@example.org` } : null)
  window.history.pushState({}, '', path)
  const { default: LiveApp } = await import('../live/LiveApp')
  const { ToastProvider } = await import('../components/ui/Toast')
  return render(<ToastProvider><LiveApp /></ToastProvider>)
}

const one = async (sql: string, params: unknown[] = []) => Object.values((await db.admin(sql, params))[0] ?? {})[0] as string

beforeAll(async () => {
  const { createTestDb, createTeam } = await import('../live/testDb')
  const { createFakeSupabase } = await import('./fakeSupabase')
  db = await createTestDb()
  hoisted.db = db
  hoisted.fake = createFakeSupabase(() => db)
  dana = await db.user('dana')
  rana = await db.user('rana')
  mo = await db.user('mo')
  await db.admin('insert into public.moderators (user_id) values ($1)', [mo])
  await createTeam(db, mo, 'moderators')
  await createTeam(db, dana, 'donor')
  await createTeam(db, rana, 'rookies')
  await db.admin(`update public.teams set name = 'Desert Gears', number = '23456', city = 'Sharjah' where id = 'rookies'`)
  await db.admin(`update public.teams set name = 'Falcon Robotics', number = '12345' where id = 'donor'`)
}, 60_000)

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

afterAll(async () => {
  await db.close()
})

describe('Parts Bank, end to end', () => {
  it('a team with spare parts lists them', async () => {
    const user = userEvent.setup()
    await renderLive('/collaborate/parts/contribute', dana)
    await user.type(await screen.findByLabelText('Part'), 'REV Core Hex Motor')
    await user.selectOptions(screen.getByLabelText('Category'), 'motors')
    const count = screen.getByLabelText('How many')
    await user.clear(count)
    await user.type(count, '3')
    await user.click(screen.getByRole('radio', { name: 'Used, working' }))
    await user.click(screen.getByRole('button', { name: 'List parts' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'REV Core Hex Motor' })).toBeTruthy()
    offerId = await one(`select id from public.parts_offers where team_id = 'donor'`)
    expect(offerId).toMatch(/^po-/)
  })

  it('a team in need explains its situation privately, then asks for two', async () => {
    const user = userEvent.setup()
    await renderLive(`/collaborate/parts/situation?next=${encodeURIComponent(`/collaborate/parts/offers/${offerId}`)}`, rana)
    await user.click(await screen.findByRole('radio', { name: 'Very limited funding' }))
    await user.type(screen.getByLabelText('Your situation'), 'Our school covers registration only and we share one kit with another team.')
    await user.click(screen.getByRole('button', { name: 'Save privately' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'REV Core Hex Motor' })).toBeTruthy()
    const count = await screen.findByLabelText('How many')
    await user.clear(count)
    await user.type(count, '2')
    await user.type(screen.getByLabelText('What will your team use them for?'), 'Our intake and lift both need a motor this season.')
    await user.click(screen.getByRole('button', { name: 'Request these parts' }))
    await waitFor(async () => expect(await one(`select status from public.parts_requests where team_id = 'rookies'`)).toBe('requested'))
    requestId = await one(`select id from public.parts_requests where team_id = 'rookies'`)
  })

  it('the donor cannot see who asked until a coordinator decides', async () => {
    await renderLive(`/collaborate/parts/offers/${offerId}`, dana)
    await screen.findByRole('heading', { level: 1, name: 'REV Core Hex Motor' })
    expect(screen.queryByText(/Desert Gears/)).toBeNull()
    expect(screen.queryByText(/share one kit/)).toBeNull()
  })

  it('a coordinator reads the private situation and approves', async () => {
    const user = userEvent.setup()
    window.localStorage.setItem(`teambridge-live:${mo}`, JSON.stringify({ organizerActive: true }))
    await renderLive('/organizer', mo)
    await user.click(await screen.findByRole('tab', { name: /Parts Bank/ }))
    expect(await screen.findByText(/share one kit with another team/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Approve parts' }))
    await waitFor(async () => expect(await one(`select status from public.parts_requests where id = $1`, [requestId])).toBe('approved'))
    expect(await one(`select available::text from public.parts_offers where id = $1`, [offerId])).toBe('1')
    expect(await one(`select count(*)::text from public.conversations where id = 'cv-donor~rookies'`)).toBe('1')
  })

  it('the receiving team confirms the handover', async () => {
    const user = userEvent.setup()
    await renderLive('/collaborate/parts?tab=mine', rana)
    await user.click(await screen.findByRole('button', { name: 'We received the parts' }))
    // Receipt cannot be undone, so it is confirmed first; the contributing team is told in the conversation.
    expect(await one(`select status from public.parts_requests where id = $1`, [requestId])).toBe('approved')
    await user.click(await screen.findByRole('button', { name: 'We received them' }))
    await waitFor(async () => expect(await one(`select status from public.parts_requests where id = $1`, [requestId])).toBe('received'))
    expect(await one(`select count(*)::int from public.messages where kind = 'system' and body like '%confirmed they received%'`)).toBe(1)
  })
})

describe('Acknowledgement letters, end to end', () => {
  it('the donor asks for a letter drafted from the donation', async () => {
    const user = userEvent.setup()
    await renderLive(`/collaborate/letters/new?source=${encodeURIComponent(`parts:${requestId}`)}`, dana)
    expect(await screen.findByDisplayValue('Acknowledgement of a parts donation')).toBeTruthy()
    const body = screen.getByLabelText('Letter') as HTMLTextAreaElement
    expect(body.value).toContain('Falcon Robotics donated 2 × REV Core Hex Motor')
    // The contributing team never saw why the parts were requested, so the receiving team fills that in.
    expect(body.value).not.toContain('intake and lift both need')
    expect(body.value).toContain('[[what your team is using the parts for]]')
    expect(screen.getByRole('article', { name: 'Letter preview' }).textContent).toContain('Desert Gears')
    await user.click(screen.getByRole('button', { name: 'Send request' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Acknowledgement of a parts donation' })).toBeTruthy()
    letterId = await one(`select id from public.ack_letters where requester_team_id = 'donor'`)
  })

  it('the receiving team must replace the placeholder before it can sign', async () => {
    const user = userEvent.setup()
    await renderLive(`/collaborate/letters/${letterId}`, rana)
    expect((await screen.findByRole('button', { name: 'Sign' })).hasAttribute('disabled')).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const body = screen.getByLabelText('Letter') as HTMLTextAreaElement
    const fills = ['our intake and lift', 'The motors let us finish our lift before our first qualifier.']
    const edited = body.value.replace(/\[\[[^\]]*\]\]/g, () => fills.shift() ?? '')
    await user.clear(body)
    await user.click(body)
    await user.paste(edited)
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(async () => expect(await one(`select edited_by_recipient::text from public.ack_letters where id = $1`, [letterId])).toBe('true'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign' }).hasAttribute('disabled')).toBe(false))
  })

  it('once signed, both teams see the code and the donor can download the PDF', async () => {
    const signature = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8U'
    code = String((await db.as(rana, `select public.letter_sign($1, 'Rana Saleh', 'Head coach', $2, (select updated_at from public.ack_letters where id = $1)) as code`, [letterId, signature]))[0].code)
    await renderLive(`/collaborate/letters/${letterId}`, dana)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Download PDF' }).hasAttribute('disabled')).toBe(false))
    expect(screen.getByRole('img', { name: 'Signature of Rana Saleh' })).toBeTruthy()
    expect(screen.getByText(/Signed by Rana Saleh \(Head coach\)/)).toBeTruthy()
    expect(screen.getAllByText(code).length).toBeGreaterThan(0)
  })

  it('anyone can verify the letter without signing in', async () => {
    await renderLive(`/verify/${code.toLowerCase()}`, null)
    expect(await screen.findByText(/This is a genuine letter, signed on TeamBridge by Rana Saleh for Desert Gears/)).toBeTruthy()
    expect(screen.getByText(/The motors let us finish our lift/)).toBeTruthy()
    cleanup()
    await renderLive('/verify/TB-0000-0000-0000-0000', null)
    expect(await screen.findByText('No signed letter has this code')).toBeTruthy()
  })

  it('a withdrawn signature shows as no longer valid', async () => {
    await db.as(rana, `select public.letter_revoke($1, 'Issued in error')`, [letterId])
    await renderLive(`/verify/${code}`, null)
    expect(await screen.findByText(/This letter is no longer valid/)).toBeTruthy()
  })
})

describe('Collaborate hub', () => {
  it('links to the Parts Bank and letters', async () => {
    await renderLive('/collaborate', rana)
    expect(await screen.findByRole('link', { name: /Parts Bank/ })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Acknowledgement letters/ })).toBeTruthy()
  })
})
