# Phase 9 All-in-One Design Spec (Tracks 1–4)

**Date:** 2026-12-31  
**Branch:** `main` (`d:\CoolfishAi\h5-games`)  
**Target Milestone:** 133 Game Engines / 160 Playable Activities / Commercial SaaS Operations Loop / Wave 3 Engine Upgrades / Figma 10-Page 320-Screen Sync  
**Selected Delivery Route:** Route A — sequential milestone commits (`Track 4 → Track 3 → Track 2 → Track 1 Assets → Track 1 Code → Whole-Branch Review & Push → Figma Sync`), single uninterrupted execution run via Subagent-Driven Development.

---

## 1. Intent & Goals

1. **Track 4 (Live Quality Polish, Tech-Debt & Workbench Slimming)**:
   - Eliminate Windows Chrome tofu glyphs (`🧋`) in `boba-shake`.
   - Eliminate all 7 legacy duplicate `prizeId` collisions (`act-brick-breaker.json` vs `act-basketball-shot.json`; `act-fruit-slice.json` vs `act-fortune-stick.json`) so all 160 templates have 100% globally unique `prizeId`s.
   - Fix live GitHub Pages UX regressions observed on `https://coolfishai.github.io/h5-games/`: horizontal single-row activity switcher strip (instead of 35 stacked wrap rows), prevent `"活动锦囊"` 2-line wrap on 390px mobile, eager-load top 12 `ActivityGallery` covers (`fetchPriority="high"` for first 4), and route C-end share/QR URLs to `player.html?activity=...` when `VITE_MOCK_API === "true"`.
   - Reduce `workbench.html` initial JS gzip from `114.68 / 120 KB` to `< 95 / 120 KB` by lazy-loading `GamePageHost` + `workbenchEngineRegistry` inside a lazy `WorkbenchPlayerStage` chunk and replacing the hardcoded 118-icon `ENGINE_FILTERS` table in `ActivityGallery.tsx` with dynamic activity-derived engine filters.
2. **Track 3 (Wave 3 Popular Engine Upgrades)**:
   - Upgrade `golf-putt` (`mode: "score"`) and `ring-toss` (`mode: "lottery"`) to **L3a Matter.js (`@h5-games/physics-2d`, `tier: "heavy"`)** + `@h5-games/canvas-kit` v2 (`createCanvasStage`, `ParticleSystem`, `SkinSpriteBank`, `AudioController`), keeping 100% contract, template, and `RingTossController` backwards compatibility.
   - Upgrade `archery-target` and `penalty-kick` to **`@h5-games/canvas-kit` v2** (`createCanvasStage`, `ParticleSystem`, `SkinSpriteBank`, screen shake, arrow/ball trails, floating score popups, richer `AudioController` cues).
3. **Track 2 (Commercial SaaS Operations Loop)**:
   - **Admin Activity CRUD & Conversion Funnel API**: `GET /api/admin/activities/:activityId`, `POST /api/admin/activities`, `PUT /api/admin/activities/:activityId`, and `GET /api/admin/analytics/funnel?activityId=...`, protected by `requireAdmin` + rate limiting, implemented identically across `InMemoryGameStore`, `PostgresRedisGameStore` (with atomic PG+Redis inventory sync and `activity_events` tracking), and `apps/h5-player/src/mock-api.ts` (for live GitHub Pages demo).
   - **Workbench Operations UI (`100% React.lazy`, 0 KB Workbench initial impact)**:
     - `ActivityEditorDesk`: visual activity/rules/skin/prize & probability weight editor (live 100% probability bar, inventory, JSON export, live server save).
     - `AnalyticsDashboard`: real-time 8-step SVG conversion funnel (`init → session → finished → eligible → drawn → won → lead_submitted → redeemed`), KPI cards, and per-prize stock/win/redeem breakdown.
     - `QrPosterModal` + zero-dependency ISO/IEC 18004 QR matrix encoder (`qr-matrix.ts`): scannable QR code on the player helper card + `1080×1920` Canvas share poster generator with 1-click PNG download.
4. **Track 1 (Batch 9: Games 141–160 + 67 Nano Banana 3D Assets + Figma 10-Page Sync)**:
   - Add 20 brand-new zero-overlap activities across 4 waves (5 `prop-tap-lottery` + 2 L3a Matter.js + 5 L2 Canvas + 8 DOM/dom-kit), expanding to **133 engines / 160 activities**.
   - Generate and standardize 67 Nano Banana 3D assets (20 covers `420×560`, 20 stage BGs `540×960`, 15 props `256×256` RGBA, 12 UI icons `128×128` RGBA).
   - Sync all 67 assets, 40 dual H5 screens, SaaS Editor/Analytics overview updates, and updated `133 引擎 / 160 活动 / 320 屏` metrics to Figma Master Design System (`cmC7K3GIlDak8pM8crYITU`).

