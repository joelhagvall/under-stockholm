import { describe, expect, test } from 'bun:test';
import { Mesh, MeshBasicMaterial, RepeatWrapping, Scene, Vector3 } from 'three';
import { isTramLine, NETWORK } from '../src/game/line';
import { TRAM_LINE } from '../src/game/lines/tvarbanan';
import { Physics } from '../src/game/physics';
import { Fares } from '../src/game/fares';
import { planTrip } from '../src/game/trip';
import { walkwayPartners } from '../src/game/routes';
import { isIslandTramStop, platformEdgeZ, stationPlatforms, stationTrackZ, trainDoorSide, tramTrackAbsZ } from '../src/game/tramLayout';
import { withoutSigns } from '../src/game/gfx/signs';
import { hallWalkwayDoors } from '../src/game/world/station';
import { tramNameSignTransform, tramStationSteps } from '../src/game/world/tramStop';
import { tramBoreHalfW } from '../src/game/world/tramTrack';
import { KOLARE_STRIPES } from '../src/game/world/details/tram';
import { A35, CAB_DEPTH, PLATFORM_Y, TRAM_BELLOWS_HALF_W, TRAM_GAUGE } from '../src/game/layout';
import { lineStock, stockCabX, stockInner, stockOf, trainModel } from '../src/game/trainModel';

/** Minimal canvas shim for headless Bun tests that construct Three CanvasTextures. */
function withMockCanvas<T>(fn: () => T): T {
  const prev = (globalThis as { document?: unknown }).document;
  if (prev) return fn();
  const noop = () => {};
  const ctx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', font: '', textAlign: 'left', textBaseline: 'alphabetic',
    globalCompositeOperation: 'source-over',
    fillRect: noop, clearRect: noop, strokeRect: noop, fillText: noop, strokeText: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arc: noop, roundRect: noop, quadraticCurveTo: noop, bezierCurveTo: noop, fill: noop, stroke: noop,
    save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    measureText: (s: string) => ({ width: s.length * 10 }),
  };
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
  };
  try { return fn(); } finally { (globalThis as { document?: unknown }).document = prev; }
}

const tramLineIdx = NETWORK.lines.findIndex((l) => isTramLine(l));
const tramIndices = NETWORK.stations.flatMap((s, i) => (s.line === tramLineIdx ? [i] : []));

