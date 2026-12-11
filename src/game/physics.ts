import type { BoxLike } from './gfx/builder';

/** What the game does with a static collider once made: switch it on and off, or move it. */
export interface StaticCollider {
  setEnabled(enabled: boolean): void;
  isEnabled(): boolean;
  setTranslation(at: BoxLike): void;
  translation(): BoxLike;
}

/** A box, turned about the z axis (`angleZ`) or about the y axis (`angleY`). */
interface Shape {
  center: BoxLike;
  half: BoxLike;
  angleZ: number;
  angleY: number;
}

/** Movement options matching the character controller behavior. */
export interface MoveOptions {
  offset?: number;
  autostepHeight?: number;
  autostepMinWidth?: number;
  snapToGround?: number;
  maxSlopeClimbAngle?: number;
  wasGrounded?: boolean;
}

export interface MoveResult {
  x: number;
  y: number;
  z: number;
  grounded: boolean;
}

interface Hit {
  nx: number;
  ny: number;
  nz: number;
  depth: number;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/**
 * A static box held in the spatial grid: switched on only while its owner wants it (`setEnabled`) and it lies within
 * reach of the player (`Physics.focus`).
 */
class StaticBox implements StaticCollider {
  /** What its owner asked for: a gate stands open, the night's track work is gone. */
  wanted = true;
  /** Within `FOCUS.reach` of the player, or nothing focused yet. */
  inRange = true;
  /** World-space bounding box for fast broadphase rejection and x-bucketing. */
  x0 = 0;
  x1 = 0;
  y0 = 0;
  y1 = 0;
  z0 = 0;
  z1 = 0;
  cosZ = 1;
  sinZ = 0;
  cosY = 1;
  sinY = 0;
  /** The x-buckets it is listed in. */
  buckets: number[] = [];

  constructor(public shape: Shape, private readonly physics: Physics) {
    if (shape.angleZ) {
      this.cosZ = Math.cos(shape.angleZ);
      this.sinZ = Math.sin(shape.angleZ);
    } else if (shape.angleY) {
      this.cosY = Math.cos(shape.angleY);
      this.sinY = Math.sin(shape.angleY);
    }
    this.updateBounds();
  }

  private updateBounds(): void {
    const { center: c, half: h, angleZ, angleY } = this.shape;
    let ex = h.x;
    let ey = h.y;
    let ez = h.z;
    if (angleZ) {
      const ca = Math.abs(this.cosZ);
      const sa = Math.abs(this.sinZ);
      ex = h.x * ca + h.y * sa;
      ey = h.x * sa + h.y * ca;
    } else if (angleY) {
      const ca = Math.abs(this.cosY);
      const sa = Math.abs(this.sinY);
      ex = h.x * ca + h.z * sa;
      ez = h.x * sa + h.z * ca;
    }
    this.x0 = c.x - ex;
    this.x1 = c.x + ex;
    this.y0 = c.y - ey;
    this.y1 = c.y + ey;
    this.z0 = c.z - ez;
    this.z1 = c.z + ez;
  }

  get active(): boolean {
    return this.wanted && this.inRange;
  }

  isEnabled(): boolean {
    return this.active;
  }

  setEnabled(enabled: boolean): void {
    this.wanted = enabled;
  }

  translation(): BoxLike {
    return { ...this.shape.center };
  }

