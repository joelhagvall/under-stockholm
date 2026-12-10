import { expect, test } from 'bun:test';
import type { InstancedMesh, Mesh, Points } from 'three';
import { combineRetry, judgeFps, LIMITS, type Baseline } from '../scripts/check';
import type { Result } from '../scripts/fps';
import { era } from '../src/game/era';
import { figureMesh } from '../src/game/figures';
import { MeshBuilder } from '../src/game/gfx/builder';
import { rgb } from '../src/game/gfx/color';
import { createCanvasSign, withoutSigns } from '../src/game/gfx/signs';
import { C30, DOOR_HALF_W, TRAIN_JOINT_HALF_W, X1, X60 } from '../src/game/layout';
import { NETWORK, networkServices, networkSlots } from '../src/game/line';
import { Operations } from '../src/game/operations';
import { loadRapier, Physics } from '../src/game/physics';
import { aisleCenter, L, NOSE, seatBays, trainModel, W, WIN_HI, WIN_LO, X1_SCREEN } from '../src/game/trainModel';
import { buildBridge } from '../src/game/world/city';
import { buildClutter } from '../src/game/world/clutter';
import { escalatorSteps } from '../src/game/world/escalator';
import { openTrackSteps } from '../src/game/world/outdoor';
import { Section } from '../src/game/world/section';
import { archProfile, extrudeRock } from '../src/game/world/shapes';
import { buildStation } from '../src/game/world/station';
import { streetOsmSteps, type StreetFile } from '../src/game/world/streetOsm';

function triCount(mesh: { geometry: { index: { count: number } | null; getAttribute(name: string): { count: number } } }): number {
  return (mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.getAttribute('position').count) / 3;
}

test('figure capsule geometry stays within the low-poly budget', () => {
  const mesh = figureMesh(1);
  // Stylized low-poly capsules (1x6 = 36 tris/part, down from 3x8 = 112).
  expect(triCount(mesh)).toBeLessThanOrEqual(40);
});

test('escalator steps, handrails and dry pass stay within geometry budgets', () => {
  const phys = new Physics();
  const section = new Section('esc-budget', rgb(0x555555));
  const gen = escalatorSteps(section, phys, 0, 1, 14, true);
  while (!gen.next().done) { /* drain */ }
  // Textured step with yellow trims instead of dozens of 3 mm groove boxes.
  expect(section.extras.children.length).toBe(2);
  for (const child of section.extras.children) {
    const flight = child as InstancedMesh;
    expect(triCount(flight)).toBeLessThanOrEqual(32);
    expect(flight.frustumCulled).toBe(true);
    expect(flight.boundingSphere).not.toBeNull();
  }
  expect(section.lit.vertexCount / 3).toBeLessThanOrEqual(4_500);

  // Dry world pass must not allocate escalator step or handrail geometry.
  const dry = new Section('esc-dry', rgb(0x555555), true);
  const dryGen = escalatorSteps(dry, phys, 0, 1, 14, true);
  while (!dryGen.next().done) { /* drain */ }
  expect(dry.lit.vertexCount).toBe(0);
  expect(dry.extras.children.length).toBe(0);
});

test('tiled and rock station vaults stay within triangle budgets', () => {
  const tiled = new MeshBuilder();
  extrudeRock(tiled, archProfile(0, 9.5, 4.5, 6.2, 0, 16, 1.2), 0, 140, { seed: 1, step: 2.0, amp: 0, smooth: true }, rgb(0xffffff));
  expect(tiled.vertexCount / 3).toBeLessThanOrEqual(5_000);

  const rock = new MeshBuilder();
  extrudeRock(rock, archProfile(0, 9.5, 4.5, 6.2, 0, 24, 1.0), 0, 140, { seed: 1, step: 0.9, amp: 0.35 }, rgb(0xffffff));
  expect(rock.vertexCount / 3).toBeLessThanOrEqual(14_000);
});

test('open-air city bridge geometry avoids redundant subdivision', () => {
  const phys = new Physics();
  const s = new Section('city-budget', rgb(0xffffff), false, true);
  buildBridge(s, phys, 0, 200, 13.5, [-10, -3.5, 3.5, 10]);
  expect(s.lit.vertexCount / 3).toBeLessThanOrEqual(16_000);
});

