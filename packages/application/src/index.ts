// Application layer — use cases and orchestration.
//
// Allowed dependencies: @sylocrm/domain only.
// Must NOT depend on: Infrastructure, Supabase, Drizzle, React, HTTP frameworks.
// Verified by architecture tests in packages/testing/src/arch/application.test.ts.
//
// Use cases are added here as product features are implemented.
// Each use case receives repository interfaces (ports) from Domain via dependency injection.

export type { UseCase } from './ports/use-case'
export type { IAuthProvider, AuthIdentity, CreateAuthUserInput } from './ports/auth.provider'
export type { AuthenticatedContext, MembershipContext } from './auth/auth-context'
export { generateTemporaryPassword } from './auth/generate-temporary-password'
export type {
  IMembershipRepository,
  UserMembership,
  TeamMember,
  PlatformTeamMember,
  NewMembershipInput,
} from './ports/membership.repository'
export type {
  IOrganizationRepository,
  OrganizationRecord,
  OrganizationBranding,
  NewOrganizationInput,
  UpdateOrganizationInput,
} from './ports/organization.repository'
export type {
  IUserRepository,
  UserRecord,
  UpsertUserInput,
  UpdateProfileInput,
} from './ports/user.repository'
export type { IStorageProvider, UploadFileInput } from './ports/storage.provider'
export { PRIVATE_STORAGE_BUCKETS, STORAGE_BUCKETS } from './ports/storage.provider'
export type {
  IFunnelRepository,
  FunnelKind,
  FunnelRecord,
  FunnelStageRecord,
  NewFunnelInput,
  NewFunnelStageInput,
  UpdateFunnelInput,
  StageUpsertInput,
} from './ports/funnel.repository'
export type {
  ILeadRepository,
  LeadRecord,
  NewLeadInput,
  UpdateLeadInput,
  LeadScopeFilter,
  WonTotals,
  WonValueFilter,
  LeadListFilter,
  LeadListPage,
  AssignmentChange,
  AssignmentHistoryRecord,
  LeadCommentRecord,
  NewLeadCommentInput,
} from './ports/lead.repository'
export type {
  ILeadProposalRepository,
  LeadProposalRecord,
  NewLeadProposalInput,
  ProposalInstallmentRange,
  SharedLeadProposalRecord,
} from './ports/lead-proposal.repository'
export type {
  ITaskRepository,
  TaskRecord,
  NewTaskInput,
  UpdateTaskInput,
  TaskScopeFilter,
  TaskListFilter,
  TaskListPage,
  TaskCountByAssigneeFilter,
  TaskCountFilter,
  TaskStatus,
  TaskStatusFilter,
} from './ports/task.repository'