  setTranslation(at: BoxLike): void {
    this.shape = { ...this.shape, center: { x: at.x, y: at.y, z: at.z } };
    this.updateBounds();
    this.physics.rebucket(this);
  }
}

/**
 * Spatial grid reach and bucket width along x (the network runs along x). Static boxes outside `reach` are marked
 * inactive by `Physics.focus`, and movement queries only inspect the immediate x-buckets around the player.
 */
export const FOCUS = { reach: 1050, bucket: 150 };

/** Maximum step distance per substep so the player capsule cannot tunnel through thin train doors or walls. */
const MAX_SUBSTEP = 0.14;
const EPS = 1e-6;

/** Exact penetration of a vertical capsule (center cx, cy, cz; segment half-height hh; radius r) against a StaticBox. */
function capsuleBoxHit(cx: number, cy: number, cz: number, hh: number, r: number, b: StaticBox): Hit | null {
  if (cx + r <= b.x0 || cx - r >= b.x1 || cy + hh + r <= b.y0 || cy - hh - r >= b.y1 || cz + r <= b.z0 || cz - r >= b.z1) {
    return null;
  }
  const { center, half, angleZ, angleY } = b.shape;
  const hx = half.x;
  const hy = half.y;
  const hz = half.z;
  const wx = cx - center.x;
  const wy = cy - center.y;
  const wz = cz - center.z;

  if (!angleZ) {
    // Axis-aligned or Y-turned: capsule segment stays strictly vertical in box-local space.
    const lx = angleY ? wx * b.cosY - wz * b.sinY : wx;
    const lz = angleY ? wx * b.sinY + wz * b.cosY : wz;
    const lo = wy - hh;
    const hi = wy + hh;
    const py = hi < -hy ? hi : lo > hy ? lo : 0.5 * (Math.max(lo, -hy) + Math.min(hi, hy));
    const qx = clamp(lx, -hx, hx);
    const qy = clamp(py, -hy, hy);
    const qz = clamp(lz, -hz, hz);
    const dx = lx - qx;
    const dy = py - qy;
    const dz = lz - qz;
    const d2 = dx * dx + dy * dy + dz * dz;
    let lnx: number;
    let lny: number;
    let lnz: number;
    let depth: number;
    if (d2 > 1e-12) {
      const dist = Math.sqrt(d2);
      if (dist >= r) return null;
      const inv = 1 / dist;
      lnx = dx * inv;
      lny = dy * inv;
      lnz = dz * inv;
      depth = r - dist;
    } else {
      // Segment point inside box: pick shallowest face exit to push capsule clear.
      const pxPos = hx - lx + r;
      const pxNeg = hx + lx + r;
      const pzPos = hz - lz + r;
      const pzNeg = hz + lz + r;
      const pyPos = hy - lo + r;
      const pyNeg = hi + hy + r;
      depth = pxPos;
      lnx = 1; lny = 0; lnz = 0;
      if (pxNeg < depth) { depth = pxNeg; lnx = -1; lny = 0; lnz = 0; }
      if (pzPos < depth) { depth = pzPos; lnx = 0; lny = 0; lnz = 1; }
      if (pzNeg < depth) { depth = pzNeg; lnx = 0; lny = 0; lnz = -1; }
      if (pyPos < depth) { depth = pyPos; lnx = 0; lny = 1; lnz = 0; }
      if (pyNeg < depth) { depth = pyNeg; lnx = 0; lny = -1; lnz = 0; }
    }
    if (!angleY) return { nx: lnx, ny: lny, nz: lnz, depth };
    return { nx: lnx * b.cosY + lnz * b.sinY, ny: lny, nz: -lnx * b.sinY + lnz * b.cosY, depth };
  }

  // Z-tilted box (escalator, stairs, ramp): transform segment endpoints into box-local XY plane.
  const ay0 = wy - hh;
  const by0 = wy + hh;
  const ax = wx * b.cosZ + ay0 * b.sinZ;
  const ay = -wx * b.sinZ + ay0 * b.cosZ;
  const bx = wx * b.cosZ + by0 * b.sinZ;
  const by = -wx * b.sinZ + by0 * b.cosZ;
  const vx = bx - ax;
  const vy = by - ay;
  const lz = wz;
  const qz = clamp(lz, -hz, hz);
  const dz = lz - qz;
  const dz2 = dz * dz;
  if (dz2 >= r * r) return null;

  // Piecewise-quadratic exact closest point on segment t in [0, 1] to box [-hx, hx] x [-hy, hy].
  const cuts: number[] = [0, 1];
  if (Math.abs(vx) > EPS) {
    const t1 = (-hx - ax) / vx;
    const t2 = (hx - ax) / vx;
    if (t1 > 0 && t1 < 1) cuts.push(t1);
    if (t2 > 0 && t2 < 1) cuts.push(t2);
  }
  if (Math.abs(vy) > EPS) {
    const t3 = (-hy - ay) / vy;
    const t4 = (hy - ay) / vy;
    if (t3 > 0 && t3 < 1) cuts.push(t3);
    if (t4 > 0 && t4 < 1) cuts.push(t4);
  }
  cuts.sort((u, v) => u - v);

  let bestD2 = Infinity;
  let bestDx = 0;
  let bestDy = 0;
  const evalT = (t: number) => {
    const px = ax + vx * t;
    const py = ay + vy * t;
    const dx = px - clamp(px, -hx, hx);
    const dy = py - clamp(py, -hy, hy);
    const d2 = dx * dx + dy * dy + dz2;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestDx = dx;
      bestDy = dy;
    }
  };
  for (let i = 0; i < cuts.length - 1; i++) {
    const t0 = cuts[i];
    const t1 = cuts[i + 1];
    if (t1 - t0 < EPS) {
      evalT(t0);
      continue;
    }
    const tm = 0.5 * (t0 + t1);
    const mx = ax + vx * tm;
    const my = ay + vy * tm;
    let qa = 0;
    let qb = 0;
    if (mx < -hx) { qa += vx * vx; qb += vx * (ax + hx); }
    else if (mx > hx) { qa += vx * vx; qb += vx * (ax - hx); }
    if (my < -hy) { qa += vy * vy; qb += vy * (ay + hy); }
    else if (my > hy) { qa += vy * vy; qb += vy * (ay - hy); }
    const tStar = qa > 1e-12 ? clamp(-qb / qa, t0, t1) : t0;
    evalT(t0);
    evalT(tStar);
    evalT(t1);
  }

