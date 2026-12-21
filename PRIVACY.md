# Privacy policy: Channel Match for YouTube

Effective 2026-12-20.

Channel Match for YouTube ("the extension") is a browser extension that helps you review YouTube subscriptions and discover channels. This policy says what it reads, what it stores and where that goes.

## Summary

The extension has no server. It does not send channel information, browsing activity or anything else to its developer or to any third party. Everything it collects stays in your browser's extension storage on your device.

## What it reads

After you accept the first-run disclosure, the extension reads the following from YouTube pages you open (YouTube Home, Subscriptions and channel pages):

- channel names, handles, IDs, links and images
- public channel details: description, subscriber count label, video count label, creation date label
- up to ten recent public uploads per channel (title, thumbnail, date, link)
- for the optional Home recommendation feedback: the source video ID and the Home page address

Until you accept the disclosure, collection is off and nothing is saved.

## What it stores

Only on your device, in `chrome.storage.local`: the channel information above, your review decisions, first and latest time a channel was seen on this device, your display and Discover Pass settings, and whether you accepted the disclosure and finished the walkthrough.

It does not store or read your YouTube password, cookies, email address, search history or watch history, and it has no analytics identifiers.

## What it sends

The extension makes no requests to any server run by its developer. Normal requests go to YouTube under YouTube's own terms and privacy policy: loading channel pages and the public uploads feed so cards can show recent videos, loading images and embedded video players, and, when you choose them, subscribe, unsubscribe, Not interested or Don't recommend channel actions, which are performed on YouTube using your existing signed-in session.

The extension does not sell or transfer data, does not use data for advertising, credit or lending, and does not use or transfer data for purposes unrelated to its single purpose of helping you make YouTube subscription choices.

## Permissions

- `storage`: save channel information and settings on your device.
- `scripting`: refresh channels from YouTube tabs you already have open when you choose Refresh channels.
- `declarativeNetRequestWithHostAccess`: set the extension as the referrer for YouTube embed frames so videos can play inside the extension. It applies only to YouTube embed frames started by the extension.
- Access to `https://www.youtube.com/*`: read the visible channel information and perform the subscription actions you request.

No remote code is loaded. All scripts run from the installed package.

## Your control

- Pause collection in Settings at any time.
- Settings, Clear local data pauses collection and deletes saved channels, collection status and review history.
- Removing the extension lets your browser delete its storage.

## Changes

If the extension ever adds a server or a new kind of data collection, this policy will be updated before that version ships and users will be asked again.

## Contact

Questions or requests: open an issue at https://github.com/glvckoma/channel-match/issues.
