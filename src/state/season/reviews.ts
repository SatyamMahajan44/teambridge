import type { DemoState } from '../../types'
import type { Action } from '../actions'
import { teamName, withNotification } from '../helpers'
import { isBlockedBetween } from '../selectors'
import { canSeeReview, isReviewableHelp, publicSource, reviewAcceptsFeedback, reviewHref, REVIEW_TRANSITIONS, canSeeSource } from './selectors'
import type { DesignReview } from './types'

function updateReview(state: DemoState, review: DesignReview): DemoState {
  return { ...state, season: { ...state.season, reviews: state.season.reviews.map((r) => r.id === review.id ? review : r) } }
}

function reviewAudience(review: DesignReview): string[] {
  return [...review.followers, ...review.invited.map((i) => i.teamId), ...review.feedback.filter((p) => p.kind === 'feedback').map((p) => p.teamId)]
}

function notifyReview(state: DemoState, review: DesignReview, recipients: readonly string[], title: string, body: string, at: string) {
  return [...new Set(recipients)].reduce((next, teamId) => {
    if (teamId === state.activeTeamId || !canSeeReview(review, teamId) || isBlockedBetween(state, state.activeTeamId, teamId)) return next
    return withNotification(next, { teamId, kind: 'review', title, body, href: reviewHref(review.id), at })
  }, state)
}

