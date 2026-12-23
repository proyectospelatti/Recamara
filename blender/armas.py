# Armas y accesorios de Cota 17, modelados en Blender.
#   python blender/armas.py          (necesita el módulo bpy: pip install bpy)
# Escribe src/modelos/armas.bin, que lee src/modelos.js.
import os, sys, json, math, struct, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, taller as T
from taller import *

NEGRO, FOSF, GRIS, ACERO, PULIDO = 0x1a1d1c, 0x343836, 0x474c4a, 0x5c615e, 0xa6aaa5
NOGAL, NOGAL2, LADO, OLIVA, ARENA, ARENA2 = 0x64422c, 0x4a2f1f, 0x70482e, 0x3b4032, 0x8d7d5d, 0x6f6249
GOMA, POLI, LATON, COBRE, ROJO = 0x1c1d1b, 0x25282a, 0xb48d42, 0xa8643a, 0x93241c

# ---------- Formas orgánicas ----------
# Toda pieza con cuerpo (culatas, empuñaduras, cajones, cargadores) se talla con cantos que caen en
# elipse, en vez de ser una chapa con bisel. Lo fino y los insertos quedan como estaban.
HUECO = {}
_lado, _c_lado = T.lado, T.c_lado
def c_lado(pts, a, b):
    m = _c_lado(pts, a, b); HUECO[m.name] = (pts, min(a, b), max(a, b)); return m
BLANDO = {'wood': (.44, .10, .10), 'polymer': (.36, .10, .06), 'rubber': (.40, .12, .05), 'metal': (.19, .16, .035), 'steel': (.17, .16, .03)}
def lado(mat, col, pts, w, bisel=.0015, x=0, cortes=(), forma=None, cono=None, r=None, **k):
    zs, ys = [p[0] for p in pts], [p[1] for p in pts]; dz, dy = max(zs) - min(zs), max(ys) - min(ys)
    if T.LITE or not bisel or w < .0125 or min(dz, dy) < .017 or k.get('simple'):
        return _lado(mat, col, pts, w, bisel, x, cortes=cortes, **k)
    f, canto, panza = BLANDO.get(mat, BLANDO['metal'])
    if len(pts) > 40: panza = 0
    med = min(dz, dy); rr = r or max(bisel, min(f * w, med * .42)); pas, res = [], []
    for c in cortes or ():
        h = HUECO.get(c.name) if c is not None else None
        if h and h[1] <= x - w * .49 and h[2] >= x + w * .49: pas.append(h[0])
        elif c is not None: res.append(c)
    k.pop('angulo', 0); k.pop('desgaste', 0)
    return talla(mat, col, pts, w, rr, x, huecos=pas, paso=.0042 if max(dz, dy) < .12 else .0055, canto=canto, panza=panza, cono=cono if cono is not None else (.10 if mat == 'wood' and dz > .15 else 0), forma=forma, cortes=res, desgaste=mat in ('metal', 'steel'), **k)

def interp(z, tabla, c=1):
    """Valor suave entre puntos (z, ...), con pendiente continua."""
    if z <= tabla[0][0]: return tabla[0][c]
    for i, (A, B) in enumerate(zip(tabla, tabla[1:])):
        if z <= B[0]:
            a, u, b, v = A[0], A[c], B[0], B[c]; t = (z - a) / (b - a); p, q = tabla[max(0, i - 1)], tabla[min(len(tabla) - 1, i + 2)]
            m0 = (v - p[c]) / (b - p[0]) * (b - a); m1 = (q[c] - u) / (q[0] - a) * (b - a)
            return (2 * t ** 3 - 3 * t * t + 1) * u + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * v + (t ** 3 - t * t) * m1
    return tabla[-1][c]
def loft(mat, col, secc, desgaste=False, **k):
    bm = bmesh.new(); R = [[bm.verts.new(Vector(p)) for p in s] for s in secc]
    for A, B in zip(R, R[1:]):
        n = len(A)
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    bm.faces.new(R[0]); bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('l'); bm.to_mesh(me); bm.free()
    return cerrar(me, mat, col, simple=True, desgaste=desgaste, **k)
def pasos(a, b, d, r):
    """Cortes entre a y b: cada d en el medio y apretados en las dos puntas, donde redondea."""
    s = 1 if b > a else -1; L = abs(b - a); r = min(r, L * .45); q = [r * (1 - math.cos(t * math.pi / 10)) for t in range(6)]
    n = max(1, round((L - 2 * r) / d)); return [(a + s * v, v) for v in q] + [(a + s * (r + (L - 2 * r) * i / n), r) for i in range(1, n)] + [(b - s * v, v) for v in q[::-1]], r
def cuerpo(mat, col, tabla, r=.006, n=32, d=.008, punta=.8, x=0, **k):
    """Culata o guardamanos: tabla de (z, arriba, abajo, ancho, exponente, pera). Exponente 1 = óvalo, menos =
    más cuadrado. pera > 0 = más ancho abajo."""
    P, r = pasos(tabla[0][0], tabla[-1][0], d, r); S = []; orden = sorted(tabla)
    for z, u in P:
        t, b, w, e, g = (interp(z, orden, c) for c in range(1, 6)); q = punta + (1 - punta) * math.sqrt(max(0, 1 - (1 - u / r) ** 2)); m = r * (1 - q) * .9
        h = (t - b) / 2; f = lambda v: math.copysign(abs(v) ** e, v); fila = []
        for i in range(n):
            a = 2 * math.pi * i / n; v = f(math.sin(a)); fila.append((x + f(math.cos(a)) * (w / 2 - m) * (1 - g * v), (t + b) / 2 + v * (h - m), z))
        S.append(fila)
    return loft(mat, col, S, **k)
_frente = T.frente
def frente(mat, col, pts, z0, z1, bisel=.0015, **k):
    """Sección de frente con los hombros bien redondos, panza leve en madera y polímero, y puntas que caen."""
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    if T.LITE or not bisel or k.get('simple') or abs(z1 - z0) < .045 or max(xs) - min(xs) < .025: return _frente(mat, col, pts, z0, z1, bisel, **k)
    k.pop('vueltas', 0); k.pop('angulo', 0); cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    f = {'wood': (3.2, .055, .008), 'polymer': (2.6, .04, .007)}.get(mat, (2.1, 0, .0045))
    sec = [q for q in redondear([(p[0], p[1], (p[2] if len(p) > 2 else 0) * f[0]) for p in pts])]; sec = [q for q, o in zip(sec, sec[1:] + sec[:1]) if (Vector(q) - Vector(o)).length > 1e-5]
    fin = []
    for q, o in zip(sec, sec[1:] + sec[:1]):
        m = max(1, round((Vector(o) - Vector(q)).length / .009)); fin += [Vector(q).lerp(Vector(o), i / m) for i in range(m)]
    P, r = pasos(z0, z1, .012, f[2]); S = []
    for z, u in P:
        t = (z - z0) / (z1 - z0); m = r * .8 * (1 - math.sqrt(max(0, 1 - (1 - u / r) ** 2))); g = 1 - f[1] * (2 * t - 1) ** 2; fila = []
        for q in fin:
            x, y = q[0] - cx, q[1] - cy; fila.append((cx + math.copysign(max(0, abs(x) * g - m * min(1, abs(x) / .008)), x), cy + math.copysign(max(0, abs(y) * g - m * min(1, abs(y) / .008)), y), z))
        S.append(fila)
    return loft(mat, col, S, desgaste=False, **k)

# ---------- Piezas comunes ----------
def riel(z0, z1, y=.106, w=.0212, col=NEGRO):
    """Riel Picatinny con su perfil en T y las ranuras de verdad."""
    frente('metal', col, [(-.0125, y), (.0125, y), (.0125, y + .016), (-.0125, y + .016)], z1, z0, .0008)
    T_ = [(-.0125, y + .0155), (.0125, y + .0155), (.0175, y + .0205), (.0175, y + .0225), (.0132, y + .027), (-.0132, y + .027), (-.0175, y + .0225), (-.0175, y + .0205)]
    paso = .0225 if T.LITE else .01125
    n = int((z0 - z1) / paso)
    for i in range(n):
        z = z0 - .001 - i * paso
        frente('metal', col, T_, z - paso * .56, z, 0, simple=True)
def guardamonte(col, z0=.012, z1=-.072, y=.046, fondo=.013, mat='metal', w=.013, th=None):
    lado(mat, col, banda([(z0 + .004, y - .004), (z0 - .012, fondo + .003), (z0 - .03, fondo), (z1 + .022, fondo), (z1 + .004, fondo + .008), (z1, y)], th or (.0054 if mat == 'polymer' else .004)), w, .0014)
def cola(z=-.026, y=.052, col=0x858984):
    lado('steel', col, banda([(z - .004, y), (z + .0025, y - .012), (z + .001, y - .021), (z - .007, y - .029)], .006), .0075, .0012)
def empunadura(col, mat='polymer', w=.034, z=.0, largo=.108, panel=None):
    """Empuñadura anatómica: secciones ovaladas, dorso curvo que sigue la palma, valles para los dedos,
    vientre más ancho a media altura y picado en relieve alrededor."""
    F = .05 - largo
    if T.LITE:
        lado(mat, col, [(z - .021, .05), (z - .0165, .028, .01), (z - .002, -.014, .01), (z + .0095, F - .008, .004), (z + .052, F, .006), (z + .038, .004, .03), (z + .031, .028, .012), (z + .04, .05)], w, .0085)
        return
    # (alto, frente, dorso, ancho)
    G = [(F - .006, .0105, .0515, .93), (F + .006, .0085, .0535, .97), (-.036, .0062, .0505, 1), (-.02, .0008, .0455, 1.06), (-.004, -.0045, .0405, 1.08), (.01, -.0085, .0365, 1.02), (.024, -.014, .0315, .9), (.034, -.0175, .0325, .86), (.043, -.0205, .037, .9), (.0505, -.023, .0415, .96)]
    S = []; n = 34; N = 74
    for i in range(N + 1):
        y = F - .006 + (.0505 - F + .006) * i / N; a, b, q = interp(y, G, 1), interp(y, G, 2), interp(y, G, 3)
        en = max(0, min(1, (.016 - y) / .006)) * max(0, min(1, (y - F - .012) / .006))
        a -= .0013 * en * math.cos((y - .006) / .0195 * 2 * math.pi) if mat != 'wood' else 0
        rel = .0005 * en * (1 if i % 3 == 0 else -1 if i % 3 == 1 else 0) if mat != 'wood' else 0
        c = 0 if i > 2 else (.0042, .0014, .0003)[i]; fila = []
        for j in range(n):
            t = 2 * math.pi * j / n; co, se = math.cos(t), math.sin(t); f = lambda v: math.copysign(abs(v) ** .8, v)
            # El frente es más angosto que el dorso, como una mano cerrada.
            fila.append((f(co) * (w * q / 2 * (1 + .10 * se) - c + rel), y - (b - a) * .10 * se, z + (a + b) / 2 + f(se) * ((b - a) / 2 - c + rel)))
        S.append(fila)
    loft(mat, col, S)
    cuerpo_tapa = [[(x * 1.03, y - .0005 - h, zz) for x, y, zz in ((p[0] * e, p[1], z + .031 + (p[2] - z - .031) * e * 1.02) for p in S[3])] for h, e in ((0, .96), (.001, 1), (.0045, 1), (.0062, .95), (.0068, .86))]
    loft('rubber', panel or GOMA, cuerpo_tapa)
def culata(mat, col, tabla, cortes=()):
    if T.LITE: lado(mat, col, [(t[0], t[1]) for t in tabla[::3]] + [(t[0], t[2]) for t in tabla[::3][::-1]], tabla[3][3], .006)
    else: cuerpo(mat, col, tabla, r=.004, n=36, punta=.9, cortes=cortes)
def cargador(n, fila, w, ang, col, mat='metal', costillas=3, base=True, prof=.03, balas=True, tapa=None, extra=0):
    """Cargador que se curva: coordenadas relativas a la boca (0, 0.026, -0.1)."""
    pasos = n * fila; k = 5 if T.LITE else 12
    izq, der, cen = [], [], []
    p = Vector((0, .034)); a = 0
    for i in range(k + 1):
        d = Vector((-math.sin(a), -math.cos(a))); nrm = Vector((math.cos(a), -math.sin(a)))
        cen.append((p.copy(), nrm.copy(), d.copy())); izq.append(p - nrm * prof); der.append(p + nrm * prof)
        a += ang / k; p = p + d * (pasos + .008) / k
    lado(mat, col, [tuple(q) for q in izq + der[::-1]], w, .003)
    for j in range(costillas):
        u = (j + 1) / (costillas + 1) * 2 - 1
        pts = [c + nn * prof * u * .82 for c, nn, d in cen[2 if not T.LITE else 1:]]
        for s in (-1, 1): lado(mat, col, banda([tuple(q) for q in pts], .0055, 1), .003, .0011, x=s * w / 2)
    if base:
        c, nn, d = cen[-1]
        A, B = c - nn * (prof + .0035), c + nn * (prof + .0035)
        lado(mat, tapa or col, [(*(A - d * .003), .001), (*(B - d * .003), .001), (*(B + d * .0095), .003), (*(A + d * .0095), .003)], w + .006, .002)
    if balas and not T.LITE:
        for s, y in ((.0045, .036), (-.0045, .031)):
            torno('steel', LATON, [(prof * .75, .004), (prof * .72, .0052), (-prof * .3, .0052), (-prof * .42, .0036)], (s, y), 12)
            torno('steel', COBRE, [(-prof * .42, .0035), (-prof * .7, .0026), (-prof * .92, .0004)], (s, y), 12)
def bocacha(col, z=-.624, r=.0145, l=.05, n=4):
    """Apagallamas de jaula con ventanas."""
    cor = [c_cilindro('z', (0, .09), r * .62, z - .01, z + l * .7)]
    for i in range(n):
        a = math.pi * (i + .5) / n
        m = c_lado([(z + .006, .09 - .0028), (z + l * .62, .09 - .0028, .002), (z + l * .62, .09 + .0028, .002), (z + .006, .09 + .0028)], -.04, .04)
        m.transform(gira((0, .09, 0), rz=a)); cor.append(m)
    torno('metal', col, [(z, r * .9), (z + .002, r), (z + l * .72, r), (z + l * .76, r * .86), (z + l, r * .86)], cortes=() if T.LITE else cor)
    torno('metal', 0x050606, [(z + l * .6, r * .6), (z + l * .62, r * .6)], n=12)
def tornillo(col, x, y, z, r=.0035):
    s = 1 if x > 0 else -1
    torno('steel', col, sorted([(x, r), (x + s * .001, r), (x + s * .0016, r * .75)]), (y, z), 12, 'x')
def anilla(x, y, z, r=.009):
    cano('steel', FOSF, [(x, y + r * math.cos(t), z + r * math.sin(t)) for t in [i * math.pi / 4 for i in range(9)]], .0017, 6, 2)

