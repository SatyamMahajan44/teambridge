import { useEffect, useMemo, useRef, useState } from 'react'
import type { ZodType } from 'zod'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { draftToTeam, emptyDraft, schemaInput } from '../components/register/draft'
import type { ProfileDraft } from '../components/register/draft'
import { ProfilePreview } from '../components/register/ProfilePreview'
import { StepBasics, StepContact, StepHelp, StepLooking, StepSetup } from '../components/register/Steps'
import { Recommendations } from '../components/teams/Recommendations'
import { Button, ButtonLink } from '../components/ui/Button'
import { Icon } from '../components/ui/Icon'
import { Notice, PageHeader } from '../components/ui/Layout'
import { useToast } from '../components/ui/Toast'
import type { FieldErrors } from '../lib/validation'
import { clearDraft, hasContent, loadDraft, saveDraft } from '../components/register/savedDraft'
import { basicsSchema, contactSchema, helpSchema, lookingSchema, setupSchema, validate } from '../lib/validation'
import { useAppState } from '../state/AppState'
import type { Team } from '../types'

const STEPS: readonly { readonly title: string; readonly schema: ZodType<unknown> }[] = [
  { title: 'Team basics', schema: basicsSchema },
  { title: 'Technical setup', schema: setupSchema },
  { title: 'Help & availability', schema: helpSchema },
  { title: 'What are you looking for?', schema: lookingSchema },
  { title: 'Contact & review', schema: contactSchema },
]

function Stepper({ current }: { readonly current: number }) {
  return (
    <ol className="grid grid-cols-5 gap-2" aria-label="Registration progress">
      {STEPS.map((s, i) => (
        <li key={s.title} aria-current={i === current ? 'step' : undefined}>
          <div className={`h-1.5 rounded-full transition-colors ${i <= current ? 'bg-accent' : 'bg-line'}`} />
          <p className={`mt-2 hidden text-[13px] sm:block ${i === current ? 'font-medium text-ink' : 'text-muted'}`}>
            {i + 1}. {s.title}
          </p>
        </li>
      ))}
    </ol>
  )
}

function Completed({ team }: { readonly team: Team }) {
  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow={'Team registered'}
        title={`Welcome, ${team.name}`}
        description="Here are teams that could help, with the reasons we suggested them and the real overlap between your availability."
        actions={
          <>
            <ButtonLink to="/preferences?tab=mine" variant="secondary">Set your notifications</ButtonLink>
            <ButtonLink to="/teams">Search all teams</ButtonLink>
          </>
        }
      />
      <Notice tone="ok" icon="check">
        Your team is registered and waiting for a moderator to verify it with your coach. Until then it is hidden from the directory and cannot contact other teams. Invite your team’s other adults under Team settings.
      </Notice>
      <div className="grid gap-8 lg:grid-cols-[22rem_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="mb-3 text-lg font-medium">Profile preview</h2>
          <ProfilePreview team={team} showPrivate />
        </aside>
        <Recommendations />
      </div>
    </div>
  )
}

export function RegisterPage() {
  const { dispatch } = useAppState()
  const notify = useToast()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [restored] = useState(() => loadDraft(STEPS.length))
  const [draft, setDraft] = useState<ProfileDraft>(() => restored?.draft ?? emptyDraft())
  const [step, setStep] = useState(restored?.step ?? 0)
  const [showRestored, setShowRestored] = useState(Boolean(restored))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saved, setSaved] = useState<Team | null>(null)
  const topRef = useRef<HTMLDivElement>(null)

  const update = (patch: Partial<ProfileDraft>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch) && !(k === 'windows' && 'schedule' in patch))))
  }
  const preview = useMemo(() => draftToTeam(draft), [draft])

  // Keep work in progress on this device until the team is registered or the person starts over.
  useEffect(() => {
    if (saved) return
    if (hasContent(draft) || step > 0) saveDraft({ draft, step })
  }, [draft, step, saved])

  const startOver = () => {
    clearDraft()
    setDraft(emptyDraft())
    setErrors({})
    setShowRestored(false)
    goTo(0)
  }

  if (params.get('edit') === '1') return <Navigate to="/preferences?tab=team" replace />

  const goTo = (next: number) => {
    setStep(next)
    topRef.current?.scrollIntoView({ block: 'start' })
  }

  const next = () => {
    const result = validate(STEPS[step].schema, schemaInput(draft))
    if (!result.ok) {
      setErrors(result.errors)
      window.requestAnimationFrame(() => {
        const firstInvalid = topRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')
        firstInvalid?.scrollIntoView({ block: 'center' })
        if (firstInvalid?.matches('input, select, textarea')) firstInvalid.focus()
      })
      return
    }
    setErrors({})
    if (step < STEPS.length - 1) return goTo(step + 1)
    const now = new Date().toISOString()
    const team = draftToTeam(draft, undefined, now)
    dispatch({ type: 'registerTeam', team, owner: { id: `mem-${team.id}-owner`, teamId: team.id, displayName: 'Team owner (you)', role: 'owner', status: 'active', addedAt: now } })
    notify('Team registered', 'A moderator will verify your team before it can contact others.')
    clearDraft()
    setSaved(team)
    window.scrollTo(0, 0)
  }

  if (saved) return <Completed team={saved} />

  const errorCount = Object.values(errors).filter(Boolean).length

  return (
    <div ref={topRef} className="scroll-mt-24">
      <PageHeader
        eyebrow="Register your team"
        title="Create a team profile"
        description="About five minutes. Teams can both offer and request help: you are never locked into a “mentor” or “mentee” role. What you enter here becomes your saved team defaults, and presets your search filters."
      />
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0">
          <Stepper current={step} />
          {showRestored && (
            <div className="mt-6">
              <Notice icon="info">
                We kept your draft from last time on this device.{' '}
                <button type="button" className="font-medium link" onClick={startOver}>Start over</button>
              </Notice>
            </div>
          )}
          <form
            className="mt-6 rounded-2xl border border-line bg-card p-5 shadow-card sm:p-7"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              next()
            }}
          >
            <h2 className="mb-5 text-xl font-medium">
              <span className="text-muted">Step {step + 1} of {STEPS.length} · </span>
              {STEPS[step].title}
            </h2>
            {errorCount > 0 && (
              <div className="mb-5 rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger" role="alert">
                Please fix {errorCount === 1 ? 'the highlighted field' : `${errorCount} highlighted fields`} to continue.
              </div>
            )}
            {step === 0 && <StepBasics draft={draft} update={update} errors={errors} />}
            {step === 1 && <StepSetup draft={draft} update={update} errors={errors} />}
            {step === 2 && <StepHelp draft={draft} update={update} errors={errors} />}
            {step === 3 && <StepLooking draft={draft} update={update} errors={errors} />}
            {step === 4 && <StepContact draft={draft} update={update} errors={errors} />}

            <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5">
              {step > 0 ? <Button variant="ghost" onClick={() => goTo(step - 1)}>Back</Button> : <Button variant="ghost" onClick={() => navigate(-1)}>Cancel</Button>}
              <Button type="submit" size="lg">
                {step < STEPS.length - 1 ? 'Continue' : 'Register team'}
                <Icon name="arrowRight" />
              </Button>
            </div>
          </form>
          <p className="mt-4 text-[13px] text-muted">
            A moderator checks every new team before it is listed.
          </p>
        </div>
        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <p className="mb-3 text-sm font-medium text-muted">Live preview</p>
            <ProfilePreview team={preview} showPrivate={step === 4} />
          </div>
        </aside>
      </div>
    </div>
  )
}
