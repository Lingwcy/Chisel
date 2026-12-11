<p align="center">
  <img src="apps/desktop/renderer/public/chisel-icon.png" width="96" height="96" alt="Chisel 标志" />
</p>
<h1 align="center">Chisel</h1>
<p align="center">对话驱动的 AI Minecraft 建筑工作台与实时 3D 体素视检器。</p>
<p align="center"><a href="README.md">English</a> · 简体中文</p>

![Chisel 系统架构与科研主图](docs/readme/architecture-overview.jpeg)

**Chisel** 将自然语言直接转化为高细节、可分模块迭代的 Minecraft 建筑，并内置基于 WebGL2 与 MC 原版材质的实时 3D 视检器——支持像在游戏里一样以**创造模式第一人称**自由飞行、行走并深入室内检查每一处细节。

![Chisel 演示](docs/readme/hero-demo.gif)

项目基于 [Eta](https://github.com/Lingwcy/eta) 与 [Pi](https://github.com/earendil-works/pi) 构建，将持久化的桌面 Agent 与模块化 **Blueprint-as-Code（代码即蓝图）** 体素引擎结合起来。无论是带完整内饰的现代别墅、盘旋腾云的东方巨龙，还是十几万方块的校园建筑群，Agent 都会拆解模块、在沙盒 `VoxelAPI` 中编写建造代码，并在右侧视检栏实时渲染每一个版本。

## 效果展示

### 现代美式大别墅（含完整内饰）

31,088 方块 · 69×23×69 · 52 种材质 · 30 个可隐藏结构分组

![带完整内饰的现代美式大别墅](docs/readme/big-house.png)

### 青玉腾云龙（参数化雕塑）

44,067 方块 · 136×76×70 · 17 种材质 · 曲线管体与鳞甲程序化生成

![青玉腾云龙](docs/readme/dragon.png)


## 快速开始

### 环境要求

- Node.js `>= 22.18.0`
- `pnpm` `12.x`（或 Vite+ `vp`）

### 本地运行

```sh
pnpm install      # 安装工作区依赖
pnpm dev          # 构建 Electron 并启动桌面端应用
```

在设置中配置你的 AI 账户或 API Key，新建对话即可开始建造，例如：

- 「制作一个精致包含内饰的现代美式大别墅，带挑高客厅和庭院泳池」
- 「建造一个精美、气势宏伟的东方巨龙」
- 「把屋顶设为可隐藏，并帮我把一楼客厅改成石材壁炉和岛台厨房」

## 仓库结构

| 部分 | 说明 |
| ---- | ---- |
| **apps/desktop** | Electron 桌面端客户端（macOS / Windows），包含 WebGL2 体素视口、原版材质纹理数组、第一人称漫游控制器与右侧视检面板 |
| **packages/core** | 共享核心，包含 `voxel` 扩展（`VoxelAPI`、沙盒执行器、`voxel_module` 模块拼装、材质库、版本撤销）以及持久会话与审批机制 |
| **packages/agent** | 基于 [Pi](https://github.com/earendil-works/pi) 的 Agent 运行时，负责工具调用与会话管理 |
| **apps/bot** | 继承自 Eta 的自托管 HTTP/SSE Bot 服务端 |
| **apps/mobile** | 继承自 Eta 的 iOS / Android 移动端伴侣 |

## 开发命令

```sh
pnpm dev                # 构建 Electron 并以开发模式运行桌面端
pnpm typecheck          # 运行 TypeScript 类型检查
pnpm build:desktop      # 构建桌面端应用
pnpm package:mac        # 打包 macOS 安装包
pnpm package:win        # 打包 Windows 安装包
```

## 许可证

[MIT](LICENSE)。依赖与捆绑资源保留各自的许可证。
