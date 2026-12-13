import { Box3, BufferAttribute, BufferGeometry, Matrix3, Matrix4, Sphere, Vector3 } from 'three';
import type { RGB } from './color';

/** A flat color, or a function that paints each vertex from its position and face normal. */
export type Paint = RGB | ((p: Vector3, n: Vector3) => RGB);

export interface BakeLight {
  x: number;
  y: number;
  z: number;
  color: RGB;
  intensity: number;
  range: number;
}

export type BoxFace = 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz';

export type UV = [number, number];

export interface TriOptions {
  /** Per-vertex normals for smooth shading. Defaults to the face normal. */
  normals?: [Vector3, Vector3, Vector3];
  /** Per-vertex texture coordinates. Defaults to a box projection in meters. */
  uvs?: [UV, UV, UV];
  /** Per-vertex colors, already painted; `paint` is then ignored. */
  colors?: [RGB, RGB, RGB];
}

/** A growable Float32Array, so building never goes through boxed JS numbers. */
class FloatList {
  private data = new Float32Array(0);
  length = 0;

  push3(a: number, b: number, c: number): void {
    if (this.length + 3 > this.data.length) this.grow();
    this.data[this.length++] = a;
    this.data[this.length++] = b;
    this.data[this.length++] = c;
  }

  push2(a: number, b: number): void {
    if (this.length + 2 > this.data.length) this.grow();
    this.data[this.length++] = a;
    this.data[this.length++] = b;
  }

  /**
   * The filled part, handed over as a view of the buffer, and the list starts empty: no copy, which for a big layer
   * would stall a build on the way, and nothing pushed afterwards can reach what was taken. The view keeps the
   * buffer's spare tail until it goes (`dropArray` in `Section`, once the GPU has it).
   */
  take(): Float32Array {
    const taken = this.data.subarray(0, this.length);
    this.data = new Float32Array(0);
    this.length = 0;
    return taken;
  }

  private grow(): void {
    const next = new Float32Array(Math.max(1024, this.data.length * 2));
    next.set(this.data);
    this.data = next;
  }
}

export interface BoxLike {
  x: number;
  y: number;
  z: number;
}

/**
 * Part of what is built moved elsewhere as it is added: the vertices a fold `takes` go through `move`, a mirror across
 * z = 0 (and a drop), so a triangle wholly taken is turned round to face out still. See `STACK`: one half of a
 * two-level station folded under the other.
 */
export interface Fold {
  takes(v: BoxLike): boolean;
  move(v: Vector3): void;
}

/**
 * Accumulates flat-shaded, vertex-colored triangles. Everything static in the
 * world is built through this so a whole station collapses into one draw call.
 */
export class MeshBuilder {
  private pos = new FloatList();
  private nor = new FloatList();
  private col = new FloatList();
  private uv = new FloatList();
  private readonly ab = new Vector3();
  private readonly ac = new Vector3();
  private readonly n = new Vector3();
  private readonly gq0 = new Vector3();
  private readonly gq1 = new Vector3();
  private readonly gq2 = new Vector3();
  private readonly gq3 = new Vector3();
  private readonly gqEdge = new Vector3();
  private readonly b0 = new Vector3();
  private readonly b1 = new Vector3();
  private readonly b2 = new Vector3();
  private readonly b3 = new Vector3();
  private readonly ga = new Vector3();
  private readonly gb = new Vector3();
  private readonly gc = new Vector3();
  private readonly gna = new Vector3();
  private readonly gnb = new Vector3();
  private readonly gnc = new Vector3();
  private readonly gnm = new Matrix3();

  /** Where some of what is built goes elsewhere (see `Fold`). */
  fold: Fold | null = null;
  private uvOriginX: number | null = null;

  /**
   * @param dry ignore all geometry, for passes that only want colliders and positions
   * @param uvPeriodX repeating texture period in meters along x: shifts box-projected UVs in double precision by an
   * exact integer number of periods so far stations (+/- 57 km) keep sub-pixel float32 UV precision
   */
  constructor(readonly dry = false, readonly uvPeriodX = 0) {}

