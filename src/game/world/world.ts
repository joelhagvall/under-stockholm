import { escalatorHeight, escalatorRun, escalatorSlope, onEscalatorTread } from '../escalatorMotion';
import { Box3, Group, Vector3, type InstancedMesh, type Material, type Mesh, type MeshBasicMaterial, type Object3D } from 'three';
import { rgb } from '../gfx/color';
import { withoutSigns } from '../gfx/signs';
import {
  CAVE_HALF_L,
  CAVE_HALF_W,
  LANE,
  ESC_ANGLE,
  ESC_HALF_W,
  ESC_HEADROOM,
  ESC_SPEED,
  HALL_LEN,
  PLATFORM_HALF_L,
  PLATFORM_HALF_W,
  HALL_H,
  HALL_HALF_W,
  STACK,
  VIADUCT,
  PLATFORM_Y,
  STREET,
  TAIL_TUBE,
  CAVERN_LEN,
  CONNECTOR,
  TRACK_Z,
  TUBE_BOTTOM,
  TUBE_HALF_W,
  TUBE_TOP,
  TUBE_WALL_H,
} from '../layout';
import { CONNECTORS, ghostX, hallDir, isOutdoor, isTramStation, lineEnd, stationRise, viaductAt, type HallDef, type Network } from '../line';
import { tramTrackAbsZ } from '../tramLayout';
import { buildTramBore, buildTramBridge, buildTramOpenStretch, buildTramTurnback, tramStretchDef } from './tramTrack';
import { buildOpenTurnback, buildTunnelMouth, FLAT, OPEN, openTrackSteps, type Clearing, type Ground } from './outdoor';
import { OSM_HALF_X, OsmData, type OsmPatch } from './osm';
import { streetKey } from './osmKey';
import { StreetLayers, hasStreetFile } from './streetLayers';
import type { YardRoof } from './streetOsm';
import { buildBridge, buildCity, cityAnchors } from './city';
import type { Link } from '../routes';
import { LOADING_SLICE_MS, nextFrame } from '../frames';
import type { Physics } from '../physics';
import { addTrack, buildConnector, buildSiding, buildTubes, buildTurnback, connectorOut, tubeSteps, PAINT, type TubePlace } from './parts';
import { buildGraffiti } from './graffiti';
import { Section, sharedMaterials } from './section';
import { shifted } from './shifted';
import { Walkway } from './walkway';
import { buildStation, stationSteps, underHall, type HallInfo, type ServiceDoor, type StationInfo } from './station';
import { buildServiceWing, SERVICE_DOOR, type ServiceWing } from './service';
import { buildKymlinge, kymlingeSteps, type KymlingeBuild } from './kymlinge';
import { beltVelocity, setTravelatorTime } from './travelator';
import { PASSABLE } from './incline';
import { archProfile, wallWithHoles } from './shapes';
import { inZone, type Area, type Interactable, type Zone } from './zones';

export type { Area } from './zones';

export interface Location {
  station: number | null;
  area: Area;
  /** A specific name for places off the timetable (a staff room, Kymlinge). */
  label?: string;
}

/** Runs a stepped build to the end, for what is built at start. */
function drain<T>(steps: Generator<unknown, T>): T {
  let r = steps.next();
  while (!r.done) r = steps.next();
  return r.value;
}

/** Colliders are laid once, in the dry pass; the late pass builds geometry only. */
const NO_PHYSICS = { box: () => undefined, tiltedBox: () => undefined } as unknown as Physics;
/** What lights the open air besides the sky. */
const OPEN_AMBIENT = rgb(0x4a4a4a);

/** A range with pieces cut out of it. */
function without([from, to]: [number, number], cuts: Array<[number, number]>): Array<[number, number]> {
  let pieces: Array<[number, number]> = [[from, to]];
  for (const [c0, c1] of cuts) pieces = pieces.flatMap(([a, b]) => (c1 <= a || c0 >= b ? [[a, b]] : [[a, Math.max(a, c0)], [Math.min(b, c1), b]].filter(([p, q]) => q - p > 1)) as Array<[number, number]>);
  return pieces;
}

/** Geometry built when the player comes near, from x0 to x1: at once, or in steps spread over frames. */
interface Lazy {
  x0: number;
  x1: number;
  build(): void | Generator<void, unknown>;
  /** What the build added to the world, to take down again when the player is far away. */
  groups: Object3D[];
  /** Lets go of what the rest of the game was handed from the build, when it is taken down. */
  release?(): void;
  /** False while something the build needs is still on the way (a line's real buildings): it waits in the queue. */
  ready?(): boolean;
}

/** How close the player must be before a lazy stretch is built. Riding at line speed, that is almost a minute ahead. */
const BUILD_REACH = 1200;
/** How far into a tunnel the open air still reaches: its fog and light, and what is hidden from it. */
const OPEN_FADE = 40;
/** Within this along x an inclined lift is moved every frame; beyond it no one can see or ride it. */
const INCLINE_REACH = 250;
/** Rock kept between the top of a station's street stairs and the nearest open air, in meters. */
const ESCALATOR_CLEARANCE = 10;
/** Lazily built stretches this far from the player are taken down and their memory freed, to be built again on the way back. */
const EVICT_REACH = 2600;
/** Sections further than this from the player are hidden in the open air (fog far is 410 m). */
const SHOW_REACH = 400;
/** Underground, fog far is 175 m and camera far is 185 m; 230 m covers that plus SHOW_STEP while hiding adjacent stations. */
const UNDERGROUND_SHOW_REACH = 230;
/**
 * How long, and how far the player may move, before `buildNear` looks through the waiting builds again after finding none
 * within reach: a build whose map data has come in (`Lazy.ready`) waits at most this long.
 */
const NOTHING_NEAR = { ms: 250, move: 5 };
/** How far the player moves between two passes over what to show. */
const SHOW_STEP = 40;
/** Within this, a section missing is built at once, frame or no frame. */
const MUST_REACH = 150;
/** Within this, a missing section gets a few milliseconds of every frame until it is done. */
const NEAR_REACH = 400;
/** Meshes with more vertices than this (or with a texture) are warmed on the GPU in a step of their own. */
const WARM_ALONE = 4_000;

/**
 * The whole network, as one straight corridor along x (see `routes.ts`): the
 * blue line's trunk from Kungsträdgården to Västra skogen, its branches, and
 * every other line beside it. The layout is built first, in slices
 * (`World.load`): colliders, zones and sign positions. Geometry is built
 * when the player comes near, which keeps loading and memory in check.
 */
export class World {
  readonly group = new Group();
  readonly stations: StationInfo[] = [];
  readonly stationX: number[];
  readonly zones: Zone[] = [];
  readonly interactables: Interactable[] = [];
  kymlinge!: KymlingeBuild;
  kymlingeX!: number;
  /** Passages between two lines' stations that lie apart along x. */
  readonly walkways: Walkway[] = [];
  /** Where the line runs in the open air, as ranges of x. */
  readonly openRanges: Array<[number, number]> = [];
  /** Halls under the tracks out beyond a station's end, and the squares their stairs come up on (see `hallProblems`). */
  private readonly underOut: Array<{ square: Clearing; hall: Clearing }> = [];
  /** The real buildings round the stations in the open (see `osm.ts`), fetched a line at a time. */
  private readonly osm = new OsmData();
  /** The real city round each street (see `streetLayers.ts`), and each built one's group, by station and hall. */
  private streets: StreetLayers | null = null;
  private readonly streetCity = new Map<string, Object3D>();
  /** The stations in the open outside the city, where real buildings may stand. */
  private readonly osmSites: Array<{ line: string; name: string; x: number; roof: YardRoof }>;
  /** False at night, when the escalators stand still. */
  escalatorsRunning = true;
  private readonly liftCarry = new Vector3();
  private readonly updaters: Array<(dt: number) => void> = [];
  private readonly lazy: Lazy[] = [];
  /**
   * Uploads an object's geometry and textures to the GPU, set by whoever owns
   * the renderer, so a freshly built section does not stall its first frame.
   */
  warm: ((object: Object3D) => void) | null = null;
  /** A lazy build in progress, advanced one step per frame. */
  private building: { entry: Lazy; steps: Generator<void, unknown> } | null = null;
  /** Where the walkway the player walks in leads (`keepUp`): built ahead of them, and not taken down. */
  private ahead: number | null = null;
  /** Builds set aside half done for something nearer, to go on with afterwards. */
  private paused: Array<{ entry: Lazy; steps: Generator<void, unknown> }> = [];
  /** Lazy stretches that are built, and the one whose build step is running. */
  private readonly built: Lazy[] = [];
  private recording: Lazy | null = null;
  /** World x extent of each top-level group, for hiding what is far away. */
  private readonly extents = new Map<Object3D, [number, number]>();
  private shownAt = Number.NaN;
  private shownCount = 0;
  private lastStreetHall: HallInfo | null | undefined = undefined;
  private lastStreetCities = -1;
  private lastStreetChildren = -1;
  private readonly underGroups = new Set<Object3D>();
  private stationOrder: StationInfo[] | null = null;
  /** Whether `keepUp` already ran a lazy build step this frame, so `update` does not pile another on top. */
  private builtThisFrame = false;

  private constructor(readonly net: Network) {
    this.stationX = net.x;
    this.osmSites = net.stations.flatMap((def, i) => (isOutdoor(net, i) && !def.city ? [{ line: net.lines[def.line].id, name: def.name, x: net.x[i], roof: def.canopy ?? {} }] : []));
    // Where the lines with an overhead line run: round their stations, turnbacks included, and along their tunnels,
    // a portal's on both sides of it.
    const overhead = (line: number) => !!net.lines[line].overhead;
    const x = net.x;
    const tail = CAVE_HALF_L + TAIL_TUBE + CAVERN_LEN;
    this.overheadSpans = [
      ...net.stations.flatMap((s, i) => (overhead(s.line) ? [[x[i] - tail, x[i] + tail] as [number, number]] : [])),
      ...net.layout.links.filter((l) => l.routes.every((r) => overhead(net.routes[r].line))).flatMap((l): Array<[number, number]> => {
        if (!l.portal) return [[x[l.a], x[l.b]]];
        const { anchor, far, dir } = l.portal;
        const half = (at: number, toward: number): [number, number] => [Math.min(at, at + toward * l.gap / 2), Math.max(at, at + toward * l.gap / 2)];
        return [half(x[anchor], dir), half(x[far], -dir)];
      }),
    ];
  }

  /** Where the commuter trains run, along x: their tracks get an overhead line and no third rail (`Section.overhead`). */
  private readonly overheadSpans: Array<[number, number]>;

