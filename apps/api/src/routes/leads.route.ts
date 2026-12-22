// Rotas de leads — primeiro módulo de negócio vertical do CRM.
//
// GET    /leads              — lista paginada e filtrada por DataScope (lead.read).
//                              `outcome` (aberto/ganho/perdido/todos) filtra por resultado;
//                              "perdido" exige lead.manage_lost (Vendedor não tem).
//                              "todos" é liberado pra todo mundo.
//                              `tags` (lista separada por vírgula) filtra por overlap (OR).
// POST   /leads              — cria um lead na organização ativa (lead.create)
// GET    /leads/:id          — detalhe de um lead dentro do escopo (lead.read)
// PATCH  /leads/:id          — atualiza um lead (lead.update; reatribuir exige lead.assign).
//                              `lost: true` marca como Perdido (some do board); `lost: false`
//                              reabre e exige lead.manage_lost (Vendedor não tem).
//                              `won: true` no Comercial exige a ficha de adesão
//                              completa: 400 ADHESION_INCOMPLETE com `missing`.
// DELETE /leads/:id          — remove um lead dentro do escopo (lead.delete)
// GET    /leads/:id/history  — histórico de atribuição, comentários e
//                              mudanças de etapa (lead.read)
// POST   /leads/:id/comments — adiciona um comentário/anotação interna (lead.update)
// POST   /leads/:id/duplicate — cria uma cópia do lead em outro funil ("passar
//                              o bastão pra outro setor" — lead.create). Ver
//                              também o gatilho automático ao marcar Ganho
//                              (funnels.duplicateToFunnelId).
// GET    /leads/:id/proposals  — propostas/simulações de crédito do lead (lead.read)
// POST   /leads/:id/proposals  — registra uma proposta aprovada; entrada e
//                              prazo são por-proposta (lead.update) — os dados
//                              de qualificação do cliente ficam no próprio
//                              lead (profissão, renda, estado civil, CPF).
// GET    /leads/:id/adhesion — ficha (checklist) de adesão do lead (lead.read)
// PUT    /leads/:id/adhesion — salva a ficha (lead.update); dados pessoais que
//                              o lead já tem são salvos no lead (PATCH)
// GET    /leads/:id/adhesion/documents — documentos da ficha com link de
//                              leitura temporário (lead.read)
// POST   /leads/:id/adhesion/documents — anexa mais um arquivo (multipart:
//                              name + file; name vazio = nome do arquivo)
//                              (lead.update)
// PATCH  /leads/:id/adhesion/documents/:documentId — renomeia ({ name })
//                              (lead.update)
// DELETE /leads/:id/adhesion/documents/:documentId — apaga (lead.update)
// GET    /leads/:id/checklist — checklist do funil do lead (ADM/Pós-venda)
// PUT    /leads/:id/checklist/:itemKey — marca/desmarca ({ checked }); pode
//                              mover o card pra frente (lead.update)
// POST   /leads/:id/installment-payment — Pós-venda: responde a parcela do mês
//                              ({ paid }) — conclui a tarefa automática,
//                              marca a parcela ou move pra Atrasado (lead.update)
// POST   /leads/:id/proposals/:proposalId/share — gera (ou devolve) o token do
//                              link público da proposta, pra mandar pro
//                              cliente (lead.read). A página pública é
//                              public-proposals.route.ts.
//
// Todas as rotas rodam authMiddleware → tenantMiddleware → requirePermission,
// nessa ordem. `organizationId` do lead nunca vem do corpo da requisição —
// é sempre a organização ativa resolvida pelo tenantMiddleware.

import type {
  IActivityLogRepository,
  IAuthProvider,
  ICommissionRepository,
  IFunnelRepository,
  ILeadAdhesionRepository,
  ILeadChecklistRepository,
  ILeadProposalRepository,
  ILeadRepository,
  IMembershipRepository,
  INotificationRepository,
  IOrganizationRepository,
  IPostSalePaymentRepository,
  IStorageProvider,
  IUserRepository,
} from '@sylocrm/application'
import {
  ADHESION_INCOMPLETE_CODE,
  AdhesionIncompleteError,
  AnswerInstallmentPaymentUseCase,
  CreateLeadCommentUseCase,
  CreateLeadProposalUseCase,
  CreateLeadUseCase,
  DeleteAdhesionDocumentUseCase,
  DeleteLeadUseCase,
  DuplicateLeadUseCase,
  GetLeadAdhesionUseCase,
  GetLeadChecklistUseCase,
  GetLeadHistoryUseCase,
  GetLeadUseCase,
  ListAdhesionDocumentsUseCase,
  ListLeadProposalsUseCase,
  ListLeadsUseCase,
  MAX_ADHESION_QUOTAS,
  MAX_INSTALLMENT_TIERS,
  RenameAdhesionDocumentUseCase,
  SaveLeadAdhesionUseCase,
  ShareLeadProposalUseCase,
  ToggleLeadChecklistItemUseCase,
  UpdateLeadUseCase,
  UploadAdhesionDocumentUseCase,
  WON_LEAD_NOT_DELETABLE_CODE,
  WonLeadNotDeletableError,
} from '@sylocrm/application'
import { AuthorizationError, Permission, ValidationError } from '@sylocrm/domain'
import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { AuthErrorCode } from '../auth/errors'
import { createAuthMiddleware } from '../middleware/auth.middleware'
import { requirePermission } from '../middleware/permission.middleware'
import { createTenantMiddleware } from '../middleware/tenant.middleware'

