import { describe, expect, it } from 'vitest'
import { emptyQuota } from './adhesion-checklist'
import type { AdhesionForm } from './adhesion-checklist'
import { clearAdhesionDraft, readAdhesionDraft, writeAdhesionDraft } from './adhesion-draft'

function memoryStorage() {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  }
}

const FORM = { name: 'Diego', quotas: [{ ...emptyQuota(), termMonths: '200' }] } as AdhesionForm

describe('rascunho da ficha de adesão', () => {
  it('keeps what was typed per organization and lead until it is cleared', () => {
    const storage = memoryStorage()
    writeAdhesionDraft('org-1', 'lead-1', FORM, storage)

    expect(readAdhesionDraft('org-1', 'lead-1', storage)?.quotas[0]?.termMonths).toBe('200')
    expect(readAdhesionDraft('org-1', 'lead-2', storage)).toBeNull()
    expect(readAdhesionDraft('org-2', 'lead-1', storage)).toBeNull()

    clearAdhesionDraft('org-1', 'lead-1', storage)
    expect(readAdhesionDraft('org-1', 'lead-1', storage)).toBeNull()
  })

  it('drops a corrupted draft', () => {
    const storage = memoryStorage()
    storage.setItem('sylo:adhesion-draft:org-1:lead-1', '{quebrado')

    expect(readAdhesionDraft('org-1', 'lead-1', storage)).toBeNull()
    expect(storage.getItem('sylo:adhesion-draft:org-1:lead-1')).toBeNull()
  })
})
