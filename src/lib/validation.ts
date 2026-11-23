import * as z from 'zod'
import { CATEGORY_FIELDS } from '../data/options'
import type { HelpField } from '../data/options'
import { isTime } from './availability'
import { isHttpUrl } from './links'
import { isValidTimeZone } from './time'

const text = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min <= 1 ? `${label} is required.` : `${label} needs at least ${min} characters.`)
    .max(max, `${label} must be ${max} characters or fewer.`)

const optionalText = (label: string, max: number) => z.string().trim().max(max, `${label} must be ${max} characters or fewer.`)

const pickAtLeastOne = (label: string) => z.array(z.string()).min(1, `Choose at least one ${label}.`)

/** Optional http(s) link: blank is fine, anything else must be a real web address. */
const optionalUrl = (label: string) => z.string().trim().max(300).refine((v) => v === '' || isHttpUrl(v), `${label} must start with http:// or https://.`)
const requiredUrl = (label: string) => z.string().trim().min(1, `${label} is required.`).max(300).refine((v) => isHttpUrl(v), `${label} must start with http:// or https://.`)

const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date.')
const timeField = z.string().regex(/^\d{2}:\d{2}$/, 'Choose a time.')
const timeZoneField = z.string().min(1, 'Choose a time zone.').refine(isValidTimeZone, 'This is not a recognised time zone.')

