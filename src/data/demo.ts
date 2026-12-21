import type { ChannelCandidate } from '../types/youtube'

const palettes = [
  ['#1d2b64', '#f8cdda', '#ffb35c', '#2f4a8a', '#16264f'],
  ['#0f2027', '#7ed6a8', '#f6e27a', '#1f5d57', '#10373a'],
  ['#3a1c4f', '#ff8fa3', '#ffd166', '#6a3b7d', '#2a1238'],
  ['#12263a', '#8ecae6', '#fefae0', '#2b6a8e', '#0e3350'],
  ['#2d1b14', '#e9a66b', '#fff1c1', '#8a4b2d', '#4a2517'],
  ['#14213d', '#a78bfa', '#fca5a5', '#3d4b8f', '#0c1530'],
]

const toDataUri = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

const artwork = (seed: number) => {
  const [top, bottom, sun, hillFar, hillNear] = palettes[seed % palettes.length]
  const sunX = 220 + ((seed * 197) % 840)
  const sunY = 150 + ((seed * 71) % 120)
  const farShift = (seed * 53) % 160
  return toDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">` +
      `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>` +
      `<rect width="1280" height="720" fill="url(#s)"/>` +
      `<circle cx="${sunX}" cy="${sunY}" r="90" fill="${sun}" opacity="0.95"/>` +
      `<path d="M0 470 Q ${320 + farShift} 300 ${640} 430 T 1280 400 V720 H0 Z" fill="${hillFar}"/>` +
      `<path d="M0 580 Q ${280 - farShift / 2} 450 600 560 T 1280 520 V720 H0 Z" fill="${hillNear}"/>` +
      `</svg>`,
  )
}

const avatar = (letter: string, seed: number) => {
  const [top, bottom] = palettes[seed % palettes.length]
  return toDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="176" height="176" viewBox="0 0 176 176">` +
      `<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>` +
      `<circle cx="88" cy="88" r="88" fill="url(#a)"/>` +
      `<text x="88" y="114" font-family="sans-serif" font-size="80" font-weight="700" text-anchor="middle" fill="#ffffff">${letter}</text>` +
      `</svg>`,
  )
}

const videos = (
  channel: string,
  firstSeed: number,
  entries: Array<[string, string, string]>,
) =>
  entries.map(([id, title, date], index) => ({
    id,
    title,
    thumbnailUrl: artwork(firstSeed + index),
    publishedAt: date,
    url: `https://www.youtube.com/watch?v=${id}`,
    channel,
  }))

const now = Date.now()
const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString()

export const demoMatches: ChannelCandidate[] = [
  {
    channelId: 'demo-pocket-orbit',
    title: 'Pocket Orbit Science',
    description: 'Small experiments and big questions about physics, explained with kitchen-table gear.',
    avatarUrl: avatar('P', 0),
    subscriberCount: 1_840_000,
    videoCount: 312,
    channelUrl: 'https://www.youtube.com/@pocketorbit',
    videos: videos('Pocket Orbit Science', 0, [
      ['demo-po-1', 'Why a Spinning Coin Never Falls Straight', daysAgo(2)],
      ['demo-po-2', 'Building a Tiny Cloud in a Jar', daysAgo(9)],
      ['demo-po-3', 'The Pendulum That Refused to Stop', daysAgo(17)],
    ]),
    activityLabel: 'Posts weekly',
    activityTone: 'steady',
    lastSeenAt: now,
    firstSeenAt: now - 120 * 86_400_000,
  },
  {
    channelId: 'demo-lantern-lane',
    title: 'Lantern Lane Woodworking',
    description: 'Hand tools, honest mistakes and furniture built from one tree at a time.',
    avatarUrl: avatar('L', 4),
    subscriberCount: 640_000,
    videoCount: 187,
    channelUrl: 'https://www.youtube.com/@lanternlane',
    videos: videos('Lantern Lane Woodworking', 4, [
      ['demo-ll-1', 'A Workbench From Three Fallen Oaks', daysAgo(1)],
      ['demo-ll-2', 'Sharpening Every Chisel I Own', daysAgo(5)],
      ['demo-ll-3', 'The Dovetail I Got Wrong Twice', daysAgo(10)],
    ]),
    activityLabel: 'Posts every few days',
    activityTone: 'hot',
    lastSeenAt: now,
    firstSeenAt: now - 240 * 86_400_000,
  },
  {
    channelId: 'demo-slow-harbor',
    title: 'Slow Harbor Cooking',
    description: 'Unhurried recipes from a small seaside kitchen, with the whole story of each dish.',
    avatarUrl: avatar('S', 3),
    subscriberCount: 295_000,
    videoCount: 94,
    channelUrl: 'https://www.youtube.com/@slowharbor',
    videos: videos('Slow Harbor Cooking', 3, [
      ['demo-sh-1', 'Bread That Takes Two Days', daysAgo(14)],
      ['demo-sh-2', 'A Winter Stew for Eight', daysAgo(43)],
      ['demo-sh-3', 'Pickling Everything in the Garden', daysAgo(76)],
    ]),
    activityLabel: 'Posts monthly',
    activityTone: 'steady',
    lastSeenAt: now,
    firstSeenAt: now - 45 * 86_400_000,
  },
]

