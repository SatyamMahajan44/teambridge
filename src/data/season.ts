import { seedEvents } from './activity'
import type { BuildCircle, CircleForm, DesignReview, Journey, Milestone, ReviewForm, SeasonState, TopicRequest } from '../state/season/types'

const FTC_DOCS = { title: 'Official FTC control system and programming documentation', url: 'https://ftc-docs.firstinspires.org/en/latest/' }
const FTC_SEASON = { title: 'Current official FIRST Tech Challenge season materials', url: 'https://ftc-resources.firstinspires.org/ftc/game' }
const FTC_CHECKLIST = { title: 'Official FIRST team resources and inspection checklist', url: 'https://ftc-resources.firstinspires.org/ftc/team' }

export const newMilestone = (id: string, title = ''): Milestone => ({
  id, title, why: '', tasks: [], progress: '', skills: [], resources: [], status: 'not-started', owner: '', due: '', notes: '', evidence: '',
})

const milestone = (id: string, title: string, why: string, tasks: string[], progress: string, skills: Milestone['skills'], resources = [FTC_DOCS]): Milestone =>
  ({ ...newMilestone(id, title), why, tasks, progress, skills, resources })

const STARTERS = [
  milestone('roles', 'Establish team roles and goals', 'Clear ownership helps the team work in parallel.', ['Agree on a first build goal', 'Choose a contact for each workstream'], 'The team can explain who owns the next decisions.', ['organization']),
  milestone('control', 'Set up the control system', 'A repeatable setup makes faults easier to isolate.', ['Follow the official control system guide', 'Connect the Driver Station and verify the robot configuration'], 'The team can reproduce a successful connection.', ['basics', 'electronics']),
  milestone('motor', 'Configure and test a motor', 'A small bench test isolates wiring and naming problems.', ['Verify the configured motor name and port', 'Test one motor at low power with the robot secured'], 'The team can repeat the test and explain the result.', ['basics', 'electronics']),
  milestone('drive', 'Get our robot driving reliably', 'A repeatable drivetrain gives you a baseline for mechanisms and autonomous.', ['Check the hardware map and motor directions with the robot secured', 'Test each side at low power before trying a straight drive', 'Repeat the same short run and log drift or disconnects'], 'Multiple comparable runs show what is consistent and what still needs work.', ['basics', 'electronics', 'java', 'blocks']),
  milestone('mechanism', 'Build and test a basic mechanism', 'A simple prototype helps validate a design before committing build time.', ['Choose one job for the mechanism', 'Try a repeatable test with and without load'], 'You have observations that support your next design decision.', ['mechanical', 'cad']),
  milestone('auto', 'Create a simple autonomous routine', 'A short repeatable routine is a starting point for tuning.', ['Pick one movement', 'Repeat it from the same starting pose and compare outcomes'], 'The team can explain the range of observed outcomes.', ['autonomous', 'java', 'blocks']),
  milestone('testing', 'Improve reliability through testing', 'Repeatable trials reveal intermittent faults.', ['Log repetitions and failures', 'Change one variable, then repeat the trial'], 'A teammate can reproduce the test and compare results.', ['mechanical', 'electronics', 'strategy']),
  milestone('inspection', 'Understand inspection requirements', 'Early reading leaves time to ask questions and address issues.', ['Find the current official competition manual and checklist', 'Assign a teammate to track open questions'], 'The team can point to the current official documents it used.', ['organization'], [FTC_SEASON, FTC_CHECKLIST]),
  milestone('document', 'Document engineering decisions', 'A design record helps teammates understand why options changed.', ['Record one decision, the alternatives, and the evidence'], 'A teammate can follow the reasoning later.', ['documentation']),
  milestone('explain', 'Practise explaining the robot and team work', 'Explaining a decision exposes gaps in shared understanding.', ['Take turns explaining one technical decision', 'Ask a teammate for a clarifying question'], 'Several teammates can explain the work in their own words.', ['organization', 'documentation']),
  milestone('event', 'Prepare for an event', 'A team-owned plan makes event logistics easier to coordinate.', ['Confirm the event details with the organizer', 'Review current official materials and assign preparation tasks'], 'The team knows what it needs to check and who will check it.', ['organization', 'strategy'], [FTC_SEASON]),
  milestone('reflect', 'Reflect and hand over knowledge', 'Future teammates can build on evidence and avoid repeating experiments.', ['Save key decisions and tests', 'Record what to try next season'], 'A new teammate can pick up one open task.', ['documentation', 'organization']),
]

