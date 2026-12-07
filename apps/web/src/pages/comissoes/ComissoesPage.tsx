// ComissoesPage — /app/comissoes.
//
// Cada cota ganha gera até 3 comissões (níveis): do Vendedor, do Supervisor do
// vendedor e da Representação (do Dono, a RECEBER da administradora).
// "Minhas comissões": cada um vê a sua — o Vendedor as dele; o Supervisor as
// de Supervisor (informa o próprio % até o Dono confirmar); o Dono as da
// Representação (informa o %, confirma e marca como recebida). O Dono e o
// Supervisor (`commission.manage`) também veem a equipe; o Master abre direto
// na visão Rede (GET /commissions/network). Nas visões Equipe e Rede dá pra
// filtrar, confirmar o %, ajustar a data prevista e marcar como paga. Data e
// valor são PREVISÃO (normalmente a sexta seguinte ao Ganho, valor = % ×
// crédito da cota) — a tela deixa isso claro em todo lugar.

import { Badge, type BadgeVariant, Button, EmptyState, Skeleton, useToast } from '@sylocrm/ui'
import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { AppLayout } from '../../components/layout/AppLayout'
import {
  useMyCommissionsQuery,
  useNetworkCommissionsQuery,
  useTeamCommissionsQuery,
  useUpdateCommission,
} from '../../hooks/useCommissions'
import { useCurrentUser } from '../../hooks/useCurrentUser'
import { useActiveOrganization } from '../../hooks/useOrganization'
import {
  COMMISSION_KIND_LABELS,
  COMMISSION_STATUS_LABELS,
  type CommissionItem,
  type CommissionKind,
  type CommissionList,
  type CommissionStatus,
  type UpdateCommissionPayload,
  canManageCommissions,
  canManageNetworkCommissions,
  commissionStatusLabel,
  formatPayDate,
  showsCommissionsTab,
} from '../../lib/commissions-api'
import {
  type CommissionViewer,
  commissionActions,
  commissionRecipient,
  formatPercent,
  monthLabel,
  monthOptions,
  quotaDescription,
  sortCommissions,
} from '../../lib/commissions-view'
import { formatBRL } from '../../lib/lead-adapters'
import styles from './ComissoesPage.module.css'
import { CommissionEditModal } from './CommissionEditModal'

type View = 'mine' | 'team'

const STATUS_BADGE: Record<CommissionStatus, BadgeVariant> = {
  ESTIMATED: 'amber',
  CONFIRMED: 'blue',
  PAID: 'green',
}

const STATUSES: CommissionStatus[] = ['ESTIMATED', 'CONFIRMED', 'PAID']

/** O do Vendedor fica neutro (o nível mais comum). */
const KIND_CLASS: Record<CommissionKind, string | undefined> = {
  SELLER: undefined,
  SUPERVISOR: styles.kindSupervisor,
  REPRESENTATION: styles.kindRepresentation,
}

/** Edição aberta: tudo (% e data) ou só o % (o Supervisor, na dele). */
interface Editing {
  item: CommissionItem
  percentOnly: boolean
}

function money(cents: number): string {
  return `R$ ${formatBRL(cents)}`
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Tente de novo em instantes.'
}

// ── Ícones ────────────────────────────────────────────────────────────────────

function InfoIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  )
}

function CoinsIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="6" />
      <path d="M18.09 10.37A6 6 0 1 1 10.34 18" />
      <path d="M7 6h1v4" />
      <path d="m16.71 13.88.7.71-2.82 2.82" />
    </svg>
  )
}

// ── Resumo ────────────────────────────────────────────────────────────────────

function Summary({
  data,
  month,
  receivable,
}: {
  data: CommissionList | undefined
  month: string
  /** O Dono em Minhas comissões: a da Representação é a receber. */
  receivable: boolean
}) {
  if (!data) {
    return (
      <div className={styles.summary}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={styles.summaryCard}>
            <Skeleton width={120} height={14} />
            <Skeleton width={140} height={28} />
            <Skeleton width={160} height={12} />
          </div>
        ))}
      </div>
    )
  }
  const { totals } = data
  return (
    <div className={styles.summary}>
      <div className={[styles.summaryCard, styles.summaryHighlight].join(' ')}>
        <span className={styles.summaryLabel}>
          {receivable ? 'A receber em' : 'Previsão para'} {formatPayDate(totals.nextPayDate)}
        </span>
        <strong className={styles.summaryValue}>{money(totals.nextPayDateCents)}</strong>
        <span className={styles.summaryHint}>Estimado, sujeito à confirmação</span>
      </div>
      <div className={styles.summaryCard}>
        <span className={styles.summaryLabel}>Previstas</span>
        <strong className={styles.summaryValue}>{money(totals.estimatedCents)}</strong>
        <span className={styles.summaryHint}>Aguardando confirmação do %</span>
      </div>
      <div className={styles.summaryCard}>
        <span className={styles.summaryLabel}>Confirmadas</span>
        <strong className={styles.summaryValue}>{money(totals.confirmedCents)}</strong>
        <span className={styles.summaryHint}>{receivable ? 'A receber' : 'A pagar'}</span>
      </div>
      <div className={styles.summaryCard}>
        <span className={styles.summaryLabel}>{receivable ? 'Recebidas' : 'Pagas'}</span>
        <strong className={styles.summaryValue}>{money(totals.paidCents)}</strong>
        <span className={styles.summaryHint}>
          {month ? `Em ${monthLabel(month)}` : 'Nos últimos 60 dias'}
        </span>
      </div>
    </div>
  )
}

