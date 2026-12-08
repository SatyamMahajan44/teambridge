/**
 * Student test mode: STAGING ONLY.
 *
 * The real TeamBridge is adults-only (see docs/DEPLOY.md). For synthetic user testing on a staging
 * copy, student accounts can be switched on with VITE_STUDENT_MODE=staging-test plus the staging
 * database patch in supabase/staging/student_mode.sql. The flag is ignored unless the site is served
 * from a staging host or a local build, so a misconfigured production deploy stays adults-only.
 */
export const STUDENT_MODE_FLAG = 'staging-test'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])
const STAGING_HOST = /(^|[.-])staging([.-]|$)/

export function studentModeEnabled(flag: string | undefined, hostname: string): boolean {
  if (flag?.trim() !== STUDENT_MODE_FLAG) return false
  const host = hostname.trim().toLowerCase()
  return LOCAL_HOSTS.has(host) || STAGING_HOST.test(host)
}

export const STUDENT_MODE: boolean =
  typeof window !== 'undefined' && studentModeEnabled(import.meta.env.VITE_STUDENT_MODE, window.location.hostname)
