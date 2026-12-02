import { Vector3 } from 'three';
import type { MeshBuilder } from './gfx/builder';
import { rgb, type RGB } from './gfx/color';
import { DOOR_HALF_W, TRAIN_HALF_L as L, TRAIN_HALF_W as W, TRAIN_NOSE as NOSE } from './layout';

/**
 * The X60's front, from photographs of SL's units: a nearly upright face, its roof rounding over late into a broad
 * black shield round a large windscreen that leans back only a little, the shield narrowing a touch to a wide rounded
 * bottom. A blue band with a pale blue line below it comes forward along the cantrail over the cab's side window,
 * turns over the shoulder and runs down the cheeks outside the lamps and across under the shield, so it frames the
 * shield seen head on. The lamps sit in black pods at the shield's lower corners, one more top centre over the
 * windscreen, and the dark chin carries a plate of yellow chevrons over the coupler, the unit number either side above.
 *
 * One profile, read by the shell and its glass here, the cab inside (`trainModel.ts`) and the lamps and signs in
 * `train.ts`. Everything is given for the train's +x end; the other end mirrors it. The tip stays at `L + NOSE`, as
 * every other train's: the shape comes from pulling the top back, not from pushing the tip out.
 */

/** Where the nose begins, from the middle of the train: the body runs full size to here. */
export const X60_NOSE_START = L - 1.8;
const TIP = L + NOSE;
const LENGTH = TIP - X60_NOSE_START;
/**
 * Where the cab's side begins, at the train's +x end: plain body behind the window after the last door, the cab door
 * in it, then the band leaving the cantrail and wrapping round the shoulder onto the front.
 */
export function x60CabFrom(lastDoor: number, windowPitch: number): { plain: number; door: [number, number]; band: number } {
  const plain = lastDoor + DOOR_HALF_W + windowPitch + 0.2;
  return { plain, door: [plain + 0.1, plain + 0.75], band: plain + 0.85 };
}
/** Half the band's width, and where the pale line runs outside/below it. */
const BAND_HALF = 0.04;
const PALE = [0.06, 0.09] as const;
const BAND_SIDE_Y = 3.13;
/** The cantrail band along the body: [bottom, top], and the pale line directly below it. */
export const X60_BAND = {
  broad: [BAND_SIDE_Y - BAND_HALF, BAND_SIDE_Y + BAND_HALF] as const,
  pale: [BAND_SIDE_Y - PALE[1], BAND_SIDE_Y - PALE[0]] as const,
};
/** Where the band leaves the narrowing side wall to curve over the shoulder onto `FRONT_BAND`. */
const BAND_SIDE_END = X60_NOSE_START + 1.68;
/**
 * The band's front path seen head on, from where it curves off the cab shoulder down the cheek outside the lamps,
 * round under them and across to the centre under the shield. The left half mirrors it.
 */
const FRONT_BAND: Array<[number, number]> = [
  [1.36, 2.93], [1.26, 2.83], [1.2, 2.66], [1.17, 2.45], [1.16, 2.18],
  [1.17, 1.94], [1.16, 1.74], [1.08, 1.63], [0.95, 1.585], [0.6, 1.57], [0, 1.57],
];

/** The cross-section `t` of the way along the nose (0 at its start, 1 at the tip). */
interface Slice {
  /** Half width. */
  hw: number;
  /** The underside. */
  y0: number;
  /** Where the side walls meet the arched top. */
  ys: number;
  /** The top, on the centre line. */
  yt: number;
}

/**
 * The front stands nearly upright: the top stays up and rounds over late, falling steeply over the last metre, so the
 * windscreen leans back only a little and the roof curves down into it. The shoulders fall a little sooner, which
 * rounds the corners of the front seen from above.
 */
function slice(t: number): Slice {
  return {
    hw: W - (W - 1.2) * t ** 3,
    y0: 0.45 + 0.1 * t * t,
    ys: 1.85 + 1.5 * Math.sqrt(Math.max(0, 1 - t ** 2.5)),
    yt: 1.9 + 1.9 * Math.sqrt(Math.max(0, 1 - t ** 5)),
  };
}

