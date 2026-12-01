import type RAPIER from '@dimforge/rapier3d';
import type { BoxLike } from './gfx/builder';

export type Rapier = typeof RAPIER;

export async function loadRapier(): Promise<Rapier> {
  // Vite streams the separate WASM binary instead of parsing and decoding it as JavaScript.
  const mod = await import('@dimforge/rapier3d');
  // LinkedIn's in-app browser on iOS once handed back the module without its default export. The default is only the
  // namespace itself, so fall back to it; if even that lacks World, read the live bindings again a moment later.
  for (let attempt = 0; ; attempt++) {
    const rapier = (mod.default ?? mod) as Rapier | undefined;
    if (rapier?.World) return rapier;
    if (attempt) throw new Error(`Rapier loaded without World: ${Object.keys(mod).slice(0, 8).join(',') || 'empty'}`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

/** What the game does with a static collider once made: switch it on and off, or move it. */
export type StaticCollider = Pick<RAPIER.Collider, 'setEnabled' | 'setTranslation'>;

/** A box, turned about the z axis (`angleZ`) or about the y axis (`angleY`). */
interface Shape { center: BoxLike; half: BoxLike; angleZ: number; angleY?: number }

/**
 * A static box as the game holds it: made at once, or when Rapier is up (`Physics.attach`), and switched on only while
 * its owner wants it (`setEnabled`) and it lies within reach of the player (`Physics.focus`).
 */
class StaticBox implements StaticCollider {
  /** What its owner asked for: a gate stands open, the night's track work is gone. */
  private wanted = true;
  /** Within `FOCUS.reach` of the player, or nothing focused yet. */
  inRange = true;
  collider: RAPIER.Collider | null = null;
  /** Its extent along x, for `Physics.focus`. */
  x0: number;
  x1: number;
  /** The buckets it is listed in. */
  buckets: number[] = [];

  constructor(public shape: Shape, private readonly physics: Physics) {
    const r = Math.hypot(shape.half.x, shape.half.y, shape.half.z);
    const reach = shape.angleZ || shape.angleY ? r : shape.half.x;
    this.x0 = shape.center.x - reach;
    this.x1 = shape.center.x + reach;
  }

  setEnabled(enabled: boolean): void {
    this.wanted = enabled;
    this.apply();
  }

  setTranslation(at: RAPIER.Vector): void {
    const dx = at.x - this.shape.center.x;
    this.shape = { ...this.shape, center: { x: at.x, y: at.y, z: at.z } };
    this.x0 += dx;
    this.x1 += dx;
    this.collider?.setTranslation(at);
    this.physics.rebucket(this);
  }

  apply(): void {
    this.collider?.setEnabled(this.wanted && this.inRange);
  }

  made(collider: RAPIER.Collider): void {
    this.collider = collider;
    this.apply();
  }
}

/**
 * Rapier's step costs time for every collider switched on, wherever it lies: the network's tens of thousands of static
 * boxes, the commuter trains' among them, cost more than all the rest of a frame on a slow phone. Only those within
 * `reach` of the player along x are on (`Physics.focus`); `bucket` is how coarsely they are listed by x.
 */
export const FOCUS = { reach: 1500, bucket: 250 };

/**
 * Thin wrapper over a Rapier world. No dynamic bodies: static geometry, hand-moved train colliders and a character.
 * Stepping only refreshes the broad phase. It can be made before Rapier has loaded, so the world is built while the
 * WASM binary still downloads: static boxes asked for until then are queued and made in `attach`. Everything else
 * (`world`, `R`) needs Rapier and throws before it.
 */
export class Physics {
  private rapier: Rapier | null = null;
  private rapierWorld: RAPIER.World | null = null;
  /** Every static box, listed by the `FOCUS.bucket`s of x it reaches into. */
  private readonly buckets = new Map<number, Set<StaticBox>>();
  /** The buckets now in reach of the player, or null before the first `focus`: everything is on. */
  private range: [number, number] | null = null;

  constructor(R?: Rapier) {
    if (R) this.attach(R);
  }

  get R(): Rapier {
    if (!this.rapier) throw new Error('Physics used before Rapier loaded');
    return this.rapier;
  }

  get world(): RAPIER.World {
    if (!this.rapierWorld) throw new Error('Physics used before Rapier loaded');
    return this.rapierWorld;
  }

  /** Takes Rapier once it has loaded, and makes every static box asked for before. */
  attach(R: Rapier): void {
    this.rapier = R;
    this.rapierWorld = new R.World({ x: 0, y: 0, z: 0 });
    for (const list of this.buckets.values()) for (const b of list) if (!b.collider) b.made(this.make(b.shape));
  }

  /** Static axis-aligned box from min/max corners. */
  box(min: BoxLike, max: BoxLike): StaticCollider {
    return this.add({
      center: { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2 },
      half: { x: (max.x - min.x) / 2, y: (max.y - min.y) / 2, z: (max.z - min.z) / 2 },
      angleZ: 0,
    });
  }

  /** Static box rotated about the z axis (used for inclined escalator and stair surfaces). */
  tiltedBox(center: BoxLike, half: BoxLike, angleZ: number): StaticCollider {
    return this.add({ center, half, angleZ });
  }

  /** Static box turned about the y axis by `angleY`, its x half along the direction (cos, -sin) in x and z: a wall that runs at a slant. */
  turnedBox(center: BoxLike, half: BoxLike, angleY: number): StaticCollider {
    return this.add({ center, half, angleZ: 0, angleY });
  }

  /** Takes a static collider away again, for what a lazy build laid and its teardown lets go of. */
  remove(collider: StaticCollider): void {
    const b = collider as StaticBox;
    this.unlist(b);
    if (b.collider) this.world.removeCollider(b.collider, false);
  }

  /**
   * Switches on the static boxes within `FOCUS.reach` of `x` and off the rest (see `FOCUS`). Cheap while the player
   * stays among the same buckets; a teleport switches the few thousand boxes it passes from one end to the other.
   */
  focus(x: number): void {
    const range: [number, number] = [Math.floor((x - FOCUS.reach) / FOCUS.bucket), Math.floor((x + FOCUS.reach) / FOCUS.bucket)];
    const was = this.range;
    if (was && was[0] === range[0] && was[1] === range[1]) return;
    this.range = range;
    const inRange = (k: number) => k >= range[0] && k <= range[1];
    // The buckets whose boxes may change: all at the first focus, else those that left the range or came into it.
    const keys = was ? [...new Set([...this.keysOf(was), ...this.keysOf(range)])].filter((k) => inRange(k) !== (k >= was[0] && k <= was[1])) : [...this.buckets.keys()];
    for (const k of keys) for (const b of this.buckets.get(k) ?? []) this.place(b);
  }

  /** Lists a moved box again under the buckets it reaches now. */
  rebucket(b: StaticBox): void {
    this.unlist(b);
    this.list(b);
    this.place(b);
  }

  step(dt: number): void {
    this.world.timestep = dt;
    this.world.step();
  }

  private keysOf([a, b]: [number, number]): number[] {
    const out: number[] = [];
    for (let k = a; k <= b; k++) out.push(k);
    return out;
  }

  /** On or off by whether any of its buckets is in range. */
  private place(b: StaticBox): void {
    const r = this.range;
    const on = !r || b.buckets.some((k) => k >= r[0] && k <= r[1]);
    if (on === b.inRange) return;
    b.inRange = on;
    b.apply();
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
    this.list(b);
    this.place(b);
    if (this.rapier) b.made(this.make(b.shape));
    return b;
  }

  private make({ center, half, angleZ, angleY }: Shape): RAPIER.Collider {
    const desc = this.R.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(center.x, center.y, center.z);
    if (angleZ) desc.setRotation({ x: 0, y: 0, z: Math.sin(angleZ / 2), w: Math.cos(angleZ / 2) });
    else if (angleY) desc.setRotation({ x: 0, y: Math.sin(angleY / 2), z: 0, w: Math.cos(angleY / 2) });
    return this.world.createCollider(desc);
  }
}
