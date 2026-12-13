import { LOADING_SLICE_MS, nextFrame } from './frames';
import { BoxGeometry, CylinderGeometry, Group, Matrix4, CatmullRomCurve3, TubeGeometry, Vector3, type BufferGeometry } from 'three';
import { MeshBuilder, type BoxFace, type Paint } from './gfx/builder';
import { rgb, scale, type RGB } from './gfx/color';
import { a32SeatTexture, a35SeatTexture, cabinPosterTexture, columnTexture, flexSignTexture, routeMapTexture, seatBackTexture, tramRouteMapTexture, vinylTexture, weaveTexture } from './gfx/textures';
import type { LineDef } from './line';
import { A32 as A32_STOCK, A35 as A35_STOCK, A35_SINGLE as A35S_STOCK, CABIN_DESIGN as I, C20 as C20_STOCK, C30 as C30_STOCK, X60 as X60_STOCK, X1 as X1_STOCK, CONTACT_WIRE_Y, CAB_DEPTH, SEAT_LAYOUT, TRAM_BELLOWS_HALF_W, TRAM_COUPLING_HALF_W, TRAM_GAUGE, TRAIN_JOINT_HALF_W, TRAIN_END_TRIM, DOOR_HALF_W, DOOR_TOP, PLATFORM_Y, TRAIN_HALF_L, TRAIN_HALF_W, TRAIN_NOSE, TRAIN_ROOF, type Stock } from './layout';
import { Section } from './world/section';
import { a32Nose, a35Nose } from './tramFront';
import { X60_BAND, X60_DEST, X60_NOSE_START, x60CabFrom, x60CabSide, x60FrontX, x60Inside, x60Nose } from './x60Front';

/**
 * Geometry for a train of Stockholm's C20 stock (or the red line's C30, see `C30_LOOK`): rounded
 * blue cab fronts with a black windshield mask, ribbed stainless sides below
 * a dark window band, blue above the band and around the car ends, a smooth
 * arched roof, and the interior of the renovated C20: side seats along one
 * wall and groups of four across the aisle, flex areas with lean bars, navy
 * seats patterned with triangles and yellow priority seats, yellow grab
 * poles, a yellow cab bulkhead and a curved ceiling, lit by its own cove
 * strips (baked), so it reads as lit even deep in a tunnel. Where two units
 * are coupled each has its cab, closed off by a bulkhead: there is no way
 * through from one unit to the next.
 */

export const L = TRAIN_HALF_L;
export const W = TRAIN_HALF_W;
export const FLOOR = PLATFORM_Y;
export const WIN_LO = 2.0;
export const WIN_HI = 2.95;
export const NOSE = TRAIN_NOSE;

/** Height where the side walls meet the arched roof. */
const SHOULDER = 3.35;

export type TrainVariant = 'c20' | 'c30' | 'x60' | 'x1' | 'a35' | 'a35s' | 'a32' | 'silver' | 'cab' | 'retro' | 'retro30';

/**
 * How a train's front is laid out: the round lamps under the C20's windscreen (and the old stock's), the C30's lamp
 * strips and ring of light, the X60's nearly upright front (`x60Front.ts`), the X1's flat front with two windscreens,
 * or Tvärbanan's A35 (CAF Urbos AXL) and A32 (Bombardier Flexity Swift) tram fronts (`tramFront.ts`).
 */
export type Front = 'round' | 'c30' | 'x60' | 'x1' | 'a35' | 'a32';

/** The stock a variant is built on: the C30's for the red line's trains, today's and in the time machine. */
export function stockOf(variant: TrainVariant): Stock {
  if (variant === 'x60') return X60_STOCK;
  if (variant === 'x1') return X1_STOCK;
  if (variant === 'a35') return A35_STOCK;
  if (variant === 'a35s') return A35S_STOCK;
  if (variant === 'a32') return A32_STOCK;
  return variant === 'c30' || variant === 'retro30' ? C30_STOCK : C20_STOCK;
}

/** Whether a variant is a Tvärbanan tram. */
export const isTramVariant = (variant: TrainVariant): boolean => variant === 'a35' || variant === 'a35s' || variant === 'a32';

/** Every how many of the blue line's trains is a C30: some of the line's trains have been since August 2026, the rest are C20s. */
const BLUE_C30_EVERY = 3;

/** The stock of a line's `slot`th train: red = C30, blue = 1/3 C30, green = C20, commuter = X60, tram = 2/3 A35 + 1/3 A32 (route 31 single A35). */
export function lineStock(line: LineDef['id'], slot: number, routeNumber?: string): 'c20' | 'c30' | 'x60' | 'a35' | 'a35s' | 'a32' {
  if (line === 'tram') {
    if (routeNumber === '31') return 'a35s';
    return slot % 3 === 1 ? 'a32' : 'a35';
  }
  if (line === 'commuter' || line === 'gnesta') return 'x60';
  if (line === 'red') return 'c30';
  // Not 2, 5, ...: those are the trains that rest in the summer timetable (`summerRest`), and the C30s should still run.
  return line === 'blue' && slot % BLUE_C30_EVERY === 1 ? 'c30' : 'c20';
}

const C20 = {
  body: rgb(0xbfc8ce),
  rib: rgb(0xaab4bb),
  roof: rgb(0xb9bec4),
  band: rgb(0x262a30),
  mask: rgb(0x101216),
  blue: rgb(0x3177b9),
  skirt: rgb(0x23262b),
  bogie: rgb(0x1f2023),
  wheel: rgb(0x55585c),
  bellows: rgb(0x1c1d1f),
  screen: rgb(0x0f151c),
  lining: rgb(0xdededa),
  ceiling: rgb(0xf1f1ee),
  mullion: rgb(0xc9cccc),
  /** The seats' shells and the groups' pedestals. */
  shell: rgb(0x3a3e44),
  /** The dark base under the side seats. */
  plinth: rgb(0x4b5056),
  yellow: rgb(0xe7c92b),
  /** The renovated C20's cab bulkhead and its door are yellow. */
  cab: rgb(0xecc436),
  cabDoor: rgb(0xe2b82e),
  gangway: rgb(0x8f959a),
  /** Tints the seat backs' fabric. */
  seat: rgb(0x55688c),
  cushion: rgb(0x40475a),
  /** The priority seats' fabric: yellow in the renovated C20, for contrast. */
  priority: rgb(0xf2c53d),
  /** Triangles on the seat backs, or plain fabric. */
  patterned: true,
  /** Tints the floor's vinyl. */
  floor: rgb(0xffffff),
  /** The C30's smooth sides with a window per bay, instead of the C20's ribbed steel and window band. */
  smooth: false,
  /** The cab front around the windscreen. */
  nose: rgb(0x3177b9),
  /** A light around the windscreen, as the C30's front has, or none. */
  frame: null as RGB | null,
  /** The X60's blue band along the cantrail and down round its front, and the pale line along it, or none. */
  cantrail: null as readonly [RGB, RGB] | null,
  /** Pantographs on the roof, for the overhead line: over these sections (by index). */
  pantographs: [] as readonly number[],
  /** How the front is laid out (see `Front`). */
  front: 'round' as Front,
  /** The X1's sides: a pane to each bay in a painted body, fluted below the windows, instead of the C20's ribs and band. */
  fluted: false,
  /** The X1's white lines: a broad one under the windows and a thin one over them, round the front too (`X1_STRIPES`). */
  stripes: false,
  /** Air-conditioning pods on the roof, which the X1 never had. */
  roofPods: true,
  /**
   * Today's fittings inside: the line map over the windows, the door columns' speaker grills and emergency panels,
   * and the posters ("Plats för alla", passenger information). The time machine's 1975 has plain walls and columns.
   */
  modern: true,
  /** White painted door surround on Tvärbanan's A35 and A32 trams, or null. */
  doorField: null as RGB | null,
  /** Horizontal white accent lines on the body side (meters above rail top): A35 has [0.68, 0.99]. */
  sideLines: [] as readonly number[],
  /** Turquoise sun-visor film behind the upper windscreen on A35, or null. */
  visorFilm: null as RGB | null,
  /** Thin red trim line under the headlamp band on A32, or null. */
  trim: null as RGB | null,
};

type Palette = typeof C20;

/**
 * The C30, from photographs: a smooth white body with a dark skirt, a window to each bay, blue doors, and a front of
 * one tall pane of black glass inside a ring of light, white ahead and pink behind (`c30LightRing`), with white cheeks
 * either side carrying the lamps in narrow black strips. Inside, pale walls, yellow poles and seats in grey with black and white
 * triangles, the priority seats yellow.
 */
const C30_LOOK: Palette = {
  ...C20,
  body: rgb(0xe9ebed), rib: rgb(0xe9ebed), roof: rgb(0xc4c9cd), band: rgb(0x23272c), mask: rgb(0x0b0d10),
  blue: rgb(0x2c6db4), skirt: rgb(0x3b3f45), lining: rgb(0xe8e9e7), ceiling: rgb(0xf5f5f3), mullion: rgb(0xd3d6d6),
  shell: rgb(0x2f3339), plinth: rgb(0x5a5f66), cab: rgb(0xdfe2e2), cabDoor: rgb(0xcfd3d5), gangway: rgb(0xa3a8ac),
  seat: rgb(0x5d626b), cushion: rgb(0x3a3e45), floor: rgb(0xd8d8d6),
  smooth: true, nose: rgb(0xe9ebed), frame: rgb(0xf7fbff), front: 'c30',
};

/**
 * The X60, from photographs of SL's units: a smooth silver body with a dark skirt, a window to each bay, blue doors,
 * a blue band with a pale blue line along the cantrail that turns down round the black shield of a nearly upright
 * front (`x60Front.ts`), and a pantograph. Inside, pale grey walls, yellow poles
 * and handles, and groups of four in a strong blue.
 */
const X60_LOOK: Palette = {
  ...C30_LOOK,
  body: rgb(0xd7dbde), rib: rgb(0xd7dbde), roof: rgb(0xa9aeb3), mask: rgb(0x0b0d10), blue: rgb(0x2a6cc0), skirt: rgb(0x3a3f45),
  nose: rgb(0xd7dbde), frame: null, yellow: C20.yellow, seat: rgb(0x2a3fae), cushion: rgb(0x233697), priority: rgb(0x2a3fae),
  patterned: false, cab: rgb(0xd7dadb), cabDoor: rgb(0xc7cbcd), lining: rgb(0xe4e6e7), ceiling: rgb(0xd9dcdd), floor: rgb(0x8f969c),
  cantrail: [rgb(0x2a6cc0), rgb(0x8cc4ee)], pantographs: [1], front: 'x60',
};

/**
 * The time machine's commuter trains: the X1, SL's pendeltåg, styled after photographs of unit 3084: dark steel blue
 * with a grey roof, fluted below the windows, one pane to each bay, with the broad white line under the windows and
 * the thin one above them running round the flat front. Two big windscreens with the destination card in the left one,
 * round headlamps under the white line, the unit number twice below them, and two marker lamps in a dark housing on
 * the dome. Inside, as delivered: light grey walls, dark blue vinyl 2+3 sofas, steel poles.
 */
const X1_LOOK: Palette = {
  ...C20,
  body: rgb(0x45708f), rib: rgb(0x4d7999), roof: rgb(0x8b9094), band: rgb(0x45708f), mask: rgb(0x14181c),
  blue: rgb(0x45708f), skirt: rgb(0x26292c), nose: rgb(0x45708f), bogie: rgb(0x222326),
  lining: rgb(0xccd0cf), ceiling: rgb(0xe4e5e1), mullion: rgb(0xaeb3b5), shell: rgb(0x8d9396), plinth: rgb(0x4a4d50),
  yellow: rgb(0xb8bcbf), cab: rgb(0xbcc1c1), cabDoor: rgb(0xa7acae), gangway: rgb(0x2e3033),
  seat: rgb(0x26355a), cushion: rgb(0x1f2b4a), priority: rgb(0x26355a), patterned: false, floor: rgb(0x5a5750),
  pantographs: [0, 2, 4], front: 'x1', fluted: true, stripes: true, roofPods: false, modern: false,
};

/**
 * The time machine's 1975: the old green Cx stock. Inside, from photos of
 * the preserved cars: mustard-cream walls and seat shells, brown ribbed
 * seats, a polished steel ceiling, steel poles and a dark ribbed floor.
 */
const RETRO: Palette = {
  ...C20,
  body: rgb(0x5f9a6c), rib: rgb(0x578f63), roof: rgb(0x8a9290), band: rgb(0x2b3a30), blue: rgb(0x4d8a5c), nose: rgb(0x4d8a5c),
  mask: rgb(0x1c2420), skirt: rgb(0x2a2c2a),
  lining: rgb(0xe2cb8a), ceiling: rgb(0xc9cbcb), mullion: rgb(0xb9b39c), shell: rgb(0xe3cb84),
  yellow: rgb(0xb8bcbf), cab: rgb(0xe0c46a), cabDoor: rgb(0xd6b75a), gangway: rgb(0x2e2a24), plinth: rgb(0x4a4238),
  seat: rgb(0x8c4a28), cushion: rgb(0x7d4224), priority: rgb(0x8c4a28), patterned: false, floor: rgb(0x4d4b47), modern: false,
};

/**
 * Silverpilen: unpainted aluminium like the C5 prototype cars. Inside, from
 * photos of the preserved car 2901: beige walls, rust-brown ribbed seats in
 * pale shells, steel poles and a dark ribbed floor, all a little yellowed.
 */
const SILVER: Palette = {
  ...C20,
  body: rgb(0xc9ccce), rib: rgb(0xb6babd), roof: rgb(0xa4a8ab), blue: rgb(0xb3b7ba),
  band: rgb(0x1b1d20), mask: rgb(0x16181b), skirt: rgb(0x2a2b2d),
  lining: rgb(0xcbc39c), ceiling: rgb(0xd8d0b0), mullion: rgb(0xb3a78c), shell: rgb(0xcfcab5),
  yellow: rgb(0xa9adaf), cab: rgb(0xc4b894), cabDoor: rgb(0x55595f), gangway: rgb(0x1f1e1c), plinth: rgb(0x6f8a78),
  seat: rgb(0xa35a33), cushion: rgb(0x96522e), priority: rgb(0xa35a33), patterned: false, floor: rgb(0x4a4844),
};

/**
 * Tvärbanan's A35 (CAF Urbos AXL): SL blue body and roof cove, two crisp white lines at 0.68 and 0.99 m above rail,
 * white door fields up to the roof, black bellows, turquoise sun visor, cool white interior with yellow poles and
 * navy-and-turquoise track-map upholstery.
 */
const A35_LOOK: Palette = {
  ...C30_LOOK,
  body: rgb(0x2a7ccc), rib: rgb(0x2a7ccc), nose: rgb(0x2a7ccc), blue: rgb(0x16181a), roof: rgb(0x2a7ccc),
  band: rgb(0x1e262e), mask: rgb(0x111419), screen: rgb(0x3f4d57), skirt: rgb(0x1f4f86),
  bogie: rgb(0x2a2c2e), wheel: rgb(0x55585c), bellows: rgb(0x1c1d20),
  lining: rgb(0xe9eae8), ceiling: rgb(0xf2f2f0), mullion: rgb(0xd5d8d9),
  shell: rgb(0xc4c8cb), plinth: rgb(0x3e4246), yellow: rgb(0xf2c200),
  cab: rgb(0x17191b), cabDoor: rgb(0x22262a), gangway: rgb(0xc9cccd),
  seat: rgb(0xffffff), cushion: rgb(0x1b1e3c), priority: rgb(0xffffff), patterned: true,
  floor: rgb(0xb9bbb9), smooth: true, frame: null, cantrail: null,
  pantographs: [1, 4], front: 'a35', fluted: false, stripes: false, roofPods: true, modern: true,
  doorField: rgb(0xe4e7ea), sideLines: [0.68, 0.99], visorFilm: rgb(0x1fa79b), trim: null,
};

