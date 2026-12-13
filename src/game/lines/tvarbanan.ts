import text from '../i18n/sv.json';
import { JUNCTION_RUN } from '../layout';
import type { LineDef } from '../line';
import { coolLamp, tiles, warmLamp, type Theme } from './theme';

/**
 * Tvärbanan, Stockholm's orbital light rail (SL routes 30 and 31): 28 stops from Sickla through Hammarby sjöstad,
 * Gullmarsplan, Årsta, Liljeholmen, Gröndal, Stora Essingen, Alvik, Ulvsunda, Sundbyberg and Solna to Solna station,
 * with route 31 branching from Alviks strand and Norra Ulvsunda to Bromma Blocks and Bromma flygplats.
 *
 * Built in three generations (2000-2002 bottle-green Gen 1, 2013-2014 charcoal Gen 2, 2021 near-black Gen 3 with
 * glass-lamella canopies and TFT departure boards), running right-hand under 750 V DC overhead wires on 32 cm low-floor
 * platforms (rails lifted visually to y = 0.78 while keeping `PLATFORM_Y` = 1.10) with no ticket gates: passengers tap
 * their SL card at yellow-hooded charcoal validator posts on the platform.
 */

export type TramGen = 1 | 2 | 3;
export type TramPlatformKind = 'side' | 'island' | 'three';
export type TramBed = 'ballast' | 'street' | 'grass' | 'slab';
export type TramFence = 'mesh' | 'perforated' | 'picket' | 'bollards' | 'rail' | 'none';
export type KolareWall = 'Globen' | 'Linde' | 'Valla torg' | 'Årstafältet' | 'ÅrstabergA' | 'ÅrstabergB' | 'StoraEssingen' | 'Alvik';

export interface TramStopSpec {
  gen: TramGen;
  platform: TramPlatformKind;
  bed: TramBed;
  fence: TramFence;
  /** SL's real track numbers shown on signs: [outbound (+x), inbound (-x)]. */
  tracks: readonly [number, number];
  /** Nils Kölare's striped ceramic tile wall (2000), on the seven original stops that have one. */
  wall?: KolareWall;
  /** Distinct second Kölare tile wall on platform B (Årstaberg). */
  wallB?: KolareWall;
  /** X offsets of shelters along each platform (defaults to [-14, 14]); empty for bespoke roofs. */
  shelters?: readonly number[];
  shelterKind?: 'standard' | 'upswept' | 'timber';
  /** Older plain black sign without orange strip (Globen). */
  oldSign?: true;
  /** Grey metal all-caps sign (Bällsta bro, Solna centrum). */
  capsSign?: true;
  /** Full-width street glass hall (Sickla kaj). */
  glassHall?: true;
  /** Rock tunnel portal right across the platform at this local x (Årstadal, x = -6). */
  portal?: number;
  /** Red stop-position tile colour on the platform edge. */
  stopPlate?: number;
  /** Green lift tower colour (Stora Essingen). */
  lift?: number;
  /** Overhead wires hung from building facades instead of masts (Gröndal). */
  spanWires?: true;
  /** Embankment drop in meters below rail level (Johannesfred). */
  embankment?: number;
  /** Long cantilevered dark roof on side 'B' (Sundbybergs centrum). */
  longRoof?: 'A' | 'B';
  /** Single-car route 31 boarding notice on platform board (Bromma Blocks). */
  boardingNote?: true;
  /** Prominent standalone round white clock on platform (Bromma flygplats, Trekanten). */
  clock?: true;
}

const G1 = { posts: 0x1d3a2f, lanterns: 0x1d3a2f, eaves: 0x1d3a2f, screens: 0x1d3a2f, floor: 0x9c9994 } as const;
const G2 = { posts: 0x3a3f45, lanterns: 0x3a3f45, eaves: 0x2a2d31, screens: 0x3a3f45, floor: 0xaaa7a1 } as const;
const G3 = { posts: 0x20262c, lanterns: 0x20262c, eaves: 0x20262c, screens: 0x20262c, floor: 0xb9b7b3 } as const;

