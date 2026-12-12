export interface BlockTextureSpec {
  readonly top: string;
  readonly side: string;
  readonly bottom: string;
  readonly topTint?: readonly [number, number, number];
  readonly sideTint?: readonly [number, number, number];
  readonly bottomTint?: readonly [number, number, number];
}

const WHITE: readonly [number, number, number] = [1, 1, 1];

const SPECIAL_BLOCKS: Readonly<Record<string, BlockTextureSpec>> = {
  grass_block: {
    top: "grass_block_top",
    side: "grass_block_side",
    bottom: "dirt",
    topTint: [0.52, 0.78, 0.34],
  },
  podzol: { top: "podzol_top", side: "podzol_side", bottom: "dirt" },
  mycelium: { top: "mycelium_top", side: "mycelium_side", bottom: "dirt" },
  dirt_path: { top: "dirt_path_top", side: "dirt_path_side", bottom: "dirt" },
  snow_block: { top: "snow", side: "snow", bottom: "snow" },
  water: {
    top: "water_still",
    side: "water_still",
    bottom: "water_still",
    topTint: [0.25, 0.52, 0.92],
    sideTint: [0.25, 0.52, 0.92],
    bottomTint: [0.25, 0.52, 0.92],
  },
  lava: { top: "lava_still", side: "lava_still", bottom: "lava_still" },
  magma_block: { top: "magma", side: "magma", bottom: "magma" },
  quartz_block: {
    top: "quartz_block_top",
    side: "quartz_block_side",
    bottom: "quartz_block_bottom",
  },
  smooth_quartz: {
    top: "quartz_block_bottom",
    side: "quartz_block_bottom",
    bottom: "quartz_block_bottom",
  },
  quartz_pillar: {
    top: "quartz_pillar_top",
    side: "quartz_pillar",
    bottom: "quartz_pillar_top",
  },
  chiseled_quartz_block: {
    top: "chiseled_quartz_block_top",
    side: "chiseled_quartz_block",
    bottom: "chiseled_quartz_block_top",
  },
  sandstone: { top: "sandstone_top", side: "sandstone", bottom: "sandstone_bottom" },
  smooth_sandstone: { top: "sandstone_top", side: "sandstone_top", bottom: "sandstone_top" },
  cut_sandstone: { top: "sandstone_top", side: "cut_sandstone", bottom: "sandstone_top" },
  chiseled_sandstone: {
    top: "sandstone_top",
    side: "chiseled_sandstone",
    bottom: "sandstone_top",
  },
  red_sandstone: {
    top: "red_sandstone_top",
    side: "red_sandstone",
    bottom: "red_sandstone_bottom",
  },
  smooth_red_sandstone: {
    top: "red_sandstone_top",
    side: "red_sandstone_top",
    bottom: "red_sandstone_top",
  },
  cut_red_sandstone: {
    top: "red_sandstone_top",
    side: "cut_red_sandstone",
    bottom: "red_sandstone_top",
  },
  chiseled_red_sandstone: {
    top: "red_sandstone_top",
    side: "chiseled_red_sandstone",
    bottom: "red_sandstone_top",
  },
  smooth_stone_slab: {
    top: "smooth_stone",
    side: "smooth_stone_slab_side",
    bottom: "smooth_stone",
  },
  bookshelf: { top: "oak_planks", side: "bookshelf", bottom: "oak_planks" },
  crafting_table: { top: "crafting_table_top", side: "crafting_table_front", bottom: "oak_planks" },
  furnace: { top: "furnace_top", side: "furnace_front", bottom: "furnace_top" },
  barrel: { top: "barrel_top", side: "barrel_side", bottom: "barrel_bottom" },
  hay_block: { top: "hay_block_top", side: "hay_block_side", bottom: "hay_block_top" },
  chest: { top: "oak_planks", side: "oak_planks", bottom: "oak_planks" },
  tnt: { top: "tnt_top", side: "tnt_side", bottom: "tnt_bottom" },
  pumpkin: { top: "pumpkin_top", side: "pumpkin_side", bottom: "pumpkin_top" },
  carved_pumpkin: { top: "pumpkin_top", side: "carved_pumpkin", bottom: "pumpkin_top" },
  melon: { top: "melon_top", side: "melon_side", bottom: "melon_top" },
  campfire: { top: "campfire_log_lit", side: "campfire_log_lit", bottom: "oak_log" },
  soul_campfire: { top: "soul_campfire_log_lit", side: "soul_campfire_log_lit", bottom: "oak_log" },
  lantern: { top: "lantern", side: "lantern", bottom: "lantern" },
  soul_lantern: { top: "soul_lantern", side: "soul_lantern", bottom: "soul_lantern" },
  chain: { top: "iron_chain", side: "iron_chain", bottom: "iron_chain" },
  iron_chain: { top: "iron_chain", side: "iron_chain", bottom: "iron_chain" },
  deepslate: { top: "deepslate_top", side: "deepslate", bottom: "deepslate_top" },
  reinforced_deepslate: {
    top: "reinforced_deepslate_top",
    side: "reinforced_deepslate_side",
    bottom: "reinforced_deepslate_bottom",
  },
  blackstone: { top: "blackstone_top", side: "blackstone", bottom: "blackstone_top" },
  basalt: { top: "basalt_top", side: "basalt_side", bottom: "basalt_top" },
  polished_basalt: {
    top: "polished_basalt_top",
    side: "polished_basalt_side",
    bottom: "polished_basalt_top",
  },
  bone_block: { top: "bone_block_top", side: "bone_block_side", bottom: "bone_block_top" },
  purpur_pillar: { top: "purpur_pillar_top", side: "purpur_pillar", bottom: "purpur_pillar_top" },
  ochre_froglight: {
    top: "ochre_froglight_top",
    side: "ochre_froglight_side",
    bottom: "ochre_froglight_top",
  },
  verdant_froglight: {
    top: "verdant_froglight_top",
    side: "verdant_froglight_side",
    bottom: "verdant_froglight_top",
  },
  pearlescent_froglight: {
    top: "pearlescent_froglight_top",
    side: "pearlescent_froglight_side",
    bottom: "pearlescent_froglight_top",
  },
  chiseled_tuff: { top: "chiseled_tuff_top", side: "chiseled_tuff", bottom: "chiseled_tuff_top" },
  chiseled_tuff_bricks: {
    top: "chiseled_tuff_bricks_top",
    side: "chiseled_tuff_bricks",
    bottom: "chiseled_tuff_bricks_top",
  },
  chiseled_bookshelf: {
    top: "chiseled_bookshelf_top",
    side: "chiseled_bookshelf_occupied",
    bottom: "chiseled_bookshelf_top",
  },
  lodestone: { top: "lodestone_top", side: "lodestone_side", bottom: "lodestone_top" },
  ancient_debris: {
    top: "ancient_debris_top",
    side: "ancient_debris_side",
    bottom: "ancient_debris_top",
  },
  blast_furnace: {
    top: "blast_furnace_top",
    side: "blast_furnace_front",
    bottom: "blast_furnace_top",
  },
  smoker: { top: "smoker_top", side: "smoker_front", bottom: "smoker_bottom" },
  stonecutter: {
    top: "stonecutter_top",
    side: "stonecutter_side",
    bottom: "stonecutter_bottom",
  },
  cauldron: { top: "cauldron_top", side: "cauldron_side", bottom: "cauldron_bottom" },
  composter: { top: "composter_top", side: "composter_side", bottom: "composter_bottom" },
  jukebox: { top: "jukebox_top", side: "jukebox_side", bottom: "jukebox_side" },
  bell: { top: "bell_top", side: "bell_side", bottom: "bell_bottom" },
  pointed_dripstone: {
    top: "pointed_dripstone_up_middle",
    side: "pointed_dripstone_up_middle",
    bottom: "pointed_dripstone_up_middle",
  },
  anvil: { top: "anvil_top", side: "anvil", bottom: "anvil" },
  chipped_anvil: { top: "chipped_anvil_top", side: "anvil", bottom: "anvil" },
  damaged_anvil: { top: "damaged_anvil_top", side: "anvil", bottom: "anvil" },
  enchanting_table: {
    top: "enchanting_table_top",
    side: "enchanting_table_side",
    bottom: "enchanting_table_bottom",
  },
  lectern: { top: "lectern_top", side: "lectern_sides", bottom: "oak_planks" },
  scaffolding: { top: "scaffolding_top", side: "scaffolding_side", bottom: "scaffolding_bottom" },
  glass_pane: { top: "glass_pane_top", side: "glass", bottom: "glass_pane_top" },
  sea_lantern: { top: "sea_lantern", side: "sea_lantern", bottom: "sea_lantern" },
  prismarine: { top: "prismarine", side: "prismarine", bottom: "prismarine" },
  oak_leaves: {
    top: "oak_leaves",
    side: "oak_leaves",
    bottom: "oak_leaves",
    topTint: [0.42, 0.68, 0.25],
    sideTint: [0.42, 0.68, 0.25],
    bottomTint: [0.42, 0.68, 0.25],
  },
  spruce_leaves: {
    top: "spruce_leaves",
    side: "spruce_leaves",
    bottom: "spruce_leaves",
    topTint: [0.34, 0.54, 0.34],
    sideTint: [0.34, 0.54, 0.34],
    bottomTint: [0.34, 0.54, 0.34],
  },
  birch_leaves: {
    top: "birch_leaves",
    side: "birch_leaves",
    bottom: "birch_leaves",
    topTint: [0.5, 0.69, 0.34],
    sideTint: [0.5, 0.69, 0.34],
    bottomTint: [0.5, 0.69, 0.34],
  },
  jungle_leaves: {
    top: "jungle_leaves",
    side: "jungle_leaves",
    bottom: "jungle_leaves",
    topTint: [0.35, 0.66, 0.2],
    sideTint: [0.35, 0.66, 0.2],
    bottomTint: [0.35, 0.66, 0.2],
  },
  acacia_leaves: {
    top: "acacia_leaves",
    side: "acacia_leaves",
    bottom: "acacia_leaves",
    topTint: [0.54, 0.68, 0.24],
    sideTint: [0.54, 0.68, 0.24],
    bottomTint: [0.54, 0.68, 0.24],
  },
  dark_oak_leaves: {
    top: "dark_oak_leaves",
    side: "dark_oak_leaves",
    bottom: "dark_oak_leaves",
    topTint: [0.34, 0.56, 0.2],
    sideTint: [0.34, 0.56, 0.2],
    bottomTint: [0.34, 0.56, 0.2],
  },
  mangrove_leaves: {
    top: "mangrove_leaves",
    side: "mangrove_leaves",
    bottom: "mangrove_leaves",
    topTint: [0.46, 0.66, 0.24],
    sideTint: [0.46, 0.66, 0.24],
    bottomTint: [0.46, 0.66, 0.24],
  },
};

