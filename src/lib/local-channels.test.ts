import { describe, expect, it } from 'vitest'
import { mergeLocalCandidates, toChannelCandidate, withRecentVideos } from './local-channels'

describe('local channel normalization', () => {
  it('turns observed DOM data into a deck candidate', () => {
    const candidate = toChannelCandidate({
      key: '@channel',
      handle: '@channel',
      title: 'Local Channel',
      channelUrl: 'https://www.youtube.com/@channel',
      subscriberCount: 1200,
      subscriberLabel: '1.2K subscribers',
      videoCount: 42,
      discoverySourceVideoId: 'video-1',
      discoverySourcePageUrl: 'https://www.youtube.com/',
      lastSeenAt: 1,
      recentVideos: [{
        id: 'video-1',
        title: 'Recent video',
        thumbnailUrl: 'https://i.ytimg.com/example.jpg',
        publishedAt: new Date().toISOString(),
        publishedLabel: '1 day ago',
        url: 'https://www.youtube.com/watch?v=video-1',
      }],
    })

    expect(candidate).toMatchObject({
      channelId: '@channel',
      title: 'Local Channel',
      subscriberCount: 1200,
      videoCount: 42,
      activityLabel: 'Posts every few days',
      lastSeenAt: 1,
      firstSeenAt: 1,
      discoverySourceVideoId: 'video-1',
      discoverySourcePageUrl: 'https://www.youtube.com/',
    })
  })

  it('drops duplicate or incomplete observations', () => {
    const valid = {
      key: '@channel',
      title: 'Local Channel',
      channelUrl: 'https://www.youtube.com/@channel',
      lastSeenAt: 1,
    }
    expect(mergeLocalCandidates([valid, valid, { ...valid, key: '' }])).toHaveLength(1)
  })

  it('merges handle and canonical observations for the same channel', () => {
    const canonicalId = 'UC1234567890123456789012'
    const candidates = mergeLocalCandidates([
      {
        key: '@channel',
        handle: '@channel',
        title: 'Local Channel',
        channelUrl: 'https://www.youtube.com/@channel',
        avatarUrl: 'https://yt3.ggpht.com/example=s88-c-k-c0x00ffffff-no-rj',
        lastSeenAt: 2,
        firstSeenAt: 1,
      },
      {
        key: canonicalId,
        channelId: canonicalId,
        title: 'Local Channel',
        channelUrl: `https://www.youtube.com/channel/${canonicalId}`,
        avatarUrl: 'https://yt3.ggpht.com/example=s160-c-k-c0x00ffffff-no-rj',
        lastSeenAt: 3,
        firstSeenAt: 2,
      },
    ])

    expect(candidates).toHaveLength(1)
    expect(candidates[0]).toMatchObject({ channelId: canonicalId, firstSeenAt: 1, lastSeenAt: 3 })
  })

  it('cleans duplicated channel headers and limits feeds to ten videos', () => {
    const candidate = toChannelCandidate({
      key: '@censor',
      handle: '@Censor',
      title: 'Censor Censor @Censor · 2.4M subscribers My channel description',
      channelUrl: 'https://www.youtube.com/@Censor',
      lastSeenAt: Date.now(),
    })
    const videos = Array.from({ length: 12 }, (_, index) => ({
      id: String(index),
      title: `Video ${index}`,
      thumbnailUrl: '',
      publishedAt: new Date(Date.now() - index * 86_400_000).toISOString(),
      url: `https://www.youtube.com/watch?v=${index}`,
    }))

    expect(candidate.title).toBe('Censor')
    expect(withRecentVideos(candidate, videos).videos).toHaveLength(10)
  })
})
