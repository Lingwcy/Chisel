import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  Home,
  Layers,
  RotateCcw,
  Upload,
} from "lucide-react";
import type { BoundingBox, VoxelSceneSnapshot, VoxelSceneSummary } from "@eta/core/shared/voxel";
import { InspectorToolbar } from "@/components/inspector/inspector-tabs";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { isRoofElementName } from "./voxel-mesher";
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
    case "voxel_blueprint":
      return t("inspector:voxelPanel.statusBlueprint");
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
  const [hideRoof, setHideRoof] = useState(false);
  const [elementsExpanded, setElementsExpanded] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [cameraMode, setCameraMode] = useState<VoxelCameraMode>("orbit");
  const [flying, setFlying] = useState(true);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [ioBusy, setIoBusy] = useState(false);
  const [loaded, setLoaded] = useState<{ threadId: string; scene: VoxelSceneSnapshot } | null>(
    null,
  );
  const captureMultiViewRef = useRef<(() => string | null) | null>(null);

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
  const packed = scene?.packed;
  const legacyEntries = scene?.entries ?? [];
  const canvas = scene?.canvas ?? summary?.canvas;
  const totalVoxelCount = packed ? packed.count : legacyEntries.length;

  const roofVoxelCount = useMemo(() => {
    if (!canvas) return 0;
    let sum = 0;
    for (const el of canvas.elements) {
      if (isRoofElementName(el.name)) sum += el.voxelCount;
    }
    return sum;
  }, [canvas]);

  const hasRoofElements = roofVoxelCount > 0;
  const effectiveHideRoof = hideRoof && hasRoofElements && roofVoxelCount < totalVoxelCount;
  const visibleVoxelCount = effectiveHideRoof
    ? Math.max(0, totalVoxelCount - roofVoxelCount)
    : totalVoxelCount;

  const worldBBox: BoundingBox = canvas?.worldBBox ?? {
    min: [0, 0, 0],
    max: [0, 0, 0],
  };

  const activeSelectedElement = useMemo(() => {
    if (!selectedElement || !canvas) return null;
    return canvas.elements.some((el) => el.name === selectedElement) ? selectedElement : null;
  }, [selectedElement, canvas]);

  const dimensions = useMemo(() => {
    if (!canvas || totalVoxelCount === 0) return null;
    const w = Math.max(1, Math.round(worldBBox.max[0] - worldBBox.min[0] + 1));
    const h = Math.max(1, Math.round(worldBBox.max[1] - worldBBox.min[1] + 1));
    const d = Math.max(1, Math.round(worldBBox.max[2] - worldBBox.min[2] + 1));
    return `${w}×${h}×${d}`;
  }, [canvas, totalVoxelCount, worldBBox]);

  const uniqueMaterials = useMemo(() => {
    if (packed) return packed.palette.length;
    if (legacyEntries.length > 0) {
      const types = new Set<string>();
      for (const entry of legacyEntries) types.add(entry.type);
      return types.size;
    }
    if (canvas) {
      const types = new Set<string>();
      for (const el of canvas.elements) {
        for (const m of el.materials) types.add(m);
      }
      return types.size;
    }
    return 0;
  }, [packed, legacyEntries, canvas]);

  const displayRevision = scene?.revision ?? summary?.revision ?? 0;

  const handleImportBlueprint = async () => {
    if (!threadId || ioBusy || !window.eta.importVoxelBlueprint) return;
    setIoBusy(true);
    try {
      const imported = await window.eta.importVoxelBlueprint(threadId, false);
      if (imported) {
        setLoaded({ threadId, scene: imported });
        setResetSignal((n) => n + 1);
      }
    } catch {
      // Errors surface via IPC reply toast if needed
    } finally {
      setIoBusy(false);
    }
  };

  const handleExportBlueprint = async (format: "schem" | "litematic") => {
    if (!threadId || ioBusy || totalVoxelCount === 0 || !window.eta.exportVoxelBlueprint) return;
    setIoBusy(true);
    try {
      await window.eta.exportVoxelBlueprint(threadId, format);
    } catch {
      // Ignore canceled/failed save
    } finally {
      setIoBusy(false);
    }
  };

  const handleCaptureMultiView = () => {
    const dataUrl = captureMultiViewRef.current?.();
    if (!dataUrl) return;
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `chisel-4view-v${displayRevision || 1}.png`;
    link.click();
  };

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
        <div className="flex items-center gap-0.5">
          {threadId && window.eta.importVoxelBlueprint && (
            <Button
              variant="ghost-muted"
              size="icon-xs"
              disabled={ioBusy}
              aria-label={t("inspector:voxelPanel.importBlueprint")}
              title={t("inspector:voxelPanel.importBlueprint")}
              onClick={() => void handleImportBlueprint()}
            >
              <Upload className="size-3.5" aria-hidden="true" />
            </Button>
          )}
          {totalVoxelCount > 0 && (
            <>
              {hasRoofElements && (
                <Button
                  variant="ghost-muted"
                  size="icon-xs"
                  selected={effectiveHideRoof}
                  aria-pressed={effectiveHideRoof}
                  aria-label={
                    effectiveHideRoof
                      ? t("inspector:voxelPanel.showRoof")
                      : t("inspector:voxelPanel.hideRoof")
                  }
                  title={
                    effectiveHideRoof
                      ? t("inspector:voxelPanel.showRoof")
                      : t("inspector:voxelPanel.hideRoof")
                  }
                  onClick={() => setHideRoof((v) => !v)}
                >
                  {effectiveHideRoof ? (
                    <EyeOff className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Home className="size-3.5" aria-hidden="true" />
                  )}
                </Button>
              )}
              {threadId && window.eta.exportVoxelBlueprint && (
                <>
                  <Button
                    variant="ghost-muted"
                    size="compact"
                    disabled={ioBusy}
                    title={t("inspector:voxelPanel.exportSchem")}
                    onClick={() => void handleExportBlueprint("schem")}
                  >
                    <Download className="size-3.5" aria-hidden="true" />
                    <span>.schem</span>
                  </Button>
                  <Button
                    variant="ghost-muted"
                    size="compact"
                    disabled={ioBusy}
                    title={t("inspector:voxelPanel.exportLitematic")}
                    onClick={() => void handleExportBlueprint("litematic")}
                  >
                    <Download className="size-3.5" aria-hidden="true" />
                    <span>.litematic</span>
                  </Button>
                </>
              )}
              <Button
                variant="ghost-muted"
                size="icon-xs"
                aria-label={t("inspector:voxelPanel.captureMultiView")}
                title={t("inspector:voxelPanel.captureMultiView")}
                onClick={handleCaptureMultiView}
              >
                <Camera className="size-3.5" aria-hidden="true" />
              </Button>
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
            </>
          )}
        </div>
      </InspectorToolbar>

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-surface-soft/50">
        {totalVoxelCount > 0 ? (
          <>
            <ViewportErrorBoundary resetKey={`${threadId ?? ""}:${displayRevision}`}>
              <VoxelViewport
                packed={packed}
                entries={packed ? undefined : legacyEntries}
                worldBBox={worldBBox}
                selectedElement={activeSelectedElement}
                hideRoof={effectiveHideRoof}
                resetSignal={resetSignal}
                mode={cameraMode}
                flying={flying}
                onFlyingChange={setFlying}
                onPointerLockChange={setPointerLocked}
                captureMultiViewRef={captureMultiViewRef}
              />
            </ViewportErrorBoundary>
            <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1.5">
              <span className="rounded-md border border-border/70 bg-panel/85 px-2 py-0.5 text-[11px] text-strong backdrop-blur-xs">
                {t("inspector:voxelPanel.blockCount", { count: visibleVoxelCount })}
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
          <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-6 text-center">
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
            {!building && threadId && window.eta.importVoxelBlueprint && (
              <Button
                variant="outline"
                size="sm"
                disabled={ioBusy}
                onClick={() => void handleImportBlueprint()}
              >
                <Upload className="size-3.5" aria-hidden="true" />
                <span>{t("inspector:voxelPanel.importBlueprint")}</span>
              </Button>
            )}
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
