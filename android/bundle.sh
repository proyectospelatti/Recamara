#!/usr/bin/env bash
# Arma el AAB para Google Play (y prueba que de él salga un APK correcto).
# Uso: bash android/bundle.sh public/index.html salida/Cota17-PlayStore.aab
# Diferencias con el APK de prueba: nombre de paquete propio de la tienda (así conviven los dos).
# Firma: con los secretos PLAY_KEYSTORE_B64 y PLAY_KEYSTORE_PASS sale firmado con la clave de subida;
# si no están, sale sin firmar y hay que firmarlo aparte con jarsigner.
set -euo pipefail
html=$(realpath "$1"); target=$(realpath -m "$2")
here=$(cd "$(dirname "$0")" && pwd)
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}
tools=$(ls -d "$sdk"/build-tools/*/ | sort -V | tail -1)
api="$sdk/platforms/android-36/android.jar"
version=${VERSION_CODE:-1}
# El que figura en Play Console: una vez subida la primera versión no se puede cambiar.
package=com.cota17.app
stage=$(mktemp -d)
mkdir -p "$stage"/{classes,assets,dex,base/manifest,base/dex} "$(dirname "$target")"
cp "$html" "$stage/assets/index.html"

curl -fsSL https://github.com/google/bundletool/releases/download/1.18.1/bundletool-all-1.18.1.jar -o "$stage/bundletool.jar"
echo "675786493983787ffa11550bdb7c0715679a44e1643f3ff980a529e9c822595c  $stage/bundletool.jar" | sha256sum -c

permisos="INTERNET\|VIBRATE"
if grep -Eq '^app_id=[[:space:]]*[0-9]' "$here/juegos/juegos.properties"; then
# Con Google Play Juegos: lo arma Gradle, que junta las bibliotecas de Google. Suman el permiso de mirar si hay red.
bash "$here/juegos/armar.sh" "$html" "$stage/app.aab" "$package" "$version"
permisos="$permisos\|ACCESS_NETWORK_STATE"
else
cp "$here/AndroidManifest.xml" "$stage/AndroidManifest.xml"
"$tools/aapt2" compile --dir "$here/res" -o "$stage/res.zip"
"$tools/aapt2" link --proto-format --auto-add-overlay -I "$api" --manifest "$stage/AndroidManifest.xml" -A "$stage/assets" \
  --rename-manifest-package "$package" --version-code "$version" --version-name "0.2.$version" -o "$stage/proto.zip" "$stage/res.zip"
javac -encoding UTF-8 -Xlint:-options -source 8 -target 8 -bootclasspath "$api" -d "$stage/classes" "$here"/src/*.java
jar cf "$stage/classes.jar" -C "$stage/classes" .
java -cp "$tools/lib/d8.jar" com.android.tools.r8.D8 --lib "$api" --min-api 24 --release --output "$stage/dex" "$stage/classes.jar"

# Módulo base con el orden de carpetas que pide el formato.
(cd "$stage/base" && unzip -q ../proto.zip && mv AndroidManifest.xml manifest/ && cp ../dex/classes.dex dex/ && zip -q -r ../base.zip .)
java -jar "$stage/bundletool.jar" build-bundle --modules="$stage/base.zip" --output="$stage/app.aab"
fi
java -jar "$stage/bundletool.jar" validate --bundle="$stage/app.aab" | tail -5

# Prueba: el APK que Play armaría a partir del AAB.
java -jar "$stage/bundletool.jar" build-apks --mode=universal --bundle="$stage/app.aab" --output="$stage/app.apks" \
  --aapt2="$tools/aapt2" --ks="$here/ci-test.p12" --ks-key-alias=cota17test --ks-pass=pass:cota17-prueba
unzip -q "$stage/app.apks" universal.apk -d "$stage"
"$tools/aapt2" dump badging "$stage/universal.apk" > "$stage/badging.txt"
grep -E "^package|targetSdk|launchable|uses-permission" "$stage/badging.txt" || true
grep -q "package: name='$package' versionCode='$version'" "$stage/badging.txt"
grep -q "targetSdkVersion:'36'" "$stage/badging.txt"
grep -q "application-label:'Cota 17'" "$stage/badging.txt"
grep -q "launchable-activity: name='com.valle.cota17.GameActivity'" "$stage/badging.txt"
# Solo Internet, para las partidas en el mismo wifi, y vibrar (y con Play Juegos, mirar si hay red).
[[ $(grep "uses-permission:" "$stage/badging.txt" | grep -v "$package.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION" | grep -vc "android.permission.\($permisos\)'") == 0 ]] && grep -q "uses-permission: name='android.permission.INTERNET'" "$stage/badging.txt"
unzip -p "$stage/universal.apk" assets/index.html | cmp - "$html"

if [[ -n "${PLAY_KEYSTORE_B64:-}" && -n "${PLAY_KEYSTORE_PASS:-}" ]]; then
  echo "$PLAY_KEYSTORE_B64" | base64 -d > "$stage/subida.p12"
  jarsigner -keystore "$stage/subida.p12" -storepass "$PLAY_KEYSTORE_PASS" -digestalg SHA-256 -sigalg SHA256withRSA "$stage/app.aab" subida > /dev/null
  jarsigner -verify "$stage/app.aab" | tail -1
  cp "$stage/app.aab" "$target"
else
  # Sin la firma Google lo rechaza: sale como .zip para que nadie lo suba por error.
  target="$(dirname "$target")/NO-SUBIR-falta-firmar.zip"
  cp "$stage/app.aab" "$target"
fi
sha256sum "$target"
