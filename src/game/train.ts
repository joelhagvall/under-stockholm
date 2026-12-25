import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import { createCanvasSign, fitText, FONT, MONO, redraw, type CanvasSign } from './gfx/signs';
import { detailTexture, doorLeafTexture, tramDoorLeafTexture } from './gfx/textures';
import { CAB_DEPTH, CABIN_DESIGN as I, DOOR_HALF_W, DOOR_TOP, TRAM_GAUGE, TRAIN_ROOF, type Stock } from './layout';
import { DOOR_PASSABLE } from './feel';
import { C30_LAMP, c30LightRing, FLOOR, frontOf, hasDisplays, isTramVariant, NOSE, seatBays, seatStyle, stockCabX, stockOf, trainModel, wallSegments, WIN_LO, DEST_CANVAS, X1_CARD, X1_LAMP, X1_NUMBER, X1_STRIPES, type Front, type SeatStyle, type TrainVariant } from './trainModel';
import { aimLamps, headlightBeam } from './headlights';
import { A32_FRONT, A35_FRONT } from './tramFront';
import { X60_DEST, X60_LAMP, X60_NUMBER } from './x60Front';
import type { Physics, StaticCollider } from './physics';

// Double-sided: the hand-built nose quads do not share one winding order.
const exteriorMaterial = new MeshLambertMaterial({ vertexColors: true, map: detailTexture(), side: DoubleSide });
/**
 * Glass reads as glass: looked at straight on you see through it, tinted; toward a glancing angle it turns pale and
 * shiny, as real windows do, so a carriage seen along the platform shows its windows rather than holes.
 */
function glassy<T extends MeshBasicMaterial>(material: T): T {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vGlance;')
      .replace('#include <project_vertex>', `#include <project_vertex>
vec3 glassWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vec3 glassNormal = normalize(mat3(modelMatrix) * normal);
vGlance = 1.0 - abs(dot(glassNormal, normalize(cameraPosition - glassWorld)));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlance;')
      .replace('#include <opaque_fragment>', `float glance = vGlance * vGlance * vGlance;
outgoingLight = mix(outgoingLight, vec3(0.74, 0.8, 0.85), glance * 0.6);
diffuseColor.a = mix(diffuseColor.a, 0.82, glance);
#include <opaque_fragment>`);
  };
  return material;
}
const glassMaterial = glassy(new MeshBasicMaterial({ color: 0x34495a, transparent: true, opacity: 0.32, depthWrite: false, side: DoubleSide, forceSinglePass: true }));
/** Darker smoked glass for Tvärbanan A35/A32 windows. */
const tramGlassMaterial = glassy(new MeshBasicMaterial({ color: 0x16222c, transparent: true, opacity: 0.48, depthWrite: false, side: DoubleSide, forceSinglePass: true }));
/** Subtle translucent turquoise sun-visor film strip right under the A35 destination display. */
const a35VisorMaterial = new MeshBasicMaterial({ color: 0x1fa79b, transparent: true, opacity: 0.15, depthWrite: false, side: DoubleSide, forceSinglePass: true });
const headMaterial = new MeshBasicMaterial({ color: 0xfff6e0 });
const tailMaterial = new MeshBasicMaterial({ color: 0xff2a1a });
const ringHeadMaterial = new MeshBasicMaterial({ color: 0xf7fbff, side: DoubleSide });
const ringTailMaterial = new MeshBasicMaterial({ color: 0xff2a7f, side: DoubleSide });
/** The lit part of a C30's lamp strip, the round lamp shared by every other look, and the shared door leaf. */
const stripLamp = new BoxGeometry(0.04, 0.5, 0.09);
const roundLamp = new CylinderGeometry(0.078, 0.078, 0.04, 14).rotateZ(Math.PI / 2);
const leafGeometry = new BoxGeometry(DOOR_HALF_W, DOOR_TOP - FLOOR, 0.05);
// Transparent for the tinted window in the leaf (see `doorLeafTexture`); the rest of the leaf is opaque in the texture.
const doorMaterial = new MeshLambertMaterial({ map: doorLeafTexture(), transparent: true });
const interiorDoorMaterial = new MeshBasicMaterial({ map: doorLeafTexture(true), color: 0xe0e5e8, transparent: true });
const doorEdgeMaterial = new MeshBasicMaterial({ color: 0x727b82 });
/** The time machine's old green trains have plain green doors. */
const retroDoorMaterial = new MeshLambertMaterial({ color: 0x4d8a5c });
/** The X1's doors are the body's dark steel blue, with a window: the shared leaf, tinted. */
const x1DoorMaterial = new MeshLambertMaterial({ map: doorLeafTexture(), color: 0xffdab3, transparent: true });
/** Tvärbanan A35 full-glass dark doors and A32 white-skirt doors. */
const a35DoorMaterial = new MeshLambertMaterial({ map: tramDoorLeafTexture('a35'), transparent: true });
const a35InteriorDoorMaterial = new MeshBasicMaterial({ map: tramDoorLeafTexture('a35', true), transparent: true });
const a32DoorMaterial = new MeshLambertMaterial({ map: tramDoorLeafTexture('a32'), transparent: true });
const a32InteriorDoorMaterial = new MeshBasicMaterial({ map: tramDoorLeafTexture('a32', true), transparent: true });
const tmpDoorMatrix = new Matrix4();

/** Temporary objects for warming a cached train variant's shared geometries, door material and headlamp flares on the GPU. */
export function trainWarmMeshes(variant: TrainVariant): Object3D[] {
  const model = trainModel(variant);
  const stock = stockOf(variant);
  const doorSurface = variant === 'x1' ? x1DoorMaterial : variant === 'retro' || variant === 'retro30' ? retroDoorMaterial : variant === 'a35' || variant === 'a35s' ? a35DoorMaterial : variant === 'a32' ? a32DoorMaterial : doorMaterial;
  const doorInside = variant === 'a35' || variant === 'a35s' ? a35InteriorDoorMaterial : variant === 'a32' ? a32InteriorDoorMaterial : interiorDoorMaterial;
  // Match `this.leaves`'s InstancedMesh so WebGL compiles the instanced door shader before the first era switch.
  const leaves = new InstancedMesh(leafGeometry, [doorEdgeMaterial, doorEdgeMaterial, doorEdgeMaterial, doorEdgeMaterial, doorSurface, doorInside], 1);
  leaves.setMatrixAt(0, tmpDoorMatrix.identity());
  const lamp = lampOf(frontOf(variant));
  const meshes: Object3D[] = [
    new Mesh(model.exterior, exteriorMaterial),
    new Mesh(model.glass, glassMaterial),
    leaves,
    headlightBeam(stock.halfLength + NOSE, lamp.y, lamp.z, false, stock.railY),
  ];
  model.interior.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh && m.geometry && m.material) meshes.push(new Mesh(m.geometry, m.material));
  });
  return meshes;
}

