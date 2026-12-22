// Kanban ADM da rede — junta o funil ADM de cada Representação ligada ao
// Master num board só, pro Administrativo do Master.
//
// Colunas = etapas com o mesmo nome (sem diferenciar maiúsculas/minúsculas
// nem espaços nas pontas). Toda Representação nasce com as mesmas etapas
// (Conferência de documentos → Enviado → Checado → Pendência → Efetivado);
// se um Dono renomear uma, ela vira uma coluna a mais, na posição em que
// aparece no funil dele. Cada card guarda a Representação e a etapa reais —
// mover um card é mudar o stageId dele dentro da Representação dele.

import type { BackofficeSummary } from './dashboard-api'
import type { Funnel, FunnelStage } from './funnels-api'
import type { Lead } from './leads-api'

export interface NetworkRepresentation {
  id: string
  name: string
  /** Master da Representação (a API manda; usado na Diretoria). */
  masterId?: string | null
  masterName?: string | null
}

export interface RepresentationBoardData {
  representation: NetworkRepresentation
  /** Funil ADM da Representação; null se ela desligou o ADM. */
  funnel: Funnel | null
  leads: Lead[]
}

export interface NetworkCard {
  lead: Lead
  representation: NetworkRepresentation
  funnel: Funnel
}

export interface NetworkColumn {
  /** Nome normalizado — identifica a coluna. */
  key: string
  name: string
  color: string
  cards: NetworkCard[]
}

export function stageKey(name: string): string {
  return name.trim().toLocaleLowerCase('pt-BR')
}

export function buildNetworkColumns(data: readonly RepresentationBoardData[]): NetworkColumn[] {
  const columns: NetworkColumn[] = []
  const byKey = new Map<string, NetworkColumn>()

  for (const { funnel } of data) {
    if (!funnel) continue
    let previousIndex = -1
    for (const stage of [...funnel.stages].sort((a, b) => a.position - b.position)) {
      const key = stageKey(stage.name)
      const existing = byKey.get(key)
      if (existing) {
        previousIndex = columns.indexOf(existing)
        continue
      }
      // Etapa que só esta Representação tem: logo depois da etapa anterior dela.
      const column: NetworkColumn = { key, name: stage.name.trim(), color: stage.color, cards: [] }
      columns.splice(previousIndex + 1, 0, column)
      byKey.set(key, column)
      previousIndex += 1
    }
  }

  for (const { representation, funnel, leads } of data) {
    if (!funnel) continue
    const stageById = new Map(funnel.stages.map((stage) => [stage.id, stage] as const))
    for (const lead of leads) {
      const stage = stageById.get(lead.stageId)
      if (!stage) continue
      byKey.get(stageKey(stage.name))?.cards.push({ lead, representation, funnel })
    }
  }

  return columns
}

/** A etapa desta coluna no funil da Representação do card (null se ela não tem). */
export function stageForColumn(funnel: Funnel, columnKey: string): FunnelStage | null {
  return funnel.stages.find((stage) => stageKey(stage.name) === columnKey) ?? null
}

/** Card há mais que isto na mesma etapa = parado (o mesmo ADM_STALE_DAYS da API). */
const STALE_DAYS = 2
const OLDEST_LIMIT = 6
const DAY_MS = 24 * 60 * 60 * 1000

export interface NetworkBackofficeSummary {
  summary: BackofficeSummary
  /** Representação de cada card da lista "há mais tempo" — pra abrir no board da rede. */
  representationByLead: Map<string, string>
}

/** Resumo do funil ADM da rede inteira, no formato do início do Administrativo
 * da Representação: colunas = etapas com o mesmo nome; na lista dos mais
 * antigos, no lugar do vendedor, a Representação do card. */
export function buildNetworkBackofficeSummary(
  columns: readonly NetworkColumn[],
  now: Date,
): NetworkBackofficeSummary {
  const days = (card: NetworkCard) =>
    Math.max(0, (now.getTime() - new Date(card.lead.stageChangedAt).getTime()) / DAY_MS)
  const average = (values: number[]) =>
    values.length === 0
      ? null
      : Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) / 10
  const all = columns.flatMap((column) => column.cards.map((card) => ({ card, column })))
  const oldest = [...all]
    .sort(
      (a, b) =>
        new Date(a.card.lead.stageChangedAt).getTime() -
        new Date(b.card.lead.stageChangedAt).getTime(),
    )
    .slice(0, OLDEST_LIMIT)
  return {
    summary: {
      id: 'rede',
      name: 'ADM da rede',
      stages: columns.map((column) => ({
        id: column.key,
        name: column.name,
        color: column.color,
        count: column.cards.length,
        avgDaysInStage: average(column.cards.map(days)),
        staleCount: column.cards.filter((card) => days(card) > STALE_DAYS).length,
      })),
      staleCount: all.filter(({ card }) => days(card) > STALE_DAYS).length,
      oldest: oldest.map(({ card, column }) => ({
        leadId: card.lead.id,
        name: card.lead.name,
        stageName: column.name,
        daysInStage: Math.floor(days(card)),
        sellerName: card.representation.name,
      })),
    },
    representationByLead: new Map(
      oldest.map(({ card }) => [card.lead.id, card.representation.id] as const),
    ),
  }
}
