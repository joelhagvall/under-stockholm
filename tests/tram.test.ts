import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'bun:test';
import { CAVE_HALF_L } from '../src/game/layout';
import { NETWORK } from '../src/game/line';
import { OPEN } from '../src/game/world/outdoor';
import { Scene } from 'three';
// A display with no canvas to draw on (1 px wide, so `redraw` leaves it), as there is no DOM here.
const noCanvas = () => ({ canvas: { width: 1 }, material: new MeshBasicMaterial() }) as unknown as CanvasSign;
import { Trams, tramDestination, tramKind, TRAM_TIMES, tramProgress } from '../src/game/trams';
import { MeshBasicMaterial, type Mesh } from 'three';
import type { CanvasSign } from '../src/game/gfx/signs';
import { rgb } from '../src/game/gfx/color';
import { TRAM, tramClearing, tramCurvePoles, tramGeometry, tramOuter, tramPath } from '../src/game/world/tram';

// Tvärbanan's stop beside Gullmarsplan (`world/tram.ts`), as OpenStreetMap and photos of it have it.
const stops = NETWORK.stations.filter((s) => s.canopy?.tram).map((s) => ({ name: s.name, deck: s.canopy!.deck, tram: s.canopy!.tram! }));

describe('light rail stop beside a station', () => {
  test('Gullmarsplan has one, beside the metro on the side OSM has Tvärbanan, under the same deck', () => {
    expect(stops.map((s) => s.name)).toEqual(['Gullmarsplan']);
    const [gullmarsplan] = stops;
    // OSM, turned into the game's frame (x along the tracks toward Globen): the trams' tracks lie at +z, the stop on
    // the west half and the tunnel under the bus terminal from about 12 m east of the middle.
    expect(gullmarsplan.tram.side).toBe(1);
    expect(gullmarsplan.tram.platform[0]).toBeLessThan(-40);
    expect(gullmarsplan.tram.platform[1]).toBeLessThan(gullmarsplan.tram.portal);
    expect(gullmarsplan.tram.portal).toBeGreaterThan(8);
    expect(gullmarsplan.tram.portal).toBeLessThan(20);
    expect(gullmarsplan.deck).toBeDefined();
  });

  test('the stop fits within the station, the tunnel past its platform', () => {
    for (const { tram } of stops) {
      expect(tram.platform[0]).toBeGreaterThan(-CAVE_HALF_L);
      expect(tram.platform[1] - tram.platform[0]).toBeGreaterThanOrEqual(TRAM.length * 2);
      const toward = Math.sign(tram.portal);
      expect(toward * tram.portal).toBeGreaterThan(toward * (toward > 0 ? tram.platform[1] : tram.platform[0]));
      expect(Math.abs(tram.portal)).toBeLessThan(CAVE_HALF_L);
    }
  });

  test('a tram at the platform clears the metro fence and stands close to the platform edge', () => {
    const half = TRAM.width / 2;
    expect(TRAM.near - half).toBeGreaterThan(OPEN.fenceZ + 1);
    const gap = TRAM.edge - half;
    expect(gap).toBeGreaterThan(0.05);
    expect(gap).toBeLessThan(0.3);
    // A low platform for low-floor trams, under the contact wire, under the deck.
    expect(TRAM.platformY).toBeLessThan(0.4);
    expect(TRAM.contactY).toBeGreaterThan(TRAM.height + 1);
  });

  test('the ground it takes runs from the fence to its outer wall, on its own side', () => {
    for (const { tram } of stops) {
      const c = tramClearing(tram, -80, 80);
      const [near, far] = tram.side > 0 ? [c.z0, c.z1] : [-c.z1, -c.z0];
      expect(near).toBeGreaterThan(OPEN.fenceZ);
      expect(near).toBeLessThan(OPEN.fenceZ + 0.5);
      expect(far).toBeCloseTo(tramOuter());
    }
  });
});

