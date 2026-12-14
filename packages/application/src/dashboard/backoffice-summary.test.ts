// Tests: resumo do funil ADM no início do Administrativo.

import { Role } from '@sylocrm/domain'
import { describe, expect, it, vi } from 'vitest'
import type { FunnelRecord } from '../ports/funnel.repository'
import type { OpenLeadSnapshot } from '../ports/management-dashboard.repository'
import { GetBackofficeDashboardUseCase } from './backoffice-summary'

const NOW = new Date('2026-12-09T12:00:00Z')
const DAY = 24 * 60 * 60 * 1000

const ADM: FunnelRecord = {
  id: 'adm',
  organizationId: 'org',
  name: 'Backoffice',
  isDefault: false,
  duplicateToFunnelId: null,
  kind: 'BACKOFFICE',
  isActive: true,
  stages: [
    { id: 's1', funnelId: 'adm', name: 'Conferência', color: '#f00', position: 0 },
    { id: 's2', funnelId: 'adm', name: 'Enviado', color: '#0f0', position: 1 },
  ],
  createdAt: NOW,
  updatedAt: NOW,
}
const COMMERCIAL: FunnelRecord = { ...ADM, id: 'com', name: 'Comercial', kind: 'COMMERCIAL' }

function lead(id: string, funnelId: string, stageId: string, daysAgo: number): OpenLeadSnapshot {
  return {
    id,
    name: `Cliente ${id}`,
    funnelId,
    stageId,
    assignedUserId: 'ana',
    valueCents: 100,
    stageChangedAt: new Date(NOW.getTime() - daysAgo * DAY),
    createdAt: new Date(NOW.getTime() - daysAgo * DAY),
    firstContactAt: null,
    clientId: null,
  }
}

function setup(funnels: FunnelRecord[]) {
  return new GetBackofficeDashboardUseCase(
    {
      listOpenLeads: vi
        .fn()
        .mockResolvedValue([
          lead('a', 'adm', 's1', 5),
          lead('b', 'adm', 's1', 1),
          lead('c', 'adm', 's2', 3),
          lead('x', 'com', 's1', 30),
        ]),
    },
    { listByOrganization: vi.fn().mockResolvedValue(funnels) },
    {
      findActiveByOrganizationId: vi
        .fn()
        .mockResolvedValue([{ userId: 'ana', name: 'Ana', email: 'ana@x.com' }]),
    },
  )
}

describe('GetBackofficeDashboardUseCase', () => {
  it('counts only the ADM cards by stage, with the stale and the oldest ones', async () => {
    const { backoffice } = await setup([COMMERCIAL, ADM]).execute({
      organizationId: 'org',
      role: Role.BACKOFFICE,
      now: NOW,
    })

    expect(backoffice?.name).toBe('Backoffice')
    expect(backoffice?.stages.map((s) => [s.name, s.count, s.staleCount])).toEqual([
      ['Conferência', 2, 1],
      ['Enviado', 1, 1],
    ])
    expect(backoffice?.staleCount).toBe(2)
    expect(backoffice?.oldest.map((c) => c.leadId)).toEqual(['a', 'c', 'b'])
    expect(backoffice?.oldest[0]?.sellerName).toBe('Ana')
  })

  it('returns nothing when the ADM is off or for a seller', async () => {
    expect(
      (
        await setup([{ ...ADM, isActive: false }]).execute({
          organizationId: 'org',
          role: Role.ADMIN,
        })
      ).backoffice,
    ).toBeNull()
    expect(
      (await setup([ADM]).execute({ organizationId: 'org', role: Role.SELLER })).backoffice,
    ).toBeNull()
  })
})
