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
def guardamonte(col, z0=.012, z1=-.072, y=.046, fondo=.013, mat='metal', w=.013):
    lado(mat, col, banda([(z0 + .004, y - .004), (z0 - .012, fondo + .003), (z0 - .03, fondo), (z1 + .022, fondo), (z1 + .004, fondo + .008), (z1, y)], .0036), w, .0008)
def cola(z=-.026, y=.052, col=0x858984):
    lado('steel', col, banda([(z - .004, y), (z + .0025, y - .012), (z + .001, y - .021), (z - .007, y - .029)], .006), .0075, .0012)
def empunadura(col, mat='polymer', w=.034, z=.0, largo=.108, panel=None):
    """Empuñadura anatómica: dorso curvo, apoyo para los dedos y cantos muy redondeados."""
    b = [(z - .021, .05), (z - .0165, .028, .01), (z - .0085, .008, .01), (z - .002, -.014, .01), (z + .008, -.04, .01), (z + .0095, .042 - largo, .004),
         (z + .052, .05 - largo, .006), (z + .05, -.03, .02), (z + .038, .004, .03), (z + .031, .028, .012), (z + .04, .05)]
    lado(mat, col, b, w, .0085, vueltas=3, desgaste=False)
    if not T.LITE:
        for i in range(9):
            y = .012 - i * .0062
            for s in (-1, 1): lado('rubber', panel or GOMA, [(z + .004 - y * .27, y), (z + .036 - y * .24, y), (z + .036 - y * .24, y + .0032), (z + .004 - y * .27, y + .0032)], .0016, .0005, x=s * (w / 2 + .0001))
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
    riel(.045, -.405)
    # Guardamanos de abajo con su panza y el de arriba sobre el tubo de gases.
    cor = [] if T.LITE else [ranura(-.262 - i * .034, -.285 - i * .034, .0855, .0935, -.05, .05) for i in range(4)]
    if rp:
        lado(mm, madera, [(-.206, .052, .006), (-.23, .047, .012), (-.38, .048, .012), (-.402, .056, .006), (-.402, .088), (-.206, .088)], .056, .009, vueltas=3)
        for i in range(0 if T.LITE else 9): lado(mm, mad2, [(-.232 - i * .017, .0455), (-.24 - i * .017, .0455), (-.24 - i * .017, .076, .002), (-.232 - i * .017, .076, .002)], .0585, .002)
    else:
        lado(mm, madera, [(-.206, .053, .006), (-.225, .049, .012), (-.3, .043, .05), (-.375, .05, .012), (-.402, .058, .006), (-.402, .0845), (-.206, .0845)], .055, .0105, vueltas=3)
        for s in (-1, 1): lado(mm, mad2, [(-.225, .066, .004), (-.385, .0675, .004), (-.385, .0725, .004), (-.225, .0725, .004)], .002, .0008, x=s * .0275)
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
        lado('metal', FOSF, [(-.47, .068, .003), (-.47, .078), (-.5, .078), (-.5, .068, .003)], .034, .0018)
        for s in (-1, 1):
            cano('steel', FOSF, [(s * .013, .069, -.484), (s * .0165, .066, -.54), (s * .0185, .063, -.606)], .0048, 10, 2)
            lado('rubber', GOMA, [(-.6, .057, .003), (-.6, .069, .003), (-.622, .069, .004), (-.622, .053, .004)], .013, .002, x=s * .0187)
    empunadura(0x2b1c12 if not rp else POLI, 'polymer', .033, .0)
    guardamonte(FOSF, .008, -.066, .052)
    lado('metal', FOSF, banda([(-.066, .05), (-.064, .036), (-.058, .024)], .0035), .012, .0008)
    cola(-.026, .054)
    # Culata.
    if rp:
        lado('polymer', madera, [(.034, .056, .004), (.034, .095, .004), (.075, .0935, .02), (.27, .0885, .012), (.293, .083, .006), (.293, -.028, .008), (.26, -.031, .014), (.21, -.012, .03), (.11, .043, .04)], .041, .0085, vueltas=3,
             cortes=() if T.LITE else [c_lado([(.13, .062, .01), (.245, .062, .012), (.245, .012, .012), (.205, .022, .015)], .012, .05), c_lado([(.13, .062, .01), (.245, .062, .012), (.245, .012, .012), (.205, .022, .015)], -.05, -.012)])
    else:
        lado('wood', madera, [(.034, .057, .004), (.034, .0945, .004), (.07, .0935, .03), (.292, .08, .004), (.292, -.024, .006), (.255, -.018, .03), (.1, .044, .05)], .0405, .0115, vueltas=3)
        tornillo(ACERO, .0195, .076, .06)
    lado('rubber' if rp else 'metal', GOMA if rp else FOSF, [(.291, -.0265, .006), (.291, .083, .006), (.302, .081, .006), (.304, -.0235, .006)], .043, .003)
    lado('metal', FOSF, [(.03, .054), (.03, .096), (.046, .095, .003), (.046, .0545, .003)], .0415, .0015)
    anilla(-.022, .04, .235); anilla(-.0225, .072, -.428, .007)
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
    riel(.045, -.405)
    # Guardamanos: tubo facetado de aluminio con ranuras alargadas y apoyo de goma.
    H = [(-.0205, .05, .006), (.0205, .05, .006), (.0305, .066, .008), (.0305, .094, .008), (.018, .1075, .006), (-.018, .1075, .006), (-.0305, .094, .008), (-.0305, .066, .008)]
    cor = []
    if not T.LITE:
        for i in range(4):
            z = -.24 - i * .042
            cor += [ranura(z, z - .031, .0765, .0855, -.05, .05), c_frente([(-.006, .04), (.006, .04), (.006, .058), (-.006, .058)], z - .029, z - .002)]
    frente('metal', 0x2d312e, H, -.408, -.222, .0014, cortes=cor)
    frente('metal', 0x070808, [(-.024, .056), (.024, .056), (.024, .101), (-.024, .101)], -.4, -.224, 0)
    for s in (-1, 1):
        for i in range(0 if T.LITE else 3): frente('rubber', GOMA, [(s * .026, .0565, 0), (s * .0315, .0655, 0), (s * .0335, .0645, 0), (s * .028, .0555, 0)], -.26 - i * .05, -.225 - i * .05, .0012)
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
    # Culata regulable: tubo, cuerpo calado y cantonera ancha de goma.
    torno('metal', FOSF, [(.03, .0185), (.036, .0195), (.046, .0195), (.048, .0155), (.215, .0155)], (0, .078), 24)
    lado('polymer', POLI, [(.115, .06, .008), (.115, .1, .01), (.268, .1025, .01), (.283, .095, .006), (.283, -.022, .008), (.262, -.026, .01), (.232, .004, .02), (.15, .05, .02)], .043, .0075, vueltas=3,
         cortes=() if T.LITE else [c_lado([(.205, .054, .006), (.262, .054, .006), (.262, .008, .008), (.243, .012, .01)], -.05, .05)])
    for s in (-1, 1): lado('polymer', 0x303437, [(.13, .066, .005), (.13, .09, .005), (.26, .092, .005), (.26, .066, .005)], .003, .001, x=s * .0215)
    lado('polymer', POLI, [(.135, .05, .003), (.128, .04, .004), (.158, .03, .004), (.17, .044, .003)], .02, .002)
    lado('rubber', GOMA, [(.282, -.0245, .008), (.282, .101, .008), (.302, .096, .01), (.305, -.018, .01)], .047, .005, vueltas=3)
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
        for i, c in enumerate((0xd9d9cf, 0xb02a1e, 0xb02a1e)): pasador(c, -.026 - i * .0065, .0535 + i * .0018, .0014, .0004, s * .0197, 'polymer') if not T.LITE else None
    riel(.045, -.405)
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
        a = i * 2 * math.pi / 3 + math.pi / 2; m = malla(redondear([(-.0035, .1005), (.0035, .1005), (.0035, .106, .001), (-.0035, .106, .001)]), -.566, -.556, 'z')
        m.transform(gira((0, .09, 0), rz=a)); cerrar(m, 'metal', NEGRO, .0008)
    # Culata fija: puente superior, calado y cantonera de goma.
    lado('polymer', POLI, [(.034, .054, .005), (.034, .1, .005), (.09, .098, .03), (.272, .091, .01), (.285, .086, .006), (.285, -.018, .008), (.262, -.021, .012), (.225, .0, .03), (.12, .05, .03)], .04, .0085, vueltas=3)
    for s in (-1, 1): lado('polymer', 0x303437, [(.11, .07, .006), (.11, .083, .006), (.262, .077, .006), (.262, .022, .01), (.235, .03, .01)], .002, .0008, x=s * .0198)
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
    lado('metal', ARENA2, [(.12, .066), (.2, .063), (.262, .018, .008), (.262, -.02, .006), (.236, -.016, .008), (.214, .016, .02), (.16, .05, .02)], .03, .004, cortes=() if T.LITE else [c_lado([(.19, .055, .004), (.248, .052, .005), (.248, .016, .006), (.23, .02, .008)], -.05, .05)])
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
def armazon(col, z1, w=.032, largo=.118, mat='polymer', dedos=True):
    """Armazón con riel, guardamonte y empuñadura en una pieza curva."""
    F = -.058 - (largo - .118)
    p = [(.05, .066, .004), (.05, .058, .006), (.034, .046, .012), (.034, .03, .02), (.05, -.02, .02), (.056, F, .006), (.0085, F - .004, .006)]
    p += [(.004, -.045, .006), (.0025, -.036, .006), (-.0045, -.024, .006), (-.0045, -.016, .006), (-.012, -.002, .006), (-.0115, .006, .006)] if dedos and not T.LITE else [(-.008, -.02, .02)]
    p += [(-.0185, .03, .01), (-.02, .046), (z1, .046, .003), (z1, .066)]
    lado(mat, col, p, w, .0055, vueltas=3, desgaste=False)
