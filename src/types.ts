import type { SeasonState } from './state/season/types'

export type SkillId =
  | 'basics'
  | 'java'
  | 'blocks'
  | 'autonomous'
  | 'vision'
  | 'cad'
  | 'mechanical'
  | 'electronics'
  | 'troubleshooting'
  | 'organization'
  | 'outreach'
  | 'documentation'
  | 'strategy'

/** Experience of the people currently on the team. Separate from how long the team has existed. */
export type Experience = 'rookie' | 'developing' | 'veteran'
export type ProgrammingEnv = 'blocks' | 'onbot-java' | 'android-studio' | 'other'
export type MeetingMode = 'remote' | 'in-person' | 'either'
export type SupportType = 'one-time' | 'recurring' | 'exchange'
export type Day = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'
export type Difficulty = 'beginner' | 'intermediate' | 'advanced'
/** Kept as an alias so older imports keep working. */
export type WorkshopLevel = Difficulty

// ───────────────────────── Availability ─────────────────────────

/** A recurring weekly window in the owner's own time zone. If `end` is not after `start` the window crosses midnight. */
export interface AvailabilityWindow {
  readonly id: string
  readonly day: Day
  /** 24-hour "HH:mm" in the owner's time zone. */
  readonly start: string
  readonly end: string
}

/** A date-specific change: a day off, or an extra window on one local date. */
export interface AvailabilityException {
  readonly id: string
  /** Local calendar date, YYYY-MM-DD, in the owner's time zone. */
  readonly date: string
  readonly kind: 'unavailable' | 'available'
  readonly start?: string
  readonly end?: string
  readonly note?: string
}

export interface Schedule {
  readonly windows: readonly AvailabilityWindow[]
  readonly exceptions: readonly AvailabilityException[]
}

// ───────────────────────── Teams ─────────────────────────

export interface Resource {
  readonly title: string
  readonly kind: string
}

export interface WorkshopInterests {
  readonly topics: readonly SkillId[]
  readonly levels: readonly Difficulty[]
}

/** Answers to "what are you looking for?" at sign-up. They preset Find Teams filters and can be changed any time. */
export interface LookingFor {
  /** Where to search: anywhere, the team's own region, or the team's own country. */
  readonly scope: 'anywhere' | 'region' | 'country'
  readonly support: SupportType | null
}

export const DEFAULT_LOOKING_FOR: LookingFor = { scope: 'anywhere', support: null }

export interface Team {
  readonly id: string
  readonly name: string
  /** Display number. Demo teams use a "D-" prefix so they can never be mistaken for real registrations. */
  readonly number?: string
  readonly kind: 'demo' | 'founding' | 'user'
  /** ISO 3166-1 alpha-2 code. */
  readonly country: string
  readonly city: string
  /** IANA time zone. Availability windows are interpreted in this zone. */
  readonly timeZone: string
  readonly languages: readonly string[]
  /** How many seasons the team has existed. Independent of members' experience. */
  readonly seasonsActive: number
  /** Experience of the students currently on the team. */
  readonly experience: Experience
  readonly about: string
  readonly offers: readonly SkillId[]
  readonly needs: readonly SkillId[]
  readonly hardware: readonly string[]
  readonly programming: ProgrammingEnv
  readonly tools: readonly string[]
  readonly sdkVersion?: string
  /** Version per library or tool name, when known. */
  readonly libraryVersions: Readonly<Record<string, string>>
  readonly mode: MeetingMode
  readonly schedule: Schedule
  /** Additional teams this team can mentor on an ongoing basis this season. */
  readonly capacity: number
  /** Can still answer a one-time question even when ongoing capacity is full. */
  readonly oneTimeHelp: boolean
  /** Pauses new ongoing mentorship without hiding the team. */
  readonly mentoringPaused: boolean
  readonly supportTypes: readonly SupportType[]
  readonly workshopInterests: WorkshopInterests
  /** Search presets chosen at sign-up. Optional: older and seed teams use the defaults. */
  readonly lookingFor?: LookingFor
  readonly resources: readonly Resource[]
  readonly acceptingRequests: boolean
  /** Private. Never rendered on public profile views. */
  readonly contactEmail?: string
  readonly coachConfirmed?: boolean
  readonly placeholderProfile?: boolean
  /** Live mode only: teams are verified by a moderator before they can contact anyone. */
  readonly verification?: 'pending' | 'verified' | 'suspended'
  readonly lastActiveAt?: string
  readonly availabilityConfirmedAt?: string
  readonly capacityUpdatedAt?: string
}

