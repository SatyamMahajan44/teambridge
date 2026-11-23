import type { FeedbackField } from '../../state/season/types'

export const FEEDBACK_FIELDS: Record<FeedbackField, string> = {
  understanding: 'What I understand your goal to be', questions: 'Questions or assumptions', promising: 'What appears promising',
  issues: 'Potential issues and why', tests: 'Suggested tests', tradeoffs: 'Trade-offs or alternatives', resources: 'Relevant resources',
}

