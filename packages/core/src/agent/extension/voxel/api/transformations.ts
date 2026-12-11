import { VoxelInteriors } from "./interiors.ts";
import type { Axis3, Point3, RepeatCallback } from "./core.ts";

/**
 * VoxelTransformations: Spatial transforms, procedural patterns, arrays, and extrusion.
 * All region coordinates are consistently interpreted in current local (offset-adjusted) space.
 */
export class VoxelTransformations extends VoxelInteriors {
  /**
   * Replace all blocks matching `fromType` with `toType`, preserving block state and element names.
   */
  public replaceMaterial(fromType: string, toType: string): void {
    const from = this.normalizeMaterial(fromType);
    const to = this.validateMaterial(toType);
    const snapshot = Array.from(this.voxels.entries());
    for (const [key, voxel] of snapshot) {
      if (voxel.type === from) {
        const elementName = this.voxelKeyToElementName.get(key) ?? this.currentElementName;
        this.placeWorldBlock(voxel.x, voxel.y, voxel.z, to, voxel.state, elementName);
      }
    }
  }

  /**
   * Copy all blocks in [p1, p2] (local coords) to destination origin (toX, toY, toZ) (local coords).
   */
  public copyRegion(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    toX: number,
    toY: number,
    toZ: number,
  ): void {
    const minX = Math.floor(Math.min(x1, x2) + this.offset.x);
    const maxX = Math.floor(Math.max(x1, x2) + this.offset.x);
    const minY = Math.floor(Math.min(y1, y2) + this.offset.y);
    const maxY = Math.floor(Math.max(y1, y2) + this.offset.y);
    const minZ = Math.floor(Math.min(z1, z2) + this.offset.z);
    const maxZ = Math.floor(Math.max(z1, z2) + this.offset.z);

    const destX = Math.floor(toX + this.offset.x);
    const destY = Math.floor(toY + this.offset.y);
    const destZ = Math.floor(toZ + this.offset.z);

    const src = Array.from(this.voxels.values()).filter(
      (v) =>
        v.x >= minX && v.x <= maxX && v.y >= minY && v.y <= maxY && v.z >= minZ && v.z <= maxZ,
    );
    for (const v of src) {
      this.placeWorldBlock(
        destX + (v.x - minX),
        destY + (v.y - minY),
        destZ + (v.z - minZ),
        v.type,
        v.state,
      );
    }
  }

  /**
   * Mirror all blocks in [p1, p2] (local coords) across `axis = origin` (local coord).
   */
  public mirrorRegion(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    axis: Axis3,
    origin = 0,
  ): void {
    const minX = Math.floor(Math.min(x1, x2) + this.offset.x);
    const maxX = Math.floor(Math.max(x1, x2) + this.offset.x);
    const minY = Math.floor(Math.min(y1, y2) + this.offset.y);
    const maxY = Math.floor(Math.max(y1, y2) + this.offset.y);
    const minZ = Math.floor(Math.min(z1, z2) + this.offset.z);
    const maxZ = Math.floor(Math.max(z1, z2) + this.offset.z);

    const worldOrigin =
      axis === "x"
        ? origin + this.offset.x
        : axis === "y"
          ? origin + this.offset.y
          : origin + this.offset.z;

    const src = Array.from(this.voxels.values()).filter(
      (v) =>
        v.x >= minX && v.x <= maxX && v.y >= minY && v.y <= maxY && v.z >= minZ && v.z <= maxZ,
    );
    for (const v of src) {
      const wx = axis === "x" ? Math.round(worldOrigin - (v.x - worldOrigin)) : v.x;
      const wy = axis === "y" ? Math.round(worldOrigin - (v.y - worldOrigin)) : v.y;
      const wz = axis === "z" ? Math.round(worldOrigin - (v.z - worldOrigin)) : v.z;
      this.placeWorldBlock(wx, wy, wz, v.type, v.state);
    }
  }

