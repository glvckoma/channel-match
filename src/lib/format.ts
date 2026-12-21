import type { ActivityTone, VideoPreview } from '../types/youtube'

const compactFormatter = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
})

const relativeFormatter = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' })

export const formatNumber = (value: number | null) =>
  value === null ? 'Unknown' : compactFormatter.format(value)

export const formatShortDate = (value: number | string) =>
  new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    .format(new Date(value))

export const formatRelativeDate = (date: string) => {
  const milliseconds = new Date(date).getTime() - Date.now()
  const days = Math.round(milliseconds / 86_400_000)

  if (Math.abs(days) < 7) return relativeFormatter.format(days, 'day')

  const weeks = Math.round(days / 7)
  if (Math.abs(weeks) < 5) return relativeFormatter.format(weeks, 'week')

  const months = Math.round(days / 30)
  if (Math.abs(months) < 12) return relativeFormatter.format(months, 'month')

  return relativeFormatter.format(Math.round(days / 365), 'year')
}

export const getActivity = (
  videos: VideoPreview[],
): { label: string; tone: ActivityTone } => {
  if (videos.length === 0) return { label: 'No recent uploads', tone: 'quiet' }

  const dates = videos.map((video) => new Date(video.publishedAt).getTime())
  const gaps = dates.slice(0, -1).map((date, index) => (date - dates[index + 1]) / 86_400_000)
  const averageGap = gaps.length
    ? gaps.reduce((total, gap) => total + gap, 0) / gaps.length
    : (Date.now() - dates[0]) / 86_400_000

  if (averageGap <= 3) return { label: 'Posts every few days', tone: 'hot' }
  if (averageGap <= 10) return { label: 'Posts weekly', tone: 'steady' }
  if (averageGap <= 40) return { label: 'Posts monthly', tone: 'steady' }
  return { label: 'Occasional uploads', tone: 'quiet' }
}

export const truncate = (value: string, maximumLength: number) =>
  value.length > maximumLength ? `${value.slice(0, maximumLength).trim()}…` : value