export const emptyJourney = (teamId: string, useStarters = true): Journey => ({
  teamId, achieved: '', goal: '', blocker: '', format: '', eventDate: '', focus: '', milestones: useStarters ? STARTERS.map((m) => ({ ...m })) : [],
})

export const emptyReview = (language: string): ReviewForm => ({
  title: '', category: 'mechanical', question: '', goal: '', approach: '', constraints: '', alternatives: '', tests: '',
  observations: '', season: '', versions: '', links: [], attachments: [], due: '', language, visibility: 'public',
})

export const DEFAULT_AGENDA = [
  'What did each team achieve?', 'Where is each team stuck?', 'What can teams help one another with?', 'What will each team try before the next meeting?',
].join('\n')

export const emptyCircle = (zone: string, languages: readonly string[]): CircleForm => ({
  name: '', purpose: '', type: 'mixed', topics: '', languages: [...languages], rhythm: { day: 'sat', time: '16:00', zone },
  format: 'remote', region: '', experience: ['rookie', 'developing', 'veteran'], capacity: 6, commitment: '', joining: 'open',
})

export const DEMAND_EVENT_ID = 'ev-driving-basics'
const TOPIC_ID = 'topic-driving-basics'

export function seasonEvents(now: Date): ReturnType<typeof seedEvents> {
  const original = seedEvents(now)
  const base = original.find((e) => e.id === 'ev-first-auto')!
  return [...original, {
    ...base, id: DEMAND_EVENT_ID, topicRequestId: TOPIC_ID, topic: 'Get your first drivetrain moving',
    description: 'A beginner demo workshop on motor mapping, direction checks and repeatable driving tests.',
    startsAt: new Date(now.getTime() + 8 * 86_400_000).toISOString(), hostTeamId: 'deccan-drivetrain', timeZone: 'Asia/Kolkata',
    skill: 'basics', difficulty: 'beginner', baseAttendees: 0, equipment: 'A configured FTC control system and a secured test robot.',
    prerequisites: 'Bring a hardware map or a question about motor setup.', materials: [],
  }]
}

