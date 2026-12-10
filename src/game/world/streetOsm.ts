import { ConeGeometry, CylinderGeometry, DoubleSide, Matrix4, Mesh, MeshBasicMaterial, ShapeUtils, SphereGeometry, Vector2, Vector3 } from 'three';
import { hash01 } from '../clock';
import { MeshBuilder, type Paint } from '../gfx/builder';
import { mix, rgb, type RGB } from '../gfx/color';
import { fbm3 } from '../gfx/noise';
import { PLATFORM_Y, STREET } from '../layout';
import type { Physics, StaticCollider } from '../physics';
import { oldFacadeTexture } from './city';
import { facadeTexture } from './outdoor';
import type { Section } from './section';
import { PAINT } from './parts';
import { place, textSign } from './signage';
import type { Rect, StreetFrame } from './street';

/**
 * The real city round an exit, from OpenStreetMap (© OpenStreetMap
 * contributors, ODbL; fetched by `scripts/osm-streets.ts`): the buildings,
 * the streets with their names, parks, woods, water and trees, laid round the
 * square that `street.ts` builds at the top of the stairs. Underground the map
 * is moved so the real entrance lies where the stairs come up, and turned about
 * it to where the stairs have room (see `streetOrigin`); in the open it
 * lies as the buildings along the tracks do, so those that stand taller than
 * the street is high stay hidden inside their twins up here.
 *
 * The ground is laid in layers a few centimetres apart (the base, then parks,
 * then squares, water, paths and roads on top), all under the square's paving,
 * which the colliders follow.
 */

/** A street file as `scripts/osm-streets.ts` writes it: see its `format`. */
export interface StreetFile {
  entrance: [number, number] | null;
  /** Other entrances the same way, further in, for more halls at that end. */
  entrances?: Array<[number, number]>;
  urban: boolean;
  names: string[];
  trees: number[];
  buildings: Array<Array<number | null>>;
  roads: number[][];
  areas: number[][];
  /** In the open, at a railway station: the tracks of the yard beside the line, each a line of points. */
  rails?: number[][];
  /** And its platforms reaching past the fences, each an outline. */
  platforms?: number[][];
}

/** The colours of a station's own roof, for the roofs over its yard's platforms (see `CanopyDef`). */
export interface YardRoof { under?: number; eaves?: number; posts?: number }


export interface StreetPlace {
  /** Street level: the square's paving. */
  y: number;
  /** World x and z of the data's origin, the station's middle as the file has it, and how far the map is turned about it. */
  ox: number;
  oz: number;
  turn: number;
  /** The square: the ground round it is laid up to its edge, and nothing is built on it. */
  square: Rect;
  /** More kept clear of buildings (a hall's own building). */
  clear: Rect[];
  /** Where one can walk: the walls within it get colliders. */
  walk: Rect;
  /** Walls moved out this far (in the open, over the buildings along the tracks). */
  inflate: number;
  /** A number of the street's own, for the choices made by chance. */
  seed: number;
}

export interface StreetOsm {
  colliders: StaticCollider[];
  /** Lit windows, faded in as it gets dark with the square's own. */
  windows: Mesh | null;
}

/** How far out the ground is laid from the middle of the square: the fog closes in before. */
const GROUND_REACH = 420;
/**
 * Heights of the ground's layers under the paving, each kind a layer of its own: two kinds at one height flicker
 * where they overlap (a car park on a square, a pedestrian street across a road).
 */
const LAYER = { base: -0.25, grass: -0.2, wood: -0.18, paved: -0.16, asphalt: -0.145, sand: -0.13, water: -0.115, ballast: -0.1, path: -0.09, pedestrian: -0.07, road: -0.05, rail: -0.01 };
const PAVING = (p: Vector3): RGB => mix(rgb(0xa8a49c), rgb(0xc4c0b6), fbm3(p.x * 0.4, 0, p.z * 0.4, 2, 601));
const ASPHALT = (p: Vector3): RGB => mix(rgb(0x37383b), rgb(0x4b4c50), fbm3(p.x * 0.3, 0, p.z * 0.3, 3, 602));
const PLINTH = (p: Vector3): RGB => mix(rgb(0x6c665e), rgb(0x857e74), fbm3(p.x * 0.3, p.y * 0.3, p.z * 0.3, 2, 603));
const GRASS = (p: Vector3): RGB => mix(rgb(0x4d6a34), rgb(0x7a8f48), fbm3(p.x * 0.05, 0, p.z * 0.05, 3, 311) * 0.8 + fbm3(p.x * 0.6, 0, p.z * 0.6, 1, 312) * 0.25);
const WOOD = (p: Vector3): RGB => mix(rgb(0x2e4a26), rgb(0x46603a), fbm3(p.x * 0.08, 0, p.z * 0.08, 3, 313));
const WATER = (p: Vector3): RGB => mix(rgb(0x5a7c98), rgb(0x9ab4c8), fbm3(p.x * 0.02, 0, p.z * 0.03, 3, 501) * 0.7 + fbm3(p.x * 0.3, 0, p.z * 0.1, 2, 502) * 0.3);
const GRAVEL = (p: Vector3): RGB => mix(rgb(0xa89c86), rgb(0xc2b8a2), fbm3(p.x * 0.5, 0, p.z * 0.5, 2, 604));
const SAND = (p: Vector3): RGB => mix(rgb(0xd2c29a), rgb(0xe2d6b2), fbm3(p.x * 0.5, 0, p.z * 0.5, 2, 605));
/** By area kind (see the file's `format`): paint and height. */
const GROUNDS: Array<[(p: Vector3) => RGB, number]> = [[GRASS, LAYER.grass], [WOOD, LAYER.wood], [WATER, LAYER.water], [PAVING, LAYER.paved], [ASPHALT, LAYER.asphalt], [SAND, LAYER.sand]];
/** By road kind (see the file's `format`: a road, a pedestrian street, a path): paint and height. */
const ROAD_PAINT = [ASPHALT, PAVING, GRAVEL];
const ROAD_Y = [LAYER.road, LAYER.pedestrian, LAYER.path];

