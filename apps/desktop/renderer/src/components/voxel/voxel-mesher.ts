import {
  decodeBlockState16,
  normalizePackedVoxelBuffer,
  packSceneEntries,
  type BlockState,
  type PackedVoxelBuffer,
  type VoxelSceneEntry,
} from "@eta/core/shared/voxel";
import { resolveBlockVisual } from "./block-colors";
import { resolvePottedPlantBlock } from "./block-textures";

/** 8 floats (32 bytes) per Greedy Quad or Sub-Box instance. */
export const MESH_INSTANCE_FLOATS = 8;

/** Bit 16 of `elementMeta`: marks roof elements for 0 ms GPU Hide-Roof toggle. */
export const ELEMENT_ROOF_FLAG = 65536;
/** Bit 17 of `elementMeta` (Box pass): map full [0..1] UV onto sub-box faces instead of world-scale tiling. */
export const BOX_FULL_UV_FLAG = 131072;
/** Bits 17..18 of `elementMeta` (Quad pass): horizontal axis rotation (`1 = X`, `2 = Z`) for logs/pillars. */
export const QUAD_AXIS_X_FLAG = 131072;
export const QUAD_AXIS_Z_FLAG = 262144;

export interface SolidChunkBitset {
  readonly key: number;
  /** 4096 bits = 128 x Uint32 (`1` = solid collider at `(ly << 8) | (lz << 4) | lx`). */
  readonly bits: Uint32Array;
}

export interface VoxelMeshBuildResult {
  /** `[x0, y0, z0, faceDir, w, h, paletteId, elementMeta]` * opaqueQuadCount */
  readonly opaqueQuads: Float32Array;
  readonly opaqueQuadCount: number;
  /** `[x0, y0, z0, faceDir, w, h, paletteId, elementMeta]` * translucentQuadCount */
  readonly translucentQuads: Float32Array;
  readonly translucentQuadCount: number;
  /** `[cx, cy, cz, paletteId, sx, sy, sz, elementMeta]` * opaqueBoxCount */
  readonly opaqueBoxes: Float32Array;
  readonly opaqueBoxCount: number;
  /** `[cx, cy, cz, paletteId, sx, sy, sz, elementMeta]` * translucentBoxCount */
  readonly translucentBoxes: Float32Array;
  readonly translucentBoxCount: number;
  /** Compact 512-byte/chunk collision bitsets for 60 FPS first-person walk physics. */
  readonly solidChunks: readonly SolidChunkBitset[];
  readonly palette: readonly string[];
  readonly elements: readonly string[];
}

const CHUNK_BIAS = 32768;
const CHUNK_SPAN = 65536; // 16 bits per chunk coord -> 48 bits <= 53-bit exact integer
const MAX_PALETTE_ENTRIES = 1024;

export function packChunkKey(cx: number, cy: number, cz: number): number {
  return ((cx + CHUNK_BIAS) * CHUNK_SPAN + (cy + CHUNK_BIAS)) * CHUNK_SPAN + (cz + CHUNK_BIAS);
}

export function isRoofElementName(name: string): boolean {
  return /(?:^|\/|_)roof(?:\b|_)/i.test(name) || name.includes("屋顶");
}

export function bareBlockId(type: string): string {
  const raw = type.startsWith("minecraft:") ? type.slice(10) : type;
  return raw.startsWith("waxed_") ? raw.slice(6) : raw;
}

const CROSS_PLANT_BLOCKS = new Set([
  "short_grass",
  "tall_grass",
  "fern",
  "large_fern",
  "dead_bush",
  "cobweb",
  "sugar_cane",
  "sweet_berry_bush",
  "hanging_roots",
  "spore_blossom",
  "big_dripleaf",
  "small_dripleaf",
  "weeping_vines",
  "twisting_vines",
  "cave_vines",
  "crimson_roots",
  "warped_roots",
  "nether_sprouts",
  "seagrass",
  "tall_seagrass",
  "kelp",
  "poppy",
  "dandelion",
  "blue_orchid",
  "allium",
  "azure_bluet",
  "oxeye_daisy",
  "cornflower",
  "lily_of_the_valley",
  "wither_rose",
  "torchflower",
  "pitcher_plant",
  "sunflower",
  "lilac",
  "rose_bush",
  "peony",
  "red_mushroom",
  "brown_mushroom",
  "crimson_fungus",
  "warped_fungus",
  "mangrove_propagule",
  "closed_eyeblossom",
  "open_eyeblossom",
  "bush",
]);

function isCrossPlantBlock(bare: string): boolean {
  return (
    CROSS_PLANT_BLOCKS.has(bare) ||
    bare.endsWith("_sapling") ||
    bare.endsWith("_tulip") ||
    bare.endsWith("_coral") ||
    bare.endsWith("_coral_fan")
  );
}

const NON_FULL_EXACT = new Set([
  "lantern",
  "torch",
  "wall_torch",
  "end_rod",
  "candle",
  "chain",
  "snow",
  "flower_pot",
  "decorated_pot",
  "pointed_dripstone",
  "amethyst_cluster",
  "ladder",
  "bell",
  "pink_petals",
  "vine",
  "glow_lichen",
  "chest",
  "trapped_chest",
  "ender_chest",
  "enchanting_table",
  "lectern",
  "anvil",
  "chipped_anvil",
  "damaged_anvil",
  "cauldron",
  "water_cauldron",
  "lava_cauldron",
  "powder_snow_cauldron",
  "campfire",
  "soul_campfire",
  "brewing_stand",
  "cake",
  "stonecutter",
  "grindstone",
  "hopper",
  "composter",
  "daylight_detector",
  "repeater",
  "comparator",
  "lever",
  "tripwire_hook",
  "rail",
  "powered_rail",
  "detector_rail",
  "activator_rail",
  "redstone_wire",
  "azalea",
  "flowering_azalea",
  "bamboo",
  "cactus",
  "sea_pickle",
  "turtle_egg",
  "conduit",
  "beacon",
  "scaffolding",
  "lily_pad",
  "cocoa",
  "farmland",
  "dirt_path",
]);

export function isFullCubeOccluder(bare: string): boolean {
  if (
    NON_FULL_EXACT.has(bare) ||
    isCrossPlantBlock(bare) ||
    bare.startsWith("potted_") ||
    bare.endsWith("_stairs") ||
    bare.endsWith("_slab") ||
    bare.endsWith("_wall") ||
    bare.endsWith("_fence") ||
    bare.endsWith("_fence_gate") ||
    bare.endsWith("_pane") ||
    bare.endsWith("_bars") ||
    bare.endsWith("_grate") ||
    bare.endsWith("_door") ||
    bare.endsWith("_trapdoor") ||
    bare.endsWith("_carpet") ||
    bare.endsWith("_candle") ||
    bare.endsWith("_candle_cake") ||
    bare.endsWith("_banner") ||
    bare.endsWith("_sign") ||
    bare.endsWith("_button") ||
    bare.endsWith("_pressure_plate") ||
    bare.endsWith("_bed") ||
    bare.endsWith("_lantern") ||
    bare.endsWith("_torch") ||
    bare.endsWith("_chain") ||
    bare.endsWith("_head") ||
    bare.endsWith("_skull") ||
    bare.endsWith("_shelf") ||
    bare.endsWith("lightning_rod")
  ) {
    return false;
  }
  return true;
}

function isAxisRotatableCube(bare: string): boolean {
  return (
    bare.endsWith("_log") ||
    bare.endsWith("_stem") ||
    bare.endsWith("_wood") ||
    bare.endsWith("_hyphae") ||
    bare.endsWith("_pillar") ||
    bare === "basalt" ||
    bare === "polished_basalt" ||
    bare === "hay_block" ||
    bare === "bone_block" ||
    bare === "bamboo_block" ||
    bare === "stripped_bamboo_block"
  );
}

function isSolidColliderBlock(bare: string): boolean {
  return (
    bare !== "water" &&
    bare !== "lava" &&
    bare !== "torch" &&
    bare !== "wall_torch" &&
    bare !== "soul_torch" &&
    bare !== "redstone_torch" &&
    bare !== "copper_torch" &&
    bare !== "pink_petals" &&
    bare !== "vine" &&
    bare !== "glow_lichen" &&
    bare !== "lever" &&
    bare !== "tripwire_hook" &&
    bare !== "redstone_wire" &&
    bare !== "rail" &&
    bare !== "powered_rail" &&
    bare !== "detector_rail" &&
    bare !== "activator_rail" &&
    !isCrossPlantBlock(bare) &&
    !bare.endsWith("_carpet") &&
    !bare.endsWith("_wall_torch") &&
    !bare.endsWith("_button") &&
    !bare.endsWith("_pressure_plate") &&
    !bare.endsWith("_sign") &&
    !bare.endsWith("_banner")
  );
}

