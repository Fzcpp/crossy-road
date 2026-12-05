# AGENTS.md — crossy-road

## 项目定位

`crossy-road` 是 `lowpoly-game` 总站里的独立小游戏仓库，用 Three.js + 方块体素风格复刻 **Crossy Road（天天过马路）** 的无尽跳跃玩法。非官方、非商业，与 Hipster Whale 无关；不使用原作美术、音频、关卡或代码。

## 硬约束

- 运行时 UI 和文案保持全中文；英文只用于 `CROSSY ROAD` 品牌说明和少量装饰。
- 只使用原创或程序生成资产；不引入外部 CDN、字体、贴图、音频或原作素材。
- 角色、老鹰、金币等正式模型放在 `assets/models/src/*.forma`，用全局 `forma` 导出 GLB；不要把角色盒子几何硬编码进 TypeScript。车辆、地形和 UI 属于程序化场景资产，可在 `src/visuals.ts` / `src/world.ts` 中维护。
- 已提交的 GLB 是运行时资产，CI 不需要全局 forma；只有修改 `.forma` 后才运行 `npm run models`。
- 游戏部署在总站 `/lowpoly-game/games/crossy-road/`，所有运行时资源必须用相对路径。
- 退出按钮通过 `postMessage({ type: 'lowpoly:exit', game: 'crossy-road' })` 通知总站，不直接操作 `window.top`。
- 音频必须由用户手势后初始化；不自动播放背景音乐。

## 运行与构建

```powershell
npm install
npm run build       # esbuild src/main.ts -> dist/game.js
npm run stage       # 复制 game.html/styles.css/dist/game.js + GLB 到 site/
```

- `game.html` 是入口；`styles.css` 是全部 UI；`src/main.ts` 是状态机和循环。
- 修改 `src/` 后重新 `npm run build && npm run stage`。
- 修改 `styles.css` 或 `game.html` 时 bump 页面里对应的 `?v=`；当前是 `styles.css?v=3`、`game.js?v=3`。
- `site/`、`dist/`、`node_modules/` 不提交；`assets/models/generated/*.glb` 提交。
- Node 20+；没有 lint、typecheck 或测试脚本，依赖 esbuild（不做类型检查），改完必须浏览器验证。

## 资产生成

- forma 使用 Z-up；导出 glTF 后 Three.js 的 `x = forma x`、`y = forma z`、`z = -forma y`。角色正面朝 +Z，游戏中通过 `modelPivot.rotation.y = π + facing` 转向前进方向。
- 源文件：`assets/models/src/char_*.forma`、`eagle.forma`、`coin.forma`。
- 重新导出：`npm run models`；然后 `npm run build && npm run stage`。
- 道具盒体与地形在 `src/visuals.ts`（`box`、`mergeParts`、`vehicleGeometry`、`logGeometry`、`trainGeometry`）和 `src/world.ts` 里生成；使用顶点色合并几何以控制 draw call。

## 玩法接线

- `src/world.ts` 维护 `Map<rowIndex, Row>`：草地、公路、河流、铁路；车辆、木头、火车、金币和装饰。玩家前方始终生成约 30 行，身后回收 8 行。
- `World.getSupport(row, x)` 决定河流上的落脚点；返回 `{ height, log }` 或 `null`。落在木头上时玩家记录 `logOffset`，每帧跟随木头 x；木头绕回或玩家被带出边界都会死亡。
- 车辆撞击只在玩家落地后检查；火车有 `idle → warn → pass` 三态，`warn` 持续约 2.1 秒，红灯和铃声提示。
- 跳跃是 1 格、145ms、0.52 高的弧线；输入只保留一个缓冲。后退不能低于第 0 行；树和石头会占用格子。
- 主画面按住蓄力：`pointerdown` 开始，拖动决定左/右/后，松手按最后方向起跳；没有明显方向（点按、向上拖）一律向前。蓄力只做视觉反馈，不改变跳跃距离。`pointercancel`、暂停、死亡都会取消蓄力。
- 分数是 `furthestRow`，只在到达新最远行时增加并重置老鹰计时。老鹰 9 秒警告、12.5 秒抓走。
- 金币每局结束才入账；存档键 `crossy-road-save-v1`，包括 `coins`、`best`、`character`、`unlocked`。
- 角色数据在 `src/config.ts` 的 `CHARACTERS`；新增角色要同时添加 `char_<id>.forma`、导出 GLB，并更新 `CHARACTERS`。
- 静态模型只在启动时加载一次；菜单缩略图用 `buildCharacterThumbnails` 渲染成 data URL。不要为每个商店卡创建 WebGL context。

## 验证

没有自动化测试，使用浏览器 smoke test：

1. `npm run build && npm run stage` 成功；`site/game.html` 和 10 个 GLB 存在，控制台无报错。
2. 菜单：开始、角色收藏、返回游戏厅；角色预览随选择更新。
3. 游戏：按住蓄力（点按向前、拖动左/右/后）、前后左右跳、输入缓冲、撞车、落水、火车撞击、老鹰、暂停、重开、结算。
4. 金币在结算后进入钱包；商店可购买/切换；刷新后存档保持。
5. iframe 内嵌时，暂停菜单的「返回游戏厅」能发消息回总站。
6. 窄屏（≤700px）菜单、HUD、商店不溢出，触摸方向键可用。
7. `window.__crossy` 可用于定位：`state`、`player`、`world`、`save`、`teleport()`、`setIdle()`、`noEagle()`。

## 部署 / CI

- 本目录是子模块；总站 CI 在根目录执行 `node scripts/build-site.mjs`，会进入本目录执行 `npm ci` → `npm run build` → `npm run stage`。
- 子仓库自己的 `.github/workflows/build.yml` 只验证独立构建。
- 推送顺序：本仓库 commit + push → 总站 bump gitlink → push main。
