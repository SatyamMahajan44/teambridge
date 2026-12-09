import { Link, useSearchParams } from 'react-router-dom'
import { BackLink } from '../components/season/Shared'
import { ButtonLink } from '../components/ui/Button'
import { Tag } from '../components/ui/Chips'
import { Icon } from '../components/ui/Icon'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { Panel, Tabs } from '../components/ui/Tabs'
import { relativeTime } from '../lib/time'
import { useAppState } from '../state/AppState'
import { LETTER_KIND_LABELS, LETTER_STATUS, LETTERS_ROOT, letterHold, letterHref, lettersFor } from '../state/community/selectors'
import type { AckLetter } from '../state/community/types'
import { findTeam } from '../state/selectors'

type Tab = 'review' | 'asked'

export function LetterTag({ status }: { readonly status: AckLetter['status'] }) {
  const [label, tone] = LETTER_STATUS[status]
  return <Tag tone={tone}>{status === 'requested' && <Icon name="clock" className="size-3" />}{status === 'signed' && <Icon name="check" className="size-3" />}{label}</Tag>
}

function LetterRow({ letter, other, prefix }: { readonly letter: AckLetter; readonly other: string; readonly prefix: string }) {
  return (
    <li>
      <Link to={letterHref(letter.id)} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-card px-4 py-3.5 transition-colors hover:border-line-strong hover:bg-paper">
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-ink">{letter.title}</span>
          <span className="block text-sm text-muted">{prefix} {other} · {LETTER_KIND_LABELS[letter.kind]} · {relativeTime(letter.updatedAt)}</span>
        </span>
        <LetterTag status={letter.status} />
      </Link>
    </li>
  )
}

export function LettersPage() {
  const { state, me } = useAppState()
  const [params, setParams] = useSearchParams()
  const { asked, toSign } = lettersFor(state, me.id)
  const waiting = toSign.filter((l) => l.status === 'requested').length
  const tab: Tab = params.get('tab') === 'asked' || (params.get('tab') === null && waiting === 0 && asked.length > 0) ? 'asked' : 'review'
  const hold = letterHold(state.organizerActive, me.verification)
  const name = (id: string) => findTeam(state, id)?.name ?? 'a team'
  const newest = (list: readonly AckLetter[]) => [...list].sort((a, b) => (a.status === 'requested' ? 0 : 1) - (b.status === 'requested' ? 0 : 1) || b.updatedAt.localeCompare(a.updatedAt))

  return (
    <div className="space-y-6">
      <BackLink to="/collaborate">Collaborate</BackLink>
      <PageHeader eyebrow="For your portfolio" title="Acknowledgement letters"
        description="After your team has mentored, helped or donated parts to another team, ask them for a signed letter for your portfolio and judging interviews. The team you helped reviews it, writes it in their own words and signs it."
        actions={!hold && <ButtonLink to={`${LETTERS_ROOT}/new`}>Ask for a letter</ButtonLink>} />
      <Notice icon="info">Letters are written and signed by the team you helped. They are not a certification or endorsement by FIRST® or by TeamBridge. Each signed letter carries a code anyone can check on the <Link className="link" to="/verify">verification page</Link>.</Notice>
      {hold && <Notice icon="lock">{hold}</Notice>}
      <div>
        <Tabs label="Letters" idPrefix="letters" value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })}
          tabs={[{ id: 'review', label: 'To review and sign', count: waiting, attention: true }, { id: 'asked', label: 'Requested by your team', count: asked.filter((l) => l.status === 'requested').length }]} />
        <Panel idPrefix="letters" id={tab}>
          {tab === 'review' ? (toSign.length
            ? <ul className="space-y-2">{newest(toSign).map((l) => <LetterRow key={l.id} letter={l} other={name(l.requesterTeamId)} prefix="From" />)}</ul>
            : <EmptyState icon="edit" title="No letters to review" body="When a team that helped yours asks for an acknowledgement letter, it appears here for an owner or coach to review and sign." />)
            : (asked.length
              ? <ul className="space-y-2">{newest(asked).map((l) => <LetterRow key={l.id} letter={l} other={name(l.recipientTeamId)} prefix="Asked of" />)}</ul>
              : <EmptyState icon="edit" title="No letters requested yet" body="Ask a team you mentored, answered on the Help Board, hosted at a workshop or gave parts to." action={!hold && <ButtonLink to={`${LETTERS_ROOT}/new`} variant="secondary">Ask for a letter</ButtonLink>} />)}
        </Panel>
      </div>
    </div>
  )
}
