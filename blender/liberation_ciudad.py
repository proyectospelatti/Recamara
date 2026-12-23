# Grupo ciudad: calles, plaza, autos civiles y techos.
from liberation import *
from liberation_base import cajon, MAD, MAD2, MAD3, HIERRO, ACERO, GRIS, NEGRO, HORM
VERDE_P, AZUL_P, CREMA = 0x3f5a4a, 0x4a6a80, 0xd8d0ba

# ---------- Autos ----------
class Q: si = False          # quemado
def _p(mat='auto'): return 'burnt' if Q.si else mat
def _c(c, q=0x4a3f36): return q if Q.si else c
def _rueda(r, w, x, y, z, llanta):
    if not Q.si: return rueda(r, w, x, y, z, llanta)
    s = 1 if x > 0 else -1; q = r * .68; h = w / 2 * s
    torno('burnt', 0x4a3a2e, sorted([(x - h, q * .92), (x - h * .8, q), (x - h * .5, q * .84), (x + h * .5, q * .84), (x + h * .8, q), (x + h, q * .92)] if h > 0 else [(x + h, q * .92), (x + h * .8, q), (x + h * .5, q * .84), (x - h * .5, q * .84), (x - h * .8, q), (x - h, q * .92)]), (q + .01, z), 18, 'x'); torno('burnt', 0x2c231c, sorted([(x + h * .3, q * .8), (x + h * .8, q * .2)]), (q + .01, z), 12, 'x')
def _hundir(): return .1 if Q.si else 0
def carroceria(P, W, ruedas, col, y0=.22, r=.4, afina=None, cort=()):
    """Cuerpo: perfil de costado P (z, y, radio) con pasos de rueda; afina(x, y, z) da la curva del costado."""
    n = {0: .16, 1: .0, 2: 0}[E.niv]; c = [c_cilindro('x', (y, z), r, -W, W, 16 if E.niv == 0 else 10) for y, z in ruedas] if E.niv < 2 else []
    me = malla(redondear(P), -W / 2, W / 2, 'x')
    if n:
        # Más cuadernas a lo ancho para poder curvar capó, techo y baúl.
        bm = bmesh.new(); bm.from_mesh(me)
        for x in (-.42, -.28, .28, .42): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(x * W, 0, 0), plane_no=(1, 0, 0))
        bm.to_mesh(me); bm.free()
    o = marca(); cerrar(me, _p(), col, .06, cortes=c, vueltas=2, angulo=50, desgaste=False, liso=42); me = T.PIECES[o][3]
    if afina:
        for v in me.vertices: v.co = afina(v.co)
        me.update()
        if E.niv < 1: me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(42))
    return me
def _vidrio(V, F=None):
    if Q.si: return
    libre('vidrio', 0x3f4e50, V, F or [tuple(range(len(V)))])
def _cupula(base, techo, col, parantes, grueso=.055, montantes=()):
    """Habitáculo: base y techo son cuatro esquinas (x de media trocha, y, z) adelante y atrás; vidrios entre parantes."""
    (xb, yb, zf, zr), (xt, yt, tf, tr) = base, techo
    p = lambda s, k, t: Vector((s * (xb + (xt - xb) * t), yb + (yt - yb) * t, (zf + (tf - zf) * t) if k == 0 else (zr + (tr - zr) * t)))
    m = p; g = grueso
    with clave():
        # Techo abombado.
        nu, nv = (6, 6) if E.niv == 0 else (2, 2); tela(_p(), col, lambda u, v: Vector(((u - .5) * 2 * (xt + .02), yt + .05 * (1 - (2 * u - 1) ** 4) * (1 - .5 * (2 * v - 1) ** 4) - (.09 * sin(pi * u) * sin(pi * v) if Q.si else 0), tf - .03 + v * (tr - tf + .06))), nu, nv)
        for s in (-1, 1):
            for k in (0, 1): perfil_barra(_p(), col, p(s, k, -.03), p(s, k, 1.02), g, g * 1.2)
            perfil_barra(_p(), col, p(s, 0, 1), p(s, 1, 1), g, g)
            for q in montantes: a = p(s, 0, 0).lerp(p(s, 1, 0), q); b = p(s, 0, 1).lerp(p(s, 1, 1), q); perfil_barra(_p(), _c(NEGRO), a, b, .05, .07)
        for k in (0, 1): perfil_barra(_p(), col, p(-1, k, 1), p(1, k, 1), g, g)
        for k in (0, 1): _vidrio([p(-1, k, 0), p(1, k, 0), p(1, k, 1), p(-1, k, 1)])
        for s in (-1, 1): _vidrio([p(s, 0, 0), p(s, 1, 0), p(s, 1, 1), p(s, 0, 1)])
    return p
def _butacas(filas, y, w=.5, x=.36):
    """Solo se ven cuando el auto está quemado y sin vidrios."""
    if not Q.si or E.niv == 2: return
    for z in filas:
        for s in (-1, 1):
            caja('burnt', 0x3a2f27, (s * x, y, z), (w, .1, .45), b=.0); 
            for k in range(3 if E.niv == 0 else 1): cano('burnt', 0x5a4636, [(s * x - w / 2 + .04, y + .05, z + .2 + k * .01), (s * x - w / 2 + .06, y + .52, z + .32), (s * x + w / 2 - .06, y + .52, z + .32), (s * x + w / 2 - .04, y + .05, z + .2)], .016, 5, 1)
def _luces(z0, z1, W, y, y2=None, w=.34, h=.15, patente=.42, cur=0):
    if Q.si: 
        for s in (-1, 1): caja('goma', 0x14110f, (s * (W / 2 - w / 2 - .06), y, z0 + .012), (w * .9, h * .9, .02), b=0)
        return
    y2 = y2 or y
    for s in (-1, 1):
        calco('faro', (s * (W / 2 - w / 2 - .05), y, z0 + cur), w, h, -s * cur * 3.6); calco('faro_rojo', (s * (W / 2 - w / 2 - .05), y2, z1 - cur), w, h, pi + s * cur * 3.6)
    calco('patente', (0, patente, z0 - .012), .42, .14) if E.niv < 2 else None; calco('patente', (0, patente + .06, z1 + .012), .42, .14, pi) if E.niv < 2 else None

def _paragolpes(mat, col, x, z0, z1, y0, y1):
    """Paragolpes que envuelve las esquinas: sección redondeada a lo largo de una curva en planta."""
    s = 1 if z0 > 0 else -1; k = abs(z0 - z1); C = [(-x, z1), (-x, z0 - s * k * .45), (-x * .9, z0 - s * k * .18), (-x * .5, z0 - s * .02), (0, z0), (x * .5, z0 - s * .02), (x * .9, z0 - s * k * .18), (x, z0 - s * k * .45), (x, z1)]
    if E.niv == 2: C = [C[1], C[3], C[5], C[7]]
    S = [(0, 0), (.0, 1), (.7, 1), (1, .75), (1, .25), (.7, 0)] if E.niv < 2 else [(0, 0), (0, 1), (1, 1), (1, 0)]; V = []
    for i, (a, b) in enumerate(C):
        p, q = Vector(C[max(0, i - 1)]), Vector(C[min(len(C) - 1, i + 1)]); d = (q - p).normalized(); n = Vector((d.y, -d.x)) * (1 if s < 0 else -1)
        V += [Vector((a, 0, b)) + Vector((n.x, 0, n.y)) * (u - .5) * .1 + Vector((0, y0 + (y1 - y0) * v, 0)) for u, v in S]
    m = len(S); F = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(len(C) - 1) for j in range(m)] + [tuple(range(m)), tuple(range(len(V) - m, len(V)))]; libre(mat, col, V, F)
def _arco(col, x, y, z, r, w):
    """Labio del guardabarros sobre la rueda."""
    if E.niv == 2: return
    n = 12 if E.niv == 0 else 6; s = 1 if x > 0 else -1; V = []
    for i in range(n + 1): a = -.12 + (pi + .24) * i / n; V += [(x + s * u, y + R_ * sin(a), z + R_ * cos(a)) for u, R_ in ((-.04, r - .02), (w * .8, r), (w, r + .035), (-.01, r + .12))]
    with tinte() if not Q.si else contextlib.nullcontext(): libre(_p(), col, V, [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(n) for j in range(3)])

