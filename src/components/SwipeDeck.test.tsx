// @vitest-environment jsdom
import { StrictMode, useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoMatches } from '../data/demo'
import type { DeckMode, SwipeDirection } from '../types/youtube'
import { SwipeDeck } from './SwipeDeck'

function Harness({ onDecision, initialMode = 'matches' }: { onDecision: (direction: SwipeDirection) => void; initialMode?: DeckMode }) {
  const [channels, setChannels] = useState(demoMatches.slice(0, 2))
  const decide = (direction: SwipeDirection) => {
    onDecision(direction)
    setChannels((current) => current.slice(1))
  }
  return (
    <SwipeDeck
      channels={channels}
      mode={initialMode}
      onDecision={decide}
      onReset={() => undefined}
      hasCollectedChannels
      collectorStatus={null}
      cardMetric="videos"
      reducedMotion={false}
    />
  )
}

describe('SwipeDeck decisions', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', { configurable: true, value: vi.fn() })
  })

  afterEach(() => {
    cleanup()
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('handles a double click once and does not pass the intent to the next card', () => {
    const decide = vi.fn()
    render(<StrictMode><Harness onDecision={decide} /></StrictMode>)
    const button = screen.getByRole('button', { name: 'Unsubscribe' })

    fireEvent.click(button)
    fireEvent.click(button)
    act(() => vi.advanceTimersByTime(500))

    expect(decide).toHaveBeenCalledTimes(1)
    expect(decide).toHaveBeenCalledWith('left')
    expect(screen.getByLabelText('Lantern Lane Woodworking channel card')).toBeTruthy()
    act(() => vi.advanceTimersByTime(500))
    expect(decide).toHaveBeenCalledTimes(1)
  })

  it('ignores a held arrow key and runs one keyboard decision', () => {
    const decide = vi.fn()
    render(<Harness onDecision={decide} />)

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: 'ArrowRight', repeat: true })
    act(() => vi.advanceTimersByTime(500))

    expect(decide).toHaveBeenCalledTimes(1)
    expect(decide).toHaveBeenCalledWith('right')
  })

  it('turns a drag into one targeted decision', () => {
    const decide = vi.fn()
    render(<Harness onDecision={decide} />)
    const card = screen.getByLabelText('Pocket Orbit Science channel card')

    fireEvent.pointerDown(card, { pointerId: 1, clientX: 100 })
    fireEvent.pointerMove(card, { pointerId: 1, clientX: 260 })
    fireEvent.pointerUp(card, { pointerId: 1, clientX: 260 })
    act(() => vi.advanceTimersByTime(500))

    expect(decide).toHaveBeenCalledTimes(1)
    expect(decide).toHaveBeenCalledWith('right')
  })

  it('does not finish an intent after the mode changes', () => {
    const decide = vi.fn()
    const { rerender } = render(
      <SwipeDeck channels={demoMatches.slice(0, 2)} mode="matches" onDecision={decide} onReset={() => undefined} hasCollectedChannels collectorStatus={null} cardMetric="videos" reducedMotion={false} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe' }))
    rerender(
      <SwipeDeck channels={demoMatches.slice(0, 2)} mode="discover" onDecision={decide} onReset={() => undefined} hasCollectedChannels collectorStatus={null} cardMetric="videos" reducedMotion={false} />,
    )
    act(() => vi.advanceTimersByTime(500))
    expect(decide).not.toHaveBeenCalled()
  })

  it('keeps every decision control disabled while the channel action is running', async () => {
    let finishAction: () => void = () => undefined
    const action = new Promise<void>((resolve) => { finishAction = resolve })
    render(
      <SwipeDeck channels={demoMatches.slice(0, 2)} mode="matches" onDecision={() => action} onReset={() => undefined} hasCollectedChannels collectorStatus={null} cardMetric="videos" reducedMotion={false} />,
    )
    const unsubscribe = screen.getByRole('button', { name: 'Unsubscribe' }) as HTMLButtonElement
    fireEvent.click(unsubscribe)
    await act(async () => vi.advanceTimersByTime(250))

    expect(unsubscribe.disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Keep subscription' }) as HTMLButtonElement).disabled).toBe(true)

    await act(async () => finishAction())
  })

  it('uses the shortened decision animation when reduced motion is enabled', () => {
    const decide = vi.fn()
    render(
      <SwipeDeck channels={demoMatches.slice(0, 2)} mode="matches" onDecision={decide} onReset={() => undefined} hasCollectedChannels collectorStatus={null} cardMetric="videos" reducedMotion />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe' }))
    act(() => vi.advanceTimersByTime(19))
    expect(decide).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(decide).toHaveBeenCalledWith('left')
  })
})
