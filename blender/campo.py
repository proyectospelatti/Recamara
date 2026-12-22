# Objetos del entorno de los dos mapas, modelados en Blender.   python blender/campo.py
# Escribe src/modelos/campo.bin. Origen: el piso, al centro; frente hacia -z salvo que se diga otra cosa.
import os, sys, json, math, struct, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, taller as T, numpy as np
from taller import *
from mathutils.bvhtree import BVHTree
KIND = {'paint': 0, 'wood': 1, 'cloth': 2, 'clay': 3, 'rust': 4, 'steel': 5, 'leaf': 6, 'burnt': 8}
R = np.random.default_rng(7)
pi, cos, sin = math.pi, math.cos, math.sin
NEGRO, HIERRO, GOMA = 0x26241f, 0x4a4844, 0x23221f
MAD, MAD2, GRIS_M = 0x8a6a48, 0x6b5138, 0x8f8574
nodo('m')
def an(r=1.): return float(R.uniform(-r, r))
def libre(mat, col, V, F, **k):
    me = bpy.data.meshes.new('l'); me.from_pydata([tuple(v) for v in V], [], F); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    return cerrar(me, mat, col, simple=True, desgaste=False, **k)
def tela(mat, col, f, nu, nv, **k):
    """Superficie (u, v en 0..1) -> punto."""
    if T.LITE: nu, nv = max(2, nu // 3), max(2, nv // 3)
    V = [f(i / nu, j / nv) for i in range(nu + 1) for j in range(nv + 1)]
    F = [(i * (nv + 1) + j, i * (nv + 1) + j + 1, (i + 1) * (nv + 1) + j + 1, (i + 1) * (nv + 1) + j) for i in range(nu) for j in range(nv)]
    me = bpy.data.meshes.new('t'); me.from_pydata([tuple(v) for v in V], [], F); me.update(); return cerrar(me, mat, col, simple=True, desgaste=False, **k)
def palo(col, a, b, r, r1=None, mat='wood', n=8, k=1, torcido=0):
    a, b = Vector(a), Vector(b); pts = [a.lerp(b, i / 3) for i in range(4)]
    if torcido:
        for p in pts[1:3]: p += Vector((an(torcido), 0, an(torcido)))
    cano(mat, col, pts, r, n, k if torcido else 1, r1)
def tabla(col, c, t, giro=(0, 0, 0), mat='wood', b=.008):
    x, y, z = (v / 2 for v in t); me = malla([Vector((-z, -y)), Vector((z, -y)), Vector((z, y)), Vector((-z, y))], -x, x, 'x')
    m = Matrix.Translation(c) @ Matrix.Rotation(giro[1], 4, 'Y') @ Matrix.Rotation(giro[0], 4, 'X') @ Matrix.Rotation(giro[2], 4, 'Z')
    return cerrar(me, mat, col, b, vueltas=1, giro=m, simple=True, desgaste=False)
def piedra(col, c, d, mat='clay', giro=0, s=2):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1 if T.LITE else s, radius=1); q = an(9)
    for v in bm.verts:
        k = .82 + .3 * abs(sin(v.co.x * 5.1 + v.co.y * 3.7 + v.co.z * 4.3 + q)); v.co = Vector((v.co.x * d[0] / 2 * k, v.co.y * d[1] / 2 * k, v.co.z * d[2] / 2 * k))
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); return cerrar(me, mat, col, giro=Matrix.Translation(c) @ Matrix.Rotation(giro, 4, 'Y'), simple=True, desgaste=False)
def rueda(r, w, x, y, z, llanta=0xb0442c, tacos=0, mat='paint', goma='cloth'):
    h = w / 2; s = 1 if x > 0 else -1
    torno(goma, GOMA, [(x - h * .8, r * .6), (x - h, r * .78), (x - h * .85, r * .96), (x - h * .4, r), (x + h * .4, r), (x + h * .85, r * .96), (x + h, r * .78), (x + h * .8, r * .6)], (y, z), 26, 'x')
    torno(mat, llanta, sorted([(x - h * .55, r * .62), (x + h * .55, r * .62)]), (y, z), 22, 'x')
    torno(mat, llanta, [(x + s * h * .55, r * .56), (x + s * h * .62, r * .3), (x + s * h * .95, r * .22), (x + s * h, r * .1)], (y, z), 16, 'x')
    for i in range(0 if T.LITE else tacos):
        a = 2 * pi * i / tacos
        for q in (-1, 1):
            g = Matrix.Translation((x + q * h * .42, y, z)) @ Matrix.Rotation(a + q * .09, 4, 'X') @ Matrix.Translation((0, r + .008, 0)) @ Matrix.Rotation(q * .55, 4, 'Y')
            cerrar(malla([Vector((-.03, -.02)), Vector((.03, -.02)), Vector((.022, .028)), Vector((-.022, .028))], -h * .56, h * .56, 'x'), goma, GOMA, giro=g, simple=True, desgaste=False)
    if not T.LITE:
        for i in range(6):
            a = i * pi / 3; torno('steel', HIERRO, sorted([(x + s * h * .6, .018), (x + s * h * .72, .015)]), (y + r * .4 * cos(a), z + r * .4 * sin(a)), 6, 'x')

def rueda_quemada(s, r, x0, x1, y, z, col=0x4a3a2e, agujeros=0):
    """Llanta sin goma: pestañas, garganta, disco hundido con agujeros y maza. s: lado de afuera."""
    a, b = s * x0, s * x1; w = b - a; q = lambda t: a + w * t; f = w / abs(w) * .02
    torno('burnt', col, [(a, r * .5), (a, r * .9), (a - f * .2, r), (a + f, r), (a + f * 1.6, r * .86), (q(.5), r * .8), (b - f * 1.6, r * .86), (b - f, r), (b + f * .2, r), (b, r * .9), (q(.8), r * .8), (q(.62), r * .72), (q(.55), r * .42), (q(.7), r * .3), (q(1.02), r * .27), (q(1.06), r * .2), (q(1.06), .01)], (y, z), 14 if T.LITE else 24, 'x')
    for i in range(0 if T.LITE else agujeros):
        t = 2 * pi * i / agujeros; c = (y + r * .57 * cos(t), z + r * .57 * sin(t)); torno('burnt', 0x15100d, sorted([(q(.57), r * .1), (q(.64), r * .1)]), c, 10, 'x')
        t += pi / agujeros; torno('burnt', 0x2c231c, sorted([(q(.68), r * .05), (q(.8), r * .04)]), (y + r * .36 * cos(t), z + r * .36 * sin(t)), 6, 'x')

# ---------- Campo ----------
def tractor():
    P, P2 = 0x9c3f2b, 0x7d3323
    for s in (-1, 1): rueda(.76, .36, s * .74, .76, .62, 0xb9a05a, 18); rueda(.42, .2, s * .6, .42, -1.2, 0xb9a05a)
    # Capó de chapa curva con parrilla, block del motor, radiador y caja.
    frente('paint', P, [(-.25, .82, .05), (.25, .82, .05), (.27, 1.2, .1), (.17, 1.36, .12), (-.17, 1.36, .12), (-.27, 1.2, .1)], -1.5, -.12, .02)
    frente('paint', P2, [(-.28, .7, .06), (.28, .7, .06), (.3, 1.2, .12), (.19, 1.4, .13), (-.19, 1.4, .13), (-.3, 1.2, .12)], -1.58, -1.48, .015)
    for i in range(0 if T.LITE else 7): tabla(NEGRO, (0, .84 + i * .065, -1.585), (.4, .022, .02), mat='steel', b=.004)
    frente('steel', HIERRO, [(-.19, .5, .04), (.19, .5, .04), (.21, .84), (-.21, .84)], -1.3, .1, .02)
    for i in range(0 if T.LITE else 4): torno('steel', 0x6d675c, [(.19, .035), (.27, .035), (.29, .02)], (.76, -1.05 + i * .2), 10, 'x')
    lado('paint', P2, [(-.15, .5, .06), (-.15, 1.05, .1), (.55, .98, .1), (.95, .86, .1), (.95, .52, .08)], .42, .03)
    torno('steel', HIERRO, [(-.62, .075), (.62, .075)], (.76, .62), 14, 'x'); torno('steel', HIERRO, [(-.56, .04), (.56, .04)], (.42, -1.2), 10, 'x'); tabla(HIERRO, (0, .56, -1.2), (.16, .3, .14), mat='steel', b=.02)
    # Guardabarros en arco sobre las ruedas grandes.
    for s in (-1, 1):
        arco = [(.62 + .86 * cos(a), .76 + .86 * sin(a)) for a in np.linspace(.12 * pi, .97 * pi, 7)]
        lado('paint', P, banda(arco, .022, 3), .4, .006, x=s * .72)
        lado('paint', P2, [(q[0], q[1]) for q in arco] + [(.62 - .3, .8), (.62 + .3, .85)], .02, .004, x=s * .53)
        tabla(HIERRO, (s * .36, .5, .02), (.34, .03, .34), mat='steel', b=.006)
    # Asiento de chapa perforada, volante, escape y focos.
    tela('steel', 0x8c7a4a, lambda u, v: Vector(((u - .5) * .46, 1.12 + .16 * (2 * u - 1) ** 2 + .22 * max(0, v - .55) ** 1.5 * 3, .5 + v * .42)), 9, 8)
    palo(HIERRO, (0, .95, .8), (0, 1.12, .7), .03, mat='steel'); palo(HIERRO, (0, 1.05, -.05), (0, 1.42, .2), .018, mat='steel')
    c = [(.2 * cos(a), 1.43 + .2 * sin(a) * .5, .21 + .2 * sin(a) * -.86) for a in np.linspace(0, 2 * pi, 13)]; cano('steel', NEGRO, c, .013, 7, 2)
    for a in (0, 2.1, 4.2): palo(NEGRO, (0, 1.42, .2), (.19 * cos(a), 1.43 + .19 * sin(a) * .5, .21 - .19 * sin(a) * .86), .009, mat='steel')
    cano('burnt', 0x5a4a3e, [(.16, 1.3, -.85), (.16, 1.62, -.85), (.16, 1.98, -.85), (.16, 2.06, -.8)], .032, 10, 3)
    torno('burnt', 0x5a4a3e, [(1.5, .03), (1.53, .055), (1.78, .055), (1.81, .03)], (.16, -.85), 12, 'y')
    for s in (-1, 1): torno('steel', 0xb9b6a4, [(-1.52, .07), (-1.46, .085), (-1.38, .06)], (s * .36, 1.18), 14)
    lado('steel', HIERRO, [(.9, .44), (.9, .5), (1.35, .47), (1.35, .42)], .1, .008)
