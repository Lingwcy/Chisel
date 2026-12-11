import { useEffect, useRef } from "react";
import type { BoundingBox, VoxelSceneEntry } from "@eta/core/shared/voxel";
import { resolveBlockVisual } from "./block-colors";
import { BlockTextureAtlas, getFaceTint, resolveBlockTextureSpec } from "./block-textures";

export interface VoxelViewportProps {
  entries: readonly VoxelSceneEntry[];
  worldBBox: BoundingBox;
  selectedElement?: string | null;
  resetSignal: number;
}

interface CameraState {
  yaw: number;
  pitch: number;
  distance: number;
  target: [number, number, number];
}

const DEFAULT_YAW = 0.72;
const DEFAULT_PITCH = 0.46;

const PACK_OFFSET = 16384;
const PACK_STRIDE = 32768;

// Per-instance float layout (11 floats = 44 bytes):
// offset(3), tintColor(4), emissive(1), texLayers(3: top, side, bottom)
const INSTANCE_FLOATS = 11;

function packCoord(x: number, y: number, z: number): number {
  return ((x + PACK_OFFSET) * PACK_STRIDE + (y + PACK_OFFSET)) * PACK_STRIDE + (z + PACK_OFFSET);
}

const CUBE_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec3 aOffset;
layout(location = 4) in vec4 aColor;
layout(location = 5) in float aEmissive;
layout(location = 6) in vec3 aTexLayers;

uniform mat4 uViewProj;

out vec3 vNormal;
out vec2 vUv;
out vec4 vColor;
out float vEmissive;
out vec3 vTexLayers;

