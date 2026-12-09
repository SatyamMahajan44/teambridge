// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui/Toast'
import { useDemo } from '../state/DemoProvider'
import { rookieTeam } from '../state/testUtils'
import { LiveProvider, useLiveSession } from './LiveProvider'
import { teamToRow } from './rows'
import type { Row } from './rows'

const fake = vi.hoisted(() => ({
  listener: null as null | ((event: string, session: { user: { id: string } } | null) => void),
  select: vi.fn<(table: string) => Promise<Row[]>>(),
  apply: vi.fn<() => Promise<void>>(),
}))
vi.mock('./supabase', () => ({
  supabaseBackend: () => ({ select: fake.select, apply: fake.apply }),
  supabase: () => ({ auth: {
    getSession: async () => ({ data: { session: { user: { id: 'alice' } } }, error: null }),
    onAuthStateChange: (listener: typeof fake.listener) => {
      fake.listener = listener
      return { data: { subscription: { unsubscribe: () => { fake.listener = null } } } }
    },
  } }),
}))

function View() {
  const live = useLiveSession()
  const { state, me, dispatch } = useDemo()
  return <>
    <p data-testid="phase">{live?.phase}</p>
    <p data-testid="viewer">{state.viewer?.userId ?? 'none'}</p>
    <p data-testid="about">{me?.about}</p>
    <button onClick={() => void live?.reload()}>Refresh</button>
    <button onClick={() => dispatch({ type: 'updateTeam', team: { ...me, about: 'New description' } })}>Edit</button>
  </>
}

const profile: Row = { id: 'alice', display_name: 'Alice', role_kind: 'coach' }
const rows = (table: string): Row[] => table === 'profiles' ? [profile]
  : table === 'team_members' ? [{ team_id: 'alpha', user_id: 'alice', role: 'owner' }]
  : table === 'teams' ? [teamToRow(rookieTeam({ id: 'alpha', about: 'Original description' }))] : []

beforeEach(() => {
  fake.select.mockReset().mockImplementation(async (table) => rows(table))
  fake.apply.mockReset().mockResolvedValue(undefined)
})
afterEach(() => { cleanup(); window.localStorage.clear() })

async function start() {
  render(<ToastProvider><LiveProvider><View /></LiveProvider></ToastProvider>)
  await waitFor(() => expect(screen.getByTestId('phase').textContent).toBe('ready'))
}

function holdRefresh() {
  let release!: (value: Row[]) => void
  const held = new Promise<Row[]>((resolve) => { release = resolve })
  fake.select.mockImplementation((table) => table === 'profiles' ? held : Promise.resolve(rows(table)))
  fireEvent.click(screen.getByText('Refresh'))
  return () => release([profile])
}

describe('live refresh and authentication races', () => {
  it('does not restore private state after sign-out during a refresh', async () => {
    await start()
    const release = holdRefresh()
    act(() => fake.listener?.('SIGNED_OUT', null))
    await act(async () => { release() })
    expect(screen.getByTestId('phase').textContent).toBe('signed-out')
    expect(screen.getByTestId('viewer').textContent).toBe('none')
  })

  it('does not overwrite a newer edit when an earlier refresh finishes', async () => {
    await start()
    const release = holdRefresh()
    fireEvent.click(screen.getByText('Edit'))
    await waitFor(() => expect(fake.apply).toHaveBeenCalled())
    await act(async () => { release() })
    expect(screen.getByTestId('about').textContent).toBe('New description')
  })

  it('does not reset the page for a same-user token refresh', async () => {
    await start()
    const reads = fake.select.mock.calls.length
    act(() => fake.listener?.('TOKEN_REFRESHED', { user: { id: 'alice' } }))
    expect(screen.getByTestId('phase').textContent).toBe('ready')
    expect(fake.select.mock.calls.length).toBe(reads)
  })
})
