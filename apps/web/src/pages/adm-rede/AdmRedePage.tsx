// AdmRedePage — funis da rede (/app/rede/comercial|adm|pos-venda), do
// Administrativo do Master/Diretoria e do Dono da Diretoria (network.backoffice).
// Na Diretoria o card mostra o Master e há filtro por Master: os cards do funil de todas as
// Representações ligadas ao Master, num board só (lib/network-board.ts).
//
// Ele só segue o fluxo: abre o card, confere (ficha, documentos, checklist)
// e move pra frente — arrastando pra outra coluna ou de dentro do card. Tudo
// acontece dentro da Representação do card: o LeadModal abre com a
// organização dela (ActiveOrganizationOverride) e o papel que a API dá a ele
// lá (Dono, como os demais membros do Master).
//
// Notificação 'lead.backoffice_arrived' abre direto no card: pelo state
// (sininho) ou por ?rep=&lead= (push).

import {
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { Dropdown, useToast } from '@sylocrm/ui'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AppLayout } from '../../components/layout/AppLayout'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import {
  useMembershipInQuery,
  useMoveNetworkCard,
  useNetworkBoard,
  useNetworkRepresentationsQuery,
  usePrefetchOtherNetworkBoards,
} from '../../hooks/useNetworkBackoffice'
import { ActiveOrganizationOverride, useActiveOrganization } from '../../hooks/useOrganization'
import type { Funnel } from '../../lib/funnels-api'
import type { FunnelKind } from '../../lib/funnels-api'
import { daysSince, formatBRL, resolveCardOutcome, toCardData } from '../../lib/lead-adapters'
import type { OutcomeFilter } from '../../lib/leads-api'
import { canWorkNetworkBackoffice } from '../../lib/network-backoffice-api'
import {
  type NetworkCard,
  type NetworkColumn,
  buildNetworkColumns,
  stageForColumn,
} from '../../lib/network-board'
import { hasPhone, whatsappLink } from '../../lib/phone-links'
import { deriveStageColors } from '../../lib/stage-colors'
import kanban from '../kanban/KanbanPage.module.css'
import { LeadModal } from '../kanban/LeadModal'
import styles from './AdmRedePage.module.css'

const ALL = 'todas'

/** Funil da rede por endereço (/app/rede/:funil); /app/adm-rede é o ADM. */
const NETWORK_ADM = { kind: 'BACKOFFICE' as FunnelKind, title: 'ADM da rede' }
const NETWORK_FUNNELS: Record<string, { kind: FunnelKind; title: string }> = {
  comercial: { kind: 'COMMERCIAL', title: 'Comercial da rede' },
  adm: NETWORK_ADM,
  'pos-venda': { kind: 'POST_SALE', title: 'Pós-venda da rede' },
}

const OUTCOME_LABEL: Record<OutcomeFilter, string> = {
  aberto: 'Em aberto',
  ganho: 'Ganho',
  perdido: 'Perdido',
  todos: 'Todos',
}

interface OpenCard {
  representationId: string
  leadId: string
}

// ── Card (mesmo visual do card do Kanban) ───────────────────────────────────

function PhoneIcon() {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12 19.79 19.79 0 0 1 1.61 3.41 2 2 0 0 1 3.6 1h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L7.91 8.37a16 16 0 0 0 7.72 7.72l.91-.91a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  )
}

function CalendarIcon() {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  )
}

function WhatsAppIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />
    </svg>
  )
}

/** De onde é o card: Master (na Diretoria) › Representação. */
function CardOrigin({ card, showMaster }: { card: NetworkCard; showMaster: boolean }) {
  const master = showMaster ? card.representation.masterName : null
  return (
    <span
      className={styles.origin}
      title={[master, card.representation.name].filter(Boolean).join(' › ')}
    >
      {master && (
        <>
          <span className={styles.originMaster}>{master}</span>
          <span className={styles.originSep} aria-hidden="true">
            ›
          </span>
        </>
      )}
      <span className={styles.originRep}>{card.representation.name}</span>
    </span>
  )
}

