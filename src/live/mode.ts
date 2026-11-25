/** The Supabase project TeamBridge runs on, set at build time (see docs/DEPLOY.md). */
export interface LiveConfig {
  readonly url: string
  readonly anonKey: string
}

function readConfig(): LiveConfig | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey) return null
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url)) {
    throw new Error('VITE_SUPABASE_URL must be your project URL, for example https://abcd1234.supabase.co')
  }
  return { url, anonKey }
}

export const LIVE_CONFIG: LiveConfig | null = readConfig()
