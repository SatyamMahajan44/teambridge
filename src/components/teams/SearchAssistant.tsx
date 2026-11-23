import { copy } from '../../live/mode'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Notice } from '../ui/Layout'
import { parseSearch } from '../../lib/nlSearch'
import type { SearchIntent } from '../../lib/nlSearch'
import { applyIntentToFilters, baseForSearch } from '../../lib/nlSearch'
import { defaultsChange } from '../../lib/filters'
import type { TeamFilters } from '../../lib/filters'
import { skillLabel } from '../../data/options'
import { useDemo } from '../../state/DemoProvider'
import { useTemporarySearch } from '../../state/SearchProvider'
import { useToast } from '../ui/Toast'
import { Modal } from '../ui/Modal'

const EXAMPLES: readonly string[] = [
  'Find an English-speaking team that can review our Java autonomous code this weekend',
  'Spanish-speaking team for vision, remote',
  'Beginner CAD workshop next week',
  'Open help requests about wiring',
]

/**
 * Transparent local search helper. It turns a sentence into visible filters over the demonstration
 * records and says what it understood. It is not a chatbot and does not answer questions about FTC.
 */
export function SearchAssistant({ resultCount }: { readonly resultCount: number }) {
  const { me, dispatch } = useDemo()
  const notify = useToast()
  const navigate = useNavigate()
  const { state, defaults, setState } = useTemporarySearch(me)
  const [text, setText] = useState('')
  const [asking, setAsking] = useState<SearchIntent | null>(null)
  const intent = state.intent

  const run = (input: string) => {
    const parsed = parseSearch(input, { team: me, now: new Date() })
    if (parsed.unsupported || parsed.followUp) return setState({ ...state, intent: parsed })
    if (parsed.target !== 'teams') {
      setState({ ...state, intent: parsed })
      return navigate(parsed.target === 'workshops' ? '/workshops' : '/help', { state: { intent: parsed } })
    }
    const filters: TeamFilters = applyIntentToFilters(baseForSearch(defaults), parsed)
    setState({ filters, beyond: false, intent: parsed })
    if (parsed.remember) setAsking(parsed)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim()) run(text)
  }

  const answerFollowUp = (skills: readonly string[]) => {
    const parsed = intent ?? parseSearch(text, { team: me, now: new Date() })
    const next = { ...parsed, skills: skills as SearchIntent['skills'], followUp: undefined, understood: [...parsed.understood, `Topic: ${skills.map((s) => skillLabel(s as SearchIntent['skills'][number])).join(', ')}`] }
    setState({ filters: applyIntentToFilters(baseForSearch(defaults), next), beyond: false, intent: next })
  }

  const proposed = asking ? defaultsChange(applyIntentToFilters(baseForSearch(defaults), asking), me) : null
  const noMatch = intent && !intent.followUp && !intent.unsupported && intent.target === 'teams' && resultCount === 0

  return (
    <section aria-labelledby="assistant-h" className="rounded-2xl border border-line bg-card p-4 shadow-card sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><Icon name="sparkle" className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="assistant-h" className="text-[17px] font-semibold">Describe what you need</h2>
          <p className="text-[13px] text-muted">Turns a sentence into filters you can see and change. It is not a chatbot and cannot answer FTC questions.</p>
          <form onSubmit={submit} className="mt-3 flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="assistant-input">Describe the team, workshop or help request you want</label>
            <input id="assistant-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. English-speaking team to review our Java autonomous code this weekend" className="h-11 min-w-0 flex-1 rounded-lg border border-line-strong bg-card px-3 text-[15px] focus:border-ink focus:outline-none" />
            <Button type="submit" size="lg" className="h-11" disabled={!text.trim()}><Icon name="search" /> Search</Button>
          </form>
          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Examples">
            {EXAMPLES.map((e) => (
              <button key={e} type="button" onClick={() => { setText(e); run(e) }} className="rounded-full border border-line-strong px-2.5 py-0.5 text-[12.5px] text-ink-soft hover:border-ink/50 hover:text-ink">{e}</button>
            ))}
          </div>

          {intent?.unsupported && <div className="mt-3"><Notice icon="info">{intent.unsupported}</Notice></div>}

          {intent?.followUp && (
            <div className="mt-3 rounded-xl border border-line bg-paper p-3" role="status">
              <p className="text-sm font-medium">{intent.followUp.question}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {intent.followUp.options.map((o) => <Button key={o.label} variant="secondary" size="sm" onClick={() => answerFollowUp(o.skills)}>{o.label}</Button>)}
              </div>
            </div>
          )}

          {intent && !intent.followUp && !intent.unsupported && intent.understood.length > 0 && (
            <div className="mt-3 rounded-xl border border-line bg-paper p-3 text-[13.5px]" role="status">
              <p className="mb-1 font-semibold text-ink">What I understood (this search only)</p>
              <ul className="list-inside list-disc space-y-0.5 text-ink-soft">{intent.understood.map((u) => <li key={u}>{u}</li>)}</ul>
              <p className="mt-2 text-muted">These are now filters below. Remove or edit any of them. Your saved defaults have not changed.</p>
            </div>
          )}

          {noMatch && (
            <div className="mt-3"><Notice icon="info" tone="accent">{copy('No demonstration team matches all of these filters.', 'No team matches all of these filters.')} Remove a filter, try <strong>Explore beyond my preferences</strong>, or ask on the Help Board for asynchronous help.</Notice></div>
          )}
        </div>
      </div>

      <Modal
        open={Boolean(asking)}
        onClose={() => setAsking(null)}
        title="Save this to your team defaults?"
        description="You asked me to remember this. Defaults only change if you confirm."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAsking(null)}>Just this search</Button>
            <Button disabled={!proposed || proposed.summary.length === 0} onClick={() => { if (proposed) { dispatch({ type: 'updateTeam', team: { ...me, ...proposed.patch } }); notify('Team defaults updated', proposed.summary.join(' · ')) } setAsking(null) }}>Save as defaults</Button>
          </>
        }
      >
        {proposed && proposed.summary.length > 0 ? (
          <ul className="list-inside list-disc space-y-1 text-sm text-ink-soft">{proposed.summary.map((s) => <li key={s}>{s}</li>)}</ul>
        ) : (
          <p className="text-sm text-muted">Nothing in this search would change your saved defaults.</p>
        )}
      </Modal>
    </section>
  )
}
