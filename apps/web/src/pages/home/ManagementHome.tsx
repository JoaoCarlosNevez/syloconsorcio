// ManagementHome — início do Dono e do Supervisor (quem tem reports.read):
// resumo do período, saúde do pipeline, os funis (vendas, ADM e pós-venda) e,
// embaixo, o desempenho de supervisores e vendedores. As contas ficam na API
// (GetManagementDashboardUseCase); aqui só apresentação. O Vendedor continua
// com o início dele (SellerHome).
//
// Período: um filtro só (PeriodPicker, guardado na URL) vale pra todos os
// cards do período (incluindo falta pra meta e o diagnóstico), cada um com a
// variação contra o período anterior. Ação do dia, funis, ADM e pós-venda são
// retrato de agora — marcados com "Agora".

import { Skeleton } from '@sylocrm/ui'
import { type ReactNode, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  type CardComparison,
  DeltaIndicator,
  NowBadge,
  comparisonOf,
} from '../../components/dashboard/DeltaIndicator'
import { PeriodPicker } from '../../components/dashboard/PeriodPicker'
import { AppLayout } from '../../components/layout/AppLayout'
import { useManagementDashboardQuery, useMyPerformanceQuery } from '../../hooks/useDashboard'
import { useDashboardPeriod } from '../../hooks/useDashboardPeriod'
import { useActiveOrganization } from '../../hooks/useOrganization'
import type {
  BackofficeSummary,
  ManagementDashboard,
  ManagementFilters,
  ManagementPeriod,
  PerformanceMetrics,
  PeriodInfo,
} from '../../lib/dashboard-api'
import { FunnelChart } from './FunnelChart'
import styles from './ManagementHome.module.css'

export const PERIOD_NOUN: Record<ManagementPeriod, string> = {
  today: 'hoje',
  week: 'na semana',
  month: 'no mês',
  last_month: 'no mês anterior',
  custom: 'no período',
}

function shortDate(iso: string): string {
  const [, month, day] = iso.split('-')
  return `${day}/${month}`
}

/** "Esta semana · 14/12 – 20/12 · comparando com 7–9 dez". */
export function PeriodNote({ data }: { data: PeriodInfo }) {
  const range =
    data.periodFrom === data.periodTo
      ? shortDate(data.periodFrom)
      : `${shortDate(data.periodFrom)} – ${shortDate(data.periodTo)}`
  return (
    <p className={styles.periodNote}>
      <strong>{data.periodLabel}</strong>
      {data.period !== 'custom' && ` · ${range}`} · comparando com {data.comparison.label}
    </p>
  )
}

// ── Formatação ───────────────────────────────────────────────────────────────

function formatMoney(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  })
}

