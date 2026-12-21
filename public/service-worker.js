chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL('app.html') })
})

const onboardingVersion = 1
const onboardingKey = 'channelMatch.onboarding'
const embedReferrerRuleId = 1

const configureEmbedReferrerRule = () => chrome.declarativeNetRequest.updateDynamicRules({
  removeRuleIds: [embedReferrerRuleId],
  addRules: [{
    id: embedReferrerRuleId,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [{
        header: 'referer',
        operation: 'set',
        value: `https://${chrome.runtime.id}.chromiumapp.org/`,
      }],
    },
    condition: {
      urlFilter: '||youtube.com/embed/',
      initiatorDomains: [chrome.runtime.id],
      resourceTypes: ['sub_frame'],
    },
  }],
})

chrome.runtime.onInstalled.addListener(async () => {
  await configureEmbedReferrerRule().catch(() => undefined)
  const stored = await chrome.storage.local.get(onboardingKey)
  const onboarding = stored[onboardingKey]
  if (onboarding?.version !== onboardingVersion || onboarding?.walkthroughComplete !== true) {
    await chrome.tabs.create({ url: chrome.runtime.getURL('app.html?onboarding=1') })
  }
})

chrome.runtime.onStartup.addListener(() => {
  configureEmbedReferrerRule().catch(() => undefined)
})

configureEmbedReferrerRule().catch(() => undefined)

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
const channelFeedCache = new Map()
const collectorVersion = 7
const collectorVersionKey = 'channelMatch.collectorVersion'
const tabMessageTimeout = 45_000
const youtubeFetchTimeout = 12_000

const refreshStaleYouTubeTabs = async () => {
  const stored = await chrome.storage.local.get(collectorVersionKey)
  if (stored[collectorVersionKey] === collectorVersion) return
  await chrome.storage.local.set({ [collectorVersionKey]: collectorVersion })
  const tabs = await chrome.tabs.query({ url: ['https://www.youtube.com/*'] })
  await Promise.allSettled(tabs.filter((tab) => tab.id).map((tab) => chrome.tabs.reload(tab.id)))
}

refreshStaleYouTubeTabs().catch(() => undefined)

const sendToTab = (tabId, message) =>
  new Promise((resolve, reject) => {
    let settled = false
    const timeout = setTimeout(() => {
      settled = true
      reject(new Error('YouTube did not return an action result in time.'))
    }, tabMessageTimeout)
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      const error = chrome.runtime.lastError
      if (error) {
        reject(new Error(error.message))
        return
      }
      resolve(response)
    })
  })

const closeActionTab = async (tabId, originalTabId) => {
  await chrome.tabs.remove(tabId).catch(() => undefined)
  if (originalTabId) await chrome.tabs.update(originalTabId, { active: true }).catch(() => undefined)
}

const unavailableChannelResult = () => ({
  success: false,
  manualTabOpened: false,
  channelUnavailable: true,
  message: 'This YouTube channel is no longer available.',
})

const isUnavailableActionTab = async (tabId) => {
  const currentTab = await chrome.tabs.get(tabId).catch(() => undefined)
  const title = currentTab?.title?.trim().toLowerCase() || ''
  return title === '404 not found' || title.includes('page isn\u2019t available') || title.includes("page isn't available")
}

const runChannelAction = async (channelUrl, action, returnTabId, knownChannelId) => {
  const activeTab = returnTabId
    ? undefined
    : (await chrome.tabs.query({ active: true, currentWindow: true }))[0]
  const originalTabId = returnTabId || activeTab?.id
  let actionChannelUrl
  try {
    actionChannelUrl = await resolveActionChannelUrl(channelUrl, knownChannelId)
  } catch (error) {
    if (error?.code === 'CHANNEL_UNAVAILABLE') return unavailableChannelResult()
    throw error
  }
  const tab = await chrome.tabs.create({
    url: actionChannelUrl,
    active: true,
    ...(originalTabId ? { openerTabId: originalTabId } : {}),
  })
  if (!tab.id) throw new Error('Could not open the channel page.')

  let lastError
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await wait(500)
    if (await isUnavailableActionTab(tab.id)) {
      await closeActionTab(tab.id, originalTabId)
      return unavailableChannelResult()
    }
    try {
      const response = await sendToTab(tab.id, {
        type: 'channelMatch.performAction',
        action,
      })
      if (response) {
        if (response.success || response.channelUnavailable) {
          await closeActionTab(tab.id, originalTabId)
        } else {
          await chrome.tabs.update(tab.id, { active: true }).catch(() => undefined)
        }
        return response
      }
    } catch (error) {
      lastError = error
    }
  }

  await chrome.tabs.update(tab.id, { active: true }).catch(() => undefined)
  return {
    success: false,
    manualTabOpened: true,
    message: lastError?.message || 'YouTube did not finish loading in time.',
  }
}

