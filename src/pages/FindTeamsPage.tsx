import { copy } from '../live/mode'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ConnectionRequestModal } from '../components/teams/ConnectionRequestModal'
import { FilterPanel } from '../components/teams/FilterPanel'
import { SearchAssistant } from '../components/teams/SearchAssistant'
import { TeamCard } from '../components/teams/TeamCard'
import { Button, ButtonLink } from '../components/ui/Button'
import { Tag } from '../components/ui/Chips'
import { Icon } from '../components/ui/Icon'
import { EmptyState, Notice, PageHeader } from '../components/ui/Layout'
import { Modal } from '../components/ui/Modal'
import { useToast } from '../components/ui/Toast'
import { SKILLS } from '../data/options'
import { COUNTRIES, SUBREGIONS, countryName, subregionOf } from '../data/places'
import { EMPTY_FILTERS, activeFilterCount, applyFilters, defaultsChange, freeFirst, exploreBeyond, filterChips, filtersEqual, removeChip } from '../lib/filters'
import type { TeamFilters, View } from '../lib/filters'
import { rankTeams } from '../lib/matching'
import { useDemo } from '../state/DemoProvider'
import { useTemporarySearch } from '../state/SearchProvider'
import { blockedIds, discoverableTeams } from '../state/selectors'
import type { SkillId } from '../types'

const VIEWS: readonly { readonly id: View; readonly label: string; readonly hint: string }[] = [
  { id: 'all', label: 'All teams', hint: 'Every team, best matches first.' },
  { id: 'near', label: 'Near me', hint: 'Same country or region as the location you set.' },
  { id: 'international', label: 'International matches', hint: 'Teams in other regions who can meet remotely.' },
  { id: 'mentors', label: 'Available to mentor', hint: 'Teams with open ongoing mentoring capacity.' },
  { id: 'exchange', label: 'Skill exchanges', hint: 'They offer something you need and need something you offer.' },
]

const isView = (v: string | null): v is View => VIEWS.some((x) => x.id === v)
const isSkill = (v: string): v is SkillId => SKILLS.some((s) => s.id === v)

