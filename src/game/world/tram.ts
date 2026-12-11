import { BufferGeometry, Float32BufferAttribute, Vector3, type Texture } from 'three';
import { MeshBuilder, type Paint } from '../gfx/builder';
import { cached, canvas, finish } from '../gfx/textures';
import { mix, rgb, type RGB } from '../gfx/color';
import { fbm3, noise3 } from '../gfx/noise';
import { CANOPY } from '../layout';
import type { Physics } from '../physics';
import { OPEN, type Clearing } from './outdoor';
import { PAINT } from './parts';
import type { Section } from './section';
import { place, textSign } from './signage';

/**
 * A light rail stop beside an open-air station, under the same concrete deck: Tvärbanan's at Gullmarsplan, after
 * OpenStreetMap (two tracks 9 m apart beside the metro's, the stop on the station's west half and the line going into
 * a tunnel under the bus terminal to the east) and photos of it: a low island platform of grey slabs between the two
 * tracks, the fence along the metro's tracks, the deck's raw concrete overhead with strip lights and the contact wire
 * hung from it, and an SL Flexity Swift (A32) in blue at the platform. Beyond the station's fence, out of reach.
 */
export interface TramStopDef {
  /** The side of the line it lies on, across. */
  side: 1 | -1;
  /** The platform, from the station's middle along x. */
  platform: readonly [number, number];
  /** Where the tracks go into the tunnel, from the station's middle along x; they run on to the station's end the other way. */
  portal: number;
  /** The stop's name, on its boards. */
  name: string;
  /** The line's number and where its trams go, on their displays: those out of the tunnel round the curve, and back. */
  line: string;
  towards: readonly [string, string];
}

/** Across the line, from its axis: the tracks, the island between them and the wall behind (meters). */
export const TRAM = {
  near: 13.4,
  edge: 1.5,
  /** The island's surface over the rails' foot: a low platform for low-floor trams. */
  platformY: 0.32,
  islandHalf: 3,
  wallThick: 0.6,
  contactY: 5.2,
  /** How far the tracks run on straight past the platform's end before they curve away, and the curve's radius. */
  straightOn: 4,
  radius: 85,
  /** How far round the curve a tram's run goes (radians), and how far into the tunnel it begins (m). */
  arc: 1.35,
  tunnel: 40,
  /** The tram: length, width, and the height of its roof. */
  length: 30,
  width: 2.65,
  height: 3.35,
};

const far = () => TRAM.near + 2 * TRAM.edge + 2 * TRAM.islandHalf;
const islandZ = () => TRAM.near + TRAM.edge + TRAM.islandHalf;
/** The outer face of the wall behind the far track. */
export const tramOuter = (): number => far() + 2.2 + TRAM.wallThick;

/** The ground beside the station the stop takes, kept clear of grass, trees and houses (`openGround`). */
export function tramClearing(t: TramStopDef, xa: number, xb: number): Clearing {
  const [z0, z1] = [t.side * (OPEN.fenceZ + 0.1), t.side * tramOuter()].sort((p, q) => p - q);
  return { x0: xa, x1: xb, z0, z1 };
}

const CONCRETE = (p: Vector3): RGB => mix(rgb(0x7e7b74), rgb(0x9c988f), fbm3(p.x * 0.3, p.y * 0.4, p.z * 0.3, 3, 641));
const SLABS = (p: Vector3): RGB => {
  const seam = Math.abs(((p.x / 0.6) % 1 + 1) % 1 - 0.5) > 0.47 || Math.abs(((p.z / 0.6) % 1 + 1) % 1 - 0.5) > 0.47;
  return seam ? rgb(0x6e6e6a) : mix(rgb(0x8e8e8a), rgb(0xa4a49e), noise3(p.x * 2, 0, p.z * 2, 642));
};
/** SL's blue all over the trams, their dark glass, the black round their lamps, the bellows, the roof's grey-blue. */
const BLUE = rgb(0x2a7ccc);
const GLASS = rgb(0x1e262e);
const PANEL = rgb(0x16181a);
/** The windscreen, paler than the side windows with the sky in it. */
const SCREEN = rgb(0x52626e);
const WHITE = rgb(0xf2f4f6);
const BELLOWS = rgb(0xb6bec6);
const ROOF = rgb(0x5c7f9e);

/**
 * The stop beside a station from `xa` to `xb` along x, its middle at `cx`, under a deck whose underside is `deck`:
 * the tracks, the island, the wall, the deck over it all, the contact wires, the lights, the tunnel mouth and a tram.
 */