test('withoutSigns reuses a single blank sign instead of allocating per-station canvases', () => {
  let canvases = 0;
  const prev = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') canvases++;
      return { width: 0, height: 0, getContext: () => ({}) };
    },
  };
  try {
    const signs = withoutSigns(() => Array.from({ length: 50 }, () => createCanvasSign(1024, 320)));
    expect(canvases).toBeLessThanOrEqual(1);
    for (const s of signs) expect(s).toBe(signs[0]);
  } finally {
    if (prev === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prev;
  }
});

test('Operations stop index matches full-network schedule queries', () => {
  const lineServices = networkServices(NETWORK);
  const timetables = lineServices.flatMap((s) => s.timetables);
  const slots = networkSlots(NETWORK, lineServices);
  const ops = new Operations({ slots, timetables });
  const noon = Date.UTC(2026, 0, 14, 11, 0, 0) / 1000;
  // Shared station (Slussen), blue trunk (T-Centralen) and commuter station all resolve next arrivals.
  for (const station of [0, 1, 31, 32]) {
    for (const track of [1, 2] as const) {
      const next = ops.nextArrivals(noon, station, track, 2);
      expect(next.length).toBeGreaterThan(0);
      if (next.length === 2) expect(next[1].eta).toBeGreaterThan(next[0].eta);
    }
  }
});

/** Runs `fn` with a stand-in `document` whose canvases draw nothing, so models and textures build headless. */
async function withCanvasStub<T>(fn: () => T | Promise<T>): Promise<T> {
  const noop = () => {};
  const ctx = new Proxy({}, {
    get: (_, prop) => prop === 'measureText' ? () => ({ width: 10 })
      : prop === 'createLinearGradient' || prop === 'createRadialGradient' ? () => ({ addColorStop: noop })
      : prop === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
      : prop === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
      : noop,
  });
  const prev = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
  };
  try {
    return await fn();
  } finally {
    if (prev === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prev;
  }
}

test('train models stay within exterior, interior and glass triangle budgets', async () => {
  await withCanvasStub(() => {
    for (const variant of ['c20', 'c30', 'x60', 'x1', 'retro', 'retro30', 'silver'] as const) {
      const model = trainModel(variant);
      const extTris = (model.exterior.index ? model.exterior.index.count : model.exterior.getAttribute('position').count) / 3;
      const glassTris = (model.glass.index ? model.glass.index.count : model.glass.getAttribute('position').count) / 3;
      let interiorTris = 0;
      model.interior.traverse((o) => {
        const mesh = o as Mesh;
        if (mesh.isMesh && mesh.geometry) interiorTris += triCount(mesh);
      });
      expect(extTris, `${variant} exterior triangles`).toBeLessThanOrEqual(10_500);
      expect(interiorTris, `${variant} interior triangles`).toBeLessThanOrEqual(32_000);
      expect(glassTris, `${variant} glass triangles`).toBeLessThanOrEqual(600);
    }
  });
});

