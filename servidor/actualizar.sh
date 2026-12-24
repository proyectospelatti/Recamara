#!/usr/bin/env bash
# Busca una versión nueva y la pone a andar sin cortar partidas: arranca en la puerta libre (a o b), comprueba que
# contesta, y recién ahí le pide a la vieja que no reciba más gente; esa se apaga sola al terminar su última partida.
# La corre cota17-actualizar.timer cada 10 minutos. A mano: sudo /opt/cota17/actualizar.sh [--forzar]
set -euo pipefail
RAIZ=${RAIZ:-/opt/cota17}; CONF=${CONF:-/etc/cota17/servidor.env}
export PATH=${NODE_BIN:-/opt/node/bin}:$PATH
REPO=$(sed -n 's/^REPO=//p' "$CONF"); RAMA=$(sed -n 's/^RAMA=//p' "$CONF")
exec 9> "$RAIZ/.candado"; flock -n 9 || { echo "Ya hay una actualización en curso."; exit 0; }
cd "$RAIZ"
if [[ ! -d repo/.git ]]; then
  # Solo lo que usa el servidor: el juego armado pesa mucho y acá no hace falta.
  git clone -q --depth 1 --filter=blob:none --no-checkout --branch "$RAMA" "$REPO" repo
  git -C repo sparse-checkout set --no-cone '/src/**/*.js' '/src/*.js' '/src/**/*.bin' '/servidor/' '/sello.mjs' '/package.json' '/package-lock.json'
fi
git -C repo fetch -q --depth 1 origin "$RAMA"
nuevo=$(git -C repo rev-parse FETCH_HEAD)
git -C repo checkout -q --force "$nuevo"
[[ -f repo/servidor/oficial.mjs ]] || { echo "La rama $RAMA todavía no trae servidor/oficial.mjs."; exit 1; }
v=$(node -p "JSON.parse(require('fs').readFileSync('repo/package.json')).version")-$(node -e "import('$RAIZ/repo/sello.mjs').then(m=>console.log(m.seal()))")
viva=""; for p in a b; do systemctl is-enabled -q "cota17@$p" 2>/dev/null && viva=$p; done
actual=$([[ -n $viva ]] && basename "$(readlink -f "$viva")" || true)
if [[ $v == "$actual" && ${1:-} != --forzar ]] && systemctl is-active -q "cota17@$viva"; then exit 0; fi
libre=a; [[ $viva == a ]] && libre=b
if systemctl is-active -q "cota17@$libre"; then echo "La versión anterior todavía tiene una partida en curso; se prueba más tarde."; exit 0; fi
echo "Versión nueva: $v (puerta $libre)"
d="versiones/$v"
if [[ ! -f $d/.lista ]]; then
  rm -rf "$d"; mkdir -p "$d"
  cp -r repo/src repo/servidor repo/sello.mjs repo/package.json repo/package-lock.json "$d/"
  (cd "$d" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --silent)
  touch "$d/.lista"
fi
ln -sfn "$d" "$libre"
puerto=$(sed -n 's/^PUERTO=//p' "$(dirname "$CONF")/$libre.env")
systemctl start "cota17@$libre"
for i in $(seq 40); do
  sleep 1
  if curl -fs "http://127.0.0.1:$puerto/salud" | grep -q '"ok":true'; then
    systemctl enable -q "cota17@$libre"
    if [[ -n $viva ]]; then
      systemctl disable -q "cota17@$viva"
      systemctl kill --kill-whom=main -s USR2 "cota17@$viva" || true
    fi
    # Quedan las que están en uso y las dos últimas.
    enuso=" $(for p in a b; do basename "$(readlink -f $p)"; done | tr '\n' ' ')"
    ls -1t versiones | tail -n +4 | while read -r x; do [[ $enuso == *" $x "* ]] || rm -rf "versiones/$x"; done
    echo "Lista: $v"; exit 0
  fi
done
echo "La versión nueva no contestó: sigue la anterior."
systemctl stop "cota17@$libre"
exit 1
