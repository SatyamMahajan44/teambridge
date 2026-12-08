import { useState } from 'react'
import { SKILLS } from '../../data/options'
import { newMilestone } from '../../state/season/defaults'
import { newId } from '../../lib/id'
import { isHttpUrl } from '../../lib/links'
import type { Journey, Milestone } from '../../state/season/types'
import type { SkillId, Team } from '../../types'
import { Button } from '../ui/Button'
import { SelectField, TextArea, TextField } from '../ui/Field'
import { lines } from './formValues'

export function JourneySetup({ journey, team, onSave }: { journey: Journey; team: Team; onSave: (j: Journey) => void }) {
  const [form, set] = useState(journey)
  const field = (key: 'achieved' | 'goal' | 'blocker' | 'format' | 'eventDate', value: string) => set((f) => ({ ...f, [key]: value }))
  return <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSave(form) }}>
    <p className="text-sm text-muted">Using {team.name}’s existing experience level, skills and languages. Fill in the planning details that are relevant to your team.</p>
    <TextArea label="What have you already achieved?" optional value={form.achieved} onChange={(e) => field('achieved', e.target.value)} maxLength={2000} />
    <TextField label="Next goal" optional placeholder="What do you want to do next?" value={form.goal} onChange={(e) => field('goal', e.target.value)} maxLength={120} />
    <TextArea label="What is blocking progress?" optional value={form.blocker} onChange={(e) => field('blocker', e.target.value)} maxLength={2000} />
    <div className="grid gap-3 sm:grid-cols-2">
      <SelectField label="Preferred learning format" optional value={form.format} onChange={(e) => field('format', e.target.value)}>
        {['', 'Hands-on practice', 'Written guides', 'Live workshops', 'Recorded walkthroughs', 'Team feedback'].map((format) => <option key={format} value={format}>{format || 'Flexible'}</option>)}
      </SelectField>
      <TextField label="Competition date" optional type="date" value={form.eventDate} onChange={(e) => field('eventDate', e.target.value)} />
    </div>
    <Button type="submit">Save journey plan</Button>
  </form>
}

export function MilestoneEditor({ milestone, members, onSave }: { milestone?: Milestone; members: readonly { id: string; name: string }[]; onSave: (m: Milestone) => void }) {
  const [form, set] = useState(() => milestone ?? newMilestone(newId('milestone')))
  const [tasks, setTasks] = useState(form.tasks.join('\n'))
  const [resources, setResources] = useState(form.resources.map((r) => `${r.title} | ${r.url}`).join('\n'))
  const [error, setError] = useState('')
  const field = <K extends keyof Milestone>(key: K, value: Milestone[K]) => set((f) => ({ ...f, [key]: value }))
  const choices = members.some((m) => m.id === form.owner) || !form.owner ? members : [...members, { id: form.owner, name: 'Previously assigned member' }]
  return <form className="space-y-3" onSubmit={(e) => {
    e.preventDefault()
    if (!form.title.trim()) return setError('Enter a milestone goal.')
    const links = lines(resources).map((line) => {
      const divider = line.indexOf('|')
      return divider === -1 ? { title: line, url: line } : { title: line.slice(0, divider).trim(), url: line.slice(divider + 1).trim() }
    })
    if (links.some((r) => !r.title || !isHttpUrl(r.url)) || (form.evidence && !isHttpUrl(form.evidence))) return setError('Use complete http or https URLs for resources and evidence.')
    const checklist = [...new Set(lines(tasks))]
    const taskStatuses = Object.fromEntries(Object.entries(form.taskStatuses ?? {}).filter(([task]) => checklist.includes(task)))
    onSave({ ...form, title: form.title.trim(), tasks: checklist, taskStatuses, resources: links })
  }}>
    <TextField label="Milestone goal" required value={form.title} maxLength={120} onChange={(e) => field('title', e.target.value)} />
    <TextArea label="Why it matters" optional rows={2} value={form.why} maxLength={2000} onChange={(e) => field('why', e.target.value)} />
    <TextArea label="Suggested tasks" optional hint="One task per line." value={tasks} maxLength={4000} onChange={(e) => setTasks(e.target.value)} />
    <TextArea label="What progress might look like" optional rows={2} value={form.progress} maxLength={2000} onChange={(e) => field('progress', e.target.value)} />
    <TextArea label="Resources" optional rows={2} hint="One URL per line, or enter a label followed by | and the URL." value={resources} maxLength={4000} onChange={(e) => setResources(e.target.value)} />
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Skills for finding teams and workshops</legend>
      <div className="flex flex-wrap gap-2">{SKILLS.map((s) => <label key={s.id} className="flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-sm"><input type="checkbox" checked={form.skills.includes(s.id)} onChange={(e) => field('skills', e.target.checked ? [...form.skills, s.id] : form.skills.filter((id: SkillId) => id !== s.id))} />{s.label}</label>)}</div>
    </fieldset>
    <div className="grid gap-3 sm:grid-cols-2">
      <SelectField label="Owner" optional value={form.owner} onChange={(e) => field('owner', e.target.value)}><option value="">Unassigned</option>{choices.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</SelectField>
      <TextField label="Target date" optional type="date" value={form.due} onChange={(e) => field('due', e.target.value)} />
    </div>
    <TextArea label="Notes" optional value={form.notes} maxLength={4000} onChange={(e) => field('notes', e.target.value)} />
    <TextField label="Evidence URL" optional value={form.evidence} maxLength={500} onChange={(e) => field('evidence', e.target.value)} />
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <Button type="submit">Save milestone</Button>
  </form>
}

