import { CanvasTexture, CapsuleGeometry, Color, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, type Material } from 'three';
import { PLATFORM_Y } from './layout';

/**
 * Stylized people built from capsules: one instanced draw for a whole group.
 * Passengers, inspectors, the busker, the night cleaner and the ghosts of
 * other players all share this. Men, women and children differ in build and
 * hair; a look can add a skirt, a guitar case instead of a backpack and a
 * thing in the hand, all within the same sixteen parts.
 */

export const PARTS = 16;

export interface FigurePose {
  x: number;
  z: number;
  yaw: number;
  walking: boolean;
  seated?: boolean;
  /** Feet height; defaults to the platform. */
  y?: number;
  /** Carries a folded umbrella. */
  umbrella?: boolean;
  /** What the right hand holds. Its colour is the look's `prop`. */
  carry?: Carry;
  /** Body size; children are about 0.6. */
  scale?: number;
  /** Overrides the build the figure was painted with. */
  build?: Build;
  /** A faster, longer stride. */
  running?: boolean;
  /**
   * The right arm: waving, gripping an overhead rail, fanning the face, or held up in front (a phone, a paper, a
   * saxophone: say which with `carry`). `pray` takes both arms: palms together in front of the chest.
   */
  arm?: 'wave' | 'hold' | 'fan' | 'phone' | 'pray';
  /** Head tilt toward the right shoulder, in radians (dozing against a window). */
  lean?: number;
  /** Head turn relative to the body, replacing the idle glances. */
  look?: number;
  /** Lean of the whole body forward (+) or back, pivoting at the feet. */
  sway?: number;
}

export type Carry = 'umbrella' | 'bag' | 'lantern' | 'flowers' | 'paper' | 'map' | 'balloon' | 'candle'
  | 'handbag' | 'briefcase' | 'shopping' | 'bluebag' | 'coffee' | 'phone';

export type Build = 'man' | 'woman' | 'child';
/** What is on the back: a backpack (coloured `bag`), nothing, or a guitar case. */
export type Back = 'backpack' | 'none' | 'guitar';

export interface FigureLook {
  coat: number;
  skin: number;
  /** Hair, or a hat. */
  hair: number;
  bag: number;
  trousers: number;
  shoes: number;
  /** The torso can differ from the sleeves, e.g. a high-visibility vest. */
  torso?: number;
  prop?: number;
  build?: Build;
  /** Long hair, to the shoulders. */
  long?: boolean;
  /** A skirt or dress over the thighs, and what shows below it (tights or bare legs). */
  skirt?: number;
  legs?: number;
  back?: Back;
  /** What the right hand holds when the pose does not say. */
  carry?: Carry;
}

interface Shape {
  build: Build;
  long: boolean;
  skirt: boolean;
  back: Back;
  carry?: Carry;
}

/** The shape each figure was painted with, per mesh. */
const shapes = new WeakMap<InstancedMesh, Shape[]>();

let geometry: CapsuleGeometry | null = null;
let material: MeshLambertMaterial | null = null;
let contactShadowGeo: PlaneGeometry | null = null;
let contactShadowMat: MeshBasicMaterial | null = null;

