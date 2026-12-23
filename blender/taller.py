# Taller: piezas básicas para modelar en Blender por código y exportarlas al juego.
# Coordenadas del juego: x a la derecha, y arriba, z hacia atrás (el cañón apunta a -z), en metros.
import bpy, bmesh, json, math, struct
import numpy as np
from mathutils import Vector, Matrix

LITE = False          # versión liviana: sin biseles y con menos lados
PIECES = []           # (nodo, material, color, malla, desgaste)
NODE = ''

def nodo(n):
    global NODE
    NODE = n

def seg(n):
    return max(6, int(n * 0.36)) if LITE else n

# ---------- Perfiles ----------
def redondear(pts):
    """Puntos (a, b[, radio]) -> polígono con las esquinas en arco."""
    out, n = [], len(pts)
    for i, p in enumerate(pts):
        r = p[2] if len(p) > 2 else 0
        P = Vector(p[:2])
        if not r:
            out.append(P); continue
        A, B = Vector(pts[i - 1][:2]) - P, Vector(pts[(i + 1) % n][:2]) - P
        la, lb = A.length, B.length
        A.normalize(); B.normalize()
        ang = A.angle(B)
        if ang > 3.1: out.append(P); continue
        d = min(r / math.tan(ang / 2), la * .49, lb * .49)
        r = d * math.tan(ang / 2)
        s, e = P + A * d, P + B * d
        c = P + (A + B).normalized() * (r / math.sin(ang / 2))
        a0, a1 = math.atan2(*(s - c).yx), math.atan2(*(e - c).yx)
        da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        k = max(1, int(abs(da) / (0.7 if LITE else 0.3)))
        out += [c + Vector((math.cos(a0 + da * j / k), math.sin(a0 + da * j / k))) * r for j in range(k + 1)]
    lim = [out[0]]
    for p in out[1:]:
        if (p - lim[-1]).length > 1e-5: lim.append(p)
    if (lim[0] - lim[-1]).length < 1e-5: lim.pop()
    return lim

