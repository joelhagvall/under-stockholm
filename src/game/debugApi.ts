import { Vector3, type WebGLRenderer } from 'three';
import { formatClock, serviceOpen } from './clock';
import type { Crowd } from './crowd';
import type { Driver } from './driver';
import { era } from './era';
import type { Fares } from './fares';
import type { Hitstop, ImpactFlash } from './feel';
import type { Ghosts } from './ghosts';
import { PLATFORM_Y } from './layout';
import type { Network } from './line';
import type { LostProperty } from './lostProperty';
import type { Operations } from './operations';
import type { Physics } from './physics';
import type { Player } from './player';
import { clearForcedCut, forceCut } from './powerCut';
import type { RealTrains } from './realService';
import type { AdaptiveResolution } from './resolution';
import type { RushHour } from './rush';
import type { Silverpilen, SilverState } from './silverpilen';
import type { Timetable, TrainState } from './timetable';
import type { Train } from './train';
import { aisleCenter } from './trainModel';
import type { Warnings } from './warnings';
import type { Weather, WeatherKind } from './weather';
import { underHall } from './world/station';
import type { World } from './world/world';

interface SpectorCapture {
  commands: Array<{ name: string; commandArguments: ArrayLike<unknown>; [key: string]: unknown }>;
}
interface SpectorLike {
  onCapture: { add(cb: (c: SpectorCapture) => void): void };
  captureCanvas(canvas: HTMLCanvasElement, commands?: number, quick?: boolean): void;
}

/** A SpectorJS capture in numbers: draws per program, the biggest draws and how often state changes. */
export function summarizeCapture(capture: SpectorCapture) {
  const names = new Map<string, number>();
  const perProgram = new Map<number, { draws: number; vertices: number }>();
  const draws: Array<{ id: number; vertices: number; program: number }> = [];
  let program = -1;
  let programs = 0;
  for (const c of capture.commands) {
    names.set(c.name, (names.get(c.name) ?? 0) + 1);
    if (c.name === 'useProgram') { program = programs++; continue; }
    if (!c.name.startsWith('draw')) continue;
    const a = c.commandArguments;
    const count = Number(c.name.startsWith('drawArrays') ? a[2] : a[1]) * (c.name.endsWith('Instanced') ? Number(a[c.name.startsWith('drawArrays') ? 3 : 4]) : 1);
    const p = perProgram.get(program) ?? { draws: 0, vertices: 0 };
    p.draws++;
    p.vertices += count;
    perProgram.set(program, p);
    draws.push({ id: draws.length, vertices: count, program });
  }
  return {
    commands: capture.commands.length,
    draws: draws.length,
    programSwitches: programs,
    calls: Object.fromEntries([...names].sort((a, b) => b[1] - a[1]).slice(0, 12)),
    biggest: draws.sort((a, b) => b.vertices - a.vertices).slice(0, 10),
    byProgram: [...perProgram].sort((a, b) => b[1].vertices - a[1].vertices).slice(0, 10).map(([p, v]) => ({ program: p, ...v })),
  };
}

export interface DebugServiceRef {
  index: number;
  active: boolean;
  train: Train;
  state: TrainState | null;
}

export interface DebugApiContext {
  params: URLSearchParams;
  net: Network;
  physics: Physics;
  player: Player;
  world: World;
  timetable: Timetable;
  timetables: Timetable[];
  operations: Operations;
  services: DebugServiceRef[];
  real: RealTrains;
  silver: Silverpilen;
  driver: Driver;
  weather: Weather;
  warnings: Warnings;
  ghosts: Ghosts;
  fares: Fares;
  renderer: WebGLRenderer;
  lost: LostProperty;
  crowd: Crowd;
  rushes: RushHour[];
  resolution: AdaptiveResolution;
  hitstop: Hitstop;
  impactFlash: ImpactFlash;
  slowLog: unknown[];
  workLog: number[];
  laps: Map<string, number>;
  getTime: () => number;
  setTime: (t: number) => void;
  getRiding: () => Train | null;
  getSilverState: () => SilverState | null;
  getRetroWarmed: () => boolean;
  getMotion: () => boolean;
  toggleMotion: () => void;
  jumpTime: (t: number) => void;
  resize: () => void;
  stageRide: () => number | null;
  lifeScene: (i: number) => unknown;
  startDriving: () => void;
  stopDriving: () => void;
  stepFrames: (seconds: number, rate: number) => void;
}