---

## 2. Non-Goals & Hard Constraints

- **Workspace Isolation**: Do NOT touch, modify, or stage any pre-existing uncommitted files under `tools/game-cli/*`.
- **Guardrails (`AGENTS.md`)**:
  - Strict TypeScript (`pnpm typecheck` 0 errors across all packages).
  - Game engine dependency isolation (`@h5-games/contract`, `@h5-games/canvas-kit`, `@h5-games/dom-kit`; `@h5-games/physics-2d` only when `manifest.tier === "heavy"`). Never import `@h5-games/shell`, `@h5-games/host-bridge`, or `@h5-games/api`.
  - Non-noop `applySkin()` on every engine; canonical skin tokens only (`themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`).
  - Zero direct network calls (`fetch`/`XMLHttpRequest`/`WebSocket`) inside game engines.
  - Zero secrets (`ADMIN_API_KEY`, `PARTICIPANT_TOKEN_SECRET`, `VITE_*` secrets) in client bundles. Admin UI accepts `ADMIN_API_KEY` at runtime via form input / `x-admin-key` header only.
  - `index.html` (`PlayerApp.tsx`) stays completely free of Workbench components (`ActivityGallery`, `SkinPreviewDrawer`, `RedeemVerifyDesk`, `ActivityEditorDesk`, `AnalyticsDashboard`, `QrPosterModal`).
  - Bundle budgets: C-end `index.html` initial JS gzip `< 150 KB`, Workbench `workbench.html` initial JS gzip `< 120 KB`, lazy engine chunks `< 20 KB` (`standard`) or `< 130 KB` (`heavy`).
  - `pnpm game-cli validate --check-budget --strict-warnings`: `0 errors, 0 warnings`.
  - `REQUIRE_DOCKER_DB=1 pnpm test`: live PostgreSQL + Redis integration tests must pass without skipping.

---

## 3. Detailed Architectural Decisions

### 3.1 Workbench 120 KB Slimming Architecture (Track 4)
- Currently `workbench.html` imports `App.tsx → GamePageHost.tsx → page-registry.ts` (all 140+ eager `meta.ts` + glob loaders) + `virtual:h5-workbench-engines` (`114.68 KB` total gzip).
- Create `apps/h5-player/src/components/WorkbenchPlayerStage.tsx` encapsulating `GamePageHost` + `workbenchEngineRegistry` + manifest resolution, loaded via `React.lazy` in `App.tsx` ONLY when `view === "player"`.
- In `ActivityGallery.tsx`, remove the static 118-entry `ENGINE_FILTERS` constant and 25+ unused Lucide icon imports; compute engine filter chips dynamically from `props.activities` (grouped/sorted by count, displaying engine badge from `resolveActivityVisualMeta`). Derive `engineCount` from `new Set(props.activities.map(a => a.engineId)).size`.

### 3.2 Track 3 Engine Upgrades
- **`golf-putt` (L3a Matter.js, `tier: "heavy"`)**:
  - `PhysicsWorld` with zero gravity (`gravityY: 0`), cushioned green boundary walls, restitution bumpers, moving or angled hazard blocks on combo streaks, drag-to-aim slingshot putt OR tap-to-putt impulse, realistic velocity damping, cup capture sensor, `createCanvasStage`, `ParticleSystem`, `SkinSpriteBank`, `AudioController`.
  - Backwards-compatible exports (`createGolfPuttState`, `startGolfPutt`, `stepGolfPutt`, `puttBall`, `destroyGolfPuttState`).
- **`ring-toss` (L3a Matter.js, `tier: "heavy"`, `mode: "lottery"`)**:
  - Retains `RingTossController`, `resolveRingTossTargetIndex`, `ringTossEngineParamsSchema`, and `templates/act-ring-toss.json` untouched.
  - Visual view (`view.ts`) upgrades from CSS keyframes to a 60fps Canvas + Matter.js physics ring-toss booth (`createCanvasStage` + `PhysicsWorld` + `ParticleSystem` + `SkinSpriteBank` + `AudioController`) with graceful DOM fallback when `canvas.getContext("2d")` is unavailable (e.g. jsdom tests). Launching a toss fires a Matter.js rigid-body ring that arcs onto the server-determined target peg (colliding/settling around the peg on win, deflecting off the rim on miss) within `tossDurationMs`.
