#!/usr/bin/env python3
"""Arma los sonidos de armas, pasos, vidrios, explosiones, etc. a partir de grabaciones CC0
(ver licencias/sonidos.txt). Uso: python armar.py <carpeta con ref/ man/ gen/> <src/sonidos>
Cada disparo sale de un arma real distinta; cada recarga se monta con las piezas grabadas de esa
arma, puestas en los momentos de la animación (src/gunplay.js)."""
import sys, os, subprocess, numpy as np
from scipy.signal import butter, sosfiltfilt, sosfilt, fftconvolve, resample_poly
SR = 44100; IN, OUT = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(17)
cache = {}
def leer(f):
    if f not in cache:
        for d in ('ref', 'man', 'gen'):
            for e in ('wav', 'ogg', 'mp3', 'flac'):
                p = f'{IN}/{d}/{f}.{e}'
                if os.path.exists(p) and f not in cache:
                    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
                    x = np.frombuffer(r, np.float32).astype(float); cache[f] = x - x.mean()
    return cache[f]
def filtro(x, tipo, fc, n=2, fase=False): s = butter(n, fc, tipo, fs=SR, output='sos'); return (sosfilt if fase else sosfiltfilt)(s, x)
hp = lambda x, f, n=2: filtro(x, 'high', f, n, True)
lp = lambda x, f, n=2: filtro(x, 'low', f, n, True)
def tono(x, k):  # k > 1: más agudo y más corto
    if abs(k - 1) < .004: return x
    n = int(len(x) / k); return np.interp(np.arange(n) * k, np.arange(len(x)), lp(x, min(20000, SR / 2 / k * .92), 4) if k > 1 else x)
def fundido(x, a=.001, z=.02):
    x = x.copy(); n, m = max(1, int(a * SR)), max(1, int(z * SR)); m = min(m, len(x)); n = min(n, len(x))
    x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m) ** 1.5; return x
def corte(f, a, b, k=1., z=.03, g=1., paso=60):
    x = fundido(leer(f)[int(max(0, a) * SR):int(b * SR)], .002, z); x = hp(x, paso); x = tono(x, k); return x / (abs(x).max() + 1e-9) * g
def env(x, t): n = int(t * SR); return np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same') + 1e-12)
def suma(dur, *capas):
    y = np.zeros(int(dur * SR))
    for t, x in capas:
        i = int(t * SR); n = min(len(x), len(y) - i)
        if n > 0: y[i:i + n] += x[:n]
    return y
def limita(x, pico=.92, empuje=1.):
    x = x / (abs(x).max() + 1e-9) * empuje; return np.tanh(x) / np.tanh(empuje) * pico
