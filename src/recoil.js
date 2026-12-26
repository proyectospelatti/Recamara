// Retroceso de la mira: cada arma tiene un dibujo propio que se puede aprender y compensar. Lo que
// sube la mira es lo que sube el tiro (no hay movimiento de cámara que engañe). Al soltar el gatillo
// vuelve solo una parte, descontando lo que el jugador ya bajó.
//   up: subida por tiro (rad); first: multiplica al primero; settle: a los cuántos tiros deja de
//   subir tanto; hold: cuánto sigue subiendo después; side: desvío lateral del dibujo; rand: azar;
//   back: parte que vuelve sola; roll y zoom: golpe de cámara, solo visual (giro en rad, grados).
const { sin, cos, min, max, exp, abs, ceil } = Math;
export const RECOIL = {
  0: { up: 0.0068, first: 1.35, settle: 7, hold: 0.42, side: 0.0026, rand: 0.0011, back: 0.6, roll: 0.006, zoom: 0.35, lean: 0.25 },
  1: { up: 0.0135, first: 1.25, settle: 4, hold: 0.62, side: 0.0036, rand: 0.0022, back: 0.62, roll: 0.011, zoom: 0.7, lean: 0.4 },
  2: { up: 0.0046, first: 1.1, settle: 9, hold: 0.45, side: 0.0024, rand: 0.0014, back: 0.6, roll: 0.004, zoom: 0.2, lean: -0.2 },
  3: { up: 0.0105, first: 1, settle: 5, hold: 0.7, side: 0.0016, rand: 0.0016, back: 0.78, roll: 0.005, zoom: 0.25, lean: 0.1 },
  4: { up: 0.0185, first: 1, settle: 4, hold: 0.8, side: 0.0022, rand: 0.0024, back: 0.8, roll: 0.01, zoom: 0.5, lean: 0.2 },
  7: { up: 0.0072, first: 1.7, settle: 6, hold: 0.36, side: 0.0044, rand: 0.0022, back: 0.5, roll: 0.008, zoom: 0.45, lean: 0.1 },
  8: { up: 0.046, first: 1, settle: 9, hold: 1, side: 0.004, rand: 0.004, back: 0.82, roll: 0.022, zoom: 1.8, lean: 0.4 },
  10: { up: 0.0098, first: 1.5, settle: 5, hold: 0.5, side: 0.0046, rand: 0.002, back: 0.52, roll: 0.01, zoom: 0.55, lean: 0.55 },
  11: { up: 0.04, first: 1, settle: 3, hold: 0.8, side: 0.005, rand: 0.005, back: 0.8, roll: 0.022, zoom: 1.6, lean: 0.4 },
  12: { up: 0.0036, first: 1.1, settle: 10, hold: 0.45, side: 0.0016, rand: 0.0009, back: 0.68, roll: 0.003, zoom: 0.15, lean: 0.15 },
  13: { up: 0.0215, first: 1, settle: 4, hold: 0.75, side: 0.003, rand: 0.0026, back: 0.75, roll: 0.013, zoom: 0.9, lean: 0.3 },
  14: { up: 0.0082, first: 1.5, settle: 6, hold: 0.42, side: 0.005, rand: 0.0022, back: 0.52, roll: 0.009, zoom: 0.45, lean: 0.4 },
  15: { up: 0.0095, first: 1, settle: 5, hold: 0.7, side: 0.0014, rand: 0.0014, back: 0.8, roll: 0.0045, zoom: 0.22, lean: 0.1 },
  16: { up: 0.048, first: 1, settle: 9, hold: 1, side: 0.004, rand: 0.005, back: 0.85, roll: 0.02, zoom: 1.4, lean: 0.35 },
  17: { up: 0.0066, first: 0.9, settle: 8, hold: 0.6, side: 0.0042, rand: 0.0026, back: 0.62, roll: 0.005, zoom: 0.2, lean: -0.35 },
};
// Fijo del arma y del tiro n: el dibujo sube derecho y después serpentea, siempre igual.
export function pattern(gun, n) {
  const r = RECOIL[gun] || RECOIL[0],
    late = min(1, max(0, (n - r.settle + 2) / 4));
  return {
    up: r.up * (n === 0 ? r.first : 1 - (1 - r.hold) * late),
    side: r.side * (r.lean * (1 - late * 0.4) + late * sin((n - r.settle) * 0.52 + gun)),
  };
}
export function makeRecoil() {
  let n = 0,
    idle = 9,
    up = 0, // por aplicar
    side = 0,
    owedUp = 0, // lo que puede volver solo
    owedSide = 0,
    seen = null,
    roll = 0,
    rollV = 0,
    zoom = 0,
    temblor = 0; // el cimbronazo del tiro en la vista: se apaga en menos de una décima y no mueve la puntería
  const o = {
    get shots() {
      return n;
    },
    // k: accesorios (compensador, empuñadura); pose: { ads, crouch, prone, moving, braced }.
    shot(gun, k, pose, assist = 1, rnd = Math.random) {
      const r = RECOIL[gun] || RECOIL[0];
      if (idle > 0.32) n = 0;
      idle = 0;
      const steady = k * assist * (pose.ads ? 1 : 1.18) * (pose.prone ? 0.55 : pose.crouch ? 0.8 : 1) * (pose.moving ? 1 + 0.32 * (pose.stride ?? 0.5) : 1) * (pose.braced ? 0.6 : 1),
        p = pattern(gun, n);
      const a = p.up * steady + (rnd() - 0.35) * r.rand * steady,
        b = p.side * steady + (rnd() - 0.5) * 2 * r.rand * steady;
      up += a;
      side += b;
      owedUp += a * r.back;
      owedSide += b * r.back * 0.7;
      rollV += (n % 2 ? -1 : 1) * r.roll * (0.7 + rnd() * 0.6) * 26;
      // El primero de la serie se siente más; en automático el cuerpo ya está afirmado.
      const golpe = (n ? 1 : 1.45) * (pose.ads ? 0.85 : 1.15) * (pose.prone ? 0.7 : 1);
      zoom = max(zoom, r.zoom * golpe + 0.12);
      temblor = max(temblor, min(1.6, (0.28 + r.up * 26) * golpe) * (pose.ads ? 0.5 : 1));
      n++;
    },
    // Mueve la mira. interval: segundos entre tiros del arma, para saber cuándo dejó de tirar.
    update(ctl, dt, interval = 0.1) {
      idle += dt;
      if (seen) {
        // Lo que el jugador ya corrigió no se vuelve a bajar.
        const dp = ctl.pitch - seen[0],
          dy = ctl.yaw - seen[1];
        if (dp < 0) owedUp = max(0, owedUp + dp);
        if (dy * owedSide < 0) owedSide = abs(dy) > abs(owedSide) ? 0 : owedSide + dy;
      }
      const k = 1 - exp(-dt * 34),
        a = up * k,
        b = side * k;
      up -= a;
      side -= b;
      let pitch = ctl.pitch + a,
        yaw = ctl.yaw + b;
      if (idle > interval * 1.25 + 0.03) {
        const q = 1 - exp(-dt * 7.5),
          da = owedUp * q,
          db = owedSide * q;
        owedUp -= da;
        owedSide -= db;
        pitch -= da;
        yaw -= db;
      }
      ctl.pitch = max(-1.38, min(1.38, pitch));
      ctl.yaw = yaw;
      seen = [ctl.pitch, ctl.yaw];
      // Pasos cortos: con uno largo (el celular a pocos cuadros) el resorte se desbocaba y la vista
      // quedaba torcida.
      const steps = ceil(dt / 0.012), h = dt / steps;
      for (let i = 0; i < steps; i++) {
        rollV += (-420 * roll - 30 * rollV) * h;
        roll += rollV * h;
      }
      zoom *= exp(-dt * 13);
      temblor *= exp(-dt * 24);
    },
    clear() {
      n = up = side = owedUp = owedSide = roll = rollV = zoom = temblor = 0;
      idle = 9;
      seen = null;
    },
    get roll() {
      return roll;
    },
    get temblor() {
      return temblor;
    },
    get zoom() {
      return zoom;
    },
  };
  return o;
}
