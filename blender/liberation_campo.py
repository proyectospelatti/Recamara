# Grupo campo: chacra, caminos, puentes y tendido eléctrico. Algunos salen de campo.py con nivel lejano nuevo.
from liberation import *
from liberation_base import MAD, MAD2, MAD3, HIERRO, ACERO, GRIS, NEGRO, HORM
from liberation_ciudad import CREMA
# Las ruedas del tractor, con menos caras que las del modo clásico.
campo.rueda = lambda r, w, x, y, z, llanta=0xb9a05a, tacos=0, mat='paint', goma='goma': rueda(r, w, x, y, z, llanta, tacos and 12, 5, mat)
CHAPA, CORT, CORT2 = 0x9c9e98, 0x8a745a, 0x7a654d

@prop('campo', 'Tractor', 'chacra', vida=400, lejos=230)
def tractor():
    campo.tractor()
    c_caja((0, .95, -.6), (.62, .9, 2.0)); c_caja((0, .8, .5), (.9, .7, 1.0))
    for s in (-1, 1): c_caja((s * .74, .76, .62), (.38, 1.5, 1.5), mat='goma'); c_caja((s * .6, .42, -1.2), (.22, .84, .84), mat='goma')
@prop('campo', 'Silo', 'chacra', vida=0, lejos=260, nota='8,5 m; conviene ponerlos de a dos o tres')
def silo():
    R_, H = 2.1, 6.6; n = 30
    torno('hormigon', HORM, [(-.3, 2.4), (.25, 2.4), (.28, 2.36), (.28, 2.0)], (0, 0), n, 'y')
    with clave():
        P = [(.28, R_)]
        for i in range(22 if E.niv == 0 else 0): y = .28 + (i + 1) * (H - .28) / 22; P += [(y - .14, R_ + .022), (y, R_ - .006)]
        torno('steel', CHAPA, P + ([(H, R_)] if E.niv else []) + [(H + .02, R_ + .07), (H + .05, R_ + .06), (H + 1.05, .42), (H + 1.07, .42)], (0, 0), n if E.niv < 2 else 22, 'y')
        torno('steel', GRIS, [(H + 1.05, .36), (H + 1.35, .36), (H + 1.37, .5), (H + 1.62, .04)] if E.niv < 2 else [(H + 1.05, .4), (H + 1.6, .04)], (0, 0), 14, 'y')
    if E.niv < 2:
        for i in range(12): a = i * pi / 6 + .1; perfil_barra('steel', GRIS, ((R_ + .03) * cos(a), .28, (R_ + .03) * sin(a)), ((R_ + .03) * cos(a), H, (R_ + .03) * sin(a)), .06, .05, 0); perfil_barra('steel', CHAPA, ((R_ + .02) * cos(a), H + .08, (R_ + .02) * sin(a)), (.4 * cos(a), H + 1.08, .4 * sin(a)), .05, .04)
        # Escalera con guardahombre, compuerta y caño de carga.
        for x in (-.22, .22): perfil_barra('steel', GRIS, (x, .3, -R_ - .16), (x, H + .5, -R_ - .16), .045, .03)
        for i in range(20 if E.niv == 0 else 0): barra('steel', GRIS, (-.22, .5 + i * .32, -R_ - .16), (.22, .5 + i * .32, -R_ - .16), .012, 5)
        for i in range(5): cano('steel', GRIS, [(-.22, 2.6 + i * .95, -R_ - .16), (-.38, 2.6 + i * .95, -R_ - .5), (0, 2.6 + i * .95, -R_ - .82), (.38, 2.6 + i * .95, -R_ - .5), (.22, 2.6 + i * .95, -R_ - .16)], .014, 4, 2)
        for x in (-.3, 0, .3): perfil_barra('steel', GRIS, (x, 2.6, -R_ - (.52 if x else .82)), (x, 6.4, -R_ - (.52 if x else .82)), .03, .008)
        with en(ry=2.4): caja('steel', GRIS, (0, 1.05, -R_ - .02), (.85, 1.2, .1), b=.02); caja('steel', CHAPA, (0, 1.05, -R_ - .08), (.7, 1.02, .04), b=.012); barra('steel', HIERRO, (-.2, 1.05, -R_ - .14), (.2, 1.05, -R_ - .14), .018, 6)
        cano('steel', GRIS, [(.3, H + 1.3, 0), (1.4, H + 1.15, .1), (3.4, H - .8, .2), (3.6, H - 1.3, .2)], .11, 10, 2); perfil_barra('steel', GRIS, (3.45, 0, .2), (3.45, H - .9, .2), .09, .09)
    c_cil((0, -.3, 0), 2.4, .58, 'hormigon'); c_cil((0, .28, 0), 2.13, H - .2); c_cil((0, H, 0), 1.2, 1.1); punto('escalera', 0, .3, -R_ - .3)
