"""Camión de carga 6×6: frente y cabina de la camioneta sobre un chasis largo de tres ejes, caja con barandas
de madera, arcos curvos y lona con sus pliegues. La carga va en tres nodos aparte: aparece según lo que lleve.
Uso: python blender/camion.py  →  src/modelos/camion.bin   (frente hacia -z, piso en y = 0)"""
import os, sys, math, json, struct, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector, Matrix
import taller as T
import livianos as L
from taller import nodo, lado, frente, planta, torno, cano, c_lado, c_frente, gira
from livianos import loft, bulto, cerrado, perno, espejo, arco, superel, grillete, cuero, interp, CHAPA, SOMBRA, PLAST2, NEGRO, GOMA, TUBO, ACERO, GRIS, CROMO, MADERA
pi, sin, cos = math.pi, math.sin, math.cos
ESC, EJE, DOS = 4.0, 1.575, 2.62      # escala del archivo, eje de siempre y tercer eje
Z0, Z1, PISO, W = .56, 3.36, 1.06, 1.02
LONA, LONA2, SOGA, VERDE = 0x5b5e44, 0x4c4f39, 0x9a8a63, 0x4a5238

def chasis():
    nodo('detalle')
    def e(s):
        lado('steel', NEGRO, [(.2, .52, .02), (Z1 - .02, .52, .02), (Z1 - .02, .68, .02), (.2, .68, .02)], .085, .006, s * .40)
        # Tándem: balancín con sus elásticos y los dos barreros curvos.
        for z in (EJE, DOS): torno('steel', ACERO, sorted([(s * .70, .15), (s * .71, .15)]), (.45, z), 24, 'x')
        for i in range(4): lado('steel', GRIS, [(EJE + .08 + i * .06, .60 + i * .016), ((EJE + DOS) / 2, .66 + i * .016), (DOS - .08 - i * .06, .60 + i * .016), (DOS - .08 - i * .06, .613 + i * .016), ((EJE + DOS) / 2, .673 + i * .016), (EJE + .08 + i * .06, .613 + i * .016)], .07, 0, s * .52)
        torno('steel', NEGRO, sorted([(s * .44, .07), (s * .60, .07)]), (.63, (EJE + DOS) / 2), 16, 'x')
    espejo(e)
    z = DOS
    torno('steel', NEGRO, [(-.76, .05), (-.70, .055), (.70, .055), (.76, .05)], (.45, z), 14, 'x'); bulto('steel', NEGRO, (0, .45, z), (.17, .145, .15), n=16)
    torno('steel', ACERO, [(EJE + .1, .032), (DOS - .1, .032)], (.02, .53), 12, 'z')
    for q in (.9, 1.9, 3.0): frente('steel', NEGRO, [(-.4, .55), (.4, .55), (.4, .64), (-.4, .64)], q - .05, q + .05, .004)
    # Tanque de combustible redondeado con sus zunchos, y cajón de herramientas del otro lado.
    loft('paint', SOMBRA, [[(-.80 + x, .60 + y, q) for x, y in superel(0, 0, .15 * k, .16 * k, 22, .62)] for q, k in ((.60, .55), (.615, .9), (.64, 1), (1.00, 1), (1.025, .9), (1.04, .55))])
    for q in (.72, .92): cano('steel', NEGRO, [(-.80 + .158 * cos(a), .60 + .168 * sin(a), q) for a in [i * pi / 9 for i in range(-2, 12)]], .010, 6, 1)
    torno('steel', ACERO, [(.74, .035), (.79, .035), (.80, .03)], (-.80, .70), 14, 'y')
    loft('paint', SOMBRA, [[(.80 + x, .60 + y, q) for x, y in superel(0, 0, .15 * k, .15 * k, 22, .32)] for q, k in ((.60, .9), (.615, 1), (1.025, 1), (1.04, .9))])
    lado('steel', ACERO, [(.78, .60, .008), (.86, .60, .008), (.86, .66, .008), (.78, .66, .008)], .014, .003, .955)

