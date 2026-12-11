import type { MaterialCategory } from "../../../shared/voxel.ts";

export const MATERIAL_CATEGORIES: readonly MaterialCategory[] = [
  {
    id: "basic_structure",
    name: "Basic Structure",
    description: "Essential blocks for foundations, walls, roofs, and frames.",
    keywords: ["stone", "bricks", "log", "planks", "andesite", "diorite", "deepslate", "stairs", "slab", "quartz"],
  },
  {
    id: "wood_timber",
    name: "Wood & Timber",
    description: "Logs, planks, fences, doors, trapdoors, and timber accents.",
    keywords: ["oak", "spruce", "birch", "jungle", "acacia", "dark_oak", "mangrove", "cherry", "bamboo", "crimson", "warped"],
  },
  {
    id: "organic_colors",
    name: "Organic & Soft Palette",
    description: "Terracotta, wool, concrete, sandstone, and clay for facades and figures.",
    keywords: ["terracotta", "wool", "concrete", "sandstone", "sand", "clay", "mud"],
  },
  {
    id: "nature_environment",
    name: "Nature & Landscaping",
    description: "Blocks for trees, gardens, terrain, and water features.",
    keywords: ["leaves", "grass", "water", "dirt", "moss", "gravel", "ice", "snow", "flower", "vine", "azalea"],
  },
  {
    id: "decorative_detail",
    name: "Details, Glass & Lighting",
    description: "Windows, lighting fixtures, metals, and interior accents.",
    keywords: ["glass", "glowstone", "lantern", "sea_lantern", "shroomlight", "iron", "gold", "copper", "bookshelf", "torch", "chain"],
  },
  {
    id: "vibrant_palette",
    name: "Vibrant Colors",
    description: "Colored wool, concrete, terracotta, and stained glass.",
    keywords: ["red", "blue", "green", "yellow", "cyan", "magenta", "orange", "purple", "black", "white", "pink", "lime", "light_blue"],
  },
];

const COLORS = [
  "white",
  "orange",
  "magenta",
  "light_blue",
  "yellow",
  "lime",
  "pink",
  "gray",
  "light_gray",
  "cyan",
  "purple",
  "blue",
  "brown",
  "green",
  "red",
  "black",
] as const;

const WOOD_TYPES = [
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
] as const;

