import { Compass, Heart, Play, RefreshCw, Settings as SettingsIcon, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Brand } from './components/Brand'
import { LoadingDeck } from './components/LoadingDeck'
import { OnboardingFlow } from './components/OnboardingFlow'
import { SettingsModal } from './components/SettingsModal'
import { SwipeDeck } from './components/SwipeDeck'
import { Toast } from './components/Toast'
import { demoDiscover, demoMatches } from './data/demo'
import { getChannelFeed, isExtensionEnvironment, openExternal, openSupportPage, runChannelAction, runDiscoverFeedback, scanOpenYouTubeTabs } from './lib/browser'
import { getChannelReviewKeys, isSameChannel } from './lib/channel-identity'
import { mergeLocalCandidates, withRecentVideos } from './lib/local-channels'
import {
  defaultSettings,
  clearChannelData,
  defaultCollectionPreferences,
  defaultOnboardingState,
  getCollectionPreferences,
  getObservedChannels,
  getObservedSubscriptions,
  getCollectorStatus,
  getReviewedChannelIds,
  getSettings,
  getOnboardingState,
  markChannelReviewed,
  resetReviewedChannels,
  removeObservedChannel,
  saveRecentVideos,
  saveCollectionPreferences,
  saveOnboardingState,
  saveSettings,
  unmarkChannelReviewed,
} from './lib/storage'
import type { ChannelCandidate, ChannelFeedResult, ChannelMatchSettings, CollectionPreferences, CollectorStatus, DeckMode, OnboardingState, ToastMessage } from './types/youtube'

type Decks = Record<DeckMode, ChannelCandidate[]>
type CollectionState = Record<DeckMode, boolean>

const emptyDecks: Decks = { matches: [], discover: [] }
const emptyCollectionState: CollectionState = { matches: false, discover: false }

