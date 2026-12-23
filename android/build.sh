#!/usr/bin/env bash
# Compila y firma el APK en Linux (GitHub Actions o cualquier PC con el SDK de Android).
# Uso: bash android/build.sh public/index.html salida/Cota17.apk
# Firma: si existen ANDROID_KEYSTORE_B64 y ANDROID_KEYSTORE_PASS (secretos), se usa esa clave.
# Si no, la clave de prueba android/ci-test.p12, que es estable para poder actualizar la app.
set -euo pipefail
html=$(realpath "$1"); target=$(realpath -m "$2")
here=$(cd "$(dirname "$0")" && pwd)
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}
tools=$(ls -d "$sdk"/build-tools/*/ | sort -V | tail -1)
platform="$sdk/platforms/android-36/"; [[ -d "$platform" ]] || platform=$(ls -d "$sdk"/platforms/android-*/ | sort -V | tail -1)
api="$platform/android.jar"
version=${VERSION_CODE:-1}
echo "SDK: $tools | $platform | versión $version"
for f in "$api" "$tools/aapt2" "$tools/zipalign" "$tools/lib/d8.jar" "$tools/lib/apksigner.jar"; do
  [[ -f "$f" ]] || { echo "No se encontró $f"; exit 1; }
done
stage=$(mktemp -d)
mkdir -p "$stage/classes" "$stage/assets" "$stage/dex" "$(dirname "$target")"
cp "$html" "$stage/assets/index.html"

"$tools/aapt2" compile --dir "$here/res" -o "$stage/res.zip"
"$tools/aapt2" link -I "$api" --manifest "$here/AndroidManifest.xml" -A "$stage/assets" \
  --version-code "$version" --version-name "0.2.$version" -o "$stage/base.apk" "$stage/res.zip"
javac -encoding UTF-8 -Xlint:-options -source 8 -target 8 -bootclasspath "$api" -d "$stage/classes" "$here/src/GameActivity.java"
jar cf "$stage/classes.jar" -C "$stage/classes" .
java -cp "$tools/lib/d8.jar" com.android.tools.r8.D8 --lib "$api" --min-api 24 --release --output "$stage/dex" "$stage/classes.jar"
# El DEX va sin comprimir y sin tocar resources.arsc ni el manifiesto binario.
(cd "$stage/dex" && zip -q -0 "$stage/base.apk" classes.dex)
"$tools/zipalign" -f 4 "$stage/base.apk" "$stage/aligned.apk"

if [[ -n "${ANDROID_KEYSTORE_B64:-}" && -n "${ANDROID_KEYSTORE_PASS:-}" ]]; then
  echo "$ANDROID_KEYSTORE_B64" | base64 -d > "$stage/key.p12"; pass="$ANDROID_KEYSTORE_PASS"; alias=${ANDROID_KEY_ALIAS:-cota17}
else
  cp "$here/ci-test.p12" "$stage/key.p12"; pass="cota17-prueba"; alias=cota17test
fi
java -jar "$tools/lib/apksigner.jar" sign --ks "$stage/key.p12" --ks-key-alias "$alias" --ks-pass "pass:$pass" \
  --v4-signing-enabled false --out "$stage/signed.apk" "$stage/aligned.apk"
java -jar "$tools/lib/apksigner.jar" verify --verbose "$stage/signed.apk" | head -5
"$tools/zipalign" -c 4 "$stage/signed.apk"
"$tools/aapt2" dump badging "$stage/signed.apk" | head -3

# Verificación: el HTML dentro del APK es idéntico al de entrada.
unzip -p "$stage/signed.apk" assets/index.html | cmp - "$html"
unzip -l "$stage/signed.apk" | grep -q classes.dex
cp "$stage/signed.apk" "$target"
sha256sum "$target"
