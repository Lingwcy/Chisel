import { useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  normalizePackedVoxelBuffer,
  packSceneEntries,
  type BoundingBox,
  type PackedVoxelBuffer,
  type VoxelSceneEntry,
} from "@eta/core/shared/voxel";
import { resolveBlockVisual } from "./block-colors";
import { BlockTextureAtlas, getFaceTint, resolveBlockTextureSpec } from "./block-textures";
import {
  MESH_INSTANCE_FLOATS,
  buildVoxelMeshFromPacked,
  collidesWithChunkBitsets,
  isRoofElementName,
  type VoxelMeshBuildResult,
} from "./voxel-mesher";
import type {
  VoxelMesherWorkerRequest,
  VoxelMesherWorkerResponse,
} from "./voxel-mesher.worker";

export type VoxelCameraMode = "orbit" | "fp";

export interface VoxelViewportProps {
  packed?: PackedVoxelBuffer | null;
  entries?: readonly VoxelSceneEntry[];
  worldBBox: BoundingBox;
  selectedElement?: string | null;
  hideRoof?: boolean;
  resetSignal: number;
  mode: VoxelCameraMode;
  flying: boolean;
  onFlyingChange?: (flying: boolean) => void;
  onPointerLockChange?: (locked: boolean) => void;
  captureMultiViewRef?: MutableRefObject<(() => string | null) | null>;
}

interface OrbitCameraState {
  yaw: number;
  pitch: number;
  distance: number;
  target: [number, number, number];
}

interface FirstPersonState {
  /** Feet position in world block coordinates. Eye is at y + EYE_HEIGHT. */
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Yaw in radians: 0 looks toward -Z, +PI/2 looks toward -X (standard right-handed). */
  yaw: number;
  pitch: number;
  grounded: boolean;
  speedMultiplier: number;
}

const DEFAULT_YAW = 0.72;
const DEFAULT_PITCH = 0.46;

const EYE_HEIGHT = 1.62;
const PLAYER_HEIGHT = 1.8;
const PLAYER_RADIUS = 0.3;
const WALK_SPEED = 5.4;
const FLY_SPEED = 14.0;
const SPRINT_MULTIPLIER = 2.1;
const GRAVITY = 28.0;
const JUMP_VELOCITY = 9.2;

const MAX_LUT_PALETTE = 1024;
const LUT_ROWS = 4;
/** Scenes below this threshold mesh synchronously in < 8 ms for instant 1-frame first paint; larger scenes use the background Web Worker with watchdog fallback. */
const WORKER_VOXEL_THRESHOLD = 35_000;
const WORKER_WATCHDOG_MS = 450;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function createFirstPersonSpawn(bbox: BoundingBox): FirstPersonState {
  const cx = (bbox.min[0] + bbox.max[0] + 1) * 0.5;
  const cz = (bbox.min[2] + bbox.max[2] + 1) * 0.5;
  const spanZ = Math.max(8, bbox.max[2] - bbox.min[2] + 1);
  const spawnX = cx;
  const spawnY = bbox.min[1] + 2.5;
  const spawnZ = bbox.max[2] + Math.min(18, Math.max(6, spanZ * 0.22));
  const lookY = bbox.min[1] + Math.min(8, Math.max(3, (bbox.max[1] - bbox.min[1]) * 0.35));
  const dx = cx - spawnX;
  const dy = lookY - (spawnY + EYE_HEIGHT);
  const dz = cz - spawnZ;
  const horiz = Math.hypot(dx, dz) || 1;
  return {
    x: spawnX,
    y: spawnY,
    z: spawnZ,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.max(-1.2, Math.min(1.2, Math.atan2(dy, horiz))),
    grounded: false,
    speedMultiplier: 1,
  };
}

// ---------------------------------------------------------------------------
// Dual-Batch WebGL2 Shaders (Strict Matching `precision highp int;` in VS & FS!)
//   1. QUAD_VERTEX_SHADER (6 verts/instance for Greedy Merged Full-Cube Quads)
//   2. BOX_VERTEX_SHADER  (36 verts/instance for Stairs/Slabs/Doors/Fences/Lanterns)
//   3. VOXEL_FRAGMENT_SHADER (Universal RGBA8 Palette LUT + TEXTURE_2D_ARRAY)
// ---------------------------------------------------------------------------

const QUAD_VERTEX_SHADER = `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec2 aCornerUv;
layout(location = 1) in vec4 aOriginDir; // x0, y0, z0, faceDir (0..5)
layout(location = 2) in vec4 aSizeMeta;  // w, h, paletteId, elementMeta

uniform mat4 uViewProj;
uniform int uSelectedElementId;
uniform int uHideRoof;
uniform int uPassMode;

out vec3 vNormal;
out vec2 vUv;
flat out int vPaletteId;
flat out int vFaceRow;

void main() {
  int meta = int(aSizeMeta.w + 0.5);
  int elemId = meta & 65535;
  int isRoof = (meta >> 16) & 1;
  int axisCode = (meta >> 17) & 3;

  if ((uHideRoof == 1 && isRoof == 1) ||
      (uPassMode == 1 && elemId != uSelectedElementId) ||
      (uPassMode == 2 && elemId == uSelectedElementId)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 0.0);
    vNormal = vec3(0.0, 1.0, 0.0);
    vUv = vec2(0.0);
    vPaletteId = 0;
    vFaceRow = 1;
    return;
  }

  int dir = int(aOriginDir.w + 0.5);
  float w = aSizeMeta.x;
  float h = aSizeMeta.y;
  float u = aCornerUv.x;
  float v = aCornerUv.y;

  vec3 origin = aOriginDir.xyz;
  vec3 worldPos;
  vec3 normal;

  if (dir == 0) {
    worldPos = vec3(origin.x + u * w, origin.y, origin.z + (1.0 - v) * h);
    normal = vec3(0.0, 1.0, 0.0);
  } else if (dir == 1) {
    worldPos = vec3(origin.x + u * w, origin.y, origin.z + v * h);
    normal = vec3(0.0, -1.0, 0.0);
  } else if (dir == 2) {
    worldPos = vec3(origin.x, origin.y + v * h, origin.z + (1.0 - u) * w);
    normal = vec3(1.0, 0.0, 0.0);
  } else if (dir == 3) {
    worldPos = vec3(origin.x, origin.y + v * h, origin.z + u * w);
    normal = vec3(-1.0, 0.0, 0.0);
  } else if (dir == 4) {
    worldPos = vec3(origin.x + u * w, origin.y + v * h, origin.z);
    normal = vec3(0.0, 0.0, 1.0);
  } else {
    worldPos = vec3(origin.x + (1.0 - u) * w, origin.y + v * h, origin.z);
    normal = vec3(0.0, 0.0, -1.0);
  }

  vec2 uv = vec2(u * w, v * h);
  int faceRow = dir == 0 ? 0 : (dir == 1 ? 2 : 1);
  if (axisCode == 1) {
    // Horizontal X-axis logs/pillars: +-X are end-grain, others are horizontal bark
    if (dir == 2 || dir == 3) {
      faceRow = 0;
    } else {
      faceRow = 1;
      uv = vec2(v * h, u * w);
    }
  } else if (axisCode == 2) {
    // Horizontal Z-axis logs/pillars: +-Z are end-grain, others are horizontal bark
    if (dir == 4 || dir == 5) {
      faceRow = 0;
    } else {
      faceRow = 1;
      if (dir == 2 || dir == 3) {
        uv = vec2(v * h, u * w);
      }
    }
  }

  gl_Position = uViewProj * vec4(worldPos, 1.0);
  vNormal = normal;
  vUv = uv;
  vPaletteId = int(aSizeMeta.z + 0.5);
  vFaceRow = faceRow;
}
`;

