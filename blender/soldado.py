# Soldado de Cota 17, modelado en Blender: cuerpo continuo, uniforme con pliegues simulados como tela,
# equipo acolchado y la cara cubierta. Usa el mismo esqueleto (15 huesos) y las animaciones del juego.
#   python blender/soldado.py
import os, sys, json, math, struct, zlib, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter

A = np.array
PELVIS, TORSO, HEAD, LTH, RTH, LSH, RSH, LBO, RBO, LAR, RAR, LSL, RSL, LHA, RHA = range(15)
# ---------- Pose de reposo (metros, z hacia atrás) ----------
ANG = math.radians(38)
def medio(a, z, l1, l2, polo):
    d = z - a; L = np.linalg.norm(d); d = d / L; x = (L * L + l1 * l1 - l2 * l2) / (2 * L); y = math.sqrt(max(3e-4, l1 * l1 - x * x))
    b = polo - d * polo.dot(d); b /= np.linalg.norm(b); return a + d * x + b * y
J = {'pelvis': A([0, .936, 0.]), 'torso': A([0, .957, 0.]), 'head': A([0, 1.636, -.061])}
for i, s in enumerate((-1, 1)):
    J['hip', s] = A([s * .091, .936, 0]); J['ankle', s] = A([s * .128, .1, .0])
    J['knee', s] = medio(J['hip', s], J['ankle', s], .437, .414, A([s * .16, 0, -1.]))
    J['sh', s] = A([s * .203, 1.456, -.012]); J['wrist', s] = J['sh', s] + A([s * math.sin(ANG), -math.cos(ANG), -.03]) * .6
    J['elbow', s] = medio(J['sh', s], J['wrist', s], .311, .297, A([s * .1, 0, 1.]))
def base(a, z, polo):
    y = (a - z) / np.linalg.norm(a - z); x = np.cross(y, polo); x /= np.linalg.norm(x); return np.stack([x, y, np.cross(x, y)], 1)
REST = [None] * 15
I3 = np.eye(3)
REST[PELVIS] = (I3, J['pelvis']); REST[TORSO] = (I3, J['torso']); REST[HEAD] = (I3, J['head'])
for i, s in enumerate((-1, 1)):
    k = J['knee', s]; h = J['hip', s]; a = J['ankle', s]; p = A([0, 0, 1.])
    REST[LTH + i] = (base(h, k, p), h); REST[LSH + i] = (base(k, a, p), k); REST[LBO + i] = (I3, a)
    e = J['elbow', s]; w = J['wrist', s]
    REST[LAR + i] = (base(J['sh', s], e, p), J['sh', s]); REST[LSL + i] = (base(e, w, p), e); REST[LHA + i] = (base(e, w, p), w)
def mundo(b, p): R, o = REST[b]; return np.asarray(p, float) @ R.T + o
def local(b, p): R, o = REST[b]; return (np.asarray(p, float) - o) @ R

# ---------- Volúmenes suaves ----------
def cono(P, a, b, ra, rb, sx=1., sz=1., ex=None):
    """Cápsula de radio variable; sx/sz achatan la sección."""
    a, b = A(a, float), A(b, float); d = b - a; L2 = d.dot(d)
    t = np.clip(((P - a) @ d) / L2, 0, 1) if L2 else np.zeros(P.shape[:-1])
    q = P - (a + t[..., None] * d); r = ra + (rb - ra) * t
    return np.sqrt((q[..., 0] / sx) ** 2 + q[..., 1] ** 2 + (q[..., 2] / sz) ** 2) - r
def elip(P, c, r):
    r = A(r, float); q = (P - A(c, float)); k0 = np.linalg.norm(q / r, axis=-1); k1 = np.linalg.norm(q / (r * r), axis=-1); return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def une(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def resta(a, b, k): return -une(-a, b, k)
def superficie(f, lo, hi, paso):
    lo, hi = A(lo, float), A(hi, float); n = np.ceil((hi - lo) / paso).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * paso for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1); D = f(P)
    v, t, _, _ = marching_cubes(D, 0); v = v * paso + lo
    # Caras hacia afuera: el volumen con signo tiene que dar positivo.
    if np.einsum('ij,ij->i', v[t[:, 0]], np.cross(v[t[:, 1]], v[t[:, 2]])).sum() < 0: t = t[:, ::-1]
    return v, t
def malla(v, t):
    me = bpy.data.meshes.new('m'); me.from_pydata(np.asarray(v).tolist(), [], np.asarray(t).tolist()); me.update(); return me
def objeto(me): o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o); return o
def evaluada(o):
    dg = bpy.context.evaluated_depsgraph_get(); return bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
def arrays(me):
    me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v)
    t = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('vertices', t); return v.reshape(-1, 3), t.reshape(-1, 3)
def reducir(me, tris):
    o = objeto(me); n = len(arrays(me)[1])
    if tris < n: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n
    r = evaluada(o); bpy.data.objects.remove(o); return r

# ---------- Uniforme ----------
def cuerpo(P, g=0.):
    d = cono(P, [0, 1.31, .0], [0, 1.4, .0], .118, .118, 1.42, .98)
    d = une(d, cono(P, [0, 1.08, .0], [0, 1.2, .0], .108, .114, 1.34, 1.), .1)
    d = une(d, cono(P, [0, .955, .006], [0, 1.0, .0], .116, .113, 1.36, 1.04), .09)
    d = une(d, cono(P, [0, 1.46, .01], [0, 1.545, .004], .078, .068, 1.06, 1.0), .06)
    for s in (-1, 1):
        sh, e, w = J['sh', s], J['elbow', s], J['wrist', s]; h, k, a = J['hip', s], J['knee', s], J['ankle', s]
        d = une(d, cono(P, [s * .09, 1.468, .008], [s * .185, 1.452, -.006], .058, .066), .06)     # hombro
        d = une(d, elip(P, [s * .095, .925, .05], [.088, .095, .08]), .05)                          # cola
        arm = une(cono(P, sh, e, .0655, .0535), cono(P, e, e + (w - e) * .97, .0545, .0405), .03)
        d = une(d, arm, .045)
        leg = une(cono(P, h + A([s * .004, -.03, 0]), k, .098, .0725, 1, 1.04), cono(P, k, a + (k - a) * .24, .071, .066, 1, 1.04), .03)
        leg = une(leg, elip(P, a + (k - a) * .62 + A([0, 0, .02]), [.062, .11, .066]), .04)
        leg = une(leg, elip(P, a + (k - a) * .25, [.074, .042, .078]), .025)                       # bombacha sobre la bota
        d = une(d, leg, .035)
    return d - g
def cortar(me, planos):
    bm = bmesh.new(); bm.from_mesh(me)
    for co, no in planos: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
    bm.to_mesh(me); bm.free(); return me
