import { describe, expect, it } from 'vitest'
import indexHtml from '../../index.html?raw'
import vercel from '../../vercel.json'

/** Guards the hosting configuration so a later edit cannot silently weaken or break it. */
const headersFor = (source: string): Record<string, string> =>
  Object.fromEntries((vercel.headers.find((h) => h.source === source)?.headers ?? []).map((h) => [h.key, h.value]))

async function sha256Base64(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
}

describe('deployment configuration', () => {
  const page = headersFor('/(.*)')
  const csp = page['Content-Security-Policy'] ?? ''

  it('allows exactly the inline theme script in index.html, by hash', async () => {
    const inline = [...indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    expect(inline).toHaveLength(1)
    expect(csp).toContain(`'sha256-${await sha256Base64(inline[0])}'`)
  })

  it('blocks framing, plugins, eval and third-party scripts, and only talks to Supabase', () => {
    expect(csp).toMatch(/frame-ancestors 'none'/)
    expect(csp).toMatch(/object-src 'none'/)
    expect(csp).not.toMatch(/unsafe-eval/)
    expect(csp).toMatch(/script-src 'self' 'sha256-[^']+'(;|$)/)
    expect(csp).toMatch(/connect-src 'self' https:\/\/\*\.supabase\.co wss:\/\/\*\.supabase\.co/)
    expect(indexHtml).not.toMatch(/fonts\.googleapis|fonts\.gstatic/)
  })

  it('sends the standard security headers and serves the app for deep links', () => {
    expect(page['X-Content-Type-Options']).toBe('nosniff')
    expect(page['X-Frame-Options']).toBe('DENY')
    expect(page['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    expect(page['Strict-Transport-Security']).toMatch(/max-age=\d{8,}/)
    expect(vercel.rewrites).toContainEqual({ source: '/((?!assets/).*)', destination: '/index.html' })
  })
})
