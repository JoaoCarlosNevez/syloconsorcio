// HomePage — fiel ao design Figma.
// Seções: hero de perfil, metas pessoal + representação, tarefas, KPIs.
// Metas vêm de GET /team/goals/summary; tarefas, das tarefas reais em aberto
// do usuário (GET /tasks?status=abertas&mine=true);
// o restante ainda é mock, com skeleton durante carregamento.

import { Dropdown, Skeleton, TIER_LABELS } from '@sylocrm/ui'
import type { DropdownEntry, Tier } from '@sylocrm/ui'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AppLayout } from '../../components/layout/AppLayout'
import { NotificationBell } from '../../components/notifications/NotificationBell'
import { useAuth } from '../../hooks/useAuth'
import { useCurrentUser } from '../../hooks/useCurrentUser'
import { useBackofficeDashboardQuery, useMyMonthlyStatsQuery } from '../../hooks/useDashboard'
import { useLeadsQuery } from '../../hooks/useLeads'
import { useNetworkBoard, useNetworkRepresentationsQuery } from '../../hooks/useNetworkBackoffice'
import { useActiveOrganization } from '../../hooks/useOrganization'
import { useTasksQuery } from '../../hooks/useTasks'
import { useSalesGoalsSummaryQuery } from '../../hooks/useTeam'
import { formatCota } from '../../lib/lead-adapters'
import { buildNetworkBackofficeSummary, buildNetworkColumns } from '../../lib/network-board'
import { hasPhone, whatsappLink } from '../../lib/phone-links'
import { businessDaysRemaining, formatGoalBRL, toGoalProgressView } from '../../lib/sales-goals'
import type { Task, TaskType } from '../../lib/tasks-api'
import { teamLine } from '../../lib/team-line'
import { tierBackground, tierRingGradient, visibleTier } from '../../lib/tier-art'
import {
  type DisplayStatus,
  STATUS_CFG,
  TASK_TYPES,
  TYPE_BADGES,
  displayStatus,
  formatTaskDue,
} from '../tarefas/tarefas.types'
import styles from './HomePage.module.css'
import { BackofficePanel, ManagementHome, SellerPerformancePanel } from './ManagementHome'
import { MasterHome } from './MasterHome'

// ── Ícones ────────────────────────────────────────────────────────────────────

function TrophyIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 21h8" />
      <path d="M12 17v4" />
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M17 5h3v2a3 3 0 0 1-3 3" />
      <path d="M7 5H4v2a3 3 0 0 0 3 3" />
    </svg>
  )
}

function TargetIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  )
}

function TeamIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  )
}

function StarIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  )
}

function TrendUpIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
      <polyline points="17 6 23 6 23 12" />
    </svg>
  )
}

function ChevronDownIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}

function EyeIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

function WhatsAppIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />
    </svg>
  )
}

// ── Tipos ─────────────────────────────────────────────────────────────────────

interface TarefaItem {
  task: Task
  /** Nome do lead vinculado; null quando a tarefa não tem lead. */
  cliente: string | null
  phone: string | null
  cota: string | null
  valor: string | null
  prazo: string
  status: DisplayStatus
}

/** Quantas tarefas o card do início mostra — o resto fica em "Ver tudo". */
const HOME_TASKS_LIMIT = 5

/** Filtros de status do card — sempre dentro das tarefas em aberto. */
type HomeTaskStatusFilter = 'abertas' | 'atrasada' | 'pendente' | 'em_andamento'

const HOME_TASK_STATUS_OPTIONS: { value: HomeTaskStatusFilter; label: string }[] = [
  { value: 'abertas', label: 'Em aberto' },
  { value: 'atrasada', label: 'Atrasadas' },
  { value: 'pendente', label: 'Pendentes' },
  { value: 'em_andamento', label: 'Em andamento' },
]

// O hero esmaece pro branco à esquerda, onde ficam foto e nome.
function heroBackground(tier: Tier | null): string {
  const fade = 'linear-gradient(98deg, #FFF 51.46%, rgba(255, 255, 255, 0.00) 82.99%)'
  return `${fade}, ${tierBackground(tier)}`
}