def acoplado(carga=True):
    for s in (-1, 1):
        for z in (-.95, .95): rueda(.4, .17, s * .82, .4, z, 0x6b5138, 0, 'wood')
    for s in (-1, 1): tabla(MAD2, (s * .42, .66, 0), (.1, .14, 3.2))
    for i in range(3 if T.LITE else 9): n = 3 if T.LITE else 9; w = 3.3 / n; tabla([MAD, 0x7c5f41, 0x94754f][i % 3], (0, .76, -1.65 + w * (i + .5)), (1.86, .05, w - .02))
    for z in (-.95, .95): torno('steel', HIERRO, [(-.78, .035), (.78, .035)], (.4, z), 8, 'x'); tabla(MAD2, (0, .53, z), (1.0, .14, .12))
    for s in (-1, 1):
        for z in (-1.58, -.55, .55, 1.58): tabla(MAD2, (s * .92, 1.12, z), (.06, .72, .07), (0, 0, -s * .1))
        for y in (.95, 1.2, 1.42): tabla(MAD, (s * (.93 + (y - .78) * .1), y, 0), (.03, .11, 3.3))
    for y in (1.0, 1.3): tabla(MAD, (0, y, 1.64), (1.84, .12, .03))
    cano('wood', MAD2, [(0, .5, -1.6), (0, .46, -2.3), (0, .3, -2.9)], .045, 8, 3); cano('steel', HIERRO, [(-.06, .29, -2.92), (0, .27, -3.04), (.06, .29, -2.92)], .016, 6, 4)
    if carga:
        for i, (x, y, z, w) in enumerate([(-.42, 1.02, -1.05, 1), (.42, 1.02, -1.05, 1), (-.42, 1.02, 0, 1), (.42, 1.02, .02, 1), (-.42, 1.02, 1.05, 1), (.42, 1.02, 1.04, 1), (-.4, 1.46, -.5, 1), (.42, 1.46, -.45, 1), (0, 1.46, .6, 0)]):
            fardo(x, y, z, w, i)
def fardo(x, y, z, w=1, i=0, col=0xc9a650):
    a, b, c = (.8, .44, .98) if w else (1., .44, .8); g = Matrix.Translation((x, y, z)) @ Matrix.Rotation(an(.05), 4, 'Y')
    me = malla(redondear([(-c / 2, -b / 2, .05), (c / 2, -b / 2, .05), (c / 2, b / 2, .05), (-c / 2, b / 2, .05)]), -a / 2, a / 2, 'x')
    cerrar(me, 'cloth', [col, 0xb8923f, 0xd4b45e][i % 3], .035, vueltas=1, giro=g, simple=True, desgaste=False)
    if not T.LITE:
        for q in (-.2, .2): cano('cloth', 0x7a6238, [g @ Vector((q, b / 2 + .004, -c / 2)), g @ Vector((q, b / 2 + .006, 0)), g @ Vector((q, b / 2 + .004, c / 2))], .006, 5, 1)
def pila_fardos():
    k = 0
    for y, n in ((.22, 3), (.66, 2), (1.1, 1)):
        for i in range(n):
            for j in (-1, 1): fardo((i - (n - 1) / 2) * .83 + an(.03), y, j * .5 + an(.03), 1, k); k += 1
    if not T.LITE:
        for i in range(26): a = R.uniform(0, 6.28); d = R.uniform(1.1, 1.75); palo(0xc9a650, (d * cos(a), .015, d * sin(a)), (d * cos(a) + an(.2), .02, d * sin(a) + an(.2)), .006, mat='cloth', n=4)
def arado():
    lado('burnt', 0x7a3f2a, [(-1.1, .52), (-1.1, .62), (1.0, .62), (1.0, .52)], .09, .01, x=-.34); lado('burnt', 0x7a3f2a, [(-1.1, .52), (-1.1, .62), (1.0, .62), (1.0, .52)], .09, .01, x=.34)
    for z in (-1.0, 0, .95): tabla(0x7a3f2a, (0, .57, z), (.8, .09, .09), mat='burnt')
    cano('burnt', 0x6a3a28, [(-.34, .57, -1.05), (0, .5, -1.9), (0, .42, -2.2)], .035, 7, 2); cano('burnt', 0x6a3a28, [(.34, .57, -1.05), (0, .5, -1.9)], .035, 7, 1)
    for z, s in ((-.55, 1), (.55, -1)):
        for i in range(7):
            x = -1.05 + i * .35; me = torno_malla([(-.012, .27), (.012, .27), (.03, .16), (.03, .02)], (0, 0), 16, 'x')
            cerrar(me, 'steel', 0x6d675c, giro=Matrix.Translation((x, .25, z + x * .22 * s)) @ Matrix.Rotation(-.22 * s, 4, 'Y'), simple=True, desgaste=False)
        cano('steel', HIERRO, [(-1.1, .25, z - 1.1 * .22 * s), (1.1, .25, z + 1.1 * .22 * s)], .022, 7, 1)
        for x in (-.34, .34): palo(0x7a3f2a, (x, .28, z + x * .22 * s), (x, .54, z), .03, mat='burnt')
def molino_agua():
    H = 7.6
    for i in (-1, 1):
        for j in (-1, 1): palo(0x8b8d88, (i * .95, -.1, j * .95), (i * .12, H, j * .12), .04, .028, 'steel', 6)
    for k in range(5):
        y0, y1 = H * k / 5, H * (k + 1) / 5; a, b = .95 - .83 * y0 / H, .95 - .83 * y1 / H
        for i in range(4):
            c0, c1 = [((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))][i]
            palo(0x83857f, (c0[0] * b, y1, c0[1] * b), (c1[0] * b, y1, c1[1] * b), .016, None, 'steel', 5)
            if not T.LITE: palo(0x83857f, (c0[0] * a, y0, c0[1] * a), (c1[0] * b, y1, c1[1] * b), .011, None, 'steel', 4)
    for i in range(0 if T.LITE else 16): palo(0x83857f, (-.14 - .5 * (1 - i / 16) * .6, .5 + i * .42, -.95 + .83 * (.5 + i * .42) / H - .03), (.14 + .5 * (1 - i / 16) * .6, .5 + i * .42, -.95 + .83 * (.5 + i * .42) / H - .03), .012, None, 'steel', 4)
    planta('wood', MAD2, [(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)], H - .55, H - .5, 0); cano('steel', HIERRO, [(0, -.1, 0), (0, H, 0)], .02, 6, 1)
    torno('steel', 0x6d675c, [(-.45, .1), (-.4, .13), (.3, .13), (.36, .06)], (0, H + .15), 12)
    palo(0x83857f, (0, H + .15, .3), (0, H + .2, 1.75), .022, None, 'steel', 6); lado('steel', 0x9c9f96, [(1.35, H - .12), (1.35, H + .5), (1.75, H + .62), (2.35, H + .7), (2.2, H + .2), (2.35, H - .3), (1.75, H - .2)], .02, .004)
    # Tanque australiano de chapa al costado, con agua.
    c = (2.9, .4); torno('steel', 0x8a8c86, [(-.05, 1.5), (.95, 1.5), (.98, 1.53), (1.0, 1.5), (.98, 1.46), (.1, 1.45), (.08, .1)], c, 34, 'y'); torno('steel', 0x2f4a4a, [(.78, 1.45), (.8, 1.44), (.8, .02)], c, 26, 'y')
    for y in (.3, .62): torno('steel', 0x7b7d78, [(y - .02, 1.5), (y, 1.53), (y + .02, 1.5)], c, 34, 'y')
    cano('steel', HIERRO, [(.05, .5, 0), (.8, 1.2, .15), (1.6, 1.22, .3), (1.75, 1.0, .33)], .03, 8, 4)
