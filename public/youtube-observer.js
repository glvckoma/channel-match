(() => {
  const collectorVersion = 7
  const existingCollector = globalThis.__channelMatchCollector
  if (existingCollector?.version === collectorVersion && existingCollector.isActive?.()) {
    existingCollector.scan()
    return
  }
  existingCollector?.dispose?.()

  const storageKeys = {
    discover: 'channelMatch.discoveredChannels',
    matches: 'channelMatch.subscriptionChannels',
    discoverStatus: 'channelMatch.collectorStatus.discover',
    matchesStatus: 'channelMatch.collectorStatus.matches',
    collectionPreferences: 'channelMatch.collectionPreferences',
  }
  const maximumChannels = 120
  let scanTimer
  let storageQueue = Promise.resolve()
  let disposed = false
  let pageObserver

  const isExtensionContextActive = () => {
    try {
      return !disposed && Boolean(chrome.runtime?.id)
    } catch {
      return false
    }
  }

  const isContextInvalidatedError = (error) =>
    /extension context invalidated/i.test(String(error?.message || error))

  const queueStorage = (operation) => {
    storageQueue = storageQueue
      .catch(() => undefined)
      .then(async () => {
        if (!isExtensionContextActive()) return
        try {
          await operation()
        } catch (error) {
          if (!isContextInvalidatedError(error)) console.warn('Channel Match could not update local storage.', error)
        }
      })
    return storageQueue
  }

  const normalizeText = (value) => value?.replace(/\s+/g, ' ').trim() || ''
  const elementText = (element) => normalizeText(element?.textContent || element?.getAttribute?.('aria-label'))

  const cleanChannelTitle = (value, handle) => {
    let title = normalizeText(value)
    if (handle && title.includes(handle)) title = normalizeText(title.split(handle)[0])
    title = title.replace(/\s*[•·]\s*$/, '').trim()
    const words = title.split(' ')
    if (words.length % 2 === 0) {
      const middle = words.length / 2
      if (words.slice(0, middle).join(' ').toLowerCase() === words.slice(middle).join(' ').toLowerCase()) {
        title = words.slice(0, middle).join(' ')
      }
    }
    return title.slice(0, 120)
  }

  const channelTitleFromAnchor = (anchor, handle) => {
    const ariaLabel = normalizeText(anchor?.getAttribute?.('aria-label'))
    const nestedText = elementText(anchor?.querySelector?.(
      'yt-formatted-string, .yt-core-attributed-string, #text, [class*="metadata-text"]',
    ))
    return cleanChannelTitle(ariaLabel || nestedText || elementText(anchor), handle)
  }

  const parseChannelUrl = (href) => {
    if (!href) return null
    const url = new URL(href, window.location.origin)
    const channelId = url.pathname.match(/^\/channel\/(UC[\w-]+)/)?.[1]
    const handleMatch = url.pathname.match(/^\/@([^/?#]+)/)
    const handle = handleMatch ? `@${decodeURIComponent(handleMatch[1])}` : undefined
    if (!channelId && !handle) return null
    return {
      key: channelId || handle.toLowerCase(),
      channelId,
      handle,
      channelUrl: `${url.origin}${url.pathname}`,
    }
  }

  const parseCount = (text) => {
    const match = normalizeText(text).replace(/,/g, '').match(/([\d.]+)\s*([KMB])?/i)
    if (!match) return undefined
    const multiplier = { K: 1_000, M: 1_000_000, B: 1_000_000_000 }[match[2]?.toUpperCase()] || 1
    return Math.round(Number(match[1]) * multiplier)
  }

  const parsePublishedAt = (label) => {
    const normalized = normalizeText(label).toLowerCase()
    const match = normalized.match(/(\d+)\s+(minute|hour|day|week|month|year)s?\s+ago/)
    if (!match) return undefined
    const multipliers = {
      minute: 60_000,
      hour: 3_600_000,
      day: 86_400_000,
      week: 604_800_000,
      month: 2_592_000_000,
      year: 31_536_000_000,
    }
    return new Date(Date.now() - Number(match[1]) * multipliers[match[2]]).toISOString()
  }

  const channelAnchorSelector = [
    'a[href^="/@"]',
    'a[href^="/channel/"]',
    'a[href*="youtube.com/@"]',
    'a[href*="youtube.com/channel/"]',
  ].join(', ')

  const videoAnchorSelector = [
    'a#video-title-link',
    'a#video-title',
    'a.yt-lockup-metadata-view-model__title',
    'a[href*="/watch?v="]',
    'a[href^="/shorts/"]',
  ].join(', ')

  const findCardRoot = (channelAnchor) => {
    const knownCard = channelAnchor.closest([
      'yt-lockup-view-model',
      'ytd-rich-grid-media',
      'ytd-video-renderer',
      'ytd-grid-video-renderer',
      'ytd-rich-item-renderer',
      'ytd-channel-renderer',
      'ytd-grid-channel-renderer',
      'yt-lockup-metadata-view-model',
    ].join(', '))
    if (knownCard) return knownCard

    let ancestor = channelAnchor.parentElement
    for (let depth = 0; ancestor && ancestor !== document.body && depth < 10; depth += 1) {
      if (ancestor.querySelector(videoAnchorSelector)) return ancestor
      ancestor = ancestor.parentElement
    }
    return channelAnchor.parentElement
  }

  const findMetadataText = (root, pattern) =>
    [...root.querySelectorAll('#metadata-line span, #metadata span, yt-content-metadata-view-model span, span')]
      .map(elementText)
      .find((text) => pattern.test(text))

  const extractCard = (card, providedChannelAnchor) => {
    const channelAnchor = providedChannelAnchor || card.querySelector(channelAnchorSelector)
    const identity = parseChannelUrl(channelAnchor?.href)
    const title = channelTitleFromAnchor(channelAnchor, identity?.handle)
    if (!identity || !title) return null

    const videoAnchors = [...card.querySelectorAll(videoAnchorSelector)]
    const videoAnchor = videoAnchors.find((anchor) => elementText(anchor)) || videoAnchors[0]
    const videoUrl = videoAnchor ? new URL(videoAnchor.href, window.location.origin).href : undefined
    const parsedVideoUrl = videoUrl ? new URL(videoUrl) : undefined
    const videoId = parsedVideoUrl?.searchParams.get('v') || parsedVideoUrl?.pathname.match(/^\/shorts\/([^/?#]+)/)?.[1]
    const publishedLabel = findMetadataText(card, /ago|streamed|premiered/i)
    const thumbnailImage = card.querySelector('ytd-thumbnail img, #thumbnail img, img.yt-core-image, yt-image img')
    const avatarImage = card.querySelector('#avatar img, yt-avatar-shape img, ytd-channel-renderer yt-img-shadow img')
    const subscriberLabel = findMetadataText(card, /subscribers?/i)
    const videoCountLabel = findMetadataText(card, /videos?/i)
    const recentVideos = videoId && videoAnchor
      ? [{
          id: videoId,
          title: elementText(videoAnchor),
          thumbnailUrl: thumbnailImage?.src || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          publishedAt: parsePublishedAt(publishedLabel) || new Date().toISOString(),
          publishedLabel,
          url: videoUrl,
      }]
      : []
    const observedAt = Date.now()

    return {
      ...identity,
      title,
      avatarUrl: avatarImage?.src || undefined,
      description: elementText(card.querySelector('#description, #description-text')) || undefined,
      subscriberCount: parseCount(subscriberLabel),
      subscriberLabel,
      videoCount: parseCount(videoCountLabel),
      videoCountLabel,
      recentVideos,
      discoverySourceVideoId: videoId,
      discoverySourcePageUrl: window.location.href,
      lastSeenAt: observedAt,
      firstSeenAt: observedAt,
    }
  }

  const collectPageChannels = () => {
    const channelAnchors = [...document.querySelectorAll(channelAnchorSelector)]
      .filter((anchor) => {
        const identity = parseChannelUrl(anchor.href)
        return identity && channelTitleFromAnchor(anchor, identity.handle)
      })
    const channels = channelAnchors
      .map((channelAnchor) => extractCard(findCardRoot(channelAnchor), channelAnchor))
      .filter(Boolean)
    return { channels, channelLinksFound: channelAnchors.length }
  }

  const isVisible = (element) => {
    if (!(element instanceof HTMLElement) || element.getClientRects().length === 0) return false
    const style = window.getComputedStyle(element)
    return style.display !== 'none' && style.visibility !== 'hidden'
  }

  const controlLabel = (element) => normalizeText([...new Set([
    element?.getAttribute?.('aria-label'),
    element?.getAttribute?.('title'),
    elementText(element),
  ].filter(Boolean))].join(' ')).toLowerCase()

  const subscriptionStateFromLabel = (label) => {
    if (/\b(?:subscribed|unsubscribe)\b/.test(label)) return true
    if (/^subscribe(?:\s+to\b|\s*$)/.test(label)) return false
    return undefined
  }

  const clickableElement = (element) => {
    if (element?.matches?.('yt-list-item-view-model')) {
      return element.querySelector?.('button, [role="button"], [role="menuitem"], a') || element
    }
    if (element?.matches?.('button, [role="button"], [role="menuitem"], tp-yt-paper-item, ytd-menu-service-item-renderer, yt-list-item-view-model')) {
      return element
    }
    return element?.querySelector?.('button, [role="button"], [role="menuitem"], tp-yt-paper-item, yt-list-item-view-model') || element
  }

  const getSubscriptionControl = () => {
    const selectors = [
      'yt-page-header-renderer yt-subscribe-button-view-model',
      'yt-page-header-renderer ytd-subscribe-button-renderer',
      'yt-page-header-view-model yt-subscribe-button-view-model',
      'yt-page-header-view-model ytd-subscribe-button-renderer',
      'ytd-c4-tabbed-header-renderer yt-subscribe-button-view-model',
      'ytd-c4-tabbed-header-renderer ytd-subscribe-button-renderer',
      '#channel-header yt-subscribe-button-view-model',
      '#channel-header ytd-subscribe-button-renderer',
      'yt-subscribe-button-view-model',
      'ytd-subscribe-button-renderer',
      '#subscribe-button',
    ]
    const candidates = [...new Set(selectors.flatMap((selector) => [...document.querySelectorAll(selector)]))]
    for (const candidate of candidates) {
      const button = clickableElement(candidate)
      const state = subscriptionStateFromLabel(controlLabel(candidate))
        ?? subscriptionStateFromLabel(controlLabel(button))
      if (state !== undefined && isVisible(button)) return { button, state }
    }

    const header = document.querySelector('yt-page-header-renderer, yt-page-header-view-model, ytd-c4-tabbed-header-renderer, #channel-header')
    const buttons = header ? [...header.querySelectorAll('button, [role="button"]')] : []
    for (const button of buttons) {
      const state = subscriptionStateFromLabel(controlLabel(button))
      if (state !== undefined && isVisible(button)) return { button, state }
    }
    return undefined
  }

  const getSubscriptionState = () => getSubscriptionControl()?.state

  const extractCurrentChannel = () => {
    const canonicalUrl = document.querySelector('link[rel="canonical"]')?.href || window.location.href
    const identity = parseChannelUrl(canonicalUrl)
    const pageTitle = document.querySelector('meta[property="og:title"]')?.content
    const titleElement = document.querySelector(
      'yt-page-header-renderer h1 yt-formatted-string, ytd-channel-name #text, #channel-name #text, h1 .yt-core-attributed-string, h1',
    )
    const title = cleanChannelTitle(pageTitle || elementText(titleElement), identity?.handle)
    if (!identity || !title) return null

    const subscriberLabel = elementText(document.querySelector('#subscriber-count, [aria-label*="subscribers"]'))
    const videoCountLabel = elementText(document.querySelector('#videos-count, [aria-label*="videos"]'))
    const observedAt = Date.now()
    return {
      ...identity,
      title,
      description: elementText(document.querySelector('#description, #description-inline-expander')) || undefined,
      avatarUrl: document.querySelector('#avatar img, yt-decorated-avatar-view-model img')?.src || undefined,
      bannerUrl: document.querySelector('#background img, yt-image-banner-view-model img')?.src || undefined,
      subscriberCount: parseCount(subscriberLabel),
      subscriberLabel,
      videoCount: parseCount(videoCountLabel),
      videoCountLabel,
      recentVideos: [],
      lastSeenAt: observedAt,
      firstSeenAt: observedAt,
    }
  }

  const normalizedChannelPath = (channel) => {
    try {
      return decodeURIComponent(new URL(channel.channelUrl).pathname)
        .replace(/\/(?:about|featured|shorts|streams|videos)\/?$/i, '')
        .replace(/\/+$/, '')
        .toLowerCase()
    } catch {
      return channel.channelUrl?.replace(/\/+$/, '').toLowerCase() || ''
    }
  }

  const normalizedAvatar = (channel) => {
    try {
      const url = new URL(channel.avatarUrl)
      return url.pathname.replace(/=s\d+.*$/i, '').toLowerCase()
    } catch {
      return channel.avatarUrl?.replace(/=s\d+.*$/i, '').toLowerCase() || ''
    }
  }

  const isSameChannel = (left, right) => {
    const leftIds = [left.channelId, left.key].filter((value) => /^UC[\w-]{20,}$/i.test(value || ''))
    const rightIds = [right.channelId, right.key].filter((value) => /^UC[\w-]{20,}$/i.test(value || ''))
    if (leftIds.some((id) => rightIds.some((other) => other.toLowerCase() === id.toLowerCase()))) return true
    if (leftIds.length && rightIds.length) return false

    const leftHandle = left.handle || [left.channelId, left.key].find((value) => value?.startsWith('@'))
    const rightHandle = right.handle || [right.channelId, right.key].find((value) => value?.startsWith('@'))
    if (leftHandle && rightHandle && leftHandle.toLowerCase() === rightHandle.toLowerCase()) return true
    const leftPath = normalizedChannelPath(left)
    const rightPath = normalizedChannelPath(right)
    if (leftPath && leftPath === rightPath) return true

    const leftAvatar = normalizedAvatar(left)
    const rightAvatar = normalizedAvatar(right)
    return Boolean(
      normalizeText(left.title) &&
      normalizeText(left.title).toLowerCase() === normalizeText(right.title).toLowerCase() &&
      leftAvatar &&
      leftAvatar === rightAvatar
    )
  }

  const mergeChannels = (existing, incoming) => {
    const merged = []
    for (const channel of [...existing, ...incoming]) {
      const duplicateIndex = merged.findIndex((previous) => isSameChannel(previous, channel))
      const previous = duplicateIndex >= 0 ? merged[duplicateIndex] : {}
      const videos = [...(channel.recentVideos || []), ...(previous.recentVideos || [])]
        .filter((video, index, all) => all.findIndex((item) => item.id === video.id) === index)
        .slice(0, 10)
      const firstSeenAt = [previous.firstSeenAt, previous.lastSeenAt, channel.firstSeenAt, channel.lastSeenAt]
        .filter(Number.isFinite)
      const handleUrl = [previous.channelUrl, channel.channelUrl].find((value) => /youtube\.com\/@/i.test(value || ''))
      const next = {
        ...previous,
        ...Object.fromEntries(Object.entries(channel).filter(([, value]) => value !== undefined && value !== '')),
        key: previous.key || channel.key,
        channelId: channel.channelId || previous.channelId,
        handle: channel.handle || previous.handle,
        channelUrl: handleUrl || channel.channelUrl || previous.channelUrl,
        recentVideos: videos,
        firstSeenAt: firstSeenAt.length ? Math.min(...firstSeenAt) : Date.now(),
        lastSeenAt: Math.max(previous.lastSeenAt || 0, channel.lastSeenAt || 0),
      }
      if (duplicateIndex >= 0) merged[duplicateIndex] = next
      else merged.push(next)
    }
    return merged
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
      .slice(0, maximumChannels)
  }

  const saveChannels = (source, channels) => {
    if (!channels.length) return storageQueue
    const key = storageKeys[source]
    return queueStorage(async () => {
      const preferences = await chrome.storage.local.get(storageKeys.collectionPreferences)
      if (preferences[storageKeys.collectionPreferences]?.enabled !== true) return
      const result = await chrome.storage.local.get(key)
      const existing = Array.isArray(result[key]) ? result[key] : []
      await chrome.storage.local.set({ [key]: mergeChannels(existing, channels) })
    })
  }

  const removeChannel = (source, keyToRemove) => {
    const key = storageKeys[source]
    return queueStorage(async () => {
      const result = await chrome.storage.local.get(key)
      const existing = Array.isArray(result[key]) ? result[key] : []
      await chrome.storage.local.set({
        [key]: existing.filter((channel) => channel.key !== keyToRemove),
      })
    })
  }

  const scan = () => {
    if (!isExtensionContextActive()) {
      globalThis.__channelMatchCollector?.dispose?.()
      return
    }
    clearTimeout(scanTimer)
    scanTimer = setTimeout(async () => {
      if (!isExtensionContextActive()) return
      const preferences = await chrome.storage.local.get(storageKeys.collectionPreferences)
      if (preferences[storageKeys.collectionPreferences]?.enabled !== true) return
      const pathname = window.location.pathname
      const isDiscovery = pathname === '/'
      const isSubscriptions = pathname.startsWith('/feed/subscriptions') || pathname.startsWith('/feed/channels')

      if (isDiscovery || isSubscriptions) {
        const source = isDiscovery ? 'discover' : 'matches'
        const { channels, channelLinksFound } = collectPageChannels()
        saveChannels(source, channels)
        queueStorage(() => chrome.storage.local.set({
          [storageKeys[`${source}Status`]]: {
            lastScanAt: Date.now(),
            path: pathname,
            channelLinksFound,
            candidatesFound: channels.length,
          },
        }))
      }

      if (/^\/(?:@|channel\/)/.test(pathname) && getSubscriptionState() === true) {
        const channel = extractCurrentChannel()
        if (channel) saveChannels('matches', [channel])
      }
    }, 700)
  }

  const createUnavailableChannelError = () => Object.assign(
    new Error('This YouTube channel is no longer available.'),
    { code: 'CHANNEL_UNAVAILABLE' },
  )

  const getChannelPageFailure = () => {
    const title = normalizeText(document.title).toLowerCase()
    const errorFrame = document.querySelector('iframe[src*="/error?"][src*="src=404"]')
    const errorRoot = document.querySelector(
      'ytd-error-screen, yt-error-message-view-model, #error-page, #error-screen, [class*="error-page"]',
    )
    const errorText = normalizeText(errorRoot?.textContent).toLowerCase()
    const pageText = normalizeText(document.body?.textContent).toLowerCase()
    if (
      title === '404 not found' ||
      errorFrame ||
      errorText.includes("this page isn't available") ||
      errorText.includes('this page isn\u2019t available') ||
      errorText.includes('channel does not exist') ||
      pageText.includes("this page isn't available. sorry about that") ||
      pageText.includes('this page isn\u2019t available. sorry about that')
    ) {
      return createUnavailableChannelError()
    }
    return undefined
  }

  const waitFor = (
    find,
    timeout = 25_000,
    message = 'The expected YouTube control did not appear.',
    getFailure,
  ) => new Promise((resolve, reject) => {
    const startedAt = Date.now()
    const check = () => {
      const failure = getFailure?.()
      if (failure) {
        reject(failure)
        return
      }
      const result = find()
      if (result) {
        resolve(result)
        return
      }
      if (Date.now() - startedAt >= timeout) {
        reject(new Error(message))
        return
      }
      setTimeout(check, 250)
    }
    check()
  })

  const findButton = (predicate, root = document) =>
    [...root.querySelectorAll('button, [role="button"], [role="menuitem"], tp-yt-paper-item, ytd-menu-service-item-renderer, yt-list-item-view-model')]
      .find((element) => predicate(controlLabel(element)) && isVisible(element))

  const activateElement = (element) => {
    const clickable = clickableElement(element)
    clickable.scrollIntoView?.({ block: 'center', inline: 'center' })
    clickable.focus?.({ preventScroll: true })
    clickable.click()
  }

  const findUnsubscribeConfirmation = () => {
    const dialogs = [...document.querySelectorAll('[role="dialog"], yt-confirm-dialog-renderer, tp-yt-paper-dialog')]
      .filter(isVisible)
    for (const dialog of dialogs) {
      const button = findButton((label) => /^unsubscribe(?:\s|$)/.test(label), dialog)
      if (button) return button
    }
    return undefined
  }

  const findUnsubscribeMenuAction = () => {
    const menus = [...document.querySelectorAll([
      'tp-yt-iron-dropdown',
      'ytd-menu-popup-renderer',
      '[role="menu"]',
      'yt-sheet-view-model',
      'yt-contextual-sheet-layout',
      'ytd-popup-container tp-yt-paper-dialog',
    ].join(', '))].filter(isVisible)
    for (const menu of menus) {
      const button = findButton((label) => /^unsubscribe(?:\s|$)/.test(label), menu)
      if (button) return button
    }
    return undefined
  }

  const videoIdFromUrl = (href) => {
    try {
      const url = new URL(href, window.location.origin)
      return url.searchParams.get('v') || url.pathname.match(/^\/shorts\/([^/?#]+)/)?.[1]
    } catch {
      return undefined
    }
  }

  const findRecommendationCard = (sourceVideoId) => {
    const sourceAnchor = [...document.querySelectorAll(videoAnchorSelector)]
      .find((anchor) => videoIdFromUrl(anchor.href) === sourceVideoId)
    return sourceAnchor ? findCardRoot(sourceAnchor) : undefined
  }

  const findRecommendationMenuButton = (card) => {
    const buttons = [...card.querySelectorAll('button, [role="button"], yt-icon-button')]
    const labelledButton = buttons.find((button) => /(?:more actions|action menu|more options)/.test(controlLabel(button)) && isVisible(clickableElement(button)))
    if (labelledButton) return labelledButton
    const menu = card.querySelector('#menu, ytd-menu-renderer, yt-lockup-metadata-view-model__menu')
    return menu
      ? [...menu.querySelectorAll('button, [role="button"], yt-icon-button')].find((button) => isVisible(clickableElement(button)))
      : undefined
  }

  const findRecommendationFeedbackAction = (action) => {
    const matchesAction = (label) => {
      const normalized = label.replace(/\u2019/g, "'")
      return action === 'not-interested'
        ? normalized.includes('not interested')
        : normalized.includes("don't recommend channel") || normalized.includes('do not recommend channel')
    }
    return findButton(matchesAction)
  }

  const performDiscoverFeedback = async (sourceVideoId, action) => {
    if (window.location.pathname !== '/') {
      return {
        success: false,
        sourceFound: false,
        message: 'Recommendation feedback is only available from a YouTube Home card.',
      }
    }
    const card = findRecommendationCard(sourceVideoId)
    if (!card) {
      return {
        success: false,
        sourceFound: false,
        message: 'The original recommendation is no longer visible on this YouTube page.',
      }
    }

    try {
      const menuButton = findRecommendationMenuButton(card)
      if (!menuButton) throw new Error('YouTube did not expose the recommendation menu for this video.')
      activateElement(menuButton)
      const feedbackAction = await waitFor(
        () => findRecommendationFeedbackAction(action),
        8_000,
        action === 'not-interested'
          ? 'YouTube did not show the Not interested option.'
          : "YouTube did not show the Don't recommend channel option.",
      )
      activateElement(feedbackAction)
      await waitFor(
        () => !card.isConnected || !feedbackAction.isConnected || !isVisible(feedbackAction),
        8_000,
        'YouTube did not confirm the recommendation feedback.',
      )
      return { success: true, sourceFound: true }
    } catch (error) {
      return {
        success: false,
        sourceFound: true,
        message: error instanceof Error ? error.message : 'YouTube could not apply the recommendation feedback.',
      }
    }
  }

  const performAction = async (action) => {
    const subscriptionControl = await waitFor(
      getSubscriptionControl,
      25_000,
      'YouTube did not render the subscription control on this channel page.',
      getChannelPageFailure,
    )
    const currentState = subscriptionControl.state
    if ((action === 'subscribe' && currentState) || (action === 'unsubscribe' && !currentState)) {
      const channel = extractCurrentChannel()
      if (channel) {
        if (action === 'subscribe') {
          await saveChannels('matches', [channel])
          await removeChannel('discover', channel.key)
        } else {
          await removeChannel('matches', channel.key)
        }
      }
      return { success: true, alreadyApplied: true }
    }

    if (action === 'subscribe') {
      activateElement(subscriptionControl.button)
      await waitFor(
        () => getSubscriptionState() === true,
        15_000,
        'YouTube did not confirm the subscription.',
      )
    } else {
      activateElement(subscriptionControl.button)
      const nextStep = await waitFor(
        () => {
          if (getSubscriptionState() === false) return { complete: true }
          const confirmation = findUnsubscribeConfirmation()
          if (confirmation) return { confirmation }
          const menuAction = findUnsubscribeMenuAction()
          return menuAction ? { menuAction } : undefined
        },
        12_000,
        'YouTube opened the subscription menu, but the unsubscribe option did not appear.',
      )

      if (!nextStep.complete) {
        if (nextStep.menuAction) {
          activateElement(nextStep.menuAction)
          const confirmButton = await waitFor(
            findUnsubscribeConfirmation,
            12_000,
            'YouTube did not show the unsubscribe confirmation dialog.',
          )
          activateElement(confirmButton)
        } else {
          activateElement(nextStep.confirmation)
        }
      }
      await waitFor(
        () => getSubscriptionState() === false,
        15_000,
        'YouTube did not confirm that the channel was unsubscribed.',
      )
    }

    const channel = extractCurrentChannel()
    if (channel) {
      if (action === 'subscribe') {
        await saveChannels('matches', [channel])
        await removeChannel('discover', channel.key)
      } else {
        await removeChannel('matches', channel.key)
      }
    }
    return { success: true }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'channelMatch.performDiscoverFeedback') {
      performDiscoverFeedback(message.sourceVideoId, message.action)
        .then(sendResponse)
        .catch((error) => sendResponse({
          success: false,
          sourceFound: true,
          message: error instanceof Error ? error.message : 'YouTube could not apply the recommendation feedback.',
        }))
      return true
    }
    if (message?.type !== 'channelMatch.performAction') return false
    performAction(message.action)
      .then(sendResponse)
      .catch((error) => sendResponse({
        success: false,
        manualTabOpened: error?.code !== 'CHANNEL_UNAVAILABLE',
        channelUnavailable: error?.code === 'CHANNEL_UNAVAILABLE',
        message: error instanceof Error ? error.message : 'YouTube could not complete the action.',
      }))
    return true
  })

  pageObserver = new MutationObserver(scan)
  pageObserver.observe(document.documentElement, {
    childList: true,
    subtree: true,
  })
  const dispose = () => {
    if (disposed) return
    disposed = true
    clearTimeout(scanTimer)
    pageObserver?.disconnect()
    window.removeEventListener('yt-navigate-finish', scan)
  }
  window.addEventListener('yt-navigate-finish', scan)
  globalThis.__channelMatchCollector = {
    version: collectorVersion,
    scan,
    dispose,
    isActive: isExtensionContextActive,
  }
  scan()
})()
