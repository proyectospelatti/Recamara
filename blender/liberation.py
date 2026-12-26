# Objetos del modo Liberation, modelados en Blender.
#   python blender/liberation.py [grupo|objeto…]     grupos: base costa ciudad campo obras
# Escribe src/liberation/<grupo>.bin y el catálogo src/props-liberation.js (medidas, choques, costos).
# Cada objeto sale en tres niveles: de cerca, liviano (T.LITE) y de lejos (NIV == 2: se quedan las
# piezas más grandes hasta llenar el cupo de triángulos). Origen: el piso, al centro; frente hacia -z.
import os, sys, json, math, struct, zlib, time, contextlib
AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
import bpy, bmesh, numpy as np
import taller as T
from taller import *
from mathutils.bvhtree import BVHTree
from liberation_calcos import CELDAS
pi, cos, sin = math.pi, math.cos, math.sin
# Terminaciones: el número es el que lee el material (src/props-liberation-mallas.js).
MAT = {n: i for i, n in enumerate('paint wood cloth clay rust steel leaf glow burnt hormigon vidrio goma plastico saco calco calado corteza paja revoque roca teja oxida lona piedra auto'.split())}
MAT.update(metal=0, polymer=12, rubber=11)
TINTE = 32                                       # se suma cuando la copia puede pintar la pieza
class E: niv = 0; paso = 0; clave = False; R = None; cols = None; puntos = None; tinte = False
def niv(): return E.niv
def an(r=1.): return float(E.R.uniform(-r, r))
def az(a, b): return float(E.R.uniform(a, b))
def paso():
    """Corta el armado: lo que sigue aparece después (obras que crecen pieza por pieza)."""
    E.paso += 1
def uno(l): return l[int(E.R.integers(len(l)))]

# ---------- Cierre rápido de piezas (reemplaza al del taller, que carga la escena entera) ----------
def _bisel(me, w, vueltas, angulo):
    bm = bmesh.new(); bm.from_mesh(me); bm.normal_update(); lim = math.radians(angulo)
    ed = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > lim]
    if ed: bmesh.ops.bevel(bm, geom=ed, offset=w, offset_type='OFFSET', segments=vueltas, profile=.5, affect='EDGES', clamp_overlap=True, material=1, loop_slide=True)
    bm.to_mesh(me); bm.free()
def cerrar(me, mat, col, bisel=0, cortes=(), vueltas=1, angulo=38, giro=None, desgaste=True, simple=False, uv=False, liso=None):
    if not isinstance(me, bpy.types.Mesh): raise TypeError
    cortes = [c for c in cortes if c is not None]; bisel = 0 if T.LITE else bisel
    if cortes:
        o = objeto(me); cos_ = []
        for c in cortes: co = objeto(c); cos_.append(co); m = o.modifiers.new('c', 'BOOLEAN'); m.object = co; m.solver = 'EXACT'; m.operation = 'DIFFERENCE'
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
        for q in cos_ + [o]: bpy.data.objects.remove(q)
    bm = bmesh.new(); bm.from_mesh(me)
    if all(e.is_manifold for e in bm.edges) and bm.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(me)   # dada vuelta
    bm.free()
    if bisel:
        me.materials.clear(); me.materials.append(None); me.materials.append(None); _bisel(me, bisel, vueltas, angulo)
    if giro is not None: me.transform(giro)
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(liso or (34 if T.LITE else 50)))
    if bisel:
        q = objeto(me); w = q.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60
        dg = bpy.context.evaluated_depsgraph_get(); r = bpy.data.meshes.new_from_object(q.evaluated_get(dg), depsgraph=dg); bpy.data.objects.remove(q); me = r
    T.PIECES.append((E.tinte + 2 * E.clave + 4 * E.paso, mat, col, me, bool(bisel) and desgaste)); return me