def aspas():
    # Rueda de chapas inclinadas (eje z) con su cola; gira en el juego.
    for i in range(9 if T.LITE else 18):
        a = 2 * pi * i / (9 if T.LITE else 18); g = Matrix.Rotation(a, 4, 'Z')
        V = [g @ Vector(p) for p in ((.42, -.05, -.05), (1.28, -.17, -.1), (1.28, .17, .1), (.42, .05, .05))]; libre('steel', 0xa7a9a1 if i % 5 else 0x7d5a45, V, [(0, 1, 2, 3)])
    for r in (.5, 1.15): cano('steel', 0x7b7d78, [(r * cos(t), r * sin(t), .02) for t in np.linspace(0, 2 * pi, 19)], .012, 5, 1)
    for i in range(6): palo(0x7b7d78, (0, 0, .02), (1.15 * cos(i * pi / 3), 1.15 * sin(i * pi / 3), .02), .012, None, 'steel', 5)
    torno('steel', HIERRO, [(-.08, .06), (.12, .08), (.16, .05)], (0, 0), 12)
def cerco():
    # Tramo de 3 m: poste, dos varillas y cinco hilos con su comba.
    palo(0x7a6a55, (-1.5, -.2, 0), (-1.5 + an(.03), 1.22, an(.03)), .058, .05, 'wood', 8, 1, .012)
    for x in (-.5, .5): palo(0x8a7a62, (x, .06, 0), (x + an(.03), 1.08, an(.02)), .016, None, 'wood', 5)
    for i, y in enumerate((.22, .43, .64, .85, 1.05)):
        d = [.012, .03, .02, .015, .03][i]; pts = [(-1.5, y, .05), (-.75, y - d, .03), (0, y - d * 1.4, .03), (.75, y - d, .03), (1.5, y, .05)]
        cano('steel', 0x77736a, pts, .0055, 4, 1)
        if not T.LITE and i in (3, 4):
            for k in range(13): x = -1.38 + k * .23; palo(0x77736a, (x - .012, y - d - .016, .02), (x + .012, y - d + .016, .045), .003, None, 'steel', 3)
def tranquera():
    for x in (-1.75, 1.75): palo(MAD2, (x, -.3, 0), (x, 1.5, 0), .095, .085, 'wood', 10)
    for y in (.28, .52, .76, 1.0, 1.22): tabla(0x9a8a72 if y != .76 else 0x87765f, (0, y, 0), (3.3, .11, .035))
    for x in (-1.55, 0, 1.55): tabla(0x87765f, (x, .75, .035), (.11, 1.08, .035))
    tabla(0x87765f, (0, .75, .05), (3.35, .1, .03), (0, 0, .29))
    for y in (.4, 1.1): tabla(HIERRO, (-1.62, y, .05), (.3, .05, .02), mat='steel', b=.004)
def cartel():
    palo(MAD2, (0, -.3, 0), (0, 2.35, 0), .06, .052, 'wood', 8, 1, .01)
    for y, s, c in ((2.05, 1, 0xa39170), (1.72, -1, 0x94825f), (1.4, 1, 0xa39170)):
        p = [(s * -.35, y - .12), (s * .62, y - .12), (s * .84, y), (s * .62, y + .12), (s * -.35, y + .12)]
        frente('wood', c, p if s > 0 else p[::-1], .05, .085, .008); 
        if not T.LITE: tabla(0x4a4032, (s * .15, y + .02, .09), (.5, .035, .006), b=0); tabla(0x4a4032, (s * .1, y - .045, .09), (.36, .025, .006), b=0)
def espantapajaros():
    palo(MAD2, (0, -.2, 0), (0, 1.75, 0), .035, None, 'wood', 7); palo(MAD2, (-.78, 1.36, 0), (.78, 1.42, 0), .026, None, 'wood', 6)
    tela('cloth', 0x6f4a3a, lambda u, v: Vector(((.2 + .12 * v) * cos(u * 2 * pi) + .01 * sin(u * 31), 1.42 - v * .74, (.13 + .07 * v) * sin(u * 2 * pi))), 18, 7)
    for s in (-1, 1): tela('cloth', 0x6f4a3a, lambda u, v, s=s: Vector((s * (.14 + v * .52), 1.4 + .03 * v + .075 * sin(u * 2 * pi) - .05 * v * (sin(u * 2 * pi) < 0), .075 * cos(u * 2 * pi))), 10, 5)
    piedra(0xc4ab7c, (0, 1.64, 0), (.27, .32, .27), 'cloth'); torno('cloth', 0xa8873f, [(1.7, .34), (1.72, .345), (1.76, .16), (1.92, .13), (1.95, .02)], (0, .01), 18, 'y')
    for s in (-1, 1):
        for i in range(0 if T.LITE else 7): palo(0xc9a650, (s * .66, 1.4, 0), (s * (.8 + an(.06)), 1.36 + an(.09), an(.09)), .005, None, 'cloth', 3)
    for i in range(4 if T.LITE else 12): a = i / 12 * 2 * pi; palo(0xc9a650, (.27 * cos(a), .72, .18 * sin(a)), (.3 * cos(a) + an(.05), .5 + an(.06), .2 * sin(a)), .006, None, 'cloth', 3)
def colmenas():
    for i, (x, c) in enumerate(((-.8, 0xd9d2bd), (0, 0x9fb3b0), (.8, 0xd8c48c))):
        for y, h in ((.34, .24), (.6, .24), (.84, .2)) if i != 1 else ((.34, .24), (.6, .24)): tabla(c, (x + an(.01), y, 0), (.46, h, .54), (0, an(.03), 0), 'paint', .01)
        top = .97 if i != 1 else .75; tabla(0x8a8c86, (x, top, 0), (.52, .05, .6), mat='steel', b=.008)
        for q in (-.17, .17): tabla(MAD2, (x + q, .11, 0), (.06, .22, .46))
        tabla(NEGRO, (x, .25, -.273), (.26, .025, .012), mat='cloth', b=0); piedra(0x8d877b, (x + .05, top + .08, .05), (.2, .12, .16))
def bebedero():
    lado('clay', 0xa9a394, [(-1.3, -.1), (-1.3, .55, .03), (1.3, .55, .03), (1.3, -.1)], .8, .025, cortes=[c_lado([(-1.18, .16, .05), (1.18, .16, .05), (1.18, .7), (-1.18, .7)], -.29, .29)])
    planta('steel', 0x31504c, [(-.29, -1.18), (.29, -1.18), (.29, 1.18), (-.29, 1.18)], .4, .43, 0)
    cano('steel', HIERRO, [(-.5, 0, -1.1), (-.5, .75, -1.1), (-.36, .86, -1.08), (-.2, .7, -1.05)], .022, 8, 4)
    for i in range(0 if T.LITE else 9): piedra(0x6a5a44, (an(.9) + (.6 if i % 2 else -.6), .01, an(1.6)), (.3, .07, .24))

def hojita(col, p, u, w, lob=False):
    """Hoja con forma (punta, lóbulos y nervio doblado): p centro, u hacia la punta, w de costado."""
    if T.LITE: return libre('leaf', col, [p - u, p - u * .25 - w * .9, p + u, p - u * .25 + w * .9], [(0, 1, 2, 3)])
    n = u.cross(w).normalized() * w.length * .28
    q = [(-1, 0), (-.95, .55), (-.35, 1.0), (-.1, .62), (.35, .8), (.45, .36)] if lob else [(-1, 0), (-.8, .5), (-.35, .85), (.15, .72), (.6, .36)]
    P = [p + u * a + w * b + n * b for a, b in q] + [p + u] + [p + u * a - w * b + n * b for a, b in q[:0:-1]]
    m = len(q); libre('leaf', col, P, [tuple(range(m + 1)), tuple([0] + list(range(m, len(P))))])

# ---------- Sembrados (cada molde es un metro de surco) ----------
def hoja_larga(base, dir, largo, ancho, caida, col):
    d = Vector((cos(dir), 0, sin(dir))); w = Vector((-sin(dir), 0, cos(dir))) * ancho; n = 2 if T.LITE else 4; V, F = [], []
    for i in range(n + 1):
        t = i / n; p = Vector(base) + d * largo * t * (1 - .15 * t) + Vector((0, largo * (.55 * t - caida * t * t), 0)); k = sin(pi * min(1, .22 + t * .78)); V += [p - w * k + Vector((0, .02 * k, 0)), p, p + w * k + Vector((0, .02 * k, 0))]
        if i: a = 3 * (i - 1); F += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    me = bpy.data.meshes.new('h'); me.from_pydata([tuple(v) for v in V], [], F); me.update(); cerrar(me, 'leaf', col, simple=True, desgaste=False)
