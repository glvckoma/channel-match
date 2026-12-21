import { Check, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CardMetric, ChannelCandidate, CollectorStatus, DeckMode, SwipeDirection, SwipeIntent, VideoPreview } from '../types/youtube'
import { ChannelCard } from './ChannelCard'
import { VideoPlayerModal } from './VideoPlayerModal'

interface SwipeDeckProps {
  channels: ChannelCandidate[]
  mode: DeckMode
  onDecision: (decision: SwipeDirection) => void | Promise<void>
  onReset: () => void
  hasCollectedChannels: boolean
  collectorStatus: CollectorStatus | null
  cardMetric: CardMetric
  reducedMotion: boolean
  showCoachMarks?: boolean
  onDismissCoachMarks?: () => void
}

export function SwipeDeck({
  channels,
  mode,
  onDecision,
  onReset,
  hasCollectedChannels,
  collectorStatus,
  cardMetric,
  reducedMotion,
  showCoachMarks = false,
  onDismissCoachMarks,
}: SwipeDeckProps) {
  const [selectedVideo, setSelectedVideo] = useState<VideoPreview | null>(null)
  const [pendingIntent, setPendingIntent] = useState<SwipeIntent | null>(null)
  const [actionPending, setActionPending] = useState(false)
  const nextRequestId = useRef(1)
  const completedRequests = useRef(new Set<number>())
  const intentPending = useRef(false)
  const actionPendingRef = useRef(false)
  const activeIntent = useRef<SwipeIntent | null>(null)
  const previousMode = useRef(mode)

  const requestDecision = useCallback((direction: SwipeDirection) => {
    const channel = channels[0]
    if (!channel || pendingIntent || intentPending.current || actionPendingRef.current) return false
    intentPending.current = true
    const intent = {
      requestId: nextRequestId.current++,
      channelId: channel.channelId,
      mode,
      direction,
    }
    activeIntent.current = intent
    setPendingIntent(intent)
    return true
  }, [channels, mode, pendingIntent])

  const completeIntent = useCallback(async (intent: SwipeIntent) => {
    if (
      completedRequests.current.has(intent.requestId) ||
      activeIntent.current?.requestId !== intent.requestId
    ) return
    completedRequests.current.add(intent.requestId)
    activeIntent.current = null
    actionPendingRef.current = true
    setActionPending(true)
    setPendingIntent(null)
    onDismissCoachMarks?.()
    try {
      await onDecision(intent.direction)
    } catch {
      return
    } finally {
      intentPending.current = false
      actionPendingRef.current = false
      setActionPending(false)
    }
  }, [onDecision, onDismissCoachMarks])

  useEffect(() => {
    if (previousMode.current === mode) return
    previousMode.current = mode
    intentPending.current = false
    activeIntent.current = null
    setPendingIntent(null)
  }, [mode])

  useEffect(() => {
    if (!pendingIntent || pendingIntent.channelId === channels[0]?.channelId) return
    intentPending.current = false
    activeIntent.current = null
    setPendingIntent(null)
  }, [channels, pendingIntent])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.matches('input, textarea, select, button')) return
      if (selectedVideo || pendingIntent || event.repeat) return
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        requestDecision('left')
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        requestDecision('right')
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [pendingIntent, requestDecision, selectedVideo])

  if (channels.length === 0) {
    const isUnseeded = !hasCollectedChannels
    return (
      <div className="deck-empty">
        <div className="empty-orbit">
          <span className="empty-orbit-dot" />
          <Check size={34} strokeWidth={2.5} />
        </div>
        <h2>{isUnseeded ? `Find channels for ${mode === 'matches' ? 'Subscriptions' : 'Discover'}` : "You're all caught up"}</h2>
        <p>
          {isUnseeded
            ? collectorStatus?.candidatesFound === 0
              ? 'Channel Match reached YouTube, but no channels were visible yet. Scroll the page, then refresh channels.'
              : mode === 'matches'
                ? 'Open or reload YouTube Subscriptions, then scroll through the channels you want to review.'
                : 'Open or reload YouTube Home, then scroll through the channels you want to discover.'
            : actionPending
              ? 'Finishing your YouTube choice...'
              : mode === 'matches'
              ? 'Every saved subscription has been reviewed.'
              : "You've reviewed every channel found on your home page."}
        </p>
        {isUnseeded ? (
          <a className="primary-button" href={mode === 'matches' ? 'https://www.youtube.com/feed/subscriptions' : 'https://www.youtube.com/'} target="_blank" rel="noreferrer">
            {mode === 'matches' ? 'Open Subscriptions' : 'Open YouTube Home'}
          </a>
        ) : (
          <button type="button" className="secondary-button" onClick={onReset} disabled={actionPending}>
            <RotateCcw size={16} />
            Review again
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="deck-wrap">
      {showCoachMarks && (
        <div className="coach-mark" role="status">
          <strong>Try your first swipe</strong>
          <span>Drag the card, use the buttons, or press the left and right arrow keys.</span>
          <button type="button" onClick={onDismissCoachMarks}>Got it</button>
        </div>
      )}
      <div className="card-stack">
        {[...channels.slice(0, 3)].reverse().map((channel, reversedIndex, visible) => {
          const depth = visible.length - reversedIndex - 1
          return (
            <ChannelCard
              key={channel.channelId}
              channel={channel}
              mode={mode}
              depth={depth}
              interactive={depth === 0}
              inputDisabled={Boolean(pendingIntent) || actionPending}
              onRequestDecision={requestDecision}
              onIntentComplete={completeIntent}
              onPlayVideo={setSelectedVideo}
              cardMetric={cardMetric}
              decisionIntent={depth === 0 ? pendingIntent : null}
              reducedMotion={reducedMotion}
            />
          )
        })}
      </div>

      <div className="swipe-actions">
        <div className="action-tray action-tray-left">
          <button
            type="button"
            className="swipe-button swipe-button-pass"
            onClick={() => requestDecision('left')}
            aria-label={mode === 'matches' ? 'Unsubscribe' : 'Pass'}
            disabled={Boolean(pendingIntent) || actionPending}
          >
            <X size={29} strokeWidth={2.4} />
          </button>
          <div className="action-copy action-copy-left">
            <strong>{mode === 'matches' ? 'Unsubscribe' : 'Pass'}</strong>
            <span>Left arrow</span>
          </div>
        </div>
        <div className="action-tray action-tray-right">
          <div className="action-copy action-copy-right">
            <strong>{mode === 'matches' ? 'Keep' : 'Subscribe'}</strong>
            <span>Right arrow</span>
          </div>
          <button
            type="button"
            className="swipe-button swipe-button-keep"
            onClick={() => requestDecision('right')}
            aria-label={mode === 'matches' ? 'Keep subscription' : 'Subscribe'}
            disabled={Boolean(pendingIntent) || actionPending}
          >
            <Check size={29} strokeWidth={2.6} />
          </button>
        </div>
      </div>

      {selectedVideo && <VideoPlayerModal video={selectedVideo} onClose={() => setSelectedVideo(null)} />}
    </div>
  )
}
