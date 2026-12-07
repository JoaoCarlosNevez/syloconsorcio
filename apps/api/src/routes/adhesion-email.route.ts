// Rotas do envio da ficha de adesão pelo próprio CRM (Resend).
//
// GET  /integrations/email          — { available, from }: o front decide entre
//                                     enviar pelo CRM ou abrir o e-mail do usuário
// POST /leads/:id/adhesion/email    — envia a ficha pra uma administradora
//                                     cadastrada, com os documentos; a resposta
//                                     vai pro e-mail de quem enviou, com cópia
//
// Sem RESEND_API_KEY o recurso fica desligado (available: false) e o front
// continua abrindo o programa de e-mail do usuário.

import type {
  IAuthProvider,
  IMembershipRepository,
  IOrganizationRepository,
  IUserRepository,
  SendAdhesionEmailUseCase,
} from '@sylocrm/application'
import { Permission, ValidationError } from '@sylocrm/domain'
import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { createAuthMiddleware } from '../middleware/auth.middleware'
import { requirePermission } from '../middleware/permission.middleware'
import { createTenantMiddleware } from '../middleware/tenant.middleware'

interface AdhesionEmailRouteOptions {
  authProvider: IAuthProvider
  membershipRepository: IMembershipRepository
  organizationRepository: IOrganizationRepository
  userRepository: IUserRepository
  /** null = envio de e-mail não configurado nesta API. */
  sendAdhesionEmail: SendAdhesionEmailUseCase | null
}

const sendSchema = z.object({
  administratorId: z.string().uuid(),
  subject: z.string().min(1),
  body: z.string().min(1),
})
const idParams = z.object({ id: z.string().uuid() })

export const adhesionEmailRoute: FastifyPluginAsync<AdhesionEmailRouteOptions> = async (
  fastify,
  options,
) => {
  const authMiddleware = createAuthMiddleware(options.authProvider)
  const tenantMiddleware = createTenantMiddleware(
    options.membershipRepository,
    options.userRepository,
    options.organizationRepository,
  )
  const { sendAdhesionEmail } = options

  fastify.get('/integrations/email', { preHandler: [authMiddleware] }, async () => ({
    available: sendAdhesionEmail !== null,
    from: sendAdhesionEmail?.fromAddress ?? null,
  }))

  fastify.post(
    '/leads/:id/adhesion/email',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_READ)],
    },
    async (request, reply) => {
      if (!sendAdhesionEmail) {
        return reply.status(503).send({
          error: 'Envio de e-mail pelo CRM não está configurado.',
          code: 'EMAIL_UNAVAILABLE',
          status: 503,
        })
      }
      const params = idParams.safeParse(request.params)
      const parsed = sendSchema.safeParse(request.body)
      if (!params.success || !parsed.success) {
        return reply
          .status(400)
          .send({ error: 'Dados inválidos.', code: 'VALIDATION_ERROR', status: 400 })
      }
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        const result = await sendAdhesionEmail.execute({
          userId: context.userId,
          membership: context.currentMembership,
          leadId: params.data.id,
          ...parsed.data,
        })
        if (result.ok) return result
        return reply.status(404).send({
          error:
            result.reason === 'lead_not_found'
              ? 'Lead não encontrado.'
              : 'Administradora não encontrada.',
          code: result.reason === 'lead_not_found' ? 'LEAD_NOT_FOUND' : 'ADMINISTRATOR_NOT_FOUND',
          status: 404,
        })
      } catch (error) {
        if (error instanceof ValidationError) {
          // A mensagem do primeiro problema já é a frase pro usuário.
          const message = error.issues[0]?.message ?? error.message
          return reply.status(400).send({ error: message, code: error.code, status: 400 })
        }
        throw error
      }
    },
  )
}
