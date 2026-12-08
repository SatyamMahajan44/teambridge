import { createClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { friendlyError } from './sync'
import { timedFetch } from './timedFetch'

/** A server that never answers, but honours the abort signal as a browser's fetch does. */
const silent = ((_input: RequestInfo | URL, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    const signal = init!.signal!
    if (signal.aborted) return reject(signal.reason)
    signal.addEventListener('abort', () => reject(signal.reason))
  })) as typeof fetch

describe('requests to a server that does not answer', () => {
  it('give up after the time limit', async () => {
    await expect(timedFetch(10, silent)('https://example.test')).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('are not retried by the database client, which would multiply the wait', async () => {
    const send = vi.fn(silent)
    const db = createClient('https://example.test', 'anon-key', { global: { fetch: timedFetch(10, send) } })
    const { error } = await db.from('teams').select('*')
    expect(send).toHaveBeenCalledTimes(1)
    expect(friendlyError(error!.message)).toMatch(/could not reach the server/i)
  })

  it('still stop when the caller cancels first', async () => {
    const controller = new AbortController()
    const waiting = timedFetch(60_000, silent)('https://example.test', { signal: controller.signal })
    controller.abort()
    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('are explained as a connection problem', () => {
    expect(friendlyError('AbortError: The server took too long to answer')).toMatch(/could not reach the server/i)
  })
})
