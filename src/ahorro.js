// Ahorros del dibujo que valen para todo el juego.
import * as T from 'three';
// Lo que está escondido (las armas que un soldado no lleva en la mano, vehículos fuera de la partida, soldados lejanos)
// no recalcula dónde está. Al volver a verse, se pone al día junto con todo lo que cuelga de él.
const update = T.Object3D.prototype.updateMatrixWorld;
T.Object3D.prototype.updateMatrixWorld = function (force) {
  // El nivel de detalle se elige recién al dibujar: el que se estrena tiene que estar en su lugar, o el soldado aparecía
  // un cuadro donde estaba la última vez que se lo vio así.
  if (!this.visible && this.parent && !this.parent.isLOD) {
    // Un hueso escondido (la cabeza y las manos propias en primera persona) sigue moviendo la malla y su sombra: si se
    // queda quieto, la manga se estira hasta el centro del mapa y su sombra sigue al jugador a todos lados.
    if (this.isBone) this.updateMatrix(), this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
    return void (this.dormant = true);
  }
  if (this.dormant) (this.dormant = false), (force = true);
  // Lo que está donde estaba no se vuelve a calcular: three rehace todas las piezas de todos los vehículos en cada
  // cuadro, y casi todas están quietas respecto de lo que las lleva.
  const p = this.position, q = this.quaternion, s = this.scale, w = (this.puesto ??= new Float64Array(10).fill(NaN));
  if (!force && this.matrixAutoUpdate && !this.matrixWorldNeedsUpdate && this.llevado === this.parent && w[0] === p.x && w[1] === p.y && w[2] === p.z && w[3] === q._x && w[4] === q._y && w[5] === q._z && w[6] === q._w && w[7] === s.x && w[8] === s.y && w[9] === s.z) {
    const hijos = this.children;
    for (let i = 0, n = hijos.length; i < n; i++) hijos[i].updateMatrixWorld(false);
    return;
  }
  update.call(this, force);
  if (!this.matrixAutoUpdate) return;
  (w[0] = p.x), (w[1] = p.y), (w[2] = p.z), (w[3] = q._x), (w[4] = q._y), (w[5] = q._z), (w[6] = q._w), (w[7] = s.x), (w[8] = s.y), (w[9] = s.z);
  this.llevado = this.parent;
};
// Quien la ponga al día por su lado (para preguntar dónde está algo a mitad de un movimiento) anula lo guardado.
const poner = T.Object3D.prototype.updateMatrix;
T.Object3D.prototype.updateMatrix = function () {
  if (this.puesto) this.puesto[0] = NaN;
  poner.call(this);
};
// Un vidrio de dos caras three lo dibuja dos veces (atrás y adelante) y rehace su programa en cada una. Son láminas
// que no tapan: en una sola pasada se ven igual.
Object.defineProperty(T.Material.prototype, 'forceSinglePass', { get: () => true, set() {} });
// Una pieza por su nombre. La primera vez se busca en todo el modelo; después se recuerda mientras siga colgada de él.
const known = new WeakMap();
export function part(root, name) {
  let all = known.get(root);
  if (!all) known.set(root, (all = new Map()));
  const o = all.get(name);
  for (let q = o; q; q = q.parent) if (q === root) return o;
  const found = root.getObjectByName(name);
  if (found) all.set(name, found);
  return found;
}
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