  private localU(x: number): number {
    if (this.uvPeriodX <= 0) return x;
    if (this.uvOriginX === null) this.uvOriginX = Math.round(x / this.uvPeriodX) * this.uvPeriodX;
    return x - this.uvOriginX;
  }

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  private pushVertex(v: Vector3, n: Vector3, paint: Paint, ax: number, ay: number, az: number, colorOverride?: RGB, uvOverride?: UV): void {
    this.pos.push3(v.x, v.y, v.z);
    this.nor.push3(n.x, n.y, n.z);
    const color = colorOverride ?? (typeof paint === 'function' ? paint(v, n) : paint);
    this.col.push3(color[0], color[1], color[2]);
    if (uvOverride) this.uv.push2(uvOverride[0], uvOverride[1]);
    else if (ay >= ax && ay >= az) this.uv.push2(this.localU(v.x), v.z);
    else if (ax >= az) this.uv.push2(v.z, v.y);
    else this.uv.push2(this.localU(v.x), v.y);
  }

  tri(a: Vector3, b: Vector3, c: Vector3, paint: Paint, opts?: TriOptions): void {
    if (this.dry) return;
    if (this.fold && (this.fold.takes(a) || this.fold.takes(b) || this.fold.takes(c))) {
      this.folded(a, b, c, paint, opts);
      return;
    }
    this.ab.subVectors(b, a);
    this.ac.subVectors(c, a);
    this.n.crossVectors(this.ab, this.ac);
    const lenSq = this.n.lengthSq();
    if (lenSq < 1e-12) return;
    this.n.multiplyScalar(1 / Math.sqrt(lenSq));
    // Box projection axis, picked from the face normal so a face never smears.
    const ax = Math.abs(this.n.x), ay = Math.abs(this.n.y), az = Math.abs(this.n.z);
    const normals = opts?.normals;
    const colors = opts?.colors;
    const uvs = opts?.uvs;
    this.pushVertex(a, normals ? normals[0] : this.n, paint, ax, ay, az, colors?.[0], uvs?.[0]);
    this.pushVertex(b, normals ? normals[1] : this.n, paint, ax, ay, az, colors?.[1], uvs?.[1]);
    this.pushVertex(c, normals ? normals[2] : this.n, paint, ax, ay, az, colors?.[2], uvs?.[2]);
  }

