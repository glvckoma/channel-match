// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SettingsModal } from './SettingsModal'
import { demoMatches } from '../data/demo'

describe('SettingsModal', () => {
  afterEach(cleanup)

  it('connects display, collection, clearing, and tutorial controls', () => {
    const onChange = vi.fn()
    const onToggleCollection = vi.fn()
    const onClearLocalData = vi.fn()
    const onShowTutorial = vi.fn()
    const onOpenSupport = vi.fn()
    render(
      <SettingsModal
        settings={{ cardMetric: 'videos', inactivityDays: 365, reducedMotion: false, discoverPassAction: 'pass-only' }}
        collectionPreferences={{ enabled: true }}
        subscriptions={[]}
        automationProgress={{ running: false, completed: 0, total: 0 }}
        detailsProgress={{ running: false, completed: 0, total: 0 }}
        onChange={onChange}
        onClose={vi.fn()}
        onReviewInactive={vi.fn()}
        onAutomate={vi.fn()}
        onLoadDetails={vi.fn()}
        onToggleCollection={onToggleCollection}
        onRefreshChannels={vi.fn()}
        onClearLocalData={onClearLocalData}
        onShowTutorial={onShowTutorial}
        onOpenSupport={onOpenSupport}
      />,
    )

    expect(document.querySelector('.settings-content.custom-scrollbar')).toBeTruthy()

    fireEvent.click(screen.getByRole('checkbox', { name: /reduce motion/i }))
    fireEvent.click(screen.getByRole('radio', { name: /not interested/i }))
    fireEvent.click(screen.getByRole('button', { name: /pause collection/i }))
    fireEvent.click(screen.getByRole('button', { name: /clear local data/i }))
    fireEvent.click(screen.getByRole('button', { name: /show tutorial again/i }))
    fireEvent.click(screen.getByRole('button', { name: /support and troubleshooting/i }))

    expect(onChange).toHaveBeenCalledWith({ cardMetric: 'videos', inactivityDays: 365, reducedMotion: true, discoverPassAction: 'pass-only' })
    expect(onChange).toHaveBeenCalledWith({ cardMetric: 'videos', inactivityDays: 365, reducedMotion: false, discoverPassAction: 'not-interested' })
    expect(onToggleCollection).toHaveBeenCalledTimes(1)
    expect(onClearLocalData).toHaveBeenCalledTimes(1)
    expect(onShowTutorial).toHaveBeenCalledTimes(1)
    expect(onOpenSupport).toHaveBeenCalledTimes(1)
  })

  it('opens the inactive review and loads channel details', () => {
    const onReviewInactive = vi.fn()
    const onLoadDetails = vi.fn()
    const oldSubscription = {
      ...demoMatches[0],
      videos: [{ ...demoMatches[0].videos[0], publishedAt: '2020-01-01T00:00:00.000Z' }],
    }
    render(
      <SettingsModal
        settings={{ cardMetric: 'videos', inactivityDays: 365, reducedMotion: false, discoverPassAction: 'pass-only' }}
        collectionPreferences={{ enabled: true }}
        subscriptions={[oldSubscription]}
        automationProgress={{ running: false, completed: 0, total: 0 }}
        detailsProgress={{ running: false, completed: 0, total: 0 }}
        onChange={vi.fn()}
        onClose={vi.fn()}
        onReviewInactive={onReviewInactive}
        onAutomate={vi.fn()}
        onLoadDetails={onLoadDetails}
        onToggleCollection={vi.fn()}
        onRefreshChannels={vi.fn()}
        onClearLocalData={vi.fn()}
        onShowTutorial={vi.fn()}
        onOpenSupport={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /review inactive channels/i }))
    fireEvent.click(screen.getByRole('button', { name: /load channel details/i }))

    expect(onReviewInactive).toHaveBeenCalledWith([oldSubscription])
    expect(onLoadDetails).toHaveBeenCalledTimes(1)
  })

  it('starts automatic cleanup for inactive subscriptions', () => {
    const onAutomate = vi.fn()
    const oldSubscription = {
      ...demoMatches[0],
      videos: [{ ...demoMatches[0].videos[0], publishedAt: '2020-01-01T00:00:00.000Z' }],
    }
    render(
      <SettingsModal
        settings={{ cardMetric: 'videos', inactivityDays: 365, reducedMotion: false, discoverPassAction: 'pass-only' }}
        collectionPreferences={{ enabled: true }}
        subscriptions={[oldSubscription]}
        automationProgress={{ running: false, completed: 0, total: 0 }}
        detailsProgress={{ running: false, completed: 0, total: 0 }}
        onChange={vi.fn()}
        onClose={vi.fn()}
        onReviewInactive={vi.fn()}
        onAutomate={onAutomate}
        onLoadDetails={vi.fn()}
        onToggleCollection={vi.fn()}
        onRefreshChannels={vi.fn()}
        onClearLocalData={vi.fn()}
        onShowTutorial={vi.fn()}
        onOpenSupport={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /unsubscribe from 1 inactive/i }))
    expect(onAutomate).toHaveBeenCalledWith([oldSubscription])
  })
})
