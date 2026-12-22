# Equipo de Cota 17: lanzacohetes, cuchillo, granada y cohete, modelados en Blender.
# armas.py importa MODELOS y los mete en armas.bin. Para mirarlos solos, sin tocar el juego:
#   python blender/equipo.py [nombre…]     deja las fotos en /tmp/equipo
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, taller as T
from taller import *

NEGRO, FOSF, GRIS, ACERO, PULIDO = 0x1a1d1c, 0x343836, 0x474c4a, 0x5c615e, 0xa6aaa5
OLIVA, OLIVA2, GOMA, POLI, LATON, AMARILLO, ROJO = 0x555e3e, 0x3a412c, 0x1c1d1b, 0x25282a, 0xb48d42, 0xc9a33a, 0xa8321f
HOLLIN = 0x070808

# ---------- Ayudas ----------
def gajo(mat, col, a0, a1, r0, r1, z0, z1, c, bisel=.0008, **k):
    """Chapa curva apoyada sobre un cilindro: de a0 a a1 grados, entre los radios r0 y r1."""
    k.setdefault('vueltas', 1)
    n = max(2, int(abs(a1 - a0) / (22 if T.LITE else 9)))
    A = [math.radians(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    p = [(c[0] + r1 * math.cos(a), c[1] + r1 * math.sin(a)) for a in A] + [(c[0] + r0 * math.cos(a), c[1] + r0 * math.sin(a)) for a in A[::-1]]
    return frente(mat, col, p, z0, z1, bisel, **k)
def letrero(col, txt, z, ang, alto, r, c, izq=True, mat='paint'):
    """Esténcil pintado que envuelve el cilindro. En la izquierda se lee de la boca hacia atrás."""
    if T.LITE: return
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.size = alto * 1.4; cu.resolution_u = 2; cu.fill_mode = 'FRONT'; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    o = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < .5], context='FACES'); bm.to_mesh(me); bm.free()
    s = 1 if izq else -1
    for v in me.vertices:
        u, h = v.co.x, v.co.y; a = math.radians(ang) - s * h / r
        v.co = (c[0] + r * math.cos(a), c[1] + r * math.sin(a), z + s * u)
    bpy.data.objects.remove(o); me.materials.clear(); me.update()
    cerrar(me, mat, col, simple=True, desgaste=False)