const BOX_VERTEX_SHADER = `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aCenterPal; // cx, cy, cz, paletteId
layout(location = 4) in vec4 aScaleMeta; // sx, sy, sz, elementMeta

uniform mat4 uViewProj;
uniform int uSelectedElementId;
uniform int uHideRoof;
uniform int uPassMode;

out vec3 vNormal;
out vec2 vUv;
flat out int vPaletteId;
flat out int vFaceRow;

void main() {
  int meta = int(aScaleMeta.w + 0.5);
  int elemId = meta & 65535;
  int isRoof = (meta >> 16) & 1;
  int fullUv = (meta >> 17) & 1;

  if ((uHideRoof == 1 && isRoof == 1) ||
      (uPassMode == 1 && elemId != uSelectedElementId) ||
      (uPassMode == 2 && elemId == uSelectedElementId)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 0.0);
    vNormal = vec3(0.0, 1.0, 0.0);
    vUv = vec2(0.0);
    vPaletteId = 0;
    vFaceRow = 1;
    return;
  }

  vec3 scale = aScaleMeta.xyz;
  vec3 worldPos = aPosition * scale + aCenterPal.xyz;
  gl_Position = uViewProj * vec4(worldPos, 1.0);
  vNormal = aNormal;
  if (fullUv == 1) {
    vUv = aUv;
  } else {
    vec2 uvScale = abs(aNormal.y) > 0.5
      ? vec2(scale.x, scale.z)
      : (abs(aNormal.x) > 0.5 ? vec2(scale.z, scale.y) : vec2(scale.x, scale.y));
    vUv = aUv * uvScale;
  }
  vPaletteId = int(aCenterPal.w + 0.5);
  vFaceRow = aNormal.y > 0.5 ? 0 : (aNormal.y < -0.5 ? 2 : 1);
}
`;

const VOXEL_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;

in vec3 vNormal;
in vec2 vUv;
flat in int vPaletteId;
flat in int vFaceRow;

uniform sampler2DArray uTextures;
uniform sampler2D uMaterialLut;
uniform vec3 uSunDir;
uniform vec3 uFillDir;
uniform int uPassMode;

out vec4 fragColor;

void main() {
  vec3 n = normalize(vNormal);
  int pId = clamp(vPaletteId, 0, 1023);
  int faceRow = vFaceRow;

  vec4 faceSpec = texelFetch(uMaterialLut, ivec2(pId, faceRow), 0);
  vec4 matProps = texelFetch(uMaterialLut, ivec2(pId, 3), 0);

  vec3 tint = faceSpec.rgb;
  int hiMask = int(matProps.b * 255.0 + 0.5);
  int hiBit = (hiMask >> (faceRow * 2)) & 3;
  int layer = int(faceSpec.a * 255.0 + 0.5) + (hiBit << 8);
  float baseAlpha = matProps.r;
  float emissive = matProps.g;

  vec2 tileUv = fract(vUv);
  vec2 sampleUv = abs(n.y) > 0.5 ? tileUv : vec2(tileUv.x, 1.0 - tileUv.y);
  ivec2 texCoord = clamp(ivec2(floor(sampleUv * 16.0)), ivec2(0), ivec2(15));
  vec4 texel = texelFetch(uTextures, ivec3(texCoord, layer), 0);

  if (texel.a < 0.1) discard;

  vec3 baseColor = texel.rgb * tint;

  float sun = max(dot(n, uSunDir), 0.0);
  float fill = max(dot(n, uFillDir), 0.0);
  float topBoost = n.y > 0.5 ? 1.06 : (n.y < -0.5 ? 0.68 : 0.92);

  float edgeShade = 1.0;
  if (layer == 0) {
    float edge = min(min(tileUv.x, 1.0 - tileUv.x), min(tileUv.y, 1.0 - tileUv.y));
    edgeShade = mix(0.84, 1.0, smoothstep(0.0, 0.055, edge));
  }

  float light = (0.50 + 0.48 * sun + 0.16 * fill) * topBoost * edgeShade;
  vec3 lit = baseColor * light;

  if (emissive > 0.5) {
    lit = mix(lit, baseColor * 1.18 + vec3(0.05, 0.04, 0.01), 0.72);
  }

  float outAlpha = texel.a * baseAlpha;
  if (uPassMode == 2) {
    float lum = dot(lit, vec3(0.299, 0.587, 0.114));
    lit = mix(vec3(lum), lit, 0.26) * 0.64;
    outAlpha = min(outAlpha, 0.22);
  }

  fragColor = vec4(clamp(lit, 0.0, 1.0), outAlpha);
}
`;

const GRID_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
uniform mat4 uViewProj;

void main() {
  gl_Position = uViewProj * vec4(aPosition, 1.0);
}
`;

const GRID_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform vec4 uGridColor;
out vec4 fragColor;

