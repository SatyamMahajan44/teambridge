import { describe, expect, it } from 'vitest'
import { IDLE_AFTER_MS, MAX_BACKOFF_MS, REFRESH_MS, coalesce, refreshDue } from './refresh'

const base = { now: 1_000_000, lastRefreshAt: 1_000_000 - REFRESH_MS, lastActiveAt: 1_000_000, failures: 0 }

describe('background refresh', () => {
  it('waits for the interval', () => {
    expect(refreshDue(base)).toBe(true)
    expect(refreshDue({ ...base, lastRefreshAt: base.now - REFRESH_MS + 1 })).toBe(false)
  })

  it('stops while nobody is using the page', () => {
    expect(refreshDue({ ...base, lastActiveAt: base.now - IDLE_AFTER_MS })).toBe(false)
  })

  it('backs off after failures, up to a limit', () => {
    expect(refreshDue({ ...base, failures: 1 })).toBe(false)
    expect(refreshDue({ ...base, failures: 1, lastRefreshAt: base.now - 2 * REFRESH_MS })).toBe(true)
    expect(refreshDue({ ...base, failures: 30, lastRefreshAt: base.now - MAX_BACKOFF_MS })).toBe(true)
  })

  it('never runs two reloads at once, and runs one more if asked during a reload', async () => {
    let running = 0
    let most = 0
    let runs = 0
    const release: (() => void)[] = []
    const load = coalesce(async () => {
      runs += 1
      most = Math.max(most, ++running)
      await new Promise<void>((done) => release.push(done))
      running -= 1
    })
    const all = [load(), load(), load()]
    expect(load.busy()).toBe(true)
    release[0]()
    await new Promise((r) => setTimeout(r, 0))
    release[1]()
    await Promise.all(all)
    expect({ runs, most, busy: load.busy() }).toEqual({ runs: 2, most: 1, busy: false })
  })
})