def caja():
    nodo('cuerpo')
    # Marco perimetral de caño chato y travesaños.
    for s in (-1, 1):
        loft('paint', CHAPA, [[(s * W + x, PISO - .05 + y, q) for x, y in superel(0, 0, .034, .062, 14, .5)] for q in (Z0 - .01, Z0, 1.5, 2.4, Z1, Z1 + .01)])
        for q in [Z0 + .12 + i * .42 for i in range(7)]: frente('paint', SOMBRA, [(s * .44, PISO - .13), (s * (W - .02), PISO - .08), (s * (W - .02), PISO - .04), (s * .44, PISO - .04)], q - .025, q + .025, .004)
    for q in (Z0, Z1): frente('paint', CHAPA, [(-W, PISO - .11, .02), (W, PISO - .11, .02), (W, PISO + .01, .02), (-W, PISO + .01, .02)], q - .03, q + .03, .010)
    # Tablones del piso.
    n = 11
    for i in range(n):
        x = -W + .05 + (2 * W - .10) * (i + .5) / n; c = (MADERA, 0x5f4a30, 0x745a3b, 0x66502f)[i * 7 % 4]
        planta('wood', c, [(x - .086, Z0 + .02), (x + .086, Z0 + .02), (x + .086, Z1 - .02), (x - .086, Z1 - .02)], PISO - .035, PISO, .005)
    # Barandas: tablas con la punta redondeada, parantes de hierro y ganchos para la soga.
    def b(s):
        for j, y in enumerate((PISO + .06, PISO + .24, PISO + .42)):
            c = (0x6e5638, MADERA, 0x5d482f)[(j + (s > 0)) % 3]
            lado('wood', c, [(Z0 + .02, y, .03), (Z1 - .02, y, .03), (Z1 - .02, y + .14, .03), (Z0 + .02, y + .14, .03)], .030, .007, s * (W - .015))
        for q in (Z0 + .14, 1.32, 2.06, 2.78, Z1 - .12):
            lado('steel', NEGRO, [(q - .028, PISO - .12, .01), (q + .028, PISO - .12, .01), (q + .024, PISO + .60, .02), (q - .024, PISO + .60, .02)], .016, .004, s * (W + .010))
            for y in (PISO + .13, PISO + .31, PISO + .49): perno(s * (W + .018), y, q, 'x', .012, .008, s, GRIS)
        for q in [Z0 + .305 + i * .39 for i in range(7)]: cano('steel', ACERO, [(s * (W + .03), PISO - .02, q - .03), (s * (W + .058), PISO - .055, q), (s * (W + .03), PISO - .02, q + .03)], .006, 6, 3)
        # Banco rebatible de listones, a lo largo.
        for i in range(3): lado('wood', 0x745a3b, [(Z0 + .25, PISO + .40, .01), (Z1 - .3, PISO + .40, .01), (Z1 - .3, PISO + .43, .01), (Z0 + .25, PISO + .43, .01)], .085, .005, s * (W - .10 - i * .105))
        for q in (.98, 1.72, 2.46, 3.0): cano('steel', TUBO, [(s * (W - .35), PISO + .39, q), (s * (W - .34), PISO + .18, q), (s * (W - .30), PISO, q)], .014, 8, 3)
    espejo(b)
    # Frente de la caja con mirilla de reja y compuerta trasera con cadenas.
    for j in range(3): frente('wood', (MADERA, 0x5d482f, 0x6e5638)[j], [(-W + .03, PISO + .06 + j * .18, .02), (W - .03, PISO + .06 + j * .18, .02), (W - .03, PISO + .20 + j * .18, .02), (-W + .03, PISO + .20 + j * .18, .02)], Z0 + .02, Z0 + .05, .006)
    frente('paint', CHAPA, [(-W + .02, PISO + .02, .03), (W - .02, PISO + .02, .03), (W - .02, PISO + .56, .05), (-W + .02, PISO + .56, .05)], Z1 - .02, Z1 + .022, .010)
    def c(s):
        for y in (PISO + .16, PISO + .40): frente('paint', CHAPA, [(s * .10, y - .06, .02), (s * (W - .14), y - .06, .02), (s * (W - .14), y + .06, .02), (s * .10, y + .06, .02)], Z1 + .018, Z1 + .036, .010)
        ps = [(s * (W - .01), PISO + .52, Z1 + .03), (s * (W + .03), PISO + .36, Z1 + .05), (s * (W + .02), PISO + .22, Z1 - .02), (s * (W + .02), PISO + .46, Z1 - .14)]
        cano('steel', ACERO, ps, .008, 6, 6)
        for y in (PISO + .02,): torno('steel', GRIS, sorted([(s * (W - .30), .024), (s * (W - .12), .024)]), (y, Z1 + .03), 12, 'x')
        # Paragolpes trasero, luces redondas con visera y barreros de goma.
        r = (s * .80, .80)
        frente('steel', NEGRO, [(s * .62, .72, .02), (s * .98, .72, .02), (s * .98, .88, .02), (s * .62, .88, .02)], Z1 - .06, Z1 + .02, .006)
        torno('stop', 0xc3211a, [(Z1 + .02, .050), (Z1 + .042, .046), (Z1 + .050, .02), (Z1 + .051, .001)], (s * .73, .80), 18, 'z'); torno('guino', 0xf08a24, [(Z1 + .02, .036), (Z1 + .038, .032), (Z1 + .044, .001)], (s * .87, .80), 18, 'z')
        for q in (EJE, DOS): arco('polymer', NEGRO, s * .70, s * (W + .01), q, .47, .545, .562, 8, 172, 22)
        lado('rubber', GOMA, [(DOS + .56, .28, .02), (DOS + .575, .28, .02), (DOS + .60, .92), (DOS + .575, .92)], .30, .002, s * .86)
        grillete(s * .40, .56, Z1 + .03, 1)
    espejo(c)
    cano('steel', TUBO, [(-.95, .62, Z1 - .16), (-.90, .60, Z1 + .04), (0, .59, Z1 + .06), (.90, .60, Z1 + .04), (.95, .62, Z1 - .16)], .036, 12, 6)
    frente('steel', NEGRO, [(-.075, .45, .01), (.075, .45, .01), (.075, .56, .01), (-.075, .56, .01)], Z1 + .04, Z1 + .12, .006); cano('steel', CROMO, [(0, .50, Z1 + .10), (0, .55, Z1 + .16), (.03, .58, Z1 + .19), (0, .60, Z1 + .21), (-.03, .57, Z1 + .19), (0, .52, Z1 + .14)], .014, 8, 4)
    # Escalón para trepar a la caja.
    cano('steel', TUBO, [(-.24, .60, Z1 + .05), (-.24, .34, Z1 + .09), (-.20, .31, Z1 + .10), (.20, .31, Z1 + .10), (.24, .34, Z1 + .09), (.24, .60, Z1 + .05)], .016, 9, 4)

