export interface BlockMaterialVisual {
  readonly rgb: readonly [number, number, number];
  readonly alpha: number;
  readonly emissive: boolean;
}

const EXACT_HEX: Readonly<Record<string, string>> = {
  // Stone & masonry
  stone: "#7d7d7d",
  smooth_stone: "#9f9f9f",
  smooth_stone_slab: "#a6a6a6",
  cobblestone: "#7a7a7a",
  mossy_cobblestone: "#687a62",
  stone_bricks: "#7a7a7a",
  mossy_stone_bricks: "#6e7a69",
  cracked_stone_bricks: "#737373",
  chiseled_stone_bricks: "#787878",
  andesite: "#888888",
  polished_andesite: "#8f9290",
  diorite: "#bcbcbc",
  polished_diorite: "#c4c4c6",
  granite: "#966b59",
  polished_granite: "#9d6e5c",
  deepslate: "#515156",
  cobbled_deepslate: "#4d4d52",
  polished_deepslate: "#48484d",
  deepslate_bricks: "#46464b",
  deepslate_tiles: "#38383d",
  blackstone: "#2c282e",
  polished_blackstone: "#353139",
  polished_blackstone_bricks: "#302c34",
  bricks: "#965a48",
  mud_bricks: "#89674f",
  nether_bricks: "#2d171b",
  red_nether_bricks: "#460b0f",
  sandstone: "#dfd4a9",
  smooth_sandstone: "#e2d8ae",
  cut_sandstone: "#dfd5ab",
  chiseled_sandstone: "#dcd1a5",
  red_sandstone: "#b56224",
  quartz_block: "#ece7df",
  smooth_quartz: "#eeeae2",
  quartz_pillar: "#eae5dd",
  chiseled_quartz_block: "#e8e3db",
  prismarine: "#639c97",
  prismarine_bricks: "#63ab9e",
  dark_prismarine: "#345b4f",
  end_stone: "#dbde9e",
  end_stone_bricks: "#dce0a2",
  obsidian: "#14121d",
  crying_obsidian: "#26163c",
  calcite: "#dfe0dc",
  tuff: "#6c6d66",
  dripstone_block: "#866b5c",

  // Wood — planks, logs, stripped logs
  oak_planks: "#a2824e",
  oak_log: "#6d5533",
  stripped_oak_log: "#b19056",
  spruce_planks: "#725430",
  spruce_log: "#3b2511",
  stripped_spruce_log: "#735934",
  birch_planks: "#c4b47c",
  birch_log: "#d6d4ce",
  stripped_birch_log: "#c4b076",
  jungle_planks: "#a07350",
  jungle_log: "#55441a",
  stripped_jungle_log: "#ab8454",
  acacia_planks: "#a85a32",
  acacia_log: "#676157",
  stripped_acacia_log: "#ae5c3b",
  dark_oak_planks: "#422b14",
  dark_oak_log: "#3c2e1a",
  stripped_dark_oak_log: "#4c3923",
  mangrove_planks: "#753630",
  mangrove_log: "#544229",
  cherry_planks: "#e2b2ac",
  cherry_log: "#37212c",
  bamboo_planks: "#c2ad52",
  crimson_planks: "#653046",
  warped_planks: "#2b6863",

  // Nature & terrain
  grass_block: "#689f4b",
  dirt: "#866043",
  coarse_dirt: "#77553b",
  podzol: "#5b4125",
  rooted_dirt: "#8b6447",
  mud: "#3c393c",
  sand: "#dbd3a0",
  red_sand: "#be6621",
  gravel: "#84807e",
  clay: "#a0a6b3",
  snow_block: "#f4f9f9",
  ice: "#91b7fd",
  packed_ice: "#8db4fa",
  blue_ice: "#74a7fd",
  water: "#3f76e4",
  lava: "#e85d1a",
  oak_leaves: "#4f7a2f",
  spruce_leaves: "#3d5e3d",
  birch_leaves: "#658648",
  jungle_leaves: "#4b7b27",
  acacia_leaves: "#617c2a",
  dark_oak_leaves: "#3f6324",
  cherry_leaves: "#e5a5ba",
  azalea_leaves: "#5a792e",
  moss_block: "#596d2d",
  hay_block: "#b6962a",

  // Glass & lighting
  glass: "#c8e6f5",
  glass_pane: "#c8e6f5",
  tinted_glass: "#2d2633",
  white_stained_glass: "#ffffff",
  light_gray_stained_glass: "#9d9d97",
  gray_stained_glass: "#474f52",
  black_stained_glass: "#1d1d21",
  brown_stained_glass: "#835432",
  red_stained_glass: "#b02e26",
  orange_stained_glass: "#f9801d",
  yellow_stained_glass: "#fed83d",
  lime_stained_glass: "#80c71f",
  green_stained_glass: "#5e7c16",
  cyan_stained_glass: "#169c9c",
  light_blue_stained_glass: "#3ab3da",
  blue_stained_glass: "#3c44aa",
  purple_stained_glass: "#8932b8",
  magenta_stained_glass: "#c74ebd",
  pink_stained_glass: "#f38baa",
  glowstone: "#f5cc6b",
  sea_lantern: "#b6e2dc",
  shroomlight: "#f09246",
  lantern: "#f6b95c",
  soul_lantern: "#59d5e0",
  torch: "#ffd166",
  redstone_lamp: "#d99242",
  end_rod: "#f4edf5",
  campfire: "#e57f2d",
  soul_campfire: "#4ed6e0",
  campfire_fire: "#f2942c",
  soul_campfire_fire: "#5ae0eb",
  candle: "#e6d8b5",

  // Metals & precious
  iron_block: "#dcdcdc",
  gold_block: "#f6d03d",
  diamond_block: "#62ede4",
  emerald_block: "#2ccb62",
  lapis_block: "#1f4599",
  redstone_block: "#af1909",
  copper_block: "#c06b4f",
  exposed_copper: "#a17d67",
  weathered_copper: "#6c996e",
  oxidized_copper: "#52a284",
  netherite_block: "#443f42",
  amethyst_block: "#8662be",
  iron_bars: "#8e9294",
  chain: "#3d444d",
  iron_chain: "#3d444d",
  copper_chain: "#c06b4f",

  // Wool, concrete, terracotta
  white_wool: "#e9ecec",
  light_gray_wool: "#8e8e86",
  gray_wool: "#3f4447",
  black_wool: "#141519",
  brown_wool: "#724728",
  red_wool: "#a12722",
  orange_wool: "#f07613",
  yellow_wool: "#f8c627",
  lime_wool: "#70b919",
  green_wool: "#546d1b",
  cyan_wool: "#158991",
  light_blue_wool: "#3aa6d9",
  blue_wool: "#35399d",
  purple_wool: "#792aac",
  magenta_wool: "#bd44b3",
  pink_wool: "#ed8dac",

  white_concrete: "#cfd5d6",
  light_gray_concrete: "#7d7d73",
  gray_concrete: "#36393d",
  black_concrete: "#080a0f",
  brown_concrete: "#603b1f",
  red_concrete: "#8e2121",
  orange_concrete: "#e06101",
  yellow_concrete: "#f1af15",
  lime_concrete: "#5ea818",
  green_concrete: "#495b24",
  cyan_concrete: "#157788",
  light_blue_concrete: "#2389c7",
  blue_concrete: "#2d2f8f",
  purple_concrete: "#641f9c",
  magenta_concrete: "#a9309f",
  pink_concrete: "#d5658f",

  terracotta: "#985e43",
  white_terracotta: "#d1b2a1",
  orange_terracotta: "#a15325",
  yellow_terracotta: "#ba8523",
  red_terracotta: "#8f3d2e",
  brown_terracotta: "#4d3323",
  cyan_terracotta: "#565b5b",
  gray_terracotta: "#392a23",
  light_gray_terracotta: "#876a61",
  black_terracotta: "#251610",

  // Functional & interior
  bookshelf: "#8e6c3f",
  crafting_table: "#9d7243",
  furnace: "#6e6e6e",
  blast_furnace: "#5a5a5d",
  smoker: "#635c55",
  chest: "#a3702c",
  trapped_chest: "#a16b2a",
  ender_chest: "#2a4549",
  barrel: "#7c5a37",
  loom: "#9e8564",
  cartography_table: "#6a4c32",
  fletching_table: "#c5b584",
  smithing_table: "#3b3a44",
  anvil: "#444444",
  chipped_anvil: "#444444",
  damaged_anvil: "#444444",
  enchanting_table: "#3b234a",
  lectern: "#9f7b48",
  flower_pot: "#7d4534",
  decorated_pot: "#8c523c",
  scaffolding: "#bfa55b",
  ladder: "#997848",
  bell: "#e7bf37",
  cake: "#f2ece2",
  brewing_stand: "#7d7670",
  cauldron: "#4a4a4e",
  water_cauldron: "#4a4a4e",
  lava_cauldron: "#4a4a4e",
  powder_snow_cauldron: "#4a4a4e",
  stonecutter: "#7e7e7e",
  grindstone: "#8d8a84",
  hopper: "#4b4b4f",
  composter: "#795632",
  daylight_detector: "#9c8d74",
  repeater: "#8c8989",
  comparator: "#8c8989",
  lever: "#6c563a",
  beacon: "#79e3dc",
  conduit: "#8ecbc5",
  sea_pickle: "#6c7f3b",
  amethyst_cluster: "#a87be6",
  fern: "#568a38",
  short_grass: "#5c913b",
  tall_grass: "#5c913b",
  azalea: "#5a7c2e",
  flowering_azalea: "#6f813c",
  bamboo: "#6e9933",
  cactus: "#4e7c33",
  oak_sapling: "#527d2d",
  spruce_sapling: "#3d5e3d",
  birch_sapling: "#6a8e46",
  cherry_sapling: "#e5a5ba",
};

