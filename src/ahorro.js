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
    map.autoUpdate = every === 1 || (every > 1 && ++n % every === 0);
    // three pone al día los huesos una vez por número de cuadro, y el cálculo de sombras ya gasta el número
    // siguiente: en el cuadro sin sombras el cuerpo quedaba un paso atrás de la mochila y del arma, y titilaba.
    renderer.info.render.frame++;
  };
}
// Lo que se mueve entre un cálculo de sombras y el siguiente quedaba corrido de su propia sombra: el cuerpo se
// oscurecía y aclaraba cuadro por medio. Acá la sombra se consulta desde donde estaba cuando se calculó.
const chunk = T.ShaderChunk;
chunk.shadowmap_pars_vertex = chunk.shadowmap_pars_vertex.replace('uniform mat4 directionalShadowMatrix', 'uniform mat4 shadowWas;\n\t\tuniform mat4 directionalShadowMatrix');
chunk.shadowmap_vertex = chunk.shadowmap_vertex.replace(
  'shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );',
  'shadowWorldPosition = worldPosition + shadowWas * worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );',
);
if (!chunk.shadowmap_vertex.includes('shadowWas *') || !chunk.shadowmap_pars_vertex.includes('shadowWas')) throw Error('Cambió la sombra de three');
const NONE = new T.Matrix4().multiplyScalar(0),
  ONE = new T.Matrix4(),
  tied = new Set();
let frame = 0;
function put(renderer, material, m) {
  const program = renderer.properties.get(material).currentProgram,
    slot = program?.getUniforms().map.shadowWas;
  if (!slot) return;
  renderer.state.useProgram(program.program);
  slot.setValue(renderer.getContext(), m);
  // three carga la cámara de cada cuadro recién cuando él mismo cambia de programa: si se lo deja puesto,
  // el cuerpo se dibujaría con la cámara del cuadro anterior y temblaría.
  if (m !== NONE) renderer.state.useProgram(null);
}
// Engancha un cuerpo o vehículo. Se puede llamar en cada cuadro: solo revisa las piezas que se sumaron.
export function tieShadow(root) {
  const s = (root.userData.shade3 ??= { was: new T.Matrix4(), gap: new T.Matrix4(), at: -1, seen: 0, count: -1 });
  s.seen = frame;
  tied.add(root);
  if (s.count === root.children.length) return;
  s.count = root.children.length;
  root.traverse((o) => {
    if (!o.isMesh || o.userData.tied) return;
    o.userData.tied = true;
    o.onBeforeRender = (renderer, scene, camera, geometry, material) => {
      if (renderer.shadowMap.autoUpdate || !s.moved) return;
      if (s.at !== frame) {
        s.at = frame;
        s.gap.copy(root.matrixWorld).invert().premultiply(s.was);
        for (let i = 0; i < 16; i++) s.gap.elements[i] -= ONE.elements[i];
      }
      put(renderer, material, s.gap);
    };
    o.onAfterRender = (renderer, scene, camera, geometry, material) => {
      if (!renderer.shadowMap.autoUpdate && s.moved) put(renderer, material, NONE);
    };
  });
}
// Después de dibujar la escena: anota dónde estaba cada uno si en este cuadro se calcularon las sombras.
export function shadowsDrawn(renderer) {
  const fresh = renderer.shadowMap.autoUpdate;
  for (const root of tied) {
    const s = root.userData.shade3;
    if (!root.visible) s.moved = false;
    else if (fresh) s.was.copy(root.matrixWorld), (s.moved = true);
    if (frame - s.seen > 90) tied.delete(root), (s.moved = false);
  }
  frame++;
}