const CLEAR_GLASS = { color: 0x34495a, opacity: 0.32 };
const FOGGED_GLASS = { color: 0xc3ccd0, opacity: 0.55 };

/** Winter mist on the windows of every C20: 0 clear, 1 fully fogged. */
export function setWindowFog(amount: number): void {
  const k = Math.max(0, Math.min(1, amount));
  glassMaterial.color.setHex(CLEAR_GLASS.color).lerp(tmpColor.setHex(FOGGED_GLASS.color), k);
  glassMaterial.opacity = CLEAR_GLASS.opacity + (FOGGED_GLASS.opacity - CLEAR_GLASS.opacity) * k;
}
const tmpColor = new Color();

/** Silverpilen gets private materials so it can flicker and fade on its own; trams use darker smoked glass. */
function variantMaterials(variant: TrainVariant) {
  if (isTramVariant(variant)) return { exterior: exteriorMaterial, glass: tramGlassMaterial, door: doorMaterial };
  if (variant !== 'silver') return { exterior: exteriorMaterial, glass: glassMaterial, door: doorMaterial };
  return {
    exterior: new MeshLambertMaterial({ vertexColors: true, map: detailTexture(), side: DoubleSide, transparent: true }),
    glass: glassy(new MeshBasicMaterial({ color: 0x2c3b36, transparent: true, opacity: 0.4, depthWrite: false, side: DoubleSide, forceSinglePass: true })),
    door: new MeshLambertMaterial({ color: 0xb4b8bb, transparent: true }),
  };
}

/** Amber dot-matrix text on black, as on the C20's signs, or on the X1 (`card`) black print on a white card. */
function drawDestination(sign: CanvasSign, text: string, card = false): void {
  redraw(sign, (ctx, w, h) => {
    ctx.fillStyle = card ? '#eeeae0' : '#050607';
    ctx.fillRect(0, 0, w, h);
    if (card) {
      ctx.strokeStyle = '#1d2a55';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
    }
    ctx.fillStyle = card ? '#14204a' : '#ffb444';
    fitText(ctx, text, w - 28, 700, card ? 64 : 50, card ? FONT : MONO);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  });
}

const displays = new Map<Stock['id'], BufferGeometry>();
const visorGeometries = new Map<Stock['id'], BufferGeometry>();

function a35VisorGeometry(stock: Stock): BufferGeometry {
  const cached = visorGeometries.get(stock.id);
  if (cached) return cached;
  const halfL = stock.halfLength;
  const hw = A35_FRONT.visorW / 2, hh = A35_FRONT.visorH / 2;
  const tiltDx = Math.sin(A35_FRONT.destTilt) * hh;
  const cy = TRAM_GAUGE.railY + A35_FRONT.visorY;
  const geo = quadBatch(
    ([-1, 1] as const).map((end) => {
      const xLo = end * (halfL + A35_FRONT.visorDx + tiltDx);
      const xHi = end * (halfL + A35_FRONT.visorDx - tiltDx);
      const zl = end * hw, zr = -end * hw;
      return (add: (x: number, y: number, z: number, u: number, v: number) => void) => {
        add(xLo, cy - hh, zl, 0, 0); add(xLo, cy - hh, zr, 1, 0); add(xHi, cy + hh, zr, 1, 1);
        add(xLo, cy - hh, zl, 0, 0); add(xHi, cy + hh, zr, 1, 1); add(xHi, cy + hh, zl, 0, 1);
      };
    }),
  );
  visorGeometries.set(stock.id, geo);
  return geo;
}

/** Builds a merged BufferGeometry of textured quads (one draw call per sign material instead of 6 to 8). */
function quadBatch(quads: Array<(add: (x: number, y: number, z: number, u: number, v: number) => void) => void>): BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const push = (x: number, y: number, z: number, u: number, v: number) => { position.push(x, y, z); uv.push(u, v); };
  for (const q of quads) q(push);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.computeBoundingSphere();
  return geometry;
}

/** A quad facing along x (+1 or -1) centered at (x, y, cz) with width `w` along z and height `h`. */
function xSignQuad(x: number, y: number, cz: number, w: number, h: number, facing: 1 | -1) {
  const hw = w / 2, hh = h / 2;
  const zl = cz + facing * hw, zr = cz - facing * hw;
  return (add: (x: number, y: number, z: number, u: number, v: number) => void) => {
    add(x, y - hh, zl, 0, 0); add(x, y - hh, zr, 1, 0); add(x, y + hh, zr, 1, 1);
    add(x, y - hh, zl, 0, 0); add(x, y + hh, zr, 1, 1); add(x, y + hh, zl, 0, 1);
  };
}

/** A quad facing along z (+1 or -1) centered at (cx, y, z) with width `w` along x and height `h`. */
function zSignQuad(cx: number, y: number, z: number, w: number, h: number, facing: 1 | -1) {
  const hw = w / 2, hh = h / 2;
  const xl = cx - facing * hw, xr = cx + facing * hw;
  return (add: (x: number, y: number, z: number, u: number, v: number) => void) => {
    add(xl, y - hh, z, 0, 0); add(xr, y - hh, z, 1, 0); add(xr, y + hh, z, 1, 1);
    add(xl, y - hh, z, 0, 0); add(xr, y + hh, z, 1, 1); add(xl, y + hh, z, 0, 1);
  };
}

/** The most doors along one side of any stock, for the door leaves' instances. */
const MOST_DOORS = Math.max(...(['c20', 'c30', 'x60', 'x1', 'a35', 'a35s', 'a32'] as const).map((v) => stockOf(v).doors.length));
/** What each of today's trains is in the time machine. */
const PAST = { c20: 'retro', c30: 'retro30', x60: 'x1' } as const;

