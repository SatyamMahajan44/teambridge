import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { SITE } from '../../config/site'
import { CAPACITY_OPTIONS, EXPERIENCE, HARDWARE, LEVELS, MODES, PROGRAMMING, SEASONS_ACTIVE, SKILLS, SUPPORT_TYPES, TOOLS } from '../../data/options'
import { SUBREGIONS, allCountries, allTimeZones, countryName, subregionOf, suggestTimeZones, timeZoneLabel } from '../../data/places'
import { browserTimeZone, isValidTimeZone, zoneOffsetLabel } from '../../lib/time'
import type { FieldErrors } from '../../lib/validation'
import { AvailabilityPicker } from '../schedule/AvailabilityPicker'
import { Button } from '../ui/Button'
import { ChipGroup, toOptions } from '../ui/Chips'
import { Checkbox, TextArea, TextField } from '../ui/Field'
import { Notice } from '../ui/Layout'
import { SearchSelect } from '../ui/SearchSelect'
import { LanguagePicker } from './LanguagePicker'
import type { SupportType } from '../../types'
import type { ProfileDraft } from './draft'

export interface StepProps {
  readonly draft: ProfileDraft
  readonly update: (patch: Partial<ProfileDraft>) => void
  readonly errors: FieldErrors
}

const zoneName = (id: string) => `${timeZoneLabel(id)} (${zoneOffsetLabel(id)})`

function TimeZoneField({ draft, update, errors }: StepProps) {
  const options = useMemo(() => allTimeZones().map((z) => ({ id: z.id, label: `${z.label} · ${z.id}`, hint: zoneOffsetLabel(z.id), keywords: zoneOffsetLabel(z.id) })), [])
  const suggestions = useMemo(() => {
    const fromCountry = draft.country ? suggestTimeZones(draft.country) : []
    const browser = browserTimeZone()
    return [...new Set([...fromCountry, browser])].filter((z) => isValidTimeZone(z) && z !== draft.timeZone).slice(0, 6)
  }, [draft.country, draft.timeZone])
  const choose = (timeZone: string) => update({ timeZone, timeZoneConfirmed: false })
  return (
    <div className="space-y-3">
      <SearchSelect label="Time zone" options={options} value={draft.timeZone} onChange={choose} error={errors.timeZone} placeholder="Search a city or zone, e.g. Dubai, Kolkata, UTC+5" hint="Every IANA time zone is available. Search by city, zone name or offset." />
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
          <span className="text-muted">Suggested{draft.country ? ` for ${countryName(draft.country)}` : ' from your browser'}:</span>
          {suggestions.map((z) => (
            <button key={z} type="button" onClick={() => choose(z)} className="rounded-lg border border-line-strong px-2.5 py-0.5 text-ink-soft hover:border-ink/50 hover:text-ink">
              {zoneName(z)}
            </button>
          ))}
        </div>
      )}
      {draft.timeZone && (
        <Checkbox
          checked={draft.timeZoneConfirmed}
          onChange={(v) => update({ timeZoneConfirmed: v })}
          error={errors.timeZoneConfirmed}
          label={<>Yes, our team meets in <strong>{zoneName(draft.timeZone)}</strong>.</>}
          description="We suggest zones but never choose one for you: meeting times depend on it."
        />
      )}
    </div>
  )
}

export function StepBasics({ draft, update, errors }: StepProps) {
  const countries = useMemo(() => allCountries().map((c) => ({ id: c.code, label: c.name })), [])
  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <TextField label="Team name" value={draft.name} onChange={(e) => update({ name: e.target.value })} error={errors.name} placeholder="e.g. Desert Sparks" autoComplete="organization" data-autofocus />
        <TextField label="Team number" optional inputMode="numeric" value={draft.number} onChange={(e) => update({ number: e.target.value })} error={errors.number} hint="Leave blank if still forming." />
      </div>
      <div className="grid gap-5 rounded-xl border border-line bg-paper p-4 md:grid-cols-2">
        <ChipGroup label="How long has the team existed?" options={SEASONS_ACTIVE} value={[String(Math.min(draft.seasonsActive, 4))]} single size="sm" onChange={([v]) => update({ seasonsActive: Number(v) })} error={errors.seasonsActive} hint="Team age only. Members may be mostly new." />
        <ChipGroup label="Experience of current members" options={EXPERIENCE} value={[draft.experience]} single size="sm" onChange={([v]) => update({ experience: v })} error={errors.experience} hint="A long-established team can still have mostly new students." />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SearchSelect label="Country or region" options={countries} value={draft.country} onChange={(country) => update({ country })} error={errors.country} placeholder="Search countries and regions" />
        <TextField label="City or region" value={draft.city} onChange={(e) => update({ city: e.target.value })} error={errors.city} placeholder="e.g. Abu Dhabi" hint="Shown publicly. A city or region is enough, never a street address." />
      </div>
      <TimeZoneField draft={draft} update={update} errors={errors} />
      <LanguagePicker label="Languages your team can meet in" value={draft.languages} onChange={(languages) => update({ languages })} error={errors.languages} />
    </div>
  )
}

