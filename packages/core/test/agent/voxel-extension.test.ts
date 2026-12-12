import { describe, expect, test } from "vite-plus/test";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import {
  createModels,
  fauxAssistantMessage,
  fauxProvider,
  fauxToolCall,
} from "@earendil-works/pi-ai";
import { Harness, MemoryStorage, createRegistry } from "@eta/agent";
import {
  MaterialRegistry,
  VoxelAPI,
  VoxelSandbox,
  VoxelSceneDoc,
  VoxelSceneStoreDoc,
  compressPackedBuffer,
  createVoxelExtension,
  decodeLitematic,
  decodeSpongeSchem,
  decompressPackedBuffer,
  defaultMaterialRegistry,
  encodeLitematic,
  encodeSpongeSchem,
  evaluateStoreStatePacked,
  lintVoxelScene,
  packLitematicaBitArray,
  renderVoxelSlice2D,
  unpackLitematicaBitArray,
} from "../../src/agent/extension/voxel/index.ts";
import {
  decodeBlockState16,
  encodeBlockState16,
  packSceneEntries,
  unpackVoxelBuffer,
} from "../../src/shared/voxel.ts";

describe("MaterialRegistry", () => {
  test("normalizes IDs, modern 1.21+ blocks, plural typos, and inline state brackets", () => {
    expect(MaterialRegistry.normalize("  STONE ")).toBe("minecraft:stone");
    expect(MaterialRegistry.normalize("deepslate_bricks_stairs")).toBe(
      "minecraft:deepslate_brick_stairs",
    );
    expect(MaterialRegistry.normalize("stone_bricks_slab[type=top]")).toBe(
      "minecraft:stone_brick_slab",
    );
    expect(MaterialRegistry.normalize("grass")).toBe("minecraft:short_grass");
    expect(defaultMaterialRegistry.isValid("lightning_rod")).toBe(true);
    expect(defaultMaterialRegistry.isValid("weathered_lightning_rod")).toBe(true);
    expect(defaultMaterialRegistry.isValid("waxed_oxidized_cut_copper_stairs")).toBe(true);
    expect(defaultMaterialRegistry.isValid("tuff_brick_stairs")).toBe(true);
    expect(defaultMaterialRegistry.isValid("copper_grate")).toBe(true);
    expect(defaultMaterialRegistry.isValid("pale_oak_planks")).toBe(true);
    expect(defaultMaterialRegistry.isValid("potted_fern")).toBe(true);
    expect(defaultMaterialRegistry.isValid("sand")).toBe(true);
    expect(defaultMaterialRegistry.isValid("minecraft:oak_planks")).toBe(true);
  });

  test("rejects invalid substrings and provides close suggestions", () => {
    expect(defaultMaterialRegistry.isValid("a")).toBe(false);
    expect(defaultMaterialRegistry.isValid("stone_")).toBe(false);
    expect(defaultMaterialRegistry.isValid("fence")).toBe(false);
    const suggestions = defaultMaterialRegistry.suggestSimilar("fence");
    expect(suggestions.some((id) => id.endsWith("_fence"))).toBe(true);
  });

  test("supports category listing and keyword search", () => {
    const categories = defaultMaterialRegistry.listCategories();
    expect(categories.length).toBeGreaterThan(0);
    const byCat = defaultMaterialRegistry.getByCategory("basic_structure");
    expect(byCat).not.toBeNull();
    expect(byCat!.materials.stone!.length).toBeGreaterThan(0);
    expect(defaultMaterialRegistry.search("quartz_stairs")).toContain("minecraft:quartz_stairs");
  });
});

