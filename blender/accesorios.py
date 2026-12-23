# Accesorios de Cota 17: silenciadores, láseres, linternas, agarres y miras. Modelados siguiendo dos láminas
# de referencia propias. armas.py los mete en armas.bin. Mismo espacio que las armas: el cañón va en y = 0.09,
# el lomo del riel en y = 0.133 y el centro óptico de las miras en y = 0.194.
import math
import bpy, taller as T
from taller import *
import armas as A
from armas import NEGRO, FOSF, GRIS, ACERO, PULIDO, GOMA, POLI, LATON, lado, frente, cuerpo, aro, loft, c_lado, tapon, interp

pi = math.pi
TELA, TELA2, VERDE, OCRE = 0x474936, 0x34362a, 0x3d4138, 0x8b7b58
def bloque(mat, col, x, y, w, h, z0, z1, e=.34, r=.004, pera=0, **k):
    """Caja de esquinas muy redondas, como un plástico inyectado."""
    if T.LITE: return T.lado(mat, col, [(z0, y - h / 2), (z0, y + h / 2), (z1, y + h / 2), (z1, y - h / 2)], w, 0, x=x)
    return cuerpo(mat, col, [(z0, y + h / 2, y - h / 2, w, e, pera), (z1, y + h / 2, y - h / 2, w, e, pera)], r=r, d=.012, punta=.72, x=x, **k)
def boton(mat, col, x, y, z, a, l, h=.0016):
    """Pulsador de goma apoyado arriba."""
    if T.LITE: return
    S = []
    for q, k in ((-.002, 1), (h * .5, 1), (h * .85, .93), (h, .78)):
        S.append([(x + a / 2 * k * math.copysign(abs(math.cos(t)) ** .55, math.cos(t)), y + q, z + l / 2 * k * math.copysign(abs(math.sin(t)) ** .55, math.sin(t))) for t in [2 * pi * i / 24 for i in range(24)]])
    loft(mat, col, S)
def moleteado(col, z0, z1, r, c, n=26, mat='metal', alto=.0006):
    """Agarre grabado: dientes a lo largo, con los extremos rebajados."""
    if T.LITE: return torno(mat, col, [(z0, r), (z1, r)], c, 14)
    s = 1 if z1 > z0 else -1; L = abs(z1 - z0)
    f = lambda z, q, a: q + (alto if q > r - 1e-6 else 0) * (1 if int(a / (2 * pi) * n * 2 + .5) % 2 else -1)
    aro(mat, col, [(z0, r - .001), (z0 + s * .0012, r), (z1 - s * .0012, r), (z1, r - .001), (z1, r - .004), (z0, r - .004)], c, n * 4, forma=f)

# ---------- Silenciadores ----------
def collar(r, z=-.552):
    torno('steel', ACERO, [(z, .0108), (z - .001, .0118), (z - .036, .0118)])
    moleteado(0x232625, z - .012, z - .036, r, (0, .09), 20, 'metal', .0009)
def tapa(z, r, col=0x232625, ag=6):
    """Frente del silenciador: borde redondo, cara hundida, boca y agujeros de llave."""
    aro('metal', col, [(z + .012, r), (z + .0035, r), (z + .0012, r - .0009), (z, r - .003), (z, r - .0062), (z + .0016, r - .0074), (z + .0016, .0082), (z - .0006, .0075), (z - .0006, .0058), (z + .02, .0056), (z + .02, r - .004)], n=44)
    torno('metal', 0x030303, [(z + .017, .0062), (z + .018, .0062)], n=14)
    for i in range(0 if T.LITE else ag):
        a = 2 * pi * (i + .5) / ag; q = (r - .0074 + .0082) / 2; torno('metal', 0x050606, [(z + .0014, .0019), (z + .0025, .0019)], (q * math.cos(a), .09 + q * math.sin(a)), 10)
def supp_clasico():
    nodo('body'); r = .0226
    collar(.0212)
    torno('metal', 0x2b2e2d, [(-.586, .0195), (-.5885, r), (-.592, r + .0004), (-.614, r + .0004), (-.6165, r - .0012), (-.6185, r - .0012), (-.6205, r), (-.728, r), (-.73, r + .0005), (-.7715, r + .0005), (-.777, r)], n=48)
    if not T.LITE:
        for i in range(5): torno('metal', 0x1c1f1e, [(-.595 - i * .0038, r + .0004), (-.5956 - i * .0038, r + .001), (-.5968 - i * .0038, r + .001), (-.5974 - i * .0038, r + .0004)], n=48)
    moleteado(0x262928, -.7305, -.768, r + .0007, (0, .09), 60, 'metal', .0003)
    tapa(-.79, r)