def _sedan():
    W, L = 1.74, 2.2; dy = -_hundir()
    curva_ = lambda c: Vector((c.x * (1 - .045 * max(0, abs(c.z) - 1.35) ** 1.3 * 2 - .07 * max(0, .5 - c.y) - .06 * max(0, c.y - .72) * 2.2), c.y - .05 * (abs(c.x) / (W / 2)) ** 2.4 * (c.y > .7), c.z - math.copysign(.12, c.z) * (abs(c.x) / (W / 2)) ** 2 * (abs(c.z) > 1.9)))
    with en(0, dy, 0):
        with tinte() if not Q.si else contextlib.nullcontext():
            col = _c(0xffffff, 0x5a4a3c)
            P = [(-2.2, .3, .06), (-2.22, .62, .1), (-2.1, .78, .1), (-.95, .93, .2), (1.35, .97, .3), (2.12, .93, .12), (2.2, .72, .1), (2.18, .32, .06), (1.6, .2), (-1.6, .2)]
            with clave(): carroceria(P, W, ((.31, -1.35), (.31, 1.32)), col, r=.38, afina=curva_)
            _cupula((.76, .92, -.92, 1.52), (.56, 1.42, -.2, .92), col, 0, montantes=(.5,))
        for q in (-1, 1): _paragolpes(_p('plastico'), _c(0x3a3b39), W * .5 + .015, q * 2.27, q * 1.86, .27, .5)
        for x in (-1, 1):
            for z in (-1.35, 1.32): _arco(col, x * (W / 2 - .035), .31, z, .385, .05)
        if E.niv < 2:
            _luces(-2.175, 2.19, W - .12, .67, .76, .36, .15, .43, .055)
            if not Q.si:
                calco('parrilla', (0, .66, -2.215), .62, .15)
                for s in (-1, 1):   # espejos, manijas, junta de puertas y zócalo
                    caja('plastico', NEGRO, (s * .9, .98, -.62), (.17, .11, .07), (0, 0, 0), b=.025)
                    if E.niv == 0:
                        for z in (-.05, .95): caja('steel', NEGRO, (s * .853, .82, z), (.02, .025, .15), b=.004)
                        for z in (-.85, .22, 1.02): perfil_barra('goma', NEGRO, (s * .866, .3, z), (s * .842, .9, z), .008, .012)
                        caja('plastico', 0x3a3b39, (s * .845, .26, 0), (.03, .07, 1.85), b=.01)
                for x in (-.34, .3): barra('goma', NEGRO, (x, .945, -.95), (x + .5, .99, -.88), .008, 4)
        for x in (-.76, .76):
            for z in (-1.35, 1.32): _rueda(.31, .19, x, .31 - dy, z, 0x9a9c97)
        _butacas((-.1, .85), .55)
        if Q.si: caja('burnt', 0x2a231d, (0, .4, .3), (1.4, .04, 2.6), b=0)
    c_caja((0, .56 + dy, 0), (1.76, .74, 4.4)); c_caja((0, 1.14 + dy, .35), (1.3, .5, 1.9), pen=True)
COL_AUTO = [0xb9b3a3, 0x7d2f28, 0x35546b, 0x5c6650, 0xb08a4a, 0x47494a]
@prop('ciudad', 'Sedán', 'vehiculo', vida=300, color=COL_AUTO, lejos=280)
def sedan(): Q.si = False; _sedan()
@prop('ciudad', 'Sedán quemado', 'vehiculo', lejos=180)
def sedan_quemado(): Q.si = True; _sedan(); Q.si = False
def _camioneta():
    W = 1.86; dy = -_hundir()
    f = lambda c: Vector((c.x * (1 - .05 * max(0, .55 - c.y) - .035 * max(0, abs(c.z) - 1.7) * 2), c.y - .04 * (abs(c.x) / (W / 2)) ** 3 * (c.y > .9 and c.z < 0), c.z - math.copysign(.08, c.z) * (abs(c.x) / (W / 2)) ** 2 * (c.z < -2.2)))
    with en(0, dy, 0):
        col = _c(0xffffff, 0x5e4c3c)
        with tinte() if not Q.si else contextlib.nullcontext():
            with clave(): carroceria([(-2.55, .42, .05), (-2.58, .85, .1), (-2.45, 1.06, .1), (-1.25, 1.14, .15), (.42, 1.16), (.42, .42), (-1.0, .4)], W, ((.4, -1.62),), col, r=.48, afina=f)
            _cupula((.82, 1.12, -1.18, .4), (.64, 1.72, -.5, .3), col, 0, montantes=(.62,))
            # Caja de carga con paredes, tapa y guardabarros.
            for s in (-1, 1): 
                with clave(): lado(_p(), col, [(.46, .5), (.46, 1.14, .02), (2.58, 1.14, .04), (2.6, .5, .04)], .07, .02, x=s * (W / 2 - .045), cortes=[c_cilindro('x', (.4, 1.55), .47, -2, 2, 20 if E.niv == 0 else 10)] if E.niv < 2 else [])
                caja(_p(), col, (s * .67, .83, 1.55), (.24, .34, .98), b=.05) if E.niv < 2 else None
            caja(_p(), col, (0, .84, .48), (W - .16, .62, .05), b=.01); caja(_p(), col, (0, .83, 2.56), (W - .14, .6, .06), (.0, 0, 0) if not Q.si else (.9, 0, 0), b=.02)
        caja(_p(), _c(0x4c4d49), (0, .6, 1.52), (W - .16, .05, 2.1), b=0); caja(_p(), _c(NEGRO), (0, .46, .5), (.9, .14, 4.4), b=0)
        for i in range(5 if E.niv == 0 else 0): caja(_p(), _c(0x4c4d49), (-.36 + i * .18, .632, 1.52), (.05, .015, 2.05), b=0)
        for q in (-1, 1): _paragolpes(_p('steel'), _c(0x6b6c67), W * .5 + .02, q * 2.7, q * 2.3, .44, .66)
        for x in (-1, 1):
            for z in (-1.62, 1.55): _arco(col, x * (W / 2 - .02), .4, z, .485, .07)
        if E.niv < 2:
            _luces(-2.548, 2.6, W - .1, .9, .84, .3, .18, .56, .02)
            if not Q.si:
                calco('parrilla', (0, .88, -2.592), .9, .24)
                for s in (-1, 1): caja('plastico', NEGRO, (s * 1.01, 1.2, -.86), (.17, .2, .07), b=.03); caja('steel', NEGRO, (s * .925, .98, .12), (.02, .03, .16), b=.004); caja('plastico', NEGRO, (s * .92, .42, -.35), (.14, .05, 1.5), b=.015)
                for z in (.7, 1.9):   # barra antivuelco y rueda de auxilio
                    pass
                cano('steel', NEGRO, [(-.8, .65, .62), (-.78, 1.55, .6), (-.66, 1.72, .6), (.66, 1.72, .6), (.78, 1.55, .6), (.8, .65, .62)], .03, 8, 2)
                with en(.0, .74, 1.15, rz=pi / 2): rueda(.36, .22, 0, 0, 0, 0x8a8d88, bulones=0)
                cajon(.6, .36, .5, MAD, -.45, .63, 2.1, .2, manija=False)
        for x in (-.82, .82):
            for z in (-1.62, 1.55): _rueda(.4, .26, x, .4 - dy, z, 0x8a8d88)
        _butacas((-.4,), .7)
        if Q.si: caja('burnt', 0x2a231d, (0, .6, -.5), (1.5, .04, 1.6), b=0)
    c_caja((0, .72 + dy, -1.05), (1.88, .84, 3.0)); c_caja((0, 1.4 + dy, -.38), (1.5, .6, 1.5), pen=True); c_caja((0, .6 + dy, 1.52), (1.86, .2, 2.2))
    for s in (-1, 1): c_caja((s * .88, .84 + dy, 1.52), (.08, .62, 2.1), pen=True)
    c_caja((0, .84 + dy, 2.56), (1.8, .6, .1), pen=True)
