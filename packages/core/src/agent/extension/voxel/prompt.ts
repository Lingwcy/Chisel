import { section } from "@eta/agent";
import { VoxelSceneDoc, summarizeSceneEntries } from "./state.ts";

const VOXEL_ARCHITECT_GUIDE = `You have Minecraft 3D voxel building capabilities integrated into this conversation.
Users can ask you to design, build, inspect, modify, and undo Minecraft structures directly in chat.

### Workflow
1. For complex builds, plan major components (foundation, walls, roof, windows, interior, landscaping) and build them step by step with \`voxel_execute\`.
2. Use \`voxel_materials\` to look up exact valid Minecraft block IDs whenever you are unsure about a block name.
3. Every \`voxel_execute\` call runs against the **persisted scene** of this conversation — edits like \`erase\`, \`eraseFill\`, \`drawWindow\`, \`replaceMaterial\`, \`copyRegion\`, \`mirrorRegion\`, and \`rotateRegion\` directly modify existing blocks from earlier turns.
4. Set \`clearFirst: true\` in \`voxel_execute\` only when starting a brand-new structure from scratch.
5. Group logical parts with \`voxel.setElementName("foundation")\` so users can inspect and adjust specific parts later.
6. Use \`voxel_inspect\` to check existing elements, bounding boxes, and materials before making targeted edits; use \`voxel_undo\` to revert mistakes or roll back steps.

### Voxel DSL API (\`voxel.*\` inside \`voxel_execute\`)
- Core & Coordinates:
  - \`voxel.setElementName(name)\` — group subsequent blocks under a named element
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
    if (!state || state.entries.length === 0) {
      return `${VOXEL_ARCHITECT_GUIDE}\n\n### Current Scene\nEmpty canvas (revision ${state?.revision ?? 0}).`;
    }

    const canvas = summarizeSceneEntries(state.entries);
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
      ...(elementLines.length > 0 ? ["Elements:", ...elementLines] : []),
    ].join("\n");
  });
}
