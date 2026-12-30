# H5 Marketing Games — Batch 3 (10 New Fanke-Classic Games & Pages) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand `h5-games` directly on `main` from **20 playable games (18 engines)** to **30 playable games (28 engines)** by delivering 10 new independent engines (`pinball-drop`, `ring-toss`, `fruit-slice`, `basketball-shot`, `archery-target`, `jump-hop`, `memory-match`, `sliding-puzzle`, `link-match`, `spot-odd`), 31 Nano Banana UI artworks, 10 lazy-loaded bespoke game pages, 10 templates, and full Workbench + Skin Preview wiring across Wave 5 (Games 21–25) and Wave 6 (Games 26–30).

**Architecture:** Each new game is a strict-TS workspace package under `packages/games/<engine-id>/` with `.strict()` Zod `engineParamsSchema`, canonical skin tokens, separated deterministic simulation/controller logic (`src/simulation.ts` or `src/controller.ts`) and Canvas 2D / DOM rendering (`src/renderer.ts` or `src/view.ts`), auto-discovered by Vite (`virtual:h5-player-engines` / `virtual:h5-workbench-engines`) and paired with a lazy-loaded bespoke page under `apps/h5-player/src/pages/<slug>/{meta.ts,index.tsx,<slug>.css}` rendered via `<GamePageHost>` + `<GamePageFrame>` using `assetUrl(...)`, `<UiIcon>`, and `lucide-react`. All commits land atomically directly on `main` per user instruction.

**Tech Stack:** TypeScript 5.8 (strict), React 18, Vite 6 (`import.meta.glob`), Vitest 3, Zod, Canvas 2D (`@h5-games/canvas-kit`), `lucide-react`, Fastify API (`@h5-games/api`), Nano Banana (`image-generator` subagent) + offline Pillow chroma-cutout script (`process_assets.py` in conversation scratch directory).

