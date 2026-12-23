# Grupo base: logística y fortificación. Ver liberation.py.
from liberation import *
OLIVA, OLIVA2, ARENA, ARENA2 = 0x6b7350, 0x535b3d, 0xb39c74, 0x957f5b
VERDE_RU, VERDE_RU2 = 0x656b4d, 0x51573f
NEGRO, HIERRO, ACERO, GRIS = 0x2b2b28, 0x5a5852, 0x9a9b95, 0x83857f
MAD, MAD2, MAD3 = 0xa88a62, 0x8a6e4c, 0xb89a70
HORM = 0xb8b2a4

# ---------- Piezas del grupo ----------
def bolsa(x, y, z, ry=0, col=None, L=.62, H=.175, W=.36, rx=0, rz=0, basta=False):
    """Bolsa de arena: panza llena, puntas fruncidas, un poco vencida."""
    col = col or uno((0xb7a27a, 0xa9946d, 0xc0ab84, 0x9d8b68)); n, t = ((6, (-1, -.78, .78, 1)) if basta else (7, (-1, -.86, -.3, .4, .88, 1)), (5, (-1, 0, 1)), (4, (-1, 1)))[E.niv]
    V, F = [], []; k1, k2 = an(.06), an(.06)
    for i, q in enumerate(t):
        s = (1 - abs(q) ** 3.2) ** .5 if abs(q) < 1 else (.5 if E.niv else .22)
        if E.niv == 2: s = .9
        for j in range(n): a = 2 * pi * (j + .5) / n; V.append((q * L / 2, H / 2 + H / 2 * s * math.copysign(abs(sin(a)) ** .7, sin(a)) * (1 + k1 * q), W / 2 * (.55 + .45 * s) * math.copysign(abs(cos(a)) ** .8, cos(a)) * (1 + k2 * q)))
        if i: b = (i - 1) * n; F += [(b + j, b + (j + 1) % n, b + n + (j + 1) % n, b + n + j) for j in range(n)]
    F += [tuple(range(n - 1, -1, -1)), tuple(range(len(V) - n, len(V)))]; me = bpy.data.meshes.new('b'); me.from_pydata(V, [], F); me.update()
    return cerrar(me, 'saco', col, giro=mov(x, y, z, ry, rx, rz), desgaste=False, liso=75)
def muro_bolsas(pts, filas, W=.36, H=.165, L=.6, basta=False):
    """Hiladas trabadas a lo largo de una línea [(x, z), …]. Dos bolsas de fondo abajo."""
    P = [Vector((a, 0, b)) for a, b in pts]; S = [0]
    for a, b in zip(P, P[1:]): S.append(S[-1] + (b - a).length)
    def en_(s):
        s = max(0, min(S[-1], s)); i = max(k for k in range(len(P) - 1) if S[k] <= s + 1e-9); d = P[i + 1] - P[i]; return P[i] + d * ((s - S[i]) / d.length), -math.atan2(d.z, d.x)
    if E.niv == 2:
        P = P[::2] + ([P[-1]] if len(P) % 2 == 0 else [])
        for a, b in zip(P, P[1:]): m = (a + b) / 2; d = b - a; bolsa(m.x, 0, m.z, -math.atan2(d.z, d.x), 0xaf9a73, d.length + .1, H * filas, W * 1.5)
        return
    n = max(1, round(S[-1] / L)); w = S[-1] / n
    for f in range(filas):
        c = f % 2; k = n - c if len(pts) == 2 else n
        for i in range(k + (2 if c and len(pts) == 2 else 0)):
            if c and len(pts) == 2 and i >= k: s, l = (w * .25, w * .5) if i == k else (S[-1] - w * .25, w * .5)
            else: s, l = (i + .5 + .5 * c) * w, w * 1.04
            if s > S[-1]: continue
            p, r = en_(s); q = Vector((sin(r), 0, cos(r)))
            for lado_ in ((-1, 1) if f < filas - 1 and E.niv == 0 and not basta else (0,)):
                o = p + q * lado_ * W * .42; bolsa(o.x + an(.012), f * H, o.z + an(.012), r + an(.05), None, l, H * 1.12, W * (1.05 if lado_ else 1.7), basta=basta)
def pallet(col=MAD):
    for x in (-.45, 0, .45) if E.niv == 0 else ():
        for z in (-.52, 0, .52): caja('wood', MAD2, (x, .072, z), (.12, .08, .13), b=0)
    if E.niv: caja('wood', MAD2, (0, .07, 0), (.96, .08, 1.1), b=0)
    for x in (-.45, 0, .45): caja('wood', MAD2, (x, .016, 0), (.1, .03, 1.18), b=.004)
    n = 7 if E.niv == 0 else 1
    for i in range(n): w = 1.18 / n; caja('wood', uno((col, MAD2, MAD3)), (0, .127, -.59 + w * (i + .5)), (1.0, .024, w - (.05 if n > 1 else 0)), (0, an(.01), 0), b=.004)
def cajon(w, h, d, col=MAD, x=0, y=0, z=0, ry=0, letras=None, marco=True, manija=True, b=0):
    """Cajón de madera con listones, esquinas de chapa y manijas de soga. Apoya en y."""
    with en(x, y, z, ry=ry):
        e = .022; caja('wood', col, (0, h / 2, 0), (w - 2 * e, h - .01, d - 2 * e), b=.004)
        if E.niv < 2 and marco:
            c2 = uno((MAD2, col))
            for s in (-1, 1):
                for q in (-1, 1):
                    caja('wood', c2, (q * (w / 2 - .045), h / 2, s * (d / 2 - e / 2)), (.09, h, e), b=b); caja('wood', c2, (s * (w / 2 - e / 2), h / 2, q * (d / 2 - .06)), (e, h, .07), b=b)
                if E.niv == 0:
                    for yy in (.045, h - .045): caja('wood', c2, (0, yy, s * (d / 2 - e / 2)), (w - .18, .07, e), b=b)
                    if manija: cano('cloth', 0xb7a27a, [(s * (w / 2 + .004), h * .66, -.1), (s * (w / 2 + .03), h * .52, -.06), (s * (w / 2 + .03), h * .52, .06), (s * (w / 2 + .004), h * .66, .1)], .011, 6, 2)
        if E.niv == 0:
            for s in (-1, 1):
                for q in (-1, 1): caja('rust', 0x6a5c4c, (s * (w / 2 - .012), h - .03, q * (d / 2 - .012)), (.05, .05, .05), b=0)
        if letras and E.niv < 2:
            for s in (0, pi): calco(letras, ((d / 2 + .003) * sin(s) * -1, h / 2, -(d / 2 + .003) * cos(s)), min(w * .72, h * 1.2), min(w * .72, h * 1.2) * .66, s, mat='calado')
def bidon_(x, z, y=0, col=OLIVA, acostado=False, marca_=True, r=.29, h=.88, mat='paint'):
    with en(x, y, z, rx=pi / 2 if acostado else 0):
        P = [(0, r - .012), (.0, r + .004), (.018, r + .006), (.03, r - .004)]
        for q in (.3, .6): P += [(h * q - .025, r - .004), (h * q, r + .009), (h * q + .025, r - .004)]
        P += [(h - .03, r - .004), (h - .018, r + .006), (h, r + .004), (h, r - .012), (h - .02, r - .02)]
        if E.niv: P = [(0, r), (h, r)]
        torno(mat, col, P, (0, 0), 24 if E.niv < 1 else 12, 'y')
        if E.niv == 0: torno('steel', HIERRO, [(h - .025, .036), (h - .004, .036), (h - .002, .03)], (r * .62, 0), 8, 'y'); torno('steel', HIERRO, [(h - .025, .018), (h - .006, .018)], (-r * .62, 0), 6, 'y')
        if E.niv == 0 and marca_:
            paño('tambor', lambda u, v: Vector((-(r + .0055) * sin((u - .5) * 1.5), h * (.93 - .36 * v) if 0 else h * .58 - (v - .5) * h * .24, -(r + .0055) * cos((u - .5) * 1.5))), 6, 1)

# ---------- Contenedores ----------
def _contenedor(abierto):
    W, H, L = 1.219, 2.591, 3.029
    with tinte():
        C = 0xffffff
        for s in (-1, 1):
            for z in (-1, 1): caja('paint', C, (s * (W - .06), H / 2, z * (L - .06)), (.12, H - .2, .12), b=.012)
            caja('paint', C, (s * (W - .035), .1, 0), (.07, .16, 2 * L - .2), b=.012); caja('paint', C, (s * (W - .035), H - .06, 0), (.07, .08, 2 * L - .2), b=.012)
            ondulada('paint', C, 2 * L - .22, H - .26, .27, .036, mov(s * (W - .052), .16, 0, ry=-s * pi / 2), True)
        for z in (-1, 1): caja('paint', C, (0, .1, z * (L - .05)), (2 * W - .2, .16, .1), b=.012); caja('paint', C, (0, H - .07, z * (L - .05)), (2 * W - .2, .12, .1), b=.012)
        ondulada('paint', C, 2 * W - .22, H - .26, .27, .036, mov(0, .16, L - .05, ry=pi), True)
        ondulada('paint', C, 2 * L - .2, 2 * W - .12, .3, .02, mov(-W + .06, H - .05, 0, ry=pi / 2, rx=pi / 2), True)
        for s in (-1, 1):
            a = -s * 1.85 if abierto else 0
            with en(s * (W - .1), 0, -L + .05, ry=a):
                x = -s * (W - .115) / 2 - s * .005; w = W - .125
                caja('paint', C, (x, H / 2 + .01, 0), (w, H - .36, .045), b=.01)
                for y in (.19, H - .19): caja('paint', C, (x, y, -.012), (w, .06, .06), b=.008)
                if E.niv == 0:
                    for i in range(4): caja('paint', C, (x, .52 + i * .52, -.028), (w - .16, .3, .02), b=.012)
                for q in (.24, .76): X = -s * w * q - s * .01; barra('steel', ACERO, (X, .14, -.06), (X, H - .14, -.06), .017, 8)
                if E.niv == 0:
                    for q in (.24, .76):
                        X = -s * w * q - s * .01
                        for y in (.2, .8, 1.75, H - .2): caja('steel', HIERRO, (X, y, -.05), (.09, .06, .035), b=.006)
                        caja('steel', ACERO, (X - s * .14, 1.12, -.075), (.32, .035, .014), (0, 0, s * .06), b=.004); caja('steel', HIERRO, (X - s * .28, 1.1, -.06), (.05, .09, .03), b=.005)
                    for i in range(4): barra('paint', C, (s * .02, .32 + i * .62, -.005), (s * .02, .5 + i * .62, -.005), .022, 8)
                if s > 0 and E.niv < 2: calco('contenedor', (x, 1.98, -.0415), .82, .55, mat='calado')
    caja('wood', 0x7d6a50, (0, .16, 0), (2 * W - .14, .03, 2 * L - .12), b=0)
    if E.niv < 2:
        for x in (-1, 1):
            for z in (-1, 1):
                for y in (.06, H - .06): caja('steel', HIERRO, (x * (W - .085), y, z * (L - .085)), (.178, .12, .178), b=.014)
                if E.niv == 0:
                    for y in (.06, H - .06): planta_ovalo(x * (W + .0045), y, z * (L - .085), True); planta_ovalo(x * (W - .085), y, z * (L + .0045), False)
        for s in (-1, 1): calco('contenedor', (s * (W + .002), 2.0, 1.9), .95, .63, -s * pi / 2, mat='calado')
        for s in (-1, 1): 
            for z in (-.9, .9): caja('steel', NEGRO, (s * (W - .03), .09, z), (.075, .1, .34), b=0)