@prop('campo', 'Galpón de chapa', 'chacra', lejos=230, mat='metal', pen=True, nota='10 x 14 m, se entra; portón corredizo entreabierto en z-, abierto en z+')
def galpon():
    W, L, H, HP = 5.0, 7.0, 3.6, 5.3; C, C2 = 0xa8aaa2, 0x93806c
    caja('hormigon', 0xa39d90, (0, .04, 0), (2 * W + .3, .1, 2 * L + .3), b=0)
    m = lambda: uno((C, C, 0xb3b2a8, C2))
    # Costados en paños de chapa de distinto desgaste, con lucarnas.
    k = 5 if E.niv < 2 else 1; w = 2 * L / k
    for s in (-1, 1):
        for i in range(k):
            z = -L + w * (i + .5)
            with clave(): ondulada('oxida', m() if E.niv < 2 else C, w, H, .28 if E.niv == 0 else .6, .035, mov(s * W, .08, z, ry=-s * pi / 2), True)
            if i in (1, 3) and E.niv < 2: caja('plastico', 0xc9c8b4, (s * (W + .01), 2.7, z), (.07, .8, 1.6), b=0)
        d = math.hypot(W + .35, (HP - H) * (W + .35) / W); a = math.atan2(HP - H, W)
        for i in range(k):
            z = -L + w * (i + .5); x = (W + .35) / 2
            with clave(): ondulada('oxida', m() if E.niv < 2 else C, w + (.3 if k == 1 else .02), d, .28 if E.niv == 0 else .6, .035, Matrix.Translation((s * (W + .35), HP + .12 - (HP - H) * (W + .35) / W, z)) @ Matrix.Rotation(-s * pi / 2, 4, 'Y') @ Matrix.Rotation(pi / 2 - a, 4, 'X'), True)
    perfil_barra('oxida', GRIS, (0, HP + .16, -L - .1), (0, HP + .16, L + .1), .5, .05)
    # Frentes: hastial recortado y vano del portón de 4,2 m.
    for q in (-1, 1):
        for s in (-1, 1):
            V = [(s * 2.1, .08), (s * W, .08), (s * W, H), (s * 2.1, HP - (HP - H) * 2.1 / W)]
            with clave(): libre('oxida', C, [(x, y, q * L) for x, y in V], [(0, 1, 2, 3)])
            if E.niv == 0: [perfil_barra('oxida', C, (s * x, .08, q * (L + .02)), (s * x, HP - (HP - H) * x / W, q * (L + .02)), .05, .05) for x in np.arange(2.2, W, .28)]
        with clave(): libre('oxida', C2, [(-2.1, 3.7, q * L), (2.1, 3.7, q * L), (2.1, HP - (HP - H) * 2.1 / W, q * L), (0, HP, q * L), (-2.1, HP - (HP - H) * 2.1 / W, q * L)], [(0, 1, 2, 3, 4)])
        perfil_barra('steel', HIERRO, (-4.4, 3.78, q * (L + .1)), (4.4, 3.78, q * (L + .1)), .1, .08)
    for x, f in ((-2.9, 1), (1.05, -1)):   # hojas del portón, sobre z-
        ondulada('paint', 0x6d4438, 2.1, 3.55, .28, .03, mov(x, .12, -L - .1), True)
        if E.niv < 2:
            for y in (.3, 1.9, 3.5): perfil_barra('paint', 0x55362c, (x - 1.05, y, -L - .15), (x + 1.05, y, -L - .15), .1, .04)
            perfil_barra('paint', 0x55362c, (x - 1.0, .3, -L - .16), (x + 1.0, 1.9, -L - .16), .1, .03)
    # Pórticos de hierro y correas.
    for z in (-L + .1, -L / 2, 0, L / 2, L - .1) if E.niv < 2 else ():
        for s in (-1, 1): perfil_barra('steel', 0x6d5c50, (s * (W - .12), .08, z), (s * (W - .12), H, z), .18, .12); perfil_barra('steel', 0x6d5c50, (s * (W - .12), H - .05, z), (0, HP - .06, z), .18, .1); perfil_barra('steel', 0x6d5c50, (s * (W - .2), H - 1.0, z), (s * (W - 1.1), H + .25, z), .08, .08) if E.niv == 0 else None
    if E.niv == 0:
        for s in (-1, 1):
            for x in (1.2, 2.6, 4.0): perfil_barra('steel', 0x6d5c50, (s * x, HP - (HP - H) * x / W + .04, -L), (s * x, HP - (HP - H) * x / W + .04, L), .07, .07)
            barra('steel', GRIS, (s * (W + .4), H - .02, -L), (s * (W + .4), H - .02, L), .07, 7); cano('steel', GRIS, [(s * (W + .4), H - .05, -L + .2), (s * (W + .14), H - .4, -L + .2), (s * (W + .1), .2, -L + .2)], .05, 7, 2)
        for z in (-3.5, 3.5): torno('steel', GRIS, [(HP + .15, .2), (HP + .5, .2), (HP + .52, .34), (HP + .62, .36), (HP + .8, .1)], (0, z), 12, 'y')
    for s in (-1, 1):
        c_caja((s * W, H / 2, 0), (.1, H, 2 * L))
        for q in (-1, 1): c_caja((s * 3.55, 2.1, q * L), (2.9, 4.2, .1))
        for i in range(3): x = s * (W + .35) * (i + .5) / 3; c_caja((x, HP + .1 - (HP - H) * abs(x) / W, 0), ((W + .35) / 3, .62, 2 * L + .2))
        for z in (-L + .1, -L / 2, 0, L / 2, L - .1): c_caja((s * (W - .12), H / 2, z), (.14, H, .2), pen=False)
    for q in (-1, 1): c_caja((0, 4.3, q * L), (4.2, 1.2, .1))
    c_caja((-2.9, 1.9, -L - .1), (2.1, 3.55, .08)); c_caja((1.05, 1.9, -L - .1), (2.1, 3.55, .08)); punto('entrada', -.9, .08, -L - 1); punto('entrada', 0, .08, L + 1, pi)
