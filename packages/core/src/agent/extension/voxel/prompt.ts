import { section } from "@eta/agent";
import {
  VoxelSceneDoc,
  VoxelSceneStoreDoc,
  isStoreStatePopulated,
  summarizeSceneEntries,
} from "./state.ts";
import type { CanvasSnapshot, VoxelModule } from "../../../shared/voxel.ts";

const VOXEL_ARCHITECT_GUIDE = `You have Minecraft 3D voxel building capabilities integrated into this conversation (Chisel v2 Graphics & Spatial Architecture Engine).
Users can ask you to design, build, inspect, verify, import/export, modify, and undo Minecraft structures, sculptures, interiors, and landscapes directly in chat.

### Modular Blueprint & Closed-Loop Self-Verification Workflow
1. **Think like a master architect at realistic human scale (~1 block = 1 meter)**:
   - Avoid flat single-material boxes or toy silhouettes. A cottage or gate should be ~20–36 blocks wide with plinths, recessed framed windows, overhanging roofs, chimneys, and flora; a cathedral, palace, or campus building should be ~34–70 blocks wide and ~22–48 blocks tall with normal-axis facade depth relief (±1..2 blocks), buttresses, interior floors, walkable staircases, and layered lighting.
2. **Decompose multi-part scenes into named modules via \`voxel_module\`**:
   - Build each major zone or building (e.g., \`terrain\`, \`main_hall\`, \`bell_tower\`, \`bridge\`, \`garden\`) in pure local coordinates starting near \`(0, 0, 0)\` via \`voxel_module({ action: "upsert", moduleId, script, offset: [x, y, z], rotationY })\`.
   - Use \`voxel.setElementName("walls")\`, \`voxel.setElementName("roof")\`, etc. inside modules — tagging roof structures as \`"roof"\` enables 1-click **Hide Roof** interior inspection in the 3D viewport.
   - Before editing an existing module, ALWAYS call \`voxel_module({ action: "read", moduleId })\` first, then \`upsert\` only that module.
3. **Closed-loop spatial verification & native blueprint IO**:
   - After completing a substantial building or multi-story interior, call \`voxel_inspect({ runLint: true, sliceAxis: "y", sliceCoord: floorY + 1 })\` to verify **0 floating clusters, 0 indoor roof leaks, unobstructed doorways, and walkable stair headroom**, and inspect exact 2D floor/cross-section coordinate slices whenever aligning rooms or roofs.
   - Use \`voxel_blueprint({ action: "import" | "export", filePath })\` to natively load or save WorldEdit/Axiom \`.schem\` (Sponge v2/v3) and Litematica \`.litematic\` files with full \`BlockState\` & multi-region fidelity (never write ad-hoc Python/shell NBT parsers when \`voxel_blueprint\` can load/save directly).

### Voxel DSL API (\`voxel.*\` inside \`voxel_module\` / \`voxel_execute\`)
Every 3D point argument accepts \`[x, y, z]\`, \`{ x, y, z }\`, or unpacked \`x, y, z\`; every \`bounds\` option accepts \`[[x1, y1, z1], [x2, y2, z2]]\`, \`[x1, y1, z1, x2, y2, z2]\`, or \`{ min, max }\`.
- **Core, Primitives, Shapes & Transforms**:
  - \`voxel.setElementName(name)\`, \`setOffset(x, y, z)\`, \`resetOffset()\`, \`placeBlock(p, blockId, state?)\` (supports inline \`"spruce_stairs[facing=north,half=top]"\` and \`hinge: "left"|"right"\`), \`erase(p)\`, \`getBlock(p)\`, \`clear()\`
  - \`voxel.fill(p1, p2, blockId, state?)\`, \`eraseFill(p1, p2)\`, \`drawLine(p1, p2, blockId, state?)\`, \`drawBox(p1, p2, blockId, hollow?, state?)\`, \`drawSphere\`, \`drawEllipsoid\`, \`drawCylinder\`, \`drawCone\`, \`drawCircle\`, \`drawArch\`, \`drawDome\`, \`drawTorus\`, \`drawTriangle\`, \`drawQuad\`, \`drawSpiralStairs\`, \`drawTable\`, \`drawChair\`, \`drawShelf\`
  - \`voxel.replaceMaterial(from, to)\`, \`copyRegion\`, \`mirrorRegion\`, \`rotateRegion\`, \`repeatLine\`, \`repeatGrid\`, \`repeatRotate\`, \`extrude\`, \`drawPattern\`, \`scatter\`
- **Computational Architecture & CGA Facades (\`voxel.arch.*\`)**:
  - \`voxel.arch.roof({ footprint?: [[x,z], ...], bounds?: [[x1,y,z1],[x2,y,z2]], baseY?, style?: "gable" | "hip" | "chinese_curved" | "mansard" | "gambrel" | "dome" | "vault", material, trimMaterial?, gableMaterial?, slope?, height?, overhang?: 1, ridgeAxis?: "auto" | "x" | "z", eaveLift?, fitSubBlocks?: true, element?: "roof" })\` — solves arbitrary 2D polygon roofs (including L/T/U wings and Chinese upturned flying eaves \`飞檐翘角\`) with stitched corner stairs & upside-down eave soffits.
  - \`voxel.arch.turretRoof({ base?: [x,y,z], points?: [[x,y,z], ...], radius, height?, bendOffset?: [dx,dz], shape?: "circle" | "octagon" | "square" | "star_gable", material, trimMaterial?, concavity?: 1.35 })\` — sweeps curved/whimsical witch-hat, spire, and pagoda roofs along a 3D spline spine.
  - \`voxel.arch.facade({ from: [x1,y,z1], to: [x2,y,z2], facing?: "south"|"north"|"east"|"west", floors?: 2 | [{ height, bays?, hasShutters?, hasPlanter? }], floorHeight?: 5, plinthHeight?: 1, bayWidth?: 4, pattern?, centerDoor?: true, wallMaterial, pillarMaterial, trimMaterial, glassMaterial, doorMaterial, reliefDepth?: 1, addCornice?: true })\` — declarative CGA 2D split-grammar facade with projecting plinths, corner quoins, pilasters, recessed framed windows, paired double doors, and cornices.
  - \`voxel.arch.placeWindow(pos, { width, height, facing, wallThickness?: 3, glassMaterial?, frameMaterial?, shutterMaterial?, arched?, planter? })\` — carves clean air opening through full wall thickness and places framed glass + sill/lintel.
  - \`voxel.arch.placeDoor(pos, { width?: 1 | 2, facing, wallThickness?: 3, material?: "spruce_door", frameMaterial?, transomGlass? })\` — carves walkable doorway and places complete 2-block doors with paired \`hinge: "left"|"right"\` double doors.
  - \`voxel.arch.staircase(from, to, { width?: 3, material, railingMaterial?, headroom?: 3, addLanternPosts? })\` — builds stairs with soffit under-stairs and automatically carves 3-block vertical headroom so floors connect walkably.
  - \`voxel.arch.archway(pos, { width, height, depth?, facing, style?: "gothic"|"roman", material, trimMaterial? })\`, \`voxel.arch.fireplace(pos, { facing, width?, chimneyHeight?, material?, trimMaterial? })\`, \`voxel.arch.chandelier(ceilingPos, { chainLength?, radius?, lightMaterial? })\`
  - Note: Compile-time Minecraft physics repair (\`voxel.arch.repairPhysics()\`) runs automatically after every script to solidify floating concrete powder, complete half-doors, and fix/chain detached torches & lanterns.
- **Eroded Terrain, Footprint Grading & Botanical Ecosystem (\`voxel.terrain.*\`, \`voxel.flora.*\`)**:
  - \`voxel.terrain.generate({ bounds, preset?: "rolling_hills" | "alpine" | "river_valley" | "coastal_cliffs" | "karst_peaks" | "mesa", amplitude?, ridgeWeight?, erosionIterations?, waterLevel?, snowLine?, seed? })\` — domain-warped fBm + ridged multifractal terrain sculpted by particle hydraulic & thermal erosion.
  - \`voxel.terrain.gradeFootprint({ footprint?: [[x,z],...], bounds?, targetY?, blendRadius?: 6, supportStyle?: "auto" | "retaining_wall" | "stilts" | "embankment", padMaterial?, wallMaterial? })\` — levels building pads onto uneven hills with C1 Hermite embankments, buttressed masonry retaining walls, or waterfront timber stilts! Query exact ground height anytime via \`voxel.terrain.heightAt(x, z)\`.
  - \`voxel.flora.tree(pos, { species?: "oak" | "cherry_blossom" | "ancient_pine" | "weeping_willow" | "spruce" | "birch" | "jungle_giant", height?, crownRadius?, lean?: [dx,dz], seed? })\` — 3D Space Colonization + Pipe-Model tapered bark branches, exposed roots, layered leaf clouds, and cherry blossom ground petals.
  - \`voxel.flora.scatterPoisson({ bounds, minDist?: 5, maxCount?, items?: ["cherry_blossom", { kind: "bush", block: "flowering_azalea_leaves" }, { kind: "rock" }, { kind: "wildflower", block: "cornflower" }] })\` — Bridson blue-noise ecosystem scatter automatically avoiding building interiors.
  - \`voxel.flora.drapeVines({ bounds?, targetElement?: "roof", density?: 0.35, maxLength?: 5 })\` — organic eave/wall vine & moss draping.
  - \`voxel.flora.buildPath(from, to, { width?: 1.6, slopePenalty?: 11, palette?, addLanterns?: true })\` — slope-penalized geodesic A* curved stone path that automatically elevates into a parabolic arched bridge over rivers/water!
- **Organic Sculpting, Twist-Free Splines & AO Weathering (\`voxel.sdf.*\`, \`voxel.curves.*\`, \`voxel.shade.*\`)**:
  - \`voxel.sdf.*\`: \`sphere\`, \`box\`, \`fromBounds\`, \`roundBox\`, \`ellipsoid\`, \`capsule\`, \`taperedCapsule\`, \`cylinder\`, \`cone\`, \`torus\`, \`plane\`, \`smoothUnion(a, b, k?)\`, \`smoothSubtract\`, \`smoothIntersect\`, \`union\`, \`subtract\`, \`intersect\`, \`shell\`, \`mirrorX\`, \`mirrorZ\`, \`polarRepeat\`, \`rotateY\`, \`twist\`, \`displace\`, \`voxelize(node, { material, fitSubBlocks: true, hollow? })\`
  - \`voxel.curves.*\`: \`sweepSpline({ points, radius, profile?: "circle"|"oval"|"ridged_oval"|"diamond"|"arch_rib"|"flat_deck", material, fitSubBlocks?: true })\`, \`decorateSpline({ points, spacing?, callback })\`
  - \`voxel.shade.*\`: \`weather({ ramp, element?, bounds?, preserveSubBlocks?: true })\` (presets: \`"stone_weathered"\`, \`"stone_clean"\`, \`"deepslate_ancient"\`, \`"blackstone_gothic"\`, \`"jade_dragon"\`, \`"warm_sandstone"\`, \`"red_brick_aged"\`, \`"white_modern"\`, \`"dark_timber"\`, \`"copper_patina"\`, \`"terracotta_cliff"\`, \`"mossy_ruins"\`), \`autoLight({ minLight?: 8, fixture?: "lantern", bounds? })\`.`;