export type MemberRole = 'owner' | 'coach' | 'student-admin' | 'member'

/** Fictional workspace member. Prototype only: no authentication, no real invitations. */
export interface TeamMember {
  readonly id: string
  readonly teamId: string
  readonly displayName: string
  readonly role: MemberRole
  readonly status: 'active' | 'invited'
  readonly addedAt: string
}

// ───────────────────────── Connections ─────────────────────────

export type ConnectionStatus = 'pending' | 'declined' | 'withdrawn' | 'expired' | 'active' | 'paused' | 'completed' | 'closed'

export interface ProgressNote {
  readonly id: string
  readonly authorTeamId: string
  readonly text: string
  readonly createdAt: string
}

export interface CheckIn {
  readonly id: string
  readonly happened: 'yes' | 'no' | 'rescheduled'
  readonly workedOn: string
  readonly nextStep: string
  readonly decision: 'continue' | 'close'
  readonly createdAt: string
  readonly byTeamId?: string
}

/** An agreed or suggested action. Private actions are visible only to the creating team. */
export interface ConnectionTask {
  readonly id: string
  readonly text: string
  readonly createdByTeamId: string
  readonly ownerTeamId?: string
  /** YYYY-MM-DD */
  readonly due?: string
  readonly state: 'suggested' | 'agreed' | 'done'
  readonly private: boolean
}

export interface HistoryEntry {
  readonly id: string
  readonly at: string
  readonly status: ConnectionStatus
  readonly byTeamId?: string
  readonly note?: string
}

export interface Reminder {
  readonly id: string
  readonly at: string
  readonly byTeamId: string
}

export interface Connection {
  readonly id: string
  readonly fromTeamId: string
  readonly toTeamId: string
  readonly topic: SkillId
  readonly goal: string
  readonly supportType: SupportType
  readonly preferredTimes: string
  /** A specific time the requester proposes. The other team can say yes (it becomes confirmed) or suggest another. */
  readonly requestedTime?: { readonly startsAt: string; readonly durationMinutes: number }
  readonly intro: string
  readonly createdAt: string
  readonly status: ConnectionStatus
  /** Pending requests expire if nobody answers. */
  readonly expiresAt?: string
  readonly helpRequestId?: string
  readonly sharedGoal?: string
  readonly nextStep?: string
  readonly notes: readonly ProgressNote[]
  readonly checkIns: readonly CheckIn[]
  readonly tasks: readonly ConnectionTask[]
  readonly reminders: readonly Reminder[]
  readonly history: readonly HistoryEntry[]
  readonly closedNote?: string
}

// ───────────────────────── Meetings ─────────────────────────

export type MeetingStatus = 'proposed' | 'confirmed' | 'declined' | 'cancelled' | 'superseded'

export interface Meeting {
  readonly id: string
  readonly connectionId: string
  readonly proposedByTeamId: string
  /** UTC instant. */
  readonly startsAt: string
  readonly durationMinutes: number
  readonly link?: string
  readonly note?: string
  readonly status: MeetingStatus
  readonly createdAt: string
  readonly respondedAt?: string
  /** Set when a counter-proposal or reschedule replaced this meeting. */
  readonly supersededBy?: string
  readonly replaces?: string
}

// ───────────────────────── Messaging ─────────────────────────

export type ConversationStatus = 'request' | 'active' | 'declined' | 'blocked'

export interface Conversation {
  readonly id: string
  readonly teamIds: readonly [string, string]
  readonly status: ConversationStatus
  readonly requestedBy: string
  readonly connectionId?: string
  readonly createdAt: string
  /** Remembered so that unblocking restores the conversation. */
  readonly statusBeforeBlock?: ConversationStatus
  /** Last time each team opened the conversation. Drives unread counts and read receipts. */
  readonly lastReadAt: Readonly<Record<string, string>>
  /** Teams that muted notifications for this conversation. */
  readonly mutedBy: readonly string[]
}

