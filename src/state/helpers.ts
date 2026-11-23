import { prefsFor } from './selectors'
import type { AppNotification, Connection, ConnectionStatus, Conversation, DemoState, Message, NotificationKind } from '../types'
import { conversationId } from './selectors'

export const DAY_MS = 86_400_000
export const REQUEST_LIFETIME_DAYS = 14
export const REMINDER_COOLDOWN_DAYS = 3

const PREF_KEY: Readonly<Record<NotificationKind, keyof import('../types').IndividualPrefs['notifications']>> = {
  request: 'requests',
  connection: 'requests',
  message: 'messages',
  meeting: 'meetings',
  'event-change': 'events',
  'event-cancelled': 'events',
  'event-review': 'events',
  help: 'helpBoard',
  review: 'reviews',
  circle: 'circles',
  'topic-workshop': 'events',
}

export interface NotifyInput {
  readonly teamId: string
  readonly kind: NotificationKind
  readonly title: string
  readonly body: string
  readonly href: string
  readonly at: string
}

/** Adds an in-app notification unless the recipient switched that category off. */
export function withNotification(state: DemoState, n: NotifyInput): DemoState {
  if (prefsFor(state, n.teamId).notifications[PREF_KEY[n.kind]] === false) return state
  const item: AppNotification = { id: `nt-${state.notifications.length + 1}`, teamId: n.teamId, kind: n.kind, title: n.title, body: n.body, href: n.href, createdAt: n.at }
  return { ...state, notifications: [...state.notifications, item] }
}

export const teamName = (s: DemoState, id: string): string => s.teams.find((t) => t.id === id)?.name ?? 'A team'

export function updateConnection(state: DemoState, id: string, update: (c: Connection) => Connection): DemoState {
  return { ...state, connections: state.connections.map((c) => (c.id === id ? update(c) : c)) }
}

export function setStatus(c: Connection, status: ConnectionStatus, at: string, byTeamId?: string, note?: string): Connection {
  return { ...c, status, history: [...c.history, { id: `h-${c.history.length + 1}`, at, status, byTeamId, note }] }
}

export function updateConversation(state: DemoState, id: string, update: (c: Conversation) => Conversation): DemoState {
  return { ...state, conversations: state.conversations.map((c) => (c.id === id ? update(c) : c)) }
}

export function systemMessage(state: DemoState, convId: string, body: string, at: string): DemoState {
  const message: Message = { id: `sys-${convId}-${at}-${state.messages.length + 1}`, conversationId: convId, senderTeamId: 'system', body, createdAt: at, kind: 'system' }
  return { ...state, messages: [...state.messages, message] }
}

/** Opens (or reopens) the single conversation between two teams. Never overrides an active one. */
export function ensureConversation(state: DemoState, a: string, b: string, status: Conversation['status'], requestedBy: string, at: string, connectionId?: string): DemoState {
  const id = conversationId(a, b)
  const existing = state.conversations.find((c) => c.id === id)
  if (!existing) {
    const created: Conversation = { id, teamIds: [a, b], status, requestedBy, connectionId, createdAt: at, lastReadAt: { [requestedBy]: at }, mutedBy: [] }
    return { ...state, conversations: [...state.conversations, created] }
  }
  if (existing.status === 'active' || existing.status === 'blocked') return connectionId && !existing.connectionId ? updateConversation(state, id, (c) => ({ ...c, connectionId })) : state
  return updateConversation(state, id, (c) => ({ ...c, status, requestedBy, connectionId: connectionId ?? c.connectionId }))
}

export function hasOpenConnection(state: DemoState, a: string, b: string): boolean {
  return state.connections.some((c) => ['pending', 'active', 'paused'].includes(c.status) && ((c.fromTeamId === a && c.toTeamId === b) || (c.fromTeamId === b && c.toTeamId === a)))
}

/** A conversation that began as a request returns to "declined" when its connection ends without being accepted. */
export function closeRequestConversation(state: DemoState, a: string, b: string): DemoState {
  const id = conversationId(a, b)
  const convo = state.conversations.find((c) => c.id === id)
  if (!convo || convo.status !== 'request' || hasOpenConnection(state, a, b)) return state
  return updateConversation(state, id, (c) => ({ ...c, status: 'declined' }))
}