/** Radius and centre height of the roof arc through the shoulders and top (at t = 0, radius 2.725). */
function arcCircle(s: Slice): { r: number; yc: number } {
  const h = s.yt - s.ys;
  const r = (s.hw * s.hw + h * h) / (2 * h);
  return { r, yc: s.yt - r };
}

function inside(t: number, z: number, y: number): boolean {
  const s = slice(t);
  if (Math.abs(z) > s.hw || y < s.y0) return false;
  if (y <= s.ys) return true;
  const { r, yc } = arcCircle(s);
  return y <= yc + Math.sqrt(Math.max(0, r * r - z * z));
}

/** How far forward the front's surface lies at (z, y), seen head on: `L + NOSE` on the flat face at the tip. */
export function x60FrontX(z: number, y: number): number {
  if (inside(1, z, y)) return TIP;
  if (!inside(0, z, y)) return X60_NOSE_START;
  let lo = 0, hi = 1;
  for (let i = 0; i < 22; i++) {
    const m = (lo + hi) / 2;
    if (inside(m, z, y)) lo = m;
    else hi = m;
  }
  return X60_NOSE_START + lo * LENGTH;
}

/**
 * The inside of the nose at `x`, from the middle of the train, for the cab's lining to keep within: its walls' half
 * width, how high they stand, and the top's height at `z` from the centre line.
 */
export function x60Inside(x: number): { hw: number; ys: number; top: (z: number) => number } {
  const s = slice(Math.min(1, Math.max(0, (x - X60_NOSE_START) / LENGTH)));
  const { r, yc } = arcCircle(s);
  return { hw: s.hw, ys: s.ys, top: (z) => yc + Math.sqrt(Math.max(0, r * r - z * z)) };
}

/** A point on the front seen head on and its unit outward normal (for the +x end). */
function frontSurface(z: number, y: number): { pos: Vector3; n: Vector3 } {
  const x = x60FrontX(z, y), e = 0.01;
  const n = new Vector3(1, -(x60FrontX(z, y + e) - x) / e, -(x60FrontX(z + e, y) - x) / e).normalize();
  return { pos: new Vector3(x, y, z), n };
}

/**
 * A point on the nose's side wall or curved roof shoulder at `(x, y)` on `side` (+1 or -1), with its outward normal
 * (for the +x end). Used so the band and cab window hug the narrowing shell without floating off the shoulder.
 */
function sideSurface(x: number, y: number, side: 1 | -1): { pos: Vector3; n: Vector3 } {
  if (x <= X60_NOSE_START) return { pos: new Vector3(x, y, side * W), n: new Vector3(0, 0, side) };
  const t = Math.min(1, (x - X60_NOSE_START) / LENGTH);
  const s = slice(t);
  if (y <= s.ys) {
    const dt = 0.005;
    const t0 = Math.max(0, t - dt), t1 = Math.min(1, t + dt);
    const dhw = (slice(t1).hw - slice(t0).hw) / ((t1 - t0) * LENGTH);
    return { pos: new Vector3(x, y, side * s.hw), n: new Vector3(-dhw, 0, side).normalize() };
  }
  const { r, yc } = arcCircle(s);
  const dy = Math.min(r, y - yc);
  const z = Math.sqrt(Math.max(0, r * r - dy * dy));
  const fx = x60FrontX(z, y);
  return frontSurface(side * z, Math.min(y, slice(Math.min(1, (fx - X60_NOSE_START) / LENGTH)).yt));
}

