"""Agacharse, pararse, tirarse y levantarse: se arman con grabaciones que ya están en el juego (equipo de un soldado
corriendo, botas en la tierra, un cuerpo que cae), acomodadas en los tiempos de cada movimiento. Antes se usaba el
velcro de la venda en cámara lenta y un soplido sintetizado. Uso: python3 herramientas/sonidos/posturas.py"""
import os, subprocess
import numpy as np
from scipy.signal import butter, sosfilt
SR = 44100
D = os.path.join(os.path.dirname(__file__), '../../src/sonidos/')
def leer(f):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', D + f + '.mp3', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True).stdout
    return np.frombuffer(b, np.float32).astype(np.float64)
def filtro(x, tipo, f): return sosfilt(butter(2, f, tipo, fs=SR, output='sos'), x)
def tono(x, k): return np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)
def borde(x, a, b):
    x = x.copy(); a, b = int(a * SR), int(b * SR)
    x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2; x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x
def norma(x): return x / (np.sqrt(np.mean(x ** 2)) + 1e-9)
# Trozos de equipo: tela, correas y cargadores entre pisada y pisada (sin el golpe de la bota).
def trozos(f, largo):
    x = filtro(leer(f), 'highpass', 260); n = int(largo * SR)
    e = [(np.sqrt(np.mean(x[i:i + n] ** 2)), i) for i in range(int(.3 * SR), len(x) - n - SR // 4, int(.11 * SR))]
    e.sort(); m = e[int(len(e) * .45):int(len(e) * .85)] # ni silencio ni golpe
    return x, [i for _, i in m]
trote, it = trozos('equipo-trotar', .5); corre, ic = trozos('equipo-correr', .5)
rng = np.random.default_rng(17)
def roce(largo, k=.86, agudo=5200):
    x, ii = (trote, it) if rng.random() < .5 else (corre, ic); i = ii[rng.integers(len(ii))]
    y = tono(x[i:i + int(largo * SR * k) + 40], k)
    return norma(filtro(y, 'lowpass', agudo))
bota = [filtro(tono(leer(f'pasos/tierra-{i}'), .84), 'lowpass', 3000) for i in range(1, 7)]
cae = [filtro(tono(leer(f'mundo/caida-{i}'), .9), 'lowpass', 1500) for i in (1, 2)]
def pon(o, x, t, v):
    i = int(t * SR); n = min(len(x), len(o) - i); o[i:i + n] += x[:n] * v
def una(l, i): x = l[i % len(l)]; return x / np.max(np.abs(x))
def cierra(o, nombre, pico):
    o = filtro(o, 'highpass', 45); o = np.tanh(o * 1.1); o = borde(o, .008, .09); o *= pico / np.max(np.abs(o))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', D + 'cuerpo/' + nombre + '.mp3'], input=o.astype(np.float32).tobytes(), check=True)
    return o
os.makedirs(D + 'cuerpo', exist_ok=True)
for i in range(3):
    j = rng.uniform(-.02, .02, 8)
    # Agacharse (0,42 s): la tela se estira, la rodilla apoya y el equipo se acomoda.
    o = np.zeros(int(.72 * SR)); pon(o, borde(roce(.36), .12, .16), 0, .055); pon(o, una(bota, i), .27 + j[0], .30); pon(o, borde(roce(.24, .95, 6500), .02, .18), .33 + j[1], .06)
    cierra(o, f'agachar-{i + 1}', .5)
    # Pararse (0,5 s): empuja con la bota y todo el peso sube.
    o = np.zeros(int(.78 * SR)); pon(o, una(bota, i + 2), .03, .2); pon(o, borde(roce(.42), .08, .2), .06 + j[2] / 2 + .01, .06); pon(o, borde(roce(.24, 1, 6500), .02, .18), .42 + j[3], .045)
    cierra(o, f'parar-{i + 1}', .45)
    # Tirarse (0,72 s): mano y rodillas, después el pecho contra el piso con todo lo que lleva encima.
    o = np.zeros(int(1.12 * SR)); pon(o, borde(roce(.45), .12, .18), 0, .06); pon(o, una(bota, i + 1), .24 + j[4], .3); pon(o, una(bota, i + 4), .37 + j[5], .36)
    pon(o, una(cae, i), .56, .62); pon(o, borde(roce(.42, .9, 6500), .01, .3), .575, .13); pon(o, borde(roce(.3), .08, .2), .8 + j[6], .04)
    cierra(o, f'tirar-{i + 1}', .8)
    # Levantarse del piso (0,85 s): se empuja con los brazos, trae una rodilla y después la bota.
    o = np.zeros(int(1.1 * SR)); pon(o, borde(roce(.5), .12, .2), 0, .07); pon(o, una(bota, i + 3), .34 + j[7], .3); pon(o, borde(roce(.45, .92), .1, .2), .42, .07); pon(o, una(bota, i), .72 + j[0], .24)
    cierra(o, f'levantar-{i + 1}', .55)
    # Arrastrarse: codo y panza sobre la tierra.
    o = np.zeros(int(.5 * SR)); pon(o, borde(roce(.4, .8, 2600), .14, .2), .02, .09); pon(o, borde(filtro(una(bota, i + 1), 'lowpass', 1100), .03, .1), .1 + j[1] / 2, .2)
    cierra(o, f'arrastre-{i + 1}', .4)