void main() {
  vec3 worldPos = aPosition + aOffset;
  gl_Position = uViewProj * vec4(worldPos, 1.0);
  vNormal = aNormal;
  vUv = aUv;
  vColor = aColor;
  vEmissive = aEmissive;
  vTexLayers = aTexLayers;
}
`;

const CUBE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp sampler2DArray;

in vec3 vNormal;
in vec2 vUv;
in vec4 vColor;
in float vEmissive;
in vec3 vTexLayers;

uniform sampler2DArray uTextures;
uniform vec3 uSunDir;
uniform vec3 uFillDir;

out vec4 fragColor;

void main() {
  vec3 n = normalize(vNormal);
  float layer = n.y > 0.5 ? vTexLayers.x : (n.y < -0.5 ? vTexLayers.z : vTexLayers.y);
  // Flip V on side faces so HTML canvas/PNG top-down coordinates align right-side up.
  vec2 sampleUv = abs(n.y) > 0.5 ? vUv : vec2(vUv.x, 1.0 - vUv.y);
  vec4 texel = texture(uTextures, vec3(sampleUv, layer));

  if (texel.a < 0.1) discard;

  // For grass_block_side, keep dirt brown while tinting top face green.
  vec3 tint = vColor.rgb;
  if (layer > 0.5 && n.y <= 0.5 && vTexLayers.x != vTexLayers.y) {
    tint = vec3(1.0);
  }

  vec3 baseColor = texel.rgb * tint;

  float sun = max(dot(n, uSunDir), 0.0);
  float fill = max(dot(n, uFillDir), 0.0);
  float topBoost = n.y > 0.5 ? 1.06 : (n.y < -0.5 ? 0.68 : 0.92);

  // Apply subtle synthetic seam only when falling back to untextured layer 0.
  float edgeShade = 1.0;
  if (layer < 0.5) {
    float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    edgeShade = mix(0.84, 1.0, smoothstep(0.0, 0.055, edge));
  }

  float light = (0.50 + 0.48 * sun + 0.16 * fill) * topBoost * edgeShade;
  vec3 lit = baseColor * light;

  if (vEmissive > 0.5) {
    lit = mix(lit, baseColor * 1.18 + vec3(0.05, 0.04, 0.01), 0.72);
  } else if (vEmissive < -0.5) {
    float lum = dot(lit, vec3(0.299, 0.587, 0.114));
    lit = mix(vec3(lum), lit, 0.28) * 0.62;
  }

  fragColor = vec4(clamp(lit, 0.0, 1.0), texel.a * vColor.a);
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

function fitCameraToBBox(bbox: BoundingBox): CameraState {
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
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function isSurrounded(set: ReadonlySet<number>, x: number, y: number, z: number): boolean {
  return (
    set.has(packCoord(x + 1, y, z)) &&
    set.has(packCoord(x - 1, y, z)) &&
    set.has(packCoord(x, y + 1, z)) &&
    set.has(packCoord(x, y - 1, z)) &&
    set.has(packCoord(x, y, z + 1)) &&
    set.has(packCoord(x, y, z - 1))
  );
}

/**
 * Pack visible voxel instances with 6-neighbor opaque occlusion culling
 * and vanilla Minecraft texture atlas layer lookup.
 */
function packInstances(
  entries: readonly VoxelSceneEntry[],
  atlas: BlockTextureAtlas,
  selectedElement?: string | null,
): { opaque: Float32Array; opaqueCount: number; translucent: Float32Array; translucentCount: number } {
  const opaqueSet = new Set<number>();
  const allSolidSet = selectedElement ? new Set<number>() : null;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    const visual = resolveBlockVisual(entry.type);
    if (visual.alpha < 0.99) continue;
    const key = packCoord(entry.x, entry.y, entry.z);
    if (allSolidSet) allSolidSet.add(key);
    if (!selectedElement || entry.element === selectedElement) {
      opaqueSet.add(key);
    }
  }

  let opaqueCount = 0;
  let translucentCount = 0;
  const visibleMask = new Uint8Array(entries.length);

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    const visual = resolveBlockVisual(entry.type);
    const dimmed = Boolean(selectedElement && entry.element !== selectedElement);
    const alpha = dimmed ? Math.min(visual.alpha, 0.35) : visual.alpha;

    if (alpha >= 0.99) {
      if (isSurrounded(opaqueSet, entry.x, entry.y, entry.z)) continue;
      visibleMask[i] = 1;
      opaqueCount++;
    } else {
      if (dimmed && allSolidSet && isSurrounded(allSolidSet, entry.x, entry.y, entry.z)) continue;
      visibleMask[i] = 2;
      translucentCount++;
    }
  }

  const opaque = new Float32Array(opaqueCount * INSTANCE_FLOATS);
  const translucent = new Float32Array(translucentCount * INSTANCE_FLOATS);
  let oPtr = 0;
  let tPtr = 0;

  for (let i = 0; i < entries.length; i++) {
    const kind = visibleMask[i];
    if (kind === 0) continue;
    const entry = entries[i]!;
    const visual = resolveBlockVisual(entry.type);
    const spec = resolveBlockTextureSpec(entry.type);
    const topLayer = atlas.getLayer(spec.top);
    const sideLayer = atlas.getLayer(spec.side);
    const bottomLayer = atlas.getLayer(spec.bottom);

    const hasAnyTexture = topLayer > 0 || sideLayer > 0 || bottomLayer > 0;
    const tint = hasAnyTexture ? getFaceTint(spec, "top") : visual.rgb;

    const dimmed = Boolean(selectedElement && entry.element !== selectedElement);
    const emissiveFlag = dimmed ? -1 : visual.emissive ? 1 : 0;
    const alpha = dimmed ? Math.min(visual.alpha, 0.35) : visual.alpha;

    if (kind === 1) {
      opaque[oPtr++] = entry.x + 0.5;
      opaque[oPtr++] = entry.y + 0.5;
      opaque[oPtr++] = entry.z + 0.5;
      opaque[oPtr++] = tint[0];
      opaque[oPtr++] = tint[1];
      opaque[oPtr++] = tint[2];
      opaque[oPtr++] = alpha;
      opaque[oPtr++] = emissiveFlag;
      opaque[oPtr++] = topLayer;
      opaque[oPtr++] = sideLayer;
      opaque[oPtr++] = bottomLayer;
    } else {
      translucent[tPtr++] = entry.x + 0.5;
      translucent[tPtr++] = entry.y + 0.5;
      translucent[tPtr++] = entry.z + 0.5;
      translucent[tPtr++] = tint[0];
      translucent[tPtr++] = tint[1];
      translucent[tPtr++] = tint[2];
      translucent[tPtr++] = alpha;
      translucent[tPtr++] = emissiveFlag;
      translucent[tPtr++] = topLayer;
      translucent[tPtr++] = sideLayer;
      translucent[tPtr++] = bottomLayer;
    }
  }

  return { opaque, opaqueCount, translucent, translucentCount };
}

function render2DFallback(
  canvas: HTMLCanvasElement,
  entries: readonly VoxelSceneEntry[],
  camera: CameraState,
  selectedElement?: string | null,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);
  if (entries.length === 0) return;

  const cosY = Math.cos(camera.yaw);
  const sinY = Math.sin(camera.yaw);
  const cosP = Math.cos(camera.pitch);
  const sinP = Math.sin(camera.pitch);
  const scale = Math.min(width, height) / Math.max(6, camera.distance * 0.95);
  const cx = width * 0.5;
  const cy = height * 0.55;

  const projected = entries.map((entry) => {
    const dx = entry.x + 0.5 - camera.target[0];
    const dy = entry.y + 0.5 - camera.target[1];
    const dz = entry.z + 0.5 - camera.target[2];
    const rx = dx * cosY - dz * sinY;
    const rz = dx * sinY + dz * cosY;
    const ry = dy * cosP - rz * sinP;
    const depth = dy * sinP + rz * cosP;
    return { entry, sx: cx + rx * scale, sy: cy - ry * scale, depth };
  });
  projected.sort((a, b) => a.depth - b.depth);

  const half = Math.max(1.5, scale * 0.52);
  for (const item of projected) {
    const visual = resolveBlockVisual(item.entry.type);
    const dimmed = Boolean(selectedElement && item.entry.element !== selectedElement);
    const r = Math.round(visual.rgb[0] * 255);
    const g = Math.round(visual.rgb[1] * 255);
    const b = Math.round(visual.rgb[2] * 255);
    ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${dimmed ? 0.22 : visual.alpha})`;
    ctx.fillRect(item.sx - half, item.sy - half, half * 2, half * 2);
  }
}