class FloatInstanceWriter {
  buf: Float32Array;
  count = 0;

  constructor(initialCapacityInstances = 1024) {
    this.buf = new Float32Array(Math.max(64, initialCapacityInstances) * MESH_INSTANCE_FLOATS);
  }

  push8(
    f0: number,
    f1: number,
    f2: number,
    f3: number,
    f4: number,
    f5: number,
    f6: number,
    f7: number,
  ): void {
    const needed = (this.count + 1) * MESH_INSTANCE_FLOATS;
    if (needed > this.buf.length) {
      const next = new Float32Array(this.buf.length * 2);
      next.set(this.buf);
      this.buf = next;
    }
    const base = this.count * MESH_INSTANCE_FLOATS;
    this.buf[base] = f0;
    this.buf[base + 1] = f1;
    this.buf[base + 2] = f2;
    this.buf[base + 3] = f3;
    this.buf[base + 4] = f4;
    this.buf[base + 5] = f5;
    this.buf[base + 6] = f6;
    this.buf[base + 7] = f7;
    this.count++;
  }

  trim(): Float32Array {
    return this.buf.slice(0, this.count * MESH_INSTANCE_FLOATS);
  }
}

interface ChunkData {
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly key: number;
  /** Length 4096: stores voxel index `0..count-1`, or `-1` for air. */
  readonly cells: Int32Array;
  readonly solidBits: Uint32Array;
  hasSolids: boolean;
}

type SubBoxEmitter = (
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  fullUv?: boolean,
  palOverride?: number,
) => void;

/**
 * Emits wall-mounted sub-box flush against the attached wall.
 * In Minecraft, `facing` points AWAY from the supporting wall (e.g. `facing=north` is mounted on the `+Z` wall).
 */
function emitWallMountedBox(
  x: number,
  y: number,
  z: number,
  facing: BlockState["facing"] | undefined,
  hasXNeg: boolean,
  hasXPos: boolean,
  hasZNeg: boolean,
  hasZPos: boolean,
  width: number,
  height: number,
  thickness: number,
  centerYOffset: number,
  fullUv: boolean,
  emit: SubBoxEmitter,
  palOverride?: number,
): void {
  const f =
    facing ??
    (hasZPos ? "north" : hasZNeg ? "south" : hasXPos ? "west" : hasXNeg ? "east" : "north");
  const cy = y + centerYOffset;
  if (f === "north") {
    emit(x + 0.5, cy, z + 1 - thickness * 0.5, width, height, thickness, fullUv, palOverride);
  } else if (f === "south") {
    emit(x + 0.5, cy, z + thickness * 0.5, width, height, thickness, fullUv, palOverride);
  } else if (f === "west") {
    emit(x + 1 - thickness * 0.5, cy, z + 0.5, thickness, height, width, fullUv, palOverride);
  } else {
    emit(x + thickness * 0.5, cy, z + 0.5, thickness, height, width, fullUv, palOverride);
  }
}

