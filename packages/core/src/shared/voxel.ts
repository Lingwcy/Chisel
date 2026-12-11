export type BlockFacing = "north" | "south" | "east" | "west" | "up" | "down";
export type BlockHalf = "top" | "bottom";

export type BlockState = {
  facing?: BlockFacing;
  half?: BlockHalf;
  waterlogged?: boolean;
  open?: boolean;
  powered?: boolean;
};

export type VoxelNode = {
  x: number;
  y: number;
  z: number;
  type: string;
  state?: BlockState;
};

export type BoundingBox = {
  min: [number, number, number];
  max: [number, number, number];
};

export type VoxelStats = {
  voxelCount: number;
  uniqueBlockTypes: number;
  executionMs: number;
  warnings: string[];
};

export type CanvasElement = {
  id: string;
  name: string;
  bbox: BoundingBox;
  voxelCount: number;
  materials: string[];
};

export type CanvasSnapshot = {
  elements: CanvasElement[];
  totalVoxels: number;
  worldBBox: BoundingBox;
};

export type MaterialCategory = {
  id: string;
  name: string;
  description: string;
  keywords: string[];
};

export type VoxelSceneEntry = {
  x: number;
  y: number;
  z: number;
  type: string;
  element: string;
  state?: BlockState;
};

export type VoxelModuleRotation = 0 | 90 | 180 | 270;

export type VoxelModuleTransform = {
  offset: [number, number, number];
  rotationY?: VoxelModuleRotation;
};

export type VoxelModule = {
  id: string;
  name: string;
  description?: string;
  script: string;
  transform: VoxelModuleTransform;
  voxelCount: number;
  localBBox: BoundingBox;
  worldBBox: BoundingBox;
  updatedAt: number;
};

export type VoxelRevisionSnapshot = {
  revision: number;
  description: string;
  timestamp: number;
  voxelCount: number;
  entries: VoxelSceneEntry[];
  baseEntries?: VoxelSceneEntry[];
  modules?: Record<string, VoxelModule>;
  moduleOrder?: string[];
};

export type VoxelSceneDocState = {
  revision: number;
  entries: VoxelSceneEntry[];
  history: VoxelRevisionSnapshot[];
  baseEntries?: VoxelSceneEntry[];
  modules?: Record<string, VoxelModule>;
  moduleOrder?: string[];
  moduleEntries?: Record<string, VoxelSceneEntry[]>;
  lastScript?: string;
  lastDescription?: string;
  updatedAt: number;
};

export type VoxelSceneSummary = {
  revision: number;
  voxelCount: number;
  canvas: CanvasSnapshot;
  lastDescription?: string;
  updatedAt: number;
};

export type VoxelSceneSnapshot = {
  revision: number;
  entries: VoxelSceneEntry[];
  canvas: CanvasSnapshot;
  lastDescription?: string;
  updatedAt: number;
};

export type WorldPosition = {
  x: number;
  y: number;
  z: number;
};

export type WsTransactionAction = "INJECT" | "UNDO" | "CANCEL";

export type WsTransactionPayload = {
  action: WsTransactionAction;
  transactionId: string;
  worldName: string;
  originPos: WorldPosition;
  voxels?: VoxelNode[];
};
