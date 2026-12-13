import { CylinderGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { rgb, type RGB } from '../gfx/color';
import { cachedCanvasSign, createCanvasSign, fitText, FONT, MONO, redraw, type CanvasSign } from '../gfx/signs';
import { tramPavingTexture, tramTactileTexture } from '../gfx/textures';
import { CAVE_HALF_L, PLATFORM_Y, TRAM_GAUGE } from '../layout';
import { type Network, walkwayPartners } from '../line';
import type { TramGen, TramStopSpec } from '../lines/tvarbanan';
import type { Physics } from '../physics';
import { isIslandTramStop, stationPlatforms, tramTrackAbsZ } from '../tramLayout';
import type { StationClutter } from './clutter';
import { stationOwnDetails } from './details';
import type { DetailSite } from './details/types';
import { buildOsm, type OsmPatch } from './osm';
import { facadeTexture } from './outdoor';
import { oldFacadeTexture } from './city';
import { Section } from './section';
import { place } from './signage';
import type { ClockFace, DepartureNotice, DepartureRow, StationInfo } from './station';
import { addTramTracks, buildTramBore, TRAM_RAIL_Y } from './tramTrack';
import { buildWalkway, WALKWAY, walkwayZones, type WalkwayEnd } from './walkway';
import type { Interactable, Zone } from './zones';

/**
 * Tvärbanan stop builder (routes 30 and 31): three visual generations (2000 bottle-green Gen 1, 2013 charcoal Gen 2,
 * 2021 near-black Gen 3 with glass-lamella canopies & TFT boards), side and island platforms, zero ticket gates,
 * interactive yellow-hooded ticket validator posts, pedestrian track crossings and interchange walkways into the
 * metro and commuter rail halls.
 */

export interface TramValidator {
  pos: Vector3;
  flash: (ok: boolean) => void;
}

export interface TramBuiltInfo {
  validators: TramValidator[];
  crossing: { x0: number; x1: number };
  island: boolean;
}

const OPEN_AMBIENT = rgb(0x4a4a4a);
const KERB = rgb(0xd1cdca);
const CONCRETE_SIDE = rgb(0x8e8a84);
const YELLOW_HOOD = rgb(0xf8d91e);
const BLUE_PAD = rgb(0x58bdf0);

const GEN_STEEL: Record<TramGen, RGB> = {
  1: rgb(0x1d3a2f),
  2: rgb(0x3a3f45),
  3: rgb(0x20262c),
};

const GEN_PAVING: Record<TramGen, RGB> = {
  1: rgb(0x9c9994),
  2: rgb(0xaaa7a1),
  3: rgb(0xb9b7b3),
};

/**
 * Computes the yaw, post-row direction and sign-face normal for an angled Tvärbanan stop name sign.
 * Guarantees `postDir.dot(normal) === 0` for both `faceZ = 1` and `faceZ = -1`.
 */
export function tramNameSignTransform(faceZ: 1 | -1): { yaw: number; postDir: Vector3; normal: Vector3 } {
  const yaw = faceZ * 0.35; // 20 degrees toward approaching trams
  const postDir = new Vector3(Math.cos(yaw), 0, Math.sin(yaw));
  const normal = new Vector3(-Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(faceZ).normalize();
  return { yaw, postDir, normal };
}

/** Exact interchange walkway end positions on the tram side (from Opus 5.5 spec table 4.30). */
interface TramInterchangeSpec {
  side: 1 | -1;
  dx: number;
  level: boolean;
}

const TRAM_INTERCHANGE: Record<string, TramInterchangeSpec> = {
  Gullmarsplan: { side: -1, dx: -39, level: true },
  Globen: { side: -1, dx: 42, level: false },
  Årstaberg: { side: 1, dx: 30, level: false },
  Liljeholmen: { side: -1, dx: 22, level: false },
  Alvik: { side: 1, dx: 44, level: true },
  'Sundbybergs centrum': { side: -1, dx: 46, level: false },
  'Solna centrum': { side: 1, dx: -30, level: false },
  'Solna station': { side: 1, dx: 30, level: false },
};

const box = (s: Section, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: RGB | ((p: Vector3) => RGB), cell = 99) =>
  s.lit.box(
    { x: Math.min(x0, x1), y: Math.min(y0, y1), z: Math.min(z0, z1) },
    { x: Math.max(x0, x1), y: Math.max(y0, y1), z: Math.max(z0, z1) },
    color,
    [],
    cell,
  );

/** Draws a minimalist tram front pictogram inside `(x, y, size)`. */
export function drawTramGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color = '#ffffff'): void {
  const s = size;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.08);
  // Pantograph V on top.
  ctx.beginPath();
  ctx.moveTo(x + s * 0.28, y + s * 0.12);
  ctx.lineTo(x + s * 0.72, y + s * 0.12);
  ctx.moveTo(x + s * 0.5, y + s * 0.12);
  ctx.lineTo(x + s * 0.5, y + s * 0.24);
  ctx.stroke();
  // Rounded tram body.
  ctx.beginPath();
  ctx.roundRect(x + s * 0.18, y + s * 0.24, s * 0.64, s * 0.58, s * 0.12);
  ctx.stroke();
  // Windscreen cutout bar & twin headlights.
  ctx.fillRect(x + s * 0.26, y + s * 0.34, s * 0.48, s * 0.20);
  ctx.beginPath();
  ctx.arc(x + s * 0.34, y + s * 0.68, s * 0.055, 0, Math.PI * 2);
  ctx.arc(x + s * 0.66, y + s * 0.68, s * 0.055, 0, Math.PI * 2);
  ctx.fill();
  // Track rails below.
  ctx.beginPath();
  ctx.moveTo(x + s * 0.30, y + s * 0.84);
  ctx.lineTo(x + s * 0.20, y + s * 0.96);
  ctx.moveTo(x + s * 0.70, y + s * 0.84);
  ctx.lineTo(x + s * 0.80, y + s * 0.96);
  ctx.stroke();
  ctx.restore();
}

