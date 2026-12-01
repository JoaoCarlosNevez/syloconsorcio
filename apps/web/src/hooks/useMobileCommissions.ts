// useMobileCommissions — aba Comissões do celular (/m/comissoes). Todo mundo
// vê as próprias; o Dono e o Supervisor (commission.manage) também a equipe, com
// filtro por vendedor e status, e confirmam o % / marcam como paga.
// Os valores são previsão: o pagamento costuma sair na sexta seguinte ao Ganho.

import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  type CommissionStatus,
  type UpdateCommissionPayload,
  canManageCommissions,
} from '../lib/commissions-api'
import {
  type CommissionPeriod,
  type CommissionView,
  monthKey,
  periodMonth,
  resolveCommissionView,
} from '../lib/mobile-commissions'
import {
  useMyCommissionsQuery,
  useTeamCommissionsQuery,
  useUpdateCommission,
} from './useCommissions'
import { useActiveOrganization } from './useOrganization'
import { useTeamMembersQuery } from './useTeam'

export function useMobileCommissions() {
  const { organizationId, membership } = useActiveOrganization()
  const canManage = canManageCommissions(membership)
  const [params] = useSearchParams()
  const [chosenView, setView] = useState<CommissionView | null>(null)
  // Sem escolha ainda, segue o link (?visao=equipe do push de sexta) — e
  // espera a membership carregar pra saber se pode ver a equipe.
  const view = resolveCommissionView(chosenView, params.get('visao'), canManage)
  const [period, setPeriod] = useState<CommissionPeriod>('aberto')
  const [sellerUserId, setSellerUserId] = useState('')
  const [status, setStatus] = useState<CommissionStatus | ''>('')

  const now = new Date()
  const month = periodMonth(period, now)
  const currentMonth = monthKey(now)
  const showTeam = view === 'equipe'

  const mine = useMyCommissionsQuery(organizationId, month)
  const mineThisMonth = useMyCommissionsQuery(organizationId, currentMonth)
  const team = useTeamCommissionsQuery(
    organizationId,
    { month, sellerUserId: sellerUserId || undefined, status: status || undefined },
    showTeam,
  )
  const teamThisMonth = useTeamCommissionsQuery(
    organizationId,
    { month: currentMonth, sellerUserId: sellerUserId || undefined },
    showTeam,
  )
  const members = useTeamMembersQuery(showTeam ? organizationId : null)
  const update = useUpdateCommission(organizationId)

  const list = showTeam ? team : mine
  const monthList = showTeam ? teamThisMonth : mineThisMonth
  const monthTotals = monthList.data?.totals
  /** Tudo que cai no mês: previsto + confirmado + pago. */
  const monthTotalCents = monthTotals
    ? monthTotals.estimatedCents + monthTotals.confirmedCents + monthTotals.paidCents
    : null

  const sellers = useMemo(
    () =>
      (members.data?.members ?? [])
        .filter((m) => m.status === 'ACTIVE' && m.role !== 'BACKOFFICE')
        .map((m) => ({ userId: m.userId, name: m.name ?? m.email }))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [members.data],
  )

  const save = useCallback(
    (id: string, payload: UpdateCommissionPayload) => update.mutateAsync({ id, payload }),
    [update],
  )

  return {
    canManage,
    view,
    setView,
    period,
    setPeriod,
    currentMonth,
    sellerUserId,
    setSellerUserId,
    status,
    setStatus,
    sellers,
    showTeam,
    items: list.data?.items ?? [],
    totals: list.data?.totals ?? null,
    // isPending (não isLoading): sem organização ativa a query fica desligada e
    // ainda não tem dado — mostra skeleton, não "nenhuma comissão".
    isLoading: list.isPending,
    isError: list.isError,
    monthTotalCents,
    save,
    isSaving: update.isPending,
  }
}