@prop('ciudad', 'Camioneta', 'vehiculo', vida=340, color=[0xb9b3a3, 0x8a3b2c, 0x3f5a4a, 0x35546b, 0xb39c74], lejos=310)
def camioneta(): Q.si = False; _camioneta()
@prop('ciudad', 'Camioneta quemada', 'vehiculo', lejos=230)
def camioneta_quemada(): Q.si = True; _camioneta(); Q.si = False
def _colectivo():
    W, L, H = 2.46, 5.2, 3.0; dy = -_hundir() * 1.6; h = W / 2; f = 1.42; t = 2.42
    col, col2 = _c(0xffffff, 0x5c4a3b), _c(CREMA, 0x6a5a4a)
    def redondeada(y): return [(-h, -L + .28), (-h + .28, -L), (h - .28, -L), (h, -L + .28), (h, L - .15), (h - .15, L), (-h + .15, L), (-h, L - .15)]
    with en(0, dy, 0):
        with tinte() if not Q.si else contextlib.nullcontext():
            with clave(): cerrar(malla([Vector(p) for p in redondeada(0)], .42, f, 'y'), _p(), col, .02, cortes=[c_cilindro('x', (.5, z), .6, -2, 2, 20 if E.niv == 0 else 10) for z in (-3.1, 2.6)] if E.niv < 2 else [], desgaste=False)
        with clave(): cerrar(malla([Vector(p) for p in redondeada(0)], t, H - .16, 'y'), _p(), col2, .0, desgaste=False); cerrar(malla([Vector((x * .94, z * .985)) for x, z in redondeada(0)], H - .17, H, 'y'), _p(), col2, .07, vueltas=2, desgaste=False)
        # Ventanillas con parantes.
        Z = [-L + .3, -3.75, -2.55, -1.35, -.15, 1.05, 2.25, 3.45, L - .12]
        for s in (-1, 1):
            for z in Z[1 if E.niv < 2 else 8:]: perfil_barra(_p(), col2, (s * (h - .035), f, z), (s * (h - .035), t, z), .06, .1)
            with clave(): _vidrio([(s * (h - .05), f, -L + .28), (s * (h - .05), f, L - .15), (s * (h - .05), t, L - .15), (s * (h - .05), t, -L + .28)])
            perfil_barra(_p(), col2, (s * (h - .1), f, -L + .12), (s * (h - .1), t, -L + .12), .08, .08); perfil_barra(_p(), col2, (s * (h - .1), f, L - .1), (s * (h - .1), t, L - .1), .08, .08)
        with clave():
            for z in (-L + .02, L - .03): _vidrio([(-h + .24, f - .12 * (z < 0), z), (h - .24, f - .12 * (z < 0), z), (h - .24, t, z), (-h + .24, t, z)])
            for s in (-1, 1): _vidrio([(s * (h - .26), f, -L + .02), (s * (h - .02), f, -L + .28), (s * (h - .02), t, -L + .28), (s * (h - .26), t, -L + .02)])
        if E.niv < 2: perfil_barra(_p('goma'), _c(NEGRO), (0, f - .1, -L + .005), (0, t, -L + .005), .05, .03)
        # Paragolpes, puertas plegadizas del lado derecho (-x), cartel, franja, parrilla.
        for z in (-L - .06, L + .05): caja(_p('plastico'), _c(0x3f403d), (0, .58, z), (W - .06, .26, .16), b=.05)
        if E.niv < 2:
            _luces(-L - .012, L + .012, W - .16, .95, 1.1, .36, .2, .6)
            for z in (-4.45, .45):
                for q in (-1, 1):
                    if not Q.si: caja('vidrio', 0x3f4e50, (-h - .005, 1.42, z + q * .29), (.03, 1.75, .5), b=0)
                    for a in (-.26, .26): perfil_barra(_p(), _c(NEGRO), (-h - .01, .5, z + q * .29 + a), (-h - .01, 2.36, z + q * .29 + a), .04, .05)
                    for y in (.52, 2.34): perfil_barra(_p(), _c(NEGRO), (-h - .01, y, z + q * .29 - .26), (-h - .01, y, z + q * .29 + .26), .05, .04)
            if not Q.si:
                calco('destino', (0, 2.62, -L - .01), 1.7, .3); calco('destino', (-h - .006, 2.6, -3.4), 1.1, .2, pi / 2); calco('parrilla', (0, .95, -L - .012), 1.1, .3); calco('rejilla', (0, .98, L + .012), 1.4, .55, pi)
                for s in (-1, 1): caja('paint', CREMA, (s * (h + .003), 1.16, .35), (.012, .14, 2 * L - .9), b=0); cano('steel', NEGRO, [(s * (h - .15), 2.5, -L + .05), (s * (h + .05), 2.42, -L - .22), (s * (h + .08), 2.2, -L - .26)], .018, 6, 2); caja('plastico', NEGRO, (s * (h + .09), 2.02, -L - .26), (.2, .36, .08), b=.03)
                for z in (-2.4, 1.6): caja('paint', CREMA, (0, H + .05, z), (.75, .1, .75), b=.03)
        for x in (-1.02, 1.02):
            for z in (-3.1, 2.6): _rueda(.5, .3, x, .5 - dy, z, 0xb9b3a3)
        if Q.si:
            caja('burnt', 0x2a231d, (0, .75, 0), (W - .1, .05, 2 * L - .2), b=0)
            _butacas([-2.6 + i * 1.05 for i in range(7)], 1.15, .85, .68); _tela_q = tela('burnt', 0x4a3a2e, lambda u, v: Vector(((u - .5) * 1.6, 2.86 - .5 * sin(pi * u) * sin(pi * v), -1.5 + v * 3)), 5, 5)
    c_caja((0, .92 + dy, 0), (2.46, 1.0, 10.5)); c_caja((0, 2.2 + dy, 0), (2.44, 1.58, 10.36), pen=True)
@prop('ciudad', 'Colectivo', 'vehiculo', vida=700, color=[0x35546b, 0x8a3b2c, 0x3f5a4a], lejos=290)
def colectivo(): Q.si = False; _colectivo()
@prop('ciudad', 'Colectivo quemado', 'vehiculo', lejos=260)
def colectivo_quemado(): Q.si = True; _colectivo(); Q.si = False

# ---------- Calle ----------
def _poste(H, r=.07, base=.16, col=VERDE_P):
    with clave(): torno('paint', col, [(0, base), (.08, base), (.12, base * .8), (.5, base * .62), (.56, base * .7), (.62, r), (H, r * .72)] if E.niv < 2 else [(0, base * .8), (.6, r), (H, r * .72)], (0, 0), 12, 'y')
