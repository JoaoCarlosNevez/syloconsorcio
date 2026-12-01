// Rotas de comissões — uma comissão por cota vendida (ver
// application/src/commissions/commission.use-cases.ts).
//
// GET   /commissions/mine — comissões do usuário logado (qualquer papel).
//                           ?month=YYYY-MM filtra pela previsão de pagamento;
//                           sem mês: as não pagas + as pagas dos últimos 60 dias.
// GET   /commissions      — da organização (commission.manage: Dono e
//                           Supervisor; Supervisor com time vê o time).
//                           ?month, ?sellerUserId, ?status. Traz também
//                           `sellers` ({ id, name }[]): quem o gestor pode
//                           filtrar, independente dos filtros.
// GET   /commissions/network — das Representações ligadas ao Master
//                           (network.read; header = org MASTER ativa).
//                           ?month, ?organizationId, ?sellerUserId, ?status.
//                           Cada item traz organizationId/organizationName;
//                           a lista traz sellers e organizations ({ id, name }[]).
// PATCH /commissions/:id  — { percent?, expectedPayDate?, status? }
//                           (commission.manage na org da comissão, ou
//                           network.read no Master pai dela). PAID grava
//                           paidAt; sair de PAID limpa. Mudar o % também
//                           grava na ficha.

import {
  COMMISSION_STATUSES,
  type CommissionList,
  type CommissionView,
  type IAuthProvider,
  type ICommissionRepository,
  type IMembershipRepository,
  type IOrganizationRepository,
  type IUserRepository,
  ListCommissionsUseCase,
  UpdateCommissionUseCase,
} from '@sylocrm/application'
import { AuthorizationError, Permission, ValidationError } from '@sylocrm/domain'
import type { FastifyPluginAsync, FastifyReply } from 'fastify'
import { z } from 'zod'
import { createAuthMiddleware } from '../middleware/auth.middleware'
import { requirePermission } from '../middleware/permission.middleware'
import { createTenantMiddleware } from '../middleware/tenant.middleware'

interface CommissionsRouteOptions {
  authProvider: IAuthProvider
  membershipRepository: IMembershipRepository
  organizationRepository: IOrganizationRepository
  userRepository: IUserRepository
  commissionRepository: ICommissionRepository
}

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês inválido (use AAAA-MM).')

const mineQuerySchema = z.object({ month: monthSchema.optional() })

const teamQuerySchema = z.object({
  month: monthSchema.optional(),
  sellerUserId: z.string().uuid().optional(),
  status: z.enum(COMMISSION_STATUSES).optional(),
})

const networkQuerySchema = teamQuerySchema.extend({
  organizationId: z.string().uuid().optional(),
})

const patchSchema = z
  .object({
    percent: z
      .number()
      .gt(0)
      .max(100)
      .refine((value) => Math.round(value * 100) === value * 100, 'Use até 2 casas decimais.')
      .optional(),
    expectedPayDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (use AAAA-MM-DD).')
      .optional(),
    status: z.enum(COMMISSION_STATUSES).optional(),
  })
  .strict()

function validationError(reply: FastifyReply, details: Record<string, string[] | undefined>) {
  return reply
    .status(400)
    .send({ error: 'Dados inválidos.', code: 'VALIDATION_ERROR', status: 400, details })
}

/** Datas em ISO — mesmo formato do contrato (CommissionItem). A
 * Representação só vai na visão do Master. */
function serializeItem(item: CommissionView, withOrganization = false) {
  const { organizationId, organizationName, ...rest } = item
  return {
    ...rest,
    ...(withOrganization ? { organizationId, organizationName } : {}),
    wonAt: item.wonAt.toISOString(),
    confirmedAt: item.confirmedAt?.toISOString() ?? null,
    paidAt: item.paidAt?.toISOString() ?? null,
  }
}

function serializeList(list: CommissionList, withOrganization = false) {
  return {
    items: list.items.map((item) => serializeItem(item, withOrganization)),
    ...(list.organizations ? { organizations: list.organizations } : {}),
    totals: list.totals,
    // Só na visão da equipe (GET /commissions).
    ...(list.sellers ? { sellers: list.sellers } : {}),
  }
}

