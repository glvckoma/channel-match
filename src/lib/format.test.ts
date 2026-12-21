import { afterEach, describe, expect, it, vi } from 'vitest'
import type { VideoPreview } from '../types/youtube'
import { formatNumber, formatRelativeDate, getActivity, truncate } from './format'

const videoAt = (daysAgo: number): VideoPreview => ({
  id: String(daysAgo),
  title: 'Video',
  thumbnailUrl: '',
  publishedAt: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
  url: 'https://youtube.com/watch?v=test',
})

describe('format helpers', () => {
  afterEach(() => vi.useRealTimers())

  it('formats public and hidden counts', () => {
    expect(formatNumber(1_250_000)).toBe('1.3M')
    expect(formatNumber(null)).toBe('Unknown')
  })

  it('formats recent dates in plain language', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-27T12:00:00Z'))

    expect(formatRelativeDate('2026-07-26T12:00:00Z')).toBe('yesterday')
    expect(formatRelativeDate('2026-07-13T12:00:00Z')).toBe('2 weeks ago')
  })

  it('classifies upload cadence from recent videos', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-27T12:00:00Z'))

    expect(getActivity([videoAt(1), videoAt(3), videoAt(5)])).toEqual({
      label: 'Posts every few days',
      tone: 'hot',
    })
    expect(getActivity([videoAt(2), videoAt(10), videoAt(18)])).toEqual({
      label: 'Posts weekly',
      tone: 'steady',
    })
  })

  it('only truncates text that exceeds the limit', () => {
    expect(truncate('Short', 10)).toBe('Short')
    expect(truncate('A longer sentence', 9)).toBe('A longer…')
  })
})
