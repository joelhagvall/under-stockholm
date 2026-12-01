import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, MeshLambertMaterial, Points, PointsMaterial, SphereGeometry, type Scene } from 'three';
import { glowTexture } from './gfx/textures';
import { CAVE_HALF_L, TRACK_Z, TRAIN_HALF_L, TRAIN_NOSE, trackSide } from './layout';
import type { Network } from './line';
import { noiseBurst, Spatial, thump, tone, type AudioOut } from './sfx';
import type { Timetable, TrainState } from './timetable';

/**
 * Block signals along the tracks: one at the tunnel mouth where each
 * platform ends, and more along the tunnels. A signal shows red while any
 * train is in the block ahead of it and green once the block is clear, so
 * you can watch the red follow a train into the dark. In the turnback
 * caverns the points motor whirrs and the blades land with a clunk before a
 * train shunts across.
 */

const BLOCK = 170;
const MATRIX = new Matrix4();
const UPDATE = 0.25;
const REACH = 700;

interface Signal {
  x: number;
  /** The track's centerline. */
  track: number;
  /** +1 for trains heading toward +x. */
  dir: 1 | -1;
  /** The far end of the block it protects. */
  end: number;
  red: boolean;
}

export interface SignalTrain {
  x: number;
  z: number;
}

export interface ShuntService {
  id: number;
  state: TrainState;
  timetable: Timetable;
}

/** Whether a train body overlaps the stretch of track from `a` to `b`. */
export function occupied(trains: SignalTrain[], track: number, a: number, b: number): boolean {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return trains.some((t) => Math.abs(t.z - track) < 1.5 && t.x + TRAIN_HALF_L + TRAIN_NOSE > lo && t.x - TRAIN_HALF_L - TRAIN_NOSE < hi);
}

/** Signals along every stretch between neighbouring stations, in both directions. */
export function layoutSignals(net: Network, stationX: number[]): Signal[] {
  const out: Signal[] = [];
  for (const link of net.layout.links) {
    const a = stationX[link.a];
    const b = stationX[link.b];
    // Through a portal only the departure signals stand.
    const jump = link.portal !== null;
    for (const dir of [1, -1] as const) {
      const start = dir > 0 ? a + CAVE_HALF_L - 2 : b - CAVE_HALF_L + 2;
      const stop = dir > 0 ? b - CAVE_HALF_L : a + CAVE_HALF_L;
      const track = trackSide(dir) * TRACK_Z;
      const xs: number[] = [start];
      if (!jump) for (let x = start + dir * BLOCK; (stop - x) * dir > 60; x += dir * BLOCK) xs.push(x);
      xs.forEach((x, i) => out.push({ x, track, dir, end: i + 1 < xs.length ? xs[i + 1] : stop + dir * (CAVE_HALF_L + 10), red: false }));
    }
  }
  return out;
}

export class Signals {
  /** Every signal of the network, by x. */
  private readonly signals: Signal[];
  private readonly heads: InstancedMesh;
  private readonly masts: InstancedMesh;
  private readonly lamps: InstancedMesh;
  private readonly glow: Points;
  private readonly red = new Color(0xff2a1a);
  private readonly green = new Color(0x3dff7a);
  private readonly dark = new Color(0x1a1c1e);
  private timer = 0;
  private readonly shunting = new Map<number, boolean>();
  private points: Spatial | null = null;
  /** The signals drawn, `[lo, hi)` in `signals`: those within `REACH` of the player, in the meshes' first slots. */
  private lo = 0;
  private hi = 0;

