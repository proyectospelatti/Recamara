#!/usr/bin/env python3
"""Prepara las grabaciones de los vehículos para el juego.

Lee las grabaciones originales (mp3, wav u ogg) de una carpeta y deja en
src/sonidos/vehiculos/ un .ogg mono por sonido, listo para vehiculos.json:

  - Bucles (motor, ruedas, orugas, etc.): fundido cruzado en la costura para que
    el bucle no tenga clic ni silencio, y volumen eficaz parejo (-20 dBFS) para
    que los cruces entre capas no salten.
  - Sonidos sueltos (arranque, choques, puertas...): se recorta el silencio del
    principio, se lleva el pico a -1 dBFS y se suaviza el final.

Uso:  python3 herramientas/preparar_sonidos_vehiculos.py CARPETA_ORIGINALES
Los originales se llaman carpeta-nombre.ext (por ejemplo jeep-motor-ralenti.mp3).
Necesita ffmpeg y numpy. Es opcional: el juego también acepta WAV u OGG sin
pasar por acá, siempre que los bucles ya vengan sin costura.
"""
import subprocess, sys, os, glob
import numpy as np

SR = 44100
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'sonidos', 'vehiculos')
# Nombres que son bucles; el resto son sonidos sueltos.
BUCLES = ('motor-', 'desaceleracion', 'transmision', 'vibracion-chasis', 'orugas-', 'torreta', 'neumaticos-', 'derrape')

def leer(ruta):
    crudo = subprocess.run(['ffmpeg', '-v', 'error', '-i', ruta, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                           capture_output=True, check=True).stdout
    return np.frombuffer(crudo, dtype=np.float32).astype(np.float64)

def escribir(x, ruta):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    datos = np.clip(x, -1, 1).astype(np.float32).tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-c:a', 'libvorbis', '-q:a', '3', ruta], input=datos, check=True)

def bucle(x, cruce=0.12):
    # Lo que queda: x[0 : n-k], con el comienzo mezclado con la cola. Al volver al
    # principio la cola sigue sin corte y se funde de a poco con el comienzo.
    k = int(cruce * SR)
    k = min(k, len(x) // 4)
    t = np.linspace(0, 1, k)
    sube, baja = np.sin(t * np.pi / 2), np.cos(t * np.pi / 2)
    y = x[: len(x) - k].copy()
    y[:k] = x[:k] * sube + x[len(x) - k:] * baja
    y -= y.mean()
    rms = np.sqrt(np.mean(y ** 2))
    y *= 0.1 / max(rms, 1e-5)  # -20 dBFS eficaz
    pico = np.max(np.abs(y))
    if pico > 0.98:
        y *= 0.98 / pico
    return y

def suelto(x):
    umbral = 10 ** (-45 / 20) * np.max(np.abs(x))
    inicio = int(np.argmax(np.abs(x) > umbral))
    inicio = max(0, inicio - int(0.004 * SR))
    fin = len(x) - int(np.argmax(np.abs(x[::-1]) > umbral * 0.5))
    y = x[inicio:fin].copy()
    y -= y.mean()
    k = min(int(0.003 * SR), len(y) // 10)
    y[:k] *= np.linspace(0, 1, k)
    k = min(int(0.04 * SR), len(y) // 4)
    y[-k:] *= np.linspace(1, 0, k) ** 2
    y *= 0.89 / max(np.max(np.abs(y)), 1e-5)  # pico a -1 dBFS
    return y

def main(carpeta):
    for ruta in sorted(glob.glob(os.path.join(carpeta, '*.*'))):
        nombre = os.path.splitext(os.path.basename(ruta))[0]
        if '-' not in nombre:
            continue
        sub, resto = nombre.split('-', 1)
        x = leer(ruta)
        es_bucle = resto.startswith(BUCLES) or resto in BUCLES
        y = bucle(x) if es_bucle else suelto(x)
        destino = os.path.join(RAIZ, sub, resto + '.ogg')
        escribir(y, destino)
        print(f'{sub}/{resto}.ogg  {"bucle" if es_bucle else "suelto"}  {len(y) / SR:.2f} s')

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '.')