const tramTheme = (gen: TramGen, seed: number): Theme =>
  tiles(0x52565a, gen === 1 ? warmLamp : coolLamp, {
    tile: gen === 1 ? 0xdad7cf : gen === 2 ? 0xd5d7d8 : 0xdcded9,
    low: gen === 1 ? 0x1d3a2f : gen === 2 ? 0x3a3f45 : 0x20262c,
    dado: 1.0,
    seed,
    size: 0.4,
    ceiling: 0xe8e8e4,
  });

export const TRAM_LINE: LineDef = {
  id: 'tram',
  mode: 'tram',
  bullets: ['30', '31'],
  name: 'Tvärbanan',
  color: '#e08100',
  trains: 8,
  speed: 22.2,
  overhead: true,
  diagram: true,
  routes: [
    { number: '30', inbound: 'Sickla', outbound: 'Solna station' },
    { number: '31', inbound: 'Alviks strand', outbound: 'Bromma flygplats', shifted: true },
  ],
  stations: [
    // Route 30 east stretch: Sickla to Stora Essingen.
    {
      name: 'Sickla', map: [0.735, 0.598], sl: 9431, riders: 4500, architecture: 'tiles', label: 'above',
      exits: 'Sickla station · Sickla köpkvarter', branch: '30', open: true,
      transfer: text.announcements.saltsjobanaTransfer,
      canopy: { ...G3, roof: 'none', under: 0x9fb8ae, cutting: { kind: 'concrete', height: 5.5 } },
      tramStop: { gen: 3, platform: 'side', bed: 'ballast', fence: 'rail', tracks: [2, 3] },
      theme: tramTheme(3, 401),
    },
    {
      name: 'Sickla udde', map: [0.700, 0.612], sl: 9820, riders: 2500, gap: 550, architecture: 'tiles', label: 'above',
      exits: 'Hammarby allé · Sickla udde', branch: '30', open: true,
      canopy: { ...G1, roof: 'none' },
      tramStop: { gen: 1, platform: 'side', bed: 'street', fence: 'rail', tracks: [1, 2] },
      theme: tramTheme(1, 402),
    },
    {
      name: 'Sickla kaj', map: [0.668, 0.620], sl: 1550, riders: 2800, gap: 450, architecture: 'tiles', label: 'above',
      exits: 'Hammarby allé · Sickla kaj', branch: '30', open: true,
      canopy: { roof: 'flat', cover: [0.1, 0.9], rows: 2, posts: 0x8d9499, eaves: 0xa5acb0, under: 0xc9d6da, top: 0xb7c6cc, floor: 0x9a9792, lanterns: 0x8d9499 },
      tramStop: { gen: 1, platform: 'side', bed: 'street', fence: 'rail', tracks: [1, 2], shelters: [], glassHall: true },
      theme: tramTheme(1, 403),
    },
    {
      name: 'Luma', map: [0.636, 0.622], sl: 1552, riders: 3200, gap: 450, architecture: 'tiles', label: 'above',
      exits: 'Lumaparken · Hammarby sjöstad', branch: '30', open: true,
      canopy: { ...G1, roof: 'none' },
      tramStop: { gen: 1, platform: 'side', bed: 'street', fence: 'rail', tracks: [1, 2], shelterKind: 'upswept' },
      theme: tramTheme(1, 404),
    },
    {
      name: 'Mårtensdal', map: [0.604, 0.630], sl: 1555, riders: 2500, gap: 450, architecture: 'tiles', label: 'above',
      exits: 'Hammarby allé · Mårtensdal', branch: '30', open: true,
      canopy: { ...G1, roof: 'none' },
      tramStop: { gen: 1, platform: 'side', bed: 'street', fence: 'mesh', tracks: [1, 2] },
      theme: tramTheme(1, 405),
    },
    {
      name: 'Gullmarsplan', map: [0.578, 0.662], sl: 9189, riders: 11800, gap: 650, architecture: 'tiles', label: 'none',
      exits: 'Gullmarsplan · Bussterminal', branch: '30', open: true,
      transfer: text.announcements.metroTransfer,
      canopy: { deck: 0x55585a, cladding: 0x1c1c1e, eaves: 0xc8302a, floor: 0x8c8c88 },
      tramStop: { gen: 1, platform: 'island', bed: 'ballast', fence: 'mesh', tracks: [5, 6], shelters: [] },
      theme: tramTheme(1, 406),
    },
    {
      name: 'Globen', map: [0.550, 0.706], sl: 9168, riders: 3500, gap: 500, architecture: 'tiles', label: 'none',
      exits: 'Globen · Konstgjutarvägen', branch: '30', open: true,
      transfer: text.announcements.metroTransfer,
      canopy: { ...G1, roof: 'none', globe: [-120, -160, 52, 28], cutting: { kind: 'rock', side: 1, height: 4.5 } },
      tramStop: { gen: 1, platform: 'island', bed: 'ballast', fence: 'mesh', tracks: [3, 4], wall: 'Globen', oldSign: true },
      theme: tramTheme(1, 407),
    },
    {
      name: 'Linde', map: [0.529, 0.716], sl: 1503, riders: 1800, gap: 500, architecture: 'tiles', label: 'below',
      exits: 'Lindevägen · Enskede gård', branch: '30', open: true,
      canopy: { ...G1, roof: 'none' },
      tramStop: { gen: 1, platform: 'side', bed: 'ballast', fence: 'mesh', tracks: [1, 2], wall: 'Linde' },
      theme: tramTheme(1, 408),
    },
    {
      name: 'Valla torg', map: [0.493, 0.700], sl: 1525, riders: 2600, gap: 650, architecture: 'tiles', label: 'below',
      exits: 'Valla torg · Årsta', branch: '30', open: true,
      canopy: { ...G1, roof: 'none' },
      tramStop: { gen: 1, platform: 'side', bed: 'ballast', fence: 'mesh', tracks: [1, 2], wall: 'Valla torg' },
      theme: tramTheme(1, 409),
    },
    {
      name: 'Årstafältet', map: [0.480, 0.678], sl: 1521, riders: 1500, gap: 450, architecture: 'tiles', label: 'above',
      exits: 'Årstafältet · Sandfjärdsgatan', branch: '30', open: true,
      canopy: { ...G1, roof: 'none' },
      tramStop: { gen: 1, platform: 'side', bed: 'grass', fence: 'mesh', tracks: [1, 2], wall: 'Årstafältet' },
      theme: tramTheme(1, 410),
    },
    {
      name: 'Årstaberg', map: [0.449, 0.664], sl: 9531, riders: 7100, gap: 500, architecture: 'tiles', label: 'none',
      exits: 'Årstaberg · Sjövikstorget', branch: '30', open: true,
      transfer: text.announcements.pendeltagTransfer,
      canopy: { ...G1, roof: 'none', floor: 0x8f8b84 },
      tramStop: { gen: 1, platform: 'side', bed: 'ballast', fence: 'mesh', tracks: [1, 2], wall: 'ÅrstabergA', wallB: 'ÅrstabergB' },
      theme: tramTheme(1, 411),
    },
    {
      name: 'Årstadal', map: [0.415, 0.660], sl: 9807, riders: 2800, gap: 600, architecture: 'tiles', label: 'above',
      exits: 'Årstadal · Sjövikstorget', branch: '30', open: true,
      canopy: { ...G1, roof: 'none', cutting: { kind: 'rock', height: 7 } },
      tramStop: { gen: 1, platform: 'side', bed: 'ballast', fence: 'mesh', tracks: [1, 2], portal: -20, stopPlate: 0xb9514e },
      theme: tramTheme(1, 412),
    },
    {
      name: 'Liljeholmen', map: [0.383, 0.628], sl: 9294, riders: 13800, gap: 500, architecture: 'tiles', label: 'none',
      exits: 'Liljeholmstorget · Galleria', branch: '30', open: true,
      transfer: text.announcements.metroTransfer,
      canopy: { ...G1, roof: 'none', floor: 0x8a8781 },
      tramStop: { gen: 1, platform: 'side', bed: 'street', fence: 'none', tracks: [5, 6], shelters: [-20, 0, 20] },
      theme: tramTheme(1, 413),
    },
    {
      name: 'Trekanten', map: [0.367, 0.609], sl: 1603, riders: 1700, gap: 450, architecture: 'tiles', label: 'below',
      exits: 'Lövholmsvägen · Trekanten', branch: '30', open: true,
      canopy: { ...G1, roof: 'none' },
      tramStop: { gen: 1, platform: 'side', bed: 'ballast', fence: 'mesh', tracks: [1, 2], clock: true },
      theme: tramTheme(1, 414),
    },
    {
      name: 'Gröndal', map: [0.355, 0.594], sl: 1605, riders: 2800, gap: 450, architecture: 'tiles', label: 'below',
      exits: 'Gröndalsvägen · Gröndals centrum', branch: '30', open: true,
      canopy: { ...G1, roof: 'none', floor: 0x94908a },
      tramStop: { gen: 1, platform: 'side', bed: 'street', fence: 'none', tracks: [1, 2], spanWires: true },
      theme: tramTheme(1, 415),
    },
    {
      name: 'Stora Essingen', map: [0.314, 0.529], sl: 9811, riders: 1700, gap: 1250, architecture: 'tiles', label: 'below',
      exits: 'Stora Essingen · Essingeringen', branch: '30', open: true,
      canopy: { ...G1, roof: 'none', viaduct: true },
      tramStop: { gen: 1, platform: 'island', bed: 'ballast', fence: 'rail', tracks: [1, 2], wall: 'StoraEssingen', lift: 0x2f6b52, embankment: 8 },
      theme: tramTheme(1, 416),
    },
    // Shared trunk of routes 30 and 31: Alviks strand to Norra Ulvsunda.
    {
      name: 'Alviks strand', map: [0.290, 0.500], sl: 9812, riders: 2400, gap: 900, architecture: 'tiles', label: 'below',
      exits: 'Gustavslundsvägen · Alviks strand', open: true,
      transfer: text.announcements.tvarbana31Transfer,
      canopy: { roof: 'flat', cover: [0.35, 0.6], rows: 2, ...G1, under: 0x2a3a33, top: 0x1b2420 },
      tramStop: { gen: 1, platform: 'three', bed: 'ballast', fence: 'mesh', tracks: [1, 3] },
      theme: tramTheme(1, 417),
    },
    {
      name: 'Alvik', map: [0.283, 0.478], sl: 9112, riders: 7700, gap: 450, architecture: 'tiles', label: 'none',
      exits: 'Alviks torg · Gustavslundsvägen', open: true,
      transfer: text.announcements.tvarbanaAlvikTransfer,
      canopy: { ...G1, roof: 'none', floor: 0x9c9994 },
      tramStop: { gen: 1, platform: 'side', bed: 'ballast', fence: 'mesh', tracks: [5, 6], wall: 'Alvik' },
      theme: tramTheme(1, 418),
    },
    {
      name: 'Johannesfred', map: [0.266, 0.423], sl: 3611, riders: 900, gap: 1000, architecture: 'tiles', label: 'above',
      exits: 'Johannesfredsvägen · Ulvsunda', open: true,
      canopy: { ...G2, roof: 'none', floor: 0xaaa7a1 },
      tramStop: { gen: 2, platform: 'side', bed: 'ballast', fence: 'mesh', tracks: [1, 2], shelterKind: 'timber', embankment: 3.5 },
      theme: tramTheme(2, 419),
    },
    {
      name: 'Norra Ulvsunda', map: [0.252, 0.395], sl: 3614, riders: 1600, gap: 650, architecture: 'tiles', label: 'below',
      exits: 'Ulvsundavägen · Bryggerivägen', open: true,
      transfer: text.announcements.tvarbana3031Transfer,
      canopy: { ...G3, roof: 'none' },
      tramStop: { gen: 3, platform: 'island', bed: 'ballast', fence: 'mesh', tracks: [1, 2] },
      theme: tramTheme(3, 420),
    },
    // Route 30 north stretch: Karlsbodavägen to Solna station.
    {
      name: 'Karlsbodavägen', map: [0.243, 0.352], sl: 3685, riders: 1300, gap: JUNCTION_RUN, architecture: 'tiles', label: 'below',
      exits: 'Karlsbodavägen · Ulvsunda industriområde', branch: '30', open: true,
      canopy: { ...G2, roof: 'none' },
      tramStop: { gen: 2, platform: 'side', bed: 'ballast', fence: 'picket', tracks: [1, 2] },
      theme: tramTheme(2, 421),
    },
    {
      name: 'Bällsta bro', map: [0.236, 0.330], sl: 3680, riders: 1500, gap: 450, architecture: 'tiles', label: 'below',
      exits: 'Bällstabron · Sundbyberg', branch: '30', open: true,
      canopy: { ...G2, roof: 'none' },
      tramStop: { gen: 2, platform: 'side', bed: 'ballast', fence: 'picket', tracks: [1, 2], capsSign: true },
      theme: tramTheme(2, 422),
    },
    {
      name: 'Sundbybergs centrum', map: [0.259, 0.348], sl: 9325, riders: 4200, gap: 450, architecture: 'tiles', label: 'none',
      exits: 'Landsvägen · Sundbybergs torg', branch: '30', open: true,
      transfer: text.announcements.tvarbanaSundbybergTransfer, walkway: 'Sundbyberg',
      canopy: { ...G2, roof: 'none', floor: 0xa39f98 },
      tramStop: { gen: 2, platform: 'side', bed: 'street', fence: 'perforated', tracks: [3, 4], shelters: [], longRoof: 'B' },
      theme: tramTheme(2, 423),
    },
    {
      name: 'Solna Business Park', map: [0.305, 0.334], sl: 5119, riders: 2500, gap: 500, architecture: 'tiles', label: 'above',
      exits: 'Svetsarvägen · Solna Business Park', branch: '30', open: true,
      canopy: { ...G2, roof: 'none', floor: 0xb0aea9 },
      tramStop: { gen: 2, platform: 'side', bed: 'street', fence: 'rail', tracks: [1, 2] },
      theme: tramTheme(2, 424),
    },
    {
      name: 'Solna centrum', map: [0.343, 0.318], sl: 9305, riders: 4800, gap: 800, architecture: 'tiles', label: 'none',
      exits: 'Frösundaleden · Solna centrum', branch: '30', open: true,
      transfer: text.announcements.metroTransfer,
      canopy: { ...G2, roof: 'none', cutting: { kind: 'rock', side: -1, height: 4 } },
      tramStop: { gen: 2, platform: 'side', bed: 'ballast', fence: 'picket', tracks: [3, 4], capsSign: true },
      theme: tramTheme(2, 425),
    },
    {
      name: 'Solna station', map: [0.393, 0.316], sl: 9509, riders: 4800, gap: 550, architecture: 'tiles', label: 'below',
      exits: 'Solna station · Arenastaden', branch: '30', open: true,
      transfer: text.announcements.pendeltagTransfer, walkway: 'Solna',
      canopy: { ...G2, roof: 'none', cutting: { kind: 'concrete', height: 5 } },
      tramStop: { gen: 2, platform: 'side', bed: 'ballast', fence: 'picket', tracks: [1, 2] },
      theme: tramTheme(2, 426),
    },
    // Route 31 west branch: Bromma Blocks and Bromma flygplats.
    {
      name: 'Bromma Blocks', map: [0.213, 0.392], sl: 3692, riders: 1500, gap: JUNCTION_RUN, architecture: 'tiles', label: 'below',
      exits: 'Bromma Blocks · Ulvsundavägen', branch: '31', open: true,
      canopy: { ...G3, roof: 'none' },
      tramStop: { gen: 3, platform: 'side', bed: 'ballast', fence: 'bollards', tracks: [1, 2], boardingNote: true, embankment: 5 },
      theme: tramTheme(3, 427),
    },
    {
      name: 'Bromma flygplats', map: [0.168, 0.394], sl: 3600, riders: 1200, gap: 500, architecture: 'tiles', label: 'below',
      exits: 'Bromma flygplats · Terminalen', branch: '31', open: true,
      transfer: text.announcements.brommaAirportTransfer,
      canopy: { ...G3, roof: 'none' },
      tramStop: { gen: 3, platform: 'side', bed: 'ballast', fence: 'bollards', tracks: [1, 2], clock: true },
      theme: tramTheme(3, 428),
    },
  ],
};