  /**
   * A triangle the fold takes: painted where it was made, then moved, mirrored and wound the other way. One the fold
   * takes only part of is moved vertex by vertex (it is left to the builders not to make those).
   */
  private folded(a: Vector3, b: Vector3, c: Vector3, paint: Paint, opts?: TriOptions): void {
    const fold = this.fold!;
    this.ab.subVectors(b, a);
    this.ac.subVectors(c, a);
    const face = new Vector3().crossVectors(this.ab, this.ac);
    if (face.lengthSq() < 1e-12) return;
    face.normalize();
    const verts = [a, b, c];
    const colors = verts.map((v, i) => opts?.colors?.[i] ?? (typeof paint === 'function' ? paint(v, opts?.normals?.[i] ?? face) : paint));
    const normals = verts.map((_, i) => (opts?.normals?.[i] ?? face).clone());
    const uvs = opts?.uvs ?? verts.map((v) => {
      const ax = Math.abs(face.x), ay = Math.abs(face.y), az = Math.abs(face.z);
      return (ay >= ax && ay >= az ? [this.localU(v.x), v.z] : ax >= az ? [v.z, v.y] : [this.localU(v.x), v.y]) as [number, number];
    });
    const moved = verts.map((v) => {
      const out = v.clone();
      if (fold.takes(v)) fold.move(out);
      return out;
    });
    const whole = verts.every((v) => fold.takes(v));
    if (whole) for (const n of normals) n.z = -n.z;
    this.fold = null;
    // Mirrored, the same triangle is wound the other way round.
    const order = whole ? [0, 2, 1] : [0, 1, 2];
    const [i, j, k] = order;
    this.tri(moved[i], moved[j], moved[k], paint, {
      colors: [colors[i], colors[j], colors[k]],
      normals: [normals[i], normals[j], normals[k]],
      uvs: [uvs[i], uvs[j], uvs[k]],
    });
    this.fold = fold;
  }

  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, paint: Paint): void {
    this.tri(a, b, c, paint);
    this.tri(a, c, d, paint);
  }

  /**
   * Planar quad split into a grid of cells no larger than `cell` meters, so
   * baked lighting has enough vertices to show pools of light on big surfaces.
   */
  gridQuad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, paint: Paint, cell: number): void {
    if (this.dry) return;
    const nu = Math.max(1, Math.ceil(a.distanceTo(b) / cell));
    const nv = Math.max(1, Math.ceil(a.distanceTo(d) / cell));
    if (nu === 1 && nv === 1) {
      this.quad(a, b, c, d, paint);
      return;
    }
    const c0 = this.gq0, c1 = this.gq1, c2 = this.gq2, c3 = this.gq3, edge = this.gqEdge;
    for (let i = 0; i < nu; i++) {
      const u0 = i / nu, u1 = (i + 1) / nu;
      for (let j = 0; j < nv; j++) {
        const v0 = j / nv, v1 = (j + 1) / nv;
        c0.lerpVectors(a, b, u0); edge.lerpVectors(d, c, u0); c0.lerp(edge, v0);
        c1.lerpVectors(a, b, u1); edge.lerpVectors(d, c, u1); c1.lerp(edge, v0);
        c2.lerpVectors(a, b, u1); edge.lerpVectors(d, c, u1); c2.lerp(edge, v1);
        c3.lerpVectors(a, b, u0); edge.lerpVectors(d, c, u0); c3.lerp(edge, v1);
        this.quad(c0, c1, c2, c3, paint);
      }
    }
  }

  /** Axis-aligned box with outward-facing faces. `skip` omits hidden faces. */
  box(min: BoxLike, max: BoxLike, paint: Paint, skip: BoxFace[] = [], cell = 2.5): void {
    if (this.dry) return;
    // Across the middle of a fold, in two halves, so each is either taken whole or left whole.
    if (this.fold && min.z < 0 && max.z > 0 && (this.fold.takes({ x: (min.x + max.x) / 2, y: min.y, z: min.z }) || this.fold.takes({ x: (min.x + max.x) / 2, y: max.y, z: min.z }))) {
      this.box(min, { ...max, z: 0 }, paint, [...skip, 'pz'], cell);
      this.box({ ...min, z: 0 }, max, paint, [...skip, 'nz'], cell);
      return;
    }
    const x0 = min.x, y0 = min.y, z0 = min.z;
    const x1 = max.x, y1 = max.y, z1 = max.z;
    let mask = 0;
    for (let i = 0; i < skip.length; i++) {
      const k = skip[i];
      if (k === 'px') mask |= 1;
      else if (k === 'nx') mask |= 2;
      else if (k === 'py') mask |= 4;
      else if (k === 'ny') mask |= 8;
      else if (k === 'pz') mask |= 16;
      else if (k === 'nz') mask |= 32;
    }
    const a = this.b0, b = this.b1, c = this.b2, d = this.b3;
    if (!(mask & 1)) { a.set(x1, y0, z0); b.set(x1, y1, z0); c.set(x1, y1, z1); d.set(x1, y0, z1); this.gridQuad(a, b, c, d, paint, cell); }
    if (!(mask & 2)) { a.set(x0, y0, z0); b.set(x0, y0, z1); c.set(x0, y1, z1); d.set(x0, y1, z0); this.gridQuad(a, b, c, d, paint, cell); }
    if (!(mask & 4)) { a.set(x0, y1, z0); b.set(x0, y1, z1); c.set(x1, y1, z1); d.set(x1, y1, z0); this.gridQuad(a, b, c, d, paint, cell); }
    if (!(mask & 8)) { a.set(x0, y0, z0); b.set(x1, y0, z0); c.set(x1, y0, z1); d.set(x0, y0, z1); this.gridQuad(a, b, c, d, paint, cell); }
    if (!(mask & 16)) { a.set(x0, y0, z1); b.set(x1, y0, z1); c.set(x1, y1, z1); d.set(x0, y1, z1); this.gridQuad(a, b, c, d, paint, cell); }
    if (!(mask & 32)) { a.set(x0, y0, z0); b.set(x0, y1, z0); c.set(x1, y1, z0); d.set(x1, y0, z0); this.gridQuad(a, b, c, d, paint, cell); }
  }

  /** Appends any three.js geometry (indexed or not), optionally transformed. Source normals are kept, so curved geometry shades smoothly. */
  geometry(geo: BufferGeometry, matrix: Matrix4 | null, paint: Paint, preserveUvs = false): void {
    if (this.dry) return;
    const index = geo.index;
    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal');
    const uv = preserveUvs ? geo.getAttribute('uv') : null;
    const nm = matrix ? this.gnm.getNormalMatrix(matrix) : null;
    const a = this.ga, b = this.gb, c = this.gc;
    const va = this.gna, vb = this.gnb, vc = this.gnc;
    const norms: [Vector3, Vector3, Vector3] = [va, vb, vc];
    const uv0: UV = [0, 0], uv1: UV = [0, 0], uv2: UV = [0, 0];
    const uvs: [UV, UV, UV] | undefined = uv ? [uv0, uv1, uv2] : undefined;
    const opts: TriOptions = { normals: norms, uvs };
    const total = index ? index.count : p.count;
    const idxArr = index ? index.array : null;
    for (let i = 0; i < total; i += 3) {
      const i0 = idxArr ? idxArr[i] : i;
      const i1 = idxArr ? idxArr[i + 1] : i + 1;
      const i2 = idxArr ? idxArr[i + 2] : i + 2;
      a.fromBufferAttribute(p, i0);
      b.fromBufferAttribute(p, i1);
      c.fromBufferAttribute(p, i2);
      va.fromBufferAttribute(n, i0);
      vb.fromBufferAttribute(n, i1);
      vc.fromBufferAttribute(n, i2);
      if (matrix) {
        a.applyMatrix4(matrix);
        b.applyMatrix4(matrix);
        c.applyMatrix4(matrix);
      }
      if (nm) {
        va.applyMatrix3(nm).normalize();
        vb.applyMatrix3(nm).normalize();
        vc.applyMatrix3(nm).normalize();
      }
      if (uv) {
        uv0[0] = uv.getX(i0); uv0[1] = uv.getY(i0);
        uv1[0] = uv.getX(i1); uv1[1] = uv.getY(i1);
        uv2[0] = uv.getX(i2); uv2[1] = uv.getY(i2);
      }
      this.tri(a, b, c, paint, opts);
    }
  }

  /**
   * Lets go of the vertices once they are built: a section can outlive its build (closures in its station keep
   * it), and the grown buffers would otherwise stay with it.
   */
  release(): void {
    this.pos = new FloatList();
    this.nor = new FloatList();
    this.col = new FloatList();
    this.uv = new FloatList();
  }

  /** The geometry of everything added so far. The vertices are handed over, so the builder is empty afterwards. */
  build(): BufferGeometry {
    const geo = new BufferGeometry();
    // take() hands over its array as it is. BufferAttribute keeps it without a copy.
    const position = this.pos.take();
    geo.setAttribute('position', new BufferAttribute(position, 3));
    geo.setAttribute('normal', new BufferAttribute(this.nor.take(), 3));
    geo.setAttribute('color', new BufferAttribute(this.col.take(), 3));
    geo.setAttribute('uv', new BufferAttribute(this.uv.take(), 2));
    setBounds(geo, position);
    return geo;
  }
}