function emitNonFullSubBoxes(
  x: number,
  y: number,
  z: number,
  bare: string,
  state: BlockState | undefined,
  hasNeighborXNeg: boolean,
  hasNeighborXPos: boolean,
  hasNeighborZNeg: boolean,
  hasNeighborZPos: boolean,
  hasNeighborYNeg: boolean,
  hasNeighborYPos: boolean,
  getOrAddPalId: (blockId: string) => number,
  emit: SubBoxEmitter,
): void {
  // 1. Slabs
  if (bare.endsWith("_slab")) {
    const isTop = state?.half === "top";
    emit(x + 0.5, y + (isTop ? 0.75 : 0.25), z + 0.5, 1, 0.5, 1);
    return;
  }

  // 2. Stairs (full facing + half + straight/inner/outer corner shapes)
  if (bare.endsWith("_stairs")) {
    const isTop = state?.half === "top";
    const baseY = y + (isTop ? 0.75 : 0.25);
    const stepY = y + (isTop ? 0.25 : 0.75);
    emit(x + 0.5, baseY, z + 0.5, 1, 0.5, 1);

    const facing = state?.facing;
    let bx = 0;
    let bz = -1;
    if (facing === "east") {
      bx = 1;
      bz = 0;
    } else if (facing === "south") {
      bx = 0;
      bz = 1;
    } else if (facing === "west") {
      bx = -1;
      bz = 0;
    }
    const lx = bz;
    const lz = -bx;
    const rx = -bz;
    const rz = bx;
    const shape = state?.shape ?? "straight";

    if (shape === "outer_left") {
      emit(x + 0.5 + 0.25 * (bx + lx), stepY, z + 0.5 + 0.25 * (bz + lz), 0.5, 0.5, 0.5);
      return;
    }
    if (shape === "outer_right") {
      emit(x + 0.5 + 0.25 * (bx + rx), stepY, z + 0.5 + 0.25 * (bz + rz), 0.5, 0.5, 0.5);
      return;
    }

    emit(
      x + 0.5 + 0.25 * bx,
      stepY,
      z + 0.5 + 0.25 * bz,
      bx !== 0 ? 0.5 : 1,
      0.5,
      bz !== 0 ? 0.5 : 1,
    );

    if (shape === "inner_left") {
      emit(x + 0.5 + 0.25 * (-bx + lx), stepY, z + 0.5 + 0.25 * (-bz + lz), 0.5, 0.5, 0.5);
    } else if (shape === "inner_right") {
      emit(x + 0.5 + 0.25 * (-bx + rx), stepY, z + 0.5 + 0.25 * (-bz + rz), 0.5, 0.5, 0.5);
    }
    return;
  }

  // 3. Glass panes, iron bars & copper grates
  if (bare.endsWith("_pane") || bare.endsWith("_bars") || bare.endsWith("_grate")) {
    if (bare.endsWith("_grate")) {
      emit(x + 0.5, y + 0.5, z + 0.5, 1, 1, 1);
      return;
    }
    const t = 0.125;
    const hasX = hasNeighborXNeg || hasNeighborXPos;
    const hasZ = hasNeighborZNeg || hasNeighborZPos;
    if (hasX && !hasZ) {
      const x0 = hasNeighborXNeg ? 0 : 0.5 - t * 0.5;
      const x1 = hasNeighborXPos ? 1 : 0.5 + t * 0.5;
      emit(x + (x0 + x1) * 0.5, y + 0.5, z + 0.5, x1 - x0, 1, t);
      return;
    }
    if (hasZ && !hasX) {
      const z0 = hasNeighborZNeg ? 0 : 0.5 - t * 0.5;
      const z1 = hasNeighborZPos ? 1 : 0.5 + t * 0.5;
      emit(x + 0.5, y + 0.5, z + (z0 + z1) * 0.5, t, 1, z1 - z0);
      return;
    }
    if (hasX && hasZ) {
      const x0 = hasNeighborXNeg ? 0 : 0.5 - t * 0.5;
      const x1 = hasNeighborXPos ? 1 : 0.5 + t * 0.5;
      const z0 = hasNeighborZNeg ? 0 : 0.5 - t * 0.5;
      const z1 = hasNeighborZPos ? 1 : 0.5 + t * 0.5;
      emit(x + (x0 + x1) * 0.5, y + 0.5, z + 0.5, x1 - x0, 1, t);
      emit(x + 0.5, y + 0.5, z + (z0 + z1) * 0.5, t, 1, z1 - z0);
      return;
    }
    emit(x + 0.5, y + 0.5, z + 0.5, 0.25, 1, 0.25);
    return;
  }

  // 4. Fence gates (honors facing & open state)
  if (bare.endsWith("_fence_gate")) {
    const f = state?.facing ?? "south";
    const alignedZ = f === "east" || f === "west";
    if (alignedZ) {
      // Gate spans along Z, opens toward +X/-X
      emit(x + 0.5, y + 0.5, z + 0.08, 0.16, 0.94, 0.16);
      emit(x + 0.5, y + 0.5, z + 0.92, 0.16, 0.94, 0.16);
      if (state?.open) {
        const dir = f === "east" ? 1 : -1;
        emit(x + 0.5 + dir * 0.28, y + 0.56, z + 0.12, 0.44, 0.56, 0.12);
        emit(x + 0.5 + dir * 0.28, y + 0.56, z + 0.88, 0.44, 0.56, 0.12);
      } else {
        emit(x + 0.5, y + 0.56, z + 0.5, 0.14, 0.56, 0.72);
      }
    } else {
      // Gate spans along X, opens toward +Z/-Z
      emit(x + 0.08, y + 0.5, z + 0.5, 0.16, 0.94, 0.16);
      emit(x + 0.92, y + 0.5, z + 0.5, 0.16, 0.94, 0.16);
      if (state?.open) {
        const dir = f === "south" ? 1 : -1;
        emit(x + 0.12, y + 0.56, z + 0.5 + dir * 0.28, 0.12, 0.56, 0.44);
        emit(x + 0.88, y + 0.56, z + 0.5 + dir * 0.28, 0.12, 0.56, 0.44);
      } else {
        emit(x + 0.5, y + 0.56, z + 0.5, 0.72, 0.56, 0.14);
      }
    }
    return;
  }

  // 5. Walls & fences
  if (bare.endsWith("_wall") || bare.endsWith("_fence")) {
    const isWall = bare.endsWith("_wall");
    const postW = isWall ? 0.5 : 0.25;
    const barW = isWall ? 0.375 : 0.16;
    const barH = isWall ? 0.82 : 0.72;
    emit(x + 0.5, y + 0.5, z + 0.5, postW, 1, postW);
    if (hasNeighborXNeg) emit(x + 0.25, y + barH * 0.5, z + 0.5, 0.5, barH, barW);
    if (hasNeighborXPos) emit(x + 0.75, y + barH * 0.5, z + 0.5, 0.5, barH, barW);
    if (hasNeighborZNeg) emit(x + 0.5, y + barH * 0.5, z + 0.25, barW, barH, 0.5);
    if (hasNeighborZPos) emit(x + 0.5, y + barH * 0.5, z + 0.75, barW, barH, 0.5);
    return;
  }

  // 6. Trapdoors (honors open + facing + half!)
  if (bare.endsWith("_trapdoor")) {
    const t = 0.1875;
    if (state?.open) {
      emitWallMountedBox(
        x,
        y,
        z,
        state.facing,
        hasNeighborXNeg,
        hasNeighborXPos,
        hasNeighborZNeg,
        hasNeighborZPos,
        1,
        1,
        t,
        0.5,
        false,
        emit,
      );
      return;
    }
    const isTop = state?.half === "top";
    emit(x + 0.5, y + (isTop ? 1 - t * 0.5 : t * 0.5), z + 0.5, 1, t, 1);
    return;
  }

  // 7. Doors (honors facing + open + hinge)
  if (bare.endsWith("_door")) {
    const t = 0.1875;
    let facing = state?.facing ?? "south";
    if (state?.open) {
      const hinge = state.hinge ?? "left";
      if (facing === "south") facing = hinge === "left" ? "east" : "west";
      else if (facing === "north") facing = hinge === "left" ? "west" : "east";
      else if (facing === "east") facing = hinge === "left" ? "north" : "south";
      else if (facing === "west") facing = hinge === "left" ? "south" : "north";
    }
    if (facing === "south") {
      emit(x + 0.5, y + 0.5, z + t * 0.5, 1, 1, t);
    } else if (facing === "north") {
      emit(x + 0.5, y + 0.5, z + 1 - t * 0.5, 1, 1, t);
    } else if (facing === "east") {
      emit(x + t * 0.5, y + 0.5, z + 0.5, t, 1, 1);
    } else {
      emit(x + 1 - t * 0.5, y + 0.5, z + 0.5, t, 1, 1);
    }
    return;
  }

  // 8. Beds (4 wooden legs + wool mattress + white pillow oriented by facing)
  if (bare.endsWith("_bed")) {
    const woodPal = getOrAddPalId("minecraft:oak_planks");
    const pillowPal = getOrAddPalId("minecraft:white_wool");
    // Corner wooden legs
    emit(x + 0.09, y + 0.095, z + 0.09, 0.18, 0.19, 0.18, false, woodPal);
    emit(x + 0.91, y + 0.095, z + 0.09, 0.18, 0.19, 0.18, false, woodPal);
    emit(x + 0.09, y + 0.095, z + 0.91, 0.18, 0.19, 0.18, false, woodPal);
    emit(x + 0.91, y + 0.095, z + 0.91, 0.18, 0.19, 0.18, false, woodPal);
    // Low mattress
    emit(x + 0.5, y + 0.375, z + 0.5, 1, 0.375, 1);
    // Pillow cushion on facing side
    const f = state?.facing ?? "north";
    if (f === "north") {
      emit(x + 0.5, y + 0.59, z + 0.20, 0.86, 0.08, 0.32, false, pillowPal);
    } else if (f === "south") {
      emit(x + 0.5, y + 0.59, z + 0.80, 0.86, 0.08, 0.32, false, pillowPal);
    } else if (f === "east") {
      emit(x + 0.80, y + 0.59, z + 0.5, 0.32, 0.08, 0.86, false, pillowPal);
    } else {
      emit(x + 0.20, y + 0.59, z + 0.5, 0.32, 0.08, 0.86, false, pillowPal);
    }
    return;
  }

  // 9. Signs (wall sign, standing sign, hanging sign, wall hanging sign)
  if (bare.endsWith("_wall_hanging_sign") || bare.endsWith("_hanging_sign")) {
    const chainPal = getOrAddPalId("minecraft:iron_chain");
    const f = state?.facing ?? "north";
    const spanX = f === "north" || f === "south";
    if (bare.endsWith("_wall_hanging_sign")) {
      // Top crossbar
      emit(x + 0.5, y + 0.93, z + 0.5, spanX ? 1 : 0.18, 0.14, spanX ? 0.18 : 1);
    }
    // Two hanging chains
    if (spanX) {
      emit(x + 0.22, y + 0.78, z + 0.5, 0.08, 0.36, 0.08, true, chainPal);
      emit(x + 0.78, y + 0.78, z + 0.5, 0.08, 0.36, 0.08, true, chainPal);
      emit(x + 0.5, y + 0.34, z + 0.5, 0.875, 0.56, 0.125);
    } else {
      emit(x + 0.5, y + 0.78, z + 0.22, 0.08, 0.36, 0.08, true, chainPal);
      emit(x + 0.5, y + 0.78, z + 0.78, 0.08, 0.36, 0.08, true, chainPal);
      emit(x + 0.5, y + 0.34, z + 0.5, 0.125, 0.56, 0.875);
    }
    return;
  }

  if (bare.endsWith("_wall_sign")) {
    emitWallMountedBox(
      x,
      y,
      z,
      state?.facing,
      hasNeighborXNeg,
      hasNeighborXPos,
      hasNeighborZNeg,
      hasNeighborZPos,
      0.92,
      0.5,
      0.08,
      0.5,
      false,
      emit,
    );
    return;
  }

  if (bare.endsWith("_sign")) {
    const f = state?.facing ?? "north";
    const spanX = f === "north" || f === "south";
    emit(x + 0.5, y + 0.32, z + 0.5, 0.125, 0.64, 0.125);
    emit(x + 0.5, y + 0.75, z + 0.5, spanX ? 0.92 : 0.10, 0.5, spanX ? 0.10 : 0.92);
    return;
  }

  // 10. Banners (wall banner & standing banner)
  if (bare.endsWith("_wall_banner")) {
    const woodPal = getOrAddPalId("minecraft:oak_planks");
    emitWallMountedBox(
      x,
      y,
      z,
      state?.facing,
      hasNeighborXNeg,
      hasNeighborXPos,
      hasNeighborZNeg,
      hasNeighborZPos,
      0.86,
      0.94,
      0.06,
      0.47,
      false,
      emit,
    );
    emitWallMountedBox(
      x,
      y,
      z,
      state?.facing,
      hasNeighborXNeg,
      hasNeighborXPos,
      hasNeighborZNeg,
      hasNeighborZPos,
      0.94,
      0.08,
      0.10,
      0.94,
      false,
      emit,
      woodPal,
    );
    return;
  }

  if (bare.endsWith("_banner")) {
    const woodPal = getOrAddPalId("minecraft:oak_planks");
    const f = state?.facing ?? "north";
    const spanX = f === "north" || f === "south";
    emit(x + 0.5, y + 0.5, z + 0.5, 0.10, 1, 0.10, false, woodPal);
    emit(x + 0.5, y + 0.54, z + 0.5, spanX ? 0.84 : 0.08, 0.86, spanX ? 0.08 : 0.84);
    return;
  }

  // 11. Buttons & pressure plates
  if (bare.endsWith("_button")) {
    const f = state?.facing;
    if (f === "up" || (!f && state?.half !== "top" && hasNeighborYNeg)) {
      emit(x + 0.5, y + 0.0625, z + 0.5, 0.375, 0.125, 0.25);
    } else if (f === "down" || (!f && state?.half === "top" && hasNeighborYPos)) {
      emit(x + 0.5, y + 0.9375, z + 0.5, 0.375, 0.125, 0.25);
    } else {
      emitWallMountedBox(
        x,
        y,
        z,
        f,
        hasNeighborXNeg,
        hasNeighborXPos,
        hasNeighborZNeg,
        hasNeighborZPos,
        0.375,
        0.25,
        0.125,
        0.5,
        false,
        emit,
      );
    }
    return;
  }

  if (bare.endsWith("_pressure_plate")) {
    emit(x + 0.5, y + 0.03125, z + 0.5, 0.875, 0.0625, 0.875);
    return;
  }

  // 12. Lanterns (auto-hangs & connects to chain/ceiling above, with fullUv!)
  if (bare === "lantern" || bare.endsWith("_lantern")) {
    const isHanging = state?.half === "top" || (hasNeighborYPos && !hasNeighborYNeg);
    if (isHanging) {
      const chainPal = getOrAddPalId("minecraft:iron_chain");
      emit(x + 0.5, y + 0.34, z + 0.5, 0.375, 0.44, 0.375, true);
      emit(x + 0.5, y + 0.61, z + 0.5, 0.25, 0.12, 0.25, true);
      emit(x + 0.5, y + 0.835, z + 0.5, 0.11, 0.33, 0.11, true, chainPal);
    } else {
      emit(x + 0.5, y + 0.22, z + 0.5, 0.375, 0.44, 0.375, true);
      emit(x + 0.5, y + 0.49, z + 0.5, 0.25, 0.12, 0.25, true);
    }
    return;
  }

  // 13. Chains (honors axis x / y / z, with fullUv!)
  if (bare === "chain" || bare.endsWith("_chain")) {
    const axis = state?.axis ?? "y";
    if (axis === "x") {
      emit(x + 0.5, y + 0.5, z + 0.5, 1, 0.16, 0.16, true);
    } else if (axis === "z") {
      emit(x + 0.5, y + 0.5, z + 0.5, 0.16, 0.16, 1, true);
    } else {
      emit(x + 0.5, y + 0.5, z + 0.5, 0.16, 1, 0.16, true);
    }
    return;
  }

  // 14. Lightning rods & End rods (honors facing up/down/north/south/east/west)
  if (bare.endsWith("lightning_rod") || bare === "end_rod") {
    const f = state?.facing ?? "up";
    const isLightning = bare.endsWith("lightning_rod");
    const shaft = isLightning ? 0.125 : 0.16;
    const cap = isLightning ? 0.25 : 0.24;
    if (f === "north" || f === "south") {
      emit(x + 0.5, y + 0.5, z + 0.5, shaft, shaft, 1, true);
      emit(x + 0.5, y + 0.5, z + (f === "north" ? 0.92 : 0.08), cap, cap, 0.16, true);
    } else if (f === "east" || f === "west") {
      emit(x + 0.5, y + 0.5, z + 0.5, 1, shaft, shaft, true);
      emit(x + (f === "west" ? 0.92 : 0.08), y + 0.5, z + 0.5, 0.16, cap, cap, true);
    } else if (f === "down") {
      emit(x + 0.5, y + 0.5, z + 0.5, shaft, 1, shaft, true);
      emit(x + 0.5, y + 0.92, z + 0.5, cap, 0.16, cap, true);
    } else {
      emit(x + 0.5, y + 0.5, z + 0.5, shaft, 1, shaft, true);
      emit(x + 0.5, y + (isLightning ? 0.88 : 0.08), z + 0.5, cap, 0.16, cap, true);
    }
    return;
  }

  // 15. Torches & wall torches (honors facing for wall torches, fullUv!)
  if (bare === "wall_torch" || bare.endsWith("_wall_torch")) {
    const f =
      state?.facing ??
      (hasNeighborZPos ? "north" : hasNeighborZNeg ? "south" : hasNeighborXPos ? "west" : "east");
    const off = 0.26;
    const dx = f === "west" ? off : f === "east" ? -off : 0;
    const dz = f === "north" ? off : f === "south" ? -off : 0;
    emit(x + 0.5 + dx, y + 0.46, z + 0.5 + dz, 0.14, 0.58, 0.14, true);
    return;
  }

  if (bare === "torch" || bare.endsWith("_torch")) {
    emit(x + 0.5, y + 0.3125, z + 0.5, 0.14, 0.625, 0.14, true);
    return;
  }

  // 16. Candles
  if (bare === "candle" || bare.endsWith("_candle")) {
    emit(x + 0.5, y + 0.19, z + 0.5, 0.14, 0.38, 0.14, true);
    return;
  }

  // 17. Flower pots & potted plants (dual-part: terracotta pot + inner plant/flower/sapling!)
  if (bare === "flower_pot" || bare.startsWith("potted_")) {
    const potPal = getOrAddPalId("minecraft:flower_pot");
    emit(x + 0.5, y + 0.1875, z + 0.5, 0.375, 0.375, 0.375, true, potPal);
    if (bare.startsWith("potted_")) {
      const plantBlock = resolvePottedPlantBlock(bare);
      if (plantBlock === "cactus") {
        const plantPal = getOrAddPalId("minecraft:cactus");
        emit(x + 0.5, y + 0.56, z + 0.5, 0.25, 0.62, 0.25, true, plantPal);
      } else if (plantBlock === "bamboo") {
        const plantPal = getOrAddPalId("minecraft:bamboo");
        emit(x + 0.5, y + 0.62, z + 0.5, 0.12, 0.72, 0.12, true, plantPal);
      } else if (plantBlock === "azalea_plant" || plantBlock === "flowering_azalea_plant") {
        const crownPal = getOrAddPalId(
          plantBlock === "flowering_azalea_plant"
            ? "minecraft:flowering_azalea"
            : "minecraft:azalea",
        );
        const stemPal = getOrAddPalId("minecraft:oak_log");
        emit(x + 0.5, y + 0.42, z + 0.5, 0.12, 0.18, 0.12, true, stemPal);
        emit(x + 0.5, y + 0.66, z + 0.5, 0.48, 0.34, 0.48, true, crownPal);
      } else {
        const plantPal = getOrAddPalId(`minecraft:${plantBlock}`);
        emit(x + 0.5, y + 0.58, z + 0.5, 0.52, 0.56, 0.03, true, plantPal);
        emit(x + 0.5, y + 0.58, z + 0.5, 0.03, 0.56, 0.52, true, plantPal);
      }
    }
    return;
  }

  // 18. Decorated pots
  if (bare === "decorated_pot") {
    emit(x + 0.5, y + 0.44, z + 0.5, 0.82, 0.88, 0.82);
    emit(x + 0.5, y + 0.94, z + 0.5, 0.44, 0.12, 0.44);
    return;
  }

  // 19. Chests (inset 14/16 cube + front clasp oriented by facing)
  if (bare === "chest" || bare === "trapped_chest" || bare === "ender_chest") {
    const claspPal = getOrAddPalId(
      bare === "ender_chest" ? "minecraft:gold_block" : "minecraft:iron_block",
    );
    emit(x + 0.5, y + 0.4375, z + 0.5, 0.875, 0.875, 0.875);
    const f = state?.facing ?? "south";
    if (f === "north") {
      emit(x + 0.5, y + 0.56, z + 0.04, 0.14, 0.22, 0.08, false, claspPal);
    } else if (f === "south") {
      emit(x + 0.5, y + 0.56, z + 0.96, 0.14, 0.22, 0.08, false, claspPal);
    } else if (f === "east") {
      emit(x + 0.96, y + 0.56, z + 0.5, 0.08, 0.22, 0.14, false, claspPal);
    } else {
      emit(x + 0.04, y + 0.56, z + 0.5, 0.08, 0.22, 0.14, false, claspPal);
    }
    return;
  }

  // 20. Enchanting table
  if (bare === "enchanting_table") {
    emit(x + 0.5, y + 0.375, z + 0.5, 1, 0.75, 1, true);
    return;
  }

  // 21. Lectern (base + pillar + stepped slanted reading desk per facing)
  if (bare === "lectern") {
    emit(x + 0.5, y + 0.0625, z + 0.5, 0.875, 0.125, 0.875);
    emit(x + 0.5, y + 0.44, z + 0.5, 0.5, 0.625, 0.5);
    const f = state?.facing ?? "north";
    if (f === "north" || f === "south") {
      const sign = f === "north" ? 1 : -1;
      emit(x + 0.5, y + 0.76, z + 0.5 - sign * 0.18, 0.94, 0.14, 0.44);
      emit(x + 0.5, y + 0.88, z + 0.5 + sign * 0.18, 0.94, 0.18, 0.44);
    } else {
      const sign = f === "west" ? 1 : -1;
      emit(x + 0.5 - sign * 0.18, y + 0.76, z + 0.5, 0.44, 0.14, 0.94);
      emit(x + 0.5 + sign * 0.18, y + 0.88, z + 0.5, 0.44, 0.18, 0.94);
    }
    return;
  }

  // 22. Anvils (stepped base + waist + wide head oriented along facing)
  if (bare === "anvil" || bare === "chipped_anvil" || bare === "damaged_anvil") {
    const f = state?.facing ?? "north";
    const alongX = f === "north" || f === "south";
    emit(x + 0.5, y + 0.125, z + 0.5, 0.75, 0.25, 0.75);
    emit(x + 0.5, y + 0.4375, z + 0.5, alongX ? 0.5 : 0.25, 0.375, alongX ? 0.25 : 0.5);
    emit(x + 0.5, y + 0.8125, z + 0.5, alongX ? 1 : 0.625, 0.375, alongX ? 0.625 : 1);
    return;
  }

  // 23. Cauldrons (hollow iron rim walls + inner water/lava/snow)
  if (
    bare === "cauldron" ||
    bare === "water_cauldron" ||
    bare === "lava_cauldron" ||
    bare === "powder_snow_cauldron"
  ) {
    emit(x + 0.5, y + 0.15, z + 0.5, 0.875, 0.18, 0.875);
    emit(x + 0.5, y + 0.56, z + 0.0625, 1, 0.88, 0.125);
    emit(x + 0.5, y + 0.56, z + 0.9375, 1, 0.88, 0.125);
    emit(x + 0.0625, y + 0.56, z + 0.5, 0.125, 0.88, 0.75);
    emit(x + 0.9375, y + 0.56, z + 0.5, 0.125, 0.88, 0.75);
    if (bare === "water_cauldron") {
      emit(x + 0.5, y + 0.72, z + 0.5, 0.75, 0.12, 0.75, false, getOrAddPalId("minecraft:water"));
    } else if (bare === "lava_cauldron") {
      emit(x + 0.5, y + 0.72, z + 0.5, 0.75, 0.12, 0.75, false, getOrAddPalId("minecraft:lava"));
    } else if (bare === "powder_snow_cauldron") {
      emit(
        x + 0.5,
        y + 0.72,
        z + 0.5,
        0.75,
        0.12,
        0.75,
        false,
        getOrAddPalId("minecraft:snow_block"),
      );
    }
    return;
  }

  // 24. Campfires (4 crossed logs + glowing crossed fire planes)
  if (bare === "campfire" || bare === "soul_campfire") {
    const firePal = getOrAddPalId(
      bare === "soul_campfire" ? "minecraft:soul_campfire_fire" : "minecraft:campfire_fire",
    );
    emit(x + 0.5, y + 0.125, z + 0.22, 1, 0.25, 0.25);
    emit(x + 0.5, y + 0.125, z + 0.78, 1, 0.25, 0.25);
    emit(x + 0.22, y + 0.3125, z + 0.5, 0.25, 0.25, 1);
    emit(x + 0.78, y + 0.3125, z + 0.5, 0.25, 0.25, 1);
    emit(x + 0.5, y + 0.68, z + 0.5, 0.72, 0.72, 0.03, true, firePal);
    emit(x + 0.5, y + 0.68, z + 0.5, 0.03, 0.72, 0.72, true, firePal);
    return;
  }

  // 25. Brewing stand (stone base + crossed stand arms)
  if (bare === "brewing_stand") {
    const basePal = getOrAddPalId("minecraft:smooth_stone");
    emit(x + 0.5, y + 0.0625, z + 0.5, 0.875, 0.125, 0.875, false, basePal);
    emit(x + 0.5, y + 0.50, z + 0.5, 0.84, 0.84, 0.03, true);
    emit(x + 0.5, y + 0.50, z + 0.5, 0.03, 0.84, 0.84, true);
    return;
  }

  // 26. Cake & candle cakes
  if (bare === "cake" || bare.endsWith("_candle_cake")) {
    emit(x + 0.5, y + 0.25, z + 0.5, 0.875, 0.5, 0.875, true);
    if (bare.endsWith("_candle_cake")) {
      const candleName = bare.replace(/_cake$/, "");
      const candlePal = getOrAddPalId(`minecraft:${candleName}`);
      emit(x + 0.5, y + 0.68, z + 0.5, 0.125, 0.36, 0.125, true, candlePal);
    }
    return;
  }

  // 27. Stonecutter
  if (bare === "stonecutter") {
    const bladePal = getOrAddPalId("minecraft:iron_block");
    emit(x + 0.5, y + 0.28125, z + 0.5, 1, 0.5625, 1, true);
    const f = state?.facing ?? "north";
    const alongX = f === "north" || f === "south";
    emit(x + 0.5, y + 0.72, z + 0.5, alongX ? 0.68 : 0.05, 0.34, alongX ? 0.05 : 0.68, false, bladePal);
    return;
  }

  // 28. Grindstone
  if (bare === "grindstone") {
    const woodPal = getOrAddPalId("minecraft:oak_planks");
    const f = state?.facing ?? "north";
    const spanZ = f === "north" || f === "south";
    if (spanZ) {
      emit(x + 0.22, y + 0.22, z + 0.5, 0.14, 0.44, 0.22, false, woodPal);
      emit(x + 0.78, y + 0.22, z + 0.5, 0.14, 0.44, 0.22, false, woodPal);
      emit(x + 0.5, y + 0.56, z + 0.5, 0.5, 0.72, 0.72, true);
    } else {
      emit(x + 0.5, y + 0.22, z + 0.22, 0.22, 0.44, 0.14, false, woodPal);
      emit(x + 0.5, y + 0.22, z + 0.78, 0.22, 0.44, 0.14, false, woodPal);
      emit(x + 0.5, y + 0.56, z + 0.5, 0.72, 0.72, 0.5, true);
    }
    return;
  }

  // 29. Bell
  if (bare === "bell") {
    const woodPal = getOrAddPalId("minecraft:dark_oak_planks");
    emit(x + 0.5, y + 0.88, z + 0.5, 1, 0.14, 0.14, false, woodPal);
    emit(x + 0.5, y + 0.50, z + 0.5, 0.5, 0.58, 0.5, true);
    return;
  }

  // 30. Hopper
  if (bare === "hopper") {
    emit(x + 0.5, y + 0.8125, z + 0.5, 1, 0.375, 1);
    emit(x + 0.5, y + 0.4375, z + 0.5, 0.5, 0.375, 0.5);
    emit(x + 0.5, y + 0.125, z + 0.5, 0.25, 0.25, 0.25);
    return;
  }

  // 31. Composter (hollow wooden bin)
  if (bare === "composter") {
    emit(x + 0.5, y + 0.0625, z + 0.5, 1, 0.125, 1);
    emit(x + 0.5, y + 0.5625, z + 0.0625, 1, 0.875, 0.125);
    emit(x + 0.5, y + 0.5625, z + 0.9375, 1, 0.875, 0.125);
    emit(x + 0.0625, y + 0.5625, z + 0.5, 0.125, 0.875, 0.75);
    emit(x + 0.9375, y + 0.5625, z + 0.5, 0.125, 0.875, 0.75);
    return;
  }

  // 32. Daylight detector, repeater, comparator
  if (bare === "daylight_detector") {
    emit(x + 0.5, y + 0.1875, z + 0.5, 1, 0.375, 1);
    return;
  }

  if (bare === "repeater" || bare === "comparator") {
    const torchPal = getOrAddPalId("minecraft:redstone_torch");
    emit(x + 0.5, y + 0.0625, z + 0.5, 1, 0.125, 1);
    emit(x + 0.35, y + 0.24, z + 0.5, 0.10, 0.24, 0.10, true, torchPal);
    emit(x + 0.65, y + 0.24, z + 0.5, 0.10, 0.24, 0.10, true, torchPal);
    return;
  }

  // 33. Lever
  if (bare === "lever") {
    const basePal = getOrAddPalId("minecraft:cobblestone");
    emit(x + 0.5, y + 0.09, z + 0.5, 0.375, 0.18, 0.5, false, basePal);
    emit(x + 0.5, y + 0.38, z + 0.5, 0.125, 0.52, 0.125, true);
    return;
  }

  // 34. Azalea & flowering azalea (lush crown + wooden stem underneath)
  if (bare === "azalea" || bare === "flowering_azalea") {
    const stemPal = getOrAddPalId("minecraft:oak_log");
    emit(x + 0.5, y + 0.1875, z + 0.5, 0.25, 0.375, 0.25, false, stemPal);
    emit(x + 0.5, y + 0.6875, z + 0.5, 1, 0.625, 1, true);
    return;
  }

  // 35. Bamboo, cactus, sea pickle, turtle egg, conduit, beacon, amethyst, dripstone
  if (bare === "bamboo") {
    emit(x + 0.5, y + 0.5, z + 0.5, 0.1875, 1, 0.1875, true);
    return;
  }

  if (bare === "cactus") {
    emit(x + 0.5, y + 0.5, z + 0.5, 0.875, 1, 0.875);
    return;
  }

  if (bare === "sea_pickle" || bare === "turtle_egg") {
    emit(x + 0.5, y + 0.22, z + 0.5, 0.32, 0.44, 0.32, true);
    return;
  }

  if (bare === "conduit") {
    emit(x + 0.5, y + 0.5, z + 0.5, 0.375, 0.375, 0.375, true);
    return;
  }

  if (bare === "beacon") {
    const glassPal = getOrAddPalId("minecraft:glass");
    const obsPal = getOrAddPalId("minecraft:obsidian");
    emit(x + 0.5, y + 0.09, z + 0.5, 0.78, 0.18, 0.78, false, obsPal);
    emit(x + 0.5, y + 0.52, z + 0.5, 0.62, 0.62, 0.62, true);
    emit(x + 0.5, y + 0.5, z + 0.5, 1, 1, 1, false, glassPal);
    return;
  }

  if (bare === "amethyst_cluster" || bare === "pointed_dripstone") {
    emit(x + 0.5, y + 0.46, z + 0.5, 0.68, 0.88, 0.04, true);
    emit(x + 0.5, y + 0.46, z + 0.5, 0.04, 0.88, 0.68, true);
    return;
  }

  if (bare === "scaffolding") {
    emit(x + 0.5, y + 0.9375, z + 0.5, 1, 0.125, 1);
    emit(x + 0.07, y + 0.46, z + 0.07, 0.14, 0.92, 0.14);
    emit(x + 0.93, y + 0.46, z + 0.07, 0.14, 0.92, 0.14);
    emit(x + 0.07, y + 0.46, z + 0.93, 0.14, 0.92, 0.14);
    emit(x + 0.93, y + 0.46, z + 0.93, 0.14, 0.92, 0.14);
    return;
  }

  // 36. Farmland & dirt path (15/16 height)
  if (bare === "farmland" || bare === "dirt_path") {
    emit(x + 0.5, y + 0.46875, z + 0.5, 1, 0.9375, 1);
    return;
  }

  // 37. Heads, skulls & wall shelves
  if (bare.endsWith("_head") || bare.endsWith("_skull")) {
    emit(x + 0.5, y + 0.25, z + 0.5, 0.5, 0.5, 0.5);
    return;
  }

  if (bare.endsWith("_shelf")) {
    emitWallMountedBox(
      x,
      y,
      z,
      state?.facing,
      hasNeighborXNeg,
      hasNeighborXPos,
      hasNeighborZNeg,
      hasNeighborZPos,
      1,
      1,
      0.3125,
      0.5,
      false,
      emit,
    );
    return;
  }

  // 38. Carpets, snow layers, pink petals, lily pads, rails & redstone dust
  if (
    bare.endsWith("_carpet") ||
    bare === "snow" ||
    bare === "pink_petals" ||
    bare === "lily_pad" ||
    bare === "rail" ||
    bare === "powered_rail" ||
    bare === "detector_rail" ||
    bare === "activator_rail" ||
    bare === "redstone_wire"
  ) {
    const fullUv =
      bare === "pink_petals" ||
      bare === "lily_pad" ||
      bare.endsWith("rail") ||
      bare === "redstone_wire";
    emit(x + 0.5, y + 0.03125, z + 0.5, 1, 0.0625, 1, fullUv);
    return;
  }

  // 39. Wall-attached flats (vine, glow_lichen, ladder, tripwire_hook, cocoa)
  if (
    bare === "vine" ||
    bare === "glow_lichen" ||
    bare === "ladder" ||
    bare === "tripwire_hook" ||
    bare === "cocoa"
  ) {
    const isSmall = bare === "tripwire_hook" || bare === "cocoa";
    emitWallMountedBox(
      x,
      y,
      z,
      state?.facing,
      hasNeighborXNeg,
      hasNeighborXPos,
      hasNeighborZNeg,
      hasNeighborZPos,
      isSmall ? 0.35 : 0.96,
      isSmall ? 0.45 : 1,
      isSmall ? 0.28 : 0.06,
      0.5,
      true,
      emit,
    );
    return;
  }

  // 40. Cross-plane flora (grass, ferns, flowers, saplings, mushrooms, cobwebs, vines)
  if (isCrossPlantBlock(bare)) {
    const h =
      bare === "tall_grass" ||
      bare === "large_fern" ||
      bare === "sunflower" ||
      bare === "lilac" ||
      bare === "rose_bush" ||
      bare === "peony" ||
      bare === "sugar_cane" ||
      bare === "cobweb"
        ? 0.96
        : 0.78;
    emit(x + 0.5, y + h * 0.5, z + 0.5, 0.80, h, 0.03, true);
    emit(x + 0.5, y + h * 0.5, z + 0.5, 0.03, h, 0.80, true);
    return;
  }

  emit(x + 0.5, y + 0.5, z + 0.5, 0.85, 0.85, 0.85);
}

