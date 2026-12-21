import type { ChannelMatchSettings, CollectionPreferences, CollectorStatus, DeckMode, ObservedChannel, OnboardingState, VideoPreview } from '../types/youtube'
import { isExtensionEnvironment } from './browser'
import { isSameChannel } from './channel-identity'

const keys = {
  discovered: 'channelMatch.discoveredChannels',
  subscriptions: 'channelMatch.subscriptionChannels',
  discoverStatus: 'channelMatch.collectorStatus.discover',
  matchesStatus: 'channelMatch.collectorStatus.matches',
  reviewedMatches: 'channelMatch.reviewed.matches',
  reviewedDiscover: 'channelMatch.reviewed.discover',
  settings: 'channelMatch.settings',
  onboarding: 'channelMatch.onboarding',
  collectionPreferences: 'channelMatch.collectionPreferences',
}

export const onboardingVersion = 1

export const defaultSettings: ChannelMatchSettings = {
  cardMetric: 'videos',
  inactivityDays: 365,
  reducedMotion: false,
  discoverPassAction: 'pass-only',
}

export const defaultOnboardingState: OnboardingState = {
  version: onboardingVersion,
  walkthroughComplete: false,
  hintsSeen: false,
}

export const defaultCollectionPreferences: CollectionPreferences = { enabled: false }

const memoryStorage = new Map<string, unknown>()
let reviewWriteQueue = Promise.resolve()
let channelWriteQueue = Promise.resolve()

const getValue = async <T>(key: string, fallback: T): Promise<T> => {
  if (!isExtensionEnvironment()) {
    return (memoryStorage.get(key) as T | undefined) ?? fallback
  }

  const result = await chrome.storage.local.get(key)
  return (result[key] as T | undefined) ?? fallback
}

const setValue = async <T>(key: string, value: T) => {
  if (!isExtensionEnvironment()) {
    memoryStorage.set(key, value)
    return
  }

  await chrome.storage.local.set({ [key]: value })
}

const reviewedKey = (mode: DeckMode) =>
  mode === 'matches' ? keys.reviewedMatches : keys.reviewedDiscover

export const getReviewedChannelIds = async (mode: DeckMode) =>
  new Set(await getValue<string[]>(reviewedKey(mode), []))

const updateReviewedChannels = (
  mode: DeckMode,
  update: (ids: Set<string>) => void,
) => {
  const operation = reviewWriteQueue.then(async () => {
    const ids = await getReviewedChannelIds(mode)
    update(ids)
    await setValue(reviewedKey(mode), [...ids])
  })
  reviewWriteQueue = operation.catch(() => undefined)
  return operation
}

export const markChannelReviewed = (mode: DeckMode, channelIds: string | string[]) =>
  updateReviewedChannels(mode, (ids) => {
    for (const channelId of Array.isArray(channelIds) ? channelIds : [channelIds]) ids.add(channelId)
  })

export const unmarkChannelReviewed = (mode: DeckMode, channelIds: string | string[]) =>
  updateReviewedChannels(mode, (ids) => {
    for (const channelId of Array.isArray(channelIds) ? channelIds : [channelIds]) ids.delete(channelId)
  })

export const resetReviewedChannels = (mode: DeckMode) =>
  updateReviewedChannels(mode, (ids) => { ids.clear() })

export const getObservedChannels = () =>
  getValue<ObservedChannel[]>(keys.discovered, [])

export const getObservedSubscriptions = () =>
  getValue<ObservedChannel[]>(keys.subscriptions, [])

export const getCollectorStatus = (mode: DeckMode) =>
  getValue<CollectorStatus | null>(
    mode === 'matches' ? keys.matchesStatus : keys.discoverStatus,
    null,
  )