def curva(pts, k=6):
    """Catmull-Rom por los puntos (2D o 3D)."""
    if LITE: k = max(1, k // 3)
    P = [Vector(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for j in range(k):
            t = j / k
            out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]

def banda(path, th, k=6):
    """Tira de espesor th que sigue una curva (z, y): guardamontes, varillas planas."""
    c = curva(path, k); L, R = [], []
    for i, p in enumerate(c):
        t = (c[min(i + 1, len(c) - 1)] - c[max(i - 1, 0)]).normalized()
        n = Vector((-t.y, t.x)) * th / 2
        L.append(p + n); R.append(p - n)
    return [tuple(p) for p in L + R[::-1]]

def malla(pts, h0, h1, eje):
    """Extruye el polígono entre h0 y h1. eje 'x': pts=(z,y). eje 'z': pts=(x,y). eje 'y': pts=(x,z)."""
    f = {'x': lambda a, b, h: (h, b, a), 'z': lambda a, b, h: (a, b, h), 'y': lambda a, b, h: (a, h, b)}[eje]
    bm = bmesh.new()
    A = [bm.verts.new(f(p[0], p[1], h0)) for p in pts]
    B = [bm.verts.new(f(p[0], p[1], h1)) for p in pts]
    bm.faces.new(A); bm.faces.new(B[::-1])
    for i in range(len(A)):
        j = (i + 1) % len(A)
        bm.faces.new((A[j], A[i], B[i], B[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free()
    return me

def objeto(me):
    o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o); return o

def cerrar(me, mat, col, bisel=0, cortes=(), vueltas=2, angulo=38, giro=None, desgaste=True, simple=False):
    """Resta los cortes, bisela, calcula normales y guarda la pieza."""
    o = objeto(me)
    for c in cortes:
        if c is None: continue
        co = objeto(c); m = o.modifiers.new('c', 'BOOLEAN'); m.object = co; m.solver = 'EXACT'; m.operation = 'DIFFERENCE'
    if bisel and not LITE:
        me.materials.append(None); me.materials.append(None)
        m = o.modifiers.new('b', 'BEVEL'); m.width = bisel; m.segments = vueltas; m.limit_method = 'ANGLE'
        m.angle_limit = math.radians(angulo); m.use_clamp_overlap = True; m.material = 1 if desgaste else -1
    dg = bpy.context.evaluated_depsgraph_get()
    r = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    if giro is not None: r.transform(giro)
    r.shade_smooth(); r.set_sharp_from_angle(angle=math.radians(34 if LITE else 52))
    if not LITE and not simple:
        q = objeto(r); w = q.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 60
        dg = bpy.context.evaluated_depsgraph_get(); r2 = bpy.data.meshes.new_from_object(q.evaluated_get(dg), depsgraph=dg); r = r2
    PIECES.append((NODE, mat, col, r, desgaste and mat in ('metal', 'steel')))
    return r

def gira(pivote, rx=0, ry=0, rz=0):
    p = Vector(pivote)
    return Matrix.Translation(p) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Translation(-p)

# ---------- Piezas ----------
def lado(mat, col, pts, w, bisel=.0015, x=0, **k):
    """Perfil visto de costado (z, y[, radio]) con ancho w centrado en x."""
    return cerrar(malla(redondear(pts), x - w / 2, x + w / 2, 'x'), mat, col, bisel, **k)
def _dist(px, py, seg):
    """Distancia de cada punto al contorno (segmentos ax, ay, bx, by)."""
    d = np.full(len(px), 9.)
    for i in range(0, len(seg), 64):
        a = seg[i:i + 64]; ex, ey = a[:, 2] - a[:, 0], a[:, 3] - a[:, 1]; l = np.maximum(ex * ex + ey * ey, 1e-14)
        wx, wy = px[:, None] - a[None, :, 0], py[:, None] - a[None, :, 1]; t = np.clip((wx * ex + wy * ey) / l, 0, 1)
        d = np.minimum(d, np.sqrt((wx - t * ex) ** 2 + (wy - t * ey) ** 2).min(1))
    return d
def _dentro(px, py, pol):
    r = np.zeros(len(px), bool); n = len(pol)
    for i in range(n):
        (ax, ay), (bx, by) = pol[i], pol[(i + 1) % n]
        if ay != by: r ^= ((ay > py) != (by > py)) & (px < (bx - ax) * (py - ay) / (by - ay) + ax)
    return r
def talla(mat, col, pts, w, r, x=0, huecos=(), paso=.006, canto=.12, cono=0, panza=0, forma=None, **k):
    """Pieza tallada: el perfil (z, y) no se estira plano, se redondea como una pieza limada a mano. El
    ancho crece desde el contorno en cuarto de elipse a lo largo de r y termina con una panza suave.
    huecos: agujeros pasantes, con el borde igual de redondeado. cono: cuánto más angosta es arriba.
    forma(z, y): factor de ancho propio de la pieza."""
    from mathutils.geometry import delaunay_2d_cdt
    loops = []
    for j, p in enumerate([pts, *huecos]):
        q = redondear(p); q = [Vector(a) for a, b in zip(q, q[1:] + q[:1]) if (Vector(a) - Vector(b)).length > 1e-5]
        d = []
        for a, b in zip(q, q[1:] + q[:1]):
            n = max(1, round((b - a).length / (paso * .8))); d += [a.lerp(b, i / n) for i in range(n)]
        ar = sum(a.x * b.y - b.x * a.y for a, b in zip(d, d[1:] + d[:1])); loops.append(d if (ar > 0) == (j == 0) else d[::-1])
    seg = np.array([(a.x, a.y, b.x, b.y) for l in loops for a, b in zip(l, l[1:] + l[:1])])
    P = [p for l in loops for p in l]; nb = len(P); E = []; o = 0
    for l in loops: E += [(o + i, o + (i + 1) % len(l)) for i in range(len(l))]; o += len(l)
    # Anillos en la zona curva y una grilla más abierta adentro.
    ext = []
    ang = (.22, .5, .85, 1.2, math.pi / 2)
    for t in ang:
        q = r * (1 - math.cos(t))
        for l in loops:
            n = len(l)
            for i in range(0, n):
                tg = (l[(i + 1) % n] - l[i - 1]); tg = tg.normalized() if tg.length > 1e-9 else Vector((1, 0)); ext.append((l[i].x - tg.y * q, l[i].y + tg.x * q, q))
    xs = [p.x for p in loops[0]]; ys = [p.y for p in loops[0]]; g = paso * 1.5
    for i in range(int((max(xs) - min(xs)) / g) + 1):
        for j in range(int((max(ys) - min(ys)) / g) + 1): ext.append((min(xs) + (i + (j % 2) * .5) * g, min(ys) + j * g, r + g * .45))
    e = np.array(ext); ins = _dentro(e[:, 0], e[:, 1], loops[0])
    for h in loops[1:]: ins &= ~_dentro(e[:, 0], e[:, 1], h)
    ds = _dist(e[:, 0], e[:, 1], seg); keep = ins & (ds > e[:, 2] * .93) & (ds > r * .015); cel = set()
    for (a, b, q), ok in zip(ext, keep):
        c = (round(a / (paso * .33)), round(b / (paso * .33)))
        if ok and c not in cel: cel.add(c); P.append(Vector((a, b)))
    V, _, F, *_ = delaunay_2d_cdt([Vector((p.x, p.y)) for p in P], E, [], 0, 1e-7)
    A = np.array([(v.x, v.y) for v in V]); d = _dist(A[:, 0], A[:, 1], seg); top = max(d.max(), 1e-6)
    u = np.clip(d / r, 0, 1); f = canto + (1 - canto) * np.sqrt(np.maximum(0, 1 - (1 - u) ** 2)); f *= 1 - panza * (1 - np.clip(d / top, 0, 1)) ** 2
    if cono: ym = (min(ys) + max(ys)) / 2; f *= 1 - cono * np.clip((A[:, 1] - ym) / max(1e-6, max(ys) - ym), -1, 1)
    if forma: f *= np.array([forma(a, b) for a, b in A])
    cen = np.array([[sum(A[i][0] for i in t) / 3, sum(A[i][1] for i in t) / 3] for t in F]); ok = _dentro(cen[:, 0], cen[:, 1], loops[0])
    for h in loops[1:]: ok &= ~_dentro(cen[:, 0], cen[:, 1], h)
    bm = bmesh.new(); L = [bm.verts.new((-w / 2 * q, b, a)) for (a, b), q in zip(A, f)]; R = [bm.verts.new((w / 2 * q, b, a)) for (a, b), q in zip(A, f)]
    cnt = {}
    for t, y in zip(F, ok):
        if not y: continue
        bm.faces.new([L[i] for i in t]); bm.faces.new([R[i] for i in t][::-1])
        for a, b in zip(t, (*t[1:], t[0])): cnt[(a, b)] = 1
    for a, b in cnt:
        if (b, a) not in cnt: bm.faces.new((L[b], L[a], R[a], R[b]))
    for v in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free()
    if x: me.transform(Matrix.Translation((x, 0, 0)))
    k.pop('bisel', 0); k.pop('vueltas', 0); return cerrar(me, mat, col, 0, simple=True, **k)
def frente(mat, col, pts, z0, z1, bisel=.0015, **k):
    """Sección vista de frente (x, y[, radio]) estirada de z0 a z1."""
    return cerrar(malla(redondear(pts), z0, z1, 'z'), mat, col, bisel, **k)
def planta(mat, col, pts, y0, y1, bisel=.0015, **k):
    return cerrar(malla(redondear(pts), y0, y1, 'y'), mat, col, bisel, **k)

def torno_malla(pts, c, n, eje='z'):
    n = seg(n); bm = bmesh.new(); rings = []
    f = {'z': lambda a, r, t: (c[0] + r * math.cos(t), c[1] + r * math.sin(t), a), 'x': lambda a, r, t: (a, c[0] + r * math.cos(t), c[1] + r * math.sin(t)),
         'y': lambda a, r, t: (c[0] + r * math.cos(t), a, c[1] + r * math.sin(t))}[eje]
    for a, r in pts:
        rings.append([bm.verts.new(f(a, max(r, 1e-5), 2 * math.pi * i / n)) for i in range(n)])
    for A, B in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); return me
def torno(mat, col, pts, c=(0, .09), n=28, eje='z', bisel=0, **k):
    """Pieza torneada: pts=(posición en el eje, radio)."""
    return cerrar(torno_malla(pts, c, n, eje), mat, col, bisel, simple=True, desgaste=False, **k)
def pasador(col, z, y, r, w, x=0, mat='steel'):
    """Perno que asoma a los dos lados, con el borde achaflanado."""
    c = r * .25
    torno(mat, col, [(x - w / 2, r - c), (x - w / 2 + c, r), (x + w / 2 - c, r), (x + w / 2, r - c)], (y, z), 14, 'x')
def cano(mat, col, path, r, n=10, k=6, r1=None):
    """Tubo que sigue una curva 3D."""
    c = curva(path, k); n = seg(n); bm = bmesh.new(); rings = []; up = None
    for i, p in enumerate(c):
        t = (c[min(i + 1, len(c) - 1)] - c[max(i - 1, 0)]).normalized()
        if up is None: up = Vector((0, 1, 0)) if abs(t.y) < .9 else Vector((1, 0, 0))
        s = t.cross(up).normalized(); up = s.cross(t).normalized()
        q = r if r1 is None else r + (r1 - r) * i / (len(c) - 1)
        rings.append([bm.verts.new(p + (s * math.cos(2 * math.pi * j / n) + up * math.sin(2 * math.pi * j / n)) * q) for j in range(n)])
    for A, B in zip(rings, rings[1:]):
        for i in range(n): bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    bm.faces.new(rings[0]); bm.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free()
    return cerrar(me, mat, col, simple=True, desgaste=False)

# Herramientas de corte (devuelven mallas para el parámetro cortes).
def c_cilindro(eje, c, r, a, b, n=20): return torno_malla([(a, r), (b, r)], c, n, eje)
def c_lado(pts, a, b): return malla(redondear(pts), a, b, 'x')
def c_frente(pts, a, b): return malla(redondear(pts), a, b, 'z')
def ranura(z0, z1, y0, y1, a, b):
    """Ranura con puntas redondas que atraviesa de x=a a x=b."""
    r = min(abs(z1 - z0), abs(y1 - y0)) * .49
    return c_lado([(z0, y0, r), (z1, y0, r), (z1, y1, r), (z0, y1, r)], a, b)

def rect(x0, x1, y0, y1, r=0): return [(x0, y0, r), (x1, y0, r), (x1, y1, r), (x0, y1, r)]

# ---------- Exportar ----------
PALETA = []
def color(c, claro=1.0):
    r, g, b = (c >> 16) & 255, (c >> 8) & 255, c & 255
    h = tuple(min(255, int(v * claro + (9 if claro > 1 else 0))) for v in (r, g, b))
    if h not in PALETA: PALETA.append(h)
    return PALETA.index(h)
def exportar(buf, tabla, arma):
    """Junta las piezas por nodo y material, sin vértices repetidos."""
    grupos = {}
    for n, m, c, me, d in PIECES: grupos.setdefault((n, m), []).append((c, me, d))
    tot = 0
    for (n, m), lista in grupos.items():
        V, I, idx = [], [], {}
        for c, me, d in lista:
            base, claro = color(c), color(c, 1.55) if d else 0
            me.calc_loop_triangles(); nor = me.corner_normals
            for t in me.loop_triangles:
                fn = t.normal; e = max(range(3), key=lambda i: abs(fn[i]))
                col = claro if d and t.material_index == 1 else base
                for li in t.loops:
                    co = me.vertices[me.loops[li].vertex_index].co; nn = nor[li].vector
                    q = tuple(max(-32767, min(32767, round(x * 32767))) for x in co) + tuple(round(x * 127) for x in nn) + (e, col)
                    if q not in idx: idx[q] = len(V); V.append(q)
                    I.append(idx[q])
        assert len(V) < 65536
        tot += len(I) // 3
        while len(buf) % 4: buf.append(0)
        a = np.array(V, np.int32); off = len(buf)
        buf.extend(a[:, :3].astype('<i2').tobytes()); buf.extend(a[:, 3:6].astype('i1').tobytes()); buf.extend(a[:, 6:8].astype('u1').tobytes())
        while len(buf) % 4: buf.append(0)
        io = len(buf); buf.extend(np.array(I, '<u2').tobytes())
        tabla.append([arma, n, m, off, len(V), io, len(I)])
    PIECES.clear()
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)
    return tot
