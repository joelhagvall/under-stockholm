import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  CoyoteTarget,
  DOOR_COYOTE,
  DOOR_PASSABLE,
  DoorGrace,
  FadeQueue,
  FLASH_DURATION,
  HITSTOP,
  Hitstop,
  ImpactFlash,
  INTERACT_COYOTE,
  JUMP_BUFFER,
  JUMP_COYOTE,
  JumpTiming,
  LAND_MIN_SPEED,
  landingImpact,
  resolveDoorway,
  stepHorizontalVelocity,
} from '../src/game/feel';
import { stepMenuIndex } from '../src/game/gamepad';

describe('feel module purity', () => {
  test('feel.ts stays free of three.js and Rapier imports', () => {
    const src = readFileSync(resolve(import.meta.dir, '../src/game/feel.ts'), 'utf8');
    expect(src).not.toMatch(/from\s+['"](?:three|@dimforge\/rapier3d)/);
  });
});

describe('JumpTiming (coyote time and jump buffer)', () => {
  test('jumps immediately when grounded and never double-jumps on the next frame', () => {
    const jt = new JumpTiming();
    expect(jt.step(1 / 60, true, true)).toBe(false);
    jt.queue();
    expect(jt.step(1 / 60, true, true)).toBe(true);
    // Still within JUMP_COYOTE window, a second press in mid-air must not fire.
    jt.queue();
    expect(jt.step(1 / 60, false, true)).toBe(false);
  });

  test('fires a coyote jump shortly after stepping off a ledge, but not after expiry', () => {
    const jt = new JumpTiming();
    jt.step(1 / 60, true, true);
    // Walk off the ledge for 60 ms (< JUMP_COYOTE).
    expect(jt.step(0.06, false, true)).toBe(false);
    jt.queue();
    expect(jt.step(1 / 60, false, true)).toBe(true);

    // Stepping off again and waiting past JUMP_COYOTE drops the jump.
    const late = new JumpTiming();
    late.step(1 / 60, true, true);
    late.step(JUMP_COYOTE + 0.01, false, true);
    late.queue();
    expect(late.step(1 / 60, false, true)).toBe(false);
  });

  test('buffers an early jump press and launches on the landing frame', () => {
    const jt = new JumpTiming();
    // Airborne with no coyote left.
    jt.step(0.2, false, true);
    jt.queue();
    // 60 ms in the air (< JUMP_BUFFER).
    expect(jt.step(0.03, false, true)).toBe(false);
    expect(jt.step(0.03, false, true)).toBe(false);
    // Lands: buffered press launches immediately.
    expect(jt.step(1 / 60, true, true)).toBe(true);
    // Does not fire again on the following grounded frame.
    expect(jt.step(1 / 60, true, true)).toBe(false);
  });

  test('discards buffered jumps when unable to jump or reset', () => {
    const jt = new JumpTiming();
    jt.step(1 / 60, true, true);
    jt.queue();
    expect(jt.step(1 / 60, true, false)).toBe(false);
    expect(jt.step(1 / 60, true, true)).toBe(false);

    jt.queue();
    jt.reset();
    expect(jt.step(1 / 60, false, true)).toBe(false);
  });
});

describe('DoorGrace and resolveDoorway', () => {
  test('pulls a player pressing into a doorway during the closing grace window', () => {
    const grace = new DoorGrace();
    expect(grace.update(1 / 60, 0.8, true)).toBe(false);
    expect(grace.update(1 / 60, DOOR_PASSABLE, true)).toBe(true);

    const action = resolveDoorway({
      doorsOpen: DOOR_PASSABLE,
      graceActive: grace.active,
      side: 1,
      lz: 1.5 + 0.55,
      intentZ: -4.4,
      trainHalfW: 1.5,
    });
    expect(action).toBe('in');
  });

  test('never pulls in a stationary or retreating player, or once the train departs', () => {
    const grace = new DoorGrace();
    grace.update(1 / 60, 0.8, true);
    grace.update(1 / 60, 0.25, true);

    expect(
      resolveDoorway({
        doorsOpen: 0.25,
        graceActive: grace.active,
        side: 1,
        lz: 1.5 + 0.55,
        intentZ: 0,
        trainHalfW: 1.5,
      }),
    ).toBeNull();

    // Train departs: grace terminates immediately.
    expect(grace.update(1 / 60, 0, false)).toBe(false);
    expect(grace.active).toBe(false);
  });

  test('does not eject early while doors are still passable, and clears straddlers after grace', () => {
    expect(
      resolveDoorway({
        doorsOpen: DOOR_PASSABLE + 0.1,
        graceActive: false,
        side: -1,
        lz: -1.5,
        intentZ: 0,
        trainHalfW: 1.5,
      }),
    ).toBeNull();

    const grace = new DoorGrace();
    grace.update(1 / 60, 0.6, true);
    grace.update(1 / 60, 0.2, true);
    expect(grace.update(DOOR_COYOTE + 0.01, 0.1, true)).toBe(false);

    expect(
      resolveDoorway({
        doorsOpen: 0.1,
        graceActive: false,
        side: 1,
        lz: 1.2,
        intentZ: 0,
        trainHalfW: 1.5,
      }),
    ).toBe('in');

    expect(
      resolveDoorway({
        doorsOpen: 0.1,
        graceActive: false,
        side: 1,
        lz: 1.8,
        intentZ: 0,
        trainHalfW: 1.5,
      }),
    ).toBe('out');
  });
});

describe('CoyoteTarget', () => {
  test('remembers the last target for INTERACT_COYOTE and honors validation and clear', () => {
    const target = { id: 'gate', enabled: true };
    const mem = new CoyoteTarget<typeof target>();
    expect(mem.update(target, 1 / 60)).toBe(target);
    expect(mem.update(null, 0.08, (t) => t.enabled)).toBe(target);
    expect(mem.peek((t) => t.enabled)).toBe(target);

    // Invalidating predicate drops it immediately.
    target.enabled = false;
    expect(mem.peek((t) => t.enabled)).toBeNull();

    // Expiry drops it once INTERACT_COYOTE has elapsed.
    target.enabled = true;
    mem.update(target, 1 / 60);
    expect(mem.update(null, INTERACT_COYOTE + 0.01, (t) => t.enabled)).toBeNull();

    // Clear removes immediately.
    mem.update(target, 1 / 60);
    mem.clear();
    expect(mem.peek()).toBeNull();
  });
});

describe('Hitstop', () => {
  test('freezes for the requested duration, takes max without stacking, and always terminates', () => {
    const hs = new Hitstop();
    expect(hs.step(1 / 60)).toBe(false);
    hs.trigger(HITSTOP.punch);
    hs.trigger(0.02); // shorter trigger must not shorten or stack additively
    let frozenFrames = 0;
    while (hs.step(1 / 60)) frozenFrames++;
    expect(frozenFrames).toBeGreaterThanOrEqual(3);
    expect(frozenFrames).toBeLessThanOrEqual(5);
    expect(hs.active).toBe(false);

    hs.trigger(HITSTOP.strike);
    hs.clear();
    expect(hs.step(1 / 60)).toBe(false);
  });
});

describe('ImpactFlash', () => {
  test('renders for at least one frame even on large dt and clears cleanly at 60 Hz', () => {
    const flash = new ImpactFlash();
    flash.trigger('power');
    // Even if dt exceeds FLASH_DURATION, first rendered frame shows the flash.
    expect(flash.step(FLASH_DURATION.power * 2)).toBe('power');
    expect(flash.step(FLASH_DURATION.power * 2)).toBeNull();

    for (const kind of ['power', 'strike', 'hit'] as const) {
      flash.trigger(kind);
      let frames = 0;
      while (flash.step(1 / 60) !== null) frames++;
      expect(frames).toBeGreaterThanOrEqual(2);
      expect(frames).toBeLessThanOrEqual(5);
    }

    flash.trigger('strike');
    flash.clear();
    expect(flash.step(1 / 60)).toBeNull();
  });
});

describe('FadeQueue (blackout liveness and serialization)', () => {
  test('serializes overlapping blackouts so curtains never race', async () => {
    const log: string[] = [];
    const queue = new FadeQueue(
      (on) => log.push(on ? 'on' : 'off'),
      async () => {},
      10,
      10,
    );
    const a = queue.run(() => log.push('A'));
    const b = queue.run(() => log.push('B'));
    await Promise.all([a, b]);
    expect(log).toEqual(['on', 'A', 'off', 'on', 'B', 'off']);
  });

  test('always clears the fade curtain and stays usable when a callback throws', async () => {
    const states: boolean[] = [];
    const queue = new FadeQueue(
      (on) => states.push(on),
      async () => {},
      10,
      10,
    );
    await expect(queue.run(() => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(states).toEqual([true, false]);

    let ranAfter = false;
    await queue.run(() => { ranAfter = true; });
    expect(ranAfter).toBe(true);
    expect(states).toEqual([true, false, true, false]);
  });
});

describe('Horizontal movement curves and landing impact', () => {
  test('ramps smoothly on ground, stops cleanly without drift, and preserves momentum in air', () => {
    const v = { x: 0, z: 0 };
    stepHorizontalVelocity(v, 4.4, 0, 1 / 60, true);
    expect(v.x).toBeGreaterThan(0.5);
    expect(v.x).toBeLessThan(4.4);
    for (let i = 0; i < 30; i++) stepHorizontalVelocity(v, 4.4, 0, 1 / 60, true);
    expect(v.x).toBeGreaterThan(4.35);

    // Airborne coast preserves far more momentum than ground friction.
    const air = { x: v.x, z: 0 };
    const ground = { x: v.x, z: 0 };
    for (let i = 0; i < 10; i++) {
      stepHorizontalVelocity(air, 0, 0, 1 / 60, false);
      stepHorizontalVelocity(ground, 0, 0, 1 / 60, true);
    }
    expect(air.x).toBeGreaterThan(ground.x * 2);

    for (let i = 0; i < 60; i++) stepHorizontalVelocity(ground, 0, 0, 1 / 60, true);
    expect(ground.x).toBe(0);
    expect(ground.z).toBe(0);
  });

  test('landingImpact ignores small steps and scales heavier falls into 0..1', () => {
    expect(landingImpact(0)).toBe(0);
    expect(landingImpact(-LAND_MIN_SPEED + 0.1)).toBe(0);
    expect(landingImpact(-6.4)).toBeGreaterThan(0.3);
    expect(landingImpact(-6.4)).toBeLessThan(1);
    expect(landingImpact(-30)).toBe(1);
    expect(landingImpact(NaN)).toBe(0);
  });
});

describe('Gamepad menu focus wrapping', () => {
  test('wraps around both ends and handles unfocused or empty menus', () => {
    expect(stepMenuIndex(-1, 1, 5)).toBe(0);
    expect(stepMenuIndex(-1, -1, 5)).toBe(4);
    expect(stepMenuIndex(4, 1, 5)).toBe(0);
    expect(stepMenuIndex(0, -1, 5)).toBe(4);
    expect(stepMenuIndex(2, 1, 5)).toBe(3);
    expect(stepMenuIndex(0, 1, 0)).toBe(-1);
  });
});

describe('Seeded feel state-machine invariants and liveness', () => {
  test('never double-jumps without re-grounding and all timers terminate cleanly', () => {
    let seed = 0xfeedface;
    const rng = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

    const jt = new JumpTiming();
    const hs = new Hitstop();
    const flash = new ImpactFlash();
    const vel = { x: 0, z: 0 };

    let grounded = true;
    let jumpsSinceGround = 0;
    let totalJumps = 0;
    let totalFreezes = 0;
    let totalFlashes = 0;

    for (let step = 0; step < 3000; step++) {
      const dt = 0.005 + rng() * 0.045;
      if (rng() < 0.08) grounded = !grounded;
      if (grounded) jumpsSinceGround = 0;
      if (rng() < 0.18) jt.queue();
      const jumped = jt.step(dt, grounded, true);
      if (jumped) {
        totalJumps++;
        jumpsSinceGround++;
        expect(jumpsSinceGround).toBe(1);
        grounded = false;
      }

      if (rng() < 0.02) hs.trigger(HITSTOP.punch);
      if (hs.step(dt)) totalFreezes++;

      if (rng() < 0.02) flash.trigger(rng() < 0.5 ? 'hit' : 'shutter');
      if (flash.step(dt) !== null) totalFlashes++;

      const tx = rng() < 0.5 ? (rng() - 0.5) * 18 : 0;
      const tz = rng() < 0.5 ? (rng() - 0.5) * 18 : 0;
      const maxBefore = Math.max(Math.hypot(vel.x, vel.z), Math.hypot(tx, tz));
      stepHorizontalVelocity(vel, tx, tz, dt, grounded);
      expect(Number.isFinite(vel.x) && Number.isFinite(vel.z)).toBe(true);
      expect(Math.hypot(vel.x, vel.z)).toBeLessThanOrEqual(maxBefore + 1e-6);
    }

    // Liveness: once triggers stop, hitstop and flash always terminate in bounded steps.
    let drain = 0;
    while ((hs.step(1 / 60) || flash.step(1 / 60) !== null) && drain < 30) drain++;
    expect(hs.active).toBe(false);
    expect(flash.current).toBeNull();
    expect(drain).toBeLessThan(30);

    // Non-vacuity witnesses.
    expect(totalJumps).toBeGreaterThan(20);
    expect(totalFreezes).toBeGreaterThan(20);
    expect(totalFlashes).toBeGreaterThan(20);
  });
});
