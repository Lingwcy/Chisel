import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import type { JsonValue } from "@earendil-works/chord/json";
import { Type } from "typebox";
import { defineTool } from "@eta/agent";
import { VoxelSandbox } from "./sandbox.ts";
import type { VoxelSandboxOptions } from "./sandbox.ts";
import { defaultMaterialRegistry, MaterialRegistry } from "./materials.ts";
import { lintVoxelScene, renderVoxelSlice2D } from "./linter.ts";
import {
  decodeMinecraftBlueprint,
  encodeLitematic,
  encodeSpongeSchem,
  type BlueprintFormat,
} from "./io/index.ts";
import {
  cloneModulesMap,
  normalizeModuleId,
  normalizeOffset,
  normalizeRotationY,
} from "./modules.ts";
import {
  compressPackedBuffer,
  decompressPackedBuffer,
  evaluateModulePacked,
  evaluateStoreStatePacked,
  mergePackedLayers,
} from "./packed-storage.ts";
import {
  MAX_VOXEL_HISTORY,
  VoxelSceneStoreDoc,
  cloneCanvasSnapshot,
  pushCompactRevisionHistory,
  readActiveVoxelStoreState,
  seedStoreDocIfMigrated,
} from "./state.ts";
import {
  EMPTY_CANVAS_SNAPSHOT,
  packSceneEntries,
  unpackVoxelBuffer,
  type VoxelSceneEntry,
} from "../../../shared/voxel.ts";

const ObjectOptions = { additionalProperties: false };

export const VOXEL_EXECUTE_TOOL_NAME = "voxel_execute";
export const VOXEL_MODULE_TOOL_NAME = "voxel_module";
export const VOXEL_INSPECT_TOOL_NAME = "voxel_inspect";
export const VOXEL_UNDO_TOOL_NAME = "voxel_undo";
export const VOXEL_MATERIALS_TOOL_NAME = "voxel_materials";
export const VOXEL_BLUEPRINT_TOOL_NAME = "voxel_blueprint";

