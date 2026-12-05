import { LINES } from '../landing/lines';
import { KYMLINGE_AFTER, STATION_SPACING } from '../game/layout';
import { Silverpilen } from '../game/silverpilen';
import { layout, MAP_REACH, ROUTE_STATIONS, services, type MapTrain } from '../landing/trains';
import { GEO, project, SHARED_DEPTH } from './geo';

/**
 * The whole network in two shapes at once: true geography (meters east and north of T-Centralen, depth below ground
 * and the height of the tracks above the sea) and the schematic SL map, flat. Everything the network view and the
 * long exposure draw is a point in both, blended by `morph` (0 geography, 1 schematic). Free of three.js.
 */

export interface NetPoint {
  east: number;
  north: number;
  /** Meters below ground (negative above). */
  depth: number;
  /** The tracks' height above the sea, in meters: the ground's less `depth` (0 on the schematic map). */
  y: number;
}

/** The ground's height above the sea at a point, in meters (see `terrain.ts`). */
export type Ground = (east: number, north: number) => number;
/** Ground at the sea's level everywhere: the network as it was drawn before it knew its hills. */
export const FLAT: Ground = () => 0;
/** Rock or soil kept over a tunnel between two stations underground, in meters, where the ground dips between them. */
const COVER = 8;

/** How wide the schematic map is spread, in meters, so it covers about the same ground as the real city. */
const SCHEMATIC = 24_000;
/** The schematic map's T-Centralen, which lies at the origin like the real one. */
const CENTER = LINES[0].stations[1].map;
/** Meters per station step beyond a line's end, into the turnback. */
const REACH_STEP = 450;
/** Half the distance between the two tracks' trains, in meters. */
export const TRACK_SIDE = 22;

export interface NetStation {
  name: string;
  /** Every line calling here, by index into `LINES`. */
  lines: number[];
  geo: NetPoint;
  schematic: NetPoint;
}

export function depthOf(name: string, line: number): number {
  return SHARED_DEPTH[name]?.[LINES[line].id] ?? GEO[name]?.[2] ?? 0;
}

function geoPoint(name: string, line: number, ground: Ground): NetPoint {
  const g = GEO[name];
  if (!g) throw new Error(`No position for ${name}`);
  const p = project(g[0], g[1]);
  const depth = depthOf(name, line);
  return { ...p, depth, y: ground(p.east, p.north) - depth };
}

function schematicPoint(map: readonly [number, number]): NetPoint {
  return { east: (map[0] - CENTER[0]) * SCHEMATIC, north: -(map[1] - CENTER[1]) * SCHEMATIC, depth: 0, y: 0 };
}

export type LinePoints = Array<Array<{ geo: NetPoint; schematic: NetPoint }>>;

/** Per line, per station of that line (its own index): the point in both shapes, on `ground`. */
export function linePoints(ground: Ground): LinePoints {
  return LINES.map((line, li) => line.stations.map((s) => ({ geo: geoPoint(s.name, li, ground), schematic: schematicPoint(s.map) })));
}

/** The stations on flat ground. */
export const LINE_POINTS = linePoints(FLAT);

/** Every station once, by name: T-Centralen appears on all three lines but is one place (its first line's point). */
export function stationsOf(points: LinePoints): NetStation[] {
  const byName = new Map<string, NetStation>();
  LINES.forEach((line, li) => line.stations.forEach((s, i) => {
    const known = byName.get(s.name);
    if (known) { if (!known.lines.includes(li)) known.lines.push(li); return; }
    byName.set(s.name, { name: s.name, lines: [li], geo: points[li][i].geo, schematic: points[li][i].schematic });
  }));
  return [...byName.values()];
}

export const STATIONS = stationsOf(LINE_POINTS);

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function blend(p: { geo: NetPoint; schematic: NetPoint }, morph: number): NetPoint {
  return {
    east: lerp(p.geo.east, p.schematic.east, morph), north: lerp(p.geo.north, p.schematic.north, morph),
    depth: lerp(p.geo.depth, p.schematic.depth, morph), y: lerp(p.geo.y, p.schematic.y, morph),
  };
}

/** A route's stations as points, east to west. */
export function routePoints(line: number, route: number, morph: number, points: LinePoints = LINE_POINTS): NetPoint[] {
  return ROUTE_STATIONS[line][route].map((i) => blend(points[line][i], morph));
}

/**
 * The ground under the points of a route, and how much of its relief is in (1 on the real map, 0 on the schematic):
 * given, a tunnel between two stations underground runs no nearer the surface than `COVER`, under a dip or a lake.
 */
export interface Relief {
  ground: Ground;
  share: number;
  /** How far apart the two tracks are drawn, as a share of `TRACK_SIDE`: close by, both run inside the one tube. */
  spread?: number;
}

/**
 * Where a train `s` station steps along its route lies: between two stations piecewise, so a train at a platform
 * sits exactly at the station, and past the ends straight on into the turnback. `row` moves it to its track's side.
 */