  let lnx: number;
  let lny: number;
  let lnz: number;
  let depth: number;
  if (bestD2 > 1e-12) {
    const dist = Math.sqrt(bestD2);
    if (dist >= r) return null;
    const inv = 1 / dist;
    lnx = bestDx * inv;
    lny = bestDy * inv;
    lnz = dz * inv;
    depth = r - dist;
  } else {
    const minX = Math.min(ax, bx);
    const maxX = Math.max(ax, bx);
    const minY = Math.min(ay, by);
    const maxY = Math.max(ay, by);
    const pxPos = hx - minX + r;
    const pxNeg = maxX + hx + r;
    const pyPos = hy - minY + r;
    const pyNeg = maxY + hy + r;
    const pzPos = hz - lz + r;
    const pzNeg = lz + hz + r;
    depth = pyPos;
    lnx = 0; lny = 1; lnz = 0;
    if (pyNeg < depth) { depth = pyNeg; lnx = 0; lny = -1; lnz = 0; }
    if (pxPos < depth) { depth = pxPos; lnx = 1; lny = 0; lnz = 0; }
    if (pxNeg < depth) { depth = pxNeg; lnx = -1; lny = 0; lnz = 0; }
    if (pzPos < depth) { depth = pzPos; lnx = 0; lny = 0; lnz = 1; }
    if (pzNeg < depth) { depth = pzNeg; lnx = 0; lny = 0; lnz = -1; }
  }
  return { nx: lnx * b.cosZ - lny * b.sinZ, ny: lnx * b.sinZ + lny * b.cosZ, nz: lnz, depth };
}

/**
 * Pure TypeScript collision world: static boxes, hand-moved train boxes and a double-precision capsule character
 * controller. Zero WASM, zero dynamic bodies, O(local buckets) per step.
 */
export class Physics {
  /** Every static box, listed by the `FOCUS.bucket`s of x it reaches into. */
  private readonly buckets = new Map<number, Set<StaticBox>>();
  /** All registered boxes for O(1) count and leak checks. */
  private readonly all = new Set<StaticBox>();
  /** The buckets now in reach of the player, or null before the first `focus`: everything is on. */
  private range: [number, number] | null = null;
  /** Reused scratch set/array to avoid per-frame allocations during queries. */
  private readonly seen = new Set<StaticBox>();
  private readonly nearby: StaticBox[] = [];

  /** Number of static colliders currently registered in the world. */
  get colliderCount(): number {
    return this.all.size;
  }

  /** Visits every registered collider (used by tests to verify positions and zero leaks). */
  forEachCollider(fn: (collider: StaticCollider) => void): void {
    for (const b of this.all) fn(b);
  }

  /** Static axis-aligned box from min/max corners. */
  box(min: BoxLike, max: BoxLike): StaticCollider {
    return this.add({
      center: { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 },
      half: { x: Math.abs(max.x - min.x) / 2, y: Math.abs(max.y - min.y) / 2, z: Math.abs(max.z - min.z) / 2 },
      angleZ: 0,
      angleY: 0,
    });
  }