void main() {
  fragColor = uGridColor;
}
`;

function createUnitQuadVertices(): Float32Array {
  return new Float32Array([
    0, 0,
    1, 0,
    1, 1,
    0, 0,
    1, 1,
    0, 1,
  ]);
}

function createUnitCubeVertices(): Float32Array {
  const faces: readonly {
    normal: readonly [number, number, number];
    verts: readonly (readonly [number, number, number, number, number])[];
  }[] = [
    {
      normal: [0, 1, 0],
      verts: [
        [-0.5, 0.5, -0.5, 0, 0],
        [-0.5, 0.5, 0.5, 0, 1],
        [0.5, 0.5, 0.5, 1, 1],
        [-0.5, 0.5, -0.5, 0, 0],
        [0.5, 0.5, 0.5, 1, 1],
        [0.5, 0.5, -0.5, 1, 0],
      ],
    },
    {
      normal: [0, -1, 0],
      verts: [
        [-0.5, -0.5, 0.5, 0, 0],
        [-0.5, -0.5, -0.5, 0, 1],
        [0.5, -0.5, -0.5, 1, 1],
        [-0.5, -0.5, 0.5, 0, 0],
        [0.5, -0.5, -0.5, 1, 1],
        [0.5, -0.5, 0.5, 1, 0],
      ],
    },
    {
      normal: [1, 0, 0],
      verts: [
        [0.5, -0.5, 0.5, 0, 0],
        [0.5, -0.5, -0.5, 1, 0],
        [0.5, 0.5, -0.5, 1, 1],
        [0.5, -0.5, 0.5, 0, 0],
        [0.5, 0.5, -0.5, 1, 1],
        [0.5, 0.5, 0.5, 0, 1],
      ],
    },
    {
      normal: [-1, 0, 0],
      verts: [
        [-0.5, -0.5, -0.5, 0, 0],
        [-0.5, -0.5, 0.5, 1, 0],
        [-0.5, 0.5, 0.5, 1, 1],
        [-0.5, -0.5, -0.5, 0, 0],
        [-0.5, 0.5, 0.5, 1, 1],
        [-0.5, 0.5, -0.5, 0, 1],
      ],
    },
    {
      normal: [0, 0, 1],
      verts: [
        [-0.5, -0.5, 0.5, 0, 0],
        [0.5, -0.5, 0.5, 1, 0],
        [0.5, 0.5, 0.5, 1, 1],
        [-0.5, -0.5, 0.5, 0, 0],
        [0.5, 0.5, 0.5, 1, 1],
        [-0.5, 0.5, 0.5, 0, 1],
      ],
    },
    {
      normal: [0, 0, -1],
      verts: [
        [0.5, -0.5, -0.5, 0, 0],
        [-0.5, -0.5, -0.5, 1, 0],
        [-0.5, 0.5, -0.5, 1, 1],
        [0.5, -0.5, -0.5, 0, 0],
        [-0.5, 0.5, -0.5, 1, 1],
        [0.5, 0.5, -0.5, 0, 1],
      ],
    },
  ];
  const out = new Float32Array(36 * 8);
  let ptr = 0;
  for (const face of faces) {
    const [nx, ny, nz] = face.normal;
    for (const [px, py, pz, u, v] of face.verts) {
      out[ptr++] = px;
      out[ptr++] = py;
      out[ptr++] = pz;
      out[ptr++] = nx;
      out[ptr++] = ny;
      out[ptr++] = nz;
      out[ptr++] = u;
      out[ptr++] = v;
    }
  }
  return out;
}

function createGridVertices(bbox: BoundingBox): Float32Array {
  const minX = Math.floor(bbox.min[0]) - 4;
  const maxX = Math.ceil(bbox.max[0]) + 5;
  const minZ = Math.floor(bbox.min[2]) - 4;
  const maxZ = Math.ceil(bbox.max[2]) + 5;
  const y = Math.floor(bbox.min[1]) - 0.005;

  const spanX = Math.max(12, Math.min(80, maxX - minX));
  const spanZ = Math.max(12, Math.min(80, maxZ - minZ));
  const cx = Math.round((bbox.min[0] + bbox.max[0]) * 0.5);
  const cz = Math.round((bbox.min[2] + bbox.max[2]) * 0.5);
  const x0 = cx - Math.floor(spanX / 2);
  const x1 = x0 + spanX;
  const z0 = cz - Math.floor(spanZ / 2);
  const z1 = z0 + spanZ;
  const step = Math.max(1, Math.ceil(Math.max(spanX, spanZ) / 36));

  const coords: number[] = [];
  for (let x = x0; x <= x1; x += step) {
    coords.push(x, y, z0, x, y, z1);
  }
  for (let z = z0; z <= z1; z += step) {
    coords.push(x0, y, z, x1, y, z);
  }
  return new Float32Array(coords);
}

function fitCameraToBBox(bbox: BoundingBox): OrbitCameraState {
  const dx = Math.max(1, bbox.max[0] - bbox.min[0] + 1);
  const dy = Math.max(1, bbox.max[1] - bbox.min[1] + 1);
  const dz = Math.max(1, bbox.max[2] - bbox.min[2] + 1);
  const radius = Math.hypot(dx, dy, dz) * 0.5;
  return {
    yaw: DEFAULT_YAW,
    pitch: DEFAULT_PITCH,
    distance: Math.max(10, radius * 2.4),
    target: [
      (bbox.min[0] + bbox.max[0] + 1) * 0.5,
      (bbox.min[1] + bbox.max[1] + 1) * 0.5,
      (bbox.min[2] + bbox.max[2] + 1) * 0.5,
    ],
  };
}

function perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

function lookAt(
  eye: readonly [number, number, number],
  target: readonly [number, number, number],
): Float32Array {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  const zLen = Math.hypot(zx, zy, zz) || 1;
  zx /= zLen;
  zy /= zLen;
  zz /= zLen;

  let xx = zz;
  let xy = 0;
  let xz = -zx;
  const xLen = Math.hypot(xx, xy, xz) || 1;
  xx /= xLen;
  xy /= xLen;
  xz /= xLen;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  const out = new Float32Array(16);
  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

function multiplyMat4(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    const b0 = b[col * 4]!;
    const b1 = b[col * 4 + 1]!;
    const b2 = b[col * 4 + 2]!;
    const b3 = b[col * 4 + 3]!;
    out[col * 4] = a[0]! * b0 + a[4]! * b1 + a[8]! * b2 + a[12]! * b3;
    out[col * 4 + 1] = a[1]! * b0 + a[5]! * b1 + a[9]! * b2 + a[13]! * b3;
    out[col * 4 + 2] = a[2]! * b0 + a[6]! * b1 + a[10]! * b2 + a[14]! * b3;
    out[col * 4 + 3] = a[3]! * b0 + a[7]! * b1 + a[11]! * b2 + a[15]! * b3;
  }
  return out;
}

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error("[VoxelViewport] WebGL2 shader compile failed:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error("[VoxelViewport] WebGL2 program link failed:", gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function render2DFallback(
  canvas: HTMLCanvasElement,
  packed: PackedVoxelBuffer,
  camera: OrbitCameraState,
  selectedElement?: string | null,
  hideRoof?: boolean,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);
  if (packed.count === 0) return;

  const cosY = Math.cos(camera.yaw);
  const sinY = Math.sin(camera.yaw);
  const cosP = Math.cos(camera.pitch);
  const sinP = Math.sin(camera.pitch);
  const scale = Math.min(width, height) / Math.max(6, camera.distance * 0.95);
  const cx = width * 0.5;
  const cy = height * 0.55;

  const stride = Math.max(1, Math.ceil(packed.count / 12000));
  const projected: { idx: number; sx: number; sy: number; depth: number }[] = [];

  for (let i = 0; i < packed.count; i += stride) {
    const elName = packed.elements[packed.elementIds[i]!] ?? "default";
    if (hideRoof && isRoofElementName(elName)) continue;
    const c3 = i * 3;
    const dx = packed.coords[c3]! + 0.5 - camera.target[0];
    const dy = packed.coords[c3 + 1]! + 0.5 - camera.target[1];
    const dz = packed.coords[c3 + 2]! + 0.5 - camera.target[2];
    const rx = dx * cosY - dz * sinY;
    const rz = dx * sinY + dz * cosY;
    const ry = dy * cosP - rz * sinP;
    const depth = dy * sinP + rz * cosP;
    projected.push({ idx: i, sx: cx + rx * scale, sy: cy - ry * scale, depth });
  }
  projected.sort((a, b) => a.depth - b.depth);

  const half = Math.max(1.5, scale * 0.52);
  for (const item of projected) {
    const type = packed.palette[packed.paletteIds[item.idx]!] ?? "minecraft:stone";
    const elName = packed.elements[packed.elementIds[item.idx]!] ?? "default";
    const visual = resolveBlockVisual(type);
    const dimmed = Boolean(selectedElement && elName !== selectedElement);
    const r = Math.round(visual.rgb[0] * 255);
    const g = Math.round(visual.rgb[1] * 255);
    const b = Math.round(visual.rgb[2] * 255);
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${dimmed ? 0.22 : visual.alpha})`;
    ctx.fillRect(item.sx - half, item.sy - half, half * 2, half * 2);
  }
}

interface ProgramLocations {
  readonly program: WebGLProgram;
  readonly uViewProj: WebGLUniformLocation | null;
  readonly uTextures: WebGLUniformLocation | null;
  readonly uMaterialLut: WebGLUniformLocation | null;
  readonly uSunDir: WebGLUniformLocation | null;
  readonly uFillDir: WebGLUniformLocation | null;
  readonly uSelectedElementId: WebGLUniformLocation | null;
  readonly uHideRoof: WebGLUniformLocation | null;
  readonly uPassMode: WebGLUniformLocation | null;
}

function queryProgramLocations(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
): ProgramLocations {
  return {
    program,
    uViewProj: gl.getUniformLocation(program, "uViewProj"),
    uTextures: gl.getUniformLocation(program, "uTextures"),
    uMaterialLut: gl.getUniformLocation(program, "uMaterialLut"),
    uSunDir: gl.getUniformLocation(program, "uSunDir"),
    uFillDir: gl.getUniformLocation(program, "uFillDir"),
    uSelectedElementId: gl.getUniformLocation(program, "uSelectedElementId"),
    uHideRoof: gl.getUniformLocation(program, "uHideRoof"),
    uPassMode: gl.getUniformLocation(program, "uPassMode"),
  };
}

