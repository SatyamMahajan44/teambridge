import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { localAttachment, MAX_ATTACHMENT_BYTES, MAX_ATTACHMENT_FILES } from '../../lib/attachments'
import { isHttpUrl } from '../../lib/links'
import type { Attachment } from '../../types'
import { AttachmentList } from '../messages/AttachmentList'
import { Button } from '../ui/Button'
import { TextField } from '../ui/Field'
import { Card } from '../ui/Layout'
import { Icon } from '../ui/Icon'
import type { IconName } from '../ui/Icon'

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><Icon name="chevron" className="size-3.5 rotate-180" />{children}</Link>
}

export function Panel({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return <Card as="section" className="min-w-0 space-y-4 p-4 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-semibold">{title}</h2>{actions}</div>
    {children}
  </Card>
}

interface SummaryCardProps {
  readonly title: string
  readonly children: ReactNode
  readonly href: string
  readonly action?: string
  readonly icon?: IconName
  readonly meta?: string
}

/** Whole-card link: one large target, with the action text as a visual affordance. */
export function SummaryCard({ title, children, href, action, icon, meta }: SummaryCardProps) {
  return <article className="group relative flex min-w-0 flex-col rounded-2xl border border-line bg-card p-5 shadow-card transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-accent-line hover:shadow-lift focus-within:border-accent-line sm:p-6">
    {(icon || meta) && <div className="mb-4 flex items-center justify-between gap-3">
      {icon && <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent transition-colors group-hover:bg-accent group-hover:text-on-accent"><Icon name={icon} className="size-5" /></span>}
      {meta && <span className="rounded-full bg-sand px-2.5 py-0.5 text-[12.5px] font-medium text-ink-soft tabular-nums">{meta}</span>}
    </div>}
    <h2 className="text-lg font-semibold text-ink">
      <Link to={href} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">{title}</Link>
    </h2>
    <div className="mt-1.5 flex-1 space-y-2 text-[14.5px] leading-relaxed text-muted">{children}</div>
    {action && <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-accent" aria-hidden="true">
      {action}<Icon name="arrowRight" className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
    </span>}
  </article>
}

export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return <details className="rounded-xl border border-line bg-paper px-4 py-3">
    <summary className="cursor-pointer font-medium">{title}</summary>
    <div className="mt-4 space-y-4">{children}</div>
  </details>
}

export function ExternalLink({ url, children }: { url: string; children?: ReactNode }) {
  if (!isHttpUrl(url)) return null
  return <a href={url.trim()} target="_blank" rel="noopener noreferrer nofollow" className="break-all font-medium text-accent underline underline-offset-2">{children ?? url}</a>
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  if (!children) return null
  return <div className="min-w-0"><dt className="text-sm font-semibold">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-soft">{children}</dd></div>
}

export function LocalAttachments({ value, onChange }: { value: readonly Attachment[]; onChange: (files: readonly Attachment[]) => void }) {
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  return <div>
    <TextField label="Local attachments" hint="Up to four files, each 5 MB or smaller. Small images have a local preview." type="file" multiple optional disabled={loading} error={error}
      onChange={async (e) => {
        const input = e.currentTarget
        const files = Array.from(input.files ?? [])
        input.value = ''
        if (!files.length) return
        if (files.length + value.length > MAX_ATTACHMENT_FILES || files.some((f) => f.size > MAX_ATTACHMENT_BYTES)) {
          setError('Choose up to four files, each 5 MB or smaller.')
          return
        }
        setError('')
        setLoading(true)
        try {
          onChange([...value, ...await Promise.all(files.map(localAttachment))])
        } catch {
          setError('Unable to read the selected files.')
        } finally {
          setLoading(false)
        }
      }}
    />
    {value.length > 0 && <><AttachmentList items={value} /><div className="mt-2 flex flex-wrap gap-2">{value.map((f) => <Button key={f.id} size="sm" variant="ghost" disabled={loading} onClick={() => onChange(value.filter((a) => a.id !== f.id))}>Remove {f.name}</Button>)}</div></>}
  </div>
}