def aro(mat, col, pts, c=(0, .09), n=36, forma=None):
    """Torno hueco: pts es un perfil cerrado (z, radio), con pared de afuera y de adentro."""
    n = max(10, int(n * .36)) if T.LITE else n; bm = bmesh.new(); R = []
    for z, r in pts: R.append([bm.verts.new((c[0] + (r if forma is None else forma(z, r, 2 * math.pi * i / n)) * math.cos(2 * math.pi * i / n), c[1] + (r if forma is None else forma(z, r, 2 * math.pi * i / n)) * math.sin(2 * math.pi * i / n), z)) for i in range(n)])
    for P, Q in zip(R, R[1:] + R[:1]):
        for i in range(n): bm.faces.new((P[i], P[(i + 1) % n], Q[(i + 1) % n], Q[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('a'); bm.to_mesh(me); bm.free()
    return cerrar(me, mat, col, simple=True, desgaste=False)
def riel_aparte(z0, z1):
    """Riel que el juego sólo muestra con una óptica puesta: el arma clásica se ve con su perfil propio."""
    nodo('riel'); riel(z0, z1); nodo('body')
def guion(z, y0, y, capucha=False):
    """Guion con su base, la aguja y las orejas (o la capucha) que la protegen."""
    lado('metal', NEGRO, [(z + .012, y0 - .004), (z + .0075, y0 + .008, .005), (z + .006, y - .012, .002), (z - .006, y - .012, .002), (z - .0075, y0 + .008, .005), (z - .012, y0 - .004)], .0128, .0022)
    torno('steel', NEGRO, [(y - .014, .0026), (y - .0095, .0022), (y - .009, .0013), (y, .0012)], (0, z), 12, 'y')
    if capucha: aro('metal', NEGRO, [(z + .0085, .0125), (z + .0075, .0134), (z - .0075, .0134), (z - .0085, .0125), (z - .0085, .0112), (z + .0085, .0112)], (0, y - .001), 36)
    else:
        for s in (-1, 1): cano('metal', NEGRO, [(s * .0045, y - .013, z), (s * .0088, y - .0085, z), (s * .0102, y - .001, z), (s * .0086, y + .0065, z)], .0021, 9, 5)
def alza_leva(y):
    """Alza tangencial: bloque sobre el cajón, hoja inclinada y muesca en U."""
    nodo('alza')
    lado('metal', FOSF, [(-.142, .104), (-.146, .117, .004), (-.196, .1215, .004), (-.206, .113, .006), (-.208, .104)], .0275, .003)
    lado('steel', NEGRO, [(-.144, .1255, .001), (-.144, .1295, .001), (-.202, .1235, .001), (-.202, .12, .001)], .0165, .0008)
    lado('steel', NEGRO, [(-.1445, .124), (-.1445, y + .0045, .001), (-.1495, y + .0045, .001), (-.1525, .124)], .0185, .0008, cortes=[c_frente([(-.0024, y - .0032, .002), (.0024, y - .0032, .002), (.0028, y + .02), (-.0028, y + .02)], -.17, -.13)])
    lado('steel', FOSF, [(-.166, .1185, .002), (-.166, .13, .002), (-.174, .13, .002), (-.174, .1185, .002)], .0215, .0012)
    nodo('body')
def alza_anillo(z, y0, y, r=.0076):
    """Alza de anillo de la época: base, orejas curvas y ojal."""
    nodo('alza')
    lado('metal', NEGRO, [(z + .015, y0 - .003), (z + .011, y0 + .007, .004), (z + .004, y - r - .002, .003), (z - .004, y - r - .002, .003), (z - .013, y0 + .006, .004), (z - .017, y0 - .003)], .0215, .0028)
    aro('steel', NEGRO, [(z + .0022, r + .0024), (z + .0012, r + .0033), (z - .0012, r + .0033), (z - .0022, r + .0024), (z - .0022, r + .0004), (z, r), (z + .0022, r + .0004)], (0, y), 40)
    for s in (-1, 1): cano('metal', NEGRO, [(s * .0085, y - r - .003, z - .001), (s * .0132, y - r * .5, z - .001), (s * .0138, y + r * .35, z - .001)], .0021, 9, 5); torno('metal', FOSF, sorted([(s * .0105, .0052), (s * .0148, .0052), (s * .0158, .004)]), (y0 + .0055, z - .001), 16, 'x')
    nodo('body')

# ---------- 10: KR-47 y 14: RP-60 (misma familia) ----------
def familia_kr(rp):
    madera, mad2 = (0x2a2d2a, 0x1f2220) if rp else (LADO, 0x4f3220)
    mm = 'polymer' if rp else 'wood'
    A = .019
    nodo('body')
    # Cajón estampado, con las hundiduras de guía del cargador y sus remaches.
    lado('metal', FOSF, [(.036, .05, .004), (.036, .092, .003), (-.206, .092), (-.206, .064, .004), (-.142, .05, .006)], A * 2, .0016,
         cortes=() if T.LITE else [ranura(-.066, -.13, .056, .066, A - .0008, .03), ranura(-.066, -.13, .056, .066, -.03, -A + .0008), c_lado([(-.052, .078), (-.052, .1), (-.138, .1), (-.138, .078, .003)], A - .006, .03)])
    lado('metal', 0x0c0e0d, [(-.054, .079), (-.054, .098), (-.136, .098), (-.136, .079)], .004, 0, x=A - .006)
    for z, y in ((-.15, .08), (-.166, .062), (-.19, .078), (-.03, .058), (.026, .078), (.026, .058)): pasador(ACERO, z, y, .0034, A * 2 + .002)
    pasador(ACERO, -.004, .066, .0045, A * 2 + .003)
    # Tapa del mecanismo: chapa curva con nervaduras.
    arco = [(-A * .98, .088), (A * .98, .088), (A * .98, .1, .007), (.011, .109, .006), (-.011, .109, .006), (-A * .98, .1, .007)]
    frente('metal', GRIS, arco, -.158, .034, .0012, cortes=() if T.LITE else [c_lado([(-.052, .07), (-.052, .0985, .002), (-.138, .0985, .002), (-.138, .07)], .006, .03)])
    for i in range(0 if T.LITE else 5):
        frente('metal', GRIS, [(p[0] * 1.045, .098 + (p[1] - .098) * 1.05, *p[2:]) for p in arco], -.012 - i * .009, -.0085 - i * .009, .0008)
    # Selector largo de chapa, a la derecha.
    lado('metal', NEGRO, [(.004, .074, .005), (-.012, .079, .004), (-.128, .0745, .003), (-.128, .0695, .003), (-.014, .066, .004), (.004, .062, .005)], .0022, .0007, x=A + .0014)
    lado('metal', NEGRO, [(-.072, .066), (-.092, .066), (-.092, .061, .003), (-.072, .061, .003)], .007, .001, x=A + .003)
    # Bloque delantero, tubo de gases y riel que corre sobre la tapa.
    lado('metal', FOSF, [(-.155, .052, .004), (-.155, .106), (-.208, .108), (-.208, .056, .004)], .0405, .002)
    riel_aparte(.045, -.405); alza_leva(.1395); guion(-.531, .1035, .1395)
    # Guardamanos de abajo con su panza y el de arriba sobre el tubo de gases.
    cor = [] if T.LITE else [ranura(-.262 - i * .034, -.285 - i * .034, .0855, .0935, -.05, .05) for i in range(4)]
    if rp:
        if T.LITE: lado(mm, madera, [(-.206, .052), (-.23, .047), (-.38, .048), (-.402, .056), (-.402, .088), (-.206, .088)], .056, .009)
        else:
            for k_ in range(1): cuerpo(mm, madera, [(z_, .0885, .0475 + .005 * (abs(z_ + .305) / .1) ** 4 + (.0016 if i_ % 2 else 0), .056 + (-.0032 if i_ % 2 else 0) - .005 * (abs(z_ + .305) / .1) ** 4, .6, .04) for i_, z_ in enumerate([-.206 - q_ * .0098 for q_ in range(21)])], d=.0025)
        pass
    else:
        if T.LITE: lado(mm, madera, [(-.206, .053), (-.3, .043), (-.402, .058), (-.402, .0845), (-.206, .0845)], .055, .0105)
        else: cuerpo(mm, madera, [(-.206, .0865, .053, .05, .6, .02), (-.225, .0865, .0495, .055, .64, .06), (-.27, .0865, .0455, .059, .68, .1), (-.32, .0865, .0435, .0595, .7, .12), (-.37, .0865, .0485, .055, .66, .08), (-.403, .0865, .056, .05, .6, .02)])
        pass
    frente(mm, madera, [(-.0235, .0855), (.0235, .0855), (.0235, .1, .01), (.012, .1085, .008), (-.012, .1085, .008), (-.0235, .1, .01)], -.398, -.21, .002, cortes=cor)
    frente('metal', FOSF, [(-.03, .052, .008), (.03, .052, .008), (.03, .092, .008), (.018, .111, .008), (-.018, .111, .008), (-.03, .092, .008)], -.41, -.399, .0012)
    # Cañón, bloque de gases, soporte y baqueta.
    r = .0118 if rp else .0092
    torno('steel', ACERO, [(-.2, r + .001), (-.45, r + .0005), (-.455, r - .0005), (-.6, r - .001)])
    lado('metal', FOSF, [(-.413, .078, .004), (-.413, .121, .004), (-.43, .121, .004), (-.456, .102, .003), (-.456, .078, .004)], .026, .0022)
    torno('metal', FOSF, [(-.408, .0085), (-.448, .0085), (-.4495, .007)], (0, .113), 18)
    lado('metal', FOSF, [(-.52, .074, .003), (-.516, .105, .004), (-.541, .105, .004), (-.545, .074, .003)], .0245, .002)
    if not rp:
        torno('steel', ACERO, [(-.4, .0026), (-.556, .0026), (-.558, .0038), (-.566, .0038), (-.5675, .002)], (0, .0725), 10)
        # Freno de boca en bisel, el corte inclinado clásico.
        corte = c_lado([(-.64, .06), (-.587, .06), (-.632, .13), (-.64, .13)], -.03, .03)
        torno('metal', NEGRO, [(-.569, .0118), (-.571, .0132), (-.632, .0132)], cortes=() if T.LITE else [corte, c_cilindro('z', (0, .09), .0085, -.64, -.59)])
    else:
        bocacha(NEGRO, l=.052)
        # Bípode propio, plegado hacia adelante bajo el cañón.
        lado('metal', FOSF, [(-.47, .068, .003), (-.47, .084), (-.5, .084), (-.5, .068, .003)], .034, .0018)
        for s in (-1, 1):
            cano('steel', FOSF, [(s * .013, .069, -.484), (s * .0165, .066, -.54), (s * .0185, .063, -.606)], .0048, 10, 2)
            lado('rubber', GOMA, [(-.6, .057, .003), (-.6, .069, .003), (-.622, .069, .004), (-.622, .053, .004)], .013, .002, x=s * .0187)
    empunadura(POLI if rp else madera, 'polymer' if rp else 'wood', .033, .0, panel=GOMA if rp else mad2)
    guardamonte(FOSF, .008, -.066, .052)
    lado('metal', FOSF, banda([(-.066, .05), (-.064, .036), (-.058, .024)], .0035), .012, .0008)
    cola(-.026, .054)
    # Culata.
    if rp:
        pan = [(.135, .064, .01), (.25, .062, .012), (.25, .008, .012), (.21, .02, .015)]
        culata('polymer', madera, [(.034, .095, .056, .038, .55, 0), (.06, .0945, .054, .037, .62, 0), (.11, .0925, .043, .037, .66, .04), (.17, .091, .018, .0395, .66, .08), (.225, .0895, -.013, .042, .66, .1), (.27, .087, -.029, .043, .62, .08), (.295, .083, -.03, .043, .6, .06)],
               () if T.LITE else [c_lado(pan, .0145, .05), c_lado(pan, -.05, -.0145)])
    else:
        culata('wood', madera, [(.034, .0945, .0565, .037, .62, 0), (.06, .0945, .055, .034, .72, .02), (.1, .0925, .0455, .0335, .78, .06), (.16, .0885, .026, .0365, .8, .1), (.225, .0845, .001, .0395, .78, .12), (.27, .0815, -.017, .0405, .74, .1), (.294, .0795, -.025, .0405, .7, .08)])
        tornillo(ACERO, .016, .076, .06)
    lado('rubber' if rp else 'metal', GOMA if rp else FOSF, [(.291, -.0265, .006), (.291, .083, .006), (.302, .081, .006), (.304, -.0235, .006)], .043, .003)
    lado('metal', FOSF, [(.03, .054), (.03, .096), (.046, .095, .003), (.046, .0545, .003)], .0415, .0015)
    anilla(-.0198 if not rp else -.0168, .04, .235); anilla(-.0122, .074, -.428, .007)
    # Portacerrojo con la manija curva a la derecha.
    nodo('action')
    lado('steel', PULIDO, [(-.056, .0815), (-.056, .0965), (-.134, .0965), (-.134, .0815)], .007, .001, x=.0135)
    cano('steel', ACERO, [(.015, .09, -.1285), (.026, .0905, -.1285), (.036, .093, -.1265), (.0445, .098, -.1245)], .0044, 12, 4, .0052)
    if rp:
        for nd in ('std', 'ext'):
            # Los cartuchos van acostados a lo largo del arma: el eje del tambor es paralelo al cañón,
            # la cara redonda mira al frente y atrás, y de costado se ve el canto.
            nodo('mag/' + nd); R = .055 if nd == 'std' else .063
            cy, w = -.012 - R, .034 if nd == 'std' else .036; c = (0, cy)
            torno('metal', FOSF, [(-w, R - .004), (-w + .003, R), (w - .003, R), (w, R - .004)], c, 44)
            for z in (() if T.LITE else (-w * .62, 0, w * .62)): torno('metal', GRIS, [(z - .0022, R), (z - .0012, R + .0013), (z + .0012, R + .0013), (z + .0022, R)], c, 44)
            for s in (-1, 1):
                torno('metal', GRIS, sorted([(s * w * .9, R * .82), (s * (w + .0022), R * .79), (s * (w + .0022), R * .46)]), c, 40)
                torno('steel', ACERO, sorted([(s * w, .0135), (s * (w + .005), .012), (s * (w + .0062), .009)]), c, 18)
                for i in range(0 if T.LITE else 8):
                    a = i * math.pi / 4 + math.pi / 8; me = malla(redondear([(R * .5, -.003), (R * .76, -.003, .002), (R * .76, .003, .002), (R * .5, .003)]), s * (w + .0022) - .0014, s * (w + .0022) + .0014, 'z')
                    me.transform(Matrix.Translation((0, cy, 0)) @ Matrix.Rotation(a, 4, 'Z')); cerrar(me, 'metal', FOSF, .0008)
            # Llave de cuerda en la cara de atrás y cierre de la tapa a un costado.
            lado('steel', ACERO, [(w + .004, cy - .017, .003), (w + .004, cy + .017, .003), (w + .0095, cy + .017, .003), (w + .0095, cy - .017, .003)], .006, .0012)
            lado('metal', NEGRO, [(-.013, cy - .007, .002), (-.013, cy + .007, .002), (.013, cy + .007, .002), (.013, cy - .007, .002)], .005, .001, x=-R - .001)
            # Cuello que entra en el cajón, con el labio de traba.
            lado('metal', FOSF, [(-.03, .034), (.03, .034), (.032, -.03), (-.032, -.03)], .029, .003)
            lado('metal', GRIS, [(.03, .02), (.04, .012, .004), (.036, -.018, .004), (.03, -.018)], .012, .002)
    else:
        nodo('mag/std'); cargador(30, .0051, .0268, .62, 0x3a3532, costillas=3, tapa=FOSF)
        nodo('mag/ext'); cargador(40, .0051, .0268, .84, 0x3a3532, costillas=3, tapa=FOSF)

# ---------- 11: SG-12, escopeta con cargador ----------
def sg12():
    nodo('body')
    # Cajón de aluminio en dos mitades con los hombros caídos.
    frente('metal', 0x3a3f3b, [(-.0235, .072), (.0235, .072), (.0235, .098, .006), (.0145, .1085, .004), (-.0145, .1085, .004), (-.0235, .098, .006)], -.222, .034, .0014,
           cortes=() if T.LITE else [c_lado([(-.046, .08, .004), (-.046, .1015, .004), (-.142, .1015, .004), (-.142, .08, .004)], .016, .04)])
    lado('metal', 0x090a0a, [(-.05, .082), (-.05, .1), (-.138, .1), (-.138, .082)], .004, 0, x=.0155)
    lado('metal', OLIVA, [(.036, .05, .008), (.036, .0745), (-.222, .0745), (-.222, .062, .005), (-.15, .058), (-.15, .034, .004), (-.054, .034, .004), (-.046, .05, .008)], .0455, .0025,
         cortes=() if T.LITE else [ranura(-.166, -.21, .0645, .0705, .021, .03), ranura(-.166, -.21, .0645, .0705, -.03, -.021)])
    lado('metal', OLIVA, [(-.05, .031, .003), (-.05, .044), (-.153, .044), (-.153, .031, .003)], .05, .0025)
    for z, y in ((.018, .066), (-.032, .062), (-.176, .066)): pasador(ACERO, z, y, .0042, .0475)
    for s in (-1, 1):
        lado('metal', NEGRO, [(-.004, .058, .004), (-.004, .066, .004), (-.03, .069, .003), (-.03, .064, .003)], .0035, .0009, x=s * .0245)
    lado('metal', NEGRO, [(-.05, .05, .003), (-.05, .062, .003), (-.064, .062, .003), (-.064, .05, .003)], .003, .0008, x=.0245)
    riel_aparte(.045, -.215); alza_anillo(.016, .1085, .138, .0084); guion(-.556, .107, .138)
    # Guardamanos de corredera: óvalo de polímero con canaletas alrededor, montado en el tubo de los cartuchos.
    torno('metal', FOSF, [(-.215, .0135), (-.462, .0135), (-.464, .0155), (-.478, .0155), (-.482, .0135), (-.483, .006)], (0, .0605), 30)
    moleteo = [(-.4655 - i * .0016) for i in range(7)]
    if T.LITE: lado('polymer', POLI, [(-.24, .04), (-.24, .084), (-.405, .084), (-.405, .04)], .05, .004)
    else:
        S = []; n = 40; N = 116
        for i in range(N + 1):
            z = -.236 - .176 * i / N; m = min(i, N - i); en = max(0, min(1, (-.262 - z) / .006)) * max(0, min(1, (z + .388) / .006)); r = 1 + .035 * math.cos((z + .324) / .088 * math.pi / 2) - (.055 * en * (.5 + .5 * math.cos((z + .324) / .0098 * 2 * math.pi))) - (0 if m > 5 else (.13, .07, .035, .016, .006, .002)[m])
            S.append([(.0268 * r * math.copysign(abs(math.cos(t)) ** .86, math.cos(t)), .0622 + (.0222 if math.sin(t) < 0 else .0205) * r * math.copysign(abs(math.sin(t)) ** .8, math.sin(t)), z) for t in [2 * math.pi * j / n for j in range(n)]])
        loft('polymer', POLI, S)
    torno('steel', ACERO, [(-.21, .0165), (-.226, .0165), (-.23, .0152)], n=30)
    # Cañón grueso con anillos, bloque de gases y boca ventilada.
    torno('steel', ACERO, [(-.22, .0152), (-.47, .015), (-.472, .0135), (-.6, .0135)])
    lado('metal', FOSF, [(-.41, .07, .006), (-.41, .108, .006), (-.445, .108, .008), (-.45, .07, .006)], .034, .003)
    torno('metal', NEGRO, [(-.45, .0165), (-.462, .0165)], n=24)
    cor = [c_cilindro('z', (0, .09), .0108, -.65, -.56)]
    for i in range(5): cor += [ranura(-.578 - i * .0085, -.5825 - i * .0085, .082, .098, -.05, .05)]
    torno('metal', NEGRO, [(-.566, .0162), (-.568, .0178), (-.618, .0178), (-.624, .0162)], cortes=() if T.LITE else cor)
    empunadura(POLI, w=.035)
    guardamonte(OLIVA, .01, -.054, .046, .01)
    cola(-.027, .052)
    # Culata de polímero con carrillera, cuello fino y cantonera ancha de goma.
    lado('metal', FOSF, [(.032, .052, .005), (.032, .103, .005), (.05, .1, .005), (.05, .053, .005)], .042, .003)
    culata('polymer', POLI, [(.046, .0995, .052, .0385, .56, 0), (.075, .0975, .05, .036, .64, 0), (.115, .0935, .0445, .0355, .7, .05), (.17, .091, .0245, .0385, .7, .08), (.225, .0885, -.004, .0415, .7, .1), (.265, .0865, -.0205, .0435, .64, .08), (.286, .0855, -.0235, .044, .6, .06)])
    if not T.LITE: cuerpo('polymer', 0x303437, [(.108, .0935, .08, .032, .7, 0), (.13, .098, .076, .039, .66, .1), (.2, .0985, .074, .0415, .66, .1), (.245, .0965, .074, .042, .66, .1), (.262, .091, .078, .038, .7, 0)], r=.004, n=36, punta=.9)
    for s in (-1, 1): tapon(ACERO, .15, .0845, .0042, s * .0205, .0018); tapon(ACERO, .225, .0845, .0042, s * .021, .0018)
    anilla(0, -.014, .245, .0085)
    lado('rubber', GOMA, [(.284, -.0245, .008), (.284, .087, .008), (.303, .083, .01), (.306, -.018, .01)], .0465, .005, vueltas=3)
    for i in range(0 if T.LITE else 6): lado('rubber', 0x141513, [(.3005, -.006 + i * .0135), (.3005, -.001 + i * .0135), (.3068 - i * .0004, -.001 + i * .0135), (.3068 - i * .0004, -.006 + i * .0135)], .032, .0008)
    nodo('action')
    lado('steel', PULIDO, [(-.052, .083), (-.052, .099), (-.137, .099), (-.137, .083)], .006, .001, x=.0185)
    cano('steel', FOSF, [(.0205, .091, -.13), (.036, .091, -.13), (.042, .0915, -.13)], .0052, 12, 3, .0062)
    torno('rubber', GOMA, [(.036, .0062), (.0375, .0082), (.049, .0082), (.0505, .006)], (.0915, -.13), 14, 'x')
    for nd, n in (('std', 5), ('ext', 8)):
        nodo('mag/' + nd); L = -.03 - n * .0155; z = .042
        lado('polymer', 0x232624, [(z, .034), (-z, .034), (-z - .001, L * .5), (-z - .006, L), (z - .006, L), (z - .001, L * .5)], .0315, .0045, vueltas=3)
        for i in range(0 if T.LITE else n + 1):
            y = -.018 - i * .0155
            for s in (-1, 1): lado('polymer', 0x2e322f, [(z - .012, y), (-z + .006, y - .002), (-z + .006, y + .0045), (z - .012, y + .0065)], .0025, .001, x=s * .0158)
        lado('polymer', NEGRO, [(z - .001, L + .003, .002), (-z - .009, L + .001, .002), (-z - .01, L - .011, .004), (z - .002, L - .009, .004)], .036, .0028)
        torno('steel', LATON, [(.034, .0098), (.032, .0112), (.029, .0101), (.018, .0101)], (0, .03), 18)
        torno('polymer', ROJO, [(.018, .0101), (-.028, .0101), (-.034, .0085)], (0, .03), 18)

# ---------- 12: SB-5, subfusil ----------
def sb5():
    nodo('body')
    # Cajón tubular estampado: tubo arriba, lomo abajo, con las acanaladuras de los costados.
    S = [(-.0165, .056, .003), (.0165, .056, .003), (.0165, .073, .004), (.0215, .08, .008), (.0215, .099, .009), (.012, .1085, .007), (-.012, .1085, .007), (-.0215, .099, .009), (-.0215, .08, .008), (-.0165, .073, .004)]
    cor = [] if T.LITE else [c_lado([(-.05, .0815, .004), (-.05, .1, .004), (-.118, .1, .004), (-.118, .0815, .004)], .0135, .03)] + [ranura(a, b, .087, .0925, x0, x1) for a, b in ((.024, -.03), (-.135, -.19)) for x0, x1 in ((.0205, .03), (-.03, -.0205))] + [ranura(-.05, -.12, .087, .0925, -.03, -.0205)]
    frente('metal', 0x2b2e2f, S, -.205, .036, .0012, cortes=cor)
    lado('metal', 0x090a0a, [(-.052, .083), (-.052, .099), (-.116, .099), (-.116, .083)], .004, 0, x=.0125)
    lado('metal', 0x2b2e2f, [(-.06, .03, .004), (-.06, .06), (-.142, .06), (-.142, .036, .004)], .0335, .0022)
    pasador(ACERO, -.052, .061, .0035, .0375); pasador(ACERO, .024, .064, .004, .0375)
    # Grupo de disparo de polímero: guardamonte y empuñadura en una sola pieza.
    lado('polymer', POLI, [(.035, .037, .01), (.035, .064), (-.058, .064), (-.058, .046, .005), (-.05, .04)], .039, .0045, vueltas=3)
    empunadura(POLI, w=.0355, z=-.001, largo=.105)
    guardamonte(POLI, .009, -.062, .046, .011, 'polymer', .0155)
    cola(-.027, .05)
    for s in (-1, 1):
        lado('polymer', 0x111312, [(.003, .052, .005), (.003, .06, .005), (-.022, .0635, .003), (-.022, .0585, .003)], .004, .001, x=s * .0208)
        for i, c in enumerate((0xd9d9cf, 0xb02a1e, 0xb02a1e)): pasador(c, -.026 - i * .0065, .0535 + i * .0018, .0014, .0004, s * .0189, 'polymer') if not T.LITE else None
    riel_aparte(.045, -.405); alza_anillo(.018, .1085, .1435, .007); guion(-.4, .1175, .1435, True)
    # Tubo de la palanca de carga, a la izquierda y arriba del cañón.
    torno('metal', 0x2b2e2f, [(-.19, .0112), (-.392, .0112), (-.396, .009)], (-.0145, .106), 18)
    # Guardamanos ancho «tropical», con panza y ranuras de ventilación.
    H = [(-.02, .046, .012), (.02, .046, .012), (.0315, .062, .012), (.0305, .092, .008), (.02, .102, .006), (-.02, .102, .006), (-.0305, .092, .008), (-.0315, .062, .012)]
    cor = [] if T.LITE else [ranura(-.235 - i * .03, -.2435 - i * .03, .0655, .089, -.05, .05) for i in range(5)]
    frente('polymer', POLI, H, -.386, -.2, .004, cortes=cor, vueltas=3)
    frente('polymer', 0x080908, [(-.022, .055), (.022, .055), (.022, .098), (-.022, .098)], -.38, -.203, 0)
    frente('polymer', POLI, [(-.023, .044, .01), (.023, .044, .01), (.0335, .061, .012), (.0325, .092, .008), (-.0325, .092, .008), (-.0335, .061, .012)], -.392, -.379, .003)
    # Boca con los tres tetones.
    lado('metal', FOSF, [(-.39, .076, .004), (-.39, .118, .004), (-.408, .118, .005), (-.412, .076, .004)], .03, .0025)
    torno('steel', ACERO, [(-.39, .0098), (-.56, .0098), (-.561, .0088), (-.6, .0088)])
    torno('metal', NEGRO, [(-.572, .0102), (-.574, .0122), (-.617, .0122), (-.6235, .0102)])
    for i in range(3):
        a = i * 2 * math.pi / 3 + math.pi / 2; m = malla(redondear([(-.0035, .0985), (.0035, .0985), (.0035, .106, .001), (-.0035, .106, .001)]), -.566, -.556, 'z')
        m.transform(gira((0, .09, 0), rz=a)); cerrar(m, 'metal', NEGRO, .0008)
    # Culata fija: puente superior, calado y cantonera de goma.
    pan = [(.12, .072, .007), (.25, .069, .008), (.25, .014, .012), (.225, .022, .012)]
    culata('polymer', POLI, [(.034, .1, .054, .0385, .55, 0), (.07, .0995, .053, .037, .62, 0), (.12, .097, .0475, .037, .66, .05), (.18, .0945, .025, .039, .68, .08), (.235, .0925, -.006, .041, .68, .1), (.27, .09, -.0195, .042, .64, .08), (.287, .0865, -.0215, .042, .6, .06)],
           () if T.LITE else [c_lado(pan, .0145, .05), c_lado(pan, -.05, -.0145)])
    lado('rubber', GOMA, [(.284, -.02, .008), (.284, .089, .008), (.298, .085, .008), (.301, -.014, .01)], .043, .004, vueltas=3)
    anilla(-.021, .075, .05, .008)
    nodo('action')
    lado('steel', PULIDO, [(-.056, .085), (-.056, .0975), (-.116, .0975), (-.116, .085)], .005, .0008, x=.0165)
    # Manija de carga, plegada a la izquierda: es la que baja de un manotazo.
    cano('metal', NEGRO, [(-.02, .106, -.305), (-.034, .1075, -.305), (-.05, .109, -.306)], .0052, 12, 3, .0066)
    for nd, n in (('std', 30), ('ext', 40)):
        nodo('mag/' + nd); cargador(n, .0043, .0232, .42 * n / 30, 0x2f3233, costillas=2, prof=.0205, tapa=NEGRO)

# ---------- 13: RS-14, precisión semiautomático ----------
def rs14():
    nodo('body')
    # Cajón monolítico de aluminio y chasis arena.
    frente('metal', ARENA, [(-.0225, .07), (.0225, .07), (.0225, .097, .005), (.0145, .1085, .003), (-.0145, .1085, .003), (-.0225, .097, .005)], -.225, .04, .0014,
           cortes=() if T.LITE else [c_lado([(-.044, .0805, .004), (-.044, .1, .004), (-.132, .1, .004), (-.132, .0805, .004)], .0155, .04), c_lado([(-.09, .087), (-.09, .0935, .002), (-.232, .0935, .002), (-.232, .087)], -.04, -.0205)])
    lado('metal', 0x0b0c0b, [(-.046, .082), (-.046, .099), (-.13, .099), (-.13, .082)], .004, 0, x=.0145)
    lado('metal', ARENA2, [(.04, .05, .01), (.04, .072), (-.225, .072), (-.225, .062, .006), (-.146, .056, .004), (-.146, .032, .004), (-.058, .032, .004), (-.05, .05, .006)], .0445, .0025)
    lado('metal', ARENA2, [(-.055, .029, .003), (-.055, .042), (-.149, .042), (-.149, .029, .003)], .049, .0025)
    for z, y in ((.022, .063), (-.03, .061), (-.165, .065)): pasador(NEGRO, z, y, .0042, .0465)
    for s in (-1, 1):
        lado('metal', NEGRO, [(.002, .056, .004), (.002, .065, .004), (-.024, .068, .003), (-.024, .062, .003)], .004, .001, x=s * .024)
        lado('metal', ARENA2, [(-.155, .075), (-.155, .083, .003), (-.215, .083, .003), (-.215, .075)], .002, .0008, x=s * .0228)
    lado('metal', NEGRO, [(-.064, .046, .003), (-.064, .06, .003), (-.074, .06, .003), (-.074, .046, .003)], .003, .0008, x=-.0235)
    riel(.045, -.405)
    # Guardamanos largo de sección octogonal con calados.
    H = [(-.0195, .053, .005), (.0195, .053, .005), (.0295, .068, .006), (.0295, .093, .006), (.0175, .1075, .005), (-.0175, .1075, .005), (-.0295, .093, .006), (-.0295, .068, .006)]
    cor = []
    if not T.LITE:
        for i in range(5):
            z = -.24 - i * .046
            cor += [ranura(z, z - .034, .0775, .085, -.05, .05), c_frente([(-.0055, .04), (.0055, .04), (.0055, .06), (-.0055, .06)], z - .032, z - .002)]
            d = c_frente([(-.0035, .02), (.0035, .02), (.0035, .16), (-.0035, .16)], z - .032, z - .002)
    frente('metal', ARENA, H, -.482, -.225, .0014, cortes=cor)
    frente('metal', 0x080908, [(-.0225, .058), (.0225, .058), (.0225, .101), (-.0225, .101)], -.476, -.226, 0)
    riel(-.43, -.478)
    frente('metal', NEGRO, [(-.0095, .046, .001), (.0095, .046, .001), (.0095, .054), (-.0095, .054)], -.47, -.34, .001)
    # Cañón pesado acanalado y freno de tres cámaras.
    cor = [] if T.LITE else [torno_malla([(-.49, .0035), (-.558, .0035)], (.0135 * math.cos(i * math.pi / 3), .09 + .0135 * math.sin(i * math.pi / 3)), 10) for i in range(6)]
    torno('steel', 0x3d4240, [(-.47, .0128), (-.565, .0122), (-.566, .0105), (-.6, .0105)], cortes=cor)
    cor = [] if T.LITE else [c_cilindro('z', (0, .09), .0062, -.65, -.56)] + [c_lado([(-.584 - i * .0125, .081, .002), (-.587 - i * .0125, .099, .002), (-.594 - i * .0125, .099, .002), (-.591 - i * .0125, .081, .002)], -.05, .05) for i in range(3)]
    frente('metal', NEGRO, [(-.0165, .077, .005), (.0165, .077, .005), (.0165, .103, .005), (-.0165, .103, .005)], -.624, -.576, .0015, cortes=cor)
    torno('metal', NEGRO, [(-.564, .0125), (-.566, .014), (-.578, .014)])
    empunadura(0x2c2b26, w=.036)
    guardamonte(ARENA2, .012, -.056, .048, .009)
    cola(-.027, .052)
    # Culata de precisión: carrillera y cantonera regulables sobre barras.
    lado('metal', ARENA, [(.038, .058, .005), (.038, .1, .005), (.09, .099, .01), (.262, .092, .006), (.262, .064, .008), (.12, .06, .02)], .036, .004)
    lado('polymer', 0x2b2a25, [(.1, .1, .006), (.106, .1155, .008), (.232, .1125, .008), (.236, .096, .006)], .042, .0065, vueltas=3)
    for z in (.135, .205): torno('steel', PULIDO, [(.085, .0038), (.108, .0038)], (0, z), 12, 'y')
    lado('metal', ARENA2, [(.12, .067), (.262, .069), (.262, -.02, .006), (.236, -.016, .008), (.214, .016, .02), (.16, .05, .02)], .03, .004, cortes=() if T.LITE else [c_lado([(.19, .055, .004), (.248, .052, .005), (.248, .016, .006), (.23, .02, .008)], -.05, .05)])
    for y in (.0, .072): torno('steel', PULIDO, [(.258, .004), (.284, .004)], (0, y), 12)
    lado('metal', ARENA, [(.277, -.026, .004), (.277, .092, .004), (.287, .092, .004), (.287, -.026, .004)], .036, .002)
    lado('rubber', GOMA, [(.286, -.03, .008), (.286, .096, .008), (.303, .09, .01), (.306, -.022, .012)], .042, .005, vueltas=3)
    torno('metal', NEGRO, [(.018, .006), (.0195, .0095), (.0255, .0095), (.0265, .008)], (.081, .245), 16, 'x')
    nodo('action')
    lado('steel', PULIDO, [(-.05, .084), (-.05, .0975), (-.13, .0975), (-.13, .084)], .005, .0008, x=.018)
    cano('metal', NEGRO, [(-.02, .09, -.215), (-.036, .09, -.215), (-.046, .0905, -.214)], .0056, 12, 3, .007)
    lado('metal', NEGRO, [(-.2, .0875), (-.2, .093), (-.224, .093), (-.224, .0875)], .004, .0008, x=-.0215)
    for nd, n in (('std', 20), ('ext', 27)):
        nodo('mag/' + nd); cargador(n, .0056, .0285, .1 * n / 20, 0x33342f, costillas=3, prof=.034, tapa=NEGRO)

# ---------- Pistolas ----------
def puno(mat, col, w, F, frente_=0, dedos=True, rayas=True, hondo=1, ancho=None, alto=None, n=34):
    """Puño de pistola: óvalo que sigue la mano, con vientre, valles para los dedos y picado. hondo < 1 deja
    sólo el medio: así se hacen las cachas, que asoman a los dos lados con su propia curva."""
    G = [(F - .003, .0095, .0565, .97), (F + .01, .0085, .0555, 1), (-.036, .0025, .0535, 1.0), (-.018, -.004, .0495, 1.04), (.0, -.0092, .0452, 1.06), (.014, -.013, .0405, 1.02), (.026, -.0165, .0345, .95), (.036, -.0185, .034, .92), (.047, -.02, .0385, .93)]
    y0, y1 = alto or (F - .003, .047); N = 70; S = []
    for i in range(N + 1):
        y = y0 + (y1 - y0) * i / N; a, b, q = (interp(y, G, c) for c in (1, 2, 3)); a += frente_
        en = max(0, min(1, (.018 - y) / .006)) * max(0, min(1, (y - F - .01) / .006))
        if dedos: a -= .0014 * en * math.cos((y - .004) / .02 * 2 * math.pi)
        rel = .0005 * en * (1 if i % 3 == 0 else -1 if i % 3 == 1 else 0) if rayas else 0
        m = min(i, N - i); c = 0 if m > 3 else (.0036, .0017, .0007, .0002)[m]
        if hondo < 1: k = (b - a) * (1 - hondo) / 2; a += k; b -= k; k = max(0, 1 - m / 9); a += (b - a) * .16 * k * k; b -= (b - a) * .16 * k * k
        fila = []
        for l in range(n):
            t = 2 * math.pi * l / n; co, se = math.cos(t), math.sin(t); f = lambda v: math.copysign(abs(v) ** .74, v)
            fila.append((f(co) * ((ancho or w) * q / 2 * (1 + .07 * se) - c + rel), y, (a + b) / 2 + f(se) * ((b - a) / 2 - c + (rel if hondo == 1 else 0))))
        S.append(fila)
    loft(mat, col, S)
def armazon(col, z1, w=.032, largo=.118, mat='polymer', dedos=True, techo=.074):
    """Armazón: caja angosta de abajo del cañón, cola de castor y puño ovalado."""
    F = -.058 - (largo - .118)
    if T.LITE:
        lado(mat, col, [(.05, techo), (.05, .058), (.034, .046), (.034, .03), (.05, -.02), (.056, F), (.0085, F - .004), (-.012, -.002), (-.02, .046), (z1, .05), (z1, techo)], w, .0055); return
    lado(mat, col, [(.056, techo - .0055, .002), (.0535, .059, .005), (.036, .045, .012), (.012, .036, .02), (-.017, .036, .01), (-.0225, .046, .012), (-.09, .0475, .03), (z1 + .006, .0525, .006), (z1, .0565, .004), (z1, techo, .002)], w * .93, .006, r=.0075)
    puno(mat, col, w, F, dedos=dedos)
def corredera(col, z0, z1, w=.0265, mat='steel', extra=(), y0=.0705, y1=.112):
    """Corredera forjada: hombros redondos, lomo angosto y trompa que baja."""
    if T.LITE: lado(mat, col, [(z0, y0), (z0, y1), (z1 + .012, y1), (z1, y1 - .012), (z1, y0)], w, .0035); return
    h = w / 2; e = [c for c in extra if c is not None]
    for s in (-1, 1):
        m = _c_lado([(z1 - .01, y0 - .01), (z1 + .03, y0 - .01), (z1 + .03, y1 + .01), (z1 - .01, y1 + .01)], 0, .02); m.transform(gira((0, 0, z1 + .028), ry=-.13)); m.transform(Matrix.Translation((h, 0, 0)))
        if s < 0: m.transform(Matrix.Scale(-1, 4, (1, 0, 0))); m.flip_normals()
        e.append(m)
    e.append(c_frente([(-.03, y1 - .0015), (.03, y1 - .0015), (.03, y1 + .02), (-.03, y1 + .02)], z1 - .01, z1 + .004))
    frente(mat, col, [(-h, y0, .0008), (h, y0, .0008), (h, y1 - .0125, .004), (.0062, y1, .0035), (-.0062, y1, .0035), (-h, y1 - .0125, .004)], z1, z0, .0018,
           cortes=[c_lado([(-.024, .092, .002), (-.024, .13), (-.068, .13), (-.068, .092, .002)], .002, .04)] + e)
def estrias(z0, n, w, paso=-.0052, y0=.074, y1=.1035, incl=.004):
    out = []
    for i in range(n):
        z = z0 + i * paso
        for s in (-1, 1): out.append(c_lado([(z, y0), (z + incl, y1), (z + incl - .0024, y1), (z - .0024, y0)], *sorted((s * (w / 2 - .001), s * .05))))
    return out
def miras(z0, z1, y=.112):
    lado('steel', NEGRO, [(z0 - .001, y - .001), (z0 - .001, y + .0115, .001), (z0 - .011, y + .0115, .001), (z0 - .017, y - .001)], .023, .0008, cortes=[c_lado([(z0 + .01, y + .0055), (z0 + .01, y + .03), (z0 - .03, y + .03), (z0 - .03, y + .0055)], -.0035, .0035)])
    lado('steel', NEGRO, [(z1 + .012, y - .002), (z1 + .009, y + .0105, .001), (z1 + .004, y + .0105, .001), (z1, y - .002)], .0042, .0006)
    for s in (-1, 1): torno('polymer', 0xe9e8d2, [(z0 - .0009, .0014), (z0 - .0002, .0014)], (s * .0072, y + .0085), 10)
    torno('polymer', 0xb7ff72, [(z1 + .0092, .0014), (z1 + .0101, .0014)], (0, y + .0078), 10)
def canon_corto(z1, col=ACERO, r=.0078):
    torno('steel', col, [(.0, r), (z1 + .012, r)], n=24)
    torno('steel', NEGRO, [(z1 + .0125, r + .0005), (z1 + .011, r + .0022), (z1 + .0015, r + .0022), (z1, r + .0008)], n=24)
    lado('steel', PULIDO, [(-.026, .092), (-.026, .1105, .002), (-.066, .1105, .002), (-.066, .092)], .016, .001, x=.0045)
def cargador_corto(n, col, w=.0225, base=.032, tapa=NEGRO, extra=0):
    """Cargador de pistola: va por dentro de la empuñadura, inclinado como ella."""
    L = -.0605 - extra
    dz = lambda y: .0215 - y * .27
    lado('metal', col, [(dz(.05) - .018, .05), (dz(L) - .017, L), (dz(L) + .015, L), (dz(.05) + .012, .05)], w, .002)
    lado('polymer', tapa, [(dz(L) - .0235, L + .001, .002), (dz(L) - .0225, L - .0065, .004), (dz(L) + .016, L - .0055, .004), (dz(L) + .0185, L + .003, .002)], base, .0032, vueltas=3)
    if not T.LITE:
        for i in range(5): pasador(LATON, dz(.03 - i * .016) + .006, .03 - i * .016, .0022, w + .0006)
        for s, y in ((.0035, .053), ): torno('steel', LATON, [(.02, .0044), (.018, .0049), (.001, .0049), (-.003, .0045), (-.009, .0015)], (s, y), 12)

def p17():
    nodo('body')
    armazon(0x2a2c2d, -.172, .031)
    for i in range(0 if T.LITE else 3): lado('polymer', 0x1d1f20, [(-.126 - i * .012, .0465), (-.126 - i * .012, .058), (-.131 - i * .012, .058), (-.131 - i * .012, .0465)], .0268, .0008)
    guardamonte(0x2a2c2d, -.02, -.094, .048, .017, 'polymer', .0125)
    cola(-.044, .05, 0x1c1e1e)
    lado('steel', FOSF, [(-.006, .0555, .002), (-.006, .061, .002), (-.03, .0605, .002), (-.03, .057, .002)], .003, .0008, x=-.0162)
    for z, y in ((-.052, .055), (.012, .054)): pasador(FOSF, z, y, .0022, .0318)
    canon_corto(-.211)
    nodo('action')
    corredera(0x2f3334, .05, -.186, extra=estrias(.041, 7, .0265) + estrias(-.13, 5, .0265))
    miras(.05, -.18)
    lado('steel', FOSF, [(-.02, .096), (-.02, .1, .001), (-.05, .1, .001), (-.05, .096)], .0012, .0003, x=.0134)
    nodo('mag/std'); cargador_corto(17, 0x3a3e3d)
    nodo('mag/ext'); cargador_corto(23, 0x3a3e3d, extra=.03)

def r357():
    nodo('body')
    ac, osc = 0x74797a, 0x4a4f50
    # Armazón abierto, con la ventana del tambor, y cañón con costilla ventilada.
    lado('steel', ac, [(.03, .054, .008), (.036, .078, .006), (.03, .107, .008), (.012, .1125, .004), (-.094, .1125, .004), (-.094, .056, .006), (-.084, .049, .006), (-.012, .045, .01), (.0, .03, .01), (.026, .03, .01)], .0235, .0028,
         cortes=[c_lado([(-.0265, .0545, .003), (-.0265, .1035, .003), (-.0775, .1035, .003), (-.0775, .0545, .003)], -.05, .05)])
    torno('steel', ac, [(-.088, .0128), (-.1, .0128), (-.104, .0112), (-.2, .0108), (-.204, .0102), (-.2055, .009)], n=32)
    torno('steel', ac, [(-.09, .0088), (-.176, .0084), (-.184, .0072), (-.188, .005), (-.1895, .001)], (0, .0735), 26)
    lado('steel', ac, [(-.09, .072), (-.09, .088), (-.186, .088), (-.18, .074, .004)], .0105, .002)
    _lado('steel', ac, [(-.09, .0985), (-.09, .1125, .001), (-.196, .1125, .002), (-.2, .099)], .0082, .0012, cortes=() if T.LITE else [_c_lado([(-.108 - i * .021, .1035, .0015), (-.124 - i * .021, .1035, .0015), (-.124 - i * .021, .1078, .0015), (-.108 - i * .021, .1078, .0015)], -.05, .05) for i in range(4)])
    torno('steel', osc, [(-.2, .0066), (-.2085, .0066), (-.2105, .006)], n=24)
    # Miras: guion en rampa con inserto y alza regulable.
    lado('steel', osc, [(-.158, .1115), (-.1665, .1225, .001), (-.172, .1225, .001), (-.192, .1115)], .0042, .0006)
    torno('polymer', 0xff7a30, [(-.1658, .0013), (-.1651, .0013)], (0, .1202), 10)
    lado('steel', NEGRO, [(.028, .1105), (.028, .1235, .001), (.018, .1235, .001), (-.004, .1165, .002), (-.012, .1115)], .0205, .0008, cortes=[c_lado([(.05, .1175), (.05, .14), (-.03, .14), (-.03, .1175)], -.0034, .0034)])
    # Cachas de nogal con la curva clásica, medallón y tornillo.
    if T.LITE: lado('wood', NOGAL, [(.026, .056), (.05, -.012), (.057, -.054), (.016, -.057), (-.006, .018), (-.002, .04)], .034, .0075)
    else:
        # Cacha entera de nogal, tallada: cuello angosto, vientre para la palma y talón acampanado.
        R = [(-.061, .013, .06, 1.02), (-.05, .0115, .0605, 1.04), (-.034, .0065, .056, .96), (-.016, .001, .051, .98), (.002, -.0045, .046, 1.04), (.018, -.0075, .0405, 1), (.032, -.0065, .037, .86), (.044, -.002, .036, .7), (.054, .006, .034, .52)]
        S = []; N = 46
        for i in range(N + 1):
            y = -.061 + .115 * i / N; a, b, q = (interp(y, R, c) for c in (1, 2, 3)); m = min(i, N - i); c = 0 if m > 3 else (.0052, .0026, .0011, .0003)[m]
            S.append([(math.copysign(abs(math.cos(t)) ** .84, math.cos(t)) * (.0172 * q * (1 + .08 * math.sin(t)) - c), y - .0016 * (1 - math.sin(t)) * (i < 4), (a + b) / 2 + math.copysign(abs(math.sin(t)) ** .84, math.sin(t)) * ((b - a) / 2 - c)) for t in [2 * math.pi * l / 34 for l in range(34)]])
        loft('wood', NOGAL, S)
    for s in (-1, 1): torno('steel', LATON, sorted([(s * .0155, .0055), (s * .0181, .0052), (s * .0184, .004)]), (.022, .018), 16, 'x')
    tornillo(PULIDO, .0166, -.02, .03, .0032)
    guardamonte(ac, -.004, -.082, .05, .014, 'steel', .011)
    cola(-.036, .053, 0x8b8f8d)
    lado('steel', osc, [(-.0, .066, .003), (-.0, .076, .003), (-.018, .0745, .003), (-.018, .068, .003)], .004, .001, x=-.0135)
    # Tambor: sale hacia la izquierda sobre su brazo, con las recámaras y las vainas a la vista.
    nodo('cylinder')
    Y = .0775; cor = []
    if not T.LITE:
        for i in range(6):
            a = math.pi / 2 + i * math.pi / 3; b = a + math.pi / 6
            cor.append(torno_malla([(-.0385, .0001), (-.042, .0058), (-.08, .0062)], (.0245 * math.cos(b), Y + .0245 * math.sin(b)), 14))
            cor.append(c_cilindro('z', (.0125 * math.cos(a), Y + .0125 * math.sin(a)), .0047, -.08, -.066, 14))
    torno('steel', ac, [(-.0285, .0195), (-.03, .0212), (-.0745, .0212), (-.076, .0202)], (0, Y), 48, cortes=cor)
    torno('steel', osc, [(-.0262, .004), (-.0285, .009), (-.029, .009)], (0, Y), 16)
    torno('steel', PULIDO, [(-.076, .0036), (-.092, .0036)], (0, Y), 14)
    nodo('rounds')
    for i in range(6):
        a = math.pi / 2 + i * math.pi / 3; c = (.0125 * math.cos(a), Y + .0125 * math.sin(a))
        torno('steel', LATON, [(-.0272, .0052), (-.0285, .0056), (-.0292, .0048)], c, 14)
        torno('steel', COBRE, [(-.0268, .0018), (-.0273, .002)], c, 8)
    nodo('action')
    lado('steel', osc, [(.022, .07, .003), (.026, .1, .004), (.044, .1125, .003), (.049, .108, .002), (.041, .096, .006), (.037, .07, .003)], .0085, .0015)
    # Cargador rápido con seis cartuchos (el origen es la cara trasera del tambor).
    nodo('mag/std')
    torno('polymer', NEGRO, [(.0, .017), (.002, .0185), (.012, .0185), (.014, .016), (.014, .0075), (.03, .0085), (.032, .007)], (0, 0), 24)
    for i in range(6):
        a = math.pi / 2 + i * math.pi / 3; c = (.0125 * math.cos(a), .0125 * math.sin(a))
        torno('steel', LATON, [(.0015, .0054), (.0, .0054), (-.0005, .0046), (-.029, .0046)], c, 12)
        torno('steel', COBRE, [(-.029, .0045), (-.036, .0038), (-.0395, .0018)], c, 12)

def pm9():
    nodo('body')
    armazon(0x33373a, -.148, .0325, .122, dedos=False)
    guardamonte(0x33373a, -.02, -.096, .048, .013, 'polymer', .0135)
    cola(-.044, .05, 0x9a9e99)
    # Empuñadura delantera abatible y caño con ranuras de compensación.
    lado('polymer', 0x23272a, [(-.1, .062, .003), (-.132, .062, .003), (-.128, .04, .008), (-.119, .004, .006), (-.107, .004, .006), (-.103, .036, .006)], .0195, .0035, vueltas=3)
    lado('metal', FOSF, [(.018, .0585, .003), (.018, .066, .003), (-.008, .068, .002), (-.008, .062, .002)], .004, .001, x=-.0168)
    torno('steel', ACERO, [(.0, .0088), (-.16, .0088)])
    cor = [] if T.LITE else [c_cilindro('z', (0, .09), .0058, -.24, -.16)] + [c_frente([(-.004, .09), (.004, .09), (.004, .12), (-.004, .12)], -.192 - i * .0085, -.1875 - i * .0085) for i in range(3)]
    torno('steel', NEGRO, [(-.158, .0102), (-.16, .0122), (-.209, .0122), (-.211, .0105)], cortes=cor)
    lado('steel', PULIDO, [(-.026, .092), (-.026, .1105, .002), (-.066, .1105, .002), (-.066, .092)], .016, .001, x=.0045)
    nodo('action')
    corredera(0x3d4245, .052, -.156, .028, extra=estrias(.044, 9, .028, -.0044) + [c_lado([(-.082, .1, .003), (-.082, .13), (-.14, .13), (-.14, .1, .003)], -.05, .05)])
    miras(.052, -.154)
    lado('steel', 0x25282a, [(.045, .066), (.049, .094, .003), (.058, .102, .003), (.061, .097, .002), (.054, .084, .004), (.053, .066)], .0085, .0015)
    nodo('mag/std'); cargador_corto(20, 0x3a3e3d, extra=.024)
    nodo('mag/ext'); cargador_corto(27, 0x3a3e3d, extra=.058)

# ---------- Accesorios ----------
def compensador():
    nodo('body')
    cor = [] if T.LITE else [c_cilindro('z', (0, .09), .0078, -.7, -.63)] + [c_lado([(-.612 - i * .0145, .076, .002), (-.6155 - i * .0145, .104, .002), (-.6225 - i * .0145, .104, .002), (-.619 - i * .0145, .076, .002)], a, b) for i in range(3) for a, b in ((.009, .05), (-.05, -.009))] + [c_frente([(-.0028, .09), (.0028, .09), (.0028, .13), (-.0028, .13)], -.623 - i * .0145, -.615 - i * .0145) for i in range(3)]
    frente('metal', 0x2b2e2c, [(-.0145, .0715, .006), (.0145, .0715, .006), (.0195, .0785, .005), (.0195, .1015, .005), (.0145, .1085, .006), (-.0145, .1085, .006), (-.0195, .1015, .005), (-.0195, .0785, .005)], -.664, -.603, .0014, cortes=cor)
    torno('metal', 0x090a0a, [(-.6, .0125), (-.655, .0125)], n=16) if T.LITE else torno('metal', 0x060707, [(-.6, .0074), (-.63, .0074)], n=16)
    torno('metal', GRIS, [(-.568, .0168), (-.57, .0186), (-.588, .0186), (-.59, .0175), (-.604, .0175)])
    for i in range(0 if T.LITE else 6):
        a = i * math.pi / 3; m = malla(redondear([(-.0045, .1075), (.0045, .1075), (.0045, .1095, .001), (-.0045, .1095, .001)]), -.587, -.571, 'z'); m.transform(gira((0, .09, 0), rz=a)); cerrar(m, 'metal', NEGRO, .0006)
def bipode():
    nodo('body')
    frente('metal', NEGRO, [(-.0145, .044, .003), (.0145, .044, .003), (.017, .052, .002), (.017, .06, .002), (-.017, .06, .002), (-.017, .052, .002)], -.402, -.36, .0012)
    lado('metal', FOSF, [(-.366, .03, .006), (-.366, .046), (-.402, .046), (-.402, .03, .006)], .024, .0025)
    torno('steel', ACERO, [(-.0235, .006), (-.0225, .0072), (.0225, .0072), (.0235, .006)], (.034, -.392), 18, 'x')
    # Patas en su posición plegada, hacia adelante; el juego las gira en (0, .034, -.392).
    nodo('legs')
    for s in (-1, 1):
        lado('metal', GRIS, [(-.386, .027, .006), (-.386, .041, .006), (-.428, .0405, .004), (-.428, .0275, .004)], .0095, .0018, x=s * .0175)
        torno('metal', FOSF, [(-.42, .0062), (-.505, .0062), (-.507, .0052)], (s * .0175, .034), 14)
        torno('metal', NEGRO, [(-.498, .0072), (-.5, .0082), (-.512, .0082), (-.514, .0072)], (s * .0175, .034), 14)
        torno('steel', PULIDO, [(-.506, .0043), (-.575, .0043)], (s * .0175, .034), 12)
        for i in range(0 if T.LITE else 5): torno('steel', NEGRO, [(-.522 - i * .0105, .0045), (-.5235 - i * .0105, .0045)], (s * .0175, .034), 12)
        lado('rubber', GOMA, [(-.572, .0275, .003), (-.572, .0405, .003), (-.594, .043, .006), (-.596, .026, .006)], .0155, .003, x=s * .0175, vueltas=3)
# ---------- Piezas de las armas clásicas ----------
def tapon(col, z, y, r, x, l=.004, mat='steel', n=14):
    """Botón o perno redondo que asoma hacia un lado (x con signo)."""
    s = 1 if x > 0 else -1
    torno(mat, col, sorted([(x, r), (x + s * l * .75, r), (x + s * l, r * .72)]), (y, z), n, 'x')
def letras(col, z0, y0, n, x, alto=.0032, paso=.0036):
    """Renglón de marcas grabadas: trazos finos, se leen como texto a la distancia de la mano."""
    if T.LITE: return
    for i in range(n):
        if i % 5 == 3: continue
        z = z0 - i * paso; h = alto * (.7 + .3 * ((i * 7) % 3) / 2)
        lado('metal', col, [(z, y0), (z, y0 + h), (z - paso * .55, y0 + h), (z - paso * .55, y0)], .0003, 0, x=x, simple=True, desgaste=False)

# ---------- 0: AR-4 ----------
def ar4():
    nodo('body')
    U, LO, HG = 0x2c302f, 0x303433, 0x35393a
    # Cajón superior de aluminio: lomo plano, ventana, deflector de vainas y empuje de cierre.
    S = [(-.0185, .069), (.0185, .069), (.0205, .078, .004), (.0205, .097, .007), (.0135, .1085, .003), (-.0135, .1085, .003), (-.0205, .097, .007), (-.0205, .078, .004)]
    frente('metal', U, S, -.205, .036, .0013, cortes=() if T.LITE else [c_lado([(-.046, .0795, .003), (-.046, .0975, .003), (-.122, .0975, .003), (-.122, .0795, .003)], .0135, .03)])
    lado('metal', 0x0a0b0b, [(-.048, .081), (-.048, .096), (-.12, .096), (-.12, .081)], .004, 0, x=.0125)
    lado('metal', U, [(-.03, .082, .004), (-.03, .1, .004), (-.0435, .0975, .002), (-.0435, .084, .002)], .012, .0025, x=.0215)
    cano('steel', NEGRO, [(.0212, .0775, -.044), (.0212, .0775, -.125)], .0014, 8, 1)
    lado('metal', U, [(.012, .083, .006), (.012, .0975, .006), (-.012, .0975, .006), (-.012, .083, .006)], .009, .002, x=.0225)
    torno('metal', NEGRO, [(-.004, .0062), (.0095, .0062), (.0165, .0075), (.0185, .0066)], (.0255, .0902), 16)
    # Tapa de la ventana abierta, colgando de su varilla.
    lado('metal', 0x26292a, [(-.05, .06, .002), (-.05, .0765), (-.119, .0765), (-.119, .06, .002)], .0016, .0005, x=.0209)
    # Cajón inferior: boca del cargador abocinada, refuerzos, retenes y pasadores.
    lado('metal', LO, [(.034, .0555, .009), (.034, .071), (-.142, .071), (-.142, .046, .004), (-.139, .031, .003), (-.06, .0315, .003), (-.056, .043, .008), (.012, .044, .006)], .0385, .0022)
    lado('metal', LO, [(-.0565, .0295, .002), (-.0565, .0385, .003), (-.1425, .038, .003), (-.1425, .029, .002)], .0445, .003)
    lado('metal', LO, [(-.146, .05, .004), (-.146, .069, .004), (-.158, .0705, .004), (-.158, .058, .006)], .022, .002)
    for s in (-1, 1):
        if not T.LITE:
            lado('metal', 0x393e3d, banda([(-.066, .0425), (-.066, .064), (-.131, .064), (-.131, .0425)], .0022, 1), .0018, .0006, x=s * .0195)
            letras(0x8b8f88, -.076, .0545, 11, s * .01965); letras(0x8b8f88, -.08, .0485, 8, s * .01965, .0024)
        lado('metal', NEGRO, [(.0035, .053, .004), (.0035, .0605, .004), (-.02, .0615, .003), (-.02, .0575, .003)], .0035, .0009, x=s * .0208); tapon(ACERO, -.0005, .0568, .0042, s * .0192, .0025)
    for z, y in ((.021, .063), (-.0325, .0555), (-.0145, .0585), (-.1495, .063)): pasador(ACERO, z, y, .0033, .0405 if z > -.14 else .024)
    tapon(NEGRO, -.0665, .0515, .0052, .0192, .0045)
    # Retén del cerrojo, a la izquierda: donde pega la palma.
    lado('steel', NEGRO, [(-.04, .062, .003), (-.04, .072, .002), (-.054, .072, .002), (-.054, .0605, .003), (-.049, .047, .003), (-.0435, .047, .003)], .0032, .0009, x=-.0212)
    # Manija de carga en T, atrás.
    lado('metal', NEGRO, [(.034, .0985), (.034, .107, .002), (.049, .1065, .002), (.049, .099, .002)], .0135, .001)
    frente('metal', NEGRO, [(-.0205, .099, .003), (.0205, .099, .003), (.0225, .1065, .002), (-.0225, .1065, .002)], .041, .0515, .0015)
    riel(.04, -.405)
    # Guardamanos flotante con calados M-LOK en los ocho lados y tuerca de barril.
    H = [(-.0125, .0555, .003), (.0125, .0555, .003), (.0262, .0695, .004), (.0262, .0925, .004), (.0145, .1072, .003), (-.0145, .1072, .003), (-.0262, .0925, .004), (-.0262, .0695, .004)]
    cor = []
    if not T.LITE:
        for i in range(5):
            z = -.224 - i * .0365
            cor += [ranura(z, z - .0265, .0772, .0848, -.05, .05), c_frente([(-.0037, .04), (.0037, .04), (.0037, .06), (-.0037, .06)], z - .0265, z)]
            for s in (-1, 1):
                d = c_frente([(-.0036, .04), (.0036, .04), (.0036, .0665), (-.0036, .0665)], z - .0265, z); d.transform(gira((0, .081, 0), rz=s * .81)); cor.append(d)
    frente('metal', HG, H, -.408, -.205, .0011, cortes=cor)
    torno('metal', 0x0a0b0b, [(-.207, .0185), (-.404, .0185)], (0, .081), 20)
    frente('metal', U, [(p[0] * .985, .0815 + (p[1] - .0815) * .985, *p[2:]) for p in H], -.2055, -.2, .001)
    # Tope de mano corto.
    lado('polymer', POLI, [(-.292, .0575), (-.346, .0575), (-.342, .049, .006), (-.322, .0365, .007), (-.31, .038, .006), (-.3, .05, .008)], .021, .005, vueltas=3)
    # Cañón con bloque de gases, tubo fino y apagallamas de jaula.
    torno('steel', ACERO, [(-.2, .0098), (-.44, .0096), (-.442, .0088), (-.57, .0086), (-.578, .0074)])
    lado('metal', NEGRO, [(-.412, .0785, .003), (-.412, .1105, .004), (-.446, .1105, .004), (-.446, .0785, .003)], .0225, .003); torno('steel', ACERO, [(-.4, .0032), (-.45, .0032)], (0, .1055), 10)
    for z in (-.42, -.437): tapon(ACERO, z, .0815, .0024, .0108, .0014)
    bocacha(NEGRO, l=.046, n=3)
    torno('steel', NEGRO, [(-.569, .0118), (-.571, .0125), (-.576, .0125), (-.578, .0118)], n=20)
    empunadura(POLI, w=.0345)
    guardamonte(LO, .006, -.056, .044, .012)
    cola(-.026, .05)
    # Culata regulable: tubo con muescas, cuerpo triangular calado, palanca y cantonera.
    torno('metal', NEGRO, [(.034, .0195), (.036, .0212), (.0435, .0212), (.045, .0195)], (0, .078), 24)
    if not T.LITE:
        for i in range(4):
            a = i * math.pi / 2 + .6; m = malla(redondear([(-.0032, .0965), (.0032, .0965), (.0032, .102, .001), (-.0032, .102, .001)]), .0355, .0445, 'z'); m.transform(gira((0, .078, 0), rz=a)); cerrar(m, 'metal', NEGRO, .0007)
    torno('metal', 0x26292a, [(.045, .0146), (.21, .0146)], (0, .078), 24)
    lado('metal', 0x26292a, [(.046, .059), (.046, .066), (.2, .066), (.2, .059)], .011, .001)
    for i in range(0 if T.LITE else 5): lado('metal', 0x0a0b0b, [(.066 + i * .017, .0585), (.066 + i * .017, .0615), (.0735 + i * .017, .0615), (.0735 + i * .017, .0585)], .0075, 0, simple=True)
    lado('polymer', POLI, [(.112, .058, .008), (.112, .094, .012), (.15, .1015, .02), (.268, .1015, .008), (.278, .096, .005), (.28, -.024, .006), (.262, -.028, .01), (.238, -.004, .02), (.168, .042, .03)], .0405, .008, vueltas=3,
         cortes=() if T.LITE else [c_lado([(.176, .051, .006), (.262, .051, .008), (.262, .0, .008), (.248, .001, .012)], -.05, .05)])
    for s in (-1, 1):
        lado('polymer', 0x303437, [(.128, .066, .005), (.128, .089, .006), (.258, .092, .006), (.258, .066, .005)], .0025, .0009, x=s * .0201)
        for i in range(0 if T.LITE else 4): lado('polymer', NEGRO, [(.214 + i * .009, .071), (.214 + i * .009, .0865), (.218 + i * .009, .0865), (.218 + i * .009, .071)], .0012, .0003, x=s * .0214)
        tapon(NEGRO, .243, .0585, .0062, s * .019, .0028)
    lado('polymer', NEGRO, [(.118, .056, .003), (.118, .049, .004), (.15, .038, .004), (.164, .046, .003)], .017, .002)
    lado('rubber', GOMA, [(.277, -.0265, .007), (.277, .0995, .007), (.293, .096, .009), (.297, -.02, .009)], .043, .0045, vueltas=3)
    for i in range(0 if T.LITE else 9): lado('rubber', 0x141513, [(.289, -.012 + i * .012), (.289, -.0075 + i * .012), (.2958 - i * .0004, -.0075 + i * .012), (.2958 - i * .0004, -.012 + i * .012)], .031, .0008)
    nodo('action')
    lado('steel', PULIDO, [(-.05, .082), (-.05, .0955), (-.118, .0955), (-.118, .082)], .005, .0008, x=.0158)
    if not T.LITE:
        for i in range(6): lado('steel', ACERO, [(-.056 - i * .005, .0835), (-.056 - i * .005, .094), (-.058 - i * .005, .094), (-.058 - i * .005, .0835)], .0012, .0002, x=.0186)
        lado('steel', 0x3a3d3b, [(-.1, .0855), (-.1, .0915), (-.117, .0915), (-.117, .0855)], .0012, .0002, x=.0186)
    for nd, n in (('std', 30), ('ext', 40)):
        nodo('mag/' + nd); cargador(n, .0049, .0238, .36 * n / 30, 0x3f4442, costillas=2, prof=.0305, tapa=0x2a2d2b)

# ---------- 1: FAL-7 ----------
def fal7():
    nodo('body')
    M, W, W2 = 0x33373a, 0x6b4529, 0x4a2e1b
    A = .0205
    # Cajón mecanizado alto y angosto, tapa curva y ventana de expulsión.
    lado('metal', M, [(.036, .062, .004), (.036, .0935, .004), (-.2, .0955), (-.2, .058, .004), (-.146, .053, .005), (-.146, .0415, .003), (-.056, .0415, .003), (-.05, .056, .006)], A * 2, .0017,
         cortes=() if T.LITE else [c_lado([(-.052, .075, .003), (-.052, .11), (-.128, .11), (-.128, .075, .003)], A - .006, .04), ranura(-.105, -.198, .0795, .0855, -.04, -A + .0022)])
    lado('metal', 0x0b0c0c, [(-.054, .077), (-.054, .1), (-.126, .1), (-.126, .077)], .004, 0, x=A - .0065)
    frente('metal', 0x2c3032, [(-A * .97, .093), (A * .97, .093), (A * .97, .1, .008), (.011, .1085, .006), (-.011, .1085, .006), (-A * .97, .1, .008)], -.2, .034, .0012, cortes=() if T.LITE else [c_lado([(-.052, .07), (-.052, .102, .003), (-.128, .102, .003), (-.128, .07)], .008, .04)])
    # Caja del disparador basculante, con bisagra adelante y traba atrás.
    lado('metal', 0x2b2f31, [(.038, .047, .008), (.04, .068, .004), (-.05, .0655), (-.052, .05, .006), (-.03, .043, .006), (.014, .041, .008)], .037, .0024)
    pasador(ACERO, -.0555, .0475, .0052, .0435); pasador(ACERO, .012, .0555, .0034, .0385); pasador(ACERO, -.026, .0545, .003, .0385)
    lado('metal', NEGRO, [(.026, .06, .002), (.044, .063, .002), (.044, .069, .003), (.026, .067, .002)], .005, .001, x=-.0215)
    lado('metal', NEGRO, [(.004, .0535, .004), (.004, .0615, .004), (-.021, .0655, .003), (-.021, .06, .003)], .0036, .001, x=-.0202); tapon(ACERO, -.0008, .0575, .0045, -.0185, .003)
    lado('metal', NEGRO, [(-.05, .037, .002), (-.05, .0465, .002), (-.06, .0465, .002), (-.0565, .031, .003)], .012, .0015)
    for s in (-1, 1): letras(0x92958e, -.066, .0645, 14, s * (A + .0001), .003); letras(0x92958e, -.07, .0585, 9, s * (A + .0001), .0024)
    riel_aparte(.045, -.405); alza_anillo(.016, .108, .1425); guion(-.447, .1235, .1425)
    # Guardamanos de nogal en dos mitades, con sus calados, fajas de chapa y tornillo.
    cor = [] if T.LITE else [ranura(-.24 - i * .036, -.263 - i * .036, .0745, .0825, -.05, .05) for i in range(4)]
    frente('wood', W, [(-.0175, .046, .012), (.0175, .046, .012), (.0275, .062, .014), (.0265, .092, .01), (.016, .1, .006), (-.016, .1, .006), (-.0265, .092, .01), (-.0275, .062, .014)], -.394, -.203, .004, cortes=cor, vueltas=3)
    frente('wood', 0x1a120c, [(-.02, .056), (.02, .056), (.02, .095), (-.02, .095)], -.39, -.206, 0)
    for z0, z1 in ((-.2095, -.1985), (-.406, -.392)): frente('metal', M, [(-.0195, .0445, .012), (.0195, .0445, .012), (.0295, .061, .013), (.0285, .0935, .009), (.017, .1045, .005), (-.017, .1045, .005), (-.0285, .0935, .009), (-.0295, .061, .013)], z0, z1, .0013)
    pasador(ACERO, -.378, .0585, .0036, .0535)
    # Tubo de gases con regulador, soporte y cañón largo.
    torno('metal', NEGRO, [(-.4, .0078), (-.468, .0078), (-.47, .0092), (-.485, .0092), (-.487, .0078)], (0, .112), 20)
    for i in range(0 if T.LITE else 8):
        t = i * math.pi / 4; torno('metal', NEGRO, [(-.4715, .0016), (-.4835, .0016)], (.0092 * math.cos(t), .112 + .0092 * math.sin(t)), 6)
    lado('metal', M, [(-.432, .076, .005), (-.432, .124, .005), (-.462, .124, .006), (-.468, .076, .005)], .0245, .0028)
    torno('steel', ACERO, [(-.2, .0118), (-.47, .0112), (-.472, .0098), (-.572, .0094)])
    # Apagallamas largo con ranuras y anillo de granada.
    cor = [c_cilindro('z', (0, .09), .0078, -.65, -.56)] + [m for i in range(3) for m in [c_lado([(-.6 , .0875), (-.618, .0875, .002), (-.618, .0925, .002), (-.6, .0925)], -.04, .04)]]
    for i, m in enumerate(cor[1:]): m.transform(gira((0, .09, 0), rz=i * math.pi / 3))
    torno('metal', NEGRO, [(-.55, .0118), (-.552, .0132), (-.6235, .0132), (-.6245, .0122)], cortes=() if T.LITE else cor)
    for z in (-.558, -.566, -.584): torno('metal', NEGRO, [(z, .0132), (z - .0008, .0146), (z - .0032, .0146), (z - .004, .0132)])
    empunadura(W, 'wood', w=.0345, panel=0x1f201e)
    guardamonte(0x2b2f31, .004, -.056, .046, .0115)
    cola(-.026, .051)
    # Culata de nogal clásica con cantonera de chapa y anilla.
    lado('metal', M, [(.034, .053, .003), (.034, .098, .004), (.05, .0975, .003), (.05, .054, .003)], .0405, .002)
    culata('wood', W, [(.046, .0965, .0545, .0385, .62, 0), (.075, .0965, .053, .0355, .7, .02), (.115, .095, .043, .0345, .78, .06), (.17, .092, .0235, .0375, .8, .1), (.235, .0875, -.006, .0405, .78, .12), (.27, .0845, -.022, .0415, .74, .1), (.29, .0825, -.0275, .0415, .7, .08)])
    lado('rubber', 0x1f201e, [(.286, -.0285, .008), (.286, .085, .008), (.302, .081, .01), (.304, -.022, .01)], .043, .005, vueltas=3)
    tornillo(ACERO, .0168, .075, .075); tapon(ACERO, .2, .03, .005, .0199, .0022); anilla(0, -.0095, .225, .0095)
    nodo('action')
    lado('steel', PULIDO, [(-.054, .078), (-.054, .0985), (-.124, .0985), (-.124, .078)], .006, .001, x=A - .0025)
    # Palanca de carga a la izquierda, con su perilla torneada.
    lado('metal', NEGRO, [(-.19, .079), (-.19, .086), (-.222, .086, .002), (-.222, .079, .002)], .005, .001, x=-.0218)
    torno('metal', NEGRO, [(-.054, .0062), (-.052, .0075), (-.036, .0068), (-.03, .0048), (-.022, .0048)], (.0825, -.215), 18, 'x')
    for nd, n in (('std', 20), ('ext', 30)):
        nodo('mag/' + nd); cargador(n, .0057, .0275, .1 * n / 20, 0x33373a, costillas=2, prof=.0345, tapa=NEGRO)

# ---------- 2: C-9 ----------
def c9():
    nodo('body')
    P, P2 = 0x2b2f2d, 0x363b38
    # Cuerpo de polímero en dos valvas, con nervaduras y ventana.
    S = [(-.0175, .05, .005), (.0175, .05, .005), (.0225, .064, .006), (.0225, .095, .008), (.0135, .1085, .004), (-.0135, .1085, .004), (-.0225, .095, .008), (-.0225, .064, .006)]
    frente('polymer', P, S, -.2, .04, .002, cortes=() if T.LITE else [c_lado([(-.05, .078, .004), (-.05, .0985, .004), (-.116, .0985, .004), (-.116, .078, .004)], .015, .04)] + [ranura(.026, -.034, .0745, .079, a, b) for a, b in ((.0215, .04), (-.04, -.0215))])
    lado('metal', 0x0a0b0b, [(-.052, .08), (-.052, .097), (-.114, .097), (-.114, .08)], .004, 0, x=.0135)
    lado('polymer', P2, [(-.058, .028, .004), (-.056, .058, .004), (-.146, .058, .004), (-.144, .028, .004)], .0385, .0035, vueltas=3)
    for i in range(0 if T.LITE else 4):
        for s in (-1, 1): lado('polymer', P, [(-.066, .0335 + i * .0055), (-.066, .0362 + i * .0055), (-.137, .0362 + i * .0055), (-.137, .0335 + i * .0055)], .0024, .0005, x=s * .0182)
    lado('polymer', P, [(.036, .038, .01), (.038, .056), (-.058, .056), (-.058, .046, .005), (-.046, .04, .006)], .036, .004, vueltas=3)
    for z, y in ((.022, .0535), (-.052, .0635), (-.158, .0605)): pasador(ACERO, z, y, .0034, .0462 if y > .058 else .0372)
    for s in (-1, 1):
        lado('polymer', NEGRO, [(.0035, .0475, .004), (.0035, .055, .004), (-.021, .058, .003), (-.021, .0532, .003)], .0036, .001, x=s * .0194)
        letras(0x8b8f88, -.13, .0665, 10, s * .02255, .0028)
    riel(.045, -.405)
    # Guardamanos con ventilación, rielitos laterales y tope delantero.
    H = [(-.017, .048, .006), (.017, .048, .006), (.0275, .062, .007), (.0275, .09, .007), (.016, .1065, .005), (-.016, .1065, .005), (-.0275, .09, .007), (-.0275, .062, .007)]
    frente('polymer', P2, H, -.386, -.198, .0022, cortes=[] if T.LITE else [c_lado([(-.222 - i * .031, .067, .002), (-.2265 - i * .031, .084, .002), (-.2385 - i * .031, .084, .002), (-.234 - i * .031, .067, .002)], -.05, .05) for i in range(3)])
    frente('metal', 0x0a0b0b, [(-.0225, .056), (.0225, .056), (.0225, .1), (-.0225, .1)], -.38, -.2, 0)
    for s in (-1, 1):
        for i in range(2 if T.LITE else 5): lado('metal', NEGRO, [(-.322 - i * .011, .071), (-.322 - i * .011, .087), (-.3285 - i * .011, .087), (-.3285 - i * .011, .071)], .006, .0009, x=s * .0295)
        lado('metal', NEGRO, [(-.32, .0735), (-.32, .0845), (-.378, .0845), (-.378, .0735)], .004, .0008, x=s * .0275)
    lado('polymer', NEGRO, [(-.372, .049, .002), (-.386, .05, .002), (-.385, .028, .006), (-.376, .028, .005), (-.366, .044, .006)], .026, .004, vueltas=3)
    frente('metal', NEGRO, [(-.0175, .068, .008), (.0175, .068, .008), (.0175, .108, .006), (-.0175, .108, .006)], -.402, -.385, .002)
    # Tubo de la palanca de carga.
    torno('metal', NEGRO, [(-.21, .0068), (-.392, .0068)], (-.0165, .101), 16)
    # Cañón grueso con tres tetones.
    torno('steel', 0x3a3e3d, [(-.39, .0118), (-.58, .0118), (-.581, .0095), (-.6, .0095)])
    torno('metal', NEGRO, [(-.583, .0132), (-.585, .0152), (-.617, .0152), (-.6235, .0128)], cortes=() if T.LITE else [c_cilindro('z', (0, .09), .0055, -.65, -.57)])
    for i in range(3):
        a = i * 2 * math.pi / 3 + math.pi / 2; m = malla(redondear([(-.0042, .1005), (.0042, .1005), (.0042, .1085, .001), (-.0042, .1085, .001)]), -.576, -.564, 'z'); m.transform(gira((0, .09, 0), rz=a)); cerrar(m, 'metal', NEGRO, .0008)
    empunadura(POLI, w=.0345, largo=.104)
    guardamonte(P, .006, -.06, .046, .0115, 'polymer', .0145)
    cola(-.027, .05)
    # Culata de varillas con bloque trasero y cantonera curva.
    lado('metal', NEGRO, [(.036, .052, .006), (.036, .099, .006), (.062, .096, .006), (.062, .055, .006)], .0435, .003)
    for s in (-1, 1):
        cano('steel', 0x585d5a, [(s * .0205, .086, .05), (s * .0205, .0855, .16), (s * .0205, .083, .262), (s * .019, .074, .28), (s * .017, .045, .288)], .0052, 12, 4)
        for i in range(0 if T.LITE else 5): torno('steel', NEGRO, [(.09 + i * .02, .0053), (.0935 + i * .02, .0053)], (s * .0205, .0857), 12)
        tapon(NEGRO, .049, .0755, .006, s * .021, .003)
    lado('polymer', P, [(.2, .0755, .006), (.2, .098, .008), (.262, .0965, .008), (.262, .0725, .006)], .047, .005, vueltas=3)
    lado('rubber', GOMA, [(.28, .0, .006), (.274, .058, .02), (.279, .096, .006), (.294, .095, .008), (.291, .056, .02), (.297, .002, .008)], .046, .0045, vueltas=3)
    nodo('action')
    lado('steel', PULIDO, [(-.056, .0815), (-.056, .0955), (-.112, .0955), (-.112, .0815)], .005, .0008, x=.0172)
    cano('metal', NEGRO, [(-.02, .1015, -.305), (-.035, .1035, -.305), (-.051, .1075, -.306)], .0052, 12, 3, .0068)
    for nd, n in (('std', 32), ('ext', 42)):
        nodo('mag/' + nd); cargador(n, .0042, .0232, .05 * n / 30, 0x3a3f3e, costillas=2, prof=.0205, tapa=NEGRO)

# ---------- 3: P-9, corredera abierta ----------
def p9():
    nodo('body')
    C = 0x30342f
    armazon(C, -.172, .0325, .118, 'metal')
    if not T.LITE: puno('polymer', 0x1b1d1b, .0325, -.058, dedos=False, hondo=.74, ancho=.0362, alto=(-.054, .036))
    for s in (-1, 1): tapon(ACERO, .0215, .0115, .0034, s * .0186, .0012); tapon(ACERO, .0325, -.0405, .0034, s * .0176, .0012)
    for i in range(0 if T.LITE else 4): lado('metal', 0x1f221f, [(-.122 - i * .0095, .0465), (-.122 - i * .0095, .058), (-.1265 - i * .0095, .058), (-.1265 - i * .0095, .0465)], .028, .0008)
    guardamonte(C, -.02, -.096, .048, .0155, 'metal', .0125)
    cola(-.045, .05, 0x2a2c2b)
    lado('steel', NEGRO, [(-.02, .0545, .002), (-.02, .061, .002), (-.062, .0625, .002), (-.062, .0575, .002)], .0036, .0009, x=-.0157)
    lado('steel', NEGRO, [(.03, .06, .003), (.03, .068, .003), (.012, .066, .002), (.012, .0615, .002)], .0038, .0009, x=-.0157); tapon(NEGRO, -.0035, .031, .0046, -.0128, .0045)
    canon_corto(-.211, 0x3a3e3d, .0082)
    # Martillo redondeado, a la vista.
    lado('steel', NEGRO, [(.045, .066), (.049, .088, .004), (.0575, .0995, .004), (.064, .0965, .004), (.0595, .085, .004), (.055, .066)], .0075, .0014, cortes=() if T.LITE else [c_cilindro('x', (.0928, .0575), .0028, -.02, .02, 14)])
    nodo('action')
    # Corredera con el lomo cortado: deja el cañón a la vista.
    corredera(0x25292a, .05, -.186, .028, extra=() if T.LITE else estrias(.043, 9, .028, -.0042) + [c_lado([(-.066, .0985, .004), (-.066, .14), (-.158, .14), (-.158, .0985, .004)], -.05, .05), ranura(-.07, -.15, .078, .082, .0128, .05), ranura(-.07, -.15, .078, .082, -.05, -.0128)])
    miras(.05, -.18)
    lado('steel', FOSF, [(-.018, .095), (-.018, .0995, .001), (-.052, .0995, .001), (-.052, .095)], .0012, .0003, x=.0141)
    for s in (-1, 1): letras(0x8b8f88, -.082, .0845, 14, s * .01405, .003)
    nodo('mag/std'); cargador_corto(17, 0x3a3e3d, .0228, .034)
    nodo('mag/ext'); cargador_corto(23, 0x3a3e3d, .0228, .034, extra=.03)

# ---------- 4: P-45, acero y nogal ----------
def p45():
    nodo('body')
    I, I2 = 0xc6cac5, 0xadb1ac
    # Armazón de acero, sin riel, con la cola de castor larga y la espina rayada.
    F = -.058
    if T.LITE: armazon(I2, -.17, .0235, mat='steel')
    else:
        lado('steel', I2, [(.066, .0685, .002), (.07, .0635, .003), (.054, .056, .01), (.037, .0445, .012), (.012, .036, .02), (-.017, .036, .01), (-.021, .0465, .012), (-.146, .0485, .008), (-.156, .0555, .006), (-.156, .074, .002)], .0225, .004, r=.0065)
        puno('steel', I2, .0235, F, dedos=False, rayas=False)
        puno('wood', NOGAL, .0235, F, dedos=False, rayas=False, hondo=.76, ancho=.0318, alto=(-.054, .037))
    # Seguro de empuñadura, y tornillos de las cachas.
    lado('steel', I, [(.034, .046, .004), (.0425, .042, .006), (.0435, .024, .01), (.0515, -.004, .008), (.044, -.004, .006), (.035, .02, .01)], .0135, .002)
    for s in (-1, 1):
        for z, y in ((.0085, .0275), (.0335, -.0425)): tapon(0x5b5e59, z, y, .0036, s * (.0148 if y > 0 else .0152), .0014)
    guardamonte(I2, -.018, -.093, .048, .0165, 'steel', .0105)
    # Gatillo largo con tres agujeros.
    lado('steel', 0xa9ada7, [(-.036, .048, .002), (-.036, .031, .004), (-.041, .024, .002), (-.047, .026, .002), (-.0445, .036, .006), (-.047, .048, .002)], .0072, .001, cortes=() if T.LITE else [c_cilindro('x', (.0355 + i * .0045, -.0412), .0013, -.02, .02, 8) for i in range(3)])
    lado('steel', 0x4a4d4a, [(-.02, .0535, .002), (-.02, .0605, .002), (-.06, .0612, .002), (-.06, .0565, .002)], .003, .0008, x=-.0122)
    lado('steel', 0x4a4d4a, [(.04, .0555, .003), (.04, .0645, .002), (.012, .062, .002), (.012, .058, .002)], .0034, .0009, x=-.0125); tapon(0x4a4d4a, -.004, .031, .0046, -.0108, .0036)
    canon_corto(-.211, 0xa4a8a3, .0084)
    # Martillo de puente.
    lado('steel', 0x4a4d4a, [(.052, .064), (.0545, .086, .004), (.063, .0985, .003), (.0695, .094, .003), (.064, .082, .004), (.06, .064)], .0085, .0014, cortes=() if T.LITE else [c_lado([(.0585, .083, .002), (.0625, .092, .002), (.0655, .0905, .002), (.0615, .0815, .002)], -.02, .02)])
    nodo('action')
    # Corredera de lomo redondo.
    Z0, Z1 = .055, -.19
    frente('steel', I, [(-.0128, .0705), (.0128, .0705), (.0128, .1005, .009), (.0065, .1115, .006), (-.0065, .1115, .006), (-.0128, .1005, .009)], Z1, Z0, .0018,
           cortes=() if T.LITE else estrias(.049, 10, .0256, -.0036, .0745, .101, .005) + estrias(-.145, 7, .0256, -.0044, .0745, .101, .005) + [c_lado([(-.026, .091, .002), (-.026, .13), (-.071, .13), (-.071, .091, .002)], .001, .04)])
    torno('steel', I2, [(Z1 + .004, .0098), (Z1 - .0005, .0098), (Z1 - .0025, .0088)], (0, .0885), 24)
    miras(Z0 - .002, Z1 + .002)
    for s in (-1, 1): letras(0x4a4d4a, -.075, .078, 15, s * .01285, .0036)
    lado('steel', 0x4a4d4a, [(-.022, .0955), (-.022, .1, .001), (-.05, .1, .001), (-.05, .0955)], .0012, .0003, x=.0125)
    nodo('mag/std'); cargador_corto(10, 0x9da19b, .0165, .0225, 0x6f736e)
    nodo('mag/ext'); cargador_corto(14, 0x9da19b, .0165, .0225, 0x6f736e, extra=.03)

# ---------- 7: AL-100, ametralladora liviana ----------
def al100():
    nodo('body')
    M, P = 0x363a38, 0x2c302a
    # Cajón estampado abierto arriba (lo cierra la tapa), con remaches y ventana.
    lado('metal', M, [(.044, .05, .005), (.044, .0985, .003), (-.245, .0985, .003), (-.245, .052, .004), (-.15, .046, .004), (-.03, .046, .004)], .0485, .002,
         cortes=() if T.LITE else [c_lado([(-.07, .06, .003), (-.07, .079, .003), (-.152, .079, .003), (-.152, .06, .003)], .019, .04), c_frente([(-.0195, .094), (.0195, .094), (.0195, .12), (-.0195, .12)], -.2, .012), ranura(.02, -.05, .0705, .0765, -.04, -.0228)])
    lado('metal', 0x0b0c0c, [(-.072, .062), (-.072, .077), (-.15, .077), (-.15, .062)], .004, 0, x=.0175)
    for z, y in ((.032, .088), (.032, .058), (-.02, .055), (-.17, .06), (-.17, .09), (-.23, .06), (-.23, .09)): pasador(ACERO, z, y, .0032, .0505)
    for s in (-1, 1): letras(0x92958e, -.03, .0855, 12, s * .0243, .0034)
    # Bandeja de alimentación y guía de la cinta, a la izquierda.
    lado('steel', 0x7d817c, [(-.05, .0955), (-.05, .0985), (-.14, .0985), (-.14, .0955)], .042, .0008)
    lado('metal', M, [(-.052, .078, .004), (-.052, .097, .003), (-.138, .097, .003), (-.138, .078, .004)], .013, .002, x=-.0285)
    # Bisagra de la tapa y trabas de la caja.
    pasador(ACERO, -.25, .1, .0055, .044); lado('metal', NEGRO, [(-.06, .044, .002), (-.06, .049), (-.14, .049), (-.14, .044, .002)], .03, .0012)
    # Cilindro de gases abajo, camisa ventilada y cañón pesado con asa.
    torno('metal', NEGRO, [(-.24, .0105), (-.455, .0105), (-.457, .0122), (-.476, .0122), (-.478, .0105)], (0, .0625), 20)
    H = [(-.017, .073, .004), (.017, .073, .004), (.0245, .083, .006), (.0245, .097, .007), (.012, .11, .008), (-.012, .11, .008), (-.0245, .097, .007), (-.0245, .083, .006)]
    cor = []
    if not T.LITE:
        for i in range(6):
            z = -.27 - i * .034; cor += [ranura(z, z - .022, .087, .0945, -.05, .05), c_frente([(-.0045, .1), (.0045, .1), (.0045, .13), (-.0045, .13)], z - .022, z)]
    frente('metal', 0x2b2e2d, H, -.476, -.244, .0014, cortes=cor)
    lado('polymer', P, [(-.25, .052, .008), (-.25, .076), (-.4, .076), (-.4, .052, .008), (-.33, .046, .04)], .046, .008, vueltas=3)
    for i in range(0 if T.LITE else 7):
        for s in (-1, 1): lado('polymer', 0x23261f, [(-.268 - i * .018, .055), (-.268 - i * .018, .07), (-.276 - i * .018, .07), (-.276 - i * .018, .055)], .002, .0007, x=s * .0232)
    torno('steel', ACERO, [(-.24, .0125), (-.5, .0118), (-.502, .0105), (-.58, .0102)])
    lado('metal', M, [(-.448, .055, .005), (-.448, .104, .005), (-.482, .104, .006), (-.486, .055, .005)], .026, .003)
    bocacha(NEGRO, l=.05, r=.0152)
    # Base del guion, sobre la camisa.
    frente('metal', NEGRO, [(-.013, .104, .002), (.013, .104, .002), (.0155, .124, .002), (-.0155, .124, .002)], -.408, -.366, .0014)
    riel(-.362, -.412)
    # Asa de transporte, echada a la izquierda.
    cano('steel', NEGRO, [(-.021, .099, -.432), (-.036, .112, -.43), (-.046, .124, -.42), (-.048, .127, -.405)], .0038, 10, 4); cano('polymer', POLI, [(-.048, .127, -.408), (-.0485, .1275, -.36), (-.048, .127, -.318)], .0085, 14, 4)
    # Bípode plegado bajo la camisa.
    lado('metal', NEGRO, [(-.452, .04, .004), (-.452, .055), (-.48, .055), (-.48, .04, .004)], .034, .0025); pasador(ACERO, -.466, .0465, .0045, .038)
    for s in (-1, 1):
        cano('steel', FOSF, [(s * .0175, .0455, -.462), (s * .0185, .0435, -.4), (s * .0195, .041, -.29)], .0052, 12, 2); torno('metal', NEGRO, [(-.4, .0068), (-.375, .0068)], (s * .0188, .0428), 12)
        lado('rubber', GOMA, [(-.292, .034, .003), (-.292, .047, .003), (-.268, .049, .005), (-.268, .032, .005)], .015, .003, x=s * .0196)
    empunadura(POLI, w=.036)
    guardamonte(M, .006, -.054, .048, .012); cola(-.026, .051)
    pasador(NEGRO, .008, .056, .0045, .052)
    # Culata calada con almohadilla de hombro.
    lado('polymer', P, [(.042, .052, .006), (.042, .099, .006), (.1, .0975, .02), (.268, .0945, .008), (.278, .09, .006), (.281, -.022, .008), (.258, -.026, .012), (.212, .0, .03), (.1, .05, .04)], .043, .008, vueltas=3,
         cortes=() if T.LITE else [c_lado([(.13, .0725, .01), (.262, .0695, .01), (.262, .006, .012), (.236, .012, .02), (.15, .055, .02)], -.05, .05)])
    cano('steel', 0x5c605c, [(0, .047, .15), (0, .018, .262)], .0056, 12, 2)
    lado('rubber', GOMA, [(.278, -.025, .008), (.278, .095, .008), (.297, .091, .01), (.301, -.018, .012)], .047, .005, vueltas=3)
    lado('metal', M, [(.268, .0945, .002), (.268, .0985, .002), (.29, .097, .003), (.29, .0925, .002)], .036, .0015)
    nodo('cover')
    # Tapa con riel, nervaduras y traba; por dentro, las garras que mueven la cinta.
    frente('metal', 0x2d312f, [(-.0245, .0975), (.0245, .0975), (.0245, .1035, .005), (.0145, .1085, .003), (-.0145, .1085, .003), (-.0245, .1035, .005)], -.246, .03, .0014)
    riel(.026, -.244)
    for s in (-1, 1):
        for i in range(0 if T.LITE else 4): lado('metal', M, [(-.03 - i * .05, .0985), (-.03 - i * .05, .1032), (-.062 - i * .05, .1032), (-.062 - i * .05, .0985)], .0022, .0007, x=s * .0245)
    lado('steel', NEGRO, [(.028, .0975, .002), (.028, .1055, .002), (.0395, .103, .003), (.0395, .0975, .002)], .03, .0016)
    lado('steel', PULIDO, [(-.03, .0935, .001), (-.03, .0975), (-.15, .0975), (-.15, .0935, .001)], .03, .0008)
    for z in (-.055, -.09, -.125): lado('steel', 0x6c706a, [(z, .0905, .001), (z, .094), (z - .012, .094), (z - .012, .0905, .003)], .02, .0008, x=.004)
    nodo('action')
    lado('steel', PULIDO, [(-.074, .0625), (-.074, .0765), (-.148, .0765), (-.148, .0625)], .005, .0008, x=.021)
    lado('metal', NEGRO, [(-.2, .083), (-.2, .089, .002), (-.236, .089, .002), (-.236, .083)], .004, .0008, x=.0262)
    torno('metal', NEGRO, [(.026, .0048), (.036, .005), (.0375, .0066), (.053, .0062), (.0545, .005)], (.086, -.226), 16, 'x')
    nodo('box')
    # Caja de cien cartuchos: polímero arena con nervaduras, tapa, traba y mirilla.
    B, B2 = 0x6b634a, 0x575039; x0 = -.012
    lado('polymer', B, [(-.038, .036, .006), (-.162, .036, .006), (-.1635, -.045, .012), (-.157, -.058, .008), (-.043, -.058, .008), (-.0365, -.045, .012)], .072, .007, x=x0, vueltas=3)
    lado('polymer', B2, [(-.0355, .031, .003), (-.0355, .0425, .005), (-.1645, .0425, .005), (-.1645, .031, .003)], .0755, .0035, x=x0)
    for s in (-1, 1):
        for i in range(0 if T.LITE else 4): lado('polymer', B2, [(-.056 - i * .025, .024, .002), (-.060 - i * .025, .024, .002), (-.060 - i * .025, -.045, .002), (-.056 - i * .025, -.045, .002)], .003, .001, x=x0 + s * .0355)
        letras(0x2b2718, -.0665, -.004, 13, x0 + s * .0363, .006, .0055)
    lado('polymer', 0x2f2b1f, [(-.09, .0425), (-.09, .046, .002), (-.11, .046, .002), (-.11, .0425)], .03, .001, x=x0)
    lado('metal', NEGRO, [(-.0345, .022, .002), (-.0345, .038, .002), (-.0315, .038, .001), (-.0315, .022, .001)], .02, .0008, x=x0)
    nodo('belt')
    for i in range(-1, 5):
        y, x, z = .062 + i * .007, -.031 - i * .0024, -.092
        if True:
            torno('steel', LATON, [(z + .034, .0042), (z + .033, .0047), (z + .031, .004), (z + .029, .0047), (z - .006, .0047), (z - .011, .0032), (z - .017, .003)], (x, y), 12)
            torno('steel', COBRE, [(z - .017, .0029), (z - .025, .0023), (z - .0315, .0005)], (x, y), 10)
            for q in (.018, .004): torno('metal', NEGRO, [(z + q, .0054), (z + q - .006, .0054)], (x, y), 10)

# ---------- 8: TP-8, rifle de cerrojo ----------
def tp8():
    nodo('body')
    A1, A2 = 0x8a7b5c, 0x6c6047
    Y = .094
    # Acción redonda con ventana, riel y chasis de aluminio.
    torno('steel', 0x3b3f3e, [(.038, .0188), (.036, .0205), (-.21, .0205), (-.212, .019)], (0, Y), 36, cortes=() if T.LITE else [c_lado([(-.038, .085, .004), (-.038, .13), (-.116, .13), (-.116, .085, .004)], .004, .05), c_cilindro('z', (0, Y), .0168, -.13, .06, 28), c_lado([(.0, .074), (.0, .1, .002), (.05, .1), (.05, .074)], .006, .05)])
    lado('metal', 0x0c0d0c, [(-.04, .083), (-.04, .092), (-.114, .092), (-.114, .083)], .02, 0, x=.002)
    riel(.045, -.225)
    lado('metal', A1, [(.052, .046, .008), (.052, .0855, .004), (-.225, .0855), (-.225, .055, .006), (-.128, .047, .006), (-.126, .026, .003), (-.024, .026, .003), (-.018, .046, .008)], .0445, .003, cortes=() if T.LITE else [c_cilindro('z', (0, Y), .0212, -.3, .08, 28), c_lado([(-.045, .01), (-.045, .07), (-.107, .07), (-.107, .01)], -.0165, .0165)] + [ranura(-.145, -.205, .063, .07, a, b) for a, b in ((.0205, .04), (-.04, -.0205))])
    for z in (-.012, -.15, -.215): pasador(NEGRO, z, .058, .0042, .046)
    lado('metal', NEGRO, [(-.026, .024, .002), (-.026, .04, .002), (-.034, .04, .002), (-.036, .02, .003)], .012, .0014)
    for s in (-1, 1): letras(0x3a3324, -.05, .0735, 15, s * .0224, .0034)
    # Guardamanos flotante de sección octogonal con calados.
    H = [(-.0165, .057, .005), (.0165, .057, .005), (.0285, .073, .006), (.0285, .098, .007), (.0165, .1145, .006), (-.0165, .1145, .006), (-.0285, .098, .007), (-.0285, .073, .006)]
    cor = []
    if not T.LITE:
        for i in range(6):
            z = -.246 - i * .0375; cor += [ranura(z, z - .0275, .0815, .0895, -.05, .05), c_frente([(-.005, .04), (.005, .04), (.005, .064), (-.005, .064)], z - .0275, z), c_frente([(-.005, .1), (.005, .1), (.005, .13), (-.005, .13)], z - .0275, z)]
    frente('metal', A1, H, -.475, -.223, .0014, cortes=cor)
    torno('metal', 0x0b0c0b, [(-.225, .0215), (-.47, .0215)], (0, .0862), 20)
    frente('metal', A2, [(p[0] * 1.03, .0858 + (p[1] - .0858) * 1.03, *p[2:]) for p in H], -.2285, -.2215, .0012)
    # Cañón pesado acanalado y freno de boca de tres cámaras.
    cor = [] if T.LITE else [torno_malla([(-.482, .0036), (-.56, .0036)], (.0145 * math.cos(i * math.pi / 3), .09 + .0145 * math.sin(i * math.pi / 3)), 10) for i in range(6)]
    torno('steel', 0x424644, [(-.46, .0138), (-.57, .013), (-.572, .0112), (-.59, .0112)], cortes=cor)
    cor = [] if T.LITE else [c_cilindro('z', (0, .09), .0068, -.66, -.56)] + [c_lado([(-.586 - i * .0125, .0795, .002), (-.5895 - i * .0125, .1005, .002), (-.5975 - i * .0125, .1005, .002), (-.594 - i * .0125, .0795, .002)], -.05, .05) for i in range(3)]
    frente('metal', NEGRO, [(-.0185, .0765, .006), (.0185, .0765, .006), (.0185, .1035, .006), (-.0185, .1035, .006)], -.6245, -.578, .0016, cortes=cor)
    torno('metal', NEGRO, [(-.565, .0142), (-.567, .0155), (-.579, .0155)], n=24)
    # Bípode plegado bajo el guardamanos.
    lado('metal', NEGRO, [(-.424, .044, .004), (-.424, .058), (-.456, .058), (-.456, .044, .004)], .032, .0025); pasador(ACERO, -.44, .049, .0045, .037)
    for s in (-1, 1):
        cano('steel', FOSF, [(s * .0165, .0475, -.436), (s * .0172, .046, -.37), (s * .018, .0445, -.285)], .0048, 12, 2); torno('metal', NEGRO, [(-.375, .0062), (-.352, .0062)], (s * .0173, .0457), 12)
        lado('rubber', GOMA, [(-.288, .038, .003), (-.288, .0505, .003), (-.266, .0525, .005), (-.266, .036, .005)], .0145, .003, x=s * .0181)
    empunadura(0x262720, w=.037, z=.002)
    guardamonte(A1, .008, -.028, .046, .0105); lado('metal', A1, banda([(-.026, .012), (-.034, .018), (-.036, .03)], .0036), .013, .0008)
    cola(-.02, .05)
    # Culata de chasis: puente, hueco para el pulgar, carrillera y cantonera regulables.
    lado('metal', A1, [(.048, .05, .006), (.048, .088, .006), (.11, .0895, .01), (.264, .0875, .006), (.264, .062, .008), (.118, .06, .02), (.09, .05, .01)], .037, .0045)
    lado('metal', A1, [(.108, .068), (.264, .07), (.264, -.022, .006), (.238, -.02, .01), (.196, .006, .03), (.128, .034, .03), (.106, .05, .01)], .03, .0045,
         cortes=() if T.LITE else [c_lado([(.146, .053, .005), (.248, .055, .006), (.248, .008, .008), (.222, .014, .012)], -.05, .05)])
    for z in (.128, .212): torno('steel', PULIDO, [(.082, .0042), (.106, .0042)], (0, z), 14, 'y'); 
    for s in (-1, 1): tapon(NEGRO, .17, .0745, .0085, s * .018, .005, 'metal', 18)
    lado('polymer', 0x2b2a25, [(.098, .1, .006), (.106, .1185, .01), (.234, .116, .01), (.24, .0975, .006)], .043, .0085, vueltas=3)
    for y in (.0, .074): torno('steel', PULIDO, [(.258, .0045), (.284, .0045)], (0, y), 14)
    lado('metal', A2, [(.277, -.026, .004), (.277, .092, .004), (.287, .092, .004), (.287, -.026, .004)], .037, .002)
    lado('rubber', GOMA, [(.286, -.03, .008), (.286, .096, .008), (.304, .09, .01), (.307, -.022, .012)], .0435, .0055, vueltas=3)
    for i in range(0 if T.LITE else 8): lado('rubber', 0x141513, [(.3015, -.012 + i * .0125), (.3015, -.007 + i * .0125), (.3075 - i * .0004, -.007 + i * .0125), (.3075 - i * .0004, -.012 + i * .0125)], .037, .0006)
    lado('rubber', 0x2e2f2a, [(.232, -.018, .004), (.262, -.021, .004), (.262, -.034, .005), (.236, -.032, .005)], .026, .004, vueltas=3)
    # Cerrojo: gira en el eje de la acción y corre atrás; cuerpo pulido, manija acodada y perilla.
    nodo('action')
    cor = [] if T.LITE else [torno_malla([(.03, .0022), (-.085, .0022)], (.0165 * math.cos(i * math.pi / 3 + .4), Y + .0165 * math.sin(i * math.pi / 3 + .4)), 8) for i in range(6)]
    torno('steel', 0xb4b8b2, [(.036, .0155), (.035, .0163), (-.085, .0163), (-.088, .015)], (0, Y), 32, cortes=cor)
    torno('steel', NEGRO, [(.036, .0165), (.05, .0165), (.062, .0128), (.0665, .008), (.067, .004)], (0, Y), 28)
    torno('steel', 0xa6361f, [(.0665, .0034), (.0705, .003)], (0, Y), 12)
    cano('steel', 0x7e827d, [(.012, Y - .003, .012), (.024, Y - .008, .012), (.039, Y - .018, .014), (.05, Y - .029, .018)], .0046, 14, 4)
    m = torno_malla([(-.012, .004), (-.0095, .0072), (-.002, .0098), (.006, .0092), (.0115, .0055), (.0125, .001)], (0, 0), 20, 'x'); cerrar(m, 'polymer', NEGRO, giro=Matrix.Translation((.055, Y - .034, .02)) @ Matrix.Rotation(-.75, 4, 'Z') @ Matrix.Rotation(-.3, 4, 'Y'), simple=True, desgaste=False)
    # Cargador de una hilera, en el sistema del arma.
    for nd, n in (('std', 5), ('ext', 8)):
        nodo('mag/' + nd); L = -.004 - (n - 5) * .0135
        lado('metal', NEGRO, [(-.0475, .062), (-.1045, .062), (-.1055, L, .004), (-.0485, L, .004)], .029, .0025)
        for s in (-1, 1):
            for z in () if T.LITE else (-.066, -.086): lado('metal', 0x2a2d2b, [(z, .03), (z - .004, .03), (z - .0045, L + .008), (z - .0005, L + .008)], .0016, .0006, x=s * .0145)
        lado('polymer', A2, [(-.0435, L + .006, .002), (-.1095, L + .006, .002), (-.1105, L - .0095, .005), (-.0445, L - .0085, .005)], .0365, .003, vueltas=3)
        torno('steel', LATON, [(-.052, .0056), (-.0535, .0062), (-.0555, .0054), (-.086, .006), (-.0905, .0044), (-.0945, .0043)], (0, .0655), 14); torno('steel', COBRE, [(-.0945, .0042), (-.1, .003), (-.1075, .0006)], (0, .0655), 12)

# ---------- Alza y guion del riel ----------
def miras_riel():
    """Alza de anillo y guion protegido, abatibles, sobre el riel. El eje de puntería queda en y = .174."""
    for nd, z in (('front', -.387), ('rear', .026)):
        nodo(nd)
        frente('metal', NEGRO, [(-.0185, .1245, .002), (-.0185, .1345, .003), (-.013, .1415, .003), (.013, .1415, .003), (.0185, .1345, .003), (.0185, .1245, .002), (.0145, .1235), (-.0145, .1235)], z - .0165, z + .0165, .0014)
        pasador(ACERO, z + .008, .1285, .0032, .039); tapon(ACERO, z - .009, .1285, .0045, .018, .0045, 'steel', 12)
        torno('steel', FOSF, [(-.0165, .0045), (-.0155, .0055), (.0155, .0055), (.0165, .0045)], (.1425, z), 16, 'x')
        for s in (-1, 1):
            lado('metal', NEGRO, [(z - .0075, .139, .003), (z + .0075, .139, .003), (z + .006, .165, .003), (z + .002, .1815 if nd == 'front' else .1775, .003), (z - .004, .1815 if nd == 'front' else .1775, .003), (z - .0065, .163, .003)], .0032, .0009, x=s * (.0118 if nd == 'front' else .0138))
        if nd == 'front':
            torno('steel', NEGRO, [(.143, .0036), (.156, .0034), (.158, .0021), (.1735, .0019)], (0, z), 12, 'y')
            torno('polymer', 0xd5c695, [(z + .0019, .0011), (z + .0025, .0011)], (0, .1722), 10)
        else:
            cor = [c_cilindro('z', (0, .174), .0098, z - .02, z + .02, 40)]
            torno('metal', NEGRO, [(z - .003, .0128), (z - .002, .0138), (z + .002, .0138), (z + .003, .0128)], (0, .174), 40, cortes=cor)
            lado('metal', NEGRO, [(z - .003, .143), (z + .003, .143), (z + .003, .162, .001), (z - .003, .162, .001)], .0095, .0008)
            for s in (-1, 1): tapon(NEGRO, z, .1555, .0058, s * .0152, .005, 'metal', 16)

ARMAS = [('0', ar4), ('1', fal7), ('2', c9), ('3', p9), ('4', p45), ('7', al100), ('8', tp8), ('sight', miras_riel),
         ('10', lambda: familia_kr(False)), ('11', sg12), ('12', sb5), ('13', rs14), ('14', lambda: familia_kr(True)), ('15', p17), ('16', r357), ('17', pm9),
         ('comp', compensador), ('bipod', bipode)]

if __name__ == '__main__':
    sys.modules['armas'] = sys.modules['__main__']
    import equipo, accesorios
    ARMAS += equipo.MODELOS + accesorios.MODELOS  # lanzacohetes, cuchillo, granada y cohete
    bpy.ops.wm.read_factory_settings(use_empty=True)
    buf, tabla = bytearray(), []
    solo = sys.argv[1:]
    for nombre, f in ARMAS:
        if solo and nombre not in solo: continue
        t = []
        for lite in (False, True):
            T.LITE = lite; f(); t.append(exportar(buf, tabla, nombre + ('-' if lite else '')))
        print(nombre, 'triángulos:', *t)
    cab = json.dumps({'paleta': T.PALETA, 'tabla': tabla}, separators=(',', ':')).encode()
    cab += b' ' * (-len(cab) % 4)
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'modelos'); os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, 'armas.bin'), 'wb') as h: h.write(zlib.compress(struct.pack('<I', len(cab)) + cab + bytes(buf), 9))
    print('armas.bin', os.path.getsize(os.path.join(d, 'armas.bin')) // 1024, 'kB')
