"""Barco de abastecimiento costero, 26 m: casco de planos curvos con proa lanzada, bodega con carga, grúa y puente a popa.
Uso: python blender/barco.py  →  src/modelos/barco.bin   (proa hacia -z, línea de agua en y = 0)"""
import os, sys, math, json, struct, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Matrix
import taller as T
from taller import nodo, lado, frente, planta, torno, cano, gira, c_frente, c_lado
from livianos import loft, interp, espejo, cerrado, CHAPA, NEGRO, ACERO, GRIS, TUBO
from camion import cajon, bidon
pi, sin, cos = math.pi, math.sin, math.cos
ESC = 16.0
CASCO, FONDO, CUBIERTA, BLANCO, NARANJA = 0x3c4a52, 0x7a3326, 0x6a4a3a, 0xc9c7bb, 0xb8602a
# Medio ancho en cubierta y en la línea de agua, y altura de la borda, a lo largo del barco.
MANGA = [(-13, .05), (-12.2, .95), (-10.5, 2.0), (-8, 2.75), (-4, 3.1), (4, 3.1), (9, 3.0), (12, 2.6), (13, 2.3)]
AGUA = [(-13, .02), (-12.2, .18), (-10.5, .95), (-8, 1.95), (-4, 2.75), (4, 2.85), (9, 2.6), (12, 1.9), (13, 1.5)]
BORDA = [(-13, 3.6), (-10.5, 3.05), (-7, 2.45), (-3, 2.15), (6, 2.1), (13, 2.5)]
def casco():
    nodo('casco'); R, Q = [], []
    zs = [-13 + 26 * i / 44 for i in range(45)]
    for z in zs:
        a, b, h = interp(z, MANGA), interp(z, AGUA), interp(z, BORDA); q = -1.3 + max(0, (-z - 9.5) * .28); half = []
        for i in range(8): v = i / 7; half.append((a + (b - a) * v ** 1.7 + .03 * sin(pi * v), h - (h - .12) * v))
        rojo = [(b * (1 - v ** 3.2), .12 + (q - .12) * (1 - (1 - v) ** 1.6)) for v in [i / 6 for i in range(7)]]
        R.append([(-x, y, z) for x, y in half] + [(x, y, z) for x, y in half[::-1]]); Q.append([(-x, y, z) for x, y in rojo] + [(x, y, z) for x, y in rojo[::-1][1:]])
    loft('steel', CASCO, R); loft('steel', FONDO, Q)
    # Cubierta, regala redondeada, defensas de goma y anclas.
    loft('steel', CUBIERTA, [[(-interp(z, MANGA) * .96, interp(z, BORDA) - .55, z), (interp(z, MANGA) * .96, interp(z, BORDA) - .55, z), (interp(z, MANGA) * .96, interp(z, BORDA) - .7, z), (-interp(z, MANGA) * .96, interp(z, BORDA) - .7, z)] for z in zs[2:]])
    def s_(s):
        cano('steel', BLANCO, [(s * interp(z, MANGA), interp(z, BORDA) + .02, z) for z in zs[::3]], .075, 8, 3)
        cano('rubber', NEGRO, [(s * (interp(z, MANGA) + .05), interp(z, BORDA) - .62, z) for z in zs[6::4]], .10, 8, 3)
        for z in (-5.5, -1, 3.5, 7.5): torno('rubber', NEGRO, sorted([(s * 3.12, .16), (s * 3.18, .38), (s * 3.34, .42), (s * 3.42, .34), (s * 3.42, .16)]), (.95, z), 20, 'x')
        for i in range(9): z = -11 + i * .95; x, y = s * interp(z, MANGA) * .97, interp(z, BORDA); cano('steel', BLANCO, [(x, y, z), (x, y + .75, z)], .02, 6, 1)
        for k in (.4, .75): cano('steel', BLANCO, [(s * interp(z, MANGA) * .97, interp(z, BORDA) + k, z) for z in [-11.6 + i * 1.0 for i in range(9)]], .018, 6, 2)
        torno('steel', NEGRO, [(-10.9, .02), (-10.88, .16), (-10.7, .16), (-10.68, .02)], (s * 1.55, 2.0), 14, 'z')
    espejo(s_)
    # Brazola de la bodega y carga apilada.
    for q in ((-2.15, -6.2), (-2.15, 4.4)): planta('steel', NARANJA, [(q[0], q[1], .05), (-q[0], q[1], .05), (-q[0], q[1] + .14, .05), (q[0], q[1] + .14, .05)], 1.5, 2.35, .03)
    espejo(lambda s: planta('steel', NARANJA, [(s * 2.02, -6.2), (s * 2.16, -6.2), (s * 2.16, 4.54), (s * 2.02, 4.54)], 1.5, 2.35, .03))
def carga():
    nodo('carga')
    i = 0
    for z in (-5.2, -3.6, -2.0, 1.0, 2.6, 3.7):
        for x in (-1.25, 0, 1.25):
            i += 1
            if i % 7 == 3: bidon(x, z, (0x4a5a50, 0x6b3a2a)[i % 2], 1.6); bidon(x + .1, z + .62, 0x4a5a50, 1.6)
            else: cajon(x, 1.6, z, 1.06, .9 + .3 * (i % 3), 1.2, (0x7a6644, 0x6d5939, 0x4a5238)[i % 3], .05 * sin(i * 3))