/** The ground's base where nothing else is mapped: paved in the city, else grass. */
export const streetBase = (file: StreetFile): ((p: Vector3) => RGB) => (file.urban ? PAVING : GRASS);

interface StreetRoad {
  kind: number;
  width: number;
  /** Its name's index in the file's `names`, or -1. */
  name: number;
  line: Vector2[];
  /** A strip along each piece of it, x then z, wound to face up, reaching past each inner end by half the width so a bend has no gap. */
  strips: Vector2[][];
}

/** A file's roads, pedestrian streets and paths, as `at` lays them. */
function streetRoads(file: StreetFile, at: Laid): StreetRoad[] {
  return file.roads.map((road) => {
    const width = road[1] / 10;
    const line = points(road, 3, (road.length - 3) / 2, at);
    return { kind: road[0], width, name: road[2], line, strips: strips(line, width) };
  });
}

/** A strip `width` wide along each piece of `line`, x then z, wound to face up, reaching past each inner end by half the width so a bend has no gap. */
function strips(line: Vector2[], width: number): Vector2[][] {
  const w = width / 2;
  const out: Vector2[][] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const a = line[i], b = line[i + 1];
    const d = b.clone().sub(a);
    const len = d.length();
    if (len < 0.01) continue;
    d.divideScalar(len);
    const ext = i + 2 < line.length ? w : 0;
    const pre = i > 0 ? w : 0;
    const [ax, az] = [a.x - d.x * pre, a.y - d.y * pre];
    const [bx, bz] = [b.x + d.x * ext, b.y + d.y * ext];
    const [nx, nz] = [-d.y * w, d.x * w];
    const p = [new Vector2(ax + nx, az + nz), new Vector2(bx + nx, bz + nz), new Vector2(bx - nx, bz - nz), new Vector2(ax - nx, az - nz)];
    const up = (p[1].y - p[0].y) * (p[2].x - p[0].x) - (p[1].x - p[0].x) * (p[2].y - p[0].y) >= 0;
    out.push(up ? p : [p[3], p[2], p[1], p[0]]);
  }
  return out;
}

/** The way across `line` at its `i`th point, a unit vector: square to the pieces either side of it, on average. */
function normalAt(line: Vector2[], i: number): Vector2 {
  const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
  const d = b.clone().sub(a).normalize();
  return new Vector2(-d.y, d.x);
}

/** A tree where OSM has one: a pine now and then out of town, else a broad crown, at ground level `G`. */
function streetTree(s: Section, t: Vector2, G: number, urban: boolean, r: (salt: number) => number, shapes: TreeShapes): void {
  const m = new Matrix4();
  s.lit.geometry(shapes.trunk, m.makeTranslation(t.x, G + 1.2, t.y), rgb(0x4e3e30));
  if (!urban && r(73) < 0.3) s.lit.geometry(shapes.pine, m.makeTranslation(t.x, G + 5.4, t.y), mix(rgb(0x1f4028), rgb(0x345a34), r(74)));
  else s.lit.geometry(shapes.crown, m.makeScale(1, 1.15, 1).setPosition(t.x, G + 4.8, t.y), mix(rgb(0x4a7a30), rgb(0x86a846), r(74)));
}

interface TreeShapes { trunk: CylinderGeometry; crown: SphereGeometry; pine: ConeGeometry }
const treeShapes = (): TreeShapes => ({ trunk: new CylinderGeometry(0.18, 0.26, 2.8, 5), crown: new SphereGeometry(2.4, 7, 5), pine: new ConeGeometry(2.1, 7.5, 7) });
const disposeTrees = (t: TreeShapes) => { t.trunk.dispose(); t.crown.dispose(); t.pine.dispose(); };

/**
 * The ground of an open-air station's street file under the open sky beside its tracks: its parks, woods, water and
 * squares, its roads and paths, and its trees, laid as the buildings along the tracks are (`streetOrigin`), within
 * `keep` and out of each of `holes` (the track bed, the squares the stairs come up on), on a base at `y` that the
 * caller lays (`streetBase`). Nothing of it can be walked on, so it has no colliders.
 */
export function openStreetGround(s: Section, file: StreetFile, cx: number, keep: Rect, holes: readonly Rect[], y: number, roof: YardRoof = {}): void {
  if (s.dry) return;
  // As `streetOrigin` lays a file without an entrance.
  const laid: Laid = { ox: cx, oz: 0, turn: 0 };
  const tri = (a: Vector2, b: Vector2, c: Vector2, h: number, paint: Paint) => {
    let pieces = [clipTo([a, b, c].map((v) => new Vector3(v.x, h, v.y)), keep)].filter((p) => p.length >= 3);
    for (const hole of holes) pieces = pieces.flatMap((p) => (hits(hole, ...extent(p)) ? cutOut(p, hole) : [p]));
    for (const p of pieces) for (let i = 1; i + 1 < p.length; i++) s.lit.tri(p[0], p[i], p[i + 1], paint);
  };
  // The street level a base at `y` lies under, as round a square.
  const G = y - LAYER.base;
  for (const area of file.areas) {
    const [paint, dy] = GROUNDS[area[0]] ?? GROUNDS[0];
    const [outer, ...inner] = areaRings(area, laid);
    if (outer.length < 3) continue;
    const all = [...outer, ...inner.flat()];
    for (const [i, j, k] of ShapeUtils.triangulateShape(outer, inner)) {
      const [a, b, c] = [all[i], all[j], all[k]];
      if ((b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) >= 0) tri(a, b, c, G + dy, paint);
      else tri(a, c, b, G + dy, paint);
    }
  }
  for (const { kind, strips } of streetRoads(file, laid)) {
    for (const [a, b, c, d] of strips) {
      tri(a, b, c, G + ROAD_Y[kind], ROAD_PAINT[kind]);
      tri(a, c, d, G + ROAD_Y[kind], ROAD_PAINT[kind]);
    }
  }
  // The yard's tracks: a bed of ballast, and the two rails on it.
  for (const rail of file.rails ?? []) {
    const line = points(rail, 0, rail.length / 2, laid);
    for (const [w, off, dy, paint] of [[1.6, 0, LAYER.ballast, PAINT.ballast], [0.04, -0.75, LAYER.rail, RAIL], [0.04, 0.75, LAYER.rail, RAIL]] as const) {
      for (const [a, b, c, d] of strips(line.map((v, i) => v.clone().add(normalAt(line, i).multiplyScalar(off))), w)) {
        tri(a, b, c, G + dy, paint);
        tri(a, c, d, G + dy, paint);
      }
    }
  }
  // The yard's platforms beyond the track bed (`holes[0]`), as high as the game's, under a flat roof on posts down
  // their middle: cut off either side of a square the stairs come up on (the rest of `holes`), which they would cover.
  const [bed, ...squares] = holes;
  for (const outline of file.platforms ?? []) {
    const ring = points(outline, 0, outline.length / 2, laid).map((v) => new Vector3(v.x, 0, v.y));
    for (const side of [-1, 1]) {
      let pieces = [clip(clipTo(ring, { ...keep, z0: -Infinity, z1: Infinity }), (v) => side * v.z - (side > 0 ? bed.z1 : -bed.z0) - 0.5)];
      for (const q of squares) {
        pieces = pieces.flatMap((p) => (p.length >= 3 && hits(grown(q, 2), ...extent(p))
          ? [clip(p, (v) => q.x0 - 2 - v.x), clip(p, (v) => v.x - q.x1 - 2)]
          : [p]));
      }
      for (const piece of pieces) if (piece.length >= 3) yardPlatform(s, piece, y, roof);
    }
  }
  const shapes = treeShapes();
  for (const [k, t] of points(file.trees, 0, file.trees.length / 2, laid).entries()) {
    if (!within(keep, t.x, t.y) || holes.some((q) => within(q, t.x, t.y, 2.5))) continue;
    streetTree(s, t, y, file.urban, (salt) => hash01(Math.round(cx) * 7919 + k, salt), shapes);
  }
  disposeTrees(shapes);
}

