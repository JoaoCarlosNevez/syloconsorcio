// useMobileLead — o lead aberto no app do celular e as ações de rua: registrar
// ligação/visita (como tarefa já concluída, que conta no histórico e na
// ofensiva), mudar etapa, ganhar, perder, comentar e reenviar a proposta.
// Nos funis ADM e Pós-venda, o checklist e a parcela pagou/não pagou; pra
// quem distribui leads, a troca de responsável. No Comercial, o Ganho só
// sai com a ficha de adesão completa (wonBlockers — a API também barra).

import { useCallback, useMemo } from 'react'
import { wonBlockers as adhesionWonBlockers, buildAdhesionForm } from '../lib/adhesion-checklist'
import { toCardData } from '../lib/lead-adapters'
import { proposalShareUrl } from '../lib/leads-api'
import { tomorrowAtTen } from '../lib/mobile'
import { useFunnelsQuery } from './useFunnels'
import {
  useAnswerInstallmentPayment,
  useCreateLeadComment,
  useLeadAdhesionQuery,
  useLeadChecklistQuery,
  useLeadHistoryQuery,
  useLeadProposalsQuery,
  useLeadQuery,
  useSetLeadChecklistItem,
  useShareLeadProposal,
  useUpdateLead,
} from './useLeads'
import { useMobileProfile } from './useMobileProfile'
import { useActiveOrganization } from './useOrganization'
import { useCreateTask, useTasksQuery } from './useTasks'
import { useTeamMembersQuery } from './useTeam'

export type CallResult = 'atendeu' | 'nao_atendeu'

