/**
 * The buildings round the stations in the open air, from OpenStreetMap
 * (© OpenStreetMap contributors, ODbL). For each station named on the command
 * line it asks Overpass once for the station (by its SL site id), the metro's
 * tracks and every building within `RADIUS`, turns the map so the real tracks
 * run along the game's +x through the platform's middle, keeps what stands
 * clear of the tracks and writes the footprints and heights into one file
 * per line, `src/game/world/osm/<line>.json`, which the game fetches when the
 * player comes near and builds from (`world/osm.ts`). Stations already in a
 * file keep their data unless named again. Overpass's answers are kept in
 * `node_modules/.cache/osm/`, so `--cached` works the data over again without
 * asking it.
 *
 *   bun scripts/osm.ts Alvik
 *   bun scripts/osm.ts --all        (every open station outside the city)
 *   bun scripts/osm.ts --all --cached
 *   bun scripts/osm.ts --line commuter   (one line's open stations)
 *   bun scripts/osm.ts commuter:"Farsta strand"   (a name two lines have, by its line)
 *
 * The files are data from OSM, so they are ODbL too: see their `license`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { GEO } from '../src/network/geo';
import { colourOf, heightOf, LICENSE, osmKinds, overpass, packed, pause, ringArea, roofOf, simplify, stationFrame, stationQuery, stations as allStations, type Pt, type Station } from './osm-lib';

const OUT = 'src/game/world/osm';
/** How far round the station buildings are fetched, in meters. */
const RADIUS = 330;
/** Kept along the tracks either side of the station's middle: less than half the usual 500 m between stations. */
const HALF_X = 230;
/** Kept out to either side. */
const MAX_Z = 280;
/** Nothing may stand closer to the line's middle than this: the fences are at 10.5 m. */
const CLEAR_Z = 14;
/** Footprints are simplified to within this many meters. */
const SIMPLIFY = 0.6;

/**
 * A building as the game gets it: its height in decimeters (to the ridge, for a pitched roof), its facade colour or
 * null, its roof (0 flat, 1 pitched), then its footprint (`packed`).
 */
type Building = [number, number | null, number, ...number[]];

function extractBuildings(els: Awaited<ReturnType<typeof overpass>>, s: Station): Building[] {
  const { toGame, heading } = stationFrame(els, s);
  const out: Array<{ id: number; b: Building }> = [];
  for (const w of els) {
    const t = w.tags;
    if (w.type !== 'way' || !t?.building || !w.geometry || w.geometry.length < 4) continue;
    // A metro station's own building is the game's to build; a railway's station house stands beside its tracks, as
    // Uppsala's of 1866 does, and is kept.
    if (t.building === 'roof' || (t.building === 'train_station' && osmKinds(s.line).track !== 'rail') || t.location === 'underground' || t.layer?.startsWith('-')) continue;
    let ring: Pt[] = w.geometry.slice(0, -1).map((p) => toGame(p.lat, p.lon));
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
    const cx = xs.reduce((sum, v) => sum + v, 0) / xs.length;
    if (Math.abs(cx) > HALF_X || Math.max(...zs.map(Math.abs)) > MAX_Z) continue;
    // Clear of the tracks: nothing in or across the band down the middle.
    if (Math.min(...zs) < CLEAR_Z && Math.max(...zs) > -CLEAR_Z) continue;
    ring = simplify(ring, SIMPLIFY);
    const area = ringArea(ring);
    out.push({ id: w.id, b: [Math.round(heightOf(t, area) * 10), colourOf(t, w.id), roofOf(t, area), ...packed(ring)] });
  }
  out.sort((p, q) => p.id - q.id);
  console.log(`${s.name}: ${out.length} buildings, tracks at ${heading.toFixed(0)}° from east`);
  return out.map((o) => o.b);
}

