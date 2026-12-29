# MacroScore
A private macro tracker. Each person's diary stays in their own browser or installed app; there is no server, account or tracking.

## Web app (`site/`)
`./build_site.sh` makes `site/`, plain files for any static host with HTTPS. `.github/workflows/pages.yml` does this on GitHub Pages after each push to `main` (Settings, Pages, Source: GitHub Actions). Use a host name of its own if possible: browser storage is shared by all sites on one host name.

- **Diary:** IndexedDB on the device (`store.js`). Exports can be encrypted with a password (AES-256-GCM, PBKDF2-SHA256).
- **Network:** a Content Security Policy allows only the app's own files and Open Food Facts, which receives the barcode of a product that is new or has no brand yet. The host can see that someone opened the app, as with any website.
- **Offline:** `sw.js` keeps a copy of the app's files, never of diary data. Updates apply after the app is fully closed and reopened.

Source: `app.js` (screens), `engine.js` (expenditure, trend and target maths), `store.js`, `charts.js`, `barcode.js`, `share.js` (recipes and foods for friends), `backup.js` (checks backups before they are restored), `foods.json` (USDA SR28, public domain, made by `build_foods.py`). `i18n.js` holds the German text, German names of common foods and German search words; the key is the English text in `app.js`. Internal names (`steady-plate` in the database and in backups, `SteadyPlate` in the iPhone project) are kept on purpose, so that existing diaries and backups keep working. Test the maths with `node engine.test.js`.

## Foods
A food from the built-in list is copied to one's own foods when it is first logged, under its USDA number. Each own food holds a hidden counter, `uses`, and the time it was last logged, `used`; both serve only for sorting. `me/counted` marks that the diary from before the counter has been counted.

## Score
`Engine.score` gives up to 100 points a day: calories 40, protein 30, carbs 15, fat 15. Every excess costs points; a shortfall costs points after a small free margin. A week is the average of its best five days, and finished weeks add up to levels. Partly logged, fasting and empty days are not scored. The score is always worked out from the diary and never stored.

## Sharing
Recipes and foods can be shared only between friends, inside the app (`share.js` turns them into a short list and checks what arrives). Only an invitation is a link; its content is in the part after `#`, which browsers do not send to the server.

Friends (`friends.js`, `server/`) is optional and needs a small Cloudflare Worker. Two devices pair with a one-time invitation and then exchange messages encrypted on the device (ECDH P-256, HKDF, AES-256-GCM). The server keeps random mailbox addresses, hashes of write tokens and encrypted messages for at most 30 days. The feature is hidden while `SERVER` in `crypt.js` is empty. Notifications use Web Push without content: the push service only learns that something arrived, and `sw.js` fetches and decrypts it on the device. The server makes its own push key on first use.

Set up the server: in the Cloudflare dashboard, create a Worker from this repository with the root directory `server` and the name `macroscore`. Then put its address into `SERVER` in `crypt.js`. Try it locally with `npm install && npm run dev` in `server/`. Mailboxes are kept in the EU (`REGION` in `server/wrangler.jsonc`). The same file holds the limits per internet connection: requests per minute and per day, and stored rows per day.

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