ARCO = [(-W + .01, PISO + .50), (-W + .005, PISO + .90), (-W + .05, PISO + 1.24), (-W + .22, PISO + 1.48), (-.50, PISO + 1.60), (0, PISO + 1.64), (.50, PISO + 1.60), (W - .22, PISO + 1.48), (W - .05, PISO + 1.24), (W - .005, PISO + .90), (W - .01, PISO + .50)]
def techo():
    nodo('cuerpo')
    zs = [Z0 + .10, 1.26, 1.94, 2.62, Z1 - .08]
    for z in zs: cano('steel', TUBO, [(x * .985, y - .02, z) for x, y in ARCO], .017, 9, 5)
    for x, y in (ARCO[2], ARCO[4], ARCO[6], ARCO[8]): cano('steel', TUBO, [(x * .93, y - .075, zs[0]), (x * .93, y - .075, zs[-1])], .013, 8, 1)
    # Lona: tirante sobre los arcos y vencida entre uno y otro, con la falda ondulada.
    c = [Vector((x, y)) for x, y in ARCO]; Lg = [0]
    for a, b in zip(c, c[1:]): Lg.append(Lg[-1] + (b - a).length)
    tx, ty = list(zip(Lg, [p.x for p in c])), list(zip(Lg, [p.y for p in c])); N, M = 44, 60; F = []
    for i in range(N + 1):
        z = zs[0] - .14 + (zs[-1] - zs[0] + .24) * i / N; k = max(range(len(zs) - 1), key=lambda j: zs[j] <= z <= zs[j + 1]) if zs[0] <= z <= zs[-1] else None
        hueco = sin(pi * (z - zs[k]) / (zs[k + 1] - zs[k])) if k is not None else 0; fuera, dentro = [], []
        for j in range(M + 1):
            l = Lg[-1] * j / M; x, y = interp(l, tx), interp(l, ty); e = 1e-2
            t = Vector((interp(min(Lg[-1], l + e), tx) - interp(max(0, l - e), tx), interp(min(Lg[-1], l + e), ty) - interp(max(0, l - e), ty))).normalized(); n = Vector((-t.y, t.x)); u = abs(2 * j / M - 1)
            d = .012 - .034 * hueco * (1 - u ** 3 * .4) + .008 * sin(z * 31 + j * .9) * u ** 4 + .006 * sin(z * 13 + j * .35)
            yy = y - (.03 * (1 + sin(z * 9)) * .5 if j in (0, M) else 0)
            fuera.append((x + n.x * d, yy + n.y * d, z)); dentro.append((x + n.x * (d - .010), yy + n.y * (d - .010), z))
        F.append(fuera + dentro[::-1])
    loft('canvas', LONA, F)
    # Costuras sobre los arcos, soga en zigzag a los ganchos y la solapa de atrás enrollada.
    for z in zs: cano('canvas', LONA2, [(x * 1.018, y + .018, z) for x, y in ARCO], .011, 6, 5)
    def s_(s):
        q = []
        for i in range(15): q.append((s * (W + (.030 if i % 2 else .045)), PISO + (.50 if i % 2 else -.05), Z0 + .11 + i * .195))
        for a, b in zip(q, q[1:]): cano('canvas', SOGA, [a, b], .006, 5, 1)
        cano('canvas', SOGA, [(s * .42, PISO + 1.62, Z1 + .02), (s * .42, PISO + 1.50, Z1 + .09), (s * .42, PISO + 1.36, Z1 + .02)], .009, 6, 4)
    espejo(s_)
    loft('canvas', LONA2, [[(x, PISO + 1.50 - .10 * (abs(x) / .8) ** 2.4 + .075 * k * cos(a), Z1 + .02 + .075 * k * sin(a)) for a in [2 * pi * i / 16 for i in range(16)]] for x, k in [(-.86, .55), (-.84, .95)] + [(-.8 + .1 * i, 1 + .07 * sin(i * 2.1)) for i in range(17)] + [(.84, .95), (.86, .55)]])

