// MasterHome — início do Master (network.read): os totais da rede, o
// comparativo das Representações ligadas a ele e o ranking unificado dos
// vendedores de todas. Clicar numa Representação entra nela como Dono (troca a
// organização ativa — o Master vê e opera tudo nela). As contas ficam na API
// (GetMasterDashboardUseCase); aqui só apresentação.

import { Skeleton } from '@sylocrm/ui'
import { useState } from 'react'
import { NowBadge, comparisonOf } from '../../components/dashboard/DeltaIndicator'
import { PeriodPicker } from '../../components/dashboard/PeriodPicker'
import { AppLayout } from '../../components/layout/AppLayout'
import { useMasterDashboardQuery } from '../../hooks/useDashboard'
import { useDashboardPeriod } from '../../hooks/useDashboardPeriod'
import { useActiveOrganization } from '../../hooks/useOrganization'
import type { MasterDashboard, RepresentationPerformance } from '../../lib/dashboard-api'
import { networkLevelName } from '../../lib/network-level'
import {
  AlertIcon,
  ClockIcon,
  GoalCell,
  PERIOD_NOUN,
  PeriodNote,
  StatCard,
  TargetIcon,
  TrendIcon,
  TrophyIcon,
  UsersIcon,
  formatMoneyShort,
  formatPercent,
  plural,
  showsGoalBar,
} from './ManagementHome'
import styles from './ManagementHome.module.css'
import masterStyles from './MasterHome.module.css'

/** Vendedores mostrados antes de "Ver todos". */
const SELLERS_PREVIEW = 10