/**
 * The bounding box and sphere straight from the array, as three.js would work them out (the sphere around the box's
 * middle), but in two plain passes: its own go through the attribute's accessors, several times slower on a big layer.
 */
function setBounds(geo: BufferGeometry, pos: Float32Array): void {
  if (pos.length === 0) {
    geo.boundingBox = new Box3();
    geo.boundingSphere = new Sphere();
    return;
  }
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
  let r2 = 0;
  for (let i = 0; i < pos.length; i += 3) {
    const dx = pos[i] - cx, dy = pos[i + 1] - cy, dz = pos[i + 2] - cz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > r2) r2 = d2;
  }
  geo.boundingBox = new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1));
  geo.boundingSphere = new Sphere(new Vector3(cx, cy, cz), Math.sqrt(r2));
}

/** Spatial light lookup shared by all layers and slices of a section. */
export interface PreparedLighting {
  x: Float32Array; y: Float32Array; z: Float32Array;
  range: Float32Array; range2: Float32Array; intensity: Float32Array; color: Float32Array;
  x0: number; y0: number; z0: number; nx: number; ny: number; nz: number;
  cells: Map<number, number[]>;
}

/** Lookup cell size, independent of mesh subdivision and world dimensions. */
const LIGHT_CELL = 8;

export function prepareLighting(lights: BakeLight[]): PreparedLighting {
  const sorted = [...lights].sort((a, b) => a.x - b.x);
  const n = sorted.length;
  const x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n);
  const range = new Float32Array(n), range2 = new Float32Array(n), intensity = new Float32Array(n);
  const color = new Float32Array(n * 3);
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  sorted.forEach((light, k) => {
    x[k] = light.x; y[k] = light.y; z[k] = light.z;
    range[k] = light.range; range2[k] = light.range * light.range; intensity[k] = light.intensity;
    color.set(light.color, k * 3);
    // Include the rounded Float32 radius used by the actual distance test.
    const r = Math.sqrt(range2[k]);
    x0 = Math.min(x0, Math.floor((x[k] - r) / LIGHT_CELL));
    y0 = Math.min(y0, Math.floor((y[k] - r) / LIGHT_CELL));
    z0 = Math.min(z0, Math.floor((z[k] - r) / LIGHT_CELL));
    x1 = Math.max(x1, Math.floor((x[k] + r) / LIGHT_CELL));
    y1 = Math.max(y1, Math.floor((y[k] + r) / LIGHT_CELL));
    z1 = Math.max(z1, Math.floor((z[k] + r) / LIGHT_CELL));
  });
  const nx = n ? x1 - x0 + 1 : 0, ny = n ? y1 - y0 + 1 : 0, nz = n ? z1 - z0 + 1 : 0;
  const cells = new Map<number, number[]>();
  for (let k = 0; k < n; k++) {
    const r = Math.sqrt(range2[k]);
    for (let iz = Math.floor((z[k] - r) / LIGHT_CELL); iz <= Math.floor((z[k] + r) / LIGHT_CELL); iz++) {
      for (let iy = Math.floor((y[k] - r) / LIGHT_CELL); iy <= Math.floor((y[k] + r) / LIGHT_CELL); iy++) {
        for (let ix = Math.floor((x[k] - r) / LIGHT_CELL); ix <= Math.floor((x[k] + r) / LIGHT_CELL); ix++) {
          const key = (ix - x0) + nx * ((iy - y0) + ny * (iz - z0));
          const cell = cells.get(key);
          if (cell) cell.push(k);
          else cells.set(key, [k]);
        }
      }
    }
  }
  return { x, y, z, range, range2, intensity, color, x0, y0, z0, nx, ny, nz, cells };
}