def simular(cuadros=34, paso=.0085):
    """Tela de verdad: la ropa se corta más grande que el cuerpo y cae sobre él; las arrugas salen solas."""
    lo, hi = [-.72, .02, -.24], [.72, 1.7, .26]
    v, t = superficie(lambda P: cuerpo(P, .004), lo, hi, paso); me = malla(v, t)
    # Emparejar los triángulos ayuda a que las arrugas no sigan la grilla.
    o = objeto(me); m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = paso; m = o.modifiers.new('s', 'SMOOTH'); m.iterations = 3; me = evaluada(o); bpy.data.objects.remove(o)
    ropa = objeto(me); v, t = arrays(me)
    vb, tb = superficie(lambda P: cuerpo(P, -.0075), lo, hi, .012); dentro = objeto(malla(vb, tb))
    dentro.modifiers.new('c', 'COLLISION'); dentro.collision.thickness_outer = .003; dentro.collision.cloth_friction = 12
    # Agarres: cintura, cuello, puños, botas y lo que aprieta el chaleco.
    pin = np.zeros(len(v)); y = v[:, 1]; ax = np.abs(v[:, 0])
    pin = np.maximum(pin, np.clip(1 - np.abs(y - .985) / .035, 0, 1)); pin = np.maximum(pin, np.clip((y - 1.515) / .02, 0, 1))
    pin = np.maximum(pin, (.55 * np.clip((ax < .15) & (y > 1.12), 0, 1)))
    for s in (-1, 1):
        w, e = J['wrist', s], J['elbow', s]; u = (w - e) / np.linalg.norm(w - e); pin = np.maximum(pin, np.clip(1 - np.abs((v - w) @ u + .02) / .03, 0, 1) * (np.linalg.norm(v - w, axis=1) < .12))
        pin = np.maximum(pin, np.clip((.185 - y) / .02, 0, 1))
        k = J['knee', s]; pin = np.maximum(pin, .35 * np.clip(1 - np.linalg.norm(v - k, axis=1) / .1, 0, 1))
    g = ropa.vertex_groups.new(name='pin')
    for i in np.nonzero(pin > .01)[0]: g.add([int(i)], float(min(1, pin[i])), 'REPLACE')
    m = ropa.modifiers.new('cloth', 'CLOTH'); c = m.settings
    c.quality = 7; c.mass = .18; c.tension_stiffness = c.compression_stiffness = 22; c.shear_stiffness = 9; c.bending_stiffness = .22; c.air_damping = 1.5
    c.tension_damping = c.compression_damping = 6; c.shrink_min = -.115; c.vertex_group_mass = 'pin'; c.pin_stiffness = 1.2
    m.collision_settings.distance_min = .0025; m.collision_settings.use_self_collision = True; m.collision_settings.self_distance_min = .0025; m.collision_settings.collision_quality = 3
    sc = bpy.context.scene; sc.gravity = (0, -9.8, 0); sc.frame_start = 1; sc.frame_end = cuadros; m.point_cache.frame_end = cuadros
    for f in range(1, cuadros + 1): sc.frame_set(f)
    r = evaluada(ropa); v2, t2 = arrays(r)
    assert len(v2) > 5000; print('tela', len(v2), 'vértices; movimiento medio %.1f mm' % (1000 * np.linalg.norm(v2 - v, axis=1).mean()), flush=True)
    for q in (ropa, dentro): bpy.data.objects.remove(q)
    return r

# ---------- Reparto de huesos ----------
def paso_suave(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def pesos_cuerpo(v):
    W = np.zeros((len(v), 15)); y = v[:, 1]
    tor = paso_suave((y - .975) / .11); W[:, TORSO] = tor; W[:, PELVIS] = 1 - tor
    for i, s in enumerate((-1, 1)):
        sh, e, w = J['sh', s], J['elbow', s], J['wrist', s]; h, k, a = J['hip', s], J['knee', s], J['ankle', s]
        u = (e - sh) / np.linalg.norm(e - sh); t = (v - sh) @ u
        lado = (v[:, 0] * s > .1) & (y > .85)
        # El brazo empieza en la axila: lejos del centro del pecho y a lo largo del húmero.
        q = np.where(lado, paso_suave((t + .055 + .35 * np.clip(v[:, 0] * s - .2, -.1, .06)) / .115), 0)
        # Debajo de la axila manda el volumen más cercano: el costado es del torso y la manga, del brazo.
        db = np.minimum(cono(v, sh, e, .0655, .0535), cono(v, e, w, .0545, .0405)); dt = np.minimum(cono(v, [0, 1.31, 0], [0, 1.4, 0], .118, .118, 1.42, .98), cono(v, [0, .98, 0], [0, 1.3, 0], .114, .116, 1.36, 1.))
        fuera = paso_suave((dt - db + .012) / .03); q = q * np.where(y < 1.37, fuera, fuera + (1 - fuera) * paso_suave((y - 1.37) / .05))
        ub = (w - sh) / np.linalg.norm(w - sh); f = paso_suave(((v - e) @ ub + .055) / .11)
        W *= (1 - q)[:, None]; W[:, LAR + i] += q * (1 - f); W[:, LSL + i] += q * f
        mio = paso_suave((v[:, 0] * s + .012) / .024)
        p = paso_suave((.95 - y + .28 * np.clip(v[:, 0] * s - .06, -.06, .1)) / .14) * mio * (y < 1.0)
        f = paso_suave((k[1] - y + .055) / .11)
        W *= (1 - p)[:, None]; W[:, LTH + i] += p * (1 - f); W[:, LSH + i] += p * f
    # Cada punto, sus dos huesos más fuertes.
    o = np.argsort(-W, 1)[:, :2]; ww = np.take_along_axis(W, o, 1); ww /= ww.sum(1, keepdims=True); return o, ww
def uv_tela(v, c):
    """Desarrollo cilíndrico espejado (sin costura) según la parte del cuerpo: c es el hueso del triángulo."""
    par = {LAR: ('sh', 'elbow', -1), RAR: ('sh', 'elbow', 1), LSL: ('elbow', 'wrist', -1), RSL: ('elbow', 'wrist', 1), LTH: ('hip', 'knee', -1), RTH: ('hip', 'knee', 1), LSH: ('knee', 'ankle', -1), RSH: ('knee', 'ankle', 1)}
    if c in par:
        a, b, s = par[c]; a, b = J[a, s], J[b, s]
        # Un solo eje por miembro, para que el dibujo no se corte en la rodilla ni en el codo.
        o, z = (J['sh', s], J['wrist', s]) if c >= LAR else (J['hip', s], J['ankle', s])
        d = (z - o) / np.linalg.norm(z - o); q = v - o; h = q @ d; q = q - h[:, None] * d
        ref = A([-s, 0, .35]); ref = ref - d * ref.dot(d); ref /= np.linalg.norm(ref); lat = np.cross(d, ref)
        an = np.abs(np.arctan2(q @ lat, q @ ref)); r = .062 if c >= LAR else .08
        return np.stack([.02 + .05 * (s > 0) + (.33 if c >= LAR else .0) + an * r * 1.35, -h * 1.42 + .37 * s], 1)
    if c in (HEAD, HEAD + 100):
        p = v - J['head'] - A([0, .05, 0]); return np.stack([.37 + p[:, 0] * 1.05, np.arctan2(p[:, 2], p[:, 1]) * .2 + .3], 1)
    # Torso y cadera: frente y espalda por separado, así el dibujo no se espeja en el medio del pecho.
    return np.stack([.37 + v[:, 0] * (.95 if c < 100 else -.95), v[:, 1] * 1.42 + (.43 if c >= 100 else 0)], 1)

# ---------- Salida ----------
COL = ['cloth', 'web', 'trim', 'band', 'leather', 'velcro', 'edge', 'black', 'rubber', 'steel', 'mask', 'skin', 'glass', 'knit', 'lip', 'scarf', 'lens']
MAT = {'cloth': (1, 0, 0, 0), 'web': (0, 1, 0, 0), 'trim': (0, 1, 0, 0), 'velcro': (0, 1, 0, 0), 'edge': (0, 1, 0, 0), 'band': (0, 1, 0, 0), 'mask': (0, 1, 0, 0), 'skin': (0, 0, 1, 0), 'lip': (0, 0, 1, 0), 'glass': (0, 0, 0, 1), 'lens': (0, 0, 0, 1), 'scarf': (0, 1, 0, 0)}
class Nivel:
    def __init__(s): s.p = []       # (v, t, normales por esquina, color, huesos, pesos)
    def pon(s, me, col, huesos, pesos=None, liso=62):
        """Agrega una malla. huesos: un número, o (n,2) con sus pesos."""
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(liso)); v, t = arrays(me)
        n = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', n); n = n.reshape(-1, 3)
        l = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', l); n = n[l].reshape(-1, 3, 3)
        if np.isscalar(huesos): huesos = np.tile([huesos, 0], (len(v), 1)); pesos = np.tile([1., 0.], (len(v), 1))
        s.p.append((v, t, n, col, huesos, pesos))