/** "R$ 1,2 mi" / "R$ 350 mil" — pra caber nos cards. */
export function formatMoneyShort(cents: number): string {
  const reais = cents / 100
  if (reais >= 1_000_000) {
    return `R$ ${(reais / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  }
  if (reais >= 10_000) {
    return `R$ ${Math.round(reais / 1000).toLocaleString('pt-BR')} mil`
  }
  return formatMoney(cents)
}

export function formatPercent(value: number | null): string {
  return value === null ? '—' : `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

function formatDays(value: number | null): string {
  if (value === null) return '—'
  if (value < 1) return 'menos de 1d'
  return `${Math.round(value)}d`
}

export function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString('pt-BR')} ${count === 1 ? one : many}`
}

/** Minutos em "35 min", "4,5 h" ou "2,3 dias". */
export function formatDuration(minutes: number | null): string {
  if (minutes === null) return '—'
  if (minutes < 60) return `${Math.round(minutes)} min`
  const hours = minutes / 60
  if (hours < 24) return `${hours.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`
  const days = (hours / 24).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  return `${days} ${days === '1' ? 'dia' : 'dias'}`
}

// ── Ícones ───────────────────────────────────────────────────────────────────

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export const TargetIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1" />
  </Icon>
)
export const UsersIcon = () => (
  <Icon>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
  </Icon>
)
export const TrendIcon = () => (
  <Icon>
    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
    <polyline points="16 7 22 7 22 13" />
  </Icon>
)
export const TrophyIcon = () => (
  <Icon>
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
    <path d="M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
  </Icon>
)
const UserOffIcon = () => (
  <Icon>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <line x1="17" y1="8" x2="22" y2="13" />
    <line x1="22" y1="8" x2="17" y2="13" />
  </Icon>
)
export const ClockIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <polyline points="12 7 12 12 15 14" />
  </Icon>
)
export const AlertIcon = () => (
  <Icon>
    <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </Icon>
)
const TagIcon = () => (
  <Icon>
    <path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
    <circle cx="7" cy="7" r="1.5" />
  </Icon>
)
const QueueIcon = () => (
  <Icon>
    <path d="M3 6h18M3 12h18M3 18h12" />
  </Icon>
)
const FlagIcon = () => (
  <Icon>
    <path d="M4 22V4" />
    <path d="M4 4h12l-2 4 2 4H4" />
  </Icon>
)
const ReplyIcon = () => (
  <Icon>
    <polyline points="9 17 4 12 9 7" />
    <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
  </Icon>
)
const CycleIcon = () => (
  <Icon>
    <path d="M21 12a9 9 0 1 1-3-6.7" />
    <polyline points="21 3 21 9 15 9" />
  </Icon>
)
const ActivityIcon = () => (
  <Icon>
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
  </Icon>
)
const CalendarIcon = () => (
  <Icon>
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
  </Icon>
)
const PhoneOffIcon = () => (
  <Icon>
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91" />
    <line x1="23" y1="1" x2="1" y2="23" />
  </Icon>
)
const WalletIcon = () => (
  <Icon>
    <rect x="2" y="6" width="20" height="14" rx="2" />
    <path d="M2 10h20" />
    <circle cx="17" cy="15" r="1" />
  </Icon>
)

// ── Peças ────────────────────────────────────────────────────────────────────

type CardTone = 'default' | 'gold' | 'danger'

export function StatCard({
  label,
  value,
  caption,
  icon,
  tone = 'default',
  comparison,
  snapshot = false,
  children,
}: {
  label: string
  value: string
  caption: string
  icon: ReactNode
  tone?: CardTone
  /** Variação contra o período anterior (cards do período). */
  comparison?: CardComparison
  /** Retrato de agora: não muda com o período — mostra a marca "Agora". */
  snapshot?: boolean
  children?: ReactNode
}) {
  const toneClass = tone === 'gold' ? styles.cardGold : tone === 'danger' ? styles.cardDanger : ''
  return (
    <div className={`${styles.card} ${toneClass}`}>
      <div className={styles.cardHeader}>
        <span className={styles.cardLabel}>
          {label}
          {snapshot && <NowBadge />}
        </span>
        <span className={styles.cardIcon}>{icon}</span>
      </div>
      <span className={styles.cardValue}>{value}</span>
      <span className={styles.cardCaption}>{caption}</span>
      {comparison && <DeltaIndicator comparison={comparison} />}
      {children}
    </div>
  )
}

/** Meta do período em barra — no mês, no mês anterior e no personalizado (na
 * semana e no dia a meta proporcional é pequena demais pra dizer algo). */
export function showsGoalBar(period: ManagementPeriod): boolean {
  return period === 'month' || period === 'last_month' || period === 'custom'
}

function SalesCard({ data }: { data: ManagementDashboard }) {
  const { wonValueCents, goalCents, projectedCents } = data.summary
  const goalPercent = goalCents ? Math.min(100, (wonValueCents / goalCents) * 100) : null
  return (
    <StatCard
      label="Vendas"
      value={formatMoneyShort(wonValueCents)}
      caption={`Valor que entrou no ADM ${PERIOD_NOUN[data.period]}`}
      icon={<TrophyIcon />}
      tone="gold"
      comparison={comparisonOf(data, 'wonValueCentsPercent')}
    >
      {goalCents && showsGoalBar(data.period) ? (
        <div className={styles.goal}>
          <div className={styles.goalTrack}>
            <div className={styles.goalFill} style={{ width: `${goalPercent ?? 0}%` }} />
          </div>
          <span className={styles.goalText}>
            {Math.round(goalPercent ?? 0)}% da meta
            {data.period === 'custom' ? ' proporcional' : ''} de {formatMoneyShort(goalCents)}
            {projectedCents !== null && ` · projeção ${formatMoneyShort(projectedCents)}`}
          </span>
        </div>
      ) : (
        projectedCents !== null && (
          <span className={styles.goalText}>
            Projeção do mês: {formatMoneyShort(projectedCents)}
          </span>
        )
      )}
    </StatCard>
  )
}

/** Falta pra meta e, no período em andamento, quanto vender por dia útil. */
function GoalGapCard({ data }: { data: ManagementDashboard }) {
  const gap = data.goalGap
  if (!gap) return null
  let caption: string
  if (gap.reached) {
    caption = `${formatMoneyShort(gap.soldCents)} de ${formatMoneyShort(gap.goalCents)} ${PERIOD_NOUN[data.period]}`
  } else if (!gap.inProgress) {
    caption = `Faltou no fechamento · meta de ${formatMoneyShort(gap.goalCents)}`
  } else if (gap.perBusinessDayCents !== null && gap.businessDaysLeft !== null) {
    caption = `${plural(gap.businessDaysLeft, 'dia útil restante', 'dias úteis restantes')}, contando hoje`
  } else {
    caption = 'Nenhum dia útil restante no período'
  }
  return (
    <StatCard
      label="Falta pra meta"
      value={gap.reached ? 'Meta batida' : formatMoneyShort(gap.remainingCents)}
      caption={caption}
      icon={<FlagIcon />}
      tone={gap.reached ? 'gold' : 'default'}
    >
      {!gap.reached && gap.perBusinessDayCents !== null && (
        <span className={styles.cardHighlight}>
          {formatMoneyShort(gap.perBusinessDayCents)} por dia útil
        </span>
      )}
    </StatCard>
  )
}

/** Diagnóstico do período: primeira resposta, ciclo, atividades e perdas. */
function DiagnosticsSection({ data, mine = false }: { data: ManagementDashboard; mine?: boolean }) {
  const { firstResponse, salesCycle, activities, lostReasons } = data.diagnostics
  const noun = PERIOD_NOUN[data.period]
  const against = data.comparison.label
  const maxLost = lostReasons.reduce((max, row) => Math.max(max, row.count), 0)
  return (
    <>
      <h2 className={styles.sectionTitle}>Diagnóstico</h2>
      <div className={styles.cardGridAuto}>
        <StatCard
          label="Primeira resposta"
          value={formatDuration(firstResponse.avgMinutes)}
          caption={
            firstResponse.leadsCreated === 0
              ? `Nenhum lead entrou ${noun}`
              : `Média até o 1º contato · ${firstResponse.contacted} de ${plural(firstResponse.leadsCreated, 'lead', 'leads')} ${noun}`
          }
          icon={<ReplyIcon />}
          comparison={{
            delta: firstResponse.deltaPercent,
            unit: 'percent',
            against,
            higherIsBetter: false,
          }}
        >
          {firstResponse.withoutContact > 0 && (
            <span className={styles.cardAlert}>
              {plural(
                firstResponse.withoutContact,
                'lead ainda sem contato',
                'leads ainda sem contato',
              )}
            </span>
          )}
        </StatCard>
        <StatCard
          label="Ciclo de venda"
          value={
            salesCycle.avgDays === null
              ? '—'
              : `${salesCycle.avgDays.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${salesCycle.avgDays === 1 ? 'dia' : 'dias'}`
          }
          caption={`Da entrada do lead ao ganho · ${plural(salesCycle.wonCount, 'venda', 'vendas')} ${noun}`}
          icon={<CycleIcon />}
          comparison={{
            delta: salesCycle.deltaPercent,
            unit: 'percent',
            against,
            higherIsBetter: false,
          }}
        />
        <StatCard
          label="Atividades"
          value={activities.total.toLocaleString('pt-BR')}
          caption={`Concluídas ${noun}${mine ? '' : ' pelo time'}`}
          icon={<ActivityIcon />}
          comparison={{ delta: activities.deltaPercent, unit: 'percent', against }}
        >
          <dl className={styles.breakdown}>
            <dt>Ligações</dt>
            <dd>{activities.calls}</dd>
            <dt>Reuniões</dt>
            <dd>{activities.meetings}</dd>
            <dt>Visitas</dt>
            <dd>{activities.visits}</dd>
            <dt>Follow-ups</dt>
            <dd>{activities.followUps}</dd>
            <dt>Propostas enviadas</dt>
            <dd>{activities.proposals}</dd>
          </dl>
          <span className={styles.cardNote}>Mensagens de WhatsApp não são registradas</span>
        </StatCard>
      </div>

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>Motivos de perda</h2>
          <span className={styles.muted}>
            {plural(
              lostReasons.reduce((sum, row) => sum + row.count, 0),
              'perda',
              'perdas',
            )}{' '}
            {noun}
          </span>
        </div>
        {lostReasons.length === 0 ? (
          <p className={styles.empty}>Nenhum lead perdido {noun}.</p>
        ) : (
          <ul className={styles.reasonList}>
            {lostReasons.map((row) => (
              <li key={row.reason} className={styles.reasonRow}>
                <span className={styles.reasonName}>{row.reason}</span>
                <span className={styles.reasonTrack}>
                  <span
                    className={styles.reasonFill}
                    style={{ width: `${maxLost > 0 ? (row.count / maxLost) * 100 : 0}%` }}
                  />
                </span>
                <span className={styles.reasonCount}>{row.count}</span>
                <span className={styles.reasonValue}>
                  {row.valueCents ? formatMoneyShort(row.valueCents) : '—'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/** Ação do dia: o que pede atenção agora (não depende do período). */
function DayActionsSection({ data, mine = false }: { data: ManagementDashboard; mine?: boolean }) {
  const actions = data.dayActions
  return (
    <>
      <h2 className={styles.sectionTitle}>
        Ação do dia <NowBadge label="Situação atual" />
      </h2>
      {/* Vendedor: seis cards (duas linhas de três); gestor: oito. */}
      <div className={mine ? `${styles.cardGridAuto} ${styles.cardGridSix}` : styles.cardGridAuto}>
        <StatCard
          label="Tarefas atrasadas"
          value={actions.overdueTasks.toLocaleString('pt-BR')}
          caption="Em aberto, com prazo antes de hoje"
          icon={<AlertIcon />}
          tone={actions.overdueTasks > 0 ? 'danger' : 'default'}
        >
          <Link to="/app/tarefas" className={styles.cardLink}>
            Ver tarefas
          </Link>
        </StatCard>
        <StatCard
          label="Tarefas de hoje"
          value={actions.dueTodayTasks.toLocaleString('pt-BR')}
          caption="Com prazo para hoje"
          icon={<CalendarIcon />}
        >
          <Link to="/app/tarefas" className={styles.cardLink}>
            Ver tarefas
          </Link>
        </StatCard>
        <StatCard
          label="Leads sem contato"
          value={actions.leadsWithoutContact.toLocaleString('pt-BR')}
          caption={
            actions.oldestWithoutContactDays === null
              ? 'Todos os leads em aberto já foram contatados'
              : `O mais antigo entrou ${
                  actions.oldestWithoutContactDays === 0
                    ? 'hoje'
                    : `há ${plural(actions.oldestWithoutContactDays, 'dia', 'dias')}`
                }`
          }
          icon={<PhoneOffIcon />}
          tone={actions.leadsWithoutContact > 0 ? 'gold' : 'default'}
        />
        <StatCard
          label="Pipeline aberto"
          value={formatMoneyShort(actions.openPipelineCents)}
          caption={`${plural(actions.openPipelineCount, 'lead em aberto', 'leads em aberto')} nos funis de vendas`}
          icon={<WalletIcon />}
        />
        <StatCard
          label="Parados +7 dias"
          value={String(data.health.staleAttention)}
          caption="Sem mudar de etapa · atenção"
          icon={<ClockIcon />}
          tone={data.health.staleAttention > 0 ? 'danger' : 'default'}
        />
        <StatCard
          label="Parados +14 dias"
          value={String(data.health.staleRisk)}
          caption="Risco de perda"
          icon={<AlertIcon />}
          tone={data.health.staleRisk > 0 ? 'danger' : 'default'}
        />
        {!mine && (
          <>
            <StatCard
              label="Sem vendedor"
              value={String(data.health.unassigned)}
              caption="Leads em aberto sem responsável"
              icon={<UserOffIcon />}
              tone={data.health.unassigned > 0 ? 'gold' : 'default'}
            />
            <StatCard
              label="Fila pendente"
              value={String(data.health.pendingQueue)}
              caption="Aguardando um vendedor aceitar"
              icon={<QueueIcon />}
            />
          </>
        )}
      </div>
    </>
  )
}

/** Cards do período, com a variação contra o anterior. Mesma ordem no painel
 * do gestor e no do Vendedor. */
function PeriodCards({
  data,
  newLeadsCaption,
}: {
  data: ManagementDashboard
  newLeadsCaption: string
}) {
  const noun = PERIOD_NOUN[data.period]
  // Com a falta pra meta são seis cards: duas linhas de três em vez de 5 + 1.
  const gridClass = data.goalGap
    ? `${styles.cardGridAuto} ${styles.cardGridSix}`
    : styles.cardGridAuto
  return (
    <div className={gridClass}>
      <StatCard
        label="Novos leads"
        value={data.summary.newLeads.toLocaleString('pt-BR')}
        caption={`${newLeadsCaption} ${noun}`}
        icon={<UsersIcon />}
        comparison={comparisonOf(data, 'newLeadsPercent')}
      />
      <StatCard
        label="Taxa de conversão"
        value={formatPercent(data.summary.conversionPercent)}
        caption={`Vendas ÷ (vendas + perdidos) ${noun}`}
        icon={<TrendIcon />}
        comparison={comparisonOf(data, 'conversionPoints')}
      />
      <SalesCard data={data} />
      <GoalGapCard data={data} />
      <StatCard
        label="Quantidade de vendas"
        value={data.summary.wonCount.toLocaleString('pt-BR')}
        caption={`${plural(data.summary.lostCount, 'perdido', 'perdidos')} ${noun}`}
        icon={<TrophyIcon />}
        comparison={comparisonOf(data, 'wonCountPercent')}
      />
      <StatCard
        label="Ticket médio"
        value={
          data.summary.avgTicketCents === null ? '—' : formatMoneyShort(data.summary.avgTicketCents)
        }
        caption={`Valor ÷ vendas ${noun}`}
        icon={<TagIcon />}
        comparison={comparisonOf(data, 'avgTicketPercent')}
      />
    </div>
  )
}

function SalesFunnelCard({
  data,
  onSelectFunnel,
}: {
  data: ManagementDashboard
  onSelectFunnel: (id: string) => void
}) {
  const funnel = data.salesFunnel
  if (!funnel) return null
  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>
          Funil de Conversão <NowBadge />
        </h2>
        {data.salesFunnels.length > 1 && (
          <select
            className={styles.select}
            value={funnel.id}
            onChange={(e) => onSelectFunnel(e.target.value)}
            aria-label="Funil"
          >
            {data.salesFunnels.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className={styles.stageScroller}>
        <div
          className={styles.stageGrid}
          style={{ gridTemplateColumns: `repeat(${funnel.stages.length}, minmax(150px, 1fr))` }}
        >
          {funnel.stages.map((stage) => (
            <div key={stage.id} className={styles.stageCol}>
              <span className={styles.stageName}>
                <span className={styles.stageDot} style={{ background: stage.color }} />
                {stage.name}
              </span>
              <span className={styles.stageCount}>{stage.count.toLocaleString('pt-BR')}</span>
              <dl className={styles.stageStats}>
                <dt>Valor</dt>
                <dd>{stage.valueCents ? formatMoneyShort(stage.valueCents) : '—'}</dd>
                <dt>Tempo médio</dt>
                <dd>{formatDays(stage.avgDaysInStage)}</dd>
                <dt>Conversão</dt>
                <dd style={{ color: stage.color }}>{formatPercent(stage.conversionPercent)}</dd>
              </dl>
            </div>
          ))}

          <div className={styles.chartRow} style={{ gridColumn: '1 / -1' }}>
            <FunnelChart counts={funnel.stages.map((s) => s.count)} />
            <div
              className={styles.chartLabels}
              style={{ gridTemplateColumns: `repeat(${funnel.stages.length}, 1fr)` }}
            >
              {funnel.stages.map((stage) => (
                <span key={stage.id}>{stage.count}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <p className={styles.panelFootnote}>
        {plural(funnel.wonCount, 'lead ganho', 'leads ganhos')} neste funil desde o início ·
        conversão = quantos dos que chegaram na etapa seguiram adiante (a última, em Ganho) · tempo
        médio = há quanto tempo os leads de hoje estão na etapa
      </p>
    </section>
  )
}

function BackofficeCard({ data }: { data: ManagementDashboard }) {
  if (!data.backoffice) return null
  return <BackofficePanel adm={data.backoffice} />
}

/** Funil ADM por etapa: cards, tempo médio, parados e os mais antigos. Usado
 * também no início do Administrativo (HomePage). */
export function BackofficePanel({
  adm,
  onOpenCard,
}: {
  adm: BackofficeSummary
  /** Abre o card em outro lugar (ADM da rede); padrão: o Kanban ADM. */
  onOpenCard?: (leadId: string) => void
}) {
  const navigate = useNavigate()
  const total = adm.stages.reduce((sum, stage) => sum + stage.count, 0)
  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>
          Funil {adm.name ?? 'ADM'} <NowBadge />
        </h2>
        {adm.staleCount > 0 ? (
          <span className={styles.badgeDanger}>
            {plural(adm.staleCount, 'card parado', 'cards parados')} há mais de 2 dias
          </span>
        ) : (
          total > 0 && <span className={styles.badgeOk}>Tudo andando</span>
        )}
      </div>

      <div className={styles.admStages}>
        {adm.stages.map((stage) => (
          <div key={stage.id} className={styles.admStage}>
            <span className={styles.admStageBar} style={{ background: stage.color }} />
            <span className={styles.stageName}>{stage.name}</span>
            <span className={styles.stageCount}>{stage.count}</span>
            <span className={styles.admStageMeta}>
              {stage.count === 0
                ? 'vazio'
                : `média ${formatDays(stage.avgDaysInStage)}${
                    stage.staleCount ? ` · ${stage.staleCount} parado(s)` : ''
                  }`}
            </span>
          </div>
        ))}
      </div>

      <h3 className={styles.subTitle}>Há mais tempo na mesma etapa</h3>
      {adm.oldest.length === 0 ? (
        <p className={styles.empty}>
          Nenhum cliente no ADM agora. Todo lead ganho num funil de vendas aparece aqui.
        </p>
      ) : (
        <ul className={styles.oldestList}>
          {adm.oldest.map((card) => (
            <li key={card.leadId}>
              <button
                type="button"
                className={styles.oldestRow}
                onClick={() =>
                  onOpenCard
                    ? onOpenCard(card.leadId)
                    : navigate('/app/adm', {
                        state: { openLeadId: card.leadId, funnelId: adm.id },
                      })
                }
              >
                <span className={styles.oldestName}>{card.name}</span>
                <span className={styles.oldestStage}>{card.stageName}</span>
                <span className={styles.oldestSeller}>{card.sellerName ?? 'Sem vendedor'}</span>
                <span className={card.daysInStage > 2 ? styles.oldestDaysLate : styles.oldestDays}>
                  {card.daysInStage === 0 ? 'hoje' : plural(card.daysInStage, 'dia', 'dias')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function PostSaleCard({ data }: { data: ManagementDashboard }) {
  const post = data.postSale
  if (!post) return null
  const latePercent = post.activeCount > 0 ? (post.lateCount / post.activeCount) * 100 : null
  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>
          Pós-venda · inadimplência <NowBadge />
        </h2>
        {post.activeCount > 0 &&
          (post.lateCount > 0 ? (
            <span className={styles.badgeDanger}>
              {plural(post.lateCount, 'cota atrasada', 'cotas atrasadas')} (
              {formatPercent(latePercent)})
            </span>
          ) : (
            <span className={styles.badgeOk}>Nenhuma cota atrasada</span>
          ))}
      </div>
      {post.activeCount === 0 ? (
        <p className={styles.empty}>
          Nenhum cliente no pós-venda ainda. Todo lead ganho no ADM (Efetivado) aparece aqui.
        </p>
      ) : (
        <div className={styles.admStages}>
          {post.stages.map((stage) => (
            <div key={stage.id} className={styles.admStage}>
              <span className={styles.admStageBar} style={{ background: stage.color }} />
              <span className={styles.stageName}>{stage.name}</span>
              <span className={styles.stageCount}>{stage.count}</span>
              <span className={styles.admStageMeta}>
                {post.activeCount > 0
                  ? `${formatPercent(Math.round((stage.count / post.activeCount) * 1000) / 10)} da carteira`
                  : '—'}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function DashboardSkeleton() {
  return (
    <>
      <div className={styles.cardGridAuto}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton
            key={i}
            variant="rect"
            width="100%"
            height="150px"
            style={{ borderRadius: 16 }}
          />
        ))}
      </div>
      <div className={styles.cardGridAuto}>
        {[0, 1, 2].map((i) => (
          <Skeleton
            key={i}
            variant="rect"
            width="100%"
            height="190px"
            style={{ borderRadius: 16 }}
          />
        ))}
      </div>
      <Skeleton variant="rect" width="100%" height="160px" style={{ borderRadius: 16 }} />
      <div className={styles.cardGridAuto}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton
            key={i}
            variant="rect"
            width="100%"
            height="150px"
            style={{ borderRadius: 16 }}
          />
        ))}
      </div>
      <Skeleton variant="rect" width="100%" height="420px" style={{ borderRadius: 16 }} />
    </>
  )
}

export function GoalCell({
  metrics,
}: {
  metrics: Pick<PerformanceMetrics, 'goalCents' | 'goalPercent'>
}) {
  if (metrics.goalCents === null || metrics.goalPercent === null) {
    return <span className={styles.muted}>sem meta</span>
  }
  return (
    <span className={styles.goalCell}>
      <span className={styles.goalCellTrack}>
        <span
          className={metrics.goalPercent >= 100 ? styles.goalCellFillDone : styles.goalCellFill}
          style={{ width: `${Math.min(100, metrics.goalPercent)}%` }}
        />
      </span>
      <span className={styles.goalCellText}>
        {formatPercent(metrics.goalPercent)} de {formatMoneyShort(metrics.goalCents)}
      </span>
    </span>
  )
}

/** Colunas comuns de desempenho (depois do nome). */
function MetricCells({ metrics }: { metrics: PerformanceMetrics }) {
  return (
    <>
      <td className={styles.num}>
        <strong>{formatMoneyShort(metrics.wonValueCents)}</strong>
        <span className={styles.cellSub}>{plural(metrics.wonCount, 'venda', 'vendas')}</span>
      </td>
      <td className={styles.num}>{metrics.newLeads}</td>
      <td className={styles.num}>{formatPercent(metrics.conversionPercent)}</td>
      <td className={styles.num}>{metrics.openLeads}</td>
      <td className={metrics.staleLeads > 0 ? `${styles.num} ${styles.numAlert}` : styles.num}>
        {metrics.staleLeads}
      </td>
      <td>
        <GoalCell metrics={metrics} />
      </td>
    </>
  )
}

function MetricHeaders() {
  return (
    <>
      <th className={styles.num}>Vendas</th>
      <th className={styles.num}>Novos leads</th>
      <th className={styles.num}>Conversão</th>
      <th className={styles.num}>Em aberto</th>
      <th className={styles.num}>Parados +7d</th>
      <th>Meta</th>
    </>
  )
}

function SupervisorsTable({
  data,
  onSelect,
}: {
  data: ManagementDashboard
  onSelect: (supervisorUserId: string) => void
}) {
  if (!data.supervisors || data.supervisors.length === 0) return null
  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>Desempenho dos supervisores</h2>
        <span className={styles.muted}>Soma do time de cada um · clique pra ver o time</span>
      </div>
      <div className={styles.tableScroller}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Supervisor</th>
              <th className={styles.num}>Time</th>
              <MetricHeaders />
            </tr>
          </thead>
          <tbody>
            {data.supervisors.map((row) => (
              <tr
                key={row.userId ?? 'sem-supervisor'}
                className={row.userId ? styles.rowClickable : styles.rowMuted}
              >
                <td className={styles.nameCell}>
                  {row.userId ? (
                    <button
                      type="button"
                      className={styles.rowButton}
                      onClick={() => onSelect(row.userId as string)}
                    >
                      {row.name}
                    </button>
                  ) : (
                    row.name
                  )}
                </td>
                <td className={styles.num}>{plural(row.teamSize, 'vendedor', 'vendedores')}</td>
                <MetricCells metrics={row} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.supervisors.some((row) => row.userId === null) && (
        <p className={styles.panelFootnote}>
          Vendedores sem supervisor entram na última linha — ligue cada um ao supervisor em
          Configurações → Equipe.
        </p>
      )}
    </section>
  )
}

function SellersTable({
  data,
  onSelect,
}: {
  data: ManagementDashboard
  onSelect: (sellerUserId: string) => void
}) {
  if (data.sellers.length === 0) return null
  const isSingle = data.scope.kind === 'seller'
  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>
          {isSingle ? 'Desempenho do vendedor' : 'Desempenho dos vendedores'}
        </h2>
        {!isSingle && (
          <span className={styles.muted}>Clique num vendedor pra ver só os números dele</span>
        )}
      </div>
      <div className={styles.tableScroller}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Vendedor</th>
              <MetricHeaders />
            </tr>
          </thead>
          <tbody>
            {data.sellers.map((row) => (
              <tr key={row.userId} className={isSingle ? undefined : styles.rowClickable}>
                <td className={styles.nameCell}>
                  <button
                    type="button"
                    className={styles.rowButton}
                    onClick={() => onSelect(row.userId)}
                    disabled={isSingle}
                  >
                    <span className={styles.person}>
                      <img
                        src={row.avatarUrl ?? '/default-avatar.svg'}
                        alt=""
                        className={styles.personAvatar}
                      />
                      <span>
                        {row.name}
                        {row.supervisorName && (
                          <span className={styles.cellSub}>Time de {row.supervisorName}</span>
                        )}
                      </span>
                    </span>
                  </button>
                </td>
                <MetricCells metrics={row} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** "" = visão padrão; "sup:<id>" = time de um supervisor; "sel:<id>" = vendedor. */
function filterValue(filters: ManagementFilters): string {
  if (filters.sellerUserId) return `sel:${filters.sellerUserId}`
  if (filters.supervisorUserId) return `sup:${filters.supervisorUserId}`
  return ''
}

function parseFilter(value: string): ManagementFilters {
  if (value.startsWith('sel:')) return { sellerUserId: value.slice(4), supervisorUserId: null }
  if (value.startsWith('sup:')) return { sellerUserId: null, supervisorUserId: value.slice(4) }
  return { sellerUserId: null, supervisorUserId: null }
}

// ── Página ───────────────────────────────────────────────────────────────────

export function ManagementHome() {
  const { organizationId, membership } = useActiveOrganization()
  const { value: period, setPeriod } = useDashboardPeriod()
  const [funnelId, setFunnelId] = useState<string | null>(null)
  const [filters, setFilters] = useState<ManagementFilters>({
    sellerUserId: null,
    supervisorUserId: null,
  })
  const { data, isLoading, isError, error, refetch } = useManagementDashboardQuery(
    organizationId,
    period,
    funnelId,
    filters,
  )
  // Opções do seletor de visão — mantém as últimas enquanto recarrega.
  const options = data?.filters
  const baseLabel = data && data.scope.kind === 'team' ? 'Meu time' : 'Toda a representação'
  const isTeamView = data?.scope.kind === 'team' || (data?.filters.supervisors.length ?? 1) === 0

  return (
    <AppLayout>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>
              {isTeamView && !filters.sellerUserId ? 'Visão do time' : 'Visão da representação'}
            </h1>
            <p className={styles.subtitle}>
              {data?.scope.label ?? membership?.organizationName}
              {(filters.sellerUserId || filters.supervisorUserId) && (
                <button
                  type="button"
                  className={styles.clearFilter}
                  onClick={() => setFilters({ sellerUserId: null, supervisorUserId: null })}
                >
                  Limpar filtro
                </button>
              )}
            </p>
          </div>
          <div className={styles.headerControls}>
            {options && (options.sellers.length > 0 || options.supervisors.length > 0) && (
              <select
                className={styles.viewSelect}
                aria-label="Visão"
                value={filterValue(filters)}
                onChange={(e) => setFilters(parseFilter(e.target.value))}
              >
                <option value="">{baseLabel}</option>
                {options.supervisors.length > 0 && (
                  <optgroup label="Supervisores">
                    {options.supervisors.map((s) => (
                      <option key={s.userId} value={`sup:${s.userId}`}>
                        Time de {s.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {options.sellers.length > 0 && (
                  <optgroup label="Vendedores">
                    {options.sellers.map((s) => (
                      <option key={s.userId} value={`sel:${s.userId}`}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            )}
            <PeriodPicker value={period} onChange={setPeriod} />
          </div>
        </header>

        {isError ? (
          <div className={styles.errorBox}>
            <p>
              Não foi possível carregar o painel
              {error instanceof Error ? `: ${error.message}` : '.'}
            </p>
            <button type="button" className={styles.retryBtn} onClick={() => refetch()}>
              Tentar de novo
            </button>
          </div>
        ) : isLoading || !data ? (
          <DashboardSkeleton />
        ) : (
          <>
            <PeriodNote data={data} />
            <PeriodCards data={data} newLeadsCaption="Entraram" />
            <DiagnosticsSection data={data} />
            <DayActionsSection data={data} />

            <SalesFunnelCard data={data} onSelectFunnel={setFunnelId} />
            <BackofficeCard data={data} />

            <PostSaleCard data={data} />

            <SupervisorsTable
              data={data}
              onSelect={(supervisorUserId) => setFilters({ sellerUserId: null, supervisorUserId })}
            />
            <SellersTable
              data={data}
              onSelect={(sellerUserId) => setFilters({ sellerUserId, supervisorUserId: null })}
            />
          </>
        )}
      </div>
    </AppLayout>
  )
}

/** Painel do Vendedor na home dele: os mesmos números do gestor (período,
 * saúde do pipeline e funil), só com os leads dele. */
export function SellerPerformancePanel({ organizationId }: { organizationId: string | null }) {
  const { value: period, setPeriod } = useDashboardPeriod()
  const [funnelId, setFunnelId] = useState<string | null>(null)
  const { data, isLoading, isError, error, refetch } = useMyPerformanceQuery(
    organizationId,
    period,
    funnelId,
  )
  return (
    <section className={styles.sellerPanel} aria-label="Meus números">
      <header className={styles.sellerPanelHeader}>
        <h2 className={styles.sectionTitle}>Meus números</h2>
        <PeriodPicker value={period} onChange={setPeriod} />
      </header>
      {isError ? (
        <div className={styles.errorBox}>
          <p>
            Não foi possível carregar seus números
            {error instanceof Error ? `: ${error.message}` : '.'}
          </p>
          <button type="button" className={styles.retryBtn} onClick={() => refetch()}>
            Tentar de novo
          </button>
        </div>
      ) : isLoading || !data ? (
        <DashboardSkeleton />
      ) : (
        <>
          <PeriodNote data={data} />
          <PeriodCards data={data} newLeadsCaption="Chegaram pra você" />
          <DiagnosticsSection data={data} mine />
          <DayActionsSection data={data} mine />

          <SalesFunnelCard data={data} onSelectFunnel={setFunnelId} />
        </>
      )}
    </section>
  )
}
