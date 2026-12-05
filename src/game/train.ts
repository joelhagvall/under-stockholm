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
} from 'three';
import { createCanvasSign, fitText, FONT, MONO, redraw, type CanvasSign } from './gfx/signs';
import { detailTexture, doorLeafTexture } from './gfx/textures';
import { CAB_DEPTH, CABIN_DESIGN as I, DOOR_HALF_W, DOOR_TOP, TRAIN_ROOF, type Stock } from './layout';
import { DOOR_PASSABLE } from './feel';
import { C30_LAMP, c30LightRing, CAB_X, FLOOR, L, NOSE, seatBays, seatStyle, stockOf, trainModel, W, wallSegments, type SeatStyle, type TrainVariant } from './trainModel';
import { headlightBeam } from './headlights';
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

const CLEAR_GLASS = { color: 0x34495a, opacity: 0.32 };
const FOGGED_GLASS = { color: 0xc3ccd0, opacity: 0.55 };

/** Winter mist on the windows of every C20: 0 clear, 1 fully fogged. */
export function setWindowFog(amount: number): void {
  const k = Math.max(0, Math.min(1, amount));
  glassMaterial.color.setHex(CLEAR_GLASS.color).lerp(tmpColor.setHex(FOGGED_GLASS.color), k);
  glassMaterial.opacity = CLEAR_GLASS.opacity + (FOGGED_GLASS.opacity - CLEAR_GLASS.opacity) * k;
}
const tmpColor = new Color();

/** The older stock's groups of four, which have no displays inside. */
const classicStyle = (style: SeatStyle) => style === 'classic' || style === 'classic30';

/** Silverpilen gets private materials so it can flicker and fade on its own. */
function variantMaterials(variant: TrainVariant) {
  if (variant !== 'silver') return { exterior: exteriorMaterial, glass: glassMaterial, door: doorMaterial };
  return {
    exterior: new MeshLambertMaterial({ vertexColors: true, map: detailTexture(), side: DoubleSide, transparent: true }),
    glass: glassy(new MeshBasicMaterial({ color: 0x2c3b36, transparent: true, opacity: 0.4, depthWrite: false, side: DoubleSide, forceSinglePass: true })),
    door: new MeshLambertMaterial({ color: 0xb4b8bb, transparent: true }),
  };
}

