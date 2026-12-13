import { BoxGeometry, CylinderGeometry, Matrix4, Vector3 } from 'three';
import type { MeshBuilder } from './gfx/builder';
import { rgb, type RGB } from './gfx/color';
import { TRAIN_NOSE as NOSE } from './layout';

/**
 * Exterior nose geometry for SL Tvärbanan's two tram classes, derived directly from Stockholm reference photographs:
 * - A35 (CAF Urbos AXL): raked and gently curved tall windscreen (~0.45 m top rake), blue arched roof brow with
 *   central forehead lamp, sloped blue A-pillars with large black triangular side windows behind them, smiling black
 *   gloss lamp fascia with central white roundel and triple-lamp clusters (headlight + white marker + red tail),
 *   translucent turquoise sun-visor strip (mounted in `train.ts`), and clean blue bumper carrying CAF & fleet number.
 * - A32 (Bombardier Flexity Swift, 2023-24 blue repaint): raked windscreen under a sealed blue arched roof brow with
 *   a rounded-corner recessed black display aperture, large black side mirrors on bent arms, triangular side windows,
 *   smiling black lamp fascia with red trim `#be1b2e` underneath, projecting blue bumper, and high white roundel.
 *
 * `baseX` is the body end where the nose attaches (`end * halfLength` at outer ends, or `gx - end * TRAM_COUPLING_HALF_W`
 * at coupled ends), so coupled trams show real facing noses instead of flat walls.
 */

export interface TramFrontColors {
  body: RGB;
  roof: RGB;
  skirt: RGB;
  mask: RGB;
  bogie: RGB;
  visor?: RGB;
  trim?: RGB;
}

/** Key A35 lamp, display & visor coordinates relative to `(baseX, railY)`. */
export const A35_FRONT = {
  lampY: 1.12,
  lampZ: 0.86,
  lampDx: NOSE + 0.02,
  upperLampY: 3.04,
  upperLampZ: 0.90,
  upperLampDx: 0.39,
  topLampY: 3.40,
  topLampDx: 0.30,
  destY: 3.04,
  destDx: 0.45,
  destW: 1.32,
  destH: 0.24,
  destTilt: 0.23,
  visorY: 2.81,
  visorDx: 0.50,
  visorW: 1.88,
  visorH: 0.22,
  numY: 0.50,
  numDx: NOSE + 0.075,
};

/** Key A32 lamp & display coordinates relative to `(baseX, railY)`. */
export const A32_FRONT = {
  lampY: 1.06,
  lampZ: 0.88,
  lampDx: NOSE + 0.03,
  destY: 3.14,
  destDx: 0.36,
  destW: 1.34,
  destH: 0.24,
  numY: 1.06,
  numZ: 0.48,
  numDx: NOSE + 0.035,
};

const box = (b: MeshBuilder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: RGB) =>
  b.box(
    { x: Math.min(x0, x1), y: Math.min(y0, y1), z: Math.min(z0, z1) },
    { x: Math.max(x0, x1), y: Math.max(y0, y1), z: Math.max(z0, z1) },
    color,
    [],
    99,
  );

function quad(b: MeshBuilder, v0: Vector3, v1: Vector3, v2: Vector3, v3: Vector3, color: RGB, flip: boolean): void {
  if (flip) b.quad(v0, v3, v2, v1, color);
  else b.quad(v0, v1, v2, v3, color);
}

/** Adds a rounded rectangular ring of points in the yz plane at `x`. */
function roundedPts(x: number, halfW: number, y0: number, y1: number, r: number): Vector3[] {
  const pts: Vector3[] = [];
  const corners: Array<[number, number, number]> = [
    [halfW - r, y1 - r, 0],
    [-halfW + r, y1 - r, Math.PI / 2],
    [-halfW + r, y0 + r, Math.PI],
    [halfW - r, y0 + r, (3 * Math.PI) / 2],
  ];
  for (const [cz, cy, start] of corners) {
    for (let s = 0; s < 5; s++) {
      const a = start + (s / 5) * (Math.PI / 2);
      pts.push(new Vector3(x, cy + Math.sin(a) * r, cz + Math.cos(a) * r));
    }
  }
  return pts;
}

