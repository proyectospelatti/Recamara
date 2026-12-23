# Grupo costa: muelle, puerto y pesca. y = 0 es la superficie donde apoya; en lo que flota, la línea de agua.
from liberation import *
from liberation_base import cajon, bidon_, MAD, MAD2, MAD3, HIERRO, ACERO, GRIS, NEGRO, HORM, OLIVA
GRIS_M, GRIS_M2, GRIS_M3 = 0xa39a86, 0x8d8370, 0xb2a994
SOGA = 0xb8a67f

def _soga(pts, r=.018, k=4): cano('cloth', SOGA, pts, r, 6, k)
def _tablas(x0, x1, z0, z1, y, w=.2, b=.006):
    """Piso de tablas atravesadas, desparejas."""
    n = max(1, round((z1 - z0) / w)) if E.niv == 0 else 1; w = (z1 - z0) / n
    for i in range(n): caja('wood', uno((GRIS_M, GRIS_M2, GRIS_M3)), ((x0 + x1) / 2 + an(.015) * (n > 1), y + an(.004), z0 + w * (i + .5)), (x1 - x0, .05, w - (.018 if n > 1 else 0)), (0, an(.006), 0), b=b)
def _pilotes(xs, zs, y, hondo=3.2, asoma=0):
    for x in xs:
        for z in zs:
            with clave(): barra('corteza', 0x7c6b55, (x, -hondo, z), (x + an(.02), y + asoma, z), .14, 10, .125)
            if E.niv < 2: torno('corteza', 0x4c5240, [(-hondo * .55, .147), (-.3 - hondo * .3, .152), (-hondo * .28, .14)], (x, z), 10, 'y')
@prop('costa', 'Muelle de madera, tramo', 'puerto', mat='madera', lejos=110, nota='tramo de 6 m en z, empalma con otro igual; piso a 1,1 m sobre el agua; pilotes de 3,2 m bajo el agua')
def muelle_tramo():
    Y = 1.1; _pilotes((-1.25, 1.25), (-2.0, 2.0), Y - .2)
    for x in (-1.25, 0, 1.25): caja('wood', GRIS_M2, (x, Y - .13, 0), (.14, .2, 6.0), b=.01)
    for z in (-2.0, 2.0):
        caja('wood', GRIS_M2, (0, Y - .32, z), (3.1, .2, .18), b=.01)
        if E.niv < 2: perfil_barra('wood', GRIS_M2, (-1.2, Y - .35, z + .1), (1.2, -.35, z + .1), .14, .05); perfil_barra('wood', GRIS_M2, (1.2, Y - .35, z - .1), (-1.2, -.35, z - .1), .14, .05)
    _tablas(-1.5, 1.5, -3.0, 3.0, Y - .025)
    for s in (-1, 1): caja('wood', GRIS_M, (s * 1.42, Y + .06, 0), (.13, .12, 6.0), b=.015)
    c_caja((0, Y - .1, 0), (3.0, .22, 6.0))
    for x in (-1.25, 1.25):
        for z in (-2.0, 2.0): c_cil((x, -3.2, z), .15, 4.1)
@prop('costa', 'Muelle de madera, punta', 'puerto', mat='madera', lejos=190, nota='remate de 6 x 6 m; escalera al agua en el punto escalera')
def muelle_punta():
    Y = 1.1; _pilotes((-2.7, 0, 2.7), (-2.7, 0, 2.7), Y - .2)
    for x in (-2.7, -.9, .9, 2.7): caja('wood', GRIS_M2, (x, Y - .13, 0), (.14, .2, 6.0), b=.01)
    for z in (-2.7, 0, 2.7): caja('wood', GRIS_M2, (0, Y - .32, z), (6.1, .2, .18), b=.01)
    _tablas(-3, 3, -3, 3, Y - .025, b=0)
    for x, z in ((-2.75, -2.75), (2.75, -2.75), (-2.75, 1.2), (2.75, 1.2)):
        with clave(): barra('corteza', 0x7c6b55, (x, Y - .1, z), (x, Y + .85, z), .13, 10)
        if E.niv < 2:
            torno('steel', HIERRO, [(Y + .83, .137), (Y + .87, .137), (Y + .89, .1)], (x, z), 12, 'y')
            for k in range(3): aro_soga(x, Y + .38 + k * .035, z, .15)
    _soga([(-2.75, Y + .4, -2.6), (-1.5, Y + .1, -2.72), (0, Y + .02, -2.7), (1.4, Y + .12, -2.72), (2.75, Y + .42, -2.6)])
    if E.niv < 2:
        for s in (-1, 1): perfil_barra('wood', GRIS_M2, (s * .24, -1.4, -3.12), (s * .24, Y + .75, -3.12), .06, .08)
        for i in range(8): barra('wood', GRIS_M, (-.26, -1.2 + i * .3, -3.12), (.26, -1.2 + i * .3, -3.12), .022, 6)
        for x in (-1.6, 1.6): torno('goma', 0x2b2a28, [(-.1, .22), (-.11, .33), (-.06, .37), (.06, .37), (.11, .33), (.1, .22)], (x, Y - .45), 16, 'z') if 0 else None
        for x in (-1.6, 1.6):
            with en(x, Y - .42, -3.14): torno('goma', 0x2b2a28, [(-.09, .2), (-.1, .32), (-.05, .36), (.05, .36), (.1, .32), (.09, .2)], (0, 0), 16, 'z'); _soga([(0, .34, 0), (0, .5, .05), (0, .55, .2)], .014)
    c_caja((0, Y - .1, 0), (6.0, .22, 6.0)); punto('escalera', 0, Y, -3.3)
    for x in (-2.7, 0, 2.7):
        for z in (-2.7, 0, 2.7): c_cil((x, -3.2, z), .15, 4.1)
    for x, z in ((-2.75, -2.75), (2.75, -2.75), (-2.75, 1.2), (2.75, 1.2)): c_cil((x, Y, z), .14, .85)