interface LeadsRouteOptions {
  authProvider: IAuthProvider
  membershipRepository: IMembershipRepository
  leadRepository: ILeadRepository
  organizationRepository: IOrganizationRepository
  userRepository: IUserRepository
  funnelRepository: IFunnelRepository
  leadProposalRepository: ILeadProposalRepository
  leadAdhesionRepository: ILeadAdhesionRepository
  leadChecklistRepository: ILeadChecklistRepository
  postSalePaymentRepository: IPostSalePaymentRepository
  /** Comissões: nascem no Ganho, somem ao reabrir, seguem o % da ficha. */
  commissionRepository: ICommissionRepository
  storageProvider: IStorageProvider
  activityLogRepository: IActivityLogRepository
  /** Aviso de card novo no ADM pro Administrativo do Master. */
  notificationRepository: INotificationRepository
}

/** Texto opcional da ficha: aparado, vazio vira null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => value || null)

const optionalCents = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable()

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'Data inválida.')

// Faixas de parcela: em ordem, sem buraco nem sobreposição (1–12, 13–200).
const installmentTiersSchema = z
  .array(
    z.object({
      from: z.number().int().min(1).max(999),
      to: z.number().int().min(1).max(999),
      valueCents: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    }),
  )
  .max(MAX_INSTALLMENT_TIERS)
  .refine(
    (tiers) =>
      tiers.every(
        (tier, index) =>
          tier.to >= tier.from && (index === 0 || tier.from === (tiers[index - 1]?.to ?? 0) + 1),
      ),
    'As faixas de parcela precisam seguir em ordem, sem pular nem repetir parcela.',
  )
  // Opcional pra uma aba antiga do front, que ainda não manda.
  .default([])

const adhesionQuotaSchema = z.object({
  administrator: optionalText(120),
  assetValueCents: optionalCents,
  assetCode: optionalText(60),
  planTable: optionalText(120),
  assetType: optionalText(60),
  groupCode: optionalText(40),
  quotaNumber: optionalText(40),
  downPaymentCents: optionalCents,
  prepaidInstallments: z.number().int().min(0).max(999).nullable(),
  paymentMethod: optionalText(60),
  installmentDueDay: z.number().int().min(1).max(31).nullable(),
  termMonths: z.number().int().min(1).max(999).nullable().default(null),
  installments: installmentTiersSchema,
  // Dados do contrato — opcionais pra uma aba antiga do front, que ainda não manda.
  contractNumber: optionalText(60).default(null),
  contractDate: isoDate.nullable().default(null),
  paymentDate: isoDate.nullable().default(null),
  paidAmountCents: optionalCents.default(null),
  bidCents: optionalCents.default(null),
  embeddedPercent: z
    .number()
    .min(0)
    .max(100, 'O embutido vai até 100%.')
    .refine((value) => Math.round(value * 100) === value * 100, 'Use até 2 casas decimais.')
    .nullable()
    .default(null),
  ownResourcesCents: optionalCents.default(null),
  // 1.5 = 1,5%. Opcional pra uma aba antiga do front, que ainda não manda.
  commissionPercent: z
    .number()
    .gt(0, 'A comissão precisa ser maior que 0%.')
    .max(100, 'A comissão vai até 100%.')
    .refine((value) => Math.round(value * 100) === value * 100, 'Use até 2 casas decimais.')
    .nullable()
    .default(null),
})

const saveAdhesionSchema = z.object({
  sellerUserId: z.string().uuid().nullable(),
  birthplace: optionalText(120),
  spouseName: optionalText(160),
  phone2: optionalText(30),
  address: optionalText(300),
  zipCode: optionalText(9),
  preferredAdministrator: optionalText(120),
  contactHours: optionalText(200),
  notes: optionalText(2000),
  // Uma venda pode ter várias cotas (ex: 2 grupos pra fechar o valor).
  quotas: z.array(adhesionQuotaSchema).max(MAX_ADHESION_QUOTAS),
})

/** Telefone brasileiro: DDD + número (10 ou 11 dígitos), aceitando o 55 do
 * país na frente — sem isso, dava pra salvar um "número" de qualquer tamanho. */