export function buildTramStop(s: Section, physics: Physics, t: TramStopDef, cx: number, xa: number, xb: number, deck: number, lamp: RGB): void {
  const Z0 = (z: number) => t.side * z;
  const solid = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) => physics.box({ x: x0, y: y0, z: Math.min(Z0(z0), Z0(z1)) }, { x: x1, y: y1, z: Math.max(Z0(z0), Z0(z1)) });
  const dir = t.portal > 0 ? 1 : -1;
  const [p0, p1] = [cx + t.platform[0], cx + t.platform[1]];
  // Straight from the tunnel mouth past the platform, then curving away from the metro beyond it, out from under the
  // deck and past the station's end (at Gullmarsplan toward Fredriksdalsbron).
  const bend = dir > 0 ? p0 - TRAM.straightOn : p1 + TRAM.straightOn;
  // Out of reach behind the station's fence, but solid: the track bed, the island and the wall behind.
  solid(xa, xb, OPEN.fenceZ + 0.1, tramOuter(), -1, -0.02);
  solid(p0, p1, islandZ() - TRAM.islandHalf, islandZ() + TRAM.islandHalf, -1, TRAM.platformY);
  const portalX = cx + t.portal;
  const [endX0, endX1] = dir > 0 ? [xb - TRAM.wallThick, xb] : [xa, xa + TRAM.wallThick];
  const [wallX0, wallX1] = dir > 0 ? [bend, endX0] : [endX1, bend];
  solid(wallX0, wallX1, tramOuter() - TRAM.wallThick, tramOuter() + 1, -1, CANOPY.deckY);
  solid(endX0, endX1, OPEN.fenceZ + 0.25, tramOuter(), -1, CANOPY.deckY);
  const [cx0, cx1] = dir > 0 ? [portalX, endX0] : [endX1, portalX];
  solid(cx0, cx1, OPEN.fenceZ + 0.25, OPEN.fenceZ + 0.6, -1, CANOPY.deckY);
  if (s.dry) return;
  const Z = (z: number) => t.side * z;
  const span = (z0: number, z1: number) => [Math.min(Z(z0), Z(z1)), Math.max(Z(z0), Z(z1))] as const;
  const portal = portalX;
  // Extend straight rails a little inside the dark tunnel mouths so they disappear cleanly into the shadows.
  const inRails = dir > 0 ? Math.min(endX0, portal + 12) : Math.max(endX1, portal - 12);
  const [ta, tb] = dir > 0 ? [bend, inRails] : [inRails, bend];
  const [oa, ob] = dir > 0 ? [bend, portal] : [portal, bend];
  const tracks = [TRAM.near, far()];
  const outer = tramOuter();
  // Ground bed across the whole cleared span (stopping short of the end wall so no faces share x = xb); beyond the
  // tunnel mouth a concrete box under the bus terminal closes the tracks off on all sides.
  const [ka, kb] = dir > 0 ? [xa, portal] : [portal, xb];
  const [ga, gb] = dir > 0 ? [xa, endX0] : [endX1, xb];
  const [ba, bb] = span(OPEN.fenceZ + 0.1, outer - TRAM.wallThick);
  s.lit.box({ x: ga, y: -0.5, z: ba }, { x: gb, y: 0, z: bb }, PAINT.ballast, ['ny'], 10);
  const [ca, cb] = span(OPEN.fenceZ + 0.25, OPEN.fenceZ + 0.6);
  s.lit.box({ x: cx0, y: -0.5, z: ca }, { x: cx1, y: CANOPY.deckY, z: cb }, CONCRETE, [], 3);
  for (const zc of tracks) {
    for (let x = ta + 0.4; x < tb; x += 0.9) s.lit.box({ x: x - 0.12, y: 0, z: Z(zc) - 1.25 }, { x: x + 0.12, y: 0.12, z: Z(zc) + 1.25 }, PAINT.sleeper, ['ny'], 99);
    for (const off of [-0.72, 0.72]) {
      const rz = Z(zc) + off;
      s.lit.box({ x: ta, y: 0.12, z: rz - 0.035 }, { x: tb, y: 0.28, z: rz + 0.035 }, (_p, n) => (n.y > 0.5 ? PAINT.railTop : PAINT.steel), ['ny'], 5);
    }
    // The contact wire, on hangers from the deck outside the tunnel mouth.
    s.lit.box({ x: ta, y: TRAM.contactY, z: Z(zc) - 0.015 }, { x: tb, y: TRAM.contactY + 0.03, z: Z(zc) + 0.015 }, PAINT.cable, ['px', 'nx']);
    for (let x = oa + 4; x < ob; x += 9) s.lit.box({ x: x - 0.02, y: TRAM.contactY + 0.03, z: Z(zc) - 0.02 }, { x: x + 0.02, y: CANOPY.deckY, z: Z(zc) + 0.02 }, PAINT.cable, ['py', 'ny']);
  }
  curve(s, t, cx, bend, -dir as 1 | -1, t.side, dir > 0 ? xa : xb);

  // The island: grey slabs, a white edge with a band of tactile paving inside it, on a concrete kerb.
  const zi = islandZ();
  const [ia, ib] = span(zi - TRAM.islandHalf, zi + TRAM.islandHalf);
  s.lit.box({ x: p0, y: 0, z: ia }, { x: p1, y: TRAM.platformY, z: ib }, (p, n) => (n.y > 0.5 ? SLABS(p) : CONCRETE(p)), ['ny'], 3);
  for (const edge of [-1, 1]) {
    const ze = zi + edge * TRAM.islandHalf;
    const [wa, wb] = span(ze - edge * 0.3, ze);
    s.lit.box({ x: p0, y: TRAM.platformY, z: wa }, { x: p1, y: TRAM.platformY + 0.01, z: wb }, rgb(0xeeeeea), ['ny'], 5);
    const [ka, kb] = span(ze - edge * 0.9, ze - edge * 0.6);
    s.lit.box({ x: p0, y: TRAM.platformY, z: ka }, { x: p1, y: TRAM.platformY + 0.012, z: kb }, rgb(0xd8d4c6), ['ny'], 5);
  }
  // Stairs up from the platform's end at the tunnel, into the deck toward the hall, behind a railing.
  const stairEnd = t.portal > 0 ? p1 : p0;
  for (let k = 0; k < 18; k++) {
    const x = stairEnd - dir * (14 - k * 0.6);
    s.lit.box({ x: Math.min(x, x + dir * 0.6), y: TRAM.platformY, z: Z(zi) - 1.2 }, { x: Math.max(x, x + dir * 0.6), y: TRAM.platformY + (k + 1) * 0.3, z: Z(zi) + 1.2 }, CONCRETE, ['ny'], 3);
    // The stair's concrete cheeks, a balustrade either side stepping up with it.
    for (const side of [-1, 1]) s.lit.box({ x: Math.min(x, x + dir * 0.6), y: TRAM.platformY, z: Z(zi) + side * 1.3 - 0.1 }, { x: Math.max(x, x + dir * 0.6), y: Math.min(CANOPY.deckY, TRAM.platformY + (k + 1) * 0.3 + 1.0), z: Z(zi) + side * 1.3 + 0.1 }, CONCRETE, ['ny'], 3);
  }

  // The wall behind the far track, all the way to the station's end to enclose the tunnel box, plus the end wall and deck.
  const [wa, wb] = span(outer - TRAM.wallThick, outer);
  s.lit.box({ x: wallX0, y: -0.5, z: wa }, { x: wallX1, y: CANOPY.deckY, z: wb }, CONCRETE, [], 3);
  const [ea0, ea1] = span(OPEN.fenceZ + 0.25, outer);
  s.lit.box({ x: endX0, y: -0.5, z: ea0 }, { x: endX1, y: CANOPY.deckY, z: ea1 }, CONCRETE, [], 3);
  const [da, db] = span(OPEN.fenceZ + 1.5, outer);
  s.lit.box({ x: xa, y: CANOPY.deckY, z: da }, { x: xb, y: CANOPY.deckY + 1.2, z: db }, rgb(deck));
  const [ea, eb] = span(OPEN.fenceZ + 0.6, OPEN.fenceZ + 1.6);
  s.lit.box({ x: ka, y: CANOPY.deckY - 0.7, z: ea }, { x: kb, y: CANOPY.deckY, z: eb }, rgb(deck));
  // A red band along the beam over the metro's fence on the open stop, as the station's own.
  const [ra, rb] = span(OPEN.fenceZ + 1.6, OPEN.fenceZ + 1.62);
  s.lit.box({ x: ka, y: CANOPY.deckY - 0.6, z: ra }, { x: kb, y: CANOPY.deckY - 0.15, z: rb }, rgb(0xc0302a), ['py', 'ny']);
  // Strip lights down the island under the deck.
  for (let x = p0 + 3; x < p1 - 2; x += 4.5) {
    s.unlit.box({ x: x - 1.9, y: CANOPY.deckY - 0.06, z: Z(zi) - 0.09 }, { x: x + 1.9, y: CANOPY.deckY, z: Z(zi) + 0.09 }, rgb(0xf2f5ee));
  }
  // As the metro's island, a light at every strip; over the tracks and the wall every other.
  for (let x = p0 + 3; x < p1 - 2; x += 4.5) s.light(x, CANOPY.deckY - 0.6, Z(zi), lamp, 0.65, 10);
  for (let x = Math.min(oa, ob) + 4.5; x < Math.max(oa, ob); x += 9) for (const zc of tracks) s.light(x, CANOPY.deckY - 0.8, Z(zc), lamp, 0.55, 10);

  // The tunnel mouth: the wall across with two dark openings, lined deep inside so no daylight leaks and trams emerge cleanly.
  const [ma, mb] = t.portal > 0 ? [portal, portal + 1] : [portal - 1, portal];
  const holes = tracks.map((zc) => span(zc - 2.1, zc + 2.1));
  const top = 4.9;
  const [t0, t1] = dir > 0 ? [mb, endX0] : [endX1, ma];
  let z = Math.min(Z(OPEN.fenceZ + 0.6), Z(outer));
  for (const [h0, h1] of [...holes].sort((p, q) => p[0] - q[0])) {
    if (h0 > z) s.lit.box({ x: ma, y: -0.5, z }, { x: mb, y: CANOPY.deckY, z: h0 }, CONCRETE, [], 3);
    s.lit.box({ x: ma, y: top, z: h0 }, { x: mb, y: CANOPY.deckY, z: h1 }, CONCRETE, [], 3);
    // Dark tunnel bore running back to the closed end wall (trams start well inside at TRAM.tunnel).
    s.lit.box({ x: t0, y: top, z: h0 }, { x: t1, y: top + 0.1, z: h1 }, rgb(0x101214), ['py']);
    s.lit.box({ x: t0, y: -0.5, z: h0 - 0.1 }, { x: t1, y: top, z: h0 }, rgb(0x0e1012), ['py', 'ny']);
    s.lit.box({ x: t0, y: -0.5, z: h1 }, { x: t1, y: top, z: h1 + 0.1 }, rgb(0x0e1012), ['py', 'ny']);
    z = h1;
  }
  const zEnd = Math.max(Z(OPEN.fenceZ + 0.6), Z(outer));
  if (zEnd > z) s.lit.box({ x: ma, y: -0.5, z }, { x: mb, y: CANOPY.deckY, z: zEnd }, CONCRETE, [], 3);

  // Chain-link fencing just outside the metro's fence rails, as far as the tunnel mouth (beyond it the wall).
  const zf = Z(OPEN.fenceZ + 0.005);
  const [fa, fb] = dir > 0 ? [xa, portal] : [portal, xb];
  s.artLayer(chainLink()).gridQuad(new Vector3(fa, -0.3, zf), new Vector3(fb, -0.3, zf), new Vector3(fb, OPEN.fenceH + 0.1, zf), new Vector3(fa, OPEN.fenceH + 0.1, zf), rgb(0xb4bab6), 4);

  // The stop's name boards, hanging over the island (the trams come and go: `trams.ts`).
  const board = textSign(t.name, 1024, 160, '#1c3f7a', '#ffffff');
  for (const dx of [0.25, 0.75]) {
    const x = p0 + dx * (p1 - p0);
    s.lit.box({ x: x - 0.02, y: CANOPY.deckY - 1.6, z: Z(zi) - 0.02 }, { x: x + 0.02, y: CANOPY.deckY, z: Z(zi) + 0.02 }, PAINT.fixture);
    for (const face of [-1, 1]) place(s, board, 2.4, 0.38, new Vector3(x + face * 0.03, CANOPY.deckY - 1.85, Z(zi)), new Vector3(face, 0, 0));
  }
}