T.cerrar = cerrar
import campo
campo.cerrar = cerrar
from campo import libre, piedra
def tela(mat, col, f, nu, nv, **k):
    """Superficie (u, v en 0..1) -> punto. En el nivel lejano, casi plana."""
    if E.niv == 2: V = [f(i / a, j / b) for a, b in ((min(3, math.ceil(nu / 8)), min(2, math.ceil(nv / 5))),) for i in range(a + 1) for j in range(b + 1)]; nu, nv = min(3, math.ceil(nu / 8)), min(2, math.ceil(nv / 5))
    else:
        if E.niv: nu, nv = max(2, nu // 3), max(2, nv // 3)
        V = [f(i / nu, j / nv) for i in range(nu + 1) for j in range(nv + 1)]
    F = [(i * (nv + 1) + j, i * (nv + 1) + j + 1, (i + 1) * (nv + 1) + j + 1, (i + 1) * (nv + 1) + j) for i in range(nu) for j in range(nv)]
    me = bpy.data.meshes.new('t'); me.from_pydata([tuple(v) for v in V], [], F); me.update(); return cerrar(me, mat, col, desgaste=False, **k)

# ---------- Grupos de piezas ----------
@contextlib.contextmanager
def en(x=0, y=0, z=0, rx=0, ry=0, rz=0, esc=None, M=None):
    """Todo lo que se arma adentro queda corrido y girado."""
    i = len(T.PIECES); yield
    m = M or (Matrix.Translation((x, y, z)) @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z'))
    if esc is not None: m = m @ Matrix.Diagonal((*((esc,) * 3 if isinstance(esc, (int, float)) else esc), 1))
    for p in T.PIECES[i:]: p[3].transform(m)
def marca(): return len(T.PIECES)
def copiar(i, *Ms, hasta=None):
    """Repite las piezas armadas desde la marca i con cada matriz."""
    orig = T.PIECES[i:hasta]
    for M in Ms:
        for t, m, c, me, d in orig: q = me.copy(); q.transform(M); T.PIECES.append((t, m, c, q, d))
def mov(x=0, y=0, z=0, ry=0, rx=0, rz=0): return Matrix.Translation((x, y, z)) @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z')
@contextlib.contextmanager
def tinte():
    E.tinte = True; yield; E.tinte = False

@contextlib.contextmanager
def clave():
    """Piezas que dan la silueta: en el nivel lejano se quedan aunque sean chicas."""
    a, E.clave = E.clave, True; yield; E.clave = a

# ---------- Piezas ----------
def caja(mat, col, c, t, giro=(0, 0, 0), b=.01, desgaste=True, vueltas=1):
    x, y, z = (v / 2 for v in t); me = malla([Vector((-z, -y)), Vector((z, -y)), Vector((z, y)), Vector((-z, y))], -x, x, 'x')
    return cerrar(me, mat, col, min(b, .4 * min(t)), vueltas=vueltas, giro=mov(*c, ry=giro[1], rx=giro[0], rz=giro[2]), desgaste=desgaste)
def barra(mat, col, a, b, r, n=8, r1=None, tapas=True):
    """Caño recto de a hasta b."""
    a, b = Vector(a), Vector(b); d = b - a; L = d.length; n = max(3, round(n * .55)) if E.niv == 1 else 3 if E.niv == 2 else n; r1 = r if r1 is None else r1
    V = [(r * cos(2 * pi * i / n), r * sin(2 * pi * i / n), 0) for i in range(n)] + [(r1 * cos(2 * pi * i / n), r1 * sin(2 * pi * i / n), L) for i in range(n)]
    F = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + ([tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] if tapas else [])
    me = bpy.data.meshes.new('b'); me.from_pydata(V, [], F); me.update()
    return cerrar(me, mat, col, giro=Matrix.Translation(a) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(), desgaste=False)
def perfil_barra(mat, col, a, b, w, h, giro=0):
    """Perfil rectangular de a hasta b."""
    a, b = Vector(a), Vector(b); d = b - a; L = d.length
    V = [(x * w / 2, y * h / 2, z) for z in (0, L) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; F = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(3, 2, 1, 0), (4, 5, 6, 7)] if E.niv < 2 else [])
    me = bpy.data.meshes.new('b'); me.from_pydata(V, [], F); me.update(); q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    return cerrar(me, mat, col, giro=Matrix.Translation(a) @ q @ Matrix.Rotation(giro, 4, 'Z'), desgaste=False)
def con_uv(cel, V, F, UV, mat):
    cx, cy, cw, ch = CELDAS[cel]; m = 1.2 / 1024; u0, v0, uw, vh = cx / 16 + m, cy / 16 + m, cw / 16 - 2 * m, ch / 16 - 2 * m
    me = bpy.data.meshes.new('d'); me.from_pydata([tuple(v) for v in V], [], F); me.update(); l = me.uv_layers.new(name='c')
    for p in me.polygons:
        for li in p.loop_indices: u, v = UV[me.loops[li].vertex_index]; l.data[li].uv = (u0 + uw * u, v0 + vh * v)
    t, E.tinte = E.tinte, False; me = cerrar(me, mat, 0xffffff, desgaste=False); E.tinte = t; return me
def calco(cel, c, w, h, ry=0, rx=0, rz=0, mat='calco', corte=None):
    """Lámina plana que mira hacia -z (ry la gira). corte: parte de la celda (u0, v0, u1, v1)."""
    u0, v0, u1, v1 = corte or (0, 0, 1, 1); M = mov(*c, ry=ry, rx=rx, rz=rz)
    V = [M @ Vector(p) for p in ((w / 2, h / 2, 0), (-w / 2, h / 2, 0), (-w / 2, -h / 2, 0), (w / 2, -h / 2, 0))]
    return con_uv(cel, V, [(0, 3, 2, 1)], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], mat)
