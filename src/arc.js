// Trayectoria de la granada: puntos que corren por el arco y un aro donde va a caer.
import * as T from 'three';
import { height } from './map.js';
export function makeArc(scene) {
  const N = 46,
    dots = new T.InstancedMesh(
      new T.SphereGeometry(1, 8, 6),
      new T.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.85, depthWrite: false, fog: false }),
      N,
    ),
    mat = new T.MeshBasicMaterial({ color: 0xffb64a, transparent: true, opacity: 0.9, depthWrite: false, side: T.DoubleSide, fog: false }),
    ring = new T.Group(),
    m = new T.Matrix4(),
    p = new T.Vector3(),
    q = new T.Quaternion(),
    s = new T.Vector3();
  const outer = new T.Mesh(new T.RingGeometry(0.4, 0.46, 40).rotateX(-Math.PI / 2), mat),
    inner = new T.Mesh(new T.CircleGeometry(0.075, 20).rotateX(-Math.PI / 2), mat),
    pulse = new T.Mesh(new T.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2), mat.clone());
  // Cuatro marcas en cruz sobre el aro.
  for (let i = 0; i < 4; i++) {
    const t = new T.Mesh(new T.PlaneGeometry(0.035, 0.16).rotateX(-Math.PI / 2).translate(0, 0, -0.56).rotateY((i * Math.PI) / 2), mat);
    ring.add(t);
  }
  ring.add(outer, inner, pulse);
  dots.frustumCulled = false;
  dots.visible = ring.visible = false;
  dots.renderOrder = ring.renderOrder = 5;
  scene.add(dots, ring);
  let shown = 0;
  return {
    show(path, cam, t) {
      if (!path || path.length < 3) {
        dots.visible = ring.visible = false;
        shown = 0;
        return;
      }
      // Se despliega desde la mano en un instante.
      shown = Math.min(1, shown + 0.09);
      const last = (path.length - 1) * shown,
        flow = (t * 1.7) % 1;
      let n = 0;
      for (let i = 0; i < N; i++) {
        const u = ((i + flow) / N) * last;
        if (u < 0.6) continue;
        const a = path[Math.floor(u)],
          b = path[Math.min(path.length - 1, Math.floor(u) + 1)],
          k = u % 1;
        p.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
        const r = Math.max(0.011, p.distanceTo(cam.position) * 0.0031) * Math.min(1, u / 3);
        dots.setMatrixAt(n++, m.compose(p, q, s.setScalar(r)));
      }
      dots.count = n;
      dots.instanceMatrix.needsUpdate = true;
      dots.visible = true;
      const [x, y, z] = path.end;
      ring.position.set(x, Math.max(y - 0.02, height(x, z) + 0.05), z);
      ring.scale.setScalar((0.8 + Math.min(0.9, ring.position.distanceTo(cam.position) * 0.022)) * shown);
      const b = (t * 0.9) % 1;
      pulse.scale.setScalar(0.5 + 0.9 * b);
      pulse.material.opacity = 0.6 * (1 - b);
      ring.rotation.y = t * 0.5;
      ring.visible = true;
    },
  };
}