  /** Static box rotated about the z axis (used for inclined escalator and stair surfaces). */
  tiltedBox(center: BoxLike, half: BoxLike, angleZ: number): StaticCollider {
    return this.add({ center, half, angleZ, angleY: 0 });
  }

  /** Static box turned about the y axis by `angleY`, its x half along (cos, -sin) in x and z: a slanted wall. */
  turnedBox(center: BoxLike, half: BoxLike, angleY: number): StaticCollider {
    return this.add({ center, half, angleZ: 0, angleY });
  }

  /** Takes a static collider away again, for what a lazy build laid and its teardown lets go of. */
  remove(collider: StaticCollider): void {
    const b = collider as StaticBox;
    this.unlist(b);
    this.all.delete(b);
  }

  /**
   * Switches on the static boxes within `FOCUS.reach` of `x` and off the rest (see `FOCUS`). Cheap while the player
   * stays among the same buckets; a teleport switches only the buckets entering and leaving range.
   */
  focus(x: number): void {
    const r0 = Math.floor((x - FOCUS.reach) / FOCUS.bucket);
    const r1 = Math.floor((x + FOCUS.reach) / FOCUS.bucket);
    const was = this.range;
    if (was && was[0] === r0 && was[1] === r1) return;
    this.range = [r0, r1];
    if (!was) {
      for (const b of this.all) this.place(b);
      return;
    }
    for (let k = was[0]; k <= was[1]; k++) {
      if (k >= r0 && k <= r1) continue;
      const set = this.buckets.get(k);
      if (set) for (const b of set) this.place(b);
    }
    for (let k = r0; k <= r1; k++) {
      if (k >= was[0] && k <= was[1]) continue;
      const set = this.buckets.get(k);
      if (set) for (const b of set) this.place(b);
    }
  }

  /** Lists a moved box again under the buckets it reaches now. */
  rebucket(b: StaticBox): void {
    this.unlist(b);
    this.list(b);
    this.place(b);
  }

  /** No-op: broadphase buckets stay up to date on add/move/remove. */
  step(_dt: number): void {}

