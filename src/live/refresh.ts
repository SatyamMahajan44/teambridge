/** How often an open, in-use page asks the server for changes. */
export const REFRESH_MS = 60_000
/** With no input for this long, timed refreshing stops until the person comes back. */
export const IDLE_AFTER_MS = 5 * 60_000
export const MAX_BACKOFF_MS = 5 * 60_000
/** Returning to the tab refreshes at once, unless the view is newer than this. */
export const FRESH_MS = 10_000

export interface RefreshClock {
  readonly now: number
  readonly lastRefreshAt: number
  readonly lastActiveAt: number
  /** Reloads that have failed in a row. */
  readonly failures: number
}

export function refreshDue({ now, lastRefreshAt, lastActiveAt, failures }: RefreshClock): boolean {
  if (now - lastActiveAt >= IDLE_AFTER_MS) return false
  return now - lastRefreshAt >= Math.min(REFRESH_MS * 2 ** failures, MAX_BACKOFF_MS)
}

export interface Coalesced {
  (): Promise<void>
  readonly busy: () => boolean
}

/**
 * Runs one `task` at a time. Calls made while it runs share a single follow-up run, so a reload
 * asked for after a write still sees that write.
 */
export function coalesce(task: () => Promise<void>): Coalesced {
  let running: Promise<void> | null = null
  let again = false
  const loop = async () => {
    do {
      again = false
      await task()
    } while (again)
  }
  const run = () => {
    if (running) again = true
    else running = loop().finally(() => { running = null })
    return running
  }
  return Object.assign(run, { busy: () => running !== null })
}