@prop('ciudad', 'Semáforo', 'calle', vida=220, lejos=120, nota='pescante de 4 m hacia -x; luces en los puntos rojo, amarillo y verde')
def semaforo():
    _poste(5.4, .085, .2, 0x4a4c48)
    with clave(): cano('paint', 0x4a4c48, [(0, 5.2, 0), (-.5, 5.62, 0), (-2, 5.78, 0), (-4.0, 5.8, 0)], .055, 10, 3)
    def cabeza(x, y, z):
        with en(x, y, z):
            with clave(): caja('paint', 0xb08f38, (0, 0, 0), (.34, 1.02, .24), b=.05, vueltas=2)
            if E.niv < 2: caja('paint', NEGRO, (0, 0, .02), (.56, 1.24, .02), b=.0)
            for i, c in enumerate((0xd03a28, 0x6d5a24, 0x274a30)):
                Y = .31 - i * .31
                if E.niv < 2:
                  with clave(): torno('glow' if i == 0 else 'vidrio', c, [(-.135, .1), (-.125, .115), (-.11, .115)], (0, Y), 14, 'z')
                if E.niv == 0: tela('paint', NEGRO, lambda u, v: Vector((.13 * cos(-.35 + u * (pi + .7)), Y + .13 * sin(-.35 + u * (pi + .7)), -.12 - .17 * v * (.45 + .55 * sin(pi * u)))), 9, 1)
                punto(('rojo', 'amarillo', 'verde')[i], x, y + Y, z - .16)
    cabeza(-3.7, 5.2, 0); cabeza(-.0, 3.1, -.24)
    if E.niv < 2:
        for y in (2.75, 3.45): caja('steel', HIERRO, (0, y, -.09), (.08, .05, .14), b=0)
        caja('steel', HIERRO, (-3.7, 5.76, 0), (.1, .16, .1), b=.01); caja('paint', 0x6d6f69, (.0, 1.3, .17), (.34, .5, .24), b=.03); bulones(HIERRO, [(.14 * cos(a), .09, .14 * sin(a)) for a in (.8, 2.4, 3.9, 5.5)], .018, .03, 'y')
        calco('calle1', (.0, 2.35, -.1), 1.0, .25)
    c_cil((0, 0, 0), .12, 5.4); c_caja((0, 3.1, -.24), (.4, 1.1, .3), pen=True)
@prop('ciudad', 'Farola', 'calle', vida=180, lejos=80, nota='luz en el punto luz')
def farola():
    _poste(6.6, .065, .15)
    with clave():
        cano('paint', VERDE_P, [(0, 6.5, 0), (0, 6.95, -.1), (0, 7.2, -.6), (0, 7.22, -1.3)], .042, 9, 4); lado('paint', VERDE_P, [(-1.95, 7.2, .04), (-1.9, 7.28, .06), (-1.3, 7.34, .05), (-1.15, 7.24, .03), (-1.2, 7.17)], .26, .03); caja('glow', 0xffe2ac, (0, 7.175, -1.6), (.18, .03, .46), b=0)
    if E.niv < 2: caja('paint', 0x55615a, (0, .95, -.105), (.13, .36, .03), b=.006); torno('paint', VERDE_P, [(2.6, .07), (2.63, .09), (2.69, .09), (2.72, .066)], (0, 0), 12, 'y')
    c_cil((0, 0, 0), .1, 6.9); punto('luz', 0, 7.1, -1.6)
@prop('ciudad', 'Farol de plaza', 'calle', vida=120, lejos=100)
def farol_plaza():
    P = [(0, .2), (.12, .2), (.16, .13), (.5, .1), (.58, .13), (.66, .07), (1.2, .055), (1.26, .08), (1.32, .052), (2.7, .042), (2.76, .1), (2.8, .1)]
    with clave():
        torno('paint', 0x2f3a36, P if E.niv < 2 else [P[0], P[3], P[-3]], (0, 0), 14, 'y'); torno('vidrio' if 0 else 'glow', 0xe9d9b4, [(2.82, .1), (3.2, .17)], (0, 0), 6, 'y'); torno('paint', 0x2f3a36, [(3.2, .21), (3.24, .22), (3.36, .1), (3.4, .05), (3.46, .045), (3.52, .01)] if E.niv < 2 else [(3.2, .22), (3.5, .02)], (0, 0), 6, 'y')
    if E.niv == 0:
        for i in range(6): a = i * pi / 3; perfil_barra('paint', 0x2f3a36, (.105 * cos(a), 2.8, .105 * sin(a)), (.178 * cos(a), 3.21, .178 * sin(a)), .014, .014)
        for s in (-1, 1): cano('paint', 0x2f3a36, [(0, 2.45, 0), (s * .16, 2.5, 0), (s * .27, 2.44, 0), (s * .24, 2.36, 0)], .014, 6, 3)
    c_cil((0, 0, 0), .12, 3.4); punto('luz', 0, 3.0, 0)
@prop('ciudad', 'Cartel de calle', 'calle', vida=60, pen=True, lejos=36)
def cartel_calle():
    with clave(): barra('steel', GRIS, (0, 0, 0), (0, 2.75, 0), .032, 9)
    for y, r, c in ((2.62, 0, 'calle1'), (2.36, pi / 2, 'calle2')):
        with en(0, y, 0, ry=r), en(0, 0, -.044): caja('paint', 0x35546b, (.0, 0, 0), (1.0, .22, .018), b=.004); calco(c, (0, 0, -.011), .98, .205); calco(c, (0, 0, .011), .98, .205, pi)
    torno('steel', HIERRO, [(2.73, .04), (2.78, .035), (2.8, .01)], (0, 0), 8, 'y'); torno('hormigon', HORM, [(0, .14), (.04, .12)], (0, 0), 10, 'y') if E.niv < 2 else None
    c_cil((0, 0, 0), .05, 2.8)
@prop('ciudad', 'Cartel de pare', 'calle', vida=60, pen=True, lejos=30)
def cartel_pare():
    with clave(): barra('steel', GRIS, (0, 0, .04), (0, 2.6, .04), .03, 9)
    r = .36; O = [(r * cos(pi / 8 + i * pi / 4), 2.3 + r * sin(pi / 8 + i * pi / 4)) for i in range(8)]; frente('steel', 0x8f918c, [Vector(p) for p in O], -.006, .008, 0)
    k = r * cos(pi / 8); con_uv('pare', [Vector((x, y, -.0085)) for x, y in O], [tuple(range(7, -1, -1))], [((k - x) / (2 * k), (2.3 + k - y) / (2 * k)) for x, y in O], 'calco')
    bulones(HIERRO, [(0, 2.12, -.004), (0, 2.48, -.004)], .012, .01)
    c_cil((0, 0, .02), .05, 2.6)
@prop('ciudad', 'Parada de colectivo', 'calle', vida=260, pen=True, lejos=90)
def parada_colectivo():
    F, G_ = 0x4f5b55, 0xa9b9b6
    for x in (-1.75, 1.75):
        with clave(): perfil_barra('paint', F, (x, 0, .6), (x, 2.45, .6), .08, .08); perfil_barra('paint', F, (x, 0, -.55), (x, 2.5, -.55), .07, .07)
        caja('plastico', G_, (x, 1.25, .02), (.014, 1.7, 1.05), b=0)
        for y in (.38, 2.12): perfil_barra('paint', F, (x, y, -.55), (x, y, .6), .05, .05)
    for i in range(2): caja('plastico', G_, (-.87 + i * 1.74, 1.25, .6), (1.66, 1.7, .014), b=0)
    perfil_barra('paint', F, (0, .3, .6), (0, 2.45, .6), .06, .06)
    for y in (.38, 2.12): perfil_barra('paint', F, (-1.75, y, .6), (1.75, y, .6), .05, .05)
    # Techo curvo, banco de listones, afiche y cartel.
    with clave(): lado('paint', 0x5f6d66, banda([(-.95, 2.5), (-.4, 2.6), (.2, 2.56), (.75, 2.42)], .05, 4), 3.9, .01)
    for z in (.18, .3, .42) if E.niv < 2 else (.3,): caja('wood', MAD, (-.35, .46, z), (2.3, .035, .1 if E.niv < 2 else .34), b=.006)
    for x in (-1.3, .6): caja('paint', F, (x, .23, .3), (.06, .44, .34), b=.01)
    caja('paint', F, (1.715, 1.25, .02), (.03, 1.5, 1.0), b=0) if 0 else None; calco('afiche', (1.735, 1.25, .02), .95, 1.35, pi / 2); calco('afiche', (1.765, 1.25, .02), .95, 1.35, -pi / 2)
    if E.niv < 2: calco('parada', (0, 2.36, -.72), .9, .3); caja('paint', AZUL_P, (0, 2.36, -.7), (.94, .33, .03), b=.0); [perfil_barra('paint', F, (x, 2.4, -.7), (x, 2.58, -.7), .03, .03) for x in (-.35, .35)]
    for x in (-1.75, 1.75): c_caja((x, 1.25, .02), (.08, 2.1, 1.2))
    c_caja((0, 1.25, .6), (3.5, 2.1, .08)); c_caja((-.35, .24, .3), (2.3, .48, .36)); c_caja((0, 2.52, -.1), (3.9, .2, 1.7))
