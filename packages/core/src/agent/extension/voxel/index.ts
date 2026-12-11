import { defineExtension } from "@eta/agent";
import { createVoxelPromptSection } from "./prompt.ts";
import { createVoxelTools } from "./tools.ts";
import type { VoxelToolsOptions } from "./tools.ts";
import { VoxelSceneDoc } from "./state.ts";

export const VOXEL_EXTENSION_NAME = "voxel";

/**
 * Create the `voxel` pi-durable extension providing Minecraft 3D building,
 * inspection, material lookup, and durable undoable scene persistence.
 */
export function createVoxelExtension(options: VoxelToolsOptions = {}) {
  const tools = createVoxelTools(options);
  const promptSection = createVoxelPromptSection();
  const extension = defineExtension({
    name: VOXEL_EXTENSION_NAME,
    tools: [...tools.all],
    sections: [promptSection],
  });
  return {
    extension,
    tools,
    doc: VoxelSceneDoc,
  };
}

export { VoxelSceneDoc, summarizeSceneEntries, MAX_VOXEL_HISTORY } from "./state.ts";
export { VoxelSandbox } from "./sandbox.ts";
export type { VoxelExecutionResult, VoxelSandboxOptions } from "./sandbox.ts";
export { VoxelAPI, DEFAULT_VOXEL_CONFIG } from "./api/index.ts";
export type { Axis3, Plane3, Point3, RepeatCallback, VoxelSandboxConfig } from "./api/index.ts";
export { MaterialRegistry, MATERIAL_CATEGORIES, DEFAULT_MATERIAL_IDS, defaultMaterialRegistry } from "./materials.ts";
export {
  VOXEL_EXECUTE_TOOL_NAME,
  VOXEL_MODULE_TOOL_NAME,
  VOXEL_INSPECT_TOOL_NAME,
  VOXEL_UNDO_TOOL_NAME,
  VOXEL_MATERIALS_TOOL_NAME,
} from "./tools.ts";
export {
  assembleSceneEntries,
  compileVoxelModule,
  normalizeModuleId,
  transformModuleEntries,
} from "./modules.ts";
export type { VoxelToolsOptions } from "./tools.ts";
