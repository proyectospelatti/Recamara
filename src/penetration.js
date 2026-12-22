// Blindaje del tanque: cada placa tiene su espesor y su inclinación. El proyectil del cañón
// rebota si llega muy rasante, no perfora si el espesor efectivo (espesor / coseno del ángulo
// contra la placa) supera lo que perfora a esa distancia, y si perfora el daño depende de la
// zona. Al perforar puede detonar la munición, y la zona del golpe que destruye el tanque
// decide cómo termina: la torreta vuela, la munición se cocina o solo se incendia.
// Lo usa el servidor (que decide) y el cliente (que muestra los nombres de las zonas).
import { kindOf, lightArmor } from './shared.js';
const { abs, cos, sin, acos, hypot, max, min, PI } = Math;
const unit = (x, y, z) => {
  const l = hypot(x, y, z);
  return [x / l, y / l, z / l];
};

// Proyectil del cañón: perforación a quemarropa, lo que pierde por metro y la ventana de rebote
// (entre esos dos ángulos contra la normal de la placa la chance de rebotar va de 0 a 1).
export const SHELL = { pen: 165, loss: 0.04, ricochet: [64, 80] };
// La explosiva detona al tocar la chapa: casi nunca rebota y rara vez llega a la munición. mul
// ajusta la perforación de cada munición (SHELLS en shared.js).
export const shellSpec = (kind, he) => (he ? { ...SHELL, mul: kind.pen, ricochet: [82, 90], ammo: 0.25 } : { ...SHELL, mul: kind.pen });

// Placas en coordenadas del casco (frente hacia -Z) o de la torreta. n es la normal hacia
// afuera; side: la normal mira al costado del impacto. dmg multiplica el daño al perforar,
// ammo es la chance de detonar la munición al perforar, pop y cook las chances de que, si este
// golpe destruye el tanque, vuele la torreta o se cocine la munición.
export const PLATES = [
  { name: 'GLACIS', mm: 70, n: unit(0, 0.94, -0.34), dmg: 0.85, ammo: 0.02, pop: 0.1, cook: 0.2 },
  { name: 'FRENTE BAJO', mm: 60, n: unit(0, -0.55, -0.83), dmg: 0.95, ammo: 0.04, pop: 0.12, cook: 0.25 },
  { name: 'COSTADO', mm: 45, side: 0, dmg: 1, ammo: 0.07, pop: 0.25, cook: 0.35 },
  { name: 'TRASERA', mm: 25, n: unit(0, 0.12, 1), dmg: 1.3, ammo: 0.01, pop: 0.05, cook: 0.15 },
  { name: 'TECHO', mm: 20, n: [0, 1, 0], dmg: 1.15, ammo: 0.05, pop: 0.2, cook: 0.3 },
  { name: 'TORRETA FRENTE', mm: 150, n: unit(0, 0.34, -0.94), dmg: 1, ammo: 0.06, pop: 0.3, cook: 0.3, turret: true },
  { name: 'TORRETA COSTADO', mm: 45, side: 0.18, dmg: 1.05, ammo: 0.1, pop: 0.35, cook: 0.35, turret: true },
  { name: 'TORRETA TRASERA', mm: 30, n: [0, 0, 1], dmg: 1.15, ammo: 0.3, pop: 0.6, cook: 0.3, turret: true },
  { name: 'TORRETA TECHO', mm: 25, n: [0, 1, 0], dmg: 1.1, ammo: 0.12, pop: 0.35, cook: 0.35, turret: true },
];
// El blindado liviano (IFV) tiene chapas más finas y su cañón perfora menos.
export const LIGHT = { armor: 0.55, pen: 0.65 };
// Muerte por otra cosa (granadas, choques): casi siempre se incendia nomás.
export const OTHER = { pop: 0.05, cook: 0.15 };
// Resultados del impacto
export const RICOCHET = 0,
  BLOCKED = 1,
  PIERCED = 2;
// Cómo terminan los restos
export const WRECK_FIRE = 0,
  WRECK_COOK = 1,
  WRECK_POP = 2;

// Gira (x, z) al marco de un objeto con ese rumbo (la misma convención del servidor).
const toLocal = (x, z, yaw) => [x * cos(yaw) - z * sin(yaw), x * sin(yaw) + z * cos(yaw)];
const toWorld = (x, z, yaw) => [x * cos(yaw) + z * sin(yaw), -x * sin(yaw) + z * cos(yaw)];