- **`archery-target` & `penalty-kick` (`canvas-kit` v2)**:
  - Migrate both from manual `ViewportScaler`/`AssetLoader`/`ResizeObserver` to `createCanvasStage` + `SkinSpriteBank` + `ParticleSystem`, adding screen shake on bullseye/top-corner goal, flight motion trails, impact sparks, floating score popups, and crisp SFX timing.

### 3.3 Track 2 Commercial SaaS API & Stores
- **New Contract Schemas (`packages/contract/src/api.ts`)**:
  - `AdminUpsertActivityRequestSchema`: `{ activity: ActivitySnapshotSchema }`
  - `AdminActivityResponseSchema`: `{ activity: ActivitySnapshotSchema, created: z.boolean() }`
  - `AdminGetActivityResponseSchema`: `{ activity: ActivitySnapshotSchema, prizeInventory: z.array(PrizeInventoryItemSchema) }`
  - `AnalyticsFunnelStepKeySchema`: `z.enum(["init", "session", "finished", "eligible", "drawn", "won", "lead_submitted", "redeemed"])`
  - `AnalyticsFunnelStepSchema`: `{ key, label, count, rateFromInit }`
  - `AnalyticsPrizeBreakdownSchema`: `{ prizeId, name, kind, weight, totalStock, remainingStock, wonCount, redeemedCount }`
  - `ActivityAnalyticsFunnelResponseSchema`: `{ activityId: ActivityIdSchema.nullable(), title, totalActivities, uniqueParticipants, steps, prizeBreakdown, generatedAt }`
- **Routes (`apps/api/src/app.ts`)**:
  - `GET /api/admin/activities/:activityId`
  - `POST /api/admin/activities`
  - `PUT /api/admin/activities/:activityId` (path `activityId` must match `body.activity.activityId`)
  - `GET /api/admin/analytics/funnel` (optional query `activityId`)
  - All 4 endpoints enforce `requireAdmin(request.headers, adminApiKey)` + IP rate limiting (`adminRedeemByIp` rule).
- **Inventory & Validation Invariants on `upsertActivity`**:
  - Reject `endsAt <= startsAt` (400 `BAD_REQUEST`).
  - Reject duplicate `prizeId` within `activity.prizes` (400 `BAD_REQUEST`).
  - Reject total prize weight `<= 0` (400 `BAD_REQUEST`).
  - On `create`: return `409 IDEMPOTENCY_CONFLICT` (or `409` error — use `409 BAD_REQUEST`? Wait: check `ApiErrorCodeSchema`; add `"ACTIVITY_ALREADY_EXISTS"` or use `409 BAD_REQUEST` — adding `"CONFLICT"` to `ApiErrorCodeSchema` is cleanest and strictly backwards-compatible!).
  - On `update`: return `404 NOT_FOUND` if `activityId` does not exist; update `activities` row, preserve already-won stock adjustments (`remaining = clamp(newTotalStock - wonCount, 0, newTotalStock)`), remove deleted prize rows from `prize_inventory`, and atomically update Redis hash `${keyPrefix}:stock:${activityId}`!
- **Analytics Funnel Accounting**:
  - `init`: recorded in `InMemoryGameStore` (`activityInitCounts` + participant set) and `PostgresRedisGameStore` (`activity_events` table inserted inside `getActivityInit`).
  - `session`, `finished`, `eligible`, `drawn`: counted from authoritative `play_sessions`.
  - `won`, `lead_submitted`, `redeemed`: counted from authoritative `prize_records` (note: `won` = all rows in `prize_records`; `lead_submitted` = `status = 'lead_submitted'` or `lead_info IS NOT NULL`; `redeemed` = `status = 'redeemed'`).
  - `rateFromInit`: `initCount > 0 ? Math.min(1, count / initCount) : 0`.

### 3.4 Track 1 Batch 9 Roster (Games 141–160, 0 Overlap With Existing 140)

