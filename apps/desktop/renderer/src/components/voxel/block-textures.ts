export interface BlockTextureSpec {
  readonly top: string;
  readonly side: string;
  readonly bottom: string;
  readonly topTint?: readonly [number, number, number];
  readonly sideTint?: readonly [number, number, number];
  readonly bottomTint?: readonly [number, number, number];
}

const WHITE: readonly [number, number, number] = [1, 1, 1];
const FOLIAGE_GREEN: readonly [number, number, number] = [0.48, 0.74, 0.30];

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
  farmland: { top: "farmland", side: "dirt", bottom: "dirt" },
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

  // Interior furniture, workstations & containers
  bookshelf: { top: "oak_planks", side: "bookshelf", bottom: "oak_planks" },
  crafting_table: { top: "crafting_table_top", side: "crafting_table_front", bottom: "oak_planks" },
  furnace: { top: "furnace_top", side: "furnace_front", bottom: "furnace_top" },
  blast_furnace: {
    top: "blast_furnace_top",
    side: "blast_furnace_front",
    bottom: "blast_furnace_top",
  },
  smoker: { top: "smoker_top", side: "smoker_front", bottom: "smoker_bottom" },
  barrel: { top: "barrel_top", side: "barrel_side", bottom: "barrel_bottom" },
  hay_block: { top: "hay_block_top", side: "hay_block_side", bottom: "hay_block_top" },
  chest: {
    top: "oak_planks",
    side: "oak_planks",
    bottom: "oak_planks",
    topTint: [0.92, 0.78, 0.50],
    sideTint: [0.88, 0.72, 0.42],
    bottomTint: [0.80, 0.65, 0.38],
  },
  trapped_chest: {
    top: "oak_planks",
    side: "oak_planks",
    bottom: "oak_planks",
    topTint: [0.92, 0.74, 0.48],
    sideTint: [0.88, 0.68, 0.40],
    bottomTint: [0.80, 0.62, 0.36],
  },
  ender_chest: {
    top: "obsidian",
    side: "obsidian",
    bottom: "obsidian",
    topTint: [0.36, 0.66, 0.66],
    sideTint: [0.30, 0.56, 0.58],
    bottomTint: [0.24, 0.45, 0.48],
  },
  loom: { top: "loom_top", side: "loom_front", bottom: "loom_bottom" },
  cartography_table: {
    top: "cartography_table_top",
    side: "cartography_table_side1",
    bottom: "dark_oak_planks",
  },
  fletching_table: {
    top: "fletching_table_top",
    side: "fletching_table_front",
    bottom: "birch_planks",
  },
  smithing_table: {
    top: "smithing_table_top",
    side: "smithing_table_front",
    bottom: "smithing_table_bottom",
  },
  dispenser: { top: "furnace_top", side: "dispenser_front", bottom: "furnace_top" },
  dropper: { top: "furnace_top", side: "dropper_front", bottom: "furnace_top" },
  observer: { top: "observer_top", side: "observer_front", bottom: "observer_top" },
  beehive: { top: "beehive_end", side: "beehive_front", bottom: "beehive_end" },
  bee_nest: { top: "bee_nest_top", side: "bee_nest_front", bottom: "bee_nest_bottom" },
  crafter: { top: "crafter_top", side: "crafter_north", bottom: "crafter_bottom" },
  tnt: { top: "tnt_top", side: "tnt_side", bottom: "tnt_bottom" },
  pumpkin: { top: "pumpkin_top", side: "pumpkin_side", bottom: "pumpkin_top" },
  carved_pumpkin: { top: "pumpkin_top", side: "carved_pumpkin", bottom: "pumpkin_top" },
  jack_o_lantern: { top: "pumpkin_top", side: "jack_o_lantern", bottom: "pumpkin_top" },
  melon: { top: "melon_top", side: "melon_side", bottom: "melon_top" },
  campfire: { top: "campfire_log_lit", side: "campfire_log_lit", bottom: "oak_log" },
  soul_campfire: { top: "soul_campfire_log_lit", side: "soul_campfire_log_lit", bottom: "oak_log" },
  campfire_fire: { top: "campfire_fire", side: "campfire_fire", bottom: "campfire_fire" },
  soul_campfire_fire: {
    top: "soul_campfire_fire",
    side: "soul_campfire_fire",
    bottom: "soul_campfire_fire",
  },
  lantern: { top: "lantern#top", side: "lantern#side", bottom: "lantern#top" },
  soul_lantern: { top: "soul_lantern#top", side: "soul_lantern#side", bottom: "soul_lantern#top" },
  copper_lantern: {
    top: "copper_lantern#top",
    side: "copper_lantern#side",
    bottom: "copper_lantern#top",
  },
  exposed_copper_lantern: {
    top: "exposed_copper_lantern#top",
    side: "exposed_copper_lantern#side",
    bottom: "exposed_copper_lantern#top",
  },
  weathered_copper_lantern: {
    top: "weathered_copper_lantern#top",
    side: "weathered_copper_lantern#side",
    bottom: "weathered_copper_lantern#top",
  },
  oxidized_copper_lantern: {
    top: "oxidized_copper_lantern#top",
    side: "oxidized_copper_lantern#side",
    bottom: "oxidized_copper_lantern#top",
  },
  chain: { top: "iron_chain#link", side: "iron_chain#link", bottom: "iron_chain#link" },
  iron_chain: { top: "iron_chain#link", side: "iron_chain#link", bottom: "iron_chain#link" },
  copper_chain: { top: "copper_chain#link", side: "copper_chain#link", bottom: "copper_chain#link" },
  exposed_copper_chain: {
    top: "exposed_copper_chain#link",
    side: "exposed_copper_chain#link",
    bottom: "exposed_copper_chain#link",
  },
  weathered_copper_chain: {
    top: "weathered_copper_chain#link",
    side: "weathered_copper_chain#link",
    bottom: "weathered_copper_chain#link",
  },
  oxidized_copper_chain: {
    top: "oxidized_copper_chain#link",
    side: "oxidized_copper_chain#link",
    bottom: "oxidized_copper_chain#link",
  },
  decorated_pot: { top: "terracotta", side: "terracotta", bottom: "terracotta" },
  cake: { top: "cake_top", side: "cake_side", bottom: "cake_bottom" },
  brewing_stand: { top: "brewing_stand", side: "brewing_stand", bottom: "brewing_stand_base" },
  daylight_detector: {
    top: "daylight_detector_top",
    side: "daylight_detector_side",
    bottom: "oak_planks",
  },
  grindstone: { top: "grindstone_round", side: "grindstone_side", bottom: "grindstone_round" },
  hopper: { top: "hopper_top", side: "hopper_outside", bottom: "hopper_inside" },
  repeater: { top: "repeater", side: "smooth_stone", bottom: "smooth_stone" },
  comparator: { top: "comparator", side: "smooth_stone", bottom: "smooth_stone" },
  redstone_wire: {
    top: "redstone_dust_line0",
    side: "redstone_dust_line0",
    bottom: "redstone_dust_line0",
    topTint: [0.85, 0.14, 0.10],
    sideTint: [0.85, 0.14, 0.10],
    bottomTint: [0.85, 0.14, 0.10],
  },
  beacon: { top: "beacon", side: "beacon", bottom: "obsidian" },
  conduit: { top: "conduit", side: "conduit", bottom: "conduit" },

  // Stone & architectural variants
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
  stonecutter: {
    top: "stonecutter_top",
    side: "stonecutter_side",
    bottom: "stonecutter_bottom",
  },
  cauldron: { top: "cauldron_top", side: "cauldron_side", bottom: "cauldron_bottom" },
  water_cauldron: { top: "cauldron_top", side: "cauldron_side", bottom: "cauldron_bottom" },
  lava_cauldron: { top: "cauldron_top", side: "cauldron_side", bottom: "cauldron_bottom" },
  powder_snow_cauldron: { top: "cauldron_top", side: "cauldron_side", bottom: "cauldron_bottom" },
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

  // Flora, foliage & interior plants
  azalea: { top: "azalea_top", side: "azalea_side", bottom: "azalea_plant" },
  flowering_azalea: {
    top: "flowering_azalea_top",
    side: "flowering_azalea_side",
    bottom: "flowering_azalea_plant",
  },
  bamboo: { top: "bamboo_stalk", side: "bamboo_stalk", bottom: "bamboo_stalk" },
  cactus: { top: "cactus_top", side: "cactus_side", bottom: "cactus_bottom" },
  fern: {
    top: "fern",
    side: "fern",
    bottom: "fern",
    topTint: FOLIAGE_GREEN,
    sideTint: FOLIAGE_GREEN,
    bottomTint: FOLIAGE_GREEN,
  },
  large_fern: {
    top: "large_fern_top",
    side: "large_fern_top",
    bottom: "large_fern_bottom",
    topTint: FOLIAGE_GREEN,
    sideTint: FOLIAGE_GREEN,
    bottomTint: FOLIAGE_GREEN,
  },
  short_grass: {
    top: "short_grass",
    side: "short_grass",
    bottom: "short_grass",
    topTint: FOLIAGE_GREEN,
    sideTint: FOLIAGE_GREEN,
    bottomTint: FOLIAGE_GREEN,
  },
  tall_grass: {
    top: "tall_grass_top",
    side: "tall_grass_top",
    bottom: "tall_grass_bottom",
    topTint: FOLIAGE_GREEN,
    sideTint: FOLIAGE_GREEN,
    bottomTint: FOLIAGE_GREEN,
  },
  vine: {
    top: "vine",
    side: "vine",
    bottom: "vine",
    topTint: FOLIAGE_GREEN,
    sideTint: FOLIAGE_GREEN,
    bottomTint: FOLIAGE_GREEN,
  },
  lily_pad: {
    top: "lily_pad",
    side: "lily_pad",
    bottom: "lily_pad",
    topTint: [0.36, 0.64, 0.24],
    sideTint: [0.36, 0.64, 0.24],
    bottomTint: [0.36, 0.64, 0.24],
  },
  sugar_cane: {
    top: "sugar_cane",
    side: "sugar_cane",
    bottom: "sugar_cane",
    topTint: [0.56, 0.80, 0.36],
    sideTint: [0.56, 0.80, 0.36],
    bottomTint: [0.56, 0.80, 0.36],
  },
  sunflower: { top: "sunflower_front", side: "sunflower_front", bottom: "sunflower_bottom" },
  lilac: { top: "lilac_top", side: "lilac_top", bottom: "lilac_bottom" },
  rose_bush: { top: "rose_bush_top", side: "rose_bush_top", bottom: "rose_bush_bottom" },
  peony: { top: "peony_top", side: "peony_top", bottom: "peony_bottom" },
  sweet_berry_bush: {
    top: "sweet_berry_bush_stage3",
    side: "sweet_berry_bush_stage3",
    bottom: "sweet_berry_bush_stage3",
  },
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
  "_shelf",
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

