// A map of what OpenStreetMap has round an open-air commuter station, in the game's frame (x along the tracks, z
// across, as `scripts/osm.ts` and `scripts/osm-streets.ts` lay it): buildings (station houses yellow), tracks,
// roads with their names and the entrances (magenta), from Overpass's cached answers. Compare it with the game's
// halls and streets: where a hall should come up, which side the station houses stand.
//
//   bun scripts/osm-map.ts "Uppsala C"      (after `bun scripts/osm-streets.ts commuter:"Uppsala C"` has cached it)
//
// Writes shots/osm-<station>.svg and .png (ignored by git).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stationFrame, stations, type El } from './osm-lib';
const name = process.argv[2] ?? 'Uppsala C';
const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
mkdirSync('shots', { recursive: true });
const out = `shots/osm-${slug}.svg`;
const s = [...stations().values()].find((v) => v.name === name && v.line === 'commuter');
if (!s) throw new Error(`No commuter station called ${name}`);
const read = (k: string) => JSON.parse(readFileSync(`node_modules/.cache/osm/${k}.json`, 'utf8')).elements as El[];
const a = read(`streets-commuter-${s.site}-a`), b = read(`streets-commuter-${s.site}-b`), c = read(`commuter-${s.site}`);
const { toGame, heading } = stationFrame(c, s);
const R = 330, W = 1400;
const X = (p: [number, number]) => ((p[0] + R) / (2 * R)) * W, Z = (p: [number, number]) => ((p[1] + R) / (2 * R)) * W;
const path = (g: Array<{ lat: number; lon: number }>, close: boolean) => g.map((q, i) => { const p = toGame(q.lat, q.lon); return `${i ? 'L' : 'M'}${X(p).toFixed(1)},${Z(p).toFixed(1)}`; }).join('') + (close ? 'Z' : '');
const parts: string[] = [];
const labels: string[] = [];
const all = [...a, ...b, ...c];
const seen = new Set<number>();
for (const e of all) {
  if (seen.has(e.id)) continue; seen.add(e.id);
  const t = e.tags ?? {};
  if (e.type === 'way' && e.geometry) {
    if (t.building) {
      const fill = t.building === 'train_station' ? '#e0b030' : '#999';
      parts.push(`<path d="${path(e.geometry, true)}" fill="${fill}" stroke="#555" stroke-width="1"/>`);
      if (t.name || t.building === 'train_station' || t['building:levels']) { const p = toGame(e.geometry[0].lat, e.geometry[0].lon); labels.push(`<text x="${X(p)}" y="${Z(p)}" font-size="13" fill="#000">${((t.name ?? "").replace(/&/g, "and") ?? '') + (t['building:levels'] ? ` ${t['building:levels']}v` : '')}</text>`); }
    } else if (t.railway === 'rail' || t.railway === 'platform' || t.public_transport === 'platform') {
      parts.push(`<path d="${path(e.geometry, false)}" fill="none" stroke="${t.railway === 'rail' ? '#600' : '#06c'}" stroke-width="${t.railway === 'rail' ? 1.5 : 4}"/>`);
    } else if (t.highway) {
      const w = /primary|secondary|tertiary/.test(t.highway) ? 8 : /residential|unclassified|service/.test(t.highway) ? 5 : 2;
      const col = /footway|path|pedestrian|steps|cycleway/.test(t.highway) ? '#c66' : '#333';
      parts.push(`<path d="${path(e.geometry, t.area === 'yes')}" fill="none" stroke="${col}" stroke-width="${w}" opacity="0.7"/>`);
      if (t.name && e.geometry.length > 1) { const p = toGame(e.geometry[Math.floor(e.geometry.length / 2)].lat, e.geometry[Math.floor(e.geometry.length / 2)].lon); labels.push(`<text x="${X(p)}" y="${Z(p)}" font-size="11" fill="#036">${t.name.replace(/&/g, "and")}</text>`); }
    } else if (t.leisure || t.landuse || t.natural || t.amenity === 'parking' || t.place) {
      const col = /grass|park|meadow|wood|forest|garden/.test(`${t.leisure} ${t.landuse} ${t.natural}`) ? '#9c6' : t.natural === 'water' ? '#69c' : '#ccc';
      parts.unshift(`<path d="${path(e.geometry, true)}" fill="${col}" opacity="0.6"/>`);
    }
  } else if (e.type === 'node' && /entrance/.test(t.railway ?? '')) {
    const p = toGame(e.lat!, e.lon!);
    parts.push(`<circle cx="${X(p)}" cy="${Z(p)}" r="7" fill="#f0f" stroke="#000"/>`);
    labels.push(`<text x="${X(p) + 8}" y="${Z(p) - 6}" font-size="12" fill="#808" font-weight="bold">E ${t.level ?? ''} ${t.entrance ?? ''}</text>`);
  }
}
// grid every 50 m, axes
const grid: string[] = [];
for (let v = -300; v <= 300; v += 50) grid.push(`<line x1="${X([v, 0])}" y1="0" x2="${X([v, 0])}" y2="${W}" stroke="#ddd"/><line y1="${Z([0, v])}" x1="0" y2="${Z([0, v])}" x2="${W}" stroke="#ddd"/><text x="${X([v, 0]) + 2}" y="12" font-size="10">${v}</text><text x="2" y="${Z([0, v]) - 2}" font-size="10">${v}</text>`);
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" font-family="Arial" width="${W}" height="${W}"><rect width="100%" height="100%" fill="#f4f2ec"/>${grid.join('')}${parts.join('')}${labels.join('')}<text x="10" y="${W - 10}" font-size="16">${name}: game frame, x along tracks (+x toward next station), z across. heading ${heading.toFixed(0)}°. OSM © contributors</text></svg>`);
Bun.spawnSync(['magick', '-font', '/System/Library/Fonts/Supplemental/Arial.ttf', out, out.replace(/\.svg$/, '.png')]);
console.log(`${out} and .png`);