const PLATFORM_EDGE = rgb(0x8a8a86);
const PLATFORM_TOP = (p: Vector3): RGB => mix(rgb(0x8c8c88), rgb(0xa2a29c), fbm3(p.x * 0.5, 0, p.z * 0.5, 2, 606));
/** A yard platform's roof: its height over the platform, and how far in from the platform's edges it stops. */
const YARD_ROOF = { height: 3.6, inset: 0.6, post: 12 };

/** A platform of a station's yard, its outline `ring` (x, z) on ground at `y`: a slab up to the game's platform height, and a roof over it. */
function yardPlatform(s: Section, ring: Vector3[], y: number, roof: YardRoof): void {
  const top = PLATFORM_Y;
  const contour = ring.map((v) => new Vector2(v.x, v.z));
  if (Math.abs(ShapeUtils.area(contour)) < 8) return;
  // Wound counterclockwise seen from above, so the walls face out.
  const ccw = ShapeUtils.area(contour) < 0 ? contour : [...contour].reverse();
  for (let i = 0; i < ccw.length; i++) {
    const p = ccw[i], q = ccw[(i + 1) % ccw.length];
    if (p.distanceTo(q) < 0.05) continue;
    s.lit.quad(new Vector3(p.x, y, p.y), new Vector3(q.x, y, q.y), new Vector3(q.x, top, q.y), new Vector3(p.x, top, p.y), PLATFORM_EDGE);
  }
  for (const [i, j, k] of ShapeUtils.triangulateShape(ccw, [])) {
    const [a, b, c] = [ccw[i], ccw[j], ccw[k]].map((v) => new Vector3(v.x, top, v.y));
    if ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) >= 0) s.lit.tri(a, b, c, PLATFORM_TOP);
    else s.lit.tri(a, c, b, PLATFORM_TOP);
  }
  // The roof over the platform's middle, along x, where it is wide enough to stand under: posts every so often.
  const xs = ccw.map((v) => v.x), zs = ccw.map((v) => v.y);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  if (z1 - z0 < 3 || x1 - x0 < 10) return;
  const [ra, rb, za, zb] = [x0 + 2, x1 - 2, z0 + YARD_ROOF.inset, z1 - YARD_ROOF.inset];
  const yr = top + YARD_ROOF.height;
  s.lit.box({ x: ra, y: yr, z: za }, { x: rb, y: yr + 0.25, z: zb }, rgb(roof.eaves ?? 0x2a2e32), ['ny']);
  // Its underside, facing down.
  s.lit.quad(new Vector3(ra, yr, za), new Vector3(rb, yr, za), new Vector3(rb, yr, zb), new Vector3(ra, yr, zb), rgb(roof.under ?? 0xb8bcbe));
  const zm = (z0 + z1) / 2;
  for (let x = ra + 4; x < rb - 2; x += YARD_ROOF.post) s.lit.box({ x: x - 0.12, y: top, z: zm - 0.12 }, { x: x + 0.12, y: yr, z: zm + 0.12 }, rgb(roof.posts ?? 0x2a2e32), ['py', 'ny']);
}

/** The part of a flat convex polygon within `r`. */
function clipTo(poly: Vector3[], r: Rect): Vector3[] {
  return clip(clip(clip(clip(poly, (v) => v.x - r.x0), (v) => r.x1 - v.x), (v) => v.z - r.z0), (v) => r.z1 - v.z);
}

const extent = (p: Vector3[]): [number, number, number, number] => [Math.min(...p.map((v) => v.x)), Math.max(...p.map((v) => v.x)), Math.min(...p.map((v) => v.z)), Math.max(...p.map((v) => v.z))];
/** Inner city plaster, as on the square's own houses; the suburbs' blocks of flats; villas. */
const PLASTER = [0xe0bf6a, 0xebdcbc, 0xd08a4a, 0xd9a090, 0xc6bfae, 0xe6cf98, 0xb86a4a, 0xd8d0bc];
const FLATS = [0xe8dcc0, 0xc86a4a, 0xf0e2a8, 0xe6e6e0, 0xb8c4c8, 0xd8c8a8, 0xb86a4a];
const HOUSES = [0x9a3a2c, 0xe0c886, 0xeeeae2, 0xc9d0d2, 0xd8b890, 0x8e3428];
const TIN = rgb(0x5c6064);
const PITCHED_ROOFS = [0x5a2e26, 0x3a3634, 0x6e3a2c, 0x2e3236];
const WINDOW_LIGHT = [0xffd89a, 0xfff0c8, 0xffc574, 0xf4e6d0];
/** Each facade texture's tile, and where the glass sits in it, in meters (see `oldFacadeTexture`, `facadeTexture`). */
const GLASS = { old: { tile: 3.2, u0: 1.05, u1: 2.15, v0: 0.75, v1: 2.65 }, flats: { tile: 3, u0: 0.66, u1: 2.34, v0: 0.84, v1: 2.25 } };
/** A stone ground floor with shop windows, in the city. */
const PLINTH_H = 3.8;
const LAMP = rgb(0xffe2b0);
const RAIL = rgb(0x6e6a66);

