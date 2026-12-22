#!/usr/bin/env python3
"""Arma los bucles de motor y de rodadura de los vehículos.

Qué arregla: en las tomas sueltas el tono dominante de cada capa no seguía a las rpm (en el
4x4: 117, 98, 112 y 150 Hz de ralentí a fondo), así que al acelerar el motor bajaba de tono en
los cruces. Acá cada toma se "aplana" (se le quita el vaivén de tono), se lleva a la frecuencia
de explosión que corresponde a unas rpm conocidas y se guarda con esas rpm: el juego la acelera
en proporción y las capas quedan siempre afinadas entre sí.

  explosiones por segundo = rpm * cilindros / 120  (cuatro tiempos)

Los ruidos (ruedas, derrape, torreta) se rearman con pedazos parejos de la misma grabación, sin
el hueco ni el golpe que delataba la vuelta del bucle.

Uso:  python3 herramientas/armar_motores.py CARPETA_ORIGINALES
CARPETA_ORIGINALES: las grabaciones previas como jeep-motor-ralenti.ogg, etc., y las CC0 como
cc0-car1.wav (ver licencias/sonidos.txt). Necesita ffmpeg, numpy y scipy.
"""
import os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfiltfilt, stft

SR = 44100
RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'sonidos', 'vehiculos')
CRUDOS = sys.argv[1] if len(sys.argv) > 1 else '.'
azar = np.random.default_rng(17)


def leer(nombre, a=0, b=None):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(CRUDOS, nombre), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                                     capture_output=True, check=True).stdout, np.float32).astype(float)
    x = x[int(a * SR): int(b * SR) if b else None]
    return x - x.mean()


def escribir(x, ruta, q=3):
    p = os.path.join(RAIZ, ruta)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', str(q), p],
                   input=np.clip(x, -1, 1).astype(np.float32).tobytes(), check=True)
    print(f'{ruta:34s} {len(x) / SR:4.1f} s {os.path.getsize(p) / 1024:5.0f} kB')


def pasa(x, lo=None, hi=None, orden=2):
    if lo:
        x = sosfiltfilt(butter(orden, lo, 'high', fs=SR, output='sos'), x)
    if hi:
        x = sosfiltfilt(butter(orden, hi, 'low', fs=SR, output='sos'), x)
    return x


def eficaz(x):
    return np.sqrt(np.mean(x ** 2)) + 1e-12


def nivel(x, r=0.1):
    return x * r / eficaz(x)


def velocidad(x, r):
    """Cambia la velocidad (tono y tiempo): r puede ser un número o una curva por muestra."""
    if np.isscalar(r):
        t = np.arange(0, len(x) - 1, r)
    else:
        t = np.cumsum(r)
        t = t[t < len(x) - 1]
    if np.max(r) > 1.02:
        x = pasa(x, hi=min(20000, 20000 / np.max(r)), orden=6)
    return np.interp(t, np.arange(len(x)), x)


def seguir(x, guia):
    """Frecuencia de un armónico a lo largo del tiempo, cerca de la guía [(t, Hz), ...]."""
    n = 16384 if len(x) > 40000 else 8192
    f, t, S = stft(x, SR, nperseg=n, noverlap=n - 2048, nfft=1 << 17)
    S = np.abs(S)
    g = np.interp(t, *zip(*guia))
    out = []
    for i, h in enumerate(g):
        m = (f > h * 0.93) & (f < h * 1.07)
        k = np.argmax(S[m, i])
        out.append(f[m][k])
    out = np.convolve(np.pad(out, 2, 'edge'), np.ones(5) / 5, 'valid')
    return np.interp(np.arange(len(x)) / SR, t, out)


def afinar(x, guia, destino):
    """Aplana el tono y lo lleva a `destino` Hz (el mismo armónico que la guía)."""
    if np.isscalar(guia):
        guia = [(0, guia), (99, guia)]
    return velocidad(x, destino / seguir(x, guia))


def pegado(y, x, k, desde, busca):
    """Mejor punto de x cerca de `desde` para seguir la cola de y sin saltar de fase."""
    a, b = max(0, desde - busca), min(len(x) - k - 1, desde + busca)
    cola = y[-k:][::4]
    v = [np.dot(cola, x[i: i + k][::4]) / (np.sqrt(np.sum(x[i: i + k][::4] ** 2)) + 1e-9) for i in range(a, b, 3)]
    return a + 3 * int(np.argmax(v))


