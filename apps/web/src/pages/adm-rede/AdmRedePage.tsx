// AdmRedePage — funis da rede (/app/rede/comercial|adm|pos-venda), do
// Administrativo do Master (network.backoffice): os cards do funil de todas as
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

// ── Card ────────────────────────────────────────────────────────────────────

function NetworkCardView({ card, onOpen }: { card: NetworkCard; onOpen: () => void }) {
  const id = `${card.representation.id}:${card.lead.id}`
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id,
    data: card,
  })
  const days = daysSince(card.lead.stageChangedAt)
  return (
    <div
      ref={setNodeRef}
      className={`${styles.card} ${isDragging ? styles.cardDragging : ''}`}
      style={{ transform: CSS.Translate.toString(transform) }}
      {...attributes}
      {...listeners}
      onClick={() => {
        if (!isDragging) onOpen()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onOpen()
      }}
    >
      <span className={styles.repBadge}>{card.representation.name}</span>
      <span className={styles.cardName}>{card.lead.name}</span>
      <span className={styles.cardMeta}>
        {formatBRL(card.lead.valueCents)} · {days}d na etapa
      </span>
    </div>
  )
}

// ── Coluna ──────────────────────────────────────────────────────────────────

function NetworkColumnView({
  column,
  onOpen,
}: {
  column: NetworkColumn
  onOpen: (card: NetworkCard) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.key })
  const total = column.cards.reduce((sum, card) => sum + card.lead.valueCents, 0)
  return (
    <section
      ref={setNodeRef}
      className={`${styles.column} ${isOver ? styles.columnOver : ''}`}
      aria-label={column.name}
    >
      <header className={styles.columnHeader} style={{ borderColor: column.color }}>
        <span className={styles.columnName}>
          <span className={styles.columnDot} style={{ background: column.color }} />
          {column.name}
        </span>
        <span className={styles.columnCount}>{column.cards.length}</span>
        <span className={styles.columnSum}>{formatBRL(total)}</span>
      </header>
      <div className={styles.cardList}>
        {column.cards.map((card) => (
          <NetworkCardView
            key={`${card.representation.id}:${card.lead.id}`}
            card={card}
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
  onOpen,
}: {
  columns: NetworkColumn[]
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
              <td className={styles.listEmpty} colSpan={7}>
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
  const [filter, setFilter] = useState<string>(ALL)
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
    () => (filter === ALL ? board.data : board.data.filter((d) => d.representation.id === filter)),
    [board.data, filter],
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
          <label className={styles.filter}>
            <span className={styles.filterLabel}>Representação</span>
            <select
              className={styles.filterSelect}
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              <option value={ALL}>Todas</option>
              {representations.map((rep) => (
                <option key={rep.id} value={rep.id}>
                  {rep.name}
                </option>
              ))}
            </select>
          </label>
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
            onOpen={(card) =>
              setOpen({ representationId: card.representation.id, leadId: card.lead.id })
            }
          />
        ) : (
          <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <div className={styles.board}>
              {columns.map((column) => (
                <NetworkColumnView
                  key={column.key}
                  column={column}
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
