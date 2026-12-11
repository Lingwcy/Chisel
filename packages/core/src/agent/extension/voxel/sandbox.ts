import vm from "node:vm";
import { VoxelAPI, DEFAULT_VOXEL_CONFIG } from "./api/index.ts";
import type { VoxelSandboxConfig } from "./api/index.ts";
import { defaultMaterialRegistry, MaterialRegistry } from "./materials.ts";
import type {
  BoundingBox,
  CanvasSnapshot,
  VoxelNode,
  VoxelSceneEntry,
  VoxelStats,
} from "../../../shared/voxel.ts";

export type VoxelSandboxOptions = Partial<VoxelSandboxConfig> & {
  readonly timeoutMs?: number;
  readonly materialRegistry?: MaterialRegistry;
};

export type VoxelExecutionResult = {
  readonly rawScript: string;
  readonly voxels: VoxelNode[];
  readonly entries: VoxelSceneEntry[];
  readonly bbox: BoundingBox;
  readonly canvas: CanvasSnapshot;
  readonly stats: VoxelStats;
  readonly logs: string[];
};

const FORBIDDEN_PATTERNS: ReadonlyArray<{ readonly pattern: RegExp; readonly label: string }> = [
  { pattern: /\bprocess\b/, label: "process" },
  { pattern: /\brequire\s*\(/, label: "require()" },
  { pattern: /\bimport\s*\(/, label: "dynamic import()" },
  { pattern: /\bglobalThis\b/, label: "globalThis" },
  { pattern: /\beval\s*\(/, label: "eval()" },
  { pattern: /\bnew\s+Function\b/, label: "new Function()" },
  { pattern: /\bfetch\s*\(/, label: "fetch()" },
  { pattern: /\bsetTimeout\s*\(/, label: "setTimeout()" },
  { pattern: /\bsetInterval\s*\(/, label: "setInterval()" },
  { pattern: /while\s*\(\s*true\s*\)/, label: "while(true)" },
  { pattern: /for\s*\(\s*;\s*;\s*\)/, label: "for(;;)" },
];

const PUBLIC_VOXEL_METHODS = [
  // Core & coordinates
  "setElementName",
  "setOffset",
  "resetOffset",
  "placeBlock",
  "erase",
  "getBlock",
  "clear",
  "noise",
  // Primitives
  "fill",
  "eraseFill",
  "drawLine",
  "drawCurve",
  "drawBezierCurve",
  // Shapes & architecture
  "drawBox",
  "drawSphere",
  "drawEllipsoid",
  "drawCylinder",
  "drawCone",
  "drawCircle",
  "drawArch",
  "drawTriangle",
  "drawQuad",
  "drawRegularPolygon",
  "drawDome",
  "drawTorus",
  // Interiors
  "drawTable",
  "drawChair",
  "drawShelf",
  "drawWindow",
  "drawSpiralStairs",
  // Transformations & patterns
  "replaceMaterial",
  "copyRegion",
  "mirrorRegion",
  "rotateRegion",
  "repeatLine",
  "repeatGrid",
  "repeatRotate",
  "extrude",
  "drawPattern",
  "scatter",
  "applyPattern",
  "getNormal",
] as const;

const TOP_LEVEL_ALIASES = [
  "setElementName",
  "setOffset",
  "resetOffset",
  "placeBlock",
  "erase",
  "fill",
  "eraseFill",
  "drawLine",
  "drawSphere",
  "drawBox",
] as const;

function stripCodeFences(script: string): string {
  const trimmed = script.trim();
  const match = /^```(?:javascript|js|ts|typescript)?\s*\n([\s\S]*?)\n```$/i.exec(trimmed);
  return match ? match[1]!.trim() : trimmed;
}

function validateScriptStatic(script: string): void {
  if (!script.trim()) {
    throw new Error("Script is empty. Provide JavaScript code calling `voxel.*` methods.");
  }
  for (const { pattern, label } of FORBIDDEN_PATTERNS) {
    if (pattern.test(script)) {
      throw new Error(`Forbidden construct "${label}" is not allowed in voxel scripts.`);
    }
  }
}

/**
 * Isolated Node VM sandbox for executing procedural Minecraft voxel DSL scripts.
 * Hydrates from prior persisted scene entries so edits and removals work across turns.
 */
export class VoxelSandbox {
  private readonly config: VoxelSandboxConfig;
  private readonly timeoutMs: number;

  constructor(options: VoxelSandboxOptions = {}) {
    const registry = options.materialRegistry ?? defaultMaterialRegistry;
    this.timeoutMs = options.timeoutMs ?? 10_000;
    this.config = {
      ...DEFAULT_VOXEL_CONFIG,
      ...options,
      validator: options.validator ?? ((id: string) => registry.isValid(id)),
      suggestMaterial: options.suggestMaterial ?? ((id: string) => registry.suggestSimilar(id)),
    };
  }

  public execute(
    rawScript: string,
    initialEntries: readonly VoxelSceneEntry[] = [],
  ): VoxelExecutionResult {
    const script = stripCodeFences(rawScript);
    validateScriptStatic(script);

    const api = new VoxelAPI(this.config);
    if (initialEntries.length > 0) {
      api.hydrate(initialEntries);
    }

    const boundMethods: Record<string, (...args: never[]) => unknown> = Object.create(null);
    for (const methodName of PUBLIC_VOXEL_METHODS) {
      const fn = api[methodName];
      if (typeof fn === "function") {
        boundMethods[methodName] = fn.bind(api) as (...args: never[]) => unknown;
      }
    }

    const voxelProxy = new Proxy(boundMethods, {
      get(target, prop) {
        if (typeof prop === "string" && Object.prototype.hasOwnProperty.call(target, prop)) {
          return target[prop];
        }
        if (typeof prop === "symbol") return undefined;
        throw new Error(
          `"voxel.${String(prop)}" is not a valid VoxelAPI method. Available methods: ${PUBLIC_VOXEL_METHODS.join(", ")}`,
        );
      },
    });

    const logs: string[] = [];
    const pushLog = (prefix: string, args: unknown[]) => {
      if (logs.length >= 100) return;
      const line = args
        .map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg)))
        .join(" ");
      logs.push(prefix ? `${prefix}: ${line}` : line);
    };

    const sandboxGlobals: Record<string, unknown> = {
      voxel: voxelProxy,
      api: voxelProxy,
      console: {
        log: (...args: unknown[]) => pushLog("", args),
        warn: (...args: unknown[]) => pushLog("WARN", args),
        error: (...args: unknown[]) => pushLog("ERROR", args),
      },
      Math,
      Number,
      String,
      Boolean,
      Array,
      Object,
      Map,
      Set,
      JSON,
    };

    for (const alias of TOP_LEVEL_ALIASES) {
      if (boundMethods[alias]) {
        sandboxGlobals[alias] = boundMethods[alias];
      }
    }

    const context = vm.createContext(sandboxGlobals, {
      codeGeneration: { strings: false, wasm: false },
    });

    const startTime = Date.now();
    try {
      vm.runInContext(script, context, {
        timeout: this.timeoutMs,
        displayErrors: true,
        filename: "voxel-build.js",
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Voxel script execution failed: ${message}`);
    }

    const executionMs = Date.now() - startTime;
    const stats = api.getStats();
    const canvas = api.getObservationSpace();

    return {
      rawScript: script,
      voxels: api.getVoxelBuffer(),
      entries: api.exportEntries(),
      bbox: canvas.worldBBox,
      canvas,
      stats: {
        ...stats,
        executionMs,
        warnings: [],
      },
      logs,
    };
  }
}