export function FindTeamsPage() {
  const { state, me, dispatch } = useDemo()
  const notify = useToast()
  const [params, setParams] = useSearchParams()
  const view: View = isView(params.get('view')) ? (params.get('view') as View) : 'all'
  const { state: search, defaults, setState: setSearch, reset } = useTemporarySearch(me)
  const [homeCountry, setHomeCountry] = useState(me.country)
  const [showFilters, setShowFilters] = useState(false)
  const [sort, setSort] = useState<'match' | 'name'>('match')
  const [requestFor, setRequestFor] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // A link such as /teams?need=cad (from a rematch) sets today's filters without touching saved defaults.
  const needKey = params.get('need') ?? ''
  const appliedNeed = useRef('')
  const searchRef = useRef(search)
  searchRef.current = search
  useEffect(() => {
    const skills = needKey.split(',').filter(isSkill)
    if (skills.length > 0 && appliedNeed.current !== needKey) {
      appliedNeed.current = needKey
      setSearch({ ...searchRef.current, filters: { ...searchRef.current.filters, skills }, beyond: false, intent: null })
    }
  }, [needKey, setSearch])

  const filters = search.filters
  const setFilters = (next: TeamFilters) => setSearch({ ...search, filters: next })
  const now = useMemo(() => new Date(), [])
  const pool = useMemo(() => discoverableTeams(state), [state])
  const ranked = useMemo(() => rankTeams(me, pool, now), [me, pool, now])
  const results = useMemo(() => {
    const filtered = applyFilters(ranked, filters, { seeker: me, view, homeCountry, now })
    return sort === 'name' ? [...filtered].sort((a, b) => a.team.name.localeCompare(b.team.name)) : freeFirst(filtered, filters, me)
  }, [ranked, filters, me, view, homeCountry, sort, now])

  const languages = useMemo(() => [...new Set([...pool.flatMap((t) => t.languages), ...me.languages])].sort(), [pool, me.languages])
  const chips = filterChips(filters, defaults)
  const filterCount = activeFilterCount(filters)
  const matchesDefaults = filtersEqual(filters, defaults) && !search.beyond
  const change = defaultsChange(filters, me)
  const hiddenCount = blockedIds(state).length
  const region = subregionOf(homeCountry)

  const setView = (v: View) => {
    const next = new URLSearchParams(params)
    if (v === 'all') next.delete('view')
    else next.set('view', v)
    setParams(next, { replace: true })
  }

  const clearNeedParam = () => {
    if (!params.has('need')) return
    const next = new URLSearchParams(params)
    next.delete('need')
    setParams(next, { replace: true })
  }

  const doReset = () => {
    reset()
    clearNeedParam()
    appliedNeed.current = ''
  }

  return (
    <div>
      <PageHeader
        eyebrow="Directory"
        title="Find teams"
        actions={<ButtonLink to="/collaborate#community-search" variant="secondary">Search community projects</ButtonLink>}
        description={`Matches for ${me.name} use visible rules only: skills, languages, real schedule overlap and capacity. Awards and results are never used.`}
      />

      <div className="mt-6"><SearchAssistant resultCount={results.length} /></div>

      <div className="mt-6 rounded-2xl border border-line bg-card p-4 shadow-card" aria-labelledby="active-filters-h">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="active-filters-h" className="flex items-center gap-2 text-[15px] font-semibold">
            <Icon name="filter" className="size-4" /> Active filters {chips.length > 0 && <span className="rounded-full bg-sand px-2 text-[12px]">{chips.length}</span>}
          </h2>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={doReset} disabled={matchesDefaults}><Icon name="refresh" /> Reset Filters</Button>
            <Button variant="secondary" size="sm" onClick={() => setSearch({ ...search, filters: exploreBeyond(filters, defaults), beyond: true })} disabled={search.beyond || (filters.skills.length === 0 && filters.languages.length === 0 && filters.modes.length === 0)}><Icon name="compass" /> Explore Beyond My Preferences</Button>
            <Button size="sm" onClick={() => setSaving(true)} disabled={change.summary.length === 0}><Icon name="check" /> Save as Defaults</Button>
          </div>
        </div>
        {chips.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{search.beyond ? 'Exploring beyond your preferences: nothing filters the list.' : 'No filters. Showing every team.'}</p>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => { setFilters(removeChip(filters, c.id)); if (c.id.startsWith('skill:')) clearNeedParam() }} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] ${c.origin === 'default' ? 'border-line-strong bg-card text-ink-soft' : 'border-accent-line bg-accent-soft text-accent-strong'}`} aria-label={`Remove filter: ${c.label}`}>
                  {c.label}
                  <span className="text-[11px] opacity-70">{c.origin === 'default' ? 'from defaults' : 'today only'}</span>
                  <Icon name="x" className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[12.5px] text-muted">Changes here are for today only. <a href="/preferences?tab=team" className="font-medium text-accent hover:underline">Edit saved defaults</a></p>
      </div>

      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist" aria-label="Discovery views">
          <div className="flex w-max gap-1 rounded-xl border border-line bg-card p-1">
            {VIEWS.map((v) => (
              <button key={v.id} type="button" role="tab" aria-selected={view === v.id} title={v.hint} onClick={() => setView(v.id)} className={`rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${view === v.id ? 'bg-inverse text-on-inverse' : 'text-ink-soft hover:bg-sand'}`}>
                {v.label}
              </button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          <Icon name="pin" className="size-4" />
          <span className="whitespace-nowrap">Distance reference</span>
          <select value={homeCountry} onChange={(e) => setHomeCountry(e.target.value)} className="h-9 min-w-0 rounded-lg border border-line-strong bg-card px-2 text-sm text-ink">
            {[...COUNTRIES].sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            {!COUNTRIES.some((c) => c.code === me.country) && <option value={me.country}>{countryName(me.country)}</option>}
          </select>
        </label>
      </div>
      <p className="mt-2 text-[13px] text-muted">
        {VIEWS.find((v) => v.id === view)?.hint}
        {view === 'near' && ` Using ${countryName(homeCountry)}${region ? ` · ${SUBREGIONS[region]}` : ''}. We never request your device location.`}
      </p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[17rem_1fr]">
        <aside aria-label="Filters">
          <div className="flex items-center justify-between gap-2 lg:mb-4">
            <Button variant="secondary" className="lg:hidden" aria-expanded={showFilters} aria-controls="team-filters" onClick={() => setShowFilters((v) => !v)}>
              <Icon name="search" /> Filters{filterCount > 0 ? ` (${filterCount})` : ''}
            </Button>
            <p className="hidden font-semibold lg:block">Refine</p>
          </div>
          <div id="team-filters" className={`${showFilters ? 'mt-4 block' : 'hidden'} rounded-2xl border border-line bg-card p-4 lg:mt-0 lg:block lg:border-0 lg:bg-transparent lg:p-0`}>
            <FilterPanel filters={filters} onChange={setFilters} languages={languages} />
          </div>
        </aside>

        <section aria-label="Results">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative flex-1">
              <span className="sr-only">Search teams</span>
              <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <input type="search" value={filters.query} onChange={(e) => setFilters({ ...filters, query: e.target.value })} placeholder="Search by name, city, skill, or tool" className="h-10 w-full rounded-lg border border-line-strong bg-card pr-3 pl-9 text-[15px] focus:border-ink focus:outline-none" />
            </label>
            <div className="flex items-center gap-3">
              <p className="text-sm whitespace-nowrap text-muted" aria-live="polite">{results.length} {results.length === 1 ? 'team' : 'teams'}</p>
              <select aria-label="Sort teams" value={sort} onChange={(e) => setSort(e.target.value as 'match' | 'name')} className="h-10 rounded-lg border border-line-strong bg-card px-2 text-sm">
                <option value="match">Best match</option>
                <option value="name">Name A–Z</option>
              </select>
            </div>
          </div>

          {results.length === 0 ? (
            <EmptyState
              icon="search"
              title="No teams match these filters"
              body={view === 'exchange' ? 'Skill exchanges need you to list at least one area where you can help. Try editing your defaults or widening the search.' : copy('Nothing in the demonstration records fits all of them. Remove a filter, explore beyond your preferences, or ask on the Help Board.', 'No verified team fits all of them yet. Remove a filter, explore beyond your preferences, or ask on the Help Board.')}
              action={<div className="flex flex-wrap justify-center gap-2"><Button variant="secondary" onClick={() => setSearch({ ...search, filters: EMPTY_FILTERS, beyond: true })}>Clear every filter</Button><Button variant="secondary" onClick={() => { doReset(); setView('all') }}>Reset to my defaults</Button></div>}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {results.map((m) => <TeamCard key={m.team.id} match={m} onRequest={setRequestFor} />)}
            </div>
          )}
          {hiddenCount > 0 && <p className="mt-4 text-[13px] text-muted">{hiddenCount} blocked {hiddenCount === 1 ? 'team is' : 'teams are'} hidden. Manage blocked teams in your dashboard history.</p>}
          <p className="mt-6 text-[13px] text-muted">{copy('All teams shown are fictional demo teams except UFORCE. Team names and numbers are illustrative and are not FIRST registrations. Profiles are self-reported and unverified.', 'A moderator checks each team before it is listed. Skills and availability are self-reported by each team.')}</p>
        </section>
      </div>

      <ConnectionRequestModal teamId={requestFor} onClose={() => setRequestFor(null)} />

      <Modal
        open={saving}
        onClose={() => setSaving(false)}
        title="Save these as your team defaults?"
        description="Only skills, languages and meeting format can be saved. Text, place and time filters stay temporary."
        footer={
          <>
            <Button variant="secondary" onClick={() => setSaving(false)}>Keep as today’s search</Button>
            <Button onClick={() => { dispatch({ type: 'updateTeam', team: { ...me, ...change.patch } }); setSaving(false); notify('Team defaults updated', change.summary.join(' · ')) }}>Save as Defaults</Button>
          </>
        }
      >
        <ul className="list-inside list-disc space-y-1 text-sm text-ink-soft">{change.summary.map((s) => <li key={s}>{s}</li>)}</ul>
        <div className="mt-4"><Notice icon="info">This updates the saved profile for <strong>{me.name}</strong> and changes future recommendations. You can edit it any time under Preferences.</Notice></div>
        {change.summary.length === 0 && <Tag>No changes</Tag>}
      </Modal>
    </div>
  )
}