/** Where a file's map is laid: its origin in world x and z, turned by `turn` about it. */
interface Laid { ox: number; oz: number; turn: number }

/** Unpacks a list of points (decimeters, each from the one before) from `k` on, `n` of them, into world meters as `at` lays them. */
function points(list: ReadonlyArray<number | null>, k: number, n: number, at: Laid): Vector2[] {
  const out: Vector2[] = [];
  const c = Math.cos(at.turn), s = Math.sin(at.turn);
  let x = 0, z = 0;
  for (let i = 0; i < n; i++) {
    x += list[k + 2 * i] as number;
    z += list[k + 2 * i + 1] as number;
    out.push(new Vector2(at.ox + (c * x - s * z) / 10, at.oz + (s * x + c * z) / 10));
  }
  return out;
}

/** An area's rings (see the file's `format`), the outer one first, as `at` lays them. */
function areaRings(area: ReadonlyArray<number>, at: Laid): Vector2[][] {
  const rings: Vector2[][] = [];
  for (let k = 1; k < area.length;) {
    const n = area[k];
    rings.push(points(area, k + 1, n, at));
    k += 1 + 2 * n;
  }
  return rings;
}

const hits = (r: Rect, x0: number, x1: number, z0: number, z1: number) => x1 > r.x0 && x0 < r.x1 && z1 > r.z0 && z0 < r.z1;
const within = (r: Rect, x: number, z: number, margin = 0) => x > r.x0 - margin && x < r.x1 + margin && z > r.z0 - margin && z < r.z1 + margin;

/** Turns tried for the map round an entrance; the way ahead of the stairs, and what a house in it costs a turn for each 2 m square it covers. */
const TURNS = 72;
const AHEAD = { len: 14, halfW: 4, weight: 200 };

/**
 * Where the file's map goes. In the open as the buildings along the tracks lie, round the station's middle at `cx`.
 * Underground its entrance lies at the top of the stairs (`frame.stairs`, world x at z = 0): the one furthest out for
 * the hall furthest out that way, the next for the next (`rank`), where there is one. The map is turned
 * about it so the stairs come up where the real ones could: on the square the map leaves most room for, clear of
 * houses and water, with open ground ahead. Under the streets the stairs' own heading is not the tracks', and the
 * city seen from the top of them does not show which way the tracks run.
 */
export function streetOrigin(file: StreetFile, cx: number, frame: StreetFrame, rank = 0): Laid {
  if (!file.entrance) return { ox: cx, oz: 0, turn: 0 };
  const entrance = (rank > 0 && file.entrances?.[rank - 1]) || file.entrance;
  const [ex, ez] = outside(file, entrance[0] / 10, entrance[1] / 10);
  const turn = bestTurn(file, frame, ex, ez);
  const c = Math.cos(turn), s = Math.sin(turn);
  return { ox: frame.stairs - (c * ex - s * ez), oz: -(s * ex + c * ez), turn };
}

/**
 * Where the stairs come up, for an entrance at `ex`, `ez` (meters in the file): there, or where it lies in a house (a
 * way in through its door), the nearest ground outside it, a little out from the wall.
 */
function outside(file: StreetFile, ex: number, ez: number): [number, number] {
  const origin = { ox: 0, oz: 0, turn: 0 };
  const houses = file.buildings.map((bd) => points(bd, 3, (bd.length - 3) / 2, origin)).filter((ring) => ring.some((p) => Math.hypot(p.x - ex, p.y - ez) < 120));
  const inHouse = (x: number, z: number) => houses.some((ring) => insideRing(ring, x, z));
  if (!inHouse(ex, ez)) return [ex, ez];
  for (let d = 1; d <= 60; d += 1) {
    for (let k = 0; k < 32; k++) {
      const [x, z] = [ex + d * Math.cos((k * Math.PI) / 16), ez + d * Math.sin((k * Math.PI) / 16)];
      if (inHouse(x, z)) continue;
      // Out from the wall, clear of the next house too.
      const [fx, fz] = [ex + (d + 2) * Math.cos((k * Math.PI) / 16), ez + (d + 2) * Math.sin((k * Math.PI) / 16)];
      if (!inHouse(fx, fz)) return [fx, fz];
    }
  }
  return [ex, ez];
}

/**
 * The turn of the map about its entrance (`ex`, `ez`, meters in the file) that costs the city least: every square
 * metre of house the square takes away (a house that comes within a metre of it is left out whole, see
 * `streetOsmSteps`), much more for each house left standing in the way just ahead of the stairs, and water under the
 * square or ahead. Of turns that do as well, the least.
 */