def supp_compacto():
    nodo('body'); r = .0262
    collar(.0232)
    f = lambda z: max(0, min(1, (-.606 - z) / .008)) * max(0, min(1, (z + .674) / .008))
    if T.LITE: torno('metal', 0x2f3231, [(-.586, .022), (-.59, r), (-.692, r)])
    else:
        S = []
        for z in [-.586, -.5875, -.59, -.594, -.598, -.602, -.606] + [-.606 - i * .0016 for i in range(1, 6)] + [-.625, -.64, -.655] + [-.674 + i * .0016 for i in range(5, 0, -1)] + [-.674, -.678, -.683, -.688, -.692]:
            q = r - (.0036 if z > -.5865 else .0014 if z > -.589 else .0003 if z > -.591 else 0); q -= .0011 if abs(z + .600) < .0024 else 0; k = f(z); k = k * k * (3 - 2 * k); fila = []
            for i in range(120):
                a = 2 * pi * i / 120; c = max(0, math.cos(10 * a)); g = q - .0026 * k * min(1, c * 1.6); fila.append((g * math.cos(a), .09 + g * math.sin(a), z))
            S.append(fila)
        loft('metal', 0x2f3231, S)
    tapa(-.704, r, 0x262928, 8)
def supp_funda():
    nodo('body'); r = .0232
    collar(.0214)
    torno('metal', 0x2b2e2d, [(-.586, .02), (-.589, r), (-.779, r)], n=40); tapa(-.792, r)
    # Funda de tela: arrugas que envuelven, dobladillos y cordón cruzado arriba.
    S = []; n = 48 if not T.LITE else 12; N = 64 if not T.LITE else 3
    for i in range(N + 1):
        z = -.602 - .162 * i / N; m = min(i, N - i); fila = []
        for j in range(n):
            a = 2 * pi * j / n; w = 0 if T.LITE else (.00055 * math.sin(z * 260 + 3 * math.sin(a)) + .00045 * math.sin(z * 610 + a * 5) + .0003 * math.sin(a * 9 + z * 90)); q = r + .0034 + w - (.0022 if m == 0 else .0006 if m == 1 else 0) + (.0009 if 1 < m < 7 else 0) - (.0004 if 6 < m < 9 else 0)
            fila.append((q * math.cos(a), .09 + q * math.sin(a), z))
        S.append(fila)
    loft('rubber', TELA, S)
    for z in (-.613, -.752): torno('rubber', TELA2, [(z + .0085, r + .0036), (z + .0075, r + .0054), (z - .0075, r + .0054), (z - .0085, r + .0036)], n=40)
    if not T.LITE:
        q = r + .0052; P = []
        for i in range(8):
            z = -.628 - i * .0157
            for s in (-1, 1):
                a = pi / 2 + s * .5; torno('steel', 0x2a2b26, [(0, .0026), (.001, .0022)], (0, 0), 10) if False else None
            P.append(z)
        for s in (-1, 1): cano('rubber', TELA2, [(q * math.cos(pi / 2 + s * .52 * (1 if i % 2 else -1)), .09 + q * math.sin(pi / 2 + s * .52 * (1 if i % 2 else -1)), z) for i, z in enumerate(P)], .0011, 7, 6)
        for s in (-1, 1): cano('rubber', 0x3d3f2e, [(q * math.cos(pi / 2 + s * .56), .09 + (q - .0006) * math.sin(pi / 2 + s * .56), z) for z in (-.62, -.66, -.7, -.745)], .0013, 7, 6)
        lado('polymer', NEGRO, [(-.606, .0885, .002), (-.606, .1015, .002), (-.62, .1015, .002), (-.62, .0885, .002)], .003, .001, x=r + .0058)
def supp_mono():
    nodo('body'); h = .0236; c = .0112
    collar(.0212)
    O = [(-c, .09 - h, .005), (c, .09 - h, .005), (h, .09 - c, .005), (h, .09 + c, .005), (c, .09 + h, .005), (-c, .09 + h, .005), (-h, .09 + c, .005), (-h, .09 - c, .005)]
    cor = []
    if not T.LITE:
        for k in range(8):
            for i in range(3):
                z = -.622 - i * .046 - (.012 if k % 2 else 0)
                m = c_frente([(-.0026, .09 + .0195, .0012), (.0026, .09 + .0195, .0012), (.0026, .09 + .04), (-.0026, .09 + .04)], z - .03, z); m.transform(gira((0, .09, 0), rz=k * pi / 4)); cor.append(m)
    frente('metal', 0x35393a, O, -.782, -.586, .002, cortes=cor)
    aro('metal', 0x232625, [(-.7815, .0165), (-.7835, .0158), (-.7835, .0072), (-.775, .0062), (-.775, .0165)], n=32); torno('metal', 0x030303, [(-.777, .0066), (-.776, .0066)], n=14)
    for i in range(0 if T.LITE else 6): a = pi * i / 3; torno('metal', 0x050606, [(-.7837, .0016), (-.7825, .0016)], (.0115 * math.cos(a), .09 + .0115 * math.sin(a)), 10)
    for s in (-1, 1):
        for z in (-.598, -.608): tapon(ACERO, z, .09, .0024, s * (h - .0006), .0014)