// ── Tabela ────────────────────────────────────────────────────────────────────

/** Na visão Rede o item diz de qual Representação é. */
type TableItem = CommissionItem & { organizationName?: string }

interface TableProps {
  items: TableItem[]
  /** Coluna "Quem recebe" (visões Equipe e Rede). */
  showRecipient: boolean
  /** Coluna Representação (visão Rede). */
  showOrganization: boolean
  /** Abre o lead no Comercial — não na Rede (o lead é de outra organização). */
  canOpenLead: boolean
  viewer: CommissionViewer
  pendingId: string | null
  onOpenLead: (leadId: string) => void
  onUpdate: (item: CommissionItem, payload: UpdateCommissionPayload) => void
  onEdit: (editing: Editing) => void
}

function CommissionTable({
  items,
  showRecipient,
  showOrganization,
  canOpenLead,
  viewer,
  pendingId,
  onOpenLead,
  onUpdate,
  onEdit,
}: TableProps) {
  const rows = items.map((item) => ({ item, actions: commissionActions(item, viewer) }))
  const hasActions = rows.some(({ actions }) => Object.values(actions).some(Boolean))
  return (
    <div className={styles.tableWrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Cliente / cota</th>
            {showOrganization && <th>Representação</th>}
            {showRecipient && <th>Quem recebe</th>}
            <th className={styles.numeric}>Crédito</th>
            <th className={styles.numeric}>%</th>
            <th className={styles.numeric}>Comissão estimada</th>
            <th>Pagamento previsto</th>
            <th>Status</th>
            {hasActions && <th className={styles.actionsHead}>Ações</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ item, actions }) => {
            const busy = pendingId === item.id
            const representation = item.kind === 'REPRESENTATION'
            return (
              <tr key={item.id}>
                <td>
                  {canOpenLead ? (
                    <button
                      type="button"
                      className={styles.leadLink}
                      onClick={() => onOpenLead(item.leadId)}
                    >
                      {item.leadName}
                    </button>
                  ) : (
                    <span className={styles.leadName}>{item.leadName}</span>
                  )}
                  <span className={styles.quota}>{quotaDescription(item)}</span>
                  <span className={styles.kindLine}>
                    <span
                      className={[styles.kind, KIND_CLASS[item.kind]].filter(Boolean).join(' ')}
                    >
                      {COMMISSION_KIND_LABELS[item.kind]}
                    </span>
                    {item.kind !== 'SELLER' && (
                      <span className={styles.saleOf}>venda de {item.sellerName}</span>
                    )}
                  </span>
                </td>
                {showOrganization && <td>{item.organizationName ?? '—'}</td>}
                {showRecipient && <td>{commissionRecipient(item) ?? 'Representação'}</td>}
                <td className={styles.numeric}>{money(item.creditCents)}</td>
                <td className={styles.numeric}>
                  {item.percent === null ? '—' : formatPercent(item.percent)}
                </td>
                <td className={styles.numeric}>
                  {item.amountCents === null ? (
                    <span className={styles.missing}>
                      {actions.editPercent ? 'Falta o seu %' : 'Falta o %'}
                    </span>
                  ) : (
                    money(item.amountCents)
                  )}
                </td>
                <td>
                  {item.status === 'PAID' && item.paidAt ? (
                    <span className={styles.payDate}>
                      {representation ? 'Recebida' : 'Paga'} em {shortDate(item.paidAt)}
                    </span>
                  ) : (
                    <>
                      <span className={styles.payDate}>{formatPayDate(item.expectedPayDate)}</span>
                      <span className={styles.forecast}>previsão</span>
                    </>
                  )}
                </td>
                <td>
                  <Badge variant={STATUS_BADGE[item.status]}>{commissionStatusLabel(item)}</Badge>
                </td>
                {hasActions && (
                  <td className={styles.actions}>
                    {actions.confirm && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => onUpdate(item, { status: 'CONFIRMED' })}
                      >
                        Confirmar
                      </Button>
                    )}
                    {actions.pay && (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={busy}
                        onClick={() => onUpdate(item, { status: 'PAID' })}
                      >
                        {representation ? 'Marcar recebida' : 'Marcar paga'}
                      </Button>
                    )}
                    {actions.undoPay && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => onUpdate(item, { status: 'CONFIRMED' })}
                      >
                        {representation ? 'Desfazer recebimento' : 'Desfazer pagamento'}
                      </Button>
                    )}
                    {actions.edit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => onEdit({ item, percentOnly: false })}
                      >
                        Editar
                      </Button>
                    )}
                    {actions.editPercent && (
                      <Button
                        size="sm"
                        variant={item.percent === null ? 'primary' : 'ghost'}
                        disabled={busy}
                        onClick={() => onEdit({ item, percentOnly: true })}
                      >
                        {item.percent === null ? 'Informar %' : 'Editar %'}
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function TableSkeleton() {
  return (
    <div className={styles.tableWrap}>
      <div className={styles.skeletonRows}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} width="100%" height={44} />
        ))}
      </div>
    </div>
  )
}