function bestTurn(file: StreetFile, frame: StreetFrame, ex: number, ez: number): number {
  const origin = { ox: 0, oz: 0, turn: 0 };
  // Each as meters from the entrance.
  const local = (ring: Vector2[]) => ring.map((p) => new Vector2(p.x - ex, p.y - ez));
  const near = (ring: Vector2[]) => ring.some((p) => Math.hypot(p.x, p.y) < 90);
  const houses = file.buildings.map((bd) => local(points(bd, 3, (bd.length - 3) / 2, origin))).filter(near).map((ring) => ({ ring, area: Math.abs(ShapeUtils.area(ring)) }));
  // Water with its islands: each area's rings, the outer one first.
  const water = file.areas.filter((a) => a[0] === 2).map((a) => areaRings(a, origin).map(local)).filter((rings) => near(rings[0]));
  const wetAt = (x: number, z: number) => water.some(([outer, ...holes]) => insideRing(outer, x, z) && !holes.some((h) => insideRing(h, x, z)));
  if (!houses.length && !water.length) return 0;
  // The square and the way ahead of the stairs, as world x and z less the top of the stairs.
  const { square: q, stairs, X } = frame;
  const sq = { x0: q.x0 - stairs - 1, x1: q.x1 - stairs + 1, z0: q.z0 - 1, z1: q.z1 + 1 };
  const [a0, a1] = [X(STREET.square.a1) - stairs, X(STREET.square.a1 + AHEAD.len) - stairs];
  const ahead: Array<[number, number]> = [];
  for (let x = Math.min(a0, a1); x <= Math.max(a0, a1); x += 2) for (let z = -AHEAD.halfW; z <= AHEAD.halfW; z += 2) ahead.push([x, z]);
  const wet: Array<[number, number]> = [...ahead];
  for (let x = sq.x0; x <= sq.x1; x += 3) for (let z = sq.z0; z <= sq.z1; z += 3) wet.push([x, z]);
  let best = 0, bestCost = Infinity;
  for (let i = 0; i < TURNS; i++) {
    // Nearest the tracks' own heading first, so a tie keeps the least turn.
    const turn = (Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 2 * Math.PI) / TURNS;
    const c = Math.cos(turn), s = Math.sin(turn);
    let cost = 0;
    for (const { ring, area } of houses) {
      let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
      const laid = ring.map((p) => {
        const v = new Vector2(c * p.x - s * p.y, s * p.x + c * p.y);
        [x0, x1, z0, z1] = [Math.min(x0, v.x), Math.max(x1, v.x), Math.min(z0, v.y), Math.max(z1, v.y)];
        return v;
      });
      if (x1 > sq.x0 && x0 < sq.x1 && z1 > sq.z0 && z0 < sq.z1 && reaches(laid, sq)) cost += area;
      else for (const [x, z] of ahead) if (x > x0 && x < x1 && z > z0 && z < z1 && insideRing(laid, x, z)) cost += AHEAD.weight;
      if (cost >= bestCost) break;
    }
    // Back from the world into the file for the water: turned the other way.
    for (const [wx, wz] of cost < bestCost ? wet : []) if (wetAt(c * wx + s * wz, -s * wx + c * wz)) cost += AHEAD.weight;
    if (cost < bestCost) { bestCost = cost; best = turn; }
  }
  return best;
}

const grown = (r: Rect, by: number): Rect => ({ x0: r.x0 - by, x1: r.x1 + by, z0: r.z0 - by, z1: r.z1 + by });

/** Does a house's outline reach into the rectangle: a corner of either within the other, or a wall across it? */
export function reaches(ring: Vector2[], r: Rect): boolean {
  if (ring.some((p) => p.x > r.x0 && p.x < r.x1 && p.y > r.z0 && p.y < r.z1)) return true;
  if (insideRing(ring, r.x0, r.z0) || insideRing(ring, r.x1, r.z0) || insideRing(ring, r.x1, r.z1) || insideRing(ring, r.x0, r.z1)) return true;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    // Liang-Barsky: the part of the wall within the rectangle's x and z at once.
    const [dx, dz] = [b.x - a.x, b.y - a.y];
    let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, a.x - r.x0], [dx, r.x1 - a.x], [-dz, a.y - r.z0], [dz, r.z1 - a.y]]) {
      if (p === 0) { if (q < 0) t1 = -1; continue; }
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
    }
    if (t0 < t1) return true;
  }
  return false;
}