/** Maps a `potted_*` bare block ID to the inner plant block ID for dual-part rendering. */
export function resolvePottedPlantBlock(bare: string): string {
  const inner = bare.startsWith("potted_") ? bare.slice(7) : bare;
  if (inner === "azalea_bush") return "azalea_plant";
  if (inner === "flowering_azalea_bush") return "flowering_azalea_plant";
  if (inner === "bamboo") return "bamboo";
  if (inner === "cactus") return "cactus";
  return inner;
}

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
    } else if (id.endsWith("_candle_cake")) {
      spec = { top: "cake_top", side: "cake_side", bottom: "cake_bottom" };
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
    } else if (id.endsWith("_head") || id.endsWith("_skull")) {
      spec = { top: "bone_block_top", side: "bone_block_side", bottom: "bone_block_top" };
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

/** Normalized sub-rects `[x, y, w, h]` within a `srcSize x srcSize` tile for packed MC prop sheets. */
function getExplicitCropRect(
  fileBase: string,
  region: string | undefined,
): readonly [number, number, number, number] | null {
  if (region === "side") return [0, 4 / 32, 12 / 32, 14 / 32];
  if (region === "top") return [0, 18 / 32, 12 / 32, 12 / 32];
  if (region === "link") return [0, 0, 6 / 32, 1];
  if (fileBase === "bell_side") return [0, 0, 16 / 32, 18 / 32];
  if (fileBase === "bell_top" || fileBase === "bell_bottom") return [0, 0, 16 / 32, 16 / 32];
  if (fileBase === "grindstone_side") return [0, 0, 24 / 32, 24 / 32];
  if (fileBase === "end_rod") return [0, 0, 4 / 32, 26 / 32];
  return null;
}

/** Single-prop textures with transparent margins that should be tightly auto-cropped to their opaque bbox. */
function shouldAutoCropOpaque(fileBase: string): boolean {
  return (
    fileBase === "flower_pot" ||
    fileBase === "torch" ||
    fileBase === "soul_torch" ||
    fileBase === "redstone_torch" ||
    fileBase === "copper_torch" ||
    fileBase === "lever" ||
    fileBase === "candle" ||
    fileBase.endsWith("_candle") ||
    fileBase.endsWith("_candle_lit") ||
    fileBase === "cake_side" ||
    fileBase === "cake_top" ||
    fileBase === "cake_bottom" ||
    fileBase === "enchanting_table_side" ||
    fileBase === "stonecutter_side" ||
    fileBase === "azalea_side" ||
    fileBase === "flowering_azalea_side" ||
    fileBase === "lightning_rod" ||
    fileBase.endsWith("_lightning_rod")
  );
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
  private readonly cropCanvas: HTMLCanvasElement;
  private readonly cropCtx: CanvasRenderingContext2D | null;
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

    this.cropCanvas = document.createElement("canvas");
    this.cropCanvas.width = 32;
    this.cropCanvas.height = 32;
    this.cropCtx = this.cropCanvas.getContext("2d", { willReadFrequently: true });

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

    const hashIdx = textureName.indexOf("#");
    const fileBase = hashIdx >= 0 ? textureName.slice(0, hashIdx) : textureName;
    const region = hashIdx >= 0 ? textureName.slice(hashIdx + 1) : undefined;

    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      this.pending.delete(textureName);
      if (this.disposed || this.gl.isContextLost() || !this.texture || !this.scratchCtx) return;
      if (this.layers.has(textureName) || this.nextLayer >= MAX_ATLAS_LAYERS) return;

      const ctx = this.scratchCtx;
      ctx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
      ctx.imageSmoothingEnabled = false;

      // For animated vertical strip textures (e.g. water_still, lava_still, lantern, campfire_fire),
      // restrict to the top square frame (srcSize x srcSize).
      const srcSize = Math.min(img.naturalWidth || TILE_SIZE, img.naturalHeight || TILE_SIZE);
      const explicitCrop = getExplicitCropRect(fileBase, region);

      if (explicitCrop) {
        const [rx, ry, rw, rh] = explicitCrop;
        ctx.drawImage(
          img,
          Math.floor(rx * srcSize),
          Math.floor(ry * srcSize),
          Math.max(1, Math.round(rw * srcSize)),
          Math.max(1, Math.round(rh * srcSize)),
          0,
          0,
          TILE_SIZE,
          TILE_SIZE,
        );
      } else if (shouldAutoCropOpaque(fileBase) && this.cropCtx) {
        if (this.cropCanvas.width !== srcSize || this.cropCanvas.height !== srcSize) {
          this.cropCanvas.width = srcSize;
          this.cropCanvas.height = srcSize;
        }
        this.cropCtx.clearRect(0, 0, srcSize, srcSize);
        this.cropCtx.imageSmoothingEnabled = false;
        this.cropCtx.drawImage(img, 0, 0, srcSize, srcSize, 0, 0, srcSize, srcSize);
        const raw = this.cropCtx.getImageData(0, 0, srcSize, srcSize).data;

        let minX = srcSize;
        let minY = srcSize;
        let maxX = -1;
        let maxY = -1;
        for (let py = 0; py < srcSize; py++) {
          for (let px = 0; px < srcSize; px++) {
            const a = raw[(py * srcSize + px) * 4 + 3]!;
            if (a >= 25) {
              if (px < minX) minX = px;
              if (px > maxX) maxX = px;
              if (py < minY) minY = py;
              if (py > maxY) maxY = py;
            }
          }
        }
        if (maxX >= minX && maxY >= minY) {
          ctx.drawImage(
            this.cropCanvas,
            minX,
            minY,
            maxX - minX + 1,
            maxY - minY + 1,
            0,
            0,
            TILE_SIZE,
            TILE_SIZE,
          );
        } else {
          ctx.drawImage(img, 0, 0, srcSize, srcSize, 0, 0, TILE_SIZE, TILE_SIZE);
        }
      } else {
        ctx.drawImage(img, 0, 0, srcSize, srcSize, 0, 0, TILE_SIZE, TILE_SIZE);
      }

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
    img.src = `./textures/block/${fileBase}.png`;
  }

  dispose(): void {
    this.disposed = true;
    if (this.texture && !this.gl.isContextLost()) {
      this.gl.deleteTexture(this.texture);
    }
  }
}