export { resolveLeadScope } from './leads/lead-scope'
export type { LeadScope } from './leads/lead-scope'
export { applyLeadVisibility } from './leads/lead-visibility'
export { ListLeadsUseCase } from './leads/list-leads.use-case'
export type { ListLeadsInput } from './leads/list-leads.use-case'
export { GetLeadUseCase } from './leads/get-lead.use-case'
export type { GetLeadInput } from './leads/get-lead.use-case'
export { CreateLeadUseCase } from './leads/create-lead.use-case'
export type { CreateLeadInput } from './leads/create-lead.use-case'
export { UpdateLeadUseCase } from './leads/update-lead.use-case'
export type { UpdateLeadUseCaseInput } from './leads/update-lead.use-case'
export { BUSINESS_TIME_ZONE, BUSINESS_UTC_OFFSET_HOURS } from './shared/business-time-zone'
export {
  OTHER_LOST_REASON,
  normalizeLostReasonList,
  resolveLostReason,
} from './leads/lost-reasons'
export {
  DeleteLeadUseCase,
  WON_LEAD_NOT_DELETABLE_CODE,
  WonLeadNotDeletableError,
} from './leads/delete-lead.use-case'
export type { DeleteLeadInput } from './leads/delete-lead.use-case'
export { GetLeadHistoryUseCase } from './leads/get-lead-history.use-case'
export type {
  GetLeadHistoryInput,
  LeadHistory,
  LeadOutcomeChange,
  LeadStageChange,
} from './leads/get-lead-history.use-case'
export { CreateLeadCommentUseCase } from './leads/create-lead-comment.use-case'
export type { CreateLeadCommentInput } from './leads/create-lead-comment.use-case'
export { DuplicateLeadUseCase } from './leads/duplicate-lead.use-case'
export type { DuplicateLeadUseCaseInput } from './leads/duplicate-lead.use-case'
export { ListLeadProposalsUseCase } from './leads/list-lead-proposals.use-case'
export type { ListLeadProposalsInput } from './leads/list-lead-proposals.use-case'
export { CreateLeadProposalUseCase } from './leads/create-lead-proposal.use-case'
export type { CreateLeadProposalInput } from './leads/create-lead-proposal.use-case'
export { DEFAULT_LEAD_QUEUE_TIMEOUT_MINUTES } from './ports/lead-queue.repository'
export type {
  ILeadQueueRepository,
  LeadOfferRecord,
  LeadOfferStatus,
  LeadQueueMember,
  LeadQueueSettings,
  NewLeadOfferInput,
} from './ports/lead-queue.repository'
export { OfferLeadToQueueUseCase } from './leads/offer-lead-to-queue.use-case'
export type {
  OfferLeadToQueueInput,
  OfferLeadToQueueOutput,
  OfferLeadToQueueStatus,
} from './leads/offer-lead-to-queue.use-case'
export { ProcessExpiredLeadOffersUseCase } from './leads/process-expired-lead-offers.use-case'
export { RespondLeadOfferUseCase } from './leads/respond-lead-offer.use-case'
export type {
  RespondLeadOfferInput,
  RespondLeadOfferOutput,
} from './leads/respond-lead-offer.use-case'
export { ListMyLeadOffersUseCase } from './leads/list-my-lead-offers.use-case'
export type { MyLeadOffer } from './leads/list-my-lead-offers.use-case'
export {
  GetLeadQueueUseCase,
  LEAD_QUEUE_TIMEOUT_LIMITS,
  UpdateLeadQueueSettingsUseCase,
} from './leads/lead-queue-settings.use-case'
export type { LeadQueueOverview } from './leads/lead-queue-settings.use-case'
export {
  ADHESION_DOCUMENT_KINDS,
  ADHESION_DOCUMENT_NAME_MAX,
  LEGACY_DOCUMENT_LABELS,
  MAX_ADHESION_QUOTAS,
  MAX_INSTALLMENT_TIERS,
} from './ports/lead-adhesion.repository'
export type {
  AdhesionDocumentKind,
  InstallmentTier,
  ILeadAdhesionRepository,
  LeadAdhesionDocumentRecord,
  AdhesionQuotaFields,
  LeadAdhesionFields,
  LeadAdhesionRecord,
} from './ports/lead-adhesion.repository'
export {
  ADHESION_DOCUMENT_LINK_SECONDS,
  ADHESION_DOCUMENT_MAX_BYTES,
  ADHESION_DOCUMENT_TYPES,
  DeleteAdhesionDocumentUseCase,
  GetLeadAdhesionUseCase,
  ListAdhesionDocumentsUseCase,
  RenameAdhesionDocumentUseCase,
  SaveLeadAdhesionUseCase,
  UploadAdhesionDocumentUseCase,
} from './leads/lead-adhesion.use-cases'
export type {
  AdhesionDocumentWithLink,
  DeleteAdhesionDocumentInput,
  AdhesionQuotaView,
  GetLeadAdhesionOutput,
  LeadAdhesionView,
  RenameAdhesionDocumentInput,
  SaveLeadAdhesionInput,
  UploadAdhesionDocumentInput,
} from './leads/lead-adhesion.use-cases'
export { ShareLeadProposalUseCase } from './leads/share-lead-proposal.use-case'
export type {
  ShareLeadProposalInput,
  ShareLeadProposalOutput,
} from './leads/share-lead-proposal.use-case'
export {
  VIEW_NOTIFICATION_COOLDOWN_MS,
  ViewSharedProposalUseCase,
} from './leads/view-shared-proposal.use-case'
export type {
  SharedProposalView,
  ViewSharedProposalInput,
} from './leads/view-shared-proposal.use-case'

