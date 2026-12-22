// Comissões no celular (/m/comissoes): quanto deve cair na próxima sexta, os
// totais e cada comissão por cota, com o nível (Vendedor, Supervisor,
// Representação) e o status (prevista, confirmada, paga — "recebida" na
// Representação). O Dono e o Supervisor alternam pra equipe e o Master vê a
// rede (por Representação): filtram por vendedor e status. O Dono e o Master
// acertam o %, a data, confirmam e marcam como paga; o Supervisor informa só o
// próprio % enquanto for estimativa. É tudo previsão — o pagamento costuma
// sair na sexta seguinte ao Ganho.

import { Skeleton } from '@sylocrm/ui'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router-dom'
import { type MobileCommissionItem, useMobileCommissions } from '../../hooks/useMobileCommissions'
import { formatPercentInput, parsePercent, percentToInput } from '../../lib/adhesion-checklist'
import {
  COMMISSION_KIND_LABELS,
  type CommissionStatus,
  commissionStatusLabel,
  formatPayDate,
} from '../../lib/commissions-api'
import { formatMoney } from '../../lib/mobile'
import {
  type CommissionAccess,
  type CommissionPeriod,
  type CommissionView,
  commissionAmount,
  commissionDetail,
  commissionPeople,
  groupCommissions,
  isNetworkItem,
  missingPercentNote,
  monthName,
  nextStatusActions,
  paidSectionTitle,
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
  showBeneficiary,
  access,
  onOpen,
}: {
  item: MobileCommissionItem
  showBeneficiary: boolean
  access: CommissionAccess
  onOpen: (item: MobileCommissionItem) => void
}) {
  const people = commissionPeople(item, showBeneficiary)
  const body = (
    <>
      <span className={styles.grow}>
        <span className={styles.rowTitle}>{item.leadName}</span>
        <span className={styles.kindLine}>
          <span className={styles.badge}>{COMMISSION_KIND_LABELS[item.kind]}</span>
          {people && <span className={styles.kindPeople}>{people}</span>}
        </span>
        <span className={`${styles.rowSub} ${styles.commissionDetail}`}>
          {commissionDetail(item)}
        </span>
      </span>
      <span className={styles.commissionSide}>
        <strong className={item.amountCents === null ? styles.rowMissing : undefined}>
          {commissionAmount(item, access === 'percent')}
        </strong>
        <span className={STATUS_PILL[item.status]}>{commissionStatusLabel(item)}</span>
      </span>
    </>
  )
  if (access === 'full' || access === 'percent') {
    return (
      <button type="button" className={styles.row} onClick={() => onOpen(item)}>
        {body}
      </button>
    )
  }
  // Do Supervisor, já confirmada: só o Dono muda — nada a abrir.
  if (access === 'locked') return <div className={styles.row}>{body}</div>
  // Vendedor: abre a ficha, onde preenche o % enquanto não for confirmada.
  return (
    <Link to={`/m/leads/${item.leadId}/adesao`} className={styles.row}>
      {body}
    </Link>
  )
}

