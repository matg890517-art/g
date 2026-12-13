import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { createBridgeVehicleShadow, usesBridgeContactShadow } from '../src/bridge-shadow.ts';
import { levels } from '../src/levels.ts';
import { ROAD_Y } from '../src/paths.ts';

test('vehicle shadow follows the elevated road and does not project onto the road beneath', () => {
  const { course } = levels.find(level => level.id === 9)!;
  assert.equal(course.bridge, true);
  const position = new T.Vector3();
  const tangent = new T.Vector3();
  const deck = new T.Vector3();
  const deckTangent = new T.Vector3();
  for (let i = 0; i <= 128; i++) {
    course.loop.sample(course.loop.length * i / 128, position, tangent);
    if (position.y <= deck.y) continue;
    deck.copy(position);
    deckTangent.copy(tangent);
  }
  assert.ok(deck.y > ROAD_Y + 1.8);
  const parent = new T.Group();
  const car = new T.Group();
  const caster = new T.Mesh();
  caster.castShadow = true;
  car.add(caster);
  const system = createBridgeVehicleShadow();
  const handle = system.attach(parent, car, 'normal');
  const shadow = parent.children[0];
  // Start on the low road, even when the course also contains a bridge.
  handle.update(new T.Vector3(0, ROAD_Y, 0), new T.Vector3(0, 0, 1), 0);
  assert.equal(usesBridgeContactShadow(ROAD_Y), false);
  assert.equal(caster.castShadow, true);
  assert.equal(shadow.visible, false);
  // At the high crossing the visual shadow is just above the deck under the car.
  const heading = Math.atan2(deckTangent.x, deckTangent.z);
  handle.update(deck, deckTangent, heading);
  assert.equal(caster.castShadow, false);
  assert.equal(shadow.visible, true);
  assert.deepEqual([shadow.position.x, shadow.position.z], [deck.x, deck.z]);
  assert.ok(shadow.position.y > deck.y && shadow.position.y - deck.y < .03);
  assert.equal(shadow.rotation.y, heading);
  handle.hide();
  assert.equal(shadow.visible, false);
  // Leave the bridge and resume the original dynamic shadow.
  handle.update(new T.Vector3(0, ROAD_Y, 0), new T.Vector3(0, 0, 1), 0);
  assert.equal(caster.castShadow, true);
  assert.equal(shadow.visible, false);
  handle.remove();
  assert.equal(parent.children.length, 0);
  for (const resource of system.resources) resource.dispose();
});
