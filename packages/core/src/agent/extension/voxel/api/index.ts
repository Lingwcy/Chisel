import { VoxelTransformations } from "./transformations.ts";

/**
 * VoxelAPI: Unified Minecraft procedural building engine.
 * Hierarchy: VoxelCore -> VoxelPrimitives -> VoxelShapes -> VoxelInteriors -> VoxelTransformations.
 */
export class VoxelAPI extends VoxelTransformations {}

export { DEFAULT_VOXEL_CONFIG } from "./core.ts";
export type { Axis3, Plane3, Point3, RepeatCallback, VoxelSandboxConfig } from "./core.ts";
