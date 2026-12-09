import { SITE } from '../config/site'
import type { AppState } from '../types'

/**
 * A copy of the signed-in person's data and their teams' records, for the right of access and data
 * portability (Privacy Policy, "Your rights"). Built from what the person can already see, so it never
 * contains anything row-level security would not show them.
 */
export function buildDataExport(state: AppState, email: string | undefined, now: Date = new Date()) {
  const mine = new Set(state.accountIds)
  const ours = (...teams: (string | undefined)[]) => teams.some((t) => t !== undefined && mine.has(t))
  const connectionIds = new Set(state.connections.filter((c) => ours(c.fromTeamId, c.toTeamId)).map((c) => c.id))
  const conversationIds = new Set(state.conversations.filter((c) => ours(...c.teamIds)).map((c) => c.id))
  const myHelp = new Set(state.helpRequests.filter((h) => mine.has(h.teamId)).map((h) => h.id))

  return {
    exportedAt: now.toISOString(),
    service: SITE.name,
    policyVersion: SITE.policyVersion,
    account: state.viewer ? { email, displayName: state.viewer.displayName, role: state.viewer.roleKind, teamRoles: state.viewer.roles } : null,
    teams: state.teams.filter((t) => mine.has(t.id)),
    members: state.members.filter((m) => mine.has(m.teamId)),
    connections: state.connections.filter((c) => connectionIds.has(c.id)),
    meetings: state.meetings.filter((m) => connectionIds.has(m.connectionId) || ours(m.proposedByTeamId)),
    conversations: state.conversations.filter((c) => conversationIds.has(c.id)),
    messages: state.messages.filter((m) => conversationIds.has(m.conversationId)),
    helpRequests: state.helpRequests.filter((h) => myHelp.has(h.id)),
    helpResponses: state.helpResponses.filter((r) => mine.has(r.teamId) || myHelp.has(r.requestId)),
    designReviews: state.season.reviews.filter((r) => mine.has(r.teamId) || r.feedback.some((p) => mine.has(p.teamId))),
    buildCircles: state.season.circles.filter((c) => c.members.some((t) => mine.has(t))),
    journeys: state.season.journeys.filter((j) => mine.has(j.teamId)),
    workshopTopics: state.season.topics.filter((t) => mine.has(t.teamId) || t.interest.some((i) => mine.has(i.teamId))),
    followups: state.season.followups.filter((f) => mine.has(f.teamId)),
    events: state.events.filter((e) => ours(e.hostTeamId, e.external?.submittedByTeamId)),
    eventRegistrations: state.registrations.filter((r) => mine.has(r.teamId)),
    reportsFiled: state.reports.filter((r) => mine.has(r.reporterTeamId)),
    blockedTeams: Object.fromEntries(Object.entries(state.blocked).filter(([team]) => mine.has(team))),
    preferences: Object.fromEntries(Object.entries(state.prefs).filter(([team]) => mine.has(team))),
    partsOffers: state.community.offers.filter((o) => mine.has(o.teamId)),
    partsNeeds: state.community.needs.filter((n) => mine.has(n.teamId)),
    partsRequests: state.community.requests.filter((r) => mine.has(r.teamId)),
    partsSituation: state.community.statements.filter((s) => mine.has(s.teamId)),
    acknowledgementLetters: state.community.letters.filter((l) => ours(l.requesterTeamId, l.recipientTeamId)),
  }
}

/** Saves the export as a JSON file in the browser. */
export function downloadDataExport(state: AppState, email: string | undefined): void {
  const data = JSON.stringify(buildDataExport(state, email), null, 2)
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `teambridge-data-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  URL.revokeObjectURL(url)
}
