import { nextPreference, useTheme } from '../../lib/theme'
import type { ThemePreference } from '../../lib/theme'
import { Icon } from '../ui/Icon'
import type { IconName } from '../ui/Icon'

const META: Readonly<Record<ThemePreference, { readonly icon: IconName; readonly label: string }>> = {
  system: { icon: 'monitor', label: 'System' },
  light: { icon: 'sun', label: 'Light' },
  dark: { icon: 'moon', label: 'Dark' },
}

/** One button that cycles System → Light → Dark. The label says the current and next mode. */
export function ThemeToggle() {
  const { preference, choose } = useTheme()
  const next = nextPreference(preference)
  const label = `Theme: ${META[preference].label}. Switch to ${META[next].label.toLowerCase()}.`
  return (
    <button
      type="button"
      onClick={() => choose(next)}
      aria-label={label}
      title={label}
      className="grid size-10 shrink-0 place-items-center rounded-lg border border-line-strong bg-card text-ink-soft transition-colors hover:border-ink/40 hover:text-ink"
    >
      <Icon name={META[preference].icon} className="size-[18px]" />
    </button>
  )
}
