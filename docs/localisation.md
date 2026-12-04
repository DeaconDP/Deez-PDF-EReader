# Localisation

DeezPDF follows the device language. Supported: English (source), German, Spanish (es-419, used for every Spanish region), French, Italian, Japanese, Korean, Dutch, Portuguese (Brazil, also used for pt-PT), Simplified Chinese, Traditional Chinese (zh-TW/HK/MO and zh-Hant) and Hindi. Any other language falls back to English. All translations are AI-made. "DeezPDF" is never translated.

## Web UI (`src/i18n`)

- `en.ts` holds the source strings. Locale files in `locales/` are typed as `Messages`, so a missing, extra or wrongly shaped key fails `tsc`.
- `t('key', { name })` fills `{placeholders}`. Numbers go through `Intl.NumberFormat`, so `1,200` in en becomes `1.200` in de.
- A plural message is an object (`{ one, other }`), picked with `Intl.PluralRules` from `count`. ja/ko/zh only need `other`.
- `formatBytes`, `formatNumber` and `formatDate` use Intl. `applyDocumentLocale()` sets `<html lang>` at boot.
- `tests/i18n.test.ts` checks key parity, placeholder parity for every plural category the language uses, that "DeezPDF" is kept, and the device-language mapping.

To add a string: add it to `en.ts`, add it to every file in `locales/` (`tsc` lists the ones you missed), then run `npm test`.

## Native

- iOS: `ios/App/App/<lang>.lproj/InfoPlist.strings` holds the home-screen name. These folders also tell WKWebView which languages the app supports: without them, `navigator.language` stays English on a German iPhone. Add any new usage-description (permission) keys here too.
- Android: `res/values-<qualifier>/strings.xml` (the launcher name stays "DeezPDF") and `res/xml/locales_config.xml`, which feeds Android 13+ per-app language settings.

## Store listings

- App Store: `store/listing/<locale>/`, made with `l10n listing store --source en-GB` (settings in `l10n.toml`).
- Google Play: `store/play/<play-locale>/`, built from the App Store text. See `docs/play-store/listing.md`.

## Pending: strings from the capabilities branch

The uncommitted widget, Siri and quick-action work (`feature/capabilities`) adds native strings that aren't localised yet. When it merges, put them in a String Catalog (`Localizable.xcstrings`, shared by the app and the widget) and run `l10n translate`:

- App Intents (`ReadingIntents.swift`): "Continue Reading", "Open PDF", "Opens the PDF you were last reading in DeezPDF, at the page you left off.", "Opens one of your recent PDFs in DeezPDF.". Siri phrases: "Continue reading in ${applicationName}", "Open my last PDF in ${applicationName}", "Resume reading in ${applicationName}". Short titles: "Continue Reading", "Open PDF".
- Widget (`ReadingWidget.swift`): "Continue reading", "Continue Reading" (gallery name), "Jump back into the PDF you're reading, at the page you left off.", "Recent", "Nothing open yet", "Open a PDF in DeezPDF and it shows up here.", "Open a PDF to continue it here", and "%lld percent" (accessibility value; use a plural or `formatted(.percent)`).
- Home-screen quick action (`DeezNativePlugin.swift`): "Continue Reading".
- Info.plist document type: `CFBundleTypeName` "PDF Document" (localisable through `InfoPlist.strings`).
