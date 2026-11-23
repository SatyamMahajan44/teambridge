import { useCallback, useEffect, useState } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

/** Same key as the inline bootstrap script in index.html. Keep them in sync. */
export const THEME_STORAGE_KEY = 'tb-theme'

const PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark']
const DARK_QUERY = '(prefers-color-scheme: dark)'

export const isThemePreference = (v: unknown): v is ThemePreference => PREFERENCES.includes(v as ThemePreference)

/** Cycle order for the header toggle. */
export const nextPreference = (p: ThemePreference): ThemePreference => PREFERENCES[(PREFERENCES.indexOf(p) + 1) % PREFERENCES.length]

export const resolveTheme = (p: ThemePreference, systemDark: boolean): ResolvedTheme => (p === 'system' ? (systemDark ? 'dark' : 'light') : p)

function readPreference(): ThemePreference {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isThemePreference(saved) ? saved : 'system'
  } catch {
    return 'system'
  }
}

function writePreference(p: ThemePreference): void {
  try {
    if (p === 'system') window.localStorage.removeItem(THEME_STORAGE_KEY)
    else window.localStorage.setItem(THEME_STORAGE_KEY, p)
  } catch {
    // Storage can be blocked (private mode); the choice then lasts for this page view only.
  }
}

const systemPrefersDark = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches

function apply(theme: ResolvedTheme): void {
  document.documentElement.dataset.theme = theme
}

/** Theme preference with live OS tracking while set to "system". */
export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(readPreference)
  const [systemDark, setSystemDark] = useState(systemPrefersDark)
  const resolved = resolveTheme(preference, systemDark)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(DARK_QUERY)
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => apply(resolved), [resolved])

  const choose = useCallback((p: ThemePreference) => {
    writePreference(p)
    setPreference(p)
  }, [])

  return { preference, resolved, choose } as const
}