/** Real SL A35 fleet numbers on Tvärbanan (451-465 and 474-493; 466-473 belong to Spårväg City). */
const A35_NUMBERS = [
  ...Array.from({ length: 15 }, (_, i) => 451 + i),
  ...Array.from({ length: 20 }, (_, i) => 474 + i),
];

/** Where a front's lamps sit: either side at `z`, at height `y`. */
function lampOf(front: Front): { y: number; z: number } {
  if (front === 'c30') return C30_LAMP;
  if (front === 'x60') return X60_LAMP;
  if (front === 'x1') return X1_LAMP;
  if (front === 'a35') return { y: TRAM_GAUGE.railY + A35_FRONT.lampY, z: A35_FRONT.lampZ };
  if (front === 'a32') return { y: TRAM_GAUGE.railY + A32_FRONT.lampY, z: A32_FRONT.lampZ };
  return { y: 1.73, z: 0.83 };
}

/** Merged sign geometries for a train: 3 draw calls per train instead of 22, owned and disposed with its signs. */
function buildTrainSignGeometry(stock: Stock, front: Front): { dest: BufferGeometry; logo: BufferGeometry; info: BufferGeometry } {
  const halfL = stock.halfLength;
  const halfW = stock.halfWidth;
  const railY = stock.railY;
  const destQuads: Array<(add: (x: number, y: number, z: number, u: number, v: number) => void) => void> = [];
  const logoQuads: Array<(add: (x: number, y: number, z: number, u: number, v: number) => void) => void> = [];
  const infoQuads: Array<(add: (x: number, y: number, z: number, u: number, v: number) => void) => void> = [];
  for (const end of [-1, 1] as const) {
    const fx = end * (halfL + NOSE + 0.03);
    if (front === 'x1') {
      // A big destination card in the left windscreen as seen from ahead, against the glass so it reads clearly, and the
      // unit number under each headlamp.
      destQuads.push(xSignQuad(end * (halfL + NOSE + 0.008), X1_CARD.y, end * X1_CARD.z, X1_CARD.width, X1_CARD.height, end));
      for (const z of [-1, 1]) logoQuads.push(xSignQuad(fx, X1_NUMBER.y, z * X1_NUMBER.z, X1_NUMBER.width, X1_NUMBER.height, end));
    } else if (front === 'x60') {
      // The destination inside the top of the windscreen, and the unit number either side of the coupler.
      destQuads.push(xSignQuad(end * X60_DEST.x, X60_DEST.y, 0, X60_DEST.width, 0.2, end));
      for (const z of [-1, 1]) logoQuads.push(xSignQuad(fx, X60_NUMBER.y, z * X60_NUMBER.z, 0.5, 0.19, end));
    } else if (front === 'a35') {
      // A35: amber destination high behind the raked windscreen (`30 Solna station`), white CAF + fleet number centered on bumper.
      const dxTop = A35_FRONT.destDx + 0.04;
      const hw = A35_FRONT.destW / 2, hh = A35_FRONT.destH / 2;
      const tiltDx = Math.sin(A35_FRONT.destTilt) * hh;
      const zl = end * hw, zr = -end * hw;
      const cy = railY + A35_FRONT.destY;
      const xLo = end * (halfL + dxTop + tiltDx), xHi = end * (halfL + dxTop - tiltDx);
      destQuads.push((add) => {
        add(xLo, cy - hh, zl, 0, 0); add(xLo, cy - hh, zr, 1, 0); add(xHi, cy + hh, zr, 1, 1);
        add(xLo, cy - hh, zl, 0, 0); add(xHi, cy + hh, zr, 1, 1); add(xHi, cy + hh, zl, 0, 1);
      });
      logoQuads.push(xSignQuad(end * (halfL + A35_FRONT.numDx), railY + A35_FRONT.numY, 0, 0.56, 0.24, end));
    } else if (front === 'a32') {
      // A32: amber destination inside the rounded-corner black header under the blue roof arch, car number on black band.
      destQuads.push(xSignQuad(end * (halfL + A32_FRONT.destDx + 0.075), railY + A32_FRONT.destY, 0, A32_FRONT.destW, A32_FRONT.destH, end));
      logoQuads.push(xSignQuad(end * (halfL + A32_FRONT.numDx), railY + A32_FRONT.numY, -end * A32_FRONT.numZ, 0.44, 0.18, end));
    } else if (front === 'c30') {
      destQuads.push(xSignQuad(fx, 3.08, 0, 1.5, 0.24, end));
      logoQuads.push(xSignQuad(fx, 1.2, -end * C30_LAMP.z, 0.56, 0.21, end));
    } else {
      destQuads.push(xSignQuad(fx, 3.19, 0, 1.5, 0.24, end));
      logoQuads.push(xSignQuad(fx, 1.4, 0, 0.8, 0.3, end));
    }
  }
  for (const cx of stock.units) {
    for (const side of [-1, 1] as const) {
      if (front === 'a35' || front === 'a32') {
        // Small side car number beside the cab door, and orange side destination inside the top of a side window.
        const cabEdge = front === 'a32' ? 13.7 : 14.3;
        logoQuads.push(zSignQuad(cx + cabEdge, railY + 0.84, side * (halfW + 0.02), 0.38, 0.15, side));
        logoQuads.push(zSignQuad(cx - cabEdge, railY + 0.84, side * (halfW + 0.02), 0.38, 0.15, side));
        destQuads.push(zSignQuad(cx + 3.6, railY + 2.38, side * (halfW + 0.02), 1.32, 0.20, side));
        continue;
      }
      // The X1's number goes under its broad white line, where white paint still reads.
      const numberY = front === 'x1' ? X1_STRIPES.low[0] - 0.2 : 1.68;
      logoQuads.push(zSignQuad(cx + 8.8, numberY, side * (halfW + 0.025), 0.65, 0.24, side));
      // On the X60 the side destination sits inside the top of a window pane, clear of the blue cantrail band; on the X1
      // a destination card rests in the bottom of the first full side pane past the gangway.
      if (front === 'x60') destQuads.push(zSignQuad(cx + 1.96, 2.81, side * (halfW + 0.025), 1.35, 0.2, side));
      else if (front === 'x1') destQuads.push(zSignQuad(cx + 1.785, WIN_LO + 0.16, side * (halfW - 0.015), 0.9, 0.15, side));
      else destQuads.push(zSignQuad(cx + 2.6, 3.2, side * (halfW + 0.025), 1.55, 0.24, side));
    }
    // The X1 had no hanging blue info signs inside (and its `units` lie right inside the gangway header).
    if (front !== 'x1') for (const f of [-1, 1] as const) {
      infoQuads.push(xSignQuad(cx + f * 0.02, 3.12, 0, 1.1, 0.21, f));
    }
  }
  return { dest: quadBatch(destQuads), logo: quadBatch(logoQuads), info: quadBatch(infoQuads) };
}