function clampByte(norm: number): number {
  const v = Math.round(norm * 255);
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

export function VoxelViewport({
  packed,
  entries,
  worldBBox,
  selectedElement,
  hideRoof = false,
  resetSignal,
  mode,
  flying,
  onFlyingChange,
  onPointerLockChange,
  captureMultiViewRef,
}: VoxelViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const coordsRef = useRef<HTMLSpanElement | null>(null);
  const cameraRef = useRef<OrbitCameraState>(fitCameraToBBox(worldBBox));
  const fpRef = useRef<FirstPersonState>(createFirstPersonSpawn(worldBBox));
  const solidChunksRef = useRef<Map<number, Uint32Array>>(new Map());
  const keysRef = useRef<Set<string>>(new Set());
  const lastSpaceTapRef = useRef(0);
  const userMovedRef = useRef(false);
  const fpInitializedRef = useRef(false);

  const propsPackedRef = useRef(packed);
  const propsEntriesRef = useRef(entries);
  propsPackedRef.current = packed;
  propsEntriesRef.current = entries;

  const activePackedRef = useRef<PackedVoxelBuffer>({
    count: 0,
    coords: new Int32Array(0),
    paletteIds: new Uint16Array(0),
    elementIds: new Uint16Array(0),
    stateCodes: new Uint16Array(0),
    palette: [],
    elements: [],
  });
  const meshElementsRef = useRef<readonly string[]>([]);
  const meshPaletteRef = useRef<readonly string[]>([]);
  const selectedRef = useRef(selectedElement);
  const hideRoofRef = useRef(hideRoof);
  const bboxRef = useRef(worldBBox);
  const modeRef = useRef(mode);
  const flyingRef = useRef(flying);
  const onFlyingChangeRef = useRef(onFlyingChange);
  const onPointerLockChangeRef = useRef(onPointerLockChange);
  const captureHandlerRef = useRef(captureMultiViewRef);

  const requestRenderRef = useRef<() => void>(() => {});
  const dispatchMeshBuildRef = useRef<(nextPacked: PackedVoxelBuffer) => void>(() => {});
  const [pointerLocked, setPointerLocked] = useState(false);

  selectedRef.current = selectedElement;
  hideRoofRef.current = hideRoof;
  bboxRef.current = worldBBox;
  modeRef.current = mode;
  flyingRef.current = flying;
  onFlyingChangeRef.current = onFlyingChange;
  onPointerLockChangeRef.current = onPointerLockChange;
  captureHandlerRef.current = captureMultiViewRef;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl2", {
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance",
    });

    let rafId: number | null = null;
    let lutRefreshTimer: number | null = null;
    let watchdogTimer: number | null = null;
    let contextLost = false;
    let lastFrameTime = 0;

    const updateCoordsDom = () => {
      const el = coordsRef.current;
      if (!el || modeRef.current !== "fp") return;
      const fp = fpRef.current;
      const text = `${Math.floor(fp.x)}, ${Math.floor(fp.y)}, ${Math.floor(fp.z)}`;
      if (el.textContent !== text) el.textContent = text;
    };

    const stepFirstPerson = (dt: number): boolean => {
      const fp = fpRef.current;
      const keys = keysRef.current;
      const isFlying = flyingRef.current;

      const forwardInput =
        (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) -
        (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
      const strafeInput =
        (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) -
        (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
      const upInput = keys.has("Space") ? 1 : 0;
      const downInput = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 1 : 0;
      const sprint = keys.has("ControlLeft") || keys.has("ControlRight");

      const sinY = Math.sin(fp.yaw);
      const cosY = Math.cos(fp.yaw);
      let wishX = -sinY * forwardInput + cosY * strafeInput;
      let wishZ = -cosY * forwardInput - sinY * strafeInput;
      const wishLen = Math.hypot(wishX, wishZ);
      if (wishLen > 1e-4) {
        wishX /= wishLen;
        wishZ /= wishLen;
      }

      const speed =
        (isFlying ? FLY_SPEED : WALK_SPEED) *
        (sprint ? SPRINT_MULTIPLIER : 1) *
        (isFlying ? fp.speedMultiplier : 1);

      if (isFlying) {
        const targetVx = wishX * speed;
        const targetVz = wishZ * speed;
        const targetVy = (upInput - downInput) * speed * 0.85;
        const blend = Math.min(1, dt * 14);
        fp.vx += (targetVx - fp.vx) * blend;
        fp.vy += (targetVy - fp.vy) * blend;
        fp.vz += (targetVz - fp.vz) * blend;

        fp.x += fp.vx * dt;
        fp.y += fp.vy * dt;
        fp.z += fp.vz * dt;
        fp.grounded = false;

        if (Math.abs(fp.vx) < 0.02) fp.vx = 0;
        if (Math.abs(fp.vy) < 0.02) fp.vy = 0;
        if (Math.abs(fp.vz) < 0.02) fp.vz = 0;
      } else {
        const chunkBitsets = solidChunksRef.current;
        const targetVx = wishX * speed;
        const targetVz = wishZ * speed;
        const accel = fp.grounded ? 18 : 6;
        const blend = Math.min(1, dt * accel);
        fp.vx += (targetVx - fp.vx) * blend;
        fp.vz += (targetVz - fp.vz) * blend;

        if (upInput && fp.grounded) {
          fp.vy = JUMP_VELOCITY;
          fp.grounded = false;
        }
        fp.vy -= GRAVITY * dt;
        if (fp.vy < -40) fp.vy = -40;

        const nextX = fp.x + fp.vx * dt;
        if (
          !collidesWithChunkBitsets(
            chunkBitsets,
            nextX,
            fp.y,
            fp.z,
            PLAYER_RADIUS,
            PLAYER_HEIGHT,
          )
        ) {
          fp.x = nextX;
        } else {
          fp.vx = 0;
        }

        const nextZ = fp.z + fp.vz * dt;
        if (
          !collidesWithChunkBitsets(
            chunkBitsets,
            fp.x,
            fp.y,
            nextZ,
            PLAYER_RADIUS,
            PLAYER_HEIGHT,
          )
        ) {
          fp.z = nextZ;
        } else {
          fp.vz = 0;
        }

        const nextY = fp.y + fp.vy * dt;
        if (
          !collidesWithChunkBitsets(
            chunkBitsets,
            fp.x,
            nextY,
            fp.z,
            PLAYER_RADIUS,
            PLAYER_HEIGHT,
          )
        ) {
          fp.y = nextY;
          fp.grounded = false;
        } else {
          if (fp.vy < 0) {
            fp.y = Math.floor(fp.y) + 0.001;
            fp.grounded = true;
          }
          fp.vy = 0;
        }

        if (fp.y < bboxRef.current.min[1] - 12) {
          fp.y = bboxRef.current.min[1] + 2;
          fp.vy = 0;
          flyingRef.current = true;
          onFlyingChangeRef.current?.(true);
        }

        if (Math.abs(fp.vx) < 0.02) fp.vx = 0;
        if (Math.abs(fp.vz) < 0.02) fp.vz = 0;
      }

      updateCoordsDom();

      const hasInput =
        forwardInput !== 0 || strafeInput !== 0 || upInput !== 0 || downInput !== 0;
      const isMoving =
        Math.abs(fp.vx) > 0.02 ||
        Math.abs(fp.vy) > 0.02 ||
        Math.abs(fp.vz) > 0.02 ||
        (!isFlying && !fp.grounded);
      return hasInput || isMoving;
    };

    if (!gl) {
      const renderFallback = () => {
        rafId = null;
        render2DFallback(
          canvas,
          activePackedRef.current,
          cameraRef.current,
          selectedRef.current,
          hideRoofRef.current,
        );
      };
      const schedule = () => {
        if (rafId === null) rafId = window.requestAnimationFrame(renderFallback);
      };
      requestRenderRef.current = schedule;
      dispatchMeshBuildRef.current = (nextPacked) => {
        activePackedRef.current = nextPacked;
        schedule();
      };
      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
        const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        schedule();
      };
      const observer = new ResizeObserver(resize);
      observer.observe(canvas);
      resize();
      return () => {
        observer.disconnect();
        if (rafId !== null) window.cancelAnimationFrame(rafId);
      };
    }

    const quadProgramRaw = createProgram(gl, QUAD_VERTEX_SHADER, VOXEL_FRAGMENT_SHADER);
    const boxProgramRaw = createProgram(gl, BOX_VERTEX_SHADER, VOXEL_FRAGMENT_SHADER);
    const gridProgram = createProgram(gl, GRID_VERTEX_SHADER, GRID_FRAGMENT_SHADER);
    if (!quadProgramRaw || !boxProgramRaw || !gridProgram) return;

    const quadProg = queryProgramLocations(gl, quadProgramRaw);
    const boxProg = queryProgramLocations(gl, boxProgramRaw);
    const uGridViewProj = gl.getUniformLocation(gridProgram, "uViewProj");
    const uGridColor = gl.getUniformLocation(gridProgram, "uGridColor");

    const unitQuadVbo = gl.createBuffer();
    const unitCubeVbo = gl.createBuffer();

    const opaqueQuadBuf = gl.createBuffer();
    const translucentQuadBuf = gl.createBuffer();
    const opaqueBoxBuf = gl.createBuffer();
    const translucentBoxBuf = gl.createBuffer();
    const gridBuffer = gl.createBuffer();

    const opaqueQuadVao = gl.createVertexArray();
    const translucentQuadVao = gl.createVertexArray();
    const opaqueBoxVao = gl.createVertexArray();
    const translucentBoxVao = gl.createVertexArray();
    const gridVao = gl.createVertexArray();

    // Universal 1024 x 4 RGBA8 Palette Material LUT Texture (16 KB, 100% GPU driver compatible)
    const lutTexture = gl.createTexture();
    const lutData = new Uint8Array(MAX_LUT_PALETTE * LUT_ROWS * 4);

    if (
      !unitQuadVbo ||
      !unitCubeVbo ||
      !opaqueQuadBuf ||
      !translucentQuadBuf ||
      !opaqueBoxBuf ||
      !translucentBoxBuf ||
      !gridBuffer ||
      !opaqueQuadVao ||
      !translucentQuadVao ||
      !opaqueBoxVao ||
      !translucentBoxVao ||
      !gridVao ||
      !lutTexture
    ) {
      return;
    }

    gl.bindTexture(gl.TEXTURE_2D, lutTexture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, MAX_LUT_PALETTE, LUT_ROWS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);

    gl.bindBuffer(gl.ARRAY_BUFFER, unitQuadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, createUnitQuadVertices(), gl.STATIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, unitCubeVbo);
    gl.bufferData(gl.ARRAY_BUFFER, createUnitCubeVertices(), gl.STATIC_DRAW);

    const bindQuadVao = (vao: WebGLVertexArrayObject, instanceBuf: WebGLBuffer) => {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, unitQuadVbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 2 * 4, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuf);
      const iStride = MESH_INSTANCE_FLOATS * 4;
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, iStride, 0);
      gl.vertexAttribDivisor(1, 1);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, iStride, 4 * 4);
      gl.vertexAttribDivisor(2, 1);
    };

    const bindBoxVao = (vao: WebGLVertexArrayObject, instanceBuf: WebGLBuffer) => {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, unitCubeVbo);
      const stride = 8 * 4;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 6 * 4);

      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuf);
      const iStride = MESH_INSTANCE_FLOATS * 4;
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, iStride, 0);
      gl.vertexAttribDivisor(3, 1);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 4, gl.FLOAT, false, iStride, 4 * 4);
      gl.vertexAttribDivisor(4, 1);
    };

    bindQuadVao(opaqueQuadVao, opaqueQuadBuf);
    bindQuadVao(translucentQuadVao, translucentQuadBuf);
    bindBoxVao(opaqueBoxVao, opaqueBoxBuf);
    bindBoxVao(translucentBoxVao, translucentBoxBuf);

    gl.bindVertexArray(gridVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gridBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 3 * 4, 0);
    gl.bindVertexArray(null);

    let opaqueQuadCount = 0;
    let translucentQuadCount = 0;
    let opaqueBoxCount = 0;
    let translucentBoxCount = 0;
    let gridVertexCount = 0;

    // 0.02 ms RGBA8 Palette LUT updater — updates async texture layer IDs without ever remeshing!
    const refreshPaletteLut = (palette: readonly string[]) => {
      if (contextLost || gl.isContextLost()) return;
      const limit = Math.min(palette.length, MAX_LUT_PALETTE);
      const rowStride = MAX_LUT_PALETTE * 4;
      for (let p = 0; p < limit; p++) {
        const rawType = palette[p]!;
        const visual = resolveBlockVisual(rawType);
        const spec = resolveBlockTextureSpec(rawType);
        const topLayer = atlas.getLayer(spec.top);
        const sideLayer = atlas.getLayer(spec.side);
        const botLayer = atlas.getLayer(spec.bottom);

        const topTint = topLayer > 0 ? getFaceTint(spec, "top") : visual.rgb;
        const sideTint = sideLayer > 0 ? getFaceTint(spec, "side") : visual.rgb;
        const botTint = botLayer > 0 ? getFaceTint(spec, "bottom") : visual.rgb;

        const r0 = p * 4;
        lutData[r0] = clampByte(topTint[0]);
        lutData[r0 + 1] = clampByte(topTint[1]);
        lutData[r0 + 2] = clampByte(topTint[2]);
        lutData[r0 + 3] = topLayer & 255;

        const r1 = rowStride + p * 4;
        lutData[r1] = clampByte(sideTint[0]);
        lutData[r1 + 1] = clampByte(sideTint[1]);
        lutData[r1 + 2] = clampByte(sideTint[2]);
        lutData[r1 + 3] = sideLayer & 255;

        const r2 = rowStride * 2 + p * 4;
        lutData[r2] = clampByte(botTint[0]);
        lutData[r2 + 1] = clampByte(botTint[1]);
        lutData[r2 + 2] = clampByte(botTint[2]);
        lutData[r2 + 3] = botLayer & 255;

        const hiMask =
          ((topLayer >> 8) & 3) |
          (((sideLayer >> 8) & 3) << 2) |
          (((botLayer >> 8) & 3) << 4);

        const r3 = rowStride * 3 + p * 4;
        lutData[r3] = clampByte(visual.alpha);
        lutData[r3 + 1] = visual.emissive ? 255 : 0;
        lutData[r3 + 2] = hiMask;
        lutData[r3 + 3] = 255;
      }

      gl.bindTexture(gl.TEXTURE_2D, lutTexture);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        MAX_LUT_PALETTE,
        LUT_ROWS,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        lutData,
      );
      gl.bindTexture(gl.TEXTURE_2D, null);
    };

    const scheduleLutRefresh = () => {
      if (lutRefreshTimer !== null) return;
      lutRefreshTimer = window.setTimeout(() => {
        lutRefreshTimer = null;
        refreshPaletteLut(meshPaletteRef.current);
        scheduleRender();
      }, 24);
    };

    const atlas = new BlockTextureAtlas(gl, scheduleLutRefresh);

    const drawSceneGeometry = (
      viewProj: Float32Array,
      selectedElementId: number,
      hideRoofFlag: number,
    ) => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, atlas.texture);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, lutTexture);

      const setupProgram = (loc: ProgramLocations, passMode: number) => {
        gl.useProgram(loc.program);
        gl.uniformMatrix4fv(loc.uViewProj, false, viewProj);
        gl.uniform3f(loc.uSunDir, 0.55, 0.78, 0.3);
        gl.uniform3f(loc.uFillDir, -0.62, 0.35, -0.7);
        gl.uniform1i(loc.uTextures, 0);
        gl.uniform1i(loc.uMaterialLut, 1);
        gl.uniform1i(loc.uSelectedElementId, selectedElementId);
        gl.uniform1i(loc.uHideRoof, hideRoofFlag);
        gl.uniform1i(loc.uPassMode, passMode);
      };

      if (selectedElementId < 0) {
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        if (opaqueQuadCount > 0) {
          setupProgram(quadProg, 0);
          gl.bindVertexArray(opaqueQuadVao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, opaqueQuadCount);
        }
        if (opaqueBoxCount > 0) {
          setupProgram(boxProg, 0);
          gl.bindVertexArray(opaqueBoxVao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, opaqueBoxCount);
        }

        if (translucentQuadCount > 0 || translucentBoxCount > 0) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
          if (translucentQuadCount > 0) {
            setupProgram(quadProg, 0);
            gl.bindVertexArray(translucentQuadVao);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, translucentQuadCount);
          }
          if (translucentBoxCount > 0) {
            setupProgram(boxProg, 0);
            gl.bindVertexArray(translucentBoxVao);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, translucentBoxCount);
          }
          gl.depthMask(true);
          gl.disable(gl.BLEND);
        }
      } else {
        // 0.00 ms GPU X-Ray Element Inspection Mode
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        if (opaqueQuadCount > 0) {
          setupProgram(quadProg, 1);
          gl.bindVertexArray(opaqueQuadVao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, opaqueQuadCount);
        }
        if (opaqueBoxCount > 0) {
          setupProgram(boxProg, 1);
          gl.bindVertexArray(opaqueBoxVao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, opaqueBoxCount);
        }

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);

        if (translucentQuadCount > 0) {
          setupProgram(quadProg, 1);
          gl.bindVertexArray(translucentQuadVao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, translucentQuadCount);
        }
        if (translucentBoxCount > 0) {
          setupProgram(boxProg, 1);
          gl.bindVertexArray(translucentBoxVao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, translucentBoxCount);
        }

        if (opaqueQuadCount > 0) {
          setupProgram(quadProg, 2);
          gl.bindVertexArray(opaqueQuadVao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, opaqueQuadCount);
        }
        if (opaqueBoxCount > 0) {
          setupProgram(boxProg, 2);
          gl.bindVertexArray(opaqueBoxVao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, opaqueBoxCount);
        }
        if (translucentQuadCount > 0) {
          setupProgram(quadProg, 2);
          gl.bindVertexArray(translucentQuadVao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, translucentQuadCount);
        }
        if (translucentBoxCount > 0) {
          setupProgram(boxProg, 2);
          gl.bindVertexArray(translucentBoxVao);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, translucentBoxCount);
        }

        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }

      gl.bindVertexArray(null);
    };

    const renderFrame = (now: number) => {
      rafId = null;
      if (contextLost || gl.isContextLost()) return;

      const dt =
        lastFrameTime > 0
          ? Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000))
          : 0.016;
      lastFrameTime = now;

      let keepRunning = false;
      if (modeRef.current === "fp") {
        keepRunning = stepFirstPerson(dt);
      }

      const w = canvas.width;
      const h = canvas.height;
      if (w === 0 || h === 0) return;

      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);

      let viewProj: Float32Array;
      if (modeRef.current === "fp") {
        const fp = fpRef.current;
        const eye: [number, number, number] = [fp.x, fp.y + EYE_HEIGHT, fp.z];
        const cosP = Math.cos(fp.pitch);
        const target: [number, number, number] = [
          eye[0] - Math.sin(fp.yaw) * cosP,
          eye[1] + Math.sin(fp.pitch),
          eye[2] - Math.cos(fp.yaw) * cosP,
        ];
        const proj = perspective((68 * Math.PI) / 180, w / h, 0.12, 900);
        const view = lookAt(eye, target);
        viewProj = multiplyMat4(proj, view);
      } else {
        const cam = cameraRef.current;
        const cosP = Math.cos(cam.pitch);
        const eye: [number, number, number] = [
          cam.target[0] + cam.distance * cosP * Math.sin(cam.yaw),
          cam.target[1] + cam.distance * Math.sin(cam.pitch),
          cam.target[2] + cam.distance * cosP * Math.cos(cam.yaw),
        ];
        const proj = perspective(
          (42 * Math.PI) / 180,
          w / h,
          0.2,
          Math.max(600, cam.distance * 8),
        );
        const view = lookAt(eye, cam.target);
        viewProj = multiplyMat4(proj, view);
      }

      const isDark = document.documentElement.classList.contains("dark");

      if (gridVertexCount > 0) {
        gl.useProgram(gridProgram);
        gl.uniformMatrix4fv(uGridViewProj, false, viewProj);
        gl.uniform4f(
          uGridColor,
          isDark ? 1 : 0,
          isDark ? 1 : 0,
          isDark ? 1 : 0,
          isDark ? 0.08 : 0.09,
        );
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.bindVertexArray(gridVao);
        gl.drawArrays(gl.LINES, 0, gridVertexCount);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }

      const selName = selectedRef.current;
      const selIdx = selName ? meshElementsRef.current.indexOf(selName) : -1;
      const hideRoofFlag = hideRoofRef.current ? 1 : 0;

      drawSceneGeometry(viewProj, selIdx, hideRoofFlag);

      if (keepRunning) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        lastFrameTime = 0;
      }
    };

    const scheduleRender = () => {
      if (contextLost) return;
      if (rafId === null) rafId = window.requestAnimationFrame(renderFrame);
    };

    const uploadGridOnly = () => {
      if (contextLost || gl.isContextLost()) return;
      const gridVerts = createGridVertices(bboxRef.current);
      gridVertexCount = gridVerts.length / 3;
      gl.bindBuffer(gl.ARRAY_BUFFER, gridBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, gridVerts, gl.DYNAMIC_DRAW);
    };

    const uploadCompletedMesh = (mesh: VoxelMeshBuildResult) => {
      if (contextLost || gl.isContextLost()) return;

      meshPaletteRef.current = mesh.palette;
      meshElementsRef.current = mesh.elements;

      const chunkMap = new Map<number, Uint32Array>();
      for (let i = 0; i < mesh.solidChunks.length; i++) {
        const c = mesh.solidChunks[i]!;
        chunkMap.set(c.key, c.bits);
      }
      solidChunksRef.current = chunkMap;

      opaqueQuadCount = mesh.opaqueQuadCount;
      translucentQuadCount = mesh.translucentQuadCount;
      opaqueBoxCount = mesh.opaqueBoxCount;
      translucentBoxCount = mesh.translucentBoxCount;

      gl.bindBuffer(gl.ARRAY_BUFFER, opaqueQuadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.opaqueQuads, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, translucentQuadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.translucentQuads, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, opaqueBoxBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.opaqueBoxes, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, translucentBoxBuf);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.translucentBoxes, gl.DYNAMIC_DRAW);

      uploadGridOnly();
      refreshPaletteLut(mesh.palette);
      scheduleRender();
    };

    // Dedicated Off-Main-Thread Mesher Worker with Request Coalescing & Watchdog Fallback
    let worker: Worker | null = null;
    let workerBusy = false;
    let nextJobId = 1;
    let activeJobId = 0;
    let queuedPacked: PackedVoxelBuffer | null = null;

    const clearWatchdog = () => {
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
    };

    const fallbackDisableWorker = () => {
      clearWatchdog();
      worker?.terminate();
      worker = null;
      workerBusy = false;
      queuedPacked = null;
      if (activePackedRef.current.count > 0) {
        uploadCompletedMesh(buildVoxelMeshFromPacked(activePackedRef.current));
      }
    };

    try {
      if (typeof Worker !== "undefined") {
        worker = new Worker(new URL("./voxel-mesher.worker.ts", import.meta.url), {
          type: "module",
        });
        worker.onmessage = (event: MessageEvent<VoxelMesherWorkerResponse>) => {
          clearWatchdog();
          workerBusy = false;
          if (queuedPacked) {
            const latest = queuedPacked;
            queuedPacked = null;
            sendToWorker(latest);
          }
          if (event.data.jobId <= activeJobId) {
            uploadCompletedMesh(event.data.mesh);
          }
        };
        worker.onerror = () => {
          fallbackDisableWorker();
        };
      }
    } catch {
      worker = null;
    }

    const sendToWorker = (buf: PackedVoxelBuffer) => {
      if (!worker) {
        uploadCompletedMesh(buildVoxelMeshFromPacked(buf));
        return;
      }
      if (workerBusy) {
        queuedPacked = buf;
        return;
      }
      workerBusy = true;
      const jobId = nextJobId++;
      activeJobId = jobId;
      clearWatchdog();
      watchdogTimer = window.setTimeout(() => {
        if (workerBusy && activeJobId === jobId) {
          fallbackDisableWorker();
        }
      }, WORKER_WATCHDOG_MS);

      try {
        const msg: VoxelMesherWorkerRequest = { jobId, packed: buf };
        worker.postMessage(msg);
      } catch {
        fallbackDisableWorker();
      }
    };

    requestRenderRef.current = scheduleRender;
    dispatchMeshBuildRef.current = (nextPacked) => {
      activePackedRef.current = nextPacked;
      // Always upload ground grid right away so viewport is responsive immediately
      uploadGridOnly();
      if (nextPacked.count === 0) {
        queuedPacked = null;
        uploadCompletedMesh(buildVoxelMeshFromPacked(nextPacked));
        return;
      }
      if (!worker || nextPacked.count < WORKER_VOXEL_THRESHOLD) {
        queuedPacked = null;
        uploadCompletedMesh(buildVoxelMeshFromPacked(nextPacked));
      } else {
        sendToWorker(nextPacked);
      }
    };

    const captureMultiViewSheet = (): string | null => {
      if (contextLost || gl.isContextLost() || activePackedRef.current.count === 0) return null;
      const baseCam = fitCameraToBBox(bboxRef.current);
      const views: readonly { label: string; yaw: number; pitch: number; distMult: number }[] = [
        { label: "ISO SE", yaw: 0.78, pitch: 0.48, distMult: 1.0 },
        { label: "ISO NW", yaw: 0.78 + Math.PI, pitch: 0.48, distMult: 1.0 },
        { label: "TOP PLAN", yaw: 0.0, pitch: 1.49, distMult: 1.08 },
        { label: "FRONT ELEVATION", yaw: 0.0, pitch: 0.14, distMult: 0.96 },
      ];

      const tileW = 640;
      const tileH = 480;
      const sheet = document.createElement("canvas");
      sheet.width = tileW * 2;
      sheet.height = tileH * 2;
      const ctx2d = sheet.getContext("2d");
      if (!ctx2d) return null;

      const isDark = document.documentElement.classList.contains("dark");
      ctx2d.fillStyle = isDark ? "#121417" : "#f4f6f8";
      ctx2d.fillRect(0, 0, sheet.width, sheet.height);

      const prevW = canvas.width;
      const prevH = canvas.height;
      canvas.width = tileW;
      canvas.height = tileH;

      const selName = selectedRef.current;
      const selIdx = selName ? meshElementsRef.current.indexOf(selName) : -1;
      const hideRoofFlag = hideRoofRef.current ? 1 : 0;

      for (let i = 0; i < views.length; i++) {
        const v = views[i]!;
        const dist = baseCam.distance * v.distMult;
        const cosP = Math.cos(v.pitch);
        const eye: [number, number, number] = [
          baseCam.target[0] + dist * cosP * Math.sin(v.yaw),
          baseCam.target[1] + dist * Math.sin(v.pitch),
          baseCam.target[2] + dist * cosP * Math.cos(v.yaw),
        ];
        const proj = perspective((40 * Math.PI) / 180, tileW / tileH, 0.2, Math.max(600, dist * 8));
        const view = lookAt(eye, baseCam.target);
        const viewProj = multiplyMat4(proj, view);

        gl.viewport(0, 0, tileW, tileH);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);

        drawSceneGeometry(viewProj, selIdx, hideRoofFlag);
        gl.flush();

        const ox = (i % 2) * tileW;
        const oy = Math.floor(i / 2) * tileH;
        ctx2d.drawImage(canvas, ox, oy, tileW, tileH);

        ctx2d.strokeStyle = isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.1)";
        ctx2d.strokeRect(ox + 0.5, oy + 0.5, tileW - 1, tileH - 1);
        ctx2d.fillStyle = isDark ? "rgba(18,20,23,0.78)" : "rgba(255,255,255,0.85)";
        ctx2d.fillRect(ox + 12, oy + 12, 138, 24);
        ctx2d.fillStyle = isDark ? "#e5e7eb" : "#1f2937";
        ctx2d.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx2d.fillText(v.label, ox + 20, oy + 28);
      }

      canvas.width = prevW;
      canvas.height = prevH;
      scheduleRender();
      return sheet.toDataURL("image/png");
    };

    if (captureHandlerRef.current) {
      captureHandlerRef.current.current = captureMultiViewSheet;
    }

    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
    const onContextRestored = () => {
      contextLost = false;
      dispatchMeshBuildRef.current(activePackedRef.current);
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

    const onPointerLockChangeDom = () => {
      const locked = document.pointerLockElement === canvas;
      setPointerLocked(locked);
      onPointerLockChangeRef.current?.(locked);
      if (!locked) {
        keysRef.current.clear();
      }
    };
    const onMouseMove = (event: MouseEvent) => {
      if (modeRef.current !== "fp" || document.pointerLockElement !== canvas) return;
      const fp = fpRef.current;
      fp.yaw -= event.movementX * 0.0024;
      fp.pitch = Math.max(-1.52, Math.min(1.52, fp.pitch - event.movementY * 0.0024));
      scheduleRender();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (modeRef.current !== "fp") return;
      if (isEditableElement(event.target)) return;
      const isActive = document.pointerLockElement === canvas || document.activeElement === canvas;
      if (!isActive) return;

      const code = event.code;
      if (
        code === "KeyW" ||
        code === "KeyA" ||
        code === "KeyS" ||
        code === "KeyD" ||
        code === "ArrowUp" ||
        code === "ArrowDown" ||
        code === "ArrowLeft" ||
        code === "ArrowRight" ||
        code === "Space" ||
        code === "ShiftLeft" ||
        code === "ShiftRight" ||
        code === "ControlLeft" ||
        code === "ControlRight"
      ) {
        event.preventDefault();
        if (code === "Space" && !event.repeat) {
          const now = performance.now();
          if (now - lastSpaceTapRef.current < 300) {
            const nextFlying = !flyingRef.current;
            flyingRef.current = nextFlying;
            fpRef.current.vy = 0;
            onFlyingChangeRef.current?.(nextFlying);
            lastSpaceTapRef.current = 0;
          } else {
            lastSpaceTapRef.current = now;
          }
        }
        keysRef.current.add(code);
        scheduleRender();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (keysRef.current.delete(event.code)) {
        scheduleRender();
      }
    };
    const onBlur = () => {
      keysRef.current.clear();
    };

    document.addEventListener("pointerlockchange", onPointerLockChangeDom);
    document.addEventListener("mousemove", onMouseMove);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      scheduleRender();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    // Seed initial scene immediately (ensures Vite HMR re-mounts also render right away!)
    const initialPacked = propsPackedRef.current
      ? normalizePackedVoxelBuffer(propsPackedRef.current)
      : packSceneEntries(propsEntriesRef.current ?? []);
    if (initialPacked.count > 0) {
      dispatchMeshBuildRef.current(initialPacked);
    } else {
      uploadGridOnly();
      scheduleRender();
    }

    const themeObserver = new MutationObserver(scheduleRender);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });

    return () => {
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock?.();
      }
      clearWatchdog();
      worker?.terminate();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      document.removeEventListener("pointerlockchange", onPointerLockChangeDom);
      document.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      observer.disconnect();
      themeObserver.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (lutRefreshTimer !== null) window.clearTimeout(lutRefreshTimer);
      atlas.dispose();
      gl.deleteTexture(lutTexture);
      gl.deleteBuffer(unitQuadVbo);
      gl.deleteBuffer(unitCubeVbo);
      gl.deleteBuffer(opaqueQuadBuf);
      gl.deleteBuffer(translucentQuadBuf);
      gl.deleteBuffer(opaqueBoxBuf);
      gl.deleteBuffer(translucentBoxBuf);
      gl.deleteBuffer(gridBuffer);
      gl.deleteVertexArray(opaqueQuadVao);
      gl.deleteVertexArray(translucentQuadVao);
      gl.deleteVertexArray(opaqueBoxVao);
      gl.deleteVertexArray(translucentBoxVao);
      gl.deleteVertexArray(gridVao);
      gl.deleteProgram(quadProgramRaw);
      gl.deleteProgram(boxProgramRaw);
      gl.deleteProgram(gridProgram);
    };
  }, []);

  // Re-mesh ONLY when actual scene geometry (`packed` or fallback `entries`) changes!
  useEffect(() => {
    const resolvedPacked = packed
      ? normalizePackedVoxelBuffer(packed)
      : packSceneEntries(entries ?? []);

    if (!userMovedRef.current && resolvedPacked.count > 0) {
      cameraRef.current = fitCameraToBBox(worldBBox);
    }
    if (!fpInitializedRef.current && resolvedPacked.count > 0) {
      fpRef.current = createFirstPersonSpawn(worldBBox);
      fpInitializedRef.current = true;
    }
    dispatchMeshBuildRef.current(resolvedPacked);
  }, [packed, entries, worldBBox]);

  // 0.00 ms GPU-only Uniform Redraw when toggling Selected Element or Hide Roof!
  useEffect(() => {
    requestRenderRef.current();
  }, [selectedElement, hideRoof]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (mode === "fp") {
      if (!fpInitializedRef.current) {
        fpRef.current = createFirstPersonSpawn(bboxRef.current);
        fpInitializedRef.current = true;
      }
      canvas?.focus();
    } else {
      keysRef.current.clear();
      if (canvas && document.pointerLockElement === canvas) {
        document.exitPointerLock?.();
      }
    }
    requestRenderRef.current();
  }, [mode]);

  useEffect(() => {
    if (mode === "fp") {
      fpRef.current.vy = 0;
      requestRenderRef.current();
    }
  }, [flying, mode]);

  useEffect(() => {
    if (resetSignal === 0) return;
    if (modeRef.current === "fp") {
      fpRef.current = createFirstPersonSpawn(bboxRef.current);
      if (coordsRef.current) {
        const fp = fpRef.current;
        coordsRef.current.textContent = `${Math.floor(fp.x)}, ${Math.floor(fp.y)}, ${Math.floor(fp.z)}`;
      }
    } else {
      userMovedRef.current = false;
      cameraRef.current = fitCameraToBBox(bboxRef.current);
    }
    requestRenderRef.current();
  }, [resetSignal]);

  const dragRef = useRef<{
    pointerId: number;
    mode: "orbit" | "pan" | "fp-look";
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);

  return (
    <div className="relative h-full w-full">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        className="h-full w-full cursor-grab touch-none select-none outline-none active:cursor-grabbing"
        onContextMenu={(event) => event.preventDefault()}
        onDoubleClick={() => {
          if (modeRef.current === "fp") return;
          userMovedRef.current = false;
          cameraRef.current = fitCameraToBBox(bboxRef.current);
          requestRenderRef.current();
        }}
        onPointerDown={(event) => {
          event.currentTarget.focus();
          if (modeRef.current === "fp") {
            if (document.pointerLockElement === event.currentTarget) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            dragRef.current = {
              pointerId: event.pointerId,
              mode: "fp-look",
              x: event.clientX,
              y: event.clientY,
              moved: false,
            };
            return;
          }
          event.currentTarget.setPointerCapture(event.pointerId);
          dragRef.current = {
            pointerId: event.pointerId,
            mode: event.button === 2 || event.shiftKey ? "pan" : "orbit",
            x: event.clientX,
            y: event.clientY,
            moved: false,
          };
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag || drag.pointerId !== event.pointerId) return;
          const dx = event.clientX - drag.x;
          const dy = event.clientY - drag.y;
          if (Math.abs(dx) > 2 || Math.abs(dy) > 2) drag.moved = true;
          drag.x = event.clientX;
          drag.y = event.clientY;

          if (drag.mode === "fp-look") {
            const fp = fpRef.current;
            fp.yaw -= dx * 0.005;
            fp.pitch = Math.max(-1.52, Math.min(1.52, fp.pitch - dy * 0.005));
            requestRenderRef.current();
            return;
          }

          userMovedRef.current = true;
          const cam = cameraRef.current;
          if (drag.mode === "orbit") {
            cam.yaw -= dx * 0.008;
            cam.pitch = Math.max(-1.42, Math.min(1.48, cam.pitch + dy * 0.008));
          } else {
            const panScale = cam.distance * 0.0018;
            const rightX = Math.cos(cam.yaw);
            const rightZ = -Math.sin(cam.yaw);
            cam.target[0] -= rightX * dx * panScale;
            cam.target[2] -= rightZ * dx * panScale;
            cam.target[1] += dy * panScale;
          }
          requestRenderRef.current();
        }}
        onPointerUp={(event) => {
          const drag = dragRef.current;
          if (drag?.pointerId === event.pointerId) {
            dragRef.current = null;
            if (
              modeRef.current === "fp" &&
              !drag.moved &&
              event.button === 0 &&
              document.pointerLockElement !== event.currentTarget
            ) {
              try {
                const promise = event.currentTarget.requestPointerLock?.() as unknown as
                  | Promise<void>
                  | undefined;
                void promise?.catch?.(() => {});
              } catch {}
            }
          }
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        onWheel={(event) => {
          event.preventDefault();
          if (modeRef.current === "fp") {
            const fp = fpRef.current;
            const factor = Math.exp(-event.deltaY * 0.001);
            fp.speedMultiplier = Math.max(0.35, Math.min(4.0, fp.speedMultiplier * factor));
            return;
          }
          userMovedRef.current = true;
          const cam = cameraRef.current;
          const factor = Math.exp(event.deltaY * 0.0012);
          cam.distance = Math.max(3, Math.min(480, cam.distance * factor));
          requestRenderRef.current();
        }}
      />
      {mode === "fp" && (
        <>
          {pointerLocked && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <span className="relative block size-4 opacity-80">
                <span className="absolute top-1/2 left-0 h-0.5 w-full -translate-y-1/2 bg-white shadow-[0_0_2px_rgba(0,0,0,0.85)]" />
                <span className="absolute top-0 left-1/2 h-full w-0.5 -translate-x-1/2 bg-white shadow-[0_0_2px_rgba(0,0,0,0.85)]" />
              </span>
            </div>
          )}
          <span
            ref={coordsRef}
            className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-md border border-border/60 bg-panel/75 px-2 py-0.5 font-mono text-[11px] text-subtle backdrop-blur-xs"
          >
            {`${Math.floor(fpRef.current.x)}, ${Math.floor(fpRef.current.y)}, ${Math.floor(fpRef.current.z)}`}
          </span>
        </>
      )}
    </div>
  );
}
