import { seedEvents } from './activity'
import { DEFAULT_AGENDA, emptyCircle, emptyJourney, emptyReview } from '../../state/season/defaults'
import type { BuildCircle, DesignReview, SeasonState, TopicRequest } from '../../state/season/types'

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
