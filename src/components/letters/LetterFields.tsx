import { TextArea, TextField } from '../ui/Field'
import { Notice } from '../ui/Layout'
import { letterPeriod } from '../../lib/letterDraft'
import { placeholders } from '../../state/community/selectors'

export interface LetterDraftForm {
  readonly title: string
  readonly body: string
  readonly periodStart: string
  readonly periodEnd: string
}

const today = () => new Date().toISOString().slice(0, 10)
const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Changing the dates also updates the drafted "between … and …" wording, when the text still has it. */
function withDates(form: LetterDraftForm, periodStart: string, periodEnd: string): LetterDraftForm {
  const ok = [form.periodStart, form.periodEnd, periodStart, periodEnd].every((d) => DATE.test(d)) && periodStart <= periodEnd
  if (!ok) return { ...form, periodStart, periodEnd }
  const before = letterPeriod(form.periodStart, form.periodEnd)
  const after = letterPeriod(periodStart, periodEnd)
  const upper = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}`
  return { ...form, periodStart, periodEnd, body: form.body.split(before).join(after).split(upper(before)).join(upper(after)) }
}

/** Title, text and dates of a letter, shared by the request form and both teams' edits. */
export function LetterFields({ form, errors, onChange, voice }: {
  readonly form: LetterDraftForm
  readonly errors: Record<string, string>
  readonly onChange: (next: LetterDraftForm) => void
  readonly voice: 'requester' | 'recipient'
}) {
  const gaps = placeholders(form.body).length
  return (
    <div className="space-y-5">
      <TextField label="Title" value={form.title} maxLength={120} error={errors.title} onChange={(e) => onChange({ ...form, title: e.target.value })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="From" type="date" max={today()} value={form.periodStart} error={errors.periodStart} onChange={(e) => onChange(withDates(form, e.target.value, form.periodEnd))} />
        <TextField label="To" type="date" max={today()} value={form.periodEnd} min={form.periodStart || undefined} error={errors.periodEnd ?? (DATE.test(form.periodStart) && DATE.test(form.periodEnd) && form.periodEnd < form.periodStart ? 'The end date cannot be before the start date.' : undefined)} onChange={(e) => onChange(withDates(form, form.periodStart, e.target.value))} />
      </div>
      <TextArea label="Letter" rows={14} maxLength={6000} value={form.body} error={errors.body}
        hint={voice === 'requester'
          ? 'Written as the team you helped, who will sign it. They can change anything before signing, and must fill in the parts in [[double brackets]].'
          : 'Change anything that is not accurate. Replace every part in [[double brackets]] with your own words before signing. Leave a blank line between paragraphs.'}
        onChange={(e) => onChange({ ...form, body: e.target.value })} />
      {voice === 'recipient' && <p className="text-[13px] text-muted">Once signed, anyone with the letter’s verification code can read the full text. Leave out anything private, such as your team’s finances.</p>}
      {gaps > 0 && voice === 'recipient' && <Notice icon="edit">{gaps === 1 ? 'One part in [[double brackets]] still needs' : `${gaps} parts in [[double brackets]] still need`} your team’s own words before you can sign.</Notice>}
    </div>
  )
}
