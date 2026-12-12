import { defineDoc, type ConversationId, type DocumentReader } from "@eta/agent";
import type { Context } from "@earendil-works/chord/context";
import { cloneModulesMap } from "./modules.ts";
import { migrateLegacyDocToStoreState } from "./packed-storage.ts";
import type { VoxelSandbox } from "./sandbox.ts";
import {
  EMPTY_CANVAS_SNAPSHOT,
  packSceneEntries,
  summarizePackedBuffer,
  type CanvasSnapshot,
  type CompactVoxelRevisionSnapshot,
  type VoxelRevisionSnapshot,
  type VoxelSceneDocState,
  type VoxelSceneEntry,
  type VoxelSceneStoreState,
} from "../../../shared/voxel.ts";

export const MAX_VOXEL_HISTORY = 20;

/**
 * Legacy v1 conversation-scoped voxel scene document (`kind: "eta.voxel.scene"`).
 * Retained strictly as a read-only fallback so conversations created prior to the
 * industrial v2 storage upgrade open and migrate transparently without `checkRecordScope` errors.
 */
export const VoxelSceneDoc = defineDoc<VoxelSceneDocState>({
  kind: "eta.voxel.scene",
  version: 1,
  scope: "conversation",
  history: "rewindable",
  fork: "asOf",
  initial: () => ({
    revision: 0,
    entries: [],
    history: [],
    updatedAt: 0,
  }),
  checkpointWhen: () => false,
});

/**
 * Industrial v2 conversation-scoped voxel scene document (`kind: "eta.voxel.scene.v2"`).
 * Uses `history: "latest"` + `checkpointWhen: () => true` so `JsonlStorage` atomically
 * reclaims `doc-<id>.jsonl` on every commit, while storing procedural module scripts
 * and Gzipped SoA binary DNA chunks instead of multi-megabyte JSON voxel arrays.
 */
export const VoxelSceneStoreDoc = defineDoc<VoxelSceneStoreState>({
  kind: "eta.voxel.scene.v2",
  version: 1,
  scope: "conversation",
  history: "latest",
  fork: "current",
  initial: () => ({
    revision: 0,
    canvas: {
      elements: [],
      totalVoxels: 0,
      worldBBox: { min: [0, 0, 0], max: [0, 0, 0] },
    },
    history: [],
    updatedAt: 0,
  }),
  checkpointWhen: () => true,
});

export function cloneSceneEntries(entries: readonly VoxelSceneEntry[]): VoxelSceneEntry[] {
  return entries.map((entry) =>
    entry.state ? { ...entry, state: { ...entry.state } } : { ...entry },
  );
}

export function cloneCanvasSnapshot(canvas: CanvasSnapshot | undefined): CanvasSnapshot {
  if (!canvas) {
    return {
      elements: [],
      totalVoxels: 0,
      worldBBox: { min: [0, 0, 0], max: [0, 0, 0] },
    };
  }
  return {
    totalVoxels: canvas.totalVoxels,
    worldBBox: {
      min: [canvas.worldBBox.min[0], canvas.worldBBox.min[1], canvas.worldBBox.min[2]],
      max: [canvas.worldBBox.max[0], canvas.worldBBox.max[1], canvas.worldBBox.max[2]],
    },
    elements: canvas.elements.map((el) => ({
      id: el.id,
      name: el.name,
      voxelCount: el.voxelCount,
      materials: [...el.materials],
      bbox: {
        min: [el.bbox.min[0], el.bbox.min[1], el.bbox.min[2]],
        max: [el.bbox.max[0], el.bbox.max[1], el.bbox.max[2]],
      },
    })),
  };
}

export function summarizeSceneEntries(entries: readonly VoxelSceneEntry[]): CanvasSnapshot {
  if (entries.length === 0) {
    return cloneCanvasSnapshot(EMPTY_CANVAS_SNAPSHOT);
  }
  return summarizePackedBuffer(packSceneEntries(entries));
}

export function isStoreStatePopulated(
  state: Readonly<VoxelSceneStoreState> | undefined,
): boolean {
  if (!state) return false;
  return (
    state.revision > 0 ||
    state.canvas.totalVoxels > 0 ||
    Boolean(state.packedBase) ||
    Boolean(state.modules && Object.keys(state.modules).length > 0) ||
    state.history.length > 0
  );
}