def planta_ovalo(x, y, z, costado):
    P = redondear([(-.055, -.03, .029), (.055, -.03, .029), (.055, .03, .029), (-.055, .03, .029)]); M = mov(x, y, z, ry=pi / 2 if costado else 0)
    me = bpy.data.meshes.new('o'); me.from_pydata([M @ Vector((p.x, p.y, 0)) for p in P], [], [tuple(range(len(P)))]); me.update(); cerrar(me, 'goma', 0x161614, desgaste=False)
COL_CONT = [0x9c4a38, 0x4a6a80, 0x6d7350, 0x8a8c86, 0xa98a4e]
@prop('base', 'Contenedor marítimo', 'suministros', 40, color=COL_CONT, lejos=150)
def contenedor():
    _contenedor(False); c_caja((0, 1.295, 0), (2.44, 2.59, 6.06))
@prop('base', 'Contenedor abierto', 'suministros', 40, color=COL_CONT, lejos=150)
def contenedor_abierto():
    _contenedor(True)
    if E.niv < 2:
        for x, z, k in ((-.55, 2.3, 0), (.5, 2.35, 1), (-.5, 1.35, 2)): cajon(.9, .62, .7, (MAD, OLIVA2, MAD3)[k], x, .175, z, an(.08), manija=False)
        cajon(.8, .5, .62, MAD2, -.45, .795, 2.3, .1, manija=False)
    for s in (-1, 1): c_caja((s * 1.18, 1.295, 0), (.08, 2.59, 6.06)); c_caja((s * 1.42, 1.3, -3.55), (.1, 2.3, 1.12), -s * .28)
    c_caja((0, 1.295, 2.99), (2.44, 2.59, .08)); c_caja((0, 2.55, 0), (2.44, .08, 6.06)); c_caja((0, .09, 0), (2.44, .18, 6.06)); c_caja((0, .6, 2.1), (2.1, .9, 1.7), mat='madera', pen=True); punto('entrada', 0, .18, -3.4)

# ---------- Suministros ----------
@prop('base', 'Pallet con cajones', 'suministros', 15, vida=160, pen=True, mat='madera')
def pallet_cajones():
    pallet()
    y = .14
    for i, (x, z, w, h, d, k) in enumerate(((-.25, -.29, .48, .38, .56, 0), (.25, -.29, .48, .38, .56, 1), (-.25, .3, .48, .38, .56, 0), (.25, .3, .48, .38, .56, 0))): cajon(w, h, d, (MAD, MAD3)[k], x, y, z, an(.02), 'sum_us' if i == 1 else None, manija=False)
    for i, (x, z, k) in enumerate(((-.24, -.27, 1), (.26, -.28, 0), (.0, .31, 1))): cajon(.47 if i < 2 else .9, .36, .54, (OLIVA, MAD)[k], x, y + .38, z, an(.05), 'sum_us' if i == 2 else None, manija=False)
    if E.niv == 0:
        # Flejes de acero que abrazan toda la carga.
        for z in (-.3, .3):
            for a, b in (((-.505, .14, z), (-.505, .885, z)), ((-.505, .885, z), (.505, .885, z)), ((.505, .885, z), (.505, .14, z))): perfil_barra('steel', 0x6d6b64, a, b, .022, .006, pi / 2 if a[0] != b[0] else 0)
    c_caja((0, .45, 0), (1.02, .9, 1.2))
@prop('base', 'Caja de suministros americana', 'suministros', 10, vida=120, pen=True, mat='metal')
def caja_us():
    # Baúl rígido de transporte: esquinas reforzadas, costillas, broches y patines.
    P = redondear([(-.6, .06, .05), (.6, .06, .05), (.6, .44, .05), (-.6, .44, .05)]); caja('plastico', ARENA, (0, .27, 0), (1.18, .4, .78), b=.035, vueltas=2); caja('plastico', ARENA2, (0, .515, 0), (1.2, .1, .8), b=.03, vueltas=2)
    if E.niv < 2:
        for x in (-.42, -.14, .14, .42):
            for s in (-1, 1): caja('plastico', ARENA2, (x, .27, s * .392), (.06, .36, .03), b=.01)
            caja('plastico', ARENA, (x, .568, 0), (.07, .02, .66), b=.008)
        for z in (-.24, .24): caja('plastico', NEGRO, (0, .035, z), (1.0, .07, .1), b=.012)
    if E.niv == 0:
        for x in (-.28, .28):
            for s in (-1, 1): caja('steel', ACERO, (x, .47, s * .407), (.09, .12, .018), b=.004); caja('steel', HIERRO, (x, .485, s * .418), (.05, .05, .014), b=.004)
        for s in (-1, 1): cano('steel', HIERRO, [(s * .59, .34, -.13), (s * .635, .3, -.12), (s * .635, .3, .12), (s * .59, .34, .13)], .012, 6, 2); caja('goma', NEGRO, (s * .636, .3, 0), (.03, .03, .16), b=.008)
        for x in (-1, 1):
            for z in (-1, 1): caja('steel', HIERRO, (x * .572, .5, z * .372), (.08, .12, .08), b=.02)
    if E.niv < 2:
        for s in (0, pi): calco('sum_us', (0, .27, -.4095 * cos(s)), .4, .26, s, mat='calado')
        calco('sum_us', (0, .582, 0), .5, .33, rx=pi / 2, mat='calado')
    c_caja((0, .29, 0), (1.22, .58, .82))
@prop('base', 'Caja de suministros rusa', 'suministros', 10, vida=110, pen=True, mat='madera')
def caja_ru():
    # Cajón verde de munición apilado de a dos, con flejes, cierres y tacos.
    for k in range(2):
        with en(0, k * .36, (0, .02)[k], ry=(0, .03)[k]):
            caja('wood', VERDE_RU, (0, .185, 0), (1.2, .27, .56), b=.006); caja('wood', VERDE_RU, (0, .336, 0), (1.22, .035, .58), b=.006)
            for x in (-.44, .44):
                caja('wood', VERDE_RU2, (x, .025, 0), (.1, .05, .56), b=.006)
                if E.niv < 2:
                    for s in (-1, 1): caja('wood', VERDE_RU2, (x, .19, s * .29), (.1, .3, .025), b=.006)
                    caja('wood', VERDE_RU2, (x, .362, 0), (.1, .022, .56), b=.006)
            if E.niv == 0:
                for x in (-.2, .2): caja('steel', HIERRO, (x, .31, -.292), (.06, .11, .012), b=.003); barra('steel', ACERO, (x - .03, .3, -.302), (x + .03, .3, -.302), .008, 6); caja('steel', HIERRO, (x, .33, .292), (.09, .05, .01), b=.003)
                for s in (-1, 1): cano('cloth', 0xb7a27a, [(s * .6, .24, -.12), (s * .65, .17, -.08), (s * .65, .17, .08), (s * .6, .24, .12)], .012, 6, 2); caja('wood', VERDE_RU2, (s * .606, .25, 0), (.02, .06, .36), b=.005)
            if E.niv < 2: calco('sum_ru', (0, .185, -.2835), .4, .25, mat='calado'); calco('sum_ru', (0, .185, .2835), .4, .25, pi, mat='calado')
    c_caja((0, .37, 0), (1.24, .74, .6))
COL_BID = [0x6b7350, 0x4a6a80, 0x9c4a38, 0xb39c74]
@prop('base', 'Bidón de 200 litros', 'suministros', 6, vida=70, pen=True, color=COL_BID, lejos=40, nota='explota si lleva combustible')
def bidon():
    with tinte(): bidon_(0, 0, col=0xffffff)
    c_cil((0, 0, 0), .3, .88)
@prop('base', 'Batea con bidones', 'suministros', 25, vida=220, pen=True, nota='explota: cuatro bidones de combustible')
def batea_bidones():
    # Batea antiderrame de chapa con rejilla, cuatro bidones y una bomba de mano.
    frente('paint', 0xc09a3c, [(-.68, 0, .02), (.68, 0, .02), (.7, .26, .02), (.66, .27), (.64, .07), (-.64, .07), (-.66, .27), (-.7, .26, .02)], -.68, .68, .008, desgaste=True)
    for s in (-1, 1): caja('paint', 0xc09a3c, (0, .135, s * .675), (1.36, .26, .03), b=.008)
    for i in range(12 if E.niv == 0 else 1):
        if E.niv: caja('steel', GRIS, (0, .235, 0), (1.3, .02, 1.3), b=0)
        else: caja('steel', GRIS, (-.6 + i * .109, .235, 0), (.03, .03, 1.3), b=0)
    if E.niv == 0: calco('inflamable', (.42, .14, -.692), .2, .2, mat='calado'); calco('rayas', (-.3, .14, -.691), .6, .16)
    for i, (x, z, c) in enumerate(((-.31, -.31, OLIVA), (.31, -.31, OLIVA2), (-.31, .31, 0x4a6a80), (.31, .31, OLIVA))): 
        with en(x, .25, z, ry=(0, .5, 2.2, -2.6)[i]): bidon_(0, 0, 0, c)
    if E.niv < 2:
        barra('steel', ACERO, (.12, 1.12, -.31), (.12, 1.52, -.31), .02, 8); caja('paint', 0x9c4a38, (.12, 1.55, -.31), (.08, .16, .08), b=.015); cano('goma', NEGRO, [(.12, 1.52, -.35), (.12, 1.55, -.52), (.1, 1.2, -.66), (.05, .95, -.64)], .016, 7, 3); barra('steel', HIERRO, (.12, 1.56, -.31), (.36, 1.7, -.31), .012, 6)
    c_caja((0, .57, 0), (1.4, 1.14, 1.4))
