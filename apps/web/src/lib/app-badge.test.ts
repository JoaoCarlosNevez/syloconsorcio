import { describe, expect, it, vi } from 'vitest'
import { syncAppBadge } from './app-badge'

describe('syncAppBadge', () => {
  it('shows the count on the app icon', async () => {
    const nav = { setAppBadge: vi.fn(async () => {}), clearAppBadge: vi.fn(async () => {}) }
    await syncAppBadge(3, nav)
    expect(nav.setAppBadge).toHaveBeenCalledWith(3)
    expect(nav.clearAppBadge).not.toHaveBeenCalled()
  })

  it('clears the badge when nothing is unread', async () => {
    const nav = { setAppBadge: vi.fn(async () => {}), clearAppBadge: vi.fn(async () => {}) }
    await syncAppBadge(0, nav)
    expect(nav.clearAppBadge).toHaveBeenCalled()
  })

  it('does nothing where the browser has no badging', async () => {
    await expect(syncAppBadge(2, {})).resolves.toBeUndefined()
  })

  it('tolerates the browser refusing the badge', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const nav = { setAppBadge: vi.fn(async () => Promise.reject(new Error('denied'))) }
    await expect(syncAppBadge(1, nav)).resolves.toBeUndefined()
    warn.mockRestore()
  })
})