  /** Whether a section built from `x0` to `x1` carries an overhead line. */
  private overheadAt(x0: number, x1: number): boolean {
    const mid = (x0 + x1) / 2;
    return this.overheadSpans.some(([a, b]) => mid >= a && mid <= b);
  }

  /** The stations whose real buildings reach into `x0`..`x1`, or into `x0 + dx`..`x1 + dx` for a stretch built there and moved `dx` along x. */
  private osmSitesAt(x0: number, x1: number, dx = 0) {
    return this.osmSites.filter((s) => s.x + OSM_HALF_X > x0 + dx && s.x - OSM_HALF_X < x1 + dx);
  }

  /** The real buildings reaching into a stretch (see `osmSitesAt`), where it is built: those not here yet are left out. */
  private osmAt(x0: number, x1: number, dx = 0): OsmPatch[] {
    return this.osmSitesAt(x0, x1, dx).flatMap((s) => this.osm.patch(s.line, s.name, s.x - dx, s.roof) ?? []);
  }

  /** For a lazy build of a stretch: are the real buildings reaching into it here? The first ask fetches them. */
  private osmReady(x0: number, x1: number, dx = 0): (() => boolean) | undefined {
    const sites = this.osmSitesAt(x0, x1, dx);
    return sites.length ? () => sites.map((s) => this.osm.ready(s.line) && (s.line === 'tram' || this.osm.streetReady(s.line, s.name))).every(Boolean) : undefined;
  }

  /** Builds the blue trunk at once. */
  static create(physics: Physics, net: Network): World {
    const world = new World(net);
    drain(world.build(physics));
    return world;
  }

  /**
   * Lays out the network a slice at a time, handing control back to the
   * browser between slices so a loading screen can show `progress` (0 to 1).
   */
  static async load(physics: Physics, net: Network, progress: (fraction: number) => void, sliceMs = LOADING_SLICE_MS): Promise<World> {
    const world = new World(net);
    const steps = world.build(physics, false);
    let sliceStart = performance.now();
    for (;;) {
      const r = steps.next();
      if (r.done) break;
      if (typeof r.value === 'number') progress(r.value);
      if (performance.now() - sliceStart > sliceMs) {
        await nextFrame();
        sliceStart = performance.now();
      }
    }
    progress(1);
    return world;
  }

  /** Portal tunnels by the far station, where their copies are built. */
  get portals(): Link[] {
    return this.net.layout.links.filter((l) => l.portal);
  }

  /**
   * The junction a tunnel starts from, when it is one of the tunnels a portal
   * copies: its anchor station. Such tunnels share one seed and no side
   * rooms, so every copy of them matches.
   */
  private junctionOf(link: Link): number | null {
    if (link.portal) return link.portal.anchor;
    for (const p of this.portals) {
      const { anchor, dir } = p.portal!;
      if ((dir > 0 ? link.a : link.b) === anchor && link.gap === p.gap) return anchor;
    }
    return null;
  }

  /**
   * The station ends (`i:dir`) the open air comes closer to than their stairs would reach. An underground station's
   * escalator shaft, the hall at its top and the stairwell up to the street run out beyond its end wall: never toward
   * open air that starts closer than that, where the tunnel mouth and the hill above it would cut through them, or they
   * would stand over the open tracks.
   */
  private openBeyond(): Set<string> {
    const net = this.net;
    const xs = this.stationX;
    const openBeyond = new Set<string>();
    for (const link of net.layout.links) {
      if (link.portal) continue;
      const { a, b } = link;
      const x0 = xs[a] + CAVE_HALF_L;
      const x1 = xs[b] - CAVE_HALF_L;
      const reach = (i: number) => net.stations[i].openReach ?? 160;
      const stretches = this.stretches(x0, x1, isOutdoor(net, a), isOutdoor(net, b), this.junctionOf(link) !== null, reach(a), reach(b));
      const clear = (i: number, dir: 1 | -1) => hallReach(net, i, dir) + ESCALATOR_CLEARANCE;
      if (stretches.some((st) => st.open && st.from < x0 + clear(a, 1))) openBeyond.add(`${a}:1`);
      if (stretches.some((st) => st.open && st.to > x1 - clear(b, -1))) openBeyond.add(`${b}:-1`);
    }
    return openBeyond;
  }

  /** Every station's halls that do not fit where the network lays it (none, or the network does not load). */
  static hallsThatDoNotFit(net: Network, openBeyond = new World(net).openBeyond()): string[] {
    return net.stations.flatMap((_, i) => hallProblems(net, i, openBeyond));
  }