def paño(cel, f, nu, nv, mat='calado', ru=1, rv=1):
    """Superficie (u, v) -> punto con el dibujo de la celda, repetido ru por rv veces."""
    if E.niv: nu, nv = max(ru, nu // (2 if E.niv == 1 else 4)), max(rv, nv // (2 if E.niv == 1 else 4))
    nu, nv = max(1, round(nu / ru)), max(1, round(nv / rv)); V, F, UV = [], [], []
    for a in range(ru):
        for b in range(rv):
            k = len(V)
            for i in range(nu + 1):
                for j in range(nv + 1): V.append(f((a + i / nu) / ru, (b + j / nv) / rv)); UV.append((i / nu, j / nv))
            F += [(k + i * (nv + 1) + j, k + i * (nv + 1) + j + 1, k + (i + 1) * (nv + 1) + j + 1, k + (i + 1) * (nv + 1) + j) for i in range(nu) for j in range(nv)]
    return con_uv(cel, V, F, UV, mat)
def ondulada(mat, col, L, H, paso=.076, prof=.018, M=None, trapecio=False, gruesa=0):
    """Chapa ondulada (o nervada) en el plano xy, centrada en x, desde y=0; ondas a lo largo de x."""
    n = max(1, round(L / paso)) if E.niv == 0 or (E.niv == 1 and trapecio) else 0
    if n == 0: X = [(-L / 2, 0), (L / 2, 0)]
    elif trapecio and E.niv: X = [(-L / 2 + i * L / n / 2, prof if i % 2 == 0 else 0) for i in range(2 * n + 1)]
    elif trapecio: X = [(-L / 2 + (i + q) * L / n, z) for i in range(n) for q, z in ((0, prof), (.3, prof), (.5, 0), (.8, 0))] + [(L / 2, prof)]
    else: X = [(-L / 2 + i * L / (n * 4), prof / 2 * sin(i * pi / 2)) for i in range(n * 4 + 1)]
    V = [(x, y, z) for x, z in X for y in (0, H)]; F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(X) - 1)]
    me = bpy.data.meshes.new('o'); me.from_pydata(V, [], F); me.update(); return cerrar(me, mat, col, giro=M, desgaste=False, liso=30 if trapecio else 80)
def rueda(r, w, x, y, z, llanta=0x8a8d88, tacos=0, bulones=5, mat='paint'):
    """Rueda con cubierta de hombros redondos, llanta hundida y bulones. Eje x."""
    if E.niv == 2:
        with clave(): torno('goma', 0x35342f, [(x - w / 2, r), (x + w / 2, r)], (y, z), 6, 'x')
        return
    h = w / 2; s = 1 if x >= 0 else -1; P = [(-h * .7, r * .62), (-h, r * .74), (-h * .96, r * .9), (-h * .7, r * .985), (0, r), (h * .7, r * .985), (h * .96, r * .9), (h, r * .74), (h * .7, r * .62)]
    if T.LITE: P = [P[0], P[2], P[3], P[5], P[6], P[8]]
    torno('goma', 0x2b2a28, [(x + a, b) for a, b in P], (y, z), 18 if E.niv < 2 else 8, 'x')
    D = [(h * .72, r * .62), (h * .78, r * .56), (h * .4, r * .5), (h * .3, r * .3), (h * .62, r * .24), (h * .66, r * .1)]
    torno(mat, llanta, sorted([(x + s * a, b) for a, b in (D if not T.LITE else [D[0], D[2]])] + [(x - s * h * .6, r * .6)]), (y, z), 14, 'x')
    if E.niv == 0:
        for i in range(bulones): a = 2 * pi * i / bulones; barra('steel', 0x55534e, (x + s * h * .3, y + r * .38 * cos(a), z + r * .38 * sin(a)), (x + s * h * .52, y + r * .38 * cos(a), z + r * .38 * sin(a)), .013 * r / .33, 5)
        for i in range(tacos):
            a = 2 * pi * i / tacos
            for q in (-1, 1): caja('goma', 0x2b2a28, (x + q * h * .45, y + (r + .004) * cos(a + q * .1), z + (r + .004) * sin(a + q * .1)), (h * .8, .03, .06), (a + q * .1, 0, 0), 0)
