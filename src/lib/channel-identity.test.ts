import { describe, expect, it } from 'vitest'
import { getChannelReviewKeys, isSameChannel } from './channel-identity'

describe('channel identity', () => {
  it('recognizes a handle and canonical observation using the channel avatar', () => {
    expect(isSameChannel(
      {
        channelId: '@channel',
        title: 'Local Channel',
        channelUrl: 'https://www.youtube.com/@channel',
        avatarUrl: 'https://yt3.ggpht.com/example=s88-c-k-c0x00ffffff-no-rj',
      },
      {
        channelId: 'UC1234567890123456789012',
        title: 'Local Channel',
        channelUrl: 'https://www.youtube.com/channel/UC1234567890123456789012',
        avatarUrl: 'https://yt3.ggpht.com/example=s160-c-k-c0x00ffffff-no-rj',
      },
    )).toBe(true)
  })

  it('creates review keys that survive URL identity changes', () => {
    const keys = getChannelReviewKeys({
      channelId: 'UC1234567890123456789012',
      title: 'Local Channel',
      channelUrl: 'https://www.youtube.com/@channel/videos',
      avatarUrl: 'https://yt3.ggpht.com/example=s88-c-k-c0x00ffffff-no-rj',
    })

    expect(keys).toContain('@channel')
    expect(keys).toContain('UC1234567890123456789012')
    expect(keys).toContain('handle:@channel')
    expect(keys).toContain('path:/@channel')
    expect(keys.some((key) => key.startsWith('fingerprint:'))).toBe(true)
  })
})
