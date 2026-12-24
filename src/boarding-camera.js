// Altura mínima local de la cámara al cruzar el casco o la torreta.
// La rampa lateral evita saltos al entrar o salir del contorno del blindado.
export function boardingClearance(x, z, light) {
  const edge = (d) => {
    const u = Math.max(0, Math.min(1, d));
    return 1 - u * u * (3 - 2 * u);
  };
  const deck = Math.max(Math.abs(x) - (light ? 1.38 : 1.63), Math.abs(z) - (light ? 2.8 : 3.4));
  const turret = Math.hypot(x, z) - (light ? 1.45 : 1.85);
  return Math.max((light ? 2.08 : 2.24) * edge(deck), (light ? 3.25 : 3.65) * edge(turret / 1.55));
}