# ---------- Riel lateral: láseres y linternas ----------
X = .059
def abrazadera(z0, z1, y=.09, x1=X):
    lado('metal', NEGRO, [(z0, y - .015, .004), (z0, y + .015, .004), (z1, y + .015, .004), (z1, y - .015, .004)], .021, .003, x=.0392)
    # Perilla de ajuste, estriada, debajo.
    if not T.LITE:
        zz = (z0 + z1) / 2; torno('metal', FOSF, [(y - .024, .0062), (y - .0225, .0074), (y - .016, .0074), (y - .0145, .006)], (.0385, zz), 20, 'y')
        torno('steel', ACERO, [(y - .0247, .0034), (y - .0235, .0034)], (.0385, zz), 6, 'y')
def ventana(x, y, z, r, col=NEGRO, l=.011):
    """Salida de un emisor: caño corto con labio y vidrio hundido."""
    aro('metal', col, [(z + l, r), (z + .0015, r), (z, r - .001), (z, r - .0022), (z + .003, r - .003), (z + l, r - .003)], (x, y), 24)
    torno('metal', 0x06080a, [(z + .0028, r - .0028), (z + .004, r - .0028)], (x, y), 18)
def laser_caja():
    nodo('body')
    abrazadera(-.352, -.392)
    bloque('polymer', 0x2f3331, X, .0905, .035, .043, -.331, -.407, .3, .0055, .04)
    bloque('polymer', 0x272b29, X, .1115, .026, .008, -.336, -.4, .4, .004)
    ventana(X - .0065, .1005, -.4155, .0086); ventana(X + .0068, .0795, -.4155, .0074)
    boton('rubber', 0x161817, X, .1155, -.353, .013, .015); boton('rubber', 0x161817, X, .1155, -.381, .013, .015)
    if T.LITE: return
    for y, z in ((.104, -.34), (.104, -.397), (.077, -.34), (.077, -.397)): tapon(ACERO, z, y, .0021, X + .0168, .0012)
    lado('polymer', 0x232725, [(-.349, .083, .003), (-.349, .099, .003), (-.389, .099, .003), (-.389, .083, .003)], .003, .0009, x=X + .0172)
    for i in range(4): cuerpo('polymer', 0x1b1e1d, [(-.353, .0868 + i * .0035, .085 + i * .0035, .0015, .7, 0), (-.385, .0868 + i * .0035, .085 + i * .0035, .0015, .7, 0)], r=.001, n=10, x=X + .0188)
    torno('metal', NEGRO, [(-.331, .0098), (-.3225, .0098), (-.321, .0086)], (X, .087), 24); moleteado(0x1c1f1e, -.329, -.3228, .0103, (X, .087), 18)
    cano('rubber', GOMA, [(X, .079, -.33), (X - .004, .071, -.31), (.042, .066, -.27), (.037, .064, -.225)], .0024, 9, 6)
    bloque('rubber', GOMA, .037, .064, .008, .019, -.186, -.226, .4, .003)
def laser_verde():
    nodo('body')
    abrazadera(-.356, -.388)
    bloque('polymer', VERDE, X - .003, .093, .029, .032, -.34, -.402, .42, .007, .06)
    bloque('polymer', 0x474c42, X - .003, .1085, .02, .006, -.347, -.392, .5, .004)
    ventana(X - .006, .0945, -.4105, .0098, 0x2c2f2b, .013)
    boton('rubber', 0x1b1d1a, X - .003, .111, -.368, .0125, .024)
    if T.LITE: return
    for z in (-.349, -.394): tapon(ACERO, z, .1, .002, X + .0108, .0011); tapon(ACERO, z, .084, .002, X + .0108, .0011)
    moleteado(0x2c2f2b, -.342, -.333, .0088, (X - .003, .0915), 16)
    for i in range(3): cuerpo('polymer', 0x343830, [(-.357, .0955 - i * .005, .093 - i * .005, .002, .7, 0), (-.386, .0955 - i * .005, .093 - i * .005, .002, .7, 0)], r=.0012, n=10, x=X + .0118)
def linterna():
    nodo('body'); c = (X, .089)
    abrazadera(-.34, -.372, .089)
    aro('metal', NEGRO, [(-.336, .0138), (-.337, .015), (-.375, .015), (-.376, .0138), (-.376, .011), (-.336, .011)], c, 32)
    # Cola con pulsador, cuerpo moleteado, aletas de enfriado y cabezal acampanado.
    torno('rubber', GOMA, [(-.281, .003), (-.2815, .0068), (-.2845, .0078)], c, 24)
    torno('metal', 0x2a2d2c, [(-.284, .0096), (-.2855, .0116), (-.2975, .0116), (-.299, .0106), (-.301, .0106), (-.302, .0118), (-.338, .0118)], c, 32)
    moleteado(0x232625, -.303, -.332, .0121, c, 40, 'metal', .0003); moleteado(0x232625, -.287, -.2965, .0119, c, 18, 'metal', .0006)
    torno('metal', 0x2a2d2c, [(-.374, .0118), (-.382, .0118)] + [q for i in range(4) for q in ((-.3825 - i * .0036, .0142), (-.3843 - i * .0036, .0142), (-.3846 - i * .0036, .0122), (-.3858 - i * .0036, .0122))] + [(-.399, .0142), (-.411, .0182), (-.416, .0192), (-.4275, .0192)], c, 40)
    aro('metal', 0x232625, [(-.426, .0196), (-.4275, .0201), (-.434, .0201), (-.4365, .0192), (-.4365, .0168), (-.4335, .0154), (-.426, .0154)], c, 48, forma=None if T.LITE else lambda z, r, a: r)
    if not T.LITE:
        for i in range(8): a = pi * i / 4; tapon_ = c_frente([(-.003, .0), (.003, .0), (.003, .03), (-.003, .03)], 0, .001)
    optica(c, -.4335, .0157)
