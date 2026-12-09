import { useCallback, useState } from 'react'
import { useToast } from '../components/ui/Toast'
import type { Funding, LetterImages, LetterKind, LetterSourceKind, PartsCategory, PartsCondition, PartsHandover, VerifiedLetter } from '../state/community/types'
import { useLiveSession } from './LiveProvider'
import { supabase } from './supabase'
import { friendlyError } from './sync'

/**
 * Calls to the Parts Bank and letter functions in supabase/migrations/20261210000000_community.sql.
 * Each one is checked again on the server; the database's own messages are written for coaches.
 */
async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

const blank = (v: string | undefined): string | null => (v && v.trim() ? v.trim() : null)

export const communityApi = {
  saveStatement: (team: string, funding: Funding, details: string) => call<void>('parts_save_statement', { team, funding, details }),
  saveNeed: (team: string, n: { title: string; category: PartsCategory; quantity: number; purpose: string; neededBy: string }, needId?: string) =>
    call<string>('parts_save_need', { team, title: n.title, category: n.category, quantity: n.quantity, purpose: n.purpose, needed_by: blank(n.neededBy), need_id: needId ?? null }),
  closeNeed: (needId: string, met: boolean) => call<void>('parts_close_need', { need_id: needId, met }),
  saveOffer: (team: string, o: { name: string; category: PartsCategory; condition: PartsCondition; quantity: number; details: string; handover: PartsHandover }, forNeed?: string, offerId?: string) =>
    call<string>('parts_save_offer', { team, name: o.name, category: o.category, condition: o.condition, quantity: o.quantity, details: o.details, handover: o.handover, for_need: forNeed ?? null, offer_id: offerId ?? null }),
  withdrawOffer: (offerId: string) => call<void>('parts_withdraw_offer', { offer_id: offerId }),
  request: (offerId: string, team: string, quantity: number, purpose: string, needId?: string) =>
    call<string>('parts_request', { offer_id: offerId, team, quantity, purpose, need_id: needId ?? null }),
  withdrawRequest: (requestId: string) => call<void>('parts_withdraw_request', { request_id: requestId }),
  confirmReceived: (requestId: string, closeNeed = false) => call<void>('parts_confirm_received', { request_id: requestId, close_need: closeNeed }),
  decide: (requestId: string, decision: 'approve' | 'decline' | 'cancel', quantity?: number, note?: string) =>
    call<void>('parts_decide', { request_id: requestId, decision, quantity: quantity ?? null, note: blank(note) }),

  requestLetter: (l: { requester: string; recipient: string; kind: LetterKind; title: string; body: string; periodStart: string; periodEnd: string; sourceKind?: LetterSourceKind; sourceId?: string; note?: string; logo?: string }) =>
    call<string>('letter_request', {
      requester: l.requester, recipient: l.recipient, kind: l.kind, title: l.title, body: l.body, period_start: l.periodStart, period_end: l.periodEnd,
      source_kind: l.sourceKind ?? null, source_id: l.sourceId ?? null, request_note: blank(l.note), requester_logo: l.logo ?? null,
    }),
  editLetter: (id: string, l: { title: string; body: string; periodStart: string; periodEnd: string; logo?: string }) =>
    call<void>('letter_edit', { letter_id: id, title: l.title, body: l.body, period_start: l.periodStart, period_end: l.periodEnd, logo: l.logo ?? null }),
  withdrawLetter: (id: string) => call<void>('letter_withdraw', { letter_id: id }),
  declineLetter: (id: string, note: string) => call<void>('letter_decline', { letter_id: id, note }),
  /** `seenAt` is the letter's updatedAt as shown to the signer; the server refuses if it changed since. */
  signLetter: (id: string, s: { name: string; role: string; signature: string; seenAt: string; logo?: string }) =>
    call<string>('letter_sign', { letter_id: id, signer_name: s.name, signer_role: s.role, signature: s.signature, seen_at: s.seenAt, logo: s.logo ?? null }),
  letterImages: async (id: string): Promise<LetterImages> => {
    const raw = await call<Record<string, string | null> | null>('letter_images', { letter_id: id })
    return { requesterLogo: raw?.requesterLogo ?? undefined, recipientLogo: raw?.recipientLogo ?? undefined, signature: raw?.signature ?? undefined }
  },
  revokeLetter: (id: string, note: string) => call<void>('letter_revoke', { letter_id: id, note }),
  verifyLetter: (code: string) => call<VerifiedLetter | null>('verify_letter', { code }),
}

export type CallResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false }

/** Messages raised by the community functions are shown as they are; anything else gets the app's wording. */
export function communityError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (/violates|constraint|permission denied|row-level|syntax|function .* does not exist|fetch|network|timeout|abort/i.test(message)) return friendlyError(message)
  return message
}

/**
 * Runs one community call: shows progress, refreshes the page's data when it succeeds and explains any
 * refusal in a toast.
 */
export function useCommunityCall() {
  const live = useLiveSession()
  const notify = useToast()
  const [busy, setBusy] = useState(false)
  const run = useCallback(async <T,>(task: () => Promise<T>, success?: string, detail?: string): Promise<CallResult<T>> => {
    setBusy(true)
    try {
      const result = await task()
      await live?.reload()
      if (success) notify(success, detail)
      return { ok: true, value: result }
    } catch (error) {
      notify('Not saved', communityError(error))
      return { ok: false }
    } finally {
      setBusy(false)
    }
  }, [live, notify])
  return { run, busy }
}
