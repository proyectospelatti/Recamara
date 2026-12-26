# Grupo obras: lo que se construye en los sectores (taller liviano, taller pesado y arsenal de campaña). Ver liberation.py.
# Cada obra son tres etapas (piso, armazón y cubierta) que se apoyan en el mismo origen, más los restos de cuando la
# vuelan. paso() corta el armado: el juego muestra las piezas en ese orden a medida que avanza la obra.
# El frente mira hacia -z y por ahí salen los vehículos.
from liberation_base import *
from liberation_base import _tirante
AMAR, AMAR2, OXI, CANO = 0xc49a3a, 0x9c7a34, 0x7a5a44, 0x6d7068
LONA, LONA2, LONA3 = 0x7d7c5c, 0x6a6a4d, 0x8a8664
def arco(z, W, H0, H1, r, col, n=8, mat='paint', dentro=0, pasos=22):
    """Costilla curva: patas derechas hasta H0 y medio óvalo hasta H1."""
    P = [(-W + dentro, 0, z), (-W + dentro, H0 * .55, z)] + [((W - dentro) * -cos(pi * i / pasos), H0 + (H1 - H0 - dentro) * sin(pi * i / pasos), z) for i in range(pasos + 1)] + [(W - dentro, H0 * .55, z), (W - dentro, 0, z)]
    cano(mat, col, P, r, n if E.niv == 0 else 4, 1); return P
def en_arco(t, W, H0, H1):
    """t en -1..1: de pata a pata por arriba; devuelve (x, y)."""
    L = H0 / (H0 + 1.35 * W); q = abs(t)
    if q > 1 - L: return math.copysign(W, t), H0 * (1 - q) / L
    a = pi / 2 * (1 - q / (1 - L)); return math.copysign(W * cos(a), t), H0 + (H1 - H0) * sin(a)
def cubierta(z0, z1, W, H0, H1, col, piso=.12, hunde=.09, nu=26, nv=6, mat='lona'):
    """Paño de lona tirado entre dos costillas, vencido en el medio y con el ruedo ondulado."""
    f = lambda u, v: (lambda t, q: (lambda p, w: Vector((p[0] * (1 - w * .02), max(piso + .05 * sin(v * 14 + t * 3) * (abs(t) > .93), p[1] - w * (.35 + .65 * (1 - abs(t)))), z0 + (z1 - z0) * v)))(en_arco(t, W, H0, H1), hunde * sin(pi * v)))(u * 2 - 1, v)
    tela(mat, col, f, nu, nv)
def neumatico(x, y, z, r=.42, w=.24, eje='y', col=0x2c2b28):
    P = [(-w / 2 + .02, r * .58), (-w / 2, r * .74), (-w / 2 + .01, r * .92), (-w * .3, r), (w * .3, r), (w / 2 - .01, r * .92), (w / 2, r * .74), (w / 2 - .02, r * .58), (0, r * .62), (-w / 2 + .02, r * .58)]
    if E.niv: P = [P[0], P[2], P[5], P[7]]
    torno('goma', col, [((y if eje == 'y' else x) + a, b) for a, b in P], (x, z) if eje == 'y' else (y, z), 20 if E.niv == 0 else 9, eje)
    if E.niv == 0 and eje == 'y':
        for i in range(16):
            a = 2 * pi * i / 16; caja('goma', col, (x + r * cos(a), y, z + r * sin(a)), (.03, w * .8, .07), (0, -a, .0), b=0)
def tubo_gas(x, z, col, y=0, h=1.35, r=.115):
    torno('paint', col, [(y, r * .9), (y + .03, r), (y + h - .22, r), (y + h - .1, r * .72), (y + h - .04, r * .36), (y + h, r * .34)], (x, z), 14 if E.niv == 0 else 8, 'y')
    if E.niv == 0: torno('steel', HIERRO, [(y + h, .045), (y + h + .11, .05), (y + h + .13, .02)], (x, z), 8, 'y'); torno('steel', 0xb08a4a, [(y + h + .03, .02), (y + h + .03, .055)], (x, z), 8, 'y')
def cadena(x, y0, y1, z, col=HIERRO):
    if E.niv: return barra('steel', col, (x, y0, z), (x, y1, z), .02, 4)
    n = int((y1 - y0) / .075)
    for i in range(n): caja('steel', col, (x, y0 + (i + .5) * .075, z), (.045 if i % 2 else .014, .085, .014 if i % 2 else .045), b=0)
def reflector(x, y, z, ry=0, rx=.35):
    with en(x, y, z, ry=ry, rx=rx):
        caja('paint', NEGRO, (0, 0, .06), (.36, .27, .12), b=.03); caja('glow', 0xfff0cc, (0, 0, -.004), (.3, .21, .02), b=0)
        if E.niv == 0: [caja('steel', HIERRO, (0, -.08 + q * .055, .125), (.3, .012, .03), b=0) for q in range(4)]
def tacho_herramientas(x, z, ry=0, col=0xa8402f):
    """Carrito de herramientas con cajones y manija curva."""
    with en(x, 0, z, ry=ry):
        caja('paint', col, (0, .52, 0), (.68, .72, .44), b=.02); caja('goma', NEGRO, (0, .9, 0), (.7, .03, .46), b=.01)
        if E.niv == 0:
            for i in range(5): caja('paint', col, (0, .26 + i * .13, -.226), (.6, .11, .014), b=.006); barra('steel', ACERO, (-.22, .29 + i * .13, -.242), (.22, .29 + i * .13, -.242), .009, 6)
            cano('steel', ACERO, [(.34, .82, -.18), (.44, .86, -.18), (.44, .86, .18), (.34, .82, .18)], .014, 7, 3); caja('steel', ACERO, (-.12, .935, .02), (.24, .04, .06), (0, .5, 0), b=.008); caja('steel', HIERRO, (.16, .93, -.06), (.05, .03, .26), (0, -.3, 0), b=.006)
        for a in (-1, 1):
            for b in (-1, 1): torno('goma', NEGRO, [(a * .27 - .025, .07), (a * .27 + .025, .07)], (.07, b * .15), 10, 'x')
def tablon(x0, x1, y, z, w, e=.05, col=None, mat='wood'): caja(mat, col or uno((MAD, MAD2, MAD3, 0x94795a)), ((x0 + x1) / 2, y, z), (abs(x1 - x0), e, w), (0, an(.006), 0), b=.008)

TRAZOS = dict(T='0525 5150', A='0004 0425 2545 4440 0242', L='0500 0040', E='0500 0040 0232 0545', R='0005 0535 3544 4433 3302 2240', S='4534 3514 1403 0332 3241 4130 3000', N='0005 0540 4045')
def letrero(texto, x, y, z, h, col=0xe8dfc4):
    """Letras pintadas a mano con trazos rectos. Miran hacia -z; el texto se lee desde el frente."""
    if E.niv == 2: return
    e = h / 5; w = h * 1.12; x0 = x + (len(texto) - 1) * w / 2
    for i, l in enumerate(texto):
        for q in TRAZOS[l].split():
            a, b = [Vector((x0 - i * w - (int(q[k]) - 2) * e, y + (int(q[k + 1]) - 2.5) * e, z - .014)) for k in (0, 2)]; d = b - a
            caja('paint', col, (a + b) / 2, (d.length + e * .5, e * .72, .03), (0, 0, math.atan2(d.y, d.x)), b=0, desgaste=False)

