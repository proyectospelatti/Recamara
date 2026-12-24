# Servidores oficiales de Cota 17

Un proceso con varias salas (cada una en su hilo, con su mapa), detrás de Caddy con TLS. Se anuncia solo en BUSCAR SERVIDOR
y obedece al panel (`/panel/` del sitio).

## Instalar (Ubuntu 22.04 o 24.04, KVM 1 alcanza)
1. Subir `sitio/` y crear un subdominio con un registro A hacia la IP del VPS.
2. Copiar la carpeta `servidor/` al VPS y, como root:
   `DOMINIO=juego.midominio.com SITIO=https://EL-SITIO/salas/api.php ZONA=BR bash servidor/instalar.sh`
   ZONA es el país del VPS (AR, BR, US-E, US-O, EU…): sirve para el ping estimado.
3. La clave se crea sola en `/etc/cota17/servidor.env`. Copiarla al sitio, en `cota17-datos/salas.php` (al lado de
   `public_html`, nunca adentro): `<?php return ['oficial' => '…'];`. Sin eso el servidor anda, pero no aparece en la lista.

El programa se baja de la rama `main` del repositorio (se cambia con RAMA=…), así que tiene que estar publicado ahí.

## Qué hace solo
- Arranca con el equipo y vuelve si se cae. Una sala que falla se reinicia sin tocar a las otras.
- Cada 10 minutos busca una versión nueva. La arranca en la otra puerta (8801/8802), comprueba que contesta y recién ahí
  la vieja deja de recibir gente; se apaga al irse el último jugador, o a los 60 minutos con aviso.
- Cortafuegos: solo SSH, 80 y 443. Registro del sistema: hasta 200 MB y 30 días.

## Ajustes, en /etc/cota17/servidor.env (después: `systemctl restart 'cota17@*'`, que corta las partidas)
- `SALAS=mapa:tropas:nivel:personas,…` (tropas 0: sin bots; nivel 0 a 2). `MAX_SALAS`: tope al abrir salas de más.

## Cuánto aguanta un núcleo
Se mide con `node servidor/paso.mjs 8 8` (costo de una sala) y `node servidor/medir.mjs` (todo junto, con jugadores de prueba).
Los bots cuestan mucho más que las personas: 8 vs 8 casi todo de bots, 8 a 9 % de un núcleo; 16 vs 16 casi todo de bots, 13 a
16 %; 32 personas sin bots, 5 a 6 %. Medido en un Xeon compartido con otras tareas: repetir en el VPS. Si la suma de las salas
pasa del 75 % de un núcleo, dejan de recibir gente; no se abren salas nuevas arriba del 50 %.

## Mirar
`systemctl status 'cota17@*'` · `journalctl -u 'cota17@*' -f` · `/opt/cota17/actualizar.sh`

## Servidores desde el panel

En `/panel/` se crean, configuran y eliminan (mapa, bots, personas, cámara, vehículos, clases, armas y accesorios). El sitio guarda la
lista y el servidor la toma en unos 3 segundos; solo se reinicia la sala que cambió. `SALAS` es lo que se abre mientras nadie tocó
nada en el panel, o si el sitio no contesta al arrancar. Si se suma un arma, accesorio o vehículo: `herramientas/catalogo.mjs`.

`SIRVE` en `sello.mjs`: versiones viejas de la app que pueden seguir entrando. Se vacía cuando cambia la red o el movimiento.
