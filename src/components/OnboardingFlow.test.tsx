// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OnboardingFlow } from './OnboardingFlow'

describe('OnboardingFlow', () => {
  afterEach(cleanup)

  it('requires local collection acceptance before setup instructions', async () => {
    const accept = vi.fn().mockResolvedValue(undefined)
    render(
      <OnboardingFlow
        state={{ version: 1, walkthroughComplete: false, hintsSeen: false }}
        onAcceptCollection={accept}
        onComplete={vi.fn()}
      />,
    )

    expect(screen.getByText(/stored only on this device/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /enable local collection/i }))
    await waitFor(() => expect(accept).toHaveBeenCalledTimes(1))
    expect(screen.getByRole('button', { name: /youtube home/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /subscriptions/i })).toBeTruthy()
  })

  it('can replay without asking for collection acceptance again and completes once', async () => {
    const accept = vi.fn()
    const complete = vi.fn().mockResolvedValue(undefined)
    render(
      <OnboardingFlow
        state={{ version: 1, disclosureAcceptedAt: Date.now(), walkthroughComplete: true, hintsSeen: true }}
        onAcceptCollection={accept}
        onComplete={complete}
        onClose={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    fireEvent.click(screen.getByRole('button', { name: /start reviewing/i }))

    await waitFor(() => expect(complete).toHaveBeenCalledTimes(1))
    expect(accept).not.toHaveBeenCalled()
  })
})
