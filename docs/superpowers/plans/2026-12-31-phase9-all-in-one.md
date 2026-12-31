# Phase 9 All-in-One Implementation Plan (Tracks 1–4)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver all four Phase 9 tracks cleanly on `main`: (Track 4) live UX polish, 7 legacy `prizeId` dedup, and Workbench `< 120 KB` slimming; (Track 3) upgrade 4 popular engines (`golf-putt` & `ring-toss` → L3a Matter.js, `archery-target` & `penalty-kick` → `canvas-kit` v2); (Track 2) full Commercial SaaS Operations Loop (Admin Activity/Prize Editor, 8-step Conversion Funnel Analytics across Memory/PG+Redis/mock-api, and real scannable QR + 1080×1920 Poster Generator); and (Track 1) Batch 9 (Games 141–160, 67 Nano Banana 3D assets, Figma 10-page sync to 133 engines / 160 activities / 320 screens).

**Architecture:** Sequential milestone commits (`Track 4 → Track 3 → Track 2 → Track 1 Assets → Track 1 Code → Review/E2E/Push → Figma`). Workbench initial bundle stays comfortably under `120 KB` gzip by isolating `GamePageHost` + `workbenchEngineRegistry` into a lazy `WorkbenchPlayerStage` chunk and loading `ActivityEditorDesk`, `AnalyticsDashboard`, and `QrPosterModal` via `React.lazy`. Batch 9 follows the proven 3-tier engine architecture (`prop-tap-lottery` + L3a Matter.js + L2 `canvas-kit` v2 + DOM `dom-kit`) with disjoint per-wave parallel subagents.

**Tech Stack:** TypeScript 5.8 (strict), pnpm workspaces, React 19, Vite 6, Fastify 5, Zod, PostgreSQL 16 + Redis (ioredis), Matter.js (`@h5-games/physics-2d`), `@h5-games/canvas-kit`, `@h5-games/dom-kit`, Vitest, Nano Banana (`image-generator`), Figma MCP (`use_figma`).

**Spec:** `docs/superpowers/specs/2026-12-31-phase9-all-in-one-design.md`

## Global Constraints

- Never touch, edit, or stage pre-existing modified files under `tools/game-cli/*`.
- Strict TypeScript across all packages (`pnpm typecheck`).
- Game engines depend ONLY on `@h5-games/contract`, `@h5-games/canvas-kit`, `@h5-games/dom-kit`, and `@h5-games/physics-2d` (only when `manifest.tier === "heavy"`). Never import `@h5-games/shell`, `@h5-games/host-bridge`, or `@h5-games/api`.
- Every engine implements real non-noop `applySkin()` updating state + DOM/Canvas visuals, uses canonical skin tokens (`themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`) only, and makes zero network calls.
- Never embed `ADMIN_API_KEY`, `PARTICIPANT_TOKEN_SECRET`, or any server secret in `apps/h5-player` or `VITE_*`.
- Keep `index.html` (`PlayerApp.tsx`) free of Workbench components (`ActivityGallery`, `SkinPreviewDrawer`, `RedeemVerifyDesk`, `ActivityEditorDesk`, `AnalyticsDashboard`, `QrPosterModal`).
- Bundle budgets: C-end `index.html` `< 150 KB` gzip, Workbench `workbench.html` `< 120 KB` gzip, lazy engine chunks `< 20 KB` (`standard`) or `< 130 KB` (`heavy`).
- `pnpm game-cli validate --check-budget --strict-warnings` must pass with `0 errors, 0 warnings`.
- `REQUIRE_DOCKER_DB=1 pnpm test` must pass without skipping PostgreSQL/Redis integration tests.
- All new DOM score engines use `DomScoreTimer.syncClock()` + `{ syncClock: false }` on inner `addScore`/`resetCombo` calls; all pointers handle `pointercancel` and never detach DOM mid-press; all Canvas/Physics engines clean up `PhysicsWorld` and check `destroyed` / `isDrawableImage()`.

## Review Focus

