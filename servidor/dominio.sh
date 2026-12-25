#!/usr/bin/env bash
# Le suma otro dominio al servidor de juego sin sacar el que ya tiene ni cortar partidas. Se corre en el VPS, como root:
#   curl -fsSL https://cota17arsenal.online/servidor/dominio.sh | bash -s juego.cota17arsenal.online
# Se puede repetir. Si algo falla, deja todo como estaba.
main() {
  set -euo pipefail
  local nuevo=${1:-} conf=${CONF:-/etc/cota17/servidor.env} caddy=${CADDYFILE:-/etc/caddy/Caddyfile} raiz=${RAIZ:-/opt/cota17} viejo mio
  [[ $EUID == 0 ]] || { echo "Falta entrar como root."; exit 1; }
  [[ $nuevo =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || { echo "Falta el dominio, por ejemplo: juego.midominio.com"; exit 1; }
  [[ -f $conf && -f $caddy ]] || { echo "Este no es el servidor de Cota 17."; exit 1; }
  viejo=$(sed -n 's/^DOMINIO=//p' "$conf")
  mio=$(getent ahostsv4 "$nuevo" | awk 'NR==1{print $1}' || true)
  [[ -n $mio ]] && ip -4 addr | grep -qF " $mio/" || { echo "$nuevo todavía no apunta a este servidor (da: ${mio:-nada}). Probá en unos minutos."; exit 1; }
  if ! grep -qE "^[^#]*(^|[ ,])$nuevo([ ,{]|\$)" "$caddy"; then
    cp -p "$caddy" "$caddy.antes"
    sed -i -E "0,/^[a-z0-9][a-z0-9., -]* \{/s//$viejo, $nuevo {/" "$caddy"
    if ! caddy validate --config "$caddy" --adapter caddyfile >/dev/null 2>&1; then mv "$caddy.antes" "$caddy"; echo "No se pudo cambiar la configuración: quedó como estaba."; exit 1; fi
    systemctl reload caddy
  fi
  echo "Pidiendo el certificado de $nuevo…"
  local i
  for i in $(seq 40); do curl -fs -m 5 "https://$nuevo/" >/dev/null 2>&1 && break; sleep 3; done
  curl -fs -m 5 "https://$nuevo/" >/dev/null || { echo "El certificado todavía no salió. El dominio de antes sigue andando: volvé a correr esto en unos minutos."; exit 1; }
  sed -i "s/^DOMINIO=.*/DOMINIO=$nuevo/" "$conf"
  # Arranca con el dominio nuevo en la puerta libre y la de antes termina sus partidas.
  "$raiz/actualizar.sh" --forzar
  echo; echo "LISTO: el servidor ya se anuncia como $nuevo. El de antes ($viejo) sigue sirviendo."
}
main "$@"
