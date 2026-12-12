# AGENTS.md — crossy-road

## 项目定位

`crossy-road` 是 `lowpoly-game` 总站里的独立小游戏仓库，用 Three.js + 方块体素风格复刻 **Crossy Road（天天过马路）** 的无尽跳跃玩法。非官方、非商业，与 Hipster Whale 无关；不使用原作美术、音频、关卡或代码。

## 硬约束

- 运行时 UI 和文案保持全中文；英文只用于 `CROSSY ROAD` 品牌说明和少量装饰。
- 只使用原创或程序生成资产；不引入外部 CDN、字体、贴图、音频或原作素材。
- 角色、老鹰、金币等正式模型放在 `assets/models/src/*.forma`，用全局 `sculta` 导出 GLB；不要把角色盒子几何硬编码进 TypeScript。车辆、地形、粒子、主题和 UI 属于程序化场景资产，可在 `src/visuals.ts` / `src/world.ts` / `src/particles.ts` 维护。
- 已提交的 GLB 是运行时资产，CI 不需要全局 sculta；只有修改 `.forma` 后才运行 `npm run models`。
- 游戏部署在总站 `/lowpoly-game/games/crossy-road/`，所有运行时资源必须用相对路径。
- 退出按钮通过 `postMessage({ type: 'lowpoly:exit', game: 'crossy-road' })` 通知总站，不直接操作 `window.top`。
- 音频必须由用户手势后初始化；不自动播放背景音乐，环境风声也要跟随音效开关和游戏状态。
- 新功能必须尊重 `prefers-reduced-motion`，所有弹层要管理焦点/`inert`；火车警示灯不得使用高频闪烁。

## 运行与构建

```powershell
npm install
npm run typecheck   # tsc --noEmit
npm test            # Vitest 单元测试
npm run build       # esbuild src/main.ts -> dist/game.js
npm run stage       # 生成 site/ 并写入内容哈希
npm run verify      # typecheck + test + build + stage
```

- `game.html` 是入口；`styles.css` 是全部 UI；`src/main.ts` 是状态机和循环。
- `sound-test.html` + `sound-test.css` + `src/sound-test.ts` 是独立声音试听页；它复用 `src/audio.ts` 的 `Sfx`，不进入总站游戏列表，不能另写一套音频。
- `npm run stage` 自动给 `game.js`、`styles.css` 和每个 GLB 加内容哈希：HTML 的 `?v=` 会被重写，模型通过 `assets/models/generated/manifest.json` 读取哈希。**不要手改版本号或手写 manifest**；每次发布前跑 `npm run verify`。
- `site/`、`dist/`、`node_modules/` 不提交；`assets/models/generated/*.glb` 提交。
- esbuild 不做类型检查，类型错误由 `npm run typecheck` 拦截。
- Node 20+；CI 运行 typecheck、test、build、stage。

## 资产生成

- Sculta 使用 Z-up；导出 glTF 后 Three.js 的 `x = sculta x`、`y = sculta z`、`z = -sculta y`。角色正面朝 +Z，游戏中通过 `modelPivot.rotation.y = π + facing` 转向前进方向。
- 源文件：`assets/models/src/char_*.forma`、`eagle.forma`、`coin.forma`。
- 重新导出：`npm run models`；然后 `npm run verify`。
- 道具盒体与地形在 `src/visuals.ts`（`box`、`mergeParts`、`vehicleGeometry`、`logGeometry`、`trainGeometry`）和 `src/world.ts` 里生成；使用顶点色合并几何以控制 draw call。
- 场景使用跟随玩家的实时方向光阴影（`renderer.shadowMap` + `sun.shadow`），角色、车辆、木头、火车、树木和地形都要正确设置 `castShadow` / `receiveShadow`；不要再加贴片假阴影。
- 粒子、车辆/木头/火车几何都共享缓存；新增动态物件时不要把共享几何在行回收里 dispose。

## 模块与接线