/** Single-unit A35 (route 31): identical look, one pantograph on its middle section (index 1). */
const A35S_LOOK: Palette = { ...A35_LOOK, pantographs: [1] };

/**
 * Tvärbanan's A32 (Bombardier Flexity Swift, 2023-24 repaint): SL blue body, wide white door fields, light-grey
 * pleated bellows, raked windscreen with protruding black display cap and side mirrors, red front accent `#be1b2e`,
 * and warm vanilla-yellow interior with black shells and royal-blue doodle fabric.
 */
const A32_LOOK: Palette = {
  ...A35_LOOK,
  bellows: rgb(0xc3c4c1), mask: rgb(0x0d0f12),
  cab: rgb(0xe8cf9a), cabDoor: rgb(0xdec38c),
  lining: rgb(0xefe0b8), mullion: rgb(0xe4d2a4), ceiling: rgb(0xf0f0ec), gangway: rgb(0xb9bcbd),
  shell: rgb(0x282b30), cushion: rgb(0x2340a6), floor: rgb(0xa8aaac), yellow: rgb(0xf4c20d),
  front: 'a32', doorField: rgb(0xeceef0), sideLines: [], visorFilm: null, trim: rgb(0xbe1b2e),
};

/** Cab bulkhead x for a given stock. */
export const stockCabX = (stock: Stock): number => stock.halfLength - 2.3;
/** Interior wall half-width for a given stock. */
export const stockInner = (stock: Stock): number => stock.halfWidth - 0.1;

/** Intervals of the side wall that are not door openings. */
export function wallSegments(stock: Stock = C20_STOCK): Array<[number, number]> {
  const halfL = stock.halfLength;
  const segs: Array<[number, number]> = [];
  let x = -halfL;
  for (const d of [...stock.doors].sort((a, b) => a - b)) {
    segs.push([x, d - DOOR_HALF_W]);
    x = d + DOOR_HALF_W;
  }
  segs.push([x, halfL]);
  return segs;
}

/** Joint half-width at `x` for `stock`: narrower bellows and full-nose coupling gaps on Tvärbanan trams. */
export function jointHalfW(stock: Stock, x: number): number {
  if (stock.railY <= 0) return TRAIN_JOINT_HALF_W;
  if (stock.couplings.some((c) => Math.abs(c - x) < 1e-6)) return TRAM_COUPLING_HALF_W;
  return TRAM_BELLOWS_HALF_W;
}

/** Non-overlapping exterior panels, leaving an actual gap for every rubber joint or coupled tram nose. */
export function bodyPanels(stock: Stock = C20_STOCK): Array<{ a: number; b: number; blue: boolean }> {
  const halfL = stock.halfLength;
  const panels: Array<{ a: number; b: number; blue: boolean }> = [];
  for (const section of stock.sections) {
    const left = section.center - section.halfLength;
    const right = section.center + section.halfLength;
    const lo = left + (left > -halfL + 1e-6 ? jointHalfW(stock, left) : 0);
    const hi = right - (right < halfL - 1e-6 ? jointHalfW(stock, right) : 0);
    for (const [start, end] of wallSegments(stock)) {
      const a = Math.max(start, lo), b = Math.min(end, hi);
      if (b <= a) continue;
      const cuts = [a, lo + TRAIN_END_TRIM, hi - TRAIN_END_TRIM, b].filter((x) => x >= a && x <= b).sort((x, y) => x - y);
      for (let i = 1; i < cuts.length; i++) {
        if (cuts[i] <= cuts[i - 1]) continue;
        const mid = (cuts[i] + cuts[i - 1]) / 2;
        panels.push({ a: cuts[i - 1], b: cuts[i], blue: mid < lo + TRAIN_END_TRIM || mid > hi - TRAIN_END_TRIM });
      }
    }
  }
  return panels;
}

/** One seat: its cushion's centre and the way its sitter faces. */
export interface CabinSeat {
  x: number;
  z: number;
  /** Facing along the train (x) in the groups of four, across the aisle (z) on the side seats. */
  fx: number;
  fz: number;
  kind: 'facing' | 'side';
  /** Yellow fabric: the side row's seat by a door. */
  priority: boolean;
  /** How much of its row it takes across the car, and whether it is the row's seat by the aisle. */
  width: number;
  aisle: boolean;
}

/**
 * The X1's sofas across the car: two seats on one side of the aisle and three on the other (`across`), so its aisle
 * runs off the middle, still wide enough to walk.
 */
const X1_SOFAS = { [-1]: { seats: 2, aisle: 0.56 }, [1]: { seats: 3, aisle: 0.22 } } as const;

const TRAM_AISLE = 0.44;
const isTramStyle = (style: SeatStyle): boolean => style === 'a35' || style === 'a35s' || style === 'a32';

/** Where the aisle runs across the car for a seating: negative edge, positive edge and its middle. */
export function aisleBounds(style: SeatStyle): { neg: number; pos: number; center: number } {
  if (style === 'x1') return { neg: -X1_SOFAS[-1].aisle, pos: X1_SOFAS[1].aisle, center: (-X1_SOFAS[-1].aisle + X1_SOFAS[1].aisle) / 2 };
  if (isTramStyle(style)) return { neg: -TRAM_AISLE, pos: TRAM_AISLE, center: 0 };
  return { neg: -I.seatAisle, pos: I.seatAisle, center: 0 };
}

/** The centre line of the walkable aisle across the car (0 except on the X1's 2+3 seating). */
export function aisleCenter(style: SeatStyle): number {
  return aisleBounds(style).center;
}

/** Moves a local cabin point `(x, z)` clear of coupled cabs and into the stock's walkable aisle. */
export function clearAislePoint(stock: Stock, style: SeatStyle, x: number, z: number): { x: number; z: number } {
  const cabX = stockCabX(stock);
  let nx = Math.max(-cabX + 0.5, Math.min(cabX - 0.5, x));
  for (const c of stock.couplings) {
    if (Math.abs(nx - c) < CAB_DEPTH + 0.5) nx = c + (nx >= c ? 1 : -1) * (CAB_DEPTH + 0.5);
  }
  const { neg, pos, center } = aisleBounds(style);
  // Leave room for the player's capsule (radius 0.3) plus Rapier's 0.02 skin inside the seat colliders (0.02 inside edges).
  const lo = neg + 0.35, hi = pos - 0.35;
  const nz = lo <= hi ? Math.max(lo, Math.min(hi, z)) : center;
  return { x: nx, z: nz };
}

/** Floor along one wall taken by seats, from `a` to `b` along the train and out to `z` from the center line. */
export interface SeatBay {
  a: number;
  b: number;
  side: 1 | -1;
  z: number;
}

/** A flex area for prams, wheelchairs and walkers along one wall, with a lean bar and no seats. */
export interface FlexArea {
  a: number;
  b: number;
  side: 1 | -1;
}

interface Seating {
  seats: CabinSeat[];
  bays: SeatBay[];
  flex: FlexArea[];
}

/**
 * How a train is furnished: the renovated C20's side seats, groups of four and flex areas,
 * or the older stock's groups of four all along (the time machine's 1975
 * and Silverpilen); `c30` and `classic30` are the same on the C30's layout.
 */
export type SeatStyle = 'c20' | 'classic' | 'c30' | 'classic30' | 'x60' | 'x1' | 'a35' | 'a35s' | 'a32';

/**
 * Every furnishing, for what must make room for the passengers of any of them. Spelled out as a record so a new
 * furnishing cannot be left out: the crowd once missed the X60's.
 */
const EVERY_STYLE: Record<SeatStyle, SeatStyle> = {
  c20: 'c20', classic: 'classic', c30: 'c30', classic30: 'classic30', x60: 'x60', x1: 'x1', a35: 'a35', a35s: 'a35s', a32: 'a32',
};
export const SEAT_STYLES: readonly SeatStyle[] = Object.values(EVERY_STYLE);

export function seatStyle(variant: TrainVariant): SeatStyle {
  if (variant === 'x60' || variant === 'x1' || variant === 'a35' || variant === 'a35s' || variant === 'a32') return variant;
  if (variant === 'c30') return 'c30';
  if (variant === 'retro30') return 'classic30';
  return variant === 'retro' || variant === 'silver' ? 'classic' : 'c20';
}

/** The stock a seating is laid out on. */
export function seatStock(style: SeatStyle): Stock {
  if (style === 'x60') return X60_STOCK;
  if (style === 'x1') return X1_STOCK;
  if (style === 'a35') return A35_STOCK;
  if (style === 'a35s') return A35S_STOCK;
  if (style === 'a32') return A32_STOCK;
  return style === 'c30' || style === 'classic30' ? C30_STOCK : C20_STOCK;
}

/** The older stock's groups of four all along, rather than side seats, groups and flex areas. */
function classicSeats(style: SeatStyle): boolean {
  return style === 'classic' || style === 'classic30' || style === 'x60' || style === 'x1';
}

const seatings = new Map<SeatStyle, Seating>();

/**
 * The stretch of aisle someone at `x` can walk along, between the cab bulkheads of their unit: the train's own ends,
 * or the cabs where it is coupled to the next unit.
 */
export function unitAisle(stock: Stock, x: number): { a: number; b: number } {
  const cabX = stockCabX(stock);
  let a = -cabX, b = cabX;
  for (const c of stock.couplings) {
    if (c <= x) a = Math.max(a, c + CAB_DEPTH);
    else b = Math.min(b, c - CAB_DEPTH);
  }
  return { a, b };
}

/** Where the cab bulkheads stand, from the middle of the train. */
export const CAB_X = L - 2.3;

/**
 * The renovated C20's and the C30's seating (see `SEAT_LAYOUT`). Each
 * section's floor is split at its doors. Between two doors one wall gets a
 * row of side seats and the other groups of four facing along the train, the
 * walls taking turns along the train. The row starts at one door where there
 * is room to spare, leaving a flex area on its wall by the other door, the
 * doors taking turns too; where there is not, it is centred. By a gangway one
 * wall is a flex area and the other a row from the door; by a cab both walls
 * get a row from the door to the bulkhead.
 * The classic stock has groups of four on both walls between the screens,
 * and a single row facing into the section where a group does not fit.
 */
function layoutSeats(style: SeatStyle): Seating {
  const cached = seatings.get(style);
  if (cached) return cached;
  const { rowSpacing, rowBack, screen, singleRow, column, sidePitch, sideRow, flexMin, flexLength } = SEAT_LAYOUT;
  const group = rowSpacing + rowBack * 2;
  const seats: CabinSeat[] = [];
  const bays: SeatBay[] = [];
  const flex: FlexArea[] = [];
  const stock = seatStock(style);
  const inner = stockInner(stock);
  const za = isTramStyle(style) ? TRAM_AISLE : I.seatAisle;
  const zw = inner - I.seatEdge;

  /** The seats and where the aisle ends on one side of it: two from `za`, or the X1's sofas. */
  const across = (side: 1 | -1) => (style === 'x1' ? X1_SOFAS[side] : { seats: 2, aisle: za });
  /** A row of seats across one side of the aisle, facing +x (1) or -x (-1). */
  const row = (x: number, facing: 1 | -1, side: 1 | -1) => {
    const { seats: n, aisle } = across(side);
    const width = (zw - aisle) / n;
    for (let part = 0; part < n; part++) seats.push({ x, z: side * (aisle + width * (part + 0.5)), fx: facing, fz: 0, kind: 'facing', priority: false, width, aisle: part === 0 });
  };
  /** As many groups of four as fit, centred. */
  const groups = (a: number, b: number, side: 1 | -1): boolean => {
    const count = Math.floor((b - a + 1e-6) / group);
    if (!count) return false;
    const start = (a + b) / 2 - (count * group) / 2;
    for (let g = 0; g < count; g++) {
      const gc = start + group * (g + 0.5);
      row(gc - rowSpacing / 2, 1, side);
      row(gc + rowSpacing / 2, -1, side);
    }
    bays.push({ a: start, b: start + count * group, side, z: across(side).aisle - 0.02 });
    return true;
  };
  /** One row with its back at `back`, facing the other way, and the knee room in front of it. */
  const single = (back: number, facing: 1 | -1, side: 1 | -1) => {
    const x = back + facing * rowBack;
    row(x, facing, side);
    bays.push({ a: Math.min(back, x + facing * 0.5), b: Math.max(back, x + facing * 0.5), side, z: across(side).aisle - 0.02 });
  };
  /** A row of side seats from `from` toward `to`; the one at `from` is yellow if `priority`. Returns where it ends. */
  const sideSeats = (from: number, to: number, side: 1 | -1, priority: boolean): number => {
    const dir = Math.sign(to - from);
    const count = Math.min(sideRow, Math.floor((Math.abs(to - from) + 1e-6) / sidePitch));
    if (!count) return from;
    const end = from + dir * count * sidePitch;
    for (let k = 0; k < count; k++) {
      seats.push({ x: from + dir * (k + 0.5) * sidePitch, z: side * (zw - I.sideDepth / 2), fx: 0, fz: -side, kind: 'side', priority: priority && k === 0, width: I.sideWidth, aisle: false });
    }
    bays.push({ a: Math.min(from, end), b: Math.max(from, end), side, z: zw - I.sideDepth - 0.02 });
    return end;
  };

  /** A row of side seats centred between `a` and `b`, yellow at the `a` end if `fromA`, else at the `b` end. */
  const centredSeats = (a: number, b: number, side: 1 | -1, fromA: boolean) => {
    const pad = (b - a - Math.min(sideRow, Math.floor((b - a + 1e-6) / sidePitch)) * sidePitch) / 2;
    if (fromA) sideSeats(a + pad, b - pad, side, true);
    else sideSeats(b - pad, a + pad, side, true);
  };

  /** A section end at a cab: the train's own ends and both sides of every coupling. */
  const cabEnd = (x: number) => Math.abs(x) >= stock.halfLength - 1e-6 || stock.couplings.some((c) => Math.abs(x - c) < 1e-6);
  let turn = 0;
  /** Which door a row of side seats starts from, taking turns too. */
  let from = 0;
  for (const section of stock.sections) {
    const bounds = [section.center - section.halfLength, ...section.doors, section.center + section.halfLength];
    const spaces = bounds.slice(1).map((right, i) => {
      const left = bounds[i];
      const leftDoor = i > 0, rightDoor = i < bounds.length - 2;
      const leftCab = !leftDoor && cabEnd(left), rightCab = !rightDoor && cabEnd(right);
      // Clear of a cab's bulkhead, or of a gangway.
      const a = left + (leftCab ? CAB_DEPTH + 0.1 : 0.5), b = right - (rightCab ? CAB_DEPTH + 0.1 : 0.5);
      return {
        leftDoor, rightDoor, cab: leftCab || rightCab,
        // The groups keep to the glass screens, the side seats clear the door columns.
        ga: leftDoor ? left + screen : a,
        gb: rightDoor ? right - screen : b,
        wa: leftDoor ? left + column : a,
        wb: rightDoor ? right - column : b,
        side: 1 as 1 | -1,
      };
    });
    // Between the doors the side seats take turns, and a gangway's flex area follows the space next to it.
    for (const space of spaces) if (space.leftDoor && space.rightDoor) space.side = turn++ % 2 ? 1 : -1;
    const n = spaces.length;
    if (n > 1) {
      spaces[0].side = spaces[1].side;
      spaces[n - 1].side = spaces[n - 2].side;
    }
    for (const space of spaces) {
      const { ga, gb, wa, wb, side } = space;
      const other = -side as 1 | -1;
      if (classicSeats(style)) {
        for (const s of [-1, 1] as const) {
          if (groups(ga, gb, s) || gb - ga < singleRow) continue;
          const facing = (ga + gb) / 2 < section.center ? 1 : -1;
          single(facing > 0 ? ga : gb, facing, s);
        }
        continue;
      }
      if (space.leftDoor && space.rightDoor) {
        const count = Math.min(sideRow, Math.floor((wb - wa + 1e-6) / sidePitch));
        const rest = wb - wa - count * sidePitch;
        const fromA = from++ % 2 === 0;
        if (rest >= flexMin) {
          // A row from one door, and by the other door a flex area on the same wall.
          const end = fromA ? sideSeats(wa, wb, side, true) : sideSeats(wb, wa, side, true);
          flex.push({ a: fromA ? end : wa, b: fromA ? wb : end, side });
        } else {
          centredSeats(wa, wb, side, fromA);
        }
        // Across the aisle, groups of four between the glass screens, or a row too if none fits.
        if (!groups(ga, gb, other)) {
          if (rest >= flexMin) {
            if (fromA) sideSeats(wa, wb, other, true);
            else sideSeats(wb, wa, other, true);
          } else {
            centredSeats(wa, wb, other, fromA);
          }
        }
      } else if (space.cab) {
        // The cab is at the end without a door: trams get 2+2 transverse seats on both sides where they fit;
        // metro gets a row along each wall from the door to the bulkhead.
        const cabAt: 1 | -1 = space.leftDoor ? 1 : -1;
        const back = cabAt > 0 ? gb : ga;
        const door = cabAt > 0 ? wa : wb;
        if (style === 'a35' || style === 'a35s') {
          for (const s of [-1, 1] as const) {
            if (!groups(ga, gb, s)) {
              if (gb - ga >= singleRow) single(cabAt > 0 ? gb : ga, -cabAt as 1 | -1, s);
              else sideSeats(door, back, s, true);
            }
          }
        } else {
          for (const s of [-1, 1] as const) sideSeats(door, back, s, true);
        }
      } else if (!space.leftDoor && !space.rightDoor) {
        // Short doorless middle module (A32): facing 2+2 bay on each wall, or centred side seats if narrow.
        for (const s of [-1, 1] as const) {
          if (!groups(ga, gb, s)) centredSeats(wa, wb, s, true);
        }
      } else {
        // A gangway at the end without a door: A35 puts 2+2 transverse seats opposite a flex/longitudinal zone.
        const jointAt: 1 | -1 = space.leftDoor ? 1 : -1;
        const joint = jointAt > 0 ? wb : wa;
        const door = jointAt > 0 ? wa : wb;
        const length = Math.min(flexLength, wb - wa);
        if (length >= flexMin) {
          const flexEnd = joint - jointAt * length;
          flex.push({ a: Math.min(joint, flexEnd), b: Math.max(joint, flexEnd), side });
          if (Math.abs(flexEnd - door) >= sidePitch * 2) sideSeats(door, flexEnd, side, true);
        } else {
          sideSeats(door, joint, side, true);
        }
        if ((style === 'a35' || style === 'a35s') && groups(ga, gb, other)) {
          // 2+2 transverse bay fitted cleanly opposite the articulation flex zone.
        } else {
          sideSeats(door, joint, other, true);
        }
      }
    }
  }
  const seating = { seats, bays, flex };
  seatings.set(style, seating);
  return seating;
}

