import { expect, test } from 'bun:test';
import { Physics } from '../src/game/physics';

const HH = 0.55;
const R = 0.3;
const CENTER = HH + R;
const OPTS = { offset: 0.02, autostepHeight: 0.36, autostepMinWidth: 0.15, snapToGround: 0.35, maxSlopeClimbAngle: (42 * Math.PI) / 180 };

function step(physics: Physics, feet: { x: number; y: number; z: number }, dx: number, dy: number, dz: number, wasGrounded: boolean) {
  const m = physics.moveCapsule({ x: feet.x, y: feet.y + CENTER, z: feet.z }, HH, R, { x: dx, y: dy, z: dz }, { ...OPTS, wasGrounded });
  feet.x += m.x;
  feet.y += m.y;
  feet.z += m.z;
  return m;
}

test('capsule stands on a flat floor, stops at walls and slides along diagonal hits', () => {
  const physics = new Physics();
  physics.box({ x: -20, y: -1, z: -20 }, { x: 20, y: 0, z: 20 });
  physics.box({ x: 3, y: 0, z: -10 }, { x: 3.5, y: 4, z: 10 });
  const feet = { x: 0, y: 0.5, z: 0 };
  // Drop onto floor.
  let grounded = false;
  for (let i = 0; i < 30; i++) grounded = step(physics, feet, 0, -0.1, 0, grounded).grounded;
  expect(grounded).toBe(true);
  expect(feet.y).toBeGreaterThanOrEqual(-0.01);
  expect(feet.y).toBeLessThan(0.05);

  // Walk diagonally into the wall at x = 3: stops in x, slides smoothly in z.
  for (let i = 0; i < 60; i++) grounded = step(physics, feet, 0.1, 0, 0.1, grounded).grounded;
  expect(feet.x).toBeLessThanOrEqual(3 - R + 0.01);
  expect(feet.z).toBeGreaterThan(4.5);
  expect(grounded).toBe(true);
});

test('capsule climbs and descends a 30-degree tilted escalator smoothly', () => {
  const physics = new Physics();
  const angle = Math.PI / 6; // 30 deg
  const len = 12;
  const halfLen = len / 2;
  // Flat approach floor at y = 0, tilted ramp rising from x = 0..topX, top landing at y = topY.
  physics.box({ x: -5, y: -1, z: -2 }, { x: 0.2, y: 0, z: 2 });
  physics.tiltedBox(
    { x: halfLen * Math.cos(angle), y: halfLen * Math.sin(angle) - 0.1 * Math.cos(angle), z: 0 },
    { x: halfLen, y: 0.1, z: 1.5 },
    angle,
  );
  const topX = len * Math.cos(angle);
  const topY = len * Math.sin(angle);
  physics.box({ x: topX - 0.2, y: topY - 1, z: -2 }, { x: topX + 5, y: topY, z: 2 });

  const feet = { x: -1, y: 0.02, z: 0 };
  let grounded = true;
  for (let i = 0; i < 140; i++) {
    grounded = step(physics, feet, 0.1, 0, 0, grounded).grounded;
  }
  expect(feet.x).toBeGreaterThan(topX + 1);
  expect(Math.abs(feet.y - topY)).toBeLessThan(0.12);
  expect(grounded).toBe(true);

  // Walk back down the escalator: stays grounded via snap-to-ground.
  for (let i = 0; i < 140; i++) {
    grounded = step(physics, feet, -0.1, 0, 0, grounded).grounded;
    expect(grounded).toBe(true);
  }
  expect(feet.x).toBeLessThan(-0.5);
  expect(Math.abs(feet.y)).toBeLessThan(0.1);
});

test('capsule autostepts curbs up to 0.36 m and stops at higher walls', () => {
  const physics = new Physics();
  physics.box({ x: -10, y: -1, z: -5 }, { x: 10, y: 0, z: 5 });
  // Step of height 0.25 m (climbable) at x = 2..4, and wall of height 0.8 m (not climbable) at x = 4..6.
  physics.box({ x: 2, y: 0, z: -5 }, { x: 4, y: 0.25, z: 5 });
  physics.box({ x: 4, y: 0, z: -5 }, { x: 6, y: 0.8, z: 5 });

  const feet = { x: 0, y: 0.02, z: 0 };
  let grounded = true;
  for (let i = 0; i < 40; i++) grounded = step(physics, feet, 0.08, 0, 0, grounded).grounded;
  expect(feet.x).toBeGreaterThan(2.2);
  expect(feet.y).toBeGreaterThan(0.22);
  expect(feet.y).toBeLessThan(0.32);

  // Continuing toward the 0.8 m wall stops at x = 4 - R.
  for (let i = 0; i < 40; i++) grounded = step(physics, feet, 0.08, 0, 0, grounded).grounded;
  expect(feet.x).toBeLessThanOrEqual(4 - R + 0.01);
});

test('capsule collides accurately with Y-turned slanted street walls and keeps double precision far from origin', () => {
  const physics = new Physics();
  const baseX = 52_000;
  physics.box({ x: baseX - 20, y: -1, z: -20 }, { x: baseX + 20, y: 0, z: 20 });
  // Wall turned 45 deg around Y at (baseX + 3, 0).
  const angle = Math.PI / 4;
  physics.turnedBox({ x: baseX + 3, y: 1.5, z: 0 }, { x: 4, y: 1.5, z: 0.2 }, angle);

  const feet = { x: baseX, y: 0.02, z: -2 };
  let grounded = true;
  for (let i = 0; i < 80; i++) grounded = step(physics, feet, 0.06, 0, 0.06, grounded).grounded;
  // Wall normal is (sin(45), cos(45)) so capsule stays on the (-x, -z) side and never tunnels across.
  const signedDist = (feet.x - (baseX + 3)) * Math.sin(angle) + feet.z * Math.cos(angle);
  expect(signedDist).toBeLessThanOrEqual(-(0.2 + R) + 0.05);
  expect(Number.isFinite(feet.x)).toBe(true);
});

test('seeded fuzz: capsule never produces NaN, tunnels through a thin 8 cm door, or falls through the floor', () => {
  const physics = new Physics();
  physics.box({ x: -10, y: -1, z: -10 }, { x: 10, y: 0, z: 10 });
  // Thin 8 cm door wall at x = 1.
  physics.box({ x: 0.96, y: 0, z: -10 }, { x: 1.04, y: 3, z: 10 });
  let seed = 0x12345678;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
  const feet = { x: -2, y: 0.02, z: 0 };
  let grounded = true;
  for (let i = 0; i < 400; i++) {
    const dx = (rand() - 0.2) * 1.4; // strong bias toward +x thin wall (up to >1 m/step)
    const dz = (rand() - 0.5) * 1.0;
    const dy = grounded ? 0 : -0.4;
    const res = step(physics, feet, dx, dy, dz, grounded);
    grounded = res.grounded;
    expect(Number.isFinite(feet.x) && Number.isFinite(feet.y) && Number.isFinite(feet.z)).toBe(true);
    expect(feet.x, `tunneled through thin door on step ${i}`).toBeLessThan(0.96);
    expect(feet.y, `fell through floor on step ${i}`).toBeGreaterThanOrEqual(-0.02);
  }
});