# ---------- Lote marcado: estacas, cinta y líneas de cal ----------
def _lote(w, a, f, cel):
    for x in (-1, 1):
        for z in (-f, a):
            with en(x * w, 0, z, rx=an(.05), rz=an(.05)): perfil_barra('wood', MAD3, (0, -.2, 0), (0, .62, 0), .055, .055); caja('paint', 0xb04a38, (0, .56, 0), (.06, .13, .06), b=0)
    P = [(-w, -f), (w, -f), (w, a), (-w, a), (-w, -f)]
    for (x0, z0), (x1, z1) in zip(P, P[1:]):
        cano('cloth', 0xe0d8c0, [(x0 + (x1 - x0) * t, .5 - .13 * sin(pi * t), z0 + (z1 - z0) * t) for t in np.linspace(0, 1, 5)], .007, 3, 1)
        L = math.hypot(x1 - x0, z1 - z0); d = ((x1 - x0) / L, (z1 - z0) / L)
        if E.niv < 2: caja('clay', 0xe6e1d2, ((x0 + x1) / 2 * .955, .012, (z0 + z1) / 2 * .955), (L * .93 if d[0] else .1, .02, L * .93 if d[1] else .1), b=0)
        if E.niv == 0:
            for t in (.2, .4, .6, .8): x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t; caja('cloth', 0xb8452f, (x, .47 - .13 * sin(pi * t), z), (.02 if d[1] else .05, .15, .05 if d[1] else .02), (0, an(.3), an(.2)), b=0)
    # Cartel de obra con el plano, sobre dos patas.
    with en(w - .75, 0, -f + .25, ry=.18):
        for x in (-.32, .32): perfil_barra('wood', MAD2, (x, -.2, .02), (x, 1.32, .02), .06, .05)
        caja('wood', 0x9a8260, (0, 1.05, -.02), (.92, .6, .03), b=.008); caja('paint', 0x3d5666, (0, 1.05, -.038), (.8, .48, .008), b=0)
        for q in cel: caja('paint', 0xdfe6e4, (q[0], 1.05 + q[1], -.044), (q[2], q[3], .006), (0, 0, q[4] if len(q) > 4 else 0), b=0)
_l = lambda d: prop('obras', 'Lote marcado, ' + d, 'obra', pen=True, mat='madera', lejos=60)
@_l('taller liviano')
def lote_liviano(): _lote(4.6, 5.1, 5.1, [(-.24, -.02, .012, .26), (.24, -.02, .012, .26)] + [(.24 * -cos(pi * (i + .5) / 8), .11 + .1 * sin(pi * (i + .5) / 8), .1, .012, pi / 2 * cos(pi * (i + .5) / 8) * .9) for i in range(8)] + [(0, -.15, .6, .012), (0, -.08, .2, .1)])
@_l('taller pesado')
def lote_pesado(): _lote(5.3, 6.3, 6.3, [(-.26, 0, .012, .34), (.26, 0, .012, .34), (0, .17, .6, .03), (0, .1, .012, .12), (0, -.18, .66, .012), (0, -.1, .3, .09), (.09, -.03, .26, .02)])
@_l('arsenal')
def lote_arsenal(): _lote(3.8, 3.1, 3.1, [(0, -.18, .6, .012), (0, .16, .6, .012), (-.29, 0, .012, .34), (.29, 0, .012, .34), (0, 0, .5, .012)] + [(-.18 + i * .12, .07, .016, .16, .1) for i in range(4)] + [(-.1, -.1, .2, .1), (.14, -.12, .16, .07)])

# ---------- Andamio (solo mientras se construye) ----------
@prop('obras', 'Andamio', 'obra', vida=200, lejos=60)
def andamio():
    L, D, H = 1.25, .42, 2.05; paso()
    for x in (-L, L):
        for z in (-D, D): barra('steel', CANO, (x, 0, z), (x, 3.05, z), .026, 8); caja('steel', HIERRO, (x, .012, z), (.16, .024, .16), b=.004)
        for y in (.35, 1.05, 1.95, 2.95): barra('steel', CANO, (x, y, -D), (x, y, D), .02, 6)
        paso()
    for z in (-D, D):
        barra('steel', CANO, (-L, .4, z), (L, 1.9, z), .018, 6); barra('steel', CANO, (-L, 2.95, z), (L, 2.95, z), .02, 6); barra('steel', CANO, (-L, 1.95, z), (L, 1.95, z), .02, 6)
    paso()
    for i in range(3): tablon(-L - .12, L + .12, 2.0, -.28 + i * .28, .24)
    if E.niv < 2:
        for i in range(6): barra('steel', CANO, (L + .02, .3 + i * .3, -.2), (L + .02, .3 + i * .3, .2), .014, 6)
        torno('plastico', 0x4a6a80, [(2.03, .1), (2.05, .11), (2.28, .14), (2.3, .145), (2.3, .125), (2.06, .09)], (-.75, .1), 12, 'y')
        caja('wood', MAD2, (.5, 2.09, -.1), (.5, .13, .22), b=.008)
    for x in (-L, L): c_caja((x, 1.5, 0), (.08, 3.0, .9))

# ---------- Taller liviano ----------
LW, LH0, LH1, LZ = 3.95, 1.55, 4.15, (-4.7, -2.8, -.9, 1.0, 2.9, 4.8)
@prop('obras', 'Taller liviano: piso', 'obra', vida=0, pen=True, mat='madera', lejos=60)
def tl_piso():
    # Durmientes y tablones atravesados, clavados de adelante hacia atrás; huellas de chapa para las ruedas.
    for x in (-3.4, -1.1, 1.1, 3.4): perfil_barra('wood', MAD2, (x, -.08, -4.95), (x, -.08, 5.05), .2, .2); paso()
    n = (20, 10, 1)[E.niv]
    for i in range(n):
        w = 10.0 / n; z = -4.95 + w * (i + .5)
        if E.niv < 2: tablon(-4.05 + an(.05), .02, .045, z, w - .018); tablon(.0, 4.05 + an(.05), .045, z, w - .018)
        else: tablon(-4.05, 4.05, .045, z, w)
        if i % 2: paso()
    for s in (-1, 1):
        for i in range(4 if E.niv < 2 else 1): caja('steel', 0x76786f, (s * .86, .078, -3.6 + i * 2.35 if E.niv < 2 else 0), (.62, .016, 2.3 if E.niv < 2 else 9.4), b=.004)
        paso()
    if E.niv == 0:
        for s in (-1, 1):
            for i in range(28): caja('steel', 0x8a8c84, (s * .86, .089, -4.55 + i * .335), (.5, .008, .03), b=0)
