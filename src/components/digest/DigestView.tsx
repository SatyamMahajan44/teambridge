import { Link } from 'react-router-dom'
import type { Digest, DigestItem, DigestStatus } from '../../state/digest'
import { Tag } from '../ui/Chips'
import { Icon } from '../ui/Icon'

const STATUS_LABEL: Readonly<Record<DigestStatus, { readonly label: string; readonly tone: 'ok' | 'warn' | 'accent' | 'outline' }>> = {
  confirmed: { label: 'Confirmed', tone: 'ok' },
  pending: { label: 'Waiting', tone: 'warn' },
  change: { label: 'Changed', tone: 'accent' },
  recommendation: { label: 'Suggestion', tone: 'outline' },
}

export function DigestItemRow({ item }: { readonly item: DigestItem }) {
  const s = STATUS_LABEL[item.status]
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2.5">
      <Tag tone={s.tone}>{s.label}</Tag>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium text-ink">{item.text}</p>
        {item.detail && <p className="text-sm text-muted">{item.detail}</p>}
      </div>
      <Link to={item.href} className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline" aria-label={`Open source: ${item.text}`}>Open <Icon name="arrowRight" className="size-3.5" /></Link>
    </li>
  )
}

/** The digest as a page section: confirmed commitments are visibly separate from suggestions. */
export function DigestView({ digest, showEmpty = true }: { readonly digest: Digest; readonly showEmpty?: boolean }) {
  const sections = showEmpty ? digest.sections : digest.sections.filter((s) => s.items.length > 0)
  return (
    <div className="space-y-6">
      {sections.map((s) => (
        <section key={s.category} aria-labelledby={`dg-${s.category}`}>
          <h3 id={`dg-${s.category}`} className="mb-1 text-[13px] font-semibold tracking-wide text-muted uppercase">{s.title} <span className="font-normal">({s.items.length})</span></h3>
          {s.items.length === 0 ? <p className="text-sm text-muted">Nothing to report.</p> : <ul className="divide-y divide-line">{s.items.map((i) => <DigestItemRow key={i.id} item={i} />)}</ul>}
        </section>
      ))}
      {sections.length === 0 && <p className="text-sm text-muted">No digest categories are enabled.</p>}
    </div>
  )
}

/** An email-style rendering of the same digest. Nothing is sent: this is a preview of what a message would contain. */
export function EmailPreview({ digest, to, from, sentAt }: { readonly digest: Digest; readonly to: string; readonly from: string; readonly sentAt: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line-strong bg-card shadow-card" aria-label="Email preview">
      <div className="border-b border-line bg-sand/60 px-5 py-3 text-[13px] text-ink-soft">
        <p><span className="text-muted">From:</span> {from}</p>
        <p><span className="text-muted">To:</span> {to || 'No recipient set'}</p>
        <p><span className="text-muted">Subject:</span> <strong className="text-ink">{digest.subject}</strong></p>
        <p><span className="text-muted">Date:</span> {sentAt}</p>
      </div>
      <div className="px-5 py-5 text-[15px] text-ink">
        <p className="mb-4">Hello! Here is your {digest.frequency} summary. “Confirmed” items are agreed by both sides. “Suggestion” items are ideas based on your profile and are not commitments.</p>
        {digest.sections.filter((s) => s.items.length > 0).map((s) => (
          <div key={s.category} className="mb-4">
            <p className="mb-1 font-semibold">{s.title}</p>
            <ul className="list-inside list-disc space-y-1 text-ink-soft">
              {s.items.map((i) => <li key={i.id}>{i.status === 'recommendation' ? '(Suggestion) ' : i.status === 'confirmed' ? '(Confirmed) ' : ''}{i.text}{i.detail ? ` — ${i.detail}` : ''} <Link to={i.href} className="font-medium text-accent underline">view</Link></li>)}
            </ul>
          </div>
        ))}
        {digest.itemCount === 0 && <p className="text-muted">Nothing new this time.</p>}
        <p className="mt-6 border-t border-line pt-3 text-[12.5px] text-muted">Prototype preview. No email was sent, no inbox was read, and no real team was contacted.</p>
      </div>
    </div>
  )
}