/** Sweeps a sequence of equal-length point rings with outward winding for `end` (+1 or -1). */
function sweepRings(b: MeshBuilder, rings: Vector3[][], paint: (p: Vector3) => RGB, end: 1 | -1): void {
  const flip = end < 0;
  for (let r = 0; r < rings.length - 1; r++) {
    const A = rings[r], B = rings[r + 1];
    const m = A.length;
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      const mid = A[i].clone().add(B[j]).multiplyScalar(0.5);
      quad(b, A[i], B[i], B[j], A[j], paint(mid), flip);
    }
  }
}

/** White circular emblem ring (clean geometric ring + horizontal bar). */
function whiteRoundel(b: MeshBuilder, fx: number, cy: number, radius: number, end: 1 | -1): void {
  const white = rgb(0xf0f3f6);
  const segs = 16;
  const rIn = radius * 0.72;
  const flip = end < 0;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const p0 = new Vector3(fx, cy + Math.sin(a0) * rIn, Math.cos(a0) * rIn);
    const p1 = new Vector3(fx, cy + Math.sin(a0) * radius, Math.cos(a0) * radius);
    const p2 = new Vector3(fx, cy + Math.sin(a1) * radius, Math.cos(a1) * radius);
    const p3 = new Vector3(fx, cy + Math.sin(a1) * rIn, Math.cos(a1) * rIn);
    quad(b, p0, p1, p2, p3, white, flip);
  }
  box(b, fx - 0.008, fx + 0.008, cy - radius * 0.14, cy + radius * 0.14, -rIn * 0.85, rIn * 0.85, white);
}

/** Roof height at lateral offset `z` matching `trainModel.ts` tram roof arc (`roofR = 2.35`, `roofTop = railY + 3.58`). */
function tramRoofY(railY: number, z: number): number {
  const roofR = 2.35;
  const roofTop = railY + 3.58;
  return roofTop - roofR + Math.sqrt(Math.max(0, roofR * roofR - z * z));
}

/** Builds a curved, arched blue roof brow bridging from the body roof arc at `x(0)` down to the windscreen header. */
function archedRoofBrow(
  ext: MeshBuilder,
  baseX: number,
  end: 1 | -1,
  halfW: number,
  railY: number,
  dxTop: number,
  yTopCenter: number,
  yTopEdge: number,
  hwTop: number,
  color: RGB,
): void {
  const flip = end < 0;
  const x = (dx: number) => baseX + end * dx;
  const segs = 10;
  const rows = [
    { t: 0, dx: 0, hw: halfW },
    { t: 0.45, dx: dxTop * 0.55, hw: halfW - (halfW - hwTop) * 0.35 },
    { t: 1, dx: dxTop, hw: hwTop },
  ];
  const grid: Vector3[][] = rows.map((row) => {
    const pts: Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const u = -1 + (2 * i) / segs;
      const z = u * row.hw;
      const yBody = tramRoofY(railY, u * halfW);
      const yFront = yTopCenter - (yTopCenter - yTopEdge) * u * u;
      const y = yBody + (yFront - yBody) * row.t;
      const bow = (1 - u * u) * 0.08 * row.t;
      pts.push(new Vector3(x(row.dx + bow), y, z));
    }
    return pts;
  });
  for (let r = 0; r < grid.length - 1; r++) {
    for (let i = 0; i < segs; i++) {
      quad(ext, grid[r][i], grid[r][i + 1], grid[r + 1][i + 1], grid[r + 1][i], color, flip);
    }
  }
}

/**
 * Builds the CAF Urbos AXL (A35) cab front attached at `baseX`, extending along `end` (+1 or -1).
 * Sloped & curved tall windscreen (~0.45 m top rake), blue roof brow arch, sloped blue A-pillars + large black
 * triangular side windows, smiling black lamp fascia with 3 lamps per side + white roundel, clean blue bumper.
 */
