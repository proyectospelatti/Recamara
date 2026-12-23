"""4×4 y camioneta con ametralladora, sobre las láminas de referencia: frente angular de tres listones,
faros rectangulares hundidos, guardabarros trapezoidales. Comparten frente, ruedas y mecánica.
Uso: python blender/livianos.py  →  src/modelos/livianos.bin   (frente hacia -z, piso en y = 0)
Las medidas de la cabina (parabrisas, volante, asientos) son las que usa el interior en primera persona."""
import os, sys, math, json, struct, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector, Matrix
import taller as T
from taller import nodo, lado, frente, planta, torno, cano, cerrar, malla, c_lado, c_frente, gira
from cuatri import loft, bulto, cerrado, perno, espejo, recorte, CHAPA, SOMBRA, PLAST, PLAST2, NEGRO, GOMA, TUBO, ACERO, GRIS, CROMO
pi, sin, cos = math.pi, math.sin, math.cos
ESC = 3.2
ASIENTO, COSTURA, MADERA = 0x45443a, 0x2b2b24, 0x6b5236

def grillete(x, y, z, s):
    """Grillete rojo con su perno, colgando hacia afuera (s = -1 adelante, 1 atrás)."""
    lado('steel', TUBO, [(z - s * .05, y - .03, .008), (z + s * .035, y - .03, .012), (z + s * .035, y + .03, .012), (z - s * .05, y + .03, .008)], .026, .003, x)
    cano('steel', 0x9c3b28, [(x - .034, y, z + s * .015), (x - .038, y - .035, z + s * .05), (x, y - .066, z + s * .07), (x + .038, y - .035, z + s * .05), (x + .034, y, z + s * .015)], .0105, 8, 4)
    torno('steel', CROMO, [(x - .05, .012), (x + .05, .012)], (y, z + s * .015), 10, 'x')
def remaches(mat, pts, eje, s, r=.008, col=GRIS):
    for x, y, z in pts: perno(x, y, z, eje, r, .006, s, col)

def sup(x, a, b):
    t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def interp(z, tabla):
    """Valor suave entre puntos (z, v), con pendiente continua."""
    if z <= tabla[0][0]: return tabla[0][1]
    for i, ((a, u), (b, v)) in enumerate(zip(tabla, tabla[1:])):
        if z <= b:
            t = (z - a) / (b - a); p = tabla[max(0, i - 1)]; q = tabla[min(len(tabla) - 1, i + 2)]
            m0 = (v - p[1]) / (b - p[0]) * (b - a); m1 = (q[1] - u) / (q[0] - a) * (b - a)
            return (2 * t ** 3 - 3 * t * t + 1) * u + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * v + (t ** 3 - t * t) * m1
    return tabla[-1][1]