function NetworkCardView({
  card,
  showMaster,
  onOpen,
}: {
  card: NetworkCard
  showMaster: boolean
  onOpen: () => void
}) {
  const id = `${card.representation.id}:${card.lead.id}`
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id,
    data: card,
  })
  const data = toCardData(card.lead, card.funnel.stages)
  const outcome = resolveCardOutcome(card.lead)
  const outcomeClass =
    outcome === 'ganho' ? kanban.cardWon : outcome === 'perdido' ? kanban.cardLost : ''
  return (
    <div
      ref={setNodeRef}
      className={styles.cardWrap}
      style={{ transform: CSS.Translate.toString(transform), zIndex: isDragging ? 10 : undefined }}
      {...attributes}
      {...listeners}
      onClick={() => {
        if (!isDragging) onOpen()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onOpen()
      }}
    >
      <div className={`${kanban.card} ${outcomeClass} ${isDragging ? kanban.cardDragging : ''}`}>
        <CardOrigin card={card} showMaster={showMaster} />
        <div className={kanban.cardTop}>
          <span className={kanban.cardName}>{data.name}</span>
          {hasPhone(data.phone) && (
            <a
              href={whatsappLink(data.phone)}
              target="_blank"
              rel="noreferrer"
              className={kanban.whatsappBtn}
              aria-label={`WhatsApp ${data.name}`}
              onClick={(event) => event.stopPropagation()}
            >
              <WhatsAppIcon />
            </a>
          )}
        </div>
        <div className={kanban.cardPhone}>
          <span className={kanban.cardMetaIcon}>
            <PhoneIcon />
          </span>
          <span className={kanban.cardPhoneText}>{data.phone}</span>
        </div>
        <div className={kanban.cardCota}>
          <span className={kanban.cardCotaText}>{data.cota}</span>
        </div>
        <div className={kanban.cardMeta}>
          <span className={kanban.cardMetaIcon}>
            <CalendarIcon />
          </span>
          <span className={kanban.cardMetaDate}>{data.date}</span>
        </div>
        <div className={kanban.cardFooter}>
          <span
            className={kanban.sourceTag}
            style={{ background: data.sourceBg, color: data.sourceText }}
          >
            {data.source}
          </span>
          <span className={data.daysUrgent ? kanban.daysTagUrgent : kanban.daysTag}>
            {data.days}
          </span>
        </div>
      </div>
    </div>
  )
}

// ── Coluna (mesmo cabeçalho colorido do Kanban) ─────────────────────────────

function NetworkColumnView({
  column,
  showMaster,
  onOpen,
}: {
  column: NetworkColumn
  showMaster: boolean
  onOpen: (card: NetworkCard) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.key })
  const total = column.cards.reduce((sum, card) => sum + card.lead.valueCents, 0)
  const colors = deriveStageColors(column.color)
  return (
    <section
      className={`${kanban.column} ${isOver ? kanban.columnOver : ''}`}
      aria-label={column.name}
    >
      <div
        className={kanban.columnHeader}
        style={{ background: colors.headerBg, borderColor: colors.headerBorder }}
      >
        <div className={kanban.columnHeaderTop}>
          <span className={kanban.columnName} style={{ color: colors.headerText }}>
            {column.name}
          </span>
          <span className={kanban.columnCount} style={{ color: colors.countText }}>
            {column.cards.length}
          </span>
        </div>
        <span className={kanban.columnSum} style={{ color: colors.countText }}>
          R$ {formatBRL(total)}
        </span>
      </div>
      <div ref={setNodeRef} className={kanban.cardList}>
        {column.cards.map((card) => (
          <NetworkCardView
            key={`${card.representation.id}:${card.lead.id}`}
            card={card}
            showMaster={showMaster}
            onOpen={() => onOpen(card)}
          />
        ))}
        {column.cards.length === 0 && <p className={styles.emptyColumn}>Nenhum card</p>}
      </div>
    </section>
  )
}

