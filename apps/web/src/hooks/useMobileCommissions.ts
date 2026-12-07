// useMobileCommissions — aba Comissões do celular (/m/comissoes).
//   minhas  todo mundo que vende: as próprias comissões
//   equipe  o Dono e o Supervisor (commission.manage): a Representação, com
//           filtro por vendedor (o Supervisor só vê o time dele) e status
//   rede    o Master: todas as Representações da rede, com filtro por
//           Representação, vendedor e status
// Níveis: em "minhas" o vendedor vê as de vendedor; o Supervisor, as de
// Supervisor (informa só o próprio %, enquanto estimativa); o Dono, as da
// Representação (a receber da administradora). O Dono e o Master confirmam,
// ajustam a data e marcam como paga (recebida, na Representação); o Supervisor
// faz isso nas de vendedor do time dele.
// Os valores são previsão: o pagamento costuma sair na sexta seguinte ao Ganho.

import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  type CommissionItem,
  type CommissionOrganization,
  type CommissionSeller,
  type CommissionStatus,
  type CommissionTotals,
  type NetworkCommissionItem,
  type UpdateCommissionPayload,
  canManageCommissions,
  canManageNetworkCommissions,
} from '../lib/commissions-api'
import {
  type CommissionAccess,
  type CommissionPeriod,
  type CommissionView,
  commissionAccess,
  monthKey,
  periodMonth,
  resolveCommissionView,
} from '../lib/mobile-commissions'
import {
  useMyCommissionsQuery,
  useNetworkCommissionsQuery,
  useTeamCommissionsQuery,
  useUpdateCommission,
} from './useCommissions'
import { useActiveOrganization } from './useOrganization'

/** Item da lista — o da rede diz de qual Representação é. */
export type MobileCommissionItem = CommissionItem | NetworkCommissionItem

export function useMobileCommissions() {
  const { organizationId, membership } = useActiveOrganization()
  const canManage = canManageCommissions(membership)
  const isMaster = canManageNetworkCommissions(membership)
  const [params] = useSearchParams()
  const [chosenView, setView] = useState<CommissionView | null>(null)
  // Sem escolha ainda, segue o link (?visao=equipe do push de sexta; pro
  // Master é sempre a rede) — e espera a membership pra saber o que pode ver.
  const view = resolveCommissionView(chosenView, params.get('visao'), { canManage, isMaster })
  const [period, setPeriod] = useState<CommissionPeriod>('aberto')
  const [sellerUserId, setSellerUserId] = useState('')
  const [representationId, setRepresentationId] = useState('')
  const [status, setStatus] = useState<CommissionStatus | ''>('')

  const now = new Date()
  const month = periodMonth(period, now)
  const currentMonth = monthKey(now)
  const seller = sellerUserId || undefined
  const representation = representationId || undefined

  // A org Master não vende: sem "minhas" pro Master.
  const mineOrg = view === 'minhas' ? organizationId : null
  const mine = useMyCommissionsQuery(mineOrg, month)
  const mineThisMonth = useMyCommissionsQuery(mineOrg, currentMonth)

  const isTeam = view === 'equipe'
  const team = useTeamCommissionsQuery(
    organizationId,
    { month, sellerUserId: seller, status: status || undefined },
    isTeam,
  )
  const teamThisMonth = useTeamCommissionsQuery(
    organizationId,
    { month: currentMonth, sellerUserId: seller },
    isTeam,
  )

  const isNetwork = view === 'rede'
  const network = useNetworkCommissionsQuery(
    organizationId,
    { month, organizationId: representation, sellerUserId: seller, status: status || undefined },
    isNetwork,
  )
  const networkThisMonth = useNetworkCommissionsQuery(
    organizationId,
    { month: currentMonth, organizationId: representation, sellerUserId: seller },
    isNetwork,
  )

  // O Master edita com o header da org Master; o Dono e o Supervisor, com o
  // da própria Representação — nos dois casos, a org ativa.
  const update = useUpdateCommission(organizationId)

  const list = isNetwork ? network : isTeam ? team : mine
  const monthList = isNetwork ? networkThisMonth : isTeam ? teamThisMonth : mineThisMonth
  const monthTotals: CommissionTotals | undefined = monthList.data?.totals
  /** Tudo que cai no mês: previsto + confirmado + pago. */
  const monthTotalCents = monthTotals
    ? monthTotals.estimatedCents + monthTotals.confirmedCents + monthTotals.paidCents
    : null

  const sellers: CommissionSeller[] = isNetwork
    ? (network.data?.sellers ?? [])
    : isTeam
      ? (team.data?.sellers ?? [])
      : []
  const organizations: CommissionOrganization[] = isNetwork
    ? (network.data?.organizations ?? [])
    : []
  const items: MobileCommissionItem[] = list.data?.items ?? []

  const role = membership?.role ?? null
  const access = useCallback(
    (item: Pick<MobileCommissionItem, 'kind' | 'status'>): CommissionAccess =>
      commissionAccess(item, { role, canManage, isMaster }),
    [role, canManage, isMaster],
  )

  const save = useCallback(
    (id: string, payload: UpdateCommissionPayload) => update.mutateAsync({ id, payload }),
    [update],
  )

  return {
    /** O que o usuário pode fazer em cada comissão (ver commissionAccess). */
    access,
    /** "Minhas" do Dono: a Representação, dinheiro a receber. */
    isReceivable: view === 'minhas' && role === 'ADMIN',
    /** "Minhas" do Supervisor: ele informa o próprio %, o Dono confirma. */
    isSupervisorMine: view === 'minhas' && role === 'MANAGER',
    /** Dono e Supervisor trocam entre as próprias e a equipe. */
    canSwitchView: canManage && !isMaster,
    view,
    setView,
    period,
    setPeriod,
    currentMonth,
    sellerUserId,
    setSellerUserId,
    representationId,
    setRepresentationId,
    status,
    setStatus,
    sellers,
    organizations,
    /** Lista de mais de uma pessoa: mostra quem vendeu. */
    showSeller: isTeam || isNetwork,
    items,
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
