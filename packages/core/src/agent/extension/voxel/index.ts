import { defineExtension } from "@eta/agent";
import { createVoxelPromptSection } from "./prompt.ts";
import { createVoxelTools } from "./tools.ts";
import type { VoxelToolsOptions } from "./tools.ts";
import { VoxelSceneDoc, VoxelSceneStoreDoc } from "./state.ts";

export const VOXEL_EXTENSION_NAME = "voxel";

/**
 * Create the `voxel` pi-durable extension providing Minecraft 3D building,
 * dual-modal topological inspection, material lookup, native `.schem`/`.litematic` IO,
 * and industrial-grade compact procedural/SoA-DNA scene persistence.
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
    doc: VoxelSceneStoreDoc,
    legacyDoc: VoxelSceneDoc,
  };
}

export {
  VoxelSceneDoc,
  VoxelSceneStoreDoc,
  cloneCanvasSnapshot,
  cloneSceneEntries,
  isStoreStatePopulated,
  pushCompactRevisionHistory,
  pushRevisionHistory,
  readActiveVoxelStoreState,
  seedStoreDocIfMigrated,
  summarizeSceneEntries,
  MAX_VOXEL_HISTORY,
} from "./state.ts";
export {
  clearVoxelDepsgraphCaches,
  compressPackedBuffer,
  decompressPackedBuffer,
  evaluateAnySceneEntries,
  evaluateModulePacked,
  evaluateStoreStatePacked,
  mergePackedLayers,
  migrateLegacyDocToStoreState,
  transformPackedModuleBuffer,
} from "./packed-storage.ts";
export type { EvaluatedSceneResult } from "./packed-storage.ts";
export { VoxelSandbox } from "./sandbox.ts";
export type { VoxelExecutionResult, VoxelSandboxOptions } from "./sandbox.ts";
export { VoxelAPI, DEFAULT_VOXEL_CONFIG } from "./api/index.ts";
export type {
  Axis3,
  Plane3,
  Point3,
  PointInput,
  RepeatCallback,
  VoxelSandboxConfig,
  BoundsInput,
  Vec3,
  Vec3Input,
  SubBlockFamily,
  SdfNode,
  SdfShadeContext,
  SdfVoxelizeOptions,
  SdfMaterialSpec,
  RMFStation,
  SweepProfilePreset,
  SweepProfileSpec,
  CurveShadeContext,
  CurveMaterialSpec,
  SweepSplineOptions,
  CurveDecoratorContext,
  DecorateSplineOptions,
  MaterialRamp,
  MaterialRampOptions,
  RampSpec,
  WeatherOptions,
  AutoLightOptions,
  ArchNamespace,
  HorizontalFacing,
  Point2D,
  Point2Input,
  RoofStyle,
  RoofOptions,
  TurretRoofOptions,
  FacadeBayKind,
  FacadeFloorSpec,
  FacadeOptions,
  PlaceWindowOptions,
  PlaceDoorOptions,
  StaircaseOptions,
  ArchwayOptions,
  FireplaceOptions,
  ChandelierOptions,
  PhysicsRepairOptions,
  PhysicsRepairReport,
  TerrainNamespace,
  TerrainPreset,
  TerrainGenerateOptions,
  GradeSupportStyle,
  GradeFootprintOptions,
  FloraNamespace,
  TreeSpecies,
  TreeOptions,
  PoissonItemKind,
  PoissonScatterItem,
  PoissonScatterOptions,
  DrapeVinesOptions,
  GeodesicPathOptions,
} from "./api/index.ts";
export {
  MaterialRegistry,
  MATERIAL_CATEGORIES,
  DEFAULT_MATERIAL_IDS,
  defaultMaterialRegistry,
} from "./materials.ts";
export {
  lintVoxelScene,
  renderVoxelSlice2D,
} from "./linter.ts";
export type {
  DoorClearanceIssue,
  FloatingClusterIssue,
  RoofLeakIssue,
  StairHeadroomIssue,
  VoxelLintOptions,
  VoxelLintReport,
  VoxelSlice2DResult,
  VoxelSliceAxis,
  VoxelSliceOptions,
} from "./linter.ts";
export {
  decodeLitematic,
  decodeMinecraftBlueprint,
  decodeNbt,
  decodeSpongeSchem,
  encodeLitematic,
  encodeNbt,
  encodeSpongeSchem,
  formatBlockStateString,
  nbt,
  packLitematicaBitArray,
  parseBlockStateString,
  unpackLitematicaBitArray,
} from "./io/index.ts";
export type {
  BlueprintFormat,
  BlueprintMetadata,
  DecodedBlueprint,
  LitematicExportOptions,
  NbtCompoundTag,
  NbtRoot,
  NbtTag,
  NbtTagType,
} from "./io/index.ts";
export {
  VOXEL_EXECUTE_TOOL_NAME,
  VOXEL_MODULE_TOOL_NAME,
  VOXEL_INSPECT_TOOL_NAME,
  VOXEL_UNDO_TOOL_NAME,
  VOXEL_MATERIALS_TOOL_NAME,
  VOXEL_BLUEPRINT_TOOL_NAME,
} from "./tools.ts";
export {
  assembleSceneEntries,
  compileVoxelModule,
  normalizeModuleId,
  transformModuleEntries,
} from "./modules.ts";
export type { VoxelToolsOptions } from "./tools.ts";