  /**
   * Rotate all blocks in [p1, p2] (local coords) around `center` (local coords) by `angleDeg`.
   */
  public rotateRegion(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    axis: Axis3,
    angleDeg: number,
    center?: Point3,
  ): void {
    const minX = Math.floor(Math.min(x1, x2) + this.offset.x);
    const maxX = Math.floor(Math.max(x1, x2) + this.offset.x);
    const minY = Math.floor(Math.min(y1, y2) + this.offset.y);
    const maxY = Math.floor(Math.max(y1, y2) + this.offset.y);
    const minZ = Math.floor(Math.min(z1, z2) + this.offset.z);
    const maxZ = Math.floor(Math.max(z1, z2) + this.offset.z);

    const src = Array.from(this.voxels.values()).filter(
      (v) =>
        v.x >= minX && v.x <= maxX && v.y >= minY && v.y <= maxY && v.z >= minZ && v.z <= maxZ,
    );
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const cx = (center?.x ?? 0) + this.offset.x;
    const cy = (center?.y ?? 0) + this.offset.y;
    const cz = (center?.z ?? 0) + this.offset.z;

    for (const v of src) {
      const rx = v.x - cx;
      const ry = v.y - cy;
      const rz = v.z - cz;
      let nx = rx;
      let ny = ry;
      let nz = rz;
      if (axis === "y") {
        nx = rx * cos - rz * sin;
        nz = rx * sin + rz * cos;
      } else if (axis === "x") {
        ny = ry * cos - rz * sin;
        nz = ry * sin + rz * cos;
      } else if (axis === "z") {
        nx = rx * cos - ry * sin;
        ny = rx * sin + ry * cos;
      }
      this.placeWorldBlock(
        Math.round(nx + cx),
        Math.round(ny + cy),
        Math.round(nz + cz),
        v.type,
        v.state,
      );
    }
  }

  public repeatLine(start: Point3, delta: Point3, count: number, callback: RepeatCallback): void {
    const total = Math.max(0, Math.floor(count));
    for (let i = 0; i < total; i++) {
      callback(start.x + delta.x * i, start.y + delta.y * i, start.z + delta.z * i, i);
    }
  }