def optica(c, z, r):
    """Reflector parabólico y led, detrás del vidrio."""
    aro('steel', 0xd9dcd6, [(z, r), (z + .004, r * .8), (z + .0075, r * .48), (z + .0095, r * .2), (z + .0102, r * .2), (z + .009, r * .55), (z + .004, r * .9)], c, 28)
    torno('steel', 0xd8cf9a, [(z + .009, r * .2), (z + .0105, r * .2)], c, 10)
def combo():
    nodo('body')
    abrazadera(-.35, -.392)
    bloque('polymer', 0x34383a, X, .09, .041, .046, -.322, -.4, .36, .0075, .05)
    bloque('polymer', 0x2a2e2f, X, .112, .029, .008, -.33, -.392, .45, .005)
    c = (X + .0035, .0835)
    torno('metal', 0x2a2d2c, [(-.396, .0165), (-.404, .0168), (-.41, .0186), (-.4215, .0186)], c, 36)
    aro('metal', 0x232625, [(-.42, .019), (-.427, .0194), (-.4295, .0186), (-.4295, .0165), (-.4265, .0155), (-.42, .0155)], c, 40)
    optica(c, -.4265, .0155)
    ventana(X - .0125, .1055, -.41, .0072, 0x232625, .013)
    boton('rubber', 0x161817, X, .1158, -.346, .0135, .017); boton('rubber', 0x161817, X, .1158, -.375, .0135, .017)
    if T.LITE: return
    for y, z in ((.106, -.33), (.106, -.392), (.074, -.33), (.074, -.392)): tapon(ACERO, z, y, .0022, X + .0192, .0013)
    for i in range(4): cuerpo('polymer', 0x24282a, [(-.342, .0995 - i * .0052, .0968 - i * .0052, .0022, .7, 0), (-.38, .0995 - i * .0052, .0968 - i * .0052, .0022, .7, 0)], r=.0012, n=10, x=X + .0204)
    for y in (.1, .08): torno('metal', 0x232625, [(-.324, .0088), (-.3145, .0088), (-.313, .0076)], (X, y), 22); moleteado(0x1c1f1e, -.322, -.3148, .0092, (X, y), 16)

# ---------- Agarres del riel de abajo ----------
def mordaza(z0=-.405, z1=-.349):
    frente('metal', NEGRO, [(-.0145, .044, .003), (.0145, .044, .003), (.0168, .053, .002), (.0168, .061, .002), (-.0168, .061, .002), (-.0168, .053, .002)], z0, z1, .0012)
    if T.LITE: return
    torno('steel', ACERO, [(-.0205, .0035), (-.0195, .0052), (-.016, .0052), (.016, .0052), (.0195, .0052), (.0205, .0035)], (.0535, (z0 + z1) / 2), 6, 'x')
def poste(mat, col, tabla, dedos=0, paso=0, n=34, N=70, e=.8, zc=0):
    """Agarre parado: tabla de (alto, frente, dorso, ancho)."""
    if T.LITE: return T.lado(mat, col, [(t[1], t[0]) for t in tabla[::2]] + [(t[2], t[0]) for t in tabla[::2][::-1]], tabla[1][3], .004)
    y0, y1 = tabla[0][0], tabla[-1][0]; S = []
    for i in range(N + 1):
        y = y0 + (y1 - y0) * i / N; a, b, w = (interp(y, tabla, c) for c in (1, 2, 3)); en = max(0, min(1, (y - y0 - .008) / .007)) * max(0, min(1, (y1 - y - .012) / .008)); m = min(i, N - i + 6); c = 0 if m > 3 else (.0045, .002, .0008, .0002)[m]
        if dedos: a += .0016 * en * math.cos((y - y0) / dedos * 2 * pi)
        rel = 0 if not paso else .0009 * en * (1 - 2 * abs((((y - y0) / paso) % 1) - .5) * 2)
        S.append([(math.copysign(abs(math.cos(t)) ** e, math.cos(t)) * (w / 2 - c + rel), y, (a + b) / 2 + math.copysign(abs(math.sin(t)) ** e, math.sin(t)) * ((b - a) / 2 - c + rel)) for t in [2 * pi * j / n for j in range(n)]])
    loft(mat, col, S)