def bulones(col, pts, r=.012, e=.012, eje='z'):
    if E.niv: return
    d = {'x': Vector((e, 0, 0)), 'y': Vector((0, e, 0)), 'z': Vector((0, 0, e))}[eje]
    for p in pts: barra('steel', col, Vector(p) - d, Vector(p) + d, r, 6)

# ---------- Choques y catálogo ----------
PROPS = {}
def prop(grupo, titulo, cat, costo=0, vida=0, pen=False, mat='metal', lejos=140, medio=0, nota='', color=None):
    """cat: categoría. costo: suministros para construirlo en una base (0 = no se construye).
    vida: daño que aguanta antes de romperse (0 = indestructible). pen: lo atraviesan las balas."""
    def d(f): PROPS[f.__name__] = dict(f=f, grupo=grupo, titulo=titulo, cat=cat, costo=costo, vida=vida, pen=pen, mat=mat, lejos=lejos, medio=medio, nota=nota, color=color); return f
    return d
def c_caja(c, t, giro=0, mat=None, pen=None):
    if E.niv == 0: q = dict(t='caja', c=[round(v, 3) for v in c], m=[round(v, 3) for v in t]); q.update({'giro': round(giro, 4)} if giro else {}); q.update({'mat': mat} if mat else {}); q.update({'pen': pen} if pen is not None else {}); E.cols.append(q)
def c_cil(c, r, h, mat=None, pen=None):
    """c: centro de la base."""
    if E.niv == 0: q = dict(t='cil', c=[round(v, 3) for v in c], r=round(r, 3), h=round(h, 3)); q.update({'mat': mat} if mat else {}); q.update({'pen': pen} if pen is not None else {}); E.cols.append(q)

def punto(nombre, x, y, z, giro=0):
    """Lugar útil del objeto: escalera, arma, luz, eje de giro, carga…"""
    if E.niv == 0: E.puntos.setdefault(nombre, []).append([round(x, 3), round(y, 3), round(z, 3), round(giro, 3)])

# ---------- Nivel lejano ----------
def tris(me): return sum(len(p.vertices) - 2 for p in me.polygons)
def decimar(me, cupo):
    n = tris(me)
    if n <= cupo: return me
    o = objeto(me); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = max(.02, cupo / n); m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get(); r = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); bpy.data.objects.remove(o)
    r.shade_smooth(); r.set_sharp_from_angle(angle=math.radians(50)); return r
def aligerar(cupo):
    """Deja las piezas de más superficie hasta llenar el cupo; a la que se pasa, la simplifica."""
    L = []
    for p in T.PIECES:
        a = sum(q.area for q in p[3].polygons); L.append((a * (1.6 if p[1] in ('calco', 'calado') else 1) + 1e4 * bool(p[0] & 2), tris(p[3]), p))
    if sum(n for _, n, _ in L) <= cupo: return
    tot = sum(a % 1e4 for a, _, _ in L); L.sort(key=lambda q: -q[0]); out, left = [], cupo
    for a, n, p in L:
        if left < 2 or a < tot * .004: break
        mio = max(12, int(cupo * (a % 1e4) / tot * 1.5)); mio = min(mio, left)
        if n > mio and p[1] in ('calco', 'calado') : 
            if n > left: continue
            me = p[3]
        else: me = decimar(p[3], mio)
        k = tris(me)
        if k == 0 or k > left + 8: continue
        out.append(p[:3] + (me, p[4])); left -= k
    T.PIECES[:] = out
