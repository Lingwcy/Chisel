import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Box, ChevronDown, ChevronUp, Eye, Layers, RotateCcw } from "lucide-react";
import type { VoxelSceneSnapshot, VoxelSceneSummary } from "@eta/core/shared/voxel";
import { InspectorToolbar } from "@/components/inspector/inspector-tabs";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { VoxelViewport, type VoxelCameraMode } from "./voxel-viewport";

export interface VoxelInspectorPanelProps {
  threadId?: string;
  summary?: VoxelSceneSummary;
  building: boolean;
  activeToolName?: string;
}

class ViewportErrorBoundary extends Component<
  { children: ReactNode; resetKey: string },
  { hasError: boolean }
> {
  override state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  override componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
          <p className="text-sm font-medium text-heading">{t("inspector:voxelPanel.title")}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => this.setState({ hasError: false })}
          >
            {t("inspector:fileViewer.retry")}
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

function toolActivityLabel(toolName?: string): string {
  switch (toolName) {
    case "voxel_module":
      return t("inspector:voxelPanel.statusModule");
    case "voxel_materials":
      return t("inspector:voxelPanel.statusMaterials");
    case "voxel_undo":
      return t("inspector:voxelPanel.statusUndo");
    case "voxel_inspect":
      return t("inspector:voxelPanel.statusInspect");
    default:
      return t("inspector:voxelPanel.statusBuilding");
  }
}