export interface Attachment {
  readonly id: string
  readonly name: string
  readonly size: number
  readonly mime: string
  /** Only small images are kept (as data URLs). Others show metadata only. */
  readonly previewUrl?: string
}

export interface Message {
  readonly id: string
  readonly conversationId: string
  readonly senderTeamId: string
  readonly senderRole?: MemberRole
  readonly body: string
  readonly createdAt: string
  readonly kind: 'text' | 'system'
  /** True only for messages produced by the explicit demo "simulate reply" tool. */
  readonly simulated?: boolean
  readonly attachments?: readonly Attachment[]
}

// ───────────────────────── Help Board ─────────────────────────

export type HelpCategory =
  | 'programming'
  | 'cad'
  | 'electronics'
  | 'troubleshooting'
  | 'organization'
  | 'outreach'
  | 'documentation'
  | 'rules'

export type HelpStatus = 'open' | 'in-progress' | 'resolved' | 'closed'

export interface HelpRequest {
  readonly id: string
  readonly teamId: string
  readonly title: string
  readonly category: HelpCategory
  /** Background and what the team is trying to do. */
  readonly description: string
  readonly expected?: string
  readonly actual?: string
  readonly tried: string
  readonly repoUrl?: string
  readonly errorOutput?: string
  readonly hardware?: string
  readonly environment?: string
  readonly sdkVersion?: string
  readonly libraries?: string
  readonly season?: string
  readonly supportType: SupportType | 'any'
  /** Legacy free-text technical context, still shown when present. */
  readonly context: string
  readonly language: string
  readonly availabilityNote?: string
  readonly mode: MeetingMode
  readonly createdAt: string
  readonly status: HelpStatus
  readonly acceptedResponseId?: string
  readonly resolutionSummary?: string
  /** The requester agreed to publish the solved summary publicly. */
  readonly solutionPublished?: boolean
}

export interface HelpResponse {
  readonly id: string
  readonly requestId: string
  readonly teamId: string
  readonly message: string
  readonly createdAt: string
  readonly kind: 'reply' | 'question'
  readonly helpful?: boolean
}

// ───────────────────────── Events ─────────────────────────

export type EventKind = 'hosted' | 'external'
export type EventStatus = 'pending-review' | 'changes-requested' | 'approved' | 'declined' | 'cancelled'
export type CapacityUnit = 'teams' | 'people'
export type JoiningArrangement = 'link-after-registration' | 'in-person-venue' | 'to-be-announced'

export interface ExternalInfo {
  readonly organizer: string
  readonly sourceUrl: string
  readonly registrationUrl: string
  readonly lastChecked: string
  readonly submittedByTeamId?: string
}

export interface EventChange {
  readonly id: string
  readonly at: string
  readonly type: 'rescheduled' | 'cancelled' | 'edited'
  readonly previousStartsAt?: string
  readonly note?: string
}

export interface ReviewNote {
  readonly id: string
  readonly at: string
  readonly action: 'approved' | 'declined' | 'changes-requested' | 'edited'
  readonly note?: string
}

export interface CommunityEvent {
  readonly id: string
  readonly topicRequestId?: string
  readonly kind: EventKind
  readonly status: EventStatus
  readonly topic: string
  readonly description: string
  readonly hostTeamId?: string
  readonly language: string
  readonly difficulty: Difficulty
  readonly startsAt: string
  readonly timeZone: string
  readonly durationMinutes: number
  readonly format: 'online' | 'in-person'
  readonly locationNote?: string
  readonly prerequisites: string
  readonly equipment: string
  readonly capacity: number
  readonly capacityUnit: CapacityUnit
  /** Fictional attendance from other demo teams, excluding registrations made in this browser. */
  readonly baseAttendees: number
  readonly joining: JoiningArrangement
  /** Revealed only after registration. */
  readonly joinInfo: string
  readonly materials: readonly { readonly title: string; readonly note: string }[]
  readonly skill?: SkillId
  readonly external?: ExternalInfo
  readonly changes: readonly EventChange[]
  readonly reviewNotes: readonly ReviewNote[]
  readonly createdAt: string
}