const MIN_PHONE_DIGITS = 10
const MAX_PHONE_DIGITS = 13
const phoneSchema = z
  .string()
  .trim()
  .max(25, 'Telefone inválido.')
  .refine(
    (value) => {
      const digits = value.replace(/\D/g, '').length
      return digits >= MIN_PHONE_DIGITS && digits <= MAX_PHONE_DIGITS
    },
    { message: 'Telefone inválido: informe DDD + número (10 ou 11 dígitos).' },
  )

const createLeadSchema = z.object({
  name: z.string().min(1),
  phone: phoneSchema,
  email: z.string().email().nullable().optional(),
  segment: z.string().min(1),
  valueCents: z.number().int().nonnegative(),
  quotaCount: z.number().int().positive().optional(),
  source: z.string().min(1),
  funnelId: z.string().uuid(),
  assignedUserId: z.string().uuid().nullable().optional(),
  notes: z.string().nullable().optional(),
  profession: z.string().nullable().optional(),
  incomeCents: z.number().int().nonnegative().nullable().optional(),
  maritalStatus: z.string().nullable().optional(),
  cpf: z.string().nullable().optional(),
})

const updateLeadSchema = z.object({
  name: z.string().min(1).optional(),
  phone: phoneSchema.optional(),
  email: z.string().email().nullable().optional(),
  segment: z.string().min(1).optional(),
  valueCents: z.number().int().nonnegative().optional(),
  quotaCount: z.number().int().positive().optional(),
  source: z.string().min(1).optional(),
  stageId: z.string().uuid().optional(),
  assignedUserId: z.string().uuid().nullable().optional(),
  lost: z.boolean().optional(),
  // Motivo da perda — obrigatório junto com lost: true (UpdateLeadUseCase):
  // um item de organizations.lostReasons, ou "Outro" com
  // lostReasonOther (texto livre) — validado no UpdateLeadUseCase (lost-reasons.ts).
  lostReason: z.string().trim().min(1).max(500).optional(),
  lostReasonOther: z.string().trim().min(1).max(500).optional(),
  won: z.boolean().optional(),
  tags: z.array(z.string().min(1)).optional(),
  notes: z.string().nullable().optional(),
  profession: z.string().nullable().optional(),
  incomeCents: z.number().int().nonnegative().nullable().optional(),
  maritalStatus: z.string().nullable().optional(),
  cpf: z.string().nullable().optional(),
})

