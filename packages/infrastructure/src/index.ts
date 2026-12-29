// Infrastructure package — adapters for all external systems.
//
// THIS IS THE ONLY PACKAGE ALLOWED TO IMPORT:
//   drizzle-orm, postgres, @supabase/supabase-js
//
// Structure:
//   database/       — Drizzle client, schema, repository implementations
//   auth/           — Supabase Auth adapter
//   storage/        — Supabase Storage adapter
//   observability/  — OpenTelemetry and error tracking ports

export { CpfCipher, cpfDigits } from './crypto/cpf-cipher'
export type { CpfCipherKeys } from './crypto/cpf-cipher'
export { createDatabase, pingDatabase } from './database/client'
export { createSelfHealingPool, trackLazyQuery } from './database/self-healing-pool'
export type { Database, DatabaseConfig } from './database/client'
export type { ErrorTracker, Logger, ObservabilityConfig } from './observability/ports'

// Auth
export { SupabaseAuthAdapter } from './auth/supabase-auth.adapter'
export type { SupabaseAuthConfig } from './auth/supabase-auth.adapter'

// Storage
export { SupabaseStorageAdapter } from './storage/supabase-storage.adapter'
export type { SupabaseStorageConfig } from './storage/supabase-storage.adapter'

// Database schema
export * from './database/schema'

// Repositories
export { DrizzleMembershipRepository } from './database/repositories/drizzle-membership.repository'
export { DrizzleOrganizationRepository } from './database/repositories/drizzle-organization.repository'
export { DrizzleOrganizationDeletionRepository } from './database/repositories/drizzle-organization-deletion.repository'
export { DrizzleLeadRepository } from './database/repositories/drizzle-lead.repository'
export { DrizzleLeadProposalRepository } from './database/repositories/drizzle-lead-proposal.repository'
export { DrizzleUserRepository } from './database/repositories/drizzle-user.repository'
export { DrizzleFunnelRepository } from './database/repositories/drizzle-funnel.repository'
export { DrizzleTaskRepository } from './database/repositories/drizzle-task.repository'
export { DrizzleActivityLogRepository } from './database/repositories/drizzle-activity-log.repository'
export { DrizzleNotificationRepository } from './database/repositories/drizzle-notification.repository'
export { DrizzleApiKeyRepository } from './database/repositories/drizzle-api-key.repository'
export { DrizzleLeadQueueRepository } from './database/repositories/drizzle-lead-queue.repository'
export { DrizzleStreakRepository } from './database/repositories/drizzle-streak.repository'
export { DrizzleLeadAdhesionRepository } from './database/repositories/drizzle-lead-adhesion.repository'
export { DrizzleAchievementsRepository } from './database/repositories/drizzle-achievements.repository'
export { DrizzleLeadChecklistRepository } from './database/repositories/drizzle-lead-checklist.repository'
export { DrizzlePostSalePaymentRepository } from './database/repositories/drizzle-post-sale-payment.repository'
export { DrizzleEngagementRepository } from './database/repositories/drizzle-engagement.repository'
export { DrizzleManagementDashboardRepository } from './database/repositories/drizzle-management-dashboard.repository'
export { DrizzleChatRepository } from './database/repositories/drizzle-chat.repository'
export { DrizzleAdministratorRepository } from './database/repositories/drizzle-administrator.repository'
export { DrizzleCommissionRepository } from './database/repositories/drizzle-commission.repository'
export { ResendMailSender, buildResendPayload } from './mail/resend-mail.sender'
export type { ResendConfig } from './mail/resend-mail.sender'
export {
  DrizzlePushOutboxRepository,
  DrizzlePushSubscriptionRepository,
} from './database/repositories/drizzle-push.repository'
export { WebPushSender } from './push/web-push.sender'
export type { WebPushConfig } from './push/web-push.sender'