  /** Lays out the network; the synchronous helper also builds the blue trunk. */
  private *build(physics: Physics, trunk = true): Generator<number | void, void> {
    this.streets = new StreetLayers(physics);
    const net = this.net;
    const xs = this.stationX;
    const blueTrunk = (i: number) => net.stations[i].line === 0 && !net.stations[i].branch;
    const eager = (i: number) => trunk && blueTrunk(i);
    // The eager helper weighs its geometry; streaming startup reports layout milestones instead.
    const WEIGHT = { station: 8, wing: 1, tunnel: 3, turnback: 1 };
    const eagerStations = net.stations.map((_, i) => i).filter(eager);
    const eagerLinks = net.layout.links.filter((l) => eager(l.a) && eager(l.b));
    const total = eagerStations.length * (WEIGHT.station + WEIGHT.wing)
      + eagerLinks.length * WEIGHT.tunnel + eagerStations.filter((i) => lineEnd(net, i) !== 0).length * WEIGHT.turnback;
    let done = 0;
    const part = (weight: number) => (done += weight) / total;

    const openBeyond = this.openBeyond();
    // Every station's halls are checked before any is built, so a mistake in the data names all it breaks at once.
    const problems = World.hallsThatDoNotFit(net, openBeyond);
    if (problems.length) throw new Error(`Halls that do not fit: ${problems.join('; ')}`);
    // Halls under the tracks out beyond a station's end, under the open track on from it: the track there leaves room
    // for the square their stairs come up on, and no viaduct pier stands in them.
    for (const [i, def] of net.stations.entries()) {
      if (!isOutdoor(net, i) || def.lines.length > 1 || def.city) continue;
      for (const [k, h] of (def.halls ?? []).entries()) {
        if (!h.down) continue;
        const u = underHall(h, k);
        const [h0, h1] = [u.hx, u.hx + u.dir * HALL_LEN].sort((p, q) => p - q);
        if (h0 >= -CAVE_HALF_L && h1 <= CAVE_HALF_L) continue;
        for (const side of u.sides) {
          this.underOut.push({
            square: { ...side.square, x0: xs[i] + side.square.x0, x1: xs[i] + side.square.x1 },
            hall: { x0: xs[i] + h0 - 1, x1: xs[i] + h1 + 1, z0: -HALL_HALF_W - 1, z1: HALL_HALF_W + 1 },
          });
        }
      }
    }
    for (const [i, def] of net.stations.entries()) {
      const end = lineEnd(net, i);
      const kind = end !== 0 ? 'cavern' : def.service ?? 'staff';
      const clue = def.line === 0 ? CLUES[def.name as keyof typeof CLUES] : undefined;
      const ends = hallEnds(net, i, openBeyond);
      // The staff door: at the end trains turn back beyond, or else the one without the main hall. Where a hall stands
      // there too, it goes beside the escalators; a plain staff room with nothing the game needs is left out instead.
      const main = def.halls ? hallDir(def.halls[0]) : ends[0];
      const wingDir = kind === 'cavern' ? end as 1 | -1 : -main as 1 | -1;
      const side = ends.includes(wingDir);
      const add = (station: StationInfo, wing: ServiceWing) => {
        this.stations.push(station);
        this.zones.push(...station.zones, ...wing.zones);
        this.interactables.push(...station.interactables, ...wing.interactables);
      };
      // A shared station has no staff door, so no service wing behind it; nor does one in the open.
      const shared = def.lines.length > 1 || isOutdoor(net, i) || (side && !needsWing(net, i));
      const service: ServiceDoor | null = shared ? null : { dir: wingDir, side };
      if (isOutdoor(net, i)) this.openRanges.push([xs[i] - CAVE_HALF_L, xs[i] + CAVE_HALF_L]);
      const noWing: ServiceWing = { group: new Group(), zones: [], interactables: [] };
      if (eager(i)) {
        const { group, extra, info } = yield* stationSteps(physics, net, i, xs[i], ends, service);
        this.group.add(group);
        for (const g of extra) this.group.add(g);
        yield part(WEIGHT.station);
        const wing = shared ? noWing : buildServiceWing(physics, i, xs[i], -wingDir as 1 | -1, kind, false, clue, side);
        this.group.add(wing.group);
        if (wing.update) this.updaters.push(wing.update);
        add(info, wing);
        this.streetCities(info);
        yield part(WEIGHT.wing);
        continue;
      }
      const { info } = withoutSigns(() => buildStation(physics, net, i, xs[i], ends, service, true));
      // Keep the blue trunk's small service rooms and their stateful interactions alive, as before. Stations and
      // tunnels stream, but a shelter's crank and mystery notes must keep referring to the same room.
      const keepWing = blueTrunk(i);
      const wing = shared ? noWing : keepWing
        ? buildServiceWing(physics, i, xs[i], -wingDir as 1 | -1, kind, false, clue, side)
        : withoutSigns(() => buildServiceWing(physics, i, xs[i], -wingDir as 1 | -1, kind, true, clue, side));
      if (keepWing) {
        this.group.add(wing.group);
        if (wing.update) this.updaters.push(wing.update);
      }
      add(info, wing);
      this.streetCities(info);
      // What the dry pass handed the station, to go back to when the built one is taken down, so its meshes can go.
      const dry: StationInfo = { ...info, halls: info.halls.map((h) => ({ ...h, exit: { ...h.exit } })), inclines: [] };
      const open = isOutdoor(net, i) && !def.city;
      this.later(xs[i] - CAVE_HALF_L - 60, xs[i] + CAVE_HALF_L + 60, function* (this: World) {
        const osm = open ? this.osm.patch(net.lines[def.line].id, def.name, xs[i], def.canopy ?? {}) : null;
        const built = yield* stationSteps(NO_PHYSICS, net, i, xs[i], ends, service, false, osm);
        adopt(info, built.info);
        yield* this.add(built.group);
        for (const g of built.extra) yield* this.add(g);
        if (shared || keepWing) return;
        yield* this.add(buildServiceWing(NO_PHYSICS, i, xs[i], -wingDir as 1 | -1, kind, false, clue, side).group);
      }.bind(this), () => adopt(info, dry), open ? this.osmReady(xs[i], xs[i]) : undefined);
      yield trunk ? undefined : 0.7 * (i + 1) / net.stations.length;
    }

    // Each walkway joins its two stations' ends.
    for (const s of this.stations) {
      for (const w of s.walkways) {
        const back = this.stations[w.to]?.walkways.find((o) => o.to === s.index);
        if (back && s.index < w.to) this.walkways.push(new Walkway(w.end, back.end));
      }
    }

    // Tunnels between neighbours, built once where routes share them.
    const tunnelAmbient = rgb(0x121214);
    const kymlingeX = ghostX(net);
    this.kymlingeX = kymlingeX;
    // Turnbacks, tunnels, bridges and surface corridors for Tvärbanan.
    for (const [linkIndex, link] of net.layout.links.entries()) {
      const { a, b } = link;
      if (!trunk) yield 0.7 + 0.2 * linkIndex / net.layout.links.length;
      if (isTramStation(net, a) && isTramStation(net, b)) {
        this.tramLink(physics, link, tunnelAmbient, 100 + b * 7);
        yield;
        continue;
      }
      const junction = this.junctionOf(link);
      // Tunnels at a junction share a seed per junction (the blue line's being the first).
      const rank = junction === null ? -1 : [...new Set(this.portals.map((p) => p.portal!.anchor))].indexOf(junction);
      const seed = rank >= 0 ? 900 + rank * 17 : 100 + b * 7;
      const tunnel = (from: number, to: number, part: number, withPhysics: boolean, place: TubePlace = { lane: link.lane }) => function* (this: World, dry: boolean): Generator<void, Group> {
        const s = new Section(`tunnel-${a}-${b}-${part}`, tunnelAmbient, dry);
        s.overhead = this.overheadAt(from, to);
        // Colliders come from the pass with real physics; so do the zones and doors that go with them.
        const extras = yield* tubeSteps(s, withPhysics ? physics : NO_PHYSICS, from, to, seed + part, to - from > 300 && junction === null, place);
        if (withPhysics) {
          this.zones.push(...extras.zones);
          this.interactables.push(...extras.interactables);
        }
        // Graffiti is sprayed in the usual pair of tubes only.
        if (!dry && !place.lane && !place.sides) {
          yield;
          buildGraffiti(s, from, to, rank >= 0 ? 9 + rank : b + part * 31);
        }
        return yield* s.finishSteps();
      }.bind(this);
      if (link.portal) {
        this.portalCopy(physics, link, tunnelAmbient, (from, to, place) => tunnel(from, to, 0, false, place));
        yield;
        continue;
      }
      const x0 = xs[a] + CAVE_HALF_L;
      const x1 = xs[b] - CAVE_HALF_L;
      // A route that ends where its line goes on turns on a siding in the tunnel beyond (see `buildSiding`).
      const siding = this.sidingIn(link);
      const reach = (i: number) => net.stations[i].openReach ?? 160;
      const stretches = this.stretches(x0, x1, isOutdoor(net, a), isOutdoor(net, b), junction !== null, reach(a), reach(b));
      // By the water in the city, between two stations both lines share, the open air is one wide bridge under all four tracks.
      const city = !!(net.stations[a].city || net.stations[b].city);
      const wide = net.stations[a].lines.length > 1 && net.stations[b].lines.length > 1;
      if (siding) this.siding(physics, siding[0], siding[1], eager(a) && eager(b), tunnelAmbient, 300 + a * 13, stretches.some((st) => st.open && st.from <= siding[0] && st.to >= siding[1]));
      // Where the line runs in the open, a fenced track bed with a tunnel mouth where it meets the tubes.
      for (const [k, st] of stretches.entries()) {
        if (!st.open) continue;
        const mouths: Array<[number, 1 | -1]> = [];
        if (k > 0) mouths.push([st.from, 1]);
        if (k < stretches.length - 1) mouths.push([st.to, -1]);
        // The second line's tracks on a wide bridge or four-track corridor: only the rails, the rest is the first line's.
        if (link.lane) this.laneTracks(st.from, st.to, link.lane);
        else this.openStretch(physics, st.from, st.to, mouths, seed + k, 0, city ? { wide } : null, this.viaductRamp(a, b, x0, x1, stretches), wide);
        yield;
      }
      // Where the track to another line leaves this tunnel, a cavern with its switch.
      const connector = this.connectorIn(link, stretches);
      if (connector) yield* this.connector(physics, connector, eager(a) && eager(b), tunnelAmbient, 400 + a * 13);
      const cuts: Array<[number, number]> = [
        ...(kymlingeX > x0 && kymlingeX < x1 ? [[kymlingeX - CAVE_HALF_L, kymlingeX + CAVE_HALF_L] as [number, number]] : []),
        ...(siding ? [siding] : []),
        ...(connector ? [[connector.x0, connector.x1] as [number, number]] : []),
      ];
      const parts: Array<[number, number]> = stretches.filter((st) => !st.open).flatMap((st) => without([st.from, st.to], cuts));
      for (const [index, [from, to]] of parts.entries()) {
        if (eager(a) && eager(b)) {
          this.group.add(yield* tunnel(from, to, index, true)(false));
          yield part(WEIGHT.tunnel);
        } else {
          drain(tunnel(from, to, index, true)(true));
          const make = tunnel(from, to, index, false);
          this.later(from, to, function* (this: World) { yield* this.add(yield* make(false)); }.bind(this));
          yield;
        }
      }
    }

    // A two-level station (`STACK`): through it track 1 runs under track 2, in tubes of its own out to where its
    // trains cross over at a portal, closed a little way past it; the tubes they leave there are closed at the cave,
    // which is only the upper level's now.
    for (const i of net.stations.keys()) {
      if (!net.stations[i].stacked || net.stations[i].lines.length < 2 || isOutdoor(net, i)) continue;
      const lower = (p: Physics) => shifted(p, 0, 0, -STACK.drop);
      for (const dir of [-1, 1] as const) {
        const edge = xs[i] + dir * CAVE_HALF_L;
        const far = edge + dir * (STACK.portal + STACK.copy);
        const [t0, t1] = [Math.min(edge, far), Math.max(edge, far)];
        for (const lane of [0, LANE]) {
          const zc = TRACK_Z + lane;
          const make = function* (dry: boolean): Generator<void, Group> {
            const s = new Section(`stack-${i}-${dir}-${lane}`, tunnelAmbient, dry);
            const p = dry ? lower(physics) : NO_PHYSICS;
            yield* tubeSteps(s, p, t0, t1, 700 + lane, false, { lane, sides: [1] });
            closeTube(s, p, far - dir * 0.5, zc);
            // The tube left behind, closed where the cave was (raised back to its level, the group being lowered).
            closeTube(s, p, edge + dir * 0.5, -zc, STACK.drop);
            const group = yield* s.finishSteps();
            group.position.y = -STACK.drop;
            return group;
          };
          drain(make(true));
          this.later(t0, t1, function* (this: World) { yield* this.add(yield* make(false)); }.bind(this));
        }
      }
      yield;
    }

    // Turnback caverns beyond the ends of each line (or, in the open, tracks on to buffer stops).
    for (const i of net.stations.keys()) {
      const dir = lineEnd(net, i);
      if (dir === 0) continue;
      const wall = xs[i] + dir * CAVE_HALF_L;
      if (isTramStation(net, i)) {
        const far = wall + dir * (TAIL_TUBE + CAVERN_LEN);
        const [t0, t1] = [Math.min(wall, far), Math.max(wall, far)];
        const bed = net.stations[i].tramStop?.bed ?? 'ballast';
        const bromma = net.stations[i].name === 'Bromma flygplats';
        const make = function* (dry: boolean, osm: OsmPatch[] = []): Generator<void, Group> {
          const s = new Section(`tram-turnback-${i}`, OPEN_AMBIENT, dry, true);
          s.overhead = true;
          buildTramTurnback(s, dry ? physics : NO_PHYSICS, wall, dir, TAIL_TUBE + CAVERN_LEN, (x) => tramTrackAbsZ(net, x), bed, osm, 200 + i * 11, bromma);
          yield;
          return yield* s.finishSteps();
        };
        drain(make(true));
        this.openRanges.push([t0, t1]);
        this.later(t0, t1, function* (this: World) { yield* this.add(yield* make(false, this.osmAt(t0, t1))); }.bind(this), undefined, this.osmReady(t0, t1));
        yield;
        continue;
      }
      if (isOutdoor(net, i)) {
        const far = wall + dir * (TAIL_TUBE + CAVERN_LEN);
        const [t0, t1] = [Math.min(wall, far), Math.max(wall, far)];
        const clear = this.underIn(t0, t1);
        const twin = net.stations[i].lines.length > 1;
        const fenceZ = twin ? CAVE_HALF_W + LANE : OPEN.fenceZ;
        const tracks = twin ? [-TRACK_Z - LANE, -TRACK_Z, TRACK_Z, TRACK_Z + LANE] : [-TRACK_Z, TRACK_Z];
        const make = function* (dry: boolean, osm: OsmPatch[] = []): Generator<void, Group> {
          const s = new Section(`turnback-${i}`, OPEN_AMBIENT, dry, true);
          s.overhead = !!net.lines[net.stations[i].line].overhead;
          // Beyond a station up on a viaduct the tracks run on to their buffers in mid-air.
          buildOpenTurnback(s, dry ? physics : NO_PHYSICS, wall, dir, TAIL_TUBE + CAVERN_LEN, 200 + i * 11, osm, viaductAt(net, i) ? () => -VIADUCT.drop : FLAT, clear.map((u) => u.square), clear.map((u) => u.hall), fenceZ, tracks);
          yield;
          return yield* s.finishSteps();
        };
        drain(make(true));
        this.openRanges.push([t0, t1]);
        this.later(t0, t1, function* (this: World) { yield* this.add(yield* make(false, this.osmAt(t0, t1))); }.bind(this), undefined, this.osmReady(t0, t1));
        yield;
        continue;
      }
      // Colliders come from the dry pass, or from the one build of a turnback built at once.
      const make = (dry: boolean) => {
        const s = new Section(`turnback-${i}`, tunnelAmbient, dry);
        s.overhead = !!net.lines[net.stations[i].line].overhead;
        buildTurnback(s, dry || eager(i) ? physics : NO_PHYSICS, wall, dir, TAIL_TUBE, CAVERN_LEN, 200 + i * 11, { door: SERVICE_DOOR });
        return s.finish();
      };
      if (eager(i)) {
        this.group.add(make(false));
        yield part(WEIGHT.turnback);
      } else {
        make(true);
        const far = wall + dir * (TAIL_TUBE + CAVERN_LEN);
        this.later(Math.min(wall, far), Math.max(wall, far), function* (this: World) { yield* this.add(make(false)); }.bind(this));
        yield;
      }
    }

    // Kymlinge, in the tunnel between Hallonbergen and Kista.
    this.kymlinge = withoutSigns(() => buildKymlinge(physics, kymlingeX, true));
    this.zones.push(...this.kymlinge.zones);
    this.interactables.push(...this.kymlinge.interactables);
    let flicker: ((time: number) => void) | null = null;
    this.later(kymlingeX - CAVE_HALF_L, kymlingeX + CAVE_HALF_L, function* (this: World) {
      const k = yield* kymlingeSteps(NO_PHYSICS, kymlingeX);
      yield* this.add(k.group);
      flicker = k.update;
    }.bind(this), () => { flicker = null; });
    this.kymlinge.update = (time) => flicker?.(time);
  }