def bucle(x, dur=4.2, grano=0.9, k=0.09, parejo=True):
    """Alarga una toma hasta `dur` con pedazos al azar pegados en fase, y cierra la vuelta en fase."""
    K, G, N = int(k * SR), int(grano * SR), int(dur * SR)
    t = np.linspace(0, 1, K)
    if parejo:
        n = int(0.12 * SR)
        e = np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same')) + 1e-9
        x = x * (np.median(e) / np.clip(e, np.median(e) * 0.35, None)) ** 0.7
    G = min(G, (len(x) - K) * 2 // 3)
    y = x[:G].copy()
    corr = lambda p, q: abs(np.dot(p, q)) / (np.linalg.norm(p) * np.linalg.norm(q) + 1e-9)
    def unir(y, z):
        c = np.clip(corr(y[-K:], z[:K]), 0, 1)
        # Entre potencia pareja (ruido) y ganancia pareja (tonos en fase).
        s, b = np.sin(t * np.pi / 2), np.cos(t * np.pi / 2)
        n = np.sqrt(s * s + b * b + 2 * c * s * b)
        return np.concatenate([y[:-K], (y[-K:] * b + z[:K] * s) / n, z[K:]])
    while len(y) < N + K:
        i = pegado(y, x, K, int(azar.integers(0, max(1, len(x) - G))), int(0.05 * SR))
        y = unir(y, x[i: i + G])
    # Cierre: se elige el largo que mejor empalma con el comienzo.
    ini, mejor, mv = y[:K], N, -9
    for m in range(N - int(0.06 * SR), min(len(y) - K, N + int(0.06 * SR)), 3):
        q = y[m: m + K]
        v = np.dot(ini[::4], q[::4]) / (np.linalg.norm(q[::4]) + 1e-9)
        if v > mv:
            mv, mejor = v, m
    z = unir(y[mejor - K: mejor + K], ini)
    out = y[:mejor].copy()
    out[:K] = z[K: 2 * K] if len(z) >= 2 * K else out[:K]
    return out


def suma(*partes):
    n = min(len(p) for p, _ in partes)
    return sum(nivel(p[:n]) * g for p, g in partes)


def cuerpo(x, k=1.6):
    """Saturación suave: agrega armónicos para que el grave se note en parlantes chicos."""
    x = nivel(x, 0.22) * k
    return np.tanh(x + 0.12) - np.tanh(0.12)


def pulso(x, f, hondo):
    """Un cilindro pega más que los otros: refuerza una explosión de cada tantas."""
    t = np.arange(len(x)) / SR
    e = np.exp(-((t * f) % 1) * 3.2)
    return x * (1 - hondo + hondo * e / e.mean())


def guardar(x, ruta, q=3):
    x = pasa(x, lo=24)
    x = nivel(x, 0.126)
    escribir(x * min(1, 0.97 / np.max(np.abs(x))), ruta, q)


# Escalera de apoyo (motor sintetizado CC0): 33 Hz * 2^(n/6). Solo rellena el fondo del escape.
ESC = {1: 32.75, 3: 41.3, 5: 52.0, 7: 65.5, 9: 82.5, 11: 104.0, 13: 131.0}
def escape(hz, seg=6):
    n = min(ESC, key=lambda k: abs(np.log(ESC[k] / hz)))
    x = velocidad(np.tile(leer(f'cc0-motorseamless{n:02d}.wav'), 3), hz / ESC[n])
    return x[: int(seg * SR)]


def motor(dest, hz, partes, fondo=0.5, k=1.5, dur=4.2, graves=None, medio=None, valvulas=None):
    """partes: [(archivo, a, b, guía, armónico, peso)]; armónico: cuántas veces la explosión es la guía."""
    capas = []
    for arch, a, b, guia, arm, peso in partes:
        x = afinar(leer(arch, a, b), guia, hz * arm)
        capas.append((bucle(x, dur + 0.6, min(0.9, len(x) / SR * 0.6)), peso))
    if fondo:
        capas.append((escape(hz, dur + 0.6), fondo))
    if graves:
        g = pasa(leer('cc0-generator_loop.wav', 1, 20), hi=110, orden=3)
        capas.append((bucle(g, dur + 0.6, 1.6), graves))
    if valvulas:  # tacos, admisión y chapa de un motor chico: lo que se oye en un parlante de celular
        v = pasa(leer(valvulas[0]), lo=500, orden=3)
        capas.append((bucle(v, dur + 0.6, 0.5), valvulas[1]))
    y = cuerpo(suma(*capas), k)
    if medio:
        y = y + medio * pasa(y, 350, 1500)
    return bucle(y, dur, 9, parejo=False), dest


def main():
    CAR = 'cc0-car1.wav'
    # ---- 4x4: naftero de 4 cilindros, explosión = rpm / 30 ----
    J = [
        ('jeep/motor-ralenti.ogg', 850, [('jeep-motor-ralenti.ogg', 0, None, 117, 3, 1)], 0.35),
        ('jeep/motor-rpm-bajas.ogg', 1700, [('jeep-motor-rpm-medias.ogg', 0, None, 112, 2, 0.8), (CAR, 2.9, 4.5, [(0, 58), (.5, 53), (1.3, 61.5), (1.6, 62)], 0.75, 0.6)], 0.4),
        ('jeep/motor-rpm-medias.ogg', 2700, [(CAR, 6.75, 8.9, [(0, 83.5), (.9, 82), (1.2, 88), (1.9, 95), (2.2, 98)], 1, 1)], 0.3),
        ('jeep/motor-rpm-altas.ogg', 4000, [(CAR, 7.6, 9.2, [(0, 168), (.35, 176), (.8, 187), (1.35, 200), (1.6, 203)], 2, 1), ('jeep-motor-rpm-altas.ogg', 0, None, 150, 1, 0.7)], 0.35),
    ]
    for n, (ruta, rpm, partes, fondo) in enumerate(J):
        guardar(*motor(ruta, rpm / 30, partes, fondo, medio=0.6, valvulas=(f'cc0-motorboat{n + 1}.ogg', 0.3)))
    guardar(*motor('jeep/desaceleracion.ogg', 2400 / 30, [(CAR, 9.85, 11.2, [(0, 88.5), (.4, 74), (.9, 77), (1.4, 77)], 1, 0.8), ('jeep-desaceleracion.ogg', 0, None, 113, 1, 0.5)], 0.2, dur=3.6))
    # ---- Camioneta: diésel de 4 cilindros, explosión = rpm / 30 ----
    C = [
        ('camioneta/motor-ralenti.ogg', 750, [('camioneta-motor-ralenti.ogg', 0, None, 94, 3.75, 1)], 0.2),
        ('camioneta/motor-rpm-bajas.ogg', 1500, [('camioneta-motor-rpm-bajas.ogg', 0, None, 50, 1, 1)], 0.3),
        ('camioneta/motor-rpm-medias.ogg', 2400, [('camioneta-motor-rpm-medias.ogg', 0, 3.3, 80, 1, 1)], 0.35),
        ('camioneta/motor-rpm-altas.ogg', 3400, [('camioneta-motor-rpm-altas.ogg', 0, None, 114, 1, 1)], 0.35),
    ]
    for ruta, rpm, partes, fondo in C:
        guardar(*motor(ruta, rpm / 30, partes, fondo, medio=0.25))
    guardar(*motor('camioneta/desaceleracion.ogg', 2200 / 30, [('camioneta-desaceleracion.ogg', 0, None, 89, 1, 1)], 0.15, dur=3.6))
    # ---- Tanque: diésel de 12 cilindros. Se afina por la media explosión = rpm / 20 ----
    B = [
        ('blindado/motor-ralenti.ogg', 650, [('blindado-motor-ralenti.ogg', 0, None, 122, 4, 1)], 0.45, 0.75),
        ('blindado/motor-rpm-bajas.ogg', 1100, [('blindado-motor-rpm-bajas.ogg', 0, None, 113, 2, 1)], 0.5, 0.7),
        ('blindado/motor-rpm-medias.ogg', 1650, [('blindado-motor-rpm-medias.ogg', 0, None, 114, 1.5, 1)], 0.6, 0.6),
        ('blindado/motor-rpm-altas.ogg', 2300, [('blindado-motor-rpm-altas.ogg', 0, None, 134, 1.5, 1)], 0.6, 0.5),
    ]
    for ruta, rpm, partes, fondo, graves in B:
        guardar(*motor(ruta, rpm / 20, partes, fondo, k=1.9, graves=graves, medio=0.35))
    guardar(*motor('blindado/desaceleracion.ogg', 1500 / 20, [('blindado-desaceleracion.ogg', 0, None, 127, 1.5, 1)], 0.3, dur=3.6, graves=0.5))
    # ---- IFV: diésel de 6 cilindros, más nervioso. Se afina por rpm / 24 ----
    I = [
        ('liviano/motor-ralenti.ogg', 750, [('camioneta-motor-ralenti.ogg', 0, None, 94, 3.75, 0.8), ('blindado-motor-ralenti.ogg', 0, None, 122, 4, 0.6)], 0.3, 0.5),
        ('liviano/motor-rpm-bajas.ogg', 1300, [('camioneta-motor-rpm-bajas.ogg', 0, None, 50, 1, 1), ('blindado-motor-rpm-bajas.ogg', 0, None, 113, 2, 0.5)], 0.35, 0.4),
        ('liviano/motor-rpm-medias.ogg', 2000, [('camioneta-motor-rpm-medias.ogg', 0, 3.3, 80, 1, 0.9), ('blindado-motor-rpm-medias.ogg', 0, None, 114, 1.5, 0.6)], 0.4, 0.35),
        ('liviano/motor-rpm-altas.ogg', 2800, [('camioneta-motor-rpm-altas.ogg', 0, None, 114, 1, 0.9), ('blindado-motor-rpm-altas.ogg', 0, None, 134, 1.5, 0.6)], 0.4, 0.3),
    ]
    for ruta, rpm, partes, fondo, graves in I:
        guardar(*motor(ruta, rpm / 24, partes, fondo, k=1.8, graves=graves, medio=0.35))
    # ---- Cuatriciclo: bicilíndrico chico y revolucionado, explosión = rpm / 60 ----
    Q = [
        ('cuatri/motor-ralenti.ogg', 1500, 'cc0-motorboat1.ogg', 71, 3, 0.55),
        ('cuatri/motor-rpm-bajas.ogg', 2900, 'cc0-motorboat2.ogg', 79, 2, 0.4),
        ('cuatri/motor-rpm-medias.ogg', 4700, 'cc0-motorboat3.ogg', 103, 1.5, 0.3),
        ('cuatri/motor-rpm-altas.ogg', 7000, 'cc0-motorboat4.ogg', 143, 1.5, 0.2),
    ]
    for ruta, rpm, arch, guia, arm, hondo in Q:
        hz = rpm / 60
        y, _ = motor(ruta, hz, [(arch, 0, None, guia, arm, 1)], 0.6, k=2.2, dur=4, medio=0.9)
        n = round(len(y) / SR * hz / 2)  # vueltas justas: el pulso también cierra
        y = pasa(y, lo=max(38, hz * 0.7))
        guardar(pulso(y, n * SR / len(y), hondo), ruta)
    # ---- Ruidos: se rearman con los pedazos parejos de cada toma ----
    ruido = lambda arch, tramos: np.concatenate([nivel(leer(arch, a, b)) for a, b in tramos])
    guardar(bucle(ruido('comun-derrape.ogg', [(0.02, 0.85), (2.0, 2.88)]), 3, 0.4, 0.12), 'comun/derrape.ogg')
    guardar(bucle(ruido('comun-neumaticos-piedra.ogg', [(0, 1.0), (2.8, 3.85)]) + 0, 4.4, 0.55, 0.16), 'comun/neumaticos-piedra.ogg')
    guardar(bucle(ruido('comun-neumaticos-tierra.ogg', [(0.9, 3.85)]), 4.4, 0.8, 0.16), 'comun/neumaticos-tierra.ogg')
    guardar(bucle(ruido('comun-neumaticos-barro.ogg', [(0.85, 3.85)]), 4.4, 0.8, 0.16), 'comun/neumaticos-barro.ogg')
    guardar(bucle(leer('blindado-torreta.ogg', 0.05, 1.82), 3, 0.7), 'blindado/torreta.ogg')
    guardar(bucle(leer('blindado-orugas-chirrido.ogg'), 3.6, 0.6), 'blindado/orugas-chirrido.ogg')


if __name__ == '__main__':
    main()