def aro_soga(x, y, z, r, g=.018):
    P = [(x + r * cos(a), y + .01 * sin(a * 2), z + r * sin(a)) for a in np.linspace(0, 2 * pi, 11)]; cano('cloth', SOGA, P, g, 5 if E.niv == 0 else 3, 1)
@prop('costa', 'Bolardo', 'puerto', lejos=40)
def bolardo():
    torno('rust', 0x55504a, [(0, .3), (.03, .3), (.05, .24), (.09, .17), (.3, .14), (.36, .17), (.41, .235), (.47, .25), (.52, .22), (.55, .12), (.555, .01)] if E.niv == 0 else [(0, .3), (.06, .2), (.32, .14), (.45, .25), (.55, .1)], (0, 0), 22, 'y')
    bulones(HIERRO, [(.25 * cos(a), .045, .25 * sin(a)) for a in np.linspace(0, 2 * pi, 7)[:6]], .022, .025, 'y')
    if E.niv < 2:
        for k in range(4): aro_soga(0, .13 + k * .036, 0, .185 - .004 * k, .019)
        _soga([(.18, .14, 0), (.3, .03, .2), (.55, .02, .3), (.7, .02, .1), (.5, .02, -.12), (.62, .02, -.35)], .019)
    c_cil((0, 0, 0), .22, .55)