const executeParameters = Type.Object(
  {
    script: Type.String({
      minLength: 1,
      description:
        "JavaScript DSL code calling `voxel.*` methods to build or edit the Minecraft structure.",
    }),
    description: Type.Optional(
      Type.String({
        description:
          "Short human-readable summary of this build or edit step (stored in undo history).",
      }),
    ),
    clearFirst: Type.Optional(
      Type.Boolean({
        description:
          "If true, clears the existing scene and all modules before running the script.",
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
    runLint: Type.Optional(
      Type.Boolean({
        description:
          "If true, runs 3D topological & architectural diagnostics (floating blocks, roof leaks, obstructed doors, stair headroom, walkable floor reachability).",
      }),
    ),
    sliceAxis: Type.Optional(
      Type.Union([Type.Literal("y"), Type.Literal("x"), Type.Literal("z")], {
        description:
          "Optional 2D coordinate-labeled slice axis: 'y' for horizontal floor plan, 'x' or 'z' for vertical architectural cross-section.",
      }),
    ),
    sliceCoord: Type.Optional(
      Type.Number({
        description:
          "Coordinate along `sliceAxis` (e.g. floor Y+1 or center X/Z). Providing `sliceCoord` without `sliceAxis` defaults to horizontal floor slice 'y'.",
      }),
    ),
    maxSliceSize: Type.Optional(
      Type.Number({
        minimum: 16,
        maximum: 120,
        description: "Maximum 2D slice grid width/height before stride downsampling (default 64).",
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
        description:
          "If true, clears the entire scene and all modules (this action itself is recorded in undo history).",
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

const blueprintParameters = Type.Object(
  {
    action: Type.Union([Type.Literal("export"), Type.Literal("import")]),
    filePath: Type.String({
      minLength: 1,
      description:
        "Target or source file path ending in `.schem` (Sponge Schematic v2/v3) or `.litematic` (Litematica blueprint).",
    }),
    format: Type.Optional(
      Type.Union([Type.Literal("schem"), Type.Literal("litematic")], {
        description: "Optional explicit format (inferred from file extension when omitted).",
      }),
    ),
    name: Type.Optional(
      Type.String({
        description: "Optional blueprint title stored in Metadata when exporting.",
      }),
    ),
    author: Type.Optional(
      Type.String({
        description: "Optional author stored in Metadata when exporting (default 'Chisel').",
      }),
    ),
    description: Type.Optional(
      Type.String({
        description: "Optional description stored in Metadata or undo history.",
      }),
    ),
    clearFirst: Type.Optional(
      Type.Boolean({
        description:
          "When importing, if true, replaces the current scene instead of merging onto it (default false).",
      }),
    ),
    offset: Type.Optional(
      Type.Array(Type.Number(), {
        minItems: 3,
        maxItems: 3,
        description: "Optional world placement offset [x, y, z] applied when importing.",
      }),
    ),
    elementPrefix: Type.Optional(
      Type.String({
        description:
          "Optional element/group prefix applied to imported regions so multiple imported blueprints stay cleanly separated.",
      }),
    ),
  },
  ObjectOptions,
);

export type VoxelToolsOptions = {
  readonly sandbox?: VoxelSandboxOptions;
  readonly materialRegistry?: MaterialRegistry;
  readonly maxHistory?: number;
  readonly cwd?: string;
  readonly deniedRoots?: ReadonlyArray<string>;
};

function resolveBlueprintPath(
  rawPath: string,
  cwd: string,
  deniedRoots: ReadonlyArray<string>,
): string {
  const trimmed = rawPath.trim();
  const expanded =
    trimmed.startsWith("~/") && process.env.HOME
      ? join(process.env.HOME, trimmed.slice(2))
      : trimmed;
  const resolved = resolve(cwd, expanded);
  for (const denied of deniedRoots) {
    const cleanDenied = resolve(denied);
    if (resolved === cleanDenied || resolved.startsWith(`${cleanDenied}/`)) {
      throw new Error(`Access to protected path "${rawPath}" is not permitted.`);
    }
  }
  return resolved;
}

function inferBlueprintFormat(filePath: string, explicit?: BlueprintFormat): BlueprintFormat {
  if (explicit === "schem" || explicit === "litematic") return explicit;
  const ext = extname(filePath).toLowerCase();
  if (ext === ".litematic") return "litematic";
  return "schem";
}

export function createVoxelTools(options: VoxelToolsOptions = {}) {
  const registry =
    options.materialRegistry ?? options.sandbox?.materialRegistry ?? defaultMaterialRegistry;
  const sandbox = new VoxelSandbox({ ...options.sandbox, materialRegistry: registry });
  const maxHistory = options.maxHistory ?? MAX_VOXEL_HISTORY;
  const baseCwd = options.cwd ?? process.cwd();
  const deniedRoots = options.deniedRoots ?? [];

  const moduleTool = defineTool({
    name: VOXEL_MODULE_TOOL_NAME,
    description:
      "Manage modular Minecraft building blueprints (`list`, `read`, `upsert`, `move`, `delete`). Each module is written in pure local coordinates (0, 0, 0) and assembled onto the world scene via `offset` and `rotationY`, enabling high-detail sub-buildings and clean targeted refinements without coordinate drift.",
    parameters: moduleParameters,
    replay: "unsafe",
    executionMode: "sequential",
    execute: async (args, api, context) => {
      if (args.action === "list") {
        const { state } = await readActiveVoxelStoreState(
          api,
          api.conversationId,
          sandbox,
          context,
        );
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
        const { state } = await readActiveVoxelStoreState(
          api,
          api.conversationId,
          sandbox,
          context,
        );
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
      const { state: current, migratedFromLegacy } = await readActiveVoxelStoreState(
        api,
        api.conversationId,
        sandbox,
        context,
      );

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

        // Always execute fresh on explicit upsert so syntax/material diagnostics & logs are reported accurately
        const compiled = evaluateModulePacked(
          sandbox,
          moduleId,
          args.script,
          { offset, rotationY },
          {
            name: args.name ?? existing?.name ?? moduleId,
            description,
            updatedAt: now,
          },
          true,
        );

        const committed = await api.commit(async (tx) => {
          const doc = await tx.doc(VoxelSceneStoreDoc, api.conversationId);
          seedStoreDocIfMigrated(doc, migratedFromLegacy);

          if (doc.revision > 0 || doc.canvas.totalVoxels > 0) {
            pushCompactRevisionHistory(
              doc,
              doc.lastDescription ?? "Previous state",
              doc.updatedAt || now,
              maxHistory,
            );
          }

          const nextModules = {
            ...(cloneModulesMap(doc.modules) ?? {}),
            [moduleId]: compiled.module,
          };
          const nextOrder = doc.moduleOrder
            ? [...doc.moduleOrder]
            : Object.keys(doc.modules ?? {});
          if (!nextOrder.includes(moduleId)) nextOrder.push(moduleId);

          const evaluated = evaluateStoreStatePacked(
            {
              packedBase: doc.packedBase,
              modules: nextModules,
              moduleOrder: nextOrder,
            },
            sandbox,
          );

          doc.modules = nextModules;
          doc.moduleOrder = nextOrder;
          doc.canvas = cloneCanvasSnapshot(evaluated.canvas);
          doc.revision += 1;
          doc.lastScript = compiled.module.script;
          doc.lastDescription = description;
          doc.updatedAt = now;

          return {
            revision: doc.revision,
            canvas: evaluated.canvas,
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

        // Hits localScriptCache directly — transforms coordinates in < 0.5 ms without re-running JS sandbox!
        const compiled = evaluateModulePacked(
          sandbox,
          moduleId,
          existing.script,
          { offset, rotationY },
          {
            name: existing.name,
            description: existing.description,
            updatedAt: now,
          },
        );

        const committed = await api.commit(async (tx) => {
          const doc = await tx.doc(VoxelSceneStoreDoc, api.conversationId);
          seedStoreDocIfMigrated(doc, migratedFromLegacy);

          pushCompactRevisionHistory(
            doc,
            doc.lastDescription ?? "Previous state",
            doc.updatedAt || now,
            maxHistory,
          );
          const nextModules = {
            ...(cloneModulesMap(doc.modules) ?? {}),
            [moduleId]: compiled.module,
          };
          const nextOrder = doc.moduleOrder ? [...doc.moduleOrder] : Object.keys(nextModules);
          const evaluated = evaluateStoreStatePacked(
            {
              packedBase: doc.packedBase,
              modules: nextModules,
              moduleOrder: nextOrder,
            },
            sandbox,
          );

          doc.modules = nextModules;
          doc.moduleOrder = nextOrder;
          doc.canvas = cloneCanvasSnapshot(evaluated.canvas);
          doc.revision += 1;
          doc.lastDescription = description;
          doc.updatedAt = now;

          return {
            revision: doc.revision,
            canvas: evaluated.canvas,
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
        const doc = await tx.doc(VoxelSceneStoreDoc, api.conversationId);
        seedStoreDocIfMigrated(doc, migratedFromLegacy);

        pushCompactRevisionHistory(
          doc,
          doc.lastDescription ?? "Previous state",
          doc.updatedAt || now,
          maxHistory,
        );
        const nextModules = cloneModulesMap(doc.modules) ?? {};
        delete nextModules[moduleId];
        const nextOrder = (doc.moduleOrder ?? Object.keys(doc.modules ?? {})).filter(
          (id) => id !== moduleId,
        );
        const evaluated = evaluateStoreStatePacked(
          {
            packedBase: doc.packedBase,
            modules: nextModules,
            moduleOrder: nextOrder,
          },
          sandbox,
        );

        if (Object.keys(nextModules).length > 0) {
          doc.modules = nextModules;
          doc.moduleOrder = nextOrder;
        } else {
          delete doc.modules;
          delete doc.moduleOrder;
        }
        doc.canvas = cloneCanvasSnapshot(evaluated.canvas);
        doc.revision += 1;
        doc.lastDescription = description;
        doc.updatedAt = now;

        return {
          revision: doc.revision,
          canvas: evaluated.canvas,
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
      const { state: current, migratedFromLegacy } = await readActiveVoxelStoreState(
        api,
        api.conversationId,
        sandbox,
        context,
      );
      const currentEvaluated = args.clearFirst
        ? undefined
        : evaluateStoreStatePacked(current, sandbox);
      const initialEntries = currentEvaluated ? unpackVoxelBuffer(currentEvaluated.packed) : [];
      const result = sandbox.execute(args.script, initialEntries);
      const packedResult = packSceneEntries(result.entries);
      const compressedResult = compressPackedBuffer(packedResult);

      const description =
        args.description?.trim() || (args.clearFirst ? "Rebuild scene" : "Update scene");
      const now = api.now();

      const nextRevision = await api.commit(async (tx) => {
        const doc = await tx.doc(VoxelSceneStoreDoc, api.conversationId);
        seedStoreDocIfMigrated(doc, migratedFromLegacy);

        if (doc.revision > 0 || doc.canvas.totalVoxels > 0) {
          pushCompactRevisionHistory(
            doc,
            doc.lastDescription ?? "Previous state",
            doc.updatedAt || now,
            maxHistory,
          );
        }
        // `voxel_execute` operates directly on the unified world buffer, baking the result into `packedBase`
        delete doc.modules;
        delete doc.moduleOrder;
        if (compressedResult) doc.packedBase = compressedResult;
        else delete doc.packedBase;

        doc.canvas = cloneCanvasSnapshot(result.canvas);
        doc.revision += 1;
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
      "Inspect and verify the current Minecraft voxel scene: total blocks, bounding box, modules, named elements, optional 3D topological & walkability linter (`runLint: true`), and optional 2D coordinate-labeled floor plan or cross-section slice (`sliceAxis`, `sliceCoord`).",
    parameters: inspectParameters,
    replay: "safe",
    executionMode: "parallel",
    execute: async (args, api, context) => {
      const { state } = await readActiveVoxelStoreState(
        api,
        api.conversationId,
        sandbox,
        context,
      );
      const canvas = state?.canvas ?? EMPTY_CANVAS_SNAPSHOT;
      const needsEvaluatedGeometry =
        Boolean(args.element) ||
        Boolean(args.runLint) ||
        args.sliceAxis !== undefined ||
        args.sliceCoord !== undefined;

      const evaluated = needsEvaluatedGeometry
        ? evaluateStoreStatePacked(state, sandbox)
        : undefined;

      let elementDetail:
        | {
            name: string;
            voxelCount: number;
            bbox: { min: [number, number, number]; max: [number, number, number] };
            materialCounts: Record<string, number>;
          }
        | undefined;

      if (args.element && evaluated) {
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
        const { packed } = evaluated;
        const targetElIdx = packed.elements.indexOf(target);
        if (targetElIdx >= 0) {
          const counts = new Int32Array(packed.palette.length);
          for (let i = 0; i < packed.count; i++) {
            if (packed.elementIds[i] === targetElIdx) {
              const p = packed.paletteIds[i]!;
              counts[p] = counts[p]! + 1;
            }
          }
          for (let p = 0; p < packed.palette.length; p++) {
            if (counts[p]! > 0) {
              materialCounts[packed.palette[p]!] = counts[p]!;
            }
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

      const unpackedForAnalysis =
        evaluated &&
        (Boolean(args.runLint) || args.sliceAxis !== undefined || args.sliceCoord !== undefined)
          ? unpackVoxelBuffer(evaluated.packed)
          : undefined;

      const lint =
        args.runLint && unpackedForAnalysis ? lintVoxelScene(unpackedForAnalysis) : undefined;
      const slice2D =
        (args.sliceAxis !== undefined || args.sliceCoord !== undefined) && unpackedForAnalysis
          ? renderVoxelSlice2D(unpackedForAnalysis, {
              axis: args.sliceAxis ?? "y",
              coord: args.sliceCoord,
              maxGridSize: args.maxSliceSize,
            })
          : undefined;

      const payload = {
        revision: state?.revision ?? 0,
        lastDescription: state?.lastDescription ?? null,
        canvas,
        ...(moduleSummaries.length > 0 ? { modules: moduleSummaries } : {}),
        ...(elementDetail ? { elementDetail } : {}),
        ...(lint
          ? {
              lint: {
                passed: lint.passed,
                summary: lint.summary,
                totalVoxels: lint.totalVoxels,
                groundedVoxels: lint.groundedVoxels,
                floatingVoxelCount: lint.floatingVoxelCount,
                floatingClusters: [...lint.floatingClusters],
                roofLeakCount: lint.roofLeakCount,
                roofLeaks: [...lint.roofLeaks],
                doorIssues: [...lint.doorIssues],
                stairHeadroomIssues: [...lint.stairHeadroomIssues],
                walkableFloorCells: lint.walkableFloorCells,
                unreachableDoors: lint.unreachableDoors.map((d) => [d[0], d[1], d[2]]),
              },
            }
          : {}),
        ...(slice2D
          ? {
              slice2D: {
                axis: slice2D.axis,
                coord: slice2D.coord,
                stride: slice2D.stride,
                horizontalAxis: slice2D.horizontalAxis,
                verticalAxis: slice2D.verticalAxis,
                rangeH: [slice2D.rangeH[0], slice2D.rangeH[1]],
                rangeV: [slice2D.rangeV[0], slice2D.rangeV[1]],
                legend: { ...slice2D.legend },
                grid: slice2D.grid,
              },
            }
          : {}),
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
      const { migratedFromLegacy } = await readActiveVoxelStoreState(
        api,
        api.conversationId,
        sandbox,
        context,
      );

      if (args.clearAll) {
        const result = await api.commit(async (tx) => {
          const doc = await tx.doc(VoxelSceneStoreDoc, api.conversationId);
          seedStoreDocIfMigrated(doc, migratedFromLegacy);

          if (
            doc.canvas.totalVoxels > 0 ||
            Boolean(doc.packedBase) ||
            (doc.modules && Object.keys(doc.modules).length > 0)
          ) {
            pushCompactRevisionHistory(
              doc,
              doc.lastDescription ?? "Before clear",
              doc.updatedAt || now,
              maxHistory,
            );
          }
          doc.revision += 1;
          delete doc.packedBase;
          delete doc.modules;
          delete doc.moduleOrder;
          doc.canvas = cloneCanvasSnapshot(EMPTY_CANVAS_SNAPSHOT);
          doc.lastDescription = "Cleared scene";
          doc.updatedAt = now;
          return { revision: doc.revision, canvas: doc.canvas };
        }, context);

        const details: JsonValue = {
          kind: "voxel_undo",
          action: "clear",
          revision: result.revision,
          canvas: result.canvas,
        };
        return {
          output: [
            { type: "text" as const, text: JSON.stringify({ status: "cleared", ...result }) },
          ],
          details,
        };
      }

      const steps = Math.max(1, Math.floor(args.steps ?? 1));
      const outcome = await api.commit(async (tx) => {
        const doc = await tx.doc(VoxelSceneStoreDoc, api.conversationId);
        seedStoreDocIfMigrated(doc, migratedFromLegacy);

        if (doc.history.length === 0) {
          return { reverted: false as const, reason: "No previous revision available to undo." };
        }
        const popCount = Math.min(steps, doc.history.length);
        let restored = doc.history[doc.history.length - 1]!;
        for (let i = 0; i < popCount; i++) {
          restored = doc.history.pop()!;
        }

        doc.revision = restored.revision;
        if (restored.packedBase) doc.packedBase = restored.packedBase;
        else delete doc.packedBase;

        const restoredModules = cloneModulesMap(restored.modules);
        if (restoredModules) doc.modules = restoredModules;
        else delete doc.modules;

        if (restored.moduleOrder) doc.moduleOrder = [...restored.moduleOrder];
        else delete doc.moduleOrder;

        const evaluated = evaluateStoreStatePacked(
          {
            packedBase: restored.packedBase,
            modules: restoredModules,
            moduleOrder: restored.moduleOrder,
          },
          sandbox,
        );
        doc.canvas = cloneCanvasSnapshot(evaluated.canvas);
        doc.lastDescription = restored.description;
        doc.updatedAt = now;

        return {
          reverted: true as const,
          revertedSteps: popCount,
          revision: doc.revision,
          description: doc.lastDescription,
          canvas: evaluated.canvas,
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
        output: [
          { type: "text" as const, text: JSON.stringify({ status: "reverted", ...details }) },
        ],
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

  const blueprintTool = defineTool({
    name: VOXEL_BLUEPRINT_TOOL_NAME,
    description:
      "Natively import or export Minecraft binary blueprint files (`.schem` Sponge v2/v3 for WorldEdit/Axiom and `.litematic` for Litematica) with full BlockState preservation and multi-region support.",
    parameters: blueprintParameters,
    replay: "unsafe",
    executionMode: "sequential",
    execute: async (args, api, context) => {
      const targetPath = resolveBlueprintPath(args.filePath, baseCwd, deniedRoots);

      if (args.action === "export") {
        const { state } = await readActiveVoxelStoreState(
          api,
          api.conversationId,
          sandbox,
          context,
        );
        const evaluated = evaluateStoreStatePacked(state, sandbox);
        if (evaluated.packed.count === 0) {
          return {
            isError: true,
            output: [
              {
                type: "text" as const,
                text: JSON.stringify({ error: "Cannot export an empty voxel scene (0 blocks)." }),
              },
            ],
          };
        }

        const entries = unpackVoxelBuffer(evaluated.packed);
        const format = inferBlueprintFormat(targetPath, args.format);
        const bytes =
          format === "litematic"
            ? encodeLitematic(entries, {
                name: args.name ?? state?.lastDescription ?? "Chisel Blueprint",
                author: args.author ?? "Chisel",
                description: args.description,
              })
            : encodeSpongeSchem(entries, {
                name: args.name ?? state?.lastDescription ?? "Chisel Build",
                author: args.author ?? "Chisel",
                description: args.description,
              });

        await mkdir(dirname(targetPath), { recursive: true });
        await writeFile(targetPath, bytes);

        const payload = {
          status: "exported" as const,
          action: "export" as const,
          format,
          filePath: targetPath,
          byteSize: bytes.byteLength,
          voxelCount: entries.length,
          revision: state?.revision ?? 0,
        };
        const details: JsonValue = { kind: "voxel_blueprint", ...payload };
        return {
          output: [{ type: "text" as const, text: JSON.stringify(payload) }],
          details,
        };
      }

      // action === "import"
      const rawBytes = new Uint8Array(await readFile(targetPath));
      const decoded = decodeMinecraftBlueprint(
        rawBytes,
        args.format ? `.${args.format}` : targetPath,
        registry,
      );
      const [ox, oy, oz] = normalizeOffset(args.offset, [0, 0, 0]);
      const prefix = args.elementPrefix?.trim();

      const shiftedEntries: VoxelSceneEntry[] = decoded.entries.map((e) => ({
        ...e,
        x: e.x + ox,
        y: e.y + oy,
        z: e.z + oz,
        element: prefix ? `${prefix}/${e.element}` : e.element,
      }));
      const importedPacked = packSceneEntries(shiftedEntries);

      const now = api.now();
      const description =
        args.description?.trim() ||
        `Import ${decoded.format} "${decoded.name}" (${shiftedEntries.length} blocks)`;

      const { migratedFromLegacy } = await readActiveVoxelStoreState(
        api,
        api.conversationId,
        sandbox,
        context,
      );

      const committed = await api.commit(async (tx) => {
        const doc = await tx.doc(VoxelSceneStoreDoc, api.conversationId);
        seedStoreDocIfMigrated(doc, migratedFromLegacy);

        if (doc.revision > 0 || doc.canvas.totalVoxels > 0) {
          pushCompactRevisionHistory(
            doc,
            doc.lastDescription ?? "Previous state",
            doc.updatedAt || now,
            maxHistory,
          );
        }

        let nextPackedBase: string | undefined;
        if (args.clearFirst) {
          delete doc.modules;
          delete doc.moduleOrder;
          nextPackedBase = compressPackedBuffer(importedPacked);
        } else {
          const prevBase = decompressPackedBuffer(doc.packedBase);
          const mergedBase =
            prevBase.count > 0 ? mergePackedLayers([prevBase, importedPacked]) : importedPacked;
          nextPackedBase = compressPackedBuffer(mergedBase);
        }

        if (nextPackedBase) doc.packedBase = nextPackedBase;
        else delete doc.packedBase;

        const evaluated = evaluateStoreStatePacked(
          {
            packedBase: nextPackedBase,
            modules: doc.modules,
            moduleOrder: doc.moduleOrder,
          },
          sandbox,
        );
        doc.canvas = cloneCanvasSnapshot(evaluated.canvas);
        doc.revision += 1;
        doc.lastDescription = description;
        doc.updatedAt = now;
        return {
          revision: doc.revision,
          canvas: evaluated.canvas,
        };
      }, context);

      const payload = {
        status: "imported" as const,
        action: "import" as const,
        format: decoded.format,
        filePath: targetPath,
        name: decoded.name,
        ...(decoded.author ? { author: decoded.author } : {}),
        size: [decoded.size[0], decoded.size[1], decoded.size[2]],
        importedVoxels: shiftedEntries.length,
        regions: decoded.regionNames,
        revision: committed.revision,
        canvas: committed.canvas,
      };
      const details: JsonValue = { kind: "voxel_blueprint", ...payload };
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
    blueprintTool,
    all: [
      moduleTool,
      executeTool,
      inspectTool,
      undoTool,
      materialsTool,
      blueprintTool,
    ] as const,
  };
}