/**
 * Bakes point lights into the vertex colors of a geometry built by MeshBuilder.
 * Uses |n.l| with wrap so both sides of thin surfaces pick up light, which keeps
 * the double-sided, unlit world forgiving about winding order.
 */
/** @param sky light from the open sky: full on surfaces facing up, less on walls, least underneath */
export function bakeLighting(geo: BufferGeometry, lights: BakeLight[] | PreparedLighting, ambient: RGB, from = 0, to = Infinity, sky: RGB | null = null): void {
  const pos = geo.getAttribute('position').array as Float32Array;
  const nor = geo.getAttribute('normal').array as Float32Array;
  const colAttr = geo.getAttribute('color');
  const col = colAttr.array as Float32Array;
  const prepared = Array.isArray(lights) ? prepareLighting(lights) : lights;
  const { x: lx, y: ly, z: lz, range: lr, range2: lr2, intensity: li, color: lc, x0, y0, z0, nx: cellsX, ny: cellsY, nz: cellsZ, cells } = prepared;
  const [ar, ag, ab] = ambient;
  const count = Math.min(to, pos.length / 3);
  // Fast path when there are no point lights (e.g. open-air track or street layers): ambient + sky only.
  if (cellsX === 0) {
    if (sky) {
      const [sr, sg, sb] = sky;
      for (let i = from; i < count; i++) {
        const o = i * 3;
        const k = 0.5 + 0.5 * nor[o + 1];
        col[o] *= ar + sr * k;
        col[o + 1] *= ag + sg * k;
        col[o + 2] *= ab + sb * k;
      }
    } else {
      for (let i = from; i < count; i++) {
        const o = i * 3;
        col[o] *= ar;
        col[o + 1] *= ag;
        col[o + 2] *= ab;
      }
    }
    colAttr.needsUpdate = true;
    return;
  }
  // Neighbouring vertices mostly share a light cell, so the lookup is only redone when the cell changes.
  let lastCell = -2;
  let candidates: number[] | undefined;
  // The unindexed triangles repeat their shared corners. Cache light factors, not painted colors: the same
  // position and normal can have different paint. Float64 keeps the exact sum, and the cache lives for this slice
  // only, so neither later bakes with other lights nor evicted sections can reuse stale results.
  const cacheSize = 128;
  const cached = new Float64Array(cacheSize * 9);
  const valid = new Uint8Array(cacheSize);
  const bits = new Uint32Array(pos.buffer, pos.byteOffset, pos.length);

  for (let i = from; i < count; i++) {
    const o = i * 3;
    const px = pos[o], py = pos[o + 1], pz = pos[o + 2];
    const nx = nor[o], ny = nor[o + 1], nz = nor[o + 2];
    const hash = Math.imul(bits[o], 73856093) ^ Math.imul(bits[o + 1], 19349663) ^ Math.imul(bits[o + 2], 83492791);
    const slot = (hash ^ (hash >>> 16)) & (cacheSize - 1);
    const at = slot * 9;
    if (valid[slot] && cached[at] === px && cached[at + 1] === py && cached[at + 2] === pz
      && cached[at + 3] === nx && cached[at + 4] === ny && cached[at + 5] === nz) {
      col[o] *= cached[at + 6];
      col[o + 1] *= cached[at + 7];
      col[o + 2] *= cached[at + 8];
      continue;
    }
    let r = ar, g = ag, b = ab;
    if (sky) {
      const k = 0.5 + 0.5 * ny;
      r += sky[0] * k;
      g += sky[1] * k;
      b += sky[2] * k;
    }

    const ix = Math.floor(px / LIGHT_CELL) - x0;
    const iy = Math.floor(py / LIGHT_CELL) - y0;
    const iz = Math.floor(pz / LIGHT_CELL) - z0;
    const cell = ix >= 0 && ix < cellsX && iy >= 0 && iy < cellsY && iz >= 0 && iz < cellsZ ? ix + cellsX * (iy + cellsY * iz) : -1;
    if (cell !== lastCell) {
      candidates = cell >= 0 ? cells.get(cell) : undefined;
      lastCell = cell;
    }
    const n = candidates ? candidates.length : 0;
    for (let candidate = 0; candidate < n; candidate++) {
      const k = candidates![candidate];
      const dx = lx[k] - px, dy = ly[k] - py, dz = lz[k] - pz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > lr2[k]) continue;
      const d = Math.sqrt(d2) || 1e-4;
      const ndotl = Math.abs((nx * dx + ny * dy + nz * dz) / d);
      const wrap = 0.3 + 0.7 * ndotl;
      const fall = 1 - d / lr[k];
      const k2 = li[k] * wrap * fall * fall;
      r += lc[k * 3] * k2;
      g += lc[k * 3 + 1] * k2;
      b += lc[k * 3 + 2] * k2;
    }
    valid[slot] = 1;
    cached[at] = px; cached[at + 1] = py; cached[at + 2] = pz;
    cached[at + 3] = nx; cached[at + 4] = ny; cached[at + 5] = nz;
    cached[at + 6] = r; cached[at + 7] = g; cached[at + 8] = b;
    col[o] *= r;
    col[o + 1] *= g;
    col[o + 2] *= b;
  }
  colAttr.needsUpdate = true;
}