/** The two kinds of tram on Tvärbanan: CAF's A35 (most of them) and Bombardier's older A32, both now all in SL blue. */
export type TramKind = 'a35' | 'a32';

/**
 * A tram of Tvärbanan, its middle at the origin on the rails, heading along +x, after photos of them in SL's blue
 * livery: five sections on three bogies, 30 m long, blue all over with tall dark windows, pale bellows between the
 * sections and boxes of equipment on the roof; headlamps ahead and red lamps behind, the destination over the glass.
 * The A35 (CAF Urbos) has an upright front, a black panel round its lamps with SL's white disc, glazed doors and two
 * white lines along its sides; the A32 (Flexity Swift) a raked windscreen over a black band, a red strip under it,
 * SL's disc on the blue below and blue doors with tall oval windows. Lit as the trains are (`trams.ts` moves it).
 */
export function tramGeometry(kind: TramKind): BufferGeometry {
  const b = new MeshBuilder();
  const { length, width, height } = TRAM;
  const w = width / 2;
  const floor = 0.35;
  const half = length / 2;
  const a35 = kind === 'a35';
  const sill = a35 ? 1.0 : 1.1, head = a35 ? 2.6 : 2.5;
  const bothSides = (x0: number, x1: number, y0: number, y1: number, out: number, paint: Paint) => {
    for (const side of [-1, 1]) b.box({ x: x0, y: y0, z: Math.min(side * w, side * (w + out)) }, { x: x1, y: y1, z: Math.max(side * w, side * (w + out)) }, paint, ['ny', 'py'], 1);
  };
  // Five sections with bellows between them: pale on the A35, dark on the A32.
  const sections = [0, 0.22, 0.4, 0.6, 0.78, 1].map((f) => -half + f * length);
  // A double door on each side in each section but the short middle one, in the end ones toward the middle.
  const doorAt = (k: number, a: number, c: number) => (k === 0 ? a + 0.62 * (c - a) : k === 4 ? a + 0.38 * (c - a) : k === 2 ? null : (a + c) / 2);
  for (let k = 0; k + 1 < sections.length; k++) {
    const [a, c] = [sections[k] + (k > 0 ? 0.25 : 0), sections[k + 1] - (k < 4 ? 0.25 : 0)];
    b.box({ x: a, y: floor, z: -w }, { x: c, y: sill, z: w }, BLUE, [], 2);
    b.box({ x: a, y: sill, z: -w + 0.02 }, { x: c, y: head, z: w - 0.02 }, (_p, n) => (Math.abs(n.z) > 0.5 ? GLASS : BLUE), [], 2);
    b.box({ x: a, y: head, z: -w }, { x: c, y: height - 0.15, z: w }, BLUE, [], 2);
    b.box({ x: a + 0.25, y: height - 0.15, z: -w + 0.2 }, { x: c - 0.25, y: height, z: w - 0.2 }, ROOF, ['ny'], 2);
    // On the roof, the boxes of equipment over the end sections (the middle section carries the pantograph).
    if (k === 0 || k === 4) b.box({ x: a + 0.9, y: height, z: -0.95 }, { x: c - 0.9, y: height + 0.36, z: 0.95 }, ROOF, ['ny'], 2);
    if (k < 4) b.box({ x: c, y: floor + 0.1, z: -w + 0.1 }, { x: c + 0.5, y: height - 0.1, z: w - 0.1 }, a35 ? BELLOWS : rgb(0x1e2022), ['ny', 'py'], 1);
    const door = doorAt(k, a, c);
    const [d0, d1] = door === null ? [c, c] : [door - 0.68, door + 0.68];
    // Blue posts between the windows, clear of the door.
    for (let px = a + 1.5; px < c - 0.5; px += 1.75) if (px < d0 - 0.2 || px > d1 + 0.2) bothSides(px - 0.07, px + 0.07, sill, head, 0.01, BLUE);
    // The A35's two white lines along its side, broken by the door.
    if (a35) for (const y of [0.62, 0.76]) for (const [u, v] of [[a, d0], [d1, c]]) if (v - u > 0.1) bothSides(u, v, y, y + 0.045, 0.012, WHITE);
    if (door === null) continue;
    if (a35) {
      // Glazed leaves in a blue frame, with a dark seam down the middle.
      bothSides(d0, d1, floor + 0.05, head - 0.05, 0.012, BLUE);
      for (const [u, v] of [[d0 + 0.1, door - 0.04], [door + 0.04, d1 - 0.1]]) bothSides(u, v, 0.55, head - 0.2, 0.02, GLASS);
    } else {
      // Blue leaves, each with a tall oval window (as a narrow dark pane), the seam between them.
      bothSides(d0, d1, floor + 0.05, head - 0.05, 0.012, BLUE);
      for (const m of [door - 0.34, door + 0.34]) bothSides(m - 0.16, m + 0.16, 0.9, 2.2, 0.02, GLASS);
      bothSides(door - 0.015, door + 0.015, floor + 0.05, head - 0.05, 0.02, GLASS);
    }
  }
  // The pantograph over the middle section, up to the wire.
  const mid = (sections[2] + sections[3]) / 2;
  const PANTO = rgb(0x3a3e42);
  b.box({ x: mid - 0.8, y: height, z: -0.5 }, { x: mid + 0.8, y: height + 0.3, z: 0.5 }, ROOF, ['ny'], 1);
  b.box({ x: mid - 0.8, y: height + 0.3, z: -0.04 }, { x: mid + 0.8, y: height + 0.36, z: 0.04 }, PANTO);
  b.box({ x: mid - 0.04, y: height + 0.36, z: -0.04 }, { x: mid + 0.04, y: TRAM.contactY - 0.06, z: 0.04 }, PANTO, ['ny']);
  b.box({ x: mid - 0.3, y: TRAM.contactY - 0.06, z: -0.7 }, { x: mid + 0.3, y: TRAM.contactY, z: 0.7 }, PANTO);
  for (const end of [-1, 1]) front(b, end as 1 | -1, half, w, floor, height, kind);
  // Bogies down to the rails.
  for (const f of [0.11, 0.5, 0.89]) {
    const bx = -half + f * length;
    b.box({ x: bx - 1.2, y: 0.12, z: -0.95 }, { x: bx + 1.2, y: floor, z: 0.95 }, rgb(0x2a2c2e), ['ny']);
  }
  return b.build();
}

