import { expect, test } from 'bun:test';
import type { InstancedMesh, Mesh } from 'three';
import { figureMesh } from '../src/game/figures';
import { MeshBuilder } from '../src/game/gfx/builder';
import { rgb } from '../src/game/gfx/color';
import { createCanvasSign, withoutSigns } from '../src/game/gfx/signs';
import { NETWORK, networkServices, networkSlots } from '../src/game/line';
import { Operations } from '../src/game/operations';
import { Physics } from '../src/game/physics';
import { trainModel } from '../src/game/trainModel';
import { buildBridge } from '../src/game/world/city';
import { escalatorSteps } from '../src/game/world/escalator';
import { Section } from '../src/game/world/section';
import { archProfile, extrudeRock } from '../src/game/world/shapes';
import { buildStation } from '../src/game/world/station';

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

test('train models stay within exterior, interior and glass triangle budgets', () => {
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
    for (const variant of ['c20', 'c30', 'x60'] as const) {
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
  } finally {
    if (prev === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prev;
  }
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
