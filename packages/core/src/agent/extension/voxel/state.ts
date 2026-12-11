import { defineDoc } from "@eta/agent";
import { VoxelAPI } from "./api/index.ts";
import type {
  CanvasSnapshot,
  VoxelRevisionSnapshot,
  VoxelSceneDocState,
  VoxelSceneEntry,
} from "../../../shared/voxel.ts";

export const MAX_VOXEL_HISTORY = 20;

/**
 * Durable conversation-scoped Minecraft voxel scene state.
 * Rewindable and forkable (`asOf`) so branching or rewinding a chat thread
 * preserves and restores the exact building state at that point in time.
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

export function cloneSceneEntries(entries: readonly VoxelSceneEntry[]): VoxelSceneEntry[] {
  return entries.map((entry) =>
    entry.state ? { ...entry, state: { ...entry.state } } : { ...entry },
  );
}

export function summarizeSceneEntries(entries: readonly VoxelSceneEntry[]): CanvasSnapshot {
  const api = new VoxelAPI();
  if (entries.length > 0) api.hydrate(entries);
  return api.getObservationSpace();
}

export function pushRevisionHistory(
  doc: VoxelSceneDocState,
  description: string,
  timestamp: number,
  maxHistory = MAX_VOXEL_HISTORY,
): void {
  const snapshot: VoxelRevisionSnapshot = {
    revision: doc.revision,
    description: doc.lastDescription ?? description,
    timestamp,
    voxelCount: doc.entries.length,
    entries: cloneSceneEntries(doc.entries),
  };
  doc.history.push(snapshot);
  if (doc.history.length > maxHistory) {
    doc.history.splice(0, doc.history.length - maxHistory);
  }
}
