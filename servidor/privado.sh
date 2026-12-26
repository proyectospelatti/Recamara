#!/usr/bin/env bash
# Para tener el repositorio en privado: le hace al VPS una llave que solo puede LEER Recamara y pasa el actualizador a esa
# llave cuando GitHub ya la acepta. Hasta entonces no cambia nada. Se puede volver a correr. Como root:
#   bash /opt/cota17/repo/servidor/privado.sh
set -euo pipefail
[[ $EUID == 0 ]] || { echo "Corré esto como root."; exit 1; }
CONF=/etc/cota17/servidor.env; L=/etc/cota17/llave; URL=git@github.com:proyectospelatti/Recamara.git
mkdir -p "$L"; chmod 700 "$L"
[[ -f $L/repo ]] || ssh-keygen -q -t ed25519 -N '' -C 'cota17-vps (solo lectura)' -f "$L/repo"
# La identidad de GitHub va escrita acá: es la que publica en su documentación.
echo 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl' > "$L/github"
SSH="ssh -F /dev/null -i $L/repo -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$L/github"
echo; echo "Copiá esta línea entera y agregala en GitHub (Deploy keys), sin permiso de escritura:"; echo
cat "$L/repo.pub"; echo
echo "Espero hasta 20 minutos a que la agregues. Si se corta, volvé a correr lo mismo."
for i in $(seq 120); do
  if GIT_SSH_COMMAND=$SSH git ls-remote -q "$URL" main >/dev/null 2>&1; then
    git config --system core.sshCommand "$SSH"
    sed -i "s#^REPO=.*#REPO=$URL#" "$CONF"
    [[ -d /opt/cota17/repo/.git ]] && git -C /opt/cota17/repo remote set-url origin "$URL"
    /opt/cota17/actualizar.sh
    echo "LISTO: el VPS ya lee el repositorio con su llave."; exit 0
  fi
  sleep 10
done
echo "GitHub todavía no acepta la llave. No se cambió nada."; exit 1
