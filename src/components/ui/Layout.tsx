import type { ReactNode } from 'react'
import type { IconName } from './Icon'
import { Icon } from './Icon'

export function PageHeader({ eyebrow, title, description, actions }: { readonly eyebrow?: string; readonly title: string; readonly description?: ReactNode; readonly actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 max-w-2xl">
        {eyebrow && <p className="mb-1.5 text-sm text-muted">{eyebrow}</p>}
        <h1 className="text-3xl font-medium text-ink sm:text-[2.1rem]">{title}</h1>
        {description && <p className="mt-2 text-[15px] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 sm:justify-end lg:shrink-0 lg:flex-nowrap">{actions}</div>}
    </div>
  )
}

export function Card({ children, className = '', as: As = 'div' }: { readonly children: ReactNode; readonly className?: string; readonly as?: 'div' | 'article' | 'section' | 'li' }) {
  return <As className={`rounded-2xl border border-line bg-card shadow-card ${className}`}>{children}</As>
}

export function EmptyState({ icon = 'compass', title, body, action }: { readonly icon?: IconName; readonly title: string; readonly body?: ReactNode; readonly action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong bg-card/60 px-6 py-10 text-center">
      <span className="mb-3 grid size-10 place-items-center rounded-full bg-sand text-ink-soft">
        <Icon name={icon} className="size-5" />
      </span>
      <p className="font-medium text-ink">{title}</p>
      {body && <p className="mt-1 max-w-md text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Notice({ children, icon = 'info', tone = 'neutral' }: { readonly children: ReactNode; readonly icon?: IconName; readonly tone?: 'neutral' | 'accent' | 'ok' }) {
  const tones = {
    neutral: 'bg-sand/70 text-ink-soft border-line',
    accent: 'bg-warn-soft/60 text-ink border-warn/25',
    ok: 'bg-ok-soft text-ok border-ok/20',
  } as const
  return (
    <div className={`flex gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-relaxed ${tones[tone]}`}>
      <Icon name={icon} className="mt-0.5 size-4" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/** Marks the founding team, and a team still waiting for verification (seen only by that team). */
export function TeamBadge({ kind, verification }: { readonly kind: 'founding' | 'user'; readonly verification?: 'pending' | 'verified' | 'suspended' }) {
  if (kind === 'founding') return <span className="rounded-md border border-ink/15 px-1.5 py-0.5 text-xs font-medium text-ink-soft">Founding team</span>
  if (verification === 'pending') return <span className="rounded-md border border-dashed border-line-strong px-1.5 py-0.5 text-xs font-medium text-muted">Awaiting verification</span>
  return null
}