/** Stretches of floor taken by seats along each wall. */
export function seatBays(style: SeatStyle = 'c20'): SeatBay[] {
  return layoutSeats(style).bays;
}

/** Every seat, section by section along the train. */
export function cabinSeatLayout(style: SeatStyle = 'c20'): CabinSeat[] {
  return layoutSeats(style).seats;
}

/** The flex areas for prams and wheelchairs. */
export function flexAreas(style: SeatStyle = 'c20'): FlexArea[] {
  return layoutSeats(style).flex;
}

function box(b: MeshBuilder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: RGB, cell = 99, skip: BoxFace[] = []): void {
  b.box({ x: Math.min(x0, x1), y: Math.min(y0, y1), z: Math.min(z0, z1) }, { x: Math.max(x0, x1), y: Math.max(y0, y1), z: Math.max(z0, z1) }, c, skip, cell);
}

interface Ring {
  p: Vector3[];
  n: Vector3[];
}

/** A vertical cross-section of the carbody at x: a rectangle with rounded corners. */
function roundedRing(x: number, halfW: number, y0: number, y1: number, r: number, seg = 3): Ring {
  const p: Vector3[] = [];
  const n: Vector3[] = [];
  const corners: Array<[number, number, number]> = [
    [halfW - r, y1 - r, 0],
    [-(halfW - r), y1 - r, Math.PI / 2],
    [-(halfW - r), y0 + r, Math.PI],
    [halfW - r, y0 + r, (3 * Math.PI) / 2],
  ];
  for (const [cz, cy, a0] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (i / seg) * (Math.PI / 2);
      p.push(new Vector3(x, cy + r * Math.sin(a), cz + r * Math.cos(a)));
      n.push(new Vector3(0, Math.sin(a), Math.cos(a)));
    }
  }
  return { p, n };
}

/** Connects cross-section rings with smooth-shaded triangles. */
function sweep(b: MeshBuilder, rings: Ring[], paint: Paint): void {
  for (let r = 0; r < rings.length - 1; r++) {
    const A = rings[r];
    const B = rings[r + 1];
    const m = A.p.length;
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      b.tri(A.p[i], B.p[i], B.p[j], paint, { normals: [A.n[i], B.n[i], B.n[j]] });
      b.tri(A.p[i], B.p[j], A.p[j], paint, { normals: [A.n[i], B.n[j], A.n[j]] });
    }
  }
}

/** Arched roof profile: an open cylinder segment with its axis along x. */
function roofArc(b: MeshBuilder, cx: number, yc: number, radius: number, halfAngle: number, len: number, paint: Paint): void {
  const geo = new CylinderGeometry(radius, radius, len, 12, 1, true, Math.PI / 2 - halfAngle, halfAngle * 2);
  b.geometry(geo, new Matrix4().makeRotationZ(Math.PI / 2).setPosition(cx, yc, 0), paint);
  geo.dispose();
}

/** The C30's ring of light on the front: `[half width, bottom, top, corner radius]`. */
const C30_RING = {
  outer: [1.06, 1.1, 3.38, 0.3] as const,
  inner: [0.98, 1.18, 3.3, 0.26] as const,
};
/** How far apart the windows of the smooth-sided stock are, the C30's and the X60's. */
const SMOOTH_PITCH = 1.9;

/** Where the C30's lamps sit on the white cheeks beside the ring. */
export const C30_LAMP = { y: 1.7, z: 1.17 };

const lightRings = new Map<number, BufferGeometry>();

/** The ring of light alone, a hair in front of the painted one, for the train to light white ahead and pink behind. */
export function c30LightRing(end: 1 | -1): BufferGeometry {
  let geo = lightRings.get(end);
  if (geo) return geo;
  const b = new MeshBuilder();
  const x = end * (L + NOSE + 0.012);
  const outer = roundedRing(x, ...C30_RING.outer);
  const inner = roundedRing(x, ...C30_RING.inner);
  const white = rgb(0xffffff);
  for (let i = 0; i < outer.p.length; i++) {
    const j = (i + 1) % outer.p.length;
    b.tri(outer.p[i], inner.p[i], inner.p[j], white);
    b.tri(outer.p[i], inner.p[j], outer.p[j], white);
  }
  geo = b.build();
  lightRings.set(end, geo);
  return geo;
}

/** A single-arm pantograph raised to the contact wire, on the roof over `x`. */
function pantograph(b: MeshBuilder, x: number, roof = 3.82, contactY = CONTACT_WIRE_Y): void {
  const steel = rgb(0x6c7176);
  const dark = rgb(0x2a2d31);
  // The frame on its insulators.
  box(b, x - 1.1, x + 1.1, roof, roof + 0.08, -0.5, 0.5, dark);
  for (const ix of [x - 0.9, x + 0.9]) for (const iz of [-0.38, 0.38]) box(b, ix - 0.06, ix + 0.06, roof + 0.08, roof + 0.26, iz - 0.06, iz + 0.06, rgb(0xb0763a));
  // The lower arm leans back from its hinge, the upper forward to the head.
  const knee = new Vector3(x + 0.9, roof + (contactY - roof) * 0.45, 0);
  const strut = (from: Vector3, to: Vector3, r: number) => {
    const d = to.clone().sub(from);
    const geo = new CylinderGeometry(r, r, d.length(), 6);
    const m = new Matrix4().lookAt(from, to, new Vector3(0, 0, 1)).multiply(new Matrix4().makeRotationX(Math.PI / 2));
    m.setPosition(from.clone().add(to).multiplyScalar(0.5));
    b.geometry(geo, m, steel);
    geo.dispose();
  };
  for (const z of [-0.25, 0.25]) strut(new Vector3(x - 0.6, roof + 0.28, z), new Vector3(knee.x, knee.y, z * 0.3), 0.035);
  strut(knee, new Vector3(x - 0.05, contactY - 0.12, 0), 0.03);
  // The head: a bar across with horns at its ends, a little below the wire.
  box(b, x - 0.12, x + 0.12, contactY - 0.14, contactY - 0.06, -0.8, 0.8, dark);
  for (const z of [-0.88, 0.88]) box(b, x - 0.04, x + 0.04, contactY - 0.24, contactY - 0.1, z - 0.08, z + 0.08, dark);
}

/** The passenger-cabin stretches along x, excluding the cabs at the ends and at every coupling. */
function cabinSpans(stock: Stock): Array<[number, number]> {
  const cabX = stockCabX(stock);
  const spans: Array<[number, number]> = [];
  let a = -cabX;
  for (const c of [...stock.couplings].sort((p, q) => p - q)) {
    if (c - CAB_DEPTH > a) spans.push([a, c - CAB_DEPTH]);
    a = Math.max(a, c + CAB_DEPTH);
  }
  if (cabX > a) spans.push([a, cabX]);
  return spans;
}

/** The exterior stretches of each coupled unit along x, leaving a gap at every coupling. */
function unitSpans(stock: Stock, reach: number): Array<[number, number]> {
  const spans: Array<[number, number]> = [];
  let a = -reach;
  for (const c of [...stock.couplings].sort((p, q) => p - q)) {
    const gap = jointHalfW(stock, c);
    if (c - gap > a) spans.push([a, c - gap]);
    a = Math.max(a, c + gap);
  }
  if (reach > a) spans.push([a, reach]);
  return spans;
}