  /**
   * Moves a vertical capsule by `desired` with wall sliding, walkable-slope climbing, auto-step and ground snap.
   * Returns the resolved delta `{ x, y, z }` and whether the capsule is standing on walkable ground.
   */
  moveCapsule(center: BoxLike, halfHeight: number, radius: number, desired: BoxLike, options: MoveOptions = {}): MoveResult {
    const offset = options.offset ?? 0.02;
    const autostep = options.autostepHeight ?? 0;
    const snap = options.snapToGround ?? 0;
    const maxSlopeCos = Math.cos(options.maxSlopeClimbAngle ?? (42 * Math.PI) / 180);
    const wasGrounded = options.wasGrounded ?? false;
    const effR = radius + offset;

    // Gather all active colliders whose AABB overlaps the swept capsule volume.
    const padX = effR + 0.1;
    const padY = halfHeight + effR + Math.max(autostep, snap) + 0.1;
    const minX = Math.min(center.x, center.x + desired.x) - padX;
    const maxX = Math.max(center.x, center.x + desired.x) + padX;
    const minY = Math.min(center.y, center.y + desired.y) - padY;
    const maxY = Math.max(center.y, center.y + desired.y) + padY;
    const minZ = Math.min(center.z, center.z + desired.z) - padX;
    const maxZ = Math.max(center.z, center.z + desired.z) + padX;

    this.collectNearby(minX, maxX, minY, maxY, minZ, maxZ);

    let x = center.x;
    let y = center.y;
    let z = center.z;
    let grounded = false;

    // 1. Horizontal movement with substeps, slope climbing and auto-step.
    const horizDist = Math.hypot(desired.x, desired.z);
    if (horizDist > EPS) {
      const steps = Math.max(1, Math.ceil(horizDist / MAX_SUBSTEP));
      const sx = desired.x / steps;
      const sz = desired.z / steps;
      for (let s = 0; s < steps; s++) {
        const beforeX = x;
        const beforeY = y;
        const beforeZ = z;
        x += sx;
        z += sz;
        let hitWall = false;
        for (let iter = 0; iter < 5; iter++) {
          let worst: Hit | null = null;
          for (let i = 0; i < this.nearby.length; i++) {
            const h = capsuleBoxHit(x, y, z, halfHeight, effR, this.nearby[i]);
            if (h && (!worst || h.depth > worst.depth)) worst = h;
          }
          if (!worst || worst.depth <= EPS) break;
          if (worst.ny >= maxSlopeCos) {
            // Walkable slope (escalator or ramp): lift along Y so horizontal stride stays smooth.
            const lift = worst.depth / worst.ny;
            y += lift;
            grounded = true;
          } else {
            if (worst.ny > -0.5) hitWall = true;
            x += worst.nx * worst.depth;
            y += worst.ny * worst.depth;
            z += worst.nz * worst.depth;
          }
        }

        // Auto-step: if blocked by a low step/curb, try stepping up and advancing.
        if (hitWall && autostep > 0 && (wasGrounded || grounded || desired.y <= 0)) {
          const movedSq = (x - beforeX) * (x - beforeX) + (z - beforeZ) * (z - beforeZ);
          if (movedSq < (sx * sx + sz * sz) * 0.65) {
            const stepped = this.tryAutostep(beforeX, beforeY, beforeZ, sx, sz, halfHeight, effR, autostep, maxSlopeCos);
            if (stepped) {
              const stepMovedSq = (stepped.x - beforeX) * (stepped.x - beforeX) + (stepped.z - beforeZ) * (stepped.z - beforeZ);
              if (stepMovedSq > movedSq + 1e-6) {
                x = stepped.x;
                y = stepped.y;
                z = stepped.z;
                grounded = true;
              }
            }
          }
        }
      }
    }

    // 2. Vertical movement (gravity, jump, or ground probe when standing still).
    const dy = desired.y;
    const vSteps = Math.max(1, Math.ceil(Math.abs(dy) / MAX_SUBSTEP));
    const sy = dy / vSteps;
    for (let s = 0; s < vSteps; s++) {
      y += sy;
      for (let iter = 0; iter < 4; iter++) {
        let worst: Hit | null = null;
        for (let i = 0; i < this.nearby.length; i++) {
          const h = capsuleBoxHit(x, y, z, halfHeight, effR, this.nearby[i]);
          if (h && (!worst || h.depth > worst.depth)) worst = h;
        }
        if (!worst || worst.depth <= EPS) break;
        if (worst.ny >= maxSlopeCos && dy <= 0) {
          grounded = true;
          y += worst.depth / worst.ny;
        } else {
          x += worst.nx * worst.depth;
          y += worst.ny * worst.depth;
          z += worst.nz * worst.depth;
        }
      }
    }

    // 3. Standing ground check when dy == 0 (feet resting on floor at skin boundary).
    if (!grounded && dy <= 0) {
      const probeY = y - 0.025;
      for (let i = 0; i < this.nearby.length; i++) {
        const h = capsuleBoxHit(x, probeY, z, halfHeight, effR, this.nearby[i]);
        if (h && h.ny >= maxSlopeCos) {
          grounded = true;
          break;
        }
      }
    }

    // 4. Snap to ground when walking down stairs, escalators or ramps.
    if (!grounded && wasGrounded && dy <= 0 && snap > 0) {
      const snapped = this.dropOntoGround(x, y, z, halfHeight, effR, snap, maxSlopeCos);
      if (snapped !== null) {
        y = snapped;
        grounded = true;
      }
    }

    return { x: x - center.x, y: y - center.y, z: z - center.z, grounded };
  }

