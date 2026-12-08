// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { RequestButton } from '../components/teams/TeamCard'
import { AppStateContext } from '../state/AppState'
import type { AppStateValue } from '../state/AppState'
import { createSeedState } from './fixtures/seed'

afterEach(cleanup)

describe('request button for a team that cannot contact others yet', () => {
  it.each([['pending', 'Awaiting verification'], ['suspended', 'Team suspended']] as const)('says why in its label while %s', (verification, label) => {
    const seed = createSeedState()
    const mine = seed.activeTeamId
    const state = { ...seed, connections: [], teams: seed.teams.map((t) => (t.id === mine ? { ...t, verification } : t)) }
    const them = state.teams.find((t) => t.id !== mine)!
    const value = { state, dispatch: () => {}, me: state.teams.find((t) => t.id === mine)! } as unknown as AppStateValue
    render(<MemoryRouter><AppStateContext.Provider value={value}><RequestButton teamId={them.id} onRequest={() => {}} /></AppStateContext.Provider></MemoryRouter>)
    expect((screen.getByRole('button', { name: label }) as HTMLButtonElement).disabled).toBe(true)
  })
})