  /**
   * Which parts of the way between two stations' caves, from `x0` (at the
   * first station) to `x1`, lie in the open: near a station above ground, all
   * of it between two, and where one is below ground a tunnel mouth well
   * short of it. At a junction the middle is always covered, so its portal
   * lies deep in a tunnel (see `routes.ts`).
   */
  private stretches(x0: number, x1: number, aOpen: boolean, bOpen: boolean, junction: boolean, aReach = 160, bReach = 160): Array<{ from: number; to: number; open: boolean }> {
    const COVER = 180;
    const mid = (x0 + x1) / 2;
    const cuts: Array<{ from: number; to: number; open: boolean }> = [];
    if (junction) {
      cuts.push({ from: x0, to: mid - COVER, open: aOpen }, { from: mid - COVER, to: mid + COVER, open: false }, { from: mid + COVER, to: x1, open: bOpen });
    } else if (aOpen && bOpen) cuts.push({ from: x0, to: x1, open: true });
    else if (aOpen) {
      // A tunnel mouth where the open air ends, and never right at the next station's wall.
      const mouth = Math.min(x0 + aReach, x1 - 20, aReach > 160 ? Infinity : (x0 + x1) / 2);
      cuts.push({ from: x0, to: mouth, open: true }, { from: mouth, to: x1, open: false });
    } else if (bOpen) {
      const mouth = Math.max(x1 - bReach, x0 + 20, bReach > 160 ? -Infinity : (x0 + x1) / 2);
      cuts.push({ from: x0, to: mouth, open: false }, { from: mouth, to: x1, open: true });
    }
    else cuts.push({ from: x0, to: x1, open: false });
    // Neighbours of the same kind become one.
    const out: typeof cuts = [];
    for (const c of cuts) {
      if (c.to - c.from < 0.5) continue;
      const last = out[out.length - 1];
      if (last && last.open === c.open) last.to = c.to;
      else out.push({ ...c });
    }
    return out;
  }

  /**
   * An open-air stretch of track, with tunnel mouths at `mouths` (x, and the
   * way out into the open), built at `x0`..`x1` and moved `dx` along x. In the
   * `city` it is a bridge over the water with the skyline around, `wide`
   * enough for both lines' tracks where they share the way.
   */
  /**
   * Where a station up on a viaduct (`VIADUCT`) opens onto the way to its neighbour from `x0` (at station `a`) to `x1`
   * (at `b`): the ground rises from the viaduct's foot back to its usual level within `VIADUCT.ramp` meters, or by the
   * tunnel mouth that ends the open air, if one comes sooner.
   */
  private viaductRamp(a: number, b: number, x0: number, x1: number, stretches: ReadonlyArray<{ from: number; to: number; open: boolean }>): Ground {
    const on = (i: number) => viaductAt(this.net, i);
    const first = stretches[0];
    const last = stretches[stretches.length - 1];
    const reachA = on(a) && first?.open && first.from === x0 ? Math.min(VIADUCT.ramp, first.to - x0) : 0;
    const reachB = on(b) && last?.open && last.to === x1 ? Math.min(VIADUCT.ramp, x1 - last.from) : 0;
    if (!reachA && !reachB) return FLAT;
    // Level on past a hall under the tracks beyond the station's end, and its square, before it rises.
    const mid = (x0 + x1) / 2;
    const out = this.underIn(x0, x1).map((u) => [Math.min(u.hall.x0, u.square.x0), Math.max(u.hall.x1, u.square.x1)]);
    const flatA = Math.max(0, ...out.filter(([p, q]) => p + q < 2 * mid).map(([, q]) => q - x0));
    const flatB = Math.max(0, ...out.filter(([p, q]) => p + q >= 2 * mid).map(([p]) => x1 - p));
    const fall = (d: number, reach: number, flat: number) => (reach > 0 ? -VIADUCT.drop * Math.max(0, Math.min(1, 1 - (d - flat) / Math.max(1, reach - flat))) : 0);
    return (x) => Math.min(fall(x - x0, reachA, flatA), fall(x1 - x, reachB, flatB));
  }

  private openStretch(physics: Physics, x0: number, x1: number, mouths: Array<[number, 1 | -1]>, seed: number, dx = 0, city: { wide: boolean } | null = null, ground: Ground = FLAT, wide = false): void {
    const four = !!(city?.wide || wide);
    const tracks = four ? [-TRACK_Z - LANE, -TRACK_Z, TRACK_Z, TRACK_Z + LANE] : [-TRACK_Z, TRACK_Z];
    const halfW = city?.wide ? CAVE_HALF_W + LANE + 0.5 : four ? CAVE_HALF_W + LANE : OPEN.fenceZ;
    // Built in stages with a bake per layer, so a stretch built on the way costs a frame per stage, not all at once.
    const net = this.net;
    const clear = this.underIn(x0, x1);
    const overhead = this.overheadAt(x0, x1);
    const make = function* (dry: boolean, osm: OsmPatch[] = []): Generator<void, Group> {
      const s = new Section(`open-${Math.round(x0)}`, OPEN_AMBIENT, dry, true);
      s.overhead = overhead;
      const p = dry ? shifted(physics, dx) : NO_PHYSICS;
      if (city) {
        buildBridge(s, p, x0, x1, halfW, city.wide ? [-TRACK_Z, TRACK_Z] : tracks);
        yield;
        buildCity(s, x0, x1, halfW, cityAnchors(net));
      } else yield* openTrackSteps(s, p, x0, x1, seed, osm, ground, clear.map((u) => u.square), clear.map((u) => u.hall), halfW);
      yield;
      for (const [x, dir] of mouths) buildTunnelMouth(s, p, x, dir, tracks, halfW + 1, !!city);
      yield;
      const group = yield* s.finishSteps();
      group.position.x = dx;
      return group;
    };
    drain(make(true));
    this.openRanges.push([x0 + dx, x1 + dx]);
    this.later(x0 + dx, x1 + dx, function* (this: World) { yield* this.add(yield* make(false, city ? [] : this.osmAt(x0, x1, dx))); }.bind(this), undefined, city ? undefined : this.osmReady(x0, x1, dx));
  }

  /** Builds a Tvärbanan stretch (surface, bridge over water/roads, or single-bore tunnel) between two stops. */
  private tramLink(physics: Physics, link: Link, tunnelAmbient: ReturnType<typeof rgb>, seed: number): void {
    const net = this.net;
    const absZ = (x: number) => tramTrackAbsZ(net, x);
    let x0: number, x1: number, dx = 0;
    if (link.portal) {
      const base = this.portalBase(link);
      x0 = base.x0;
      x1 = base.x1;
      dx = link.portal.shift;
    } else {
      x0 = this.stationX[link.a] + CAVE_HALF_L;
      x1 = this.stationX[link.b] - CAVE_HALF_L;
    }
    const spec = tramStretchDef(net.stations[link.a].name, net.stations[link.b].name);
    const len = x1 - x0;
    if (len <= 0.5) return;
    // Split `[x0, x1]` into ordered non-overlapping sub-segments: tunnel, bridge, and open surface.
    const cuts = new Set<number>([0, 1]);
    if (spec.tunnel) { cuts.add(spec.tunnel.f0); cuts.add(spec.tunnel.f1); }
    if (spec.bridge) { cuts.add(spec.bridge.f0 ?? 0); cuts.add(spec.bridge.f1 ?? 1); }
    const sorted = [...cuts].filter((f) => f >= 0 && f <= 1).sort((p, q) => p - q);
    for (let k = 0; k < sorted.length - 1; k++) {
      const fa = sorted[k], fb = sorted[k + 1];
      if (fb - fa < 0.01) continue;
      const mid = (fa + fb) / 2;
      const sa = x0 + fa * len, sb = x0 + fb * len;
      const inTunnel = !!spec.tunnel && mid >= spec.tunnel.f0 && mid <= spec.tunnel.f1;
      const inBridge = !inTunnel && !!spec.bridge && mid >= (spec.bridge.f0 ?? 0) && mid <= (spec.bridge.f1 ?? 1);
      if (inTunnel) {
        const mouths: Array<[number, 1 | -1]> = [];
        if (fa > 0.01) mouths.push([sa, -1]);
        if (fb < 0.99) mouths.push([sb, 1]);
        const make = function* (dry: boolean): Generator<void, Group> {
          const s = new Section(`tram-bore-${link.a}-${link.b}-${k}`, tunnelAmbient, dry);
          s.overhead = true;
          buildTramBore(s, dry ? shifted(physics, dx) : NO_PHYSICS, sa, sb, (x) => absZ(x + dx), mouths);
          const g = yield* s.finishSteps();
          g.position.x = dx;
          return g;
        };
        drain(make(true));
        this.later(sa + dx, sb + dx, function* (this: World) { yield* this.add(yield* make(false)); }.bind(this));
      } else if (inBridge && spec.bridge) {
        const br = spec.bridge;
        const make = function* (dry: boolean): Generator<void, Group> {
          const s = new Section(`tram-bridge-${link.a}-${link.b}-${k}`, OPEN_AMBIENT, dry, true);
          s.overhead = true;
          buildTramBridge(s, dry ? shifted(physics, dx) : NO_PHYSICS, sa, sb, (x) => absZ(x + dx), br.style, br.drop, br.water, spec.brommaBooms);
          const g = yield* s.finishSteps();
          g.position.x = dx;
          return g;
        };
        drain(make(true));
        this.openRanges.push([sa + dx, sb + dx]);
        this.later(sa + dx, sb + dx, function* (this: World) { yield* this.add(yield* make(false)); }.bind(this));
      } else {
        const make = function* (dry: boolean, osm: OsmPatch[] = []): Generator<void, Group> {
          const s = new Section(`tram-open-${link.a}-${link.b}-${k}`, OPEN_AMBIENT, dry, true);
          s.overhead = true;
          buildTramOpenStretch(s, dry ? shifted(physics, dx) : NO_PHYSICS, sa, sb, (x) => absZ(x + dx), spec.bed, osm, seed + k, { brommaBooms: spec.brommaBooms, spanWires: spec.spanWires });
          const g = yield* s.finishSteps();
          g.position.x = dx;
          return g;
        };
        drain(make(true));
        this.openRanges.push([sa + dx, sb + dx]);
        this.later(sa + dx, sb + dx, function* (this: World) { yield* this.add(yield* make(false, this.osmAt(sa, sb, dx))); }.bind(this), undefined, this.osmReady(sa, sb, dx));
      }
    }
  }