export type RegistrationStatus = 'going' | 'waitlist' | 'cancelled'

export interface Registration {
  readonly id: string
  readonly eventId: string
  readonly teamId: string
  readonly status: RegistrationStatus
  /** When capacity is counted in people. */
  readonly participants?: number
  readonly createdAt: string
}

// ───────────────────────── Moderation, notifications, preferences ─────────────────────────

export type ReportTargetKind = 'team' | 'message' | 'help-request' | 'help-reply' | 'event'

export interface Report {
  readonly id: string
  readonly reporterTeamId: string
  readonly targetKind: ReportTargetKind
  readonly targetId: string
  readonly targetTeamId: string
  readonly reason: string
  readonly details: string
  readonly createdAt: string
  readonly status: 'open' | 'dismissed' | 'actioned'
  readonly reviewNote?: string
}

export type NotificationKind =
  | 'request'
  | 'message'
  | 'meeting'
  | 'event-change'
  | 'event-cancelled'
  | 'event-review'
  | 'help'
  | 'connection'
  | 'review'
  | 'circle'
  | 'topic-workshop'

export interface AppNotification {
  readonly id: string
  readonly teamId: string
  readonly kind: NotificationKind
  readonly title: string
  readonly body: string
  /** Router path of the source record. */
  readonly href: string
  readonly createdAt: string
  readonly readAt?: string
}

export type DigestCategory = 'requests' | 'messages' | 'mentorship' | 'workshops' | 'changes' | 'saved' | 'opportunities' | 'next-actions'

export interface IndividualPrefs {
  readonly notifications: {
    readonly requests: boolean
    readonly messages: boolean
    readonly meetings: boolean
    readonly events: boolean
    readonly helpBoard: boolean
    readonly reviews?: boolean
    readonly circles?: boolean
  }
  readonly digest: {
    readonly enabled: boolean
    readonly frequency: 'daily' | 'weekly'
    /** "HH:mm" in `timeZone`. */
    readonly deliveryTime: string
    readonly timeZone: string
    readonly recipientEmail: string
    readonly categories: readonly DigestCategory[]
  }
  readonly display: {
    readonly timeFormat: '24h' | '12h'
    readonly compactLists: boolean
  }
}

export interface DigestDelivery {
  readonly id: string
  readonly teamId: string
  readonly at: string
  readonly subject: string
  readonly itemCount: number
  /** Always true in this prototype. No email is ever sent. */
  readonly simulated: true
}

export type PerAccount = Readonly<Record<string, readonly string[]>>

/** Who is signed in, in live mode. Absent in the demo. */
export interface LiveViewer {
  readonly userId: string
  readonly displayName: string
  readonly roleKind: 'coach' | 'mentor'
  readonly isModerator: boolean
  /** Team id to role, for teams this person belongs to. */
  readonly roles: Readonly<Record<string, 'owner' | 'coach' | 'mentor'>>
}

export interface DemoState {
  /** Live mode only. */
  readonly viewer?: LiveViewer
  readonly season: SeasonState
  readonly version: number
  readonly seededAt: string
  readonly activeTeamId: string
  readonly accountIds: readonly string[]
  /** Demo role switch: view the platform as an organizer instead of a team. */
  readonly organizerActive: boolean
  readonly teams: readonly Team[]
  readonly members: readonly TeamMember[]
  readonly connections: readonly Connection[]
  readonly meetings: readonly Meeting[]
  readonly conversations: readonly Conversation[]
  readonly messages: readonly Message[]
  readonly helpRequests: readonly HelpRequest[]
  readonly helpResponses: readonly HelpResponse[]
  readonly events: readonly CommunityEvent[]
  readonly registrations: readonly Registration[]
  readonly savedTeams: PerAccount
  readonly savedRequests: PerAccount
  readonly savedEvents: PerAccount
  readonly blocked: PerAccount
  readonly reports: readonly Report[]
  readonly notifications: readonly AppNotification[]
  readonly prefs: Readonly<Record<string, IndividualPrefs>>
  readonly digestLog: readonly DigestDelivery[]
}