1. **Admin activity update stock integrity**: Editing an activity's `prizes` via `PUT /api/admin/activities/:activityId` after prizes have already been won must not allow `remainingStock` to go negative or exceed `totalStock`, and must sync Redis `${keyPrefix}:stock:${activityId}` immediately (pinned in Task 4 PG+Redis & unit tests).
2. **Admin endpoints fail-closed without `ADMIN_API_KEY`**: All 4 new `/api/admin/*` routes must return `401`/`403` when `ADMIN_API_KEY` is missing or wrong and `429 RATE_LIMITED` under burst (pinned in Task 4 `api.test.ts`).
3. **Ring-toss L3a Matter.js lottery determinism & jsdom safety**: Upgrading `ring-toss` to Matter.js canvas must preserve `mode: "lottery"`, honor `tossDurationMs`, settle on the exact server-selected `prizeId` (including `> 6` prizes), clean up `PhysicsWorld` on `destroy()`, and not throw when `canvas.getContext("2d")` is `null` (pinned in Task 2 `ring-toss.test.ts`).
4. **QR Matrix encoder scannability & length handling**: `encodeQrMatrix(text)` must generate valid ISO/IEC 18004 QR versions 1–6 (up to 106 UTF-8 bytes) with finder patterns, timing patterns, dark module, format info, and Reed-Solomon ECC so real C-end URLs (`https://coolfishai.github.io/h5-games/player.html?activity=act-xiangqi-endgame`, ~72 bytes) scan cleanly (pinned in Task 5 `qr-matrix.test.ts`).
5. **Global uniqueness & rush-clock safety across Batch 9**: All 160 templates must have zero duplicate `prizeId`s, zero CSS class collisions, and every Batch 9 DOM engine must pass rush-expiry `syncClock()` + `pointercancel` cleanup tests (pinned in Tasks 7–11).

---

### Task 1: Track 4 — Live Polish, Legacy `prizeId` Dedup & Workbench 120 KB Slimming

**Files:**
- Modify: `packages/games/boba-shake/src/controller.ts`, `packages/games/boba-shake/src/index.ts`, `packages/games/boba-shake/test/boba-shake.test.ts`
- Modify: `templates/act-brick-breaker.json`, `templates/act-fruit-slice.json`
- Modify: `apps/h5-player/src/pages/boba-shake/boba-shake.css`, `apps/h5-player/src/styles.css`
- Create: `apps/h5-player/src/components/WorkbenchPlayerStage.tsx`
- Modify: `apps/h5-player/src/App.tsx`, `apps/h5-player/src/components/ActivityGallery.tsx`
- Test: `apps/h5-player/test/player.test.tsx`, `packages/games/boba-shake/test/boba-shake.test.ts`

**Interfaces:**
- Produces: `WorkbenchPlayerStage` lazy component (`{ activityId, engineId, hostBridge, onBack, onSkinChange, onManifestResolved }`); `buildCEndShareUrl(activityId: string, opts?: { origin?: string; baseUrl?: string; mockApi?: boolean }): string` helper in `apps/h5-player/src/share-url.ts`.

- [ ] **Step 1:** Update `boba-shake` to eliminate Unicode 13.0 `🧋` tofu glyph (`⚫` for pearl topping + `🥤` fallback), verify `boba-shake.test.ts` passes and add assertion that no `BOBA_TOPPINGS` emoji uses `\u{1F9CB}`.
- [ ] **Step 2:** Rename 7 legacy duplicate `prizeId`s in `templates/act-brick-breaker.json` (`bb-prize-*` → `brk-prize-*`) and `templates/act-fruit-slice.json` (`fs-prize-*` → `fsl-prize-*`); grep and update any affected test fixtures if present.
- [ ] **Step 3:** Polish UX CSS & loading: `.app-activity-switcher` single-row horizontal scroll (`flex-wrap: nowrap; overflow-x: auto`); `.gp-bs3-kit-btn` and `.h5s-kit-trigger` `white-space: nowrap`; `ActivityGallery.tsx` eager-load top 12 cards (`fetchPriority="high"` for first 4).
- [ ] **Step 4:** Slim Workbench initial JS budget: extract `WorkbenchPlayerStage.tsx` (importing `GamePageHost` + `workbenchEngineRegistry`), lazy-load it from `App.tsx`, remove 118 hardcoded `ENGINE_FILTERS` icons in `ActivityGallery.tsx` in favor of dynamic activity-derived engine filter chips, and create `apps/h5-player/src/share-url.ts` routing static mock mode to `player.html?activity=...`.
- [ ] **Step 5:** Verify with `pnpm --filter @h5-games/game-boba-shake test`, `pnpm --filter @h5-games/h5-player test`, `pnpm build`, `pnpm game-cli validate --check-budget --strict-warnings` (confirm Workbench gzip `< 95 KB` and 0 duplicate `prizeId`s), then commit.