export function createSeasonSeed(now: Date): SeasonState {
  const at = new Date(now.getTime() - 86_400_000).toISOString()
  const review = (r: Partial<DesignReview> & Pick<DesignReview, 'id' | 'teamId'>): DesignReview => ({
    ...emptyReview('English'), at, status: 'open', invited: [], offers: [], feedback: [], results: [], saved: [], followers: [], ...r,
  })
  const intake = review({
    id: 'intake-double-feed', teamId: 'savanna-circuit', title: 'Intake jams on a double feed', status: 'testing',
    question: 'Which test should we run next when two objects enter together?',
    goal: 'Feed one object at a time without stalling the rollers.',
    approach: 'Two compliant rollers lead into a fixed guide.', constraints: 'Keep the existing width and motor.',
    alternatives: 'Wider spacing or a compliant guide.', tests: 'Compared two guide widths at the same speed.',
    observations: 'Single feeds were consistent. A pair could wedge under the fixed guide.',
    invited: [{ teamId: 'deccan-drivetrain', mode: 'async', at }], offers: ['deccan-drivetrain'],
    feedback: [{ id: 'intake-feedback', teamId: 'deccan-drivetrain', kind: 'feedback', at, helpful: true, body: '', structure: {
      understanding: 'Prevent double-feed stalls within the existing envelope.', tests: 'Keep roller speed fixed and alternate single feeds with paired feeds.',
      issues: 'Changing speed and guide width together would make the result hard to interpret.',
    } }],
    results: [{ id: 'intake-test', change: 'Added a removable guide shim.', suggestions: 'Used the fixed-speed, alternating feed test.', result: 'The shim reduced wedging in bench trials. Angled entries still need testing.', at }],
    followers: ['deccan-drivetrain'],
  })
  const circle = (c: Partial<BuildCircle> & Pick<BuildCircle, 'id' | 'name' | 'facilitator'>): BuildCircle => ({
    ...emptyCircle('Asia/Dubai', ['English']), members: [c.facilitator], publicMembers: [], requests: [], at, archived: false,
    agenda: DEFAULT_AGENDA, posts: [], entries: [], slots: [], ...c,
  })
  const saturday = new Date(now)
  saturday.setUTCDate(now.getUTCDate() + ((6 - now.getUTCDay() + 7) % 7 || 7))
  saturday.setUTCHours(14, 0, 0, 0)
  const startsAt = saturday.toISOString()
  const alternative = new Date(saturday.getTime() - 7_200_000).toISOString()
  const journey = { ...emptyJourney('nile-gearworks'), achieved: 'Agreed team roles and paired the Driver Station.', goal: 'Get our robot driving reliably', blocker: 'Right-side motor sometimes fails to initialize.', format: 'Hands-on practice', focus: 'drive' }
  journey.milestones = journey.milestones.map((m) => m.id === 'roles' ? { ...m, status: 'completed' } : m.id === 'drive' ? { ...m, status: 'in-progress' } : m.id === 'motor' ? { ...m, status: 'blocked', notes: journey.blocker } : m)
  const topic: TopicRequest = {
    id: TOPIC_ID, teamId: 'savanna-circuit', title: 'Get your first drivetrain moving', goal: 'Find wiring and motor configuration problems using a short, repeatable drive test.',
    difficulty: 'beginner', languages: ['English', 'Swahili'], times: 'Weekend afternoons in East Africa or South Asia', setup: 'FTC control system and a secured drivetrain', at,
    interest: [
      { teamId: 'savanna-circuit', language: 'English', timeZone: 'Africa/Nairobi', times: 'Saturday afternoon', host: false },
      { teamId: 'nile-gearworks', language: 'English', timeZone: 'Africa/Cairo', times: 'Sunday afternoon', host: false },
      { teamId: 'deccan-drivetrain', language: 'English', timeZone: 'Asia/Kolkata', times: 'Saturday evening', host: true },
    ],
  }
  return {
    reviews: [
      intake,
      review({ id: 'private-drive-code', teamId: 'deccan-drivetrain', title: 'Private autonomous state-machine review', category: 'programming', visibility: 'private', invited: [{ teamId: 'savanna-circuit', mode: 'live', at }], question: 'Where should we handle the drive timeout?', goal: 'Recover cleanly from a failed movement.', approach: 'Each movement has entry and exit conditions.' }),
      review({ id: 'mount-repeatability', teamId: 'jade-axis', title: 'Sensor mount repeatability', category: 'cad', status: 'completed', question: 'Does a locating tab make the bracket easier to reseat?', goal: 'Preserve the sensor angle after removal.', approach: 'Slotted bracket with an added locating tab.', results: [{ id: 'mount-result', change: 'Added the locating tab.', suggestions: 'Used a reference mark for repeated checks.', result: 'The bracket returned to the reference mark in five bench trials.', at }] }),
    ],
    circles: [
      circle({ id: 'rookies-across-zones', name: 'Rookies Across Time Zones', facilitator: 'savanna-circuit', type: 'rookie', purpose: 'Share one small build win, one blocker and a test to try each week.', topics: 'Control system setup, basic mechanisms, documenting tests', commitment: 'An hour every other week and one short update.', experience: ['rookie', 'developing'], members: ['savanna-circuit', 'nile-gearworks', 'deccan-drivetrain'], publicMembers: ['savanna-circuit', 'nile-gearworks', 'deccan-drivetrain'], requests: [{ teamId: 'coral-coast-robotics', kind: 'application', status: 'pending', at }], posts: [{ id: 'welcome-rookies', teamId: 'savanna-circuit', body: 'Bring one observation from your first drivetrain test.', at }] }),
      circle({ id: 'autonomous-exchange', name: 'Autonomous Exchange', facilitator: 'deccan-drivetrain', type: 'programming', purpose: 'Compare small autonomous experiments across regions.', topics: 'Odometry, controls, repeatable testing', commitment: 'A monthly meeting with a short experiment log.', members: ['deccan-drivetrain', 'mont-royal-mecanique', 'kansai-kinematics', 'savanna-circuit'], publicMembers: ['deccan-drivetrain', 'mont-royal-mecanique'], slots: [
        { id: 'auto-slot-a', startsAt, durationMinutes: 45, responses: { 'deccan-drivetrain': 'yes', 'kansai-kinematics': 'no' }, status: 'proposed', at },
        { id: 'auto-slot-b', startsAt: alternative, durationMinutes: 45, responses: {}, status: 'proposed', at },
      ] }),
    ],
    journeys: [journey],
    topics: [topic],
    followups: [{
      id: 'intake-shim-followup', teamId: 'nile-gearworks', source: { kind: 'review', id: intake.id, teamId: intake.teamId },
      adapted: 'Alternating single and paired feeds', why: 'Our feeder occasionally stopped when loaded twice.',
      tested: 'Used the same roller speed with and without a guide shim.', results: 'The shim helped with straight entries.',
      limits: 'Angled entries are still variable. We have only tested on a bench.', link: '', attachments: [], published: true, at,
    }],
  }
}