@prop('ciudad', 'Kiosco', 'comercio', vida=400, pen=True, lejos=150)
def kiosco():
    C, C2 = VERDE_P, 0x55705f; W, D, H = 1.25, .85, 2.35
    caja('hormigon', HORM, (0, .06, 0), (2.8, .12, 2.0), b=.02)
    for s in (-1, 1): ondulada('paint', C, 2 * D, H - .12, .28, .02, mov(s * W, .12, 0, ry=-s * pi / 2), True); [perfil_barra('paint', C2, (s * W, .12, q * D), (s * W, H, q * D), .09, .09) for q in (-1, 1)]
    ondulada('paint', C, 2 * W, H - .12, .28, .02, mov(0, .12, D, ry=pi), True); caja('paint', C, (0, .56, -D), (2 * W, .88, .06), b=.01); caja('paint', C2, (0, H - .12, -D), (2 * W, .26, .06), b=.01)
    caja('wood', MAD, (0, 1.02, -D - .14), (2.4, .05, .42), b=.01); caja('goma', 0x23211d, (0, 1.6, .1), (2 * W - .1, 1.15, 1.3), b=0) if E.niv == 2 else None
    # Interior: estante con revistas y golosinas.
    calco('diarios', (0, 1.62, .55), 2.3, 1.1); caja('wood', MAD2, (0, 1.0, .3), (2.4, .05, .9), b=0)
    for s in (-1, 1):   # hojas abiertas llenas de diarios
        with en(s * W, 0, -D - .03, ry=s * .5): caja('paint', C2, (s * .42, 1.45, 0), (.84, 1.5, .05), b=.01); calco('diarios', (s * .42, 1.45, -.03), .76, 1.4, corte=(0, 0, .5, 1))
    with clave(): cerrar(malla(redondear([(-1.5, H, .03), (1.5, H, .03), (1.42, H + .12, .06), (.5, H + .36, .1), (-.5, H + .36, .1), (-1.42, H + .12, .06)]), -1.08, 1.02, 'z'), 'paint', C2, .02)
    # Toldo rayado y cartel.
    n = 8
    for i in range(n): 
        if E.niv < 2: tela('lona', (0xd8d0ba, 0x9c3f30)[i % 2], lambda u, v: Vector((-1.3 + 2.6 * (i + u) / n, H - .1 - v * .45 - .05 * sin(pi * v) - (.12 * (1 + .3 * cos(2 * pi * u)) if v > .99 else 0), -D - .05 - min(1, v * 1.0) * 1.0)), 2, 5)
    if E.niv == 2: tela('lona', 0xb98a74, lambda u, v: Vector((-1.3 + 2.6 * u, H - .1 - v * .5, -D - .05 - v)), 1, 1)
    for s in (-1, 1): barra('steel', GRIS, (s * 1.28, 1.6, -D), (s * 1.28, H - .55, -D - 1.0), .012, 5)
    calco('kiosco', (0, H + .16, -1.1), 1.5, .37); caja('paint', 0x9c3f30, (0, H + .16, -1.07), (1.56, .42, .05), b=0)
    if E.niv < 2:
        with en(1.75, 0, -1.1, ry=.3): caja('steel', GRIS, (0, .55, 0), (.6, .05, .4), b=0); [calco('diarios', (0, .35 + k * .4, -.1 + k * .1), .56, .36, rx=.35, corte=(k * .5, 0, k * .5 + .5, .66)) for k in range(2)]; [perfil_barra('steel', GRIS, (s * .29, 0, -.1), (s * .29, 1.0, .12), .025, .025) for s in (-1, 1)]
    for s in (-1, 1): c_caja((s * W, 1.2, 0), (.1, 2.3, 1.7)); c_caja((s * 1.62, 1.45, -1.08), (.85, 1.5, .1), -s * -.5)
    c_caja((0, 1.2, D), (2.5, 2.3, .1)); c_caja((0, .55, -D - .1), (2.5, 1.0, .5)); c_caja((0, H + .15, 0), (3.0, .3, 2.1)); c_caja((0, .06, 0), (2.8, .12, 2.0), mat='hormigon', pen=False)
@prop('ciudad', 'Banco de plaza', 'calle', vida=90, pen=True, mat='madera', lejos=60)
def banco_plaza():
    for s in (-1, 1): 
        x = s * .78; lado('paint', 0x2f3a36, banda([(-.27, 0), (-.24, .22), (-.27, .4), (0, .42), (.2, .4), (.3, .85)], .045, 4), .06, .006, x=x); lado('paint', 0x2f3a36, banda([(.2, .4), (.18, .2), (.32, 0)], .045, 3), .06, .006, x=x)
        if E.niv < 2: lado('paint', 0x2f3a36, banda([(-.27, .4), (-.3, .6), (-.15, .66), (.24, .62)], .035, 4), .05, .005, x=x)
    for k in range(5 if E.niv < 2 else 1): caja('wood', uno((MAD, MAD2)), (0, .445, -.22 + k * .098) if E.niv < 2 else (0, .445, -.02), (1.8, .032, .08 if E.niv < 2 else .46), b=.006)
    for k in range(4 if E.niv < 2 else 1): t = k / 3; caja('wood', uno((MAD, MAD2)), (0, .54 + t * .32, .205 + t * .075) if E.niv < 2 else (0, .7, .24), (1.8, .085 if E.niv < 2 else .4, .03), (.22, 0, 0), b=.006)
    c_caja((0, .23, 0), (1.8, .46, .56)); c_caja((0, .68, .26), (1.8, .44, .1))
@prop('ciudad', 'Fuente', 'plaza', mat='hormigon', lejos=170, nota='agua sin brillo propio: el espejo está a 0,48 m')
def fuente():
    P = 0xb9ad96; n = 28
    with clave():
        torno('piedra', P, [(0, 2.45), (.12, 2.45), (.16, 2.32), (.46, 2.28), (.5, 2.42), (.6, 2.44), (.62, 2.38), (.62, 2.1), (.56, 2.04), (.3, 2.0), (.28, .1)] if E.niv < 2 else [(0, 2.4), (.6, 2.4), (.62, 2.05), (.3, 2.0), (.28, .1)], (0, 0), n, 'y')
        torno('vidrio', 0x39564f, [(.46, 2.05), (.48, .02)], (0, 0), n, 'y')
    torno('piedra', P, [(.25, .55), (.5, .55), (.56, .42), (.8, .24), (1.05, .2), (1.15, .3), (1.22, .55), (1.34, 1.0), (1.42, 1.04), (1.43, .98), (1.34, .6), (1.32, .2)] if E.niv < 2 else [(.3, .5), (1.0, .2), (1.38, 1.02), (1.33, .3)], (0, 0), 22, 'y'); torno('vidrio', 0x39564f, [(1.36, .9), (1.375, .02)], (0, 0), 18, 'y')
    torno('piedra', P, [(1.3, .22), (1.4, .16), (1.7, .13), (1.76, .2), (1.86, .48), (1.92, .5), (1.93, .45), (1.88, .15), (2.0, .1), (2.12, .14), (2.26, .1), (2.36, .02)] if E.niv < 2 else [(1.3, .2), (1.7, .14), (1.9, .5), (1.93, .12), (2.36, .02)], (0, 0), 16, 'y')
    if E.niv == 0:
        for i in range(8):   # hilos de agua que caen de la taza
            a = i * pi / 4; cano('vidrio', 0xa9bcb8, [(1.0 * cos(a), 1.41, 1.0 * sin(a)), (1.14 * cos(a), 1.36, 1.14 * sin(a)), (1.24 * cos(a), .95, 1.24 * sin(a)), (1.28 * cos(a), .48, 1.28 * sin(a))], .014, 4, 2)
        for i in range(12): a = (i + .5) * pi / 6; caja('piedra', 0xa79b84, (2.29 * cos(a), .31, 2.29 * sin(a)), (.34, .2, .05), (0, pi / 2 - a, 0), b=.012)
    c_cil((0, 0, 0), 2.44, .6); c_cil((0, .6, 0), .5, .8); c_cil((0, 1.2, 0), 1.0, .24); c_cil((0, 1.44, 0), .3, .9); punto('agua', 0, 2.3, 0)