---

### Task 2: Track 3A — Upgrade `golf-putt` & `ring-toss` to L3a Matter.js (`@h5-games/physics-2d`)

**Files:**
- Modify: `packages/games/golf-putt/package.json`, `src/manifest.ts`, `src/simulation.ts`, `src/renderer.ts`, `src/index.ts`, `test/golf-putt.test.ts`
- Modify: `packages/games/ring-toss/package.json`, `src/manifest.ts`, `src/view.ts`, `src/index.ts`, `test/ring-toss.test.ts`
- Create: `packages/games/ring-toss/src/physics-stage.ts`

**Interfaces:**
- Consumes: `@h5-games/physics-2d` (`createPhysicsWorld`, `Bodies`, `Body`, `Vector`), `@h5-games/canvas-kit` (`createCanvasStage`, `ParticleSystem`, `SkinSpriteBank`, `AudioController`, `FixedTimestepLoop`, `drawBackdrop`, `drawImageContain`, `isDrawableImage`).
- Produces: Both manifests set `tier: "heavy"`; `golf-putt` keeps `golfPuttModule` and exported simulation helpers; `ring-toss` preserves `mode: "lottery"`, `RingTossController`, `resolveRingTossTargetIndex`, and all existing `skinSlots` & `engineParamsSchema`.

- [ ] **Step 1:** Add `@h5-games/physics-2d` to `golf-putt` and `ring-toss` (`@h5-games/canvas-kit` too for `ring-toss`), update manifests with `tier: "heavy"`.
- [ ] **Step 2:** Upgrade `golf-putt` simulation to Matter.js top-down physics (`PhysicsWorld` zero gravity, cushioned rails, elastic bumpers, drag-aim or tap putt, cup capture sensor, rolling friction, combo/hole-in-one scoring, clean `destroy()`) and upgrade renderer/index to `canvas-kit` v2 (`createCanvasStage`, `ParticleSystem`, aim guide, score popups, SFX).
- [ ] **Step 3:** Upgrade `ring-toss` visual stage to Matter.js physics canvas (`physics-stage.ts` + `view.ts`): displays prize pedestals, fires rigid-body ring on `reveal_draw` with real Matter.js peg/rim collision physics & confetti particles converging within `tossDurationMs`, while keeping clean fallback when 2D canvas context is unavailable (jsdom).
- [ ] **Step 4:** Add thorough unit tests for both engines (Matter.js rigid-body collision, hole scoring, >6 prizes target peg convergence, jsdom graceful fallback, `destroy()` cleanup) and run `pnpm install && pnpm --filter @h5-games/game-golf-putt test && pnpm --filter @h5-games/game-ring-toss test`.

---

### Task 3: Track 3B — Upgrade `archery-target` & `penalty-kick` to `canvas-kit` v2

**Files:**
- Modify: `packages/games/archery-target/src/index.ts`, `src/renderer.ts`, `test/archery-target.test.ts`
- Modify: `packages/games/penalty-kick/src/index.ts`, `src/renderer.ts`, `test/penalty-kick.test.ts`

**Interfaces:**
- Consumes: `createCanvasStage`, `SkinSpriteBank`, `ParticleSystem`, `AudioController`, `FixedTimestepLoop`, `isDrawableImage` from `@h5-games/canvas-kit`.
- Produces: Backwards-compatible `archeryTargetModule` and `penaltyKickModule` with zero breaking manifest/param changes.

