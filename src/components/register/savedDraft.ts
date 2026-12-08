import { emptyDraft } from './draft'
import type { ProfileDraft } from './draft'

/**
 * The registration wizard's work in progress, kept on this device only so a closed tab, a lost
 * connection or a sign-in round trip does not throw away five steps of typing.
 */
export interface SavedDraft {
  readonly draft: ProfileDraft
  readonly step: number
}

const KEY = 'teambridge-register-draft'
const VERSION = 1

export function loadDraft(stepCount: number): SavedDraft | null {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { v?: number; draft?: Partial<ProfileDraft>; step?: number }
    if (parsed.v !== VERSION || !parsed.draft) return null
    const step = Number.isInteger(parsed.step) ? Math.min(Math.max(parsed.step ?? 0, 0), stepCount - 1) : 0
    // Unknown or missing fields fall back to the empty draft, so an older save never breaks the form.
    return { draft: { ...emptyDraft(), ...parsed.draft }, step }
  } catch {
    return null
  }
}

export function saveDraft(saved: SavedDraft): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ v: VERSION, ...saved }))
  } catch {
    // Storage full or blocked: the wizard still works, it just cannot keep a draft.
  }
}

export function clearDraft(): void {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // Nothing to clear.
  }
}

/** True when the draft holds anything the person typed or chose. */
export function hasContent(draft: ProfileDraft): boolean {
  return JSON.stringify(draft) !== JSON.stringify(emptyDraft())
}