def justos(diag, niv):
    """La regla del juego (src/lod.js): cuántos triángulos le tocan a un objeto según su tamaño, de cerca y a media distancia."""
    return min(9000, max(1800, 1900 * diag)) if niv == 0 else min(2200, max(260, 260 * diag))
def repartir(cupo):
    """Si el objeto se pasa, cada pieza cede en la misma proporción; las que ya son mínimas quedan como están."""
    N = [tris(p[3]) for p in T.PIECES]; piso = [min(n, 12 if p[1] != 'calco' else n) for n, p in zip(N, T.PIECES)]
    if sum(N) <= cupo * 1.05: return
    lo, hi = .02, 1.
    for _ in range(24):
        r = (lo + hi) / 2; lo, hi = (r, hi) if sum(max(q, int(n * r)) for n, q in zip(N, piso)) <= cupo else (lo, r)
    T.PIECES[:] = [p if n <= q else p[:3] + (decimar(p[3], max(q, int(n * lo))), p[4]) for p, n, q in zip(T.PIECES, N, piso)]
def aligerar_medio(diag):
    """En el nivel liviano se van las piezas que a esa distancia no se ven."""
    def dim(me):
        v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v); return float(np.sort(np.ptp(v.reshape(-1, 3), 0))[-1])
    T.PIECES[:] = [p for p in T.PIECES if p[0] & 2 or dim(p[3]) > diag * .035]

# ---------- Exportar ----------
def exportar(buf, nombre):
    """Una malla con dos tramos: lo macizo y, al final, lo calado (redes, esténciles). Con sombra propia."""
    VV, TT, NN, CC, KK, GG, DD, off, solid, ct = [], [], [], [], [], [], [], 0, [], []
    piezas = sorted(T.PIECES, key=lambda p: (p[1] == 'calado', p[0] >> 2)); npa = max((p[0] >> 2 for p in piezas), default=0) + 1; corte = [[0] * npa, [0] * npa]
    for tin, mat, col, me, d in piezas:
        kind = MAT[mat[:5] if mat == 'clotht' else mat] + (TINTE if tin & 1 or mat == 'clotht' else 0); me.calc_loop_triangles(); n = len(me.vertices); k = len(me.loop_triangles)
        if not k: continue
        v = np.empty(n * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); t = np.empty(k * 3, int); me.loop_triangles.foreach_get('vertices', t); l = np.empty(k * 3, int); me.loop_triangles.foreach_get('loops', l)
        nn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nn); nn = nn.reshape(-1, 3)[l]
        c = np.array([(col >> 16) & 255, (col >> 8) & 255, col & 255], float); cc = np.repeat(c[None], k * 3, 0)
        if d:
            # Cantos gastados: la pintura salta y aclara en los filos.
            m = np.empty(k, int); me.loop_triangles.foreach_get('material_index', m); cc[np.repeat(m == 1, 3)] = np.minimum(255, c * 1.28 + 14)
        if me.uv_layers and mat in ('calco', 'calado'):
            u = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 2)[l]; g = np.concatenate([u, np.zeros((len(u), 1))], 1) * 32767
        else:
            w, u = np.linalg.eigh(np.cov((v - v.mean(0)).T) if n > 2 else np.eye(3))
            if w[1] > w[2] * .55: u[:, 2] = np.eye(3)[int(np.argmax(np.ptp(v, 0)))]   # casi cuadrada: la veta va con el lado más largo
            g = np.repeat(np.round(u[:, 2] * 127)[None] * 258, k * 3, 0)
        VV.append(v); TT.append(t + off); NN.append(nn); CC.append(cc); KK.append(np.full(k * 3, kind)); GG.append(g); off += n
        # Chapas y telas abiertas se ven de los dos lados: vale el lado menos tapado.
        ab = len(me.edges) * 2 > sum(len(q.vertices) for q in me.polygons); DD.append(np.full(k * 3, ab))
        (ct if mat == 'calado' else solid).append(k); corte[mat == 'calado'][tin >> 2] += k * 3
    V, F, Nn = np.concatenate(VV), np.concatenate(TT), np.concatenate(NN); C, K, G, Da = np.concatenate(CC), np.concatenate(KK), np.concatenate(GG), np.concatenate(DD); ns = sum(solid) * 3
    bvh = BVHTree.FromPolygons(V.tolist(), (F[:ns] if ns else F).reshape(-1, 3).tolist()); r = np.random.default_rng(3); D = r.normal(size=((20, 10, 8)[E.niv], 3)); D /= np.linalg.norm(D, axis=1, keepdims=True)
    ALC = min(1.4, .25 * float(np.ptp(V, 0).max())); ao = np.empty(len(F)); cache = {}
    for k, i in enumerate(F):
        n = Nn[k]; key = (int(i), *np.round(n * 4).astype(int).tolist()); s = cache.get(key)
        if s is None:
            s = 0.
            for m in (n, -n) if Da[k] else (n,):
                p = V[i]; d = D + m * 1.05; d /= np.linalg.norm(d, axis=1, keepdims=True); o = Vector((p + m * .006).tolist()); t = 0.
                for q in d:
                    h = bvh.ray_cast(o, Vector(q.tolist()), ALC)[3]
                    if h is not None: t += 1 - h / ALC
                    elif q[1] < -.05 and p[1] / -q[1] < ALC: t += .5 * (1 - max(0, p[1]) / -q[1] / ALC)
                s = max(s, 1 - t / len(D))
            cache[key] = s
        ao[k] = s
    lo, hi = V.min(0), V.max(0); esc = max(1e-3, float(np.abs(V).max())) / 32700
    A = np.concatenate([np.round(V[F] / esc), np.round(Nn * 127), np.round(np.clip(ao, 0, 1) * 63)[:, None] * 4, np.round(C), K[:, None], np.round(G)], 1).astype(int)
    U, inv = np.unique(A, axis=0, return_inverse=True); inv = inv.reshape(-1)
    # Orden de aparición: comprime mejor y es más amable con la placa de video.
    pri = np.full(len(U), len(inv)); np.minimum.at(pri, inv, np.arange(len(inv))); orden = np.argsort(pri); rk = np.empty(len(U), int); rk[orden] = np.arange(len(U)); U = U[orden]; I = rk[inv]; assert len(U) < 65536, nombre
    while len(buf) % 4: buf.append(0)
    a = len(buf); buf.extend(U[:, :3].astype('<i2').tobytes())
    if len(buf) % 4: buf.extend(b'\0\0')
    buf.extend(U[:, 11:14].astype('<i2').tobytes()); buf.extend(U[:, 3:6].astype('i1').tobytes()); buf.extend(U[:, 6:11].astype('u1').tobytes())
    while len(buf) % 4: buf.append(0)
    b = len(buf); buf.extend(I.astype('<u2').tobytes())
    return [round(esc * 1e6, 4), a, len(U), b, ns, len(I) - ns] + ([[int(v) for v in np.cumsum(c)] for c in corte] if npa > 1 else []), [[round(float(x), 3) for x in lo], [round(float(x), 3) for x in hi]]
