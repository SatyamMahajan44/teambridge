import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Fact } from '../components/season/Shared'
import { Button } from '../components/ui/Button'
import { TextField } from '../components/ui/Field'
import { Card, EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { communityApi } from '../live/communityApi'
import { letterDate, letterPeriod, paragraphs } from '../lib/letterDraft'
import { LETTER_DISCLAIMER } from '../lib/letterPdf'
import { LETTER_KIND_LABELS, normaliseCode, teamLabel, VERIFY_CODE, verifyHref } from '../state/community/selectors'
import type { VerifiedLetter } from '../state/community/types'


type Lookup = { state: 'loading' } | { state: 'found'; letter: VerifiedLetter } | { state: 'missing' } | { state: 'error' }

function Result({ code }: { readonly code: string }) {
  const [lookup, setLookup] = useState<Lookup>({ state: 'loading' })
  useEffect(() => {
    let live = true
    setLookup({ state: 'loading' })
    communityApi.verifyLetter(code)
      .then((letter) => { if (live) setLookup(letter ? { state: 'found', letter } : { state: 'missing' }) })
      .catch(() => { if (live) setLookup({ state: 'error' }) })
    return () => { live = false }
  }, [code])

  if (lookup.state === 'loading') return <Card className="p-6 text-sm text-muted" ><span role="status">Checking {code}…</span></Card>
  if (lookup.state === 'error') return <EmptyState icon="refresh" title="The letter could not be checked" body="Please check your connection and try again." />
  if (lookup.state === 'missing') return <EmptyState icon="ban" title="No signed letter has this code" body="Check the code against the PDF. Codes look like TB-1A2B-3C4D-5E6F-7A8B." />

  const l = lookup.letter
  const period = letterPeriod(l.periodStart, l.periodEnd)
  return (
    <div className="space-y-5">
      {l.status === 'signed'
        ? <Notice tone="ok" icon="check">This is a genuine letter, signed on TeamBridge by {l.signerName} for {l.recipientName} on {letterDate(l.signedAt)}. It is {l.recipientName}’s own acknowledgement, not a certification or endorsement by FIRST® or by TeamBridge.</Notice>
        : <Notice icon="ban">This letter is no longer valid. The signing team withdrew its signature on {letterDate(l.revokedAt ?? l.signedAt)}.</Notice>}
      <Card as="section" className="space-y-5 p-4 sm:p-6">
        <div>
          <p className="text-sm text-muted">{LETTER_KIND_LABELS[l.kind]}</p>
          <h2 className="text-xl font-medium">{l.title}</h2>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Fact label="Written and signed by">{teamLabel(l.recipientName, l.recipientNumber ?? undefined)} · {l.recipientPlace}</Fact>
          <Fact label="Acknowledging">{teamLabel(l.requesterName, l.requesterNumber ?? undefined)}</Fact>
          <Fact label="Signatory">{l.signerName}, {l.signerRole}</Fact>
          <Fact label="Period">{period[0].toUpperCase()}{period.slice(1)}</Fact>
          <Fact label="Based on">{l.linkedRecord ? 'Activity between the two teams recorded on TeamBridge' : 'An activity not recorded on TeamBridge'}. The wording is the signing team’s own.</Fact>
          <Fact label="Code">{l.code}</Fact>
        </dl>
        <div className="space-y-3 rounded-xl border border-line bg-paper p-4 text-[15px] leading-relaxed text-ink-soft sm:p-5">
          {paragraphs(l.body).map((p, i) => <p key={i} className="whitespace-pre-wrap">{p}</p>)}
        </div>
        <p className="text-sm text-muted">Compare this text with the PDF you were given: the wording, names, dates and code should match exactly. The PDF also shows the start of this fingerprint:</p>
        <p className="break-all rounded-lg bg-sand px-3 py-2 font-mono text-xs text-ink-soft">{l.contentHash}</p>
      </Card>
      <p className="text-sm text-muted">{LETTER_DISCLAIMER}</p>
    </div>
  )
}

/** Public check for anyone holding a letter: judges, schools or sponsors. No sign-in needed. */
export function VerifyLetterPage() {
  const { code } = useParams()
  const navigate = useNavigate()
  const [value, setValue] = useState(code ?? '')
  const [error, setError] = useState<string>()
  const current = code ? normaliseCode(code) : undefined
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader eyebrow="TeamBridge" title="Verify an acknowledgement letter" description="Enter the code printed at the bottom of the letter to see the text the team signed." />
      <form noValidate className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
        e.preventDefault()
        const next = normaliseCode(value)
        if (!VERIFY_CODE.test(next)) return setError('Enter the code exactly as printed, for example TB-1A2B-3C4D-5E6F-7A8B.')
        setError(undefined)
        navigate(verifyHref(next))
      }}>
        <div className="min-w-0 flex-1"><TextField label="Verification code" value={value} error={error} autoComplete="off" spellCheck={false} placeholder="TB-XXXX-XXXX-XXXX-XXXX" onChange={(e) => setValue(e.target.value)} /></div>
        <Button type="submit">Check</Button>
      </form>
      {current && <Result key={current} code={current} />}
    </div>
  )
}
