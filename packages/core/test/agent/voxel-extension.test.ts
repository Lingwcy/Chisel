import { describe, expect, test } from "vitest";
import { BACKGROUND_CONTEXT } from "@earendil-works/chord/context";
import { Models } from "@earendil-works/pi-ai";
import type { AssistantMessage, Model } from "@earendil-works/pi-ai";
import { Harness, createRegistry } from "@eta/agent";
import { MemoryStorage } from "@eta/agent/storage/memory";
import {
  MaterialRegistry,
  VoxelAPI,
  VoxelSandbox,
  VoxelSceneDoc,
  createVoxelExtension,
  defaultMaterialRegistry,
} from "../../src/agent/extension/voxel/index.ts";

function makeTestModel(): Model<"openai-completions"> {
  return {
    id: "voxel-test-model",
    name: "Voxel Test Model",
    api: "openai-completions",
    provider: "mock",
    baseUrl: "http://mock.invalid",
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 128_000,
    maxTokens: 4096,
  };
}

function emptyUsage() {
  return {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 0,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  };
}

function createScriptedModels(
  turns: Array<{
    content: AssistantMessage["content"];
    stopReason: AssistantMessage["stopReason"];
    onRequest?: (systemPrompt: string) => void;
  }>,
) {
  let index = 0;
  const model = makeTestModel();
  const models = new Models({
    providers: [
      {
        provider: "mock",
        models: [model],
        stream: (m, context) => {
          const turn = turns[index++];
          if (!turn) throw new Error(`Unexpected model request #${index}`);
          turn.onRequest?.(context.systemPrompt ?? "");
          const message: AssistantMessage = {
            role: "assistant",
            content: turn.content,
            api: m.api,
            provider: m.provider,
            model: m.id,
            usage: emptyUsage(),
            stopReason: turn.stopReason,
            timestamp: Date.now(),
          };
          const events = [
            { type: "start" as const, partial: { ...message, content: [] } },
            { type: "done" as const, reason: turn.stopReason, message },
          ];
          return {
            async *[Symbol.asyncIterator]() {
              for (const event of events) yield event;
            },
            result: async () => message,
          } as unknown as ReturnType<NonNullable<Parameters<typeof Models>[0]>["providers"][number]["stream"]>;
        },
      },
    ],
  });
  return { models, modelRef: { provider: "mock", modelId: model.id } };
}