// ── Página ────────────────────────────────────────────────────────────────────

export function ComissoesPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { membership } = useActiveOrganization()
  const { data: currentUser } = useCurrentUser()
  const organizationId = membership?.organizationId ?? null
  const canManage = canManageCommissions(membership)
  const isNetwork = canManageNetworkCommissions(membership)
  // O Administrativo não tem comissão: a rota volta pro início.
  const allowed = membership === null || showsCommissionsTab(membership)

  const [view, setView] = useState<View>('mine')
  const [month, setMonth] = useState('')
  const [sellerUserId, setSellerUserId] = useState('')
  const [representationId, setRepresentationId] = useState('')
  const [status, setStatus] = useState<CommissionStatus | ''>('')
  const [editing, setEditing] = useState<Editing | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)

  // O Master só tem a visão Rede. Dono e Supervisor alternam Minhas/Equipe.
  const teamView = !isNetwork && canManage && view === 'team'
  const manageView = teamView || isNetwork
  const filters = {
    month: month || undefined,
    sellerUserId: sellerUserId || undefined,
    status: status || undefined,
  }
  const mine = useMyCommissionsQuery(
    allowed && !isNetwork ? organizationId : null,
    month || undefined,
  )
  const team = useTeamCommissionsQuery(organizationId, filters, teamView && allowed)
  const network = useNetworkCommissionsQuery(
    organizationId,
    { ...filters, organizationId: representationId || undefined },
    isNetwork && allowed,
  )
  const update = useUpdateCommission(organizationId)
  const isOwner = membership?.role === 'ADMIN'
  const isSupervisor = membership?.role === 'MANAGER'
  // Em Minhas comissões o Dono vê as da Representação: a receber.
  const ownerMine = isOwner && !manageView && !isNetwork
  const viewer: CommissionViewer = {
    canManage: manageView,
    isOwner,
    userId: currentUser?.id ?? null,
  }

  const active = isNetwork ? network : teamView ? team : mine
  const items: TableItem[] = active.data ? sortCommissions<TableItem>(active.data.items) : []
  const missingCount = active.data?.totals.missingPercentCount ?? 0
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'pt-BR')
  // Só quem o usuário pode ver (o Supervisor, o time dele) — vem da API.
  const sellers = [...((isNetwork ? network.data?.sellers : team.data?.sellers) ?? [])].sort(byName)
  const organizations = [...(network.data?.organizations ?? [])].sort(byName)

  function runUpdate(item: CommissionItem, payload: UpdateCommissionPayload, done?: () => void) {
    setPendingId(item.id)
    update.mutate(
      { id: item.id, payload },
      {
        onSuccess: () => {
          const representation = item.kind === 'REPRESENTATION'
          const title =
            payload.status === 'PAID'
              ? representation
                ? 'Comissão marcada como recebida.'
                : 'Comissão marcada como paga.'
              : payload.status === 'CONFIRMED' && item.status === 'PAID'
                ? representation
                  ? 'Recebimento desfeito.'
                  : 'Pagamento desfeito.'
                : payload.status === 'CONFIRMED'
                  ? 'Comissão confirmada.'
                  : 'Comissão atualizada.'
          toast({ type: 'success', title })
          done?.()
        },
        onError: (error) => {
          toast({
            type: 'error',
            title: 'Não deu pra atualizar a comissão.',
            description: errorMessage(error),
          })
        },
        onSettled: () => setPendingId(null),
      },
    )
  }

  if (!allowed) return <Navigate to="/app/home" replace />

  return (
    <AppLayout>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>
              {isNetwork
                ? 'Comissões da rede'
                : teamView
                  ? 'Comissões da equipe'
                  : 'Minhas comissões'}
            </h1>
            <p className={styles.subtitle}>
              {ownerMine
                ? 'Previsão por cota vendida, a receber da administradora — valores estimados, sujeitos à confirmação.'
                : 'Previsão de pagamento por cota vendida — valores estimados, sujeitos à confirmação.'}
            </p>
          </div>
          {canManage && !isNetwork && (
            <div className={styles.segmented} role="tablist" aria-label="Visão">
              <button
                type="button"
                role="tab"
                aria-selected={view === 'mine'}
                className={view === 'mine' ? styles.segmentActive : styles.segment}
                onClick={() => setView('mine')}
              >
                Minhas
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'team'}
                className={view === 'team' ? styles.segmentActive : styles.segment}
                onClick={() => setView('team')}
              >
                Equipe
              </button>
            </div>
          )}
        </header>

        <div className={styles.filters}>
          <label className={styles.filter}>
            <span>Período</span>
            <select value={month} onChange={(e) => setMonth(e.target.value)}>
              <option value="">Em aberto + pagas recentes</option>
              {monthOptions(new Date()).map((option) => (
                <option key={option} value={option}>
                  Pagamento previsto em {monthLabel(option)}
                </option>
              ))}
            </select>
          </label>
          {isNetwork && (
            <label className={styles.filter}>
              <span>Representação</span>
              <select
                value={representationId}
                onChange={(e) => setRepresentationId(e.target.value)}
              >
                <option value="">Todas</option>
                {organizations.map((organization) => (
                  <option key={organization.id} value={organization.id}>
                    {organization.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {manageView && (
            <>
              <label className={styles.filter}>
                <span>Vendedor</span>
                <select value={sellerUserId} onChange={(e) => setSellerUserId(e.target.value)}>
                  <option value="">Todos</option>
                  {sellers.map((seller) => (
                    <option key={seller.id} value={seller.id}>
                      {seller.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.filter}>
                <span>Status</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CommissionStatus | '')}
                >
                  <option value="">Todos</option>
                  {STATUSES.map((option) => (
                    <option key={option} value={option}>
                      {COMMISSION_STATUS_LABELS[option]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>

        {active.isError ? (
          <div className={styles.error} role="alert">
            Não deu pra carregar as comissões. {errorMessage(active.error)}
          </div>
        ) : (
          <>
            <Summary data={active.data} month={month} receivable={ownerMine} />

            {missingCount > 0 && (
              <div className={styles.warning}>
                <InfoIcon />
                <span>
                  {missingCount === 1
                    ? '1 cota está sem % de comissão'
                    : `${missingCount} cotas estão sem % de comissão`}
                  {manageView
                    ? ' — preencha em Editar ou peça a quem recebe para informar o %.'
                    : ownerMine
                      ? ' — informe o % da Representação em Editar.'
                      : isSupervisor
                        ? ' — informe o seu % em "Informar %" (nas de vendedor, na ficha de adesão do lead).'
                        : ' — preencha o campo Comissão (%) na ficha de adesão do lead.'}
                </span>
              </div>
            )}

            {!active.data ? (
              <TableSkeleton />
            ) : items.length === 0 ? (
              <EmptyState
                icon={<CoinsIcon />}
                title="Nenhuma comissão por aqui"
                description="Quando um lead do Comercial é marcado como Ganho, cada cota da ficha de adesão vira uma comissão prevista."
              />
            ) : (
              <CommissionTable
                items={items}
                showRecipient={manageView}
                showOrganization={isNetwork}
                canOpenLead={!isNetwork}
                viewer={viewer}
                pendingId={pendingId}
                onOpenLead={(leadId) =>
                  navigate('/app/comercial', { state: { openLeadId: leadId } })
                }
                onUpdate={(item, payload) => runUpdate(item, payload)}
                onEdit={setEditing}
              />
            )}

            <p className={styles.footnote}>
              <InfoIcon />
              <span>
                As datas e os valores são uma previsão: a comissão costuma ser paga na sexta-feira
                seguinte ao Ganho, pelo valor cheio (% × crédito da cota). A do vendedor é
                confirmada pelo Dono ou pelo Supervisor; a do Supervisor, só pelo Dono.
                {ownerMine &&
                  ' A da Representação é a receber da administradora: você informa o %, confirma e marca como recebida.'}
                {isSupervisor &&
                  !manageView &&
                  ' Na sua comissão de Supervisor você informa o %; depois que o Dono confirmar, só ele altera.'}
              </span>
            </p>
          </>
        )}
      </div>

      <CommissionEditModal
        item={editing?.item ?? null}
        percentOnly={editing?.percentOnly ?? false}
        saving={editing !== null && pendingId === editing.item.id}
        onClose={() => setEditing(null)}
        onSave={(payload) => {
          if (editing) runUpdate(editing.item, payload, () => setEditing(null))
        }}
      />
    </AppLayout>
  )
}