/** Stop name board: charcoal `#2f333b` with orange `#e08100` top bar, or Globen all-black, or Gen 2 brushed metal caps. */
function tramNameSign(name: string, direction: string, spec: TramStopSpec): CanvasSign {
  return createCanvasSign(768, 160, (ctx, w, h) => {
    if (spec.oldSign) {
      ctx.fillStyle = '#14161a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f2f3f5';
      fitText(ctx, name, w - 48, 700, 74, FONT);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, w / 2, h / 2);
      return;
    }
    if (spec.capsSign) {
      ctx.fillStyle = '#8b9096';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#383d44';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#1d2024';
      const upper = name.toUpperCase();
      fitText(ctx, upper, w - 48, 800, 62, FONT);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(upper, w / 2, h / 2 + 2);
      return;
    }
    ctx.fillStyle = '#2f333b';
    ctx.fillRect(0, 0, w, h);
    // 8% orange Tvärbanan strip along the top edge.
    ctx.fillStyle = '#e08100';
    ctx.fillRect(0, 0, w, Math.round(h * 0.09));
    // Tram pictogram badge left.
    drawTramGlyph(ctx, 20, 30, 88, '#ffffff');
    // Stop name.
    ctx.fillStyle = '#ffffff';
    fitText(ctx, name, w - 150, 700, 56, FONT);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(name, 126, 86);
    // Direction line below with orange route pill.
    ctx.fillStyle = '#e08100';
    ctx.beginPath();
    ctx.roundRect(126, 104, 46, 32, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 22px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('30', 149, 121);
    ctx.fillStyle = '#f2c518';
    ctx.font = `600 26px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(direction, 184, 121);
  });
}

/** Square charcoal track-number sign (`SPÅR` / yellow `TRACK` + white number in white circle). */
function trackSquareSign(trackNo: number): CanvasSign {
  return createCanvasSign(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2f333b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e08100';
    ctx.fillRect(0, 0, w, 14);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 32px ${FONT}`;
    ctx.fillText('SPÅR', w / 2, 44);
    ctx.fillStyle = '#f2c518';
    ctx.font = `600 24px ${FONT}`;
    ctx.fillText('TRACK', w / 2, 74);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(w / 2, 168, 64, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 84px ${FONT}`;
    ctx.fillText(`${trackNo}`, w / 2, 172);
  });
}

/** Live departure board for a tram platform (Gen 1/2 amber LED or Gen 3 blue-on-dark TFT). */
function createTramBoard(gen: TramGen, trackNo: number, direction: string, boardingNote?: boolean): {
  sign: CanvasSign;
  draw: (rows: DepartureRow[], notice?: DepartureNotice | null, banner?: string) => void;
} {
  const tft = gen === 3;
  const sign = createCanvasSign(768, 384);
  const draw = (rows: DepartureRow[], notice?: DepartureNotice | null, banner?: string) => {
    redraw(sign, (ctx, w, h) => {
      // Top third: SL charcoal header with orange strip, direction & track number.
      const headH = 112;
      ctx.fillStyle = '#2f333b';
      ctx.fillRect(0, 0, w, headH);
      ctx.fillStyle = '#e08100';
      ctx.fillRect(0, 0, w, 12);
      drawTramGlyph(ctx, 18, 22, 72, '#ffffff');
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      fitText(ctx, direction, w - 260, 700, 40, FONT);
      ctx.fillText(direction, 104, 58);
      ctx.fillStyle = '#f2c518';
      ctx.font = `600 22px ${FONT}`;
      ctx.fillText('Tvärbanan', 104, 92);
      // Track badge right.
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right';
      ctx.font = `700 22px ${FONT}`;
      ctx.fillText('SPÅR', w - 82, 48);
      ctx.fillStyle = '#f2c518';
      ctx.font = `600 18px ${FONT}`;
      ctx.fillText('TRACK', w - 82, 72);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(w - 42, 62, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = `800 32px ${FONT}`;
      ctx.fillText(`${trackNo}`, w - 42, 64);

      // Lower display area.
      ctx.fillStyle = tft ? '#22262b' : '#060607';
      ctx.fillRect(0, headH, w, h - headH);
      if (banner) {
        ctx.fillStyle = '#b42318';
        ctx.fillRect(0, headH, w, 40);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        fitText(ctx, banner, w - 32, 700, 22, FONT);
        ctx.fillText(banner, 16, headH + 21);
      }
      const startY = headH + (banner ? 66 : 38);
      const mine = rows.filter((r) => r.track === trackNo).slice(0, 3);
      if (!mine.length) {
        ctx.fillStyle = tft ? '#7fb4e6' : '#ffb027';
        ctx.font = `600 30px ${tft ? FONT : MONO}`;
        ctx.textAlign = 'center';
        ctx.fillText(notice?.title ?? 'Ingen avgång just nu', w / 2, headH + 125);
      } else {
        mine.forEach((row, idx) => {
          const y = startY + idx * 72;
          if (tft) {
            ctx.fillStyle = '#e08100';
            ctx.beginPath();
            ctx.roundRect(22, y - 22, 58, 42, 6);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.font = `800 28px ${FONT}`;
            ctx.fillText(row.line, 51, y);
            ctx.fillStyle = '#7fb4e6';
            ctx.textAlign = 'left';
            fitText(ctx, row.destination, w - 260, 600, 34, FONT);
            ctx.fillText(row.destination, 96, y);
            ctx.textAlign = 'right';
            ctx.fillStyle = '#e8f1fa';
            ctx.font = `700 34px ${FONT}`;
            ctx.fillText(row.eta, w - 24, y);
          } else {
            ctx.fillStyle = '#ffb027';
            ctx.font = `700 36px ${MONO}`;
            ctx.textAlign = 'left';
            ctx.fillText(row.line, 24, y);
            fitText(ctx, row.destination, w - 240, 700, 34, MONO);
            ctx.fillText(row.destination, 96, y);
            ctx.textAlign = 'right';
            ctx.font = `700 34px ${MONO}`;
            ctx.fillText(row.eta, w - 24, y);
          }
        });
      }
      if (boardingNote) {
        ctx.fillStyle = '#181c22';
        ctx.fillRect(0, h - 42, w, 42);
        ctx.fillStyle = '#f2c518';
        ctx.textAlign = 'center';
        ctx.font = `600 20px ${FONT}`;
        ctx.fillText('Linje 31 går med en vagn. Gå till plattformens främre del.', w / 2, h - 20);
      }
    });
  };
  draw([]);
  return { sign, draw };
}

/** Round white Stockholm tram stop clock (Ø 0.70 m) with black hands and red second hand. */
function drawTramClock(sign: CanvasSign, clock: ClockFace): void {
  redraw(sign, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2, r = w * 0.45;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#20262c';
    ctx.beginPath();
    ctx.arc(cx, cy, r + 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4f4f0';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#181a1e';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.lineWidth = i % 3 === 0 ? 7 : 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
      ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
      ctx.stroke();
    }
    const hand = (angle: number, len: number, width: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
      ctx.stroke();
    };
    hand(((clock.hour % 12) + clock.minute / 60) * (Math.PI / 6) - Math.PI / 2, r * 0.55, 8, '#181a1e');
    hand((clock.minute + clock.second / 60) * (Math.PI / 30) - Math.PI / 2, r * 0.76, 6, '#181a1e');
    hand(clock.second * (Math.PI / 30) - Math.PI / 2, r * 0.82, 3, '#d62424');
  });
}

function buildTramClock(s: Section, pos: Vector3): CanvasSign {
  const sign = createCanvasSign(256, 256);
  sign.material.transparent = true;
  drawTramClock(sign, { hour: 12, minute: 0, second: 0 });
  place(s, sign, 0.70, 0.70, pos, new Vector3(1, 0, 0));
  place(s, sign, 0.70, 0.70, pos, new Vector3(-1, 0, 0));
  return sign;
}

/** Transfer pole emblem sign (blue `T`, pink `J`, or both at Sundbyberg). */
function transferPoleSign(marks: Array<'T' | 'J'>, label: string): CanvasSign {
  return createCanvasSign(512, 192, (ctx, w, h) => {
    ctx.fillStyle = '#f2f3f5';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1d242e';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    marks.forEach((m, idx) => {
      const cx = 74 + idx * 102;
      const color = m === 'J' ? '#d6418a' : '#1c63c4';
      ctx.strokeStyle = color;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, h / 2, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 54px ${FONT}`;
      ctx.fillText(m, cx, h / 2 + 3);
    });
    const tx = 74 + marks.length * 102 - 20;
    ctx.fillStyle = '#14181e';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    fitText(ctx, label, w - tx - 24, 700, 44, FONT);
    ctx.fillText(label, tx, h / 2);
  });
}