function* exterior(ext: MeshBuilder, glass: MeshBuilder, C: Palette, stock: Stock): Generator<void, void> {
  const halfL = stock.halfLength;
  const halfW = stock.halfWidth;
  const railY = stock.railY;
  const isTram = C.front === 'a35' || C.front === 'a32';
  const x60 = C.front === 'x60';
  // How far the full-size body runs: to the ends, or on the X60 to where its nose starts to narrow.
  const reach = x60 ? X60_NOSE_START : halfL;
  const winLo = isTram ? railY + 1.12 : WIN_LO;
  const winHi = isTram ? railY + 2.57 : WIN_HI;
  const shoulder = isTram ? railY + 3.15 : SHOULDER;
  const roofTop = isTram ? railY + 3.58 : 3.8;
  const skirtLo = isTram ? railY + 0.20 : 0.45;
  // Keep tram underframe strictly below `FLOOR` (`1.10`) so the blue outer skirt never pokes through the cabin floor!
  const skirtHi = isTram ? FLOOR - 0.05 : 1.02;
  const bodyLo = isTram ? FLOOR - 0.06 : 1.0;
  // Underframe: split at couplings so the gap between coupled units stays open around the coupler / coupled noses.
  for (const [u0, u1] of unitSpans(stock, reach)) {
    box(ext, u0, u1, skirtLo, skirtHi, -halfW + 0.05, halfW - 0.05, C.skirt);
    // The C30's panels hang down over the bogies as well; trams have a slim lower skirt shadow.
    if (C.smooth && !isTram) for (const side of [-1, 1]) box(ext, u0, u1, 0.16, 0.5, side * (halfW - 0.09), side * (halfW - 0.05), C.skirt);
  }

  const roofR = isTram ? 2.35 : 2.725;
  const roofAngle = isTram ? 0.61 : 0.585;
  const roofYAt = (z: number) => roofTop - roofR + Math.sqrt(Math.max(0, roofR * roofR - z * z));
  for (const { center: cx, halfLength } of stock.sections) {
    // Arched roof, from shoulder to shoulder, respecting articulation/coupling joint widths cleanly.
    const left = cx - halfLength, right = cx + halfLength;
    const a = Math.max(-reach, left + (left > -halfL + 1e-6 ? jointHalfW(stock, left) : 0));
    const b = Math.min(reach, right - (right < halfL - 1e-6 ? jointHalfW(stock, right) : 0));
    if (b > a) roofArc(ext, (a + b) / 2, roofTop - roofR, roofR, roofAngle, b - a, C.roof);
    // Roof-mounted air conditioning pods.
    if (C.roofPods && b - a > 3.2) for (const ax of [cx]) {
      const podHalf = Math.min(1.5, (b - a) * 0.28);
      const podColor = isTram ? rgb(0x8b9298) : rgb(0x9a9fa5);
      box(ext, ax - podHalf, ax + podHalf, roofTop - 0.12, roofTop + 0.06, -0.58, 0.58, podColor, 99, ['ny']);
      for (let g = -podHalf + 0.35; g <= podHalf - 0.35; g += 0.37) {
        box(ext, ax + g - 0.05, ax + g + 0.05, roofTop + 0.06, roofTop + 0.09, -0.48, 0.48, rgb(0x3a3d42), 99, ['ny']);
      }
    }
    // Bogies with wheels (kept strictly below `FLOOR` on low-floor trams so nothing pokes above cabin floor!).
    const bogieInset = Math.min(2.5, halfLength * 0.45);
    const bogies = halfLength < 2.2 ? [cx] : [cx - halfLength + bogieInset, cx + halfLength - bogieInset];
    for (const bx of bogies) {
      const wheelR = isTram ? 0.15 : 0.4;
      const wheelY = railY + wheelR;
      const bogieHi = isTram ? FLOOR - 0.06 : railY + 0.42;
      box(ext, bx - 1.1, bx + 1.1, railY + 0.12, bogieHi, -1.05, 1.05, C.bogie, 99, ['py']);
      for (const wx of [bx - 0.85, bx + 0.85]) {
        for (const wz of [-0.72, 0.72]) {
          const wheel = new CylinderGeometry(wheelR, wheelR, 0.12, 6);
          ext.geometry(wheel, new Matrix4().makeRotationX(Math.PI / 2).setPosition(wx, wheelY, wz), C.wheel);
          wheel.dispose();
        }
      }
    }
  }
  yield;
  // One continuous folded shell per gangway, clipped strictly to the curved roof arc so folds never poke above roof!
  // On trams the bottom hem stays flat & straight down to `skirtLo` (square bottom corners so no inner wall peeks out!).
  for (const gx of stock.articulations) {
    const bw = jointHalfW(stock, gx);
    const rings: Ring[] = [];
    const samples = 8;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const fold = (1 - Math.cos(t * Math.PI * 8)) * (isTram ? 0.015 : 0.022);
      const hw = halfW - 0.065 + fold;
      const ring = isTram
        ? (() => {
            const r = 0.22;
            const y0 = skirtLo;
            const y1 = roofTop - 0.06 + fold;
            const p: Vector3[] = [];
            const n: Vector3[] = [];
            // Top-right rounded corner, top-left rounded corner, then crisp square bottom corners at exact `y0 = skirtLo`!
            for (const [cz, cy, a0] of [[hw - r, y1 - r, 0], [-(hw - r), y1 - r, Math.PI / 2]] as const) {
              for (let k = 0; k <= 1; k++) {
                const a = a0 + k * (Math.PI / 2);
                const ca = Math.cos(a), sa = Math.sin(a);
                p.push(new Vector3(gx - bw + t * bw * 2, Math.min(cy + sa * r, roofYAt(cz + ca * r) - 0.015), cz + ca * r));
                n.push(new Vector3(0, sa, ca));
              }
            }
            const xRing = gx - bw + t * bw * 2;
            p.push(new Vector3(xRing, y0, -hw), new Vector3(xRing, y0, hw));
            n.push(new Vector3(0, -0.7, -0.7), new Vector3(0, -0.7, 0.7));
            return { p, n };
          })()
        : (() => {
            const r = roundedRing(gx - bw + t * bw * 2, hw, bodyLo, roofTop - 0.06 + fold, 0.22, 1);
            for (const p of r.p) p.y = Math.max(bodyLo, Math.min(p.y, roofYAt(p.z) - 0.015));
            return r;
          })();
      rings.push(ring);
    }
    sweep(ext, rings, C.bellows);
    yield;
  }
  // Where two units are coupled: trams show two full facing A35/A32 noses over a compact coupler bar;
  // metro/commuter units keep their flat cab ends clipped to the roof arc.
  const tramColors = isTram
    ? { body: C.body, roof: C.roof, skirt: C.skirt, mask: C.mask, bogie: C.bogie, visor: C.visorFilm ?? undefined, trim: C.trim ?? undefined }
    : null;
  for (const gx of stock.couplings) {
    if (isTram && tramColors) {
      for (const end of [-1, 1] as const) {
        const baseX = gx - end * TRAM_COUPLING_HALF_W;
        if (C.front === 'a35') a35Nose(ext, glass, end, baseX, halfW, railY, tramColors);
        else a32Nose(ext, glass, end, baseX, halfW, railY, tramColors);
      }
      box(ext, gx - 0.24, gx + 0.24, railY + 0.26, railY + 0.42, -0.14, 0.14, C.bogie);
      continue;
    }
    for (const end of [-1, 1] as const) {
      const ring = roundedRing(gx + end * TRAIN_JOINT_HALF_W, halfW - 0.02, skirtLo, roofTop - 0.02, 0.26);
      for (const p of ring.p) p.y = Math.min(p.y, roofYAt(p.z) - 0.01);
      const center = new Vector3(gx + end * TRAIN_JOINT_HALF_W, (skirtLo + roofTop) * 0.5, 0);
      for (let i = 0; i < ring.p.length; i++) ext.tri(center, ring.p[(i + 1) % ring.p.length], ring.p[i], (p) => (p.y < bodyLo ? C.skirt : p.y > shoulder ? C.roof : C.nose));
    }
    box(ext, gx - TRAIN_JOINT_HALF_W, gx + TRAIN_JOINT_HALF_W, railY + 0.30, railY + 0.54, -0.16, 0.16, C.bogie);
  }

  // Side walls: ribbed stainless below, dark window band, blue above; or smooth sides, a window to each bay.
  const pitch = isTram ? 1.95 : C.smooth ? SMOOTH_PITCH : C.fluted ? X1_PITCH : 3.2;
  const post = isTram ? 0.08 : C.smooth ? 0.2 : C.fluted ? X1_POST : 0.08;
  // On the X60 the cab side behind the nose is plain body, so window openings, glass and seals stop at `cabPlain`.
  const cabPlain = x60 ? x60Cab(stock, 1).plain : reach;
  for (const side of [-1, 1] as const) {
    const zo = side * halfW;
    const zi = side * (halfW - 0.05);
    const inner: BoxFace = side > 0 ? 'nz' : 'pz';
    const outerOnly: BoxFace[] = ['px', 'nx', 'py', 'ny', inner];
    const sideSkip: BoxFace[] = ['py', 'ny', inner];
    for (const panel of bodyPanels(stock)) {
      const a = Math.max(-reach, panel.a), b = Math.min(reach, panel.b), blue = panel.blue;
      if (b <= a) continue;
      if (C.smooth) box(ext, a, b, bodyLo, winLo, zi, zo, C.body, 99, sideSkip);
      else if (C.fluted) {
        // The X1's flutes: narrow raised strips standing a little proud of the painted body, under the windows.
        box(ext, a, b, bodyLo, winLo, zi, zo, scale(C.body, 0.9), 99, sideSkip);
        const z1 = zo + side * 0.012;
        for (let m = a + X1_FLUTE / 2; m < b - 0.02; m += X1_FLUTE) box(ext, m, Math.min(b, m + 0.06), 1.1, winLo - 0.08, Math.min(zo, z1), Math.max(zo, z1), C.rib, 99, outerOnly);
      } else {
        // Corrugation: alternating strips, every other one slightly proud.
        const strips = 6;
        const h = (winLo - bodyLo) / strips;
        for (let i = 0; i < strips; i++) {
          const y0 = bodyLo + i * h;
          const proud = i % 2 === 0;
          const z1 = proud ? zo + side * 0.012 : zo;
          ext.box(
            { x: a, y: y0, z: Math.min(zo, z1) },
            { x: b, y: y0 + h, z: Math.max(zo, z1) },
            blue ? C.blue : i < 3 && proud ? C.rib : C.body,
            outerOnly,
            99,
          );
        }
      }
      // A35 crisp horizontal white accent lines at 0.68 and 0.99 m above rail; A32 thin bottom white trim line.
      if (C.sideLines.length) {
        const z0 = Math.min(zo, zo + side * 0.014), z1 = Math.max(zo, zo + side * 0.014);
        for (const hLine of C.sideLines) {
          box(ext, a, b, railY + hLine, railY + hLine + 0.06, z0, z1, rgb(0xe8ebee), 99, outerOnly);
        }
      } else if (C.front === 'a32') {
        const z0 = Math.min(zo, zo + side * 0.014), z1 = Math.max(zo, zo + side * 0.014);
        box(ext, a, b, railY + 0.34, railY + 0.40, z0, z1, rgb(0xe8ebee), 99, outerOnly);
      }
      const bandTop = isTram ? winHi + 0.10 : 3.08;
      box(ext, a, b, winHi, bandTop, zi, zo, C.smooth ? C.body : C.band, 99, outerOnly);
      box(ext, a, b, bandTop, shoulder, zi, zo, blue && !C.smooth ? C.blue : C.body, 99, outerOnly);
      const wa = Math.max(a, -cabPlain), wb = Math.min(b, cabPlain);
      if (a < wa) box(ext, a, wa, winLo, winHi, zi, zo, C.body, 99, sideSkip);
      if (wb < b) box(ext, wb, b, winLo, winHi, zi, zo, C.body, 99, sideSkip);
      if (wb <= wa) continue;
      const pillar = C.smooth ? C.body : C.band;
      const posts = windowPosts(wa, wb, pitch);
      for (const m of posts) {
        const x0 = Math.max(wa, m - post), x1 = Math.min(wb, m + post);
        if (x1 > x0) box(ext, x0, x1, winLo, winHi, zi, zo, pillar, 99, sideSkip);
      }
      // One double-sided pane per window span instead of a 6-faced box: avoids 6x transparent overdraw.
      const gz = side * (halfW - 0.03);
      glass.quad(new Vector3(wa, winLo, gz), new Vector3(wb, winLo, gz), new Vector3(wb, winHi, gz), new Vector3(wa, winHi, gz), C.body);
      // Black rubber seals around every pane, standing a little proud of the glass.
      const seal0 = side * (halfW - 0.035);
      const seal1 = side * (halfW + 0.004);
      const seal = (x0: number, x1: number, y0: number, y1: number) => box(ext, x0, x1, y0, y1, Math.min(seal0, seal1), Math.max(seal0, seal1), C.mask, 99, outerOnly);
      seal(wa, wb, winLo, winLo + 0.04);
      seal(wa, wb, winHi - 0.04, winHi);
      for (const m of posts) {
        const left = m - post, right = m + post;
        if (left > wa) seal(Math.max(wa, left - 0.04), left, winLo, winHi);
        if (right < wb) seal(right, Math.min(wb, right + 0.04), winLo, winHi);
      }
    }
    for (const d of stock.doors) {
      if (C.doorField) {
        // Tvärbanan white painted door surround rising over the cantrail up to the roof edge.
        const fieldHalf = C.front === 'a32' ? 1.0 : 0.85;
        const z0 = Math.min(zo, zo + side * 0.012), z1 = Math.max(zo, zo + side * 0.012);
        box(ext, d - fieldHalf, d + fieldHalf, DOOR_TOP, shoulder + 0.06, zi, zo + side * 0.012, C.doorField, 99, outerOnly);
        // Narrow white framing strips flanking the doorway on A35 (and wide white border on A32).
        for (const e of [-1, 1]) {
          const fx0 = d + e * DOOR_HALF_W, fx1 = d + e * fieldHalf;
          box(ext, fx0, fx1, bodyLo, DOOR_TOP, z0, z1, C.doorField, 99, outerOnly);
        }
        // Dark door pocket frame right at the opening edges.
        for (const e of [-1, 1]) box(ext, d + e * DOOR_HALF_W - 0.04, d + e * DOOR_HALF_W + 0.04, bodyLo, DOOR_TOP, zo - side * 0.05, zo + side * 0.02, C.mask, 99, ['py', 'ny', inner]);
        // A35 red emergency release box (0.12 x 0.10 m) beside each door at upper white line height.
        if (C.front === 'a35') {
          const ex = d + side * (fieldHalf + 0.14);
          box(ext, ex - 0.06, ex + 0.06, railY + 0.96, railY + 1.08, z0, zo + side * 0.02, rgb(0xc82424), 99, outerOnly);
        }
      } else {
        // Blue over the doors, but the X60's band runs on over them along a silver cantrail.
        box(ext, d - DOOR_HALF_W, d + DOOR_HALF_W, DOOR_TOP, shoulder, zi, zo, C.cantrail ? C.body : C.blue, 99, outerOnly);
        // Dark door frame.
        for (const e of [-1, 1]) box(ext, d + e * DOOR_HALF_W - 0.05, d + e * DOOR_HALF_W + 0.05, bodyLo, DOOR_TOP, zo - side * 0.06, zo + side * 0.02, C.band, 99, ['py', 'ny', inner]);
      }
    }
    // The black windshield mask wraps a short way onto the cab sides, at the train's ends and either side of a coupling.
    const mask = (x0: number, x1: number) => box(ext, x0, x1, winLo, 3.08, Math.min(zo, zo + side * 0.014), Math.max(zo, zo + side * 0.014), C.mask, 99, outerOnly);
    // On the C30 / trams the cab's side stays body-coloured with a tall cab side window and cab door behind it.
    const cabSide = (front: number, back: number) => {
      if (!C.smooth && !C.fluted) { mask(front, back); return; }
      const z0 = Math.min(zo, zo + side * 0.014);
      const z1 = Math.max(zo, zo + side * 0.014);
      const dir = Math.sign(back - front);
      if (isTram) {
        // Tram cab side: continuous blue panel + narrow cab side door with tall glazed window + crisp door seams
        // (the triangular front corner window continues seamlessly onto the nose cheek!).
        const doorStart = front + dir * 0.16;
        const doorEnd = front + dir * 0.92;
        const panelEnd = front + dir * 1.15;
        box(ext, front, panelEnd, winLo - 0.02, winHi + 0.06, z0, z1, C.body, 99, outerOnly);
        // Dark vertical cab-door seam grooves from bodyLo to shoulder.
        const seamZ0 = Math.min(zo, zo + side * 0.016), seamZ1 = Math.max(zo, zo + side * 0.016);
        box(ext, doorStart - 0.015, doorStart + 0.015, bodyLo, winHi + 0.08, seamZ0, seamZ1, C.mask, 99, outerOnly);
        box(ext, doorEnd - 0.015, doorEnd + 0.015, bodyLo, winHi + 0.08, seamZ0, seamZ1, C.mask, 99, outerOnly);
        // Tall glazed cab-door upper window with crisp dark rubber seal.
        const winZ0 = Math.min(zo, zo + side * 0.018), winZ1 = Math.max(zo, zo + side * 0.018);
        box(ext, front + dir * 0.24, front + dir * 0.84, winLo + 0.08, winHi - 0.04, winZ0, winZ1, C.mask, 99, outerOnly);
        return;
      }
      box(ext, front, back, winLo - 0.02, 3.1, z0, z1, C.body, 99, outerOnly);
      const pane = (from: number, to: number, y0: number, y1: number) =>
        box(ext, front + dir * from, front + dir * to, y0, y1, Math.min(zo, zo + side * 0.02), Math.max(zo, zo + side * 0.02), C.mask, 99, outerOnly);
      pane(0.22, 1.05, C.fluted ? WIN_LO : 1.72, 3.0);
      pane(1.5, 2.08, 2.1, 2.95);
    };
    if (x60) for (const end of [-1, 1] as const) x60CabSide(ext, end, side, x60Cab(stock, end), x60Colors(C));
    else for (const end of [-1, 1]) cabSide(end * halfL, end * (halfL - 2.4));
    for (const gx of stock.couplings) {
      const gap = jointHalfW(stock, gx);
      for (const end of [-1, 1]) cabSide(gx + end * gap, gx + end * (gap + 2.0));
    }
    // The X1's white lines: the broad one under the windows breaks at each doorway, the thin one runs on over the doors.
    if (C.stripes) {
      const z0 = Math.min(zo, zo + side * 0.018), z1 = Math.max(zo, zo + side * 0.018);
      const runs: Array<{ a: number; b: number }> = [];
      for (const { a, b } of bodyPanels(stock)) {
        const last = runs.at(-1);
        if (last && Math.abs(last.b - a) < 1e-6) last.b = b;
        else runs.push({ a, b });
      }
      for (const { a, b } of runs) {
        box(ext, Math.max(-halfL, a), Math.min(halfL, b), X1_STRIPES.low[0], X1_STRIPES.low[1], z0, z1, X1_STRIPES.color, 99, outerOnly);
      }
      for (const { center, halfLength } of stock.sections) {
        const left = center - halfLength, right = center + halfLength;
        const a = left > -halfL ? left + TRAIN_JOINT_HALF_W : -halfL;
        const b = right < halfL ? right - TRAIN_JOINT_HALF_W : halfL;
        box(ext, a, b, X1_STRIPES.high[0], X1_STRIPES.high[1], z0, z1, X1_STRIPES.color, 99, outerOnly);
      }
    }
    // The X60's band along the cantrail, over windows and doors alike, from where it leaves one cab side to the other.
    if (C.cantrail) {
      const z0 = Math.min(zo, zo + side * 0.016);
      const z1 = Math.max(zo, zo + side * 0.016);
      const run = x60Cab(stock, 1).band;
      for (const { center, halfLength } of stock.sections) {
        const a = Math.max(-run, center - halfLength + TRAIN_JOINT_HALF_W), b = Math.min(run, center + halfLength - TRAIN_JOINT_HALF_W);
        box(ext, a, b, X60_BAND.broad[0], X60_BAND.broad[1], z0, z1, C.cantrail[0], 99, outerOnly);
        box(ext, a, b, X60_BAND.pale[0], X60_BAND.pale[1], z0, z1, C.cantrail[1], 99, outerOnly);
      }
    }
  }
  const pantoContact = isTram ? TRAM_GAUGE.contactY : CONTACT_WIRE_Y;
  for (const i of C.pantographs) if (stock.sections[i]) pantograph(ext, stock.sections[i].center, roofTop + 0.02, pantoContact);

  yield;
  if (isTram && tramColors) {
    for (const end of [-1, 1] as const) {
      if (C.front === 'a35') a35Nose(ext, glass, end, end * halfL, halfW, railY, tramColors);
      else a32Nose(ext, glass, end, end * halfL, halfW, railY, tramColors);
      yield;
    }
    return;
  }
  if (x60) {
    for (const end of [-1, 1] as const) {
      x60Nose(ext, glass, end, x60Cab(stock, end).band, x60Colors(C));
      box(ext, end * (L + NOSE - 0.05), end * (L + NOSE + 0.35), 0.6, 0.85, -0.18, 0.18, C.bogie);
      yield;
    }
    return;
  }
  if (C.front === 'x1') {
    for (const end of [-1, 1] as const) {
      x1Nose(ext, glass, end, C);
      box(ext, end * (L + NOSE - 0.05), end * (L + NOSE + 0.35), 0.6, 0.85, -0.18, 0.18, C.bogie);
      yield;
    }
    return;
  }
  // Cab ends: a swept rounded nose, blue with a dark skirt.
  for (const end of [-1, 1] as const) {
    const at = (dx: number, halfW: number, y0: number, y1: number, r: number) => roundedRing(end * (L + dx), halfW, y0, y1, r);
    const rings = [
      at(0, W, 0.45, 3.62, 0.3),
      at(0.28, 1.47, 0.47, 3.68, 0.36),
      at(0.52, 1.4, 0.52, 3.62, 0.42),
      at(0.7, 1.33, 0.58, 3.5, 0.42),
      at(0.8, 1.28, 0.62, 3.4, 0.4),
    ];
    sweep(ext, rings, (p) => (p.y < 1.0 ? C.skirt : C.nose));

    // Rounded blue fascia and a tall inset windscreen, following the C20's U-shaped mask.
    const fx = end * (L + NOSE);
    {
      // The windscreen is real glass: rings instead of discs, so you can see into the cab and out of it.
      const ring = (outer: Ring, inner: Ring, color: RGB) => {
        for (let i = 0; i < outer.p.length; i++) {
          const j = (i + 1) % outer.p.length;
          ext.tri(outer.p[i], inner.p[i], inner.p[j], color);
          ext.tri(outer.p[i], inner.p[j], outer.p[j], color);
        }
      };
      const fascia = roundedRing(fx, 1.28, 0.62, 3.4, 0.4);
      const screen = C.frame ? roundedRing(fx + end * 0.016, 0.94, 1.25, 3.22, 0.2) : roundedRing(fx + end * 0.016, 0.97, 1.87, 3.13, 0.16);
      if (C.frame) {
        // The C30: one tall pane inside a thin ring of light, narrower than the front so white cheeks show either side.
        const [o, i] = [roundedRing(fx, ...C30_RING.outer), roundedRing(fx, ...C30_RING.inner)];
        ring(fascia, o, C.nose);
        ring(o, i, C.frame);
        ring(roundedRing(fx + end * 0.008, ...C30_RING.inner), screen, C.mask);
      } else {
        const mask = roundedRing(fx + end * 0.008, 1.2, 1.58, 3.36, 0.34);
        ring(fascia, roundedRing(fx, 1.2, 1.58, 3.36, 0.34), C.nose);
        ring(mask, screen, C.mask);
      }
      const center = new Vector3(fx + end * 0.016, 2.5, 0);
      for (let i = 0; i < screen.p.length; i++) glass.tri(center, screen.p[i], screen.p[(i + 1) % screen.p.length], C.body);
    }
    if (C.frame) {
      // One long wiper across the single pane, and the lamps' narrow black strips on the cheeks.
      const wiper = new BoxGeometry(0.025, 1.0, 0.03);
      ext.geometry(wiper, new Matrix4().makeRotationX(0.55).setPosition(fx + end * 0.035, 1.78, -0.34), C.mask);
      wiper.dispose();
      for (const z of [-C30_LAMP.z, C30_LAMP.z]) box(ext, fx - 0.02, fx + 0.02, C30_LAMP.y - 0.34, C30_LAMP.y + 0.34, z - 0.08, z + 0.08, C.mask);
    } else {
      // Reflective vertical highlights and rubber center seam.
      box(ext, fx + end * 0.019, fx + end * 0.021, 1.97, 3.08, -0.84, -0.77, rgb(0x637781));
      box(ext, fx + end * 0.023, fx + end * 0.025, 1.87, 3.12, -0.025, 0.025, C.mask);
      for (const wz of [-0.43, 0.43]) {
        const wiper = new BoxGeometry(0.025, 0.66, 0.025);
        ext.geometry(wiper, new Matrix4().makeRotationX(0.3).setPosition(fx + end * 0.035, 2.19, wz), C.mask);
        wiper.dispose();
      }
      // Twin round lamp recesses under the windscreen.
      for (const z of [-0.83, 0.83]) {
        const housing = new CylinderGeometry(0.12, 0.12, 0.045, 16);
        ext.geometry(housing, new Matrix4().makeRotationZ(Math.PI / 2).setPosition(fx, 1.73, z), C.mask);
        housing.dispose();
      }
    }
    box(ext, fx - 0.025, fx + 0.025, 0.65, 1.06, -1.14, 1.14, C.skirt);
    yield;
    // Coupler.
    box(ext, end * (L + NOSE - 0.05), end * (L + NOSE + 0.35), 0.6, 0.85, -0.18, 0.18, C.bogie);
  }
}