test('the time machine turns the commuter trains into X1s and back, and the metro into its old stock', async () => {
  await withCanvasStub(async () => {
    const { Train } = await import('../src/game/train');
    const { Crowd } = await import('../src/game/crowd');
    const { CabinLife } = await import('../src/game/cabin');
    const body = (t: InstanceType<typeof Train>) => (t.group.children[0] as Mesh).geometry;
    for (const [today, past] of [['x60', 'x1'], ['c30', 'retro30'], ['c20', 'retro']] as const) {
      const train = new Train(new Physics(), 7, today, true, false);
      expect(body(train)).toBe(trainModel(today).exterior);
      train.setLook('retro');
      expect(body(train), `${today} in 1975`).toBe(trainModel(past).exterior);
      train.setLook('c20');
      expect(body(train), `${today} back from 1975`).toBe(trainModel(today).exterior);
    }
    // A train constructed directly in its 1975 look still returns to its matching modern stock.
    const bornX1 = new Train(new Physics(), 9, 'x1', true, false);
    bornX1.setLook('c20');
    expect(bornX1.stock).toBe(X60);
    expect(body(bornX1)).toBe(trainModel('x60').exterior);
    // Switching X60 -> X1 moves the rolling can into the shifted aisle, keeps onboard props by real X1 doors,
    // and rebuilds and places the train's Rapier colliders at its world pose.
    const physics = new Physics(await loadRapier());
    const commuter = new Train(physics, 11, 'x60', true, true);
    commuter.place(1200, 4);
    const crowd = new Crowd([0], [commuter]);
    const cabin = new CabinLife([commuter]);
    commuter.setLook('retro');
    crowd.setSeating();
    cabin.setSeating();
    expect(commuter.stock).toBe(X1);
    let colliders = 0;
    physics.world.forEachCollider((c) => {
      colliders++;
      expect(Math.abs(c.translation().x - 1200)).toBeLessThan(L + 5);
    });
    expect(colliders).toBeGreaterThan(0);
    const can = commuter.aboard.children[0];
    expect(can.position.z).toBeCloseTo(aisleCenter('x1'), 4);
    for (const bay of seatBays('x1')) {
      if (bay.side > 0) expect(can.position.z + 0.04).toBeLessThan(bay.z);
      else expect(can.position.z - 0.04).toBeGreaterThan(-bay.z);
    }
    const pram = commuter.group.children.find((c) => c.type === 'Mesh' && Math.abs(c.position.z + 1.02) < 0.01);
    expect(pram).toBeDefined();
    expect(X1.doors.some((d) => Math.abs(d - pram!.position.x) < 0.3)).toBe(true);

    // Real Rapier walk test inside the relaid X1: the player capsule walks cleanly down the shifted aisle, is stopped
    // by the coupled cab at x = +23, boards through an open X1 door, and can pass x = +23 again back in X60.
    const R = physics.R;
    const capsule = physics.world.createCollider(R.ColliderDesc.capsule(0.55, 0.3));
    const ctrl = physics.world.createCharacterController(0.02);
    const walk = (dx: number, dz: number, steps: number) => {
      physics.world.step();
      for (let i = 0; i < steps; i++) {
        ctrl.computeColliderMovement(capsule, { x: dx, y: 0, z: dz });
        const m = ctrl.computedMovement();
        const t = capsule.translation();
        capsule.setTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
      }
      return capsule.translation();
    };
    const floorY = 1.1 + 0.85;
    capsule.setTranslation({ x: 1200 - 18, y: floorY, z: 4 + aisleCenter('x1') });
    const afterWalk = walk(0.25, 0, 144);
    expect(afterWalk.x - 1200, 'walk along X1 middle unit').toBeGreaterThan(17);
    // Continuing into the coupled cab at +23 must stop at the bulkhead, not pass through.
    const atCab = walk(0.25, 0, 40);
    expect(atCab.x - 1200, 'stopped by X1 coupled cab').toBeLessThan(21);
    // Boarding through an open X1 doorway on the +z side works.
    commuter.setDoors(1, 1);
    const doorX = X1.doors[0];
    capsule.setTranslation({ x: 1200 + doorX, y: floorY, z: 4 + W + 0.45 });
    const boarded = walk(0, -0.1, 20);
    expect(boarded.z - 4, 'walked in through open X1 door').toBeLessThan(W - 0.6);
    // Back in X60 the coupling at +23 is gone and the player walks straight past it.
    commuter.setLook('c20');
    capsule.setTranslation({ x: 1200 + 18, y: floorY, z: 4 });
    const past23 = walk(0.25, 0, 40);
    expect(past23.x - 1200, 'walk past x=+23 back in X60').toBeGreaterThan(26);
  });
});

