import { CanvasTexture, DynamicDrawUsage, ExtrudeGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, RepeatWrapping, Shape, Sphere, SRGBColorSpace, Vector3, type BufferGeometry } from 'three';
import { MeshBuilder } from '../gfx/builder';
import { rgb } from '../gfx/color';
import { ESC_ANGLE, ESC_DESIGN as E, ESC_HALF_W, ESC_HEADROOM, ESC_LANDING, HALL_H, PLATFORM_Y, SIDE_DOOR } from '../layout';
import { escalatorHeight, escalatorRun, escalatorStepAlong } from '../escalatorMotion';
import type { Physics } from '../physics';
import type { Section } from './section';
import { torchify } from '../powerLights';

export interface EscalatorZone {
  wallX: number;
  dir: 1 | -1;
  /** The z of the escalators' middle: 0, or a shared station's platform (see `LANE`). */
  z: number;
  /** How far the flight climbs to the ticket hall, and how far along x it reaches (see `escalatorRun`). */
  rise: number;
  /** Where the flight starts from: the platform, or a hall below it, climbing up to the platform. */
  base: number;
  run: number;
  /** A lane that stands still today (-1 is the down lane), or 0. */
  stoppedLane: -1 | 0 | 1;
  update(time: number, playerX: number): void;
}

/**
 * The shaft's ceiling underground: at the platform no higher than the opening in the station's end wall, then rising
 * steeply, and from there on it follows the flight at `INCLINE` over the steps, an inclined tunnel as at the deep
 * stations, up to the ticket hall's own ceiling. Riding down you look out over the whole flight instead of into a
 * ceiling an arm's length above your head. In the open air the shaft stays a slim tube over the steps, which is all
 * that shows of it from outside.
 */
const shaftTop = (rise: number, base = PLATFORM_Y) => base + rise + HALL_H;
const CEILING_RISE = 1.6;
const INCLINE = 6;
export const shaftCeiling = (a: number, rise: number, tall = true, base = PLATFORM_Y) => {
  const low = escalatorHeight(a, rise, base) + ESC_HEADROOM;
  if (!tall) return low;
  return Math.max(low, Math.min(shaftTop(rise, base), base + ESC_HEADROOM + a * CEILING_RISE, escalatorHeight(a, rise, base) + INCLINE));
};
/** Where the ceiling bends along the flight, so its faces can run straight between them. */
const ceilingBends = (rise: number, run: number): number[] => {
  const bends: number[] = [];
  const step = 0.05;
  for (let a = step; a < run - step; a += step) {
    const bend = shaftCeiling(a + step, rise) - 2 * shaftCeiling(a, rise) + shaftCeiling(a - step, rise);
    if (Math.abs(bend) > 1e-6 && !bends.some((b) => a - b < 3 * step)) bends.push(a);
  }
  return bends;
};
/** Wall lamps light the steps, a little over head height, since the ceiling is too high for its lamps to reach them. */
const LAMP_HEIGHT = 3.2;

/** Swept closed tube in the xy plane along `pts`, using only a few rings at the curved newels and straight spans between. */
function handrailTube(pts: Array<[number, number]>, radius: number, radial = 6): BufferGeometry {
  const b = new MeshBuilder();
  const n = pts.length;
  const rings: Vector3[][] = [];
  const norms: Vector3[][] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    let tx0 = curr[0] - prev[0], ty0 = curr[1] - prev[1];
    const l0 = Math.hypot(tx0, ty0) || 1;
    tx0 /= l0; ty0 /= l0;
    let tx1 = next[0] - curr[0], ty1 = next[1] - curr[1];
    const l1 = Math.hypot(tx1, ty1) || 1;
    tx1 /= l1; ty1 /= l1;
    // Outward 2D normal in the xy plane (average of adjacent segment normals).
    let nx = -(ty0 + ty1), ny = tx0 + tx1;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl; ny /= nl;
    const ring: Vector3[] = [];
    const nr: Vector3[] = [];
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const vx = nx * ca, vy = ny * ca, vz = sa;
      ring.push(new Vector3(curr[0] + vx * radius, curr[1] + vy * radius, vz * radius));
      nr.push(new Vector3(vx, vy, vz));
    }
    rings.push(ring);
    norms.push(nr);
  }
  const color = rgb(0xffffff);
  for (let i = 0; i < n; i++) {
    const i1 = (i + 1) % n;
    const r0 = rings[i], r1 = rings[i1], n0 = norms[i], n1 = norms[i1];
    for (let j = 0; j < radial; j++) {
      const j1 = (j + 1) % radial;
      b.tri(r0[j], r1[j], r1[j1], color, { normals: [n0[j], n1[j], n1[j1]] });
      b.tri(r0[j], r1[j1], r0[j1], color, { normals: [n0[j], n1[j1], n0[j1]] });
    }
  }
  return b.build();
}