describe("VoxelAPI geometry, tuple ergonomics & Phase 1 kernel", () => {
  const makeApi = () =>
    new VoxelAPI({
      validator: (id) => defaultMaterialRegistry.isValid(id),
      suggestMaterial: (id) => defaultMaterialRegistry.suggestSimilar(id),
    });

  test("placeBlock & fill accept (x,y,z), [x,y,z], {x,y,z}, inline state, and air erase", () => {
    const api = makeApi();
    api.placeBlock(0, 0, 0, "sand");
    api.placeBlock([1, 0, 0], "lightning_rod");
    api.placeBlock({ x: 2, y: 0, z: 0 }, "deepslate_tile_stairs[facing=east,half=top]");
    expect(api.getBlock(0, 0, 0)?.type).toBe("minecraft:sand");
    expect(api.getBlock([1, 0, 0])?.type).toBe("minecraft:lightning_rod");
    expect(api.getBlock(2, 0, 0)?.state).toEqual({ facing: "east", half: "top" });

    api.fill([0, 1, 0], [2, 1, 0], "deepslate_bricks");
    expect(api.getBlock(1, 1, 0)?.type).toBe("minecraft:deepslate_bricks");

    api.placeBlock(1, 1, 0, "air");
    expect(api.getBlock(1, 1, 0)).toBeUndefined();
    expect(() => api.placeBlock(Number.NaN, 0, 0, "stone")).toThrow();
  });

  test("Phase 1 SDF smoothUnion + fitSubBlocks fits directional stairs and slabs", () => {
    const api = makeApi();
    const dome = api.sdf.intersect(
      api.sdf.sphere([0, 0, 0], 6),
      api.sdf.plane([0, 0, 0], [0, -1, 0]),
    );
    const res = api.sdf.voxelize(dome, {
      material: "deepslate_ancient",
      fitSubBlocks: true,
      hollow: true,
      element: "dome",
    });
    expect(res.placedCount).toBeGreaterThan(40);
    const voxels = api.getVoxelBuffer();
    expect(voxels.some((v) => v.type.endsWith("_stairs"))).toBe(true);
    expect(voxels.some((v) => v.type.endsWith("_slab"))).toBe(true);
  });

  test("Phase 1 RMF spline sweep & decorator compile twist-free curves", () => {
    const api = makeApi();
    const res = api.curves.sweepSpline({
      points: [
        [0, 4, -12],
        [6, 10, -4],
        [-4, 14, 6],
        [0, 18, 14],
      ],
      radius: (t) => 2.6 * (1 - 0.5 * t),
      profile: "ridged_oval",
      material: "jade_dragon",
      fitSubBlocks: true,
      element: "dragon_body",
    });
    expect(res.placedCount).toBeGreaterThan(50);

    api.curves.decorateSpline({
      points: [
        [0, 4, -12],
        [6, 10, -4],
        [-4, 14, 6],
      ],
      spacing: 4,
      element: "spines",
      callback: ({ placeLocal }) => {
        placeLocal(0, 3, 0, "gold_block");
      },
    });
    expect(api.getObservationSpace().elements.some((e) => e.name === "spines")).toBe(true);
  });

  test("Phase 1 weather & autoLight accept all bounds shapes (tuple pair, 6-array, {min,max})", () => {
    const api = makeApi();
    api.drawBox([-6, 0, -6], [6, 10, 6], "deepslate_bricks", true);

    const w1 = api.shade.weather({
      ramp: "deepslate_ancient",
      bounds: [-6, 0, -6, 6, 10, 6],
    });
    expect(w1.updatedCount).toBeGreaterThan(0);

    const w2 = api.shade.weather("deepslate_ancient", {
      bounds: { min: [-6, 0, -6], max: [6, 10, 6] },
    });
    expect(w2.updatedCount).toBeGreaterThanOrEqual(0);

    const lit = api.shade.autoLight({
      minLight: 8,
      fixture: "lantern",
      bounds: [
        [-6, 0, -6],
        [6, 10, 6],
      ],
    });
    expect(lit.lightsPlaced).toBeGreaterThan(0);
    expect(lit.darkSpotsRemaining).toBe(0);
  });

  test("Phase 2 polygon roofs, CGA facades, double doors, staircases, and physics repair", () => {
    const sandbox = new VoxelSandbox();
    const res = sandbox.execute(`
      voxel.setElementName("hall");
      voxel.fill([0, 0, 0], [16, 0, 12], "stone_bricks");
      voxel.arch.facade({
        from: [0, 0, 12],
        to: [16, 0, 12],
        facing: "south",
        floors: 2,
        floorHeight: 5,
        wallMaterial: "stone_bricks",
        pillarMaterial: "polished_deepslate",
        doorMaterial: "spruce_door",
        element: "facade"
      });
      voxel.arch.roof({
        footprint: [[0, 0], [17, 0], [17, 8], [10, 8], [10, 13], [0, 13]],
        baseY: 11,
        style: "chinese_curved",
        material: "dark_prismarine",
        trimMaterial: "spruce_planks"
      });
      voxel.arch.turretRoof({
        base: [22, 0, 6],
        radius: 4,
        height: 11,
        bendOffset: [2, -1],
        material: "crimson_planks",
        trimMaterial: "deepslate_tiles"
      });
      voxel.arch.staircase([2, 1, 2], [2, 6, 7], { width: 3, material: "spruce_planks" });
      // Inject intentional physics defects to verify auto-repair
      voxel.placeBlock(5, 4, 5, "red_concrete_powder");
      voxel.placeBlock(8, 1, 5, "oak_door", { facing: "north", half: "bottom" });
    `);

    expect(res.stats.voxelCount).toBeGreaterThan(400);
    // Floating concrete powder solidified to concrete
    const solidified = res.entries.find((e) => e.x === 5 && e.y === 4 && e.z === 5);
    expect(solidified?.type).toBe("minecraft:red_concrete");
    // 1-block orphan door completed with top half
    const topDoor = res.entries.find((e) => e.x === 8 && e.y === 2 && e.z === 5);
    expect(topDoor?.type).toBe("minecraft:oak_door");
    expect(topDoor?.state?.half).toBe("top");
    // Roof element auto-tagged as "roof"
    expect(res.canvas.elements.some((el) => el.name === "roof")).toBe(true);
  });

  test("Phase 3 eroded terrain, footprint grading, Space Colonization trees, and arched bridge path", () => {
    const sandbox = new VoxelSandbox();
    const res = sandbox.execute(`
      voxel.terrain.generate({
        bounds: [[-18, 0, -18], [18, 16, 18]],
        preset: "river_valley",
        amplitude: 12,
        erosionIterations: 250,
        seed: 77
      });
      const pad = voxel.terrain.gradeFootprint({
        bounds: [[-14, 0, -6], [-6, 0, 6]],
        blendRadius: 4
      });
      voxel.flora.tree([-10, pad.targetY + 1, 0], { species: "cherry_blossom", height: 10 });
      voxel.flora.scatterPoisson({
        bounds: [[-16, 0, -16], [16, 20, 16]],
        minDist: 7,
        maxCount: 10
      });
      voxel.flora.buildPath([-10, pad.targetY, 0], [14, 6, 0], { width: 1.5, addLanterns: true });
    `);
    expect(res.stats.voxelCount).toBeGreaterThan(1000);
    expect(res.canvas.elements.some((el) => el.name === "terrain")).toBe(true);
    expect(res.canvas.elements.some((el) => el.name === "flora")).toBe(true);
    expect(res.canvas.elements.some((el) => el.name === "path")).toBe(true);
  });

  test("Phase 4 topological linter, 2D slice renderer, and .schem / .litematic round-trip IO", () => {
    // Verify Litematica tight spanning 64-bit packing math matches real-world 7-bit 111,456-volume = 12,191 longs
    const dummyVolume = 43 * 48 * 54;
    const dummyIndices = new Uint32Array(dummyVolume);
    dummyIndices[0] = 65;
    dummyIndices[dummyVolume - 1] = 119;
    const packedLongs = packLitematicaBitArray(dummyIndices, 120);
    expect(packedLongs.length).toBe(12191);
    const unpackedDummy = unpackLitematicaBitArray(packedLongs, dummyVolume, 120);
    expect(unpackedDummy[0]).toBe(65);
    expect(unpackedDummy[dummyVolume - 1]).toBe(119);

    const sandbox = new VoxelSandbox();
    const built = sandbox.execute(`
      voxel.setElementName("walls");
      voxel.fill([0, 0, 0], [8, 0, 8], "stone_bricks");
      voxel.drawBox([0, 1, 0], [8, 4, 8], "stone_bricks", true);
      voxel.arch.placeDoor([4, 1, 8], { width: 2, facing: "south", material: "spruce_door", element: "doors" });
      voxel.arch.roof({ bounds: [[0, 5, 0], [8, 5, 8]], style: "hip", material: "deepslate_tiles" });
    `);

    const cleanLint = lintVoxelScene(built.entries);
    expect(cleanLint.floatingVoxelCount).toBe(0);
    expect(cleanLint.roofLeakCount).toBe(0);
    expect(cleanLint.passed).toBe(true);

    const slice = renderVoxelSlice2D(built.entries, { axis: "y", coord: 1 });
    expect(slice.grid).toContain("D");
    expect(slice.grid).toContain("#");

    // Round-trip Sponge .schem
    const schemBytes = encodeSpongeSchem(built.entries, { name: "Chapel Test" });
    const decodedSchem = decodeSpongeSchem(schemBytes);
    expect(decodedSchem.entries.length).toBe(built.entries.length);
    const schemDoors = decodedSchem.entries.filter((e) => e.type === "minecraft:spruce_door");
    expect(schemDoors.length).toBe(4);
    expect(schemDoors.some((d) => d.state?.hinge === "right")).toBe(true);

    // Round-trip Litematica .litematic (preserving multi-region elements and BlockStates)
    const litematicBytes = encodeLitematic(built.entries, { name: "Chapel Litematic" });
    const decodedLite = decodeLitematic(litematicBytes);
    expect(decodedLite.entries.length).toBe(built.entries.length);
    expect(decodedLite.regionNames).toContain("roof");
    const liteStair = decodedLite.entries.find((e) => e.type.endsWith("_stairs"));
    expect(liteStair?.state?.facing).toBeDefined();
  });
});