/** The dot-matrix displays over every gangway and every cab door, facing into the sections: one mesh per stock. */
function displayGeometry(stock: Stock): BufferGeometry {
  const built = displays.get(stock.id);
  if (built) return built;
  const cabX = stockCabX(stock);
  const w = I.displayWidth / 2, h = I.displayHeight / 2;
  const position: number[] = [];
  const uv: number[] = [];
  /** A display at `x` facing +x (1) or -x (-1). Seen from the front, +x's right is -z. */
  const add = (x: number, y: number, facing: 1 | -1) => {
    const left = facing * w, right = -facing * w;
    const corners = [[left, y - h, 0, 0], [right, y - h, 1, 0], [right, y + h, 1, 1], [left, y - h, 0, 0], [right, y + h, 1, 1], [left, y + h, 0, 1]];
    for (const [z, cy, u, v] of corners) {
      position.push(x, cy, z);
      uv.push(u, v);
    }
  };
  for (const gx of stock.articulations) {
    add(gx - 0.31, I.displayY, -1);
    add(gx + 0.31, I.displayY, 1);
  }
  add(-cabX + 0.012, I.cabDisplayY, 1);
  add(cabX - 0.012, I.cabDisplayY, -1);
  // Over the closed cab doors where two units are coupled.
  for (const gx of stock.couplings) for (const end of [-1, 1] as const) add(gx + end * (CAB_DEPTH + 0.012), I.cabDisplayY, end);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  // Kept for good while the trains that show it come and go: the leak check allows one of each name.
  geometry.name = `displays of the ${stock.id}`;
  geometry.userData.shared = true;
  displays.set(stock.id, geometry);
  return geometry;
}

interface DoorCollider {
  collider: StaticCollider;
  side: -1 | 1;
}

/** A train of two or three units: visuals, colliders, doors and displays. */
export class Train {
  readonly group = new Group();
  /** Its units, sections and doors: the C30's on the red line, the X60's on the commuter lines, else the C20's. */
  get stock(): Stock {
    return this.layout;
  }
  /** Changes in the time machine, where the commuter trains are X1s on their own layout (see `setLook`). */
  private layout: Stock;
  /** Colliders are parentless and moved by hand while the player rides on `Player.carry`. */
  private readonly colliders: Array<{ collider: StaticCollider; x: number; y: number; z: number }> = [];
  /** The seats' colliders, among `colliders`: they change with the stock (see `setLook`). */
  private seatColliders: StaticCollider[] = [];
  readonly position = new Vector3();
  readonly previous = new Vector3();
  private readonly deltaVec = new Vector3();
  private readonly doorColliders: DoorCollider[] = [];
  private collidersBuilt = false;
  private readonly leaves: InstancedMesh;
  private readonly heads: Group[] = [];
  /** The destination, number and information signs outside, which only show near to. */
  private readonly signs = new Group();
  /** Loose things inside (the rolling can, the newspaper): drawn with the inside, near to. */
  readonly aboard = new Group();
  private destSign: CanvasSign | null = null;
  /** The displays inside, which say where the train goes ("Mot Hjulsta") rather than repeat the sign outside. */
  private insideSign: CanvasSign | null = null;
  private infoSign: CanvasSign | null = null;
  private logoSign: CanvasSign | null = null;
  /** Live sign canvases currently owned by this train (4 while near, 0 once released). */
  get signCanvasCount(): number {
    return (this.destSign ? 1 : 0) + (this.insideSign ? 1 : 0) + (this.infoSign ? 1 : 0) + (this.logoSign ? 1 : 0);
  }
  private destMesh: Mesh | null = null;
  private logoMesh: Mesh | null = null;
  private infoMesh: Mesh | null = null;
  private displays: Mesh | null = null;
  private destText = '';
  private insideText = '';
  private infoText = '';
  private front: Front = 'round';
  private doorOpen = -1;
  private doorSide: -1 | 1 = -1;
  private headDir = 0;
  private readonly beams: Group[] = [];
  private readonly tails: Group[] = [];
  private interior: Group;
  private readonly exteriorMesh: Mesh;
  private readonly glassMesh: Mesh;
  private look: TrainVariant;
  private readonly doorLook: Material;
  private readonly fadeMaterials: Material[] = [];
  private readonly interiorColors: Array<{ material: MeshBasicMaterial; base: Color }> = [];
  private active = true;
  private opacity = 1;