def guardar(nombre, x, kbps=96, pico=.92):
    x = x / (abs(x).max() + 1e-9) * pico; p = f'{OUT}/{nombre}.mp3'; os.makedirs(os.path.dirname(p), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', '-write_xing', '1', p], input=x.astype(np.float32).tobytes(), check=True)
    print(f'{nombre:28s} {len(x)/SR:5.2f}s {os.path.getsize(p)//1024:4d} kB')

# ---------- Disparos ----------
# toma, tono, cuerpo (dB en graves), brillo (dB en agudos), cola (s), nivel de la cola, empuje
DISPAROS = {
    0: ('ar', 1.0, 3, 3, .50, .16, 2.4), 1: ('1917', .98, 1, 5, .85, .22, 2.6), 2: ('m45', 1.0, 4, 0, .30, .10, 2.0),
    3: ('bersa', .94, 4, 3, .32, .12, 2.0), 4: ('1911', .93, 6, 0, .42, .14, 2.3), 7: ('sks', 1.05, 4, 3, .42, .15, 2.6),
    8: ('tikka', .94, 0, 6, 1.25, .30, 2.8), 10: ('ak', .97, 5, 1, .52, .17, 2.7), 11: ('nova', .88, 7, 0, .80, .24, 3.0),
    12: ('mk3', .80, 7, -2, .24, .08, 1.9), 13: ('mosin', 1.04, 4, 4, .95, .24, 2.6), 14: ('m1894', .95, 5, 0, .50, .17, 2.8),
    15: ('ppq', 1.0, 4, 1, .30, .11, 2.0), 16: ('sw642', .92, 6, 5, .75, .22, 2.8), 17: ('ppsh', 1.06, 3, 0, .22, .08, 1.9)}
def disparo(toma, k, cuerpo, brillo, cola, nivel, empuje):
    x = leer(toma); i = np.argmax(abs(x) > .2 * abs(x).max()); L = .42 + cola
    x = x[max(0, i - int(.003 * SR)):i + int((L + .2) * SR)]; x = hp(tono(x, k), 38); x /= abs(x).max()
    # Compresión: el estampido manda, pero el cuerpo y la cola se oyen.
    e = env(x, .006); x = x * (np.maximum(e, .004) / e.max()) ** -.34; x /= abs(x).max()
    t = np.arange(len(x)) / SR; x = x * np.exp(-np.maximum(0, t - .08) / (cola * .75))  # seca y definida
    g = lp(x, 210); a = hp(x, 3200); x = x + g * (10 ** (cuerpo / 20) - 1) + a * (10 ** (brillo / 20) - 1); x /= abs(x).max()
    # Cola de campo abierto: reflejos sueltos y ruido que se apaga, más grave con el tiempo.
    n = int((cola + .35) * SR); t = np.arange(n) / SR; r = rng.standard_normal(n) * np.exp(-t / (cola / 2.6)) * np.minimum(1, t / .02)
    r = lp(r, 2600) * .7 + lp(r, 700) * 1.6
    for d in np.sort(rng.uniform(.03, cola, 7)): r[int(d * SR)] += rng.choice((-1, 1)) * 30 * np.exp(-d / (cola / 2))
    w = fftconvolve(x[:int(.16 * SR)], lp(r, 3000)); w /= abs(w).max()
    y = suma(L, (0, x), (.012, w * nivel)); y = limita(y, .95, empuje); return fundido(y, .0008, min(.3, L * .4))
for gun, v in DISPAROS.items(): guardar(f'armas/disparo-{gun}', disparo(*v), 112, .95)

# ---------- Recargas ----------
SEG = {0: 2.4, 1: 2.7, 2: 2.1, 3: 1.6, 4: 1.85, 7: 5.2, 8: 3.6, 10: 2.6, 11: 2.8, 12: 2.2, 13: 2.9, 14: 3.3, 15: 1.55, 16: 2.5, 17: 1.75}
# (momento, grabación, desde, hasta, tono, volumen). El golpe cae justo en el momento.
R = {
    0: [(.35, 'D_5', 1.23, 1.46, 1, .5), (.604, 'D_4', 1.255, 1.42, 1, .9), (.928, 'D_13', 1.235, 1.36, 1, 1)],
    1: [(.35, 'N_11', .46, .66, .95, .5), (.604, 'N_10', .85, 1.0, .92, .9), (.88, 'U_3', .50, .66, .96, .7), (.928, 'U_4', 1.76, 1.92, .94, 1)],
    2: [(.35, 'G_9', 0, .4, 1, .5), (.604, 'G_8', 0, .3, 1, .9), (.928, 'G_10', 0, .3, 1.05, 1)],
    3: [(.3, 'F_5', .93, 1.17, 1, .45), (.73, 'F_4', 1.175, 1.32, 1, .9), (.927, 'F_17', .985, 1.1, 1, 1)],
    4: [(.3, 'A_5', .195, .36, .95, .5), (.73, 'A_4', .895, 1.06, .95, .9), (.85, 'A_8', .505, .62, .96, .7), (.927, 'A_11', .735, .88, .94, 1)],
    7: [(.13, 'O_4', 1.0, 1.22, 1.1, .6), (.35, 'N_11', .45, .7, .78, .6), (.604, 'N_10', .845, 1.05, .74, .9), (.8, 'O_5', 1.11, 1.32, .85, .9), (.928, 'P_8', .845, 1.05, .82, 1)],
    8: [(.13, 'W_9', .42, .72, 1, .8), (.35, 'W_5', 1.07, 1.28, 1, .5), (.604, 'W_4', 1.205, 1.38, 1, .8), (.875, 'W_12', .52, .86, 1, .8), (.928, 'W_6', 4.345, 4.5, 1, .9)],
    10: [(.35, 'C_11', .295, .5, 1, .6), (.604, 'C_10', .295, .46, 1, .9), (.88, 'C_12', .90, 1.09, 1, .8), (.928, 'C_13', .175, .34, 1, 1)],
    11: [(.35, 'N_3', .88, 1.05, .95, .6), (.604, 'N_2', .785, .94, .9, .9), (.88, 'O_4', 1.0, 1.2, 1.08, .8), (.928, 'O_5', 1.115, 1.32, 1, 1)],
    12: [(.35, 'G_9', 0, .4, 1.18, .45), (.604, 'G_8', 0, .3, 1.16, .8), (.928, 'Q_9', .845, 1.0, .92, 1)],
    13: [(.35, 'D_5', 1.23, 1.5, .84, .5), (.604, 'D_4', 1.255, 1.45, .84, .9), (.928, 'D_11', .415, .58, .88, 1)],
    14: [(.35, 'C_11', .295, .55, .8, .7), (.604, 'C_10', .295, .5, .78, 1), (.88, 'C_0', .33, .5, .9, .8), (.928, 'C_1', .345, .52, .88, 1)],
    15: [(.3, 'X_5', 1.355, 1.55, 1, .5), (.73, 'X_4', .885, 1.05, 1, .9), (.927, 'X_17', 1.155, 1.3, 1, 1)],
    16: [(.1, 'V_14', 1.55, 1.75, 1, .8), (.22, 'V_3', 1.16, 1.45, 1, .6), (.5, 'V_18', 1.33, 1.5, 1, .5), (.73, 'V_18', 3.485, 3.66, 1, .8), (.885, 'V_15', .95, 1.12, 1, 1), (.927, 'V_13', .56, .9, 1.1, .35)],
    17: [(.3, 'R_6', .54, .76, 1.05, .45), (.73, 'R_5', .385, .56, 1.05, .8), (.927, 'R_18', .455, .6, 1.08, 1)]}
def evento(f):  # cuándo está el golpe más fuerte de una toma
    x = leer(f); return np.argmax(env(x, .004)) / SR
for gun, lista in R.items():
    T = SEG[gun]; capas = []
    for u, f, a, b, k, v in lista:
        if a == 0: c = evento(f); a, b = c - .06, c + b * .6
        x = corte(f, a, b, k, .05, v); p = np.argmax(env(x, .003) > .35 * env(x, .003).max()) / SR
        capas.append((max(0, u * T - p), x))
    # Mano y tela: baja al portacargadores y vuelve.
    tela = lambda k, v: tono(hp(leer('velcro3')[int(.2 * SR):int(.5 * SR)], 500), k) * v
    capas += [(.41 * T, fundido(lp(tela(.8, .16), 5000), .05, .12)), (.08 * T, fundido(lp(tela(.62, .08), 2600), .08, .15))]
    y = suma(T, *capas); y[:8] = 0; guardar(f'armas/recarga-{gun}', limita(y, .9, 1.3), 80, .9)

# ---------- Gatillo en seco ----------
for n, (f, k) in {'fusil': ('D_16', 1), 'kr': ('C_7', 1), 'pistola': ('X_18', 1), 'acero': ('A_19', 1), 'cerrojo': ('W_13', 1), 'escopeta': ('N_18', .95), 'subfusil': ('Q_13', .95), 'revolver': ('V_5', 1)}.items():
    c = evento(f); guardar(f'armas/seco-{n}', corte(f, c - .025, c + .13, k, .06), 80)

# ---------- Pasos ----------
def paso(f, k=1., bajo=9000, peso=.35, dur=.3):
    x = leer(f); i = np.argmax(abs(x) > .06 * abs(x).max()); x = fundido(x[max(0, i - 80):i + int(dur * SR)], .001, .08); x = lp(hp(tono(x, k), 70), bajo); x /= abs(x).max()
    t = np.arange(int(.09 * SR)) / SR; g = np.sin(2 * np.pi * (95 * t - 260 * t * t)) * np.exp(-t / .022)
    return limita(suma(len(x) / SR, (0, x * .85), (0, g * peso)), .9, 1.4)
for i, f in enumerate(('arenaL1', 'arenaR1', 'arenaL2', 'arenaR2', 'arenaL3', 'arenaR3')): guardar(f'pasos/tierra-{i+1}', paso(f, .9, 7000, .4), 72)
for i, f in enumerate(('pasto1', 'pasto2', 'pasto3', 'pasto4')): guardar(f'pasos/pasto-{i+1}', paso(f, .92, 6500, .45), 72)
for i, f in enumerate(('piedraL1', 'piedraR1', 'piedraL2', 'piedraR2')): guardar(f'pasos/piedra-{i+1}', paso(f, .86, 5200, .5), 72)

# ---------- Vidrio, puertas ----------
for i, (a, b, c) in enumerate((('vidrio6', 'vidriocae2', 'bvidrio1'), ('vidrio4', 'vidriocae4', 'bvidrio2'), ('vidrio3', 'vidriocae3', 'bvidrio3'))):
    n = lambda f: hp(leer(f), 250) / abs(leer(f)).max()
    guardar(f'mundo/vidrio-{i+1}', limita(suma(1.35, (0, n(c) * .9), (.008, tono(n(a), .92)), (.42, tono(n(b), .95) * .45)), .92, 1.8), 96)
n = lambda f: leer(f) / abs(leer(f)).max()
guardar('mundo/puerta-abre', limita(suma(.6, (0, n('abre2')), (.12, tono(n('DoorOpen')[int(.24 * SR):], .8) * .6)), .9, 1.4), 80)
guardar('mundo/puerta-cierra', limita(suma(.6, (0, n('cierra03')), (.02, n('cierra02')[int(.05 * SR):int(.4 * SR)] * .5)), .9, 1.6), 80)

# ---------- Cuerpo a cuerpo, balazo en el cuerpo, caída ----------
for i, f in enumerate(('knife_slice', 'knife_slice2')): guardar(f'mundo/tajo-{i+1}', fundido(lp(hp(tono(leer(f), .85), 260), 8000), .004, .08), 80)
for i, (a, b) in enumerate((('impact_punch_medium_000', 'hueso_Wet_Break_4'), ('impact_punch_medium_002', 'hueso_Wet_Break_8'), ('impact_punch_medium_004', 'hueso_Wet_Break_2'))):
    w = lp(hp(leer(b), 300), 3800); w = fundido(w[int(.08 * SR):int(.26 * SR)], .002, .1)
    guardar(f'mundo/carne-{i+1}', limita(suma(.36, (0, n(a)), (.006, w / abs(w).max() * .5)), .92, 1.8), 80)
for i, (a, b) in enumerate((('impact_punch_heavy_000', 'arenaL1'), ('impact_punch_heavy_003', 'arenaR3'))):
    guardar(f'mundo/caida-{i+1}', limita(suma(.7, (0, tono(n(a), .8)), (.03, lp(tono(n(b), .7), 3500) * .45), (.2, tono(n('impact_punch_medium_001'), .75) * .4), (.21, lp(tono(n('arenaR2'), .8), 3000) * .3)), .92, 1.7), 80)

# ---------- Explosiones ----------
def explosion(semilla, k, dur, grave):
    r = np.random.default_rng(semilla); t = np.arange(int(dur * SR)) / SR
    boom = np.sin(2 * np.pi * np.cumsum(28 + 62 * np.exp(-t / .09)) / SR) * np.exp(-t / .38) * np.minimum(1, t / .002)
    ruido = r.standard_normal(len(t)); aire = (lp(ruido, 900) * 2.2 * np.exp(-t / .28) + lp(ruido, 260) * 4 * np.exp(-t / .8)) * np.minimum(1, t / .003)
    e = tono(n('exdull'), k); c = n('exmec')[:int(.35 * SR)] * .5; b = tono(n('blast2'), .8) * .7
    capas = [(0, boom * grave), (0, aire * .32), (0, e * .95), (0, fundido(c, .001, .2)), (0, b)]
    for f in ('roca1', 'roca3', 'roca5', 'roca7'):  # escombros que llueven
        capas.append((r.uniform(.45, .9) + r.uniform(0, .7), lp(tono(n(f), r.uniform(.6, .9)), 4200) * r.uniform(.06, .13)))
    return fundido(limita(suma(dur, *capas), .95, 2.1), .0008, .8)
for i in range(2): guardar(f'mundo/explosion-{i+1}', explosion(5 + i, (.86, .98)[i], 3.4, 1.), 112, .95)
t = np.arange(int(3.2 * SR)) / SR; r = rng.standard_normal(len(t))
lej = lp(r, 170, 3) * 5 * np.exp(-t / .75) * np.minimum(1, t / .05) + lp(r, 420) * .8 * np.exp(-t / .3) * np.minimum(1, t / .03) + lp(tono(n('exdull'), .7), 330)[:len(t)].copy() if len(tono(n('exdull'), .7)) >= len(t) else lp(r, 170, 3) * 5 * np.exp(-t / .75)
guardar('mundo/explosion-lejos', fundido(limita(lej, .92, 1.8), .02, 1.), 80)

# ---------- Bala rebotada: golpe en la chapa y silbido que se aleja girando ----------
for i, (f0, f1, dur, giro) in enumerate(((3400, 950, .85, 34), (2700, 700, 1.05, 26), (4100, 1500, .65, 41))):
    t = np.arange(int(dur * SR)) / SR; u = t / dur; f = f1 + (f0 - f1) * np.exp(-2.6 * u); fase = 2 * np.pi * np.cumsum(f) / SR
    vibra = .55 + .45 * np.sin(2 * np.pi * np.cumsum(giro * (1 - .45 * u)) / SR); r = rng.standard_normal(len(t))
    aire = np.zeros(len(t)); q = 0j; w = np.exp(1j * 2 * np.pi * f / SR) * .985
    for j in range(len(t)): q = q * w[j] + r[j]; aire[j] = q.real
    y = (np.sin(fase + .8 * np.sin(fase * .5)) * .5 + aire / abs(aire).max() * .9) * vibra * np.minimum(1, t / .012) * np.exp(-2.4 * u)
    x = hp(leer(f'metal{i+1}'), 400); guardar(f'mundo/rebote-{i+1}', fundido(suma(dur, (0, x[:int(.25 * SR)] / abs(x).max() * .8), (.008, y * .6)), .001, .25), 80)

# ---------- Vendaje ----------
guardar('mundo/venda-abre', limita(suma(.75, (0, hp(leer('velcro1'), 400)[int(.13 * SR):int(.46 * SR)] / .5), (.36, lp(tono(n('rasga'), .55), 7000) * .7)), .9, 1.2), 72)
for i, f in enumerate(('velcro2', 'velcro3')): x = lp(hp(tono(leer(f), .5), 300), 2400); guardar(f'mundo/venda-vuelta-{i+1}', fundido(x[int(.2 * SR):int(.62 * SR)], .1, .2), 64)
guardar('mundo/venda-fin', limita(suma(.5, (0, lp(tono(n('rasga'), .7), 8000)), (.13, n('impact_punch_medium_003') * .35)), .9, 1.2), 72)

# ---------- Fuego (bucle) y pájaros ----------
x = hp(leer('fuego2'), 60); d = int(.5 * SR); m = len(x) - d; y = x[:m].copy(); w = np.linspace(0, 1, d); y[:d] = x[:d] * np.sqrt(w) + x[m:m + d] * np.sqrt(1 - w)
r = np.random.default_rng(3)
for _ in range(38):  # chasquidos de la madera y la goma
    i = r.integers(0, m - 900); q = int(r.uniform(90, 700)); y[i:i + q] += r.standard_normal(q) * np.exp(-np.arange(q) / (q / 5)) * r.uniform(.05, .3) * abs(x).max()
guardar('mundo/fuego', y, 72); print('fuego', m / SR)
for i, f in enumerate(('bosque2', 'bosque4', 'bosque5')): guardar(f'mundo/pajaros-{i+1}', fundido(lp(hp(leer(f), 1300, 4), 9000), .15, .5), 64)
