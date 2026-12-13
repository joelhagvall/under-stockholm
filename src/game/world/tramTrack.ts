import { CylinderGeometry, Matrix4, Vector3 } from 'three';
import { hash01 } from '../clock';
import { mix, rgb, type RGB } from '../gfx/color';
import { fbm3 } from '../gfx/noise';
import { TRAM_GAUGE } from '../layout';
import type { TramBed } from '../lines/tvarbanan';
import type { Physics } from '../physics';
import { ballastTexture } from '../gfx/textures';
import { buildOsm, nearBuilding, type OsmPatch } from './osm';
import { facadeTexture } from './outdoor';
import { PAINT } from './parts';
import type { Section } from './section';
import { oldFacadeTexture } from './city';

/**
 * Tvärbanan's tracks, beds, 750 V DC overhead catenary, single-bore concrete tunnels and bridges over Lake Mälaren,
 * Årstaviken and Ulvsundasjön. Rail tops sit at `TRAM_GAUGE.railY` (0.78 m) so platforms stay at `PLATFORM_Y` (1.10 m)
 * with the real 32 cm low-floor step.
 */

export const TRAM_RAIL_Y = TRAM_GAUGE.railY;
export const TRAM_CONTACT_Y = TRAM_GAUGE.contactY;
const GAUGE_HALF = 0.717;
const BORE_FLARE = 2.7;

export type TramBridgeStyle = 'allebron' | 'grondalsbron' | 'alviksbron' | 'ulvsundabron' | 'ballsta' | 'ekenbergsbron' | 'bromma';

export interface TramStretchDef {
  bed: TramBed;
  /** Optional bridge covering [f0, f1] of the stretch (0..1 from `a` to `b`). */
  bridge?: { style: TramBridgeStyle; drop: number; water: boolean; f0?: number; f1?: number };
  /** Optional single-bore tunnel covering [f0, f1] of the stretch (0..1 from `a` to `b`). */
  tunnel?: { f0: number; f1: number };
  /** Bromma-style angled cream catenary booms instead of standard grey cantilevers. */
  brommaBooms?: boolean;
  /** Gröndal-style facade span wires instead of masts. */
  spanWires?: boolean;
}

/** Real-world stretch character between consecutive Tvärbanan stops (ordered east/south -> west/north). */
const STRETCHES: Record<string, TramStretchDef> = {
  'Sickla->Sickla udde': { bed: 'ballast', tunnel: { f0: 0, f1: 0.22 } },
  'Sickla udde->Sickla kaj': { bed: 'street' },
  'Sickla kaj->Luma': { bed: 'street' },
  'Luma->Mårtensdal': { bed: 'street' },
  'Mårtensdal->Gullmarsplan': { bed: 'slab', bridge: { style: 'allebron', drop: 9, water: false, f0: 0.12, f1: 0.96 } },
  'Gullmarsplan->Globen': { bed: 'slab', tunnel: { f0: 0.04, f1: 0.96 } },
  'Globen->Linde': { bed: 'ballast', tunnel: { f0: 0.05, f1: 0.16 } },
  'Linde->Valla torg': { bed: 'ballast', tunnel: { f0: 0.35, f1: 0.65 } },
  'Valla torg->Årstafältet': { bed: 'grass' },
  'Årstafältet->Årstaberg': { bed: 'grass' },
  'Årstaberg->Årstadal': { bed: 'slab', tunnel: { f0: 0.25, f1: 1.0 } },
  'Årstadal->Liljeholmen': { bed: 'ballast' },
  'Liljeholmen->Trekanten': { bed: 'street' },
  'Trekanten->Gröndal': { bed: 'street', spanWires: true },
  'Gröndal->Stora Essingen': { bed: 'slab', bridge: { style: 'grondalsbron', drop: 12, water: true, f0: 0.15, f1: 0.88 }, tunnel: { f0: 0.88, f1: 0.97 } },
  'Stora Essingen->Alviks strand': { bed: 'slab', bridge: { style: 'alviksbron', drop: 14, water: true, f0: 0.02, f1: 0.92 } },
  'Alviks strand->Alvik': { bed: 'slab', tunnel: { f0: 0.34, f1: 0.94 } },
  'Alvik->Johannesfred': { bed: 'slab', tunnel: { f0: 0.08, f1: 0.66 }, bridge: { style: 'ulvsundabron', drop: 7, water: true, f0: 0.66, f1: 0.95 } },
  'Johannesfred->Norra Ulvsunda': { bed: 'ballast' },
  'Norra Ulvsunda->Karlsbodavägen': { bed: 'ballast' },
  'Karlsbodavägen->Bällsta bro': { bed: 'ballast', bridge: { style: 'ballsta', drop: 4.5, water: true, f0: 0.55, f1: 0.85 } },
  'Bällsta bro->Sundbybergs centrum': { bed: 'street' },
  'Sundbybergs centrum->Solna Business Park': { bed: 'slab', bridge: { style: 'ekenbergsbron', drop: 8, water: false, f0: 0.22, f1: 0.78 } },
  'Solna Business Park->Solna centrum': { bed: 'street' },
  'Solna centrum->Solna station': { bed: 'slab', tunnel: { f0: 0.14, f1: 0.84 } },
  'Norra Ulvsunda->Bromma Blocks': { bed: 'slab', bridge: { style: 'bromma', drop: 7, water: false, f0: 0.28, f1: 0.98 }, brommaBooms: true },
  'Bromma Blocks->Bromma flygplats': { bed: 'ballast', bridge: { style: 'bromma', drop: 6, water: false, f0: 0.02, f1: 0.42 }, brommaBooms: true },
};