/** Each kind's cab, out from the body's end: its nose, and where the windscreen meets the roof (the A35's near upright). */
const CAB: Record<TramKind, { nose: number; back: number }> = { a35: { nose: 0.45, back: 0.12 }, a32: { nose: 0.6, back: 0.02 } };
/** The destination display in the black band over the windscreen, whose top is `below` under the roof: up from it, and its half width. */
const DISPLAY = { below: 0.75, y0: 0.06, y1: 0.29, halfW: 0.85 };

/**
 * The destination displays of a tram of `kind`, as textured quads just out from the black band at both ends, each
 * reading left to right from ahead of it (u along the text, v up): `trams.ts` lays its lit text on them.
 */
export function tramDisplayGeometry(kind: TramKind): BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const [y0, y1] = [TRAM.height - DISPLAY.below + DISPLAY.y0, TRAM.height - DISPLAY.below + DISPLAY.y1];
  for (const end of [-1, 1]) {
    const x = end * (TRAM.length / 2 + CAB[kind].back + 0.025);
    // Seen from ahead of this end, its left is toward +z at +x and -z at -x.
    const [zl, zr] = [end * DISPLAY.halfW, -end * DISPLAY.halfW];
    const quad = [[zl, y0, 0, 0], [zr, y0, 1, 0], [zr, y1, 1, 1], [zl, y0, 0, 0], [zr, y1, 1, 1], [zl, y1, 0, 1]];
    for (const [z, y, u, v] of quad) { position.push(x, y, z); uv.push(u, v); }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * The front at `end` (+1 ahead, -1 behind) of a tram whose body ends at `half`: a blue nose and skirt, the black panel
 * or band round the lamps, the windscreen leaning back from the nose to the cab's roof (upright on the A35), the
 * black band of the destination display over it (its text in `tramDisplayGeometry`) and SL's white disc. Faces on both sides, as it is seen either way round.
 */
function front(b: MeshBuilder, end: 1 | -1, half: number, w: number, floor: number, height: number, kind: TramKind): void {
  const a35 = kind === 'a35';
  const fx = end * half;
  const nose = fx + end * CAB[kind].nose;
  const X = (x0: number, x1: number) => [Math.min(x0, x1), Math.max(x0, x1)] as const;
  const at = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, paint: Paint) => {
    const [xa, xb] = X(x0, x1);
    b.box({ x: xa, y: y0, z: z0 }, { x: xb, y: y1, z: z1 }, paint, [], 1);
  };
  const [panel0, panel1] = a35 ? [0.6, 1.25] : [0.9, 1.25];
  // The skirt and bumper in blue, the black panel round the lamps above it, and the A32's red trim proud of the nose.
  at(fx, nose, floor - 0.1, panel0, -w + 0.12, w - 0.12, BLUE);
  at(fx, nose - end * 0.03, panel0, panel1, -w + 0.15, w - 0.15, PANEL);
  if (!a35) at(nose, nose + end * 0.015, panel0 - 0.06, panel0 - 0.02, -w + 0.22, w - 0.22, rgb(0xc02a2a));
  // The windscreen, from the top of the panel at the nose back to where the cab's roof begins.
  const top = height - DISPLAY.below;
  const back = fx + end * CAB[kind].back;
  const lean = nose - end * 0.05;
  const zw = w - 0.15;
  const g = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const [p, q, r, s] = [g(lean, panel1, -zw), g(lean, panel1, zw), g(back, top, zw), g(back, top, -zw)];
  b.quad(p, q, r, s, SCREEN);
  b.quad(s, r, q, p, SCREEN);
  // Its sides: glass in the A35's wrap-round, blue on the A32, closed cleanly back to the body.
  for (const side of [-1, 1]) {
    const [u, v, t, uTop] = [g(fx, panel1, side * zw), g(lean, panel1, side * zw), g(back, top, side * zw), g(fx, top, side * zw)];
    b.quad(u, v, t, uTop, a35 ? SCREEN : BLUE);
    b.quad(uTop, t, v, u, a35 ? SCREEN : BLUE);
  }
  // Over it, the destination in a black band, then blue up to the roof.
  at(fx, back + end * 0.02, top, top + 0.35, -w + 0.15, w - 0.15, PANEL);
  // Either side of the display on the A35, a small round marker lamp (`tramDisplayGeometry` lays the display on the band).
  if (a35) for (const side of [-1, 1]) at(back + end * 0.02, back + end * 0.035, top + 0.12, top + 0.23, side * 1.05 - 0.055, side * 1.05 + 0.055, rgb(0xf4f2ea));
  at(fx, back, top + 0.35, height - 0.15, -w + 0.12, w - 0.12, BLUE);
  // Lamps: white ahead, red behind, at the panel's outer corners; SL's disc in the middle.
  const face = nose - end * 0.03;
  const lampY = a35 ? 0.92 : 1.05;
  for (const side of [-1, 1]) {
    at(face, face + end * 0.02, lampY - 0.09, lampY + 0.09, side * 0.95 - 0.12, side * 0.95 + 0.12, end > 0 ? rgb(0xfff6e0) : rgb(0xc02020));
    at(face, face + end * 0.02, lampY - 0.06, lampY + 0.06, side * 0.62 - 0.07, side * 0.62 + 0.07, end > 0 ? rgb(0xf4f0e4) : rgb(0x801818));
  }
  const discY = a35 ? 0.92 : 0.6;
  const discX = a35 ? face : nose;
  at(discX, discX + end * 0.02, discY - 0.14, discY + 0.14, -0.14, 0.14, WHITE);
}

