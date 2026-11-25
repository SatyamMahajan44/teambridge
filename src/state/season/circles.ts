import { isTime } from '../../lib/availability'
import { isValidTimeZone } from '../../lib/time'
import type { AppState } from '../../types'
import type { Action } from '../actions'
import { teamName, withNotification } from '../helpers'
import { isBlockedBetween } from '../selectors'
import { canSeeReview, circleHref, circleSize } from './selectors'
import type { BuildCircle } from './types'

function updateCircle(state: AppState, circle: BuildCircle, at: string): AppState {
  return { ...state, season: { ...state.season, circles: state.season.circles.map((c) => c.id === circle.id ? { ...circle, at } : c) } }
}

function notifyCircle(state: AppState, circle: BuildCircle, teams: string[], title: string, body: string, at: string) {
  return teams.filter((id) => id !== state.activeTeamId).reduce((next, teamId) =>
    withNotification(next, { teamId, kind: 'circle', title, body, href: circleHref(circle.id), at }), state)
}

export function circleReducer(state: AppState, action: Action): AppState | undefined {
  if (!action.type.startsWith('circle')) return undefined
  if (state.organizerActive && action.type !== 'circleArchive') return state
  const account = state.activeTeamId
  if (action.type === 'circleCreate') {
    const c = action.circle
    if (c.facilitator !== account || !c.name.trim() || !c.purpose.trim() || !c.languages.length || !Number.isInteger(c.capacity) || c.capacity < 2 || c.capacity > 12 || !isTime(c.rhythm.time) || !isValidTimeZone(c.rhythm.zone) || state.season.circles.some((x) => x.id === c.id)) return state
    return { ...state, season: { ...state.season, circles: [{ ...c, memberCount: 1, members: [account], publicMembers: [], requests: [], archived: false, posts: [], entries: [], slots: [] }, ...state.season.circles] } }
  }

  if (!('id' in action)) return undefined
  const c = state.season.circles.find((x) => x.id === action.id)
  if (!c || c.archived) return state
  const facilitator = c.facilitator === account
  const member = c.members.includes(account)
  const requestFor = (teamId: string) => c.requests.find((r) => r.teamId === teamId && r.status === 'pending')
  switch (action.type) {
    case 'circleEdit': {
      const next = action.settings
      if (!facilitator || !next.purpose.trim() || !next.topics.trim() || !next.commitment.trim() || !Number.isInteger(next.capacity) || next.capacity < Math.max(2, circleSize(c)) || next.capacity > 12 || !isTime(next.rhythm.time) || !isValidTimeZone(next.rhythm.zone)) return state
      return updateCircle(state, { ...c, ...next }, action.at)
    }
    case 'circleApply': {
      if (member || c.joining !== 'open' || circleSize(c) >= c.capacity || requestFor(account) || isBlockedBetween(state, account, c.facilitator)) return state
      return notifyCircle(updateCircle(state, { ...c, requests: [...c.requests, { teamId: account, kind: 'application', status: 'pending', at: action.at }] }, action.at), c, [c.facilitator], `${teamName(state, account)} applied to join your circle`, c.name, action.at)
    }
    case 'circleInvite': {
      if (!facilitator || c.members.includes(action.teamId) || circleSize(c) >= c.capacity || requestFor(action.teamId) || !state.teams.some((t) => t.id === action.teamId) || isBlockedBetween(state, account, action.teamId)) return state
      return notifyCircle(updateCircle(state, { ...c, requests: [...c.requests, { teamId: action.teamId, kind: 'invitation', status: 'pending', at: action.at }] }, action.at), c, [action.teamId], 'You were invited to a Build Circle', c.name, action.at)
    }
    case 'circleDecide': {
      const request = requestFor(action.teamId)
      if (!request) return state
      const mayDecide = request.kind === 'application' ? facilitator : action.teamId === account
      const withdraw = request.kind === 'application' && action.teamId === account && !action.accept
      if (!mayDecide && !withdraw) return state
      if (action.accept && (circleSize(c) >= c.capacity || isBlockedBetween(state, c.facilitator, action.teamId))) return state
      const status = action.accept ? 'accepted' : withdraw ? 'withdrawn' : 'declined'
      const next = updateCircle(state, { ...c, requests: c.requests.map((r) => r === request ? { ...r, status } : r), members: action.accept ? [...c.members, action.teamId] : c.members, memberCount: circleSize(c) + (action.accept ? 1 : 0) }, action.at)
      if (action.accept) return notifyCircle(next, c, [c.facilitator, action.teamId], 'Build Circle membership confirmed', c.name, action.at)
      if (request.kind === 'application' && !withdraw) return notifyCircle(next, c, [action.teamId], 'Build Circle application declined', c.name, action.at)
      return next
    }
    case 'circleLeave': {
      if (!member || facilitator) return state
      const slots = c.slots.map((slot) => ({
        ...slot, facilitatorId: slot.facilitatorId === account && slot.startsAt > action.at ? c.facilitator : slot.facilitatorId,
        responses: Object.fromEntries(Object.entries(slot.responses).filter(([id]) => id !== account)),
      }))
      return updateCircle(state, { ...c, memberCount: circleSize(c) - 1, members: c.members.filter((id) => id !== account), publicMembers: c.publicMembers.filter((id) => id !== account), slots }, action.at)
    }
    case 'circleTransfer':
      return facilitator && c.members.includes(action.teamId)
        ? notifyCircle(updateCircle(state, { ...c, facilitator: action.teamId }, action.at), c, [action.teamId], 'You are the new circle facilitator', c.name, action.at) : state
    case 'circleArchive':
      return facilitator || state.organizerActive ? updateCircle(state, { ...c, archived: true, slots: c.slots.map((s) => s.startsAt > action.at && (s.status === 'confirmed' || s.status === 'proposed') ? { ...s, status: 'cancelled' } : s) }, action.at) : state
    case 'circlePublic':
      return member ? updateCircle(state, { ...c, publicMembers: c.publicMembers.includes(account) ? c.publicMembers.filter((id) => id !== account) : [...c.publicMembers, account] }, action.at) : state
    case 'circleAgenda':
      return facilitator && action.agenda.trim() ? updateCircle(state, { ...c, agenda: action.agenda }, action.at) : state
    case 'circlePost':
      return member && action.post.teamId === account && action.post.body.trim() && !c.posts.some((p) => p.id === action.post.id)
        ? updateCircle(state, { ...c, posts: [...c.posts, action.post] }, action.post.at) : state
    case 'circleEntry': {
      const e = action.entry
      if (!member || e.teamId !== account || !e.body.trim() || c.entries.some((x) => x.id === e.id)) return state
      if (e.ownerId && (!c.members.includes(e.ownerId) || e.kind !== 'action')) return state
      if (e.kind === 'review' && !state.season.reviews.some((r) => r.id === e.link && canSeeReview(r, account))) return state
      if (e.kind === 'help' && !state.helpRequests.some((r) => r.id === e.link)) return state
      return updateCircle(state, { ...c, entries: [...c.entries, e] }, e.at)
    }
    case 'circleActionDone':
      return member ? updateCircle(state, { ...c, entries: c.entries.map((e) => e.id === action.entryId && e.kind === 'action' && (facilitator || e.teamId === account || e.ownerId === account) ? { ...e, done: !e.done } : e) }, action.at) : state
    case 'circleSlot': {
      const slot = action.slot
      const replaces = c.slots.find((s) => s.id === slot.replaces)
      if (!member || !Number.isFinite(Date.parse(slot.startsAt)) || slot.startsAt <= slot.at || !Number.isInteger(slot.durationMinutes) || slot.durationMinutes < 15 || slot.durationMinutes > 180 || c.slots.some((s) => s.id === slot.id || (s.startsAt === slot.startsAt && (s.status === 'proposed' || s.status === 'confirmed')))) return state
      if (slot.replaces && (!facilitator || replaces?.status !== 'confirmed' || replaces.startsAt <= slot.at)) return state
      return updateCircle(state, { ...c, slots: [...c.slots, { ...slot, status: 'proposed', responses: {} }] }, slot.at)
    }
    case 'circleVote': {
      const slot = c.slots.find((s) => s.id === action.slot)
      if (!member || !slot || !['proposed', 'confirmed'].includes(slot.status) || slot.startsAt <= action.at) return state
      return updateCircle(state, { ...c, slots: c.slots.map((s) => s === slot ? { ...s, responses: { ...s.responses, [account]: action.response } } : s) }, action.at)
    }
    case 'circleMeeting': {
      if (!facilitator) return state
      const slot = c.slots.find((s) => s.id === action.slot)
      if (!slot || slot.startsAt <= action.at || !['proposed', 'confirmed'].includes(slot.status) || slot.status === action.status) return state
      const replacement = c.slots.find((s) => s.id === slot.replaces)
      if (action.status === 'confirmed' && slot.replaces && replacement?.status !== 'confirmed') return state
      const slots = c.slots.map((s) => {
        if (s === slot) return {
          ...s, status: action.status,
          facilitatorId: action.status === 'confirmed' && action.facilitatorId && c.members.includes(action.facilitatorId) ? action.facilitatorId : s.facilitatorId ?? c.facilitator,
        }
        if (action.status === 'confirmed' && (s === replacement || (s.status === 'proposed' && s.replaces === slot.replaces && s.startsAt > action.at))) return { ...s, status: 'superseded' as const }
        return s
      })
      const next = updateCircle(state, { ...c, slots }, action.at)
      return notifyCircle(next, c, c.members, action.status === 'confirmed' ? replacement ? 'Circle meeting rescheduled' : 'Circle meeting confirmed' : 'Circle meeting cancelled', c.name, action.at)
    }
    default:
      return undefined
  }
}