  /** The halls under the tracks beyond stations' ends (`underOut`) that reach into `x0`..`x1`. */
  private underIn(x0: number, x1: number): Array<{ square: Clearing; hall: Clearing }> {
    return this.underOut.filter((u) => Math.max(u.square.x1, u.hall.x1) > x0 && Math.min(u.square.x0, u.hall.x0) < x1);
  }

  /** The second line's rails where both lines cross the open air on one wide bridge. */
  private laneTracks(x0: number, x1: number, lane: number): void {
    const make = (dry: boolean) => {
      const s = new Section(`lane-${Math.round(x0)}`, OPEN_AMBIENT, dry, true);
      s.overhead = this.overheadAt(x0, x1);
      for (const side of [-1, 1]) addTrack(s, x0, x1, side * (TRACK_Z + lane), true);
      return s.finish();
    };
    this.later(x0, x1, function* (this: World) { yield* this.add(make(false)); }.bind(this));
  }

  /**
   * How much of the open sky someone at `p` sees, 0 to 1: all of it in the
   * open, fading out over the first stretch of a tunnel, none underground or
   * indoors.
   */
  outdoorAt(p: Vector3): number {
    if (p.y > PLATFORM_Y + ESC_HEADROOM + 2) return 0;
    let best = 0;
    for (const [x0, x1] of this.openRanges) {
      const d = Math.max(0, x0 - p.x, p.x - x1);
      if (d < OPEN_FADE) best = Math.max(best, 1 - d / OPEN_FADE);
    }
    return best;
  }

  /** The hall of `station` nearest `x`: its main one, or another at either end of the platform (null on Tvärbanan). */
  hallNear(station: number, x: number): HallInfo | null {
    const halls = this.stations[station].halls;
    if (!halls.length) return null;
    return halls.reduce((best, h) => (Math.abs(x - h.bounds.x0) < Math.abs(x - best.bounds.x0) ? h : best));
  }

  /** How much sky someone at `p` sees on the street over `station`: all of it up there, less down in the cut. */
  streetOpen(station: number, p: Vector3): number {
    const h = this.hallNear(station, p.x);
    if (!h) return 1;
    const e = h.exit;
    // Out of a door in the open, the street is open all over.
    if (e.cut === 0) return 1;
    return Math.min(1, Math.max(0.4, 0.4 + (0.6 * (p.y - e.sillY)) / (e.top - e.sillY)));
  }

  /**
   * Shows the halls under the tracks at stations in the open only where someone at `p` could see into them: down in
   * the ground, near the top of the flight down, or up beside the tracks where their stairs come up. Out past a
   * platform's end one lies in plain view along the tracks, and nothing hides what is under the ground.
   */
  underSight(p: Vector3): void {
    if (!this.underGroups.size) return;
    // Down in the ground, not on the trackbed.
    const below = p.y < -2;
    const beside = Math.abs(p.z) > OPEN.fenceZ;
    for (const child of this.underGroups) {
      const under = child.userData.under as { top: number };
      child.visible = !!child.userData.shown && (below || beside || Math.abs(p.x - under.top) < UNDER_NEAR);
    }
  }

  /** Shows the street over `station` (null for none) nearest `x` and hides the rest: only the one you are at is ever in view. */
  showStreet(station: number | null, x: number): void {
    const near = station === null ? null : this.hallNear(station, x);
    if (near === this.lastStreetHall && this.streetCity.size === this.lastStreetCities && this.group.children.length === this.lastStreetChildren) return;
    this.lastStreetHall = near;
    this.lastStreetCities = this.streetCity.size;
    this.lastStreetChildren = this.group.children.length;
    for (const s of this.stations) {
      for (let k = 0; k < s.halls.length; k++) {
        const hall = s.halls[k];
        const group = hall.exit.street?.group;
        if (group) group.visible = hall === near;
        const city = this.streetCity.get(`${s.index}:${k}`);
        if (city) city.visible = hall === near;
      }
    }
  }

  /**
   * The real city round each of a station's streets that OpenStreetMap has: built when the player comes near, its
   * walls' colliders laid then and taken away again with it, and shown with the street (`showStreet`).
   */
  private streetCities(info: StationInfo): void {
    const def = this.net.stations[info.index];
    if (def.city) return;
    const outdoor = isOutdoor(this.net, info.index);
    for (const [k, hall] of info.halls.entries()) {
      const street = hall.exit.street;
      const key = streetKey(this.net.lines[def.line].id, def.name, outdoor ? null : hall.dir);
      if (!street || !hasStreetFile(key)) continue;
      const at = { hx: hall.x(0), hallY: hall.bounds.y, e: hall.dir, door: hall.exit.cut === 0, osm: true };
      // A second hall the same way comes up at the next entrance in (Slussen's Ryssgården, Hötorget's third).
      const mid = (h: HallInfo) => (h.bounds.x0 + h.bounds.x1) / 2;
      const rank = info.halls.filter((h) => h.dir === hall.dir && h.dir * (mid(h) - mid(hall)) > 0).length;
      const name = `${info.index}:${k}`;
      let release: (() => void) | null = null;
      this.later(street.x0, street.x1, function* (this: World) {
        // The lit windows fade in with the square's own, on whichever street is built now.
        const built = yield* this.streets!.build(key, info.cx, at, info.index * 7 + k, () => this.stations[info.index].halls[k]?.exit.street?.windows ?? null, rank);
        if (!built) return;
        release = built.release;
        built.group.visible = false;
        this.streetCity.set(name, built.group);
        // In a group of its own, which `show` hides when far away, as the street shows and hides the city within.
        const holder = new Group();
        holder.add(built.group);
        yield* this.add(holder);
      }.bind(this), () => {
        release?.();
        release = null;
        this.streetCity.delete(name);
      }, () => this.streets!.ready(key));
    }
  }

  /** The siding cavern in a tunnel, as world x from and to, if a route turns there. */
  private sidingIn(link: Link): [number, number] | null {
    const xs = this.stationX;
    for (const r of this.net.layout.routes) {
      const last = r.stations[r.stations.length - 1];
      if (r.siding.west && last === link.a) return [xs[link.a] + CAVE_HALF_L + TAIL_TUBE, xs[link.a] + CAVE_HALF_L + TAIL_TUBE + CAVERN_LEN];
      if (r.siding.east && r.stations[0] === link.b) return [xs[link.b] - CAVE_HALF_L - TAIL_TUBE - CAVERN_LEN, xs[link.b] - CAVE_HALF_L - TAIL_TUBE];
    }
    return null;
  }

  /**
   * Where a connecting track (`CONNECTORS`) leaves the tunnel of `link`: a cavern at the end of its last stretch
   * underground toward the station the branch leaves toward, with room past it for the branch, and the running track
   * that heads that way (track 1 runs toward +x).
   */
  private connectorIn(link: Link, stretches: ReadonlyArray<{ from: number; to: number; open: boolean }>): { x0: number; x1: number; side: -1 | 1 } | null {
    const { stations, lines } = this.net;
    const [a, b] = [stations[link.a], stations[link.b]];
    const c = CONNECTORS.find((k) => lines[a.line].id === k.line && a.line === b.line && [a.name, b.name].includes(k.from) && [a.name, b.name].includes(k.to));
    if (!c) return null;
    // Only a branch leaving toward +x is built: both there are do.
    if (b.name !== c.to) throw new Error(`The connector from ${c.from} to ${c.to} leaves toward -x`);
    const tube = stretches.filter((st) => !st.open).at(-1);
    const x1 = tube ? tube.to - CONNECTOR.branch * Math.cos(CONNECTOR.angle) - 10 : NaN;
    const x0 = x1 - CONNECTOR.length;
    if (!tube || x0 < tube.from + 10) throw new Error(`No room for the connector's cavern between ${a.name} and ${b.name}`);
    return { x0, x1, side: -1 };
  }

  /** A connecting track's cavern, and its branch turned off at its angle into the dark (see `buildConnector`). */
  private *connector(physics: Physics, c: { x0: number; x1: number; side: -1 | 1 }, now: boolean, ambient: ReturnType<typeof rgb>, seed: number): Generator<void, void> {
    const make = function* (dry: boolean): Generator<void, Group> {
      const s = new Section('connector', ambient, dry);
      buildConnector(s, dry || now ? physics : NO_PHYSICS, c.x0, c.x1, c.side, seed);
      yield;
      // The branch is built along x at its track's usual place, then turned and moved to leave the cavern's far wall.
      const t = new Section('connector-branch', ambient, dry);
      yield* tubeSteps(t, NO_PHYSICS, 0, CONNECTOR.branch, seed + 1, false, { sides: [c.side], dark: true });
      closeTube(t, NO_PHYSICS, CONNECTOR.branch - 0.5, c.side * TRACK_Z);
      const branch = yield* t.finishSteps();
      const turn = -c.side * CONNECTOR.angle;
      branch.rotation.y = turn;
      branch.position.set(c.x1 - c.side * TRACK_Z * Math.sin(turn), 0, c.side * connectorOut() - c.side * TRACK_Z * Math.cos(turn));
      const group = yield* s.finishSteps();
      group.add(branch);
      return group;
    };
    if (now) { this.group.add(yield* make(false)); return; }
    drain(make(true));
    this.later(c.x0, c.x1 + CONNECTOR.branch, function* (this: World) { yield* this.add(yield* make(false)); }.bind(this));
  }

  private siding(physics: Physics, x0: number, x1: number, now: boolean, ambient: ReturnType<typeof rgb>, seed: number, open = false): void {
    const make = (dry: boolean) => {
      const s = new Section('siding', open ? OPEN_AMBIENT : ambient, dry, open);
      s.overhead = this.overheadAt(x0, x1);
      buildSiding(s, dry || now ? physics : NO_PHYSICS, x0, x1, seed, open);
      return s.finish();
    };
    if (now) { this.group.add(make(false)); return; }
    make(true);
    this.later(x0, x1, function* (this: World) { yield* this.add(make(false)); }.bind(this));
  }

