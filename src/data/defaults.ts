import type { IndividualPrefs, Team } from '../types'

/** Individual preferences for an account that has not changed anything yet. */
export function defaultPrefs(team: Pick<Team, 'timeZone' | 'contactEmail'>): IndividualPrefs {
  return {
    notifications: { requests: true, messages: true, meetings: true, events: true, helpBoard: true },
    digest: {
      enabled: true,
      frequency: 'weekly',
      deliveryTime: '09:00',
      timeZone: team.timeZone,
      recipientEmail: team.contactEmail ?? '',
      categories: ['requests', 'messages', 'mentorship', 'workshops', 'changes', 'saved', 'opportunities', 'next-actions'],
    },
    display: { timeFormat: '24h', compactLists: false },
  }
}

/** Shape version of AppState. */
export const STATE_VERSION = 3