/** Faces up whichever way round `a`, `b`, `c`, `d` (x, z) run. */
function flat(s: Section, a: Vector3, b: Vector3, c: Vector3, d: Vector3, paint: RGB | ((p: Vector3) => RGB)): void {
  if ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) >= 0) s.lit.quad(a, b, c, d, paint);
  else s.lit.quad(d, c, b, a, paint);
}

/** Outward offsets from each curved track's centreline to the catenary poles either side (clearing the 30 m tram's swing). */
export const CURVE_POLE_OFF = { near: 3.3, far: -3.0 } as const;

/** Pole pairs and wire points along the curve out in the open, past `deckEnd`. */
export function tramCurvePoles(t: TramStopDef, cx: number, deckEnd: number): Array<{ near: Vector3; far: Vector3; wires: readonly [Vector3, Vector3] }> {
  const dir = t.portal > 0 ? 1 : -1;
  const way = -dir as 1 | -1;
  const [p0, p1] = [cx + t.platform[0], cx + t.platform[1]];
  const x0 = dir > 0 ? p0 - TRAM.straightOn : p1 + TRAM.straightOn;
  const R = TRAM.radius;
  const r1 = R - (far() - TRAM.near);
  const cz = t.side * (TRAM.near + R);
  const at = (r: number, a: number, off = 0) => new Vector3(x0 + way * (r + off) * Math.sin(a), 0, cz - t.side * (r + off) * Math.cos(a));
  const out: Array<{ near: Vector3; far: Vector3; wires: readonly [Vector3, Vector3] }> = [];
  for (let a = 0.1; a < TRAM.arc; a += 25 / R) {
    const near = at(R, a, CURVE_POLE_OFF.near);
    const farPole = at(r1, a, CURVE_POLE_OFF.far);
    if (way * (near.x - deckEnd) < 1 || way * (farPole.x - deckEnd) < 1) continue;
    out.push({ near, far: farPole, wires: [at(R, a), at(r1, a)] });
  }
  return out;
}

