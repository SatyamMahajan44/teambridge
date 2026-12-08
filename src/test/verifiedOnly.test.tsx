// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { NewHelpRequestModal } from '../components/help/NewHelpRequestModal'
import { ToastProvider } from '../components/ui/Toast'
import type { Action } from '../state/actions'
import { AppStateContext } from '../state/AppState'
import type { AppStateValue } from '../state/AppState'
import { reducer } from '../state/reducer'
import { postingHold } from '../state/selectors'
import type { AppState } from '../types'
import { createSeedState } from './fixtures/seed'

afterEach(cleanup)

const seed = createSeedState()
const mine = seed.activeTeamId
const withMine = (verification: 'pending' | 'suspended' | 'verified'): AppState => ({ ...seed, organizerActive: false, teams: seed.teams.map((t) => (t.id === mine ? { ...t, verification } : t)) })

const at = new Date().toISOString()
const request = { id: 'hr-x', teamId: mine, title: 'Encoder drift', category: 'programming', description: 'It drifts', tried: 'Resetting', supportType: 'any', context: '', language: 'English', mode: 'either', createdAt: at, status: 'open' }
const held = [
  { type: 'createHelpRequest', request },
  { type: 'addHelpReply', response: { id: 'resp-x', requestId: seed.helpRequests[0].id, teamId: mine, kind: 'reply', message: 'Try this', createdAt: at } },
  { type: 'registerForEvent', id: 'reg-x', eventId: seed.events[0].id, teamId: mine, participants: 2, at },
  { type: 'topicCreate', topic: { id: 'topic-x', teamId: mine, title: 'PID', goal: 'Tune it', difficulty: 'beginner', languages: ['English'], times: '', setup: '', at, interest: [] } },
] as unknown as readonly Action[]

describe('posting while a team is not verified', () => {
  it.each(['pending', 'suspended'] as const)('saves nothing while %s, because the database would refuse it', (verification) => {
    const state = withMine(verification)
    for (const action of held) expect(reducer(state, action), action.type).toBe(state)
  })

  it('still works for a verified team', () => {
    const state = withMine('verified')
    expect(postingHold(state)).toBeUndefined()
    expect(reducer(state, held[0]).helpRequests.some((r) => r.id === 'hr-x')).toBe(true)
  })

  it('shows the reason in place of the help request form', () => {
    const state = withMine('pending')
    const value = { state, dispatch: () => {}, me: state.teams.find((t) => t.id === mine)! } as unknown as AppStateValue
    render(<MemoryRouter><ToastProvider><AppStateContext.Provider value={value}><NewHelpRequestModal open onClose={() => {}} /></AppStateContext.Provider></ToastProvider></MemoryRouter>)
    expect(screen.getByText(/waiting for verification/i)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /post public request/i })).toBeNull()
  })
})