| # | Wave | Activity ID | Engine ID | Tier / Mode | CSS Prefix | Prize Prefix | Title |
|---|---|---|---|---|---|---|---|
| 141 | 25 | `act-amber-fossil` | `prop-tap-lottery` (`amber`) | standard / lottery | `gp-af5` | `af5` | 琥珀寻宝 · 敲开远古琥珀 |
| 142 | 25 | `act-perfume-mist` | `prop-tap-lottery` (`perfume`) | standard / lottery | `gp-pm5` | `pm5` | 星夜香氛 · 按压雾化盲瓶 |
| 143 | 25 | `act-kite-fly` | `prop-tap-lottery` (`kite`) | standard / lottery | `gp-kf5` | `kf5` | 春日纸鸢 · 放飞风筝祈福 |
| 144 | 25 | `act-river-lantern` | `prop-tap-lottery` (`river`) | standard / lottery | `gp-rl5` | `rl5` | 荷塘河灯 · 点亮漂灯许愿 |
| 145 | 25 | `act-jade-pendant` | `prop-tap-lottery` (`jade`) | standard / lottery | `gp-jp5` | `jp5` | 御玉启福 · 玉佩流光开礼 |
| 146 | 26 | `act-marble-maze` | `marble-maze` | **heavy (L3a Matter.js)** / score | `gp-mm5` | `mm5` | 重力迷珠台 · 35秒物理滚珠 |
| 147 | 26 | `act-domino-chain` | `domino-chain` | **heavy (L3a Matter.js)** / score | `gp-dc5` | `dc5` | 多米诺推倒王 · 35秒连锁狂潮 |
| 148 | 26 | `act-tennis-rally` | `tennis-rally` | standard (L2 Canvas) / score | `gp-tr5` | `tr5` | 霓虹网球 · 30秒公开赛对拉 |
| 149 | 26 | `act-kayak-rapids` | `kayak-rapids` | standard (L2 Canvas) / score | `gp-kr5` | `kr5` | 激流皮划艇 · 30秒急流冲浪 |
| 150 | 26 | `act-trampoline-flip` | `trampoline-flip` | standard (L2 Canvas) / score | `gp-tf5` | `tf5` | 蹦床空翻王 · 30秒高空连翻 |
| 151 | 27 | `act-dimsum-steam` | `dimsum-steam` | standard (DOM) / score | `gp-ds5` | `ds5` | 广式早茶蒸笼 · 35秒点心出笼 |
| 152 | 27 | `act-taco-truck` | `taco-truck` | standard (DOM) / score | `gp-tt5` | `tt5` | 街头塔可餐车 · 35秒极速出餐 |
| 153 | 27 | `act-pottery-wheel` | `pottery-wheel` | standard (L2 Canvas) / score | `gp-pw5` | `pw5` | 国风陶艺拉坯 · 35秒青花塑形 |
| 154 | 27 | `act-cocktail-mix` | `cocktail-mix` | standard (DOM) / score | `gp-cm5` | `cm5` | 星夜调酒师 · 35秒分层特调 |
| 155 | 27 | `act-violin-bow` | `violin-bow` | standard (L2 Canvas) / score | `gp-vb5` | `vb5` | 星空提琴手 · 35秒四弦狂想 |
| 156 | 28 | `act-xiangqi-endgame` | `xiangqi-endgame` | standard (DOM) / score | `gp-xq5` | `xq5` | 象棋残局破阵 · 45秒绝杀闯关 |
| 157 | 28 | `act-bridges-hashi` | `bridges-hashi` | standard (DOM) / score | `gp-bh5` | `bh5` | 孤岛连桥解谜 · 45秒海岛连通 |
| 158 | 28 | `act-sokoban-mini` | `sokoban-mini` | standard (DOM) / score | `gp-sk5` | `sk5` | 迷你推箱子 · 45秒仓库奇兵 |
| 159 | 28 | `act-tile-triple` | `tile-triple` | standard (DOM) / score | `gp-tp5` | `tp5` | 国潮三消堆叠 · 45秒七槽清台 |
| 160 | 28 | `act-go-capture` | `go-capture` | standard (DOM) / score | `gp-gc5` | `gc5` | 围棋极速提子 · 160款压轴巅峰 |

---

## 4. Verification & Acceptance Criteria

1. `pnpm typecheck` passes across all workspace packages (143 packages after Batch 9).
2. `REQUIRE_DOCKER_DB=1 pnpm test` passes 100%, including live Docker PostgreSQL + Redis tests for Admin Activity CRUD, inventory sync, and Conversion Funnel analytics.
3. `pnpm build` passes with zero Vite/Rollup errors.
4. `pnpm game-cli validate --check-budget --strict-warnings` reports `engines: 133, templates: 160, errors: 0, warnings: 0`, C-end `< 150 KB`, Workbench `< 120 KB`.
5. Uniqueness audit reports `0` duplicate `prizeId`s across all 160 templates and `0` CSS class collisions across all game pages.
6. Live Browser E2E (local Fastify + Vite preview AND live GitHub Pages after push) verifies zero JS/404 errors across upgraded engines, Batch 9 games, `boba-shake` zero-tofu UI, Activity Editor live save, Analytics Funnel Dashboard, and QR Poster PNG export.
7. GitHub Actions CI + Deploy GitHub Pages both reach `completed success`.
8. Figma 10-page Master Design System (`cmC7K3GIlDak8pM8crYITU`) synced to `133 引擎 / 160 活动 / 320 屏` with visual screenshot verification.