  /** Where a portal's copy of the anchor's tunnel is built from, before it is moved: `x0` to `x1` beside the anchor. */
  private portalBase(link: Link): { x0: number; x1: number } {
    const { anchor, dir } = link.portal!;
    const xa = this.stationX[anchor];
    return dir > 0 ? { x0: xa + CAVE_HALF_L, x1: xa + link.gap - CAVE_HALF_L } : { x0: xa - link.gap + CAVE_HALF_L, x1: xa - CAVE_HALF_L };
  }

  /**
   * The far side of a portal: the same geometry as the anchor's tunnel in the
   * same direction, built beside the anchor and moved `shift` along x to the
   * far station, so a train crossing between them at the portal sees no
   * change. A wall closes the copy's end at the anchor, well out of sight of
   * the portal.
   */
  private portalCopy(physics: Physics, link: Link, ambient: ReturnType<typeof rgb>, make: (from: number, to: number, place: TubePlace) => (dry: boolean) => Generator<void, Group>): void {
    const { shift, dir, farLane, stub } = link.portal!;
    const lane = link.lane;
    const { x0, x1 } = this.portalBase(link);
    /** Tubes from `from` to `to` (closed at `capX` if it is one of their ends), built at the anchor and moved by `dx` and, per side, `dz` (in from the anchor's lane to the far one). */
    const closed = (capX: number, dx: number, pieces: Array<{ sides: Array<-1 | 1>; dz: number }>, from = x0, to = x1) => {
      const capped = capX === from || capX === to;
      for (const { sides, dz } of pieces) {
        buildTubes(new Section('portal-copy', ambient, true), shifted(physics, dx, dz), from, to, 900, false, { lane, sides });
        if (capped) for (const side of sides) {
          const zc = side * (TRACK_Z + lane) + dz;
          const lo = capX > (from + to) / 2 ? capX - 0.5 : capX - 1;
          physics.box({ x: lo + dx, y: -1, z: zc - TUBE_HALF_W - 1 }, { x: lo + 1.5 + dx, y: TUBE_TOP + 1, z: zc + TUBE_HALF_W + 1 });
        }
        this.later(from + dx, to + dx, function* (this: World) {
          const group = yield* make(from, to, { lane, sides })(false);
          if (capped) {
            const cap = new Section('portal-cap', ambient);
            const inward = capX > (from + to) / 2 ? -0.5 : 0.5;
            for (const side of sides) wallWithHoles(cap.lit, capX + inward, archProfile(side * (TRACK_Z + lane), TUBE_HALF_W, TUBE_WALL_H, TUBE_TOP, TUBE_BOTTOM, 10), [], PAINT.tunnelRock);
            group.add(cap.finish());
          }
          group.position.set(dx, 0, dz);
          yield* this.add(group);
        }.bind(this));
      }
    };
    // The far side: closed at the anchor's end, well out of sight of the portal.
    const change = lane - farLane;
    const capX = dir > 0 ? x0 : x1;
    if (change) closed(capX, shift, [{ sides: [-1], dz: change }, { sides: [1], dz: -change }]);
    else {
      // In the open like its original, the middle covered around the portal (see `stretches`).
      const { anchor, far } = link.portal!;
      const [openA, openB] = dir > 0 ? [isOutdoor(this.net, anchor), isOutdoor(this.net, far)] : [isOutdoor(this.net, far), isOutdoor(this.net, anchor)];
      const stretches = this.stretches(x0, x1, openA, openB, true);
      for (const [k, st] of stretches.entries()) {
        if (!st.open) { closed(capX, shift, [{ sides: [-1, 1], dz: 0 }], st.from, st.to); continue; }
        const mouths: Array<[number, 1 | -1]> = [];
        if (k > 0) mouths.push([st.from, 1]);
        if (k < stretches.length - 1) mouths.push([st.to, -1]);
        this.openStretch(physics, st.from, st.to, mouths, 900 + k, shift);
      }
    }
    // Where the anchor has no such tunnel of its own, a stub of it, closed out of sight beyond the portal
    // (200 m past the midpoint so a long junction stub never runs back past the neighbouring station).
    if (stub) {
      const mid = (x0 + x1) / 2;
      const from = dir > 0 ? x0 : Math.max(x0, mid - 200);
      const to = dir > 0 ? Math.min(x1, mid + 200) : x1;
      closed(dir > 0 ? to : from, 0, [{ sides: [-1, 1], dz: 0 }], from, to);
    }
  }

  /** The stretch of a tunnel that is its own (for a portal, its copy by the far station), as world x. */
  tunnelExtent(link: Link): { x0: number; x1: number } {
    if (!link.portal) return { x0: this.stationX[link.a] + CAVE_HALF_L, x1: this.stationX[link.b] - CAVE_HALF_L };
    const { x0, x1 } = this.portalBase(link);
    const { shift, dir } = link.portal;
    const portal = (x0 + x1) / 2 + shift;
    return dir > 0 ? { x0: portal - 400, x1: x1 + shift } : { x0: x0 + shift, x1: portal + 400 };
  }

  /** Adds a lazily built group and warms it on the GPU. */
  private *add(group: Object3D): Generator<void, void> {
    this.group.add(group);
    this.recording?.groups.push(group);
    yield* this.warmSteps(group);
  }

  /** Runs one step of a lazy build, noting what it adds. */
  private step(entry: Lazy, steps: Generator<void, unknown>): boolean {
    this.recording = entry;
    try {
      return !!steps.next().done;
    } finally {
      this.recording = null;
    }
  }

  /** Takes down what was built (or paused mid-build) for stretches far from `x`, frees its memory and queues it again. */
  private evict(x: number): void {
    for (const entry of [...this.built]) {
      const off = (at: number) => Math.max(0, entry.x0 - at, at - entry.x1);
      if (off(x) < EVICT_REACH || (this.ahead !== null && off(this.ahead) < EVICT_REACH)) continue;
      if (this.building?.entry === entry) {
        this.building.steps.return(undefined);
        this.building = this.paused.pop() ?? null;
      } else {
        const paused = this.paused.findIndex((p) => p.entry === entry);
        if (paused >= 0) {
          this.paused[paused].steps.return(undefined);
          this.paused.splice(paused, 1);
        }
      }
      for (const group of entry.groups) {
        this.group.remove(group);
        this.extents.delete(group);
        this.underGroups?.delete(group);
        freeMemory(group);
      }
      entry.groups = [];
      entry.release?.();
      this.built.splice(this.built.indexOf(entry), 1);
      this.lazy.push(entry);
    }
  }

  /** Warms a new group's meshes on the GPU: each heavy or textured mesh in a step of its own, then the rest together. */
  private *warmSteps(group: Object3D): Generator<void, void> {
    if (!this.warm) return;
    const solo: Object3D[] = [];
    group.traverse((o) => {
      const m = o as Mesh;
      if (!m.geometry) return;
      const verts = m.geometry.getAttribute('position')?.count ?? 0;
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      const textured = mats.some((mat) => Boolean((mat as MeshBasicMaterial).map));
      if (verts > WARM_ALONE || textured) solo.push(o);
    });
    for (const mesh of solo) {
      yield;
      this.warm(mesh);
    }
    yield;
    this.warm(group);
  }

  private later(x0: number, x1: number, build: Lazy['build'], release?: Lazy['release'], ready?: Lazy['ready']): void {
    this.lazy.push({ x0, x1, build, groups: [], release, ready });
  }

  /**
   * Advances the build in progress by one step, or starts the nearest waiting
   * stretch within reach of `x`. One step per call, so the cost is spread over
   * frames. A waiting stretch within reach while another build is under way
   * further off (a teleport) is built at once.
   */
  /**
   * One step of building toward `x`: on with the build under way if it lies within `reach`, else the nearest thing
   * within reach is started, and a build further off is set aside to go on with later. False when nothing within
   * reach is left to build.
   */
  /** Per reach, where `buildNear` last found nothing waiting to be built, and when (see `NOTHING_NEAR`). */
  private nothingNear?: Map<number, { x: number; count: number; at: number }>;

  private buildNear(x: number, reach: number): boolean {
    const off = (e: Lazy) => Math.max(0, e.x0 - x, x - e.x1);
    const current = this.building;
    if (current && off(current.entry) < reach) {
      if (this.step(current.entry, current.steps)) this.building = this.paused.pop() ?? null;
      return true;
    }
    let best: Lazy | null = null;
    let distance = Infinity;
    // Most frames nothing near is left to build: the answer from a moment ago, a few metres off, still holds, and the
    // whole network's waiting builds (thousands with the commuter trains) are not looked through again and again.
    const memo = (this.nothingNear ??= new Map());
    const none = memo.get(reach);
    const fresh = none && Math.abs(none.x - x) < NOTHING_NEAR.move && none.count === this.lazy.length && performance.now() - none.at < NOTHING_NEAR.ms;
    if (!fresh) {
      for (const l of this.lazy) {
        const d = off(l);
        if (d < reach && d < distance && (!l.ready || l.ready())) { best = l; distance = d; }
      }
      if (best) memo.delete(reach);
      else memo.set(reach, { x, count: this.lazy.length, at: performance.now() });
    }
    if (!best) {
      // Something set aside may be what is near now.
      const i = this.paused.findIndex((p) => off(p.entry) < reach);
      if (i < 0) return false;
      if (current) this.paused.push(current);
      this.building = this.paused.splice(i, 1)[0];
      return true;
    }
    this.lazy.splice(this.lazy.indexOf(best), 1);
    this.built.push(best);
    this.recording = best;
    const steps = best.build();
    this.recording = null;
    if (!steps) return true;
    if (current) this.paused.push(current);
    this.building = this.step(best, steps) ? this.paused.pop() ?? null : { entry: best, steps };
    return true;
  }

  /**
   * Per frame: what lies within `MUST_REACH` of `x` is built now, whatever it takes; what lies within `NEAR_REACH`
   * gets up to `budget` milliseconds of building, so a train running ahead of the lazy builds costs a little every
   * frame instead of one long stall. Returns true when any build step ran this frame.
   */
  keepUp(x: number, budget = 4, ahead: number | null = null): boolean {
    this.ahead = ahead;
    let built = false;
    while (this.buildNear(x, MUST_REACH)) built = true;
    const until = performance.now() + budget;
    while (performance.now() < until && this.buildNear(x, NEAR_REACH)) built = true;
    // The far end of a walkway is one step away past its middle, however far off it is built: build it on the way.
    if (ahead !== null) while (performance.now() < until && this.buildNear(ahead, MUST_REACH)) built = true;
    this.builtThisFrame = built;
    this.show(x);
    return built;
  }