const BASE_BLOCKS: readonly string[] = [
  // Air & fluids
  "air",
  "water",
  "lava",

  // Stone & masonry
  "stone",
  "stone_stairs",
  "stone_slab",
  "smooth_stone",
  "smooth_stone_slab",
  "cobblestone",
  "cobblestone_stairs",
  "cobblestone_slab",
  "cobblestone_wall",
  "mossy_cobblestone",
  "mossy_cobblestone_stairs",
  "mossy_cobblestone_slab",
  "mossy_cobblestone_wall",
  "stone_bricks",
  "stone_brick_stairs",
  "stone_brick_slab",
  "stone_brick_wall",
  "mossy_stone_bricks",
  "mossy_stone_brick_stairs",
  "mossy_stone_brick_slab",
  "mossy_stone_brick_wall",
  "cracked_stone_bricks",
  "chiseled_stone_bricks",
  "granite",
  "granite_stairs",
  "granite_slab",
  "granite_wall",
  "polished_granite",
  "polished_granite_stairs",
  "polished_granite_slab",
  "diorite",
  "diorite_stairs",
  "diorite_slab",
  "diorite_wall",
  "polished_diorite",
  "polished_diorite_stairs",
  "polished_diorite_slab",
  "andesite",
  "andesite_stairs",
  "andesite_slab",
  "andesite_wall",
  "polished_andesite",
  "polished_andesite_stairs",
  "polished_andesite_slab",
  "deepslate",
  "cobbled_deepslate",
  "cobbled_deepslate_stairs",
  "cobbled_deepslate_slab",
  "cobbled_deepslate_wall",
  "polished_deepslate",
  "polished_deepslate_stairs",
  "polished_deepslate_slab",
  "polished_deepslate_wall",
  "deepslate_bricks",
  "deepslate_brick_stairs",
  "deepslate_brick_slab",
  "deepslate_brick_wall",
  "cracked_deepslate_bricks",
  "deepslate_tiles",
  "deepslate_tile_stairs",
  "deepslate_tile_slab",
  "deepslate_tile_wall",
  "cracked_deepslate_tiles",
  "chiseled_deepslate",
  "tuff",
  "polished_tuff",
  "tuff_bricks",
  "chiseled_tuff",
  "calcite",
  "dripstone_block",
  "blackstone",
  "blackstone_stairs",
  "blackstone_slab",
  "blackstone_wall",
  "polished_blackstone",
  "polished_blackstone_stairs",
  "polished_blackstone_slab",
  "polished_blackstone_wall",
  "polished_blackstone_bricks",
  "polished_blackstone_brick_stairs",
  "polished_blackstone_brick_slab",
  "polished_blackstone_brick_wall",
  "cracked_polished_blackstone_bricks",
  "chiseled_polished_blackstone",
  "gilded_blackstone",
  "basalt",
  "polished_basalt",
  "smooth_basalt",
  "obsidian",
  "crying_obsidian",
  "bedrock",

  // Bricks, mud, quartz, sandstone, prismarine, nether, end
  "bricks",
  "brick_stairs",
  "brick_slab",
  "brick_wall",
  "packed_mud",
  "mud_bricks",
  "mud_brick_stairs",
  "mud_brick_slab",
  "mud_brick_wall",
  "quartz_block",
  "quartz_stairs",
  "quartz_slab",
  "quartz_pillar",
  "quartz_bricks",
  "chiseled_quartz_block",
  "smooth_quartz",
  "smooth_quartz_stairs",
  "smooth_quartz_slab",
  "sandstone",
  "sandstone_stairs",
  "sandstone_slab",
  "sandstone_wall",
  "chiseled_sandstone",
  "cut_sandstone",
  "cut_sandstone_slab",
  "smooth_sandstone",
  "smooth_sandstone_stairs",
  "smooth_sandstone_slab",
  "red_sandstone",
  "red_sandstone_stairs",
  "red_sandstone_slab",
  "red_sandstone_wall",
  "chiseled_red_sandstone",
  "cut_red_sandstone",
  "cut_red_sandstone_slab",
  "smooth_red_sandstone",
  "smooth_red_sandstone_stairs",
  "smooth_red_sandstone_slab",
  "prismarine",
  "prismarine_stairs",
  "prismarine_slab",
  "prismarine_wall",
  "prismarine_bricks",
  "prismarine_brick_stairs",
  "prismarine_brick_slab",
  "dark_prismarine",
  "dark_prismarine_stairs",
  "dark_prismarine_slab",
  "netherrack",
  "nether_bricks",
  "nether_brick_stairs",
  "nether_brick_slab",
  "nether_brick_wall",
  "nether_brick_fence",
  "red_nether_bricks",
  "red_nether_brick_stairs",
  "red_nether_brick_slab",
  "red_nether_brick_wall",
  "chiseled_nether_bricks",
  "cracked_nether_bricks",
  "end_stone",
  "end_stone_bricks",
  "end_stone_brick_stairs",
  "end_stone_brick_slab",
  "end_stone_brick_wall",
  "purpur_block",
  "purpur_pillar",
  "purpur_stairs",
  "purpur_slab",

  // Nature & terrain
  "grass_block",
  "dirt",
  "coarse_dirt",
  "rooted_dirt",
  "podzol",
  "mycelium",
  "dirt_path",
  "farmland",
  "mud",
  "clay",
  "gravel",
  "sand",
  "red_sand",
  "soul_sand",
  "soul_soil",
  "moss_block",
  "moss_carpet",
  "snow_block",
  "snow",
  "ice",
  "packed_ice",
  "blue_ice",
  "hay_block",
  "melon",
  "pumpkin",
  "carved_pumpkin",
  "jack_o_lantern",
  "cactus",
  "azalea_leaves",
  "flowering_azalea_leaves",
  "vine",
  "glow_lichen",
  "lily_pad",
  "short_grass",
  "tall_grass",
  "fern",
  "dandelion",
  "poppy",
  "blue_orchid",
  "allium",
  "azure_bluet",
  "red_tulip",
  "orange_tulip",
  "white_tulip",
  "pink_tulip",
  "oxeye_daisy",
  "cornflower",
  "lily_of_the_valley",
  "sunflower",
  "rose_bush",
  "peony",
  "lilac",

  // Metals, gems & ores
  "iron_block",
  "gold_block",
  "diamond_block",
  "emerald_block",
  "lapis_block",
  "redstone_block",
  "coal_block",
  "netherite_block",
  "amethyst_block",
  "copper_block",
  "exposed_copper",
  "weathered_copper",
  "oxidized_copper",
  "cut_copper",
  "cut_copper_stairs",
  "cut_copper_slab",
  "exposed_cut_copper",
  "weathered_cut_copper",
  "oxidized_cut_copper",
  "iron_bars",
  "iron_door",
  "iron_trapdoor",
  "chain",
  "anvil",

  // Glass & lighting
  "glass",
  "glass_pane",
  "tinted_glass",
  "glowstone",
  "sea_lantern",
  "shroomlight",
  "lantern",
  "soul_lantern",
  "torch",
  "soul_torch",
  "redstone_lamp",
  "end_rod",
  "ochre_froglight",
  "verdant_froglight",
  "pearlescent_froglight",
  "beacon",
  "campfire",
  "soul_campfire",
  "candle",

  // Interiors, utility & redstone
  "bookshelf",
  "chiseled_bookshelf",
  "crafting_table",
  "furnace",
  "blast_furnace",
  "smoker",
  "chest",
  "barrel",
  "ender_chest",
  "enchanting_table",
  "brewing_stand",
  "cauldron",
  "loom",
  "cartography_table",
  "smithing_table",
  "fletching_table",
  "grindstone",
  "stonecutter",
  "lectern",
  "bell",
  "flower_pot",
  "ladder",
  "scaffolding",
  "rail",
  "powered_rail",
  "detector_rail",
  "activator_rail",
  "lever",
  "stone_button",
  "stone_pressure_plate",
  "redstone_wire",
  "redstone_torch",
  "piston",
  "sticky_piston",
  "observer",
  "hopper",
  "dispenser",
  "dropper",
  "tnt",
  "terracotta",
  "bone_block",
  "slime_block",
  "honey_block",
  "sponge",
  "wet_sponge",
  "cobweb",
  "white_bed",
  "red_bed",
  "blue_bed",
];

