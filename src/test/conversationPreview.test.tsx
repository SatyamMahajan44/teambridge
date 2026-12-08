// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { ConversationList } from '../components/messages/ConversationList'
import { messageFromRow } from '../live/rows'
import { AppStateContext } from '../state/AppState'
import type { AppStateValue } from '../state/AppState'
import type { AppState, Message } from '../types'
import { createSeedState } from './fixtures/seed'

afterEach(cleanup)

const seed = createSeedState()
const me = seed.teams.find((t) => t.id === seed.activeTeamId)!
const them = seed.teams.find((t) => t.id !== me.id)!
const conversation = { id: 'cv-x', teamIds: [me.id, them.id], status: 'active', requestedBy: me.id, createdAt: '2026-01-01T00:00:00Z', lastReadAt: {}, mutedBy: [] }

function show(senderUserId: string | undefined) {
  const message: Message = { id: 'msg-x', conversationId: 'cv-x', senderTeamId: me.id, senderUserId, body: 'See you Saturday', createdAt: '2026-01-01T00:00:00Z', kind: 'text' }
  const state = { ...seed, viewer: { userId: 'user-me' }, conversations: [conversation], messages: [message] } as unknown as AppState
  render(<MemoryRouter><AppStateContext.Provider value={{ state, me, dispatch: () => {} } as unknown as AppStateValue}><ConversationList /></AppStateContext.Provider></MemoryRouter>)
}

describe('conversation preview', () => {
  it.each([['user-me', /^You: See you/], [undefined, /^You: See you/], ['user-teammate', /^Your team: See you/], ['', /^Your team: See you/]])('credits a message sent by %j correctly', (sender, text) => {
    show(sender)
    expect(screen.getByText(text)).toBeTruthy()
  })

  it('keeps who sent a message when loading it from the database', () => {
    const row = { id: 'm', conversation_id: 'c', sender_team_id: 't', sender_user_id: 'u', body: 'hi', kind: 'text', created_at: '2026-01-01T00:00:00Z' }
    expect(messageFromRow(row).senderUserId).toBe('u')
    expect(messageFromRow({ ...row, sender_user_id: null }).senderUserId).toBe('')
  })
})
