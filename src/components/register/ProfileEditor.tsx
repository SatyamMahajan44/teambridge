import { copy } from '../../live/mode'
import { useRef, useState } from 'react'
import type { ZodType } from 'zod'
import { useToast } from '../ui/Toast'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { useDemo } from '../../state/DemoProvider'
import type { FieldErrors } from '../../lib/validation'
import { basicsSchema, contactSchema, helpSchema, lookingSchema, setupSchema, validate } from '../../lib/validation'
import { draftFromTeam, draftToTeam, schemaInput } from './draft'
import type { ProfileDraft } from './draft'
import { StepBasics, StepContact, StepHelp, StepLooking, StepSetup } from './Steps'
import { ProfilePreview } from './ProfilePreview'

const SECTIONS: readonly { readonly id: string; readonly title: string; readonly schema: ZodType<unknown> }[] = [
  { id: 'basics', title: 'Team basics, location and languages', schema: basicsSchema },
  { id: 'setup', title: 'Technical setup', schema: setupSchema },
  { id: 'help', title: 'Skills, mentoring and availability', schema: helpSchema },
  { id: 'looking', title: 'What you are looking for (search presets)', schema: lookingSchema },
  { id: 'contact', title: 'Private contact', schema: contactSchema },
]

/** Layer A of preferences: the team defaults. Same questions as registration, one source of truth. */
export function ProfileEditor() {
  const { me, dispatch } = useDemo()
  const notify = useToast()
  const [draft, setDraft] = useState<ProfileDraft>(() => draftFromTeam(me))
  const [errors, setErrors] = useState<FieldErrors>({})
  const rootRef = useRef<HTMLDivElement>(null)
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftFromTeam(me))

  const update = (patch: Partial<ProfileDraft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch) && !(k === 'windows' && 'schedule' in patch))))
  }

  const save = () => {
    const all: Record<string, string> = {}
    for (const s of SECTIONS) {
      const r = validate(s.schema, schemaInput(draft))
      if (!r.ok) Object.assign(all, r.errors)
    }
    if (Object.keys(all).length > 0) {
      setErrors(all)
      window.requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.scrollIntoView({ block: 'center' }))
      return
    }
    dispatch({ type: 'updateTeam', team: draftToTeam(draft, me, new Date().toISOString()) })
    notify('Team defaults saved', copy('Saved in this browser only. Matches and overlap are recalculated from these defaults.', 'Saved for your team. Matches and overlap are recalculated from these defaults.'))
  }

  const issues = Object.keys(errors).length
  return (
    <div ref={rootRef} className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <div className="min-w-0 space-y-6">
        {SECTIONS.map((s, i) => (
          <section key={s.id} id={s.id} className="scroll-mt-24 rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6" aria-labelledby={`${s.id}-h`}>
            <h2 id={`${s.id}-h`} className="mb-5 text-lg font-semibold">{s.title}</h2>
            {i === 0 && <StepBasics draft={draft} update={update} errors={errors} />}
            {i === 1 && <StepSetup draft={draft} update={update} errors={errors} />}
            {i === 2 && <StepHelp draft={draft} update={update} errors={errors} />}
            {i === 3 && <StepLooking draft={draft} update={update} errors={errors} />}
            {i === 4 && <StepContact draft={draft} update={update} errors={errors} />}
          </section>
        ))}
        <div className="sticky bottom-20 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card/95 p-3 shadow-lift backdrop-blur">
          <Button onClick={save} disabled={!dirty}><Icon name="check" /> Save team defaults</Button>
          <Button variant="ghost" onClick={() => { setDraft(draftFromTeam(me)); setErrors({}) }} disabled={!dirty}>Discard changes</Button>
          <p className="text-[13px] text-muted" aria-live="polite">{issues > 0 ? `${issues} ${issues === 1 ? 'field needs' : 'fields need'} attention.` : dirty ? 'Unsaved changes.' : 'Everything is saved.'}</p>
        </div>
      </div>
      <aside className="hidden lg:block">
        <div className="sticky top-24">
          <p className="mb-3 text-sm font-semibold text-muted">How others see you</p>
          <ProfilePreview team={draftToTeam(draft, me)} showPrivate />
        </div>
      </aside>
    </div>
  )
}
