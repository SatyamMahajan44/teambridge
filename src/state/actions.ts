import type { SeasonAction } from './season/actions'
import type {
  Attachment,
  CheckIn,
  CommunityEvent,
  Connection,
  ConnectionTask,
  Conversation,
  DemoState,
  DigestDelivery,
  HelpRequest,
  HelpResponse,
  HelpStatus,
  IndividualPrefs,
  MemberRole,
  Meeting,
  Message,
  ProgressNote,
  Report,
  Team,
  TeamMember,
} from '../types'

export type WorkspaceAction =
  | { type: 'reset'; state: DemoState }
  | { type: 'tick'; now: string }
  | { type: 'switchAccount'; teamId: string }
  | { type: 'setOrganizer'; active: boolean }
  | { type: 'registerTeam'; team: Team; owner: TeamMember }
  | { type: 'updateTeam'; team: Team }
  | { type: 'confirmAvailability'; teamId: string; at: string }
  | { type: 'savePrefs'; teamId: string; prefs: IndividualPrefs }
  | { type: 'toggleSavedTeam'; teamId: string }
  | { type: 'toggleSavedRequest'; requestId: string }
  | { type: 'toggleSavedEvent'; eventId: string }
  | { type: 'toggleBlock'; teamId: string; at: string }
  | { type: 'report'; report: Report }
  | { type: 'reviewReport'; id: string; status: 'dismissed' | 'actioned'; note: string }
  | { type: 'inviteMember'; member: TeamMember }
  | { type: 'changeRole'; memberId: string; role: Exclude<MemberRole, 'owner'> }
  | { type: 'removeMember'; memberId: string }
  | { type: 'activateMember'; memberId: string }
  | { type: 'transferOwnership'; teamId: string; toMemberId: string }
  | { type: 'completeAnnualReview'; teamId: string; at: string }
  | { type: 'markNotificationRead'; id: string; at: string }
  | { type: 'markAllNotificationsRead'; teamId: string; at: string }
  | { type: 'recordDigestDelivery'; delivery: DigestDelivery }

export type ConnectionAction =
  | { type: 'requestConnection'; connection: Connection }
  | { type: 'declineConnection'; id: string; at: string }
  | { type: 'withdrawConnection'; id: string; at: string }
  | { type: 'acceptConnection'; id: string; sharedGoal: string; nextStep: string; at: string; meeting?: Meeting; confirmRequestedTime?: boolean }
  | { type: 'sendReminder'; id: string; byTeamId: string; at: string }
  | { type: 'pauseConnection'; id: string; at: string }
  | { type: 'resumeConnection'; id: string; at: string }
  | { type: 'addNote'; connectionId: string; note: ProgressNote }
  | { type: 'addCheckIn'; connectionId: string; checkIn: CheckIn; meeting?: Meeting }
  | { type: 'completeConnection'; id: string; note: string; at: string }
  | { type: 'requestRematch'; id: string; note: string; at: string }
  | { type: 'addTask'; connectionId: string; task: ConnectionTask }
  | { type: 'setTaskState'; connectionId: string; taskId: string; state: ConnectionTask['state'] }
  | { type: 'removeTask'; connectionId: string; taskId: string }
  | { type: 'proposeMeeting'; meeting: Meeting }
  | { type: 'respondMeeting'; id: string; response: 'accept' | 'decline'; byTeamId: string; at: string }
  | { type: 'counterMeeting'; id: string; byTeamId: string; meeting: Meeting; at: string }
  | { type: 'cancelMeeting'; id: string; byTeamId: string; at: string }

export type MessagingAction =
  | { type: 'startConversation'; conversation: Conversation; message: Message }
  | { type: 'respondConversation'; id: string; accept: boolean; byTeamId: string; at: string }
  | { type: 'sendMessage'; message: Message }
  | { type: 'simulateReply'; message: Message }
  | { type: 'markRead'; conversationId: string; teamId: string; at: string }
  | { type: 'toggleMute'; conversationId: string; teamId: string }

export type HelpAction =
  | { type: 'createHelpRequest'; request: HelpRequest }
  | { type: 'setHelpStatus'; id: string; status: HelpStatus }
  | { type: 'offerHelp'; response: HelpResponse; connection?: Connection }
  | { type: 'addHelpReply'; response: HelpResponse }
  | { type: 'markHelpful'; responseId: string }
  | { type: 'resolveHelp'; requestId: string; responseId?: string; summary: string; publish: boolean }
  | { type: 'setSolutionPublished'; requestId: string; publish: boolean }

export type EventAction =
  | { type: 'submitEvent'; event: CommunityEvent }
  | { type: 'reviewEvent'; id: string; action: 'approve' | 'decline' | 'request-changes' | 'edit'; note: string; at: string; edits?: Partial<Pick<CommunityEvent, 'topic' | 'description' | 'capacity' | 'difficulty' | 'prerequisites' | 'equipment'>> }
  | { type: 'resubmitEvent'; id: string; edits: Partial<CommunityEvent>; at: string }
  | { type: 'rescheduleEvent'; id: string; startsAt: string; timeZone: string; note: string; at: string }
  | { type: 'cancelEvent'; id: string; note: string; at: string }
  | { type: 'registerForEvent'; id: string; eventId: string; teamId: string; participants?: number; at: string }
  | { type: 'cancelRegistration'; eventId: string; teamId: string; at: string }

export type Action = WorkspaceAction | ConnectionAction | MessagingAction | HelpAction | EventAction | SeasonAction

export type { Attachment }
