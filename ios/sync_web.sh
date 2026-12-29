#!/bin/sh
# Copies the web files into the app. Run after changing anything in the parent folder.
set -e
cd "$(dirname "$0")"
W=SteadyPlate/Web; mkdir -p $W
cp ../app.js ../i18n.js ../barcode.js ../share.js ../crypt.js ../friends.js ../backup.js ../zxing.js ../zxing-LICENSE.txt ../engine.js ../store.js ../charts.js ../foods.json ../fonts/* $W/
F=$(sed -n "s/.*const SERVER = '\([^']*\)'.*/\1/p" ../crypt.js)
# plate: is the app's own address, which only serves the files in this folder
CSP="default-src 'none'; script-src 'self' plate:; style-src 'self' plate: 'unsafe-inline'; font-src 'self' plate:; img-src 'self' plate: data: blob:; connect-src 'self' plate: $F; form-action 'none'; base-uri 'none'"
sed -e '/fonts.googleapis.com/d' -e 's/initial-scale=1"/initial-scale=1,viewport-fit=cover"/' -e "s|<meta charset=\"utf-8\">|<meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"$CSP\">|" ../index.html > $W/index.html
cat ../style.css ../bundled.css > $W/style.css
echo "Web files copied."
