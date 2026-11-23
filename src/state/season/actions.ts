import type { BuildCircle, CircleEntry, CircleSlot, DesignReview, Followup, Journey, ReviewPost, ReviewStatus, TeamPost, TopicInterest, TopicRequest } from './types'

export type SeasonAction =
  | { type: 'reviewCreate'; review: DesignReview }
  | { type: 'reviewEdit'; id: string; fields: Partial<Pick<DesignReview, 'title' | 'category' | 'question' | 'goal' | 'approach' | 'constraints' | 'alternatives' | 'tests' | 'observations' | 'season' | 'versions' | 'links' | 'attachments' | 'due' | 'language' | 'visibility'>> }
  | { type: 'reviewStatus'; id: string; status: ReviewStatus; at: string }
  | { type: 'reviewLinkHelp'; id: string; helpId?: string }
  | { type: 'reviewInvite'; id: string; teamId: string; mode: 'async' | 'live'; at: string }
  | { type: 'reviewOffer'; id: string; at: string }
  | { type: 'reviewPost'; id: string; post: ReviewPost }
  | { type: 'reviewHelpful'; id: string; postId: string }
  | { type: 'reviewResult'; id: string; result: DesignReview['results'][number] }
  | { type: 'reviewToggle'; id: string; key: 'saved' | 'followers' }
  | { type: 'circleCreate'; circle: BuildCircle }
  | { type: 'circleEdit'; id: string; settings: Pick<BuildCircle, 'purpose' | 'topics' | 'commitment' | 'capacity' | 'joining' | 'rhythm'>; at: string }
  | { type: 'circleApply'; id: string; at: string }
  | { type: 'circleInvite'; id: string; teamId: string; at: string }
  | { type: 'circleDecide'; id: string; teamId: string; accept: boolean; at: string }
  | { type: 'circleLeave'; id: string; at: string }
  | { type: 'circleTransfer'; id: string; teamId: string; at: string }
  | { type: 'circleArchive'; id: string; at: string }
  | { type: 'circlePublic'; id: string; at: string }
  | { type: 'circleAgenda'; id: string; agenda: string; at: string }
  | { type: 'circlePost'; id: string; post: TeamPost }
  | { type: 'circleEntry'; id: string; entry: CircleEntry }
  | { type: 'circleActionDone'; id: string; entryId: string; at: string }
  | { type: 'circleSlot'; id: string; slot: CircleSlot }
  | { type: 'circleVote'; id: string; slot: string; response: 'yes' | 'no'; at: string }
  | { type: 'circleMeeting'; id: string; slot: string; status: 'confirmed' | 'cancelled'; facilitatorId?: string; at: string }
  | { type: 'journeySave'; journey: Journey }
  | { type: 'topicCreate'; topic: TopicRequest }
  | { type: 'topicInterest'; id: string; interest: Omit<TopicInterest, 'teamId'> | null; at: string }
  | { type: 'followupSave'; followup: Followup }