function handleDomainError(reply: FastifyReply, error: unknown) {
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

export const commissionsRoute: FastifyPluginAsync<CommissionsRouteOptions> = async (
  fastify,
  options,
) => {
  const authMiddleware = createAuthMiddleware(options.authProvider)
  const tenantMiddleware = createTenantMiddleware(
    options.membershipRepository,
    options.userRepository,
    options.organizationRepository,
  )
  const listCommissions = new ListCommissionsUseCase(
    options.commissionRepository,
    options.membershipRepository,
    options.organizationRepository,
  )
  const updateCommission = new UpdateCommissionUseCase(
    options.commissionRepository,
    options.organizationRepository,
  )

  // ── GET /commissions/mine ─────────────────────────────────────────────────
  fastify.get(
    '/commissions/mine',
    { preHandler: [authMiddleware, tenantMiddleware] },
    async (request, reply) => {
      const parsed = mineQuerySchema.safeParse(request.query)
      if (!parsed.success) return validationError(reply, parsed.error.flatten().fieldErrors)
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        return serializeList(
          await listCommissions.execute({
            userId: context.userId,
            membership: context.currentMembership,
            scope: 'mine',
            month: parsed.data.month,
          }),
        )
      } catch (error) {
        return handleDomainError(reply, error)
      }
    },
  )

  // ── GET /commissions ──────────────────────────────────────────────────────
  fastify.get(
    '/commissions',
    {
      preHandler: [
        authMiddleware,
        tenantMiddleware,
        requirePermission(Permission.COMMISSION_MANAGE),
      ],
    },
    async (request, reply) => {
      const parsed = teamQuerySchema.safeParse(request.query)
      if (!parsed.success) return validationError(reply, parsed.error.flatten().fieldErrors)
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        return serializeList(
          await listCommissions.execute({
            userId: context.userId,
            membership: context.currentMembership,
            scope: 'team',
            ...parsed.data,
          }),
        )
      } catch (error) {
        return handleDomainError(reply, error)
      }
    },
  )

  // ── GET /commissions/network ──────────────────────────────────────────────
  fastify.get(
    '/commissions/network',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.NETWORK_READ)],
    },
    async (request, reply) => {
      const parsed = networkQuerySchema.safeParse(request.query)
      if (!parsed.success) return validationError(reply, parsed.error.flatten().fieldErrors)
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        return serializeList(
          await listCommissions.execute({
            userId: context.userId,
            membership: context.currentMembership,
            scope: 'network',
            ...parsed.data,
          }),
          true,
        )
      } catch (error) {
        return handleDomainError(reply, error)
      }
    },
  )

  // ── PATCH /commissions/:id ────────────────────────────────────────────────
  // A permissão (commission.manage ou network.read) é checada no use case.
  fastify.patch<{ Params: { id: string } }>(
    '/commissions/:id',
    { preHandler: [authMiddleware, tenantMiddleware] },
    async (request, reply) => {
      const parsed = patchSchema.safeParse(request.body ?? {})
      if (!parsed.success) return validationError(reply, parsed.error.flatten().fieldErrors)
      if (!z.string().uuid().safeParse(request.params.id).success) {
        return reply
          .status(404)
          .send({ error: 'Comissão não encontrada.', code: 'COMMISSION_NOT_FOUND', status: 404 })
      }
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        const updated = await updateCommission.execute({
          id: request.params.id,
          userId: context.userId,
          membership: context.currentMembership,
          ...parsed.data,
        })
        if (!updated) {
          return reply
            .status(404)
            .send({ error: 'Comissão não encontrada.', code: 'COMMISSION_NOT_FOUND', status: 404 })
        }
        // O Master gerencia comissões de várias Representações.
        return serializeItem(
          updated,
          !context.currentMembership.permissions.includes(Permission.COMMISSION_MANAGE),
        )
      } catch (error) {
        return handleDomainError(reply, error)
      }
    },
  )
}