- [ ] **Step 1:** Refactor `archery-target` (`index.ts` & `renderer.ts`) onto `createCanvasStage` + `SkinSpriteBank` + `ParticleSystem`, adding arrow motion trail, bullseye golden burst + subtle screen shake, floating `+score` popups, and crisp `applySkin()` sprite refresh.
- [ ] **Step 2:** Refactor `penalty-kick` (`index.ts` & `renderer.ts`) onto `createCanvasStage` + `SkinSpriteBank` + `ParticleSystem`, adding curved shot trail, net ripple & corner-goal confetti burst + screen shake, floating score popups, and crisp keeper/ball sprite handling.
- [ ] **Step 3:** Expand unit tests for both packages and verify `pnpm --filter @h5-games/game-archery-target test && pnpm --filter @h5-games/game-penalty-kick test`.
- [ ] **Step 4:** Run Track 3 gate (`pnpm typecheck && pnpm build && pnpm game-cli validate --check-budget --strict-warnings`) and commit Track 3 cleanly.

---

### Task 4: Track 2A — Commercial SaaS Backend (Contract, Admin CRUD, Analytics Funnel, PG+Redis & `mock-api`)

**Files:**
- Modify: `packages/contract/src/api.ts`
- Modify: `apps/api/db/schema.sql`
- Modify: `apps/api/src/store/game-store.ts`, `apps/api/src/store/postgres-redis-store.ts`, `apps/api/src/app.ts`
- Modify: `packages/shell/src/api-client.ts`
- Modify: `apps/h5-player/src/mock-api.ts`
- Test: `apps/api/test/api.test.ts`, `apps/api/test/postgres-redis.test.ts`

**Interfaces:**
- Produces in `@h5-games/contract`: `AdminUpsertActivityRequestSchema`, `AdminActivityResponseSchema`, `AdminGetActivityResponseSchema`, `AnalyticsFunnelStepSchema`, `AnalyticsPrizeBreakdownSchema`, `ActivityAnalyticsFunnelResponseSchema` + `"CONFLICT"` in `ApiErrorCodeSchema`.
- Produces in `GameStore`: `getActivityForAdmin`, `upsertActivity`, `getAnalyticsFunnel`.
- Produces in `GameApiClient`: `getAdminActivity`, `createAdminActivity`, `updateAdminActivity`, `getAnalyticsFunnel`.

- [ ] **Step 1:** Add contract schemas in `packages/contract/src/api.ts` and `"CONFLICT"` error code; build `@h5-games/contract`.
- [ ] **Step 2:** Add `activity_events` table to `apps/api/db/schema.sql` and implement `getActivityForAdmin`, `upsertActivity` (with date/weight/duplicate-`prizeId` validation + atomic PG+Redis inventory sync preserving consumed count), and `getAnalyticsFunnel` in both `InMemoryGameStore` and `PostgresRedisGameStore`.
- [ ] **Step 3:** Wire 4 `requireAdmin` + rate-limited routes in `apps/api/src/app.ts` (`GET /api/admin/activities/:activityId`, `POST /api/admin/activities`, `PUT /api/admin/activities/:activityId`, `GET /api/admin/analytics/funnel`).
- [ ] **Step 4:** Add typed admin client methods to `packages/shell/src/api-client.ts` and mirror all 4 admin routes inside `apps/h5-player/src/mock-api.ts` (persisting custom/edited activities and init/session/draw funnel counts in `localStorage`).
- [ ] **Step 5:** Write comprehensive tests in `apps/api/test/api.test.ts` (401/403 fail-closed, 429 rate-limit, create/update/conflict/validation, funnel math) and `apps/api/test/postgres-redis.test.ts` (live Docker PG+Redis CRUD, inventory clamp after wins, funnel aggregation), and verify `REQUIRE_DOCKER_DB=1 pnpm --filter @h5-games/api test`.

---

### Task 5: Track 2B — Commercial SaaS Workbench UI (`ActivityEditorDesk`, `AnalyticsDashboard`, `QrPosterModal`)