/**
 * Baked architectural crease occlusion for unlit geometry: subtly darkens vertical walls,
 * pillars and furniture bases where they meet `floorY`, and softens underside overhangs.
 * Runs alongside `bakeLighting` at zero runtime GPU cost.
 */
export function bakeCreaseAO(geo: BufferGeometry, floorY: number, from = 0, to = Infinity): void {
  const pos = geo.getAttribute('position').array as Float32Array;
  const nor = geo.getAttribute('normal').array as Float32Array;
  const colAttr = geo.getAttribute('color');
  const col = colAttr.array as Float32Array;
  const count = Math.min(to, pos.length / 3);
  const reach = 0.55;
  for (let i = from; i < count; i++) {
    const o = i * 3;
    const ny = nor[o + 1];
    let ao = 1;
    if (ny < -0.55) {
      ao = 0.92;
    } else if (Math.abs(ny) < 0.45) {
      const dy = pos[o + 1] - floorY;
      if (dy >= -0.05 && dy < reach) {
        const t = Math.max(0, dy) / reach;
        ao = 0.8 + 0.2 * t;
      }
    }
    if (ao < 1) {
      col[o] *= ao;
      col[o + 1] *= ao;
      col[o + 2] *= ao;
    }
  }
  colAttr.needsUpdate = true;
}