const WOOD_SPECIES = new Set([
  "oak",
  "spruce",
  "birch",
  "jungle",
  "acacia",
  "dark_oak",
  "mangrove",
  "cherry",
  "bamboo",
  "crimson",
  "warped",
  "pale_oak",
]);

const DERIVED_SUFFIXES: readonly string[] = [
  "_stairs",
  "_slab",
  "_fence_gate",
  "_fence",
  "_wall",
  "_pressure_plate",
  "_button",
  "_wall_hanging_sign",
  "_hanging_sign",
  "_wall_sign",
  "_sign",
];

const PLURAL_STEMS: Readonly<Record<string, string>> = {
  brick: "bricks",
  stone_brick: "stone_bricks",
  mossy_stone_brick: "mossy_stone_bricks",
  deepslate_brick: "deepslate_bricks",
  deepslate_tile: "deepslate_tiles",
  tuff_brick: "tuff_bricks",
  resin_brick: "resin_bricks",
  mud_brick: "mud_bricks",
  nether_brick: "nether_bricks",
  red_nether_brick: "red_nether_bricks",
  polished_blackstone_brick: "polished_blackstone_bricks",
  prismarine_brick: "prismarine_bricks",
  end_stone_brick: "end_stone_bricks",
  quartz: "quartz_block_side",
  smooth_quartz: "quartz_block_bottom",
  sandstone: "sandstone",
  smooth_sandstone: "sandstone_top",
  red_sandstone: "red_sandstone",
  smooth_red_sandstone: "red_sandstone_top",
};

