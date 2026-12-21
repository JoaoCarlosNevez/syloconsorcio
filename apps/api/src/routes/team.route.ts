// Rotas de equipe — listar, convidar, remover e reativar membros da
// organização ativa.
//
// GET    /team/members                    — lista TODOS os membros da
//                                            organização (qualquer status —
//                                            inclui desativados, pra
//                                            permitir reativar depois)
// POST   /team/members                    — convida um novo membro
//                                            (Supervisor ou Vendedor). Exige
//                                            user.invite; a hierarquia fina
//                                            é aplicada em
//                                            InviteTeamMemberUseCase. No
//                                            Master, só Administrativo ou
//                                            Supervisor (acompanha a rede).
// DELETE /team/members/:userId            — desativa um membro (status vira
//                                            SUSPENDED, não apaga). Exige
//                                            user.remove; a hierarquia fina
//                                            é aplicada em
//                                            RemoveTeamMemberUseCase. Super
//                                            Admin da plataforma ignora a
//                                            hierarquia.
// POST   /team/members/:userId/reactivate — reverte a desativação (status
//                                            volta pra ACTIVE). Mesma
//                                            permission e hierarquia do
//                                            DELETE.
// PATCH  /team/members/:userId            — define a meta de vendas do
//                                            membro (valor de crédito, em
//                                            centavos; null limpa). Exige
//                                            team.goal_update; hierarquia
//                                            fina em
//                                            UpdateTeamMemberSalesGoalUseCase.
// PUT    /team/members/:userId/tier       — define a patente do membro
//                                            (bronze → diamante). Exige
//                                            team.tier_update; hierarquia
//                                            fina em
//                                            UpdateTeamMemberTierUseCase.
// PUT    /team/members/:userId/sectors    — define os setores do membro
//                                            (vendas/adm/pos_venda). Exige
//                                            team.role_update (só Dono).
// PUT    /team/members/:userId/role       — muda o papel (Dono/Supervisor/
//                                            Vendedor). Exige team.role_update
//                                            (só Dono); regras finas em
//                                            UpdateTeamMemberRoleUseCase.
// PUT    /team/members/:userId/supervisor — liga o Vendedor a um Supervisor
//                                            (ou null). Exige team.role_update
//                                            (só Dono); regras em
//                                            UpdateTeamMemberSupervisorUseCase.
// PUT    /team/me/personal-goal           — o próprio usuário define a sua
//                                            meta pessoal (Perfil), separada
//                                            da meta da equipe. Qualquer
//                                            papel.
//
// GET    /team/goals/summary              — progresso do mês da meta pessoal
//                                            do usuário e da meta da
//                                            representação (meta da org, ou
//                                            soma das metas dos membros).
//                                            Qualquer papel.
//
// Todas rodam authMiddleware → tenantMiddleware.

import type {
  IActivityLogRepository,
  IAuthProvider,
  ILeadRepository,
  IMembershipRepository,
  IOrganizationRepository,
  IUserRepository,
} from '@sylocrm/application'
import {
  GetSalesGoalsSummaryUseCase,
  InviteTeamMemberUseCase,
  ReactivateTeamMemberUseCase,
  RemoveTeamMemberUseCase,
  UpdateMyPersonalGoalUseCase,
  UpdateTeamMemberRoleUseCase,
  UpdateTeamMemberSalesGoalUseCase,
  UpdateTeamMemberSectorsUseCase,
  UpdateTeamMemberSupervisorUseCase,
  UpdateTeamMemberTierUseCase,
} from '@sylocrm/application'
import {
  AuthorizationError,
  ConflictError,
  MEMBER_SECTORS,
  MEMBER_TIERS,
  type MemberSector,
  type MemberTier,
  OrganizationType,
  Permission,
  Role,
  ValidationError,
} from '@sylocrm/domain'
import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { createAuthMiddleware } from '../middleware/auth.middleware'
import { requirePermission } from '../middleware/permission.middleware'
import { createTenantMiddleware } from '../middleware/tenant.middleware'