export function tramStretchDef(aName: string, bName: string): TramStretchDef {
  return STRETCHES[`${aName}->${bName}`] ?? { bed: 'ballast' };
}

/**
 * Half-width of Tvärbanan's single-bore double-track tunnel at track separation `absTrackZ`.
 * Guarantees >= 1.35 m clearance beyond the 1.35 m half-wide tram even where tracks splay to ±5.0 m.
 */
export function tramBoreHalfW(absTrackZ: number): number {
  return Math.max(TRAM_GAUGE.bore.halfW, absTrackZ + BORE_FLARE);
}

const COBBLES = (p: Vector3): RGB => {
  const row = Math.floor(p.x * 5) & 1;
  const col = Math.floor((p.z + row * 0.1) * 5) & 1;
  const shade = 0.92 + 0.12 * ((row ^ col) ? 1 : 0) + 0.06 * fbm3(p.x * 0.5, 0, p.z * 0.5, 2, 412);
  return rgb(Math.round(0x7d * shade) << 16 | Math.round(0x7a * shade) << 8 | Math.round(0x75 * shade));
};
const GRASS_BED = (p: Vector3): RGB => mix(rgb(0x556c38), rgb(0x798f4d), fbm3(p.x * 0.12, 0, p.z * 0.12, 3, 413));
const SLAB_DECK = (p: Vector3): RGB => mix(rgb(0x93908a), rgb(0xa7a49e), fbm3(p.x * 0.2, 0, p.z * 0.2, 2, 414));
const SHOTCRETE = (p: Vector3): RGB => mix(rgb(0x5c5b57), rgb(0x7b7872), fbm3(p.x * 0.25, p.y * 0.35, p.z * 0.25, 3, 415));
const WATER_COLOR = (p: Vector3): RGB => mix(rgb(0x213a4b), rgb(0x315064), fbm3(p.x * 0.04, 0, p.z * 0.04, 3, 416));

const box = (s: Section, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: RGB | ((p: Vector3) => RGB), cell = 99) =>
  s.lit.box(
    { x: Math.min(x0, x1), y: Math.min(y0, y1), z: Math.min(z0, z1) },
    { x: Math.max(x0, x1), y: Math.max(y0, y1), z: Math.max(z0, z1) },
    color,
    [],
    cell,
  );

/** Adds one segmented rail or wire bar from `(x0, y, z0)` to `(x1, y, z1)` with thickness `(dy, dz)`. */
function beam(s: Section, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, halfW: number, color: RGB): void {
  if (Math.abs(z1 - z0) < 0.005) {
    box(s, x0, x1, y0, y1, z0 - halfW, z0 + halfW, color);
    return;
  }
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz) || 1;
  const nx = (-dz / len) * halfW, nz = (dx / len) * halfW;
  const p = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const a0 = p(x0 - nx, y1, z0 - nz), b0 = p(x1 - nx, y1, z1 - nz), c0 = p(x1 + nx, y1, z1 + nz), d0 = p(x0 + nx, y1, z0 + nz);
  s.lit.quad(a0, d0, c0, b0, color);
  // Two vertical sides so curved rails read solid from low driver eye height.
  s.lit.quad(p(x0 - nx, y0, z0 - nz), p(x1 - nx, y0, z1 - nz), b0, a0, color);
  s.lit.quad(p(x1 + nx, y0, z1 + nz), p(x0 + nx, y0, z0 + nz), d0, c0, color);
}