/** How far apart the X1's side windows are, the half width of the posts between them, and its flutes' pitch. */
const X1_PITCH = 1.55;
const X1_POST = 0.16;
const X1_FLUTE = 0.14;

/** The posts between the windows of a span from `wa` to `wb`: every `pitch` from `wa`, and one at `wb`. */
function windowPosts(wa: number, wb: number, pitch: number): number[] {
  const posts: number[] = [];
  for (let m = wa; m <= wb; m += pitch) posts.push(m);
  if (posts[posts.length - 1] !== wb) posts.push(wb);
  return posts;
}

/** The X1's lamps: the round headlamps just under the white line, and the two marker lamps over the windscreens. */
export const X1_LAMP = { y: 1.4, z: 1.1, markerX: L + 0.74, markerY: 3.37, markerZ: 0.17 };
/** The X1's two windscreens, either side of a pillar: from the pillar out to `z`, `y0` to `y1`. */
export const X1_SCREEN = { pillar: 0.12, z: 1.26, y0: 2.0, y1: 3.02 };
/** The X1's flat front face, under the dome: its half width, top and corner radius. */
export const X1_FACE = { halfW: 1.43, top: 3.2, r: 0.36 };
/** Where the X1's number is painted twice on its front, under the headlamps either side of the coupler. */
export const X1_NUMBER = { y: 1.17, z: 0.84, width: 0.5, height: 0.19 };
/** The X1's white lines, as in photographs of 3084: a broad one well under the windows, a thin one over them. */
export const X1_STRIPES = { low: [1.54, 1.74] as const, high: [3.07, 3.12] as const, color: rgb(0xe9edef) };
/** The destination signs' canvas, which every front and side sign of a train shares. */
export const DEST_CANVAS = { width: 512, height: 80 };
/**
 * The destination card in the outer bottom corner of the X1's left windscreen as seen from ahead (`+z` at `+x`), near
 * the shape of the destination canvas (`DEST_CANVAS`) so its print is not squeezed.
 */
export const X1_CARD = { y: X1_SCREEN.y0 + 0.13, z: 0.84, width: 0.72, height: 0.13 };

/** How far out a rounded section reaches at height `y`: its half width, less where its top corner rounds off. */
function halfWidthAt(halfW: number, y1: number, r: number, y: number): number {
  const over = y - (y1 - r);
  return over <= 0 ? halfW : halfW - r + Math.sqrt(Math.max(0, r * r - over * over));
}

/**
 * The X1's front: the body runs on nearly full width to a flat front with well-rounded corners, its top falling
 * away into the roof. Two windscreens in black rubber either side of a pillar, real glass to see into the cab
 * through, the marker lamps' dark housing over them, round lamp rims either side of the number, and a dark buffer
 * beam with the coupler's yellow and black plate under it.
 */
function x1Nose(ext: MeshBuilder, glass: MeshBuilder, end: 1 | -1, C: Palette): void {
  // Each section of the nose as `[dx, half width, bottom, top, corner radius]`.
  const sections: Array<[number, number, number, number, number]> = [
    [0, W, 0.45, 3.62, 0.3],
    [0.3, 1.49, 0.47, 3.62, 0.4],
    [0.5, 1.47, 0.5, 3.57, 0.46],
    [0.66, 1.45, 0.53, 3.43, 0.44],
    [NOSE, X1_FACE.halfW, 0.55, X1_FACE.top, X1_FACE.r],
  ];
  const rings = sections.map(([dx, halfW, y0, y1, r]) => roundedRing(end * (L + dx), halfW, y0, y1, r));
  // Over the face the top falls back into the roof as a grey dome, the marker lamps set into it.
  sweep(ext, rings, (p, n) => (p.y < 1.0 ? C.skirt : n.y > 0.7 ? C.roof : C.nose));
  const fx = end * (L + NOSE);
  // The white lines run on round the nose's sides and across the face.
  if (C.stripes) {
    // Below the rounding the nose's sides are flat, so the broad line needs fewer facets than the thin one up in it.
    const facets = { low: [0, 1, sections.length - 1], high: sections.map((_, k) => k) };
    const proudAt = (dx: number) => 0.018 - (dx / NOSE) * 0.01;
    for (const band of ['low', 'high'] as const) {
      const [y0, y1] = X1_STRIPES[band];
      const at = facets[band];
      for (let k = 0; k + 1 < at.length; k++) {
        const [da, wa, , ta, ra] = sections[at[k]];
        const [db, wb, , tb, rb] = sections[at[k + 1]];
        const pa = proudAt(da), pb = proudAt(db);
        for (const side of [-1, 1]) {
          const z = (w: number, t: number, r: number, y: number, p: number) => side * (halfWidthAt(w, t, r, y) + p);
          const p0 = new Vector3(end * (L + da), y0, z(wa, ta, ra, y0, pa));
          const p1 = new Vector3(end * (L + db), y0, z(wb, tb, rb, y0, pb));
          const p2 = new Vector3(end * (L + db), y1, z(wb, tb, rb, y1, pb));
          const p3 = new Vector3(end * (L + da), y1, z(wa, ta, ra, y1, pa));
          if (end * side < 0) ext.quad(p0, p3, p2, p1, X1_STRIPES.color);
          else ext.quad(p0, p1, p2, p3, X1_STRIPES.color);
        }
      }
      // Trapezoid across the flat face so the top line meets the rounded corners cleanly at both edges.
      const w0 = halfWidthAt(X1_FACE.halfW, X1_FACE.top, X1_FACE.r, y0) + 0.008;
      const w1 = halfWidthAt(X1_FACE.halfW, X1_FACE.top, X1_FACE.r, y1) + 0.008;
      const sx = fx + end * 0.012;
      const q0 = new Vector3(sx, y0, -w0), q1 = new Vector3(sx, y0, w0), q2 = new Vector3(sx, y1, w1), q3 = new Vector3(sx, y1, -w1);
      if (end > 0) ext.quad(q0, q3, q2, q1, X1_STRIPES.color);
      else ext.quad(q0, q1, q2, q3, X1_STRIPES.color);
    }
  }
  const ring = (outer: Ring, inner: Ring, color: Paint) => {
    for (let i = 0; i < outer.p.length; i++) {
      const j = (i + 1) % outer.p.length;
      ext.tri(outer.p[i], inner.p[i], inner.p[j], color);
      ext.tri(outer.p[i], inner.p[j], outer.p[j], color);
    }
  };
  // The painted front round one opening for both windscreens, which the pillar then splits.
  const S = X1_SCREEN;
  const opening = roundedRing(fx, S.z, S.y0, S.y1, 0.09);
  ring(roundedRing(fx, X1_FACE.halfW, 0.55, X1_FACE.top, X1_FACE.r), opening, (p) => (p.y < 1.0 ? C.skirt : C.nose));
  const center = new Vector3(fx + end * 0.004, (S.y0 + S.y1) / 2, 0);
  for (let i = 0; i < opening.p.length; i++) glass.tri(center, opening.p[i], opening.p[(i + 1) % opening.p.length], C.body);
  const proud = (dx0: number, dx1: number) => [fx + end * dx0, fx + end * dx1] as const;
  const [r0, r1] = proud(0.005, 0.02);
  box(ext, r0, r1, S.y0, S.y1, -S.pillar, S.pillar, C.nose);
  // Black rubber round each pane.
  const rubber = 0.045;
  for (const z of [-1, 1]) {
    const zi = z * S.pillar, zo = z * S.z;
    box(ext, r0, r1, S.y0, S.y0 + rubber, zi, zo, C.mask);
    box(ext, r0, r1, S.y1 - rubber, S.y1, zi, zo, C.mask);
    box(ext, r0, r1, S.y0, S.y1, zo - z * rubber, zo, C.mask);
    box(ext, r0, r1, S.y0, S.y1, zi, zi + z * rubber, C.mask);
    // A wiper resting at the bottom of each pane, but upright by the pillar behind the destination card's pane.
    const wiper = new BoxGeometry(0.02, 0.6, 0.02);
    const pose = z === end
      ? new Matrix4().setPosition(fx + end * 0.03, S.y0 + 0.36, z * (S.pillar + 0.08))
      : new Matrix4().makeRotationX(z * 1.1).setPosition(fx + end * 0.03, S.y0 + 0.2, z * (S.pillar + 0.45));
    ext.geometry(wiper, pose, C.mask);
    wiper.dispose();
  }
  // The marker lamps' housing on the dome, over the windscreens.
  box(ext, end * (X1_LAMP.markerX - 0.14), end * (X1_LAMP.markerX - 0.01), X1_LAMP.markerY - 0.09, X1_LAMP.markerY + 0.09, -0.3, 0.3, C.mask);
  // Rims for the headlamps.
  for (const z of [-X1_LAMP.z, X1_LAMP.z]) {
    const rim = new CylinderGeometry(0.12, 0.12, 0.04, 16);
    ext.geometry(rim, new Matrix4().makeRotationZ(Math.PI / 2).setPosition(fx + end * 0.01, X1_LAMP.y, z), C.mask);
    rim.dispose();
  }
  // The buffer beam, and the coupler's yellow plate with its black chevrons.
  const [b0, b1] = proud(0, 0.06);
  box(ext, b0, b1, 0.62, 1.0, -1.3, 1.3, C.skirt);
  const [p0, p1] = proud(0.06, 0.08);
  box(ext, p0, p1, 0.86, 1.06, -0.24, 0.24, rgb(0xe0b52a));
  const [c0, c1] = proud(0.08, 0.09);
  for (const z of [-0.16, -0.05, 0.06, 0.17]) box(ext, c0, c1, 0.88, 1.04, z - 0.022, z + 0.022, C.mask);
}