const specCache = new Map<string, BlockTextureSpec>();

export function resolveBlockTextureSpec(rawType: string): BlockTextureSpec {
  const rawId = rawType.replace(/^minecraft:/, "").toLowerCase();
  const id = rawId.startsWith("waxed_") ? rawId.slice(6) : rawId;
  const cached = specCache.get(id);
  if (cached) return cached;

  let spec = SPECIAL_BLOCKS[id];
  if (!spec) {
    if (id.startsWith("potted_")) {
      spec = { top: "flower_pot", side: "flower_pot", bottom: "flower_pot" };
    } else if (id.endsWith("_wall_torch")) {
      const torch = id.replace("_wall_torch", "_torch");
      spec = { top: torch, side: torch, bottom: torch };
    } else if (id === "wall_torch") {
      spec = { top: "torch", side: "torch", bottom: "torch" };
    } else if (
      id.endsWith("_log") ||
      id.endsWith("_stem") ||
      id === "bamboo_block" ||
      id === "stripped_bamboo_block"
    ) {
      spec = { top: `${id}_top`, side: id, bottom: `${id}_top` };
    } else if (id.endsWith("_hyphae")) {
      const stemId = id.slice(0, -7) + "_stem";
      spec = { top: stemId, side: stemId, bottom: stemId };
    } else if (id.endsWith("_wood")) {
      const logId = id.slice(0, -5) + "_log";
      spec = { top: logId, side: logId, bottom: logId };
    } else if (id.endsWith("_stained_glass_pane")) {
      const base = id.slice(0, -5);
      spec = { top: `${id}_top`, side: base, bottom: `${id}_top` };
    } else if (id.endsWith("_carpet") && id !== "moss_carpet" && id !== "pale_moss_carpet") {
      const wool = `${id.slice(0, -7)}_wool`;
      spec = { top: wool, side: wool, bottom: wool };
    } else if (id === "moss_carpet") {
      spec = { top: "moss_block", side: "moss_block", bottom: "moss_block" };
    } else if (id.endsWith("_bed")) {
      const wool = `${id.slice(0, -4)}_wool`;
      spec = { top: wool, side: wool, bottom: wool };
    } else if (id.endsWith("_wall_banner") || id.endsWith("_banner")) {
      const color = id.replace(/_wall_banner$|_banner$/, "");
      const wool = `${color}_wool`;
      spec = { top: wool, side: wool, bottom: wool };
    } else if (id.endsWith("_door")) {
      spec = { top: `${id}_top`, side: `${id}_top`, bottom: `${id}_bottom` };
    } else {
      let base = id;
      for (const suffix of DERIVED_SUFFIXES) {
        if (!id.endsWith(suffix)) continue;
        const stem = id.slice(0, -suffix.length);
        if (WOOD_SPECIES.has(stem)) {
          base = `${stem}_planks`;
        } else if (PLURAL_STEMS[stem]) {
          base = PLURAL_STEMS[stem]!;
        } else {
          base = stem;
        }
        break;
      }
      spec = SPECIAL_BLOCKS[base] ?? { top: base, side: base, bottom: base };
    }
  }

  specCache.set(id, spec);
  return spec;
}