@prop('ciudad', 'Cesto de basura', 'calle', vida=40, pen=True, lejos=40, color=[0x3f5a4a, 0x35546b, 0x55564f])
def cesto():
    with tinte():
        torno('paint', 0xffffff, [(.12, .2), (.14, .23), (.8, .27), (.82, .29), (.86, .29), (.87, .27), (.82, .25), (.2, .2)] if E.niv < 2 else [(.12, .22), (.86, .28)], (0, 0), 14, 'y')
        if E.niv == 0:
            for i in range(14): a = i * pi / 7; perfil_barra('paint', 0xffffff, (.245 * cos(a), .16, .245 * sin(a)), (.285 * cos(a), .8, .285 * sin(a)), .035, .012, a + pi / 2)
    if E.niv < 2: torno('steel', HIERRO, [(0, .16), (.03, .15), (.05, .04), (.14, .04)], (0, 0), 12, 'y'); [piedra(uno((0xc9c4b2, 0x8d7f60, 0x6b7f8a)), (an(.12), .8 + an(.03), an(.12)), (az(.12, .22), .12, az(.12, .2)), 'lona', an(3), 1) for _ in range(4)]
    c_cil((0, 0, 0), .29, .87)
@prop('ciudad', 'Contenedor de basura', 'calle', vida=300, lejos=100, color=[0x3f5a4a, 0x55564f, 0x35546b])
def contenedor_basura():
    A = [(-.5, .22, .05), (.5, .22, .05), (.62, 1.05), (.62, 1.12), (-.62, 1.12), (-.62, 1.05)]
    with tinte(): 
        with clave(): lado('plastico', 0xffffff, A, 1.7, .03, vueltas=2)
        for s in (-1, 1): caja('plastico', 0xffffff, (0, 1.1, s * .63), (1.84, .1, .08), b=.02); caja('plastico', 0xffffff, (s * .88, 1.1, 0), (.08, .1, 1.3), b=.02); [caja('plastico', 0xffffff, (x, .66, s * .575), (.07, .72, .05), (-s * -.14, 0, 0), b=.01) for x in (-.6, -.2, .2, .6)] if E.niv == 0 else None
    # Tapa curva entreabierta, bolsas que asoman, ruedas y manijas.
    with clave():
        with en(0, 1.14, .6, rx=.16): lado('plastico', 0x4a4d47, [(-1.24, 0, .02), (-1.2, .08, .06), (-.62, .24, .3), (-.04, .08, .06), (0, 0, .02)], 1.78, .02)
    if E.niv < 2:
        for i, c in enumerate((0x2f302e, 0x6b7f8a, 0x2f302e)): piedra(c, (-.5 + i * .48, 1.2, -.42), (.5, .32, .4), 'plastico', an(3)); 
        for s in (-1, 1): barra('steel', HIERRO, (s * .9, .92, -.25), (s * .9, .92, .25), .02, 7); [caja('steel', HIERRO, (s * .7, .18, q * .4), (.06, .12, .1), b=0) for q in (-1, 1)]; [torno('goma', NEGRO, [(s * .7 - .03, .06), (s * .7 - .025, .08), (s * .7 + .025, .08), (s * .7 + .03, .06)], (.08, q * .4), 12, 'x') for q in (-1, 1)]
        piedra(0x2f302e, (1.15, .2, -.3), (.5, .42, .45), 'plastico'); piedra(0xc9c4b2, (1.1, .14, .25), (.4, .3, .34), 'plastico', 1)
    c_caja((0, .7, 0), (1.84, 1.2, 1.3))
# ---------- Estación de servicio ----------
@prop('ciudad', 'Surtidor', 'estacion', vida=160, lejos=70, color=[0x9c3f30, 0x35546b, 0xc09a3c], nota='explota')
def surtidor():
    caja('hormigon', HORM, (0, .08, 0), (1.5, .16, .9), b=.03); caja('paint', CREMA, (0, 1.0, 0), (.78, 1.7, .5), b=.05, vueltas=2)
    with tinte(): 
        with clave(): caja('paint', 0xffffff, (0, 1.98, 0), (.84, .3, .56), b=.05, vueltas=2)
        caja('paint', 0xffffff, (0, .36, 0), (.8, .4, .52), b=.03)
    for s in (0, pi): calco('visor', (0, 1.52, -.2525 * cos(s)), .6, .36, s); calco('combustible', (0, 1.98, -.2825 * cos(s)), .7, .18, s) if E.niv < 2 else None
    if E.niv < 2:
        for s in (-1, 1):   # pico colgado con su manguera
            caja('steel', HIERRO, (s * .41, 1.15, 0), (.06, .36, .16), b=.01); lado('plastico', NEGRO, [(-.12, 1.1, .02), (-.1, 1.24, .02), (.08, 1.3, .02), (.1, 1.24), (.0, 1.12)], .05, .012, x=s * .46); barra('steel', ACERO, (s * .46, 1.16, -.1), (s * .46, 1.02, -.17), .012, 6)
            cano('goma', NEGRO, [(s * .46, 1.28, .08), (s * .62, 1.1, .16), (s * .66, .5, .2), (s * .56, .3, .2), (s * .5, .6, .2), (s * .44, 1.7, .18), (s * .38, 1.84, .14)], .018, 7, 4)
        calco('inflamable', (.0, .75, -.253), .22, .22, mat='calado'); calco('teclas', (0, 1.2, -.2525), .26, .16)
        for s in (-1, 1): torno('paint', 0xc09a3c, [(.16, .06), (.75, .06), (.8, .04)], (s * .66, -.32), 10, 'y')
    c_caja((0, 1.1, 0), (.84, 2.1, .56)); c_caja((0, .08, 0), (1.5, .16, .9), mat='hormigon')
@prop('ciudad', 'Techo de estación de servicio', 'estacion', lejos=130, nota='cubre 10 x 7 m; los surtidores van en los puntos surtidor')
def techo_estacion():
    H = 4.6; B = 0xd8d0ba
    for x in (-3.0, 3.0):
        with clave(): caja('paint', B, (x, H / 2, 0), (.42, H, .42), b=.05)
        if E.niv < 2: caja('paint', 0x9c3f30, (x, .55, 0), (.46, 1.0, .46), b=.04); caja('hormigon', HORM, (x, .09, 0), (3.2, .18, 1.2), b=.04); calco('rayas', (x, .55, -.2335), .4, .7)
        punto('surtidor', x, .18, 0) if 0 else [punto('surtidor', x + q, .18, 0) for q in (-.95, .95)]
    with clave(): caja('auto', B, (0, H + .3, 0), (10, .62, 7), b=.08, vueltas=2)
    for r, w, d in ((0, 10, 3.5), (pi, 10, 3.5), (pi / 2, 7, 5), (-pi / 2, 7, 5)):
        with en(ry=r): caja('paint', 0x9c3f30, (0, H + .14, -d - .004), (w - .12, .16, .02), b=0); calco('combustible', (0, H + .42, -d - .006), 2.4, .4) if E.niv < 2 or abs(r) < 1 else None
    if E.niv < 2:
        for x in np.arange(-4.5, 4.6, 1.5): caja('paint', 0xb9b2a0, (x, H - .015, 0), (.04, .02, 6.8), b=0)
        # Mástil de precios.
        with en(-5.6, 0, -3.9): perfil_barra('paint', 0x6d6f69, (0, 0, 0), (0, 4.4, 0), .16, .16); caja('paint', B, (0, 3.6, 0), (1.5, 1.6, .2), b=.04); calco('precios', (0, 3.6, -.102), 1.4, 1.5); calco('precios', (0, 3.6, .102), 1.4, 1.5, pi)
    for x in (-2.6, 0, 2.6):
        for z in (-1.8, 1.8): caja('glow', 0xfff0cc, (x, H - .02, z), (1.0, .03, .3), b=0); punto('luz', x, H - .1, z)
    for x in (-3.0, 3.0): c_caja((x, H / 2, 0), (.44, H, .44)); c_caja((x, .09, 0), (3.2, .18, 1.2), mat='hormigon')
    c_caja((0, H + .3, 0), (10, .64, 7)); c_caja((-5.6, 2.2, -3.9), (.2, 4.4, .2))