test('X1 window posts stay clear of doorways and its cab lining stays clear of its wide windscreens', async () => {
  await withCanvasStub(() => {
    const model = trainModel('x1');
    const checkGeometry = (geo: Mesh['geometry'], label: string) => {
      const pos = geo.getAttribute('position');
      const idx = geo.index;
      const triN = (idx ? idx.count : pos.count) / 3;
      let checked = 0;
      for (let t = 0; t < triN; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        const xs = [pos.getX(i0), pos.getX(i1), pos.getX(i2)];
        const ys = [pos.getY(i0), pos.getY(i1), pos.getY(i2)];
        const zs = [pos.getZ(i0), pos.getZ(i1), pos.getZ(i2)];
        const minY = Math.min(...ys), maxY = Math.max(...ys);
        const minAbsZ = Math.min(...zs.map(Math.abs));
        // Wall posts sit in the window band at the outer side walls: none may project into a doorway.
        if (minY >= WIN_LO - 0.01 && maxY <= WIN_HI + 0.01 && minAbsZ > W - 0.16) {
          checked++;
          const cx = (xs[0] + xs[1] + xs[2]) / 3;
          for (const d of X1.doors) {
            expect(Math.abs(cx - d), `${label} triangle at x=${cx.toFixed(2)} inside door ${d}`).toBeGreaterThanOrEqual(DOOR_HALF_W - 0.06);
          }
        }
      }
      return checked;
    };
    expect(checkGeometry(model.exterior, 'x1 exterior')).toBeGreaterThan(0);
    let interiorChecked = 0;
    let windscreenBlocked = 0;
    model.interior.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      interiorChecked += checkGeometry(mesh.geometry, 'x1 interior');
      const pos = mesh.geometry.getAttribute('position');
      const idx = mesh.geometry.index;
      const triN = (idx ? idx.count : pos.count) / 3;
      for (let t = 0; t < triN; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        const ax = (Math.abs(pos.getX(i0)) + Math.abs(pos.getX(i1)) + Math.abs(pos.getX(i2))) / 3;
        const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;
        const az = (Math.abs(pos.getZ(i0)) + Math.abs(pos.getZ(i1)) + Math.abs(pos.getZ(i2))) / 3;
        if (ax > L + NOSE - 0.09 && cy > X1_SCREEN.y0 + 0.05 && cy < X1_SCREEN.y1 - 0.05 && az < X1_SCREEN.z - 0.02) {
          windscreenBlocked++;
        }
      }
    });
    expect(interiorChecked).toBeGreaterThan(0);
    expect(windscreenBlocked).toBe(0);
    // Neither X1 nor C30 may project interior floor, walls or ceiling across the open gap between coupled units.
    for (const [variant, stock] of [['x1', X1], ['c30', C30]] as const) {
      let leaked = 0;
      trainModel(variant).interior.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        const pos = mesh.geometry.getAttribute('position');
        const idx = mesh.geometry.index;
        const triN = (idx ? idx.count : pos.count) / 3;
        for (let t = 0; t < triN; t++) {
          const i0 = idx ? idx.getX(t * 3) : t * 3;
          const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
          const minX = Math.min(pos.getX(i0), pos.getX(i1), pos.getX(i2));
          const maxX = Math.max(pos.getX(i0), pos.getX(i1), pos.getX(i2));
          for (const c of stock.couplings) {
            if (minX < c + TRAIN_JOINT_HALF_W - 0.01 && maxX > c - TRAIN_JOINT_HALF_W + 0.01) leaked++;
          }
        }
      });
      expect(leaked, `${variant} interior geometry bridging coupling gap`).toBe(0);
    }
    // The X1's upper white line reaches all the way to both ends (±L) to meet the nose, and all nose stripe quads face outward.
    const ext = model.exterior;
    const ePos = ext.getAttribute('position'), eCol = ext.getAttribute('color'), eNorm = ext.getAttribute('normal');
    let highMinX = Infinity, highMaxX = -Infinity, noseStripeVerts = 0;
    for (let i = 0; i < ePos.count; i++) {
      if (eCol.getX(i) < 0.75 || eCol.getY(i) < 0.75 || eCol.getZ(i) < 0.75) continue;
      const x = ePos.getX(i), y = ePos.getY(i), z = ePos.getZ(i);
      if (y > 3.05 && y < 3.15 && Math.abs(z) > W + 0.01 && Math.abs(x) <= L + 1e-4) {
        if (x < highMinX) highMinX = x;
        if (x > highMaxX) highMaxX = x;
      }
      if (Math.abs(x) > L + 0.02) {
        noseStripeVerts++;
        if (Math.abs(Math.abs(x) - (L + NOSE + 0.012)) < 0.002) {
          expect(eNorm.getX(i) * Math.sign(x), `front stripe normal at x=${x}`).toBeGreaterThan(0.9);
        } else {
          expect(eNorm.getZ(i) * Math.sign(z), `nose side stripe normal at x=${x}, z=${z}`).toBeGreaterThan(0.5);
        }
      }
    }
    expect(highMinX).toBeCloseTo(-L, 3);
    expect(highMaxX).toBeCloseTo(L, 3);
    expect(noseStripeVerts).toBeGreaterThan(0);
  });
});