const TOP_LAMP_Y = 3.54;
const topLampSurf = frontSurface(0, TOP_LAMP_Y);
/** The lamps: a cluster low in each pod, and one top centre flush on the curved brow over the windscreen. */
export const X60_LAMP = {
  y: 1.8,
  z: 1.0,
  topY: topLampSurf.pos.y + topLampSurf.n.y * 0.018,
  topX: topLampSurf.pos.x + topLampSurf.n.x * 0.018,
  /** Angle (radians) to tilt the top lamp's disc back so it lies flush on the curved brow. */
  topTilt: Math.atan2(topLampSurf.n.y, topLampSurf.n.x),
};
/** The destination display, inside the top of the windscreen: its middle, and how far forward it stands. */
export const X60_DEST = { y: 3.3, x: x60FrontX(0, 3.42) - 0.2, width: 1.1 };
/** The unit number under the band, either side of the coupler. */
export const X60_NUMBER = { y: 1.38, z: 0.8 };

/** Half of a rounded end: 1 in the middle, falling to 0 at `reach` past it, squarer for a larger `p`. */
const roundEnd = (past: number, reach: number, p: number) => Math.max(0, 1 - Math.abs(past / reach) ** p) ** (1 / p);

const SHIELD = { bottom: 1.7, top: 3.72 };
/** Broad and nearly straight-sided, narrowing a little toward a wide rounded bottom, its top curving back over the brow. */
function shieldHalf(y: number): number {
  if (y < SHIELD.bottom || y > SHIELD.top) return 0;
  if (y > 3.4) return roundEnd(y - 3.4, SHIELD.top - 3.4, 2.5);
  const side = 1.0 - 0.06 * (3.4 - y) / 1.4;
  return y < 2.0 ? side * roundEnd(2.0 - y, 2.0 - SHIELD.bottom, 3) : side;
}

const SCREEN = { bottom: 2.35, top: 3.45 };
/** Most of the shield, a little narrower at the bottom, with rounded corners. */
function screenHalf(y: number): number {
  if (y < SCREEN.bottom || y > SCREEN.top) return 0;
  const side = 0.8 + 0.06 * Math.min(1, Math.max(0, (y - 2.5) / 0.8));
  if (y > 3.3) return side * roundEnd(y - 3.3, SCREEN.top - 3.3, 4);
  if (y < 2.5) return side * roundEnd(2.5 - y, 2.5 - SCREEN.bottom, 4);
  return side;
}

/** A closed outline from its half width: up the right side and down the left, closer together at the round ends. */
function outline(half: (y: number) => number, bottom: number, top: number, n: number): Array<[number, number]> {
  const right: Array<[number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const y = bottom + (top - bottom) * (1 - Math.cos((i / n) * Math.PI)) / 2;
    right.push([half(y), y]);
  }
  const left = right.slice(1, -1).reverse().map(([z, y]) => [-z, y] as [number, number]);
  return [...right, ...left];
}

const OUTLINE_STEPS = 19;

export interface X60Colors {
  body: RGB;
  skirt: RGB;
  mask: RGB;
  /** The broad band and the pale line along it. */
  band: readonly [RGB, RGB];
  /** For the glass, which takes its colour from its material. */
  glass: RGB;
}

const RINGS = 18;
const ARC_STEPS = 25;
const SIDE_STEPS = 5;
/** How far along the nose cross-section `i` lies: closer together toward the tip, where the nose curves most. */
const ringT = (i: number) => 1 - (1 - i / (RINGS - 1)) ** 1.6;

/** Where the dark chin ends, `t` of the way along the nose: low along the body, higher at the tip. */
const chinY = (t: number) => 1.02 + 0.2 * t * t;

/** One cross-section's outline, as (z, y): up the right side, over the top, down the left. */
function ring(t: number): Array<[number, number]> {
  const s = slice(t);
  const c = chinY(t);
  const side = [s.y0, c - 0.02, c + 0.02];
  for (let k = 1; k <= SIDE_STEPS; k++) side.push(c + 0.02 + (s.ys - c - 0.02) * (k / SIDE_STEPS));
  const pts: Array<[number, number]> = side.map((y) => [s.hw, y]);
  const { r, yc } = arcCircle(s);
  const half = Math.asin(Math.min(1, s.hw / r));
  for (let k = 1; k < ARC_STEPS; k++) {
    const a = half - (2 * half * k) / ARC_STEPS;
    pts.push([r * Math.sin(a), yc + r * Math.cos(a)]);
  }
  for (let k = side.length - 1; k >= 0; k--) pts.push([-s.hw, side[k]]);
  return pts;
}

