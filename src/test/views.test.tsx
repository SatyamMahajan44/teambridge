// @vitest-environment happy-dom
import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createSeedState } from '../data/seed'
import type { DemoState } from '../types'
import { memoryRepository, renderRoute } from './render'

/** Seed data seen as another demo team, or as the organizer. */
const as = (patch: Partial<DemoState>): DemoState => ({ ...createSeedState(), ...patch })

async function settled(): Promise<HTMLElement> {
  const main = await screen.findByRole('main')
  await waitFor(() => expect(main.querySelector('[role="status"][aria-label^="Loading"]')).toBeNull())
  return main
}

describe('dashboard tabs', () => {
  it.each(['requests', 'connections', 'messages', 'workshops', 'saved', 'history'])('renders the %s tab', async (tab) => {
    renderRoute(`/dashboard?tab=${tab}`)
    await settled()
    expect(screen.getByRole('tab', { selected: true }).textContent).toMatch(new RegExp(tab, 'i'))
  })

  it('opens the tab a legacy hash points at', async () => {
    renderRoute('/dashboard#past')
    await settled()
    expect(screen.getByRole('tab', { selected: true }).textContent).toMatch(/history/i)
  })
})

describe('views of other demo teams', () => {
  const teams = createSeedState().teams.filter((t) => t.kind === 'demo').map((t) => t.id)

  it.each(teams)('renders the dashboard and messages as %s', async (id) => {
    const repository = memoryRepository(as({ activeTeamId: id }))
    const { unmount } = renderRoute('/dashboard?tab=connections', { repository })
    await settled()
    unmount()
    renderRoute('/messages', { repository })
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy()
  })

  it('shows a circle workspace to a member team', async () => {
    renderRoute('/collaborate/circles/rookies-across-zones', { repository: memoryRepository(as({ activeTeamId: 'savanna-circuit' })) })
    const main = await settled()
    expect(main.textContent).toMatch(/Rookies Across Time Zones/)
  })

  it('shows a follow-up to the team that wrote it', async () => {
    renderRoute('/collaborate/follow-ups/intake-shim-followup', { repository: memoryRepository(as({ activeTeamId: 'nile-gearworks' })) })
    await settled()
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })

  it('shows a private review to its own team', async () => {
    renderRoute('/collaborate/reviews/private-drive-code', { repository: memoryRepository(as({ activeTeamId: 'deccan-drivetrain' })) })
    await settled()
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy()
  })
})

describe('organizer role', () => {
  const organizer = () => memoryRepository(as({ organizerActive: true }))

  it.each(['/organizer', '/workshops', '/help', '/collaborate/circles', '/collaborate/reviews', '/learn/topics', '/events/ev-first-auto'])('renders %s as the organizer', async (route) => {
    renderRoute(route, { repository: organizer() })
    const main = await settled()
    expect((main.textContent ?? '').length).toBeGreaterThan(40)
  })
})