/** Where the X60's cab side begins at `end`, measured toward that end: the window after the last door is kept. */
function x60Cab(stock: Stock, end: 1 | -1) {
  return x60CabFrom(Math.max(...stock.doors.map((d) => end * d)), SMOOTH_PITCH);
}

/** The colours the X60's front is painted in. */
function x60Colors(C: Palette) {
  return { body: C.body, skirt: C.skirt, mask: C.mask, band: C.cantrail ?? [C.blue, C.blue], glass: C.body };
}

function* interior(s: Section, glass: MeshBuilder, C: Palette, style: SeatStyle, stock: Stock): Generator<void, void> {
  const b = s.lit;
  const isTram = C.front === 'a35' || C.front === 'a32';
  const floor = s.artLayer(vinylTexture());
  const columns = s.artLayer(columnTexture());
  const maps = s.artLayer(isTram ? tramRouteMapTexture() : routeMapTexture());
  const posters = s.artLayer(cabinPosterTexture());
  const pole = (x: number, z: number, top: number, bottom = FLOOR) => {
    const geo = new CylinderGeometry(I.poleRadius, I.poleRadius, top - bottom, 6, 1, true);
    b.geometry(geo, new Matrix4().setPosition(x, (bottom + top) / 2, z), C.yellow);
    geo.dispose();
  };
  const straightRail = (from: Vector3, to: Vector3, radius = I.poleRadius, color = C.yellow) => {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return;
    const geo = new CylinderGeometry(radius, radius, len, 6, 1, true);
    const up = Math.abs(dy / len) > 0.99 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
    const m = new Matrix4().lookAt(from, to, up).multiply(new Matrix4().makeRotationX(Math.PI / 2));
    m.setPosition((from.x + to.x) * 0.5, (from.y + to.y) * 0.5, (from.z + to.z) * 0.5);
    b.geometry(geo, m, color);
    geo.dispose();
  };
  const tube = (points: Vector3[], radius = I.poleRadius, color = C.yellow, segs = 6, radial = 5) => {
    const geo = new TubeGeometry(new CatmullRomCurve3(points, false, 'centripetal'), segs, radius, radial, false);
    b.geometry(geo, null, color); geo.dispose();
  };
  /** A flat picture facing into the car from the wall at `side`, or from a cab bulkhead facing along x. */
  const picture = (layer: MeshBuilder, corners: [Vector3, Vector3, Vector3, Vector3]) => {
    const [p0, p1, p2, p3] = corners;
    layer.tri(p0, p1, p2, rgb(0xffffff), { uvs: [[0, 0], [1, 0], [1, 1]] });
    layer.tri(p0, p2, p3, rgb(0xffffff), { uvs: [[0, 0], [1, 1], [0, 1]] });
  };
  const inner = stockInner(stock);
  const cabX = stockCabX(stock);
  const halfL = stock.halfLength;
  const winLo = isTram ? stock.railY + 1.12 : WIN_LO;
  const winHi = isTram ? Math.min(2.96, stock.railY + 2.57) : WIN_HI;
  const WALL_TOP = 3.05;

  const spans = cabinSpans(stock);
  for (const [u0, u1] of spans) box(floor, u0, u1, FLOOR - 0.05, FLOOR, -inner, inner, C.floor, 4, ['ny']);

  // Wall lining with window reveals. On the X60, windows stop at `cabPlain` and the rest to the bulkhead is solid wall.
  // Clip every run to `cabinSpans(stock)` so interior walls never bridge across the open gap between coupled units.
  const cabPlain = C.front === 'x60' ? x60Cab(stock, 1).plain : cabX;
  for (const side of [-1, 1]) {
    const z0 = side * (inner - 0.02);
    const z1 = side * inner;
    const outFace: BoxFace = side > 0 ? 'pz' : 'nz';
    for (const [u0, u1] of spans) {
      for (const [a0, b0] of wallSegments(stock)) {
        const a = Math.max(a0, u0);
        const bb = Math.min(b0, u1);
        if (bb <= a) continue;
        // Line map strip above the windows and cab-side walls alike.
        if (C.modern) box(maps, a, bb, WALL_TOP - 0.09, WALL_TOP, z0, z1, rgb(0xffffff), 4, [outFace, 'py', 'ny']);
        else box(b, a, bb, WALL_TOP - 0.09, WALL_TOP, z0, z1, C.lining, 4, [outFace, 'py', 'ny']);
        const wa = Math.max(a, -cabPlain), wb = Math.min(bb, cabPlain);
        if (a < wa) box(b, a, wa, FLOOR, WALL_TOP - 0.09, z0, z1, C.lining, 4, [outFace, 'ny']);
        if (wb < bb) box(b, wb, bb, FLOOR, WALL_TOP - 0.09, z0, z1, C.lining, 4, [outFace, 'ny']);
        if (wb <= wa) continue;
        box(b, wa, wb, FLOOR, winLo, z0, z1, C.lining, 4, [outFace, 'ny']);
        box(b, wa, wb, winHi, WALL_TOP - 0.09, z0, z1, C.lining, 4, [outFace]);
        // The X1's pale posts follow its windows, out to the body, so the painted outside does not show between them.
        if (!C.fluted) for (let m = wa; m <= wb; m += isTram ? 1.85 : 3.2) box(b, m - 0.08, m + 0.08, winLo, winHi, side * (inner - 0.06), z1, C.mullion, 99, [outFace]);
        // A slim window sill, clear of the side seats' backs.
        box(b, wa, wb, winLo - 0.03, winLo, side * (inner - 0.06), z1, C.mullion, 99, [outFace, 'ny']);
      }
    }
    for (const d of stock.doors) {
      box(b, d - DOOR_HALF_W, d + DOOR_HALF_W, DOOR_TOP, WALL_TOP, z0, z1, C.lining, 99, [outFace]);
    }
    if (C.fluted) {
      for (const [u0, u1] of spans) {
        for (const panel of bodyPanels(stock)) {
          const wa = Math.max(panel.a, u0), wb = Math.min(panel.b, u1);
          if (wb <= wa) continue;
          for (const m of windowPosts(panel.a, panel.b, X1_PITCH)) {
            const x0 = Math.max(wa, m - X1_POST), x1 = Math.min(wb, m + X1_POST);
            if (x1 > x0) box(b, x0, x1, WIN_LO, WIN_HI, side * (inner - 0.04), side * (W - 0.05), C.lining, 99, [outFace, 'py', 'ny']);
          }
        }
      }
    }
  }

  yield;
  // Rounded door columns with speaker grills and emergency panels.
  for (const d of stock.doors) {
    for (const jx of [-1, 1]) {
      for (const side of [-1, 1]) {
        const col = new CylinderGeometry(I.columnRadius, I.columnRadius, WALL_TOP - FLOOR, 8, 1, true);
        const at = new Matrix4().setPosition(d + jx * (DOOR_HALF_W + I.columnRadius), (FLOOR + WALL_TOP) / 2, side * (inner - I.columnRadius));
        if (C.modern) columns.geometry(col, at, rgb(0xffffff), true);
        else b.geometry(col, at, C.mullion);
        col.dispose();
      }
    }
  }

  yield;
  // Separate luminous diffusers, ceiling seams and ventilation channels from the C20 reference.
  // The X60's roof falls away over its cabs, so its ceiling stops at their bulkheads; at every coupling the ceiling
  // also stops at the coupled cabs' bulkheads rather than poking into the gap between units.
  const ceilingReach = C.front === 'x60' || isTram ? cabX : halfL;
  const isCoupling = (x: number) => stock.couplings.some((c) => Math.abs(c - x) < 1e-6);
  for (const { center: cx, halfLength } of stock.sections) {
    const r = isTram ? 2.45 : 2.83;
    const left = cx - halfLength, right = cx + halfLength;
    const leftCab = isCoupling(left), rightCab = isCoupling(right);
    const ca = Math.max(-ceilingReach, left + (leftCab ? CAB_DEPTH : 0.1));
    const cb = Math.min(ceilingReach, right - (rightCab ? CAB_DEPTH : 0.1));
    roofArc(b, (ca + cb) / 2, 3.42 - r, r, isTram ? 0.54 : 0.515, cb - ca, C.ceiling);
    const x0 = Math.max(left + (leftCab ? CAB_DEPTH : 0.3), -cabX);
    const x1 = Math.min(right - (rightCab ? CAB_DEPTH : 0.3), cabX);
    if (x0 < x1) {
      // Continuous ceiling panel and side ventilation strips per section instead of 70 segmented boxes.
      box(b, x0, x1, I.ceilingPanelY, I.ceilingPanelY + I.ceilingSeam, -I.ceilingPanelWidth / 2, I.ceilingPanelWidth / 2, rgb(0xd5d8d6), 99, ['py', 'px', 'nx']);
      for (const side of [-1, 1]) {
        const outFace: BoxFace = side > 0 ? 'pz' : 'nz';
        box(b, x0, x1, I.ventilationY, I.ventilationY + I.ventilationWidth, side * (inner - I.ceilingSeam), side * inner, rgb(0x7c898f), 99, [outFace, 'px', 'nx']);
      }
      // On A35, two unbroken 4000 K luminous cove strips run along the full section ceiling edges.
      if (C.front === 'a35') {
        for (const side of [-1, 1]) {
          const z = side * (inner - 0.34);
          box(s.unlit, x0, x1, I.lightY - I.ceilingSeam, I.lightY + 0.01, z - 0.09, z + 0.09, rgb(0xf8faf8), 99, ['py']);
        }
      }
    }
    if (C.front !== 'a35') {
      for (let x = x0; x < x1; x += I.lightPitch) {
        const end = Math.min(x + I.lightLength, x1);
        box(b, x, x + I.ceilingSeam, I.ceilingPanelY - I.ceilingSeam, I.ceilingPanelY, -inner, inner, rgb(0x9ca7ad), 99, ['py', 'pz', 'nz']);
        for (const side of [-1, 1]) {
          const z = side * Math.min(I.lightZ, inner - 0.34);
          box(b, x, end, I.lightY, I.lightY + I.ceilingSeam * 3, z - I.lightWidth / 2 - I.ceilingSeam, z + I.lightWidth / 2 + I.ceilingSeam, rgb(0x89969e), 99, ['py']);
          box(s.unlit, x + I.ceilingSeam, end - I.ceilingSeam, I.lightY - I.ceilingSeam, I.lightY, z - I.lightWidth / 2, z + I.lightWidth / 2, rgb(0xf3f7f5), 99, ['py']);
        }
      }
    }
  }
  for (let x = -cabX + 1; x <= cabX - 1; x += I.lightPitch) {
    for (const z of [-I.lightZ, I.lightZ]) s.light(x, I.lightY - 0.2, z, rgb(0xf4f7f8), isTram ? 0.95 : 0.58, isTram ? 4.8 : 3.6);
  }
  // Extra warm end-cabin illumination on trams so the A32 cream-yellow bulkhead reads light `#e8cf9a` (never shadowed brown).
  if (isTram) {
    for (const end of [-1, 1] as const) {
      s.light(end * (cabX - 0.65), 2.85, 0, rgb(0xfffaf0), 1.15, 5.2);
    }
    for (const gx of stock.couplings) {
      for (const end of [-1, 1] as const) s.light(gx + end * (CAB_DEPTH + 0.65), 2.85, 0, rgb(0xfffaf0), 1.15, 5.2);
    }
  }

  // Gangways between the sections: pleated grey walls, rounded arched portal on trams, and circular floor joint.
  const pleat = scale(C.gangway, 0.78);
  for (const gx of stock.articulations) {
    for (const side of [-1, 1]) {
      const outFace: BoxFace = side > 0 ? 'pz' : 'nz';
      box(b, gx - 0.3, gx + 0.3, FLOOR, TRAIN_ROOF - 0.12, side * (inner - 0.3), side * inner, C.gangway, 99, [outFace, 'py', 'ny']);
      for (let x = gx - 0.3 + I.pleatPitch / 2; x < gx + 0.3; x += I.pleatPitch) {
        box(b, x - 0.012, x + 0.012, FLOOR, TRAIN_ROOF - 0.5, side * (inner - 0.32), side * (inner - 0.3), pleat, 99, [outFace, 'py', 'ny']);
      }
      // Curved upper corner gussets on tram gangways so the opening reads as a rounded arch.
      if (isTram) {
        box(b, gx - 0.31, gx + 0.31, TRAIN_ROOF - 0.72, TRAIN_ROOF - 0.48, side * (inner - 0.44), side * (inner - 0.28), C.gangway, 99, [outFace]);
      }
    }
    box(b, gx - 0.3, gx + 0.3, TRAIN_ROOF - 0.5, TRAIN_ROOF - 0.12, -inner, inner, C.gangway, 99, ['py', 'pz', 'nz']);
    const floorPlates: ReadonlyArray<readonly [number, number, RGB]> = isTram
      ? [[I.turntableRadius + 0.08, 0.003, rgb(0x222529)], [I.turntableRadius - 0.02, 0.005, rgb(0x888d92)]]
      : [[I.turntableRadius, 0.003, rgb(0x6c7277)], [I.turntableRadius - 0.05, 0.005, rgb(0xb7bcbf)]];
    for (const [radius, y, color] of floorPlates) {
      const plate = new CylinderGeometry(radius, radius, 0.004, 16);
      b.geometry(plate, new Matrix4().setPosition(gx, FLOOR + y, 0), color);
      plate.dispose();
    }
  }
  // Cab bulkheads with a door whose window looks through the cab and its windscreen, down the tunnel ahead. Where
  // two units are coupled, a cab each side: a bulkhead with a closed door, and no way through.
  const pane = { z: 0.3, y0: FLOOR + 1.1, y1: FLOOR + 1.85 };
  const bulkhead = (x: number, facing: 1 | -1, window: boolean) => {
    const x0 = x, x1 = x - facing * 0.08;
    box(b, x0, x1, FLOOR, TRAIN_ROOF - 0.12, -inner, -0.4, C.cab);
    box(b, x0, x1, FLOOR, TRAIN_ROOF - 0.12, 0.4, inner, C.cab);
    box(b, x0, x1, DOOR_TOP, TRAIN_ROOF - 0.12, -0.4, 0.4, C.cab);
    const door = C.cabDoor;
    const dx0 = x + facing * 0.01, dx1 = x - facing * 0.09;
    if (window) {
      box(b, dx0, dx1, FLOOR + 0.1, pane.y0, -0.4, 0.4, door);
      box(b, dx0, dx1, pane.y1, DOOR_TOP, -0.4, 0.4, door);
      for (const side of [-1, 1]) box(b, dx0, dx1, pane.y0, pane.y1, side * pane.z, side * 0.4, door);
      box(glass, x - facing * 0.035, x - facing * 0.045, pane.y0, pane.y1, -pane.z, pane.z, C.body);
    } else box(b, dx0, dx1, FLOOR + 0.1, DOOR_TOP, -0.4, 0.4, door);
    box(b, x0, x1, FLOOR, FLOOR + 0.1, -0.4, 0.4, C.cab);
    // A poster on the bulkhead either side of the door, above the seats.
    const px = x + facing * 0.012;
    if (C.modern) for (const zc of [-0.95, 0.95]) {
      const u = -facing * I.posterWidth * 0.6;
      const y0 = FLOOR + 1.25, y1 = FLOOR + 1.25 + I.posterHeight * 1.2;
      picture(posters, [new Vector3(px, y0, zc - u), new Vector3(px, y0, zc + u), new Vector3(px, y1, zc + u), new Vector3(px, y1, zc - u)]);
    }
  };
  for (const end of [-1, 1] as const) {
    bulkhead(end * cabX, -end as 1 | -1, true);
    if (C.front === 'x60') x60DriverCab(s, end, cabX, C);
    else if (isTram) tramDriverCab(s, end, cabX, halfL, stock.halfWidth, C);
    else driverCab(s, end, cabX, C);
  }
  for (const gx of stock.couplings) for (const end of [-1, 1] as const) bulkhead(gx + end * CAB_DEPTH, end, false);

  yield;
  // Seats: the groups' sculpted pads on an open pedestal, and single side seats along the walls.
  const tramSeatTex = C.front === 'a35' ? a35SeatTexture() : C.front === 'a32' ? a32SeatTexture() : null;
  const cushions = s.artLayer(tramSeatTex ?? weaveTexture());
  const backs = tramSeatTex ? cushions : C.patterned ? s.artLayer(seatBackTexture(0.6)) : cushions;
  const yellowBacks = tramSeatTex ? cushions : C.patterned ? s.artLayer(seatBackTexture(0.84)) : cushions;
  const zw = inner - I.seatEdge;
  // Crisp low-poly seat pads: 12 triangles per pad instead of 250 from RoundedBoxGeometry (~80 000 tris saved per train).
  // One set per seat width: the X1's three-seat sofas are narrower than its pairs. The shell is one per row: the
  // seats' shells meet edge to edge, so one across the row looks the same for a third of the triangles.
  const geometries = new Map<string, BoxGeometry>();
  const sized = (key: string, make: () => BoxGeometry) => {
    let geo = geometries.get(key);
    if (!geo) geometries.set(key, (geo = make()));
    return geo;
  };
  const sideCushion = new BoxGeometry(I.sideWidth, I.cushionHeight, I.sideDepth);
  const sideBack = new BoxGeometry(I.sideWidth, I.sideBackHeight, I.backThickness);
  const seats = cabinSeatLayout(style);
  for (let i = 0; i < seats.length; i++) {
    if (i % 40 === 0) yield;
    const { x, z, fx, kind, priority, width, aisle } = seats[i];
    const side = Math.sign(z);
    const fabric = priority ? C.priority : C.seat;
    const back = priority ? yellowBacks : backs;
    const seatColor = tramSeatTex ? rgb(0xffffff) : priority ? C.priority : C.cushion;
    const pan = FLOOR + I.cushionY - I.cushionHeight / 2;
    if (kind === 'facing') {
      const bx = x - fx * I.backOffset;
      const pad = width - I.seatEdge;
      const cushion = sized(`cushion ${pad}`, () => new BoxGeometry(I.cushionDepth, I.cushionHeight, pad));
      const backrest = sized(`back ${pad}`, () => new BoxGeometry(I.backThickness, I.backHeight, pad));
      cushions.geometry(cushion, new Matrix4().setPosition(x, FLOOR + I.cushionY, z), seatColor);
      back.geometry(backrest, new Matrix4().makeRotationZ(fx * I.backLean).setPosition(bx, FLOOR + I.backY, z), fabric, true);
      if (aisle) {
        // Under the row its base and behind it its shell, a wide light pedestal under tram seats (covering wheel arches),
        // headrests on A35 backs, and a bowed yellow grip along the aisle edge of the backrest.
        const edge = Math.abs(z) - width / 2;
        const span = zw - edge;
        const pz = side * (edge + zw) / 2;
        box(b, x - I.cushionDepth / 2, x + I.cushionDepth / 2, FLOOR + I.pedestalHeight, pan, pz - span / 2, pz + span / 2, C.shell, 99, ['py']);
        const shell = sized(`shell ${span}`, () => new BoxGeometry(I.shellThickness, I.backHeight + I.seatRadius, span));
        b.geometry(shell, new Matrix4().makeRotationZ(fx * I.backLean).setPosition(bx - fx * I.shellOffset, FLOOR + I.backY, pz), C.shell);
        if (isTram) {
          // Light-grey seat pedestal box under tram transverse seats + subtle curved headrest bar on top.
          box(b, x - I.cushionDepth * 0.46, x + I.cushionDepth * 0.46, FLOOR, FLOOR + I.pedestalHeight, side * (edge + 0.04), side * inner, C.shell, 99, ['py', 'ny']);
          box(b, bx - 0.05, bx + 0.05, FLOOR + I.backY + I.backHeight * 0.46, FLOOR + I.backY + I.backHeight * 0.58, pz - span * 0.46, pz + span * 0.46, C.shell);
        } else {
          box(b, x - I.pedestalWidth / 2, x + I.pedestalWidth / 2, FLOOR, FLOOR + I.pedestalHeight, pz - I.pedestalWidth / 2, pz + I.pedestalWidth / 2, C.shell, 99, ['py', 'ny']);
        }
        tube([
          new Vector3(bx, FLOOR + I.backY - I.seatHandleHeight, side * edge),
          new Vector3(bx - fx * I.seatRadius, FLOOR + I.backY, side * (edge - I.seatRadius)),
          new Vector3(bx, FLOOR + I.backY + I.seatHandleHeight, side * edge),
        ], I.poleRadius, C.yellow, 2, 4);
      }
    } else {
      const pitch = SEAT_LAYOUT.sidePitch;
      const wallFace: BoxFace = side > 0 ? 'pz' : 'nz';
      box(b, x - pitch / 2, x + pitch / 2, FLOOR, FLOOR + I.plinthHeight, side * (inner - I.plinthDepth), side * inner, C.plinth, 99, ['py', 'ny', wallFace]);
      box(b, x - I.sideWidth / 2, x + I.sideWidth / 2, FLOOR + I.plinthHeight, pan, side * (zw - I.sideDepth + 0.05), side * zw, C.shell, 99, ['py', wallFace]);
      cushions.geometry(sideCushion, new Matrix4().setPosition(x, FLOOR + I.cushionY, z), seatColor);
      back.geometry(sideBack, new Matrix4().makeRotationX(side * I.sideBackLean).setPosition(x, FLOOR + I.sideBackY, side * (inner - I.sideBackZ)), fabric, true);
    }
  }
  for (const geo of [...geometries.values(), sideCushion, sideBack]) geo.dispose();

  yield;
  // A yellow rail over the aisle edge of every run of seats, and a pole in the middle of each row of side seats.
  for (const bay of seatBays(style)) {
    if (bay.b - bay.a < 1) continue;
    const z = bay.side * bay.z;
    straightRail(new Vector3(bay.a, I.railY, z), new Vector3(bay.b, I.railY, z));
    // Only along the side seats' rows, which stand off the wall by their depth.
    if (bay.z > zw - I.sideDepth - 0.05 && bay.b - bay.a > 2) pole((bay.a + bay.b) / 2, bay.side * (bay.z - 0.05), I.railY);
  }
  // Flex areas: a lean bar out from the wall with a lower bar below it, and a pictogram plate.
  const signs = s.artLayer(flexSignTexture());
  for (const { a, b: e, side } of flexAreas(style)) {
    const wall = side * (inner - 0.02);
    const out = side * (inner - I.leanBarOut);
    const y = FLOOR + I.leanBarY, low = FLOOR + I.leanBarLowY;
    const mid = (a + e) / 2;
    tube([
      new Vector3(a + 0.05, y, wall), new Vector3(a + 0.18, y, out), new Vector3(mid, y, out),
      new Vector3(e - 0.18, y, out), new Vector3(e - 0.05, y, wall),
    ], I.poleRadius, C.yellow, 4, 4);
    straightRail(new Vector3(a + 0.3, low, out), new Vector3(e - 0.3, low, out));
    for (const sx of [a + 0.3, e - 0.3]) straightRail(new Vector3(sx, low, out), new Vector3(sx, y, out));
    straightRail(new Vector3(a, I.railY, side * 0.8), new Vector3(e, I.railY, side * 0.8));
    const u = side * 0.2;
    const sy = FLOOR + I.flexSignY;
    const face = side * (inner - 0.021);
    picture(signs, [new Vector3(mid + u, sy - 0.1, face), new Vector3(mid - u, sy - 0.1, face), new Vector3(mid - u, sy + 0.1, face), new Vector3(mid + u, sy + 0.1, face)]);
  }

  const aisle = aisleBounds(style);
  for (const d of stock.doors) {
    yield;
    // Paired overhead U rails and full-height poles at the aisle ends of the glass screens.
    for (const dx of [-0.76, 0.76]) {
      for (const z of [aisle.neg, aisle.pos]) {
        pole(d + dx, z, I.railY);
        // Red stop request button in blue collar on tram grab poles.
        if (isTram) {
          box(b, d + dx - 0.032, d + dx + 0.032, FLOOR + 1.15, FLOOR + 1.27, z - 0.032, z + 0.032, rgb(0x1b56b0), 99);
          box(b, d + dx - 0.036, d + dx + 0.036, FLOOR + 1.18, FLOOR + 1.24, z - 0.022, z + 0.022, rgb(0xd62424), 99);
        }
      }
      tube([new Vector3(d + dx, I.railY + I.seatRadius, aisle.neg), new Vector3(d + dx, I.railY, aisle.center), new Vector3(d + dx, I.railY + I.seatRadius, aisle.pos)], I.poleRadius, C.yellow, 4, 4);
    }
    // Dark charcoal anti-slip door-zone floor mat & bright yellow edge strips inside trams.
    if (isTram) {
      box(b, d - DOOR_HALF_W - 0.1, d + DOOR_HALF_W + 0.1, FLOOR + 0.002, FLOOR + 0.006, -inner + 0.04, inner - 0.04, rgb(0x3a3e43), 99, ['ny']);
      for (const side of [-1, 1]) {
        box(b, d - DOOR_HALF_W, d + DOOR_HALF_W, FLOOR + 0.004, FLOOR + 0.01, side * (inner - 0.11), side * (inner - 0.02), rgb(0xf2c200), 99, ['ny']);
      }
    }
    for (const side of [-1, 1]) {
      const wallFace: BoxFace = side > 0 ? 'pz' : 'nz';
      box(b, d - DOOR_HALF_W, d + DOOR_HALF_W, FLOOR, FLOOR + I.thresholdHeight, side * (inner - I.thresholdDepth), side * inner, rgb(0x979fa4), 99, ['ny', wallFace]);
      // A grab handle standing off the aisle face of each door column.
      for (const jx of [-1, 1]) {
        const cx = d + jx * (DOOR_HALF_W + I.columnRadius);
        const face = side * (inner - 2 * I.columnRadius + 0.01);
        const grip = side * (inner - 2 * I.columnRadius - I.gripOut);
        const lo = FLOOR + I.gripLow, hi = FLOOR + I.gripHigh;
        pole(cx, grip, hi, lo);
        for (const y of [lo + 0.04, hi - 0.04]) box(b, cx - 0.025, cx + 0.025, y - 0.025, y + 0.025, face, grip, C.mullion, 99, [wallFace]);
      }
      // The passenger-information poster, on the aisle side of the column beside the door, above the
      // seat backs, where nothing hides it from the doorway or the aisle. One column per side, alternating.
      // A little past the column's middle, so the pole at the screen's end does not stand in front of it.
      if (!C.modern) continue;
      const xc = d + side * (DOOR_HALF_W + I.columnRadius + 0.1);
      const zf = side * (inner - 2 * I.columnRadius - 0.012);
      const [x0, x1] = side > 0 ? [xc + I.posterWidth / 2, xc - I.posterWidth / 2] : [xc - I.posterWidth / 2, xc + I.posterWidth / 2];
      const y0 = I.posterY - I.posterHeight / 2, y1 = I.posterY + I.posterHeight / 2;
      box(b, xc - I.posterWidth / 2 - I.ceilingSeam, xc + I.posterWidth / 2 + I.ceilingSeam, y0 - I.ceilingSeam, y1 + I.ceilingSeam, Math.min(zf, zf + side * 0.02), Math.max(zf, zf + side * 0.02), C.mullion, 99, [wallFace]);
      const face = zf - side * 0.003;
      picture(posters, [new Vector3(x0, y0, face), new Vector3(x1, y0, face), new Vector3(x1, y1, face), new Vector3(x0, y1, face)]);
    }
  }
}