def cajon(x, y, z, w, h, d, col, giro=0):
    """Cajón de tablas con zunchos: cada tabla aparte, con los cantos gastados."""
    g = gira((x, y, z), ry=giro)
    for s in (-1, 1):
        for i in range(3):
            q = y + h * (i + .5) / 3; c = (col, 0x62503a, 0x77613f)[(i + (s > 0)) % 3]
            frente('wood', c, [(x - w / 2, q - h * .155, .008), (x + w / 2, q - h * .155, .008), (x + w / 2, q + h * .155, .008), (x - w / 2, q + h * .155, .008)], z + s * (d / 2 - .01) - .01, z + s * (d / 2 - .01) + .01, .003, giro=g)
            lado('wood', c, [(z - d / 2 + .02, q - h * .155, .008), (z + d / 2 - .02, q - h * .155, .008), (z + d / 2 - .02, q + h * .155, .008), (z - d / 2 + .02, q + h * .155, .008)], .020, .003, x + s * (w / 2 - .01), giro=g)
        for q in (-1, 1): frente('wood', 0x54432c, [(x + s * (w / 2 - .06) - .03, y + .01), (x + s * (w / 2 - .06) + .03, y + .01), (x + s * (w / 2 - .06) + .03, y + h - .01), (x + s * (w / 2 - .06) - .03, y + h - .01)], z + q * (d / 2 + .008) - .009, z + q * (d / 2 + .008) + .009, .003, giro=g)
    for i in range(4): q = x - w / 2 + w * (i + .5) / 4; planta('wood', (col, 0x6a5636, 0x5e4a30, col)[i], [(q - w * .115, z - d / 2, .006), (q + w * .115, z - d / 2, .006), (q + w * .115, z + d / 2, .006), (q - w * .115, z + d / 2, .006)], y + h - .012, y + h + .008, .003, giro=g)
    for q in (-.28, .28): cerrado('steel', GRIS, [(x + q * w, y + .004, z - d / 2 - .02), (x + q * w, y + h + .012, z - d / 2 - .02), (x + q * w, y + h + .012, z + d / 2 + .02), (x + q * w, y + .004, z + d / 2 + .02)], .006, 5, 1); T.PIECES[-1][3].transform(g)
