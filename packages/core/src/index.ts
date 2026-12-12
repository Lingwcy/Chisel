export { coreServices, coreFoundation, coreDomainServices } from "./layer.ts";
export { createCore } from "./client.ts";
export type { CoreClient } from "./client.ts";
export type { CoreOptions } from "./layer.ts";
export { CoreError } from "./service/errors.ts";
export { CatalogService } from "./service/catalog/index.ts";
export { ModelCatalogService } from "./service/models/index.ts";
export { ProjectService } from "./service/projects/index.ts";
export { ThreadService } from "./service/threads/index.ts";
export { WorkspaceService } from "./service/workspaces/index.ts";
export { RuntimeSettingsService } from "./service/settings/index.ts";
export { RuntimeSettingsSchema, runtimeSettings } from "./shared/runtime-settings.ts";
export type { RuntimeSettings } from "./shared/runtime-settings.ts";
export type { CoreEnvironment } from "./service/environment.ts";
export type { ThreadMetadata } from "./shared/threads.ts";
export type { ProjectMetadata } from "./shared/projects.ts";
export type { WorkspaceMetadata } from "./shared/workspaces.ts";
export type { ImageAttachment, ImageProcessor } from "./images/types.ts";
export type {
  AgentSnapshot,
  SnapshotResponse,
  InputMode,
  QueuedInput,
  WithdrawnInput,
  OperationAdmission,
  OperationResult,
  RecoveryState,
} from "./agent/protocol.ts";
export {
  createVoxelExtension,
  VoxelSceneDoc,
  VoxelSandbox,
  VoxelAPI,
  MaterialRegistry,
  MATERIAL_CATEGORIES,
  DEFAULT_MATERIAL_IDS,
  defaultMaterialRegistry,
  summarizeSceneEntries,
  lintVoxelScene,
  renderVoxelSlice2D,
  encodeSpongeSchem,
  decodeSpongeSchem,
  encodeLitematic,
  decodeLitematic,
  decodeMinecraftBlueprint,
  VOXEL_EXTENSION_NAME,
  VOXEL_EXECUTE_TOOL_NAME,
  VOXEL_MODULE_TOOL_NAME,
  VOXEL_INSPECT_TOOL_NAME,
  VOXEL_UNDO_TOOL_NAME,
  VOXEL_MATERIALS_TOOL_NAME,
  VOXEL_BLUEPRINT_TOOL_NAME,
} from "./agent/extension/voxel/index.ts";
export type {
  BlueprintFormat,
  BlueprintMetadata,
  DecodedBlueprint,
  VoxelLintReport,
  VoxelSlice2DResult,
} from "./agent/extension/voxel/index.ts";
export type {
  BlockAxis,
  BlockFacing,
  BlockHalf,
  BlockHinge,
  BlockStairShape,
  BlockState,
  BoundingBox,
  CanvasElement,
  CanvasSnapshot,
  MaterialCategory,
  VoxelModule,
  VoxelModuleRotation,
  VoxelModuleTransform,
  VoxelNode,
  VoxelRevisionSnapshot,
  VoxelSceneDocState,
  VoxelSceneEntry,
  VoxelSceneSnapshot,
  VoxelSceneSummary,
  VoxelStats,
  WorldPosition,
  WsTransactionAction,
  WsTransactionPayload,
} from "./shared/voxel.ts";