export { ListTasksUseCase } from './tasks/list-tasks.use-case'
export type { ListTasksInput } from './tasks/list-tasks.use-case'
export { CreateTaskUseCase } from './tasks/create-task.use-case'
export type { CreateTaskInput } from './tasks/create-task.use-case'
export { UpdateTaskUseCase } from './tasks/update-task.use-case'
export type { UpdateTaskUseCaseInput } from './tasks/update-task.use-case'
export { DeleteTaskUseCase } from './tasks/delete-task.use-case'
export type { DeleteTaskInput } from './tasks/delete-task.use-case'
export { ClaimTaskUseCase } from './tasks/claim-task.use-case'
export type { ClaimTaskInput, ClaimTaskResult } from './tasks/claim-task.use-case'
export { resolveTaskScope } from './tasks/task-scope'

export { ListFunnelsUseCase } from './funnels/list-funnels.use-case'
export type { ListFunnelsInput } from './funnels/list-funnels.use-case'
export { CreateFunnelUseCase } from './funnels/create-funnel.use-case'
export { DEFAULT_FUNNEL_NAME, DEFAULT_FUNNEL_STAGES } from './funnels/default-funnel'
export {
  BACKOFFICE_FUNNEL_NAME,
  BACKOFFICE_FUNNEL_STAGES,
  POST_SALE_FUNNEL_NAME,
  POST_SALE_FUNNEL_STAGES,
  assertCanChangeLeadsInFunnel,
  ensureSystemFunnel,
  canDeactivateFunnel,
  winTargetFunnel,
  INACTIVE_FUNNEL_MESSAGE,
  nextFunnelKindOnWin,
} from './funnels/system-funnels'
export { isSalesFunnelKind } from './ports/funnel.repository'
export type { CreateFunnelInput } from './funnels/create-funnel.use-case'
export { UpdateFunnelUseCase } from './funnels/update-funnel.use-case'
export type { UpdateFunnelUseCaseInput } from './funnels/update-funnel.use-case'
export { DeleteFunnelUseCase } from './funnels/delete-funnel.use-case'
export type { DeleteFunnelInput } from './funnels/delete-funnel.use-case'

export { CreateRepresentationUseCase } from './organizations/create-representation.use-case'
export type {
  CreateRepresentationInput,
  CreateRepresentationOutput,
} from './organizations/create-representation.use-case'

export {
  findNetworkRepresentationIds,
  findOrganizationNetwork,
} from './organizations/network'
export type {
  NetworkMaster,
  NetworkRepresentation,
  OrganizationNetwork,
} from './organizations/network'
export { SetRepresentationMasterUseCase } from './organizations/set-representation-master.use-case'
export type { SetRepresentationMasterInput } from './organizations/set-representation-master.use-case'

export { CreatePlatformUserUseCase } from './organizations/create-platform-user.use-case'
export type {
  CreatePlatformUserInput,
  CreatePlatformUserOutput,
} from './organizations/create-platform-user.use-case'

export { DeletePlatformUserUseCase } from './organizations/delete-platform-user.use-case'
export { DeleteOrganizationUseCase } from './organizations/delete-organization.use-case'
export type {
  DeleteOrganizationInput,
  DeleteOrganizationOutput,
} from './organizations/delete-organization.use-case'
export type {
  DeletedOrganizationData,
  IOrganizationDeletionRepository,
} from './ports/organization-deletion.repository'
export type { DeletePlatformUserInput } from './organizations/delete-platform-user.use-case'

export { InviteTeamMemberUseCase } from './team/invite-team-member.use-case'
export type {
  InviteTeamMemberInput,
  InviteTeamMemberOutput,
} from './team/invite-team-member.use-case'