/**
 * The two tracks curving away from the line beyond the straight, from `x0` toward `way` along x and away from the
 * metro (`side`): ballast, sleepers and rails on an arc round a centre on the far side, with the contact wires on
 * cross-spans between poles once it is out from under the deck (past `deckEnd`). Not walkable: beyond the fences.
 */
function curve(s: Section, t: TramStopDef, cx: number, x0: number, way: 1 | -1, side: 1 | -1, deckEnd: number): void {
  const R = TRAM.radius;
  const cz = side * (TRAM.near + R);
  const at = (r: number, a: number, off = 0) => new Vector3(x0 + way * (r + off) * Math.sin(a), 0, cz - side * (r + off) * Math.cos(a));
  const STEP = 0.03;
  const rails = (y: number) => (p: Vector3) => (p.y >= y - 0.001 ? PAINT.railTop : PAINT.steel);
  const radii = [R, R - (far() - TRAM.near)];
  for (const r of radii) {
    // Lay rails half a tram length past `TRAM.arc` so a tram at the end of its run never overhangs bare grass.
    const end = TRAM.arc + (TRAM.length / 2 + 1) / r;
    for (let a = 0; a < end - 1e-6; a += STEP) {
      const b = Math.min(end, a + STEP);
      const lift = (v: Vector3, y: number) => v.setY(y);
      // The ballast, and its sides down to the ground beyond the station's bed.
      const [o0, o1, i0, i1] = [at(r, a, -1.7), at(r, b, -1.7), at(r, b, 1.7), at(r, a, 1.7)];
      flat(s, lift(o0.clone(), 0.01), lift(o1.clone(), 0.01), lift(i0.clone(), 0.01), lift(i1.clone(), 0.01), PAINT.ballast);
      for (const [p, q] of [[o0, o1], [i1, i0]]) s.lit.quad(lift(p.clone(), -0.3), lift(q.clone(), -0.3), lift(q.clone(), 0.01), lift(p.clone(), 0.01), PAINT.ballast);
      // The rails: their heads, and an inner face.
      for (const off of [-0.72, 0.72]) {
        const [m0, m1, n1, n0] = [at(r, a, off - 0.035), at(r, b, off - 0.035), at(r, b, off + 0.035), at(r, a, off + 0.035)];
        flat(s, lift(m0, 0.28), lift(m1, 0.28), lift(n1, 0.28), lift(n0, 0.28), rails(0.28));
        const [f0, f1] = [at(r, a, off), at(r, b, off)];
        s.lit.quad(lift(f0.clone(), 0.12), lift(f1.clone(), 0.12), lift(f1.clone(), 0.28), lift(f0.clone(), 0.28), PAINT.steel);
        s.lit.quad(lift(f1.clone(), 0.12), lift(f0.clone(), 0.12), lift(f0.clone(), 0.28), lift(f1.clone(), 0.28), PAINT.steel);
      }
      // The contact wire.
      const [w0, w1] = [at(r, a), at(r, b)];
      s.lit.quad(lift(w0.clone(), TRAM.contactY), lift(w1.clone(), TRAM.contactY), lift(w1.clone(), TRAM.contactY + 0.03), lift(w0.clone(), TRAM.contactY + 0.03), PAINT.cable);
      s.lit.quad(lift(w1.clone(), TRAM.contactY), lift(w0.clone(), TRAM.contactY), lift(w0.clone(), TRAM.contactY + 0.03), lift(w1.clone(), TRAM.contactY + 0.03), PAINT.cable);
    }
    // Sleepers, one every 0.9 m along the arc.
    const da = 0.9 / r;
    for (let a = da / 2; a < end; a += da) {
      const [p, q, u, v] = [at(r, a - 0.12 / r, -1.25), at(r, a + 0.12 / r, -1.25), at(r, a + 0.12 / r, 1.25), at(r, a - 0.12 / r, 1.25)].map((w) => w.setY(0.12));
      flat(s, p, q, u, v, PAINT.sleeper);
    }
  }
  // Out in the open, poles outside both tracks every 25 m, a cross-span wire between them and droppers to the contact wires.
  const mast = rgb(0x6a6f6a);
  for (const { near, far: farPole, wires } of tramCurvePoles(t, cx, deckEnd)) {
    for (const p of [near, farPole]) s.lit.box({ x: p.x - 0.12, y: -0.3, z: p.z - 0.12 }, { x: p.x + 0.12, y: 7, z: p.z + 0.12 }, mast, ['ny']);
    s.lit.quad(near.clone().setY(6.4), farPole.clone().setY(6.4), farPole.clone().setY(6.45), near.clone().setY(6.45), PAINT.cable);
    s.lit.quad(farPole.clone().setY(6.4), near.clone().setY(6.4), near.clone().setY(6.45), farPole.clone().setY(6.45), PAINT.cable);
    for (const w of wires) {
      s.lit.box({ x: w.x - 0.015, y: TRAM.contactY + 0.03, z: w.z - 0.015 }, { x: w.x + 0.015, y: 6.4, z: w.z + 0.015 }, PAINT.cable, ['py', 'ny']);
    }
  }
}

