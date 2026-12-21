// UpdateLeadUseCase — atualiza um lead dentro do escopo do usuário.
//
// Quando `assignedUserId` muda, registra a mudança em lead_assignment_history
// (AGENTS.md §10 — "o modelo deve permitir histórico de atribuição").
// A checagem de Permission (lead.update / lead.assign) acontece na camada HTTP.
//
// Marcar como Ganho (won: true) só é permitido a partir da ÚLTIMA etapa (por
// posição) do funil do lead — não dá pra "ganhar" um lead que ainda não passou
// pelas etapas anteriores. Ganho/Perdido são independentes do estágio (ver
// plano "Múltiplos funis customizáveis") — reabrir (won: false) nunca mexe em
// stageId, só limpa wonAt.
//
// Funis fixos (ver funnels/system-funnels.ts): o Ganho passa o lead adiante
// — Comercial (ou funil de vendas extra) → ADM → Pós-venda. A cópia leva a
// ficha de adesão e os documentos, nasce na primeira etapa e mantém o
// vendedor como responsável. Ganho no Pós-venda é o fim. O Vendedor não
// altera leads do funil ADM (só acompanha).
//
// Ganho no Comercial exige a ficha de adesão completa (AdhesionIncompleteError,
// ver adhesion-requirements.ts). Os outros caminhos que marcam Ganho passam
// todos por aqui: o checklist do ADM (Efetivado) e a resposta do boleto no
// Pós-venda, que não são Comercial; webhook e duplicação não marcam Ganho.
//
// Telefone é único por organização — editar o telefone de um lead pra um que
// já pertence a outro lead da mesma org é rejeitado (mesma regra da criação,
// ver create-lead.use-case.ts).
//
// Ganho no Comercial (ou funil de vendas extra) também cria as comissões do
// vendedor, uma por cota da ficha; reabrir apaga as não pagas (ver
// commissions/commission.use-cases.ts).
//
// Tirar o lead da primeira etapa do funil grava o primeiro contato dele
// (firstContactAt), se ainda não havia — os outros dois eventos de contato são
// tarefa do lead concluída e comentário no lead.
//
// Cada efeito da atualização vira um evento no log de atividades: mudança de
// etapa, de responsável, Ganho/Perdido/reabertura, edição de campos e a cópia
// automática do "passar o bastão".

import { ValidationError } from '@sylocrm/domain'
import type { MembershipContext } from '../auth/auth-context'
import { syncLeadCommissions } from '../commissions/commission.use-cases'
import { checklistFor } from '../funnels/funnel-checklists'
import { assertCanChangeLeadsInFunnel, winTargetFunnel } from '../funnels/system-funnels'
import {
  type ActivityMetadata,
  type IActivityLogRepository,
  NO_OP_ACTIVITY_LOG,
  type NewActivityEntry,
} from '../ports/activity-log.repository'
import type { ICommissionRepository } from '../ports/commission.repository'
import {
  type FunnelRecord,
  type IFunnelRepository,
  isSalesFunnelKind,
} from '../ports/funnel.repository'
import type { ILeadAdhesionRepository } from '../ports/lead-adhesion.repository'
import type { ILeadChecklistRepository } from '../ports/lead-checklist.repository'
import type { ILeadRepository, LeadRecord, UpdateLeadInput } from '../ports/lead.repository'
import type { IOrganizationRepository } from '../ports/organization.repository'
import type { IStorageProvider } from '../ports/storage.provider'
import type { UseCase } from '../ports/use-case'
import { AdhesionIncompleteError, missingAdhesionForWin } from './adhesion-requirements'
import { copyLeadAdhesion } from './copy-lead-adhesion'
import { duplicateLeadRecord } from './duplicate-lead-record'
import { resolveLeadScope } from './lead-scope'
import { resolveLostReason } from './lost-reasons'
import {
  type NetworkBackofficeNotifier,
  notifyNetworkBackoffice,
} from './notify-network-backoffice'

export interface UpdateLeadUseCaseInput {
  id: string
  userId: string
  membership: MembershipContext
  /** lostReasonOther: texto livre quando lostReason é "Outro" (ver lost-reasons.ts). */
  changes: UpdateLeadInput & { lostReasonOther?: string }
}