**Files:**
- Create: `apps/h5-player/src/components/qr-matrix.ts`, `apps/h5-player/src/components/QrPosterModal.tsx`, `apps/h5-player/src/components/ActivityEditorDesk.tsx`, `apps/h5-player/src/components/AnalyticsDashboard.tsx`
- Modify: `apps/h5-player/src/saas-assets.ts` (`WorkbenchView` += `"editor" | "analytics"`), `apps/h5-player/src/components/SiteChrome.tsx` (`QrCodeSvg` real matrix support), `apps/h5-player/src/App.tsx`, `apps/h5-player/src/styles.css`
- Test: `apps/h5-player/test/qr-matrix.test.ts`, `apps/h5-player/test/saas-ops.test.tsx`

**Interfaces:**
- Consumes: `GameApiClient` admin methods (`getAdminActivity`, `createAdminActivity`, `updateAdminActivity`, `getAnalyticsFunnel`) and `buildCEndShareUrl`.
- Produces: Pure `encodeQrMatrix(text: string): { size: number; modules: readonly boolean[] }`, lazy `ActivityEditorDesk`, lazy `AnalyticsDashboard`, lazy `QrPosterModal`.

- [ ] **Step 1:** Implement `qr-matrix.ts` (pure ISO/IEC 18004 QR Code Versions 1–6 Byte-mode ECC-L encoder, zero external dependencies) + unit tests in `apps/h5-player/test/qr-matrix.test.ts` verifying finder patterns, timing, format bits, and URLs up to 100 bytes.
- [ ] **Step 2:** Upgrade `QrCodeSvg` in `SiteChrome.tsx` to accept an optional `value?: string` prop (rendering a real scannable QR code when provided) and build `QrPosterModal.tsx` (1080×1920 Canvas poster combining cover image, title, subtitle, CTA badge, scannable QR code, and PNG download).
- [ ] **Step 3:** Build `ActivityEditorDesk.tsx` (visual form for metadata, rules, canonical skin colors, dynamic prize/probability editor with live 100% weight bar, JSON export, and Admin API POST/PUT save) and `AnalyticsDashboard.tsx` (KPI cards, inline SVG 8-step funnel chart, per-prize stock/win/redeem table).
- [ ] **Step 4:** Wire `ActivityEditorDesk`, `AnalyticsDashboard`, and `QrPosterModal` as `React.lazy` in `App.tsx`, add top-nav items (`活动配置`, `数据漏斗`) and "生成分享海报" button in `saas-qr-helper-card`.
- [ ] **Step 5:** Write UI tests (`saas-ops.test.tsx`), verify `pnpm typecheck && pnpm --filter @h5-games/h5-player test && pnpm build && pnpm game-cli validate --check-budget --strict-warnings`, and commit Track 2.

---

### Task 6: Track 1A — Generate & Standardize 67 Nano Banana 3D Assets (Batch 9, Games 141–160)

**Files:**
- Create: 20 covers (`apps/h5-player/public/assets/saas/cover-<slug>.jpg`), 20 stage BGs (`apps/h5-player/public/assets/nano-banana/<slug>-stage-bg.jpg`), 15 props (`prop-*.png`), 12 UI icons (`ui-*.png`).

- [ ] **Step 1:** Dispatch paced `image-generator` subagents (batches of 3–4 concurrent) covering all 67 assets across Waves 25–28 (flat `#FFFFFF` backgrounds for cutouts, zero text/watermarks).
- [ ] **Step 2:** Standardize all 67 assets using `scratch/process_batch6_assets.py` (exact dimensions: `420×560` cover JPEG Q82, `540×960` BG JPEG Q80, `256×256` RGBA prop PNG, `128×128` RGBA icon PNG; tight white tolerance on light-colored props like porcelain/dimsum/taco).
- [ ] **Step 3:** Visually inspect transparent cutouts (`prop-*.png` / `ui-*.png`), fix any edge halo, verify `67/67 issues=0`, and commit assets (`assets(batch9): add 67 Nano Banana 3D covers, stage BGs, props, and UI icons (games 141-160)`).

---

### Task 7: Track 1B — Wave 25 Lottery Games (141–145 · `prop-tap-lottery`)