function NetworkSalesCard({ data }: { data: MasterDashboard }) {
  const { wonValueCents, goalCents, goalPercent, projectedCents } = data.totals
  return (
    <StatCard
      label="Vendas da rede"
      value={formatMoneyShort(wonValueCents)}
      caption={`Valor que entrou no ADM ${PERIOD_NOUN[data.period]}`}
      icon={<TrophyIcon />}
      tone="gold"
      comparison={comparisonOf(data, 'wonValueCentsPercent')}
    >
      {goalCents && showsGoalBar(data.period) ? (
        <div className={styles.goal}>
          <div className={styles.goalTrack}>
            <div
              className={styles.goalFill}
              style={{ width: `${Math.min(100, goalPercent ?? 0)}%` }}
            />
          </div>
          <span className={styles.goalText}>
            {Math.round(goalPercent ?? 0)}% da meta de {formatMoneyShort(goalCents)}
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

function RepresentationsTable({
  data,
  onOpen,
}: {
  data: MasterDashboard
  onOpen: (row: RepresentationPerformance) => void
}) {
  const topValue = Math.max(1, ...data.representations.map((r) => r.summary.wonValueCents))
  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>Comparativo das representações</h2>
        <span className={styles.muted}>Clique numa representação pra ver o painel dela</span>
      </div>
      <div className={styles.tableScroller}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Representação</th>
              <th className={styles.num}>Vendas</th>
              <th>Meta</th>
              <th className={styles.num}>Ticket</th>
              <th className={styles.num}>Novos leads</th>
              <th className={styles.num}>Conversão</th>
              <th className={styles.num}>Em aberto</th>
              <th className={styles.num}>Parados +7d</th>
              <th className={styles.num}>ADM parados</th>
              <th className={styles.num}>Cotas atrasadas</th>
            </tr>
          </thead>
          <tbody>
            {data.representations.map((row) => (
              <tr key={row.id} className={styles.rowClickable}>
                <td className={styles.nameCell}>
                  <button type="button" className={styles.rowButton} onClick={() => onOpen(row)}>
                    {row.name}
                    <span className={styles.cellSub}>
                      {plural(row.sellersCount, 'vendedor', 'vendedores')}
                    </span>
                  </button>
                </td>
                <td className={styles.num}>
                  <strong>{formatMoneyShort(row.summary.wonValueCents)}</strong>
                  <span className={masterStyles.shareTrack} aria-hidden="true">
                    <span
                      className={masterStyles.shareFill}
                      style={{ width: `${(row.summary.wonValueCents / topValue) * 100}%` }}
                    />
                  </span>
                  <span className={styles.cellSub}>
                    {plural(row.summary.wonCount, 'venda', 'vendas')}
                  </span>
                </td>
                <td>
                  <GoalCell
                    metrics={{ goalCents: row.summary.goalCents, goalPercent: row.goalPercent }}
                  />
                </td>
                <td className={styles.num}>
                  {row.summary.avgTicketCents ? formatMoneyShort(row.summary.avgTicketCents) : '—'}
                </td>
                <td className={styles.num}>{row.summary.newLeads}</td>
                <td className={styles.num}>{formatPercent(row.summary.conversionPercent)}</td>
                <td className={styles.num}>{row.summary.openLeads}</td>
                <AlertCell value={row.health.staleAttention} />
                <AlertCell value={row.backoffice.staleCount} />
                <AlertCell value={row.postSale.lateCount} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.panelFootnote}>
        Vendas, ticket, novos leads e conversão são do período escolhido · em aberto, parados, ADM e
        cotas atrasadas são um retrato de agora · ADM parado = há mais de 2 dias na mesma etapa
      </p>
    </section>
  )
}

function AlertCell({ value }: { value: number }) {
  return <td className={value > 0 ? `${styles.num} ${styles.numAlert}` : styles.num}>{value}</td>
}

function NetworkSellersTable({ data }: { data: MasterDashboard }) {
  const [showAll, setShowAll] = useState(false)
  if (data.sellers.length === 0) return null
  const rows = showAll ? data.sellers : data.sellers.slice(0, SELLERS_PREVIEW)
  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>Ranking de vendedores da rede</h2>
        <span className={styles.muted}>Todas as representações, pelo valor vendido</span>
      </div>
      <div className={styles.tableScroller}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.num}>#</th>
              <th>Vendedor</th>
              <th className={styles.num}>Vendas</th>
              <th className={styles.num}>Novos leads</th>
              <th className={styles.num}>Conversão</th>
              <th className={styles.num}>Em aberto</th>
              <th>Meta</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${row.representationId}:${row.userId}`}>
                <td className={styles.num}>{index + 1}º</td>
                <td className={styles.nameCell}>
                  <span className={styles.person}>
                    <img
                      src={row.avatarUrl ?? '/default-avatar.svg'}
                      alt=""
                      className={styles.personAvatar}
                    />
                    <span>
                      {row.name}
                      <span className={styles.cellSub}>{row.representationName}</span>
                    </span>
                  </span>
                </td>
                <td className={styles.num}>
                  <strong>{formatMoneyShort(row.wonValueCents)}</strong>
                  <span className={styles.cellSub}>{plural(row.wonCount, 'venda', 'vendas')}</span>
                </td>
                <td className={styles.num}>{row.newLeads}</td>
                <td className={styles.num}>{formatPercent(row.conversionPercent)}</td>
                <td className={styles.num}>{row.openLeads}</td>
                <td>
                  <GoalCell metrics={row} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.sellers.length > SELLERS_PREVIEW && (
        <button
          type="button"
          className={masterStyles.showAll}
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll ? 'Mostrar menos' : `Ver todos os ${data.sellers.length} vendedores`}
        </button>
      )}
    </section>
  )
}

function MasterSkeleton() {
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
      <Skeleton variant="rect" width="100%" height="320px" style={{ borderRadius: 16 }} />
      <Skeleton variant="rect" width="100%" height="420px" style={{ borderRadius: 16 }} />
    </>
  )
}

export function MasterHome() {
  const { organizationId, membership, setActiveOrganizationId } = useActiveOrganization()
  const { value: period, setPeriod } = useDashboardPeriod()
  const isDiretoria = membership?.organizationType === 'INCORPORADORA'
  const levelName = networkLevelName(membership?.organizationType)
  // Filtros: vazio = a rede toda. Na Diretoria, também por Master.
  const [masterId, setMasterId] = useState<string>('')
  const [representationId, setRepresentationId] = useState<string>('')
  const { data, isLoading, isError, error, refetch } = useMasterDashboardQuery(
    organizationId,
    period,
    { representationId: representationId || null, masterId: masterId || null },
  )
  const masters = data?.masters ?? []
  // As Representações oferecidas seguem o Master escolhido.
  const network = (data?.network ?? []).filter((rep) => !masterId || rep.masterId === masterId)

  return (
    <AppLayout>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>Visão {isDiretoria ? 'da Diretoria' : 'do Master'}</h1>
            <p className={styles.subtitle}>{membership?.organizationName}</p>
          </div>
          <div className={styles.headerControls}>
            {isDiretoria && masters.length > 1 && (
              <select
                className={styles.select}
                value={masterId}
                onChange={(event) => {
                  setMasterId(event.target.value)
                  setRepresentationId('')
                }}
                aria-label="Master"
              >
                <option value="">Todos os Masters</option>
                {masters.map((master) => (
                  <option key={master.id} value={master.id}>
                    {master.name}
                  </option>
                ))}
              </select>
            )}
            {network.length > 1 && (
              <select
                className={styles.select}
                value={representationId}
                onChange={(event) => setRepresentationId(event.target.value)}
                aria-label="Representação"
              >
                <option value="">Todas as representações</option>
                {network.map((rep) => (
                  <option key={rep.id} value={rep.id}>
                    {rep.name}
                  </option>
                ))}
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
          <MasterSkeleton />
        ) : data.representations.length === 0 ? (
          <section className={styles.panel}>
            <p className={styles.empty}>
              Nenhuma representação ligada a {isDiretoria ? 'esta' : 'este'} {levelName} ainda.
              Assim que a Sylo ligar as representações da sua rede, o comparativo aparece aqui.
            </p>
          </section>
        ) : (
          <>
            <PeriodNote data={data} />
            <div className={styles.cardGridAuto}>
              <NetworkSalesCard data={data} />
              <StatCard
                label="Novos leads"
                value={data.totals.newLeads.toLocaleString('pt-BR')}
                caption={`Entraram ${PERIOD_NOUN[data.period]} em ${plural(
                  data.representations.length,
                  'representação',
                  'representações',
                )}`}
                icon={<UsersIcon />}
                comparison={comparisonOf(data, 'newLeadsPercent')}
              />
              <StatCard
                label="Taxa de conversão"
                value={formatPercent(data.totals.conversionPercent)}
                caption={`Vendas ÷ (vendas + perdidos) ${PERIOD_NOUN[data.period]}`}
                icon={<TrendIcon />}
                comparison={comparisonOf(data, 'conversionPoints')}
              />
              <StatCard
                label="Quantidade de vendas"
                value={data.totals.wonCount.toLocaleString('pt-BR')}
                caption={`${plural(data.totals.lostCount, 'perdido', 'perdidos')} ${
                  PERIOD_NOUN[data.period]
                }`}
                icon={<TrophyIcon />}
                comparison={comparisonOf(data, 'wonCountPercent')}
              />
              <StatCard
                label="Ticket médio"
                value={
                  data.totals.avgTicketCents === null
                    ? '—'
                    : formatMoneyShort(data.totals.avgTicketCents)
                }
                caption={`Valor ÷ vendas ${PERIOD_NOUN[data.period]}`}
                icon={<TrendIcon />}
                comparison={comparisonOf(data, 'avgTicketPercent')}
              />
            </div>

            <h2 className={styles.sectionTitle}>
              Saúde da rede <NowBadge label="Situação atual" />
            </h2>
            <div className={styles.cardGridAuto}>
              <StatCard
                label="Leads em aberto"
                value={data.totals.openLeads.toLocaleString('pt-BR')}
                caption="No pipeline de vendas da rede"
                icon={<TargetIcon />}
              />
              <StatCard
                label="Parados +7 dias"
                value={String(data.totals.staleAttention)}
                caption="Leads em aberto sem andar"
                icon={<ClockIcon />}
                tone={data.totals.staleAttention > 0 ? 'danger' : 'default'}
              />
              <StatCard
                label="ADM parados"
                value={String(data.totals.backofficeStale)}
                caption="Há mais de 2 dias na mesma etapa"
                icon={<ClockIcon />}
                tone={data.totals.backofficeStale > 0 ? 'danger' : 'default'}
              />
              <StatCard
                label="Cotas atrasadas"
                value={String(data.totals.postSaleLate)}
                caption="No pós-venda da rede"
                icon={<AlertIcon />}
                tone={data.totals.postSaleLate > 0 ? 'danger' : 'default'}
              />
              <StatCard
                label="Representações"
                value={String(data.representations.length)}
                caption={`${plural(data.sellers.length, 'vendedor', 'vendedores')} na rede`}
                icon={<UsersIcon />}
              />
            </div>

            <RepresentationsTable data={data} onOpen={(row) => setActiveOrganizationId(row.id)} />
            <NetworkSellersTable data={data} />
          </>
        )}
      </div>
    </AppLayout>
  )
}