const runDiscoverFeedback = async (sourceVideoId, action, sourcePageUrl) => {
  const tabs = (await chrome.tabs.query({ url: ['https://www.youtube.com/*'] }))
    .filter((tab) => {
      if (!tab.id || !tab.url) return false
      try {
        return new URL(tab.url).pathname === '/'
      } catch {
        return false
      }
    })
    .sort((left, right) => {
      const score = (tab) => {
        if (sourcePageUrl && tab.url === sourcePageUrl) return 0
        return tab.active ? 1 : 2
      }
      return score(left) - score(right)
    })

  let sourceFound = false
  let lastResponse
  for (const tab of tabs) {
    try {
      const response = await sendToTab(tab.id, {
        type: 'channelMatch.performDiscoverFeedback',
        sourceVideoId,
        action,
      })
      if (!response) continue
      lastResponse = response
      sourceFound ||= response.sourceFound === true
      if (response.success) return response
      if (response.sourceFound) return response
    } catch {
      continue
    }
  }

  return {
    success: false,
    sourceFound,
    message: lastResponse?.message || 'The original recommendation is no longer visible on an open YouTube Home page. Return to YouTube Home, scroll to it, and try again.',
  }
}

const decodeXml = (value = '') => value
  .replace(/^<!\[CDATA\[/, '')
  .replace(/\]\]>$/, '')
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number(code)))
  .trim()

const xmlTag = (block, tag) => {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`))
  return decodeXml(match?.[1])
}

const createUnavailableChannelError = () => Object.assign(
  new Error('This YouTube channel is no longer available.'),
  { code: 'CHANNEL_UNAVAILABLE' },
)

const fetchYouTube = async (url, options = {}) => {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), youtubeFetchTimeout)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('YouTube did not respond in time.')
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

const decodeJsonText = (value = '') => {
  try {
    return JSON.parse(`"${value}"`)
  } catch {
    return value
  }
}

const extractChannelMetadata = (html) => {
  const joinedMatch = html.match(/"joinedDateText":\{"content":"((?:\\.|[^"\\])*)"/)
  const headerStart = html.lastIndexOf('"pageHeaderRenderer":')
  const header = headerStart >= 0 ? html.slice(headerStart, headerStart + 25_000) : ''
  const descriptionMatch = header.match(/"descriptionPreviewViewModel":\{"description":\{"content":"((?:\\.|[^"\\])*)"/)
  const headerContent = [...header.matchAll(/"content":"((?:\\.|[^"\\])*)"/g)]
    .map(([, value]) => decodeJsonText(value))
  return {
    description: descriptionMatch ? decodeJsonText(descriptionMatch[1]).trim() : undefined,
    subscriberLabel: headerContent.find((value) => /^[\d,.]+(?:[KMB])?\s+subscribers$/i.test(value)),
    joinedLabel: joinedMatch ? decodeJsonText(joinedMatch[1]) : undefined,
    videoCountLabel: headerContent.find((value) => /^[\d,.]+(?:[KMB])?\s+videos$/i.test(value)),
  }
}

const resolveChannelMetadata = async (channelUrl, knownChannelId) => {
  const url = new URL(channelUrl)
  if (!['youtube.com', 'www.youtube.com'].includes(url.hostname)) {
    throw new Error('Only YouTube channel pages can be enriched.')
  }
  const pathChannelId = url.pathname.match(/^\/channel\/(UC[\w-]{20,})/)?.[1]
  const basePath = url.pathname.replace(/\/+$/, '').replace(/\/about$/, '')
  const response = await fetchYouTube(`${url.origin}${basePath}/about`, { credentials: 'include' })
  if (response.status === 404 || response.status === 410) throw createUnavailableChannelError()
  if (!response.ok) throw new Error(`YouTube returned ${response.status} for this channel.`)
  const html = await response.text()
  const patterns = [
    /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{20,})"/,
    /"externalId":"(UC[\w-]{20,})"/,
    /"metadata":\{"channelMetadataRenderer":\{"title":"[^"]*","description":"[^"]*","rssUrl":"[^"]*channel_id=(UC[\w-]{20,})"/,
    /"browseId":"(UC[\w-]{20,})"/,
    /"channelId":"(UC[\w-]{20,})"/,
    /itemprop="channelId"[^>]+content="(UC[\w-]{20,})"/,
    /content="(UC[\w-]{20,})"[^>]+itemprop="channelId"/,
  ]
  const channelId = pathChannelId ||
    (/^UC[\w-]{20,}$/.test(knownChannelId || '') ? knownChannelId : undefined) ||
    patterns.map((pattern) => html.match(pattern)?.[1]).find(Boolean)
  return { channelId, ...extractChannelMetadata(html) }
}

const resolveActionChannelUrl = async (channelUrl, knownChannelId) => {
  const inputUrl = new URL(channelUrl)
  if (!['youtube.com', 'www.youtube.com'].includes(inputUrl.hostname)) {
    throw new Error('Only YouTube channel pages can be used for subscription actions.')
  }

  const validKnownChannelId = /^UC[\w-]{20,}$/.test(knownChannelId || '') ? knownChannelId : undefined
  try {
    const metadata = await resolveChannelMetadata(inputUrl.href, validKnownChannelId)
    const resolvedChannelId = metadata.channelId || validKnownChannelId
    return resolvedChannelId
      ? `https://www.youtube.com/channel/${resolvedChannelId}`
      : inputUrl.href
  } catch (error) {
    if (error?.code !== 'CHANNEL_UNAVAILABLE' || !validKnownChannelId) throw error
    const canonicalUrl = `https://www.youtube.com/channel/${validKnownChannelId}`
    await resolveChannelMetadata(canonicalUrl, validKnownChannelId)
    return canonicalUrl
  }
}