  /**
   * @param boardable false for trains you can only watch: their doors open but their doorways stay blocked
   * @param startNear false for network trains far from the player: their colliders are created lazily on first approach
   */
  constructor(private readonly physics: Physics, readonly id: number, readonly variant: TrainVariant = 'c20', private readonly boardable = true, startNear = true) {
    this.near = startNear;
    const model = trainModel(variant);
    const mats = variantMaterials(variant);
    this.layout = stockOf(variant);
    this.look = variant;
    this.interior = model.interior.clone();
    this.exteriorMesh = new Mesh(model.exterior, mats.exterior);
    this.glassMesh = new Mesh(model.glass, mats.glass);
    this.group.add(this.exteriorMesh, this.interior, this.glassMesh);
    if (variant === 'silver') {
      this.collectInterior();
      this.fadeMaterials.push(mats.exterior, mats.door, ...this.interiorColors.map((entry) => entry.material));
    }

    const doorSurface = variant === 'x1' ? x1DoorMaterial : variant === 'retro' || variant === 'retro30' ? retroDoorMaterial : variant === 'a35' || variant === 'a35s' ? a35DoorMaterial : variant === 'a32' ? a32DoorMaterial : mats.door;
    const doorInside = variant === 'a35' || variant === 'a35s' ? a35InteriorDoorMaterial : variant === 'a32' ? a32InteriorDoorMaterial : interiorDoorMaterial;
    this.leaves = new InstancedMesh(leafGeometry, [doorEdgeMaterial, doorEdgeMaterial, doorEdgeMaterial, doorEdgeMaterial, doorSurface, doorInside], MOST_DOORS * 4);
    this.leaves.count = this.stock.doors.length * 4;
    this.doorLook = doorSurface;
    this.group.add(this.leaves);
    const halfL = this.stock.halfLength;
    const lamp = lampOf(frontOf(variant));
    for (const end of [-1, 1]) {
      const beam = headlightBeam(halfL + NOSE, lamp.y, lamp.z, false, this.stock.railY);
      beam.scale.x = end;
      beam.visible = false;
      this.beams.push(beam);
      this.group.add(beam);
      const tail = headlightBeam(halfL + NOSE, lamp.y, lamp.z, true, this.stock.railY);
      tail.scale.x = end;
      tail.visible = false;
      this.tails.push(tail);
      this.group.add(tail);
    }

    // Translucent turquoise sun-visor strip directly under the A35 destination display (on outer noses).
    if (variant === 'a35' || variant === 'a35s') {
      const visorMesh = new Mesh(a35VisorGeometry(this.stock), a35VisorMaterial);
      visorMesh.renderOrder = 1;
      this.group.add(visorMesh);
    }

    for (const end of [-1, 1] as const) {
      const g = new Group();
      for (const z of [-1, 1]) {
        const m = new Mesh(roundLamp, headMaterial);
        m.position.set(end * (halfL + NOSE + 0.04), lamp.y, z);
        g.add(m);
      }
      if (this.stock.id === 'c30') {
        const ring = new Mesh(c30LightRing(end), ringHeadMaterial);
        ring.userData.ring = true;
        g.add(ring);
      }
      // The X60's lamp top centre over its windscreen, X1's two marker lamps, or A35's central forehead lamp.
      if (variant === 'x60' || variant === 'x1' || variant === 'a35' || variant === 'a35s') {
        const count = variant === 'a35' || variant === 'a35s' ? 1 : 2;
        for (let k = 0; k < count; k++) {
          const top = new Mesh(roundLamp, headMaterial);
          top.userData.top = true;
          g.add(top);
        }
      }
      // A35 upper corner lamps flanking the destination display: dark ahead, red behind.
      if (variant === 'a35' || variant === 'a35s') {
        for (const z of [-1, 1]) {
          const upper = new Mesh(roundLamp, tailMaterial);
          upper.userData.rearOnly = true;
          upper.position.set(end * (halfL + A35_FRONT.upperLampDx + 0.02), TRAM_GAUGE.railY + A35_FRONT.upperLampY, z * A35_FRONT.upperLampZ);
          g.add(upper);
        }
      }
      this.heads.push(g);
      this.group.add(g);
    }
    this.placeLamps(frontOf(variant));

    this.front = frontOf(variant);
    this.interiorShown = startNear;
    this.interior.visible = startNear;
    this.signs.visible = startNear;
    this.aboard.visible = startNear;
    this.group.add(this.signs, this.aboard);
    if (startNear) this.ensureSigns();

    if (this.solid) this.ensureColliders();
    this.setDoors(0, -1);
  }

  private rebuildSignMeshes(): void {
    if (!this.destSign || !this.insideSign || !this.infoSign || !this.logoSign) return;
    for (const m of [this.destMesh, this.logoMesh, this.infoMesh]) m?.geometry.dispose();
    this.signs.clear();
    if (this.displays) { this.group.remove(this.displays); this.displays = null; }
    const geoms = buildTrainSignGeometry(this.stock, this.front);
    this.destMesh = new Mesh(geoms.dest, this.destSign.material);
    this.logoMesh = new Mesh(geoms.logo, this.logoSign.material);
    this.infoMesh = new Mesh(geoms.info, this.infoSign.material);
    this.signs.add(this.destMesh, this.logoMesh, this.infoMesh);
    if (hasDisplays(this.look)) {
      this.displays = new Mesh(displayGeometry(this.stock), this.insideSign.material);
      this.displays.visible = this.interiorShown;
      this.group.add(this.displays);
    }
    this.paintLogo();
    if (this.destText) drawDestination(this.destSign, this.destText, this.front === 'x1');
    if (this.insideText) drawDestination(this.insideSign, this.insideText);
    if (this.infoText) this.paintInfo();
  }

  private ensureSigns(): void {
    if (this.destSign) return;
    this.destSign = createCanvasSign(DEST_CANVAS.width, DEST_CANVAS.height);
    this.insideSign = createCanvasSign(DEST_CANVAS.width, DEST_CANVAS.height);
    this.infoSign = createCanvasSign(512, 96);
    // The car number, on a transparent plate for the nose and the sides. No operator's logo: the game is not SL's.
    this.logoSign = createCanvasSign(256, 96);
    this.logoSign.material.transparent = true;
    this.rebuildSignMeshes();
  }

  private releaseSigns(): void {
    if (!this.destSign) return;
    for (const m of [this.destMesh, this.logoMesh, this.infoMesh]) m?.geometry.dispose();
    for (const s of [this.destSign, this.insideSign, this.infoSign, this.logoSign]) {
      if (!s) continue;
      s.texture.dispose();
      s.material.dispose();
      s.canvas.width = 0;
      s.canvas.height = 0;
    }
    this.signs.clear();
    if (this.displays) { this.group.remove(this.displays); this.displays = null; }
    this.destSign = this.insideSign = this.infoSign = this.logoSign = null;
    this.destMesh = this.logoMesh = this.infoMesh = null;
  }