export const getSettings = async (): Promise<ChannelMatchSettings> => {
  const stored = await getValue<Partial<ChannelMatchSettings>>(keys.settings, {})
  const cardMetric = ['videos', 'joined', 'tracked'].includes(stored.cardMetric || '')
    ? stored.cardMetric as ChannelMatchSettings['cardMetric']
    : defaultSettings.cardMetric
  const inactivityDays = [90, 180, 365, 730].includes(stored.inactivityDays || 0)
    ? stored.inactivityDays as number
    : defaultSettings.inactivityDays
  const discoverPassAction = ['pass-only', 'not-interested', 'dont-recommend-channel'].includes(stored.discoverPassAction || '')
    ? stored.discoverPassAction as ChannelMatchSettings['discoverPassAction']
    : defaultSettings.discoverPassAction
  return { cardMetric, inactivityDays, reducedMotion: stored.reducedMotion === true, discoverPassAction }
}

export const saveSettings = (settings: ChannelMatchSettings) =>
  setValue(keys.settings, settings)

export const getOnboardingState = async (): Promise<OnboardingState> => {
  const stored = await getValue<Partial<OnboardingState>>(keys.onboarding, {})
  return {
    version: typeof stored.version === 'number' ? stored.version : onboardingVersion,
    disclosureAcceptedAt: typeof stored.disclosureAcceptedAt === 'number' ? stored.disclosureAcceptedAt : undefined,
    walkthroughComplete: stored.walkthroughComplete === true,
    hintsSeen: stored.hintsSeen === true,
  }
}

export const saveOnboardingState = (state: OnboardingState) =>
  setValue(keys.onboarding, state)

export const getCollectionPreferences = async (): Promise<CollectionPreferences> => {
  const stored = await getValue<Partial<CollectionPreferences>>(keys.collectionPreferences, {})
  return {
    enabled: stored.enabled === true,
    pausedAt: typeof stored.pausedAt === 'number' ? stored.pausedAt : undefined,
  }
}

export const saveCollectionPreferences = (preferences: CollectionPreferences) =>
  setValue(keys.collectionPreferences, preferences)

export const clearChannelData = async () => {
  const dataKeys = [
    keys.discovered,
    keys.subscriptions,
    keys.discoverStatus,
    keys.matchesStatus,
    keys.reviewedMatches,
    keys.reviewedDiscover,
  ]
  if (!isExtensionEnvironment()) {
    for (const key of dataKeys) memoryStorage.delete(key)
    return
  }
  await chrome.storage.local.remove(dataKeys)
}

export const saveRecentVideos = (
  mode: DeckMode,
  channelId: string,
  channelUrl: string,
  videos: VideoPreview[],
  metadata?: {
    channelId?: string
    description?: string
    subscriberLabel?: string
    joinedLabel?: string
    videoCountLabel?: string
  },
) => {
  const key = mode === 'matches' ? keys.subscriptions : keys.discovered
  const operation = channelWriteQueue.then(async () => {
    const channels = await getValue<ObservedChannel[]>(key, [])
    const normalizedUrl = channelUrl.toLowerCase()
    const next = channels.map((channel) =>
      channel.key === channelId ||
      channel.channelId === channelId ||
      channel.channelUrl.toLowerCase() === normalizedUrl
        ? {
            ...channel,
            channelId: metadata?.channelId || channel.channelId,
            description: metadata?.description || channel.description,
            subscriberLabel: metadata?.subscriberLabel || channel.subscriberLabel,
            recentVideos: videos.slice(0, 10),
            joinedLabel: metadata?.joinedLabel || channel.joinedLabel,
            videoCountLabel: metadata?.videoCountLabel || channel.videoCountLabel,
            firstSeenAt: channel.firstSeenAt || channel.lastSeenAt || Date.now(),
          }
        : channel,
    )
    await setValue(key, next)
  })
  channelWriteQueue = operation.catch(() => undefined)
  return operation
}

export const removeObservedChannel = (
  mode: DeckMode,
  target: { channelId: string; channelUrl: string; title: string; avatarUrl?: string },
) => {
  const key = mode === 'matches' ? keys.subscriptions : keys.discovered
  const operation = channelWriteQueue.then(async () => {
    const channels = await getValue<ObservedChannel[]>(key, [])
    const next = channels.filter((channel) => !isSameChannel(channel, target))
    await setValue(key, next)
  })
  channelWriteQueue = operation.catch(() => undefined)
  return operation
}