def maiz():
    if T.LITE:
        for k in range(3):
            x = -.34 + k * .34 + an(.05); z = an(.09); h = 2.05 + an(.2); a = Vector((x, 0, z)); b = Vector((x + an(.06), h, z)); w = Vector((.02, 0, 0)); libre('leaf', 0x7f8f45, [a - w, a + w, b + w, b - w], [(0, 1, 2, 3)])
            for i in range(5):
                q = R.uniform(0, 6.28); d = Vector((cos(q), 0, sin(q))); s = Vector((-sin(q), 0, cos(q))) * .06; c = Vector((x, .3 + i * .34, z)); m = c + d * .33 + Vector((0, .2, 0)); libre('leaf', [0x6f8a3a, 0x7f9444, 0x93994f][i % 3], [c, m - s, c + d * .62 + Vector((0, -.06, 0)), m + s], [(0, 1, 2, 3)])
        return
    for k in range(3):
        x = -.34 + k * .34 + an(.05); z = an(.09); h = 2.0 + an(.2); palo(0x7f8f45, (x, 0, z), (x + an(.06), h, z + an(.06)), .017, .009, 'leaf', 5); a = R.uniform(0, 6)
        for i in range(4 if T.LITE else 7): hoja_larga((x, .3 + i * (h - .6) / (4 if T.LITE else 7), z), a + i * 2.5, .62 + an(.1), .04, 1.05, [0x6f8a3a, 0x7f9444, 0x93994f][int(R.integers(3))])
        if not T.LITE:
            for i in range(5): palo(0xc2a65a, (x, h - .02, z), (x + an(.11), h + .2 + an(.05), z + an(.11)), .004, None, 'leaf', 3)
            piedra(0xb7b765, (x + .05, 1.05 + an(.1), z), (.07, .26, .07), 'leaf', s=1)
def trigo():
    for k in range(9 if T.LITE else 26):
        x, z = an(.5), an(.3); h = .84 + an(.12); q = (x + an(.1), h, z + an(.1)); c = [0xc9a850, 0xb99845, 0xd6ba66][k % 3]
        w = Vector((.011 if not T.LITE else .03, 0, 0)); a = Vector((x, 0, z)); b = Vector(q); libre('leaf', c, [a - w, a + w, b + w * .5, b - w * .5], [(0, 1, 2, 3)])
        t = b + (b - a).normalized() * .13; u = Vector((.02 if not T.LITE else .045, 0, .012)); libre('leaf', c, [b, b + (t - b) * .4 + u, t, b + (t - b) * .4 - u], [(0, 1, 2, 3)])
def girasol():
    if T.LITE:
        for k in range(3):
            x = -.33 + k * .33 + an(.05); z = an(.12); h = 1.42 + an(.16); a = Vector((x, 0, z)); b = Vector((x, h, z)); w = Vector((.018, 0, 0)); libre('leaf', 0x7c8a43, [a - w, a + w, b + w, b - w], [(0, 1, 2, 3)])
            for i in range(3):
                q = i * 2.4 + k; d = Vector((cos(q), -.25, sin(q))); hojita(0x6e883d, Vector((x, .4 + i * .3, z)) + d * .18, d * .18, Vector((-sin(q), 0, cos(q))) * .13)
            c = Vector((x, h, z - .07)); P = [c + Vector((.19 * cos(i * pi / 4), .18 * sin(i * pi / 4), .05 * sin(i * pi / 4))) for i in range(8)]; libre('leaf', 0xffc52e, P, [tuple(range(8))])
            libre('leaf', 0x4a3320, [c + Vector((.1 * cos(i * pi / 3), .1 * sin(i * pi / 3), -.02 + .03 * sin(i * pi / 3))) for i in range(6)], [tuple(range(6))])
        return
    for k in range(3):
        x = -.33 + k * .33 + an(.05); z = an(.12); h = 1.42 + an(.16); palo(0x7c8a43, (x, 0, z), (x, h, z - .02), .016, .012, 'leaf', 5)
        for i in range(3 if T.LITE else 6):
            a = i * 2.4 + k; b = Vector((x, .35 + i * .16, z)); d = Vector((cos(a), -.25, sin(a))); w = Vector((-sin(a), 0, cos(a))); hojita([0x5f7a35, 0x6e883d][i % 2], b + d * .17, d * .17, w * .12)
        g = Matrix.Translation((x, h, z - .05)) @ Matrix.Rotation(-.32, 4, 'X'); torno_ = torno_malla([(-.02, .02), (-.035, .09), (.0, .1), (.02, .04)], (0, 0), 12); cerrar(torno_, 'leaf', 0x4a3320, giro=g, simple=True, desgaste=False)
        n = 8 if T.LITE else 15
        for i in range(n): a = 2 * pi * i / n; r = Vector((cos(a), sin(a), 0)); t = Vector((-sin(a), cos(a), 0)); libre('leaf', 0xffcf3a if i % 2 else 0xffb92a, [g @ (r * .085 - t * .025), g @ (r * .19 + Vector((0, 0, -.02))), g @ (r * .085 + t * .025)], [(0, 1, 2)])
def vid():
    # Tramo de espaldera de 3 m.
    palo(0x7a6a55, (-1.5, -.2, 0), (-1.5, 1.75, 0), .045, None, 'wood', 7)
    for y in (.85, 1.25, 1.62): cano('steel', 0x77736a, [(-1.5, y, 0), (0, y - .02, 0), (1.5, y, 0)], .005, 4, 1)
    for x in (-.9, .1, 1.05):
        cano('wood', 0x5a4533, [(x, 0, 0), (x + .05, .35, .04), (x - .04, .7, -.02), (x + .02, .92, 0)], .034, 7, 2, .022); cano('wood', 0x5a4533, [(x - .5, 1.0, .02), (x, .9, 0), (x + .5, 1.02, -.02)], .015, 5, 2)
    for i in range(20 if T.LITE else 92):
        p = Vector((R.uniform(-1.5, 1.5), R.uniform(.72, 1.78), an(.2))); s = R.uniform(.09, .15) * (1.9 if T.LITE else 1); a = R.uniform(0, 6.28); u = Vector((cos(a), an(.6), sin(a) * .5)).normalized() * s; w = u.cross(Vector((an(.4), an(.4), 1))).normalized() * s
        hojita([0x5c7a33, 0x6f8a3c, 0x7f8f40, 0x8a7a3a][int(R.integers(4))], p, u, w * .95, True)
    for i in range(0 if T.LITE else 9):
        x, y = R.uniform(-1.3, 1.3), R.uniform(.7, .95)
        for q in range(5): piedra(0x4a2f4a, (x + an(.03), y - q * .035, an(.03)), (.055, .055, .055), 'leaf', s=1)

# ---------- Piedra, guerra y restos ----------
def ruina():
    # Resto de capilla: muro con arco y otro más bajo en ángulo. La mitad de las piedras a la vista.
    A = [(-2.6, -.3), (-2.6, 2.3), (-2.2, 2.75), (-1.7, 2.6), (-1.3, 3.3), (-.6, 3.55), (.2, 3.4), (.55, 2.95), (1.1, 3.05), (1.5, 2.3), (1.95, 2.2), (2.2, 1.4), (2.6, 1.2), (2.6, -.3)]
    arco = [(-1.35, -.5), (-1.35, 1.35)] + [(-.45 + .9 * cos(a), 1.35 + .95 * sin(a)) for a in np.linspace(pi, 0, 5 if T.LITE else 11)] + [(.45, -.5)]
    cerrar(malla(redondear(A), -.28, .28, 'z'), 'clay', 0xb3a58c, .03, cortes=[c_frente(arco, -.6, .6)], simple=True, desgaste=False)
    B = [(.28, -.3), (.28, 2.0), (.9, 1.75), (1.4, 1.1), (2.1, 1.2), (2.7, .6), (3.2, .5), (3.2, -.3)]
    cerrar(malla(redondear(B), -2.6, -2.08, 'x'), 'clay', 0xa99b82, .03, simple=True, desgaste=False)
    if not T.LITE:
        for i in range(13):   # dovelas del arco
            a = pi * i / 12; g = Matrix.Translation((-.45 + 1.03 * cos(a), 1.35 + 1.08 * sin(a), 0)) @ Matrix.Rotation(a, 4, 'Z'); cerrar(malla([Vector((-.14, -.115)), Vector((.14, -.13)), Vector((.14, .13)), Vector((-.14, .115))], -.32, .32, 'z'), 'clay', [0xc2b498, 0xb09f84][i % 2], .02, giro=g, simple=True, desgaste=False)
        for i in range(46):
            x, y = R.uniform(-2.5, 2.4), R.uniform(0, 3.1); top = np.interp(x, [p[0] for p in A[1:-1]], [p[1] for p in A[1:-1]])
            if y > top - .25 or (-1.6 < x < .7 and y < 2.45): continue
            for s in (-1, 1): tabla([0xbdaf95, 0x9f9178, 0xaea087][i % 3], (x, y, s * .275), (R.uniform(.28, .5), R.uniform(.16, .26), .05), mat='clay', b=.02)
    for i in range(5 if T.LITE else 17): a = R.uniform(-.4, 3.5); d = R.uniform(.7, 2.6); s = R.uniform(.2, .55); piedra([0xb3a58c, 0x9f9178, 0xa7977b][i % 3], (cos(a) * d * .9, s * .22, .5 + abs(sin(a)) * d * .7), (s * 1.3, s * .8, s))