/** Interactive yellow-hooded SL ticket validator post (no ticket gates on Tvärbanan!). */
function addValidatorPost(
  s: Section,
  physics: Physics,
  x: number,
  z: number,
  facingZ: 1 | -1,
  validators: TramValidator[],
): void {
  const y0 = PLATFORM_Y;
  // Charcoal pedestal: dark lower base `#21242b`, lighter charcoal shaft `#3b424c`.
  box(s, x - 0.16, x + 0.16, y0, y0 + 0.62, z - 0.11, z + 0.11, rgb(0x21242b));
  box(s, x - 0.16, x + 0.16, y0 + 0.62, y0 + 1.95, z - 0.11, z + 0.11, rgb(0x3b424c));
  // Iconic bright yellow hood `#f8d91e` projecting 6 cm toward the passenger at 0.62..1.18 m.
  const hz0 = facingZ > 0 ? z + 0.08 : z - 0.17;
  const hz1 = facingZ > 0 ? z + 0.17 : z - 0.08;
  box(s, x - 0.17, x + 0.17, y0 + 1.12, y0 + 1.19, hz0, hz1, YELLOW_HOOD);
  for (const dx of [-0.17, 0.14]) box(s, x + dx, x + dx + 0.03, y0 + 0.64, y0 + 1.18, hz0, hz1, YELLOW_HOOD);
  // Light-blue contactless card reader pad `#58bdf0`.
  const padZ = z + facingZ * 0.116;
  box(s, x - 0.065, x + 0.065, y0 + 0.72, y0 + 0.85, Math.min(padZ, padZ + facingZ * 0.014), Math.max(padZ, padZ + facingZ * 0.014), BLUE_PAD);
  // Dynamic status screen + top instructional face ("Börja din resa här" / yellow English).
  const face = createCanvasSign(160, 420);
  const drawFace = (state: 'idle' | 'ok' | 'err') => {
    redraw(face, (ctx, w, h) => {
      ctx.fillStyle = '#3b424c';
      ctx.fillRect(0, 0, w, h);
      // White roundel near top.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(w / 2, 56, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(w / 2 - 20, 52, 40, 8);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 17px ${FONT}`;
      ctx.fillText('Börja din', w / 2, 114);
      ctx.fillText('resa här', w / 2, 134);
      ctx.fillStyle = '#f2c518';
      ctx.font = `600 14px ${FONT}`;
      ctx.fillText('Start your', w / 2, 160);
      ctx.fillText('journey here', w / 2, 178);
      // Screen box (`#758697` idle, bright green `#20b25a` on tap).
      ctx.fillStyle = state === 'ok' ? '#20b25a' : state === 'err' ? '#d93025' : '#758697';
      ctx.fillRect(20, 224, w - 40, 86);
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 18px ${FONT}`;
      ctx.fillText(state === 'ok' ? 'Trevlig' : state === 'err' ? 'Ej giltig' : 'Blipp', w / 2, 256);
      if (state === 'ok') ctx.fillText('resa!', w / 2, 282);
    });
  };
  drawFace('idle');
  place(s, face, 0.28, 0.78, new Vector3(x, y0 + 1.46, z + facingZ * 0.118), new Vector3(0, 0, facingZ));
  physics.box({ x: x - 0.18, y: y0, z: z - 0.14 }, { x: x + 0.18, y: y0 + 2.0, z: z + 0.14 });
  validators.push({
    pos: new Vector3(x, y0 + 1.0, z + facingZ * 0.2),
    flash: (ok: boolean) => {
      drawFace(ok ? 'ok' : 'err');
      setTimeout(() => drawFace('idle'), 2000);
    },
  });
}

function tramShelterPoster(): CanvasSign {
  return cachedCanvasSign('tram-shelter-poster', 256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#f2f3f0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2f333b';
    ctx.fillRect(0, 0, w, 66);
    ctx.fillStyle = '#e08100';
    ctx.fillRect(0, 0, w, 10);
    drawTramGlyph(ctx, 14, 16, 40, '#ffffff');
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 22px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Tvärbanan', 64, 38);
    // Line 30 & 31 badges.
    for (const [bx, num] of [[182, '30'], [218, '31']] as const) {
      ctx.fillStyle = '#e08100';
      ctx.beginPath();
      ctx.roundRect(bx, 22, 30, 28, 5);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = `800 17px ${FONT}`;
      ctx.fillText(num, bx + 15, 37);
    }
    // Clean schematic orange line with transfer dots.
    ctx.strokeStyle = '#e08100';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(46, 98);
    ctx.lineTo(46, 344);
    ctx.moveTo(46, 260);
    ctx.lineTo(148, 304);
    ctx.stroke();
    const stops: Array<[string, number, string?]> = [
      ['Sickla', 98],
      ['Gullmarsplan', 136, '#2e8b57'],
      ['Globen', 164, '#2e8b57'],
      ['Årstaberg', 192, '#d6418a'],
      ['Liljeholmen', 220, '#d7263d'],
      ['Alvik', 248, '#2e8b57'],
      ['Sundbyberg', 296, '#1c63c4'],
      ['Solna station', 344, '#d6418a'],
    ];
    ctx.textAlign = 'left';
    ctx.font = `600 14px ${FONT}`;
    for (const [label, y, dot] of stops) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#e08100';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(46, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1d242e';
      ctx.fillText(label, 62, y + 1);
      if (dot) {
        ctx.fillStyle = dot;
        ctx.beginPath();
        ctx.arc(218, y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#1d242e';
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('31 Bromma', 156, 305);
  });
}

/** Three generations of Tvärbanan platform shelters + timber/upswept/flat variants. */
function addTramShelter(
  s: Section,
  physics: Physics,
  x: number,
  zBack: number,
  faceZ: 1 | -1,
  spec: TramStopSpec,
): void {
  const steel = GEN_STEEL[spec.gen];
  const y0 = PLATFORM_Y;
  const kind = spec.shelterKind ?? (spec.gen === 2 ? 'upswept' : 'standard');
  const len = kind === 'upswept' ? 6.2 : 5.0;
  const half = len / 2;
  const depth = kind === 'upswept' ? 2.1 : 1.6;
  const zFront = zBack + faceZ * depth;
  const roofH = 2.55;
  const glassColor = spec.gen === 3 ? rgb(0x8899a4) : rgb(0x7c9098);

  // Back wall frame & posts.
  const posts = kind === 'upswept' ? [x - half + 0.8, x + half - 0.8] : [x - half, x - half / 3, x + half / 3, x + half];
  for (const px of posts) {
    box(s, px - 0.045, px + 0.045, y0, y0 + roofH, zBack - 0.045, zBack + 0.045, steel);
  }
  // Back wall panel (dark brown timber for Johannesfred, framed glass otherwise).
  if (kind === 'timber') {
    box(s, x - half, x + half, y0 + 0.08, y0 + roofH - 0.05, zBack - 0.05, zBack + 0.05, rgb(0x4a3a2e));
  } else {
    box(s, x - half, x + half, y0 + 0.12, y0 + 0.22, zBack - 0.03, zBack + 0.03, steel);
    box(s, x - half, x + half, y0 + roofH - 0.08, y0 + roofH, zBack - 0.03, zBack + 0.03, steel);
    // Tinted glass back wall (solid low-opacity proxy via lit recessed panel or slim mullions + dotted Gen 3 band).
    box(s, x - half + 0.05, x + half - 0.05, y0 + 0.22, y0 + roofH - 0.08, zBack - 0.012, zBack + 0.012, glassColor);
    if (spec.gen === 3) {
      for (const gy of [0.95, 1.55]) box(s, x - half + 0.06, x + half - 0.06, y0 + gy, y0 + gy + 0.07, zBack - 0.018, zBack + 0.018, rgb(0xdde2e6));
    }
  }
  physics.box({ x: x - half, y: y0, z: zBack - 0.08 }, { x: x + half, y: y0 + roofH, z: zBack + 0.08 });

  // End ad / route-map vitrine box (1.2 × 1.75 m) on one end of standard/gen-3 shelters.
  if (kind !== 'upswept') {
    const ex = x + half;
    const zMid = (zBack + zFront) / 2;
    box(s, ex - 0.07, ex + 0.07, y0 + 0.35, y0 + 2.15, zMid - 0.62, zMid + 0.62, steel);
    const poster = tramShelterPoster();
    place(s, poster, 1.04, 1.60, new Vector3(ex + 0.082, y0 + 1.25, zMid), new Vector3(1, 0, 0));
    place(s, poster, 1.04, 1.60, new Vector3(ex - 0.082, y0 + 1.25, zMid), new Vector3(-1, 0, 0));
    physics.box({ x: ex - 0.1, y: y0, z: Math.min(zBack, zFront) }, { x: ex + 0.1, y: y0 + 2.2, z: Math.max(zBack, zFront) });
  }

  // Roof: Gen 1 arched barrel, Gen 2 upswept 8° cantilevered dark roof, Gen 3 10 glass lamella blades!
  if (spec.gen === 3) {
    box(s, x - half - 0.15, x + half + 0.15, y0 + roofH, y0 + roofH + 0.08, Math.min(zBack, zFront) - 0.15, Math.max(zBack, zFront) + 0.15, steel);
    for (let i = 0; i < 10; i++) {
      const lx = x - half + ((i + 0.5) * len) / 10;
      box(s, lx - 0.12, lx + 0.12, y0 + roofH + 0.02, y0 + roofH + 0.14, Math.min(zBack, zFront) - 0.1, Math.max(zBack, zFront) + 0.1, rgb(0xb8c8cf));
    }
  } else if (kind === 'upswept') {
    // Tilted 8° upward toward the track with dark underside `#2a2d31`.
    for (let k = 0; k < 4; k++) {
      const f0 = k / 4, f1 = (k + 1) / 4;
      const za = zBack + faceZ * (depth * f0 - 0.2);
      const zb = zBack + faceZ * (depth * f1 + 0.25);
      const yLift = ((f0 + f1) * 0.5) * 0.32;
      box(s, x - half - 0.2, x + half + 0.2, y0 + roofH + yLift, y0 + roofH + yLift + 0.09, za, zb, rgb(0x2a2d31));
    }
  } else if (spec.gen === 1 && kind === 'standard') {
    // Gen 1 bottle-green frame with gently vaulted pale grey underside `#c9ccc9`.
    box(s, x - half - 0.1, x + half + 0.1, y0 + roofH, y0 + roofH + 0.08, Math.min(zBack, zFront) - 0.1, Math.max(zBack, zFront) + 0.1, steel);
    box(s, x - half, x + half, y0 + roofH + 0.06, y0 + roofH + 0.24, Math.min(zBack, zFront) + 0.2, Math.max(zBack, zFront) - 0.2, rgb(0xc9ccc9));
  } else {
    // Flat dark-green canopy (Alviks strand / timber).
    box(s, x - half - 0.1, x + half + 0.1, y0 + roofH, y0 + roofH + 0.10, Math.min(zBack, zFront) - 0.1, Math.max(zBack, zFront) + 0.1, steel);
  }

  // Evening luminous strip under roof + shelter bench.
  const zLight = zBack + faceZ * 0.55;
  s.unlit.box({ x: x - half + 0.4, y: y0 + roofH - 0.04, z: zLight - 0.05 }, { x: x + half - 0.4, y: y0 + roofH, z: zLight + 0.05 }, spec.gen === 1 ? rgb(0xffe8c2) : rgb(0xf2f6fa));
  s.light(x, y0 + roofH - 0.25, zLight, spec.gen === 1 ? rgb(0xffe4b8) : rgb(0xeef4fa), 0.7, 7);

  // Shelter bench (0.45 m high).
  const zBench = zBack + faceZ * 0.42;
  const benchColor = spec.gen === 1 ? rgb(0xa47a4c) : rgb(0x464b52);
  box(s, x - 1.4, x + 1.4, y0 + 0.42, y0 + 0.48, zBench - 0.20, zBench + 0.20, benchColor);
  for (const bx of [x - 1.1, x + 1.1]) box(s, bx - 0.04, bx + 0.04, y0, y0 + 0.42, zBench - 0.14, zBench + 0.14, steel);
}

/** Three generations of platform lamps: Gen 1 curved gooseneck bell lantern, Gen 2 charcoal arm, Gen 3 L-mast LED. */
function addTramLamp(s: Section, x: number, z: number, faceZ: 1 | -1, gen: TramGen, twin = false): void {
  const steel = GEN_STEEL[gen];
  const y0 = PLATFORM_Y;
  const h = gen === 3 ? 4.2 : 4.5;
  const pole = new CylinderGeometry(0.055, 0.075, h, 8);
  s.lit.geometry(pole, new Matrix4().setPosition(x, y0 + h / 2, z), steel);
  pole.dispose();
  if (gen === 1) {
    // Curved gooseneck bottle-green arm + wide flared bell shade + warm 3000 K bulb (optional twin heads in Årstadal).
    const heads = twin ? [-0.32, 0.32] : [0];
    const segs = 5;
    for (let k = 0; k < segs; k++) {
      const t0 = k / segs, t1 = (k + 1) / segs;
      const za = z + faceZ * (t0 * 0.92), zb = z + faceZ * (t1 * 0.92);
      const ya = y0 + h + Math.sin(t0 * Math.PI) * 0.32;
      const yb = y0 + h + Math.sin(t1 * Math.PI) * 0.32;
      box(s, x - 0.032, x + 0.032, Math.min(ya, yb) - 0.03, Math.max(ya, yb) + 0.03, za, zb, steel);
    }
    if (twin) box(s, x - 0.34, x + 0.34, y0 + h - 0.03, y0 + h + 0.03, z + faceZ * 0.89, z + faceZ * 0.95, steel);
    for (const dx of heads) {
      const hx = x + dx, hz = z + faceZ * 0.92;
      const bell = new CylinderGeometry(0.06, 0.34, 0.20, 12);
      s.lit.geometry(bell, new Matrix4().setPosition(hx, y0 + h - 0.11, hz), steel);
      bell.dispose();
      s.unlit.box({ x: hx - 0.12, y: y0 + h - 0.24, z: hz - 0.12 }, { x: hx + 0.12, y: y0 + h - 0.18, z: hz + 0.12 }, rgb(0xffe0a6));
    }
    s.light(x, y0 + h - 0.45, z + faceZ * 0.92, rgb(0xffdfa0), 1.1, 13);
  } else if (gen === 2) {
    // Straight charcoal pole with upswept curved top arm + neutral 4000 K fixture.
    box(s, x - 0.035, x + 0.035, y0 + h - 0.06, y0 + h + 0.04, z, z + faceZ * 0.75, steel);
    box(s, x - 0.12, x + 0.12, y0 + h - 0.10, y0 + h + 0.02, z + faceZ * 0.60, z + faceZ * 0.95, steel);
    s.unlit.box({ x: x - 0.09, y: y0 + h - 0.13, z: z + faceZ * 0.64 }, { x: x + 0.09, y: y0 + h - 0.09, z: z + faceZ * 0.91 }, rgb(0xf2f6fa));
    s.light(x, y0 + h - 0.4, z + faceZ * 0.78, rgb(0xeef4fa), 1.1, 13);
  } else {
    // Gen 3 sleek L-shaped near-black mast with flat slim LED head.
    box(s, x - 0.04, x + 0.04, y0 + h - 0.06, y0 + h + 0.02, z, z + faceZ * 1.05, steel);
    s.unlit.box({ x: x - 0.08, y: y0 + h - 0.08, z: z + faceZ * 0.55 }, { x: x + 0.08, y: y0 + h - 0.05, z: z + faceZ * 1.02 }, rgb(0xf4f8fc));
    s.light(x, y0 + h - 0.35, z + faceZ * 0.78, rgb(0xf0f6fc), 1.1, 13);
  }
}

/** Perforated metal screen texture (`#2c5546` green for Gen 1 back screens, `#7f858a` grey for Sundbyberg center fence). */
function perforatedFenceSign(hex = '#2c5546'): CanvasSign {
  return cachedCanvasSign(
    `tram-perf-fence-${hex}`,
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = hex;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'destination-out';
      for (let y = 8; y < h; y += 14) {
        for (let x = 8 + ((y / 14) % 2) * 7; x < w; x += 14) {
          ctx.beginPath();
          ctx.arc(x, y, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    },
    (sign) => {
      sign.material.transparent = true;
      sign.material.alphaTest = 0.25;
    },
  );
}

/** Galvanized diamond chain-link wire mesh texture (`#9aa0a3`, transparent alpha, shared across stops & Bromma fence). */
export function galvanizedMeshSign(): CanvasSign {
  return cachedCanvasSign(
    'tram-galv-mesh',
    128,
    128,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = '#9aa0a3';
      ctx.lineWidth = 3.2;
      const step = 16;
      ctx.beginPath();
      for (let k = -h; k <= w + h; k += step) {
        ctx.moveTo(k, 0);
        ctx.lineTo(k + h, h);
        ctx.moveTo(k + h, 0);
        ctx.lineTo(k, h);
      }
      ctx.stroke();
    },
    (sign) => {
      sign.material.transparent = true;
      sign.material.alphaTest = 0.15;
    },
  );
}

/** Gen 1 green perforated-sheet wind screens along the back edge of side platforms (`#2c5546`, 1.15 m x 1.2 m bays). */
function addTramBackFence(s: Section, x0: number, x1: number, z: number, gapCenter?: number, gapHalf = 0): void {
  const y0 = PLATFORM_Y;
  const h = 1.15;
  const frame = rgb(0x1d3a2f);
  const perf = perforatedFenceSign('#2c5546');
  for (let x = x0; x + 1.15 <= x1; x += 1.25) {
    const mid = x + 0.6;
    if (gapCenter !== undefined && Math.abs(mid - gapCenter) < gapHalf) continue;
    // Square tube frame posts & top/bottom rails.
    box(s, x, x + 0.05, y0, y0 + h, z - 0.025, z + 0.025, frame);
    box(s, x + 1.2, x + 1.25, y0, y0 + h, z - 0.025, z + 0.025, frame);
    box(s, x, x + 1.25, y0 + h - 0.04, y0 + h, z - 0.025, z + 0.025, frame);
    box(s, x, x + 1.25, y0 + 0.08, y0 + 0.12, z - 0.025, z + 0.025, frame);
    place(s, perf, 1.14, h - 0.16, new Vector3(mid, y0 + h * 0.5 + 0.02, z + 0.015), new Vector3(0, 0, 1));
    place(s, perf, 1.14, h - 0.16, new Vector3(mid, y0 + h * 0.5 + 0.02, z - 0.015), new Vector3(0, 0, -1));
  }
}

/** Fence or bollards between tracks (`mesh`, `perforated`, `picket`, `bollards`, `rail`, `none`). */
function addTramFence(s: Section, x0: number, x1: number, z: number, kind: TramStopSpec['fence'], gen: TramGen): void {
  if (kind === 'none' || x1 <= x0 + 0.5) return;
  const y0 = TRAM_RAIL_Y;
  if (kind === 'bollards') {
    for (let x = Math.ceil(x0 / 2.4) * 2.4; x <= x1; x += 2.4) {
      const b = new CylinderGeometry(0.055, 0.055, 1.15, 8);
      s.lit.geometry(b, new Matrix4().setPosition(x, y0 + 0.575, z), rgb(0x12151a));
      b.dispose();
    }
    return;
  }
  if (kind === 'mesh' || kind === 'perforated') {
    const h = kind === 'mesh' ? 1.2 : 1.15;
    const postColor = kind === 'mesh' ? rgb(0x8d9398) : rgb(0x4c5258);
    const panelSign = kind === 'mesh' ? galvanizedMeshSign() : perforatedFenceSign('#7f858a');
    box(s, x0, x1, y0 + h - 0.04, y0 + h, z - 0.02, z + 0.02, postColor);
    box(s, x0, x1, y0 + 0.08, y0 + 0.12, z - 0.02, z + 0.02, postColor);
    const step = 2.4;
    for (let x = x0; x < x1 - 0.2; x += step) {
      const xb = Math.min(x1, x + step);
      const w = xb - x;
      const mid = (x + xb) * 0.5;
      box(s, x - 0.025, x + 0.025, y0, y0 + h, z - 0.025, z + 0.025, postColor);
      place(s, panelSign, w - 0.05, h - 0.16, new Vector3(mid, y0 + h * 0.5 + 0.02, z + 0.012), new Vector3(0, 0, 1));
      place(s, panelSign, w - 0.05, h - 0.16, new Vector3(mid, y0 + h * 0.5 + 0.02, z - 0.012), new Vector3(0, 0, -1));
    }
    box(s, x1 - 0.025, x1 + 0.025, y0, y0 + h, z - 0.025, z + 0.025, postColor);
    return;
  }
  const color = kind === 'picket' ? rgb(0x1a1d22) : GEN_STEEL[gen];
  const h = 1.1;
  box(s, x0, x1, y0 + h - 0.05, y0 + h, z - 0.025, z + 0.025, color);
  box(s, x0, x1, y0 + 0.25, y0 + 0.30, z - 0.02, z + 0.02, color);
  const step = kind === 'picket' ? 0.24 : 3.0;
  for (let x = x0; x <= x1; x += step) {
    const r = kind === 'picket' ? 0.012 : 0.025;
    box(s, x - r, x + r, y0, y0 + h, z - r, z + r, color);
  }
}

/** Level rubber-mat pedestrian crossing across both tracks with yellow-and-dark-green warning posts. */
function addTramCrossing(s: Section, physics: Physics, x: number, zSpan: number): void {
  const y = TRAM_RAIL_Y;
  // Black rubber crossing panels between and beside rails, with crisp white borders.
  box(s, x - 1.5, x + 1.5, y - 0.05, y + 0.015, -zSpan, zSpan, rgb(0x3a3c3f));
  for (const dx of [-1.45, 1.45]) box(s, x + dx - 0.06, x + dx + 0.06, y + 0.01, y + 0.02, -zSpan, zSpan, rgb(0xe8eae6));
  physics.box({ x: x - 1.7, y: y - 0.3, z: -zSpan - 1 }, { x: x + 1.7, y: y + 0.015, z: zSpan + 1 });
  // Striped dark-green and yellow crossing warning posts (`#1a2e27` & `#fcde00`).
  for (const side of [-1, 1]) {
    const pz = side * (zSpan + 0.35);
    for (const dx of [-1.6, 1.6]) {
      const px = x + dx;
      for (let k = 0; k < 5; k++) {
        box(s, px - 0.055, px + 0.055, y + k * 0.42, y + (k + 1) * 0.42, pz - 0.055, pz + 0.055, k % 2 ? rgb(0xfcde00) : rgb(0x1a2e27));
      }
      // Small yellow warning diamond on one post per side.
      if (dx > 0) box(s, px - 0.03, px + 0.03, y + 2.1, y + 2.42, pz - 0.16, pz + 0.16, rgb(0xfcde00));
    }
  }
}

/**
 * Builds the tram-side interchange access (level portal at Gullmarsplan/Alvik, or glass stairwell pavilion + lift +
 * blue T / pink J pole sign at the other 6 interchanges) and returns the `WalkwayEnd`s for each partner station.
 */
function buildTramInterchange(
  s: Section,
  physics: Physics,
  net: Network,
  index: number,
  cx: number,
  spec: TramStopSpec,
  partners: Array<{ to: number; named: boolean }>,
  zones: Zone[],
): Array<{ to: number; end: WalkwayEnd; named: boolean }> {
  if (!partners.length) return [];
  const def = net.stations[index];
  const ic = TRAM_INTERCHANGE[def.name] ?? { side: 1 as const, dx: 30, level: false };
  const steel = GEN_STEEL[spec.gen];
  const wx = cx + ic.dx;
  const side = ic.side;
  const island = isIslandTramStop(spec);
  const edgeOut = island ? TRAM_GAUGE.island.trackZ + 2.8 : TRAM_GAUGE.side.edge + TRAM_GAUGE.side.depth;
  const pz = side * (edgeOut + 1.8);
  const outVec = new Vector3(0, 0, side);

  // Tall transfer sign pole (`T` / `J`) clearly visible from the tram windows!
  const marks: Array<'T' | 'J'> = [];
  for (const p of partners) {
    const pLine = net.lines[net.stations[p.to].line];
    const m = pLine.mode === 'rail' ? 'J' : 'T';
    if (!marks.includes(m)) marks.push(m);
  }
  const label = marks.length > 1 ? 'T-bana · Pendeltåg' : marks[0] === 'J' ? 'Pendeltåg' : 'Tunnelbana';
  const signX = wx - 2.2;
  const signZ = side * (edgeOut + 0.4);
  const pole = new CylinderGeometry(0.06, 0.07, 4.4, 8);
  s.lit.geometry(pole, new Matrix4().setPosition(signX, PLATFORM_Y + 2.2, signZ), steel);
  pole.dispose();
  const poleSign = transferPoleSign(marks, label);
  place(s, poleSign, 1.6, 0.6, new Vector3(signX, PLATFORM_Y + 3.85, signZ), new Vector3(0, 0, -side));
  place(s, poleSign, 1.6, 0.6, new Vector3(signX, PLATFORM_Y + 3.85, signZ), new Vector3(0, 0, side));

  const ends: Array<{ to: number; end: WalkwayEnd; named: boolean }> = [];
  if (ic.level) {
    // Level concrete/steel portal opening directly into the walkway (Gullmarsplan & Alvik).
    const portalZ = side * (edgeOut + 2.2);
    const doorY = TRAM_RAIL_Y;
    // Walkable paved approach from platform/crossing to the level portal.
    box(s, wx - 2.6, wx + 2.6, doorY - 0.3, doorY, Math.min(side * edgeOut, portalZ), Math.max(side * edgeOut, portalZ), rgb(0x9a9791));
    physics.box({ x: wx - 2.6, y: doorY - 0.4, z: Math.min(side * edgeOut, portalZ) }, { x: wx + 2.6, y: doorY, z: Math.max(side * edgeOut, portalZ) });
    // Portal surround frame.
    const fz0 = portalZ - side * 0.25, fz1 = portalZ + side * 0.25;
    for (const dx of [-1.75, 1.75]) box(s, wx + dx - 0.35, wx + dx + 0.35, doorY, doorY + 3.8, fz0, fz1, rgb(0x7c7a74));
    box(s, wx - 2.1, wx + 2.1, doorY + WALKWAY.height, doorY + 3.8, fz0, fz1, rgb(0x7c7a74));
    place(s, poleSign, 2.2, 0.72, new Vector3(wx, doorY + WALKWAY.height + 0.38, portalZ - side * 0.28), new Vector3(0, 0, -side));
    const end: WalkwayEnd = { door: new Vector3(wx, doorY, portalZ), u: outVec, side: 1, wall: 0.25 };
    const p = partners[0];
    buildWalkway(s, physics, end, `${label} · ${net.stations[p.to].name}`, 'tram');
    zones.push(...walkwayZones(end, index, `${def.name} · ${label}`));
    ends.push({ to: p.to, end, named: p.named });
    return ends;
  }

  // Standard glass stairwell pavilion (2.8 × 7.5 × 2.9 m) + glass lift box (1.8 × 1.8 × 3.4 m) + underground landing at y = -2.64!
  const drop = 3.74;
  const lowY = PLATFORM_Y - drop; // -2.64 m: walkway ceiling sits at +0.56 m, cleanly below street y = 0.78!
  const pavZ0 = Math.min(pz - side * 1.4, pz + side * 6.1);
  const pavZ1 = Math.max(pz - side * 1.4, pz + side * 6.1);
  const entranceZ = pz - side * 1.4;
  const farZ = pz + side * 6.1;
  // Walkable connection apron from platform back edge into the pavilion entrance.
  box(s, wx - 2.0, wx + 2.0, PLATFORM_Y - 0.35, PLATFORM_Y, Math.min(side * edgeOut, entranceZ), Math.max(side * edgeOut, entranceZ), GEN_PAVING[spec.gen]);
  physics.box({ x: wx - 2.0, y: PLATFORM_Y - 0.4, z: Math.min(side * edgeOut, entranceZ) }, { x: wx + 2.0, y: PLATFORM_Y, z: Math.max(side * edgeOut, entranceZ) });
  // Glass pavilion roof, steel corner posts & side glazing.
  box(s, wx - 1.55, wx + 1.55, PLATFORM_Y + 2.85, PLATFORM_Y + 3.05, pavZ0 - 0.1, pavZ1 + 0.1, steel);
  for (const px of [wx - 1.45, wx + 1.45]) {
    for (const qz of [pavZ0, (pavZ0 + pavZ1) / 2, pavZ1]) box(s, px - 0.06, px + 0.06, PLATFORM_Y, PLATFORM_Y + 2.9, qz - 0.06, qz + 0.06, steel);
    // Side walls descending down to underground landing so the stair shaft is enclosed.
    box(s, px - 0.12, px + 0.12, lowY - 0.2, PLATFORM_Y + 2.85, pavZ0, pavZ1, rgb(0x8899a4));
    physics.box({ x: px - 0.15, y: lowY, z: pavZ0 }, { x: px + 0.15, y: PLATFORM_Y + 3.0, z: pavZ1 });
  }
  // Back end wall of stairwell above underground doors.
  box(s, wx - 1.55, wx + 1.55, lowY + WALKWAY.height, PLATFORM_Y + 2.9, farZ - 0.15, farZ + 0.15, rgb(0x8899a4));
  physics.box({ x: wx - 1.6, y: lowY + WALKWAY.height, z: farZ - 0.2 }, { x: wx + 1.6, y: PLATFORM_Y + 3.0, z: farZ + 0.2 });
  // Glass elevator shaft beside the stairwell (visual landmark per spec 3.3).
  const lx = wx + 2.6;
  box(s, lx - 0.9, lx + 0.9, PLATFORM_Y, PLATFORM_Y + 3.4, entranceZ, entranceZ + side * 1.8, rgb(0x7c9098));
  for (const ex of [lx - 0.9, lx + 0.9]) for (const ez of [entranceZ, entranceZ + side * 1.8]) {
    box(s, ex - 0.06, ex + 0.06, PLATFORM_Y, PLATFORM_Y + 3.45, ez - 0.06, ez + 0.06, steel);
  }
  box(s, lx - 0.95, lx + 0.95, PLATFORM_Y + 3.35, PLATFORM_Y + 3.5, Math.min(entranceZ, entranceZ + side * 1.8), Math.max(entranceZ, entranceZ + side * 1.8), steel);
  physics.box({ x: lx - 0.95, y: PLATFORM_Y, z: Math.min(entranceZ, entranceZ + side * 1.8) }, { x: lx + 0.95, y: PLATFORM_Y + 3.5, z: Math.max(entranceZ, entranceZ + side * 1.8) });

  // 22 walkable steps descending from entranceZ (y = PLATFORM_Y) to farZ - side * 1.5 (y = lowY).
  const steps = 22;
  const run = 6.0;
  for (let k = 0; k < steps; k++) {
    const f0 = k / steps, f1 = (k + 1) / steps;
    const z0 = entranceZ + side * (f0 * run);
    const z1 = entranceZ + side * (f1 * run);
    const y = PLATFORM_Y - f1 * drop;
    box(s, wx - 1.4, wx + 1.4, y - 0.35, y, z0, z1, rgb(0x8e8b85));
    physics.box({ x: wx - 1.4, y: y - 0.35, z: Math.min(z0, z1) }, { x: wx + 1.4, y, z: Math.max(z0, z1) });
  }
  // Underground landing slab at the foot of the stairs (large enough for 1 or 2 walkway doors!).
  const landZ0 = entranceZ + side * run;
  const landZ1 = farZ + side * 1.6;
  const landHalfX = partners.length > 1 ? 3.2 : 1.5;
  box(s, wx - landHalfX, wx + landHalfX, lowY - 0.4, lowY, landZ0, landZ1, rgb(0x8a867d));
  box(s, wx - landHalfX, wx + landHalfX, lowY + WALKWAY.height, lowY + WALKWAY.height + 0.35, landZ0, landZ1, rgb(0xe9e6de));
  physics.box({ x: wx - landHalfX, y: lowY - 0.4, z: Math.min(landZ0, landZ1) }, { x: wx + landHalfX, y: lowY, z: Math.max(landZ0, landZ1) });
  s.light(wx, lowY + 2.8, (landZ0 + landZ1) / 2, rgb(0xf4f6ff), 0.9, 9);

  // Connect each partner station (1 door normally, 2 doors side-by-side at triple-interchange Sundbybergs centrum!).
  partners.forEach((p, idx) => {
    const pLine = net.lines[net.stations[p.to].line];
    const pLabel = pLine.mode === 'rail' ? 'Pendeltåg' : pLine.name;
    const doorX = partners.length > 1 ? wx + (idx === 0 ? -1.6 : 1.6) : wx;
    const doorU = partners.length > 1 ? new Vector3(idx === 0 ? -1 : 1, 0, 0) : outVec;
    const doorPos = partners.length > 1
      ? new Vector3(wx + (idx === 0 ? -landHalfX : landHalfX), lowY, (landZ0 + landZ1) / 2)
      : new Vector3(doorX, lowY, landZ1);
    const end: WalkwayEnd = { door: doorPos, u: doorU, side: idx === 0 ? 1 : -1, wall: 0.25 };
    buildWalkway(s, physics, end, `${pLabel} · ${net.stations[p.to].name}`, 'tram');
    zones.push(...walkwayZones(end, index, `${def.name} · ${pLabel}`));
    ends.push({ to: p.to, end, named: p.named });
  });
  // Close far wall when doors leave sideways (Sundbyberg triple-interchange).
  if (partners.length > 1) {
    box(s, wx - landHalfX, wx + landHalfX, lowY, lowY + WALKWAY.height + 0.3, landZ1 - 0.2, landZ1 + 0.2, rgb(0xdfe2e0));
    physics.box({ x: wx - landHalfX, y: lowY, z: landZ1 - 0.2 }, { x: wx + landHalfX, y: lowY + WALKWAY.height, z: landZ1 + 0.2 });
  }
  return ends;
}

/** Builds a complete Tvärbanan stop in steps, returning the standard `StationInfo` shape for `World`. */
export function* tramStationSteps(
  physics: Physics,
  net: Network,
  index: number,
  cx: number,
  dry = false,
  osm: OsmPatch | null = null,
): Generator<void, { group: Group; extra: Group[]; info: StationInfo }> {
  const def = net.stations[index];
  const line = net.lines[def.line];
  const spec = def.tramStop!;
  const s = new Section(`tram-${def.name}`, OPEN_AMBIENT, dry, true);
  s.overhead = true;

  const halfL = TRAM_GAUGE.halfL;
  const rampL = TRAM_GAUGE.ramp;
  const island = isIslandTramStop(spec);
  const absZ = (x: number) => tramTrackAbsZ(net, x);
  const trackAbs = island ? TRAM_GAUGE.island.trackZ : TRAM_GAUGE.side.trackZ;
  const zones: Zone[] = [];
  const interactables: Interactable[] = [];
  const validators: TramValidator[] = [];
  const boards: Array<(rows: DepartureRow[], notice?: DepartureNotice | null, banner?: string) => void> = [];
  const clocks: CanvasSign[] = [];
  const platforms = stationPlatforms(line, def);

  // 1. Platforms (66 m + 4 m smooth 1:12 ramps at each end), kerb, 5-groove tactile strip, red stop plate.
  const floorLayer = s.artLayer(tramPavingTexture(spec.gen));
  const tactileLayer = s.artLayer(tramTactileTexture());
  const x0 = cx - halfL, x1 = cx + halfL;
  for (const slab of platforms) {
    // Platform deck & concrete side fascia down to rail level (white vertex tint preserves sunlit paving albedo).
    floorLayer.box({ x: x0, y: PLATFORM_Y - 0.04, z: slab.z0 }, { x: x1, y: PLATFORM_Y, z: slab.z1 }, rgb(0xffffff), ['ny'], 8);
    box(s, x0, x1, TRAM_RAIL_Y - 0.2, PLATFORM_Y - 0.04, slab.z0, slab.z1, CONCRETE_SIDE, 12);
    physics.box({ x: x0, y: TRAM_RAIL_Y - 0.3, z: slab.z0 }, { x: x1, y: PLATFORM_Y, z: slab.z1 });
    // Platform zone for HUD location & boarding checks.
    zones.push({ min: { x: x0 - rampL, y: TRAM_RAIL_Y - 0.2, z: slab.z0 - 0.3 }, max: { x: x1 + rampL, y: PLATFORM_Y + 4, z: slab.z1 + 0.3 }, station: index, area: 'platform', label: def.name });

    // Light granite kerb (0.40 m) + longitudinal 5-groove tactile strip (0.30 m, 0.75 m in from edge) + red stop plate.
    for (const edge of slab.edges) {
      const inward = Math.sign((slab.z0 + slab.z1) / 2 - edge) || (edge < 0 ? 1 : -1);
      const k0 = edge, k1 = edge + inward * 0.40;
      box(s, x0, x1, PLATFORM_Y - 0.01, PLATFORM_Y + 0.008, k0, k1, KERB, 10);
      const t0 = edge + inward * 0.75, t1 = edge + inward * 1.05;
      tactileLayer.box({ x: x0, y: PLATFORM_Y, z: Math.min(t0, t1) }, { x: x1, y: PLATFORM_Y + 0.012, z: Math.max(t0, t1) }, rgb(0xffffff), ['ny'], 8);
      // Red front-door stop position plate (0.6 x 0.3 m).
      const stopColor = rgb(spec.stopPlate ?? 0xb9514e);
      for (const dir of slab.dirs) {
        const sx = cx + dir * 25.6;
        box(s, sx - 0.30, sx + 0.30, PLATFORM_Y + 0.005, PLATFORM_Y + 0.014, edge, edge + inward * 0.30, stopColor);
      }
    }

    // Smooth 1:12 sloped concrete ramps (4 m long) visually as one wedge, backed by fine physics micro-steps.
    for (const end of [-1, 1] as const) {
      const rx0 = end > 0 ? x1 : x0;
      const rx1 = rx0 + end * rampL;
      const topA = new Vector3(rx0, PLATFORM_Y, slab.z0);
      const topB = new Vector3(rx0, PLATFORM_Y, slab.z1);
      const botA = new Vector3(rx1, TRAM_RAIL_Y, slab.z0);
      const botB = new Vector3(rx1, TRAM_RAIL_Y, slab.z1);
      if (end > 0) floorLayer.quad(topA, topB, botB, botA, rgb(0xffffff));
      else floorLayer.quad(topB, topA, botA, botB, rgb(0xffffff));
      // Solid side cheek triangles down to rail level.
      const baseY = TRAM_RAIL_Y - 0.2;
      for (const sz of [slab.z0, slab.z1]) {
        const pTop = new Vector3(rx0, PLATFORM_Y, sz);
        const pBot = new Vector3(rx1, TRAM_RAIL_Y, sz);
        const pB0 = new Vector3(rx0, baseY, sz);
        const pB1 = new Vector3(rx1, baseY, sz);
        if ((end > 0) === (sz === slab.z1)) s.lit.quad(pB0, pB1, pBot, pTop, CONCRETE_SIDE);
        else s.lit.quad(pB1, pB0, pTop, pBot, CONCRETE_SIDE);
      }
      const pSteps = 12;
      for (let k = 0; k < pSteps; k++) {
        const f0 = k / pSteps, f1 = (k + 1) / pSteps;
        const a = rx0 + end * f0 * rampL;
        const b = rx0 + end * f1 * rampL;
        const y = PLATFORM_Y - (PLATFORM_Y - TRAM_RAIL_Y) * ((f0 + f1) * 0.5);
        physics.box({ x: Math.min(a, b), y: TRAM_RAIL_Y - 0.3, z: slab.z0 }, { x: Math.max(a, b), y, z: slab.z1 });
      }
    }
  }
  yield;

  // 2. Tracks, bed, catenary masts, fence & pedestrian crossing across the station span (`cx ± 80`).
  const span0 = cx - CAVE_HALF_L, span1 = cx + CAVE_HALF_L;
  const bromma = def.name === 'Bromma Blocks' || def.name === 'Bromma flygplats';
  if (spec.portal !== undefined) {
    const px = cx + spec.portal;
    addTramTracks(s, span0, px, absZ, spec.bed, { indoor: true });
    addTramTracks(s, px, span1, absZ, spec.bed, { brommaBooms: bromma, spanWires: spec.spanWires });
  } else {
    addTramTracks(s, span0, span1, absZ, spec.bed, { brommaBooms: bromma, spanWires: spec.spanWires });
  }
  // Track bed collider so crossing the tracks works smoothly on foot.
  physics.box({ x: span0, y: TRAM_RAIL_Y - 0.4, z: -(trackAbs + 1.5) }, { x: span1, y: TRAM_RAIL_Y, z: trackAbs + 1.5 });
  // Center fence between the two tracks (broken cleanly at the crossing and on island platforms).
  const crossX = spec.portal !== undefined ? cx + 30 : def.name === 'Globen' ? cx + 39 : cx - 39;
  if (!island) {
    addTramFence(s, x0, crossX - 2.2, 0, spec.fence, spec.gen);
    addTramFence(s, crossX + 2.2, x1, 0, spec.fence, spec.gen);
  }
  const crossSpan = island ? TRAM_GAUGE.island.trackZ + 1.4 : TRAM_GAUGE.side.edge;
  addTramCrossing(s, physics, crossX, crossSpan);
  // Alviks strand 3rd track visual siding (track 2) on +z outside track 1 (clear of catenary mast!).
  if (spec.platform === 'three') {
    const z3 = 8.85;
    addTramTracks(s, cx - 50, cx + 50, () => z3, 'ballast', { masts: false, bedHalfW: 1.4 });
  }
  yield;

  // 3. Shelters, lamps, angled name signs, track-number signs, departure boards, yellow-hooded validator posts, clocks & bins!
  const shelterXs = spec.shelters ?? [-14, 14];
  const outDest = line.routes[0].outbound;
  const inDest = line.routes[0].inbound;

  for (const slab of platforms) {
    const isPos = (slab.z0 + slab.z1) >= 0;
    const dir: 1 | -1 = island ? 1 : isPos ? 1 : -1;
    const trackNo = dir > 0 ? spec.tracks[0] : spec.tracks[1];
    const destName = dir > 0 ? outDest : inDest;
    const zMid = (slab.z0 + slab.z1) / 2;
    const zBack = island ? 0 : isPos ? slab.z1 - 0.35 : slab.z0 + 0.35;
    const faceZ: 1 | -1 = island ? 1 : isPos ? -1 : 1;

    // Shelters along the platform.
    for (const sx of shelterXs) addTramShelter(s, physics, cx + sx, zBack, faceZ, spec);

    // Gen 1 green perforated metal wind screens along the back edge of side platforms (flanking Kölare walls & shelters).
    const hasWallHere = island
      ? Boolean(spec.wall)
      : isPos
        ? Boolean(spec.wall)
        : Boolean(spec.wallB ?? (spec.wall && !spec.wallB && (def.name === 'Linde' || def.name === 'Valla torg' || def.name === 'Årstafältet')));
    if (spec.gen === 1 && !island && def.name !== 'Alvik') {
      const zFence = isPos ? slab.z1 - 0.08 : slab.z0 + 0.08;
      const ic = TRAM_INTERCHANGE[def.name];
      const gap = hasWallHere ? { c: cx, h: 11.5 } : ic && (ic.side > 0) === isPos ? { c: cx + ic.dx, h: 4.5 } : undefined;
      addTramBackFence(s, x0 + 5, x1 - 5, zFence, gap?.c, gap?.h ?? 0);
    }

    // Departure board x (clear of 12 m Kölare wall at cx ± 6 m) and clock x (opposite side, never colliding with lamps).
    const boardX = cx + 9.5;
    const clockX = cx - 9.5;

    // Lamps (Valla torg gets 8 per side; standard gets 5 per side; skip lamps within 6.5 m of Kölare wall or 2 m of clock/board).
    const lampCount = def.name === 'Valla torg' ? 8 : 5;
    for (let k = 0; k < lampCount; k++) {
      const lx = x0 + 5 + ((x1 - x0 - 10) * k) / (lampCount - 1);
      if (hasWallHere && Math.abs(lx - cx) < 6.6) continue;
      if (Math.abs(lx - clockX) < 1.8 || Math.abs(lx - boardX) < 1.8) continue;
      addTramLamp(s, lx, zBack, faceZ, spec.gen, def.name === 'Årstadal');
    }

    // Angled stop name signs (20 degrees toward the track!), perpendicular to their twin posts for both faceZ = 1 and -1.
    const nameSign = tramNameSign(def.name, destName, spec);
    const { yaw, postDir, normal: nVec } = tramNameSignTransform(faceZ);
    for (const nx of [-22, 22]) {
      const sx = cx + nx;
      const sz = island ? 0 : zBack + faceZ * 0.45;
      for (const px of [-1.15, 1.15]) {
        const post = new CylinderGeometry(0.045, 0.045, 2.95, 8);
        s.lit.geometry(post, new Matrix4().setPosition(sx + px * postDir.x, PLATFORM_Y + 1.48, sz + px * postDir.z), GEN_STEEL[spec.gen]);
        post.dispose();
      }
      place(s, nameSign, 2.4, 0.50, new Vector3(sx, PLATFORM_Y + 2.75, sz), nVec);
      place(s, nameSign, 2.4, 0.50, new Vector3(sx, PLATFORM_Y + 2.75, sz), nVec.clone().negate());
    }
    void yaw;

    // Live departure boards on a single back-edge pole with cantilever arm (unobstructed text!) + mounted `SPÅR n` sign!
    const tracksHere: Array<{ no: number; label: string; z: number; face: 1 | -1; bx: number }> = island
      ? [
          { no: spec.tracks[0], label: outDest, z: 1.12, face: 1, bx: boardX },
          { no: spec.tracks[1], label: inDest, z: -1.12, face: -1, bx: boardX },
        ]
      : [{ no: trackNo, label: destName, z: zBack + faceZ * 0.85, face: faceZ, bx: boardX }];

    // Single support pole at boardX (on back edge or island center) holding cantilever arms out to the boards.
    const boardPoleZ = island ? 0 : zBack;
    const bp = new CylinderGeometry(0.055, 0.065, 3.85, 8);
    s.lit.geometry(bp, new Matrix4().setPosition(boardX, PLATFORM_Y + 1.925, boardPoleZ), GEN_STEEL[spec.gen]);
    bp.dispose();
    for (const tr of tracksHere) {
      const board = createTramBoard(spec.gen, tr.no, tr.label, spec.boardingNote);
      boards.push(board.draw);
      // Cantilever arm from the single pole out to the board housing (no poles ever cross the display face!).
      box(s, tr.bx - 0.04, tr.bx + 0.04, PLATFORM_Y + 3.68, PLATFORM_Y + 3.76, boardPoleZ, tr.z, GEN_STEEL[spec.gen]);
      box(s, tr.bx - 0.07, tr.bx + 0.07, PLATFORM_Y + 2.72, PLATFORM_Y + 3.70, tr.z - 0.96, tr.z + 0.96, rgb(0x1b1e23));
      place(s, board.sign, 1.88, 0.92, new Vector3(tr.bx + 0.076, PLATFORM_Y + 3.21, tr.z), new Vector3(1, 0, 0));
      place(s, board.sign, 1.88, 0.92, new Vector3(tr.bx - 0.076, PLATFORM_Y + 3.21, tr.z), new Vector3(-1, 0, 0));

      // Square track sign (`SPÅR TRACK n`) mounted firmly on a steel pole beside the shelter (never floating!).
      const ts = trackSquareSign(tr.no);
      const tsx = cx - 10.2;
      const tsz = island ? tr.face * 0.45 : zBack + faceZ * 0.25;
      const tp = new CylinderGeometry(0.035, 0.04, 2.88, 8);
      s.lit.geometry(tp, new Matrix4().setPosition(tsx, PLATFORM_Y + 1.44, tsz), GEN_STEEL[spec.gen]);
      tp.dispose();
      box(s, tsx - 0.24, tsx + 0.24, PLATFORM_Y + 2.41, PLATFORM_Y + 2.89, tsz - 0.025, tsz + 0.025, GEN_STEEL[spec.gen]);
      place(s, ts, 0.44, 0.44, new Vector3(tsx, PLATFORM_Y + 2.65, tsz + tr.face * 0.032), new Vector3(0, 0, tr.face));
      place(s, ts, 0.44, 0.44, new Vector3(tsx, PLATFORM_Y + 2.65, tsz - tr.face * 0.032), new Vector3(0, 0, -tr.face));
    }

    // Yellow-hooded ticket validator posts in pairs at BOTH platform entries (4 per platform, zero gates!).
    const valZ = island ? 0 : zMid + (isPos ? 0.8 : -0.8);
    for (const vx of [cx - halfL + 2.2, cx - halfL + 3.6, cx + halfL - 3.6, cx + halfL - 2.2]) {
      addValidatorPost(s, physics, vx, valZ, faceZ, validators);
    }

    // Trash bins (generation steel color) & winter grit box `#a9adb0`.
    for (const tx of [-18, 18]) {
      const bin = new CylinderGeometry(0.21, 0.19, 0.95, 10);
      s.lit.geometry(bin, new Matrix4().setPosition(cx + tx, PLATFORM_Y + 0.475, zBack + faceZ * 0.4), GEN_STEEL[spec.gen]);
      bin.dispose();
    }
    box(s, cx + 26.5, cx + 27.4, PLATFORM_Y, PLATFORM_Y + 0.70, zBack + faceZ * 0.2, zBack + faceZ * 0.8, rgb(0xa9adb0));

    // Round white station clock on its own slim hanger pole at `clockX` (clear of lamps and Kölare walls!).
    if (spec.gen === 3 || spec.clock || isPos) {
      const cz = island ? 0 : zBack + faceZ * 0.55;
      const cp = new CylinderGeometry(0.04, 0.05, 4.15, 8);
      s.lit.geometry(cp, new Matrix4().setPosition(clockX, PLATFORM_Y + 2.075, island ? 0 : zBack), GEN_STEEL[spec.gen]);
      cp.dispose();
      if (!island) box(s, clockX - 0.03, clockX + 0.03, PLATFORM_Y + 4.10, PLATFORM_Y + 4.18, zBack, cz, GEN_STEEL[spec.gen]);
      clocks.push(buildTramClock(s, new Vector3(clockX, PLATFORM_Y + 3.85, cz)));
    }
  }
  yield;

  // 4. Street surround walkable 20 m out behind platforms (bounded by low hedge/curb, no invisible walls) + OSM buildings!
  const emb = spec.embankment ?? 0;
  const groundY = TRAM_RAIL_Y - 0.14 - emb;
  const edgeOut = island ? TRAM_GAUGE.island.trackZ + 2.2 : TRAM_GAUGE.side.edge + TRAM_GAUGE.side.depth;
  const walkLimit = edgeOut + 14;
  const sceneryOut = 140;
  const hardSurround = spec.bed === 'street' || def.name === 'Gullmarsplan' || def.name === 'Sickla' || def.name === 'Alvik';
  const streetPaint = hardSurround ? rgb(0x888580) : rgb(0x6c7c52);
  // Continuous ground apron under the entire station span (`-sceneryOut..+sceneryOut`) so no sky gap ever appears
  // past platform ramps or along island track flanks, plus a continuous walkable physics floor when at street level.
  s.lit.gridQuad(
    new Vector3(span0 - 40, groundY - 0.02, sceneryOut),
    new Vector3(span1 + 40, groundY - 0.02, sceneryOut),
    new Vector3(span1 + 40, groundY - 0.02, -sceneryOut),
    new Vector3(span0 - 40, groundY - 0.02, -sceneryOut),
    streetPaint,
    24,
  );
  // Concrete viaduct deck slab & piers under elevated stops (Stora Essingen, Johannesfred, Bromma Blocks).
  if (emb > 0) {
    box(s, span0, span1, TRAM_RAIL_Y - 1.15, TRAM_RAIL_Y - 0.18, -edgeOut - 0.6, edgeOut + 0.6, rgb(0x9a9791), 16);
    for (let px = span0 + 12; px <= span1 - 12; px += 22) {
      for (const pz of [-edgeOut + 1.5, edgeOut - 1.5]) {
        const pier = new CylinderGeometry(0.65, 0.75, emb, 10);
        s.lit.geometry(pier, new Matrix4().setPosition(px, groundY + emb / 2, pz), rgb(0x8f8c86));
        pier.dispose();
      }
    }
  }
  if (emb === 0) {
    physics.box({ x: span0, y: groundY - 0.5, z: -walkLimit }, { x: span1, y: groundY, z: walkLimit });
  }
  for (const side of [-1, 1] as const) {
    // Low natural hedge / stone curb at the walkable boundary (never an invisible wall!).
    const hz = side * walkLimit;
    const ic = TRAM_INTERCHANGE[def.name];
    const hasPortal = ic && ic.side === side;
    const gap0 = hasPortal ? cx + ic.dx - 4.5 : Infinity;
    const gap1 = hasPortal ? cx + ic.dx + 4.5 : -Infinity;
    const fenceSeg = (a: number, b: number) => {
      if (b - a < 1) return;
      box(s, a, b, groundY, groundY + 1.05, hz - 0.3, hz + 0.3, spec.bed === 'street' ? rgb(0x7c7a74) : rgb(0x3b5431), 12);
      physics.box({ x: a, y: groundY - 0.3, z: hz - 0.4 }, { x: b, y: groundY + 3.2, z: hz + 0.4 });
    };
    if (hasPortal) {
      fenceSeg(span0, gap0);
      fenceSeg(gap1, span1);
    } else {
      fenceSeg(span0, span1);
    }
    // Grounded embankment/viaduct safety railing along platform/viaduct edge if elevated above ground.
    if (emb > 0) {
      const rz = side * edgeOut;
      const baseY = island ? TRAM_RAIL_Y - 0.18 : PLATFORM_Y;
      const topY = PLATFORM_Y + 1.05;
      const railColor = GEN_STEEL[spec.gen];
      // Top, mid and bottom horizontal rails.
      box(s, x0, x1, topY - 0.06, topY, rz - 0.04, rz + 0.04, railColor);
      box(s, x0, x1, baseY + 0.50, baseY + 0.55, rz - 0.025, rz + 0.025, railColor);
      box(s, x0, x1, baseY + 0.08, baseY + 0.13, rz - 0.025, rz + 0.025, railColor);
      // Solid vertical steel posts every 2.0 m grounded into the deck/platform + slim balusters every 0.32 m.
      for (let rx = x0; rx <= x1 + 0.01; rx += 2.0) {
        const px = Math.min(rx, x1);
        box(s, px - 0.032, px + 0.032, baseY, topY, rz - 0.032, rz + 0.032, railColor);
      }
      for (let rx = x0 + 0.32; rx < x1 - 0.1; rx += 0.32) {
        box(s, rx - 0.01, rx + 0.01, baseY + 0.10, topY - 0.05, rz - 0.01, rz + 0.01, railColor);
      }
      physics.box({ x: x0, y: baseY, z: rz - 0.15 }, { x: x1, y: PLATFORM_Y + 2.6, z: rz + 0.15 });
    }
  }
  if (osm) {
    // Keep OSM buildings at least 9.4 m from track centerline so no facade clips the platform (Opus 5.5 rule 4.0),
    // ground them onto `-emb` under elevated viaduct stops, and clear Stora Essingen's bespoke conference hotel footprint.
    const clear: Array<{ x0: number; x1: number; z0: number; z1: number }> = [{ x0: span0 - 4, x1: span1 + 4, z0: -9.4, z1: 9.4 }];
    if (def.name === 'Stora Essingen') clear.push({ x0: cx + 24, x1: cx + 72, z0: 36, z1: 68 });
    // Årstadal's real buildings around the stop are light plaster and grey-brown brick (never brick-red).
    const osmPalette = def.name === 'Årstadal' ? [0xdbd6cb, 0xd4cfc4, 0xc8c2b6, 0x7c7066, 0x8a8278] : undefined;
    buildOsm(
      s,
      s.artLayer(spec.bed === 'street' ? oldFacadeTexture() : facadeTexture()),
      osm,
      span0,
      span1,
      sceneryOut,
      clear,
      () => -emb,
      osmPalette,
    );
  }

  // Årstadal signature rock tunnel portal slicing across the platform at x = cx - 20 (wide arch clears both platforms),
  // meeting the continuing stretch tunnel seamlessly at `span0 = cx - CAVE_HALF_L` (`cx - 80`) with a sealed bulkhead ring!
  if (spec.portal !== undefined) {
    const px = cx + spec.portal;
    buildTramBore(s, physics, span0 - 1.5, px, absZ, [[px, 1]], 7.8);
    const narrowHW = TRAM_GAUGE.bore.halfW - 0.10;
    const sealColor = rgb(0x5b5a56);
    const sx0 = span0 - 1.6, sx1 = span0 + 0.4;
    // Solid left & right rock/shotcrete bulkhead shoulders closing |z| = 4.8..9.5 completely.
    for (const side of [-1, 1] as const) {
      box(s, sx0, sx1, TRAM_RAIL_Y - 0.5, TRAM_GAUGE.bore.top + 1.4, side * narrowHW, side * 9.5, sealColor, 6);
    }
    // Arched spandrel bulkhead sealing above the narrower continuing bore's arch up to the wide bore ceiling.
    const narrowWall = TRAM_GAUGE.bore.wall;
    const narrowRise = TRAM_GAUGE.bore.top - narrowWall;
    const segs = 12;
    for (let k = 0; k < segs; k++) {
      const a0 = (k / segs) * Math.PI;
      const a1 = ((k + 1) / segs) * Math.PI;
      const z0 = Math.cos(a0) * narrowHW, y0 = narrowWall + Math.sin(a0) * narrowRise;
      const z1 = Math.cos(a1) * narrowHW, y1 = narrowWall + Math.sin(a1) * narrowRise;
      const yCap = TRAM_GAUGE.bore.top + 1.4;
      s.lit.quad(new Vector3(sx1, y0, z0), new Vector3(sx1, y1, z1), new Vector3(sx1, yCap, z1), new Vector3(sx1, yCap, z0), sealColor);
      s.lit.quad(new Vector3(sx0, y1, z1), new Vector3(sx0, y0, z0), new Vector3(sx0, yCap, z0), new Vector3(sx0, yCap, z1), sealColor);
    }
  }

  // Gullmarsplan concrete deck overhead (`canopy.deck`) with concrete columns (`#8f8c86`) and red collar band!
  if (def.canopy?.deck !== undefined) {
    box(s, cx - 42, cx + 42, 6.2, 6.9, -12, 12, rgb(def.canopy.deck), 12);
    for (let px = cx - 32; px <= cx + 32; px += 16) {
      box(s, px - 0.42, px + 0.42, PLATFORM_Y, 5.15, -0.42, 0.42, rgb(0x8f8c86));
      box(s, px - 0.44, px + 0.44, 5.15, 5.85, -0.44, 0.44, rgb(0xc8302a));
      box(s, px - 0.42, px + 0.42, 5.85, 6.2, -0.42, 0.42, rgb(0x8f8c86));
    }
    for (let lx = cx - 36; lx <= cx + 36; lx += 12) {
      s.unlit.box({ x: lx - 1.4, y: 6.12, z: -0.2 }, { x: lx + 1.4, y: 6.18, z: 0.2 }, rgb(0xf4f2e8));
      s.light(lx, 5.7, 0, rgb(0xfff4e0), 0.9, 14);
    }
  }
  yield;

  // 5. Station-specific details (7 Nils Kölare tile walls + all bespoke landmarks in `details/tram.ts`).
  const islands = island ? [0] : [TRAM_GAUGE.side.edge + TRAM_GAUGE.side.depth / 2, -(TRAM_GAUGE.side.edge + TRAM_GAUGE.side.depth / 2)];
  const detailSite: DetailSite = {
    s, physics, def, cx, exitDir: 1, islands, outdoor: true, tiled: false,
    free: () => true,
    claim: () => undefined,
  };
  stationOwnDetails('tram', detailSite);

  // 6. Interchange walkways on all 8 connecting stops.
  const partners = walkwayPartners(net.stations, index);
  const walkways = buildTramInterchange(s, physics, net, index, cx, spec, partners, zones);

  // Build group & dummy tube/clutter matching `StationInfo`.
  const group = yield* s.finishSteps();
  const dummyTube = new Mesh(new PlaneGeometry(0.01, 0.01), new MeshBasicMaterial({ visible: false }));
  dummyTube.visible = false;
  const noopClutter: StationClutter = { setDay: () => undefined, setLights: () => undefined } as unknown as StationClutter;
  const spawnX = shelterXs.includes(0) ? cx + 4.5 : cx;
  const spawn = new Vector3(spawnX, PLATFORM_Y, island ? 1.55 : TRAM_GAUGE.side.edge + 1.6);

  const platformTracks: StationInfo['platformTracks'] = [
    { z: trackAbs, y: 0, track: 1, line: def.line, number: spec.tracks[0] },
    { z: -trackAbs, y: 0, track: 2, line: def.line, number: spec.tracks[1] },
  ];

  // Sentinel non-hall values (halls is [] so every hall-only system skips tram stops cleanly).
  const emptyGates: StationInfo['gates'] = {
    paidX: cx, unpaidX: cx, y: PLATFORM_Y, passages: [], halfWidth: 0, flapHeight: 0,
  };
  const emptyExit: StationInfo['exit'] = {
    street: null, x: cx, dir: 1, sillY: PLATFORM_Y, halfWidth: 0, height: 0, stairX: cx, open: 0, top: PLATFORM_Y + 4, cut: 0,
  };
  const emptyEscalator: StationInfo['escalator'] = {
    wallX: cx, dir: 1, z: 0, rise: 0, base: PLATFORM_Y, run: 0, stoppedLane: 0, update: () => undefined,
  };

  const info: StationInfo = {
    index,
    name: def.name,
    cx,
    outdoor: true,
    ground: -emb,
    exitDir: 1,
    escalator: emptyEscalator,
    escalators: [],
    platforms: island ? [0] : [TRAM_GAUGE.side.edge + TRAM_GAUGE.side.depth / 2, -(TRAM_GAUGE.side.edge + TRAM_GAUGE.side.depth / 2)],
    benches: [...shelterXs],
    levels: island ? [0] : [0, 0],
    platformTracks,
    rise: 0,
    halls: [],
    hall: { x0: cx, x1: cx, y: PLATFORM_Y },
    gates: emptyGates,
    exit: emptyExit,
    hallX: (a: number) => cx + a,
    inclines: [],
    passage: null,
    spawn,
    zones,
    interactables,
    walkways,
    clutter: noopClutter,
    tube: dummyTube,
    tram: { validators, crossing: { x0: crossX - 1.5, x1: crossX + 1.5 }, island },
    setDepartures(rows, notice, banner) {
      info.lastDepartures = [rows, notice, banner];
      for (const b of boards) b(rows, notice, banner);
    },
    setTime(clock: ClockFace) {
      info.lastTime = clock;
      for (const c of clocks) drawTramClock(c, clock);
    },
  };
  return { group, extra: [], info };
}