/** Amber dot-matrix text on black, as on the C20's signs. */
function drawDestination(sign: CanvasSign, text: string): void {
  redraw(sign, (ctx, w, h) => {
    ctx.fillStyle = '#050607';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffb444';
    fitText(ctx, text, w - 24, 700, 50, MONO);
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

/**
 * How a train's front is laid out: the round lamps under the C20's windscreen (and the old stock's), the C30's lamp
 * strips and ring of light, or the X60's nearly upright front (`x60Front.ts`).
 */
type Front = 'round' | 'c30' | 'x60';

function frontOf(variant: TrainVariant): Front {
  return variant === 'c30' ? 'c30' : variant === 'x60' ? 'x60' : 'round';
}

/** Merged sign geometries for a train: 3 draw calls per train instead of 22, owned and disposed with its signs. */
function buildTrainSignGeometry(stock: Stock, front: Front): { dest: BufferGeometry; logo: BufferGeometry; info: BufferGeometry } {
  const destQuads: Array<(add: (x: number, y: number, z: number, u: number, v: number) => void) => void> = [];
  const logoQuads: Array<(add: (x: number, y: number, z: number, u: number, v: number) => void) => void> = [];
  const infoQuads: Array<(add: (x: number, y: number, z: number, u: number, v: number) => void) => void> = [];
  for (const end of [-1, 1] as const) {
    const fx = end * (L + NOSE + 0.03);
    if (front === 'x60') {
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
      logoQuads.push(zSignQuad(cx + 8.8, 1.68, side * (W + 0.025), 0.65, 0.24, side));
      // On the X60 the side destination sits inside the top of a window pane, clear of the blue cantrail band.
      if (front === 'x60') destQuads.push(zSignQuad(cx + 1.96, 2.81, side * (W + 0.025), 1.35, 0.2, side));
      else destQuads.push(zSignQuad(cx + 2.6, 3.2, side * (W + 0.025), 1.55, 0.24, side));
    }
    for (const f of [-1, 1] as const) {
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
  /** Its units, sections and doors: the C30's on the red line, else the C20's. */
  readonly stock: Stock;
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
    this.stock = stockOf(variant);
    this.look = variant;
    this.interior = model.interior.clone();
    this.exteriorMesh = new Mesh(model.exterior, mats.exterior);
    this.glassMesh = new Mesh(model.glass, mats.glass);
    this.group.add(this.exteriorMesh, this.interior, this.glassMesh);
    this.collectInterior();
    if (variant === 'silver') this.fadeMaterials.push(mats.exterior, mats.door, ...this.interiorColors.map((entry) => entry.material));

    this.leaves = new InstancedMesh(leafGeometry, [doorEdgeMaterial, doorEdgeMaterial, doorEdgeMaterial, doorEdgeMaterial, mats.door, interiorDoorMaterial], this.stock.doors.length * 4);
    this.doorLook = mats.door;
    this.group.add(this.leaves);
    for (const end of [-1, 1]) {
      const lampZ = this.stock.id === 'c30' ? C30_LAMP.z : this.stock.id === 'x60' ? X60_LAMP.z : 0.83;
      const lampY = this.stock.id === 'x60' ? X60_LAMP.y : 1.73;
      const beam = headlightBeam(L + NOSE, lampY, lampZ);
      beam.scale.x = end;
      beam.visible = false;
      this.beams.push(beam);
      this.group.add(beam);
      const tail = headlightBeam(L + NOSE, lampY, lampZ, true);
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
      if (this.stock.id === 'x60') {
        // The X60's lamp top centre over the windscreen, tilted to lie flush on the curved brow, lit only ahead.
        const top = new Mesh(roundLamp, headMaterial);
        top.position.set(end * X60_LAMP.topX, X60_LAMP.topY, 0);
        top.rotation.z = end * X60_LAMP.topTilt;
        top.userData.top = true;
        g.add(top);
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
    this.destSign = createCanvasSign(512, 80);
    this.insideSign = createCanvasSign(512, 80);
    this.infoSign = createCanvasSign(512, 96);
    // The car number, on a transparent plate for the nose and the sides. No operator's logo: the game is not SL's.
    this.logoSign = createCanvasSign(256, 96);
    this.logoSign.material.transparent = true;
    const geoms = buildTrainSignGeometry(this.stock, this.front);
    this.destMesh = new Mesh(geoms.dest, this.destSign.material);
    this.logoMesh = new Mesh(geoms.logo, this.logoSign.material);
    this.infoMesh = new Mesh(geoms.info, this.infoSign.material);
    this.signs.add(this.destMesh, this.logoMesh, this.infoMesh);
    this.displays = new Mesh(displayGeometry(this.stock), this.insideSign.material);
    this.displays.visible = this.interiorShown && !classicStyle(this.seating);
    this.group.add(this.displays);
    this.paintLogo();
    if (this.destText) drawDestination(this.destSign, this.destText);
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

  /** Changes how the train looks: today's, or the time machine's old green trains (on its own stock's layout). */
  setLook(era: 'c20' | 'retro'): void {
    if (this.variant === 'silver') return;
    const c30 = this.stock.id === 'c30';
    // The commuter trains keep their X60s in the time machine too.
    const variant: TrainVariant = this.stock.id === 'x60' ? 'x60' : era === 'retro' ? (c30 ? 'retro30' : 'retro') : c30 ? 'c30' : 'c20';
    if (variant === this.look) return;
    this.look = variant;
    this.placeLamps(frontOf(variant));
    this.dressFront(frontOf(variant));
    const model = trainModel(variant);
    this.exteriorMesh.geometry = model.exterior;
    this.glassMesh.geometry = model.glass;
    const next = model.interior.clone();
    next.visible = this.interiorShown;
    this.group.remove(this.interior);
    this.interior = next;
    this.group.add(next);
    this.collectInterior();
    (this.leaves.material as Material[])[4] = era === 'retro' ? retroDoorMaterial : this.doorLook;
    if (this.displays) this.displays.visible = this.interiorShown && !classicStyle(this.seating);
    if (this.collidersBuilt) {
      this.addSeatColliders();
      for (const collider of this.seatColliders) collider.setEnabled(this.solid);
      this.placeColliders();
    }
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
    if (this.displays) this.displays.visible = shown && !classicStyle(this.seating);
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
    this.setDoors(Math.max(0, open), this.doorSide);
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
    const m = new Matrix4();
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
      ctx.fillStyle = front === 'round' ? '#ffffff' : '#2b2f35';
      ctx.font = `700 40px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // The commuter trains' X60 and X60B units run from 6001 to 6129.
      ctx.fillText(`${front === 'x60' ? 6001 + (this.id % 129) : front === 'c30' ? 2301 + (this.id % 116) : 2100 + this.id}`, w / 2, h / 2 + 1);
    });
  }

  /** The C30's narrow lamps on the cheeks and its ring of light, the X60's in its pods, or the round lamps under the windscreen. */
  private placeLamps(front: Front): void {
    const c30Front = front === 'c30';
    // The time machine's old stock on the C30's layout has its lamps closer together.
    if (this.stock.id === 'c30') for (const beam of [...this.beams, ...this.tails]) beam.scale.z = c30Front ? 1 : 0.83 / C30_LAMP.z;
    for (const g of this.heads) {
      for (const child of g.children as Mesh[]) {
        if (child.userData.ring) { child.visible = c30Front; continue; }
        if (child.userData.top) continue;
        child.geometry = c30Front ? stripLamp : roundLamp;
        child.position.y = c30Front ? C30_LAMP.y : front === 'x60' ? X60_LAMP.y : 1.73;
        child.position.z = Math.sign(child.position.z) * (c30Front ? C30_LAMP.z : front === 'x60' ? X60_LAMP.z : 0.83);
      }
    }
  }

  /** +1 when heading toward +x, -1 toward -x, 0 before it has been set. */
  get heading(): number {
    return this.headDir;
  }

  /** +1 when heading toward +x. Swaps head and tail lights. */
  setHeading(dir: 1 | -1): void {
    if (dir === this.headDir) return;
    this.headDir = dir;
    const light = (g: Group, ahead: boolean) => g.children.forEach((c) => {
      // The X60's top lamp is a headlamp only, dark at the rear.
      if (c.userData.top) { c.visible = ahead; return; }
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
      if (this.destSign) drawDestination(this.destSign, text);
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
