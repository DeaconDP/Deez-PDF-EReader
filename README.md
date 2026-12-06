# DeezPDF Reader

<p align="center">
  <img src="https://cdn.jsdelivr.net/gh/DeaconDP/Deez-PDF-EReader@81cb63c4c5129fc09095ba3fd439d7b837eded1d/docs/screenshots/hero.png" alt="DeezPDF" width="360" />
</p>

A friendly, offline PDF reader with a local library. Page-by-page like a Kindle, swipe navigation, automatic progress — PDFs stay on your device. Nothing is uploaded.

![License: MIT](https://img.shields.io/badge/license-MIT-blue)
![Platform: PWA · Windows · macOS · iOS](https://img.shields.io/badge/platform-PWA%20%7C%20Windows%20%7C%20macOS%20%7C%20iOS-informational)

## Who it’s for

People who want a calm, offline-friendly PDF library without accounts or cloud upload. Import files, open a direct PDF URL, or look up public-domain titles online — reading position saves locally.

## Quick start

**Requires [Node.js](https://nodejs.org).** No terminal expertise needed.

| Platform | Steps |
|----------|--------|
| Windows | Double-click **`run.bat`** → wait for first-run install → app opens in the browser |
| macOS | Double-click **`run.command`** (first time: right-click → **Open**) → app opens in the browser |

Close the browser window when done — the launcher shuts down with it. Optional Windows standalone: `npm run build:exe`. Sticky local port: **5179**.

Install as a PWA from Chrome/Edge for an app-like window.

## Features

- Local library (IndexedDB) — Add PDF, Add Folder (Chrome/Edge), Download URL, Lookup
- Reader: swipe / arrow keys; progress restored on reopen
- Search / filter / sort in the library
- Optional iOS shell via Capacitor

## Screenshots

<details>
<summary>More screenshots</summary>

| Desktop | Phone |
|---------|-------|
| <img src="https://cdn.jsdelivr.net/gh/DeaconDP/Deez-PDF-EReader@81cb63c4c5129fc09095ba3fd439d7b837eded1d/docs/screenshots/01-main.png" alt="Desktop" width="420" /> | <img src="https://cdn.jsdelivr.net/gh/DeaconDP/Deez-PDF-EReader@81cb63c4c5129fc09095ba3fd439d7b837eded1d/docs/screenshots/02-phone.png" alt="Phone" width="200" /> |

</details>

## Privacy

- Library PDFs live on-device only
- **Lookup** sends search terms to Internet Archive, Project Gutenberg, and optionally a web search host; downloads come from those hosts when you add a result
- No accounts, tracking, or upload of your library

## Limitations

- Folder import needs Chrome or Edge (hidden on iOS Safari/WebKit)
- Only download PDFs you have the right to use
- See [docs/troubleshooting.md](docs/troubleshooting.md) for error codes and debug tips

## Development

```bash
npm install
npm run dev          # http://127.0.0.1:5179
npm run build
npm test             # node:test, no extra dependencies
npm start            # launcher
```

PDF Lookup / Brave Search env notes stay under Development workflows in-repo (`BRAVE_SEARCH_API_KEY`, `VITE_PDF_SEARCH_URL`). iOS / App Store steps: [docs/ios.md](docs/ios.md). Design tokens and the Nov 2026 refresh: [docs/redesign/README.md](docs/redesign/README.md). Platform matrix: [docs/platforms.md](docs/platforms.md).

## Apple setup

Status of one-time web steps for the iOS capabilities (bundle IDs `online.deac.deezpdf`, `online.deac.deezpdf.widget`):

- [ ] Create App Group `group.online.deac.deezpdf`: https://developer.apple.com/account/resources/identifiers/list/applicationGroup
- [ ] Tick it on the app ID: https://developer.apple.com/account/resources/identifiers/bundleId/edit/95P968X4Y7
- [ ] Tick it on the widget ID: https://developer.apple.com/account/resources/identifiers/bundleId/edit/J2KL627JP4
- [ ] Then re-run `asc-signing profiles ios/App/DeezPDF.xcodeproj --scheme DeezPDF --type development`

## Credit

Created by [deac.online](https://deac.online) @ [worldbuild.io](https://worldbuild.io)

## License

MIT — see [LICENSE](LICENSE).