  public repeatGrid(
    origin: Point3,
    stepX: Point3,
    stepZ: Point3,
    countX: number,
    countZ: number,
    callback: RepeatCallback,
  ): void {
    const nx = Math.max(0, Math.floor(countX));
    const nz = Math.max(0, Math.floor(countZ));
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        callback(
          origin.x + stepX.x * ix + stepZ.x * iz,
          origin.y + stepX.y * ix + stepZ.y * iz,
          origin.z + stepX.z * ix + stepZ.z * iz,
          ix,
          iz,
        );
      }
    }
  }

  /**
   * Repeat a callback around a circle of `radius` centered at `center`.
   */
  public repeatRotate(
    center: Point3,
    radius: number,
    count: number,
    callback: (x: number, y: number, z: number, angleDeg: number, index: number) => void,
    axis: Axis3 = "y",
  ): void {
    const total = Math.max(1, Math.floor(count));
    for (let i = 0; i < total; i++) {
      const angleDeg = (360 * i) / total;
      const rad = (angleDeg * Math.PI) / 180;
      const a = Math.round(Math.cos(rad) * radius);
      const b = Math.round(Math.sin(rad) * radius);
      if (axis === "x") callback(center.x, center.y + a, center.z + b, angleDeg, i);
      else if (axis === "z") callback(center.x + a, center.y + b, center.z, angleDeg, i);
      else callback(center.x + a, center.y, center.z + b, angleDeg, i);
    }
  }

  /**
   * Extrude a list of 3D profile points along `delta` for `steps` layers.
   */
  public extrude(
    points: readonly Point3[],
    delta: Point3,
    steps: number,
    type: string,
  ): void {
    if (!Array.isArray(points) || points.length === 0) return;
    const normalizedType = this.validateMaterial(type);
    const totalSteps = Math.max(1, Math.floor(steps));
    for (let s = 0; s < totalSteps; s++) {
      for (const pt of points) {
        this.placeWorldBlock(
          pt.x + delta.x * s + this.offset.x,
          pt.y + delta.y * s + this.offset.y,
          pt.z + delta.z * s + this.offset.z,
          normalizedType,
        );
      }
    }
  }

  public drawPattern(
    p1: Point3,
    p2: Point3,
    type: string,
    condition: (x: number, y: number, z: number) => boolean,
  ): void {
    const pt1 = this.parsePoint([p1], 0);
    const pt2 = this.parsePoint([p2], 0);
    if (!pt1 || !pt2) throw new Error("drawPattern() requires two valid Point3 objects.");
    const normalizedType = this.validateMaterial(type);
    const minX = Math.floor(Math.min(pt1.x, pt2.x));
    const maxX = Math.floor(Math.max(pt1.x, pt2.x));
    const minY = Math.floor(Math.min(pt1.y, pt2.y));
    const maxY = Math.floor(Math.max(pt1.y, pt2.y));
    const minZ = Math.floor(Math.min(pt1.z, pt2.z));
    const maxZ = Math.floor(Math.max(pt1.z, pt2.z));

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (condition(x, y, z)) {
            this.placeWorldBlock(
              x + this.offset.x,
              y + this.offset.y,
              z + this.offset.z,
              normalizedType,
            );
          }
        }
      }
    }
  }

  /**
   * Scatter blocks across candidate points using a deterministic PRNG (seed defaults to 42).
   */
  public scatter(points: readonly Point3[], type: string, count: number, seed = 42): void {
    if (!Array.isArray(points) || points.length === 0) return;
    const normalizedType = this.validateMaterial(type);
    const total = Math.max(0, Math.floor(count));
    let state = (seed >>> 0) || 1;
    const nextRand = () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 0x100000000;
    };
    for (let i = 0; i < total; i++) {
      const p = points[Math.floor(nextRand() * points.length)]!;
      this.placeWorldBlock(
        p.x + this.offset.x,
        p.y + this.offset.y,
        p.z + this.offset.z,
        normalizedType,
      );
    }
  }

  public applyPattern(...args: unknown[]): void {
    const p1 = this.parsePoint(args, 0);
    const p2 = p1 ? this.parsePoint(args, p1.nextIndex) : null;
    const rawType = p2 ? args[p2.nextIndex] : undefined;
    if (!p1 || !p2 || typeof rawType !== "string" || rawType.trim().length === 0) return;

    const spacing =
      typeof args[p2!.nextIndex + 1] === "number"
        ? Math.max(1, Math.floor(args[p2!.nextIndex + 1] as number))
        : 3;
    const width =
      typeof args[p2!.nextIndex + 2] === "number"
        ? Math.max(1, Math.floor(args[p2!.nextIndex + 2] as number))
        : 1;

    const normalizedType = this.validateMaterial(rawType);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dz = p2.z - p1.z;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len === 0) {
      this.placeWorldBlock(
        p1.x + this.offset.x,
        p1.y + this.offset.y,
        p1.z + this.offset.z,
        normalizedType,
      );
      return;
    }
    const steps = Math.ceil(len);
    for (let s = 0; s <= steps; s++) {
      if (s % spacing < width) {
        const t = s / steps;
        this.placeWorldBlock(
          Math.round(p1.x + dx * t) + this.offset.x,
          Math.round(p1.y + dy * t) + this.offset.y,
          Math.round(p1.z + dz * t) + this.offset.z,
          normalizedType,
        );
      }
    }
  }

  public getNormal(x1: number, z1: number, x2: number, z2: number): { nx: number; nz: number } {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.sqrt(dx * dx + dz * dz);
    if (len === 0) return { nx: 0, nz: 0 };
    return { nx: -dz / len, nz: dx / len };
  }
}
