// Rotas de configurações da própria organização — tela Configurações > Organização.
//
// GET   /organization       — dados da organização ativa (qualquer membership ativa)
// PATCH /organization       — edita nome/CNPJ/telefone/site/leadSegments/leadSources/leadTags/
//                             lostReasons (motivos de perda; "Outro" é reservado e sai da
//                             lista)/salesGoalCents (meta mensal da organização)/
//                             adhesionCcEmails (cópia das fichas pra administradora);
//                             exige organization.update (só ADMIN — ver auth/permissions.ts)
// POST  /organization/icon  — envia o ícone; exige organization.update E isWhiteLabel=true
//                             (organizações sem White Label usam a marca Sylo por padrão)
// PATCH /organization/branding — define/limpa a cor secundária (branding.secondaryColor);
//                             mesmas exigências do ícone
//
// Diferente de organizations.route.ts (plural, Super Admin, cross-tenant), estas rotas
// são escopadas pela organização ativa da própria requisição (X-Organization-Id).

import type {
  IActivityLogRepository,
  IMembershipRepository,
  IOrganizationRepository,
  IStorageProvider,
  IUserRepository,
} from '@sylocrm/application'
import { STORAGE_BUCKETS, normalizeLostReasonList } from '@sylocrm/application'
import type { IAuthProvider } from '@sylocrm/application'
import { Permission } from '@sylocrm/domain'
import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { validateIconUpload } from '../lib/icon-validation'
import { compressImage } from '../lib/image-processing'
import { createAuthMiddleware } from '../middleware/auth.middleware'
import { requirePermission } from '../middleware/permission.middleware'
import { createTenantMiddleware } from '../middleware/tenant.middleware'

interface OrganizationSettingsRouteOptions {
  authProvider: IAuthProvider
  organizationRepository: IOrganizationRepository
  membershipRepository: IMembershipRepository
  storageProvider: IStorageProvider
  userRepository: IUserRepository
  activityLogRepository: IActivityLogRepository
}

const updateOrganizationSettingsSchema = z.object({
  name: z.string().min(1).optional(),
  cnpj: z.string().min(1).nullable().optional(),
  phone: z.string().min(1).nullable().optional(),
  website: z.string().min(1).nullable().optional(),
  leadSegments: z.array(z.string().min(1)).optional(),
  leadSources: z.array(z.string().min(1)).optional(),
  leadTags: z.array(z.string().min(1)).optional(),
  // Lista fixa do modal de Perdido. "Outro" (texto livre) é sempre oferecido
  // à parte — vazios, repetidos e "Outro" saem da lista (normalizeLostReasonList).
  lostReasons: z
    .array(z.string().trim().min(1).max(80))
    .max(30, 'No máximo 30 motivos.')
    .transform(normalizeLostReasonList)
    .optional(),
  salesGoalCents: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  adhesionCcEmails: z
    .array(z.string().trim().toLowerCase().email('E-mail inválido.').max(254))
    .max(10, 'No máximo 10 e-mails.')
    .transform((emails) => [...new Set(emails)])
    .optional(),
})

const updateBrandingSchema = z.object({
  secondaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor no formato #RRGGBB.')
    .nullable(),
})

function validationErrorResponse(fieldErrors: Record<string, string[] | undefined>) {
  return { error: 'Dados inválidos.', code: 'VALIDATION_ERROR', status: 400, details: fieldErrors }
}

export const organizationSettingsRoute: FastifyPluginAsync<
  OrganizationSettingsRouteOptions
