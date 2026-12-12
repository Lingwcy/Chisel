import type { PackedVoxelBuffer } from "@eta/core/shared/voxel";
import { buildVoxelMeshFromPacked, type VoxelMeshBuildResult } from "./voxel-mesher";

export interface VoxelMesherWorkerRequest {
  readonly jobId: number;
  readonly packed: PackedVoxelBuffer;
}

export interface VoxelMesherWorkerResponse {
  readonly jobId: number;
  readonly mesh: VoxelMeshBuildResult;
}

interface WorkerScope {
  onmessage: ((event: MessageEvent<VoxelMesherWorkerRequest>) => void) | null;
  postMessage: (message: VoxelMesherWorkerResponse, transfer?: Transferable[]) => void;
}

const workerSelf = self as unknown as WorkerScope;

workerSelf.onmessage = (event: MessageEvent<VoxelMesherWorkerRequest>) => {
  const { jobId, packed } = event.data;
  const mesh = buildVoxelMeshFromPacked(packed);

  const transferables: Transferable[] = [
    mesh.opaqueQuads.buffer,
    mesh.translucentQuads.buffer,
    mesh.opaqueBoxes.buffer,
    mesh.translucentBoxes.buffer,
  ];
  for (let i = 0; i < mesh.solidChunks.length; i++) {
    transferables.push(mesh.solidChunks[i]!.bits.buffer);
  }

  workerSelf.postMessage({ jobId, mesh }, transferables);
};
