import { describe, expect, it } from 'vitest'
import type { Funnel } from './funnels-api'
import type { Lead } from './leads-api'
import { buildNetworkColumns, nextStage, stageForColumn } from './network-board'

function funnel(id: string, names: string[]): Funnel {
  return {
    id,
    organizationId: `org-${id}`,
    name: 'ADM',
    isDefault: false,
    duplicateToFunnelId: null,
    kind: 'BACKOFFICE',
    stages: names.map((name, position) => ({
      id: `${id}-s${position}`,
      funnelId: id,
      name,
      color: '#000000',
      position,
    })),
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  }
}

function lead(id: string, stageId: string): Lead {
  return { id, stageId, name: id } as Lead
}

const DEFAULT = ['Conferência de documentos', 'Enviado', 'Checado', 'Pendência', 'Efetivado']

describe('buildNetworkColumns', () => {
  it('merges stages with the same name and keeps each card with its representação', () => {
    const a = funnel('a', DEFAULT)
    const b = funnel('b', DEFAULT)
    const columns = buildNetworkColumns([
      { representation: { id: 'rep-a', name: 'A' }, funnel: a, leads: [lead('l1', 'a-s1')] },
      { representation: { id: 'rep-b', name: 'B' }, funnel: b, leads: [lead('l2', 'b-s1')] },
    ])

    expect(columns.map((c) => c.name)).toEqual(DEFAULT)
    expect(columns[1]?.cards.map((c) => [c.lead.id, c.representation.id])).toEqual([
      ['l1', 'rep-a'],
      ['l2', 'rep-b'],
    ])
  })

  it('ignores case and surrounding spaces when matching stage names', () => {
    const columns = buildNetworkColumns([
      { representation: { id: 'a', name: 'A' }, funnel: funnel('a', ['Enviado']), leads: [] },
      { representation: { id: 'b', name: 'B' }, funnel: funnel('b', [' enviado ']), leads: [] },
    ])
    expect(columns.map((c) => c.name)).toEqual(['Enviado'])
  })

  it('puts a renamed stage right after the previous stage of its funnel', () => {
    const columns = buildNetworkColumns([
      { representation: { id: 'a', name: 'A' }, funnel: funnel('a', DEFAULT), leads: [] },
      {
        representation: { id: 'b', name: 'B' },
        funnel: funnel('b', ['Conferência de documentos', 'Enviado', 'Conferido', 'Efetivado']),
        leads: [],
      },
    ])
    expect(columns.map((c) => c.name)).toEqual([
      'Conferência de documentos',
      'Enviado',
      'Conferido',
      'Checado',
      'Pendência',
      'Efetivado',
    ])
  })

  it('skips representações with the ADM turned off', () => {
    const columns = buildNetworkColumns([
      { representation: { id: 'a', name: 'A' }, funnel: null, leads: [] },
    ])
    expect(columns).toEqual([])
  })
})

describe('stage helpers', () => {
  it('finds the stage of a column and the next stage of a card', () => {
    const a = funnel('a', DEFAULT)
    expect(stageForColumn(a, 'checado')?.id).toBe('a-s2')
    expect(stageForColumn(a, 'outra')).toBeNull()
    expect(nextStage(a, 'a-s0')?.name).toBe('Enviado')
    expect(nextStage(a, 'a-s4')).toBeNull()
  })
})
