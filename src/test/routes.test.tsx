// @vitest-environment happy-dom
import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderRoute } from './render'

const PAGES: readonly (readonly [string, RegExp])[] = [
  ['/terms', /^Terms of Use$/],
  ['/privacy', /^Privacy Policy$/],
  ['/teams', /Find teams/],
  ['/dashboard', /UFORCE/],
  ['/messages', /Team conversations/],
  ['/collaborate', /^Collaborate$/],
  ['/learn', /^Learn$/],
  ['/help', /Ask a specific question, or answer one/],
  ['/workshops', /Learn alongside other teams/],
  ['/register', /Create a team profile/],
]

/** Every other route, including detail pages for seeded records. Each must render a real page, not the fallback. */
const OTHER_ROUTES: readonly string[] = [
  '/teams/savanna-circuit',
  '/teams/uforce',
  '/messages/cv-mont-royal-mecanique~uforce',
  '/messages/new/nile-gearworks',
  '/collaborate/reviews',
  '/collaborate/reviews/new',
  '/collaborate/reviews/intake-double-feed',
  '/collaborate/circles',
  '/collaborate/circles/new',
  '/collaborate/circles/rookies-across-zones',
  '/collaborate/follow-ups',
  '/collaborate/follow-ups/new',
  '/collaborate/follow-ups/intake-shim-followup',
  '/collaborate/parts',
  '/collaborate/parts/contribute',
  '/collaborate/parts/needs/new',
  '/collaborate/parts/situation',
  '/collaborate/letters',
  '/collaborate/letters/new',
  '/verify',
  '/learn/journey',
  '/learn/topics',
  '/learn/topics/new',
  '/learn/topics/topic-driving-basics',
  '/help/hr-autonomous-drift',
  '/events/ev-first-auto',
  '/digest',
  '/preferences',
  '/settings',
  '/organizer',
  '/privacy',
  '/code-of-conduct',
  '/safety',
]

describe('signed-in routes', () => {
  it.each(PAGES)('renders %s with its page heading', async (route, heading) => {
    renderRoute(route)
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeTruthy()
  })

  it.each(OTHER_ROUTES)('renders %s', async (route) => {
    renderRoute(route)
    const main = await screen.findByRole('main')
    await waitFor(() => expect(main.querySelector('[role="status"][aria-label^="Loading"]')).toBeNull())
    expect(main.textContent ?? '').not.toMatch(/page not found|not found/i)
    expect((main.textContent ?? '').trim().length).toBeGreaterThan(40)
  })

  it('sends the home address to the dashboard', async () => {
    renderRoute('/')
    expect(await screen.findByRole('heading', { level: 1, name: /UFORCE/ })).toBeTruthy()
  })

  it('shows the not-found page for an unknown address', async () => {
    renderRoute('/no-such-page')
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy()
  })
})
