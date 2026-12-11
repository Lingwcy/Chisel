<p align="center">
  <img src="apps/desktop/renderer/public/chisel-icon.png" width="96" height="96" alt="Chisel logo" />
</p>
<h1 align="center">Chisel</h1>
<p align="center">A chat-driven AI Minecraft architecture studio and real-time 3D voxel inspector for your desktop.</p>
<p align="center">English · <a href="README.zh-CN.md">简体中文</a></p>

![Chisel System Architecture & Research Overview](docs/readme/architecture-overview.jpeg)

**Chisel** turns natural-language prompts into detailed, multi-module Minecraft builds — and lets you fly or walk right through them in a built-in WebGL2 3D viewport with authentic vanilla Minecraft textures.

![Chisel Demo](docs/readme/hero-demo.gif)

Built on top of [Eta](https://github.com/Lingwcy/eta) and [Pi](https://github.com/earendil-works/pi), Chisel pairs a durable desktop agent with a modular **Blueprint-as-Code** voxel engine. Describe a modern villa with furnished interiors, a curved Eastern dragon, or a 160,000-block university campus: the agent plans modular blueprints, writes procedural build scripts in a sandboxed `VoxelAPI`, and streams live revisions into the right-hand 3D inspector.

## Showcase

### Modern American Villa (Full Interior)

31,088 blocks · 69×23×69 · 52 materials · 30 toggleable structure groups

![Modern American Villa with Full Interior](docs/readme/big-house.png)

### Jade Cloud Dragon (Parametric Sculpt)

44,067 blocks · 136×76×70 · 17 materials · procedural spline & scale geometry

![Jade Cloud Dragon](docs/readme/dragon.png)

## Getting started

### Prerequisites

- Node.js `>= 22.18.0`
- `pnpm` `12.x` (or Vite+ `vp`)

### Run locally

```sh
pnpm install      # Install workspace dependencies
pnpm dev          # Build Electron main/preload and launch the desktop app
```

Connect an AI account or enter your API key in Settings, open a chat, and ask Chisel to build something — for example:

- *"Build a modern two-story American villa with full interior furniture and a backyard pool."*
- *"Build a majestic jade Eastern dragon coiling through clouds."*
- *"Hide the roof and redesign the living room with a stone fireplace and oak staircase."*

## Repository structure

| Part | Description |
| ---- | ----------- |
| **apps/desktop** | Electron desktop client (macOS & Windows), including the WebGL2 voxel viewport, vanilla texture array, first-person controller, and right-hand inspector sidebar |
| **packages/core** | Shared core with the `voxel` extension (`VoxelAPI`, sandboxed execution, `voxel_module` modular assembly, material registry, revision undo) plus durable threads and approvals |
| **packages/agent** | Agent runtime built on [Pi](https://github.com/earendil-works/pi) with tool calling and session management |
| **apps/bot** | Self-hosted HTTP/SSE Bot server inherited from Eta |
| **apps/mobile** | iOS and Android companion inherited from Eta |

## Development commands

```sh
pnpm dev                # Build Electron and run the desktop app in dev mode
pnpm typecheck          # Run TypeScript checks
pnpm build:desktop      # Build the desktop app
pnpm package:mac        # Package a macOS installer
pnpm package:win        # Package a Windows installer
```

## License

[MIT](LICENSE). Dependencies and bundled assets retain their own licenses.