const createProposalSchema = z.object({
  downPaymentCents: z.number().int().nonnegative(),
  termMonths: z.number().int().positive(),
  // Nome da tabela da administradora — opcional; vazio vira null.
  tableName: z
    .string()
    .trim()
    .max(120)
    .nullable()
    .optional()
    .transform((value) => value || null),
  // Faixas de parcelas — a sequência 1..termMonths é validada no use case.
  installments: z
    .array(
      z.object({
        from: z.number().int().positive(),
        to: z.number().int().positive(),
        amountCents: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(24)
    .nullable()
    .optional(),
})

const listQuerySchema = z.object({
  funnelId: z.string().uuid().optional(),
  stageId: z.string().uuid().optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().optional(),
  outcome: z.enum(['aberto', 'ganho', 'perdido', 'todos']).optional(),
  // Lista separada por vírgula (?tags=Quente,Frio) — mais simples de montar
  // no client e de parsear aqui do que depender do parser de query arrays.
  tags: z.string().optional(),
  // Filtro por responsável do Kanban — só pra quem enxerga leads de outros
  // (lead.assign: Dono e Supervisor).
  assignedTo: z.string().uuid().optional(),
})

const createCommentSchema = z.object({
  text: z.string().min(1),
})

const duplicateLeadSchema = z.object({
  targetFunnelId: z.string().uuid(),
})

function validationErrorResponse(fieldErrors: Record<string, string[] | undefined>) {
  return {
    error: 'Dados inválidos.',
    code: 'VALIDATION_ERROR',
    status: 400,
    details: fieldErrors,
  }
}

export const leadsRoute: FastifyPluginAsync<LeadsRouteOptions> = async (fastify, options) => {
  const authMiddleware = createAuthMiddleware(options.authProvider)
  const tenantMiddleware = createTenantMiddleware(
    options.membershipRepository,
    options.userRepository,
    options.organizationRepository,
  )

  const listLeads = new ListLeadsUseCase(options.leadRepository, options.organizationRepository)
  const getLead = new GetLeadUseCase(options.leadRepository, options.organizationRepository)
  const getLeadHistory = new GetLeadHistoryUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.activityLogRepository,
  )
  const createLead = new CreateLeadUseCase(
    options.leadRepository,
    options.funnelRepository,
    options.activityLogRepository,
    options.commissionRepository,
  )
  const createLeadComment = new CreateLeadCommentUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.activityLogRepository,
  )
  const updateLead = new UpdateLeadUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.funnelRepository,
    options.activityLogRepository,
    { leadAdhesionRepository: options.leadAdhesionRepository, storage: options.storageProvider },
    options.leadChecklistRepository,
    options.commissionRepository,
    {
      membershipRepository: options.membershipRepository,
      notifications: options.notificationRepository,
    },
  )
  const getLeadChecklist = new GetLeadChecklistUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.funnelRepository,
    options.leadChecklistRepository,
    options.postSalePaymentRepository,
  )
  const toggleLeadChecklistItem = new ToggleLeadChecklistItemUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.funnelRepository,
    options.leadChecklistRepository,
    updateLead,
    options.activityLogRepository,
  )
  const deleteLead = new DeleteLeadUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.activityLogRepository,
    options.storageProvider,
  )
  const duplicateLead = new DuplicateLeadUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.funnelRepository,
    options.activityLogRepository,
  )
  const listLeadProposals = new ListLeadProposalsUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.leadProposalRepository,
  )
  const shareLeadProposal = new ShareLeadProposalUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.leadProposalRepository,
  )
  const getLeadAdhesion = new GetLeadAdhesionUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.leadAdhesionRepository,
    options.commissionRepository,
  )
  const uploadAdhesionDocument = new UploadAdhesionDocumentUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.leadAdhesionRepository,
    options.storageProvider,
    options.activityLogRepository,
  )
  const listAdhesionDocuments = new ListAdhesionDocumentsUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.leadAdhesionRepository,
    options.storageProvider,
  )
  const renameAdhesionDocument = new RenameAdhesionDocumentUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.leadAdhesionRepository,
    options.activityLogRepository,
  )
  const deleteAdhesionDocument = new DeleteAdhesionDocumentUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.leadAdhesionRepository,
    options.storageProvider,
    options.activityLogRepository,
  )
  const saveLeadAdhesion = new SaveLeadAdhesionUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.membershipRepository,
    options.leadAdhesionRepository,
    options.activityLogRepository,
    options.commissionRepository,
  )
  const createLeadProposal = new CreateLeadProposalUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.leadProposalRepository,
    options.activityLogRepository,
  )

  // ── GET /leads ────────────────────────────────────────────────────────────
  fastify.get(
    '/leads',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_READ)],
    },
    async (request, reply) => {
      const parsed = listQuerySchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.status(400).send(validationErrorResponse(parsed.error.flatten().fieldErrors))
      }

      // preHandlers garantem que authContext está presente neste ponto.
      const context = request.authContext as NonNullable<typeof request.authContext>

      // O filtro só de perdidos exige uma permission adicional — Vendedor não
      // a possui (ver apps/api/src/auth/permissions.ts). 'todos' é liberado pro
      // Vendedor (decisão de produto): ele vê os próprios leads perdidos ali,
      // mas continua sem poder reabri-los (PATCH lost: false).
      if (
        parsed.data.outcome === 'perdido' &&
        !context.currentMembership.permissions.includes(Permission.LEAD_MANAGE_LOST)
      ) {
        return reply.status(403).send({
          error: 'Ação não autorizada. Permissão necessária: lead.manage_lost.',
          code: AuthErrorCode.PERMISSION_DENIED,
          status: 403,
        })
      }

      if (
        parsed.data.assignedTo !== undefined &&
        !context.currentMembership.permissions.includes(Permission.LEAD_ASSIGN)
      ) {
        return reply.status(403).send({
          error: 'Ação não autorizada. Permissão necessária: lead.assign.',
          code: AuthErrorCode.PERMISSION_DENIED,
          status: 403,
        })
      }

      return listLeads.execute({
        userId: context.userId,
        membership: context.currentMembership,
        funnelId: parsed.data.funnelId,
        stageId: parsed.data.stageId,
        search: parsed.data.search,
        page: parsed.data.page,
        pageSize: parsed.data.pageSize,
        outcome: parsed.data.outcome,
        assignedTo: parsed.data.assignedTo,
        tags: parsed.data.tags
          ?.split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      })
    },
  )

  // ── POST /leads ───────────────────────────────────────────────────────────
  fastify.post(
    '/leads',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_CREATE)],
    },
    async (request, reply) => {
      const parsed = createLeadSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send(validationErrorResponse(parsed.error.flatten().fieldErrors))
      }

      const context = request.authContext as NonNullable<typeof request.authContext>

      // Sem lead.assign (Vendedor), o lead sempre nasce atribuído a quem criou —
      // ignora qualquer assignedUserId enviado pelo cliente. Só quem pode
      // reatribuir pode escolher outro responsável (ou deixar sem atribuição).
      const canAssign = context.currentMembership.permissions.includes(Permission.LEAD_ASSIGN)
      const assignedUserId = canAssign ? parsed.data.assignedUserId : context.userId

      try {
        const lead = await createLead.execute({
          ...parsed.data,
          assignedUserId,
          organizationId: context.currentMembership.organizationId,
          createdByUserId: context.userId,
          actorRole: context.currentMembership.role,
        })
        return reply.status(201).send(lead)
      } catch (error) {
        if (error instanceof ValidationError) {
          return reply.status(400).send({ error: error.message, code: error.code, status: 400 })
        }
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── GET /leads/:id ────────────────────────────────────────────────────────
  fastify.get<{ Params: { id: string } }>(
    '/leads/:id',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_READ)],
    },
    async (request, reply) => {
      const context = request.authContext as NonNullable<typeof request.authContext>

      const lead = await getLead.execute({
        id: request.params.id,
        userId: context.userId,
        membership: context.currentMembership,
      })

      if (!lead) {
        return reply
          .status(404)
          .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
      }
      return lead
    },
  )

  // ── GET /leads/:id/history ───────────────────────────────────────────────
  fastify.get<{ Params: { id: string } }>(
    '/leads/:id/history',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_READ)],
    },
    async (request, reply) => {
      const context = request.authContext as NonNullable<typeof request.authContext>

      const history = await getLeadHistory.execute({
        id: request.params.id,
        userId: context.userId,
        membership: context.currentMembership,
      })

      if (!history) {
        return reply
          .status(404)
          .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
      }
      return history
    },
  )

  // ── POST /leads/:id/comments ──────────────────────────────────────────────
  fastify.post<{ Params: { id: string } }>(
    '/leads/:id/comments',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_UPDATE)],
    },
    async (request, reply) => {
      const parsed = createCommentSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send(validationErrorResponse(parsed.error.flatten().fieldErrors))
      }

      const context = request.authContext as NonNullable<typeof request.authContext>

      const comment = await createLeadComment.execute({
        leadId: request.params.id,
        userId: context.userId,
        membership: context.currentMembership,
        text: parsed.data.text,
      })

      if (!comment) {
        return reply
          .status(404)
          .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
      }
      return reply.status(201).send(comment)
    },
  )

  // ── POST /leads/:id/duplicate ─────────────────────────────────────────────
  fastify.post<{ Params: { id: string } }>(
    '/leads/:id/duplicate',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_CREATE)],
    },
    async (request, reply) => {
      const parsed = duplicateLeadSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send(validationErrorResponse(parsed.error.flatten().fieldErrors))
      }

      const context = request.authContext as NonNullable<typeof request.authContext>

      try {
        const lead = await duplicateLead.execute({
          id: request.params.id,
          userId: context.userId,
          membership: context.currentMembership,
          targetFunnelId: parsed.data.targetFunnelId,
        })

        if (!lead) {
          return reply
            .status(404)
            .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
        }
        return reply.status(201).send(lead)
      } catch (error) {
        if (error instanceof ValidationError) {
          return reply.status(400).send({ error: error.message, code: error.code, status: 400 })
        }
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── GET /leads/:id/adhesion ──────────────────────────────────────────────
  fastify.get<{ Params: { id: string } }>(
    '/leads/:id/adhesion',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_READ)],
    },
    async (request, reply) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const result = await getLeadAdhesion.execute({
        leadId: request.params.id,
        userId: context.userId,
        membership: context.currentMembership,
      })
      if (!result) {
        return reply
          .status(404)
          .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
      }
      return result
    },
  )

  // ── PUT /leads/:id/adhesion ──────────────────────────────────────────────
  fastify.put<{ Params: { id: string } }>(
    '/leads/:id/adhesion',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_UPDATE)],
    },
    async (request, reply) => {
      const parsed = saveAdhesionSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send(validationErrorResponse(parsed.error.flatten().fieldErrors))
      }
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        const adhesion = await saveLeadAdhesion.execute({
          leadId: request.params.id,
          userId: context.userId,
          membership: context.currentMembership,
          fields: parsed.data,
        })
        if (!adhesion) {
          return reply
            .status(404)
            .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
        }
        return { adhesion }
      } catch (error) {
        if (error instanceof ValidationError) {
          return reply.status(400).send({
            error: error.issues[0]?.message ?? 'Dados inválidos.',
            code: error.code,
            status: 400,
          })
        }
        // Vendedor mudando o % de uma comissão já confirmada.
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  const answerInstallmentPayment = new AnswerInstallmentPaymentUseCase(
    options.leadRepository,
    options.organizationRepository,
    options.funnelRepository,
    options.postSalePaymentRepository,
    options.leadChecklistRepository,
    toggleLeadChecklistItem,
    updateLead,
    options.activityLogRepository,
  )

  // ── POST /leads/:id/installment-payment ───────────────────────────────────
  fastify.post<{ Params: { id: string } }>(
    '/leads/:id/installment-payment',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_UPDATE)],
    },
    async (request, reply) => {
      const parsed = z.object({ paid: z.boolean() }).safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send(validationErrorResponse(parsed.error.flatten().fieldErrors))
      }
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        const result = await answerInstallmentPayment.execute({
          leadId: request.params.id,
          userId: context.userId,
          membership: context.currentMembership,
          paid: parsed.data.paid,
        })
        if (!result) {
          return reply
            .status(404)
            .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
        }
        return result
      } catch (error) {
        if (error instanceof ValidationError) {
          return reply.status(400).send({ error: error.message, code: error.code, status: 400 })
        }
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── GET /leads/:id/checklist ──────────────────────────────────────────────
  fastify.get<{ Params: { id: string } }>(
    '/leads/:id/checklist',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_READ)],
    },
    async (request, reply) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const view = await getLeadChecklist.execute({
        leadId: request.params.id,
        userId: context.userId,
        membership: context.currentMembership,
      })
      if (!view) {
        return reply
          .status(404)
          .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
      }
      return view
    },
  )

  // ── PUT /leads/:id/checklist/:itemKey ─────────────────────────────────────
  fastify.put<{ Params: { id: string; itemKey: string } }>(
    '/leads/:id/checklist/:itemKey',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_UPDATE)],
    },
    async (request, reply) => {
      const parsed = z.object({ checked: z.boolean() }).safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send(validationErrorResponse(parsed.error.flatten().fieldErrors))
      }
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        const view = await toggleLeadChecklistItem.execute({
          leadId: request.params.id,
          userId: context.userId,
          membership: context.currentMembership,
          itemKey: request.params.itemKey,
          checked: parsed.data.checked,
        })
        if (!view) {
          return reply
            .status(404)
            .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
        }
        return view
      } catch (error) {
        if (error instanceof ValidationError) {
          return reply.status(400).send({ error: error.message, code: error.code, status: 400 })
        }
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── GET /leads/:id/adhesion/documents ────────────────────────────────────
  fastify.get<{ Params: { id: string } }>(
    '/leads/:id/adhesion/documents',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_READ)],
    },
    async (request, reply) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const documents = await listAdhesionDocuments.execute({
        leadId: request.params.id,
        userId: context.userId,
        membership: context.currentMembership,
      })
      if (!documents) {
        return reply
          .status(404)
          .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
      }
      // O caminho interno no Storage não sai da API — só o link temporário.
      return { documents: documents.map(({ storagePath: _path, ...document }) => document) }
    },
  )

  // ── POST /leads/:id/adhesion/documents ───────────────────────────────────
  fastify.post<{ Params: { id: string } }>(
    '/leads/:id/adhesion/documents',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_UPDATE)],
    },
    async (request, reply) => {
      const file = await request.file()
      if (!file) {
        return reply
          .status(400)
          .send({ error: 'Nenhum arquivo enviado.', code: 'VALIDATION_ERROR', status: 400 })
      }
      // Os campos de texto vêm antes do arquivo no formulário. "kind" só o
      // app antigo manda (tipo do checklist antigo).
      const textField = (key: string): string => {
        const field = file.fields[key]
        return field && !Array.isArray(field) && 'value' in field ? String(field.value) : ''
      }
      const name = textField('name')
      const kind = textField('kind')
      const data = await file.toBuffer()

      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        const document = await uploadAdhesionDocument.execute({
          leadId: request.params.id,
          userId: context.userId,
          membership: context.currentMembership,
          name,
          kind,
          fileName: file.filename,
          contentType: file.mimetype,
          data,
        })
        if (!document) {
          return reply
            .status(404)
            .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
        }
        const { storagePath: _path, ...publicDocument } = document
        return reply.status(201).send({ document: publicDocument })
      } catch (error) {
        if (error instanceof ValidationError) {
          return reply.status(400).send({
            error: error.issues[0]?.message ?? 'Arquivo inválido.',
            code: error.code,
            status: 400,
          })
        }
        throw error
      }
    },
  )

  // ── PATCH /leads/:id/adhesion/documents/:documentId ──────────────────────
  fastify.patch<{ Params: { id: string; documentId: string } }>(
    '/leads/:id/adhesion/documents/:documentId',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_UPDATE)],
    },
    async (request, reply) => {
      const notFound = {
        error: 'Documento não encontrado.',
        code: 'DOCUMENT_NOT_FOUND',
        status: 404,
      }
      if (!z.string().uuid().safeParse(request.params.documentId).success) {
        return reply.status(404).send(notFound)
      }
      const body = z.object({ name: z.string() }).safeParse(request.body)
      if (!body.success) {
        return reply
          .status(400)
          .send({ error: 'Dê um nome ao anexo.', code: 'VALIDATION_ERROR', status: 400 })
      }
      const context = request.authContext as NonNullable<typeof request.authContext>
      try {
        const document = await renameAdhesionDocument.execute({
          leadId: request.params.id,
          userId: context.userId,
          membership: context.currentMembership,
          documentId: request.params.documentId,
          name: body.data.name,
        })
        if (!document) return reply.status(404).send(notFound)
        const { storagePath: _path, ...publicDocument } = document
        return reply.send({ document: publicDocument })
      } catch (error) {
        if (error instanceof ValidationError) {
          return reply.status(400).send({
            error: error.issues[0]?.message ?? 'Nome inválido.',
            code: error.code,
            status: 400,
          })
        }
        throw error
      }
    },
  )

  // ── DELETE /leads/:id/adhesion/documents/:documentId ─────────────────────
  fastify.delete<{ Params: { id: string; documentId: string } }>(
    '/leads/:id/adhesion/documents/:documentId',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_UPDATE)],
    },
    async (request, reply) => {
      const notFound = {
        error: 'Documento não encontrado.',
        code: 'DOCUMENT_NOT_FOUND',
        status: 404,
      }
      if (!z.string().uuid().safeParse(request.params.documentId).success) {
        return reply.status(404).send(notFound)
      }
      const context = request.authContext as NonNullable<typeof request.authContext>
      const deleted = await deleteAdhesionDocument.execute({
        leadId: request.params.id,
        userId: context.userId,
        membership: context.currentMembership,
        documentId: request.params.documentId,
      })
      if (!deleted) return reply.status(404).send(notFound)
      return reply.status(204).send()
    },
  )

  // ── POST /leads/:id/proposals/:proposalId/share ──────────────────────────
  fastify.post<{ Params: { id: string; proposalId: string } }>(
    '/leads/:id/proposals/:proposalId/share',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_READ)],
    },
    async (request, reply) => {
      const context = request.authContext as NonNullable<typeof request.authContext>
      const notFound = {
        error: 'Proposta não encontrada.',
        code: 'PROPOSAL_NOT_FOUND',
        status: 404,
      }
      if (!z.string().uuid().safeParse(request.params.proposalId).success) {
        return reply.status(404).send(notFound)
      }

      const result = await shareLeadProposal.execute({
        leadId: request.params.id,
        proposalId: request.params.proposalId,
        userId: context.userId,
        membership: context.currentMembership,
      })
      if (!result) return reply.status(404).send(notFound)
      return result
    },
  )

  // ── GET /leads/:id/proposals ─────────────────────────────────────────────
  fastify.get<{ Params: { id: string } }>(
    '/leads/:id/proposals',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_READ)],
    },
    async (request, reply) => {
      const context = request.authContext as NonNullable<typeof request.authContext>

      const proposals = await listLeadProposals.execute({
        leadId: request.params.id,
        userId: context.userId,
        membership: context.currentMembership,
      })

      if (!proposals) {
        return reply
          .status(404)
          .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
      }
      return { proposals }
    },
  )

  // ── POST /leads/:id/proposals ────────────────────────────────────────────
  fastify.post<{ Params: { id: string } }>(
    '/leads/:id/proposals',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_UPDATE)],
    },
    async (request, reply) => {
      const parsed = createProposalSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send(validationErrorResponse(parsed.error.flatten().fieldErrors))
      }

      const context = request.authContext as NonNullable<typeof request.authContext>

      try {
        const proposal = await createLeadProposal.execute({
          leadId: request.params.id,
          userId: context.userId,
          membership: context.currentMembership,
          downPaymentCents: parsed.data.downPaymentCents,
          termMonths: parsed.data.termMonths,
          tableName: parsed.data.tableName,
          installments: parsed.data.installments ?? null,
        })

        if (!proposal) {
          return reply
            .status(404)
            .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
        }
        return reply.status(201).send(proposal)
      } catch (error) {
        if (error instanceof ValidationError) {
          return reply.status(400).send({ error: error.message, code: error.code, status: 400 })
        }
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── PATCH /leads/:id ──────────────────────────────────────────────────────
  fastify.patch<{ Params: { id: string } }>(
    '/leads/:id',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_UPDATE)],
    },
    async (request, reply) => {
      const parsed = updateLeadSchema.safeParse(request.body)
      if (!parsed.success) {
        return reply.status(400).send(validationErrorResponse(parsed.error.flatten().fieldErrors))
      }

      const context = request.authContext as NonNullable<typeof request.authContext>

      // Reatribuir responsável exige uma permission adicional — MANAGER/ADMIN a
      // possuem, SELLER não (ver apps/api/src/auth/permissions.ts).
      if (
        parsed.data.assignedUserId !== undefined &&
        !context.currentMembership.permissions.includes(Permission.LEAD_ASSIGN)
      ) {
        return reply.status(403).send({
          error: 'Ação não autorizada. Permissão necessária: lead.assign.',
          code: AuthErrorCode.PERMISSION_DENIED,
          status: 403,
        })
      }

      // Marcar como Perdido (lost: true) qualquer um com lead.update pode —
      // reabrir (lost: false) exige lead.manage_lost. SELLER não tem.
      if (
        parsed.data.lost === false &&
        !context.currentMembership.permissions.includes(Permission.LEAD_MANAGE_LOST)
      ) {
        return reply.status(403).send({
          error: 'Ação não autorizada. Permissão necessária: lead.manage_lost.',
          code: AuthErrorCode.PERMISSION_DENIED,
          status: 403,
        })
      }

      try {
        const lead = await updateLead.execute({
          id: request.params.id,
          userId: context.userId,
          membership: context.currentMembership,
          changes: parsed.data,
        })

        if (!lead) {
          return reply
            .status(404)
            .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
        }
        return lead
      } catch (error) {
        // Ganho no Comercial com a ficha de adesão incompleta: o front mostra
        // o que falta (rótulos na ordem do checklist).
        if (error instanceof AdhesionIncompleteError) {
          return reply.status(400).send({
            error: error.issues[0]?.message ?? 'Preencha a ficha de adesão antes do Ganho.',
            code: ADHESION_INCOMPLETE_CODE,
            status: 400,
            missing: error.missing,
          })
        }
        if (error instanceof ValidationError) {
          return reply.status(400).send({ error: error.message, code: error.code, status: 400 })
        }
        if (error instanceof AuthorizationError) {
          return reply.status(403).send({ error: error.message, code: error.code, status: 403 })
        }
        throw error
      }
    },
  )

  // ── DELETE /leads/:id ─────────────────────────────────────────────────────
  fastify.delete<{ Params: { id: string } }>(
    '/leads/:id',
    {
      preHandler: [authMiddleware, tenantMiddleware, requirePermission(Permission.LEAD_DELETE)],
    },
    async (request, reply) => {
      const context = request.authContext as NonNullable<typeof request.authContext>

      let deleted: boolean
      try {
        deleted = await deleteLead.execute({
          id: request.params.id,
          userId: context.userId,
          membership: context.currentMembership,
        })
      } catch (error) {
        // Lead ganho é uma venda: não pode ser apagado (reabrir antes).
        if (error instanceof WonLeadNotDeletableError) {
          return reply
            .status(409)
            .send({ error: error.message, code: WON_LEAD_NOT_DELETABLE_CODE, status: 409 })
        }
        throw error
      }

      if (!deleted) {
        return reply
          .status(404)
          .send({ error: 'Lead não encontrado.', code: 'LEAD_NOT_FOUND', status: 404 })
      }
      return reply.status(204).send()
    },
  )
}
