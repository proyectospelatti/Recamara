"""Cuatriciclo táctico, medido sobre las vistas de referencia (frente, costado y planta).
Uso: python blender/cuatri.py  →  src/modelos/cuatri.bin
Frente hacia -z, piso en y = 0, en metros. Se guarda a mitad de escala (el formato llega a ±1 m)."""
import os, sys, math, json, struct, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
import taller as T
from taller import nodo, lado, frente, planta, torno, cano, cerrar, curva, malla, redondear, c_lado, c_frente, gira
pi, sin, cos = math.pi, math.sin, math.cos

# Colores: la chapa (paint) va en blanco y el juego la tiñe con el camuflaje del bando.
CHAPA, CLARA, SOMBRA = 0xffffff, 0xffffff, 0xb4b4b4
PLAST, PLAST2, NEGRO, GOMA, CUERO = 0x2b2d2c, 0x383a38, 0x161817, 0x1d1e1d, 0x232423
TUBO, ACERO, GRIS, CROMO = 0x2a2d2c, 0x6f7472, 0x4b4f4e, 0xb4b9ba
# Del dibujo de costado (píxeles del recorte) a metros.
def L(px, py, r=None):
    p = ((px - 830) * .001443, (1030 - py) * .001443); return p if r is None else (*p, r)

