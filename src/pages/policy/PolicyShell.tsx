import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { FIRST_YPP, POLICY_LINKS, SITE, hasOperatorContact } from '../../config/site'
import { Icon } from '../../components/ui/Icon'
import { PageHeader } from '../../components/ui/Layout'
import { STUDENT_MODE } from '../../config/studentMode'

export function PolicyShell({ eyebrow, title, intro, children }: { readonly eyebrow: string; readonly title: string; readonly intro: ReactNode; readonly children: ReactNode }) {
  return (
    <article className="max-w-3xl">
      <PageHeader eyebrow={eyebrow} title={title} description={intro} />
      <div className="mt-6 space-y-3">
        <p className="text-[13px] text-muted">Effective {SITE.policyEffectiveDate} · Version {SITE.policyVersion}</p>
        <p className="text-[13px] text-muted">{SITE.disclaimer}</p>
        {STUDENT_MODE && <p role="note" className="rounded-lg bg-warn-soft px-4 py-3 text-sm text-ink">Staging test site: for this test, students on an FTC team may create test accounts and accept these terms. The adult-only rules below apply on the real TeamBridge, not here.</p>}
      </div>
      <div className="policy mt-8 space-y-8 text-[15px] leading-relaxed text-ink-soft [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-medium [&_h2]:text-ink [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5">{children}</div>
      <nav aria-label="Policies" className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-6 text-sm">
        {POLICY_LINKS.map((l) => <Link key={l.to} to={l.to} className="font-medium link">{l.label}</Link>)}
      </nav>
    </article>
  )
}

/** The operator's contact address, or, until one is set, the in-app reporting route. */
export function OperatorContact() {
  if (hasOperatorContact()) return <a href={`mailto:${SITE.operatorContactEmail}`} className="font-medium link">{SITE.operatorContactEmail}</a>
  return <span>the <strong>Report</strong> button on any team, message or post (see <Link to="/safety" className="font-medium link">Safety &amp; reporting</Link>)</span>
}

export function FirstYppContact() {
  return (
    <span>
      FIRST Youth Protection Program: <a href={`mailto:${FIRST_YPP.email}`} className="font-medium link">{FIRST_YPP.email}</a>, {FIRST_YPP.phone}, or the concerns form on{' '}
      <a href={FIRST_YPP.pageUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium link">FIRST’s Youth Protection page <Icon name="external" className="size-3" /></a>
    </span>
  )
}

export function Section({ id, title, children }: { readonly id: string; readonly title: string; readonly children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  )
}