def agarre_vertical():
    nodo('body'); mordaza()
    poste('polymer', POLI, [(-.05, -.3985, -.3585, .031), (-.036, -.397, -.3575, .0305), (-.018, -.3955, -.3555, .032), (.002, -.3955, -.3575, .0315), (.02, -.397, -.3585, .0285), (.035, -.4, -.354, .0285), (.047, -.404, -.35, .031)], .0215)
    if T.LITE: return
    for s in (-1, 1):  # paños picados a los costados
        for i in range(9): cuerpo('rubber', GOMA, [(-.385 + .0004 * i, .014 - i * .0058, .0117 - i * .0058, .003, .8, 0), (-.367 + .0004 * i, .014 - i * .0058, .0117 - i * .0058, .003, .8, 0)], r=.0014, n=8, x=s * (.0137 + (.0012 if 1 < i < 7 else .0002)))
    T.planta('rubber', GOMA, [(-.0125, -.3945, .008), (.0125, -.3945, .008), (.0125, -.3625, .008), (-.0125, -.3625, .008)], -.0535, -.0485, .0014, vueltas=2)
def tope_inclinado():
    nodo('body'); mordaza()
    poste('polymer', POLI, [(-.029, -.392, -.3625, .027), (-.018, -.3945, -.3605, .0295), (.004, -.3955, -.3605, .0305), (.022, -.399, -.359, .0305), (.036, -.4025, -.3545, .0305), (.047, -.4045, -.351, .031)], 0, .0075, e=.86, N=90)
def agarre_corto():
    nodo('body'); mordaza()
    poste('polymer', 0x2b2f2d, [(-.03, -.3925, -.3615, .031), (-.02, -.3935, -.3605, .033), (.004, -.3925, -.3615, .031), (.026, -.392, -.362, .03), (.037, -.395, -.359, .031), (.047, -.401, -.353, .032)], 0, .0095, e=1, N=90)
    torno('polymer', NEGRO, [(-.038, .0135), (-.0365, .0158), (-.0275, .0162), (-.0265, .0152)], (0, -.377), 32, 'y'); torno('steel', ACERO, [(-.0386, .0045), (-.0375, .0045)], (0, -.377), 6, 'y')
def agarre_angulado():
    nodo('body')
    P = [(-.329, .061, .003), (-.329, .05, .006), (-.3355, .034, .012), (-.346, .0155, .009), (-.3575, .0125, .009), (-.364, .022, .012), (-.3785, .034, .03), (-.4, .0365, .012), (-.4115, .031, .007), (-.4175, .034, .006), (-.417, .061, .004)]
    lado('polymer', VERDE, P, .029, .006, r=.0068, cortes=() if T.LITE else [c_lado([(-.3395, .046, .004), (-.3465, .0275, .005), (-.354, .0255, .005), (-.366, .0365, .008), (-.372, .046, .004)], -.05, .05)])
    if T.LITE: return
    for z in (-.384, -.402): tapon(ACERO, z, .051, .0031, .0128, .0022); tapon(ACERO, z, .051, .0031, -.0128, .0022)
    for i in range(7): z = -.3725 - i * .0042; cuerpo('rubber', GOMA, [(z, .0365 + .0003 * i, .0332 + .0003 * i - (.0008 if i < 1 else 0), .021, .8, 0), (z - .0022, .0365 + .0003 * i, .0332 + .0003 * i, .021, .8, 0)], r=.0008, n=12)

# ---------- Miras ----------
def base_riel(z0, z1, alto=.158, w=.036, palanca=True):
    """Montura: mordaza al riel, cuello angosto y perno lateral."""
    frente('metal', NEGRO, [(-.021, .1245, .003), (.021, .1245, .003), (.0225, .131, .004), (.0165, .1395, .004), (-.0165, .1395, .004), (-.0225, .131, .004)], z1, z0, .001)
    lado('metal', 0x252827, [(z0 - .004, .134), (z0 - .008, .145, .008), (z0 - .008, alto, .003), (z1 + .008, alto, .003), (z1 + .008, .145, .008), (z1 + .004, .134)], w * .72, .003)
    if T.LITE: return
    for z in ((z0 - .012, z1 + .012) if abs(z1 - z0) > .055 else ((z0 + z1) / 2,)):
        torno('metal', FOSF, [(.021, .0062), (.0225, .0072), (.0295, .0072), (.031, .0058)], (.1305, z), 20, 'x'); torno('steel', ACERO, [(.0308, .003), (.0318, .003)], (.1305, z), 6, 'x'); tapon(ACERO, z, .1305, .0042, -.0215, .0022)
C = (0, .194)
def torreta(x, y, z, r, h, eje, s=1):
    """Perilla con tapa acanalada."""
    c = (x, z) if eje == 'y' else (y, z); o = y if eje == 'y' else x
    torno('metal', 0x2a2d2c, sorted([(o - s * .004, r * 1.1), (o + s * h * .25, r * 1.1), (o + s * h * .3, r)]), c, 28, eje)
    if T.LITE: torno('metal', NEGRO, sorted([(o, r), (o + s * h, r)]), c, 14, eje); return
    n = 22; bm = bmesh.new(); R = []
    for q, k in ((h * .3, .97), (h * .36, 1), (h * .88, 1), (h, .9)):
        F = []
        for i in range(n * 4):
            a = 2 * pi * i / (n * 4); g = r * k * (1 if i % 4 in (0, 1) else .945)
            F.append(bm.verts.new((c[0] + g * math.cos(a), o + s * q, c[1] + g * math.sin(a)) if eje == 'y' else (o + s * q, c[0] + g * math.cos(a), c[1] + g * math.sin(a))))
        R.append(F)
    for P, Q in zip(R, R[1:]):
        for i in range(n * 4): bm.faces.new((P[i], P[(i + 1) % (n * 4)], Q[(i + 1) % (n * 4)], Q[i]))
    bm.faces.new(R[0]); bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); cerrar(me, 'metal', NEGRO, simple=True, desgaste=False)
    torno('steel', 0x8a8d88, sorted([(o + s * h, r * .5), (o + s * (h + .0004), r * .48)]), c, 18, eje)
