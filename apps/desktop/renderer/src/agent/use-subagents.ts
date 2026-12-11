import { useEffect, useState } from "react";
import type { SubagentSummary } from "@eta/core/shared/subagents";
import type { VoxelSceneSummary } from "@eta/core/shared/voxel";

const ACTIVE_TOOL_STATUSES = new Set(["generating", "pending", "running", "waiting"]);

/** Share the inspector observation; streamed tokens never invalidate workspace diffs or re-render the shell. */
export function useSubagents(threadId?: string, version = 0) {
  const [binding, setBinding] = useState<{
    threadId: string;
    agents: readonly SubagentSummary[];
    revision: number;
    voxelScene?: VoxelSceneSummary;
    voxelBuilding: boolean;
    voxelToolName?: string;
  }>();
  useEffect(() => {
    if (!threadId) return;
    let disposed = false;
    let stamp: string | undefined;
    let stateStamp: string | undefined;
    let revision = 0;
    const unsubscribe = window.eta.subscribe(threadId, (event) => {
      if (!disposed && event.type === "snapshot") {
        const snapshot = event.value.snapshot;
        const agents = snapshot.subagents ?? [];
        const runningTools = snapshot.operation?.runningTools ?? [];
        const activeVoxelTool = runningTools.find(
          (tool) => tool.toolName.startsWith("voxel_") && ACTIVE_TOOL_STATUSES.has(tool.status),
        );
        const nextStamp = JSON.stringify([
          snapshot.lastResult?.operationId,
          snapshot.lastResult?.endedAt,
          snapshot.operation?.id,
          runningTools
            .filter((tool) =>
              ["edit", "write", "bash", "powershell", "codemode"].includes(tool.toolName),
            )
            .map((tool) => [tool.taskId ?? tool.toolCallId, tool.status]),
          agents.map((agent) => [agent.path, agent.status]),
        ]);
        if (stamp !== undefined && stamp !== nextStamp) revision++;
        stamp = nextStamp;

        const voxelScene = snapshot.voxelScene;
        const voxelBuilding = Boolean(activeVoxelTool);
        const voxelToolName = activeVoxelTool?.toolName;
        const nextStateStamp = JSON.stringify([
          revision,
          agents,
          voxelBuilding,
          voxelToolName ?? null,
          voxelScene?.revision ?? 0,
          voxelScene?.updatedAt ?? 0,
          voxelScene?.voxelCount ?? 0,
        ]);
        // Skip React state updates during pure token streaming when neither subagents nor voxel state changed.
        if (stateStamp === nextStateStamp) return;
        stateStamp = nextStateStamp;
        setBinding({
          threadId,
          agents,
          revision,
          voxelScene,
          voxelBuilding,
          voxelToolName,
        });
      }
    });
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [threadId, version]);
  return binding && binding.threadId === threadId
    ? binding
    : {
        agents: [] as readonly SubagentSummary[],
        revision: 0,
        voxelScene: undefined as VoxelSceneSummary | undefined,
        voxelBuilding: false,
        voxelToolName: undefined as string | undefined,
      };
}
