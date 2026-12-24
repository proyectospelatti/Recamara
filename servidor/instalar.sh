#!/usr/bin/env bash
# Instala los servidores oficiales de Cota 17 en un VPS con Ubuntu 22.04 o 24.04 (pensado para un KVM 1). Se puede volver a
# correr sin romper nada. Uso, como root:
#   DOMINIO=juego.midominio.com SITIO=https://misitio/salas/api.php bash instalar.sh
# Opcionales: ZONA=BR (dónde está el VPS, para el ping estimado), RAMA=main, REPO=…, SALAS=…, MAX_SALAS=5
# Antes: el dominio (registro A) tiene que apuntar a la IP del VPS, o Caddy no puede pedir el certificado.
set -euo pipefail
[[ $EUID == 0 ]] || { echo "Corré esto como root."; exit 1; }
CONF=/etc/cota17/servidor.env
[[ -f $CONF ]] && . "$CONF"
DOMINIO=${DOMINIO:?Falta DOMINIO=juego.midominio.com}; SITIO=${SITIO:?Falta SITIO=https://…/salas/api.php}
[[ $DOMINIO =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || { echo "DOMINIO no es válido: $DOMINIO"; exit 1; }
[[ $SITIO =~ ^https://[^\ \'\"]+$ ]] || { echo "SITIO tiene que empezar con https://"; exit 1; }
REPO=${REPO:-https://github.com/proyectospelatti/recamara}; RAMA=${RAMA:-main}; ZONA=${ZONA:-BR}
SALAS=${SALAS:-valle:16:1:32,quebrada:16:1:32,istmo:16:1:32}
[[ $SALAS == valle:8:1:24,quebrada:8:1:24,istmo:12:1:24 ]] && SALAS=valle:16:1:32,quebrada:16:1:32,istmo:16:1:32 # la lista de la primera versión
MAX_SALAS=${MAX_SALAS:-5}
NODO=24
echo "== Programas"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq git curl ca-certificates xz-utils caddy ufw fail2ban unattended-upgrades
if ! /opt/node/bin/node -e "process.exit(+process.versions.node.split('.')[0]>=$NODO?0:1)" 2>/dev/null; then
  t=$(mktemp -d); case $(uname -m) in x86_64) m=x64;; aarch64) m=arm64;; *) echo "Procesador no contemplado"; exit 1;; esac
  curl -fsSL "https://nodejs.org/dist/latest-v$NODO.x/SHASUMS256.txt" -o "$t/sumas"
  f=$(grep -o "node-v[0-9.]*-linux-$m.tar.xz" "$t/sumas" | head -1)
  curl -fsSL "https://nodejs.org/dist/latest-v$NODO.x/$f" -o "$t/$f"
  (cd "$t" && grep " $f\$" sumas | sha256sum -c -)
  rm -rf /opt/node; mkdir -p /opt/node; tar -xJf "$t/$f" -C /opt/node --strip-components=1; rm -rf "$t"
fi
echo "== Usuario, memoria de respaldo y ajustes"
id cota17 &>/dev/null || useradd --system --home /opt/cota17 --shell /usr/sbin/nologin cota17
mkdir -p /opt/cota17/versiones /etc/cota17
if ! swapon --show | grep -q . ; then fallocate -l 1G /swap && chmod 600 /swap && mkswap /swap >/dev/null && swapon /swap && { grep -q '^/swap ' /etc/fstab || echo '/swap none swap sw 0 0' >> /etc/fstab; }; fi
# La clave que firma los avisos al sitio. Se crea una sola vez y queda acá, legible solo por root y el servicio.
CLAVE=${CLAVE:-$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')}
umask 077
cat > "$CONF" <<E
DOMINIO=$DOMINIO
SITIO=$SITIO
ZONA=$ZONA
REPO=$REPO
RAMA=$RAMA
SALAS=$SALAS
MAX_SALAS=$MAX_SALAS
CLAVE=$CLAVE
E
umask 022
chown root:cota17 "$CONF"; chmod 640 "$CONF"
echo "== Servicios"
aqui=$(cd "$(dirname "$0")" && pwd)
install -m 755 "$aqui/actualizar.sh" /opt/cota17/actualizar.sh
install -m 644 "$aqui"/sistema/* /etc/systemd/system/
echo "PUERTO=8801" > /etc/cota17/a.env; echo "PUERTO=8802" > /etc/cota17/b.env
mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=200M\nMaxRetentionSec=30day\n' > /etc/systemd/journald.conf.d/cota17.conf
systemctl restart systemd-journald
cat > /etc/caddy/Caddyfile <<E
# Lo arma instalar.sh. TLS automático. Dos puertas para poder cambiar de versión sin cortar a nadie.
$DOMINIO {
	handle_path /a/* {
		reverse_proxy 127.0.0.1:8801
	}
	handle_path /b/* {
		reverse_proxy 127.0.0.1:8802
	}
	respond "Cota 17" 200
}
E
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
echo "== Cortafuegos"
ssh=$(sshd -T 2>/dev/null | awk '$1=="port"{print $2; exit}'); ssh=${ssh:-22}
ufw allow "$ssh/tcp" >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
ufw default deny incoming >/dev/null; ufw default allow outgoing >/dev/null; ufw --force enable
systemctl daemon-reload
systemctl enable --now fail2ban unattended-upgrades >/dev/null 2>&1 || true
systemctl enable caddy >/dev/null; systemctl reload-or-restart caddy
echo "== Juego"
/opt/cota17/actualizar.sh
systemctl enable --now cota17-actualizar.timer
echo
echo "Listo. Falta vincularlo con el sitio: en cota17-datos/salas.php (fuera de public_html) poné"
echo "  'oficial' => (la CLAVE que está en $CONF)"
echo "Para verla: sudo grep CLAVE $CONF   ·   Estado: systemctl status 'cota17@*'   ·   Registro: journalctl -u 'cota17@*' -f"
