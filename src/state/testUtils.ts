import { windowsFor } from '../lib/availability'
import { createSeedState } from '../test/fixtures/seed'
import { UFORCE } from '../test/fixtures/teams'
import type { Connection, AppState, Meeting, Message, Team, TeamMember } from '../types'
import type { Action } from './actions'
import { isAuthorized } from './authz'
import { reducer } from './reducer'
import { conversationId } from './selectors'

export const NOW = new Date('2026-11-09T09:00:00Z')
export const seed = (): AppState => createSeedState(NOW)
export const minutes = (n: number): string => new Date(NOW.getTime() + n * 60_000).toISOString()
export const hours = (n: number): string => minutes(n * 60)
export const days = (n: number): string => hours(n * 24)

/** Applies actions exactly as the app does: only the active account (or the moderation view) may act. Use for access-control tests. */
export const runStrict = (state: AppState, ...actions: Action[]): AppState => actions.reduce(reducer, state)

/**
 * Applies each action as its rightful author, as if that team (or the organizer) had switched in, then
 * restores the active account. Domain tests use this to script several teams without switching
 * accounts between every step. Authorization itself is covered in authz.test.ts with `runStrict`.
 */
function asAuthor(state: AppState, action: Action): AppState {
  if (isAuthorized(state, action)) return reducer(state, action)
  const candidates: AppState[] = [{ ...state, organizerActive: true }, ...state.teams.map((t) => ({ ...state, activeTeamId: t.id, organizerActive: false }))]
  const actingAs = candidates.find((s) => isAuthorized(s, action))
  if (!actingAs) return state
  const next = reducer(actingAs, action)
  return next === actingAs ? state : { ...next, activeTeamId: state.activeTeamId, organizerActive: state.organizerActive }
}

export const run = (state: AppState, ...actions: Action[]): AppState => actions.reduce(asAuthor, state)

export const ROOKIE_ID = 'desert-sparks'

export const rookieTeam = (over: Partial<Team> = {}): Team => ({
  ...UFORCE,
  id: ROOKIE_ID,
  name: 'Desert Sparks',
  number: undefined,
  kind: 'user',
  seasonsActive: 0,
  experience: 'rookie',
  country: 'AE',
  city: 'Abu Dhabi',
  timeZone: 'Asia/Dubai',
  languages: ['English', 'Arabic'],
  about: 'New FTC team in Abu Dhabi.',
  offers: [],
  needs: ['java', 'autonomous', 'basics'],
  programming: 'onbot-java',
  hardware: ['REV'],
  tools: [],
  schedule: { windows: windowsFor(['sat'], '15:00', '18:00'), exceptions: [] },
  capacity: 0,
  supportTypes: ['one-time', 'recurring'],
  contactEmail: 'rookie@example.org',
  coachConfirmed: true,
  placeholderProfile: false,
  availabilityConfirmedAt: minutes(0),
  lastActiveAt: minutes(0),
  ...over,
})

export const ownerOf = (teamId: string): TeamMember => ({ id: `mem-${teamId}-owner`, teamId, displayName: 'Team owner (you)', role: 'owner', status: 'active', addedAt: minutes(0) })

export const withRookie = (state: AppState = seed()): AppState => run(state, { type: 'registerTeam', team: rookieTeam(), owner: ownerOf(ROOKIE_ID) })

export const connection = (over: Partial<Connection> & Pick<Connection, 'id' | 'fromTeamId' | 'toTeamId'>): Connection => ({
  topic: 'java',
  goal: 'Learn how to structure our first autonomous OpMode',
  supportType: 'one-time',
  preferredTimes: 'Saturday afternoons',
  intro: 'Hello from a rookie team that would love some help.',
  createdAt: minutes(1),
  status: 'pending',
  notes: [],
  checkIns: [],
  tasks: [],
  reminders: [],
  history: [],
  ...over,
})

export const meeting = (over: Partial<Meeting> & Pick<Meeting, 'id' | 'connectionId' | 'proposedByTeamId'>): Meeting => ({
  startsAt: days(5),
  durationMinutes: 60,
  status: 'proposed',
  createdAt: minutes(2),
  ...over,
})

export const message = (over: Partial<Message> & Pick<Message, 'id' | 'conversationId' | 'senderTeamId' | 'body'>): Message => ({ createdAt: minutes(10), kind: 'text', ...over })

export { conversationId }