// ¿Qué placa recibió el impacto? hit: punto del mundo; dir: dirección del proyectil al llegar.
// Devuelve el índice de la placa y su normal en coordenadas del casco.
export function plateAt(v, hit, dir) {
  // Las medidas de las placas son las del blindado pesado; el liviano se lleva a esa escala.
  const k = kindOf(v),
    sw = 1.55 / (k.w || 1.55),
    sd = 3.35 / (k.d || 3.35);
  let [lx, lz] = toLocal(hit.x - v.x, hit.z - v.z, v.yaw);
  lx *= sw;
  lz *= sd;
  const ly = hit.y - v.y,
    dy = dir.y;
  // Torreta: por encima del techo del casco y dentro de su huella (gira con la torreta).
  const ty = v.ty || 0,
    [tx, tz] = toLocal(lx, lz, ty);
  if (ly > 1.58 && abs(tx) < 1.15 && tz > -1.5 && tz < 2) {
    const fx = abs(tx) / 0.95,
      fz = abs(tz - 0.27) / 1.53;
    let i, n;
    if (ly > 2.12 && dy < -0.12) (i = 8), (n = PLATES[8].n);
    else if (fz >= fx) (i = tz < 0.27 ? 5 : 7), (n = PLATES[i].n);
    else {
      const s = tx < 0 ? -1 : 1;
      i = 6;
      n = unit(s * cos(0.18), sin(0.18), 0);
    }
    const [nx, nz] = toWorld(n[0], n[2], ty);
    return { plate: i, n: [nx, n[1], nz] };
  }
  const fx = abs(lx) / 1.55,
    fz = abs(lz) / 3.35;
  if (ly > 1.42 && lz > -1.75 && dy < -0.2 && fx < 0.97 && fz < 0.97) return { plate: 4, n: PLATES[4].n };
  if (lz < -1.75 && ly > 0.95 && fx < 0.95) return { plate: 0, n: PLATES[0].n };
  if (fz >= fx) {
    if (lz < 0) return ly > 0.92 ? { plate: 0, n: PLATES[0].n } : { plate: 1, n: PLATES[1].n };
    return { plate: 3, n: PLATES[3].n };
  }
  return { plate: 2, n: [lx < 0 ? -1 : 1, 0, 0] };
}

// Impacto del cañón contra el tanque v. range: metros recorridos. rand: azar (para las pruebas).
// Devuelve placa, ángulo contra la normal (grados), espesor efectivo y perforación (mm), el
// resultado, si detonó la munición y, al rebotar, hacia dónde sale el proyectil.
export function armorHit(v, hit, dir, range, rand = Math.random, lightGun = false, shell = SHELL) {
  const { plate, n } = plateAt(v, hit, dir);
  const p = PLATES[plate],
    mm = p.mm * (lightArmor(v) ? LIGHT.armor : 1),
    [dx, dz] = toLocal(dir.x, dir.z, v.yaw),
    l = hypot(dx, dir.y, dz) || 1,
    d = [dx / l, dir.y / l, dz / l];
  const c = -(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]),
    angle = c <= 0.02 ? 89 : (acos(min(1, c)) * 180) / PI,
    eff = Math.round(mm / max(c, 0.05)),
    pen = Math.round(max(40, shell.pen - (shell.loss || 0) * range) * (lightGun ? LIGHT.pen : 1) * (shell.mul ?? 1) * (0.93 + 0.14 * rand()));
  const [a, b] = shell.ricochet,
    chance = min(1, max(0, (angle - a) / (b - a)));
  let result = rand() < chance ? RICOCHET : eff <= pen ? PIERCED : BLOCKED;
  const ammo = result === PIERCED && rand() < p.ammo * (shell.ammo ?? 1);
  const out = { plate, angle: Math.round(angle), eff: min(eff, 999), pen, result, ammo };
  if (result === RICOCHET) {
    // Rebote: refleja la dirección sobre la placa, pierde algo de rumbo y sale un poco hacia arriba.
    const k = 2 * (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]);
    let r = [d[0] - k * n[0], d[1] - k * n[1] + 0.12, d[2] - k * n[2]];
    r = unit(r[0] + (rand() - 0.5) * 0.3, r[1] + rand() * 0.15, r[2] + (rand() - 0.5) * 0.3);
    const [wx, wz] = toWorld(r[0], r[2], v.yaw);
    out.ricochet = { x: wx, y: r[1], z: wz };
  }
  return out;
}

// Cómo terminan los restos según la última placa perforada (-1: otra cosa).
export function wreckFate(plate, ammo, rand = Math.random) {
  if (ammo) return WRECK_POP;
  const k = PLATES[plate] ?? OTHER,
    r = rand();
  return r < k.pop ? WRECK_POP : r < k.pop + k.cook ? WRECK_COOK : WRECK_FIRE;
}