@prop('obras', 'Taller liviano: armazón', 'obra', vida=0, lejos=200)
def tl_marco():
    for k, z in enumerate(LZ):
        with clave(): arco(z, LW, LH0, LH1, .045, AMAR2 if 0 else CANO)
        if E.niv == 0:
            arco(z, LW, LH0, LH1, .024, CANO, 5, dentro=.24)
            for i in range(17):
                t = -.86 + i * .1075; a, b = en_arco(t, LW, LH0, LH1), en_arco(t + .054 * (1 if i % 2 else -1), LW - .24, LH0, LH1 - .24); barra('steel', CANO, (a[0], a[1], z), (b[0], b[1], z), .012, 4, tapas=False)
        for s in (-1, 1):
            caja('steel', HIERRO, (s * (LW - .1), .085, z), (.46, .03, .26), b=.005)
            bulones(ACERO, [(s * (LW - .1) + a * .17, .105, z + b * .08) for a in (-1, 1) for b in (-1, 1)], .016, .02, 'y')
            c_cil((s * (LW - .1), 0, z), .11, 2.1)
        paso()
    for t in (-.72, -.42, -.15, .15, .42, .72):
        x, y = en_arco(t, LW - .03, LH0, LH1 - .03); barra('steel', CANO, (x, y, LZ[0]), (x, y, LZ[-1]), .026, 7); paso()
    for s in (-1, 1):   # cruces de los costados y cumbrera con riel del aparejo
        for i in (0, 4): cano('steel', ACERO, [(s * LW, .3, LZ[i]), (s * LW, 1.5, LZ[i + 1])], .01, 4, 1); cano('steel', ACERO, [(s * LW, 1.5, LZ[i]), (s * LW, .3, LZ[i + 1])], .01, 4, 1)
    perfil_barra('paint', AMAR, (0, LH1 - .34, LZ[0] + .2), (0, LH1 - .34, LZ[-1] - .2), .1, .16)
@prop('obras', 'Taller liviano', 'obra', vida=950, pen=True, mat='tela', lejos=260, nota='por el frente salen los vehículos')
def tl_lona():
    paso()
    for i in range(5):
        with clave(): cubierta(LZ[i] - (.28 if i == 0 else 0), LZ[i + 1] + (.22 if i == 4 else 0), LW + .06, LH0, LH1 + .06, (LONA, LONA3, LONA, LONA2, LONA)[i])
        if E.niv < 2: P = arco(LZ[i + 1] if i < 4 else LZ[5] + .2, LW + .075, LH0, LH1 + .075, .014, LONA2, 4, 'lona', pasos=16)
        paso()
    # Fondo de lona con ventana y puerta de costado enrollada.
    with clave():
        def fondo(u, v): t = u * 2 - 1; x = t * (LW + .02); h = LH1 if abs(x) < .01 else LH0 + (LH1 - LH0) * max(0, 1 - (x / (LW + .03)) ** 2) ** .5; return Vector((x, .1 + (h - .06) * v, LZ[5] + .1 + .05 * sin(u * 26) * (1 - v * .6)))
        tela('lona', LONA2, fondo, 26, 6)
    if E.niv < 2:
        caja('goma', 0x33362f, (-.9, 1.75, LZ[5] + .02), (.9, .55, .02), b=0); caja('goma', 0x33362f, (.9, 1.75, LZ[5] + .02), (.9, .55, .02), b=0)
        for x in (-.9, .9): barra('lona', LONA, (x - .5, 2.1, LZ[5]), (x + .5, 2.1, LZ[5]), .055, 8)
        # Cortina del frente enrollada contra el arco, con sus tientos.
        cano('lona', LONA3, [(en_arco(t, LW - .1, LH0, LH1 - .1)[0], en_arco(t, LW - .1, LH0, LH1 - .1)[1], LZ[0] - .3) for t in np.linspace(-.66, .66, 19)], .13, 9, 1)
    if E.niv == 0:
        for t in np.linspace(-.6, .6, 8): x, y = en_arco(t, LW - .1, LH0, LH1 - .1); a = math.atan2(y - 1.2, x); caja('cloth', 0xc9b994, (x, y, LZ[0] - .3), (.3, .035, .29), (0, 0, a), b=0)
        for s in (-1, 1):
            for z in LZ[::1]: _tirante((s * (LW + .03), 1.62, z), (s * (LW + .82), 0, z))
    paso()
    # Banco de trabajo con tablero de herramientas.
    with en(-3.02, .07, 2.3, ry=pi / 2): taller()
    if E.niv == 0: E.cols.clear()
    paso()
    # Aparejo a cadena corrido sobre el riel.
    caja('paint', AMAR, (0, LH1 - .47, 1.9), (.24, .2, .3), b=.02); cadena(0, 2.75, LH1 - .56, 1.9); cadena(.09, 2.2, LH1 - .56, 1.86, 0x8a8c84)
    if E.niv < 2: caja('paint', AMAR, (0, 2.68, 1.9), (.12, .17, .1), b=.02); cano('steel', HIERRO, [(0, 2.62, 1.9), (0, 2.5, 1.9), (.06, 2.42, 1.9), (0, 2.36, 1.9), (-.06, 2.41, 1.9), (-.05, 2.46, 1.9)], .018, 7, 3)
    paso()
    # Pluma hidráulica para sacar motores: patas, mástil y brazo curvo, con un motor colgado.
    with en(2.75, .07, 3.2, ry=-.5):
        for s in (-1, 1): perfil_barra('paint', 0xa8402f, (s * .16, .1, .5), (s * .42, .1, -.72), .07, .09); [torno('goma', NEGRO, [(x_ - .025, .06), (x_ + .025, .06)], (.06, z_), 9, 'x') for x_, z_ in ((s * .16, .5), (s * .42, -.7))]
        perfil_barra('paint', 0xa8402f, (0, .1, .42), (0, 1.5, .34), .1, .1); cano('paint', 0xa8402f, [(0, 1.42, .4), (0, 1.62, .1), (0, 1.76, -.3), (0, 1.72, -.72)], .05, 7, 3); barra('steel', ACERO, (0, .62, .4), (0, 1.5, .02), .035, 9, .02); cadena(0, 1.1, 1.68, -.7)
        if E.niv < 2:
            caja('steel', 0x55544e, (0, .82, -.7), (.34, .34, .52), b=.03); caja('paint', 0x4a6a80, (0, 1.02, -.7), (.24, .1, .5), b=.02); torno('steel', ACERO, [(-1.0, .1), (-.965, .13), (-.95, .06)], (0, .78), 12, 'z')
            for i in range(4): cano('burnt', 0x6a5a4e, [(.15, .92, -.88 + i * .12), (.26, .88, -.88 + i * .12), (.28, .74, -.86 + i * .1)], .022, 6, 2)
    paso()
    # Neumáticos apilados, bidones, bidones de mano y carrito.
    for i in range(4): neumatico(3.05 + an(.03), .2 + i * .25, -.2 + an(.03))
    neumatico(3.5, .47, .75, .42, .24, 'x'); neumatico(3.22, .47, .92, .42, .24, 'x')
    for i, (x, z, c) in enumerate(((3.25, 1.75, OLIVA), (3.28, -1.15, 0x4a6a80), (2.72, -1.45, OLIVA2))): bidon_(x, z, .07, c, marca_=i == 0)
    if E.niv < 2:
        for i in range(3): caja('paint', (OLIVA, OLIVA, 0x8a3a2c)[i], (-3.4 + (i % 2) * .02, .3, -.5 - i * .24), (.34, .44, .17), b=.03); E.niv or cano('paint', OLIVA2, [(-3.5, .52, -.5 - i * .24), (-3.44, .58, -.5 - i * .24), (-3.34, .58, -.5 - i * .24), (-3.28, .52, -.5 - i * .24)], .012, 5, 2)
        cajon(.8, .42, .5, MAD, -3.2, .07, -1.75, pi / 2 + .06, 'sum_us'); cajon(.62, .34, .46, OLIVA2, -3.22, .49, -1.7, pi / 2 - .1)
    tacho_herramientas(-2.75, 4.05, -.35)
    paso()
    for s in (-1, 1):   # luces de trabajo en el arco del frente
        x, y = en_arco(s * .5, LW - .3, LH0, LH1 - .3); reflector(x, y, LZ[0] + .15, s * .3); punto('luz', x, y, LZ[0])
    if E.niv < 2:
        for x in (-.7, .7): perfil_barra('wood', MAD2, (x, LH1 - .2, LZ[0] - .33), (x, LH1 + .5, LZ[0] - .33), .06, .04)
        caja('wood', 0x8f8468, (0, LH1 + .3, LZ[0] - .36), (1.9, .5, .04), b=.012); letrero('TALLER', 0, LH1 + .3, LZ[0] - .385, .26)
    for s in (-1, 1): c_caja((s * (LW + .02), .95, .05), (.09, 1.9, 9.6)); c_caja((s * 3.5, 2.55, .05), (.4, 1.3, 9.6), mat='tela')
    c_caja((0, 1.9, LZ[5] + .1), (7.8, 3.8, .09)); c_caja((-3.02, .55, 2.3), (.86, .95, 2.4), mat='madera'); c_caja((3.05, .55, -.2), (.86, 1.05, .86), mat='goma')
    c_cil((3.25, 0, 1.75), .3, .95, 'metal'); c_cil((3.28, 0, -1.15), .3, .95, 'metal'); c_cil((2.72, 0, -1.45), .3, .95, 'metal'); c_caja((2.75, .8, 3.2), (.6, 1.5, 1.2), mat='metal', pen=False); c_caja((-3.2, .45, -1.75), (.5, .85, .8), mat='madera'); c_caja((-2.75, .5, 4.05), (.72, .95, .5), mat='metal')
    punto('uso', 0, 0, -5.6)