export { RemoveTeamMemberUseCase } from './team/remove-team-member.use-case'
export type { RemoveTeamMemberInput } from './team/remove-team-member.use-case'

export { ReactivateTeamMemberUseCase } from './team/reactivate-team-member.use-case'
export type { ReactivateTeamMemberInput } from './team/reactivate-team-member.use-case'

export { GetSalesGoalsSummaryUseCase } from './team/get-sales-goals-summary.use-case'
export type {
  GetSalesGoalsSummaryInput,
  PersonalGoalProgress,
  SalesGoalProgress,
  SalesGoalsSummary,
} from './team/get-sales-goals-summary.use-case'

export { UpdateMyPersonalGoalUseCase } from './team/update-my-personal-goal.use-case'
export type { UpdateMyPersonalGoalInput } from './team/update-my-personal-goal.use-case'

export { UpdateTeamMemberSalesGoalUseCase } from './team/update-team-member-sales-goal.use-case'
export type { UpdateTeamMemberSalesGoalInput } from './team/update-team-member-sales-goal.use-case'

export { UpdateTeamMemberTierUseCase } from './team/update-team-member-tier.use-case'
export { UpdateTeamMemberSectorsUseCase } from './team/update-team-member-sectors.use-case'
export { UpdateTeamMemberSupervisorUseCase } from './team/update-team-member-supervisor.use-case'
export type { UpdateTeamMemberSupervisorInput } from './team/update-team-member-supervisor.use-case'
export { UpdateTeamMemberRoleUseCase } from './team/update-team-member-role.use-case'
export type { UpdateTeamMemberRoleInput } from './team/update-team-member-role.use-case'
export type { UpdateTeamMemberTierInput } from './team/update-team-member-tier.use-case'

export { NO_OP_ACTIVITY_LOG } from './ports/activity-log.repository'
export type {
  ActivityAction,
  ActivityActor,
  ActivityEntityType,
  ActivityListFilter,
  ActivityListPage,
  ActivityMetadata,
  ActivityRecord,
  IActivityLogRepository,
  NewActivityEntry,
} from './ports/activity-log.repository'

export { NO_OP_NOTIFICATIONS } from './ports/notification.repository'
export type {
  INotificationRepository,
  NewNotification,
  NotificationActor,
  NotificationList,
  NotificationMetadata,
  NotificationRecipient,
  NotificationRecord,
  NotificationTask,
  NotificationType,
  TaskReminderOptions,
} from './ports/notification.repository'
export {
  ListNotificationsUseCase,
  TASK_DUE_SOON_WINDOW_MS,
} from './notifications/list-notifications.use-case'
export type { ListNotificationsInput } from './notifications/list-notifications.use-case'
export {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_TYPES,
  resolveNotificationPreferences,
} from './notifications/notification-preferences'
export type { NotificationPreferences } from './notifications/notification-preferences'
export type {
  IPushActionTokens,
  IPushOutboxRepository,
  IPushSender,
  IPushSubscriptionRepository,
  PendingPush,
  PushMessage,
  PushOfferClaims,
  PushOfferResponse,
  PushSendResult,
  PushSubscriptionKeys,
  PushSubscriptionRecord,
} from './ports/push.ports'
export {
  DispatchPushNotificationsUseCase,
  PUSH_MAX_AGE_MS,
} from './notifications/dispatch-push-notifications.use-case'
export type {
  DispatchPushInput,
  DispatchPushResult,
  PushFailure,
} from './notifications/dispatch-push-notifications.use-case'
export { buildPushMessage, formatPushDate } from './notifications/push-message'
export type { ApiKeyRecord, IApiKeyRepository, NewApiKeyInput } from './ports/api-key.repository'
export {
  CreateWebhookLeadUseCase,
  WEBHOOK_DEFAULT_SEGMENT,
  WEBHOOK_DEFAULT_SOURCE,
} from './leads/create-webhook-lead.use-case'
export type {
  CreateWebhookLeadInput,
  CreateWebhookLeadOutput,
} from './leads/create-webhook-lead.use-case'