test('dry-pass station build allocates zero meshes and full underground station stays within mesh budget', () => {
  const noop = () => {};
  const makeCtx = () => {
    const state: Record<string, unknown> = { font: '16px sans-serif', fillStyle: '#000', strokeStyle: '#000', textAlign: 'left', textBaseline: 'alphabetic', lineWidth: 1, globalAlpha: 1 };
    return new Proxy(state, {
      get(target, prop: string) {
        if (prop in target) return target[prop];
        if (prop === 'measureText') return (s: string) => ({ width: String(s).length * 8 });
        if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop: noop });
        if (prop === 'createImageData' || prop === 'getImageData') return (_a: number, _b: number, w = 1, h = 1) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)) });
        return noop;
      },
      set(target, prop: string, val) { target[prop] = val; return true; },
    });
  };
  const prev = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({ width: 256, height: 128, getContext: () => makeCtx() }),
  };
  const countMeshes = (root: { traverse(fn: (o: unknown) => void): void }) => {
    let n = 0;
    root.traverse((o) => { if ((o as { isMesh?: boolean }).isMesh) n++; });
    return n;
  };
  try {
    const dry = withoutSigns(() => buildStation(new Physics(), NETWORK, 0, 0, [-1, 1], null, true));
    expect(countMeshes(dry.group)).toBe(0);
    for (const g of dry.extra) expect(countMeshes(g)).toBe(0);

    const built = buildStation(new Physics(), NETWORK, 0, 0, [-1, 1], null, false);
    expect(countMeshes(built.group)).toBeGreaterThan(0);
    expect(countMeshes(built.group)).toBeLessThanOrEqual(65);
  } finally {
    if (prev === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prev;
  }
});

test('trains, cabin props, headlights and crowd phone glows share geometries and leak zero Rapier colliders across era switches', async () => {
  await withCanvasStub(async () => {
    const { Train } = await import('../src/game/train');
    const { Crowd } = await import('../src/game/crowd');
    const { CabinLife } = await import('../src/game/cabin');
    const { aimLamps, headlightBeam } = await import('../src/game/headlights');
    const physics = new Physics(await loadRapier());
    const trains = [
      new Train(physics, 1, 'x60', true, true),
      new Train(physics, 2, 'x60', true, true),
      new Train(physics, 3, 'c20', true, true),
      new Train(physics, 4, 'c30', true, true),
    ];
    const cabin = new CabinLife(trains);
    const crowd = new Crowd([0], trains);

    // Cabin props share their 4 static geometries across all trains instead of allocating per train.
    const aboardGeos = new Set<unknown>();
    for (const t of trains) t.aboard.traverse((o) => { if ((o as Mesh).isMesh) aboardGeos.add((o as Mesh).geometry); });
    expect(aboardGeos.size).toBeLessThanOrEqual(5);

    // Headlight flare geometries are shared across trains and swapped without mutating per-train buffers.
    const beamA = headlightBeam(L + NOSE, 1.73, 0.83);
    const beamB = headlightBeam(L + NOSE, 1.73, 0.83);
    const flaresOf = (g: ReturnType<typeof headlightBeam>) => (g.children.find((c) => (c as Points).isPoints) as Points).geometry;
    expect(flaresOf(beamA)).toBe(flaresOf(beamB));
    aimLamps(beamA, 1.52, 1.1);
    aimLamps(beamB, 1.52, 1.1);
    expect(flaresOf(beamA)).toBe(flaresOf(beamB));

    // Phone glows share one geometry per seating style across era switches.
    const phonesOf = (t: InstanceType<typeof Train>) => (t.group.children.find((c) => c.name === 'phone-glow') as Points).geometry;
    expect(phonesOf(trains[0])).toBe(phonesOf(trains[1]));

    const collidersBefore = physics.world.colliders.len();
    for (let k = 0; k < 10; k++) {
      for (const t of trains) t.setLook('retro');
      crowd.setSeating();
      cabin.setSeating();
      expect(phonesOf(trains[0])).toBe(phonesOf(trains[1]));
      for (const t of trains) t.setLook('c20');
      crowd.setSeating();
      cabin.setSeating();
      expect(phonesOf(trains[0])).toBe(phonesOf(trains[1]));
    }
    expect(physics.world.colliders.len()).toBe(collidersBefore);
  });
});

test('aborting streetOsmSteps mid-generator removes all Rapier colliders it already created', async () => {
  await withCanvasStub(async () => {
    const physics = new Physics(await loadRapier());
    const file: StreetFile = {
      entrance: null,
      urban: true,
      names: [],
      trees: [],
      buildings: [[120, null, 0, 0, 0, 100, 0, 100, 100, 0, 100]],
      roads: [],
      areas: [],
    };
    const gen = streetOsmSteps(new Section('abort-street', rgb(0x4a4a4a), false, true), physics, file, {
      y: 0, ox: 0, oz: 0, turn: 0, square: { x0: 40, x1: 50, z0: 40, z1: 50 }, clear: [], walk: { x0: -30, x1: 30, z0: -30, z1: 30 }, inflate: 0, seed: 1,
    });
    // Advance until buildings have created colliders, then abort before completion (as World.evict does).
    while (physics.world.colliders.len() === 0) {
      if (gen.next().done) break;
    }
    expect(physics.world.colliders.len()).toBeGreaterThan(0);
    gen.return(undefined as never);
    expect(physics.world.colliders.len()).toBe(0);
  });
});

