import { newId, slugify } from '../../lib/id'
import { DEFAULT_LOOKING_FOR } from '../../types'
import type { Difficulty, Day, Experience, LookingFor, MeetingMode, ProgrammingEnv, Schedule, SkillId, SupportType, Team } from '../../types'

export interface ProfileDraft {
  readonly name: string
  readonly number: string
  readonly seasonsActive: number
  readonly experience: Experience
  readonly country: string
  readonly city: string
  readonly timeZone: string
  /** A time zone is only trusted once a person has confirmed it. */
  readonly timeZoneConfirmed: boolean
  readonly languages: readonly string[]
  readonly about: string
  readonly hardware: readonly string[]
  readonly programming: ProgrammingEnv
  readonly tools: readonly string[]
  readonly sdkVersion: string
  readonly libraryVersions: Readonly<Record<string, string>>
  readonly offers: readonly SkillId[]
  readonly needs: readonly SkillId[]
  readonly supportTypes: readonly SupportType[]
  readonly mode: MeetingMode
  readonly capacity: number
  readonly oneTimeHelp: boolean
  readonly workshopTopics: readonly SkillId[]
  readonly workshopLevels: readonly Difficulty[]
  readonly schedule: Schedule
  readonly lookingFor: LookingFor
  readonly contactEmail: string
  readonly coachConfirmed: boolean
  /** Sign-up acknowledgement of the Code of Conduct and Privacy Policy. Registered teams have already given it. */
  readonly policiesAccepted: boolean
}

/** Deliberately no default zone and no default weekday: a team must choose and confirm its own. */
export function emptyDraft(): ProfileDraft {
  return {
    name: '',
    number: '',
    seasonsActive: 0,
    experience: 'rookie',
    country: '',
    city: '',
    timeZone: '',
    timeZoneConfirmed: false,
    languages: [],
    about: '',
    hardware: ['REV'],
    programming: 'blocks',
    tools: [],
    sdkVersion: '',
    libraryVersions: {},
    offers: [],
    needs: [],
    supportTypes: ['one-time'],
    mode: 'remote',
    capacity: 0,
    oneTimeHelp: true,
    workshopTopics: [],
    workshopLevels: ['beginner'],
    schedule: { windows: [], exceptions: [] },
    lookingFor: DEFAULT_LOOKING_FOR,
    contactEmail: '',
    coachConfirmed: false,
    policiesAccepted: false,
  }
}

export function draftFromTeam(t: Team): ProfileDraft {
  return {
    name: t.name,
    number: t.number && /^\d+$/.test(t.number) ? t.number : '',
    seasonsActive: t.seasonsActive,
    experience: t.experience,
    country: t.country,
    city: t.city,
    timeZone: t.timeZone,
    timeZoneConfirmed: true,
    languages: t.languages,
    about: t.about,
    hardware: t.hardware,
    programming: t.programming,
    tools: t.tools,
    sdkVersion: t.sdkVersion ?? '',
    libraryVersions: t.libraryVersions,
    offers: t.offers,
    needs: t.needs,
    supportTypes: t.supportTypes,
    mode: t.mode,
    capacity: t.capacity,
    oneTimeHelp: t.oneTimeHelp,
    workshopTopics: t.workshopInterests.topics,
    workshopLevels: t.workshopInterests.levels,
    schedule: t.schedule,
    lookingFor: t.lookingFor ?? DEFAULT_LOOKING_FOR,
    contactEmail: t.contactEmail ?? '',
    coachConfirmed: t.coachConfirmed ?? false,
    policiesAccepted: true,
  }
}

function defaultAbout(d: ProfileDraft): string {
  const city = d.city.trim()
  const inCity = city ? ` in ${city}` : ''
  if (d.experience === 'rookie' && d.seasonsActive === 0) return `New FTC team${inCity}. We're learning fast and looking for teams to learn from.`
  if (d.experience === 'rookie') return `FTC team${inCity}. The team has existed for a while, but most current members are new.`
  return city ? `FTC team based in ${city}.` : 'FTC team.'
}

export function draftToTeam(d: ProfileDraft, existing?: Team, now: string = new Date().toISOString()): Team {
  const name = d.name.trim()
  const scheduleChanged = existing ? existing.timeZone !== d.timeZone || JSON.stringify(existing.schedule) !== JSON.stringify(d.schedule) : true
  const capacityChanged = existing ? existing.capacity !== d.capacity || existing.oneTimeHelp !== d.oneTimeHelp : true
  const versions = Object.fromEntries(Object.entries(d.libraryVersions).filter(([tool, v]) => d.tools.includes(tool) && v.trim()).map(([tool, v]) => [tool, v.trim()]))
  return {
    id: existing?.id ?? `${slugify(name) || 'team'}-${newId('u').slice(2, 6)}`,
    name,
    number: d.number.trim() || undefined,
    kind: existing?.kind ?? 'user',
    country: d.country,
    city: d.city.trim(),
    timeZone: d.timeZone,
    languages: d.languages,
    seasonsActive: d.seasonsActive,
    experience: d.experience,
    about: d.about.trim() || defaultAbout(d),
    offers: d.offers,
    needs: d.needs,
    hardware: d.hardware,
    programming: d.programming,
    tools: d.tools,
    sdkVersion: d.sdkVersion.trim() || undefined,
    libraryVersions: versions,
    mode: d.mode,
    schedule: d.schedule,
    capacity: d.capacity,
    oneTimeHelp: d.oneTimeHelp,
    mentoringPaused: existing?.mentoringPaused ?? false,
    supportTypes: d.supportTypes,
    workshopInterests: { topics: d.workshopTopics, levels: d.workshopLevels },
    lookingFor: d.lookingFor,
    resources: existing?.resources ?? [],
    acceptingRequests: existing?.acceptingRequests ?? true,
    contactEmail: d.contactEmail.trim(),
    coachConfirmed: d.coachConfirmed,
    placeholderProfile: false,
    lastActiveAt: now,
    availabilityConfirmedAt: scheduleChanged ? now : (existing?.availabilityConfirmedAt ?? now),
    capacityUpdatedAt: capacityChanged ? now : (existing?.capacityUpdatedAt ?? now),
  }
}

/** Schema input for a step. The schedule's windows are validated under the key "windows". */
export const schemaInput = (d: ProfileDraft): Record<string, unknown> => ({ ...d, windows: d.schedule.windows })

export type { Day }
