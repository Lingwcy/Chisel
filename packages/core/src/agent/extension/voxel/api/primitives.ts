import { VoxelCore } from "./core.ts";
import type { Point3 } from "./core.ts";

/**
 * VoxelPrimitives: Essential drawing commands.
 * Implements fill, eraseFill, 3D Bresenham lines, polylines, and cubic Bezier curves.
 */
export class VoxelPrimitives extends VoxelCore {
  /**
   * Fill a rectangular volume.
   * Supports `fill(x1, y1, z1, x2, y2, z2, type)` or `fill(p1, p2, type)`.
   */
  public fill(...args: unknown[]): void {
    const p1 = this.parsePoint(args, 0);
    const p2 = p1 ? this.parsePoint(args, p1.nextIndex) : null;
    const rawType = p2 ? args[p2.nextIndex] : undefined;
    if (!p1 || !p2 || typeof rawType !== "string" || rawType.trim().length === 0) {
      throw new Error("fill() requires two points and a block material ID.");
    }

    const normalizedType = this.validateMaterial(rawType);

    const minX = Math.floor(Math.min(p1.x, p2.x));
    const maxX = Math.floor(Math.max(p1.x, p2.x));
    const minY = Math.floor(Math.min(p1.y, p2.y));
    const maxY = Math.floor(Math.max(p1.y, p2.y));
    const minZ = Math.floor(Math.min(p1.z, p2.z));
    const maxZ = Math.floor(Math.max(p1.z, p2.z));

    if (
      !Number.isFinite(minX) ||
      !Number.isFinite(maxX) ||
      !Number.isFinite(minY) ||
      !Number.isFinite(maxY) ||
      !Number.isFinite(minZ) ||
      !Number.isFinite(maxZ)
    ) {
      throw new Error("fill() coordinates must be finite numbers.");
    }

    const count = (maxX - minX + 1) * (maxY - minY + 1) * (maxZ - minZ + 1);
    if (count > this.config.maxFillVolume) {
      throw new Error(
        `Fill volume (${count} voxels) exceeds limit (${this.config.maxFillVolume}). Break it into smaller regions.`,
      );
    }

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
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

  /**
   * Erase all blocks in a rectangular volume.
   * Supports `eraseFill(x1, y1, z1, x2, y2, z2)` or `eraseFill(p1, p2)`.
   */
  public eraseFill(...args: unknown[]): void {
    const p1 = this.parsePoint(args, 0);
    const p2 = p1 ? this.parsePoint(args, p1.nextIndex) : null;
    if (!p1 || !p2) {
      throw new Error("eraseFill() requires two points.");
    }

    const minX = Math.floor(Math.min(p1.x, p2.x));
    const maxX = Math.floor(Math.max(p1.x, p2.x));
    const minY = Math.floor(Math.min(p1.y, p2.y));
    const maxY = Math.floor(Math.max(p1.y, p2.y));
    const minZ = Math.floor(Math.min(p1.z, p2.z));
    const maxZ = Math.floor(Math.max(p1.z, p2.z));

    const count = (maxX - minX + 1) * (maxY - minY + 1) * (maxZ - minZ + 1);
    if (count > this.config.maxFillVolume) {
      throw new Error(
        `eraseFill volume (${count} voxels) exceeds limit (${this.config.maxFillVolume}).`,
      );
    }

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          this.erase(x, y, z);
        }
      }
    }
  }

  /**
   * 3D Bresenham line algorithm supporting any dominant axis (X, Y, or Z).
   */
  public drawLine(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    type: string,
  ): void {
    const normalizedType = this.validateMaterial(type);
    let cx = Math.floor(x1);
    let cy = Math.floor(y1);
    let cz = Math.floor(z1);
    const tx = Math.floor(x2);
    const ty = Math.floor(y2);
    const tz = Math.floor(z2);

    const dx = Math.abs(tx - cx);
    const dy = Math.abs(ty - cy);
    const dz = Math.abs(tz - cz);
    const xs = tx > cx ? 1 : -1;
    const ys = ty > cy ? 1 : -1;
    const zs = tz > cz ? 1 : -1;

    this.placeWorldBlock(cx + this.offset.x, cy + this.offset.y, cz + this.offset.z, normalizedType);

    if (dx >= dy && dx >= dz) {
      let p1 = 2 * dy - dx;
      let p2 = 2 * dz - dx;
      while (cx !== tx) {
        cx += xs;
        if (p1 >= 0) {
          cy += ys;
          p1 -= 2 * dx;
        }
        if (p2 >= 0) {
          cz += zs;
          p2 -= 2 * dx;
        }
        p1 += 2 * dy;
        p2 += 2 * dz;
        this.placeWorldBlock(cx + this.offset.x, cy + this.offset.y, cz + this.offset.z, normalizedType);
      }
    } else if (dy >= dx && dy >= dz) {
      let p1 = 2 * dx - dy;
      let p2 = 2 * dz - dy;
      while (cy !== ty) {
        cy += ys;
        if (p1 >= 0) {
          cx += xs;
          p1 -= 2 * dy;
        }
        if (p2 >= 0) {
          cz += zs;
          p2 -= 2 * dy;
        }
        p1 += 2 * dx;
        p2 += 2 * dz;
        this.placeWorldBlock(cx + this.offset.x, cy + this.offset.y, cz + this.offset.z, normalizedType);
      }
    } else {
      let p1 = 2 * dy - dz;
      let p2 = 2 * dx - dz;
      while (cz !== tz) {
        cz += zs;
        if (p1 >= 0) {
          cy += ys;
          p1 -= 2 * dz;
        }
        if (p2 >= 0) {
          cx += xs;
          p2 -= 2 * dz;
        }
        p1 += 2 * dy;
        p2 += 2 * dx;
        this.placeWorldBlock(cx + this.offset.x, cy + this.offset.y, cz + this.offset.z, normalizedType);
      }
    }
  }

  /**
   * Connect multiple 3D points with volumetric line segments.
   */
  public drawCurve(points: readonly Point3[], type: string, thickness = 1): void {
    if (!Array.isArray(points) || points.length < 2) return;
    const normalizedType = this.validateMaterial(type);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      this.drawThickSegment(a.x, a.y, a.z, b.x, b.y, b.z, thickness, normalizedType);
    }
  }

  /**
   * Draw a cubic Bezier curve between p0 and p3 guided by control points p1 and p2.
   */
  public drawBezierCurve(
    p0: Point3,
    p1: Point3,
    p2: Point3,
    p3: Point3,
    type: string,
    thickness = 1,
    steps = 20,
  ): void {
    const normalizedType = this.validateMaterial(type);
    const totalSteps = Math.max(1, Math.min(500, Math.floor(steps)));
    let lastPt = p0;
    for (let i = 1; i <= totalSteps; i++) {
      const t = i / totalSteps;
      const mt = 1 - t;
      const x =
        mt * mt * mt * p0.x +
        3 * mt * mt * t * p1.x +
        3 * mt * t * t * p2.x +
        t * t * t * p3.x;
      const y =
        mt * mt * mt * p0.y +
        3 * mt * mt * t * p1.y +
        3 * mt * t * t * p2.y +
        t * t * t * p3.y;
      const z =
        mt * mt * mt * p0.z +
        3 * mt * mt * t * p1.z +
        3 * mt * t * t * p2.z +
        t * t * t * p3.z;
      const currentPt = { x, y, z };
      this.drawThickSegment(
        lastPt.x,
        lastPt.y,
        lastPt.z,
        currentPt.x,
        currentPt.y,
        currentPt.z,
        thickness,
        normalizedType,
      );
      lastPt = currentPt;
    }
  }

  protected stampBrush(cx: number, cy: number, cz: number, radius: number, normalizedType: string): void {
    const r = Math.max(0, Math.floor(radius));
    if (r === 0) {
      this.placeWorldBlock(cx + this.offset.x, cy + this.offset.y, cz + this.offset.z, normalizedType);
      return;
    }
    const r2 = r * r;
    for (let dx = -r; dx <= r; dx++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dz = -r; dz <= r; dz++) {
          if (dx * dx + dy * dy + dz * dz <= r2) {
            this.placeWorldBlock(
              cx + dx + this.offset.x,
              cy + dy + this.offset.y,
              cz + dz + this.offset.z,
              normalizedType,
            );
          }
        }
      }
    }
  }

  private drawThickSegment(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    thickness: number,
    normalizedType: string,
  ): void {
    const steps = Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), Math.abs(z2 - z1)));
    const brushRadius = Math.max(0, Math.floor(thickness) - 1);
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps;
      const cx = Math.round(x1 + (x2 - x1) * t);
      const cy = Math.round(y1 + (y2 - y1) * t);
      const cz = Math.round(z1 + (z2 - z1) * t);
      this.stampBrush(cx, cy, cz, brushRadius, normalizedType);
    }
  }
}