  /** Attempts to step up by up to `maxStep`, advance `(sx, sz)`, and land on a walkable surface. */
  private tryAutostep(
    bx: number, by: number, bz: number, sx: number, sz: number,
    hh: number, effR: number, maxStep: number, maxSlopeCos: number,
  ): { x: number; y: number; z: number } | null {
    // Lift upward, clamped by any ceiling overhead.
    let liftY = by + maxStep;
    for (let i = 0; i < this.nearby.length; i++) {
      const h = capsuleBoxHit(bx, liftY, bz, hh, effR, this.nearby[i]);
      if (h && h.ny < -0.5) liftY += h.ny * h.depth;
    }
    if (liftY <= by + 0.02) return null;

    // Move horizontally at lifted height and resolve side collisions.
    let nx = bx + sx;
    let ny = liftY;
    let nz = bz + sz;
    for (let iter = 0; iter < 4; iter++) {
      let worst: Hit | null = null;
      for (let i = 0; i < this.nearby.length; i++) {
        const h = capsuleBoxHit(nx, ny, nz, hh, effR, this.nearby[i]);
        if (h && (!worst || h.depth > worst.depth)) worst = h;
      }
      if (!worst || worst.depth <= EPS) break;
      nx += worst.nx * worst.depth;
      ny += worst.ny * worst.depth;
      nz += worst.nz * worst.depth;
    }

    // Drop back down onto the step top within the lifted range (allow slightly lower normal on a sharp curb lip).
    const landed = this.dropOntoGround(nx, ny, nz, hh, effR, ny - by + 0.04, Math.min(maxSlopeCos, 0.35));
    if (landed === null || landed - by > maxStep + 0.02) return null;
    return { x: nx, y: landed, z: nz };
  }

  /** Drops vertically by up to `maxDrop` to find the highest walkable surface beneath `(x, y, z)`. */
  private dropOntoGround(
    x: number, y: number, z: number, hh: number, effR: number, maxDrop: number, maxSlopeCos: number,
  ): number | null {
    const steps = Math.max(2, Math.ceil(maxDrop / 0.08));
    const step = maxDrop / steps;
    let curY = y;
    for (let s = 0; s < steps; s++) {
      curY -= step;
      let bestFloor: Hit | null = null;
      for (let i = 0; i < this.nearby.length; i++) {
        const h = capsuleBoxHit(x, curY, z, hh, effR, this.nearby[i]);
        if (!h || h.depth <= EPS) continue;
        if (h.ny >= maxSlopeCos && (!bestFloor || h.depth > bestFloor.depth)) bestFloor = h;
      }
      if (bestFloor) {
        const landedY = curY + bestFloor.depth / bestFloor.ny;
        // Verify no wall or ceiling overlaps at the landed position.
        for (let i = 0; i < this.nearby.length; i++) {
          const h = capsuleBoxHit(x, landedY, z, hh, effR, this.nearby[i]);
          if (h && h.depth > 0.02 && h.ny < maxSlopeCos) return null;
        }
        return landedY;
      }
    }
    return null;
  }

  private collectNearby(minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number): void {
    this.seen.clear();
    this.nearby.length = 0;
    const k0 = Math.floor(minX / FOCUS.bucket);
    const k1 = Math.floor(maxX / FOCUS.bucket);
    for (let k = k0; k <= k1; k++) {
      const set = this.buckets.get(k);
      if (!set) continue;
      for (const b of set) {
        if (!b.active || this.seen.has(b)) continue;
        this.seen.add(b);
        if (b.x1 < minX || b.x0 > maxX || b.y1 < minY || b.y0 > maxY || b.z1 < minZ || b.z0 > maxZ) continue;
        this.nearby.push(b);
      }
    }
  }

  /** On or off by whether any of its buckets is in range. */
  private place(b: StaticBox): void {
    const r = this.range;
    b.inRange = !r || b.buckets.some((k) => k >= r[0] && k <= r[1]);
  }

  private list(b: StaticBox): void {
    const k0 = Math.floor(b.x0 / FOCUS.bucket);
    const k1 = Math.floor(b.x1 / FOCUS.bucket);
    b.buckets = [];
    for (let k = k0; k <= k1; k++) {
      b.buckets.push(k);
      let set = this.buckets.get(k);
      if (!set) this.buckets.set(k, (set = new Set()));
      set.add(b);
    }
  }

  private unlist(b: StaticBox): void {
    for (const k of b.buckets) this.buckets.get(k)?.delete(b);
    b.buckets = [];
  }

  private add(shape: Shape): StaticCollider {
    const b = new StaticBox({ center: { ...shape.center }, half: { ...shape.half }, angleZ: shape.angleZ, angleY: shape.angleY }, this);
    this.all.add(b);
    this.list(b);
    this.place(b);
    return b;
  }
}