@prop('base', 'Tanque de combustible sobre patines', 'suministros', 80, vida=400, lejos=140, nota='explota')
def tanque_combustible():
    C = 0xb0a27f; R_, L = .78, 1.75; y = 1.28
    P = [(-L - .16, .02), (-L - .15, R_ * .45), (-L - .08, R_ * .82), (-L, R_), (L, R_), (L + .08, R_ * .82), (L + .15, R_ * .45), (L + .16, .02)]
    if E.niv: P = [P[1], P[3], P[4], P[6]]
    torno('paint', C, P, (0, y), 32 if E.niv == 0 else 22, 'z')
    if E.niv < 2:
        for z in (-1.15, 0, 1.15): torno('paint', C, [(z - .04, R_ - .01), (z - .035, R_ + .018), (z + .035, R_ + .018), (z + .04, R_ - .01)], (0, y), 32, 'z')
    for s in (-1, 1):
        frente('paint', OLIVA2, [(s * .5 - .06, 0), (s * .5 + .06, 0), (s * .5 + .06, .03), (s * .5 + .015, .03), (s * .5 + .015, .15), (s * .5 + .06, .15), (s * .5 + .06, .18), (s * .5 - .06, .18), (s * .5 - .06, .15), (s * .5 - .015, .15), (s * .5 - .015, .03), (s * .5 - .06, .03)], -2.05, 2.05, 0)
        for q in (-1, 1): caja('paint', OLIVA2, (s * .5, .09, q * 2.02), (.14, .2, .05), b=.01); barra('steel', HIERRO, (s * .5, .09, q * 2.05), (s * .5, .09, q * 2.12), .05, 10)
    for z in (-1.15, 1.15):
        caja('paint', OLIVA2, (0, .2, z), (1.15, .1, .12), b=.01)
        lado_ = [(-.62, .22), (.62, .22), (.66, y - .3)] + [(R_ * 1.01 * cos(a), y + R_ * 1.01 * sin(a)) for a in np.linspace(-.4, -pi + .4, 3 if E.niv else 9)] + [(-.66, y - .3)]
        frente('paint', OLIVA2, lado_, z - .05, z + .05, .006)
    # Boca de hombre, venteo, escalera y caja de despacho con manguera.
    torno('paint', C, [(y + R_ - .06, .26), (y + R_ + .1, .26), (y + R_ + .1, .31), (y + R_ + .14, .31), (y + R_ + .17, .27)], (0, -.5), 20, 'y'); cano('steel', ACERO, [(0, y + R_ - .02, .6), (0, y + R_ + .3, .6), (0, y + R_ + .38, .68), (0, y + R_ + .3, .76)], .025, 8, 3)
    if E.niv == 0:
        for i in range(8): a = i * pi / 4; barra('steel', HIERRO, (.285 * cos(a), y + R_ + .1, -.5 + .285 * sin(a)), (.285 * cos(a), y + R_ + .165, -.5 + .285 * sin(a)), .014, 6)
        for i in range(6): barra('steel', ACERO, (-.95, .35 + i * .3, -.16), (-.95, .35 + i * .3, .2), .011, 6)
    if E.niv < 2:
        for z in (-.16, .2): cano('steel', ACERO, [(-.95, .1, z), (-.95, 1.9, z), (-.72, 2.12, z), (-.3, 2.12, z)], .017, 7, 2)
    caja('paint', OLIVA, (0, .85, -2.03), (.62, .72, .3), b=.02)
    if E.niv < 2:
        calco('visor', (0, 1.06, -2.183), .34, .17); calco('inflamable', (0, 1.32, -1.99), .3, .3, mat='calado')
        cano('goma', NEGRO, [(.31, .95, -2.05), (.46, .95, -2.08), (.5, .6, -2.12), (.36, .3, -2.16), (.1, .32, -2.2), (-.1, .6, -2.2)], .02, 8, 4); caja('steel', HIERRO, (-.12, .66, -2.21), (.05, .16, .06), (.3, 0, .3), b=.01)
        calco('tambor', (R_ + .02, y, 0), .7, .7, -pi / 2, mat='calado'); calco('tambor', (-R_ - .02, y, 0), .7, .7, pi / 2, mat='calado')
    c_caja((0, y, 0), (1.5, 1.5, 3.8)); c_caja((0, .25, 0), (1.2, .5, 4.1)); c_caja((0, .85, -2.03), (.64, .74, .32)); punto('surtidor', -.12, .66, -2.4)

# ---------- Energía y luz ----------
@prop('base', 'Generador', 'energia', 45, vida=260)
def generador():
    caja('paint', OLIVA, (0, .74, 0), (1.0, .98, 1.86), b=.045, vueltas=2)
    caja('paint', OLIVA2, (0, 1.245, 0), (1.04, .05, 1.9), b=.018)
    for s in (-1, 1): caja('paint', NEGRO, (s * .38, .13, 0), (.12, .16, 2.1), b=.02)
    for z in (-.7, .7): caja('paint', NEGRO, (0, .17, z), (.8, .1, .12), b=0)
    if E.niv < 2:
        for s in (-1, 1):
            calco('rejilla', (s * .5035, .78, .42), .72, .42, -s * pi / 2); calco('chapa_datos', (s * .5035, 1.08, -.55), .26, .13, -s * pi / 2)
            caja('paint', OLIVA, (s * .502, .72, -.42), (.02, .72, .74), b=.008)
        calco('ventilador', (0, .74, .9345), .74, .74, pi); caja('paint', NEGRO, (.0, .84, -.935), (.7, .5, .025), b=.006); calco('radio', (0, .84, -.949), .62, .41)
        # Escape, gancho de izaje, tapa de carga y tomas.
        cano('burnt', 0x6a5a4e, [(.3, 1.24, .55), (.3, 1.52, .55), (.3, 1.62, .63)], .035, 10, 4); torno('burnt', 0x6a5a4e, [(1.28, .04), (1.31, .065), (1.5, .065), (1.52, .04)], (.3, .55), 12, 'y'); cano('steel', ACERO, [(-.12, 1.26, 0), (-.09, 1.38, 0), (.09, 1.38, 0), (.12, 1.26, 0)], .018, 7, 3); torno('steel', NEGRO, [(1.26, .05), (1.3, .05), (1.31, .04)], (-.32, -.6), 12, 'y')
    if E.niv == 0:
        for s in (-1, 1): caja('steel', ACERO, (s * .516, .72, -.12), (.018, .14, .04), b=.005)
        for i in range(3): torno('paint', (0xb04a38, 0x4a6a80, 0xc09a3c)[i], [(-.97, .034), (-.93, .04)], (-.2 + i * .2, .47), 10, 'z')
        cano('goma', NEGRO, [(-.2, .47, -.96), (-.24, .3, -1.1), (-.5, .04, -1.25), (-.95, .025, -1.05), (-1.05, .025, -.5)], .02, 7, 4); calco('peligro', (.4, .46, -.932), .16, .16, mat='calado')
    c_caja((0, .64, 0), (1.04, 1.28, 2.1))
@prop('base', 'Torre de iluminación', 'energia', 50, vida=180, lejos=170)
def torre_luz():
    # Remolque con motor, mástil telescópico y cuatro reflectores.
    caja('paint', 0xc4a24c, (0, .72, .1), (.92, .62, 1.3), b=.05, vueltas=2); caja('paint', NEGRO, (0, .4, .1), (.8, .06, 1.7), b=.01)
    for s in (-1, 1):
        rueda(.29, .17, s * .6, .29, .25); lado('paint', NEGRO, banda([(.62, .36), (.52, .6), (.25, .68), (-.02, .6), (-.12, .36)], .02, 3), .22, .003, x=s * .6)
        for z in (-.72, .9): perfil_barra('paint', 0xc4a24c, (s * .3, .42, z), (s * 1.05, .42, z), .06, .06); barra('steel', ACERO, (s * 1.05, .03, z), (s * 1.05, .72, z), .022, 8); caja('steel', HIERRO, (s * 1.05, .015, z), (.18, .03, .18), b=.005)
    perfil_barra('paint', NEGRO, (0, .4, -.6), (0, .4, -1.5), .08, .08); torno('steel', HIERRO, [(-1.6, .04), (-1.5, .05)], (0, .4), 10, 'z')
    for k, (y0, y1, w) in enumerate(((.42, 2.5, .13), (2.3, 4.5, .1), (4.3, 6.3, .07))):
        with clave(): perfil_barra('steel', GRIS, (0, y0, -.68), (0, y1, -.68), w, w)
    if E.niv < 2:
        for y in (2.5, 4.5): caja('steel', HIERRO, (0, y, -.68), (.18, .1, .18), b=.012)
        for s in (-1, 1): calco('rejilla', (s * .4635, .74, .3), .7, .35, -s * pi / 2)
        calco('radio', (0, .8, .7535), .4, .27, pi); cano('goma', NEGRO, [(.08, 1.0, -.6), (.13, 1.4, -.62), (.06, 1.9, -.6), (.12, 2.6, -.62), (.05, 3.4, -.62), (.1, 4.4, -.63), (.04, 6.2, -.65)], .014, 6, 3)
    perfil_barra('steel', GRIS, (-.85, 6.32, -.68), (.85, 6.32, -.68), .07, .07)
    for i in range(4):
        x = -.72 + i * .48
        with en(x, 6.52, -.74, rx=.42, ry=(-.25, -.08, .08, .25)[i]):
            if E.niv < 2: caja('paint', NEGRO, (0, 0, .05), (.4, .3, .12), b=.03)
            with clave(): caja('glow', 0xfff0cc, (0, 0, -.018), (.34, .24, .02), b=0)
            if E.niv == 0:
                for q in range(4): caja('steel', HIERRO, (0, -.09 + q * .06, .115), (.34, .012, .03), b=0)
                for s in (-1, 1): perfil_barra('steel', HIERRO, (s * .215, 0, .05), (s * .215, -.2, .08), .012, .03)
        punto('luz', x, 6.5, -.78)
    c_caja((0, .7, .1), (1.3, .76, 1.4)); c_cil((0, 0, -.68), .1, 6.3)