/** Where a tram stands on a stop's track: its middle, and its heading as a turn about y from +x. */
export interface TramPose { x: number; z: number; yaw: number }

/**
 * A track of the stop beside a station whose middle is at `cx` (0 the one beside the metro, 1 the far one), as a
 * tram runs it: from `TRAM.tunnel` m inside the tunnel, out past the platform and round the curve to where the tracks
 * end. `length` is the whole way, `stop` how far along it a tram stands with its middle at the platform's.
 */
export function tramPath(t: TramStopDef, cx: number, track: 0 | 1): { length: number; stop: number; at(d: number): TramPose } {
  const dir = t.portal > 0 ? 1 : -1;
  const [p0, p1] = [cx + t.platform[0], cx + t.platform[1]];
  const bend = dir > 0 ? p0 - TRAM.straightOn : p1 + TRAM.straightOn;
  const start = cx + t.portal + dir * TRAM.tunnel;
  const zc = track === 0 ? TRAM.near : far();
  const r = TRAM.radius - (zc - TRAM.near);
  const cz = t.side * (TRAM.near + TRAM.radius);
  const straight = dir * (start - bend);
  const middle = (p0 + p1) / 2 - dir * 4;
  return {
    length: straight + r * TRAM.arc,
    stop: dir * (start - middle),
    at(d) {
      if (d <= straight) return { x: start - dir * d, z: t.side * zc, yaw: dir > 0 ? Math.PI : 0 };
      const a = (d - straight) / r;
      const [tx, tz] = [-dir * Math.cos(a), t.side * Math.sin(a)];
      return { x: bend - dir * r * Math.sin(a), z: cz - t.side * r * Math.cos(a), yaw: Math.atan2(-tz, tx) };
    },
  };
}

/** A chain-link fence's wire diamonds, five centimetres across, see-through between them (`cutout`). */
function chainLink(): Texture {
  return cached('chain-link', () => {
    const [c, ctx] = canvas(128, 128);
    ctx.strokeStyle = '#d8dcd8';
    ctx.lineWidth = 2.2;
    for (let k = -128; k <= 256; k += 16) {
      ctx.beginPath();
      ctx.moveTo(k, 0);
      ctx.lineTo(k + 128, 128);
      ctx.moveTo(k, 128);
      ctx.lineTo(k + 128, 0);
      ctx.stroke();
    }
    const t = finish(c, 0.4);
    t.userData.cutout = true;
    return t;
  });
}