export function useMobileLead(leadId: string) {
  const { organizationId, membership } = useActiveOrganization()
  const lead = useLeadQuery(organizationId, leadId)
  const funnels = useFunnelsQuery(organizationId)
  const history = useLeadHistoryQuery(organizationId, leadId)
  const proposals = useLeadProposalsQuery(organizationId, leadId)
  const openTasks = useTasksQuery(organizationId, { leadId, status: 'abertas', pageSize: 20 })
  const updateLead = useUpdateLead(organizationId)
  const createTask = useCreateTask(organizationId)
  const createComment = useCreateLeadComment(organizationId, leadId)
  const shareProposal = useShareLeadProposal(organizationId, leadId)
  const { canAssign } = useMobileProfile()
  const team = useTeamMembersQuery(organizationId)
  const setChecklistItem = useSetLeadChecklistItem(organizationId, leadId)
  const answerPayment = useAnswerInstallmentPayment(organizationId, leadId)

  const funnel = useMemo(
    () => funnels.data?.funnels.find((f) => f.id === lead.data?.funnelId) ?? null,
    [funnels.data, lead.data?.funnelId],
  )
  const stages = funnel?.stages ?? []
  const stageIndex = stages.findIndex((stage) => stage.id === lead.data?.stageId)
  /** ADM e Pós-venda: etapas fixas, checklist no lugar de ganho/perdido. */
  const isSystemFunnel = funnel?.kind === 'BACKOFFICE' || funnel?.kind === 'POST_SALE'
  const checklist = useLeadChecklistQuery(organizationId, leadId, isSystemFunnel)
  // Ficha de adesão: só no Comercial (o ADM segue o checklist dele).
  const adhesion = useLeadAdhesionQuery(organizationId, isSystemFunnel ? '' : leadId)

  /** O que falta na ficha pra marcar Ganho (sem documentos); null enquanto
   * carrega — aí a confirmação abre e a API decide. */
  const wonBlockers = useMemo((): string[] | null => {
    if (isSystemFunnel || !lead.data || !adhesion.data) return null
    const saved = adhesion.data.adhesion
    if (!saved) return adhesionWonBlockers(null)
    const hidden = funnel?.adhesionHiddenFields ?? []
    const card = toCardData(lead.data, stages)
    const latestProposal = proposals.data?.proposals[0] ?? null
    return adhesionWonBlockers(buildAdhesionForm(card, saved, latestProposal), hidden)
  }, [isSystemFunnel, lead.data, adhesion.data, stages, proposals.data, funnel])
  const assignees = (team.data?.members ?? []).filter((m) => m.status === 'ACTIVE')
  const assigneeName = (userId: string | null) =>
    userId ? (assignees.find((m) => m.userId === userId)?.name ?? null) : null
  /** Nome de qualquer membro (inclusive inativo) — quem marcou o checklist. */
  const memberName = (userId: string | null) => {
    const member = (team.data?.members ?? []).find((m) => m.userId === userId)
    return member ? (member.name ?? member.email) : null
  }
  /** Funil ADM: o Vendedor só acompanha — quem move, marca e edita é o
   * Administrativo (a API também barra). Igual ao web. */
  const isFollowOnly = funnel?.kind === 'BACKOFFICE' && membership?.role === 'SELLER'

  const logDone = useCallback(
    (type: 'Ligação' | 'Visita', title: string, notes?: string) =>
      createTask.mutateAsync({
        leadId,
        type,
        title,
        notes: notes ?? null,
        dueAt: new Date().toISOString(),
        status: 'concluida',
      }),
    [createTask, leadId],
  )

  const registerCall = useCallback(
    async (result: CallResult, scheduleReturn: boolean) => {
      await logDone(
        'Ligação',
        result === 'atendeu' ? 'Ligação feita · atendeu' : 'Tentativa de ligação · não atendeu',
      )
      if (scheduleReturn) {
        await createTask.mutateAsync({
          leadId,
          type: 'Ligação',
          title: `Retornar ligação${lead.data ? ` para ${lead.data.name}` : ''}`,
          dueAt: tomorrowAtTen(new Date()).toISOString(),
        })
      }
    },
    [createTask, lead.data, leadId, logDone],
  )

  /** Visita feita também leva o card pra etapa "Visita", se ainda estiver antes. */
  const registerVisit = useCallback(async () => {
    await logDone('Visita', 'Visita feita')
    const visitIndex = stages.findIndex((stage) => stage.name.toLowerCase() === 'visita')
    const visitStage = stages[visitIndex]
    if (visitStage && stageIndex >= 0 && stageIndex < visitIndex) {
      await updateLead.mutateAsync({ id: leadId, payload: { stageId: visitStage.id } })
    }
  }, [leadId, logDone, stageIndex, stages, updateLead])

  const moveToStage = useCallback(
    (stageId: string) => updateLead.mutateAsync({ id: leadId, payload: { stageId } }),
    [leadId, updateLead],
  )

  const markWon = useCallback(
    () => updateLead.mutateAsync({ id: leadId, payload: { won: true } }),
    [leadId, updateLead],
  )

  const markLost = useCallback(
    (reason: { lostReason: string; lostReasonOther?: string }) =>
      updateLead.mutateAsync({ id: leadId, payload: { lost: true, ...reason } }),
    [leadId, updateLead],
  )

  const assignTo = useCallback(
    (userId: string | null) =>
      updateLead.mutateAsync({ id: leadId, payload: { assignedUserId: userId } }),
    [leadId, updateLead],
  )

  /** Gera (ou reaproveita) o link público e devolve a URL pra mandar. */
  const proposalLink = useCallback(
    async (proposalId: string, existingToken: string | null) => {
      const token = existingToken ?? (await shareProposal.mutateAsync(proposalId)).shareToken
      return proposalShareUrl(token)
    },
    [shareProposal],
  )

  return {
    lead,
    funnel,
    stages,
    stageIndex,
    isSystemFunnel,
    checklist,
    toggleChecklistItem: setChecklistItem.mutateAsync,
    isTogglingChecklist: setChecklistItem.isPending,
    answerPayment: answerPayment.mutateAsync,
    isAnsweringPayment: answerPayment.isPending,
    canAssign,
    assignees,
    assigneeName,
    memberName,
    isFollowOnly,
    assignTo,
    history,
    proposals,
    openTasks,
    isSaving: updateLead.isPending || createTask.isPending,
    registerCall,
    registerVisit,
    moveToStage,
    markWon,
    wonBlockers,
    markLost,
    addComment: createComment.mutateAsync,
    isCommenting: createComment.isPending,
    proposalLink,
  }
}