# ---------- Carpas y redes ----------
def _tirante(a, b): barra('cloth', 0xc9b994, a, b, .008, 4, tapas=False); d = (Vector(b) - Vector(a)); caja('steel', HIERRO, (b[0], b[1] + .05, b[2]), (.02, .22, .02), (0, 0, .3 if d.x > 0 else -.3), b=0)
@prop('base', 'Carpa militar grande', 'refugio', 120, vida=300, pen=True, mat='tela', lejos=170, nota='reaparición; hacia adentro se entra por las dos puntas')
def carpa_grande():
    W, L, HP, HL = 2.75, 4.6, 3.2, 1.75; C, C2 = 0x7f7d62, 0x716f57
    comba = lambda u, v: -.1 * sin(pi * v) * (.55 + .45 * abs(cos(u * pi * 3))) - .035 * abs(sin(u * pi * 3)) * (1 - v)
    for s in (-1, 1):
        tela('lona', C, lambda u, v: Vector((s * v * (W + .18), HP - (HP - HL) * v * 1.06 + comba(u, v), -L - .1 + u * (2 * L + .2))), 24, 8)
        tela('lona', C2, lambda u, v: Vector((s * (W + .07 * v + .03 * sin(u * 50) * v), HL - .02 - v * (HL - .02), -L + u * 2 * L)), 40, 4)
        # Ventanas: tejido mosquitero oscuro con la solapa enrollada arriba.
        for z in (-3.1, -1.05, 1.05, 3.1):
            caja('goma', 0x3a3c33, (s * (W + .05), 1.05, z), (.02, .52, .8), (0, 0, s * .035), b=0)
            if E.niv < 2: barra('lona', C, (s * (W + .06), 1.4, z - .46), (s * (W + .06), 1.4, z + .46), .055, 8)
            if E.niv == 0:
                for q in (-.2, .2): perfil_barra('lona', C, (s * (W + .07), .8, z + q), (s * (W + .06), 1.3, z + q), .03, .012)
        for z in np.linspace(-L, L, 4): _tirante((s * (W + .12), HL - .05, z), (s * (W + 1.25), 0, z)); barra('wood', MAD2, (s * (W - .06), 0, z), (s * (W - .06), HL, z), .03, 7)
        # Frentes con la puerta abierta y las hojas recogidas.
        for q in (-1, 1):
          with clave():
            tela('lona', C2, lambda u, v: Vector((s * (.72 + u * (W - .7)) + .02 * sin(v * 9), v * (HP - (HP - HL) * (.72 + u * (W - .7)) / W), q * (L - .02 + .04 * sin(u * 22)))), 12, 5)
            barra('lona', C, (s * .74, .25, q * (L + .03)), (s * .66, 2.35, q * (L + .03)), .085, 8, .06)
    for q in (-1, 1): tela('lona', C2, lambda u, v: Vector(((u - .5) * 1.5, 2.28 + v * (HP - (HP - HL) * abs(u - .5) * 1.5 / W - 2.28), q * (L - .02))), 4, 2)
    for z in (-L + .05, -L / 3, L / 3, L - .05): barra('wood', MAD, (0, 0, z), (0, HP, z), .04, 8)
    barra('wood', MAD, (0, HP - .05, -L), (0, HP - .05, L), .035, 7)
    if E.niv < 2: torno('steel', ACERO, [(2.4, .07), (3.7, .07), (3.72, .12), (3.8, .03)], (1.1, 2.2), 12, 'y'); torno('steel', HIERRO, [(2.56, .2), (2.72, .19)], (1.1, 2.2), 12, 'y'); caja('lona', 0x8d8468, (0, .012, 0), (2 * W - .1, .02, 2 * L - .1), b=0)
    for s in (-1, 1):
        c_caja((s * W, HL / 2, 0), (.08, HL, 2 * L)); c_caja((s * W * .5, 2.42, 0), (W, .1, 2 * L), nota) if 0 else None
        for q in (-1, 1): c_caja((s * (W + .72) / 2, HL * .55, q * L), (W - .72, HL * 1.1, .08))
    c_cil((0, 0, -L / 3), .05, HP, 'madera', False); c_cil((0, 0, L / 3), .05, HP, 'madera', False); c_caja((0, HL + .75, 0), (2 * W, 1.4, 2 * L)); punto('entrada', 0, 0, -L - .5); punto('entrada', 0, 0, L + .5, pi)
@prop('base', 'Carpa chica', 'refugio', 25, vida=80, pen=True, mat='tela', lejos=70)
def carpa_chica():
    W, L, H = 1.05, 1.3, 1.35
    for s in (-1, 1):
        paño('camo', lambda u, v: Vector((s * (v * W), H * (1 - v) - .07 * sin(pi * v) + .02, -L + u * 2 * L)), 12, 6, 'calco', 2, 1)
        paño('camo', lambda u, v: Vector((s * W * (v * (.35 + .65 * u)), (H - .02) * (1 - v * 1.0) * 1, -L - .02 - .5 * u * (1 - v * .2))) if 0 else Vector((s * (.03 + v * W * .97), H * (1 - v) - .02, L - .01 + .02 * sin(v * 12) * u)), 2, 5, 'calco') if 0 else None
        # Puerta: una hoja cerrada y la otra corrida.
        a = 1. if s > 0 else .42
        tela('lona', 0x6e7350, lambda u, v: Vector((s * W * (1 - u * a), v * H * (u * a) * .985, -L + .015 * sin(u * 14))), 6, 4); tela('lona', 0x6e7350, lambda u, v: Vector((s * W * (1 - u), v * H * u * .985, L + .012 * sin(u * 14))), 6, 4)
        for z in (-L, 0, L): _tirante((s * W * .8, H * .2, z), (s * (W + .55), 0, z * 1.05))
    if E.niv < 2: barra('lona', 0x7b8059, (-.62, .05, -L - .03), (-.06, 1.2, -L - .03), .05, 7, .03); caja('lona', 0x5c5f48, (0, .02, 0), (1.9, .03, 2.5), b=0); barra('lona', OLIVA2, (.45, .14, -.6), (.45, .14, .9), .16, 10); barra('lona', 0x8d7f60, (.2, .14, -.95), (.7, .14, -.95), .12, 10)
    for z in (-L - .02, L + .02): barra('wood', MAD, (0, 0, z), (0, H + .06, z), .02, 6); _tirante((0, H, z), (0, 0, z * 1.75))
    c_caja((0, .35, 0), (1.7, .7, 2.6)); c_caja((0, .95, 0), (.7, .6, 2.6))
@prop('base', 'Red de camuflaje', 'refugio', 30, vida=60, pen=True, mat='tela', lejos=110)
def red_camuflaje():
    A = 3.6; P = [(-3.1, -3.1, 2.5), (3.1, -3.1, 2.45), (-3.1, 3.1, 2.4), (3.1, 3.1, 2.55), (0, 0, 3.15), (0, -3.2, 2.7), (0, 3.2, 2.65), (-3.2, 0, 2.7), (3.2, 0, 2.6)]
    def alto(x, z):
        w = [1 / (((x - a) ** 2 + (z - b) ** 2) + .12) for a, b, _ in P]; d = min(math.hypot(x - a, z - b) for a, b, _ in P); b = max(0, max(abs(x), abs(z)) - 3.15); return sum(k * p[2] for k, p in zip(w, P)) / sum(w) - .32 * min(1, d / 1.5) - b * 1.6
    paño('red', lambda u, v: (lambda x, z: Vector((x, alto(x, z), z)))((u - .5) * 2 * A, (v - .5) * 2 * A), 18, 18, 'calado', 3, 3)
    for x, z, h in P: barra('wood', MAD2, (x, 0, z), (x + an(.04), h - .02, z), .03, 7); torno('plastico', NEGRO, [(h - .03, .16), (h, .15)], (x, z), 8, 'y') if E.niv == 0 else None
    for x, z in ((-3.1, -3.1), (3.1, -3.1), (-3.1, 3.1), (3.1, 3.1)): _tirante((x, 2.4, z), (x * 1.42, 0, z * 1.42))
    for x, z, h in P: c_cil((x, 0, z), .04, h, 'madera', False)
    c_caja((0, 2.55, 0), (6.6, .4, 6.6))

# ---------- Fortificación ----------
def _hesco(nx, x0=0, z0=0, a=1.07, h=1.37, ry=0, tapa0=True, tapa1=True):
    """Hilera de celdas de malla con geotextil, llenas de tierra."""
    C = 0xb5a482
    with en(x0, 0, z0, ry=ry):
        for i in range(nx):
            x = (i - (nx - 1) / 2) * a; g = lambda u, v: .06 * sin(pi * u) * sin(pi * min(1, v * 1.15)) + .012 * sin(u * 17 + v * 11 + i)
            caras = [(0, 0), (pi, 0)] + ([(pi / 2, 0)] if i == 0 and tapa0 else []) + ([(-pi / 2, 0)] if i == nx - 1 and tapa1 else [])
            for r, _ in caras:
                M = mov(x, 0, 0, ry=r); f = lambda u, v, e=0: M @ Vector(((.5 - u) * a, h * (1 - v), -a / 2 - g(u, 1 - v) - e))
                tela('lona', uno((C, 0xab9a78, 0xbdac8a)), f, 7, 7)
                if E.niv < 2: paño('malla', lambda u, v: f(u, v, .008), 4, 6, 'calado', 1, 3)
            with clave(): tela('clay', 0x9a7f5c, lambda u, v: Vector((x + (u - .5) * a, h - .07 + .15 * sin(pi * u) * sin(pi * v) + .03 * sin(u * 13 + i * 3) * sin(v * 11), (v - .5) * a)), 6, 6)
            if E.niv == 0:
                for _ in range(3): piedra(0x9c8a6c, (x + an(.35), h + .06, an(.35)), (az(.08, .2), az(.06, .1), az(.08, .16)), s=1)
        if E.niv < 2:
            for i in range(nx + 1):
                for s in (-1, 1): x = (i - nx / 2) * a; cano('steel', 0x9a9686, [(x + .022 * cos(t), .0 + h * t / 33, s * (a / 2 + .01) + .022 * sin(t)) for t in np.linspace(0, 33, 34 if E.niv == 0 else 2)], .006, 3, 1)
@prop('base', 'Bastión HESCO recto', 'fortificacion', 30, mat='tierra', vida=2500, lejos=80)
def hesco_recto():
    _hesco(3); c_caja((0, .68, 0), (3.25, 1.4, 1.12))
@prop('base', 'Bastión HESCO esquina', 'fortificacion', 30, mat='tierra', vida=2500, lejos=70, nota='empalma con el recto por x+ y por z+')
def hesco_esquina():
    _hesco(2, .535, 0); _hesco(1, 0, 1.07, ry=pi / 2, tapa1=False); c_caja((.535, .68, 0), (2.18, 1.4, 1.12)); c_caja((0, .68, 1.07), (1.12, 1.4, 1.1))