export function insideRing(ring: Vector2[], x: number, z: number): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if ((a.y > z) !== (b.y > z) && x < ((b.x - a.x) * (z - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/**
 * The real city round a street, into `s`, with colliders for the walls one can walk up to in `physics`: in steps, the
 * ground, the roads and every so many buildings each a step of their own, so a street built on the way costs a little
 * each frame.
 */
export function* streetOsmSteps(s: Section, physics: Physics, file: StreetFile, at: StreetPlace): Generator<void, StreetOsm> {
  const { y: G, ox, oz, square: SQ, walk } = at;
  const laid: Laid = at;
  // No ground under the square, nor through the hall's own building beside it out of a door (`clear`).
  const hole = at.clear.reduce((u, q) => ({ x0: Math.min(u.x0, q.x0), x1: Math.max(u.x1, q.x1), z0: Math.min(u.z0, q.z0), z1: Math.max(u.z1, q.z1) }), SQ);
  const cx = (SQ.x0 + SQ.x1) / 2, cz = (SQ.z0 + SQ.z1) / 2;
  const colliders: StaticCollider[] = [];
  let handedOff = false;
  try {
  const r = (k: number, salt: number) => hash01(at.seed * 7919 + k, salt);

  // The base, out to the fog, round the square.
  const base = file.urban ? PAVING : GRASS;
  const [X0, X1, Z0, Z1] = [cx - GROUND_REACH, cx + GROUND_REACH, cz - GROUND_REACH, cz + GROUND_REACH];
  const flat = (b: MeshBuilder, x0: number, x1: number, z0: number, z1: number, y: number, paint: (p: Vector3) => RGB, cell: number) => {
    if (x1 - x0 < 0.01 || z1 - z0 < 0.01) return;
    b.gridQuad(new Vector3(x0, y, z0), new Vector3(x0, y, z1), new Vector3(x1, y, z1), new Vector3(x1, y, z0), paint, cell);
  };
  const yb = G + LAYER.base;
  flat(s.lit, X0, X1, Z0, hole.z0, yb, base, 12);
  flat(s.lit, X0, X1, hole.z1, Z1, yb, base, 12);
  flat(s.lit, X0, hole.x0, hole.z0, hole.z1, yb, base, 12);
  flat(s.lit, hole.x1, X1, hole.z0, hole.z1, yb, base, 12);

  /**
   * A triangle of the ground, less what lies under the square (`hole`): hidden under its paving, but in plain view down
   * the well of its stairs, or across the hall out of a door.
   */
  const groundTri = (a: Vector3, b: Vector3, c: Vector3, paint: (p: Vector3) => RGB) => {
    if (!hits(hole, Math.min(a.x, b.x, c.x), Math.max(a.x, b.x, c.x), Math.min(a.z, b.z, c.z), Math.max(a.z, b.z, c.z))) {
      s.lit.tri(a, b, c, paint);
      return;
    }
    for (const piece of cutOut([a, b, c], hole)) for (let i = 1; i + 1 < piece.length; i++) s.lit.tri(piece[0], piece[i], piece[i + 1], paint);
  };
  /** A flat quad of the ground split into cells no larger than `cell`, as `gridQuad` lays it, less what lies under the square. */
  const groundQuad = (p: Vector3[], paint: (p: Vector3) => RGB, cell: number) => {
    const xs = p.map((v) => v.x), zs = p.map((v) => v.z);
    if (!hits(hole, Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs))) {
      s.lit.gridQuad(p[0], p[1], p[2], p[3], paint, cell);
      return;
    }
    const nu = Math.max(1, Math.ceil(p[0].distanceTo(p[1]) / cell));
    const nv = Math.max(1, Math.ceil(p[0].distanceTo(p[3]) / cell));
    const at = (u: number, v: number) => p[0].clone().lerp(p[1], u).lerp(p[3].clone().lerp(p[2], u), v);
    for (let i = 0; i < nu; i++) {
      for (let j = 0; j < nv; j++) {
        const [c0, c1, c2, c3] = [at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)];
        groundTri(c0, c1, c2, paint);
        groundTri(c0, c2, c3, paint);
      }
    }
  };

  /** A flat polygon (outer ring, then holes) facing up at `y`, less what lies under the square (`hole`). */
  const polygon = (rings: Vector2[][], y: number, paint: (p: Vector3) => RGB) => {
    const [outer, ...holes] = rings;
    if (outer.length < 3) return;
    const all = [...outer, ...holes.flat()];
    for (const [i, j, k] of ShapeUtils.triangulateShape(outer, holes)) {
      const a = new Vector3(all[i].x, y, all[i].y), b = new Vector3(all[j].x, y, all[j].y), c = new Vector3(all[k].x, y, all[k].y);
      if ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) >= 0) groundTri(a, b, c, paint);
      else groundTri(a, c, b, paint);
    }
  };

  yield;
  // Parks, woods, water and squares.
  for (const area of file.areas) {
    const [paint, dy] = GROUNDS[area[0]] ?? GROUNDS[0];
    polygon(areaRings(area, laid), G + dy, paint);
  }

  yield;
  // Roads, pedestrian streets and paths: a strip along each, overlapping at the bends.
  const roads = streetRoads(file, laid);
  for (const { kind, strips } of roads) {
    const y = G + ROAD_Y[kind];
    for (const strip of strips) {
      const p = strip.map((v) => new Vector3(v.x, y, v.y));
      const mid = strip[0].clone().add(strip[2]).multiplyScalar(0.5);
      groundQuad(p, ROAD_PAINT[kind], within(walk, mid.x, mid.y, 40) ? 4 : 30);
    }
  }

  // Buildings: walls with the facade's storeys running round from the first corner, a stone ground floor in the city,
  // flat tin roofs or pitched ones over houses, and colliders on the walls within reach.
  const texture = file.urban ? oldFacadeTexture() : facadeTexture();
  const glass = file.urban ? GLASS.old : GLASS.flats;
  const facade = s.artLayer(texture);
  const lit = s.dry ? null : new MeshBuilder();
  const walls: Array<{ a: Vector2; b: Vector2; n: Vector2 }> = [];
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3();
  const up = (p: Vector3, q: Vector3, t: Vector3, paint: RGB) => {
    if ((q.z - p.z) * (t.x - p.x) - (q.x - p.x) * (t.z - p.z) >= 0) s.lit.tri(p, q, t, paint);
    else s.lit.tri(p, t, q, paint);
  };
  yield;
  for (const [k, bd] of file.buildings.entries()) {
    if (k % 40 === 39) yield;
    let ring = points(bd, 3, (bd.length - 3) / 2, laid);
    // Outside in: walls face out when the ring runs counterclockwise seen from above (the shoelace sum in x, z negative).
    let sum = 0;
    for (let i = 0; i < ring.length; i++) sum += ring[i].x * ring[(i + 1) % ring.length].y - ring[(i + 1) % ring.length].x * ring[i].y;
    if (sum > 0) ring.reverse();
    if (at.inflate) ring = inflated(ring, at.inflate);
    const xs = ring.map((p) => p.x), zs = ring.map((p) => p.y);
    const [bx0, bx1, bz0, bz1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    if ([SQ, ...at.clear].some((q) => reaches(ring, grown(q, 1)))) continue;
    const height = (bd[0] as number) / 10;
    const pitched = bd[2] === 1 && ring.length === 4;
    const kind = pitched ? HOUSES : file.urban ? PLASTER : FLATS;
    const colour = rgb((bd[1] as number | null) ?? kind[Math.floor(r(k, 71) * kind.length)]);
    const roof = pitched ? pitchedRoof(ring, height, G) : null;
    const top = G + (roof ? roof.eaves : height);
    const plinth = file.urban && height > 6 ? G + PLINTH_H : G - 0.5;
    const near = Math.hypot((bx0 + bx1) / 2 - cx, (bz0 + bz1) / 2 - cz) < 160;
    let u = 0;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i], q = ring[(i + 1) % ring.length];
      const len = p.distanceTo(q);
      if (len < 0.05) continue;
      const n = new Vector2(-(q.y - p.y) / len, (q.x - p.x) / len);
      walls.push({ a: p, b: q, n });
      if (plinth > G) {
        a.set(p.x, G - 0.5, p.y); b.set(q.x, G - 0.5, q.y); c.set(q.x, plinth, q.y); d.set(p.x, plinth, p.y);
        s.lit.tri(a, b, c, PLINTH);
        s.lit.tri(a, c, d, PLINTH);
        // Shop windows and doors along the ground floor, lit from inside.
        for (let v = 1.2, m = 0; v + 2.6 < len - 0.8; v += 4, m++) {
          const door = hash01(k * 17 + i * 5 + m, 610) < 0.3;
          const paint = door ? rgb(0x3a2e26) : hash01(k * 17 + i * 5 + m, 611) < 0.8 ? rgb(0xf2d9a6) : rgb(0x2c3036);
          const [y0, y1] = door ? [G, G + 2.5] : [G + 0.6, G + 3.1];
          const f = (t: number, y: number) => new Vector3(p.x + ((q.x - p.x) * t) / len + n.x * 0.04, y, p.y + ((q.y - p.y) * t) / len + n.y * 0.04);
          s.unlit.quad(f(v, y0), f(v + 2.6, y0), f(v + 2.6, y1), f(v, y1), paint);
        }
      }
      a.set(p.x, plinth, p.y); b.set(q.x, plinth, q.y); c.set(q.x, top, q.y); d.set(p.x, top, p.y);
      facade.tri(a, b, c, colour, { uvs: [[u, plinth], [u + len, plinth], [u + len, top]] });
      facade.tri(a, c, d, colour, { uvs: [[u, plinth], [u + len, top], [u, top]] });
      // After dark some windows are lit, on a mesh the weather fades in: the glass of the facade's own tiles.
      if (lit && near) {
        for (let t = Math.ceil((u - glass.u0) / glass.tile); t * glass.tile + glass.u1 <= u + len; t++) {
          for (let row = Math.ceil((Math.max(plinth, G + 0.5) - glass.v0) / glass.tile); row * glass.tile + glass.v1 <= top - 0.3; row++) {
            const h = k * 997 + t * 31 + row;
            if (hash01(h, 630) > 0.3) continue;
            const paint = rgb(WINDOW_LIGHT[Math.floor(hash01(h, 631) * WINDOW_LIGHT.length)]);
            const [s0, s1] = [t * glass.tile + glass.u0 - u, t * glass.tile + glass.u1 - u];
            const [y0, y1] = [row * glass.tile + glass.v0, row * glass.tile + glass.v1];
            const f = (w: number, y: number) => new Vector3(p.x + ((q.x - p.x) * w) / len + n.x * 0.05 - ox, y, p.y + ((q.y - p.y) * w) / len + n.y * 0.05 - oz);
            lit.quad(f(s0, y0), f(s1, y0), f(s1, y1), f(s0, y1), paint);
          }
        }
      }
      u += len;
      // A wall one can walk up to stops one.
      if (within(walk, p.x, p.y, 4) || within(walk, q.x, q.y, 4)) {
        colliders.push(physics.turnedBox({ x: (p.x + q.x) / 2, y: G + 3, z: (p.y + q.y) / 2 }, { x: len / 2, y: 3.5, z: 0.25 }, Math.atan2(-(q.y - p.y), q.x - p.x)));
      }
    }
    if (roof) {
      const tiles = rgb(PITCHED_ROOFS[Math.floor(r(k, 72) * PITCHED_ROOFS.length)]);
      const [p0, p1, p2, p3] = roof.corners;
      const [r0, r1] = roof.ridge;
      up(p0, p1, r1, tiles);
      up(p0, r1, r0, tiles);
      up(p2, p3, r0, tiles);
      up(p2, r0, r1, tiles);
      s.lit.tri(p1, p2, r1, colour);
      s.lit.tri(p3, p0, r0, colour);
      continue;
    }
    const all = ring.map((p) => new Vector3(p.x, top, p.y));
    for (const [i, j, l] of ShapeUtils.triangulateShape(ring, [])) up(all[i], all[j], all[l], file.urban ? TIN : rgb(0x3a3634));
  }
  yield;

  // Trees where OSM has them, clear of the square.
  const shapes = treeShapes();
  for (const [k, t] of points(file.trees, 0, file.trees.length / 2, laid).entries()) {
    if ([SQ, ...at.clear].some((q) => within(q, t.x, t.y, 1))) continue;
    streetTree(s, t, G, file.urban, (salt) => r(k, salt), shapes);
  }
  disposeTrees(shapes);

  // Street lamps along the roads one can walk to, every 28 m, on alternate sides.
  let lamps = 0;
  for (const { kind, width, line } of roads) {
    if (kind === 2) continue;
    let carry = 14;
    for (let i = 0; i + 1 < line.length && lamps < 24; i++) {
      const a0 = line[i], a1 = line[i + 1];
      const len = a0.distanceTo(a1);
      for (let t = carry; t < len && lamps < 24; t += 28) {
        const dir = a1.clone().sub(a0).divideScalar(len);
        const side = (lamps % 2) * 2 - 1;
        const x = a0.x + dir.x * t - dir.y * side * (width / 2 + 0.8);
        const z = a0.y + dir.y * t + dir.x * side * (width / 2 + 0.8);
        if (!within(walk, x, z) || [SQ, ...at.clear].some((q) => within(q, x, z, 1))) continue;
        s.lit.box({ x: x - 0.07, y: G, z: z - 0.07 }, { x: x + 0.07, y: G + 5.4, z: z + 0.07 }, rgb(0x2e3238));
        s.unlit.box({ x: x - 0.25, y: G + 5.1, z: z - 0.18 }, { x: x + 0.25, y: G + 5.3, z: z + 0.18 }, LAMP);
        s.light(x, G + 5, z, rgb(0xffdca8), 1.1, 13);
        colliders.push(physics.box({ x: x - 0.12, y: G, z: z - 0.12 }, { x: x + 0.12, y: G + 3, z: z + 0.12 }));
        lamps++;
      }
      carry = Math.max(0, carry - len);
    }
  }

  // The streets' names, in white on blue, on the nearest house at each corner of the square's neighbourhood.
  if (!s.dry) streetSigns(s, roads, walls, file.names, cx, cz, G);

  let windows: Mesh | null = null;
  if (lit && lit.vertexCount) {
    const geo = lit.build();
    geo.deleteAttribute('normal');
    windows = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide, forceSinglePass: true }));
    windows.position.set(ox, 0, oz);
    s.extras.add(windows);
  }
  handedOff = true;
  return { colliders, windows };
  } finally {
    if (!handedOff) for (const c of colliders) physics.remove(c);
  }
}