def bidon(x, z, col, y=PISO):
    torno('paint' if False else 'steel', col, [(y, .26), (y + .015, .285), (y + .25, .280), (y + .27, .296), (y + .29, .280), (y + .54, .280), (y + .56, .296), (y + .58, .280), (y + .82, .285), (y + .84, .27), (y + .83, .25), (y + .83, .02)], (x, z), 30, 'y')
    torno('steel', ACERO, [(y + .83, .035), (y + .85, .035), (y + .855, .03)], (x + .15, z), 12, 'y')
def bolsa(x, y, z, giro, col=0x8b8160):
    F = []
    for i in range(13):
        u = -1 + i / 6; k = (1 - abs(u) ** 3.4) ** .5 if abs(u) < 1 else .05; F.append([(x + (a * cos(giro) + u * .34 * sin(giro)), y + .11 + b, z + (-a * sin(giro) + u * .34 * cos(giro))) for a, b in superel(0, 0, .20 * (.35 + .65 * k), .11 * max(.2, k), 18, .7)])
    loft('canvas', col, F)
def carga():
    nodo('carga0'); cajon(-.30, PISO, .98, .84, .52, .62, 0x7a6644); cajon(.38, PISO, 1.0, .46, .40, .56, VERDE, .06)
    cajon(-.34, PISO + .54, 1.0, .60, .34, .44, 0x6d5939, -.10); bolsa(.38, PISO + .41, 1.0, 1.3)
    nodo('carga1'); bidon(-.36, 1.70, 0x4a5a50); bidon(.24, 1.66, 0x6b3a2a); bidon(-.06, 2.20, 0x4a5a50)
    cajon(.42, PISO, 2.22, .40, .34, .52, VERDE, -.05)
    nodo('carga2'); cajon(-.28, PISO, 2.90, .72, .46, .52, 0x75613f, .05); cajon(.36, PISO, 2.88, .48, .56, .50, 0x6b5737)
    bolsa(-.34, PISO + .47, 2.80, 1.45); bolsa(-.22, PISO + .47, 3.0, 1.62, 0x7e7656); bolsa(-.28, PISO + .66, 2.90, 1.5)
    for q in (1.34, 2.55): cano('canvas', SOGA, [(-W + .06, PISO + .3, q), (-.5, PISO + .92, q), (0, PISO + .96, q), (.5, PISO + .82, q), (W - .06, PISO + .3, q)], .010, 6, 5)

if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); buf, tabla = bytearray(), []
    L.truck(EJE, False); chasis(); caja(); techo(); carga()
    for _, _, _, me, _ in T.PIECES: me.transform(Matrix.Scale(1 / ESC, 4))
    print('camión', T.exportar(buf, tabla, 'camion'), 'triángulos', flush=True)
    cab = json.dumps({'paleta': T.PALETA, 'tabla': tabla}, separators=(',', ':')).encode(); cab += b' ' * (-len(cab) % 4)
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'modelos', 'camion.bin')
    open(d, 'wb').write(zlib.compress(struct.pack('<I', len(cab)) + cab + bytes(buf), 9)); print('camion.bin', os.path.getsize(d) // 1024, 'kB')
