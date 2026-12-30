# H5 Marketing Games — Batch 2 Expansion: 10 New Fanke-Classic Games, Engines, Nano Banana Art & Bespoke Pages

**Date:** 2026-12-30  
**Scope:** Expand the H5 marketing game library from **10 games (8 engines)** to **20 games (18 engines)** under **Approach A**: 10 new independent game engines, 10 standalone lazy-loaded per-game Pages, 10 activity templates, ~34 new Nano Banana artworks, and full Workbench Gallery + Skin Preview wiring—delivered cleanly in **Wave 3 (5 games)** and **Wave 4 (5 games)**.  
**Visual Reference:** `https://hd.fkw.com/game.html` (凡科互动 — 纯抽奖、反应类、手速类、消除类、益智类).  
**Base Branch:** Fork `feat/game-ui-pages-batch2` from `feat/game-ui-pages` (HEAD `a331ccb`), building directly on the Batch 1 lazy page registry, `GamePageHost` / `GamePageFrame`, 12 Nano Banana 3D prize icons, and `@h5-games/shell` upgrades.

---

## 1. Intent & Why

Batch 1 (`feat/game-ui-pages`) established the lazy-loaded per-game page architecture (`apps/h5-player/src/pages/<slug>/`), unified 3D prize icons, and 10 bespoke marketing game pages (7 lottery + 3 score). However, compared with mature H5 marketing libraries like 凡科互动 (`https://hd.fkw.com/game.html`), several high-converting signature formats are still missing:
- **Classic instant-win lottery spectacles:** Slot Machine (老虎机), Shake-to-Win (摇一摇), Fortune Stick Cylinder (幸运上上签), and Dice BoBing (博饼掷骰).
- **High-engagement timed score / reaction / speed / puzzle games:** Whack-a-Mole (打地鼠), Rapid Money Counting (手速数钱), Claw Crane (欢乐娃娃机), Don't Tap the White Tile (别踩白块儿), 2048 Merge (2048 合成挑战), and Match-3 (疯狂消消乐).

Adding these 10 independent games brings the platform to a **20-game, 18-engine** showcase covering every major H5 marketing category while keeping C-end `index.html` initial JS gzip far below the `150 KB` guardrail via Vite `import.meta.glob` lazy page & engine code splitting.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **10 new independent engines & bespoke lazy-loaded Pages**, split cleanly into two verifiable waves:
  - **Wave 3 (Games 11–15 — 4 Classic Lottery + 1 Reaction Score):**
    1. `slot-machine` (`act-slot-machine` · 幸运老虎机) — `lottery` · `dom`
    2. `shake-gift` (`act-shake-gift` · 摇一摇送好礼) — `lottery` · `dom`
    3. `fortune-stick` (`act-fortune-stick` · 幸运上上签) — `lottery` · `dom`
    4. `dice-bobing` (`act-dice-bobing` · 幸运博饼掷骰) — `lottery` · `dom`
    5. `whack-mole` (`act-whack-mole` · 欢乐打地鼠) — `score` · `dom`
  - **Wave 4 (Games 16–20 — 5 Classic Arcade / Speed / Puzzle Score):**
    6. `money-count` (`act-money-count` · 手速数钱) — `score` · `dom`
    7. `claw-crane` (`act-claw-crane` · 欢乐娃娃机) — `score` · `canvas2d` (`@h5-games/canvas-kit`)
    8. `piano-tiles` (`act-piano-tiles` · 别踩白块儿) — `score` · `dom`
    9. `merge-2048` (`act-merge-2048` · 2048 合成挑战) — `score` · `dom`
    10. `match-three` (`act-match-three` · 疯狂消消乐) — `score` · `dom`