@prop('campo', 'Molino de viento de agua', 'chacra', lejos=260, nota='la rueda es otro objeto (molino_aspas) y gira en z sobre el punto eje')
def molino():
    if E.niv < 2: campo.molino_agua()
    else:
        with clave():
            for i in (-1, 1):
                for j in (-1, 1): barra('steel', 0x8b8d88, (i * .95, 0, j * .95), (i * .12, 7.6, j * .12), .045, 4, tapas=False)
            lado('steel', 0x9c9f96, [(1.35, 7.48), (1.35, 8.1), (2.35, 8.3), (2.2, 7.8), (2.35, 7.3)], .02, 0); torno('steel', 0x8a8c86, [(0, 1.5), (1.0, 1.5)], (2.9, .4), 20, 'y')
        for k in range(1, 5): y = 7.6 * k / 5; a = .95 - .83 * y / 7.6; [perfil_barra('steel', 0x83857f, (c * a, y, -d * a), (d * a, y, c * a), .04, .04) for c, d in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    for i in (-1, 1):
        for j in (-1, 1): c_caja((i * .75, 1.2, j * .75), (.16, 2.4, .16))
    c_cil((2.9, 0, .4), 1.52, 1.0); punto('eje', 0, 7.75, -.5); punto('agua', 2.9, .8, .4)
@prop('campo', 'Rueda del molino', 'chacra', pen=True, vida=120, lejos=80, nota='origen en el eje; girar en z')
def molino_aspas():
    campo.aspas(); c_caja((0, 0, 0), (2.4, 2.4, .2))
def _fardo(x, y, z, ry=0, i=0):
    caja('paja', uno((0xcfae62, 0xbf9d52, 0xd8b970)), (x, y, z), (.98, .44, .5), (0, ry, 0), b=.04, desgaste=False)
    if E.niv == 0:
        with en(x, y, z, ry=ry):
            for q in (-.24, .24): perfil_barra('cloth', 0x6f5a34, (q, .2215, -.25), (q, .2215, .25), .014, .006); [perfil_barra('cloth', 0x6f5a34, (q, -.22, s * .2515), (q, .22, s * .2515), .014, .006) for s in (-1, 1)]
@prop('campo', 'Pila de fardos', 'chacra', vida=0, mat='tierra', lejos=70, nota='frena balas livianas')
def fardos():
    for f, (n, m) in enumerate(((3, 4), (2, 4), (2, 2))):
        for i in range(n):
            for j in range(m):
                if f == 2 and j == 1 and i == 0: continue
                _fardo((i - (n - 1) / 2) * 1.01 + an(.025), .22 + f * .44, (j - (m - 1) / 2) * .515 + an(.02), an(.03))
    if E.niv == 0:
        for _ in range(26): a = az(0, 6.28); d = az(1.2, 2.0); perfil_barra('paja', 0xd8b970, (d * cos(a), .012, d * sin(a) * .8), (d * cos(a) + an(.15), .02, d * sin(a) * .8 + an(.15)), .012, .008)
        _fardo(1.9, .22, .7, .5)
    c_caja((0, .22, 0), (3.05, .44, 2.1)); c_caja((0, .66, 0), (2.05, .44, 2.1)); c_caja((0, 1.1, 0), (2.05, .44, 1.05)); c_caja((1.9, .22, .7), (.98, .44, .5), .5)
@prop('campo', 'Rollo de pasto', 'chacra', mat='tierra', lejos=44)
def rollo():
    with clave():
        torno('paja', 0xc9a85c, [(-.62, .02), (-.6, .3), (-.63, .5), (-.6, .7), (-.56, .76), (-.3, .785), (0, .77), (.3, .785), (.56, .76), (.6, .7), (.63, .5), (.6, .3), (.62, .02)] if E.niv < 2 else [(-.6, .77), (.6, .77)], (.75, 0), 22 if E.niv < 2 else 20, 'x')
    if E.niv < 2:
        for x in np.linspace(-.5, .5, 6 if E.niv == 0 else 2): cano('cloth', 0x8d7a4c, [(x, .75 + .788 * cos(a), .788 * sin(a)) for a in np.linspace(0, 2 * pi, 17)], .006, 3, 1)
        for s in (-1, 1): cano('paja', 0xa88a48, [(s * .635, .75 + (.08 + a * .034) * cos(a), (.08 + a * .034) * sin(a)) for a in np.linspace(0, 18, 40)], .012, 3, 1)
        for _ in range(14): a = an(1); x = an(.8); perfil_barra('paja', 0xd8b970, (x, .012, a), (x + an(.15), .015, a + an(.2)), .014, .008)
    c_caja((0, .75, 0), (1.24, 1.5, 1.1)); c_caja((0, .75, 0), (1.24, 1.0, 1.5))
@prop('campo', 'Tranquera', 'cerco', vida=120, pen=True, mat='madera', lejos=80)
def tranquera():
    campo.tranquera()
    for x in (-1.75, 1.75): c_cil((x, 0, 0), .1, 1.5, pen=False)
    c_caja((0, .75, .02), (3.3, 1.05, .12))
@prop('campo', 'Alambrado, tramo', 'cerco', vida=60, pen=True, mat='madera', lejos=24, nota='tramo de 3 m en x; el poste va en x-')
def alambrado():
    campo.cerco(); c_cil((-1.5, 0, 0), .06, 1.22); c_caja((0, .62, .03), (3.0, 1.1, .06))
@prop('campo', 'Cerco de tablas, tramo', 'cerco', vida=90, pen=True, mat='madera', lejos=50, nota='tramo de 3 m en x')
def cerco_tablas():
    for x in (-1.5, 0): 
        with clave(): barra('wood', MAD2, (x, 0, 0), (x + an(.03), 1.25, an(.03)), .065, 8, .055)
    for y, c in ((.38, MAD), (.72, MAD3), (1.06, MAD)): caja('wood', c, (0, y + an(.015), -.075), (3.04, .14, .03), (0, 0, an(.012)), b=.006)
    if E.niv < 2: bulones(HIERRO, [(x, y, -.092) for x in (-1.5, 0, 1.45) for y in (.36, .74, 1.05)], .009, .006)
    c_caja((0, .65, -.04), (3.04, 1.2, .16))
@prop('campo', 'Bebedero', 'chacra', mat='hormigon', lejos=60)
def bebedero():
    campo.bebedero(); c_caja((0, .27, 0), (.8, .56, 2.6)); c_cil((-.5, 0, -1.1), .05, .9, 'metal')

# ---------- Tendido eléctrico ----------
@prop('campo', 'Columna de alta tensión', 'tendido', lejos=260, nota='24 m; los cables salen de los puntos cable hacia z+ y z-; separarlas 80 a 120 m')
def alta_tension():
    H = 24; w = lambda y: 2.1 - 1.55 * min(1, y / 15.5) if y < 15.5 else .55; C = 0x9a9d98; N = [0, 3.6, 7, 10, 12.8, 15.5, 18, 20.5, 23]
    G = .11 if E.niv < 2 else .16
    for s in (-1, 1):
        for q in (-1, 1):
            with clave(): [perfil_barra('steel', C, (s * w(a), a, q * w(a)), (s * w(b), b, q * w(b)), G, G) for a, b in ((0, 15.5), (15.5, 23))]
            caja('hormigon', HORM, (s * 2.1, .1, q * 2.1), (.7, .5, .7), b=.04)
    for i, (a, b) in enumerate(zip(N, N[1:])):
        for r in range(4):
            with en(ry=r * pi / 2):
                if E.niv < 2: perfil_barra('steel', C, (-w(a), a, -w(a)), (w(b), b, -w(b)), .06, .06); perfil_barra('steel', C, (w(a), a, -w(a)), (-w(b), b, -w(b)), .06, .06); perfil_barra('steel', C, (-w(b), b, -w(b)), (w(b), b, -w(b)), .06, .06)
                elif i % 2 == 0 and r % 2 == 0: perfil_barra('steel', C, (-w(a), a, -w(a)), (w(b), b, -w(b)), .1, .1)
    # Tres crucetas con cadenas de aisladores.
    for y, L in ((15.5, 4.4), (18.6, 5.4), (21.6, 3.9)):
        for s in (-1, 1):
            punta = Vector((s * L, y + .25, 0))
            for q in (-1, 1):
                with clave(): perfil_barra('steel', C, (s * .55, y, q * .55), punta, .08 if E.niv < 2 else .12, .08)
                if E.niv < 2: perfil_barra('steel', C, (s * .55, y + 1.25, q * .55), punta, .06, .06)
            if E.niv == 0:
                for t in (.35, .68): a = Vector((s * .55, y, .55)).lerp(punta, t); perfil_barra('steel', C, a, (a.x, a.y, -a.z), .05, .05); b = Vector((s * .55, y + 1.25, .55)).lerp(punta, t); [perfil_barra('steel', C, (a.x, a.y, q * a.z), (b.x, b.y, q * b.z), .045, .045) for q in (-1, 1)]
            if E.niv < 2: torno('plastico', 0x6d4a38, sum([[(y - .05 - k * .19, .05), (y - .1 - k * .19, .13), (y - .13 - k * .19, .05)] for k in range(6)], [])[::-1] if E.niv == 0 else [(y - 1.1, .1), (y, .1)], (s * L, 0), 9, 'y')
            punto('cable', s * L, y - 1.2, 0)
    for s in (-1, 1): perfil_barra('steel', C, (-.55, 23, s * .55), (0, H + .6, 0), .07, .07); perfil_barra('steel', C, (.55, 23, s * .55), (0, H + .6, 0), .07, .07)
    if E.niv < 2: calco('peligro', (0, 3.6, -w(3.6) - .05), .7, .7, mat='calado'); [barra('steel', GRIS, (2.1 - 1.55 * y / 15.5 - .02, y, 2.1 - 1.55 * y / 15.5 + .02), (2.1 - 1.55 * y / 15.5 + .24, y, 2.1 - 1.55 * y / 15.5 + .02), .014, 4) for y in np.arange(3.2, 15, .7)] if E.niv == 0 else None
    punto('cable', 0, H + .6, 0)
    for s in (-1, 1):
        for q in (-1, 1): c_caja((s * 1.95, 1.5, q * 1.95), (.5, 3.0, .5)); c_caja((s * 1.5, 5.5, q * 1.5), (.45, 5.0, .45))
    c_caja((0, 15.5, 0), (1.5, 16, 1.5), pen=True)
@prop('campo', 'Poste de luz de madera', 'tendido', vida=260, mat='madera', lejos=60, nota='los cables salen de los puntos cable; separarlos 35 a 45 m')
def poste_luz():
    with clave(): barra('corteza', 0x7d6a54, (0, 0, 0), (.05, 8.4, 0), .15, 10, .1); caja('wood', MAD2, (.05, 7.7, -.13), (2.2, .13, .1), b=.012); perfil_barra('wood', MAD2, (-.6, 7.64, -.13), (.03, 7.05, -.12), .05, .04) if E.niv < 2 else None
    for x in (-.95, -.4, .5, 1.05):
        if E.niv < 2: torno('paint', 0xd2cdbd, [(7.77, .02), (7.82, .055), (7.86, .035), (7.89, .05), (7.95, .03)] if E.niv == 0 else [(7.77, .04), (7.94, .04)], (x, -.13), 9, 'y')
        punto('cable', x, 7.95, -.13)
    if E.niv < 2:
        perfil_barra('wood', MAD2, (.7, 7.64, -.13), (.06, 7.05, -.12), .05, .04); torno('steel', GRIS, [(6.0, .2), (6.03, .22), (6.62, .22), (6.66, .2), (6.7, .05)], (.02, .33), 14, 'y'); caja('steel', HIERRO, (.02, 6.4, .14), (.12, .5, .08), b=.01); cano('goma', NEGRO, [(.02, 6.68, .33), (-.1, 7.1, .2), (-.4, 7.6, -.05), (-.4, 7.9, -.13)], .012, 5, 3)
        for i in range(8 if E.niv == 0 else 0): barra('steel', HIERRO, (.02 + (-.14 if i % 2 else .14), 2.6 + i * .45, 0), (.02 + (-.3 if i % 2 else .3), 2.6 + i * .45, 0), .011, 5)
    c_cil((0, 0, 0), .15, 8.4)

# ---------- Puentes ----------
@prop('campo', 'Puente de hormigón, tramo', 'puente', mat='hormigon', lejos=130, nota='tramo de 8 m en z y 8 m de ancho; la calzada está en y = 0 y la pila baja 5 m en z = 0')
def puente_hormigon():
    A, L = 4.0, 4.0
    with clave():
        frente('hormigon', HORM, [(-A, -.42, .03), (A, -.42, .03), (A, .16, .03), (A - .75, .16, .03), (A - .78, 0), (-A + .78, 0), (-A + .75, .16, .03), (-A, .16, .03)], -L, L, .02, desgaste=False)
        for x in (-2.5, 0, 2.5) if E.niv < 2 else (0,): frente('hormigon', 0xa9a395, [(x - .4 * (1 if E.niv < 2 else 7), -1.15), (x + .4 * (1 if E.niv < 2 else 7), -1.15), (x + .22 * (1 if E.niv < 2 else 12), -.4), (x - .22 * (1 if E.niv < 2 else 12), -.4)], -L, L, .02, desgaste=False)
        caja('hormigon', 0xa9a395, (0, -1.45, 0), (7.4, .65, 1.1), b=.05, desgaste=False)
        for x in (-2.4, 2.4): torno('hormigon', 0xa9a395, [(-5.2, .55), (-1.7, .5)], (x, 0), 16, 'y')
    caja('calco' if 0 else 'goma', 0x55534e, (0, .012, 0), (2 * A - 1.56, .03, 2 * L), b=0)
    if E.niv < 2:
        for z in (-3, -1, 1, 3): caja('paint', 0xc9c2a8, (0, .03, z), (.13, .008, 1.1), b=0)
        for z in (-L + .03,): caja('steel', HIERRO, (0, .022, z), (2 * A - 1.56, .03, .06), b=0)
    for s in (-1, 1):   # baranda: pilares y tres caños
        for i in range(4): caja('hormigon', HORM, (s * (A - .18), .62, -L + 1 + i * 2), (.22, .95, .26), b=.03)
        for y in (.45, .72, 1.0) if E.niv < 2 else (.7, 1.0): barra('steel', GRIS, (s * (A - .18), y, -L), (s * (A - .18), y, L), .035, 7)
        if E.niv < 2: torno('rust', 0x55504a, sorted([(s * (A - .02), .05), (s * (A + .06), .05)]), (-.12, -1.9), 8, 'x'); caja('hormigon', HORM, (s * (A - .18), 1.1, 0), (.26, .05, 2 * L), b=0) if 0 else None
    c_caja((0, -.2, 0), (2 * A, .44, 2 * L)); c_caja((0, -.78, 0), (5.8, .75, 2 * L)); c_caja((0, -1.45, 0), (7.4, .65, 1.1)); 
    for s in (-1, 1): c_caja((s * (A - .4), .08, 0), (.78, .16, 2 * L)); c_caja((s * (A - .18), .6, 0), (.22, 1.0, 2 * L)); c_cil((s * 2.4, -5.2, 0), .55, 3.6)
@prop('campo', 'Puente de madera, tramo', 'puente', mat='madera', vida=1500, lejos=170, nota='tramo de 5 m en z y 3,6 m de ancho; el piso está en y = 0 y los caballetes bajan 3 m')
def puente_madera():
    L = 2.5
    for x in (-1.3, -.45, .45, 1.3): barra('corteza', uno((CORT, CORT2)), (x, -.24, -L), (x + an(.03), -.24, L), .16, 10)
    n = 17 if E.niv == 0 else 1
    for i in range(n): w = 2 * L / n; caja('wood', uno((0x9c8566, 0x8a7355, 0xa9936f)), (an(.03) * (n > 1), -.04 + an(.006), -L + w * (i + .5)), (3.6, .08, w - (.02 if n > 1 else 0)), (0, an(.012) * (n > 1), 0), b=.01)
    for s in (-1, 1): caja('wood', 0x9c8566, (s * .85, .025, 0), (.5, .05, 2 * L), b=.008); caja('wood', CORT2, (s * 1.7, .1, 0), (.16, .2, 2 * L), b=.02)
    # Caballete con cruz y barandas de palo.
    for s in (-1, 1):
        with clave(): barra('corteza', CORT, (s * 1.65, -3.2, 0), (s * 1.3, -.4, 0), .15, 10); [barra('corteza', CORT2, (s * 1.68, .0, z), (s * 1.75, 1.05, z), .065, 8) for z in (-L + .3, 0, L - .3)]; barra('corteza', CORT, (s * 1.75, 1.0, -L), (s * 1.75, 1.0, L), .055, 8)
        barra('corteza', CORT, (s * 1.73, .58, -L), (s * 1.73, .58, L), .045, 7)
    barra('corteza', CORT, (-1.75, -.52, 0), (1.75, -.52, 0), .15, 10); 
    if E.niv < 2: perfil_barra('wood', CORT2, (-1.6, -2.9, .15), (1.35, -.7, .15), .16, .06); perfil_barra('wood', CORT2, (1.6, -2.9, -.15), (-1.35, -.7, -.15), .16, .06)
    bulones(HIERRO, [(s * .85 + q * .15, .055, z) for s in (-1, 1) for q in (-1, 1) for z in (-2, -.7, .7, 2)], .016, .006, 'y')
    c_caja((0, -.18, 0), (3.6, .42, 5.0))
    for s in (-1, 1): c_caja((s * 1.75, .55, 0), (.14, 1.05, 5.0), pen=True); c_cil((s * 1.5, -3.2, 0), .16, 2.8)
@prop('campo', 'Troncos apilados', 'monte', mat='madera', lejos=110)
def troncos():
    k = 0
    for f in range(3):
        for i in range(4 - f):
            r = az(.2, .245) if E.niv < 2 else .235; x = (i - (3 - f) / 2) * .47 + an(.015); y = .24 + f * .4; L = 1.85 + an(.14); V = r * (1 + .06 * an())
            with clave(): barra('corteza', uno((CORT, CORT2, 0x94806a)), (x, y, -L), (x + an(.03), y, L), r, 11 if E.niv < 2 else 6, V, tapas=False)
            if E.niv < 2:
                for z, s in ((-L, -1), (L, 1)):
                    torno('wood', 0xc4a273, sorted([(z - s * .02, r * .93), (z + s * .004, r * .9)]), (x, y), 11, 'z'); torno('wood', 0x9c7a50, sorted([(z, r * .5), (z + s * .007, r * .45)]), (x, y), 9, 'z') if E.niv == 0 else None
            else: caja('wood', 0xc4a273, (x, y, 0), (r * 1.3, r * 1.3, 2 * L + .02), b=0) if f == 0 else None
    for s in (-1, 1):
        for z in (-1.1, 1.1): barra('corteza', CORT2, (s * .98, 0, z), (s * 1.02, .85, z), .06, 7)
    if E.niv < 2:
        for z in (-.9, .9): cano('steel', HIERRO, [(-.98, .3, z), (-.75, .7, z), (-.3, 1.27, z), (.3, 1.27, z), (.75, .7, z), (.98, .3, z)], .012, 5, 2)
        for _ in range(9): perfil_barra('wood', 0xc4a273, (an(1.4), .015, an(2.2)), (an(1.4), .03, an(2.2)), .05, .02) if 0 else piedra(0xb08d60, (an(1.35), .01, an(2.2)), (az(.08, .2), .03, .06), 'wood', an(3), 1)
    c_caja((0, .24, 0), (2.0, .48, 3.7)); c_caja((0, .62, 0), (1.45, .42, 3.7)); c_caja((0, 1.04, 0), (1.0, .42, 3.7))
@prop('campo', 'Pila de leña', 'monte', mat='madera', lejos=60)
def lena():
    caja('wood', MAD2, (0, .06, 0), (2.1, .08, .42), b=.01)
    for s in (-1, 1): barra('wood', MAD2, (s * 1.02, 0, 0), (s * 1.06, 1.15, 0), .04, 7)
    if E.niv < 2:
        for f in range(7 if E.niv == 0 else 5):
            n = 13 if E.niv == 0 else 8; h = .15 if E.niv == 0 else .2
            for i in range(n - f % 2): r = h * az(.46, .54); x = (i - (n - 1 - f % 2) / 2) * 2.0 / n; z = an(.03); barra('corteza', uno((CORT, CORT2, 0x94806a)), (x, .17 + f * h * .92, z - .24), (x, .17 + f * h * .92, z + .24), r, 6, tapas=False); libre('wood', uno((0xc4a273, 0xb08d60)), [Vector((x + r * cos(a), .17 + f * h * .92 + r * sin(a), z + q * .24)) for q in (-1, 1) for a in [k * pi / 3 for k in range(6)]], [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)])
    else: caja('wood', 0xb08d60, (0, .6, 0), (2.0, .95, .48), b=0)
    for s in (-1, 1): ondulada('oxida', CHAPA, 2.2, .42, .11, .025, mov(0, 1.16 + (.1 if s < 0 else .1), 0, ry=0 if s < 0 else pi, rx=pi / 2 + .25) if 0 else mov(0, 1.2, 0, ry=0 if s < 0 else pi, rx=-pi / 2 - .3))
    c_caja((0, .6, 0), (2.2, 1.2, .5))
