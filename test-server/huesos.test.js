import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import '../src/ahorro.js';
test('un hueso escondido acompaña al cuerpo; lo demás escondido descansa y se pone al día al volver', () => {
  const body = new T.Group(),
    hand = new T.Bone(),
    glove = new T.Group(),
    spare = new T.Group();
  hand.position.set(0, 1, 0);
  glove.position.set(0, 0.1, 0);
  hand.add(glove), body.add(hand, spare);
  hand.visible = spare.visible = false;
  body.position.set(300, 5, -40);
  body.updateMatrixWorld();
  assert.deepEqual(hand.matrixWorld.elements.slice(12, 15), [300, 6, -40]);
  assert.equal(spare.matrixWorld.elements[12], 0);
  hand.visible = spare.visible = true;
  body.updateMatrixWorld();
  assert.equal(spare.matrixWorld.elements[12], 300);
  assert.ok(Math.abs(glove.matrixWorld.elements[13] - 6.1) < 1e-9);
});
