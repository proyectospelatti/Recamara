"""Agacharse, pararse, tirarse, levantarse y arrastrarse. Cada gesto es UNA toma real y entera de tela gruesa que se mueve
(no pedazos pegados, que sonaban a roce cortado), con el crujido leve de las correas y, al ir al piso, la mano y el
cuerpo que apoyan sobre la tierra, sin golpe seco. Grabaciones CC0 (ver licencias/sonidos.txt).
Uso: python3 herramientas/sonidos/posturas.py <carpeta con manta*, tela*, cuero* y arena*>"""
import os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfiltfilt
SR = 44100
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/sonidos/cuerpo/')
R = sys.argv[1]
def leer(f):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(R, f), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True).stdout
    return np.frombuffer(b, np.float32).astype(np.float64)
def banda(x, lo, hi): return sosfiltfilt(butter(2, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def env(x, s=.025):
    n = int(s * SR); return np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same'))
# El gesto: lo que rodea al momento más fuerte de la toma, con entrada y salida suaves. Devuelve dónde quedó ese momento.
def gesto(f, antes, despues, lo=170, hi=6500, cual=0):
    x = banda(leer(f), lo, hi); e = env(x)
    for _ in range(cual): i = int(np.argmax(e)); e[max(0, i - SR // 3):i + SR // 3] = 0
    i = int(np.argmax(e)); a, b = max(0, i - int(antes * SR)), min(len(x), i + int(despues * SR)); y = x[a:b].copy(); p = i - a
    y[:p] *= np.sin(np.linspace(0, np.pi / 2, p)) ** 1.5; y[p:] *= np.cos(np.linspace(0, np.pi / 2, len(y) - p)) ** 1.3
    # Se emparejan los picos: que se oiga el movimiento entero y no un tirón.
    g = env(y, .04); y /= (g + .35 * g.max())
    # Los chasquidos sueltos de la toma se redondean: tela, nunca un clic.
    for _ in range(3): y /= np.sqrt(np.mean(y ** 2)); y = 2.1 * np.tanh(y / 2.1)
    return banda(y, lo, hi), p
def pon(o, xp, t, v):
    x, p = xp; i = int(t * SR) - p; a = max(0, -i); n = min(len(x) - a, len(o) - max(0, i)); o[max(0, i):max(0, i) + n] += x[a:a + n] * v
def apoyo(k, hi): # la palma, la rodilla o el pecho en la tierra
    x = banda(leer(f'arena{k}.flac'), 70, hi); p = int(np.argmax(env(x, .012))); x = x.copy(); n = min(p, int(.012 * SR)); x[p - n:p] *= np.linspace(0, 1, n); x[:p - n] = 0
    return x / np.sqrt(np.mean(x[p:p + SR // 8] ** 2)), p
def peso(largo, f): # el bulto del cuerpo: grave, redondo, sin chasquido
    t = np.arange(int(largo * SR)) / SR; x = np.sin(2 * np.pi * (f * t + 9 * (1 - np.exp(-t * 26)) / 26)) * np.minimum(1, t / .014) * np.exp(-t * 17); return x, int(.014 * SR)
def cierra(o, nombre, pico):
    n = int(.12 * SR); o = o.copy(); o[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2; o[:300] *= np.linspace(0, 1, 300); o *= pico / np.max(np.abs(o))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', D + nombre + '.mp3'], input=o.astype(np.float32).tobytes(), check=True)
vacio = lambda s: np.zeros(int(s * SR))
arena = ['L1', 'L2', 'L3', 'R1', 'R2', 'R3']
for i in range(3):
    # Agacharse: la tela se dobla en las piernas y las correas ceden.
    o = vacio(.72); pon(o, gesto(['tela1.wav', 'tela2.wav', 'tela6.wav'][i], .2, .36), .24, .1); pon(o, gesto(f'cuero{i + 1}.wav', .1, .25, 250, 3200), .33, .028)
    cierra(o, f'agachar-{i + 1}', .34)
    # Pararse: el mismo género que se estira, más liviano.
    o = vacio(.7); pon(o, gesto(['tela4.wav', 'tela5.wav', 'tela7.wav'][i], .16, .34, 220, 7000), .22, .1); pon(o, gesto(f'cuero{4 - i}.wav', .08, .22, 250, 3000), .16, .02)
    cierra(o, f'parar-{i + 1}', .28)
    # Tirarse: baja, la mano, y el cuerpo que se acuesta con toda la ropa encima.
    o = vacio(1.2); pon(o, gesto(['tela3.wav', 'manta6.wav', 'tela2.wav'][i], .24, .34), .26, .075); pon(o, apoyo(arena[i], 2600), .37, .05); pon(o, peso(.3, 58 + 5 * i), .58, .42)
    pon(o, apoyo(arena[i + 3], 1900), .585, .1); pon(o, gesto(['manta4.wav', 'manta3.wav', 'manta5.wav'][i], .07, .46, 150, 5200), .64, .105)
    cierra(o, f'tirar-{i + 1}', .55)
    # Levantarse del piso: empuja, trae la rodilla y sube.
    o = vacio(1.15); pon(o, gesto(['manta3.wav', 'manta6.wav', 'manta4.wav'][i], .2, .4, 170, 5600), .26, .085); pon(o, apoyo(arena[5 - i], 2300), .45, .05); pon(o, gesto(['tela6.wav', 'tela1.wav', 'tela3.wav'][i], .2, .34), .74, .075)
    cierra(o, f'levantar-{i + 1}', .36)
    # Arrastrarse: la ropa y el antebrazo sobre la tierra.
    o = vacio(.6); pon(o, gesto(['manta6.wav', 'manta4.wav', 'manta3.wav'][i], .2, .3, 200, 4200, i % 2), .26, .09); pon(o, apoyo(arena[(i * 2 + 1) % 6], 2200), .2, .045)
    cierra(o, f'arrastre-{i + 1}', .3)
