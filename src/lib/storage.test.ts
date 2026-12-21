import { describe, expect, it } from 'vitest'
import type { ChannelMatchSettings } from '../types/youtube'
import {
  getReviewedChannelIds,
  getCollectionPreferences,
  getOnboardingState,
  getSettings,
  markChannelReviewed,
  resetReviewedChannels,
  clearChannelData,
  saveSettings,
  saveCollectionPreferences,
  saveOnboardingState,
} from './storage'

describe('review storage', () => {
  it('serializes rapid review decisions without losing channel IDs', async () => {
    await resetReviewedChannels('matches')
    await Promise.all([
      markChannelReviewed('matches', ['channel-a', 'path:/@channel-a']),
      markChannelReviewed('matches', 'channel-b'),
    ])

    expect(await getReviewedChannelIds('matches')).toEqual(
      new Set(['channel-a', 'path:/@channel-a', 'channel-b']),
    )
  })

  it('persists local card and inactivity preferences', async () => {
    await saveSettings({ cardMetric: 'joined', inactivityDays: 180, reducedMotion: true, discoverPassAction: 'not-interested' })

    expect(await getSettings()).toEqual({ cardMetric: 'joined', inactivityDays: 180, reducedMotion: true, discoverPassAction: 'not-interested' })
  })

  it('normalizes an unknown Discover pass behavior to local Pass only', async () => {
    await saveSettings({
      cardMetric: 'videos',
      inactivityDays: 365,
      reducedMotion: false,
      discoverPassAction: 'unknown' as ChannelMatchSettings['discoverPassAction'],
    })

    expect((await getSettings()).discoverPassAction).toBe('pass-only')
  })

  it('defaults collection to off and persists onboarding and pause state', async () => {
    await saveOnboardingState({ version: 1, disclosureAcceptedAt: 123, walkthroughComplete: true, hintsSeen: false })
    await saveCollectionPreferences({ enabled: false, pausedAt: 456 })

    expect(await getOnboardingState()).toEqual({ version: 1, disclosureAcceptedAt: 123, walkthroughComplete: true, hintsSeen: false })
    expect(await getCollectionPreferences()).toEqual({ enabled: false, pausedAt: 456 })
  })
})

describe('clearing local data', () => {
  it('removes review history and keeps settings and onboarding', async () => {
    await saveSettings({ cardMetric: 'joined', inactivityDays: 90, reducedMotion: true, discoverPassAction: 'pass-only' })
    await saveOnboardingState({ version: 1, disclosureAcceptedAt: 123, walkthroughComplete: true, hintsSeen: true })
    await markChannelReviewed('matches', 'channel-a')

    await clearChannelData()

    expect(await getReviewedChannelIds('matches')).toEqual(new Set())
    expect((await getSettings()).cardMetric).toBe('joined')
    expect((await getOnboardingState()).disclosureAcceptedAt).toBe(123)
  })
})
