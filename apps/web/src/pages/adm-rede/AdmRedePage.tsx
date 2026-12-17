// AdmRedePage — kanban ADM da rede (/app/adm-rede), do Administrativo do
// Master (network.backoffice): os cards do funil ADM de todas as
// Representações ligadas ao Master, num board só (lib/network-board.ts).
//
// Ele só segue o fluxo: abre o card, confere (ficha, documentos, checklist)
// e move pra frente — arrastando pra outra coluna ou no "Avançar". Tudo
// acontece dentro da Representação do card: o LeadModal abre com a
// organização dela (ActiveOrganizationOverride) e o papel que a API dá a ele
// lá (Administrativo).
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
import { useToast } from '@sylocrm/ui'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AppLayout } from '../../components/layout/AppLayout'
import {
  useMembershipInQuery,
  useMoveNetworkCard,
  useNetworkBoard,
  useNetworkRepresentationsQuery,
} from '../../hooks/useNetworkBackoffice'
import { ActiveOrganizationOverride, useActiveOrganization } from '../../hooks/useOrganization'
import type { Funnel } from '../../lib/funnels-api'
import { daysSince, formatBRL, toCardData } from '../../lib/lead-adapters'
import { canWorkNetworkBackoffice } from '../../lib/network-backoffice-api'
import {
  type NetworkCard,
  type NetworkColumn,
  buildNetworkColumns,
  nextStage,
  stageForColumn,
} from '../../lib/network-board'
import { LeadModal } from '../kanban/LeadModal'
import styles from './AdmRedePage.module.css'

const ALL = 'todas'

interface OpenCard {
  representationId: string
  leadId: string
}

// ── Card ────────────────────────────────────────────────────────────────────

function NetworkCardView({
  card,
  onOpen,
  onAdvance,
  isMoving,
}: {
  card: NetworkCard
  onOpen: () => void
  onAdvance: (() => void) | null
  isMoving: boolean
}) {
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
      {onAdvance && (
        <button
          type="button"
          className={styles.advanceBtn}
          disabled={isMoving}
          // Não deixa o clique virar "abrir card" nem início de arraste.
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            onAdvance()
          }}
        >
          Avançar →
        </button>
      )}
    </div>
  )
}

// ── Coluna ──────────────────────────────────────────────────────────────────

function NetworkColumnView({
  column,
  onOpen,
  onAdvance,
  movingId,
}: {
  column: NetworkColumn
  onOpen: (card: NetworkCard) => void
  onAdvance: (card: NetworkCard) => void
  movingId: string | null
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
            onAdvance={nextStage(card.funnel, card.lead.stageId) ? () => onAdvance(card) : null}
            isMoving={movingId === card.lead.id}
          />
        ))}
        {column.cards.length === 0 && <p className={styles.emptyColumn}>Nenhum card</p>}
      </div>
    </section>
  )
}

function BoardSkeleton() {
  return (
    <div className={styles.board} aria-busy="true" aria-label="Carregando o ADM da rede">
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
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { toast } = useToast()
  const canWork = canWorkNetworkBackoffice(membership)

  const { data: representations = [], isLoading: isLoadingReps } = useNetworkRepresentationsQuery(
    canWork ? organizationId : null,
  )
  const board = useNetworkBoard(representations)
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
        title: `${card.representation.name} não tem essa etapa no ADM`,
      })
      return
    }
    move(card, stage.id, stage.name)
  }

  function advance(card: NetworkCard) {
    const stage = nextStage(card.funnel, card.lead.stageId)
    if (stage) move(card, stage.id, stage.name)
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
            <h1 className={styles.title}>ADM da rede</h1>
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

        {board.failedNames.length > 0 && (
          <p className={styles.warning} role="alert">
            Não deu pra carregar: {board.failedNames.join(', ')}. Os cards delas não aparecem agora.
          </p>
        )}

        {isLoading ? (
          <BoardSkeleton />
        ) : representations.length === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>Nenhuma Representação ligada ao Master</p>
            <p className={styles.emptyText}>
              Quando uma Representação for ligada a este Master, os cards do ADM dela aparecem aqui.
            </p>
          </div>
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
                  onAdvance={advance}
                  movingId={moveCard.isPending ? (moveCard.variables?.leadId ?? null) : null}
                />
              ))}
            </div>
          </DndContext>
        )}
      </div>
    </AppLayout>
  )
}
