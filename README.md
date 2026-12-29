# MacroScore
A private macro tracker. Each person's diary stays in their own browser or installed app; there is no server, account or tracking.

## Web app (`site/`)
`./build_site.sh` makes `site/`, plain files for any static host with HTTPS. `.github/workflows/pages.yml` does this on GitHub Pages after each push to `main` (Settings, Pages, Source: GitHub Actions). Use a host name of its own if possible: browser storage is shared by all sites on one host name.

- **Diary:** IndexedDB on the device (`store.js`). Exports can be encrypted with a password (AES-256-GCM, PBKDF2-SHA256).
- **Network:** a Content Security Policy allows only the app's own files and Open Food Facts, which receives the barcode of a new product. The host can see that someone opened the app, as with any website.
- **Offline:** `sw.js` keeps a copy of the app's files, never of diary data. Updates apply after the app is fully closed and reopened.

Source: `app.js` (screens), `engine.js` (expenditure, trend and target maths), `store.js`, `charts.js`, `barcode.js`, `share.js` (recipes in links and QR codes), `foods.json` (USDA SR28, public domain, made by `build_foods.py`). `i18n.js` holds the German text, German names of common foods and German search words; the key is the English text in `app.js`. Internal names (`steady-plate` in the database and in backups, `SteadyPlate` in the iPhone project) are kept on purpose, so that existing diaries and backups keep working. Test the maths with `node engine.test.js`.

## Score
`Engine.score` gives up to 100 points a day: calories 40, protein 30, carbs 15, fat 15. Too little costs the same as too much. A week is the average of its best five days, and finished weeks add up to levels. Partly logged, fasting and empty days are not scored. The score is always worked out from the diary and never stored.

## iPhone app (`ios/`)
Everything runs on the phone. The network is used only to look up a scanned barcode in Open Food Facts. After changing the web files, run `ios/sync_web.sh`.

### With a Mac
1. Install Xcode from the App Store, and open `ios/SteadyPlate.xcodeproj`.
2. In Xcode, Settings, Accounts: add your Apple ID.
3. Select the SteadyPlate project, then Signing & Capabilities. Choose your team, and change the bundle identifier from `com.example.steadyplate` to something unique to you. Keep it the same from then on, because the diary belongs to it.
4. Connect the iPhone. Turn on Settings, Privacy & Security, Developer Mode, and let it restart.
5. Choose the iPhone at the top of Xcode and press Run. If iOS blocks the first launch, trust your Apple ID under Settings, General, VPN & Device Management.

With a free Apple ID the app stops opening after 7 days: press Run again to renew it, without deleting the app. A paid Apple Developer membership extends this to a year.

### Without a Mac
In the GitHub repository, start "Build iPhone app" in its Actions tab, and download the unsigned `SteadyPlate.ipa`. A sideloading tool on a Windows PC can then sign and install it with your Apple ID.

Barcode data: Open Food Facts, Open Database License. Barcode reader: ZXing, Apache License 2.0. Font: Instrument Sans, SIL Open Font License.