def loft(mat, col, secc, tapas=True, **k):
    """Superficie que une secciones (listas de puntos 3D con igual cantidad)."""
    bm = bmesh.new(); R = [[bm.verts.new(Vector(p)) for p in s] for s in secc]
    for A, B in zip(R, R[1:]):
        n = len(A)
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    if tapas: bm.faces.new(R[0]); bm.faces.new(R[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('l'); bm.to_mesh(me); bm.free()
    return cerrar(me, mat, col, simple=True, desgaste=False, **k)
def bulto(mat, col, c, ejes, giro=(0, 0, 0), n=14, m=9, p=1.0):
    """Elipsoide (p<1: más cuadrado)."""
    bm = bmesh.new(); f = lambda v: math.copysign(abs(v) ** p, v); an = []
    for j in range(1, m):
        t = pi * j / m; an.append([bm.verts.new((ejes[0] * f(sin(t)) * f(cos(2 * pi * i / n)), ejes[1] * f(cos(t)), ejes[2] * f(sin(t)) * f(sin(2 * pi * i / n)))) for i in range(n)])
    a, b = bm.verts.new((0, ejes[1], 0)), bm.verts.new((0, -ejes[1], 0))
    for A, B in zip(an, an[1:]):
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    for i in range(n): bm.faces.new((a, an[0][(i + 1) % n], an[0][i])); bm.faces.new((b, an[-1][i], an[-1][(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free()
    me.transform(Matrix.Translation(c) @ Matrix.Rotation(giro[2], 4, 'Z') @ Matrix.Rotation(giro[1], 4, 'Y') @ Matrix.Rotation(giro[0], 4, 'X'))
    return cerrar(me, mat, col, simple=True, desgaste=False)
def cerrado(mat, col, pts, r, n=9, k=5):
    """Caño que vuelve sobre sí mismo."""
    P = [Vector(p) for p in pts]; c = []
    for i in range(len(P)):
        a, b, d, e = P[i - 1], P[i], P[(i + 1) % len(P)], P[(i + 2) % len(P)]
        for j in range(k): t = j / k; c.append(.5 * ((2 * b) + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3))
    s = []
    for i, p in enumerate(c):
        t = (c[(i + 1) % len(c)] - c[i - 1]).normalized(); u = Vector((0, 1, 0)); a = t.cross(u).normalized() if abs(t.y) < .95 else Vector((1, 0, 0)); u = a.cross(t).normalized()
        s.append([p + (a * cos(2 * pi * j / n) + u * sin(2 * pi * j / n)) * r for j in range(n)])
    loft(mat, col, s + [s[0]], tapas=False)
def perno(x, y, z, eje='x', r=.0075, h=.006, s=1, col=ACERO):
    c = {'x': (y, z), 'y': (x, z), 'z': (x, y)}[eje]; o = {'x': x, 'y': y, 'z': z}[eje]
    torno('steel', col, sorted([(o, r), (o + s * h * .7, r), (o + s * h, r * .7)]), c, 8, eje)
def espejo(f):
    for s in (-1, 1): f(s)
def recorte(pts, y0=-.2, y1=1.6): return malla(pts, y0, y1, 'y')

def carroceria():
    nodo('cuerpo')
    # Guardabarros: arco con canto quebrado, visto de costado, que en planta se abre hacia atrás.
    del_ = [L(168, 512, .012), L(236, 424, .03), L(500, 382, .03), L(552, 398, .03), L(632, 492, .02), L(642, 612, .006), L(598, 624, .006), L(590, 522, .03), L(500, 448, .04), L(262, 470, .03), L(200, 530, .01)]
    tra = [L(1040, 606, .006), L(1056, 560, .02), L(1106, 470, .03), L(1160, 428, .03), L(1470, 388, .02), L(1518, 420, .012), L(1548, 490, .01), L(1478, 458, .03), L(1184, 478, .04), L(1132, 524, .03), L(1096, 602, .006)]
    def g(s):
        corte = lambda pts: recorte([(s * x, z) for x, z in pts])
        lado('paint', CHAPA, del_, .37, .011, s * .425, vueltas=2, angulo=24, cortes=[corte([(.565, -1.1), (.9, -1.1), (.9, -.2), (.605, -.2), (.6, -.45)]), corte([(.1, -1.1), (.475, -1.1), (.475, -.80), (.1, -.80)])])
        lado('paint', CHAPA, tra, .37, .011, s * .425, vueltas=2, angulo=24, cortes=[corte([(.605, .2), (.9, .2), (.9, 1.2), (.55, 1.2), (.6, .7)])])
        # Canto exterior en relieve y ribete de goma abajo.
        for arco, dx in (([L(176, 505), L(240, 432), L(498, 391), L(546, 406), L(624, 498), L(634, 606)], .592), ([L(1049, 600), L(1064, 562), L(1112, 476), L(1163, 436), L(1468, 397), L(1512, 426)], .59)):
            pts = [(s * (dx - (.10 if z < -.8 else .045 if z < -.6 else .0) - (.035 if z > .8 else 0)), y, z) for z, y in arco]
            cano('paint', SOMBRA, pts, .0085, 7, 3)
        # Escudos de barro: del guardabarros al estribo, adelante y atrás.
        lado('polymer', PLAST, [L(596, 616, .004), L(644, 606, .004), L(658, 700, .01), L(700, 786, .01), L(700, 826, .008), L(660, 822, .02), L(622, 730, .02)], .40, .006, s * .405)
        lado('polymer', PLAST, [L(1040, 604, .004), L(1092, 596, .004), L(1064, 716, .02), L(1040, 812, .02), L(1004, 822, .008), L(1000, 786, .01), L(1024, 700, .02)], .40, .006, s * .405)
        # Estribo calado con garras y borde levantado.
        x0, x1, z0, z1 = .205, .575, L(676, 0)[0], L(1022, 0)[0]
        cal = [T.torno_malla([(.2, .021), (.5, .021)], (s * x, z), 12, 'y') for x in (.33, .43, .52) for z in (z0 + .075, z0 + .155, z0 + .235)]
        planta('polymer', PLAST, [(s * x0, z0, .01), (s * x1, z0, .01), (s * x1, z1, .01), (s * x0, z1, .01)], .318, .346, .004, cortes=cal)
        lado('polymer', PLAST2, [(z0 - .01, .30, .012), (z1 + .01, .30, .012), (z1, .372, .012), (z0, .372, .012)], .03, .006, s * .58)
        for i in range(7):
            z = z0 + .035 + i * .04; frente('polymer', NEGRO, [(s * .24, .344), (s * .56, .344), (s * .55, .356), (s * .25, .356)], z - .004, z + .004, .0) if i % 2 else None
        for i in range(5): lado('polymer', NEGRO, [(z1 - .19 + i * .032, .344), (z1 - .176 + i * .032, .344), (z1 - .182 + i * .032, .362)], .28, 0, s * .4)
        # Etiqueta de advertencia sobre el guardabarros.
        planta('polymer', 0xcfcabb, [(s * .47, -.445, .004), (s * .53, -.445, .004), (s * .53, -.345, .004), (s * .47, -.345, .004)], .925, .9285, 0, giro=gira((s * .5, .92, -.4), rx=-.17)); planta('polymer', 0xc2572e, [(s * .47, -.445), (s * .53, -.445), (s * .53, -.425), (s * .47, -.425)], .925, .9292, 0, giro=gira((s * .5, .92, -.4), rx=-.17))
        # Faldón trasero y reflectores.
        lado('steel', 0xa3271c, [L(1346, 404, .006), L(1424, 400, .006), L(1424, 418, .006), L(1346, 424, .006)], .02, .002, s * .60)
    espejo(g)
    # Capó: chapa central con nervio, que sube hacia la consola.
    lado('paint', CHAPA, [L(206, 440, .02), L(240, 418, .02), L(470, 372, .02), L(560, 356, .02), L(560, 470, .02), L(262, 500, .02)], .56, .02, 0, vueltas=2, angulo=24)
    lado('paint', CHAPA, [L(176, 436, .008), L(232, 412, .02), L(520, 374, .01), L(520, 396, .01), L(240, 432, .015), L(190, 452, .006)], .97, .008, 0, vueltas=2, angulo=24, cortes=[recorte([(s * .50, -1.1), (s * .40, -1.1), (s * .30, -1.02), (s * .45, -.90), (s * .50, -.86)]) for s in (-1, 1)])
    planta('paint', CHAPA, [(-.10, -.90, .02), (.10, -.90, .02), (.155, -.72, .02), (.15, -.50, .02), (-.15, -.50, .02), (-.155, -.72, .02)], .87, .905, .008, giro=gira((0, .895, -.7), rx=-.165))
    # Costados del cuerpo: el panel en Z que baja del tanque y corre hacia la cola.
    pan = [L(486, 398, .02), L(560, 346, .03), L(700, 326, .03), L(768, 344, .03), L(806, 384, .02), L(794, 410, .02), L(862, 470, .03), L(944, 512, .03), L(1002, 502, .02), L(1092, 470, .02), L(1112, 520, .02), L(1046, 606, .006), L(976, 610, .02), L(888, 556, .03), L(702, 482, .03), L(630, 500, .02), L(560, 420, .02)]
    toma = [L(572, 378, .008), L(704, 362, .008), L(676, 392, .01), L(604, 408, .01)]
    def p(s):
        lado('paint', CHAPA, pan, .085, .014, s * .195, vueltas=2, angulo=24, cortes=[c_lado(toma, *sorted((s * .222, s * .3)))])
        lado('polymer', NEGRO, toma, .03, 0, s * .205)
        for i in range(3): z, y = L(610 + i * 26, 398 - i * 7); lado('polymer', PLAST2, [(z, y), (z + .012, y), (z + .034, y + .022), (z + .022, y + .022)], .024, .002, s * .216)
        # Transición del panel al guardabarros trasero.
        loft('paint', CHAPA, [[(s * .2, y0, z), (s * .27, y0 - .012, z), (s * .30, y0 - .05, z), (s * .22, y0 - .06, z)] for z, y0 in ((.30, .80), (.42, .855), (.52, .875), (.70, .89), (.92, .885))])
        # Tapa del motor (izquierda y derecha), con la tapa redonda del embrague y su aro.
        lado('polymer', PLAST, [L(640, 512, .02), L(700, 486, .02), L(884, 562, .03), L(972, 622, .02), L(1000, 700, .03), L(936, 786, .02), L(690, 786, .02), L(652, 690, .02)], .30, .01, s * .055)
        lado('polymer', PLAST2, [L(644, 508, .01), L(704, 482, .015), L(858, 556, .01), L(690, 588, .01), L(650, 560, .01)], .06, .008, s * .2)
        lado('polymer', NEGRO, [L(654, 508, .006), L(676, 502, .006), L(706, 546, .006), L(692, 552, .006)], .064, .002, s * .201)
        lado('steel', GRIS, [L(800, 640, .02), L(880, 600, .02), L(960, 640, .02), L(940, 740, .03), L(836, 756, .03)], .05, .008, s * .215)
        z, y = L(757, 695); torno('steel', PLAST2, [(s * .2, .112), (s * .226, .112), (s * .238, .104), (s * .24, .084), (s * .252, .078), (s * .256, .02), (s * .256, .001)] if s > 0 else [(-.256, .001), (-.256, .02), (-.252, .078), (-.24, .084), (-.238, .104), (-.226, .112), (-.2, .112)], (y, z), 30, 'x')
        for i in range(8): a = i * pi / 4 + .2; perno(s * .236, y + .097 * sin(a), z + .097 * cos(a), 'x', .0065, .006, s, CROMO)
        for i in range(5): cano('steel', NEGRO, [(s * .2, .655 - i * .001, -.16 + i * .045), (s * .222, .668, -.15 + i * .045), (s * .2, .68, -.14 + i * .045)], .009, 6, 3)
        # Bajo de la cola, donde cuelga el silenciador.
        lado('polymer', NEGRO, [L(1100, 470), L(1500, 440), L(1500, 480), L(1130, 520)], .25, .006, s * .36)
    espejo(p)
    # Consola y tapa del tanque.
    def co(z, w, y, h=.06): return [(-w, y - h, z), (-w * .96, y - .018, z), (-w * .7, y, z), (0, y + .008, z), (w * .7, y, z), (w * .96, y - .018, z), (w, y - h, z)]
    loft('polymer', PLAST, [co(z, w, y) for z, w, y in ((-.60, .10, .93), (-.54, .135, .965), (-.49, .145, 1.0), (-.40, .125, .995), (-.30, .13, 1.012), (-.18, .145, 1.018), (-.09, .13, .985), (-.02, .11, .925))])
    torno('polymer', NEGRO, [(1.0, .052), (1.026, .052), (1.032, .046), (1.05, .044), (1.055, .036), (1.056, .001)], (0, -.215), 24, 'y')
    for i in range(12): a = i * pi / 6; planta('polymer', PLAST2, [(.043 * cos(a) - .004, -.215 + .043 * sin(a) - .004), (.043 * cos(a) + .004, -.215 + .043 * sin(a) - .004), (.043 * cos(a) + .004, -.215 + .043 * sin(a) + .004), (.043 * cos(a) - .004, -.215 + .043 * sin(a) + .004)], 1.03, 1.05, 0)
    # Asiento: angosto contra el tanque, ancho atrás, con el borde caído y costura.
    def a(z, w, y, c): return [(-w * .9, y - .10, z), (-w, y - .058, z), (-w * .97, y - .026, z), (-w * .8, y - .004, z), (-w * .4, y + c, z), (0, y + c * 1.2, z), (w * .4, y + c, z), (w * .8, y - .004, z), (w * .97, y - .026, z), (w, y - .058, z), (w * .9, y - .10, z)]
    s_ = [(-.045, .115, .952, .0), (-.03, .138, .966, .004), (.02, .150, .948, .004), (.07, .165, .926, .004), (.14, .188, .912, .003), (.24, .212, .908, .003), (.34, .218, .914, .004), (.44, .212, .925, .005), (.52, .198, .932, .005), (.565, .178, .928, .004), (.59, .14, .908, .002)]
    loft('rubber', CUERO, [a(*q) for q in s_])
    for w in (.78,): espejo(lambda s: cano('rubber', 0x0f100f, [(s * q[1] * w, q[2] + .0005, q[0]) for q in s_[1:-1]], .0028, 5, 3))
    planta('polymer', NEGRO, [(-.045, .575, .01), (.045, .575, .01), (.045, .612, .01), (-.045, .612, .01)], .885, .915, .005)
    # Piso de la parrilla trasera y porta herramientas.
    planta('polymer', PLAST, [(-.30, .56, .04), (.30, .56, .04), (.33, 1.0, .04), (-.33, 1.0, .04)], .86, .885, .006)
    planta('polymer', NEGRO, [(-.43, .72, .03), (-.24, .72, .03), (-.24, .95, .03), (-.43, .95, .03)], .885, .925, .008); planta('polymer', PLAST2, [(-.40, .76, .025), (-.27, .76, .025), (-.27, .90, .025), (-.40, .90, .025)], .92, .934, .004)

def trompa():
    nodo('cuerpo')
    # Frente negro con las ópticas quebradas, la parrilla de panal y la defensa inferior.
    frente('polymer', NEGRO, [(-.33, .62, .03), (.33, .62, .03), (.49, .72, .03), (.50, .82, .03), (.40, .885, .03), (-.40, .885, .03), (-.50, .82, .03), (-.49, .72, .03)], -.93, -.76, .012)
    frente('paint', CHAPA, [(-.20, .818, .01), (.20, .818, .01), (.23, .872, .02), (.10, .888), (-.10, .888), (-.23, .872, .02)], -.952, -.86, .01, vueltas=3)
    def f(s):
        aro = [(s * .195, .770, .01), (s * .235, .815, .012), (s * .375, .858, .015), (s * .455, .835, .02), (s * .47, .775, .015), (s * .36, .708, .015), (s * .24, .712, .012)]
        c = Vector((s * .33, .784)); esc = lambda k: [(c.x + (x - c.x) * k, c.y + (y - c.y) * k, r) for x, y, r in aro]
        g = gira((s * .3, .78, -.93), ry=-s * .30)
        frente('polymer', PLAST2, aro, -.962, -.90, .008, giro=g, cortes=[c_frente(esc(.78), -1.0, -.935)])
        frente('steel', 0x0c0d0d, esc(.77), -.94, -.93, 0, giro=g)
        for dx, w in ((.055, .052), (-.045, .046)):
            u = s * dx; q = [(c.x + u - w * .9, c.y - .028 + (.012 if dx > 0 else 0), .012), (c.x + u + w * .75, c.y - .03 + (.012 if dx > 0 else 0), .012), (c.x + u + w * .9, c.y + .022 + (.012 if dx > 0 else 0), .012), (c.x + u - w * .7, c.y + .028 + (.012 if dx > 0 else 0), .012)]
            frente('faro', 0xf3f6ff, q, -.951, -.935, .005, giro=g); frente('steel', CROMO, [(x + (x - c.x - u) * .14, y + (y - c.y - (.012 if dx > 0 else 0)) * .22, r) for x, y, r in q], -.944, -.934, .002, giro=g)
        frente('polymer', PLAST, [(s * .17, .60, .01), (s * .36, .645, .02), (s * .30, .52, .02), (s * .19, .46, .01)], -.93, -.80, .01, giro=gira((s * .2, .6, -.9), ry=-s * .35))
        frente('guino', 0xf08a24, [(s * .262, .60, .006), (s * .298, .605, .006), (s * .286, .535, .006), (s * .262, .545, .006)], -.945, -.92, .004, giro=gira((s * .2, .6, -.9), ry=-s * .35))
    espejo(f)
    for j in range(6):
        for i in range(-7, 8):
            x = i * .029 + (.0145 if j % 2 else 0); y = .652 + j * .0245
            if abs(x) > .19: continue
            cel = [(x + .0165 * cos(pi / 6 + k * pi / 3), y + .0165 * sin(pi / 6 + k * pi / 3)) for k in range(6)]; hu = [(x + .0125 * cos(pi / 6 + k * pi / 3), y + .0125 * sin(pi / 6 + k * pi / 3)) for k in range(6)]
            bm = bmesh.new(); A = [bm.verts.new((*q, -.948)) for q in cel]; B = [bm.verts.new((*q, -.948)) for q in hu]; C = [bm.verts.new((*q, -.934)) for q in hu]
            for k in range(6): m = (k + 1) % 6; bm.faces.new((A[k], B[k], B[m], A[m])); bm.faces.new((B[k], C[k], C[m], B[m]))
            me = bpy.data.meshes.new('h'); bm.to_mesh(me); bm.free(); cerrar(me, 'polymer', PLAST2, simple=True, desgaste=False)
    frente('steel', ACERO, [(.095, .70, .006), (.15, .70, .006), (.15, .745, .006), (.095, .745, .006)], -.954, -.944, .003)
    # Malacate con cable, guía y gancho; chapa de abajo.
    frente('steel', PLAST2, [(-.15, .53, .01), (.15, .53, .01), (.15, .60, .01), (-.15, .60, .01)], -.95, -.85, .006)
    torno('steel', 0x8d918c, [(-.075, .036)] + [(-.072 + i * .009, .041 if i % 2 else .036) for i in range(17)] + [(.075, .036)], (.565, -.955), 16, 'x')
    espejo(lambda s: torno('steel', GRIS, sorted([(s * .075, .048), (s * .092, .048), (s * .096, .04), (s * .14, .038), (s * .145, .03)]), (.565, -.955), 18, 'x'))
    frente('steel', ACERO, [(-.075, .47, .008), (.075, .47, .008), (.075, .525, .008), (-.075, .525, .008)], -1.0, -.965, .004, cortes=[c_frente([(-.055, .485), (.055, .485), (.055, .51), (-.055, .51)], -1.1, -.9)])
    cano('steel', 0x9a3b27, [(0, .50, -.985), (0, .47, -1.015), (.022, .452, -1.02), (.03, .425, -1.02), (.004, .405, -1.02), (-.02, .418, -1.02)], .0085, 8, 4)
    frente('paint', SOMBRA, [(-.195, .425, .012), (.195, .425, .012), (.155, .275, .02), (-.155, .275, .02)], -.935, -.905, .008, giro=gira((0, .42, -.92), rx=.5), cortes=[c_frente([(x - .012, .30, .008), (x + .012, .30, .008), (x + .012, .38, .008), (x - .012, .38, .008)], -.95, -.927) for x in (-.09, 0, .09)])
    espejo(lambda s: perno(s * .165, .405, -.93, 'z', .010, .012, -1))

def caneria():
    nodo('tubos')
    R = .0185
    # Defensa: dos caños al medio y un lazo quebrado alrededor de cada óptica.
    def d(s):
        cano('steel', TUBO, [(s * .165, .40, -.93), (s * .168, .50, -.985), (s * .172, .62, -1.035), (s * .175, .80, -1.05), (s * .175, .91, -1.01), (s * .18, .945, -.95)], .022, 10, 4)
        cano('steel', TUBO, [(s * .172, .868, -1.035), (s * .30, .878, -1.02), (s * .43, .868, -.965), (s * .505, .80, -.90), (s * .50, .745, -.89), (s * .42, .675, -.95), (s * .30, .632, -1.0), (s * .172, .60, -1.03)], R, 9, 4)
        cano('steel', TUBO, [(s * .46, .84, -.945), (s * .45, .81, -.86), (s * .43, .80, -.80)], .013, 7, 3)
        # Lomo de la cola: baja del portaequipaje y abraza el silenciador.
        cano('steel', TUBO, [(s * .44, .94, 1.0), (s * .47, .93, 1.055), (s * .46, .80, 1.065), (s * .43, .72, 1.03), (s * .36, .69, .97)], .016, 8, 4)
    espejo(d)
    cano('steel', TUBO, [(-.175, .868, -1.045), (.175, .868, -1.045)], R, 9, 1); cano('steel', TUBO, [(-.172, .612, -1.034), (.172, .612, -1.034)], R, 9, 1)
    cano('steel', TUBO, [(-.46, .80, 1.065), (.46, .80, 1.065)], .016, 8, 1)
    # Parrilla de adelante, con dos lóbulos sobre los guardabarros.
    m = [(.0, -.965), (.17, -.965), (.34, -.94), (.405, -.86), (.46, -.62), (.455, -.50), (.40, -.462), (.31, -.468), (.275, -.52), (.225, -.60), (.0, -.615)]
    y = lambda z: .948 + (z + .7) * .06
    cerrado('steel', TUBO, [(x, y(z), z) for x, z in m] + [(-x, y(z), z) for x, z in m[-2:0:-1]], .0155, 9, 4)
    for z, w in ((-.80, .42), (-.665, .452)): cano('steel', TUBO, [(-w, y(z), z), (w, y(z), z)], .0125, 8, 1)
    espejo(lambda s: cano('steel', TUBO, [(s * .185, y(-.96), -.96), (s * .20, y(-.60), -.60)], .0125, 8, 1)); espejo(lambda s: cano('steel', TUBO, [(s * .33, y(-.94), -.94), (s * .345, y(-.48), -.48)], .011, 8, 1))
    for z in (-.86, -.56): espejo(lambda s: cano('steel', TUBO, [(s * .36, y(z), z), (s * .345, y(z) - .07, z + .01)], .0115, 7, 1))
    # Parrilla de atrás: base y baranda alta en tres lados.
    b = [(.0, .60), (.17, .60), (.235, .555), (.42, .545), (.47, .60), (.475, .95), (.43, 1.02), (.0, 1.035)]
    cerrado('steel', TUBO, [(x, .945, z) for x, z in b] + [(-x, .945, z) for x, z in b[-2:0:-1]], .0155, 9, 4)
    for z in (.70, .83): cano('steel', TUBO, [(-.472, .945, z), (.472, .945, z)], .0115, 8, 1)
    espejo(lambda s: cano('steel', TUBO, [(s * .215, .945, .575), (s * .215, .945, 1.03)], .0115, 8, 1))
    cano('steel', TUBO, [(-.468, .95, .565), (-.472, 1.0, .59), (-.474, 1.062, .64), (-.474, 1.066, .80), (-.47, 1.066, .96), (-.40, 1.066, 1.03), (.40, 1.066, 1.03), (.47, 1.066, .96), (.474, 1.066, .80), (.474, 1.062, .64), (.472, 1.0, .59), (.468, .95, .565)], .0145, 9, 4)
    for x, z in ((.474, .80), (.44, 1.01), (.16, 1.033), (-.16, 1.033), (-.474, .80), (-.44, 1.01)): cano('steel', TUBO, [(x, .945, z), (x, 1.066, z)], .0105, 7, 1)
    for z in (.62, .92): espejo(lambda s: cano('steel', TUBO, [(s * .36, .945, z), (s * .34, .87, z)], .0115, 7, 1))

def mecanica():
    nodo('mecanica')
    lado('steel', NEGRO, [(-.80, .34, .02), (-.62, .285, .02), (.62, .285, .02), (.78, .35, .02), (.74, .42, .02), (-.76, .42, .02)], .36, .008)
    lado('steel', GRIS, [(-.20, .42, .02), (.16, .42, .02), (.16, .62, .03), (-.1, .70, .03), (-.22, .62, .03)], .26, .01)
    def m(s):
        # Trapecios con funda, puntas de eje, disco y amortiguador con resorte de verdad.
        for z, z1 in ((-.685, -.685), (.685, .685)):
            for y0, y1, dz in ((.40, .33, .11), (.505, .42, .085)):
                for q in (-1, 1): cano('steel', TUBO, [(s * .15, y0, z + q * dz), (s * .30, (y0 + y1) / 2 + .005, z + q * dz * .55), (s * .43, y1, z1)], .0145, 7, 3)
            frente('paint', SOMBRA, [(s * .23, .335, .012), (s * .40, .285, .012), (s * .385, .335, .02), (s * .30, .375, .02)], z - .125 if z < 0 else z + .115, z - .115 if z < 0 else z + .125, .003)
            torno('steel', NEGRO, sorted([(s * .16, .03), (s * .20, .042), (s * .24, .03), (s * .28, .017), (s * .36, .017), (s * .39, .034), (s * .43, .028)]), (.345, z), 14, 'x')
            torno('steel', ACERO, sorted([(s * .425, .108), (s * .431, .108)]), (.31, z), 26, 'x'); lado('steel', PLAST2, [(z + .05, .36, .01), (z + .115, .345, .01), (z + .115, .415, .01), (z + .05, .43, .01)], .045, .005, s * .43)
            a, b = Vector((s * .335, .395, z)), Vector((s * .225, .80, z + (.03 if z < 0 else -.03))); u = (b - a).normalized(); n = u.cross(Vector((0, 0, 1))).normalized(); w = u.cross(n)
            cano('steel', CROMO, [a, a.lerp(b, .55)], .011, 9, 1); cano('steel', NEGRO, [a.lerp(b, .5), b], .023, 11, 1); cano('steel', NEGRO, [a, a.lerp(b, .1)], .021, 10, 1)
            for q in (.1, .92): cano('steel', NEGRO, [a.lerp(b, q), a.lerp(b, q + .02)], .047, 16, 1)
            N = 6.5; cano('steel', 0x3c3f3d, [a.lerp(b, .11 + .81 * i / 52) + (n * cos(2 * pi * N * i / 52) + w * sin(2 * pi * N * i / 52)) * .038 for i in range(53)], .0062, 6, 2)
        cano('steel', CROMO, [(s * .08, .44, -.60), (s * .41, .36, -.60)], .0085, 8, 1); torno('rubber', GOMA, [(s * .10 + s * i * .012, .02 if i % 2 else .015) for i in range(9)][::1 if s > 0 else -1], (.435, -.60), 10, 'x')
        # Faros de cola.
        frente('stop', 0xc3211a, [(s * .27, .765, .012), (s * .36, .75, .02), (s * .375, .81, .02), (s * .28, .83, .015)], .985, 1.012, .006); frente('guino', 0xf08a24, [(s * .375, .765, .012), (s * .455, .80, .015), (s * .44, .835, .015), (s * .385, .815, .012)], .965, .995, .006)
        frente('polymer', NEGRO, [(s * .25, .74, .02), (s * .37, .73, .03), (s * .475, .79, .03), (s * .46, .85, .02), (s * .26, .85, .02)], .93, .985, .01)
    espejo(m)
    frente('polymer', PLAST, [(-.25, .86, .02), (.25, .86, .02), (.19, .66, .03), (-.19, .66, .03)], .94, .995, .012); frente('polymer', PLAST2, [(-.14, .82, .015), (.14, .82, .015), (.115, .73, .02), (-.115, .73, .02)], .99, 1.004, .005)
    torno('steel', CROMO, [(.94, .012), (1.06, .012)], (0, .43), 10, 'z'); torno('steel', CROMO, [(1.045, .012), (1.05, .024), (1.07, .028), (1.09, .024), (1.095, .012)], (0, .43), 14, 'z'); frente('steel', PLAST2, [(-.06, .37, .01), (.06, .37, .01), (.06, .46, .01), (-.06, .46, .01)], .74, 1.0, .006)
    # Escape: caño y silenciador del lado derecho, con abrazaderas y punta.
    cano('steel', ACERO, [(.12, .60, -.1), (.22, .56, .02), (.27, .555, .22), (.30, .60, .42), (.31, .63, .52)], .022, 10, 5)
    ej = lambda t: Vector((.315, .655 + .07 * t, .54 + .40 * t)); g = gira((.315, .655, .54), rx=-math.atan2(.07, .40))
    torno('steel', 0x7b6a5c, [(.52, .025), (.545, .066), (.56, .07), (.88, .07), (.895, .066), (.91, .045)], (.315, .655), 24, 'z', giro=g); torno('steel', NEGRO, [(.905, .034), (.96, .034), (.96, .026), (.93, .026)], (.315, .655), 18, 'z', giro=g)
    for z in (.58, .855): torno('steel', PLAST2, [(z, .0725), (z + .022, .0725)], (.315, .655), 24, 'z', giro=g)
    # Antena.
    torno('polymer', NEGRO, [(.92, .016), (.95, .014), (1.0, .009), (1.05, .006)], (-.44, .98), 9, 'y'); cano('steel', NEGRO, [(-.44, 1.04, .98), (-.445, 1.5, 1.0), (-.455, 1.9, 1.035)], .0035, 5, 2, r1=.0016)

def manubrio():
    nodo('manubrio')
    # Tablero con visera camuflada y pantalla; las empuñaduras quedan donde agarran las manos.
    lado('paint', CHAPA, [L(486, 330, .015), L(540, 256, .02), L(592, 232, .012), L(606, 262, .01), L(576, 338, .015), L(520, 348, .015)], .235, .02, vueltas=2, angulo=24, cortes=[malla([(.075, -.6), (.2, -.6), (.2, -.38), (.118, -.38)], .9, 1.3, 'y'), malla([(-.075, -.6), (-.2, -.6), (-.2, -.38), (-.118, -.38)], .9, 1.3, 'y')])
    frente('paint', SOMBRA, [(-.062, 1.035, .012), (.062, 1.035, .012), (.072, 1.10, .012), (-.072, 1.10, .012)], -.49, -.475, .005, giro=gira((0, 1.06, -.48), rx=-.62))
    lado('polymer', NEGRO, [(-.36, 1.02, .01), (-.31, 1.035, .01), (-.30, 1.09, .01), (-.345, 1.135, .015), (-.37, 1.12, .01)], .20, .01); lado('faro', 0x86a08a, [(-.31, 1.052, .003), (-.304, 1.05, .003), (-.327, 1.108, .003), (-.334, 1.106, .003)], .13, .001)
    cano('steel', NEGRO, [(0, .86, -.37), (0, 1.03, -.345)], .026, 10, 1)
    def h(s):
        cano('steel', TUBO, [(0, 1.045, -.35), (s * .09, 1.05, -.35), (s * .17, 1.082, -.338), (s * .25, 1.088, -.318), (s * .345, 1.086, -.292), (s * .44, 1.084, -.27)], .0125, 9, 4)
        a, b = Vector((s * .30, 1.087, -.305)), Vector((s * .452, 1.084, -.267)); cano('rubber', GOMA, [a, b], .0195, 12, 1)
        for i in range(6): q = a.lerp(b, .1 + i * .15); cano('rubber', NEGRO, [q, q + (b - a) * .03], .0215, 12, 1)
        cano('rubber', GOMA, [b, b + (b - a) * .05], .025, 12, 1)
        lado('polymer', NEGRO, [(-.34, 1.065, .008), (-.295, 1.065, .008), (-.29, 1.115, .01), (-.33, 1.12, .01)], .055, .006, s * .265); lado('steel', 0xa3271c if s > 0 else 0xd8b23a, [(-.293, 1.09, .003), (-.286, 1.09, .003), (-.286, 1.104, .003), (-.293, 1.104, .003)], .018, .001, s * .262)
        cano('steel', CROMO, [(s * .245, 1.075, -.345), (s * .29, 1.073, -.372), (s * .38, 1.073, -.35), (s * .43, 1.075, -.322)], .0065, 7, 4)
        # Cubremanos: gota que cierra hacia la punta.
        loft('polymer', PLAST, [[(s * x, 1.088 + dy + hh * cos(2 * pi * i / 14), -.372 + (x - .27) * .28 + ww * sin(2 * pi * i / 14)) for i in range(14)] for x, hh, ww, dy in ((.262, .012, .010, 0), (.285, .030, .016, 0), (.33, .050, .020, .002), (.38, .058, .021, .002), (.43, .050, .018, 0), (.475, .028, .012, -.004), (.502, .006, .005, -.006))])
        cano('polymer', NEGRO, [(s * .275, 1.088, -.383), (s * .39, 1.09, -.363), (s * .495, 1.082, -.327)], .0045, 5, 3)
        # Espejo con brazo acodado.
        cano('steel', NEGRO, [(s * .255, 1.11, -.315), (s * .262, 1.16, -.315), (s * .285, 1.20, -.312), (s * .33, 1.255, -.305)], .0075, 8, 4)
        bulto('polymer', PLAST, (s * .385, 1.285, -.305), (.072, .043, .021), (0, s * .18, s * -.10), 18, 9, .8); bulto('espejo', 0x9fb0b6, (s * .384, 1.285, -.291), (.062, .034, .011), (0, s * .18, s * -.10), 18, 7, .8)
    espejo(h)
    cano('polymer', NEGRO, [(.24, 1.07, -.33), (.20, 1.0, -.42), (.12, .93, -.45), (.08, .86, -.42)], .006, 6, 4); cano('polymer', NEGRO, [(-.24, 1.07, -.33), (-.19, .99, -.41), (-.10, .92, -.45)], .006, 6, 4)

def rueda():
    nodo('rueda')
    # Cubierta de barro con tacos en V y llanta de ocho calados con aro de retención.
    W = .118
    perf = [(-W * .78, .168), (-W, .20), (-W * 1.04, .235), (-W * .96, .268), (-W * .74, .288), (0, .293), (W * .74, .288), (W * .96, .268), (W * 1.04, .235), (W, .20), (W * .78, .168)]
    loft('rubber', GOMA, [[(x, r * cos(2 * pi * k / 40), r * sin(2 * pi * k / 40)) for k in range(40)] for x, r in perf], tapas=False)
    N = 17
    for i in range(N):
        for s in (-1, 1):
            a0 = 2 * pi * (i + (.5 if s > 0 else 0)) / N; sec = []
            for x, da, w, r0, r1 in ((.004, .085, .032, .288, .311), (.04, .05, .034, .287, .312), (.082, .0, .036, .282, .307), (.108, -.03, .038, .264, .291), (.121, -.036, .034, .236, .258)):
                q = []
                for dw, r in ((-w, r0), (-w * .8, r1), (w * .8, r1), (w, r0)): t = a0 + da * 1.5 + dw * 1.35; q.append((s * x, r * cos(t), r * sin(t)))
                sec.append(q)
            loft('rubber', 0x232423, sec)
    for s in (-1, 1):   # las dos caras: así la misma rueda sirve de los dos lados
        def aro(col, pts, n=36): loft('steel', col, [[(s * x, r * cos(2 * pi * k / n), r * sin(2 * pi * k / n)) for k in range(n)] for x, r in pts], tapas=False)
        o = lambda pts: [(s * x, r) for x, r in pts][::s]
        aro(PLAST2, [(.040, .170), (.092, .173), (.100, .167), (.100, .139), (.086, .133), (.020, .131)])
        for i in range(16): a = 2 * pi * (i + .5) / 16; perno(s * .1, .153 * cos(a), .153 * sin(a), 'x', .0062, .006, s, ACERO)
        for i in range(8):
            a = 2 * pi * i / 8; c, d = cos(a), sin(a); n = lambda x, r, t: (s * x, r * c - t * d, r * d + t * c)
            loft('steel', 0x666b69, [[n(.072, .045, -.022), n(.072, .045, .022), n(.050, .045, .020), n(.050, .045, -.020)], [n(.082, .09, -.017), n(.082, .09, .017), n(.055, .09, .014), n(.055, .09, -.014)], [n(.086, .138, -.031), n(.086, .138, .031), n(.058, .138, .028), n(.058, .138, -.028)]])
        torno('steel', PLAST2, o([(.045, .062), (.076, .060), (.082, .052), (.084, .034), (.100, .031), (.104, .022), (.104, .001)]), (0, 0), 24, 'x')
        for i in range(4): a = pi / 4 + i * pi / 2; perno(s * .08, .046 * cos(a), .046 * sin(a), 'x', .0075, .010, s, CROMO)
    torno('steel', 0x0d0e0d, [(-.018, .135), (.018, .135)], (0, 0), 24, 'x')

if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); buf, tabla = bytearray(), []
    for parte in ((carroceria, trompa), (caneria,), (mecanica,), (manubrio,), (rueda,)):
        for f in parte: f()
        for _, _, _, me, _ in T.PIECES: me.transform(Matrix.Scale(.5, 4))
        print(parte[0].__name__, T.exportar(buf, tabla, 'cuatri'), 'triángulos', flush=True)
    cab = json.dumps({'paleta': T.PALETA, 'tabla': tabla}, separators=(',', ':')).encode(); cab += b' ' * (-len(cab) % 4)
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'modelos', 'cuatri.bin')
    open(d, 'wb').write(zlib.compress(struct.pack('<I', len(cab)) + cab + bytes(buf), 9)); print('cuatri.bin', os.path.getsize(d) // 1024, 'kB')