interface TeamRouteOptions {
  authProvider: IAuthProvider
  userRepository: IUserRepository
  membershipRepository: IMembershipRepository
  organizationRepository: IOrganizationRepository
  leadRepository: ILeadRepository
  activityLogRepository: IActivityLogRepository
}

const INVITABLE_ROLES = [Role.MANAGER, Role.BACKOFFICE, Role.SELLER] as const
const MASTER_INVITABLE_ROLES: ReadonlySet<Role> = new Set([Role.MANAGER, Role.BACKOFFICE])

const inviteMemberSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  role: z.enum(INVITABLE_ROLES),
})

const updateMemberSchema = z.object({
  salesGoalCents: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable(),
})

const updateMemberSupervisorSchema = z.object({
  supervisorUserId: z.string().uuid().nullable(),
})

const updateMemberRoleSchema = z.object({
  role: z.enum([Role.ADMIN, Role.MANAGER, Role.BACKOFFICE, Role.SELLER]),
})

const updateMemberSectorsSchema = z.object({
  sectors: z.array(z.enum(MEMBER_SECTORS as [MemberSector, ...MemberSector[]])).max(3),
})

const updateMemberTierSchema = z.object({
  // null = "Sem nível".
  tier: z.enum(MEMBER_TIERS as [MemberTier, ...MemberTier[]]).nullable(),
})

const updatePersonalGoalSchema = z.object({
  personalGoalCents: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable(),
})