test('open-air track streaming yields across long stretches and open-air clutter skips poster redraws on era switches', async () => {
  // Stub 2D canvas for facadeTexture() and poster/notice drawing.
  let fillRects = 0;
  const noop = () => {};
  const ctx = new Proxy({ font: '', fillStyle: '', strokeStyle: '', textAlign: 'left', textBaseline: 'alphabetic', lineWidth: 1, globalAlpha: 1 } as Record<string, unknown>, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      if (prop === 'fillRect') return () => { fillRects++; };
      if (prop === 'measureText') return () => ({ width: 20 });
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop: noop });
      return noop;
    },
    set(target, prop: string, val) { target[prop] = val; return true; },
  });
  const prev = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  const prevEra = era.get();
  try {
    const s = new Section('open-yield', rgb(0x4a4a4a), false, true);
    const steps = openTrackSteps(s, new Physics(), 0, 700, 1);
    let yields = 0;
    while (!steps.next().done) yields++;
    // A 700 m open stretch must split into many frame slices so it never stalls a phone frame.
    expect(yields).toBeGreaterThanOrEqual(6);

    // An open-air station without posters must not redraw poster slots when the era changes.
    const clutter = buildClutter(new Section('open-clutter', rgb(0x4a4a4a), false, true), {
      index: 12, cx: 0, exitDir: 1, benches: [], pillars: [], hallX: (a) => a, hallY: 0, hallHalfW: 6, posters: false,
    });
    const epoch = Date.UTC(2026, 8, 23, 8, 5) / 1000;
    clutter.setDay(epoch, false);
    const afterFirst = fillRects;
    era.set(prevEra === '1975' ? 'now' : '1975', false);
    clutter.setDay(epoch, false);
    expect(fillRects).toBe(afterFirst);
  } finally {
    era.set(prevEra, false);
    if (prev === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prev;
  }
});

test('perf gate catches vsync-masked CPU regressions, p99 spikes and dual-failure retries', () => {
  const baseResult: Result = { fps: 60, p95: 16.7, p99: 16.8, slow: 0, worst: 17, hitches: 0, workP95: 4.0, workWorst: 7.0, pixelRatio: 1.5, calls: 70, triangles: 120_000 };
  const baseline: Baseline = { at: '2026-12-09T00:00:00Z', commit: 'test', fps: { phone: { Scene: baseResult } } };

  // Healthy run passes cleanly.
  expect(judgeFps('phone', 'Scene', baseResult, baseline).size).toBe(0);

  // CPU regression masked by 60 Hz vsync (still 60 fps, 16.8 ms p99) is caught by workP95 drift.
  const cpuSlide = judgeFps('phone', 'Scene', { ...baseResult, workP95: 9.5 }, baseline);
  expect(cpuSlide.has('workP95 was')).toBe(true);

  // Tail-frame p99 regression is caught against both floor and baseline.
  const p99Slide = judgeFps('phone', 'Scene', { ...baseResult, p99: LIMITS.fps.phone.p99 + 1 }, baseline);
  expect(p99Slide.has('p99')).toBe(true);
  expect(p99Slide.has('p99 was')).toBe(true);

  // A hitch or slow worst frame on phone is never tolerated.
  expect(judgeFps('phone', 'Scene', { ...baseResult, worst: 55, hitches: 1 }, baseline).has('hitches')).toBe(true);

  // Draw-call and triangle drift are caught tightly.
  expect(judgeFps('phone', 'Scene', { ...baseResult, calls: 85 }, baseline).has('calls')).toBe(true);
  expect(judgeFps('phone', 'Scene', { ...baseResult, triangles: 135_000 }, baseline).has('triangles')).toBe(true);

  // Retry logic: clean second run clears a lone transient hitch, but two failed runs NEVER pass even on different checks.
  const missWorst = new Map([['worst', 'worst frame 80 ms, ceiling 45']]);
  const missSlow = new Map([['slow', '6% of frames over 20 ms, at most 3%']]);
  expect(combineRetry(missWorst, new Map())).toEqual([]);
  expect(combineRetry(missWorst, missSlow)).toEqual(['6% of frames over 20 ms, at most 3%']);
  expect(combineRetry(missWorst, missWorst)).toEqual(['worst frame 80 ms, ceiling 45']);
});