  private ensureColliders(): void {
    if (this.collidersBuilt) return;
    this.collidersBuilt = true;
    const halfL = this.stock.halfLength;
    const halfW = this.stock.halfWidth;
    const cabX = stockCabX(this.stock);
    const screenEdge = halfW < 1.4 ? 0.66 : 0.74;
    const add = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => this.addCollider(x0, x1, y0, y1, z0, z1);
    // The floor reaches out over the platform gap so feet never catch in it.
    add(-halfL, halfL, 0.4, FLOOR, -halfW - 0.14, halfW + 0.14);
    add(-halfL, halfL, TRAIN_ROOF - 0.1, TRAIN_ROOF + 0.2, -halfW, halfW);
    for (const end of [-1, 1]) add(end > 0 ? cabX : -halfL, end > 0 ? halfL : -cabX, FLOOR, TRAIN_ROOF, -halfW, halfW);
    // Two cabs back to back where the units are coupled: no way through.
    for (const gx of this.stock.couplings) add(gx - CAB_DEPTH, gx + CAB_DEPTH, FLOOR, TRAIN_ROOF, -halfW, halfW);
    for (const side of [-1, 1] as const) {
      const z0 = side > 0 ? halfW - 0.1 : -halfW;
      const z1 = side > 0 ? halfW : -halfW + 0.1;
      for (const [a, b] of wallSegments(this.stock)) add(a, b, FLOOR, TRAIN_ROOF, z0, z1);
      for (const d of this.stock.doors) {
        const collider = add(d - DOOR_HALF_W, d + DOOR_HALF_W, FLOOR, TRAIN_ROOF, z0, z1);
        this.doorColliders.push({ collider, side });
        // Glass draught screens beside the doors.
        for (const e of [-1, 1]) {
          const za = Math.min(side * screenEdge, side * (halfW - 0.1));
          const zb = Math.max(side * screenEdge, side * (halfW - 0.1));
          add(Math.min(d + e * 0.72, d + e * 0.8), Math.max(d + e * 0.72, d + e * 0.8), FLOOR, 2.85, za, zb);
        }
      }
    }
    this.addSeatColliders();
  }