export function VoxelInspectorPanel({
  threadId,
  summary,
  building,
  activeToolName,
}: VoxelInspectorPanelProps) {
  useTranslation();
  const [selectedElement, setSelectedElement] = useState<string | null>(null);
  const [elementsExpanded, setElementsExpanded] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [cameraMode, setCameraMode] = useState<VoxelCameraMode>("orbit");
  const [flying, setFlying] = useState(true);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [loaded, setLoaded] = useState<{ threadId: string; scene: VoxelSceneSnapshot } | null>(
    null,
  );

  const summaryRevision = summary?.revision ?? 0;
  const summaryUpdatedAt = summary?.updatedAt ?? 0;
  const summaryVoxelCount = summary?.voxelCount ?? 0;

  useEffect(() => {
    if (!threadId || (summaryRevision === 0 && summaryVoxelCount === 0)) {
      setLoaded((current) => (current?.threadId === threadId ? null : current));
      return;
    }
    let cancelled = false;
    void window.eta.voxelScene?.(threadId).then(
      (scene) => {
        if (cancelled) return;
        if (scene) setLoaded({ threadId, scene });
        else setLoaded(null);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [threadId, summaryRevision, summaryUpdatedAt, summaryVoxelCount]);

  const scene = loaded && loaded.threadId === threadId ? loaded.scene : undefined;
  const entries = scene?.entries ?? [];
  const canvas = scene?.canvas ?? summary?.canvas;
  const worldBBox = canvas?.worldBBox ?? {
    min: [0, 0, 0] as [number, number, number],
    max: [0, 0, 0] as [number, number, number],
  };

  const activeSelectedElement = useMemo(() => {
    if (!selectedElement || !canvas) return null;
    return canvas.elements.some((el) => el.name === selectedElement) ? selectedElement : null;
  }, [selectedElement, canvas]);

  const dimensions = useMemo(() => {
    if (!canvas || entries.length === 0) return null;
    const w = Math.max(1, Math.round(worldBBox.max[0] - worldBBox.min[0] + 1));
    const h = Math.max(1, Math.round(worldBBox.max[1] - worldBBox.min[1] + 1));
    const d = Math.max(1, Math.round(worldBBox.max[2] - worldBBox.min[2] + 1));
    return `${w}×${h}×${d}`;
  }, [canvas, entries.length, worldBBox]);

  const uniqueMaterials = useMemo(() => {
    const types = new Set<string>();
    for (const entry of entries) types.add(entry.type);
    return types.size;
  }, [entries]);

  const displayRevision = summary?.revision ?? scene?.revision ?? 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <InspectorToolbar>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 pl-1">
          <span className="truncate text-xs font-medium text-heading">
            {t("inspector:voxelPanel.title")}
          </span>
          {displayRevision > 0 && (
            <span className="shrink-0 rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[11px] text-subtle">
              v{displayRevision}
            </span>
          )}
          {building && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-info-tint-100 px-2 py-0.5 text-[11px] font-medium text-info-text-600">
              <span className="size-1.5 rounded-full bg-current motion-safe:animate-pulse" />
              {toolActivityLabel(activeToolName)}
            </span>
          )}
        </div>
        {entries.length > 0 && (
          <div className="flex items-center gap-0.5">
            <Button
              variant="ghost-muted"
              size="compact"
              selected={cameraMode === "fp"}
              aria-pressed={cameraMode === "fp"}
              aria-label={t("inspector:voxelPanel.modeFirstPerson")}
              title={
                cameraMode === "fp"
                  ? t("inspector:voxelPanel.modeOrbit")
                  : t("inspector:voxelPanel.modeFirstPerson")
              }
              onClick={() => setCameraMode((m) => (m === "fp" ? "orbit" : "fp"))}
            >
              <Eye className="size-3.5" aria-hidden="true" />
              <span>
                {cameraMode === "fp"
                  ? t("inspector:voxelPanel.modeFirstPerson")
                  : t("inspector:voxelPanel.modeOrbit")}
              </span>
            </Button>
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label={t("inspector:voxelPanel.resetCamera")}
              title={t("inspector:voxelPanel.resetCamera")}
              onClick={() => setResetSignal((n) => n + 1)}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        )}
      </InspectorToolbar>

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-surface-soft/50">
        {entries.length > 0 ? (
          <>
            <ViewportErrorBoundary resetKey={`${threadId ?? ""}:${displayRevision}`}>
              <VoxelViewport
                entries={entries}
                worldBBox={worldBBox}
                selectedElement={activeSelectedElement}
                resetSignal={resetSignal}
                mode={cameraMode}
                flying={flying}
                onFlyingChange={setFlying}
                onPointerLockChange={setPointerLocked}
              />
            </ViewportErrorBoundary>
            <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
              <span className="rounded-md border border-border/70 bg-panel/85 px-2 py-0.5 text-[11px] text-strong backdrop-blur-xs">
                {t("inspector:voxelPanel.blockCount", { count: entries.length })}
              </span>
              {dimensions && (
                <span className="rounded-md border border-border/70 bg-panel/85 px-2 py-0.5 font-mono text-[11px] text-subtle backdrop-blur-xs">
                  {dimensions}
                </span>
              )}
              {uniqueMaterials > 0 && (
                <span className="rounded-md border border-border/70 bg-panel/85 px-2 py-0.5 text-[11px] text-subtle backdrop-blur-xs">
                  {t("inspector:voxelPanel.materialCount", { count: uniqueMaterials })}
                </span>
              )}
              {cameraMode === "fp" && (
                <div className="pointer-events-auto">
                  <Button
                    variant="outline"
                    size="compact"
                    onClick={() => setFlying((f) => !f)}
                  >
                    {flying
                      ? t("inspector:voxelPanel.flyMode")
                      : t("inspector:voxelPanel.walkMode")}
                  </Button>
                </div>
              )}
            </div>
            <div className="pointer-events-none absolute right-2.5 bottom-2.5 max-w-[75%] truncate rounded-md border border-border/60 bg-panel/75 px-2 py-0.5 text-[11px] text-subtle backdrop-blur-xs">
              {cameraMode === "fp"
                ? pointerLocked
                  ? t("inspector:voxelPanel.fpLockedHint")
                  : t("inspector:voxelPanel.fpClickHint")
                : t("inspector:voxelPanel.controlsHint")}
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
            <div className="flex size-10 items-center justify-center rounded-xl border border-border/70 bg-panel text-subtle">
              <Box className="size-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-heading">
              {building
                ? toolActivityLabel(activeToolName)
                : t("inspector:voxelPanel.emptyTitle")}
            </p>
            <p className="max-w-[260px] text-xs text-subtle">
              {building
                ? t("inspector:voxelPanel.buildingHint")
                : t("inspector:voxelPanel.emptyHint")}
            </p>
          </div>
        )}
      </div>

      {canvas && canvas.elements.length > 0 && (
        <div className="shrink-0 border-t border-border/70 bg-panel">
          <Button
            variant="ghost"
            size="row-compact"
            onClick={() => setElementsExpanded((open) => !open)}
            aria-expanded={elementsExpanded}
          >
            <Layers className="size-3.5 text-subtle" aria-hidden="true" />
            <span className="flex-1 truncate text-xs text-strong">
              {t("inspector:voxelPanel.elementsHeader", { count: canvas.elements.length })}
            </span>
            {activeSelectedElement && (
              <span className="truncate rounded bg-surface-subtle px-1.5 py-0.5 text-[11px] text-subtle">
                {activeSelectedElement}
              </span>
            )}
            {elementsExpanded ? (
              <ChevronDown className="size-3.5 text-subtle" aria-hidden="true" />
            ) : (
              <ChevronUp className="size-3.5 text-subtle" aria-hidden="true" />
            )}
          </Button>
          {elementsExpanded && (
            <div className="max-h-40 overflow-y-auto px-1.5 pb-1.5">
              {canvas.elements.map((el) => {
                const selected = activeSelectedElement === el.name;
                return (
                  <Button
                    key={el.id}
                    variant="ghost"
                    size="row-compact"
                    selected={selected}
                    onClick={() =>
                      setSelectedElement((current) => (current === el.name ? null : el.name))
                    }
                  >
                    <span className="flex-1 truncate text-xs">{el.name}</span>
                    <span className="shrink-0 font-mono text-[11px] text-subtle">
                      {el.voxelCount}
                    </span>
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