function BoardSkeleton() {
  return (
    <div className={styles.board} aria-busy="true" aria-label="Carregando os funis da rede">
      {[0, 1, 2, 3, 4].map((column) => (
        <div key={column} className={styles.column}>
          <div className={`${styles.skeleton} ${styles.skeletonHeader}`} />
          {[0, 1, 2].map((card) => (
            <div key={card} className={`${styles.skeleton} ${styles.skeletonCard}`} />
          ))}
        </div>
      ))}
    </div>
  )
}

// ── Lista ───────────────────────────────────────────────────────────────────

function NetworkListView({
  columns,
  showMaster,
  onOpen,
}: {
  columns: NetworkColumn[]
  showMaster: boolean
  onOpen: (card: NetworkCard) => void
}) {
  const rows = columns
    .flatMap((column) => column.cards.map((card) => ({ card, column })))
    .sort(
      (a, b) =>
        new Date(b.card.lead.createdAt).getTime() - new Date(a.card.lead.createdAt).getTime(),
    )
  return (
    <div className={styles.listWrap}>
      <table className={styles.listTable}>
        <thead>
          <tr>
            <th className={styles.listHeadCell}>Cliente</th>
            {showMaster && <th className={styles.listHeadCell}>Master</th>}
            <th className={styles.listHeadCell}>Representação</th>
            <th className={styles.listHeadCell}>Etapa</th>
            <th className={styles.listHeadCell}>Telefone</th>
            <th className={styles.listHeadCell}>Valor</th>
            <th className={styles.listHeadCell}>Na etapa</th>
            <th className={styles.listHeadCell}>Situação</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td className={styles.listEmpty} colSpan={showMaster ? 8 : 7}>
                Nenhum cliente com esses filtros.
              </td>
            </tr>
          )}
          {rows.map(({ card, column }) => {
            const outcome = resolveCardOutcome(card.lead)
            return (
              <tr
                key={`${card.representation.id}:${card.lead.id}`}
                className={styles.listRow}
                tabIndex={0}
                onClick={() => onOpen(card)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') onOpen(card)
                }}
              >
                <td className={`${styles.listCell} ${styles.listName}`}>{card.lead.name}</td>
                {showMaster && (
                  <td className={styles.listCell}>
                    {card.representation.masterName && (
                      <span className={styles.masterBadge}>{card.representation.masterName}</span>
                    )}
                  </td>
                )}
                <td className={styles.listCell}>
                  <span className={styles.repBadge}>{card.representation.name}</span>
                </td>
                <td className={styles.listCell}>
                  <span className={styles.listStage}>
                    <span className={styles.columnDot} style={{ background: column.color }} />
                    {column.name}
                  </span>
                </td>
                <td className={styles.listCell}>{card.lead.phone}</td>
                <td className={styles.listCell}>R$ {formatBRL(card.lead.valueCents)}</td>
                <td className={styles.listCell}>{daysSince(card.lead.stageChangedAt)}d</td>
                <td className={styles.listCell}>
                  <span
                    className={`${styles.outcomeTag} ${
                      outcome === 'ganho'
                        ? styles.outcomeWon
                        : outcome === 'perdido'
                          ? styles.outcomeLost
                          : ''
                    }`}
                  >
                    {OUTCOME_LABEL[outcome]}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ── Card aberto (dentro da Representação dele) ──────────────────────────────

function NetworkLeadModal({
  card,
  funnels,
  onClose,
}: {
  card: NetworkCard
  funnels: Funnel[]
  onClose: () => void
}) {
  const { data: membership, isError } = useMembershipInQuery(card.representation.id)
  const { toast } = useToast()
  useEffect(() => {
    if (isError) {
      toast({ type: 'error', title: `Sem acesso a ${card.representation.name}` })
      onClose()
    }
  }, [isError, toast, onClose, card.representation.name])
  if (!membership) return null
  return (
    <ActiveOrganizationOverride membership={membership}>
      <LeadModal
        card={toCardData(card.lead, card.funnel.stages)}
        funnel={card.funnel}
        funnels={funnels}
        onClose={onClose}
      />
    </ActiveOrganizationOverride>
  )
}

// ── Página ──────────────────────────────────────────────────────────────────

export function AdmRedePage() {
  const { organizationId, membership } = useActiveOrganization()
  const isDiretoria = membership?.organizationType === 'INCORPORADORA'
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { toast } = useToast()
  const canWork = canWorkNetworkBackoffice(membership)

  const { data: representations = [], isLoading: isLoadingReps } = useNetworkRepresentationsQuery(
    canWork ? organizationId : null,
  )
  const { funil } = useParams<{ funil?: string }>()
  const networkFunnel = (funil && NETWORK_FUNNELS[funil]) || NETWORK_ADM
  const [outcome, setOutcome] = useState<OutcomeFilter>('aberto')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban')
  const search = useDebouncedValue(searchQuery.trim())
  const board = useNetworkBoard(representations, networkFunnel.kind, { outcome, search })
  usePrefetchOtherNetworkBoards(
    representations,
    networkFunnel.kind,
    representations.length > 0 && !board.isLoading,
  )
  const [filter, setFilter] = useState<string>(ALL)
  const [masterFilter, setMasterFilter] = useState<string>(ALL)

  // Diretoria: filtro por Master, e o de Representação só com as daquele Master.
  const masters = useMemo(() => {
    const byId = new Map<string, string>()
    for (const rep of representations) {
      if (rep.masterId) byId.set(rep.masterId, rep.masterName ?? 'Master')
    }
    return [...byId]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [representations])
  const repOptions =
    masterFilter === ALL
      ? representations
      : representations.filter((r) => r.masterId === masterFilter)
  const [open, setOpen] = useState<OpenCard | null>(null)
  const moveCard = useMoveNetworkCard()

  // Notificação: abre o card que chegou (state do sininho ou ?rep=&lead= do push).
  useEffect(() => {
    const state = location.state as { openLeadId?: string; representationId?: string } | null
    const leadId = state?.openLeadId ?? searchParams.get('lead')
    const representationId = state?.representationId ?? searchParams.get('rep')
    if (leadId && representationId) {
      setOpen({ leadId, representationId })
      navigate(location.pathname, { replace: true, state: null })
    }
  }, [location.state, location.pathname, searchParams, navigate])

  // Sem a permissão (não é o Administrativo de um Master): volta pro início.
  useEffect(() => {
    if (membership && !canWork) navigate('/app/home', { replace: true })
  }, [membership, canWork, navigate])

  const visibleData = useMemo(
    () =>
      board.data.filter(
        (d) =>
          (filter === ALL || d.representation.id === filter) &&
          (masterFilter === ALL || d.representation.masterId === masterFilter),
      ),
    [board.data, filter, masterFilter],
  )
  const columns = useMemo(() => buildNetworkColumns(visibleData), [visibleData])
  const totalCards = columns.reduce((sum, column) => sum + column.cards.length, 0)

  const openCard = open
    ? (board.data
        .flatMap((d) =>
          d.funnel
            ? d.leads.map((lead) => ({
                lead,
                representation: d.representation,
                funnel: d.funnel as Funnel,
              }))
            : [],
        )
        .find((c) => c.lead.id === open.leadId && c.representation.id === open.representationId) ??
      null)
    : null
  const openFunnels = openCard
    ? board.data.flatMap((d) =>
        d.funnel && d.representation.id === openCard.representation.id ? [d.funnel] : [],
      )
    : []

  function move(card: NetworkCard, stageId: string, stageName: string) {
    if (stageId === card.lead.stageId) return
    moveCard.mutate(
      { organizationId: card.representation.id, leadId: card.lead.id, stageId },
      {
        onError: (error) =>
          toast({
            type: 'error',
            title: 'Não foi possível mover o card',
            description: error instanceof Error ? error.message : undefined,
          }),
        onSuccess: () => toast({ type: 'success', title: `${card.lead.name} → ${stageName}` }),
      },
    )
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    const card = active.data.current as NetworkCard | undefined
    if (!card || !over) return
    const stage = stageForColumn(card.funnel, String(over.id))
    if (!stage) {
      toast({
        type: 'error',
        title: `${card.representation.name} não tem essa etapa nesse funil`,
      })
      return
    }
    move(card, stage.id, stage.name)
  }

  // Arrastar só depois de mover 6px — um clique simples abre o card.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  const isLoading = isLoadingReps || board.isLoading

  return (
    <AppLayout>
      {openCard && (
        <NetworkLeadModal card={openCard} funnels={openFunnels} onClose={() => setOpen(null)} />
      )}
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>{networkFunnel.title}</h1>
            <p className={styles.subtitle}>
              {isLoading
                ? 'Carregando…'
                : `${totalCards} ${totalCards === 1 ? 'card' : 'cards'} em ${representations.length} ${
                    representations.length === 1 ? 'Representação' : 'Representações'
                  }`}
            </p>
          </div>
          <div className={styles.filters}>
            {isDiretoria && (
              <label className={styles.filter}>
                <span className={styles.filterLabel}>Master</span>
                <select
                  className={styles.filterSelect}
                  value={masterFilter}
                  onChange={(event) => {
                    setMasterFilter(event.target.value)
                    setFilter(ALL)
                  }}
                >
                  <option value={ALL}>Todos</option>
                  {masters.map((master) => (
                    <option key={master.id} value={master.id}>
                      {master.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className={styles.filter}>
              <span className={styles.filterLabel}>Representação</span>
              <select
                className={styles.filterSelect}
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              >
                <option value={ALL}>Todas</option>
                {repOptions.map((rep) => (
                  <option key={rep.id} value={rep.id}>
                    {rep.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </header>

        <div className={styles.toolbar}>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Buscar por nome ou telefone..."
            aria-label="Buscar cliente por nome ou telefone"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
          <div className={styles.viewToggle}>
            <button
              type="button"
              className={`${styles.viewBtn} ${viewMode === 'kanban' ? styles.viewBtnActive : ''}`}
              aria-pressed={viewMode === 'kanban'}
              onClick={() => setViewMode('kanban')}
            >
              Kanban
            </button>
            <button
              type="button"
              className={`${styles.viewBtn} ${viewMode === 'list' ? styles.viewBtnActive : ''}`}
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
            >
              Lista
            </button>
          </div>
          <Dropdown
            trigger={<span className={styles.outcomeBtn}>{OUTCOME_LABEL[outcome]} ▾</span>}
            items={(['aberto', 'ganho', 'perdido', 'todos'] as const).map((option) => ({
              key: option,
              label: OUTCOME_LABEL[option],
              onSelect: () => setOutcome(option),
            }))}
          />
        </div>

        {board.failedNames.length > 0 && (
          <p className={styles.warning} role="alert">
            Não deu pra carregar: {board.failedNames.join(', ')}. Os cards delas não aparecem agora.
          </p>
        )}

        {isLoading ? (
          <BoardSkeleton />
        ) : representations.length === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>
              Nenhuma Representação ligada {isDiretoria ? 'à Diretoria' : 'ao Master'}
            </p>
            <p className={styles.emptyText}>
              {isDiretoria
                ? 'Quando um Master com Representações for ligado a esta Diretoria, os cards dos funis delas aparecem aqui.'
                : 'Quando uma Representação for ligada a este Master, os cards dos funis dela aparecem aqui.'}
            </p>
          </div>
        ) : viewMode === 'list' ? (
          <NetworkListView
            columns={columns}
            showMaster={isDiretoria}
            onOpen={(card) =>
              setOpen({ representationId: card.representation.id, leadId: card.lead.id })
            }
          />
        ) : (
          <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <div className={kanban.board}>
              {columns.map((column) => (
                <NetworkColumnView
                  key={column.key}
                  column={column}
                  showMaster={isDiretoria}
                  onOpen={(card) =>
                    setOpen({ representationId: card.representation.id, leadId: card.lead.id })
                  }
                />
              ))}
            </div>
          </DndContext>
        )}
      </div>
    </AppLayout>
  )
}
