import { describe, expect, it } from 'vitest'
import { createSeedState } from '../test/fixtures/seed'
import type { AppState, Connection, Conversation, Message } from '../types'
import { reducer } from './reducer'
import { canRequest } from './selectors'

const seed = createSeedState()
const [me, them] = [seed.teams[0], seed.teams[1]]
const withMine = (verification: 'pending' | 'suspended'): AppState => ({ ...seed, connections: [], conversations: [], messages: [], teams: seed.teams.map((t) => (t.id === me.id ? { ...t, verification } : t)) })

describe('a team that is not verified', () => {
  it.each(['pending', 'suspended'] as const)('cannot send a connection request while %s', (verification) => {
    const state = withMine(verification)
    const check = canRequest(state, me.id, them.id, 'one-time')
    expect(check.ok).toBe(false)
    expect(check.ok ? '' : check.reason).toMatch(/verif|suspended/i)
    const connection = { id: 'conn-x', fromTeamId: me.id, toTeamId: them.id, supportType: 'one-time', createdAt: new Date().toISOString(), history: [] } as unknown as Connection
    expect(reducer(state, { type: 'requestConnection', connection })).toBe(state)
  })

  it('cannot start a conversation either', () => {
    const state = withMine('pending')
    const createdAt = new Date().toISOString()
    const conversation = { id: 'cv-x', teamIds: [me.id, them.id], status: 'request', requestedBy: me.id, createdAt, lastReadAt: {}, mutedBy: [] } as Conversation
    const message = { id: 'msg-x', conversationId: 'cv-x', senderTeamId: me.id, senderRole: 'owner', body: 'Hello there', createdAt, kind: 'text' } as Message
    expect(reducer(state, { type: 'startConversation', conversation, message })).toBe(state)
  })
})
