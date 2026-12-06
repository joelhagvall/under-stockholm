/**
 * Tactile feel primitives: jump coyote time and buffering, closing-door boarding
 * grace, interaction target memory, hitstop freeze frames and impact flashes.
 * Kept pure (no three.js or Rapier) so every timing rule can be unit-tested.
 */

/** How long after leaving the ground a jump press still fires, in seconds. */
export const JUMP_COYOTE = 0.11;
/** How long before landing an early jump press is remembered, in seconds. */
export const JUMP_BUFFER = 0.11;

/** Door openness above which the doorway collider stays open (matches inclined lifts). */
export const DOOR_PASSABLE = 0.3;
/** Boarding grace window after doors close past `DOOR_PASSABLE`, in seconds. */
export const DOOR_COYOTE = 0.18;

/** How long a recently valid interactable or climb spot stays usable after stepping off, in seconds. */
export const INTERACT_COYOTE = 0.15;

/** Hitstop freeze durations for high-impact events, in seconds. */
export const HITSTOP = {
  punch: 0.06,
  hitBack: 0.075,
  brake: 0.055,
  strike: 0.1,
} as const;

export type FlashKind = 'power' | 'strike' | 'hit' | 'shutter';

/** High-contrast impact-frame flash durations, in seconds (about 2 to 3 frames at 60 Hz). */
export const FLASH_DURATION: Record<FlashKind, number> = {
  power: 0.045,
  strike: 0.05,
  hit: 0.045,
  shutter: 0.04,
};

/**
 * Coyote time and jump buffering for a character controller.
 * Consuming a jump zeroes both timers so a single press can never double-jump.
 */
export class JumpTiming {
  private coyote = 0;
  private buffer = 0;

  queue(): void {
    this.buffer = JUMP_BUFFER;
  }

  reset(): void {
    this.coyote = 0;
    this.buffer = 0;
  }

  /** Advances timers by `dt` and returns true on the exact frame a jump should launch. */
  step(dt: number, grounded: boolean, canJump: boolean): boolean {
    if (grounded) this.coyote = JUMP_COYOTE;
    else this.coyote = Math.max(0, this.coyote - dt);

    if (!canJump) {
      this.buffer = 0;
      return false;
    }
    if (this.buffer > 0 && this.coyote > 0) {
      this.buffer = 0;
      this.coyote = 0;
      return true;
    }
    this.buffer = Math.max(0, this.buffer - dt);
    return false;
  }

  get coyoteLeft(): number {
    return this.coyote;
  }

  get bufferLeft(): number {
    return this.buffer;
  }
}

/**
 * Tracks the short boarding grace window right after a train's doors cross below
 * `DOOR_PASSABLE` while standing at a platform. Cleared immediately if the train moves.
 */
export class DoorGrace {
  private wasPassable = false;
  private remaining = 0;

  update(dt: number, doorsOpen: number, closingAtPlatform: boolean): boolean {
    if (!closingAtPlatform && doorsOpen <= DOOR_PASSABLE) {
      this.wasPassable = false;
      this.remaining = 0;
      return false;
    }
    if (doorsOpen > DOOR_PASSABLE) {
      this.wasPassable = true;
      this.remaining = 0;
      return false;
    }
    if (this.wasPassable && closingAtPlatform) {
      this.wasPassable = false;
      this.remaining = DOOR_COYOTE;
    } else if (this.remaining > 0) {
      this.remaining = Math.max(0, this.remaining - dt);
    }
    return this.remaining > 0;
  }

  reset(): void {
    this.wasPassable = false;
    this.remaining = 0;
  }

  get active(): boolean {
    return this.remaining > 0;
  }
}

export interface DoorwayQuery {
  doorsOpen: number;
  graceActive: boolean;
  side: -1 | 1;
  /** Player z relative to train center. */
  lz: number;
  /** Player's desired horizontal z velocity before wall collision. */
  intentZ: number;
  trainHalfW: number;
}

/**
 * Resolves a player at a closing train doorway:
 * - `'in'` pulls a player pressing into the doorway during boarding grace (or straddling inside) into the cabin.
 * - `'out'` nudges a player straddling the outer threshold onto the platform once the doors seal.
 * - `null` leaves the player untouched.
 */
export function resolveDoorway(q: DoorwayQuery): 'in' | 'out' | null {
  if (Math.sign(q.lz) !== q.side) return null;
  const dist = Math.abs(q.lz);
  if (q.graceActive && q.doorsOpen <= DOOR_PASSABLE) {
    if (dist >= q.trainHalfW - 0.45 && dist <= q.trainHalfW + 0.65 && q.side * q.intentZ < -0.5) {
      return 'in';
    }
  }
  if (q.doorsOpen <= 0 || q.doorsOpen > DOOR_PASSABLE) return null;
  if (dist < q.trainHalfW - 0.45 || dist > q.trainHalfW + 0.45) return null;
  return dist < q.trainHalfW ? 'in' : 'out';
}

/**
 * Remembers the last valid interaction or climb target for `INTERACT_COYOTE` seconds
 * after leaving its trigger radius so pressing E a frame late still succeeds.
 */
