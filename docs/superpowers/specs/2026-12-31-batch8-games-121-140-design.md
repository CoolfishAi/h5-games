# Batch 8（第 121–140 款游戏）设计规格书

**日期**：2026-12-31  
**状态**：待用户审批（方案 A 已选定）  
**分支**：`main`（隔离工作区已有未提交的 `grid-lottery` 与 `figma/` Code Connect 文件，全程不修改、不暂存）

---

## 1. 目标与范围

将酷鱼互动 H5 营销引擎平台从 **103 大引擎 / 120 款活动** 扩展至 **118 大引擎 / 140 款可运行活动**（Batch 8：Waves 21–24），配套 **67 张 Nano Banana 3D 视觉资产**，并将全部图标、美术资产、40 屏游戏画板与统计口径直接并入现有 **Figma 10 页主设计系统**（`cmC7K3GIlDak8pM8crYITU`）。

### 非目标（Non-Goals）
- 不修改服务端抽奖协议、PostgreSQL/Redis 存储引擎或鉴权逻辑（仅扩充 `apps/api/test/api.test.ts` 140 活动种子断言）。
- 不新建归档式 Figma 批次页，直接归口到 `00`～`09` 主规范页。
- 不触碰工作区中未提交的 `packages/games/grid-lottery/*`、`figma.config.json`、`figma/`、`apps/h5-player/test/figma-code-connect.test.ts`。

### 失败红线（Anti-Goals）
- `workbench.html` 首屏 JS gzip 超过 `120 KB` 或 `index.html` 首屏 JS gzip 超过 `150 KB`。
- 任何引擎存在无实质效果的 `applySkin()`、直接调用 `fetch`/`XHR`/`WebSocket`、非规范皮肤键、或 `pause()`/`destroy()` 后计时器/物理步进泄漏。
- 任何 Nano Banana 生成素材包含文字、水印、尺寸不符或去背杂边。

---

## 2. 架构方案对比与决策

| 维度 | 方案 A（已选定 · 推荐） | 方案 B（未选定） |
| --- | --- | --- |
| Wave 21 抽奖（121–125） | 复用 `@h5-games/game-prop-tap-lottery`，新增 5 组 `animPreset` | 建 5 个独立 DOM 抽奖包 |
| Wave 22 动作（126–130） | 2 款 L3a Matter.js 重物理（`coin-pusher`、`slingshot-star`）+ 3 款 L2 Canvas 2D | 5 款全部纯 Canvas 2D |
| Wave 23–24（131–140） | 10 款独立 L1/L2 轻量引擎（Canvas 2D / DOM） | 同左 |
| 引擎/活动终态 | **118 引擎 / 140 活动** | 123 引擎 / 140 活动 |
| Workbench 预算安全度 | 更高（减少 5 个引擎入口与过滤项） | 更贴近 120 KB 上限 |

---

## 3. 全局硬约束（源自 `AGENTS.md`）

1. 严格 TypeScript：`pnpm typecheck` 全仓 0 错误（扩展至 128 个工作区包：118 引擎 / 140 活动）。
2. 引擎依赖隔离：标准引擎仅依赖 `@h5-games/contract`、`@h5-games/canvas-kit`、`@h5-games/dom-kit`；`heavy` 引擎（`manifest.tier === "heavy"`）额外允许 `@h5-games/physics-2d`；严禁导入 `@h5-games/shell`、`@h5-games/host-bridge`、`@h5-games/api`。
3. 规范皮肤槽位：`themePrimary`、`accentColor`、`themeBgTop`、`themeBgBottom`（严禁旧别名），所有引擎实现真实响应式 `applySkin()` 更新状态与视觉。
4. 严格参数校验：每个引擎导出 `engineParamsSchema`（`.strict()`），每份 `templates/act-*.json` 与 `skinSlots` / `engineParamsSchema` 100% 匹配。
5. 包体预算：C 端 `index.html` 首屏 JS gzip `< 150 KB`；Workbench `workbench.html` 首屏 JS gzip `< 120 KB`；懒加载引擎 chunk `< 20 KB`（`standard`）或 `< 130 KB`（`heavy`）。
6. 严禁无警告外泄：`pnpm game-cli validate --check-budget --strict-warnings` 必须 `errors: 0, warnings: 0`。
7. 素材硬规格：封面 `420×560` RGB JPEG Q82；舞台背景 `540×960` RGB JPEG Q80；道具/精灵 `256×256` RGBA 透明 PNG；UI 图标 `128×128` RGBA 透明 PNG；全部零文字零水印。

