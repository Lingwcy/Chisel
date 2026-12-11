import { useTranslation } from "react-i18next";
import { t } from "@/i18n";
import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Bot, Box, FileCode2, FileDiff, Github } from "lucide-react";

export type InspectorContent = "voxel" | "files" | "github" | "subagents" | "diff";
import { Tabs, TabsList, TabsTrigger, TabsPanel } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

const ToolbarContext = createContext<HTMLDivElement | null>(null);

export function InspectorToolbar({ children }: { children: ReactNode }) {
  const target = useContext(ToolbarContext);
  return target ? createPortal(children, target) : null;
}

export function InspectorTabs({
  value,
  onChange,
  voxel,
  files,
  github,
  subagents,
  diff,
}: {
  value: InspectorContent;
  onChange: (value: InspectorContent) => void;
  voxel?: ReactNode;
  files?: ReactNode;
  github?: ReactNode;
  subagents?: ReactNode;
  diff?: ReactNode;
}) {
  useTranslation();
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const active =
    value === "voxel" && voxel
      ? "voxel"
      : value === "files" && files
        ? "files"
        : value === "github" && github
          ? "github"
          : value === "subagents" && subagents
            ? "subagents"
            : value === "diff" && diff
              ? "diff"
              : voxel
                ? "voxel"
                : files
                  ? "files"
                  : subagents
                    ? "subagents"
                    : github
                      ? "github"
                      : "diff";
  return (
    <Tabs
      value={active}
      onValueChange={(next) => {
        if (
          next === "voxel" ||
          next === "files" ||
          next === "github" ||
          next === "subagents" ||
          next === "diff"
        )
          onChange(next);
      }}
      render={<div className="relative flex min-h-0 flex-1 flex-col" />}
    >
      <div
        className={cn(
          "flex h-8 shrink-0 items-center justify-between gap-1 px-2",
          active === "diff" && "absolute top-0 right-0 z-20",
        )}
      >
        <div ref={setToolbar} className="flex min-w-0 flex-1 items-center gap-0.5" />
        <TabsList
          variant="inspector"
          aria-label={t("inspector:inspectorTabs.sidebarFeatures")}
          className="flex items-center gap-1"
        >
          {voxel && (
            <TabsTrigger
              variant="inspector"
              value="voxel"
              aria-label={t("inspector:inspectorTabs.voxel")}
              title={t("inspector:inspectorTabs.voxel")}
            >
              <Box aria-hidden="true" />
            </TabsTrigger>
          )}
          {files && (
            <TabsTrigger
              variant="inspector"
              value="files"
              aria-label={t("inspector:inspectorTabs.files")}
              title={t("inspector:inspectorTabs.files")}
            >
              <FileCode2 aria-hidden="true" />
            </TabsTrigger>
          )}
          {diff && (
            <TabsTrigger
              variant="inspector"
              value="diff"
              aria-label={t("inspector:inspectorTabs.diff")}
              title={t("inspector:inspectorTabs.diff")}
            >
              <FileDiff aria-hidden="true" />
            </TabsTrigger>
          )}
          {github && (
            <TabsTrigger variant="inspector" value="github" aria-label="GitHub" title="GitHub">
              <Github aria-hidden="true" />
            </TabsTrigger>
          )}
          {subagents && (
            <TabsTrigger
              variant="inspector"
              value="subagents"
              aria-label={t("inspector:inspectorTabs.subagents")}
              title={t("inspector:inspectorTabs.subagents")}
            >
              <Bot aria-hidden="true" />
            </TabsTrigger>
          )}
        </TabsList>
      </div>
      {voxel && (
        <TabsPanel value="voxel" keepMounted className="flex min-h-0 flex-1 flex-col">
          <ToolbarContext.Provider value={active === "voxel" ? toolbar : null}>
            {voxel}
          </ToolbarContext.Provider>
        </TabsPanel>
      )}
      {files && (
        <TabsPanel value="files" keepMounted className="flex min-h-0 flex-1 flex-col">
          <ToolbarContext.Provider value={active === "files" ? toolbar : null}>
            {files}
          </ToolbarContext.Provider>
        </TabsPanel>
      )}
      {diff && (
        <TabsPanel value="diff" keepMounted className="flex min-h-0 flex-1 flex-col">
          <ToolbarContext.Provider value={active === "diff" ? toolbar : null}>
            {diff}
          </ToolbarContext.Provider>
        </TabsPanel>
      )}
      {github && (
        <TabsPanel value="github" keepMounted className="flex min-h-0 flex-1 flex-col">
          <ToolbarContext.Provider value={active === "github" ? toolbar : null}>
            {github}
          </ToolbarContext.Provider>
        </TabsPanel>
      )}
      {subagents && (
        <TabsPanel value="subagents" keepMounted className="flex min-h-0 flex-1 flex-col">
          <ToolbarContext.Provider value={active === "subagents" ? toolbar : null}>
            {subagents}
          </ToolbarContext.Provider>
        </TabsPanel>
      )}
    </Tabs>
  );
}