describe('Tvärbanan geometry, doors, tracks and bore clearance', () => {
  test('all 28 stops open doors strictly toward the platform in both directions with right-hand traffic', () => {
    expect(tramIndices.length).toBe(28);
    for (const idx of tramIndices) {
      const def = NETWORK.stations[idx];
      const slabs = stationPlatforms(TRAM_LINE, def);
      for (const dir of [1, -1] as const) {
        // Right-hand traffic: +x outbound runs on +z, -x inbound runs on -z.
        const z = stationTrackZ(TRAM_LINE, def, dir);
        expect(Math.sign(z), `${def.name} dir=${dir} right-hand`).toBe(dir);
        const side = trainDoorSide(TRAM_LINE, def, dir);
        const expected = isIslandTramStop(def.tramStop!) ? -dir : dir;
        expect(side, `${def.name} dir=${dir} doorSide`).toBe(expected);
        const edge = platformEdgeZ(TRAM_LINE, def, dir);
        // The platform edge sits on the door side of the track center within the car clearance envelope (1.40 m vs 1.325 m car half-width).
        expect(Math.sign(edge - z), `${def.name} dir=${dir} edge on door side`).toBe(side);
        expect(Math.abs(edge - z), `${def.name} dir=${dir} gap`).toBeCloseTo(1.4, 1);
        // At least one platform slab owns this edge.
        expect(slabs.some((s) => s.edges.some((e) => Math.abs(e - edge) < 0.05)), `${def.name} has platform slab at edge`).toBe(true);
      }
    }
  });

  test('tunnel bore half-width clears car envelope by >= 0.4 m at every stop and splay', () => {
    for (const idx of tramIndices) {
      const x = NETWORK.x[idx];
      const absZ = tramTrackAbsZ(NETWORK, x);
      const clearance = tramBoreHalfW(absZ) - (absZ + A35.halfWidth);
      expect(clearance, `${NETWORK.stations[idx].name} bore clearance`).toBeGreaterThanOrEqual(0.4);
    }
  });

  test('all 28 Tvärbanan stops build with zero ticket halls, zero gates, zero escalators, and >= 4 validators', () => {
    withMockCanvas(() => {
      const physics = new Physics();
      for (const idx of tramIndices) {
        const gen = tramStationSteps(physics, NETWORK, idx, NETWORK.x[idx], true, null);
        let res = gen.next();
        while (!res.done) res = gen.next();
        const { info } = res.value;
        expect(info.halls.length, `${info.name} has no ticket hall`).toBe(0);
        expect(info.escalators.length, `${info.name} has no escalator`).toBe(0);
        expect(info.tram?.validators.length, `${info.name} has validator posts`).toBeGreaterThanOrEqual(4);
      }
    });
  });

  test('rolling stock assignment matches line 30 (2/3 A35, 1/3 A32) and line 31 (single-car A35)', () => {
    expect(lineStock('tram', 0, '31')).toBe('a35s');
    expect(lineStock('tram', 2, '31')).toBe('a35s');
    const stocks = [0, 1, 2, 3, 4, 5].map((slot) => lineStock('tram', slot, '30'));
    expect(stocks.filter((s) => s === 'a35').length).toBe(4);
    expect(stocks.filter((s) => s === 'a32').length).toBe(2);
  });

  test('Nils Kölare walls have distinct stripe compositions across all 8 keys (including ÅrstabergA & B)', () => {
    const keys = ['Globen', 'Linde', 'Valla torg', 'Årstafältet', 'ÅrstabergA', 'ÅrstabergB', 'StoraEssingen', 'Alvik'] as const;
    const signatures = new Set<string>();
    for (const k of keys) {
      const stripes = KOLARE_STRIPES[k];
      expect(stripes.length, `${k} has stripes`).toBeGreaterThan(8);
      signatures.add(stripes.map(([c, f]) => `${c.toString(16)}:${f}`).join(','));
    }
    expect(signatures.size).toBe(keys.length);
  });
});