/** Balustrades by rise: a station's depth is whole meters, so the network has only a handful of them. */
const rails = new Map<number, { casing: BufferGeometry; rubber: BufferGeometry }>();
/** The balustrade casing and handrail, the same for every escalator of a rise, built once. */
function railGeometries(rise: number): { casing: BufferGeometry; rubber: BufferGeometry } {
  const built = rails.get(rise);
  if (built) return built;
  const RUN = escalatorRun(rise);
  const outline = new Shape();
  const bottom = E.railHeight - E.railRadius * 2;
  outline.moveTo(E.railEnd, bottom);
  outline.absarc(E.railEnd, E.railHeight - E.railRadius, E.railRadius, -Math.PI / 2, -Math.PI * 1.5, true);
  outline.lineTo(ESC_LANDING, E.railHeight);
  outline.lineTo(RUN - ESC_LANDING, rise + E.railHeight);
  outline.lineTo(RUN - E.railEnd, rise + E.railHeight);
  outline.absarc(RUN - E.railEnd, rise + E.railHeight - E.railRadius, E.railRadius, Math.PI / 2, -Math.PI / 2, true);
  outline.lineTo(RUN - ESC_LANDING, rise + bottom);
  outline.lineTo(ESC_LANDING, bottom);
  outline.closePath();
  const casing = new ExtrudeGeometry(outline, { depth: E.railWidth, bevelEnabled: true, bevelThickness: E.panelGap, bevelSize: E.panelGap, bevelSegments: 1, steps: 1, curveSegments: 8 });
  // Piecewise loop matching the outline: 8 segments per semicircle newel and straight spans between (~22 rings instead of 500+).
  const pts: Array<[number, number]> = [];
  const arcSegs = 8;
  for (let k = 0; k <= arcSegs; k++) {
    const a = -Math.PI / 2 - (k / arcSegs) * Math.PI;
    pts.push([E.railEnd + Math.cos(a) * E.railRadius, E.railHeight - E.railRadius + Math.sin(a) * E.railRadius]);
  }
  pts.push([ESC_LANDING, E.railHeight], [RUN - ESC_LANDING, rise + E.railHeight]);
  for (let k = 0; k <= arcSegs; k++) {
    const a = Math.PI / 2 - (k / arcSegs) * Math.PI;
    pts.push([RUN - E.railEnd + Math.cos(a) * E.railRadius, rise + E.railHeight - E.railRadius + Math.sin(a) * E.railRadius]);
  }
  pts.push([RUN - ESC_LANDING, rise + bottom], [ESC_LANDING, bottom]);
  const rubber = handrailTube(pts, E.handrailRadius, 6);
  const made = { casing, rubber };
  rails.set(rise, made);
  return made;
}

/** Ribbed tread texture, replacing dozens of tiny groove boxes per step with one textured box. */
function treadTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#d4d9dc';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#8b9296';
  for (let y = 0; y < 64; y += 4) ctx.fillRect(0, y, 64, 2);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = SRGBColorSpace;
  return t;
}