# ---------- Taller pesado ----------
def _conteiner(x, z, col, largo=6.06, abierta=0):
    """Contenedor hecho pared: marco, chapa nervada y puertas, más liviano que el del puerto."""
    W, H, L = 1.2, 2.55, largo / 2
    with en(x, 0, z):
        for s in (-1, 1):
            for q in (-1, 1): caja('paint', col, (s * (W - .07), H / 2, q * (L - .07)), (.14, H, .14), b=.014); caja('steel', HIERRO, (s * (W - .08), H - .05, q * (L - .08)), (.18, .13, .18), b=.012)
            for y in (.08, H - .06): caja('paint', col, (s * (W - .05), y, 0), (.1, .13, 2 * L - .2), b=.01)
            ondulada('paint', col, 2 * L - .24, H - .26, .28, .04, mov(s * (W - .05), .14, 0, ry=-s * pi / 2), True)
        for q in (-1, 1):
            for y in (.08, H - .06): caja('paint', col, (0, y, q * (L - .05)), (2 * W - .24, .13, .1), b=.01)
        ondulada('paint', col, 2 * W - .24, H - .26, .28, .04, mov(0, .14, L - .06, ry=pi), True); ondulada('paint', col, 2 * L - .2, 2 * W - .1, .3, .022, mov(-W + .05, H - .04, 0, ry=pi / 2, rx=pi / 2), True)
        caja('paint', col, (0, H / 2, -L + .05), (2 * W - .26, H - .28, .05), b=.008)
        if E.niv < 2:
            for q in (-.82, -.28, .28, .82): barra('steel', ACERO, (q, .16, -L - .01), (q, H - .16, -L - .01), .018, 7)
            caja('steel', HIERRO, (0, H / 2, -L + .02), (.02, H - .3, .02), b=0); calco('contenedor', (.55, 1.9, -L + .022), .8, .53, mat='calado')
PZ, PCX = 3.35, 4.32
@prop('obras', 'Taller pesado: piso', 'obra', vida=0, pen=True, mat='madera', lejos=60)
def tp_piso():
    # Vigas de quebracho apretadas con planchas de acero en las huellas, y los dos rieles de la grúa.
    n = (22, 11, 1)[E.niv]
    for i in range(n):
        w = 12.6 / n; z = -6.3 + w * (i + .5); caja('wood', uno((0x6f5a44, 0x7d6549, 0x655240)), (an(.05), .02, z), (6.1 + an(.1), .12, w - (.03 if n > 1 else 0)), b=.012)
        if i % 2: paso()
    for s in (-1, 1):
        for i in range(5 if E.niv < 2 else 1):
            z = -5.05 + i * 2.5 if E.niv < 2 else 0; caja('steel', 0x6d6e66, (s * 1.18, .092, z), (.95, .024, 2.44 if E.niv < 2 else 12.4), b=.005)
            if E.niv == 0:
                for k in range(16): caja('steel', 0x83857b, (s * 1.18 + (.2 if k % 2 else -.2), .107, z - 1.12 + k * .149), (.3, .01, .035), (0, .7 if k % 2 else -.7, 0), b=0)
        paso()
    for s in (-1, 1):
        x = s * 4.35; frente('rust', 0x7a6452, [(x - .09, 0), (x + .09, 0), (x + .09, .025), (x + .02, .04), (x + .02, .1), (x + .045, .11), (x + .045, .15), (x - .045, .15), (x - .045, .11), (x - .02, .1), (x - .02, .04), (x - .09, .025)], -6.4, .1, 0)
        for i in range(8 if E.niv < 2 else 0): caja('wood', 0x5f4d3a, (x, -.02, -6.0 + i * .82), (.72, .1, .24), b=.01)
        for z in (-6.42, .12): caja('paint', AMAR, (x, .2, z), (.2, .24, .1), b=.015)
        paso()