describe('Tvärbanan interchanges, trip planner, 1975 era and fare validation', () => {
  test('every Tvärbanan interchange door on the metro/commuter side sits on the unpaid side (a = 16)', () => {
    for (const idx of tramIndices) {
      const partners = walkwayPartners(NETWORK.stations, idx);
      for (const p of partners) {
        const partnerPartners = walkwayPartners(NETWORK.stations, p.to).map((q) => ({
          to: q.to,
          named: q.named,
          unpaid: isTramLine(NETWORK.lines[NETWORK.stations[q.to].line]),
        }));
        const hasPassage = Boolean(NETWORK.stations[p.to].passage);
        const filtered = partnerPartners.filter((q) => q.named || !hasPassage);
        const doors = hallWalkwayDoors(partnerPartners, hasPassage, undefined, 7);
        const slotIdx = filtered.findIndex((q) => q.to === idx);
        expect(slotIdx, `${NETWORK.stations[p.to].name} -> ${NETWORK.stations[idx].name}`).toBeGreaterThanOrEqual(0);
        expect(doors[slotIdx]?.a, `${NETWORK.stations[p.to].name} tram door on unpaid side`).toBe(16);
      }
    }
  });

  test('trip planner routes across all key Tvärbanan journeys and hides Tvärbanan in 1975', () => {
    const sicklaToBromma = planTrip(NETWORK, 'Sickla', 'Bromma flygplats');
    expect(sicklaToBromma).not.toBeNull();
    expect(sicklaToBromma!.legs.length).toBe(2);
    expect(['Alviks strand', 'Alvik', 'Johannesfred', 'Norra Ulvsunda']).toContain(NETWORK.stations[sicklaToBromma!.legs[0].to].name);

    const farstaToSolna = planTrip(NETWORK, 'Farsta strand', 'Solna station');
    expect(farstaToSolna).not.toBeNull();
    expect(farstaToSolna!.legs.some((l) => isTramLine(NETWORK.lines[l.line]))).toBe(true);

    const hasselbyToLiljeholmen = planTrip(NETWORK, 'Hässelby strand', 'Liljeholmen');
    expect(hasselbyToLiljeholmen).not.toBeNull();
    expect(hasselbyToLiljeholmen!.legs.length).toBeGreaterThanOrEqual(2);

    const sundbybergToSolna = planTrip(NETWORK, 'Sundbybergs centrum', 'Solna station');
    expect(sundbybergToSolna).not.toBeNull();
    expect(sundbybergToSolna!.legs.length).toBe(1);
    expect(isTramLine(NETWORK.lines[sundbybergToSolna!.legs[0].line])).toBe(true);

    // 1975: Tvärbanan opened 8 January 2000, so Sickla and Bromma flygplats are unreachable.
    expect(planTrip(NETWORK, 'Sickla', 'Bromma flygplats', { past: true })).toBeNull();
    expect(planTrip(NETWORK, 'Slussen', 'Sickla', { past: true })).toBeNull();
    expect(planTrip(NETWORK, 'Slussen', 'Alvik', { past: true })).not.toBeNull();
  });

  test('Slussen -> Gullmarsplan Tvärbanan validator charges 42 kr once within 75 minutes, and expired riders fail check', () => {
    withMockCanvas(() => {
      const physics = new Physics();
      const gIdx = NETWORK.stations.findIndex((s) => s.name === 'Gullmarsplan' && isTramLine(NETWORK.lines[s.line]));
      const gen = tramStationSteps(physics, NETWORK, gIdx, NETWORK.x[gIdx], true, null);
      let res = gen.next();
      while (!res.done) res = gen.next();
      const station = res.value.info;

      const start = 1000;
      const scene = new Scene();
      const fares = new Fares(scene, physics, [station], [], start, {
        say: () => {},
        notice: () => {},
        escort: () => {},
      });
      // Simulate expired ticket (past 75 min), then tap validator post once -> charges 42 kr, valid for 75 min.
      fares.update(0.016, start + 80 * 60, station.spawn, null, [], null);
      expect(fares.valid).toBe(false);
      const validator = fares.interactables.find((it) => it.pos.distanceTo(station.tram!.validators[0].pos) < 0.1)!;
      expect(validator).toBeDefined();
      const firstTap = validator.act();
      expect(firstTap).toContain('42');
      expect(fares.valid).toBe(true);
      // Transfer tap 15 minutes later does NOT double-charge!
      fares.update(0.016, start + 95 * 60, station.spawn, null, [], null);
      const secondTap = validator.act();
      expect(secondTap).not.toContain('42');
      expect(fares.valid).toBe(true);
    });
  });

  test('no sign mesh in a built tram stop keeps a 1x1 px dry-pass texture (Opus 5.5 regression guard)', () => {
    withMockCanvas(() => {
      const physics = new Physics();
      const lindeIdx = NETWORK.stations.findIndex((s) => s.name === 'Linde' && isTramLine(NETWORK.lines[s.line]));
      const drain = (dry: boolean) => {
        const gen = tramStationSteps(physics, NETWORK, lindeIdx, NETWORK.x[lindeIdx], dry, null);
        let res = gen.next();
        while (!res.done) res = gen.next();
        return res.value;
      };
      // First run a dry pass with `withoutSigns()` exactly as `World` does on boot, then build live.
      withoutSigns(() => drain(true));
      const { group } = drain(false);
      let checkedTextures = 0;
      group.traverse((obj) => {
        if (!(obj instanceof Mesh)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          const map = (mat as MeshBasicMaterial).map;
          const img = map?.image as { width?: number; height?: number } | undefined;
          if (img && typeof img.width === 'number' && typeof img.height === 'number') {
            checkedTextures++;
            expect(img.width, `sign texture width on ${obj.name || 'mesh'}`).toBeGreaterThan(1);
            expect(img.height, `sign texture height on ${obj.name || 'mesh'}`).toBeGreaterThan(1);
          }
        }
      });
      expect(checkedTextures).toBeGreaterThan(10);
    });
  });

  test('no upward-facing exterior surface inside any tram lies above FLOOR (Opus 5.5 regression guard)', () => {
    withMockCanvas(() => {
      for (const variant of ['a35', 'a35s', 'a32'] as const) {
        const stock = stockOf(variant);
        const ext = trainModel(variant).exterior;
        const pos = ext.getAttribute('position');
        const idx = ext.getIndex();
        const inner = stockInner(stock) - 0.02;
        const cabX = stockCabX(stock);
        const a = new Vector3(), b = new Vector3(), c = new Vector3();
        const ab = new Vector3(), ac = new Vector3(), n = new Vector3();
        const triCount = idx ? idx.count / 3 : pos.count / 3;
        for (let t = 0; t < triCount; t++) {
          const i0 = idx ? idx.getX(t * 3) : t * 3;
          const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
          a.fromBufferAttribute(pos, i0);
          b.fromBufferAttribute(pos, i1);
          c.fromBufferAttribute(pos, i2);
          const cx = (a.x + b.x + c.x) / 3;
          const cy = (a.y + b.y + c.y) / 3;
          const cz = (a.z + b.z + c.z) / 3;
          if (Math.abs(cx) >= cabX || Math.abs(cz) >= inner) continue;
          if (stock.couplings.some((cp) => Math.abs(cx - cp) < CAB_DEPTH)) continue;
          if (cy >= 1.8) continue;
          ab.subVectors(b, a);
          ac.subVectors(c, a);
          n.crossVectors(ab, ac).normalize();
          if (n.y > 0.5) {
            expect(Math.max(a.y, b.y, c.y), `${variant} exterior floor protrusion at x=${cx.toFixed(2)}, z=${cz.toFixed(2)}`).toBeLessThanOrEqual(PLATFORM_Y - 0.005);
          }
        }
      }
    });
  });

  test('angled tram stop name signs are perpendicular to their post row for both faceZ = 1 and faceZ = -1', () => {
    for (const faceZ of [1, -1] as const) {
      const { postDir, normal } = tramNameSignTransform(faceZ);
      expect(Math.abs(postDir.dot(normal)), `faceZ=${faceZ} perpendicularity`).toBeLessThan(1e-6);
      expect(normal.length()).toBeCloseTo(1, 5);
      expect(normal.z * faceZ).toBeGreaterThan(0);
    }
  });

  test('built stop layers at far world x keep float32 UV quantization step under 0.25 px (Opus 5.5 regression guard)', () => {
    withMockCanvas(() => {
      const physics = new Physics();
      const globenIdx = NETWORK.stations.findIndex((s) => s.name === 'Globen' && isTramLine(NETWORK.lines[s.line]));
      const gen = tramStationSteps(physics, NETWORK, globenIdx, NETWORK.x[globenIdx], false, null);
      let res = gen.next();
      while (!res.done) res = gen.next();
      const { group } = res.value;
      const ulp32 = (v: number): number => {
        const a = Math.abs(v);
        if (a === 0) return 0;
        const exp = Math.floor(Math.log2(a));
        return Math.pow(2, exp - 23);
      };
      let checkedLayers = 0;
      group.traverse((obj) => {
        if (!(obj instanceof Mesh)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const uv = obj.geometry?.getAttribute?.('uv');
        if (!uv) return;
        for (const mat of mats) {
          const map = (mat as MeshBasicMaterial).map;
          if (!map || map.wrapS !== RepeatWrapping) continue;
          const img = map.image as { width?: number } | undefined;
          const texW = img?.width && img.width > 1 ? img.width : 256;
          let maxU = 0;
          for (let i = 0; i < uv.count; i++) maxU = Math.max(maxU, Math.abs(uv.getX(i)));
          const pxStep = ulp32(maxU) * map.repeat.x * texW;
          checkedLayers++;
          expect(pxStep, `UV float32 step on ${obj.name || 'layer'} (maxU=${maxU.toFixed(1)})`).toBeLessThan(0.25);
        }
      });
      expect(checkedLayers).toBeGreaterThanOrEqual(4);
    });
  });

  test('every elevated embankment tram stop has grounded vertical railing posts down to platform/deck level', () => {
    withMockCanvas(() => {
      const physics = new Physics();
      const elevated = tramIndices.filter((i) => (NETWORK.stations[i].tramStop?.embankment ?? 0) > 0);
      expect(elevated.length).toBeGreaterThanOrEqual(3);
      for (const idx of elevated) {
        const def = NETWORK.stations[idx];
        const spec = def.tramStop!;
        const island = isIslandTramStop(spec);
        const edgeOut = island ? TRAM_GAUGE.island.trackZ + 2.2 : TRAM_GAUGE.side.edge + TRAM_GAUGE.side.depth;
        const baseY = island ? TRAM_GAUGE.railY - 0.18 : PLATFORM_Y;
        const gen = tramStationSteps(physics, NETWORK, idx, NETWORK.x[idx], false, null);
        let res = gen.next();
        while (!res.done) res = gen.next();
        const { group } = res.value;
        // Check that both +edgeOut and -edgeOut have vertices at baseY AND at PLATFORM_Y + 1.05 (grounded posts!).
        for (const side of [-1, 1] as const) {
          const targetZ = side * edgeOut;
          let lowHits = 0;
          let highHits = 0;
          group.traverse((obj) => {
            if (!(obj instanceof Mesh)) return;
            const pos = obj.geometry?.getAttribute?.('position');
            if (!pos) return;
            for (let i = 0; i < pos.count; i++) {
              const z = pos.getZ(i);
              if (Math.abs(z - targetZ) > 0.06) continue;
              const y = pos.getY(i);
              if (Math.abs(y - baseY) < 0.05) lowHits++;
              if (Math.abs(y - (PLATFORM_Y + 1.05)) < 0.05) highHits++;
            }
          });
          expect(lowHits, `${def.name} side=${side} railing posts grounded at y=${baseY}`).toBeGreaterThan(20);
          expect(highHits, `${def.name} side=${side} railing top bar`).toBeGreaterThan(20);
        }
      }
    });
  });

  test('tram articulation bellows keep a flat bottom hem at the same height across all rings', () => {
    withMockCanvas(() => {
      for (const variant of ['a35', 'a35s', 'a32'] as const) {
        const stock = stockOf(variant);
        const ext = trainModel(variant).exterior;
        const pos = ext.getAttribute('position');
        const expectedBottom = stock.railY + 0.20;
        for (const gx of stock.articulations) {
          const ringMins = new Map<number, number>();
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i);
            if (Math.abs(x - gx) > TRAM_BELLOWS_HALF_W + 0.005) continue;
            if (Math.abs(z) < stock.halfWidth - 0.12) continue;
            const key = Math.round(x * 100);
            const y = pos.getY(i);
            const prev = ringMins.get(key);
            if (prev === undefined || y < prev) ringMins.set(key, y);
          }
          expect(ringMins.size, `${variant} bellows rings at gx=${gx}`).toBeGreaterThanOrEqual(5);
          for (const [key, minY] of ringMins) {
            expect(Math.abs(minY - expectedBottom), `${variant} bellows ring x=${key / 100} bottom y`).toBeLessThan(0.015);
          }
        }
      }
    });
  });
});