export const demoDiscover: ChannelCandidate[] = [
  {
    channelId: 'demo-paper-kite',
    title: 'Paper Kite Animation',
    description: 'Hand-drawn short films and the behind-the-scenes process of making them.',
    avatarUrl: avatar('P', 2),
    bannerUrl: artwork(2 + 6),
    subscriberCount: 912_000,
    videoCount: 64,
    channelUrl: 'https://www.youtube.com/@paperkite',
    videos: videos('Paper Kite Animation', 2, [
      ['demo-pk-1', 'Drawing a Short Film in 30 Days', daysAgo(6)],
      ['demo-pk-2', 'How Wind Moves a Paper Kite', daysAgo(23)],
      ['demo-pk-3', 'Our First Soundtrack Session', daysAgo(48)],
    ]),
    activityLabel: 'Posts monthly',
    activityTone: 'steady',
    lastSeenAt: now,
    firstSeenAt: now - 30 * 86_400_000,
  },
  {
    channelId: 'demo-mossy-trail',
    title: 'Mossy Trail Hiking',
    description: 'Long walks, quiet forests and gear that survives a real rainy week.',
    avatarUrl: avatar('M', 1),
    bannerUrl: artwork(1 + 6),
    subscriberCount: 458_000,
    videoCount: 143,
    channelUrl: 'https://www.youtube.com/@mossytrail',
    videos: videos('Mossy Trail Hiking', 1, [
      ['demo-mt-1', 'Seven Days on a Misty Ridge', daysAgo(3)],
      ['demo-mt-2', 'What Is Actually in My Pack', daysAgo(15)],
      ['demo-mt-3', 'Waterfalls Before Sunrise', daysAgo(30)],
    ]),
    activityLabel: 'Posts weekly',
    activityTone: 'steady',
    lastSeenAt: now,
    firstSeenAt: now - 20 * 86_400_000,
  },
  {
    channelId: 'demo-static-bloom',
    title: 'Static Bloom Synth',
    description: 'Modular synth patches, calm ambient loops and slow, patient sound design.',
    avatarUrl: avatar('S', 5),
    bannerUrl: artwork(5 + 6),
    subscriberCount: 173_000,
    videoCount: 52,
    channelUrl: 'https://www.youtube.com/@staticbloom',
    videos: videos('Static Bloom Synth', 5, [
      ['demo-sb-1', 'A Patch That Plays Itself', daysAgo(21)],
      ['demo-sb-2', 'Ambient Loops for a Rainy Day', daysAgo(59)],
      ['demo-sb-3', 'Wiring My First Modular Case', daysAgo(101)],
    ]),
    activityLabel: 'Occasional uploads',
    activityTone: 'quiet',
    lastSeenAt: now,
    firstSeenAt: now - 12 * 86_400_000,
  },
]
