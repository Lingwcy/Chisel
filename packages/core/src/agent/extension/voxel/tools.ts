import type { JsonValue } from "@earendil-works/chord/json";
import { Type } from "typebox";
import { defineTool } from "@eta/agent";
import { VoxelSandbox } from "./sandbox.ts";
import type { VoxelSandboxOptions } from "./sandbox.ts";
import { defaultMaterialRegistry, MaterialRegistry } from "./materials.ts";
import {
  assembleSceneEntries,
  cloneModulesMap,
  compileVoxelModule,
  ensureModuleEntriesHydrated,
  normalizeModuleId,
  normalizeOffset,
  normalizeRotationY,
} from "./modules.ts";
import {
  MAX_VOXEL_HISTORY,
  VoxelSceneDoc,
  cloneSceneEntries,
  pushRevisionHistory,
  summarizeSceneEntries,
} from "./state.ts";

const ObjectOptions = { additionalProperties: false };

export const VOXEL_EXECUTE_TOOL_NAME = "voxel_execute";
export const VOXEL_MODULE_TOOL_NAME = "voxel_module";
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
        description: "If true, clears the existing scene and all modules before running the script.",
      }),
    ),
  },
  ObjectOptions,
);

const moduleParameters = Type.Object(
  {
    action: Type.Union([
      Type.Literal("list"),
      Type.Literal("read"),
      Type.Literal("upsert"),
      Type.Literal("move"),
      Type.Literal("delete"),
    ]),
    moduleId: Type.Optional(
      Type.String({
        description:
          "Stable module identifier (e.g. 'gate', 'teaching_building', 'plaza'). Required for read, upsert, move, and delete.",
      }),
    ),
    name: Type.Optional(
      Type.String({
        description: "Optional display name for the module when upserting.",
      }),
    ),
    description: Type.Optional(
      Type.String({
        description: "Short description of this module or edit step.",
      }),
    ),
    script: Type.Optional(
      Type.String({
        minLength: 1,
        description:
          "JavaScript DSL code in pure local coordinates starting near (0, 0, 0). Required for upsert.",
      }),
    ),
    offset: Type.Optional(
      Type.Array(Type.Number(), {
        minItems: 3,
        maxItems: 3,
        description:
          "World placement offset [x, y, z]. When updating an existing module with upsert, omit to preserve its current offset.",
      }),
    ),
    rotationY: Type.Optional(
      Type.Union([
        Type.Literal(0),
        Type.Literal(90),
        Type.Literal(180),
        Type.Literal(270),
      ]),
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
        description: "If true, clears the entire scene and all modules (this action itself is recorded in undo history).",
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
  const registry =
    options.materialRegistry ?? options.sandbox?.materialRegistry ?? defaultMaterialRegistry;
  const sandbox = new VoxelSandbox({ ...options.sandbox, materialRegistry: registry });
  const maxHistory = options.maxHistory ?? MAX_VOXEL_HISTORY;

  const moduleTool = defineTool({
    name: VOXEL_MODULE_TOOL_NAME,
    description:
      "Manage modular Minecraft building blueprints (`list`, `read`, `upsert`, `move`, `delete`). Each module is written in pure local coordinates (0, 0, 0) and assembled onto the world scene via `offset` and `rotationY`, enabling high-detail sub-buildings and clean targeted refinements without coordinate drift.",
    parameters: moduleParameters,
    replay: "unsafe",
    executionMode: "sequential",
    execute: async (args, api, context) => {
      if (args.action === "list") {
        const state = await api.snapshot(VoxelSceneDoc, api.conversationId, context);
        const modules = state?.modules ?? {};
        const order = state?.moduleOrder ?? Object.keys(modules);
        const list = order
          .map((id) => modules[id])
          .filter((mod): mod is NonNullable<typeof mod> => Boolean(mod))
          .map((mod) => ({
            id: mod.id,
            name: mod.name,
            ...(mod.description ? { description: mod.description } : {}),
            offset: mod.transform.offset,
            rotationY: mod.transform.rotationY ?? 0,
            voxelCount: mod.voxelCount,
            localBBox: mod.localBBox,
            worldBBox: mod.worldBBox,
            updatedAt: mod.updatedAt,
          }));
        const payload = {
          action: "list" as const,
          revision: state?.revision ?? 0,
          moduleCount: list.length,
          modules: list,
        };
        const details: JsonValue = { kind: "voxel_module", ...payload };
        return {
          output: [{ type: "text" as const, text: JSON.stringify(payload) }],
          details,
        };
      }

      if (!args.moduleId || !args.moduleId.trim()) {
        return {
          isError: true,
          output: [
            {
              type: "text" as const,
              text: JSON.stringify({ error: `moduleId is required for action "${args.action}".` }),
            },
          ],
        };
      }

      const moduleId = normalizeModuleId(args.moduleId);

      if (args.action === "read") {
        const state = await api.snapshot(VoxelSceneDoc, api.conversationId, context);
        const mod = state?.modules?.[moduleId];
        if (!mod) {
          return {
            isError: true,
            output: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: `Module "${moduleId}" not found.`,
                  availableModules: state?.moduleOrder ?? Object.keys(state?.modules ?? {}),
                }),
              },
            ],
          };
        }
        const payload = {
          action: "read" as const,
          module: {
            id: mod.id,
            name: mod.name,
            ...(mod.description ? { description: mod.description } : {}),
            offset: mod.transform.offset,
            rotationY: mod.transform.rotationY ?? 0,
            voxelCount: mod.voxelCount,
            localBBox: mod.localBBox,
            worldBBox: mod.worldBBox,
            script: mod.script,
            updatedAt: mod.updatedAt,
          },
        };
        const details: JsonValue = { kind: "voxel_module", ...payload };
        return {
          output: [{ type: "text" as const, text: JSON.stringify(payload) }],
          details,
        };
      }

      const now = api.now();

      if (args.action === "upsert") {
        if (!args.script || !args.script.trim()) {
          return {
            isError: true,
            output: [
              {
                type: "text" as const,
                text: JSON.stringify({ error: 'script is required for action "upsert".' }),
              },
            ],
          };
        }

        const current = await api.snapshot(VoxelSceneDoc, api.conversationId, context);
        const existing = current?.modules?.[moduleId];
        const offset = normalizeOffset(args.offset, existing?.transform.offset ?? [0, 0, 0]);
        const rotationY =
          args.rotationY !== undefined
            ? normalizeRotationY(args.rotationY)
            : (existing?.transform.rotationY ?? 0);
        const description =
          args.description?.trim() ||
          existing?.description ||
          `${existing ? "Update" : "Create"} module "${moduleId}"`;

        const compiled = compileVoxelModule(sandbox, moduleId, args.script, { offset, rotationY }, {
          name: args.name ?? existing?.name ?? moduleId,
          description,
          updatedAt: now,
        });

        const committed = await api.commit(async (tx) => {
          const doc = await tx.doc(VoxelSceneDoc, api.conversationId);
          if (doc.revision > 0 || doc.entries.length > 0) {
            pushRevisionHistory(
              doc,
              doc.lastDescription ?? "Previous state",
              doc.updatedAt || now,
              maxHistory,
            );
          }

          const hasExistingModules = Boolean(doc.modules && Object.keys(doc.modules).length > 0);
          if (!hasExistingModules && doc.entries.length > 0 && !doc.baseEntries) {
            doc.baseEntries = cloneSceneEntries(doc.entries);
          }

          const nextModules = { ...(doc.modules ?? {}), [moduleId]: compiled.module };
          const nextOrder = doc.moduleOrder ? [...doc.moduleOrder] : Object.keys(doc.modules ?? {});
          if (!nextOrder.includes(moduleId)) nextOrder.push(moduleId);

          const nextModuleEntries = ensureModuleEntriesHydrated(doc, sandbox);
          nextModuleEntries[moduleId] = compiled.worldEntries;

          doc.modules = nextModules;
          doc.moduleOrder = nextOrder;
          doc.moduleEntries = nextModuleEntries;
          doc.entries = assembleSceneEntries(doc.baseEntries ?? [], nextOrder, nextModuleEntries);
          doc.revision += 1;
          doc.lastScript = compiled.module.script;
          doc.lastDescription = description;
          doc.updatedAt = now;

          return {
            revision: doc.revision,
            canvas: summarizeSceneEntries(doc.entries),
          };
        }, context);

        const payload = {
          status: "success" as const,
          action: "upsert" as const,
          revision: committed.revision,
          module: {
            id: compiled.module.id,
            name: compiled.module.name,
            offset: compiled.module.transform.offset,
            rotationY: compiled.module.transform.rotationY ?? 0,
            voxelCount: compiled.module.voxelCount,
            localBBox: compiled.module.localBBox,
            worldBBox: compiled.module.worldBBox,
          },
          stats: compiled.stats,
          canvas: committed.canvas,
          ...(compiled.logs.length > 0 ? { logs: compiled.logs } : {}),
        };
        const details: JsonValue = { kind: "voxel_module", ...payload };
        return {
          output: [{ type: "text" as const, text: JSON.stringify(payload) }],
          details,
        };
      }

      if (args.action === "move") {
        const current = await api.snapshot(VoxelSceneDoc, api.conversationId, context);
        const existing = current?.modules?.[moduleId];
        if (!existing) {
          return {
            isError: true,
            output: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: `Module "${moduleId}" not found.`,
                  availableModules: current?.moduleOrder ?? Object.keys(current?.modules ?? {}),
                }),
              },
            ],
          };
        }

        const offset = normalizeOffset(args.offset, existing.transform.offset);
        const rotationY =
          args.rotationY !== undefined
            ? normalizeRotationY(args.rotationY)
            : (existing.transform.rotationY ?? 0);
        const description =
          args.description?.trim() ||
          `Move module "${moduleId}" to [${offset.join(",")}]${rotationY ? ` (rotY=${rotationY}°)` : ""}`;

        const compiled = compileVoxelModule(sandbox, moduleId, existing.script, { offset, rotationY }, {
          name: existing.name,
          description: existing.description,
          updatedAt: now,
        });

        const committed = await api.commit(async (tx) => {
          const doc = await tx.doc(VoxelSceneDoc, api.conversationId);
          pushRevisionHistory(
            doc,
            doc.lastDescription ?? "Previous state",
            doc.updatedAt || now,
            maxHistory,
          );
          const nextModules = { ...(doc.modules ?? {}), [moduleId]: compiled.module };
          const nextOrder = doc.moduleOrder ? [...doc.moduleOrder] : Object.keys(nextModules);
          const nextModuleEntries = ensureModuleEntriesHydrated(doc, sandbox);
          nextModuleEntries[moduleId] = compiled.worldEntries;

          doc.modules = nextModules;
          doc.moduleOrder = nextOrder;
          doc.moduleEntries = nextModuleEntries;
          doc.entries = assembleSceneEntries(doc.baseEntries ?? [], nextOrder, nextModuleEntries);
          doc.revision += 1;
          doc.lastDescription = description;
          doc.updatedAt = now;

          return {
            revision: doc.revision,
            canvas: summarizeSceneEntries(doc.entries),
          };
        }, context);

        const payload = {
          status: "success" as const,
          action: "move" as const,
          revision: committed.revision,
          module: {
            id: compiled.module.id,
            offset: compiled.module.transform.offset,
            rotationY: compiled.module.transform.rotationY ?? 0,
            worldBBox: compiled.module.worldBBox,
          },
          canvas: committed.canvas,
        };
        const details: JsonValue = { kind: "voxel_module", ...payload };
        return {
          output: [{ type: "text" as const, text: JSON.stringify(payload) }],
          details,
        };
      }

      // action === "delete"
      const current = await api.snapshot(VoxelSceneDoc, api.conversationId, context);
      if (!current?.modules?.[moduleId]) {
        return {
          isError: true,
          output: [
            {
              type: "text" as const,
              text: JSON.stringify({
                error: `Module "${moduleId}" not found.`,
                availableModules: current?.moduleOrder ?? Object.keys(current?.modules ?? {}),
              }),
            },
          ],
        };
      }

      const description = args.description?.trim() || `Delete module "${moduleId}"`;
      const committed = await api.commit(async (tx) => {
        const doc = await tx.doc(VoxelSceneDoc, api.conversationId);
        pushRevisionHistory(
          doc,
          doc.lastDescription ?? "Previous state",
          doc.updatedAt || now,
          maxHistory,
        );
        const nextModules = { ...(doc.modules ?? {}) };
        delete nextModules[moduleId];
        const nextOrder = (doc.moduleOrder ?? Object.keys(doc.modules ?? {})).filter(
          (id) => id !== moduleId,
        );
        const nextModuleEntries = ensureModuleEntriesHydrated(doc, sandbox);
        delete nextModuleEntries[moduleId];

        doc.modules = nextModules;
        doc.moduleOrder = nextOrder;
        doc.moduleEntries = nextModuleEntries;
        doc.entries = assembleSceneEntries(doc.baseEntries ?? [], nextOrder, nextModuleEntries);
        doc.revision += 1;
        doc.lastDescription = description;
        doc.updatedAt = now;

        return {
          revision: doc.revision,
          canvas: summarizeSceneEntries(doc.entries),
        };
      }, context);

      const payload = {
        status: "deleted" as const,
        action: "delete" as const,
        moduleId,
        revision: committed.revision,
        canvas: committed.canvas,
      };
      const details: JsonValue = { kind: "voxel_module", ...payload };
      return {
        output: [{ type: "text" as const, text: JSON.stringify(payload) }],
        details,
      };
    },
  });

  const executeTool = defineTool({
    name: VOXEL_EXECUTE_TOOL_NAME,
    description:
      "Execute a JavaScript DSL script against this conversation's durable Minecraft voxel scene. For multi-building or high-detail projects, prefer `voxel_module` so each structure has its own editable local blueprint.",
    parameters: executeParameters,
    replay: "unsafe",
    executionMode: "sequential",
    execute: async (args, api, context) => {
      const current = await api.snapshot(VoxelSceneDoc, api.conversationId, context);
      const baseEntries = args.clearFirst ? [] : (current?.entries ?? []);
      const result = sandbox.execute(args.script, baseEntries);
      const description =
        args.description?.trim() || (args.clearFirst ? "Rebuild scene" : "Update scene");
      const now = api.now();

      const nextRevision = await api.commit(async (tx) => {
        const doc = await tx.doc(VoxelSceneDoc, api.conversationId);
        if (doc.revision > 0 || doc.entries.length > 0) {
          pushRevisionHistory(
            doc,
            doc.lastDescription ?? "Previous state",
            doc.updatedAt || now,
            maxHistory,
          );
        }
        if (args.clearFirst) {
          delete doc.modules;
          delete doc.moduleOrder;
          delete doc.moduleEntries;
          delete doc.baseEntries;
        } else if (!doc.modules || Object.keys(doc.modules).length === 0) {
          doc.baseEntries = result.entries;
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
      "Inspect the current Minecraft voxel scene: total blocks, bounding box, modules, named elements, per-element material counts, and optional undo history.",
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

      const modules = state?.modules ?? {};
      const moduleOrder = state?.moduleOrder ?? Object.keys(modules);
      const moduleSummaries = moduleOrder
        .map((id) => modules[id])
        .filter((mod): mod is NonNullable<typeof mod> => Boolean(mod))
        .map((mod) => ({
          id: mod.id,
          name: mod.name,
          offset: mod.transform.offset,
          rotationY: mod.transform.rotationY ?? 0,
          voxelCount: mod.voxelCount,
          worldBBox: mod.worldBBox,
        }));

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
        ...(moduleSummaries.length > 0 ? { modules: moduleSummaries } : {}),
        ...(elementDetail ? { elementDetail } : {}),
        ...(history ? { history } : {}),
      };

      const details: JsonValue = { kind: "voxel_inspect", ...payload };
      return {
        output: [{ type: "text" as const, text: JSON.stringify(payload) }],
        details,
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
          if (doc.entries.length > 0 || (doc.modules && Object.keys(doc.modules).length > 0)) {
            pushRevisionHistory(
              doc,
              doc.lastDescription ?? "Before clear",
              doc.updatedAt || now,
              maxHistory,
            );
          }
          doc.revision += 1;
          doc.entries = [];
          delete doc.baseEntries;
          delete doc.modules;
          delete doc.moduleOrder;
          delete doc.moduleEntries;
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
        if (restored.baseEntries) doc.baseEntries = cloneSceneEntries(restored.baseEntries);
        else delete doc.baseEntries;
        const restoredModules = cloneModulesMap(restored.modules);
        if (restoredModules) doc.modules = restoredModules;
        else delete doc.modules;
        if (restored.moduleOrder) doc.moduleOrder = [...restored.moduleOrder];
        else delete doc.moduleOrder;
        // Lazily recompiled on next module edit to keep undo history compact.
        delete doc.moduleEntries;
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
      "Browse or search valid Minecraft block material IDs before using them in voxel_module or voxel_execute.",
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
        const payload = {
          action: "list_categories" as const,
          totalMaterials: registry.size,
          categories,
        };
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
    moduleTool,
    executeTool,
    inspectTool,
    undoTool,
    materialsTool,
    all: [moduleTool, executeTool, inspectTool, undoTool, materialsTool] as const,
  };
}
