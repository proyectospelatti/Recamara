"""Tanque pesado y blindado liviano sobre las láminas de referencia.
Uso: python blender/blindados.py  →  src/modelos/blindados.bin   (frente hacia -z, piso en y = 0)
La torreta va en su propio marco (giro en x = z = 0, y = 1,62), el mantelete en el del muñón y el tubo en el del cañón."""
import os, sys, math, json, struct, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix
import taller as T
from taller import nodo, lado, frente, planta, torno, cano, cerrar, malla, c_lado, c_frente, gira
from livianos import interp, superel
from cuatri import loft, bulto, cerrado, perno, espejo, recorte, CHAPA, SOMBRA, PLAST, PLAST2, NEGRO, GOMA, TUBO, ACERO, GRIS, CROMO
pi, sin, cos = math.pi, math.sin, math.cos
ESC = 4.4
A, VIDRIO, LONA, LONA2 = 'armor', 0x5d8fa6, 0x6b6a4e, 0x55543d

def P(x, y, z, eje='x', s=1, r=.016, h=.012): perno(x, y, z, eje, r, h, s, GRIS)
def tapa(x, z, y, w, d, r=.06, h=.035, bis=0, col=CHAPA, giro=None, manija=True):
    """Tapa de inspección con bisagras y manija."""
    planta(A, col, [(x - w / 2, z - d / 2, r), (x + w / 2, z - d / 2, r), (x + w / 2, z + d / 2, r), (x - w / 2, z + d / 2, r)], y - .02, y + h, .010, giro=giro)
    if bis:
        for q in (-1, 1): torno('steel', GRIS, [(z + q * d * .28 - .05, .02), (z + q * d * .28 + .05, .02)], (x + bis * (w / 2 + .012), y + h * .6), 9, 'z')
    if manija: cano('steel', NEGRO, [(x - bis * w * .32, y + h, z - .07), (x - bis * w * .32, y + h + .04, z - .06), (x - bis * w * .32, y + h + .04, z + .06), (x - bis * w * .32, y + h, z + .07)], .010, 7, 3)
def periscopio(x, y, z, w=.16, giro=None, h=.10, d=.12):
    lado('steel', PLAST, [(z - d / 2, y, .01), (z + d / 2, y, .01), (z + d / 2, y + h * .8, .01), (z - d * .1, y + h, .01), (z - d / 2, y + h, .01)], w, .008, x, giro=giro)
    frente('espejo', VIDRIO, [(x - w * .40, y + h * .32, .006), (x + w * .40, y + h * .32, .006), (x + w * .40, y + h * .82, .006), (x - w * .40, y + h * .82, .006)], z - d / 2 - .006, z - d / 2 + .004, 0, giro=giro)
def octogono(x, z, y, R, h=.10, n=8, giro=pi / 8, visores=True, col=CHAPA):
    """Escotilla de comandante: brocal octogonal, visores y tapa con bisagra."""
    p = lambda r: [(x + r * cos(giro + 2 * pi * i / n), z + r * sin(giro + 2 * pi * i / n), .02) for i in range(n)]
    planta(A, col, p(R), y - .02, y + h, .016); planta(A, col, p(R * .74), y + h - .01, y + h + .045, .014)
    if visores:
        for i in range(n):
            a = 2 * pi * i / n + giro + pi / n; g = Matrix.Translation((x, 0, z)) @ Matrix.Rotation(-a - pi / 2, 4, 'Y'); periscopio(0, y + h - .02, -R * .82, R * .42, g, .075, .07)
    for q in (-1, 1): lado('steel', PLAST, [(z + R * .60, y + h, .01), (z + R * .92, y + h, .01), (z + R * .92, y + h + .06, .02), (z + R * .60, y + h + .07, .02)], .05, .008, x + q * R * .24)
    cano('steel', NEGRO, [(x - .07, y + h + .045, z - R * .30), (x - .07, y + h + .085, z - R * .30), (x + .07, y + h + .085, z - R * .30), (x + .07, y + h + .045, z - R * .30)], .010, 7, 3)
def gancho(x, y, z, s=-1):
    lado('steel', PLAST, [(z, y - .08, .01), (z + s * .09, y - .07, .02), (z + s * .11, y, .03), (z + s * .09, y + .07, .02), (z, y + .08, .01)], .05, .008, x, cortes=[T.torno_malla([(x - .1, .03), (x + .1, .03)], (y, z + s * .06), 10, 'x')])
    cano('steel', 0x9c3b28, [(x - .045, y, z + s * .06), (x - .055, y - .06, z + s * .11), (x, y - .11, z + s * .14), (x + .055, y - .06, z + s * .11), (x + .045, y, z + s * .06)], .016, 8, 4)
def faro(x, y, z, r=.06):
    torno('faro', 0xf3f6ff, [(z - .034, .001), (z - .032, r * .4), (z - .024, r * .74), (z - .014, r * .85), (z, r * .86)], (x, y), 18, 'z'); torno('steel', PLAST, [(z - .012, r * .86), (z - .012, r), (z + .09, r), (z + .13, r * .6)], (x, y), 18, 'z')
def lanzahumo(x, y, z, s, n=3, dz=.13, ry=.5):
    """Batería de tubos lanzahumo, abierta hacia adelante y afuera."""
    for i in range(n):
        for j in (0, 1):
            g = Matrix.Translation((x, y + j * .115, z + i * dz)) @ Matrix.Rotation(-s * ry, 4, 'Y') @ Matrix.Rotation(.45, 4, 'X')
            torno('steel', PLAST, [(-.17, .030), (-.17, .046), (-.12, .046), (-.115, .040), (.05, .040), (.06, .030)], (0, 0), 12, 'z', giro=g); torno('polymer', 0x0b0c0c, [(-.176, .034), (-.165, .036)], (0, 0), 12, 'z', giro=g)
    lado('steel', PLAST, [(z - .06, y - .05, .01), (z + (n - 1) * dz + .08, y - .05, .01), (z + (n - 1) * dz + .08, y + .16, .02), (z - .02, y + .16, .02)], .035, .006, x - s * .055)
def antena(x, y, z, h):
    torno('polymer', NEGRO, [(y, .055), (y + .03, .05), (y + .04, .03), (y + .12, .024), (y + .13, .016), (y + .22, .012)], (x, z), 12, 'y'); cano('steel', NEGRO, [(x, y + .2, z), (x, y + h * .6, z + .03), (x, y + h, z + .10)], .006, 6, 3, r1=.003)
def rollo(x0, x1, y, z, r, col=LONA):
    n = 9; pts = [(x0 + (x1 - x0) * i / n, r * (1 + .05 * sin(i * 2.7))) for i in range(n + 1)]
    torno('canvas', col, sorted([(pts[0][0] - .0, r * .5)] + pts + [(pts[-1][0] + .0001, r * .5)]), (y, z), 16, 'x')
    for u in (.22, .78): x = x0 + (x1 - x0) * u; torno('steel', NEGRO, [(x - .02, r * 1.07), (x + .02, r * 1.07)], (y, z), 16, 'x')