  private addCollider(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): StaticCollider {
    const local = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 };
    const collider = this.physics.box({ x: x0, y: y0, z: z0 }, { x: x1, y: y1, z: z1 });
    this.colliders.push({ collider, ...local });
    return collider;
  }

  /** Colliders for the seats of the current stock, in place of any from before. */
  private addSeatColliders(): void {
    for (const collider of this.seatColliders) {
      this.physics.remove(collider);
      this.colliders.splice(this.colliders.findIndex((c) => c.collider === collider), 1);
    }
    const halfW = this.stock.halfWidth;
    this.seatColliders = seatBays(this.seating).map(({ a, b, side, z }) => this.addCollider(a, b, FLOOR, FLOOR + 0.46, Math.min(side * z, side * halfW), Math.max(side * z, side * halfW)));
  }

  /** How the train is furnished, which changes with its stock. */
  get seating(): SeatStyle {
    return seatStyle(this.look);
  }

  private collectInterior(): void {
    this.interiorColors.length = 0;
    this.interior.traverse((child) => {
      const material = (child as Mesh).material as MeshBasicMaterial | undefined;
      if (material?.color && !this.interiorColors.some((entry) => entry.material === material)) this.interiorColors.push({ material, base: material.color.clone() });
    });
  }

  /**
   * Changes how the train looks: today's, or the time machine's old stock, on its own stock's layout: the metro's old
   * green trains, and on the commuter lines the X1.
   */
  setLook(era: 'c20' | 'retro'): void {
    if (this.variant === 'silver' || isTramVariant(this.variant)) return;
    const past = era === 'retro';
    const today = this.variant === 'x60' || this.variant === 'x1' ? 'x60' : this.variant === 'c30' || this.variant === 'retro30' ? 'c30' : 'c20';
    const variant: TrainVariant = past ? PAST[today] : today;
    if (variant === this.look) return;
    this.look = variant;
    const layout = stockOf(variant);
    const front = frontOf(variant);
    const relaid = layout !== this.layout;
    if (relaid) this.relayout(layout, front);
    this.placeLamps(front);
    if (!relaid) this.dressFront(front);
    const model = trainModel(variant);
    this.exteriorMesh.geometry = model.exterior;
    this.glassMesh.geometry = model.glass;
    const next = model.interior.clone();
    next.visible = this.interiorShown;
    this.group.remove(this.interior);
    this.interior = next;
    this.group.add(next);
    (this.leaves.material as Material[])[4] = !past ? this.doorLook : variant === 'x1' ? x1DoorMaterial : retroDoorMaterial;
    if (hasDisplays(variant)) {
      if (!this.displays && this.insideSign) {
        this.displays = new Mesh(displayGeometry(this.stock), this.insideSign.material);
        this.group.add(this.displays);
      }
      if (this.displays) this.displays.visible = this.interiorShown;
    } else if (this.displays) {
      this.displays.visible = false;
    }
    if (!relaid && this.collidersBuilt) {
      this.addSeatColliders();
      for (const collider of this.seatColliders) collider.setEnabled(this.solid);
      this.placeColliders();
    }
  }

  /**
   * Moves to another stock's layout: its doors, its walls, cabs and seats to collide with, and its signs. The
   * colliders and signs are made again as they would be on first approach.
   */
  private relayout(layout: Stock, front: Front): void {
    for (const { collider } of this.colliders) this.physics.remove(collider);
    this.colliders.length = 0;
    this.doorColliders.length = 0;
    this.seatColliders = [];
    this.collidersBuilt = false;
    const signed = this.destSign !== null;
    this.layout = layout;
    this.front = front;
    this.leaves.count = layout.doors.length * 4;
    // Reuse the four sign canvases/textures across stock changes (X60 <-> X1) so era switches allocate zero canvases.
    if (signed) this.rebuildSignMeshes();
    if (this.solid) {
      this.ensureColliders();
      this.placeColliders();
    }
    const open = this.doorOpen;
    this.doorOpen = -1;
    // Hidden far-away trains defer door-matrix updates until they are shown or ticked.
    if (this.seen || this.solid) this.setDoors(Math.max(0, open), this.doorSide);
  }

  /** Out of service: hidden and without colliders. */
  setActive(active: boolean): void {
    // Hidden, the scene leaves its hundred parts alone (`ShownScene`).
    if (active === this.active) return;
    this.active = active;
    this.group.visible = active && this.seen;
    this.applySolid();
  }

  private seen = true;

  /** Whether the train lies within what the camera can see (`setInView`). */
  get inView(): boolean {
    return this.seen;
  }

  /**
   * Beyond what the camera can see (its far plane, past the fog) a train is not drawn, and the scene leaves its hundred
   * parts alone (`ShownScene`): the whole network's trains lie along one corridor.
   */
  setInView(inView: boolean): void {
    if (inView === this.seen) return;
    this.seen = inView;
    this.group.visible = this.active && inView;
    if (inView && this.doorOpen < 0) this.setDoors(0, this.doorSide);
  }

  /** Far from the player a train's colliders rest: there is nothing out there to hit or move. */
  setNear(near: boolean): void {
    if (near === this.near) return;
    this.near = near;
    if (this.active) this.applySolid();
  }

  /**
   * Far off only the body is drawn: the seats, poles and displays inside would be smaller than a pixel through the
   * windows, and are most of a train's triangles, and its signs, each a draw call of its own, could not be read.
   */
  setInteriorShown(shown: boolean): void {
    if (shown === this.interiorShown) return;
    this.interiorShown = shown;
    if (shown) this.ensureSigns();
    else this.releaseSigns();
    this.interior.visible = shown;
    this.signs.visible = shown;
    this.aboard.visible = shown;
    if (this.displays) this.displays.visible = shown && hasDisplays(this.look);
  }

  private interiorShown = true;
  private near = true;

  private get solid(): boolean {
    return this.active && this.near;
  }

  private applySolid(): void {
    const solid = this.solid;
    if (solid && !this.collidersBuilt) this.ensureColliders();
    if (!this.collidersBuilt) return;
    for (const c of this.colliders) c.collider.setEnabled(solid);
    if (!solid) return;
    this.placeColliders();
    const open = this.doorOpen;
    this.doorOpen = -1;
    // Hidden far-away trains defer door-matrix updates until they are shown or ticked.
    if (this.seen || this.solid) this.setDoors(Math.max(0, open), this.doorSide);
  }

  get isActive(): boolean {
    return this.active;
  }

  /** Fades the whole train (Silverpilen vanishing into the dark). */
  setOpacity(opacity: number): void {
    const o = Math.round(opacity * 40) / 40;
    if (o === this.opacity) return;
    this.opacity = o;
    for (const m of this.fadeMaterials) {
      m.opacity = o;
      m.transparent = o < 1;
      m.depthWrite = o >= 1;
      m.needsUpdate = true;
    }
    for (const beam of [...this.beams, ...this.tails]) beam.scale.y = o;
  }

  /** Scales the cabin's baked light, 1 = normal. */
  setInteriorLight(level: number): void {
    for (const { material, base } of this.interiorColors) material.color.copy(base).multiplyScalar(level);
  }

  /** @param y the rail's height, where it is not the usual (the lower level of a two-level station) */
  setPose(x: number, z: number, y = 0): void {
    this.previous.copy(this.position);
    this.position.set(x, y, z);
    this.group.position.copy(this.position);
    // A train out of service, or far away, has its colliders disabled; they catch up when it returns.
    if (!this.solid || this.previous.equals(this.position)) return;
    this.placeColliders();
  }

  private placeColliders(): void {
    const { x, y, z } = this.position;
    for (const c of this.colliders) c.collider.setTranslation({ x: x + c.x, y: y + c.y, z: z + c.z });
  }

  /** Teleports without leaving a delta (used on spawn). */
  place(x: number, z: number, y = 0): void {
    this.previous.set(Number.NaN, 0, 0);
    this.setPose(x, z, y);
    this.previous.copy(this.position);
  }

  get delta(): Vector3 {
    return this.deltaVec.subVectors(this.position, this.previous);
  }

  /** Door openness 0..1 on the given side (-1 or +1 in train-local z). */
  setDoors(openness: number, side: -1 | 1): void {
    const o = Math.round(openness * 50) / 50;
    if (o === this.doorOpen && side === this.doorSide) return;
    this.doorOpen = o;
    this.doorSide = side;
    const m = tmpDoorMatrix;
    let i = 0;
    const leafW = DOOR_HALF_W;
    const halfW = this.stock.halfWidth;
    for (const s of [-1, 1] as const) {
      const open = s === side ? o : 0;
      for (const d of this.stock.doors) {
        for (const half of [-1, 1]) {
          const x = d + half * (leafW / 2 + open * leafW * 0.95);
          m.makeRotationY(s > 0 ? 0 : Math.PI).setPosition(x, (FLOOR + DOOR_TOP) / 2, s * (halfW + 0.02));
          this.leaves.setMatrixAt(i++, m);
        }
      }
    }
    this.leaves.instanceMatrix.needsUpdate = true;
    for (const dc of this.doorColliders) dc.collider.setEnabled(this.solid && !(this.boardable && dc.side === side && o > DOOR_PASSABLE));
  }

  get doorsOpen(): number {
    return this.doorOpen;
  }

  get openSide(): -1 | 1 {
    return this.doorSide;
  }

  /** The car number and the destination on the nose, laid out for its front. */
  private dressFront(front: Front): void {
    this.front = front;
    if (!this.logoSign) return;
    this.paintLogo();
    if (this.destSign && this.destText) drawDestination(this.destSign, this.destText, front === 'x1');
    const geoms = buildTrainSignGeometry(this.stock, front);
    if (this.destMesh) { this.destMesh.geometry.dispose(); this.destMesh.geometry = geoms.dest; } else geoms.dest.dispose();
    if (this.logoMesh) { this.logoMesh.geometry.dispose(); this.logoMesh.geometry = geoms.logo; } else geoms.logo.dispose();
    geoms.info.dispose();
  }

  private paintLogo(): void {
    if (!this.logoSign) return;
    const front = this.front;
    redraw(this.logoSign, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      // The C30's and the X60's bodies are pale and their numbers in dark paint; trams & blue/dark fronts use white.
      ctx.fillStyle = front === 'round' || front === 'x1' || front === 'a35' || front === 'a32' ? '#ffffff' : '#2b2f35';
      // Bold digits so the small X1 and tram numbers read clearly from the platform.
      ctx.font = `700 ${front === 'x1' ? 84 : front === 'a35' || front === 'a32' ? 62 : 40}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Fleet numbers: X60 6001-6129, X1 3001-3104, C30 2301-2416, A35 451-465/474-493, A32 401-437, C20 2100+.
      const number = front === 'a35'
        ? A35_NUMBERS[this.id % A35_NUMBERS.length]
        : front === 'a32'
          ? 401 + (this.id % 37)
          : front === 'x60' ? 6001 + (this.id % 129) : front === 'x1' ? 3001 + (this.id % 104) : front === 'c30' ? 2301 + (this.id % 116) : 2100 + this.id;
      if (front === 'a35') {
        ctx.font = `700 26px ${FONT}`;
        ctx.fillText('CAF', w / 2, h * 0.25);
        ctx.font = `700 54px ${FONT}`;
        ctx.fillText(`${number}`, w / 2, h * 0.72);
      } else {
        ctx.fillText(front === 'a32' ? `${number} A` : `${number}`, w / 2, h / 2 + 3);
      }
    });
  }

  /**
   * The C30's narrow lamps on the cheeks and its ring of light, the X60's in its pods and over its windscreen, the X1's
   * either side of its number with its marker lamps over the windscreens, or the round lamps under the windscreen.
   */
  private placeLamps(front: Front): void {
    const c30Front = front === 'c30';
    const lamp = lampOf(front);
    for (const beam of [...this.beams, ...this.tails]) aimLamps(beam, lamp.y, lamp.z);
    this.heads.forEach((g, i) => {
      const end = i ? 1 : -1;
      let top = 0;
      for (const child of g.children as Mesh[]) {
        if (child.userData.ring) { child.visible = c30Front; continue; }
        if (child.userData.rearOnly) { continue; }
        if (child.userData.top) {
          const k = top++;
          child.userData.shown = front === 'x1' || (front === 'x60' && k === 0) || (front === 'a35' && k === 0);
          if (front === 'x60') {
            // Tilted to lie flush on the curved brow.
            child.position.set(end * X60_LAMP.topX, X60_LAMP.topY, 0);
            child.rotation.z = end * X60_LAMP.topTilt;
          } else if (front === 'a35') {
            child.position.set(end * (this.stock.halfLength + A35_FRONT.topLampDx + 0.02), TRAM_GAUGE.railY + A35_FRONT.topLampY, 0);
            child.rotation.z = 0;
          } else {
            child.position.set(end * X1_LAMP.markerX, X1_LAMP.markerY, (k ? 1 : -1) * X1_LAMP.markerZ);
            child.rotation.z = 0;
          }
          continue;
        }
        child.geometry = c30Front ? stripLamp : roundLamp;
        const lampDx = front === 'a35' ? A35_FRONT.lampDx + 0.02 : front === 'a32' ? A32_FRONT.lampDx + 0.015 : NOSE + 0.04;
        child.position.x = end * (this.stock.halfLength + lampDx);
        child.position.y = lamp.y;
        child.position.z = Math.sign(child.position.z) * lamp.z;
      }
    });
    if (this.headDir) this.lightHeads();
    else for (const g of this.heads) for (const c of g.children) if (c.userData.top) c.visible = c.userData.shown === true;
  }

  /** +1 when heading toward +x, -1 toward -x, 0 before it has been set. */
  get heading(): number {
    return this.headDir;
  }

  /** +1 when heading toward +x. Swaps head and tail lights. */
  setHeading(dir: 1 | -1): void {
    if (dir === this.headDir) return;
    this.headDir = dir;
    this.lightHeads();
  }

  /** Lights the lamps ahead white and those behind red, by the heading. */
  private lightHeads(): void {
    const dir = this.headDir;
    const light = (g: Group, ahead: boolean) => g.children.forEach((c) => {
      // The X60's/A35's top lamp and the X1's marker lamps are headlamps only, dark at the rear.
      if (c.userData.top) { c.visible = ahead && c.userData.shown === true; return; }
      // A35 upper corner lamps glow red at the rear only.
      if (c.userData.rearOnly) { c.visible = !ahead; return; }
      (c as Mesh).material = c.userData.ring ? (ahead ? ringHeadMaterial : ringTailMaterial) : ahead ? headMaterial : tailMaterial;
    });
    light(this.heads[1], dir > 0);
    light(this.heads[0], dir < 0);
    this.beams[1].visible = dir > 0;
    this.beams[0].visible = dir < 0;
    this.tails[1].visible = dir < 0;
    this.tails[0].visible = dir > 0;
  }

  /** The sign outside, and the displays inside (the same unless given). */
  setDestination(text: string, inside = text): void {
    if (text !== this.destText) {
      this.destText = text;
      if (this.destSign) drawDestination(this.destSign, text, this.front === 'x1');
    }
    if (inside !== this.insideText) {
      this.insideText = inside;
      if (this.insideSign) drawDestination(this.insideSign, inside);
    }
  }

  setInfo(text: string): void {
    if (text === this.infoText) return;
    this.infoText = text;
    if (this.infoSign) this.paintInfo();
  }

  private paintInfo(): void {
    if (!this.infoSign) return;
    const text = this.infoText;
    redraw(this.infoSign, (ctx, w, h) => {
      ctx.fillStyle = '#0a1a33';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      fitText(ctx, text, w - 24, 600, 48);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2 + 2);
    });
  }

  /** Is a point (feet position) inside the passenger cabin, using the given train position? */
  containsFeet(p: Vector3, at: Vector3 = this.position): boolean {
    const y = p.y - at.y;
    return Math.abs(p.x - at.x) < this.stock.halfLength - 0.1 && Math.abs(p.z - at.z) < this.stock.halfWidth + 0.05 && y > FLOOR - 0.3 && y < TRAIN_ROOF;
  }

  /** Does the train body overlap someone standing on the track at `p` (feet)? */
  hits(p: Vector3): boolean {
    const y = p.y - this.position.y;
    return Math.abs(p.x - this.position.x) < this.stock.halfLength + NOSE + 0.3 && Math.abs(p.z - this.position.z) < this.stock.halfWidth + 0.35 && y < FLOOR - 0.2 && y > -2;
  }
}