def puente():
    nodo('casco')
    def caseta(z0, z1, w, y0, y1, r):
        R = []
        for y, k in ((y0, 1), (y0 + .1, 1), (y1 - .12, .985), (y1, .95)): R.append([(math.copysign(abs(cos(a)) ** .35, cos(a)) * w * k, y, (z0 + z1) / 2 + math.copysign(abs(sin(a)) ** .35, sin(a)) * (z1 - z0) / 2 * k) for a in [2 * pi * i / 40 for i in range(40)]])
        loft('steel', BLANCO, R)
    caseta(6.2, 11.6, 2.25, 1.7, 4.1, .3); caseta(6.5, 10.2, 1.95, 4.1, 6.3, .3)
    planta('steel', NARANJA, [(-2.15, 6.2, .5), (2.15, 6.2, .5), (2.15, 10.6, .5), (-2.15, 10.6, .5)], 6.3, 6.46, .05)
    for i in range(5): x = -1.44 + i * .72; frente('polymer', 0x101a20, [(x - .29, 5.05, .08), (x + .29, 5.05, .08), (x + .27, 5.85, .08), (x - .27, 5.85, .08)], 6.42, 6.52, .01)
    def v(s):
        for z in (7.2, 8.2, 9.2): lado('polymer', 0x101a20, [(z - .34, 5.05, .08), (z + .34, 5.05, .08), (z + .34, 5.85, .08), (z - .34, 5.85, .08)], .10, .01, s * 1.93)
        for z in (7.2, 8.6, 10.0): torno('polymer', 0x101a20, sorted([(s * 2.18, .22), (s * 2.29, .20)]), (3.0, z), 18, 'x'); torno('steel', ACERO, sorted([(s * 2.18, .28), (s * 2.27, .27)]), (3.0, z), 18, 'x')
        torno('steel', NARANJA, sorted([(s * 2.30, .2), (s * 2.34, .34), (s * 2.42, .34), (s * 2.46, .2)]), (3.4, 9.3), 20, 'x')
    espejo(v)
    # Chimenea ovalada, palo con luces y radar, y grúa de carga con su cable.
    loft('steel', NARANJA, [[(.55 * cos(a), y, 10.95 + k + .8 * sin(a)) for a in [2 * pi * i / 24 for i in range(24)]] for y, k in ((4.0, 0), (5.9, .25), (6.6, .35))]); loft('steel', NEGRO, [[(.56 * cos(a), y, 10.95 + k + .81 * sin(a)) for a in [2 * pi * i / 24 for i in range(24)]] for y, k in ((6.1, .28), (6.62, .35))])
    cano('steel', BLANCO, [(0, 6.4, 8.6), (0, 9.4, 8.7)], .08, 10, 1, .04); cano('steel', BLANCO, [(-1.0, 8.3, 8.66), (1.0, 8.3, 8.66)], .03, 7, 1); frente('steel', ACERO, [(-.7, 7.3, .05), (.7, 7.3, .05), (.7, 7.48, .05), (-.7, 7.48, .05)], 8.3, 8.42, .02)
    torno('steel', NARANJA, [(1.6, .42), (1.7, .34), (5.2, .30), (5.3, .36), (5.5, .36), (5.55, .1)], (0, 5.4), 20, 'y')
    for s in (-1, 1): cano('steel', NARANJA, [(s * .22, 5.2, 5.2), (s * .12, 6.7, -1.5)], .075, 8, 1)
    for i in range(9): t = (i + .5) / 9; cano('steel', NARANJA, [(-.22 + .1 * t, 5.2 + 1.5 * t, 5.2 - 6.7 * t), (.22 - .1 * t, 5.2 + 1.5 * t, 5.2 - 6.7 * t)], .03, 6, 1)
    cano('steel', NEGRO, [(0, 5.5, 5.4), (0, 6.7, -1.5)], .018, 5, 1); cano('steel', NEGRO, [(0, 6.65, -1.5), (0, 4.0, -1.5)], .018, 5, 1); cano('steel', ACERO, [(0, 4.0, -1.5), (.12, 3.85, -1.5), (.10, 3.65, -1.5), (-.06, 3.62, -1.5), (-.1, 3.74, -1.5)], .035, 7, 4)
    for x, z in ((-1.0, -9.0), (1.0, -9.0), (-1.7, 12.0), (1.7, 12.0)): y = interp(z, BORDA) - .55; torno('steel', NEGRO, [(y, .16), (y + .35, .13), (y + .4, .19), (y + .46, .19), (y + .5, .1)], (x, z), 14, 'y')
    torno('steel', GRIS, [(-.7, .18), (-.65, .34), (-.55, .34), (-.5, .22), (.5, .22), (.55, .34), (.65, .34), (.7, .18)], (2.65, -9.6), 18, 'x')
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); buf, tabla = bytearray(), []
    casco(); carga(); puente()
    for _, _, _, me, _ in T.PIECES: me.transform(Matrix.Scale(1 / ESC, 4))
    print('barco', T.exportar(buf, tabla, 'barco'), 'triángulos', flush=True)
    cab = json.dumps({'paleta': T.PALETA, 'tabla': tabla}, separators=(',', ':')).encode(); cab += b' ' * (-len(cab) % 4)
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'modelos', 'barco.bin')
    open(d, 'wb').write(zlib.compress(struct.pack('<I', len(cab)) + cab + bytes(buf), 9)); print('barco.bin', os.path.getsize(d) // 1024, 'kB')