# ---------- Techos ----------
@prop('ciudad', 'Antena de televisión', 'techo', vida=30, pen=True, lejos=60)
def antena_tv():
    with clave(): barra('steel', GRIS, (0, 0, 0), (0, 3.0, 0), .022, 7); barra('steel', GRIS, (0, 2.6, -.85), (0, 2.6, .75), .014, 5)
    for i in range(10 if E.niv < 2 else 4): z = -.82 + i * (.16 if E.niv < 2 else .45); w = .22 + .028 * i * (1 if E.niv < 2 else 2.4); barra('steel', ACERO, (-w, 2.6, z), (w, 2.6, z), .007, 4)
    if E.niv < 2:
        for y in (2.35, 2.48, 2.72, 2.85): barra('steel', ACERO, (-.3, y, .62 + abs(y - 2.6) * .5), (.3, y, .62 + abs(y - 2.6) * .5), .006, 4)
        barra('steel', GRIS, (0, 2.6, .62), (0, 2.34, .75), .009, 4); barra('steel', GRIS, (0, 2.6, .62), (0, 2.86, .75), .009, 4)
        cano('goma', NEGRO, [(.02, 2.55, .1), (.06, 2.2, .06), (.03, 1.2, .03), (.05, .2, .03), (.3, .02, .1)], .008, 4, 2); [barra('steel', HIERRO, (0, 1.6, 0), (.9 * cos(a), 0, .9 * sin(a)), .004, 3) for a in (.4, 2.5, 4.6)]
        torno('steel', HIERRO, [(0, .14), (.03, .14), (.05, .04), (.2, .035)], (0, 0), 10, 'y')
    c_cil((0, 0, 0), .04, 3.0)
@prop('ciudad', 'Antena parabólica', 'techo', vida=30, pen=True, lejos=60)
def parabolica():
    barra('steel', GRIS, (0, 0, .15), (0, .62, .15), .028, 8); torno('steel', HIERRO, [(0, .16), (.03, .16), (.04, .05)], (0, .15), 10, 'y')
    with en(0, .72, 0, rx=.5):
        with clave(): torno('paint', 0xc9c5b6, [(-.13, .42), (-.12, .432), (-.05, .3), (.02, .12), (.04, .02), (.025, .02), (.0, .14), (-.07, .3), (-.128, .41)] if E.niv == 0 else [(-.13, .43), (-.02, .2), (.03, .02)], (0, 0), 22, 'z')
        cano('steel', GRIS, [(0, -.4, -.12), (0, -.3, -.38), (0, -.04, -.5)], .012, 6, 2); torno('plastico', 0xd8d2c0, [(-.56, .03), (-.46, .035)], (0, -.02), 10, 'z'); caja('steel', HIERRO, (0, -.05, .08), (.1, .16, .1), b=.01)
    c_caja((0, .55, 0), (.8, 1.1, .4))
@prop('ciudad', 'Tanque de agua de techo', 'techo', vida=150, lejos=80, color=[0x8f8d84, 0x4a6a80, 0xb3a68c])
def tanque_techo():
    for x in (-.4, .4): caja('hormigon', HORM, (x, .15, 0), (.22, .3, 1.1), b=.02)
    P = [(.3, .52), (.33, .56), (.62, .56), (.65, .575), (.68, .56), (.98, .56), (1.01, .575), (1.04, .56), (1.32, .56), (1.42, .5), (1.52, .25), (1.54, .25), (1.6, .24), (1.61, .02)]
    with tinte():
        with clave(): torno('plastico', 0xffffff, P if E.niv == 0 else [P[0], P[8], P[10], P[13]], (0, 0), 24, 'y')
    if E.niv < 2: cano('plastico', 0xc9c5b6, [(.5, .4, 0), (.72, .42, 0), (.74, .2, 0), (.74, .02, .1), (.74, .02, .7)], .022, 7, 3); cano('plastico', 0xc9c5b6, [(-.5, 1.25, 0), (-.68, 1.28, 0), (-.7, 1.1, 0), (-.7, .02, 0)], .02, 7, 3); torno('steel', 0xc09a3c, [(.66, .035), (.7, .035)], (.42, 0), 8, 'x')
    c_cil((0, 0, 0), .58, 1.6)
@prop('ciudad', 'Aire acondicionado', 'techo', vida=60, pen=True, lejos=40, nota='unidad exterior; apoya en ménsulas contra una pared en z+')
def aire_ac():
    caja('paint', CREMA, (0, .38, 0), (.84, .58, .32), b=.025, vueltas=2); calco('ventilador', (-.12, .38, -.1615), .5, .5)
    if E.niv < 2: calco('rejilla', (.3, .42, -.1615), .17, .36); calco('chapa_datos', (.3, .18, -.1615), .16, .06); calco('rejilla', (-.4215, .4, 0), .24, .4, pi / 2)
    for x in (-.28, .28): perfil_barra('steel', HIERRO, (x, .07, .28), (x, .07, -.16), .035, .035); perfil_barra('steel', HIERRO, (x, -.14, .27), (x, .06, -.08), .025, .025) if E.niv < 2 else None
    if E.niv < 2: cano('goma', 0xb9b3a3, [(.42, .25, .02), (.52, .22, .05), (.54, .4, .2), (.54, .5, .28)], .022, 7, 3); cano('goma', NEGRO, [(.42, .16, .04), (.5, .1, .1), (.5, -.2, .24), (.48, -.5, .26)], .011, 5, 3)
    c_caja((0, .33, .02), (.86, .72, .42))
# ---------- Feria y plaza ----------
def _puesto(a, b, tapa):
    W, D = 1.2, .75
    for x in (-W, W):
        for z, h in ((-D, 2.1), (D, 2.45)):
            with clave(): barra('wood', MAD2, (x, 0, z), (x, h, z), .032, 7)
    caja('wood', MAD, (0, .82, -.2), (2.5, .05, 1.1), (-.12, 0, 0), b=.008)
    for i in range(8 if E.niv < 2 else 1):
        n = 8 if E.niv < 2 else 1; tela('lona', (a, b)[i % 2] if n > 1 else a, lambda u, v: Vector((-1.42 + 2.84 * (i + u) / n, 2.5 - v * .48 - .07 * sin(pi * v) - (.2 if v > .99 else 0) * (1 + .25 * cos(2 * pi * u)), .95 - min(v / .9, 1) * 2.05)), 2, 8)
    tela('lona', a, lambda u, v: Vector((-1.2 + 2.4 * u, .84 - v * .78, -.76 + .03 * sin(u * 28) * v)), 16, 3)
    if tapa: 
        calco('frutas', (0, .95, -.24), 2.3, .8, rx=pi / 2 - .12)
        if E.niv < 2:
            for i in range(5): perfil_barra('wood', MAD3, (-1.17 + i * .585, .86, -.68), (-1.17 + i * .585, .98, .2), .03, .13)
            for z, y in ((-.68, .87), (.2, .99)): perfil_barra('wood', MAD3, (-1.19, y, z), (1.19, y, z), .03, .13)
        if E.niv == 0:
            for i in range(26): k = int(E.R.integers(4)); r = (.045, .05, .04, .048)[k]; x = -.88 + k * .585 + an(.22); z = az(-.6, .1); piedra((0xba3426, 0xde8c2c, 0x608438, 0xceb846)[k], (x, .93 + (z + .6) * .12 + r, z), (r * 2, r * 1.9, r * 2), 'plastico', 0, 1)
