# H5 Marketing Games — Batch 2 (10 New Fanke-Classic Games & Pages) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand `h5-games` from 10 playable games (8 engines) to 20 playable games (18 engines) by delivering 10 new independent engines (`slot-machine`, `shake-gift`, `fortune-stick`, `dice-bobing`, `whack-mole`, `money-count`, `claw-crane`, `piano-tiles`, `merge-2048`, `match-three`), 35 Nano Banana UI artworks, 10 lazy-loaded bespoke game pages, 10 templates, and full Workbench + Skin Preview wiring across Wave 3 (Games 11–15) and Wave 4 (Games 16–20).

**Architecture:** Every new game is an isolated workspace package under `packages/games/<engine-id>/` with strict TypeScript, `.strict()` Zod `engineParamsSchema`, canonical skin tokens, separated deterministic controller/simulation logic and DOM/Canvas2D views (with full image `error` fallback cleanup), auto-discovered by Vite (`virtual:h5-player-engines` / `virtual:h5-workbench-engines`) and paired with a lazy-loaded bespoke page under `apps/h5-player/src/pages/<slug>/{meta.ts,index.tsx,<slug>.css}` rendered via `<GamePageHost>` + `<GamePageFrame>` using `assetUrl(...)` for GitHub Pages subpath compatibility. Wave 3 also adds modal pause/resume and dropped-`draw_request` runtime reset in `@h5-games/shell`.

**Tech Stack:** TypeScript 5.8 (strict), React 18, Vite 6 (`import.meta.glob`), Vitest 3, Zod, Canvas 2D (`@h5-games/canvas-kit`), Fastify API (`@h5-games/api`), Nano Banana (`image-generator` subagent) + offline Pillow chroma-cutout helper in conversation scratch directory.