function buildDefaultMaterialIds(): string[] {
  const ids = new Set<string>();
  for (const id of BASE_BLOCKS) ids.add(`minecraft:${id}`);

  for (const color of COLORS) {
    ids.add(`minecraft:${color}_wool`);
    ids.add(`minecraft:${color}_carpet`);
    ids.add(`minecraft:${color}_concrete`);
    ids.add(`minecraft:${color}_concrete_powder`);
    ids.add(`minecraft:${color}_terracotta`);
    ids.add(`minecraft:${color}_glazed_terracotta`);
    ids.add(`minecraft:${color}_stained_glass`);
    ids.add(`minecraft:${color}_stained_glass_pane`);
    ids.add(`minecraft:${color}_bed`);
    ids.add(`minecraft:${color}_candle`);
    ids.add(`minecraft:${color}_banner`);
  }

  for (const wood of WOOD_TYPES) {
    ids.add(`minecraft:${wood}_planks`);
    ids.add(`minecraft:${wood}_stairs`);
    ids.add(`minecraft:${wood}_slab`);
    ids.add(`minecraft:${wood}_fence`);
    ids.add(`minecraft:${wood}_fence_gate`);
    ids.add(`minecraft:${wood}_door`);
    ids.add(`minecraft:${wood}_trapdoor`);
    ids.add(`minecraft:${wood}_button`);
    ids.add(`minecraft:${wood}_pressure_plate`);
    ids.add(`minecraft:${wood}_sign`);

    if (wood === "bamboo") {
      ids.add("minecraft:bamboo_block");
      ids.add("minecraft:stripped_bamboo_block");
      ids.add("minecraft:bamboo_mosaic");
      ids.add("minecraft:bamboo_mosaic_stairs");
      ids.add("minecraft:bamboo_mosaic_slab");
    } else if (wood === "crimson" || wood === "warped") {
      ids.add(`minecraft:${wood}_stem`);
      ids.add(`minecraft:stripped_${wood}_stem`);
      ids.add(`minecraft:${wood}_hyphae`);
      ids.add(`minecraft:stripped_${wood}_hyphae`);
      ids.add(`minecraft:${wood}_nylium`);
    } else {
      ids.add(`minecraft:${wood}_log`);
      ids.add(`minecraft:stripped_${wood}_log`);
      ids.add(`minecraft:${wood}_wood`);
      ids.add(`minecraft:stripped_${wood}_wood`);
      ids.add(`minecraft:${wood}_leaves`);
      ids.add(`minecraft:${wood}_sapling`);
    }
  }

  return Array.from(ids).sort();
}

