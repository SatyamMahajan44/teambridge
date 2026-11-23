import { EXPERIENCE, MODES, PROGRAMMING, SKILLS, SUPPORT_TYPES } from '../../data/options'
import type { Option } from '../../data/options'
import { COUNTRIES, SUBREGIONS } from '../../data/places'
import type { SubregionId } from '../../data/places'
import type { TeamFilters } from '../../lib/filters'
import type { MeetingMode } from '../../types'
import { ChipGroup, toOptions } from '../ui/Chips'
import { SelectField } from '../ui/Field'

const MODE_FILTERS = MODES.filter((m) => m.id !== 'either') as Option<MeetingMode>[]

interface Props {
  readonly filters: TeamFilters
  readonly onChange: (next: TeamFilters) => void
  readonly languages: readonly string[]
}

export function FilterPanel({ filters, onChange, languages }: Props) {
  const set = <K extends keyof TeamFilters>(key: K, value: TeamFilters[K]) => onChange({ ...filters, [key]: value })
  const regionIds = Object.keys(SUBREGIONS) as SubregionId[]
  return (
    <div className="space-y-6">
      <SelectField label="Country or region" value={filters.place} onChange={(e) => set('place', e.target.value)}>
        <option value="">Anywhere</option>
        <optgroup label="Regions">
          {regionIds.map((r) => <option key={r} value={`r:${r}`}>{SUBREGIONS[r]}</option>)}
        </optgroup>
        <optgroup label="Countries">
          {COUNTRIES.map((c) => <option key={c.code} value={`c:${c.code}`}>{c.name}</option>)}
        </optgroup>
      </SelectField>
      <ChipGroup label="Languages" options={toOptions(languages)} value={[...filters.languages]} onChange={(v) => set('languages', v)} size="sm" hint="A team matches if it lists any of these." />
      <ChipGroup label="Skills offered" options={SKILLS} value={[...filters.skills]} onChange={(v) => set('skills', v)} size="sm" />
      <ChipGroup label="Kind of support" options={SUPPORT_TYPES} value={filters.support ? [filters.support] : []} single size="sm" onChange={([v]) => set('support', v === filters.support ? null : v)} hint="Ongoing capacity and one-time help are counted separately." />
      <ChipGroup label="Members’ experience" options={EXPERIENCE} value={[...filters.experience]} onChange={(v) => set('experience', v)} size="sm" />
      <ChipGroup label="Meeting format" options={MODE_FILTERS} value={[...filters.modes]} onChange={(v) => set('modes', v)} size="sm" hint="Teams open to either format always match." />
      <ChipGroup label="Programming environment" options={PROGRAMMING} value={[...filters.programming]} onChange={(v) => set('programming', v)} size="sm" />
    </div>
  )
}
