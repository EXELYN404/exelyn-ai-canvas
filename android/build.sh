#!/usr/bin/env bash
# Build the EXELYN AI APK without Gradle.
#
# Requirements:
#   - JDK 17 (JAVA_HOME)
#   - Android SDK with platforms;android-34 and build-tools;34.0.0
#     (ANDROID_SDK_ROOT or ANDROID_HOME)
#
# Output: android/dist/exelyn-ai.apk
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
if [ -z "$SDK" ]; then
  echo "Set ANDROID_SDK_ROOT (or ANDROID_HOME) to an Android SDK directory." >&2
  exit 1
fi
if [ -z "${JAVA_HOME:-}" ]; then
  echo "Set JAVA_HOME to a JDK 17 installation." >&2
  exit 1
fi

BUILD_TOOLS_VERSION="${BUILD_TOOLS_VERSION:-34.0.0}"
BUILD_TOOLS="$SDK/build-tools/$BUILD_TOOLS_VERSION"
PLATFORM="$SDK/platforms/android-34/android.jar"
if [ ! -d "$BUILD_TOOLS" ]; then
  echo "Missing $BUILD_TOOLS" >&2
  exit 1
fi
if [ ! -f "$PLATFORM" ]; then
  echo "Missing $PLATFORM" >&2
  exit 1
fi

OUT="$HERE/build"
rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$HERE/dist"

echo "==> compiling resources"
"$BUILD_TOOLS/aapt2" compile --dir "$HERE/res" -o "$OUT/res.zip"

echo "==> linking resources + assets"
"$BUILD_TOOLS/aapt2" link \
  -o "$OUT/base.apk" \
  -I "$PLATFORM" \
  --manifest "$HERE/AndroidManifest.xml" \
  -R "$OUT/res.zip" \
  -A "$HERE/assets" \
  --java "$OUT/gen" \
  --min-sdk-version 26 \
  --target-sdk-version 34 \
  --version-code 3 \
  --version-name 1.2.0 \
  --auto-add-overlay

echo "==> compiling Java"
"$JAVA_HOME/bin/javac" --release 8 -classpath "$PLATFORM" -d "$OUT/classes" \
  $(find "$HERE/java" "$OUT/gen" -name '*.java')

echo "==> dexing"
"$BUILD_TOOLS/d8" --lib "$PLATFORM" --min-api 26 --output "$OUT/dex" \
  $(find "$OUT/classes" -name '*.class')

echo "==> packaging classes.dex"
python3 - "$OUT/base.apk" "$OUT/dex/classes.dex" <<'PY'
import sys
import zipfile

apk, dex = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(apk, "a", zipfile.ZIP_DEFLATED) as archive:
    archive.write(dex, "classes.dex")
PY

echo "==> aligning"
"$BUILD_TOOLS/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"

if [ ! -f "$HERE/debug.keystore" ]; then
  echo "==> creating debug keystore"
  "$JAVA_HOME/bin/keytool" -genkeypair \
    -keystore "$HERE/debug.keystore" \
    -alias androiddebugkey \
    -storepass android \
    -keypass android \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US" >/dev/null 2>&1
fi

echo "==> signing"
"$BUILD_TOOLS/apksigner" sign \
  --ks "$HERE/debug.keystore" \
  --ks-pass pass:android \
  --key-pass pass:android \
  --out "$HERE/dist/exelyn-ai.apk" \
  "$OUT/aligned.apk"

"$BUILD_TOOLS/apksigner" verify --print-certs "$HERE/dist/exelyn-ai.apk"

echo "==> publishing to public/"
mkdir -p "$ROOT/public"
cp "$HERE/dist/exelyn-ai.apk" "$ROOT/public/exelyn-ai.apk"
# Keep the old download URL working for installed links.
cp "$HERE/dist/exelyn-ai.apk" "$ROOT/public/exelyn-lite.apk"
cp "$HERE/dist/exelyn-ai.apk" "$HERE/dist/exelyn-lite.apk"

echo
echo "APK: $HERE/dist/exelyn-ai.apk"
echo "Web: $ROOT/public/exelyn-ai.apk"
ls -lh "$HERE/dist/exelyn-ai.apk"
