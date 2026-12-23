// Ahorros del dibujo que valen para todo el juego.
import * as T from 'three';
// Lo que está escondido (las armas que un soldado no lleva en la mano, vehículos fuera de la partida, soldados lejanos)
// no recalcula dónde está. Al volver a verse, se pone al día junto con todo lo que cuelga de él.
const update = T.Object3D.prototype.updateMatrixWorld;
T.Object3D.prototype.updateMatrixWorld = function (force) {
  if (!this.visible && this.parent) return void (this.dormant = true);
  if (this.dormant) (this.dormant = false), (force = true);
  update.call(this, force);
};
// Sombras cada tantos cuadros: a media velocidad no se nota y ahorran la mitad de los dibujos del cuadro.
// Con pocos cuadros por segundo se recalculan más espaciadas.
export function shadowPace(renderer) {
  let n = 0;
  const map = renderer.shadowMap;
  return (every) => {
    map.autoUpdate = every <= 1 || ++n % every === 0;
  };
}
