import type { RouteData, StationData } from './routes';

/**
 * A line drawn straight, as a diagram: its trunk (the stations every route serves) across the middle, each route's
 * stations one step apart, and where routes part, their branches stepping up and down, the northern one up. The
 * landing page's live map draws every line so (`landing/lineMap.ts`), and the game's line maps the lines too long and
 * dense to draw by their places on the network map (`LineDef.diagram`). No three.js and no DOM.
 */

export interface DiagramLine {
  stations: ReadonlyArray<StationData & { map: readonly [number, number] }>;
  routes: readonly RouteData[];
}

export interface Diagram {
  /** Per station, in the line's order: steps along from where its route meets the trunk, and its branch's level (0 on the trunk, -1 up to 1 down). */
  stops: Array<{ u: number; level: number; terminal: boolean }>;
  /** The steps the line spans, without its turnbacks. */
  uMin: number;
  uMax: number;
  /** The trunk's first station lies east of its last: drawn from the right. */
  eastFirst: boolean;
  /** Stations worth their names on a small map: the ends, where the routes part, and T-Centralen. */
  named: Set<number>;
}

/** The diagram of a line, given each route's stations (indices into `line.stations`, in route order). */
export function lineDiagram(line: DiagramLine, routes: readonly (readonly number[])[]): Diagram {
  const all = routes.map((_, r) => r).join(',');
  const on = line.stations.map((_, i) => routes.flatMap((seq, r) => (seq.includes(i) ? [r] : [])).join(','));
  // The trunk is what every route shares; each route's steps count from where it joins it.
  const start = routes.map((seq) => seq.findIndex((i) => on[i] === all));
  const end = routes.map((seq, r) => start[r] + seq.slice(start[r]).filter((i) => on[i] === all).length - 1);
  const side = new Map<number, -1 | 1>();
  routes.forEach((seq, r) => seq.forEach((i, k) => { if (k < start[r]) side.set(i, -1); else if (k > end[r]) side.set(i, 1); }));

  // Where routes part, the branches' ends spread evenly from up (north) to down, and a stretch that routes still
  // share runs on at the level of its end nearest the stretch before it, so one route always carries straight on.
  const level = new Map<string, number>();
  for (const d of [-1, 1] as const) {
    const north = (set: string) => {
      const ys = line.stations.flatMap((s, i) => (side.get(i) === d && on[i] === set ? [s.map[1]] : []));
      return ys.reduce((a, b) => a + b, 0) / ys.length;
    };
    const chains = routes.map((seq, r) => {
      const ks = d < 0 ? seq.slice(0, start[r]).reverse() : seq.slice(end[r] + 1);
      return ks.reduce((chain, i) => (chain[chain.length - 1] === on[i] ? chain : [...chain, on[i]]), [all]);
    });
    const kids = (set: string) => [...new Set(chains.flatMap((c) => { const p = c.indexOf(set); return p >= 0 && p + 1 < c.length ? [c[p + 1]] : []; }))].sort((a, b) => north(a) - north(b));
    const leaves = (set: string): string[] => { const k = kids(set); return k.length ? k.flatMap(leaves) : [set]; };
    const ends = leaves(all).filter((set) => set !== all);
    const endLevel = new Map(ends.map((set, n) => [set, ends.length > 1 ? (2 * n) / (ends.length - 1) - 1 : 0]));
    const place = (set: string, parent: number): void => {
      for (const kid of kids(set)) {
        const own = leaves(kid).map((leaf) => endLevel.get(leaf)!);
        const y = own.reduce((best, l) => (Math.abs(l - parent) < Math.abs(best - parent) ? l : best));
        level.set(`${d}:${kid}`, y);
        place(kid, y);
      }
    };
    place(all, 0);
  }
  const levelOf = (i: number) => (side.has(i) ? level.get(`${side.get(i)}:${on[i]}`)! : 0);

  const uMin = Math.min(...start.map((s) => -s));
  const uMax = Math.max(...routes.map((seq, r) => seq.length - 1 - start[r]));
  const [first, last] = [routes[0][start[0]], routes[0][end[0]]];
  const eastFirst = line.stations[first].map[0] > line.stations[last].map[0];
  const stops = line.stations.map((_, i) => {
    const r = routes.findIndex((seq) => seq.includes(i));
    return { u: routes[r].indexOf(i) - start[r], level: levelOf(i), terminal: routes.some((seq) => seq[0] === i || seq[seq.length - 1] === i) };
  });
  const named = new Set<number>(stops.flatMap((s, i) => (s.terminal ? [i] : [])));
  routes.forEach((seq, r) => { named.add(seq[start[r]]); named.add(seq[end[r]]); });
  const central = line.stations.findIndex((s) => s.name === 'T-Centralen');
  if (central >= 0) named.add(central);
  return { stops, uMin, uMax, eastFirst, named };
}

export interface MergedDiagram extends Diagram {
  /** Station names matching `stops` (shared stations on attached lines are not duplicated). */
  names: string[];
  /** Per member line, maps each station index on that line to its index in `stops`. */
  stationMap: number[][];
}

/**
 * Draws a primary line together with any secondary lines that share its name and branch off one of its stations
 * (e.g. commuter route 48 leaving Södertälje hamn for Gnesta), so the player sees one unified diagram.
 */
export function mergedDiagram(
  members: ReadonlyArray<{ line: DiagramLine; routes: readonly (readonly number[])[] }>,
): MergedDiagram {
  const [first, ...rest] = members;
  const base = lineDiagram(first.line, first.routes);
  const stops = base.stops.map((s) => ({ ...s }));
  const names = first.line.stations.map((s) => s.name);
  const named = new Set(base.named);
  const stationMap: number[][] = [first.line.stations.map((_, i) => i)];
  let { uMin, uMax } = base;
  const { eastFirst } = base;

  const indexByName = new Map(names.map((name, i) => [name, i]));
  for (const { line, routes } of rest) {
    const map = line.stations.map((s) => indexByName.get(s.name) ?? -1);
    for (const seq of routes) {
      // Find a shared station on this route that borders an unshared station: where the branch leaves the primary line.
      const jPos = seq.findIndex((idx, k) => map[idx] >= 0 && ((k > 0 && map[seq[k - 1]] < 0) || (k + 1 < seq.length && map[seq[k + 1]] < 0)));
      if (jPos < 0) continue;
      const junction = stops[map[seq[jPos]]];
      const stepDir = Math.sign(junction.u) || 1;
      const usedLevels = new Set(stops.filter((s) => s.u * stepDir > junction.u * stepDir).map((s) => s.level));
      const branchLevel = !usedLevels.has(0) ? 0 : junction.level === 0 ? 1 : -junction.level;
      for (const dir of [-1, 1] as const) {
        let dist = 0;
        for (let k = jPos + dir; k >= 0 && k < seq.length; k += dir) {
          const idx = seq[k];
          if (map[idx] >= 0) break;
          dist++;
          const u = junction.u + stepDir * dist;
          const isEnd = k === 0 || k === seq.length - 1;
          const stopIdx = stops.length;
          stops.push({ u, level: branchLevel, terminal: isEnd });
          names.push(line.stations[idx].name);
          indexByName.set(line.stations[idx].name, stopIdx);
          map[idx] = stopIdx;
          if (isEnd) named.add(stopIdx);
          if (u < uMin) uMin = u;
          if (u > uMax) uMax = u;
        }
      }
    }
    stationMap.push(map);
  }
  return { stops, names, stationMap, uMin, uMax, eastFirst, named };
}
