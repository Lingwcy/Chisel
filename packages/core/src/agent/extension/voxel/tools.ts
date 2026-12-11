import type { JsonValue } from "@earendil-works/chord/json";
import { Type } from "typebox";
import { defineTool } from "@eta/agent";
import { VoxelSandbox } from "./sandbox.ts";
import type { VoxelSandboxOptions } from "./sandbox.ts";
import { defaultMaterialRegistry, MaterialRegistry } from "./materials.ts";
import {
  MAX_VOXEL_HISTORY,
  VoxelSceneDoc,
  cloneSceneEntries,
  pushRevisionHistory,
  summarizeSceneEntries,
} from "./state.ts";

const ObjectOptions = { additionalProperties: false };

export const VOXEL_EXECUTE_TOOL_NAME = "voxel_execute";
export const VOXEL_INSPECT_TOOL_NAME = "voxel_inspect";
export const VOXEL_UNDO_TOOL_NAME = "voxel_undo";
export const VOXEL_MATERIALS_TOOL_NAME = "voxel_materials";

const executeParameters = Type.Object(
  {
    script: Type.String({
      minLength: 1,
      description:
        "JavaScript DSL code calling `voxel.*` methods to build or edit the Minecraft structure.",
    }),
    description: Type.Optional(
      Type.String({
        description: "Short human-readable summary of this build or edit step (stored in undo history).",
      }),
    ),
    clearFirst: Type.Optional(
      Type.Boolean({
        description: "If true, clears the existing scene before running the script.",
      }),
    ),
  },
  ObjectOptions,
);

const inspectParameters = Type.Object(
  {
    element: Type.Optional(
      Type.String({
        description: "Optional element name to inspect in detail (material breakdown and bounds).",
      }),
    ),
    includeHistory: Type.Optional(
      Type.Boolean({
        description: "If true, includes recent undoable revision history.",
      }),
    ),
  },
  ObjectOptions,
);

const undoParameters = Type.Object(
  {
    steps: Type.Optional(
      Type.Number({
        minimum: 1,
        maximum: MAX_VOXEL_HISTORY,
        multipleOf: 1,
        description: "Number of build steps to revert (default 1).",
      }),
    ),
    clearAll: Type.Optional(
      Type.Boolean({
        description: "If true, clears the entire scene (this action itself is recorded in undo history).",
      }),
    ),
  },
  ObjectOptions,
);

const materialsParameters = Type.Object(
  {
    action: Type.Union([
      Type.Literal("list_categories"),
      Type.Literal("by_category"),
      Type.Literal("search"),
    ]),
    categoryId: Type.Optional(
      Type.String({
        description: "Category ID when action is 'by_category'.",
      }),
    ),
    query: Type.Optional(
      Type.String({
        description: "Search term when action is 'search' (e.g. 'oak', 'stone_brick', 'glass').",
      }),
    ),
    limit: Type.Optional(
      Type.Number({
        minimum: 1,
        maximum: 100,
        multipleOf: 1,
        description: "Max results to return (default 25).",
      }),
    ),
  },
  ObjectOptions,
);

export type VoxelToolsOptions = {
  readonly sandbox?: VoxelSandboxOptions;
  readonly materialRegistry?: MaterialRegistry;
  readonly maxHistory?: number;
};