@prop('campo', 'Cabaña de troncos', 'monte', mat='madera', lejos=260, nota='6 x 5 m, se entra por z-; piso a 0,3 m')
def cabana():
    W, D, Y0, n = 3.0, 2.5, .34, 10; r = .125; H = Y0 + n * 2 * r * .94; HP = H + 1.7
    for x in (-W + .1, 0, W - .1):
        for z in (-D + .1, D - .1): caja('roca', 0xa39a8a, (x, .08, z), (.6, .4, .6), (0, an(.3), 0), b=.06, desgaste=False)
    caja('wood', 0x8a7355, (0, Y0 - .06, 0), (2 * W, .1, 2 * D), b=0)
    # Paredes: troncos cruzados en las esquinas; vanos de puerta y ventanas.
    P0, P1 = (-.95, .05), (Y0, Y0 + 2.02); V0 = (1.0, 2.0); VY = (Y0 + .85, Y0 + 1.72)
    def hilera(a, b, y, eje, fijo):
        p = (lambda t: (t, y, fijo)) if eje == 'x' else (lambda t: (fijo, y, t)); barra('corteza', uno((0x97795a, 0x8a6e50, 0xa38565)), p(a), p(b), r, 8 if E.niv == 0 else 6)
    def pared(L_, eje, fijo, vanos, dy):
        if E.niv == 2:
            with clave(): caja('corteza', 0x97795a, (0, (Y0 + H) / 2, fijo) if eje == 'x' else (fijo, (Y0 + H) / 2, 0), (2 * L_, H - Y0, .22) if eje == 'x' else (.22, H - Y0, 2 * L_), b=0)
            return
        for i in range(n):
            y = Y0 + r + i * 2 * r * .94 + dy; T_ = [(-L_ - .28, L_ + .28)]
            for a, b, y0, y1 in vanos:
                if y0 < y < y1: T_ = [q for s, e in T_ for q in ((s, min(e, a)), (max(s, b), e)) if q[1] - q[0] > .05]
            for a, b in T_: hilera(a, b, y, eje, fijo)
    pared(W, 'x', -D, [(*P0, *P1), (*V0, *VY)], 0); pared(W, 'x', D, [(-.5, .5, *VY)], 0); pared(D, 'z', -W, [(-.5, .5, *VY)], r); pared(D, 'z', W, [], r)
    def marco(x, z, a, b, ry, puerta=False):
        with en(x, 0, z, ry=ry):
            w = b - a; m = (a + b) / 2 if ry == 0 else 0; y0, y1 = P1 if puerta else VY
            for s in (-1, 1): caja('wood', MAD, (m + s * w / 2, (y0 + y1) / 2, 0), (.09, y1 - y0 + .1, .34), b=.01)
            caja('wood', MAD, (m, y1 + .03, 0), (w + .16, .1, .34), b=.01)
            if not puerta: caja('wood', MAD, (m, y0 - .02, -.03), (w + .2, .07, .42), b=.01); caja('vidrio', 0x3f4e50, (m, (y0 + y1) / 2, .02), (w, y1 - y0, .015), b=0); caja('wood', MAD, (m, (y0 + y1) / 2, 0), (.045, y1 - y0, .05), b=0); caja('wood', MAD, (m, (y0 + y1) / 2, 0), (w, .045, .05), b=0); [caja('wood', 0x5f7360, (m + s * (w / 2 + .3), (y0 + y1) / 2, -.17), (.48, y1 - y0 + .06, .035), b=.008) for s in (-1, 1)]
    marco(0, -D, *V0, 0); marco(0, D, -.5, .5, pi); marco(-W, 0, -.5, .5, pi / 2)
    marco(0, -D, *P0, 0, True)
    with en(P0[0] + .02, 0, -D - .05, ry=.95 if E.niv < 2 else 0):
        with clave(): caja('wood', 0x6f5a42, (.48, Y0 + 1.0, 0), (.94, 1.98, .05), b=.008)
        if E.niv == 0: [caja('wood', 0x5d4a36, (.48, Y0 + y, -.035), (.9, .12, .03), b=.005) for y in (.35, 1.65)]; torno('steel', HIERRO, [(-.09, .03), (-.03, .018)], (.85, Y0 + 1.0), 8, 'z')
    # Hastiales de tabla, cabriadas y techo de tejuela con alero.
    for q in (-1, 1):
        with clave(): libre('wood', 0x97795a, [(-W, H, q * D), (W, H, q * D), (0, HP, q * D)], [(0, 1, 2)])
        if E.niv < 2:
            for x in np.arange(-W + .3, W, .3): h = (HP - H) * (1 - abs(x) / W); caja('wood', uno((MAD, MAD2)), (x, H + h / 2, q * (D + .02)), (.27, h, .04), b=0)
    a = math.atan2(HP - H, W); X = W + .55; d = X / cos(a)
    for s in (-1, 1):
        f = 7 if E.niv == 0 else 1
        for i in range(f):
            t0, t1 = i / f, (i + 1) / f + (.03 if f > 1 else 0); o = lambda t, e: (s * X * t, HP + .1 - (HP - H) / W * X * t + e)
            with clave(): (x0, y0), (x1, y1) = o(t0, 0), o(min(1, t1), .05 if f > 1 else 0); cerrar(malla([Vector((x0, y0)), Vector((x1, y1)), Vector((x1, y1 + .035)), Vector((x0, y0 + .035))], -D - 1.0, D + .45, 'z'), 'wood', uno((0x6f6456, 0x7a6e5e, 0x665b4e)), 0)
    barra('corteza', CORT, (0, HP + .1, -D - 1.0), (0, HP + .1, D + .5), .09, 7)
    # Galería con dos postes, escalón y chimenea de piedra.
    for x in (-W + .1, W - .1):
        with clave(): barra('corteza', CORT, (x, 0, -D - .9), (x, H + .05, -D - .9), .09, 8)
    barra('corteza', CORT, (-W - .1, H + .05, -D - .9), (W + .1, H + .05, -D - .9), .08, 8); caja('wood', 0x8a7355, (0, Y0 - .08, -D - .5), (2 * W, .08, 1.0), b=.01); caja('wood', 0x8a7355, (-.45, .12, -D - 1.18), (1.3, .1, .34), b=.01)
    with clave(): lado('piedra', 0xa39a8a, [(-.6, 0), (.6, 0), (.55, 1.9), (.32, 2.4), (.3, HP + .75), (-.3, HP + .75), (-.32, 2.4), (-.55, 1.9)], .62, .03, x=W + .42, desgaste=False); caja('piedra', 0x8d8474, (W + .42, HP + .79, 0), (.78, .12, .76), b=.03)
    if E.niv < 2: torno('burnt', 0x4a4038, [(HP + .84, .13), (HP + 1.1, .12)], (W + .42, 0), 10, 'y'); barra('wood', MAD, (1.1, Y0 + .1, -D - .3), (2.4, Y0 + .1, -D - .3), .04, 6) if 0 else caja('wood', MAD, (1.6, Y0 + .4, -D - .42), (1.4, .05, .34), b=.01); [caja('wood', MAD2, (x, Y0 + .2, -D - .42), (.06, .4, .3), b=.008) for x in (1.05, 2.15)]
    for a_, b_ in ((-W, P0[0]), (P0[1], V0[0]), (V0[1], W)): c_caja(((a_ + b_) / 2, (Y0 + H) / 2, -D), (b_ - a_, H - Y0, .25))
    c_caja((-.45, Y0 + 2.2, -D), (1.0, .36, .25)); c_caja((1.5, Y0 + .42, -D), (1.0, .85, .25)); c_caja((1.5, Y0 + 2.05, -D), (1.0, .66, .25))
    for a_, b_ in ((-W, -.5), (.5, W)): c_caja(((a_ + b_) / 2, (Y0 + H) / 2, D), (b_ - a_, H - Y0, .25))
    c_caja((0, Y0 + .42, D), (1.0, .85, .25)); c_caja((0, Y0 + 2.05, D), (1.0, .66, .25)); c_caja((W, (Y0 + H) / 2, 0), (.25, H - Y0, 2 * D))
    for a_, b_ in ((-D, -.5), (.5, D)): c_caja((-W, (Y0 + H) / 2, (a_ + b_) / 2), (.25, H - Y0, b_ - a_))
    c_caja((-W, Y0 + .42, 0), (.25, .85, 1.0)); c_caja((-W, Y0 + 2.05, 0), (.25, .66, 1.0)); c_caja((0, Y0 - .1, -.5), (2 * W, .2, 2 * D + 1.0)); c_caja((-.45, .12, -D - 1.18), (1.3, .1, .34)); c_caja((W + .42, HP / 2 + .4, 0), (.64, HP + .8, 1.0), mat='hormigon')
    for s in (-1, 1):
        for i in range(3): x = s * X * (i + .5) / 3; c_caja((x, HP + .05 - (HP - H) / W * abs(x), -.27), (X / 3, .7, 2 * D + 1.45))
    for x in (-W + .1, W - .1): c_cil((x, 0, -D - .9), .09, H)
    punto('entrada', -.45, Y0, -D - 1.4); punto('piso', 0, Y0, 0)
