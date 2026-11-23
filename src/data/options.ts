import type {
  CapacityUnit,
  Day,
  DigestCategory,
  Difficulty,
  Experience,
  HelpCategory,
  HelpStatus,
  JoiningArrangement,
  MemberRole,
  MeetingMode,
  ProgrammingEnv,
  SkillId,
  SupportType,
} from '../types'

export interface Option<T extends string> {
  readonly id: T
  readonly label: string
  readonly hint?: string
}

export const SKILLS: readonly Option<SkillId>[] = [
  { id: 'basics', label: 'Getting started', hint: 'First-season basics: building a drivable robot and understanding a match.' },
  { id: 'java', label: 'Java programming', hint: 'Writing robot code in Java (OnBot Java or Android Studio).' },
  { id: 'blocks', label: 'Blocks programming', hint: 'Drag-and-drop programming, common for first-year teams.' },
  { id: 'autonomous', label: 'Autonomous routines', hint: 'The opening period of a match where the robot runs pre-written code with no driver.' },
  { id: 'vision', label: 'Computer vision', hint: 'Using a camera to detect game elements or field markers (e.g. AprilTags).' },
  { id: 'cad', label: 'CAD', hint: 'Computer-aided design: modelling the robot in software such as Onshape before building.' },
  { id: 'mechanical', label: 'Mechanical design', hint: 'Drivetrains, lifts, intakes, and making mechanisms reliable.' },
  { id: 'electronics', label: 'Electronics & wiring', hint: 'Control Hub, motors, sensors, power distribution, and cable management.' },
  { id: 'troubleshooting', label: 'Robot troubleshooting', hint: 'Diagnosing why a robot is not behaving as expected.' },
  { id: 'organization', label: 'Team organization', hint: 'Roles, meeting plans, onboarding new members, and season planning.' },
  { id: 'outreach', label: 'Outreach & fundraising', hint: 'Community events, sponsors, and sharing STEM beyond the team.' },
  { id: 'documentation', label: 'Documentation & judging prep', hint: 'Engineering portfolio, interview practice, and explaining your design process.' },
  { id: 'strategy', label: 'Game strategy & driving', hint: 'Match strategy, scouting, and driver practice.' },
]

export const HELP_CATEGORIES: readonly Option<HelpCategory>[] = [
  { id: 'programming', label: 'Programming' },
  { id: 'cad', label: 'CAD & mechanical design' },
  { id: 'electronics', label: 'Electronics & wiring' },
  { id: 'troubleshooting', label: 'Robot troubleshooting' },
  { id: 'organization', label: 'Team organization' },
  { id: 'outreach', label: 'Outreach & fundraising' },
  { id: 'documentation', label: 'Documentation & judging prep' },
  { id: 'rules', label: 'Game rules & season questions' },
]

/** Which offered skills are relevant to each Help Board category. */
export const CATEGORY_SKILLS: Readonly<Record<HelpCategory, readonly SkillId[]>> = {
  programming: ['java', 'blocks', 'autonomous', 'vision'],
  cad: ['cad', 'mechanical'],
  electronics: ['electronics'],
  troubleshooting: ['troubleshooting', 'basics'],
  organization: ['organization'],
  outreach: ['outreach'],
  documentation: ['documentation'],
  rules: ['strategy', 'basics'],
}

export const HELP_STATUSES: readonly Option<HelpStatus>[] = [
  { id: 'open', label: 'Open' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'closed', label: 'Closed' },
]

export const EXPERIENCE: readonly Option<Experience>[] = [
  { id: 'rookie', label: 'Mostly new', hint: 'Most current students are in their first season' },
  { id: 'developing', label: 'Developing', hint: 'A mix of new and returning students' },
  { id: 'veteran', label: 'Experienced', hint: 'Most students have several seasons behind them' },
]

export const PROGRAMMING: readonly Option<ProgrammingEnv>[] = [
  { id: 'blocks', label: 'Blocks' },
  { id: 'onbot-java', label: 'OnBot Java' },
  { id: 'android-studio', label: 'Android Studio / Java' },
  { id: 'other', label: 'Other' },
]

export const HARDWARE: readonly string[] = ['REV', 'goBILDA', 'AndyMark', 'TETRIX', 'Custom / machined parts']

export const TOOLS: readonly string[] = [
  'Road Runner',
  'Pedro Pathing',
  'FTCLib',
  'VisionPortal / AprilTags',
  'EasyOpenCV',
  'Limelight',
  'Onshape',
  'Fusion',
  'SolidWorks',
]

/** Suggested languages. Teams can also add any other language by name. */
export const LANGUAGES: readonly string[] = [
  'English',
  'Arabic',
  'Spanish',
  'French',
  'Portuguese',
  'Mandarin',
  'Hindi',
  'Urdu',
  'Romanian',
  'Swahili',
  'Marathi',
  'Turkish',
  'Russian',
  'German',
  'Japanese',
  'Korean',
  'Italian',
  'Polish',
  'Dutch',
  'Indonesian',
  'Vietnamese',
  'Thai',
  'Persian',
  'Hebrew',
  'Bengali',
  'Tamil',
  'Afrikaans',
  'Filipino',
]

