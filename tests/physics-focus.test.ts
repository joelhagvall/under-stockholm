import { expect, test } from 'bun:test';
import { FOCUS, Physics } from '../src/game/physics';

test('only the static boxes near the player are switched on, and an owner\'s off stays off', () => {
  const physics = new Physics();
  const here = physics.box({ x: -1, y: 0, z: -1 }, { x: 1, y: 1, z: 1 });
  const far = physics.box({ x: 9999, y: 0, z: -1 }, { x: 10001, y: 1, z: 1 });
  // A long box (an open stretch's track bed) is on wherever any of it is in reach.
  const long = physics.box({ x: -3000, y: 0, z: -1 }, { x: 9000, y: 1, z: 1 });
  const gate = physics.box({ x: 9990, y: 0, z: -1 }, { x: 9991, y: 1, z: 1 });
  expect([here.isEnabled(), far.isEnabled(), long.isEnabled(), gate.isEnabled()]).toEqual([true, true, true, true]);
  physics.focus(0);
  expect([here.isEnabled(), far.isEnabled(), long.isEnabled(), gate.isEnabled()]).toEqual([true, false, true, false]);
  gate.setEnabled(false);
  physics.focus(10_000);
  expect([here.isEnabled(), far.isEnabled(), long.isEnabled(), gate.isEnabled()]).toEqual([false, true, true, false]);
  gate.setEnabled(true);
  expect(gate.isEnabled()).toBe(true);
  // Moved, a box is listed where it went.
  here.setTranslation({ x: 10_000 + FOCUS.reach / 2, y: 0.5, z: 0 });
  expect(here.isEnabled()).toBe(true);
  // Made after the focus, a far box starts off.
  expect(physics.box({ x: -20_000, y: 0, z: 0 }, { x: -19_999, y: 1, z: 1 }).isEnabled()).toBe(false);
});
