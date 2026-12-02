import { describe, expect, test } from 'bun:test';
import { Vector3 } from 'three';
import { CAVE_HALF_L, LANE, PLATFORM_Y } from '../src/game/layout';
import { NETWORK } from '../src/game/line';
import { OPEN_ROOFS } from '../src/game/lines/canopies';
import { layoutLines } from '../src/game/routes';
import { BLUE_DETAILS } from '../src/game/world/details/blue';
import { COMMUTER_DETAILS } from '../src/game/world/details/commuter';
import { GREEN_DETAILS } from '../src/game/world/details/green';
import { RED_DETAILS } from '../src/game/world/details/red';
import { OsmData } from '../src/game/world/osm';
import { World } from '../src/game/world/world';

// Every station should look like its real self (see `bun run shots` for the pictures). What a test can see without
// them: that nothing has fallen back to the look every station shares.

const DETAILS: Record<string, Record<string, unknown>> = { blue: BLUE_DETAILS, red: RED_DETAILS, green: GREEN_DETAILS, commuter: COMMUTER_DETAILS, gnesta: {} };
const stations = NETWORK.stations.filter((s) => s.name !== 'Kymlinge');
const lineOf = (s: (typeof stations)[number]) => NETWORK.lines[s.line].id;

/** A theme's colours at a handful of points round a platform: two stations alike here look alike. */
function signature(s: (typeof stations)[number]): string {
  const n = new Vector3(0, 0, 1);
  const points = [[3, 0.5, 8], [17, 2.5, -8], [41, 4.5, 8], [9, 6.5, 0], [-23, 1.5, -8], [60, 3, 8]];
  const colours = points.map(([x, y, z]) => s.theme.paint(new Vector3(x, y, z), n).map((c) => Math.round(c * 50)).join('.'));
  return `${s.architecture} ${colours.join(' ')} ${JSON.stringify(s.look ?? {})} ${!!s.theme.art}`;
}

describe('station looks', () => {
  test('every open-air platform has its own roof', () => {
    const bare = stations.filter((s) => s.open && !s.city && s.lines.length === 1 && !s.canopy).map((s) => s.name);
    expect(bare).toEqual([]);
  });

  test('every roof in the table belongs to an open-air station', () => {
    const open = new Set(stations.filter((s) => s.open).map((s) => s.name));
    expect(Object.keys(OPEN_ROOFS).filter((name) => !open.has(name))).toEqual([]);
  });

  test('every station underground has something of its own: art, objects on the platform or its own finish', () => {
    const plain = stations.filter((s) => !s.open && !s.theme.art && !DETAILS[lineOf(s)][s.name] && !s.look).map((s) => s.name);
    expect(plain).toEqual([]);
  });

  test('no two stations underground look alike', () => {
    const seen = new Map<string, string>();
    const twins: string[] = [];
    for (const s of stations.filter((t) => !t.open)) {
      const key = signature(s);
      const other = seen.get(key);
      if (other) twins.push(`${other} and ${s.name}`);
      else seen.set(key, s.name);
    }
    expect(twins).toEqual([]);
  });

  test('every station with objects of its own is a real station of its line', () => {
    for (const [line, details] of Object.entries(DETAILS)) {
      const names = new Set(stations.filter((s) => lineOf(s) === line).map((s) => s.name));
      expect(Object.keys(details).filter((name) => !names.has(name))).toEqual([]);
    }
  });

  test('standing on a twin open-air platform locates as platform, not street', () => {
    const world = Object.assign(Object.create(World.prototype) as World, {
      zones: [],
      stations: [{
        index: 135, cx: 54050, outdoor: true, ground: 0, platforms: [-LANE, LANE], levels: [0, 0],
        escalators: [], inclines: [], halls: [],
      }],
    });
    for (const zi of [-LANE, LANE]) {
      expect(world.locate(new Vector3(54050, PLATFORM_Y, zi + 2.2))).toEqual({ station: 135, area: 'platform' });
    }
    expect(world.locate(new Vector3(54050, 0.2, LANE + 15))).toEqual({ station: 135, area: 'street' });
  });

  test('capped portal stubs stay well clear of every neighbouring station', () => {
    const built = layoutLines(NETWORK.lines);
    for (const link of built.links) {
      if (!link.portal?.stub) continue;
      const { anchor, dir } = link.portal;
      const xa = built.x[anchor];
      const [x0, x1] = dir > 0 ? [xa + CAVE_HALF_L, xa + link.gap - CAVE_HALF_L] : [xa - link.gap + CAVE_HALF_L, xa - CAVE_HALF_L];
      const mid = (x0 + x1) / 2;
      const from = dir > 0 ? x0 : Math.max(x0, mid - 200);
      const to = dir > 0 ? Math.min(x1, mid + 200) : x1;
      for (let i = 0; i < built.x.length; i++) {
        if (i === anchor) continue;
        const sx = built.x[i];
        expect(to <= sx - CAVE_HALF_L || from >= sx + CAVE_HALF_L).toBe(true);
      }
    }
  });

  test('small untagged rural OSM footprints become pitched houses or sheds, not 12 m flats', () => {
    const osm = new OsmData();
    (osm as unknown as { files: Map<string, Record<string, Array<Array<number | null>>>> }).files.set('commuter', {
      Hemfosa: [
        [120, null, 0, 200, 300, 100, 0, 0, 80, -100, 0], // 10m x 8m = 80 m2 villa
        [120, null, 0, 400, 300, 60, 0, 0, 50, -60, 0],   // 6m x 5m = 30 m2 shed
        [120, null, 0, 600, 300, 250, 0, 0, 120, -250, 0], // 25m x 12m = 300 m2 block
      ],
    });
    const patch = osm.patch('commuter', 'Hemfosa', 0)!;
    expect(patch.buildings.map((b) => [b.height, b.pitched])).toEqual([
      [6.5, true],
      [3.5, true],
      [12, false],
    ]);
  });
});