export function StepSetup({ draft, update, errors }: StepProps) {
  const setVersion = (tool: string, version: string) => update({ libraryVersions: { ...draft.libraryVersions, [tool]: version } })
  return (
    <div className="space-y-6">
      <ChipGroup label="Programming environment" options={PROGRAMMING} value={[draft.programming]} single onChange={([v]) => update({ programming: v })} error={errors.programming} hint="Blocks is drag-and-drop. OnBot Java runs in the browser on the robot. Android Studio is a full Java development setup." />
      <ChipGroup label="Hardware ecosystem" options={toOptions(HARDWARE)} value={[...draft.hardware]} onChange={(v) => update({ hardware: v })} hint="The build system your robot mainly uses. Choose any that apply." />
      <ChipGroup label="Libraries and tools" options={toOptions(TOOLS)} value={[...draft.tools]} onChange={(v) => update({ tools: v })} size="sm" hint="Optional. Helps match teams who use the same tools." />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="FTC SDK version" optional value={draft.sdkVersion} onChange={(e) => update({ sdkVersion: e.target.value })} error={errors.sdkVersion} placeholder="e.g. 10.3" hint="Helps others reproduce problems." />
      </div>
      {draft.tools.length > 0 && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink">Versions <span className="text-xs font-normal text-muted">Optional</span></legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {draft.tools.map((tool) => (
              <TextField key={tool} label={tool} value={draft.libraryVersions[tool] ?? ''} onChange={(e) => setVersion(tool, e.target.value)} placeholder="Version, e.g. 1.0.0" />
            ))}
          </div>
        </fieldset>
      )}
    </div>
  )
}

export function StepHelp({ draft, update, errors }: StepProps) {
  return (
    <div className="space-y-6">
      <ChipGroup label="Where your team needs help" options={SKILLS} value={[...draft.needs]} onChange={(v) => update({ needs: v })} error={errors.needs} size="sm" hint="Hover a chip for a short explanation." />
      <ChipGroup label="Where your team can help others" options={SKILLS} value={[...draft.offers]} onChange={(v) => update({ offers: v })} size="sm" hint={draft.experience === 'rookie' ? 'Fine to leave empty in your first season. Rookies often still have something to share, like outreach ideas.' : 'Teams can both offer and request help.'} />
      <ChipGroup label="Preferred kinds of support" options={SUPPORT_TYPES} value={[...draft.supportTypes]} onChange={(v) => update({ supportTypes: v })} error={errors.supportTypes} showHints />
      <div className="grid gap-6 rounded-xl border border-line bg-paper p-4 md:grid-cols-2">
        <ChipGroup label="Ongoing mentoring capacity" options={CAPACITY_OPTIONS} value={[String(draft.capacity)]} single size="sm" onChange={([v]) => update({ capacity: Number(v) })} hint="Teams you could mentor all season." />
        <Checkbox checked={draft.oneTimeHelp} onChange={(v) => update({ oneTimeHelp: v })} label="We can still answer one-time questions" description="Separate from ongoing capacity: a full team may still help with a single problem." />
      </div>
      <ChipGroup label="Meeting format" options={MODES} value={[draft.mode]} single onChange={([v]) => update({ mode: v })} />
      <AvailabilityPicker schedule={draft.schedule} timeZone={draft.timeZone} onChange={(schedule) => update({ schedule })} error={errors.windows} />
      <div className="grid gap-6 md:grid-cols-2">
        <ChipGroup label="Workshop topics you care about" options={SKILLS} value={[...draft.workshopTopics]} onChange={(v) => update({ workshopTopics: v })} size="sm" hint="Topics you would attend or could teach." />
        <ChipGroup label="Workshop difficulty" options={LEVELS} value={[...draft.workshopLevels]} onChange={(v) => update({ workshopLevels: v })} size="sm" />
      </div>
      <TextArea label="Short team description" optional rows={2} value={draft.about} onChange={(e) => update({ about: e.target.value })} placeholder="What should other teams know about you?" hint="Do not include student names, phone numbers or other personal details." />
    </div>
  )
}