@prop('costa', 'Grúa de puerto', 'puerto', lejos=230, nota='giratoria, pluma de 8 m hacia -z; gancho en el punto carga')
def grua_puerto():
    A, A2 = 0xc79a35, 0xa07c30
    caja('hormigon', HORM, (0, .2, 0), (3.0, .4, 3.0), b=.04); torno('paint', NEGRO, [(.4, 1.0), (.5, 1.0), (.55, .85), (.62, .85)], (0, 0), 24, 'y')
    with clave():
        torno('paint', A, [(.6, .6), (3.4, .46), (3.45, .75), (3.6, .75)], (0, 0), 18, 'y')
        # Cabina con vidrios, sala de máquinas y contrapeso.
        caja('paint', A, (.55, 4.35, -.55), (1.0, 1.5, 1.2), b=.06, vueltas=2); caja('paint', A2, (0, 4.2, 1.0), (1.7, 1.2, 1.7), b=.05); caja('hormigon', 0x8f8a7e, (0, 4.1, 2.15), (1.6, 1.0, .7), b=.05)
    caja('paint', NEGRO, (0, 3.68, .5), (1.9, .16, 3.4), b=.02)
    for a, t, r in (((.55, 4.55, -1.158), (.82, .85), 0), ((1.058, 4.55, -.6), (.85, .85), -pi / 2), ((.042, 4.55, -.6), (.85, .85), pi / 2)): 
        with en(*a, ry=r): caja('vidrio', 0x3b4a4c, (0, 0, 0), (*t, .012), b=0); caja('paint', A, (0, 0, -.004), (.04, t[1], .02), b=0)
    if E.niv < 2: calco('rejilla', (.8535, 4.3, 1.1), 1.0, .5, -pi / 2); calco('rejilla', (-.8535, 4.3, 1.1), 1.0, .5, pi / 2); calco('rayas', (0, 4.1, 2.5035), 1.3, .4, pi)
    # Pluma en celosía: cuatro cordones que se juntan en la punta.
    a, b = Vector((-.35, 4.1, -.9)), Vector((-.35, 8.4, -8.6)); d = (b - a).normalized(); up = Vector((1, 0, 0)).cross(d) * -1; up = up if up.y > 0 else -up; n = 9 if E.niv == 0 else 6 if E.niv == 1 else 3; L = (b - a).length
    sec = lambda t: (.26 * (1 - t) + .09, .3 * (.35 + 1.3 * min(1, t * 4)) * (1 - max(0, t - .25) * .95) + .05)
    P = lambda t, i, j: a + d * L * t + Vector((1, 0, 0)) * i * sec(t)[0] + up * j * sec(t)[1]
    for i in (-1, 1):
        for j in (-1, 1):
            with clave(): [perfil_barra('paint', A, P(t0, i, j), P(t1, i, j), .07, .07) for t0, t1 in ((0, .25), (.25, 1))]
    for k in range(n):
        t0, t1 = k / n, (k + 1) / n; q = 1 if k % 2 else -1
        for i in (-1, 1): perfil_barra('paint', A, P(t0, i, -q), P(t1, i, q), .035, .035)
        if E.niv < 2:
            for j in (-1, 1): perfil_barra('paint', A, P(t0, -q, j), P(t1, q, j), .03, .03)
    # Caballete, cables, roldana y gancho.
    top = Vector((-.35, 6.1, 1.2))
    for i in (-1, 1): perfil_barra('paint', A2, (-.35 + i * .3, 4.6, .4), top + Vector((i * .1, 0, 0)), .08, .08); perfil_barra('paint', A2, (-.35 + i * .3, 4.7, 1.7), top + Vector((i * .1, 0, 0)), .07, .07); barra('steel', NEGRO, top + Vector((i * .1, 0, 0)), b + up * .1 + Vector((i * .08, 0, 0)), .014, 4, tapas=False)
    with clave():
        torno('steel', HIERRO, [(-.45, .2), (-.42, .24), (-.28, .24), (-.25, .2)] if E.niv < 2 else [(-.45, .22), (-.25, .22)], (b.y, b.z - .1), 16, 'x')
        for i in (-1, 1)[:2 if E.niv < 2 else 1]: barra('steel', NEGRO, (b.x + i * .04, b.y - .1, b.z - .3), (b.x + i * .04, 3.3, b.z - .3), .012 if E.niv < 2 else .025, 4, tapas=False)
    with clave(): caja('paint', 0xc09a3c, (b.x, 3.1, b.z - .3), (.24, .46, .2), b=.05)
    if E.niv < 2: calco('rayas', (b.x, 3.1, b.z - .4035), .2, .3); cano('steel', HIERRO, [(b.x, 2.9, b.z - .3), (b.x, 2.72, b.z - .3), (b.x + .13, 2.58, b.z - .3), (b.x, 2.46, b.z - .3), (b.x - .12, 2.56, b.z - .3), (b.x - .1, 2.66, b.z - .3)], .035, 8, 4)
    if E.niv < 2:
        for s in (-1, 1): perfil_barra('steel', ACERO, (s * .2 - .75, .4, -.35), (s * .2 - .7, 3.7, -.35), .04, .03)
        for i in range(10): barra('steel', ACERO, (-.93, .7 + i * .3, -.35), (-.55, .7 + i * .3, -.35), .013, 5)
        for s in (-1, 1): barra('steel', ACERO, (s * .9, 3.75, 2.0), (s * .9, 4.7, 2.0), .02, 6) if 0 else None
    c_caja((0, .2, 0), (3.0, .4, 3.0), mat='hormigon'); c_cil((0, .4, 0), .55, 3.1); c_caja((0, 4.2, .6), (2.1, 1.3, 3.6)); punto('carga', b.x, 2.4, b.z - .3); punto('eje', 0, 3.6, 0)

