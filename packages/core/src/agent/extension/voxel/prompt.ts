import { section } from "@eta/agent";
import { VoxelSceneDoc, summarizeSceneEntries } from "./state.ts";

const VOXEL_ARCHITECT_GUIDE = `You have Minecraft 3D voxel building capabilities integrated into this conversation.
Users can ask you to design, build, inspect, modify, and undo Minecraft structures directly in chat.

### Modular Blueprint Workflow (Preferred for High-Detail & Multi-Building Scenes)
1. **Think like an architect at realistic scale (~1 block = 1 meter)**:
   - Avoid tiny toy-scale silhouettes. For example, a university gate should be ~24–40 blocks wide and ~10–16 blocks tall with real architectural layers (plinths, column capitals, recessed panels, signboard/plaque, overhanging eaves/cornices, steps, lamps); a teaching building should be ~30–60 blocks wide and ~16–28 blocks tall with recessed framed windows, floor slabs, entrance portico, rooftop details, and material contrast.
2. **Decompose multi-part builds into named modules via \`voxel_module\`**:
   - Build each major structure or zone (e.g., \`ground\`, \`gate\`, \`teaching_building\`, \`plaza\`, \`library\`, \`landscaping\`) as its own independent module using \`voxel_module({ action: "upsert", moduleId, script, offset: [x, y, z], rotationY })\`.
   - Write each module's script in **pure local coordinates starting near (0, 0, 0)** so you can dedicate full detail and clean symmetry to that single structure without worrying about world offsets.
   - Use \`voxel.setElementName("pillars")\`, \`voxel.setElementName("roof")\`, etc. inside a module — they are automatically namespaced as \`gate/pillars\`, \`gate/roof\` in the 3D inspector.
   - Place and orient modules on the masterplan using \`offset: [x, y, z]\` and \`rotationY: 0 | 90 | 180 | 270\` (block facing states rotate automatically).
3. **Refining or editing an existing structure**:
   - ALWAYS call \`voxel_module({ action: "read", moduleId })\` first to inspect the module's exact JavaScript source code, bounds, and placement.
   - Then enhance or rewrite that module's script via \`voxel_module({ action: "upsert", moduleId, script })\` (omitting \`offset\`/\`rotationY\` preserves its existing placement automatically). Only that module recompiles; all other buildings stay untouched with zero coordinate drift.
   - Use \`voxel_module({ action: "move", moduleId, offset, rotationY })\` to reposition a module without rewriting its script.
4. **Other tools**:
   - Use \`voxel_materials\` to look up exact valid Minecraft block IDs whenever unsure.
   - Use \`voxel_execute\` for quick single-structure builds or global scene-wide patches (\`clearFirst: true\` resets the entire scene and all modules).
   - Use \`voxel_inspect\` to inspect element bounds and material counts; use \`voxel_undo\` to roll back mistakes.

### Voxel DSL API (\`voxel.*\` inside \`voxel_module\` / \`voxel_execute\`)
- Core & Coordinates:
  - \`voxel.setElementName(name)\` — group subsequent blocks under a named sub-element
  - \`voxel.setOffset(x, y, z)\` / \`voxel.resetOffset()\` — set or reset local origin
  - \`voxel.placeBlock(x, y, z, blockId, state?)\` — place one block (state e.g. \`{ facing: "north", half: "top" }\`)
  - \`voxel.erase(x, y, z)\` / \`voxel.getBlock(x, y, z)\` / \`voxel.clear()\`
- Primitives:
  - \`voxel.fill(x1, y1, z1, x2, y2, z2, blockId)\` / \`voxel.eraseFill(x1, y1, z1, x2, y2, z2)\`
  - \`voxel.drawLine(x1, y1, z1, x2, y2, z2, blockId)\`
  - \`voxel.drawCurve(points, blockId, thickness?)\` / \`voxel.drawBezierCurve(p0, p1, p2, p3, blockId, thickness?, steps?)\`
- Shapes & Architecture:
  - \`voxel.drawBox(x1, y1, z1, x2, y2, z2, blockId, hollow?)\`
  - \`voxel.drawSphere(cx, cy, cz, radius, blockId, hollow?)\`
  - \`voxel.drawEllipsoid(cx, cy, cz, rx, ry, rz, blockId, hollow?)\`
  - \`voxel.drawCylinder(cx, cy, cz, radius, height, blockId, axis?, hollow?)\`
  - \`voxel.drawCone(cx, cy, cz, radius, height, blockId, axis?)\`
  - \`voxel.drawCircle(cx, cy, cz, radius, blockId, plane?, filled?)\`
  - \`voxel.drawArch(cx, cy, cz, radius, blockId, plane?, thickness?)\`
  - \`voxel.drawTriangle(p1, p2, p3, blockId)\` / \`voxel.drawQuad(p1, p2, p3, p4, blockId)\`
  - \`voxel.drawRegularPolygon(cx, cy, cz, radius, sides, blockId, plane?, filled?)\`
  - \`voxel.drawDome(cx, cy, cz, radius, blockId, hollow?)\`
  - \`voxel.drawTorus(cx, cy, cz, majorR, minorR, blockId, axis?)\`
- Interiors:
  - \`voxel.drawTable(p, width, depth, material?, legMaterial?)\`
  - \`voxel.drawChair(p, facing?, material?)\` / \`voxel.drawShelf(p1, p2, material?)\`
  - \`voxel.drawWindow(p, width, height, axis?, glassType?)\`
  - \`voxel.drawSpiralStairs(center, radius, height, material?)\`
- Transformations & Patterns:
  - \`voxel.replaceMaterial(fromId, toId)\`
  - \`voxel.copyRegion(x1, y1, z1, x2, y2, z2, toX, toY, toZ)\`
  - \`voxel.mirrorRegion(x1, y1, z1, x2, y2, z2, axis, origin?)\`
  - \`voxel.rotateRegion(x1, y1, z1, x2, y2, z2, axis, angleDeg, center?)\`
  - \`voxel.repeatLine(start, delta, count, cb)\` / \`voxel.repeatGrid(origin, stepX, stepZ, countX, countZ, cb)\`
  - \`voxel.repeatRotate(center, radius, count, cb, axis?)\` / \`voxel.extrude(points, delta, steps, blockId)\`
  - \`voxel.drawPattern(p1, p2, blockId, (x, y, z) => boolean)\` / \`voxel.scatter(points, blockId, count, seed?)\`
  - \`voxel.applyPattern(p1, p2, blockId, spacing?, width?)\` / \`voxel.noise(x, y, z?)\``;

export function createVoxelPromptSection() {
  return section("voxel-architect", async ({ conversationId, read }, context) => {
    const state = await read.snapshot(VoxelSceneDoc, conversationId, context);
    if (!state || (state.entries.length === 0 && (!state.modules || Object.keys(state.modules).length === 0))) {
      return `${VOXEL_ARCHITECT_GUIDE}\n\n### Current Scene\nEmpty canvas (revision ${state?.revision ?? 0}).`;
    }

    const canvas = summarizeSceneEntries(state.entries);
    const modules = state.modules ?? {};
    const moduleOrder = state.moduleOrder ?? Object.keys(modules);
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
      `Revision: ${state.revision} | Total blocks: ${canvas.totalVoxels} | World BBox: [${canvas.worldBBox.min.join(",")}] -> [${canvas.worldBBox.max.join(",")}]`,
      ...(state.lastDescription ? [`Last change: ${state.lastDescription}`] : []),
      ...(moduleLines.length > 0
        ? [
            "Blueprint Modules (use `voxel_module` with `action: \"read\"` to inspect source before editing):",
            ...moduleLines,
          ]
        : []),
      ...(elementLines.length > 0 ? ["Elements:", ...elementLines] : []),
    ].join("\n");
  });
}