const SCOPES: readonly { readonly id: 'anywhere' | 'region' | 'country'; readonly label: string; readonly hint: string }[] = [
  { id: 'anywhere', label: 'Teams anywhere in the world', hint: 'Best for remote help and unusual skills.' },
  { id: 'region', label: 'Teams in my region first', hint: 'Same part of the world, so time zones are friendlier.' },
  { id: 'country', label: 'Teams in my country only', hint: 'Easiest if you hope to meet in person.' },
]
const LOOKING_SUPPORT = [{ id: 'any', label: 'Any kind of help' }, { id: 'one-time', label: 'One-time help' }, { id: 'recurring', label: 'Ongoing mentorship' }, { id: 'exchange', label: 'Skill exchange' }] as const

/** Presets for Find Teams. Together with the skills, languages and format already chosen, they mean nobody has to build filters first. */
export function StepLooking({ draft, update }: StepProps) {
  const l = draft.lookingFor
  const region = draft.country ? subregionOf(draft.country) : undefined
  return (
    <div className="space-y-6">
      <Notice icon="info">These answers preset your <strong>Find teams</strong> filters, so your first search is already tuned to you. You can change or remove any filter later, search beyond them for a day, or edit them under Preferences.</Notice>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-ink">Where should we look for teams?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {SCOPES.map((s) => {
            const label = s.id === 'region' && region ? `Teams in ${SUBREGIONS[region]} first` : s.id === 'country' && draft.country ? `Teams in ${countryName(draft.country)} only` : s.label
            const on = l.scope === s.id
            return (
              <button key={s.id} type="button" role="radio" aria-checked={on} onClick={() => update({ lookingFor: { ...l, scope: s.id } })} className={`rounded-xl border p-3 text-left text-sm transition-colors ${on ? 'border-inverse bg-inverse text-on-inverse' : 'border-line-strong bg-card hover:border-ink/50'}`}>
                <span className="block font-medium">{label}</span>
                <span className={`mt-0.5 block text-[13px] ${on ? 'text-on-inverse/70' : 'text-muted'}`}>{s.hint}</span>
              </button>
            )
          })}
        </div>
      </fieldset>
      <ChipGroup label="What kind of help are you mostly after?" options={LOOKING_SUPPORT as never} value={[l.support ?? 'any']} single size="sm" onChange={([v]) => update({ lookingFor: { ...l, support: v === 'any' ? null : (v as SupportType) } })} hint="Ongoing mentoring and one-time help are counted separately, so this changes who shows up." />
      <Notice icon="info">No team is ever hidden for not being free at the same time. Teams you can meet are simply shown first, and you pick a specific time when you send a request.</Notice>
      <p className="text-[13px] text-muted">Already chosen on earlier steps and used as presets too: languages ({draft.languages.join(', ') || 'none yet'}), skills you need ({draft.needs.length || 'none yet'}) and meeting format ({draft.mode}).</p>
    </div>
  )
}

export function StepContact({ draft, update, errors }: StepProps) {
  return (
    <div className="space-y-5">
      <TextField
        label="Team contact email"
        type="email"
        autoComplete="email"
        value={draft.contactEmail}
        onChange={(e) => update({ contactEmail: e.target.value })}
        error={errors.contactEmail}
        placeholder="team@example.org"
        hint="Use a team or coach-managed address, not a personal student email. It is never shown on your public profile."
      />
      <Notice icon="info">
        These two confirmations come from your coach or adult team lead. If you are a student registering for your team, ask them before you tick these boxes. Your draft stays on this device, so you can come back once they have agreed.
      </Notice>
      <Checkbox checked={draft.coachConfirmed} onChange={(v) => update({ coachConfirmed: v })} error={errors.coachConfirmed} label="Our coach or adult team lead has approved this contact address and will be involved in arranging any mentorship." />
      <Checkbox
        checked={draft.policiesAccepted}
        onChange={(v) => update({ policiesAccepted: v })}
        error={errors.policiesAccepted}
        label="Our coach or adult team lead has read and accepts the Code of Conduct and Privacy Policy for our team."
        description="This includes keeping adult–student contact in team channels with another adult able to see it."
      />
      <p className="-mt-3 text-[13px] text-muted">
        Read the <Link to="/code-of-conduct" target="_blank" className="font-medium link">Code of Conduct</Link> and <Link to="/privacy" target="_blank" className="font-medium link">Privacy Policy</Link> (each opens in a new tab).
      </p>
      <Notice icon="lock">TeamBridge does not ask for home addresses, birth dates, private phone numbers, or student names.</Notice>
      <p className="text-[13px] text-muted">{SITE.disclaimer}</p>
    </div>
  )
}

export function ResetNote({ onReset }: { readonly onReset: () => void }) {
  return <Button variant="ghost" size="sm" onClick={onReset}>Discard unsaved changes</Button>
}