export function trainPoint(points: NetPoint[], s: number, row: number, relief?: Relief): NetPoint {
  const n = points.length - 1;
  const t = Math.min(n + MAP_REACH, Math.max(-MAP_REACH, s));
  let p: NetPoint;
  let dx: number;
  let dy: number;
  if (t <= 0 || t >= n) {
    const [a, b] = t <= 0 ? [points[1], points[0]] : [points[n - 1], points[n]];
    const len = Math.hypot(b.east - a.east, b.north - a.north) || 1;
    dx = (b.east - a.east) / len;
    dy = (b.north - a.north) / len;
    const k = (t <= 0 ? -t : t - n) * REACH_STEP;
    p = { east: b.east + dx * k, north: b.north + dy * k, depth: b.depth, y: b.y };
  } else {
    const k = Math.floor(t);
    const f = t - k;
    const a = points[k];
    const b = points[k + 1];
    p = { east: lerp(a.east, b.east, f), north: lerp(a.north, b.north, f), depth: lerp(a.depth, b.depth, f), y: lerp(a.y, b.y, f) };
    // The tracks run straight from one station's height to the next, under whatever lies between.
    if (relief && a.depth > 0 && b.depth > 0) p.y = Math.min(p.y, relief.share * (relief.ground(p.east, p.north) - Math.min(COVER, p.depth)));
    const len = Math.hypot(b.east - a.east, b.north - a.north) || 1;
    dx = (b.east - a.east) / len;
    dy = (b.north - a.north) / len;
  }
  // Track 1 on one side of the line, track 2 on the other.
  const side = (row - 0.5) * 2 * TRACK_SIDE * (relief?.spread ?? 1);
  return { east: p.east - dy * side, north: p.north + dx * side, depth: p.depth, y: p.y };
}

/**
 * The place `meters` further along the route than `s` (behind it when negative), in the same units as `s`: each stretch
 * between two stations is walked at its own length, and past the ends at `REACH_STEP` a unit, as `trainPoint` draws them.
 */
export function alongTrack(points: NetPoint[], s: number, meters: number): number {
  const n = points.length - 1;
  const length = (k: number) => (k < 0 || k >= n ? REACH_STEP : Math.hypot(points[k + 1].east - points[k].east, points[k + 1].north - points[k].north) || 1);
  let t = s;
  let left = meters;
  for (let guard = 0; Math.abs(left) > 1e-9 && guard < 64; guard++) {
    const k = left > 0 ? Math.floor(t) : Math.ceil(t) - 1;
    const room = (left > 0 ? k + 1 - t : t - k) * length(k);
    if (Math.abs(left) <= room) return t + left / length(k);
    t = left > 0 ? k + 1 : k;
    left -= Math.sign(left) * room;
  }
  return t;
}

/** A train's point, given every route's points for the current morph (`routes[line][route]`). */
export function placeTrain(routes: NetPoint[][][], line: number, train: MapTrain, relief?: Relief): NetPoint {
  return trainPoint(routes[line][train.route], train.s, train.row, relief);
}

/** Every route's points, `[line][route]`. */
export function allRoutes(morph: number, points: LinePoints = LINE_POINTS): NetPoint[][][] {
  return LINES.map((line, li) => line.routes.map((_, r) => routePoints(li, r, morph, points)));
}

// Silverpilen, the ghost train: once an hour down the Akalla branch to Kymlinge, where it fades (see `silverpilen.ts`).
const GHOST_ROUTE = LINES[0].routes.findIndex((r) => r.number === '11');
const ghostStations = ROUTE_STATIONS[0][GHOST_ROUTE].map((i) => layout.x[layout.global[0][i]]);
const hallonbergen = LINES[0].stations.findIndex((st) => st.name === 'Hallonbergen');
const silver = new Silverpilen(services[0].timetables[GHOST_ROUTE], services[0].headway / LINES[0].routes.length, layout.x[layout.global[0][hallonbergen]] + KYMLINGE_AFTER);

/** Station steps along the Akalla route for a world x on it. */
function stepsAt(x: number): number {
  const xs = ghostStations;
  if (x <= xs[0]) return (x - xs[0]) / STATION_SPACING;
  for (let k = 0; k < xs.length - 1; k++) if (x <= xs[k + 1]) return k + (x - xs[k]) / (xs[k + 1] - xs[k]);
  return xs.length - 1 + (x - xs[xs.length - 1]) / STATION_SPACING;
}

/** Silverpilen as a map train, with how visible it is, or null when it is not running. */
export function silverTrain(time: number): (MapTrain & { opacity: number }) | null {
  const st = silver.stateAt(time);
  if (!st || st.opacity < 0.02) return null;
  return {
    id: `silver-${st.run}`, line: '11', destination: null, route: GHOST_ROUTE, s: stepsAt(st.x), row: 1, doorsOpen: st.doors > 0,
    status: { kind: 'away' }, opacity: st.opacity,
  };
}

/** Camera bounds in scene units (1 unit = 100 m): wide enough to see from Uppsala C to Nynäshamn and Gnesta. */
export const NET_CAMERA = { far: 4000, minDistance: 3, maxDistance: 1200 } as const;

/** Fog density as a function of camera distance so close views keep depth while far commuter ends stay visible. */
export function fogDensity(cameraDistance: number): number {
  return Math.min(0.0014, 0.55 / Math.max(390, cameraDistance));
}

/** A visible station label's screen box in CSS pixels from the canvas's top-left corner. */
export interface LabelBox {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The station index whose visible label contains `(px, py)` (with `pad` px margin), or -1. */
export function pickLabel(labels: readonly LabelBox[], px: number, py: number, pad = 4): number {
  for (const b of labels) {
    if (px >= b.x - pad && px <= b.x + b.width + pad && py >= b.y - pad && py <= b.y + b.height + pad) return b.index;
  }
  return -1;
}