def cinta(mat, col, path, ancho, esp, k=6):
    """Correa plana: el ancho queda vertical y el espesor hacia afuera."""
    c = curva(path, k); bm = bmesh.new(); R = []
    for i, p in enumerate(c):
        t = (c[min(i + 1, len(c) - 1)] - c[max(i - 1, 0)]).normalized(); s = t.cross(Vector((0, 1, 0))).normalized(); u = s.cross(t)
        R.append([bm.verts.new(p + s * a * esp / 2 + u * b * ancho / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
    for A, B in zip(R, R[1:]):
        for i in range(4): bm.faces.new((A[i], A[(i + 1) % 4], B[(i + 1) % 4], B[i]))
    bm.faces.new(R[0]); bm.faces.new(R[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free(); cerrar(me, mat, col, simple=True, desgaste=False)
def aro(mat, col, c, r, g, plano='xy', n=16, m=8):
    """Argolla cerrada de alambre."""
    n, m = max(8, T.seg(n)), max(5, T.seg(m) - 1); bm = bmesh.new(); V = []
    f = {'xy': lambda a, b, h: (c[0] + a, c[1] + b, c[2] + h), 'yz': lambda a, b, h: (c[0] + h, c[1] + a, c[2] + b), 'xz': lambda a, b, h: (c[0] + a, c[1] + h, c[2] + b)}[plano]
    for i in range(n):
        t = 2 * math.pi * i / n
        V.append([bm.verts.new(f((r + g * math.cos(q)) * math.cos(t), (r + g * math.cos(q)) * math.sin(t), g * math.sin(q))) for q in [2 * math.pi * j / m for j in range(m)]])
    for i in range(n):
        for j in range(m): bm.faces.new((V[i][j], V[(i + 1) % n][j], V[(i + 1) % n][(j + 1) % m], V[i][(j + 1) % m]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('a'); bm.to_mesh(me); bm.free()
    cerrar(me, mat, col, simple=True, desgaste=False)
def faja(mat, col, pts, c, n=32, eje='z', cerrada=False):
    """Torneado sin tapas: fajas sobre un tubo (sus cantos quedan enterrados) o, cerrada, un anillo hueco de verdad."""
    n = T.seg(n); bm = bmesh.new(); V = []
    for a, r in pts:
        V.append([bm.verts.new({'z': (c[0] + r * math.cos(t), c[1] + r * math.sin(t), a), 'x': (a, c[0] + r * math.cos(t), c[1] + r * math.sin(t)), 'y': (c[0] + r * math.cos(t), a, c[1] + r * math.sin(t))}[eje]) for t in [2 * math.pi * i / n for i in range(n)]])
    for A, B in list(zip(V, V[1:])) + ([(V[-1], V[0])] if cerrada else []):
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    # Afuera es siempre lejos del eje para el punto de mayor radio.
    bm.faces.ensure_lookup_table(); bm.normal_update()
    if cerrada: bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else:
        k = {'z': 2, 'x': 0, 'y': 1}[eje]; e = Vector([0 if i == k else (c[0] if i == (0 if k else 1) else c[1]) for i in range(3)])
        if sum((f.calc_center_median() - e).dot(Vector([0 if i == k else f.normal[i] for i in range(3)])) * f.calc_area() for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    me = bpy.data.meshes.new('f'); bm.to_mesh(me); bm.free(); cerrar(me, mat, col, simple=True, desgaste=False)
def ojiva(z0, z1, r, punta, n=8):
    """Perfil de ojiva: panza llena que se afina hasta la punta (z1 es el extremo)."""
    n = 3 if T.LITE else n
    return [(z0 + (z1 - z0) * i / n, punta + (r - punta) * (1 - (i / n) ** 1.75)) for i in range(n + 1)]

# ---------- 6: LC-90, lanzacohetes ----------
def lanzador():
    Y, R = .12, .045; c = (0, Y); L = T.LITE
    nodo('body')
    # Tubo de fibra hueco en la boca; adentro, un forro negro donde asienta el cohete.
    faja('paint', OLIVA, [(-.605, .0412), (-.605, R), (.43, R)], c, 32)
    torno('metal', HOLLIN, [(-.505, .001), (-.505, .0395), (-.6085, .0395), (-.6085, .0418), (-.498, .0418)], c, 32)
    # Refuerzos bobinados en los extremos del tubo: escalones suaves.
    faja('paint', OLIVA2, [(-.505, R - .001), (-.508, R + .0018), (-.552, R + .0018), (-.555, R - .001)], c, 32)
    faja('paint', OLIVA2, [(.432, R), (.428, R + .002), (.392, R + .002), (.388, R - .001)], c, 32)
    # Franja de carga hueca y franja marrón de motor activo.
    faja('paint', AMARILLO, [(-.47, R + .0005), (-.485, R + .0005)], c, 32)
    faja('paint', 0x6d4526, [(-.459, R + .0005), (-.4645, R + .0005)], c, 32)
    # Abrazaderas: fleje con labios, orejas de apriete abajo a la derecha y su bulón.
    for z in (.36, .1, -.04, -.345):
        g = R + .0032
        faja('metal', FOSF, [(z + .0115, R - .001), (z + .0108, g + .0011), (z + .0062, g), (z - .0062, g), (z - .0108, g + .0011), (z - .0115, R - .001)] if not L else [(z + .0115, R - .001), (z + .011, g + .0006), (z - .011, g + .0006), (z - .0115, R - .001)], c, 32)
        if L: continue
        for a in (-52, -38):
            gajo('metal', FOSF, a - 2.2, a + 2.2, R + .001, R + .0125, z - .0085, z + .0085, c, 0)
        a = math.radians(-45); p = Vector((math.cos(a), math.sin(a), 0)) * (R + .0085) + Vector((0, Y, z))
        me = torno_malla([(-.0098, .003), (.0096, .003)], (0, 0), 8, 'x')
        cerrar(me, 'steel', PULIDO, simple=True, desgaste=False, giro=Matrix.Translation(p) @ Matrix.Rotation(a + math.pi / 2, 4, 'Z'))
    # Manga de goma acanalada para la mano y paragolpes de la boca.
    p = [(-.176, R - .001), (-.177, R + .0022), (-.18, R + .0034)]
    if not L:
        for i in range(6): z = -.187 - i * .0155; p += [(z, R + .0038), (z - .0024, R + .0006)]
    faja('rubber', GOMA, p + [(-.282, R + .0034), (-.285, R + .0022), (-.286, R - .001)], c, 32)
    faja('rubber', 0x191b18, [(-.55, R), (-.553, R + .0075), (-.561, R + .0102), (-.574, R + .0066), (-.587, R + .0102), (-.6, R + .0095), (-.6085, R + .006), (-.612, R), (-.6105, R - .0036), (-.603, R - .004)] if not L else
          [(-.55, R), (-.556, R + .0095), (-.6, R + .0095), (-.612, R + .002), (-.612, R - .0045), (-.6, R - .004)], c, 32, cerrada=True)
    # Tobera: campana acampanada por fuera, garganta quemada por dentro y aro de acero.
    faja('metal', 0x2f332d, [(.418, R - .001), (.42, R + .0042), (.442, R + .0054), (.46, R + .0084), (.48, R + .0136), (.494, R + .0168), (.503, R + .0172), (.503, R + .0125)], c, 32, cerrada=True)
    faja('steel', 0x57524a, [(.5, R + .012), (.5, R + .0185), (.5025, R + .0195), (.508, R + .0195), (.51, R + .018), (.51, R + .0125)], c, 32, cerrada=True)
    faja('steel', 0x3a332b, [(.44, .0265), (.447, .0225), (.468, .031), (.487, .046), (.505, .0585), (.505, .06), (.47, .044)], c, 28, cerrada=True)
    torno('metal', HOLLIN, [(.436, .001), (.436, .026), (.4465, .026), (.4465, .001)], c, 20)
    for i in range(0 if L else 6):
        a = i * math.pi / 3 + .39
        torno('steel', ACERO, [(.4985, .0024), (.5125, .0024), (.513, .0017)], (math.cos(a) * (R + .0158), Y + math.sin(a) * (R + .0158)), 7)
    # Conducto del disparo: sale de la caja del gatillo y va hasta la tobera, con grapas.
    q = lambda a, r, z: (r * math.cos(math.radians(a)), Y + r * math.sin(math.radians(a)), z)
    if not L: cano('rubber', 0x141513, [(-.014, .068, .05), (-.022, .07, .068), q(222, R + .003, .088), q(218, R + .0075, .1), q(218, R + .004, .116), q(218, R + .0036, .24), q(218, R + .004, .343), q(218, R + .0078, .36), q(218, R + .005, .378), q(218, R + .0055, .405), q(218, R + .002, .425)], .0028, 7, 2)
    for z in () if L else (.16, .3): gajo('metal', NEGRO, 209, 227, R - .001, R + .0078, z - .005, z + .005, c, .0012)
    # Chapa de datos remachada, a la izquierda, y esténciles.
    if not L: gajo('metal', 0x8b8d80, 152, 190, R - .001, R + .0008, -.142, -.076, c, .0004)
    letrero(0x1d1f1a, 'LC-90  CAL. 90 mm\nLOTE 17-22', -.109, 171, .0048, R + .0011, c)
    letrero(0xc7c19c, 'LC-90 AT', -.415, 158, .015, R + .0005, c)
    letrero(0xc7c19c, 'LC-90 AT', -.415, 22, .015, R + .0005, c, False)
    letrero(AMARILLO, 'ATENCIÓN\nCHORRO TRASERO', .23, 148, .0095, R + .0005, c)
    # Apoyo de hombro: montura metálica y almohadilla curva con nervaduras.
    lado('metal', FOSF, [(.118, .084), (.118, .069, .004), (.268, .069, .004), (.268, .084)], .034, .002, vueltas=1)
    lado('rubber', 0x20231c, [(.108, .072, .006), (.106, .051, .009), (.125, .046, .012), (.19, .0565, .09), (.255, .046, .012), (.278, .049, .01), (.279, .072, .006)], .054, .007)
    for i in range(0 if L else 6):
        z = .143 + i * .019; y = .0535 - ((z - .1905) / .0525) ** 2 * .0045
        lado('rubber', 0x141612, [(z - .0045, y + .006), (z - .003, y - .003, .002), (z + .003, y - .003, .002), (z + .0045, y + .006)], .046, 0)
    # Caja del disparador abrazada al tubo, con tapa atornillada.
    lado('polymer', POLI, [(-.082, .086), (-.086, .066, .006), (-.07, .054, .008), (.046, .05, .008), (.066, .06, .01), (.07, .086)], .041, .0055)
    for s in () if L else (-1, 1):
        lado('metal', FOSF, [(-.066, .062, .004), (-.066, .078, .004), (.05, .078, .004), (.05, .059, .004)], .0024, 0, x=s * .0208, vueltas=1)
        for z, y in () if L else ((-.06, .072), (.044, .069)):
            torno('steel', ACERO, sorted([(s * .0215, .0028), (s * .0232, .0028), (s * .0237, .002)]), (y, z), 7, 'x')
    # Seguro rojo de giro (izquierda) y palanca de armado (derecha).
    if not L: torno('steel', ACERO, [(-.0252, .0048), (-.0245, .0055), (-.0205, .0055)], (.0675, -.01), 16, 'x')
    lado('metal', ROJO, [(-.006, .0645, .003), (-.006, .0705, .003), (-.032, .0725, .003), (-.032, .0665, .003)], .0032, .0011, x=-.0262, desgaste=False, vueltas=1)
    if not L: torno('steel', ACERO, [(.0205, .0062), (.026, .0062), (.027, .005)], (.0695, .018), 18, 'x')
    if not L: lado('steel', GRIS, [(.024, .0655, .004), (.0225, .0745, .004), (-.026, .0765, .004), (-.03, .0705, .003)], .0036, .0012, x=.0282, vueltas=1)
    if not L: torno('rubber', GOMA, [(.0285, .0035), (.0295, .005), (.038, .005), (.0395, .0035)], (.0735, -.024), 12, 'x')
    # Empuñadura igual a la del fusil, con su gatillo y guardamonte.
    lado('polymer', NEGRO, [(-.023, .058), (-.0165, .028, .01), (-.0085, .008, .01), (-.002, -.014, .01), (.008, -.04, .01), (.0095, -.066, .004), (.052, -.058, .006), (.05, -.03, .02), (.038, .004, .03), (.031, .028, .012), (.042, .058)], .036, .0088, vueltas=2)
    for i in range(0 if L else 7):
        y = .01 - i * .0072
        for s in (-1, 1): lado('rubber', GOMA, [(.004 - y * .27, y), (.036 - y * .24, y), (.036 - y * .24, y + .0032), (.004 - y * .27, y + .0032)], .0016, 0, x=s * .0181, simple=True)
    lado('metal', NEGRO, banda([(.012, .038), (0, .0165), (-.018, .0125), (-.05, .013), (-.068, .021), (-.074, .06)], .0038, 3), .013, .0009, vueltas=1)
    lado('steel', 0x858984, banda([(-.03, .058), (-.0235, .046), (-.025, .034), (-.033, .025)], .006, 3), .0078, .0013, vueltas=1)
    # Empuñadura delantera: montura, cuerpo con cintura para los dedos y base ancha.
    lado('metal', FOSF, [(-.266, .084), (-.268, .066, .004), (-.332, .066, .004), (-.334, .084)], .034, .0025, vueltas=1)
    if not L: pasador(ACERO, -.3, .0705, .004, .038)
    lado('polymer', NEGRO, [(-.28, .07, .003), (-.2835, .05, .012), (-.286, .034, .016), (-.2825, .018, .016), (-.284, .002, .012), (-.279, -.014, .006), (-.3225, -.018, .006), (-.3205, -.002, .02), (-.325, .03, .05), (-.322, .055, .02), (-.324, .07, .003)], .0335, .009, vueltas=2)
    for i in range(0 if L else 6):
        y = .002 + i * .0074
        for s in (-1, 1): lado('rubber', GOMA, [(-.2915, y), (-.2915, y + .0034), (-.3155, y + .0034), (-.3155, y)], .0016, 0, x=s * .0168, simple=True)
    # Mira lateral: puente desde el tubo, regla, aro y perillas. El centro del aro queda libre.
    X, SY, SZ = -.078, .204, -.065
    gajo('metal', NEGRO, 128, 196, R - .001, R + .0042, -.032 + .004, .02, c, .0012)
    pu = [(-.024, .15), (-.043, .1345), (-.0475, .118), (-.0535, .1185, .003), (-.0885, .1555, .005), (-.0885, .1665, .003), (-.0675, .1665, .003), (-.0625, .158, .006)]
    frente('metal', NEGRO, pu, -.022, .014, .0018, cortes=() if L else [c_cilindro('z', (-.0605, .1425), .0062, -.05, .05, 12)], vueltas=1)
    lado('metal', 0x20221e, [(.07, .1615, .003), (.07, .1705, .003), (-.088, .1705, .003), (-.088, .1615, .003)], .0135, .0018, x=X, cortes=() if L else [ranura(.05, .024, .1645, .1675, -.2, 0)], vueltas=1)
    lado('metal', 0x20221e, [(-.05, .1695), (-.0545, .1785, .003), (-.0755, .1785, .003), (-.082, .1695)], .03, .0022, x=X, vueltas=1)
    aroP = [(SZ + .012, .0262), (SZ + .012, .0296), (SZ + .0105, .0312), (SZ - .012, .0312), (SZ - .0145, .0296), (SZ - .0145, .0262)]
    faja('metal', 0x161916, aroP if not L else [aroP[0], aroP[2], aroP[3], aroP[5]], (X, SY), 32, cerrada=True)
    # Perilla de distancia a la izquierda y tapa de la pila a la derecha.
    torno('metal', NEGRO, [(X - .0265, .0062), (X - .0255, .0072), (X - .018, .0072), (X - .0175, .005), (X - .013, .005)], (.174, SZ), 18, 'x')
    if not L: torno('steel', ACERO, [(X + .013, .0055), (X + .019, .0055), (X + .0198, .0045)], (.174, SZ), 16, 'x')
    # Alza baja con muesca, guía para llevar el ojo a la ventana.
    frente('metal', 0x1d201c, [(X - .0065, .1695), (X - .0065, .179, .001), (X - .002, .179), (X - .002, .1755), (X + .002, .1755), (X + .002, .179), (X + .0065, .179, .001), (X + .0065, .1695)], .055, .064, .0006, vueltas=1)
    # Correa por el lado derecho, colgando apenas entre las dos argollas.
    for z in (.36, -.345):
        gajo('metal', FOSF, -14, 8, R + .001, R + .0112, z - .005, z + .005, c, .0014)
        aro('steel', ACERO, (.0555, .107, z), .0125, .0017, 'yz', 13, 6)
    cinta('canvas', 0x4a4c36, [(.0565, .0975, .37), (.0568, .096, .345), (.056, .088, .28), (.0535, .0755, .14), (.0525, .07, 0), (.0535, .0755, -.13), (.056, .088, -.27), (.0568, .096, -.33), (.0565, .0975, -.355)], .021, .0022, 3)
    for z in () if L else (.29, -.275): lado('metal', NEGRO, [(z - .0075, .076, .002), (z - .0075, .102, .002), (z + .0075, .102, .002), (z + .0075, .076, .002)], .0046, 0, x=.0562, vueltas=1)
    # Punta del cohete: se ve solo con el tubo cargado.
    nodo('warhead')
    torno('metal', 0x5d6256, [(-.512, .038), (-.548, .038)] + ojiva(-.55, -.622, .0378, .0095, 6), c, 26)
    faja('paint', AMARILLO, [(-.536, .0383), (-.546, .0383)], c, 26)
    torno('steel', LATON, [(-.619, .0102), (-.6225, .0105), (-.63, .0078), (-.633, .0055), (-.634, .002)], c, 16)

# ---------- 5: cuchillo táctico ----------
def cuchillo():
    L = T.LITE; nodo('body')
    # Hoja: secciones a lo largo del eje. Cada costado baja del lomo al vaceador, al plano, al bisel y al filo.
    LOMO, FILO = [(-.03, .123), (-.236, .123), (-.27, .1192), (-.304, .1142)], [(-.03, .0775), (-.2, .0775), (-.225, .0792), (-.25, .0838), (-.272, .0915), (-.29, .1015), (-.304, .1138)]
    def en(p, z):
        for (a, u), (b, v) in zip(p, p[1:]):
            if z >= b: return u + (v - u) * (a - z) / (a - b)
        return p[-1][1]
    est = [(z, 0) for z in ((-.035, -.052, -.06, -.2, -.236, -.27, -.304) if L else (-.035, -.0465, -.054, -.065, -.066, -.0685, -.073, -.078, -.156, -.18, -.196, -.202, -.207, -.211, -.2125, -.225, -.236, -.25, -.262, -.274, -.285, -.294, -.3, -.304))]
    if not L:   # dientes del lomo: suben de a poco y caen en seco
        for i in range(9): z = -.058 - i * .0102; est += [(z, .0), (z - .0062, .0), (z - .0066, .0042), (z - .0098, .0006)]
    # Toda estación que cae dentro de un diente sigue su perfil.
        def diente(z):
            t = (-.058 - z) % .0102 if -.1498 < z < -.058 else 0
            return 0 if t <= .0062 else .0042 * (t - .0062) / .0004 if t < .0066 else .0042 - .0036 * (t - .0066) / .0032 if t < .0098 else .0006 * (.0102 - t) / .0004
        est = [(z, max(0, diente(z))) for z, _ in est]
    est.sort(key=lambda e: -e[0])
    est = [e for i, e in enumerate(est) if not i or est[i - 1][0] - e[0] > 1e-4]
    if not L: FILO = [tuple(q) for q in curva(FILO[1:], 5)]; FILO = [(-.03, .0775)] + FILO
    S, VAC = [], []
    for z, dent in est:
        yt, yb = en(LOMO, z) - dent, en(FILO, z); H = en(LOMO, z) - yb
        fino = min(1, max(.12, (z + .306) / .075)); e = .0029 * fino ** .6
        b = min(1, max(0, (-.0465 - z) / .0075)); falso = min(1, max(0, (-.232 - z) / .02))
        v = min(1, max(0, (-.065 - z) / .012)) * min(1, max(0, (z + .212) / .017)) * .0014; VAC.append(v > 0)
        # Las puntas del vaceador se cierran en redondo.
        d = min(-.0655 - z, z + .212); w = 1 if L else math.sqrt(max(0, 1 - (1 - min(1, max(0, d / .011))) ** 2)); w = w or .02; q = lambda a: yb + H * (.65 + (a - .65) * w)
        alto = yb + H * (.06 + .4 * b)
        # Filo, bisel chico, línea del bisel, vaceador (4 puntos), canto del lomo y lomo.
        P = [(0.0 + .0026 * (1 - b), yb), (e * (1 - .8 * b), yb + H * .045), (e, alto), (e, q(.52)), (e - v, q(.565)), (e - v, q(.735)), (e, q(.78)), (e, yt - H * (.03 + .14 * falso)), (e * (.72 - .5 * falso), yt)]
        S.append([(x, y, z) for x, y in P] if z > -.3039 else [(0, .114, z)] * 9)
    def tira(j0, j1, col, vac=None, corte=7):
        bm = bmesh.new(); D = [[bm.verts.new(p) for p in s[j0:j1 + 1]] for s in S]; I = [[bm.verts.new((-p[0], p[1], p[2])) for p in s[j0:j1 + 1]] for s in S]
        def cara(*v):
            if len({tuple(round(x, 6) for x in q.co) for q in v}) > 2: bm.faces.new(v)
        for i in range(len(S) - 1):
            if vac is not None and vac != (VAC[i] or VAC[i + 1]): continue
            for j in range(j1 - j0):
                cara(D[i][j], D[i + 1][j], D[i + 1][j + 1], D[i][j + 1]); cara(I[i][j], I[i][j + 1], I[i + 1][j + 1], I[i + 1][j])
            if j1 == 8: cara(D[i][-1], D[i + 1][-1], I[i + 1][-1], I[i][-1])
            if j0 == 0: cara(D[i][0], I[i][0], I[i + 1][0], D[i + 1][0])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        if not bm.faces: return bm.free()
        me = bpy.data.meshes.new('h'); bm.to_mesh(me); bm.free()
        r = cerrar(me, 'steel', col, simple=True, desgaste=False); r.set_sharp_from_angle(angle=math.radians(corte))
    tira(0, 1, 0xd9dcd7); tira(1, 2, 0xa9ada8); tira(2, 3, 0x7f8480); tira(3, 6, 0x4b504d, True, 20); tira(3, 6, 0x7f8480, False); tira(6, 8, 0x7f8480)
    # Guarda con gavilanes curvos y aro de bayoneta.
    lado('metal', FOSF, [(-.0425, .072, .02), (-.0425, .1235), (-.031, .1235), (-.031, .074, .02), (-.0375, .058, .003), (-.0455, .058, .003)], .0215, .0028)
    faja('metal', FOSF, [(-.0432, .0088), (-.0432, .0127), (-.0418, .0138), (-.0317, .0138), (-.0303, .0127), (-.0303, .0088)], (0, .1325), 22, cerrada=True)
    # Mango de arandelas de cuero prensado: oval, con panza al medio y surcos entre arandelas.
    def oval(mat, col, pts, n=20):
        me = torno_malla(pts, (0, 0), n); me.transform(Matrix.Translation((0, .094, 0)) @ Matrix.Diagonal((.82, 1.04, 1, 1))); cerrar(me, mat, col, simple=True, desgaste=False)
    radio = lambda z: .0162 + .0021 * math.sin(math.pi * min(1, max(0, (z + .03) / .108))) + .0007 * math.cos((z + .004) * 2 * math.pi / .027)
    oval('steel', ACERO, [(-.0315, .0165), (-.031, .0178), (-.0275, .0178), (-.027, .0165)])
    n = 5 if L else 11; w = .1045 / n; p = [(-.0272, .012)]
    for i in range(n):
        z = -.0272 + i * w; p += [(z + w * .5, radio(z + w * .5))] if L else [(z, radio(z) - .0012), (z + .0014, radio(z + .001)), (z + w - .0014, radio(z + w - .001))]
    oval('rubber', 0x3b291c, p + [(.0774, .012)])
    for z in () if L else (-.0177, .0678): oval('rubber', 0x16140f, [(z - .0009, .012), (z - .0009, radio(z) - .0001), (z + .0009, radio(z) - .0001), (z + .0009, .012)])
    # Pomo de acero con agujero para el fiador y tuerca.
    oval('metal', FOSF, [(.077, .0165), (.0775, .018), (.0795, .0188), (.0865, .0205), (.094, .0212), (.0985, .0202), (.1005, .0175), (.101, .012)] if not L else [(.077, .018), (.094, .0212), (.101, .015)], 22)
    torno('steel', ACERO, [(.1005, .0085), (.1045, .0085), (.106, .007)], (0, .094), 16)
    if not L: torno('metal', HOLLIN, [(.1058, .0035), (.1063, .0035)], (0, .094), 6)
    for s in (-1, 1): torno('steel', PULIDO, sorted([(s * .0155, .0042), (s * .0176, .0042), (s * .0181, .0034)]), (.094, .0905), 14, 'x')

# ---------- Granada de mano ----------
def granada():
    L = T.LITE; RX, RY = .026, .033
    nodo('body')
    # Cuerpo oval de fundición, cuadriculado por surcos. Origen en el centro del cuerpo.
    sur = (-.0185, -.0062, .0062, .0185); G = .0016
    if L: ys = [(y, 0) for y in (-.0318, -.026, -.0125, 0, .0125, .025, .031)]; nseg, ang = 12, [(2 * math.pi * i / 12, 0) for i in range(12)]
    else:
        ys = [(y, 0) for y in (-.0325, -.0312, -.0285, -.0245, -.0123, 0, .0123, .0245, .0275, .0302)]
        for g in sur: ys += [(g - G, 0), (g - .0005, 1), (g + .0005, 1), (g + G, 0)]
        ang = []
        for i in range(9):
            a = 2 * math.pi * i / 9; d = .062; p = 2 * math.pi / 9; ang += [(a, 1), (a + d, 0), (a + p / 2, 0), (a + p - d, 0)]
    ys.sort(); bm = bmesh.new(); V = []
    for y, sy in ys:
        r = RX * math.sqrt(max(0, 1 - (y / RY) ** 2)); f = min(1, max(0, (.0262 - abs(y)) / .003))
        V.append([bm.verts.new(((r - .0015 * max(sy, sa * f)) * math.cos(a), y, (r - .0015 * max(sy, sa * f)) * math.sin(a))) for a, sa in ang])
    for A, B in zip(V, V[1:]):
        for i in range(len(ang)): bm.faces.new((A[i], A[(i + 1) % len(ang)], B[(i + 1) % len(ang)], B[i]))
    bm.faces.new(V[0]); bm.faces.new(V[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('g'); bm.to_mesh(me); bm.free(); cerrar(me, 'paint', 0x4b5236, simple=True, desgaste=False)
    # Cuello con franja amarilla, rosca y cuerpo de la espoleta.
    torno('paint', AMARILLO, [(.0255, .0166), (.0268, .0161), (.0288, .0136), (.0292, .012)], (0, 0), 24, 'y')
    torno('metal', GRIS, [(.028, .0125), (.0315, .0125), (.0322, .0115), (.0335, .0115), (.0342, .0125), (.0368, .0125), (.0375, .0112), (.0385, .0098), (.046, .0098)] if not L else [(.028, .0125), (.037, .0125), (.046, .0098)], (0, 0), 20, 'y')
    # Cabeza: horquilla que sostiene la palanca y el percutor.
    frente('metal', GRIS, [(-.0102, .043, .001), (.0098, .043, .001), (.0098, .0495, .002), (.004, .0522, .002), (-.0075, .0522, .003), (-.0102, .049, .002)], -.0066, .0066, .0011, vueltas=1)
    if not L: torno('steel', ACERO, [(-.0078, .0014), (-.0073, .0021), (.0073, .0021), (.0078, .0014)], (-.0062, .0492), 10)
    nodo('lever')
    # Palanca de chapa: engancha en la cabeza y baja pegada al cuerpo, con nervio al medio.
    P = [(-.0092, .0508), (-.0068, .0534), (-.001, .0541), (.0075, .0537), (.0132, .0508), (.0166, .044), (.0195, .034), (.0238, .0235), (.0272, .0115), (.0283, .001), (.0292, -.0055)]
    frente('steel', 0x7d8178, banda(P, .0013, 2), -.0058, .0058, .0004, vueltas=1)
    if not L: frente('steel', 0x7d8178, banda([(x + .0007, y + .0002) for x, y in P[4:-1]], .0013, 2), -.0019, .0019, .0005, vueltas=1)
    nodo('ring')
    # Anilla de doble vuelta y chaveta que cruza la cabeza.
    C = (-.0215, .0462)
    cano('steel', 0xb9bcb4, [(C[0] + .011 * math.cos(t), C[1] + .011 * math.sin(t), -.0009 + .0018 * i / 20) for i, t in ((i, i * 2 * math.pi / 10 * 1.05) for i in range(21))] if not L else [(C[0] + .011 * math.cos(i * math.pi / 4), C[1] + .011 * math.sin(i * math.pi / 4), 0) for i in range(9)], .00095, 6, 2)
    e = (-.0112, .0462)
    cano('steel', 0xc9ccc4, [(.0118, e[1], .0006), (-.0075, e[1], .0006), (-.0092, e[1], .0024), (-.0118, e[1], .0028), (-.0137, e[1], 0), (-.0118, e[1], -.0028), (-.0092, e[1], -.0024), (-.0075, e[1], -.0006), (.0112, e[1], -.0006), (.0126, e[1] - .0012, -.0028)] if not L else [(.0118, e[1], 0), (-.0125, e[1], 0)], .0008, 6, 2)

# ---------- Cohete de recarga ----------
def cohete():
    L = T.LITE; c = (0, 0); nodo('body')
    # Ojiva de carga hueca con espoleta de punta.
    torno('metal', 0x5c6058, [(-.1, .028), (-.113, .033), (-.126, .0405), (-.13, .042), (-.27, .042), (-.2725, .0411), (-.275, .042)] + ojiva(-.29, -.428, .0408, .0118, 7) if not L else [(-.1, .028), (-.128, .042), (-.284, .042)] + ojiva(-.29, -.428, .0408, .0118), c, 26)
    torno('steel', LATON, [(-.4265, .0125), (-.4285, .013), (-.4325, .013), (-.434, .0112), (-.4395, .0098), (-.448, .0075), (-.4525, .0045), (-.454, .0015)] if not L else [(-.4265, .0128), (-.434, .0112), (-.447, .008), (-.454, .002)], c, 16)
    faja('paint', AMARILLO, [(-.234, .041), (-.234, .0424), (-.247, .0424), (-.247, .041)], c, 26)
    letrero(0xc7c19c, 'HEAT 90', -.18, 150, .012, .0424, c); letrero(0xc7c19c, 'HEAT 90', -.18, 30, .012, .0424, c, False)
    # Motor: tubo oliva que ensancha apenas hacia atrás, con uniones y franja.
    torno('paint', 0x4f5638, [(-.112, .0295), (-.09, .0302), (.246, .0356), (.25, .0345)], c, 26)
    faja('steel', ACERO, [(-.0915, .0295), (-.0905, .0322), (-.0835, .0322), (-.0825, .0295)], c, 26)
    faja('paint', AMARILLO, [(-.035, .0305), (-.035, .0318), (-.065, .0312), (-.065, .03)], c, 26)
    faja('steel', ACERO, [(.129, .033), (.13, .0355), (.137, .0357), (.138, .033)], c, 26)
    letrero(0xc7c19c, 'MOTOR COHETE', .045, 150, .0065, .0331, c)
    # Tobera con la garganta negra.
    torno('steel', 0x57524a, [(.244, .0335), (.251, .033), (.256, .026), (.264, .0215), (.274, .0205), (.293, .0238), (.295, .0232), (.294, .0215), (.276, .014), (.272, .012)], c, 22)
    torno('metal', HOLLIN, [(.268, .001), (.268, .0155), (.2765, .0155), (.2765, .001)], c, 16)
    # Cuatro aletas en flecha con el borde afilado, cada una con su bisagra.
    for i in range(4):
        g = Matrix.Rotation(i * math.pi / 2, 4, 'Z')
        cerrar(malla(redondear([(.163, .03), (.195, .0725, .004), (.2, .075, .003), (.252, .075, .003), (.255, .072, .002), (.249, .03)]), -.0019, .0019, 'x'), 'paint', 0x474e33, .0012, giro=g, vueltas=1)
        if not L: cerrar(malla(redondear([(.158, .031), (.16, .0385, .002), (.243, .0405, .002), (.246, .031)]), -.0046, .0046, 'x'), 'metal', FOSF, .0014, giro=g, vueltas=1)
        for z in () if L else (.172, .232): cerrar(torno_malla([(-.0062, .0014), (-.0057, .002), (.0057, .002), (.0062, .0014)], (.0372, z), 6, 'x'), 'steel', PULIDO, simple=True, desgaste=False, giro=g)

MODELOS = [('6', lanzador), ('5', cuchillo), ('nade', granada), ('rocket', cohete)]

# ---------- Fotos de control ----------
def revisar(nombre):
    """Avisa de piezas sueltas (sin contacto con otra) y de mallas con bordes abiertos o dadas vuelta."""
    from mathutils.bvhtree import BVHTree
    A = []
    for i, (n, m, c, me, _) in enumerate(T.PIECES):
        bm = bmesh.new(); bm.from_mesh(me); ab = sum(1 for e in bm.edges if not e.is_manifold); vol = bm.calc_volume(signed=True); A.append((n, m, BVHTree.FromBMesh(bm)))
        lim = [round(f(v.co[k] for v in bm.verts), 4) for k in range(3) for f in (min, max)]; bm.free()
        if ab or vol <= 0: print('  ', nombre, i, n, m, hex(c), 'bordes abiertos', ab, 'volumen %.2e' % vol, lim)
        if not len(me.polygons): print('  ', nombre, i, 'VACÍA')
    if '--piezas' in sys.argv and not T.LITE:
        for i, (n, m, c, me, _) in enumerate(T.PIECES): me.calc_loop_triangles(); print('    ', i, n, m, hex(c), len(me.loop_triangles))
    padre = list(range(len(A)))
    def raiz(i):
        while padre[i] != i: i = padre[i]
        return i
    for i in range(len(A)):
        for j in range(i):
            if A[i][2].overlap(A[j][2]): padre[raiz(i)] = raiz(j)
    g = {}
    for i in range(len(A)): g.setdefault(raiz(i), []).append(i)
    print('  ', nombre, 'grupos de contacto:', [v if len(v) < 12 else len(v) for v in g.values()])
def magenta(ruta):
    from PIL import Image
    import numpy as np
    a = np.asarray(Image.open(ruta).convert('RGB')).astype(int); q = np.argwhere((a[..., 0] > 190) & (a[..., 1] < 90) & (a[..., 2] > 190))
    if len(q): print('   MAGENTA', ruta, len(q), 'px, centro', q.mean(0).round(), flush=True)
def foto(ruta, desde, a, escala, res=(1000, 560)):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 10; s.cycles.use_denoising = False; s.cycles.max_bounces = 3
    s.render.resolution_x, s.render.resolution_y = res; s.view_settings.view_transform = 'Standard'
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = escala; cam.clip_start = .001; o = bpy.data.objects.new('c', cam); s.collection.objects.link(o); s.camera = o
    D = Vector(desde).normalized(); a = Vector(a); x = (Vector((0, 1, 0)) if abs(D.y) < .95 else Vector((0, 0, -1))).cross(D).normalized(); y = D.cross(x)
    o.matrix_world = Matrix.Translation(a + D * 2) @ Matrix((x, y, D)).transposed().to_4x4()
    for v, e, t in ((x * -.6 + y + D * .7, 3.2, .5), (x + y * .25 + D * .5, 1.3, .3)):
        l = bpy.data.lights.new('l', 'SUN'); l.energy = e; l.angle = t; q = bpy.data.objects.new('l', l); s.collection.objects.link(q); q.rotation_mode = 'QUATERNION'; q.rotation_quaternion = v.to_track_quat('Z', 'Y')
    w = s.world or bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .6, .66, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
    s.render.filepath = ruta; bpy.ops.render.render(write_still=True); magenta(ruta)
    for q in [q for q in s.collection.objects if q.type in ('CAMERA', 'LIGHT')]: bpy.data.objects.remove(q)
def pintar():
    """Pone las piezas en escena con su color; las caras vistas de atrás salen en magenta."""
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    hecho = {}
    def mat(m, col, claro):
        k = (m, col, claro)
        if k in hecho: return hecho[k]
        h = bpy.data.materials.new('m'); h.use_nodes = True; N, E = h.node_tree.nodes, h.node_tree.links; p = N['Principled BSDF']
        rgb = [min(1, ((col >> d) & 255) / 255 * (1.55 if claro else 1)) for d in (16, 8, 0)]
        p.inputs['Base Color'].default_value = (*[v ** 2.2 for v in rgb], 1); p.inputs['Metallic'].default_value = {'metal': .45, 'steel': .75}.get(m, 0)
        p.inputs['Roughness'].default_value = {'metal': .5, 'steel': .36, 'polymer': .6, 'paint': .65}.get(m, .85)
        e = N.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 0, 1, 1); g = N.new('ShaderNodeNewGeometry'); x = N.new('ShaderNodeMixShader')
        E.new(g.outputs['Backfacing'], x.inputs[0]); E.new(p.outputs[0], x.inputs[1]); E.new(e.outputs[0], x.inputs[2]); E.new(x.outputs[0], N['Material Output'].inputs[0])
        hecho[k] = h; return h
    for n, m, c, me, d in T.PIECES:
        me.materials.clear(); me.materials.append(mat(m, c, False)); me.materials.append(mat(m, c, d)); objeto(me)
VISTAS = {
    '6': [('izq', (-1, .12, 0), (0, .1, -.05), 1.2), ('der', (1, .12, 0), (0, .1, -.05), 1.2), ('atras', (-.55, .5, 1), (-.02, .11, .1), .75), ('frente', (-.6, .3, -1), (-.02, .1, -.3), .6), ('gatillo', (-1, .1, .35), (0, .08, -.05), .36), ('mira', (0, .03, 1), (-.03, .12, 0), .36), ('abajo', (.5, -1, .3), (0, .1, 0), .75)],
    '5': [('izq', (-1, .1, 0), (0, .1, -.1), .46), ('der', (1, .5, .5), (0, .1, -.1), .42), ('abajo', (-.5, -1, -.2), (0, .1, -.1), .46), ('mango', (-1, .4, .8), (0, .1, .02), .2), ('punta', (-1, .3, -.6), (0, .1, -.22), .2)],
    'nade': [('frente', (0, .15, 1), (0, .01, 0), .17), ('atras', (.7, .5, -1), (0, .01, 0), .17), ('arriba', (-.7, 1, .8), (0, .02, 0), .15), ('lado', (1, .1, .15), (0, .01, 0), .17)],
    'rocket': [('izq', (-1, .15, 0), (0, 0, -.08), .82), ('atras', (-.6, .5, 1), (0, 0, .1), .4), ('frente', (-.7, .4, -1), (0, 0, -.2), .5)]}
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    D = '/tmp/equipo'; os.makedirs(D, exist_ok=True); solo = [a for a in sys.argv[1:] if a[0] != '-']
    for nombre, f in MODELOS:
        if solo and nombre not in solo: continue
        for lite in (False, True):
            T.LITE = lite; f(); revisar(nombre + '-' * lite)
            if '--sin' not in sys.argv:
                pintar()
                for v, desde, a, e in VISTAS[nombre][:2 if lite else None]:
                    foto(f'{D}/{nombre}{"_lite" if lite else ""}_{v}.png', desde, a, e)
            tabla = []; n = exportar(bytearray(), tabla, nombre); print(nombre + '-' * lite, 'triángulos:', n, {f'{r[1]}/{r[2]}': r[6] // 3 for r in tabla}, flush=True)
