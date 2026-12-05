# 天天过马路 3D

`LOWPOLY 游戏厅` 的无尽跳跃小游戏：用 low-poly 方块风格复刻 **Crossy Road（天天过马路）** 的核心玩法。一步一格，穿过车流、踩着木头漂过河流、避开疾驰的火车，也别在原地站太久——老鹰在看着你。

> 非官方、非商业的玩法复刻项目，与 Hipster Whale 及《Crossy Road》官方无关。没有使用原作的图像、模型、音频或代码；角色和场景均为本项目原创的低多边形设计。

## 玩法

- 向前跳得越远，得分越高；得分取本局到达的最远格数。
- 公路：躲开会横向驶过的汽车、卡车和巴士。
- 河流：只能落在漂流的木头上或荷叶上，掉进水里会淹死。
- 铁路：红灯闪烁表示火车即将通过，留在轨道上会被撞飞。
- 老鹰：长时间不向前推进，老鹰会盘旋并把你叼走。
- 金币：散布在不同地形上，每局结束时存入钱包。
- 角色：金币可以在「角色收藏」里解锁 8 名方块角色；角色只有外观差异。

## 操作

| 操作 | 按键 |
| --- | --- |
| 前 / 后 / 左 / 右跳 | `W` `S` `A` `D` / 方向键 |
| 向前跳 | `Space` |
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

也可以直接在 `lowpoly-game` 总站构建后从 `site/games/crossy-road/game.html` 进入。`npm run build` 用 esbuild 打包，不需要 dev server。

## 构建与验证

```powershell
npm run build     # esbuild -> dist/game.js
npm run stage     # 复制入口、样式、bundle 和 GLB 到 site/
npm run models    # 修改 .forma 后重新导出 GLB（需要全局 forma）
```

没有 lint、typecheck 或自动化测试；改完请做浏览器 smoke test：

1. 菜单能进入游戏，键盘和按住蓄力/拖动都能跳跃；点按或向上拖动会向前。
2. 公路、河流、铁路三种地形都能通过或正确死亡；木头能带着玩家移动。
3. 老鹰警告、被叼走动画和结算界面正常。
4. 金币入账，角色商店可以购买/切换，刷新后保存仍然存在。
5. 暂停、继续、重开、返回游戏厅、后台自动暂停都正常。
6. 手机窄屏下 HUD、菜单和商店不溢出；控制台无报错。

调试入口：`window.__crossy` 暴露了 `world`、`player`、`state`、`save`、`start()`、`teleport(row, x)`、`setIdle()`、`noEagle()` 和 `cover()`，便于定位问题。`?autostart=1` 可直接开局，`?hud=0` 可隐藏 HUD。

## 资产

- 角色、老鹰和金币是 forma 源文件：
  - 源文件：`assets/models/src/*.forma`
  - 导出的 GLB：`assets/models/generated/*.glb`（已提交）
  - 修改源文件后运行 `npm run models`；需要全局 `forma`
- 车辆、树木、道路、河流、铁路、光影、天空、音效都在运行时程序生成或合成，没有外部 CDN、图片、音频或字体依赖。
- 封面 `cover.svg` 是从游戏菜单场景截取并叠加标题的原创图，内嵌同项目生成的 PNG。

## 目录

```text
game.html             页面结构和 UI 文案
styles.css            菜单、HUD、商店、结算和响应式样式
src/main.ts           应用外壳、状态机、输入、相机、UI、循环
src/world.ts          无尽地形生成、车辆/木头/火车/金币/碰撞
src/player.ts         格子跳跃、骑木头、死亡动画
src/visuals.ts        低多边形几何、天空、水纹、车辆模型、材质
src/models.ts         GLB 加载、角色缩略图渲染
src/audio.ts          WebAudio 程序化音效
src/config.ts         常量、角色表、存档键
tools/                模型导出、site 暂存脚本
assets/models/        forma 源文件和生成 GLB
```

## 设计说明

- 每次跳跃锁定 1 格，输入支持一个缓冲队列；落地后立刻响应下一次跳跃。
- 地形按「危险段 + 2–3 行草地」的节奏生成，并保证每 4 个危险段内至少出现一次河流。
- 木头和车辆按固定速度移动；木头会携带站在上面的玩家，木头从屏幕边缘绕回时玩家会被带下水。
- 难度随最远格数上升：车辆更快、危险段更长、火车更频繁。
- 天空、雾和光照会在正午、黄昏、夜晚、清晨之间平滑循环。
- 存档只包含金币、最高分、当前角色和已解锁角色，键名 `crossy-road-save-v1`。
