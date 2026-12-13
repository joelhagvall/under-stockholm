import { CylinderGeometry, Matrix4, SphereGeometry, Vector3 } from 'three';
import { rgb, type RGB } from '../../gfx/color';
import { cachedCanvasSign, createCanvasSign, fitText, FONT } from '../../gfx/signs';
import { ballastTexture, kolareTileTexture } from '../../gfx/textures';
import { PLATFORM_Y } from '../../layout';
import type { KolareWall } from '../../lines/tvarbanan';
import { a35Nose } from '../../tramFront';
import { oldFacadeTexture } from '../city';
import { facadeTexture } from '../outdoor';
import { place } from '../signage';
import { drawTramGlyph, galvanizedMeshSign } from '../tramStop';
import { TRAM_RAIL_Y } from '../tramTrack';
import type { Detail, DetailSite } from './types';

/**
 * Station-specific landmarks and Nils Kölare's seven striped ceramic tile walls (2000) along SL Tvärbanan.
 * Every colour, facade, roof, rock cut and placement is verified against real Stockholm reference photographs.
 */

const box = (site: DetailSite, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: RGB, cell = 99) =>
  site.s.lit.box(
    { x: Math.min(x0, x1), y: Math.min(y0, y1), z: Math.min(z0, z1) },
    { x: Math.max(x0, x1), y: Math.max(y0, y1), z: Math.max(z0, z1) },
    color,
    [],
    cell,
  );

// ---- Nils Kölare's 7 striped ceramic tile walls (2000) ----

const GUL = 0xf2b705, VIT = 0xe6e8ea, ROD = 0xe23a22, ORANGE = 0xe0522a, MORKROD = 0x6e1c18;
const GRON = 0x588953, SVART = 0x17181a, GRA = 0x46505e, LJUSBLA = 0x63acd6, BEIGE = 0xcdb78f;

export const KOLARE_STRIPES: Record<KolareWall, ReadonlyArray<readonly [number, number]>> = {
  Linde: [[SVART, 0.17], [GRA, 0.037], [VIT, 0.012], [SVART, 0.004], [VIT, 0.058], [SVART, 0.003], [GRA, 0.037], [ROD, 0.006], [SVART, 0.014], [VIT, 0.008], [SVART, 0.068], [GUL, 0.007], [SVART, 0.003], [VIT, 0.014], [GRA, 0.033], [VIT, 0.007], [GRA, 0.012], [VIT, 0.021], [GRA, 0.032], [GUL, 0.006], [SVART, 0.036], [VIT, 0.005], [SVART, 0.028], [ROD, 0.007], [GRA, 0.013], [VIT, 0.025], [GRA, 0.004], [VIT, 0.017], [GRA, 0.073], [SVART, 0.24]],
  'Valla torg': [[ROD, 0.17], [SVART, 0.057], [GUL, 0.004], [GRA, 0.005], [ROD, 0.003], [VIT, 0.033], [ROD, 0.011], [GRA, 0.005], [VIT, 0.004], [SVART, 0.038], [ROD, 0.046], [VIT, 0.018], [SVART, 0.005], [ROD, 0.004], [SVART, 0.023], [GUL, 0.005], [ROD, 0.034], [GUL, 0.007], [ROD, 0.003], [VIT, 0.023], [ROD, 0.039], [VIT, 0.005], [ROD, 0.004], [SVART, 0.055], [VIT, 0.013], [GUL, 0.005], [ROD, 0.016], [VIT, 0.008], [GRA, 0.006], [SVART, 0.082], [ROD, 0.27]],
  Årstafältet: [[LJUSBLA, 0.17], [SVART, 0.060], [GUL, 0.007], [VIT, 0.004], [LJUSBLA, 0.005], [VIT, 0.030], [LJUSBLA, 0.012], [ROD, 0.006], [VIT, 0.003], [SVART, 0.043], [LJUSBLA, 0.049], [VIT, 0.019], [SVART, 0.005], [ROD, 0.005], [SVART, 0.024], [LJUSBLA, 0.003], [SVART, 0.039], [GUL, 0.007], [LJUSBLA, 0.006], [VIT, 0.025], [LJUSBLA, 0.061], [VIT, 0.006], [LJUSBLA, 0.007], [SVART, 0.060], [VIT, 0.012], [GUL, 0.005], [LJUSBLA, 0.011], [VIT, 0.009], [SVART, 0.013], [ROD, 0.006], [SVART, 0.058], [LJUSBLA, 0.23]],
  ÅrstabergA: [[GRON, 0.17], [GRON, 0.057], [VIT, 0.008], [GRON, 0.008], [VIT, 0.048], [GRON, 0.008], [VIT, 0.008], [ROD, 0.005], [VIT, 0.016], [GRON, 0.048], [VIT, 0.004], [SVART, 0.046], [ROD, 0.008], [GRON, 0.004], [ROD, 0.008], [SVART, 0.038], [GRON, 0.008], [VIT, 0.007], [GRON, 0.024], [VIT, 0.007], [SVART, 0.004], [VIT, 0.039], [ROD, 0.004], [VIT, 0.007], [GRON, 0.048], [ROD, 0.005], [GRON, 0.016], [VIT, 0.015], [GRON, 0.017], [VIT, 0.076], [GRON, 0.24]],
  ÅrstabergB: [[GRON, 0.10], [VIT, 0.089], [GRON, 0.006], [VIT, 0.006], [ROD, 0.004], [VIT, 0.019], [GRON, 0.007], [SVART, 0.005], [GRON, 0.012], [VIT, 0.015], [GRON, 0.043], [VIT, 0.031], [GRON, 0.007], [VIT, 0.013], [GRON, 0.038], [SVART, 0.026], [ROD, 0.010], [GRON, 0.003], [ROD, 0.009], [SVART, 0.053], [GRON, 0.023], [VIT, 0.070], [GRON, 0.035], [ROD, 0.017], [GRON, 0.015], [VIT, 0.106], [GRON, 0.24]],
  Globen: [[GUL, 0.09], [VIT, 0.04], [GUL, 0.05], [ORANGE, 0.04], [MORKROD, 0.06], [VIT, 0.03], [GUL, 0.07], [VIT, 0.06], [ORANGE, 0.02], [GUL, 0.06], [VIT, 0.09], [GUL, 0.06], [VIT, 0.06], [GUL, 0.27]],
  StoraEssingen: [[VIT, 0.17], [SVART, 0.05], [GUL, 0.005], [VIT, 0.03], [GRA, 0.02], [VIT, 0.01], [SVART, 0.04], [GRA, 0.05], [VIT, 0.02], [SVART, 0.02], [GUL, 0.005], [SVART, 0.02], [VIT, 0.04], [GRA, 0.06], [VIT, 0.01], [SVART, 0.06], [VIT, 0.02], [GUL, 0.005], [GRA, 0.02], [SVART, 0.05], [GRA, 0.02], [VIT, 0.25]],
  Alvik: [[BEIGE, 0.17], [SVART, 0.05], [ROD, 0.006], [VIT, 0.03], [BEIGE, 0.04], [VIT, 0.01], [SVART, 0.04], [BEIGE, 0.06], [VIT, 0.02], [SVART, 0.02], [ROD, 0.006], [SVART, 0.03], [VIT, 0.04], [BEIGE, 0.06], [VIT, 0.01], [SVART, 0.05], [VIT, 0.02], [ROD, 0.006], [BEIGE, 0.03], [SVART, 0.05], [BEIGE, 0.25]],
};

/**
 * Nils Kölare striped ceramic tile wall (12 m long x 1.85 m high x 0.35 m thick) on a 0.45 m concrete plinth with
 * 0.30 x 0.075 m glazed tiles and `#c9c8c2` mortar grout (horizontal tiles on the two solid end panels, vertical tiles
 * across the striped middle field) and a wooden bench `#b6a37c` on bottle-green brackets in front of the middle field.
 */
