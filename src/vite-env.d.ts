/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Supabase project URL. When set with the anon key, the site runs in live mode. */
  readonly VITE_SUPABASE_URL?: string
  /** Supabase anon (public) key. Safe in the browser: row-level security protects the data. */
  readonly VITE_SUPABASE_ANON_KEY?: string
  /** STAGING ONLY: `staging-test` enables student test accounts on a staging host. */
  readonly VITE_STUDENT_MODE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
