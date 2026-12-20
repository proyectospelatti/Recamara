import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export const V = (...p) => new T.Vector3(...p),
  rad = Math.PI / 2,
  group = () => new T.Group();
let tex;
function grain() {
  if (tex) return tex;
  let a = new Uint8Array(128 * 128 * 4),
    s = 42;
  for (let i = 0; i < a.length; i += 4) {
    s = (s * 16807) % 2147483647;
    let v = 202 + Math.floor((54 * s) / 2147483647);
    a.set([v, v, v, 255], i);
  }
  tex = new T.DataTexture(a, 128, 128);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipMapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
export function parts() {
  let g = [];
  function add(geo, c, p, r) {
    if (!geo.index) {
    } else {
      let tmp = geo;
      geo = tmp.toNonIndexed();
      tmp.dispose();
    }
    let col = new T.Color(c),
      a = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) col.toArray(a, i);
    geo.setAttribute('color', new T.BufferAttribute(a, 3));
    if (r instanceof T.Quaternion) geo.applyQuaternion(r);
    else if (r) geo.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...r)));
    geo.translate(...p);
    g.push(geo);
  }
  function b(c, p, d, r, k = 0) {
    add(k ? new RoundedBoxGeometry(...d, 1, k) : new T.BoxGeometry(...d), c, p, r);
  }
  function e(c, p, d, r, n = 12) {
    add(new T.SphereGeometry(1, n, Math.round(n * 0.7)).scale(...d), c, p, r);
  }
  function rod(c, a, z, r, t = r, n = 12) {
    let u = V(...a),
      v = V(...z),
      l = u.distanceTo(v),
      q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), v.clone().sub(u).normalize());
    add(new T.CylinderGeometry(t, r, l, n), c, u.lerp(v, 0.5).toArray(), q);
  }
  function ring(c, p, R, r, rot = [0, 0, 0], n = 24) {
    add(new T.TorusGeometry(R, r, 7, n), c, p, rot);
  }
  function end(shiny = false) {
    if (!g.length) return new T.Group();
    let geo = mergeGeometries(g);
    g.forEach((o) => o.dispose());
    g = [];
    let m = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        vertexColors: true,
        map: grain(),
        roughness: shiny ? 0.58 : 0.91,
        metalness: shiny ? 0.19 : 0.02,
      }),
    );
    m.receiveShadow = true;
    m.castShadow = true;
    return m;
  }
  return { b, e, rod, ring, end, add };
}
export function label(text, color = '#dbdfc9', font = 'bold 48px monospace') {
  let c = document.createElement('canvas');
  c.width = 512;
  c.height = 80;
  let x = c.getContext('2d');
  x.font = font;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = color;
  x.fillText(text, 256, 40, 510);
  let m = new T.CanvasTexture(c);
  m.colorSpace = T.SRGBColorSpace;
  return new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: m, transparent: true, depthWrite: false }),
  );
}
export function shadow(w, h) {
  let c = document.createElement('canvas');
  c.height = c.width = 64;
  let x = c.getContext('2d'),
    g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#000b');
  g.addColorStop(0.52, '#0008');
  g.addColorStop(1, '#0000');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  let obj = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  obj.rotation.x = -rad;
  obj.position.y = 0.06;
  return obj;
}