  constructor(scene: Scene, net: Network, stationX: number[]) {
    this.signals = layoutSignals(net, stationX).sort((a, b) => a.x - b.x);
    // Only the signals near the player are drawn: the network's thousands, the commuter trains' long stretches among
    // them, would otherwise all be drawn every frame, an instanced mesh being culled whole. Room for the most there
    // are anywhere within reach either way.
    const xs = this.signals.map((s) => s.x);
    let room = 0;
    for (let i = 0, j = 0; i < xs.length; i++) {
      while (xs[i] - xs[j] > 2 * REACH) j++;
      room = Math.max(room, i - j + 1);
    }
    // A mast and a dark head on the outer side of the track, with a red lamp over a green one.
    const head = new BoxGeometry(0.28, 0.72, 0.22);
    head.translate(0, 2.35, 0);
    const mast = new BoxGeometry(0.1, 2, 0.1);
    mast.translate(0, 1, 0);
    this.heads = new InstancedMesh(head, new MeshLambertMaterial({ color: 0x24272b }), room);
    this.masts = new InstancedMesh(mast, new MeshLambertMaterial({ color: 0x3a3d40 }), room);
    this.lamps = new InstancedMesh(new SphereGeometry(0.07, 10, 8), new MeshBasicMaterial({ color: 0xffffff }), room * 2);
    for (const mesh of [this.heads, this.masts, this.lamps]) {
      // Their slots are filled anew as the player moves, so they are drawn as they stand, never culled by a stale sphere.
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.name = 'signals';
      scene.add(mesh);
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(room * 3), 3).setUsage(DynamicDrawUsage));
    geo.setAttribute('color', new BufferAttribute(new Float32Array(room * 3), 3).setUsage(DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.glow = new Points(geo, new PointsMaterial({ size: 0.9, map: glowTexture(), vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    this.glow.frustumCulled = false;
    scene.add(this.glow);
    this.update(1, [], 0, [], null);
  }

  /** How many signals are drawn now. */
  get drawn(): number {
    return this.hi - this.lo;
  }

  /** The first signal at or past `x`. */
  private at(x: number): number {
    let a = 0, b = this.signals.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (this.signals[m].x < x) a = m + 1;
      else b = m;
    }
    return a;
  }

  /** Puts signal `i` in slot `k` of the meshes, showing its aspect. */
  private show(i: number, k: number): void {
    const s = this.signals[i];
    const z = s.track + Math.sign(s.track) * 2.05;
    const m = MATRIX.makeTranslation(s.x, 0, z);
    this.heads.setMatrixAt(k, m);
    this.masts.setMatrixAt(k, m);
    // The lamps face oncoming drivers.
    for (const [j, y] of [[0, 2.55], [1, 2.2]] as const) this.lamps.setMatrixAt(k * 2 + j, MATRIX.makeTranslation(s.x - s.dir * 0.12, y, z));
    this.lamps.setColorAt(k * 2, s.red ? this.red : this.dark);
    this.lamps.setColorAt(k * 2 + 1, s.red ? this.dark : this.green);
    const c = s.red ? this.red : this.green;
    const glow = this.glow.geometry;
    (glow.getAttribute('position') as BufferAttribute).setXYZ(k, s.x - s.dir * 0.2, s.red ? 2.55 : 2.2, z);
    (glow.getAttribute('color') as BufferAttribute).setXYZ(k, c.r * 0.7, c.g * 0.7, c.b * 0.7);
  }

  /**
   * @param trains every train on the tracks, for the aspects
   * @param services the timetable trains, for the points in the turnback caverns
   */
  update(dt: number, trains: SignalTrain[], playerX: number, services: ShuntService[], out: AudioOut | null, listener?: { x: number; z: number }): void {
    this.timer -= dt;
    if (listener && out) this.shunts(services, listener, out);
    if (this.timer > 0) return;
    this.timer = UPDATE;
    const lo = this.at(playerX - REACH);
    const hi = this.at(playerX + REACH);
    const moved = lo !== this.lo || hi !== this.hi;
    let changed = moved;
    for (let i = lo; i < hi; i++) {
      const s = this.signals[i];
      const red = occupied(trains, s.track, s.x, s.end);
      if (red === s.red && !moved) continue;
      s.red = red;
      changed = true;
    }
    if (!changed) return;
    // Every slot is written anew: a few dozen signals, four times a second at most.
    for (let i = lo; i < hi; i++) this.show(i, i - lo);
    [this.lo, this.hi] = [lo, hi];
    for (const mesh of [this.heads, this.masts]) {
      mesh.count = hi - lo;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.lamps.count = 2 * (hi - lo);
    this.lamps.instanceMatrix.needsUpdate = true;
    if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
    const glow = this.glow.geometry;
    glow.setDrawRange(0, hi - lo);
    glow.getAttribute('position').needsUpdate = true;
    glow.getAttribute('color').needsUpdate = true;
  }

  /** Before a train shunts across a turnback cavern, the points motor runs and the blades clunk home. */
  private shunts(services: ShuntService[], listener: { x: number; z: number }, out: AudioOut): void {
    for (const svc of services) {
      const tt = svc.timetable;
      const stop = tt.stops[svc.state.stop];
      const next = tt.stops[svc.state.next];
      const shunting = stop.kind === 'turnback' && next.kind === 'turnback' && svc.state.phase === 'moving';
      const was = this.shunting.get(svc.id);
      this.shunting.set(svc.id, shunting);
      if (!shunting || was !== false) continue;
      if (Math.hypot(svc.state.x - listener.x, listener.z) > 260) continue;
      this.points ??= new Spatial(out, 6, 1, 200);
      this.points.setPosition({ x: svc.state.x, y: 0.4, z: 0 });
      this.points.setLevel(1, 0.01);
      tone(out, this.points.input, 110, 0.05, 1.1, { type: 'sawtooth', glideTo: 150, attack: 0.1 });
      noiseBurst(out, this.points.input, { type: 'bandpass', frequency: 600, q: 2, volume: 0.08, attack: 0.1, decay: 1 });
      thump(out, 0.45, 220, this.points.input);
    }
  }
}