def ocular(z, r0, r1, l=.018):
    """Goma del ocular: fuelle blando con el hueco del vidrio."""
    aro('rubber', GOMA, [(z - l, r1 - .0015), (z - l + .002, r1 + .001), (z - l + .006, r1 - .0002), (z - l + .008, r1 + .0012), (z - .003, r1 + .0016), (z, r1), (z + .0008, r1 - .0014), (z - .0002, r0 + .0004), (z - .003, r0), (z - l, r0)], C, 44)
def mira_2x():
    nodo('body'); base_riel(.022, -.062, .168)
    # Cuerpo prismático fundido, de hombros redondos, con campana y ocular.
    cuerpo('metal', 0x2d302e, [(.03, .2165, .1695, .044, .5, 0), (.018, .2195, .1665, .05, .42, .02), (-.01, .22, .163, .052, .38, .05), (-.045, .2195, .165, .05, .42, .04), (-.062, .2195, .168, .049, .6, 0), (-.07, .2195, .1685, .049, .9, 0)], r=.004, n=44, punta=.9)
    torno('metal', 0x2d302e, [(-.066, .0245), (-.078, .0246), (-.096, .0295), (-.104, .0312), (-.112, .0312)], C, 44)
    aro('metal', NEGRO, [(-.108, .0318), (-.11, .0326), (-.12, .0326), (-.1222, .0314), (-.1222, .0286), (-.119, .0278), (-.108, .0278)], C, 44)
    torno('metal', 0x050607, [(-.113, .0279), (-.112, .0279)], C, 30)
    torno('metal', 0x2d302e, [(.026, .0218), (.032, .0228), (.044, .0228)], C, 40); ocular(.0645, .0206, .0238, .024)
    torreta(0, .2185, -.031, .0112, .0145, 'y'); torreta(.0245, .194, -.031, .0112, .014, 'x')
    if T.LITE: return
    for s in (-1, 1): cuerpo('metal', 0x232625, [(.02, .2225, .217, .0035, .6, 0), (-.014, .2225, .217, .0035, .6, 0)], r=.002, n=12, x=s * .0068)
    for y, z in ((.207, .012), (.18, .012), (.207, -.05), (.18, -.05)): tapon(ACERO, z, y, .0021, -.0243, .0011)
    lado('metal', 0x3b3f3c, [(.004, .184, .004), (.004, .204, .004), (-.04, .204, .004), (-.04, .184, .004)], .0022, .0008, x=-.0252)
def mira_4x():
    nodo('body'); base_riel(.0, -.13)
    torno('metal', 0x2d302e, [(.004, .0168), (-.128, .0168)], C, 40)
    torno('metal', 0x2d302e, [(.0, .017), (-.004, .017), (.006, .0215), (.02, .0278), (.03, .0288), (.04, .0288)][::-1], C, 44)
    torno('metal', 0x2d302e, [(-.12, .0169), (-.132, .0178), (-.158, .0262), (-.176, .0328), (-.19, .0345), (-.208, .0345)], C, 48)
    aro('metal', NEGRO, [(-.2, .0352), (-.203, .036), (-.2225, .036), (-.2252, .0348), (-.2252, .0335), (-.2215, .0324), (-.2, .0324)], C, 48); torno('metal', 0x050607, [(-.2175, .0325), (-.2165, .0325)], C, 32)
    moleteado(0x202322, .058, .034, .0298, C, 34, 'metal', .0007); torno('metal', 0x2d302e, [(.028, .0286), (.062, .0286)], C, 44); ocular(.0862, .0282, .0302, .027)
    # Aros partidos con sus tornillos y torre central.
    for z in (-.018, -.112):
        aro('metal', 0x252827, [(z + .0085, .0205), (z + .0075, .0216), (z - .0075, .0216), (z - .0085, .0205), (z - .0085, .0165), (z + .0085, .0165)], C, 40)
        lado('metal', 0x252827, [(z + .0085, .152), (z + .0085, .178), (z - .0085, .178), (z - .0085, .152)], .026, .003)
        for s in (-1, 1):
            bloque('metal', 0x252827, s * .0228, .194, .009, .0115, z + .008, z - .008, .5, .002)
            for q in (-.0042, .0042): torno('steel', ACERO, [(.1995, .0017), (.2004, .0017)], (s * .0232, z + q), 6, 'y') if not T.LITE else None
    torno('metal', 0x2d302e, [(-.044, .0168), (-.05, .0215), (-.084, .0215), (-.09, .0168)], C, 40)
    torreta(0, .213, -.067, .0142, .024, 'y'); torreta(.0205, .194, -.067, .0135, .02, 'x'); torreta(-.0205, .194, -.067, .0125, .013, 'x', -1)
