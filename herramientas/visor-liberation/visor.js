// Visor de los objetos del modo Liberation. Girar: arrastrar. Acercar: rueda. Flechas: objeto anterior y siguiente.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { surfaceArray } from '../../src/materials.js';
import { photosReady } from '../../src/fotos.js';
import { applyEnv } from '../../src/parts.js';
import { PROPS, GRUPOS } from '../../src/props-liberation.js';
import { moldeEnObra, cortarObra, cargarProps, mallaLib, moldeLib, materialLib, sombraCalada, hayProp, abrirGrupo } from '../../src/props-liberation-mallas.js';

const $ = (id) => document.getElementById(id),
  lienzo = $('c'),
  r = new T.WebGLRenderer({ canvas: lienzo, antialias: true, preserveDrawingBuffer: true });
r.toneMapping = T.ACESFilmicToneMapping;
r.shadowMap.enabled = true;
r.shadowMap.type = T.PCFSoftShadowMap;
surfaceArray(r, +new URLSearchParams(location.search).get('lado') || 1024);
const s = new T.Scene(),
  cam = new T.PerspectiveCamera(38, 1.6, 0.05, 3000),
  ctl = new OrbitControls(cam, lienzo);
s.background = new T.Color(0xb4c6d2);
s.fog = new T.Fog(0xb4c6d2, 120, 1500);
applyEnv(s, r, false);
s.add(new T.HemisphereLight(0xe1edff, 0xb5a07f, 1.6));
const sol = new T.DirectionalLight(0xffe2b1, 3);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
sol.shadow.normalBias = 0.03;
s.add(sol, sol.target);
const piso = new T.Mesh(new T.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x8d8474, roughness: 1 }));
piso.receiveShadow = true;
s.add(piso);
const puesto = new T.Group();
s.add(puesto);
let actual = null,
  nivel = 0,
  formas = false;