def bolso(x, y, z, w, h, d, col=LONA2, giro=0): bulto('canvas', col, (x, y, z), (w / 2, h / 2, d / 2), (0, giro, 0), 16, 10, .55)
def bidon(x, y, z, g=0):
    r = gira((x, y, z), ry=g); lado(A, SOMBRA, [(z - .17, y, .04), (z + .17, y, .04), (z + .17, y + .40, .05), (z + .10, y + .45, .03), (z - .17, y + .45, .04)], .15, .02, x, giro=r)
    for s in (-1, 1): cano(A, CHAPA, [(x + s * .078, y + .08, z - .11), (x + s * .078, y + .36, z + .11)], .010, 6, 1); T.PIECES[-1][3].transform(r); cano(A, CHAPA, [(x + s * .078, y + .36, z - .11), (x + s * .078, y + .08, z + .11)], .010, 6, 1); T.PIECES[-1][3].transform(r)
def cable(pts, r=.018):
    cano('steel', 0x55574f, pts, r, 8, 5)
    for a, b in ((0, 1), (-1, -2)): p, q = Vector(pts[a]), Vector(pts[b]); d = (p - q).normalized(); torno('steel', GRIS, [(-.03, .026), (.03, .026)], (0, 0), 9, 'z', giro=Matrix.Translation(p) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
def solido(mat, col, anillos, bis=0, ang=20, cortes=()):
    """Une contornos cerrados con aristas vivas."""
    bm = bmesh.new(); R = [[bm.verts.new(Vector(p)) for p in s] for s in anillos]
    for a, b in zip(R, R[1:]):
        n = len(a)
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(R[0]); bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free(); cerrar(me, mat, col, bis, cortes, 2, ang)
def contorno(y, half): return [(x, y, z) for x, z in half] + [(-x, y, z) for x, z in reversed(half)]

def anillo(half, n=9):
    """Contorno cerrado y suave (x, z) que pasa por medio perfil y su espejo."""
    P = [Vector(p) for p in half] + [Vector((-x, z)) for x, z in reversed(half)]; c = []
    for i in range(len(P)):
        a, b, d, e = P[i - 1], P[i], P[(i + 1) % len(P)], P[(i + 2) % len(P)]
        for j in range(n): t = j / n; c.append(.5 * ((2 * b) + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3))
    return c
def fundida(half, alturas, cz, cortes=()):
    """Torreta fundida: el mismo contorno que se abre y se cierra con la altura. alturas: (y, escala x, escala z)."""
    c = anillo(half); loft(A, CHAPA, [[(p.x * a, y, cz + (p.y - cz) * b) for p in c] for y, a, b in alturas], cortes=cortes)
def casco(mat, zs, alto, ancho, radio, base, cortes=(), lomo=.012, n=9):
    """Casco de una sola piel: techo apenas abombado y hombros redondeados."""
    R = []
    for z in zs:
        y, w, r = interp(z, alto), interp(z, ancho), interp(z, radio); h = [(0, y + lomo), (w * .4, y + lomo * .8)]
        for i in range(n + 1): a = pi / 2 * i / n; h.append((w - r + r * sin(a), y - r * .8 * (1 - cos(a))))
        h.append((w, base)); R.append([(-x, q, z) for x, q in h[::-1]] + [(x, q, z) for x, q in h[1:]])
    loft(mat, CHAPA, R, cortes=cortes)
def guardabarro(s, x0, x1, pts, r=.035):
    """Chapa curva sobre la punta de la oruga, con el canto de afuera caído."""
    c = T.curva(pts, 6); m = (x0 + x1) / 2; w = (x1 - x0) / 2; R = []
    for i, p in enumerate(c):
        t = (c[min(i + 1, len(c) - 1)] - c[max(i - 1, 0)]).normalized(); N = Vector((-t.y, t.x)); N = N if N.y > 0 or (abs(N.y) < .2 and N.x * p.x > 0) else -N
        sec = [(-w, 0), (-w, .02), (0, .034), (w * .75, .026), (w * .93, .006), (w, -.03), (w - .02, -.035), (w * .9, -.012), (w * .7, 0)]
        R.append([(s * (m + x), p.y + N.y * d, p.x + N.x * d) for x, d in sec])
    loft(A, CHAPA, R)

# ---------------------------------------------------------------- Ruedas
def rueda_apoyo(R, W, nombre='rueda', n=6):
    nodo(nombre)
    for s in (-1, 1):
        o = lambda q: [(s * a, r) for a, r in q][::s]
        torno('rubber', GOMA, o([(.045, R * .80), (.052, R * .985), (.065, R), (W - .02, R), (W, R * .97), (W + .002, R * .84), (W - .02, R * .80)]), (0, 0), 30, 'x')
    for s in (-1, 1):
        o = lambda q: [(s * a, r) for a, r in q][::s]
        torno(A, CHAPA, o([(W - .06, R * .83), (W + .004, R * .83), (W + .006, R * .76), (W - .055, R * .68), (W - .075, R * .44), (W - .035, R * .36), (W - .01, R * .30), (W - .01, .001)]), (0, 0), 30, 'x')
        torno('steel', GRIS, o([(W - .03, R * .20), (W + .028, R * .19), (W + .042, R * .10), (W + .044, .001)]), (0, 0), 16, 'x')
        for i in range(8): a = i * pi / 4; P(s * (W - .012), R * .27 * cos(a), R * .27 * sin(a), 'x', s, .014, .018)
        for i in range(n): a = (i + .5) * 2 * pi / n; torno('steel', 0x101110, [(s * (W - .066) - .003, R * .085), (s * (W - .066) + .003, R * .085)], (R * .56 * cos(a), R * .56 * sin(a)), 10, 'x')
def motriz(R, W, nombre, dientes=12):
    nodo(nombre)
    for s in (-1, 1):
        c = [];
        for k in range(dientes):
            for d, r in ((-.30, R * .90), (-.15, R * 1.09), (.15, R * 1.09), (.30, R * .90)): a = 2 * pi * (k + d) / dientes; c.append((r * cos(a), r * sin(a)))
        lado('steel', ACERO, c, .045, .004, s * (W - .03), cortes=[T.torno_malla([(-1, R * .10), (1, R * .10)], (R * .66 * cos(i * pi / 3), R * .66 * sin(i * pi / 3)), 12, 'x') for i in range(6)])
        o = lambda q: [(s * a, r) for a, r in q][::s]
        torno(A, CHAPA, o([(W - .06, R * .50), (W + .02, R * .48), (W + .05, R * .36), (W + .06, R * .18), (W + .06, .001)]), (0, 0), 24, 'x')
        for i in range(10): a = i * pi / 5; P(s * (W - .008), R * .57 * cos(a), R * .57 * sin(a), 'x', s, .014, .018)
    torno('steel', PLAST, [(-W + .03, R * .72), (-.10, R * .60), (.10, R * .60), (W - .03, R * .72)], (0, 0), 20, 'x')
def rodillo(R, W, nombre): nodo(nombre); torno('steel', GRIS, [(-W, R * .75), (-W + .02, R), (W - .02, R), (W, R * .75)], (0, 0), 14, 'x')

# ---------------------------------------------------------------- Tanque pesado
def tanque():
    nodo('casco')
    lado(A, SOMBRA, [(-3.36, 1.02, .02), (-3.10, .60, .03), (2.95, .52, .03), (3.18, .78, .02), (3.22, 1.08), (-3.2, 1.08)], 2.02, .02, 0)
    # Casco alto: trompa redonda, glacis tendido con una curva suave y hombros redondeados.
    ALTO = [(-3.46, 1.06), (-3.42, 1.115), (-3.34, 1.16), (-3.2, 1.205), (-2.5, 1.375), (-1.9, 1.500), (-1.55, 1.540), (-1.2, 1.545), (1.0, 1.545), (1.25, 1.575), (1.45, 1.605), (3.05, 1.620), (3.22, 1.595), (3.29, 1.54)]
    casco(A, [-3.46, -3.44, -3.42, -3.38, -3.34, -3.27, -3.2, -2.9, -2.5, -2.2, -1.9, -1.7, -1.55, -1.2, 0, 1.0, 1.15, 1.25, 1.35, 1.45, 2.2, 3.05, 3.15, 3.22, 3.26, 3.29], ALTO, [(-3.46, 1.50), (3.0, 1.52), (3.2, 1.50), (3.29, 1.44)], [(-3.46, .05), (-3.2, .08), (-1.6, .22), (3.29, .22)], 1.02,
        cortes=[recorte([(s * 1.03, -3.7), (s * 1.7, -3.7), (s * 1.7, -3.10), (s * 1.03, -3.10)], .5, 2) for s in (-1, 1)])
    g = math.atan2(1.545 - 1.19, 1.54); G = gira((0, 1.19, -3.24), rx=-g); d = lambda u: -3.24 + u
    frente(A, CHAPA, [(-1.0, .60, .04), (1.0, .60, .04), (1.0, 1.04), (-1.0, 1.04)], -3.30, -3.10, .02, giro=gira((0, 1.04, -3.38), rx=.52))
    for z in (.30, .62): lado(A, CHAPA, [(d(z), 1.18), (d(z) + .05, 1.18), (d(z) + .02, 1.235, .006), (d(z), 1.235, .006)], 2.0, .004, 0, giro=G)
    def s_(s):
        # Guardabarros de punta, goma, faros con defensa y ganchos.
        guardabarro(s, 1.0, 1.56, [(-3.08, 1.250), (-3.25, 1.235), (-3.40, 1.18), (-3.50, 1.09), (-3.545, .97)])
        lado('rubber', GOMA, [(-3.555, .66, .02), (-3.52, .66, .02), (-3.50, 1.02), (-3.545, 1.02)], .54, .006, s * 1.275)
        lado('rubber', GOMA, [(3.34, .62, .02), (3.375, .62, .02), (3.345, 1.06), (3.31, 1.06)], .54, .006, s * 1.275)
        for q in (1.08, 1.28, 1.48): P(s * q, .97, -3.55, 'z', -1)
        lado('steel', PLAST, [(-3.24, 1.16, .02), (-3.05, 1.21, .02), (-3.05, 1.36, .04), (-3.20, 1.36, .04)], .20, .012, s * .80); faro(s * .80, 1.27, -3.235, .062)
        torno('guino', 0xf08a24, [(-3.225, .026), (-3.215, .028)], (s * .925, 1.27), 12, 'z'); torno('steel', PLAST, [(-3.22, .034), (-3.10, .034)], (s * .925, 1.27), 12, 'z')
        cano('steel', TUBO, [(s * .66, 1.19, -3.18), (s * .66, 1.40, -3.33), (s * .72, 1.43, -3.34), (s * .94, 1.43, -3.34), (s * 1.0, 1.40, -3.33), (s * 1.0, 1.20, -3.18)], .014, 8, 4); cano('steel', TUBO, [(s * .83, 1.43, -3.34), (s * .83, 1.36, -3.10)], .012, 7, 1)
        gancho(s * .62, .86, -3.30, -1); gancho(s * .70, .82, 3.22, 1)
        # Faldones: seis paños gruesos adelante y uno recortado sobre la motriz.
        zs = [-3.02, -2.42, -1.80, -1.18, -.56, .06, .68, 1.30, 1.92]
        for i, (a, b) in enumerate(zip(zs, zs[1:])):
            c = .05 if i else .22; tt = lambda z: min(1.345, interp(z, ALTO) - (.075 if z < -2.9 else .13)); lado(A, CHAPA, [(a + .008, .74 + c, .02), (a + .008 + c, .74, .02), (b - .008, .74, .015), (b - .008, tt(b), .008), (a + .008, tt(a), .008)], .062, .010, s * 1.535)
            for z in (a + .12, b - .12):
                lado('steel', PLAST, [(z - .035, tt(z) - .095, .008), (z + .035, tt(z) - .095, .008), (z + .035, tt(z) + .012, .008), (z - .035, tt(z) + .012, .008)], .014, .003, s * 1.572); P(s * 1.578, tt(z) - .055, z, 'x', s, .014); P(s * 1.566, .82, z, 'x', s, .014)
            if i in (1, 4): lado('steel', NEGRO, [(a + .22, .78, .01), (a + .40, .78, .01), (a + .40, .85, .01), (a + .22, .85, .01)], .012, .003, s * 1.567)
        lado(A, CHAPA, [(1.93, .74, .015), (2.36, .74, .03), (2.62, 1.02, .05), (3.26, 1.06, .02), (3.26, 1.345, .01), (1.93, 1.345, .01)], .045, .010, s * 1.53)
        lado(A, SOMBRA, [(-1.75, 1.335, .004), (3.18, 1.335, .004), (3.18, 1.365, .004), (-1.65, 1.365, .004)], .06, .006, s * 1.525)
        # Cajones sobre los guardabarros, con tapas y trabas.
        for a, b in ((-1.55, -.85), (-.80, .10), (.95, 1.75), (1.80, 2.75)):
            solido(A, CHAPA, [[(s * x, y, z) for x, y in ((1.20, 1.48), (1.50, 1.36), (1.53, 1.46), (1.36, 1.615), (1.20, 1.62))] for z in (a, b)], .035)
            for z in (a + .14, b - .14): lado('steel', ACERO, [(z - .025, 1.44, .006), (z + .025, 1.44, .006), (z + .025, 1.52, .006), (z - .025, 1.52, .006)], .012, .003, s * 1.475, giro=gira((s * 1.47, 1.48, z), rz=s * .72))
        for z in (-2.35, -1.95): P(s * 1.15, 1.43 + (z + 2.35) * .22, z, 'y', 1, .02)
        # Cubierta del motor: dos ventiladores redondos con reja.
        c = (s * .56, 2.42); torno(A, CHAPA, [(1.60, .45), (1.668, .45), (1.675, .435), (1.668, .395), (1.60, .39)], c, 40, 'y'); torno('steel', 0x0b0c0c, [(1.625, .40), (1.632, .40)], c, 32, 'y')
        for r in (.10, .19, .28, .365): cerrado('steel', PLAST2, [(c[0] + r * cos(2 * pi * i / 12), 1.665, c[1] + r * sin(2 * pi * i / 12)) for i in range(12)], .006, 5, 2)
        for i in range(8): a = i * pi / 8; cano('steel', PLAST2, [(c[0] - .40 * cos(a), 1.66, c[1] - .40 * sin(a)), (c[0] + .40 * cos(a), 1.66, c[1] + .40 * sin(a))], .007, 5, 1)
        for i in range(12): a = 2 * pi * i / 12; P(c[0] + .422 * cos(a), 1.672, c[1] + .422 * sin(a), 'y', 1, .012)
        for z in (1.50, 1.68): tapa(s * .60, z, 1.60, .78, .13, .02, .02, 0, manija=False)
        # Cola: rejas, luces y salidas de escape.
        frente('steel', PLAST, [(s * 1.13, 1.38, .02), (s * 1.40, 1.38, .02), (s * 1.40, 1.50, .02), (s * 1.13, 1.50, .02)], 3.24, 3.33, .01); frente('stop', 0xc3211a, [(s * 1.15, 1.40, .01), (s * 1.27, 1.40, .01), (s * 1.27, 1.48, .01), (s * 1.15, 1.48, .01)], 3.325, 3.34, .003); frente('guino', 0xf08a24, [(s * 1.285, 1.40, .01), (s * 1.38, 1.40, .01), (s * 1.38, 1.48, .01), (s * 1.285, 1.48, .01)], 3.325, 3.34, .003)
        torno('steel', PLAST, [(3.16, .13), (3.30, .13), (3.305, .115), (3.25, .11)], (s * .58, 1.0), 20, 'z'); torno('steel', 0x0a0a0a, [(3.24, .112), (3.25, .112)], (s * .58, 1.0), 16, 'z')
    espejo(s_)
    # Reja trasera, caja del teléfono y enganche.
    R = gira((0, 1.3, 3.25), rx=-.17)
    frente(A, CHAPA, [(-1.02, 1.17, .02), (1.02, 1.17, .02), (1.02, 1.56, .02), (-1.02, 1.56, .02)], 3.20, 3.29, .012, cortes=[c_frente([(-.96, 1.21), (.96, 1.21), (.96, 1.52), (-.96, 1.52)], 3.24, 4)])
    for i in range(7): lado(A, SOMBRA, [(3.225, 1.215 + i * .044), (3.292, 1.235 + i * .044, .004), (3.292, 1.248 + i * .044, .004), (3.225, 1.228 + i * .044)], 1.92, .002, 0)
    for x in (-.48, 0, .48): frente(A, CHAPA, [(x - .015, 1.2), (x + .015, 1.2), (x + .015, 1.53), (x - .015, 1.53)], 3.24, 3.294, .003)
    frente('steel', PLAST, [(-.13, .66, .02), (.13, .66, .02), (.13, .92, .02), (-.13, .92, .02)], 3.12, 3.26, .012); torno('steel', ACERO, [(3.24, .05), (3.33, .05), (3.35, .07), (3.40, .07), (3.42, .04)], (0, .79), 16, 'z')
    cable([(-.95, 1.10, 3.25), (-.55, 1.02, 3.30), (-.1, 1.06, 3.30), (.4, .96, 3.30), (.92, 1.08, 3.25)], .02)
    # Puesto del conductor: brocal, tres visores y la tapa (pieza aparte).
    planta(A, CHAPA, [(-.40, -2.42, .10), (.40, -2.42, .10), (.40, -1.80, .10), (-.40, -1.80, .10)], 1.42, 1.51, .018, giro=gira((0, 1.46, -2.1), rx=-g)); planta('rubber', 0x0c0d0d, [(-.31, -2.33, .10), (.31, -2.33, .10), (.31, -1.88, .10), (-.31, -1.88, .10)], 1.50, 1.514, 0, giro=gira((0, 1.46, -2.1), rx=-g))
    for i in (-1, 0, 1): periscopio(i * .24, 1.40, -2.50 + abs(i) * .04, .19, gira((i * .24, 1.4, -2.48), rx=-g * .5, ry=-i * .35), .12, .12)
    # Herramientas y cable de remolque sobre el glacis y el costado.
    for x, c in ((-.92, 0x6b5236), (.98, 0x6b5236)): cano('wood', c, [(x, 1.33, -2.75), (x, 1.60, -1.60)], .018, 9, 1)
    lado('steel', ACERO, [(-1.62, 1.56, .02), (-1.42, 1.575, .03), (-1.30, 1.572, .04), (-1.30, 1.590, .04), (-1.62, 1.60, .02)], .20, .004, -.92); lado('steel', 0x7b2c22, [(-1.66, 1.55, .01), (-1.58, 1.55, .01), (-1.58, 1.62, .01), (-1.66, 1.62, .01)], .22, .008, .98)
    cable([(1.12, 1.57, -.95), (1.17, 1.575, -.3), (1.12, 1.575, .4), (1.17, 1.575, .95)], .02)
    for z in (-.7, .1, .8): planta('steel', PLAST, [(1.08, z - .025), (1.22, z - .025), (1.22, z + .025), (1.08, z + .025)], 1.54, 1.605, .006)
    # Tapa del conductor.
    nodo('escotilla'); planta(A, CHAPA, [(-.33, -2.35, .11), (.33, -2.35, .11), (.33, -1.86, .11), (-.33, -1.86, .11)], 1.512, 1.552, .014, giro=gira((0, 1.46, -2.1), rx=-g)); cano('steel', NEGRO, [(-.09, 1.50, -2.22), (-.09, 1.545, -2.23), (.09, 1.545, -2.23), (.09, 1.50, -2.22)], .011, 7, 3)
    # ---- Torreta
    nodo('torreta')
    torno('steel', PLAST, [(-.075, 1.06), (-.05, 1.08), (.03, 1.08), (.05, 1.02)], (0, .10), 44, 'y')
    PL = [(.30, -1.44), (.74, -1.22), (1.10, -.70), (1.25, -.05), (1.24, .62), (1.10, 1.25), (.80, 1.66), (.30, 1.78)]
    fundida(PL, [(.03, .86, .84), (.07, .93, .93), (.13, .98, .98), (.20, 1.0, 1.0), (.28, .992, .988), (.36, .965, .955), (.44, .925, .905), (.51, .88, .85), (.57, .832, .79), (.61, .795, .745), (.638, .765, .71), (.655, .735, .68), (.66, .70, .65)], .10, cortes=[c_frente([(-.345, .13, .05), (.345, .13, .05), (.345, .92), (-.345, .92)], -2, -.86)])
    frente('rubber', 0x101110, [(-.34, .15), (.34, .15), (.34, .62), (-.34, .62)], -.88, -.84, 0)
    def t_(s):
        # Módulos de blindaje curvos en las mejillas: siguen la forma de la torreta.
        c = [Vector((p.x, p.y)) for p in anillo(PL)][:9 * 3]; fr = [(4, 9), (10, 15), (16, 21)]
        for i0, i1 in fr:
            R = []
            for p in c[i0:i1 + 1]:
                f = [(.155, .985, .035), (.17, 1.0, .06), (.27, .994, .066), (.37, .955, .066), (.455, .905, .060), (.47, .895, .035)]
                n = Vector((p.x, p.y - .10)).normalized(); R.append([(s * (p.x * k + n.x * e), y, .10 + (p.y - .10) * k + n.y * e) for y, k, e in f] + [(s * p.x * .86, .44, .10 + (p.y - .10) * .86), (s * p.x * .95, .17, .10 + (p.y - .10) * .95)])
            loft(A, CHAPA, R)
        # Junta de paños en el costado, cajas y barandas.
        for a, b, y0, y1 in ((.10, .42, .17, .50), (.46, .74, .17, .46)):
            solido(A, CHAPA, [[(s * x, y, z) for x, y in ((1.16, y0), (1.335, y0 + .02), (1.31, y1 - .05), (1.13, y1), (1.0, y1))] for z in (a, b)], .035)
            for z in (a + .08, b - .08): P(s * 1.33, (y0 + y1) / 2, z, 'x', s, .015)
        lanzahumo(s * 1.20, .33, .86, s, 3, .145, .55)
        cano('steel', TUBO, [(s * .74, .60, .80), (s * .76, .74, .82), (s * .64, .74, 1.36), (s * .60, .62, 1.38)], .014, 8, 4)
        for z in (-.20, 1.05): cano('steel', ACERO, [(s * .90, .54, z - .05), (s * .96, .64, z - .04), (s * .96, .64, z + .04), (s * .90, .54, z + .05)], .015, 7, 4)
        # Canasto trasero.
        for y in (.14, .34, .54): cano('steel', TUBO, [(s * .84, y, 1.42), (s * .98, y, 1.70), (s * .98, y, 2.16), (s * .90, y, 2.27), (0, y, 2.27)], .015, 8, 4)
        for x, z in ((.98, 1.88), (.98, 2.12), (.86, 2.27), (.58, 2.27), (.30, 2.27)): cano('steel', TUBO, [(s * x, .13, z), (s * x, .55, z)], .012, 7, 1)
        antena(s * .60, .56, 1.42, 1.75 if s < 0 else 1.5)
    espejo(t_)
    planta('steel', PLAST2, [(-.95, 1.60), (.95, 1.60), (.95, 2.25), (-.95, 2.25)], .125, .14, 0, cortes=[c_lado([(1.80 + i * .11, 0), (1.86 + i * .11, 0), (1.86 + i * .11, 1), (1.80 + i * .11, 1)], -.88, .88) for i in range(4)])
    rollo(-.86, .02, .28, 2.0, .13); rollo(-.70, .12, .50, 2.04, .09, LONA2); bolso(.48, .32, 1.99, .74, .34, .42); bolso(.44, .54, 2.0, .46, .17, .32, LONA, .2)
    # Techo: placa, tapas, escotilla del cargador, mira del artillero, visor del comandante y mástil.
    planta(A, CHAPA, [(-.24, -.82, .10), (.24, -.82, .10), (.66, -.40, .25), (.80, .05, .25), (.80, .74, .25), (.55, 1.16, .2), (-.55, 1.16, .2), (-.80, .74, .25), (-.80, .05, .25), (-.66, -.40, .25)], .60, .672, .012)
    for s in (-1, 1): tapa(s * .30, .98, .672, .50, .26, .06, .022, 0, manija=False) if s > 0 else None
    octogono(.42, .46, .672, .33, .06, visores=False)
    lado(A, CHAPA, [(-.62, .66, .02), (-.02, .66, .02), (-.02, .80, .04), (-.12, .90, .03), (-.62, .93, .02)], .38, .016, .46, cortes=[c_frente([(.30, .72, .01), (.62, .72, .01), (.62, .885, .01), (.30, .885, .01)], -1, -.55)]); frente('espejo', VIDRIO, [(.31, .73), (.61, .73), (.61, .875), (.31, .875)], -.565, -.555, 0); lado('steel', PLAST, [(-.70, .935, .004), (-.45, .945, .004), (-.45, .957), (-.70, .948)], .44, .003, .46)
    torno(A, CHAPA, [(.66, .15), (.70, .15), (.72, .12), (.84, .12)], (.10, -.20), 24, 'y'); lado(A, CHAPA, [(-.35, .84, .02), (-.05, .84, .02), (-.05, 1.10, .04), (-.30, 1.12, .03), (-.35, 1.10, .02)], .25, .02, .10, cortes=[c_frente([(.01, .88, .01), (.19, .88, .01), (.19, 1.06, .01), (.01, 1.06, .01)], -1, -.30)]); frente('espejo', 0x4a74a8, [(.015, .885), (.185, .885), (.185, 1.055), (.015, 1.055)], -.315, -.305, 0)
    torno('steel', PLAST, [(.66, .05), (.70, .05), (.71, .03), (1.02, .026), (1.03, .04), (1.10, .04), (1.11, .02)], (-.05, 1.05), 14, 'y')
    # ---- Mantelete (marco del muñón)
    nodo('mantelete')
    loft(A, CHAPA, [[(x, y, z) for x, y in superel(0, 0, w, h, 32, p)] for z, w, h, p in ((.14, .30, .20, .45), (-.10, .318, .225, .45), (-.30, .325, .232, .5), (-.44, .315, .225, .55), (-.54, .285, .21, .65), (-.61, .24, .19, .8), (-.65, .19, .165, 1), (-.66, .15, .14, 1))])
    torno(A, CHAPA, [(-.96, .115), (-.93, .125), (-.80, .135), (-.62, .175), (-.60, .175)], (0, 0), 28, 'z')
    for x, y in ((-.24, .15), (.24, .15), (-.24, -.15), (.24, -.15)): P(x, y, -.52, 'z', -1, .022, .02)
    torno('steel', PLAST, [(-.98, .012), (-.99, .024), (-.72, .024), (-.71, .034), (-.55, .034)], (.235, -.06), 12, 'z')
    # ---- Tubo con camisa térmica, evacuador y espejo de colimación
    nodo('tubo')
    torno(A, CHAPA, [(-3.24, .070), (-3.235, .076), (-2.50, .078), (-2.49, .086), (-2.44, .086), (-2.43, .080), (-1.98, .082), (-1.90, .118), (-1.86, .124), (-1.42, .124), (-1.38, .118), (-1.30, .090), (-1.02, .092), (-1.01, .10), (-.96, .10), (-.95, .094), (-.60, .098)], (0, 0), 28, 'z')
    torno('steel', PLAST, [(-3.32, .050), (-3.32, .082), (-3.30, .088), (-3.20, .088), (-3.18, .078)], (0, 0), 28, 'z'); torno('polymer', 0x060606, [(-3.323, .056), (-3.30, .056)], (0, 0), 20, 'z')
    lado('steel', PLAST, [(-3.29, .08, .01), (-3.20, .08, .01), (-3.20, .135, .01), (-3.29, .135, .01)], .06, .006, 0)
    for z in (-1.22, -2.10, -2.70): torno('steel', GRIS, [(z - .015, .094), (z + .015, .094)], (0, 0), 24, 'z')

# ---------------------------------------------------------------- Blindado liviano
def liviano():
    nodo('casco')
    lado(A, SOMBRA, [(-2.55, .95, .02), (-2.20, .50, .04), (2.40, .46, .03), (2.62, .62, .02), (2.62, 1.0), (-2.4, 1.0)], 1.74, .02, 0)
    # Cuña de adelante con la punta redonda, techo y hombros curvos, cola a pique.
    casco(A, [-2.75, -2.74, -2.72, -2.68, -2.6, -2.4, -2.1, -1.8, -1.5, -1.3, -1.15, -1.0, -.8, 0, 1, 2.3, 2.5, 2.58, 2.63, 2.66], [(-2.75, .90), (-2.72, .945), (-2.6, .995), (-1.5, 1.375), (-1.15, 1.475), (-.8, 1.505), (0, 1.508), (2.4, 1.515), (2.58, 1.49), (2.66, 1.42)], [(-2.75, 1.16), (-2.6, 1.24), (-1.5, 1.27), (2.5, 1.27), (2.66, 1.22)], [(-2.75, .05), (-2.5, .09), (-1.0, .30), (2.66, .30)], .80,
        cortes=[recorte([(s * .90, -2.9), (s * 1.6, -2.9), (s * 1.6, -2.45), (s * .90, -2.45)], .5, 2) for s in (-1, 1)] + [c_frente(sorted([(s * .88, .5), (s * 1.7, .5)]) + sorted([(s * 1.7, .94), (s * .88, .94)], reverse=True), -4, 4) for s in (-1, 1)] + [c_frente([(-.74, .60), (.74, .60), (.74, 1.40, .03), (-.74, 1.40, .03)], 2.52, 4)], lomo=.012)
    g = math.atan2(1.50 - .955, 1.57); G = gira((0, .955, -2.72), rx=-g); d = lambda u: -2.72 + u
    frente('rubber', 0x141513, [(-.75, .60), (.75, .60), (.75, 1.40), (-.75, 1.40)], 2.50, 2.53, 0)
    tapa(.05, d(.95), .955, 1.05, .80, .04, .022, 0, giro=G, manija=False); [P(.05 + a * .47, .98, d(.95) + b * .35, 'y', 1, .014) or T.PIECES[-1][3].transform(G) for a in (-1, 0, 1) for b in (-1, 1)]
    lado(A, CHAPA, [(d(.18), .95), (d(.22), .95), (d(.20), 1.03, .005), (d(.18), 1.03, .005)], 1.7, .003, 0, giro=G)
    # Conductor a la izquierda (tapa aparte) y rejillas del motor a la derecha.
    p8 = lambda x, z, R: [(x + R * cos(pi / 8 + i * pi / 4), z + R * sin(pi / 8 + i * pi / 4), .02) for i in range(8)]
    planta(A, CHAPA, p8(-.56, -1.02, .34), 1.44, 1.545, .014); planta('rubber', 0x0c0d0d, p8(-.56, -1.02, .26), 1.545, 1.55, 0)
    for a in (-.75, 0, .75): r = Matrix.Translation((-.56, 0, -1.02)) @ Matrix.Rotation(-a, 4, 'Y'); periscopio(0, 1.50, -.37, .20, r, .11, .10)
    for z0, z1, y, gg in ((-1.10, -.55, 1.51, None),):
        planta(A, CHAPA, [(.30, z0, .02), (1.02, z0, .02), (1.02, z1, .02), (.30, z1, .02)], y - .02, y + .03, .008, cortes=[recorte([(.35, z0 + .05), (.97, z0 + .05), (.97, z1 - .05), (.35, z1 - .05)], 1, 3)]); planta('steel', 0x0b0c0c, [(.34, z0 + .04), (.98, z0 + .04), (.98, z1 - .04), (.34, z1 - .04)], y - .01, y, 0)
        for i in range(9): lado(A, SOMBRA, [(z0 + .06 + i * .05, y), (z0 + .10 + i * .05, y + .022), (z0 + .106 + i * .05, y + .014), (z0 + .066 + i * .05, y - .008)], .62, 0, .66)
    # Techo de atrás: escotillas de la tropa.
    for s in (-1, 1): tapa(s * .38, 2.02, 1.52, .66, .74, .06, .04, s); 
    for x in (-.9, .9): tapa(x, 1.42, 1.52, .22, .30, .04, .03, 0, manija=False)
    def s_(s):
        # Guardabarros: repisa continua con frente en punta y gomas.
        guardabarro(s, .90, 1.36, [(-2.30, .985), (-2.45, .97), (-2.56, .92), (-2.63, .83), (-2.655, .74)])
        lado(A, CHAPA, [(-2.40, .955, .01), (-2.36, .985, .02), (2.56, .985, .02), (2.62, .90, .01), (2.58, .90), (2.50, .955), (-2.38, .955), (-2.58, .88)], .44, .006, s * 1.12)
        lado('rubber', GOMA, [(-2.665, .52, .02), (-2.64, .52, .02), (-2.632, .77), (-2.652, .77)], .40, .005, s * 1.12); lado('rubber', GOMA, [(2.66, .56, .02), (2.69, .56, .02), (2.63, .93), (2.59, .93)], .40, .005, s * 1.12)
        # Faldones cortos en paños.
        zs = [-2.46, -1.72, -.98, -.24, .50, 1.24, 1.98, 2.56]
        for i, (a, b) in enumerate(zip(zs, zs[1:])):
            lo = .66; q = [(a + .006, lo, .02), (b - .006, lo, .02), (b - .006, 1.0, .01), (a + .006, 1.0, .01)]
            if i == 0: q = [(a + .006, .86, .02), (a + .20, lo, .03), (b - .006, lo, .02), (b - .006, 1.0, .01), (a + .1, 1.0, .01)]
            if i == 6: q = [(a + .006, lo, .02), (b - .22, lo, .03), (b - .006, .84, .02), (b - .006, 1.0, .01), (a + .006, 1.0, .01)]
            lado(A, CHAPA, q, .04, .008, s * 1.335); [P(s * 1.355, .95, z, 'x', s, .013) for z in (a + .10, b - .10)]
        # Ladrillos reactivos: dos filas, siguiendo la caída del costado.
        z0, w = -1.42, .315
        for j in range(2):
            for i in range(8 - 0 * j):
                if j and i < 1: continue
                a = z0 + i * w; r = gira((s * 1.31, 1.262, 0), rz=s * .62 * j)
                lado(A, SOMBRA if (i + j) % 3 == 0 else CHAPA, [(a + .01, 1.02 + j * .245, .035), (a + w - .01, 1.02 + j * .245, .035), (a + w - .01, 1.255 + j * .245, .035), (a + .01, 1.255 + j * .245, .035)], .10, .026, s * 1.31, giro=r)
                for q in (.07, w - .07): P(s * 1.36, 1.137 + j * .245, a + q, 'x', s, .011, .010); T.PIECES[-1][3].transform(r)
        # Faros, ganchos, herramientas y carga del costado trasero.
        lado('steel', PLAST, [(-2.50, 1.0, .01), (-2.34, 1.0, .01), (-2.34, 1.17, .03), (-2.47, 1.17, .03)], .30, .010, s * .93); faro(s * .86, 1.085, -2.495, .055); torno('guino', 0xf08a24, [(-2.50, .03), (-2.49, .032)], (s * 1.0, 1.085), 12, 'z')
        cano('steel', TUBO, [(s * .74, 1.0, -2.40), (s * .74, 1.20, -2.55), (s * 1.11, 1.20, -2.55), (s * 1.11, 1.0, -2.40)], .013, 7, 4)
        gancho(s * .55, .72, -2.40, -1); gancho(s * .84, .64, 2.62, 1)
        r = Matrix.Identity(4)
        for y, c in ((1.06, 'wood'), (1.20, 'wood')): cano(c, 0x6b5236, [(s * 1.31, y, 1.16), (s * 1.31, y, 1.90)], .016, 8, 1); T.PIECES[-1][3].transform(r)
        lado('steel', ACERO, [(1.86, 1.00, .03), (2.02, .99, .05), (2.02, 1.13, .05), (1.86, 1.12, .03)], .014, .004, s * 1.31, giro=r); lado('steel', 0x7b2c22, [(1.84, 1.17, .01), (1.92, 1.14, .01), (1.93, 1.28, .01), (1.84, 1.25, .01)], .03, .006, s * 1.31, giro=r)
        for z in (1.26, 1.72): lado('steel', PLAST, [(z - .02, 1.02), (z + .02, 1.02), (z + .02, 1.24), (z - .02, 1.24)], .05, .005, s * 1.30, giro=r)
        # Cola: cajones a los lados de la rampa, luces y bidones.
        frente(A, CHAPA, [(s * .80, 1.0, .02), (s * 1.18, 1.0, .02), (s * 1.04, 1.44, .04), (s * .80, 1.46, .03)], 2.60, 2.80, .018); cano('steel', TUBO, [(s * .84, 1.10, 2.815), (s * 1.10, 1.10, 2.815)], .010, 6, 1); cano('steel', TUBO, [(s * .84, 1.32, 2.815), (s * 1.05, 1.32, 2.815)], .010, 6, 1)
        frente('steel', PLAST, [(s * .92, .84, .01), (s * 1.24, .84, .01), (s * 1.24, .95, .01), (s * .92, .95, .01)], 2.60, 2.68, .006); frente('stop', 0xc3211a, [(s * .94, .86, .006), (s * 1.09, .86, .006), (s * 1.09, .93, .006), (s * .94, .93, .006)], 2.676, 2.69, .002); frente('guino', 0xf08a24, [(s * 1.10, .86, .006), (s * 1.22, .86, .006), (s * 1.22, .93, .006), (s * 1.10, .93, .006)], 2.676, 2.69, .002)
    espejo(s_)
    rollo(-1.02, -.70, 1.60, 2.42, .07); bolso(.88, 1.60, 2.30, .30, .16, .52); bidon(-.92, 1.52, 1.95)
    cable([(1.03, 1.56, 1.25), (1.06, 1.56, 1.7), (1.02, 1.56, 2.0)], .016)
    # Rampa trasera con su puerta (gira en el borde de abajo).
    nodo('rampa')
    frente(A, CHAPA, [(-.72, .60, .02), (.72, .60, .02), (.72, 1.385, .04), (-.72, 1.385, .04)], 2.55, 2.66, .014)
    frente(A, CHAPA, [(-.34, .70, .06), (.34, .70, .06), (.34, 1.30, .10), (-.34, 1.30, .10)], 2.65, 2.685, .012); cano('steel', NEGRO, [(-.24, .92, 2.68), (-.24, .94, 2.72), (-.24, 1.08, 2.72), (-.24, 1.10, 2.68)], .011, 7, 3)
    frente('steel', PLAST, [(.10, 1.10, .01), (.24, 1.10, .01), (.24, 1.18, .01), (.10, 1.18, .01)], 2.68, 2.71, .006)
    for y in (.80, 1.20): torno('steel', GRIS, [(y - .06, .022), (y + .06, .022)], (.375, 2.68), 9, 'y')
    for x in (-.55, .55): frente(A, SOMBRA, [(x - .10, .74, .02), (x + .10, .74, .02), (x + .10, 1.26, .02), (x - .10, 1.26, .02)], 2.65, 2.672, .008); torno('steel', GRIS, [(x - .09, .03), (x + .09, .03)], (.60, 2.62), 10, 'x')
    for i in range(8): planta('steel', PLAST2, [(-.60, 0), (.60, 0), (.60, .02), (-.60, .02)], 0, .012, 0, giro=Matrix.Translation((0, .68 + i * .08, 2.548)) @ Matrix.Rotation(-pi / 2, 4, 'X'))
    nodo('escotilla'); planta(A, CHAPA, p8(-.56, -1.02, .27), 1.55, 1.59, .012); cano('steel', NEGRO, [(-.62, 1.59, -1.12), (-.62, 1.63, -1.12), (-.50, 1.63, -1.12), (-.50, 1.59, -1.12)], .010, 7, 3)
    # ---- Torreta chica
    nodo('torreta')
    torno('steel', PLAST, [(-.12, .84), (-.09, .86), (.02, .86), (.04, .80)], (0, .12), 40, 'y')
    fundida([(.22, -1.10), (.56, -.92), (.82, -.50), (.92, .02), (.90, .52), (.74, .98), (.44, 1.22), (.15, 1.27)], [(.0, .86, .84), (.04, .94, .94), (.10, .985, .985), (.16, 1.0, 1.0), (.23, .99, .985), (.30, .96, .945), (.37, .91, .885), (.43, .855, .815), (.48, .80, .745), (.51, .755, .69), (.53, .71, .64), (.54, .66, .59)], .10, cortes=[c_frente([(-.225, .10, .04), (.225, .10, .04), (.225, .80), (-.225, .80)], -2, -.62)])
    frente('rubber', 0x101110, [(-.22, .11), (.22, .11), (.22, .52), (-.22, .52)], -.64, -.60, 0)
    planta(A, CHAPA, [(-.18, -.56, .08), (.18, -.56, .08), (.46, -.34, .18), (.58, -.02, .2), (.56, .56, .2), (.34, .84, .15), (-.34, .84, .15), (-.56, .56, .2), (-.58, -.02, .2), (-.46, -.34, .18)], .49, .558, .010)
    octogono(.28, .28, .558, .27, .06); octogono(-.30, .36, .558, .25, .05, visores=False)
    lado(A, CHAPA, [(-.42, .55, .02), (-.08, .55, .02), (-.08, .68, .03), (-.16, .78, .03), (-.42, .80, .02)], .26, .014, .30, cortes=[c_frente([(.20, .60, .01), (.40, .60, .01), (.40, .765, .01), (.20, .765, .01)], -1, -.36)]); frente('espejo', 0x4a74a8, [(.205, .605), (.395, .605), (.395, .76), (.205, .76)], -.375, -.365, 0)
    periscopio(-.30, .55, -.16, .20)
    for s in (-1, 1): lanzahumo(s * .80, .30, -.46 if s < 0 else -.46, s, 2, .13, .7); cano('steel', TUBO, [(s * .52, .55, .72), (s * .52, .62, .74), (s * .47, .62, .98), (s * .46, .55, 1.0)], .012, 7, 4)
    antena(-.42, .46, .88, 1.45); antena(.42, .46, .88, 1.25); torno('steel', PLAST, [(.55, .04), (.60, .04), (.61, .022), (.86, .02), (.87, .032), (.93, .032), (.94, .016)], (0, .88), 12, 'y')
    # Canasto con rollos detrás.
    lado(A, CHAPA, [(1.10, .10, .02), (1.42, .14, .03), (1.42, .42, .04), (1.06, .47, .02)], 1.05, .016, 0); rollo(-.50, .50, .53, 1.22, .085); [P(x, .30, 1.42, 'z', 1, .013) for x in (-.4, 0, .4)]
    # Lanzador doble de misiles al costado izquierdo, sobre su brazo.
    solido('steel', PLAST, [[(-.70, y, z) for y, z in ((.24, .06), (.24, .34), (.44, .34), (.44, .06))], [(-1.0, y, z) for y, z in ((.28, .10), (.28, .30), (.42, .30), (.42, .10))]], .01)
    for i, y in enumerate((.245, .475)):
        for x in (-1.02, -1.235):
            torno(A, CHAPA, [(-.46, .095), (-.46, .112), (-.40, .112), (-.39, .103), (.72, .103), (.73, .112), (.80, .112), (.81, .09)], (x, y), 20, 'z'); torno('polymer', 0x101211, [(-.468, .070), (-.464, .088), (-.45, .092)], (x, y), 20, 'z')
    for z in (-.20, .18, .56): frente(A, SOMBRA, [(-1.36, .125, .06), (-.895, .125, .06), (-.895, .595, .06), (-1.36, .595, .06)], z - .03, z + .03, .008)
    # ---- Mantelete y cañón automático de 30 mm
    nodo('mantelete')
    loft(A, CHAPA, [[(x, y, z) for x, y in superel(0, 0, w, h, 28, p)] for z, w, h, p in ((.16, .20, .17, .45), (-.12, .21, .182, .5), (-.30, .205, .18, .55), (-.42, .17, .155, .7), (-.52, .125, .125, .9), (-.62, .105, .105, 1), (-.78, .095, .095, 1), (-.80, .085, .085, 1))])
    torno('steel', PLAST, [(-.60, .010), (-.61, .02), (-.36, .02), (-.35, .03), (-.28, .03)], (.155, -.05), 12, 'z')
    nodo('tubo')
    torno('steel', PLAST, [(-2.30, .046), (-1.62, .048), (-1.61, .056), (-1.56, .056), (-1.55, .050), (-.95, .054), (-.94, .066), (-.80, .068), (-.70, .068)], (0, 0), 20, 'z')
    torno('polymer', 0x060606, [(-2.544, .036), (-2.53, .036)], (0, 0), 14, 'z')
    torno('steel', NEGRO, [(-2.54, .030), (-2.54, .062), (-2.52, .068), (-2.46, .068), (-2.455, .050), (-2.43, .050), (-2.425, .068), (-2.36, .068), (-2.355, .050), (-2.33, .050), (-2.325, .064), (-2.27, .060)], (0, 0), 20, 'z')

if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); buf, tabla = bytearray(), []
    ruedas = lambda R, W, M, X, r: lambda: (rueda_apoyo(R, W), motriz(M, W, 'motriz'), rueda_apoyo(X, W, 'tensora', 5), rodillo(r, W * .8, 'rodillo'))
    for nombre, f in (('tank', tanque), ('ifv', liviano), ('tankw', ruedas(.36, .215, .30, .28, .09)), ('ifvw', ruedas(.30, .185, .26, .24, .08))):
        f()
        for _, _, _, me, _ in T.PIECES: me.transform(Matrix.Scale(1 / ESC, 4))
        print(nombre, T.exportar(buf, tabla, nombre), 'triángulos', flush=True)
    cab = json.dumps({'paleta': T.PALETA, 'tabla': tabla}, separators=(',', ':')).encode(); cab += b' ' * (-len(cab) % 4)
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'modelos', 'blindados.bin')
    open(d, 'wb').write(zlib.compress(struct.pack('<I', len(cab)) + cab + bytes(buf), 9)); print('blindados.bin', os.path.getsize(d) // 1024, 'kB')