function kolareWall(site: DetailSite, kind: KolareWall, xCenter: number, zCenter: number, benchSide: 1 | -1): void {
  const len = 12;
  const x0 = xCenter - len / 2;
  const y0 = PLATFORM_Y;
  const z0 = zCenter - 0.175, z1 = zCenter + 0.175;
  const plinth = rgb(0xa8a6a1);
  // Concrete plinth (0.45 m) + top & side concrete coping frame (0.10 m).
  box(site, x0 - 0.1, x0 + len + 0.1, y0, y0 + 0.45, z0, z1, plinth);
  box(site, x0 - 0.1, x0 + len + 0.1, y0 + 1.75, y0 + 1.85, z0, z1, plinth);
  box(site, x0 - 0.1, x0, y0 + 0.45, y0 + 1.75, z0, z1, plinth);
  box(site, x0 + len, x0 + len + 0.1, y0 + 0.45, y0 + 1.75, z0, z1, plinth);
  // Glossy ceramic tile layers: horizontal tiles on the two end panels, vertical tiles across the striped middle.
  const horiz = site.s.artLayer(kolareTileTexture('h'));
  const vert = site.s.artLayer(kolareTileTexture('v'));
  const stripes = KOLARE_STRIPES[kind];
  const total = stripes.reduce((sum, [, frac]) => sum + frac, 0) || 1;
  let cur = x0;
  stripes.forEach(([hex, frac], idx) => {
    const w = (len * frac) / total;
    const layer = idx === 0 || idx === stripes.length - 1 ? horiz : vert;
    layer.box(
      { x: cur, y: y0 + 0.45, z: z0 - 0.004 },
      { x: cur + w, y: y0 + 1.75, z: z1 + 0.004 },
      rgb(hex),
      ['py', 'ny'],
      99,
    );
    cur += w;
  });
  // Bench stands only in front of the striped middle section (leaving the plain horizontal end panels clean!).
  const benchX0 = x0 + (len * (stripes[0]?.[1] ?? 0.17)) / total;
  const benchX1 = x0 + len - (len * (stripes[stripes.length - 1]?.[1] ?? 0.24)) / total;
  const bz = zCenter + benchSide * 0.42;
  box(site, benchX0 + 0.15, benchX1 - 0.15, y0 + 0.43, y0 + 0.48, bz - 0.20, bz + 0.20, rgb(0xb6a37c));
  for (let bx = benchX0 + 0.6; bx <= benchX1 - 0.6; bx += 2.0) {
    box(site, bx - 0.04, bx + 0.04, y0, y0 + 0.43, bz - 0.14, bz + 0.14, rgb(0x1d3a2f));
  }
  site.physics.box({ x: x0 - 0.1, y: y0, z: z0 - 0.05 }, { x: x0 + len + 0.1, y: y0 + 1.9, z: z1 + 0.05 });
}

interface LandmarkOpts {
  roof?: number;
  old?: boolean;
  balconies?: boolean;
  shops?: boolean;
  yBase?: number;
}

/**
 * Architectural backdrop building with real windowed facade texture, roof parapet coping, optional balconies
 * facing the tracks and optional ground-floor shopfronts (never a blank untextured box).
 */
function landmarkBlock(
  site: DetailSite,
  x: number,
  z: number,
  w: number,
  d: number,
  floors: number,
  color: number,
  optsOrRoof: number | LandmarkOpts = 0x3b3f44,
): void {
  const opts: LandmarkOpts = typeof optsOrRoof === 'number' ? { roof: optsOrRoof } : optsOrRoof;
  const roof = opts.roof ?? 0x3b3f44;
  const h = floors * 3.1;
  const y0 = opts.yBase ?? (TRAM_RAIL_Y - 0.2);
  const faceLayer = site.s.artLayer(opts.old ? oldFacadeTexture() : facadeTexture());
  const x0 = x - w / 2, x1 = x + w / 2;
  const z0 = z - d / 2, z1 = z + d / 2;
  // Ground plinth / stone base.
  box(site, x0 - 0.06, x1 + 0.06, y0, y0 + 0.65, z0 - 0.06, z1 + 0.06, rgb(0x7c7972));
  // Windowed facade volume (skip bottom & top faces so roof cap sits cleanly).
  faceLayer.box({ x: x0, y: y0 + 0.65, z: z0 }, { x: x1, y: y0 + h, z: z1 }, rgb(color), ['py', 'ny'], 12);
  // Roof parapet & dark coping cornice.
  box(site, x0 - 0.22, x1 + 0.22, y0 + h, y0 + h + 0.45, z0 - 0.22, z1 + 0.22, rgb(roof));
  box(site, x0 - 0.12, x1 + 0.12, y0 + h - 0.12, y0 + h, z0 - 0.12, z1 + 0.12, rgb(0x6e7072));

  // Track-facing side (`zFace`) gets optional balconies and/or ground-floor shopfronts.
  const towardTrack = z > 0 ? -1 : 1;
  const zFace = towardTrack < 0 ? z0 : z1;
  if (opts.shops) {
    // Ground-floor dark glazed shopfront band with awning cornice.
    box(site, x0 + 0.6, x1 - 0.6, y0 + 0.55, y0 + 3.25, zFace, zFace + towardTrack * 0.14, rgb(0x283038));
    box(site, x0 + 0.2, x1 - 0.2, y0 + 3.25, y0 + 3.55, zFace, zFace + towardTrack * 0.55, rgb(0x3a3e44));
    for (let px = x0 + 2.5; px <= x1 - 2.5; px += 4.5) {
      box(site, px - 0.22, px + 0.22, y0 + 0.55, y0 + 3.3, zFace, zFace + towardTrack * 0.18, rgb(color));
    }
  }
  if (opts.balconies && floors >= 3) {
    const startFl = opts.shops ? 2 : 1;
    const stepX = Math.max(5.5, w / Math.max(2, Math.floor(w / 6.5)));
    for (let fl = startFl; fl < floors; fl++) {
      const by = y0 + 0.65 + fl * 3.1;
      for (let bx = x0 + stepX * 0.5; bx <= x1 - stepX * 0.4; bx += stepX) {
        // Concrete balcony slab + crisp dark metal/glass railing.
        box(site, bx - 1.45, bx + 1.45, by - 0.12, by + 0.06, zFace, zFace + towardTrack * 1.15, rgb(0xc8c6c0));
        box(site, bx - 1.45, bx + 1.45, by + 0.06, by + 1.02, zFace + towardTrack * 1.05, zFace + towardTrack * 1.15, rgb(0x4a525a));
      }
    }
  }
}

/** Low-poly stylized tree (trunk + canopy crown), anchored at `y0`. */
function tree(site: DetailSite, x: number, z: number, crownColor: number, height = 5.4, radius = 2.0, y0 = TRAM_RAIL_Y - 0.15): void {
  box(site, x - 0.18, x + 0.18, y0, y0 + height * 0.55, z - 0.18, z + 0.18, rgb(0x524032));
  const crown = new SphereGeometry(radius, 8, 6);
  site.s.lit.geometry(crown, new Matrix4().setPosition(x, y0 + height * 0.72, z), rgb(crownColor));
  crown.dispose();
}

/**
 * Detailed static parked single-unit A35 tram (31.2 m) reusing real `a35Nose()` geometry at both ends,
 * two white accent lines, three white door fields, two black bellows, roof AC pods and pantograph.
 */