def corredera(col, z0, z1, w=.0265, mat='steel', extra=(), y0=.063, y1=.112):
    lado(mat, col, [(z0, y0), (z0, y1, .003), (z1 + .012, y1, .008), (z1, y1 - .012, .004), (z1, y0)], w, .0035, vueltas=2,
         cortes=() if T.LITE else [c_lado([(-.024, .092, .002), (-.024, .13), (-.068, .13), (-.068, .092, .002)], .002, .04)] + list(extra))
def estrias(z0, n, w, paso=-.0052, y0=.066, y1=.104, incl=.004):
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
    L = -.066 - extra
    dz = lambda y: .0215 - y * .27
    lado('metal', col, [(dz(.05) - .018, .05), (dz(L) - .017, L), (dz(L) + .015, L), (dz(.05) + .012, .05)], w, .002)
    lado('polymer', tapa, [(dz(L) - .0215, L + .001, .003), (dz(L) - .0215, L - .0095, .004), (dz(L) + .021, L - .0075, .004), (dz(L) + .021, L + .003, .003)], base, .003)
    if not T.LITE:
        for i in range(5): pasador(LATON, dz(.03 - i * .016) + .006, .03 - i * .016, .0022, w + .0006)
        for s, y in ((.0035, .053), ): torno('steel', LATON, [(.02, .0044), (.018, .0049), (.001, .0049), (-.003, .0045), (-.009, .0015)], (s, y), 12)

