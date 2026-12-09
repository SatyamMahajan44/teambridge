import { Fragment } from 'react'
import { letterDate, letterPeriod, paragraphs } from '../../lib/letterDraft'
import { LETTER_DISCLAIMER } from '../../lib/letterPdf'
import { PLACEHOLDER, teamLabel } from '../../state/community/selectors'
import { TeamMonogram } from '../ui/TeamMonogram'

export interface LetterPreviewProps {
  readonly kindLabel: string
  readonly title: string
  readonly body: string
  readonly periodStart: string
  readonly periodEnd: string
  readonly recipient: { readonly name: string; readonly number?: string; readonly place: string; readonly logo?: string }
  readonly requester: { readonly name: string; readonly number?: string; readonly logo?: string }
  readonly signer?: { readonly name: string; readonly role: string; readonly image?: string; readonly at: string }
  readonly verifyCode?: string
}

/** Text still to be written by the receiving team is marked, so nobody signs a letter with a gap in it. */
function Marked({ text }: { readonly text: string }) {
  const parts = text.split(PLACEHOLDER)
  const gaps = text.match(PLACEHOLDER) ?? []
  return <>{parts.map((part, i) => (
    <Fragment key={i}>{part}{gaps[i] && <mark className="rounded bg-warn-soft px-1 text-warn">{gaps[i].slice(2, -2)}</mark>}</Fragment>
  ))}</>
}

function Logo({ src, name, size }: { readonly src?: string; readonly name: string; readonly size: string }) {
  return src ? <img src={src} alt="" className={`${size} shrink-0 rounded-lg object-contain`} /> : <TeamMonogram name={name} className={`${size} text-sm`} />
}

/** The letter as it will look in the PDF: the receiving team's letterhead, the text and the signature. */
export function LetterPreview(p: LetterPreviewProps) {
  const period = letterPeriod(p.periodStart, p.periodEnd)
  return (
    <article aria-label="Letter preview" className="overflow-hidden rounded-2xl border border-line bg-white text-[#1c1c1a] shadow-card">
      <div className="h-1.5 bg-accent" />
      <div className="space-y-6 px-6 py-7 sm:px-9 sm:py-9">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e2ded5] pb-5">
          <div className="flex min-w-0 items-center gap-3">
            <Logo src={p.recipient.logo} name={p.recipient.name} size="size-12" />
            <div className="min-w-0">
              <p className="text-lg font-semibold">{p.recipient.name}</p>
              <p className="text-[13px] text-[#6b6860]">{p.recipient.number ? `FIRST Tech Challenge team #${p.recipient.number}` : 'FIRST Tech Challenge team'}{p.recipient.place && ` · ${p.recipient.place}`}</p>
            </div>
          </div>
          <p className="text-[13px] text-[#6b6860]">{p.signer ? letterDate(p.signer.at) : 'Dated when signed'}</p>
        </header>
        <div>
          <p className="text-[13px] font-semibold text-accent">{p.kindLabel}</p>
          <h3 className="mt-1 text-xl font-semibold">{p.title || 'Untitled letter'}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#f6f4ef] px-4 py-3">
          <Logo src={p.requester.logo} name={p.requester.name} size="size-9" />
          <div className="min-w-0 flex-1">
            <p className="text-xs text-[#6b6860]">Acknowledging</p>
            <p className="font-semibold">{teamLabel(p.requester.name, p.requester.number)}</p>
          </div>
          <p className="text-xs text-[#6b6860]">{period[0].toUpperCase()}{period.slice(1)}</p>
        </div>
        <div className="space-y-3 text-[15px] leading-relaxed">
          {paragraphs(p.body).map((para, i) => <p key={i} className="whitespace-pre-wrap"><Marked text={para} /></p>)}
        </div>
        <footer className="space-y-1 pt-2">
          <p className="text-sm text-[#6b6860]">Signed on behalf of the team,</p>
          {p.signer?.image
            ? <img src={p.signer.image} alt={`Signature of ${p.signer.name}`} className="h-16 max-w-[220px] object-contain object-left" />
            : <div className="h-16 w-56 rounded-lg border border-dashed border-[#cfcac0]" aria-label="Signature goes here" />}
          <div className="w-56 border-t border-[#8c8a80]" />
          <p className="pt-1 font-semibold">{p.signer?.name ?? 'Owner or coach of the team'}</p>
          <p className="text-sm text-[#6b6860]">{p.signer ? `${p.signer.role}, ${teamLabel(p.recipient.name, p.recipient.number)}` : teamLabel(p.recipient.name, p.recipient.number)}</p>
        </footer>
        <p className="border-t border-[#e2ded5] pt-4 text-xs leading-relaxed text-[#6b6860]">
          {p.verifyCode ? <>Verification code <span className="font-mono">{p.verifyCode}</span>. </> : 'A verification code is added when the letter is signed. '}
          {LETTER_DISCLAIMER}
        </p>
      </div>
    </article>
  )
}