export function reviewReducer(state: DemoState, action: Action): DemoState | undefined {
  if (!action.type.startsWith('review') && action.type !== 'followupSave') return undefined
  if (action.type === 'reviewEvent') return undefined
  if (state.organizerActive) return state
  const account = state.activeTeamId
  const canLinkHelp = (helpId: string, reviewId: string) => state.helpRequests.some((h) => h.id === helpId && h.teamId === account && isReviewableHelp(h))
    && !state.season.reviews.some((r) => r.id !== reviewId && r.helpId === helpId)
  if (action.type === 'reviewCreate') {
    const r = action.review
    if (r.teamId !== account || state.season.reviews.some((x) => x.id === r.id)) return state
    if (r.helpId && !canLinkHelp(r.helpId, r.id)) return state
    if (!r.title.trim() || (r.status !== 'draft' && (!r.question.trim() || !r.goal.trim() || !r.approach.trim()))) return state
    return { ...state, season: { ...state.season, reviews: [{ ...r, status: r.status === 'draft' ? 'draft' : 'open', invited: [], offers: [], feedback: [], results: [], saved: [], followers: [] }, ...state.season.reviews] } }
  }
  if (action.type === 'followupSave') {
    const f = action.followup
    const previous = state.season.followups.find((x) => x.id === f.id)
    if (f.teamId !== account || (previous && previous.teamId !== account) || !canSeeSource(state, f.source, account) || (f.published && !publicSource(state, f.source))) return state
    if (!f.adapted.trim() || !f.why.trim() || !f.tested.trim() || !f.results.trim() || !f.limits.trim()) return state
    const followups = previous ? state.season.followups.map((x) => x.id === f.id ? f : x) : [f, ...state.season.followups]
    return { ...state, season: { ...state.season, followups } }
  }

  if (!('id' in action)) return undefined
  const r = state.season.reviews.find((x) => x.id === action.id)
  if (!r || !canSeeReview(r, account)) return state
  const owner = r.teamId === account
  const open = reviewAcceptsFeedback(r)
  const canInteract = !isBlockedBetween(state, account, r.teamId)
  switch (action.type) {
    case 'reviewEdit': {
      if (!owner || r.status === 'archived' || (r.visibility === 'private' && action.fields.visibility === 'public' && (r.invited.length || r.feedback.length || r.results.length))) return state
      const changed = { ...r, ...action.fields }
      if (!changed.title.trim() || (r.status !== 'draft' && (!changed.question.trim() || !changed.goal.trim() || !changed.approach.trim()))) return state
      return updateReview(state, changed)
    }
    case 'reviewLinkHelp':
      return owner && r.status !== 'archived' && (!action.helpId || canLinkHelp(action.helpId, r.id))
        ? updateReview(state, { ...r, helpId: action.helpId }) : state
    case 'reviewStatus': {
      if (!owner || !REVIEW_TRANSITIONS[r.status].includes(action.status)) return state
      if (action.status === 'open' && (!r.question.trim() || !r.goal.trim() || !r.approach.trim())) return state
      const next = updateReview(state, { ...r, status: action.status })
      if (action.status === 'completed' || action.status === 'archived') {
        const prefix = `review-session:${r.id}:`
        const meetings = next.meetings.map((m) => m.connectionId.startsWith(prefix) && m.status === 'proposed'
          ? { ...m, status: 'cancelled' as const, respondedAt: action.at } : m)
        if (action.status === 'archived') return { ...next, meetings }
        return notifyReview({ ...next, meetings }, r, reviewAudience(r), 'Design review completed', r.title, action.at)
      }
      return next
    }
    case 'reviewInvite': {
      if (!owner || !open || action.teamId === account || !state.teams.some((t) => t.id === action.teamId) || isBlockedBetween(state, account, action.teamId)) return state
      if (r.invited.some((i) => i.teamId === action.teamId && (i.mode === action.mode || i.mode === 'live'))) return state
      const review = { ...r, invited: [...r.invited.filter((i) => i.teamId !== action.teamId), { teamId: action.teamId, mode: action.mode, at: action.at }] }
      return notifyReview(updateReview(state, review), review, [action.teamId], `${teamName(state, account)} requested your design review`, `${r.title} · ${action.mode === 'live' ? 'Live session requested' : 'Asynchronous feedback requested'}`, action.at)
    }
    case 'reviewOffer': {
      if (owner || !open || !canInteract || r.offers.includes(account)) return state
      return notifyReview(updateReview(state, { ...r, offers: [...r.offers, account] }), r, [r.teamId], `${teamName(state, account)} offered to review`, r.title, action.at)
    }
    case 'reviewPost': {
      const post = action.post
      if (!open || !canInteract || post.teamId !== account || r.feedback.some((p) => p.id === post.id)) return state
      if (!post.body.trim() && !Object.values(post.structure ?? {}).some((v) => v.trim())) return state
      const parent = r.feedback.find((p) => p.id === post.replyTo)
      if (post.replyTo && (!parent || isBlockedBetween(state, account, parent.teamId))) return state
      if (post.kind === 'feedback' && owner) return state
      const status = r.status === 'open' && !owner && post.kind === 'feedback' ? 'reviewing' : r.status
      const recipients = owner ? parent ? [parent.teamId] : post.kind === 'question' ? [...r.invited.map((i) => i.teamId), ...r.offers, ...r.feedback.filter((p) => p.kind === 'feedback').map((p) => p.teamId)] : [] : [r.teamId]
      const title = post.kind === 'question' ? 'A clarifying question was added' : post.kind === 'feedback' ? 'Design review feedback received' : 'A team replied to your design review'
      return notifyReview(updateReview(state, { ...r, status, feedback: [...r.feedback, post] }), r, recipients, title, r.title, post.at)
    }
    case 'reviewHelpful':
      return owner ? updateReview(state, { ...r, feedback: r.feedback.map((p) => p.id === action.postId && p.kind === 'feedback' && p.teamId !== account ? { ...p, helpful: !p.helpful } : p) }) : state
    case 'reviewResult': {
      const result = action.result
      if (!owner || !open || !result.change.trim() || !result.result.trim() || r.results.some((x) => x.id === result.id)) return state
      return notifyReview(updateReview(state, { ...r, status: 'testing', results: [...r.results, result] }), r, reviewAudience(r), 'New design test results', r.title, result.at)
    }
    case 'reviewToggle': {
      const ids = r[action.key]
      return updateReview(state, { ...r, [action.key]: ids.includes(account) ? ids.filter((id) => id !== account) : [...ids, account] })
    }
    default:
      return undefined
  }
}