@prop('base', 'Bolsas de arena, recto', 'fortificacion', 10, mat='tierra', vida=900, lejos=60)
def bolsas_recto():
    muro_bolsas([(-1.2, 0), (1.2, 0)], 6); c_caja((0, .5, 0), (2.4, 1.0, .64))
@prop('base', 'Bolsas de arena, curva', 'fortificacion', 10, mat='tierra', vida=900, lejos=80)
def bolsas_curva():
    R_ = 1.5; muro_bolsas([(R_ * sin(a), R_ - R_ * cos(a) - .4) for a in np.linspace(-.8, .8, 5)], 6)
    for a in (-.56, 0, .56): c_caja((R_ * sin(a), .5, R_ - R_ * cos(a) - .4), (.95, 1.0, .64), -a)
@prop('base', 'Nido de ametralladora', 'fortificacion', 45, mat='tierra', vida=1600, lejos=160, nota='el punto arma es donde va la ametralladora')
def nido_ametralladora():
    R_ = 1.55; p = lambda a: (R_ * sin(a), .55 - R_ * cos(a))
    muro_bolsas([p(a) for a in np.linspace(-2.1, 2.1, 10)], 5, basta=True)
    # Dos hiladas más a los costados de la tronera y techo de troncos con bolsas.
    with en(0, 5 * .165, 0):
        for s in (-1, 1): muro_bolsas([p(s * a) for a in np.linspace(.42, 2.05, 6)], 3, basta=True)
    for x, z in ((-1.35, -.55), (1.35, -.55), (-1.45, 1.35), (1.45, 1.35)):
        with clave(): barra('corteza', 0x8f7657, (x, 0, z), (x, 1.98, z), .085, 9)
    for z in (-.62, 1.4): barra('corteza', 0x8f7657, (-1.85, 2.02, z), (1.85, 2.02, z), .09, 9)
    n = 13 if E.niv < 2 else 1
    for i in range(n):
        if E.niv == 2: caja('wood', 0x8f7657, (0, 2.17, .4), (3.4, .16, 2.7), b=0)
        else: x = -1.62 + i * .27; barra('corteza', uno((0x8f7657, 0x7f684b, 0x9c8262)), (x, 2.18, -1.0 + an(.08)), (x + an(.04), 2.18, 1.8 + an(.1)), .1 + an(.015), 7)
    if E.niv < 2: tela('lona', OLIVA2, lambda u, v: Vector(((u - .5) * 3.3, 2.3 + .02 * sin(u * 20) - .06 * (abs(v - .5) > .45), -.92 + v * 2.6)), 8, 4)
    for z in (-.75, .1, .95, 1.6) if E.niv < 2 else (): 
        for i in range(5): bolsa(-1.3 + i * .65 + an(.03), 2.3, z, an(.12), basta=True)
    if E.niv == 2: caja('saco', 0xaf9a73, (0, 2.32, .4), (3.2, .16, 2.5), b=0)
    for x in (-1, 1): c_caja((x * 1.42, .66, .3), (.62, 1.32, 1.9)); c_caja((x * 1.0, .66, -.75), (.95, 1.32, .62), x * .72); c_caja((x * .95, .66, 1.45), (.7, 1.32, .55), -x * .6)
    c_caja((0, .42, -1.0), (1.3, .84, .62)); c_caja((0, 2.22, .4), (3.4, .4, 2.9)); punto('arma', 0, .86, -.95); punto('entrada', 0, 0, 1.9, pi)
@prop('base', 'Torre de vigilancia', 'fortificacion', 90, vida=900, mat='madera', lejos=230, nota='escalera atrás; piso a 4,2 m')
def torre_vigilancia():
    H, A, B = 4.2, 1.2, 1.55; pata = lambda s, q, y: (s * (B - (B - A) * y / H), y, q * (B - (B - A) * y / H))
    for s in (-1, 1):
        for q in (-1, 1):
            with clave(): perfil_barra('wood', MAD2, pata(s, q, 0), pata(s, q, H), .16, .16)
            perfil_barra('wood', MAD2, (s * A, H, q * A), (s * A, H + 2.3, q * A), .12, .12); caja('hormigon', HORM, (s * B, .06, q * B), (.4, .16, .4), b=.02)
    for k, (y0, y1) in enumerate(((.25, 2.1), (2.1, 4.0))):
        for s in (-1, 1):
            for a, b in ((0, 1), (1, 0)):
                f = lambda t, y: pata(1 if t else -1, s, y); g = lambda t, y: pata(s, 1 if t else -1, y)
                if E.niv < 2 or (a + k) % 2: perfil_barra('wood', MAD, f(a, y0), f(b, y1), .1, .035); perfil_barra('wood', MAD, g(a, y0), g(b, y1), .1, .035)
            perfil_barra('wood', MAD2, f(0, y1), f(1, y1), .12, .06); perfil_barra('wood', MAD2, g(0, y1), g(1, y1), .12, .06)
    for i in range(13 if E.niv == 0 else 1):
        w = 2.9 / (13 if E.niv == 0 else 1); x = -1.45 + w * (i + .5)
        if abs(x) < .4 and E.niv == 0: caja('wood', uno((MAD, MAD2, MAD3)), (x, H + .05, -.4), (w - .012, .05, 2.1), b=.005)
        else: caja('wood', uno((MAD, MAD2, MAD3)), (x, H + .05, 0), (w - .012, .05, 2.9), b=.005)
    # Baranda de tablones por fuera y bolsas de arena por dentro.
    for r in range(4):
        with en(ry=r * pi / 2):
            if E.niv == 2: caja('wood', MAD, (0, H + .57, -1.3), (2.7, .95, .035), b=0); continue
            for y in (H + .2, H + .45, H + .7, H + .95):
                if r == 2 and E.niv < 2: [caja('wood', uno((MAD, MAD2)), (s * .92, y, -1.3), (1.05, .2, .035), b=.006) for s in (-1, 1)]
                else: caja('wood', uno((MAD, MAD2)), (0, y, -1.3), (2.7, .2, .035), b=.006)
            if r != 2 and E.niv < 2:
                for f in range(5): [bolsa(-.88 + i * .58 + (.14 if f % 2 else 0), H + .08 + f * .165, -1.1, an(.05), None, .6, .185, .3, basta=True) for i in range(4 if f % 2 == 0 else 3)]
    # Techo a un agua de chapa, reflector y escalera.
    for x in (-1.2, 1.2): perfil_barra('wood', MAD2, (x, H + 2.42, -1.75), (x, H + 2.14, 1.75), .1, .08)
    ondulada('oxida', 0x8c8a84, 3.3, 3.7, .11, .03, mov(0, H + 2.5, -1.85, rx=pi / 2 + .08))
    if E.niv < 2:
        for s in (-1, 1): perfil_barra('wood', MAD2, (s * .24, 0, 2.35), (s * .24, H + 1.0, 1.36), .07, .05)
        for i in range(13): y = .3 + i * .34; z = 2.35 - .99 * y / (H + 1); barra('wood', MAD3, (-.26, y, z), (.26, y, z), .02, 6)
        with en(.95, H + 1.32, -1.35, rx=.2): torno('paint', OLIVA2, [(-.18, .16), (-.16, .19), (0, .17), (.12, .08)], (0, 0), 14, 'z'); torno('glow', 0xfff0cc, [(-.165, .15), (-.16, .15)], (0, 0), 12, 'z')
        punto('luz', .95, H + 1.32, -1.6)
    for s in (-1, 1):
        for q in (-1, 1): c_caja((s * 1.38, H / 2, q * 1.38), (.3, H, .3)); c_caja((s * A, H + 1.2, q * A), (.12, 2.3, .12))
    c_caja((0, H + .02, -.35), (2.9, .12, 2.2)); 
    for s in (-1, 1): c_caja((s * .95, H + .02, 1.1), (1.0, .12, .7)); c_caja((s * 1.2, H + .55, 0), (.4, 1.0, 2.7), mat='tierra'); c_caja((s * .92, H + .55, 1.3), (1.05, 1.0, .06), pen=True)
    c_caja((0, H + .55, -1.2), (2.7, 1.0, .4), mat='tierra'); c_caja((0, H + 2.35, 0), (3.3, .4, 3.7), mat='metal', pen=True); punto('escalera', 0, 0, 2.45, pi); punto('piso', 0, H + .08, 0)
@prop('base', 'Barrera de hormigón', 'fortificacion', 20, mat='hormigon', vida=3000, lejos=40)
def barrera_hormigon():
    P = [(-.31, 0, .02), (.31, 0, .02), (.31, .08, .02), (.16, .32, .05), (.1, .86, .03), (-.1, .86, .03), (-.16, .32, .05), (-.31, .08, .02)]
    frente('hormigon', HORM, P, -1.5, 1.5, .018, cortes=[] if E.niv else [c_lado([(z - .2, -.1), (z + .2, -.1), (z + .2, .07, .03), (z - .2, .07, .03)], -.5, .5) for z in (-.8, .8)])
    if E.niv < 2:
        for z in (-1.52, 1.52): cano('rust', 0x7a5a44, [(0, .72, z * .98), (0, .7, z * 1.035), (0, .62, z * 1.035), (0, .6, z * .98)], .012, 6, 2)
        for z in (-.75, .75): cano('rust', 0x7a5a44, [(-.05, .85, z), (-.04, .93, z), (.04, .93, z), (.05, .85, z)], .012, 6, 2)
        calco('rayas', (.1325, .6, 0), 1.6, .26, -pi / 2, rx=.105); calco('rayas', (-.1325, .6, 0), 1.6, .26, pi / 2, rx=.105)
    c_caja((0, .43, 0), (.32, .86, 3.0)); c_caja((0, .11, 0), (.6, .22, 3.0))
