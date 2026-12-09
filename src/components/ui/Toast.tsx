import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'

interface ToastItem {
  readonly id: number
  readonly title: string
  readonly body?: string
}

type Notify = (title: string, body?: string) => void

const ToastContext = createContext<Notify | null>(null)

const TOAST_MS = 5200
/** Titles that report a failure get a neutral icon, never the success check. */
const FAILED = /^(not |could not|couldn’t|can’t|cannot)/i

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [items, setItems] = useState<readonly ToastItem[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => setItems((cur) => cur.filter((t) => t.id !== id)), [])

  const notify = useCallback<Notify>(
    (title, body) => {
      const id = nextId.current++
      setItems((cur) => [...cur.slice(-2), { id, title, body }])
      window.setTimeout(() => dismiss(id), TOAST_MS)
    },
    [dismiss],
  )

  const value = useMemo(() => notify, [notify])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 sm:right-6 sm:bottom-24 sm:left-auto sm:items-end" aria-live="polite" role="status">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex w-full max-w-sm animate-fade-up items-start gap-3 rounded-xl bg-chrome px-4 py-3 text-white shadow-lift">
            <span className="mt-0.5 grid size-5 place-items-center rounded-full bg-white/15">
              <Icon name={FAILED.test(t.title) ? 'info' : 'check'} className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t.title}</p>
              {t.body && <p className="mt-0.5 text-[13px] text-white/75">{t.body}</p>}
            </div>
            <button type="button" onClick={() => dismiss(t.id)} className="rounded p-0.5 text-white/60 hover:text-white" aria-label="Dismiss notification">
              <Icon name="x" className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): Notify {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>')
  return ctx
}
