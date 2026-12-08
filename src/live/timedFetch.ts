export const REQUEST_TIMEOUT_MS = 15_000

/**
 * fetch with a time limit. Without one, a stalled server leaves the page on its loading screen for
 * good. The error must be named AbortError: the database client retries anything else three more
 * times, including a TimeoutError raised from a signal it did not create.
 */
export function timedFetch(ms: number = REQUEST_TIMEOUT_MS, send: typeof fetch = (...args) => fetch(...args)): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController()
    const outer = init?.signal
    const cancel = () => controller.abort(outer?.reason)
    if (outer?.aborted) cancel()
    else outer?.addEventListener('abort', cancel, { once: true })
    const timer = setTimeout(() => controller.abort(new DOMException('The server took too long to answer', 'AbortError')), ms)
    try {
      return await send(input, { ...init, signal: controller.signal })
    } finally {
      clearTimeout(timer)
      outer?.removeEventListener('abort', cancel)
    }
  }
}
