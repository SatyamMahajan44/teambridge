import type { Conversation, DemoState, Message } from '../../types'
import type { Action } from '../actions'
import { systemMessage, teamName, updateConversation, withNotification } from '../helpers'
import { isBlockedBetween } from '../selectors'

export const MAX_MESSAGE_LENGTH = 4000

const validBody = (m: Message) => m.body.trim().length > 0 && m.body.length <= MAX_MESSAGE_LENGTH

function pushMessage(state: DemoState, message: Message): DemoState {
  const convo = state.conversations.find((c) => c.id === message.conversationId)
  if (!convo) return state
  const recipient = convo.teamIds.find((t) => t !== message.senderTeamId)
  let next: DemoState = { ...state, messages: [...state.messages, { ...message, body: message.body.trim() }] }
  // The sender has obviously seen their own thread up to now.
  next = updateConversation(next, convo.id, (c) => ({ ...c, lastReadAt: { ...c.lastReadAt, [message.senderTeamId]: message.createdAt } }))
  if (recipient && !convo.mutedBy.includes(recipient)) {
    next = withNotification(next, { teamId: recipient, kind: 'message', title: `New message from ${teamName(state, message.senderTeamId)}`, body: message.body.slice(0, 120), href: `/messages/${convo.id}`, at: message.createdAt })
  }
  return next
}

const involves = (c: Conversation, teamId: string) => c.teamIds.includes(teamId)

export function messagingReducer(state: DemoState, action: Action): DemoState | undefined {
  switch (action.type) {
    case 'startConversation': {
      const { conversation: c, message } = action
      const [a, b] = c.teamIds
      if (a === b || isBlockedBetween(state, a, b) || !validBody(message) || message.senderTeamId !== c.requestedBy) return state
      const existing = state.conversations.find((x) => x.id === c.id)
      if (existing) return existing.status === 'active' ? pushMessage(state, message) : state
      const created: Conversation = { ...c, status: 'request', lastReadAt: { [c.requestedBy]: c.createdAt }, mutedBy: [] }
      return pushMessage({ ...state, conversations: [...state.conversations, created] }, message)
    }

    case 'respondConversation': {
      const convo = state.conversations.find((c) => c.id === action.id)
      if (!convo || convo.status !== 'request' || convo.requestedBy === action.byTeamId || !involves(convo, action.byTeamId)) return state
      let next = updateConversation(state, convo.id, (c) => ({ ...c, status: action.accept ? 'active' : 'declined' }))
      if (action.accept) next = systemMessage(next, convo.id, `${teamName(state, action.byTeamId)} accepted the conversation request.`, action.at)
      return withNotification(next, {
        teamId: convo.requestedBy,
        kind: 'message',
        title: action.accept ? `${teamName(state, action.byTeamId)} accepted your conversation request` : `${teamName(state, action.byTeamId)} declined your conversation request`,
        body: action.accept ? 'You can now exchange messages.' : 'No further messages can be sent.',
        href: `/messages/${convo.id}`,
        at: action.at,
      })
    }

    case 'sendMessage': {
      const m = action.message
      const convo = state.conversations.find((c) => c.id === m.conversationId)
      if (!convo || !involves(convo, m.senderTeamId) || convo.status !== 'active' || !validBody(m)) return state
      const [a, b] = convo.teamIds
      if (isBlockedBetween(state, a, b)) return state
      return pushMessage(state, { ...m, kind: 'text', simulated: undefined })
    }

    case 'simulateReply': {
      const m = action.message
      const convo = state.conversations.find((c) => c.id === m.conversationId)
      if (!convo || !involves(convo, m.senderTeamId) || convo.status !== 'active' || !validBody(m)) return state
      if (isBlockedBetween(state, convo.teamIds[0], convo.teamIds[1])) return state
      return pushMessage(state, { ...m, kind: 'text', simulated: true })
    }

    case 'markRead':
      return updateConversation(state, action.conversationId, (c) => (involves(c, action.teamId) ? { ...c, lastReadAt: { ...c.lastReadAt, [action.teamId]: action.at } } : c))

    case 'toggleMute':
      return updateConversation(state, action.conversationId, (c) =>
        !involves(c, action.teamId) ? c : { ...c, mutedBy: c.mutedBy.includes(action.teamId) ? c.mutedBy.filter((t) => t !== action.teamId) : [...c.mutedBy, action.teamId] },
      )

    default:
      return undefined
  }
}