export class CoyoteTarget<T> {
  private saved: T | null = null;
  private remaining = 0;

  update(live: T | null, dt: number, stillValid?: (item: T) => boolean): T | null {
    if (live !== null) {
      this.saved = live;
      this.remaining = INTERACT_COYOTE;
      return live;
    }
    if (this.saved === null) return null;
    this.remaining = Math.max(0, this.remaining - dt);
    if (this.remaining <= 0 || (stillValid && !stillValid(this.saved))) {
      this.clear();
      return null;
    }
    return this.saved;
  }

  /** Returns the remembered target without advancing time, if still valid. */
  peek(stillValid?: (item: T) => boolean): T | null {
    if (this.saved === null || this.remaining <= 0) return null;
    if (stillValid && !stillValid(this.saved)) {
      this.clear();
      return null;
    }
    return this.saved;
  }

  clear(): void {
    this.saved = null;
    this.remaining = 0;
  }
}

/**
 * Brief simulation pause on heavy impacts. Never stacks indefinitely: taking the max
 * keeps back-to-back events crisp without feeling like a stutter.
 */
export class Hitstop {
  private remaining = 0;

  trigger(seconds: number): void {
    if (seconds > this.remaining) this.remaining = seconds;
  }

  /** Advances the freeze by `dt`. Returns true while simulation should stay frozen. */
  step(dt: number): boolean {
    if (this.remaining <= 0) return false;
    this.remaining = Math.max(0, this.remaining - dt);
    return true;
  }

  clear(): void {
    this.remaining = 0;
  }

  get active(): boolean {
    return this.remaining > 0;
  }
}

/**
 * High-contrast 1 to 3 frame overlay flash for decisive events.
 * Always shows for at least one rendered frame even under large `dt` steps.
 */
export class ImpactFlash {
  private kind: FlashKind | null = null;
  private remaining = 0;
  private fresh = false;

  trigger(kind: FlashKind): void {
    this.kind = kind;
    this.remaining = FLASH_DURATION[kind];
    this.fresh = true;
  }

  /** Advances by `dt` and returns the active flash kind to display, or null. */
  step(dt: number): FlashKind | null {
    if (this.kind === null) return null;
    if (this.fresh) {
      this.fresh = false;
      return this.kind;
    }
    this.remaining = Math.max(0, this.remaining - dt);
    if (this.remaining <= 0) {
      this.kind = null;
      return null;
    }
    return this.kind;
  }

  clear(): void {
    this.kind = null;
    this.remaining = 0;
    this.fresh = false;
  }

  get current(): FlashKind | null {
    return this.kind;
  }
}

/** Ground acceleration/friction and airborne steering response rates (1/s). */
export const MOVE_RATES = {
  groundAccel: 18,
  groundFriction: 16,
  airAccel: 4.5,
  airDrag: 0.8,
} as const;

/** Minimum downward landing speed (m/s) that triggers a tactile dip and landing thump. */
export const LAND_MIN_SPEED = 2.2;

/**
 * Exponentially blends horizontal velocity toward desired input velocity: crisp start/stop
 * on the ground, momentum preservation with gentle correction while airborne.
 * Mutates `out` in place to avoid per-frame allocations.
 */
export function stepHorizontalVelocity(
  out: { x: number; z: number },
  targetX: number,
  targetZ: number,
  dt: number,
  grounded: boolean,
): void {
  const hasInput = targetX * targetX + targetZ * targetZ > 1e-6;
  const rate = grounded
    ? (hasInput ? MOVE_RATES.groundAccel : MOVE_RATES.groundFriction)
    : (hasInput ? MOVE_RATES.airAccel : MOVE_RATES.airDrag);
  const blend = 1 - Math.exp(-Math.max(0, dt) * rate);
  out.x += (targetX - out.x) * blend;
  out.z += (targetZ - out.z) * blend;
  if (!hasInput && grounded && out.x * out.x + out.z * out.z < 0.0004) {
    out.x = 0;
    out.z = 0;
  }
}

/** Normalized landing impact strength (0..1) from vertical speed immediately before touchdown. */
export function landingImpact(vyBeforeLand: number): number {
  if (!Number.isFinite(vyBeforeLand) || vyBeforeLand >= -LAND_MIN_SPEED) return 0;
  return Math.min(1, (-vyBeforeLand - LAND_MIN_SPEED) / 9);
}

/**
 * Serializes blackout transitions so overlapping teleports never fight over the
 * fade curtain, and always lifts the curtain even when a callback throws.
 */
export class FadeQueue {
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private readonly setVisible: (on: boolean) => void,
    private readonly wait: (ms: number) => Promise<void>,
    private readonly fadeInMs = 450,
    private readonly fadeOutMs = 250,
  ) {}

  run(during: () => void): Promise<void> {
    const task = async () => {
      this.setVisible(true);
      try {
        await this.wait(this.fadeInMs);
        during();
        await this.wait(this.fadeOutMs);
      } finally {
        this.setVisible(false);
      }
    };
    const next = this.chain.then(task, task);
    this.chain = next.catch(() => {});
    return next;
  }
}

