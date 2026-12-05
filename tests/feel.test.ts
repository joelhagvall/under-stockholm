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
  resolveDoorway,
} from '../src/game/feel';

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