def crater():
    n = 14 if T.LITE else 34
    def f(u, v):
        a = u * 2 * pi; r = v * (2.5 + .22 * sin(a * 3 + 1) + .16 * sin(a * 7)); k = r / 1.55; y = .34 * math.exp(-((k - 1) / .28) ** 2) * (1 + .3 * sin(a * 5 + 2)) + (.05 if k < .8 else 0) - .05 * max(0, k - 1.35) * 4
        return Vector((r * cos(a), max(-.12, y) + .02, r * sin(a)))
    V = [f(i / n, j / 9) for i in range(n) for j in range(10)]; F = [(i * 10 + j, i * 10 + j + 1, ((i + 1) % n) * 10 + j + 1, ((i + 1) % n) * 10 + j) for i in range(n) for j in range(9)]
    for c, a, b in ((0x2a241d, 0, 3), (0x4f4231, 3, 6), (0x6a593f, 6, 9)): libre('clay', c, V, [q for q in F if a <= q[0] % 10 < b])
    for i in range(3 if T.LITE else 15): a = R.uniform(0, 6.28); d = R.uniform(1.3, 2.7); s = R.uniform(.12, .34); piedra(0x5c4e3a, (d * cos(a), .16 if d < 1.9 else .04, d * sin(a)), (s * 1.3, s * .8, s))
def tanque_quemado():
    H, H2 = 0x5b4a38, 0x4d4a3a
    frente('burnt', H, [(-1.05, .45), (1.05, .45), (1.05, .8), (1.62, .86), (1.62, 1.12, .04), (1.2, 1.36, .05), (-1.2, 1.36, .05), (-1.62, 1.12, .04), (-1.62, .86), (-1.05, .8)], -2.45, 2.75, .03, cortes=[c_lado([(-3, 1.6), (-3, .3), (-2.05, .2), (-2.6, .85), (-1.4, 1.5)], -2, 2)] if not T.LITE else [])
    lado('burnt', H2, [(-2.85, .8, .05), (-1.5, 1.34), (-1.4, 1.2), (-2.4, .5)], 2.9, .02)
    for s in (-1, 1):
        for i in range(6): z = -1.95 + i * .84; rueda_quemada(s, .37, 1.15, 1.55, .38, z, 0x4a3a2e, 6)
        torno('burnt', 0x4a3a2e, sorted([(s * 1.15, .3), (s * 1.5, .3)]), (.72, -2.55), 14, 'x'); torno('burnt', 0x4a3a2e, sorted([(s * 1.15, .3), (s * 1.5, .3)]), (.7, 2.6), 14, 'x')
        # Oruga: arriba floja y cortada; de un lado, desparramada en el piso.
        pts = [(2.95, .6), (2.4, .06), (0, .03), (-2.1, .05), (-2.85, .55), (-2.7, 1.02), (-1.2, .92)] + ([(0, .88), (1.6, .93), (2.7, 1.02), (2.95, .6)] if s > 0 else [])
        c = curva(pts, 6 if T.LITE else 9); L = [Vector(c[0])]
        for p in c[1:]:
            if (p - L[-1]).length > (.45 if T.LITE else .155): L.append(p)
        for i in range(1, len(L)):
            d = L[i] - L[i - 1]; g = Matrix.Translation((s * 1.33, L[i].y, L[i].x)) @ Matrix.Rotation(-math.atan2(d.y, d.x), 4, 'X'); w = .4 if T.LITE else .13
            cerrar(malla([Vector((-w / 2, -.03)), Vector((w / 2, -.03)), Vector((w / 2, .03)), Vector((-w / 2, .03))], -.24, .24, 'x'), 'burnt', 0x3a2d24, giro=g, simple=True, desgaste=False)
    for i in range(3 if T.LITE else 12): tabla(0x3a2d24, (-2.1 + an(.12), .05, -1.6 + i * (.4 if T.LITE else .16) + 0), (.48, .06, .13 if not T.LITE else .36), (an(.1), .5 + i * .06, 0), 'burnt')
    # Torreta volada: caída de costado sobre la cola, con el cañón contra el suelo.
    g = Matrix.Translation((.55, 1.42, 1.25)) @ Matrix.Rotation(.75, 4, 'Y') @ Matrix.Rotation(-.16, 4, 'X') @ Matrix.Rotation(.2, 4, 'Z')
    T_ = [(-.95, -.8, .2), (-.6, -1.35, .2), (.6, -1.35, .2), (.95, -.8, .2), (.95, .9, .2), (.6, 1.25, .2), (-.6, 1.25, .2), (-.95, .9, .2)]
    cerrar(malla(redondear(T_), 0, .62, 'y'), 'burnt', H2, .07, giro=g, simple=True, desgaste=False)
    for y, r in ((.62, .3), (.7, .28)): cerrar(torno_malla([(y, r), (y + .07, r * .95)], (.4, .2), 16, 'y'), 'burnt', H, giro=g, simple=True, desgaste=False)
    cerrar(torno_malla([(-1.3, .17), (-1.75, .15), (-1.8, .085), (-4.1, .07), (-4.12, .1), (-4.45, .1)], (0, .32), 16), 'burnt', H, giro=g, simple=True, desgaste=False)
def camion_quemado():
    P = 0x6a5238
    for s in (-1, 1): lado('burnt', 0x3f3228, [(-2.6, .62), (-2.6, .8), (2.7, .8), (2.7, .62)], .1, .01, x=s * .42)
    lado('burnt', P, [(-2.75, .7, .08), (-2.75, 1.25, .12), (-1.85, 1.42, .1), (-1.6, 2.2, .1), (-.55, 2.25, .08), (-.55, .78), (-1.4, .78), (-1.55, .95, .2), (-2.2, .95, .2), (-2.35, .7)], 1.9, .04, cortes=[c_lado([(-1.62, 1.42, .05), (-1.42, 2.06, .05), (-.78, 2.08, .05), (-.78, 1.42, .05)], -1.5, 1.5), c_frente([(-.8, 1.45, .05), (.8, 1.45, .05), (.76, 2.08, .05), (-.76, 2.08, .05)], -2.2, -.2), c_lado([(-1.75, 1.0), (-1.75, 1.36), (-1.3, 1.36), (-1.3, 2.02), (-.65, 2.02), (-.65, 1.0)], -.85, .85)])
    for i in range(0 if T.LITE else 6): tabla(0x2c2520, (0, .86 + i * .07, -2.76), (1.1, .03, .03), mat='burnt', b=0)
    for s in (-1, 1):
        torno('burnt', 0x453529, [(-2.8, .12), (-2.72, .13)], (s * .72, 1.05), 12)
        for z, y in ((-1.9, .42 if s > 0 else .36), (1.05, .4), (2.05, .42)): rueda_quemada(s, .36, .72, 1.02, y, z, 0x3a2c22, 8)
    for i in range(3 if T.LITE else 9): tabla(0x4d3b2c, (0, .86, -.3 + i * (1.05 if T.LITE else .37)), (2.1, .06, .9 if T.LITE else .28), (0, 0, an(.02)), 'burnt')
    for s in (-1, 1):
        for z in (-.35, .6, 1.55, 2.6): palo(0x4a3a2d, (s * 1.0, .86, z), (s * 1.0, 1.75, z), .024, None, 'burnt', 6)
    # Arcos de la lona, uno vencido, con jirones.
    for i, z in enumerate((-.35, .6, 1.55, 2.6)): k = .5 if i == 2 else 1; cano('burnt', 0x4a3a2d, [(-1.0, 1.75, z), (-.75, 1.75 + .75 * k, z + (.5 if i == 2 else 0)), (0, 1.75 + .95 * k, z + (.6 if i == 2 else 0)), (.75, 1.75 + .75 * k, z + (.5 if i == 2 else 0)), (1.0, 1.75, z)], .022, 6, 4)
    tela('cloth', 0x3c382c, lambda u, v: Vector((-1.02 + .1 * sin(v * 9), 2.45 - v * (1.1 + .35 * sin(u * 11)), -.35 + u * .95)), 8, 8); tela('cloth', 0x46402f, lambda u, v: Vector((-.75 + v * .9, 2.46 + .22 * sin(v * 2.2), -.35 + u * (.95 - .4 * v * abs(sin(u * 7))))), 7, 7)
