import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Clock3,
  ExternalLink,
  Flame,
  Play,
  Users,
  Video,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { CardMetric, ChannelCandidate, DeckMode, SwipeDirection, SwipeIntent } from '../types/youtube'
import { formatNumber, formatRelativeDate, formatShortDate, truncate } from '../lib/format'
import { openExternal } from '../lib/browser'

interface ChannelCardProps {
  channel: ChannelCandidate
  mode: DeckMode
  onRequestDecision: (decision: SwipeDirection) => boolean
  onIntentComplete: (intent: SwipeIntent) => void
  interactive?: boolean
  inputDisabled?: boolean
  depth?: number
  onPlayVideo: (video: ChannelCandidate['videos'][number]) => void
  cardMetric: CardMetric
  decisionIntent?: SwipeIntent | null
  reducedMotion: boolean
}

export function ChannelCard({
  channel,
  mode,
  onRequestDecision,
  onIntentComplete,
  interactive = true,
  inputDisabled = false,
  depth = 0,
  onPlayVideo,
  cardMetric,
  decisionIntent,
  reducedMotion,
}: ChannelCardProps) {
  const [videoIndex, setVideoIndex] = useState(0)
  const [offset, setOffset] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [isExiting, setIsExiting] = useState(false)
  const startX = useRef(0)
  const activePointer = useRef<number | null>(null)
  const exitTimer = useRef<number | undefined>(undefined)
  const exitStarted = useRef(false)
  const exitRequestId = useRef<number | undefined>(undefined)

  useEffect(() => {
    window.clearTimeout(exitTimer.current)
    exitTimer.current = undefined
    setVideoIndex(0)
    setOffset(0)
    setIsExiting(false)
    exitStarted.current = false
    exitRequestId.current = undefined
  }, [channel.channelId, mode])

  useEffect(() => () => {
    window.clearTimeout(exitTimer.current)
    exitTimer.current = undefined
  }, [])

  const currentVideo = channel.videos[videoIndex]
  const imageUrl = currentVideo?.thumbnailUrl || channel.bannerUrl || channel.avatarUrl
  const rotation = offset / 26
  const decisionStrength = Math.min(Math.abs(offset) / 120, 1)
  const middleStat = cardMetric === 'joined'
    ? {
        icon: <CalendarDays size={17} />,
        value: channel.joinedLabel?.replace(/^Joined\s+/i, '') || 'Checking...',
        label: 'joined YouTube',
      }
    : cardMetric === 'tracked'
      ? {
          icon: <Clock3 size={17} />,
          value: formatRelativeDate(new Date(channel.firstSeenAt).toISOString()),
          label: 'first found',
        }
      : {
          icon: <Video size={17} />,
          value: channel.videoCountLabel || (channel.videoCount !== null
            ? formatNumber(channel.videoCount)
            : channel.videos.length
              ? `${channel.videos.length} recent`
              : 'Checking...'),
          label: channel.videoCountLabel || channel.videoCount !== null ? 'total videos' : 'recent videos',
        }

  const style = useMemo(
    () => ({
      '--card-offset': `${offset}px`,
      '--card-rotation': `${rotation}deg`,
      '--card-depth': depth,
      '--decision-opacity': decisionStrength,
    }) as React.CSSProperties,
    [depth, decisionStrength, offset, rotation],
  )

  const exit = useCallback((decision: SwipeDirection, intent: SwipeIntent) => {
    if (exitStarted.current && exitRequestId.current !== intent.requestId) return
    if (!exitStarted.current) {
      exitStarted.current = true
      exitRequestId.current = intent.requestId
      setIsExiting(true)
      const exitDistance = Math.max(window.innerWidth, 900)
      setOffset(decision === 'right' ? exitDistance : -exitDistance)
    }
    if (exitTimer.current !== undefined) return
    exitTimer.current = window.setTimeout(() => {
      exitTimer.current = undefined
      onIntentComplete(intent)
    },
      reducedMotion ? 20 : 230,
    )
  }, [interactive, onIntentComplete, reducedMotion])

  useEffect(() => {
    if (
      decisionIntent &&
      decisionIntent.channelId === channel.channelId &&
      decisionIntent.mode === mode
    ) exit(decisionIntent.direction, decisionIntent)
  }, [channel.channelId, decisionIntent, exit, mode])

  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!interactive || inputDisabled || (event.target as HTMLElement).closest('button, a')) return
    activePointer.current = event.pointerId
    startX.current = event.clientX
    setIsDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    if (activePointer.current !== event.pointerId) return
    setOffset(event.clientX - startX.current)
  }

  const handlePointerUp = (event: PointerEvent<HTMLElement>) => {
    if (activePointer.current !== event.pointerId) return
    activePointer.current = null
    setIsDragging(false)

    if (Math.abs(offset) > 110) {
      if (!onRequestDecision(offset > 0 ? 'right' : 'left')) setOffset(0)
      return
    }

    setOffset(0)
  }

  const moveVideo = (direction: -1 | 1) => {
    if (!channel.videos.length) return
    setVideoIndex((index) =>
      (index + direction + channel.videos.length) % channel.videos.length,
    )
  }

  const generatedDescription = [
    channel.joinedLabel ? `${channel.joinedLabel}.` : '',
    `${channel.activityLabel}.`,
    channel.videos.length
      ? `${channel.videos.length} recent upload${channel.videos.length === 1 ? '' : 's'} available to preview.`
      : 'Recent upload details are still being collected.',
  ].filter(Boolean).join(' ')
  const channelDescription = /^Open the channel on YouTube to learn more\.?$/i.test(channel.description)
    ? ''
    : channel.description

  return (
    <article
      className={`channel-card ${isDragging ? 'is-dragging' : ''} ${isExiting ? 'is-exiting' : ''}`}
      style={style}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      aria-label={`${channel.title} channel card`}
    >
      <div className="decision-stamp decision-stamp-left">PASS</div>
      <div className="decision-stamp decision-stamp-right">
        {mode === 'matches' ? 'KEEP' : 'SUBSCRIBE'}
      </div>

      <div className="card-media">
        {imageUrl ? (
          <img src={imageUrl} alt="" draggable={false} />
        ) : (
          <div className="media-placeholder">
            <Play size={44} fill="currentColor" />
          </div>
        )}
        <div className="media-shade" />

        {currentVideo && (
          <button
            type="button"
            className="media-play-button"
            onClick={() => onPlayVideo(currentVideo)}
            aria-label={`Play ${currentVideo.title}`}
          >
            <Play size={26} fill="currentColor" />
          </button>
        )}

        {channel.videos.length > 1 && (
          <>
            <button
              type="button"
              className="media-arrow media-arrow-left"
              aria-label="Previous recent video"
              onClick={() => moveVideo(-1)}
            >
              <ChevronLeft size={22} />
            </button>
            <button
              type="button"
              className="media-arrow media-arrow-right"
              aria-label="Next recent video"
              onClick={() => moveVideo(1)}
            >
              <ChevronRight size={22} />
            </button>
          </>
        )}

        <div className="media-topline">
          <span className={`activity-pill activity-${channel.activityTone}`}>
            <span />
            {channel.activityLabel}
          </span>
          {channel.videos.length > 0 && (
            <span className="gallery-count">
              {videoIndex + 1} / {channel.videos.length}
            </span>
          )}
        </div>

        {currentVideo && (
          <button
            className="video-caption"
            type="button"
            onClick={() => onPlayVideo(currentVideo)}
          >
            <span className="caption-play"><Play size={13} fill="currentColor" /></span>
            <span>
              <strong>{truncate(currentVideo.title, 64)}</strong>
              <small>{formatRelativeDate(currentVideo.publishedAt)}</small>
            </span>
            <ExternalLink size={14} />
          </button>
        )}
      </div>

      <div className="card-details">
        <div className="channel-heading">
          <button
            type="button"
            className="channel-avatar"
            onClick={() => openExternal(channel.channelUrl)}
            aria-label={`Open ${channel.title} on YouTube`}
          >
            {channel.avatarUrl ? <img src={channel.avatarUrl} alt="" /> : <Play size={20} />}
          </button>
          <div>
            <button
              type="button"
              className="channel-title"
              onClick={() => openExternal(channel.channelUrl)}
            >
              <span>{channel.title}</span>
              <ExternalLink size={14} />
            </button>
            <p>
              {mode === 'matches'
                ? `First found on this device ${formatShortDate(channel.firstSeenAt)}`
                : `Found ${formatRelativeDate(new Date(channel.lastSeenAt).toISOString())}`}
            </p>
          </div>
        </div>

        <p className="channel-description">
          {truncate(channelDescription || generatedDescription, 180)}
        </p>

        <div className="channel-stats">
          <div>
            <Users size={17} />
            <span>
              <strong>{channel.subscriberLabel || formatNumber(channel.subscriberCount)}</strong>
              subscribers
            </span>
          </div>
          <div>
            {middleStat.icon}
            <span>
              <strong>{middleStat.value}</strong>
              {middleStat.label}
            </span>
          </div>
          <div>
            <Flame size={17} />
            <span>
              <strong>{channel.videos[0]?.publishedLabel || (channel.videos[0] ? formatRelativeDate(channel.videos[0].publishedAt) : 'Not seen')}</strong>
              last upload
            </span>
          </div>
        </div>
      </div>
    </article>
  )
}
