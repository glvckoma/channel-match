interface ChannelIdentity {
  channelId?: string
  key?: string
  handle?: string
  channelUrl?: string
  title?: string
  avatarUrl?: string
}

const normalize = (value?: string) => value?.replace(/\s+/g, ' ').trim().toLowerCase() || ''

const canonicalIds = (channel: ChannelIdentity) =>
  [channel.channelId, channel.key]
    .filter((value): value is string => /^UC[\w-]{20,}$/i.test(value || ''))
    .map((value) => value.toLowerCase())

const normalizedChannelPath = (channel: ChannelIdentity) => {
  if (!channel.channelUrl) return ''
  try {
    return decodeURIComponent(new URL(channel.channelUrl).pathname)
      .replace(/\/(?:about|featured|shorts|streams|videos)\/?$/i, '')
      .replace(/\/+$/, '')
      .toLowerCase()
  } catch {
    return channel.channelUrl.replace(/\/+$/, '').toLowerCase()
  }
}

const normalizedHandle = (channel: ChannelIdentity) => {
  const direct = [channel.handle, channel.channelId, channel.key]
    .find((value) => value?.startsWith('@'))
  if (direct) return normalize(direct)
  return normalizedChannelPath(channel).match(/^\/(@[^/]+)/)?.[1] || ''
}

const normalizedAvatar = (channel: ChannelIdentity) => {
  if (!channel.avatarUrl) return ''
  try {
    const url = new URL(channel.avatarUrl)
    return url.pathname.replace(/=s\d+.*$/i, '').toLowerCase()
  } catch {
    return channel.avatarUrl.replace(/=s\d+.*$/i, '').toLowerCase()
  }
}

const channelFingerprint = (channel: ChannelIdentity) => {
  const title = normalize(channel.title)
  const avatar = normalizedAvatar(channel)
  return title && avatar ? `${title}|${avatar}` : ''
}

export const isSameChannel = (left: ChannelIdentity, right: ChannelIdentity) => {
  const leftIds = canonicalIds(left)
  const rightIds = canonicalIds(right)
  if (leftIds.some((id) => rightIds.includes(id))) return true
  if (leftIds.length && rightIds.length) return false

  const leftHandle = normalizedHandle(left)
  const rightHandle = normalizedHandle(right)
  if (leftHandle && leftHandle === rightHandle) return true

  const leftPath = normalizedChannelPath(left)
  const rightPath = normalizedChannelPath(right)
  if (leftPath && leftPath === rightPath) return true

  const leftFingerprint = channelFingerprint(left)
  return Boolean(leftFingerprint && leftFingerprint === channelFingerprint(right))
}

export const getChannelReviewKeys = (channel: ChannelIdentity) => {
  const handle = normalizedHandle(channel)
  const values = [
    channel.channelId,
    handle,
    ...canonicalIds(channel).map((id) => `id:${id}`),
    handle && `handle:${handle}`,
    normalizedChannelPath(channel) && `path:${normalizedChannelPath(channel)}`,
    channelFingerprint(channel) && `fingerprint:${channelFingerprint(channel)}`,
  ].filter((value): value is string => Boolean(value))
  return [...new Set(values)]
}