def helicoptero():
    P, P2 = 0x4c5340, 0x3d4335
    # Fuselaje: secciones ovaladas a lo largo de z, tumbado sobre el lado derecho.
    sec = [(-3.1, .05, .85, .1), (-2.95, .45, .95, .42), (-2.4, .82, 1.1, .78), (-1.6, 1.0, 1.25, 1.0), (-.4, 1.08, 1.32, 1.08), (.8, 1.05, 1.32, 1.02), (1.7, .8, 1.42, .72), (2.4, .45, 1.55, .42), (3.4, .3, 1.68, .3)]
    n = 10 if T.LITE else 26; g = Matrix.Translation((0, -.32, 0)) @ Matrix.Rotation(-.32, 4, 'Z') @ Matrix.Rotation(.07, 4, 'X')
    V = [g @ Vector((w * math.copysign(abs(cos(2 * pi * i / n)) ** .8, cos(2 * pi * i / n)), y + h * math.copysign(abs(sin(2 * pi * i / n)) ** .8, sin(2 * pi * i / n)), z)) for z, w, y, h in sec for i in range(n)]
    F = [(a * n + i, a * n + (i + 1) % n, (a + 1) * n + (i + 1) % n, (a + 1) * n + i) for a in range(len(sec) - 1) for i in range(n)]
    def centro(f): return sum((V[k] for k in f), Vector()) / 4
    vid = lambda f: (lambda c: c.z < -1.35 and c.y > 1.05)(centro(f)); puerta = lambda f: (lambda q: -1.1 < q.z < .7 and abs(q.x) > .8 and .75 < q.y < 2.05)(g.inverted() @ centro(f))
    libre('burnt', P, V, [f for f in F if not vid(f) and not puerta(f)]); libre('steel', 0x20282a, V, [f for k, f in enumerate(F) if vid(f) and k % 7 not in (2, 5)])
    planta('burnt', 0x33372c, [(-.8, -1.2), (.8, -1.2), (.8, .9), (-.8, .9)], .42, .5, 0, giro=g)
    for x in (-.4, .4): cerrar(malla([Vector((-.25, .5)), Vector((.25, .5)), Vector((.32, 1.35)), Vector((.22, 1.38)), Vector((.14, .7)), Vector((-.25, .68))], x - .22, x + .22, 'x'), 'cloth', 0x3b3a30, giro=g, simple=True, desgaste=False)
    # Motor, mástil y palas quebradas.
    cerrar(malla(redondear([(-.9, 2.3, .15), (-.6, 2.72, .2), (.9, 2.75, .2), (1.6, 2.35, .15), (1.6, 2.1), (-.9, 2.1)]), -.5, .5, 'x'), 'burnt', P2, .06, giro=g, simple=True, desgaste=False)
    for s in (-1, 1): cerrar(torno_malla([(1.3, .16), (1.9, .18), (1.92, .14)], (s * .3, 2.42), 12), 'burnt', 0x3a2d24, giro=g, simple=True, desgaste=False)
    cerrar(torno_malla([(2.7, .1), (3.1, .09), (3.12, .22), (3.25, .2), (3.27, .08)], (0, .1), 12, 'y'), 'burnt', 0x4a4a42, giro=g, simple=True, desgaste=False)
    for a, L, d in ((.4, 4.6, -2.0), (2.0, 2.6, -.5), (3.6, 4.9, -2.9), (5.1, 1.7, .3)):
        tela('burnt', 0x35352d, lambda u, v, a=a, L=L, d=d: (lambda p: Vector((p.x, max(.04 + .02 * v, p.y), p.z)))(g @ Vector((0, 3.18, .1)) + Vector((cos(a) * u * L - sin(a) * (v - .5) * .34, d * u * u + (v - .5) * .04, sin(a) * u * L + cos(a) * (v - .5) * .34))), 8, 2)
    # Cola partida, tirada atrás, con su rotor.
    q = Matrix.Translation((.9, .32, 4.4)) @ Matrix.Rotation(.42, 4, 'Y') @ Matrix.Rotation(.05, 4, 'X'); cerrar(torno_malla([(-.8, .29), (1.0, .24), (3.0, .17), (3.4, .1)], (0, 0), 14), 'burnt', P, giro=q, simple=True, desgaste=False)
    cerrar(malla(redondear([(2.6, 0), (3.5, 1.35, .08), (3.95, 1.4, .08), (3.6, -.1)]), -.05, .05, 'x'), 'burnt', P2, .015, giro=q, simple=True, desgaste=False)
    for a in (.5, 2.1, 4.0): V2 = [q @ (Vector((.12, 1.15, 3.6)) + Vector((0, cos(a) * r - sin(a) * w, sin(a) * r + cos(a) * w))) for r, w in ((.05, -.05), (.85, -.08), (.85, .08), (.05, .05))]; libre('burnt', 0x9a8a5a if a == .5 else 0x35352d, V2, [(0, 1, 2, 3)])
    for s in (-1, 1): cerrar(torno_malla([(-1.6, .045), (1.5, .045)], (s * 1.05, .1), 8), 'steel', 0x3c3d36, giro=g, simple=True, desgaste=False)
    for i in range(4 if T.LITE else 20): a = R.uniform(0, 6.28); d = R.uniform(1.6, 3.6); s = R.uniform(.1, .4); tabla([0x4c5340, 0x3a2d24, 0x55584c][i % 3], (d * cos(a), .04, d * sin(a) + .6), (s, .02, s * .7), (an(.3), an(3), an(.3)), 'burnt', 0)
def carpa():
    # Carpa militar: dos aguas con la lona vencida entre parantes, faldones, frente abierto.
    W, L, HP, HL = 2.1, 2.7, 2.55, 1.45
    for s in (-1, 1):
        tela('clotht', 0xffffff, lambda u, v, s=s: Vector((s * v * (W + .12), HP - (HP - HL) * v - .13 * sin(pi * v) * (.6 + .4 * abs(cos(u * pi * 2))) - .05 * sin(u * pi) * (1 - v), -L + u * 2 * L)), 18, 8)
        tela('clotht', 0xe6e6e6, lambda u, v, s=s: Vector((s * (W + .1 + .16 * v + .035 * sin(u * 40) * v), HL - .02 - v * (HL - .02), -L + u * 2 * L)), 30, 5)
        for z in (-L, 0, L): cano('cloth', 0xb9ab86, [(s * (W + .1), HL, z), (s * (W + 1.1), .02, z)], .009, 4, 1); palo(MAD2, (s * (W + 1.08), -.1, z), (s * (W + 1.16), .16, z), .022, None, 'wood', 5)
        palo(MAD2, (s * W, 0, -L + .06), (s * W, HL, -L + .06), .03, None, 'wood', 6); palo(MAD2, (s * W, 0, L - .06), (s * W, HL, L - .06), .03, None, 'wood', 6)
        tela('clotht', 0xdadada, lambda u, v, s=s: Vector((s * (.75 + u * (W - .65)) + .03 * sin(v * 14), v * (HP - (HP - HL) * (.75 + u * (W - .65)) / W), -L + .02 + .06 * sin(u * 18))), 9, 6)
    tela('clotht', 0xdcdcdc, lambda u, v: Vector(((u - .5) * 2 * W, v * (HP - (HP - HL) * abs(u - .5) * 2), L + .04 * sin(u * 26))), 22, 6)
    for z in (-L + .05, 0, L - .05): palo(MAD, (0, 0, z), (0, HP, z), .035, None, 'wood', 7)
    palo(MAD, (0, HP - .03, -L), (0, HP - .03, L), .03, None, 'wood', 7)
def toldo():
    # Tienda beduina: paño oscuro a franjas, tensado sobre palos desparejos; abierta adelante.
    P = [(-2.2, -1.6, 1.7), (0, -1.75, 2.15), (2.2, -1.6, 1.75), (-2.3, 0, 1.95), (0, 0, 2.5), (2.3, 0, 1.95), (-2.4, 1.7, .95), (0, 1.9, 1.25), (2.4, 1.7, .95)]
    def alto(x, z):
        w = [1 / (((x - a) ** 2 + (z - b) ** 2) + .16) for a, b, _ in P]; return sum(k * p[2] for k, p in zip(w, P)) / sum(w) - .12 * min(1, min(math.hypot(x - a, z - b) for a, b, _ in P))
    for i in range(6):
        a, b = i / 6, (i + 1) / 6; tela('clotht' if i % 2 else 'cloth', 0xffffff if i % 2 else 0x3a3029, lambda u, v, a=a, b=b: (lambda x, z: Vector((x, alto(x, z), z)))(-2.7 + (a + (b - a) * u) * 5.4, -1.95 + v * 4.1), 4, 12)
    tela('cloth', 0x43372d, lambda u, v: (lambda x: Vector((x, alto(x, 2.15) * (1 - v), 2.15 + .1 * v + .04 * sin(u * 30))))(-2.7 + u * 5.4), 18, 4)
    for x, z, h in P: palo(MAD2, (x, -.1, z), (x + an(.05), h, z), .032, None, 'wood', 6, 1, .02)
    for x, z in ((-3.6, -2.7), (3.6, -2.7), (-3.7, 2.5), (3.7, 2.5), (0, -3.3)): cano('cloth', 0xa8936a, [(x * .72, alto(x * .72, max(-1.9, min(2, z * .72))), max(-1.9, min(2, z * .72))), (x, .02, z)], .008, 4, 1); palo(MAD2, (x, -.1, z), (x * 1.02, .15, z * 1.02), .02, None, 'wood', 5)
    for x, z, c in ((-1.2, .7, 0x9c3b2c), (.2, 1.0, 0xb8862f), (1.3, .6, 0x2f5f6e)): cerrar(malla(redondear([(-.35, .0, .08), (.35, 0, .08), (.35, .2, .1), (-.35, .2, .1)]), -.28, .28, 'x'), 'cloth', c, .07, giro=Matrix.Translation((x, .03, z)) @ Matrix.Rotation(an(.8), 4, 'Y'), simple=True, desgaste=False)
    planta('cloth', 0x7e2f28, [(-1.9, -.9), (1.9, -.9), (1.9, 1.5), (-1.9, 1.5)], .0, .025, 0); planta('cloth', 0xb58b45, [(-1.6, -.6), (1.6, -.6), (1.6, 1.2), (-1.6, 1.2)], .02, .032, 0)