@prop('obras', 'Taller pesado: armazón', 'obra', vida=0, lejos=260)
def tp_marco():
    for s, c in ((-1, 0x6b7350), (1, 0x8a7a58)):
        with clave(): _conteiner(s * PCX, PZ, c)
        c_caja((s * PCX, 1.28, PZ), (2.4, 2.55, 6.06), pen=False); paso()
    # Costillas del techo curvo, apoyadas en los contenedores.
    for z in (.45, 2.4, 4.35, 6.3):
        with clave():
            P = [(-PCX * cos(pi * i / 20), 2.62 + 2.05 * sin(pi * i / 20), z) for i in range(21)]; cano('paint', CANO, P, .05, 7 if E.niv == 0 else 4, 1)
        if E.niv == 0:
            Q = [(p[0] * .945, 2.62 + (p[1] - 2.62) * .885, z) for p in P]; cano('paint', CANO, Q, .026, 5, 1)
            for i in range(1, 20): barra('steel', CANO, P[i], Q[i + (1 if i % 2 else -1)], .012, 4, tapas=False)
        for s in (-1, 1): caja('steel', HIERRO, (s * PCX, 2.6, z), (.4, .06, .3), b=.006)
        paso()
    for i in (3, 7, 10, 13, 17): a = pi * i / 20; barra('steel', CANO, (-PCX * cos(a), 2.62 + 2.05 * sin(a), .45), (-PCX * cos(a), 2.62 + 2.05 * sin(a), 6.3), .026, 6)
    paso()
    # Grúa pórtico: dos patas en A con ruedas sobre el riel, viga doble, carro y gancho.
    for s in (-1, 1):
        x = s * 4.35
        for q in (-1, 1):
            with clave(): perfil_barra('paint', AMAR, (x, .42, -3.2 + q * 1.35), (x, 4.35, -3.2 + q * .28), .17, .17)
            torno('steel', 0x55534c, [(x - .06, .2), (x - .05, .235), (x - .035, .2), (x + .035, .2), (x + .05, .235), (x + .06, .2)], (.35, -3.2 + q * 1.35), 14 if E.niv == 0 else 8, 'x'); caja('paint', AMAR2, (x, .42, -3.2 + q * 1.35), (.24, .26, .5), b=.03)
        perfil_barra('paint', AMAR, (x, .42, -4.55), (x, .42, -1.85), .16, .2); perfil_barra('paint', AMAR, (x, 2.1, -4.05), (x, 2.1, -2.35), .1, .1)
        if E.niv < 2: calco('rayas', (x - s * .086, .42, -3.2), 1.6, .17, s * pi / 2); caja('paint', 0x4a6a80, (x + s * .13, .66, -1.95), (.26, .34, .34), b=.03)
        if E.niv == 0:
            for i in range(9): barra('steel', ACERO, (x + s * .1, .75 + i * .38, -2.0 - i * .098), (x + s * .1, .75 + i * .38, -2.36 - i * .098), .012, 6)
        c_caja((x, .55, -3.2), (.3, .7, 3.1), pen=False); c_caja((x, 2.5, -3.2), (.2, 3.6, 1.5), pen=False); paso()
    for q in (-1, 1):
        with clave():
            z = -3.2 + q * .27
            for y in (4.2, 4.62): caja('paint', AMAR, (0, y, z), (9.5, .05, .2), b=.008)
            caja('paint', AMAR, (0, 4.41, z), (9.5, .4, .03), b=0)
        if E.niv == 0:
            for i in range(13): caja('paint', AMAR2, (-4.5 + i * .75, 4.41, z), (.03, .38, .17), b=0)
    if E.niv < 2: calco('rayas', (-4.1, 4.41, -3.5), 1.2, .3); calco('rayas', (4.1, 4.41, -3.5), 1.2, .3)
    paso()
    caja('paint', 0xa8402f, (.7, 4.78, -3.2), (.95, .3, .8), b=.04); torno('steel', HIERRO, [(.38, .13), (.4, .17), (1.0, .17), (1.02, .13)], (4.98, -3.2), 14, 'x')
    for k in (-.1, .1): barra('steel', 0x3b3b38, (.7 + k, 3.15, -3.2), (.7 + k, 4.8, -3.2), .012, 5)
    caja('paint', AMAR, (.7, 3.02, -3.2), (.34, .36, .2), b=.05); cano('steel', HIERRO, [(.7, 2.86, -3.2), (.7, 2.72, -3.2), (.82, 2.6, -3.2), (.7, 2.48, -3.2), (.57, 2.56, -3.2), (.58, 2.66, -3.2)], .036, 8, 4); punto('gancho', .7, 2.48, -3.2)
