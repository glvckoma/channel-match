import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'

describe('YouTube collection consent', () => {
  afterEach(() => {
    const collector = (globalThis as typeof globalThis & { __channelMatchCollector?: { dispose?: () => void } }).__channelMatchCollector
    collector?.dispose?.()
    delete (globalThis as typeof globalThis & { __channelMatchCollector?: unknown }).__channelMatchCollector
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('does not save page information while collection is disabled', async () => {
    vi.useFakeTimers()
    const set = vi.fn()
    vi.stubGlobal('chrome', {
      runtime: { id: 'test-extension', onMessage: { addListener: vi.fn() } },
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: { enabled: false } })),
          set,
        },
      },
    })
    vi.stubGlobal('window', {
      location: { pathname: '/' },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
    vi.stubGlobal('document', { documentElement: {} })
    vi.stubGlobal('MutationObserver', class {
      observe() {}
      disconnect() {}
    })

    const source = readFileSync(new URL('../public/youtube-observer.js', import.meta.url), 'utf8')
    Function(source)()
    await vi.advanceTimersByTimeAsync(750)

    expect(set).not.toHaveBeenCalled()
  })
})
