import { useId } from 'react'
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

const CONTROL =
  'block w-full rounded-lg border bg-card px-3 text-[15px] text-ink placeholder:text-muted pointer-coarse:min-h-11 transition-colors focus:border-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-accent'

const controlClass = (error?: string) => `${CONTROL} ${error ? 'border-danger' : 'border-line-strong hover:border-ink/40'}`

interface WrapperProps {
  readonly label: string
  readonly hint?: ReactNode
  readonly error?: string
  readonly optional?: boolean
  readonly children: (props: { id: string; describedBy?: string; invalid: boolean }) => ReactNode
}

function FieldWrapper({ label, hint, error, optional, children }: WrapperProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 flex items-baseline gap-2 text-sm font-medium text-ink">
        {label}
        {optional && <span className="text-[12px] font-normal text-muted">Optional</span>}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint && !error && (
        <p id={hintId} className="mt-1.5 text-[13px] text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 text-[13px] font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

type Shared = { readonly label: string; readonly hint?: ReactNode; readonly error?: string; readonly optional?: boolean }

export function TextField({ label, hint, error, optional, className = '', ...rest }: Shared & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <FieldWrapper label={label} hint={hint} error={error} optional={optional}>
      {({ id, describedBy, invalid }) => (
        <input id={id} aria-describedby={describedBy} aria-invalid={invalid} className={`${controlClass(error)} h-10 ${className}`} {...rest} />
      )}
    </FieldWrapper>
  )
}

export function TextArea({ label, hint, error, optional, className = '', rows = 3, ...rest }: Shared & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <FieldWrapper label={label} hint={hint} error={error} optional={optional}>
      {({ id, describedBy, invalid }) => (
        <textarea id={id} rows={rows} aria-describedby={describedBy} aria-invalid={invalid} className={`${controlClass(error)} py-2 leading-relaxed ${className}`} {...rest} />
      )}
    </FieldWrapper>
  )
}

export function SelectField({ label, hint, error, optional, className = '', children, ...rest }: Shared & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <FieldWrapper label={label} hint={hint} error={error} optional={optional}>
      {({ id, describedBy, invalid }) => (
        <select id={id} aria-describedby={describedBy} aria-invalid={invalid} className={`${controlClass(error)} h-10 pr-8 ${className}`} {...rest}>
          {children}
        </select>
      )}
    </FieldWrapper>
  )
}

export function Checkbox({ label, error, checked, onChange, description }: { readonly label: ReactNode; readonly error?: string; readonly checked: boolean; readonly onChange: (v: boolean) => void; readonly description?: ReactNode }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={`flex gap-3 rounded-lg border p-3 ${error ? 'border-danger' : 'border-line-strong'} bg-card`}>
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-0.5 size-4 accent-[var(--color-accent)]"
        />
        <span className="text-sm text-ink">
          {label}
          {description && <span className="mt-0.5 block text-[13px] text-muted">{description}</span>}
        </span>
      </label>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-[13px] font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