**Spec:** [docs/superpowers/specs/2026-12-30-game-ui-pages-batch2-design.md](file:///d:/CoolfishAi/h5-games/docs/superpowers/specs/2026-12-30-game-ui-pages-batch2-design.md)

## Global Constraints

- `pnpm typecheck`, `pnpm test` (`REQUIRE_DOCKER_DB=1 pnpm test` when Docker PostgreSQL/Redis are available), `pnpm build`, and `pnpm game-cli validate --check-budget --strict-warnings` must exit `0` with `0 errors, 0 warnings` after Wave 3 (13 engines / 15 templates) and after Wave 4 (18 engines / 20 templates).
- Game engines under `packages/games/*` may import only `@h5-games/contract` (and `@h5-games/canvas-kit` for `claw-crane`), never `@h5-games/shell`, `@h5-games/host-bridge`, or `@h5-games/api`, and never call `fetch`, `XMLHttpRequest`, or `WebSocket`.
- Canonical skin tokens only (`themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, `bgImage`, plus manifest-declared engine slots); forbidden legacy keys (`primaryColor`, `themeSecondary`, `buttonLabel`, `SLOT_ALIASES`) must never appear in `packages/games/*`, `packages/shell/src`, or `apps/h5-player/src`.
- Every engine under `packages/games/*` must be wired in `apps/h5-player/package.json`; zero manual `switch (engineId)` chains in `apps/h5-player`.
- C-end `index.html` initial JS gzip must stay strictly under `150 KB` and must never bundle `ActivityGallery`, `SkinPreviewDrawer`, or `RedeemVerifyDesk`.
- `templates/*.json` is the single source of truth for seeded activities (and dynamically loaded by both `@h5-games/api` and `apps/h5-player/src/mock-api.ts`); every `/assets/...` URL referenced in templates must exist on disk under `apps/h5-player/public/assets/` with zero `data:image/svg+xml` placeholders.
- All new `apps/h5-player` cover/fallback asset paths must use `assetUrl(...)` (`apps/h5-player/src/asset-url.ts`) to stay compatible with GitHub Pages subpath builds (`BASE_URL`).
- Score engines must clamp scores to `[0, 2000]` (`MAX_PLAUSIBLE_SCORE = 2000`) and never emit a positive-score `finish` event with `durationMs < 1500` (`MIN_SCORING_DURATION_MS = 1500`).
- Every bespoke game page must expose all `verify-h5-games` anchors: `activity-shell`, `data-shell-state`, `data-activity-id`, `data-engine-id`, `quota-pill`, `quota-remaining` (`X/Y`), `mute-btn`, `kit-trigger`, `stage-host`, `my-prizes-btn`, `leaderboard-btn`, plus `lottery-draw-btn` (lottery) or `score-start-btn` (score).
- Do not add external npm packages (`jsdom`, `sharp`, etc.) to `pnpm-lock.yaml`; only workspace links for the 10 new `@h5-games/game-*` packages are added via `pnpm install --offline`.
- Throttle Nano Banana `image-generator` calls to at most 2 concurrent calls per wave batch to avoid 429 rate-limit errors.

## Review Focus

1. **Modal-open `devicemotion` / dropped `draw_request` lock on `shake-gift`:** Opening `ActivityKitModal`, `PrizeResultModal`, or an error dialog must call `runtime.pause()` (and `runtime.resume()` on close), and any `draw_request` dropped while the shell is non-ready, busy, or modal-open must call `runtime.reset()` so `shake-gift` (and all lottery engines) can never freeze in `requesting` (pinned in Tasks 1 & 4).
2. **Score anti-cheat ceiling (`<= 2000`) & sub-1.5s finish safety across all 6 new score engines:** Rapid `money-count` swipes, high-tile `merge-2048` / `match-three` cascades, and early `piano-tiles` white-tile taps must never emit `score > 2000` or finish with `score > 0` in `< 1500 ms` (pinned in Tasks 7, 10, 11, 12, 13, 14).
3. **`dice-bobing` server-authoritative outcome fidelity:** Visual 6-dice bowl combinations must deterministically align with the server-returned `win` vs `miss` tier without overriding server authority or breaking under rapid double-taps (pinned in Task 6).
4. **Canvas 2D `claw-crane` positioning & `bgImage` hot-reload seam parity:** `claw-crane` must check `getComputedStyle(container).position` before assigning `"relative"`, stay transparent when `bgImage` is non-empty, and paint an edge-to-edge fallback gradient when `bgImage` is cleared to `""` via `SkinPreviewDrawer` (pinned in Task 11).
5. **Broken image resilience, `assetUrl` subpath safety, & DOM score hidden-stage a11y:** Every `<img>` in every new engine view must hide cleanly and show its fallback badge on `error` (removing listeners on `destroy()`); all 5 new DOM score pages (`whack-mole`, `money-count`, `piano-tiles`, `merge-2048`, `match-three`) must apply `visibility: hidden` + `aria-hidden={isReady}` behind ready covers; all 10 new engines must have dedicated valid `SkinPreviewDrawer` presets (pinned in Tasks 3–8, 10–15).

---

## File Structure Overview

- **Shell Coordination (Wave 3):**
  - Modify: `packages/shell/src/use-activity-controller.ts`, `packages/shell/src/index.ts`, `packages/shell/test/modal-and-controller.test.ts`
- **Wave 3 Nano Banana Assets (16 files):**
  - `apps/h5-player/public/assets/nano-banana/{slot-machine,shake-gift,fortune-stick,dice-bobing,whack-mole}-stage-bg.jpg`
  - `apps/h5-player/public/assets/saas/cover-{slot-machine,shake-gift,fortune-stick,dice-bobing,whack-mole}.jpg`
  - `apps/h5-player/public/assets/nano-banana/{prop-shake-giftbox,prop-fortune-cylinder,prop-bobing-bowl,sprite-mole-normal,sprite-mole-golden,sprite-mole-hazard}.png`
- **Wave 3 Engines, Templates & Pages (Games 11–15):**
  - `packages/games/{slot-machine,shake-gift,fortune-stick,dice-bobing,whack-mole}/{package.json,tsconfig.json,src/{manifest,controller,view,index}.ts,test/<id>.test.ts}`
  - `templates/act-{slot-machine,shake-gift,fortune-stick,dice-bobing,whack-mole}.json`
  - `apps/h5-player/src/pages/{slot-machine,shake-gift,fortune-stick,dice-bobing,whack-mole}/{meta.ts,index.tsx,<slug>.css}`
- **Wave 4 Nano Banana Assets (19 files):**
  - `apps/h5-player/public/assets/nano-banana/{money-count,claw-crane,piano-tiles,merge-2048,match-three}-stage-bg.jpg`
  - `apps/h5-player/public/assets/saas/cover-{money-count,claw-crane,piano-tiles,merge-2048,match-three}.jpg`
  - `apps/h5-player/public/assets/nano-banana/{prop-banknote-100,sprite-plush-bear,sprite-plush-koi,sprite-plush-star}.png`
  - `apps/h5-player/public/assets/nano-banana/tile-m3-{1,2,3,4,5}.jpg`
- **Wave 4 Engines, Templates & Pages (Games 16–20):**
  - `packages/games/{money-count,piano-tiles,merge-2048,match-three}/{package.json,tsconfig.json,src/{manifest,controller,view,index}.ts,test/<id>.test.ts}`
  - `packages/games/claw-crane/{package.json,tsconfig.json,src/{manifest,simulation,renderer,index}.ts,test/claw-crane.test.ts}`
  - `templates/act-{money-count,claw-crane,piano-tiles,merge-2048,match-three}.json`
  - `apps/h5-player/src/pages/{money-count,claw-crane,piano-tiles,merge-2048,match-three}/{meta.ts,index.tsx,<slug>.css}`
- **Workbench, Wiring & Tests (Updated in Tasks 8 & 15):**
  - Modify: `apps/h5-player/package.json`, `pnpm-lock.yaml`, `apps/h5-player/src/saas-assets.ts`, `apps/h5-player/src/components/{ActivityGallery.tsx,SkinPreviewDrawer.tsx,MarketingHome.tsx}`
  - Modify: `apps/api/test/api.test.ts`, `apps/h5-player/test/{page-registry.test.ts,review-fixes.test.ts}`

---

## WAVE 3 — Games 11–15 (`slot-machine`, `shake-gift`, `fortune-stick`, `dice-bobing`, `whack-mole`)

### Task 1: `@h5-games/shell` Modal Pause/Resume & Dropped-Draw Runtime Reset

**Files:**
- Modify: `packages/shell/src/use-activity-controller.ts`
- Modify: `packages/shell/src/index.ts`
- Test: `packages/shell/test/modal-and-controller.test.ts`

**Interfaces:**
- Produces pure helpers exported from `@h5-games/shell`:
  - `shouldPauseRuntimeForShell(stateKind: ShellState["kind"], kitTab: ActivityKitTab | null): boolean`
  - `shouldAllowLotteryDrawRequest(stateKind: ShellState["kind"], inFlight: boolean, kitTab: ActivityKitTab | null): boolean`
- Wires `useActivityController` so:
  - `useEffect` invokes `runtimeRef.current?.pause()` when `shouldPauseRuntimeForShell(state.kind, kitTab)` is `true` and `runtimeRef.current?.resume()` when `false`.
  - `executeLotteryDraw` checks `shouldAllowLotteryDrawRequest(current.kind, inFlightActionRef.current, kitTabRef.current)` and calls `runtimeRef.current?.reset()` before returning if rejected (Review Focus #1).

- [ ] **Step 1: Write failing tests in `packages/shell/test/modal-and-controller.test.ts`**

Add tests asserting:
- `shouldPauseRuntimeForShell("ready", null)` is `false`; `shouldPauseRuntimeForShell("playing", null)` is `false`.
- `shouldPauseRuntimeForShell("ready", "prizes")`, `shouldPauseRuntimeForShell("prize_result", null)`, `shouldPauseRuntimeForShell("settled", null)`, and `shouldPauseRuntimeForShell("error", null)` are all `true`.
- `shouldAllowLotteryDrawRequest("ready", false, null)` is `true`; returns `false` when `stateKind !== "ready"`, `inFlight === true`, or `kitTab !== null`.

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/shell test`
Expected: FAIL (`shouldPauseRuntimeForShell is not a function`).

- [ ] **Step 3: Implement modal pause/resume & dropped-draw reset in `packages/shell/src/use-activity-controller.ts` and export helpers in `packages/shell/src/index.ts`**

- Track `kitTabRef` synced to `kitTab`.
- Add `shouldPauseRuntimeForShell` and `shouldAllowLotteryDrawRequest`.
- In `executeLotteryDraw`: if `!shouldAllowLotteryDrawRequest(current.kind, inFlightActionRef.current, kitTabRef.current)`, call `runtimeRef.current?.reset()` and return.
- Add a `useEffect` depending on `[state.kind, kitTab]` calling `runtimeRef.current?.pause()` when `shouldPauseRuntimeForShell(state.kind, kitTab)` is true and `runtimeRef.current?.resume()` otherwise.

- [ ] **Step 4: Run tests and typecheck**

Run: `pnpm --filter @h5-games/shell test` ; `pnpm --filter @h5-games/shell typecheck`
Expected: PASS (all shell tests pass, 0 TS errors).

- [ ] **Step 5: Commit**

```bash
git add packages/shell/src/use-activity-controller.ts packages/shell/src/index.ts packages/shell/test/modal-and-controller.test.ts
git commit -m "feat(shell): pause runtime on open modals and reset runtime on dropped lottery draw requests"
```

---

### Task 2: Wave 3 Nano Banana Artwork Kit (16 Assets)

**Files:**
- Create: `apps/h5-player/public/assets/nano-banana/{slot-machine,shake-gift,fortune-stick,dice-bobing,whack-mole}-stage-bg.jpg`
- Create: `apps/h5-player/public/assets/saas/cover-{slot-machine,shake-gift,fortune-stick,dice-bobing,whack-mole}.jpg`
- Create: `apps/h5-player/public/assets/nano-banana/{prop-shake-giftbox,prop-fortune-cylinder,prop-bobing-bowl,sprite-mole-normal,sprite-mole-golden,sprite-mole-hazard}.png`
- Reuse scratch script: `<Artifact Directory Path>/scratch/process_assets.py` (never committed).

**Interfaces:**
- Produces all 16 verified asset files referenced by Wave 3 templates, pages, and `saas-assets.ts`.

- [ ] **Step 1: Generate 5 Wave 3 9:16 stage backgrounds via `image-generator` (≤ 2 concurrent) & resize to `540×960` progressive JPEG**

Briefs aligned to Fanke aesthetics (clean central gameplay framing, zero baked text):
- `slot-machine-stage-bg.jpg`: royal purple-indigo starry neon arcade backdrop with warm golden spotlight beams.
- `shake-gift-stage-bg.jpg`: vibrant crimson-magenta radial party burst with floating balloons, streamers, and golden confetti.
- `fortune-stick-stage-bg.jpg`: soft guochao crimson-coral & peach blessing backdrop with hanging lantern, cloud scrolls, and subtle blossoms.
- `dice-bobing-stage-bg.jpg`: warm festive lantern-lit crimson-gold banquet backdrop with glowing autumn moon & auspicious clouds.
- `whack-mole-stage-bg.jpg`: cheerful sky-blue & sunlit green cartoon meadow backdrop with fluffy clouds and wooden fence framing.

- [ ] **Step 2: Generate 5 Wave 3 3:4 Workbench covers via `image-generator` (≤ 2 concurrent) & resize to `420×560` JPEG**

`cover-slot-machine.jpg`, `cover-shake-gift.jpg`, `cover-fortune-stick.jpg`, `cover-dice-bobing.jpg`, `cover-whack-mole.jpg`.

- [ ] **Step 3: Generate 6 Wave 3 transparent props/sprites on flat `#00FF00` chroma-green (or `#FF00FF` magenta for green-tinted elements) & run `process_assets.py cutout-png`**

`prop-shake-giftbox.png`, `prop-fortune-cylinder.png`, `prop-bobing-bowl.png`, `sprite-mole-normal.png`, `sprite-mole-golden.png`, `sprite-mole-hazard.png`.

- [ ] **Step 4: Visually inspect ALL 16 processed Wave 3 images via `read_file` & verify alpha corners = `0` on all 6 PNGs**

Expected: Zero chroma fringe, zero baked illegible text, every file exists and is crisp at target dimensions.

- [ ] **Step 5: Commit Wave 3 assets**

```bash
git add apps/h5-player/public/assets/nano-banana/ apps/h5-player/public/assets/saas/
git commit -m "feat(assets): add Wave 3 Nano Banana stage backgrounds, covers, and transparent sprites"
```

---

### Task 3: Engine 9 — `slot-machine` (Package, Template, Tests & Bespoke Page)

**Files:**
- Create: `packages/games/slot-machine/{package.json,tsconfig.json,src/{manifest.ts,controller.ts,view.ts,index.ts},test/slot-machine.test.ts}`
- Create: `templates/act-slot-machine.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-slot-machine": "workspace:*"`)
- Create: `apps/h5-player/src/pages/slot-machine/{meta.ts,index.tsx,slot-machine.css}`

**Interfaces:**
- Produces `@h5-games/game-slot-machine`:
  - `./manifest` exports `slotMachineManifest`, `slotMachineEngineParamsSchema`, `engineParamsSchema`, `DEFAULT_SLOT_MACHINE_SKIN`, `resolveSlotMachineSkin`, `SlotMachineSkinConfig`.
  - `.` exports `slotMachineModule: GameModule`, `SlotMachineController`, `resolveSlotReelsForOutcome`.
- Produces `apps/h5-player/src/pages/slot-machine/` (`activityIds: ["act-slot-machine"]`, `engineIds: ["slot-machine"]`).

- [ ] **Step 1: Scaffold package with `pnpm game-cli new-game --id slot-machine --name "幸运老虎机" --mode lottery --renderer dom` and write failing unit tests in `packages/games/slot-machine/test/slot-machine.test.ts`**

Test assertions:
- `slotMachineManifest` passes `GameEngineManifestSchema` with `skinSlots`: `themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, `centerButtonText`, `cabinetAccent`, `bgImage`; `slotMachineEngineParamsSchema` accepts `{ spinDurationMs: 1200..4500 }` and rejects `< 1200` or unknown keys.
- `resolveSlotReelsForOutcome(prizes, outcome)` returns 3 identical prize indices matching `outcome.record.prizeId` on `win`, and 3 non-all-equal indices on `miss`.
- `SlotMachineController`: `pullLever()` transitions `idle -> requesting`, ignores rapid second pull while `requesting`/`spinning`, transitions `spinning -> revealed` after `spinDurationMs` emitting `reveal_complete`, supports direct re-pull from `revealed`, and resets cleanly.
- `createSlotMachineView`: firing `"error"` on a reel prize `<img>` hides the `<img>` and shows its fallback emblem cleanly (Review Focus #5).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-slot-machine test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts` in `packages/games/slot-machine/src/`**

- `view.ts`: purple-gold neon 3-reel cabinet with staggered CSS vertical scroll animations, clickable right-side pull lever, 3D prize icons from `context.snapshot.prizes` inside each reel with `error` fallback emblems, transparent outer stage when `bgImage` is non-empty, and full listener cleanup in `destroy()`.

- [ ] **Step 4: Create `templates/act-slot-machine.json` and `apps/h5-player/src/pages/slot-machine/{meta.ts,index.tsx,slot-machine.css}`**

- `templates/act-slot-machine.json`: 5 prizes using `/assets/nano-banana/prize-*.jpg`, `share.imageUrl: "/assets/saas/cover-slot-machine.jpg"`, `bgImage: "/assets/nano-banana/slot-machine-stage-bg.jpg"`, `engineParams: { spinDurationMs: 2200 }`.
- `pages/slot-machine/index.tsx`: uses `assetUrl("/assets/nano-banana/slot-machine-stage-bg.jpg")` fallback, winner marquee, mute, `活动锦囊`, neon marquee title, `stage-host`, quota pill (`quota-remaining`), glowing gold-red `lottery-draw-btn`, 3-button dock (`my-prizes-btn`, rules, `leaderboard-btn`).

- [ ] **Step 5: Link workspace & verify tests + typecheck + validate**

Run: `pnpm install --offline` ; `pnpm --filter @h5-games/game-slot-machine test` ; `pnpm --filter @h5-games/game-slot-machine typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/games/slot-machine templates/act-slot-machine.json apps/h5-player/package.json apps/h5-player/src/pages/slot-machine pnpm-lock.yaml
git commit -m "feat(slot-machine): add slot-machine lottery engine, template, tests, and bespoke game page"
```

---

### Task 4: Engine 10 — `shake-gift` (Package, Template, Tests & Bespoke Page)

**Files:**
- Create: `packages/games/shake-gift/{package.json,tsconfig.json,src/{manifest.ts,controller.ts,view.ts,index.ts},test/shake-gift.test.ts}`
- Create: `templates/act-shake-gift.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-shake-gift": "workspace:*"`)
- Create: `apps/h5-player/src/pages/shake-gift/{meta.ts,index.tsx,shake-gift.css}`

**Interfaces:**
- Produces `@h5-games/game-shake-gift`:
  - `./manifest` exports `shakeGiftManifest`, `shakeGiftEngineParamsSchema`, `engineParamsSchema`, `DEFAULT_SHAKE_GIFT_SKIN`, `resolveShakeGiftSkin`, `ShakeGiftSkinConfig`.
  - `.` exports `shakeGiftModule: GameModule`, `ShakeGiftController`, `isShakeAccelerationExceeded`.
- Produces `apps/h5-player/src/pages/shake-gift/` (`activityIds: ["act-shake-gift"]`, `engineIds: ["shake-gift"]`).

- [ ] **Step 1: Scaffold package with `pnpm game-cli new-game --id shake-gift --name "摇一摇送好礼" --mode lottery --renderer dom` and write failing tests in `packages/games/shake-gift/test/shake-gift.test.ts`**

Test assertions:
- `shakeGiftManifest` passes `GameEngineManifestSchema` with `skinSlots`: `themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, `centerButtonText`, `bgImage`, `giftBoxImage`; `shakeGiftEngineParamsSchema` strictly validates `{ shakeDurationMs: 700..3000 }`.
- `isShakeAccelerationExceeded(ax, ay, az)` triggers above `18` m/s² magnitude and ignores gentle tilt (`<= 12`).
- `ShakeGiftController`: `triggerShake()` transitions `idle -> requesting`, ignores shakes while `paused === true` (Review Focus #1 — modal open!) or while `requesting`/`shaking`, transitions `shaking -> revealed` after `shakeDurationMs`, allows direct re-shake from `revealed` when not paused, and `reset()` returns to `idle`.
- `createShakeGiftView`: firing `"error"` on `giftBoxImg` and `prizeThumb` hides them cleanly and activates the fallback gift badge (Review Focus #5).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-shake-gift test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts` in `packages/games/shake-gift/src/`**

- `index.ts`: attaches passive `window` `"devicemotion"` listener (calling `controller.triggerShake()` when `isShakeAccelerationExceeded` fires — ignored automatically while `pause()` is active!), cleans up listener in `destroy()`, and exposes `pause()`/`resume()` cleanly.
- `view.ts`: central glowing floating `giftBoxImage` with motion arcs + shake-burst animation + confetti burst + revealed prize thumbnail with `error` fallback, plus optional subtle `"开启摇一摇体感"` button shown ONLY when `DeviceMotionEvent.requestPermission` exists (never blocking the main draw CTA).

- [ ] **Step 4: Create `templates/act-shake-gift.json` and `apps/h5-player/src/pages/shake-gift/{meta.ts,index.tsx,shake-gift.css}`**

- `templates/act-shake-gift.json`: 5 prizes using `/assets/nano-banana/prize-*.jpg`, `share.imageUrl: "/assets/saas/cover-shake-gift.jpg"`, `bgImage: "/assets/nano-banana/shake-gift-stage-bg.jpg"`, `giftBoxImage: "/assets/nano-banana/prop-shake-giftbox.png"`, `engineParams: { shakeDurationMs: 1100 }`.
- `pages/shake-gift/`: vibrant magenta-crimson party layout, winner marquee, mute, `活动锦囊`, `stage-host`, quota pill, pulsing gold-magenta `lottery-draw-btn`, 3-button dock.

- [ ] **Step 5: Link workspace & verify tests + typecheck**

Run: `pnpm install --offline` ; `pnpm --filter @h5-games/game-shake-gift test` ; `pnpm --filter @h5-games/game-shake-gift typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/games/shake-gift templates/act-shake-gift.json apps/h5-player/package.json apps/h5-player/src/pages/shake-gift pnpm-lock.yaml
git commit -m "feat(shake-gift): add shake-gift lottery engine, template, tests, and bespoke game page"
```

---

### Task 5: Engine 11 — `fortune-stick` (Package, Template, Tests & Bespoke Page)

**Files:**
- Create: `packages/games/fortune-stick/{package.json,tsconfig.json,src/{manifest.ts,controller.ts,view.ts,index.ts},test/fortune-stick.test.ts}`
- Create: `templates/act-fortune-stick.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-fortune-stick": "workspace:*"`)
- Create: `apps/h5-player/src/pages/fortune-stick/{meta.ts,index.tsx,fortune-stick.css}`

**Interfaces:**
- Produces `@h5-games/game-fortune-stick`:
  - `./manifest` exports `fortuneStickManifest`, `fortuneStickEngineParamsSchema`, `engineParamsSchema`, `DEFAULT_FORTUNE_STICK_SKIN`, `resolveFortuneStickSkin`, `FortuneStickSkinConfig`.
  - `.` exports `fortuneStickModule: GameModule`, `FortuneStickController`, `resolveFortuneBlessing`.
- Produces `apps/h5-player/src/pages/fortune-stick/` (`activityIds: ["act-fortune-stick"]`, `engineIds: ["fortune-stick"]`).

- [ ] **Step 1: Scaffold package with `pnpm game-cli new-game --id fortune-stick --name "幸运上上签" --mode lottery --renderer dom` and write failing tests in `packages/games/fortune-stick/test/fortune-stick.test.ts`**

Test assertions:
- `fortuneStickManifest` passes `GameEngineManifestSchema` with `skinSlots`: `themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, `centerButtonText`, `bgImage`, `cylinderImage`, `stickImage`; `fortuneStickEngineParamsSchema` strictly validates `{ shakeDurationMs: 800..3200 }`.
- `resolveFortuneBlessing(outcome)` returns `{ tier: "上上签", blessing: ... }` on `win` and `{ tier: "平安签", blessing: ... }` on `miss`.
- `FortuneStickController`: `drawStick()` transitions `idle -> requesting`, ignores rapid taps while `requesting`/`shaking` or `paused`, transitions `shaking -> revealed` after `shakeDurationMs`, supports direct redraw from `revealed`, and resets cleanly.
- `createFortuneStickView`: firing `"error"` on `cylinderImg` and `prizeThumb` hides them and reveals clean CSS fallbacks (Review Focus #5).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-fortune-stick test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts` in `packages/games/fortune-stick/src/`**

- `view.ts`: clickable ornate fortune cylinder (`prop-fortune-cylinder.png` with CSS fallback) that rattles vigorously on draw, ejecting a glowing vertical golden-red bamboo fortune stick displaying fortune tier (`上上签` / `平安签`) + won prize thumbnail + blessing text; transparent outer stage when `bgImage` is non-empty.

- [ ] **Step 4: Create `templates/act-fortune-stick.json` and `apps/h5-player/src/pages/fortune-stick/{meta.ts,index.tsx,fortune-stick.css}`**

- `templates/act-fortune-stick.json`: 5 prizes using `/assets/nano-banana/prize-*.jpg`, `share.imageUrl: "/assets/saas/cover-fortune-stick.jpg"`, `bgImage: "/assets/nano-banana/fortune-stick-stage-bg.jpg"`, `cylinderImage: "/assets/nano-banana/prop-fortune-cylinder.png"`, `stickImage: ""`, `engineParams: { shakeDurationMs: 1200 }`.
- `pages/fortune-stick/`: guochao coral-crimson & gold temple blessing frame, winner marquee, mute, `活动锦囊`, vertical seal badges, `stage-host`, quota pill, `lottery-draw-btn`, 3-button dock.

- [ ] **Step 5: Link workspace & verify tests + typecheck**

Run: `pnpm install --offline` ; `pnpm --filter @h5-games/game-fortune-stick test` ; `pnpm --filter @h5-games/game-fortune-stick typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/games/fortune-stick templates/act-fortune-stick.json apps/h5-player/package.json apps/h5-player/src/pages/fortune-stick pnpm-lock.yaml
git commit -m "feat(fortune-stick): add fortune-stick lottery engine, template, tests, and bespoke game page"
```

---

### Task 6: Engine 12 — `dice-bobing` (Package, Template, Tests & Bespoke Page)

**Files:**
- Create: `packages/games/dice-bobing/{package.json,tsconfig.json,src/{manifest.ts,controller.ts,view.ts,index.ts},test/dice-bobing.test.ts}`
- Create: `templates/act-dice-bobing.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-dice-bobing": "workspace:*"`)
- Create: `apps/h5-player/src/pages/dice-bobing/{meta.ts,index.tsx,dice-bobing.css}`

**Interfaces:**
- Produces `@h5-games/game-dice-bobing`:
  - `./manifest` exports `diceBobingManifest`, `diceBobingEngineParamsSchema`, `engineParamsSchema`, `DEFAULT_DICE_BOBING_SKIN`, `resolveDiceBobingSkin`, `DiceBobingSkinConfig`.
  - `.` exports `diceBobingModule: GameModule`, `DiceBobingController`, `resolveBobingRollForOutcome`.
- Produces `apps/h5-player/src/pages/dice-bobing/` (`activityIds: ["act-dice-bobing"]`, `engineIds: ["dice-bobing"]`).

- [ ] **Step 1: Scaffold package with `pnpm game-cli new-game --id dice-bobing --name "幸运博饼掷骰" --mode lottery --renderer dom` and write failing tests in `packages/games/dice-bobing/test/dice-bobing.test.ts`**

Test assertions:
- `diceBobingManifest` passes `GameEngineManifestSchema` with `skinSlots`: `themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, `centerButtonText`, `bgImage`, `bowlImage`; `diceBobingEngineParamsSchema` strictly validates `{ rollDurationMs: 900..3500 }`.
- `resolveBobingRollForOutcome(prizes, outcome)` returns 6 integers in `1..6` and an authentic BoBing rank label: top-tier prize -> `状元` (contains at least four `4`s), second-tier -> `对堂` (`[1,2,3,4,5,6]`), third-tier -> `三红` (three `4`s), fourth-tier -> `一秀` (one `4`), `miss` -> `再接再厉` (zero `4`s and not straight) (Review Focus #3).
- `DiceBobingController`: `rollDice()` transitions `idle -> requesting`, ignores rapid taps while `requesting`/`rolling` or `paused`, transitions `rolling -> revealed` after `rollDurationMs` emitting `reveal_complete`, supports direct re-roll from `revealed`, and resets cleanly.
- `createDiceBobingView`: firing `"error"` on `bowlImg` and `prizeThumb` hides them cleanly and keeps CSS ceramic bowl visible (Review Focus #5).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-dice-bobing test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts` in `packages/games/dice-bobing/src/`**

- `view.ts`: festive red-gold porcelain BoBing bowl (`prop-bobing-bowl.png` + CSS fallback rim) holding 6 crisp 3D pip dice (`1` and `4` pips rendered in traditional auspicious crimson, others in ink navy) that spin & tumble inside the bowl before settling into the server-aligned BoBing combo with rank banner (`状元` / `对堂` / `三红` / `一秀`) and prize preview card.

- [ ] **Step 4: Create `templates/act-dice-bobing.json` and `apps/h5-player/src/pages/dice-bobing/{meta.ts,index.tsx,dice-bobing.css}`**

- `templates/act-dice-bobing.json`: 5 prizes (`状元大奖` -> `prize-giftbox.jpg`, `对堂好礼` -> `prize-mooncake-box.jpg`, `三红咖啡券` -> `prize-coffee.jpg`, `一秀代金券` -> `prize-voucher.jpg`, `再接再厉` -> `prize-lucky-charm.jpg`), `share.imageUrl: "/assets/saas/cover-dice-bobing.jpg"`, `bgImage: "/assets/nano-banana/dice-bobing-stage-bg.jpg"`, `bowlImage: "/assets/nano-banana/prop-bobing-bowl.png"`, `engineParams: { rollDurationMs: 1350 }`.
- `pages/dice-bobing/`: warm crimson-amber festive banquet page, winner marquee, mute, `活动锦囊`, rank legend chips (`状元 / 对堂 / 三红`), `stage-host`, quota pill, `lottery-draw-btn`, 3-button dock.

- [ ] **Step 5: Link workspace & verify tests + typecheck**

Run: `pnpm install --offline` ; `pnpm --filter @h5-games/game-dice-bobing test` ; `pnpm --filter @h5-games/game-dice-bobing typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/games/dice-bobing templates/act-dice-bobing.json apps/h5-player/package.json apps/h5-player/src/pages/dice-bobing pnpm-lock.yaml
git commit -m "feat(dice-bobing): add dice-bobing lottery engine, template, tests, and bespoke game page"
```

---

### Task 7: Engine 13 — `whack-mole` (Package, Template, Tests & Bespoke Page)

**Files:**
- Create: `packages/games/whack-mole/{package.json,tsconfig.json,src/{manifest.ts,controller.ts,view.ts,index.ts},test/whack-mole.test.ts}`
- Create: `templates/act-whack-mole.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-whack-mole": "workspace:*"`)
- Create: `apps/h5-player/src/pages/whack-mole/{meta.ts,index.tsx,whack-mole.css}`

**Interfaces:**
- Produces `@h5-games/game-whack-mole`:
  - `./manifest` exports `whackMoleManifest`, `whackMoleEngineParamsSchema`, `engineParamsSchema`, `DEFAULT_WHACK_MOLE_SKIN`, `resolveWhackMoleSkin`, `WhackMoleSkinConfig`.
  - `.` exports `whackMoleModule: GameModule`, `WhackMoleController`.
- Produces `apps/h5-player/src/pages/whack-mole/` (`activityIds: ["act-whack-mole"]`, `engineIds: ["whack-mole"]`).

- [ ] **Step 1: Scaffold package with `pnpm game-cli new-game --id whack-mole --name "欢乐打地鼠" --mode score --renderer dom` and write failing tests in `packages/games/whack-mole/test/whack-mole.test.ts`**

Test assertions:
- `whackMoleManifest` passes `GameEngineManifestSchema` (`mode: "score"`) with `skinSlots`: `themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, `bgImage`, `moleImage`, `goldenMoleImage`, `hazardMoleImage`, `malletImage`; `whackMoleEngineParamsSchema` strictly validates `{ gridSize: 9, molePoints, goldenPoints, hazardPenalty, spawnIntervalMs }`.
- `WhackMoleController`: `start()` runs countdown (`20s`), spawning normal (`+10`), golden (`+25`), and hazard (`-15`, score floors at `0`, combo resets to `0`) moles; hitting an empty hole or already-whacked hole is a no-op; score clamps strictly at `<= 2000` (Review Focus #2); `pause()`/`resume()` freezes timer; timer expiry emits `finish` with real `durationMs >= 1500` and exact final score.
- `createWhackMoleView`: firing `"error"` on a mole sprite `<img>` hides the `<img>` and displays its emoji fallback cleanly (Review Focus #5).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-whack-mole test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts` in `packages/games/whack-mole/src/`**

- `view.ts`: 3×3 cartoon meadow burrow holes with pop-up CSS transitions for `sprite-mole-normal.png`, `sprite-mole-golden.png`, and `sprite-mole-hazard.png`, hit squish + floating `+10` / `+25` / `-15` popup, and clean `error` fallbacks (`🐹` / `👑` / `💣`).

- [ ] **Step 4: Create `templates/act-whack-mole.json` and `apps/h5-player/src/pages/whack-mole/{meta.ts,index.tsx,whack-mole.css}`**

- `templates/act-whack-mole.json`: `gameDurationSec: 20`, `minScoreToDraw: 60`, 4 prizes with `/assets/nano-banana/prize-*.jpg`, `share.imageUrl: "/assets/saas/cover-whack-mole.jpg"`, `bgImage: "/assets/nano-banana/whack-mole-stage-bg.jpg"`, mole sprites wired (`malletImage: ""`), `engineParams: { gridSize: 9, molePoints: 10, goldenPoints: 25, hazardPenalty: 15, spawnIntervalMs: 650 }`.
- `pages/whack-mole/`: sunny meadow cover on `ready` (`score-start-btn`, quota pill, `kit-trigger`, `mute-btn`, `my-prizes-btn`, `leaderboard-btn`), hidden runtime wrapper with `visibility: hidden` + `aria-hidden={isReady}` (Review Focus #5), live top HUD (score, combo, target, countdown bar) on `playing`.

- [ ] **Step 5: Link workspace & verify tests + typecheck**

Run: `pnpm install --offline` ; `pnpm --filter @h5-games/game-whack-mole test` ; `pnpm --filter @h5-games/game-whack-mole typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/games/whack-mole templates/act-whack-mole.json apps/h5-player/package.json apps/h5-player/src/pages/whack-mole pnpm-lock.yaml
git commit -m "feat(whack-mole): add whack-mole score engine, template, tests, and bespoke game page"
```

---

### Task 8: Wave 3 Workbench Wiring, Quality Gate & Live Browser Visual Proof (15 Games)

**Files:**
- Modify: `apps/h5-player/src/saas-assets.ts` (add 5 Wave 3 activities/engines using `assetUrl(...)`; remove overlapping `ext-shake-live` from `SHOWCASE_EXTENSION_CARDS`)
- Modify: `apps/h5-player/src/components/ActivityGallery.tsx` (add Wave 3 keywords & 5 engine filter pills)
- Modify: `apps/h5-player/src/components/SkinPreviewDrawer.tsx` (add 3 dedicated presets each for `slot-machine`, `shake-gift`, `fortune-stick`, `dice-bobing`, `whack-mole`)
- Modify: `apps/h5-player/src/components/MarketingHome.tsx` (dynamic engine count instead of hardcoded `5 大自研互动游戏引擎`)
- Modify: `apps/api/test/api.test.ts` (update sorted seeded list to 15 IDs)
- Modify: `apps/h5-player/test/page-registry.test.ts` (assert 15 registered bespoke pages)
- Modify: `apps/h5-player/test/review-fixes.test.ts` (assert valid `SkinPreviewDrawer` presets for all 5 Wave 3 engines + `whack-mole` `visibility: hidden` & `aria-hidden`)

- [ ] **Step 1: Update Workbench metadata, presets, `MarketingHome.tsx`, and test suites**

Ensure zero overlap with `ext-shake-live`, every cover uses `assetUrl(...)`, and every preset key is declared in its engine manifest.

- [ ] **Step 2: Run full Wave 3 repository gate**

Run:
```bash
pnpm typecheck
pnpm test
pnpm build
pnpm game-cli validate --check-budget --strict-warnings
```
Expected: All exit `0`; `engines: 13, templates: 15, errors: 0, warnings: 0`, C-end JS gzip `< 150 KB`.

- [ ] **Step 3: Run live browser verification (`verify-h5-games`) across all 5 Wave 3 mobile pages (`390×844`) + desktop (`1280×860`) Workbench**

Capture `ready` + `result`/`revealed` (for the 4 new lottery games) and `ready` + `playing` (for `whack-mole`), plus desktop Workbench gallery (15 real games) and `SkinPreviewDrawer` preset hot-reload on one new Wave 3 engine. Confirm `browser errors` = `0`. Visually inspect ALL captured screenshots via `read_file` and fix any visual overlap/clipping immediately. Run mandatory `cleanup`.

- [ ] **Step 4: Commit Wave 3 Workbench wiring & tests**

```bash
git add apps/h5-player/src/saas-assets.ts apps/h5-player/src/components/ apps/api/test/api.test.ts apps/h5-player/test/
git commit -m "feat(workbench): wire Wave 3 games into 15-game gallery, skin presets, and tests"
```

---

## WAVE 4 — Games 16–20 (`money-count`, `claw-crane`, `piano-tiles`, `merge-2048`, `match-three`)

### Task 9: Wave 4 Nano Banana Artwork Kit (19 Assets)

**Files:**
- Create: `apps/h5-player/public/assets/nano-banana/{money-count,claw-crane,piano-tiles,merge-2048,match-three}-stage-bg.jpg`
- Create: `apps/h5-player/public/assets/saas/cover-{money-count,claw-crane,piano-tiles,merge-2048,match-three}.jpg`
- Create: `apps/h5-player/public/assets/nano-banana/{prop-banknote-100,sprite-plush-bear,sprite-plush-koi,sprite-plush-star}.png`
- Create: `apps/h5-player/public/assets/nano-banana/tile-m3-{1,2,3,4,5}.jpg`

**Interfaces:**
- Produces all 19 verified asset files referenced by Wave 4 templates, pages, and `saas-assets.ts`.

- [ ] **Step 1: Generate 5 Wave 4 9:16 stage backgrounds via `image-generator` (≤ 2 concurrent) & resize to `540×960` JPEG**

`money-count-stage-bg.jpg` (retro cream-gold sunburst with flying coins), `claw-crane-stage-bg.jpg` (pop-comic cobalt-blue & white arcade cabinet room), `piano-tiles-stage-bg.jpg` (dreamy lavender-to-sky-blue rhythm stage), `merge-2048-stage-bg.jpg` (bright sky-blue & sunshine-yellow soft geometric puzzle backdrop), `match-three-stage-bg.jpg` (rainbow pastel sky & candy meadow).

- [ ] **Step 2: Generate 5 Wave 4 3:4 Workbench covers via `image-generator` (≤ 2 concurrent) & resize to `420×560` JPEG**

`cover-money-count.jpg`, `cover-claw-crane.jpg`, `cover-piano-tiles.jpg`, `cover-merge-2048.jpg`, `cover-match-three.jpg`.

- [ ] **Step 3: Generate 4 transparent PNG props/sprites (`prop-banknote-100.png`, `sprite-plush-bear.png`, `sprite-plush-koi.png`, `sprite-plush-star.png`) + 5 square `128×128` 3D tile icons (`tile-m3-{1..5}.jpg`: cute bunny, chick, panda, kitty, star-candy)**

Run `process_assets.py cutout-png` on the 4 PNGs and `resize-jpg 128 128` on the 5 tile icons.

- [ ] **Step 4: Visually inspect ALL 19 processed Wave 4 images via `read_file` & verify alpha corners = `0` on all 4 PNGs**

- [ ] **Step 5: Commit Wave 4 assets**

```bash
git add apps/h5-player/public/assets/nano-banana/ apps/h5-player/public/assets/saas/
git commit -m "feat(assets): add Wave 4 Nano Banana backgrounds, covers, plushies, banknote, and match-three tiles"
```

---

### Task 10: Engine 14 — `money-count` (Package, Template, Tests & Bespoke Page)

**Files:**
- Create: `packages/games/money-count/{package.json,tsconfig.json,src/{manifest.ts,controller.ts,view.ts,index.ts},test/money-count.test.ts}`
- Create: `templates/act-money-count.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-money-count": "workspace:*"`)
- Create: `apps/h5-player/src/pages/money-count/{meta.ts,index.tsx,money-count.css}`

**Interfaces:**
- Produces `@h5-games/game-money-count` (`moneyCountManifest`, `moneyCountEngineParamsSchema`, `engineParamsSchema`, `moneyCountModule`, `MoneyCountController`).
- Produces `apps/h5-player/src/pages/money-count/` (`activityIds: ["act-money-count"]`, `engineIds: ["money-count"]`).

- [ ] **Step 1: Scaffold with `pnpm game-cli new-game --id money-count --name "手速数钱" --mode score --renderer dom` and write failing tests in `packages/games/money-count/test/money-count.test.ts`**

Test assertions:
- Manifest & strict `engineParamsSchema` (`{ pointsPerNote: 5..20, minSwipePx: 18..60 }`) with slots `banknoteImage`, `billLabel`.
- `MoneyCountController`: counting notes increments `notesCount`, cosmetic `cashAmount = notesCount * 100`, and canonical `score` by `pointsPerNote` (`+10`), clamping strictly at `<= 2000` even after 250 rapid swipes (Review Focus #2); ignores swipes while paused/idle; emits `finish` with real `durationMs >= 1500` when timer expires.
- `createMoneyCountView`: firing `"error"` on `banknoteImg` hides it and shows the styled CSS banknote fallback (Review Focus #5).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-money-count test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts` in `packages/games/money-count/src/`**

- `view.ts`: stacked festive banknote deck (`prop-banknote-100.png` + CSS fallback) supporting upward pointer/touch swipe (`deltaY <= -minSwipePx`), tap-to-count, and `Space`/`ArrowUp` keyboard count, spawning flying bill animations and live `¥{cashAmount}` badge.

- [ ] **Step 4: Create `templates/act-money-count.json` and `apps/h5-player/src/pages/money-count/{meta.ts,index.tsx,money-count.css}`**

- `templates/act-money-count.json`: `gameDurationSec: 15`, `minScoreToDraw: 100`, `banknoteImage: "/assets/nano-banana/prop-banknote-100.png"`, `billLabel: "壹佰圆"`, `engineParams: { pointsPerNote: 10, minSwipePx: 28 }`.
- `pages/money-count/`: retro gold-crimson speed sprint page, hidden runtime wrapper with `visibility: hidden` + `aria-hidden={isReady}`.

- [ ] **Step 5: Link workspace & verify tests + typecheck**

Run: `pnpm install --offline` ; `pnpm --filter @h5-games/game-money-count test` ; `pnpm --filter @h5-games/game-money-count typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/games/money-count templates/act-money-count.json apps/h5-player/package.json apps/h5-player/src/pages/money-count pnpm-lock.yaml
git commit -m "feat(money-count): add money-count score engine, template, tests, and bespoke game page"
```

---

### Task 11: Engine 15 — `claw-crane` (Canvas 2D Package, Template, Tests & Bespoke Page)

**Files:**
- Create: `packages/games/claw-crane/{package.json,tsconfig.json,src/{manifest.ts,simulation.ts,renderer.ts,index.ts},test/claw-crane.test.ts}`
- Create: `templates/act-claw-crane.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-claw-crane": "workspace:*"`)
- Create: `apps/h5-player/src/pages/claw-crane/{meta.ts,index.tsx,claw-crane.css}`

**Interfaces:**
- Produces `@h5-games/game-claw-crane` (`clawCraneManifest`, `clawCraneEngineParamsSchema`, `engineParamsSchema`, `clawCraneModule`, `resolveClawCraneBackdropMode`, `shouldAssignClawRelativePosition`, simulation helpers).
- Produces `apps/h5-player/src/pages/claw-crane/` (`activityIds: ["act-claw-crane"]`, `engineIds: ["claw-crane"]`).

- [ ] **Step 1: Scaffold with `pnpm game-cli new-game --id claw-crane --name "欢乐娃娃机" --mode score --renderer canvas2d` and write failing tests in `packages/games/claw-crane/test/claw-crane.test.ts`**

Test assertions:
- Manifest (`renderer: "canvas2d"`, `mode: "score"`, `logicalWidth: 750`, `logicalHeight: 1000`) & strict `engineParamsSchema` (`{ bearPoints, koiPoints, starPoints, trolleySpeed }`) with slots `plushBearImage`, `plushKoiImage`, `plushStarImage`, `clawImage`.
- `resolveClawCraneBackdropMode(skin)` returns `"transparent"` when `bgImage` is non-empty and `"gradient"` when empty; `shouldAssignClawRelativePosition("absolute")` returns `false` and `"static"` returns `true` (Review Focus #4).
- Simulation: trolley sweeps left/right across bounds; triggering drop lowers claw -> intersects plushie -> closes prong -> lifts to top -> awards points (`bearPoints`/`koiPoints`/`starPoints`, clamped `<= 2000`, Review Focus #2) -> respawns pit plushie; empty drop returns smoothly without scoring; timer expiration emits `finished`.

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-claw-crane test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `simulation.ts`, `renderer.ts`, `index.ts` in `packages/games/claw-crane/src/`**

- Uses `@h5-games/canvas-kit` (`ViewportScaler`, `FixedTimestepLoop`, `AssetLoader`, `AudioController`), checks `getComputedStyle(container).position` before setting `"relative"`, keeps canvas transparent when `bgImage` is non-empty (edge-to-edge full physical canvas gradient when `bgImage` is `""`), renders transparent plushie sprites with `computeContainRect` + vector fallback if images fail to load, and binds tap / `Space` / bottom drop button to drop the claw.

- [ ] **Step 4: Create `templates/act-claw-crane.json` and `apps/h5-player/src/pages/claw-crane/{meta.ts,index.tsx,claw-crane.css}`**

- `templates/act-claw-crane.json`: `gameDurationSec: 30`, `minScoreToDraw: 30`, plushie PNG sprites wired (`clawImage: ""`), `engineParams: { bearPoints: 15, koiPoints: 30, starPoints: 10, trolleySpeed: 280 }`.
- `pages/claw-crane/`: cobalt-blue comic arcade cover with translucent background over live Canvas `stage-host` (matching `redpacket-rain` / `mooncake-rain` per Design Decision #5), live top HUD on `playing`, and explicit `"👇 点击下爪"` bottom hint during play.

- [ ] **Step 5: Link workspace & verify tests + typecheck**

Run: `pnpm install --offline` ; `pnpm --filter @h5-games/game-claw-crane test` ; `pnpm --filter @h5-games/game-claw-crane typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/games/claw-crane templates/act-claw-crane.json apps/h5-player/package.json apps/h5-player/src/pages/claw-crane pnpm-lock.yaml
git commit -m "feat(claw-crane): add claw-crane Canvas2D score engine, template, tests, and bespoke game page"
```

---

### Task 12: Engine 16 — `piano-tiles` (Package, Template, Tests & Bespoke Page)

**Files:**
- Create: `packages/games/piano-tiles/{package.json,tsconfig.json,src/{manifest.ts,controller.ts,view.ts,index.ts},test/piano-tiles.test.ts}`
- Create: `templates/act-piano-tiles.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-piano-tiles": "workspace:*"`)
- Create: `apps/h5-player/src/pages/piano-tiles/{meta.ts,index.tsx,piano-tiles.css}`

**Interfaces:**
- Produces `@h5-games/game-piano-tiles` (`pianoTilesManifest`, `pianoTilesEngineParamsSchema`, `engineParamsSchema`, `pianoTilesModule`, `PianoTilesController`).
- Produces `apps/h5-player/src/pages/piano-tiles/` (`activityIds: ["act-piano-tiles"]`, `engineIds: ["piano-tiles"]`).

- [ ] **Step 1: Scaffold with `pnpm game-cli new-game --id piano-tiles --name "别踩白块儿" --mode score --renderer dom` and write failing tests in `packages/games/piano-tiles/test/piano-tiles.test.ts`**

Test assertions:
- Manifest & strict `engineParamsSchema` (`{ pointsPerTile: 5..20, wrongTilePenalty: 5..20 }`) with slots `tileColor`, `wrongFlashColor`.
- `PianoTilesController`: 4-lane × 5-row queue with exactly 1 active target tile per row; tapping active bottom-row lane advances rows, adds `pointsPerTile` (+5 streak bonus every 5 hits), clamped `<= 2000`; tapping a white lane applies `-wrongTilePenalty` (floored at `0`), resets combo to `0`, and keeps the session running (never prematurely ending in `< 1500 ms`, Review Focus #2); finishes cleanly when countdown hits `0`.

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-piano-tiles test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts` in `packages/games/piano-tiles/src/`**

- `view.ts`: glossy 4-column pastel rhythm lane board with tactile tap ripples, active-row pulse guide, red flash on white-tile tap, and `D/F/J/K` keyboard support; transparent outer wrapper when `bgImage` is non-empty.

- [ ] **Step 4: Create `templates/act-piano-tiles.json` and `apps/h5-player/src/pages/piano-tiles/{meta.ts,index.tsx,piano-tiles.css}`**

- `templates/act-piano-tiles.json`: `gameDurationSec: 20`, `minScoreToDraw: 80`, `engineParams: { pointsPerTile: 10, wrongTilePenalty: 10 }`.
- `pages/piano-tiles/`: dreamy lavender-sky rhythm cover + hidden runtime wrapper (`visibility: hidden` + `aria-hidden={isReady}`, Review Focus #5).

- [ ] **Step 5: Link workspace & verify tests + typecheck**

Run: `pnpm install --offline` ; `pnpm --filter @h5-games/game-piano-tiles test` ; `pnpm --filter @h5-games/game-piano-tiles typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/games/piano-tiles templates/act-piano-tiles.json apps/h5-player/package.json apps/h5-player/src/pages/piano-tiles pnpm-lock.yaml
git commit -m "feat(piano-tiles): add piano-tiles score engine, template, tests, and bespoke game page"
```

---

### Task 13: Engine 17 — `merge-2048` (Package, Template, Tests & Bespoke Page)

**Files:**
- Create: `packages/games/merge-2048/{package.json,tsconfig.json,src/{manifest.ts,controller.ts,view.ts,index.ts},test/merge-2048.test.ts}`
- Create: `templates/act-merge-2048.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-merge-2048": "workspace:*"`)
- Create: `apps/h5-player/src/pages/merge-2048/{meta.ts,index.tsx,merge-2048.css}`

**Interfaces:**
- Produces `@h5-games/game-merge-2048` (`merge2048Manifest`, `merge2048EngineParamsSchema`, `engineParamsSchema`, `merge2048Module`, `Merge2048Controller`, `slideBoard`).
- Produces `apps/h5-player/src/pages/merge-2048/` (`activityIds: ["act-merge-2048"]`, `engineIds: ["merge-2048"]`).

- [ ] **Step 1: Scaffold with `pnpm game-cli new-game --id merge-2048 --name "2048 合成挑战" --mode score --renderer dom` and write failing tests in `packages/games/merge-2048/test/merge-2048.test.ts`**

Test assertions:
- Manifest & strict `engineParamsSchema` (`{ targetTile: 64..2048 }`, NO `roundDurationSec` — authoritative duration comes from `activity.rules.gameDurationSec`) with slots `boardBg`, `tileAccent`.
- `slideBoard(grid, direction)`: deterministic 4-direction sliding & single-merge-per-tile-per-move rules (`[2,2,4,0]` left -> `[4,4,0,0]`, `[2,2,2,2]` left -> `[4,4,0,0]`).
- `Merge2048Controller`: each merge adds `Math.max(2, Math.round(mergedValue / 2))` clamped `<= 2000`; reaching `targetTile` (`256`) awards one-time `+100` milestone bonus (clamped `<= 2000`) and continues timer; board deadlock with `elapsedMs < 1600` clears 2 lowest tiles so game never finishes prematurely below `MIN_SCORING_DURATION_MS`, while deadlock with `elapsedMs >= 1600` finishes cleanly (Review Focus #2).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-merge-2048 test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts` in `packages/games/merge-2048/src/`**

- `view.ts`: crisp beveled 4×4 colored number tile grid supporting touch/pointer directional swipe, Arrow/WASD keys, and compact on-screen directional buttons for effortless mouse/desktop play; milestone toast banner when `targetTile` is reached.

- [ ] **Step 4: Create `templates/act-merge-2048.json` and `apps/h5-player/src/pages/merge-2048/{meta.ts,index.tsx,merge-2048.css}`**

- `templates/act-merge-2048.json`: `gameDurationSec: 45`, `minScoreToDraw: 80`, `engineParams: { targetTile: 256 }`.
- `pages/merge-2048/`: bright pastel sky-blue & sunshine-yellow puzzle cover + hidden runtime wrapper (`visibility: hidden` + `aria-hidden={isReady}`, Review Focus #5).

- [ ] **Step 5: Link workspace & verify tests + typecheck**

Run: `pnpm install --offline` ; `pnpm --filter @h5-games/game-merge-2048 test` ; `pnpm --filter @h5-games/game-merge-2048 typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/games/merge-2048 templates/act-merge-2048.json apps/h5-player/package.json apps/h5-player/src/pages/merge-2048 pnpm-lock.yaml
git commit -m "feat(merge-2048): add merge-2048 score engine, template, tests, and bespoke game page"
```

---

### Task 14: Engine 18 — `match-three` (Package, Template, Tests & Bespoke Page)

**Files:**
- Create: `packages/games/match-three/{package.json,tsconfig.json,src/{manifest.ts,controller.ts,view.ts,index.ts},test/match-three.test.ts}`
- Create: `templates/act-match-three.json`
- Modify: `apps/h5-player/package.json` (add `"@h5-games/game-match-three": "workspace:*"`)
- Create: `apps/h5-player/src/pages/match-three/{meta.ts,index.tsx,match-three.css}`

**Interfaces:**
- Produces `@h5-games/game-match-three` (`matchThreeManifest`, `matchThreeEngineParamsSchema`, `engineParamsSchema`, `matchThreeModule`, `MatchThreeController`, `findMatches`, `hasAnyValidSwap`).
- Produces `apps/h5-player/src/pages/match-three/` (`activityIds: ["act-match-three"]`, `engineIds: ["match-three"]`).

- [ ] **Step 1: Scaffold with `pnpm game-cli new-game --id match-three --name "疯狂消消乐" --mode score --renderer dom` and write failing tests in `packages/games/match-three/test/match-three.test.ts`**

Test assertions:
- Manifest & strict `engineParamsSchema` (`{ gridSize: 6, matchPoints: 10..30 }`) with 5 explicit `type: "image"` slots (`tile1Image`, `tile2Image`, `tile3Image`, `tile4Image`, `tile5Image`) + `boardBg`.
- `findMatches(board, 6)` detects horizontal and vertical 3+/4+/5+ matches accurately.
- `MatchThreeController`: initial board has 0 pre-existing matches and at least 1 valid swap; invalid non-matching swap reverts cleanly with 0 score; valid swap clears matches, cascades gravity & refill, increments score/combo clamped `<= 2000` (Review Focus #2), and auto-reshuffles if board enters zero-valid-swap state.
- `createMatchThreeView`: firing `"error"` on a tile `<img>` hides the `<img>` and displays a colorful emoji fallback (`🐰` / `🐥` / `🐼` / `🐱` / `⭐`) cleanly (Review Focus #5).

- [ ] **Step 2: Run test to verify failure**

Run: `pnpm --filter @h5-games/game-match-three test`
Expected: FAIL.

- [ ] **Step 3: Implement `manifest.ts`, `controller.ts`, `view.ts`, `index.ts` in `packages/games/match-three/src/`**

- `view.ts`: 6×6 glossy candy-pet tile grid rendering `tile1Image`..`tile5Image` with clean `error` emoji fallbacks, tap-tap or drag-adjacent swap interaction, selection ring, clear pop animation, and full listener cleanup on `destroy()`.

- [ ] **Step 4: Create `templates/act-match-three.json` and `apps/h5-player/src/pages/match-three/{meta.ts,index.tsx,match-three.css}`**

- `templates/act-match-three.json`: `gameDurationSec: 40`, `minScoreToDraw: 75`, `tile1Image`..`tile5Image` wired to `/assets/nano-banana/tile-m3-{1..5}.jpg`, `engineParams: { gridSize: 6, matchPoints: 15 }`.
- `pages/match-three/`: rainbow pastel sky candy cover + hidden runtime wrapper (`visibility: hidden` + `aria-hidden={isReady}`, Review Focus #5).

- [ ] **Step 5: Link workspace & verify tests + typecheck**

Run: `pnpm install --offline` ; `pnpm --filter @h5-games/game-match-three test` ; `pnpm --filter @h5-games/game-match-three typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/games/match-three templates/act-match-three.json apps/h5-player/package.json apps/h5-player/src/pages/match-three pnpm-lock.yaml
git commit -m "feat(match-three): add match-three score engine, template, tests, and bespoke game page"
```

---

### Task 15: Wave 4 Workbench 20-Game Wiring, Full Quality Gate & Live Browser E2E Proof

**Files:**
- Modify: `apps/h5-player/src/saas-assets.ts` (add 5 Wave 4 activities/engines using `assetUrl(...)`)
- Modify: `apps/h5-player/src/components/ActivityGallery.tsx` (add Wave 4 keywords & 5 engine filter pills — 18 engines total)
- Modify: `apps/h5-player/src/components/SkinPreviewDrawer.tsx` (add 3 dedicated presets each for `money-count`, `claw-crane`, `piano-tiles`, `merge-2048`, `match-three`)
- Modify: `apps/api/test/api.test.ts` (update sorted seeded list to all 20 IDs)
- Modify: `apps/h5-player/test/page-registry.test.ts` (assert all 20 bespoke pages register & resolve cleanly)
- Modify: `apps/h5-player/test/review-fixes.test.ts` (assert valid `SkinPreviewDrawer` presets for all 10 new engines + `visibility: hidden` & `aria-hidden` across all 6 DOM score pages: `quiz`, `whack-mole`, `money-count`, `piano-tiles`, `merge-2048`, `match-three`)

- [ ] **Step 1: Wire Wave 4 into Workbench (`saas-assets.ts`, `ActivityGallery.tsx`, `SkinPreviewDrawer.tsx`) and update all 3 test suites**

- [ ] **Step 2: Run full 20-game repository gate**

Run:
```bash
pnpm typecheck
pnpm test
pnpm build
pnpm game-cli validate --check-budget --strict-warnings
```
(And run `REQUIRE_DOCKER_DB=1 pnpm test` if Docker PostgreSQL + Redis are available; otherwise label explicitly as memory-only and flag pre-merge Docker run.)
Expected: Exit `0`; `engines: 18, templates: 20, errors: 0, warnings: 0`, C-end JS gzip `< 150 KB`.

- [ ] **Step 3: Run live browser verification (`verify-h5-games`) across all 5 Wave 4 mobile pages (`390×844`) + desktop (`1280×860`) 20-game Workbench**

For each of the 5 Wave 4 score pages (`act-money-count`, `act-claw-crane`, `act-piano-tiles`, `act-merge-2048`, `act-match-three`):
- Capture `ready` cover AND live `playing` screenshot after clicking `[data-testid='score-start-btn']` (confirming `data-shell-state='playing'`, clean HUD, crisp Canvas plushies on `claw-crane` with zero seam, crisp 3D tiles on `match-three`, readable banknote/tiles/2048 boards).
- Verify desktop `/workbench.html` displays all 20 real playable activities (`activity-card-act-match-three` visible), open a Wave 4 activity, open `SkinPreviewDrawer`, click `skin-preset-0`, verify `skin-sent-count` increments to `1`.
- Confirm `browser errors` = `0`, visually inspect ALL captured screenshots via `read_file`, fix any visual issues immediately, and run mandatory `cleanup`.

- [ ] **Step 4: Commit Wave 4 Workbench wiring & tests**

```bash
git add apps/h5-player/src/saas-assets.ts apps/h5-player/src/components/ apps/api/test/api.test.ts apps/h5-player/test/
git commit -m "feat(workbench): wire Wave 4 games into 20-game gallery, skin presets, and tests"
```