  /** Builds everything near `x` right away, e.g. after a teleport. */
  ensureBuilt(x: number): void {
    while (this.buildNear(x, NEAR_REACH));
    this.show(x);
  }

  /** Builds the starting view in slices, so the loading screen keeps painting until its geometry is ready. */
  async prepare(x: number, sliceMs = LOADING_SLICE_MS): Promise<void> {
    let start = performance.now();
    while (this.buildNear(x, NEAR_REACH)) {
      if (performance.now() - start >= sliceMs) {
        await nextFrame();
        start = performance.now();
      }
    }
    this.show(x);
  }

  /** Whether a build within the player's streaming reach is still queued, waiting for data, or unfinished. */
  hasPendingBuild(x: number): boolean {
    const near = (entry: Lazy) => Math.max(0, entry.x0 - x, x - entry.x1) < BUILD_REACH;
    return (this.building !== null && near(this.building.entry)) || this.paused.some((p) => near(p.entry)) || this.lazy.some(near);
  }

  update(dt: number, time: number, focusX?: number): void {
    for (const u of this.updaters) u(dt);
    this.kymlinge.update(time);
    const skipBuild = this.builtThisFrame;
    this.builtThisFrame = false;
    if (focusX !== undefined) {
      if (!skipBuild) this.buildNear(focusX, BUILD_REACH);
      this.show(focusX);
    }
  }

  /** Shows the sections within `SHOW_REACH` of `x` and hides the rest, whenever the player has moved `SHOW_STEP`. */
  private show(x: number): void {
    if (this.shownCount === this.group.children.length && Math.abs(x - this.shownAt) < SHOW_STEP) return;
    this.evict(x);
    this.shownAt = x;
    this.shownCount = this.group.children.length;
    const open = this.openRanges.some(([x0, x1]) => x > x0 - OPEN_FADE && x < x1 + OPEN_FADE);
    const reach = open ? SHOW_REACH : UNDERGROUND_SHOW_REACH;
    for (const child of this.group.children) {
      let extent = this.extents.get(child);
      if (!extent) {
        child.updateMatrixWorld(true);
        const box = new Box3().setFromObject(child);
        extent = box.isEmpty() ? [-Infinity, Infinity] : [box.min.x, box.max.x];
        this.extents.set(child, extent);
        if (child.userData.under) this.underGroups?.add(child);
      }
      // An underground station's second hall stands high over the tunnels: from the open air it would show over the
      // hill at the tunnel mouth, where nothing of it could really be seen.
      const shown = x > extent[0] - reach && x < extent[1] + reach && !(child.userData.underground && open);
      // A hall under the tracks also needs to be in sight (`underSight`).
      if (child.userData.under) child.userData.shown = shown;
      else child.visible = shown;
    }
  }

  /** The nearest usable thing within reach of the feet, if any. */
  interactableNear(p: Vector3): Interactable | null {
    let best: Interactable | null = null;
    let distance = Infinity;
    const px = p.x, py = p.y, pz = p.z;
    for (let i = 0, n = this.interactables.length; i < n; i++) {
      const it = this.interactables[i];
      // Cheap x rejection first: almost every interactable lies at another station.
      const dx = it.pos.x - px;
      const r = it.radius;
      if (dx >= r || dx <= -r) continue;
      const dy = (it.pos.y - py - 1) * 0.6;
      const dz = it.pos.z - pz;
      const d = Math.hypot(dx, dy, dz);
      if (d >= r || d >= distance) continue;
      if (it.enabled && !it.enabled()) continue;
      best = it;
      distance = d;
    }
    return best;
  }

  locate(p: Vector3): Location {
    for (let i = 0, n = this.zones.length; i < n; i++) {
      const z = this.zones[i];
      if (inZone(z, p)) return { station: z.station, area: z.area, label: z.label };
    }
    const px = p.x, py = p.y, pz = p.z;
    for (let i = 0, n = this.stations.length; i < n; i++) {
      const s = this.stations[i];
      if (Math.abs(px - s.cx) > 350) continue;
      for (const { wallX, dir, z, run, base } of s.escalators) {
        const along = (px - wallX) * dir;
        if (along > 0 && along < run && Math.abs(pz - z) < ESC_HALF_W && py > base - 0.2) {
          return { station: s.index, area: 'escalator' };
        }
      }
      for (const lift of s.inclines) if (lift.contains(p)) return { station: s.index, area: 'escalator' };
      // Beyond an open-air station's fences, up the stairs from a hall under the tracks: the street.
      const fenceZ = s.platforms.length > 1 ? CAVE_HALF_W + LANE : OPEN.fenceZ;
      if (s.outdoor && Math.abs(px - s.cx) <= CAVE_HALF_L + UNDER_BEYOND && Math.abs(pz) > fenceZ + 0.2 && py > s.ground - 1 && py < 9) return { station: s.index, area: 'street' };
      for (const { exit, bounds, corridor } of s.halls) {
        // Up on the street, or on the flight up to it out beyond the hall's end wall. Among the real city the streets reach
        // far along x, so another station's up at a height of its own is not this one's.
        const street = exit.street;
        if (street && px >= street.x0 && px <= street.x1 && py > bounds.y + 2 && py < street.y + 25 && (py > street.y - 1 || px < bounds.x0 || px > bounds.x1)) return { station: s.index, area: 'street' };
        // A hall under the tracks ends at its ceiling: the platform over it is not in it.
        const under = bounds.y < PLATFORM_Y - 1 && py > bounds.y + HALL_H;
        if (px >= bounds.x0 && px <= bounds.x1 && py > bounds.y - 1 && !under) return { station: s.index, area: 'hall' };
        if (corridor && px >= corridor.x0 && px <= corridor.x1 && Math.abs(pz) < corridor.halfWidth + 0.5 && py > bounds.y - 1) return { station: s.index, area: 'hall' };
      }
      if (Math.abs(px - s.cx) <= CAVE_HALF_L && py < 9) {
        // Each island at its own level (a two-level station's lower one under the other, `STACK`).
        const onPlatform = s.platforms.some((zc, k) => Math.abs(pz - zc) <= PLATFORM_HALF_W + 0.05 && py > PLATFORM_Y + s.levels[k] - 0.3);
        return { station: s.index, area: onPlatform ? 'platform' : 'track' };
      }
    }
    return { station: null, area: 'tunnel' };
  }

  /**
   * Walking through a portal's copy toward its anchor, past the portal, leads
   * on into the anchor's own tunnel: the Hjulsta side of the junction tunnel
   * into the Akalla side, which continues to Västra skogen. Returns how far
   * to move someone on foot at `p`, or 0.
   */
  junctionWalk(p: Vector3): { dx: number; dz: number } | null {
    if (p.y >= TUBE_TOP) return null;
    for (const link of this.portals) {
      const { x0, x1 } = this.portalBase(link);
      const { shift, dir, farLane } = link.portal!;
      if (Math.abs(Math.abs(p.z) - TRACK_Z - farLane) >= TUBE_HALF_W + 0.5) continue;
      const x = (x0 + x1) / 2 + shift;
      if (dir > 0 ? p.x < x && p.x > x - 60 : p.x > x && p.x < x + 60) return { dx: -shift, dz: Math.sign(p.z) * (link.lane - farLane) };
    }
    return null;
  }

  /** Where the walkway someone at `p` walks in leads, along x (its far end's door), or null outside the walkways. */
  walkwayAhead(p: Vector3): number | null {
    for (const w of this.walkways) {
      const door = w.ahead(p);
      if (door) return door.x;
    }
    return null;
  }

  /** Where someone on foot at `p` goes on to, past the middle of a walkway, and how much they turn; or null. */
  walkwayCross(p: Vector3): { to: Vector3; turn: number } | null {
    for (const w of this.walkways) {
      const across = w.cross(p);
      if (across) return across;
    }
    return null;
  }

  /** Escalator belt velocity at a point (zero off the escalators). The +z lane goes up. */
  escalatorVelocity(p: Vector3, out: Vector3): Vector3 {
    out.set(0, 0, 0);
    if (this.escalatorsRunning === false) return out;
    for (const s of this.stations) for (const esc of s.escalators) {
      const { wallX, dir } = esc;
      const along = (p.x - wallX) * dir;
      if (along <= 0.1 || along >= esc.run - 0.1 || !onEscalatorTread(p.z - esc.z)) continue;
      const surface = escalatorHeight(along, esc.rise, esc.base);
      if (p.y < surface - 0.4 || p.y > surface + 0.6) continue;
      const lane = p.z > esc.z ? 1 : -1;
      if (lane === esc.stoppedLane) return out;
      out.set(dir, escalatorSlope(along, esc.rise), 0).multiplyScalar(ESC_SPEED * Math.cos(ESC_ANGLE) * lane);
      return out;
    }
    return out;
  }

  /** Belt velocity along z on the moving walkways in the passages (zero elsewhere, and at night). */
  travelatorVelocity(p: Vector3): number {
    for (const s of this.stations) {
      const pass = s.passage;
      if (!pass || p.x < pass.bounds.x0 || p.x > pass.bounds.x1) continue;
      return beltVelocity(p, pass.X, pass.bounds.y, pass.bounds.z0, this.escalatorsRunning);
    }
    return 0;
  }

  /**
   * Moves the inclined lifts to `time` and returns how far the one someone with their feet at `feet` stands in
   * carried them (zero outside every cabin). A lift far from them is left where it was: its cabin follows from the
   * time alone, so it is right again when they come near.
   */
  inclines(time: number, feet: Vector3): Vector3 {
    this.liftCarry.set(0, 0, 0);
    for (const s of this.stations) {
      for (const lift of s.inclines) {
        if (Math.abs(feet.x - lift.wallX) > INCLINE_REACH) { lift.hide(); continue; }
        const inside = lift.holds(feet);
        const wasOpen = lift.pose.open > PASSABLE;
        lift.update(time);
        if (inside) this.liftCarry.copy(lift.delta);
        // Doors closing on someone in the doorway see them in, as a lift's doors would open again for them.
        else if (wasOpen && lift.pose.open <= PASSABLE) {
          const at = lift.doorway(feet);
          if (at !== 0) this.liftCarry.set(lift.dir * (at < 0 ? 0.6 : -0.6), 0, 0);
        }
      }
    }
    return this.liftCarry;
  }

  updateEscalators(time: number, playerX: number): void {
    for (const station of this.stations) for (const esc of station.escalators) esc.update(time, playerX);
    setTravelatorTime(time);
  }

