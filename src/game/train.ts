import type RAPIER from '@dimforge/rapier3d';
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
import { detailTexture, doorLeafTexture } from './gfx/textures';
import { CAB_DEPTH, CABIN_DESIGN as I, DOOR_HALF_W, DOOR_TOP, TRAIN_ROOF, type Stock } from './layout';
import { DOOR_PASSABLE } from './feel';
import { C30_LAMP, c30LightRing, CAB_X, FLOOR, frontOf, hasDisplays, L, NOSE, seatBays, seatStyle, stockOf, trainModel, W, wallSegments, WIN_LO, DEST_CANVAS, X1_CARD, X1_LAMP, X1_NUMBER, X1_STRIPES, type Front, type SeatStyle, type TrainVariant } from './trainModel';
import { aimLamps, headlightBeam } from './headlights';
import { X60_DEST, X60_LAMP, X60_NUMBER } from './x60Front';
import type { Physics } from './physics';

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
const tmpDoorMatrix = new Matrix4();

/** Temporary objects for warming a cached train variant's shared geometries, door material and headlamp flares on the GPU. */
export function trainWarmMeshes(variant: TrainVariant): Object3D[] {
  const model = trainModel(variant);
  const doorSurface = variant === 'x1' ? x1DoorMaterial : variant === 'retro' || variant === 'retro30' ? retroDoorMaterial : doorMaterial;
  // Match `this.leaves`'s InstancedMesh so WebGL compiles the instanced door shader before the first era switch.
  const leaves = new InstancedMesh(leafGeometry, [doorEdgeMaterial, doorEdgeMaterial, doorEdgeMaterial, doorEdgeMaterial, doorSurface, interiorDoorMaterial], 1);
  leaves.setMatrixAt(0, tmpDoorMatrix.identity());
  const lamp = lampOf(frontOf(variant));
  const meshes: Object3D[] = [
    new Mesh(model.exterior, exteriorMaterial),
    new Mesh(model.glass, glassMaterial),
    leaves,
    headlightBeam(L + NOSE, lamp.y, lamp.z),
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

/** Silverpilen gets private materials so it can flicker and fade on its own. */
function variantMaterials(variant: TrainVariant) {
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
const MOST_DOORS = Math.max(...(['c20', 'c30', 'x60', 'x1'] as const).map((v) => stockOf(v).doors.length));
/** What each of today's trains is in the time machine. */
const PAST = { c20: 'retro', c30: 'retro30', x60: 'x1' } as const;

/** Where a front's lamps sit: either side at `z`, at height `y`. */
function lampOf(front: Front): { y: number; z: number } {
  if (front === 'c30') return C30_LAMP;
  if (front === 'x60') return X60_LAMP;
  if (front === 'x1') return X1_LAMP;
  return { y: 1.73, z: 0.83 };
}

/** Merged sign geometries for a train: 3 draw calls per train instead of 22, owned and disposed with its signs. */
function buildTrainSignGeometry(stock: Stock, front: Front): { dest: BufferGeometry; logo: BufferGeometry; info: BufferGeometry } {
  const destQuads: Array<(add: (x: number, y: number, z: number, u: number, v: number) => void) => void> = [];
  const logoQuads: Array<(add: (x: number, y: number, z: number, u: number, v: number) => void) => void> = [];
  const infoQuads: Array<(add: (x: number, y: number, z: number, u: number, v: number) => void) => void> = [];
  for (const end of [-1, 1] as const) {
    const fx = end * (L + NOSE + 0.03);
    if (front === 'x1') {
      // A big destination card in the left windscreen as seen from ahead, against the glass so it reads clearly, and the
      // unit number under each headlamp.
      destQuads.push(xSignQuad(end * (L + NOSE + 0.008), X1_CARD.y, end * X1_CARD.z, X1_CARD.width, X1_CARD.height, end));
      for (const z of [-1, 1]) logoQuads.push(xSignQuad(fx, X1_NUMBER.y, z * X1_NUMBER.z, X1_NUMBER.width, X1_NUMBER.height, end));
    } else if (front === 'x60') {
      // The destination inside the top of the windscreen, and the unit number either side of the coupler.
      destQuads.push(xSignQuad(end * X60_DEST.x, X60_DEST.y, 0, X60_DEST.width, 0.2, end));
      for (const z of [-1, 1]) logoQuads.push(xSignQuad(fx, X60_NUMBER.y, z * X60_NUMBER.z, 0.5, 0.19, end));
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
      // The X1's number goes under its broad white line, where white paint still reads.
      const numberY = front === 'x1' ? X1_STRIPES.low[0] - 0.2 : 1.68;
      logoQuads.push(zSignQuad(cx + 8.8, numberY, side * (W + 0.025), 0.65, 0.24, side));
      // On the X60 the side destination sits inside the top of a window pane, clear of the blue cantrail band; on the X1
      // a destination card rests in the bottom of the first full side pane past the gangway.
      if (front === 'x60') destQuads.push(zSignQuad(cx + 1.96, 2.81, side * (W + 0.025), 1.35, 0.2, side));
      else if (front === 'x1') destQuads.push(zSignQuad(cx + 1.785, WIN_LO + 0.16, side * (W - 0.015), 0.9, 0.15, side));
      else destQuads.push(zSignQuad(cx + 2.6, 3.2, side * (W + 0.025), 1.55, 0.24, side));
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
  add(-CAB_X + 0.012, I.cabDisplayY, 1);
  add(CAB_X - 0.012, I.cabDisplayY, -1);
  // Over the closed cab doors where two units are coupled.
  for (const gx of stock.couplings) for (const end of [-1, 1] as const) add(gx + end * (CAB_DEPTH + 0.012), I.cabDisplayY, end);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  displays.set(stock.id, geometry);
  return geometry;
}

interface DoorCollider {
  collider: RAPIER.Collider;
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
  /**
   * Colliders are parentless and moved by hand. Attaching them to a kinematic
   * body makes Rapier's character controller stall on the train floor.
   */
  private readonly colliders: Array<{ collider: RAPIER.Collider; x: number; y: number; z: number }> = [];
  /** The seats' colliders, among `colliders`: they change with the stock (see `setLook`). */
  private seatColliders: RAPIER.Collider[] = [];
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
   * @param startNear false for network trains far from the player: their Rapier colliders are created lazily on first approach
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

    const doorSurface = variant === 'x1' ? x1DoorMaterial : variant === 'retro' || variant === 'retro30' ? retroDoorMaterial : mats.door;
    this.leaves = new InstancedMesh(leafGeometry, [doorEdgeMaterial, doorEdgeMaterial, doorEdgeMaterial, doorEdgeMaterial, doorSurface, interiorDoorMaterial], MOST_DOORS * 4);
    this.leaves.count = this.stock.doors.length * 4;
    this.doorLook = mats.door;
    this.group.add(this.leaves);
    const lamp = lampOf(frontOf(variant));
    for (const end of [-1, 1]) {
      const beam = headlightBeam(L + NOSE, lamp.y, lamp.z);
      beam.scale.x = end;
      beam.visible = false;
      this.beams.push(beam);
      this.group.add(beam);
      const tail = headlightBeam(L + NOSE, lamp.y, lamp.z, true);
      tail.scale.x = end;
      tail.visible = false;
      this.tails.push(tail);
      this.group.add(tail);
    }

    for (const end of [-1, 1] as const) {
      const g = new Group();
      for (const z of [-1, 1]) {
        const m = new Mesh(roundLamp, headMaterial);
        m.position.set(end * (L + NOSE + 0.04), 1.73, z);
        g.add(m);
      }
      if (this.stock.id === 'c30') {
        const ring = new Mesh(c30LightRing(end), ringHeadMaterial);
        ring.userData.ring = true;
        g.add(ring);
      }
      // The X60's lamp top centre over its windscreen, or the X1's two marker lamps over its pair, lit only ahead.
      if (variant === 'x60' || variant === 'x1') {
        for (let k = 0; k < 2; k++) {
          const top = new Mesh(roundLamp, headMaterial);
          top.userData.top = true;
          g.add(top);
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

  private ensureSigns(): void {
    if (this.destSign) return;
    this.destSign = createCanvasSign(DEST_CANVAS.width, DEST_CANVAS.height);
    this.insideSign = createCanvasSign(DEST_CANVAS.width, DEST_CANVAS.height);
    this.infoSign = createCanvasSign(512, 96);
    // The car number, on a transparent plate for the nose and the sides. No operator's logo: the game is not SL's.
    this.logoSign = createCanvasSign(256, 96);
    this.logoSign.material.transparent = true;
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

  private releaseSigns(): void {
    if (!this.destSign) return;
    for (const m of [this.destMesh, this.logoMesh, this.infoMesh]) m?.geometry.dispose();
    for (const s of [this.destSign, this.insideSign, this.infoSign, this.logoSign]) {
      if (!s) continue;
      s.texture.dispose();
      s.material.dispose();
    }
    this.signs.clear();
    if (this.displays) { this.group.remove(this.displays); this.displays = null; }
    this.destSign = this.insideSign = this.infoSign = this.logoSign = null;
    this.destMesh = this.logoMesh = this.infoMesh = null;
  }

  private ensureColliders(): void {
    if (this.collidersBuilt) return;
    this.collidersBuilt = true;
    const add = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => this.addCollider(x0, x1, y0, y1, z0, z1);
    // The floor reaches out over the platform gap so feet never catch in it.
    add(-L, L, 0.4, FLOOR, -W - 0.12, W + 0.12);
    add(-L, L, TRAIN_ROOF - 0.1, TRAIN_ROOF + 0.2, -W, W);
    for (const end of [-1, 1]) add(end > 0 ? CAB_X : -L, end > 0 ? L : -CAB_X, FLOOR, TRAIN_ROOF, -W, W);
    // Two cabs back to back where the units are coupled: no way through.
    for (const gx of this.stock.couplings) add(gx - CAB_DEPTH, gx + CAB_DEPTH, FLOOR, TRAIN_ROOF, -W, W);
    for (const side of [-1, 1] as const) {
      const z0 = side > 0 ? W - 0.1 : -W;
      const z1 = side > 0 ? W : -W + 0.1;
      for (const [a, b] of wallSegments(this.stock)) add(a, b, FLOOR, TRAIN_ROOF, z0, z1);
      for (const d of this.stock.doors) {
        const collider = add(d - DOOR_HALF_W, d + DOOR_HALF_W, FLOOR, TRAIN_ROOF, z0, z1);
        this.doorColliders.push({ collider, side });
        // Glass draught screens beside the doors.
        for (const e of [-1, 1]) {
          const za = Math.min(side * 0.74, side * (W - 0.1));
          const zb = Math.max(side * 0.74, side * (W - 0.1));
          add(Math.min(d + e * 0.72, d + e * 0.8), Math.max(d + e * 0.72, d + e * 0.8), FLOOR, 2.85, za, zb);
        }
      }
    }
    this.addSeatColliders();
  }

  private addCollider(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): RAPIER.Collider {
    const local = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2 };
    const collider = this.physics.world.createCollider(this.physics.R.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation(local.x, local.y, local.z));
    this.colliders.push({ collider, ...local });
    return collider;
  }

  /** Colliders for the seats of the current stock, in place of any from before. */
  private addSeatColliders(): void {
    for (const collider of this.seatColliders) {
      this.physics.world.removeCollider(collider, false);
      this.colliders.splice(this.colliders.findIndex((c) => c.collider === collider), 1);
    }
    this.seatColliders = seatBays(this.seating).map(({ a, b, side, z }) => this.addCollider(a, b, FLOOR, FLOOR + 0.46, Math.min(side * z, side * W), Math.max(side * z, side * W)));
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
    if (this.variant === 'silver') return;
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
    for (const { collider } of this.colliders) this.physics.world.removeCollider(collider, false);
    this.colliders.length = 0;
    this.doorColliders.length = 0;
    this.seatColliders = [];
    this.collidersBuilt = false;
    const signed = this.destSign !== null;
    this.releaseSigns();
    this.layout = layout;
    this.front = front;
    this.leaves.count = layout.doors.length * 4;
    if (signed) this.ensureSigns();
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

  /** Far from the player a train's colliders rest: there is nothing out there to hit, and Rapier need not move them. */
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
    for (const s of [-1, 1] as const) {
      const open = s === side ? o : 0;
      for (const d of this.stock.doors) {
        for (const half of [-1, 1]) {
          const x = d + half * (leafW / 2 + open * leafW * 0.95);
          m.makeRotationY(s > 0 ? 0 : Math.PI).setPosition(x, (FLOOR + DOOR_TOP) / 2, s * (W + 0.02));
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
      // The C30's and the X60's bodies are pale and their numbers in dark paint; the C30's run from 2301.
      ctx.fillStyle = front === 'round' || front === 'x1' ? '#ffffff' : '#2b2f35';
      // Bold digits so the small X1 numbers under the headlamps read clearly from the platform.
      ctx.font = `700 ${front === 'x1' ? 84 : 40}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // The commuter trains' X60 and X60B units run from 6001 to 6129, the X1's from 3001 to 3104.
      const number = front === 'x60' ? 6001 + (this.id % 129) : front === 'x1' ? 3001 + (this.id % 104) : front === 'c30' ? 2301 + (this.id % 116) : 2100 + this.id;
      ctx.fillText(`${number}`, w / 2, h / 2 + 3);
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
        if (child.userData.top) {
          const k = top++;
          child.userData.shown = front === 'x1' || (front === 'x60' && k === 0);
          if (front === 'x60') {
            // Tilted to lie flush on the curved brow.
            child.position.set(end * X60_LAMP.topX, X60_LAMP.topY, 0);
            child.rotation.z = end * X60_LAMP.topTilt;
          } else {
            child.position.set(end * X1_LAMP.markerX, X1_LAMP.markerY, (k ? 1 : -1) * X1_LAMP.markerZ);
            child.rotation.z = 0;
          }
          continue;
        }
        child.geometry = c30Front ? stripLamp : roundLamp;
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
      // The X60's top lamp and the X1's marker lamps are headlamps only, dark at the rear.
      if (c.userData.top) { c.visible = ahead && c.userData.shown === true; return; }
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
    return Math.abs(p.x - at.x) < L - 0.1 && Math.abs(p.z - at.z) < W + 0.05 && y > FLOOR - 0.3 && y < TRAIN_ROOF;
  }

  /** Does the train body overlap someone standing on the track at `p` (feet)? */
  hits(p: Vector3): boolean {
    const y = p.y - this.position.y;
    return Math.abs(p.x - this.position.x) < L + NOSE + 0.3 && Math.abs(p.z - this.position.z) < W + 0.35 && y < FLOOR - 0.2 && y > -2;
  }
}