def red_camuflaje():
    H = lambda x, z: 2.35 + .5 * math.exp(-(x * x + z * z) / 2.2) - .28 * sin(abs(x) * 1.6) * sin(abs(z) * 1.5) - .2 * (abs(x) + abs(z)) / 3
    N = 5 if T.LITE else 15
    for i in range(N + 1):
        k = -2.7 + 5.4 * i / N
        cano('cloth', 0x5a553c, [(k, H(k, z), z) for z in np.linspace(-2.7, 2.7, 7)], .008, 3, 1); cano('cloth', 0x5a553c, [(x, H(x, k), k) for x in np.linspace(-2.7, 2.7, 7)], .008, 3, 1)
    for i in range(46 if T.LITE else 210):
        x, z = an(2.75), an(2.75); s = R.uniform(.13, .27) * (2.0 if T.LITE else 1); a = R.uniform(0, 6.28); u = Vector((cos(a), an(.35), sin(a))) * s; w = Vector((-sin(a), an(.35), cos(a))) * s * .6; p = Vector((x, H(x, z) - R.uniform(0, .07), z))
        libre('clotht', [0xffffff, 0xc8c8c8, 0x9a9a9a, 0xe8d8b8][i % 4], [p - u, p - w, p + u, p + w], [(0, 1, 2, 3)])
    for x, z in ((-2.5, -2.5), (2.5, -2.5), (-2.5, 2.5), (2.5, 2.5), (0, 0)): palo(MAD2, (x, -.1, z), (x, H(x, z), z), .034, None, 'wood', 6)
def erizo():
    for a, b in (((-.75, 0, -.55), (.75, 1.25, .5)), ((.8, 0, -.45), (-.7, 1.25, .5)), ((-.05, 0, .95), (.05, 1.3, -.75))):
        a, b = Vector(a), Vector(b); d = (b - a); L = d.length; q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); g = Matrix.Translation(a) @ q
        perfil = [(-.085, -.085), (.085, -.085), (.085, -.065), (.014, -.055), (.014, .055), (.085, .065), (.085, .085), (-.085, .085), (-.085, .065), (-.014, .055), (-.014, -.055), (-.085, -.065)]
        cerrar(malla([Vector(p) for p in (perfil if not T.LITE else perfil[:2] + perfil[6:8])], 0, L, 'z'), 'burnt', 0x6b4632, 0 if T.LITE else .006, vueltas=1, giro=g, simple=True, desgaste=False)
    tabla(0x55382a, (0, .62, .02), (.36, .3, .03), (.2, .3, .6), 'burnt')
def concertina():
    n = 11; c = []
    for i in range((n * 10) + 1): a = i / 10 * 2 * pi; r = .42 + .03 * sin(i * .7); c.append((-1.5 + 3 * i / (n * 10), .43 + r * sin(a), r * cos(a) * .95))
    cano('steel', 0x8d8a80, c[::2] if T.LITE else c, .009, 4 if T.LITE else 5, 1)
    for i in range(0 if T.LITE else 110): p = Vector(c[i]); d = Vector((an(1), an(1), an(1))).normalized() * .035; palo(0x9b988d, p - d, p + d, .003, None, 'steel', 3)
    for x in (-1.45, 1.45): palo(HIERRO, (x, -.2, .1), (x, .95, .1), .016, None, 'burnt', 5)
    cano('steel', 0x8d8a80, [(-1.5, .85, .1), (0, .8, .1), (1.5, .85, .1)], .005, 3, 1)
def garita():
    # Puesto de control: casilla de tablas con techo de chapa y barrera.
    for x in (-.6, .6):
        for z in (-.55, .55): palo(MAD2, (x, 0, z), (x, 2.3, z), .05, None, 'wood', 7)
    for i in range(4): y = .14 + i * .24; tabla([0x6f7a58, 0x7a8462][i % 2], (0, y, .58), (1.3, .23, .03), mat='paint'); tabla([0x7a8462, 0x6f7a58][i % 2], (.62, y, 0), (.03, .23, 1.15), mat='paint'); tabla([0x6f7a58, 0x7a8462][i % 2], (-.62, y, 0), (.03, .23, 1.15), mat='paint')
    for i in range(4): tabla(0x7a8462, (0, 1.7 + i * .16, .58), (1.3, .15, .03), mat='paint')
    n = 9 if T.LITE else 26; tela('steel', 0x7d8077, lambda u, v: Vector(((u - .5) * 1.8, 2.42 + .022 * sin(u * 2 * pi * 11) - .2 * v, -.95 + v * 1.9)), n * 3, 2)
    torno('steel', HIERRO, [(0, .1), (.95, .1), (1.0, .06)], (1.35, -.4), 14, 'y')
    for i in range(6): torno('paint', 0xb83a2a if i % 2 else 0xdedbd0, [(1.2 + i * .62, .05 - i * .003), (1.2 + (i + 1) * .62, .047 - i * .003)], (1.0, -.4), 10, 'x')
    tabla(0x55524a, (.95, 1.0, -.4), (.5, .24, .2), mat='steel', b=.02); piedra(0x8d877b, (4.95, .12, -.4), (.5, .36, .5))
# ---------- Quebrada ----------
def cardon():
    def brazo(pts, r, n):
        c = curva(pts, 5); n = 7 if T.LITE else n; V, F = [], []
        for i, p in enumerate(c):
            t = i / (len(c) - 1); k = r * min(1, (1.02 - t) * 7) ** .5 * (.9 + .1 * sin(t * 9))
            for j in range(n * 2): a = pi * j / n; q = k * (1 if j % 2 else .84); V.append(Vector((p[0] + q * cos(a), p[1], p[2] + q * sin(a))))
            if i:
                b = (i - 1) * n * 2
                F += [(b + j, b + (j + 1) % (n * 2), b + (j + 1) % (n * 2) + n * 2, b + j + n * 2) for j in range(n * 2)]
        F.append(tuple(range(len(V) - n * 2, len(V)))); libre('leaf', 0x5d6b41, V, F)
        if not T.LITE:
            for i in range(0, len(c), 1):
                for j in range(0, n, 2): a = pi * (2 * j + 1) / n; p = c[i]; d = Vector((cos(a), .25, sin(a))); b = Vector((p[0], p[1], p[2])) + d * r * .97; libre('leaf', 0xcbbf94, [b, b + d * .09 + Vector((0, .012, 0)), b + Vector((0, .02, 0))], [(0, 1, 2)])
    brazo([(0, -.1, 0), (.02, 1.4, 0), (-.03, 2.8, .02), (0, 4.1, 0)], .2, 11)
    brazo([(.12, 1.5, 0), (.6, 1.62, .06), (.78, 2.1, .1), (.76, 3.2, .1)], .13, 9); brazo([(-.12, 1.9, .02), (-.52, 2.0, -.1), (-.66, 2.4, -.14), (-.64, 3.0, -.14)], .115, 9)
    for x, y, z in ((0, 4.12, 0), (.76, 3.22, .1)): piedra(0xd9c9a8, (x, y, z), (.13, .1, .13), 'leaf')
def arbusto_seco():
    for i in range(9 if T.LITE else 26):
        a = R.uniform(0, 6.28); d = R.uniform(.25, .8); h = R.uniform(.35, .95); m = (cos(a) * d * .45, h * .55, sin(a) * d * .45); e = (cos(a) * d, h, sin(a) * d); cano('wood', [0x9a7f58, 0x86704f, 0xa98f66][i % 3], [(0, 0, 0), m, e], .013, 4, 1, .006)
        for q in range(0 if T.LITE else 3): b = Vector(m).lerp(Vector(e), R.uniform(0, .9)); palo(0x9a7f58, b, b + Vector((an(.22), R.uniform(.05, .26), an(.22))), .005, None, 'wood', 3)
def neumaticos():
    def goma(x, y, z, gx=0, gz=0, r=.36):
        n = 12 if T.LITE else 24; me = torno_malla([(-.1, r * .62), (-.115, r * .84), (-.08, r), (.08, r), (.115, r * .84), (.1, r * .62), (.0, r * .58)], (0, 0), n, 'y'); cerrar(me, 'cloth', [0x2a2825, 0x302d29, 0x262421][int(R.integers(3))], giro=Matrix.Translation((x, y, z)) @ Matrix.Rotation(gx, 4, 'X') @ Matrix.Rotation(gz, 4, 'Z'), simple=True, desgaste=False)
    for i in range(4): goma(an(.03) - .4, .115 + i * .225, an(.03))
    for i in range(3): goma(an(.03) + .36, .115 + i * .225, an(.03) + .12)
    goma(-.02, .8, .1, .12, .28); goma(.2, .36, -.52, 1.25, 0); goma(-.35, .12, .74, .04, 0)
