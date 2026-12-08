import type { Attachment, Day, Difficulty, Experience, SkillId } from '../../types'

export type ReviewCategory = 'mechanical' | 'cad' | 'programming' | 'autonomous' | 'electronics' | 'reliability'
export type ReviewStatus = 'draft' | 'open' | 'reviewing' | 'testing' | 'completed' | 'archived'

export interface ReviewForm {
  title: string
  category: ReviewCategory
  question: string
  goal: string
  approach: string
  constraints: string
  alternatives: string
  tests: string
  observations: string
  season: string
  versions: string
  links: string[]
  attachments: readonly Attachment[]
  due: string
  language: string
  visibility: 'public' | 'private'
}
export interface TeamPost {
  id: string
  teamId: string
  body: string
  at: string
  attachments?: readonly Attachment[]
}
export type FeedbackField = 'understanding' | 'questions' | 'promising' | 'issues' | 'tests' | 'tradeoffs' | 'resources'
export interface ReviewPost extends TeamPost {
  kind: 'feedback' | 'question' | 'reply'
  structure?: Partial<Record<FeedbackField, string>>
  replyTo?: string
  helpful?: boolean
}
export interface DesignReview extends ReviewForm {
  id: string
  teamId: string
  status: ReviewStatus
  at: string
  helpId?: string
  invited: { teamId: string; mode: 'async' | 'live'; at: string }[]
  offers: string[]
  feedback: ReviewPost[]
  results: { id: string; change: string; suggestions: string; result: string; at: string }[]
  saved: string[]
  followers: string[]
}

export type CircleType = 'rookie' | 'programming' | 'mechanical' | 'outreach' | 'mixed'
export interface CircleForm {
  name: string
  purpose: string
  type: CircleType
  topics: string
  languages: string[]
  rhythm: { day: Day; time: string; zone: string }
  format: 'remote' | 'in-person'
  region: string
  experience: Experience[]
  capacity: number
  commitment: string
  joining: 'open' | 'invite'
}
export interface CircleSlot {
  id: string
  startsAt: string
  durationMinutes: number
  responses: Record<string, 'yes' | 'no'>
  facilitatorId?: string
  status: 'proposed' | 'confirmed' | 'cancelled' | 'superseded'
  at: string
  replaces?: string
}
export type CircleEntryKind = 'resource' | 'progress' | 'action' | 'notes' | 'check-in' | 'review' | 'help'
export interface CircleEntry extends TeamPost {
  kind: CircleEntryKind
  link?: string
  ownerId?: string
  done?: boolean
}
export interface BuildCircle extends CircleForm {
  id: string
  facilitator: string
  /** Number of member teams, from the server; `members` lists only the teams this viewer may see. */
  memberCount?: number
  members: string[]
  publicMembers: string[]
  requests: { teamId: string; kind: 'application' | 'invitation'; status: 'pending' | 'declined' | 'accepted' | 'withdrawn'; at: string }[]
  archived: boolean
  at: string
  agenda: string
  posts: TeamPost[]
  entries: CircleEntry[]
  slots: CircleSlot[]
}

export type MilestoneStatus = 'not-started' | 'in-progress' | 'blocked' | 'completed' | 'skipped'
export interface Milestone {
  id: string
  title: string
  why: string
  tasks: string[]
  taskStatuses?: Partial<Record<string, MilestoneStatus>>
  updatedAt?: string
  progress: string
  skills: SkillId[]
  resources: { title: string; url: string }[]
  status: MilestoneStatus
  owner: string
  due: string
  notes: string
  evidence: string
}
export interface Journey {
  teamId: string
  achieved: string
  goal: string
  blocker: string
  format: string
  eventDate: string
  focus: string
  milestones: Milestone[]
}

export interface TopicInterest {
  teamId: string
  language: string
  timeZone: string
  times: string
  host: boolean
}
export interface TopicRequest {
  id: string
  teamId: string
  title: string
  goal: string
  difficulty: Difficulty
  languages: string[]
  times: string
  setup: string
  at: string
  interest: TopicInterest[]
}
export type FollowupSource =
  | { kind: 'review'; id: string; teamId: string }
  | { kind: 'feedback'; id: string; reviewId: string; teamId: string }
  | { kind: 'resource'; id: string; teamId: string; title: string }
export interface Followup {
  id: string
  teamId: string
  source: FollowupSource
  adapted: string
  why: string
  tested: string
  results: string
  limits: string
  link: string
  attachments: readonly Attachment[]
  published: boolean
  at: string
}

export interface SeasonState {
  reviews: DesignReview[]
  circles: BuildCircle[]
  journeys: Journey[]
  topics: TopicRequest[]
  followups: Followup[]
}
