import { describe, expect, it } from 'vitest'
import {
  canAssignLeads,
  daysSince,
  mobileProfile,
  mobileTabs,
  showsSalesGoal,
} from './mobile-profile'

const base = { organizationType: 'REPRESENTACAO' as const, permissions: [] as string[] }

describe('mobileProfile', () => {
  it('follows the organization type and permissions', () => {
    expect(
      mobileProfile({ organizationType: 'MASTER', role: 'MANAGER', permissions: ['reports.read'] }),
    ).toBe('master')
    expect(mobileProfile({ ...base, role: 'ADMIN', permissions: ['reports.read'] })).toBe('gestao')
    expect(mobileProfile({ ...base, role: 'MANAGER', permissions: ['reports.read'] })).toBe(
      'gestao',
    )
    expect(mobileProfile({ ...base, role: 'BACKOFFICE', permissions: ['lead.assign'] })).toBe('adm')
    expect(mobileProfile({ ...base, role: 'SELLER' })).toBe('vendedor')
    expect(mobileProfile(null)).toBe('vendedor')
  })

  it('gives the Diretoria and the Master the network, tasks, commissions, chat and profile', () => {
    expect(mobileTabs('master').map((tab) => tab.label)).toEqual([
      'Rede',
      'Tarefas',
      'Comissões',
      'Chat',
      'Perfil',
    ])
    expect(mobileTabs('adm').map((tab) => tab.label)).toEqual([
      'Hoje',
      'Funis',
      'Tarefas',
      'Chat',
      'Perfil',
    ])
  })

  it('gives Comissões to everyone but the ADM', () => {
    expect(mobileTabs('vendedor').map((tab) => tab.label)).toEqual([
      'Hoje',
      'Leads',
      'Tarefas',
      'Comissões',
      'Chat',
      'Perfil',
    ])
    expect(mobileTabs('gestao').some((tab) => tab.to === '/m/comissoes')).toBe(true)
    expect(mobileTabs('adm').some((tab) => tab.key === 'comissoes')).toBe(false)
    expect(mobileTabs('master').some((tab) => tab.key === 'comissoes')).toBe(true)
  })

  it('keeps Avisos out of the tab bar (it is the bell on the home screen)', () => {
    for (const profile of ['master', 'gestao', 'adm', 'vendedor'] as const) {
      expect(mobileTabs(profile).some((tab) => tab.to === '/m/avisos')).toBe(false)
    }
  })

  it('ends every profile with the Perfil tab', () => {
    for (const profile of ['master', 'gestao', 'adm', 'vendedor'] as const) {
      expect(mobileTabs(profile).at(-1)).toEqual({
        key: 'perfil',
        to: '/m/perfil',
        label: 'Perfil',
      })
    }
  })
})

describe('showsSalesGoal', () => {
  it('shows the sales goal only to who sells', () => {
    expect(showsSalesGoal('vendedor')).toBe(true)
    expect(showsSalesGoal('gestao')).toBe(true)
    expect(showsSalesGoal('adm')).toBe(false)
    expect(showsSalesGoal('master')).toBe(false)
  })
})

describe('canAssignLeads', () => {
  it('needs lead.assign', () => {
    expect(canAssignLeads({ permissions: ['lead.assign'] })).toBe(true)
    expect(canAssignLeads({ permissions: ['lead.read'] })).toBe(false)
    expect(canAssignLeads(null)).toBe(false)
  })
})

describe('daysSince', () => {
  it('counts whole days and never goes negative', () => {
    const now = new Date('2026-10-29T12:00:00Z')
    expect(daysSince('2026-10-26T13:00:00Z', now)).toBe(2)
    expect(daysSince('2026-10-30T12:00:00Z', now)).toBe(0)
  })
})