export const teamRoute: FastifyPluginAsync<TeamRouteOptions> = async (fastify, options) => {
  const authMiddleware = createAuthMiddleware(options.authProvider)
  const tenantMiddleware = createTenantMiddleware(
    options.membershipRepository,
    options.userRepository,
    options.organizationRepository,
  )

  const inviteTeamMember = new InviteTeamMemberUseCase(
    options.authProvider,
    options.userRepository,
    options.membershipRepository,
    options.activityLogRepository,
  )

  const removeTeamMember = new RemoveTeamMemberUseCase(
    options.membershipRepository,
    options.activityLogRepository,
  )
  const reactivateTeamMember = new ReactivateTeamMemberUseCase(
    options.membershipRepository,
    options.activityLogRepository,
  )
  const updateSalesGoal = new UpdateTeamMemberSalesGoalUseCase(
    options.membershipRepository,
    options.activityLogRepository,
  )
  const updateSectors = new UpdateTeamMemberSectorsUseCase(
    options.membershipRepository,
    options.activityLogRepository,
  )
  const updateTier = new UpdateTeamMemberTierUseCase(
    options.membershipRepository,
    options.activityLogRepository,
  )
  const updateRole = new UpdateTeamMemberRoleUseCase(
    options.membershipRepository,
    options.activityLogRepository,
  )
  const updateSupervisor = new UpdateTeamMemberSupervisorUseCase(
    options.membershipRepository,
    options.activityLogRepository,
  )
  const updateMyPersonalGoal = new UpdateMyPersonalGoalUseCase(options.membershipRepository)
  const getSalesGoalsSummary = new GetSalesGoalsSummaryUseCase(
    options.membershipRepository,
    options.leadRepository,
    options.organizationRepository,
  )

  // ── GET /team/members ─────────────────────────────────────────────────────
  fastify.get(
    '/team/members',
    { preHandler: [authMiddleware, tenantMiddleware] },
    async (request) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const members = await options.membershipRepository.findByOrganizationId(
        context.currentMembership.organizationId,
      )
      return { members }
    },
  )

  // ── GET /team/goals/summary ───────────────────────────────────────────────
  fastify.get(
    '/team/goals/summary',
    { preHandler: [authMiddleware, tenantMiddleware] },
    async (request) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const summary = await getSalesGoalsSummary.execute({
        organizationId: context.currentMembership.organizationId,
        userId: context.userId,
      })
      return {
        periodStart: summary.periodStart.toISOString(),
        periodEnd: summary.periodEnd.toISOString(),
        personal: summary.personal,
        organization: summary.organization,
      }
    },
  )

  // ── PUT /team/me/personal-goal ────────────────────────────────────────────
  fastify.put(
    '/team/me/personal-goal',
    { preHandler: [authMiddleware, tenantMiddleware] },
    async (request, reply) => {
      const parsed = updatePersonalGoalSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          error: 'Dados inválidos.',
          code: 'VALIDATION_ERROR',
          status: 400,
          details: parsed.error.flatten().fieldErrors,
        })
      }

      const context = request.authContext as NonNullable<typeof request.authContext>
      await updateMyPersonalGoal.execute({
        userId: context.userId,
        organizationId: context.currentMembership.organizationId,
        personalGoalCents: parsed.data.personalGoalCents,
      })
      return reply.status(204).send()
    },
  )

  // ── POST /team/members ────────────────────────────────────────────────────
  fastify.post(
    '/team/members',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.USER_INVITE)],
    },
    async (request, reply) => {
      const parsed = inviteMemberSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          error: 'Dados inválidos.',
          code: 'VALIDATION_ERROR',
          status: 400,
          details: parsed.error.flatten().fieldErrors,
        })
      }

      const context = request.authContext as NonNullable<typeof request.authContext>
      // No Master só existe o Administrativo do Master e quem acompanha a rede
      // (Supervisor) — Vendedor não tem o que fazer lá.
      // Na Diretoria vale o mesmo.
      const networkType = context.currentMembership.organizationType
      if (
        (networkType === OrganizationType.MASTER ||
          networkType === OrganizationType.INCORPORADORA) &&
        !MASTER_INVITABLE_ROLES.has(parsed.data.role)
      ) {
        return reply.status(400).send({
          error:
            networkType === OrganizationType.MASTER
              ? 'No Master só dá pra adicionar o ADM do Master ou quem acompanha a rede.'
              : 'Na Diretoria só dá pra adicionar o ADM da Diretoria ou quem acompanha a rede.',
          code: 'VALIDATION_ERROR',
          status: 400,
        })
      }

      try {
        const result = await inviteTeamMember.execute({
          inviterRole: context.currentMembership.role,
          actorUserId: context.userId,
          organizationId: context.currentMembership.organizationId,
          targetRole: parsed.data.role,
          name: parsed.data.name,
          email: parsed.data.email,
        })
        return reply.status(201).send({
          member: {
            id: result.member.id,
            email: result.member.email,
            role: result.member.role,
            temporaryPassword: result.member.temporaryPassword,
          },
        })
      } catch (error) {
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        if (error instanceof ConflictError) {
          return reply.status(409).send({ error: error.message, code: error.code, status: 409 })
        }
        throw error
      }
    },
  )

  // ── DELETE /team/members/:userId ──────────────────────────────────────────
  fastify.delete<{ Params: { userId: string } }>(
    '/team/members/:userId',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.USER_REMOVE)],
    },
    async (request, reply) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const targetUserId = request.params.userId

      const target = await options.membershipRepository.findActiveByUserAndOrganization(
        targetUserId,
        context.currentMembership.organizationId,
      )
      if (!target) {
        return reply
          .status(404)
          .send({ error: 'Membro não encontrado.', code: 'MEMBER_NOT_FOUND', status: 404 })
      }

      const actor = await options.userRepository.findById(context.userId)

      try {
        await removeTeamMember.execute({
          removerRole: context.currentMembership.role,
          removerIsPlatformAdmin: actor?.isPlatformAdmin ?? false,
          actorUserId: context.userId,
          targetUserId,
          targetRole: target.role,
          organizationId: context.currentMembership.organizationId,
        })
        return reply.status(204).send()
      } catch (error) {
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── POST /team/members/:userId/reactivate ─────────────────────────────────
  fastify.post<{ Params: { userId: string } }>(
    '/team/members/:userId/reactivate',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.USER_REMOVE)],
    },
    async (request, reply) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const targetUserId = request.params.userId

      const target = await options.membershipRepository.findByUserAndOrganization(
        targetUserId,
        context.currentMembership.organizationId,
      )
      if (!target) {
        return reply
          .status(404)
          .send({ error: 'Membro não encontrado.', code: 'MEMBER_NOT_FOUND', status: 404 })
      }

      const actor = await options.userRepository.findById(context.userId)

      try {
        await reactivateTeamMember.execute({
          actorUserId: context.userId,
          reactivatorRole: context.currentMembership.role,
          reactivatorIsPlatformAdmin: actor?.isPlatformAdmin ?? false,
          targetUserId,
          targetRole: target.role,
          organizationId: context.currentMembership.organizationId,
        })
        return reply.status(204).send()
      } catch (error) {
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── PATCH /team/members/:userId ───────────────────────────────────────────
  fastify.patch<{ Params: { userId: string } }>(
    '/team/members/:userId',
    {
      preHandler: [
        authMiddleware,
        tenantMiddleware,
        requirePermission(Permission.TEAM_GOAL_UPDATE),
      ],
    },
    async (request, reply) => {
      const parsed = updateMemberSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          error: 'Dados inválidos.',
          code: 'VALIDATION_ERROR',
          status: 400,
          details: parsed.error.flatten().fieldErrors,
        })
      }

      const context = request.authContext as NonNullable<typeof request.authContext>
      const targetUserId = request.params.userId

      const target = await options.membershipRepository.findByUserAndOrganization(
        targetUserId,
        context.currentMembership.organizationId,
      )
      if (!target) {
        return reply
          .status(404)
          .send({ error: 'Membro não encontrado.', code: 'MEMBER_NOT_FOUND', status: 404 })
      }

      const actor = await options.userRepository.findById(context.userId)

      try {
        await updateSalesGoal.execute({
          actorUserId: context.userId,
          actorRole: context.currentMembership.role,
          actorIsPlatformAdmin: actor?.isPlatformAdmin ?? false,
          targetUserId,
          targetRole: target.role,
          organizationId: context.currentMembership.organizationId,
          salesGoalCents: parsed.data.salesGoalCents,
        })
        return reply.status(204).send()
      } catch (error) {
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── PUT /team/members/:userId/tier ────────────────────────────────────────
  fastify.put<{ Params: { userId: string } }>(
    '/team/members/:userId/tier',
    {
      preHandler: [
        authMiddleware,
        tenantMiddleware,
        requirePermission(Permission.TEAM_TIER_UPDATE),
      ],
    },
    async (request, reply) => {
      const parsed = updateMemberTierSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          error: 'Dados inválidos.',
          code: 'VALIDATION_ERROR',
          status: 400,
          details: parsed.error.flatten().fieldErrors,
        })
      }

      const context = request.authContext as NonNullable<typeof request.authContext>
      const targetUserId = request.params.userId

      const target = await options.membershipRepository.findByUserAndOrganization(
        targetUserId,
        context.currentMembership.organizationId,
      )
      if (!target) {
        return reply
          .status(404)
          .send({ error: 'Membro não encontrado.', code: 'MEMBER_NOT_FOUND', status: 404 })
      }

      const actor = await options.userRepository.findById(context.userId)

      try {
        await updateTier.execute({
          actorUserId: context.userId,
          actorRole: context.currentMembership.role,
          actorIsPlatformAdmin: actor?.isPlatformAdmin ?? false,
          targetUserId,
          targetRole: target.role,
          organizationId: context.currentMembership.organizationId,
          tier: parsed.data.tier,
        })
        return reply.status(204).send()
      } catch (error) {
        if (error instanceof ValidationError) {
          return reply.status(400).send({
            error: 'O Dono não tem patente.',
            code: 'TIER_NOT_FOR_OWNER',
            status: 400,
          })
        }
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── PUT /team/members/:userId/sectors ─────────────────────────────────────
  fastify.put<{ Params: { userId: string } }>(
    '/team/members/:userId/sectors',
    {
      preHandler: [
        authMiddleware,
        tenantMiddleware,
        requirePermission(Permission.TEAM_ROLE_UPDATE),
      ],
    },
    async (request, reply) => {
      const parsed = updateMemberSectorsSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          error: 'Dados inválidos.',
          code: 'VALIDATION_ERROR',
          status: 400,
          details: parsed.error.flatten().fieldErrors,
        })
      }

      const context = request.authContext as NonNullable<typeof request.authContext>
      const targetUserId = request.params.userId

      const target = await options.membershipRepository.findByUserAndOrganization(
        targetUserId,
        context.currentMembership.organizationId,
      )
      if (!target) {
        return reply
          .status(404)
          .send({ error: 'Membro não encontrado.', code: 'MEMBER_NOT_FOUND', status: 404 })
      }

      const sectors = await updateSectors.execute({
        actorUserId: context.userId,
        targetUserId,
        organizationId: context.currentMembership.organizationId,
        sectors: parsed.data.sectors,
      })
      return { sectors }
    },
  )

  // ── PUT /team/members/:userId/role ────────────────────────────────────────
  fastify.put<{ Params: { userId: string } }>(
    '/team/members/:userId/role',
    {
      preHandler: [
        authMiddleware,
        tenantMiddleware,
        requirePermission(Permission.TEAM_ROLE_UPDATE),
      ],
    },
    async (request, reply) => {
      const parsed = updateMemberRoleSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          error: 'Dados inválidos.',
          code: 'VALIDATION_ERROR',
          status: 400,
          details: parsed.error.flatten().fieldErrors,
        })
      }

      const context = request.authContext as NonNullable<typeof request.authContext>
      const targetUserId = request.params.userId

      const target = await options.membershipRepository.findByUserAndOrganization(
        targetUserId,
        context.currentMembership.organizationId,
      )
      if (!target || target.status !== 'ACTIVE') {
        return reply
          .status(404)
          .send({ error: 'Membro não encontrado.', code: 'MEMBER_NOT_FOUND', status: 404 })
      }

      const actor = await options.userRepository.findById(context.userId)

      try {
        await updateRole.execute({
          actorUserId: context.userId,
          actorIsPlatformAdmin: actor?.isPlatformAdmin ?? false,
          targetUserId,
          targetRole: target.role,
          organizationId: context.currentMembership.organizationId,
          role: parsed.data.role,
        })
        return reply.status(204).send()
      } catch (error) {
        if (error instanceof ValidationError) {
          return reply.status(400).send({
            error: error.issues[0]?.message ?? 'Dados inválidos.',
            code: error.code,
            status: 400,
          })
        }
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── PUT /team/members/:userId/supervisor ──────────────────────────────────
  fastify.put<{ Params: { userId: string } }>(
    '/team/members/:userId/supervisor',
    {
      preHandler: [
        authMiddleware,
        tenantMiddleware,
        requirePermission(Permission.TEAM_ROLE_UPDATE),
      ],
    },
    async (request, reply) => {
      const parsed = updateMemberSupervisorSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send({
          error: 'Dados inválidos.',
          code: 'VALIDATION_ERROR',
          status: 400,
          details: parsed.error.flatten().fieldErrors,
        })
      }
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        const updated = await updateSupervisor.execute({
          actorUserId: context.userId,
          organizationId: context.currentMembership.organizationId,
          targetUserId: request.params.userId,
          supervisorUserId: parsed.data.supervisorUserId,
        })
        if (!updated) {
          return reply
            .status(404)
            .send({ error: 'Membro não encontrado.', code: 'MEMBER_NOT_FOUND', status: 404 })
        }
        return reply.status(204).send()
      } catch (error) {
        if (error instanceof ValidationError) {
          return reply.status(400).send({
            error: error.issues[0]?.message ?? 'Dados inválidos.',
            code: error.code,
            status: 400,
          })
        }
        throw error
      }
    },
  )
}
