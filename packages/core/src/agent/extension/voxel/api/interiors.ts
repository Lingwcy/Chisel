import { VoxelShapes } from "./shapes.ts";
import type { Point3 } from "./core.ts";
import type { BlockFacing } from "../../../../shared/voxel.ts";

/**
 * VoxelInteriors: Furniture, openings, and interior prefabs.
 */
export class VoxelInteriors extends VoxelShapes {
  /**
   * Draw a table with four legs at the corners and a tabletop one block higher.
   */
  public drawTable(
    p: Point3,
    width: number,
    depth: number,
    material = "oak_planks",
    legMaterial = "oak_fence",
  ): void {
    const w = Math.max(1, Math.floor(width));
    const d = Math.max(1, Math.floor(depth));
    this.fill(p.x, p.y + 1, p.z, p.x + w - 1, p.y + 1, p.z + d - 1, material);
    this.placeBlock(p.x, p.y, p.z, legMaterial);
    this.placeBlock(p.x + w - 1, p.y, p.z, legMaterial);
    this.placeBlock(p.x, p.y, p.z + d - 1, legMaterial);
    this.placeBlock(p.x + w - 1, p.y, p.z + d - 1, legMaterial);
  }

  /**
   * Draw a chair using a directional stair block.
   */
  public drawChair(p: Point3, facing: BlockFacing = "north", material = "oak_stairs"): void {
    this.placeBlock(p.x, p.y, p.z, material, { facing });
  }

  /**
   * Draw a bookshelf/cabinet volume.
   */
  public drawShelf(p1: Point3, p2: Point3, material = "bookshelf"): void {
    this.fill(p1, p2, material);
  }

  /**
   * Carve an opening in a wall and fill it with glass.
   */
  public drawWindow(
    p: Point3,
    width: number,
    height: number,
    axis: "x" | "z" = "x",
    glassType = "glass_pane",
  ): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (axis === "x") {
      this.eraseFill(p.x, p.y, p.z, p.x + w - 1, p.y + h - 1, p.z);
      this.fill(p.x, p.y, p.z, p.x + w - 1, p.y + h - 1, p.z, glassType);
    } else {
      this.eraseFill(p.x, p.y, p.z, p.x, p.y + h - 1, p.z + w - 1);
      this.fill(p.x, p.y, p.z, p.x, p.y + h - 1, p.z + w - 1, glassType);
    }
  }

  /**
   * Draw a spiral staircase around a center axis.
   */
  public drawSpiralStairs(
    center: Point3,
    radius: number,
    totalHeight: number,
    material = "quartz_stairs",
  ): void {
    const height = Math.max(1, Math.floor(totalHeight));
    for (let h = 0; h < height; h++) {
      const angle = (h * 45 * Math.PI) / 180;
      const x = Math.round(Math.cos(angle) * radius);
      const z = Math.round(Math.sin(angle) * radius);
      let facing: BlockFacing = "north";
      if (Math.abs(x) > Math.abs(z)) facing = x > 0 ? "west" : "east";
      else facing = z > 0 ? "north" : "south";
      this.placeBlock(center.x + x, center.y + h, center.z + z, material, { facing });
    }
  }
}