@prop('base', 'Erizo antitanque', 'fortificacion', 12, vida=2000, lejos=36)
def erizo():
    P = [(-.09, -.09), (.09, -.09), (.09, -.07), (.012, -.06), (.012, .06), (.09, .07), (.09, .09), (-.09, .09), (-.09, .07), (-.012, .06), (-.012, -.06), (-.09, -.07)]
    for a, b in (((-.82, 0, -.6), (.78, 1.36, .52)), ((.86, 0, -.5), (-.74, 1.36, .55)), ((-.05, 0, 1.0), (.06, 1.42, -.82))):
        a, b = Vector(a), Vector(b); d = b - a; cerrar(malla([Vector(p) for p in (P if E.niv == 0 else P[:2] + P[6:8] if E.niv == 2 else P)], 0, d.length, 'z'), 'rust', 0x6f5a4c, .005, giro=Matrix.Translation(a) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    caja('rust', 0x7a5a44, (0, .68, .02), (.4, .34, .03), (.2, .3, .6)); caja('rust', 0x7a5a44, (.02, .7, -.06), (.34, .3, .03), (-.5, -.6, .2)); bulones(HIERRO, [(-.1, .66, .04), (.1, .74, .06), (0, .58, .02)], .02, .05)
    c_caja((0, .4, 0), (1.1, .8, 1.0)); c_caja((0, 1.0, 0), (.9, .5, .7))
@prop('base', 'Alambre de púas concertina', 'fortificacion', 8, vida=150, pen=True, lejos=10, nota='frena y lastima al que lo cruza; tramo de 3 m')
def concertina():
    if E.niv == 0:
        for (z, y, r, f) in ((-.3, .42, .4, 0), (.32, .41, .4, 1.3), (0, 1.02, .38, .6)):
            n = 9; c = [(-1.5 + 3 * i / (n * 9), y + r * sin(i / 9 * 2 * pi + f) * (1 + .05 * sin(i * .7)), z + r * cos(i / 9 * 2 * pi + f)) for i in range(n * 9 + 1)]
            cano('steel', 0xb0afa8, c, .0065, 3, 1)
            for i in range(0, n * 9): p = Vector(c[i]); d = (Vector(c[i + 1]) - p).normalized(); u = d.cross(Vector((an(), an(), an()))).normalized(); libre('steel', 0xc4c3bb, [p - d * .028 - u * .014, p + d * .0, p + d * .028 - u * .014, p - d * .028 + u * .014, p + d * .028 + u * .014], [(0, 1, 3), (2, 1, 4)])
    else:
        for z, y, h in ((-.3, .42, .86), (.32, .42, .86), (0, 1.0, .8)): calco('concertina', (0, y, z), 3.0, h, mat='calado')
        for x in (-.75, .75): calco('concertina', (x, .42, 0), 1.4, .84, pi / 2, mat='calado', corte=(0, 0, .5, 1))
    for x in (-1.45, 0, 1.45): barra('rust', 0x7a5a44, (x, 0, 0), (x, 1.5, 0), .018, 5)
    if E.niv < 2:
        for y in (.75, 1.38): cano('steel', 0xb0afa8, [(-1.5, y, 0), (-.7, y - .03, 0), (0, y, 0), (.7, y - .03, 0), (1.5, y, 0)], .005, 3, 1)
    c_caja((0, .7, 0), (3.0, 1.4, 1.2))

# ---------- Entrada y mando ----------
@prop('base', 'Garita con barrera', 'entrada', 40, vida=500, lejos=160, nota='el brazo es otro objeto (barrera_brazo) y gira en z sobre el punto eje')
def garita():
    P1, P2 = 0x8d9472, 0x767d5c; W, D, H = .85, .85, 2.35
    caja('hormigon', HORM, (0, .06, 0), (2.1, .12, 2.1), b=.02)
    for s in (-1, 1):
        for q in (-1, 1): perfil_barra('paint', P2, (s * W, .12, q * D), (s * W, H, q * D), .09, .09)
        ondulada('paint', P1, 2 * D - .08, .95, .12, .018, mov(s * W, .12, 0, ry=pi / 2), True); caja('paint', P2, (s * W, 1.09, 0), (.1, .05, 2 * D), b=.008); caja('vidrio', 0x3b4a4c, (s * W, 1.6, 0), (.012, .92, 2 * D - .1), b=0); caja('paint', P2, (s * W, 1.6, 0), (.05, .95, .05), b=0); caja('paint', P1, (s * W, 2.21, 0), (.06, .28, 2 * D), b=0)
    ondulada('paint', P1, 2 * W - .08, .95, .12, .018, mov(0, .12, -D), True); caja('paint', P2, (0, 1.09, -D), (2 * W, .05, .1), b=.008); caja('vidrio', 0x3b4a4c, (0, 1.6, -D), (2 * W - .1, .92, .012), b=0); caja('paint', P1, (0, 2.21, -D), (2 * W, .28, .06), b=0)
    # Atrás: puerta entornada y paño fijo.
    ondulada('paint', P1, .75, 2.2, .12, .018, mov(-.47, .12, D), True); caja('paint', P1, (.4, 2.28, D), (.95, .12, .06), b=0)
    with en(.84, 0, D, ry=.75): caja('paint', P2, (-.4, 1.15, 0), (.8, 2.05, .04), b=.01); caja('vidrio', 0x3b4a4c, (-.4, 1.6, 0), (.5, .6, .05), b=0); barra('steel', ACERO, (-.72, 1.05, -.06), (-.72, 1.05, .06), .02, 6) if E.niv == 0 else None
    caja('paint', P2, (0, H + .05, -.08), (2.3, .09, 2.35), b=.025); caja('wood', MAD, (0, 1.04, -.6), (1.6, .04, .4), b=.006)
    if E.niv < 2:
        for i in range(2): bolsa(-1.35, .0 + i * .165, .4 - i * .1, pi / 2); bolsa(-1.35, i * .165, -.3 + i * .05, pi / 2)
        calco('pare', (0, 1.0 - .4, -D - .03), .55, .55); calco('radio', (.35, 1.2, -.5), .34, .23, pi, rx=0); caja('paint', OLIVA2, (.35, 1.2, -.6), (.36, .25, .19), b=.01)
        with en(0, H + .16, -1.1, rx=.35): caja('paint', NEGRO, (0, 0, 0), (.34, .16, .1), b=.02); caja('glow', 0xfff0cc, (0, 0, -.055), (.28, .11, .01), b=0)
    # Pedestal de la barrera con contrapeso, y horquilla de apoyo del otro lado.
    caja('paint', 0xc09a3c, (1.62, .5, -1.0), (.3, 1.0, .34), b=.03); calco('rayas', (1.62, .5, -1.175), .26, .4); caja('hormigon', HORM, (1.62, .04, -1.0), (.5, .1, .55), b=.02)
    perfil_barra('paint', 0xc09a3c, (6.35, 0, -1.0), (6.35, .92, -1.0), .09, .09)
    for s in (-1, 1): perfil_barra('paint', 0xc09a3c, (6.35, .9, -1.0), (6.35, 1.12, -1.0 + s * .1), .05, .03)
    punto('eje', 1.62, 1.02, -1.0); punto('luz', 0, H + .16, -1.2)
    for s in (-1, 1): c_caja((s * W, 1.2, 0), (.1, 2.3, 1.8)); 
    c_caja((0, 1.2, -D), (1.8, 2.3, .1)); c_caja((-.47, 1.2, D), (.78, 2.2, .08)); c_caja((0, H + .05, -.08), (2.3, .12, 2.35)); c_caja((1.62, .5, -1.0), (.32, 1.0, .36)); c_cil((6.35, 0, -1.0), .08, 1.0); c_caja((0, .06, 0), (2.1, .12, 2.1), mat='hormigon')
@prop('base', 'Brazo de barrera', 'entrada', 0, vida=120, pen=True, lejos=30, nota='origen en el eje: girarlo en z para levantarlo')
def barrera_brazo():
    for i in range(8): torno('paint', (0xd8d2c0, 0xb0402f)[i % 2], [(.15 + i * .6, .055 - i * .002), (.15 + (i + 1) * .6, .053 - i * .002)], (0, 0), 10, 'x')
    caja('paint', NEGRO, (-.05, 0, 0), (.45, .14, .12), b=.02); caja('steel', HIERRO, (-.42, -.03, 0), (.34, .36, .2), b=.03); torno('steel', ACERO, [(-.24, .05), (.24, .05)], (0, 0), 12, 'z')
    if E.niv < 2: calco('pare', (2.6, -.22, -.045), .42, .42); calco('pare', (2.6, -.22, .045), .42, .42, pi); torno('steel', HIERRO, [(-.04, .22), (.04, .22)], (2.6, -.22), 8, 'z') if 0 else None
    c_caja((2.3, 0, 0), (5.2, .13, .13))
def _mastil(cel, w):
    caja('hormigon', HORM, (0, .12, 0), (.9, .24, .9), b=.03); torno('steel', ACERO, [(.24, .13), (.27, .13), (.28, .075), (.6, .07)], (0, 0), 14, 'y'); barra('steel', ACERO, (0, .3, 0), (0, 8.0, 0), .058, 12, .034); torno('paint', 0xc09a3c, [(8.0, .02), (8.02, .07), (8.09, .085), (8.16, .06), (8.18, .01)], (0, 0), 12, 'y')
    h = 1.35; W = h * w; f = lambda u, v: Vector((.05 + u * W * .97, 7.85 - v * h - .1 * u * u - .02 * sin(u * 7), .13 * u ** .7 * sin(u * 9.5 - v * 1.3) + .04 * sin(u * 17 + v * 5) * u))
    # Bandera flameando; el dibujo se lee de los dos lados.
    if E.niv: paño(cel, f, 12, 4, 'calco')
    else: paño(cel, f, 20, 7, 'calco')
    if E.niv < 2:
        cano('cloth', 0xc9b994, [(.06, 1.2, 0), (.075, 4, .02), (.07, 7.95, 0)], .006, 4, 2); caja('steel', HIERRO, (.065, 1.2, 0), (.05, .16, .03), b=.006)
    if E.niv == 0:
        for i in range(16): a = i * pi / 8; piedra(uno((0xd6d0c2, 0xc4beb0)), (.75 * cos(a), .06, .75 * sin(a)), (.2, .16, .2), 'hormigon', a, 1)
    c_cil((0, 0, 0), .08, 8.0); c_caja((0, .12, 0), (.9, .24, .9), mat='hormigon'); punto('bandera', .05, 7.85, 0)
@prop('base', 'Mástil con bandera americana', 'mando', 15, lejos=70)
def mastil_us(): _mastil('bandera_us', 1.75)
@prop('base', 'Mástil con bandera rusa', 'mando', 15, lejos=70)
def mastil_ru(): _mastil('bandera_ru', 1.5)
@prop('base', 'Antena de comunicaciones', 'mando', 60, vida=350, lejos=150)
def antena():
    H, a = 9.0, .2; V = [(a * cos(q), a * sin(q)) for q in (pi / 2, pi / 2 + 2 * pi / 3, pi / 2 + 4 * pi / 3)]; n = 15
    caja('hormigon', HORM, (0, .1, 0), (1.0, .2, 1.0), b=.03)
    for k, (x, z) in enumerate(V):
        barra('steel', ACERO, (x, .15, z), (x, H, z), .024, 7); X, Z = V[(k + 1) % 3]
        for i in range(n if E.niv < 2 else 0):
            y0, y1 = .3 + i * (H - .5) / n, .3 + (i + 1) * (H - .5) / n
            barra('steel', GRIS, (x, y0, z), (X, y1, Z), .009, 4, tapas=False); barra('steel', GRIS, (x, y1, z), (X, y1, Z), .009, 4, tapas=False) if E.niv == 0 else None
    if E.niv == 2:
        for k in range(3): x, z = V[k]; X, Z = V[(k + 1) % 3]; [perfil_barra('steel', GRIS, (x, y, z), (X, y + 1.1, Z), .02, .02) for y in (1, 4, 7)]
    barra('steel', ACERO, (0, H - .3, 0), (0, H + 2.3, 0), .022, 7, .008); caja('glow', 0xff4a30, (.12, H + .12, 0), (.07, .12, .07), b=0); punto('luz', .12, H + .12, 0)
    # Plato, paneles y antena de dipolos.
    with en(0, 6.6, -.32, rx=-.2):
        torno('paint', 0xd2cdbd, [(-.2, .56), (-.19, .575), (-.1, .42), (-.03, .22), (0, .05), (.03, .05), (.0, .25), (-.08, .44), (-.185, .55)] if E.niv == 0 else [(-.2, .56), (-.06, .3), (0, .04)], (0, 0), 24, 'z'); barra('steel', ACERO, (0, 0, 0), (0, 0, -.42), .014, 6); torno('paint', NEGRO, [(-.5, .05), (-.42, .06)], (0, 0), 10, 'z')
        for t in (0, 2.1, 4.2): barra('steel', ACERO, (.5 * cos(t), .5 * sin(t), -.17), (0, 0, -.44), .008, 4)
    for r in (0, 2.1, 4.2):
        with en(0, 8.2, 0, ry=r): caja('paint', 0xc9c5b6, (0, 0, -.42), (.26, 1.1, .1), b=.03); perfil_barra('steel', GRIS, (0, .3, -.15), (0, .3, -.4), .04, .04)
    for k in range(3):
        q = pi / 2 + k * 2 * pi / 3
        for y in (4.6, 8.7): barra('steel', 0x6d6b64, (.2 * cos(q), y, .2 * sin(q)), (3.1 * cos(q), .05, 3.1 * sin(q)), .008, 3, tapas=False)
        caja('hormigon', HORM, (3.1 * cos(q), .06, 3.1 * sin(q)), (.4, .16, .4), (0, -q, 0), b=.02)
    # Gabinete de equipos al pie.
    caja('paint', OLIVA, (.85, .72, .1), (.6, 1.1, .5), b=.03); caja('paint', NEGRO, (.85, .12, .1), (.5, .12, .4), b=0)
    if E.niv < 2: calco('rejilla', (.85, 1.0, -.1535), .42, .24); calco('peligro', (.85, .66, -.1535), .22, .22, mat='calado'); cano('goma', NEGRO, [(.55, .9, .1), (.36, 1.1, .08), (.2, 1.0, .08), (.17, 2.5, .08), (.17, 6.4, .06)], .02, 6, 3)
    c_caja((0, 4.6, 0), (.42, 9.0, .42)); c_caja((.85, .65, .1), (.62, 1.3, .52))
@prop('base', 'Mesa de mando', 'mando', 35, vida=120, pen=True, mat='madera', lejos=60)
def mesa_mando():
    # Tablero sobre caballetes con el mapa, dos radios, portátil, tazas y una silla plegable.
    caja('wood', MAD, (0, .8, 0), (2.0, .045, 1.0), b=.008)
    for x in (-.75, .75):
        for s in (-1, 1): perfil_barra('wood', MAD2, (x - .02, 0, s * .42), (x, .78, s * .12), .07, .04)
        perfil_barra('wood', MAD2, (x, .74, -.45), (x, .74, .45), .08, .05); perfil_barra('wood', MAD2, (x, .3, -.32), (x, .3, .32), .05, .03) if E.niv < 2 else None
    paño('mapa', lambda u, v: Vector((-.42 + (1 - u) * .98 - .0, .8255 + .004 * sin(u * 9) + (.05 * max(0, u - .93) / .07), .44 - (1 - v) * .9)), 8, 3, 'calco')
    with en(-.72, .823, -.18, ry=-.35): caja('paint', OLIVA2, (0, .13, .04), (.36, .25, .24), b=.012); calco('radio', (0, .13, -.0815), .33, .22); barra('goma', NEGRO, (.13, .25, .1), (.16, 1.1, .16), .006, 5, .003); cano('goma', NEGRO, [(-.18, .08, 0), (-.26, .02, -.08), (-.2, .015, -.2), (-.1, .02, -.22)], .008, 5, 3); caja('goma', NEGRO, (-.07, .025, -.22), (.05, .04, .16), b=.012)
    if E.niv < 2:
        with en(.76, .823, -.05, ry=.3): caja('plastico', 0x3c3e3a, (0, .012, 0), (.36, .024, .26), b=.005); calco('teclas', (0, .0255, -.0), .32, .18, rx=pi / 2); caja('plastico', 0x3c3e3a, (0, .14, .15), (.36, .25, .015), (.22, 0, 0), b=.005); calco('pantalla', (0, .14, .1405), .33, .22, rx=.22)
        for x, z, c in ((.52, -.38, 0x6b7350), (-.45, .4, 0xc9c5b6)): torno('paint', c, [(.823, .038), (.915, .042), (.913, .036), (.84, .033)], (x, z), 10, 'y')
        for x, z, r, c in ((.1, .1, .6, 0xb0402f), (.3, -.1, .6, 0x3d5c8a), (-.2, .25, 2.1, 0xc09a3c)): barra('paint', c, (x - .08 * cos(r), .834, z - .08 * sin(r)), (x + .08 * cos(r), .834, z + .08 * sin(r)), .005, 5)
        for i in range(3): barra('paint', 0xd6cfb8, (-.95 + i * .055, .86, .3), (-.95 + i * .055, .86, -.0 + .02), .026, 8) if 0 else None
        caja('paint', OLIVA, (.55, .9, .33), (.3, .15, .2), (0, .2, 0), b=.01)
        # Silla plegable.
        with en(-.2, 0, -.95, ry=.25):
            tela('lona', OLIVA, lambda u, v: Vector(((u - .5) * .44, .45 - .03 * sin(pi * u), (v - .5) * .42)), 5, 3); tela('lona', OLIVA, lambda u, v: Vector(((u - .5) * .44, .6 + v * .28, -.24 - .03 * sin(pi * u) - .05 * v)), 5, 2)
            for s in (-1, 1): barra('steel', HIERRO, (s * .23, 0, -.2), (s * .23, .46, .2), .012, 6); barra('steel', HIERRO, (s * .23, 0, .2), (s * .23, .5, -.2), .012, 6); barra('steel', HIERRO, (s * .23, .48, -.2), (s * .23, .92, -.3), .012, 6)
    c_caja((0, .8, 0), (2.0, .06, 1.0)); 
    for x in (-.75, .75): c_caja((x, .39, 0), (.1, .78, .8))
    c_caja((-.72, .95, -.18), (.4, .26, .3)); punto('mapa', 0, .83, 0)
@prop('base', 'Armero', 'arsenal', 60, vida=260, pen=True, mat='madera', lejos=80, nota='punto para cambiar de equipo')
def arsenal():
    # Exhibidor con fusiles parados, estante de cajas de munición y chalecos colgados.
    P1 = 0x7d7a58
    for s in (-1, 1): caja('wood', P1, (s * 1.1, 1.0, .1), (.05, 2.0, .6), b=.01)
    caja('wood', P1, (0, 1.0, .385), (2.2, 1.9, .03), b=0); caja('wood', MAD2, (0, 2.02, .08), (2.34, .05, .72), b=.01); caja('wood', MAD2, (0, .3, .08), (2.18, .05, .56), b=.008); caja('wood', MAD2, (0, 1.0, .16), (2.18, .06, .09), b=.01) ; caja('wood', MAD2, (0, 1.62, .2), (2.18, .04, .36), b=.008)
    n = 7
    for i in range(n if E.niv < 2 else 4):
        x = -.92 + i * (1.84 / (n - 1) if E.niv < 2 else .6)
        with en(x, .325, .1, rx=.14):   # fusil parado: culata abajo, caño arriba
            m = 'wood' if i % 3 == 0 else 'plastico'; c = 0x8a5a38 if i % 3 == 0 else 0x33342f
            lado(m, c, [(-.07, 0, .01), (.07, .0, .01), (.035, .3), (-.03, .3)], .035, .006); lado('steel', 0x3b3c39, [(-.045, .28), (.045, .28), (.045, .5), (-.03, .52)], .034, .005); lado(m, c, [(-.03, .5), (.035, .5), (.028, .74), (-.025, .74)], .042, .006); barra('steel', 0x3b3c39, (0, .5, 0), (0, .98, 0), .009, 6)
            if E.niv < 2: lado('steel', 0x3b3c39, [(-.045, .42), (-.05, .36), (-.19, .4, .01), (-.18, .46, .01)], .024, .003); lado(m, c, [(-.04, .32), (-.04, .27), (-.13, .24, .01), (-.12, .29)], .026, .004); perfil_barra('steel', 0x3b3c39, (0, .9, .0), (0, .9, -.03), .008, .02)
    if E.niv < 2:
        for x, c in ((-.8, OLIVA), (-.42, OLIVA), (.05, 0x7d6a48), (.5, OLIVA), (.88, OLIVA2)): caja('paint', c, (x, 1.725, .2), (.29, .17, .15), (0, an(.12), 0), b=.01); caja('steel', HIERRO, (x, 1.815, .2), (.1, .012, .03), b=0)
        for x in (-.7, .1): cajon(.68, .24, .4, (OLIVA2, MAD)[x > 0], x, 0, .08, manija=False)
        for s in (-1, 1):   # chaleco colgado en cada costado
            with en(s * 1.16, 1.28, .1, ry=-s * pi / 2): caja('lona', (OLIVA2, 0x8d7f60)[s > 0], (0, 0, 0), (.42, .5, .07), b=.03); [caja('lona', (OLIVA, 0x9b8c6a)[s > 0], (-.13 + k * .13, -.12, -.05), (.11, .17, .05), b=.012) for k in range(3)]; [perfil_barra('lona', OLIVA2, (k * .13, .24, 0), (k * .09, .42, .03), .05, .012) for k in (-1, 1)]
        torno('paint', OLIVA2, [(2.05, .13), (2.06, .145), (2.1, .14), (2.17, .115), (2.22, .06), (2.23, .01)], (-.6, .1), 14, 'y'); torno('paint', 0x9b8c6a, [(2.05, .13), (2.06, .145), (2.1, .14), (2.17, .115), (2.22, .06), (2.23, .01)], (-.22, .05), 14, 'y')
    c_caja((0, 1.0, .1), (2.3, 2.05, .66)); punto('uso', 0, 0, -.6)
@prop('base', 'Taller de campaña', 'arsenal', 70, vida=320, mat='madera', pen=True, lejos=90, nota='repara vehículos')
def taller():
    caja('wood', MAD, (0, .9, 0), (2.3, .08, .8), b=.01)
    for x in (-1.05, 1.05):
        for z in (-.32, .32): perfil_barra('wood', MAD2, (x, 0, z), (x, .88, z), .1, .1)
        perfil_barra('wood', MAD2, (x, .25, -.32), (x, .25, .32), .1, .05)
    caja('wood', MAD2, (0, .27, 0), (2.1, .04, .66), b=.006); caja('wood', MAD2, (0, 1.42, .41), (2.3, .98, .03), b=.008); calco('herramientas', (0, 1.44, .3935), 2.1, .88)
    if E.niv < 2:
        # Morsa, gato, caja de herramientas, compresor y rueda apoyada.
        with en(-.8, .94, -.28): caja('steel', 0x4a6a80, (0, .05, 0), (.16, .1, .16), b=.015); caja('steel', 0x4a6a80, (0, .14, .02), (.13, .1, .1), b=.012); caja('steel', 0x4a6a80, (0, .14, -.12), (.13, .1, .06), b=.012); barra('steel', ACERO, (0, .12, 0), (0, .12, -.26), .014, 7); barra('steel', ACERO, (-.09, .12, -.24), (.09, .12, -.24), .007, 5)
        caja('paint', 0xa8402f, (.55, 1.04, -.05), (.52, .2, .26), b=.015); caja('paint', 0xa8402f, (.55, 1.16, -.05), (.53, .05, .27), b=.012); cano('steel', ACERO, [(.4, 1.18, -.05), (.42, 1.25, -.05), (.68, 1.25, -.05), (.7, 1.18, -.05)], .01, 6, 2)
        torno('paint', 0xc09a3c, [(-.32, .04), (-.28, .15), (.28, .15), (.32, .04)], (.5, .0), 14, 'x'); T.PIECES.pop()
        with en(.35, .5, 0): torno('paint', 0xc09a3c, [(-.36, .03), (-.33, .11), (-.28, .15), (.28, .15), (.33, .11), (.36, .03)], (0, 0), 16, 'x'); caja('steel', HIERRO, (.05, .2, 0), (.26, .13, .16), b=.02); torno('goma', NEGRO, [(-.02, .1), (.02, .1)], (.21, .0), 12, 'x') if 0 else None
        cajon(.5, .3, .42, MAD3, -.6, .29, 0, manija=False)
        for i, x in enumerate((-.35, -.2, -.05)): torno('paint', (0xa8402f, OLIVA, 0xd2cdbd)[i], [(.94, .045), (1.1, .045), (1.12, .03)], (x, .22), 10, 'y')
    with en(1.42, .36, .1, rz=.24, ry=.15): rueda(.37, .24, 0, 0, 0, OLIVA2)
    with en(-1.45, 0, .1):   # soldadora con tubos
        for s in (-1, 1): torno('paint', (0x4a6a80, 0xa8402f)[s > 0], [(.08, .1), (.1, .115), (1.15, .115), (1.24, .08), (1.28, .04), (1.36, .04)] if E.niv == 0 else [(.08, .115), (1.15, .115), (1.3, .04)], (s * .125, 0), 14, 'y')
        caja('steel', HIERRO, (0, .06, 0), (.5, .04, .32), b=.006); perfil_barra('steel', HIERRO, (0, .06, .17), (0, 1.25, .19), .3, .02)
    c_caja((0, .47, 0), (2.3, .94, .82)); c_caja((0, 1.42, .41), (2.3, 1.0, .06)); c_caja((-1.45, .68, .05), (.5, 1.36, .36), mat='metal', pen=False); c_caja((1.42, .37, .1), (.32, .74, .74), pen=False, mat='goma'); punto('uso', 0, 0, -.9)
@prop('base', 'Helipuerto', 'logistica', 100, lejos=90, nota='chapas perforadas de 12 x 12 m; las luces están en los puntos luz')
def helipuerto():
    A = 6.0; n = 4 if E.niv == 0 else 2 if E.niv == 1 else 1
    if E.niv < 2: paño('perforada', lambda u, v: Vector(((u - .5) * 2 * A, .06, (v - .5) * 2 * A)), 1, 1, 'calco', (16, 8)[E.niv], (16, 8)[E.niv])
    else: tela('oxida', 0x64615a, lambda u, v: Vector(((u - .5) * 2 * A, .06, (v - .5) * 2 * A)), 1, 1)
    for r in range(4):
        with en(ry=r * pi / 2): frente('oxida', 0x8d8a78, [(-A - .12, 0), (A + .12, 0), (A, .065), (-A, .065)], -A - .12, -A, 0); 
    calco('hache', (0, .066, 0), 7.6, 7.6, rx=pi / 2, mat='calado')
    if E.niv == 0:
        for i in range(9): x = -A + (i + .0) * 1.5; caja('oxida', 0x77735f, (x, .0625, 0), (.05, .012, 2 * A), b=0)
    for x in (-1, 0, 1):
        for z in (-1, 0, 1):
            if x == z == 0: continue
            X, Z = x * (A + .3), z * (A + .3)
            if E.niv < 2: torno('paint', 0xc09a3c, [(0, .13), (.05, .12), (.07, .07)], (X, Z), 12, 'y')
            torno('glow', (0x7dff9a, 0xffc45a)[(x + z) % 2], [(.06, .055), (.13, .05), (.16, .02)], (X, Z), 10, 'y'); punto('luz', X, .14, Z)
    c_caja((0, .03, 0), (12.0, .065, 12.0))
@prop('base', 'Sanitario químico', 'servicios', 8, vida=140, pen=True, mat='plastico', color=[0x4f7a94, 0x6d8a5c, 0xb39c74], lejos=50)
def sanitario():
    with tinte():
        for s in (-1, 1): ondulada('plastico', 0xffffff, 1.08, 1.85, .27, .03, mov(s * .54, .16, 0, ry=-s * pi / 2), True)
        ondulada('plastico', 0xffffff, 1.0, 1.85, .25, .03, mov(0, .16, .54, ry=pi), True)
        for s in (-1, 1):
            for q in (-1, 1): caja('plastico', 0xffffff, (s * .53, 1.08, q * .53), (.1, 1.9, .1), b=.03)
        caja('plastico', 0xffffff, (0, 1.99, -.53), (1.0, .1, .07), b=.012)
    caja('plastico', 0xd8d4c8, (0, 1.05, -.55), (.86, 1.76, .045), b=.02); caja('plastico', 0xd8d4c8, (0, 1.42, -.572), (.7, .82, .02), b=.02); caja('plastico', 0xd8d4c8, (0, .52, -.572), (.7, .6, .02), b=.02)
    caja('plastico', 0x55564f, (0, .08, 0), (1.18, .15, 1.2), b=.02)
    # Techo abovedado translúcido, ventilación y cartel.
    A_ = [(-.6, 2.03), (.6, 2.03), (.58, 2.1, .04), (.3, 2.24, .2), (-.3, 2.24, .2), (-.58, 2.1, .04)]; frente('plastico', 0xe2dfd2, A_, -.62, .62, .025)
    if E.niv < 2: calco('bano', (0, 1.6, -.5835), .4, .2); caja('steel', HIERRO, (-.34, 1.08, -.585), (.07, .13, .03), b=.008); torno('plastico', 0x55564f, [(2.0, .05), (2.5, .05), (2.51, .07), (2.55, .06)], (.4, .42), 10, 'y')
    if E.niv == 0:
        for s in (-1, 1):
            for i in range(5): caja('goma', NEGRO, (s * .575, 1.72 + i * .045, 0), (.012, .02, .5), b=0)
    c_caja((0, 1.1, 0), (1.18, 2.2, 1.2))
@prop('base', 'Tanque de agua', 'servicios', 30, vida=260, lejos=150)
def tanque_agua():
    # Tanque de fibra sobre torre baja de caños, con canilla y bidones.
    for s in (-1, 1):
        for q in (-1, 1):
            with clave(): barra('steel', GRIS, (s * .78, 0, q * .78), (s * .66, 1.6, q * .66), .045, 8)
            caja('hormigon', HORM, (s * .78, .04, q * .78), (.3, .1, .3), b=.015)
        for a, b in (((-.74, .5), (.7, 1.45)), ((.74, .5), (-.7, 1.45))): perfil_barra('steel', GRIS, (a[0], a[1], s * .74), (b[0], b[1], s * .68), .04, .012); perfil_barra('steel', GRIS, (s * .74, a[1], a[0]), (s * .68, b[1], b[0]), .04, .012)
    caja('steel', GRIS, (0, 1.62, 0), (1.5, .08, 1.5), b=.01)
    P = [(1.66, .6), (1.67, .7), (1.74, .74)]
    for i in range(4): y = 1.9 + i * .28; P += [(y - .04, .745), (y, .775), (y + .04, .745)]
    P += [(2.98, .74), (3.08, .68), (3.18, .4), (3.2, .22), (3.28, .22), (3.3, .18), (3.31, .01)]
    torno('plastico', 0xc9c4ae, P if E.niv == 0 else [P[0], P[2], P[-7], P[-5], P[-4], P[-2]], (0, 0), 30, 'y')
    if E.niv < 2: cano('plastico', 0x6d8a9a, [(.4, 1.6, -.4), (.42, 1.2, -.6), (.42, .9, -.86), (.42, .82, -.95)], .025, 8, 3); torno('steel', 0xc09a3c, [(-1.0, .03), (-.92, .035)], (.42, .8), 8, 'z'); caja('steel', 0xc09a3c, (.42, .86, -.95), (.12, .02, .02), b=.004); barra('steel', ACERO, (.42, .66, -.99), (.42, .8, -.96), .014, 6)
    if E.niv < 2:
        for x, z in ((.35, -.95), (-.05, -1.05)): caja('plastico', 0x6b7350, (x, .24, z), (.2, .42, .36), b=.04); torno('plastico', NEGRO, [(.45, .035), (.5, .035)], (x, z - .1), 8, 'y'); caja('plastico', 0x6b7350, (x, .485, z + .04), (.04, .035, .18), b=.01)
    c_cil((0, 1.6, 0), .78, 1.7); 
    for s in (-1, 1):
        for q in (-1, 1): c_caja((s * .72, .8, q * .72), (.14, 1.6, .14))
    punto('agua', .42, .6, -1.2)
