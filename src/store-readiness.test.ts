import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const readProjectFile = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

describe('store readiness', () => {
  it('uses a minimum Manifest V3 permission set and no static rule file', () => {
    const manifest = JSON.parse(readProjectFile('public/manifest.json'))
    expect(manifest.manifest_version).toBe(3)
    expect(manifest.permissions).toEqual(['declarativeNetRequestWithHostAccess', 'scripting', 'storage'])
    expect(manifest.declarative_net_request).toBeUndefined()
    expect(manifest.host_permissions).toEqual(['https://www.youtube.com/*'])
  })

  it('builds the embed rule from the runtime extension ID', () => {
    const worker = readProjectFile('public/service-worker.js')
    expect(worker).toContain('chrome.runtime.id')
    expect(worker).toContain('updateDynamicRules')
    expect(worker).not.toContain('alaklipbgkpfihidbcnoknhijjloacek')
  })

  it('packages the Discover recommendation feedback action path', () => {
    const worker = readProjectFile('public/service-worker.js')
    const observer = readProjectFile('public/youtube-observer.js')
    expect(() => Function(worker)).not.toThrow()
    expect(() => Function(observer)).not.toThrow()
    expect(worker).toContain('channelMatch.runDiscoverFeedback')
    expect(worker).toContain('channelMatch.performDiscoverFeedback')
    expect(worker).toContain("new URL(tab.url).pathname === '/'")
    expect(observer).toContain('channelMatch.performDiscoverFeedback')
    expect(observer).toContain("don't recommend channel")
    expect(observer).toContain('not interested')
  })

  it('keeps obsolete and malformed copy out of the interface', () => {
    const interfaceSource = [
      'src/App.tsx',
      'src/components/ChannelCard.tsx',
      'src/components/LoadingDeck.tsx',
      'src/components/OnboardingFlow.tsx',
      'src/components/SettingsModal.tsx',
      'src/components/SwipeDeck.tsx',
    ].map(readProjectFile).join('\n')
    for (const oldCopy of ['Your matches', 'Refresh local decks', 'Index all matches', 'Tracked locally', 'channel deck']) {
      expect(interfaceSource).not.toContain(oldCopy)
    }
    expect(interfaceSource).not.toMatch(/â|Ã|�/)
  })
})
