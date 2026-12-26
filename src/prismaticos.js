// Prismáticos de 10 aumentos: los lleva todo el mundo. Acá están el modelo, la máscara que se ve por dentro, el
// telémetro y adónde van las manos. main.js decide cuándo se levantan (ctl.larga) y mueve la cámara.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const { min, max, PI, round } = Math;
export const AUMENTO = 10;
export const SUBIR = 0.42; // segundos en llevarlos a los ojos
export const OJOS = [0, 0.006, -0.13]; // entre los ojos, en el hueso de la cabeza
// De la subida (0 a 1): manos hasta la mitad, oscuro un instante y ya se mira por los tubos.
export const MIRANDO = 0.72;
const LEJOS = 55; // metros desde donde ya no se dibujan en las manos de otro
let mallas = null;
// Dos tubos torneados que se abren hacia adelante, el puente con su eje y los oculares de goma.
function modelo(lados) {
  const goma = [],
    vidrio = [];
  for (const s of [-1, 1]) {
    const tubo = new T.LatheGeometry([[0.0001, -0.052], [0.017, -0.052], [0.0185, -0.047], [0.0165, -0.03], [0.02, -0.02], [0.0225, 0.012], [0.0275, 0.03], [0.0295, 0.076], [0.0275, 0.08], [0.0255, 0.074]].map(([r, z]) => new T.Vector2(r, z)), lados);
    tubo.rotateX(-PI / 2).translate(s * 0.034, 0, 0); // la boca ancha, hacia -z
    goma.push(tubo);
    vidrio.push(new T.CircleGeometry(0.0125, lados).translate(s * 0.034, 0, 0.0525));
    vidrio.push(new T.CircleGeometry(0.0256, lados).rotateY(PI).translate(s * 0.034, 0, -0.0735));
  }
  const puente = new T.CylinderGeometry(0.009, 0.009, 0.075, max(6, lados - 4)).rotateX(PI / 2).translate(0, 0.008, -0.012),
    rueda = new T.CylinderGeometry(0.0125, 0.0125, 0.018, max(6, lados)).rotateX(PI / 2).translate(0, 0.012, 0.012);
  const brazo = new T.CapsuleGeometry(0.0075, 0.045, 2, 6).rotateZ(PI / 2).translate(0, 0.006, -0.026);
  goma.push(puente, rueda, brazo);
  const junta = (l) => mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)));
  return [junta(goma), junta(vidrio)];
}
export function prismaticos() {
  if (!mallas) {
    const goma = new T.MeshStandardMaterial({ color: 0x2c3029, roughness: 0.82, metalness: 0.1 }),
      vidrio = new T.MeshStandardMaterial({ color: 0x3a2b52, roughness: 0.06, metalness: 0.9, envMapIntensity: 1.6 });
    mallas = [14, 8].map((n) => ({ g: modelo(n), goma, vidrio }));
  }
  const root = new T.Group();
  for (const { g, goma, vidrio } of mallas) {
    const l = new T.Group();
    l.add(new T.Mesh(g[0], goma), new T.Mesh(g[1], vidrio));
    l.children[0].castShadow = true;
    root.add(l);
  }
  root.nivel = (far) => {
    root.visible = far < LEJOS;
    root.children[0].visible = far < 9;
    root.children[1].visible = far >= 9;
  };
  return root;
}
const Q = new T.Quaternion(),
  E = new T.Euler(),
  P = new T.Vector3();
// Los de otro soldado, o los propios vistos de afuera. ojos: punto entre los ojos del modelo; u: subida. Devuelve las
// manos (para grab).
export function enManos(root, ojos, { yaw, pitch }, u, far) {
  const k = u * u * (3 - 2 * u),
    a = max(-0.9, min(0.9, pitch)),
    e = E.set(a * k - 0.5 * (1 - k), yaw, 0, 'YXZ');
  Q.setFromEuler(e);
  // Del pecho a los ojos.
  P.set(0, 0, -0.085).applyQuaternion(Q);
  root.position.set(ojos.x + P.x, ojos.y + P.y - 0.34 * (1 - k), ojos.z + P.z);
  root.quaternion.copy(Q);
  root.nivel(far);
  const mano = (s) => (P.set(s * 0.068, -0.035, 0.005).applyQuaternion(Q), { x: root.position.x + P.x, y: root.position.y + P.y, z: root.position.z + P.z, w: k });
  return { k, L: mano(-1), R: mano(1) };
}
// En primera persona: suben desde abajo hasta taparle los ojos.
export function enLosOjos(root, cam, u) {
  const k = max(0, min(1, (u - 0.14) / 0.5)),
    s = k * k * (3 - 2 * k),
    at = (a, b, c) => P.set(a, b, c).applyMatrix4(cam.matrixWorld),
    y = -0.42 + 0.405 * s,
    z = -0.36 + 0.15 * s;
  at(0, y, z);
  root.position.copy(P);
  root.quaternion.copy(cam.quaternion).multiply(Q.setFromEuler(E.set(-0.75 * (1 - s), 0, 0)));
  root.nivel(0);
  const mano = (d) => (at(d * 0.078, y - 0.035, z - 0.01), { x: P.x, y: P.y, z: P.z, w: 1 });
  return { L: mano(-1), R: mano(1) };
}
// Lo que se ve por dentro: los dos círculos que se juntan, la retícula en milésimas, el rumbo y la distancia.
export function visor(padre) {
  const el = document.createElement('div');
  el.id = 'larga10';
  el.hidden = true;
  const marcas = [];
  for (let i = -5; i <= 5; i++) if (i) marcas.push(`<path d="M${i * 9} ${i % 5 ? -2 : -4}V${i % 5 ? 2 : 4}"/>`), i < 5 && i > -4 && marcas.push(`<path d="M${i % 5 ? -2 : -4} ${i * 9}H${i % 5 ? 2 : 4}"/>`);
  el.innerHTML =
    '<svg class="lgMira" viewBox="-60 -60 120 120" aria-hidden="true"><path d="M-52 0H-3M3 0H52M0 3V42M0 -3V-30"/>' + marcas.join('') + '<circle r=".7"/></svg>' +
    '<div class="lgDatos"><b></b><span></span><i>×' + AUMENTO + '</i></div>';
  padre.prepend(el);
  const [dist, rumbo] = el.querySelectorAll('.lgDatos b, .lgDatos span');
  let abre = -1;
  return {
    // u: subida. Se abre como un iris apenas los ojos llegan al vidrio.
    ver(u) {
      const k = max(0, min(1, (u - MIRANDO) / (1 - MIRANDO))),
        negro = max(0, min(1, (u - 0.45) / 0.2));
      el.hidden = negro <= 0;
      const n = round(k * 100) + round(negro * 100) * 1000;
      if (n === abre) return;
      abre = n;
      el.style.setProperty('--k', k.toFixed(2));
      el.style.opacity = negro.toFixed(2);
    },
    datos(metros, yaw) {
      const g = ((round((-yaw * 180) / PI) % 360) + 360) % 360,
        a = metros < 900 ? round(metros) + ' m' : '— m',
        b = String(g).padStart(3, '0') + '° ' + ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][round(g / 45) % 8];
      if (dist.textContent !== a) dist.textContent = a;
      if (rumbo.textContent !== b) rumbo.textContent = b;
    },
  };
}