def marco(col, w, y0, y1, z0, z1, g=.0052, e=.5, inc=0):
    """Marco de ventana: arco de sección redonda con las patas metidas en la base."""
    n = 34 if not T.LITE else 12; m = 10 if not T.LITE else 4; S = []; h = (y1 - y0) * .62; cy = y1 - h; P = [(w, y0 - .004, 1, 0), (w, (y0 + cy) / 2, 1, 0)]
    f = lambda v: math.copysign(abs(v) ** e, v)
    for i in range(n + 1):
        t = pi * i / n; q = Vector((math.cos(t) / w, math.sin(t) / h)).normalized(); P.append((f(math.cos(t)) * w, cy + f(math.sin(t)) * h, q.x, q.y))
    P += [(-w, (y0 + cy) / 2, -1, 0), (-w, y0 - .004, -1, 0)]
    for x, y, a, b in P:
        fila = []
        for j in range(m):
            t = 2 * pi * j / m; u, v = math.copysign(abs(math.cos(t)) ** .7, math.cos(t)), math.copysign(abs(math.sin(t)) ** .5, math.sin(t)); o = g / 2 + g / 2 * u; fila.append((x + a * o, y + b * o, (z0 + z1) / 2 + (z1 - z0) / 2 * v - inc * (y - y0)))
        S.append(fila)
    loft('metal', col, S)
def holo_chica():
    nodo('body'); base_riel(.03, -.056, .15)
    cuerpo('polymer', 0x2b2e2d, [(.04, .1675, .1425, .064, .36, .02), (.02, .169, .1405, .0725, .32, .03), (-.02, .169, .1405, .0725, .32, .03), (-.042, .1675, .1415, .062, .4, .04), (-.062, .164, .142, .052, .5, .04)], r=.006, n=40, punta=.82)
    torno('metal', NEGRO, sorted([(-.0375, .0105), (-.036, .0122), (.036, .0122), (.0375, .0105)]), (.1535, -.052), 26, 'x')
    marco(0x2d302e, .0295, .166, .2185, -.012, .031, .0062, .42)
    if T.LITE: return
    for x in (-.013, 0, .013): 
        bloque('rubber', GRIS if x else 0x202322, x, .1555, .0098, .0098, .0425, .037, .6, .0015)
    for s in (-1, 1): tapon(ACERO, .0, .155, .0032, s * .0355, .0018); tapon(ACERO, .022, .155, .0026, s * .035, .0016)
    for i in range(6): torno('metal', FOSF, sorted([(.0368, .0008), (.0385, .0008)]), (.1535 + .0092 * math.sin(i * pi / 3), -.052 + .0092 * math.cos(i * pi / 3)), 6, 'x')
def holo_ancha():
    nodo('body'); base_riel(.032, -.094, .15)
    cuerpo('polymer', OCRE, [(.043, .167, .1425, .073, .36, .02), (.02, .169, .1395, .0855, .3, .03), (-.02, .169, .1395, .0855, .3, .03), (-.045, .1685, .1395, .07, .36, .04), (-.075, .1665, .139, .06, .4, .04), (-.105, .16, .141, .05, .5, .04)], r=.007, n=40, punta=.82)
    marco(OCRE, .0335, .1655, .2195, -.014, .034, .0068, .4); marco(0x6f6249, .0412, .164, .212, -.006, .026, .0032, .46)
    if T.LITE: return
    for x in (-.0145, 0, .0145): bloque('rubber', 0x2a2b26 if x else GRIS, x, .155, .0105, .01, .0455, .04, .6, .0015)
    for s in (-1, 1): tapon(0x3a3830, -.002, .154, .0042, s * .042, .0022); tapon(0x3a3830, -.07, .153, .0036, s * .029, .002)
    for i in range(5): cuerpo('polymer', 0x786a4c, [(-.05 - i * .0085, .1702 - i * .0012, .165 - i * .0012, .03, .5, 0), (-.0545 - i * .0085, .1702 - i * .0012, .165 - i * .0012, .03, .5, 0)], r=.0012, n=14)
