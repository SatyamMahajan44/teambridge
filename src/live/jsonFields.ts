import * as z from 'zod'
import { exceptionSchema, windowSchema } from '../lib/validation'

/** JSON columns are user-controlled input, even after row-level security authorizes a row. */
const s = z.string()
export const stringMap = z.record(s, s)
export const resource = z.object({ title: s, kind: s })
export const schedule = z.object({
  windows: z.array(windowSchema.safeExtend({ id: s })),
  exceptions: z.array(exceptionSchema.safeExtend({ id: s, note: s.optional() })),
})
export const interests = z.object({
  topics: z.array(s),
  levels: z.array(z.enum(['beginner', 'intermediate', 'advanced'])),
})
export const lookingFor = z.object({
  scope: z.enum(['anywhere', 'region', 'country']),
  support: z.enum(['one-time', 'recurring', 'exchange']).nullable(),
})
const instant = s.refine((v) => Number.isFinite(Date.parse(v)))
export const requestedTime = z.object({ startsAt: instant, durationMinutes: z.number().int().min(15).max(480) })
export const note = z.object({ id: s, authorTeamId: s, text: s, createdAt: instant })
export const checkIn = z.object({
  id: s, happened: z.enum(['yes', 'no', 'rescheduled']), workedOn: s, nextStep: s,
  decision: z.enum(['continue', 'close']), createdAt: instant, byTeamId: s.optional(),
})
export const task = z.object({
  id: s, text: s, createdByTeamId: s, ownerTeamId: s.optional(), due: s.optional(),
  state: z.enum(['suggested', 'agreed', 'done']), private: z.boolean(),
})
export const reminder = z.object({ id: s, at: instant, byTeamId: s })
export const history = z.object({
  id: s, at: instant,
  status: z.enum(['pending', 'declined', 'withdrawn', 'expired', 'active', 'paused', 'completed', 'closed']),
  byTeamId: s.optional(), note: s.optional(),
})
export const attachment = z.object({
  id: s, name: s, size: z.number().nonnegative(), mime: s,
  // Never render attacker-supplied remote tracking images or arbitrary data content.
  previewUrl: s.max(210_000).regex(/^data:image\/(png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/=]+$/).optional().catch(undefined),
})

export function parseJson<T>(schema: z.ZodType<T>, value: unknown, fallback: T): T {
  const parsed = schema.safeParse(value)
  return parsed.success ? parsed.data : fallback
}

/** Keep valid items if a legacy or malicious row includes a malformed item. */
export function parseItems<T>(schema: z.ZodType<T>, value: unknown): T[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    const parsed = schema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })
}
