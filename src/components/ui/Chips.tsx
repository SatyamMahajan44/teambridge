import type { ReactNode } from 'react'
import type { Option } from '../../data/options'
import { Icon } from './Icon'

const chipClass = (selected: boolean, size: 'sm' | 'md') =>
  [
    'inline-flex items-center gap-1.5 rounded-full border transition-colors duration-150',
    size === 'sm' ? 'h-7 pointer-coarse:h-10 px-2.5 text-[13px]' : 'h-9 pointer-coarse:h-11 px-3.5 text-sm',
    selected
      ? 'border-inverse bg-inverse text-on-inverse'
      : 'border-line-strong bg-card text-ink-soft hover:border-ink/50 hover:text-ink',
  ].join(' ')

interface ChipGroupProps<T extends string> {
  readonly label: string
  readonly options: readonly Option<T>[]
  readonly value: readonly T[]
  readonly onChange: (next: T[]) => void
  readonly single?: boolean
  readonly size?: 'sm' | 'md'
  readonly error?: string
  readonly hint?: ReactNode
  readonly hideLabel?: boolean
  readonly showHints?: boolean
  readonly id?: string
}

export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  single = false,
  size = 'md',
  error,
  hint,
  hideLabel = false,
  showHints = false,
  id,
}: ChipGroupProps<T>) {
  const groupId = id ?? `chips-${label.replace(/\W+/g, '-').toLowerCase()}`
  const toggle = (opt: T) => {
    if (single) return onChange([opt])
    onChange(value.includes(opt) ? value.filter((v) => v !== opt) : [...value, opt])
  }
  return (
    <fieldset className="min-w-0" aria-describedby={error ? `${groupId}-error` : hint ? `${groupId}-hint` : undefined}>
      <legend className={hideLabel ? 'sr-only' : 'mb-1.5 text-sm font-medium text-ink'}>{label}</legend>
      {hint && !hideLabel && (
        <p id={`${groupId}-hint`} className="-mt-0.5 mb-2 text-[13px] text-muted">
          {hint}
        </p>
      )}
      <div className="flex flex-wrap gap-1.5" role={single ? 'radiogroup' : 'group'} aria-label={label}>
        {options.map((opt) => {
          const selected = value.includes(opt.id)
          return (
            <button
              key={opt.id}
              type="button"
              role={single ? 'radio' : undefined}
              aria-checked={single ? selected : undefined}
              aria-pressed={single ? undefined : selected}
              title={opt.hint}
              onClick={() => toggle(opt.id)}
              className={chipClass(selected, size)}
            >
              {selected && !single && <Icon name="check" className="size-3.5" />}
              {opt.label}
              {showHints && opt.hint && <span className={selected ? 'text-on-inverse/70' : 'text-muted'}>· {opt.hint}</span>}
            </button>
          )
        })}
      </div>
      {error && (
        <p id={`${groupId}-error`} className="mt-1.5 text-[13px] font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  )
}

export const toOptions = (values: readonly string[]): Option<string>[] => values.map((v) => ({ id: v, label: v }))

export function Tag({ children, tone = 'neutral' }: { readonly children: ReactNode; readonly tone?: 'neutral' | 'accent' | 'ok' | 'warn' | 'outline' }) {
  const tones = {
    neutral: 'bg-sand text-ink-soft',
    accent: 'bg-accent-soft text-accent-strong',
    ok: 'bg-ok-soft text-ok',
    warn: 'bg-warn-soft text-warn',
    outline: 'border border-line-strong text-ink-soft',
  } as const
  return <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[12.5px] font-medium ${tones[tone]}`}>{children}</span>
}
