export type DeckMode = 'matches' | 'discover'
export type SwipeDirection = 'left' | 'right'

export type ActivityTone = 'hot' | 'steady' | 'quiet'
export type CardMetric = 'videos' | 'joined' | 'tracked'
export type DiscoverPassAction = 'pass-only' | 'not-interested' | 'dont-recommend-channel'

export interface ChannelMatchSettings {
  cardMetric: CardMetric
  inactivityDays: number
  reducedMotion: boolean
  discoverPassAction: DiscoverPassAction
}

export interface SwipeIntent {
  requestId: number
  channelId: string
  mode: DeckMode
  direction: SwipeDirection
}

export interface OnboardingState {
  version: number
  disclosureAcceptedAt?: number
  walkthroughComplete: boolean
  hintsSeen: boolean
}

export interface CollectionPreferences {
  enabled: boolean
  pausedAt?: number
}

export interface VideoPreview {
  id: string
  title: string
  thumbnailUrl: string
  publishedAt: string
  publishedLabel?: string
  url: string
}

export interface ChannelCandidate {
  channelId: string
  title: string
  description: string
  avatarUrl: string
  bannerUrl?: string
  subscriberCount: number | null
  subscriberLabel?: string
  videoCount: number | null
  videoCountLabel?: string
  joinedLabel?: string
  channelUrl: string
  videos: VideoPreview[]
  activityLabel: string
  activityTone: ActivityTone
  lastSeenAt: number
  firstSeenAt: number
  discoverySourceVideoId?: string
  discoverySourcePageUrl?: string
}

export interface ObservedChannel {
  key: string
  channelId?: string
  handle?: string
  title: string
  channelUrl: string
  avatarUrl?: string
  bannerUrl?: string
  description?: string
  subscriberCount?: number
  subscriberLabel?: string
  videoCount?: number
  videoCountLabel?: string
  joinedLabel?: string
  recentVideos?: VideoPreview[]
  lastSeenAt: number
  firstSeenAt?: number
  discoverySourceVideoId?: string
  discoverySourcePageUrl?: string
}

export interface ChannelActionResult {
  success: boolean
  alreadyApplied?: boolean
  manualTabOpened?: boolean
  channelUnavailable?: boolean
  message?: string
}

export interface DiscoverFeedbackResult extends ChannelActionResult {
  sourceFound?: boolean
}

export interface CollectorStatus {
  lastScanAt: number
  path: string
  channelLinksFound: number
  candidatesFound: number
}

export interface ChannelFeedResult {
  success: boolean
  videos: VideoPreview[]
  channelId?: string
  description?: string
  subscriberLabel?: string
  videoCountLabel?: string
  joinedLabel?: string
  channelUnavailable?: boolean
  message?: string
}

export interface ToastMessage {
  id: number
  message: string
  actionLabel?: string
  onAction?: () => void
}
