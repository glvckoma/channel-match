import type { ChannelActionResult, ChannelFeedResult, DiscoverFeedbackResult, DiscoverPassAction } from '../types/youtube'

export const isExtensionEnvironment = () =>
  typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id)

export const openExternal = (url: string) => {
  if (isExtensionEnvironment()) {
    chrome.tabs.create({ url })
    return
  }

  window.open(url, '_blank', 'noopener,noreferrer')
}

export const openSupportPage = () => {
  if (isExtensionEnvironment()) {
    chrome.tabs.create({ url: chrome.runtime.getURL('support.html') })
    return
  }
  window.open('/support.html', '_blank', 'noopener,noreferrer')
}

export const runChannelAction = (
  channelUrl: string,
  action: 'subscribe' | 'unsubscribe',
  channelId?: string,
): Promise<ChannelActionResult> => {
  if (!isExtensionEnvironment()) return Promise.resolve({ success: true })

  return new Promise((resolve, reject) => {
    let settled = false
    const timeout = window.setTimeout(() => {
      settled = true
      resolve({ success: false, message: 'YouTube did not finish the channel action in time.' })
    }, 65_000)
    chrome.runtime.sendMessage(
      { type: 'channelMatch.runAction', channelUrl, channelId, action },
      (response: ChannelActionResult | undefined) => {
        if (settled) return
        settled = true
        window.clearTimeout(timeout)
        const error = chrome.runtime.lastError
        if (error) {
          reject(new Error(error.message))
          return
        }
        resolve(response || { success: false, message: 'The browser did not return an action result.' })
      },
    )
  })
}

export const runDiscoverFeedback = (
  sourceVideoId: string,
  action: Exclude<DiscoverPassAction, 'pass-only'>,
  sourcePageUrl?: string,
): Promise<DiscoverFeedbackResult> => {
  if (!isExtensionEnvironment()) return Promise.resolve({ success: true, sourceFound: true })

  return new Promise((resolve, reject) => {
    let settled = false
    const timeout = window.setTimeout(() => {
      settled = true
      resolve({ success: false, message: 'YouTube did not finish the recommendation feedback in time.' })
    }, 30_000)
    chrome.runtime.sendMessage(
      { type: 'channelMatch.runDiscoverFeedback', sourceVideoId, sourcePageUrl, action },
      (response: DiscoverFeedbackResult | undefined) => {
        if (settled) return
        settled = true
        window.clearTimeout(timeout)
        const error = chrome.runtime.lastError
        if (error) {
          reject(new Error(error.message))
          return
        }
        resolve(response || { success: false, message: 'The browser did not return a recommendation feedback result.' })
      },
    )
  })
}

export const scanOpenYouTubeTabs = (): Promise<{ tabsFound: number; tabsScanned: number; message?: string }> => {
  if (!isExtensionEnvironment()) return Promise.resolve({ tabsFound: 1, tabsScanned: 1 })

  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      { type: 'channelMatch.scanOpenTabs' },
      (response: { tabsFound: number; tabsScanned: number; message?: string } | undefined) => {
        const error = chrome.runtime.lastError
        if (error) {
          reject(new Error(error.message))
          return
        }
        resolve(response || { tabsFound: 0, tabsScanned: 0 })
      },
    )
  })
}

export const getChannelFeed = (
  channelUrl: string,
  channelId: string,
): Promise<ChannelFeedResult> => {
  if (!isExtensionEnvironment()) return Promise.resolve({ success: true, videos: [] })

  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      { type: 'channelMatch.getChannelFeed', channelUrl, channelId },
      (response: ChannelFeedResult | undefined) => {
        const error = chrome.runtime.lastError
        if (error) {
          reject(new Error(error.message))
          return
        }
        resolve(response || { success: false, videos: [], message: 'No uploads feed response was returned.' })
      },
    )
  })
}
