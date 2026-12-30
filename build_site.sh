#!/bin/sh
# Makes site/, the independent web app: plain files for any static host with HTTPS.
set -e
cd "$(dirname "$0")"
rm -rf site; mkdir site
cp app.js i18n.js engine.js store.js charts.js barcode.js share.js crypt.js friends.js backup.js zxing.js zxing-LICENSE.txt foods.json fonts/* icons/* site/
cat style.css bundled.css > site/style.css
F=$(sed -n "s/.*const SERVER = '\([^']*\)'.*/\1/p" crypt.js) # the friends server, if there is one
CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: mediastream:; connect-src 'self' https://world.openfoodfacts.org $F; manifest-src 'self'; worker-src 'self'; form-action 'none'; base-uri 'none'"
sed -e '/fonts.googleapis.com/d' -e '/claude:search/d' -e 's/initial-scale=1"/initial-scale=1,viewport-fit=cover"/' \
 -e "s|<meta charset=\"utf-8\">|<meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"$CSP\"><meta name=\"referrer\" content=\"no-referrer\"><meta name=\"robots\" content=\"noindex\"><meta name=\"theme-color\" content=\"\#faf8f5\"><meta name=\"apple-mobile-web-app-title\" content=\"MacroScore\"><link rel=\"manifest\" href=\"app.webmanifest\"><link rel=\"icon\" href=\"icon-192.png\"><link rel=\"apple-touch-icon\" href=\"icon-180.png\">|" index.html > site/index.html
cat > site/app.webmanifest <<'M'
{"name":"MacroScore","short_name":"MacroScore","description":"A private food diary and macro tracker that stays on your device.","id":"./","start_url":"./","scope":"./","display":"standalone","background_color":"#0b0a0a","theme_color":"#0b0a0a","icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png","purpose":"maskable"}]}
M
V=$(cat sw.js site/* | sha256sum | cut -c1-12)
L=$(cd site && ls | grep -v -e index.html -e LICENSE | sed "s/.*/'&'/" | paste -sd, -)
sed -e "s/__VERSION__/steady-plate-$V/" -e "s|/\*FILES\*/|'./',$L|" sw.js > site/sw.js
touch site/.nojekyll
echo "Built site/ ($V)"
