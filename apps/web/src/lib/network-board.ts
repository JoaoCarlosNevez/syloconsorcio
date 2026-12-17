// Kanban ADM da rede — junta o funil ADM de cada Representação ligada ao
// Master num board só, pro Administrativo do Master.
//
// Colunas = etapas com o mesmo nome (sem diferenciar maiúsculas/minúsculas
// nem espaços nas pontas). Toda Representação nasce com as mesmas etapas
// (Conferência de documentos → Enviado → Checado → Pendência → Efetivado);
// se um Dono renomear uma, ela vira uma coluna a mais, na posição em que
// aparece no funil dele. Cada card guarda a Representação e a etapa reais —
// mover um card é mudar o stageId dele dentro da Representação dele.

import type { Funnel, FunnelStage } from './funnels-api'
import type { Lead } from './leads-api'

export interface NetworkRepresentation {
  id: string
  name: string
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

/** A próxima etapa do card no funil dele (null se já está na última). */
export function nextStage(funnel: Funnel, stageId: string): FunnelStage | null {
  const stages = [...funnel.stages].sort((a, b) => a.position - b.position)
  const index = stages.findIndex((stage) => stage.id === stageId)
  return index >= 0 && index < stages.length - 1 ? (stages[index + 1] ?? null) : null
}
