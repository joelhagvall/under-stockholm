import { DoubleSide, Mesh, type BufferGeometry, type Scene } from 'three';
import { serviceOpen } from './clock';
import { createCanvasSign, fitText, FONT, redraw, type CanvasSign } from './gfx/signs';
import { propMaterial } from './props';
import { tramDisplayGeometry, tramGeometry, tramPath, type TramKind, type TramStopDef } from './world/tram';

/**
 * Tvärbanan's trams at the stop beside Gullmarsplan (`world/tram.ts`): every few minutes one comes out of the tunnel
 * on the track beside the metro, stands at the platform and goes on round the curve, and one the other way on the far
 * track, two in three of them CAF's A35 and the rest Bombardier's older A32 as on the line, each with its line and
 * destination lit in amber over the windscreen. Not in 1975 (the line opened in 2000), nor while the metro rests at
 * night, nor out of sight of the station.
 */

/** A tram each way this often, how long one takes to pull in from the tunnel or the curve, stands, and pulls out. */
export const TRAM_TIMES = { cycle: 300, arrive: 22, dwell: 35, depart: 25 };

/** Which kind of tram a run's `n`th trip is: the line's fleet is mostly A35s, with A32s among them. */
export function tramKind(n: number): TramKind {
  return ((n % 3) + 3) % 3 === 2 ? 'a32' : 'a35';
}
/** Further from the station than this along the line, the trams are not drawn. */
const NEAR = 450;

interface Run { mesh: Mesh; display: Mesh; cx: number; path: ReturnType<typeof tramPath>; reverse: boolean; offset: number; trip: number }

/** What a tram's displays say: the line's number and where it goes, as SL's trams show them. */
export function tramDestination(tram: TramStopDef, reverse: boolean): string {
  return `${tram.line} ${tram.towards[reverse ? 1 : 0]}`;
}

/** Amber text on black in the dots of an LED display, as on the trams in photos: lit, so it reads in the dark too. */
function drawDisplay(sign: CanvasSign, text: string): void {
  redraw(sign, (ctx, w, h) => {
    ctx.fillStyle = '#060607';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ff9a2a';
    fitText(ctx, text, w - 40, 600, 52, FONT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
    // The gaps between the LEDs.
    ctx.fillStyle = 'rgba(6, 6, 7, 0.6)';
    for (let x = 0; x < w; x += 4) ctx.fillRect(x, 0, 1, h);
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  });
}

/**
 * How far along its run (from where it comes into view) a tram is `t` seconds into its cycle, or null when it is not
 * out: slowing evenly to a stop at `stop`, then away, gathering speed, until `end`.
 */
export function tramProgress(t: number, stop: number, end: number): number | null {
  const { cycle, arrive, dwell, depart } = TRAM_TIMES;
  const u = ((t % cycle) + cycle) % cycle;
  if (u < arrive) return stop * (1 - (1 - u / arrive) ** 2);
  if (u < arrive + dwell) return stop;
  if (u < arrive + dwell + depart) {
    const p = (u - arrive - dwell) / depart;
    return stop + (end - stop) * p * p;
  }
  return null;
}

export class Trams {
  private readonly runs: Run[] = [];
  private readonly looks: Record<TramKind, { body: BufferGeometry; display: BufferGeometry }> | null = null;

  /** @param sign makes a display's canvas (the tests' has none to draw on) */
  constructor(scene: Scene, stops: ReadonlyArray<{ cx: number; tram: TramStopDef }>, sign: (w: number, h: number) => CanvasSign = createCanvasSign) {
    if (!stops.length) return;
    const look = (kind: TramKind) => ({ body: tramGeometry(kind), display: tramDisplayGeometry(kind) });
    const looks = (this.looks = { a35: look('a35'), a32: look('a32') });
    for (const { cx, tram } of stops) {
      for (const [track, reverse, offset] of [[0, false, 0], [1, true, TRAM_TIMES.cycle / 2]] as const) {
        const mesh = new Mesh(looks.a35.body, propMaterial());
        mesh.name = 'tram';
        mesh.visible = false;
        // Every trip of a run goes the same way, so its displays are drawn once.
        const text = sign(512, 80);
        text.material.side = DoubleSide;
        drawDisplay(text, tramDestination(tram, reverse));
        const display = new Mesh(looks.a35.display, text.material);
        display.name = 'tram display';
        mesh.add(display);
        scene.add(mesh);
        this.runs.push({ mesh, display, cx, path: tramPath(tram, cx, track), reverse, offset, trip: 0 });
      }
    }
  }

  /** @param x the player's place along the line */
  update(time: number, x: number, past: boolean): void {
    const running = !past && serviceOpen(time);
    for (const run of this.runs) {
      const q = running && Math.abs(x - run.cx) < NEAR ? tramProgress(time - run.offset, run.reverse ? run.path.length - run.path.stop : run.path.stop, run.path.length) : null;
      run.mesh.visible = q !== null;
      if (q === null) continue;
      // Each trip may be the other kind of tram: the second run starts a trip on in the cycle so they differ.
      const trip = Math.floor((time - run.offset) / TRAM_TIMES.cycle) + (run.reverse ? 1 : 0);
      if (trip !== run.trip && this.looks) {
        run.trip = trip;
        run.mesh.geometry = this.looks[tramKind(trip)].body;
        run.display.geometry = this.looks[tramKind(trip)].display;
      }
      const d = run.reverse ? run.path.length - q : q;
      const pose = run.path.at(Math.max(0, Math.min(run.path.length, d)));
      run.mesh.position.set(pose.x, 0, pose.z);
      run.mesh.rotation.y = pose.yaw + (run.reverse ? Math.PI : 0);
    }
  }
}
