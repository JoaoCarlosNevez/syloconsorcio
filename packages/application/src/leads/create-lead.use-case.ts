// CreateLeadUseCase — cria um lead na organização ativa do Membership.
//
// Leads sempre nascem na organização em que o usuário está operando
// (currentMembership.organizationId) — nunca numa organização informada pelo cliente.
// Nascem sempre no primeiro estágio (position 0) do funil informado.
//
// Telefone é único por organização — 2 vendedores não podem cadastrar o mesmo
// lead; prioridade é de quem cadastrou primeiro. Essa checagem NÃO se aplica à
// duplicação "passar o bastão" (ver duplicate-lead-record.ts), que chama
// leadRepository.create() diretamente: ali não é uma disputa entre vendedores,
// é o mesmo negócio sendo encaminhado de propósito pra outro setor/funil.
//
// Card criado direto no ADM é uma venda (quem não usa o Comercial): nascem as
// comissões, com a entrada no ADM no lugar do Ganho. Vendedor: o responsável
// pelo card ou, sem ele, quem criou — a ficha de adesão salva depois acerta o
// vendedor e as cotas.

import { type Role, ValidationError } from '@sylocrm/domain'
import { syncLeadCommissions } from '../commissions/commission.use-cases'
import { INACTIVE_FUNNEL_MESSAGE, assertCanChangeLeadsInFunnel } from '../funnels/system-funnels'
import { type IActivityLogRepository, NO_OP_ACTIVITY_LOG } from '../ports/activity-log.repository'
import type { ICommissionRepository } from '../ports/commission.repository'
import type { IFunnelRepository } from '../ports/funnel.repository'
import type { ILeadRepository, LeadRecord } from '../ports/lead.repository'
import type { UseCase } from '../ports/use-case'

export interface CreateLeadInput {
  organizationId: string
  funnelId: string
  assignedUserId?: string | null
  name: string
  phone: string
  email?: string | null
  segment: string
  valueCents: number
  quotaCount?: number
  source: string
  notes?: string | null
  /** Quem está criando — registrado no log de atividades. */
  createdByUserId?: string
  /** Papel de quem cria — Vendedor não cria lead no funil ADM. Ausente
   * (webhook, sistema) = sem essa restrição. */
  actorRole?: Role
}

export class CreateLeadUseCase implements UseCase<CreateLeadInput, LeadRecord> {
  constructor(
    private readonly leadRepository: ILeadRepository,
    private readonly funnelRepository: IFunnelRepository,
    private readonly activityLog: IActivityLogRepository = NO_OP_ACTIVITY_LOG,
    private readonly commissionRepository: ICommissionRepository | null = null,
  ) {}

  async execute(input: CreateLeadInput): Promise<LeadRecord> {
    const funnel = await this.funnelRepository.findById(input.funnelId, input.organizationId)
    if (!funnel) {
      throw new ValidationError([{ field: 'funnelId', message: 'Funil não encontrado.' }])
    }
    if (funnel.isActive === false) {
      throw new ValidationError([{ field: 'funnelId', message: INACTIVE_FUNNEL_MESSAGE }])
    }
    if (input.actorRole) assertCanChangeLeadsInFunnel(funnel, { role: input.actorRole })
    const firstStage = funnel.stages[0]
    if (!firstStage) {
      throw new ValidationError([{ field: 'funnelId', message: 'O funil não tem nenhum estágio.' }])
    }

    const existing = await this.leadRepository.findByPhone(input.organizationId, input.phone)
    if (existing) {
      throw new ValidationError([
        { field: 'phone', message: 'Já existe um lead cadastrado com este telefone.' },
      ])
    }

    const { createdByUserId, actorRole: _actorRole, ...leadInput } = input
    const lead = await this.leadRepository.create({ ...leadInput, stageId: firstStage.id })

    await this.activityLog.record({
      organizationId: lead.organizationId,
      actorUserId: createdByUserId ?? null,
      action: 'lead.created',
      entityType: 'lead',
      entityId: lead.id,
      entityLabel: lead.name,
      metadata: {
        funnelName: funnel.name,
        stageName: firstStage.name,
        valueCents: lead.valueCents,
        segment: lead.segment,
        source: lead.source,
      },
    })

    const seller = lead.assignedUserId ?? createdByUserId
    if (this.commissionRepository && funnel.kind === 'BACKOFFICE' && seller) {
      await syncLeadCommissions(this.commissionRepository, {
        lead,
        quotas: [],
        adhesionSellerUserId: null,
        fallbackSellerUserId: seller,
        mode: 'create',
        soldAt: lead.createdAt,
      })
    }

    return lead
  }
}
