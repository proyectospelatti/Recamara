# Busca piezas que quedaron flotando: arma cada modelo y comprueba que toda pieza toque a las demás.
#   python blender/revisar.py [nombre…]
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, taller as T, armas, accesorios, equipo
from mathutils.bvhtree import BVHTree
from mathutils import Vector
AIRE = .0004
def revisar(nombre, f):
    T.LITE = False; f(); G = {}
    for i, (n, m, c, me, d) in enumerate(T.PIECES): G.setdefault('mag' if n.startswith('mag') else n, []).append((n, m, c, me))
    todo = [(n, m, c, me) for l in G.values() for n, m, c, me in l if n not in ('mag/ext',)]
    P = []
    for n, m, c, me in todo:
        me.calc_loop_triangles(); V = [v.co.copy() for v in me.vertices]; F = [tuple(t.vertices) for t in me.loop_triangles]
        if not F: continue
        lo = Vector([min(v[k] for v in V) for k in range(3)]); hi = Vector([max(v[k] for v in V) for k in range(3)]); P.append((n, m, c, V, BVHTree.FromPolygons(V, F), lo, hi))
    pa = list(range(len(P)))
    def r(i):
        while pa[i] != i: pa[i] = pa[pa[i]]; i = pa[i]
        return i
    for i in range(len(P)):
        for j in range(i):
            if r(i) == r(j): continue
            a, b = P[i], P[j]
            if any(a[5][k] > b[6][k] + AIRE or b[5][k] > a[6][k] + AIRE for k in range(3)): continue
            ok = bool(a[4].overlap(b[4]))
            if not ok:
                for A, B in ((a, b), (b, a)):
                    for v in A[3][::max(1, len(A[3]) // 400)]:
                        q = B[4].find_nearest(v)
                        if q[0] is not None and (q[3] < AIRE or (v - q[0]).dot(q[1]) < 0 and all(B[5][k] < v[k] < B[6][k] for k in range(3))): ok = True; break
                    if ok: break
            if ok: pa[r(i)] = r(j)
    gr = {}
    for i in range(len(P)): gr.setdefault(r(i), []).append(i)
    big = max(gr.values(), key=lambda l: sum(len(P[i][3]) for i in l)); mal = 0
    for g in gr.values():
        if g is big: continue
        for i in g: n, m, c, V, _, lo, hi = P[i]; mal += 1; print(f'{nombre}: {n} {m} {c:06x} x {lo[0]:.4f}..{hi[0]:.4f} y {lo[1]:.4f}..{hi[1]:.4f} z {lo[2]:.4f}..{hi[2]:.4f}')
    T.PIECES.clear(); return mal
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); n = 0
    for k, f in armas.ARMAS + equipo.MODELOS + accesorios.MODELOS:
        if len(sys.argv) < 2 or k in sys.argv[1:]: n += revisar(k, f)
    print('piezas sueltas:', n)