export const MODES: readonly Option<MeetingMode>[] = [
  { id: 'remote', label: 'Remote' },
  { id: 'in-person', label: 'In person' },
  { id: 'either', label: 'Either' },
]

export const SUPPORT_TYPES: readonly Option<SupportType>[] = [
  { id: 'one-time', label: 'One-time help', hint: 'A single session to unblock a specific problem.' },
  { id: 'recurring', label: 'Recurring mentorship', hint: 'Regular check-ins over several weeks.' },
  { id: 'exchange', label: 'Skill exchange', hint: 'Both teams teach each other something.' },
]

export const DAYS: readonly Option<Day>[] = [
  { id: 'mon', label: 'Mon' },
  { id: 'tue', label: 'Tue' },
  { id: 'wed', label: 'Wed' },
  { id: 'thu', label: 'Thu' },
  { id: 'fri', label: 'Fri' },
  { id: 'sat', label: 'Sat' },
  { id: 'sun', label: 'Sun' },
]

export const DAY_NAMES: Readonly<Record<Day, string>> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
}

export const LEVELS: readonly Option<Difficulty>[] = [
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
]

export const CAPACITY_UNITS: readonly Option<CapacityUnit>[] = [
  { id: 'teams', label: 'Teams', hint: 'Each registered team takes one place.' },
  { id: 'people', label: 'Individual people', hint: 'Teams say how many people will join.' },
]

export const JOINING: readonly Option<JoiningArrangement>[] = [
  { id: 'link-after-registration', label: 'Online link shown after registration' },
  { id: 'in-person-venue', label: 'Venue shared with registered coaches' },
  { id: 'to-be-announced', label: 'To be announced' },
]

export const MEMBER_ROLES: readonly Option<MemberRole>[] = [
  { id: 'owner', label: 'Team owner', hint: 'Manages the workspace and can transfer ownership.' },
  { id: 'coach', label: 'Coach', hint: 'Adult team lead involved in arranging mentorship.' },
  { id: 'student-admin', label: 'Student administrator', hint: 'Can edit the profile and manage connections.' },
  { id: 'member', label: 'Member', hint: 'Can read and send messages.' },
]

export const DIGEST_CATEGORIES: readonly Option<DigestCategory>[] = [
  { id: 'requests', label: 'Pending requests' },
  { id: 'messages', label: 'Unread conversations' },
  { id: 'mentorship', label: 'Mentorship sessions' },
  { id: 'workshops', label: 'Upcoming workshops' },
  { id: 'changes', label: 'Changes and cancellations' },
  { id: 'saved', label: 'Saved request updates' },
  { id: 'opportunities', label: 'New opportunities' },
  { id: 'next-actions', label: 'Suggested next actions' },
]

export const SEASONS_ACTIVE: readonly Option<string>[] = [
  { id: '0', label: 'First season' },
  { id: '1', label: '2 seasons' },
  { id: '2', label: '3 seasons' },
  { id: '3', label: '4 seasons' },
  { id: '4', label: '5+ seasons' },
]

export const WORKSHOP_TOPIC_HINT = 'Topics your team would attend or could teach.'

export const CAPACITY_OPTIONS: readonly Option<string>[] = [
  { id: '0', label: 'None this season' },
  { id: '1', label: '1 team' },
  { id: '2', label: '2 teams' },
  { id: '3', label: '3 or more' },
]

/** Fields that exist on a help request, used to show only what is relevant to a category. */
export type HelpField = 'expected' | 'actual' | 'repo' | 'error' | 'hardware' | 'environment' | 'sdk' | 'libraries' | 'season'

export const CATEGORY_FIELDS: Readonly<Record<HelpCategory, readonly HelpField[]>> = {
  programming: ['expected', 'actual', 'repo', 'error', 'hardware', 'environment', 'sdk', 'libraries', 'season'],
  cad: ['expected', 'actual', 'repo', 'hardware'],
  electronics: ['expected', 'actual', 'error', 'hardware', 'sdk'],
  troubleshooting: ['expected', 'actual', 'error', 'hardware', 'environment', 'sdk'],
  organization: [],
  outreach: [],
  documentation: ['repo'],
  rules: ['season'],
}

export const SEASON_OPTIONS: readonly string[] = ['2025-26', '2026-27', '2027-28']

/** Official sources. Community advice is never an official ruling. */
export const OFFICIAL_SOURCES: readonly { readonly label: string; readonly url: string }[] = [
  { label: 'FIRST Tech Challenge game and season information', url: 'https://www.firstinspires.org/resource-library/ftc/game-and-season-info' },
  { label: 'FIRST Tech Challenge Q&A forum', url: 'https://ftc-qa.firstinspires.org/' },
]

export function labelOf<T extends string>(options: readonly Option<T>[], id: T): string {
  return options.find((o) => o.id === id)?.label ?? id
}

export const skillLabel = (id: SkillId): string => labelOf(SKILLS, id)