let stepGeometry: BufferGeometry | null = null;
// A flight that starts out on the platform has the floor under its landing, level with the treads: they win.
let stepMaterial: MeshBasicMaterial | null = null;
function treadMaterial(): MeshBasicMaterial {
  if (!stepMaterial) {
    stepMaterial = torchify(new MeshBasicMaterial({ vertexColors: true, map: treadTexture(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    stepMaterial.userData.shared = true;
  }
  return stepMaterial;
}
function treadGeometry(): BufferGeometry {
  if (stepGeometry) return stepGeometry;
  const b = new MeshBuilder();
  const half = E.treadWidth / 2;
  b.box({ x: -E.stepPitch / 2, y: -E.stepDepth, z: -half }, { x: E.stepPitch / 2, y: 0, z: half }, (_p, n) => rgb(n.y > 0.5 ? 0x8b9296 : 0x565d63), ['ny', 'px'], 99);
  for (const side of [-1, 1]) {
    const z = side * (half - E.groovePitch / 2);
    b.box({ x: -E.stepPitch / 2, y: 0, z: z - E.grooveWidth }, { x: E.stepPitch / 2, y: E.grooveHeight, z: z + E.grooveWidth }, rgb(0xccb259), ['ny', 'px', 'nx'], 99);
  }
  stepGeometry = b.build();
  return stepGeometry;
}

/** Stockholm-style steel balustrades, rounded newels and individual moving treads. */
export function buildEscalators(s: Section, physics: Physics, wx: number, e: 1 | -1, rise: number): EscalatorZone {
  const steps = escalatorSteps(s, physics, wx, e, rise);
  let r = steps.next();
  while (!r.done) r = steps.next();
  return r.value;
}

/** `buildEscalators` in steps, one balustrade at a time, for stations built while the player rides toward them. */
/**
 * @param rise how far the flight climbs to the hall (see `StationDef.rise`)
 * @param tall an underground shaft, open up to the hall's ceiling (see `shaftCeiling`)
 * @param open no shaft of its own, only the flight and its balustrades, in a well built round it (between a two-level
 * station's levels, `STACK`), with neither walls, ceiling nor lamps
 * @param openAbove for a flight descending from an open-air platform into an underpass, the height above which the
 * stairwell opens to the platform (no roof or walls poking up into the canopy)
 */
export function* escalatorSteps(s: Section, physics: Physics, wx: number, e: 1 | -1, rise: number, tall = true, base = PLATFORM_Y, open = false, openAbove?: number): Generator<void, EscalatorZone> {
  const RUN = escalatorRun(rise);
  const height = (a: number) => escalatorHeight(a, rise, base);
  const point = (a: number, y: number, z: number) => new Vector3(wx + e * a, y, z);
  const floor = (a: number, z: number, lift = 0) => point(a, height(a) + lift, z);
  const metal = (_p: Vector3, n: Vector3) => rgb(Math.abs(n.y) > 0.6 ? 0xd8dee0 : Math.abs(n.x) > 0.5 ? 0x939da4 : 0xafb9c0);
  const joints = [0, ESC_LANDING, RUN - ESC_LANDING, RUN];
  const box = (a: number, b: number, y0: number, y1: number, z0: number, z1: number, color: number) => {
    s.lit.box({ x: Math.min(wx + e * a, wx + e * b), y: y0, z: z0 }, { x: Math.max(wx + e * a, wx + e * b), y: y1, z: z1 }, rgb(color));
  };
  // A quad facing into the shaft whichever way the escalator runs: the baked light follows the face's normal.
  const ab = new Vector3();
  const ad = new Vector3();
  const inward = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, facing: Vector3, color: number, cell: number) => {
    const n = ab.subVectors(b, a).cross(ad.subVectors(d, a));
    if (n.dot(facing) < 0) s.lit.gridQuad(a, d, c, b, rgb(color), cell);
    else s.lit.gridQuad(a, b, c, d, rgb(color), cell);
  };
  const UP = new Vector3(0, 1, 0);
  const DOWN = new Vector3(0, -1, 0);
  /** Out of a shaft, the flight shows from below: a truss this deep under its steps. */
  const truss = tall ? 0 : 0.9;
  // Where an underpass flight's ceiling meets the open-air platform, the tunnel ends and the stairwell opens up.
  const aOpen = openAbove !== undefined ? ESC_LANDING + (openAbove - ESC_HEADROOM - base) / Math.tan(ESC_ANGLE) : Infinity;
  // The ceiling and the walls up to it: straight between the steps' joints and where the ceiling levels out.
  const topY = (a: number) => {
    const y = shaftCeiling(a, rise, tall, base);
    return openAbove !== undefined ? Math.min(y, openAbove) : y;
  };
  const top = (a: number, z: number) => point(a, topY(a), z);
  const breaks = s.dry || open ? [] : [...new Set([...joints, ...(tall ? ceilingBends(rise, RUN) : []), ...(aOpen > 0 && aOpen < RUN ? [aOpen] : [])])].filter((a) => a >= 0 && a <= RUN).sort((a, b) => a - b);
  for (let i = 1; i < breaks.length; i++) {
    const a = breaks[i - 1], b = breaks[i];
    const above = openAbove !== undefined && (a + b) / 2 >= aOpen;
    if (!above) inward(top(a, -ESC_HALF_W), top(b, -ESC_HALF_W), top(b, ESC_HALF_W), top(a, ESC_HALF_W), DOWN, 0xe4e5e2, 2.5);
    for (const side of [-1, 1]) {
      // Down to the floor under the steps, so no slit is left beside them; in the open, down to the truss under it.
      inward(floor(a, side * ESC_HALF_W, -E.stepDepth - truss), floor(b, side * ESC_HALF_W, -E.stepDepth - truss), top(b, side * ESC_HALF_W), top(a, side * ESC_HALF_W), new Vector3(0, 0, -side), 0xc7cdd0, 2.5);
      // Where the open stairwell rises beside the tracks past a platform end, close the outer face of its concrete well too.
      if (above) {
        const outZ = side * (ESC_HALF_W + 0.14);
        inward(floor(a, outZ, -E.stepDepth - truss), floor(b, outZ, -E.stepDepth - truss), top(b, outZ), top(a, outZ), new Vector3(0, 0, side), 0x8e9599, 2.5);
        box(a, b, openAbove! - 0.12, openAbove!, Math.min(side * ESC_HALF_W, outZ), Math.max(side * ESC_HALF_W, outZ), 0x8e9599);
      }
    }
  }
  if (!s.dry && !open && openAbove !== undefined && aOpen > 0 && aOpen < RUN) {
    // Crisp concrete fascia where the underpass ceiling meets the open stairwell.
    box(aOpen - 0.25, aOpen, openAbove - 0.25, openAbove, -ESC_HALF_W, ESC_HALF_W, 0xb8bec2);
  }
  for (let i = 1; i < joints.length; i++) {
    const a = joints[i - 1], b = joints[i];
    inward(floor(a, -ESC_HALF_W, -E.stepDepth), floor(b, -ESC_HALF_W, -E.stepDepth), floor(b, ESC_HALF_W, -E.stepDepth), floor(a, ESC_HALF_W, -E.stepDepth), UP, 0x313b42, 2.5);
    // The truss's underside, where the flight can be seen from below.
    if (truss) inward(floor(a, -ESC_HALF_W, -E.stepDepth - truss), floor(b, -ESC_HALF_W, -E.stepDepth - truss), floor(b, ESC_HALF_W, -E.stepDepth - truss), floor(a, ESC_HALF_W, -E.stepDepth - truss), DOWN, 0x4a5056, 2.5);
    // A smooth collider avoids camera judder while the visible steps circulate.
    const angle = Math.atan2(height(b) - height(a), b - a);
    const normal = new Vector3(-e * Math.sin(angle), Math.cos(angle), 0);
    const mid = point((a + b) / 2, (height(a) + height(b)) / 2, 0);
    physics.tiltedBox(mid.clone().addScaledVector(normal, -E.stepDepth / 2), { x: Math.hypot(b - a, height(b) - height(a)) / 2, y: E.stepDepth / 2, z: ESC_HALF_W }, e * angle);
    for (const lane of [-1, 1]) {
      for (const side of [-1, 1]) {
        const z = lane * E.laneCenter + side * (E.treadWidth / 2 + E.railWidth / 2);
        const center = mid.clone().addScaledVector(normal, E.railHeight / 2); center.z = z;
        physics.tiltedBox(center, { x: Math.hypot(b - a, height(b) - height(a)) / 2, y: E.railHeight / 2, z: E.railWidth / 2 }, e * angle);
      }
    }
  }

  // Without a shaft's floor round its top, steel deck plates level with the landing beside the treads.
  if (open && !s.dry) {
    const t = E.treadWidth / 2;
    for (const [z0, z1] of [[-ESC_HALF_W, -E.laneCenter - t], [-E.laneCenter + t, E.laneCenter - t], [E.laneCenter + t, ESC_HALF_W]]) {
      box(RUN - ESC_LANDING, RUN, base + rise - 0.3, base + rise, z0, z1, 0x8e9599);
    }
  }
  if (!s.dry) {
    const { casing, rubber } = railGeometries(rise);
    for (const lane of [-1, 1]) {
      for (const side of [-1, 1]) {
        yield;
        const z = lane * E.laneCenter + side * (E.treadWidth / 2 + E.railWidth / 2);
        s.lit.geometry(casing, new Matrix4().makeScale(e, 1, 1).setPosition(wx, base, z - E.railWidth / 2), metal);
        s.lit.geometry(rubber, new Matrix4().makeScale(e, 1, 1).setPosition(wx, base, z - side * E.railWidth / 2), rgb(0x161b20));
        // The joints and lamps stand a few millimetres proud of the casing's bevelled faces, not in their plane.
        const outer = E.railWidth / 2 + E.panelGap + 0.004;
        // Panel joints and the brush strip along the step edge.
        for (let a = ESC_LANDING; a < RUN - ESC_LANDING; a += E.panelLength) {
          const y = height(a);
          box(a, a + E.panelGap, y + E.skirtHeight, y + E.railHeight - E.handrailRadius, z - outer, z + outer, 0x839098);
        }
        for (let i = 1; i < joints.length; i++) {
          const a = joints[i - 1], b = joints[i];
          const brushZ = z - side * (E.railWidth / 2 + E.panelGap);
          s.lit.quad(floor(a, brushZ, E.skirtHeight), floor(b, brushZ, E.skirtHeight), floor(b, brushZ, E.skirtHeight + E.panelGap), floor(a, brushZ, E.skirtHeight + E.panelGap), rgb(0x1d252a));
        }
        for (const a of [E.railEnd, RUN - E.railEnd]) {
          const y = height(a);
          box(a - E.indicatorRadius, a + E.indicatorRadius, y + E.skirtHeight, y + E.skirtHeight + E.indicatorRadius * 2, z - outer, z + outer, lane > 0 ? 0x50c48a : 0xde6751);
        }
      }
      for (const end of [0, RUN - E.combLength]) {
        const z = lane * E.laneCenter;
        const y = height(end);
        box(end, end + E.combLength, y, y + E.combHeight, z - E.treadWidth / 2, z + E.treadWidth / 2, 0xc3c8c9);
      }
    }
  }

  for (let a = ESC_LANDING; !s.dry && !open && a < RUN; a += E.lightSpacing) {
    const x = wx + e * a;
    // A lamp on each wall over the steps, and a light strip on the ceiling high above (only underground when openAbove is set).
    const y = height(a) + LAMP_HEIGHT;
    if (openAbove === undefined || y < openAbove - 0.2) {
      for (const side of [-1, 1]) {
        const z = side * (ESC_HALF_W - E.fixtureDepth);
        s.unlit.box({ x: x - 0.45, y: y - 0.06, z: Math.min(z, side * ESC_HALF_W) }, { x: x + 0.45, y: y + 0.06, z: Math.max(z, side * ESC_HALF_W) }, rgb(0xf2f7ff));
        s.light(x, y - 0.2, side * (ESC_HALF_W - 0.5), rgb(0xf2f7ff), 0.55, E.lightSpacing * 2);
      }
    }
    const c = shaftCeiling(a, rise, tall, base);
    if (openAbove === undefined || c < openAbove - 0.2) {
      s.unlit.box({ x: x - E.fixtureDepth, y: c - E.fixtureDepth, z: -E.lightHalfWidth }, { x: x + E.fixtureDepth, y: c, z: E.lightHalfWidth }, rgb(0xf2f7ff));
      s.light(x, c - 0.6, 0, rgb(0xf2f7ff), 0.6, Math.max(E.lightSpacing * 2, c - height(a)));
    }
  }
  // The shaft's walls, down to the platform by the end wall and further up only to the steps' underside: a passage can
  // cross under the flight there (see `SIDE_DOOR`).
  const low = Math.min(RUN, SIDE_DOOR.turn - 1);
  const wallTop = openAbove !== undefined ? openAbove + 1.1 : shaftTop(rise, base);
  for (const side of open ? [] : [-1, 1]) {
    const [z0, z1] = side > 0 ? [ESC_HALF_W, ESC_HALF_W + E.railWidth] : [-ESC_HALF_W - E.railWidth, -ESC_HALF_W];
    physics.box({ x: Math.min(wx, wx + e * low), y: base, z: z0 }, { x: Math.max(wx, wx + e * low), y: wallTop, z: z1 });
    if (RUN > low) physics.box({ x: Math.min(wx + e * low, wx + e * RUN), y: height(low) - E.stepDepth - 0.3, z: z0 }, { x: Math.max(wx + e * low, wx + e * RUN), y: wallTop, z: z1 });
  }
  const zone: EscalatorZone = { wallX: wx, dir: e, z: 0, rise, base, run: RUN, stoppedLane: 0, update: () => {} };
  // The layout needs the belt and colliders, but its discarded steps need no instance buffers or animation.
  if (s.dry) return zone;
  const tread = treadGeometry();
  const mat = treadMaterial();
  const count = Math.ceil(RUN / E.stepPitch) + 2;
  const radius = Math.hypot(RUN / 2, rise / 2, E.treadWidth) + 1;
  const flights = [-1, 1].map((lane) => {
    const mesh = new InstancedMesh(tread, mat, count);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.boundingSphere = new Sphere(new Vector3(e * RUN / 2, base + rise / 2, lane * E.laneCenter), radius);
    mesh.frustumCulled = true;
    // Steps are placed from the wall, so they stay precise far from the world's origin.
    mesh.position.x = wx;
    mesh.name = lane > 0 ? 'escalator-up' : 'escalator-down';
    s.extras.add(mesh);
    return { lane, mesh, lastT: Number.NaN };
  });
  const halfPitch = E.stepPitch / 2;
  const invPitch = 1 / E.stepPitch;
  zone.update = (time: number, playerX: number) => {
    const near = Math.abs(playerX - wx) < E.updateDistance;
    for (const f of flights) {
      f.mesh.visible = near;
      if (!near) continue;
      const t = f.lane === zone.stoppedLane ? 0 : time;
      if (t === f.lastT) continue;
      f.lastT = t;
      const arr = f.mesh.instanceMatrix.array as Float32Array;
      const lz = f.lane * E.laneCenter;
      for (let i = 0; i < count; i++) {
        const along = escalatorStepAlong(i, t, f.lane);
        // A step slides in under the comb plate at either end, cut off at the flight's end rather than sticking out
        // over the floor beyond it and then vanishing.
        const a0 = Math.max(0, along - halfPitch), a1 = Math.min(RUN, along + halfPitch);
        const o = i * 16;
        if (a1 <= a0) {
          arr[o] = 0; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
          arr[o + 4] = 0; arr[o + 5] = 0; arr[o + 6] = 0; arr[o + 7] = 0;
          arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = 0; arr[o + 11] = 0;
          arr[o + 12] = 0; arr[o + 13] = 0; arr[o + 14] = 0; arr[o + 15] = 1;
        } else {
          arr[o] = e * (a1 - a0) * invPitch; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
          arr[o + 4] = 0; arr[o + 5] = 1; arr[o + 6] = 0; arr[o + 7] = 0;
          arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = e; arr[o + 11] = 0;
          arr[o + 12] = e * (a0 + a1) * 0.5; arr[o + 13] = height(along); arr[o + 14] = lz; arr[o + 15] = 1;
        }
      }
      f.mesh.instanceMatrix.needsUpdate = true;
    }
  };
  zone.update(0, wx);
  return zone;
}