export function VoxelViewport({
  entries,
  worldBBox,
  selectedElement,
  resetSignal,
}: VoxelViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<CameraState>(fitCameraToBBox(worldBBox));
  const userMovedRef = useRef(false);
  const entriesRef = useRef(entries);
  const selectedRef = useRef(selectedElement);
  const bboxRef = useRef(worldBBox);
  const requestRenderRef = useRef<() => void>(() => {});
  const uploadDataRef = useRef<() => void>(() => {});

  entriesRef.current = entries;
  selectedRef.current = selectedElement;
  bboxRef.current = worldBBox;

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
    let textureUploadTimer: number | null = null;
    let contextLost = false;

    if (!gl) {
      const renderFallback = () => {
        rafId = null;
        render2DFallback(canvas, entriesRef.current, cameraRef.current, selectedRef.current);
      };
      const schedule = () => {
        if (rafId === null) rafId = window.requestAnimationFrame(renderFallback);
      };
      requestRenderRef.current = schedule;
      uploadDataRef.current = schedule;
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

    const cubeProgram = createProgram(gl, CUBE_VERTEX_SHADER, CUBE_FRAGMENT_SHADER);
    const gridProgram = createProgram(gl, GRID_VERTEX_SHADER, GRID_FRAGMENT_SHADER);
    if (!cubeProgram || !gridProgram) return;

    const uCubeViewProj = gl.getUniformLocation(cubeProgram, "uViewProj");
    const uTextures = gl.getUniformLocation(cubeProgram, "uTextures");
    const uSunDir = gl.getUniformLocation(cubeProgram, "uSunDir");
    const uFillDir = gl.getUniformLocation(cubeProgram, "uFillDir");
    const uGridViewProj = gl.getUniformLocation(gridProgram, "uViewProj");
    const uGridColor = gl.getUniformLocation(gridProgram, "uGridColor");

    const cubeVbo = gl.createBuffer();
    const opaqueBuffer = gl.createBuffer();
    const translucentBuffer = gl.createBuffer();
    const gridBuffer = gl.createBuffer();
    const opaqueVao = gl.createVertexArray();
    const translucentVao = gl.createVertexArray();
    const gridVao = gl.createVertexArray();

    if (
      !cubeVbo ||
      !opaqueBuffer ||
      !translucentBuffer ||
      !gridBuffer ||
      !opaqueVao ||
      !translucentVao ||
      !gridVao
    ) {
      return;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, cubeVbo);
    gl.bufferData(gl.ARRAY_BUFFER, createUnitCubeVertices(), gl.STATIC_DRAW);

    const bindCubeVao = (vao: WebGLVertexArrayObject, instanceBuf: WebGLBuffer) => {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, cubeVbo);
      const stride = 8 * 4;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 6 * 4);

      gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuf);
      const iStride = INSTANCE_FLOATS * 4;
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 3, gl.FLOAT, false, iStride, 0);
      gl.vertexAttribDivisor(3, 1);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 4, gl.FLOAT, false, iStride, 3 * 4);
      gl.vertexAttribDivisor(4, 1);
      gl.enableVertexAttribArray(5);
      gl.vertexAttribPointer(5, 1, gl.FLOAT, false, iStride, 7 * 4);
      gl.vertexAttribDivisor(5, 1);
      gl.enableVertexAttribArray(6);
      gl.vertexAttribPointer(6, 3, gl.FLOAT, false, iStride, 8 * 4);
      gl.vertexAttribDivisor(6, 1);
    };

    bindCubeVao(opaqueVao, opaqueBuffer);
    bindCubeVao(translucentVao, translucentBuffer);

    gl.bindVertexArray(gridVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gridBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 3 * 4, 0);
    gl.bindVertexArray(null);

    let opaqueCount = 0;
    let translucentCount = 0;
    let gridVertexCount = 0;

    // Coalesce async PNG texture completions into a single re-pack/re-upload pass.
    const scheduleTextureReupload = () => {
      if (textureUploadTimer !== null) return;
      textureUploadTimer = window.setTimeout(() => {
        textureUploadTimer = null;
        uploadScene();
      }, 32);
    };

    const atlas = new BlockTextureAtlas(gl, scheduleTextureReupload);

    const renderFrame = () => {
      rafId = null;
      if (contextLost || gl.isContextLost()) return;
      const w = canvas.width;
      const h = canvas.height;
      if (w === 0 || h === 0) return;

      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);

      const cam = cameraRef.current;
      const cosP = Math.cos(cam.pitch);
      const eye: [number, number, number] = [
        cam.target[0] + cam.distance * cosP * Math.sin(cam.yaw),
        cam.target[1] + cam.distance * Math.sin(cam.pitch),
        cam.target[2] + cam.distance * cosP * Math.cos(cam.yaw),
      ];
      const proj = perspective((42 * Math.PI) / 180, w / h, 0.2, Math.max(500, cam.distance * 8));
      const view = lookAt(eye, cam.target);
      const viewProj = multiplyMat4(proj, view);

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

      gl.useProgram(cubeProgram);
      gl.uniformMatrix4fv(uCubeViewProj, false, viewProj);
      gl.uniform3f(uSunDir, 0.55, 0.78, 0.3);
      gl.uniform3f(uFillDir, -0.62, 0.35, -0.7);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, atlas.texture);
      gl.uniform1i(uTextures, 0);

      if (opaqueCount > 0) {
        gl.disable(gl.BLEND);
        gl.depthMask(true);
        gl.bindVertexArray(opaqueVao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, opaqueCount);
      }

      if (translucentCount > 0) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.bindVertexArray(translucentVao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, translucentCount);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }

      gl.bindVertexArray(null);
    };

    const scheduleRender = () => {
      if (contextLost) return;
      if (rafId === null) rafId = window.requestAnimationFrame(renderFrame);
    };

    const uploadScene = () => {
      if (contextLost || gl.isContextLost()) return;
      const packed = packInstances(entriesRef.current, atlas, selectedRef.current);
      opaqueCount = packed.opaqueCount;
      translucentCount = packed.translucentCount;
      gl.bindBuffer(gl.ARRAY_BUFFER, opaqueBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, packed.opaque, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, translucentBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, packed.translucent, gl.DYNAMIC_DRAW);

      const gridVerts = createGridVertices(bboxRef.current);
      gridVertexCount = gridVerts.length / 3;
      gl.bindBuffer(gl.ARRAY_BUFFER, gridBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, gridVerts, gl.DYNAMIC_DRAW);

      scheduleRender();
    };

    requestRenderRef.current = scheduleRender;
    uploadDataRef.current = uploadScene;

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
      uploadScene();
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    canvas.addEventListener("webglcontextrestored", onContextRestored);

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
    uploadScene();
    resize();

    const themeObserver = new MutationObserver(scheduleRender);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });

    return () => {
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      observer.disconnect();
      themeObserver.disconnect();
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (textureUploadTimer !== null) window.clearTimeout(textureUploadTimer);
      atlas.dispose();
      gl.deleteBuffer(cubeVbo);
      gl.deleteBuffer(opaqueBuffer);
      gl.deleteBuffer(translucentBuffer);
      gl.deleteBuffer(gridBuffer);
      gl.deleteVertexArray(opaqueVao);
      gl.deleteVertexArray(translucentVao);
      gl.deleteVertexArray(gridVao);
      gl.deleteProgram(cubeProgram);
      gl.deleteProgram(gridProgram);
    };
  }, []);

  useEffect(() => {
    if (!userMovedRef.current && entries.length > 0) {
      cameraRef.current = fitCameraToBBox(worldBBox);
    }
    uploadDataRef.current();
  }, [entries, worldBBox, selectedElement]);

  useEffect(() => {
    if (resetSignal === 0) return;
    userMovedRef.current = false;
    cameraRef.current = fitCameraToBBox(bboxRef.current);
    requestRenderRef.current();
  }, [resetSignal]);

  const dragRef = useRef<{
    pointerId: number;
    mode: "orbit" | "pan";
    x: number;
    y: number;
  } | null>(null);

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing"
      onContextMenu={(event) => event.preventDefault()}
      onDoubleClick={() => {
        userMovedRef.current = false;
        cameraRef.current = fitCameraToBBox(bboxRef.current);
        requestRenderRef.current();
      }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = {
          pointerId: event.pointerId,
          mode: event.button === 2 || event.shiftKey ? "pan" : "orbit",
          x: event.clientX,
          y: event.clientY,
        };
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        drag.x = event.clientX;
        drag.y = event.clientY;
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
        if (dragRef.current?.pointerId === event.pointerId) {
          dragRef.current = null;
        }
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
      onWheel={(event) => {
        event.preventDefault();
        userMovedRef.current = true;
        const cam = cameraRef.current;
        const factor = Math.exp(event.deltaY * 0.0012);
        cam.distance = Math.max(3, Math.min(320, cam.distance * factor));
        requestRenderRef.current();
      }}
    />
  );
}