export function getFaceTint(
  spec: BlockTextureSpec,
  face: "top" | "side" | "bottom",
): readonly [number, number, number] {
  if (face === "top") return spec.topTint ?? WHITE;
  if (face === "bottom") return spec.bottomTint ?? WHITE;
  return spec.sideTint ?? WHITE;
}

const TILE_SIZE = 16;
const MAX_ATLAS_LAYERS = 512;

/**
 * Manages a WebGL2 TEXTURE_2D_ARRAY of 16x16 vanilla Minecraft block textures.
 * Layer 0 is reserved as a pure white fallback tile so unloaded or unknown textures
 * gracefully fall back to per-block tint colors without black/missing blocks.
 */
export class BlockTextureAtlas {
  readonly texture: WebGLTexture | null;
  private readonly gl: WebGL2RenderingContext;
  private readonly layers = new Map<string, number>();
  private readonly pending = new Set<string>();
  private readonly failed = new Set<string>();
  private readonly scratchCanvas: HTMLCanvasElement;
  private readonly scratchCtx: CanvasRenderingContext2D | null;
  private nextLayer = 1;
  private disposed = false;
  private readonly onTextureLoaded: () => void;

  constructor(gl: WebGL2RenderingContext, onTextureLoaded: () => void) {
    this.gl = gl;
    this.onTextureLoaded = onTextureLoaded;
    this.scratchCanvas = document.createElement("canvas");
    this.scratchCanvas.width = TILE_SIZE;
    this.scratchCanvas.height = TILE_SIZE;
    this.scratchCtx = this.scratchCanvas.getContext("2d", { willReadFrequently: true });

    const tex = gl.createTexture();
    this.texture = tex;
    if (!tex) return;

    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, TILE_SIZE, TILE_SIZE, MAX_ATLAS_LAYERS);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    // Layer 0: solid white fallback
    const white = new Uint8Array(TILE_SIZE * TILE_SIZE * 4);
    white.fill(255);
    gl.texSubImage3D(
      gl.TEXTURE_2D_ARRAY,
      0,
      0,
      0,
      0,
      TILE_SIZE,
      TILE_SIZE,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      white,
    );
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
  }

  /** Returns the loaded atlas layer index (> 0) if ready, or 0 while loading / if unavailable. */
  getLayer(textureName: string): number {
    const existing = this.layers.get(textureName);
    if (existing !== undefined) return existing;
    if (!this.pending.has(textureName) && !this.failed.has(textureName)) {
      this.requestLoad(textureName);
    }
    return 0;
  }

  private requestLoad(textureName: string): void {
    if (this.disposed || this.nextLayer >= MAX_ATLAS_LAYERS) return;
    this.pending.add(textureName);

    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      this.pending.delete(textureName);
      if (this.disposed || this.gl.isContextLost() || !this.texture || !this.scratchCtx) return;
      if (this.layers.has(textureName) || this.nextLayer >= MAX_ATLAS_LAYERS) return;

      const ctx = this.scratchCtx;
      ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
      // For animated vertical strip textures (e.g. water_still, lava_still, prismarine),
      // crop the top square frame (img.width x img.width) into 16x16.
      const srcSize = Math.min(img.naturalWidth || TILE_SIZE, img.naturalHeight || TILE_SIZE);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, srcSize, srcSize, 0, 0, TILE_SIZE, TILE_SIZE);
      const pixels = ctx.getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;

      const layer = this.nextLayer++;
      this.gl.bindTexture(this.gl.TEXTURE_2D_ARRAY, this.texture);
      this.gl.texSubImage3D(
        this.gl.TEXTURE_2D_ARRAY,
        0,
        0,
        0,
        layer,
        TILE_SIZE,
        TILE_SIZE,
        1,
        this.gl.RGBA,
        this.gl.UNSIGNED_BYTE,
        pixels,
      );
      this.gl.bindTexture(this.gl.TEXTURE_2D_ARRAY, null);
      this.layers.set(textureName, layer);
      this.onTextureLoaded();
    };
    img.onerror = () => {
      this.pending.delete(textureName);
      this.failed.add(textureName);
    };
    img.src = `./textures/block/${textureName}.png`;
  }

  dispose(): void {
    this.disposed = true;
    if (this.texture && !this.gl.isContextLost()) {
      this.gl.deleteTexture(this.texture);
    }
  }
}