def cilindro(s, z, y, r, a=.55, b=1.3, n=40): return T.torno_malla(sorted([(s * a, r), (s * b, r)]), (y, z), n, 'x')
def arco(mat, col, x0, x1, zc, yc, r0, r1, a0=-12, a1=192, n=26):
    """Media caña que envuelve la rueda (barrero de adentro)."""
    A = [math.radians(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    lado(mat, col, [(zc + r1 * cos(a), yc + r1 * sin(a)) for a in A] + [(zc + r0 * cos(a), yc + r0 * sin(a)) for a in reversed(A)], abs(x1 - x0), 0, (x0 + x1) / 2)
def aleta(s, zc, W, yc=.47, a0=-6, a1=186, n=30, r=.535):
    """Guardabarros: labio redondeado que nace de la carrocería y envuelve la rueda."""
    sec = [(-.07, .0), (-.05, .052), (.0, .066), (.045, .060), (.078, .040), (.092, .014), (.088, -.010), (.070, -.014), (.02, -.012), (-.05, -.010)]
    R = []
    for i in range(n + 1):
        u = i / n; a = math.radians(a0 + (a1 - a0) * u); k = .35 + .65 * min(1, sin(pi * u) * 2.6); w = W(zc + r * cos(a)) if callable(W) else W
        R.append([(s * (w + x * (k if x > 0 else 1)), yc + (r + d * (k if d > 0 else 1)) * sin(a), zc + (r + d * (k if d > 0 else 1)) * cos(a)) for x, d in sec])
    loft('paint', CHAPA, R)
def piel(mat, col, s, plan, y0, y1, panza=.026, esp=.045, cierre=.0, cortes=(), n=30, m=12, inclina=0, bis=0):
    """Chapa curva: recorre la planta (x, z) y se abomba en altura. plan: puntos por donde pasa."""
    c = [Vector((p[0], p[1])) for p in plan]; L = [0]
    for a, b in zip(c, c[1:]): L.append(L[-1] + (b - a).length)
    tx, tz = [(l, p.x) for l, p in zip(L, c)], [(l, p.y) for l, p in zip(L, c)]
    F, D = [], []
    for i in range(n + 1):
        l = L[-1] * i / n; q = Vector((interp(l, tx), interp(l, tz))); e = 1e-3
        t = Vector((interp(min(L[-1], l + e), tx) - interp(max(0, l - e), tx), interp(min(L[-1], l + e), tz) - interp(max(0, l - e), tz))).normalized(); N = Vector((t.y, -t.x)) * (1 if t.y > 0 or (abs(t.y) < 1e-6 and t.x < 0) else -1)
        f, d = [], []
        for j in range(m + 1):
            v = j / m; y = y0 + (y1 - y0) * v; b = panza * (1 - abs(2 * v - 1.08) ** 2.4) - inclina * v
            o = q + N * b; h = q + N * (b - esp); f.append((s * o.x, y, o.y)); d.append((s * h.x, y, h.y))
        F.append(f + d[::-1])
    loft(mat, col, F, cortes=cortes)
def losa(mat, col, anillos, **k): loft(mat, col, anillos, **k)
def superel(cx, cy, w, h, n=20, p=.5):
    """Contorno redondeado (x, y)."""
    f = lambda v: math.copysign(abs(v) ** p, v); return [(cx + w * f(cos(2 * pi * i / n)), cy + h * f(sin(2 * pi * i / n))) for i in range(n)]
def paragolpes(z0, y, ancho, caida, sentido, h=.105, d=.085, corte=None):
    """Paragolpes de chapa embutida, curvo en planta y con las puntas redondeadas."""
    R = []; n = 34
    for i in range(n + 1):
        u = -1 + 2 * i / n; x = ancho * sin(u * pi / 2) if False else ancho * u; z = z0 + sentido * -caida * abs(u) ** 3.2; k = (1 - max(0, (abs(u) - .86) / .14) ** 2.4 * .55)
        ang = math.atan(caida * 3.2 * abs(u) ** 2.2 / ancho) * (1 if u > 0 else -1) * sentido
        R.append([(x + q * sin(ang) * -1, y + v * k, z + q * cos(ang) * sentido * -1 * -1) for q, v in superel(0, 0, d * k, h, 18, .62)])
    loft('paint', SOMBRA, R, cortes=corte or ())

YH = [(-2.13, 1.030), (-2.09, 1.075), (-2.0, 1.108), (-1.7, 1.150), (-1.2, 1.192), (-.64, 1.222)]
YF = [(-2.13, .955), (-2.09, 1.0), (-1.98, 1.036), (-1.6, 1.068), (-1.15, 1.085), (-.85, 1.118), (-.64, 1.190)]
WF = [(-2.13, .800), (-2.09, .840), (-1.98, .880), (-1.7, .902), (-1.2, .908), (-.64, .888)]
def trompa():
    """Capó y guardabarros en una sola piel continua, que se redondea hacia la parrilla."""
    R = []
    zs = [-2.13, -2.122, -2.105, -2.08, -2.04, -1.98, -1.9, -1.8, -1.65, -1.5, -1.35, -1.2, -1.05, -.92, -.8, -.72, -.64]
    for z in zs:
        yh, yf, W = interp(z, YH), interp(z, YF), interp(z, WF); r = .085; half = []
        for i in range(15):
            x = (W - r) * i / 14; lomo = yh + .020 * (1 - (x / .56) ** 2) if x < .56 else yh
            half.append((x, yf + (lomo - yf) * (1 - sup(x, .50, .665)) + .012 * sup(x, .62, .74) * (1 - sup(x, .76, W))))
        yt = half[-1][1]
        for i in range(1, 7): a = pi / 2 * i / 6; half.append((W - r + r * sin(a), yt - r * (1 - cos(a))))
        for i in range(1, 7): v = i / 6; y = yt - r - (yt - r - .60) * v; half.append((W + .014 * sin(pi * v), y))
        R.append([(-x, y, z) for x, y in half[::-1]] + [(x, y, z) for x, y in half[1:]])
    boca = c_frente([(-.485, .815, .06), (.485, .815, .06), (.455, 1.005, .07), (-.455, 1.005, .07)], -2.4, -2.05)
    cor = [boca, c_frente([(-.60, .5), (.60, .5), (.60, .74), (-.60, .74)], -3, -.5)]
    for s in (-1, 1): cor += [cilindro(s, -1.4, .47, .535), T.torno_malla([(-2.4, .098), (-2.075, .098)], (s * .655, .915), 30, 'z')]
    loft('paint', CHAPA, R, cortes=cor)

def frente_comun():
    nodo('cuerpo')
    trompa()
    # Toma de aire: bulto suave sobre el capó, con la boca hacia adelante.
    def jor(z, w, h): y = interp(z, YH) + .012; return [(w * cos(pi * i / 14), y - .012 + h * sin(pi * i / 14) ** .62, z) for i in range(15)]
    loft('paint', CHAPA, [jor(z, w, h) for z, w, h in ((-1.52, .235, .046), (-1.50, .25, .056), (-1.40, .262, .058), (-1.2, .255, .046), (-1.0, .225, .024), (-.88, .19, .006))], cortes=[c_frente([(-.205, 1.172, .012), (.205, 1.172, .012), (.19, 1.212, .012), (-.19, 1.212, .012)], -1.7, -1.44)])
    planta('polymer', 0x0c0d0d, [(-.2, -1.45), (.2, -1.45), (.2, -1.435), (-.2, -1.435)], 1.17, 1.213, 0)
    for i in range(3): planta('steel', PLAST2, [(-.2, -1.50), (.2, -1.50), (.2, -1.45), (-.2, -1.45)], 1.180 + i * .012, 1.184 + i * .012, 0)
    # Junta del capó: hendidura fina que sigue la curva.
    for s in (-1, 1): cano('polymer', NEGRO, [(s * .575, interp(z, YF) + (interp(z, YH) - interp(z, YF)) * .555 + .001, z) for z in (-2.08, -1.9, -1.6, -1.3, -1.0, -.70)], .0045, 5, 4)
    def g(s):
        aleta(s, -1.4, lambda z: interp(z, WF)); arco('polymer', NEGRO, s * .56, s * .90, -1.4, .47, .515, .533); lado('polymer', NEGRO, [(-1.4 + .53 * cos(math.radians(a)), .47 + .53 * sin(math.radians(a))) for a in range(-10, 191, 10)], .02, 0, s * .56)
        for i in range(5): lado('polymer', NEGRO, [(-.90 + i * .042, .93), (-.887 + i * .042, .93), (-.862 + i * .042, .99), (-.875 + i * .042, .99)], .010, 0, s * .912)
        # Faro redondo con aro, vidrio abombado y reja; guiño al lado.
        c = (s * .655, .915)
        torno('steel', 0x9aa09f, [(-2.095, .040), (-2.075, .096)], c, 30, 'z'); torno('faro', 0xf3f6ff, [(-2.142, .001), (-2.139, .035), (-2.130, .065), (-2.112, .088), (-2.105, .088)], c, 30, 'z')
        torno('paint', CHAPA, [(-2.128, .092), (-2.144, .097), (-2.150, .106), (-2.144, .117), (-2.10, .124)], c, 34, 'z', cortes=[T.torno_malla([(-2.3, .091), (-2.0, .091)], c, 30, 'z')])
        for d in (-.045, .045): cano('steel', NEGRO, [(c[0] + d, c[1] - .098, -2.146), (c[0] + d, c[1], -2.170), (c[0] + d, c[1] + .098, -2.146)], .0045, 6, 5); cano('steel', NEGRO, [(c[0] - .098, c[1] + d, -2.146), (c[0], c[1] + d, -2.170), (c[0] + .098, c[1] + d, -2.146)], .0045, 6, 5)
        torno('guino', 0xf08a24, [(-2.150, .001), (-2.146, .020), (-2.136, .032), (-2.10, .034)], (s * .64, .765), 18, 'z'); torno('steel', NEGRO, [(-2.134, .040), (-2.10, .042)], (s * .64, .765), 18, 'z')
    espejo(g)
    # Parrilla hundida: malla fina y tres listones curvos de sección redonda.
    frente('polymer', 0x0c0d0d, [(-.49, .81), (.49, .81), (.46, 1.01), (-.46, 1.01)], -2.056, -2.04, 0)
    for i in range(15): cano('steel', PLAST2, [(-.434 + i * .062, .82, -2.066), (-.434 + i * .062, 1.0, -2.066)], .004, 5, 1)
    for y, w in ((.862, .465), (.912, .462), (.962, .452)): cano('paint', CHAPA, [(-w, y, -2.09), (-w * .5, y, -2.120), (0, y, -2.130), (w * .5, y, -2.120), (w, y, -2.09)], .0175, 10, 4)
    cerrado('paint', CHAPA, [(-.45, .812, -2.128), (0, .806, -2.130), (.45, .812, -2.128), (.488, .86, -2.126), (.468, .965, -2.118), (.41, 1.008, -2.114), (0, 1.014, -2.118), (-.41, 1.008, -2.114), (-.468, .965, -2.118), (-.488, .86, -2.126)], .014, 9, 4)
    frente('paint', CHAPA, [(-.76, .66, .05), (.76, .66, .05), (.76, .80, .02), (-.76, .80, .02)], -2.115, -2.03, .02)
    # Paragolpes curvo de chapa embutida, malacate, aro y grilletes.
    paragolpes(-2.24, .61, .97, .30, -1, corte=[c_frente([(-.235, .55, .02), (.235, .55, .02), (.235, .85), (-.235, .85)], -2.6, -2.10)])
    def p(s):
        grillete(s * .40, .545, -2.33, -1)
        cano('steel', TUBO, [(s * .30, .70, -2.24), (s * .30, .86, -2.31), (s * .24, .935, -2.32), (0, .94, -2.32)], .024, 11, 5)
        lado('steel', TUBO, [(-2.29, .70, .008), (-2.18, .70, .008), (-2.18, .73, .008), (-2.29, .73, .008)], .09, .004, s * .30)
        torno('faro', 0xf3f6ff, [(-2.31, .035), (-2.30, .038)], (s * .65, .612), 16, 'z'); torno('steel', NEGRO, [(-2.305, .045), (-2.22, .045)], (s * .65, .612), 16, 'z')
        torno('steel', GRIS, sorted([(s * .075, .058), (s * .10, .062), (s * .185, .060), (s * .20, .048), (s * .215, .046)]), (.63, -2.20), 18, 'x')
    espejo(p)
    torno('steel', 0x8d918c, [(-.10, .046)] + [(-.096 + i * .0113, .053 if i % 2 else .046) for i in range(18)] + [(.10, .046)], (.63, -2.20), 16, 'x')
    frente('steel', ACERO, [(-.12, .515, .01), (.12, .515, .01), (.12, .60, .01), (-.12, .60, .01)], -2.355, -2.32, .005, cortes=[c_frente([(-.095, .54), (.095, .54), (.095, .578), (-.095, .578)], -2.5, -2.2)])
    cano('steel', 0x9a3b27, [(0, .56, -2.345), (0, .53, -2.38), (.028, .505, -2.385), (.034, .47, -2.385), (0, .45, -2.385), (-.028, .468, -2.385)], .010, 8, 4)
    lado('steel', GRIS, [(-2.22, .47, .01), (-2.0, .35, .02), (-1.65, .35, .02), (-1.65, .39), (-1.98, .39, .02), (-2.2, .51)], .78, .006, 0)
    for x in (-.24, 0, .24): lado('steel', PLAST2, [(-2.1, .395), (-1.75, .335, .01), (-1.70, .345), (-2.08, .415)], .035, .003, x)
    # Torpedo, trabas del capó, limpiaparabrisas y espejos.
    nodo('detalle')
    def d(s):
        lado('polymer', NEGRO, [(-1.94, 1.10, .008), (-1.86, 1.12, .008), (-1.86, 1.15, .008), (-1.94, 1.135, .008)], .05, .005, s * .46)
        planta('polymer', NEGRO, [(s * .10, -.86, .01), (s * .62, -.86, .01), (s * .62, -.79, .01), (s * .10, -.79, .01)], 1.215, 1.226, .002)
        for i in range(9): planta('polymer', PLAST2, [(s * (.14 + i * .055), -.85), (s * (.15 + i * .055), -.85), (s * (.15 + i * .055), -.80), (s * (.14 + i * .055), -.80)], 1.226, 1.230, 0)
    espejo(d)

def mecanica(axle):
    nodo('detalle')
    espejo(lambda s: lado('steel', NEGRO, [(-axle - .55, .52, .02), (axle + .62, .52, .02), (axle + .62, .66, .02), (-axle - .55, .66, .02)], .085, .006, s * .40))
    for z in (-axle - .4, -axle + .55, axle - .65, axle + .5): frente('steel', NEGRO, [(-.4, .55), (.4, .55), (.4, .64), (-.4, .64)], z - .05, z + .05, .004)
    for q in (-1, 1):
        z = q * axle
        torno('steel', NEGRO, [(-.76, .05), (-.70, .055), (.70, .055), (.76, .05)], (.45, z), 14, 'x'); bulto('steel', NEGRO, (.16 if q < 0 else 0, .45, z), (.17, .145, .15), n=16)
        def e(s):
            for i in range(4): lado('steel', GRIS, [(z - .5 + i * .1, .535 + i * .014), (z + .5 - i * .1, .535 + i * .014), (z + .5 - i * .1, .546 + i * .014), (z - .5 + i * .1, .546 + i * .014)], .06, 0, s * .50)
            a, b = Vector((s * .60, .46, z + .13)), Vector((s * .52, .92, z + .16)); cano('steel', CROMO, [a, a.lerp(b, .5)], .014, 9, 1); cano('steel', 0x8f3b2b if q < 0 else 0x3f5140, [a.lerp(b, .4), b], .030, 12, 1)
            torno('steel', ACERO, sorted([(s * .70, .15), (s * .71, .15)]), (.45, z), 24, 'x')
        espejo(e)
    torno('steel', ACERO, [(-axle + .1, .032), (axle - .1, .032)], (.02, .53), 12, 'z')
    lado('steel', GRIS, [(-.35, .44, .03), (.25, .44, .03), (.25, .60, .03), (-.35, .60, .03)], .30, .012, 0)
    cano('steel', 0x5d4a3a, [(-.30, .54, .1), (-.52, .50, .5), (-.56, .50, axle + .2), (-.56, .52, axle + .72)], .032, 10, 4); torno('steel', 0x6d5b4c, [(.45, .04), (.48, .085), (1.0, .085), (1.03, .04)], (-.55, .50), 18, 'z')
def estribo(z0, z1):
    def e(s):
        cano('steel', TUBO, [(s * .78, .56, z0 - .08), (s * .97, .47, z0), (s * .985, .465, z0 + .12), (s * .985, .465, z1 - .12), (s * .97, .47, z1), (s * .78, .56, z1 + .08)], .026, 11, 5)
        planta('steel', PLAST2, [(s * .80, z0 + .06, .01), (s * .965, z0 + .06, .01), (s * .965, z1 - .06, .01), (s * .80, z1 - .06, .01)], .462, .474, 0, cortes=[T.torno_malla([(.4, .021), (.5, .021)], (s * (.835 + (i % 3) * .048), z0 + .12 + i * .052), 6, 'y') for i in range(int((z1 - z0 - .2) / .052))])
    espejo(e)
def espejos(z, y):
    def e(s):
        cano('steel', NEGRO, [(s * .84, y - .20, z), (s * .95, y - .16, z), (s * 1.045, y - .08, z), (s * 1.05, y + .02, z)], .011, 8, 4); cano('steel', NEGRO, [(s * .84, y - .10, z), (s * 1.045, y - .04, z)], .008, 7, 1)
        frente('polymer', NEGRO, [(s * .985, y - .06, .03), (s * 1.125, y - .06, .03), (s * 1.12, y + .13, .03), (s * .99, y + .13, .03)], z - .025, z + .022, .012); frente('espejo', 0x9fb0b6, [(s * 1.0, y - .045, .02), (s * 1.11, y - .045, .02), (s * 1.106, y + .115, .02), (s * 1.004, y + .115, .02)], z + .018, z + .026, 0)
    espejo(e)
def snorkel(pts):
    x, y, z = pts[-1]
    cano('polymer', NEGRO, pts, .046, 14, 6); torno('polymer', NEGRO, [(y - .03, .048), (y, .056), (y + .05, .058), (y + .055, .05)], (x, z), 18, 'y')
    lado('polymer', NEGRO, [(z - .13, y + .05, .02), (z + .07, y + .05, .03), (z + .07, y + .15, .04), (z - .10, y + .165, .02)], .13, .014, x); frente('polymer', 0x070808, [(x - .05, y + .068), (x + .05, y + .068), (x + .05, y + .145), (x - .05, y + .145)], z - .128, z - .118, 0)
    for i in range(4): frente('polymer', PLAST2, [(x - .05, y + .08 + i * .018), (x + .05, y + .08 + i * .018), (x + .05, y + .084 + i * .018), (x - .05, y + .084 + i * .018)], z - .135, z - .122, 0)
def cuero(x, z, y, w, d, resp, h=.58, inc=.14, cab=True):
    """Asiento con almohadón, respaldo, rebordes y apoyacabezas. z: centro del almohadón; resp: z del respaldo."""
    planta('rubber', ASIENTO, [(x - w / 2, z - d / 2, .07), (x + w / 2, z - d / 2, .07), (x + w / 2, z + d / 2, .05), (x - w / 2, z + d / 2, .05)], y - .07, y + .06, .032, vueltas=2)
    g = gira((x, y + .05, resp), rx=inc)
    frente('rubber', ASIENTO, [(x - w / 2 + .01, y + .02, .05), (x + w / 2 - .01, y + .02, .05), (x + w / 2 - .035, y + h, .11), (x - w / 2 + .035, y + h, .11)], resp - .055, resp + .06, .034, vueltas=2, giro=g)
    for q in (-1, 1):
        lado('rubber', ASIENTO, [(z - d / 2 + .05, y + .03, .03), (z + d / 2 - .04, y + .03, .03), (z + d / 2 - .04, y + .095, .03), (z - d / 2 + .08, y + .085, .03)], .06, .024, x + q * (w / 2 - .045), vueltas=2)
        frente('rubber', ASIENTO, [(x + q * (w / 2 - .09), y + .10, .03), (x + q * (w / 2 - .02), y + .10, .03), (x + q * (w / 2 - .035), y + h - .10, .03), (x + q * (w / 2 - .10), y + h - .10, .03)], resp - .095, resp - .03, .024, vueltas=2, giro=g)
    for i in range(-2, 3): cano('rubber', COSTURA, [(x + i * w * .13, y + .0615, z - d * .38), (x + i * w * .13, y + .0615, z + d * .30)], .0035, 5, 1); cano('rubber', COSTURA, [(x + i * w * .12, y + .14, resp - .0555), (x + i * w * .12, y + h - .09, resp - .0555)], .0035, 5, 1); T.PIECES[-1][3].transform(g)
    if cab:
        frente('rubber', ASIENTO, [(x - .15, y + h + .05, .05), (x + .15, y + h + .05, .05), (x + .13, y + h + .20, .05), (x - .13, y + h + .20, .05)], resp - .05, resp + .045, .03, vueltas=2, giro=g)
        for q in (-1, 1): cano('steel', CROMO, [(x + q * .07, y + h - .03, resp), (x + q * .07, y + h + .08, resp)], .007, 7, 1); T.PIECES[-1][3].transform(g)
def cola(z, y0=.72, y1=1.2, w=.80):
    """Compuerta estampada, paragolpes trasero con luces, enganche y grilletes."""
    nodo('cuerpo')
    frente('paint', CHAPA, [(-w, y0, .02), (w, y0, .02), (w, y1, .02), (-w, y1, .02)], z - .045, z + .015, .012)
    paragolpes(z + .06, .60, .95, .13, 1, .10, .075)
    def c(s):
        frente('paint', CHAPA, [(s * .30, y0 + .05, .02), (s * (w - .32), y0 + .05, .02), (s * (w - .32), y1 - .05, .02), (s * .30, y1 - .05, .02)], z + .01, z + .026, .008)
        r = gira((s * .74, .61, z + .115), ry=s * .20) @ Matrix.Translation((0, 0, .028))
        frente('steel', NEGRO, [(s * .62, .565, .01), (s * .86, .565, .01), (s * .86, .665, .01), (s * .62, .665, .01)], z + .06, z + .088, .004, giro=r); frente('stop', 0xc3211a, [(s * .635, .58, .006), (s * .75, .58, .006), (s * .75, .65, .006), (s * .635, .65, .006)], z + .084, z + .098, .003, giro=r); frente('guino', 0xf08a24, [(s * .76, .58, .006), (s * .845, .58, .006), (s * .845, .65, .006), (s * .76, .65, .006)], z + .084, z + .098, .003, giro=r)
        grillete(s * .40, .55, z + .14, 1)
        for y in (y0 + .06, y1 - .10): frente('steel', GRIS, [(s * (w - .10), y - .025, .006), (s * (w - .01), y - .025, .006), (s * (w - .01), y + .025, .006), (s * (w - .10), y + .025, .006)], z + .01, z + .03, .004)
    espejo(c)
    nodo('detalle')
    frente('steel', NEGRO, [(-.075, .42, .01), (.075, .42, .01), (.075, .53, .01), (-.075, .53, .01)], z + .06, z + .14, .006); torno('steel', CROMO, [(z + .13, .014), (z + .20, .014)], (0, .475), 10, 'z'); torno('steel', CROMO, [(z + .185, .014), (z + .19, .028), (z + .21, .032), (z + .23, .028), (z + .24, .012)], (0, .475), 14, 'z')
def antena(x, y, z, h=1.6):
    torno('polymer', NEGRO, [(y, .022), (y + .05, .020), (y + .06, .012), (y + .14, .010)], (x, z), 10, 'y'); cano('steel', NEGRO, [(x, y + .13, z), (x - .01, y + h * .55, z + .03), (x - .03, y + h, z + .09)], .0045, 6, 3, r1=.002)

def jeep():
    AX = 1.4
    frente_comun(); mecanica(AX); estribo(-.56, .72); nodo('cuerpo')
    def s_(s):
        # Zócalo redondeado, parantes y caja curva con la esquina trasera envolvente.
        loft('paint', CHAPA, [[(s * (.80 + x), .575 + y, z) for x, y in superel(0, 0, .085, .078, 16, .6)] for z in (-.90, -.4, .1, .5, .90)])
        boca = c_lado([(-.555, 1.6), (-.545, 1.12), (-.47, .88, .12), (-.30, .70, .14), (0, .672, .1), (.30, .70, .14), (.47, .88, .12), (.545, 1.12), (.555, 1.6)], *sorted((s * .6, s * 1.2)))
        ar = cilindro(s, 1.4, .47, .535); ad = cilindro(s, -1.4, .47, .535)
        piel('paint', CHAPA, s, [(.876, -.66), (.880, 0), (.880, .8), (.876, 1.6), (.862, 1.95), (.80, 2.10), (.70, 2.135)], .60, 1.215, cortes=[boca, ar, ad], n=44)
        aleta(s, 1.4, .893); arco('polymer', NEGRO, s * .56, s * .885, 1.4, .47, .515, .533); lado('polymer', NEGRO, [(1.4 + .53 * cos(math.radians(a)), .47 + .53 * sin(math.radians(a))) for a in range(-10, 191, 10)], .02, 0, s * .56)
        lado('polymer', NEGRO, [(-.60, 1.196, .008), (2.02, 1.212, .008), (2.02, 1.232, .008), (-.60, 1.216, .008)], .075, .006, s * .835, cortes=[c_lado([(-.56, 1.1), (.52, 1.1), (.52, 1.3), (-.56, 1.3)], *sorted((s * .7, s * 1.0)))])
        for y in (1.10, 1.145): cano('paint', CHAPA, [(s * .9005, y, .80), (s * .9025, y, 1.3), (s * .899, y, 1.75), (s * .888, y, 1.93)], .008, 8, 4)
        # Puerta baja de caño con malla.
        nodo('puertaI' if s < 0 else 'puertaD')
        cerrado('steel', TUBO, [(s * .893, y, z) for z, y in ((-.555, 1.15), (.0, 1.155), (.50, 1.15), (.455, .92), (.34, .715), (-.0, .70), (-.27, .715), (-.45, .92))], .019, 10, 5)
        cano('steel', TUBO, [(s * .892, .93, -.47), (s * .892, .93, .47)], .014, 9, 1); cano('steel', TUBO, [(s * .892, 1.14, -.20), (s * .892, .93, .02), (s * .892, 1.14, .24)], .012, 8, 1)
        for i in range(12): z = -.40 + i * .072; cano('steel', NEGRO, [(s * .889, .93, z), (s * .889, .72 + max(0, abs(z) - .28) * 1.1, z)], .0035, 4, 1)
        for y in (.78, .855): cano('steel', NEGRO, [(s * .889, y, -.36), (s * .889, y, .38)], .0035, 4, 1)
        for y in (.86, 1.06): torno('steel', GRIS, [(y - .03, .016), (y + .03, .016)], (s * .902, -.57), 10, 'y')
        lado('steel', GRIS, [(.42, 1.04, .008), (.50, 1.04, .008), (.50, 1.08, .008), (.42, 1.08, .008)], .03, .004, s * .905)
        # Jaula: del parabrisas al arco del medio, arco de atrás y riostras.
        nodo('cuerpo')
        cano('paint', SOMBRA, [(s * .862, 1.79, -.675), (s * .845, 1.90, -.45), (s * .83, 1.945, .10), (s * .82, 1.95, .70), (s * .81, 1.95, 1.02), (s * .815, 1.88, 1.16), (s * .82, 1.60, 1.56), (s * .825, 1.225, 2.03)], .030, 11, 5)
        for z in (.70, 1.04): cano('paint', SOMBRA, [(s * .835, 1.215, z + .02), (s * .825, 1.60, z + .01), (s * .815, 1.94, z)], .029, 11, 2)
        for z, y in ((.72, 1.22), (1.06, 1.22), (2.03, 1.235)): planta('steel', GRIS, [(s * .775, z - .06, .01), (s * .885, z - .06, .01), (s * .885, z + .06, .01), (s * .775, z + .06, .01)], y, y + .012, .003); [perno(s * (.83 + a * .038), y + .012, z + b * .042, 'y', .008, .008, 1, ACERO) for a in (-1, 1) for b in (-1, 1)]
    espejo(s_)
    for z in (-.40, .70, 1.04): y = 1.91 if z < 0 else 1.95; cano('paint', SOMBRA, [(-.84 if z < 0 else -.815, y, z), (0, y + .012, z), (.84 if z < 0 else .815, y, z)], .029, 11, 3)
    cano('paint', SOMBRA, [(-.81, 1.94, .72), (0, 1.955, 1.02), (.81, 1.94, .72)], .020, 9, 1); cano('steel', TUBO, [(-.815, 1.42, .72), (.815, 1.42, .72)], .022, 10, 1)
    # Parabrisas partido: marco, burletes y parante central.
    g = gira((0, 1.2, -.715), rx=.06)
    frente('paint', CHAPA, [(-.89, 1.17, .02), (.89, 1.17, .02), (.87, 1.80, .05), (-.87, 1.80, .05)], -.745, -.69, .010, giro=g, cortes=[c_frente([(s * .035, 1.245, .03), (s * .825, 1.245, .03), (s * .805, 1.74, .04), (s * .035, 1.74, .03)], -1, -.5) for s in (-1, 1)])
    espejo(lambda s: frente('polymer', NEGRO, [(s * .028, 1.238, .03), (s * .832, 1.238, .03), (s * .812, 1.747, .04), (s * .028, 1.747, .03)], -.735, -.70, 0, giro=g, cortes=[c_frente([(s * .042, 1.252, .03), (s * .818, 1.252, .03), (s * .798, 1.733, .04), (s * .042, 1.733, .03)], -1, -.5)]))
    nodo('detalle')
    def w(s):
        torno('steel', ACERO, [(-.775, .014), (-.745, .018)], (s * .40, 1.235), 10, 'z'); cano('steel', NEGRO, [(s * .40, 1.235, -.77), (s * .30, 1.40, -.757)], .0065, 6, 1); cano('rubber', NEGRO, [(s * .42, 1.30, -.752), (s * .18, 1.50, -.742)], .008, 6, 1)
        cuero(s * .46, .14, 1.02, .52, .56, .42)
        frente('steel', NEGRO, [(s * .46 - .2, .84), (s * .46 + .2, .84), (s * .46 + .2, .96), (s * .46 - .2, .96)], -.06, .36, .01)
        # Asientos de atrás sobre los cajones de las ruedas.
        planta('paint', SOMBRA, [(s * .40, .90, .02), (s * .80, .90, .02), (s * .80, 1.92, .02), (s * .40, 1.92, .02)], .84, 1.06, .012); cuero(s * .60, 1.36, 1.13, .38, .56, 1.70, .42, .12, False)
        lado('steel', GRIS, [(1.70, .86, .01), (2.05, .86, .01), (2.05, 1.05, .02), (1.70, 1.05, .02)], .24, .010, s * .62)
    espejo(w)
    espejos(-.62, 1.36); snorkel([(.84, 1.04, -1.34), (.93, 1.07, -1.20), (.955, 1.14, -.90), (.955, 1.45, -.80), (.945, 1.80, -.755)]); antena(-.80, 1.232, 2.02)
    # Mampara, tablero, consola, piso acanalado y portarrueda.
    lado('paint', SOMBRA, [(-.70, .82), (-.62, .82), (-.60, 1.19), (-.70, 1.19)], 1.58, .006, 0); lado('polymer', PLAST, [(-.70, 1.20, .01), (-.66, 1.232, .02), (-.41, 1.236, .035), (-.40, 1.05, .03), (-.68, .98)], 1.58, .012, 0)
    lado('polymer', PLAST2, [(-.50, .84, .02), (.55, .84, .02), (.55, 1.00, .03), (-.05, .98, .04), (-.42, 1.08, .03)], .22, .014, 0); cano('steel', NEGRO, [(.0, 1.0, -.12), (.0, 1.13, -.16)], .009, 7, 1); bulto('polymer', NEGRO, (0, 1.15, -.165), (.024, .026, .024), n=12, m=8); cano('steel', NEGRO, [(-.46, 1.12, -.52), (-.46, 1.26, -.30)], .032, 11, 1)
    planta('steel', 0x33352f, [(-.79, -.66), (.79, -.66), (.79, 2.09), (-.79, 2.09)], .79, .835, .004)
    for i in range(-6, 7): planta('steel', 0x3d3f38, [(i * .058 - .016, .95), (i * .058 + .016, .95), (i * .058 + .016, 2.06), (i * .058 - .016, 2.06)], .835, .845, .003)
    cola(2.12)
    frente('steel', TUBO, [(-.12, .98, .02), (.12, .98, .02), (.12, 1.22, .02), (-.12, 1.22, .02)], 2.13, 2.24, .010); torno('steel', TUBO, [(2.20, .09), (2.27, .09)], (0, 1.12), 18, 'z')
    for i in range(3): a = pi / 2 + i * 2 * pi / 3; perno(.06 * cos(a), 1.12 + .06 * sin(a), 2.42, 'z', .012, .03, 1, CROMO)
    # Boca de los bidones: canasto a cada lado de la rueda.
    espejo(lambda s: (planta('steel', TUBO, [(s * .50, 2.13, .01), (s * .80, 2.13, .01), (s * .80, 2.31, .01), (s * .50, 2.31, .01)], .79, .805, .003), cano('steel', TUBO, [(s * .505, .95, 2.14), (s * .505, .95, 2.31), (s * .795, .95, 2.31), (s * .795, .95, 2.14)], .009, 7, 1), cano('steel', TUBO, [(s * .505, .80, 2.305), (s * .505, .95, 2.305)], .008, 6, 1), cano('steel', TUBO, [(s * .795, .80, 2.305), (s * .795, .95, 2.305)], .008, 6, 1)))

def truck(AX, caja=True):
    """caja=False: solo la cabina y el frente (los usa el camión de carga)."""
    dz = 1.4 - AX
    frente_comun()
    for p in T.PIECES: p[3].transform(Matrix.Translation((0, 0, dz)))
    mecanica(AX); estribo(-.70, .55); nodo('cuerpo')
    z0 = -.665 + dz
    # Relleno entre el capó y el parabrisas de la cabina.
    lado('paint', CHAPA, [(-.80 + dz, 1.10), (-.80 + dz, 1.224), (-.965, 1.262, .01), (-.90, 1.262), (-.90, 1.10)], 1.62, .008, 0)
    def s_(s):
        loft('paint', CHAPA, [[(s * (.80 + x), .575 + y, z) for x, y in superel(0, 0, .085, .078, 16, .6)] for z in (-1.05, -.5, 0, .5, 1.05)])
        nodo('cuerpo')
        # Parante delantero, puerta con panza (pieza aparte: gira al subir y bajar) y parante trasero.
        ad, ar = cilindro(s, -AX, .47, .535), cilindro(s, AX, .47, .535)
        piel('paint', CHAPA, s, [(.876, z0 - .02), (.878, -.858)], .60, 1.262, n=4, cortes=[ad]); piel('paint', CHAPA, s, [(.879, .146), (.878, .43)], .60, 1.262, n=5)
        nodo('puertaI' if s < 0 else 'puertaD')
        piel('paint', CHAPA, s, [(.8785, -.848), (.880, -.4), (.8795, .136)], .662, 1.262, n=10, m=14)
        nodo('cuerpo')
        lado('polymer', NEGRO, [(-.90, 1.255, .006), (.42, 1.255, .006), (.42, 1.278, .006), (-.90, 1.278, .006)], .07, .010, s * .838)
        nodo('puertaI' if s < 0 else 'puertaD')
        lado('polymer', PLAST, [(-.80, .72, .03), (-.02, .72, .03), (.07, .86, .03), (.07, 1.22, .03), (-.80, 1.22, .03)], .02, .006, s * .802); lado('polymer', NEGRO, [(-.50, .98, .02), (-.08, .98, .02), (-.08, 1.03, .02), (-.50, 1.03, .02)], .05, .012, s * .775)
        for y in (.80, .845): cano('paint', CHAPA, [(s * (.8985 + (y - .80) * .12), y, -.80), (s * (.900 + (y - .80) * .12), y, -.35), (s * (.8995 + (y - .80) * .12), y, .10)], .008, 8, 3)
        lado('polymer', NEGRO, [(-.06, 1.14, .012), (.08, 1.14, .012), (.08, 1.205, .012), (-.06, 1.205, .012)], .016, .004, s * .893); lado('steel', ACERO, [(-.045, 1.165, .006), (.065, 1.165, .006), (.065, 1.182, .006), (-.045, 1.182, .006)], .022, .004, s * .906)
        for y in (.80, 1.12): torno('steel', GRIS, [(y - .035, .016), (y + .035, .016)], (s * .905, -.855), 10, 'y')
        nodo('cuerpo')
        # Parantes: A inclinado, marco de la ventanilla y pilar C en chapa que se cierra hacia arriba.
        cano('paint', CHAPA, [(s * .845, 1.25, -.95), (s * .80, 1.57, -.735), (s * .748, 1.88, -.51)], .040, 12, 4)
        loft('paint', CHAPA, [[(s * (cx + x), y, .285 - .03 * k + q) for x, q in superel(0, 0, .040, .150, 18, .55)] for y, cx, k in ((1.25, .838, 0), (1.45, .822, .2), (1.65, .795, .5), (1.80, .768, .8), (1.915, .738, 1))])
        cano('polymer', NEGRO, [(s * .838, 1.29, -.885), (s * .752, 1.868, -.487), (s * .752, 1.878, .08), (s * .838, 1.30, .115)], .012, 7, 1)
        if not caja: return
        # Caja: chapa con pasarrueda, panel perforado, rieles y ganchos.
        a = AX
        piel('paint', CHAPA, s, [(.884, .455), (.888, 1.2), (.886, 2.0), (.872, 2.42), (.81, 2.57), (.71, 2.605)], .60, 1.262, cortes=[ar], n=44)
        aleta(s, a, .902); arco('polymer', NEGRO, s * .56, s * .89, a, .47, .515, .533); lado('polymer', NEGRO, [(a + .53 * cos(math.radians(q)), .47 + .53 * sin(math.radians(q))) for q in range(-10, 191, 10)], .02, 0, s * .56)
        for y in (1.12, 1.17): cano('paint', CHAPA, [(s * .9105, y, .56), (s * .9135, y, 1.2), (s * .911, y, 2.0), (s * .899, y, 2.38)], .008, 8, 4)
        lado('polymer', NEGRO, [(.45, 1.255, .008), (2.46, 1.255, .008), (2.46, 1.285, .008), (.45, 1.285, .008)], .09, .014, s * .862)
        for z in (.62, 1.3, 2.0, 2.45): cano('steel', ACERO, [(s * .902, 1.24, z - .035), (s * .93, 1.215, z), (s * .902, 1.24, z + .035)], .006, 6, 3)
        # Arco antivuelco detrás de la cabina, con riostra.
        cano('paint', SOMBRA, [(s * .80, 1.27, .53), (s * .79, 1.75, .515), (s * .755, 1.95, .505), (s * .66, 1.995, .50), (0, 1.998, .50)], .032, 11, 5); cano('paint', SOMBRA, [(s * .785, 1.80, .515), (s * .82, 1.28, 1.02)], .027, 10, 1)
    espejo(s_)
    # Techo con nervios, marco del parabrisas, luneta y mampara.
    def t(z, w, y):
        c = [(w * math.copysign(abs(cos(pi * i / 24)) ** .42, cos(pi * i / 24)), y - .085 + (.085 + .030 * (1 - abs(cos(pi * i / 24)))) * sin(pi * i / 24) ** .55, z) for i in range(25)]
        return c + [(-w * .9, y - .10, z), (w * .9, y - .10, z)]
    loft('paint', CHAPA, [t(z, w, y) for z, w, y in ((-.555, .735, 1.885), (-.545, .75, 1.912), (-.52, .762, 1.932), (-.45, .772, 1.95), (-.25, .782, 1.962), (.0, .784, 1.964), (.22, .780, 1.956), (.33, .768, 1.936), (.375, .752, 1.912), (.39, .735, 1.885))])
    for x in (-.48, -.24, 0, .24, .48): lado('paint', SOMBRA, [(-.36, 1.955), (-.30, 1.985 - abs(x) * .012, .02), (.18, 1.990 - abs(x) * .012, .02), (.24, 1.955)], .045, .010, x)
    cano('paint', CHAPA, [(0, 1.265, -.945), (0, 1.90, -.505)], .020, 8, 1)
    frente('paint', CHAPA, [(-.80, .70), (.80, .70), (.80, 1.27), (-.80, 1.27)], .36, .42, .006); frente('paint', CHAPA, [(-.76, 1.26, .01), (.76, 1.26, .01), (.735, 1.92, .03), (-.735, 1.92, .03)], .345, .39, .008, cortes=[c_frente([(-.63, 1.30, .04), (.63, 1.30, .04), (.60, 1.80, .04), (-.60, 1.80, .04)], 0, 1)])
    frente('paint', CHAPA, [(-.83, .92), (.83, .92), (.83, 1.27, .01), (-.83, 1.27, .01)], .455, .50, .006)
    nodo('detalle')
    def w(s):
        cuero(s * .41, -.12, 1.0, .50, .54, .16, .54, .10); frente('steel', NEGRO, [(s * .41 - .2, .715), (s * .41 + .2, .715), (s * .41 + .2, .94), (s * .41 - .2, .94)], -.34, .10, .01)
        torno('steel', ACERO, [(-1.0, .014), (-.96, .018)], (s * .38, 1.275), 10, 'z'); cano('steel', NEGRO, [(s * .38, 1.275, -.985), (s * .26, 1.44, -.862)], .0065, 6, 1); cano('rubber', NEGRO, [(s * .42, 1.34, -.918), (s * .14, 1.55, -.772)], .008, 6, 1)
    espejo(w)
    espejos(-.80, 1.42); snorkel([(.84, 1.04, -1.34 + dz), (.93, 1.07, -1.20 + dz), (.955, 1.14, -.90 + dz), (.95, 1.50, -.92), (.90, 1.90, -.72)])
    if caja: antena(-.82, 1.285, 2.50, 1.7)
    lado('paint', SOMBRA, [(-.93, .82), (-.86, .82), (-.84, 1.22), (-.93, 1.22)], 1.60, .006, 0); lado('polymer', PLAST, [(-.93, 1.22, .01), (-.90, 1.238, .02), (-.665, 1.236, .035), (-.66, 1.05, .03), (-.90, .98)], 1.60, .012, 0); lado('polymer', PLAST2, [(-.76, .715, .02), (.28, .715, .02), (.28, .98, .03), (-.30, .96, .04), (-.68, 1.08, .03)], .22, .014, 0); cano('steel', NEGRO, [(-.41, 1.14, -.76), (-.41, 1.26, -.56)], .032, 11, 1)
    planta('steel', 0x33352f, [(-.79, -.90), (.79, -.90), (.79, .38), (-.79, .38)], .68, .715, .004)
    if not caja: return
    planta('steel', 0x33352f, [(-.84, .47), (.84, .47), (.84, 2.58), (-.84, 2.58)], .90, .945, .004)
    for i in range(-7, 8): planta('steel', 0x3d3f38, [(i * .112 - .026, .50), (i * .112 + .026, .50), (i * .112 + .026, 2.55), (i * .112 - .026, 2.55)], .945, .958, .004)
    cola(2.60, .735, 1.262, .84)
    nodo('detalle'); espejo(lambda s: cano('steel', ACERO, [(s * .80, 1.22, 2.56), (s * .84, 1.02, 2.40)], .008, 6, 2))

def rueda():
    """Todo terreno 0,43 m de radio, con la llanta de ocho calados."""
    nodo('rueda'); K = .43 / .31; W = .135
    perf = [(-W * .80, .232), (-W * .99, .27), (-W * 1.03, .325), (-W * .97, .375), (-W * .78, .404), (0, .409), (W * .78, .404), (W * .97, .375), (W * 1.03, .325), (W * .99, .27), (W * .80, .232)]
    aro = lambda m, c, pts, n=40: loft(m, c, [[(x, r * cos(2 * pi * k / n), r * sin(2 * pi * k / n)) for k in range(n)] for x, r in pts], tapas=False)
    aro('rubber', GOMA, perf)
    N = 24
    for i in range(N):
        for s in (-1, 1):
            a0 = 2 * pi * (i + (.5 if s > 0 else 0)) / N
            for x0, x1, a, w, r0, r1 in ((.012, .066, .03, .052, .400, .430), (.074, .118, -.03, .056, .392, .427)):
                q = lambda x, r, t: (s * x, r * cos(t), r * sin(t)); sec = []
                for x, k in ((x0, .8), (x0 + .008, 1), (x1 - .008, 1), (x1, .8)): t = a0 + a + (x - x0) * .5; e = r1 if k == 1 else r1 - .006; sec.append([q(x, r0, t - w * .95), q(x, e, t - w * .78 * k), q(x, e, t + w * .78 * k), q(x, r0, t + w * .95)])
                loft('rubber', 0x232423, sec)
            if i % 2: t = a0 - .02; loft('rubber', 0x222322, [[(s * x, r * cos(u), r * sin(u)) for u in (t - .05, t - .04, t + .04, t + .05)] for x, r in ((W * 1.0, .388), (W * 1.075, .365), (W * 1.07, .335), (W * 1.0, .325))])
    for s in (-1, 1):
        o = lambda pts: [(s * x, r) for x, r in pts][::s]
        aro('paint', SOMBRA, [(.045, .236), (.108, .240), (.118, .232), (.118, .196), (.100, .188), (.020, .184)])
        for i in range(16): a = 2 * pi * (i + .5) / 16; perno(s * .118, .214 * cos(a), .214 * sin(a), 'x', .008, .007, s, ACERO)
        for i in range(8):
            a = 2 * pi * i / 8; c, d = cos(a), sin(a); n = lambda x, r, t: (s * x, r * c - t * d, r * d + t * c)
            loft('paint', CHAPA, [[n(.085, .06, -.030), n(.085, .06, .030), n(.055, .06, .028), n(.055, .06, -.028)], [n(.098, .125, -.026), n(.098, .125, .026), n(.062, .125, .022), n(.062, .125, -.022)], [n(.104, .194, -.046), n(.104, .194, .046), n(.066, .194, .042), n(.066, .194, -.042)]])
        torno('paint', SOMBRA, o([(.05, .084), (.088, .082), (.096, .070), (.098, .046), (.120, .042), (.126, .030), (.126, .001)]), (0, 0), 24, 'x')
        for i in range(6): a = i * pi / 3; perno(s * .095, .060 * cos(a), .060 * sin(a), 'x', .010, .012, s, CROMO)
    aro('steel', 0x0d0e0d, [(-.02, .188), (-.02, .02), (.02, .02), (.02, .188)], 24)

if __name__ == '__main__':
    AXLE = float(sys.argv[1]) if len(sys.argv) > 1 else 1.62
    bpy.ops.wm.read_factory_settings(use_empty=True); buf, tabla = bytearray(), []
    for nombre, f in (('jeep', jeep), ('truck', lambda: truck(AXLE)), ('rueda', rueda)):
        f()
        for _, _, _, me, _ in T.PIECES: me.transform(Matrix.Scale(1 / ESC, 4))
        print(nombre, T.exportar(buf, tabla, nombre), 'triángulos', flush=True)
    cab = json.dumps({'paleta': T.PALETA, 'tabla': tabla}, separators=(',', ':')).encode(); cab += b' ' * (-len(cab) % 4)
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'modelos', 'livianos.bin')
    open(d, 'wb').write(zlib.compress(struct.pack('<I', len(cab)) + cab + bytes(buf), 9)); print('livianos.bin', os.path.getsize(d) // 1024, 'kB')