/**
 * Reads the active v2 `VoxelSceneStoreDoc`, falling back seamlessly to migrating any
 * pre-existing legacy v1 `VoxelSceneDoc` without mutating storage during read-only calls.
 */
export async function readActiveVoxelStoreState(
  reader: DocumentReader,
  conversationId: ConversationId,
  sandbox: VoxelSandbox,
  context: Context,
): Promise<{
  state: VoxelSceneStoreState | undefined;
  migratedFromLegacy: VoxelSceneStoreState | undefined;
}> {
  const v2 = await reader.snapshot(VoxelSceneStoreDoc, conversationId, context);
  if (v2 && isStoreStatePopulated(v2)) {
    return { state: v2 as VoxelSceneStoreState, migratedFromLegacy: undefined };
  }
  const legacy = await reader.snapshot(VoxelSceneDoc, conversationId, context);
  if (
    legacy &&
    (legacy.revision > 0 ||
      legacy.entries.length > 0 ||
      Boolean(legacy.modules && Object.keys(legacy.modules).length > 0))
  ) {
    const migrated = migrateLegacyDocToStoreState(legacy as VoxelSceneDocState, sandbox);
    return { state: migrated, migratedFromLegacy: migrated };
  }
  return { state: v2 as VoxelSceneStoreState | undefined, migratedFromLegacy: undefined };
}

export function seedStoreDocIfMigrated(
  doc: VoxelSceneStoreState,
  migrated: VoxelSceneStoreState | undefined,
): void {
  if (!migrated || isStoreStatePopulated(doc)) return;
  doc.revision = migrated.revision;
  doc.canvas = cloneCanvasSnapshot(migrated.canvas);
  if (migrated.packedBase) doc.packedBase = migrated.packedBase;
  const mods = cloneModulesMap(migrated.modules);
  if (mods) doc.modules = mods;
  if (migrated.moduleOrder) doc.moduleOrder = [...migrated.moduleOrder];
  if (migrated.lastScript) doc.lastScript = migrated.lastScript;
  if (migrated.lastDescription) doc.lastDescription = migrated.lastDescription;
  doc.updatedAt = migrated.updatedAt;
}

export function pushCompactRevisionHistory(
  doc: VoxelSceneStoreState,
  description: string,
  timestamp: number,
  maxHistory = MAX_VOXEL_HISTORY,
): void {
  const clonedModules = cloneModulesMap(doc.modules);
  const snapshot: CompactVoxelRevisionSnapshot = {
    revision: doc.revision,
    description: doc.lastDescription ?? description,
    timestamp,
    voxelCount: doc.canvas?.totalVoxels ?? 0,
    ...(doc.packedBase ? { packedBase: doc.packedBase } : {}),
    ...(clonedModules && Object.keys(clonedModules).length > 0 ? { modules: clonedModules } : {}),
    ...(doc.moduleOrder && doc.moduleOrder.length > 0
      ? { moduleOrder: [...doc.moduleOrder] }
      : {}),
  };
  doc.history.push(snapshot);
  if (doc.history.length > maxHistory) {
    doc.history.splice(0, doc.history.length - maxHistory);
  }
}

export function pushRevisionHistory(
  doc: VoxelSceneDocState,
  description: string,
  timestamp: number,
  maxHistory = MAX_VOXEL_HISTORY,
): void {
  const clonedModules = cloneModulesMap(doc.modules);
  const snapshot: VoxelRevisionSnapshot = {
    revision: doc.revision,
    description: doc.lastDescription ?? description,
    timestamp,
    voxelCount: doc.entries.length,
    entries: cloneSceneEntries(doc.entries),
    ...(doc.baseEntries && doc.baseEntries.length > 0
      ? { baseEntries: cloneSceneEntries(doc.baseEntries) }
      : {}),
    ...(clonedModules && Object.keys(clonedModules).length > 0 ? { modules: clonedModules } : {}),
    ...(doc.moduleOrder && doc.moduleOrder.length > 0
      ? { moduleOrder: [...doc.moduleOrder] }
      : {}),
  };
  doc.history.push(snapshot);
  if (doc.history.length > maxHistory) {
    doc.history.splice(0, doc.history.length - maxHistory);
  }
}