/** Lining, desk and seat for a drivable cab, seen from the driver's seat. */
function driverCab(s: Section, end: number, cabX: number, C: Palette): void {
  const b = s.lit;
  const X = (a: number) => end * a;
  const x0 = cabX + 0.08;
  const nose = L + NOSE;
  box(b, X(x0), X(L + 0.3), FLOOR - 0.02, FLOOR, -W + 0.12, W - 0.12, rgb(0x3b3f44));
  for (const side of [-1, 1]) box(b, X(x0), X(L + 0.2), FLOOR, 3.3, side * (W - 0.14), side * (W - 0.1), rgb(0xcfd3d4));
  box(b, X(x0), X(L + 0.35), 3.3, 3.36, -W + 0.1, W - 0.1, rgb(0xe7e8e4));
  // Wraparound desk under the windscreen, a sloped instrument panel and a footwell.
  box(b, X(L - 0.35), X(nose - 0.12), FLOOR + 0.02, FLOOR + 0.78, -1.12, 1.12, rgb(0x2a2e33));
  const panel = new BoxGeometry(0.62, 0.05, 2.1);
  b.geometry(panel, new Matrix4().makeRotationZ(end * -0.32).setPosition(X(L + 0.12), FLOOR + 0.86, 0), rgb(0x1d2126));
  panel.dispose();
  box(b, X(L - 0.2), X(L + 0.35), FLOOR + 0.78, FLOOR + 0.8, -1.1, 1.1, rgb(0x55595e));
  // Driver's seat on the center line, with a headrest.
  box(b, X(L - 1.25), X(L - 0.75), FLOOR, FLOOR + 0.45, -0.28, 0.28, rgb(0x2b2d31));
  box(b, X(L - 1.3), X(L - 0.7), FLOOR + 0.45, FLOOR + 0.58, -0.3, 0.3, C.blue);
  box(b, X(L - 1.34), X(L - 1.22), FLOOR + 0.58, FLOOR + 1.45, -0.28, 0.28, C.blue);
  // Inner lining of the nose and a dark frame around the windscreen.
  // The X1's two wide windscreens reach out to `X1_SCREEN.z` under a lower dome, so its lining stays outside the glass
  // and under the dome rather than cutting across the panes like the C20's narrower frame.
  const trim = rgb(0x2a2e33);
  if (C.front === 'x1') {
    for (const side of [-1, 1]) box(b, X(L + 0.2), X(nose - 0.08), FLOOR, 3.06, side * (X1_SCREEN.z + 0.02), side * (X1_SCREEN.z + 0.08), rgb(0x2a2e33));
    box(b, X(L + 0.2), X(nose - 0.08), 3.04, 3.1, -1.16, 1.16, rgb(0x2a2e33));
  } else {
    for (const side of [-1, 1]) box(b, X(L + 0.2), X(nose - 0.08), FLOOR, 3.35, side * 1.18, side * 1.24, rgb(0xcfd3d4));
    box(b, X(L + 0.2), X(nose - 0.06), 3.28, 3.34, -1.24, 1.24, rgb(0xe7e8e4));
    const fx0 = X(nose - 0.07);
    const fx1 = X(nose - 0.03);
    for (const side of [-1, 1]) box(b, fx0, fx1, FLOOR + 0.7, 3.3, side * 0.97, side * 1.24, trim);
    box(b, fx0, fx1, 3.13, 3.3, -0.97, 0.97, trim);
    box(b, fx0, fx1, FLOOR + 0.7, 1.87, -0.97, 0.97, trim);
  }
  s.light(X(L - 0.6), 3.1, 0, rgb(0xd9e2ff), 0.35, 3);
}