@prop('obras', 'Taller pesado', 'obra', vida=1700, pen=True, mat='tela', lejos=260, nota='por el frente salen los blindados')
def tp_techo():
    paso()
    def paño_(z0, z1): return lambda u, v: (lambda a: Vector((-(PCX + .05) * cos(a), 2.6 + 2.12 * sin(a) - .09 * sin(pi * v) * sin(a), z0 + (z1 - z0) * v)))(pi * (.0 + u))
    for i, (z0, z1) in enumerate(((.2, 2.4), (2.4, 4.35), (4.35, 6.5))):
        with clave(): tela('lona', (LONA2, LONA, LONA2)[i], paño_(z0, z1), 24, 6)
        paso()
    # Fondo: baja hasta el piso entre los contenedores y, a los costados, cierra la media luna sobre ellos.
    with clave(): tela('lona', LONA3, lambda u, v: (lambda x: (lambda y0: Vector((x, y0 + v * (2.6 + 2.1 * max(0, 1 - (x / (PCX + .05)) ** 2) ** .5 - y0), 6.42 + .05 * sin(u * 24) * (1 - v * .7))))(.12 if abs(x) < 3.2 else 2.5))((u - .5) * 2 * (PCX + .04)), 34, 6)
    paso()
    # Red de camuflaje tendida del techo a los costados del frente.
    for s in (-1, 1): paño('red', lambda u, v: Vector((s * (3.0 + u * 2.5), 3.35 - .75 * u * u - v * (1.0 + .5 * u) - .16 * sin(pi * v) * sin(pi * u), .25 - .5 * v - .12 * sin(u * 7))), 8, 6, 'calado', 2, 1)
    # Bogie con ruedas de tanque, oruga desplegada y eslabones de repuesto.
    if E.niv < 2:
        for i in range(17 if E.niv == 0 else 1):
            if E.niv: caja('steel', 0x4e4a42, (2.72, .13, -.3), (.5, .05, 2.6), b=0)
            else: caja('steel', 0x4e4a42, (2.72, .13, -1.55 + i * .16), (.5, .05, .13), (an(.05), 0, 0), b=.008); caja('goma', NEGRO, (2.6, .165, -1.55 + i * .16), (.18, .03, .09), b=.006); caja('goma', NEGRO, (2.84, .165, -1.55 + i * .16), (.18, .03, .09), b=.006)
    for i in range(3): neumatico(-2.75, .2 + i * .2, .15, .36, .18, 'y', 0x33322e)
    if E.niv == 0: [torno('steel', 0x6b6d64, [(.1 + i * .2, .2), (.12 + i * .2, .12), (.28 + i * .2, .12), (.3 + i * .2, .2)], (-2.75, .15), 14, 'y') for i in range(3)]
    paso()
    # Motor en su caballete.
    with en(-2.55, .08, 2.6, ry=pi / 2):
        for s in (-1, 1): perfil_barra('paint', AMAR2, (s * .42, 0, -.35), (s * .42, .5, 0), .07, .07); perfil_barra('paint', AMAR2, (s * .42, 0, .35), (s * .42, .5, 0), .07, .07)
        caja('steel', 0x5a5a53, (0, .72, 0), (1.15, .5, .62), b=.04); caja('paint', 0x6b7350, (0, 1.0, 0), (1.0, .14, .3), b=.03); torno('steel', ACERO, [(.58, .24), (.62, .28), (.66, .24), (.67, .08)], (.72, 0), 18, 'x')
        if E.niv == 0:
            for i in range(6): caja('steel', 0x45443e, (-.42 + i * .165, .93, -.24), (.11, .16, .13), b=.015); cano('burnt', 0x6a5a4e, [(-.42 + i * .165, .85, .3), (-.42 + i * .165, .82, .42), (-.36 + i * .165, .66, .46)], .028, 6, 2)
            barra('burnt', 0x6a5a4e, (-.5, .62, .47), (.55, .62, .47), .05, 9); torno('goma', NEGRO, [(-.68, .13), (-.6, .13)], (.62, .1), 12, 'x')
    paso()
    # Cajones de munición de cañón, con las vainas a la vista.
    for i in range(3): cajon(1.15, .3, .42, (OLIVA, MAD, OLIVA2)[i], 2.62, .08 + (i // 2) * .31, 2.35 + (i % 2) * .46, .04 * (i - 1), 'sum_ru' if i == 1 else None)
    if E.niv < 2:
        for i in range(4): torno('steel', 0xb08a4a, [(2.05, .05), (2.08, .062), (2.62, .06), (2.72, .042)], (.76, 2.18 + i * .13), 10, 'x'); torno('paint', 0x5f6a45, [(2.72, .042), (2.9, .04), (3.06, .012)], (.76, 2.18 + i * .13), 10, 'x')
    for i, (x, z, c) in enumerate(((2.75, 5.7, 0x4a6a80), (2.68, 5.05, OLIVA))): bidon_(x, z, .08, c, marca_=i == 1)
    paso()
    # Equipo de soldar con sus dos tubos en el carrito.
    with en(-2.7, .08, 4.6, ry=pi / 2 + .2):
        caja('paint', 0x8a3a2c, (0, .12, .02), (.5, .04, .34), b=.01); tubo_gas(-.13, .02, 0x4a6a80, .14); tubo_gas(.13, .02, 0x8a3a2c, .14, 1.2, .125); cano('steel', HIERRO, [(-.24, .12, .17), (-.24, 1.15, .2), (-.24, 1.3, .32), (.24, 1.3, .32), (.24, 1.15, .2), (.24, .12, .17)], .016, 6, 3)
        for s in (-1, 1): torno('goma', NEGRO, [(s * .28 - .03, .13), (s * .28 + .03, .13)], (.13, .15), 12, 'x')
        if E.niv == 0: cano('goma', 0x2f5a3c, [(-.13, 1.5, -.05), (-.2, 1.2, -.2), (-.05, .7, -.24), (.2, .5, -.2), (.3, .9, -.1), (.1, 1.0, -.14)], .012, 5, 4); cano('goma', 0x8a3a2c, [(.13, 1.36, -.05), (.0, 1.1, -.22), (-.1, .6, -.26), (.18, .42, -.24), (.33, .85, -.14)], .012, 5, 4)
    tacho_herramientas(-2.72, 5.75, pi / 2, 0x3f5f78)
    paso()
    for s in (-1, 1): reflector(s * 3.6, 2.95, .1, s * .25); punto('luz', s * 3.6, 2.95, -.05)
    muro_bolsas([(-5.35, -.25), (-3.5, -.2)], 3, basta=True); muro_bolsas([(3.5, -.2), (5.35, -.25)], 3, basta=True)
    if E.niv < 2: caja('wood', 0x8f8468, (0, 4.86, .12), (2.2, .5, .04), (.0, 0, 0), b=.012); letrero('TALLER', 0, 4.86, .095, .3)
    c_caja((0, 2.2, 6.42), (6.2, 4.3, .09)); c_caja((0, 4.2, 3.35), (6.2, .8, 6.1)); c_caja((-2.75, .4, .15), (.72, .75, .72), mat='goma'); c_caja((-2.55, .6, 2.6), (.75, 1.1, 1.2), mat='metal', pen=False); c_caja((2.62, .4, 2.58), (1.15, .7, .9), mat='madera'); c_cil((2.75, 0, 5.7), .3, .96, 'metal'); c_cil((2.68, 0, 5.05), .3, .96, 'metal'); c_caja((-2.7, .7, 4.6), (.45, 1.4, .6), mat='metal'); c_caja((-2.72, .5, 5.75), (.5, .95, .72), mat='metal')
    for s in (-1, 1): c_caja((s * 4.42, .26, -.22), (1.9, .5, .42), mat='tierra', pen=False)
    punto('uso', 0, 0, -6.8)

# ---------- Arsenal de campaña ----------
def _fusil(x, y, z, k=0, rx=.14, acostado=False):
    m = ('wood', 'plastico', 'plastico')[k % 3]; c = (0x8a5a38, 0x33342f, 0x5c5f48)[k % 3]; F = 0x3b3c39
    with en(x, y, z, rx=rx, rz=pi / 2 if acostado else 0):
        lado(m, c, [(-.07, 0, .01), (.07, .0, .01), (.035, .3), (-.03, .3)], .035, .006); lado('steel', F, [(-.045, .28), (.045, .28), (.045, .5), (-.03, .52)], .034, .005); lado(m, c, [(-.03, .5), (.035, .5), (.028, .74), (-.025, .74)], .042, .006); barra('steel', F, (0, .5, 0), (0, .98, 0), .009, 6)
        if E.niv < 2: lado('steel', F, [(-.045, .42), (-.05, .36), (-.19, .4, .01), (-.18, .46, .01)], .024, .003); lado(m, c, [(-.04, .32), (-.04, .27), (-.13, .24, .01), (-.12, .29)], .026, .004)
        if E.niv == 0 and k % 3: torno('steel', F, [(.36, .013), (.38, .017), (.47, .017), (.5, .021)], (0, .068), 9, 'y')
        if E.niv == 0 and k % 3 == 2: barra('steel', 0x2b2b28, (0, .98, 0), (0, 1.14, 0), .017, 9)
def _poste(x, z, h, gx=0, gz=0): cano('wood', uno((MAD, MAD2, MAD3)), [(x, -.1, z), (x + gx * .35, h * .5, z + gz * .35), (x + gx, h, z + gz)], .055, 7 if E.niv == 0 else 4, 3, .042)
def _alto(x, z): return 2.95 - .055 * x * x - (.075 if z > .4 else .028) * (z - .4) * (z - .4) - .12 * abs(sin(x * 1.5)) * abs(cos(z * 1.3)) - (1.5 * max(0, abs(x) - 3.35) + 1.5 * max(0, z - 2.75) + .25 * max(0, -z - 2.4))
@prop('obras', 'Arsenal de campaña: piso', 'obra', vida=0, pen=True, mat='madera', lejos=50)
def ta_piso():
    for x in (-2.6, 0, 2.6): perfil_barra('wood', MAD2, (x, -.05, -2.3), (x, -.05, 2.65), .16, .16)
    paso(); n = (14, 7, 1)[E.niv]
    for i in range(n):
        w = 5.0 / n; tablon(-3.0 + an(.08), 3.0 + an(.08), .05, -2.3 + w * (i + .5), w - (.02 if n > 1 else 0)); paso()
    cajon(1.0, .46, .55, OLIVA, 2.35, .075, 2.2, .05, 'sum_us'); cajon(.86, .4, .5, MAD, -2.4, .075, 2.25, -.08, 'sum_ru'); paso()
@prop('obras', 'Arsenal de campaña: armazón', 'obra', vida=0, lejos=140, mat='madera')
def ta_marco():
    # Parapeto de bolsas en U con las esquinas redondeadas y postes de tronco.
    P = [(-3.45, -1.9), (-3.5, -.4), (-3.5, 1.4), (-3.2, 2.45), (-2.4, 2.95), (-.8, 3.05), (.8, 3.05), (2.4, 2.95), (3.2, 2.45), (3.5, 1.4), (3.5, -.4), (3.45, -1.9)]
    for f in range(5 if E.niv < 2 else 1):
        if E.niv < 2:
            with en(0, f * .165, 0): muro_bolsas(P, 1, basta=True)
        else: muro_bolsas(P, 5)
        paso()
    for x, z, h, gx, gz in ((-3.1, -2.35, 2.55, .12, .1), (3.1, -2.35, 2.55, -.12, .1), (-3.0, 2.5, 2.3, .1, -.1), (3.0, 2.5, 2.3, -.1, -.1), (0, 2.6, 2.75, 0, -.1)): _poste(x, z, h, gx, gz); c_cil((x, 0, z), .07, h - .1, 'madera', False); paso()
    for a, b in (((-3.0, 2.48, -2.27), (3.0, 2.48, -2.27)), ((-2.92, 2.24, 2.42), (2.92, 2.24, 2.42)), ((-3.0, 2.45, -2.25), (-2.92, 2.25, 2.4)), ((3.0, 2.45, -2.25), (2.92, 2.25, 2.4))): barra('wood', MAD2, a, b, .038, 7)
    paso()
    for s in (-1, 1): c_caja((s * 3.5, .42, .2), (.55, .82, 4.4), mat='tierra', pen=False); c_caja((s * 2.95, .42, 2.62), (.9, .82, .75), mat='tierra', pen=False)
    c_caja((0, .42, 3.03), (5.2, .82, .55), mat='tierra', pen=False)
@prop('obras', 'Arsenal de campaña', 'obra', vida=700, pen=True, mat='madera', lejos=200, nota='punto para cambiar de equipo')
def ta_red():
    paso()
    # Estantería curva de fusiles contra el fondo: tres cuerpos en abanico.
    for k, (x, z, g) in enumerate(((-1.95, 1.85, .42), (0, 2.2, 0), (1.95, 1.85, -.42))):
        with en(x, .075, z, ry=g):
            for s in (-1, 1): lado('wood', MAD2, [(-.3, 0, .02), (.24, 0, .02), (.24, 1.7, .06), (.06, 1.78, .06), (-.02, 1.1, .1), (-.3, .3, .06)], .04, .005, x=s * .82)
            caja('wood', MAD, (0, .22, -.05), (1.6, .05, .42), b=.01); caja('wood', MAD2, (0, 1.02, .06), (1.6, .07, .06), b=.012); caja('wood', MAD, (0, 1.66, .12), (1.6, .05, .26), b=.01); caja('wood', 0x7d7a58, (0, .95, .23), (1.6, 1.45, .025), b=0)
            for i in range((6, 4, 0)[E.niv]): _fusil(-.62 + i * (1.24 / (5 if E.niv == 0 else 3)), .245, -.02, i + k)
            if E.niv < 2:
                for i in range(4): caja('paint', (OLIVA, OLIVA2, 0x7d6a48)[(i + k) % 3], (-.55 + i * .37, 1.77, .12), (.28, .17, .15), (0, an(.15), 0), b=.01)
            punto('fusiles', x, .3, z, g)
        paso()
    # Mostrador de cajones con miras, silenciadores y láseres sobre un paño.
    with en(-1.2, .075, -1.35, ry=.06):
        for i in range(3): cajon(.92, .42, .6, (OLIVA, MAD, OLIVA2)[i], -.95 + i * .95, 0, 0, an(.03), 'sum_us' if i == 0 else None, manija=i != 1); cajon(.92, .42, .6, (MAD, OLIVA, MAD3)[i], -.95 + i * .95, .42, .01, an(.03), 'sum_ru' if i == 1 else None, manija=False)
        tela('lona', 0x5c5f48, lambda u, v: Vector(((u - .5) * 2.5, .852 + .012 * sin(u * 19) * cos(v * 7) - max(0, .1 - v) * 2.6, -.36 + v * .62)), 16, 6)
        if E.niv < 2:
            for i in range(3): torno('steel', 0x2f302c, [(-1.02 + i * .3, .03), (-.98 + i * .3, .036), (-.9 + i * .3, .022), (-.82 + i * .3, .022), (-.77 + i * .3, .032), (-.75 + i * .3, .03)], (.905, .02 + i * .02), 10, 'x'); caja('steel', 0x2f302c, (-.88 + i * .3, .872, .02 + i * .02), (.09, .03, .03), b=.004)
            for i in range(4): barra('steel', (0x2b2b28, 0x4a4b45)[i % 2], (.05 + i * .1, .885, -.14), (.03 + i * .1, .885, .06), .02, 10)
            for i in range(3): caja('steel', 0x3b3c39, (.58 + i * .16, .885, -.02), (.07, .045, .1), (0, .3 * i, 0), b=.008); caja('glow', (0xd84a3a, 0x58c46a, 0xd84a3a)[i], (.58 + i * .16 - .0 , .885, -.075), (.016, .016, .006), (0, 0, 0), b=0)
            for i in range(3): caja('plastico', 0x33342f, (1.02 + i * .1, .87, .03), (.06, .035, .2), (0, .2, 0), b=.01)
    paso()
    # Cascos y chalecos en el perchero, cajas de munición apiladas y una lona de repuesto enrollada.
    with en(2.35, .075, -.9, ry=-pi / 2 + .15):
        for s in (-1, 1): perfil_barra('wood', MAD2, (s * .6, 0, -.22), (s * .6, 1.62, 0), .05, .05); perfil_barra('wood', MAD2, (s * .6, 0, .22), (s * .6, 1.62, 0), .05, .05)
        barra('wood', MAD, (-.7, 1.6, 0), (.7, 1.6, 0), .025, 7)
        for i in range(3 if E.niv < 2 else 1):
            x = -.42 + i * .42; caja('lona', (OLIVA2, 0x8d7f60, OLIVA)[i], (x, 1.22, 0), (.36, .52, .1), b=.04)
            if E.niv == 0: [caja('lona', (OLIVA, 0x9b8c6a, OLIVA2)[i], (x - .11 + q * .11, 1.1, -.07), (.095, .17, .05), b=.012) for q in range(3)]; torno('paint', (OLIVA2, 0x9b8c6a, OLIVA)[i], [(1.62, .13), (1.63, .148), (1.67, .143), (1.74, .118), (1.79, .06), (1.8, .01)], (x, 0), 14, 'y')
    paso()
    for i, (x, y, z, c) in enumerate(((2.5, .075, .55, OLIVA), (2.45, .335, .6, MAD), (2.55, .075, 1.05, OLIVA2), (-2.75, .075, .4, OLIVA), (-2.7, .335, .45, OLIVA2), (-2.75, .075, .95, MAD))): cajon(.78, .26, .42, c, x, y, z, pi / 2 + an(.12), 'sum_us' if i == 0 else None)
    if E.niv == 0:
        for i in range(12): torno('steel', 0xb08a4a, [(.62, .011), (.68, .011), (.695, .006)], (-2.82 + (i % 6) * .045, .3 + (i // 6) * .05), 6, 'y')
    paso()
    # Red de camuflaje: cubre todo y cae por los costados. Lámpara colgada del centro.
    for i in range(3): paño('red', lambda u, v: (lambda x, z: Vector((x, max(.95, _alto(x, z)), z)))((u - .5) * 8.0, -3.3 + (i + v) * 2.2), 16, 6, 'calado', 3, 1); paso()
    for s in (-1, 1): _tirante((s * 3.6, 2.0, -2.9), (s * 4.0, 0, -3.3)); _tirante((s * 3.5, 1.7, 2.9), (s * 4.0, 0, 3.35))
    cano('goma', NEGRO, [(0, 2.72, 2.4), (.05, 2.55, 1.2), (0, 2.4, .1)], .01, 5, 3); torno('paint', OLIVA2, [(2.18, .17), (2.2, .16), (2.32, .05), (2.42, .03)], (0, .1), 14, 'y'); torno('glow', 0xffe2a8, [(2.13, .02), (2.16, .06), (2.21, .06)], (0, .1), 10, 'y'); punto('luz', 0, 2.1, .1)
    if E.niv < 2: caja('wood', 0x8f8468, (0, 2.42, -2.42), (1.7, .38, .035), b=.012); letrero('ARSENAL', 0, 2.42, -2.445, .2)
    for x, z, g in ((-1.95, 1.9, .42), (0, 2.25, 0), (1.95, 1.9, -.42)): c_caja((x, .95, z), (1.6, 1.8, .42), g)
    c_caja((-1.2, .5, -1.35), (2.9, .86, .62)); c_caja((2.35, .85, -.9), (.36, 1.6, 1.3), mat='tela'); c_caja((2.5, .33, .78), (.5, .55, 1.0)); c_caja((-2.73, .33, .68), (.5, .55, 1.0)); c_caja((0, 2.62, 0), (6.4, .3, 5.0), mat='tela')
    punto('uso', .9, 0, -.4)

# ---------- Restos ----------
def ruina(partes, tope, cae, semilla):
    """Las mismas piezas, vencidas hacia un lado, quemadas y con faltantes."""
    for f in partes: f()
    if E.niv == 0: E.cols.clear()
    if E.niv == 0: E.puntos.clear()
    R = np.random.default_rng(semilla); out = []
    for t, m, c, me, d in T.PIECES:
        V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); lo, hi = V.min(0), V.max(0); ce = (lo + hi) / 2; alto = hi[1] > .3; t = t & 3
        if m in ('glow', 'calco') or (alto and R.random() < .3 and not t & 2) or (m == 'calado' and R.random() < .5) or (m == 'lona' and alto and R.random() < .4) or (not t & 2 and float(np.sort(hi - lo)[-1]) < .16): continue
        if alto:
            # Más caído cuanto más arriba estaba, corrido hacia donde se venció y con cada pieza torcida.
            y = V[:, 1]; k = np.clip(y / tope, 0, 1.2); V[:, 1] = np.where(y < .3, y, .3 + (y - .3) * (.1 + .24 * R.random() + .16 * np.abs(np.sin(V[:, 2] * 1.3 + V[:, 0])))); V[:, 0] += cae[0] * k ** 1.5 + .12 * np.sin(V[:, 1] * 9 + V[:, 2] * 4); V[:, 2] += cae[1] * k ** 1.5 + .1 * np.sin(V[:, 0] * 5)
            if not t & 2: a = R.normal(0, .22); V[:, 1] += np.abs(V[:, 0] - ce[0]) * a * .3; V[:, 1] = np.maximum(V[:, 1], .02)
        me.vertices.foreach_set('co', V.reshape(-1)); me.update()
        q = .22 + .3 * R.random(); g = ((c >> 16 & 255) * .3 + (c >> 8 & 255) * .59 + (c & 255) * .11)
        c2 = sum(int(max(18, min(255, ((c >> s & 255) * .35 + g * .65) * q + (22 if s == 16 else 10 if s == 8 else 4)))) << s for s in (16, 8, 0))
        out.append((t, m if m in ('calado', 'saco', 'wood') else 'burnt', c2, me, False))
    T.PIECES[:] = out
    for _ in range((26, 8, 3)[E.niv]): x, z = az(-3.4, 3.4), az(-4, 4); caja('burnt', 0x3a322b, (x, az(.02, .1), z), (az(.1, .7), az(.02, .06), az(.08, .4)), (an(.4), an(3), an(.4)), b=0)
@prop('obras', 'Restos del taller liviano', 'restos', pen=True, lejos=160)
def tl_ruina(): ruina((tl_piso, tl_marco, tl_lona), 4.2, (1.1, .5), 5); c_caja((-1.6, .3, 1.2), (3.4, .5, 5.0)); c_caja((2.6, .4, 1.4), (1.8, .75, 4.4))
@prop('obras', 'Restos del taller pesado', 'restos', pen=False, lejos=180)
def tp_ruina(): ruina((tp_piso, tp_marco, tp_techo), 5, (-.9, -.6), 9); [c_caja((s * 4.3, .5, 3.3), (2.4, .95, 6.0)) for s in (-1, 1)]; c_caja((0, .35, -3.4), (8.4, .6, .8))
@prop('obras', 'Restos del arsenal de campaña', 'restos', pen=True, mat='madera', lejos=120)
def ta_ruina(): ruina((ta_piso, ta_marco, ta_red), 3, (.5, .7), 3); c_caja((0, .35, 2.4), (6.2, .6, 1.2)); c_caja((-3.4, .3, .2), (.6, .55, 4.2), mat='tierra'); c_caja((3.4, .3, .2), (.6, .55, 4.2), mat='tierra')
