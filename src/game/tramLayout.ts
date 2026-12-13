import { PLATFORM_HALF_L, PLATFORM_HALF_W, TRACK_Z, TRAM_GAUGE } from './layout';
import { isTramLine, type LineDef, type Network, type StationDef } from './line';
import type { TramStopSpec } from './lines/tvarbanan';

/**
 * Pure geometry and track-side rules for SL Tvärbanan (light rail):
 * - Right-hand running: outbound (+x, dir = +1) runs on +z; inbound (-x, dir = -1) runs on -z.
 * - Side-platform stops (23 stops): tracks at ±2.2 m, outer platforms at z = +3.6..+7.4 and -7.4..-3.6.
 *   Doors open outward (toward +z for dir = +1, toward -z for dir = -1).
 * - Island-platform stops (Gullmarsplan, Globen, Stora Essingen, Norra Ulvsunda) and 3-track Alviks strand:
 *   tracks splay smoothly over `TRAM_GAUGE.spread` (45 m) to ±5.0 m around a central island (-3.6..+3.6).
 *   Doors open inward (toward -z for dir = +1, toward +z for dir = -1).
 *
 * Single source of truth for track builders, station builders, trains, boarding, crowd, commuters and driver mode.
 */

export const isIslandTramStop = (spec?: TramStopSpec): boolean =>
  spec?.platform === 'island' || spec?.platform === 'three';

/** Smoothstep [0, 1] -> [0, 1] with zero derivative at both ends, for splaying tracks into island stops. */
export function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Magnitude |z| of a Tvärbanan track at world `x` near island stops.
 * Straight 2.2 m everywhere except within `halfL + spread` of an island/three-track stop, where it splays to 5.0 m.
 */
export function tramTrackAbsZ(net: Network, x: number): number {
  const base = TRAM_GAUGE.side.trackZ;
  const wide = TRAM_GAUGE.island.trackZ;
  let splay = 0;
  for (let i = 0; i < net.stations.length; i++) {
    const st = net.stations[i];
    if (!isTramLine(net.lines[st.line]) || !isIslandTramStop(st.tramStop)) continue;
    const d = Math.abs(x - net.x[i]);
    if (d >= TRAM_GAUGE.halfL + TRAM_GAUGE.spread) continue;
    if (d <= TRAM_GAUGE.halfL) return wide;
    const f = smoothstep01(1 - (d - TRAM_GAUGE.halfL) / TRAM_GAUGE.spread);
    if (f > splay) splay = f;
  }
  return base + (wide - base) * splay;
}

/**
 * Signed track centerline z for any train on `line` going in `dir` (+1 outbound, -1 inbound) at world `x`.
 * Metro & commuter rail run left-hand (`-dir * (TRACK_Z + lane)`).
 * Tvärbanan runs right-hand (`+dir * tramTrackAbsZ(net, x)`).
 */
export function lineTrackZ(net: Network, line: LineDef, dir: 1 | -1, x: number, lane = 0): number {
  if (isTramLine(line)) return dir * tramTrackAbsZ(net, x);
  return -dir * (TRACK_Z + lane);
}

/**
 * Track centerline z at a specific station stop (fast path when `station` is already known).
 */
export function stationTrackZ(line: LineDef, station: StationDef, dir: 1 | -1, lane = 0): number {
  if (isTramLine(line)) {
    const abs = isIslandTramStop(station.tramStop) ? TRAM_GAUGE.island.trackZ : TRAM_GAUGE.side.trackZ;
    return dir * abs;
  }
  return -dir * (TRACK_Z + lane);
}

/**
 * Which side of a train (+1 = +z, -1 = -z) faces the platform when stopped at `station` going `dir`.
 * - Metro / commuter rail: island platform always at z = 0, train at `-dir * TRACK_Z`, so platform is toward `+dir`.
 * - Tvärbanan island/three: island platform at z = 0, train at `+dir * 5.0`, so platform is toward `-dir`.
 * - Tvärbanan side: platforms outside at `±(3.6..7.4)`, train at `+dir * 2.2`, so platform is toward `+dir`.
 */
export function trainDoorSide(line: LineDef, station: StationDef, dir: 1 | -1): 1 | -1 {
  if (!isTramLine(line)) return dir;
  return isIslandTramStop(station.tramStop) ? (-dir as 1 | -1) : dir;
}

/** Platform half-length in meters for a line (33 m for Tvärbanan, 72 m for metro/commuter). */
export function linePlatformHalfL(line: Pick<LineDef, 'id' | 'mode'>): number {
  return isTramLine(line) ? TRAM_GAUGE.halfL : PLATFORM_HALF_L;
}

/** Platform edge z (closest to the track) for a train going `dir` at `station`. */
export function platformEdgeZ(line: LineDef, station: StationDef, dir: 1 | -1): number {
  if (!isTramLine(line)) return -dir * PLATFORM_HALF_W;
  if (isIslandTramStop(station.tramStop)) return dir * TRAM_GAUGE.island.half;
  return dir * TRAM_GAUGE.side.edge;
}

/** Walkable platform z ranges [z0, z1] at a station, with the serving direction(s) and edge z. */
export interface PlatformSlab {
  z0: number;
  z1: number;
  /** Outward/inward platform edge z facing track(s); for an island, `edges` has both. */
  edges: readonly number[];
  /** Which train direction(s) this slab serves (+1 outbound, -1 inbound). */
  dirs: readonly (1 | -1)[];
}

export function stationPlatforms(line: LineDef, station: StationDef): PlatformSlab[] {
  if (!isTramLine(line)) {
    return [{ z0: -PLATFORM_HALF_W, z1: PLATFORM_HALF_W, edges: [-PLATFORM_HALF_W, PLATFORM_HALF_W], dirs: [1, -1] }];
  }
  if (isIslandTramStop(station.tramStop)) {
    const h = TRAM_GAUGE.island.half;
    return [{ z0: -h, z1: h, edges: [-h, h], dirs: [1, -1] }];
  }
  const e = TRAM_GAUGE.side.edge;
  const outer = e + TRAM_GAUGE.side.depth;
  return [
    { z0: e, z1: outer, edges: [e], dirs: [1] },
    { z0: -outer, z1: -e, edges: [-e], dirs: [-1] },
  ];
}

/** A safe standing z on the platform serving `dir`, `inset` meters back from the platform edge. */
export function platformStandZ(line: LineDef, station: StationDef, dir: 1 | -1, inset = 1.2): number {
  const edge = platformEdgeZ(line, station, dir);
  const side = trainDoorSide(line, station, dir);
  return edge + side * inset;
}

/** Whether a point `z` stands on any walkable platform slab of `station`. */
export function onStationPlatformZ(line: LineDef, station: StationDef, z: number, margin = 0): boolean {
  return stationPlatforms(line, station).some((p) => z >= p.z0 - margin && z <= p.z1 + margin);
}