# ---------- Lo que flota ----------
def _casco(sec, mat, col, n, tapa=False, dentro=None):
    """Casco por cuadernas: sec = [(z, manga, borda, quilla, llenura)]. dentro: color del interior."""
    n = n if E.niv == 0 else max(4, n // 2) if E.niv == 1 else 3; V = []
    if E.niv == 2: sec = sec[::2] + ([sec[-1]] if len(sec) % 2 == 0 else [])
    for z, w, y, q, f in sec:
        for i in range(2 * n + 1): t = (i - n) / n; k = abs(t) ** f; V.append(Vector((w * math.copysign(1 - (1 - abs(t)) ** (1.25 + .5 * f), t), q + (y - q) * k, z)))
    m = 2 * n + 1; F = [(a * m + i, a * m + i + 1, (a + 1) * m + i + 1, (a + 1) * m + i) for a in range(len(sec) - 1) for i in range(m - 1)]; me = bpy.data.meshes.new('c'); me.from_pydata([tuple(v) for v in V], [], F); me.update()
    cerrar(me, mat, col, desgaste=False, liso=40)
    if dentro is not None and E.niv < 2:
        c = Vector((0, .0, 0)); W = [Vector((v.x * .95, v.y + .035, v.z * .985)) for v in V]; me = bpy.data.meshes.new('c'); me.from_pydata([tuple(v) for v in W], [], F); me.update(); cerrar(me, mat, dentro, desgaste=False, liso=40)
    return V, m
@prop('costa', 'Lancha', 'embarcacion', vida=350, lejos=190, color=[0xe0dccf, 0x4a6a80, 0xa8503a, 0x6d7350], nota='y = 0 es la línea de agua; estática')
def lancha():
    S = [(-3.1, .05, .98, .62, 1.3), (-2.8, .42, .95, .2, 1.4), (-2.2, .76, .9, -.16, 1.5), (-1.3, 1.0, .85, -.33, 1.8), (0, 1.1, .8, -.38, 2.0), (1.4, 1.1, .78, -.36, 2.2), (2.6, 1.04, .78, -.32, 2.4)]
    with tinte(): V, m = _casco(S, 'plastico', 0xffffff, 9, dentro=0xffffff)
    # Espejo de popa, borda de goma, franja y cubierta de proa.
    k = len(V) - m; libre('plastico', 0xd9d4c4, V[k:], [tuple(range(m))])
    for s in (0, m - 1): cano('goma', 0x35342f, [V[a * m + s] for a in range(0, len(V) // m)], .04, 7, 1)
    tela('plastico', 0xd9d4c4, lambda u, v: (lambda z: Vector(((v - .5) * 2 * np.interp(z, [q[0] for q in S], [q[1] for q in S]) * .97, np.interp(z, [q[0] for q in S], [q[2] for q in S]) + .06 * (1 - (2 * v - 1) ** 2), z)))(-3.08 + u * 1.78), 6, 6)
    caja('wood', 0x9c8a6c, (0, .1, .75), (1.75, .03, 3.6), b=.0)
    # Consola con parabrisas, volante, butacas y motor fuera de borda.
    with clave():
        lado('plastico', 0xd9d4c4, [(-1.3, .1), (-1.3, .95, .05), (-.75, 1.05, .08), (-.55, .85, .05), (-.55, .1)], 1.5, .03, vueltas=2)
        libre('vidrio', 0x52646a, [(-.72, .98, -1.2), (.72, .98, -1.2), (.6, 1.45, -.85), (-.6, 1.45, -.85)], [(0, 1, 2, 3)])
    for s in (-1, 1): libre('vidrio', 0x52646a, [(s * .72, .98, -1.2), (s * .74, 1.0, -.72), (s * .6, 1.45, -.85)], [(0, 1, 2)]); caja('plastico', 0x3c4a52, (s * .42, .42, .15), (.5, .12, .5), b=.04); caja('plastico', 0x3c4a52, (s * .42, .72, .42), (.5, .55, .12), (-.15, 0, 0), b=.04); caja('plastico', 0xd9d4c4, (s * .42, .22, .15), (.4, .3, .4), b=.02)
    caja('plastico', 0x3c4a52, (0, .42, 2.0), (1.8, .14, .5), b=.05); caja('plastico', 0xd9d4c4, (0, .23, 2.0), (1.8, .28, .46), b=.02)
    if E.niv < 2:
        cano('steel', ACERO, [(-.65, .97, -1.22), (-.6, 1.47, -.85), (0, 1.5, -.88), (.6, 1.47, -.85), (.65, .97, -1.22)], .018, 7, 3); aro_v(.35, .98, -.5, .17, .015, .9)
        cano('steel', ACERO, [(-.85, .92, -1.7), (-.62, 1.2, -2.1), (-.2, 1.26, -2.75), (.0, 1.27, -2.9), (.2, 1.26, -2.75), (.62, 1.2, -2.1), (.85, .92, -1.7)], .018, 7, 3); [barra('steel', ACERO, (s * .5, .95, -2.3), (s * .52, 1.22, -2.27), .013, 6) for s in (-1, 1)]
        calco('radio', (-.32, .92, -.585), .4, .22, pi, rx=0); _soga([(0, 1.02, -2.7), (.15, 1.02, -2.4), (-.1, 1.0, -2.2), (.12, 1.0, -2.05)], .015); calco('patente', (1.055, .52, -1.2), .6, .22, -pi / 2 + .12, rz=0) if 0 else None
    with en(0, 0, 2.72):
        lado('plastico', 0x33383a, [(-.1, .78, .05), (-.12, 1.2, .1), (.05, 1.32, .1), (.42, 1.26, .1), (.45, .95, .1), (.3, .78, .05)], .4, .05, vueltas=2); lado('plastico', 0x4a4e4d, [(.02, .8), (.04, -.35), (.3, -.35), (.28, .8)], .13, .02); caja('steel', HIERRO, (0, .62, -.04), (.3, .36, .12), b=.02); lado('plastico', 0x4a4e4d, [(-.05, -.3, .05), (.35, -.3, .05), (.35, -.34), (-.05, -.34)], .22, .005)
        if E.niv < 2: calco('chapa_datos', (0, 1.1, .4555), .24, .1, pi); barra('steel', HIERRO, (0, -.45, -.1), (0, -.45, .36), .055, 9, .035); [libre('steel', ACERO, [(.03 * cos(a), -.45 + .03 * sin(a), .36), (.17 * cos(a - .45), -.45 + .17 * sin(a - .45), .32), (.17 * cos(a + .45), -.45 + .17 * sin(a + .45), .42)], [(0, 1, 2)]) for a in (0, 2.1, 4.2)]
    c_caja((0, .3, .2), (2.2, 1.15, 4.9), mat='madera', pen=True); c_caja((0, .45, -2.6), (1.2, .9, 1.0), mat='madera', pen=True); c_caja((0, .8, 2.9), (.4, 1.1, .5))
def aro_v(x, y, z, r, g, incl):
    """Volante inclinado."""
    M = mov(x, y, z, rx=incl - pi / 2 + .6); cano('goma', NEGRO, [M @ Vector((r * cos(a), r * sin(a), 0)) for a in np.linspace(0, 2 * pi, 13)], g, 6, 1)
    for a in (pi / 2, 3.67, 5.76): barra('steel', NEGRO, M @ Vector((0, 0, 0)), M @ Vector((r * cos(a), r * sin(a), 0)), g * .8, 5)
    barra('steel', NEGRO, M @ Vector((0, 0, 0)), M @ Vector((0, 0, -.2)), .02, 6)
@prop('costa', 'Bote de goma', 'embarcacion', vida=140, pen=True, mat='goma', lejos=170, nota='y = 0 es la línea de agua; estático')
def bote_goma():
    # Tubos inflados: herradura cerrada en la proa, conos de popa, piso, travesaños y remos.
    G, G2 = 0x4b504a, 0x3a3e39; r = .235; y = .2; k = 3 if E.niv == 0 else 2 if E.niv == 1 else 1
    f = [(.72, y, 2.15), (.74, y, 1.2), (.74, y, 0), (.72, y + .02, -1.0), (.56, y + .1, -1.72), (.2, y + .2, -2.12), (-.2, y + .2, -2.12), (-.56, y + .1, -1.72), (-.72, y + .02, -1.0), (-.74, y, 0), (-.74, y, 1.2), (-.72, y, 2.15)]
    with clave(): cano('goma', G, f if E.niv < 2 else f[::2] + [f[-1]], r, 14 if E.niv < 2 else 12, k)
    for s in (-1, 1):
        with en(s * .72, y, 2.15): torno('goma', G2, [(0, r), (.2, r * .8), (.42, r * .3), (.46, .01)], (0, 0), 12, 'z')
        for z in (-.55, .75): barra('goma', G2, (s * .74, y, z - .05), (s * .74, y, z + .05), r + .006, 14, tapas=False) if E.niv < 2 else None
    caja('goma', G2, (0, .06, .15), (1.1, .06, 3.9), b=0); caja('wood', 0x8a7a5e, (0, .32, 1.95), (1.05, .5, .05), b=.01)
    for z in (-.5, .7): barra('goma', G2, (-.6, .27, z), (.6, .27, z), .14, 12)
    if E.niv < 2:
        for s in (-1, 1):
            _soga([(s * .97, .22, -1.0), (s * 1.0, .12, -.55), (s * .985, .24, -.1), (s * 1.0, .12, .35), (s * .985, .24, .8), (s * 1.0, .12, 1.25), (s * .97, .24, 1.7)], .011, 2)
            for z in (-.1, .8): torno('goma', NEGRO, [(-.02, .05), (.0, .05)], (0, 0), 8, 'x') if 0 else None
            barra('wood', MAD3, (s * .5, .5, -1.05), (s * .62, .5, .55), .02, 7); caja('wood', MAD3, (s * .635, .5, .75), (.03, .15, .45), (0, s * .07, 0), b=.01)
        with en(0, .25, 1.99): lado('plastico', 0x33383a, [(-.06, .3, .04), (-.06, .56, .08), (.1, .64, .08), (.32, .58, .08), (.32, .36, .05)], .28, .04, vueltas=2); lado('plastico', 0x4a4e4d, [(.05, .32), (.07, -.6), (.22, -.6), (.2, .32)], .09, .015); barra('steel', HIERRO, (0, .45, -.05), (.05, .5, -.5), .017, 6)
        caja('plastico', 0xa8402f, (.25, .24, 1.45), (.34, .26, .24), (0, .2, 0), b=.03); _soga([(0, .5, -2.3), (0, .3, -2.42), (.1, .02, -2.5)], .013)
    c_caja((-.74, .2, .2), (.48, .48, 4.2)); c_caja((.74, .2, .2), (.48, .48, 4.2)); c_caja((0, .32, -2.05), (1.0, .48, .5)); c_caja((0, .06, .15), (1.1, .08, 3.9))
@prop('costa', 'Boya de canal', 'puerto', lejos=110, color=[0xa8402f, 0x4d7a55, 0xc09a3c], nota='y = 0 es la línea de agua; la luz titila en el punto luz')
def boya_canal():
    with tinte():
        with clave(): torno('paint', 0xffffff, [(-.55, .3), (-.5, .55), (-.3, .8), (.18, .84), (.3, .78), (.42, .3)] if E.niv == 0 else [(-.5, .55), (-.1, .84), (.25, .8), (.42, .3)], (0, 0), 22, 'y')
        for i in range(4):
            a = pi / 4 + i * pi / 2
            with clave(): perfil_barra('paint', 0xffffff, (.52 * cos(a), .3, .52 * sin(a)), (.16 * cos(a), 2.0, .16 * sin(a)), .05, .05)
            for y, r in ((.95, .4), (1.5, .28)): b = a + pi / 2; perfil_barra('paint', 0xffffff, (r * cos(a), y, r * sin(a)), (r * cos(b), y, r * sin(b)), .035, .035)
        for r in (0, pi / 2): caja('paint', 0xffffff, (0, 1.35, 0), (.5, .75, .012), (0, r, 0), b=0)
        torno('paint', 0xffffff, [(1.98, .24), (2.03, .24)], (0, 0), 14, 'y')
    torno('goma', NEGRO, [(-.06, .84), (-.04, .885), (.08, .885), (.1, .84)], (0, 0), 22, 'y'); torno('paint', NEGRO, [(2.03, .09), (2.1, .1)], (0, 0), 10, 'y'); torno('glow', 0xffd9a0, [(2.1, .085), (2.22, .08), (2.28, .03)], (0, 0), 10, 'y')
    if E.niv < 2: [cano('steel', HIERRO, [(s * .6, .3, 0), (s * .6, .42, 0), (s * .45, .42, 0), (s * .45, .33, 0)], .025, 7, 2) for s in (-1, 1)]
    c_cil((0, -.55, 0), .84, .95); c_cil((0, .4, 0), .32, 1.7); punto('luz', 0, 2.2, 0)
@prop('costa', 'Boyarines y sogas', 'puerto', vida=30, pen=True, mat='plastico', lejos=70, nota='flotadores apilados en tierra')
def boyarines():
    for x, y, z, r, c in ((-.3, .26, 0, .26, 0xc7602f), (.28, .24, -.1, .24, 0xd8d2c0), (.02, .22, .42, .22, 0xc7602f), (.0, .6, .08, .22, 0xc09a3c), (.62, .17, .3, .17, 0xa8402f), (-.62, .19, .42, .19, 0xd8d2c0)):
        with en(x, y, z, rx=an(.7), rz=an(.7)):
            with clave(): torno('plastico', c, [(-r * 1.0, .02), (-r * .86, r * .5), (-r * .5, r * .87), (0, r), (r * .5, r * .87), (r * .86, r * .5), (r * 1.02, r * .16), (r * 1.22, r * .13), (r * 1.24, .02)] if E.niv < 2 else [(-r, .02), (-r * .4, r * .95), (r * .4, r * .95), (r, .02)], (0, 0), 16, 'y')
            if E.niv == 0: torno('plastico', NEGRO, [(-.02, r + .004), (.02, r + .004)], (0, 0), 16, 'y')
    if E.niv < 2:
        for k in range(5): aro_soga(.7 + an(.02), .03 + k * .04, -.45, .26 - k * .012, .022)
        _soga([(.45, .02, -.4), (.1, .02, -.6), (-.4, .02, -.5), (-.75, .02, -.1)], .02)
    c_cil((-.05, 0, .1), .62, .7)

# ---------- Pesca ----------
@prop('costa', 'Redes de pesca', 'pesca', vida=40, pen=True, mat='tela', lejos=70, nota='percha con redes secándose')
def redes_pesca():
    for x in (-1.7, 0, 1.7):
        with clave(): barra('wood', GRIS_M2, (x, 0, 0), (x + an(.05), 2.05, an(.04)), .05, 8)
        if E.niv < 2: perfil_barra('wood', GRIS_M2, (x, .9, 0), (x, 0, .75), .06, .05)
    barra('wood', GRIS_M, (-2.0, 2.0, 0), (2.0, 1.97, 0), .04, 8)
    # Dos paños colgando con caída y otro amontonado en el piso.
    for x0, x1, h, q, f in ((-1.85, .35, 1.75, -.1, 1), (.1, 1.9, 1.35, .09, 2)): paño('pesca', lambda u, v: Vector((x0 + (x1 - x0) * u, 2.04 - v * (h + .22 * sin(u * 9 * f)) - .03 * sin(u * 31), q * (1 + v * 1.8) + .14 * v * sin(u * 15 + f) + .3 * max(0, v - .85) * sin(u * 5))), 18, 8, 'calado', 2, 2)
    paño('pesca', lambda u, v: (lambda a, r: Vector((-.9 + 1.1 * r * cos(a), .04 + .36 * (1 - r) ** .6 * (1 + .35 * sin(a * 4 + r * 9)), -.75 + .7 * r * sin(a))))(u * 2 * pi, v), 20, 6, 'calado', 3, 1)
    if E.niv < 2:
        for i in range(11): torno('plastico', (0xc7602f, 0xd8d2c0)[i % 2], [(-.05, .03), (-.02, .055), (.02, .055), (.05, .03)], (0, 0), 8, 'x') if 0 else barra('plastico', (0xc7602f, 0xd8d2c0)[i % 2], (-1.75 + i * .2, 2.045, -.08), (-1.67 + i * .2, 2.045, -.08), .045, 8)
        _soga([(-1.9, 2.05, -.05), (-.7, 2.06, -.06), (.35, 2.05, -.05)], .012, 2); [torno('plastico', 0xc7602f, [(y - .09, .02), (y - .05, .08), (y + .05, .08), (y + .09, .02)], (x, z), 10, 'y') for x, y, z in ((-1.3, .16, -1.1), (-.5, .3, -.95), (-.9, .36, -.6))]
    for x in (-1.7, 0, 1.7): c_cil((x, 0, 0), .06, 2.05, 'madera', False)
    c_caja((0, 1.2, 0), (3.8, 1.6, .4)); c_caja((-.9, .15, -.75), (1.8, .3, 1.2))
@prop('costa', 'Cajones de pescado', 'pesca', vida=50, pen=True, mat='plastico', lejos=90)
def cajones_pescado():
    def c_(x, y, z, r, col, lleno):
        with en(x, y, z, ry=r):
            for s in (-1, 1): caja('plastico', col, (s * .385, .13, 0), (.03, .24, .5), b=0); caja('plastico', col, (0, .13, s * .235), (.77, .24, .03), b=0)
            caja('plastico', col, (0, .02, 0), (.76, .03, .47), b=0)
            if E.niv == 0:
                for s in (-1, 1): caja('plastico', col, (0, .245, s * .245), (.82, .03, .05), b=.008 if lleno else 0); caja('goma', NEGRO, (s * .402, .19, 0), (.004, .04, .16), b=0); [caja('plastico', col, (-.24 + i * .16, .12, s * .252), (.03, .2, .012), b=0) for i in range(4)]
            if lleno: calco('pescado', (0, .2, 0), .74, .44, rx=pi / 2)
    B, N, A = 0xd8d2c0, 0xc7602f, 0x4a7288
    if E.niv < 2: pal()
    else: caja('wood', GRIS_M2, (0, .07, 0), (1.7, .14, 1.05), b=0)
    for x, z, n, c, r in ((-.42, -.26, 4, A, 0), (.42, -.26, 2, N, .02), (-.42, .27, 3, B, 0), (.42, .27, 3, A, -.02)):
        if E.niv == 2: caja('plastico', c, (x, .14 + n * .116, z), (.8, n * .232, .5), (0, r, 0), b=0); calco('pescado', (x, .142 + n * .232, z), .74, .44, rx=pi / 2); continue
        for i in range(n): c_(x + an(.012), .14 + i * .232, z + an(.01), r + an(.03), c, i == n - 1)
    c_(1.18, 0, -.2, .5, N, True)
    if E.niv < 2: c_(1.2, 0, .55, -.3, B, False); caja('steel', ACERO, (.42, .7, -.26), (.4, .02, .3), b=0) if 0 else None
    c_caja((-.42, .6, 0), (.84, 1.2, 1.04)); c_caja((.42, .45, 0), (.84, .9, 1.04)); c_caja((1.2, .13, .15), (.8, .26, 1.3))
def pal():
    for x in (-.8, 0, .8): caja('wood', GRIS_M2, (x, .05, 0), (.1, .1, 1.05), b=0)
    n = 6 if E.niv == 0 else 1
    for i in range(n): caja('wood', uno((GRIS_M, GRIS_M2)), (0, .12, -.52 + 1.04 / n * (i + .5)), (1.7, .025, 1.04 / n - (.04 if n > 1 else 0)), b=0)
@prop('costa', 'Trampa para langostas', 'pesca', vida=25, pen=True, mat='madera', lejos=60)
def trampa_langosta():
    for z in (-.42, 0, .42):
        cano('wood', MAD2, [(.3 * cos(a), .04 + .38 * sin(a), z) for a in np.linspace(0, pi, 7)], .018, 6, 1); caja('wood', MAD2, (0, .03, z), (.62, .04, .04), b=0)
    for a in np.linspace(.08, pi - .08, 9 if E.niv < 2 else 4): caja('wood', uno((MAD, MAD3)), (.31 * cos(a), .04 + .39 * sin(a), 0), (.045, .016, .92), (0, 0, a - pi / 2), b=0)
    paño('pesca', lambda u, v: Vector((.29 * cos(pi * u), .04 + .37 * sin(pi * u), -.41 + v * .82)), 8, 1); [paño('pesca', lambda u, v: Vector((.29 * (1 - 2 * u) * (.3 + .7 * v), .06 + .36 * v * sin(pi * u) + .1 * (1 - v), s * (.42 - .2 * (1 - v)))), 6, 2) for s in (-1, 1)]
    if E.niv < 2: _soga([(0, .43, .3), (.2, .3, .6), (.4, .02, .7), (.1, .02, .85)], .013)
    c_caja((0, .2, 0), (.62, .42, .94))
@prop('costa', 'Faro', 'hito', lejos=260, mat='hormigon', nota='19 m; la puerta mira a -z; la lámpara está en el punto luz')
def faro():
    B, RO = 0xe2dccc, 0xa8402f; H = 13.2; r = lambda y: 2.35 - .95 * (y / H) ** .8; n = 28
    torno('piedra', 0xb5aa94, [(-.8, 3.1), (.35, 3.1), (.5, 3.0), (.52, 2.4)], (0, 0), n, 'y')
    with clave():
        for i in range(5): y0, y1 = .45 + i * 2.55, .45 + (i + 1) * 2.55; torno('revoque', (B, RO)[i % 2], [(y0, r(y0)), ((y0 + y1) / 2, r((y0 + y1) / 2)), (y1, r(y1))] if E.niv < 2 else [(y0, r(y0)), (y1, r(y1))], (0, 0), n, 'y')
        torno('hormigon', HORM, [(H - .05, 1.42), (H + .15, 2.05), (H + .32, 2.15), (H + .4, 2.12)], (0, 0), n, 'y')
        # Linterna vidriada con cúpula y veleta.
        torno('paint', B, [(H + .38, 1.05), (H + 1.0, 1.05), (H + 1.05, 1.12), (H + 1.12, 1.12)], (0, 0), 16, 'y'); torno('vidrio', 0x6c7f80, [(H + 1.12, 1.0), (H + 2.9, 1.0)], (0, 0), 12, 'y'); torno('paint', RO, [(H + 2.88, 1.25), (H + 2.98, 1.27), (H + 3.3, 1.05), (H + 3.75, .6), (H + 3.95, .22), (H + 4.05, .2), (H + 4.2, .22), (H + 4.35, .02)], (0, 0), 16, 'y')
    if E.niv < 2:
        for i in range(8 if E.niv else 12): a = i * 2 * pi / (8 if E.niv else 12); perfil_barra('paint', B, (1.02 * cos(a), H + 1.1, 1.02 * sin(a)), (1.02 * cos(a), H + 2.92, 1.02 * sin(a)), .05, .05); b = a; barra('steel', GRIS, (2.02 * cos(b), H + .38, 2.02 * sin(b)), (2.02 * cos(b), H + 1.42, 2.02 * sin(b)), .025, 6)
        for y in (H + .75, H + 1.08, H + 1.42): cano('steel', GRIS, [(2.02 * cos(a), y, 2.02 * sin(a)) for a in np.linspace(0, 2 * pi, 25)], .02, 5, 1)
        torno('glow', 0xfff0cc, [(H + 1.5, .2), (H + 1.7, .34), (H + 2.2, .34), (H + 2.4, .2)], (0, 0), 12, 'y'); barra('steel', HIERRO, (0, H + 4.3, 0), (0, H + 5.4, 0), .02, 6); perfil_barra('steel', HIERRO, (-.4, H + 4.9, 0), (.45, H + 4.9, 0), .03, .03)
    # Puerta con alero y escalones, ventanas que suben en espiral.
    caja('wood', 0x55606a, (0, 1.55, -2.22), (1.05, 2.05, .25), b=.02); caja('piedra', 0xb5aa94, (0, 2.68, -2.25), (1.5, .2, .55), b=.03)
    for s in (-1, 1): caja('piedra', 0xb5aa94, (s * .64, 1.55, -2.22), (.22, 2.1, .4), b=.03)
    for i in range(3): caja('piedra', 0xb5aa94, (0, .42 - i * .17, -3.05 - i * .32), (1.9, .18, .5 + .3), b=.02)
    if E.niv == 0: [caja('steel', HIERRO, (.0, y, -2.35), (.95, .05, .02), b=0) for y in (1.0, 2.1)]; torno('steel', 0xc09a3c, [(-2.42, .04), (-2.36, .02)], (.38, 1.5), 8, 'z')
    for i, (y, a) in enumerate(((3.7, -pi / 2), (6.2, -.2), (8.7, 1.4), (11.2, -pi / 2))):
        with en((r(y) - .06) * cos(a), y, (r(y) - .06) * sin(a), ry=-a - pi / 2, rx=0): caja('piedra', 0xb5aa94, (0, 0, 0), (.74, 1.06, .2), b=.02); caja('vidrio', 0x3b4a4c, (0, 0, -.09), (.5, .8, .05), b=0); caja('paint', B, (0, 0, -.12), (.04, .8, .02), b=0) if E.niv < 2 else None
    c_cil((0, -.8, 0), 3.05, 1.3); c_cil((0, .5, 0), 2.3, 6.0); c_cil((0, 6.5, 0), 1.85, 6.6); c_cil((0, H, 0), 2.12, .4); c_cil((0, H + .4, 0), 1.2, 3.6); punto('luz', 0, H + 1.95, 0); punto('puerta', 0, .5, -2.4)