describe('the trams at the stop', () => {
  const [{ tram }] = stops;
  const cx = 1000;

  test('each track runs on without a jump from the straight into the curve, and a tram stops at the platform', () => {
    for (const track of [0, 1] as const) {
      const path = tramPath(tram, cx, track);
      let prev = path.at(0);
      for (let d = 0.5; d <= path.length; d += 0.5) {
        const p = path.at(d);
        expect(Math.hypot(p.x - prev.x, p.z - prev.z)).toBeLessThan(0.51);
        prev = p;
      }
      const stop = path.at(path.stop);
      expect(stop.x).toBeGreaterThan(cx + tram.platform[0] + TRAM.length / 2);
      expect(stop.x).toBeLessThan(cx + tram.platform[1] - TRAM.length / 2);
      expect(Math.abs(stop.z)).toBeCloseTo(track === 0 ? TRAM.near : TRAM.near + 2 * TRAM.edge + 2 * TRAM.islandHalf);
      // The way ends out beyond the station, curving away from the metro.
      const end = path.at(path.length);
      expect(Math.abs(end.x - cx)).toBeGreaterThan(CAVE_HALF_L);
      expect(tram.side * end.z).toBeGreaterThan(30);
    }
  });

  test('a tram pulls in, stands at the platform and pulls out without freezing at the end, and is away the rest of the cycle', () => {
    const { cycle, arrive, dwell, depart } = TRAM_TIMES;
    const out: number[] = [];
    let prev = -Infinity;
    for (let t = 0; t < cycle; t += 0.5) {
      const q = tramProgress(t, 100, 200);
      if (q === null) continue;
      expect(q).toBeGreaterThanOrEqual(prev);
      expect(q).toBeLessThanOrEqual(200);
      // Strictly moving during arrival and departure (never clamped dead at the curve end).
      if (t > 0 && (t < arrive || t > arrive + dwell)) expect(q).toBeGreaterThan(prev);
      prev = q;
      out.push(t);
    }
    expect(out.length).toBeGreaterThan(0);
    expect(tramProgress(arrive + dwell / 2, 100, 200)).toBe(100);
    expect(tramProgress(arrive + dwell + depart + 5, 100, 200)).toBeNull();
    expect(Math.max(...out)).toBeLessThan(arrive + dwell + depart);
  });

  test('the curved tracks and a 30 m tram stay clear of all OSM buildings, catenary poles, the metro fence and OPEN.reach', () => {
    const green = JSON.parse(readFileSync('src/game/world/osm/green.json', 'utf8')) as { stations: Record<string, number[][]> };
    const polys = green.stations.Gullmarsplan.map((b) => {
      let x = b[3] / 10, z = b[4] / 10;
      const pts: Array<[number, number]> = [[x, z]];
      for (let i = 5; i < b.length; i += 2) { x += b[i] / 10; z += b[i + 1] / 10; pts.push([x, z]); }
      return pts;
    });
    const distToPoly = (px: number, pz: number, pts: ReadonlyArray<readonly [number, number]>) => {
      let inside = false;
      let best = Infinity;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [ax, az] = pts[j], [bx, bz] = pts[i];
        if (((az > pz) !== (bz > pz)) && (px < ((bx - ax) * (pz - az)) / (bz - az) + ax)) inside = !inside;
        const dx = bx - ax, dz = bz - az;
        const u = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
        best = Math.min(best, Math.hypot(px - (ax + u * dx), pz - (az + u * dz)));
      }
      return inside ? -best : best;
    };
    const poles = tramCurvePoles(tram, 0, -CAVE_HALF_L);
    expect(poles.length).toBeGreaterThan(0);
    for (const { near, far: farPole } of poles) {
      expect(tram.side * near.z).toBeGreaterThan(OPEN.fenceZ + 0.5);
      expect(Math.abs(farPole.z)).toBeLessThan(OPEN.reach);
    }
    const halfL = TRAM.length / 2 + 0.6;
    const halfW = TRAM.width / 2;
    for (const track of [0, 1] as const) {
      const path = tramPath(tram, 0, track);
      // At d = 0 the tram sits completely inside the enclosed east tunnel box (portal..CAVE_HALF_L).
      const start = path.at(0);
      expect(start.x - halfL).toBeGreaterThan(tram.portal + 1);
      expect(start.x + halfL).toBeLessThan(CAVE_HALF_L - TRAM.wallThick);
      for (let d = path.stop; d <= path.length; d += 2) {
        const p = path.at(d);
        const fx = Math.cos(p.yaw), fz = -Math.sin(p.yaw);
        const rx = -fz, rz = fx;
        // Check all four corners of the rigid 30 m tram against every OSM building and every catenary pole.
        for (const sL of [-1, 1]) for (const sW of [-1, 1]) {
          const x = p.x + sL * halfL * fx + sW * halfW * rx;
          const z = p.z + sL * halfL * fz + sW * halfW * rz;
          expect(Math.abs(z)).toBeLessThan(OPEN.reach);
          for (const poly of polys) expect(distToPoly(x, z, poly)).toBeGreaterThan(5);
        }
        // Check pole clearance from the tram's oriented bounding rectangle.
        for (const { near, far: farPole } of poles) {
          for (const pole of [near, farPole]) {
            const dx = pole.x - p.x, dz = pole.z - p.z;
            const along = Math.abs(dx * fx + dz * fz);
            const across = Math.abs(dx * rx + dz * rz);
            if (along < halfL + 0.5) expect(across).toBeGreaterThan(halfW + 0.35);
          }
        }
      }
    }
  });

  test('A32 red nose trim sits proud of its blue skirt so it is visible', () => {
    const geo = tramGeometry('a32');
    const pos = geo.getAttribute('position');
    const col = geo.getAttribute('color');
    const [r, g, b] = rgb(0xc02a2a);
    let redNoseVerts = 0;
    const noseX = TRAM.length / 2 + 0.6;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(col.getX(i) - r) < 0.02 && Math.abs(col.getY(i) - g) < 0.02 && Math.abs(col.getZ(i) - b) < 0.02 && Math.abs(pos.getX(i)) > noseX + 0.005) redNoseVerts++;
    }
    expect(redNoseVerts).toBeGreaterThan(0);
    geo.dispose();
  });
});

