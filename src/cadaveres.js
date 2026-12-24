// Los que mueren quedan tirados un minuto donde cayeron, con la postura y las manchas que tenían; después se
// hunden despacio en vez de desaparecer de golpe. El soldado que reaparece usa otro cuerpo del depósito.
import { freeze, ragdollOf } from './ragdoll.js';
export const STAY = 60; // segundos
const SINK = 5;

export function makeBodies(recycle) {
  const list = [];
  let most = 14;
  const remove = (b) => {
    b.root.traverse((o) => (o.matrixAutoUpdate = true));
    b.root.removeFromParent();
    list.splice(list.indexOf(b), 1);
    recycle(b.root, b.team);
  };
  return {
    // Cuántos se guardan a la vez (menos en el celular): si se pasa, se va el más viejo.
    set most(n) {
      most = n;
    },
    leave(root, team, seconds = STAY) {
      for (const name of ['shade', 'flash', 'laser']) {
        const o = root.getObjectByName(name);
        if (o) o.visible = false;
      }
      root.visible = true;
      list.push({ root, team, age: 0, seconds, still: false, y: 0 });
      // Al más viejo se le termina el tiempo, pero también se va de a poco.
      const extra = list.filter((b) => b.age < b.seconds);
      if (extra.length > most) extra[0].age = extra[0].seconds;
      while (list.length > most + 4) remove(list[0]);
    },
    update(dt, cam, far = 260) {
      for (const b of [...list]) {
        b.age += dt;
        b.root.visible = Math.hypot(b.root.position.x - cam.x, b.root.position.z - cam.z) < far;
        const body = ragdollOf(b.root);
        // Terminó de caer: ya no gasta física ni recalcula sus piezas.
        if (!b.still && b.age > 1 && (!body || body.asleep || b.age > 9)) {
          b.still = true;
          freeze(b.root);
          b.y = b.root.position.y;
          b.root.updateMatrixWorld(true);
          b.root.traverse((o) => (o.matrixAutoUpdate = false));
        }
        if (b.age <= b.seconds) continue;
        const u = (b.age - b.seconds) / SINK;
        if (u >= 1) remove(b);
        else if (b.still) {
          b.root.position.y = b.y - 0.55 * u * u;
          b.root.updateMatrix();
        }
      }
    },
    clear() {
      for (const b of [...list]) remove(b);
    },
    list,
  };
}