def chatarra():
    for i in range(16 if T.LITE else 44):
        a = R.uniform(0, 6.28); d = R.uniform(0, 1.35); h = (1.35 - d) * R.uniform(.25, .75); s = R.uniform(.2, .75); tabla([0x7a4a30, 0x5f4638, 0x6d6a5c, 0x84593a, 0x4b6066][i % 5], (d * cos(a), h * .7 + .05, d * sin(a)), (s, .02, s * R.uniform(.4, 1)), (an(1.1), an(3), an(1.1)), 'burnt', .004)
    for i in range(5 if T.LITE else 12): a = R.uniform(0, 6.28); cano('burnt', 0x5f4638, [(cos(a) * .2, .2, sin(a) * .2), (cos(a) * .7, .75 + an(.2), sin(a) * .7), (cos(a) * 1.35, .3 + an(.25), sin(a) * 1.35)], R.uniform(.018, .04), 6, 3)
    torno('burnt', 0x6b3a2a, [(-.44, .28), (.44, .28)], (.34, -.55), 16, 'x'); torno('cloth', GOMA, [(-.1, .22), (-.11, .33), (.11, .33), (.1, .22)], (.6, .55), 18); lado('burnt', 0x7d6a45, [(-.5, .1, .05), (-.45, .75, .15), (.3, .85, .2), (.75, .4, .1), (.7, .1)], .06, .015, x=.75)
def huesos():
    c = 0xd8ccb2; piedra(c, (0, .17, -1.0), (.3, .28, .42)); piedra(c, (0, .1, -1.3), (.18, .16, .4))
    for s in (-1, 1):
        cano('clay', c, [(s * .11, .26, -.92), (s * .36, .3, -.92), (s * .46, .52, -.98)], .028, 6, 3, .008)
        for i in range(6): z = -.45 + i * .19; r = .34 - .03 * abs(i - 2); cano('clay', c, [(0, .12, z), (s * r * .7, .1 + r * 1.0, z + .03), (s * r, .06 + r * .6, z + .06), (s * r * .85, .02, z + .08)], .018, 5, 3, .009)
        cano('clay', c, [(s * .2, .04, .85), (s * .5, .05, 1.1), (s * .4, .04, 1.4)], .024, 5, 2)
    for i in range(11): piedra(c, (0, .1, -.7 + i * .16), (.1, .1, .11), s=1)
def palos():
    # Corral de palo a pique, tramo de 3 m.
    n = 9 if T.LITE else 17
    for i in range(n): x = -1.5 + 3 * (i + .5) / n; h = 1.12 + an(.16); palo([0x8f7755, 0x7d6748, 0xa0875f][i % 3], (x, -.15, an(.03)), (x + an(.05), h, an(.04)), R.uniform(.045, .075) * (1.4 if T.LITE else 1), .035, 'wood', 6, 1, .02)
    for y in (.42, .88): cano('wood', 0x7d6748, [(-1.55, y, .09), (-.4, y + an(.04), .1), (.5, y + an(.04), .09), (1.55, y, .1)], .035, 6, 2)
def apacheta():
    # Montón de piedras con palo y cintas de colores, a la vera del camino.
    k = 0; piedra(0x8f7a68, (0, .3, 0), (1.5, .9, 1.5)); piedra(0x9c6b50, (0, .6, 0), (.9, .9, .9))
    for y, r, n in ((.12, .85, 13), (.36, .62, 10), (.6, .42, 7), (.82, .24, 4), (1.0, .05, 1)):
        for i in range(max(1, n // 2 if T.LITE else n)): a = 2 * pi * i / max(1, n // 2 if T.LITE else n) + y * 3; s = R.uniform(.26, .44) * (1.35 if T.LITE else 1); piedra([0xb0795a, 0x9c6b50, 0xc49a78, 0x8f7a68][k % 4], (r * cos(a), y, r * sin(a)), (s * 1.2, s * .75, s)); k += 1
    palo(MAD2, (0, .5, 0), (.05, 2.2, 0), .03, None, 'wood', 6)
    for i, c in enumerate((0xb0402c, 0xd0a045, 0x2f6f7d, 0xd8d2c0)): tela('cloth', c, lambda u, v, i=i: Vector((.05 + u * .62, 2.15 - i * .16 - .1 * u + (v - .5) * .1 + .04 * sin(u * 9 + i), .07 * sin(u * 7 + i * 2))), 9, 1)

OBJ = {f.__name__: f for f in (tractor, acoplado, pila_fardos, arado, molino_agua, aspas, cerco, tranquera, cartel, espantapajaros, colmenas, bebedero, maiz, trigo, girasol, vid, ruina, crater, tanque_quemado, camion_quemado, helicoptero, carpa, toldo, red_camuflaje, erizo, concertina, garita, cardon, arbusto_seco, neumaticos, chatarra, huesos, palos, apacheta)}

def exportar_molde(buf, tabla, nombre):
    """Una sola malla por objeto, con color, terminación, veta y sombra propia (oclusión)."""
    VV, TT, NN, CC, KK, GG, off = [], [], [], [], [], [], 0
    for _, mat, col, me, _d in T.PIECES:
        tint = mat in ('clotht',); kind = KIND['cloth' if tint else mat] + (10 if tint else 0); me.calc_loop_triangles(); n = len(me.vertices)
        v = np.empty(n * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); t = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', t); l = np.empty(len(t), int); me.loop_triangles.foreach_get('loops', l)
        nn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3)[l]
        w, u = np.linalg.eigh(np.cov((v - v.mean(0)).T) if n > 2 else np.eye(3)); d = u[:, 2]
        VV.append(v); TT.append(t.reshape(-1, 3) + off); NN.append(nn); CC += [color(col)] * len(t); KK += [kind] * len(t); GG += [tuple(np.round(d * 127).astype(int).tolist())] * len(t); off += n
    V, F, N = np.concatenate(VV), np.concatenate(TT), np.concatenate(NN); bvh = BVHTree.FromPolygons(V.tolist(), F.tolist())
    r = np.random.default_rng(3); D = r.normal(size=(8 if T.LITE else 22, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); flat = F.flatten(); ao = {}; filas, idx, orden = [], {}, []
    ALC = min(1.1, .25 * float(np.ptp(V, 0).max()))
    for k, i in enumerate(flat):
        nk = tuple(np.round(N[k] * 5).astype(int).tolist()); key = (int(i), nk)
        if key not in ao:
            p, n = V[i], N[k]; d = D + n * 1.05; d /= np.linalg.norm(d, axis=1, keepdims=True); o = Vector((p + n * .006).tolist()); s = 0.
            for q in d:
                h = bvh.ray_cast(o, Vector(q.tolist()), ALC)[3]
                if h is not None: s += 1 - h / ALC
                elif q[1] < -.05 and p[1] / -q[1] < ALC: s += .5 * (1 - max(0, p[1]) / -q[1] / ALC)
            ao[key] = 1 - s / len(D)
        q = (*np.round(V[i] * 2500).astype(int).tolist(), *np.round(N[k] * 127).astype(int).tolist(), *GG[k], int(round(max(0, min(1, ao[key])) * 63)) * 4, CC[k], KK[k])
        if q not in idx: idx[q] = len(filas); filas.append(q)
        orden.append(idx[q])
    A = np.array(filas); assert len(A) < 65536 and np.abs(A[:, :3]).max() < 32767, nombre
    while len(buf) % 4: buf.append(0)
    a = len(buf); buf.extend(A[:, :3].astype('<i2').tobytes()); buf.extend(A[:, 3:9].astype('i1').tobytes()); buf.extend(A[:, 9:12].astype('u1').tobytes())
    while len(buf) % 4: buf.append(0)
    b = len(buf); buf.extend(np.array(orden, '<u2').tobytes()); tabla.append([nombre, a, len(A), b, len(orden)])
    T.PIECES.clear()
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)
    return len(orden) // 3
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); buf, indice = bytearray(), []
    for n, f in OBJ.items():
        if sys.argv[1:] and n not in sys.argv[1:]: continue
        t = []
        for lite in (False, True): T.LITE = lite; R = np.random.default_rng(zlib.crc32(n.encode())); f(); t.append(exportar_molde(buf, indice, n + ('-' if lite else '')))
        print(n, *t, flush=True)
    cab = json.dumps({'paleta': T.PALETA, 'tabla': indice}, separators=(',', ':')).encode(); cab += b' ' * (-len(cab) % 4)
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'modelos', 'campo.bin'); open(d, 'wb').write(zlib.compress(struct.pack('<I', len(cab)) + cab + bytes(buf), 9)); print('campo.bin', os.path.getsize(d) // 1024, 'kB')
