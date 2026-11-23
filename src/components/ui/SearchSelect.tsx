import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'

export interface SelectOption {
  readonly id: string
  readonly label: string
  readonly hint?: string
  /** Extra text that should match a search, e.g. a zone's UTC offset. */
  readonly keywords?: string
}

interface Props {
  readonly label: string
  readonly options: readonly SelectOption[]
  readonly value: string
  readonly onChange: (id: string) => void
  readonly placeholder?: string
  readonly error?: string
  readonly hint?: ReactNode
  readonly emptyText?: string
  readonly 'data-autofocus'?: boolean
}

const MAX_SHOWN = 60

/** Accessible searchable select (ARIA combobox with a listbox). Used where lists are long and international. */
export function SearchSelect({ label, options, value, onChange, placeholder = 'Type to search…', error, hint, emptyText = 'No matches', ...rest }: Props) {
  const id = useId()
  const listId = `${id}-list`
  const rootRef = useRef<HTMLDivElement>(null)
  const selected = options.find((o) => o.id === value)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const matches = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const found = words.length === 0 ? options : options.filter((o) => words.every((w) => `${o.label} ${o.id} ${o.keywords ?? ''}`.toLowerCase().includes(w)))
    return found.slice(0, MAX_SHOWN)
  }, [options, query])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const choose = (opt: SelectOption) => {
    onChange(opt.id)
    setQuery('')
    setOpen(false)
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(i + 1, matches.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && open && matches[active]) {
      e.preventDefault()
      choose(matches[active])
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation()
      setOpen(false)
    }
  }

  const described = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div ref={rootRef} className="relative min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">{label}</label>
      <div className="relative">
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && matches[active] ? `${id}-opt-${active}` : undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={described}
          autoComplete="off"
          value={open ? query : selected?.label ?? ''}
          placeholder={selected ? selected.label : placeholder}
          onFocus={() => {
            setOpen(true)
            setActive(0)
          }}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
            setActive(0)
          }}
          onKeyDown={onKey}
          className={`block h-10 w-full rounded-lg border bg-card pr-9 pl-3 text-[15px] text-ink placeholder:text-ink/70 focus:border-ink focus:outline-none ${error ? 'border-danger' : 'border-line-strong hover:border-ink/40'}`}
          {...rest}
        />
        <Icon name="chevronDown" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
      </div>
      {open && (
        <ul id={listId} role="listbox" aria-label={label} className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-card p-1 shadow-lift">
          {matches.length === 0 && <li className="px-3 py-2 text-sm text-muted">{emptyText}</li>}
          {matches.map((o, i) => (
            <li
              key={o.id}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={o.id === value}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(o)
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${i === active ? 'bg-sand' : ''} ${o.id === value ? 'font-semibold' : ''}`}
            >
              <span>{o.label}</span>
              {o.hint && <span className="shrink-0 text-[12px] text-muted">{o.hint}</span>}
            </li>
          ))}
        </ul>
      )}
      {hint && !error && <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1.5 text-[13px] font-medium text-danger" role="alert">{error}</p>}
    </div>
  )
}