/**
 * The X60's cab, behind its windscreen: a floor, a desk across under the glass, the driver's seat, and smooth dark
 * wall and ceiling lining kept strictly inside the narrowing nose and behind the destination display so the cab looks
 * dark through the windscreen without showing the silver shell's inside.
 */
function x60DriverCab(s: Section, end: number, cabX: number, C: Palette): void {
  const b = s.lit;
  const X = (a: number) => end * a;
  box(b, X(cabX + 0.08), X(L + 0.3), FLOOR - 0.02, FLOOR, -1.1, 1.1, rgb(0x3b3f44));
  const deskEnd = Math.min(L + 0.55, x60FrontX(0, FLOOR + 0.8) - 0.1);
  box(b, X(L - 0.35), X(deskEnd), FLOOR + 0.02, FLOOR + 0.78, -1.02, 1.02, rgb(0x2a2e33));
  const panel = new BoxGeometry(0.62, 0.05, 1.9);
  b.geometry(panel, new Matrix4().makeRotationZ(end * -0.32).setPosition(X(L + 0.05), FLOOR + 0.86, 0), rgb(0x1d2126));
  panel.dispose();
  box(b, X(L - 1.25), X(L - 0.75), FLOOR, FLOOR + 0.45, -0.28, 0.28, rgb(0x2b2d31));
  box(b, X(L - 1.3), X(L - 0.7), FLOOR + 0.45, FLOOR + 0.58, -0.3, 0.3, C.seat);
  box(b, X(L - 1.34), X(L - 1.22), FLOOR + 0.58, FLOOR + 1.45, -0.28, 0.28, C.seat);
  // The bulkhead's cab side is dark round its door, as is the cab seen through the windscreen.
  const dark = rgb(0x2c3035);
  const bx = X(cabX + 0.085), bx1 = X(cabX + 0.1);
  for (const side of [-1, 1]) box(b, bx, bx1, FLOOR, TRAIN_ROOF - 0.12, side * 0.4, side * (W - 0.12), dark);
  box(b, bx, bx1, DOOR_TOP, TRAIN_ROOF - 0.12, -0.4, 0.4, dark);
  // Smooth dark lining following the nose's inside: inward-facing quads instead of stepped boxes, and the ceiling
  // stops behind the destination display so it never clips or hides it.
  const lining = rgb(0x24282d);
  const stop = x60FrontX(0, 2.0) - 0.2;
  const roofStop = X60_DEST.x - 0.05;
  const wallXs = [cabX + 0.1, X60_NOSE_START, X60_NOSE_START + 0.8, X60_NOSE_START + 1.5, roofStop, stop];
  const wallRing = (x: number) => {
    const ins = x60Inside(x);
    const z = ins.hw - 0.07;
    return { z, lo: FLOOR + 0.8, hi: Math.min(3.3, ins.ys - 0.06) };
  };
  for (let i = 0; i < wallXs.length - 1; i++) {
    const x0 = wallXs[i], x1 = wallXs[i + 1];
    const r0 = wallRing(x0), r1 = wallRing(x1);
    for (const side of [-1, 1]) {
      const a = new Vector3(X(x0), r0.lo, side * r0.z);
      const b0 = new Vector3(X(x1), r1.lo, side * r1.z);
      const c = new Vector3(X(x1), r1.hi, side * r1.z);
      const d = new Vector3(X(x0), r0.hi, side * r0.z);
      if (end * side > 0) b.quad(a, d, c, b0, lining);
      else b.quad(a, b0, c, d, lining);
    }
  }
  const roofXs = [cabX + 0.1, X60_NOSE_START, X60_NOSE_START + 0.9, X60_NOSE_START + 1.5, roofStop];
  const roofProfile = (x: number) => {
    const ins = x60Inside(x);
    const z = ins.hw - 0.07;
    const mid = Math.min(0.85, z - 0.1);
    const top = (u: number) => Math.min(3.38, ins.top(u) - 0.06);
    return [
      new Vector3(X(x), Math.min(3.3, ins.ys - 0.06), -z),
      new Vector3(X(x), top(mid), -mid),
      new Vector3(X(x), top(mid), mid),
      new Vector3(X(x), Math.min(3.3, ins.ys - 0.06), z),
    ];
  };
  for (let i = 0; i < roofXs.length - 1; i++) {
    const p0 = roofProfile(roofXs[i]), p1 = roofProfile(roofXs[i + 1]);
    for (let k = 0; k < p0.length - 1; k++) {
      if (end > 0) b.quad(p0[k], p1[k], p1[k + 1], p0[k + 1], lining);
      else b.quad(p0[k], p0[k + 1], p1[k + 1], p1[k], lining);
    }
  }
  // Slim dark housing directly behind the destination display so it sits framed inside the windscreen.
  const dh = X60_DEST.width / 2 + 0.03;
  box(b, X(X60_DEST.x - 0.12), X(X60_DEST.x - 0.015), X60_DEST.y - 0.11, X60_DEST.y + 0.11, -dh, dh, rgb(0x16191d));
  s.light(X(L - 0.9), 3.0, 0, rgb(0xd9e2ff), 0.35, 3);
}

/** Tvärbanan tram driver cab (A35 curved light-grey console or A32 angled mid-grey console with yellow knobs). */
function tramDriverCab(s: Section, end: number, cabX: number, halfL: number, halfW: number, C: Palette): void {
  const b = s.lit;
  const X = (a: number) => end * a;
  const inner = halfW - 0.1;
  const nose = halfL + NOSE;
  const a35 = C.front === 'a35';
  box(b, X(cabX + 0.08), X(halfL + 0.35), FLOOR - 0.02, FLOOR, -inner + 0.02, inner - 0.02, rgb(0x383c42));
  for (const side of [-1, 1]) box(b, X(cabX + 0.08), X(halfL + 0.18), FLOOR, 3.22, side * (inner - 0.03), side * inner, a35 ? rgb(0x22262b) : rgb(0xb8b2a0));
  box(b, X(cabX + 0.08), X(halfL + 0.25), 3.22, 3.30, -inner, inner, a35 ? rgb(0x282d33) : rgb(0xdad8d0));
  // Console desk under the windscreen.
  const deskColor = a35 ? rgb(0xa8adb2) : rgb(0x6e7378);
  box(b, X(halfL - 0.42), X(nose - 0.14), FLOOR + 0.02, FLOOR + 0.80, -0.96, 0.96, deskColor);
  const panel = new BoxGeometry(0.55, 0.05, 1.82);
  b.geometry(panel, new Matrix4().makeRotationZ(end * -0.30).setPosition(X(halfL + 0.04), FLOOR + 0.88, 0), rgb(0x1b1f24));
  panel.dispose();
  if (a35) {
    // Central digital speedometer screen, left-hand traction lever, right-hand red mushroom e-stop.
    box(s.unlit, X(halfL + 0.02), X(halfL + 0.22), FLOOR + 0.90, FLOOR + 1.06, -0.18, 0.18, rgb(0x1e4a6a));
    box(b, X(halfL - 0.20), X(halfL - 0.04), FLOOR + 0.82, FLOOR + 1.02, -0.58, -0.50, rgb(0x1f2226));
    box(b, X(halfL - 0.14), X(halfL - 0.04), FLOOR + 0.82, FLOOR + 0.90, 0.46, 0.56, rgb(0xd62424));
  } else {
    // A32: analog speedometer bezel left, twin yellow master knobs, red mushroom on yellow plate.
    box(s.unlit, X(halfL + 0.02), X(halfL + 0.18), FLOOR + 0.90, FLOOR + 1.04, -0.52, -0.26, rgb(0xdfe6ee));
    for (const kz of [-0.14, 0.14]) box(b, X(halfL - 0.20), X(halfL - 0.10), FLOOR + 0.82, FLOOR + 0.94, kz - 0.04, kz + 0.04, rgb(0xf4c20d));
    box(b, X(halfL - 0.18), X(halfL - 0.02), FLOOR + 0.81, FLOOR + 0.85, 0.42, 0.58, rgb(0xf4c20d));
    box(b, X(halfL - 0.14), X(halfL - 0.06), FLOOR + 0.85, FLOOR + 0.92, 0.46, 0.54, rgb(0xd62424));
  }
  // Driver's ergonomic seat centered in the tram cab.
  box(b, X(halfL - 1.25), X(halfL - 0.78), FLOOR, FLOOR + 0.48, -0.26, 0.26, rgb(0x282b30));
  box(b, X(halfL - 1.28), X(halfL - 0.74), FLOOR + 0.48, FLOOR + 0.60, -0.28, 0.28, rgb(0x1b3060));
  box(b, X(halfL - 1.32), X(halfL - 1.20), FLOOR + 0.60, FLOOR + 1.46, -0.26, 0.26, rgb(0x1b3060));
  s.light(X(halfL - 0.6), 3.0, 0, rgb(0xd9e2ff), 0.35, 3);
}

/** Glass draught screens beside each door, with a yellow grab pole at the aisle edge. */
function glassPanels(glass: MeshBuilder, b: MeshBuilder, C: Palette, stock: Stock): void {
  const inner = stockInner(stock);
  const edge = stock.halfWidth < 1.4 ? 0.68 : 0.78;
  for (const d of stock.doors) {
    for (const e of [-1, 1]) {
      const x0 = d + e * 0.74;
      const x1 = d + e * 0.78;
      for (const side of [-1, 1]) {
        const gx = (x0 + x1) * 0.5;
        glass.quad(new Vector3(gx, FLOOR + 0.05, side * edge), new Vector3(gx, FLOOR + 0.05, side * inner), new Vector3(gx, 2.85, side * inner), new Vector3(gx, 2.85, side * edge), C.body);
        box(b, x0 - I.screenInset, x1 + I.screenInset, FLOOR, FLOOR + I.pedestalHeight, side * edge, side * inner, C.mullion, 99, ['ny']);
        const rail = new CylinderGeometry(I.poleRadius, I.poleRadius, I.railY - FLOOR, 6, 1, true);
        b.geometry(rail, new Matrix4().setPosition(gx, (FLOOR + I.railY) / 2, side * edge), C.yellow);
        rail.dispose();
      }
    }
  }
}

const PALETTES: Record<Exclude<TrainVariant, 'cab'>, Palette> = {
  c20: C20, c30: C30_LOOK, x60: X60_LOOK, x1: X1_LOOK, a35: A35_LOOK, a35s: A35S_LOOK, a32: A32_LOOK, silver: SILVER, retro: RETRO, retro30: RETRO,
};

/** How a variant's front is laid out. */
export function frontOf(variant: TrainVariant): Front {
  return variant === 'cab' ? 'round' : PALETTES[variant].front;
}

/** The variants with dot-matrix displays inside: today's. The old stock had none. */
export function hasDisplays(variant: TrainVariant): boolean {
  return variant === 'c20' || variant === 'c30' || variant === 'x60' || variant === 'a35' || variant === 'a35s' || variant === 'a32' || variant === 'cab';
}

export interface TrainModel {
  exterior: BufferGeometry;
  glass: BufferGeometry;
  interior: Group;
}

const models = new Map<TrainVariant, TrainModel>();
const building = new Map<TrainVariant, Generator<void, TrainModel>>();

function modelKey(variant: TrainVariant): TrainVariant {
  return variant === 'cab' ? 'c20' : variant;
}

/** Whether `variant`'s shared model is already built and cached. */
export function hasTrainModel(variant: TrainVariant): boolean {
  return models.has(modelKey(variant));
}

function modelGenerator(variant: TrainVariant): Generator<void, TrainModel> {
  const key = modelKey(variant);
  let gen = building.get(key);
  if (!gen) {
    gen = trainModelSteps(key);
    building.set(key, gen);
  }
  return gen;
}

/**
 * Built once per variant. Each variant's interior has its own materials, so
 * its light can change on its own. The cab variant only differs in its
 * exterior materials (see `variantMaterials`), so it shares the C20 model.
 */
export function trainModel(variant: TrainVariant = 'c20'): TrainModel {
  const key = modelKey(variant);
  const ready = models.get(key);
  if (ready) return ready;
  const steps = modelGenerator(key);
  let result = steps.next();
  while (!result.done) result = steps.next();
  building.delete(key);
  return result.value;
}

/** Advances building `variant` for at most `budgetMs` milliseconds; returns true once it is cached. */
export function stepTrainModel(variant: TrainVariant, budgetMs: number): boolean {
  const key = modelKey(variant);
  if (models.has(key)) return true;
  const steps = modelGenerator(key);
  const until = performance.now() + budgetMs;
  do {
    if (steps.next().done) {
      building.delete(key);
      return true;
    }
  } while (performance.now() < until);
  return false;
}

/** Prepares the shared model behind the loading screen without one long construction task. */
export async function loadTrainModel(variant: TrainVariant): Promise<void> {
  while (!stepTrainModel(variant, LOADING_SLICE_MS)) await nextFrame();
}

function* trainModelSteps(variant: TrainVariant): Generator<void, TrainModel> {
  if (variant === 'cab') variant = 'c20';
  let model = models.get(variant);
  if (!model) {
    const palette = PALETTES[variant];
    const stock = stockOf(variant);
    const ext = new MeshBuilder();
    const glass = new MeshBuilder();
    yield* exterior(ext, glass, palette, stock);
    const inside = new Section(
      `train-interior-${variant}`,
      isTramVariant(variant) ? rgb(0x9e9e9c) : variant === 'silver' ? rgb(0x3a3226) : rgb(0x4a4a48),
    );
    glassPanels(glass, inside.lit, palette, stock);
    yield* interior(inside, glass, palette, seatStyle(variant), stock);
    model = { exterior: ext.build(), glass: glass.build(), interior: yield* inside.finishSteps(true) };
    models.set(variant, model);
  }
  return model;
}
