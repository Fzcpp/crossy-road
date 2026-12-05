# 天天过马路 3D

`LOWPOLY 游戏厅` 的无尽跳跃小游戏：用 low-poly 方块风格复刻 **Crossy Road（天天过马路）** 的核心玩法。一步一格，穿过车流、踩着木头漂过河流、避开疾驰的火车，也别在原地站太久——老鹰在看着你。

> 非官方、非商业的玩法复刻项目，与 Hipster Whale 及《Crossy Road》官方无关。没有使用原作的图像、模型、音频或代码；角色和场景均为本项目原创的低多边形设计。

## 特色

- **按住蓄力**：按住画面蓄力，拖动选择方向，松手起跳；点按或向上拖默认向前。
- **无尽地形**：草地、公路、河流、铁路，难度随距离提升。
- **五种地貌**：青草平原、秋日林地、霓虹城区、静默雪原、沙海绿洲，每 70 行轮换。
- **火车预警**：道口栏杆落下、红灯亮起、铃声与屏幕提示，火车带多节车厢驶过。
- **纪录旗**：上一局最高纪录会在前方架起「最高纪录」门；越过时撒彩纸庆祝。
- **本地纪录榜**：保存前 10 名成绩、总局数、累计格数和累计金币。
- **金币系统**：金币轨迹、每 10 格里程碑奖励、新人 20 金币；商店解锁 8 名角色。
- **完整反馈**：跳跃尘土、落水水花、金币闪光、彩纸、老鹰羽毛、火车蒸汽和镜头震动。
- **程序化音频**：角色专属跳跃声、蓄力音、火车轰鸣、环境风声；无需任何音频文件。
- **无障碍细节**：键盘/触摸、焦点锁定、`prefers-reduced-motion`、稳定的火车信号灯。
- **自动缓存哈希**：构建时给 JS/CSS/GLB 加内容哈希，避免 GitHub Pages 旧缓存。

## 玩法

- 向前跳得越远，得分越高；得分取本局到达的最远格数。
- 公路：躲开会横向驶过的汽车、卡车和巴士。
- 河流：只能落在漂流的木头上或荷叶上，掉进水里会淹死。
- 铁路：红灯和「火车即将通过」提示出现时，离开轨道。
- 老鹰：长时间不向前推进，老鹰会盘旋并把你叼走。
- 金币：散布在不同地形上；每 10 格还会获得里程碑金币。
- 角色：金币可以在「角色收藏」里解锁 8 名方块角色；角色只有外观差异。
- 纪录：每周目开始时，上一局最高分前方会出现纪录门；结算后进入本地纪录榜。

## 操作

| 操作 | 按键 |
| --- | --- |
| 前 / 后 / 左 / 右跳 | `W` `S` `A` `D` / 方向键 |
| 向前跳 | `Space` |
| 按住蓄力 + 拖动选方向 | 鼠标按住画面拖动，或手机触摸拖动 |
| 暂停 / 继续 | `P` / `Esc` |
| 重新开始 | 暂停或结算时 `R` |
| 静音 | `M` |

手机上按住画面会进入蓄力状态，拖动选择左/右/后方向，松手起跳；没有拖动（或向上拖）就是向前。也可以使用底部方向键。游戏会自动暂停在后台标签页。

## 运行

```powershell
npm install
npm run build
npm run stage
python -m http.server 8765 --directory site
# 打开 http://127.0.0.1:8765/game.html
```

也可以直接在 `lowpoly-game` 总站构建后从 `site/games/crossy-road/game.html` 进入。

## 构建与验证

```powershell
npm run typecheck  # tsc --noEmit
npm test           # Vitest：方向判定、地形生成、存档
npm run build      # esbuild -> dist/game.js
npm run stage      # 复制入口、样式、bundle、GLB、manifest 到 site/
npm run verify     # typecheck + test + build + stage
npm run models     # 修改 .forma 后重新导出 GLB（需要全局 forma）
```

`npm run stage` 会：

- 计算 `game.js`、`styles.css`、每个 GLB 的内容哈希；
- 把哈希写进 `site/game.html` 的 `?v=` 和 `site/assets/models/generated/manifest.json`；
- 游戏加载模型时读取 manifest 并附加哈希。以后不需要手动 bump 版本号。

没有 lint；TypeScript 严格类型检查和单元测试已经覆盖主要纯逻辑。改完仍必须做浏览器 smoke test：