/** Soft radial ground contact shadow texture, created once on demand. */
function shadowTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(6, 9, 14, 0.44)');
  g.addColorStop(0.55, 'rgba(6, 9, 14, 0.22)');
  g.addColorStop(1, 'rgba(6, 9, 14, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

/** Instanced ground contact shadows (2 triangles per figure, single-sided, one draw call). */
export function shadowMesh(count: number): InstancedMesh {
  if (!contactShadowGeo) {
    contactShadowGeo = new PlaneGeometry(0.76, 0.76);
    contactShadowGeo.rotateX(-Math.PI / 2);
  }
  if (!contactShadowMat) {
    const map = shadowTexture();
    contactShadowMat = new MeshBasicMaterial({
      color: map ? 0xffffff : 0x06090e,
      map,
      transparent: true,
      opacity: map ? 1 : 0.22,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
  }
  const mesh = new InstancedMesh(contactShadowGeo, contactShadowMat, count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.name = 'figure-shadows';
  return mesh;
}

/** Places contact shadow `i` flat on the floor under a figure's feet. */
export function drawShadow(mesh: InstancedMesh, i: number, x: number, y: number, z: number, scale = 1): void {
  const arr = mesh.instanceMatrix.array as Float32Array;
  const o = i * 16;
  arr[o] = scale; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
  arr[o + 4] = 0; arr[o + 5] = 1; arr[o + 6] = 0; arr[o + 7] = 0;
  arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = scale; arr[o + 11] = 0;
  arr[o + 12] = x; arr[o + 13] = y + 0.014; arr[o + 14] = z; arr[o + 15] = 1;
}

/** Hides contact shadow `i`. */
export function hideShadow(mesh: InstancedMesh, i: number): void {
  writeHidden(mesh.instanceMatrix.array as Float32Array, i);
}

/** Limits drawn contact shadows to the active figure prefix. */
export function shadowCount(mesh: InstancedMesh, figures: number): void {
  mesh.count = Math.max(0, Math.min(figures, mesh.instanceMatrix.count));
}

export function figureMesh(count: number, mat?: Material): InstancedMesh {
  // One ring per cap and six around: stylized low-poly silhouette at a third of the original 3x8 triangles.
  geometry ??= new CapsuleGeometry(0.5, 1, 1, 6);
  material ??= new MeshLambertMaterial({ color: 0xffffff });
  const mesh = new InstancedMesh(geometry, mat ?? material, count * PARTS);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  // Visibility is bounded explicitly because the instance transforms move.
  mesh.frustumCulled = false;
  return mesh;
}

const color = new Color();

export function paintFigure(mesh: InstancedMesh, i: number, look: FigureLook): void {
  const colors = [look.torso ?? look.coat, look.skin, look.skin, look.hair, look.bag];
  for (let side = 0; side < 2; side++) colors.push(look.coat, look.skin, look.skirt ?? look.trousers, look.legs ?? look.trousers, look.shoes);
  colors.push(look.prop ?? 0x1c1f24);
  colors.forEach((c, part) => mesh.setColorAt(i * PARTS + part, color.setHex(c)));
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  let list = shapes.get(mesh);
  if (!list) shapes.set(mesh, (list = []));
  list[i] = { build: look.build ?? 'man', long: look.long ?? false, skirt: look.skirt !== undefined, back: look.back ?? 'backpack', carry: look.carry };
}

/** The phone arm: held out at chest height, in front of the body. */
const PHONE_FORWARD = -0.95;
const PHONE_IN = -0.3;
/** The phone above the fist. */
const PHONE_OFFSET = [-0.01, 0.09, 0.02] as const;

/** Where the screen of a phone held in the phone pose is, in the figure's own coordinates, for its glow. */
export function phoneScreen(seated: boolean): [number, number, number] {
  const dx = Math.sin(PHONE_IN);
  const dy = -Math.cos(PHONE_IN) * Math.cos(PHONE_FORWARD);
  const dz = -Math.cos(PHONE_IN) * Math.sin(PHONE_FORWARD);
  return [0.24 + dx * 0.6 + PHONE_OFFSET[0], 1.39 + (seated ? -0.31 : 0) + dy * 0.6 + PHONE_OFFSET[1], dz * 0.6 + PHONE_OFFSET[2]];
}

/**
 * Draws only the first `figures` figures of a mesh. Hidden figures are scaled to nothing but their triangles are
 * still sent through the GPU, so a mesh with its last figures unused should stop before them.
 */
export function drawCount(mesh: InstancedMesh, figures: number): void {
  mesh.count = Math.max(0, Math.min(figures * PARTS, mesh.instanceMatrix.count));
}

function writeHidden(arr: Float32Array, index: number): void {
  const o = index * 16;
  arr[o] = 0; arr[o + 1] = 0; arr[o + 2] = 0; arr[o + 3] = 0;
  arr[o + 4] = 0; arr[o + 5] = 0; arr[o + 6] = 0; arr[o + 7] = 0;
  arr[o + 8] = 0; arr[o + 9] = 0; arr[o + 10] = 0; arr[o + 11] = 0;
  arr[o + 12] = 0; arr[o + 13] = 0; arr[o + 14] = 0; arr[o + 15] = 1;
}

export function hideFigure(mesh: InstancedMesh, i: number): void {
  const arr = mesh.instanceMatrix.array as Float32Array;
  const base = i * PARTS;
  for (let p = 0; p < PARTS; p++) writeHidden(arr, base + p);
}

/** Poses figure `i`. `clock` drives gait, glances and dozing. */
export function drawFigure(mesh: InstancedMesh, i: number, pose: FigurePose, clock: number): void {
  const shape = shapes.get(mesh)?.[i];
  const build = pose.build ?? shape?.build ?? 'man';
  const woman = build === 'woman';
  const child = build === 'child';
  const size = pose.scale ?? (child ? 0.6 : pose.seated ? 1 : (woman ? 0.9 : 0.95) + (i % 4) * 0.04);
  /** Shoulders, and a child's larger head. */
  const shoulder = woman ? 0.215 : 0.24;
  const head = child ? 1.2 : 1;
  const sit = pose.seated ? -0.31 : 0;
  const stride = pose.running ? 0.55 : 0.3;
  const gait = pose.walking ? Math.sin(clock * (pose.running ? 7 : 3.5) + i) * stride : 0;

  // Root transform: T(pose) * Ry(yaw) * Rx(sway) * S(size), matching Euler 'YXZ' with z = 0.
  const sway = pose.sway ?? 0;
  const cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw);
  const cx = sway ? Math.cos(sway) : 1, sx = sway ? Math.sin(sway) : 0;
  const r00 = cy * size, r10 = 0, r20 = -sy * size;
  const r01 = sy * sx * size, r11 = cx * size, r21 = cy * sx * size;
  const r02 = sy * cx * size, r12 = -sx * size, r22 = cy * cx * size;
  const r03 = pose.x, r13 = pose.y ?? PLATFORM_Y, r23 = pose.z;

  const arr = mesh.instanceMatrix.array as Float32Array;
  const base = i * PARTS;
  let partIndex = base;
  const lean = pose.lean ?? 0;
  const headYaw = pose.look ?? Math.sin(clock * 0.35 + i * 2) * 0.18;
  const headPitch = pose.seated && i % 4 === 0 && !lean ? 0.15 + Math.sin(clock * 0.6) * 0.06 : 0;
  const leanSin = lean ? Math.sin(lean) : 0;
  const leanOneMinusCos = lean ? 1 - Math.cos(lean) : 0;

  const add = (px: number, py: number, pz: number, width: number, height: number, depth: number, ax = 0, az = 0) => {
    const slot = partIndex - base;
    let ay = 0;
    if (slot === 2 || slot === 3) {
      ay = headYaw;
      if (headPitch) ax = headPitch;
      if (lean) {
        // The head rests toward the right shoulder, pivoting at the neck.
        az = -lean;
        const dy = py - 1.46 - sit;
        px += leanSin * dy;
        py -= leanOneMinusCos * dy;
      }
    }
    const syPart = height * 0.5;
    const o = partIndex++ * 16;
    // Fast path: axis-aligned part (no rotation).
    if (ax === 0 && ay === 0 && az === 0) {
      arr[o] = r00 * width; arr[o + 1] = r10 * width; arr[o + 2] = r20 * width; arr[o + 3] = 0;
      arr[o + 4] = r01 * syPart; arr[o + 5] = r11 * syPart; arr[o + 6] = r21 * syPart; arr[o + 7] = 0;
      arr[o + 8] = r02 * depth; arr[o + 9] = r12 * depth; arr[o + 10] = r22 * depth; arr[o + 11] = 0;
      arr[o + 12] = r00 * px + r01 * py + r02 * pz + r03;
      arr[o + 13] = r10 * px + r11 * py + r12 * pz + r13;
      arr[o + 14] = r20 * px + r21 * py + r22 * pz + r23;
      arr[o + 15] = 1;
      return;
    }
    // General XYZ Euler rotation matrix * S(width, syPart, depth), multiplied on the left by root.
    const c1 = ax ? Math.cos(ax) : 1, s1 = ax ? Math.sin(ax) : 0;
    const c2 = ay ? Math.cos(ay) : 1, s2 = ay ? Math.sin(ay) : 0;
    const c3 = az ? Math.cos(az) : 1, s3 = az ? Math.sin(az) : 0;
    // Three.js Euler 'XYZ' = Rx(ax) * Ry(ay) * Rz(az):
    const p00 = c2 * c3 * width;
    const p01 = -c2 * s3 * syPart;
    const p02 = s2 * depth;
    const p10 = (c1 * s3 + s1 * s2 * c3) * width;
    const p11 = (c1 * c3 - s1 * s2 * s3) * syPart;
    const p12 = -s1 * c2 * depth;
    const p20 = (s1 * s3 - c1 * s2 * c3) * width;
    const p21 = (s1 * c3 + c1 * s2 * s3) * syPart;
    const p22 = c1 * c2 * depth;
    arr[o] = r00 * p00 + r01 * p10 + r02 * p20;
    arr[o + 1] = r10 * p00 + r11 * p10 + r12 * p20;
    arr[o + 2] = r20 * p00 + r21 * p10 + r22 * p20;
    arr[o + 3] = 0;
    arr[o + 4] = r00 * p01 + r01 * p11 + r02 * p21;
    arr[o + 5] = r10 * p01 + r11 * p11 + r12 * p21;
    arr[o + 6] = r20 * p01 + r21 * p11 + r22 * p21;
    arr[o + 7] = 0;
    arr[o + 8] = r00 * p02 + r01 * p12 + r02 * p22;
    arr[o + 9] = r10 * p02 + r11 * p12 + r12 * p22;
    arr[o + 10] = r20 * p02 + r21 * p12 + r22 * p22;
    arr[o + 11] = 0;
    arr[o + 12] = r00 * px + r01 * py + r02 * pz + r03;
    arr[o + 13] = r10 * px + r11 * py + r12 * pz + r13;
    arr[o + 14] = r20 * px + r21 * py + r22 * pz + r23;
    arr[o + 15] = 1;
  };
  add(0, 1.12 + sit, 0, woman ? 0.37 : 0.4, 0.6, woman ? 0.24 : 0.25);
  add(0, 1.46 + sit, 0, 0.11, 0.13, 0.11);
  const hy = 1.61 + sit + (head - 1) * 0.14;
  add(0, hy, 0, 0.23 * head, 0.29 * head, 0.23 * head);
  if (shape?.long) add(0, hy - 0.02, -0.035, 0.26 * head, 0.37 * head, 0.25 * head);
  else add(0, hy + 0.1 * head, -0.018, 0.24 * head, 0.13 * head, 0.235 * head);
  const back = shape?.back ?? 'backpack';
  if (back === 'guitar') add(0.03, 1.05 + sit * 0.4, -0.21, 0.3, 1.05, 0.12, 0, 0.14);
  else if (back === 'backpack') add(0, 1.15 + sit, -0.19, 0.28, 0.38, 0.17);
  else writeHidden(arr, partIndex++);
  let handX = shoulder, handY = 0.87 + sit, handZ = -Math.sin(gait) * 0.4;
  const skirt = shape?.skirt ?? false;
  for (let side = -1; side <= 1; side += 2) {
    const swing = side * gait;
    if (pose.arm === 'pray') {
      // Each arm runs from the shoulder in to the hands, which meet in front of the chest.
      const syArm = 1.39 + sit;
      const tipX = side * 0.035, tipY = 1.2 + sit, tipZ = 0.27;
      const ux = tipX - side * shoulder;
      const uy = tipY - syArm;
      const uz = tipZ;
      const length = Math.hypot(ux, uy, uz);
      add(side * shoulder + ux * 0.5, syArm + uy * 0.5, uz * 0.5, 0.1, length, 0.11, Math.atan2(-uz, -uy), Math.asin(ux / length));
      add(tipX, tipY + 0.04, tipZ, 0.07, 0.16, 0.09);
      handX = tipX; handY = tipY; handZ = tipZ;
    } else if (side > 0 && pose.arm) {
      // A raised or bent right arm, from the shoulder along direction d.
      let a = Math.PI;
      let b = 0;
      if (pose.arm === 'wave') b = 0.35 + Math.sin(clock * 9 + i) * 0.4;
      if (pose.arm === 'fan') { a = -Math.PI * 0.74; b = Math.sin(clock * 11 + i) * 0.25; }
      if (pose.arm === 'phone') { a = PHONE_FORWARD; b = PHONE_IN; }
      const dx = Math.sin(b);
      const dy = -Math.cos(b) * Math.cos(a);
      const dz = -Math.cos(b) * Math.sin(a);
      const syArm = 1.39 + sit;
      add(shoulder + dx * 0.26, syArm + dy * 0.26, dz * 0.26, 0.11, 0.52, 0.12, a, b);
      handX = shoulder + dx * 0.6; handY = syArm + dy * 0.6; handZ = dz * 0.6;
      add(handX, handY, handZ, 0.09, 0.13, 0.095);
    } else {
      const sinSwing = Math.sin(swing);
      add(side * shoulder, 1.13 + sit, -sinSwing * 0.2, 0.11, 0.52, 0.12, -swing);
      add(side * shoulder, 0.87 + sit, -sinSwing * 0.4, 0.09, 0.13, 0.095);
    }
    // A skirt: the thighs widen and meet, and hardly swing.
    if (pose.seated) {
      if (skirt) add(side * 0.09, 0.55, 0.1, 0.21, 0.44, 0.2, Math.PI / 2);
      else add(side * 0.105, 0.54, 0.12, 0.14, 0.42, 0.15, Math.PI / 2);
      add(side * 0.105, 0.28, 0.32, 0.14, 0.44, 0.15);
      add(side * 0.105, 0.075, 0.38, 0.15, 0.12, 0.25);
    } else {
      const sin = Math.sin(swing), cos = Math.cos(swing);
      if (skirt) add(side * 0.085, 0.72, -0.21 * Math.sin(swing * 0.3), 0.22, 0.46, 0.25, swing * 0.3);
      else add(side * 0.105, 0.9 - 0.21 * cos, -0.21 * sin, 0.14, 0.42, 0.15, swing);
      add(side * 0.105, 0.9 - 0.63 * cos, -0.63 * sin, 0.14, 0.42, 0.15, swing);
      add(side * 0.105, 0.9 - 0.825 * cos, 0.05 - 0.84 * sin, 0.15, 0.12, 0.28);
    }
  }
  // A pose's own prop wins; a raised arm is busy, so the everyday one is left out.
  const carry = pose.carry ?? (pose.umbrella ? 'umbrella' : pose.arm ? undefined : shape?.carry);
  // A folded umbrella hangs from the right hand, swinging with the arm.
  if (carry === 'umbrella' && !pose.seated && !pose.arm) add(0.25, 0.47, -Math.sin(gait) * 0.4, 0.05, 0.82, 0.05, gait * 0.4);
  else if (carry === 'bag') add(handX + 0.02, handY - 0.24, handZ, 0.2, 0.34, 0.13);
  else if (carry === 'lantern') add(handX + 0.02, handY - 0.2, handZ, 0.2, 0.2, 0.2);
  else if (carry === 'flowers') add(handX - 0.1, handY + 0.12, handZ + 0.12, 0.17, 0.36, 0.17, 0.5);
  else if (carry === 'paper') add(handX, handY + 0.08, handZ + 0.04, 0.24, 0.32, 0.02);
  else if (carry === 'map') add(handX - 0.2, handY + 0.16, handZ + 0.22, 0.5, 0.36, 0.02, -0.5);
  else if (carry === 'balloon') add(handX, handY + 0.95 + Math.sin(clock * 1.3 + i) * 0.05, handZ + Math.sin(clock * 0.9 + i) * 0.06, 0.3, 0.36, 0.3);
  else if (carry === 'candle') add(handX, handY + 0.12, handZ + 0.05, 0.04, 0.24, 0.04);
  else if (carry === 'handbag') add(handX + 0.03, handY - 0.13, handZ, 0.09, 0.22, 0.28);
  else if (carry === 'briefcase') {
    if (pose.seated) add(0.3, 0.17, 0.28, 0.08, 0.3, 0.44);
    else add(handX + 0.08 / 3, handY - 0.17, handZ, 0.08, 0.3, 0.44);
  } else if (carry === 'shopping') {
    if (pose.seated) add(0.3, 0.23, 0.28, 0.2, 0.42, 0.3);
    else add(handX + 0.2 / 3, handY - 0.23, handZ, 0.2, 0.42, 0.3);
  } else if (carry === 'bluebag') {
    if (pose.seated) add(0.3, 0.27, 0.28, 0.26, 0.5, 0.56);
    else add(handX + 0.26 / 3, handY - 0.27, handZ, 0.26, 0.5, 0.56);
  } else if (carry === 'coffee') add(handX, handY + 0.09, handZ + 0.03, 0.085, 0.14, 0.085);
  // Upright above the fist, tilted so the screen faces the eyes.
  else if (carry === 'phone') add(handX + PHONE_OFFSET[0], handY + PHONE_OFFSET[1], handZ + PHONE_OFFSET[2], 0.085, 0.17, 0.03, 0.7);
  else writeHidden(arr, partIndex);
}