- `src/main.ts`：应用外壳、状态机、菜单/商店/纪录/教程、输入、相机、循环、调试 API。
- `src/world.ts`：`Map<rowIndex, Row>` 地形、车辆/木头/火车/金币/纪录门/道口闸门；前方约 30 行、身后回收 8 行。
- `src/terrain.ts`：纯 `TerrainPlanner`，保证起手草地、危险段之间草地缓冲、每 4 个危险段内出现河流。
- `src/themes.ts`：五种地貌（青草/秋日/城区/雪原/沙漠）的颜色、树型、装饰概率和水色。
- `src/input.ts`：拖动方向判定和方向文案；点按/向上/其他默认向前。
- `src/player.ts`：1 格跳跃、蓄力姿态/光环、骑木头、死亡动画、跳跃/落地事件。
- `src/particles.ts`：一个 `InstancedMesh` 粒子池；尘土、水花、闪光、羽毛、彩纸、火车蒸汽。
- `src/stage.ts`：菜单展示台和角色切换。
- `src/models.ts`：GLB 加载、缓存 manifest、角色缩略图。
- `src/save.ts`：存档迁移、前 10 名成绩、局数/累计格数/累计金币。
- `src/audio.ts`：程序化 SFX、角色声线、蓄力音、环境风声；火车不播放专属音效。

## 玩法规则

- 跳跃是 1 格、145ms、0.52 高的弧线；输入只保留一个缓冲。后退不能低于第 0 行；树和石头会占用格子。
- 主画面按住蓄力：`pointerdown` 或 `Space keydown` 开始，鼠标拖动 / 方向键决定左/右/后，松手或 `Space keyup` 按最后方向起跳；没有明显方向一律向前。Space 的方向键只在蓄力中改方向，不会立刻跳。蓄力不改变跳跃距离。`pointercancel`、暂停、死亡都会取消蓄力。
- 分数是 `furthestRow`，只在到达新最远行时增加并重置老鹰计时；每 10 格自动 +1 金币，每 25 格提示一次。
- 老鹰 9 秒警告、12.5 秒抓走；暂停和弹窗期间不累计。
- 纪录门位于 `save.best + 1` 行（最高分为 0 时不生成）；越过时彩纸+提示，结算时写入纪录榜。
- 河流 `World.getSupport(row, x)` 返回木头/荷叶支撑；木头绕回或玩家被带出边界会落水。
- 火车有 `idle → warn → pass` 三态；warn 约 2.15 秒，道口栏杆落下、红灯常亮、HUD 显示提示；火车多节车厢、长度约 10.8，碰撞半长 5.55。
- 金币每局结束入账；新玩家默认 20 金币。存档键 `crossy-road-save-v1`，字段见 README。
- 角色数据在 `src/config.ts` 的 `CHARACTERS`；新增角色要同时添加 `char_<id>.forma`、导出 GLB，并更新 `CHARACTERS`。
- 静态模型只在启动时加载一次；菜单缩略图用 `buildCharacterThumbnails` 渲染成 data URL。不要为每个商店卡创建 WebGL context。

## 验证

1. `npm run verify` 成功；`site/game.html` 的脚本/样式带哈希，`site/assets/models/generated/manifest.json` 存在。
2. 新玩家教程、欢迎金币、玩法按钮和焦点锁定；关闭后刷新不再自动弹出。
3. 菜单：角色收藏剪影/购买/切换；纪录榜显示前 10 和统计；返回游戏厅。
4. 游戏：点按/拖动方向、蓄力满格反馈、尘土/水花/闪光粒子、三种危险、木头漂流、火车道口和 HUD 预警、纪录门与彩纸。
5. 五种地貌和天空时段轮换；城市路灯、雪地松树、沙漠仙人掌可见。
6. 金币入账、里程碑奖励、结算统计、刷新后存档/纪录保持。
7. 暂停/继续/重开/返回游戏厅；后台自动暂停；窄屏（≤700px）不溢出；控制台无报错；iframe 退出消息正常。
8. `window.__crossy` 可定位：`world`、`player`、`particles`、`state`、`save`、`teleport()`、`setIdle()`、`noEagle()`、`cover()`。

## 部署 / CI

- 本目录是子模块；总站 CI 在根目录执行 `node scripts/build-site.mjs`，会进入本目录执行 `npm ci` → `npm run build` → `npm run stage`。子仓库自己的 `.github/workflows/build.yml` 执行 `npm ci` → `typecheck` → `test` → `build` → `stage`。
- 推送顺序：本仓库 commit + push → 总站 bump gitlink → push main。