- **Dedicated Nano Banana art kit (~34 assets)** across all 10 games:
  - 10 bespoke 9:16 stage backgrounds (`apps/h5-player/public/assets/nano-banana/<slug>-stage-bg.jpg`)
  - 10 bespoke 3:4 Workbench gallery covers (`apps/h5-player/public/assets/saas/cover-<slug>.jpg`)
  - ~14 bespoke transparent PNG interactive props/sprites (processed via offline Pillow chroma-cutout script in conversation scratch dir — never committed to repo) so floating sprites/props have clean alpha edges.
  - Reuse the 12 unified 3D Nano Banana prize icons (`prize-*.jpg`) across all 10 new templates (0 `data:image/svg+xml` placeholders).
- **Full Workbench integration:**
  - All 20 playable activities listed in `ActivityGallery.tsx` with updated hot keywords and engine filter pills; remove the overlapping `ext-shake-live` showcase card from `SHOWCASE_EXTENSION_CARDS` once real `act-shake-gift` ships (leaving only non-overlapping `ext-flash-coupon` and `ext-brand-checkin`).
  - Dedicated engine-specific presets (3 per engine, strictly using declared canonical/manifest skin keys) in `SkinPreviewDrawer.tsx` for all 10 new engines.
  - Dynamic engine count in `MarketingHome.tsx` (eliminating the stale `5 大自研互动游戏引擎` copy).
- **Zero regressions & full verification:** Every wave ends with `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm game-cli validate --check-budget --strict-warnings`, and live browser screenshot proof + visual inspection via `verify-h5-games`.

### Non-Goals
- No changes to `@h5-games/api` HTTP endpoints, draw settlement protocol, HMAC signed participant auth, rate limiting, or anti-cheat score thresholds (`MIN_SCORING_DURATION_MS = 1500`, `MAX_PLAUSIBLE_SCORE = 2000`, `MAX_CLIENT_DURATION_DRIFT_MS = 5000`).
- No changes to `@h5-games/contract` `GameEvent` or `ShellCommand` unions—all 10 engines fit cleanly into the existing `lottery` (`draw_request` / `reveal_draw` / `reveal_complete`) and `score` (`progress` / `score` / `finish`) runtime contracts.
- *Builder-review call (`@h5-games/shell` modal pause & dropped-draw reset):* Extend `packages/shell/src/use-activity-controller.ts` cleanly in Wave 3 so (a) opening any shell modal (`kitTab !== null`, `prize_result`, or error modal) calls `runtime.pause()` and closing calls `runtime.resume()`, and (b) any `draw_request` dropped because the shell is non-ready, busy, or has an open modal invokes `runtime.reset()` instead of silently dropping. This guarantees `shake-gift`'s `devicemotion` listener (and any future motion/keyboard trigger) can never permanently lock a lottery runtime behind a modal.
- No native app bridge additions for accelerometer permissions—`shake-gift` attaches a passive `devicemotion` listener where no OS prompt is required, keeps the primary CTA and centerpiece click 100% frictionless (never blocked by an OS permission dialog), and renders an optional subtle `"开启摇一摇体感"` button only when iOS 13+ `DeviceMotionEvent.requestPermission` is present.
- No external MP3 sound files or new npm runtime/test dependencies (`pnpm-lock.yaml` only adds workspace package links for the 10 new `@h5-games/game-*` packages).

### Anti-Goals
- Exceeding C-end `index.html` initial JS gzip budget (`150 KB`) or importing Workbench modules into `index.html` / `src/pages/**`.
- Letting any score engine emit `score > 2000` or finish with `score > 0` in `< 1500 ms` (which triggers server-side anti-cheat `400 BAD_REQUEST` in `apps/api/src/domain/session.ts`).
- Rendering broken image boxes when any prop or prize `<img>` fails to load (every `<img>` in every new engine view MUST attach an `error` listener degrading to a clean CSS/emoji fallback, and clean up listeners on `destroy()`).
- Leaving interactive DOM score-game runtime stages tab-focusable behind ready cover overlays (every DOM score page—`whack-mole`, `money-count`, `piano-tiles`, `merge-2048`, `match-three`—MUST apply `visibility: hidden` + `aria-hidden={isReady}` on the hidden runtime wrapper while `isReady` is true; Canvas-only `claw-crane` keeps its non-focusable canvas visible behind a translucent cover like `redpacket-rain` and `mooncake-rain`).
- Introducing legacy skin keys (`primaryColor`, `themeSecondary`, `buttonLabel`, `SLOT_ALIASES`), forbidden game imports (`@h5-games/shell`, `@h5-games/host-bridge`, `@h5-games/api`), or direct network calls (`fetch`, `XMLHttpRequest`, `WebSocket`) inside `packages/games/*`.