export function a35Nose(
  ext: MeshBuilder,
  glass: MeshBuilder,
  end: 1 | -1,
  baseX: number,
  halfW: number,
  railY: number,
  C: TramFrontColors,
): void {
  const flip = end < 0;
  const y = (h: number) => railY + h;
  const x = (dx: number) => baseX + end * dx;

  // 1. Lower hull sweeping from body end (dx = 0) to nose chin (dx = NOSE = 0.80), y = 0.24..1.38.
  const hw = halfW - 0.14; // 1.21 m
  const lowerRings = [
    roundedPts(x(0), halfW, y(0.24), y(1.38), 0.14),
    roundedPts(x(0.40), halfW - 0.04, y(0.24), y(1.37), 0.16),
    roundedPts(x(NOSE), hw, y(0.26), y(1.35), 0.18),
  ];
  sweepRings(ext, lowerRings, (p) => (p.y < y(0.32) ? C.skirt : C.body), end);

  const fx = x(NOSE);
  // Lower solid blue fascia below windscreen (0.26..1.35 m above rail), bowed gently forward in the middle.
  const fasciaSegs = 8;
  const bowAt = (u: number) => 0.06 * (1 - u * u);
  for (let i = 0; i < fasciaSegs; i++) {
    const u0 = -1 + (2 * i) / fasciaSegs;
    const u1 = -1 + (2 * (i + 1)) / fasciaSegs;
    const z0 = u0 * hw, z1 = u1 * hw;
    const x0 = x(NOSE + bowAt(u0)), x1 = x(NOSE + bowAt(u1));
    quad(ext, new Vector3(x0, y(0.26), z0), new Vector3(x1, y(0.26), z1), new Vector3(x1, y(1.35), z1), new Vector3(x0, y(1.35), z0), C.body, flip);
    // Seam cap closing bow to outer ring at NOSE.
    quad(ext, new Vector3(fx, y(0.26), z0), new Vector3(x0, y(0.26), z0), new Vector3(x1, y(0.26), z1), new Vector3(fx, y(0.26), z1), C.skirt, flip);
  }
  // Projecting lower bumper lip + slim recessed dark skirt undercut (no big coupler box hiding the fleet number!).
  box(ext, x(NOSE - 0.04), x(NOSE + 0.045), y(0.26), y(0.72), -(hw - 0.04), hw - 0.04, C.body);
  box(ext, x(NOSE - 0.02), x(NOSE + 0.04), y(0.20), y(0.28), -(hw - 0.16), hw - 0.16, C.skirt);
  // Small yellow marker badge centered on bumper directly above `CAF` + fleet number.
  box(ext, x(NOSE + 0.060), x(NOSE + 0.074), y(0.64), y(0.71), -0.10, 0.10, rgb(0xf2c200));

  // 2. Curved & raked windscreen (~0.45 m rake from dx = 0.78 at bottom y = 1.35 to dx = 0.33 at top y = 3.24).
  const dxBot = NOSE - 0.01; // 0.79
  const dxTop = 0.34;        // 0.45 m behind bottom!
  const yBot = y(1.35);
  const yTopCenter = y(3.26);
  const yTopEdge = y(3.16);
  const hwBot = hw - 0.06;   // 1.15
  const hwTop = halfW - 0.22; // 1.13
  const wSegs = 8;

  // Curved glass surface (8 columns x 3 rows) with dark rubber surround frame.
  const winPt = (u: number, v: number, inset = 0, push = 0): Vector3 => {
    const hwV = (hwBot + (hwTop - hwBot) * v) - inset;
    const z = u * hwV;
    const yHi = yTopCenter - (yTopCenter - yTopEdge) * u * u;
    const yy = yBot + (yHi - yBot) * v;
    const bow = (1 - u * u) * (0.08 - 0.015 * v);
    const dx = dxBot + (dxTop - dxBot) * v + bow + push;
    return new Vector3(x(dx), yy, z);
  };
  const vRows = [0, 0.35, 0.72, 1];
  for (let r = 0; r < vRows.length - 1; r++) {
    for (let i = 0; i < wSegs; i++) {
      const u0 = -1 + (2 * i) / wSegs;
      const u1 = -1 + (2 * (i + 1)) / wSegs;
      quad(glass, winPt(u0, vRows[r], 0.05), winPt(u1, vRows[r], 0.05), winPt(u1, vRows[r + 1], 0.05), winPt(u0, vRows[r + 1], 0.05), C.body, flip);
    }
  }
  // Slim black rubber sill & top header trim framing the windscreen.
  for (let i = 0; i < wSegs; i++) {
    const u0 = -1 + (2 * i) / wSegs;
    const u1 = -1 + (2 * (i + 1)) / wSegs;
    quad(ext, winPt(u0, 0, -0.02, 0.008), winPt(u1, 0, -0.02, 0.008), winPt(u1, 0.05, 0.04, 0.008), winPt(u0, 0.05, 0.04, 0.008), C.mask, flip);
    quad(ext, winPt(u0, 0.90, 0.04, 0.008), winPt(u1, 0.90, 0.04, 0.008), winPt(u1, 1.0, -0.02, 0.008), winPt(u0, 1.0, -0.02, 0.008), C.mask, flip);
  }

  // 3. Arched blue roof brow connecting the body roof arc smoothly down to the windscreen header!
  archedRoofBrow(ext, baseX, end, halfW, railY, dxTop, y(3.30), y(3.16), halfW - 0.14, C.body);

  // 4. Sloped blue A-pillars + sealed cab side cheeks + large black triangular side window behind each A-pillar!
  for (const side of [-1, 1] as const) {
    const zBody = side * halfW;
    const zBotOut = side * hw;
    const zTopOut = side * (halfW - 0.14);
    const yRoofEdge = tramRoofY(railY, halfW);
    const sideFlip = (end < 0) === (side > 0);
    // Blue side cheek connecting vertical body wall at x(0) forward to the raked A-pillar.
    quad(
      ext,
      new Vector3(x(0), y(1.36), zBody),
      new Vector3(x(dxBot), yBot, zBotOut),
      new Vector3(x(dxTop), yTopEdge, zTopOut),
      new Vector3(x(0), yRoofEdge, zBody),
      C.body,
      sideFlip,
    );
    // Large black triangular side window behind the sloped A-pillar (the unmistakable A35 profile!).
    quad(
      ext,
      new Vector3(x(0.03), y(1.42), zBody + side * 0.012),
      new Vector3(x(dxBot - 0.14), y(1.42), zBotOut + side * 0.022),
      new Vector3(x(dxTop + 0.05), y(2.86), zTopOut + side * 0.018),
      new Vector3(x(0.03), y(2.86), zBody + side * 0.012),
      C.mask,
      sideFlip,
    );
    // Sloped blue front A-pillar strip framing the windscreen edge.
    const pillarFlip = (end < 0) !== (side < 0);
    quad(
      ext,
      new Vector3(x(dxBot), yBot, side * hwBot),
      new Vector3(x(dxBot), yBot, zBotOut),
      new Vector3(x(dxTop), yTopEdge, zTopOut),
      new Vector3(x(dxTop), yTopEdge, side * hwTop),
      C.body,
      pillarFlip,
    );
    // Black rubber seal along inner edge of A-pillar.
    quad(
      ext,
      new Vector3(x(dxBot + 0.008), yBot, side * (hwBot - 0.06)),
      new Vector3(x(dxBot + 0.008), yBot, side * hwBot),
      new Vector3(x(dxTop + 0.008), yTopEdge, side * hwTop),
      new Vector3(x(dxTop + 0.008), yTopEdge, side * (hwTop - 0.06)),
      C.mask,
      pillarFlip,
    );
  }

  // 5. Smiling black gloss lamp fascia below the windscreen (0.76..1.35 m), bowing forward cleanly with the nose.
  const smileSegs = 10;
  for (let i = 0; i < smileSegs; i++) {
    const t0 = -1 + (2 * i) / smileSegs;
    const t1 = -1 + (2 * (i + 1)) / smileSegs;
    const z0 = t0 * (hw - 0.06), z1 = t1 * (hw - 0.06);
    const x0 = x(NOSE + bowAt(t0) + 0.015), x1 = x(NOSE + bowAt(t1) + 0.015);
    const lo0 = y(0.76 + 0.18 * t0 * t0);
    const lo1 = y(0.76 + 0.18 * t1 * t1);
    const hi = y(1.35);
    quad(ext, new Vector3(x0, lo0, z0), new Vector3(x1, lo1, z1), new Vector3(x1, hi, z1), new Vector3(x0, hi, z0), C.mask, flip);
  }

  // Central white roundel on the black lamp panel (1.02 m above rail, r = 0.16 m).
  whiteRoundel(ext, x(NOSE + bowAt(0) + 0.025), y(1.02), 0.16, end);

  // Triple lamp pods on each side of the smiling black fascia: main headlight + small white marker + red tail lamp!
  for (const side of [-1, 1] as const) {
    // Main headlight bezel (`z = ±0.86`).
    const mainX = x(NOSE + bowAt(0.72) + 0.02);
    const rim = new CylinderGeometry(0.075, 0.075, 0.03, 12);
    ext.geometry(rim, new Matrix4().makeRotationZ(Math.PI / 2).setPosition(mainX, y(A35_FRONT.lampY), side * A35_FRONT.lampZ), rgb(0x282d33));
    rim.dispose();
    // Small inner white daytime marker lamp (`z = ±0.66`).
    const smallW = new CylinderGeometry(0.038, 0.038, 0.03, 10);
    ext.geometry(smallW, new Matrix4().makeRotationZ(Math.PI / 2).setPosition(x(NOSE + bowAt(0.55) + 0.024), y(1.06), side * 0.66), rgb(0xe8eef4));
    smallW.dispose();
    // Small outer red tail/marker lamp (`z = ±1.02`).
    const smallR = new CylinderGeometry(0.036, 0.036, 0.03, 10);
    ext.geometry(smallR, new Matrix4().makeRotationZ(Math.PI / 2).setPosition(x(NOSE + bowAt(0.86) + 0.022), y(1.04), side * 1.02), rgb(0xb82424));
    smallR.dispose();
    // Upper corner marker housings flanking the destination display.
    const upper = new CylinderGeometry(0.075, 0.075, 0.03, 12);
    ext.geometry(upper, new Matrix4().makeRotationZ(Math.PI / 2).setPosition(x(A35_FRONT.upperLampDx), y(A35_FRONT.upperLampY), side * A35_FRONT.upperLampZ), rgb(0x2c3036));
    upper.dispose();
  }
  // Central forehead headlamp pod recessed into the arched blue roof brow.
  const brow = new CylinderGeometry(0.085, 0.085, 0.04, 12);
  ext.geometry(brow, new Matrix4().makeRotationZ(Math.PI / 2).setPosition(x(A35_FRONT.topLampDx), y(A35_FRONT.topLampY), 0), rgb(0x22262c));
  brow.dispose();

  // Single parked wiper blade following the windscreen slope.
  const wiper = new BoxGeometry(0.02, 0.72, 0.022);
  ext.geometry(wiper, new Matrix4().makeRotationZ(end * 0.23).makeRotationX(0.32).setPosition(x(dxBot - 0.06), y(1.70), -0.22), C.mask);
  wiper.dispose();
}