/**
 * Lays both Tvärbanan tracks (`±absZAt(x)`), their track bed, and the 750 V DC overhead contact wire & masts
 * from `x0` to `x1`. Splits automatically into 6 m chords wherever the tracks curve between ±2.2 and ±5.0 m.
 */
export function addTramTracks(
  s: Section,
  x0: number,
  x1: number,
  absZAt: (x: number) => number,
  bed: TramBed,
  opts: { masts?: boolean; brommaBooms?: boolean; spanWires?: boolean; indoor?: boolean; bedHalfW?: number } = {},
): void {
  const railTop = TRAM_RAIL_Y;
  const railBase = railTop - 0.14;
  const step = 6;
  const wireColor = rgb(0x2a2d32);
  const railHead = rgb(0x888f96);
  const railWeb = rgb(0x7a5238);
  const sleeper = rgb(0xb3b0a8);
  const ballastLayer = bed === 'ballast' ? s.artLayer(ballastTexture()) : null;

  for (let xa = x0; xa < x1 - 0.01;) {
    const za = absZAt(xa);
    const straight = Math.abs(absZAt(Math.min(x1, xa + 24)) - za) < 0.005 && Math.abs(absZAt(Math.min(x1, xa + 12)) - za) < 0.005;
    const xb = Math.min(x1, xa + (straight ? 24 : step));
    const zb = absZAt(xb);
    const maxZ = Math.max(za, zb);
    const bedHalf = opts.bedHalfW ?? (maxZ + 1.6);

    // Track bed at rail level (street/grass) or just below sleepers (ballast/slab).
    if (bed === 'street') {
      box(s, xa, xb, railBase - 0.2, railTop - 0.01, -bedHalf, bedHalf, COBBLES, 8);
    } else if (bed === 'grass') {
      box(s, xa, xb, railBase - 0.2, railTop - 0.02, -bedHalf, bedHalf, GRASS_BED, 8);
    } else if (bed === 'slab') {
      box(s, xa, xb, railBase - 0.2, railBase + 0.02, -bedHalf, bedHalf, SLAB_DECK, 10);
    } else if (ballastLayer) {
      ballastLayer.box(
        { x: xa, y: railBase - 0.22, z: -bedHalf },
        { x: xb, y: railBase + 0.02, z: bedHalf },
        rgb(0xf2f0ec),
        ['ny'],
        8,
      );
    }

    for (const side of [-1, 1] as const) {
      const z0 = side * za, z1 = side * zb;
      // Two running rails per track (1435 mm standard gauge).
      for (const g of [-GAUGE_HALF, GAUGE_HALF]) {
        if (bed === 'street') {
          // Grooved street rail: slim dark slot with bright running edge flush in paving.
          beam(s, xa, z0 + g, xb, z1 + g, railTop - 0.02, railTop + 0.006, 0.045, rgb(0x282b2e));
          beam(s, xa, z0 + g + 0.03, xb, z1 + g + 0.03, railTop - 0.005, railTop + 0.01, 0.022, railHead);
        } else {
          beam(s, xa, z0 + g, xb, z1 + g, railBase, railTop - 0.03, 0.045, railWeb);
          beam(s, xa, z0 + g, xb, z1 + g, railTop - 0.03, railTop, 0.035, railHead);
        }
      }
      // Concrete sleepers every 0.60 m on ballast stretches.
      if (bed === 'ballast') {
        const len = xb - xa;
        const n = Math.max(1, Math.round(len / 0.6));
        for (let i = 0; i < n; i++) {
          const f = (i + 0.5) / n;
          const sx = xa + len * f;
          const sz = z0 + (z1 - z0) * f;
          box(s, sx - 0.105, sx + 0.105, railBase - 0.03, railBase + 0.035, sz - 1.05, sz + 1.05, sleeper);
        }
      }
      // Slim 750 V DC contact wire at y = 5.98 m + catenary messenger wire & vertical droppers in open air.
      beam(s, xa, z0, xb, z1, TRAM_CONTACT_Y - 0.009, TRAM_CONTACT_Y + 0.009, 0.009, wireColor);
      if (!opts.indoor) {
        beam(s, xa, z0, xb, z1, TRAM_CONTACT_Y + 0.68, TRAM_CONTACT_Y + 0.696, 0.007, wireColor);
        const len = xb - xa;
        const drops = Math.max(1, Math.floor(len / 10));
        for (let i = 0; i < drops; i++) {
          const f = (i + 0.5) / drops;
          const dx = xa + len * f;
          const dz = z0 + (z1 - z0) * f;
          box(s, dx - 0.006, dx + 0.006, TRAM_CONTACT_Y + 0.009, TRAM_CONTACT_Y + 0.68, dz - 0.006, dz + 0.006, wireColor);
        }
      }
    }
    xa = xb;
  }

  // Helper: slim angled tube strut between two 3D points (triangular catenary cantilevers).
  const strut = (a: Vector3, b: Vector3, r: number, color: RGB) => {
    const len = a.distanceTo(b);
    if (len < 1e-4) return;
    const cyl = new CylinderGeometry(r, r, len, 6);
    const up = Math.abs((b.y - a.y) / len) > 0.99 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
    const m = new Matrix4().lookAt(a, b, up).multiply(new Matrix4().makeRotationX(Math.PI / 2));
    m.setPosition((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
    s.lit.geometry(cyl, m, color);
    cyl.dispose();
  };

  // Overhead catenary masts every 35 m (or facade span wires in Gröndal, or tunnel ceiling hangers indoors).
  if (opts.masts === false) return;
  const mastColor = rgb(0x666f72);
  const boomColor = rgb(0xcfc8a8);
  const firstMast = Math.ceil(x0 / 35) * 35;
  for (let x = firstMast; x < x1 - 4; x += 35) {
    const absZ = absZAt(x);
    if (opts.indoor) {
      // Short tunnel ceiling suspension insulators over each track.
      for (const side of [-1, 1]) {
        const z = side * absZ;
        box(s, x - 0.03, x + 0.03, TRAM_CONTACT_Y + 0.02, TRAM_GAUGE.bore.top - 0.1, z - 0.03, z + 0.03, PAINT.steel);
      }
      continue;
    }
    if (opts.spanWires) {
      // Gröndal: slim cross-street span wire hung high between building facades (no street poles!).
      beam(s, x - 0.015, -10.5, x + 0.015, 10.5, TRAM_CONTACT_Y + 0.85, TRAM_CONTACT_Y + 0.87, 0.01, wireColor);
      for (const side of [-1, 1]) {
        const z = side * absZ;
        box(s, x - 0.012, x + 0.012, TRAM_CONTACT_Y, TRAM_CONTACT_Y + 0.85, z - 0.012, z + 0.012, wireColor);
      }
      continue;
    }
    if (absZ < 3.4) {
      // Center mast between tracks (standard Stockholm Tvärbanan triangular double-cantilever mast).
      const pole = new CylinderGeometry(0.10, 0.115, 7.2, 8);
      s.lit.geometry(pole, new Matrix4().setPosition(x, railTop + 3.6, 0), mastColor);
      pole.dispose();
      for (const side of [-1, 1]) {
        const z = side * absZ;
        const armColor = opts.brommaBooms ? boomColor : mastColor;
        // Triangular cantilever: angled upper stay from mast top down to messenger wire + lower diagonal brace + steady arm.
        strut(new Vector3(x, TRAM_CONTACT_Y + 1.15, 0), new Vector3(x, TRAM_CONTACT_Y + 0.69, z), 0.022, armColor);
        strut(new Vector3(x, TRAM_CONTACT_Y + 0.12, 0), new Vector3(x, TRAM_CONTACT_Y + 0.69, z), 0.022, armColor);
        strut(new Vector3(x, TRAM_CONTACT_Y + 0.34, z * 0.55), new Vector3(x, TRAM_CONTACT_Y + 0.02, z), 0.016, armColor);
        strut(new Vector3(x, TRAM_CONTACT_Y + 0.69, z), new Vector3(x, TRAM_CONTACT_Y + 0.01, z), 0.01, wireColor);
      }
    } else {
      // Outer masts behind the tracks where tracks splay around an island platform.
      for (const side of [-1, 1]) {
        const mz = side * (absZ + 2.1);
        const tz = side * absZ;
        const pole = new CylinderGeometry(0.095, 0.11, 7.2, 8);
        s.lit.geometry(pole, new Matrix4().setPosition(x, railTop + 3.6, mz), mastColor);
        pole.dispose();
        const armColor = opts.brommaBooms ? boomColor : mastColor;
        strut(new Vector3(x, TRAM_CONTACT_Y + 1.15, mz), new Vector3(x, TRAM_CONTACT_Y + 0.69, tz), 0.022, armColor);
        strut(new Vector3(x, TRAM_CONTACT_Y + 0.12, mz), new Vector3(x, TRAM_CONTACT_Y + 0.69, tz), 0.022, armColor);
        strut(new Vector3(x, TRAM_CONTACT_Y + 0.34, (mz + tz) * 0.5), new Vector3(x, TRAM_CONTACT_Y + 0.02, tz), 0.016, armColor);
        strut(new Vector3(x, TRAM_CONTACT_Y + 0.69, tz), new Vector3(x, TRAM_CONTACT_Y + 0.01, tz), 0.01, wireColor);
      }
    }
  }
}

/**
 * Single-bore double-track Tvärbanan tunnel (`TRAM_GAUGE.bore`), with width widening smoothly wherever the tracks
 * splay toward an island platform so no tram ever clips a tunnel wall.
 */
export function buildTramBore(
  s: Section,
  physics: Physics,
  x0: number,
  x1: number,
  absZAt: (x: number) => number,
  mouths: Array<[number, 1 | -1]> = [],
  minHalfW = 0,
): void {
  const step = 10;
  const wallTop = minHalfW > 6 ? 2.8 : TRAM_GAUGE.bore.wall;
  const archTop = TRAM_GAUGE.bore.top;
  const archSteps = 10;
  const hwAt = (x: number) => Math.max(minHalfW, tramBoreHalfW(absZAt(x)));

  // Tunnel shell built in segments that follow `hwAt(x)`.
  for (let xa = x0; xa < x1 - 0.01; xa += step) {
    const xb = Math.min(x1, xa + step);
    const hw0 = hwAt(xa);
    const hw1 = hwAt(xb);
    const hwMax = Math.max(hw0, hw1);
    // Floor slab + wall colliders.
    box(s, xa, xb, TRAM_RAIL_Y - 0.35, TRAM_RAIL_Y - 0.12, -hwMax, hwMax, SLAB_DECK, 10);
    physics.box({ x: xa, y: TRAM_RAIL_Y - 0.5, z: -hwMax }, { x: xb, y: TRAM_RAIL_Y - 0.1, z: hwMax });
    for (const side of [-1, 1] as const) {
      const z0 = side * hw0, z1 = side * hw1;
      // Lower vertical shotcrete wall from rail level up to springline.
      const p0 = new Vector3(xa, TRAM_RAIL_Y - 0.15, z0);
      const p1 = new Vector3(xb, TRAM_RAIL_Y - 0.15, z1);
      const p2 = new Vector3(xb, wallTop, z1);
      const p3 = new Vector3(xa, wallTop, z0);
      if (side > 0) s.lit.quad(p0, p1, p2, p3, SHOTCRETE);
      else s.lit.quad(p1, p0, p3, p2, SHOTCRETE);
      // Outer backing collider keeping player/camera inside the bore.
      const cz = Math.min(Math.abs(z0), Math.abs(z1));
      physics.box({ x: xa, y: 0, z: side > 0 ? cz : -cz - 0.6 }, { x: xb, y: archTop, z: side > 0 ? cz + 0.6 : -cz });
    }
    // Arched sprayed-concrete crown spanning from -hw to +hw.
    const rise = archTop - wallTop;
    for (let k = 0; k < archSteps; k++) {
      const a0 = (k / archSteps) * Math.PI;
      const a1 = ((k + 1) / archSteps) * Math.PI;
      const v00 = new Vector3(xa, wallTop + Math.sin(a0) * rise, Math.cos(a0) * hw0);
      const v10 = new Vector3(xb, wallTop + Math.sin(a0) * rise, Math.cos(a0) * hw1);
      const v11 = new Vector3(xb, wallTop + Math.sin(a1) * rise, Math.cos(a1) * hw1);
      const v01 = new Vector3(xa, wallTop + Math.sin(a1) * rise, Math.cos(a1) * hw0);
      s.lit.quad(v00, v10, v11, v01, SHOTCRETE);
    }
  }

  // Tracks & ceiling hangers inside the bore (only when bore is not already covered by station tracks).
  if (minHalfW === 0) addTramTracks(s, x0, x1, absZAt, 'slab', { indoor: true });

  // Wall strip lights along both sides every 12 m.
  for (let x = Math.ceil(x0 / 12) * 12; x < x1 - 3; x += 12) {
    const hw = hwAt(x);
    const lz = hw - 0.08;
    s.unlit.box({ x: x - 0.7, y: 3.1, z: lz - 0.06 }, { x: x + 0.7, y: 3.24, z: lz + 0.04 }, rgb(0xffeec8));
    s.light(x, 3.0, lz - 0.6, rgb(0xffe6b8), 0.75, 11);
  }

  // Broad, low curved concrete arch collar & wing walls where open air meets the bore.
  const rise = archTop - wallTop;
  for (const [mx, dir] of mouths) {
    const hw = hwAt(mx);
    const head = rgb(0xb1aca2);
    const xOut = mx + dir * 1.1;
    // Left and right wing buttresses up to springline + curved arch ring over the bore.
    for (const side of [-1, 1]) {
      box(s, mx, xOut, TRAM_RAIL_Y - 0.2, wallTop + 0.2, side * hw, side * (hw + 2.6), head, 6);
    }
    const collarSteps = 12;
    for (let k = 0; k < collarSteps; k++) {
      const a0 = (k / collarSteps) * Math.PI;
      const a1 = ((k + 1) / collarSteps) * Math.PI;
      const zIn0 = Math.cos(a0) * hw, yIn0 = wallTop + Math.sin(a0) * rise;
      const zIn1 = Math.cos(a1) * hw, yIn1 = wallTop + Math.sin(a1) * rise;
      const zOut0 = Math.cos(a0) * (hw + 1.25), yOut0 = wallTop + Math.sin(a0) * (rise + 1.15);
      const zOut1 = Math.cos(a1) * (hw + 1.25), yOut1 = wallTop + Math.sin(a1) * (rise + 1.15);
      // Front face of curved concrete arch collar.
      const q = (a: Vector3, b: Vector3, c: Vector3, d: Vector3) => dir > 0 ? s.lit.quad(a, b, c, d, head) : s.lit.quad(a, d, c, b, head);
      q(new Vector3(xOut, yIn0, zIn0), new Vector3(xOut, yIn1, zIn1), new Vector3(xOut, yOut1, zOut1), new Vector3(xOut, yOut0, zOut0));
      // Outer rim of arch collar.
      q(new Vector3(mx, yOut0, zOut0), new Vector3(xOut, yOut0, zOut0), new Vector3(xOut, yOut1, zOut1), new Vector3(mx, yOut1, zOut1));
      // Inner soffit connecting mx to xOut.
      q(new Vector3(mx, yIn0, zIn0), new Vector3(mx, yIn1, zIn1), new Vector3(xOut, yIn1, zIn1), new Vector3(xOut, yIn0, zIn0));
    }
    // Steel safety rail along the portal crest.
    const railY = archTop + 1.25;
    box(s, mx + dir * 0.25, mx + dir * 0.35, railY + 0.95, railY + 1.05, -hw - 1.5, hw + 1.5, rgb(0x4b5158));
    for (let z = -hw - 1.5; z <= hw + 1.5; z += 2) {
      box(s, mx + dir * 0.25, mx + dir * 0.35, railY, railY + 1.05, z - 0.035, z + 0.035, rgb(0x4b5158));
    }
  }
}

/**
 * Tvärbanan bridge over water or roads: concrete box girder deck, steel bridge parapets, tall piers (red-brick clad
 * `#9a4a34` on Alviksbron!), water plane below, and parallel Essingeleden motorway bridge on Gröndalsbron.
 */
export function buildTramBridge(
  s: Section,
  physics: Physics,
  x0: number,
  x1: number,
  absZAt: (x: number) => number,
  style: TramBridgeStyle,
  drop: number,
  water: boolean,
  brommaBooms = false,
): void {
  const halfW = Math.max(absZAt((x0 + x1) / 2) + 2.3, 4.6);
  const deckY = TRAM_RAIL_Y - 0.14;
  const groundY = TRAM_RAIL_Y - drop;
  const concrete = rgb(0xa39f97);
  const parapet = rgb(0x7c838a);
  const brick = rgb(0x9a4a34);

  // Concrete box girder deck & edge coping.
  box(s, x0, x1, deckY - 1.3, deckY, -halfW, halfW, concrete, 12);
  physics.box({ x: x0, y: deckY - 1.3, z: -halfW }, { x: x1, y: deckY, z: halfW });
  for (const side of [-1, 1]) {
    const zp = side * (halfW - 0.12);
    // Low concrete curb + open light-grey railing so Lake Mälaren stays visible from the tram windows!
    box(s, x0, x1, deckY, deckY + 0.35, zp - 0.12, zp + 0.12, concrete);
    box(s, x0, x1, deckY + 1.12, deckY + 1.22, zp - 0.05, zp + 0.05, parapet);
    box(s, x0, x1, deckY + 0.72, deckY + 0.78, zp - 0.03, zp + 0.03, parapet);
    for (let x = Math.ceil(x0 / 3) * 3; x < x1; x += 3) {
      box(s, x - 0.035, x + 0.035, deckY + 0.35, deckY + 1.22, zp - 0.035, zp + 0.035, parapet);
    }
    physics.box({ x: x0, y: deckY, z: side > 0 ? halfW - 0.25 : -halfW - 0.25 }, { x: x1, y: deckY + 2.5, z: side > 0 ? halfW + 0.25 : -halfW + 0.25 });
  }

  // Bridge piers every 36 m down to water/ground. Alviksbron's iconic red-brick piers!
  const pierColor = style === 'alviksbron' ? brick : concrete;
  for (let x = Math.ceil((x0 + 14) / 36) * 36; x < x1 - 12; x += 36) {
    box(s, x - 1.4, x + 1.4, groundY - 1.0, deckY - 1.3, -halfW + 1.2, halfW - 1.2, pierColor, 8);
  }

  // Water or urban ground far below the bridge.
  const reach = 140;
  s.lit.gridQuad(
    new Vector3(x0 - 20, groundY, reach),
    new Vector3(x1 + 20, groundY, reach),
    new Vector3(x1 + 20, groundY, -reach),
    new Vector3(x0 - 20, groundY, -reach),
    water ? WATER_COLOR : SLAB_DECK,
    28,
  );

  // Gröndalsbron: parallel Essingeleden motorway bridge on -z.
  if (style === 'grondalsbron') {
    box(s, x0, x1, deckY + 1.2, deckY + 3.0, -34, -14, rgb(0x8a8780), 18);
    for (let x = Math.ceil((x0 + 18) / 42) * 42; x < x1 - 14; x += 42) {
      box(s, x - 1.8, x + 1.8, groundY - 1, deckY + 1.2, -31, -17, rgb(0x7c7972));
    }
  }
  // Allébron: Skanstullsbroarna arch bridge silhouette on +z.
  if (style === 'allebron') {
    box(s, x0, x1, deckY + 5.5, deckY + 7.2, 48, 62, rgb(0x74777c), 24);
    for (let x = x0 + 25; x < x1 - 25; x += 50) {
      box(s, x - 2.2, x + 2.2, groundY, deckY + 5.5, 51, 59, rgb(0x696c72));
    }
  }

  addTramTracks(s, x0, x1, absZAt, 'slab', { brommaBooms });
}

/**
 * Open-air Tvärbanan stretch between stops (ballast, street, or grass), with walkable verges, low hedges/curbs,
 * trees, and real OSM buildings.
 */
export function buildTramOpenStretch(
  s: Section,
  physics: Physics,
  x0: number,
  x1: number,
  absZAt: (x: number) => number,
  bed: TramBed,
  osm: readonly OsmPatch[],
  seed: number,
  opts: { brommaBooms?: boolean; spanWires?: boolean } = {},
): void {
  const groundY = TRAM_RAIL_Y - 0.14;
  const vergeOuter = 110;
  const hedgeZ = 16;

  // Ground plane on both sides of the track bed, level with street/verge.
  for (const side of [-1, 1] as const) {
    const [za, zb] = side > 0 ? [vergeOuter, 4.2] : [-4.2, -vergeOuter];
    const groundPaint = bed === 'street' ? SLAB_DECK : GRASS_BED;
    s.lit.gridQuad(new Vector3(x0, groundY, za), new Vector3(x1, groundY, za), new Vector3(x1, groundY, zb), new Vector3(x0, groundY, zb), groundPaint, 24);
    // Low natural boundary (curb/hedge/fence) 16 m out so the player never hits an invisible wall.
    const hz = side * hedgeZ;
    box(s, x0, x1, groundY, groundY + 1.1, hz - 0.35, hz + 0.35, bed === 'street' ? rgb(0x7c7b77) : rgb(0x3a5430), 12);
    physics.box({ x: x0, y: groundY - 0.5, z: Math.min(hz, hz + side * 0.8) }, { x: x1, y: groundY + 3.5, z: Math.max(hz, hz + side * 0.8) });
  }
  physics.box({ x: x0, y: groundY - 0.6, z: -hedgeZ }, { x: x1, y: groundY, z: hedgeZ });

  // Avenue trees along street/suburban stretches (lightweight low-poly trunks & crowns).
  for (let x = Math.ceil(x0 / 16) * 16; x < x1 - 4; x += 16) {
    for (const side of [-1, 1]) {
      const h = hash01(seed + Math.round(x) * 3 + side * 17);
      if (h < 0.35) continue;
      const tz = side * (9.5 + h * 4.5);
      if (nearBuilding(osm, x, tz, 3)) continue;
      box(s, x - 0.16, x + 0.16, groundY, groundY + 3.0, tz - 0.16, tz + 0.16, rgb(0x524234));
      box(s, x - 1.5, x + 1.5, groundY + 2.6, groundY + 5.8, tz - 1.5, tz + 1.5, h > 0.7 ? rgb(0x4b6e3c) : rgb(0x3f6132));
    }
  }

  // Real OSM buildings along the stretch.
  for (const patch of osm) {
    buildOsm(s, s.artLayer(bed === 'street' ? oldFacadeTexture() : facadeTexture()), patch, x0, x1, vergeOuter, [{ x0: x0 - 4, x1: x1 + 4, z0: -10, z1: 10 }]);
  }

  addTramTracks(s, x0, x1, absZAt, bed, { brommaBooms: opts.brommaBooms, spanWires: opts.spanWires });
}

/** Terminal stub beyond Sickla, Solna station, or Bromma flygplats: short tracks ending in red/white tram buffer stops. */
export function buildTramTurnback(
  s: Section,
  physics: Physics,
  wall: number,
  dir: 1 | -1,
  length: number,
  absZAt: (x: number) => number,
  bed: TramBed,
  osm: readonly OsmPatch[],
  seed: number,
  brommaBooms = false,
): void {
  const far = wall + dir * length;
  const [x0, x1] = [Math.min(wall, far), Math.max(wall, far)];
  buildTramOpenStretch(s, physics, x0, x1, absZAt, bed, osm, seed, { brommaBooms });
  // Red-and-white tram buffer stops at +44 m past the platform end.
  const bx = wall + dir * Math.min(length - 4, 24);
  const absZ = absZAt(bx);
  for (const side of [-1, 1]) {
    const z = side * absZ;
    box(s, bx - 0.35, bx + 0.35, TRAM_RAIL_Y, TRAM_RAIL_Y + 0.95, z - 0.85, z + 0.85, rgb(0x3a3e44));
    box(s, bx - dir * 0.40, bx - dir * 0.32, TRAM_RAIL_Y + 0.55, TRAM_RAIL_Y + 0.92, z - 0.9, z + 0.9, rgb(0xc82824));
    box(s, bx - dir * 0.42, bx - dir * 0.38, TRAM_RAIL_Y + 0.64, TRAM_RAIL_Y + 0.82, z - 0.35, z + 0.35, rgb(0xf2f2ec));
    physics.box({ x: bx - 0.5, y: TRAM_RAIL_Y, z: z - 1.0 }, { x: bx + 0.5, y: TRAM_RAIL_Y + 2.5, z: z + 1.0 });
  }
}