**Spec:** [docs/superpowers/specs/2026-12-30-game-ui-pages-batch3-design.md](file:///d:/CoolfishAi/h5-games/docs/superpowers/specs/2026-12-30-game-ui-pages-batch3-design.md)

## Global Constraints

- Develop and commit directly on `main` (starting from `f392a3b`); do not create new feature branches.
- `pnpm typecheck`, `pnpm test` (`REQUIRE_DOCKER_DB=1 pnpm test` when Docker PostgreSQL/Redis are online), `pnpm build`, and `pnpm game-cli validate --check-budget --strict-warnings` must exit `0` with `0 errors, 0 warnings` after Wave 5 (23 engines / 25 templates) and after Wave 6 (28 engines / 30 templates).
- Game engines under `packages/games/*` may import only `@h5-games/contract` (and `@h5-games/canvas-kit` for the 5 Canvas 2D games: `pinball-drop`, `fruit-slice`, `basketball-shot`, `archery-target`, `jump-hop`), never `@h5-games/shell`, `@h5-games/host-bridge`, or `@h5-games/api`, and never call `fetch`, `XMLHttpRequest`, or `WebSocket`.
- Canonical skin tokens only (`themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, `bgImage`, plus manifest-declared engine slots); forbidden legacy keys (`primaryColor`, `themeSecondary`, `buttonLabel`, `SLOT_ALIASES`) must never appear in `packages/games/*`, `packages/shell/src`, or `apps/h5-player/src`.
- Every engine under `packages/games/*` must be wired in `apps/h5-player/package.json`; zero manual `switch (engineId)` branches in `apps/h5-player`.
- C-end `index.html` initial JS gzip must stay strictly under `150 KB` and must never bundle `ActivityGallery`, `SkinPreviewDrawer`, or `RedeemVerifyDesk`.
- `templates/*.json` is the single source of truth for seeded activities; every `/assets/...` URL referenced in templates must exist on disk under `apps/h5-player/public/assets/` with zero `data:image/svg+xml` placeholders.
- Never hardcode `/assets/...` URLs inside `packages/games/*`; read all image URLs from `skin` / `activity.prizes` and degrade gracefully on image load error. In `apps/h5-player/src/pages/**`, wrap default fallback asset paths with `assetUrl(...)`.
- All 10 bespoke pages use `<UiIcon>` + `lucide-react` (`ChevronLeft`), avoid heavy CSS `backdrop-filter: blur(...)`, and expose all `verify-h5-games` DOM anchors: `activity-shell`, `data-shell-state`, `data-activity-id`, `data-engine-id`, `quota-pill`, `quota-remaining` (`X/Y`), `mute-btn`, `kit-trigger`, `stage-host`, `my-prizes-btn`, `leaderboard-btn`, plus `lottery-draw-btn` (lottery) or `score-start-btn` (score).
- Score engines must clamp scores to `[0, 2000]` (`MAX_PLAUSIBLE_SCORE = 2000`) and never emit a positive-score `finish` event with `durationMs < 1500` (`MIN_SCORING_DURATION_MS = 1500`).
- Canvas 2D engines must use local `drawRoundedRectPath` (never `ctx.roundRect`), `win?.devicePixelRatio ?? 1`, monotonic `skinLoadSeq` async image guards, and transparent stage mode when `bgImage` is non-empty.
- Do not add external npm packages to `pnpm-lock.yaml`; only workspace links for the 10 new `@h5-games/game-*` packages are added via `pnpm install --offline`.
- Throttle Nano Banana `image-generator` calls to at most 2 concurrent calls per wave batch.

## Review Focus

1. **Canvas 2D `pinball-drop` deterministic target-slot convergence & legacy WebView safety:** Every valid `prizeId` and `"miss"` outcome must compute a peg-to-peg parabolic trajectory landing inside the exact target pocket, never call `ctx.roundRect`, and ignore rapid taps while `requesting`, `animating`, or paused (pinned in Task 2).
2. **Canvas 2D action/sports pause guards, `skinLoadSeq` race protection, `bgImage` transparency & anti-cheat ceiling (`fruit-slice`, `basketball-shot`, `archery-target`, `jump-hop`):** All 4 Canvas score engines must reject pointer/keyboard triggers while paused/inactive, discard stale async `AssetLoader` results on rapid skin patches, draw edge-to-edge fallback gradients when `bgImage === ""`, and clamp scores to `[0, 2000]` with zero sub-1.5s premature finishes (pinned in Tasks 4, 5, 6, 9).
3. **`sliding-puzzle` mathematical solvability & `link-match` ≤2-turn BFS deadlock immunity:** `sliding-puzzle` shuffles must be generated strictly by valid reverse moves (never already solved, always solvable); `link-match` `findLinkPath` must route through the padded outer border (`8×8`), reject >2-turn paths, and deterministically reshuffle deadlocked boards (pinned in Tasks 11 & 12).
4. **Wave 6 `tile1Image`–`tileNImage` subpath & broken-image resilience (`memory-match`, `link-match`, `spot-odd`):** Views must read tile URLs exclusively from `skin` slots (zero hardcoded `/assets/...` inside `packages/games/*`), hide failed `<img>` nodes cleanly with fallback badges, and remove all listeners/timers in `destroy()` (pinned in Tasks 10, 12, 13).
5. **DOM score hidden-stage a11y, editable-target `keydown` guards, zero heavy blur, and valid `SkinPreviewDrawer` presets:** All 4 new DOM score pages (`memory-match`, `sliding-puzzle`, `link-match`, `spot-odd`) must apply `visibility: hidden` + `aria-hidden={isReady}` behind ready covers; all 10 new engines must have 3 valid presets in `SkinPreviewDrawer.tsx` and 30 auto-discovered pages in `page-registry.test.ts` (pinned in Tasks 7, 10–14).

---

## File Structure Overview

- **Wave 5 Nano Banana Assets (17 files):**
  - `apps/h5-player/public/assets/nano-banana/{pinball-drop,ring-toss,fruit-slice,basketball-shot,archery-target}-stage-bg.jpg`
  - `apps/h5-player/public/assets/saas/cover-{pinball-drop,ring-toss,fruit-slice,basketball-shot,archery-target}.jpg`
  - `apps/h5-player/public/assets/nano-banana/{prop-pinball-orb,prop-toss-ring,sprite-fruit-watermelon,sprite-fruit-pineapple,sprite-fruit-bomb,prop-basketball,prop-archery-arrow}.png`
- **Wave 5 Engines, Templates & Pages (Games 21–25):**
  - `packages/games/{pinball-drop,fruit-slice,basketball-shot,archery-target}/{package.json,tsconfig.json,src/{manifest,simulation,renderer,index}.ts,test/<id>.test.ts}`
  - `packages/games/ring-toss/{package.json,tsconfig.json,src/{manifest,controller,view,index}.ts,test/ring-toss.test.ts}`
  - `templates/act-{pinball-drop,ring-toss,fruit-slice,basketball-shot,archery-target}.json`
  - `apps/h5-player/src/pages/{pinball-drop,ring-toss,fruit-slice,basketball-shot,archery-target}/{meta.ts,index.tsx,<slug>.css}`
- **Wave 6 Nano Banana Assets (14 files):**
  - `apps/h5-player/public/assets/nano-banana/{jump-hop,memory-match,sliding-puzzle,link-match,spot-odd}-stage-bg.jpg`
  - `apps/h5-player/public/assets/saas/cover-{jump-hop,memory-match,sliding-puzzle,link-match,spot-odd}.jpg`
  - `apps/h5-player/public/assets/nano-banana/{sprite-jump-mascot.png,memory-card-back.jpg,puzzle-festival-art.jpg,tile-m3-6.jpg}`
- **Wave 6 Engines, Templates & Pages (Games 26–30):**
  - `packages/games/jump-hop/{package.json,tsconfig.json,src/{manifest,simulation,renderer,index}.ts,test/jump-hop.test.ts}`
  - `packages/games/{memory-match,sliding-puzzle,link-match,spot-odd}/{package.json,tsconfig.json,src/{manifest,controller,view,index}.ts,test/<id>.test.ts}`
  - `templates/act-{jump-hop,memory-match,sliding-puzzle,link-match,spot-odd}.json`
  - `apps/h5-player/src/pages/{jump-hop,memory-match,sliding-puzzle,link-match,spot-odd}/{meta.ts,index.tsx,<slug>.css}`
- **Workbench, Wiring & Tests (Updated in Tasks 7 & 14):**
  - Modify: `apps/h5-player/package.json`, `pnpm-lock.yaml`, `apps/h5-player/src/saas-assets.ts`, `apps/h5-player/src/components/{ActivityGallery.tsx,SkinPreviewDrawer.tsx,MarketingHome.tsx}`
  - Modify: `apps/api/test/api.test.ts`, `apps/h5-player/test/{page-registry.test.ts,review-fixes.test.ts}`

---

## WAVE 5 — Games 21–25 (`pinball-drop`, `ring-toss`, `fruit-slice`, `basketball-shot`, `archery-target`)

### Task 1: Wave 5 Nano Banana Artwork Kit (17 Assets)

**Files:**
- Create: `apps/h5-player/public/assets/nano-banana/{pinball-drop,ring-toss,fruit-slice,basketball-shot,archery-target}-stage-bg.jpg`
- Create: `apps/h5-player/public/assets/saas/cover-{pinball-drop,ring-toss,fruit-slice,basketball-shot,archery-target}.jpg`
- Create: `apps/h5-player/public/assets/nano-banana/{prop-pinball-orb,prop-toss-ring,sprite-fruit-watermelon,sprite-fruit-pineapple,sprite-fruit-bomb,prop-basketball,prop-archery-arrow}.png`

**Interfaces:**
- Produces 17 verified static image files referenced by Wave 5 templates, pages, and `saas-assets.ts`:
  - Stage BGs: `540×960` progressive JPEG (`45–110 KB`)
  - Workbench covers: `420×560` progressive JPEG (`30–65 KB`)
  - Sprites/props: `256×256` RGBA PNG with `corner_alphas=[0,0,0,0]`

- [ ] **Step 1: Generate 5 Wave 5 stage backgrounds via `image-generator` (≤ 2 concurrent calls)**

Generate crisp text-free 9:16 mobile backgrounds with clean center play space:
- `pinball-drop-stage-bg.jpg`: electric purple-indigo neon arcade pinball parlor, warm gold starlight bokeh, dark clear center cabinet frame, no text.
- `ring-toss-stage-bg.jpg`: Chinese festive night fair lantern carnival stall, crimson-gold silk eaves and hanging lanterns around borders, clean warm dusk center, no text.
- `fruit-slice-stage-bg.jpg`: tropical sunlit summer bamboo juice bar wooden backdrop, leafy lime & citrus garnish along edges, clean warm honey-wood center, no text.
- `basketball-shot-stage-bg.jpg`: vibrant sunset neon urban streetball court, twilight magenta-orange skyline and subtle stadium floodlights, clear center court sky, no text.
- `archery-target-stage-bg.jpg`: sunlit emerald forest archery meadow with warm wooden pavilion banners along edges, clean soft sky-meadow center, no text.

- [ ] **Step 2: Generate 5 Wave 5 Workbench covers via `image-generator` (≤ 2 concurrent calls)**

Generate vibrant 3:4 glossy 3D marketing cover posters (no text, no watermark):
- `cover-pinball-drop.jpg`, `cover-ring-toss.jpg`, `cover-fruit-slice.jpg`, `cover-basketball-shot.jpg`, `cover-archery-target.jpg`.

- [ ] **Step 3: Generate 7 Wave 5 interactive sprites/props on solid chroma green `#00FF00` background via `image-generator` (≤ 2 concurrent calls)**

- `prop-pinball-orb.png` (glossy metallic ruby-gold arcade pinball sphere)
- `prop-toss-ring.png` (glossy coral-gold festival toss hoop ring angled in 3D perspective)
- `sprite-fruit-watermelon.png` (juicy 3D cartoon crimson watermelon wedge)
- `sprite-fruit-pineapple.png` (golden crowned 3D cartoon sweet pineapple)
- `sprite-fruit-bomb.png` (3D cartoon glossy iron bomb with glowing spark fuse)
- `prop-basketball.png` (glossy 3D orange-gold streetball basketball)
- `prop-archery-arrow.png` (crisp vertical 3D feathered golden-tip archery arrow pointing straight up)

- [ ] **Step 4: Post-process all 17 assets via scratch `process_assets.py` and visually inspect every file via `read_file`**

Run `python "<scratch>/process_assets.py" ...` to resize/compress the 10 JPEGs and chroma-cutout the 7 RGBA PNGs (`corner_alphas=[0,0,0,0]`). Visually inspect all 17 final files via `read_file` to confirm zero text artifacts, clean edges, and proper framing.

- [ ] **Step 5: Commit**

```bash
git add apps/h5-player/public/assets/nano-banana apps/h5-player/public/assets/saas
git commit -m "feat(assets): add Wave 5 Nano Banana backgrounds, covers, and sprites"
```

---

### Task 2: `pinball-drop` Engine, Template, Tests & Bespoke Page (Game 21)

**Files:**
- Create: `packages/games/pinball-drop/package.json`
- Create: `packages/games/pinball-drop/tsconfig.json`
- Create: `packages/games/pinball-drop/src/manifest.ts`
- Create: `packages/games/pinball-drop/src/simulation.ts`
- Create: `packages/games/pinball-drop/src/renderer.ts`
- Create: `packages/games/pinball-drop/src/index.ts`
- Test: `packages/games/pinball-drop/test/pinball-drop.test.ts`
- Create: `templates/act-pinball-drop.json`
- Create: `apps/h5-player/src/pages/pinball-drop/{meta.ts,index.tsx,pinball-drop.css}`

**Interfaces:**
- Produces `@h5-games/game-pinball-drop`:
  - `pinballDropManifest: GameEngineManifest` (`id: "pinball-drop"`, `mode: "lottery"`, `renderer: "canvas2d"`, `engineParamsSchema: z.object({ dropDurationMs: z.number().int().min(1200).max(4500), pegRows: z.number().int().min(5).max(8) }).strict()`, `skinSlots`: 4 canonical colors + `bgImage` + `centerButtonText`, `ballImage`, `pegColor`)
  - `createPinballDropSimulation(input: PinballDropSimConfig): PinballDropSimulation` — pure trajectory planner & step engine exposing `requestLaunch()`, `beginDrop(prizeId, outcome)`, `step(dtMs)`, `setPaused(paused)`, `reset()`, `getSnapshot()`
  - `createGameModule(): GameModule`
- Produces lazy page `pinball-drop` (`pageMeta.activityIds = ["act-pinball-drop"]`, `engineIds = ["pinball-drop"]`).

- [ ] **Step 1: Write failing unit tests in `packages/games/pinball-drop/test/pinball-drop.test.ts`**

Test assertions:
- `pinballDropManifest.engineParamsSchema` accepts `{ dropDurationMs: 2200, pegRows: 6 }` and rejects unknown keys or out-of-range `pegRows`.
- `requestLaunch()` transitions `idle -> requesting` and ignores duplicate taps while `requesting`, `animating`, or `paused` (Review Focus #1).
- `beginDrop(prizeId, "win")` builds a multi-bounce trajectory (`waypoints.length >= pegRows + 2`) whose final `x` lands strictly inside the target prize pocket bounds after `dropDurationMs`, emitting `reveal_complete` with exact `prizeId`; `outcome: "miss"` lands inside a `miss` pocket (Review Focus #1).
- Direct re-launch from `revealed` transitions cleanly back to `requesting`.
- `reset()` cancels active drop and returns to `idle`; renderer source contains zero `ctx.roundRect(` calls.

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-pinball-drop test` (after writing `package.json` + `tsconfig.json` + test file, before `src/`).
Expected: FAIL (missing modules).

- [ ] **Step 3: Implement `manifest.ts`, `simulation.ts`, `renderer.ts`, `index.ts` in `packages/games/pinball-drop/src/`**

- `simulation.ts`: Builds staggered peg coordinates inside logical `750×1000` arcade cabinet (`x: 95..655`, `y: 230..735`) and bottom pockets (`y: 785..900`) mapped 1:1 to `activity.prizes`. On `beginDrop`, traces a deterministic zigzag peg-bounce path from launcher `(375, 130)` down through every peg row into the exact target pocket center, tracking lit peg flash timers and spark bursts.
- `renderer.ts`: Uses `drawRoundedRectPath` (no `ctx.roundRect`), transparent backdrop when `skin.bgImage` is non-empty, fallback gradient when empty, glowing neon cabinet rails, peg flash rings, ball sprite (with glossy vector sphere fallback), prize pocket labels, and bottom launch button / plunger visual.
- `index.ts`: Wires `ViewportScaler`, `FixedTimestepLoop`, `AssetLoader` with monotonic `skinLoadSeq`, `AudioController` (`setMuted` wired to bounce & win chimes), pointer & `Space` launch (guarded against editable targets and paused state), and `destroy()` cleanup.

- [ ] **Step 4: Create `templates/act-pinball-drop.json` and bespoke page `apps/h5-player/src/pages/pinball-drop/{meta.ts,index.tsx,pinball-drop.css}`**

- Template uses 6 prizes (4 win + 2 miss) with existing `/assets/nano-banana/prize-*.jpg` icons, `bgImage: "/assets/nano-banana/pinball-drop-stage-bg.jpg"`, `ballImage: "/assets/nano-banana/prop-pinball-orb.png"`.
- Page follows `wheel/index.tsx` lottery anchor contract (`activity-shell`, `quota-pill`, `quota-remaining`, `lottery-draw-btn`, `mute-btn`, `kit-trigger`, `my-prizes-btn`, `leaderboard-btn`, `stage-host`), uses `assetUrl(...)`, `<UiIcon>`, `<ChevronLeft>`, and zero `backdrop-filter: blur`.

- [ ] **Step 5: Run tests & typecheck, then commit**

Run: `pnpm --filter @h5-games/game-pinball-drop test` ; `pnpm --filter @h5-games/game-pinball-drop typecheck`
Expected: PASS.
```bash
git add packages/games/pinball-drop templates/act-pinball-drop.json apps/h5-player/src/pages/pinball-drop
git commit -m "feat(pinball-drop): add Canvas2D Plinko lottery engine, template, tests, and bespoke page"
```

---

### Task 3: `ring-toss` Engine, Template, Tests & Bespoke Page (Game 22)

**Files:**
- Create: `packages/games/ring-toss/{package.json,tsconfig.json,src/{manifest,controller,view,index}.ts,test/ring-toss.test.ts}`
- Create: `templates/act-ring-toss.json`
- Create: `apps/h5-player/src/pages/ring-toss/{meta.ts,index.tsx,ring-toss.css}`

**Interfaces:**
- Produces `@h5-games/game-ring-toss`:
  - `ringTossManifest` (`id: "ring-toss"`, `mode: "lottery"`, `renderer: "dom"`, `engineParamsSchema: z.object({ tossDurationMs: z.number().int().min(700).max(3000) }).strict()`, `skinSlots`: 4 canonical colors + `bgImage`, `centerButtonText`, `ringImage`, `boothAccent`)
  - `createRingTossController(input): RingTossController` (`requestToss()`, `reveal(prizeId, outcome)`, `setPaused(paused)`, `reset()`, `getSnapshot()`, `destroy()`)
  - `createGameModule(): GameModule`
- Produces lazy page `ring-toss`.

- [ ] **Step 1: Write failing unit tests in `packages/games/ring-toss/test/ring-toss.test.ts`**

Test assertions:
- Manifest schema validates `{ tossDurationMs: 1300 }` and rejects unknown keys or `< 700`.
- `requestToss()` transitions `idle -> requesting`, blocks duplicate clicks while `requesting`/`animating`/`paused`, and supports direct re-toss from `revealed`.
- `reveal(prizeId, "win")` selects exact prize pedestal index and emits `reveal_complete` after `tossDurationMs`; `outcome: "miss"` targets miss pedestal / bounce-off feedback and still emits `reveal_complete`.
- `reset()` clears scheduled reveal timer cleanly.

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-ring-toss test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts`**

- `view.ts`: Renders perspective 2-row carnival stall with prize pedestals (each thumbnail `<img>` with `error` fallback badge + cleaned up on `destroy()`), foreground glowing ring (`ringImage` PNG with crisp CSS hoop fallback), parabolic CSS throw keyframes landing squarely around the target pedestal on `win` or playfully bouncing off on `miss`, and transparent outer wrapper when `bgImage` is non-empty.

- [ ] **Step 4: Create `templates/act-ring-toss.json` and bespoke page `apps/h5-player/src/pages/ring-toss/{meta.ts,index.tsx,ring-toss.css}`**

- Template uses 6 prizes (4 win + 2 miss), `bgImage: "/assets/nano-banana/ring-toss-stage-bg.jpg"`, `ringImage: "/assets/nano-banana/prop-toss-ring.png"`.
- Bespoke night-fair carnival page with all lottery DOM anchors, `assetUrl(...)`, `<UiIcon>`, `<ChevronLeft>`, zero heavy blur.

- [ ] **Step 5: Run tests & typecheck, then commit**

Run: `pnpm --filter @h5-games/game-ring-toss test` ; `pnpm --filter @h5-games/game-ring-toss typecheck`
Expected: PASS.
```bash
git add packages/games/ring-toss templates/act-ring-toss.json apps/h5-player/src/pages/ring-toss
git commit -m "feat(ring-toss): add carnival ring-toss lottery engine, template, tests, and bespoke page"
```

---

### Task 4: `fruit-slice` Engine, Template, Tests & Bespoke Page (Game 23)

**Files:**
- Create: `packages/games/fruit-slice/{package.json,tsconfig.json,src/{manifest,simulation,renderer,index}.ts,test/fruit-slice.test.ts}`
- Create: `templates/act-fruit-slice.json`
- Create: `apps/h5-player/src/pages/fruit-slice/{meta.ts,index.tsx,fruit-slice.css}`

**Interfaces:**
- Produces `@h5-games/game-fruit-slice`:
  - `fruitSliceManifest` (`id: "fruit-slice"`, `mode: "score"`, `renderer: "canvas2d"`, `engineParamsSchema: z.object({ fruitPoints: z.number().int().min(5).max(30), bonusPoints: z.number().int().min(15).max(50), bombPenalty: z.number().int().min(5).max(35), spawnIntervalMs: z.number().int().min(350).max(1200) }).strict()`, `skinSlots`: 4 canonical colors + `bgImage`, `fruitImage`, `bonusFruitImage`, `bombImage`, `bladeColor`)
  - `createFruitSliceSimulation(input): FruitSliceSimulation` (`start()`, `pause()`, `resume()`, `step(dtMs)`, `sliceSegment(x1, y1, x2, y2)`, `quickSlash()`, `reset()`, `getSnapshot()`)
  - `createGameModule(): GameModule`
- Produces lazy page `fruit-slice`.

- [ ] **Step 1: Write failing unit tests in `packages/games/fruit-slice/test/fruit-slice.test.ts`**

Test assertions:
- Manifest schema validates defaults (`10, 25, 20, 650`) and rejects out-of-range/unknown fields.
- Line-segment vs circle intersection (`sliceSegment`) slices active watermelon (`+fruitPoints`), golden pineapple (`+bonusPoints`), awards `+5` multi-slice combo when ≥2 fruits sliced in one swipe, and deducts `-bombPenalty` (floored at `0`, resetting combo) without finishing prematurely (`< 1500 ms`) on bomb hit (Review Focus #2).
- `sliceSegment` / `quickSlash` ignored when paused/idle/finished; total score strictly clamped to `<= 2000` (Review Focus #2).
- Countdown reaches `0` and emits `finish` with real `durationMs >= 1500` and metrics `{ slicedCount, bonusCount, bombHits, maxCombo }`.

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-fruit-slice test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `simulation.ts`, `renderer.ts`, `index.ts`**

- `simulation.ts`: Deterministic parabolic toss physics (`vy0`, gravity), split-half flying pieces, juice splash particles, glowing blade trail segments with fade-out, and `quickSlash()` horizontal center sweep (`Space` fallback).
- `renderer.ts`: Uses `drawRoundedRectPath`, draws transparent canvas when `bgImage` is non-empty, sprite images with juicy vector fruit/bomb fallbacks, tapered luminous blade glow, split halves, and floating `+10 / +25 / -20` popups.
- `index.ts`: Wires `ViewportScaler`, `FixedTimestepLoop`, `AssetLoader` (`skinLoadSeq` race guard), `AudioController`, pointer drag tracking with `window` `pointerup`/`pointercancel` cleanup, guarded `Space` keydown, and full `destroy()`.

- [ ] **Step 4: Create `templates/act-fruit-slice.json` and bespoke page `apps/h5-player/src/pages/fruit-slice/{meta.ts,index.tsx,fruit-slice.css}`**

- Template sets `gameDurationSec: 25`, `minScoreToDraw: 50`, `bgImage: "/assets/nano-banana/fruit-slice-stage-bg.jpg"`, sprite URLs.
- Canvas score page matching `claw-crane/index.tsx` translucent cover + live HUD pattern with all required anchors, `assetUrl(...)`, `<UiIcon>`, `<ChevronLeft>`, zero heavy blur.

- [ ] **Step 5: Run tests & typecheck, then commit**

Run: `pnpm --filter @h5-games/game-fruit-slice test` ; `pnpm --filter @h5-games/game-fruit-slice typecheck`
Expected: PASS.
```bash
git add packages/games/fruit-slice templates/act-fruit-slice.json apps/h5-player/src/pages/fruit-slice
git commit -m "feat(fruit-slice): add Canvas2D fruit-slicing score engine, template, tests, and bespoke page"
```

---

### Task 5: `basketball-shot` Engine, Template, Tests & Bespoke Page (Game 24)

**Files:**
- Create: `packages/games/basketball-shot/{package.json,tsconfig.json,src/{manifest,simulation,renderer,index}.ts,test/basketball-shot.test.ts}`
- Create: `templates/act-basketball-shot.json`
- Create: `apps/h5-player/src/pages/basketball-shot/{meta.ts,index.tsx,basketball-shot.css}`

**Interfaces:**
- Produces `@h5-games/game-basketball-shot`:
  - `basketballShotManifest` (`id: "basketball-shot"`, `mode: "score"`, `renderer: "canvas2d"`, `engineParamsSchema: z.object({ swishPoints: z.number().int().min(10).max(40), bankPoints: z.number().int().min(5).max(30), hoopMoveSpeed: z.number().int().min(40).max(240) }).strict()`, `skinSlots`: 4 canonical colors + `bgImage`, `ballImage`, `hoopAccent`)
  - `createBasketballShotSimulation(input): BasketballShotSimulation` (`start()`, `pause()`, `resume()`, `step(dtMs)`, `shoot(aimDx, power)`, `quickShoot()`, `reset()`, `getSnapshot()`)
  - `createGameModule(): GameModule`
- Produces lazy page `basketball-shot`.

- [ ] **Step 1: Write failing unit tests in `packages/games/basketball-shot/test/basketball-shot.test.ts`**

Test assertions:
- Manifest validates `{ swishPoints: 20, bankPoints: 15, hoopMoveSpeed: 110 }` and rejects unknown/invalid fields.
- Centered shot scores `swishPoints` (`+20`), off-center rim/backboard shot scores `bankPoints` (`+15`), 3+ streak adds `+5` bonus, wild miss resets combo without ending game; hoop begins swaying smoothly once `combo >= 3`.
- Ignores shots while paused/idle/in-flight; clamps total score `<= 2000`; emits `finish` when timer expires (Review Focus #2).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-basketball-shot test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `simulation.ts`, `renderer.ts`, `index.ts`**

- `simulation.ts`: Perspective basketball flight (`scale 1.0 -> 0.56`), net-swish ripple timer, fast `220ms` reload after basket/miss, smooth horizontal hoop motion once streak >= 3.
- `renderer.ts`: Backboard with glowing frame, animated net strings, rim front/back layering (ball passes behind front rim on swish!), rotating basketball sprite (`prop-basketball.png` + vector basketball fallback), aim arrow guide on drag, `drawRoundedRectPath` only.
- `index.ts`: Upward flick pointer gesture (`dy <= -28px` maps horizontal delta to `aimDx`), tap/`Space` quick-shoot, `window` `pointerup`/`pointercancel` cleanup, `skinLoadSeq` race guard, `AudioController` swish/rim sounds, `destroy()` cleanup.

- [ ] **Step 4: Create `templates/act-basketball-shot.json` and bespoke page `apps/h5-player/src/pages/basketball-shot/{meta.ts,index.tsx,basketball-shot.css}`**

- Template sets `gameDurationSec: 25`, `minScoreToDraw: 60`, `bgImage: "/assets/nano-banana/basketball-shot-stage-bg.jpg"`, `ballImage: "/assets/nano-banana/prop-basketball.png"`.
- Canvas score page with translucent cover + live HUD + all required anchors.

- [ ] **Step 5: Run tests & typecheck, then commit**

Run: `pnpm --filter @h5-games/game-basketball-shot test` ; `pnpm --filter @h5-games/game-basketball-shot typecheck`
Expected: PASS.
```bash
git add packages/games/basketball-shot templates/act-basketball-shot.json apps/h5-player/src/pages/basketball-shot
git commit -m "feat(basketball-shot): add Canvas2D streetball score engine, template, tests, and bespoke page"
```

---

### Task 6: `archery-target` Engine, Template, Tests & Bespoke Page (Game 25)

**Files:**
- Create: `packages/games/archery-target/{package.json,tsconfig.json,src/{manifest,simulation,renderer,index}.ts,test/archery-target.test.ts}`
- Create: `templates/act-archery-target.json`
- Create: `apps/h5-player/src/pages/archery-target/{meta.ts,index.tsx,archery-target.css}`

**Interfaces:**
- Produces `@h5-games/game-archery-target`:
  - `archeryTargetManifest` (`id: "archery-target"`, `mode: "score"`, `renderer: "canvas2d"`, `engineParamsSchema: z.object({ bullseyePoints: z.number().int().min(15).max(50), innerPoints: z.number().int().min(10).max(30), outerPoints: z.number().int().min(5).max(20), targetSpeed: z.number().int().min(80).max(360) }).strict()`, `skinSlots`: 4 canonical colors + `bgImage`, `arrowImage`, `targetRingColor`)
  - `createArcheryTargetSimulation(input): ArcheryTargetSimulation` (`start()`, `pause()`, `resume()`, `step(dtMs)`, `fireArrow()`, `reset()`, `getSnapshot()`)
  - `createGameModule(): GameModule`
- Produces lazy page `archery-target`.

- [ ] **Step 1: Write failing unit tests in `packages/games/archery-target/test/archery-target.test.ts`**

Test assertions:
- Manifest validates `{ bullseyePoints: 30, innerPoints: 20, outerPoints: 10, targetSpeed: 180 }`.
- Firing when target center aligns with bow sight hits 10-ring bullseye (`+bullseyePoints`), offset hits inner (`+innerPoints`) or outer (`+outerPoints`), far miss awards `0` and resets combo; consecutive bullseyes grant `+5` streak bonus.
- Ignores fires while paused/idle/arrow in flight; clamps score `<= 2000`; emits `finish` at countdown end (Review Focus #2).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-archery-target test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `simulation.ts`, `renderer.ts`, `index.ts`**

- `simulation.ts`: Smoothly oscillating target (`targetSpeed` with subtle streak speed ramp), swift upward arrow flight (`~160ms`), ring-distance evaluation at impact moment, brief sticking quiver animation, and fast nock reload (`~180ms`).
- `renderer.ts`: Crisp concentric 5-ring archery target (gold bullseye, crimson inner, sky outer), vertical sightline reticle, bow limb curve at bottom, arrow sprite (`prop-archery-arrow.png` + vector feathered arrow fallback), ring callout banner (`10环红心!`), `drawRoundedRectPath` only.
- `index.ts`: Tap/click canvas or `Space` to loose arrow, guarded against paused/editable targets, `skinLoadSeq` race guard, `AudioController` bow twang + bullseye chime, `destroy()` cleanup.

- [ ] **Step 4: Create `templates/act-archery-target.json` and bespoke page `apps/h5-player/src/pages/archery-target/{meta.ts,index.tsx,archery-target.css}`**

- Template sets `gameDurationSec: 25`, `minScoreToDraw: 60`, `bgImage: "/assets/nano-banana/archery-target-stage-bg.jpg"`, `arrowImage: "/assets/nano-banana/prop-archery-arrow.png"`.
- Canvas score page with translucent cover + live HUD + all required anchors.

- [ ] **Step 5: Run tests & typecheck, then commit**

Run: `pnpm --filter @h5-games/game-archery-target test` ; `pnpm --filter @h5-games/game-archery-target typecheck`
Expected: PASS.
```bash
git add packages/games/archery-target templates/act-archery-target.json apps/h5-player/src/pages/archery-target
git commit -m "feat(archery-target): add Canvas2D moving-target archery engine, template, tests, and bespoke page"
```

---

### Task 7: Wave 5 Wiring (25 Games / 23 Engines), Workbench, Skin Presets, Tests & Live Browser Proof

**Files:**
- Modify: `apps/h5-player/package.json`
- Modify: `pnpm-lock.yaml` (via `pnpm install --offline`)
- Modify: `apps/h5-player/src/saas-assets.ts`
- Modify: `apps/h5-player/src/components/ActivityGallery.tsx`
- Modify: `apps/h5-player/src/components/SkinPreviewDrawer.tsx`
- Modify: `apps/h5-player/src/components/MarketingHome.tsx`
- Modify: `apps/api/test/api.test.ts`
- Modify: `apps/h5-player/test/page-registry.test.ts`
- Modify: `apps/h5-player/test/review-fixes.test.ts`

**Interfaces:**
- Wires all 5 Wave 5 engines (`@h5-games/game-{pinball-drop,ring-toss,fruit-slice,basketball-shot,archery-target}`) into `apps/h5-player`, updates Workbench gallery (25 playable games, 23 engine filters with `lucide-react` icons, `"AR活动"` populated by `act-fruit-slice`), adds 15 new valid presets in `SkinPreviewDrawer.tsx`, updates `MarketingHome` fallback engine count to `23`, and verifies live browser rendering across all 5 new pages + skin hot-reload.

- [ ] **Step 1: Add Wave 5 workspace deps to `apps/h5-player/package.json` and run `pnpm install --offline`**

- [ ] **Step 2: Update `saas-assets.ts`, `ActivityGallery.tsx`, `SkinPreviewDrawer.tsx`, `MarketingHome.tsx`**

- Register `act-pinball-drop`, `act-ring-toss`, `act-fruit-slice`, `act-basketball-shot`, `act-archery-target` in `VISUAL_BY_ACTIVITY_ID` and `VISUAL_BY_ENGINE_ID`.
- Add 5 new `ENGINE_FILTERS` entries (`lucide-react` icons) and hot keywords (`弹珠台`, `套圈圈`, `切水果`, `灌篮`, `射箭`) in `ActivityGallery.tsx`.
- Add 3 dedicated valid presets per Wave 5 engine (15 presets total) in `SkinPreviewDrawer.tsx` using only declared manifest keys & valid `#RRGGBB` hex colors.
- Update fallback engine count in `MarketingHome.tsx` from `18` to `23`.

- [ ] **Step 3: Update tests (`apps/api/test/api.test.ts`, `page-registry.test.ts`, `review-fixes.test.ts`) for 25 games / 23 engines**

- Update sorted 25 activity IDs in `apps/api/test/api.test.ts`.
- Update `REGISTERED_GAME_PAGES` length to `25` and check all 25 activity->page mappings in `page-registry.test.ts`.
- Add the 5 Wave 5 manifests to `SkinPreviewDrawer` preset validation and expect `"23 大自研互动游戏引擎"` in `review-fixes.test.ts`.

- [ ] **Step 4: Run full Wave 5 monorepo verification gate**

Run (PowerShell):
```powershell
pnpm typecheck; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm game-cli validate --check-budget --strict-warnings
```
Expected: PASS (`engines: 23, templates: 25, errors: 0, warnings: 0`, C-end JS gzip `< 150 KB`).

- [ ] **Step 5: Run Wave 5 live browser verification (`verify-h5-games` `wave5-proof`) and visually inspect every screenshot via `read_file`**

Create scratch driver `run_verify_wave5.mjs` to start isolated API (`--driver memory --auth-mode signed`) + preview, capture mobile screenshots of all 5 Wave 5 pages (ready + playing/drawn), desktop 25-game Workbench gallery, and `pinball-drop` / `fruit-slice` live skin hot-reload (`browser errors = 0`), then visually inspect every PNG via `read_file`. Fix any layout or visual defect before committing.

- [ ] **Step 6: Commit**

```bash
git add apps/h5-player/package.json pnpm-lock.yaml apps/h5-player/src/saas-assets.ts apps/h5-player/src/components apps/api/test/api.test.ts apps/h5-player/test
git commit -m "feat(workbench): wire Wave 5 games into 25-game gallery, skin presets, and tests"
```

---

## WAVE 6 — Games 26–30 (`jump-hop`, `memory-match`, `sliding-puzzle`, `link-match`, `spot-odd`)

### Task 8: Wave 6 Nano Banana Artwork Kit (14 Assets)

**Files:**
- Create: `apps/h5-player/public/assets/nano-banana/{jump-hop,memory-match,sliding-puzzle,link-match,spot-odd}-stage-bg.jpg`
- Create: `apps/h5-player/public/assets/saas/cover-{jump-hop,memory-match,sliding-puzzle,link-match,spot-odd}.jpg`
- Create: `apps/h5-player/public/assets/nano-banana/{sprite-jump-mascot.png,memory-card-back.jpg,puzzle-festival-art.jpg,tile-m3-6.jpg}`

**Interfaces:**
- Produces 14 verified static assets referenced by Wave 6 templates, pages, and `saas-assets.ts`:
  - 5 stage BGs (`540×960` progressive JPEG)
  - 5 Workbench covers (`420×560` progressive JPEG)
  - `sprite-jump-mascot.png` (`256×256` RGBA PNG, `corner_alphas=[0,0,0,0]`)
  - `memory-card-back.jpg` (`256×320` progressive JPEG)
  - `puzzle-festival-art.jpg` (`600×600` square progressive JPEG with high visual contrast across all 9 quadrants for 3×3 sliding clarity)
  - `tile-m3-6.jpg` (`160×160` square progressive JPEG — 6th cute 3D candy/pet icon matching `tile-m3-1..5.jpg`)

- [ ] **Step 1: Generate 5 Wave 6 stage backgrounds via `image-generator` (≤ 2 concurrent calls)**

- `jump-hop-stage-bg.jpg`: dreamy pastel sky-blue & sunset cotton-cloud floating island vista, clean open middle sky, no text.
- `memory-match-stage-bg.jpg`: elegant royal teal & vermilion guochao card parlor table backdrop with subtle gold clouds along borders, no text.
- `sliding-puzzle-stage-bg.jpg`: warm cream-amber artisan wooden craft desk backdrop with gentle festive bunting along edges, no text.
- `link-match-stage-bg.jpg`: cheerful pastel mint & peach candy garden backdrop with soft sparkles around edges, no text.
- `spot-odd-stage-bg.jpg`: bright sunny citrus & indigo pop-art challenge arena backdrop with clean center stage, no text.

- [ ] **Step 2: Generate 5 Wave 6 Workbench covers via `image-generator` (≤ 2 concurrent calls)**

- `cover-jump-hop.jpg`, `cover-memory-match.jpg`, `cover-sliding-puzzle.jpg`, `cover-link-match.jpg`, `cover-spot-odd.jpg` (3:4 glossy 3D marketing cover posters, zero text).

- [ ] **Step 3: Generate 4 Wave 6 interactive artworks via `image-generator` (≤ 2 concurrent calls)**

- `sprite-jump-mascot.png` (solid `#00FF00` background — cute chibi 3D lucky cat/koi jumper figurine facing slightly right)
- `memory-card-back.jpg` (ornate indigo-gold guochao symmetrical geometric card back, no text)
- `puzzle-festival-art.jpg` (square 1:1 vibrant Chinese carnival lantern & mascot celebration scene with distinct visual landmarks in every corner/quadrant so 3×3 sliced tiles are super intuitive, no text)
- `tile-m3-6.jpg` (square 1:1 cute glossy 3D cartoon strawberry fox icon matching the style of `tile-m3-1..5.jpg`, clean pastel pink backdrop, no text)

- [ ] **Step 4: Post-process all 14 assets via `process_assets.py` and visually inspect every file via `read_file`**

- [ ] **Step 5: Commit**

```bash
git add apps/h5-player/public/assets/nano-banana apps/h5-player/public/assets/saas
git commit -m "feat(assets): add Wave 6 Nano Banana backgrounds, covers, jumper mascot, puzzle art, and 6th tile"
```

---

### Task 9: `jump-hop` Engine, Template, Tests & Bespoke Page (Game 26)

**Files:**
- Create: `packages/games/jump-hop/{package.json,tsconfig.json,src/{manifest,simulation,renderer,index}.ts,test/jump-hop.test.ts}`
- Create: `templates/act-jump-hop.json`
- Create: `apps/h5-player/src/pages/jump-hop/{meta.ts,index.tsx,jump-hop.css}`

**Interfaces:**
- Produces `@h5-games/game-jump-hop`:
  - `jumpHopManifest` (`id: "jump-hop"`, `mode: "score"`, `renderer: "canvas2d"`, `engineParamsSchema: z.object({ landPoints: z.number().int().min(5).max(30), centerPoints: z.number().int().min(15).max(50), chargeSpeed: z.number().int().min(200).max(700) }).strict()`, `skinSlots`: 4 canonical colors + `bgImage`, `mascotImage`, `platformAccent`)
  - `createJumpHopSimulation(input): JumpHopSimulation` (`start()`, `pause()`, `resume()`, `step(dtMs)`, `beginCharge()`, `releaseJump()`, `reset()`, `getSnapshot()`)
  - `createGameModule(): GameModule`
- Produces lazy page `jump-hop`.

- [ ] **Step 1: Write failing unit tests in `packages/games/jump-hop/test/jump-hop.test.ts`**

Test assertions:
- Manifest validates `{ landPoints: 15, centerPoints: 30, chargeSpeed: 420 }`.
- Charging and releasing with distance landing on next platform scores `landPoints` (`+15`) or `centerPoints` (`+30` + `+5` center streak bonus) and spawns the next isometric platform smoothly.
- Undershoot/overshoot fall deducts `-5` (floored at `0`, resets combo) and respawns mascot safely on current platform without ending the run early (`< 1500 ms`) (Review Focus #2).
- `beginCharge` / `releaseJump` ignored while paused/idle/airborne; score clamped `<= 2000`; emits `finish` when timer expires.

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-jump-hop test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `simulation.ts`, `renderer.ts`, `index.ts`**

- `simulation.ts`: Diagonal isometric platform sequence (alternating left-up / right-up steps), hold-to-charge squish factor (`0..1`), parabolic jump arc, smooth camera pan lerp on landing, splash-respawn timer on fall.
- `renderer.ts`: Isometric 3D pastel gift blocks with top highlight & center target dot, squishing mascot sprite (`sprite-jump-mascot.png` + cute vector mascot fallback), live charge gauge arc under mascot, floating `+30 完美落心!` callouts, `drawRoundedRectPath` only, transparent stage when `bgImage` non-empty.
- `index.ts`: Pointer hold/release (`pointerdown` + `window` `pointerup`/`pointercancel`) and `Space` keydown/keyup (guarded against editable targets and key-repeat), `skinLoadSeq` race guard, `AudioController` charge & land chimes, `destroy()` cleanup.

- [ ] **Step 4: Create `templates/act-jump-hop.json` and bespoke page `apps/h5-player/src/pages/jump-hop/{meta.ts,index.tsx,jump-hop.css}`**

- Template sets `gameDurationSec: 30`, `minScoreToDraw: 45`, `bgImage: "/assets/nano-banana/jump-hop-stage-bg.jpg"`, `mascotImage: "/assets/nano-banana/sprite-jump-mascot.png"`.

- [ ] **Step 5: Run tests & typecheck, then commit**

Run: `pnpm --filter @h5-games/game-jump-hop test` ; `pnpm --filter @h5-games/game-jump-hop typecheck`
Expected: PASS.
```bash
git add packages/games/jump-hop templates/act-jump-hop.json apps/h5-player/src/pages/jump-hop
git commit -m "feat(jump-hop): add Canvas2D charge-jump score engine, template, tests, and bespoke page"
```

---

### Task 10: `memory-match` Engine, Template, Tests & Bespoke Page (Game 27)

**Files:**
- Create: `packages/games/memory-match/{package.json,tsconfig.json,src/{manifest,controller,view,index}.ts,test/memory-match.test.ts}`
- Create: `templates/act-memory-match.json`
- Create: `apps/h5-player/src/pages/memory-match/{meta.ts,index.tsx,memory-match.css}`

**Interfaces:**
- Produces `@h5-games/game-memory-match`:
  - `memoryMatchManifest` (`id: "memory-match"`, `mode: "score"`, `renderer: "dom"`, `engineParamsSchema: z.object({ pairPoints: z.number().int().min(10).max(40), clearBonus: z.number().int().min(20).max(100), peekMs: z.number().int().min(600).max(3000) }).strict()`, `skinSlots`: 4 canonical colors + `bgImage`, `cardBackImage`, `cardAccent`, `tile1Image`..`tile8Image`)
  - `createMemoryMatchController(input): MemoryMatchController` (`start()`, `pause()`, `resume()`, `flipCard(index)`, `reset()`, `getSnapshot()`, `destroy()`)
  - `createGameModule(): GameModule`
- Produces lazy page `memory-match`.

- [ ] **Step 1: Write failing unit tests in `packages/games/memory-match/test/memory-match.test.ts`**

Test assertions:
- Manifest declares `tile1Image`–`tile8Image` (Review Focus #4) and validates `{ pairPoints: 20, clearBonus: 40, peekMs: 1600 }`.
- `start()` opens all 16 cards (8 matched pairs) for `peekMs` then flips face-down; flipping matching indices locks both matched and awards `pairPoints` + streak `+5`; mismatch flips back after `550ms`, and tapping a 3rd card immediately resolves the pending mismatch.
- Clearing all 8 pairs awards `clearBonus` and deals a fresh 16-card board while timer continues; total score clamped `<= 2000`; ignores taps while paused/peeking/finished; source has zero hardcoded `"/assets/"` strings (Review Focus #4).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-memory-match test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts`**

- `view.ts`: 4×4 3D flip card board reading front icons strictly from `skin.tile1Image`–`tile8Image` and back texture from `skin.cardBackImage`, with `error` fallback icons on every `<img>` and full listener cleanup in `destroy()`. Supports keyboard grid navigation (`Arrow` + `Enter`/`Space`, guarded against editable targets).

- [ ] **Step 4: Create `templates/act-memory-match.json` and bespoke page `apps/h5-player/src/pages/memory-match/{meta.ts,index.tsx,memory-match.css}`**

- Template sets `gameDurationSec: 40`, `minScoreToDraw: 60`, `cardBackImage: "/assets/nano-banana/memory-card-back.jpg"`, `tile1Image`–`tile6Image` = `/assets/nano-banana/tile-m3-1..6.jpg`, `tile7Image` = `/assets/nano-banana/prize-giftbox.jpg`, `tile8Image` = `/assets/nano-banana/prize-lucky-charm.jpg`.
- DOM score page applies `.gp-mm-runtime-wrap.gp-mm-runtime-hidden` (`visibility: hidden`) + `aria-hidden={isReady}` while `isReady` is true (Review Focus #5).

- [ ] **Step 5: Run tests & typecheck, then commit**

Run: `pnpm --filter @h5-games/game-memory-match test` ; `pnpm --filter @h5-games/game-memory-match typecheck`
Expected: PASS.
```bash
git add packages/games/memory-match templates/act-memory-match.json apps/h5-player/src/pages/memory-match
git commit -m "feat(memory-match): add 4x4 memory card match score engine, template, tests, and bespoke page"
```

---

### Task 11: `sliding-puzzle` Engine, Template, Tests & Bespoke Page (Game 28)

**Files:**
- Create: `packages/games/sliding-puzzle/{package.json,tsconfig.json,src/{manifest,controller,view,index}.ts,test/sliding-puzzle.test.ts}`
- Create: `templates/act-sliding-puzzle.json`
- Create: `apps/h5-player/src/pages/sliding-puzzle/{meta.ts,index.tsx,sliding-puzzle.css}`

**Interfaces:**
- Produces `@h5-games/game-sliding-puzzle`:
  - `slidingPuzzleManifest` (`id: "sliding-puzzle"`, `mode: "score"`, `renderer: "dom"`, `engineParamsSchema: z.object({ clearPoints: z.number().int().min(40).max(200), shuffleSteps: z.number().int().min(8).max(40) }).strict()`, `skinSlots`: 4 canonical colors + `bgImage`, `puzzleImage`, `boardBg`)
  - Pure exports `isSolvable3x3(tiles: readonly number[]): boolean`, `createShuffledBoard(steps: number, rng?: () => number): number[]`, `createSlidingPuzzleController(input): SlidingPuzzleController` (`start()`, `pause()`, `resume()`, `slideTile(index)`, `slideDirection(dir)`, `setPeek(active)`, `reset()`, `getSnapshot()`, `destroy()`)
  - `createGameModule(): GameModule`
- Produces lazy page `sliding-puzzle`.

- [ ] **Step 1: Write failing unit tests in `packages/games/sliding-puzzle/test/sliding-puzzle.test.ts`**

Test assertions:
- `createShuffledBoard(16)` produces 100% mathematically solvable 3×3 permutations (`isSolvable3x3(board) === true`) across 50 seeds and never starts already solved (Review Focus #3).
- Sliding a tile adjacent to the blank swaps it; non-adjacent tap is a safe no-op; Arrow keys slide in corresponding direction and are ignored while paused or in editable elements.
- First-time home placement awards `+5` progress; solving the full 3×3 board awards `clearPoints` (`+80`), increments `clears`, and deals a fresh solvable board while timer continues; total score clamped `<= 2000`.

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-sliding-puzzle test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts`**

- `view.ts`: 3×3 square grid slicing `skin.puzzleImage` cleanly via `background-size: 300% 300%` + `background-position: (col*50)% (row*50)%` with subtle corner number badge (`1–8`) and graceful numbered color-tile fallback if `puzzleImage` fails to load (probed via offscreen `Image` with error cleanup), plus a toggleable `"原图提示"` overlay peek button.

- [ ] **Step 4: Create `templates/act-sliding-puzzle.json` and bespoke page `apps/h5-player/src/pages/sliding-puzzle/{meta.ts,index.tsx,sliding-puzzle.css}`**

- Template sets `gameDurationSec: 45`, `minScoreToDraw: 40`, `bgImage: "/assets/nano-banana/sliding-puzzle-stage-bg.jpg"`, `puzzleImage: "/assets/nano-banana/puzzle-festival-art.jpg"`.
- DOM score page applies `.gp-sp-runtime-wrap.gp-sp-runtime-hidden` (`visibility: hidden`) + `aria-hidden={isReady}` (Review Focus #5).

- [ ] **Step 5: Run tests & typecheck, then commit**

Run: `pnpm --filter @h5-games/game-sliding-puzzle test` ; `pnpm --filter @h5-games/game-sliding-puzzle typecheck`
Expected: PASS.
```bash
git add packages/games/sliding-puzzle templates/act-sliding-puzzle.json apps/h5-player/src/pages/sliding-puzzle
git commit -m "feat(sliding-puzzle): add 3x3 sliding puzzle score engine, template, tests, and bespoke page"
```

---

### Task 12: `link-match` Engine, Template, Tests & Bespoke Page (Game 29)

**Files:**
- Create: `packages/games/link-match/{package.json,tsconfig.json,src/{manifest,controller,view,index}.ts,test/link-match.test.ts}`
- Create: `templates/act-link-match.json`
- Create: `apps/h5-player/src/pages/link-match/{meta.ts,index.tsx,link-match.css}`

**Interfaces:**
- Produces `@h5-games/game-link-match`:
  - `linkMatchManifest` (`id: "link-match"`, `mode: "score"`, `renderer: "dom"`, `engineParamsSchema: z.object({ matchPoints: z.number().int().min(10).max(40), clearBonus: z.number().int().min(30).max(120) }).strict()`, `skinSlots`: 4 canonical colors + `bgImage`, `boardBg`, `lineColor`, `tile1Image`..`tile6Image`)
  - Pure exports `findLinkPath(grid: readonly (number | null)[][], a: CellPos, b: CellPos): readonly CellPos[] | null`, `hasAnyValidLink(grid): boolean`, `createLinkMatchController(input): LinkMatchController`
  - `createGameModule(): GameModule`
- Produces lazy page `link-match`.

- [ ] **Step 1: Write failing unit tests in `packages/games/link-match/test/link-match.test.ts`**

Test assertions:
- `findLinkPath` connects adjacent tiles (0 turns), 1-turn L-paths, 2-turn U-paths including routing outside the 6×6 board via the padded `8×8` border, and returns `null` for blocked paths requiring ≥3 turns or mismatched tile types (Review Focus #3).
- Deadlocked remaining board automatically reshuffles until `hasAnyValidLink(grid) === true` (Review Focus #3).
- Valid pair tap removes both tiles, awards `matchPoints` + streak `+5`; clearing all 18 pairs awards `clearBonus` (`+60`) and deals a new 6×6 board; score clamped `<= 2000`; source contains zero hardcoded `"/assets/"` strings (Review Focus #4).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-link-match test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts`**

- `controller.ts`: 6×6 board (`36` tiles = `18` pairs across `6` icon types `0..5`), deterministic 0/1/2-turn BFS on padded `8×8` coordinates, deadlock auto-reshuffle, timer + score emissions.
- `view.ts`: 6×6 tile grid reading icons from `skin.tile1Image`–`tile6Image` (with crisp fallback badges on `error`), overlaid SVG polyline illuminating the exact orthogonal link path for `240ms` on match, keyboard grid navigation guarded against editable targets, full `destroy()` cleanup.

- [ ] **Step 4: Create `templates/act-link-match.json` and bespoke page `apps/h5-player/src/pages/link-match/{meta.ts,index.tsx,link-match.css}`**

- Template sets `gameDurationSec: 45`, `minScoreToDraw: 60`, `bgImage: "/assets/nano-banana/link-match-stage-bg.jpg"`, `tile1Image`–`tile6Image` = `/assets/nano-banana/tile-m3-1..6.jpg` (verifying `tile-m3-6.jpg` on disk!).
- DOM score page applies `.gp-lm-runtime-wrap.gp-lm-runtime-hidden` (`visibility: hidden`) + `aria-hidden={isReady}` (Review Focus #5).

- [ ] **Step 5: Run tests & typecheck, then commit**

Run: `pnpm --filter @h5-games/game-link-match test` ; `pnpm --filter @h5-games/game-link-match typecheck`
Expected: PASS.
```bash
git add packages/games/link-match templates/act-link-match.json apps/h5-player/src/pages/link-match
git commit -m "feat(link-match): add 6x6 <=2-turn link-match score engine, template, tests, and bespoke page"
```

---

### Task 13: `spot-odd` Engine, Template, Tests & Bespoke Page (Game 30)

**Files:**
- Create: `packages/games/spot-odd/{package.json,tsconfig.json,src/{manifest,controller,view,index}.ts,test/spot-odd.test.ts}`
- Create: `templates/act-spot-odd.json`
- Create: `apps/h5-player/src/pages/spot-odd/{meta.ts,index.tsx,spot-odd.css}`

**Interfaces:**
- Produces `@h5-games/game-spot-odd`:
  - `spotOddManifest` (`id: "spot-odd"`, `mode: "score"`, `renderer: "dom"`, `engineParamsSchema: z.object({ roundPoints: z.number().int().min(10).max(40), wrongPenalty: z.number().int().min(0).max(20) }).strict()`, `skinSlots`: 4 canonical colors + `bgImage`, `boardBg`, `oddHighlightColor`, `tile1Image`..`tile6Image`)
  - `createSpotOddController(input): SpotOddController` (`start()`, `pause()`, `resume()`, `pickCell(index)`, `reset()`, `getSnapshot()`, `destroy()`)
  - `createGameModule(): GameModule`
- Produces lazy page `spot-odd`.

- [ ] **Step 1: Write failing unit tests in `packages/games/spot-odd/test/spot-odd.test.ts`**

Test assertions:
- Manifest declares `tile1Image`–`tile6Image` and validates `{ roundPoints: 15, wrongPenalty: 5 }`.
- Grid scales progressively: rounds 1–2 `3×3` (9 cells), rounds 3–5 `4×4` (16 cells), round 6+ `5×5` (25 cells), always with `oddType !== majorityType` and exactly 1 odd cell.
- Picking `oddIndex` awards `roundPoints` + `+5` per 3-streak and advances immediately; picking a normal cell deducts `wrongPenalty` (floored at `0`, resets combo) without ending early (`< 1500 ms`); score clamped `<= 2000`; ignores taps while paused/finished; zero hardcoded `"/assets/"` strings in source (Review Focus #4).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-spot-odd test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts`**

- `view.ts`: Renders crisp dynamic `N×N` tile grid reading icons strictly from `skin.tile1Image`–`tile6Image` (with distinct emoji/badge error fallback), applies subtle accent ring tint via `oddHighlightColor`, brief hit sparkle / wrong shake animation, keyboard grid support guarded against editable targets, and full `destroy()` cleanup.

- [ ] **Step 4: Create `templates/act-spot-odd.json` and bespoke page `apps/h5-player/src/pages/spot-odd/{meta.ts,index.tsx,spot-odd.css}`**

- Template sets `gameDurationSec: 25`, `minScoreToDraw: 45`, `bgImage: "/assets/nano-banana/spot-odd-stage-bg.jpg"`, `tile1Image`–`tile6Image` = `/assets/nano-banana/tile-m3-1..6.jpg`.
- DOM score page applies `.gp-so-runtime-wrap.gp-so-runtime-hidden` (`visibility: hidden`) + `aria-hidden={isReady}` (Review Focus #5).

- [ ] **Step 5: Run tests & typecheck, then commit**

Run: `pnpm --filter @h5-games/game-spot-odd test` ; `pnpm --filter @h5-games/game-spot-odd typecheck`
Expected: PASS.
```bash
git add packages/games/spot-odd templates/act-spot-odd.json apps/h5-player/src/pages/spot-odd
git commit -m "feat(spot-odd): add progressive spot-the-odd score engine, template, tests, and bespoke page"
```

---

### Task 14: Wave 6 Wiring (30 Games / 28 Engines), Workbench, Skin Presets, Full Verification Gate & Live Browser Proof

**Files:**
- Modify: `apps/h5-player/package.json`
- Modify: `pnpm-lock.yaml` (via `pnpm install --offline`)
- Modify: `apps/h5-player/src/saas-assets.ts`
- Modify: `apps/h5-player/src/components/ActivityGallery.tsx`
- Modify: `apps/h5-player/src/components/SkinPreviewDrawer.tsx`
- Modify: `apps/h5-player/src/components/MarketingHome.tsx`
- Modify: `apps/api/test/api.test.ts`
- Modify: `apps/h5-player/test/page-registry.test.ts`
- Modify: `apps/h5-player/test/review-fixes.test.ts`

**Interfaces:**
- Completes full 30-game / 28-engine platform wiring, adds 15 new valid presets for Wave 6 engines in `SkinPreviewDrawer.tsx`, updates `MarketingHome` fallback engine count to `28`, updates all test suites (30 seeded IDs, 30 registered pages, 23 Wave 2–6 engine preset checks, all 10 DOM score hidden-stage a11y checks), and runs live browser proof (`wave6-proof`).

- [ ] **Step 1: Add Wave 6 workspace deps to `apps/h5-player/package.json` and run `pnpm install --offline`**

- [ ] **Step 2: Update `saas-assets.ts`, `ActivityGallery.tsx`, `SkinPreviewDrawer.tsx`, `MarketingHome.tsx`**

- Register `act-jump-hop`, `act-memory-match`, `act-sliding-puzzle`, `act-link-match`, `act-spot-odd` in `VISUAL_BY_ACTIVITY_ID` and `VISUAL_BY_ENGINE_ID`.
- Add 5 new `ENGINE_FILTERS` (`lucide-react` icons) and hot keywords (`跳一跳`, `翻翻乐`, `拼图`, `连连看`, `找不同`) in `ActivityGallery.tsx`.
- Add 3 dedicated valid presets per Wave 6 engine (15 presets total) in `SkinPreviewDrawer.tsx` using only declared manifest keys & valid `#RRGGBB` hex colors.
- Update fallback engine count in `MarketingHome.tsx` from `23` to `28`.

- [ ] **Step 3: Update tests (`apps/api/test/api.test.ts`, `page-registry.test.ts`, `review-fixes.test.ts`) for 30 games / 28 engines**

- Update sorted 30 activity IDs in `apps/api/test/api.test.ts`.
- Update `REGISTERED_GAME_PAGES` length to `30` and check all 30 activity->page mappings in `page-registry.test.ts`.
- Add all 5 Wave 6 manifests to `SkinPreviewDrawer` preset validation, add `MemoryMatchPage`, `SlidingPuzzlePage`, `LinkMatchPage`, `SpotOddPage` to DOM hidden-stage a11y assertions, and expect `"28 大自研互动游戏引擎"` in `review-fixes.test.ts`.

- [ ] **Step 4: Run full Wave 6 monorepo verification gate**

Run (PowerShell):
```powershell
pnpm typecheck; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; pnpm game-cli validate --check-budget --strict-warnings
```
Expected: PASS (`engines: 28, templates: 30, errors: 0, warnings: 0`, C-end JS gzip `< 150 KB`, 35/35 workspace projects green).

- [ ] **Step 5: Run Wave 6 live browser verification (`verify-h5-games` `wave6-proof`) and visually inspect every screenshot via `read_file`**

Create scratch driver `run_verify_wave6.mjs` capturing mobile screenshots of all 5 Wave 6 pages (ready + playing), desktop 30-game Workbench gallery, and `jump-hop` / `sliding-puzzle` live skin hot-reload (`browser errors = 0`), visually inspect every PNG via `read_file`, and fix any defect before committing.

- [ ] **Step 6: Commit**

```bash
git add apps/h5-player/package.json pnpm-lock.yaml apps/h5-player/src/saas-assets.ts apps/h5-player/src/components apps/api/test/api.test.ts apps/h5-player/test
git commit -m "feat(workbench): wire Wave 6 games into 30-game gallery, skin presets, and tests"
```