const getChannelFeed = async (channelUrl, knownChannelId) => {
  const cacheKey = `${channelUrl.toLowerCase()}:${knownChannelId}`
  const cached = channelFeedCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) return cached.result

  const metadata = await resolveChannelMetadata(channelUrl, knownChannelId)
  const { channelId } = metadata
  if (!channelId) throw new Error('YouTube did not expose a channel ID for recent uploads.')

  const response = await fetchYouTube(
    `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
    { credentials: 'include' },
  )
  if (!response.ok) throw new Error(`The YouTube uploads feed returned ${response.status}.`)
  const xml = await response.text()
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, 10)
  const videos = entries.flatMap(([, entry]) => {
    const id = xmlTag(entry, 'yt:videoId')
    const title = xmlTag(entry, 'title')
    const publishedAt = xmlTag(entry, 'published')
    const thumbnailUrl = decodeXml(entry.match(/<media:thumbnail[^>]+url="([^"]+)"/)?.[1])
    if (!id || !title || !publishedAt) return []
    return [{
      id,
      title,
      publishedAt,
      thumbnailUrl: thumbnailUrl || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      url: `https://www.youtube.com/watch?v=${id}`,
    }]
  })
  const result = { success: true, videos, ...metadata }
  channelFeedCache.set(cacheKey, { result, expiresAt: Date.now() + 30 * 60_000 })
  return result
}

const scanOpenYouTubeTabs = async () => {
  const tabs = await chrome.tabs.query({ url: ['https://www.youtube.com/*'] })
  const results = await Promise.allSettled(
    tabs
      .filter((tab) => tab.id)
      .map((tab) => chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['youtube-observer.js'],
      })),
  )
  return {
    tabsFound: tabs.length,
    tabsScanned: results.filter(({ status }) => status === 'fulfilled').length,
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'channelMatch.scanOpenTabs') {
    scanOpenYouTubeTabs()
      .then(sendResponse)
      .catch((error) => sendResponse({
        tabsFound: 0,
        tabsScanned: 0,
        message: error instanceof Error ? error.message : 'Could not scan open YouTube tabs.',
      }))
    return true
  }

  if (message?.type === 'channelMatch.runDiscoverFeedback') {
    runDiscoverFeedback(message.sourceVideoId, message.action, message.sourcePageUrl)
      .then(sendResponse)
      .catch((error) => sendResponse({
        success: false,
        sourceFound: false,
        message: error instanceof Error ? error.message : 'YouTube could not apply the recommendation feedback.',
      }))
    return true
  }

  if (message?.type !== 'channelMatch.runAction') return false

  runChannelAction(message.channelUrl, message.action, sender.tab?.id, message.channelId)
    .then(sendResponse)
    .catch((error) => sendResponse({
      success: false,
      manualTabOpened: false,
      channelUnavailable: error?.code === 'CHANNEL_UNAVAILABLE',
      message: error instanceof Error ? error.message : 'The channel action failed.',
    }))
  return true
})

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'channelMatch.getChannelFeed') return false
  getChannelFeed(message.channelUrl, message.channelId)
    .then(sendResponse)
    .catch((error) => sendResponse({
      success: false,
      videos: [],
      channelUnavailable: error?.code === 'CHANNEL_UNAVAILABLE',
      message: error instanceof Error ? error.message : 'Could not read recent YouTube uploads.',
    }))
  return true
})