1. 首次打开出现新手教程和 20 金币新人礼；关闭后不再自动弹出，菜单「玩法」可重看。
2. 菜单：开始、角色收藏、纪录榜、玩法、返回游戏厅都可用；角色预览随选择更新。
3. 游戏：点按/向上拖向前，左/右/下拖对应方向；蓄力圈、压身、方向标签和蓄力音正常。
4. 公路、河流、铁路都能通过或正确死亡；木头能带玩家移动；火车道口和 HUD 预警可见。
5. 纪录门在上一局最高分 +1 行出现；越过时彩纸和提示正常。
6. 金币入账、里程碑奖励、商店购买/切换、刷新后存档和纪录榜保持。
7. 暂停、继续、重开、返回游戏厅、后台自动暂停正常；窄屏不溢出；控制台无报错。

调试入口：`window.__crossy` 暴露了 `world`、`player`、`particles`、`state`、`save`、`start()`、`teleport(row, x)`、`setIdle()`、`noEagle()`、`cover()` 和 `renderer`。`?autostart=1` 可直接开局，`?hud=0` 可隐藏 HUD。

## 存档

键名 `crossy-road-save-v1`，字段：

```json
{
  "coins": 20,
  "best": 0,
  "character": "chicken",
  "unlocked": ["chicken"],
  "topScores": [],
  "runs": 0,
  "totalRows": 0,
  "totalCoins": 0
}
```

- 新玩家默认 20 金币；旧存档会自动把旧 `best` 迁入 `topScores`。
- 纪录榜保存在本机浏览器，不上传服务器。

## 资产

- 角色、老鹰和金币是 forma 源文件：
  - 源文件：`assets/models/src/*.forma`
  - 导出的 GLB：`assets/models/generated/*.glb`（已提交）
  - 修改源文件后运行 `npm run models`；需要全局 `forma`
- 车辆、树木、地形、天空、水纹、粒子、UI 和音频都在运行时程序生成或合成；没有外部 CDN、图片、音频或字体依赖。
- 封面 `cover.svg` 是从游戏菜单场景截取并叠加标题的原创图，内嵌同项目生成的 PNG。
- `favicon.svg` 是项目原创图标。

## 目录

```text
game.html             页面结构和 UI 文案
styles.css            菜单、HUD、商店、纪录、教程、结算和响应式样式
src/main.ts           应用外壳、状态机、输入、相机、UI、循环
src/world.ts          无尽地形、车辆/木头/火车/金币/纪录门/碰撞
src/terrain.ts        纯地形规划器（可单测）
src/themes.ts         五种地貌色板和危险段参数
src/player.ts         格子跳跃、蓄力、骑木头、死亡动画
src/visuals.ts        低多边形几何、天空、水纹、车辆/火车模型
src/particles.ts      InstancedMesh 粒子池（尘土/水花/彩纸/羽毛/蒸汽）
src/models.ts         GLB 加载 + 缩略图 + 缓存 manifest
src/stage.ts          菜单 3D 展示台
src/audio.ts          WebAudio 音效 + 环境风声
src/save.ts           存档迁移、纪录榜、统计
src/input.ts          拖动方向判定（可单测）
src/config.ts         常量、角色表、音效键
tests/                Vitest 单元测试
tools/                模型导出、site 暂存与缓存哈希
assets/models/        forma 源文件和生成 GLB
```

## 设计说明

- 跳跃锁定 1 格、145ms、0.52 高；输入只保留一个缓冲。后退不能低于第 0 行；树、石头会占用格子。
- 地形按「危险段 + 2–3 行草地」生成，并保证每 4 个危险段内至少出现一次河流；该规则由 `TerrainPlanner` 单测约束。
- 木头和车辆按固定速度移动；木头会携带玩家，木头绕回或玩家被带出边界会落水。
- 难度随最远格数上升：车辆更快、危险段更长、火车更频繁。
- 天空、雾和光照在正午、黄昏、夜晚、清晨之间平滑循环；地貌独立于天空轮换。
- 参考原作实机画面：金币是黄底红 C 的方形代币；车辆以白车顶、白货箱为主；河面有白色泡沫，木头带绿色苔藓；铁路道口是红白条纹信号杆和黑色交叉牌；相机约 10° 偏轴，保留等距感。
- 蓄力只做视觉和声音反馈，不改变跳跃距离，保证公平。
- 火车/汽车撞击、落水、老鹰都有独立动画、音效和粒子。
- 粒子和阴影都使用共享几何/材质，避免长局中累积 GPU 资源。