def p17():
    nodo('body')
    armazon(0x2a2c2d, -.156, .031)
    if not T.LITE:
        for s in (-1, 1):
            for i in range(7):
                y = -.004 - i * .0068
                lado('rubber', 0x1f2121, [(.009 - y * .27, y), (.032 - y * .27, y), (.032 - y * .27, y + .0036), (.009 - y * .27, y + .0036)], .0014, .0005, x=s * .0156)
        for i in range(3): lado('polymer', 0x1d1f20, [(-.114 - i * .012, .0445), (-.114 - i * .012, .049), (-.119 - i * .012, .049), (-.119 - i * .012, .0445)], .0318, .0008)
    guardamonte(0x2a2c2d, -.02, -.094, .048, .017, 'polymer', .0125)
    cola(-.044, .05, 0x1c1e1e)
    lado('steel', FOSF, [(-.006, .0555, .002), (-.006, .061, .002), (-.03, .0605, .002), (-.03, .057, .002)], .003, .0008, x=-.0162)
    for z, y in ((-.052, .055), (.012, .054)): pasador(FOSF, z, y, .0022, .0318)
    canon_corto(-.211)
    nodo('action')
    corredera(0x2f3334, .05, -.158, extra=estrias(.041, 7, .0265) + estrias(-.118, 6, .0265))
    miras(.05, -.156)
    lado('steel', FOSF, [(-.02, .096), (-.02, .1, .001), (-.05, .1, .001), (-.05, .096)], .0012, .0003, x=.0134)
    nodo('mag/std'); cargador_corto(17, 0x3a3e3d)
    nodo('mag/ext'); cargador_corto(23, 0x3a3e3d, extra=.03)

