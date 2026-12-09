import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { HowPartsBankWorks, NeedCard, OfferCard } from '../components/parts/PartsBits'
import { YourParts } from '../components/parts/YourParts'
import { BackLink } from '../components/season/Shared'
import { ButtonLink } from '../components/ui/Button'
import { SelectField, TextField } from '../components/ui/Field'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { Panel, Tabs } from '../components/ui/Tabs'
import { useAppState } from '../state/AppState'
import { CATEGORY_LABELS, isAvailable, PARTS_ROOT, partsHold, requestsBy } from '../state/community/selectors'
import type { PartsCategory } from '../state/community/types'
import { matchesWords } from '../state/season/selectors'
import { findTeam } from '../state/selectors'

type Tab = 'parts' | 'needs' | 'mine'
const TABS: readonly Tab[] = ['parts', 'needs', 'mine']

/** Shown instead of the Parts Bank's actions when the team cannot use it (another country, not verified). */
export function PartsGate({ children }: { readonly children: ReactNode }) {
  const { state, me } = useAppState()
  const hold = partsHold(state, me)
  return hold ? <Notice icon="lock">{hold}</Notice> : <>{children}</>
}

function Filters({ query, category, onQuery, onCategory }: { readonly query: string; readonly category: string; readonly onQuery: (v: string) => void; readonly onCategory: (v: string) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_260px]">
      <TextField label="Search" value={query} placeholder="Try motor, mecanum or Control Hub" onChange={(e) => onQuery(e.target.value)} />
      <SelectField label="Category" value={category} onChange={(e) => onCategory(e.target.value)}>
        <option value="">All categories</option>
        {(Object.keys(CATEGORY_LABELS) as PartsCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
      </SelectField>
    </div>
  )
}

export function PartsBankPage() {
  const { state, me } = useAppState()
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const raw = params.get('tab') as Tab | null
  const tab: Tab = raw && TABS.includes(raw) ? raw : 'parts'
  const hold = partsHold(state, me)

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [hash, tab])

  const matches = category === ''
  const filter = <T extends { readonly category: PartsCategory; readonly teamId: string }>(list: readonly T[], words: (x: T) => string[]) =>
    list.filter((x) => (matches || x.category === category) && matchesWords(query.trim(), [...words(x), CATEGORY_LABELS[x.category], findTeam(state, x.teamId)?.name ?? '']))
  const offers = filter(state.community.offers.filter((o) => isAvailable(o) && (!o.forNeedId || o.teamId === me.id || !state.community.needs.some((n) => n.id === o.forNeedId && n.status === 'open' && n.teamId !== me.id))), (o) => [o.name, o.details, o.area])
  const needs = filter(state.community.needs.filter((n) => n.status === 'open'), (n) => [n.title, n.purpose])
  const waiting = requestsBy(state, me.id).filter((r) => r.status === 'approved').length

  return (
    <div className="space-y-6">
      <BackLink to="/collaborate">Collaborate</BackLink>
      <PageHeader eyebrow="United Arab Emirates" title="Parts Bank"
        description="Spare FTC parts from teams that can share them, for teams that need them. Nothing here is bought or sold."
        actions={!hold && <><ButtonLink to={`${PARTS_ROOT}/contribute`}>Contribute parts</ButtonLink><ButtonLink to={`${PARTS_ROOT}/needs/new`} variant="secondary">Post a need</ButtonLink></>} />
      <HowPartsBankWorks />
      {hold ? <Notice icon="lock">{hold}</Notice> : (
        <div>
          <Tabs label="Parts Bank sections" idPrefix="parts" value={tab} onChange={(t) => setParams(t === 'parts' ? {} : { tab: t }, { replace: true })}
            tabs={[{ id: 'parts', label: 'Available parts', count: offers.length }, { id: 'needs', label: 'Teams are looking for', count: needs.length }, { id: 'mine', label: 'Your team', count: waiting, attention: true }]} />
          <Panel idPrefix="parts" id={tab}>
            {tab === 'mine' ? <YourParts /> : (
              <div className="space-y-5">
                <Filters query={query} category={category} onQuery={setQuery} onCategory={setCategory} />
                {tab === 'parts' && (offers.length
                  ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{offers.map((o) => <OfferCard key={o.id} offer={o} />)}</div>
                  : <EmptyState icon="inbox" title={query || category ? 'No parts match' : 'No parts listed yet'} body={query || category ? 'Try another word or category, or post what you need.' : 'Be the first team to list spare parts.'} action={query || category ? <ButtonLink to={`${PARTS_ROOT}/needs/new`} variant="secondary">Post a need</ButtonLink> : <ButtonLink to={`${PARTS_ROOT}/contribute`} variant="secondary">Contribute parts</ButtonLink>} />)}
                {tab === 'needs' && (needs.length
                  ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{needs.map((n) => <NeedCard key={n.id} need={n} />)}</div>
                  : <EmptyState icon="search" title={query || category ? 'No needs match' : 'No open needs'} body="Teams post the parts they cannot find here. Only what they need is shown, never why." />)}
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  )
}