// Persona de 1,8 m para comparar tamaños.
function persona(x, z) {
  const g = new T.Mesh(new T.CapsuleGeometry(0.23, 1.34, 6, 14), new T.MeshStandardMaterial({ color: 0x9aa39a, roughness: 0.9 }));
  g.position.set(x, 0.9, z);
  g.castShadow = true;
  return g;
}
function choques(k) {
  const g = new T.Group();
  for (const c of PROPS[k].col) {
    const geo = c.t === 'caja' ? new T.BoxGeometry(...c.m) : new T.CylinderGeometry(c.r, c.r, c.h, 14),
      m = new T.LineSegments(new T.EdgesGeometry(geo, 20), new T.LineBasicMaterial({ color: (c.pen ?? PROPS[k].pen) ? 0x38d0ff : 0xff5a2a, depthTest: false }));
    m.position.set(c.c[0], c.c[1] + (c.t === 'cil' ? c.h / 2 : 0), c.c[2]);
    m.rotation.y = c.giro || 0;
    m.renderOrder = 9;
    g.add(m);
  }
  return g;
}
function malla(k, n, color) {
  const o = new T.InstancedMesh(moldeLib(k, n), materialLib(), 1);
  o.setMatrixAt(0, new T.Matrix4());
  o.setColorAt(0, new T.Color(color ?? PROPS[k]?.colores?.[0] ?? 0xffffff));
  o.castShadow = o.receiveShadow = true;
  o.frustumCulled = false;
  if (o.geometry.groups.some((g) => g.materialIndex)) o.customDepthMaterial = sombraCalada();
  return o;
}
function luz(centro, radio) {
  sol.target.position.copy(centro);
  sol.position.copy(centro).add(new T.Vector3(-3, 5, -4).normalize().multiplyScalar(radio * 3 + 5));
  Object.assign(sol.shadow.camera, { left: -radio, right: radio, top: radio, bottom: -radio, near: 0.1, far: radio * 7 + 12 });
  sol.shadow.camera.updateProjectionMatrix();
}
const vaciar = () => puesto.children.slice().forEach((o) => puesto.remove(o));
function mostrar(k, n = nivel) {
  vaciar();
  actual = k;
  nivel = n;
  const m = malla(k, n);
  m.geometry.computeBoundingBox();
  const b = m.geometry.boundingBox,
    c = b.getCenter(new T.Vector3()),
    d = b.getSize(new T.Vector3()).length();
  puesto.add(m, persona(b.max.x + 0.6, b.min.z));
  if (formas && PROPS[k]) puesto.add(choques(k));
  luz(c, d * 0.75 + 1);
  ctl.target.copy(c);
  cam.position.set(-0.62, 0.42, -0.75).normalize().multiplyScalar(d * 1.55 + 0.8).add(c);
  ctl.update();
  const p = PROPS[k];
  $('t').textContent = p ? p.nombre : k;
  $('i').textContent = p ? `${p.medidas.join(' × ')} m · triángulos ${p.tris.join(' / ')} · ${p.mat}${p.pen ? ', lo atraviesan las balas' : ''} · ${p.vida ? 'aguanta ' + p.vida : 'no se rompe'}${p.base ? ' · cuesta ' + p.costo : ''}` : '';
  document.querySelectorAll('#l button').forEach((x) => x.classList.toggle('si', x.dataset.k === k));
  document.querySelectorAll('#n button').forEach((x, i) => x.classList.toggle('si', i === n));
}
function lista() {
  $('l').innerHTML = '';
  for (const g of GRUPOS) {
    const h = document.createElement('h2');
    h.textContent = { base: 'Base militar', costa: 'Costa y puerto', ciudad: 'Ciudad y pueblo', campo: 'Campo', obras: 'Obras de Liberation' }[g];
    $('l').append(h);
    for (const k in PROPS)
      if (PROPS[k].grupo === g) {
        const b = document.createElement('button');
        b.textContent = PROPS[k].nombre;
        b.dataset.k = k;
        b.onclick = () => mostrar(k);
        $('l').append(b);
      }
  }
}
function tamaño() {
  const w = innerWidth,
    h = innerHeight;
  r.setSize(w, h, false);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
}
// Para las fotos: un objeto o una fila entera.
window.L = {
  see(k, { n = 0, yaw = -0.7, pitch = 0.38, zoom = 1, col = false, color, w = 800, h = 500, dist, y, suelo = 0 } = {}) {
    vaciar();
    const m = malla(k, n, color);
    m.geometry.computeBoundingBox();
    const b = m.geometry.boundingBox,
      c = b.getCenter(new T.Vector3()),
      d = b.getSize(new T.Vector3()).length();
    puesto.add(m);
    if (d > 1.6) puesto.add(persona(b.max.x + 0.6, b.min.z));
    if (col) puesto.add(choques(k));
    piso.position.y = suelo;
    luz(c, d * 0.75 + 1);
    if (y !== undefined) c.y = y;
    const q = dist ?? (d * 1.3 + 0.4) / zoom;
    cam.position.set(c.x + q * Math.sin(yaw) * Math.cos(pitch), Math.max(suelo + 0.1, c.y + q * Math.sin(pitch)), c.z - q * Math.cos(yaw) * Math.cos(pitch));
    cam.lookAt(c);
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    r.render(s, cam);
    return lienzo.toDataURL('image/jpeg', 0.9);
  },
  abrir: async (url) => abrirGrupo(new Uint8Array(await (await fetch(url)).arrayBuffer())),
  // Varias piezas en el mismo lugar, cada una con cuánto lleva armado: [[nombre, 0..1, x, z, giro], ...].
  obra(partes, { n = 0, ojo = [-9, 5, -12], mira = [0, 1.6, 0], fov = 45, w = 900, h = 560 } = {}) {
    vaciar();
    for (const [k, t = 1, x = 0, z = 0, g = 0] of partes) {
      const geo = moldeEnObra(k, n);
      cortarObra(geo, t);
      const m = new T.Mesh(geo, materialLib());
      m.castShadow = m.receiveShadow = true;
      m.customDepthMaterial = sombraCalada();
      m.position.set(x, 0, z), (m.rotation.y = g);
      puesto.add(m);
    }
    puesto.add(persona(1.6, -5.6), persona(-2.1, -1));
    luz(new T.Vector3(0, 1.5, 0), 11);
    cam.position.set(...ojo), cam.lookAt(...mira), (cam.fov = fov), (cam.aspect = w / h), cam.updateProjectionMatrix();
    r.setSize(w, h, false), r.render(s, cam);
    return lienzo.toDataURL('image/jpeg', 0.9);
  },
  escena: { T, s, cam, r, puesto, luz, vaciar, lienzo, PROPS, sol },
  hayProp,
};
(async () => {
  await cargarProps(GRUPOS.filter((g) => Object.values(PROPS).some((p) => p.grupo === g)), { ruta: 'liberation/' });
  lista();
  window.ready = true;
  await photosReady();
  setTimeout(() => (window.fotos = true), 300);
  if (new URLSearchParams(location.search).has('foto')) return;
  addEventListener('resize', tamaño);
  tamaño();
  document.querySelectorAll('#n button').forEach((b, i) => (b.onclick = () => mostrar(actual, i)));
  $('f').onclick = () => ((formas = !formas), $('f').classList.toggle('si', formas), mostrar(actual));
  addEventListener('keydown', (e) => {
    const t = Object.keys(PROPS),
      d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) mostrar(t[(t.indexOf(actual) + d + t.length) % t.length]);
  });
  mostrar(Object.keys(PROPS)[0]);
  r.setAnimationLoop(() => (ctl.update(), r.render(s, cam)));
})();
