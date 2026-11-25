/** Starting values for new design reviews, circles and journeys, including the FTC starter milestones. */
import type { CircleForm, Journey, Milestone, ReviewForm } from './types'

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