export const DEFAULT_MATERIAL_IDS: readonly string[] = buildDefaultMaterialIds();

/**
 * Validated Minecraft block material registry with exact matching and helpful suggestions.
 */
export class MaterialRegistry {
  private readonly validIds: Set<string>;
  private readonly idList: readonly string[];

  constructor(materialIds: readonly string[] = DEFAULT_MATERIAL_IDS) {
    const normalized = new Set<string>();
    for (const id of materialIds) {
      const norm = MaterialRegistry.normalize(id);
      if (norm) normalized.add(norm);
    }
    this.validIds = normalized;
    this.idList = Array.from(normalized).sort();
  }

  static normalize(id: string): string {
    const trimmed = id.trim().toLowerCase();
    if (!trimmed) return "";
    return trimmed.includes(":") ? trimmed : `minecraft:${trimmed}`;
  }

  isValid(id: string): boolean {
    const normalized = MaterialRegistry.normalize(id);
    return normalized.length > 0 && this.validIds.has(normalized);
  }

  search(query: string, limit = 25): string[] {
    const q = query.trim().toLowerCase().replace(/\s+/g, "_");
    if (!q) return this.idList.slice(0, limit);
    const exactPrefix: string[] = [];
    const contains: string[] = [];
    for (const id of this.idList) {
      const bare = id.startsWith("minecraft:") ? id.slice("minecraft:".length) : id;
      if (bare === q || id === q) {
        exactPrefix.unshift(id);
      } else if (bare.startsWith(q)) {
        exactPrefix.push(id);
      } else if (bare.includes(q)) {
        contains.push(id);
      }
    }
    return [...exactPrefix, ...contains].slice(0, limit);
  }

  suggestSimilar(id: string, limit = 5): string[] {
    const normalized = MaterialRegistry.normalize(id);
    const bare = normalized.startsWith("minecraft:")
      ? normalized.slice("minecraft:".length)
      : normalized;
    const tokens = bare.split("_").filter((token) => token.length >= 2);
    if (tokens.length === 0) return this.search(bare, limit);

    const scored: Array<{ id: string; score: number }> = [];
    for (const candidate of this.idList) {
      const candidateBare = candidate.startsWith("minecraft:")
        ? candidate.slice("minecraft:".length)
        : candidate;
      let score = 0;
      for (const token of tokens) {
        if (candidateBare.includes(token)) score += token.length;
      }
      if (score > 0) scored.push({ id: candidate, score });
    }
    scored.sort((a, b) => b.score - a.score || a.id.length - b.id.length);
    return scored.slice(0, limit).map((item) => item.id);
  }

  listCategories(): readonly MaterialCategory[] {
    return MATERIAL_CATEGORIES;
  }

  getByCategory(categoryId: string, perKeywordLimit = 10): {
    category: MaterialCategory;
    materials: Record<string, string[]>;
  } | null {
    const category = MATERIAL_CATEGORIES.find((item) => item.id === categoryId);
    if (!category) return null;
    const materials: Record<string, string[]> = {};
    for (const keyword of category.keywords) {
      materials[keyword] = this.search(keyword, perKeywordLimit);
    }
    return { category, materials };
  }

  getAll(): readonly string[] {
    return this.idList;
  }

  get size(): number {
    return this.validIds.size;
  }
}

export const defaultMaterialRegistry = new MaterialRegistry();
