import { VoxelPrimitives } from "./primitives.ts";
import type { Axis3, Plane3, Point3 } from "./core.ts";

/**
 * VoxelShapes: High-level 3D geometry & architectural shape primitives.
 * Provides spheres, boxes, ellipsoids, cylinders, cones, circles, arches,
 * triangles, quads, regular polygons, domes, and toruses.
 */
export class VoxelShapes extends VoxelPrimitives {
  public drawSphere(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    type: string,
    hollow = false,
  ): void {
    if (!Number.isFinite(radius) || radius < 0) throw new Error("drawSphere() radius must be >= 0.");
    if (radius > 256) throw new Error("drawSphere() radius too large (max 256).");
    const normalizedType = this.validateMaterial(type);
    const bound = Math.ceil(radius);
    const r2 = radius * radius;
    const innerR2 = Math.max(0, radius - 1) * Math.max(0, radius - 1);
    for (let x = -bound; x <= bound; x++) {
      for (let y = -bound; y <= bound; y++) {
        for (let z = -bound; z <= bound; z++) {
          const d2 = x * x + y * y + z * z;
          if (d2 <= r2 && (!hollow || d2 > innerR2)) {
            this.placeWorldBlock(
              cx + x + this.offset.x,
              cy + y + this.offset.y,
              cz + z + this.offset.z,
              normalizedType,
            );
          }
        }
      }
    }
  }