**Files:**
- Modify: `packages/games/prop-tap-lottery/src/manifest.ts`, `src/view.ts`, `test/prop-tap-lottery.test.ts`
- Create: 5 templates (`templates/act-{amber-fossil,perfume-mist,kite-fly,river-lantern,jade-pendant}.json`)
- Create: 5 game pages (`apps/h5-player/src/pages/{amber-fossil,perfume-mist,kite-fly,river-lantern,jade-pendant}/{index.tsx,meta.ts,<slug>.css}`)

- [ ] **Step 1:** Add 5 new `animPreset` values (`amber`, `perfume`, `kite`, `river`, `jade`) + bespoke CSS/DOM reveal animations to `prop-tap-lottery` and test all 5 presets.
- [ ] **Step 2:** Create the 5 templates (`af5`, `pm5`, `kf5`, `rl5`, `jp5` prize prefixes) and 5 custom game pages (`gp-af5`, `gp-pm5`, `gp-kf5`, `gp-rl5`, `gp-jp5` CSS prefixes) with `white-space: nowrap` on kit buttons.
- [ ] **Step 3:** Run `pnpm --filter @h5-games/game-prop-tap-lottery test`.

---

### Task 8: Track 1C — Wave 26 Physics & Action Games (146–150 · 2×L3a Matter.js + 3×L2 Canvas)

**Files:**
- Create: 5 engine packages (`packages/games/{marble-maze,domino-chain,tennis-rally,kayak-rapids,trampoline-flip}/*`)
- Create: 5 templates (`templates/act-{marble-maze,domino-chain,tennis-rally,kayak-rapids,trampoline-flip}.json`)
- Create: 5 game pages (`apps/h5-player/src/pages/{marble-maze,domino-chain,tennis-rally,kayak-rapids,trampoline-flip}/*`)

- [ ] **Step 1:** Implement `marble-maze` and `domino-chain` on L3a Matter.js (`@h5-games/physics-2d`, `tier: "heavy"`) + `canvas-kit` v2 (`createCanvasStage`, `ParticleSystem`, `SkinSpriteBank`, `AudioController`), with deterministic simulation & `destroy()` tests.
- [ ] **Step 2:** Implement `tennis-rally`, `kayak-rapids`, and `trampoline-flip` on L2 `canvas-kit` v2 with distinct mechanics, `pointercancel` safety, `isDrawableImage()` checks, and unit tests.
- [ ] **Step 3:** Create the 5 templates (`mm5`, `dc5`, `tr5`, `kr5`, `tf5` prize prefixes) and 5 game pages (`gp-mm5`..`gp-tf5`).

---

### Task 9: Track 1D — Wave 27 Lifestyle, Craft & Rhythm Games (151–155)

**Files:**
- Create: 5 engine packages (`packages/games/{dimsum-steam,taco-truck,pottery-wheel,cocktail-mix,violin-bow}/*`)
- Create: 5 templates (`templates/act-{dimsum-steam,taco-truck,pottery-wheel,cocktail-mix,violin-bow}.json`)
- Create: 5 game pages (`apps/h5-player/src/pages/{dimsum-steam,taco-truck,pottery-wheel,cocktail-mix,violin-bow}/*`)

- [ ] **Step 1:** Implement `dimsum-steam`, `taco-truck`, and `cocktail-mix` on `@h5-games/dom-kit` (`DomScoreTimer.syncClock()`, `{ syncClock: false }` on inner score calls, zero Unicode 13+ tofu emojis, non-noop `applySkin()`).
- [ ] **Step 2:** Implement `pottery-wheel` and `violin-bow` on L2 `canvas-kit` v2 (`createCanvasStage`, `ParticleSystem`, `SkinSpriteBank`, `AudioController`, `pointercancel` cleanup).
- [ ] **Step 3:** Create 5 templates (`ds5`, `tt5`, `pw5`, `cm5`, `vb5`), 5 game pages (`gp-ds5`..`gp-vb5`), and unit tests including rush-expiry tests.

---

### Task 10: Track 1E — Wave 28 Brain, Board & Spatial Puzzles (156–160)