/** Campos "de ficha" — mudanças neles viram um evento lead.updated. Etapa,
 * responsável e Ganho/Perdido têm eventos próprios. */
const EDITABLE_FIELDS = [
  'name',
  'phone',
  'email',
  'segment',
  'valueCents',
  'quotaCount',
  'source',
  'tags',
  'notes',
  'profession',
  'incomeCents',
  'maritalStatus',
  'cpf',
] as const satisfies readonly (keyof UpdateLeadInput & keyof LeadRecord)[]

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export class UpdateLeadUseCase implements UseCase<UpdateLeadUseCaseInput, LeadRecord | null> {
  constructor(
    private readonly leadRepository: ILeadRepository,
    private readonly organizationRepository: IOrganizationRepository,
    private readonly funnelRepository: IFunnelRepository,
    private readonly activityLog: IActivityLogRepository = NO_OP_ACTIVITY_LOG,
    /** Pra levar a ficha de adesão e os documentos pro card do ADM. Sem eles
     * (testes antigos), o card nasce só com os dados do lead. */
    private readonly adhesionCopy: {
      leadAdhesionRepository: ILeadAdhesionRepository
      storage: IStorageProvider
    } | null = null,
    /** Pra exigir o checklist completo antes do Ganho no ADM. */
    private readonly checklistRepository: ILeadChecklistRepository | null = null,
    /** Pra criar as comissões no Ganho do Comercial (e apagar ao reabrir). */
    private readonly commissionRepository: ICommissionRepository | null = null,
    /** Pra avisar o Administrativo do Master quando um card chega no ADM. */
    private readonly networkBackoffice: NetworkBackofficeNotifier | null = null,
  ) {}

  async execute(input: UpdateLeadUseCaseInput): Promise<LeadRecord | null> {
    const scope = await resolveLeadScope(
      input.membership,
      input.userId,
      this.organizationRepository,
    )

    const isReassigning = input.changes.assignedUserId !== undefined
    const isMarkingWon = input.changes.won === true
    // Estado anterior — base da validação de telefone e de Ganho, do histórico
    // de atribuição e dos eventos do log de atividades.
    const before = await this.leadRepository.findById(input.id, scope)

    const currentFunnel = before
      ? await this.funnelRepository.findById(before.funnelId, before.organizationId)
      : null
    assertCanChangeLeadsInFunnel(currentFunnel, input.membership)

    // Só valida unicidade se o telefone mudou de fato: o modal de edição sempre
    // reenvia o telefone, e cópias do lead em outros funis (duplicateLeadRecord)
    // compartilham o mesmo número — validar sempre travaria qualquer edição.
    const newPhone = input.changes.phone
    if (
      newPhone !== undefined &&
      newPhone.replace(/\D/g, '') !== before?.phone.replace(/\D/g, '')
    ) {
      const existing = await this.leadRepository.findByPhone(
        input.membership.organizationId,
        newPhone,
        input.id,
      )
      if (existing) {
        throw new ValidationError([
          { field: 'phone', message: 'Já existe um lead cadastrado com este telefone.' },
        ])
      }
    }

    // Perder exige motivo — é o que diz ao gestor onde o time está perdendo
    // venda. O motivo vem da lista fixa da organização (Configurações) ou é
    // "Outro" com texto livre (ver lost-reasons.ts).
    const { lostReasonOther, ...requested } = input.changes
    let lostReason: string | undefined
    if (requested.lost === true && before) {
      const chosen = requested.lostReason?.trim()
      if (chosen) {
        const organization = await this.organizationRepository.findById(before.organizationId)
        lostReason = resolveLostReason(organization?.lostReasons ?? [], chosen, lostReasonOther)
      } else if (!before.lostAt) {
        throw new ValidationError([{ field: 'lostReason', message: 'Informe o motivo da perda.' }])
      }
    }
    // Lead já perdido marcado de novo sem motivo mantém o motivo que tinha.
    const changes: UpdateLeadInput =
      requested.lost === true
        ? { ...requested, lostReason: lostReason || before?.lostReason || undefined }
        : requested

    let wonFunnel: FunnelRecord | null = null
    if (isMarkingWon && before) {
      wonFunnel = currentFunnel
      // ADM: o Ganho (Efetivado) só sai com o checklist inteiro marcado.
      const required = wonFunnel ? checklistFor(wonFunnel.kind) : []
      if (wonFunnel?.kind === 'BACKOFFICE' && this.checklistRepository && required.length > 0) {
        const checked = new Set(
          (await this.checklistRepository.listChecked(before.id)).map((item) => item.itemKey),
        )
        const missing = required.filter((item) => !checked.has(item.key))
        if (missing.length > 0) {
          throw new ValidationError([
            {
              field: 'won',
              message: `Marque o checklist do ADM antes de efetivar: falta ${missing
                .map((item) => item.label)
                .join(', ')}.`,
            },
          ])
        }
      }
      const lastStage = wonFunnel?.stages[wonFunnel.stages.length - 1]
      if (!lastStage || before.stageId !== lastStage.id) {
        throw new ValidationError([
          {
            field: 'won',
            message: 'Só é possível marcar como Ganho a partir da última etapa do funil.',
          },
        ])
      }
      // Comercial: o Ganho só sai com a ficha de adesão completa (dados da
      // venda, pessoais e de cada cota, com a comissão) — ver
      // adhesion-requirements.ts. Vale pra todo mundo, inclusive o Super Admin.
      if (wonFunnel?.kind === 'COMMERCIAL' && !before.wonAt) {
        const adhesion = this.adhesionCopy
          ? await this.adhesionCopy.leadAdhesionRepository.findByLead(before.id)
          : null
        const missing = missingAdhesionForWin(
          before,
          adhesion,
          wonFunnel.adhesionHiddenFields ?? [],
        )
        if (missing.length > 0) throw new AdhesionIncompleteError(missing)
      }
    }

    const updatedRow = await this.leadRepository.update(input.id, scope, changes)
    if (!updatedRow) return null
    const updated = await this.recordFirstContactOnStageExit(before, currentFunnel, updatedRow)

    if (isReassigning && before && before.assignedUserId !== updated.assignedUserId) {
      await this.leadRepository.recordAssignmentChange({
        leadId: updated.id,
        fromUserId: before.assignedUserId,
        toUserId: updated.assignedUserId,
        changedByUserId: input.userId,
      })
    }

    if (before) await this.recordActivity(input.userId, before, updated, input.changes)

    // Só no Ganho de verdade (não reenvio de won: true num lead já ganho).
    const isNewWin = isMarkingWon && !before?.wonAt && updated.wonAt && wonFunnel
    const isSale = Boolean(wonFunnel && isSalesFunnelKind(wonFunnel.kind))
    // Pula funil desligado (ADM desligado: o Ganho vai direto pro Pós-venda).
    const targetFunnel =
      isNewWin && wonFunnel
        ? await winTargetFunnel(this.funnelRepository, updated.organizationId, wonFunnel.kind)
        : null
    if (isNewWin && wonFunnel && (targetFunnel || (isSale && this.commissionRepository))) {
      const adhesion = this.adhesionCopy
        ? await this.adhesionCopy.leadAdhesionRepository.findByLead(updated.id)
        : null
      // Venda com várias cotas: um card por cota (cada uma é digitada, paga
      // e contemplada separado). Com uma cota (ou sem ficha), um card só.
      const quotas = adhesion?.quotas ?? []
      // A comissão nasce na venda — mesmo com o ADM desligado.
      if (isSale && this.commissionRepository) {
        await syncLeadCommissions(this.commissionRepository, {
          lead: updated,
          quotas,
          adhesionSellerUserId: adhesion?.sellerUserId ?? null,
          fallbackSellerUserId: input.userId,
          mode: 'create',
        })
      }
      const perQuota = quotas.length > 1
      const copies = perQuota ? quotas.map((quota, index) => ({ quota, index })) : [null]
      if (targetFunnel) {
        for (const item of copies) {
          const overrides = item
            ? {
                name: `${updated.name} — Cota ${item.index + 1}/${quotas.length}${
                  item.quota.groupCode ? ` · Grupo ${item.quota.groupCode}` : ''
                }`,
                valueCents: item.quota.assetValueCents ?? updated.valueCents,
                quotaCount: 1,
              }
            : {}
          const copy = await duplicateLeadRecord(
            this.leadRepository,
            this.funnelRepository,
            updated,
            wonFunnel.name,
            targetFunnel.id,
            overrides,
          )
          if (this.adhesionCopy) {
            await copyLeadAdhesion(
              this.adhesionCopy.leadAdhesionRepository,
              this.adhesionCopy.storage,
              updated,
              copy,
              input.userId,
              item ? item.index : undefined,
            )
          }
          await this.activityLog.record({
            organizationId: updated.organizationId,
            actorUserId: null,
            action: 'lead.duplicated',
            entityType: 'lead',
            entityId: copy.id,
            entityLabel: copy.name,
            metadata: {
              fromFunnelName: wonFunnel.name,
              toFunnelName: targetFunnel.name,
              automatic: true,
              ...(item ? { quota: item.index + 1, quotaTotal: quotas.length } : {}),
            },
          })
          if (targetFunnel.kind === 'BACKOFFICE' && this.networkBackoffice) {
            await notifyNetworkBackoffice(copy, this.organizationRepository, this.networkBackoffice)
          }
        }
      }
    }

    // Reaberto: a venda não aconteceu (ainda) — as comissões não pagas somem.
    if (input.changes.won === false && before?.wonAt && !updated.wonAt) {
      await this.commissionRepository?.deleteUnpaid(updated.id)
    }

    return updated
  }

  /** Sair da primeira etapa do funil conta como contato: grava o primeiro
   * contato do lead (se ainda não há) e devolve o lead já com ele. */
  private async recordFirstContactOnStageExit(
    before: LeadRecord | null,
    funnel: FunnelRecord | null,
    updated: LeadRecord,
  ): Promise<LeadRecord> {
    if (!before || before.firstContactAt || before.stageId === updated.stageId) return updated
    const firstStage = funnel?.stages.reduce<FunnelRecord['stages'][number] | null>(
      (first, stage) => (!first || stage.position < first.position ? stage : first),
      null,
    )
    if (!firstStage || before.stageId !== firstStage.id) return updated
    await this.leadRepository.markFirstContact(updated.id, updated.stageChangedAt)
    return { ...updated, firstContactAt: updated.firstContactAt ?? updated.stageChangedAt }
  }

  private async recordActivity(
    actorUserId: string,
    before: LeadRecord,
    after: LeadRecord,
    changes: UpdateLeadInput,
  ): Promise<void> {
    const entries: NewActivityEntry[] = []
    const base = {
      organizationId: after.organizationId,
      actorUserId,
      entityType: 'lead' as const,
      entityId: after.id,
      entityLabel: after.name,
    }
    const push = (action: NewActivityEntry['action'], metadata: ActivityMetadata = {}) =>
      entries.push({ ...base, action, metadata })

    if (changes.stageId !== undefined && before.stageId !== after.stageId) {
      const funnel = await this.funnelRepository.findById(after.funnelId, after.organizationId)
      const stageName = (id: string) => funnel?.stages.find((s) => s.id === id)?.name ?? null
      push('lead.stage_changed', {
        fromStage: stageName(before.stageId),
        toStage: stageName(after.stageId),
        funnelName: funnel?.name ?? null,
      })
    }

    if (changes.assignedUserId !== undefined && before.assignedUserId !== after.assignedUserId) {
      push('lead.assigned', { fromUserId: before.assignedUserId, toUserId: after.assignedUserId })
    }

    if (changes.won === true && !before.wonAt && after.wonAt) {
      push('lead.won', { valueCents: after.valueCents })
    }
    if (changes.lost === true && !before.lostAt && after.lostAt) {
      push('lead.lost', { valueCents: after.valueCents, reason: after.lostReason })
    }
    if (changes.won === false && before.wonAt && !after.wonAt) {
      push('lead.reopened', { from: 'won' })
    }
    if (changes.lost === false && before.lostAt && !after.lostAt) {
      push('lead.reopened', { from: 'lost' })
    }

    const changedFields = EDITABLE_FIELDS.filter(
      (field) => changes[field] !== undefined && !sameValue(before[field], after[field]),
    )
    if (changedFields.length > 0) {
      push('lead.updated', { fields: [...changedFields] })
    }

    for (const entry of entries) await this.activityLog.record(entry)
  }
}