/**
 * The yellow stripes on one half of the coupler plate, as polygons in (out from the middle, height): each leans
 * outward as it rises, as wide as the black between, cut to the plate's face from the middle to `half`.
 */
function chevronStripes(half: number, y0: number, y1: number): Array<Array<[number, number]>> {
  const width = 0.055, period = 0.11, h = y1 - y0;
  const stripes: Array<Array<[number, number]>> = [];
  for (let c = -h; c < half; c += period) {
    // The stripe between the lines u = c + (y - y0) and u = c + width + (y - y0), clipped to 0 <= u <= half.
    let poly: Array<[number, number]> = [[c, y0], [c + width, y0], [c + width + h, y1], [c + h, y1]];
    for (const [keep, at] of [[(u: number) => u >= 0, 0], [(u: number) => u <= half, half]] as const) {
      const next: Array<[number, number]> = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        if (keep(a[0])) next.push(a);
        if (keep(a[0]) !== keep(b[0])) next.push([at, a[1] + ((b[1] - a[1]) * (at - a[0])) / (b[0] - a[0])]);
      }
      poly = next;
    }
    if (poly.length >= 3) stripes.push(poly);
  }
  return stripes;
}

/**
 * Adds a triangle keeping outward winding when `flip` is true (mirroring across x = 0 or z = 0 reverses winding,
 * which would make DoubleSide Lambert lighting negate explicit vertex normals on the -x end).
 */
function tri(b: MeshBuilder, v0: Vector3, v1: Vector3, v2: Vector3, paint: RGB, flip: boolean, opts?: { normals?: [Vector3, Vector3, Vector3]; colors?: [RGB, RGB, RGB] }): void {
  if (!flip) { b.tri(v0, v1, v2, paint, opts); return; }
  b.tri(v0, v2, v1, paint, opts && {
    normals: opts.normals && [opts.normals[0], opts.normals[2], opts.normals[1]],
    colors: opts.colors && [opts.colors[0], opts.colors[2], opts.colors[1]],
  });
}

function quad(b: MeshBuilder, v0: Vector3, v1: Vector3, v2: Vector3, v3: Vector3, paint: RGB, flip: boolean): void {
  if (flip) b.quad(v0, v3, v2, v1, paint);
  else b.quad(v0, v1, v2, v3, paint);
}