---

## 4. Batch 8 游戏清单（Waves 21–24）与分类映射

### Wave 21 · 仪式感抽奖（121–125 · 复用 `prop-tap-lottery`）

| # | Activity ID | 标题 | `animPreset` | 核心道具（256² PNG） | UI 图标（128² PNG） | Figma 归属页 |
| --- | --- | --- | --- | --- | --- | --- |
| 121 | `act-lantern-sky` | 天灯放飞祈福 | `lantern` | `prop-sky-lantern.png` | `ui-sky-lantern.png` | `07 · 概率抽奖类` |
| 122 | `act-music-box` | 八音盒发条礼 | `musicbox` | `prop-music-box.png` | `ui-music-box.png` | `07 · 概率抽奖类` |
| 123 | `act-bottle-drift` | 星海漂流瓶 | `bottle` | `prop-drift-bottle.png` | `ui-drift-bottle.png` | `07 · 概率抽奖类` |
| 124 | `act-dragon-drum` | 祥龙擂鼓礼 | `drum` | `prop-dragon-drum.png` | `ui-dragon-drum.png` | `07 · 概率抽奖类` |
| 125 | `act-origami-crane` | 千纸鹤拆福 | `crane` | `prop-origami-crane.png` | `ui-origami-crane.png` | `07 · 概率抽奖类` |

### Wave 22 · 物理与动作街机（126–130 · 2×L3a Matter.js + 3×L2 Canvas 2D）

| # | Engine / Activity | 标题 | 层级 / 玩法核心 | 核心道具/精灵（256² PNG） | UI 图标 | Figma 归属页 |
| --- | --- | --- | --- | --- | --- | --- |
| 126 | `coin-pusher` | 霓虹推币机 | **L3a Matter.js** (`heavy`)：点击顶部槽位投币，往复推板推落金币与彩盒得分（满 60 分抽奖） | `prop-gold-coin.png` | `ui-coin-stack.png` | `08 · 动作与街机类` |
| 127 | `slingshot-star` | 星际弹弓炮 | **L3a Matter.js** (`heavy`)：拖拽蓄力拉弓弹射能量球，物理击倒积木塔与星核（满 60 分抽奖） | `prop-star-slingshot.png` | `ui-slingshot.png` | `08 · 动作与街机类` |
| 128 | `curling-slide` | 冰壶精准推 | L2 Canvas 2D：蓄力推滑冰壶 + 点击刷冰降摩擦，静止后按距营垒圆心环数计分 | `prop-curling-stone.png` | `ui-curling.png` | `08 · 动作与街机类` |
| 129 | `boxing-punch` | 热血拳击沙袋 | L2 Canvas 2D：左右闪光环提示时机，左/右拳按钮或手势连击暴击沙袋（连击倍率） | `prop-boxing-glove.png` | —（复用 `ui-fire-combo`） | `08 · 动作与街机类` |
| 130 | `drone-delivery` | 无人机空投 | L2 Canvas 2D：左右操控霓虹无人机对抗侧风，精准投放礼盒落入移动靶区 | `sprite-neon-drone.png` | —（复用 `ui-rocket-star`） | `08 · 动作与街机类` |

### Wave 23 · 潮流美食与音游（131–135 · 5×L2 Canvas / DOM 引擎）

| # | Engine / Activity | 标题 | 核心机制 | 核心道具（256² PNG） | UI 图标 | Figma 归属页 |
| --- | --- | --- | --- | --- | --- | --- |
| 131 | `boba-shake` | 波霸奶茶摇摇杯 | DOM 订单配料（珍珠/芋圆/芝士奶盖）+ 摇晃进度条连击出杯 | `prop-boba-shaker.png` | `ui-boba-cup.png` | `08 · 动作与街机类` |
| 132 | `ramen-chef` | 深夜拉面馆 | DOM 三锅计时煮面 + 按客单点放叉烧/溏心蛋/海苔连击上餐 | `prop-ramen-bowl.png` | `ui-ramen-bowl.png` | `08 · 动作与街机类` |
| 133 | `flower-bouquet` | 春日花艺师 | DOM 订单花束配方配搭（玫瑰/郁金香/向日葵/满天星）快速打包 | `prop-flower-bouquet.png` | —（复用 `ui-blossom-wish`） | `08 · 动作与街机类` |
| 134 | `claw-bbq` | 夜市烧烤摊 | Canvas 2D 四签火候进度条：金黄区翻面/撒料/起签获完美分，焦糊断连 | `prop-bbq-skewer.png` | —（复用 `ui-fire-combo`） | `08 · 动作与街机类` |
| 135 | `guitar-hero` | 霓虹吉他手 | Canvas 2D 四弦音轨下落，卡点拨弦（Perfect/Great）叠连击狂潮 | `prop-neon-guitar.png` | `ui-electric-guitar.png` | `08 · 动作与街机类` |