async function fetchStation(s: Station): Promise<Building[]> {
  const kinds = osmKinds(s.line);
  const trackFilter = kinds.track === 'light_rail' ? 'railway~"^(light_rail|tram)$"' : `railway=${kinds.track}`;
  const key = kinds.track === 'rail' || kinds.track === 'light_rail' ? `${s.line}-${s.site}` : String(s.site);
  const query = kinds.track === 'light_rail'
    ? `${stationQuery(s)}(way[building](around:${RADIUS},${GEO[s.name][0]},${GEO[s.name][1]});way[${trackFilter}](around:${RADIUS},${GEO[s.name][0]},${GEO[s.name][1]}););out geom tags;`
    : `${stationQuery(s)}(way[building](around.s:${RADIUS});way[${trackFilter}](around.s:${RADIUS}););out geom tags;`;
  const els = await overpass(query, key);
  return extractBuildings(els, s);
}

async function fetchTramCorridor(list: Station[]): Promise<Awaited<ReturnType<typeof overpass>>> {
  const parts: string[] = [];
  for (const s of list) {
    const [lat, lon] = GEO[s.name];
    parts.push(`way[building](around:${RADIUS},${lat},${lon});`);
    parts.push(`way[railway~"^(light_rail|tram)$"](around:${RADIUS},${lat},${lon});`);
    parts.push(`node[railway~"^(stop|tram_stop|station|halt)$"](around:400,${lat},${lon});`);
  }
  return overpass(`(${parts.join('')});out geom tags;`, 'tram-all');
}

const lineArg = process.argv.indexOf('--line');
const onlyLine = lineArg >= 0 ? process.argv[lineArg + 1] : null;
const args = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--line');
/** Open stations outside the city, by line and name. */
const stations = new Map([...allStations().values()].filter((s) => s.open && !s.city).map((s) => [`${s.line}:${s.name}`, s]));
/** A station named on the command line: as line:name, or by its name alone where one line has it. */
const resolve = (arg: string) => (stations.has(arg) ? arg : [...stations.keys()].find((k) => stations.get(k)!.name === arg) ?? arg);
const names = process.argv.includes('--all') ? [...stations.keys()] : onlyLine ? [...stations.keys()].filter((k) => stations.get(k)!.line === onlyLine) : args.map(resolve);
if (names.length === 0) {
  console.error('Name the stations, or --all, or --line <id>. Open stations: ' + [...stations.keys()].join(', '));
  process.exit(1);
}
const FORMAT = 'bun scripts/osm.ts: each building is [height, facade colour or null, roof (0 flat, 1 pitched), x, z, then each next corner as dx, dz], in decimeters from the station\'s middle with x along the tracks';
const files = new Map<string, Record<string, Building[]>>();
const fileOf = (line: string) => {
  if (!files.has(line)) {
    const path = `${OUT}/${line}.json`;
    files.set(line, existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).stations : {});
  }
  return files.get(line)!;
};
const failed: string[] = [];
const batchTram = onlyLine === 'tram' && names.length > 1 ? await fetchTramCorridor(names.map((n) => stations.get(n)!)) : null;
for (const [k, name] of names.entries()) {
  const s = stations.get(name);
  if (!s) throw new Error(`${name} is not an open station outside the city`);
  try {
    fileOf(s.line)[s.name] = batchTram ? extractBuildings(batchTram, s) : await fetchStation(s);
  } catch (err) {
    console.error(`${name}: ${(err as Error).message.slice(0, 300)}`);
    failed.push(name);
  }
  if (!batchTram && k < names.length - 1) await pause();
}
mkdirSync(OUT, { recursive: true });
for (const [line, data] of files) {
  const sorted = Object.fromEntries(Object.entries(data).sort(([p], [q]) => p.localeCompare(q, 'sv')));
  writeStations(`${OUT}/${line}.json`, sorted);
  console.log(`Wrote ${OUT}/${line}.json: ${Object.keys(data).length} stations`);
}
if (failed.length) {
  console.error(`Failed: ${failed.join(', ')}`);
  process.exit(1);
}

/** The line's file: one building per line, so a change to one station shows as a readable diff. */
function writeStations(path: string, data: Record<string, Building[]>): void {
  const body = Object.entries(data).map(([name, bs]) => `    ${JSON.stringify(name)}: [\n${bs.map((b) => `      ${JSON.stringify(b)}`).join(',\n')}\n    ]`).join(',\n');
  writeFileSync(path, `{\n  "license": ${JSON.stringify(LICENSE)},\n  "format": ${JSON.stringify(FORMAT)},\n  "stations": {\n${body}\n  }\n}\n`);
}