describe("VoxelSandbox security & diagnostics", () => {
  test("blocks forbidden constructs, allows comments containing 'process', and reports exact line numbers", () => {
    const sandbox = new VoxelSandbox();
    expect(() => sandbox.execute("process.exit(1)")).toThrow(/Forbidden construct/);
    expect(() => sandbox.execute("require('fs')")).toThrow(/Forbidden construct/);
    expect(() => sandbox.execute("while(true) {}")).toThrow(/Forbidden construct/);
    expect(() => sandbox.execute("voxel.nonExistent()")).toThrow(/not a valid VoxelAPI member/);

    const ok = sandbox.execute("// post-process weathering\nvoxel.placeBlock(0, 0, 0, 'stone');");
    expect(ok.stats.voxelCount).toBe(1);

    expect(() =>
      sandbox.execute("voxel.placeBlock(0, 0, 0, 'stone');\nvoxel.fill(1, 2, 3, 'stone');"),
    ).toThrow(/line 2/);
  });
});

describe("voxel extension Harness integration", () => {
  test("executes multi-turn build, edit, inspect with lint & slice, and undo through Harness", async () => {
    const faux = fauxProvider({ tokensPerSecond: 100_000 });
    const models = createModels();
    models.setProvider(faux.provider);

    faux.setResponses([
      fauxAssistantMessage(
        fauxToolCall("voxel_execute", {
          description: "Build stone wall",
          script: "voxel.setElementName('wall'); voxel.fill(0, 0, 0, 4, 3, 0, 'stone');",
        }),
        { stopReason: "toolUse" },
      ),
      fauxAssistantMessage(
        fauxToolCall("voxel_execute", {
          description: "Add window",
          script:
            "voxel.setElementName('window'); voxel.drawWindow([1, 1, 0], 3, 2, 'x', 'glass');",
        }),
        { stopReason: "toolUse" },
      ),
      fauxAssistantMessage(
        fauxToolCall("voxel_inspect", {
          element: "window",
          includeHistory: true,
          runLint: true,
          sliceAxis: "y",
          sliceCoord: 1,
        }),
        { stopReason: "toolUse" },
      ),
      fauxAssistantMessage(fauxToolCall("voxel_undo", { steps: 1 }), { stopReason: "toolUse" }),
      fauxAssistantMessage("Done."),
    ]);

    const storage = new MemoryStorage();
    const registry = createRegistry();
    const voxel = createVoxelExtension();
    registry.install(voxel.extension);

    const harness = await Harness.open(
      storage,
      {
        models,
        registry,
        conversationCreated: async (tx, conversation) => {
          await tx.doc(VoxelSceneStoreDoc, conversation.id);
        },
      },
      BACKGROUND_CONTEXT,
    );

    try {
      const root = await harness.root(BACKGROUND_CONTEXT, {
        agent: { model: { provider: "faux", modelId: "faux-1" } },
      });
      const submission = await root.submit(
        { type: "input", content: "Build a stone wall, add a window, inspect it, then undo." },
        BACKGROUND_CONTEXT,
      );
      await submission.wait(BACKGROUND_CONTEXT);

      const finalStore = await harness.snapshot(VoxelSceneStoreDoc, root.id, BACKGROUND_CONTEXT);
      expect(finalStore?.revision).toBe(1);
      expect(finalStore?.canvas.totalVoxels).toBe(20);
      const evaluated = evaluateStoreStatePacked(finalStore, new VoxelSandbox());
      const entries = unpackVoxelBuffer(evaluated.packed);
      expect(entries.length).toBe(20);
      expect(entries.every((e) => e.type === "minecraft:stone")).toBe(true);
    } finally {
      await harness.close(BACKGROUND_CONTEXT);
    }
  });

  test("Phase 5 lossless 16-bit BlockState, VDNA Gzipped binary codec, and legacy v1 -> v2 migration", async () => {
    const fullState = {
      facing: "west" as const,
      half: "top" as const,
      shape: "inner_right" as const,
      axis: "z" as const,
      hinge: "right" as const,
      waterlogged: true,
      open: true,
      powered: true,
    };
    const code = encodeBlockState16(fullState);
    expect(code).toBeGreaterThan(0);
    expect(decodeBlockState16(code)).toEqual(fullState);

    const sandbox = new VoxelSandbox();
    const built = sandbox.execute(`
      voxel.setElementName("hall");
      voxel.fill([0, 0, 0], [15, 0, 15], "stone_bricks");
      voxel.arch.placeDoor([8, 1, 15], { width: 2, facing: "south", material: "spruce_door" });
      voxel.arch.roof({ bounds: [[0, 1, 0], [15, 1, 15]], style: "gable", material: "deepslate_tiles" });
    `);
    const packed = packSceneEntries(built.entries);
    const blob = compressPackedBuffer(packed);
    expect(blob).toBeDefined();
    const roundTripped = unpackVoxelBuffer(decompressPackedBuffer(blob));
    expect(roundTripped.length).toBe(built.entries.length);

    // Verify transparent migration from pre-existing legacy v1 VoxelSceneDoc
    const faux = fauxProvider({ tokensPerSecond: 100_000 });
    const models = createModels();
    models.setProvider(faux.provider);
    faux.setResponses([
      fauxAssistantMessage(
        fauxToolCall("voxel_module", {
          action: "upsert",
          moduleId: "tower",
          offset: [20, 0, 0],
          script: "voxel.fill([0,0,0],[3,8,3],'polished_deepslate');",
        }),
        { stopReason: "toolUse" },
      ),
      fauxAssistantMessage("Migrated."),
    ]);

    const storage = new MemoryStorage();
    const registry = createRegistry();
    registry.install(createVoxelExtension().extension);
    const harness = await Harness.open(storage, { models, registry }, BACKGROUND_CONTEXT);
    try {
      const root = await harness.root(BACKGROUND_CONTEXT, {
        agent: { model: { provider: "faux", modelId: "faux-1" } },
      });
      await root.commit(async (tx) => {
        const legacy = await tx.doc(VoxelSceneDoc, root.id);
        legacy.revision = 2;
        legacy.entries = [
          { x: 0, y: 0, z: 0, type: "minecraft:stone", element: "base" },
          { x: 1, y: 0, z: 0, type: "minecraft:stone", element: "base" },
        ];
        legacy.lastDescription = "Legacy base";
        legacy.updatedAt = 100;
      }, BACKGROUND_CONTEXT);

      const sub = await root.submit({ type: "input", content: "Add tower module." }, BACKGROUND_CONTEXT);
      await sub.wait(BACKGROUND_CONTEXT);

      const migratedStore = await harness.snapshot(VoxelSceneStoreDoc, root.id, BACKGROUND_CONTEXT);
      expect(migratedStore?.revision).toBe(3);
      expect(migratedStore?.canvas.totalVoxels).toBe(2 + 4 * 9 * 4);
      expect(migratedStore?.modules?.tower?.voxelCount).toBe(144);
    } finally {
      await harness.close(BACKGROUND_CONTEXT);
    }
  });
});