/** A sign with each street's name within reach: on the wall of a house along it, or else on a post by the kerb. */
function streetSigns(s: Section, roads: Array<{ kind: number; width: number; name: number; line: Vector2[] }>, walls: Array<{ a: Vector2; b: Vector2; n: Vector2 }>, names: string[], cx: number, cz: number, G: number): void {
  const centre = new Vector2(cx, cz);
  const best = new Map<number, { p: Vector2; d: Vector2; width: number; dist: number }>();
  for (const road of roads) {
    if (road.name < 0) continue;
    for (let i = 0; i + 1 < road.line.length; i++) {
      const a = road.line[i], b = road.line[i + 1];
      const ab = b.clone().sub(a);
      const len = ab.length();
      if (len < 1) continue;
      const t = Math.max(0, Math.min(1, centre.clone().sub(a).dot(ab) / (len * len)));
      const p = a.clone().addScaledVector(ab, t);
      const dist = p.distanceTo(centre);
      const known = best.get(road.name);
      if (dist < 110 && (!known || dist < known.dist)) best.set(road.name, { p, d: ab.divideScalar(len), width: road.width, dist });
    }
  }
  for (const [name, { p, d, width }] of [...best].sort((x, y) => x[1].dist - y[1].dist).slice(0, 6)) {
    const sign = textSign(names[name], 512, 96, '#1d3f8c', '#ffffff');
    // The wall nearest the kerb that runs along the street.
    let wall: { at: Vector2; n: Vector2 } | null = null;
    let near = Infinity;
    for (const w of walls) {
      const ab = w.b.clone().sub(w.a);
      const len = ab.length();
      if (len < 3 || Math.abs(ab.dot(d)) / len < 0.9) continue;
      const t = Math.max(0.1, Math.min(0.9, p.clone().sub(w.a).dot(ab) / (len * len)));
      const at = w.a.clone().addScaledVector(ab, t);
      const off = at.distanceTo(p);
      // Facing the street, a pavement's width back from the kerb.
      if (off < width / 2 + 0.5 || off > width / 2 + 14 || w.n.dot(p.clone().sub(at)) <= 0) continue;
      if (off < near) { near = off; wall = { at, n: w.n }; }
    }
    if (wall) {
      place(s, sign, 2.2, 0.42, new Vector3(wall.at.x, G + 3.4, wall.at.y), new Vector3(wall.n.x, 0, wall.n.y));
      continue;
    }
    // No house there: a post at the kerb, the name on both faces across the street's line.
    const side = new Vector2(-d.y, d.x);
    const at = p.clone().addScaledVector(side, width / 2 + 1.2);
    s.lit.box({ x: at.x - 0.05, y: G, z: at.y - 0.05 }, { x: at.x + 0.05, y: G + 3.2, z: at.y + 0.05 }, rgb(0x5a6068));
    for (const f of [1, -1]) place(s, sign, 1.6, 0.3, new Vector3(at.x, G + 3, at.y), new Vector3(side.x * f, 0, side.y * f));
  }
}

