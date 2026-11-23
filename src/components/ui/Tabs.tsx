import { useRef } from 'react'
import type { ReactNode } from 'react'

export interface TabItem<T extends string> {
  readonly id: T
  readonly label: string
  /** Number shown in a small badge. Hidden when zero unless `alwaysShowCount` is set. */
  readonly count?: number
  /** Highlights the badge, e.g. for things waiting on you. */
  readonly attention?: boolean
}

interface Props<T extends string> {
  readonly label: string
  readonly tabs: readonly TabItem<T>[]
  readonly value: T
  readonly onChange: (id: T) => void
  readonly idPrefix?: string
}

/** Accessible tab list with arrow-key navigation. Panels use `tabPanelProps`. */
export function Tabs<T extends string>({ label, tabs, value, onChange, idPrefix = 'tab' }: Props<T>) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const move = (e: React.KeyboardEvent, index: number) => {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      const target = tabs[e.key === 'Home' ? 0 : tabs.length - 1]
      onChange(target.id)
      refs.current[target.id]?.focus()
      return
    }
    if (!delta) return
    e.preventDefault()
    const target = tabs[(index + delta + tabs.length) % tabs.length]
    onChange(target.id)
    refs.current[target.id]?.focus()
  }
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div role="tablist" aria-label={label} className="flex w-max gap-1 rounded-xl border border-line bg-card p-1">
        {tabs.map((t, i) => {
          const selected = t.id === value
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[t.id] = el
              }}
              type="button"
              role="tab"
              id={`${idPrefix}-${t.id}`}
              aria-selected={selected}
              aria-controls={`${idPrefix}-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(t.id)}
              onKeyDown={(e) => move(e, i)}
              className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${selected ? 'bg-inverse text-on-inverse' : 'text-ink-soft hover:bg-sand'}`}
            >
              {t.label}
              {t.count !== undefined && t.count > 0 && (
                <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-semibold ${t.attention ? 'bg-accent text-on-accent' : selected ? 'bg-on-inverse/20 text-on-inverse' : 'bg-sand text-ink-soft'}`}>{t.count}</span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export const tabPanelProps = (idPrefix: string, id: string) => ({ role: 'tabpanel' as const, id: `${idPrefix}-panel-${id}`, 'aria-labelledby': `${idPrefix}-${id}`, tabIndex: 0 })

export function Panel({ idPrefix, id, children }: { readonly idPrefix: string; readonly id: string; readonly children: ReactNode }) {
  return <div {...tabPanelProps(idPrefix, id)} className="mt-6 focus:outline-none">{children}</div>
}