**Files:**
- Create: 5 engine packages (`packages/games/{xiangqi-endgame,bridges-hashi,sokoban-mini,tile-triple,go-capture}/*`)
- Create: 5 templates (`templates/act-{xiangqi-endgame,bridges-hashi,sokoban-mini,tile-triple,go-capture}.json`)
- Create: 5 game pages (`apps/h5-player/src/pages/{xiangqi-endgame,bridges-hashi,sokoban-mini,tile-triple,go-capture}/*`)

- [ ] **Step 1:** Implement `xiangqi-endgame` (curated mate-in-1/mate-in-2 puzzles with legal Chinese chess moves), `bridges-hashi` (island bridge degree solver), `sokoban-mini` (curated push-box levels with undo), `tile-triple` (7-slot layered 3-match stack), and `go-capture` (7×7 liberty/capture tsumego + AI response — 160th showcase game) using `DomScoreTimer.syncClock()` + `{ syncClock: false }` + safe pointer handling.
- [ ] **Step 2:** Create 5 templates (`xq5`, `bh5`, `sk5`, `tp5`, `gc5`), 5 game pages (`gp-xq5`..`gp-gc5`), and unit tests covering legal move validation, win/advance scoring, rush expiry, and `applySkin()`.

---

### Task 11: Track 1F — Shared Wiring, Lockfile, Whole-Branch Review & Full Quality Gates

**Files:**
- Modify: `apps/h5-player/package.json`, `pnpm-lock.yaml`, `apps/h5-player/src/pages/UiIcon.tsx`, `apps/h5-player/src/saas-assets.ts`, `apps/h5-player/src/components/SkinPreviewDrawer.tsx`
- Create: `apps/h5-player/src/saas-assets-batch9.ts`, `apps/h5-player/src/components/skin-presets-batch9.ts`

- [ ] **Step 1:** Wire all 15 new `@h5-games/game-*` workspace deps into `apps/h5-player/package.json`, add 12 new UI icons to `UiIcon.tsx`, create `saas-assets-batch9.ts` + `skin-presets-batch9.ts`, wire them into `saas-assets.ts` and `SkinPreviewDrawer.tsx`, and run `pnpm install`.
- [ ] **Step 2:** Run uniqueness audit across all 160 templates (`0` duplicate `prizeId`s, `0` CSS collisions).
- [ ] **Step 3:** Run full verification commands:
  - `pnpm typecheck`
  - `REQUIRE_DOCKER_DB=1 pnpm test`
  - `pnpm build`
  - `pnpm game-cli validate --check-budget --strict-warnings` (`engines: 133, templates: 160, errors: 0, warnings: 0`)
- [ ] **Step 4:** Dispatch independent Whole-Branch Reviewer (`research` subagent), fix any Critical/Important findings in a single fix wave, re-verify gates, and commit Batch 9 cleanly (excluding untouched `tools/game-cli/*`).

---

### Task 12: Live E2E Verification, Push + CI/Pages Watch & Figma 10-Page Sync

- [ ] **Step 1:** Start local Fastify API (`PORT=3100`, Docker PG+Redis or signed auth) + `vite preview` (`4173`), run live `browser` subagent (`Model: "flash"`) verifying:
  - Upgraded `act-golf-putt` & `act-ring-toss` (L3a Matter.js)
  - `act-boba-shake` (zero tofu glyphs!)
  - Batch 9 samples across Waves 25–28 (`act-amber-fossil`, `act-marble-maze`, `act-dimsum-steam`, `act-go-capture`)
  - Workbench Gallery (162 cards), Activity Editor live save, Analytics Funnel Dashboard live numbers, QR Poster modal & PNG generation!
- [ ] **Step 2:** Push `origin/main` and watch GitHub Actions CI + Deploy GitHub Pages until both finish `completed success`, then verify live `https://coolfishai.github.io/h5-games/`.
- [ ] **Step 3:** Sync all 67 assets, 12 `02` UI Icon components (`67→79`), `03` Visual Assets (`142→162` covers, `140→160` BGs, `131→146` props), 40 new dual screens across `07`/`08`/`09`, and update `00` & `06` to `133 引擎 / 160 活动 / 320 屏` in Figma (`cmC7K3GIlDak8pM8crYITU`) using `figma-use` + screenshot verification.
- [ ] **Step 4:** Update `walkthrough.md` artifact and present final report.