const SUFFIX_BASES: readonly (readonly [string, string])[] = [
  ["_stairs", "_planks"],
  ["_slab", "_planks"],
  ["_fence_gate", "_planks"],
  ["_fence", "_planks"],
  ["_door", "_planks"],
  ["_trapdoor", "_planks"],
  ["_pressure_plate", "_planks"],
  ["_button", "_planks"],
  ["_wall_hanging_sign", "_planks"],
  ["_hanging_sign", "_planks"],
  ["_wall_sign", "_planks"],
  ["_sign", "_planks"],
  ["_shelf", "_planks"],
  ["_wall", ""],
  ["_carpet", "_wool"],
  ["_bed", "_wool"],
  ["_wall_banner", "_wool"],
  ["_banner", "_wool"],
  ["_candle", "_wool"],
  ["_concrete_powder", "_concrete"],
  ["_glazed_terracotta", "_terracotta"],
  ["_wood", "_log"],
];

const STONE_SUFFIX_BASES: readonly string[] = [
  "stone",
  "cobblestone",
  "deepslate",
  "blackstone",
  "brick",
  "bricks",
  "sandstone",
  "quartz",
  "prismarine",
  "andesite",
  "diorite",
  "granite",
  "copper",
  "tuff",
];

function parseHex(hex: string): readonly [number, number, number] {
  const clean = hex.startsWith("#") ? hex.slice(1) : hex;
  const num = Number.parseInt(clean, 16);
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function hashColor(id: string): readonly [number, number, number] {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hue = Math.abs(hash) % 360;
  const sat = 0.34;
  const light = 0.54;
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  const [r, g, b] =
    hue < 60
      ? [c, x, 0]
      : hue < 120
        ? [x, c, 0]
        : hue < 180
          ? [0, c, x]
          : hue < 240
            ? [0, x, c]
            : hue < 300
              ? [x, 0, c]
              : [c, 0, x];
  return [r + m, g + m, b + m];
}

const visualCache = new Map<string, BlockMaterialVisual>();

export function resolveBlockVisual(rawType: string): BlockMaterialVisual {
  const type = rawType.replace(/^minecraft:/, "").toLowerCase();
  const cached = visualCache.get(type);
  if (cached) return cached;

  const isGlass = type.includes("glass");
  const isWater = type === "water";
  const isIce = type === "ice";
  const isLeaves = type.includes("leaves");
  const alpha = isWater ? 0.62 : isGlass ? 0.42 : isIce ? 0.78 : isLeaves ? 0.96 : 1;
  const emissive =
    type.includes("lantern") ||
    type.includes("glow") ||
    type.includes("torch") ||
    type.includes("lamp") ||
    type.includes("candle") ||
    type.includes("froglight") ||
    type.includes("campfire") ||
    type === "shroomlight" ||
    type === "lava" ||
    type === "end_rod" ||
    type === "beacon" ||
    type === "conduit" ||
    type === "sea_pickle" ||
    type === "amethyst_cluster" ||
    type === "magma_block" ||
    type === "crying_obsidian";

  let hex = EXACT_HEX[type];
  if (!hex) {
    for (const [suffix, fallbackSuffix] of SUFFIX_BASES) {
      if (!type.endsWith(suffix)) continue;
      const stem = type.slice(0, -suffix.length);
      if (EXACT_HEX[stem]) {
        hex = EXACT_HEX[stem];
        break;
      }
      if (EXACT_HEX[`${stem}s`]) {
        hex = EXACT_HEX[`${stem}s`];
        break;
      }
      const stoneStem = STONE_SUFFIX_BASES.some((word) => stem.includes(word));
      if (!stoneStem && fallbackSuffix && EXACT_HEX[`${stem}${fallbackSuffix}`]) {
        hex = EXACT_HEX[`${stem}${fallbackSuffix}`];
        break;
      }
    }
  }

  const rgb = hex ? parseHex(hex) : hashColor(type);
  const result: BlockMaterialVisual = { rgb, alpha, emissive };
  visualCache.set(type, result);
  return result;
}