export const windowSchema = z
  .object({ day: z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']), start: z.string(), end: z.string() })
  .superRefine((w, ctx) => {
    if (!isTime(w.start) || !isTime(w.end)) ctx.addIssue({ code: 'custom', message: 'Enter a start and end time.', path: ['start'] })
    else if (w.start === w.end) ctx.addIssue({ code: 'custom', message: 'Start and end cannot be the same time.', path: ['end'] })
  })

export const exceptionSchema = z
  .object({ date: dateField, kind: z.enum(['unavailable', 'available']), start: z.string().optional(), end: z.string().optional() })
  .superRefine((e, ctx) => {
    if (e.kind === 'available' && (!isTime(e.start) || !isTime(e.end) || e.start === e.end)) ctx.addIssue({ code: 'custom', message: 'Enter a start and end time for the extra window.', path: ['start'] })
  })

export const basicsSchema = z.object({
  name: text('Team name', 2, 60),
  number: z.string().trim().max(8, 'Team number must be 8 characters or fewer.').regex(/^[0-9]*$/, 'Use digits only, or leave blank if your team is still forming.'),
  seasonsActive: z.number({ message: 'Enter how many seasons the team has existed.' }).int().min(0, 'Use 0 for a first season.').max(60),
  experience: z.enum(['rookie', 'developing', 'veteran'], { message: 'Choose the experience of your current members.' }),
  country: z.string().min(2, 'Choose a country or region.'),
  city: text('City or region', 2, 60),
  timeZone: timeZoneField,
  timeZoneConfirmed: z.literal(true, { error: 'Confirm your time zone so meeting times are correct.' }),
  languages: pickAtLeastOne('language'),
})

export const setupSchema = z.object({
  hardware: z.array(z.string()),
  programming: z.enum(['blocks', 'onbot-java', 'android-studio', 'other'], { message: 'Choose a programming environment.' }),
  tools: z.array(z.string()),
  sdkVersion: optionalText('SDK version', 20),
})

export const helpSchema = z
  .object({
    offers: z.array(z.string()),
    needs: z.array(z.string()),
    supportTypes: pickAtLeastOne('type of support'),
    mode: z.enum(['remote', 'in-person', 'either']),
    windows: z.array(windowSchema).min(1, 'Add at least one availability window.'),
    capacity: z.number().int().min(0).max(3),
  })
  .refine((v) => v.offers.length + v.needs.length > 0, { message: 'Choose at least one area where you can help or need help.', path: ['needs'] })

export const lookingSchema = z.object({
  lookingFor: z.object({ scope: z.enum(['anywhere', 'region', 'country']), support: z.enum(['one-time', 'recurring', 'exchange']).nullable() }),
})

export const contactSchema = z.object({
  contactEmail: z.string().trim().email('Enter a valid team contact email.'),
  coachConfirmed: z.literal(true, { error: 'A coach or adult team lead must approve this contact.' }),
  policiesAccepted: z.literal(true, { error: 'Your coach or adult team lead must accept the Code of Conduct and Privacy Policy.' }),
})

export const connectionSchema = z.object({
  topic: z.string().min(1, 'Choose a topic.'),
  goal: text('Goal or problem', 15, 400),
  supportType: z.enum(['one-time', 'recurring', 'exchange']),
  preferredTimes: optionalText('Notes on timing', 160),
  intro: text('Introduction', 20, 600),
})

// ───────────────────────── Help Board ─────────────────────────

const has = (category: string, field: HelpField): boolean => (CATEGORY_FIELDS[category as keyof typeof CATEGORY_FIELDS] ?? []).includes(field)

export const helpRequestSchema = z
  .object({
    title: text('Title', 8, 100),
    category: z.string().min(1, 'Choose a category.'),
    description: text('Background', 20, 1200),
    expected: optionalText('Expected behaviour', 600),
    actual: optionalText('Actual behaviour', 600),
    tried: text('What you already tried', 5, 600),
    repoUrl: optionalUrl('Repository or file link'),
    errorOutput: optionalText('Error output', 3000),
    hardware: optionalText('Hardware', 200),
    environment: optionalText('Programming environment', 120),
    sdkVersion: optionalText('SDK version', 30),
    libraries: optionalText('Libraries and versions', 200),
    season: optionalText('Season', 20),
    supportType: z.enum(['one-time', 'recurring', 'exchange', 'any']),
    language: z.string().min(1, 'Choose a language.'),
    availabilityNote: optionalText('Availability', 200),
    mode: z.enum(['remote', 'in-person', 'either']),
  })
  .superRefine((v, ctx) => {
    const need = (field: HelpField, key: 'expected' | 'actual', label: string) => {
      if (has(v.category, field) && v[key].length < 5) ctx.addIssue({ code: 'custom', path: [key], message: `${label} is needed so helpers can reproduce the problem.` })
    }
    need('expected', 'expected', 'Expected behaviour')
    need('actual', 'actual', 'Actual behaviour')
    if (v.category === 'rules' && !v.season) ctx.addIssue({ code: 'custom', path: ['season'], message: 'Say which season this rules question is about.' })
  })

export const offerSchema = z.object({ message: text('Message', 15, 2000) })
export const resolutionSchema = z.object({ summary: text('Resolution summary', 20, 800) })

// ───────────────────────── Scheduling ─────────────────────────

export const acceptSchema = z.object({
  sharedGoal: text('Shared goal', 10, 300),
  nextStep: text('Agreed next step', 5, 300),
})

export const meetingSchema = z.object({
  date: dateField,
  time: timeField,
  durationMinutes: z.number().int().min(15, 'At least 15 minutes.').max(180, 'At most 3 hours.'),
  link: optionalUrl('Meeting link'),
  note: optionalText('Note', 300),
})

export const checkInSchema = z.object({
  happened: z.enum(['yes', 'no', 'rescheduled']),
  workedOn: text('What you worked on', 3, 400),
  nextStep: text('Next step', 3, 300),
  decision: z.enum(['continue', 'close']),
})

// ───────────────────────── Events ─────────────────────────

const eventBase = {
  topic: text('Topic', 5, 90),
  description: text('Description', 15, 600),
  date: dateField,
  time: timeField,
  timeZone: timeZoneField,
  durationMinutes: z.number().int().min(15, 'At least 15 minutes.').max(480, 'At most 8 hours.'),
  language: text('Language', 2, 40),
  difficulty: z.enum(['beginner', 'intermediate', 'advanced']),
  format: z.enum(['online', 'in-person']),
  locationNote: optionalText('Location', 120),
}

export const workshopSchema = z.object({
  ...eventBase,
  prerequisites: text('Prerequisites', 3, 300),
  equipment: text('Equipment or preparation', 3, 300),
  capacity: z.number().int().min(1, 'At least 1 place.').max(500, 'At most 500 places.'),
  capacityUnit: z.enum(['teams', 'people']),
  joining: z.enum(['link-after-registration', 'in-person-venue', 'to-be-announced']),
  joinInfo: optionalText('Joining details', 300),
})

export const externalEventSchema = z.object({
  ...eventBase,
  organizer: text('Original organizer', 3, 120),
  sourceUrl: requiredUrl('Source link'),
  registrationUrl: requiredUrl('Registration link'),
  lastChecked: dateField,
})

export const rescheduleSchema = z.object({ date: dateField, time: timeField, timeZone: timeZoneField, note: optionalText('Note', 300) })

// ───────────────────────── Workspace and preferences ─────────────────────────

export const inviteSchema = z.object({
  displayName: text('Name or label', 2, 40),
  role: z.enum(['coach', 'student-admin', 'member']),
})

export const digestSettingsSchema = z
  .object({
    enabled: z.boolean(),
    frequency: z.enum(['daily', 'weekly']),
    deliveryTime: timeField,
    timeZone: timeZoneField,
    recipientEmail: z.string().trim(),
    categories: z.array(z.string()),
  })
  .superRefine((d, ctx) => {
    if (d.enabled && !z.string().email().safeParse(d.recipientEmail).success) ctx.addIssue({ code: 'custom', path: ['recipientEmail'], message: 'Enter the team email that should receive the digest.' })
    if (d.enabled && d.categories.length === 0) ctx.addIssue({ code: 'custom', path: ['categories'], message: 'Choose at least one category.' })
  })

export type FieldErrors = Readonly<Record<string, string>>

/** Validates input and returns either the parsed data or a map of field → first error message. */
export function validate<T>(schema: z.ZodType<T>, input: unknown): { ok: true; data: T } | { ok: false; errors: FieldErrors } {
  const result = schema.safeParse(input)
  if (result.success) return { ok: true, data: result.data }
  const errors: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_form'
    if (!errors[key]) errors[key] = issue.message
  }
  return { ok: false, errors }
}