export type { IStreakRepository } from './ports/streak.repository'
export {
  GetMyStreakUseCase,
  STREAK_ACTIONS,
  brasiliaDateKey,
  computeStreak,
} from './dashboard/get-my-streak.use-case'
export type { MyStreak, StreakDayStatus } from './dashboard/get-my-streak.use-case'
export { GetActivityRankingUseCase } from './dashboard/get-activity-ranking.use-case'
export type {
  ActivityRanking,
  ActivityRankingEntry,
  GetActivityRankingInput,
} from './dashboard/get-activity-ranking.use-case'
export {
  MAX_CUSTOM_PERIOD_DAYS,
  PERIOD_PRESETS,
  PERIOD_TIME_ZONE,
  countBusinessDays,
  parseLocalDate,
  remainingBusinessDays,
  resolvePeriod,
} from './shared/period'
export type { PeriodPreset, PeriodSelection, ResolvedPeriod } from './shared/period'
export {
  GetManagementDashboardUseCase,
  STALE_DAYS,
} from './dashboard/get-management-dashboard.use-case'
export {
  ADM_STALE_DAYS,
  GetBackofficeDashboardUseCase,
  buildBackofficeSummary,
} from './dashboard/backoffice-summary'
export type {
  BackofficeCard,
  BackofficeStageMetrics,
  BackofficeSummary,
} from './dashboard/backoffice-summary'
export {
  GetMasterDashboardUseCase,
  GetMasterRepresentationDashboardUseCase,
} from './dashboard/get-master-dashboard.use-case'
export type {
  GetMasterDashboardInput,
  GetMasterRepresentationDashboardInput,
  MasterDashboard,
  NetworkSeller,
  RepresentationPerformance,
} from './dashboard/get-master-dashboard.use-case'
export type {
  DashboardDiagnostics,
  DashboardScopeKind,
  DayActions,
  FunnelStageMetrics,
  GoalGap,
  GetManagementDashboardInput,
  ManagementDashboard,
  ManagementPeriod,
  PerformanceMetrics,
  PeriodComparison,
  PeriodDeltas,
  PeriodNumbers,
  SellerPerformance,
  SupervisorPerformance,
} from './dashboard/get-management-dashboard.use-case'
export type {
  ActivityRow,
  AssigneePeriodStats,
  FirstResponseRow,
  IManagementDashboardRepository,
  LostReasonRow,
  OpenLeadSnapshot,
  PendingTasksRow,
  PeriodDiagnosticsRows,
  ProposalRow,
  SalesCycleRow,
} from './ports/management-dashboard.repository'
export {
  ACHIEVEMENT_XP,
  BACKOFFICE_XP_LEVELS,
  BACKOFFICE_XP_RULES,
  GetMyXpUseCase,
  XP_LEVELS,
  XP_RULES,
  levelFor,
} from './dashboard/get-my-xp.use-case'
export type { MyXp, XpItem, XpItemKey } from './dashboard/get-my-xp.use-case'
export {
  FUNNEL_CHECKLISTS,
  checklistFor,
} from './funnels/funnel-checklists'
export type { ChecklistItemDefinition } from './funnels/funnel-checklists'
export {
  GetLeadChecklistUseCase,
  ToggleLeadChecklistItemUseCase,
} from './leads/lead-checklist.use-cases'
export type {
  LeadChecklistView,
  ToggleLeadChecklistItemInput,
} from './leads/lead-checklist.use-cases'
export type { CheckedItem, ILeadChecklistRepository } from './ports/lead-checklist.repository'
export {
  AnswerInstallmentPaymentUseCase,
  GeneratePostSalePaymentTasksUseCase,
  PAYMENT_TASK_PREFIX,
  paymentTaskDay,
  paymentTaskKey,
} from './leads/post-sale-payments.use-cases'
export type { AnswerInstallmentPaymentInput } from './leads/post-sale-payments.use-cases'
export type {
  IPostSalePaymentRepository,
  NewAutoTaskInput,
  OpenAutoTask,
  PostSalePaymentLead,
} from './ports/post-sale-payment.repository'
export { GetMyAchievementsUseCase } from './dashboard/get-my-achievements.use-case'
export type {
  Achievement,
  AchievementId,
  GetMyAchievementsInput,
} from './dashboard/get-my-achievements.use-case'
export type {
  AchievementsScope,
  IAchievementsRepository,
} from './ports/achievements.repository'
export { ENGAGEMENT_DAYS, GetMyEngagementUseCase } from './dashboard/get-my-engagement.use-case'
export type {
  BackofficeEngagement,
  GetMyEngagementInput,
  MyEngagement,
  SellerEngagement,
} from './dashboard/get-my-engagement.use-case'
export type {
  BackofficeWorkCounts,
  EngagementRange,
  IEngagementRepository,
} from './ports/engagement.repository'
export { GetSalesRankingUseCase } from './dashboard/get-sales-ranking.use-case'
export type {
  GetSalesRankingInput,
  SalesRanking,
  SalesRankingEntry,
  SalesRankingPeriod,
} from './dashboard/get-sales-ranking.use-case'
export { GetMyMonthlyStatsUseCase } from './dashboard/get-my-monthly-stats.use-case'
export type {
  GetMyMonthlyStatsInput,
  MyMonthlyStats,
} from './dashboard/get-my-monthly-stats.use-case'

