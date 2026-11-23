import { copy } from '../../live/mode'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { CATEGORY_FIELDS, HELP_CATEGORIES, LANGUAGES, MODES, OFFICIAL_SOURCES, SEASON_OPTIONS, SUPPORT_TYPES } from '../../data/options'
import type { HelpField } from '../../data/options'
import { newId } from '../../lib/id'
import type { FieldErrors } from '../../lib/validation'
import { helpRequestSchema, validate } from '../../lib/validation'
import { useDemo } from '../../state/DemoProvider'
import type { HelpCategory, SupportType, Team } from '../../types'
import { programmingLabel } from '../teams/TeamBits'
import { Button } from '../ui/Button'
import { ChipGroup } from '../ui/Chips'
import { SelectField, TextArea, TextField } from '../ui/Field'
import { Notice } from '../ui/Layout'
import { Modal } from '../ui/Modal'
import { useToast } from '../ui/Toast'

export function NewHelpRequestModal({ open, onClose, defaultCategory = 'programming', defaultDescription = '' }: { readonly defaultDescription?: string; readonly open: boolean; readonly onClose: () => void; readonly defaultCategory?: HelpCategory }) {
  const { me } = useDemo()
  return (
    <Modal open={open} onClose={onClose} title="Post a help request" description={`Posting as ${me.name}. Specific requests get faster, better answers.`} size="lg">
      {open && <RequestForm key={me.id} me={me} defaultCategory={defaultCategory} defaultDescription={defaultDescription} onClose={onClose} />}
    </Modal>
  )
}

const LINK_LABEL: Partial<Record<HelpCategory, string>> = { programming: 'Repository or code link', cad: 'CAD model link', documentation: 'Document link' }
const SUPPORT_OPTIONS = [...SUPPORT_TYPES, { id: 'any', label: 'Any help is welcome' }] as const

const initial = (me: Team, category: HelpCategory) => ({
  title: '',
  category: category as string,
  description: '',
  expected: '',
  actual: '',
  tried: '',
  repoUrl: '',
  errorOutput: '',
  hardware: me.hardware.join(', '),
  environment: programmingLabel(me),
  sdkVersion: me.sdkVersion ?? '',
  libraries: me.tools.map((t) => (me.libraryVersions[t] ? `${t} ${me.libraryVersions[t]}` : t)).join(', '),
  season: '',
  supportType: 'any' as SupportType | 'any',
  language: me.languages[0] ?? 'English',
  availabilityNote: '',
  mode: me.mode,
})