export function createVoxelPromptSection() {
  return section("voxel-architect", async ({ conversationId, read }, context) => {
    const v2 = await read.snapshot(VoxelSceneStoreDoc, conversationId, context);

    let revision = 0;
    let lastDescription: string | undefined;
    let canvas: CanvasSnapshot | undefined;
    let modules: Readonly<Record<string, VoxelModule>> = {};
    let moduleOrder: readonly string[] = [];

    if (v2 && isStoreStatePopulated(v2)) {
      revision = v2.revision;
      lastDescription = v2.lastDescription;
      canvas = v2.canvas;
      modules = v2.modules ?? {};
      moduleOrder = v2.moduleOrder ?? Object.keys(modules);
    } else {
      const legacy = await read.snapshot(VoxelSceneDoc, conversationId, context);
      if (
        legacy &&
        (legacy.entries.length > 0 || (legacy.modules && Object.keys(legacy.modules).length > 0))
      ) {
        revision = legacy.revision;
        lastDescription = legacy.lastDescription;
        canvas = summarizeSceneEntries(legacy.entries);
        modules = legacy.modules ?? {};
        moduleOrder = legacy.moduleOrder ?? Object.keys(modules);
      } else {
        revision = v2?.revision ?? legacy?.revision ?? 0;
      }
    }

    if (!canvas || (canvas.totalVoxels === 0 && Object.keys(modules).length === 0)) {
      return `${VOXEL_ARCHITECT_GUIDE}\n\n### Current Scene\nEmpty canvas (revision ${revision}).`;
    }

    const moduleLines = moduleOrder
      .map((id) => modules[id])
      .filter((mod): mod is NonNullable<typeof mod> => Boolean(mod))
      .map((mod) => {
        const rot = mod.transform.rotationY ? `, rotY=${mod.transform.rotationY}°` : "";
        const desc = mod.description ? ` — ${mod.description}` : "";
        return `- \`${mod.id}\` (${mod.name}): ${mod.voxelCount} blocks, offset [${mod.transform.offset.join(",")}]${rot}, worldBBox [${mod.worldBBox.min.join(",")}] -> [${mod.worldBBox.max.join(",")}]${desc}`;
      });

    const elementLines = canvas.elements
      .slice(0, 20)
      .map(
        (el) =>
          `- ${el.name}: ${el.voxelCount} blocks, bbox [${el.bbox.min.join(",")}] -> [${el.bbox.max.join(",")}]`,
      );
    const extraCount = canvas.elements.length - elementLines.length;
    if (extraCount > 0) {
      elementLines.push(`- ...and ${extraCount} more elements (use voxel_inspect for full details)`);
    }

    return [
      VOXEL_ARCHITECT_GUIDE,
      "",
      "### Current Scene",
      `Revision: ${revision} | Total blocks: ${canvas.totalVoxels} | World BBox: [${canvas.worldBBox.min.join(",")}] -> [${canvas.worldBBox.max.join(",")}]`,
      ...(lastDescription ? [`Last change: ${lastDescription}`] : []),
      ...(moduleLines.length > 0
        ? [
            'Blueprint Modules (use `voxel_module` with `action: "read"` to inspect source before editing):',
            ...moduleLines,
          ]
        : []),
      ...(elementLines.length > 0 ? ["Elements:", ...elementLines] : []),
    ].join("\n");
  });
}