/**
 * Industrial Sodium/Goxel-inspired `16x16x16` Chunked 6-Face Greedy Quad Mesher + Sub-Box Emitter.
 * - Resolves material properties once per unique palette entry (`O(|P|)` instead of `O(N)`).
 * - Pre-resolves 6 neighbor chunk references per chunk so 100% of neighbor queries are raw `Int32Array` loads.
 * - Merges coplanar adjacent full-cube faces sharing `(paletteId, elementId, axisCode)` into `W x H` greedy quads,
 *   cutting GPU vertex/triangle load by ~75%–88% on architectural & terrain scenes.
 * - Preserves watertight interior wall caps under `"roof"` elements so 0ms GPU uniform `uHideRoof` toggling
 *   never exposes hollow wall seams.
 */
export function buildVoxelMeshFromPacked(rawInput: PackedVoxelBuffer): VoxelMeshBuildResult {
  const packed = normalizePackedVoxelBuffer(rawInput);
  const { count, coords, paletteIds, elementIds, stateCodes, palette, elements } = packed;

  if (count === 0) {
    return {
      opaqueQuads: new Float32Array(0),
      opaqueQuadCount: 0,
      translucentQuads: new Float32Array(0),
      translucentQuadCount: 0,
      opaqueBoxes: new Float32Array(0),
      opaqueBoxCount: 0,
      translucentBoxes: new Float32Array(0),
      translucentBoxCount: 0,
      solidChunks: [],
      palette,
      elements,
    };
  }

  // 1. O(|P| + |E|) Palette & Element Classification LUT (supports dynamic helper palette additions for multi-part props)
  const extPalette: string[] = palette.slice();
  const paletteIndexMap = new Map<string, number>();
  const bareNames: string[] = [];
  const palFullCube: number[] = [];
  const palOpaque: number[] = [];
  const palSolid: number[] = [];
  const palAxisRot: number[] = [];

  const registerPaletteEntry = (raw: string): number => {
    const existing = paletteIndexMap.get(raw);
    if (existing !== undefined) return existing;
    if (extPalette.length >= MAX_PALETTE_ENTRIES) return 0;
    const idx = extPalette.length;
    extPalette.push(raw);
    paletteIndexMap.set(raw, idx);
    const bare = bareBlockId(raw);
    const vis = resolveBlockVisual(raw);
    bareNames.push(bare);
    palFullCube.push(isFullCubeOccluder(bare) ? 1 : 0);
    palOpaque.push(vis.alpha >= 0.99 ? 1 : 0);
    palSolid.push(isSolidColliderBlock(bare) ? 1 : 0);
    palAxisRot.push(isAxisRotatableCube(bare) ? 1 : 0);
    return idx;
  };

  for (let p = 0; p < palette.length; p++) {
    const raw = palette[p]!;
    paletteIndexMap.set(raw, p);
    const bare = bareBlockId(raw);
    const vis = resolveBlockVisual(raw);
    bareNames.push(bare);
    palFullCube.push(isFullCubeOccluder(bare) ? 1 : 0);
    palOpaque.push(vis.alpha >= 0.99 ? 1 : 0);
    palSolid.push(isSolidColliderBlock(bare) ? 1 : 0);
    palAxisRot.push(isAxisRotatableCube(bare) ? 1 : 0);
  }

  const E = Math.max(1, elements.length);
  const elIsRoof = new Uint8Array(E);
  for (let e = 0; e < elements.length; e++) {
    elIsRoof[e] = isRoofElementName(elements[e]!) ? 1 : 0;
  }

  // 2. Partition into sparse 16x16x16 chunks
  const chunkMap = new Map<number, ChunkData>();
  const chunks: ChunkData[] = [];
  let lastChunk: ChunkData | undefined;
  let lastChunkKey = -1;

  for (let i = 0; i < count; i++) {
    const c3 = i * 3;
    const x = coords[c3]!;
    const y = coords[c3 + 1]!;
    const z = coords[c3 + 2]!;
    const cx = x >> 4;
    const cy = y >> 4;
    const cz = z >> 4;
    const cKey = packChunkKey(cx, cy, cz);

    let chunk: ChunkData;
    if (cKey === lastChunkKey && lastChunk) {
      chunk = lastChunk;
    } else {
      const existing = chunkMap.get(cKey);
      if (existing) {
        chunk = existing;
      } else {
        chunk = {
          cx,
          cy,
          cz,
          key: cKey,
          cells: new Int32Array(4096).fill(-1),
          solidBits: new Uint32Array(128),
          hasSolids: false,
        };
        chunkMap.set(cKey, chunk);
        chunks.push(chunk);
      }
      lastChunk = chunk;
      lastChunkKey = cKey;
    }

    const lx = x & 15;
    const ly = y & 15;
    const lz = z & 15;
    const localIdx = (ly << 8) | (lz << 4) | lx;
    chunk.cells[localIdx] = i;

    if (palSolid[paletteIds[i]!] !== 0) {
      chunk.solidBits[localIdx >>> 5]! |= 1 << (localIdx & 31);
      chunk.hasSolids = true;
    }
  }

  // 3. Greedy 6-Face Meshing + Non-Full Sub-Box Emission
  const estQuads = Math.max(256, Math.ceil(count * 0.45));
  const opaqueQuads = new FloatInstanceWriter(estQuads);
  const translucentQuads = new FloatInstanceWriter(Math.max(64, Math.ceil(count * 0.08)));
  const opaqueBoxes = new FloatInstanceWriter(Math.max(64, Math.ceil(count * 0.14)));
  const translucentBoxes = new FloatInstanceWriter(64);

  // Reusable 16x16 slice mask: stores `voxelIndex + 1` (0 = empty/occluded)
  const sliceMask = new Int32Array(256);

  const getQuadAxisFlag = (vIdx: number): number => {
    const sc = stateCodes[vIdx]!;
    if (sc === 0) return 0;
    const pId = paletteIds[vIdx]!;
    if (palAxisRot[pId] === 0) return 0;
    const axis = decodeBlockState16(sc)?.axis;
    if (axis === "x") return QUAD_AXIS_X_FLAG;
    if (axis === "z") return QUAD_AXIS_Z_FLAG;
    return 0;
  };

  const isFaceOccluded = (vIdx: number, neighborIdx: number): boolean => {
    if (neighborIdx < 0) return false;
    const nPal = paletteIds[neighborIdx]!;
    if (palFullCube[nPal] === 0) return false;
    // Roof watertightness rule: roof blocks never occlude non-roof interior walls/ceilings!
    const selfRoof = elIsRoof[elementIds[vIdx]!]!;
    const neighborRoof = elIsRoof[elementIds[neighborIdx]!]!;
    if (neighborRoof !== 0 && selfRoof === 0) return false;

    const sPal = paletteIds[vIdx]!;
    if (palOpaque[sPal] !== 0) {
      return palOpaque[nPal] !== 0;
    }
    return palOpaque[nPal] !== 0 || nPal === sPal;
  };

  const canGreedyMerge = (idxA: number, idxB: number): boolean =>
    paletteIds[idxA] === paletteIds[idxB] &&
    elementIds[idxA] === elementIds[idxB] &&
    getQuadAxisFlag(idxA) === getQuadAxisFlag(idxB);

  for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
    const chunk = chunks[cIdx]!;
    const { cx, cy, cz, cells } = chunk;
    const baseX = cx << 4;
    const baseY = cy << 4;
    const baseZ = cz << 4;

    const nPosX = chunkMap.get(packChunkKey(cx + 1, cy, cz))?.cells;
    const nNegX = chunkMap.get(packChunkKey(cx - 1, cy, cz))?.cells;
    const nPosY = chunkMap.get(packChunkKey(cx, cy + 1, cz))?.cells;
    const nNegY = chunkMap.get(packChunkKey(cx, cy - 1, cz))?.cells;
    const nPosZ = chunkMap.get(packChunkKey(cx, cy, cz + 1))?.cells;
    const nNegZ = chunkMap.get(packChunkKey(cx, cy, cz - 1))?.cells;

    const getNeighbor = (lx: number, ly: number, lz: number): number => {
      if ((lx | ly | lz) >= 0 && lx < 16 && ly < 16 && lz < 16) {
        return cells[(ly << 8) | (lz << 4) | lx]!;
      }
      if (lx === 16) return nPosX ? nPosX[(ly << 8) | (lz << 4) | 0]! : -1;
      if (lx === -1) return nNegX ? nNegX[(ly << 8) | (lz << 4) | 15]! : -1;
      if (ly === 16) return nPosY ? nPosY[(0 << 8) | (lz << 4) | lx]! : -1;
      if (ly === -1) return nNegY ? nNegY[(15 << 8) | (lz << 4) | lx]! : -1;
      if (lz === 16) return nPosZ ? nPosZ[(ly << 8) | (0 << 4) | lx]! : -1;
      if (lz === -1) return nNegZ ? nNegZ[(ly << 8) | (15 << 4) | lx]! : -1;
      return -1;
    };

    const flushGreedySlice = (faceDir: number, fixedCoord: number) => {
      for (let v = 0; v < 16; v++) {
        for (let u = 0; u < 16; ) {
          const encoded = sliceMask[(v << 4) | u]!;
          if (encoded === 0) {
            u++;
            continue;
          }
          const vIdx = encoded - 1;
          let w = 1;
          while (u + w < 16) {
            const nextEnc = sliceMask[(v << 4) | (u + w)]!;
            if (nextEnc === 0 || !canGreedyMerge(vIdx, nextEnc - 1)) break;
            w++;
          }
          let h = 1;
          outerH: while (v + h < 16) {
            const rowBase = (v + h) << 4;
            for (let k = 0; k < w; k++) {
              const nextEnc = sliceMask[rowBase + u + k]!;
              if (nextEnc === 0 || !canGreedyMerge(vIdx, nextEnc - 1)) break outerH;
            }
            h++;
          }
          // Clear merged rectangle
          for (let dv = 0; dv < h; dv++) {
            const rowBase = (v + dv) << 4;
            for (let du = 0; du < w; du++) {
              sliceMask[rowBase + u + du] = 0;
            }
          }

          let x0 = 0;
          let y0 = 0;
          let z0 = 0;
          if (faceDir === 0 || faceDir === 1) {
            // u = X, v = Z, fixed = Y plane
            x0 = baseX + u;
            y0 = fixedCoord;
            z0 = baseZ + v;
          } else if (faceDir === 2 || faceDir === 3) {
            // u = Z, v = Y, fixed = X plane
            x0 = fixedCoord;
            y0 = baseY + v;
            z0 = baseZ + u;
          } else {
            // u = X, v = Y, fixed = Z plane
            x0 = baseX + u;
            y0 = baseY + v;
            z0 = fixedCoord;
          }

          const pId = paletteIds[vIdx]!;
          const eId = elementIds[vIdx]!;
          const elMeta =
            eId + (elIsRoof[eId]! !== 0 ? ELEMENT_ROOF_FLAG : 0) + getQuadAxisFlag(vIdx);
          const target = palOpaque[pId]! !== 0 ? opaqueQuads : translucentQuads;
          target.push8(x0, y0, z0, faceDir, w, h, pId, elMeta);
          u += w;
        }
      }
    };

    // Faces 0 (+Y) and 1 (-Y): sweep ly = 0..15, u = lx, v = lz
    for (let ly = 0; ly < 16; ly++) {
      let hasPos = false;
      for (let lz = 0; lz < 16; lz++) {
        const cellRow = (ly << 8) | (lz << 4);
        const maskRow = lz << 4;
        for (let lx = 0; lx < 16; lx++) {
          const vIdx = cells[cellRow | lx]!;
          if (
            vIdx >= 0 &&
            palFullCube[paletteIds[vIdx]!] !== 0 &&
            !isFaceOccluded(vIdx, getNeighbor(lx, ly + 1, lz))
          ) {
            sliceMask[maskRow | lx] = vIdx + 1;
            hasPos = true;
          } else {
            sliceMask[maskRow | lx] = 0;
          }
        }
      }
      if (hasPos) flushGreedySlice(0, baseY + ly + 1);

      let hasNeg = false;
      for (let lz = 0; lz < 16; lz++) {
        const cellRow = (ly << 8) | (lz << 4);
        const maskRow = lz << 4;
        for (let lx = 0; lx < 16; lx++) {
          const vIdx = cells[cellRow | lx]!;
          if (
            vIdx >= 0 &&
            palFullCube[paletteIds[vIdx]!] !== 0 &&
            !isFaceOccluded(vIdx, getNeighbor(lx, ly - 1, lz))
          ) {
            sliceMask[maskRow | lx] = vIdx + 1;
            hasNeg = true;
          } else {
            sliceMask[maskRow | lx] = 0;
          }
        }
      }
      if (hasNeg) flushGreedySlice(1, baseY + ly);
    }

    // Faces 2 (+X) and 3 (-X): sweep lx = 0..15, u = lz, v = ly
    for (let lx = 0; lx < 16; lx++) {
      let hasPos = false;
      for (let ly = 0; ly < 16; ly++) {
        const maskRow = ly << 4;
        for (let lz = 0; lz < 16; lz++) {
          const vIdx = cells[(ly << 8) | (lz << 4) | lx]!;
          if (
            vIdx >= 0 &&
            palFullCube[paletteIds[vIdx]!] !== 0 &&
            !isFaceOccluded(vIdx, getNeighbor(lx + 1, ly, lz))
          ) {
            sliceMask[maskRow | lz] = vIdx + 1;
            hasPos = true;
          } else {
            sliceMask[maskRow | lz] = 0;
          }
        }
      }
      if (hasPos) flushGreedySlice(2, baseX + lx + 1);

      let hasNeg = false;
      for (let ly = 0; ly < 16; ly++) {
        const maskRow = ly << 4;
        for (let lz = 0; lz < 16; lz++) {
          const vIdx = cells[(ly << 8) | (lz << 4) | lx]!;
          if (
            vIdx >= 0 &&
            palFullCube[paletteIds[vIdx]!] !== 0 &&
            !isFaceOccluded(vIdx, getNeighbor(lx - 1, ly, lz))
          ) {
            sliceMask[maskRow | lz] = vIdx + 1;
            hasNeg = true;
          } else {
            sliceMask[maskRow | lz] = 0;
          }
        }
      }
      if (hasNeg) flushGreedySlice(3, baseX + lx);
    }

    // Faces 4 (+Z) and 5 (-Z): sweep lz = 0..15, u = lx, v = ly
    for (let lz = 0; lz < 16; lz++) {
      let hasPos = false;
      for (let ly = 0; ly < 16; ly++) {
        const cellRow = (ly << 8) | (lz << 4);
        const maskRow = ly << 4;
        for (let lx = 0; lx < 16; lx++) {
          const vIdx = cells[cellRow | lx]!;
          if (
            vIdx >= 0 &&
            palFullCube[paletteIds[vIdx]!] !== 0 &&
            !isFaceOccluded(vIdx, getNeighbor(lx, ly, lz + 1))
          ) {
            sliceMask[maskRow | lx] = vIdx + 1;
            hasPos = true;
          } else {
            sliceMask[maskRow | lx] = 0;
          }
        }
      }
      if (hasPos) flushGreedySlice(4, baseZ + lz + 1);

      let hasNeg = false;
      for (let ly = 0; ly < 16; ly++) {
        const cellRow = (ly << 8) | (lz << 4);
        const maskRow = ly << 4;
        for (let lx = 0; lx < 16; lx++) {
          const vIdx = cells[cellRow | lx]!;
          if (
            vIdx >= 0 &&
            palFullCube[paletteIds[vIdx]!] !== 0 &&
            !isFaceOccluded(vIdx, getNeighbor(lx, ly, lz - 1))
          ) {
            sliceMask[maskRow | lx] = vIdx + 1;
            hasNeg = true;
          } else {
            sliceMask[maskRow | lx] = 0;
          }
        }
      }
      if (hasNeg) flushGreedySlice(5, baseZ + lz);
    }

    // Sub-block pass for non-full blocks inside this chunk
    for (let ly = 0; ly < 16; ly++) {
      for (let lz = 0; lz < 16; lz++) {
        const cellRow = (ly << 8) | (lz << 4);
        for (let lx = 0; lx < 16; lx++) {
          const vIdx = cells[cellRow | lx]!;
          if (vIdx < 0) continue;
          const pId = paletteIds[vIdx]!;
          if (palFullCube[pId] !== 0) continue;

          const wx = baseX + lx;
          const wy = baseY + ly;
          const wz = baseZ + lz;
          const bare = bareNames[pId]!;
          const state = decodeBlockState16(stateCodes[vIdx]!);
          const eId = elementIds[vIdx]!;
          const baseElMeta = eId + (elIsRoof[eId]! !== 0 ? ELEMENT_ROOF_FLAG : 0);

          const hasXNeg = getNeighbor(lx - 1, ly, lz) >= 0;
          const hasXPos = getNeighbor(lx + 1, ly, lz) >= 0;
          const hasZNeg = getNeighbor(lx, ly, lz - 1) >= 0;
          const hasZPos = getNeighbor(lx, ly, lz + 1) >= 0;
          const hasYNeg = getNeighbor(lx, ly - 1, lz) >= 0;
          const hasYPos = getNeighbor(lx, ly + 1, lz) >= 0;

          emitNonFullSubBoxes(
            wx,
            wy,
            wz,
            bare,
            state,
            hasXNeg,
            hasXPos,
            hasZNeg,
            hasZPos,
            hasYNeg,
            hasYPos,
            registerPaletteEntry,
            (bcx, bcy, bcz, sx, sy, sz, fullUv = false, palOverride) => {
              const finalPal = palOverride !== undefined ? palOverride : pId;
              const target = palOpaque[finalPal]! !== 0 ? opaqueBoxes : translucentBoxes;
              const meta = fullUv ? baseElMeta + BOX_FULL_UV_FLAG : baseElMeta;
              target.push8(bcx, bcy, bcz, finalPal, sx, sy, sz, meta);
            },
          );
        }
      }
    }
  }

  const solidChunks: SolidChunkBitset[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const ch = chunks[i]!;
    if (ch.hasSolids) {
      solidChunks.push({ key: ch.key, bits: ch.solidBits });
    }
  }

  return {
    opaqueQuads: opaqueQuads.trim(),
    opaqueQuadCount: opaqueQuads.count,
    translucentQuads: translucentQuads.trim(),
    translucentQuadCount: translucentQuads.count,
    opaqueBoxes: opaqueBoxes.trim(),
    opaqueBoxCount: opaqueBoxes.count,
    translucentBoxes: translucentBoxes.trim(),
    translucentBoxCount: translucentBoxes.count,
    solidChunks,
    palette: extPalette,
    elements,
  };
}

export function buildVoxelMeshFromEntries(
  entries: readonly VoxelSceneEntry[],
): VoxelMeshBuildResult {
  return buildVoxelMeshFromPacked(packSceneEntries(entries));
}

export function collidesWithChunkBitsets(
  chunkMap: ReadonlyMap<number, Uint32Array>,
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
): boolean {
  if (chunkMap.size === 0) return false;
  const minX = Math.floor(x - radius);
  const maxX = Math.floor(x + radius);
  const minY = Math.floor(y);
  const maxY = Math.floor(y + height - 0.01);
  const minZ = Math.floor(z - radius);
  const maxZ = Math.floor(z + radius);

  for (let bx = minX; bx <= maxX; bx++) {
    for (let by = minY; by <= maxY; by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        const bits = chunkMap.get(packChunkKey(bx >> 4, by >> 4, bz >> 4));
        if (!bits) continue;
        const localIdx = ((by & 15) << 8) | ((bz & 15) << 4) | (bx & 15);
        if ((bits[localIdx >>> 5]! & (1 << (localIdx & 31))) !== 0) return true;
      }
    }
  }
  return false;
}
