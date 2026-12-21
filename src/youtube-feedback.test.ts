// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type MessageListener = (
  message: Record<string, unknown>,
  sender: unknown,
  sendResponse: (response: unknown) => void,
) => boolean

const source = readFileSync(resolve(process.cwd(), 'public/youtube-observer.js'), 'utf8')
let listeners: MessageListener[] = []

const sendMessage = (message: Record<string, unknown>) => new Promise((resolve) => {
  const listener = listeners.find((candidate) => candidate(message, {}, resolve))
  if (!listener) resolve(undefined)
})

describe('YouTube recommendation feedback', () => {
  beforeEach(() => {
    listeners = []
    window.history.replaceState({}, '', '/')
    const rect = {} as DOMRect
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue({
      0: rect,
      length: 1,
      item: (index: number) => index === 0 ? rect : null,
      *[Symbol.iterator]() { yield rect },
    } as DOMRectList)
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-extension',
        onMessage: { addListener: (listener: MessageListener) => listeners.push(listener) },
      },
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: { enabled: false } })),
          set: vi.fn(),
        },
      },
    })
    delete (globalThis as typeof globalThis & { __channelMatchCollector?: unknown }).__channelMatchCollector
  })

  afterEach(() => {
    const collector = (globalThis as typeof globalThis & { __channelMatchCollector?: { dispose?: () => void } }).__channelMatchCollector
    collector?.dispose?.()
    delete (globalThis as typeof globalThis & { __channelMatchCollector?: unknown }).__channelMatchCollector
    document.body.replaceChildren()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it.each([
    ['not-interested', 'Not interested'],
    ['dont-recommend-channel', "Don't recommend channel"],
  ])('selects the %s action from the matching recommendation menu', async (action, label) => {
    document.body.innerHTML = `
      <ytd-rich-grid-media>
        <a id="video-title" href="/watch?v=source-video">Source video</a>
        <a href="/@source-channel">Source Channel</a>
        <button id="more-actions" aria-label="More actions">More</button>
      </ytd-rich-grid-media>
      <div id="feedback-menu" role="menu" style="display: none">
        <yt-list-item-view-model role="menuitem">Not interested</yt-list-item-view-model>
        <yt-list-item-view-model role="menuitem">Don't recommend channel</yt-list-item-view-model>
      </div>
    `
    const menu = document.querySelector<HTMLElement>('#feedback-menu')!
    document.querySelector<HTMLButtonElement>('#more-actions')!.addEventListener('click', () => { menu.style.display = 'block' })
    const menuItem = [...menu.querySelectorAll<HTMLElement>('yt-list-item-view-model')].find((item) => item.textContent === label)!
    menuItem.addEventListener('click', () => { menuItem.style.display = 'none' })
    Function(source)()

    const response = await sendMessage({
      type: 'channelMatch.performDiscoverFeedback',
      sourceVideoId: 'source-video',
      action,
    })

    expect(response).toEqual({ success: true, sourceFound: true })
  })

  it('reports when the original recommendation is no longer on the page', async () => {
    Function(source)()

    const response = await sendMessage({
      type: 'channelMatch.performDiscoverFeedback',
      sourceVideoId: 'missing-video',
      action: 'not-interested',
    })

    expect(response).toMatchObject({ success: false, sourceFound: false })
  })

  it('refuses the same video menu outside YouTube Home', async () => {
    window.history.replaceState({}, '', '/watch?v=source-video')
    document.body.innerHTML = `
      <ytd-rich-grid-media>
        <a id="video-title" href="/watch?v=source-video">Source video</a>
        <button id="more-actions" aria-label="More actions">More</button>
      </ytd-rich-grid-media>
    `
    const menuClick = vi.fn()
    document.querySelector<HTMLButtonElement>('#more-actions')!.addEventListener('click', menuClick)
    Function(source)()

    const response = await sendMessage({
      type: 'channelMatch.performDiscoverFeedback',
      sourceVideoId: 'source-video',
      action: 'not-interested',
    })

    expect(response).toMatchObject({ success: false, sourceFound: false })
    expect(menuClick).not.toHaveBeenCalled()
  })
})
