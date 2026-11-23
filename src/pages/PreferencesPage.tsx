import { useSearchParams } from 'react-router-dom'
import { PersonalPrefs } from '../components/register/PersonalPrefs'
import { ProfileEditor } from '../components/register/ProfileEditor'
import { ButtonLink, Button } from '../components/ui/Button'
import { Icon } from '../components/ui/Icon'
import { Notice, PageHeader } from '../components/ui/Layout'
import { Panel, Tabs } from '../components/ui/Tabs'
import { Tag } from '../components/ui/Chips'
import { activeFilterCount, filterChips, filtersEqual } from '../lib/filters'
import { useDemo } from '../state/DemoProvider'
import { useTemporarySearch } from '../state/SearchProvider'

type Tab = 'team' | 'mine' | 'today'
const TABS = [
  { id: 'team', label: 'A · Team defaults' },
  { id: 'mine', label: 'B · My preferences' },
  { id: 'today', label: 'C · Today’s search' },
] as const

function Today() {
  const { me } = useDemo()
  const { state, defaults, reset } = useTemporarySearch(me)
  const chips = filterChips(state.filters, defaults)
  const unchanged = filtersEqual(state.filters, defaults) && !state.beyond
  return (
    <div className="max-w-3xl space-y-5">
      <Notice icon="info">Today’s search is temporary. It starts from your team defaults, can be changed or widened freely, lives in this browser tab only, and never changes what is saved unless you choose <strong>Save as defaults</strong> on Find Teams.</Notice>
      <div className="rounded-2xl border border-line bg-card p-5 shadow-card">
        <p className="font-semibold">Current search</p>
        {unchanged ? (
          <p className="mt-1 text-sm text-muted">You are searching with exactly your saved defaults.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">{activeFilterCount(state.filters)} active {activeFilterCount(state.filters) === 1 ? 'filter' : 'filters'}{state.beyond ? ' · exploring beyond your preferences' : ''}.</p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {chips.map((c) => <li key={c.id}><Tag tone={c.origin === 'default' ? 'neutral' : 'accent'}>{c.label} · {c.origin === 'default' ? 'default' : 'today'}</Tag></li>)}
            </ul>
          </>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <ButtonLink to="/teams"><Icon name="search" /> Open Find Teams</ButtonLink>
          <Button variant="secondary" onClick={reset} disabled={unchanged}>Reset filters</Button>
        </div>
      </div>
    </div>
  )
}

export function PreferencesPage() {
  const [params, setParams] = useSearchParams()
  const raw = params.get('tab')
  const tab: Tab = raw === 'mine' || raw === 'today' ? raw : 'team'
  return (
    <div>
      <PageHeader
        eyebrow="Preferences"
        title="Defaults, personal settings and today’s search"
        description="Three separate layers so that a one-off search never silently rewrites who your team is."
      />
      <div className="mt-6">
        <Tabs label="Preference layers" tabs={TABS} value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} idPrefix="pref" />
        <Panel idPrefix="pref" id={tab}>
          {tab === 'team' && <ProfileEditor />}
          {tab === 'mine' && <PersonalPrefs />}
          {tab === 'today' && <Today />}
        </Panel>
      </div>
    </div>
  )
}