> = async (fastify, options) => {
  const authMiddleware = createAuthMiddleware(options.authProvider)
  const tenantMiddleware = createTenantMiddleware(
    options.membershipRepository,
    options.userRepository,
    options.organizationRepository,
  )
  const requireOrganizationUpdate = requirePermission(Permission.ORGANIZATION_UPDATE)

  // ── GET /organization ──────────────────────────────────────────────────────
  fastify.get(
    '/organization',
    { preHandler: [authMiddleware, tenantMiddleware] },
    async (request, reply) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const organization = await options.organizationRepository.findById(
        context.currentMembership.organizationId,
      )
      if (!organization) {
        return reply.status(404).send({
          error: 'Organização não encontrada.',
          code: 'ORGANIZATION_NOT_FOUND',
          status: 404,
        })
      }
      return { organization }
    },
  )

  // ── PATCH /organization ────────────────────────────────────────────────────
  fastify.patch(
    '/organization',
    { preHandler: [authMiddleware, tenantMiddleware, requireOrganizationUpdate] },
    async (request, reply) => {
      const parsed = updateOrganizationSettingsSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send(validationErrorResponse(parsed.error.flatten().fieldErrors))
      }

      const context = request.authContext as NonNullable<typeof request.authContext>
      const organization = await options.organizationRepository.update(
        context.currentMembership.organizationId,
        parsed.data,
      )
      if (!organization) {
        return reply.status(404).send({
          error: 'Organização não encontrada.',
          code: 'ORGANIZATION_NOT_FOUND',
          status: 404,
        })
      }

      const { salesGoalCents, ...otherChanges } = parsed.data
      const changedFields = Object.keys(otherChanges).filter(
        (key) => otherChanges[key as keyof typeof otherChanges] !== undefined,
      )
      const base = {
        organizationId: organization.id,
        actorUserId: context.userId,
        entityType: 'organization' as const,
        entityId: organization.id,
        entityLabel: organization.name,
      }
      if (salesGoalCents !== undefined) {
        await options.activityLogRepository.record({
          ...base,
          action: 'organization.goal_updated',
          metadata: { salesGoalCents },
        })
      }
      if (changedFields.length > 0) {
        await options.activityLogRepository.record({
          ...base,
          action: 'organization.updated',
          metadata: { fields: changedFields },
        })
      }

      return { organization }
    },
  )

  // ── POST /organization/icon ────────────────────────────────────────────────
  fastify.post(
    '/organization/icon',
    { preHandler: [authMiddleware, tenantMiddleware, requireOrganizationUpdate] },
    async (request, reply) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const organization = await options.organizationRepository.findById(
        context.currentMembership.organizationId,
      )
      if (!organization) {
        return reply.status(404).send({
          error: 'Organização não encontrada.',
          code: 'ORGANIZATION_NOT_FOUND',
          status: 404,
        })
      }

      if (!organization.isWhiteLabel) {
        return reply.status(403).send({
          error: 'Esta organização não é White Label — não é possível definir um ícone próprio.',
          code: 'NOT_WHITE_LABEL',
          status: 403,
        })
      }

      const file = await request.file()
      if (!file) {
        return reply
          .status(400)
          .send({ error: 'Nenhum arquivo enviado.', code: 'VALIDATION_ERROR', status: 400 })
      }

      const buffer = await file.toBuffer()
      const validationError = validateIconUpload(buffer, file.mimetype)
      if (validationError) {
        return reply
          .status(400)
          .send({ error: validationError.message, code: validationError.code, status: 400 })
      }

      const processed = await compressImage(buffer, file.mimetype)
      const path = `${organization.id}/icon.${processed.extension}`
      const { url } = await options.storageProvider.uploadPublicFile({
        bucket: STORAGE_BUCKETS.organizationIcons,
        path,
        data: processed.buffer,
        contentType: processed.contentType,
      })
      // Mantém só o arquivo vigente na pasta — ex: trocar SVG por PNG deixaria
      // o icon.svg antigo pra trás. Falha aqui não desfaz o upload (que já deu
      // certo); só fica registrada no log.
      try {
        await options.storageProvider.deleteFolderFiles({
          bucket: STORAGE_BUCKETS.organizationIcons,
          folder: organization.id,
          keepPath: path,
        })
      } catch (error) {
        request.log.warn({ err: error }, 'Falha ao limpar arquivos antigos do Storage')
      }

      const updated = await options.organizationRepository.update(organization.id, {
        branding: { ...organization.branding, iconUrl: url },
      })

      await options.activityLogRepository.record({
        organizationId: organization.id,
        actorUserId: context.userId,
        action: 'organization.icon_updated',
        entityType: 'organization',
        entityId: organization.id,
        entityLabel: organization.name,
      })

      return { organization: updated }
    },
  )

  // ── PATCH /organization/branding ───────────────────────────────────────────
  fastify.patch(
    '/organization/branding',
    { preHandler: [authMiddleware, tenantMiddleware, requireOrganizationUpdate] },
    async (request, reply) => {
      const parsed = updateBrandingSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send(validationErrorResponse(parsed.error.flatten().fieldErrors))
      }

      const context = request.authContext as NonNullable<typeof request.authContext>
      const organization = await options.organizationRepository.findById(
        context.currentMembership.organizationId,
      )
      if (!organization) {
        return reply.status(404).send({
          error: 'Organização não encontrada.',
          code: 'ORGANIZATION_NOT_FOUND',
          status: 404,
        })
      }

      if (!organization.isWhiteLabel) {
        return reply.status(403).send({
          error: 'Esta organização não é White Label — não é possível definir cores próprias.',
          code: 'NOT_WHITE_LABEL',
          status: 403,
        })
      }

      const { secondaryColor: _previous, ...rest } = organization.branding ?? {}
      const branding =
        parsed.data.secondaryColor === null
          ? rest
          : { ...rest, secondaryColor: parsed.data.secondaryColor.toLowerCase() }

      const updated = await options.organizationRepository.update(organization.id, { branding })

      await options.activityLogRepository.record({
        organizationId: organization.id,
        actorUserId: context.userId,
        action: 'organization.branding_updated',
        entityType: 'organization',
        entityId: organization.id,
        entityLabel: organization.name,
        metadata: { secondaryColor: parsed.data.secondaryColor?.toLowerCase() ?? null },
      })

      return { organization: updated }
    },
  )
}
