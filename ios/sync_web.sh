#!/bin/sh
# Copies the web files into the app. Run after changing anything in the parent folder.
set -e
cd "$(dirname "$0")"
W=SteadyPlate/Web; mkdir -p $W
cp ../app.js ../i18n.js ../barcode.js ../share.js ../crypt.js ../friends.js ../zxing.js ../zxing-LICENSE.txt ../engine.js ../store.js ../charts.js ../foods.json ../fonts/* $W/
sed -e '/fonts.googleapis.com/d' -e 's/initial-scale=1"/initial-scale=1,viewport-fit=cover"/' ../index.html > $W/index.html
cat ../style.css ../bundled.css > $W/style.css
echo "Web files copied."