// ── HomePage ──────────────────────────────────────────────────────────────────

/** Início: o Master (network.read) vê o comparativo da rede; Dono e
 * Supervisor (reports.read), o painel de gestão; os demais papéis, o início
 * do vendedor. */
export function HomePage() {
  const { membership } = useActiveOrganization()
  // O ADM da Diretoria e o do Master têm o mesmo início do ADM da
  // Representação, com o funil ADM da rede inteira.
  if (isNetworkAdm(membership)) return <SellerHome />
  if (membership?.permissions.includes('network.read')) return <MasterHome />
  if (membership?.permissions.includes('reports.read')) return <ManagementHome />
  return <SellerHome />
}

function SellerHome() {
  const navigate = useNavigate()
  const [isLoading, setIsLoading] = useState(true)
  const { organizationId, membership } = useActiveOrganization()
  // Tarefas em aberto do próprio usuário, atrasadas primeiro (a API ordena
  // por prazo crescente). Leads com outcome 'todos' pra resolver o cliente
  // mesmo de tarefas ligadas a leads já ganhos/perdidos — mesma abordagem da
  // tela de Tarefas.
  const [taskStatusFilter, setTaskStatusFilter] = useState<HomeTaskStatusFilter>('abertas')
  const [taskTypeFilter, setTaskTypeFilter] = useState<TaskType | null>(null)
  const { data: tasksPage, isLoading: isTasksLoading } = useTasksQuery(organizationId, {
    status: taskStatusFilter,
    type: taskTypeFilter ?? undefined,
    mine: true,
    pageSize: HOME_TASKS_LIMIT,
  })
  const activeTaskFilters = (taskStatusFilter !== 'abertas' ? 1 : 0) + (taskTypeFilter ? 1 : 0)

  const taskFilterItems: DropdownEntry[] = [
    { key: 'status-label', type: 'label', label: 'Status' },
    ...HOME_TASK_STATUS_OPTIONS.map((option) => ({
      key: `status-${option.value}`,
      label: option.label,
      icon:
        taskStatusFilter === option.value ? <CheckIcon /> : <span className={styles.checkSpacer} />,
      onSelect: () => setTaskStatusFilter(option.value),
    })),
    { key: 'type-separator', type: 'separator' },
    { key: 'type-label', type: 'label', label: 'Tipo' },
    {
      key: 'type-all',
      label: 'Todos os tipos',
      icon: taskTypeFilter === null ? <CheckIcon /> : <span className={styles.checkSpacer} />,
      onSelect: () => setTaskTypeFilter(null),
    },
    ...TASK_TYPES.map((type) => ({
      key: `type-${type}`,
      label: type,
      icon: taskTypeFilter === type ? <CheckIcon /> : <span className={styles.checkSpacer} />,
      onSelect: () => setTaskTypeFilter(type),
    })),
    ...(activeTaskFilters > 0
      ? ([
          { key: 'clear-separator', type: 'separator' },
          {
            key: 'clear',
            label: 'Limpar filtros',
            onSelect: () => {
              setTaskStatusFilter('abertas')
              setTaskTypeFilter(null)
            },
          },
        ] satisfies DropdownEntry[])
      : []),
  ]
  const networkAdm = isNetworkAdm(membership)
  // Diretoria e Master não têm leads nem metas próprias: nada disso é buscado.
  const ownOrganizationId = networkAdm ? null : organizationId
  const { data: leadsPage } = useLeadsQuery(
    organizationId,
    { pageSize: 100, outcome: 'todos' },
    { enabled: !networkAdm },
  )
  const { user } = useAuth()
  const { data: currentUser } = useCurrentUser()
  const { data: goalsSummary, isLoading: isGoalsLoading } =
    useSalesGoalsSummaryQuery(ownOrganizationId)
  const { data: monthlyStats, isLoading: isMonthlyStatsLoading } =
    useMyMonthlyStatsQuery(ownOrganizationId)
  // Administrativo: no lugar das metas e dos números de venda, o funil ADM.
  const isBackofficeUser = membership?.role === 'BACKOFFICE'
  const backofficeQuery = useBackofficeDashboardQuery(
    isBackofficeUser && !networkAdm ? organizationId : null,
  )
  const networkBackoffice = useNetworkBackofficeSummary(networkAdm ? organizationId : null)

  const personalGoal = toGoalProgressView(
    goalsSummary?.personal ?? { goalCents: null, achievedCents: 0 },
  )
  const organizationGoal = toGoalProgressView(
    goalsSummary?.organization ?? { goalCents: null, achievedCents: 0 },
  )
  const daysLeft = goalsSummary ? businessDaysRemaining(goalsSummary.periodEnd) : 0
  const dailyPaceCents =
    organizationGoal.remainingCents > 0 && daysLeft > 0
      ? Math.ceil(organizationGoal.remainingCents / daysLeft)
      : 0

  const emailPrefix = user?.email?.split('@')[0] ?? 'consultor'
  const fallbackName = emailPrefix.replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
  const displayName = currentUser?.name ?? fallbackName
  const handle = currentUser?.instagramHandle
    ? `@${currentUser.instagramHandle}`
    : `@${emailPrefix}`

  useEffect(() => {
    const t = setTimeout(() => setIsLoading(false), 1500)
    return () => clearTimeout(t)
  }, [])

  const tarefas = useMemo<TarefaItem[]>(() => {
    const leadById = new Map((leadsPage?.items ?? []).map((lead) => [lead.id, lead]))
    return (tasksPage?.items ?? []).map((task): TarefaItem => {
      const lead = task.leadId ? leadById.get(task.leadId) : undefined
      return {
        task,
        cliente: lead?.name ?? null,
        phone: lead?.phone ?? null,
        cota: lead ? formatCota(lead.valueCents, lead.segment, lead.quotaCount) : null,
        valor: lead
          ? `R$ ${(lead.valueCents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
          : null,
        prazo: formatTaskDue(task.dueAt),
        status: displayStatus(task),
      }
    })
  }, [tasksPage, leadsPage])

  return (
    <AppLayout>
      <div className={styles.page}>
        {/* ── Hero de perfil ────────────────────────────────────────────── */}
        {isLoading || !membership ? (
          <div className={styles.skeletonHero}>
            <Skeleton variant="circle" width="112px" height="112px" />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <Skeleton variant="text" width="160px" height="28px" />
                <Skeleton variant="rect" width="90px" height="24px" style={{ borderRadius: 99 }} />
                <Skeleton variant="text" width="80px" height="16px" />
              </div>
              <Skeleton variant="text" width="320px" height="16px" />
            </div>
            <Skeleton variant="rect" width="148px" height="40px" style={{ borderRadius: 12 }} />
          </div>
        ) : (
          <div
            className={styles.profileHero}
            style={{
              background: heroBackground(visibleTier(membership)),
            }}
          >
            {/* Avatar + info (incluindo ações abaixo do nome) */}
            <div className={styles.profileLeft}>
              <div
                className={styles.profileAvatarRing}
                style={{ background: tierRingGradient(visibleTier(membership)) }}
              >
                <div className={styles.profileAvatarInner}>
                  <img
                    src={currentUser?.avatarUrl ?? '/default-avatar.svg'}
                    alt={displayName}
                    className={styles.profileAvatarImg}
                  />
                </div>
              </div>

              <div className={styles.profileInfo}>
                <div className={styles.profileNameRow}>
                  <h1 className={styles.profileName}>{displayName}</h1>
                  {membership.tier && visibleTier(membership) && (
                    <span
                      className={styles.tierPill}
                      style={{ background: tierRingGradient(visibleTier(membership)) }}
                    >
                      {TIER_LABELS[membership.tier]}
                    </span>
                  )}
                  <span className={styles.profileHandle}>{handle}</span>
                </div>
                <p className={styles.profileMeta}>
                  {teamLine(membership?.organizationName, currentUser?.location ?? null)}
                </p>
                <div className={styles.heroActions}>
                  <NotificationBell triggerClassName={styles.notifBtn} align="left" />
                  {/* O Administrativo não acessa o ranking. */}
                  {membership?.role !== 'BACKOFFICE' && (
                    <button
                      type="button"
                      className={styles.rankingBtn}
                      onClick={() => navigate('/app/ranking')}
                    >
                      <TrophyIcon />
                      Ranking do mês
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Conteúdo ──────────────────────────────────────────────────── */}
        <div className={styles.content}>
          {/* ── Administrativo: o funil ADM por etapa (no lugar das metas) ── */}
          {networkAdm ? (
            networkBackoffice.isLoading ? (
              <Skeleton variant="rect" width="100%" height="220px" style={{ borderRadius: 16 }} />
            ) : (
              <BackofficePanel
                adm={networkBackoffice.summary}
                onOpenCard={(leadId) =>
                  navigate('/app/rede/adm', {
                    state: {
                      openLeadId: leadId,
                      representationId: networkBackoffice.representationByLead.get(leadId),
                    },
                  })
                }
              />
            )
          ) : isBackofficeUser ? (
            backofficeQuery.isLoading ? (
              <Skeleton variant="rect" width="100%" height="220px" style={{ borderRadius: 16 }} />
            ) : backofficeQuery.data?.backoffice ? (
              <BackofficePanel adm={backofficeQuery.data.backoffice} />
            ) : null
          ) : /* ── Cards de meta ── */
          isLoading || isGoalsLoading ? (
            <div className={styles.skeletonMetasRow}>
              {[0, 1].map((i) => (
                <div key={i} className={styles.skeletonMetaCard}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <Skeleton variant="circle" width="34px" height="34px" />
                      <Skeleton variant="text" width="140px" height="16px" />
                    </div>
                    <Skeleton variant="text" width="48px" height="28px" />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Skeleton variant="text" width="40%" height="36px" />
                    <Skeleton variant="text" width="30%" height="20px" />
                  </div>
                  <Skeleton variant="rect" width="100%" height="6px" style={{ borderRadius: 99 }} />
                  <Skeleton variant="text" width="60%" height="14px" />
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.metasRow}>
              {/* Meta Pessoal do Mês */}
              <div className={styles.metaCard}>
                <div className={styles.metaCardBgLogo} aria-hidden="true">
                  <img src={membership?.organizationIconUrl ?? '/sylo-3d-logo.png'} alt="" />
                </div>

                <div>
                  <div className={styles.metaCardTopRow}>
                    <div className={styles.metaCardTitleWrap}>
                      <div className={styles.metaCardIconWrap}>
                        <TargetIcon />
                      </div>
                      <div>
                        <p className={styles.metaCardTitle}>Meta Pessoal do Mês</p>
                        {goalsSummary?.personal.teamGoalCents != null && (
                          <p className={styles.metaCardSubtitle}>
                            Meta na equipe: {formatGoalBRL(goalsSummary.personal.teamGoalCents)}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className={styles.metaPercent}>
                      {personalGoal.hasGoal ? `${personalGoal.percent}%` : '—'}
                    </span>
                  </div>

                  <div className={styles.metaValuesRow}>
                    <div className={styles.metaValueGroup}>
                      <span className={styles.metaLabel}>Realizado</span>
                      <span className={styles.metaValue}>
                        {formatGoalBRL(goalsSummary?.personal.achievedCents ?? 0)}
                      </span>
                    </div>
                    <div className={styles.metaValueGroup} style={{ alignItems: 'flex-end' }}>
                      <span className={styles.metaLabel}>Objetivo Total</span>
                      <span className={styles.metaValueMuted}>
                        {goalsSummary?.personal.goalCents != null
                          ? formatGoalBRL(goalsSummary.personal.goalCents)
                          : 'Não definida'}
                      </span>
                    </div>
                  </div>

                  <div className={styles.metaProgressBar}>
                    <div
                      className={`${styles.metaProgressFill} ${styles.metaProgressFillBlue}`}
                      style={{ width: `${personalGoal.barPercent * 0.98}%` }}
                    />
                  </div>
                </div>

                <div className={styles.metaFooter}>
                  <StarIcon />
                  {!personalGoal.hasGoal
                    ? 'Defina sua meta em Perfil → Editar perfil'
                    : personalGoal.reached
                      ? 'Meta do mês atingida — parabéns!'
                      : `Faltando ${formatGoalBRL(personalGoal.remainingCents)} para atingir a meta`}
                </div>
              </div>

              {/* Meta da Representação */}
              <div className={styles.metaCard}>
                <div className={styles.metaCardBgLogo} aria-hidden="true">
                  <img src={membership?.organizationIconUrl ?? '/sylo-3d-logo.png'} alt="" />
                </div>

                <div>
                  <div className={styles.metaCardTopRow}>
                    <div className={styles.metaCardTitleWrap}>
                      <div className={styles.metaCardIconWrap}>
                        <TeamIcon />
                      </div>
                      <div>
                        <p className={styles.metaCardTitle}>Meta da Representação</p>
                        <p className={styles.metaCardSubtitle}>
                          {membership?.organizationName ?? '—'}
                        </p>
                      </div>
                    </div>
                    <div className={styles.metaPercentRight}>
                      <span className={styles.metaPercent}>
                        {organizationGoal.hasGoal ? `${organizationGoal.percent}%` : '—'}
                      </span>
                      <span className={styles.metaDiasRestantes}>
                        {daysLeft === 1
                          ? '1 dia útil restante'
                          : `${daysLeft} dias úteis restantes`}
                      </span>
                    </div>
                  </div>

                  <div className={styles.metaValuesRow}>
                    <div className={styles.metaValueGroup}>
                      <span className={styles.metaLabel}>Produção Consolidada</span>
                      <span className={styles.metaValue}>
                        {formatGoalBRL(goalsSummary?.organization.achievedCents ?? 0)}
                      </span>
                    </div>
                    <div className={styles.metaValueGroup} style={{ alignItems: 'flex-end' }}>
                      <span className={styles.metaLabel}>Meta da Equipe</span>
                      <span className={styles.metaValueMuted}>
                        {goalsSummary?.organization.goalCents != null
                          ? formatGoalBRL(goalsSummary.organization.goalCents)
                          : 'Não definida'}
                      </span>
                    </div>
                  </div>

                  <div className={styles.metaProgressBar}>
                    <div
                      className={`${styles.metaProgressFill} ${styles.metaProgressFillGreen}`}
                      style={{ width: `${organizationGoal.barPercent * 0.98}%` }}
                    />
                  </div>
                </div>

                <div className={styles.metaFooter}>
                  <TrendUpIcon />
                  {!organizationGoal.hasGoal
                    ? 'Nenhuma meta definida na equipe ainda'
                    : organizationGoal.reached
                      ? 'Meta da representação atingida'
                      : dailyPaceCents > 0
                        ? `Ritmo necessário: ${formatGoalBRL(dailyPaceCents)} / dia útil`
                        : `Faltaram ${formatGoalBRL(organizationGoal.remainingCents)} para a meta`}
                </div>
              </div>
            </div>
          )}

          {/* ── Tarefas ───────────────────────────────────────────────── */}
          {isLoading || isTasksLoading ? (
            <div className={styles.skeletonTarefasCard}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <Skeleton variant="text" width="100px" height="22px" />
                  <Skeleton variant="text" width="280px" height="14px" />
                </div>
                <Skeleton variant="rect" width="90px" height="36px" style={{ borderRadius: 99 }} />
              </div>
              {[0, 1, 2].map((i) => (
                <div key={i} className={styles.skeletonTarefaRow}>
                  <Skeleton variant="text" width="80%" height="14px" />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <Skeleton variant="text" width="90%" height="13px" />
                    <Skeleton variant="text" width="70%" height="11px" />
                  </div>
                  <Skeleton variant="text" width="80px" height="16px" />
                  <Skeleton
                    variant="rect"
                    width="80px"
                    height="28px"
                    style={{ borderRadius: 99 }}
                  />
                  <Skeleton
                    variant="rect"
                    width="90px"
                    height="28px"
                    style={{ borderRadius: 99 }}
                  />
                  <Skeleton variant="circle" width="36px" height="36px" />
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.tarefasCard}>
              <div className={styles.tarefasHeader}>
                <div>
                  <h2 className={styles.tarefasTitle}>Tarefas</h2>
                  <p className={styles.tarefasSubtitle}>
                    Suas tarefas em aberto, das atrasadas às de prazo mais próximo
                  </p>
                </div>
                <div className={styles.tarefasHeaderActions}>
                  <Link to="/app/tarefas" className={styles.verTudoBtn}>
                    Ver tudo
                  </Link>
                  <Dropdown
                    align="right"
                    items={taskFilterItems}
                    trigger={
                      <button
                        type="button"
                        className={`${styles.filtrarBtn} ${activeTaskFilters > 0 ? styles.filtrarBtnActive : ''}`}
                      >
                        Filtrar
                        {activeTaskFilters > 0 && (
                          <span className={styles.filtrarCount}>{activeTaskFilters}</span>
                        )}
                        <ChevronDownIcon />
                      </button>
                    }
                  />
                </div>
              </div>

              <table className={styles.tarefasTable}>
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Tarefa</th>
                    <th>Prazo</th>
                    <th>Valor</th>
                    <th>Status</th>
                    <th>Ação Direta</th>
                  </tr>
                </thead>
                <tbody>
                  {tarefas.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className={styles.segmentoGrupo}
                        style={{ padding: '24px 0' }}
                      >
                        {activeTaskFilters > 0
                          ? 'Nenhuma tarefa com esses filtros.'
                          : 'Nenhuma tarefa em aberto.'}
                      </td>
                    </tr>
                  )}
                  {tarefas.map((t) => {
                    const typeBadge = TYPE_BADGES[t.task.type]
                    const statusCfg = STATUS_CFG[t.status]
                    return (
                      <tr key={t.task.id}>
                        <td>
                          <p className={styles.clienteNome}>{t.cliente ?? 'Sem lead'}</p>
                          {t.cota && <p className={styles.segmentoGrupo}>{t.cota}</p>}
                        </td>
                        <td>
                          <span
                            className={styles.tarefaPill}
                            style={{
                              background: typeBadge.bg,
                              borderColor: typeBadge.border,
                              color: typeBadge.color,
                            }}
                          >
                            {typeBadge.label}
                          </span>
                          <p className={styles.tarefaTitulo}>{t.task.title}</p>
                        </td>
                        <td
                          className={
                            t.status === 'atrasada' ? styles.prazoAtrasado : styles.prazoCell
                          }
                        >
                          {t.prazo}
                        </td>
                        <td className={styles.valorCell}>{t.valor ?? '—'}</td>
                        <td>
                          <span
                            className={styles.statusBadge}
                            style={{
                              background: statusCfg.bg,
                              borderColor: statusCfg.border,
                              color: statusCfg.color,
                            }}
                          >
                            {statusCfg.label}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {t.phone && hasPhone(t.phone) && (
                              <a
                                href={whatsappLink(t.phone)}
                                target="_blank"
                                rel="noreferrer"
                                className={styles.whatsappBtn}
                                aria-label={`WhatsApp — ${t.cliente}`}
                              >
                                <WhatsAppIcon />
                              </a>
                            )}
                            <button
                              type="button"
                              className={styles.viewBtn}
                              aria-label={`Ver tarefa — ${t.task.title}`}
                              onClick={() =>
                                navigate('/app/tarefas', { state: { openTask: t.task } })
                              }
                            >
                              <EyeIcon />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* ── KPIs inferiores — números de venda do mês (não do Administrativo) ── */}
          {!isBackofficeUser &&
            (isLoading || isMonthlyStatsLoading || !monthlyStats ? (
              <div className={styles.skeletonKpiGrid}>
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className={styles.skeletonKpiCard}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <Skeleton variant="text" width="60%" height="13px" />
                      <Skeleton
                        variant="rect"
                        width="32px"
                        height="32px"
                        style={{ borderRadius: 8 }}
                      />
                    </div>
                    <Skeleton variant="text" width="70px" height="36px" />
                    <Skeleton variant="text" width="80%" height="13px" />
                    <Skeleton variant="text" width="50%" height="13px" />
                  </div>
                ))}
              </div>
            ) : (
              <div className={styles.kpiGrid}>
                <div className={styles.kpiCard}>
                  <div className={styles.kpiTopRow}>
                    <span className={styles.kpiLabel}>Agendamentos do Mês</span>
                    <span className={styles.kpiIconSlot}>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.75}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <rect x="3" y="4" width="18" height="18" rx="2" />
                        <line x1="16" y1="2" x2="16" y2="6" />
                        <line x1="8" y1="2" x2="8" y2="6" />
                        <line x1="3" y1="10" x2="21" y2="10" />
                      </svg>
                    </span>
                  </div>
                  <span className={styles.kpiValue}>{monthlyStats.meetingsScheduled}</span>
                  <span className={styles.kpiDesc}>Reuniões marcadas para este mês</span>
                </div>

                <div className={styles.kpiCard}>
                  <div className={styles.kpiTopRow}>
                    <span className={styles.kpiLabel}>Visitas Realizadas</span>
                    <span className={styles.kpiIconSlot}>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.75}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                        <polyline points="22 4 12 14.01 9 11.01" />
                      </svg>
                    </span>
                  </div>
                  <span className={styles.kpiValue}>{monthlyStats.visitsCompleted}</span>
                  <span className={styles.kpiDesc}>Visitas concluídas neste mês</span>
                </div>

                <div className={styles.kpiCard}>
                  <div className={styles.kpiTopRow}>
                    <span className={styles.kpiLabel}>Valor Total Vendido</span>
                    <span className={styles.kpiIconSlot}>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.75}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <line x1="12" y1="1" x2="12" y2="23" />
                        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                      </svg>
                    </span>
                  </div>
                  <span className={styles.kpiValue}>
                    {formatGoalBRL(monthlyStats.wonTotalCents)}
                  </span>
                  <span className={styles.kpiDesc}>
                    {monthlyStats.wonCount === 1
                      ? '1 venda ganha no mês'
                      : `${monthlyStats.wonCount} vendas ganhas no mês`}
                  </span>
                </div>

                <div className={styles.kpiCard}>
                  <div className={styles.kpiTopRow}>
                    <span className={styles.kpiLabel}>Ticket Médio de Venda</span>
                    <span className={styles.kpiIconSlot}>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={1.75}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
                        <polyline points="17 6 23 6 23 12" />
                      </svg>
                    </span>
                  </div>
                  <span className={styles.kpiValue}>
                    {monthlyStats.averageTicketCents !== null
                      ? formatGoalBRL(monthlyStats.averageTicketCents)
                      : '—'}
                  </span>
                  <span className={styles.kpiDesc}>
                    {monthlyStats.averageTicketCents !== null
                      ? 'Valor médio por venda ganha no mês'
                      : 'Nenhuma venda ganha no mês ainda'}
                  </span>
                </div>
              </div>
            ))}

          {/* ── Meus números — o painel do gestor, só com os leads do Vendedor ── */}
          {membership?.role === 'SELLER' && (
            <SellerPerformancePanel organizationId={organizationId} />
          )}
        </div>
      </div>
    </AppLayout>
  )
}

/** ADM (Administrativo) de uma Diretoria ou de um Master. */
function isNetworkAdm(
  membership: { role: string; organizationType?: string | null } | null | undefined,
): boolean {
  return (
    membership?.role === 'BACKOFFICE' &&
    (membership.organizationType === 'MASTER' || membership.organizationType === 'INCORPORADORA')
  )
}

/** Funil ADM da rede inteira, a partir do mesmo board da tela ADM da rede. */
function useNetworkBackofficeSummary(organizationId: string | null) {
  const { data: representations = [], isLoading: isLoadingReps } =
    useNetworkRepresentationsQuery(organizationId)
  const board = useNetworkBoard(representations, 'BACKOFFICE')
  const built = useMemo(
    () => buildNetworkBackofficeSummary(buildNetworkColumns(board.data), new Date()),
    [board.data],
  )
  return { ...built, isLoading: isLoadingReps || board.isLoading }
}