/**
 * Builds the Bombardier Flexity Swift (A32, 2023-24 blue repaint) cab front attached at `baseX`, extending along `end`.
 * Sealed arched blue roof brow with recessed rounded-corner black display aperture, raked windscreen, triangular side
 * windows, smiling black lamp fascia with red trim `#be1b2e`, projecting blue bumper, high white roundel, big mirrors.
 */
export function a32Nose(
  ext: MeshBuilder,
  glass: MeshBuilder,
  end: 1 | -1,
  baseX: number,
  halfW: number,
  railY: number,
  C: TramFrontColors,
): void {
  const flip = end < 0;
  const y = (h: number) => railY + h;
  const x = (dx: number) => baseX + end * dx;
  const hw = halfW - 0.14; // 1.21 m

  // 1. Lower hull sweeping from body end to nose chin (`y = 0.24..1.52`), leaving the upper cab open for raked glass.
  const lowerRings = [
    roundedPts(x(0), halfW, y(0.24), y(1.52), 0.16),
    roundedPts(x(0.42), halfW - 0.05, y(0.24), y(1.52), 0.18),
    roundedPts(x(NOSE), hw, y(0.26), y(1.50), 0.20),
  ];
  sweepRings(ext, lowerRings, (p) => (p.y < y(0.32) ? C.skirt : C.body), end);

  const fx = x(NOSE);
  const lower = roundedPts(fx, hw, y(0.26), y(1.50), 0.20);
  const lc = new Vector3(fx, y(0.88), 0);
  for (let i = 0; i < lower.length; i++) {
    const j = (i + 1) % lower.length;
    if (flip) ext.tri(lc, lower[j], lower[i], C.body);
    else ext.tri(lc, lower[i], lower[j], C.body);
  }
  // Projecting lower blue bumper & low skirt undercut (clear of the white roundel!).
  box(ext, x(NOSE - 0.02), x(NOSE + 0.08), y(0.26), y(0.76), -(hw - 0.06), hw - 0.06, C.body);
  box(ext, x(NOSE - 0.02), x(NOSE + 0.07), y(0.20), y(0.27), -(hw - 0.16), hw - 0.16, C.skirt);

  // 2. Sealed arched blue roof brow connecting the curved roof at x(0) cleanly down to the display header (`dx = 0.34`).
  const dxLo = NOSE - 0.02;
  const dxHi = 0.34;
  const yWinLo = y(1.50);
  const yWinHi = y(2.96);
  const yBrowTop = y(3.34);
  const yBrowEdge = y(3.16);
  const hwTop = halfW - 0.14;
  archedRoofBrow(ext, baseX, end, halfW, railY, dxHi, yBrowTop, yBrowEdge, hwTop, C.body);

  // Front blue header fascia between windscreen top (`2.96`) and roof brow (`3.34`), with recessed rounded-corner black display aperture!
  const hdrX = x(dxHi);
  const hSegs = 8;
  for (let i = 0; i < hSegs; i++) {
    const u0 = -1 + (2 * i) / hSegs, u1 = -1 + (2 * (i + 1)) / hSegs;
    const z0 = u0 * hwTop, z1 = u1 * hwTop;
    const hi0 = yBrowTop - (yBrowTop - yBrowEdge) * u0 * u0;
    const hi1 = yBrowTop - (yBrowTop - yBrowEdge) * u1 * u1;
    const bow0 = (1 - u0 * u0) * 0.08, bow1 = (1 - u1 * u1) * 0.08;
    quad(ext, new Vector3(x(dxHi + bow0), yWinHi, z0), new Vector3(x(dxHi + bow1), yWinHi, z1), new Vector3(x(dxHi + bow1), hi1, z1), new Vector3(x(dxHi + bow0), hi0, z0), C.body, flip);
  }
  // Rounded-corner black display surround inset inside the blue header fascia.
  const dispRing = roundedPts(hdrX + end * 0.065, 0.80, y(2.99), y(3.29), 0.10);
  const dc = new Vector3(hdrX + end * 0.065, y(3.14), 0);
  for (let i = 0; i < dispRing.length; i++) {
    const j = (i + 1) % dispRing.length;
    if (flip) ext.tri(dc, dispRing[j], dispRing[i], C.mask);
    else ext.tri(dc, dispRing[i], dispRing[j], C.mask);
  }

  // 3. Sealed blue side cheeks (no loose roof-corner triangles!) + triangular side windows + sloped A-pillars.
  const wLo = hw - 0.13, wHi = hwTop - 0.12;
  const yRoofEdge = tramRoofY(railY, halfW);
  for (const side of [-1, 1] as const) {
    const zBody = side * halfW;
    const zBot = side * hw;
    const zTop = side * hwTop;
    const sideFlip = (end < 0) === (side > 0);
    // Main side cheek up to roof edge (sealing the corner smoothly to `archedRoofBrow`!).
    quad(
      ext,
      new Vector3(x(0), y(1.50), zBody),
      new Vector3(x(dxLo), yWinLo, zBot),
      new Vector3(x(dxHi), yBrowEdge, zTop),
      new Vector3(x(0), yRoofEdge, zBody),
      C.body,
      sideFlip,
    );
    // Crisp triangular cab corner side window on the blue side cheek.
    quad(
      ext,
      new Vector3(x(0.04), y(1.62), zBody + side * 0.012),
      new Vector3(x(dxLo - 0.16), y(1.62), zBot + side * 0.022),
      new Vector3(x(dxHi - 0.04), y(2.92), zTop + side * 0.018),
      new Vector3(x(0.04), y(2.92), zBody + side * 0.012),
      C.mask,
      sideFlip,
    );
    // Sloped blue front A-pillars framing the raked glass.
    const pillarFlip = (end < 0) !== (side < 0);
    quad(
      ext,
      new Vector3(x(dxLo), yWinLo, side * wLo),
      new Vector3(x(dxLo), yWinLo, zBot),
      new Vector3(x(dxHi), yWinHi, zTop),
      new Vector3(x(dxHi), yWinHi, side * wHi),
      C.body,
      pillarFlip,
    );
    // Black rubber trim strip inside A-pillar.
    quad(
      ext,
      new Vector3(x(dxLo + 0.008), yWinLo, side * (wLo - 0.055)),
      new Vector3(x(dxLo + 0.008), yWinLo, side * (wLo + 0.005)),
      new Vector3(x(dxHi + 0.008), yWinHi, side * (wHi + 0.005)),
      new Vector3(x(dxHi + 0.008), yWinHi, side * (wHi - 0.055)),
      C.mask,
      pillarFlip,
    );
  }
  // Open raked windscreen glass.
  quad(
    glass,
    new Vector3(x(dxLo), yWinLo, -(wLo - 0.045)),
    new Vector3(x(dxLo), yWinLo, wLo - 0.045),
    new Vector3(x(dxHi), yWinHi, wHi - 0.045),
    new Vector3(x(dxHi), yWinHi, -(wHi - 0.045)),
    C.body,
    flip,
  );
  // Bottom black rubber sill strip at base of windscreen.
  quad(
    ext,
    new Vector3(x(dxLo + 0.01), y(1.44), -(wLo + 0.04)),
    new Vector3(x(dxLo + 0.01), y(1.44), wLo + 0.04),
    new Vector3(x(dxLo + 0.002), y(1.54), wLo + 0.04),
    new Vector3(x(dxLo + 0.002), y(1.54), -(wLo + 0.04)),
    C.mask,
    flip,
  );

  // 4. Smiling black gloss lamp panel + signature curved red trim line `#be1b2e` right underneath!
  const smileSegs = 10;
  const redTrim = C.trim ?? rgb(0xbe1b2e);
  for (let i = 0; i < smileSegs; i++) {
    const t0 = -1 + (2 * i) / smileSegs, t1 = -1 + (2 * (i + 1)) / smileSegs;
    const z0 = t0 * (hw - 0.04), z1 = t1 * (hw - 0.04);
    const lo0 = y(0.84 + 0.14 * t0 * t0), lo1 = y(0.84 + 0.14 * t1 * t1);
    const hi0 = y(1.26 + 0.08 * t0 * t0), hi1 = y(1.26 + 0.08 * t1 * t1);
    const px = fx + end * 0.022;
    quad(ext, new Vector3(px, lo0, z0), new Vector3(px, lo1, z1), new Vector3(px, hi1, z1), new Vector3(px, hi0, z0), C.mask, flip);
    quad(ext, new Vector3(px + end * 0.004, lo0 - 0.06, z0), new Vector3(px + end * 0.004, lo1 - 0.06, z1), new Vector3(px + end * 0.004, lo1, z1), new Vector3(px + end * 0.004, lo0, z0), redTrim, flip);
  }

  // White circular emblem centered on the projecting blue nose, well clear of any coupler!
  whiteRoundel(ext, x(NOSE + 0.088), y(0.56), 0.14, end);

  // Large black side mirrors on bent arms (the unmistakable A32 silhouette!).
  for (const side of [-1, 1] as const) {
    const mz = side * (halfW + 0.18);
    box(ext, x(0.18), x(0.24), y(2.44), y(2.49), side * (halfW - 0.02), mz, C.mask);
    box(ext, x(0.18), x(0.24), y(1.88), y(1.93), side * (halfW - 0.02), mz, C.mask);
    box(ext, x(0.18), x(0.32), y(1.86), y(2.48), mz - side * 0.03, mz + side * 0.08, C.mask);
  }

  // Headlamp + small outer marker bezels on the smiling black band.
  for (const side of [-1, 1] as const) {
    const rim = new CylinderGeometry(0.075, 0.075, 0.03, 12);
    ext.geometry(rim, new Matrix4().makeRotationZ(Math.PI / 2).setPosition(x(A32_FRONT.lampDx), y(A32_FRONT.lampY), side * A32_FRONT.lampZ), rgb(0x282d33));
    rim.dispose();
    const marker = new CylinderGeometry(0.035, 0.035, 0.03, 10);
    ext.geometry(marker, new Matrix4().makeRotationZ(Math.PI / 2).setPosition(x(A32_FRONT.lampDx), y(1.06), side * 1.04), rgb(0xb82424));
    marker.dispose();
  }

  // Wiper blade following the raked windscreen.
  const wiper = new BoxGeometry(0.02, 0.68, 0.022);
  ext.geometry(wiper, new Matrix4().makeRotationZ(end * 0.30).makeRotationX(0.28).setPosition(x(dxLo - 0.10), y(1.88), -0.18), C.mask);
  wiper.dispose();
}
