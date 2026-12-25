#!/usr/bin/env bash
# Builds the RoomDeck Music phone APK without Gradle: aapt2 -> javac -> d8 -> zipalign -> apksigner.
# Needs JDK 17+ and Android SDK platform 35 + build-tools 35.0.0.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

VERSION_NAME="${VERSION_NAME:-1.5.1}"
VERSION_CODE="${VERSION_CODE:-11}"
MIN_SDK="${MIN_SDK:-26}"
TARGET_SDK="${TARGET_SDK:-35}"
BUILD_TOOLS_VERSION="${BUILD_TOOLS_VERSION:-35.0.0}"
PLATFORM="${PLATFORM:-android-35}"
SRC="android/src/main"
ASSETS="android/assets"

if [ -z "${JAVA_HOME:-}" ] && [ -x "$ROOT/../../.toolchain/jdk/bin/java" ]; then
  export JAVA_HOME="$ROOT/../../.toolchain/jdk"
fi
if [ -z "${ANDROID_HOME:-}" ]; then
  if [ -n "${ANDROID_SDK_ROOT:-}" ]; then
    export ANDROID_HOME="$ANDROID_SDK_ROOT"
  elif [ -d "$ROOT/../../.toolchain/android-sdk/platforms/$PLATFORM" ]; then
    export ANDROID_HOME="$ROOT/../../.toolchain/android-sdk"
  elif [ -d "$HOME/Android/Sdk/platforms/$PLATFORM" ]; then
    export ANDROID_HOME="$HOME/Android/Sdk"
  fi
fi
if [ -z "${ANDROID_HOME:-}" ] || [ ! -d "$ANDROID_HOME/platforms/$PLATFORM" ]; then
  echo "Android SDK platform $PLATFORM not found. Set ANDROID_HOME." >&2
  exit 1
fi
if [ -n "${JAVA_HOME:-}" ]; then export PATH="$JAVA_HOME/bin:$PATH"; fi

BT="$ANDROID_HOME/build-tools/$BUILD_TOOLS_VERSION"
ANDROID_JAR="$ANDROID_HOME/platforms/$PLATFORM/android.jar"
for tool in aapt2 d8 zipalign apksigner; do
  if [ ! -x "$BT/$tool" ]; then echo "Missing build tool: $BT/$tool" >&2; exit 1; fi
done
if ! command -v javac >/dev/null 2>&1; then echo "javac not found. Install JDK 17." >&2; exit 1; fi

# The TV widget must be built first: it is bundled into the APK and served at /tv.wgt.
if [ ! -f "$ASSETS/tv/RoomDeck-Music-TV.wgt" ] || [ "${REBUILD_WGT:-1}" = "1" ]; then
  bash "$ROOT/scripts/build-tv-wgt.sh"
fi

# Launcher icons (Pillow) only when missing.
if [ ! -f "$SRC/res/mipmap-xxxhdpi/ic_launcher.png" ]; then
  python3 "$ROOT/scripts/make-icons.py"
fi

# Fresh copy of the shared web UI into the APK assets.
rm -rf "$ASSETS/www"
mkdir -p "$ASSETS/www"
cp -r www/index.html www/css www/js "$ASSETS/www/"

BUILD="$ROOT/build/apk"
DIST="${DIST:-$ROOT/../dist}"
rm -rf "$BUILD"
mkdir -p "$BUILD/gen" "$BUILD/classes" "$BUILD/dex" "$DIST"

echo "==> Compiling resources"
"$BT/aapt2" compile --dir "$SRC/res" -o "$BUILD/res.zip"

echo "==> Linking resources and assets"
"$BT/aapt2" link \
  -o "$BUILD/base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$SRC/AndroidManifest.xml" \
  -A "$ASSETS" \
  --java "$BUILD/gen" \
  --min-sdk-version "$MIN_SDK" \
  --target-sdk-version "$TARGET_SDK" \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  --auto-add-overlay \
  "$BUILD/res.zip"

echo "==> Compiling Java"
find "$SRC/java" "$BUILD/gen" -name '*.java' > "$BUILD/sources.txt"
javac -encoding UTF-8 -source 8 -target 8 -Xlint:-options \
  -bootclasspath "$ANDROID_JAR" \
  -d "$BUILD/classes" @"$BUILD/sources.txt"

echo "==> Dexing"
jar cf "$BUILD/classes.jar" -C "$BUILD/classes" .
"$BT/d8" --release --lib "$ANDROID_JAR" --min-api "$MIN_SDK" \
  --output "$BUILD/dex" "$BUILD/classes.jar"

echo "==> Packaging"
cp "$BUILD/base.apk" "$BUILD/unsigned.apk"
(cd "$BUILD/dex" && zip -q -j "$BUILD/unsigned.apk" classes.dex)
"$BT/zipalign" -f -p 4 "$BUILD/unsigned.apk" "$BUILD/aligned.apk"

KS="${ROOMDECK_KEYSTORE:-$ROOT/../signing/roomdeck.keystore}"
if [ ! -f "$KS" ] && [ -f "$ROOT/signing/roomdeck.keystore" ]; then KS="$ROOT/signing/roomdeck.keystore"; fi
KS_PASS="${ROOMDECK_KEYSTORE_PASS:-roomdeck}"
KEY_ALIAS="${ROOMDECK_KEY_ALIAS:-roomdeck}"
KEY_PASS="${ROOMDECK_KEY_PASS:-$KS_PASS}"
if [ ! -f "$KS" ]; then
  echo "Signing key not found at $KS." >&2
  exit 1
fi

APK="$DIST/RoomDeck-Music-$VERSION_NAME.apk"
echo "==> Signing $APK"
"$BT/apksigner" sign \
  --ks "$KS" --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KS_PASS" --key-pass "pass:$KEY_PASS" \
  --min-sdk-version "$MIN_SDK" \
  --out "$APK" "$BUILD/aligned.apk"
rm -f "$APK.idsig"

echo "==> Verifying APK"
"$BT/apksigner" verify --verbose --print-certs "$APK" | sed -n '1,12p'
"$BT/aapt2" dump badging "$APK" | grep -E "^(package|sdkVersion|targetSdkVersion|application-label|launchable-activity)" | head -n 8
echo "Contents check:"
unzip -l "$APK" | grep -E "assets/www/index.html|assets/www/js/app.js|assets/tv/RoomDeck-Music-TV.wgt|classes.dex" || true
echo "SHA-256: $(sha256sum "$APK" | awk '{print $1}')"
ls -lh "$APK"