function parkedA35Tram(site: DetailSite, x: number, z: number, yBase: number = TRAM_RAIL_Y): void {
  const halfL = 15.6;
  const halfW = 1.35;
  const bodyColor = rgb(0x2a7ccc);
  const roofColor = rgb(0x2a7ccc);
  const skirtColor = rgb(0x1f4f86);
  const maskColor = rgb(0x111419);
  const bogieColor = rgb(0x2a2c2e);
  const white = rgb(0xe8ebee);
  // Build into a local shifted coordinates helper so `a35Nose` places cleanly at `(x ± halfL, z)`.
  const localNose = (end: 1 | -1) => {
    const m = new Matrix4().makeTranslation(0, 0, z);
    // Use `a35Nose` into `site.s.lit` by offsetting via temporary coordinates: `a35Nose` centers on z = 0, so
    // we wrap a lightweight proxy builder that shifts z by `+z`.
    const shiftPt = (v: Vector3) => new Vector3(v.x, v.y, v.z + z);
    const proxy = {
      tri: (a: Vector3, b: Vector3, c: Vector3, paint: RGB) => site.s.lit.tri(shiftPt(a), shiftPt(b), shiftPt(c), paint),
      quad: (a: Vector3, b: Vector3, c: Vector3, d: Vector3, paint: RGB) => site.s.lit.quad(shiftPt(a), shiftPt(b), shiftPt(c), shiftPt(d), paint),
      box: (min: { x: number; y: number; z: number }, max: { x: number; y: number; z: number }, paint: RGB, _skip?: unknown, cell?: number) =>
        site.s.lit.box({ x: min.x, y: min.y, z: min.z + z }, { x: max.x, y: max.y, z: max.z + z }, paint, [], cell ?? 99),
      geometry: (geo: CylinderGeometry, mat: Matrix4, paint: RGB) => site.s.lit.geometry(geo, m.clone().multiply(mat), paint),
    };
    const glassProxy = {
      tri: (a: Vector3, b: Vector3, c: Vector3) => site.s.lit.tri(shiftPt(a), shiftPt(b), shiftPt(c), rgb(0x1b2632)),
      quad: (a: Vector3, b: Vector3, c: Vector3, d: Vector3) => site.s.lit.quad(shiftPt(a), shiftPt(b), shiftPt(c), shiftPt(d), rgb(0x1b2632)),
    };
    a35Nose(
      proxy as unknown as Parameters<typeof a35Nose>[0],
      glassProxy as unknown as Parameters<typeof a35Nose>[1],
      end,
      x + end * halfL,
      halfW,
      yBase,
      { body: bodyColor, roof: roofColor, skirt: skirtColor, mask: maskColor, bogie: bogieColor },
    );
  };
  localNose(-1);
  localNose(1);
  // Three articulated sections with dark window bands, twin white lines, white door fields & two black bellows.
  const secCenters = [-10.4, 0, 10.4];
  for (const sc of secCenters) {
    const sx0 = x + sc - 4.95, sx1 = x + sc + 4.95;
    box(site, sx0, sx1, yBase + 0.22, yBase + 1.12, z - halfW, z + halfW, bodyColor);
    box(site, sx0, sx1, yBase + 1.12, yBase + 2.57, z - halfW + 0.02, z + halfW - 0.02, rgb(0x18212b));
    box(site, sx0, sx1, yBase + 2.57, yBase + 3.44, z - halfW, z + halfW, bodyColor);
    box(site, sx0, sx1, yBase + 3.44, yBase + 3.58, z - halfW + 0.28, z + halfW - 0.28, roofColor);
    // Twin crisp horizontal white accent lines (0.68 & 0.99 m above rail).
    for (const hl of [0.68, 0.99]) {
      box(site, sx0, sx1, yBase + hl, yBase + hl + 0.06, z - halfW - 0.015, z + halfW + 0.015, white);
    }
    // Roof AC pod.
    box(site, x + sc - 1.3, x + sc + 1.3, yBase + 3.54, yBase + 3.68, z - 0.56, z + 0.56, rgb(0x8b9298));
    // Bogie & wheels under each section.
    box(site, x + sc - 1.1, x + sc + 1.1, yBase + 0.12, yBase + 0.34, z - 1.0, z + 1.0, bogieColor);
    for (const wx of [-0.8, 0.8]) {
      for (const wz of [-0.72, 0.72]) {
        const wheel = new CylinderGeometry(0.16, 0.16, 0.12, 6);
        site.s.lit.geometry(wheel, new Matrix4().makeRotationX(Math.PI / 2).setPosition(x + sc + wx, yBase + 0.16, z + wz), rgb(0x55585c));
        wheel.dispose();
      }
    }
  }
  // White door surrounds with dark full-glass double doors at -10, 0, +10 m.
  for (const dx of [-10, 0, 10]) {
    box(site, x + dx - 0.85, x + dx + 0.85, yBase + 0.28, yBase + 3.44, z - halfW - 0.016, z + halfW + 0.016, white);
    box(site, x + dx - 0.62, x + dx + 0.62, yBase + 0.36, yBase + 2.94, z - halfW - 0.022, z + halfW + 0.022, rgb(0x151b22));
  }
  // Two narrow black bellows at ±5.2 m.
  for (const gx of [-5.2, 5.2]) {
    box(site, x + gx - 0.25, x + gx + 0.25, yBase + 0.28, yBase + 3.42, z - halfW + 0.08, z + halfW - 0.08, rgb(0x1c1d20));
  }
  // Simple folded pantograph frame on center section roof.
  box(site, x - 0.8, x + 0.8, yBase + 3.68, yBase + 3.82, z - 0.45, z + 0.45, rgb(0x4b5158));
  box(site, x - 0.06, x + 0.06, yBase + 3.82, yBase + 5.18, z - 0.62, z + 0.62, rgb(0x3a3f45));
}

/** Grounded backdrop C20 metro train on ballasted rails beside a metro platform (Gullmarsplan & Globen). */
function backdropMetroTrain(site: DetailSite, cx: number, zTrack: number, len = 68): void {
  const x0 = cx - len / 2, x1 = cx + len / 2;
  const yRail = TRAM_RAIL_Y;
  // Ballast bed + sleepers + twin steel rails.
  const ballast = site.s.artLayer(ballastTexture());
  ballast.box({ x: x0 - 16, y: yRail - 0.30, z: zTrack - 1.9 }, { x: x1 + 16, y: yRail - 0.08, z: zTrack + 1.9 }, rgb(0xf0eee8), ['ny'], 10);
  for (const g of [-0.72, 0.72]) {
    box(site, x0 - 16, x1 + 16, yRail - 0.08, yRail, zTrack + g - 0.04, zTrack + g + 0.04, rgb(0x888f96));
  }
  for (let sx = x0 - 14; sx <= x1 + 14; sx += 0.9) {
    box(site, sx - 0.10, sx + 0.10, yRail - 0.12, yRail - 0.06, zTrack - 1.1, zTrack + 1.1, rgb(0xb0ada5));
  }
  // Bogies & wheels resting on the rails.
  for (let bx = x0 + 5; bx <= x1 - 5; bx += 14) {
    box(site, bx - 1.2, bx + 1.2, yRail + 0.14, yRail + 0.62, zTrack - 1.1, zTrack + 1.1, rgb(0x1f2023));
    for (const wx of [-0.85, 0.85]) {
      for (const wz of [-0.72, 0.72]) {
        const wheel = new CylinderGeometry(0.36, 0.36, 0.14, 8);
        site.s.lit.geometry(wheel, new Matrix4().makeRotationX(Math.PI / 2).setPosition(bx + wx, yRail + 0.36, zTrack + wz), rgb(0x55585c));
        wheel.dispose();
      }
    }
  }
  // Ribbed silver-blue C20 body sitting cleanly on its bogies (never a floating slab!).
  box(site, x0, x1, yRail + 0.56, yRail + 1.60, zTrack - 1.45, zTrack + 1.45, rgb(0xbfc8ce));
  box(site, x0 + 0.4, x1 - 0.4, yRail + 1.60, yRail + 2.65, zTrack - 1.48, zTrack + 1.48, rgb(0x23272c));
  box(site, x0, x1, yRail + 2.65, yRail + 3.35, zTrack - 1.45, zTrack + 1.45, rgb(0x3177b9));
  box(site, x0 + 0.3, x1 - 0.3, yRail + 3.35, yRail + 3.62, zTrack - 1.2, zTrack + 1.2, rgb(0xb9bec4));
  // Blue doors along the side.
  for (let dx = x0 + 6; dx <= x1 - 6; dx += 8) {
    box(site, dx - 0.65, dx + 0.65, yRail + 0.72, yRail + 2.85, zTrack - 1.50, zTrack + 1.50, rgb(0x3177b9));
    box(site, dx - 0.45, dx + 0.45, yRail + 1.65, yRail + 2.60, zTrack - 1.52, zTrack + 1.52, rgb(0x1c2228));
  }
}

/** Translucent sky-tinted glass skylight panel for Sickla kaj's 9 m street hall. */
function sicklaGlassSign() {
  return cachedCanvasSign(
    'sickla-kaj-glass',
    128,
    128,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(182, 212, 224, 0.34)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(130, 145, 154, 0.65)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
      ctx.stroke();
    },
    (sign) => {
      sign.material.transparent = true;
      sign.material.depthWrite = false;
    },
  );
}