export function createVoxelTools(options: VoxelToolsOptions = {}) {
  const registry = options.materialRegistry ?? options.sandbox?.materialRegistry ?? defaultMaterialRegistry;
  const sandbox = new VoxelSandbox({ ...options.sandbox, materialRegistry: registry });
  const maxHistory = options.maxHistory ?? MAX_VOXEL_HISTORY;

  const executeTool = defineTool({
    name: VOXEL_EXECUTE_TOOL_NAME,
    description:
      "Execute a JavaScript DSL script against this conversation's durable Minecraft voxel scene. Preserves existing blocks across turns so you can iteratively build, carve windows, replace materials, mirror, or adjust structures.",
    parameters: executeParameters,
    replay: "unsafe",
    executionMode: "sequential",
    execute: async (args, api, context) => {
      const current = await api.snapshot(VoxelSceneDoc, api.conversationId, context);
      const baseEntries = args.clearFirst ? [] : (current?.entries ?? []);
      const result = sandbox.execute(args.script, baseEntries);
      const description = args.description?.trim() || (args.clearFirst ? "Rebuild scene" : "Update scene");
      const now = api.now();

      const nextRevision = await api.commit(async (tx) => {
        const doc = await tx.doc(VoxelSceneDoc, api.conversationId);
        if (doc.revision > 0 || doc.entries.length > 0) {
          pushRevisionHistory(doc, doc.lastDescription ?? "Previous state", doc.updatedAt || now, maxHistory);
        }
        doc.revision += 1;
        doc.entries = result.entries;
        doc.lastScript = result.rawScript;
        doc.lastDescription = description;
        doc.updatedAt = now;
        return doc.revision;
      }, context);

      const summary = {
        status: "success" as const,
        revision: nextRevision,
        description,
        stats: result.stats,
        canvas: result.canvas,
        ...(result.logs.length > 0 ? { logs: result.logs } : {}),
      };

      return {
        output: [{ type: "text" as const, text: JSON.stringify(summary) }],
        details: {
          kind: "voxel_execute" as const,
          revision: nextRevision,
          description,
          stats: result.stats,
          canvas: result.canvas,
          rawScript: result.rawScript,
          logs: result.logs,
        },
      };
    },
  });

  const inspectTool = defineTool({
    name: VOXEL_INSPECT_TOOL_NAME,
    description:
      "Inspect the current Minecraft voxel scene: total blocks, bounding box, named elements, per-element material counts, and optional undo history.",
    parameters: inspectParameters,
    replay: "safe",
    executionMode: "parallel",
    execute: async (args, api, context) => {
      const state = await api.snapshot(VoxelSceneDoc, api.conversationId, context);
      const entries = state?.entries ?? [];
      const canvas = summarizeSceneEntries(entries);

      let elementDetail:
        | {
            name: string;
            voxelCount: number;
            bbox: { min: [number, number, number]; max: [number, number, number] };
            materialCounts: Record<string, number>;
          }
        | undefined;

      if (args.element) {
        const target = args.element.trim();
        const elementInfo = canvas.elements.find((el) => el.name === target);
        if (!elementInfo) {
          return {
            isError: true,
            output: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: `Element "${target}" not found.`,
                  availableElements: canvas.elements.map((el) => el.name),
                }),
              },
            ],
          };
        }
        const materialCounts: Record<string, number> = {};
        for (const entry of entries) {
          if (entry.element === target) {
            materialCounts[entry.type] = (materialCounts[entry.type] ?? 0) + 1;
          }
        }
        elementDetail = {
          name: elementInfo.name,
          voxelCount: elementInfo.voxelCount,
          bbox: elementInfo.bbox,
          materialCounts,
        };
      }

      const history = args.includeHistory
        ? (state?.history ?? []).map((item) => ({
            revision: item.revision,
            description: item.description,
            voxelCount: item.voxelCount,
            timestamp: item.timestamp,
          }))
        : undefined;

      const payload = {
        revision: state?.revision ?? 0,
        lastDescription: state?.lastDescription ?? null,
        canvas,
        ...(elementDetail ? { elementDetail } : {}),
        ...(history ? { history } : {}),
      };

      return {
        output: [{ type: "text" as const, text: JSON.stringify(payload) }],
        details: {
          kind: "voxel_inspect" as const,
          ...payload,
        },
      };
    },
  });

  const undoTool = defineTool({
    name: VOXEL_UNDO_TOOL_NAME,
    description:
      "Undo recent Minecraft voxel edits by reverting to a previous revision, or clear the entire scene while keeping an undo snapshot.",
    parameters: undoParameters,
    replay: "unsafe",
    executionMode: "sequential",
    execute: async (args, api, context) => {
      const now = api.now();
      if (args.clearAll) {
        const result = await api.commit(async (tx) => {
          const doc = await tx.doc(VoxelSceneDoc, api.conversationId);
          if (doc.entries.length > 0) {
            pushRevisionHistory(doc, doc.lastDescription ?? "Before clear", doc.updatedAt || now, maxHistory);
          }
          doc.revision += 1;
          doc.entries = [];
          doc.lastDescription = "Cleared scene";
          doc.updatedAt = now;
          return { revision: doc.revision, canvas: summarizeSceneEntries(doc.entries) };
        }, context);

        const details: JsonValue = {
          kind: "voxel_undo",
          action: "clear",
          revision: result.revision,
          canvas: result.canvas,
        };
        return {
          output: [{ type: "text" as const, text: JSON.stringify({ status: "cleared", ...result }) }],
          details,
        };
      }

      const steps = Math.max(1, Math.floor(args.steps ?? 1));
      const outcome = await api.commit(async (tx) => {
        const doc = await tx.doc(VoxelSceneDoc, api.conversationId);
        if (doc.history.length === 0) {
          return { reverted: false as const, reason: "No previous revision available to undo." };
        }
        const popCount = Math.min(steps, doc.history.length);
        let restored = doc.history[doc.history.length - 1]!;
        for (let i = 0; i < popCount; i++) {
          restored = doc.history.pop()!;
        }
        doc.revision = restored.revision;
        doc.entries = cloneSceneEntries(restored.entries);
        doc.lastDescription = restored.description;
        doc.updatedAt = now;
        return {
          reverted: true as const,
          revertedSteps: popCount,
          revision: doc.revision,
          description: doc.lastDescription,
          canvas: summarizeSceneEntries(doc.entries),
        };
      }, context);

      if (!outcome.reverted) {
        return {
          isError: true,
          output: [{ type: "text" as const, text: JSON.stringify({ error: outcome.reason }) }],
        };
      }

      const details: JsonValue = {
        kind: "voxel_undo",
        action: "undo",
        revertedSteps: outcome.revertedSteps,
        revision: outcome.revision,
        description: outcome.description,
        canvas: outcome.canvas,
      };
      return {
        output: [{ type: "text" as const, text: JSON.stringify({ status: "reverted", ...details }) }],
        details,
      };
    },
  });

  const materialsTool = defineTool({
    name: VOXEL_MATERIALS_TOOL_NAME,
    description:
      "Browse or search valid Minecraft block material IDs before using them in voxel_execute.",
    parameters: materialsParameters,
    replay: "safe",
    executionMode: "parallel",
    execute: async (args) => {
      if (args.action === "list_categories") {
        const categories = registry.listCategories().map((cat) => ({
          id: cat.id,
          name: cat.name,
          description: cat.description,
        }));
        const payload = { action: "list_categories" as const, totalMaterials: registry.size, categories };
        const details: JsonValue = { kind: "voxel_materials", ...payload };
        return {
          output: [{ type: "text" as const, text: JSON.stringify(payload) }],
          details,
        };
      }

      if (args.action === "by_category") {
        const categoryId = args.categoryId?.trim() ?? "";
        const found = registry.getByCategory(categoryId);
        if (!found) {
          return {
            isError: true,
            output: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: `Category "${categoryId}" not found.`,
                  availableCategories: registry.listCategories().map((cat) => cat.id),
                }),
              },
            ],
          };
        }
        const payload = {
          action: "by_category" as const,
          category: found.category.name,
          materials: found.materials,
        };
        const details: JsonValue = { kind: "voxel_materials", ...payload };
        return {
          output: [{ type: "text" as const, text: JSON.stringify(payload) }],
          details,
        };
      }

      const query = args.query ?? "";
      const limit = args.limit ?? 25;
      const results = registry.search(query, limit);
      const payload = { action: "search" as const, query, count: results.length, results };
      const details: JsonValue = { kind: "voxel_materials", ...payload };
      return {
        output: [{ type: "text" as const, text: JSON.stringify(payload) }],
        details,
      };
    },
  });

  return {
    executeTool,
    inspectTool,
    undoTool,
    materialsTool,
    all: [executeTool, inspectTool, undoTool, materialsTool] as const,
  };
}