  public drawBox(...args: unknown[]): void {
    const p1 = this.parsePoint(args, 0);
    const p2 = p1 ? this.parsePoint(args, p1.nextIndex) : null;
    const rawType = p2 ? args[p2.nextIndex] : undefined;
    const hollow = p2 ? Boolean(args[p2.nextIndex + 1]) : false;

    if (!p1 || !p2 || typeof rawType !== "string" || rawType.trim().length === 0) {
      throw new Error("drawBox() requires two points and a block material ID.");
    }

    if (!hollow) {
      this.fill(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, rawType);
      return;
    }

    const normalizedType = this.validateMaterial(rawType);
    const minX = Math.floor(Math.min(p1.x, p2.x));
    const maxX = Math.floor(Math.max(p1.x, p2.x));
    const minY = Math.floor(Math.min(p1.y, p2.y));
    const maxY = Math.floor(Math.max(p1.y, p2.y));
    const minZ = Math.floor(Math.min(p1.z, p2.z));
    const maxZ = Math.floor(Math.max(p1.z, p2.z));

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (
            x === minX ||
            x === maxX ||
            y === minY ||
            y === maxY ||
            z === minZ ||
            z === maxZ
          ) {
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

  public drawEllipsoid(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    type: string,
    hollow = false,
  ): void {
    const normalizedType = this.validateMaterial(type);
    const sx = Math.max(rx, 0.1);
    const sy = Math.max(ry, 0.1);
    const sz = Math.max(rz, 0.1);
    const ix = Math.max(rx - 1, 0.1);
    const iy = Math.max(ry - 1, 0.1);
    const iz = Math.max(rz - 1, 0.1);
    const bx = Math.ceil(rx);
    const by = Math.ceil(ry);
    const bz = Math.ceil(rz);

    for (let x = -bx; x <= bx; x++) {
      for (let y = -by; y <= by; y++) {
        for (let z = -bz; z <= bz; z++) {
          const outer = (x * x) / (sx * sx) + (y * y) / (sy * sy) + (z * z) / (sz * sz);
          const inner = (x * x) / (ix * ix) + (y * y) / (iy * iy) + (z * z) / (iz * iz);
          if (outer <= 1 && (!hollow || inner > 1)) {
            this.placeWorldBlock(
              cx + x + this.offset.x,
              cy + y + this.offset.y,
              cz + z + this.offset.z,
              normalizedType,
            );
          }
        }
      }
    }
  }

  public drawCylinder(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    height: number,
    type: string,
    axis: Axis3 = "y",
    hollow = false,
  ): void {
    if (!Number.isFinite(radius) || radius < 0 || !Number.isFinite(height) || height <= 0) {
      throw new Error("drawCylinder() requires non-negative radius and positive height.");
    }
    const normalizedType = this.validateMaterial(type);
    const bound = Math.ceil(radius);
    const r2 = radius * radius;
    const innerR2 = Math.max(0, radius - 1) * Math.max(0, radius - 1);
    const totalHeight = Math.floor(height);
    const half = Math.floor(totalHeight / 2);

    for (let i = 0; i < totalHeight; i++) {
      const axisOffset = i - half;
      for (let a = -bound; a <= bound; a++) {
        for (let b = -bound; b <= bound; b++) {
          const d2 = a * a + b * b;
          if (d2 <= r2 && (!hollow || d2 > innerR2)) {
            if (axis === "x") {
              this.placeWorldBlock(
                cx + axisOffset + this.offset.x,
                cy + a + this.offset.y,
                cz + b + this.offset.z,
                normalizedType,
              );
            } else if (axis === "z") {
              this.placeWorldBlock(
                cx + a + this.offset.x,
                cy + b + this.offset.y,
                cz + axisOffset + this.offset.z,
                normalizedType,
              );
            } else {
              this.placeWorldBlock(
                cx + a + this.offset.x,
                cy + axisOffset + this.offset.y,
                cz + b + this.offset.z,
                normalizedType,
              );
            }
          }
        }
      }
    }
  }

  public drawCone(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    height: number,
    type: string,
    axis: Axis3 = "y",
  ): void {
    if (!Number.isFinite(radius) || radius < 0 || !Number.isFinite(height) || height <= 0) {
      throw new Error("drawCone() requires non-negative radius and positive height.");
    }
    const totalHeight = Math.floor(height);
    const half = Math.floor(totalHeight / 2);
    for (let i = 0; i < totalHeight; i++) {
      const layerRadius = Math.max(0, radius * (1 - i / totalHeight));
      const axisOffset = i - half;
      if (axis === "x") this.drawCylinder(cx + axisOffset, cy, cz, layerRadius, 1, type, "x");
      else if (axis === "z") this.drawCylinder(cx, cy, cz + axisOffset, layerRadius, 1, type, "z");
      else this.drawCylinder(cx, cy + axisOffset, cz, layerRadius, 1, type, "y");
    }
  }

  public drawCircle(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    type: string,
    plane: Plane3 = "xz",
    filled = false,
  ): void {
    if (!Number.isFinite(radius) || radius < 0) throw new Error("drawCircle() radius must be >= 0.");
    const normalizedType = this.validateMaterial(type);
    const bound = Math.ceil(radius);
    const r2 = radius * radius;
    const innerR2 = Math.max(0, radius - 1) * Math.max(0, radius - 1);

    for (let a = -bound; a <= bound; a++) {
      for (let b = -bound; b <= bound; b++) {
        const d2 = a * a + b * b;
        if (d2 <= r2 && (filled || d2 > innerR2)) {
          if (plane === "xy") {
            this.placeWorldBlock(cx + a + this.offset.x, cy + b + this.offset.y, cz + this.offset.z, normalizedType);
          } else if (plane === "yz") {
            this.placeWorldBlock(cx + this.offset.x, cy + a + this.offset.y, cz + b + this.offset.z, normalizedType);
          } else {
            this.placeWorldBlock(cx + a + this.offset.x, cy + this.offset.y, cz + b + this.offset.z, normalizedType);
          }
        }
      }
    }
  }

  public drawArch(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    type: string,
    plane: Plane3 = "xy",
    thickness = 1,
  ): void {
    if (!Number.isFinite(radius) || radius < 0) throw new Error("drawArch() radius must be >= 0.");
    const normalizedType = this.validateMaterial(type);
    const samples = Math.max(12, Math.ceil(radius * 4));
    const depth = Math.max(1, Math.floor(thickness));
    for (let i = 0; i <= samples; i++) {
      const t = Math.PI * (i / samples);
      const a = Math.round(Math.cos(t) * radius);
      const b = Math.round(Math.sin(t) * radius);
      for (let k = 0; k < depth; k++) {
        if (plane === "xy") {
          this.placeWorldBlock(cx + a + this.offset.x, cy + b + this.offset.y, cz + k + this.offset.z, normalizedType);
        } else if (plane === "yz") {
          this.placeWorldBlock(cx + k + this.offset.x, cy + b + this.offset.y, cz + a + this.offset.z, normalizedType);
        } else {
          this.placeWorldBlock(cx + a + this.offset.x, cy + k + this.offset.y, cz + b + this.offset.z, normalizedType);
        }
      }
    }
  }

  /**
   * Rasterize a 3D triangle with proper plane-distance checking and degenerate fallback.
   */
  public drawTriangle(p1: Point3, p2: Point3, p3: Point3, type: string): void {
    const normalizedType = this.validateMaterial(type);
    const e1 = { x: p2.x - p1.x, y: p2.y - p1.y, z: p2.z - p1.z };
    const e2 = { x: p3.x - p1.x, y: p3.y - p1.y, z: p3.z - p1.z };
    const nx = e1.y * e2.z - e1.z * e2.y;
    const ny = e1.z * e2.x - e1.x * e2.z;
    const nz = e1.x * e2.y - e1.y * e2.x;
    const area2 = Math.sqrt(nx * nx + ny * ny + nz * nz);

    if (area2 < 1e-6) {
      // Degenerate collinear triangle: connect edges with lines
      this.drawLine(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, type);
      this.drawLine(p2.x, p2.y, p2.z, p3.x, p3.y, p3.z, type);
      return;
    }

    const invArea = 1 / area2;
    const unitNormal = { x: nx * invArea, y: ny * invArea, z: nz * invArea };
    const d00 = e2.x * e2.x + e2.y * e2.y + e2.z * e2.z;
    const d01 = e2.x * e1.x + e2.y * e1.y + e2.z * e1.z;
    const d11 = e1.x * e1.x + e1.y * e1.y + e1.z * e1.z;
    const denom = d00 * d11 - d01 * d01;
    if (Math.abs(denom) < 1e-8) return;
    const invDenom = 1 / denom;

    const minX = Math.floor(Math.min(p1.x, p2.x, p3.x));
    const maxX = Math.ceil(Math.max(p1.x, p2.x, p3.x));
    const minY = Math.floor(Math.min(p1.y, p2.y, p3.y));
    const maxY = Math.ceil(Math.max(p1.y, p2.y, p3.y));
    const minZ = Math.floor(Math.min(p1.z, p2.z, p3.z));
    const maxZ = Math.ceil(Math.max(p1.z, p2.z, p3.z));

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          const vx = x - p1.x;
          const vy = y - p1.y;
          const vz = z - p1.z;
          const planeDist = Math.abs(vx * unitNormal.x + vy * unitNormal.y + vz * unitNormal.z);
          if (planeDist > 0.6) continue;

          const d02 = e2.x * vx + e2.y * vy + e2.z * vz;
          const d12 = e1.x * vx + e1.y * vy + e1.z * vz;
          const u = (d11 * d02 - d01 * d12) * invDenom;
          const v = (d00 * d12 - d01 * d02) * invDenom;
          if (u >= -0.05 && v >= -0.05 && u + v <= 1.05) {
            this.placeWorldBlock(x + this.offset.x, y + this.offset.y, z + this.offset.z, normalizedType);
          }
        }
      }
    }
  }

  /**
   * Draw a 3D quadrilateral (great for sloped roofs, windmill blades, sails).
   */
  public drawQuad(p1: Point3, p2: Point3, p3: Point3, p4: Point3, type: string): void {
    this.drawTriangle(p1, p2, p3, type);
    this.drawTriangle(p1, p3, p4, type);
  }

  /**
   * Draw a regular polygon (outline or filled) on a coordinate plane.
   */
  public drawRegularPolygon(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    sides: number,
    type: string,
    plane: Plane3 = "xz",
    filled = false,
  ): void {
    const n = Math.max(3, Math.floor(sides));
    if (!Number.isFinite(radius) || radius <= 0) {
      throw new Error("drawRegularPolygon() requires positive radius.");
    }
    const vertices: Point3[] = [];
    for (let i = 0; i < n; i++) {
      const angle = (2 * Math.PI * i) / n;
      const a = Math.round(Math.cos(angle) * radius);
      const b = Math.round(Math.sin(angle) * radius);
      if (plane === "xy") vertices.push({ x: cx + a, y: cy + b, z: cz });
      else if (plane === "yz") vertices.push({ x: cx, y: cy + a, z: cz + b });
      else vertices.push({ x: cx + a, y: cy, z: cz + b });
    }
    const center: Point3 = { x: cx, y: cy, z: cz };
    for (let i = 0; i < n; i++) {
      const a = vertices[i]!;
      const b = vertices[(i + 1) % n]!;
      if (filled) {
        this.drawTriangle(center, a, b, type);
      } else {
        this.drawLine(a.x, a.y, a.z, b.x, b.y, b.z, type);
      }
    }
  }

  public drawDome(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    type: string,
    hollow = false,
  ): void {
    if (!Number.isFinite(radius) || radius < 0) throw new Error("drawDome() radius must be >= 0.");
    const normalizedType = this.validateMaterial(type);
    const bound = Math.ceil(radius);
    const r2 = radius * radius;
    const innerR2 = Math.max(0, radius - 1) * Math.max(0, radius - 1);

    for (let x = -bound; x <= bound; x++) {
      for (let y = 0; y <= bound; y++) {
        for (let z = -bound; z <= bound; z++) {
          const d2 = x * x + y * y + z * z;
          if (d2 <= r2 && (!hollow || d2 > innerR2)) {
            this.placeWorldBlock(
              cx + x + this.offset.x,
              cy + y + this.offset.y,
              cz + z + this.offset.z,
              normalizedType,
            );
          }
        }
      }
    }
  }

  public drawTorus(
    cx: number,
    cy: number,
    cz: number,
    majorR: number,
    minorR: number,
    type: string,
    axis: Axis3 = "y",
  ): void {
    if (!Number.isFinite(majorR) || !Number.isFinite(minorR) || majorR < 0 || minorR < 0) {
      throw new Error("drawTorus() radii must be >= 0.");
    }
    const normalizedType = this.validateMaterial(type);
    const bound = Math.ceil(majorR + minorR);
    const minorR2 = minorR * minorR;

    for (let x = -bound; x <= bound; x++) {
      for (let y = -bound; y <= bound; y++) {
        for (let z = -bound; z <= bound; z++) {
          let u = x;
          let v = y;
          let w = z;
          if (axis === "x") {
            u = y;
            v = x;
            w = z;
          } else if (axis === "z") {
            u = x;
            v = z;
            w = y;
          }
          const dist = Math.sqrt(u * u + w * w);
          if ((dist - majorR) * (dist - majorR) + v * v <= minorR2) {
            this.placeWorldBlock(
              cx + x + this.offset.x,
              cy + y + this.offset.y,
              cz + z + this.offset.z,
              normalizedType,
            );
          }
        }
      }
    }
  }
}
