<p align="center">
  <img src="public/icons/icon-128.png" width="96" height="96" alt="Channel Match icon">
</p>

<h1 align="center">Channel Match for YouTube</h1>

<p align="center">
  A free, open source Chrome and Edge extension for cleaning up your YouTube subscriptions<br>
  and finding new channels, one card at a time.
</p>

<p align="center">
  <a href="https://github.com/glvckoma/channel-match/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/glvckoma/channel-match/ci.yml?branch=main" alt="Build"></a>
  <img src="https://img.shields.io/badge/Manifest-V3-4285F4" alt="Manifest V3">
  <img src="https://img.shields.io/badge/Chrome%20%7C%20Edge-supported-34A853" alt="Chrome and Edge">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
</p>

![Reviewing subscriptions](docs/screenshots/2-subscription-review.png)

## Contents

- [Features](#features)
- [Install](#install)
- [Using it](#using-it)
- [How it works](#how-it-works)
- [Privacy](#privacy)
- [Known limitations](#known-limitations)
- [Development](#development)
- [License](#license)

## Features

- **Review subscriptions.** Keep or unsubscribe from one channel at a time, with its recent uploads, last upload date and activity level. Subscriber and video counts appear when YouTube shows them.
- **Discover channels.** Pass on or subscribe to channels collected from your YouTube Home feed.
- **Swipe, click or use the arrow keys.** Undo a subscribe or unsubscribe from the message that follows it.
- **Clean up inactive channels.** List subscriptions with no upload in 3 months to 2 years, then review them or unsubscribe from all of them after one confirmation.
- **Watch without leaving.** Recent uploads play inside the review.
- **Optional YouTube feedback.** A pass can also send "Not interested" or "Don't recommend channel".

| Recent uploads | Discover | Settings |
|---|---|---|
| ![Recent uploads](docs/screenshots/3-recent-videos.png) | ![Discover](docs/screenshots/4-discover.png) | ![Settings](docs/screenshots/5-settings.png) |

The screenshots use invented channels and artwork.

## Install

Channel Match is not in the Chrome Web Store. Build it and load it yourself. You need [Node.js](https://nodejs.org) 22.13 or newer in the 22 series, or 24 and newer.

```bash
git clone https://github.com/glvckoma/channel-match.git
cd channel-match
npm install
npm run build
```

1. Open `chrome://extensions` or `edge://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select the `dist` folder.

A welcome tab opens the first time.

## Using it

1. Accept the first-run disclosure. Nothing is collected before that.
2. Open YouTube [Home](https://www.youtube.com/) or [Subscriptions](https://www.youtube.com/feed/subscriptions) while signed in, and scroll so channels appear.
3. Click the Channel Match icon and choose **Refresh channels**.

| Section | Left | Right |
|---|---|---|
| Subscriptions | Unsubscribe | Keep |
| Discover | Pass | Subscribe |

## How it works

- A content script reads channel names, links, images and public statistics from the YouTube pages you open.
- The review app is an extension page built with React and TypeScript. It keeps its data in `chrome.storage.local`.
- To subscribe or unsubscribe, the background worker opens the channel page in a new tab, uses YouTube's own button, then closes the tab. If it cannot confirm the change, it leaves the tab open and puts the card back.
- Recent uploads come from YouTube's public channel feed.

YouTube does not show the date you subscribed, so Channel Match shows "First found on this device" instead.

## Privacy

There is no server, account, analytics or YouTube API key. Channel information stays in your browser, and the extension's own requests go to YouTube and its image hosts. You can pause collection or clear saved data in Settings. Details are in [PRIVACY.md](PRIVACY.md).

## Known limitations

- It depends on YouTube's page layout, so a YouTube redesign can break collection or actions until the extension is updated.
- Version 0.2.0 is an early version. The automated tests use simulated YouTube pages, not a signed-in account.
- Chrome and Edge only.

## Development

```bash
npm run dev          # interface with invented demo channels, in a normal browser tab
npm test             # Vitest
npm run typecheck
npm run build        # type check and build into dist
npm run package:extension   # build and zip into artifacts (Windows PowerShell)
```

| Path | Contents |
|---|---|
| `src/` | Review app |
| `public/service-worker.js` | Channel actions, uploads feed and the embed referrer rule |
| `public/youtube-observer.js` | Content script that reads YouTube pages |
| `public/manifest.json` | Extension manifest |
| `docs/screenshots/` | Screenshots |

Bug reports and pull requests are welcome in [Issues](https://github.com/glvckoma/channel-match/issues). Please run `npm test` and `npm run build` first.

## License

MIT, see [LICENSE](LICENSE).

Not affiliated with YouTube or Google.

Made by [glvckoma](https://github.com/glvckoma).
