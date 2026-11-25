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
      <Link to={item.href} className="inline-flex items-center gap-1 text-sm font-medium link" aria-label={`Open source: ${item.text}`}>Open <Icon name="arrowRight" className="size-3.5" /></Link>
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
          <h3 id={`dg-${s.category}`} className="mb-1 text-[13px] font-medium text-muted">{s.title} <span className="font-normal">({s.items.length})</span></h3>
          {s.items.length === 0 ? <p className="text-sm text-muted">Nothing to report.</p> : <ul className="divide-y divide-line">{s.items.map((i) => <DigestItemRow key={i.id} item={i} />)}</ul>}
        </section>
      ))}
      {sections.length === 0 && <p className="text-sm text-muted">No digest categories are enabled.</p>}
    </div>
  )
}