def punto_tubo():
    nodo('body'); base_riel(.018, -.048, .166)
    # Tubo hueco de verdad: se mira a través.
    aro('metal', 0x2d302e, [(.048, .0252), (.046, .0262), (.036, .0262), (.034, .0244), (.03, .0236), (-.056, .0236), (-.06, .0246), (-.068, .0262), (-.08, .0262), (-.082, .0252), (-.082, .0222), (.048, .0222)], C, 52)
    moleteado(0x202322, .046, .037, .0266, C, 40, 'metal', .0004); moleteado(0x202322, -.07, -.0795, .0266, C, 40, 'metal', .0004)
    for z in (.002, -.034):
        aro('metal', 0x252827, [(z + .0075, .0246), (z + .0062, .0262), (z - .0062, .0262), (z - .0075, .0246), (z - .0075, .0232), (z + .0075, .0232)], C, 48)
        for s in (-1, 1): bloque('metal', 0x252827, s * .0262, .188, .0075, .011, z + .0062, z - .0062, .5, .0018); tapon(ACERO, z, .188, .002, s * .0296, .001) if not T.LITE else None
    lado('metal', 0x252827, [(.01, .158), (.01, .1765), (-.042, .1765), (-.042, .158)], .026, .004)
    torreta(0, .2175, -.0165, .0098, .012, 'y'); torreta(.024, .2, -.0165, .0098, .0125, 'x')
    if T.LITE: return
    # Tapas rebatibles abiertas, adelante y atrás.
    for z, s in ((-.081, -1), (.047, 1)):
        torno('metal', NEGRO, [(-.006, .003), (.006, .003)], (.2215, z), 12, 'x')
        m = T.torno_malla([(0, .0236), (.0018, .0242), (.0036, .023), (.0042, .019)], (0, .2465), 36, 'z'); m.transform(Matrix.Translation((0, 0, z)) @ Matrix.Rotation(s * .16, 4, 'X') @ Matrix.Translation((0, 0, 0))) if False else m.transform(Matrix.Translation((0, 0, z - .002)))
        cerrar(m, 'polymer', 0x1e2120, simple=True, desgaste=False)
def reflex():
    nodo('body'); base_riel(.024, -.03, .16, .034)
    cuerpo('metal', 0x2f3332, [(.034, .1755, .156, .034, .45, 0), (.022, .1775, .155, .043, .36, .02), (.0, .177, .155, .044, .4, .02), (-.022, .174, .155, .043, .4, .02), (-.036, .1705, .1555, .032, .55, 0)], r=.005, n=40, punta=.84)
    marco(0x2f3332, .0172, .1725, .2125, -.02, -.0085, .0048, .62, .05)
    # Hombros que bajan del marco al cuerpo.
    for s in (-1, 1): lado('metal', 0x2f3332, [(-.017, .172), (-.0125, .19, .006), (-.004, .184, .01), (.012, .1775, .01), (.022, .174)], .0046, .0012, x=s * .0186)
    if T.LITE: return
    lado('metal', 0x15181a, [(.006, .1765, .002), (.006, .1815, .002), (.018, .1805, .002), (.018, .1765, .002)], .011, .001)
    for s in (-1, 1): boton('rubber', 0x151716, s * .011, .1772, .02, .0075, .0085, .001); tapon(ACERO, .004, .166, .003, s * .0212, .0014)
    tapon(ACERO, -.018, .164, .0024, .0208, .0014)
def prismatica():
    nodo('body'); base_riel(.02, -.074, .166)
    # Cuerpo de una pieza: cintura en el medio, campana adelante y anillo de enfoque atrás.
    torno('metal', 0x2b2e2d, [(.032, .0232), (.026, .0252), (.012, .0252), (.004, .0236), (-.006, .0258), (-.052, .0258), (-.06, .0232), (-.07, .0236), (-.088, .029), (-.098, .0308), (-.112, .0308)][::-1], C, 52)
    aro('metal', NEGRO, [(-.106, .0314), (-.108, .0322), (-.1195, .0322), (-.122, .0308), (-.122, .0284), (-.119, .0277), (-.106, .0277)], C, 48); torno('metal', 0x050607, [(-.1135, .0278), (-.1125, .0278)], C, 30)
    lado('metal', 0x2b2e2d, [(.0, .16), (-.006, .186), (-.052, .186), (-.06, .16)], .034, .006)
    moleteado(0x1f2221, .0265, .0125, .0258, C, 34, 'metal', .0007)
    torno('metal', 0x2b2e2d, [(.03, .0226), (.042, .0226)], C, 40); ocular(.0645, .0206, .0248, .027)
    torreta(0, .2165, -.029, .0128, .013, 'y'); torreta(.0225, .194, -.029, .012, .013, 'x'); torreta(0, .2165, -.062, .0, .0, 'y') if False else None
    if T.LITE: return
    bloque('metal', 0x232625, 0, .2225, .016, .008, -.05, -.092, .5, .003)
    for s in (-1, 1):
        for z in (-.012, -.046): tapon(ACERO, z, .176, .0026, s * .0163, .0014)

MODELOS = [('supp0', supp_clasico), ('supp1', supp_compacto), ('supp2', supp_funda), ('supp3', supp_mono),
           ('laser0', laser_caja), ('laser1', laser_verde), ('lamp', linterna), ('combo', combo),
           ('grip0', tope_inclinado), ('grip1', agarre_vertical), ('grip2', agarre_corto), ('grip3', agarre_angulado),
           ('sc4', mira_2x), ('sc12', mira_4x), ('sc16', holo_chica), ('sc24', holo_ancha), ('scTubo', punto_tubo), ('scReflex', reflex), ('scPrisma', prismatica)]