// Chat interno
export type {
  ChatClientLead,
  ChatConversationKind,
  ChatConversationRecord,
  ChatConversationSummary,
  ChatMessageKind,
  ChatMessageLead,
  ChatMessageRecord,
  ChatMessageTask,
  ChatUser,
  IChatRepository,
  NewChatMessage,
} from './ports/chat.repository'
export {
  CHAT_MESSAGE_MAX_LENGTH,
  ChatUseCases,
  directKeyFor,
  isLeadInScope,
} from './chat/chat.use-cases'
export type { CreateChatTaskInput } from './chat/chat.use-cases'

// Administradoras de consórcio
export type {
  AdministratorInput,
  AdministratorRecord,
  IAdministratorRepository,
} from './ports/administrator.repository'
export {
  AdministratorUseCases,
  MAX_ADMINISTRATOR_EMAILS,
  normalizeAdministrator,
} from './administrators/administrator.use-cases'

// Envio da ficha de adesão pelo próprio CRM (Resend)
export type { IMailSender, MailAttachment, OutgoingMail } from './ports/mail.ports'
export {
  MAIL_MAX_ATTACHMENTS_BYTES,
  SendAdhesionEmailUseCase,
  senderDisplayName,
  type SendAdhesionEmailInput,
  type SendAdhesionEmailResult,
} from './leads/send-adhesion-email.use-case'

export { COMMISSION_KINDS, COMMISSION_STATUSES } from './ports/commission.repository'
export type {
  CommissionChanges,
  CommissionFilter,
  CommissionKind,
  CommissionRecord,
  CommissionSeller,
  CommissionStatus,
  ICommissionRepository,
  NewCommission,
} from './ports/commission.repository'
export {
  ListCommissionsUseCase,
  NotifyCommissionsDueUseCase,
  UpdateCommissionUseCase,
} from './commissions/commission.use-cases'
export type {
  CommissionList,
  CommissionOrganization,
  CommissionTotals,
  CommissionView,
  ListCommissionsInput,
  UpdateCommissionInput,
} from './commissions/commission.use-cases'
export {
  ADHESION_INCOMPLETE_CODE,
  AdhesionIncompleteError,
  REQUIRED_QUOTA_FIELDS,
  missingAdhesionForWin,
} from './leads/adhesion-requirements'
export {
  ADHESION_FIELD_OPTIONS,
  type AdhesionFieldOption,
  isAdhesionFieldKey,
  normalizeHiddenAdhesionFields,
} from './leads/adhesion-fields'