function App() {
  const [mode, setMode] = useState<DeckMode>('matches')
  const [decks, setDecks] = useState<Decks>(emptyDecks)
  const [sourceDecks, setSourceDecks] = useState<Decks>(emptyDecks)
  const [hasCollected, setHasCollected] = useState<CollectionState>(emptyCollectionState)
  const [collectorStatus, setCollectorStatus] = useState<Record<DeckMode, CollectorStatus | null>>({ matches: null, discover: null })
  const [loadingDecks, setLoadingDecks] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [settings, setSettings] = useState<ChannelMatchSettings>(defaultSettings)
  const [onboarding, setOnboarding] = useState<OnboardingState>(defaultOnboardingState)
  const [collectionPreferences, setCollectionPreferences] = useState<CollectionPreferences>(defaultCollectionPreferences)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [appReady, setAppReady] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [automationProgress, setAutomationProgress] = useState({ running: false, completed: 0, total: 0 })
  const [metadataProgress, setMetadataProgress] = useState({ running: false, completed: 0, total: 0 })
  const toastTimer = useRef<number | undefined>(undefined)
  const decisionLocked = useRef(false)
  const bulkLocked = useRef(false)
  const feedRequests = useRef(new Set<string>())
  const deckRevision = useRef(0)

  const showToast = useCallback((message: Omit<ToastMessage, 'id'>) => {
    window.clearTimeout(toastTimer.current)
    setToast({ ...message, id: Date.now() })
    toastTimer.current = window.setTimeout(() => setToast(null), 5200)
  }, [])

  const removeChannelLocally = useCallback(async (
    deckMode: DeckMode,
    channel: ChannelCandidate,
  ) => {
    deckRevision.current += 1
    const discard = (items: ChannelCandidate[]) => items.filter((item) => !isSameChannel(item, channel))
    setDecks((current) => ({ ...current, [deckMode]: discard(current[deckMode]) }))
    setSourceDecks((current) => ({ ...current, [deckMode]: discard(current[deckMode]) }))
    await removeObservedChannel(deckMode, channel)
  }, [])

  const discardUnavailableChannel = useCallback(async (
    deckMode: DeckMode,
    channel: ChannelCandidate,
  ) => {
    await removeChannelLocally(deckMode, channel)
    showToast({ message: `Removed unavailable channel ${channel.title}` })
  }, [removeChannelLocally, showToast])

  const applyChannelFeed = useCallback(async (
    deckMode: DeckMode,
    channel: ChannelCandidate,
    result: ChannelFeedResult,
  ) => {
    const update = (items: ChannelCandidate[]) => items.map((item) =>
      isSameChannel(item, channel)
        ? withRecentVideos({
            ...item,
            channelId: result.channelId || item.channelId,
            description: result.description || item.description,
            subscriberLabel: result.subscriberLabel?.replace(/\s+subscribers?.*$/i, '') || item.subscriberLabel,
            joinedLabel: result.joinedLabel || item.joinedLabel,
            videoCountLabel: result.videoCountLabel?.replace(/\s+videos?.*$/i, '') || item.videoCountLabel,
          }, result.videos)
        : item,
    )
    setDecks((current) => ({ ...current, [deckMode]: update(current[deckMode]) }))
    setSourceDecks((current) => ({ ...current, [deckMode]: update(current[deckMode]) }))
    await saveRecentVideos(deckMode, channel.channelId, channel.channelUrl, result.videos, result)
  }, [])

  const updateSettings = useCallback((next: ChannelMatchSettings) => {
    setSettings(next)
    saveSettings(next).catch((caught) => {
      setError(caught instanceof Error ? caught.message : 'Could not save settings.')
    })
  }, [])

  const loadDecks = useCallback(async (showLoading = true, expectedRevision = deckRevision.current) => {
    if (showLoading) setLoadingDecks(true)
    setError('')
    try {
      if (!isExtensionEnvironment()) {
        if (expectedRevision !== deckRevision.current) return
        setDecks({ matches: demoMatches, discover: demoDiscover })
        setSourceDecks({ matches: demoMatches, discover: demoDiscover })
        setHasCollected({ matches: true, discover: true })
        return
      }

      const [observedMatches, observedDiscover, reviewedMatches, reviewedDiscover, matchesStatus, discoverStatus] = await Promise.all([
        getObservedSubscriptions(),
        getObservedChannels(),
        getReviewedChannelIds('matches'),
        getReviewedChannelIds('discover'),
        getCollectorStatus('matches'),
        getCollectorStatus('discover'),
      ])
      const matches = mergeLocalCandidates(observedMatches)
      const discover = mergeLocalCandidates(observedDiscover).filter(
        (channel) => !matches.some((subscription) => isSameChannel(channel, subscription)),
      )
      const sources = { matches, discover }

      if (expectedRevision !== deckRevision.current) return
      setSourceDecks(sources)
      setDecks({
        matches: matches.filter((channel) => !getChannelReviewKeys(channel).some((key) => reviewedMatches.has(key))),
        discover: discover.filter((channel) => !getChannelReviewKeys(channel).some((key) => reviewedDiscover.has(key))),
      })
      setHasCollected({
        matches: observedMatches.length > 0,
        discover: observedDiscover.length > 0,
      })
      setCollectorStatus({ matches: matchesStatus, discover: discoverStatus })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read locally collected channels.')
    } finally {
      if (showLoading) setLoadingDecks(false)
    }
  }, [])

  const refreshDecks = useCallback(async () => {
    const expectedRevision = deckRevision.current
    setError('')
    feedRequests.current.clear()
    try {
      const scanResult = collectionPreferences.enabled
        ? await scanOpenYouTubeTabs()
        : { tabsFound: 0, tabsScanned: 0 }
      if (scanResult.tabsFound > 0) await new Promise((resolve) => window.setTimeout(resolve, 1_050))
      await loadDecks(false, expectedRevision)
      if (scanResult.message) setError(scanResult.message)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not refresh open YouTube tabs.')
      await loadDecks(false, expectedRevision)
    }
  }, [collectionPreferences.enabled, loadDecks])

  useEffect(() => {
    const start = async () => {
      try {
        const [savedSettings, savedOnboarding, savedCollection] = await Promise.all([
          getSettings(),
          getOnboardingState(),
          getCollectionPreferences(),
        ])
        setSettings(savedSettings)
        setOnboarding(savedOnboarding)
        setCollectionPreferences(savedCollection)
        setShowOnboarding(
          savedOnboarding.version !== defaultOnboardingState.version ||
          !savedOnboarding.disclosureAcceptedAt ||
          !savedOnboarding.walkthroughComplete,
        )
        if (savedCollection.enabled && savedOnboarding.disclosureAcceptedAt) {
          const scanResult = await scanOpenYouTubeTabs()
          if (scanResult.tabsFound > 0) await new Promise((resolve) => window.setTimeout(resolve, 1_050))
        }
        await loadDecks(false)
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not start Channel Match.')
      } finally {
        setLoadingDecks(false)
        setAppReady(true)
      }
    }
    start()
    return () => window.clearTimeout(toastTimer.current)
  }, [loadDecks])

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', settings.reducedMotion)
    return () => document.documentElement.classList.remove('reduce-motion')
  }, [settings.reducedMotion])

  useEffect(() => {
    if (!collectionPreferences.enabled || !onboarding.disclosureAcceptedAt) return
    const candidates = decks[mode].slice(0, 3).filter((channel) => {
      const requestKey = `${mode}:${channel.channelId}`
      return !feedRequests.current.has(requestKey)
    })

    for (const channel of candidates) {
      const requestKey = `${mode}:${channel.channelId}`
      feedRequests.current.add(requestKey)
      const enrichChannel = async () => {
        let result = await getChannelFeed(channel.channelUrl, channel.channelId)
        if (result.channelUnavailable) {
          await discardUnavailableChannel(mode, channel)
          return
        }
        if (!result.success) {
          await new Promise((resolve) => window.setTimeout(resolve, 700))
          result = await getChannelFeed(channel.channelUrl, channel.channelId)
        }
        if (result.channelUnavailable) {
          await discardUnavailableChannel(mode, channel)
          return
        }
        if (!result.success) {
          feedRequests.current.delete(requestKey)
          return
        }

        try {
          await applyChannelFeed(mode, channel, result)
        } catch {
          feedRequests.current.delete(requestKey)
        }
      }
      enrichChannel().catch(() => feedRequests.current.delete(requestKey))
    }
  }, [applyChannelFeed, collectionPreferences.enabled, decks, discardUnavailableChannel, mode, onboarding.disclosureAcceptedAt])

  const loadAllSubscriptionDetails = useCallback(async () => {
    if (bulkLocked.current) return
    if (!collectionPreferences.enabled) {
      setError('Resume YouTube collection before loading channel details.')
      return
    }
    const channels = sourceDecks.matches
    if (!channels.length) return

    bulkLocked.current = true
    setMetadataProgress({ running: true, completed: 0, total: channels.length })
    let cursor = 0
    let completed = 0
    let failed = 0

    const worker = async () => {
      while (cursor < channels.length) {
        const channel = channels[cursor]
        cursor += 1
        try {
          const result = await getChannelFeed(channel.channelUrl, channel.channelId)
          if (result.channelUnavailable) await removeChannelLocally('matches', channel)
          else if (result.success) await applyChannelFeed('matches', channel, result)
        } catch {
          failed += 1
        } finally {
          completed += 1
          setMetadataProgress({ running: true, completed, total: channels.length })
        }
      }
    }

    try {
      await Promise.all(Array.from({ length: Math.min(3, channels.length) }, worker))
      showToast({
        message: failed
          ? `Loaded details for ${channels.length - failed} of ${channels.length} subscriptions`
          : `Loaded details for ${channels.length} subscriptions`,
      })
    } finally {
      bulkLocked.current = false
      setMetadataProgress({ running: false, completed: channels.length, total: channels.length })
    }
  }, [applyChannelFeed, collectionPreferences.enabled, removeChannelLocally, showToast, sourceDecks.matches])

  const reviewInactiveSubscriptions = useCallback((channels: ChannelCandidate[]) => {
    if (!channels.length) return
    deckRevision.current += 1
    setDecks((current) => ({ ...current, matches: channels }))
    setMode('matches')
    setSettingsOpen(false)
  }, [])

  const automateInactiveSubscriptions = useCallback(async (channels: ChannelCandidate[]) => {
    if (!channels.length || bulkLocked.current) return
    const confirmed = window.confirm(
      `Unsubscribe from ${channels.length} inactive channel${channels.length === 1 ? '' : 's'}? Channel Match will open one active YouTube tab at a time.`,
    )
    if (!confirmed) return

    bulkLocked.current = true
    decisionLocked.current = true
    setAutomationProgress({ running: true, completed: 0, total: channels.length })
    let removed = 0
    let failed = 0
    let completed = 0

    try {
      for (const channel of channels) {
        try {
          const result = await runChannelAction(channel.channelUrl, 'unsubscribe', channel.channelId)
          if (result.channelUnavailable) {
            await removeChannelLocally('matches', channel)
            continue
          }
          if (!result.success) throw new Error(result.message)
          await removeChannelLocally('matches', channel)
          removed += 1
        } catch {
          failed += 1
        } finally {
          completed += 1
          setAutomationProgress({ running: true, completed, total: channels.length })
        }
      }
      showToast({ message: `Removed ${removed} inactive subscription${removed === 1 ? '' : 's'}` })
      if (failed) setError(`${failed} channel${failed === 1 ? '' : 's'} could not be unsubscribed.`)
    } finally {
      bulkLocked.current = false
      decisionLocked.current = false
      setAutomationProgress({ running: false, completed: channels.length, total: channels.length })
    }
  }, [removeChannelLocally, showToast])

  const restoreCard = useCallback((deckMode: DeckMode, channel: ChannelCandidate) => {
    deckRevision.current += 1
    setDecks((current) => ({
      ...current,
      [deckMode]: current[deckMode].some((item) => isSameChannel(item, channel))
        ? current[deckMode]
        : [channel, ...current[deckMode]],
    }))
  }, [])

  const decide = useCallback(
    async (decision: 'left' | 'right') => {
      const channel = decks[mode][0]
      if (!channel || decisionLocked.current) return

      decisionLocked.current = true
      deckRevision.current += 1
      setError('')
      setDecks((current) => ({ ...current, [mode]: current[mode].slice(1) }))
      const reviewKeys = getChannelReviewKeys(channel)

      try {
        if (mode === 'matches' && decision === 'left') {
          const result = await runChannelAction(channel.channelUrl, 'unsubscribe', channel.channelId)
          if (result.channelUnavailable) {
            await discardUnavailableChannel(mode, channel)
            return
          }
          if (!result.success) throw new Error(result.message || 'YouTube could not unsubscribe from this channel.')
          await markChannelReviewed(mode, reviewKeys)
          await removeChannelLocally('matches', channel)
          showToast({
            message: `Unsubscribed from ${channel.title}`,
            actionLabel: 'Undo',
            onAction: async () => {
              setToast(null)
              const undoResult = await runChannelAction(channel.channelUrl, 'subscribe', channel.channelId)
              if (!undoResult.success) {
                setError(undoResult.message || 'YouTube could not restore this subscription.')
                return
              }
              await unmarkChannelReviewed('matches', reviewKeys)
              setSourceDecks((current) => ({
                ...current,
                matches: current.matches.some((item) => isSameChannel(item, channel))
                  ? current.matches
                  : [channel, ...current.matches],
              }))
              restoreCard('matches', channel)
            },
          })
        } else if (mode === 'matches') {
          await markChannelReviewed(mode, reviewKeys)
          showToast({ message: `Keeping ${channel.title}` })
        } else if (decision === 'right') {
          const result = await runChannelAction(channel.channelUrl, 'subscribe', channel.channelId)
          if (result.channelUnavailable) {
            await discardUnavailableChannel(mode, channel)
            return
          }
          if (!result.success) throw new Error(result.message || 'YouTube could not subscribe to this channel.')
          await markChannelReviewed(mode, reviewKeys)
          await removeChannelLocally('discover', channel)
          showToast({
            message: `Subscribed to ${channel.title}`,
            actionLabel: 'Undo',
            onAction: async () => {
              setToast(null)
              const undoResult = await runChannelAction(channel.channelUrl, 'unsubscribe', channel.channelId)
              if (!undoResult.success) {
                setError(undoResult.message || 'YouTube could not undo this subscription.')
                return
              }
              await unmarkChannelReviewed('discover', reviewKeys)
              setSourceDecks((current) => ({
                ...current,
                discover: current.discover.some((item) => isSameChannel(item, channel))
                  ? current.discover
                  : [channel, ...current.discover],
              }))
              restoreCard('discover', channel)
            },
          })
        } else {
          if (settings.discoverPassAction !== 'pass-only') {
            const sourceVideoId = channel.discoverySourceVideoId || channel.videos[0]?.id
            if (!sourceVideoId) {
              throw new Error('The original YouTube recommendation is unavailable, so no feedback was sent.')
            }
            const feedback = await runDiscoverFeedback(
              sourceVideoId,
              settings.discoverPassAction,
              channel.discoverySourcePageUrl,
            )
            if (!feedback.success) {
              throw new Error(feedback.message || 'YouTube could not apply the recommendation feedback.')
            }
          }
          await markChannelReviewed(mode, reviewKeys)
          showToast({
            message: settings.discoverPassAction === 'not-interested'
              ? `Passed on ${channel.title}. Marked Not interested on YouTube.`
              : settings.discoverPassAction === 'dont-recommend-channel'
                ? `Passed on ${channel.title}. Sent Don't recommend channel to YouTube.`
                : `Passed on ${channel.title}`,
          })
        }
      } catch (caught) {
        await unmarkChannelReviewed(mode, reviewKeys)
        restoreCard(mode, channel)
        setError(caught instanceof Error ? caught.message : 'The YouTube action failed.')
      } finally {
        decisionLocked.current = false
      }
    },
    [decks, discardUnavailableChannel, mode, removeChannelLocally, restoreCard, settings.discoverPassAction, showToast],
  )

  const acceptLocalCollection = useCallback(async () => {
    const acceptedAt = onboarding.disclosureAcceptedAt || Date.now()
    const nextOnboarding = { ...onboarding, disclosureAcceptedAt: acceptedAt }
    const nextCollection = { enabled: true }
    await Promise.all([
      saveOnboardingState(nextOnboarding),
      saveCollectionPreferences(nextCollection),
    ])
    setOnboarding(nextOnboarding)
    setCollectionPreferences(nextCollection)
  }, [onboarding])

  const completeWalkthrough = useCallback(async () => {
    const saved = await getOnboardingState()
    const next = { ...saved, version: defaultOnboardingState.version, walkthroughComplete: true }
    await saveOnboardingState(next)
    setOnboarding(next)
    setShowOnboarding(false)
    const preferences = await getCollectionPreferences()
    if (preferences.enabled) {
      const scanResult = await scanOpenYouTubeTabs()
      if (scanResult.tabsFound > 0) await new Promise((resolve) => window.setTimeout(resolve, 1_050))
    }
    await loadDecks(false)
  }, [loadDecks])

  const dismissCoachMarks = useCallback(async () => {
    if (onboarding.hintsSeen) return
    const next = { ...onboarding, hintsSeen: true }
    setOnboarding(next)
    await saveOnboardingState(next)
  }, [onboarding])

  const toggleCollection = useCallback(async () => {
    const next: CollectionPreferences = collectionPreferences.enabled
      ? { enabled: false, pausedAt: Date.now() }
      : { enabled: true }
    await saveCollectionPreferences(next)
    setCollectionPreferences(next)
    if (next.enabled) {
      showToast({ message: 'YouTube collection resumed' })
      const scanResult = await scanOpenYouTubeTabs()
      if (scanResult.tabsFound > 0) await new Promise((resolve) => window.setTimeout(resolve, 1_050))
      await loadDecks(false)
    } else {
      showToast({ message: 'YouTube collection paused' })
    }
  }, [collectionPreferences.enabled, loadDecks, showToast])

  const clearLocalChannelData = useCallback(async () => {
    if (!window.confirm('Clear all saved channels and review history from this device? Collection will pause so open YouTube pages do not add them again.')) return
    const paused = { enabled: false, pausedAt: Date.now() }
    await Promise.all([clearChannelData(), saveCollectionPreferences(paused)])
    setCollectionPreferences(paused)
    deckRevision.current += 1
    feedRequests.current.clear()
    setDecks(emptyDecks)
    setSourceDecks(emptyDecks)
    setHasCollected(emptyCollectionState)
    setCollectorStatus({ matches: null, discover: null })
    showToast({ message: 'Saved channel information was cleared' })
  }, [showToast])

  const replayTutorial = useCallback(() => {
    setSettingsOpen(false)
    setShowOnboarding(true)
  }, [])

  const resetDeck = async () => {
    await resetReviewedChannels(mode)
    deckRevision.current += 1
    setDecks((current) => ({ ...current, [mode]: sourceDecks[mode] }))
  }

  const activeDeck = decks[mode]

  if (!appReady || (loadingDecks && !sourceDecks.matches.length && !sourceDecks.discover.length)) {
    return <LoadingScreen />
  }

  if (showOnboarding) {
    return (
      <OnboardingFlow
        state={onboarding}
        onAcceptCollection={acceptLocalCollection}
        onComplete={completeWalkthrough}
        onClose={onboarding.walkthroughComplete ? () => setShowOnboarding(false) : undefined}
      />
    )
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Channel sections">
          <button type="button" className={mode === 'matches' ? 'active' : ''} onClick={() => setMode('matches')}>
            <span><Heart size={19} fill={mode === 'matches' ? 'currentColor' : 'none'} />Subscriptions</span>
            <small>{decks.matches.length}</small>
          </button>
          <button type="button" className={mode === 'discover' ? 'active' : ''} onClick={() => setMode('discover')}>
            <span><Compass size={20} />Discover</span>
            <small>{decks.discover.length}</small>
          </button>
          <button type="button" onClick={() => setSettingsOpen(true)}>
            <span><SettingsIcon size={19} />Settings</span>
          </button>
        </nav>

        <div className="sidebar-tip">
          <Sparkles size={17} />
          <p><strong>Everything stays on this device</strong>Channel Match reads visible channel information from YouTube only while collection is on.</p>
        </div>

        <div className="sidebar-footer">
          <button type="button" onClick={refreshDecks}><RefreshCw size={16} />Refresh channels</button>
          <button type="button" onClick={() => openExternal(mode === 'matches' ? 'https://www.youtube.com/feed/subscriptions' : 'https://www.youtube.com/')}>
            <Play size={16} />Open YouTube
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="page-header">
          <div>
            <p className="eyebrow">{mode === 'matches' ? 'Subscription cleanup' : 'Fresh finds'}</p>
            <h1>{mode === 'matches' ? 'Review subscriptions' : 'Discover channels'}</h1>
            <p>{mode === 'matches' ? 'Swipe right to keep, left to unsubscribe.' : 'Channels collected from your YouTube home feed.'}</p>
          </div>
          <div className="header-progress"><strong>{activeDeck.length}</strong><span>channels left</span></div>
        </header>

        {error && (
          <div className="app-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')}>Dismiss</button>
          </div>
        )}

        {loadingDecks ? <LoadingDeck /> : (
          <SwipeDeck
            channels={activeDeck}
            mode={mode}
            onDecision={decide}
            onReset={resetDeck}
            hasCollectedChannels={hasCollected[mode]}
            collectorStatus={collectorStatus[mode]}
            cardMetric={settings.cardMetric}
            reducedMotion={settings.reducedMotion}
            showCoachMarks={!onboarding.hintsSeen}
            onDismissCoachMarks={dismissCoachMarks}
          />
        )}
      </main>

      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          collectionPreferences={collectionPreferences}
          subscriptions={sourceDecks.matches}
          automationProgress={automationProgress}
          detailsProgress={metadataProgress}
          onChange={updateSettings}
          onClose={() => setSettingsOpen(false)}
          onReviewInactive={reviewInactiveSubscriptions}
          onAutomate={automateInactiveSubscriptions}
          onLoadDetails={loadAllSubscriptionDetails}
          onToggleCollection={toggleCollection}
          onRefreshChannels={refreshDecks}
          onClearLocalData={clearLocalChannelData}
          onShowTutorial={replayTutorial}
          onOpenSupport={openSupportPage}
        />
      )}
    </div>
  )
}

function LoadingScreen() {
  return (
    <main className="splash-screen">
      <Brand />
      <div className="splash-loader"><span /><span /><span /></div>
      <p>Loading saved channels...</p>
    </main>
  )
}

export default App