function RequestForm({ me, defaultCategory, defaultDescription, onClose }: { readonly defaultDescription: string; readonly me: Team; readonly defaultCategory: HelpCategory; readonly onClose: () => void }) {
  const { dispatch } = useDemo()
  const notify = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState(() => ({ ...initial(me, defaultCategory), description: defaultDescription }))
  const [errors, setErrors] = useState<FieldErrors>({})
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => key !== k)))
  }
  const languages = [...new Set([...me.languages, ...LANGUAGES])]
  const shows = (field: HelpField) => CATEGORY_FIELDS[form.category as HelpCategory]?.includes(field) ?? false
  const rules = form.category === 'rules'

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const result = validate(helpRequestSchema, form)
    if (!result.ok) return setErrors(result.errors)
    const keep = <T,>(field: HelpField, value: T): T | undefined => (shows(field) ? value : undefined)
    const d = result.data
    const context = [keep('environment', d.environment), keep('hardware', d.hardware), keep('libraries', d.libraries)].filter(Boolean).join(' · ')
    const id = newId('hr')
    dispatch({
      type: 'createHelpRequest',
      request: {
        id,
        teamId: me.id,
        title: d.title,
        category: d.category as HelpCategory,
        description: d.description,
        expected: keep('expected', d.expected) || undefined,
        actual: keep('actual', d.actual) || undefined,
        tried: d.tried,
        repoUrl: keep('repo', d.repoUrl) || undefined,
        errorOutput: keep('error', d.errorOutput) || undefined,
        hardware: keep('hardware', d.hardware) || undefined,
        environment: keep('environment', d.environment) || undefined,
        sdkVersion: keep('sdk', d.sdkVersion) || undefined,
        libraries: keep('libraries', d.libraries) || undefined,
        season: keep('season', d.season) || undefined,
        supportType: d.supportType,
        context,
        language: d.language,
        availabilityNote: d.availabilityNote || undefined,
        mode: d.mode,
        createdAt: new Date().toISOString(),
        status: 'open',
      },
    })
    notify(copy('Help request posted (demo)', 'Help request posted'), copy('It is public on the Help Board and in your dashboard. No one was notified.', 'Verified teams can see it on the Help Board.'))
    onClose()
    navigate(`/help/${id}`)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Notice icon="info"><strong>Public:</strong> this request, its replies, any code and links, and a solved summary if you choose to publish one. Do not paste student names, contact details or private messages.</Notice>
      <TextField label="Title" value={form.title} onChange={(e) => set('title', e.target.value)} error={errors.title} placeholder="e.g. Autonomous routine is inconsistent between runs" data-autofocus />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Category" value={form.category} onChange={(e) => set('category', e.target.value)} error={errors.category} hint="Only fields that matter for this category are shown.">
          {HELP_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </SelectField>
        <SelectField label="Preferred language" value={form.language} onChange={(e) => set('language', e.target.value)}>
          {languages.map((l) => <option key={l} value={l}>{l}</option>)}
        </SelectField>
      </div>
      {rules && (
        <Notice icon="info" tone="accent">
          Replies here are community opinions, <strong>not official rulings</strong>. For anything that affects inspection or scoring, check the official source for the right season, or ask on the official Q&A.
          <span className="mt-1 flex flex-wrap gap-x-4">{OFFICIAL_SOURCES.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">{s.label}</a>)}</span>
        </Notice>
      )}
      <TextArea label="Background: what are you trying to do?" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} error={errors.description} placeholder="Give enough context for someone who has never seen your robot or team." />
      {(shows('expected') || shows('actual')) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {shows('expected') && <TextArea label="Expected behaviour" rows={2} value={form.expected} onChange={(e) => set('expected', e.target.value)} error={errors.expected} />}
          {shows('actual') && <TextArea label="Actual behaviour" rows={2} value={form.actual} onChange={(e) => set('actual', e.target.value)} error={errors.actual} />}
        </div>
      )}
      <TextArea label="What you already tried" rows={2} value={form.tried} onChange={(e) => set('tried', e.target.value)} error={errors.tried} />
      {shows('repo') && <TextField label={LINK_LABEL[form.category as HelpCategory] ?? 'Relevant link'} optional value={form.repoUrl} onChange={(e) => set('repoUrl', e.target.value)} error={errors.repoUrl} placeholder="https://…" hint="Must be a web address. Make sure it does not expose private information." />}
      {shows('error') && <TextArea label="Error output" optional rows={3} value={form.errorOutput} onChange={(e) => set('errorOutput', e.target.value)} error={errors.errorOutput} className="font-mono text-[13px]" placeholder="Paste the log or exception text" />}
      {(shows('hardware') || shows('environment')) && (
        <div className="grid gap-4 sm:grid-cols-2">
          {shows('hardware') && <TextField label="Hardware" optional value={form.hardware} onChange={(e) => set('hardware', e.target.value)} error={errors.hardware} hint="Prefilled from your profile." />}
          {shows('environment') && <TextField label="Programming environment" optional value={form.environment} onChange={(e) => set('environment', e.target.value)} error={errors.environment} />}
        </div>
      )}
      {(shows('sdk') || shows('libraries') || shows('season')) && (
        <div className="grid gap-4 sm:grid-cols-3">
          {shows('sdk') && <TextField label="SDK version" optional value={form.sdkVersion} onChange={(e) => set('sdkVersion', e.target.value)} error={errors.sdkVersion} />}
          {shows('libraries') && <TextField label="Libraries and versions" optional value={form.libraries} onChange={(e) => set('libraries', e.target.value)} error={errors.libraries} />}
          {shows('season') && (
            <SelectField label="Season" optional={!rules} value={form.season} onChange={(e) => set('season', e.target.value)} error={errors.season}>
              <option value="">Not specified</option>
              {SEASON_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </SelectField>
          )}
        </div>
      )}
      <ChipGroup label="Kind of support you would like" options={SUPPORT_OPTIONS as never} value={[form.supportType]} single size="sm" onChange={([v]) => set('supportType', v as SupportType | 'any')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <ChipGroup label="Meeting format" options={MODES} value={[form.mode]} single size="sm" onChange={([v]) => set('mode', v)} />
        <TextField label="Availability for a call" optional value={form.availabilityNote} onChange={(e) => set('availabilityNote', e.target.value)} placeholder="e.g. Saturdays 14:00–16:00 Brisbane" error={errors.availabilityNote} />
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit">Post public request</Button>
      </div>
    </form>
  )
}
