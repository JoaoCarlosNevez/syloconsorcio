// Comissões no celular (/m/comissoes): quanto deve cair na próxima sexta, os
// totais e cada comissão por cota, com o status (prevista, confirmada, paga).
// O Dono e o Supervisor alternam pra equipe e o Master vê a rede (por
// Representação): filtram por vendedor e status,
// acertam o %, a data, confirmam e marcam como paga. É tudo previsão — o
// pagamento costuma sair na sexta seguinte ao Ganho, mas quem confirma é o
// Dono ou o Supervisor.

import { Skeleton } from '@sylocrm/ui'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router-dom'
import { type MobileCommissionItem, useMobileCommissions } from '../../hooks/useMobileCommissions'
import { formatPercentInput, parsePercent, percentToInput } from '../../lib/adhesion-checklist'
import {
  COMMISSION_STATUS_LABELS,
  type CommissionStatus,
  formatPayDate,
} from '../../lib/commissions-api'
import { formatMoney } from '../../lib/mobile'
import {
  type CommissionPeriod,
  type CommissionView,
  commissionAmount,
  commissionDetail,
  groupCommissions,
  isNetworkItem,
  monthName,
  nextStatusActions,
  previousMonthKey,
} from '../../lib/mobile-commissions'
import styles from './Mobile.module.css'
import { Sheet, useToast } from './MobileUi'

const STATUS_PILL: Record<CommissionStatus, string> = {
  ESTIMATED: styles.pill ?? '',
  CONFIRMED: `${styles.pill} ${styles.pillHot}`,
  PAID: `${styles.pill} ${styles.pillWon}`,
}

const STATUS_FILTERS: { value: CommissionStatus | ''; label: string }[] = [
  { value: '', label: 'Todas' },
  { value: 'ESTIMATED', label: 'Previstas' },
  { value: 'CONFIRMED', label: 'Confirmadas' },
  { value: 'PAID', label: 'Pagas' },
]

function CommissionRow({
  item,
  showSeller,
  onOpen,
}: {
  item: MobileCommissionItem
  showSeller: boolean
  onOpen: ((item: MobileCommissionItem) => void) | null
}) {
  const body = (
    <>
      <span className={styles.grow}>
        <span className={styles.rowTitle}>
          {showSeller ? `${item.leadName} · ${item.sellerName}` : item.leadName}
        </span>
        <span className={styles.rowSub}>{commissionDetail(item)}</span>
      </span>
      <span className={styles.commissionSide}>
        <strong className={item.amountCents === null ? styles.rowMissing : undefined}>
          {commissionAmount(item)}
        </strong>
        <span className={STATUS_PILL[item.status]}>{COMMISSION_STATUS_LABELS[item.status]}</span>
      </span>
    </>
  )
  if (onOpen) {
    return (
      <button type="button" className={styles.row} onClick={() => onOpen(item)}>
        {body}
      </button>
    )
  }
  // Vendedor: abre a ficha, onde preenche o % enquanto não for confirmada.
  return (
    <Link to={`/m/leads/${item.leadId}/adesao`} className={styles.row}>
      {body}
    </Link>
  )
}

function ManageSheet({
  item,
  isSaving,
  onSave,
  onClose,
}: {
  item: MobileCommissionItem
  isSaving: boolean
  onSave: (
    payload: { percent?: number; expectedPayDate?: string; status?: CommissionStatus },
    message: string,
  ) => Promise<void>
  onClose: () => void
}) {
  const [percent, setPercent] = useState(percentToInput(item.percent))
  const [payDate, setPayDate] = useState(item.expectedPayDate)
  const [error, setError] = useState<string | null>(null)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const parsed = parsePercent(percent)
    if (parsed === null) {
      setError('Informe um % maior que 0 e até 100.')
      return
    }
    if (!payDate) {
      setError('Informe a data prevista.')
      return
    }
    setError(null)
    const payload: { percent?: number; expectedPayDate?: string } = {}
    if (parsed !== item.percent) payload.percent = parsed
    if (payDate !== item.expectedPayDate) payload.expectedPayDate = payDate
    if (Object.keys(payload).length === 0) {
      onClose()
      return
    }
    void onSave(payload, 'Comissão atualizada')
  }

  return (
    <Sheet onClose={onClose}>
      <h3>{item.leadName}</h3>
      <p className={styles.note}>
        {item.sellerName} · {commissionDetail(item)}
        <br />
        {COMMISSION_STATUS_LABELS[item.status]}
        {item.status === 'PAID' && item.paidAt
          ? ` em ${new Date(item.paidAt).toLocaleDateString('pt-BR')}`
          : ` · previsão ${formatPayDate(item.expectedPayDate)}`}
      </p>
      {item.status !== 'PAID' && (
        <form className={styles.form} onSubmit={onSubmit}>
          <label className={styles.field}>
            Comissão (%)
            <input
              className={styles.input}
              value={percent}
              inputMode="decimal"
              placeholder="Ex: 1,5"
              onChange={(event) => setPercent(formatPercentInput(event.target.value))}
            />
          </label>
          <label className={styles.field}>
            Pagamento previsto
            <input
              className={styles.input}
              type="date"
              value={payDate}
              onChange={(event) => setPayDate(event.target.value)}
            />
          </label>
          {error && <p className={styles.error}>{error}</p>}
          <button type="submit" className={`${styles.btn} ${styles.btnLine}`} disabled={isSaving}>
            {isSaving ? 'Salvando…' : 'Salvar % e data'}
          </button>
        </form>
      )}
      <div className={styles.two}>
        {nextStatusActions(item.status).map((action) => (
          <button
            key={action.status}
            type="button"
            className={`${styles.btn} ${action.primary ? styles.btnPrimary : styles.btnLine}`}
            disabled={isSaving || (action.status !== 'ESTIMATED' && item.percent === null)}
            onClick={() => void onSave({ status: action.status }, action.done)}
          >
            {action.label}
          </button>
        ))}
      </div>
      {item.percent === null && <p className={styles.note}>Defina o % antes de confirmar.</p>}
      {/* O lead é de uma Representação: o Master não abre de dentro da rede. */}
      {!isNetworkItem(item) && (
        <Link to={`/m/leads/${item.leadId}`} className={`${styles.btn} ${styles.btnGhost}`}>
          Abrir o lead
        </Link>
      )}
    </Sheet>
  )
}