/** The shell, its flat tip, the shield, the glass, the band wrapping round the front, the pods and the plate, at `end`. */
export function x60Nose(ext: MeshBuilder, glass: MeshBuilder, end: 1 | -1, bandStart: number, C: X60Colors): void {
  const flip = end < 0;
  const P = (x: number, y: number, z: number) => new Vector3(end * x, y, z);
  const mirror = (v: Vector3) => new Vector3(end * v.x, v.y, v.z);
  const onFront = (z: number, y: number, lift: number) => {
    const { pos, n } = frontSurface(z, y);
    return P(pos.x + n.x * lift, pos.y + n.y * lift, pos.z + n.z * lift);
  };
  const inScreen = (v: Vector3, n: Vector3) => end * n.x > 0.25 && Math.abs(v.z) < screenHalf(v.y);

  // The shell: cross-sections from full size to the tip, shaded smooth, with a hole where the windscreen is.
  const grid: Vector3[][] = [];
  for (let i = 0; i < RINGS; i++) {
    const t = ringT(i);
    const x = X60_NOSE_START + t * LENGTH;
    grid.push(ring(t).map(([z, y]) => P(x, y, z)));
  }
  const m = grid[0].length;
  const normals = grid.map((row, i) => row.map((v, k) => {
    const along = grid[Math.min(RINGS - 1, i + 1)][k].clone().sub(grid[Math.max(0, i - 1)][k]);
    const around = row[(k + 1) % m].clone().sub(row[(k + m - 1) % m]);
    const n = around.cross(along).normalize();
    const out = new Vector3(v.x - end * (X60_NOSE_START - 1), v.y - 2.1, v.z);
    return n.dot(out) < 0 ? n.negate() : n;
  }));
  // Black well inside the shield too, so the shell never shows silver through a crack along the crease at the tip.
  const underShield = (v: Vector3) => Math.abs(v.z) < shieldHalf(v.y) - 0.15 && v.y > SHIELD.bottom + 0.15;
  const colorAt = (i: number, k: number) => {
    const v = grid[i][k];
    if (v.y < chinY(ringT(i))) return C.skirt;
    return underShield(v) && end * normals[i][k].x > 0.25 ? C.mask : C.body;
  };
  for (let i = 0; i < RINGS - 1; i++) {
    for (let k = 0; k < m; k++) {
      const j = (k + 1) % m;
      const cell: Array<[number, number]> = [[i, k], [i + 1, k], [i + 1, j], [i, j]];
      if (cell.some(([a, b]) => inScreen(grid[a][b], normals[a][b]))) continue;
      for (const [t0, t1, t2] of [[0, 1, 2], [0, 2, 3]] as const) {
        const a = cell[t0], b = cell[t1], c = cell[t2];
        tri(ext, grid[a[0]][a[1]], grid[b[0]][b[1]], grid[c[0]][c[1]], C.body, flip, {
          normals: [normals[a[0]][a[1]], normals[b[0]][b[1]], normals[c[0]][c[1]]],
          colors: [colorAt(a[0], a[1]), colorAt(b[0], b[1]), colorAt(c[0], c[1])],
        });
      }
    }
  }

  // The flat face at the tip, in columns under the last cross-section, the chin dark below its line.
  const tip = ring(1);
  const s1 = slice(1);
  const chin = chinY(1);
  const breaks = [s1.y0, chin - 0.01, chin + 0.01];
  const column = (z: number, top: number) => [...breaks.filter((y) => y < top - 0.02), top].map((y) => P(TIP, y, z));
  // The last cross-section's top, from shoulder to shoulder.
  const cols = tip.slice(SIDE_STEPS + 2, tip.length - SIDE_STEPS - 2);
  const face = new Vector3(end, 0, 0);
  for (let c = 0; c < cols.length - 1; c++) {
    const A = column(cols[c][0], cols[c][1]);
    const B = column(cols[c + 1][0], cols[c + 1][1]);
    const rows = Math.min(A.length, B.length);
    for (let r = 0; r < rows - 1; r++) {
      const a0 = A[r], a1 = r + 1 === rows - 1 ? A[A.length - 1] : A[r + 1];
      const b0 = B[r], b1 = r + 1 === rows - 1 ? B[B.length - 1] : B[r + 1];
      const color = (v: Vector3) => (v.y < chin ? C.skirt : underShield(v) ? C.mask : C.body);
      tri(ext, a0, b0, b1, C.body, flip, { normals: [face, face, face], colors: [color(a0), color(b0), color(b1)] });
      tri(ext, a0, b1, a1, C.body, flip, { normals: [face, face, face], colors: [color(a0), color(b1), color(a1)] });
    }
  }

  // The black shield round the windscreen, proud of the shell, and the glass in it. Precompute the point grids so
  // shared vertices evaluate `x60FrontX` once instead of four times.
  const outer = outline(shieldHalf, SHIELD.bottom, SHIELD.top, OUTLINE_STEPS);
  const inner = outline(screenHalf, SCREEN.bottom, SCREEN.top, OUTLINE_STEPS);
  const steps = 5;
  const shieldGrid = outer.map((p, i) => {
    const q = inner[i];
    return Array.from({ length: steps + 1 }, (_, s) => {
      const f = s / steps;
      return onFront(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, 0.032);
    });
  });
  for (let i = 0; i < outer.length; i++) {
    const j = (i + 1) % outer.length;
    for (let s = 0; s < steps; s++) {
      quad(ext, shieldGrid[i][s], shieldGrid[j][s], shieldGrid[j][s + 1], shieldGrid[i][s + 1], C.mask, flip);
    }
  }
  const centre: [number, number] = [0, (SCREEN.bottom + SCREEN.top) / 2];
  const centerPt = onFront(centre[0], centre[1], 0.004);
  const glassRings = 2;
  const glassGrid = inner.map((p) =>
    Array.from({ length: glassRings }, (_, s) => {
      const f = (s + 1) / glassRings;
      return onFront(centre[0] + (p[0] - centre[0]) * f, centre[1] + (p[1] - centre[1]) * f, 0.004);
    }),
  );
  for (let i = 0; i < inner.length; i++) {
    const j = (i + 1) % inner.length;
    tri(glass, centerPt, glassGrid[i][0], glassGrid[j][0], C.glass, flip);
    for (let s = 0; s < glassRings - 1; s++) {
      quad(glass, glassGrid[i][s], glassGrid[i][s + 1], glassGrid[j][s + 1], glassGrid[j][s], C.glass, flip);
    }
  }

  // One continuous blue band with its pale line below/outside it: leaving the cantrail at `bandStart`, easing over
  // the shoulder onto the front cheeks outside the lamps, and meeting across the middle under the shield.
  const sideSteps = 7;
  const bandLift = 0.018;
  for (const side of [-1, 1] as const) {
    const spine: Array<{ pos: Vector3; n: Vector3 }> = [];
    for (let i = 0; i <= sideSteps; i++) {
      const f = i / sideSteps;
      const x = bandStart + (BAND_SIDE_END - bandStart) * f;
      const y = BAND_SIDE_Y - (BAND_SIDE_Y - 2.98) * f * f;
      spine.push(sideSurface(x, y, side));
    }
    for (let i = 0; i < FRONT_BAND.length - 1; i++) {
      const [a, b] = [FRONT_BAND[i], FRONT_BAND[i + 1]];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.14));
      for (let k = 0; k < n; k++) {
        const z = side * (a[0] + ((b[0] - a[0]) * k) / n);
        const y = a[1] + ((b[1] - a[1]) * k) / n;
        spine.push(frontSurface(z, y));
      }
    }
    spine.push(frontSurface(0, FRONT_BAND[FRONT_BAND.length - 1][1]));
    // Outward-and-downward binormal along the surface: points -y on the side, +side on the cheek, -y under the shield.
    const binormals = spine.map((s, i) => {
      const prev = spine[Math.max(0, i - 1)].pos;
      const next = spine[Math.min(spine.length - 1, i + 1)].pos;
      const t = next.clone().sub(prev);
      return (side > 0 ? t.cross(s.n) : s.n.clone().cross(t)).normalize();
    });
    const edge = (d: number) => spine.map((s, i) => {
      const shifted = s.pos.clone().addScaledVector(binormals[i], d);
      // On the flat side wall, keep x exact; over the curving front/shoulder, project back onto the shell.
      const surf = i <= sideSteps ? sideSurface(s.pos.x, shifted.y, side) : frontSurface(shifted.z, shifted.y);
      return mirror(surf.pos.addScaledVector(surf.n, bandLift));
    });
    const b0 = edge(-BAND_HALF), b1 = edge(BAND_HALF), p0 = edge(PALE[0]), p1 = edge(PALE[1]);
    const bandFlip = (end < 0) !== (side < 0);
    for (let i = 0; i < spine.length - 1; i++) {
      quad(ext, b0[i], b0[i + 1], b1[i + 1], b1[i], C.band[0], bandFlip);
      quad(ext, p0[i], p0[i + 1], p1[i + 1], p1[i], C.band[1], bandFlip);
    }
  }

  // The lamp pods just outside the shield's lower corners, leaning out at the top.
  for (const z of [-1, 1] as const) {
    const q = (dz: number, y: number) => onFront(z * dz, y, 0.016);
    quad(ext, q(0.91, 1.68), q(1.08, 1.68), q(1.1, 1.9), q(0.93, 1.9), C.mask, (end < 0) !== (z < 0));
  }

  // The plate over the coupler: a box standing out of a black opening in the chin, its face in broad yellow and
  // black stripes that lean in from either side and meet in the middle, nested V's pointing down.
  const flat = (z0: number, z1: number, y0: number, y1: number, lift: number, color: RGB) =>
    quad(ext, P(TIP + lift, y0, z0), P(TIP + lift, y0, z1), P(TIP + lift, y1, z1), P(TIP + lift, y1, z0), color, flip);
  const yellow = rgb(0xe8c22a);
  flat(-0.56, 0.56, 0.62, 1.22, 0.006, rgb(0x121417));
  const [pz, py0, py1, depth] = [0.46, 0.9, 1.17, 0.12];
  const [bx0, bx1] = [end * TIP, end * (TIP + depth)];
  ext.box(
    { x: Math.min(bx0, bx1), y: py0, z: -pz },
    { x: Math.max(bx0, bx1), y: py1, z: pz },
    rgb(0x1b1d20),
    [end > 0 ? 'nx' : 'px'],
    99,
  );
  const plate = TIP + depth + 0.004;
  for (const side of [-1, 1] as const) {
    const stripeFlip = (end < 0) !== (side < 0);
    for (const stripe of chevronStripes(pz - 0.03, py0 + 0.025, py1 - 0.025)) {
      const pts = stripe.map(([u, y]) => P(plate, y, side * u));
      for (let k = 1; k < pts.length - 1; k++) tri(ext, pts[0], pts[k], pts[k + 1], yellow, stripeFlip);
    }
  }

  // One wiper parked down the middle of the windscreen.
  for (let y = SCREEN.bottom + 0.04; y < SCREEN.bottom + 0.62; y += 0.1) {
    const a = onFront(-0.012, y, 0.01), b = onFront(0.012, y, 0.01), c = onFront(0.012, y + 0.1, 0.01), d = onFront(-0.012, y + 0.1, 0.01);
    quad(ext, a, b, c, d, C.mask, flip);
  }
}