def oclusion(piezas, rayos=40, alcance=.16):
    """Cuánta luz ambiente le llega a cada punto, con todo el equipo puesto."""
    V = np.concatenate([p[0] for p in piezas]); off = np.cumsum([0] + [len(p[0]) for p in piezas])
    T = np.concatenate([p[1] + o for p, o in zip(piezas, off)]); bvh = BVHTree.FromPolygons(V.tolist(), T.tolist())
    N = np.zeros_like(V); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for k in range(3): np.add.at(N, T[:, k], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    r = np.random.default_rng(5); D = r.normal(size=(rayos, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); out = np.empty(len(V))
    for i, (p, n) in enumerate(zip(V, N)):
        d = D + n * 1.05; d /= np.linalg.norm(d, axis=1, keepdims=True); o = Vector(p + n * .0022); s = 0.
        for q in d:
            h = bvh.ray_cast(o, Vector(q), alcance)[3]
            if h is not None: s += 1 - h / alcance
        out[i] = 1 - s / rayos
    return [out[a:b] for a, b in zip(off, off[1:])]
def escribir(niveles, archivo):
    buf, tabla = bytearray(), []
    for N in niveles:
        ocl = oclusion(N.p); filas, idx, orden = [], {}, []
        for (v, t, n, col, hu, pe), ao in zip(N.p, ocl):
            ci = COL.index(col); tela = col == 'cloth'
            dom = hu[np.arange(len(v)), pe.argmax(1)]
            if tela:
                tc = dom[t[:, 0]]; tc = np.where((tc <= TORSO) & (v[t][:, :, 2].mean(1) > 0), tc + 100, tc); uvs = {c: uv_tela(v, c) for c in np.unique(tc)}
            for k, tri in enumerate(t):
                for j, a in enumerate(tri):
                    if tela: U = uvs[tc[k]][a]; uu = (min(.738, max(.004, U[0])), U[1])
                    else: uu = (.774 + .195 * ((v[a, 0] * 2.1 + v[a, 2] * 1.7) % 1 * .0 + .5), .5)
                    q = (*(np.round(v[a] * 16000).astype(int).tolist()), *(np.round(uu[0:1] + A([0.]) if False else A([uu[0] * 30000, uu[1] * 8000])).astype(int).tolist()),
                         *(np.round(n[k, j] * 127).astype(int).tolist()), int(max(0, min(255, round(ao[a] * 255)))), ci, int(hu[a, 0]), int(hu[a, 1]), int(round(pe[a, 0] * 255)))
                    if q not in idx: idx[q] = len(filas); filas.append(q)
                    orden.append(idx[q])
        F = A(filas); 
        while len(buf) % 4: buf.append(0)
        o1 = len(buf); buf.extend(F[:, :5].astype('<i2').tobytes()); buf.extend(F[:, 5:8].astype('i1').tobytes()); buf.extend(F[:, 8:13].astype('u1').tobytes())
        while len(buf) % 4: buf.append(0)
        o2 = len(buf); buf.extend(A(orden).astype('<u2').tobytes()); tabla.append([o1, len(filas), o2, len(orden)]); assert len(filas) < 65536
        print('nivel', len(tabla) - 1, 'triángulos', len(orden) // 3, 'vértices', len(filas), flush=True)
    cab = json.dumps({'niveles': tabla, 'colores': COL, 'stuff': [MAT.get(c, (0, 0, 0, 0)) for c in COL], 'reposo': [[*R.T.flatten().round(6).tolist(), *o.round(6).tolist()] for R, o in REST]}, separators=(',', ':')).encode()
    cab += b' ' * (-len(cab) % 4)
    with open(archivo, 'wb') as h: h.write(zlib.compress(struct.pack('<I', len(cab)) + cab + bytes(buf), 9))
    print(os.path.basename(archivo), os.path.getsize(archivo) // 1024, 'kB')

# ---------- Equipo ----------
Q = 0        # nivel de detalle: 0 cerca, 1 medio, 2 lejos
N = None     # nivel que se está armando
def pieza(me, col, b, liso=62, espejo=False):
    """Pone una malla dada en coordenadas del hueso b."""
    R, o = REST[b]
    if b == HEAD: o = o + A([0, -.02, .003])      # la cabeza más metida entre los hombros: cuello corto
    m = Matrix(np.vstack([np.hstack([R, o[:, None]]), [0, 0, 0, 1]]).tolist())
    me.transform(m); me.update(); N.pon(me, col, b, liso=liso)
def acolchado(col, b, c, t, r=.012, giro=(0, 0, 0), inflado=.0, vueltas=3, corte=0):
    """Bolsillo o panel de tela: caja de cantos muy redondos, apenas inflada."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); 
    for v in bm.verts: v.co = Vector((v.co.x * t[0], v.co.y * t[1], v.co.z * t[2]))
    r = min(r, min(t) * .49); seg = [1 if r < .0045 else 2, 1, 0][Q]
    if seg: bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=r, segments=seg, affect='EDGES', profile=.6)
    if inflado > .0025 and Q == 0:
        bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > .03], cuts=2, use_grid_fill=True)
        for v in bm.verts:
            u, w = 2 * v.co.x / t[0], 2 * v.co.y / t[1]; k = max(0, 1 - u * u) * max(0, 1 - w * w)
            v.co.z += math.copysign(inflado * k, v.co.z) if abs(v.co.z) > t[2] * .3 else 0
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    me.transform(Matrix.Translation(c) @ Euler(giro, 'XYZ').to_matrix().to_4x4()); pieza(me, col, b); return me
def tubo(col, b, pts, r, n=8, k=5):
    if Q == 2: return
    from taller import curva
    c = curva(pts, k if Q == 0 else 2); n = n if Q == 0 else 5; bm = bmesh.new(); an = []; up = None
    for i, p in enumerate(c):
        t = (c[min(i + 1, len(c) - 1)] - c[max(i - 1, 0)]).normalized()
        if up is None: up = Vector((0, 1, 0)) if abs(t.y) < .9 else Vector((1, 0, 0))
        s = t.cross(up).normalized(); up = s.cross(t).normalized()
        an.append([bm.verts.new(p + (s * math.cos(2 * math.pi * j / n) + up * math.sin(2 * math.pi * j / n)) * r) for j in range(n)])
    for X, Y in zip(an, an[1:]):
        for i in range(n): bm.faces.new((X[i], X[(i + 1) % n], Y[(i + 1) % n], Y[i]))
    bm.faces.new(an[0]); bm.faces.new(an[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free(); pieza(me, col, b)
def torno(col, b, pts, c, eje='y', n=24):
    """pts: (altura, radio)."""
    n = [n, max(7, n // 2), 6][Q]; bm = bmesh.new(); an = []
    for h, r in pts:
        an.append([bm.verts.new({'y': (c[0] + r * math.cos(a), c[1] + h, c[2] + r * math.sin(a)), 'z': (c[0] + r * math.cos(a), c[1] + r * math.sin(a), c[2] + h), 'x': (c[0] + h, c[1] + r * math.cos(a), c[2] + r * math.sin(a))}[eje]) for a in [2 * math.pi * i / n for i in range(n)]])
    for X, Y in zip(an, an[1:]):
        for i in range(n): bm.faces.new((X[i], X[(i + 1) % n], Y[(i + 1) % n], Y[i]))
    bm.faces.new(an[0]); bm.faces.new(an[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); pieza(me, col, b)
CACHE = {}
def esculpido(clave, col, b, f, lo, hi, paso, tris, pintar=None, liso=80):
    """Volumen suave (función de distancia) en coordenadas del hueso, reducido según el nivel."""
    if clave not in CACHE:
        v, t = superficie(f, lo, hi, paso); me = malla(v, t); o = objeto(me); m = o.modifiers.new('s', 'SMOOTH'); m.iterations = 2; m.factor = .5; CACHE[clave] = evaluada(o); bpy.data.objects.remove(o)
    if not tris[Q]: return
    pieza(reducir(CACHE[clave].copy(), tris[Q]), col, b, liso=liso)
def lamina(col, b, f, g, lo, hi, paso, tris, clave, liso=80):
    esculpido(clave, col, b, lambda P: np.maximum(f(P), g(P)), lo, hi, paso, tris, liso=liso)

def cabeza():
    """Operador con la cara cubierta: pasamontañas con arrugas, antiparras de lente espejada, casco bajo
    de corte alto con funda, auriculares de almohadilla gruesa y linterna. Nada de piel a la vista."""
    def capucha(P):
        X = P.copy(); X[..., 0] = np.abs(X[..., 0]); x, y, z = P[..., 0], P[..., 1], P[..., 2]
        d = elip(P, (0, .045, .008), (.083, .1, .105))
        d = une(d, elip(P, (0, -.043, -.026), (.07, .064, .083)), .045)
        d = une(d, cono(X, (0, -.1, -.086), (.016, -.098, -.083), .022, .02), .035)             # mentón
        d = une(d, cono(X, (.07, -.036, .0), (.026, -.094, -.072), .016, .015), .03)            # mandíbula
        d = une(d, elip(X, (.046, -.026, -.076), (.022, .018, .022)), .03)                      # pómulos
        d = une(d, cono(P, (0, .012, -.1), (0, -.034, -.119), .009, .0135), .022)               # nariz bajo la tela
        d = une(d, elip(P, (0, -.072, -.094), (.026, .014, .016)), .02)                         # boca
        d = une(d, cono(P, (0, -.05, .025), (0, -.2, .046), .06, .064), .03)
        # Tela tirante: pliegues que nacen en la nariz y en el mentón y se van hacia la nuca.
        a = np.arctan2(x, -z); lejos = np.clip(1 - np.abs(y + .06) / .07, 0, 1)
        d = d - .0016 * np.sin(y * 210 + 3.2 * np.abs(a) + 1.2 * np.sin(a * 5)) * lejos * paso_suave((np.abs(a) - .25) / .5)
        d = d - .0011 * np.sin(np.abs(a) * 17 + y * 60) * np.clip(1 - np.abs(y + .105) / .035, 0, 1)
        return d + .0016 * np.exp(-((x) / .0016) ** 2) * (y < -.03) * (y > -.125) * (z < -.05)     # costura del medio
    esculpido('capucha', 'mask', HEAD, capucha, [-.115, -.19, -.15], [.115, .16, .125], .0036, [2300, 560, 130])
    # Casco: más bajo y más ancho que alto, con el frente recto.
    def casco(P, g=0.):
        d = elip(P, (0, .05, -.004), (.1235 + g, .117 + g, .146 + g)); d = une(d, elip(P, (0, .04, .052), (.1135 + g, .094 + g, .094 + g)), .035)
        return une(d, elip(P, (0, .098, -.05), (.084 + g, .058 + g, .086 + g)), .03)
    def borde(P):
        x, z = np.abs(P[..., 0]), P[..., 2]
        alto = .041 + .03 * np.exp(-((z + .002) / .05) ** 2) - .068 * paso_suave((z - .045) / .06) - .006 * np.exp(-((z + .13) / .04) ** 2) * np.exp(-(x / .06) ** 2)
        return (alto - P[..., 1]) * .8
    def rugoso(P): return np.maximum(np.maximum(casco(P) - .001 * np.sin(P[..., 0] * 88 + P[..., 1] * 45) * np.sin(P[..., 2] * 66 + P[..., 1] * 60) + .0016 * np.exp(-((np.abs(P[..., 0]) - .047) / .0022) ** 2) * (P[..., 1] > .09), -casco(P, -.0115)), borde(P))
    esculpido('casco', 'cloth', HEAD, rugoso, [-.145, -.05, -.18], [.145, .19, .17], .0042, [1900, 540, 170])
    def ribete(P): return np.sqrt(np.maximum(np.abs(casco(P, -.0055)), 0) ** 2 + borde(P) ** 2) - .0072
    esculpido('ribete', 'trim', HEAD, ribete, [-.145, -.05, -.18], [.145, .13, .17], .0038, [560, 200, 0])
    for s in (-1, 1):
        def riel(P, s=s): return np.maximum(np.maximum(np.maximum(casco(P, .0068), -casco(P, -.002)), np.abs(P[..., 1] - (.083 + .036 * (P[..., 2] + .015))) - .0115), np.maximum(np.abs(P[..., 2] + .012) - .068, -P[..., 0] * s + .05))
        esculpido('riel%d' % s, 'black', HEAD, riel, [-.145, .05, -.1], [.145, .13, .07], .0034, [420, 90, 0])
        for z in ((-.058, -.034, .008, .034) if Q == 0 else ()): acolchado('steel', HEAD, (s * .1305, .084, z), (.004, .008, .012), .0015)
        # Auriculares gruesos con almohadilla y arco al riel.
        torno('trim', HEAD, sorted([(s * -.024, .031), (s * -.016, .038), (s * -.004, .036)]), (s * .099, .002, .01), 'x', 22)
        torno('mask', HEAD, [(-.02, .03), (-.014, .036), (.006, .037), (.017, .031), (.022, .02)] if s > 0 else [(-.022, .02), (-.017, .031), (-.006, .037), (.014, .036), (.02, .03)], (s * .108, .002, .01), 'x', 22)
        acolchado('black', HEAD, (s * .131, .002, .01), (.006, .03, .022), .003)
        tubo('black', HEAD, [(s * .125, .026, .01), (s * .135, .055, .006), (s * .13, .082, .0)], .0046)
        tubo('trim', HEAD, [(s * .098, .038, -.05), (s * .09, -.03, -.05), (s * .062, -.094, -.066), (s * .024, -.126, -.088), (0, -.13, -.092)], .0058, 7, 4)
    # Micrófono de brazo, placa frontal, linterna a la derecha, velcros y batería en la nuca.
    tubo('black', HEAD, [(-.118, -.014, -.01), (-.108, -.052, -.056), (-.072, -.078, -.108), (-.036, -.077, -.127)], .0028, 6)
    if Q < 2: acolchado('black', HEAD, (-.032, -.076, -.1285), (.022, .014, .013), .006)
    acolchado('black', HEAD, (0, .096, -.1475), (.046, .046, .013), .005, (-.42, 0, 0)); acolchado('steel', HEAD, (0, .1, -.1545), (.024, .03, .008), .003, (-.42, 0, 0)) if Q < 2 else None
    torno('black', HEAD, [(-.05, .0125), (-.047, .0145), (-.03, .0145), (-.028, .012), (.028, .012), (.03, .0105)], (.1395, .09, -.02), 'z', 16); torno('lens', HEAD, [(-.0508, .0105), (-.0485, .0105)], (.1395, .09, -.02), 'z', 14)
    acolchado('velcro', HEAD, (0, .1665, -.004), (.062, .004, .07), .002, (0, 0, 0)); acolchado('band', HEAD, (0, .1693, -.004), (.04, .004, .046), .0015)
    acolchado('trim', HEAD, (0, .068, .152), (.074, .046, .026), .009, (.24, 0, 0), .003); acolchado('band', HEAD, (0, .073, .1665), (.034, .02, .004), .0015, (.24, 0, 0))
    # Antiparras: marco grueso de goma con respiraderos y una lente curva que deja ver el marco alrededor.
    R0, ZC, KZ = .108, -.004, 1.13
    def plano(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2] - ZC; c = np.sqrt(x ** 2 + (z / KZ) ** 2); u = R0 * np.arctan2(np.abs(x), -z / KZ)
        f = (((u / .087) ** 4 + (np.abs(y - .002 + .07 * np.clip(u - .045, 0, 1)) / .0385) ** 4) ** .25 - 1) * .036
        return c, np.maximum(f, .0205 - np.sqrt((u * .92) ** 2 + (y + .045) ** 2)), u, y, z
    def marco(P):
        c, f, u, y, z = plano(P); cuerpo = np.maximum(np.maximum(c - .1145, .09 - c), f - .0035); hueco = np.maximum(f + .0072, .1 - c)
        resp = np.maximum(np.maximum(np.abs((u * 95) % 1 - .5) * .0105 - .0028, np.abs(y - .037) - .004), .104 - c)
        return np.maximum(np.maximum(np.maximum(cuerpo, -hueco), -resp), z)
    esculpido('marco', 'black', HEAD, marco, [-.12, -.055, -.15], [.12, .055, .01], .0032, [1200, 320, 70])
    def lente(P): c, f, u, y, z = plano(P); return np.maximum(np.maximum(np.abs(c - .1105 + .9 * (y - .002) ** 2) - .0019, f + .0058), z)
    esculpido('lente', 'lens', HEAD, lente, [-.12, -.055, -.15], [.12, .055, .01], .0032, [700, 200, 50], liso=180)
    def correa(P): d = np.sqrt((P[..., 0] / .1215) ** 2 + ((P[..., 2] - .01) / .15) ** 2) - 1; return np.maximum(np.maximum(np.abs(d) * .12 - .0024, np.abs(P[..., 1] - .008 - .2 * np.clip(P[..., 2], -.05, .1)) - .015), -P[..., 2] - .03)
    esculpido('correa', 'trim', HEAD, correa, [-.135, -.03, -.05], [.135, .06, .18], .004, [420, 120, 0])

def torso():
    B = TORSO
    # Chaleco portaplacas: placas curvas con funda, hombreras acolchadas y faja elástica.
    def placa(P, z0, s, w=.146, y0=.165, y1=.485, g=0.):
        x, y = np.abs(P[..., 0]), P[..., 1]; zc = z0 + s * (-.55 * P[..., 0] ** 2 - .16 * (y - .33) ** 2)
        c = np.maximum(np.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 - g, x - w - g); c = np.maximum(c, (x + (y - y1) * .72) * .81 - .118 - g)   # hombros recortados
        return np.maximum(c, np.abs(P[..., 2] - zc) - .017 - g)
    red = lambda f, r: (lambda P: f(P))
    def suave(f, k=.012): return lambda P: f(P)
    def placas(P):
        f = lambda z0, s: placa(P, z0, s, .134, .178, .474) - .013
        d = np.minimum(f(-.134, -1), f(.13, 1)); return d
    esculpido('placas', 'web', B, placas, [-.17, .14, -.19], [.17, .51, .19], .0065, [1100, 380, 130])
    def faja(P):
        y = P[..., 1]; r = np.sqrt((P[..., 0] / 1.27) ** 2 + P[..., 2] ** 2); d = np.abs(r - .1385 - .004 * np.cos(y * 150)) - .0085
        return np.maximum(d, np.maximum(.172 - y, y - .352))
    esculpido('faja', 'trim', B, faja, [-.21, .16, -.17], [.21, .36, .17], .006, [900, 280, 80])
    # Pañuelo táctico: dos vueltas de tela gruesa alrededor del cuello, con el nudo flojo a un costado.
    def panuelo(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]; a = np.arctan2(x, -z - .002); r = np.sqrt((x / 1.12) ** 2 + (z + .002) ** 2)
        pl = np.sin(y * 190 + 2.4 * np.sin(a * 2 + 1) + a * 3); pl2 = np.sin(y * 165 - 3 * np.sin(a * 2 + .4) - a * 2)
        arriba = np.sqrt((r - .0865) ** 2 + ((y - .556 - .13 * z - .007 * np.sin(a * 2 + .6)) / 1.3) ** 2) - .0265 - .0034 * pl
        abajo = np.sqrt((r - .1) ** 2 + ((y - .516 - .22 * z + .008 * np.sin(a * 2 - .5)) / 1.05) ** 2) - .0285 - .0036 * pl2
        d = une(arriba, abajo, .008)
        d = une(d, elip(P, (-.045, .487, -.125), (.036, .034, .026)) - .0028 * np.sin(x * 210 + y * 120), .012)                    # nudo
        punta = np.maximum(np.abs(z + .163 - .5 * (x + .05) ** 2) - .0075 - .0024 * np.sin(x * 170 + y * 25), np.maximum(np.abs(x + .052 + .2 * (y - .47)) - .03 - .25 * (.47 - y), np.maximum(.392 + .25 * np.abs(x + .05) - y, y - .485)))
        return une(d, punta, .012)
    esculpido('panuelo', 'scarf', B, panuelo, [-.16, .37, -.2], [.16, .62, .15], .0044, [2000, 480, 110])
    for s in (-1, 1):
        def hombrera(P, s=s):
            q = P.copy(); d = np.abs(q[..., 0] - s * (.105 + .12 * np.clip(.53 - q[..., 1], 0, .1))) - .03
            arco = np.abs(np.sqrt(((q[..., 1] - .425) / .125) ** 2 + (q[..., 2] / .135) ** 2) - 1) * .125 - .0125
            return np.maximum(np.maximum(d, arco), .43 - q[..., 1]) - .003
        esculpido('hombrera%d' % s, 'trim', B, hombrera, [-.17, .41, -.17], [.17, .58, .17], .0055, [420, 150, 50])
        for z in ((-.155, .152) if Q < 2 else ()): acolchado('black', B, (s * .102, .458, z), (.042, .03, .012), .004, (-.25 if z < 0 else .25, 0, 0))
        for j in range(3 if Q == 0 else 0): acolchado('web', B, (s * .183, .2 + j * .052, 0), (.007, .027, .15), .002)
    # Cinta MOLLE cosida al frente.
    if Q < 2:
        for j in range(4 if Q == 0 else 2):
            y = .29 + j * (.034 if Q == 0 else .07)
            for i in range(6 if Q == 0 else 2):
                n = 6 if Q == 0 else 2; w = .226 / n; x = -.113 + w * (i + .5); acolchado('velcro', B, (x, y, -.166 - .003 + .55 * x * x + .16 * (y - .33) ** 2), (w - .003, .024, .006), .0024, (0, -1.1 * x, 0), .0022)
    acolchado('velcro', B, (.0, .43, -.1625), (.2, .052, .007), .002); acolchado('band', B, (.05, .43, -.1665), (.05, .032, .006), .002)
    if Q == 0: acolchado('black', B, (-.045, .43, -.1665), (.09, .034, .005), .0015); [acolchado('edge', B, (-.077 + i * .016, .43, -.1693), (.0095, .018, .0025), .0008) for i in range(5)]
    # Portacargadores triples con cargadores asomando y su elástico.
    for i in (-1, 0, 1):
        x = i * .087; z = -.19 + i * i * .011; g = (0, -i * .16, 0)
        acolchado('web', B, (x, .235, z), (.08, .135, .044), .013, g, .004); acolchado('trim', B, (x, .29, z - .001), (.0825, .02, .047), .007, g)
        if Q < 2:
            for k in (-1, 1): acolchado('black', B, (x + k * .0185, .315, z + .002), (.029, .062, .026), .0055, (0, -i * .16, 0))
        if Q == 0:
            tubo('edge', B, [(x - .012, .302, z - .025), (x - .012, .345, z - .017), (x - .012, .35, z)], .0022, 5, 3); tubo('edge', B, [(x + .012, .302, z - .025), (x + .012, .345, z - .017), (x + .012, .35, z)], .0022, 5, 3)
            acolchado('velcro', B, (x, .2, z - .0235), (.06, .012, .004), .0015, g)
    # Bolsillos laterales, radio con antena y cable del micrófono.
    acolchado('trim', B, (.178, .262, -.082), (.05, .135, .078), .015, (0, .35, 0), .004); acolchado('web', B, (.181, .31, -.084), (.056, .05, .084), .012, (0, .35, 0), .003)
    acolchado('trim', B, (-.178, .24, -.08), (.05, .11, .08), .015, (0, -.35, 0), .005); acolchado('web', B, (-.181, .28, -.082), (.056, .042, .085), .012, (0, -.35, 0), .003)
    acolchado('black', B, (-.168, .335, -.075), (.036, .09, .044), .007, (0, -.35, 0))
    tubo('black', B, [(-.168, .37, -.07), (-.176, .5, -.045), (-.182, .72, -.02)], .0032, 6, 3)
    acolchado('black', B, (.118, .395, -.158), (.036, .058, .02), .006, (0, 0, .06)); torno('steel', B, [(-.004, .011), (.0, .011), (.002, .009)], (.118, .395, -.17), 'z', 14) if Q == 0 else None
    tubo('black', B, [(.118, .42, -.158), (.124, .47, -.14), (.112, .55, -.07), (.1, .6, -.0)], .0034, 6)
    # Mochila de asalto con compartimentos, compresores y tapa.
    def mochila(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        q = np.stack([np.abs(x) - (.118 - .03 * np.clip(y - .33, 0, 1)), np.abs(y - .345) - .155, np.abs(z - .222) - .05], -1)
        d = np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - .026
        # La tela cede entre las correas.
        return d + .0055 * np.exp(-((np.abs(x) - .066) / .011) ** 2) * (z > .2) - .0045 * np.sin(y * 62 + 7 * x) * np.cos(x * 38 + 1) * .55 + .004 * np.exp(-((y - .432) / .007) ** 2)
    esculpido('mochila', 'web', B, mochila, [-.18, .13, .12], [.18, .56, .34], .0065, [1600, 460, 130])
    def bolsillo(P):
        q = np.stack([np.abs(P[..., 0]) - .078, np.abs(P[..., 1] - .275) - .07, np.abs(P[..., 2] - .31) - .012], -1); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - .017 - .0025 * np.sin(P[..., 0] * 60) * np.sin(P[..., 1] * 75)
    esculpido('bolsillo', 'trim', B, bolsillo, [-.12, .17, .27], [.12, .38, .35], .0055, [560, 160, 0])
    for s in (-1, 1):
        if Q < 2:
            tubo_plano('velcro', B, [(s * .066, .5, .17), (s * .066, .528, .222), (s * .066, .46, .3), (s * .066, .36, .3015)], .022, .004)
            acolchado('black', B, (s * .066, .385, .3035), (.03, .024, .009), .003)
        for y in ((.24, .4) if Q == 0 else ()): tubo_plano('velcro', B, [(s * .142, y, .17), (s * .1475, y, .222), (s * .135, y, .272)], .018, .004, True)
    if Q < 2:
        acolchado('trim', B, (0, .519, .175), (.06, .018, .02), .007); acolchado('band', B, (0, .475, .2985), (.046, .026, .005), .0015, (.3, 0, 0))
        tubo('trim', B, [(-.028, .52, .2), (-.02, .55, .205), (.02, .55, .205), (.028, .52, .2)], .0055, 7, 4)
def tubo_plano(col, b, pts, ancho, alto, horiz=False):
    """Cinta plana que sigue una curva; ancho en x (o en y si es horizontal)."""
    from taller import curva
    c = curva(pts, 5 if Q == 0 else 2); bm = bmesh.new(); an = []; W = Vector((0, 1, 0)) if horiz else Vector((1, 0, 0))
    for i, p in enumerate(c):
        t = (c[min(i + 1, len(c) - 1)] - c[max(i - 1, 0)]).normalized(); n = t.cross(W).normalized() * alto / 2; w = W * ancho / 2
        an.append([bm.verts.new(q) for q in (p - w - n, p + w - n, p + w + n, p - w + n)])
    for X, Y in zip(an, an[1:]):
        for i in range(4): bm.faces.new((X[i], X[(i + 1) % 4], Y[(i + 1) % 4], Y[i]))
    bm.faces.new(an[0]); bm.faces.new(an[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free(); pieza(me, col, b)
def cintura():
    B = PELVIS
    def cinto(P):
        r = np.sqrt((P[..., 0] / 1.33) ** 2 + (P[..., 2] - .003) ** 2) - .1265; return np.maximum(np.abs(r) - .007, np.abs(P[..., 1] - .047) - .023) - .0015
    esculpido('cinto', 'trim', B, cinto, [-.2, .01, -.16], [.2, .09, .16], .0055, [520, 200, 50])
    acolchado('black', B, (0, .047, -.134), (.05, .038, .012), .004); acolchado('steel', B, (0, .047, -.14), (.03, .02, .006), .002) if Q == 0 else None
    for s in (-1, 1):
        g = (0, s * 1.25, 0); acolchado('web', B, (s * .176, .012, -.02), (.09, .12, .044), .015, g, .005); acolchado('trim', B, (s * .18, .052, -.021), (.094, .044, .05), .012, g, .003)
        g = (0, -s * .62, 0); acolchado('web', B, (s * .105, .018, .124), (.092, .1, .046), .015, g, .006); acolchado('trim', B, (s * .107, .05, .127), (.096, .036, .051), .012, g, .003)
def miembros():
    for i, s in enumerate((-1, 1)):
        th, sh, bo, ar, sl, ha = LTH + i, LSH + i, LBO + i, LAR + i, LSL + i, LHA + i
        # Bolsillo cargo y, a la derecha, pistolera; a la izquierda, botiquín de pierna.
        if s > 0:
            acolchado('black', th, (.099, -.15, -.005), (.018, .15, .07), .007, (0, 0, .02)); acolchado('trim', th, (.108, -.13, -.012), (.03, .13, .058), .011, (.12, 0, 0)); acolchado('black', th, (.108, -.065, .022), (.024, .06, .034), .008, (.35, 0, 0))
        else:
            acolchado('web', th, (-.106, -.16, .0), (.044, .15, .1), .015, (0, 0, 0), .004); acolchado('trim', th, (-.11, -.115, .0), (.048, .05, .105), .012, (0, 0, 0), .003)
            acolchado('band', th, (-.1345, -.18, .0), (.004, .03, .03), .0015) if Q < 2 else None
        for y in ((-.1, -.21) if Q < 2 else ()):
            def liga(P, y=y): return np.maximum(np.abs(np.sqrt((P[..., 0] - .0) ** 2 + (P[..., 2]) ** 2) - (.0945 + (y + .1) * .07)) - .0035, np.abs(P[..., 1] - y) - .012)
            esculpido('liga%d%.2f' % (i, y), 'trim', th, liga, [-.12, y - .03, -.12], [.12, y + .03, .12], .0048, [200, 80, 0])
        # Rodillera: almohadilla envolvente y copa rígida.
        def rod(P, g=0.):
            d = np.abs(np.sqrt((P[..., 0]) ** 2 + (P[..., 2] - .004) ** 2 ) - (.0815 - .06 * (P[..., 1] + .01) ** 2 / .01 * .1)) - .009
            w = np.sqrt((np.arctan2(P[..., 0], -P[..., 2] + .004) * .08 / (.082 + g)) ** 4 + ((P[..., 1] + .012) / (.092 + g)) ** 4) - 1
            return np.maximum(d, w * .06)
        esculpido('rod', 'trim', sh, rod, [-.12, -.13, -.13], [.12, .1, .06], .005, [460, 150, 50])
        def copa(P):
            e = np.sqrt((P[..., 0] / .062) ** 2 + ((P[..., 1] + .012) / .07) ** 2 + ((P[..., 2] + .062) / .05) ** 2) - 1
            return np.maximum(e * .05 + .0022 * (np.abs(((P[..., 1] + .012) * 26) % 1 - .5) < .1), P[..., 2] + .078)
        esculpido('copa', 'leather', sh, copa, [-.08, -.1, -.125], [.08, .08, -.05], .0036, [420, 130, 50])
        for y in ((.028, -.06) if Q == 0 else ()):
            def cor(P, y=y): return np.maximum(np.maximum(np.abs(np.sqrt(P[..., 0] ** 2 + (P[..., 2] - .004) ** 2) - (.0795 - (.028 - y) * .02)) - .0025, np.abs(P[..., 1] - y) - .011), -P[..., 2] - .035)
            esculpido('cor%.2f' % y, 'velcro', sh, cor, [-.1, y - .02, -.05], [.1, y + .02, .1], .0045, [130, 0, 0])
        # Bota de cuero con puntera, suela con dibujo y cordones.
        def bota(P):
            d = cono(P, (0, .125, .012), (0, .0, .016), .0525, .0475, 1, 1.12); d = une(d, cono(P, (0, -.038, .03), (0, -.05, -.095), .047, .044, .98, .9), .04)
            d = une(d, elip(P, (0, -.055, -.125), (.0515, .036, .062)), .03); d = une(d, elip(P, (0, -.045, .045), (.045, .05, .042)), .02)
            d = une(d, np.maximum(np.abs(cono(P, (0, .125, .012), (0, .11, .012), .054, .054, 1, 1.12)) - .006, np.abs(P[..., 1] - .13) - .012), .012)
            d = d - .0016 * np.sin(P[..., 1] * 150 + P[..., 2] * 30) * np.exp(-((P[..., 1] - .015) / .03) ** 2) * np.exp(-((P[..., 2] + .03) / .04) ** 2)
            return np.maximum(np.maximum(d, -.078 - P[..., 1]), P[..., 1] - .142)
        esculpido('bota', 'leather', bo, bota, [-.08, -.09, -.2], [.08, .15, .1], .0046, [1000, 320, 100])
        def suela(P):
            x, y, z = P[..., 0], P[..., 1], P[..., 2]; w = np.interp(z, [-.187, -.17, -.13, -.09, -.03, .03, .07, .088], [.012, .034, .051, .052, .044, .045, .04, .02])
            d = np.maximum(np.abs(x) - w, np.maximum(-.19 - z, z - .09)); taco = .006 * ((np.abs(z * 62 % 1 - .5) < .16) & (y < -.088)) + .003 * (np.abs(np.abs(y + .075) - .0) < .0016)
            alto = np.maximum(-.1 + .006 * np.clip((-.13 - z) / .05, 0, 1) ** 2 * 2 - y, y + .066); alto = np.maximum(alto, .02 * ((z > -.012) & (z < .02) & (y < -.092)))
            return np.maximum(d * .8 + taco, alto)
        esculpido('suela', 'rubber', bo, suela, [-.07, -.108, -.2], [.07, -.055, .1], .0036, [620, 160, 50], liso=45)
        if Q == 0:
            esculpido('puntera', 'black', bo, lambda P: np.maximum(np.abs(elip(P, (0, -.055, -.125), (.0525, .0375, .0635))) - .0022, np.maximum(P[..., 2] + .142, P[..., 1] + .036)), [-.07, -.08, -.2], [.07, -.02, -.12], .0036, [200, 0, 0])
            for k in range(7):
                y = -.012 + k * .0195; z = -.0665 + .0255 * min(1, k / 2.2) ** .7 - .001 * k; tubo('black', bo, [(-.024, y + .004, z + .012), (0, y - .002, z), (.024, y + .004, z + .012)], .0024, 5, 3)
                for q in (-1, 1): torno('steel', bo, [(-.003, .0036), (.0, .0036)], (q * .026, y + .004, z + .012), 'z', 8)
        # Hombrera balística: dos capas de tela rígida que abrazan el hombro y ensanchan la silueta.
        def hombro(P, g=0., y0=-.112, c=(0, 0, 0)):
            e = elip(P, (s * .01, -.038, 0), (.0755 + g, .094 + g, .081 + g)); return np.maximum(np.maximum(np.abs(e) - .0072, y0 + .35 * np.abs(P[..., 2]) - P[..., 1]), np.maximum(-P[..., 0] * s - .006, P[..., 1] - .046))
        esculpido('hombro%d' % i, 'web', ar, lambda P: hombro(P) - .001, [-.12, -.15, -.12], [.12, .08, .12], .0046, [620, 200, 60])
        esculpido('hombro_b%d' % i, 'trim', ar, lambda P: hombro(P, .005, -.056) - .001, [-.12, -.15, -.12], [.12, .08, .12], .0046, [420, 130, 0])
        # Brazalete de color del bando, codera y parche del hombro.
        (bx, bz), (rx, rz) = manga(ar, -.2); print('manga', bx, bz, rx, rz)
        def brazo(P): return np.maximum(np.abs(np.sqrt(((P[..., 0] - bx) / rx) ** 2 + ((P[..., 2] - bz) / rz) ** 2) - 1) * min(rx, rz) - .0035, np.abs(P[..., 1] + .2) - .0165) - .001
        esculpido('brazal', 'band', ar, brazo, [-.09, -.24, -.09], [.09, -.16, .09], .0046, [300, 100, 44])
        acolchado('velcro', ar, (s * .0835, -.084, 0), (.006, .036, .05), .002, (0, 0, -s * .5)); acolchado('band', ar, (s * .0865, -.08, 0), (.005, .022, .036), .0012, (0, 0, -s * .5)) if Q < 2 else None
        def codo(P):
            e = np.sqrt((P[..., 0] / .05) ** 2 + ((P[..., 1] + .012) / .066) ** 2 + ((P[..., 2] - .04) / .034) ** 2) - 1; return np.maximum(e * .034, .038 - P[..., 2])
        esculpido('codo', 'trim', sl, codo, [-.07, -.09, .02], [.07, .07, .09], .004, [240, 90, 0])
        def puno(P): return np.maximum(np.abs(np.sqrt(P[..., 0] ** 2 + P[..., 2] ** 2) - .043) - .0055, np.abs(P[..., 1] + .275) - .015) - .001
        esculpido('puno', 'trim', sl, puno, [-.06, -.31, -.06], [.06, -.24, .06], .0042, [220, 80, 30])
        if Q: # De cerca las manos son los guantes articulados del juego.
            def mano(P):
                d = elip(P, (0, -.012, .012), (.034, .036, .05))
                for k in range(4): d = une(d, cono(P, (s * -.03, -.03 + .0, -.03 + k * .021), (s * .012, -.045, -.034 + k * .021), .0115, .0105), .007)
                return une(d, cono(P, (s * -.03, .02, .02), (s * -.018, .024, -.03), .0125, .0105), .01)
            esculpido('mano%d' % i, 'leather', ha, mano, [-.07, -.08, -.07], [.07, .06, .08], .0048, [0, 300, 60])

def manga(b, y):
    """Centro y radios de la manga ya simulada a esa altura del hueso: el brazalete la abraza justo."""
    R, o = REST[b]; L = (TELA - o) @ R; m = (np.abs(L[:, 1] - y) < .014) & (np.hypot(L[:, 0], L[:, 2]) < .1) & (DE == b); q = L[m][:, [0, 2]]
    a, z = np.percentile(q, 3, 0), np.percentile(q, 97, 0); return (a + z) / 2, (z - a) / 2 + .0015
def armar():
    global N, Q, TELA, DE
    ropa = simular(); niveles = []; TELA = arrays(ropa)[0]; hu, pe = pesos_cuerpo(TELA); DE = hu[np.arange(len(hu)), pe.argmax(1)]
    for q, tris in enumerate((8200, 2300, 720)):
        Q, N = q, Nivel(); me = reducir(ropa.copy(), tris); v, _ = arrays(me); hu, pe = pesos_cuerpo(v); N.pon(me, 'cloth', hu, pe, 180)
        cabeza(); torso(); cintura(); miembros(); niveles.append(N)
        print('nivel', q, {c: sum(len(p[1]) for p in N.p if p[3] == c) for c in {p[3] for p in N.p}}, flush=True)
    return niveles

if __name__ == '__main__':
    t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True)
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'modelos'); os.makedirs(d, exist_ok=True)
    escribir(armar(), os.path.join(d, 'soldado.bin')); print('%.0f s' % (time.time() - t0))