export function MobileCommissionsPage() {
  const c = useMobileCommissions()
  const toast = useToast()
  const [selected, setSelected] = useState<MobileCommissionItem | null>(null)
  const { open, paid } = groupCommissions(c.items)
  const totals = c.totals
  const periods: { value: CommissionPeriod; label: string }[] = [
    { value: 'aberto', label: 'Em aberto' },
    { value: 'mes', label: monthName(c.currentMonth) },
    { value: 'mesPassado', label: monthName(previousMonthKey(c.currentMonth)) },
  ]

  async function save(
    payload: { percent?: number; expectedPayDate?: string; status?: CommissionStatus },
    message: string,
  ) {
    if (!selected) return
    try {
      await c.save(selected.id, payload)
      setSelected(null)
      toast.show(message)
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Não deu pra salvar. Tente de novo.')
    }
  }

  const onOpen = c.canManage ? setSelected : null

  return (
    <main className={styles.content}>
      <div className={styles.top}>
        <h1 className={styles.title}>Comissões</h1>
      </div>

      {/* Troca de visão (Dono e Supervisor): controle segmentado, diferente
          dos chips de filtro logo abaixo. */}
      {c.canSwitchView && (
        <div className={styles.segmented} role="tablist" aria-label="Visão">
          {(['minhas', 'equipe'] as CommissionView[]).map((view) => (
            <button
              key={view}
              type="button"
              role="tab"
              aria-selected={c.view === view}
              className={`${styles.segment} ${c.view === view ? styles.segmentOn : ''}`}
              onClick={() => c.setView(view)}
            >
              {view === 'minhas' ? 'Minhas' : 'Equipe'}
            </button>
          ))}
        </div>
      )}

      {/* Filtros antes dos totais: dá pra filtrar sem rolar a tela. */}
      <div className={styles.chips}>
        {periods.map((period) => (
          <button
            key={period.value}
            type="button"
            className={`${styles.chip} ${c.period === period.value ? styles.chipOn : ''}`}
            onClick={() => c.setPeriod(period.value)}
          >
            {period.label}
          </button>
        ))}
      </div>

      {c.showSeller && (
        <>
          {c.view === 'rede' && (
            <select
              className={styles.select}
              value={c.representationId}
              aria-label="Representação"
              onChange={(event) => c.setRepresentationId(event.target.value)}
            >
              <option value="">Todas as Representações</option>
              {c.organizations.map((organization) => (
                <option key={organization.id} value={organization.id}>
                  {organization.name}
                </option>
              ))}
            </select>
          )}
          <select
            className={styles.select}
            value={c.sellerUserId}
            aria-label="Vendedor"
            onChange={(event) => c.setSellerUserId(event.target.value)}
          >
            <option value="">Todos os vendedores</option>
            {c.sellers.map((seller) => (
              <option key={seller.id} value={seller.id}>
                {seller.name}
              </option>
            ))}
          </select>
          <div className={styles.chips}>
            {STATUS_FILTERS.map((filter) => (
              <button
                key={filter.label}
                type="button"
                className={`${styles.chip} ${c.status === filter.value ? styles.chipOn : ''}`}
                onClick={() => c.setStatus(filter.value)}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </>
      )}

      {c.isLoading || !totals ? (
        c.isError ? (
          <p className={styles.empty}>Não deu pra carregar as comissões. Tente de novo.</p>
        ) : (
          <>
            <Skeleton width="100%" height={120} />
            <Skeleton width="100%" height={140} />
            <Skeleton width="100%" height={200} />
          </>
        )
      ) : (
        <>
          <section className={`${styles.card} ${styles.forecastCard}`}>
            <p className={styles.eyebrow}>
              Previsão pra {formatPayDate(totals.nextPayDate)}
              {c.view === 'equipe' ? ' · equipe' : c.view === 'rede' ? ' · rede' : ''}
            </p>
            <strong className={styles.forecastValue}>{formatMoney(totals.nextPayDateCents)}</strong>
            <p className={styles.note}>
              {c.view === 'minhas'
                ? 'Valor estimado, sujeito à confirmação do Dono ou do Supervisor.'
                : 'Valor estimado até cada comissão ser confirmada.'}{' '}
              O pagamento costuma sair na sexta seguinte ao Ganho.
            </p>
          </section>

          <div className={styles.statGrid}>
            <div className={`${styles.card} ${styles.stat}`}>
              <span className={styles.statLabel}>Previsto</span>
              <span className={styles.statValue}>{formatMoney(totals.estimatedCents)}</span>
              <span className={styles.statCaption}>a confirmar</span>
            </div>
            <div className={`${styles.card} ${styles.stat}`}>
              <span className={styles.statLabel}>Confirmado</span>
              <span className={styles.statValue}>{formatMoney(totals.confirmedCents)}</span>
              <span className={styles.statCaption}>a receber</span>
            </div>
            {/* Verde só quando houve pagamento: "R$ 0" em verde parecia boa notícia. */}
            <div
              className={
                totals.paidCents > 0
                  ? `${styles.card} ${styles.stat} ${styles.statOk}`
                  : `${styles.card} ${styles.stat}`
              }
            >
              <span className={styles.statLabel}>Pago</span>
              <span className={styles.statValue}>{formatMoney(totals.paidCents)}</span>
              <span className={styles.statCaption}>
                {c.period === 'aberto' ? 'últimos 60 dias' : 'no mês'}
              </span>
            </div>
            <div className={`${styles.card} ${styles.stat}`}>
              <span className={styles.statLabel}>Total de {monthName(c.currentMonth)}</span>
              <span className={styles.statValue}>
                {c.monthTotalCents === null ? '—' : formatMoney(c.monthTotalCents)}
              </span>
              <span className={styles.statCaption}>estimado + confirmado + pago</span>
            </div>
          </div>

          {totals.missingPercentCount > 0 && (
            <p className={`${styles.note} ${styles.rowMissing}`}>
              {totals.missingPercentCount === 1
                ? '1 comissão sem o % — preencha na ficha de adesão pra entrar na previsão.'
                : `${totals.missingPercentCount} comissões sem o % — preencha na ficha de adesão pra entrarem na previsão.`}
            </p>
          )}
        </>
      )}

      {c.isLoading ? (
        <div className={`${styles.card} ${styles.list}`}>
          {[0, 1, 2].map((i) => (
            <div key={i} className={styles.row}>
              <Skeleton width="100%" height={36} />
            </div>
          ))}
        </div>
      ) : c.items.length === 0 ? (
        !c.isError && (
          <p className={styles.empty}>
            {c.view === 'rede'
              ? 'Nenhuma comissão da rede neste período.'
              : c.view === 'equipe'
                ? 'Nenhuma comissão da equipe neste período.'
                : 'Nenhuma comissão neste período. Ao marcar um lead como Ganho, cada cota da ficha vira uma comissão aqui.'}
          </p>
        )
      ) : (
        <>
          {open.map((day) => (
            <section key={day.date}>
              <div className={styles.sectionHead}>
                <h2 className={styles.sectionTitle}>Previsão {formatPayDate(day.date)}</h2>
                <span className={styles.count}>{formatMoney(day.totalCents)}</span>
              </div>
              <div className={`${styles.card} ${styles.list}`}>
                {day.items.map((item) => (
                  <CommissionRow
                    key={item.id}
                    item={item}
                    showSeller={c.showSeller}
                    onOpen={onOpen}
                  />
                ))}
              </div>
            </section>
          ))}
          {paid.length > 0 && (
            <section>
              <h2 className={styles.sectionTitle}>Pagas</h2>
              <div className={`${styles.card} ${styles.list}`}>
                {paid.map((item) => (
                  <CommissionRow
                    key={item.id}
                    item={item}
                    showSeller={c.showSeller}
                    onOpen={onOpen}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {!c.canManage && (
        <p className={styles.note}>
          O % de cada cota é preenchido na ficha de adesão. Depois que o Dono ou o Supervisor
          confirmar, só eles mudam.
        </p>
      )}

      {selected && (
        <ManageSheet
          key={selected.id}
          item={selected}
          isSaving={c.isSaving}
          onSave={save}
          onClose={() => setSelected(null)}
        />
      )}
      {toast.node}
    </main>
  )
}