---

## 3. Repository Constraints & Guardrails

All guardrails from [AGENTS.md](file:///d:/CoolfishAi/h5-games/AGENTS.md) apply strictly:
- `pnpm typecheck` passes across all workspace packages (15 -> 20 in Wave 3 -> 25 in Wave 4).
- `REQUIRE_DOCKER_DB=1 pnpm test` passes when Docker PostgreSQL 16 + Redis 7 are running (if Docker Desktop is offline during local execution, memory-store browser E2E must be explicitly labeled memory-store only and Docker gate flagged before merge).
- `pnpm build` succeeds cleanly.
- `pnpm game-cli validate --check-budget --strict-warnings` exits `0` with `0 errors, 0 warnings`:
  - `engines`: 13 after Wave 3, 18 after Wave 4.
  - `templates`: 15 after Wave 3, 20 after Wave 4.
  - C-end `index.html` initial JS gzip `< 150 KB`.
  - Every `packages/games/*` engine declared in `apps/h5-player/package.json`; Vite auto-discovers all engines and pages with zero manual `switch (engineId)` chains.
  - Every `/assets/...` URL referenced in `templates/*.json` exists on disk under `apps/h5-player/public/assets/`.
- Every bespoke game page exposes all `verify-h5-games` anchors: `activity-shell`, `data-shell-state`, `data-activity-id`, `data-engine-id`, `quota-pill`, `quota-remaining` (`X/Y`), `mute-btn`, `kit-trigger`, `stage-host`, `my-prizes-btn`, `leaderboard-btn`, plus `lottery-draw-btn` (lottery games) or `score-start-btn` (score games).

---

## 4. Approaches Considered

### Approach A (Selected): 10 Full Independent Engines, Delivered in 2 Verifiable Waves (Wave 3: 5 Games -> Wave 4: 5 Games)
- Build 10 distinct engines under `packages/games/{slot-machine,shake-gift,fortune-stick,dice-bobing,whack-mole,money-count,claw-crane,piano-tiles,merge-2048,match-three}`, each with its own strict manifest, pure controller/simulation state machine, view/renderer, unit tests, template JSON, Nano Banana art kit, bespoke lazy page, and Workbench skin presets.
- Execute **Wave 3** (5 games) to full green build/validate/browser screenshot proof before starting **Wave 4** (5 games).
- **Why Approach A wins:** Maximizes authentic gameplay diversity (reaches 18 distinct engines / 20 playable activities matching every top Fanke category) while keeping each wave small enough (~17 Nano Banana assets + 5 packages) for tight visual QC, clean commits, and manageable context.

### Approach B (Rejected): 6 New Engines + 4 Theme Reskins of Existing Engines
- Build only 6 new engines and cover the remaining 4 slots with reskinned templates/pages on existing engines (`quiz-standard`, `falling-catch`, `grid-lottery`, `scratch-card`).
- **Rejected because:** User chose Approach A to expand true playable mechanics across all 10 new games.

### Approach C (Rejected): All 10 New Engines in One Unsegmented Monolithic Pass
- Implement all 10 engines and ~34 Nano Banana assets before running browser visual verification.
- **Rejected because:** Visual/layout defects or Nano Banana rate-limit retries are far cheaper to catch and fix in two 5-game waves than in a 10-game monolith.

---

## 5. Detailed Design of the 10 New Games

### 5.1 Shared Contract & Engineering Standards (Apply to All 10 Engines)

1. **Pure State/Simulation Separation:** Every engine separates deterministic logic (`src/controller.ts` for lottery/DOM games, or `src/simulation.ts` for score/Canvas games) from DOM/Canvas rendering (`src/view.ts` / `src/renderer.ts`) so unit tests exercise all edge cases cleanly in Node without `jsdom`.
2. **Lottery Engine Lifecycle (`slot-machine`, `shake-gift`, `fortune-stick`, `dice-bobing`):**
   - States: `idle -> requesting -> animating -> revealed`.
   - Emits `{ kind: "draw_request", source: "wheel_spin" }` when triggered by either in-stage target interaction OR host page CTA (`startLotteryDraw()`).
   - **Double-click guard:** Ignores rapid taps while `requesting` or `animating` (no duplicate `draw_request`).
   - On `dispatch({ kind: "reveal_draw", prizeId, outcome })`: transitions to `animating`, runs deterministic visual reveal for `durationMs`, then transitions to `revealed` and emits `{ kind: "reveal_complete", prizeId }`.
   - **Direct re-draw from `revealed`:** After modal dismissal, tapping again directly enters `requesting` without requiring a manual reset click.
   - `reset()` clears all pending timers and returns to `idle`; `destroy()` removes all DOM/window listeners and clears timers.
3. **Score Engine Anti-Cheat & Lifecycle (`whack-mole`, `money-count`, `claw-crane`, `piano-tiles`, `merge-2048`, `match-three`):**
   - States: `idle -> running -> paused -> finished`.
   - `start()` resets score/combo/timer, begins active play, and emits `{ kind: "progress", remainingMs, elapsedMs, progress }` periodically (~4–5 Hz) and `{ kind: "score", score, delta, combo }` on every score change.
   - **Score clamping:** Every score update clamps to `[0, 2000]` (`MAX_PLAUSIBLE_SCORE = 2000` in `apps/api/src/domain/session.ts`) so no legitimate play can trigger server `400 BAD_REQUEST`.
   - **Duration anti-cheat safety:** All 6 score engines run on a fixed round timer (`15s`–`45s`) and emit `{ kind: "finish", score, durationMs, metrics }` when the countdown reaches `0` (using real elapsed wall-clock / fixed-step ms). For `merge-2048` (if board fills up early before timer expires), if `elapsedMs < 1600` and `score > 0`, auto-shuffle / continue or wait until `1600ms` before emitting `finish` so `serverElapsedMs >= 1500ms` is guaranteed. For `piano-tiles`, tapping a white tile applies a `-10` score penalty + red shake feedback (keeping score floored at `0`) instead of sub-1.5s instant termination.
   - `pause()` / `resume()` freeze and resume countdown timers cleanly; `reset()` and `destroy()` clean up every `requestAnimationFrame`, `setInterval`, `setTimeout`, and pointer/keyboard listener.
4. **Canonical Skin Tokens & Transparent Stage Mode:**
   - Every engine declares `themePrimary`, `accentColor`, `themeBgTop`, `themeBgBottom`, `bgImage`, plus engine-specific slots (canonical names only).
   - When `bgImage.trim().length > 0`, the engine's outer stage uses `background: transparent` so `GamePageFrame`'s full-bleed `bgImage` renders seamlessly with zero double-background seam; when `bgImage` is patched to `""` via `SkinPreviewDrawer`, both `GamePageFrame` and the engine fall back cleanly to the `themeBgTop -> themeBgBottom` gradient.
   - Every `<img>` created in engine views attaches an `error` listener degrading to a crisp styled CSS/emoji fallback (zero broken image icons) and removes listeners on `destroy()`.
5. **Bespoke Page Layout Rules:**
   - Lottery pages (`slot-machine`, `shake-gift`, `fortune-stick`, `dice-bobing`): distinct themed header (winner marquee + mute + `活动锦囊`), stylized title emblem, custom stage frame (`stage-host`), quota badge (`quota-pill` / `quota-remaining`), primary CTA (`lottery-draw-btn`), and 3-button bottom dock (`my-prizes-btn`, rules, `leaderboard-btn`).
   - Score pages (`whack-mole`, `money-count`, `claw-crane`, `piano-tiles`, `merge-2048`, `match-three`): full-bleed themed cover on `ready` (`score-start-btn`, quota/target pill, `kit-trigger`, `mute-btn`, `my-prizes-btn`, `leaderboard-btn`). The 5 DOM score pages hide their interactive `stage-host` via `visibility: hidden` + `aria-hidden={isReady}` while `isReady` is true; the Canvas-only `claw-crane` page keeps its non-focusable `<canvas>` stage visible behind a translucent ready cover (matching `redpacket-rain` and `mooncake-rain`). All 6 transition cleanly into a live top HUD (player score, combo badge, target score, countdown bar, mute toggle) during `playing`, and settling overlay on `settling`.

---

### 5.2 Wave 3 Roster (Games 11–15)

| # | Engine ID / Activity ID | Title & Theme | Mode / Renderer | Core Interactive Mechanic | Strict `engineParamsSchema` | Engine-Specific `skinSlots` (in addition to 4 canonical colors + `bgImage`) |
|---|---|---|---|---|---|---|
| 11 | `slot-machine` / `act-slot-machine` | **幸运老虎机** · 紫金星空霓虹街机 | `lottery` / `dom` | 3 vertical prize reels + clickable side lever + spin CTA; reels spin with staggered easing and lock onto winning 3-of-a-kind prize icon (on win) or mismatched icons (on miss). | `{ spinDurationMs: 1200..4500 }` | `centerButtonText`, `cabinetAccent` |
| 12 | `shake-gift` / `act-shake-gift` | **摇一摇送好礼** · 炫彩玫红派对礼盒 | `lottery` / `dom` | Center animated gift box & hand-held phone cue; attaches passive `devicemotion` acceleration trigger (silently ignored when paused/modal open via `@h5-games/shell` pause/resume + dropped-draw reset), optional iOS 13+ `"开启摇一摇体感"` opt-in badge when `requestPermission` exists, and instant click/CTA fallback; bursts confetti + floating prize preview on reveal. | `{ shakeDurationMs: 700..3000 }` | `centerButtonText`, `giftBoxImage` |
| 13 | `fortune-stick` / `act-fortune-stick` | **幸运上上签** · 国风朱红桃粉祈福签筒 | `lottery` / `dom` | Ornate bamboo cylinder (`签筒`) shakes vigorously on draw and pops out a glowing fortune stick displaying fortune tier (`上上签` / `大吉签` / `平安签`) + won prize thumbnail & blessing text. | `{ shakeDurationMs: 800..3200 }` | `centerButtonText`, `cylinderImage`, `stickImage` |
| 14 | `dice-bobing` / `act-dice-bobing` | **幸运博饼掷骰** · 暖红鎏金瓷碗六骰 | `lottery` / `dom` | 6 crisp 3D-styled dice tumble and bounce inside a traditional red-gold porcelain bowl; deterministically lands on a face combo matching outcome tier (e.g. `状元插金花` / `对堂` / `三红` / `一秀` / `再接再厉`) aligned with the server-authoritative draw outcome! | `{ rollDurationMs: 900..3500 }` | `centerButtonText`, `bowlImage` |
| 15 | `whack-mole` / `act-whack-mole` | **欢乐打地鼠** · 晴空草地卡通连击 | `score` / `dom` | 3×3 grassy burrow grid; regular moles (`+10`), golden crown moles (`+25`), and spiked helmet hazard moles (`-15`, combo reset) pop up dynamically during a `20s` round; tapping swings mallet + floating hit popup. | `{ gridSize: 9, molePoints: 5..30, goldenPoints: 15..50, hazardPenalty: 5..30, spawnIntervalMs: 350..1200 }` | `moleImage`, `goldenMoleImage`, `hazardMoleImage`, `malletImage` |

*Builder decision on `dice-bobing` fairness:* Like every lottery engine in `h5-games`, the server draw outcome (`win` vs `miss`, plus prize weight/tier) is strictly authoritative. `dice-bobing` maps the server's returned outcome cleanly to authentic BoBing dice combinations (`6` faces array, e.g., four `4`s for top prize, `1-2-3-4-5-6` for second tier, three `4`s for third tier, non-winning combo for `miss`) so the visual dice bowl always tells a coherent story without contradicting server truth.

---

### 5.3 Wave 4 Roster (Games 16–20)

| # | Engine ID / Activity ID | Title & Theme | Mode / Renderer | Core Interactive Mechanic | Strict `engineParamsSchema` | Engine-Specific `skinSlots` (in addition to 4 canonical colors + `bgImage`) |
|---|---|---|---|---|---|---|
| 16 | `money-count` / `act-money-count` | **手速数钱** · 复古鎏金爆屏钞票堆 | `score` / `dom` | Stacked festive `¥100` banknotes on a golden pedestal; players swipe upward (pointer/touch drag >= 28px) or rapid-tap / press `Space`/`ArrowUp` to flick bills flying off-screen during a `15s` sprint. Each note scores `+10` canonical points (cosmetic counter displays `¥{notes * 100}`), clamped `<= 2000`. | `{ pointsPerNote: 5..20, minSwipePx: 18..60 }` | `banknoteImage`, `billLabel` |
| 17 | `claw-crane` / `act-claw-crane` | **欢乐娃娃机** · 潮玩电蓝抓娃娃机 | `score` / `canvas2d` | `ViewportScaler` + `FixedTimestepLoop` + `AssetLoader` Canvas 2D arcade cabinet (`750×1000` logical); overhead claw trolley sweeps horizontally across a plushie pit (3 tiers: plush bear `+15`, golden koi `+30`, mini star `+10`); tapping canvas / drop button / `Space` drops the claw, grabs intersected plushie, and lifts it into the chute during a `30s` round. Preserves CSS `position: absolute` & transparent `bgImage` backdrop (using Batch 1 `falling-catch` lessons!). | `{ bearPoints: 10..30, koiPoints: 20..50, starPoints: 5..20, trolleySpeed: 180..480 }` | `plushBearImage`, `plushKoiImage`, `plushStarImage`, `clawImage` |
| 18 | `piano-tiles` / `act-piano-tiles` | **别踩白块儿** · 梦幻紫蓝四轨极速节奏 | `score` / `dom` | 4-column lane board with 5 visible rows; player taps the highlighted dark/colored note tile in the active bottom row (or keys `D/F/J/K`) to advance the grid rapidly during a `20s` sprint (`+10` per hit, combo bonus `+5` every 5-streak); tapping a white tile triggers red flash + `-10` penalty (floored at `0`, combo reset) without premature `< 1.5s` finish. | `{ pointsPerTile: 5..20, wrongTilePenalty: 5..20 }` | `tileColor`, `wrongFlashColor` |
| 19 | `merge-2048` / `act-merge-2048` | **2048 合成挑战** · 晴空暖黄益智数字方阵 | `score` / `dom` | Classic 4×4 directional swipe / arrow-key (`ArrowUp/Down/Left/Right`) + on-screen D-pad fallback number merger using authoritative `activity.rules.gameDurationSec` (`45s`); each merge awards `Math.max(2, Math.round(mergedValue / 2))` points (clamped `<= 2000`); reaching `targetTile` (default `256`) awards a celebratory milestone badge + one-time `+100` bonus (clamped `<= 2000`) while continuing play until timer expires; if board fills early and `elapsedMs >= 1600`, auto-finishes cleanly (if `< 1600ms`, clears 2 low tiles so play continues past anti-cheat minimum). | `{ targetTile: 64..2048 }` | `boardBg`, `tileAccent` |
| 20 | `match-three` / `act-match-three` | **疯狂消消乐** · 彩虹糖果萌宠三消 | `score` / `dom` | 6×6 grid of 5 vibrant Nano Banana 3D candy/pet icons (swap two adjacent tiles via tap-tap or swipe); valid 3+ horizontal/vertical matches clear with cascade refill and score `+15` per 3-match (`+10` per extra tile + cascade combo bonus, clamped `<= 2000`) during `activity.rules.gameDurationSec` (`40s`); auto-reshuffles deterministically if zero valid swaps remain. | `{ gridSize: 6, matchPoints: 10..30 }` | `boardBg`, `tile1Image`, `tile2Image`, `tile3Image`, `tile4Image`, `tile5Image` |

---

### 5.4 Nano Banana Artwork Manifest (~34 Assets Total)

All assets are generated via `image-generator` (Nano Banana) throttled to **≤ 2 concurrent calls** (avoiding 429 rate limits) and post-processed via our existing offline Pillow scratch helper (`process_assets.py` — progressive JPEG for backgrounds/covers, border+global chroma cutout RGBA PNG for floating props/sprites, verified visually via `read_file`).

**Wave 3 Assets (16 images):**
- **5 Stage Backgrounds (`540×960` JPEG, `apps/h5-player/public/assets/nano-banana/`):**
  - `slot-machine-stage-bg.jpg`, `shake-gift-stage-bg.jpg`, `fortune-stick-stage-bg.jpg`, `dice-bobing-stage-bg.jpg`, `whack-mole-stage-bg.jpg`
- **5 Workbench Covers (`420×560` JPEG, `apps/h5-player/public/assets/saas/`):**
  - `cover-slot-machine.jpg`, `cover-shake-gift.jpg`, `cover-fortune-stick.jpg`, `cover-dice-bobing.jpg`, `cover-whack-mole.jpg`
- **6 Transparent Props/Sprites (RGBA PNG, `apps/h5-player/public/assets/nano-banana/`):**
  - `prop-shake-giftbox.png` (festive ribbon gift box popping golden stars)
  - `prop-fortune-cylinder.png` (ornate red-gold bamboo fortune cylinder)
  - `prop-bobing-bowl.png` (top-angled crimson-gold porcelain BoBing bowl)
  - `sprite-mole-normal.png` (cute smiling 3D cartoon mole)
  - `sprite-mole-golden.png` (golden crown VIP mole holding gold coin)
  - `sprite-mole-hazard.png` (mischievous mole wearing dark spiked helmet)

**Wave 4 Assets (19 images — 35 new Batch 2 assets total):**
- **5 Stage Backgrounds (`540×960` JPEG, `apps/h5-player/public/assets/nano-banana/`):**
  - `money-count-stage-bg.jpg`, `claw-crane-stage-bg.jpg`, `piano-tiles-stage-bg.jpg`, `merge-2048-stage-bg.jpg`, `match-three-stage-bg.jpg`
- **5 Workbench Covers (`420×560` JPEG, `apps/h5-player/public/assets/saas/`):**
  - `cover-money-count.jpg`, `cover-claw-crane.jpg`, `cover-piano-tiles.jpg`, `cover-merge-2048.jpg`, `cover-match-three.jpg`
- **9 Props / Sprites / Tile Icons (`apps/h5-player/public/assets/nano-banana/`):**
  - `prop-banknote-100.png` (transparent PNG: festive pink-gold stylized `100` lucky banknote for `money-count`)
  - `sprite-plush-bear.png`, `sprite-plush-koi.png`, `sprite-plush-star.png` (3 transparent PNG 3D plushies for `claw-crane`)
  - `tile-m3-1.jpg`, `tile-m3-2.jpg`, `tile-m3-3.jpg`, `tile-m3-4.jpg`, `tile-m3-5.jpg` (5 square `128×128` 3D cute pet/candy tile icons for `match-three`, wired to explicit `type: "image"` slots `tile1Image`..`tile5Image` so `game-cli validate` verifies every file on disk)

---

### 5.5 Template & Activity Parameters Summary

All 10 new templates under `templates/act-<id>.json`:
- `status: "active"`, `startsAt: "2026-01-01T00:00:00+08:00"`, `endsAt: "2028-12-31T23:59:59+08:00"`, `maxPlaysPerDay: 5`.
- Score games set realistic `gameDurationSec` (`15`–`45`) and achievable `minScoreToDraw`:
  - `act-whack-mole`: `20s`, `minScoreToDraw: 60`
  - `act-money-count`: `15s`, `minScoreToDraw: 100` (10 bills)
  - `act-claw-crane`: `30s`, `minScoreToDraw: 30` (2 catches)
  - `act-piano-tiles`: `20s`, `minScoreToDraw: 80` (8 tiles)
  - `act-merge-2048`: `45s`, `minScoreToDraw: 80`
  - `act-match-three`: `40s`, `minScoreToDraw: 75` (5 matches)
- Each template defines 4–5 weighted prizes (`redeem_code`, `lead_capture`, and `none`) referencing `/assets/nano-banana/prize-*.jpg` and `share.imageUrl: "/assets/saas/cover-<slug>.jpg"`.

---

## 6. Verification Plan (Per Wave)

1. **Per-Engine Unit Tests (TDD RED -> GREEN):**
   - Manifest & `.strict()` `engineParamsSchema` validation.
   - Core state machine / simulation logic (lottery double-click guard, redraw from `revealed`, deterministic BoBing dice mapping; score clamping `<= 2000`, combo tracking, penalty floor `0`, timer expiration, `merge-2048` 4-direction sliding & merge rules, `match-three` match detection, cascade gravity, & deadlock reshuffle, `claw-crane` trolley sweep & claw collision hitboxes).
   - View broken-image `error` fallback resilience (zero broken `<img>` placeholders).
2. **Repository Quality Gate (After Wave 3 and After Wave 4):**
   - `pnpm typecheck`
   - `pnpm test` (and `REQUIRE_DOCKER_DB=1 pnpm test` when Docker Desktop is running)
   - `pnpm build`
   - `pnpm game-cli validate --check-budget --strict-warnings`
   - Update `apps/api/test/api.test.ts` sorted seeded list (15 IDs after Wave 3, 20 IDs after Wave 4), `apps/h5-player/test/page-registry.test.ts` (15 -> 20 registered pages), and `apps/h5-player/test/review-fixes.test.ts` (validating dedicated `SkinPreviewDrawer` presets for all 10 new engines + `visibility: hidden` & `aria-hidden` across all DOM score pages: `quiz`, `whack-mole`, `money-count`, `piano-tiles`, `merge-2048`, `match-three`).
3. **Live Browser E2E Proof (`verify-h5-games`):**
   - Capture mobile (`390×844`) ready + interactive/playing/result screenshots for all 5 new pages in Wave 3 and all 5 new pages in Wave 4, plus desktop (`1280×860`) Workbench gallery & live skin hot-reload.
   - Visually inspect EVERY screenshot via `read_file` and fix any visual clipping/overlap/seam before wave completion.
   - Confirm `browser errors` = `0` and run mandatory `cleanup`.

---

## 7. What's Left to the Builder

- Exact CSS color palettes, gradients, typography, micro-animations, and decorative SVG/CSS accents within each game's Fanke-inspired visual direction.
- Exact synthesized WebAudio chimes/ticks (muted-aware) and floating hit/score toast styling.
- Exact copywriting for demo winner marquees, activity subtitles, rules text, and `SkinPreviewDrawer` preset labels (3 presets per new engine).
- Exact Nano Banana prompt engineering and Pillow chroma-key thresholds to ensure clean transparent edges.
