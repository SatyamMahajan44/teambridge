import type { DemoState } from '../types'
import { STATE_VERSION, createSeedState } from './seed'

export const STORAGE_KEY = 'teambridge-demo-state'

interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

function getStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

const COLLECTIONS = ['teams', 'members', 'connections', 'meetings', 'conversations', 'messages', 'helpRequests', 'helpResponses', 'events', 'registrations', 'reports', 'notifications', 'digestLog'] as const
const MAPS = ['savedTeams', 'savedRequests', 'savedEvents', 'blocked', 'prefs'] as const

/** Structural check on saved data. Anything that does not match is discarded in favour of fresh demo data. */
export function isDemoState(value: unknown): value is DemoState {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  if (v.version !== STATE_VERSION || typeof v.activeTeamId !== 'string' || typeof v.organizerActive !== 'boolean') return false
  const season = v.season as Record<string, unknown> | undefined
  if (!season || !['reviews', 'circles', 'journeys', 'topics', 'followups'].every((k) => Array.isArray(season[k]))) return false
  if (!COLLECTIONS.every((k) => Array.isArray(v[k]))) return false
  if (!MAPS.every((k) => v[k] !== null && typeof v[k] === 'object' && !Array.isArray(v[k]))) return false
  const teams = v.teams as { id?: unknown; schedule?: unknown }[]
  if (!teams.every((t) => typeof t?.id === 'string' && typeof t.schedule === 'object' && t.schedule !== null)) return false
  return teams.some((t) => t.id === v.activeTeamId) && Array.isArray(v.accountIds)
}

export function loadState(storage: StorageLike | null = getStorage(), now: Date = new Date()): DemoState {
  if (!storage) return createSeedState(now)
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return createSeedState(now)
    const parsed: unknown = JSON.parse(raw)
    if (isDemoState(parsed)) return parsed
    const seed = createSeedState(now)
    if (parsed && typeof parsed === 'object' && 'version' in parsed && parsed.version === 2) {
      const previous = { ...parsed, version: STATE_VERSION, season: seed.season }
      if (isDemoState(previous)) {
        return { ...previous, events: [...previous.events, ...seed.events.filter((e) => e.topicRequestId && !previous.events.some((x) => x.id === e.id))] }
      }
    }
    return seed
  } catch {
    return createSeedState(now)
  }
}

/** Returns false when persistence is unavailable (private mode, blocked storage, quota). */
export function saveState(state: DemoState, storage: StorageLike | null = getStorage()): boolean {
  if (!storage) return false
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function clearState(storage: StorageLike | null = getStorage()): void {
  try {
    storage?.removeItem(STORAGE_KEY)
  } catch {
    // Storage unavailable: nothing to clear.
  }
}