### Wave 24 · 益智棋盘与空间解谜（136–140 · 5×L1/L2 策略益智引擎）

| # | Engine / Activity | 标题 | 核心机制 | 视觉表现 | UI 图标 | Figma 归属页 |
| --- | --- | --- | --- | --- | --- | --- |
| 136 | `hex-merge` | 蜂巢六边合成 | 19 格六边形蜂巢盘，点击同阶连通块向点击点合成升阶宝石 | Canvas/DOM 蜂巢棋盘 | —（复用 `ui-puzzle-cube`） | `09 · 益智与答题类` |
| 137 | `park-escape` | 停车场挪车王 | 6×6 华容道滑块解谜，多关预设，滑移阻挡车将红跑车驶出右侧出口 | DOM 触控滑块棋盘 | —（复用 `ui-brain-bolt`） | `09 · 益智与答题类` |
| 138 | `laser-mirror` | 光束折射迷阵 | 5×5 光学网格，点击旋转 45° 棱镜引导激光避障直击水晶靶 | Canvas/SVG 实时光路 | —（复用 `ui-crystal-prism`） | `09 · 益智与答题类` |
| 139 | `mahjong-pair` | 国潮麻将连消 | 立体双层国潮牌面，点击两张未压盖同花色麻将配对消除清台 | DOM 立体麻将牌局 | —（复用 `ui-playing-card`） | `09 · 益智与答题类` |
| 140 | `gomoku-blitz` | 极速五子棋 | 9×9 轻量棋盘挑战快节奏启发式 AI，先连五子或高连线计分（140 压轴） | DOM 9×9 星位棋盘 | `ui-gomoku-stone.png` | `09 · 益智与答题类` |

**总素材量（67 张）**：20 张封面 (`420×560`) + 20 张舞台背景 (`540×960`) + 15 张透明 3D 道具/精灵 (`256×256`) + 12 枚透明 3D UI 图标 (`128×128`)。

---

## 5. Workbench 预算与 Figma 10 页集成设计

1. **Workbench 首屏 JS 预算防护（当前 `109.39 / 120 KB`）**：
   - `saas-assets-batch8.ts` 仅存储紧凑元组/记录（预计 ~1.2 KB gzip），`ActivityGallery.tsx` 新增 15 项筛选芯片（~0.5 KB gzip），`SkinPreviewDrawer` 已懒加载（`skin-presets-batch8.ts` 对首屏 0 KB 影响）。
   - 若构建后 Workbench JS gzip 超过 `115 KB` 警戒线，则将 `saas-assets-batch5~8.ts` 改为共享紧凑表格式或按需查表，确保稳居 `120 KB` 以下。
2. **Figma 10 页主设计系统增量同步（`cmC7K3GIlDak8pM8crYITU`）**：
   - `02 · Icons Library` (`125:4`)：在 `02.3` 追加 12 枚 `Icon/3D/Game/ui-*` `COMPONENT`（`55 → 67` 枚）。
   - `03 · Visual Assets Library` (`125:5`)：`03.3` 追加 20 张封面、`03.4` 追加 20 张背景、`03.5` 追加 15 项道具。
   - `07 · Games · 概率抽奖类` (`125:11`)：追加 5 组双屏（`121–125`，`39 → 44` 款）。
   - `08 · Games · 动作与街机类` (`125:12`)：追加 10 组双屏（`126–135`，`47 → 57` 款）。
   - `09 · Games · 益智与答题类` (`125:13`)：追加 5 组双屏（`136–140`，`34 → 39` 款）。
   - `00 · Cover & Directory` (`125:2`) & `06 · SaaS Workbench Screens` (`125:10`)：更新全站指标为 **`118 大引擎 / 140 款活动 / 280 屏`**。
