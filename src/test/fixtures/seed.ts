import { EMPTY_COMMUNITY } from '../../state/community/types'
import { createSeasonSeed, seasonEvents } from './season'
import { seedConnections, seedConversations, seedHelpRequests, seedHelpResponses, seedMeetings, seedMembers, seedNotifications, seedRegistrations, seedReports } from './activity'
import { CONFIRMED_DAYS_AGO, LAST_ACTIVE_DAYS_AGO, SEED_TEAMS, UFORCE_ID } from './teams'
import { STATE_VERSION } from '../../data/defaults'
import type { AppState, Team } from '../../types'


const DAY = 86_400_000

/** Gives every seed team relative "last active" and "availability confirmed" times so the demo never looks stale. */
function withActivity(team: Team, now: Date): Team {
  const active = LAST_ACTIVE_DAYS_AGO[team.id] ?? 3
  const confirmed = CONFIRMED_DAYS_AGO[team.id] ?? 14
  const stamp = (days: number) => new Date(now.getTime() - days * DAY).toISOString()
  return { ...team, lastActiveAt: stamp(active), availabilityConfirmedAt: stamp(confirmed), capacityUpdatedAt: stamp(confirmed) }
}

export function createSeedState(now: Date = new Date()): AppState {
  const { conversations, messages } = seedConversations(now)
  return {
    version: STATE_VERSION,
    season: createSeasonSeed(now),
    community: EMPTY_COMMUNITY,
    seededAt: now.toISOString(),
    // A test operator who belongs to every fixture team and moderates, so tests can act as any team.
    viewer: { userId: 'test-user', displayName: 'Test Coach', roleKind: 'coach', isModerator: true, roles: Object.fromEntries(SEED_TEAMS.map((t) => [t.id, 'owner'])) },
    activeTeamId: UFORCE_ID,
    accountIds: SEED_TEAMS.map((t) => t.id),
    organizerActive: false,
    teams: SEED_TEAMS.map((t) => withActivity(t, now)),
    members: seedMembers(now),
    connections: seedConnections(now),
    meetings: seedMeetings(now),
    conversations,
    messages,
    helpRequests: seedHelpRequests(now),
    helpResponses: seedHelpResponses(now),
    events: seasonEvents(now),
    registrations: seedRegistrations(now),
    savedTeams: { [UFORCE_ID]: ['deccan-drivetrain'] },
    savedRequests: { [UFORCE_ID]: ['hr-vision-bright'] },
    savedEvents: {},
    blocked: {},
    reports: seedReports(now),
    notifications: seedNotifications(now),
    prefs: {},
  }
}