// ---------- Sombras con filtro de la placa ----------
// three guardaba la profundidad en colores y leía 16 puntos por cada píxel de la pantalla para suavizar el borde. Con una
// textura de profundidad la placa compara y mezcla sola: cuatro lecturas dan exactamente el mismo borde, y una sola alcanza
// en la calidad baja del celular (radius 0).
const READS = `float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		float shadow = 1.0;
		shadowCoord.xyz /= shadowCoord.w;
		shadowCoord.z += shadowBias;
		if ( shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0 && shadowCoord.z <= 1.0 ) {
			if ( shadowRadius < 0.5 ) shadow = textureLod( shadowMap, shadowCoord.xyz, 0.0 );
			else {
				vec2 t = shadowCoord.xy * shadowMapSize - 0.5, f = fract( t ), i = t - f;
				vec2 wa = 2.0 - f, wb = 1.0 + f;
				vec2 a = ( i - 0.5 + 1.0 / wa ) / shadowMapSize, b = ( i + 1.5 + f / wb ) / shadowMapSize;
				shadow = ( wa.x * wa.y * textureLod( shadowMap, vec3( a, shadowCoord.z ), 0.0 )
					+ wb.x * wa.y * textureLod( shadowMap, vec3( b.x, a.y, shadowCoord.z ), 0.0 )
					+ wa.x * wb.y * textureLod( shadowMap, vec3( a.x, b.y, shadowCoord.z ), 0.0 )
					+ wb.x * wb.y * textureLod( shadowMap, vec3( b, shadowCoord.z ), 0.0 ) ) / 9.0;
			}
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	`;
{
  const src = chunk.shadowmap_pars_fragment,
    from = src.indexOf('float getShadow('),
    to = src.indexOf('vec2 cubeToUV');
  if (from < 0 || to < from) throw Error('Cambió la sombra de three');
  chunk.shadowmap_pars_fragment = (src.slice(0, from) + READS + src.slice(to))
    .replace('uniform sampler2D directionalShadowMap[', 'uniform highp sampler2DShadow directionalShadowMap[')
    .replace('uniform sampler2D spotShadowMap[', 'uniform highp sampler2DShadow spotShadowMap[');
  if (chunk.shadowmap_pars_fragment.split('highp sampler2DShadow').length !== 3) throw Error('Cambió la sombra de three');
}
// Mallas que solo tiran sombra: se prenden mientras se calcula y no se dibujan nunca.
export const shadeOnly = new Set();
// Una vez por dibujador (el del juego y el de la armería).
export function plateShadows(renderer, light = false) {
  const map = renderer.shadowMap,
    draw = map.render;
  map.render = function (lights, scene, camera) {
    if (map.enabled)
      for (const { shadow } of lights)
        if (shadow && !shadow.isPointLightShadow && !shadow.map) {
          const { x, y } = shadow.mapSize,
            depth = new T.DepthTexture(x, y, light ? T.UnsignedShortType : T.UnsignedIntType);
          depth.compareFunction = T.LessEqualCompare;
          depth.minFilter = depth.magFilter = T.LinearFilter;
          shadow.map = new T.WebGLRenderTarget(x, y, { format: T.RedFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: depth });
          shadow.map.texture.name = 'shadowMap';
          shadow.camera.updateProjectionMatrix();
          map.needsUpdate = true;
        }
    const live = map.enabled && (map.autoUpdate || map.needsUpdate) && shadeOnly.size;
    if (live) for (const m of shadeOnly) m.layers.mask = 1;
    draw.call(map, lights, scene, camera);
    if (live) for (const m of shadeOnly) m.layers.mask = 0;
    if (map.enabled)
      for (const { shadow } of lights) {
        const rt = shadow?.map;
        if (!rt || rt.plate || shadow.isPointLightShadow) continue;
        // Lo que los materiales leen pasa a ser la profundidad; el color queda solo para armar el cuadro.
        const color = renderer.properties.get(rt.texture),
          mine = color.__webglTexture;
        color.__webglTexture = renderer.properties.get(rt.depthTexture).__webglTexture;
        rt.plate = true;
        rt.addEventListener('dispose', () => renderer.getContext().deleteTexture(mine));
      }
  };
}

// ---------- Escribir en la página ----------
// Volver a poner el mismo texto o esconder lo que ya estaba escondido obligaba al navegador a revisar la pantalla entera
// en cada cuadro. Si no cambia nada, no se toca.
if (typeof HTMLElement !== 'undefined') {
  const guard = (proto, key, same) => {
    const d = Object.getOwnPropertyDescriptor(proto, key);
    if (!d?.set) return;
    Object.defineProperty(proto, key, {
      ...d,
      set(v) {
        if (!same(this, v, d.get)) d.set.call(this, v);
      },
    });
  };
  guard(HTMLElement.prototype, 'hidden', (el, v, get) => typeof v === 'boolean' && get.call(el) === v);
  guard(Element.prototype, 'className', (el, v, get) => get.call(el) === v);
  guard(Node.prototype, 'textContent', (el, v) => {
    const a = el.nodeType === 1 && el.firstChild;
    return !!a && a.nodeType === 3 && a === el.lastChild && a.data === String(v);
  });
}
