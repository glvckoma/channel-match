import type { ChannelCandidate, ObservedChannel, VideoPreview } from '../types/youtube'
import { isSameChannel } from './channel-identity'
import { formatRelativeDate, getActivity } from './format'

const cleanStoredTitle = (observed: ObservedChannel) => {
  let title = observed.title.replace(/\s+/g, ' ').trim()
  if (observed.handle && title.includes(observed.handle)) {
    title = title.split(observed.handle)[0].trim()
  }
  const words = title.split(' ')
  if (words.length % 2 === 0) {
    const middle = words.length / 2
    if (words.slice(0, middle).join(' ').toLowerCase() === words.slice(middle).join(' ').toLowerCase()) {
      title = words.slice(0, middle).join(' ')
    }
  }
  return title.slice(0, 120)
}

export const toChannelCandidate = (observed: ObservedChannel): ChannelCandidate => {
  const videos = observed.recentVideos || []
  const activity = videos.length
    ? getActivity(videos)
    : {
        label: `Seen ${formatRelativeDate(new Date(observed.lastSeenAt).toISOString())}`,
        tone: 'quiet' as const,
      }

  return {
    channelId: observed.channelId || observed.key,
    title: cleanStoredTitle(observed),
    description: observed.description || '',
    avatarUrl: observed.avatarUrl || '',
    bannerUrl: observed.bannerUrl,
    subscriberCount: observed.subscriberCount ?? null,
    subscriberLabel: observed.subscriberLabel?.replace(/\s+subscribers?.*$/i, ''),
    videoCount: observed.videoCount ?? null,
    videoCountLabel: observed.videoCountLabel?.replace(/\s+videos?.*$/i, ''),
    joinedLabel: observed.joinedLabel,
    channelUrl: observed.channelUrl,
    videos,
    activityLabel: activity.label,
    activityTone: activity.tone,
    lastSeenAt: observed.lastSeenAt,
    firstSeenAt: observed.firstSeenAt || observed.lastSeenAt,
    discoverySourceVideoId: observed.discoverySourceVideoId,
    discoverySourcePageUrl: observed.discoverySourcePageUrl,
  }
}

export const withRecentVideos = (
  channel: ChannelCandidate,
  videos: VideoPreview[],
): ChannelCandidate => {
  const recentVideos = videos.slice(0, 10)
  const activity = recentVideos.length
    ? getActivity(recentVideos)
    : { label: channel.activityLabel, tone: channel.activityTone }
  return {
    ...channel,
    videos: recentVideos,
    activityLabel: activity.label,
    activityTone: activity.tone,
  }
}

export const mergeLocalCandidates = (channels: ObservedChannel[]) => {
  const candidates = channels
    .filter((channel) => channel.key && channel.title && channel.channelUrl)
    .map(toChannelCandidate)

  return candidates.reduce<ChannelCandidate[]>((unique, candidate) => {
    const duplicateIndex = unique.findIndex((existing) => isSameChannel(existing, candidate))
    if (duplicateIndex < 0) {
      unique.push(candidate)
      return unique
    }

    const existing = unique[duplicateIndex]
    const newest = existing.lastSeenAt >= candidate.lastSeenAt ? existing : candidate
    const canonical = [existing, candidate].find(({ channelId }) => /^UC[\w-]{20,}$/i.test(channelId))
    const handleIdentity = [existing, candidate].find(({ channelUrl }) => /youtube\.com\/@/i.test(channelUrl))
    const videos = [...newest.videos, ...existing.videos, ...candidate.videos]
      .filter((video, index, all) => all.findIndex(({ id }) => id === video.id) === index)
    unique[duplicateIndex] = withRecentVideos({
      ...newest,
      channelId: canonical?.channelId || newest.channelId,
      channelUrl: handleIdentity?.channelUrl || canonical?.channelUrl || newest.channelUrl,
      firstSeenAt: Math.min(existing.firstSeenAt, candidate.firstSeenAt),
      lastSeenAt: Math.max(existing.lastSeenAt, candidate.lastSeenAt),
      discoverySourceVideoId: newest.discoverySourceVideoId || existing.discoverySourceVideoId || candidate.discoverySourceVideoId,
      discoverySourcePageUrl: newest.discoverySourcePageUrl || existing.discoverySourcePageUrl || candidate.discoverySourcePageUrl,
    }, videos)
    return unique
  }, [])
}
