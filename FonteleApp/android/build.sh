#!/usr/bin/env bash
# Pravi fontele.apk bez Android Studija i Gradle-a.
# Potrebno (Debian/Ubuntu): sudo apt install aapt android-sdk-platform-23 dalvik-exchange apksigner zipalign default-jdk
# Ikone se prave sa: node make-icons.js (treba Playwright)
set -euo pipefail
cd "$(dirname "$0")"

SDK=${ANDROID_SDK:-/usr/lib/android-sdk}
JAR=$SDK/platforms/android-23/android.jar
BT=$SDK/build-tools/debian
OUT=build
KEYSTORE=${KEYSTORE:-fontele-demo.keystore}
KS_PASS=${KS_PASS:-fontele-demo}

rm -rf "$OUT"
mkdir -p "$OUT/classes" "$OUT/assets/www"

# 1) web interfejs ide u aplikaciju (service worker nije potreban u aplikaciji)
cp -r ../public/. "$OUT/assets/www/"
rm -f "$OUT/assets/www/sw.js"

# 2) Java -> .class -> classes.dex
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$JAR" -d "$OUT/classes" \
  $(find src -name '*.java')
"$BT/dx" --dex --output="$OUT/classes.dex" "$OUT/classes"

# 3) resursi + manifest + assets -> APK (resources.arsc nekompresovan, obavezno od Androida 11)
aapt package -f -M AndroidManifest.xml -S res -A "$OUT/assets" -I "$JAR" -0 arsc -F "$OUT/unaligned.apk"
(cd "$OUT" && aapt add unaligned.apk classes.dex >/dev/null)

# 4) poravnanje i potpis
zipalign -f -p 4 "$OUT/unaligned.apk" "$OUT/aligned.apk"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KS_PASS" -keypass "$KS_PASS" -alias fontele \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=fonTELe demo, C=BA" >/dev/null 2>&1
fi
apksigner sign --ks "$KEYSTORE" --ks-pass "pass:$KS_PASS" --out "$OUT/fontele.apk" "$OUT/aligned.apk"
apksigner verify --print-certs "$OUT/fontele.apk" | head -1
ls -lh "$OUT/fontele.apk"