@prop('ciudad', 'Puesto de feria, frutas', 'comercio', vida=90, pen=True, mat='madera', lejos=90)
def puesto_frutas():
    _puesto(0xd8d0ba, 0x3f7a5a, True)
    if E.niv < 2:
        cajon(.55, .3, .4, MAD, -1.0, 0, -1.2, .15, manija=False); cajon(.55, .3, .4, MAD3, .9, 0, .4, .1, manija=False); torno('saco', 0xb7a27a, [(0, .2), (.05, .25), (.35, .24), (.5, .2), (.55, .22), (.52, .18), (.45, .02)], (1.45, -.9), 12, 'y')
        with en(.75, 2.0, -.6): barra('steel', ACERO, (0, 0, 0), (0, -.35, 0), .005, 3); torno('steel', ACERO, [(-.42, .03), (-.41, .14), (-.36, .16)], (0, 0), 14, 'y'); torno('paint', CREMA, [(-.04, .09), (.03, .09)], (-.2, 0), 14, 'z') if 0 else None
    c_caja((0, .45, -.2), (2.5, .95, 1.1)); c_caja((0, 2.35, 0), (2.8, .3, 2.0), mat='tela')
@prop('ciudad', 'Puesto de feria, telas', 'comercio', vida=90, pen=True, mat='madera', lejos=90)
def puesto_telas():
    _puesto(0x9c3f30, 0xd9b45a, False); C = (0x35546b, 0xb0642f, 0x6d2f3f, 0x5c6650, 0xd0b070, 0x3f7a7a)
    for k in range(6 if E.niv < 2 else 3): caja('lona', C[k], (-.98 + k * (.39 if E.niv < 2 else .9), .92 + .03 * (k % 2), -.25), (.33, .13 + .06 * (k % 3), .6), (-.12, an(.1), 0), b=.03, vueltas=2)
    if E.niv < 2:
        for k in range(5): tela('lona', C[(k + 2) % 6], lambda u, v: Vector((-1.0 + k * .46 + u * .4, 2.12 - v * (.85 + .1 * (k % 2)), .7 + .025 * sin(u * 12 + k))), 6, 3)
        barra('wood', MAD3, (-1.2, 2.13, .7), (1.2, 2.13, .7), .015, 6)
        for k in range(3): barra('lona', C[k * 2], (1.36 + an(.05), 0, -.5 + k * .17), (1.32, 1.15 + an(.1), -.45 + k * .2), .065, 9)
    c_caja((0, .5, -.2), (2.5, 1.05, 1.1)); c_caja((0, 2.35, 0), (2.8, .3, 2.0), mat='tela')
@prop('ciudad', 'Cruz de piedra', 'plaza', mat='hormigon', lejos=100, nota='para iglesias, cementerios y cruces de camino')
def cruz():
    P = 0xb0a48e
    for i, (w, h) in enumerate(((1.9, .22), (1.45, .22), (1.05, .22))): caja('piedra', P, (0, .11 + i * .22, 0), (w, h, w), b=.03)
    with clave(): 
        frente('revoque', P, [(-.24, .66), (.24, .66), (.17, 2.35), (.62, 2.33, .03), (.66, 2.52, .05), (.62, 2.71, .03), (.16, 2.68), (.2, 3.3, .03), (0, 3.38, .06), (-.2, 3.3, .03), (-.16, 2.68), (-.62, 2.71, .03), (-.66, 2.52, .05), (-.62, 2.33, .03), (-.17, 2.35)], -.13, .13, .025)
    if E.niv < 2: torno('revoque', P, [(-.05, .3), (-.045, .36), (.045, .36), (.05, .3)], (0, 2.52), 20, 'z'); calco('placa', (0, 1.0, -.1335), .34, .17); [piedra(c, (x, .28 + .2, -.62 + z), (.16, .13, .14), 'leaf', s=1) for x, z, c in ((-.2, 0, 0xb0402f), (-.05, .06, 0xd9b45a), (.12, 0, 0xd8d2c0), (.26, .05, 0x5c7a45))]
    c_caja((0, .22, 0), (1.9, .44, 1.9)); c_caja((0, .55, 0), (1.05, .22, 1.05)); c_caja((0, 2.0, 0), (.42, 2.7, .28)); c_caja((0, 2.52, 0), (1.3, .38, .26))
@prop('ciudad', 'Monumento a los caídos', 'plaza', mat='hormigon', lejos=130)
def monumento():
    P, P2 = 0xbdb29c, 0xa5987f
    for i, (w, h) in enumerate(((4.4, .18), (3.7, .18), (3.0, .18))): caja('piedra', P2, (0, .09 + i * .18, 0), (w, h, w), b=.025)
    with clave():
        caja('revoque', P, (0, 1.2, 0), (1.7, 1.35, 1.7), b=.05); caja('revoque', P2, (0, 1.95, 0), (1.95, .16, 1.95), b=.04)
        V = [(s * w, y, q * w) for y, w in ((2.02, .58), (6.0, .38), (6.6, 0.02)) for s, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; libre('revoque', P, V, [(k * 4 + i, k * 4 + (i + 1) % 4, k * 4 + 4 + (i + 1) % 4, k * 4 + 4 + i) for k in range(2) for i in range(4)] + [(8, 9, 10, 11)])
    for r in range(4):
        with en(ry=r * pi / 2): calco('placa', (0, 1.28, -.852), 1.15, .57) if E.niv < 2 or r == 0 else None
        if E.niv < 2:
            with en(ry=r * pi / 2 + pi / 4): torno('paint', 0x3a3d3a, [(.54, .14), (.6, .15), (.7, .09), (1.05, .075), (1.1, .12), (1.18, .03)], (2.0, 0), 12, 'y')
            with en(ry=r * pi / 2): cano('steel', 0x3a3d3a, [(-1.414, 1.02, -1.414), (-.7, .84, -1.414), (0, .78, -1.414), (.7, .84, -1.414), (1.414, 1.02, -1.414)], .022, 6, 2)
    if E.niv < 2:   # estrella de bronce y corona de flores
        E5 = [((.3 if i % 2 == 0 else .13) * sin(i * pi / 5), 3.1 + (.3 if i % 2 == 0 else .13) * cos(i * pi / 5)) for i in range(10)]; frente('steel', 0xb48a4a, [Vector(p) for p in E5], -.56, -.5, .012)
        for i in range(16 if E.niv == 0 else 8): a = i * 2 * pi / (16 if E.niv == 0 else 8); piedra((0x55703f, 0xb0402f, 0x5f7a45, 0xd8d2c0)[i % 4], (.32 * cos(a), .9 + .3 * sin(a), -1.0 - .12 * sin(a) * -1), (.17, .16, .12), 'leaf', 0, 1)
    c_caja((0, .18, 0), (3.8, .36, 3.8)); c_caja((0, .45, 0), (3.0, .18, 3.0)); c_caja((0, 1.25, 0), (1.8, 1.45, 1.8)); c_caja((0, 4.1, 0), (1.0, 4.4, 1.0))
@prop('ciudad', 'Buzón', 'calle', vida=60, lejos=50)
def buzon():
    torno('paint', 0x9c3f30, [(0, .24), (.1, .24), (.13, .19), (1.15, .19), (1.18, .225), (1.24, .225), (1.3, .2), (1.4, .1), (1.42, .01)] if E.niv < 2 else [(0, .22), (1.2, .21), (1.42, .02)], (0, 0), 18, 'y')
    if E.niv < 2: caja('goma', 0x1a1917, (0, 1.02, -.185), (.2, .03, .03), b=0); caja('paint', 0x8a3528, (0, .62, -.186), (.22, .34, .02), b=.004); torno('paint', NEGRO, [(0, .25), (.09, .25)], (0, 0), 16, 'y')
    c_cil((0, 0, 0), .24, 1.42)