/** Round-headed brick arcade facade with pink granite plinth `#b98a7c`, white windows, oculus & clock for Alvik! */
function alvikBrickArcade(site: DetailSite, cx: number): void {
  const x0 = cx - 29, x1 = cx + 5;
  const zFront = 7.45; // directly at +z platform back edge
  const zBack = 21.5;
  const y0 = PLATFORM_Y;
  const brick = rgb(0xa85a44);
  const granite = rgb(0xb98a7c);
  const white = rgb(0xf0f1ec);

  // Pink granite plinth along the ground floor (`y = PLATFORM_Y..+1.15`).
  box(site, x0, x1, TRAM_RAIL_Y - 0.2, y0 + 1.15, zFront, zBack, granite, 12);
  // Upper storeys in red-brick with crisp windowed facade (`oldFacadeTexture`, aligned on 3.0 m storeys from y0+4.05 so
  // no bottom window row is clipped!).
  const face = site.s.artLayer(oldFacadeTexture());
  const topY = y0 + 4.05 + 12.0; // exact 4 full storeys above the ground arcade
  face.box({ x: x0, y: y0 + 4.05, z: zFront }, { x: x1, y: topY, z: zBack }, brick, ['py', 'ny'], 12);
  // Red-brick gable parapet / attic cornice hosting the circular oculus window & round clock cleanly clear of regular windows!
  box(site, x0 - 0.15, x1 + 0.15, topY, topY + 2.4, zFront - 0.05, zBack + 0.05, brick);
  box(site, x0 - 0.25, x1 + 0.25, topY + 2.4, topY + 2.85, zFront - 0.25, zBack + 0.25, rgb(0x3a3e44));
  // Ground-floor solid red-brick east & west gable end walls (`x0..x0+0.9`, `x1-0.9..x1`) so neither gable ever shows bare plaster!
  box(site, x0, x0 + 0.9, y0 + 1.15, y0 + 4.05, zFront, zBack, brick);
  box(site, x1 - 0.9, x1, y0 + 1.15, y0 + 4.05, zFront, zBack, brick);
  // Ground-floor brick piers & round arches over recessed arcade windows (5 bays!).
  const bays = 5;
  const bayW = (x1 - x0) / bays;
  const archSpring = y0 + 2.35;
  const archR = 1.45;
  // Recessed warm cream arcade back wall tucked cleanly inside the brick gable ends (`x0+0.9..x1-0.9`).
  box(site, x0 + 0.9, x1 - 0.9, y0 + 1.15, y0 + 4.05, zFront + 0.55, zBack - 0.4, rgb(0xded6c8));
  // Red-brick rear wall closing the back of the ground floor.
  box(site, x0, x1, y0 + 1.15, y0 + 4.05, zBack - 0.4, zBack, brick);
  for (let i = 0; i < bays; i++) {
    const bx0 = x0 + i * bayW;
    const bx1 = bx0 + bayW;
    const mid = (bx0 + bx1) * 0.5;
    // Left & right brick piers framing each round arch.
    box(site, bx0, mid - archR, y0 + 1.15, y0 + 4.05, zFront, zFront + 0.60, brick);
    box(site, mid + archR, bx1, y0 + 1.15, y0 + 4.05, zFront, zFront + 0.60, brick);
    // Curved brick spandrel segments forming a crisp round arch opening!
    const segs = 10;
    for (let k = 0; k < segs; k++) {
      const a0 = (k / segs) * Math.PI;
      const a1 = ((k + 1) / segs) * Math.PI;
      const ax0 = mid + Math.cos(a0) * archR;
      const ay0 = archSpring + Math.sin(a0) * archR;
      const ax1 = mid + Math.cos(a1) * archR;
      const ay1 = archSpring + Math.sin(a1) * archR;
      site.s.lit.quad(
        new Vector3(ax0, ay0, zFront),
        new Vector3(ax1, ay1, zFront),
        new Vector3(ax1, y0 + 4.05, zFront),
        new Vector3(ax0, y0 + 4.05, zFront),
        brick,
      );
      site.s.lit.quad(
        new Vector3(ax0, ay0, zFront),
        new Vector3(ax0, ay0, zFront + 0.60),
        new Vector3(ax1, ay1, zFront + 0.60),
        new Vector3(ax1, ay1, zFront),
        rgb(0x884836),
      );
    }
    // White-framed multipane window inside each arched bay!
    box(site, mid - 1.15, mid + 1.15, y0 + 1.25, y0 + 3.25, zFront + 0.42, zFront + 0.54, rgb(0x2d3a46));
    for (const mx of [-1.15, 0, 1.15]) box(site, mid + mx - 0.05, mid + mx + 0.05, y0 + 1.25, y0 + 3.30, zFront + 0.39, zFront + 0.45, white);
    for (const my of [1.25, 2.25, 3.25]) box(site, mid - 1.18, mid + 1.18, y0 + my - 0.05, y0 + my + 0.05, zFront + 0.39, zFront + 0.45, white);
  }
  // Circular oculus window + round white clock centered in the solid brick attic band (zero overlap with rectangular windows!).
  const midX = (x0 + x1) * 0.5;
  const atticY = topY + 1.2;
  const oculus = new CylinderGeometry(0.85, 0.85, 0.12, 16);
  site.s.lit.geometry(oculus, new Matrix4().makeRotationX(Math.PI / 2).setPosition(midX - 5.5, atticY, zFront - 0.07), white);
  oculus.dispose();
  const oculusGlass = new CylinderGeometry(0.68, 0.68, 0.14, 16);
  site.s.lit.geometry(oculusGlass, new Matrix4().makeRotationX(Math.PI / 2).setPosition(midX - 5.5, atticY, zFront - 0.08), rgb(0x283542));
  oculusGlass.dispose();
  const clockSign = cachedCanvasSign('alvik-arcade-clock', 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#f4f4ef';
    ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#24282e'; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = '#181a1e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.lineTo(w / 2 + 22, h / 2 - 26); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.lineTo(w / 2 - 8, h / 2 - 42); ctx.stroke();
  }, (sign) => { sign.material.transparent = true; });
  place(site.s, clockSign, 1.35, 1.35, new Vector3(midX + 5.5, atticY, zFront - 0.11), new Vector3(0, 0, -1));
}

