// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveCollectionPreferences, saveOnboardingState, saveSettings } from './lib/storage'

const { runChannelAction, runDiscoverFeedback } = vi.hoisted(() => ({ runChannelAction: vi.fn(), runDiscoverFeedback: vi.fn() }))

vi.mock('./lib/browser', () => ({
  getChannelFeed: vi.fn().mockResolvedValue({ success: true, videos: [] }),
  isExtensionEnvironment: () => false,
  openExternal: vi.fn(),
  openSupportPage: vi.fn(),
  runChannelAction,
  runDiscoverFeedback,
  scanOpenYouTubeTabs: vi.fn().mockResolvedValue({ tabsFound: 0, tabsScanned: 0 }),
}))

import App from './App'

describe('channel actions', () => {
  beforeEach(async () => {
    runChannelAction.mockReset()
    runChannelAction.mockResolvedValue({ success: false, message: 'Test action failed.' })
    runDiscoverFeedback.mockReset()
    runDiscoverFeedback.mockResolvedValue({ success: true, sourceFound: true })
    await saveOnboardingState({ version: 1, disclosureAcceptedAt: Date.now(), walkthroughComplete: true, hintsSeen: true })
    await saveCollectionPreferences({ enabled: false, pausedAt: Date.now() })
    await saveSettings({ cardMetric: 'videos', inactivityDays: 365, reducedMotion: false, discoverPassAction: 'pass-only' })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('restores exactly one card after a failed unsubscribe', async () => {
    const { container } = render(<App />)
    await screen.findByRole('heading', { name: 'Review subscriptions' })
    expect(container.querySelector('.header-progress strong')?.textContent).toBe('3')

    fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe' }))

    await waitFor(() => expect(runChannelAction).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(container.querySelector('.header-progress strong')?.textContent).toBe('3'))
    expect(screen.getAllByLabelText('Pocket Orbit Science channel card')).toHaveLength(1)
  })

  it.each([
    ['confirmed', { success: true }, 'Unsubscribed from Pocket Orbit Science'],
    ['already applied', { success: true, alreadyApplied: true }, 'Unsubscribed from Pocket Orbit Science'],
    ['unavailable', { success: false, channelUnavailable: true }, 'Removed unavailable channel Pocket Orbit Science'],
  ])('removes the card after an %s unsubscribe', async (_case, result, message) => {
    runChannelAction.mockResolvedValue(result)
    const { container } = render(<App />)
    await screen.findByRole('heading', { name: 'Review subscriptions' })

    fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe' }))

    expect(await screen.findByText(message)).toBeTruthy()
    expect(runChannelAction).toHaveBeenCalledTimes(1)
    expect(container.querySelector('.header-progress strong')?.textContent).toBe('2')
  })

  it('subscribes again and restores the card on undo', async () => {
    runChannelAction.mockResolvedValue({ success: true })
    const { container } = render(<App />)
    await screen.findByRole('heading', { name: 'Review subscriptions' })

    fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }))

    await waitFor(() => expect(runChannelAction).toHaveBeenCalledTimes(2))
    expect(runChannelAction.mock.calls.map(([, action]) => action)).toEqual(['unsubscribe', 'subscribe'])
    await waitFor(() => expect(container.querySelector('.header-progress strong')?.textContent).toBe('3'))
  })

  it('keeps a subscription without contacting YouTube', async () => {
    const { container } = render(<App />)
    await screen.findByRole('heading', { name: 'Review subscriptions' })

    fireEvent.click(screen.getByRole('button', { name: 'Keep subscription' }))

    await waitFor(() => expect(container.querySelector('.header-progress strong')?.textContent).toBe('2'))
    expect(runChannelAction).not.toHaveBeenCalled()
  })

  it.each([
    [true, 3],
    [false, 0],
  ])('runs inactive cleanup only after confirmation (%s)', async (confirmed, calls) => {
    runChannelAction.mockResolvedValue({ success: true })
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 400 * 86_400_000)
    vi.spyOn(window, 'confirm').mockReturnValue(confirmed)
    render(<App />)
    await screen.findByRole('heading', { name: 'Review subscriptions' })

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('button', { name: /unsubscribe from 3 inactive subscriptions/i }))

    expect(window.confirm).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(runChannelAction).toHaveBeenCalledTimes(calls))
  })

  it.each([
    ['not-interested', 'Not interested'],
    ['dont-recommend-channel', "Don't recommend channel"],
  ] as const)('sends %s feedback when passing a Discover card', async (discoverPassAction, toastCopy) => {
    await saveSettings({ cardMetric: 'videos', inactivityDays: 365, reducedMotion: false, discoverPassAction })
    render(<App />)
    await screen.findByRole('heading', { name: 'Review subscriptions' })
    fireEvent.click(screen.getByRole('button', { name: /^Discover/ }))

    fireEvent.click(screen.getByRole('button', { name: 'Pass' }))

    await waitFor(() => expect(runDiscoverFeedback).toHaveBeenCalledWith('demo-pk-1', discoverPassAction, undefined))
    expect(await screen.findByText(new RegExp(toastCopy, 'i'))).toBeTruthy()
  })

  it('restores the Discover card when YouTube feedback fails', async () => {
    await saveSettings({ cardMetric: 'videos', inactivityDays: 365, reducedMotion: false, discoverPassAction: 'not-interested' })
    runDiscoverFeedback.mockResolvedValue({ success: false, sourceFound: false, message: 'Source recommendation not found.' })
    const { container } = render(<App />)
    await screen.findByRole('heading', { name: 'Review subscriptions' })
    fireEvent.click(screen.getByRole('button', { name: /^Discover/ }))
    expect(container.querySelector('.header-progress strong')?.textContent).toBe('3')

    fireEvent.click(screen.getByRole('button', { name: 'Pass' }))

    await waitFor(() => expect(runDiscoverFeedback).toHaveBeenCalledTimes(1))
    expect((await screen.findByRole('alert')).textContent).toContain('Source recommendation not found.')
    await waitFor(() => expect(container.querySelector('.header-progress strong')?.textContent).toBe('3'))
    expect(screen.getAllByLabelText('Paper Kite Animation channel card')).toHaveLength(1)
  })

  it('keeps Pass local when no YouTube feedback option is selected', async () => {
    const { container } = render(<App />)
    await screen.findByRole('heading', { name: 'Review subscriptions' })
    fireEvent.click(screen.getByRole('button', { name: /^Discover/ }))

    fireEvent.click(screen.getByRole('button', { name: 'Pass' }))

    await waitFor(() => expect(container.querySelector('.header-progress strong')?.textContent).toBe('2'))
    expect(runDiscoverFeedback).not.toHaveBeenCalled()
  })
})