/**
 * A flat convex polygon (in x and z) with the part within `r` cut away: up to four convex pieces round it, beside it
 * along x and then across z, each turning the way the polygon does.
 */
function cutOut(poly: Vector3[], r: Rect): Vector3[][] {
  const between = clip(clip(poly, (v) => v.x - r.x0), (v) => r.x1 - v.x);
  return [clip(poly, (v) => r.x0 - v.x), clip(poly, (v) => v.x - r.x1), clip(between, (v) => r.z0 - v.z), clip(between, (v) => v.z - r.z1)].filter((p) => p.length >= 3);
}

/** The part of a convex polygon where `side` is not negative. */
function clip(p: Vector3[], side: (v: Vector3) => number): Vector3[] {
  const out: Vector3[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[(i + p.length - 1) % p.length], b = p[i];
    const sa = side(a), sb = side(b);
    if ((sa >= 0) !== (sb >= 0)) out.push(a.clone().lerp(b, sa / (sa - sb)));
    if (sb >= 0) out.push(b);
  }
  return out;
}

/** A ring moved out by `by` at every corner (mitred, and never more than twice as far at a sharp one). */
function inflated(ring: Vector2[], by: number): Vector2[] {
  const n = ring.length;
  const normal = (p: Vector2, q: Vector2) => {
    const len = p.distanceTo(q) || 1;
    return new Vector2(-(q.y - p.y) / len, (q.x - p.x) / len);
  };
  return ring.map((p, i) => {
    const n0 = normal(ring[(i + n - 1) % n], p), n1 = normal(p, ring[(i + 1) % n]);
    // Along the bisector, as far as keeps both walls `by` out: `by` over the cosine of half the turn.
    const m = n0.clone().add(n1);
    const half = m.length() / 2;
    return half < 0.05 ? p.clone().addScaledVector(n1, by) : p.clone().addScaledVector(m.normalize(), Math.min(2 * by, by / half));
  });
}

/** A pitched roof over a four-cornered house, as over the ones along the tracks (see `osm.ts`), at street level `G`. */
function pitchedRoof(ring: Vector2[], height: number, G: number): { eaves: number; corners: Vector3[]; ridge: [Vector3, Vector3] } {
  const side = (i: number) => ring[i].distanceTo(ring[(i + 1) % 4]);
  const turn = side(0) + side(2) >= side(1) + side(3) ? 0 : 1;
  const short = Math.min(side(1 - turn), side(3 - turn));
  const rise = Math.min(3, 0.4 * short);
  const eaves = Math.max(2.4, height - rise);
  const corners = [0, 1, 2, 3].map((i) => new Vector3(ring[(i + turn) % 4].x, G + eaves, ring[(i + turn) % 4].y));
  const mid = (p: Vector3, q: Vector3) => new Vector3((p.x + q.x) / 2, G + eaves + rise, (p.z + q.z) / 2);
  return { eaves, corners, ridge: [mid(corners[3], corners[0]), mid(corners[1], corners[2])] };
}