  /** Can someone standing on the track at `p` climb onto the platform here? */
  canClimb(p: Vector3): { station: number; z: number; y: number } | null {
    for (const s of this.stations) {
      if (Math.abs(p.x - s.cx) > PLATFORM_HALF_L - 0.5) continue;
      for (const [k, zc] of s.platforms.entries()) {
        const az = Math.abs(p.z - zc);
        const level = s.levels[k];
        if (p.y < PLATFORM_Y + level - 0.3 && p.y > level - 1.5 && az > PLATFORM_HALF_W && az < PLATFORM_HALF_W + 1.4) {
          return { station: s.index, z: zc + Math.sign(p.z - zc) * (PLATFORM_HALF_W - 0.6), y: PLATFORM_Y + level };
        }
      }
    }
    return null;
  }

  nearestStation(x: number): StationInfo {
    const order = this.stationOrder ?? (this.stations.length > 8 ? (this.stationOrder = [...this.stations].sort((a, b) => a.cx - b.cx)) : null);
    if (!order) {
      let best = this.stations[0];
      for (const s of this.stations) if (Math.abs(s.cx - x) < Math.abs(best.cx - x)) best = s;
      return best;
    }
    let lo = 0, hi = order.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (order[mid].cx < x) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0 && Math.abs(order[lo - 1].cx - x) < Math.abs(order[lo].cx - x)) return order[lo - 1];
    return order[lo];
  }
}

/**
 * Frees the GPU buffers and textures of a group taken out of the world. The
 * shared world materials and their textures stay; anything shared that is
 * freed here is simply uploaded again by whatever still uses it.
 */
function freeMemory(group: Object3D): void {
  const shared = new Set<Material>(sharedMaterials());
  group.traverse((o) => {
    const mesh = o as Mesh;
    mesh.geometry?.dispose();
    // An instanced mesh keeps its instances' matrices in buffers of its own (an escalator's treads).
    if ((o as InstancedMesh).isInstancedMesh) (o as InstancedMesh).dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of materials) if (!shared.has(m) && !m.userData?.shared) (m as MeshBasicMaterial).map?.dispose();
  });
}

/**
 * Which ends of a station its halls stand at, the main one first: where its real plan has them (`StationDef.halls`),
 * or else one where there is room for it (see `hallProblems`).
 */
function hallEnds(net: Network, i: number, openBeyond: ReadonlySet<string>): Array<1 | -1> {
  const def = net.stations[i];
  if (def.halls) return def.halls.filter((h) => h.from === undefined).map((h) => hallDir(h));
  // Where the line ends toward +x, trains turn back beyond the far end, so the escalators face -x; so they do at an
  // underground station with open air just beyond its +x end.
  const end = lineEnd(net, i);
  const toOpen = !isOutdoor(net, i) && openBeyond.has(`${i}:1`) && !openBeyond.has(`${i}:-1`) && end !== -1;
  return [end === 1 || toOpen ? -1 : 1];
}

/**
 * What is wrong with a station's halls as its data has them: underground, a hall never stands toward open air closer
 * than its shaft, hall and street stairs reach. At the end of the staff door or a turnback, the door goes beside the
 * escalators (`SIDE_DOOR`).
 */
function hallProblems(net: Network, i: number, openBeyond: ReadonlySet<string>): string[] {
  const def = net.stations[i];
  if (!def.halls) return [];
  const underground = !isOutdoor(net, i);
  const problems: string[] = [];
  const at = (e: number) => (e > 0 ? 'outbound' : 'inbound');
  for (const e of new Set(def.halls.map((h) => hallDir(h)))) {
    if (underground && openBeyond.has(`${i}:${e}`)) problems.push(`${def.name}: a hall toward open air closer than its stairs reach (${at(e)})`);
  }
  const ends = def.halls.filter((h) => h.from === undefined).map((h) => hallDir(h));
  if (new Set(ends).size < ends.length) problems.push(`${def.name}: two halls at one end`);
  const downs = def.halls.filter((h) => h.down);
  if (downs.length && (underground || def.lines.length > 1 || def.city)) problems.push(`${def.name}: a hall under the tracks is for a line's own station in the open`);
  if (downs.some((h) => h.from === undefined || Math.abs(h.from) > PLATFORM_HALF_L - 4)) problems.push(`${def.name}: a hall under the tracks needs its escalators' top on the platform`);
  // Every hall and its street stand at one height: their stretches along x must not overlap; nor may two halls under
  // the tracks, nor stand beyond the station's own ground.
  const overlap = (spans: Array<[number, number]>) => spans.sort((p, q) => p[0] - q[0]).some((sp, k) => k > 0 && sp[0] < spans[k - 1][1]);
  if (overlap(def.halls.filter((h) => !h.down).map((h) => hallSpan(net, i, h)))) problems.push(`${def.name}: two halls over each other`);
  const under = def.halls.flatMap((h, k) => (h.down ? [underSpan(h, k)] : []));
  if (overlap(under.map((u) => u.span))) problems.push(`${def.name}: two halls under the tracks over each other`);
  // Out beyond the platform's end a hall lies under the open track to the next station, or to the buffers.
  for (const e of [-1, 1] as const) {
    const out = Math.max(0, ...under.map((u) => u.reach * e - CAVE_HALF_L));
    if (!out) continue;
    if (out > UNDER_BEYOND) problems.push(`${def.name}: a hall under the tracks too far beyond the station (${at(e)})`);
    else if (lineEnd(net, i) !== e && !openBeyond.has(`${i}:${e}`)) problems.push(`${def.name}: a hall under the tracks beyond the station, where no open track runs on (${at(e)})`);
  }
  return problems;
}

/** How near the top of the flight down to a hall under the tracks the hall comes into sight (see `underSight`). */
const UNDER_NEAR = 45;

/** How far past a station's end a hall under the tracks may reach, with the square its stairs come up on. */
export const UNDER_BEYOND = 70;

/** Where a hall and the street over it stand along x, from the station's middle, as meters from its center. */
function hallSpan(net: Network, i: number, hall: HallDef): [number, number] {
  const d = hallDir(hall);
  const start = d * ((hall.from ?? CAVE_HALF_L) + escalatorRun(stationRise(net, i)) + (hall.corridor ?? 0));
  const end = start + d * (HALL_LEN + STREET.road.far + STREET.depth);
  return [Math.min(start - d * STREET.square.a0, end), Math.max(start - d * STREET.square.a0, end)];
}

/**
 * Where the `k`th hall of a station's plan comes up on the street, along x from the station's middle: the top of its
 * stairs, or the middle of the square beside the tracks for a hall under them. For checking the plans against where
 * the real entrances are (`tests/hall-sides.test.ts`).
 */
export function hallStreetX(net: Network, i: number, hall: HallDef, k: number): number {
  if (hall.down) {
    const { square } = underHall(hall, k);
    return (square.x0 + square.x1) / 2;
  }
  return hallDir(hall) * ((hall.from ?? CAVE_HALF_L) + escalatorRun(stationRise(net, i)) + (hall.corridor ?? 0) + STREET.stairTop);
}

/**
 * Where a hall under the tracks lies along x, from the station's middle (the `k`th hall of its plan): from the foot of
 * its escalators on, and how far out it and the square its stairs come up on reach, signed toward that end.
 */
function underSpan(hall: HallDef, k: number): { span: [number, number]; reach: number } {
  const u = underHall(hall, k);
  const end = u.hx + u.dir * HALL_LEN;
  const far = [u.hx, end, u.square.x0, u.square.x1];
  return { span: [Math.min(u.hx, end), Math.max(u.hx, end)], reach: u.dir > 0 ? Math.max(...far) : Math.min(...far) };
}

/**
 * How far past its end wall toward `dir` a station's halls reach, with their shafts and the stairs up to the street:
 * where there is no hall that way, nothing (without a plan, the one hall the layout may put there).
 */
function hallReach(net: Network, i: number, dir: 1 | -1): number {
  const run = escalatorRun(stationRise(net, i));
  const halls = net.stations[i].halls ?? [{ end: dir > 0 ? 'outbound' : 'inbound' } as HallDef];
  const reaches = halls.filter((h) => hallDir(h) === dir && !h.down).map((h) => (h.from ?? CAVE_HALF_L) + run + (h.corridor ?? 0) + STREET.stairTop - CAVE_HALF_L);
  return Math.max(0, ...reaches);
}

/** Clues for the Silverpilen mystery, behind the staff doors on the blue trunk. */
const CLUES = { 'T-Centralen': 'clipping', 'Rådhuset': 'logbook', 'Kungsträdgården': 'scratches' } as const;

/** Does something stand behind the station's staff door that the game needs: a turnback, a shelter or a clue? */
function needsWing(net: Network, i: number): boolean {
  const def = net.stations[i];
  return lineEnd(net, i) !== 0 || !!def.service || (def.line === 0 && def.name in CLUES);
}

/**
 * Hands the meshes of a late-built station to the info the rest of the game
 * already holds, and replays what was last drawn on its boards and clocks.
 */
function adopt(info: StationInfo, built: StationInfo): void {
  const stopped = info.escalator.stoppedLane;
  info.escalators = built.escalators;
  info.escalator = built.escalator;
  for (const esc of info.escalators) esc.stoppedLane = stopped;
  // The halls' exits and the lifts' colliders are the dry pass's, which stay: the streets and cabins come and go.
  info.halls.forEach((hall, k) => { hall.exit.street = built.halls[k].exit.street; });
  info.inclines.forEach((lift, k) => { lift.view = built.inclines[k]?.view ?? null; });
  info.tube = built.tube;
  info.clutter = built.clutter;
  if (built.tram) info.tram = built.tram;
  const departures = info.lastDepartures;
  const time = info.lastTime;
  // Noted on the station's own info, which outlives the built one, to replay when it is built again.
  info.setDepartures = (rows, notice, banner) => {
    info.lastDepartures = [rows, notice, banner];
    built.setDepartures(rows, notice, banner);
  };
  info.setTime = (clock) => {
    info.lastTime = clock;
    built.setTime(clock);
  };
  if (departures) info.setDepartures(...departures);
  if (time) info.setTime(time);
}

/** A rock wall across a tube at `x` round the track at `zc`, with a collider, raised `dy` over where it is built. */
function closeTube(s: Section, physics: Physics, x: number, zc: number, dy = 0): void {
  const face = archProfile(zc, TUBE_HALF_W, TUBE_WALL_H, TUBE_TOP, TUBE_BOTTOM, 10).map((p) => ({ ...p, y: p.y + dy }));
  wallWithHoles(s.lit, x, face, [], PAINT.tunnelRock);
  physics.box({ x: x - 0.5, y: -1 + dy, z: zc - TUBE_HALF_W - 1 }, { x: x + 0.5, y: TUBE_TOP + 1 + dy, z: zc + TUBE_HALF_W + 1 });
}
