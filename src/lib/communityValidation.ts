import * as z from 'zod'

/**
 * Form checks for the Parts Bank and letters. The database functions enforce the same limits; these
 * give the person a clear message next to the field before anything is sent.
 */
const text = (label: string, min: number, max: number) =>
  z.string().trim()
    .min(min, min <= 1 ? `${label} is required.` : `${label} needs at least ${min} characters.`)
    .max(max, `${label} must be ${max} characters or fewer.`)

const whole = (label: string, min: number, max: number) =>
  z.number({ error: `Enter how many ${label}.` }).int(`Enter a whole number of ${label}.`).min(min, `Enter at least ${min}.`).max(max, `Enter ${max} or fewer.`)

const CATEGORIES = ['control', 'motors', 'structure', 'drivetrain', 'electronics', 'sensors', 'tools', 'other'] as const
const DATE = /^\d{4}-\d{2}-\d{2}$/
const IMAGE = /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/

export const statementSchema = z.object({
  funding: z.enum(['none', 'very-limited', 'limited', 'partial'], { error: 'Choose the option closest to your situation.' }),
  details: text('A short description', 20, 1500),
})

export const offerSchema = z.object({
  name: text('Part name', 3, 100),
  category: z.enum(CATEGORIES, { error: 'Choose a category.' }),
  condition: z.enum(['new', 'like-new', 'used', 'needs-repair'], { error: 'Choose the condition.' }),
  quantity: whole('parts', 1, 500),
  details: z.string().trim().max(1000, 'Keep the details to 1000 characters or fewer.'),
  handover: z.enum(['pickup', 'event', 'either'], { error: 'Choose how the parts can be handed over.' }),
})

export const needSchema = z.object({
  title: text('What you need', 3, 100),
  category: z.enum(CATEGORIES, { error: 'Choose a category.' }),
  quantity: whole('parts', 1, 100),
  purpose: text('What it is for', 10, 600),
  neededBy: z.string().refine((v) => v === '' || DATE.test(v), 'Choose a date.')
    .refine((v) => v === '' || v >= new Date().toISOString().slice(0, 10), 'Choose a date that has not passed.'),
})

export const requestSchema = (available: number) => z.object({
  quantity: whole('parts', 1, Math.max(1, available)),
  purpose: text('What the parts are for', 10, 600),
})

export const letterSchema = z.object({
  title: text('Title', 5, 120),
  body: text('Letter text', 80, 6000),
  periodStart: z.string().regex(DATE, 'Choose a start date.'),
  periodEnd: z.string().regex(DATE, 'Choose an end date.'),
}).refine((l) => l.periodStart <= l.periodEnd, { message: 'The end date cannot be before the start date.', path: ['periodEnd'] })

export const signSchema = z.object({
  name: text('Your full name', 2, 80),
  role: text('Your role', 2, 80),
  signature: z.string().regex(IMAGE, 'Draw your signature.').max(120_000, 'Draw a simpler signature.'),
  authorised: z.literal(true, { error: 'Confirm that you may sign for your team.' }),
})

/** Field name to message, for the first problem with each field. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form')
    out[key] ??= issue.message
  }
  return out
}