/** Exposes `window.__us` when the game runs with `?debug` for automated perf, leak and screenshot harnesses. */
export function attachDebugApi(ctx: DebugApiContext): void {
  const { params, net, physics, player, world, renderer, services, rushes, resolution, slowLog, workLog, laps } = ctx;
  const num = (k: string) => (params.has(k) ? Number(params.get(k)) : undefined);
  const px = num('x');
  const py = num('y');
  const pz = num('z');
  if (px !== undefined || py !== undefined || pz !== undefined) {
    player.teleport(new Vector3(px ?? player.feet.x, py ?? player.feet.y, pz ?? player.feet.z), num('yaw'));
  }
  const pp = num('pitch');
  if (pp !== undefined) player.pitch = pp;

  const api = {
    physics,
    player,
    world,
    timetable: ctx.timetable,
    timetables: ctx.timetables,
    operations: ctx.operations,
    services,
    real: ctx.real,
    silver: ctx.silver,
    driver: ctx.driver,
    weather: ctx.weather,
    warnings: ctx.warnings,
    ghosts: ctx.ghosts,
    fares: ctx.fares,
    renderer,
    lost: ctx.lost,
    crowd: ctx.crowd,
    get time() { return ctx.getTime(); },
    set time(t: number) { ctx.setTime(t); },
    jump(t: number) { ctx.jumpTime(t); },
    goto(i: number) {
      const s = world.stations[i];
      player.teleport(s.spawn, s.exitDir > 0 ? -Math.PI / 2 : Math.PI / 2);
    },
    street(station: number | string, k = 0) {
      const s = typeof station === 'number' ? world.stations[station] : world.stations.find((t) => t.name === station);
      const hall = s?.halls[k];
      const plan = s && net.stations[s.index].halls?.[k];
      if (s && hall?.exit.across && plan?.down) {
        const { square, across } = underHall(plan, k);
        player.teleport(new Vector3(s.cx + (square.x0 + square.x1) / 2, -s.ground + 0.6, across > 0 ? square.z1 - 4 : square.z0 + 4), across > 0 ? Math.PI : 0);
        return;
      }
      if (!hall?.exit.street) return;
      const { exit } = hall;
      player.teleport(new Vector3(exit.x + hall.dir * (exit.cut + (exit.cut ? 2 : 6)), exit.street!.y + 0.1, 0), hall.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
    },
    kymlinge() { player.teleport(world.kymlinge.spawn, -Math.PI / 2); },
    rush: rushes[0],
    city() {
      const p = world.stations.find((s) => s.passage)?.passage;
      if (p) player.teleport(new Vector3((p.bounds.x0 + p.bounds.x1) / 2, p.bounds.y, p.bounds.z0 + 20), Math.PI);
    },
    perf(seconds = 3, rate = 30) {
      const gl = renderer.getContext();
      const pixel = new Uint8Array(4);
      const render = renderer.render.bind(renderer);
      let renderMs = 0;
      renderer.render = (s, c) => {
        const t = performance.now();
        render(s, c);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        renderMs += performance.now() - t;
      };
      const t0 = performance.now();
      try { api.step(seconds, rate); } finally { renderer.render = render; }
      const frames = seconds * rate;
      const total = performance.now() - t0;
      const round = (v: number) => Math.round(v * 100) / 100;
      return {
        frameMs: round(total / frames), logicMs: round((total - renderMs) / frames), renderMs: round(renderMs / frames),
        calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0,
        where: world.locate(player.feet),
      };
    },
    async hotspots(seconds = 3, rate = 15, top = 25) {
      if (!import.meta.env.DEV) return null;
      const modules = import.meta.glob('./**/*.ts');
      const stats = new Map<string, [number, number]>();
      const undo: Array<() => void> = [];
      for (const [path, load] of Object.entries(modules)) {
        const mod = (await load()) as Record<string, unknown>;
        for (const [name, value] of Object.entries(mod)) {
          if (typeof value !== 'function' || !value.prototype) continue;
          const proto = value.prototype as Record<string, unknown>;
          for (const key of Object.getOwnPropertyNames(proto)) {
            const d = Object.getOwnPropertyDescriptor(proto, key);
            if (key === 'constructor' || !d || typeof d.value !== 'function') continue;
            const fn = d.value as (...args: unknown[]) => unknown;
            const label = `${path.replace(/^\.\//, '').replace(/\.ts$/, '')}: ${name}.${key}`;
            proto[key] = function (this: unknown, ...args: unknown[]) {
              const t = performance.now();
              try { return fn.apply(this, args); } finally {
                const e = stats.get(label) ?? [0, 0];
                e[0] += performance.now() - t;
                e[1]++;
                stats.set(label, e);
              }
            };
            undo.push(() => { proto[key] = fn; });
          }
        }
      }
      const frames = seconds * rate;
      const t0 = performance.now();
      try { api.step(seconds, rate); } finally { for (const u of undo) u(); }
      const round = (v: number) => Math.round(v * 100) / 100;
      return {
        frameMs: round((performance.now() - t0) / frames),
        top: [...stats].sort((x, y) => y[1][0] - x[1][0]).slice(0, top).map(([label, [ms, n]]) => ({ method: label, ms: round(ms / frames), calls: round(n / frames) })),
      };
    },
    async spector(commands = 6000) {
      if (!import.meta.env.DEV || !params.has('spector')) return null;
      const mod = (await import('spectorjs')) as unknown as { Spector?: new () => SpectorLike; default?: { Spector: new () => SpectorLike } };
      const Spector = mod.Spector ?? mod.default!.Spector;
      const w = window as unknown as { __spector?: SpectorLike };
      const spector = (w.__spector ??= new Spector());
      const capture = await new Promise<SpectorCapture>((resolve) => {
        spector.onCapture.add(resolve);
        spector.captureCanvas(renderer.domElement, commands, true);
        api.step(2 / 30, 30);
      });
      return summarizeCapture(capture);
    },
    slowFrames(clear = false) {
      const out = [...slowLog];
      if (clear) slowLog.length = 0;
      return out;
    },
    workFrames(clear = false) {
      const out = [...workLog];
      if (clear) workLog.length = 0;
      return out;
    },
    get retroReady() { return ctx.getRetroWarmed(); },
    resetResolution() {
      resolution.reset();
      ctx.resize();
      return renderer.getPixelRatio();
    },
    trainView(stock: 'c20' | 'c30' | 'x60' | 'x1' | 'a35' | 'a35s' | 'a32' = 'x60', view: 'front' | 'rear' | 'side' | 'cab' | 'coupling' | 'aisle' = 'front') {
      const here = player.feet.x;
      for (let k = 0; k < 300; k++) {
        const svc = services.find((v) => v.active && v.train.stock.id === stock && v.train.heading !== 0 && Math.abs(v.train.position.x - here) < v.train.stock.halfLength + 20 && v.state?.speed === 0 && v.state.phase !== 'closing');
        if (svc) {
          const t = svc.train.position;
          const halfL = svc.train.stock.halfLength;
          const d = view === 'rear' ? -svc.train.heading : svc.train.heading;
          const side = svc.train.openSide;
          const join = svc.train.stock.couplings[svc.train.stock.couplings.length - 1] ?? 0;
          const aisleX = Math.min(10, halfL - 5);
          const sideX = Math.max(4, halfL - 12);
          const [cx, cy, cz, tx] = view === 'side' ? [t.x + d * sideX, t.y + PLATFORM_Y + 0.05, t.z + side * 4.5, t.x + d * (halfL - 2)]
            : view === 'coupling' ? [t.x + join - 2.5, t.y + PLATFORM_Y + 0.05, t.z + side * 4.5, t.x + join]
            : view === 'aisle' ? [t.x - aisleX, t.y + PLATFORM_Y + 0.02, t.z + aisleCenter(svc.train.seating), t.x + aisleX]
            : view === 'cab' ? [t.x + d * (halfL - 5.5), t.y + PLATFORM_Y + 0.02, t.z + aisleCenter(svc.train.seating), t.x + d * (halfL + 1)]
            : [t.x + d * (halfL + 6.5), t.y + svc.train.stock.railY + 0.35, t.z + side * 2.4, t.x + d * (halfL - 6)];
          player.teleport(new Vector3(cx, cy, cz), Math.atan2(-(tx - cx), -(t.z - cz)));
          player.pitch = 0.03;
          return svc.index;
        }
        api.step(2, 15);
      }
      return null;
    },
    ride: () => ctx.stageRide(),
    laps(seconds = 2, rate = 15) {
      laps.clear();
      api.step(seconds, rate);
      const frames = seconds * rate;
      return Object.fromEntries([...laps].map(([k, v]) => [k, Math.round((v / frames) * 100) / 100]));
    },
    lifeScene: (i: number) => ctx.lifeScene(i),
    summonSilverpilen() { ctx.silver.summon(ctx.getTime()); },
    silverNow: () => ctx.getSilverState(),
    era,
    powerCut(after = 2, seconds = 150) { forceCut(ctx.getTime() + after, seconds); },
    clearPowerCut() { clearForcedCut(); },
    drive: () => ctx.startDriving(),
    stopDriving: () => ctx.stopDriving(),
    step(seconds = 1, rate = 30) {
      ctx.stepFrames(seconds, rate);
      return api.info();
    },
    setWeather(kind: WeatherKind) {
      ctx.weather.state = { kind, intensity: kind === 'rain' || kind === 'snow' || kind === 'sleet' ? 0.8 : 0, temperature: kind === 'snow' ? -4 : 8, source: 'debug' };
    },
    info() {
      const t = ctx.getTime();
      return { renderer: renderer.info.render, memory: renderer.info.memory, feet: player.feet.toArray(), riding: ctx.getRiding()?.id ?? null, where: world.locate(player.feet), clock: formatClock(t), open: serviceOpen(t), silverpilen: ctx.getSilverState() };
    },
    feel: {
      hitstop: ctx.hitstop,
      impactFlash: ctx.impactFlash,
      rushes,
      setMotion(on: boolean) { if (on !== ctx.getMotion()) ctx.toggleMotion(); },
      get motion() { return ctx.getMotion(); },
    },
  };
  Object.assign(window, { __us: api });
}