def r357():
    nodo('body')
    ac, osc = 0x74797a, 0x4a4f50
    # Armazón abierto, con la ventana del tambor, y cañón con costilla ventilada.
    lado('steel', ac, [(.03, .054, .008), (.036, .078, .006), (.03, .107, .008), (.012, .1125, .004), (-.094, .1125, .004), (-.094, .056, .006), (-.084, .049, .006), (-.012, .045, .01), (.0, .03, .01), (.026, .03, .01)], .0235, .0028,
         cortes=[c_lado([(-.0265, .0545, .003), (-.0265, .1035, .003), (-.0775, .1035, .003), (-.0775, .0545, .003)], -.05, .05)])
    lado('steel', ac, [(-.092, .062, .004), (-.092, .1115), (-.1, .1125), (-.196, .1125, .003), (-.196, .064, .008), (-.186, .06, .008)], .0205, .0045, vueltas=3,
         cortes=() if T.LITE else [ranura(-.112 - i * .021, -.126 - i * .021, .1035, .1068, -.05, .05) for i in range(4)] + [ranura(-.102, -.186, .069, .0745, a, b) for a, b in ((.0092, .05), (-.05, -.0092))])
    torno('steel', osc, [(-.19, .0098), (-.2085, .0098), (-.2105, .0085)], n=24)
    # Miras: guion en rampa con inserto y alza regulable.
    lado('steel', osc, [(-.158, .1115), (-.1665, .1225, .001), (-.172, .1225, .001), (-.192, .1115)], .0042, .0006)
    torno('polymer', 0xff7a30, [(-.1658, .0013), (-.1651, .0013)], (0, .1202), 10)
    lado('steel', NEGRO, [(.028, .1105), (.028, .1235, .001), (.018, .1235, .001), (-.004, .1165, .002), (-.012, .1115)], .0205, .0008, cortes=[c_lado([(.05, .1175), (.05, .14), (-.03, .14), (-.03, .1175)], -.0034, .0034)])
    # Cachas de nogal con la curva clásica, medallón y tornillo.
    lado('steel', ac, [(.026, .05), (.042, .03, .02), (.05, -.02, .02), (.052, -.048, .006), (.018, -.05, .006), (.008, -.018, .02), (-.002, .036, .01)], .014, .003)
    for s in (-1, 1):
        lado('wood', NOGAL, [(.026, .056, .01), (.036, .034, .02), (.05, -.012, .03), (.057, -.054, .01), (.016, -.057, .01), (.006, -.022, .02), (-.006, .018, .015), (-.002, .04, .01)], .0135, .0075, x=s * .0112, vueltas=3)
        torno('steel', LATON, sorted([(s * .0165, .0055), (s * .0188, .0048)]), (.03, .018), 16, 'x')
    tornillo(PULIDO, .0178, -.012, .03, .0032)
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
    armazon(0x33373a, -.128, .0325, .122, dedos=False)
    if not T.LITE:
        for s in (-1, 1):
            lado('polymer', 0x23272a, [(.006, .016, .006), (.03, .02, .008), (.043, -.045, .006), (.017, -.049, .006)], .002, .0008, x=s * .0162)
            for i in range(6):
                y = .008 - i * .009
                lado('rubber', GOMA, [(.01 - y * .27, y), (.028 - y * .27, y + .003), (.028 - y * .27, y + .0065), (.01 - y * .27, y + .0035)], .0014, .0005, x=s * .0174)
    guardamonte(0x33373a, -.02, -.096, .048, .013, 'polymer', .0135)
    cola(-.044, .05, 0x9a9e99)
    # Empuñadura delantera abatible y caño con ranuras de compensación.
    lado('polymer', 0x23272a, [(-.1, .047, .003), (-.128, .047, .003), (-.126, .036, .004), (-.118, .004, .005), (-.107, .004, .005), (-.103, .036, .004)], .018, .0035, vueltas=3)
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
def empunadura_delantera():
    # Tope de mano corto e inclinado, tomado al riel de abajo: la mano se apoya contra él.
    nodo('body')
    frente('metal', NEGRO, [(-.0145, .046, .003), (.0145, .046, .003), (.0165, .053, .002), (.0165, .06, .002), (-.0165, .06, .002), (-.0165, .053, .002)], -.402, -.352, .0012)
    lado('polymer', POLI, [(-.352, .049, .003), (-.402, .049, .004), (-.401, .038, .01), (-.3925, .006, .02), (-.391, -.024, .006), (-.384, -.029, .006), (-.363, -.027, .006), (-.361, -.012, .01), (-.363, .012, .02), (-.357, .036, .01)], .03, .0075, vueltas=3)
    for i in range(0 if T.LITE else 6):
        y = -.016 + i * .0075
        lado('rubber', GOMA, [(-.3615, y), (-.3925, y), (-.3925, y + .0034), (-.3615, y + .0034)], .0312, .0012)
    torno('steel', ACERO, [(-.0185, .0035), (-.0175, .0045), (.0175, .0045), (.0185, .0035)], (.053, -.3775), 14, 'x')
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
def suplementos():
    # Cargador ampliado para las armas que ya estaban: prolongación que sigue la forma de cada uno.
    nodo('mag')      # AR-4, FAL-7 y C-9 (mismo cargador; relativo a su pieza)
    a = .54; c = Vector((-.045, -.099)); d = Vector((-math.sin(a), -math.cos(a))); n = Vector((math.cos(a), -math.sin(a)))
    pts = [(c + d * t, n) for t in (.012, .034, .056)]
    q = lambda p, w: [tuple(p - n * w), tuple(p + n * w)]
    A, B = pts[0][0], pts[2][0]
    lado('polymer', 0x2a2d2b, [(*(A - n * .0318), .003), (*(A + n * .0318), .003), (*(B + n * .0318), .003), (*(B - n * .0318), .003)], .0405, .003)
    for i in range(3):
        m = c + d * (.02 + i * .011); lado('polymer', 0x363a37, [tuple(m - n * .033), tuple(m + n * .033), tuple(m + n * .033 + d * .0045), tuple(m - n * .033 + d * .0045)], .042, .0012)
    lado('polymer', NEGRO, [(*(B - n * .036), .002), (*(B + n * .036), .002), (*(B + n * .035 + d * .01), .004), (*(B - n * .035 + d * .01), .004)], .046, .003)
    nodo('pmag')     # P-9 y P-45
    z = lambda y: .01 - y * .29
    lado('polymer', NEGRO, [(z(-.05) - .027, -.052, .003), (z(-.09) - .026, -.094, .004), (z(-.09) + .027, -.09, .004), (z(-.05) + .028, -.048, .003)], .042, .004, vueltas=3)
    for i in range(0 if T.LITE else 3): lado('polymer', 0x33373a, [(z(-.06 - i * .009) - .0275, -.062 - i * .009), (z(-.06 - i * .009) + .0275, -.058 - i * .009), (z(-.063 - i * .009) + .0275, -.061 - i * .009), (z(-.063 - i * .009) - .0275, -.065 - i * .009)], .0432, .0008)
    nodo('mag8')     # TP-8: de cinco a ocho
    lado('metal', NEGRO, [(-.046, -.014, .002), (-.104, -.014, .002), (-.105, -.058, .004), (-.047, -.058, .004)], .035, .003)
    lado('metal', ARENA2, [(-.041, -.056, .002), (-.109, -.056, .002), (-.109, -.068, .004), (-.042, -.068, .004)], .0445, .003)

ARMAS = [('10', lambda: familia_kr(False)), ('11', sg12), ('12', sb5), ('13', rs14), ('14', lambda: familia_kr(True)), ('15', p17), ('16', r357), ('17', pm9),
         ('comp', compensador), ('grip', empunadura_delantera), ('bipod', bipode), ('ext', suplementos)]

if __name__ == '__main__':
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