def limpiar():
    T.PIECES.clear()
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)
def armar(n, buf):
    p = PROPS[n]; fila, caja_ = [], None; E.cols = []; E.puntos = {}
    for k in range(3):
        E.niv = k; T.LITE = k > 0; E.R = campo.R = np.random.default_rng(zlib.crc32(n.encode())); E.tinte = False; E.clave = False; E.paso = 0; limpiar(); T.NODE = 'm'; p['f']()
        if k == 2: aligerar(p['lejos'])
        elif k == 1 and caja_: aligerar_medio(math.dist(*caja_))
        caja_ = caja_ or exportar(bytearray(), n)[1]   # las medidas salen del modelo entero: con ellas se ubica en el mapa y se choca
        if k < 2: repartir(justos(math.dist(*caja_), k))
        r, _ = exportar(buf, n); fila.append(r)
    limpiar(); return fila, caja_, E.cols

GRUPOS = ('base', 'costa', 'ciudad', 'campo', 'obras')
SAL = os.path.join(AQUI, '..', 'src', 'liberation')
def principal():
    import importlib
    for g in GRUPOS:
        if os.path.exists(os.path.join(AQUI, f'liberation_{g}.py')): importlib.import_module(f'liberation_{g}')
    pedidos = sys.argv[1:] or list(GRUPOS); suelto = [a for a in pedidos if a not in GRUPOS]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if suelto:   # para mirar objetos sueltos sin rehacer el grupo
        buf, tabla = bytearray(), {}
        for n in suelto: tabla[n] = armar(n, buf)[0]; print(n, [(r[4] + r[5]) // 3 for r in tabla[n]], flush=True)
        escribir(os.path.join(SAL, 'prueba.bin'), tabla, buf); return
    datos = os.path.join(AQUI, 'liberation_medidas.json'); med = json.load(open(datos)) if os.path.exists(datos) else {}
    for g in [x for x in GRUPOS if x in pedidos]:
        buf, tabla, t0 = bytearray(), {}, time.time()
        for n, p in PROPS.items():
            if p['grupo'] != g: continue
            fila, bb, cols = armar(n, buf); tabla[n] = fila; med[n] = dict(**({'pasos': len(fila[0][6])} if len(fila[0]) > 6 else {}), tris=[(r[4] + r[5]) // 3 for r in fila], caja=bb, cols=cols, puntos=E.puntos); print(n, med[n]['tris'], [round(b - a, 2) for a, b in zip(*bb)], flush=True)
        f = os.path.join(SAL, g + '.bin'); escribir(f, tabla, buf); print(g, os.path.getsize(f) // 1024, 'kB', round(time.time() - t0), 's')
    med = {n: med[n] for n in PROPS if n in med}; json.dump(med, open(datos, 'w'), separators=(',', ':')); catalogo(med)
def escribir(f, tabla, buf):
    cab = json.dumps(tabla, separators=(',', ':')).encode(); cab += b' ' * (-len(cab) % 4); os.makedirs(SAL, exist_ok=True); open(f, 'wb').write(zlib.compress(struct.pack('<I', len(cab)) + cab + bytes(buf), 9))
def catalogo(med):
    L = ['// Catálogo de objetos del modo Liberation. Lo escribe blender/liberation.py: para cambiar algo, tocar los',
         '// blender/liberation_*.py y volver a correrlo. Son solo datos: sirve igual en el servidor y en el cliente.',
         '//   archivo: src/liberation/<grupo>.bin. medidas: ancho (x), alto (y), largo (z) en metros. caja: esquinas mínima y máxima.',
         '//   col: choques en coordenadas del objeto (origen en el piso, frente hacia -z). caja: c centro, m medidas, giro en y;',
         '//        cil: cilindro parado, c centro de la base. mat y pen pisan los del objeto para esa forma.',
         '//   pen: lo atraviesan las balas. vida: daño que aguanta (0 = no se rompe). base: se puede construir. costo: en suministros.',
         '//   puntos: lugares útiles [x, y, z, giro] (escalera, arma, luz, eje, entrada). colores: tonos posibles de la pieza que se tiñe.',
         '//   lod: hasta cuántos metros se usa el nivel 0, el 1 y el 2; más allá no hace falta dibujarlo. tris: de cada nivel.',
         '//   pasos: en cuántos pasos se arma (las obras aparecen pieza por pieza; dónde corta cada uno viaja en el .bin).',
         "export const GRUPOS = ['base', 'costa', 'ciudad', 'campo', 'obras'];", 'export const PROPS = {']
    for n, m in med.items():
        p = PROPS[n]; lo, hi = m['caja']; t = [round(b - a, 2) for a, b in zip(lo, hi)]; d = math.dist(lo, hi)
        lod = [round(min(70, 7 + d * 3.2)), round(min(260, 34 + d * 13)), round(min(1800, 150 + d * 75))]
        e = dict(grupo=p['grupo'], archivo=p['grupo'] + '.bin', nombre=p['titulo'], cat=p['cat'], medidas=t, caja=[lo, hi], mat=p['mat'], pen=p['pen'], vida=p['vida'], base=p['costo'] > 0, costo=p['costo'], lod=lod, tris=m['tris'], col=m['cols'])
        if m.get('puntos'): e['puntos'] = m['puntos']
        if m.get('pasos'): e['pasos'] = m['pasos']
        if p['color']: e['colores'] = p['color']
        if p['nota']: e['nota'] = p['nota']
        L.append(f"  {n}: " + js(e) + ',')
    L += ['};', '']; open(os.path.join(AQUI, '..', 'src', 'props-liberation.js'), 'w').write('\n'.join(L))
def js(v):
    if isinstance(v, dict): return '{ ' + ', '.join(f'{k}: {js(x)}' for k, x in v.items()) + ' }'
    if isinstance(v, (list, tuple)): return '[' + ', '.join(js(x) for x in v) + ']'
    if isinstance(v, str): return "'" + v.replace("'", "\\'") + "'"
    return json.dumps(v)
if __name__ == '__main__':
    sys.modules['liberation'] = sys.modules['__main__']; principal()