describe("MaterialRegistry", () => {
  test("normalizes IDs and accepts short valid Minecraft blocks", () => {
    expect(MaterialRegistry.normalize("  STONE ")).toBe("minecraft:stone");
    expect(defaultMaterialRegistry.isValid("sand")).toBe(true);
    expect(defaultMaterialRegistry.isValid("dirt")).toBe(true);
    expect(defaultMaterialRegistry.isValid("ice")).toBe(true);
    expect(defaultMaterialRegistry.isValid("tnt")).toBe(true);
    expect(defaultMaterialRegistry.isValid("clay")).toBe(true);
    expect(defaultMaterialRegistry.isValid("snow")).toBe(true);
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

describe("VoxelAPI bug fixes & geometry", () => {
  const makeApi = () =>
    new VoxelAPI({
      validator: (id) => defaultMaterialRegistry.isValid(id),
      suggestMaterial: (id) => defaultMaterialRegistry.suggestSimilar(id),
    });

  test("placeBlock handles short IDs, null state, and rejects NaN coordinates", () => {
    const api = makeApi();
    api.placeBlock(0, 0, 0, "sand", null);
    api.placeBlock({ x: 1, y: 0, z: 0 }, "ice");
    expect(api.getBlock(0, 0, 0)?.type).toBe("minecraft:sand");
    expect(api.getBlock(1, 0, 0)?.type).toBe("minecraft:ice");
    expect(() => api.placeBlock(Number.NaN, 0, 0, "stone")).toThrow(/non-finite/i);
  });

  test("erase recomputes worldBBox accurately", () => {
    const api = makeApi();
    api.placeBlock(0, 0, 0, "stone");
    api.placeBlock(10, 5, 10, "stone");
    expect(api.getObservationSpace().worldBBox).toEqual({ min: [0, 0, 0], max: [10, 5, 10] });

    api.erase(10, 5, 10);
    expect(api.getObservationSpace().worldBBox).toEqual({ min: [0, 0, 0], max: [0, 0, 0] });
  });

  test("drawLine handles Y-dominant and Z-dominant lines without overshooting", () => {
    const api = makeApi();
    api.drawLine(0, 0, 0, 2, 10, 0, "stone");
    const obs = api.getObservationSpace();
    expect(obs.totalVoxels).toBe(11);
    expect(obs.worldBBox).toEqual({ min: [0, 0, 0], max: [2, 10, 0] });

    api.clear();
    api.drawLine(0, 0, 0, 1, 2, 8, "oak_planks");
    expect(api.getObservationSpace().totalVoxels).toBe(9);
    expect(api.getObservationSpace().worldBBox).toEqual({ min: [0, 0, 0], max: [1, 2, 8] });
  });

  test("drawTriangle checks plane distance and handles collinear points", () => {
    const api = makeApi();
    // Tilted 3D triangle across a 6x6x6 cube; should NOT fill the whole cube prism (216 blocks)
    api.drawTriangle({ x: 0, y: 0, z: 0 }, { x: 6, y: 0, z: 0 }, { x: 0, y: 6, z: 6 }, "quartz_block");
    expect(api.getObservationSpace().totalVoxels).toBeGreaterThan(15);
    expect(api.getObservationSpace().totalVoxels).toBeLessThan(80);

    // Degenerate collinear triangle should not produce NaN or throw
    api.clear();
    api.drawTriangle({ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, "stone");
    expect(api.getObservationSpace().totalVoxels).toBe(5);
  });

  test("drawQuad, drawRegularPolygon, drawTable, repeatRotate, and extrude work cleanly", () => {
    const api = makeApi();
    api.setElementName("roof");
    api.drawQuad({ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, { x: 4, y: 4, z: 4 }, { x: 0, y: 4, z: 4 }, "bricks");
    expect(api.getObservationSpace().totalVoxels).toBeGreaterThan(15);

    api.clear();
    api.drawTable({ x: 0, y: 0, z: 0 }, 3, 2);
    expect(api.getBlock(0, 0, 0)?.type).toBe("minecraft:oak_fence");
    expect(api.getBlock(0, 1, 0)?.type).toBe("minecraft:oak_planks");

    api.clear();
    api.drawRegularPolygon(0, 0, 0, 4, 6, "stone", "xz", false);
    expect(api.getObservationSpace().totalVoxels).toBeGreaterThan(12);

    api.clear();
    api.repeatRotate({ x: 0, y: 0, z: 0 }, 4, 4, (x, y, z) => {
      api.placeBlock(x, y, z, "glowstone");
    });
    expect(api.getObservationSpace().totalVoxels).toBe(4);

    api.clear();
    api.extrude([{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }], { x: 0, y: 1, z: 0 }, 3, "iron_block");
    expect(api.getObservationSpace().totalVoxels).toBe(6);
  });

  test("replaceMaterial preserves block state and element name; copyRegion respects offset", () => {
    const api = makeApi();
    api.setElementName("seating");
    api.drawChair({ x: 1, y: 0, z: 1 }, "east", "oak_stairs");
    api.setElementName("other");
    api.replaceMaterial("oak_stairs", "spruce_stairs");

    const chair = api.getBlock(1, 0, 1);
    expect(chair?.type).toBe("minecraft:spruce_stairs");
    expect(chair?.state?.facing).toBe("east");
    expect(api.getObservationSpace().elements.map((e) => e.name)).toEqual(["seating"]);

    api.clear();
    api.setOffset(10, 0, 10);
    api.placeBlock(0, 0, 0, "stone");
    api.copyRegion(0, 0, 0, 0, 0, 0, 2, 0, 0);
    expect(api.getBlock(0, 0, 0)?.type).toBe("minecraft:stone");
    expect(api.getBlock(2, 0, 0)?.type).toBe("minecraft:stone");
  });

  test("applyPattern, getNormal, and scatter handle edge cases safely", () => {
    const api = makeApi();
    api.applyPattern(2, 2, 2, 2, 2, 2, "stone", 3, 1);
    expect(api.getBlock(2, 2, 2)?.type).toBe("minecraft:stone");
    expect(api.getNormal(1, 1, 1, 1)).toEqual({ nx: 0, nz: 0 });
    api.scatter([], "stone", 5);
    api.scatter([{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }], "dirt", 3, 123);
    expect(api.getObservationSpace().totalVoxels).toBeGreaterThanOrEqual(1);
  });
});

describe("VoxelSandbox security & execution", () => {
  test("blocks forbidden constructs and reports unknown methods clearly", () => {
    const sandbox = new VoxelSandbox();
    expect(() => sandbox.execute("process.exit(1)")).toThrow(/Forbidden construct/);
    expect(() => sandbox.execute("require('fs')")).toThrow(/Forbidden construct/);
    expect(() => sandbox.execute("while(true) {}")).toThrow(/Forbidden construct/);
    expect(() => sandbox.execute("voxel.nonExistent()")).toThrow(/not a valid VoxelAPI method/);
  });

  test("strips code fences, captures logs, and hydrates prior entries", () => {
    const sandbox = new VoxelSandbox();
    const step1 = sandbox.execute(
      "```js\nvoxel.setElementName('wall');\nvoxel.fill(0, 0, 0, 4, 3, 0, 'stone_bricks');\nconsole.log('built wall');\n```",
    );
    expect(step1.stats.voxelCount).toBe(20);
    expect(step1.logs).toEqual(["built wall"]);

    const step2 = sandbox.execute(
      "voxel.drawWindow({ x: 1, y: 1, z: 0 }, 3, 2, 'x', 'glass_pane');",
      step1.entries,
    );
    expect(step2.stats.voxelCount).toBe(20);
    const glassCount = step2.voxels.filter((v) => v.type === "minecraft:glass_pane").length;
    expect(glassCount).toBe(6);
  });
});

describe("pi-durable voxel extension integration", () => {
  test("executes multi-turn build, edit, inspect, undo, and prompt rendering through Harness", async () => {
    const seenPrompts: string[] = [];
    const { models, modelRef } = createScriptedModels([
      {
        stopReason: "toolUse",
        onRequest: (prompt) => seenPrompts.push(prompt),
        content: [
          {
            type: "toolCall",
            id: "call_1",
            name: "voxel_execute",
            arguments: {
              description: "Build stone wall",
              script: "voxel.setElementName('wall'); voxel.fill(0, 0, 0, 4, 3, 0, 'stone');",
            },
          },
        ],
      },
      {
        stopReason: "toolUse",
        onRequest: (prompt) => seenPrompts.push(prompt),
        content: [
          {
            type: "toolCall",
            id: "call_2",
            name: "voxel_execute",
            arguments: {
              description: "Add window",
              script: "voxel.setElementName('window'); voxel.drawWindow({ x: 1, y: 1, z: 0 }, 3, 2, 'x', 'glass');",
            },
          },
        ],
      },
      {
        stopReason: "toolUse",
        onRequest: (prompt) => seenPrompts.push(prompt),
        content: [
          {
            type: "toolCall",
            id: "call_3",
            name: "voxel_inspect",
            arguments: { element: "window", includeHistory: true },
          },
        ],
      },
      {
        stopReason: "toolUse",
        onRequest: (prompt) => seenPrompts.push(prompt),
        content: [
          {
            type: "toolCall",
            id: "call_4",
            name: "voxel_undo",
            arguments: { steps: 1 },
          },
        ],
      },
      {
        stopReason: "stop",
        onRequest: (prompt) => seenPrompts.push(prompt),
        content: [{ type: "text", text: "Done." }],
      },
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
          await tx.doc(VoxelSceneDoc, conversation.id);
        },
      },
      BACKGROUND_CONTEXT,
    );

    try {
      const root = await harness.root(BACKGROUND_CONTEXT, { agent: { model: modelRef } });
      const submission = await root.submit(
        { type: "input", content: "Build a stone wall, add a window, inspect it, then undo." },
        BACKGROUND_CONTEXT,
      );
      await submission.wait(BACKGROUND_CONTEXT);

      // Prompt should start empty, then show the persisted wall & window in later turns
      expect(seenPrompts[0]).toContain("Empty canvas");
      expect(seenPrompts[1]).toContain("Revision: 1 | Total blocks: 20");
      expect(seenPrompts[2]).toContain("Revision: 2 | Total blocks: 20");
      expect(seenPrompts[2]).toContain("window: 6 blocks");

      // After undoing step 2, scene should be back at revision 1 (all 20 blocks stone, no glass)
      const finalScene = await harness.snapshot(VoxelSceneDoc, root.id, BACKGROUND_CONTEXT);
      expect(finalScene?.revision).toBe(1);
      expect(finalScene?.entries.length).toBe(20);
      expect(finalScene?.entries.every((e) => e.type === "minecraft:stone")).toBe(true);
    } finally {
      await harness.close(BACKGROUND_CONTEXT);
    }
  });
});
