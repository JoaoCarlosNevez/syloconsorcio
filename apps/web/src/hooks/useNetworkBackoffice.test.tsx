// Tests: useMoveNetworkCard — o card muda de etapa no cache na hora (antes do
// servidor responder) e volta se o servidor recusar.

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { LeadListPage } from '../lib/leads-api'

// Resposta do servidor controlada por teste (sem vi.fn: o spy do vitest
// marca a rejeição como falha do teste mesmo quando o código a trata).
let serverAnswer: () => Promise<unknown> = async () => ({})
vi.mock('../lib/leads-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/leads-api')>()),
  updateLead: () => serverAnswer(),
}))

const { useMoveNetworkCard } = await import('./useNetworkBackoffice')

const KEY = ['leads', 'rep-1', { funnelId: 'f-1', outcome: 'aberto', pageSize: 100 }]

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData<LeadListPage>(KEY, {
    items: [{ id: 'lead-1', stageId: 'stage-a' } as LeadListPage['items'][number]],
    total: 1,
    page: 1,
    pageSize: 100,
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useMoveNetworkCard(), { wrapper })
  const stageOf = () => client.getQueryData<LeadListPage>(KEY)?.items[0]?.stageId
  return { result, stageOf }
}

describe('useMoveNetworkCard', () => {
  it('moves the card in the cache before the server answers', async () => {
    let resolve: (value: unknown) => void = () => {}
    serverAnswer = () => new Promise((r) => (resolve = r))
    const { result, stageOf } = setup()

    act(() => {
      result.current.mutate({ organizationId: 'rep-1', leadId: 'lead-1', stageId: 'stage-b' })
    })
    await waitFor(() => expect(stageOf()).toBe('stage-b'))
    expect(result.current.isPending).toBe(true)
    resolve({})
  })

  it('puts the card back when the server refuses the move', async () => {
    serverAnswer = () => Promise.reject(new Error('nope'))
    const { result, stageOf } = setup()

    await act(async () => {
      await result.current
        .mutateAsync({ organizationId: 'rep-1', leadId: 'lead-1', stageId: 'stage-b' })
        .catch(() => undefined)
    })
    expect(stageOf()).toBe('stage-a')
  })
})