/**
 * The cab's side details at `end`, on the wall at `side`: the cab door outline and window, and the cab's side window
 * under the curving cantrail band (the band itself wraps continuously from `cab.band` in `x60Nose`).
 */
export function x60CabSide(ext: MeshBuilder, end: 1 | -1, side: 1 | -1, cab: ReturnType<typeof x60CabFrom>, C: X60Colors): void {
  const bandFlip = (end < 0) !== (side < 0);
  const P = (x: number, y: number, lift: number) => {
    const { pos, n } = sideSurface(x, y, side);
    return new Vector3(end * (pos.x + n.x * lift), pos.y + n.y * lift, pos.z + n.z * lift);
  };
  const strip = (x0: number, x1: number, n: number, lo: (x: number) => number, hi: (x: number) => number, lift: number, color: RGB) => {
    for (let i = 0; i < n; i++) {
      const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n;
      quad(ext, P(a, lo(a), lift), P(b, lo(b), lift), P(b, hi(b), lift), P(a, hi(a), lift), color, bandFlip);
    }
  };
  // The cab door: a dark outline and its window.
  const { door } = cab;
  strip(door[0], door[0] + 0.03, 1, () => 1.05, () => 3.0, 0.02, C.skirt);
  strip(door[1] - 0.03, door[1], 1, () => 1.05, () => 3.0, 0.02, C.skirt);
  strip(door[0], door[1], 1, () => 2.97, () => 3.0, 0.02, C.skirt);
  strip(door[0] + 0.12, door[1] - 0.12, 1, () => 2.2, () => 2.85, 0.02, C.mask);
  // The cab's side window, under the pale blue line.
  const bandTop = (x: number) => {
    const f = Math.min(1, Math.max(0, (x - cab.band) / (BAND_SIDE_END - cab.band)));
    return BAND_SIDE_Y - (BAND_SIDE_Y - 2.98) * f * f - PALE[1] - 0.1;
  };
  strip(X60_NOSE_START + 0.1, X60_NOSE_START + 0.95, 5, () => 2.2, bandTop, 0.02, C.mask);
}