export const TRAM_DETAILS: Record<string, Detail> = {
  Sickla(site) {
    const { cx } = site;
    // Deep 5.5 m relief concrete cutting walls on both sides of the new 2025 terminal shaft.
    for (const side of [-1, 1]) {
      const wz = side * 14.2;
      box(site, cx - 55, cx + 40, TRAM_RAIL_Y - 0.2, TRAM_RAIL_Y + 5.5, wz, wz + side * 0.9, rgb(0xb5b3ae), 10);
      for (let rx = cx - 50; rx <= cx + 36; rx += 4) {
        box(site, rx - 0.18, rx + 0.18, TRAM_RAIL_Y, TRAM_RAIL_Y + 5.5, wz - side * 0.08, wz, rgb(0xa2a09a));
      }
    }
    // Saltsjöbanan dark asphalt platform + parked dark-blue C11 train backdrop (`#1f3f7a`) on rails & bogies.
    box(site, cx - 35, cx + 28, TRAM_RAIL_Y, PLATFORM_Y, -13.8, -9.2, rgb(0x4a4b4d), 10);
    box(site, cx - 22, cx + 18, TRAM_RAIL_Y + 0.45, TRAM_RAIL_Y + 3.55, -13.2, -10.4, rgb(0x1f3f7a));
    box(site, cx - 21.5, cx + 17.5, TRAM_RAIL_Y + 1.45, TRAM_RAIL_Y + 2.45, -13.25, -10.35, rgb(0x14181e));
    for (let bx = cx - 18; bx <= cx + 14; bx += 12) box(site, bx - 1.1, bx + 1.1, TRAM_RAIL_Y, TRAM_RAIL_Y + 0.48, -12.8, -10.8, rgb(0x222428));
    // White arched steel pedestrian footbridge crossing overhead at x = -55.
    box(site, cx - 56.5, cx - 53.5, TRAM_RAIL_Y + 6.4, TRAM_RAIL_Y + 7.2, -16, 16, rgb(0xe6e8eb));
    box(site, cx - 56.5, cx - 53.5, TRAM_RAIL_Y + 7.2, TRAM_RAIL_Y + 8.3, -15.8, -15.5, rgb(0xd0d4d8));
    // Black finned 5-storey office block (`#1b1d20`) on -z and red brick towers on +z.
    landmarkBlock(site, cx + 6, -25, 28, 14, 5, 0x3b4046, { roof: 0x111316 });
    landmarkBlock(site, cx - 46, 78, 22, 16, 8, 0x9b4e3a, { balconies: true });
    landmarkBlock(site, cx + 74, 89, 20, 20, 15, 0xa24634, { balconies: true });
  },

  'Sickla udde'(site) {
    const { cx } = site;
    for (let x = cx - 40; x <= cx + 40; x += 8) {
      tree(site, x, 10.2, 0x52753b, 4.8, 1.7);
      tree(site, x + 4, -10.2, 0x52753b, 4.8, 1.7);
    }
    landmarkBlock(site, cx - 17, 59, 18, 18, 13, 0xe9e6df, { balconies: true });
    landmarkBlock(site, cx + 10, -22, 34, 14, 6, 0x9a5a44, { balconies: true });
  },

  'Sickla kaj'(site) {
    const { cx } = site;
    // Signature full-width 9 m high translucent glass street hall (`glassHall`) on grey steel columns `#8d9499`!
    const steel = rgb(0x8d9499);
    const roofY = TRAM_RAIL_Y + 9.0;
    const glassPane = sicklaGlassSign();
    for (let px = cx - 34; px <= cx + 34; px += 8.5) {
      for (const pz of [-15.5, -7.6, 7.6, 15.5]) {
        const col = new CylinderGeometry(0.18, 0.20, 9.0, 8);
        site.s.lit.geometry(col, new Matrix4().setPosition(px, TRAM_RAIL_Y + 4.5, pz), steel);
        col.dispose();
      }
      // Cross-street steel truss beam & slim longitudinal purlins.
      box(site, px - 0.14, px + 0.14, roofY - 0.35, roofY, -16.5, 16.5, rgb(0xa5acb0));
    }
    for (const pz of [-15.5, -7.6, 0, 7.6, 15.5]) {
      box(site, cx - 34, cx + 34, roofY - 0.16, roofY, pz - 0.08, pz + 0.08, rgb(0x98a0a5));
    }
    // Truly translucent horizontal skylight panels overhead so sky & daylight shine through onto Hammarby allé!
    for (let gx = cx - 34; gx < cx + 34; gx += 8.5) {
      for (let gz = -16; gz < 16; gz += 8) {
        const pane = place(site.s, glassPane, 8.35, 7.85, new Vector3(gx + 4.25, roofY + 0.04, gz + 4), new Vector3(0, 0, 1));
        pane.rotation.set(Math.PI / 2, 0, 0);
      }
    }
    // Warm timber benches `#a87b4c` with steel legs along both platforms.
    for (const side of [-1, 1]) {
      for (const bx of [-16, 0, 16]) {
        box(site, cx + bx - 1.5, cx + bx + 1.5, PLATFORM_Y + 0.42, PLATFORM_Y + 0.48, side * 6.0 - 0.22, side * 6.0 + 0.22, rgb(0xa87b4c));
        for (const lx of [-1.2, 1.2]) {
          box(site, cx + bx + lx - 0.04, cx + bx + lx + 0.04, PLATFORM_Y, PLATFORM_Y + 0.42, side * 6.0 - 0.16, side * 6.0 + 0.16, rgb(0x3a3f45));
        }
      }
    }
    // Faluröd & ochre Hammarby sjöstad street facades with balconies framing the hall.
    landmarkBlock(site, cx - 10, 26, 46, 14, 7, 0xa3412f, { balconies: true, shops: true });
    landmarkBlock(site, cx + 10, -26, 46, 14, 8, 0xcf9a4a, { balconies: true, shops: true });
  },

  Luma(site) {
    const { cx } = site;
    // 8 pink cherry trees in Lumaparken on +z!
    for (let i = 0; i < 8; i++) {
      tree(site, cx - 28 + i * 8, 12.5 + (i % 2) * 3.5, 0xeab0c4, 4.6, 2.1);
    }
    // Kjell Ohlin's "Opposite waveforms" sculpture: twin undulating brushed-metal ribbons at (0, +9).
    for (let k = 0; k < 10; k++) {
      const x = cx - 5 + k;
      const yWave = PLATFORM_Y + 1.2 + Math.sin(k * 0.7) * 0.55;
      box(site, x, x + 0.95, yWave, yWave + 0.18, 8.8, 9.0, rgb(0xcad0d6));
      box(site, x, x + 0.95, PLATFORM_Y + 2.4 - Math.sin(k * 0.7) * 0.55, PLATFORM_Y + 2.58 - Math.sin(k * 0.7) * 0.55, 9.2, 9.4, rgb(0xb0b8c0));
    }
    // Historic beige-brick Lumafabriken with tall industrial chimney on -z.
    landmarkBlock(site, cx - 55, -52, 52, 24, 7, 0xcbb08a, { old: true });
    const chimney = new CylinderGeometry(1.1, 1.5, 36, 10);
    site.s.lit.geometry(chimney, new Matrix4().setPosition(cx - 72, TRAM_RAIL_Y + 18, -56), rgb(0xb89c78));
    chimney.dispose();
  },

  Mårtensdal(site) {
    const { cx } = site;
    // Low grey domed overpass building spanning Hammarby allé at x = +56.
    box(site, cx + 52, cx + 60, TRAM_RAIL_Y + 6.4, TRAM_RAIL_Y + 8.8, -18, 18, rgb(0x8e9296));
    for (const dz of [-10, 0, 10]) {
      const dome = new SphereGeometry(2.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      site.s.lit.geometry(dome, new Matrix4().setPosition(cx + 56, TRAM_RAIL_Y + 8.8, dz), rgb(0x747a80));
      dome.dispose();
    }
    landmarkBlock(site, cx - 20, 48, 30, 16, 5, 0xc9c4b8, { balconies: true });
  },

  Gullmarsplan(site) {
    const { cx } = site;
    // "Apelsinmannen" (Leif Tjerned, 2000): iconic 2.6 m tall orange enamelled-steel figure at (-24, 0)!
    const ox = cx - 24;
    const orange = rgb(0xe8771f);
    box(site, ox - 0.35, ox + 0.35, PLATFORM_Y, PLATFORM_Y + 0.25, -0.35, 0.35, rgb(0x4a4e54));
    box(site, ox - 0.14, ox - 0.02, PLATFORM_Y + 0.25, PLATFORM_Y + 1.25, -0.08, 0.08, orange);
    box(site, ox + 0.02, ox + 0.14, PLATFORM_Y + 0.25, PLATFORM_Y + 1.25, -0.08, 0.08, orange);
    box(site, ox - 0.28, ox + 0.28, PLATFORM_Y + 1.25, PLATFORM_Y + 2.15, -0.14, 0.14, orange);
    const head = new SphereGeometry(0.24, 10, 8);
    site.s.lit.geometry(head, new Matrix4().setPosition(ox, PLATFORM_Y + 2.45, 0), orange);
    head.dispose();
    // Red-and-white stop post at the front stop mark.
    for (let k = 0; k < 4; k++) {
      box(site, cx + 28 - 0.07, cx + 28 + 0.07, PLATFORM_Y + k * 0.5, PLATFORM_Y + (k + 1) * 0.5, 3.1, 3.24, k % 2 ? rgb(0xf2f2ec) : rgb(0xc82a24));
    }
    // Galvanized chain-link fence separating Tvärbanan from the Green-line metro on -z (`z = -11.6`).
    const meshSign = galvanizedMeshSign();
    for (let fx = cx - 44; fx < cx + 44; fx += 3) {
      box(site, fx - 0.03, fx + 0.03, TRAM_RAIL_Y, TRAM_RAIL_Y + 2.1, -11.63, -11.57, rgb(0x8d9398));
      place(site.s, meshSign, 2.95, 2.0, new Vector3(fx + 1.5, TRAM_RAIL_Y + 1.05, -11.58), new Vector3(0, 0, 1));
    }
    box(site, cx - 44, cx + 44, TRAM_RAIL_Y + 2.06, TRAM_RAIL_Y + 2.12, -11.62, -11.58, rgb(0x8d9398));
    // Grounded Green-line metro platform (`z = -24..-18.5`) + ballasted rails + C20 train on bogies & wheels (`z = -16.4`)!
    box(site, cx - 48, cx + 48, TRAM_RAIL_Y - 0.2, PLATFORM_Y, -25, -18.4, rgb(0x98958f), 12);
    backdropMetroTrain(site, cx, -16.4, 72);
  },

  Globen(site) {
    const { cx } = site;
    // Signature yellow Nils Kölare wall right down the middle of the island!
    kolareWall(site, 'Globen', cx, 0, 1);
    // 48 m Green-line metro platform backdrop on -z (`z = -22..-14`) with blue steel columns `#1f4f9a`, dark roof,
    // real ballasted metro tracks AND a grounded C20 metro train on wheels!
    box(site, cx - 28, cx + 28, TRAM_RAIL_Y - 0.2, PLATFORM_Y, -21.8, -14.2, rgb(0x98958f), 10);
    box(site, cx - 25, cx + 25, PLATFORM_Y + 3.6, PLATFORM_Y + 3.9, -21.2, -14.8, rgb(0x2c3035));
    for (let px = cx - 20; px <= cx + 20; px += 8) {
      box(site, px - 0.16, px + 0.16, PLATFORM_Y, PLATFORM_Y + 3.6, -18.2, -17.8, rgb(0x1f4f9a));
    }
    backdropMetroTrain(site, cx - 4, -12.1, 64);
    // Second metro track on far side of metro island.
    const ballast = site.s.artLayer(ballastTexture());
    ballast.box({ x: cx - 48, y: TRAM_RAIL_Y - 0.30, z: -25.6 }, { x: cx + 48, y: TRAM_RAIL_Y - 0.08, z: -21.8 }, rgb(0xf0eee8), ['ny'], 10);
    for (const g of [-0.72, 0.72]) box(site, cx - 48, cx + 48, TRAM_RAIL_Y - 0.08, TRAM_RAIL_Y, -23.7 + g - 0.04, -23.7 + g + 0.04, rgb(0x888f96));
    // Avicii Arena (Globen) giant white sphere on the skyline!
    const globe = new SphereGeometry(38, 18, 12);
    site.s.lit.geometry(globe, new Matrix4().setPosition(cx - 120, TRAM_RAIL_Y + 24, -105), rgb(0xebeae4));
    globe.dispose();
    // Two white high-rises with windowed facades + vertical blue bands behind the metro.
    for (const bx of [-45, -15]) {
      landmarkBlock(site, cx + bx, -56, 14, 14, 14, 0xdcdad4, { balconies: true });
      box(site, cx + bx - 1.1, cx + bx + 1.1, TRAM_RAIL_Y + 0.6, TRAM_RAIL_Y + 43, -48.9, -48.7, rgb(0x2255a4));
    }
    // Rough multi-step blasted rock cutting along +z with yellow 4-storey row above!
    for (let rx = cx - 60; rx < cx + 60; rx += 7.5) {
      const h1 = 3.2 + ((Math.abs(rx * 13) % 17) / 17) * 2.2;
      const zIn = 10.6 + ((Math.abs(rx * 7) % 11) / 11) * 1.4;
      box(site, rx, rx + 7.8, TRAM_RAIL_Y - 0.2, TRAM_RAIL_Y + h1, zIn, 17.5, rgb(0x63615c), 6);
      box(site, rx + 1.2, rx + 6.4, TRAM_RAIL_Y + h1 - 0.8, TRAM_RAIL_Y + h1 + 1.1, zIn + 1.5, 17.8, rgb(0x55544f), 6);
    }
    for (const hx of [-50, -18, 16, 48]) landmarkBlock(site, cx + hx, 28, 22, 12, 4, 0xe0cf9c, { balconies: true, yBase: TRAM_RAIL_Y + 3.2 });
    // Globenbron footbridge crossing at x = -32.
    box(site, cx - 34, cx - 30, TRAM_RAIL_Y + 6.4, TRAM_RAIL_Y + 7.4, -22, 16, rgb(0x9a9791));
  },

  Linde(site) {
    kolareWall(site, 'Linde', site.cx, 6.9, -1);
    kolareWall(site, 'Linde', site.cx, -6.9, 1);
    for (const hx of [35, 65]) landmarkBlock(site, site.cx + hx, 28, 16, 14, 7, 0xd4cfc4, { balconies: true });
  },

  'Valla torg'(site) {
    const { cx } = site;
    kolareWall(site, 'Valla torg', cx, 6.9, -1);
    kolareWall(site, 'Valla torg', cx, -6.9, 1);
    // Three signature 12-storey grey-ivory point blocks on -z.
    landmarkBlock(site, cx - 65, -34, 18, 18, 12, 0xb9b6ab, { balconies: true });
    landmarkBlock(site, cx + 65, -36, 18, 18, 12, 0xb9b6ab, { balconies: true });
    landmarkBlock(site, cx + 45, -66, 18, 18, 12, 0xb9b6ab, { balconies: true });
  },

  Årstafältet(site) {
    const { cx } = site;
    kolareWall(site, 'Årstafältet', cx, 6.9, -1);
    kolareWall(site, 'Årstafältet', cx, -6.9, 1);
    // Wide open field on -z with 4 distant yellow construction cranes & a low grey warehouse.
    landmarkBlock(site, cx - 45, -59, 44, 22, 2, 0xb4b6b8);
    for (const [kx, kz] of [[-70, -82], [-20, -90], [30, -86], [75, -78]] as const) {
      box(site, cx + kx - 0.6, cx + kx + 0.6, TRAM_RAIL_Y, TRAM_RAIL_Y + 34, kz - 0.6, kz + 0.6, rgb(0xe8bc24));
      box(site, cx + kx - 12, cx + kx + 20, TRAM_RAIL_Y + 32.8, TRAM_RAIL_Y + 34, kz - 0.5, kz + 0.5, rgb(0xe8bc24));
    }
    // Colourful 3-storey blocks along +z.
    landmarkBlock(site, cx - 50, 44, 26, 14, 3, 0xe3d08a, { balconies: true });
    landmarkBlock(site, cx - 10, 48, 26, 14, 3, 0xd99a80, { balconies: true });
    landmarkBlock(site, cx + 32, 46, 26, 14, 3, 0xdcb94f, { balconies: true });
  },

  Årstaberg(site) {
    const { cx } = site;
    kolareWall(site, 'ÅrstabergA', cx, 6.9, -1);
    kolareWall(site, 'ÅrstabergB', cx, -6.9, 1);
    // Overhead Pendeltåg concrete viaduct crossing at x = +42 (9 m wide, 6.5 m clear) + parked X60 silhouette!
    box(site, cx + 37.5, cx + 46.5, TRAM_RAIL_Y + 6.5, TRAM_RAIL_Y + 7.9, -36, 36, rgb(0xa39f97), 12);
    for (const pz of [-11, 11]) box(site, cx + 40.8, cx + 43.2, TRAM_RAIL_Y, TRAM_RAIL_Y + 6.5, pz - 1.0, pz + 1.0, rgb(0x8e8a84));
    box(site, cx + 39.5, cx + 43.0, TRAM_RAIL_Y + 8.1, TRAM_RAIL_Y + 11.4, -26, 26, rgb(0xd7dbde));
    box(site, cx + 39.4, cx + 43.1, TRAM_RAIL_Y + 9.2, TRAM_RAIL_Y + 10.4, -25.5, 25.5, rgb(0x23272c));
    // Red SL bus parked behind Platform A + green noise wall `#3f6b4a` on -z.
    box(site, cx - 18, cx - 6, TRAM_RAIL_Y + 0.3, TRAM_RAIL_Y + 3.1, 12.2, 14.7, rgb(0xc8282a));
    box(site, cx - 17.6, cx - 6.4, TRAM_RAIL_Y + 1.4, TRAM_RAIL_Y + 2.5, 12.15, 14.75, rgb(0x1b2028));
    box(site, cx - 45, cx + 36, TRAM_RAIL_Y, TRAM_RAIL_Y + 3.4, -12.4, -12.0, rgb(0x3f6b4a), 10);
  },

  Årstadal(site) {
    const { cx } = site;
    // Raw blasted Stockholm bedrock massif grounded all the way down to ground on both flanks of the wide tunnel arch,
    // and wrapping solidly over the concrete arch crest with zero daylight leaking underneath!
    const rockDark = rgb(0x4b4e52);
    const rockMid = rgb(0x5c5f63);
    // Solid rock flanks down to ground on both sides of the wide bore (`|z| >= 8.4`).
    for (const side of [-1, 1] as const) {
      box(site, cx - 58, cx - 17.5, TRAM_RAIL_Y - 0.5, TRAM_RAIL_Y + 13.8, side * 8.4, side * 32, rockDark, 10);
      box(site, cx - 50, cx - 16.2, TRAM_RAIL_Y - 0.5, TRAM_RAIL_Y + 8.6, side * 9.0, side * 24, rockMid, 8);
      // Stepped natural rock ledges sloping outward along the cutting.
      box(site, cx - 17.5, cx - 8, TRAM_RAIL_Y - 0.5, TRAM_RAIL_Y + 5.2, side * 9.8, side * 22, rockMid, 8);
    }
    // Stepped rock cap resting directly on the concrete tunnel arch (`archTop = 6.6` -> `y = 6.9..14.8`).
    box(site, cx - 58, cx - 18.8, 6.8, TRAM_RAIL_Y + 14.2, -32, 32, rockDark, 10);
    box(site, cx - 52, cx - 21.5, TRAM_RAIL_Y + 13.2, TRAM_RAIL_Y + 16.0, -24, 24, rockMid, 10);
    // Pine trees standing cleanly ON TOP of the rock hill (`y0 = TRAM_RAIL_Y + 13.8`), never inside the tunnel!
    for (const [px, pz, h] of [[-24, -16, 7.2], [-26, -7, 8.0], [-23, 2, 7.5], [-25, 11, 7.8], [-27, 19, 6.8]] as const) {
      tree(site, cx + px, pz, 0x2f4d2e, h, 2.3, TRAM_RAIL_Y + 13.8);
    }
    // Orange timber benches with dark-green steel legs!
    for (const side of [-1, 1]) {
      box(site, cx + 4, cx + 10, PLATFORM_Y + 0.42, PLATFORM_Y + 0.48, side * 6.2 - 0.2, side * 6.2 + 0.2, rgb(0xb8743a));
      for (const lx of [4.6, 7.0, 9.4]) {
        box(site, cx + lx - 0.04, cx + lx + 0.04, PLATFORM_Y, PLATFORM_Y + 0.42, side * 6.2 - 0.14, side * 6.2 + 0.14, rgb(0x1d3a2f));
      }
    }
    // Light plaster & grey-brown brick 7-storey residential blocks (never red!).
    landmarkBlock(site, cx + 16, 41, 28, 16, 7, 0xdbd6cb, { balconies: true });
    landmarkBlock(site, cx + 15, -45, 28, 16, 7, 0x7c7066, { balconies: true });
  },

  Liljeholmen(site) {
    const { cx } = site;
    // Iconic 1970s curved white 7-storey balcony block in the backdrop (`#cfcfca`).
    landmarkBlock(site, cx - 65, -44, 56, 16, 7, 0xcfcfca, { balconies: true });
    landmarkBlock(site, cx + 12, -39, 32, 16, 6, 0xbabcb8, { balconies: true });
    // Mature oaks on -z.
    for (const ox of [-20, 0, 12]) tree(site, cx + ox, -14.5, 0x426634, 7.2, 3.0);
  },

  Trekanten(site) {
    const { cx } = site;
    // Older red-brick factories on +z (`#8f4f3a`) & blue water glint of Lake Trekanten on -z.
    landmarkBlock(site, cx - 11, 22, 36, 14, 4, 0x8f4f3a, { old: true });
    box(site, cx - 65, cx + 65, TRAM_RAIL_Y - 0.25, TRAM_RAIL_Y - 0.15, -75, -24, rgb(0x28475c), 20);
  },

  Gröndal(site) {
    const { cx } = site;
    // Tight small-town street facades with ground-floor shops & upper windows.
    landmarkBlock(site, cx - 22, 16.5, 26, 12, 4, 0xd9b878, { old: true, shops: true });
    landmarkBlock(site, cx + 8, 16.5, 26, 12, 4, 0x95503d, { old: true, shops: true });
    landmarkBlock(site, cx + 36, 16.5, 24, 12, 5, 0xc9b79a, { old: true, shops: true });
    // Signature terraced hill houses with red balconies `#a83a30` on -z!
    landmarkBlock(site, cx - 8, -22, 44, 14, 5, 0xd6cfc2, { old: true });
    for (let fl = 1; fl <= 4; fl++) {
      for (let bx = cx - 26; bx <= cx + 10; bx += 6) {
        box(site, bx, bx + 3.2, TRAM_RAIL_Y + fl * 3.1, TRAM_RAIL_Y + fl * 3.1 + 1.0, -14.9, -14.1, rgb(0xa83a30));
      }
    }
  },

  'Stora Essingen'(site) {
    const { cx } = site;
    kolareWall(site, 'StoraEssingen', cx, 0, 1);
    // 12 m bottle-green lift tower `#2f6b52` rising from lower ground (`-8.2 m`) up through the elevated viaduct deck!
    box(site, cx - 31.4, cx - 28.6, TRAM_RAIL_Y - 8.2, PLATFORM_Y + 3.6, -1.4, 1.4, rgb(0x2f6b52));
    box(site, cx - 31.1, cx - 28.9, TRAM_RAIL_Y - 7.6, PLATFORM_Y + 3.2, -1.45, 1.45, rgb(0x889ea6));
    // Essingeleden concrete motorway noise wall on -z & beige brick conference hotel on +z.
    box(site, cx - 60, cx + 60, TRAM_RAIL_Y - 2, TRAM_RAIL_Y + 4.0, -24, -22, rgb(0x8a8780), 14);
    landmarkBlock(site, cx + 48, 52, 34, 18, 6, 0xc9ac82, { balconies: true, yBase: TRAM_RAIL_Y - 8.2 });
    for (const px of [-45, -20, 10, 35]) tree(site, cx + px, 18, 0x355333, 9.2, 2.8, TRAM_RAIL_Y - 8.2);
  },

  'Alviks strand'(site) {
    const { cx } = site;
    // Parked real A35 tram on track 2/siding (+8.85 m, clear of catenary masts) + yellow office blocks on +z.
    parkedA35Tram(site, cx, 8.85);
    for (const ox of [-48, -12, 26]) landmarkBlock(site, cx + ox, 32, 24, 16, 7, 0xd8b56a);
    for (const px of [-36, -10, 16, 40]) tree(site, cx + px, -16, 0x345230, 6.2, 2.3);
  },

  Alvik(site) {
    const { cx } = site;
    kolareWall(site, 'Alvik', cx, 6.9, -1);
    // Twin parallel concrete bridges overhead: Drottningholmsvägen (+24..+33) & Green-line metro (+50..+60)!
    for (const [b0, b1] of [[24, 33], [50, 60]] as const) {
      box(site, cx + b0, cx + b1, TRAM_RAIL_Y + 6.0, TRAM_RAIL_Y + 7.4, -32, 32, rgb(0x8f8c86), 10);
      // Round 1.1 m concrete piers supporting each bridge.
      for (const pz of [-9.5, 9.5]) {
        const pier = new CylinderGeometry(0.55, 0.55, 6.2, 10);
        site.s.lit.geometry(pier, new Matrix4().setPosition(cx + (b0 + b1) / 2, TRAM_RAIL_Y + 3.0, pz), rgb(0x8f8c86));
        pier.dispose();
      }
    }
    // Red-brick round-arched arcade house with pink granite plinth `#b98a7c`, white windows, oculus & clock!
    alvikBrickArcade(site, cx);
    landmarkBlock(site, cx + 7, -46, 46, 16, 3, 0xe8b684, { old: true });
    box(site, cx - 34, cx + 34, TRAM_RAIL_Y, PLATFORM_Y + 2.4, -8.2, -7.6, rgb(0x8a4a3a), 10);
  },

  Johannesfred(site) {
    const { cx } = site;
    // Ulvsundadepån tram depot hall + 5 parked blue A35 trams visible in the yard on +z!
    landmarkBlock(site, cx + 78, 36, 76, 26, 2, 0x8f949a, { roof: 0x4c5157, yBase: TRAM_RAIL_Y - 3.6 });
    for (let i = 0; i < 5; i++) parkedA35Tram(site, cx + 52 + i * 2.5, 16 + i * 3.8, TRAM_RAIL_Y - 3.5);
    // Glazed lift tower at x = +28 on +z.
    box(site, cx + 26.8, cx + 29.2, TRAM_RAIL_Y - 3.5, PLATFORM_Y + 3.6, 8.2, 10.6, rgb(0x8598a4));
  },

  'Norra Ulvsunda'(site) {
    const { cx } = site;
    // Reddish-brown bark-mulch slope `#7a4a38` along +z + yellow brick silo tower + "Mot Solvalla, under byggnad" buffer sign!
    box(site, cx - 42, cx + 42, TRAM_RAIL_Y, TRAM_RAIL_Y + 3.4, 9.5, 16.5, rgb(0x7a4a38), 12);
    const silo = new CylinderGeometry(4.2, 4.2, 24, 12);
    site.s.lit.geometry(silo, new Matrix4().setPosition(cx - 52, TRAM_RAIL_Y + 12, -48), rgb(0xc79a52));
    silo.dispose();
    // Future Kista branch siding stub with buffer sign on -z!
    const sign = createCanvasSign(512, 128, (ctx, w, h) => {
      ctx.fillStyle = '#2f333b';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e08100';
      ctx.fillRect(0, 0, w, 12);
      ctx.fillStyle = '#ffffff';
      fitText(ctx, 'Mot Solvalla · under byggnad', w - 32, 700, 32, FONT);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Mot Solvalla · under byggnad', w / 2, h / 2 + 6);
    });
    place(site.s, sign, 2.6, 0.65, new Vector3(cx + 38, PLATFORM_Y + 1.8, -8.5), new Vector3(-1, 0, 0));
  },

  Karlsbodavägen(site) {
    landmarkBlock(site, site.cx - 39, 32, 34, 16, 5, 0xc47a3a);
    landmarkBlock(site, site.cx + 12, -32, 54, 24, 2, 0x9ea2a6);
  },

  'Bällsta bro'(site) {
    const { cx } = site;
    // Red-brick sawtooth-roof factory `#9a4632` on -z + 16-storey Landmärket tower on +z!
    landmarkBlock(site, cx - 10, -24, 48, 18, 3, 0x9a4632, { old: true });
    for (let sx = cx - 30; sx < cx + 12; sx += 8) {
      box(site, sx, sx + 5.5, TRAM_RAIL_Y + 9.4, TRAM_RAIL_Y + 11.2, -32, -16, rgb(0x6e4338));
    }
    landmarkBlock(site, cx - 15, 22, 18, 18, 16, 0xe2dfd7, { balconies: true });
  },

  'Sundbybergs centrum'(site) {
    const { cx } = site;
    // Signature 40 m long cantilevered dark roof over Platform B (`z = -7.4..-3.6`)!
    box(site, cx - 20, cx + 20, PLATFORM_Y + 2.85, PLATFORM_Y + 3.05, -7.6, -3.5, rgb(0x2a2d31), 10);
    for (let px = cx - 18; px <= cx + 18; px += 6) {
      box(site, px - 0.08, px + 0.08, PLATFORM_Y, PLATFORM_Y + 2.9, -7.35, -7.15, rgb(0x3a3f45));
    }
    // Ochre & orange turn-of-century blocks along Landsvägen with ground-floor shopfronts & balconies!
    landmarkBlock(site, cx - 24, 20, 26, 14, 5, 0xd09a4e, { old: true, shops: true, balconies: true });
    landmarkBlock(site, cx + 6, 20, 26, 14, 5, 0xc4703c, { old: true, shops: true, balconies: true });
    landmarkBlock(site, cx + 34, 20, 24, 14, 5, 0xd8a85e, { old: true, shops: true, balconies: true });
  },

  'Solna Business Park'(site) {
    const { cx } = site;
    // Long 4-storey white office block with green-tinted ribbon glass `#7fa59a` on +z!
    landmarkBlock(site, cx, 22, 82, 16, 4, 0xdfe1df);
    for (let fl = 0; fl < 4; fl++) {
      box(site, cx - 39, cx + 39, TRAM_RAIL_Y + 1.1 + fl * 3.1, TRAM_RAIL_Y + 2.5 + fl * 3.1, 13.8, 14.0, rgb(0x7fa59a));
    }
  },

  'Solna centrum'(site) {
    const { cx } = site;
    // Rock cliff cutting on -z + 16-storey Dallas Tower & gold/green flats above it!
    box(site, cx - 55, cx + 55, TRAM_RAIL_Y, TRAM_RAIL_Y + 4.4, -14, -9.8, rgb(0x5d5c58), 12);
    landmarkBlock(site, cx + 21, -48, 20, 20, 16, 0xb9964a, { balconies: true });
    landmarkBlock(site, cx + 62, -52, 26, 16, 7, 0x5f7f62, { balconies: true });
  },

  'Solna station'(site) {
    const { cx } = site;
    // Curved concrete retaining wall on +z, 5 m rock cliff on -z, 15-storey light-blue tower!
    box(site, cx - 52, cx + 52, TRAM_RAIL_Y, TRAM_RAIL_Y + 5.2, 9.6, 11.2, rgb(0xb0aea8), 12);
    box(site, cx - 52, cx + 52, TRAM_RAIL_Y, TRAM_RAIL_Y + 5.0, -14.5, -9.8, rgb(0x5b5a56), 12);
    landmarkBlock(site, cx - 23, 38, 20, 18, 15, 0xd3dde3, { balconies: true });
  },

  'Bromma Blocks'(site) {
    const { cx } = site;
    // Brown brick office `#4a3d36` + blue construction hoarding `#2f62a8` on -z, grey hangar hall on +z!
    landmarkBlock(site, cx, -22, 46, 16, 4, 0x6b5a50, { roof: 0x1a1d22, yBase: TRAM_RAIL_Y - 5.1 });
    box(site, cx - 28, cx + 28, PLATFORM_Y, PLATFORM_Y + 2.2, -9.2, -9.0, rgb(0x2f62a8));
    landmarkBlock(site, cx + 10, 42, 72, 28, 3, 0x9aa0a4, { yBase: TRAM_RAIL_Y - 5.1 });
  },

  'Bromma flygplats'(site) {
    const { cx } = site;
    // 5 m tall galvanized airfield perimeter security fence with real chain-link mesh, breaking cleanly at the terminal gate!
    const fenceZ = -10.5;
    const gx = cx - 40;
    const gateLo = gx - 2.35, gateHi = gx + 2.35;
    const steel = rgb(0x8d979d);
    const meshSign = galvanizedMeshSign();
    // Top & mid rails split cleanly around the pedestrian gate opening (never crossing the gate!).
    for (const [a, b] of [[cx - 64, gateLo], [gateHi, cx + 52]] as const) {
      box(site, a, b, TRAM_RAIL_Y + 4.9, TRAM_RAIL_Y + 5.0, fenceZ - 0.04, fenceZ + 0.04, steel);
      box(site, a, b, TRAM_RAIL_Y + 2.4, TRAM_RAIL_Y + 2.5, fenceZ - 0.03, fenceZ + 0.03, steel);
      for (let fx = a; fx < b - 0.1; fx += 3) {
        const fb = Math.min(b, fx + 3);
        const w = fb - fx;
        const mid = (fx + fb) * 0.5;
        box(site, fx - 0.05, fx + 0.05, TRAM_RAIL_Y, TRAM_RAIL_Y + 5.0, fenceZ - 0.05, fenceZ + 0.05, steel);
        box(site, fx - 0.03, fx + 0.03, TRAM_RAIL_Y + 5.0, TRAM_RAIL_Y + 5.45, fenceZ - 0.45, fenceZ, steel);
        // Galvanized diamond chain-link mesh panels filling both lower and upper halves of the 5 m fence!
        place(site.s, meshSign, w - 0.06, 2.35, new Vector3(mid, TRAM_RAIL_Y + 1.22, fenceZ + 0.015), new Vector3(0, 0, 1));
        place(site.s, meshSign, w - 0.06, 2.35, new Vector3(mid, TRAM_RAIL_Y + 3.68, fenceZ + 0.015), new Vector3(0, 0, 1));
      }
      box(site, b - 0.05, b + 0.05, TRAM_RAIL_Y, TRAM_RAIL_Y + 5.0, fenceZ - 0.05, fenceZ + 0.05, steel);
    }
    // Paved concrete & pink-granite walkway leading straight from the platform ramp through the airport gate!
    box(site, gx - 2.6, gx + 4.8, TRAM_RAIL_Y - 0.14, TRAM_RAIL_Y + 0.02, -16.5, -3.4, rgb(0xb4b1ab), 8);
    box(site, gx - 2.4, gx + 2.4, TRAM_RAIL_Y - 0.04, TRAM_RAIL_Y + 0.05, fenceZ - 0.6, fenceZ + 0.6, rgb(0xc49c96));
    // Iconic Bromma Airport terminal pedestrian gate (`#343f4a`) at (-40, -10.5) with charcoal/orange "Tvärbanan / Tram" sign!
    for (const dx of [-2.2, 2.2]) box(site, gx + dx - 0.14, gx + dx + 0.14, TRAM_RAIL_Y, TRAM_RAIL_Y + 3.9, fenceZ - 0.14, fenceZ + 0.14, rgb(0x343f4a));
    box(site, gx - 2.34, gx + 2.34, TRAM_RAIL_Y + 3.82, TRAM_RAIL_Y + 3.96, fenceZ - 0.14, fenceZ + 0.14, rgb(0x343f4a));
    const gateSign = createCanvasSign(512, 160, (ctx, w, h) => {
      ctx.fillStyle = '#2f333b';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e08100';
      ctx.fillRect(0, 0, w, 14);
      drawTramGlyph(ctx, 22, 30, 96, '#ffffff');
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 54px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('Tvärbanan', 138, 86);
      ctx.fillStyle = '#f2c518';
      ctx.font = `600 34px ${FONT}`;
      ctx.fillText('Tram', 138, 134);
    });
    place(site.s, gateSign, 3.6, 1.05, new Vector3(gx, TRAM_RAIL_Y + 3.3, fenceZ + 0.16), new Vector3(0, 0, 1));
    place(site.s, gateSign, 3.6, 1.05, new Vector3(gx, TRAM_RAIL_Y + 3.3, fenceZ - 0.16), new Vector3(0, 0, -1));
    // Airfield runway apron + iconic round flaring Bromma control tower at (-65, -82) + cream 1940s terminal on +z!
    box(site, cx - 90, cx + 90, TRAM_RAIL_Y - 0.18, TRAM_RAIL_Y - 0.12, -95, -24, rgb(0x55585c), 24);
    const tx = cx - 65, tz = -82;
    const shaft = new CylinderGeometry(3.4, 2.5, 25, 16);
    site.s.lit.geometry(shaft, new Matrix4().setPosition(tx, TRAM_RAIL_Y + 12.5, tz), rgb(0xd8d5cc));
    shaft.dispose();
    const cab = new CylinderGeometry(4.9, 3.5, 4.4, 16);
    site.s.lit.geometry(cab, new Matrix4().setPosition(tx, TRAM_RAIL_Y + 27.2, tz), rgb(0x283846));
    cab.dispose();
    const cap = new CylinderGeometry(5.5, 5.2, 1.3, 16);
    site.s.lit.geometry(cap, new Matrix4().setPosition(tx, TRAM_RAIL_Y + 30.05, tz), rgb(0xe0ddd4));
    cap.dispose();
    landmarkBlock(site, cx + 48, 62, 76, 18, 4, 0xddd3bd, { roof: 0x5c534a, old: true });
    landmarkBlock(site, cx - 64, 40, 26, 16, 2, 0xe2c45a);
  },
};
