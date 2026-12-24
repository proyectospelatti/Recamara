#!/usr/bin/env bash
# Arma el AAB con Google Play Juegos adentro. Lo llama bundle.sh cuando juegos.properties tiene app_id; sin ese dato
# no se usa. Necesita Gradle 8.13 o más nuevo, JDK 17 y el SDK de Android (en GitHub Actions ya están).
# Uso: bash android/juegos/armar.sh public/index.html salida.aab paquete versión
#      bash android/juegos/armar.sh --probar      → solo comprueba que el código compila; no deja ningún archivo
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); android=$(dirname "$here")
dato() { sed -n "s/^$1=[[:space:]]*\([A-Za-z0-9_-]*\)[[:space:]]*\$/\1/p" "$here/juegos.properties" | head -1; }
probar=; [[ "${1:-}" == --probar ]] && probar=1
app_id=$(dato app_id)
[[ -n "$probar" || "$app_id" =~ ^[0-9]{8,20}$ ]] || { echo "app_id de android/juegos/juegos.properties no parece un ID de proyecto (solo números)."; exit 1; }
command -v gradle > /dev/null || { echo "Falta Gradle."; exit 1; }

dir=$(mktemp -d)
mkdir -p "$dir"/{java/com/valle/cota17,assets,res-juegos/values}
cp "$here"/gradle/* "$dir/"
cp -r "$android/res" "$dir/res"
cp "$android"/src/*.java "$here"/*.java "$dir/java/com/valle/cota17/"
# El mismo manifiesto de siempre, más el identificador y la clase que arranca el kit. El paquete y las versiones de
# Android los pone Gradle.
sed -e 's/^\( *\)package="com\.valle\.cota17">/\1>/' -e '/<uses-sdk /d' \
  -e 's/<application$/<application\n        android:name=".JuegosApp"/' \
  -e 's#^\( *\)</application>#\1    <meta-data android:name="com.google.android.gms.games.APP_ID" android:value="@string/game_services_project_id" />\n\1</application>#' \
  "$android/AndroidManifest.xml" > "$dir/AndroidManifest.xml"
grep -q 'android:name=".JuegosApp"' "$dir/AndroidManifest.xml" && grep -q 'games.APP_ID' "$dir/AndroidManifest.xml" && ! grep -q 'package="com.valle' "$dir/AndroidManifest.xml" \
  || { echo "El manifiesto cambió de forma: revisar armar.sh."; exit 1; }
{
  echo '<?xml version="1.0" encoding="utf-8"?>'; echo '<resources>'
  echo "    <string name=\"game_services_project_id\" translatable=\"false\">${app_id:-0}</string>"
  for k in tabla_experiencia $(sed -n 's/^\(logro_[a-z0-9]*\)=.*/\1/p' "$here/juegos.properties"); do
    echo "    <string name=\"juegos_$k\" translatable=\"false\">$(dato "$k")</string>"
  done
  echo '</resources>'
} > "$dir/res-juegos/values/juegos.xml"

if [[ -n "$probar" ]]; then
  echo '<!doctype html>' > "$dir/assets/index.html"
  gradle -p "$dir" --no-daemon -q compileReleaseJavaWithJavac
  echo "Google Play Juegos: el código compila."
  exit
fi
cp "$1" "$dir/assets/index.html"
gradle -p "$dir" --no-daemon -q bundleRelease -Ppaquete="$3" -Pversion_code="$4"
cp "$dir"/build/outputs/bundle/release/*.aab "$2"
echo "AAB con Google Play Juegos (proyecto $app_id)."