function ManageSheet({
  item,
  onlyPercent,
  isSaving,
  onSave,
  onClose,
}: {
  item: MobileCommissionItem
  /** Supervisor na própria comissão: só o %, sem data nem status. */
  onlyPercent: boolean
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
    if (!onlyPercent && !payDate) {
      setError('Informe a data prevista.')
      return
    }
    setError(null)
    const payload: { percent?: number; expectedPayDate?: string } = {}
    if (parsed !== item.percent) payload.percent = parsed
    if (!onlyPercent && payDate !== item.expectedPayDate) payload.expectedPayDate = payDate
    if (Object.keys(payload).length === 0) {
      onClose()
      return
    }
    void onSave(payload, onlyPercent ? 'Seu % foi salvo' : 'Comissão atualizada')
  }

  return (
    <Sheet onClose={onClose}>
      <h3>{item.leadName}</h3>
      <p className={styles.note}>
        Comissão de {COMMISSION_KIND_LABELS[item.kind]}
        {item.kind === 'SELLER' ? ` · ${item.sellerName}` : ''}
        {item.kind === 'SUPERVISOR' && item.beneficiaryName && !onlyPercent
          ? ` · ${item.beneficiaryName}`
          : ''}
        {item.kind !== 'SELLER' ? ` · venda de ${item.sellerName}` : ''}
        <br />
        {commissionDetail(item)}
        <br />
        {commissionStatusLabel(item)}
        {item.status === 'PAID' && item.paidAt
          ? ` em ${new Date(item.paidAt).toLocaleDateString('pt-BR')}`
          : ` · previsão ${formatPayDate(item.expectedPayDate)}`}
      </p>
      {item.status !== 'PAID' && (
        <form className={styles.form} onSubmit={onSubmit}>
          <label className={styles.field}>
            {onlyPercent ? 'Seu % de Supervisor' : 'Comissão (%)'}
            <input
              className={styles.input}
              value={percent}
              inputMode="decimal"
              placeholder="Ex: 1,5"
              onChange={(event) => setPercent(formatPercentInput(event.target.value))}
            />
          </label>
          {!onlyPercent && (
            <label className={styles.field}>
              {item.kind === 'REPRESENTATION' ? 'Recebimento previsto' : 'Pagamento previsto'}
              <input
                className={styles.input}
                type="date"
                value={payDate}
                onChange={(event) => setPayDate(event.target.value)}
              />
            </label>
          )}
          {error && <p className={styles.error}>{error}</p>}
          <button
            type="submit"
            className={`${styles.btn} ${onlyPercent ? styles.btnPrimary : styles.btnLine}`}
            disabled={isSaving}
          >
            {isSaving ? 'Salvando…' : onlyPercent ? 'Salvar meu %' : 'Salvar % e data'}
          </button>
        </form>
      )}
      {onlyPercent ? (
        <p className={styles.note}>
          Estimativa, sujeita à confirmação do Dono. Depois de confirmada, só o Dono muda o %, a
          data e marca como paga.
        </p>
      ) : (
        <>
          <div className={styles.two}>
            {nextStatusActions(item.status, item.kind).map((action) => (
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
        </>
      )}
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

  const missingNote = missingPercentNote(c.items, c.access)
  const forecastNote = c.isReceivable
    ? 'Valor a receber da administradora pela Representação — estimativa, sujeita à confirmação.'
    : c.isSupervisorMine
      ? 'Valor estimado, sujeito à confirmação do Dono.'
      : c.view === 'minhas'
        ? 'Valor estimado, sujeito à confirmação do Dono ou do Supervisor.'
        : 'Valor estimado até cada comissão ser confirmada.'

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
              {c.view === 'equipe'
                ? ' · equipe'
                : c.view === 'rede'
                  ? ' · rede'
                  : c.isReceivable
                    ? ' · a receber'
                    : ''}
            </p>
            <strong className={styles.forecastValue}>{formatMoney(totals.nextPayDateCents)}</strong>
            <p className={styles.note}>
              {forecastNote} O pagamento costuma sair na sexta seguinte ao Ganho.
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
              <span className={styles.statLabel}>{c.isReceivable ? 'Recebido' : 'Pago'}</span>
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

          {missingNote && (
            <p className={`${styles.note} ${styles.rowMissing}`}>
              {missingNote} Sem o %, a comissão fica fora da previsão.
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
                : c.isSupervisorMine
                  ? 'Nenhuma comissão neste período. Cada cota que o seu time ganhar vira uma comissão de Supervisor aqui.'
                  : c.isReceivable
                    ? 'Nenhuma comissão neste período. Cada cota ganha vira uma comissão da Representação aqui.'
                    : 'Nenhuma comissão neste período. Cada venda que entra no ADM (lead ganho ou card criado direto no ADM) vira uma comissão por cota aqui.'}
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
                    showBeneficiary={c.showSeller}
                    access={c.access(item)}
                    onOpen={setSelected}
                  />
                ))}
              </div>
            </section>
          ))}
          {paid.length > 0 && (
            <section>
              <h2 className={styles.sectionTitle}>{paidSectionTitle(paid)}</h2>
              <div className={`${styles.card} ${styles.list}`}>
                {paid.map((item) => (
                  <CommissionRow
                    key={item.id}
                    item={item}
                    showBeneficiary={c.showSeller}
                    access={c.access(item)}
                    onOpen={setSelected}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {c.view === 'minhas' &&
        (c.isSupervisorMine ? (
          <p className={styles.note}>
            Na comissão de Supervisor, você informa o seu % enquanto ela for estimativa. Quem
            confirma, remarca a data e marca como paga é o Dono.
          </p>
        ) : c.isReceivable ? (
          <p className={styles.note}>
            A comissão da Representação é paga pela administradora: informe o %, confirme e marque
            como recebida quando cair.
          </p>
        ) : (
          <p className={styles.note}>
            O % de cada cota é preenchido na ficha de adesão. Depois que o Dono ou o Supervisor
            confirmar, só eles mudam.
          </p>
        ))}

      {selected && (
        <ManageSheet
          key={selected.id}
          item={selected}
          onlyPercent={c.access(selected) === 'percent'}
          isSaving={c.isSaving}
          onSave={save}
          onClose={() => setSelected(null)}
        />
      )}
      {toast.node}
    </main>
  )
}