describe('when the trams run', () => {
  const [{ tram }] = stops;
  const cx = 1000;
  // A weekday at 12:00:40 in Stockholm: the tram beside the metro stands at the platform.
  const noon = Date.UTC(2026, 8, 23, 10, 0, 40) / 1000;
  const shown = (time: number, x: number, past: boolean) => {
    const scene = new Scene();
    new Trams(scene, [{ cx, tram }], noCanvas).update(time, x, past);
    return scene.children.filter((o) => o.name === 'tram' && o.visible).length;
  };

  test('out by day near the station, not in 1975 (Tvärbanan opened in 2000), at night or far off', () => {
    expect(shown(noon, cx, false)).toBe(1);
    expect(shown(noon, cx, true)).toBe(0);
    expect(shown(noon - 9 * 3600, cx, false)).toBe(0);
    expect(shown(noon, cx + 2000, false)).toBe(0);
  });

  test('mostly A35s with A32s among them, and a run changes kind from trip to trip', () => {
    const kinds = Array.from({ length: 30 }, (_, n) => tramKind(n));
    expect(kinds.filter((k) => k === 'a35').length).toBe(20);
    expect(tramKind(-1)).toBe('a32');
    const scene = new Scene();
    const trams = new Trams(scene, [{ cx, tram }], noCanvas);
    const geometries = new Set<unknown>();
    for (let n = 0; n < 3; n++) {
      trams.update(noon + n * TRAM_TIMES.cycle, cx, false);
      for (const o of scene.children) if (o.name === 'tram' && o.visible) geometries.add((o as Mesh).geometry);
    }
    expect(geometries.size).toBe(2);
  });

  test('their displays say line 30 and where they go: out of the tunnel to Sickla, back toward Solna station', () => {
    expect(tramDestination(tram, false)).toBe('30 Sickla');
    expect(tramDestination(tram, true)).toBe('30 Solna station');
    const scene = new Scene();
    new Trams(scene, [{ cx, tram }], noCanvas);
    const trams = scene.children.filter((o) => o.name === 'tram');
    expect(trams.map((o) => o.children.filter((c) => c.name === 'tram display').length)).toEqual([1, 1]);
  });
});
